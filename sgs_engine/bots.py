"""
Three-tier deterministic rule-based bots for HSR x SGS Arena:
  1. RandomBot          : Baseline random legal play (light pass-avoidance).
  2. BasicBot           : Novice human player (heals, equips, attacks obvious enemy).
  3. StrongHeuristicBot : Solid experienced human player (tracks dynamic identity
                          suspicion from public events, executes combo ordering
                          [无中 -> 拆顺 -> 技能 -> 装备 -> 酒 -> 杀], Renegade
                          table balancing, smart nullify/dying/discard priorities).
"""
from __future__ import annotations

import random
import re
from typing import Any

from .engine import Action, PendingDecision, SGSGame


class BaseBot:
    name: str = "BaseBot"

    def act(self, game: SGSGame, dec: PendingDecision) -> int:
        raise NotImplementedError


class RandomBot(BaseBot):
    name = "RandomBot"

    def __init__(self, seed: int = 0) -> None:
        self.rng = random.Random(seed)

    def act(self, game: SGSGame, dec: PendingDecision) -> int:
        acts = dec.legal_actions
        if len(acts) == 1:
            return 0
        if dec.kind == "play_phase" and len(acts) > 1 and self.rng.random() < 0.78:
            non_pass = [a.idx for a in acts if a.kind != "pass"]
            if non_pass:
                return self.rng.choice(non_pass)
        return self.rng.randrange(len(acts))


_ATK_LORD_RE = re.compile(
    r"(\d)号位.*(?:对\s*(?:1号位|主公).*(?:杀|决斗|过河拆桥|顺手牵羊|猛攻|焦土强袭)|"
    r"(?:劈向|指向|重创|击伤|拆掉|杀)\s*(?:1号位|主公)|"
    r"植入弱点.*(?:1号位|主公))"
)
_HELP_LORD_RE = re.compile(
    r"(\d)号位.*(?:救了\s*(?:1号位|主公)|为\s*(?:1号位|主公).*回1血|令\s*(?:1号位|主公).*摸2张牌)"
)
_KILL_RE1 = re.compile(r"(\d)号位.*被\s*(\d)号位.*击杀.*【(反贼|忠臣)】")
_KILL_RE2 = re.compile(r"(\d)号位.*击杀\s*(\d)号位.*(反贼|忠臣)")
_ATK_ANY_RE = re.compile(r"(\d)号位.*(?:对\s*(\d)号位.*(?:杀|决斗|过河拆桥|顺手牵羊)|(?:劈向|指向)\s*(\d)号位|植入弱点.*令\s*(\d)号位)")
_HELP_ANY_RE = re.compile(r"(\d)号位.*(?:救了\s*(\d)号位|为\s*(\d)号位.*回1血|令\s*(\d)号位.*摸2张牌)")


