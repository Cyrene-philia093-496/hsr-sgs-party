"""
HSR x SGS Interactive Human-vs-DeepSeek Arena & Post-Game Replay Web Server (`aiohttp.web`).

Features:
  - Play 1v1 or 5p live games against real DeepSeek-V4.1-Flash (Route-1 v14b dual-track, or All-Deep / All-Fast)
    or StrongBot (free practice).
  - Spoiler-free live POV (hides opponent cards, 5p hidden roles, and DeepSeek 5-part CoT until game ends,
    unless user explicitly toggles live peek).
  - Automatic full-timeline recording at every single decision + persistent replay JSON saved to
    `runs/branch2_sgs/human_replays/`.
  - Post-game Replay Studio with God View / DeepSeek POV / Human POV, step scrubber, full 5-part CoT reveal,
    StrongBot comparison, AND 1-click 12-core MC-96 winrate audit (0 API cost!).
"""
from __future__ import annotations

import argparse
import asyncio
import copy
from datetime import datetime
import json
import os
from pathlib import Path
import random
import re
import sys
import threading
import time
from typing import Any
import uuid

os.environ.setdefault("VLLM_USE_FLASHINFER_SAMPLER", "0")

import aiohttp
from aiohttp import web

PROJECT_DIR = Path(__file__).resolve().parent.parent
ROOT = PROJECT_DIR
sys.path.insert(0, str(PROJECT_DIR))

from sgs_engine.bots import StrongHeuristicBot
from sgs_engine.cards import CARD_OBS_TAGS, Card
from sgs_engine.engine import PendingDecision, SGSGame
from sgs_engine.runtime_helpers import (
    SGS_SYSTEM_PROMPT,
    SYS_V14B_HYBRID,
    _parse_json_loose,
    build_alive_skills_dossier,
    est_peak_cny,
    fetch_balance,
    parse_action_json,
    role_won,
    route_thinking_mode_v14b,
    strip_obs_footer,
    validate_v14b_hybrid,
)
from sgs_engine.heroes import DEFAULT_HERO_ORDER, HSR_HEROES
from sgs_engine.mc_value import eval_batch_mc_parallel
from sgs_engine.model_manager import ModelManager
from sgs_engine.speech_director import SpeechDirector, SpeechUtterance, load_calibration_biases
from sgs_engine.speech_personas import AI_SPEECH_HEROES
from sgs_engine.speech_prompt_v3 import TOK_SILENT_ID, TOK_SPEAK_ID

DEFAULT_LOCAL_2B_CKPT = ""
DEFAULT_LOCAL_2B_LABEL = "v15_r3_ib258 (2B决策+7角色语音)"
DEFAULT_LORA_ROOT = str(Path(__file__).resolve().parent)
DEFAULT_DECISION_LORA = ""


def _fire_tts_prefetch(tts_url: str, hero_id: str, text: str, voice_mode: str = "") -> None:
    """Fire-and-forget GPU TTS prefetch called the exact ms Early-Emit `SAY:` completes."""
    if not tts_url or not text:
        return
    import urllib.request
    def _go() -> None:
        try:
            req = urllib.request.Request(
                f"{tts_url.rstrip('/')}/tts/prefetch",
                data=json.dumps({
                    "hero_id": hero_id,
                    "text": text,
                    "voice_mode": voice_mode or "",
                    "use_cache": True,
                }).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8) as r:
                r.read()
        except Exception:
            pass
    threading.Thread(target=_go, daemon=True).start()


def inject_soft_intent_into_obs(obs: str, intent_slot: str) -> str:
    if not intent_slot:
        return obs
    marker = "【当前待决策】"
    line = intent_slot.rstrip("\n") + "\n"
    if marker in obs:
        return obs.replace(marker, line + marker, 1)
    return obs + "\n" + line


class Local2BEngine:
    """Thread-safe local vLLM Multi-LoRA runner:
      - Decision calls: frozen `ib_s258` base + optional r=16 Decision Patch LoRA + soft-intent slot (~0.8s/step)
      - Speech calls  : Native `enable_lora=True` per-character r=16 Speech LoRA (~0.25s/line)
    """

    def __init__(
        self,
        model_path: str,
        label: str = DEFAULT_LOCAL_2B_LABEL,
        max_tokens: int = 560,
        lora_root: str | None = DEFAULT_LORA_ROOT,
        decision_lora_path: str | None = DEFAULT_DECISION_LORA,
    ) -> None:
        self.model_path = model_path
        self.label = label
        self.max_tokens = max_tokens
        self.lora_root = lora_root
        self.decision_lora_path = (decision_lora_path or "").strip() or None
        self._lock = threading.Lock()
        self.tok = None
        self.llm = None
        self.sp = None
        self.sp_bid = None
        self.sp_speech = None
        self.sp_speech_human = None
        self.lora_requests: dict[str, Any] = {}
        self.decision_lora_request: Any = None
        self.loaded_speech_heroes: list[str] = []
        self.speech_biases: dict[str, float] = {}

    def load(self) -> None:
        if self.llm is not None:
            return
        from transformers import AutoTokenizer
        from vllm import LLM, SamplingParams
        from vllm.lora.request import LoRARequest
        prepare_vllm_symlink = None  # optional vLLM-only helper

        t0 = time.time()
        found_loras: dict[str, Path] = {}
        if self.lora_root and Path(self.lora_root).exists():
            lr_root = Path(self.lora_root)
            for hid in AI_SPEECH_HEROES:
                cand = lr_root / hid
                if (cand / "adapter_config.json").exists():
                    found_loras[hid] = cand
            self.speech_biases = load_calibration_biases(lr_root)

        dec_lora_dir: Path | None = None
        if self.decision_lora_path:
            cand_dec = Path(self.decision_lora_path)
            if (cand_dec / "adapter_config.json").exists():
                dec_lora_dir = cand_dec
            else:
                print(f"[Local2BEngine] WARNING: decision_lora_path missing adapter_config.json: {cand_dec}", flush=True)

        print(
            f"[Local2BEngine] Loading {self.label} from {self.model_path} "
            f"(decision_lora={str(dec_lora_dir) if dec_lora_dir else 'None'}, "
            f"speech_loras={sorted(found_loras.keys())}, cal_biases={self.speech_biases}) ...",
            flush=True,
        )
        tpl_path = ROOT / "configs/qwen35_hybrid_chat_template.jinja"
        tok = AutoTokenizer.from_pretrained(self.model_path, trust_remote_code=True)
        if tpl_path.exists():
            tok.chat_template = tpl_path.read_text(encoding="utf-8")
        self.tok = tok

        rel_path = prepare_vllm_symlink(self.model_path, slot_name="_vllm_play_ui_ckpt")
        llm_kwargs: dict[str, Any] = {
            "model": rel_path,
            "dtype": "bfloat16",
            "max_model_len": 3584,
            "gpu_memory_utilization": 0.65,
            "trust_remote_code": True,
            "enforce_eager": False,
            "enable_prefix_caching": True,
            "disable_log_stats": True,
        }
        if found_loras or dec_lora_dir is not None:
            llm_kwargs.update({
                "enable_lora": True,
                "max_loras": max(2, len(found_loras) + (2 if dec_lora_dir is not None else 1)),
                "max_lora_rank": 16,
            })
        self.llm = LLM(**llm_kwargs)
        self.sp = SamplingParams(temperature=0.0, max_tokens=self.max_tokens)
        self.sp_bid = SamplingParams(temperature=0.0, max_tokens=1, logprobs=20)
        self.sp_speech = SamplingParams(
            temperature=0.68, top_p=0.90, repetition_penalty=1.05, max_tokens=110, stop=["<|im_end|>"]
        )
        self.sp_speech_human = SamplingParams(
            temperature=0.52, top_p=0.85, repetition_penalty=1.05, max_tokens=110, stop=["<|im_end|>"]
        )
        self.lora_requests = {
            hid: LoRARequest(hid, idx + 1, str(p))
            for idx, (hid, p) in enumerate(sorted(found_loras.items()))
        }
        self.decision_lora_request = (
            LoRARequest("decision_patch", 100, str(dec_lora_dir)) if dec_lora_dir is not None else None
        )
        self.loaded_speech_heroes = sorted(found_loras.keys())
        print(
            f"[Local2BEngine] Ready in {time.time()-t0:.1f}s! DecisionLoRA={self.decision_lora_request is not None}, "
            f"Speech LoRAs={self.loaded_speech_heroes}",
            flush=True,
        )

    def infer(self, game: SGSGame, dec: PendingDecision, intent_slot: str = "") -> dict[str, Any]:
        with self._lock:
            if self.llm is None:
                self.load()
            assert self.tok is not None and self.llm is not None and self.sp is not None
            t0 = time.time()
            obs = inject_soft_intent_into_obs(game.render_observation(dec), intent_slot)
            msgs = [{"role": "system", "content": SGS_SYSTEM_PROMPT}, {"role": "user", "content": obs}]
            prompt = self.tok.apply_chat_template(
                msgs, tokenize=False, add_generation_prompt=True, enable_thinking=True
            )
            # Mode-gated Multi-LoRA routing:
            #   - Standard 5p identity games -> 5p Decision Patch LoRA (fixes Lord FF / Sparkle feed / Pass trap)
            #   - 1v1 duels & 5p BOSS mode   -> Pure frozen `ib_s258` base (0.0% regression!)
            use_5p_patch = (
                self.decision_lora_request is not None
                and game.num_players == 5
                and (not game.boss_mode_active)
            )
            if use_5p_patch:
                outs = self.llm.generate([prompt], self.sp, lora_request=[self.decision_lora_request], use_tqdm=False)
                route_tag = f"{self.label} [5p_patch]"
            else:
                outs = self.llm.generate([prompt], self.sp, use_tqdm=False)
                route_tag = f"{self.label} [base]"
            out0 = outs[0].outputs[0]
            raw_text = out0.text
            ctok = len(out0.token_ids)
            idx, strict_ok, think = parse_action_json(raw_text, len(dec.legal_actions))
            dt = round(time.time() - t0, 2)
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
                "ctok": int(ctok),
                "ptok": 0,
                "hit_tok": 0,
                "elapsed_s": dt,
            }

    def bid_speech_batch(self, reqs: list[tuple[int, str, str]]) -> list[float]:
        """Batched 1-token `说`/`默` logit-diff bidding across alive AI seats (~30ms via Prefix Cache)."""
        if not reqs:
            return []
        with self._lock:
            if self.llm is None:
                self.load()
            assert self.llm is not None and self.sp_bid is not None
            prompts = []
            lreqs = []
            valid_idx = []
            for idx, (_seat, hid, chatml_prompt) in enumerate(reqs):
                lr = self.lora_requests.get(hid)
                if lr is not None:
                    prompts.append(chatml_prompt)
                    lreqs.append(lr)
                    valid_idx.append(idx)
            out_diffs = [-6.0] * len(reqs)
            if not prompts:
                return out_diffs
            outs = self.llm.generate(prompts, self.sp_bid, lora_request=lreqs, use_tqdm=False)
            for idx, o in zip(valid_idx, outs):
                lps = o.outputs[0].logprobs[0] if o.outputs[0].logprobs else {}
                if lps:
                    floor_lp = min(v.logprob for v in lps.values()) - 4.0
                    lp_s = lps[TOK_SPEAK_ID].logprob if TOK_SPEAK_ID in lps else floor_lp
                    lp_m = lps[TOK_SILENT_ID].logprob if TOK_SILENT_ID in lps else floor_lp
                    out_diffs[idx] = float(lp_s - lp_m)
            return out_diffs

    def gen_speech_winner(self, cont_prompt: str, hero_id: str, is_human_reply: bool = False) -> str:
        """Continue generation for the single winning bidder from cached prefix + '说\\n<think>\\n'."""
        with self._lock:
            if self.llm is None:
                self.load()
            assert self.llm is not None and self.sp_speech is not None
            lr = self.lora_requests.get(hero_id)
            if lr is None:
                return ""
            sp_use = self.sp_speech_human if (is_human_reply and self.sp_speech_human is not None) else self.sp_speech
            outs = self.llm.generate([cont_prompt], sp_use, lora_request=[lr], use_tqdm=False)
            return (outs[0].outputs[0].text or "").strip()

