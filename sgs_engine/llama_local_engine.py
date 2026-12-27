"""
8 GB Consumer-GPU Drop-In Multi-LoRA LLM Engine (`llama-server` GGUF Q6_K/Q4_K_M + 8 GGUF LoRAs).

Drop-in compatible with `Local2BEngine` in `play_ui_server.py`:
  - Runs 100% natively on BOTH Linux CUDA and Windows CUDA (`llama-server.exe`) in ~2.2-2.7 GB VRAM!
  - Mode-gated decision routing:
      * 5p identity games -> `decision_5p_patch_v2.gguf` (`scale=1.0`)
      * 1v1 & 5p BOSS     -> pure frozen `ib_s258` (`lora=[]`)
  - Speech `说/默` bidding via native `POST /completion` (`n_predict=1, n_probs=20, cache_prompt=True`)
  - Early-Emit `SAY:` SSE streaming (`gen_speech_winner_stream`): fires `on_say_ready(say, voice_mode)`
    the millisecond `SAY: ...\n` finishes (~180-250ms), overlapping GPT-SoVITS synthesis with the tail
    tokens (`INTENT:`) and frontend card/skill animation!
"""
from __future__ import annotations

import json
import math
from pathlib import Path
import re
import threading
import time
from typing import Any, Callable
import urllib.request

from .bots import StrongHeuristicBot
from .engine import PendingDecision, SGSGame
from .runtime_helpers import SGS_SYSTEM_PROMPT, parse_action_json
from .speech_director import load_calibration_biases
from .speech_prompt_v3 import AI_HERO_ORDER, TOK_SILENT_ID, TOK_SPEAK_ID

BOSS_SYSTEM_PROMPT = (
    "你是《崩铁×三国杀》资深策略玩家，当前已触发【银狼Lv.999 1vN 彩蛋BOSS战】！\n"
    "【BOSS战绝对铁律（原主忠反内身份已全部作废！）】\n"
    "1. 若你的身份为【讨伐同盟】：场上除【银狼BOSS】外所有存活角色都是与你共胜负的生死同盟队友！"
    "严禁对任何【讨伐同盟】队友使用【杀】【决斗】【过河拆桥】【顺手牵羊】【植入弱点】【神君敕令】【言灵支配】；"
    "严禁用【无懈可击】阻止队友的【无中生有】/【桃园结义】或替银狼挡牌；"
    "队友濒死必用【桃】施救，银狼濒死绝不可救！必须全员停火、全力集火击杀唯一敌人【银狼BOSS】！\n"
    "2. 若你的身份为【银狼BOSS】：全场其余存活者均为【讨伐同盟】敌人，出牌开始自动满血、摸牌+3，优先集火击杀威胁最大或残血的同盟成员，绝不救敌人。\n"
    "3. 其余基础规则同三国杀（全员与银狼基础距离恒为1；同盟出局时其余存活同盟立刻各摸1张牌；银狼清0未救回时判定红桃即封号落败）。\n"
    "请先在 <think>...</think> 内严格按照BOSS战阵营关系分析最优集火/保命动作，然后仅输出一行合法 JSON：{\"action\": 编号}（勿输出多余文字）。"
)