def infer_rebel_suspicion(game: SGSGame, viewer_seat: int) -> dict[int, float]:
    """
    Estimate each alive seat's probability/score of being Rebel-aligned (+ = Rebel, - = Loyalist/Lord).
    Uses ONLY public information (seat 0 is Lord, dead roles revealed, public event log).
    Incrementally caches parsed event scores on `game._ev_susp_cache` for 5x+ faster MC rollouts!
    """
    if game.num_players == 2:
        return {0: -10.0, 1: 10.0}
    cache = getattr(game, "_ev_susp_cache", None)
    n_ev = len(game.events)
    if cache is not None and cache[0] <= n_ev:
        start_i, base = cache[0], list(cache[1])
    else:
        start_i, base = 0, [-10.0, 0.0, 0.0, 0.0, 0.0]

    for ev in game.events[start_i:]:
        mk1 = _KILL_RE1.search(ev)
        if mk1:
            killer = int(mk1.group(2)) - 1
            vrole = mk1.group(3)
            if killer != 0:
                base[killer] += -2.8 if vrole == "反贼" else 2.8
            continue
        mk2 = _KILL_RE2.search(ev)
        if mk2:
            killer = int(mk2.group(1)) - 1
            vrole = mk2.group(3)
            if killer != 0:
                base[killer] += -2.8 if vrole == "反贼" else 2.8
            continue
        m = _ATK_LORD_RE.search(ev)
        if m:
            s = int(m.group(1)) - 1
            if s != 0:
                base[s] += 3.0
            continue
        m = _HELP_LORD_RE.search(ev)
        if m:
            s = int(m.group(1)) - 1
            if s != 0:
                base[s] -= 3.5
            continue
        m = _ATK_ANY_RE.search(ev)
        if m:
            src = int(m.group(1)) - 1
            dst_str = m.group(2) or m.group(3) or m.group(4)
            dst = int(dst_str) - 1 if dst_str else -1
            if src != 0 and dst > 0:
                if not game.players[dst].alive:
                    if game.players[dst].role == "反贼":
                        base[src] -= 2.2
                    elif game.players[dst].role == "忠臣":
                        base[src] += 2.2
                else:
                    if base[dst] >= 2.5:
                        base[src] -= 1.0
                    elif base[dst] <= -2.5:
                        base[src] += 1.0
        m = _HELP_ANY_RE.search(ev)
        if m:
            src = int(m.group(1)) - 1
            dst_str = m.group(2) or m.group(3) or m.group(4)
            if dst_str:
                dst = int(dst_str) - 1
                if src != 0 and dst != 0:
                    if base[dst] >= 2.5:
                        base[src] += 1.5
                    elif base[dst] <= -2.5:
                        base[src] -= 1.5

    game._ev_susp_cache = (n_ev, list(base))  # type: ignore[attr-defined]
    susp: dict[int, float] = {s: base[s] for s in range(5)}

    # Known dead roles update remaining counts
    dead_rebels = sum(1 for p in game.players if not p.alive and p.role == "反贼")
    dead_loyal = sum(1 for p in game.players if not p.alive and p.role == "忠臣")

    # Viewer knows their own role!
    me = game.players[viewer_seat]
    if me.role == "忠臣":
        susp[viewer_seat] = -8.0
    elif me.role == "反贼":
        susp[viewer_seat] = +8.0
    # If dead_loyal == 1, all remaining non-Lord alive players are Rebels/Renegade!
    if dead_loyal >= 1:
        for s in range(1, 5):
            if game.players[s].alive and s != viewer_seat:
                susp[s] += 2.5
    # If dead_rebels == 2, all remaining unknown are Loyalist or Renegade
    if dead_rebels >= 2:
        for s in range(1, 5):
            if game.players[s].alive and s != viewer_seat and susp[s] > 0:
                susp[s] *= 0.5
    return susp