_ENV_FILE = ROOT / ".env.deepseek"
if _ENV_FILE.exists():
    for _ln in _ENV_FILE.read_text(encoding="utf-8").splitlines():
        if "=" in _ln and not _ln.strip().startswith("#"):
            _k, _v = _ln.strip().split("=", 1)
            os.environ.setdefault(_k, _v)

REPLAY_DIR = (ROOT / "runs" / "branch2_sgs" / "human_replays") if (ROOT / "runs").exists() else (PROJECT_DIR / "user_data" / "replays")
REPLAY_DIR.mkdir(parents=True, exist_ok=True)
STATIC_HTML = Path(__file__).resolve().parent / "play_ui_index.html"
ASSETS_DIR = Path(__file__).resolve().parent / "assets"
ASSETS_DIR.mkdir(parents=True, exist_ok=True)

# Apply the two 1-line v14b polish fixes cleanly for the live UI opponent!
SYS_V14C_LIVE = (
    SYS_V14B_HYBRID
    .replace(
        "【决斗】无距离限制且由目标先出杀；",
        "【决斗】为锦囊不占本回合余杀，无距离限制且由目标先出杀；",
    )
    .replace(
        "切勿用“[2]~[5]”连字符省略",
        "切勿用“[2]~[5]”或“[2]至[5]”范围简写省略",
    )
)


def serialize_card(c: Card) -> dict[str, Any]:
    return {
        "cid": c.cid,
        "name": c.name,
        "suit": c.suit,
        "rank": c.rank,
        "is_red": c.suit in ("♥", "♦"),
        "kind": c.kind,
        "attack_range": c.attack_range,
        "tag": CARD_OBS_TAGS.get(c.name, ""),
        "short": c.obs_short(),
    }


def serialize_board_god(g: SGSGame, seat_controllers: list[str]) -> dict[str, Any]:
    """Complete god-view board snapshot (used for replay frames and filtered for live POV)."""
    players = []
    for p in g.players:
        eqs = {}
        for slot in ("weapon", "armor", "horse_atk", "horse_def"):
            card = getattr(p, slot)
            eqs[slot] = serialize_card(card) if card is not None else None
        players.append({
            "seat": p.seat,
            "seat_num": p.seat + 1,
            "controller": seat_controllers[p.seat],
            "role": p.role,
            "hero_id": p.hero.hero_id,
            "hero_name": p.hero.name,
            "skill_name": p.hero.skill_name,
            "skill_desc": p.hero.skill_desc,
            "hp": p.hp,
            "max_hp": p.max_hp,
            "alive": p.alive,
            "hand": [serialize_card(c) for c in p.hand],
            "hand_count": len(p.hand),
            "hand_limit": p.hand_limit(),
            "attack_range": p.attack_range(),
            "slashes_used": p.slashes_used,
            "max_slashes": p.max_slashes(),
            "alcohol_buff": p.alcohol_buff,
            "firefly_buff": p.firefly_buff,
            "skill_used_turn": p.skill_used_turn,
            "equips": eqs,
        })
    # Pairwise distance matrix
    n = g.num_players
    dists = [[g.distance(i, j) if (g.players[i].alive and g.players[j].alive) else None for j in range(n)] for i in range(n)]
    in_range = [[g.in_attack_range(i, j) if (i != j and g.players[i].alive and g.players[j].alive) else False for j in range(n)] for i in range(n)]
    return {
        "round_num": g.round_num,
        "turn_seat": g.turn_seat,
        "turn_phase": g.turn_phase,
        "deck_count": len(g.deck),
        "discard_count": len(g.discard_pile),
        "done": g.done,
        "winner_faction": g.winner_faction,
        "boss_mode_active": bool(g.boss_mode_active),
        "boss_seat": g.boss_seat,
        "boss_egg_prob": float(g.boss_egg_prob),
        "players": players,
        "distances": dists,
        "in_range": in_range,
        "event_count": len(g.events),
    }


def filter_board_for_pov(board: dict[str, Any], pov_seat: int | None, reveal_all: bool) -> dict[str, Any]:
    """Mask hidden hands and hidden 5p roles when viewing from a specific seat during live play.
    In 5p Silver Wolf Lv.999 BOSS mode, all roles (`银狼BOSS` / `讨伐同盟`) are PUBLIC and NOT masked!
    """
    out = copy.deepcopy(board)
    if reveal_all or pov_seat is None:
        return out
    is_5p = len(out["players"]) == 5
    boss_active = bool(out.get("boss_mode_active", False))
    for p in out["players"]:
        if p["seat"] != pov_seat:
            p["hand"] = []
            if is_5p and (not boss_active) and p["alive"] and p["role"] != "主公":
                p["role"] = "身份未知"
    return out


def build_decision_prompt(g: SGSGame, dec: PendingDecision) -> str:
    me = g.players[dec.seat]
    k = dec.kind
    ctx = dec.context or {}
    if k == "play_phase":
        rem = max(0, me.max_slashes() - me.slashes_used)
        return f"轮到你的出牌阶段（当前手牌 {len(me.hand)}/{me.hand_limit()}，剩余出杀 {rem}），请选择出牌、装备、技能或结束出牌。"
    if k == "discard_phase":
        need = max(1, len(me.hand) - me.hand_limit())
        return f"弃牌阶段：手牌超出上限（{len(me.hand)}/{me.hand_limit()}），还需弃置 {need} 张牌（选中即扔掉该牌）。"
    if k == "respond_dodge":
        src = ctx.get("source")
        src_txt = f"{src+1}号位({g.players[src].hero.name})" if isinstance(src, int) else "对手"
        return f"受到 {src_txt} 的攻击（【杀】/【万箭齐发】），请决定是否打出【闪】抵消！"
    if k == "respond_slash":
        return "【决斗】或【南蛮入侵】生效中，请决定是否打出【杀】应对！"
    if k == "respond_dying":
        v = ctx.get("victim")
        v_txt = f"{v+1}号位({g.players[v].hero.name})" if isinstance(v, int) else "角色"
        return f"濒死救援：{v_txt} 体力归零濒死，是否使用【桃】/【酒】施救？"
    if k == "respond_nullify":
        trick = ctx.get("trick_name", "锦囊")
        return f"【{trick}】即将生效，是否使用【无懈可击】抵消/反无懈？"
    if k == "respond_kafka":
        return "受到卡芙卡【言灵支配】：请选择交给对方 1 张任意花色手牌，或放弃交牌承受 1 点伤害。"
    return f"请选择本步动作（{k}）。"


def serialize_pending(g: SGSGame, dec: PendingDecision | None) -> dict[str, Any] | None:
    if dec is None:
        return None
    acts = []
    for a in dec.legal_actions:
        acts.append({
            "idx": a.idx,
            "kind": a.kind,
            "label": a.label,
            "card_cid": a.card_cid,
            "target": a.target,
            "skill_id": a.skill_id,
            "target_zone": a.target_zone,
        })
    return {
        "seat": dec.seat,
        "seat_num": dec.seat + 1,
        "kind": dec.kind,
        "prompt": build_decision_prompt(g, dec),
        "context": {k: v for k, v in dec.context.items() if isinstance(v, (int, str, bool, float, type(None)))},
        "legal_actions": acts,
    }


