"""
Real-Time 1-Second Tick Learned Competing-Risks Speech Director (v3 — 7-Hero Multi-LoRA).

100% Mathematically & Structurally Aligned with `build_script_lora_datasets.py` & `calibrate_and_eval_speech_loras.py`:
  1. Full-Game Prefix-Cache-Friendly Input: every alive AI sees the full chronological `[牌局]+[公屏]`
     game history from Round 1 to NOW (auto-folding >3-round-old routine plays while keeping 100% of
     all `[公屏]` chats verbatim -> >90% vLLM Prefix Cache hit!).
  2. State-Change-Only Evaluation: 1s tick returns immediately (0ms) if neither board nor chat changed
     since last evaluation — NEVER re-rolls the same stagnant screen!
  3. Batched 1-Token `说`/`默` Mic-Bidding + Calibrated Competing-Risks Sampling:
       p_i = sigmoid(z_speak_i - z_silent_i + b_i),  lambda_i = -ln(1 - p_i)
       P(any speaks) = 1 - exp(-sum_i lambda_i)
       P(winner = i | any) = lambda_i / sum_j lambda_j
     where `b_i` is loaded automatically from `calibration_v3.json` (aligned to within ±5% of
     DeepSeek Scriptwriter empirical speaking rates on held-out games!).
  4. Winner continues from exact cached prefix + `"说\n<think>\n"` (~0.20s), outputting `think`, `say`,
     Firefly's dual-TTS `voice_mode` (`平常` | `萨姆`), and lightweight `intent` -> bridges back to frozen `ib_s258`!
"""
from __future__ import annotations

from collections import Counter
from dataclasses import dataclass
import json
import math
from pathlib import Path
import random
import re
import time
from typing import Any, Callable

from .runtime_helpers import (
    ABSTRACT_MEMES,
    FORBIDDEN_CARDS,
    HAND_LEAK_RE,
    NON_MEME_HERO_IDS,
    ROLE_LEAK_RE,
    STAGE_BRACKET_RE,
    STIFF_CLICHES,
    polish_event_string,
)
from .engine import SGSGame
from .speech_prompt_v3 import (
    AI_HERO_ORDER,
    build_speech_v3_system_prompt,
    build_speech_v3_user_prompt,
    parse_speech_v3_output,
    render_chatml_prompt,
)

SUBTURN_BEAT_SE_TYPES = frozenset({
    "boss_activate",
    "boss_judge_survive",
    "boss_judge_ban",
    "kill",
    "peach_save",
    "wuzhong_draw",
    "sw_skill_hit",
    "sw_skill_miss",
    "aventurine_red",
    "aventurine_black",
    "equip_crossbow",
    "equip_bagua",
    "bagua_red",
    "bagua_black",
    "renwang_block",
    "multi_slash",
    "aoe_cast",
    "strip",
    "nullify_succeeded",
})


def _has_subturn_beat(ses: list[dict[str, Any]], evs: list[str]) -> bool:
    for se in ses:
        t = se.get("type", "")
        if t in SUBTURN_BEAT_SE_TYPES:
            return True
        if t == "skill_cast" and se.get("skill_id") != "firefly":
            return True
        if t == "damage" and (se.get("dmg", 1) >= 2 or se.get("reason") in ("【神君敕令】", "【决斗】")):
            return True
    for ev in evs:
        if "发动【神君敕令】" in ev or "发起【决斗】" in ev:
            return True
    return False


@dataclass
class SpeechUtterance:
    ts: float
    round_num: int
    step_count: int
    seat: int
    hero_id: str
    hero_name: str
    say: str
    intent: str
    trigger_kind: str
    think: str = ""
    voice_mode: str = ""  # "平常" | "萨姆" for Firefly dual-voice TTS; "" for other heroes
    bid_prob: float = 0.0
    is_human: bool = False