def target_hostility(game: SGSGame, viewer_seat: int, target_seat: int, susp: dict[int, float]) -> float:
    """Positive = want to attack/hurt target_seat; Negative = ally / want to protect!"""
    if viewer_seat == target_seat:
        return -10.0
    me = game.players[viewer_seat]
    tp = game.players[target_seat]
    if not tp.alive:
        return 0.0
    if game.num_players == 2:
        return 10.0 + (4.0 if tp.hp <= 2 else 0.0)

    if getattr(game, "boss_mode_active", False):
        if me.role == "银狼BOSS":
            return 10.0 + (4.0 if tp.hp <= 2 else 0.0)
        if me.role == "讨伐同盟":
            if tp.role == "银狼BOSS":
                return 14.0 + (5.0 if tp.hp <= 2 else 0.0)
            return -12.0  # Fellow alliance member: protect & heal, NEVER friendly-fire!

    if me.role == "反贼":
        if target_seat == 0:
            return 10.0 + (4.0 if tp.hp <= 2 else 0.0)  # Primary objective: kill Lord!
        if susp[target_seat] <= -1.5:
            return 5.5  # Suspected Loyalist
        if susp[target_seat] >= 2.0:
            return -6.0  # Fellow Rebel
        return 0.5  # Unknown

    if me.role in ("主公", "忠臣"):
        if target_seat == 0:
            return -100.0  # Loyalist NEVER attacks Lord!
        dead_rebels = sum(1 for pp in game.players if (not pp.alive) and pp.role == "反贼")
        dead_loyal = sum(1 for pp in game.players if (not pp.alive) and pp.role == "忠臣")
        # Pigeonhole Fix: if both Rebels are dead and viewer IS Loyalist, the remaining non-Lord seat is 100% Renegade!
        if me.role == "忠臣" and dead_rebels >= 2:
            return 9.0
        # Pigeonhole Fix: if Loyalist is already dead, ALL remaining non-Lord seats are enemies for Lord!
        if me.role == "主公" and dead_loyal >= 1:
            return 8.5
        # 3-player endgame for Lord (2 rebels dead -> 1 Loyalist + 1 Renegade alive):
        # avoid blind friendly-fire on the more helpful seat; focus the less loyal / more suspicious seat!
        if me.role == "主公" and dead_rebels >= 2:
            other_non_lord = [s for s in range(1, 5) if game.players[s].alive]
            if len(other_non_lord) == 2:
                peer = other_non_lord[1] if other_non_lord[0] == target_seat else other_non_lord[0]
                if susp[target_seat] < susp[peer] - 0.5:
                    return -4.5  # More likely Loyalist -> do not kill!
                if susp[target_seat] > susp[peer] + 0.5:
                    return 7.5   # More likely Renegade -> pressure!
        if susp[target_seat] >= 1.0:
            return 6.0 + min(4.0, susp[target_seat])
        if susp[target_seat] <= -1.5:
            return -5.0  # Likely Loyalist
        # Unknown non-Lord seat: mild positive target (3 of 4 non-Lord seats are enemies for Lord)
        return 2.0 if me.role == "主公" else 1.5

    # 内奸 (Renegade): dynamic balance!
    alive_others = [s for s in game.alive_seats() if s != viewer_seat]
    if len(alive_others) == 1 and alive_others[0] == 0:
        return 10.0  # 1v1 endgame vs Lord -> go for the kill!
    lord = game.players[0]
    if target_seat == 0:
        # Don't kill Lord while Rebels are alive! Only poke if Lord is super healthy & Rebels dying
        return -7.0 if lord.hp <= 2 else -1.5
    # Prefer eliminating strongest Rebel first, or whoever threatens balance
    if susp[target_seat] >= 1.5:
        return 6.5
    return 3.0