def _compute_public_summary(g: SGSGame) -> list[dict[str, Any]]:
    """Lightweight public behavior badges for 5p seats (parsed cleanly from events)."""
    atk_lord = [0] * g.num_players
    help_lord = [0] * g.num_players
    if g.num_players == 5:
        for ev in g.events:
            m_a = re.search(r"(\d)号位\([^)]+\).*(?:对 1号位|令 1号位|拆走了 1号位|顺走了 1号位)", ev)
            if m_a:
                s = int(m_a.group(1)) - 1
                if 1 <= s < 5:
                    if "回复" in ev or "救回" in ev or "摸2" in ev:
                        help_lord[s] += 1
                    else:
                        atk_lord[s] += 1
    return [{"atk_lord": atk_lord[i], "help_lord": help_lord[i]} for i in range(g.num_players)]


async def call_ds_live(
    session: aiohttp.ClientSession,
    api_key: str,
    game: SGSGame,
    dec: PendingDecision,
    track_mode: str = "route1",
) -> dict[str, Any]:
    """Call DeepSeek-V4.1-Flash with v14b/v14c prompt & optional track override (`route1` | `deep` | `fast`)."""
    if track_mode == "deep":
        track, route_reason = "deep", "forced_deep"
    elif track_mode == "fast":
        track, route_reason = "fast", "forced_fast"
    else:
        track, route_reason = route_thinking_mode_v14b(game, dec)

    obs = game.render_observation(dec)
    clean_obs = strip_obs_footer(obs)
    skills_txt = build_alive_skills_dossier(game)
    n_act = len(dec.legal_actions)
    len_hint = "160~240 字" if n_act <= 3 else "220~350 字"
    if dec.kind == "discard_phase":
        phase_note = (
            f"共 {n_act} 个选项 [0]~[{n_act-1}]。注意本步为弃牌阶段：第2段须带编号覆盖全部 [0]~[{n_act-1}]——"
            f"先写清“必留不弃的牌（不弃[x]）”，再写“可弃备选（[y][z]）”，切勿把想弃的牌写成“排除[k]”！"
            f"最终 JSON 必须包含 \"think\" 与纯整数 \"action\"（0~{n_act-1}）。"
        )
    else:
        phase_note = (
            f"共 {n_act} 个选项 [0]~[{n_act-1}]，第2段须逐一或分组列出全部编号（切勿用“[2]~[5]”或“[2]至[5]”范围简写省略也勿漏写末尾空过编号）。"
            f"最终 JSON 必须包含 \"think\" 与纯整数 \"action\"（0~{n_act-1}）。"
        )
    usr_p = (
        f"【当前牌局状态与合法选项】\n{clean_obs}\n\n"
        f"【本桌存活角色完整技能说明（仅供核对，切勿提及此栏）】\n{skills_txt}\n\n"
        f"【篇幅与口径提醒（勿提及此栏）】{phase_note}整体控制在 {len_hint}，严禁多层下回合假设循环；若有多个起手差距极微请直接择优拍板勿过度纠结。"
    )

    async def _do_call(use_deep: bool) -> tuple[dict[str, Any] | None, str, dict[str, Any], float]:
        payload: dict[str, Any] = {
            "model": "deepseek-flash",
            "messages": [
                {"role": "system", "content": SYS_V14C_LIVE},
                {"role": "user", "content": usr_p},
            ],
            "response_format": {"type": "json_object"},
            "max_tokens": 4096 if use_deep else 1024,
        }
        if not use_deep:
            payload["thinking"] = {"type": "disabled"}
            payload["temperature"] = 0.2
        t0 = time.time()
        for attempt in range(3):
            try:
                async with session.post(
                    "https://api.deepseek.com/chat/completions",
                    json=payload,
                    headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                    timeout=aiohttp.ClientTimeout(total=120),
                ) as resp:
                    if resp.status in (429, 500, 502, 503, 504) and attempt < 2:
                        await asyncio.sleep(1.5 * (attempt + 1))
                        continue
                    d = await resp.json()
                    if "choices" not in d:
                        raise RuntimeError(f"HTTP {resp.status}: {d}")
                    content = (d["choices"][0]["message"].get("content") or "").strip()
                    return _parse_json_loose(content), content, d.get("usage", {}), round(time.time() - t0, 2)
            except Exception:
                if attempt == 2:
                    raise
                await asyncio.sleep(1.5 * (attempt + 1))
        return None, "", {}, round(time.time() - t0, 2)

    obj, raw_txt, u1, dt1 = await _do_call(use_deep=(track == "deep"))
    deep_fallback = False
    tot_rtok = u1.get("completion_tokens_details", {}).get("reasoning_tokens", 0)
    tot_ctok = u1.get("completion_tokens", 0)
    tot_ptok = u1.get("prompt_tokens", 0)
    tot_hit = u1.get("prompt_cache_hit_tokens", 0)
    tot_dt = dt1

    if track == "deep" and obj is None:
        deep_fallback = True
        obj2, raw_txt2, u2, dt2 = await _do_call(use_deep=False)
        obj, raw_txt = obj2, raw_txt2
        tot_rtok += u2.get("completion_tokens_details", {}).get("reasoning_tokens", 0)
        tot_ctok += u2.get("completion_tokens", 0)
        tot_ptok += u2.get("prompt_tokens", 0)
        tot_hit += u2.get("prompt_cache_hit_tokens", 0)
        tot_dt = round(tot_dt + dt2, 2)

    gate_ok, gate_errs, parsed, native_action_ok = validate_v14b_hybrid(game, dec, obj)
    pass_idx = next((a.idx for a in dec.legal_actions if a.kind == "pass"), 0)
    if parsed is not None:
        chosen = parsed["action"]
        think = parsed["think"]
        parse_ok = True
    else:
        chosen = pass_idx
        think = ""
        parse_ok = False

    return {
        "track": track,
        "route_reason": route_reason,
        "deep_fallback": deep_fallback,
        "parse_ok": parse_ok,
        "native_action_ok": native_action_ok,
        "gate_ok": gate_ok,
        "gate_errs": gate_errs,
        "action": chosen,
        "think": think,
        "rtok": tot_rtok,
        "ctok": tot_ctok,
        "ptok": tot_ptok,
        "hit_tok": tot_hit,
        "elapsed_s": tot_dt,
    }


def _serialize_utterance(u: SpeechUtterance, reveal_think: bool = False) -> dict[str, Any]:
    return {
        "ts": round(u.ts, 2),
        "round_num": u.round_num,
        "step_count": u.step_count,
        "seat": u.seat,
        "seat_num": u.seat + 1,
        "hero_id": u.hero_id,
        "hero_name": u.hero_name,
        "say": u.say,
        "voice_mode": u.voice_mode,
        "bid_prob": u.bid_prob,
        "intent": u.intent,
        "trigger_kind": u.trigger_kind,
        "is_human": u.is_human,
        "think": u.think if reveal_think else "",
    }