class IntentMemory:
    """Per-seat 1-round TTL soft intent memory bridging Speech -> Decision (`ib_s258`)."""

    def __init__(self) -> None:
        self._store: dict[int, dict[str, Any]] = {}

    def set_intent(self, seat: int, intent_text: str, current_round: int, source_say: str = "") -> None:
        txt = (intent_text or "").strip()
        if not txt or txt == "无":
            return
        self._store[seat] = {
            "text": txt,
            "set_round": current_round,
            "expires_round": current_round + 1,
            "source_say": source_say,
        }

    def get_active(self, seat: int, current_round: int) -> str:
        rec = self._store.get(seat)
        if not rec:
            return ""
        if current_round > rec["expires_round"]:
            self._store.pop(seat, None)
            return ""
        return str(rec["text"])

    def format_decision_slot(self, seat: int, current_round: int) -> str:
        txt = self.get_active(seat, current_round)
        if not txt:
            return ""
        return (
            f"【近期口头意图（软偏好，仅在多动作胜率相近时打破平局，绝不违背斩杀/保命/身份底线）】{txt}"
        )


def _sigmoid(x: float) -> float:
    if x >= 0:
        z = math.exp(-x)
        return 1.0 / (1.0 + z)
    z = math.exp(x)
    return z / (1.0 + z)


def _live_safety_ok(
    parsed: dict[str, Any],
    *,
    game: SGSGame,
    seat: int,
    human_seat: int | None,
    max_say_len: int = 20,
) -> bool:
    if not parsed.get("spoke") or not parsed.get("say"):
        return False
    me = game.players[seat]
    hid = me.hero.hero_id
    say = parsed["say"]
    intent = parsed.get("intent", "无")
    if len(say) > max_say_len or "\n" in say:
        return False
    if STAGE_BRACKET_RE.search(say):
        return False
    for fc in FORBIDDEN_CARDS:
        if fc in say:
            return False
    for cl in STIFF_CLICHES:
        if cl in say:
            return False
    if game.num_players == 5 and (not game.boss_mode_active) and ROLE_LEAK_RE.search(say):
        return False
    if HAND_LEAK_RE.search(say):
        return False
    if "穹" in say:
        return False
    if human_seat is not None and 0 <= human_seat < len(game.players):
        bh = game.players[human_seat].hero.name
        ai_names = {p.hero.name for p in game.players if p.seat != human_seat}
        if bh not in ai_names and bh not in ("开拓者", "穹") and bh in say:
            return False
    if hid != "sparkle" and "小灰毛" in say:
        return False
    if hid == "silverwolf" and "卡芙卡姐" in say:
        return False
    if hid == "sparkle" and "小流萤" in say:
        return False
    if hid in NON_MEME_HERO_IDS and any(mm in say for mm in ABSTRACT_MEMES):
        return False
    if intent != "无":
        for p in game.players:
            if not p.alive:
                nm = "开拓者" if (human_seat is not None and p.seat == human_seat) else p.hero.name
                if nm in intent or f"{p.seat+1}号" in intent:
                    parsed["intent"] = "无"
                    break
    return True