class BasicBot(BaseBot):
    """Novice human baseline: knows basic role rules (Lord vs Rebel), NO event deduction, NO combo order."""
    name = "BasicBot"

    def __init__(self, seed: int = 0) -> None:
        self.rng = random.Random(seed)

    def act(self, game: SGSGame, dec: PendingDecision) -> int:
        acts = dec.legal_actions
        me = game.players[dec.seat]

        if dec.kind in ("respond_dodge", "respond_slash"):
            return 1 if len(acts) > 1 else 0

        if dec.kind == "respond_dying":
            v = dec.context["victim"]
            if v == dec.seat:
                return 1
            if me.role == "忠臣" and v == 0:
                return 1
            if me.role == "讨伐同盟" and game.players[v].role == "讨伐同盟":
                return 1
            return 0

        if dec.kind == "respond_nullify":
            t = dec.context.get("target_seat")
            neg = dec.context.get("negated", False)
            sc = dec.context.get("scroll_name", "")
            if not neg and t == dec.seat and sc in ("决斗", "顺手牵羊"):
                return 1
            return 0

        if dec.kind == "respond_kafka":
            return 1 if (me.hp <= 1 and len(acts) > 1) else 0

        if dec.kind == "discard_phase":
            # Novice: only avoids discarding 桃; otherwise picks first card naively
            for a in acts:
                if "【桃】" not in a.label:
                    return a.idx
            return 0

        # play_phase (novice: heals if low HP, equips first weapon/armor blindly, attacks obvious target without combo order!)
        if me.hp <= 2:
            for a in acts:
                if a.kind == "play_card" and "【桃】" in a.label:
                    return a.idx

        # Novice does NOT track public event suspicion — only uses seat 0 = Lord!
        pass_idx = next((a.idx for a in acts if a.kind == "pass"), len(acts) - 1)
        cand: list[int] = []
        lord_hits: list[int] = []
        non_lord_hits: list[int] = []
        for a in acts:
            if a.kind == "pass":
                continue
            if a.kind == "play_card" and ("【桃】" in a.label or "【无中生有】" in a.label):
                cand.append(a.idx)
            elif a.kind == "play_card" and a.label.startswith("装备 "):
                cand.append(a.idx)
            elif a.kind == "use_skill" and a.skill_id == "aventurine":
                cand.append(a.idx)
            elif a.kind == "play_card" and any(k in a.label for k in ("南蛮入侵", "万箭齐发")):
                cand.append(a.idx)
            elif a.target is not None and a.target != dec.seat:
                if "假面剧场" in a.label or "冰晶照拂" in a.label:
                    if me.role == "忠臣" and a.target == 0:
                        cand.append(a.idx)
                elif a.target == 0:
                    lord_hits.append(a.idx)
                else:
                    non_lord_hits.append(a.idx)

        if me.role in ("红方", "蓝方"):
            # 1v1 Novice: attacks opponent blindly without combo order
            opp_hits = lord_hits + non_lord_hits
            if opp_hits:
                return opp_hits[0]
            return cand[0] if cand else pass_idx
        if me.role == "银狼BOSS":
            opp_hits = lord_hits + non_lord_hits
            if opp_hits:
                return opp_hits[0]
            return cand[0] if cand else pass_idx
        if me.role == "讨伐同盟":
            boss_seat = getattr(game, "boss_seat", None)
            boss_hits = [a.idx for a in acts if a.target == boss_seat and a.kind in ("play_card", "use_skill") and "假面剧场" not in a.label and "冰晶照拂" not in a.label]
            if boss_hits:
                return boss_hits[0]
            return cand[0] if cand else pass_idx
        if me.role == "反贼":
            if lord_hits:
                return lord_hits[0]
            if cand:
                return cand[0]
            return non_lord_hits[0] if non_lord_hits else pass_idx
        if me.role == "忠臣":
            # Loyalist never directly targets Lord, but plays naively otherwise
            if non_lord_hits:
                return non_lord_hits[0]
            return cand[0] if cand else pass_idx
        if me.role == "主公":
            if non_lord_hits:
                return non_lord_hits[0]
            return cand[0] if cand else pass_idx
        # 内奸 (novice): hits non-Lord if alive, else Lord
        if non_lord_hits:
            return non_lord_hits[0]
        if lord_hits and len(game.alive_seats()) <= 2:
            return lord_hits[0]
        return cand[0] if cand else pass_idx