class LiveMatch:
    def __init__(
        self,
        mode: str,
        seed: int,
        human_seat: int,
        hero_ids: list[str],
        roles: list[str] | None,
        seat_controllers: list[str],
        track_mode: str,
        boss_egg_prob: float = 0.15,
        enabled_speech_heroes: set[str] | None = None,
        speech_biases: dict[str, float] | None = None,
    ) -> None:
        self.gid = uuid.uuid4().hex[:10]
        self.created_at = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        self.mode = mode
        self.num_players = 2 if mode == "1v1" else 5
        self.seed = seed
        self.human_seat = human_seat
        self.hero_ids = hero_ids
        self.roles = roles
        self.seat_controllers = seat_controllers  # "human" | "local_2b" | "deepseek" | "strongbot"
        self.track_mode = track_mode
        self.boss_egg_prob = float(boss_egg_prob) if self.num_players == 5 else 0.0
        self.resigned = False
        self.saved_replay_id: str | None = None
        self.mc_audited = False

        self.game = SGSGame(
            seed=seed,
            use_skills=True,
            hero_ids=hero_ids,
            roles=roles,
            num_players=self.num_players,
            max_rounds=24 if self.num_players == 2 else 28,
            boss_egg_prob=self.boss_egg_prob,
            free_skill_discard_seats={human_seat},
        )
        self.director = SpeechDirector(
            seed=seed * 31 + 7,
            human_seat=human_seat,
            enabled_heroes=enabled_speech_heroes,
            biases=speech_biases,
        )
        self.sb_bots = [StrongHeuristicBot(seed=seed * 13 + s) for s in range(self.num_players)]
        self.lock = asyncio.Lock()

        # Token & cost accounting
        self.ptok = 0
        self.hit_tok = 0
        self.ctok = 0
        self.rtok = 0
        self.ds_calls = 0
        self.ds_fast = 0
        self.ds_deep = 0
        self.local_2b_calls = 0
        self.speech_calls = 0

        # Complete exact action sequence (including trivial 1-option actions) for 100% deterministic replay / MC-96!
        self.raw_action_tape: list[int] = []
        self.timeline: list[dict[str, Any]] = []
        self._auto_advance_trivial()
        self.director.sync_game_events(self.game)
        self.initial_board = serialize_board_god(self.game, self.seat_controllers)
        self.initial_events = list(self.game.events)

    def _auto_advance_trivial(self) -> None:
        while not self.game.done and self.game.pending is not None and len(self.game.pending.legal_actions) == 1:
            self.raw_action_tape.append(0)
            self.game.apply_action(0)

    def _record_and_apply(
        self,
        chosen_idx: int,
        actor_meta: dict[str, Any],
    ) -> dict[str, Any]:
        dec = self.game.pending
        assert dec is not None
        seat = dec.seat
        board_before = serialize_board_god(self.game, self.seat_controllers)
        ev_start = len(self.game.events)
        tape_pos = len(self.raw_action_tape)
        sb_act = self.sb_bots[seat].act(self.game, dec)
        menu = [a.label for a in dec.legal_actions]
        pend_obj = serialize_pending(self.game, dec)
        menu_objs = pend_obj["legal_actions"]
        prompt_txt = pend_obj["prompt"]

        self.raw_action_tape.append(chosen_idx)
        self.game.apply_action(chosen_idx)
        self._auto_advance_trivial()
        self.director.sync_game_events(self.game)

        events_delta = self.game.events[ev_start:]
        board_after = serialize_board_god(self.game, self.seat_controllers)

        step_entry: dict[str, Any] = {
            "step_idx": len(self.timeline),
            "tape_pos": tape_pos,
            "round": board_before["round_num"],
            "seat": seat,
            "seat_num": seat + 1,
            "controller": self.seat_controllers[seat],
            "hero_name": board_before["players"][seat]["hero_name"],
            "role": board_before["players"][seat]["role"],
            "kind": dec.kind,
            "prompt": prompt_txt,
            "menu": menu,
            "menu_objs": menu_objs,
            "action": chosen_idx,
            "action_label": menu[chosen_idx],
            "sb_act": sb_act,
            "sb_label": menu[sb_act],
            "events_delta": events_delta,
            "board_before": board_before,
            "board_after": board_after,
            **actor_meta,
        }
        self.timeline.append(step_entry)
        if self.game.done:
            self.save_replay_to_disk()
        return step_entry

    def human_act(self, action_idx: int) -> dict[str, Any]:
        if self.game.done or self.game.pending is None:
            raise ValueError("对局已结束")
        if self.game.pending.seat != self.human_seat:
            raise ValueError("当前不是你的决策回合")
        n = len(self.game.pending.legal_actions)
        if not (0 <= action_idx < n):
            raise ValueError(f"非法动作编号 {action_idx}（合法范围 0~{n-1}）")
        return self._record_and_apply(action_idx, {"track": "human", "think": "", "elapsed_s": 0.0})

    async def ai_step(
        self,
        session: aiohttp.ClientSession | None,
        api_key: str | None,
        local_engine: Local2BEngine | None = None,
    ) -> dict[str, Any]:
        if self.game.done or self.game.pending is None:
            raise ValueError("对局已结束")
        seat = self.game.pending.seat
        ctrl = self.seat_controllers[seat]
        if ctrl == "human":
            raise ValueError("当前轮到玩家操作")
        if ctrl == "local_2b":
            if local_engine is None:
                raise RuntimeError("本地 2B 模型未加载")
            intent_slot = self.director.intent_memory.format_decision_slot(seat, self.game.round_num)
            used_intent = self.director.intent_memory.get_active(seat, self.game.round_num)
            loop = asyncio.get_running_loop()
            res = await loop.run_in_executor(None, local_engine.infer, self.game, self.game.pending, intent_slot)
            self.local_2b_calls += 1
            return self._record_and_apply(
                res["action"],
                {
                    "track": res["track"],
                    "route_reason": res["route_reason"],
                    "deep_fallback": False,
                    "parse_ok": res["parse_ok"],
                    "native_action_ok": res["native_action_ok"],
                    "gate_ok": res["gate_ok"],
                    "gate_errs": res["gate_errs"],
                    "think": res["think"],
                    "used_intent": used_intent,
                    "rtok": 0,
                    "ctok": res["ctok"],
                    "ptok": 0,
                    "hit_tok": 0,
                    "elapsed_s": res["elapsed_s"],
                },
            )
        if ctrl == "strongbot" or not api_key or session is None:
            t0 = time.time()
            act = self.sb_bots[seat].act(self.game, self.game.pending)
            return self._record_and_apply(
                act,
                {
                    "track": "strongbot",
                    "route_reason": "strongbot",
                    "think": "",
                    "elapsed_s": round(time.time() - t0, 2),
                },
            )

        res = await call_ds_live(session, api_key, self.game, self.game.pending, track_mode=self.track_mode)
        self.ds_calls += 1
        if res["track"] == "fast":
            self.ds_fast += 1
        else:
            self.ds_deep += 1
        self.ptok += res["ptok"]
        self.hit_tok += res["hit_tok"]
        self.ctok += res["ctok"]
        self.rtok += res["rtok"]

        return self._record_and_apply(
            res["action"],
            {
                "track": res["track"],
                "route_reason": res["route_reason"],
                "deep_fallback": res["deep_fallback"],
                "parse_ok": res["parse_ok"],
                "native_action_ok": res["native_action_ok"],
                "gate_ok": res["gate_ok"],
                "gate_errs": res["gate_errs"],
                "think": res["think"],
                "rtok": res["rtok"],
                "ctok": res["ctok"],
                "ptok": res["ptok"],
                "hit_tok": res["hit_tok"],
                "elapsed_s": res["elapsed_s"],
            },
        )

    async def speech_tick(
        self,
        local_engine: Any | None,
        force_urgent: bool = False,
        tts_url: str = "",
    ) -> SpeechUtterance | None:
        """Run one 1-second real-time SpeechDirector tick with Early-Emit `SAY:` -> GPT-SoVITS prefetch overlap."""
        if local_engine is None or not local_engine.loaded_speech_heroes:
            return None
        if self.game.done and not force_urgent:
            return None
        loop = asyncio.get_running_loop()

        def _gen_wrapper(cont_prompt: str, hero_id: str, is_human_reply: bool = False) -> str:
            if tts_url:
                try:
                    return local_engine.gen_speech_winner(
                        cont_prompt,
                        hero_id,
                        is_human_reply=is_human_reply,
                        on_say_ready=lambda say_t, vm: _fire_tts_prefetch(tts_url, hero_id, say_t, vm),
                    )
                except TypeError:
                    pass
            return local_engine.gen_speech_winner(cont_prompt, hero_id, is_human_reply=is_human_reply)

        utt = await loop.run_in_executor(
            None,
            lambda: self.director.tick_v3(
                self.game,
                local_engine.bid_speech_batch,
                _gen_wrapper,
                min_gap_s=0.0 if force_urgent else 1.0,
            ),
        )
        if utt is not None:
            self.speech_calls += 1
            if tts_url and (not utt.is_human) and utt.say:
                _fire_tts_prefetch(tts_url, utt.hero_id, utt.say, utt.voice_mode)
        return utt

    async def send_human_chat(
        self,
        message: str,
        local_engine: Any | None,
        tts_url: str = "",
    ) -> SpeechUtterance | None:
        msg = (message or "").strip()[:80]
        if not msg:
            return None
        self.director.add_human_chat(self.game, self.human_seat, msg)
        return await self.speech_tick(local_engine, force_urgent=True, tts_url=tts_url)

    def resign(self) -> None:
        if not self.game.done:
            self.resigned = True
            self.game.done = True
            self.game.pending = None
            my_role = self.game.players[self.human_seat].role
            if self.mode == "1v1":
                self.game.winner_faction = "蓝方" if my_role == "红方" else "红方"
            elif self.game.boss_mode_active:
                self.game.winner_faction = "银狼BOSS" if my_role == "讨伐同盟" else "讨伐同盟"
            else:
                self.game.winner_faction = "反贼" if my_role in ("主公", "忠臣") else "主忠"
            self.game.events.append(f"[投降] {self.human_seat+1}号位({self.game.players[self.human_seat].hero.name}) 主动结束本局并进入复盘。")
        self.save_replay_to_disk()

    def build_replay_payload(self) -> dict[str, Any]:
        human_role = self.game.players[self.human_seat].role
        human_score = role_won(human_role, self.game.winner_faction) if self.game.done else None
        est_peak = round(est_peak_cny(self.ptok, self.hit_tok, self.ctok), 4)
        return {
            "replay_id": self.saved_replay_id or self.gid,
            "gid": self.gid,
            "created_at": self.created_at,
            "mode": self.mode,
            "seed": self.seed,
            "num_players": self.num_players,
            "human_seat": self.human_seat,
            "human_hero": self.game.players[self.human_seat].hero.name,
            "human_role": human_role,
            "hero_ids": self.hero_ids,
            "roles": [p.role for p in self.game.players],
            "seat_controllers": self.seat_controllers,
            "track_mode": self.track_mode,
            "done": self.game.done,
            "resigned": self.resigned,
            "winner_faction": self.game.winner_faction,
            "human_score": human_score,
            "rounds": self.game.round_num,
            "total_steps": len(self.timeline),
            "ds_stats": {
                "calls": self.ds_calls,
                "local_2b_calls": self.local_2b_calls,
                "fast": self.ds_fast,
                "deep": self.ds_deep,
                "ptok": self.ptok,
                "hit_tok": self.hit_tok,
                "ctok": self.ctok,
                "rtok": self.rtok,
                "est_peak_cny": est_peak,
            },
            "boss_egg_prob": self.boss_egg_prob,
            "boss_mode_active": bool(self.game.boss_mode_active),
            "free_human_skill_discard": True,
            "mc_audited": self.mc_audited,
            "raw_action_tape": self.raw_action_tape,
            "initial_board": self.initial_board,
            "initial_events": self.initial_events,
            "all_events": list(self.game.events),
            "chat_history": [_serialize_utterance(u, reveal_think=True) for u in self.director.chat_history],
            "timeline": self.timeline,
        }

    def save_replay_to_disk(self) -> str:
        if self.saved_replay_id is None:
            ts = datetime.now().strftime("%Y%m%d_%H%M%S")
            human_role = self.game.players[self.human_seat].role
            sc = role_won(human_role, self.game.winner_faction)
            res_tag = "resign" if self.resigned else ("win" if sc == 1.0 else ("draw" if sc == 0.5 else "loss"))
            self.saved_replay_id = f"{ts}_{self.mode}_{res_tag}_{self.gid[:6]}"
        path = REPLAY_DIR / f"{self.saved_replay_id}.json"
        path.write_text(json.dumps(self.build_replay_payload(), ensure_ascii=False), encoding="utf-8")
        return self.saved_replay_id

    def serialize_live_view(self, peek_cot: bool = False) -> dict[str, Any]:
        board = serialize_board_god(self.game, self.seat_controllers)
        visible_board = filter_board_for_pov(board, self.human_seat, reveal_all=self.game.done)
        pending = serialize_pending(self.game, self.game.pending)
        is_human_turn = (not self.game.done) and (pending is not None) and (pending["seat"] == self.human_seat)
        # Hide legal actions of opponent during live play so human can't deduce opponent hand!
        if pending is not None and not is_human_turn:
            pending = {
                "seat": pending["seat"],
                "seat_num": pending["seat_num"],
                "kind": pending["kind"],
                "prompt": "",
                "context": {},
                "legal_actions": [],
            }
        last_step = None
        if self.timeline:
            ls = self.timeline[-1]
            last_step = {
                "step_idx": ls["step_idx"],
                "seat": ls["seat"],
                "seat_num": ls["seat_num"],
                "controller": ls["controller"],
                "hero_name": ls["hero_name"],
                "kind": ls["kind"],
                "action_label": ls["action_label"],
                "track": ls.get("track", ""),
                "route_reason": ls.get("route_reason", ""),
                "elapsed_s": ls.get("elapsed_s", 0.0),
                "ctok": ls.get("ctok", 0),
                "gate_ok": ls.get("gate_ok"),
                "think": ls.get("think", "") if (peek_cot or self.game.done) else "",
            }
        human_role = self.game.players[self.human_seat].role
        active_intents = {}
        for p in self.game.players:
            if p.alive and p.seat != self.human_seat:
                txt = self.director.intent_memory.get_active(p.seat, self.game.round_num)
                if txt:
                    active_intents[str(p.seat)] = txt
        return {
            "gid": self.gid,
            "mode": self.mode,
            "seed": self.seed,
            "human_seat": self.human_seat,
            "human_role": human_role,
            "track_mode": self.track_mode,
            "boss_egg_prob": self.boss_egg_prob,
            "boss_mode_active": bool(self.game.boss_mode_active),
            "boss_seat": self.game.boss_seat,
            "enabled_speech_heroes": sorted(self.director.enabled_heroes) if self.director.enabled_heroes is not None else sorted(AI_SPEECH_HEROES.keys()),
            "seat_controllers": self.seat_controllers,
            "done": self.game.done,
            "resigned": self.resigned,
            "winner_faction": self.game.winner_faction,
            "human_score": role_won(human_role, self.game.winner_faction) if self.game.done else None,
            "is_human_turn": is_human_turn,
            "next_controller": (
                self.seat_controllers[self.game.pending.seat]
                if (not self.game.done and self.game.pending is not None)
                else None
            ),
            "board": visible_board,
            "public_summary": _compute_public_summary(self.game),
            "pending": pending,
            "events": self.game.events[-80:],
            "chat_history": [
                _serialize_utterance(u, reveal_think=(peek_cot or self.game.done))
                for u in self.director.chat_history[-40:]
            ],
            "active_intents": active_intents,
            "total_steps": len(self.timeline),
            "last_step": last_step,
            "ds_stats": {
                "calls": self.ds_calls,
                "local_2b_calls": self.local_2b_calls,
                "speech_calls": self.speech_calls,
                "fast": self.ds_fast,
                "deep": self.ds_deep,
                "est_peak_cny": round(est_peak_cny(self.ptok, self.hit_tok, self.ctok), 4),
            },
            "saved_replay_id": self.saved_replay_id,
        }