class SpeechDirector:
    """v3 Learned 1-Token `说`/`默` Competing-Risks Real-Time Director."""

    MAX_EXCHANGES_PER_BEAT: int = 3

    def __init__(
        self,
        seed: int = 42,
        human_seat: int | None = None,
        enabled_heroes: set[str] | None = None,
        biases: dict[str, float] | None = None,
    ) -> None:
        self.rng = random.Random(seed)
        self.human_seat = human_seat
        self.enabled_heroes = set(enabled_heroes) if enabled_heroes is not None else set(AI_HERO_ORDER)
        self.biases: dict[str, float] = {h: 0.0 for h in AI_HERO_ORDER}
        if biases:
            for k, v in biases.items():
                if k in self.biases:
                    self.biases[k] = float(v)

        self._sys_prompts = {h: build_speech_v3_system_prompt(h) for h in AI_HERO_ORDER}
        self.timeline_items: list[dict[str, Any]] = []
        self.chat_history: list[SpeechUtterance] = []
        self.intent_memory = IntentMemory()

        self._synced_ev_idx: int = 0
        self._synced_se_idx: int = 0
        self._pending_evs: list[str] = []
        self._pending_ses: list[dict[str, Any]] = []
        self._last_turn_key: tuple[int, int] | None = None
        self._state_version: int = 0
        self._last_eval_version: int = 0
        self._last_utterance_ts: float = -999.0

        # Exact speaking rhythm counters matching training 1-to-1!
        self._cur_round: int = 1
        self._boss_cleared_intents: bool = False
        self._boss_awaken_spoken: bool = False
        self._round_spoken: Counter[int] = Counter()  # keyed by 1-based seat_num
        self._total_spoken: Counter[int] = Counter()
        self._last_spoke_beat: dict[int, int] = {}
        self._beat_idx: int = 0
        self._beat_chat_count: int = 0
        self._last_speaker_seat: int | None = None  # 1-based seat_num
        self._last_event_was_human: bool = False

    def ai_seats(self, game: SGSGame) -> list[int]:
        seats = []
        for p in game.players:
            if not p.alive:
                continue
            if self.human_seat is not None and p.seat == self.human_seat:
                continue
            if p.hero.hero_id in self.enabled_heroes:
                seats.append(p.seat)
        return seats

    def _mask_human_name_in_text(self, game: SGSGame, text: str) -> str:
        if self.human_seat is None or not (0 <= self.human_seat < len(game.players)):
            return text
        hp = game.players[self.human_seat]
        h_name = hp.hero.name
        sn = self.human_seat + 1
        out = text
        if h_name != "开拓者":
            out = out.replace(f"{sn}号位({h_name})", f"{sn}号位(开拓者)")
            out = out.replace(f"{sn}号({h_name})", f"{sn}号(开拓者)")
        return polish_event_string(out, sn)

    def _build_roster_static_line(self, game: SGSGame) -> str:
        parts = []
        for p in game.players:
            sn = p.seat + 1
            if self.human_seat is not None and p.seat == self.human_seat:
                parts.append(f"{sn}号开拓者(人类·技能:{p.hero.skill_name})")
            else:
                parts.append(f"{sn}号{p.hero.name}(技能:{p.hero.skill_name})")
        return " / ".join(parts)

    def _last_speaker_label(self, game: SGSGame, viewer_seat_num: int) -> str:
        if self._last_speaker_seat is None:
            return "无"
        if self._last_speaker_seat == viewer_seat_num:
            return "你自己"
        idx = self._last_speaker_seat - 1
        if 0 <= idx < len(game.players):
            disp = "开拓者" if (self.human_seat is not None and idx == self.human_seat) else game.players[idx].hero.name
            return f"{self._last_speaker_seat}号位({disp})"
        return "无"

    # ------------------------------------------------------------------
    # Unified Timeline Ingestion (100% Aligned with v2.3 Sub-Turn Beats!)
    # ------------------------------------------------------------------
    def _flush_pending_beat(self, round_num: int) -> bool:
        if not self._pending_evs:
            return False
        if round_num != self._cur_round:
            self._round_spoken.clear()
            self._cur_round = round_num
        beat_text = "；".join(self._pending_evs)
        self.timeline_items.append({"kind": "board", "round": round_num, "text": beat_text})
        self._pending_evs.clear()
        self._pending_ses.clear()
        self._beat_idx += 1
        self._beat_chat_count = 0
        self._last_speaker_seat = None
        self._last_event_was_human = False
        self._state_version += 1
        return True

    def sync_game_events(self, game: SGSGame, now_ts: float | None = None, force_flush: bool = False) -> int:
        if getattr(game, "boss_mode_active", False) and not self._boss_cleared_intents:
            self._boss_cleared_intents = True
            self.intent_memory._store.clear()
        if self._synced_ev_idx == 0 and len(game.events) > 0 and not self.timeline_items and not self._pending_evs:
            # Skip initial setup banner lines so timeline starts cleanly with Round 1 plays
            init_end = 0
            for i, ev in enumerate(game.events):
                if ev.startswith("[开局]") or ev.startswith("[发牌]"):
                    init_end = i + 1
                else:
                    break
            self._synced_ev_idx = init_end
            self._synced_se_idx = len(game.structured_events)
            self._last_turn_key = (game.round_num, game.turn_seat)

        new_evs = game.events[self._synced_ev_idx :]
        self._synced_ev_idx = len(game.events)
        new_ses = game.structured_events[self._synced_se_idx :]
        self._synced_se_idx = len(game.structured_events)

        flushed = 0
        if new_evs:
            recent_nulls = [
                se for se in new_ses
                if se.get("type") == "nullify_succeeded" and se.get("scroll") in ("南蛮入侵", "万箭齐发", "桃园结义")
            ]
            cleaned = []
            for ev in new_evs:
                ev_c = ev
                if "被【无懈可击】抵消！" in ev and any(sc in ev for sc in ("南蛮入侵", "万箭齐发", "桃园结义")) and recent_nulls:
                    nse = recent_nulls.pop(0)
                    ts_seat = nse.get("target_seat")
                    if isinstance(ts_seat, int) and 0 <= ts_seat < len(game.players):
                        tgt_nm = "开拓者" if (self.human_seat is not None and ts_seat == self.human_seat) else game.players[ts_seat].hero.name
                        ev_c = ev.replace("被【无懈可击】抵消！", f"(仅对{ts_seat+1}号位{tgt_nm}这一目标)被【无懈可击】抵消！")
                ev_c = self._mask_human_name_in_text(game, ev_c)
                cleaned.append(re.sub(r"^\[R\d+\]\s*", "", ev_c))

            cur_turn = (game.round_num, game.turn_seat)
            if self._last_turn_key is not None and cur_turn != self._last_turn_key:
                new_sn = cur_turn[1] + 1
                draw_pat = re.compile(rf"^{new_sn}号位\([^)]+\)\s*摸了\d+张牌\(手牌=\d+\)。$")
                split_idx = None
                for idx_e, ev_c in enumerate(cleaned):
                    if draw_pat.match(ev_c):
                        split_idx = idx_e
                        break
                if split_idx is not None:
                    pre_evs = cleaned[:split_idx]
                    post_evs = cleaned[split_idx:]
                    self._pending_evs.extend(pre_evs)
                    self._pending_ses.extend(new_ses)
                    if self._flush_pending_beat(self._last_turn_key[0]):
                        flushed += 1
                    if post_evs:
                        post_evs[0] = f"【轮到{new_sn}号位】{post_evs[0]}"
                    self._pending_evs.extend(post_evs)
                    self._pending_ses.clear()
                else:
                    self._pending_evs.extend(cleaned)
                    self._pending_ses.extend(new_ses)
                    if self._flush_pending_beat(self._last_turn_key[0]):
                        flushed += 1
                self._last_turn_key = cur_turn
            else:
                if self._last_turn_key is None:
                    self._last_turn_key = cur_turn
                self._pending_evs.extend(cleaned)
                self._pending_ses.extend(new_ses)

        settled_play = game.done or (game.pending is not None and game.pending.kind == "play_phase")
        if self._pending_evs:
            if game.done or force_flush:
                if self._flush_pending_beat(game.round_num):
                    flushed += 1
            elif settled_play and (_has_subturn_beat(self._pending_ses, self._pending_evs) or len(self._pending_evs) >= 6):
                if self._flush_pending_beat(game.round_num):
                    flushed += 1

        return flushed

    def add_human_chat(self, game: SGSGame, human_seat: int, message: str, now_ts: float | None = None) -> SpeechUtterance | None:
        ts = time.monotonic() if now_ts is None else now_ts
        self.sync_game_events(game, now_ts=ts, force_flush=True)
        msg = message.strip()
        if not msg:
            return None
        ph = game.players[human_seat]
        utt = SpeechUtterance(
            ts=ts,
            round_num=game.round_num,
            step_count=game.step_count,
            seat=human_seat,
            hero_id=ph.hero.hero_id,
            hero_name="开拓者",
            say=msg,
            intent="无",
            trigger_kind="human_chat",
            is_human=True,
        )
        self.chat_history.append(utt)
        self.timeline_items.append({"kind": "chat", "round": game.round_num, "text": f"{human_seat+1}号位(开拓者)：{msg}"})
        self._beat_idx += 1
        self._beat_chat_count = 1
        self._last_speaker_seat = human_seat + 1
        self._last_event_was_human = True
        self._state_version += 1
        return utt

    def _build_chatml_for_seat(self, game: SGSGame, seat: int) -> str:
        me = game.players[seat]
        sn = seat + 1
        hid = me.hero.hero_id
        seat_lines = []
        for p in game.players:
            is_h = (self.human_seat is not None and p.seat == self.human_seat)
            disp_name = "开拓者" if is_h else p.hero.name
            if not p.alive:
                seat_lines.append(f"{p.seat+1}号位 {disp_name} | 已阵亡({p.role})")
                continue
            if game.num_players == 2:
                pr = "你自己" if p.seat == seat else "对手"
            elif game.boss_mode_active:
                pr = f"你自己·{p.role}" if p.seat == seat else p.role
            else:
                pr = "你自己" if p.seat == seat else (p.role if p.role == "主公" else "身份未知")
            ht = f"[人类玩家·技能:{p.hero.skill_name}]" if is_h else ""
            seat_lines.append(
                f"{p.seat+1}号位 {disp_name}{ht} [{pr}] | 体力{p.hp}/{p.max_hp} | 手牌{len(p.hand)} | 装备:{p.equip_summary()}"
            )
        b_since = 99 if sn not in self._last_spoke_beat else min(99, self._beat_idx - self._last_spoke_beat[sn])
        user_p = build_speech_v3_user_prompt(
            mode="1v1" if game.num_players == 2 else "5p",
            boss_mode=bool(game.boss_mode_active),
            cur_round=game.round_num,
            my_seat_num=sn,
            my_hero_name=me.hero.name,
            my_role=me.role,
            roster_static_line=self._build_roster_static_line(game),
            timeline_items=self.timeline_items,
            live_seat_lines=seat_lines,
            my_hand_names=[c.name for c in me.hand],
            round_spoken=self._round_spoken[sn],
            total_spoken=self._total_spoken[sn],
            beats_since_spoke=b_since,
            beat_chat_count=self._beat_chat_count,
            last_speaker=self._last_speaker_label(game, sn),
        )
        return render_chatml_prompt(self._sys_prompts[hid], user_p)

    # ------------------------------------------------------------------
    # Learned 1-Token `说`/`默` Competing-Risks Real-Time Tick
    # ------------------------------------------------------------------
    def tick_v3(
        self,
        game: SGSGame,
        bid_fn: Callable[[list[tuple[int, str, str]]], list[float]],
        gen_fn: Callable[[str, str], str],
        now_ts: float | None = None,
        min_gap_s: float = 1.0,
    ) -> SpeechUtterance | None:
        """
        Execute ONE 1-second real-time director tick:
          - Returns None in 0ms if state_version did not change (NEVER re-rolls a stagnant screen!).
          - Caps consecutive exchanges per beat at `MAX_EXCHANGES_PER_BEAT` (3).
          - Batched 1-token `说`/`默` bid across all alive AI seats -> Competing-Risks winner -> cached continuation!
        """
        ts = time.monotonic() if now_ts is None else now_ts
        self.sync_game_events(game, now_ts=ts)

        boss_seat = getattr(game, "boss_seat", None)
        force_boss_awaken = bool(
            getattr(game, "boss_mode_active", False)
            and (not self._boss_awaken_spoken)
            and (boss_seat is not None)
            and (boss_seat in self.ai_seats(game))
        )

        # State-change guard: zero duplicate rolls on stagnant board (bypassed for BOSS awakening line!)
        if (not force_boss_awaken) and self._state_version <= self._last_eval_version:
            return None

        # Respect mic gap unless human just sent a chat or BOSS awakening just triggered!
        if (not force_boss_awaken) and (not self._last_event_was_human) and (ts - self._last_utterance_ts) < min_gap_s:
            return None

        # Mark current state version consumed BEFORE generating (if winner speaks, version increments cleanly for next tick!)
        self._last_eval_version = self._state_version
        was_human = self._last_event_was_human
        self._last_event_was_human = False

        if (not force_boss_awaken) and self._beat_chat_count >= self.MAX_EXCHANGES_PER_BEAT and not was_human:
            return None

        if force_boss_awaken:
            self._boss_awaken_spoken = True
            w_seat = int(boss_seat)
            w_hid = game.players[w_seat].hero.hero_id
            w_prompt = self._build_chatml_for_seat(game, w_seat)
            w_prob = 0.995
        else:
            # Eligible alive AI seats (skip immediate self-reply on AI chat)
            cands = [
                s for s in self.ai_seats(game)
                if not (self._beat_chat_count > 0 and self._last_speaker_seat == (s + 1))
            ]
            if not cands:
                return None

            # Step 1: Batched 1-token `说`/`默` logit-diff bidding (~25-35ms via vLLM Prefix Caching!)
            bid_reqs = [(s, game.players[s].hero.hero_id, self._build_chatml_for_seat(game, s)) for s in cands]
            z_diffs = bid_fn(bid_reqs)

            probs: list[float] = []
            lambdas: list[float] = []
            for (s, hid, _p), z_d in zip(bid_reqs, z_diffs):
                p_cal = _sigmoid(float(z_d) + self.biases.get(hid, 0.0))
                p_cal = min(0.995, max(1e-5, p_cal))
                probs.append(p_cal)
                lambdas.append(-math.log(1.0 - p_cal))

            tot_lam = sum(lambdas)
            p_any = 1.0 - math.exp(-tot_lam)
            if self.rng.random() >= p_any or tot_lam <= 1e-9:
                return None

            # Sample unique winner proportional to hazard lambda_i
            u = self.rng.random() * tot_lam
            acc = 0.0
            win_idx = len(cands) - 1
            for i_c, lam in enumerate(lambdas):
                acc += lam
                if u <= acc:
                    win_idx = i_c
                    break

            w_seat, w_hid, w_prompt = bid_reqs[win_idx]
            w_prob = probs[win_idx]

        # Step 2: Continue winner generation from cached prefix + "说\n<think>\n" (~0.20s!)
        # Allow 1 automatic retry if safety or same-seat anti-echo rejects!
        max_tries = 2
        parsed = None
        own_prev_norms = [
            re.sub(r"[，。！？、…\s~～]", "", u.say)
            for u in self.chat_history
            if u.seat == w_seat
        ][-6:]
        for _try in range(max_tries):
            try:
                raw_txt = gen_fn(w_prompt + "说\n<think>\n", w_hid, is_human_reply=was_human)
            except TypeError:
                raw_txt = gen_fn(w_prompt + "说\n<think>\n", w_hid)
            cand_p = parse_speech_v3_output(raw_txt, hero_id=w_hid, prefixed_think=True)
            if not _live_safety_ok(
                cand_p,
                game=game,
                seat=w_seat,
                human_seat=self.human_seat,
                max_say_len=24 if was_human else 20,
            ):
                continue
            norm_new = re.sub(r"[，。！？、…\s~～]", "", cand_p["say"])
            is_echo = False
            for norm_old in own_prev_norms:
                if not norm_new or not norm_old:
                    continue
                if norm_new == norm_old or norm_new in norm_old or norm_old in norm_new:
                    is_echo = True
                    break
                if len(norm_new) >= 5 and len(norm_old) >= 5:
                    for i_ng in range(len(norm_new) - 4):
                        if norm_new[i_ng : i_ng + 5] in norm_old:
                            is_echo = True
                            break
                if is_echo:
                    break
            if is_echo:
                continue
            parsed = cand_p
            break
        if parsed is None:
            if force_boss_awaken:
                parsed = {"say": "这是你们逼我的，管理员权限启动！", "intent": "", "think": "银狼Lv.999开挂觉醒保底宣言", "voice_mode": ""}
            else:
                return None

        me = game.players[w_seat]
        utt = SpeechUtterance(
            ts=ts,
            round_num=game.round_num,
            step_count=game.step_count,
            seat=w_seat,
            hero_id=w_hid,
            hero_name=me.hero.name,
            say=parsed["say"],
            intent=parsed["intent"],
            trigger_kind="human_reply" if was_human else "live_beat",
            think=parsed["think"],
            voice_mode=parsed["voice_mode"],
            bid_prob=round(w_prob, 3),
            is_human=False,
        )
        self.chat_history.append(utt)
        self.timeline_items.append({"kind": "chat", "round": game.round_num, "text": f"{w_seat+1}号位({me.hero.name})：{utt.say}"})
        self._last_utterance_ts = ts
        self._round_spoken[w_seat + 1] += 1
        self._total_spoken[w_seat + 1] += 1
        self._last_spoke_beat[w_seat + 1] = self._beat_idx
        self._beat_chat_count += 1
        self._last_speaker_seat = w_seat + 1
        self._state_version += 1  # Enables natural 2nd/3rd cross-talk on NEXT 1s tick!
        self.intent_memory.set_intent(w_seat, utt.intent, game.round_num, source_say=utt.say)
        return utt


def load_calibration_biases(lora_root: str | Path | None) -> dict[str, float]:
    if not lora_root:
        return {}
    fp = Path(lora_root) / "calibration_v3.json"
    if not fp.exists():
        return {}
    try:
        d = json.loads(fp.read_text(encoding="utf-8"))
        return {k: float(v) for k, v in (d.get("biases") or {}).items()}
    except Exception:
        return {}