class StrongHeuristicBot(BaseBot):
    """Experienced human-level rule AI: suspicion tracking, combo order, lethal check, smart defense."""
    name = "StrongHeuristicBot"

    def __init__(self, seed: int = 0) -> None:
        self.rng = random.Random(seed)

    def act(self, game: SGSGame, dec: PendingDecision) -> int:
        acts = dec.legal_actions
        me = game.players[dec.seat]
        susp = infer_rebel_suspicion(game, dec.seat)

        if dec.kind == "respond_dodge":
            if len(acts) == 1:
                return 0
            dmg = dec.context.get("dmg", 1)
            # Aventurine at high HP may tank 1 dmg for draw if low on dodges; otherwise dodge!
            if game.use_skills and me.hero.hero_id == "aventurine" and dmg == 1 and me.hp >= 3 and sum(1 for c in me.hand if c.name == "闪") == 1:
                return 0
            return 1

        if dec.kind == "respond_slash":
            return 1 if len(acts) > 1 else 0

        if dec.kind == "respond_dying":
            v = dec.context["victim"]
            if v == dec.seat:
                # Prefer 酒 over 桃 when saving self so 桃 stays flexible!
                for a in acts:
                    if a.kind == "respond_yes" and "【酒】" in a.label:
                        return a.idx
                return 1
            h = target_hostility(game, dec.seat, v, susp)
            # Loyalist & Renegade (early) save Lord; Rebel saves obvious fellow Rebel!
            if h <= -3.0:
                return 1
            if me.role == "内奸" and v == 0 and len(game.alive_seats()) >= 3:
                return 1
            return 0

        if dec.kind == "respond_nullify":
            sc = dec.context.get("scroll_name", "")
            u = dec.context.get("user_seat")
            t = dec.context.get("target_seat")
            neg = dec.context.get("negated", False)
            if t is None:
                return 0
            h_t = target_hostility(game, dec.seat, t, susp)
            if sc in ("无中生有", "桃园结义"):
                # Beneficial to target -> nullify if target is strong enemy & currently NOT negated
                if (not neg) and h_t >= 5.0 and (sc == "无中生有" or game.players[t].hp < game.players[t].max_hp):
                    return 1
                if neg and h_t <= -4.0 and sc == "无中生有":
                    return 1
                return 0
            else:
                # Harmful scroll (拆/顺/决斗/南蛮/万箭) -> protect self or critical ally!
                if not neg:
                    if t == dec.seat and (me.hp <= 2 or sc in ("顺手牵羊", "决斗")):
                        return 1
                    if h_t <= -5.0 and game.players[t].hp <= 2:
                        return 1
                else:
                    # Counter-nullify if we want lethal damage on low-HP primary enemy!
                    if h_t >= 8.0 and game.players[t].hp <= 1:
                        return 1
                return 0

        if dec.kind == "respond_kafka":
            if len(acts) == 1:
                return 0
            if me.hp <= 2 or (game.use_skills and me.hero.hero_id != "aventurine" and len(me.hand) >= 3):
                # Give lowest value card instead of losing HP
                prio = {"杀": 1, "过河拆桥": 3, "决斗": 4, "闪": 6, "酒": 7, "无懈可击": 8, "桃": 10}
                best_i, best_p = 1, 99
                for a in acts[1:]:
                    c = next((x for x in me.hand if x.cid == a.card_cid), None)
                    pv = prio.get(c.name, 2) if c else 2
                    if pv < best_p:
                        best_p, best_i = pv, a.idx
                return best_i
            return 0

        if dec.kind == "discard_phase":
            # Smart keep priority: 桃 > 闪 > 无懈 > 酒 > 无中 > 顺手 > 拆 > 决斗 > 杀
            keep = {"桃": 100, "闪": 90, "无懈可击": 85, "酒": 78, "无中生有": 75, "顺手牵羊": 70, "过河拆桥": 60, "决斗": 55, "南蛮入侵": 50, "万箭齐发": 48, "桃园结义": 35, "杀": 20}
            # Don't hoard more than 2 闪 if we have 杀 and full HP
            n_dodges = sum(1 for c in me.hand if c.name == "闪")
            best_i, best_score = 0, 9999
            for a in acts:
                c = next((x for x in me.hand if x.cid == a.card_cid), None)
                sv = keep.get(c.name, 25) if c else 25
                if c and c.name == "闪" and n_dodges >= 3:
                    sv -= 35
                if c and c.kind in ("weapon", "armor", "horse_atk", "horse_def"):
                    sv = 15  # Duplicate equipment is discard fodder
                if sv < best_score:
                    best_score, best_i = sv, a.idx
            return best_i

        # ---------------- PLAY PHASE: Tactical Priority Scorer ----------------
        pass_idx = next((a.idx for a in acts if a.kind == "pass"), len(acts) - 1)
        best_idx = pass_idx
        best_val = 0.0

        has_slash_target = any(a.kind == "play_card" and ("使用红" in a.label or "使用黑" in a.label) for a in acts)
        n_slashes = sum(1 for c in me.hand if c.name == "杀")

        for a in acts:
            if a.kind == "pass":
                continue
            val = -10.0

            # 1) Draw / free advantage first (无中生有, 砂金豪赌)
            if a.kind == "play_card" and "【无中生有】" in a.label:
                val = 95.0
            elif a.kind == "use_skill" and a.skill_id == "aventurine":
                val = 92.0

            # 2) Self-heal with 桃 (almost always top priority when injured!)
            elif a.kind == "play_card" and "【桃】" in a.label:
                val = 98.0 if me.hp <= 2 else 82.0

            # 3) Equipment (don't overwrite strictly better weapon!)
            elif a.kind == "play_card" and a.label.startswith("装备 "):
                c = next((x for x in me.hand if x.cid == a.card_cid), None)
                if c is not None:
                    cur_eq = getattr(me, c.kind)
                    if cur_eq is None:
                        val = 86.0 if c.kind in ("armor", "horse_atk", "horse_def") else 84.0
                    elif c.kind == "weapon":
                        if c.name == "诸葛连弩" and n_slashes >= 2:
                            val = 88.0
                        elif cur_eq.name != "诸葛连弩" and c.attack_range > cur_eq.attack_range:
                            val = 70.0
                        else:
                            val = -20.0  # Don't downgrade weapon!
                    else:
                        val = -20.0

            # 4) 顺手牵羊 / 过河拆桥 BEFORE attacking! Score exact target zone tactically!
            elif a.kind == "play_card" and ("【顺手牵羊】" in a.label or "【过河拆桥】" in a.label):
                h = target_hostility(game, dec.seat, a.target, susp)
                if h > 0:
                    tp = game.players[a.target]
                    is_ss = "【顺手牵羊】" in a.label
                    z = a.target_zone or "hand"
                    has_qg = me.weapon is not None and me.weapon.name == "青釭剑"
                    has_blk_sl = any(c.name == "杀" and c.is_black for c in me.hand)
                    z_bonus = 0.0
                    if z == "armor":
                        if (not has_qg) and (not me.firefly_buff):
                            if tp.armor and tp.armor.name == "仁王盾" and has_blk_sl:
                                z_bonus = 13.0
                            elif n_slashes >= 1:
                                z_bonus = 11.5
                            else:
                                z_bonus = 8.5
                        else:
                            z_bonus = 4.0
                        if is_ss and me.armor is None:
                            z_bonus += 4.0
                    elif z == "horse_def":
                        z_bonus = 12.0 if (not game.in_attack_range(dec.seat, a.target)) else 7.5
                        if is_ss and me.horse_def is None:
                            z_bonus += 3.5
                    elif z == "hand":
                        if tp.hp <= 1 and len(tp.hand) <= 2:
                            z_bonus = 12.5  # Empty 1-HP enemy's defense before lethal!
                        else:
                            z_bonus = 7.5 if is_ss else 5.5
                    elif z == "weapon":
                        if tp.weapon and tp.weapon.name == "诸葛连弩":
                            z_bonus = 9.0
                        elif is_ss and me.weapon is None:
                            z_bonus = 7.0
                        else:
                            z_bonus = 3.5
                    elif z == "horse_atk":
                        z_bonus = 6.5 if (is_ss and me.horse_atk is None) else 2.0
                    val = 72.0 + h + z_bonus + (5.0 if is_ss else 0.0) + (3.0 if tp.hp <= 2 else 0.0)

            # 5) 桃园结义: survival-aware in 1v1 (1-HP heal > enemy heal) & capped hostility in 5p!
            elif a.kind == "play_card" and "【桃园结义】" in a.label:
                if game.num_players == 2:
                    opp = game.players[1 - dec.seat]
                    if me.hp < me.max_hp:
                        if opp.hp >= opp.max_hp:
                            val = 88.0  # Pure one-sided heal!
                        elif me.hp <= 1:
                            val = 84.0  # Critical 1-HP survival & hand-limit rescue!
                        elif me.hp < opp.hp and me.hp <= 2:
                            val = 74.0  # Behind on HP at low life -> healing stabilizes!
                else:
                    net = 0.0
                    for s in game.alive_seats():
                        sp = game.players[s]
                        if sp.hp < sp.max_hp:
                            if s == dec.seat:
                                net += 5.5 if me.hp <= 1 else (3.8 if me.hp <= 2 else 2.0)
                            else:
                                h_s = max(-6.0, min(6.0, target_hostility(game, dec.seat, s, susp)))
                                w_s = 1.4 if (s == 0 and sp.hp <= 2) else 1.0
                                net -= 0.55 * h_s * w_s
                    if net > 1.2:
                        val = 68.0 + net

            # 6) AoE (南蛮 / 万箭): compute net team damage!
            elif a.kind == "play_card" and ("【南蛮入侵】" in a.label or "【万箭齐发】" in a.label):
                net = 0.0
                for s in game.alive_seats():
                    if s == dec.seat:
                        continue
                    h = target_hostility(game, dec.seat, s, susp)
                    w = 2.2 if game.players[s].hp <= 1 else 1.0
                    # Loyalist avoids AoE if Lord is at 1 HP!
                    if me.role == "忠臣" and s == 0 and game.players[0].hp <= 1:
                        net -= 30.0
                    else:
                        net += h * w
                if net > 2.0:
                    val = 66.0 + min(20.0, net)

            # 7) Skills (ordered before Slash so 银狼/景元/流萤/花火/三月七 set up kills!)
            elif a.kind == "use_skill":
                sid = a.skill_id
                if sid == "silverwolf":
                    h = target_hostility(game, dec.seat, a.target, susp)
                    if h > 0:
                        val = 79.0 + h + (3.0 if game.players[a.target].hp <= 2 else 0.0)
                elif sid == "jingyuan":
                    h = target_hostility(game, dec.seat, a.target, susp)
                    if h > 0 and len(me.hand) >= 2:
                        val = 76.0 + h + (8.0 if game.players[a.target].hp <= 1 else 0.0)
                elif sid == "kafka":
                    h = target_hostility(game, dec.seat, a.target, susp)
                    if h > 0 and len(me.hand) >= 2:
                        val = 73.0 + h
                elif sid == "sparkle":
                    h = target_hostility(game, dec.seat, a.target, susp)
                    if h <= -3.0 and len(me.hand) >= 2:
                        val = 78.0 - h
                elif sid == "march7th":
                    h = target_hostility(game, dec.seat, a.target, susp)
                    tp = game.players[a.target]
                    if a.target == dec.seat or h <= -3.0:
                        if tp.hp <= 2:
                            val = 85.0 + (8.0 if tp.hp <= 1 else 0.0)
                        else:
                            val = 64.0  # Mild top-up: don't burn lethal combo just to heal 3->4 HP!
                elif sid == "firefly":
                    # Only self-damage for lethal / big burst if we actually have a 杀 and HP >= 3 (or lethal at HP==2)
                    if n_slashes >= 1 and me.hp >= 3:
                        # Check if any enemy exists
                        if any(target_hostility(game, dec.seat, s, susp) >= 5.0 for s in game.alive_seats() if s != dec.seat):
                            val = 72.0

            # 8) 酒 (MUST fire BEFORE Slashing whenever a real enemy is in range!)
            elif a.kind == "play_card" and "【酒】" in a.label:
                if has_slash_target:
                    enemy_in_rng = any(
                        game.in_attack_range(dec.seat, s) and target_hostility(game, dec.seat, s, susp) >= 3.0
                        for s in game.alive_seats() if s != dec.seat
                    )
                    if enemy_in_rng:
                        val = 80.5

            # 9) 决斗 (prefer when we have >= 1 extra 杀 or enemy has small hand / low HP)
            elif a.kind == "play_card" and "【决斗】" in a.label:
                h = target_hostility(game, dec.seat, a.target, susp)
                tp = game.players[a.target]
                if h > 0 and (n_slashes >= 1 or len(tp.hand) <= 1 or tp.hp <= 1):
                    val = 62.0 + h + (6.0 if tp.hp <= 1 else 0.0) - 2.0 * len(tp.hand)

            # 10) 杀 (prioritize low-HP lethal kills & primary enemies!)
            elif a.kind == "play_card" and ("使用红" in a.label or "使用黑" in a.label):
                h = target_hostility(game, dec.seat, a.target, susp)
                tp = game.players[a.target]
                if h > 0:
                    lethal = 12.0 if tp.hp <= (1 + int(me.alcohol_buff) + int(me.firefly_buff)) else 0.0
                    low_hand = max(0, 3 - len(tp.hand)) * 1.5
                    # Prefer burning black slash first if target has no 仁王盾 (keep red cards for March7th/etc.)
                    col_b = 0.5 if "使用黑" in a.label else 0.0
                    val = 55.0 + h + lethal + low_hand + col_b

            if val > best_val:
                best_val = val
                best_idx = a.idx

        return best_idx