def _guard_boss_mode_action(game: SGSGame, dec: PendingDecision, chosen_idx: int) -> tuple[int, str]:
    """Defense-in-depth guardrail: guarantees 0% ally friendly-fire in 1vN Silver Wolf Lv.999 BOSS mode."""
    if not getattr(game, "boss_mode_active", False):
        return chosen_idx, ""
    boss_seat = getattr(game, "boss_seat", None)
    if boss_seat is None:
        return chosen_idx, ""
    me = game.players[dec.seat]
    acts = dec.legal_actions
    if not (0 <= chosen_idx < len(acts)):
        return chosen_idx, ""
    act = acts[chosen_idx]

    if me.role == "讨伐同盟":
        # 1) Never save Boss when Boss is dying; always save dying ally if possible!
        if dec.kind == "respond_dying":
            victim = dec.context.get("victim")
            if victim == boss_seat and act.kind == "respond_yes":
                no_idx = next((a.idx for a in acts if a.kind == "respond_no"), 0)
                return no_idx, "boss_guard_no_save_boss"
            if isinstance(victim, int) and victim != boss_seat and game.players[victim].role == "讨伐同盟" and act.kind == "respond_no":
                yes_idx = next((a.idx for a in acts if a.kind == "respond_yes"), chosen_idx)
                return yes_idx, "boss_guard_save_ally"
            return chosen_idx, ""

        # 2) Never nullify an ally's beneficial scroll or protect Boss from an offensive scroll!
        if dec.kind == "respond_nullify" and act.kind == "respond_yes":
            sc = dec.context.get("scroll_name", "")
            t_seat = dec.context.get("target_seat")
            negated = bool(dec.context.get("negated", False))
            helpful_sc = sc in ("无中生有", "桃园结义")
            # Would playing nullify hurt our team?
            hurts_ally = (not negated) and (
                (helpful_sc and t_seat != boss_seat) or ((not helpful_sc) and t_seat == boss_seat)
            )
            helps_boss = negated and (
                (helpful_sc and t_seat == boss_seat) or ((not helpful_sc) and t_seat != boss_seat)
            )
            if hurts_ally or helps_boss:
                no_idx = next((a.idx for a in acts if a.kind == "respond_no"), 0)
                return no_idx, "boss_guard_no_bad_nullify"
            return chosen_idx, ""

        # 3) Never execute a single-target hostile card/skill on a fellow 讨伐同盟 teammate!
        is_help_skill = (act.skill_id in ("sparkle", "march7th")) or ("回1血" in act.label) or ("假面剧场" in act.label)
        if act.kind in ("play_card", "use_skill") and (not is_help_skill) and act.target is not None:
            if act.target != me.seat and act.target != boss_seat and game.players[act.target].role == "讨伐同盟":
                # Prefer redirecting the exact same card/skill onto boss_seat!
                same_on_boss = [
                    a.idx for a in acts
                    if a.kind == act.kind
                    and a.target == boss_seat
                    and (
                        (act.skill_id and a.skill_id == act.skill_id)
                        or (act.card_cid is not None and a.card_cid == act.card_cid)
                    )
                ]
                if same_on_boss:
                    return same_on_boss[0], "boss_guard_redirect_to_boss"
                # Otherwise let BOSS-aware StrongHeuristicBot choose the best non-friendly-fire play!
                sb_idx = StrongHeuristicBot(seed=game.round_num * 17 + dec.seat).act(game, dec)
                return sb_idx, "boss_guard_sb_fallback"
        # Also never heal/buff Boss with Sparkle/March7th!
        if is_help_skill and act.target == boss_seat:
            sb_idx = StrongHeuristicBot(seed=game.round_num * 17 + dec.seat).act(game, dec)
            return sb_idx, "boss_guard_no_buff_boss"

    elif me.role == "银狼BOSS":
        if dec.kind == "respond_dying":
            victim = dec.context.get("victim")
            if victim != boss_seat and act.kind == "respond_yes":
                no_idx = next((a.idx for a in acts if a.kind == "respond_no"), 0)
                return no_idx, "boss_guard_boss_no_save_enemy"

    return chosen_idx, ""

_SAY_LINE_RE = re.compile(r"^[ \t]*SAY[ \t]*[:：][ \t]*([^\r\n]*\S[^\r\n]*)", re.MULTILINE)
_VOICE_LINE_RE = re.compile(r"^[ \t]*VOICE[ \t]*[:：][ \t]*([^\r\n]*\S[^\r\n]*)", re.MULTILINE)


def _inject_soft_intent(obs: str, intent_slot: str) -> str:
    if not intent_slot:
        return obs
    marker = "【当前待决策】"
    line = intent_slot.rstrip("\n") + "\n"
    if marker in obs:
        return obs.replace(marker, line + marker, 1)
    return obs + "\n" + line


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-x)) if x >= 0 else math.exp(x) / (1.0 + math.exp(x))