def run_mc96_audit_on_replay_dict(replay: dict[str, Any]) -> dict[str, Any]:
    """Deterministically reconstruct every decision snapshot from seed + raw_action_tape and score on 12 cores!"""
    n_p = replay["num_players"]
    init_players = (replay.get("initial_board") or {}).get("players") or []
    init_roles = (
        [p["role"] for p in init_players]
        if (n_p == 5 and len(init_players) == 5 and all(p.get("role") for p in init_players))
        else (replay["roles"] if n_p == 5 else None)
    )
    boss_prob_val = replay.get("boss_egg_prob")
    if boss_prob_val is None:
        boss_prob_val = 0.15 if (n_p == 5 and replay.get("boss_mode_active")) else 0.0
    g = SGSGame(
        seed=replay["seed"],
        use_skills=True,
        hero_ids=replay["hero_ids"],
        roles=init_roles,
        num_players=n_p,
        max_rounds=24 if n_p == 2 else 28,
        boss_egg_prob=float(boss_prob_val),
        free_skill_discard_seats={replay["human_seat"]} if replay.get("free_human_skill_discard") else None,
    )
    tape: list[int] = replay["raw_action_tape"]
    step_by_tape = {st["tape_pos"]: st for st in replay["timeline"]}

    mc_tasks = []
    step_refs: list[dict[str, Any]] = []
    for pos, act in enumerate(tape):
        if g.done or g.pending is None:
            break
        if act < 0 or act >= len(g.pending.legal_actions):
            # Legacy replay recorded under an older balance patch diverged here; score all valid prefix steps cleanly
            break
        if pos in step_by_tape and len(g.pending.legal_actions) >= 2:
            st = step_by_tape[pos]
            if st["action"] < 0 or st["action"] >= len(g.pending.legal_actions):
                break
            did = len(mc_tasks)
            mc_tasks.append((
                did,
                copy.deepcopy(g),
                list(range(len(g.pending.legal_actions))),
                64,
                950000 + did * 37,
                {"racing": True, "stage1_worlds": 24, "stage2_worlds": 96},
            ))
            step_refs.append(st)
        g.apply_action(act)

    if mc_tasks:
        vm_map = eval_batch_mc_parallel(mc_tasks, max_workers=12)
        for did, st in enumerate(step_refs):
            vm = vm_map[did]
            v_star = max(vm.values())
            mc_champ = max(vm, key=lambda k: vm[k])
            v_chosen = vm[st["action"]]
            v_sb = vm[st["sb_act"]]
            # Convert to Human-POV win probability for global winrate curve (using step-live roles for BOSS transitions!)
            actor_seat = st["seat"]
            human_seat = replay["human_seat"]
            cur_players = (st.get("board_before") or {}).get("players") or []
            cur_human_role = (
                cur_players[human_seat]["role"]
                if (0 <= human_seat < len(cur_players) and cur_players[human_seat].get("role"))
                else replay["human_role"]
            )
            actor_role = st["role"]
            if (
                actor_seat == human_seat
                or (n_p == 5 and {actor_role, cur_human_role} <= {"主公", "忠臣"})
                or (n_p == 5 and actor_role == "反贼" and cur_human_role == "反贼")
                or (n_p == 5 and actor_role == "讨伐同盟" and cur_human_role == "讨伐同盟")
            ):
                human_wr = v_chosen
            elif n_p == 2 or (n_p == 5 and {actor_role, cur_human_role} == {"银狼BOSS", "讨伐同盟"}):
                human_wr = 1.0 - v_chosen
            else:
                human_wr = None
            st["mc_audit"] = {
                "v_map": {str(k): round(float(v), 4) for k, v in vm.items()},
                "v_chosen": round(float(v_chosen), 4),
                "v_star": round(float(v_star), 4),
                "v_sb": round(float(v_sb), 4),
                "mc_champ": int(mc_champ),
                "mc_gap": round(float(v_star - v_chosen), 4),
                "edge_vs_sb": round(float(v_chosen - v_sb), 4),
                "human_wr": round(float(human_wr), 4) if human_wr is not None else None,
            }
    replay["mc_audited"] = True
    return replay


def list_saved_replays() -> list[dict[str, Any]]:
    items = []
    for fp in sorted(REPLAY_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True)[:40]:
        try:
            d = json.loads(fp.read_text(encoding="utf-8"))
            opp_names = [
                f"{d['initial_board']['players'][i]['hero_name']}({d['seat_controllers'][i]})"
                for i in range(d["num_players"])
                if i != d["human_seat"]
            ]
            items.append({
                "replay_id": fp.stem,
                "created_at": d.get("created_at", ""),
                "mode": d.get("mode", "1v1"),
                "human_hero": d.get("human_hero", ""),
                "human_role": d.get("human_role", ""),
                "opponents": opp_names,
                "winner_faction": d.get("winner_faction", ""),
                "human_score": d.get("human_score"),
                "resigned": d.get("resigned", False),
                "rounds": d.get("rounds", 0),
                "total_steps": d.get("total_steps", 0),
                "track_mode": d.get("track_mode", "route1"),
                "est_peak_cny": d.get("ds_stats", {}).get("est_peak_cny", 0.0),
                "mc_audited": d.get("mc_audited", False),
                "boss_mode_active": bool(d.get("boss_mode_active", False)),
                "chat_count": len(d.get("chat_history") or []),
            })
        except Exception:
            continue
    return items


class ArenaApp:
    def __init__(
        self,
        local_engine: Any | None = None,
        tts_url: str = "",
        llama_url: str = "http://127.0.0.1:8890",
        lora_root: str = DEFAULT_LORA_ROOT,
        models_dir: str | None = None,
        voices_dir: str | None = None,
    ) -> None:
        self.matches: dict[str, LiveMatch] = {}
        self.http_session: aiohttp.ClientSession | None = None
        self.api_key: str | None = os.environ.get("DEEPSEEK_API_KEY")
        self.local_engine: Any | None = local_engine
        self.tts_url: str = (tts_url or "").rstrip("/")
        self.llama_url: str = (llama_url or "http://127.0.0.1:8890").rstrip("/")
        self.lora_root: str = lora_root
        self._bal_cache: tuple[float, float | None] = (0.0, None)
        self.model_manager = ModelManager(
            project_dir=PROJECT_DIR,
            models_dir=Path(models_dir) if models_dir else None,
            voices_dir=Path(voices_dir) if voices_dir else None,
            llama_url=self.llama_url,
            initial_tts_url=self.tts_url,
            on_llm_attached=self.attach_llama_engine,
            on_tts_changed=self.set_tts_url,
        )
        # Restore user-configured external TTS API if not supplied on CLI
        if (not self.tts_url) and self.model_manager.config.get("tts_mode") == "external_api":
            saved_tts = str(self.model_manager.config.get("tts_api_url") or "").strip().rstrip("/")
            if saved_tts and self.model_manager.probe_tts_endpoint(saved_tts, timeout=1.5).get("ok"):
                self.tts_url = saved_tts

    def attach_llama_engine(self, llama_url: str, label: str = "ib_s258-GGUF (纯本地·2B+8LoRA)") -> None:
        from sgs_engine.llama_local_engine import LlamaServerMultiLoRAEngine
        eng = LlamaServerMultiLoRAEngine(
            base_url=llama_url,
            label=label,
            lora_root_for_cal=self.lora_root if Path(self.lora_root).exists() else None,
        )
        eng.load()
        self.local_engine = eng
        self.model_manager.dev_simulate_missing_llm = False

    def set_tts_url(self, new_url: str) -> None:
        self.tts_url = (new_url or "").strip().rstrip("/")

    def is_llm_effectively_ready(self) -> bool:
        if self.model_manager.dev_simulate_missing_llm:
            return False
        return bool(self.local_engine is not None and self.local_engine.llm is not None)

    def is_tts_effectively_ready(self) -> bool:
        if self.model_manager.dev_simulate_missing_tts:
            return False
        return bool(self.tts_url)

    async def on_startup(self, app: web.Application) -> None:
        self.http_session = aiohttp.ClientSession()
        if not self.is_llm_effectively_ready():
            info = self.model_manager.inspect_llm_files()
            if info.get("files_ready") and info.get("llama_binary_found"):
                def _auto_boot() -> None:
                    ok, msg = self.model_manager.launch_local_llama()
                    print(f"[HSR x SGS AutoBoot] llama-server -> ok={ok} ({msg})", flush=True)
                threading.Thread(target=_auto_boot, daemon=True).start()

    async def on_cleanup(self, app: web.Application) -> None:
        self.model_manager.stop_local_llama()
        if self.http_session is not None:
            await self.http_session.close()

    async def get_balance_cached(self, force: bool = False) -> float | None:
        if not self.api_key or self.http_session is None:
            return None
        now = time.time()
        if not force and now - self._bal_cache[0] < 45 and self._bal_cache[1] is not None:
            return self._bal_cache[1]
        try:
            bal = await fetch_balance(self.http_session, self.api_key)
            self._bal_cache = (now, bal)
            return bal
        except Exception:
            return self._bal_cache[1]

    async def handle_index(self, request: web.Request) -> web.Response:
        return web.Response(text=STATIC_HTML.read_text(encoding="utf-8"), content_type="text/html")

    async def handle_meta(self, request: web.Request) -> web.Response:
        heroes = [
            {
                "hero_id": hid,
                "name": HSR_HEROES[hid].name,
                "max_hp": HSR_HEROES[hid].max_hp,
                "skill_name": HSR_HEROES[hid].skill_name,
                "skill_desc": HSR_HEROES[hid].skill_desc,
            }
            for hid in DEFAULT_HERO_ORDER
        ]
        bal = await self.get_balance_cached(force=request.query.get("refresh") == "1")
        llm_ready = self.is_llm_effectively_ready()
        tts_ready = self.is_tts_effectively_ready()
        hw = self.model_manager.detect_hardware()
        return web.json_response({
            "heroes": heroes,
            "has_local_2b": llm_ready,
            "local_2b_label": (self.local_engine.label if (llm_ready and self.local_engine is not None) else None),
            "local_2b_ready": llm_ready,
            "decision_lora_loaded": bool(llm_ready and self.local_engine is not None and self.local_engine.decision_lora_request is not None),
            "speech_loras": (list(self.local_engine.loaded_speech_heroes) if (llm_ready and self.local_engine is not None) else []),
            "has_tts": tts_ready,
            "tts_scheme": "open_slot_a",
            "model_summary": {
                "llm_ready": llm_ready,
                "tts_ready": tts_ready,
                "recommended_quant": hw.get("recommended_quant", "Q8_0"),
                "gpu_name": hw.get("gpu_name", ""),
                "download_active": bool(self.model_manager._dl_state.get("active")),
                "dev_simulate": {
                    "missing_llm": self.model_manager.dev_simulate_missing_llm,
                    "missing_tts": self.model_manager.dev_simulate_missing_tts,
                },
            },
            "has_deepseek_key": bool(self.api_key),
            "balance_cny": bal,
            "replays": list_saved_replays(),
        })

    async def handle_new_game(self, request: web.Request) -> web.Response:
        body = await request.json()
        mode = body.get("mode", "1v1")
        if mode not in ("1v1", "5p"):
            return web.json_response({"error": "mode must be 1v1 or 5p"}, status=400)
        seed = int(body["seed"]) if body.get("seed") not in (None, "") else random.randint(100000, 999999)
        rng = random.Random(seed * 97 + 13)
        track_mode = body.get("track_mode", "route1")
        opp_engine = body.get("opp_engine", "local_2b")  # "local_2b" | "deepseek" | "strongbot"
        if opp_engine == "local_2b" and not self.is_llm_effectively_ready():
            return web.json_response(
                {
                    "error": "本地 AI 模型尚未下载或启动，请先打开「模型与语音中心」完成本地 LLM 安装后再开始对局。",
                    "error_code": "LLM_NOT_READY",
                },
                status=409,
            )
        if opp_engine == "deepseek" and not self.api_key:
            return web.json_response({"error": "未检测到 DEEPSEEK_API_KEY"}, status=400)

        human_hero = body.get("human_hero", "random")
        force_sw_req = bool(body.get("force_silverwolf", True))
        raw_ai_heroes = body.get("ai_heroes") if isinstance(body.get("ai_heroes"), list) else None
        explicit_ai_set = {
            h for h in (raw_ai_heroes or [])
            if isinstance(h, str) and h in AI_SPEECH_HEROES
        }
        if mode == "1v1":
            req_ds_hero = body.get("ds_hero", "random")
            if isinstance(req_ds_hero, str) and req_ds_hero in AI_SPEECH_HEROES:
                explicit_ai_set.add(req_ds_hero)
        if human_hero not in HSR_HEROES:
            pool = [
                h for h in DEFAULT_HERO_ORDER
                if h not in explicit_ai_set
                and not (mode == "5p" and force_sw_req and h == "silverwolf")
            ]
            if not pool:
                pool = [h for h in DEFAULT_HERO_ORDER if h not in explicit_ai_set] or DEFAULT_HERO_ORDER
            human_hero = rng.choice(pool)

        if mode == "1v1":
            seat_opt = body.get("human_seat", "random")
            human_seat = int(seat_opt) if seat_opt in (0, 1, "0", "1") else rng.choice([0, 1])
            ds_hero = body.get("ds_hero", "random")
            if ds_hero not in AI_SPEECH_HEROES or ds_hero == human_hero:
                ds_hero = rng.choice([h for h in AI_SPEECH_HEROES if h != human_hero])
            hero_ids = [human_hero, ds_hero] if human_seat == 0 else [ds_hero, human_hero]
            roles = None
            opp_ctrl = opp_engine if opp_engine in ("local_2b", "deepseek") else "strongbot"
            controllers = ["human", opp_ctrl] if human_seat == 0 else [opp_ctrl, "human"]
        else:
            want_role = body.get("human_role", "random")
            if want_role not in ("主公", "忠臣", "反贼", "内奸"):
                want_role = rng.choice(["主公", "忠臣", "反贼", "内奸"])
            if want_role == "主公":
                human_seat = 0
                rest = ["忠臣", "反贼", "反贼", "内奸"]
                rng.shuffle(rest)
                roles = ["主公"] + rest
            else:
                human_seat = rng.randint(1, 4)
                rest = ["忠臣", "反贼", "反贼", "内奸"]
                rest.remove(want_role)
                rng.shuffle(rest)
                roles = ["主公", "", "", "", ""]
                roles[human_seat] = want_role
                it = iter(rest)
                for s in range(1, 5):
                    if not roles[s]:
                        roles[s] = next(it)
            other_heroes = [h for h in AI_SPEECH_HEROES if h != human_hero]
            force_sw = bool(body.get("force_silverwolf", True))
            if raw_ai_heroes and len(raw_ai_heroes) == 4:
                slots: list[str | None] = [None, None, None, None]
                used_h: set[str] = {human_hero}
                for i_slot, req_h in enumerate(raw_ai_heroes):
                    if isinstance(req_h, str) and req_h in AI_SPEECH_HEROES and req_h not in used_h:
                        slots[i_slot] = req_h
                        used_h.add(req_h)
                rem_pool = [h for h in AI_SPEECH_HEROES if h not in used_h]
                rng.shuffle(rem_pool)
                empty_idxs = [i for i, v in enumerate(slots) if v is None]
                if force_sw and "silverwolf" in rem_pool and empty_idxs:
                    rem_pool.remove("silverwolf")
                    sw_slot = rng.choice(empty_idxs)
                    slots[sw_slot] = "silverwolf"
                    empty_idxs.remove(sw_slot)
                for idx_e, fill_h in zip(empty_idxs, rem_pool):
                    slots[idx_e] = fill_h
                picked_4 = [h for h in slots if h]
            elif force_sw and "silverwolf" in other_heroes:
                other_heroes.remove("silverwolf")
                rng.shuffle(other_heroes)
                picked_4 = ["silverwolf"] + other_heroes[:3]
                rng.shuffle(picked_4)
            else:
                rng.shuffle(other_heroes)
                picked_4 = other_heroes[:4]
            hero_ids = [""] * 5
            hero_ids[human_seat] = human_hero
            for off, h_pick in enumerate(picked_4):
                hero_ids[(human_seat + 1 + off) % 5] = h_pick
            ai_setup = body.get("ai_setup", "all_ds" if opp_engine == "local_2b" else "1ds_3sb")  # "1ds_3sb" | "all_ds"
            controllers = ["strongbot"] * 5
            controllers[human_seat] = "human"
            if opp_engine in ("local_2b", "deepseek"):
                others = [s for s in range(5) if s != human_seat]
                if ai_setup == "all_ds":
                    for s in others:
                        controllers[s] = opp_engine
                else:
                    ds_seat = rng.choice(others)
                    controllers[ds_seat] = opp_engine

        boss_egg_prob = float(body.get("boss_egg_prob", 0.15 if mode == "5p" else 0.0))
        enabled_speech = (
            set(self.local_engine.loaded_speech_heroes)
            if (self.local_engine is not None and self.local_engine.loaded_speech_heroes)
            else set()
        )
        match = LiveMatch(
            mode=mode,
            seed=seed,
            human_seat=human_seat,
            hero_ids=hero_ids,
            roles=roles,
            seat_controllers=controllers,
            track_mode=track_mode,
            boss_egg_prob=boss_egg_prob,
            enabled_speech_heroes=enabled_speech,
            speech_biases=self.local_engine.speech_biases if self.local_engine is not None else None,
        )
        self.matches[match.gid] = match
        peek = body.get("peek_cot", False)
        return web.json_response(match.serialize_live_view(peek_cot=peek))

    async def handle_get_game(self, request: web.Request) -> web.Response:
        gid = request.match_info["gid"]
        match = self.matches.get(gid)
        if match is None:
            return web.json_response({"error": "对局不存在"}, status=404)
        peek = request.query.get("peek") == "1"
        return web.json_response(match.serialize_live_view(peek_cot=peek))

    async def handle_human_act(self, request: web.Request) -> web.Response:
        gid = request.match_info["gid"]
        match = self.matches.get(gid)
        if match is None:
            return web.json_response({"error": "对局不存在"}, status=404)
        body = await request.json()
        peek = bool(body.get("peek_cot", False))
        async with match.lock:
            try:
                match.human_act(int(body["action"]))
            except Exception as e:
                return web.json_response({"error": str(e)}, status=400)
        return web.json_response(match.serialize_live_view(peek_cot=peek))

    async def handle_ai_step(self, request: web.Request) -> web.Response:
        gid = request.match_info["gid"]
        match = self.matches.get(gid)
        if match is None:
            return web.json_response({"error": "对局不存在"}, status=404)
        body = await request.json() if request.can_read_body else {}
        peek = bool(body.get("peek_cot", False))
        async with match.lock:
            try:
                assert self.http_session is not None
                await match.ai_step(self.http_session, self.api_key, local_engine=self.local_engine)
            except Exception as e:
                return web.json_response({"error": str(e)}, status=400)
        return web.json_response(match.serialize_live_view(peek_cot=peek))

    async def handle_chat(self, request: web.Request) -> web.Response:
        gid = request.match_info["gid"]
        match = self.matches.get(gid)
        if match is None:
            return web.json_response({"error": "对局不存在"}, status=404)
        body = await request.json()
        msg = str(body.get("message") or "").strip()
        peek = bool(body.get("peek_cot", False))
        if not msg:
            return web.json_response({"error": "消息不能为空"}, status=400)
        async with match.lock:
            eff_tts = self.tts_url if self.is_tts_effectively_ready() else ""
            utt = await match.send_human_chat(msg, local_engine=self.local_engine, tts_url=eff_tts)
            view = match.serialize_live_view(peek_cot=peek)
        return web.json_response({
            "spoke": utt is not None,
            "utterance": _serialize_utterance(utt, reveal_think=peek) if utt is not None else None,
            "game": view,
        })

    async def handle_speech_tick(self, request: web.Request) -> web.Response:
        gid = request.match_info["gid"]
        match = self.matches.get(gid)
        if match is None:
            return web.json_response({"error": "对局不存在"}, status=404)
        body = await request.json() if request.can_read_body else {}
        peek = bool(body.get("peek_cot", False))
        # Fast non-blocking check: don't stall on an ongoing AI decision step!
        if match.lock.locked():
            return web.json_response({"spoke": False, "busy": True})
        async with match.lock:
            eff_tts = self.tts_url if self.is_tts_effectively_ready() else ""
            utt = await match.speech_tick(local_engine=self.local_engine, force_urgent=False, tts_url=eff_tts)
            if utt is None:
                return web.json_response({"spoke": False})
            view = match.serialize_live_view(peek_cot=peek)
        return web.json_response({
            "spoke": True,
            "utterance": _serialize_utterance(utt, reveal_think=(peek or match.game.done)),
            "game": view,
        })

    async def handle_resign(self, request: web.Request) -> web.Response:
        gid = request.match_info["gid"]
        match = self.matches.get(gid)
        if match is None:
            return web.json_response({"error": "对局不存在"}, status=404)
        async with match.lock:
            match.resign()
        return web.json_response(match.serialize_live_view(peek_cot=True))

    async def handle_list_replays(self, request: web.Request) -> web.Response:
        return web.json_response({"replays": list_saved_replays()})

    async def handle_get_replay(self, request: web.Request) -> web.Response:
        rid = request.match_info["rid"]
        if not re.match(r"^[A-Za-z0-9_\-]+$", rid):
            return web.json_response({"error": "非法回放 ID"}, status=400)
        fp = REPLAY_DIR / f"{rid}.json"
        if not fp.exists():
            return web.json_response({"error": "回放文件不存在"}, status=404)
        return web.json_response(json.loads(fp.read_text(encoding="utf-8")))

    async def handle_mc_audit(self, request: web.Request) -> web.Response:
        rid = request.match_info["rid"]
        if not re.match(r"^[A-Za-z0-9_\-]+$", rid):
            return web.json_response({"error": "非法回放 ID"}, status=400)
        fp = REPLAY_DIR / f"{rid}.json"
        if not fp.exists():
            return web.json_response({"error": "回放文件不存在"}, status=404)
        replay = json.loads(fp.read_text(encoding="utf-8"))
        if request.query.get("force") == "1" or not replay.get("mc_audited"):
            try:
                loop = asyncio.get_running_loop()
                replay = await loop.run_in_executor(None, run_mc96_audit_on_replay_dict, replay)
                fp.write_text(json.dumps(replay, ensure_ascii=False), encoding="utf-8")
            except Exception as e:
                return web.json_response({"error": f"MC-96 复盘失败：{e}"}, status=400)
        return web.json_response(replay)


    async def handle_tts_health(self, request: web.Request) -> web.Response:
        if (not self.is_tts_effectively_ready()) or self.http_session is None:
            return web.json_response({"status": "disabled"})
        try:
            async with self.http_session.get(f"{self.tts_url}/tts/health", timeout=aiohttp.ClientTimeout(total=5)) as resp:
                return web.json_response(await resp.json(), status=resp.status)
        except Exception as e:
            return web.json_response({"status": "error", "detail": str(e)}, status=502)

    async def handle_tts_stream(self, request: web.Request) -> web.StreamResponse:
        if (not self.is_tts_effectively_ready()) or self.http_session is None:
            return web.json_response({"error": "TTS service not enabled"}, status=503)
        hero_id = request.query.get("hero_id", "")
        text = request.query.get("text", "")
        voice_mode = request.query.get("voice_mode", "")
        if not hero_id or not text:
            return web.json_response({"error": "hero_id and text required"}, status=400)
        params = {"hero_id": hero_id, "text": text, "voice_mode": voice_mode, "use_cache": "true"}
        resp_out = web.StreamResponse(
            status=200,
            headers={"Content-Type": "audio/wav", "Cache-Control": "no-store"},
        )
        await resp_out.prepare(request)
        try:
            async with self.http_session.get(
                f"{self.tts_url}/tts/stream",
                params=params,
                timeout=aiohttp.ClientTimeout(total=60),
            ) as upstream:
                async for chunk in upstream.content.iter_any():
                    if chunk:
                        await resp_out.write(chunk)
        except Exception:
            pass
        try:
            await resp_out.write_eof()
        except Exception:
            pass
        return resp_out


    # ------------------------------------------------------------------
    # Model Hub & Scheme-A Open TTS Slot Endpoints
    # ------------------------------------------------------------------
    async def handle_models_status(self, request: web.Request) -> web.Response:
        loop = asyncio.get_running_loop()
        live_ok = bool(self.local_engine is not None and self.local_engine.llm is not None)
        st = await loop.run_in_executor(None, self.model_manager.get_status, live_ok, self.tts_url)
        return web.json_response(st)

    async def handle_models_download(self, request: web.Request) -> web.Response:
        body = await request.json() if request.can_read_body else {}
        quant = str(body.get("quant") or "Q8_0")
        mirror = str(body.get("mirror") or "auto")
        custom_base_url = str(body.get("custom_base_url") or "")
        try:
            dl = self.model_manager.start_llm_download(quant=quant, mirror=mirror, custom_base_url=custom_base_url)
            return web.json_response({"ok": True, "download": dl})
        except Exception as e:
            return web.json_response({"ok": False, "error": str(e)}, status=400)

    async def handle_models_download_cancel(self, request: web.Request) -> web.Response:
        dl = self.model_manager.cancel_download()
        return web.json_response({"ok": True, "download": dl})

    async def handle_models_launch_llm(self, request: web.Request) -> web.Response:
        body = await request.json() if request.can_read_body else {}
        quant = body.get("quant")
        loop = asyncio.get_running_loop()
        ok, msg = await loop.run_in_executor(None, self.model_manager.launch_local_llama, quant)
        return web.json_response({"ok": ok, "message": msg}, status=(200 if ok else 400))

    async def handle_tts_probe(self, request: web.Request) -> web.Response:
        body = await request.json() if request.can_read_body else {}
        url = str(body.get("url") or "")
        loop = asyncio.get_running_loop()
        res = await loop.run_in_executor(None, self.model_manager.probe_tts_endpoint, url)
        return web.json_response(res, status=(200 if res.get("ok") else 400))

    async def handle_tts_connect(self, request: web.Request) -> web.Response:
        body = await request.json() if request.can_read_body else {}
        url = str(body.get("url") or "")
        loop = asyncio.get_running_loop()
        res = await loop.run_in_executor(None, self.model_manager.connect_tts_api, url)
        return web.json_response(res, status=(200 if res.get("ok") else 400))

    async def handle_tts_disconnect(self, request: web.Request) -> web.Response:
        res = self.model_manager.disconnect_tts()
        return web.json_response(res)

    async def handle_tts_scan_voices(self, request: web.Request) -> web.Response:
        body = await request.json() if request.can_read_body else {}
        folder = str(body.get("voices_dir") or "")
        res = self.model_manager.set_local_voices_dir(folder)
        return web.json_response({"ok": True, "local_voices": res})

    async def handle_tts_import_manifest(self, request: web.Request) -> web.Response:
        body = await request.json() if request.can_read_body else {}
        manifest_url = str(body.get("manifest_url") or "")
        voices_dir = body.get("voices_dir")
        if not body.get("ack_non_commercial"):
            return web.json_response({"ok": False, "error": "请先勾选确认：外部语音清单由您自行提供且仅用于非商业个人娱乐。"}, status=400)
        try:
            loop = asyncio.get_running_loop()
            dl = await loop.run_in_executor(None, self.model_manager.start_voice_manifest_import, manifest_url, voices_dir)
            return web.json_response({"ok": True, "download": dl})
        except Exception as e:
            return web.json_response({"ok": False, "error": str(e)}, status=400)

    async def handle_models_dev_simulate(self, request: web.Request) -> web.Response:
        body = await request.json() if request.can_read_body else {}
        if "missing_llm" in body:
            self.model_manager.dev_simulate_missing_llm = bool(body["missing_llm"])
        if "missing_tts" in body:
            self.model_manager.dev_simulate_missing_tts = bool(body["missing_tts"])
        return web.json_response({
            "ok": True,
            "dev_simulate": {
                "missing_llm": self.model_manager.dev_simulate_missing_llm,
                "missing_tts": self.model_manager.dev_simulate_missing_tts,
            },
        })