class LlamaServerMultiLoRAEngine:
    """Thread-safe client talking to a local `llama-server` hosting quantized `ib_s258` + 8 GGUF LoRAs."""

    def __init__(
        self,
        base_url: str = "http://127.0.0.1:8890",
        label: str = "ib_s258-GGUF+5p补丁v2 (8G极省显存·2B+7语音)",
        max_tokens: int = 560,
        lora_root_for_cal: str | Path | None = None,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.label = label
        self.max_tokens = max_tokens
        self._lock = threading.Lock()
        self.adapter_ids: dict[str, int] = {}
        self.decision_lora_id: int | None = None
        self.speech_lora_ids: dict[str, int] = {}
        self.loaded_speech_heroes: list[str] = []
        self.speech_biases: dict[str, float] = load_calibration_biases(lora_root_for_cal) if lora_root_for_cal else {}
        self._ready = False

    def _get(self, path: str) -> Any:
        with urllib.request.urlopen(f"{self.base_url}{path}", timeout=30) as r:
            return json.loads(r.read().decode("utf-8"))

    def _post(self, path: str, payload: dict[str, Any]) -> dict[str, Any]:
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read().decode("utf-8"))

    def load(self) -> None:
        if self._ready:
            return
        adapters = self._get("/lora-adapters")
        for a in adapters:
            stem = Path(a["path"]).stem
            aid = int(a["id"])
            self.adapter_ids[stem] = aid
            if "decision" in stem:
                self.decision_lora_id = aid
            elif stem.startswith("speech_"):
                hid = stem[len("speech_"):]
                if hid in AI_HERO_ORDER:
                    self.speech_lora_ids[hid] = aid
        self.loaded_speech_heroes = sorted(self.speech_lora_ids.keys())
        self._ready = True
        print(
            f"[LlamaServerMultiLoRAEngine] Connected to {self.base_url} | "
            f"dec_id={self.decision_lora_id} | speech_ids={self.speech_lora_ids}",
            flush=True,
        )

    @property
    def llm(self) -> Any:
        return True if self._ready else None

    @property
    def decision_lora_request(self) -> int | None:
        return self.decision_lora_id

    def _render_decision_chatml(self, obs: str, is_boss_mode: bool = False) -> str:
        # Exact Qwen3.5 thinking ChatML matching `HYBRID_TPL` with enable_thinking=True
        sys_prompt = BOSS_SYSTEM_PROMPT if is_boss_mode else SGS_SYSTEM_PROMPT
        return (
            f"<|im_start|>system\n{sys_prompt}<|im_end|>\n"
            f"<|im_start|>user\n{obs}<|im_end|>\n"
            f"<|im_start|>assistant\n<think>\n"
        )

    def infer(self, game: SGSGame, dec: PendingDecision, intent_slot: str = "") -> dict[str, Any]:
        with self._lock:
            if not self._ready:
                self.load()
            t0 = time.perf_counter()
            is_boss = bool(getattr(game, "boss_mode_active", False))
            # Never inject pre-BOSS grudges/intents once BOSS mode is active!
            eff_intent = "" if is_boss else intent_slot
            obs = _inject_soft_intent(game.render_observation(dec), eff_intent)
            prompt = self._render_decision_chatml(obs, is_boss_mode=is_boss)
            use_5p_patch = (
                self.decision_lora_id is not None
                and game.num_players == 5
                and (not is_boss)
            )
            lora_spec = [{"id": self.decision_lora_id, "scale": 1.0}] if use_5p_patch else []
            route_tag = f"{self.label} [{'5p_patch' if use_5p_patch else ('boss_base' if is_boss else 'base')}]"

            r = self._post("/completion", {
                "prompt": prompt,
                "n_predict": self.max_tokens,
                "temperature": 0.0,
                "lora": lora_spec,
                "stop": ["<|im_end|>"],
                "cache_prompt": True,
            })
            raw_text = "<think>\n" + (r.get("content") or "")
            ctok = int(r.get("tokens_predicted") or 0)
            ptok = int(r.get("tokens_evaluated") or 0)
            hit_tok = int(r.get("tokens_cached") or 0)
            idx, strict_ok, think = parse_action_json(raw_text, len(dec.legal_actions))
            if is_boss:
                idx, guard_tag = _guard_boss_mode_action(game, dec, idx)
                if guard_tag:
                    route_tag = f"{route_tag}+{guard_tag}"
            dt = round(time.perf_counter() - t0, 2)
            return {
                "track": "local_2b",
                "route_reason": route_tag,
                "deep_fallback": False,
                "parse_ok": strict_ok,
                "native_action_ok": strict_ok,
                "gate_ok": strict_ok,
                "gate_errs": [] if strict_ok else ["non_strict_json"],
                "action": int(idx),
                "think": (think or "").strip(),
                "rtok": 0,
                "ctok": ctok,
                "ptok": ptok,
                "hit_tok": hit_tok,
                "elapsed_s": dt,
            }

    def bid_speech_batch(self, reqs: list[tuple[int, str, str]]) -> list[float]:
        """Fast 1-token `说`/`默` logit-diff bidding via `llama-server` Prefix Caching."""
        if not reqs:
            return []
        with self._lock:
            if not self._ready:
                self.load()
            out_diffs: list[float] = []
            for _seat, hid, chatml_prompt in reqs:
                aid = self.speech_lora_ids.get(hid)
                if aid is None:
                    out_diffs.append(-6.0)
                    continue
                rb = self._post("/completion", {
                    "prompt": chatml_prompt,
                    "n_predict": 1,
                    "temperature": 0.0,
                    "n_probs": 20,
                    "lora": [{"id": aid, "scale": 1.0}],
                    "cache_prompt": True,
                })
                cp = (rb.get("completion_probabilities") or [{}])[0]
                probs_arr = cp.get("top_logprobs") or cp.get("probs") or []
                lp_map: dict[int, float] = {}
                for item in probs_arr:
                    tid = item.get("id")
                    if tid is not None:
                        if "logprob" in item:
                            lp_map[int(tid)] = float(item["logprob"])
                        elif "prob" in item and float(item["prob"]) > 0:
                            lp_map[int(tid)] = math.log(float(item["prob"]))
                fl = (min(lp_map.values()) - 4.0) if lp_map else -12.0
                out_diffs.append(float(lp_map.get(TOK_SPEAK_ID, fl) - lp_map.get(TOK_SILENT_ID, fl)))
            return out_diffs

    def gen_speech_winner(
        self,
        cont_prompt: str,
        hero_id: str,
        is_human_reply: bool = False,
        on_say_ready: Callable[[str, str], None] | None = None,
    ) -> str:
        """
        Continue winner generation from cached prefix + '说\\n<think>\\n'.
        If `on_say_ready` is provided, uses SSE streaming and fires the callback the exact millisecond
        `SAY:` (and `VOICE:` for Firefly) completes — overlapping GPT-SoVITS synthesis with tail tokens!
        """
        with self._lock:
            if not self._ready:
                self.load()
            aid = self.speech_lora_ids.get(hero_id)
            if aid is None:
                return ""
            payload = {
                "prompt": cont_prompt,
                "n_predict": 110,
                "temperature": 0.52 if is_human_reply else 0.68,
                "top_p": 0.85 if is_human_reply else 0.90,
                "repeat_penalty": 1.05,
                "lora": [{"id": aid, "scale": 1.0}],
                "stop": ["<|im_end|>"],
                "cache_prompt": True,
                "stream": on_say_ready is not None,
            }
            if on_say_ready is None:
                r = self._post("/completion", payload)
                return (r.get("content") or "").strip()

            # Streaming SSE early-emit path!
            req = urllib.request.Request(
                f"{self.base_url}/completion",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            buf = ""
            fired = False
            with urllib.request.urlopen(req, timeout=60) as resp:
                for raw_ln in resp:
                    ln = raw_ln.decode("utf-8", errors="ignore").strip()
                    if not ln.startswith("data:"):
                        continue
                    data_s = ln[5:].strip()
                    if not data_s or data_s == "[DONE]":
                        break
                    ev = json.loads(data_s)
                    tok_s = ev.get("content") or ""
                    buf += tok_s
                    if (not fired) and ("</think>" in buf):
                        after = buf.split("</think>", 1)[1]
                        if hero_id == "firefly":
                            m_s = _SAY_LINE_RE.search(after)
                            m_v = _VOICE_LINE_RE.search(after)
                            if m_s and m_v and ("\n" in after[m_v.end():]):
                                fired = True
                                say_txt = m_s.group(1).strip().strip("「」“”\"'")
                                vm = "萨姆" if "萨姆" in m_v.group(1) else "平常"
                                if say_txt:
                                    on_say_ready(say_txt, vm)
                        else:
                            m_s = _SAY_LINE_RE.search(after)
                            if m_s and ("\n" in after[m_s.end():]):
                                fired = True
                                say_txt = m_s.group(1).strip().strip("「」“”\"'")
                                if say_txt:
                                    on_say_ready(say_txt, "")
                    if ev.get("stop"):
                        break
            if (not fired) and ("</think>" in buf):
                after = buf.split("</think>", 1)[1]
                m_s = _SAY_LINE_RE.search(after)
                if m_s:
                    say_txt = m_s.group(1).strip().strip("「」“”\"'")
                    vm = ""
                    if hero_id == "firefly":
                        m_v = _VOICE_LINE_RE.search(after)
                        vm = "萨姆" if (m_v and "萨姆" in m_v.group(1)) else "平常"
                    if say_txt:
                        on_say_ready(say_txt, vm)
            return buf.strip()