def build_app(
    local_engine: Any | None = None,
    tts_url: str = "",
    llama_url: str = "http://127.0.0.1:8890",
    lora_root: str = DEFAULT_LORA_ROOT,
    models_dir: str | None = None,
    voices_dir: str | None = None,
) -> web.Application:
    ctrl = ArenaApp(
        local_engine=local_engine,
        tts_url=tts_url,
        llama_url=llama_url,
        lora_root=lora_root,
        models_dir=models_dir,
        voices_dir=voices_dir,
    )
    app = web.Application()
    app.on_startup.append(ctrl.on_startup)
    app.on_cleanup.append(ctrl.on_cleanup)
    app.router.add_get("/", ctrl.handle_index)
    app.router.add_get("/dev", ctrl.handle_index)
    app.router.add_static("/assets/", ASSETS_DIR, show_index=False)
    app.router.add_get("/api/meta", ctrl.handle_meta)
    app.router.add_get("/api/models/status", ctrl.handle_models_status)
    app.router.add_post("/api/models/download", ctrl.handle_models_download)
    app.router.add_post("/api/models/download/cancel", ctrl.handle_models_download_cancel)
    app.router.add_post("/api/models/launch_llm", ctrl.handle_models_launch_llm)
    app.router.add_post("/api/models/tts/probe", ctrl.handle_tts_probe)
    app.router.add_post("/api/models/tts/connect", ctrl.handle_tts_connect)
    app.router.add_post("/api/models/tts/disconnect", ctrl.handle_tts_disconnect)
    app.router.add_post("/api/models/tts/scan_voices", ctrl.handle_tts_scan_voices)
    app.router.add_post("/api/models/tts/import_manifest", ctrl.handle_tts_import_manifest)
    app.router.add_post("/api/models/dev_simulate", ctrl.handle_models_dev_simulate)
    app.router.add_get("/api/tts/health", ctrl.handle_tts_health)
    app.router.add_get("/api/tts/stream", ctrl.handle_tts_stream)
    app.router.add_post("/api/game/new", ctrl.handle_new_game)
    app.router.add_get("/api/game/{gid}", ctrl.handle_get_game)
    app.router.add_post("/api/game/{gid}/act", ctrl.handle_human_act)
    app.router.add_post("/api/game/{gid}/ai_step", ctrl.handle_ai_step)
    app.router.add_post("/api/game/{gid}/chat", ctrl.handle_chat)
    app.router.add_post("/api/game/{gid}/speech_tick", ctrl.handle_speech_tick)
    app.router.add_post("/api/game/{gid}/resign", ctrl.handle_resign)
    app.router.add_get("/api/replays", ctrl.handle_list_replays)
    app.router.add_get("/api/replays/{rid}", ctrl.handle_get_replay)
    app.router.add_post("/api/replays/{rid}/mc_audit", ctrl.handle_mc_audit)
    return app


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--local-model", default=DEFAULT_LOCAL_2B_CKPT, help="Path to local 2B HF checkpoint; empty disables local 2B")
    ap.add_argument("--local-label", default=DEFAULT_LOCAL_2B_LABEL)
    ap.add_argument("--lora-root", default=DEFAULT_LORA_ROOT, help="Directory holding per-character speech LoRAs")
    ap.add_argument("--decision-lora", default=DEFAULT_DECISION_LORA, help="Optional r<=16 Decision Patch LoRA directory")
    ap.add_argument("--llm-backend", choices=("vllm", "llama"), default="llama", help="Local LLM backend: llama (8G GGUF) or vllm")
    ap.add_argument("--llama-url", default="http://127.0.0.1:8890", help="URL of local llama-server (when --llm-backend llama)")
    ap.add_argument("--tts-url", default="", help="Optional local GPT-SoVITS microservice URL (e.g. http://127.0.0.1:9880)")
    ap.add_argument("--models-dir", default="", help="Directory to store/load downloaded GGUF models")
    ap.add_argument("--voices-dir", default="", help="Directory for Scheme-A user-imported local voices")
    ap.add_argument("--no-local", action="store_true")
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args()
    if args.selftest:
        async def _run_test() -> None:
            eng = None
            if (not args.no_local) and args.local_model and Path(args.local_model).exists():
                eng = Local2BEngine(args.local_model, label=args.local_label, lora_root=args.lora_root, decision_lora_path=args.decision_lora)
                eng.load()
            ctrl = "local_2b" if eng is not None else "strongbot"
            enabled_sp = set(eng.loaded_speech_heroes) if eng is not None else set()
            m = LiveMatch(
                "1v1", 777001, 0, ["trailblazer", "silverwolf"], None, ["human", ctrl], "route1",
                boss_egg_prob=0.0, enabled_speech_heroes=enabled_sp,
                speech_biases=eng.speech_biases if eng is not None else None,
            )
            v0 = m.serialize_live_view()
            assert v0["board"]["players"][1]["hand"] == [], "Opponent hand must be hidden in live view!"
            assert len(v0["board"]["players"][0]["hand"]) > 0
            # Test live human chat -> 2B Silver Wolf LoRA instant reply!
            if eng is not None and "silverwolf" in eng.loaded_speech_heroes:
                utt = await m.send_human_chat("银狼你就这点水平？", local_engine=eng)
                print(f"  [2B SPEECH TEST] human='银狼你就这点水平？' -> SW SAY={utt.say if utt else '[沉默]'} | INTENT={utt.intent if utt else '无'}", flush=True)
            steps = 0
            while not m.game.done and steps < 6:
                if m.game.pending.seat == 0:
                    m.human_act(0)
                else:
                    st = await m.ai_step(None, None, local_engine=eng)
                    if ctrl == "local_2b":
                        print(f"  [2B STEP] act={st['action']} ({st['action_label']}) | dt={st['elapsed_s']}s | ctok={st['ctok']} | strict={st['parse_ok']} | intent={st.get('used_intent','')}", flush=True)
                steps += 1
            m.resign()
            fp = REPLAY_DIR / f"{m.saved_replay_id}.json"
            assert fp.exists(), "Replay file not saved!"
            rp = json.loads(fp.read_text(encoding="utf-8"))
            rp2 = run_mc96_audit_on_replay_dict(rp)
            audited = sum(1 for s in rp2["timeline"] if "mc_audit" in s)
            print(f"[SELFTEST PASS] ctrl={ctrl} loras={sorted(enabled_sp)} steps={len(rp2['timeline'])}, mc_audited={audited}, winner={rp2['winner_faction']}", flush=True)
            assert audited == len(rp2["timeline"]) and audited > 0
            fp.unlink()
        asyncio.run(_run_test())
        return
    local_engine = None
    if not args.no_local:
        if args.llm_backend == "llama":
            from sgs_engine.llama_local_engine import LlamaServerMultiLoRAEngine
            try:
                eng = LlamaServerMultiLoRAEngine(
                    base_url=args.llama_url,
                    label=args.local_label,
                    lora_root_for_cal=args.lora_root if Path(args.lora_root).exists() else None,
                )
                eng.load()
                local_engine = eng
            except Exception as e:
                print(f"[HSR x SGS Arena UI] llama-server at {args.llama_url} not reachable yet ({e}); booting into in-app Model Hub setup mode.", flush=True)
                local_engine = None
        elif args.local_model and Path(args.local_model).exists():
            local_engine = Local2BEngine(args.local_model, label=args.local_label, lora_root=args.lora_root, decision_lora_path=args.decision_lora)
            local_engine.load()
    print(f"[HSR x SGS Arena UI] Starting server on http://{args.host}:{args.port} (backend={args.llm_backend}, local_2b={local_engine is not None}, tts={bool(args.tts_url)}, decision_lora={bool(local_engine and local_engine.decision_lora_request)}, speech_loras={local_engine.loaded_speech_heroes if local_engine else []}) ...", flush=True)
    web.run_app(
        build_app(
            local_engine=local_engine,
            tts_url=args.tts_url,
            llama_url=args.llama_url,
            lora_root=args.lora_root,
            models_dir=args.models_dir or None,
            voices_dir=args.voices_dir or None,
        ),
        host=args.host,
        port=args.port,
        print=None,
    )


if __name__ == "__main__":
    main()
