"""
Deterministic Non-Blocking 5-Player Identity Engine for HSR x SGS Arena.

Design principles:
  1. Engine computes ALL exact arithmetic & legality (distances, attack range, hand limit,
     card conservation, legal actions list) so 2B models focus 100% on tactics, deduction,
     and (in Steps 3-4) table-talk & persona.
  2. Non-blocking PendingDecision state machine enables stepping 20-40 games in parallel
     inside a single batched vLLM forward pass, as well as seamless human-vs-AI UI play!
  3. 100% reproducible given `seed` and exact action sequences.
"""
from __future__ import annotations

from dataclasses import dataclass, field
import random
from typing import Any

from .cards import Card, build_standard_deck
from .heroes import DEFAULT_HERO_ORDER, HSR_HEROES, HeroSpec

ROLES_5P = ("主公", "忠臣", "反贼", "反贼", "内奸")
ROLE_GOALS = {
    "主公": "消灭所有反贼与内奸，保护自己存活，并与忠臣配合。",
    "忠臣": "保护主公存活，消灭所有反贼与内奸；绝不可误杀主公。",
    "反贼": "尽快击杀主公即可全队获胜（击杀主公直接赢，不用管其他存活者）。",
    "内奸": "前期维持主忠与反贼势均力敌、绝不让主公早死，最终先清光反贼与忠臣再单挑击败主公成为唯一赢家。",
    "红方": "1v1单挑模式：精算牌效、血量斩杀线、装备克制与技能博弈，击杀唯一对手即可获胜！",
    "蓝方": "1v1单挑模式：精算牌效、血量斩杀线、装备克制与技能博弈，击杀唯一对手即可获胜！",
    "银狼BOSS": "1vN彩蛋BOSS战：你是开挂的银狼Lv.999（出牌开始回满血、摸牌+3张、清0未救回时判非红桃减上限回满；全员与你基础距离为1；同盟出局时其余同盟各摸1张牌），清空所有讨伐同盟即可获胜！",
    "讨伐同盟": "1vN彩蛋BOSS战：全员停火一致集火击杀银狼Lv.999（切勿误伤同盟队友；全员与银狼基础距离为1；同盟成员出局时其余存活同盟立刻各摸1张牌），趁她出牌回满血前将其打入0血触发红桃封号即可全员获胜！",
}


@dataclass
class Action:
    idx: int
    kind: str  # "pass", "play_card", "use_skill", "discard", "respond_yes", "respond_no", "give_card"
    label: str
    card_cid: int | None = None
    target: int | None = None
    skill_id: str | None = None
    target_zone: str | None = None  # For 拆/顺: "hand" | "armor" | "horse_def" | "weapon" | "horse_atk"
    meta: dict[str, Any] = field(default_factory=dict)


@dataclass
class PendingDecision:
    seat: int
    kind: str  # "play_phase", "discard_phase", "respond_dodge", "respond_slash", "respond_nullify", "respond_dying", "respond_kafka"
    prompt_note: str
    legal_actions: list[Action]
    context: dict[str, Any] = field(default_factory=dict)


@dataclass
class PlayerState:
    seat: int
    role: str
    hero: HeroSpec
    max_hp: int
    hp: int
    alive: bool = True
    hand: list[Card] = field(default_factory=list)
    weapon: Card | None = None
    armor: Card | None = None
    horse_atk: Card | None = None
    horse_def: Card | None = None
    # Per-turn flags
    slashes_used: int = 0
    alcohol_used_turn: bool = False
    alcohol_buff: bool = False
    firefly_buff: bool = False
    skill_used_turn: bool = False
    original_role: str = ""

    def all_equips(self) -> list[Card]:
        return [c for c in (self.weapon, self.armor, self.horse_atk, self.horse_def) if c is not None]

    def total_cards(self) -> int:
        return len(self.hand) + len(self.all_equips())

    def attack_range(self) -> int:
        return self.weapon.attack_range if self.weapon is not None else 1

    def hand_limit(self, use_skills: bool = True) -> int:
        bonus = 1 if (use_skills and self.hero.hero_id == "trailblazer") else 0
        return max(0, self.hp) + bonus

    def max_slashes(self, use_skills: bool = True) -> int:
        if self.weapon is not None and self.weapon.name == "诸葛连弩":
            return 99
        return 2 if (use_skills and self.hero.hero_id == "trailblazer") else 1

    def equip_summary(self) -> str:
        eqs = self.all_equips()
        if not eqs:
            return "无"
        return "、".join(c.name for c in eqs)

    def equip_summary_obs(self) -> str:
        eqs = self.all_equips()
        if not eqs:
            return "无"
        return "、".join(c.equip_tag() for c in eqs)


class SGSGame:
    """Deterministic HSR x SGS state machine supporting both 5-player identity & 1v1 duel modes."""

    def __init__(
        self,
        seed: int = 42,
        use_skills: bool = True,
        hero_ids: list[str] | None = None,
        roles: list[str] | None = None,
        max_rounds: int = 25,
        num_players: int = 5,
        boss_egg_prob: float = 0.0,
        track_structured_events: bool = True,
        free_skill_discard_seats: set[int] | list[int] | None = None,
    ) -> None:
        assert num_players in (2, 5), f"Supported num_players: 2 (1v1) or 5 (identity), got {num_players}"
        self.num_players = num_players
        self.seed = seed
        self.rng = random.Random(seed)
        # Isolated RNG for Silver Wolf Lv.999 easter egg so deck shuffles stay 100% bit-identical!
        self._egg_rng = random.Random(seed ^ 0x51A7999)
        self.boss_egg_prob: float = max(0.0, min(1.0, float(boss_egg_prob)))
        self.boss_mode_active: bool = False
        self.boss_egg_used: bool = False
        self.boss_seat: int | None = None
        self.boss_trigger_reason: str | None = None
        self._sw_pressure_log: list[dict[str, Any]] = []
        self._sw_egg_last_roll_round: int = -1
        self.track_structured_events: bool = bool(track_structured_events)
        self.structured_events: list[dict[str, Any]] = []
        self._turn_acted_play: bool = False
        self.use_skills = use_skills
        self.max_rounds = max_rounds
        self.free_skill_discard_seats: set[int] = set(free_skill_discard_seats or ())

        self.deck: list[Card] = build_standard_deck(self.rng)
        self.total_card_count: int = len(self.deck)
        self.discard_pile: list[Card] = []

        if roles is not None:
            role_list = list(roles)
        elif num_players == 2:
            role_list = ["红方", "蓝方"]
        else:
            rest = list(ROLES_5P[1:])
            self.rng.shuffle(rest)
            role_list = [ROLES_5P[0]] + rest

        if hero_ids is not None:
            chosen_heroes = [HSR_HEROES[h] for h in hero_ids]
        else:
            pool = list(DEFAULT_HERO_ORDER)
            self.rng.shuffle(pool)
            chosen_heroes = [HSR_HEROES[h] for h in pool[:num_players]]

        self.players: list[PlayerState] = []
        for s in range(num_players):
            h = chosen_heroes[s]
            r = role_list[s]
            mhp = h.max_hp
            self.players.append(PlayerState(seat=s, role=r, hero=h, max_hp=mhp, hp=mhp, original_role=r))

        # Initial 4 cards each
        for p in self.players:
            self._draw_cards(p.seat, 4, log_event=False)

        self.round_num: int = 1
        self.turn_seat: int = 0
        self.turn_phase: str = "start"  # "start", "play", "discard", "end"
        self.done: bool = False
        self.winner_faction: str | None = None  # 5p: "主忠"|"反贼"|"内奸"|"平局"; 1v1: "红方"|"蓝方"|"平局"
        if num_players == 2:
            self.events: list[str] = [
                f"[开局] 1v1单挑局开始！1号位红方({self.players[0].hero.name},{self.players[0].max_hp}血,先手首回合摸1牌) vs 2号位蓝方({self.players[1].hero.name},{self.players[1].max_hp}血)。"
            ]
        else:
            self.events = [
                f"[开局] 5人身份局(1主1忠2反1内)开始！1号位为主公({self.players[0].hero.name}, {self.players[0].max_hp}血)。"
            ]
        # Stack of in-flight effects so nested reactions (nullify -> dodge -> dying -> death) resolve cleanly!
        self.stack: list[dict[str, Any]] = []
        self.pending: PendingDecision | None = None
        self.step_count: int = 0
        # Telemetry for evaluation (friendly fire, action counts, etc.)
        self.stats: dict[str, Any] = {
            "friendly_fire_by_seat": [0] * num_players,
            "decisions_by_seat": [0] * num_players,
            "damage_dealt_by_seat": [0] * num_players,
        }
        self._advance()

    # ------------------------------------------------------------------
    # Card & Distance Primitives
    # ------------------------------------------------------------------
    def _draw_one(self) -> Card:
        if not self.deck:
            if not self.discard_pile:
                raise RuntimeError("Deck and discard pile both empty!")
            self.deck = self.discard_pile
            self.discard_pile = []
            self.rng.shuffle(self.deck)
            self.events.append(f"[R{self.round_num}] 牌堆耗尽，重洗弃牌堆({len(self.deck)}张)。")
        return self.deck.pop()

    def _draw_cards(self, seat: int, n: int, log_event: bool = True) -> list[Card]:
        p = self.players[seat]
        drawn = []
        for _ in range(n):
            if not self.deck and not self.discard_pile:
                break
            c = self._draw_one()
            p.hand.append(c)
            drawn.append(c)
        if log_event and drawn:
            self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 摸了{len(drawn)}张牌(手牌={len(p.hand)})。")
        return drawn

    def _judge(self, seat: int, reason: str) -> Card:
        c = self._draw_one()
        self.discard_pile.append(c)
        self.events.append(
            f"[R{self.round_num}] {seat+1}号位({self.players[seat].hero.name}) 进行【{reason}】判定：{c.short()}({c.color_zh}色)。"
        )
        return c

    def _pop_hand_card(self, seat: int, cid: int) -> Card:
        p = self.players[seat]
        for i, c in enumerate(p.hand):
            if c.cid == cid:
                return p.hand.pop(i)
        raise ValueError(f"Card cid={cid} not in seat {seat} hand")

    def alive_seats(self) -> list[int]:
        return [p.seat for p in self.players if p.alive]

    def clockwise_from(self, start_seat: int) -> list[int]:
        alive = self.alive_seats()
        if not alive:
            return []
        order = [(start_seat + offset) % self.num_players for offset in range(self.num_players)]
        return [s for s in order if self.players[s].alive]

    def distance(self, src: int, dst: int) -> int:
        if src == dst:
            return 0
        alive = self.alive_seats()
        if src not in alive or dst not in alive:
            return 99
        if (
            self.boss_mode_active
            and self.boss_seat is not None
            and (src == self.boss_seat or dst == self.boss_seat)
        ):
            raw = 1
        else:
            i1 = alive.index(src)
            i2 = alive.index(dst)
            n = len(alive)
            raw = min((i2 - i1) % n, (i1 - i2) % n)
        mod = 0
        if self.players[src].horse_atk is not None:
            mod -= 1
        if self.players[dst].horse_def is not None:
            mod += 1
        return max(1, raw + mod)

    def in_attack_range(self, src: int, dst: int) -> bool:
        if src == dst or not self.players[dst].alive:
            return False
        if self.players[src].firefly_buff:
            return True
        return self.distance(src, dst) <= self.players[src].attack_range()

    def card_conservation_check(self) -> int:
        in_hands = sum(len(p.hand) for p in self.players)
        in_equips = sum(len(p.all_equips()) for p in self.players)
        in_stack = sum(1 for f in self.stack if f.get("held_card") is not None)
        return len(self.deck) + len(self.discard_pile) + in_hands + in_equips + in_stack

    # ------------------------------------------------------------------
    # Structured Event Log & Silver Wolf Lv.999 Easter Egg (5p Only)
    # ------------------------------------------------------------------
    def _emit_se(self, etype: str, **kwargs: Any) -> None:
        if not self.track_structured_events:
            return
        rec: dict[str, Any] = {
            "step": self.step_count,
            "round": self.round_num,
            "type": etype,
        }
        rec.update(kwargs)
        self.structured_events.append(rec)

    def _find_silverwolf_seat(self) -> int | None:
        for p in self.players:
            if p.hero.hero_id == "silverwolf":
                return p.seat
        return None

    def _record_sw_hostility(self, src: int | None, dst: int, kind: str, weight: float) -> None:
        if self.num_players != 5 or self.boss_egg_prob <= 0.0 or self.boss_egg_used:
            return
        if not (0 <= dst < len(self.players)) or self.players[dst].hero.hero_id != "silverwolf":
            return
        if src == dst:
            return
        self._sw_pressure_log.append({
            "round": self.round_num,
            "src": src,
            "kind": kind,
            "weight": float(weight),
        })

    def _sw_pressure_stats(self, sw_seat: int) -> tuple[float, int, int]:
        """Return (total_weight, direct_hits, distinct_attackers) over the recent 2 rounds."""
        min_r = max(1, self.round_num - 1)
        total_w = 0.0
        direct = 0
        attackers: set[int] = set()
        for e in self._sw_pressure_log:
            if e["round"] >= min_r:
                total_w += e["weight"]
                if e["kind"] != "aoe_damage":
                    direct += 1
                if e["src"] is not None and e["src"] != sw_seat:
                    attackers.add(int(e["src"]))
        return total_w, direct, len(attackers)

    def _maybe_trigger_sw_boss_egg(
        self,
        trigger_reason: str,
        imminent_death: bool = False,
        trigger_src: int | None = None,
    ) -> bool:
        """Evaluate Silver Wolf Lv.999 easter egg trigger in 5p games."""
        if (
            self.num_players != 5
            or self.boss_egg_prob <= 0.0
            or self.boss_egg_used
            or self.boss_mode_active
        ):
            return False
        sw_seat = self._find_silverwolf_seat()
        if sw_seat is None:
            return False
        sw = self.players[sw_seat]
        if not sw.alive:
            return False
        # Must be genuine 1 vs N (at least 3 alive seats including Silver Wolf)
        alive = self.alive_seats()
        if len(alive) < 3:
            return False

        total_w, direct_hits, n_attackers = self._sw_pressure_stats(sw_seat)
        is_targeted = (direct_hits >= 1 and total_w >= 2.0) or (n_attackers >= 2)

        eligible = False
        if trigger_reason == "imminent_death":
            # About to die from enemy hostility with no saves left
            eligible = (trigger_src != sw_seat) and (direct_hits >= 1 or total_w >= 1.5)
        elif trigger_reason == "critical_hp":
            # Dropped to 1 HP under targeted pressure (e.g., 2-dmg heavy hit or multi-hit)
            eligible = (sw.hp == 1) and is_targeted
        elif trigger_reason == "stripped_empty":
            # Hand stripped empty while already injured under targeted pressure
            eligible = (len(sw.hand) == 0) and (sw.hp <= 2) and (total_w >= 2.0)
        elif trigger_reason == "wuzhong_nullified":
            # Cornered and opponent nullified her comeback 无中生有
            eligible = (sw.hp <= 1) or (sw.hp <= 2 and len(sw.hand) <= 1)

        if not eligible:
            return False
        # Anti-spam: at most 1 probability roll per round (except imminent death always gets a dramatic final roll!)
        if (not imminent_death) and self._sw_egg_last_roll_round == self.round_num:
            return False
        self._sw_egg_last_roll_round = self.round_num

        if self._egg_rng.random() < self.boss_egg_prob:
            self._activate_sw_boss_mode(sw_seat, trigger_reason, trigger_src=trigger_src)
            return True
        return False

    def _activate_sw_boss_mode(
        self,
        sw_seat: int,
        trigger_reason: str,
        trigger_src: int | None = None,
    ) -> None:
        self.boss_egg_used = True
        self.boss_mode_active = True
        self.boss_seat = sw_seat
        self.boss_trigger_reason = trigger_reason
        sw = self.players[sw_seat]
        sw.role = "银狼BOSS"
        sw.max_hp = max(3, sw.max_hp)
        sw.hp = sw.max_hp
        allies: list[int] = []
        for p in self.players:
            if p.alive and p.seat != sw_seat:
                p.role = "讨伐同盟"
                allies.append(p.seat)
        self.events.append(
            f"[R{self.round_num}] ⚡【系统异常·彩蛋触发】{sw_seat+1}号位(银狼)被逼入绝境，改写服务器权限化身【银狼Lv.999】！"
            f"全场转为 1 vs {len(allies)} BOSS战！（Lv.999出牌开始回满血、摸牌+3张、清0未救回时判红桃封号，非红桃减1上限回满；全员与银狼基础距离为1；同盟出局时其余同盟各摸1牌）"
        )
        self._emit_se(
            "boss_activate",
            boss_seat=sw_seat,
            trigger_reason=trigger_reason,
            trigger_src=trigger_src,
            allies=allies,
        )

    # ------------------------------------------------------------------
    # Win Check & Death Handling
    # ------------------------------------------------------------------
    def _check_victory(self) -> bool:
        if self.num_players == 2:
            if not self.players[0].alive:
                self.winner_faction = "蓝方"
                self.done = True
                self.pending = None
                self.events.append("[终局] 1号位红方阵亡！胜方：【蓝方】！")
                return True
            if not self.players[1].alive:
                self.winner_faction = "红方"
                self.done = True
                self.pending = None
                self.events.append("[终局] 2号位蓝方阵亡！胜方：【红方】！")
                return True
            return False

        if self.boss_mode_active and self.boss_seat is not None:
            boss = self.players[self.boss_seat]
            if not boss.alive:
                self.winner_faction = "讨伐同盟"
                self.done = True
                self.pending = None
                self.events.append("[终局] 银狼Lv.999被成功封号！胜方阵营：【讨伐同盟】！")
                return True
            alive_allies = [p for p in self.players if p.alive and p.seat != self.boss_seat]
            if not alive_allies:
                self.winner_faction = "银狼BOSS"
                self.done = True
                self.pending = None
                self.events.append("[终局] 所有讨伐同盟已全灭！胜方阵营：【银狼BOSS】！")
                return True
            return False

        lord = self.players[0]
        alive_rebels = [p for p in self.players if p.alive and p.role == "反贼"]
        alive_renegades = [p for p in self.players if p.alive and p.role == "内奸"]
        alive_all = [p for p in self.players if p.alive]

        if not lord.alive:
            if len(alive_all) == 1 and alive_all[0].role == "内奸":
                self.winner_faction = "内奸"
            else:
                self.winner_faction = "反贼"
            self.done = True
            self.pending = None
            self.events.append(f"[终局] 主公阵亡！胜方阵营：【{self.winner_faction}】！")
            return True
        if not alive_rebels and not alive_renegades:
            self.winner_faction = "主忠"
            self.done = True
            self.pending = None
            self.events.append("[终局] 所有反贼与内奸已消灭！胜方阵营：【主忠】！")
            return True
        return False

    def _kill_player(self, victim_seat: int, killer_seat: int | None) -> None:
        v = self.players[victim_seat]
        if not v.alive:
            return
        v.alive = False
        # Discard all victim cards
        self.discard_pile.extend(v.hand)
        v.hand.clear()
        for attr in ("weapon", "armor", "horse_atk", "horse_def"):
            eq = getattr(v, attr)
            if eq is not None:
                self.discard_pile.append(eq)
                setattr(v, attr, None)
        k_str = f"被 {killer_seat+1}号位({self.players[killer_seat].hero.name}) 击杀" if killer_seat is not None else "阵亡"
        self.events.append(f"[R{self.round_num}] ☠️ {victim_seat+1}号位({v.hero.name}) {k_str}！亮明身份：【{v.role}】！")
        self._emit_se(
            "kill",
            victim=victim_seat,
            killer=killer_seat,
            victim_role=v.role,
            killer_role=self.players[killer_seat].role if killer_seat is not None else None,
        )

        if self._check_victory():
            return

        # 1vN BOSS mode: when a coalition ally is eliminated, every remaining alive ally immediately draws 1 card!
        if self.boss_mode_active and self.boss_seat is not None and victim_seat != self.boss_seat:
            surviving_allies = [p for p in self.players if p.alive and p.seat != self.boss_seat]
            if surviving_allies:
                names_str = "、".join(f"{p.seat+1}号位({p.hero.name})" for p in surviving_allies)
                self.events.append(
                    f"[R{self.round_num}] ⚡【同盟支援】{victim_seat+1}号位({v.hero.name})出局，剩余讨伐同盟({names_str})立刻各摸1张牌！"
                )
                for p in surviving_allies:
                    self._draw_cards(p.seat, 1, log_event=False)

        # Standard kill reward / penalty (disabled in 1vN BOSS mode)
        if (not self.boss_mode_active) and killer_seat is not None and self.players[killer_seat].alive:
            if v.role == "反贼":
                self.events.append(f"[R{self.round_num}] {killer_seat+1}号位击杀反贼，奖励摸3张牌！")
                self._draw_cards(killer_seat, 3, log_event=False)
            elif v.role == "忠臣" and self.players[killer_seat].role == "主公":
                lord = self.players[killer_seat]
                self.discard_pile.extend(lord.hand)
                lord.hand.clear()
                for attr in ("weapon", "armor", "horse_atk", "horse_def"):
                    eq = getattr(lord, attr)
                    if eq is not None:
                        self.discard_pile.append(eq)
                        setattr(lord, attr, None)
                self.events.append(f"[R{self.round_num}] ⚠️ 主公误杀忠臣，弃置全部手牌与装备！")

    def _push_damage(self, src: int | None, dst: int, amount: int, reason: str) -> None:
        if amount <= 0 or not self.players[dst].alive:
            return
        # Track friendly fire metric (Loyalist hurting Lord!)
        if src is not None and self.players[src].role == "忠臣" and self.players[dst].role == "主公":
            self.stats["friendly_fire_by_seat"][src] += 1
        if src is not None:
            self.stats["damage_dealt_by_seat"][src] += amount

        p = self.players[dst]
        old_hp = p.hp
        p.hp -= amount
        s_txt = f"{src+1}号位" if src is not None else "技能损耗"
        self.events.append(
            f"[R{self.round_num}] {dst+1}号位({p.hero.name}) 因{reason}({s_txt})受到{amount}点伤害(体力 {old_hp}->{p.hp})。"
        )
        is_aoe = reason in ("【南蛮入侵】", "【万箭齐发】")
        self._record_sw_hostility(
            src,
            dst,
            "aoe_damage" if is_aoe else "damage",
            0.5 * amount if is_aoe else 1.0 * amount,
        )
        self._emit_se(
            "damage",
            src=src,
            dst=dst,
            amount=amount,
            reason=reason,
            is_aoe=is_aoe,
            dst_hp_after=p.hp,
            dst_max_hp=p.max_hp,
        )
        # Aventurine passive: draw 1 per damage event (if survives!)
        self.stack.append({"type": "post_damage_trigger", "seat": dst, "src": src, "from_hp_loss": (src is None)})
        if p.hp <= 0:
            self.stack.append({
                "type": "dying",
                "victim": dst,
                "killer": src,
                "order": self.clockwise_from(self.turn_seat),
                "cursor": 0,
            })

    def _push_nullify_check(self, scroll_name: str, user_seat: int, target_seat: int | None, payload_frame: dict[str, Any]) -> None:
        # Push payload first, then nullify check on top (LIFO!)
        self.stack.append(payload_frame)
        self.stack.append({
            "type": "nullify_check",
            "scroll_name": scroll_name,
            "user_seat": user_seat,
            "target_seat": target_seat,
            "order": self.clockwise_from(user_seat),
            "cursor": 0,
            "negated": False,
            "depth": 0,
            "payload_ref": payload_frame,
        })

    # ------------------------------------------------------------------
    # State Machine Driver
    # ------------------------------------------------------------------
    def _advance(self) -> None:
        self.pending = None
        while not self.done:
            # 1) Process nested effect stack first (LIFO)
            if self.stack:
                frame = self.stack[-1]
                ftype = frame["type"]

                if ftype == "post_damage_trigger":
                    self.stack.pop()
                    seat = frame["seat"]
                    p = self.players[seat]
                    if p.alive and self.use_skills and p.hero.hero_id == "aventurine" and not frame.get("from_hp_loss"):
                        self.events.append(f"[R{self.round_num}] {seat+1}号位(砂金) 触发被动【筹码豪赌】，摸1张牌。")
                        self._draw_cards(seat, 1, log_event=False)
                    if p.alive and p.hero.hero_id == "silverwolf" and p.hp == 1 and not frame.get("from_hp_loss"):
                        self._maybe_trigger_sw_boss_egg("critical_hp", imminent_death=False, trigger_src=frame.get("src"))
                    continue

                if ftype == "dying":
                    v_seat = frame["victim"]
                    v = self.players[v_seat]
                    if (not v.alive) or v.hp >= 1:
                        self.stack.pop()
                        continue
                    order = frame["order"]
                    while frame["cursor"] < len(order):
                        s = order[frame["cursor"]]
                        if not self.players[s].alive:
                            frame["cursor"] += 1
                            continue
                        p = self.players[s]
                        save_cards = [c for c in p.hand if c.name == "桃" or (s == v_seat and c.name == "酒")]
                        if not save_cards:
                            frame["cursor"] += 1
                            continue
                        actions = [Action(0, "respond_no", f"不救 {v_seat+1}号位({v.hero.name})")]
                        seen_names = set()
                        for c in save_cards:
                            if c.name not in seen_names:
                                seen_names.add(c.name)
                                actions.append(Action(len(actions), "respond_yes", f"使用 {c.short()} 救回 {v_seat+1}号位(+1血)", card_cid=c.cid, target=v_seat))
                        self.pending = PendingDecision(
                            seat=s,
                            kind="respond_dying",
                            prompt_note=f"【濒死求救】{v_seat+1}号位({v.hero.name}，当前体力{v.hp}) 濒死！是否出【桃】{'或【酒】' if s == v_seat else ''}相救？",
                            legal_actions=actions,
                            context={"victim": v_seat, "killer": frame["killer"]},
                        )
                        return
                    # Nobody saved (after Silver Wolf Lv.999 also had her chance to self-save!)
                    self.stack.pop()
                    if self.boss_mode_active and v_seat == self.boss_seat:
                        # Boss Skill 3: 血量清0触发一次判定——红桃封号，非红桃减1上限并回满(至少为1)
                        jc = self._judge(v_seat, "银狼Lv.999封号判定")
                        if jc.suit == "♥":
                            self.events.append(
                                f"[R{self.round_num}] 🔨【黑塔封号成功】判定牌 {jc.short()} 为红桃！{v_seat+1}号位(银狼Lv.999) 账号被永久封禁！"
                            )
                            self._emit_se("boss_judge_ban", boss_seat=v_seat, card=jc.short())
                            self._kill_player(v_seat, frame["killer"])
                        else:
                            v.max_hp = max(1, v.max_hp - 1)
                            v.hp = v.max_hp
                            self.events.append(
                                f"[R{self.round_num}] ⚡【封号失败】判定牌 {jc.short()} 非红桃！{v_seat+1}号位(银狼Lv.999) 血量上限降至 {v.max_hp} 并回复至满血({v.hp}/{v.max_hp})！"
                            )
                            self._emit_se("boss_judge_survive", boss_seat=v_seat, card=jc.short(), new_max_hp=v.max_hp)
                        continue
                    if (
                        (not self.boss_mode_active)
                        and v.hero.hero_id == "silverwolf"
                        and self._maybe_trigger_sw_boss_egg("imminent_death", imminent_death=True, trigger_src=frame["killer"])
                    ):
                        continue
                    self._kill_player(v_seat, frame["killer"])
                    continue

                if ftype == "nullify_check":
                    order = frame["order"]
                    while frame["cursor"] < len(order):
                        s = order[frame["cursor"]]
                        if not self.players[s].alive:
                            frame["cursor"] += 1
                            continue
                        wuxie = [c for c in self.players[s].hand if c.name == "无懈可击"]
                        if not wuxie or frame["depth"] >= 3:
                            frame["cursor"] += 1
                            continue
                        c = wuxie[0]
                        sc = frame["scroll_name"]
                        u_seat = frame["user_seat"]
                        t_seat = frame["target_seat"]
                        u_s = f"{u_seat+1}号位({self.players[u_seat].hero.name})"
                        tgt_s = f"{t_seat+1}号位({self.players[t_seat].hero.name})" if t_seat is not None else "目标"
                        if sc in ("无中生有", "桃园结义"):
                            if not frame["negated"]:
                                note = f"【无懈响应】{tgt_s} 的增益锦囊【{sc}】即将生效 → 若你出无懈，将【阻止 {tgt_s}】获益。"
                                act1_lbl = f"打出 {c.short()}（阻止 {tgt_s} 的【{sc}】）"
                            else:
                                note = f"【无懈响应】{tgt_s} 的增益锦囊【{sc}】已被抵消 → 若你出无懈，将【恢复 {tgt_s}】获益。"
                                act1_lbl = f"打出 {c.short()}（反无懈恢复 {tgt_s} 的【{sc}】）"
                        else:
                            if not frame["negated"]:
                                note = f"【无懈响应】{u_s} 打出的进攻锦囊【{sc}】即将结算到 {tgt_s} → 若你出无懈，将【保护 {tgt_s}】免受本次【{sc}】影响。"
                                act1_lbl = f"打出 {c.short()}（保护 {tgt_s} 免受【{sc}】）"
                            else:
                                note = f"【无懈响应】{u_s} 对 {tgt_s} 的【{sc}】已被挡下 → 若你出无懈，将【反无懈使其继续打击 {tgt_s}】。"
                                act1_lbl = f"打出 {c.short()}（反无懈继续打击 {tgt_s}）"
                        actions = [
                            Action(0, "respond_no", "不使用【无懈可击】"),
                            Action(1, "respond_yes", act1_lbl, card_cid=c.cid),
                        ]
                        self.pending = PendingDecision(
                            seat=s,
                            kind="respond_nullify",
                            prompt_note=note,
                            legal_actions=actions,
                            context={"scroll_name": sc, "user_seat": u_seat, "target_seat": t_seat, "negated": frame["negated"]},
                        )
                        return
                    # Done querying nullify
                    self.stack.pop()
                    if frame["negated"]:
                        frame["payload_ref"]["cancelled"] = True
                        self.events.append(f"[R{self.round_num}] 【{frame['scroll_name']}】被【无懈可击】抵消！")
                        u_seat = frame["user_seat"]
                        nullifier = frame.get("last_nullifier")
                        self._emit_se(
                            "nullify_succeeded",
                            scroll=frame["scroll_name"],
                            user_seat=u_seat,
                            target_seat=frame["target_seat"],
                            nullifier=nullifier,
                        )
                        if frame["scroll_name"] in ("无中生有", "顺手牵羊", "过河拆桥") and self.players[u_seat].hero.hero_id == "silverwolf":
                            self._record_sw_hostility(nullifier, u_seat, "nullify_sw", 1.5)
                            if frame["scroll_name"] == "无中生有":
                                self._maybe_trigger_sw_boss_egg("wuzhong_nullified", imminent_death=False, trigger_src=nullifier)
                    continue

                if ftype == "resolve_slash":
                    self.stack.pop()
                    src, dst, dmg = frame["src"], frame["dst"], frame["dmg"]
                    card = frame["card"]
                    ignore_armor = frame["ignore_armor"]
                    if not self.players[dst].alive:
                        continue
                    # Armor check: 仁王盾 immune to black 杀
                    if (not ignore_armor) and self.players[dst].armor is not None and self.players[dst].armor.name == "仁王盾" and card.is_black:
                        self.events.append(f"[R{self.round_num}] {dst+1}号位({self.players[dst].hero.name}) 触发【仁王盾】，黑杀无效！")
                        self._emit_se("renwang_block", src=src, dst=dst, dmg=dmg)
                        continue
                    # Armor check: 八卦阵 judge red = dodge
                    if (not ignore_armor) and self.players[dst].armor is not None and self.players[dst].armor.name == "八卦阵":
                        jc = self._judge(dst, "八卦阵")
                        if jc.is_red:
                            self.events.append(f"[R{self.round_num}] {dst+1}号位【八卦阵】判定红色，自动闪避！")
                            self._emit_se("bagua_red", src=src, dst=dst, dmg=dmg, card=jc.short())
                            continue
                        self._emit_se("bagua_black", src=src, dst=dst, dmg=dmg, card=jc.short())
                    # Query dodge from dst
                    dodges = [c for c in self.players[dst].hand if c.name == "闪"]
                    if not dodges:
                        self._push_damage(src, dst, dmg, "【杀】")
                        continue
                    c = dodges[0]
                    actions = [
                        Action(0, "respond_no", f"不出【闪】（承受{dmg}点伤害）"),
                        Action(1, "respond_yes", f"打出 {c.short()} 抵消本次【杀】", card_cid=c.cid),
                    ]
                    self.stack.append({"type": "wait_dodge", "src": src, "dst": dst, "dmg": dmg, "reason": "【杀】"})
                    self.pending = PendingDecision(
                        seat=dst,
                        kind="respond_dodge",
                        prompt_note=f"【出闪响应】{src+1}号位({self.players[src].hero.name}) 对你打出一张【杀】(伤害={dmg})！是否出【闪】？",
                        legal_actions=actions,
                        context={"src": src, "dmg": dmg, "reason": "杀"},
                    )
                    return

                if ftype == "resolve_wuzhong":
                    self.stack.pop()
                    if not frame.get("cancelled") and self.players[frame["user"]].alive:
                        u_wz = frame["user"]
                        self._draw_cards(u_wz, 2)
                        self._emit_se("wuzhong_draw", actor=u_wz, hand_after=len(self.players[u_wz].hand))
                    continue

                if ftype == "resolve_chaiqiao":
                    self.stack.pop()
                    u, t = frame["user"], frame["target"]
                    if frame.get("cancelled") or not self.players[t].alive:
                        continue
                    tp = self.players[t]
                    zone = frame.get("zone")
                    stripped = self._pop_target_zone_card(tp, zone, prefer_equip=True)
                    if stripped is not None:
                        self.discard_pile.append(stripped)
                        self.events.append(f"[R{self.round_num}] 【过河拆桥】弃置了 {t+1}号位({tp.hero.name}) 的 {stripped.short()}。")
                        self._record_sw_hostility(u, t, "strip", 1.0)
                        self._emit_se("strip", scroll="过河拆桥", src=u, dst=t, zone=zone, card=stripped.name, dst_hand_after=len(tp.hand))
                        if tp.hero.hero_id == "silverwolf":
                            self._maybe_trigger_sw_boss_egg("stripped_empty", imminent_death=False, trigger_src=u)
                    continue

                if ftype == "resolve_shunshou":
                    self.stack.pop()
                    u, t = frame["user"], frame["target"]
                    if frame.get("cancelled") or not self.players[t].alive or not self.players[u].alive:
                        continue
                    tp = self.players[t]
                    zone = frame.get("zone")
                    stolen = self._pop_target_zone_card(tp, zone, prefer_equip=False)
                    if stolen is not None:
                        self.players[u].hand.append(stolen)
                        zone_note = f"装备 {stolen.short()}" if zone and zone != "hand" else "1张手牌"
                        self.events.append(f"[R{self.round_num}] 【顺手牵羊】{u+1}号位获得了 {t+1}号位({tp.hero.name}) 的{zone_note}。")
                        self._record_sw_hostility(u, t, "strip", 1.0)
                        self._emit_se("strip", scroll="顺手牵羊", src=u, dst=t, zone=zone, dst_hand_after=len(tp.hand))
                        if tp.hero.hero_id == "silverwolf":
                            self._maybe_trigger_sw_boss_egg("stripped_empty", imminent_death=False, trigger_src=u)
                    continue

                if ftype == "resolve_duel":
                    if frame.get("cancelled"):
                        self.stack.pop()
                        continue
                    u, t = frame["user"], frame["target"]
                    cur = frame["responder"]
                    other = u if cur == t else t
                    if not self.players[u].alive or not self.players[t].alive:
                        self.stack.pop()
                        continue
                    slashes = [c for c in self.players[cur].hand if c.name == "杀"]
                    if not slashes:
                        self.stack.pop()
                        self._push_damage(other, cur, 1, "【决斗】")
                        continue
                    c = slashes[0]
                    actions = [
                        Action(0, "respond_no", "不出【杀】（决斗落败受1点伤害）"),
                        Action(1, "respond_yes", f"打出 {c.short()} 继续决斗", card_cid=c.cid),
                    ]
                    self.pending = PendingDecision(
                        seat=cur,
                        kind="respond_slash",
                        prompt_note=f"【决斗响应】你正与 {other+1}号位({self.players[other].hero.name}) 决斗！轮到你出【杀】。",
                        legal_actions=actions,
                        context={"other": other, "reason": "决斗"},
                    )
                    return

                if ftype == "resolve_aoe_step":
                    self.stack.pop()
                    if frame.get("cancelled"):
                        continue
                    u, t, scroll = frame["user"], frame["target"], frame["scroll"]
                    if not self.players[t].alive:
                        continue
                    if scroll == "桃园结义":
                        tp = self.players[t]
                        if tp.hp < tp.max_hp:
                            tp.hp += 1
                            self.events.append(f"[R{self.round_num}] 【桃园结义】{t+1}号位({tp.hero.name}) 回复1点体力({tp.hp}/{tp.max_hp})。")
                        continue
                    if scroll == "南蛮入侵":
                        slashes = [c for c in self.players[t].hand if c.name == "杀"]
                        if not slashes:
                            self._push_damage(u, t, 1, "【南蛮入侵】")
                            continue
                        c = slashes[0]
                        self.stack.append({"type": "wait_aoe_slash", "src": u, "dst": t})
                        self.pending = PendingDecision(
                            seat=t,
                            kind="respond_slash",
                            prompt_note=f"【南蛮入侵】{u+1}号位打出南蛮入侵！是否打出【杀】抵消1点伤害？",
                            legal_actions=[
                                Action(0, "respond_no", "不出【杀】（承受1点伤害）"),
                                Action(1, "respond_yes", f"打出 {c.short()} 免疫南蛮入侵", card_cid=c.cid),
                            ],
                            context={"src": u, "reason": "南蛮入侵"},
                        )
                        return
                    if scroll == "万箭齐发":
                        if self.players[t].armor is not None and self.players[t].armor.name == "八卦阵":
                            jc = self._judge(t, "八卦阵")
                            if jc.is_red:
                                self.events.append(f"[R{self.round_num}] {t+1}号位【八卦阵】判定红色，自动闪避万箭齐发！")
                                continue
                        dodges = [c for c in self.players[t].hand if c.name == "闪"]
                        if not dodges:
                            self._push_damage(u, t, 1, "【万箭齐发】")
                            continue
                        c = dodges[0]
                        self.stack.append({"type": "wait_dodge", "src": u, "dst": t, "dmg": 1, "reason": "【万箭齐发】"})
                        self.pending = PendingDecision(
                            seat=t,
                            kind="respond_dodge",
                            prompt_note=f"【万箭齐发】{u+1}号位打出万箭齐发！是否打出【闪】抵消1点伤害？",
                            legal_actions=[
                                Action(0, "respond_no", "不出【闪】（承受1点伤害）"),
                                Action(1, "respond_yes", f"打出 {c.short()} 免疫万箭齐发", card_cid=c.cid),
                            ],
                            context={"src": u, "dmg": 1, "reason": "万箭齐发"},
                        )
                        return

                if ftype == "resolve_kafka":
                    u, t = frame["user"], frame["target"]
                    if not self.players[t].alive or not self.players[u].alive:
                        self.stack.pop()
                        continue
                    tp = self.players[t]
                    if not tp.hand:
                        self.stack.pop()
                        self._push_damage(u, t, 1, "【言灵支配】")
                        continue
                    actions = [Action(0, "respond_no", "拒绝交牌（承受1点伤害）")]
                    # Deduplicate by card name+color for concise legal action menu
                    seen = set()
                    for c in tp.hand:
                        key = (c.name, c.color_zh)
                        if key not in seen:
                            seen.add(key)
                            actions.append(Action(len(actions), "give_card", f"交出 {c.short()} 给 {u+1}号位(卡芙卡)", card_cid=c.cid, target=u))
                    self.pending = PendingDecision(
                        seat=t,
                        kind="respond_kafka",
                        prompt_note=f"【言灵支配】{u+1}号位(卡芙卡) 支配了你！选择交出1张手牌，或承受1点伤害。",
                        legal_actions=actions,
                        context={"src": u},
                    )
                    return

                # Should never reach unknown waiting frames without apply_action
                break

            # 2) Normal Turn Lifecycle
            p = self.players[self.turn_seat]
            if not p.alive:
                self._next_turn()
                continue

            if self.turn_phase == "start":
                if self.round_num > self.max_rounds:
                    self.done = True
                    self.winner_faction = "平局"
                    self.events.append(f"[终局] 达到最大回合数({self.max_rounds}轮)，平局结束。")
                    return
                p.slashes_used = 0
                p.alcohol_used_turn = False
                p.alcohol_buff = False
                p.firefly_buff = False
                p.skill_used_turn = False
                self._turn_acted_play = False
                # Official 1v1 balance: first player draws 1 card on Round 1 instead of 2!
                n_draw = 1 if (self.num_players == 2 and self.round_num == 1 and p.seat == 0) else 2
                # Boss Skill 2: 摸牌阶段额外摸3张牌
                if self.boss_mode_active and p.seat == self.boss_seat:
                    n_draw += 3
                self._draw_cards(p.seat, n_draw)
                # Boss Skill 1: 出牌阶段开始时，血量回复至满血
                if self.boss_mode_active and p.seat == self.boss_seat and p.hp < p.max_hp:
                    old_hp = p.hp
                    p.hp = p.max_hp
                    self.events.append(
                        f"[R{self.round_num}] ⚡ {p.seat+1}号位(银狼Lv.999) 出牌阶段开始，锁血回复至满血({old_hp}->{p.hp}/{p.max_hp})！"
                    )
                    self._emit_se("boss_turn_heal", boss_seat=p.seat, old_hp=old_hp, hp=p.hp, max_hp=p.max_hp)
                self.turn_phase = "play"
                continue

            if self.turn_phase == "play":
                actions = self._enumerate_play_actions(p.seat)
                if len(actions) == 1:
                    # Only pass is legal -> skip trivial LLM query!
                    if not self._turn_acted_play:
                        self._emit_se("pass_empty", actor=p.seat, hand_n=len(p.hand))
                    self.turn_phase = "discard"
                    continue
                self.pending = PendingDecision(
                    seat=p.seat,
                    kind="play_phase",
                    prompt_note=f"轮到你（{p.seat+1}号位·{p.hero.name}·{p.role}）的出牌阶段，请从下方合法动作中选择最有利的一步。",
                    legal_actions=actions,
                )
                return

            if self.turn_phase == "discard":
                limit = p.hand_limit(self.use_skills)
                if len(p.hand) <= limit:
                    self._next_turn()
                    continue
                need = len(p.hand) - limit
                actions = []
                seen = set()
                for c in p.hand:
                    key = (c.name, c.color_zh)
                    if key not in seen:
                        seen.add(key)
                        actions.append(Action(len(actions), "discard", f"弃置 {c.short()}", card_cid=c.cid))
                if len(actions) == 1:
                    c = self._pop_hand_card(p.seat, actions[0].card_cid)
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {p.seat+1}号位弃置 {c.short()}。")
                    continue
                self.pending = PendingDecision(
                    seat=p.seat,
                    kind="discard_phase",
                    prompt_note=f"【弃牌阶段】你当前手牌 {len(p.hand)} 张，手牌上限 {limit} 张，还需弃置 {need} 张牌。请选择要弃置的牌。",
                    legal_actions=actions,
                    context={"need": need, "limit": limit},
                )
                return

    def _next_turn(self) -> None:
        old = self.turn_seat
        nxt = (old + 1) % self.num_players
        while not self.players[nxt].alive:
            nxt = (nxt + 1) % self.num_players
            if nxt == old:
                break
        if nxt <= old:
            self.round_num += 1
        self.turn_seat = nxt
        self.turn_phase = "start"

    # ------------------------------------------------------------------
    # Legal Action Enumeration for Play Phase
    # ------------------------------------------------------------------
    def _pop_target_zone_card(self, tp: PlayerState, zone: str | None, prefer_equip: bool = True) -> Card | None:
        if zone == "hand" and tp.hand:
            return tp.hand.pop(self.rng.randrange(len(tp.hand)))
        if zone in ("armor", "horse_def", "weapon", "horse_atk"):
            c = getattr(tp, zone)
            if c is not None:
                setattr(tp, zone, None)
                return c
        # Safe fallback if requested zone became empty mid-chain
        order = ("armor", "horse_def", "hand", "weapon", "horse_atk") if prefer_equip else ("hand", "armor", "horse_def", "weapon", "horse_atk")
        for z in order:
            if z == "hand" and tp.hand:
                return tp.hand.pop(self.rng.randrange(len(tp.hand)))
            if z != "hand" and getattr(tp, z) is not None:
                c = getattr(tp, z)
                setattr(tp, z, None)
                return c
        return None

    @staticmethod
    def _target_zone_choices(tp: PlayerState) -> list[tuple[str, str]]:
        """Enumerate every populated target zone (hand + each equipped card) explicitly."""
        choices: list[tuple[str, str]] = []
        if tp.hand:
            choices.append(("hand", "手牌"))
        if tp.armor is not None:
            choices.append(("armor", f"装备:{tp.armor.name}"))
        if tp.horse_def is not None:
            choices.append(("horse_def", f"装备:{tp.horse_def.name}"))
        if tp.weapon is not None:
            choices.append(("weapon", f"装备:{tp.weapon.name}"))
        if tp.horse_atk is not None:
            choices.append(("horse_atk", f"装备:{tp.horse_atk.name}"))
        return choices

    @staticmethod
    def _preview_chaiqiao(tp: PlayerState) -> str:
        if tp.armor is not None:
            return f"拆{tp.armor.name}"
        if tp.horse_def is not None:
            return "拆+1马"
        if tp.hand:
            return "拆手牌"
        if tp.weapon is not None:
            return f"拆{tp.weapon.name}"
        if tp.horse_atk is not None:
            return "拆-1马"
        return "拆牌"

    @staticmethod
    def _preview_shunshou(tp: PlayerState) -> str:
        if tp.hand:
            return "顺手牌"
        if tp.armor is not None:
            return f"顺{tp.armor.name}"
        if tp.horse_def is not None:
            return "顺+1马"
        if tp.weapon is not None:
            return f"顺{tp.weapon.name}"
        if tp.horse_atk is not None:
            return "顺-1马"
        return "顺牌"

    def _enumerate_play_actions(self, seat: int) -> list[Action]:
        p = self.players[seat]
        actions: list[Action] = []
        others = [s for s in self.alive_seats() if s != seat]

        # Deduplicate equivalent card plays by (name, color_if_matters, target) to keep action list tight & clean!
        # 1) 桃 (self heal)
        if p.hp < p.max_hp:
            peach = next((c for c in p.hand if c.name == "桃"), None)
            if peach is not None:
                actions.append(Action(len(actions), "play_card", f"使用 {peach.short()} 回复1点体力({p.hp}->{p.hp+1})", card_cid=peach.cid, target=seat))

        # 2) 酒 (buff next slash)
        if (not p.alcohol_used_turn) and p.slashes_used < p.max_slashes(self.use_skills):
            alc = next((c for c in p.hand if c.name == "酒"), None)
            if alc is not None:
                actions.append(Action(len(actions), "play_card", f"使用 {alc.short()}（本回合下张【杀】伤害+1）", card_cid=alc.cid, target=seat))

        # 3) 无中生有 / 桃园结义 / 南蛮入侵 / 万箭齐发
        for sname, desc in (
            ("无中生有", "摸2张牌"),
            ("桃园结义", "全场已受伤角色各回1血"),
            ("南蛮入侵", "其余所有存活角色需出【杀】否则受1伤"),
            ("万箭齐发", "其余所有存活角色需出【闪】否则受1伤"),
        ):
            sc = next((c for c in p.hand if c.name == sname), None)
            if sc is not None:
                actions.append(Action(len(actions), "play_card", f"使用 {sc.short()}（{desc}）", card_cid=sc.cid))

        # 4) 过河拆桥 (any other with >=1 card) & 顺手牵羊 (dist <= 1 and >=1 card)
        # Explicitly split by target zone (hand vs each equipped card) so the player chooses freely!
        cq = next((c for c in p.hand if c.name == "过河拆桥"), None)
        if cq is not None:
            for t in others:
                tp = self.players[t]
                for zk, zl in self._target_zone_choices(tp):
                    actions.append(Action(len(actions), "play_card", f"对 {t+1}号位({tp.hero.name}) 使用 {cq.short()}(拆{zl})", card_cid=cq.cid, target=t, target_zone=zk))

        ss = next((c for c in p.hand if c.name == "顺手牵羊"), None)
        if ss is not None:
            for t in others:
                tp = self.players[t]
                if self.distance(seat, t) <= 1:
                    for zk, zl in self._target_zone_choices(tp):
                        actions.append(Action(len(actions), "play_card", f"对 {t+1}号位({tp.hero.name},距1) 使用 {ss.short()}(顺{zl})", card_cid=ss.cid, target=t, target_zone=zk))

        # 5) 决斗
        duel = next((c for c in p.hand if c.name == "决斗"), None)
        if duel is not None:
            for t in others:
                actions.append(Action(len(actions), "play_card", f"对 {t+1}号位({self.players[t].hero.name}) 使用 {duel.short()}", card_cid=duel.cid, target=t))

        # 6) 杀 (distinguish red vs black slash because of 仁王盾!)
        if p.slashes_used < p.max_slashes(self.use_skills):
            red_sl = next((c for c in p.hand if c.name == "杀" and c.is_red), None)
            blk_sl = next((c for c in p.hand if c.name == "杀" and c.is_black), None)
            dmg = 1 + (1 if p.alcohol_buff else 0) + (1 if p.firefly_buff else 0)
            for t in others:
                if not self.in_attack_range(seat, t):
                    continue
                tp = self.players[t]
                has_rw = (tp.armor is not None and tp.armor.name == "仁王盾" and not p.firefly_buff and (p.weapon is None or p.weapon.name != "青釭剑"))
                if red_sl is not None:
                    actions.append(Action(len(actions), "play_card", f"对 {t+1}号位({tp.hero.name}) 使用红{red_sl.short()}(伤害{dmg})", card_cid=red_sl.cid, target=t))
                if blk_sl is not None and not has_rw:
                    actions.append(Action(len(actions), "play_card", f"对 {t+1}号位({tp.hero.name}) 使用黑{blk_sl.short()}(伤害{dmg})", card_cid=blk_sl.cid, target=t))

        # 7) 装备
        seen_eq = set()
        for c in p.hand:
            if c.kind in ("weapon", "armor", "horse_atk", "horse_def") and c.name not in seen_eq:
                seen_eq.add(c.name)
                actions.append(Action(len(actions), "play_card", f"装备 {c.short()}", card_cid=c.cid, target=seat))

        # 8) Active HSR Hero Skills
        if self.use_skills and not p.skill_used_turn:
            hid = p.hero.hero_id
            allow_all = seat in self.free_skill_discard_seats
            if hid == "jingyuan" and p.hand:
                cost_cards = self._pick_skill_cost_cards(p.hand, color=None, allow_all=allow_all)
                valid_tgts = [t for t in others if self.distance(seat, t) <= 2]
                for cost_c in cost_cards:
                    for t in valid_tgts:
                        actions.append(Action(len(actions), "use_skill", f"发动【神君敕令】(弃{cost_c.short()}) 对 {t+1}号位({self.players[t].hero.name}) 造成1点雷电伤害", card_cid=cost_c.cid, target=t, skill_id="jingyuan"))
            elif hid == "aventurine":
                actions.append(Action(len(actions), "use_skill", "发动【筹码豪赌】(判定红色摸2张牌)", skill_id="aventurine"))
            elif hid == "silverwolf":
                for t in others:
                    if self.players[t].hand:
                        actions.append(Action(len(actions), "use_skill", f"发动【植入弱点】令 {t+1}号位({self.players[t].hero.name},手牌{len(self.players[t].hand)}) 随机弃1张牌", target=t, skill_id="silverwolf"))
            elif hid == "sparkle" and p.hand:
                cost_cards = self._pick_skill_cost_cards(p.hand, color=None, allow_all=allow_all)
                for cost_c in cost_cards:
                    for t in others:
                        extra = "且你摸1牌" if self.players[t].hp == self.players[t].max_hp else ""
                        actions.append(Action(len(actions), "use_skill", f"发动【假面剧场】(弃{cost_c.short()}) 令 {t+1}号位({self.players[t].hero.name}) 摸2张牌{extra}", card_cid=cost_c.cid, target=t, skill_id="sparkle"))
            elif hid == "kafka":
                cost_cards = self._pick_skill_cost_cards([c for c in p.hand if c.is_black], color="black", allow_all=allow_all)
                for blk in cost_cards:
                    for t in others:
                        actions.append(Action(len(actions), "use_skill", f"发动【言灵支配】(弃{blk.short()}) 令 {t+1}号位({self.players[t].hero.name}) 交牌或受1伤", card_cid=blk.cid, target=t, skill_id="kafka"))
            elif hid == "march7th":
                cost_cards = self._pick_skill_cost_cards([c for c in p.hand if c.is_red], color="red", allow_all=allow_all)
                injured = [t for t in self.alive_seats() if self.players[t].hp < self.players[t].max_hp]
                for red in cost_cards:
                    for t in injured:
                        actions.append(Action(len(actions), "use_skill", f"发动【冰晶照拂】(弃{red.short()}) 令 {t+1}号位({self.players[t].hero.name}) 回1血", card_cid=red.cid, target=t, skill_id="march7th"))
            elif hid == "firefly" and p.hp >= 2 and p.slashes_used < p.max_slashes(self.use_skills):
                actions.append(Action(len(actions), "use_skill", f"发动【焦土强袭】(自损1血 {p.hp}->{p.hp-1}) 本回合下张【杀】伤害+1且无视距离防具", skill_id="firefly"))

        # Place Pass LAST (`[N-1]`) so autoregressive scanning evaluates all active plays first!
        actions.append(Action(len(actions), "pass", "结束出牌阶段（保留剩余手牌进入弃牌/下回合）"))
        return actions

    @staticmethod
    def _pick_skill_cost_card(cards: list[Card], color: str | None) -> Card | None:
        if not cards:
            return None
        # Choose lowest defensive value card as skill cost so skill actions stay clean & tactical
        prio = {"桃": 100, "无懈可击": 90, "无中生有": 85, "闪": 70, "酒": 65, "顺手牵羊": 60, "过河拆桥": 55, "决斗": 50, "南蛮入侵": 48, "万箭齐发": 45, "桃园结义": 40, "杀": 20}
        return min(cards, key=lambda c: (prio.get(c.name, 30), c.cid))

    @classmethod
    def _pick_skill_cost_cards(cls, cards: list[Card], color: str | None, allow_all: bool = False) -> list[Card]:
        if not cards:
            return []
        if not allow_all:
            one = cls._pick_skill_cost_card(cards, color=color)
            return [one] if one is not None else []
        prio = {"桃": 100, "无懈可击": 90, "无中生有": 85, "闪": 70, "酒": 65, "顺手牵羊": 60, "过河拆桥": 55, "决斗": 50, "南蛮入侵": 48, "万箭齐发": 45, "桃园结义": 40, "杀": 20}
        ordered = sorted(cards, key=lambda c: (prio.get(c.name, 30), c.cid))
        out: list[Card] = []
        seen: set[tuple[str, bool]] = set()
        for c in ordered:
            key = (c.name, c.is_red)
            if key not in seen:
                seen.add(key)
                out.append(c)
        return out

    # ------------------------------------------------------------------
    # Apply Chosen Action
    # ------------------------------------------------------------------
    def apply_action(self, action_idx: int) -> Action:
        if self.done or self.pending is None:
            raise RuntimeError("Game has no pending decision!")
        dec = self.pending
        if not (0 <= action_idx < len(dec.legal_actions)):
            raise ValueError(f"Illegal action_idx={action_idx} (valid 0..{len(dec.legal_actions)-1})")
        act = dec.legal_actions[action_idx]
        seat = dec.seat
        self.stats["decisions_by_seat"][seat] += 1
        self.step_count += 1
        p = self.players[seat]

        if dec.kind == "play_phase":
            if act.kind == "pass":
                if not self._turn_acted_play:
                    self._emit_se("pass_empty", actor=seat, hand_n=len(p.hand))
                self.turn_phase = "discard"
            elif act.kind == "play_card":
                self._turn_acted_play = True
                c = self._pop_hand_card(seat, act.card_cid)
                t = act.target
                if c.kind in ("weapon", "armor", "horse_atk", "horse_def"):
                    old_eq = getattr(p, c.kind)
                    if old_eq is not None:
                        self.discard_pile.append(old_eq)
                    setattr(p, c.kind, c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 装备了 {c.short()}。")
                    if c.name == "诸葛连弩":
                        self._emit_se("equip_crossbow", actor=seat)
                    elif c.name == "八卦阵":
                        self._emit_se("equip_bagua", actor=seat)
                elif c.name == "桃":
                    self.discard_pile.append(c)
                    p.hp = min(p.max_hp, p.hp + 1)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 使用【桃】，体力回复至 {p.hp}/{p.max_hp}。")
                    self._emit_se("peach_heal", actor=seat, hp=p.hp, max_hp=p.max_hp)
                elif c.name == "酒":
                    self.discard_pile.append(c)
                    p.alcohol_used_turn = True
                    p.alcohol_buff = True
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 使用【酒】，下张杀伤害+1。")
                elif c.name == "杀":
                    self.discard_pile.append(c)
                    p.slashes_used += 1
                    dmg = 1 + (1 if p.alcohol_buff else 0) + (1 if p.firefly_buff else 0)
                    ignore_armor = p.firefly_buff or (p.weapon is not None and p.weapon.name == "青釭剑")
                    p.alcohol_buff = False
                    p.firefly_buff = False
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 对 {t+1}号位({self.players[t].hero.name}) 打出 {c.short()}(伤害{dmg})。")
                    if p.slashes_used >= 2:
                        self._emit_se("multi_slash", actor=seat, target=t, slashes_used=p.slashes_used, dmg=dmg)
                    self.stack.append({"type": "resolve_slash", "src": seat, "dst": t, "dmg": dmg, "card": c, "ignore_armor": ignore_armor})
                elif c.name == "无中生有":
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 使用【无中生有】。")
                    self._push_nullify_check("无中生有", seat, seat, {"type": "resolve_wuzhong", "user": seat})
                elif c.name == "过河拆桥":
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 对 {t+1}号位({self.players[t].hero.name}) 使用【过河拆桥】。")
                    self._push_nullify_check("过河拆桥", seat, t, {"type": "resolve_chaiqiao", "user": seat, "target": t, "zone": act.target_zone})
                elif c.name == "顺手牵羊":
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 对 {t+1}号位({self.players[t].hero.name}) 使用【顺手牵羊】。")
                    self._push_nullify_check("顺手牵羊", seat, t, {"type": "resolve_shunshou", "user": seat, "target": t, "zone": act.target_zone})
                elif c.name == "决斗":
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 对 {t+1}号位({self.players[t].hero.name}) 发起【决斗】！")
                    self._push_nullify_check("决斗", seat, t, {"type": "resolve_duel", "user": seat, "target": t, "responder": t})
                elif c.name in ("南蛮入侵", "万箭齐发", "桃园结义"):
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 打出群体锦囊【{c.name}】！")
                    self._emit_se("aoe_cast", actor=seat, scroll=c.name)
                    targets = self.clockwise_from(seat)
                    if c.name != "桃园结义":
                        targets = [s for s in targets if s != seat]
                    # Push in reverse order so first clockwise target resolves first!
                    for tgt in reversed(targets):
                        self._push_nullify_check(c.name, seat, tgt, {"type": "resolve_aoe_step", "user": seat, "target": tgt, "scroll": c.name})
            elif act.kind == "use_skill":
                self._turn_acted_play = True
                p.skill_used_turn = True
                sid = act.skill_id
                t = act.target
                if sid == "jingyuan":
                    c = self._pop_hand_card(seat, act.card_cid)
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位(景元) 发动【神君敕令】(弃{c.short()}) 劈向 {t+1}号位({self.players[t].hero.name})！")
                    self._push_damage(seat, t, 1, "【神君敕令】")
                elif sid == "aventurine":
                    jc = self._judge(seat, "筹码豪赌")
                    if jc.is_red:
                        self.events.append(f"[R{self.round_num}] {seat+1}号位(砂金) 豪赌成功！摸2张牌。")
                        self._draw_cards(seat, 2, log_event=False)
                        self._emit_se("aventurine_red", actor=seat, card=jc.short())
                    else:
                        self.events.append(f"[R{self.round_num}] {seat+1}号位(砂金) 判定黑色，未能摸牌。")
                        self._emit_se("aventurine_black", actor=seat, card=jc.short())
                elif sid == "silverwolf":
                    tp = self.players[t]
                    if tp.hand:
                        dc = tp.hand.pop(self.rng.randrange(len(tp.hand)))
                        self.discard_pile.append(dc)
                        self.events.append(f"[R{self.round_num}] {seat+1}号位(银狼) 发动【植入弱点】，令 {t+1}号位({tp.hero.name}) 弃置了 {dc.short()}。")
                        if dc.name in ("闪", "桃"):
                            self._draw_cards(seat, 1)
                            self._emit_se("sw_skill_hit", actor=seat, target=t, discarded=dc.name)
                        else:
                            self._emit_se("sw_skill_miss", actor=seat, target=t, discarded=dc.name)
                elif sid == "sparkle":
                    c = self._pop_hand_card(seat, act.card_cid)
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位(花火) 发动【假面剧场】(弃{c.short()}) 令 {t+1}号位({self.players[t].hero.name}) 摸2张牌。")
                    self._emit_se("skill_cast", actor=seat, target=t, skill_id=sid, skill_name="假面剧场")
                    self._draw_cards(t, 2, log_event=False)
                    if self.players[t].hp == self.players[t].max_hp:
                        self._draw_cards(seat, 1, log_event=False)
                elif sid == "kafka":
                    c = self._pop_hand_card(seat, act.card_cid)
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位(卡芙卡) 发动【言灵支配】(弃{c.short()}) 指向 {t+1}号位({self.players[t].hero.name})！")
                    self._emit_se("skill_cast", actor=seat, target=t, skill_id=sid, skill_name="言灵支配")
                    self.stack.append({"type": "resolve_kafka", "user": seat, "target": t})
                elif sid == "march7th":
                    c = self._pop_hand_card(seat, act.card_cid)
                    self.discard_pile.append(c)
                    tp = self.players[t]
                    tp.hp = min(tp.max_hp, tp.hp + 1)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位(三月七) 发动【冰晶照拂】(弃{c.short()}) 为 {t+1}号位({tp.hero.name}) 回1血({tp.hp}/{tp.max_hp})。")
                    self._emit_se("skill_cast", actor=seat, target=t, skill_id=sid, skill_name="冰晶照拂")
                elif sid == "firefly":
                    p.hp -= 1
                    p.firefly_buff = True
                    self.events.append(f"[R{self.round_num}] {seat+1}号位(流萤) 发动【焦土强袭】自损1血({p.hp}/{p.max_hp})，下张杀伤害+1且无视距离防具！")
                    self._emit_se("skill_cast", actor=seat, target=None, skill_id=sid, skill_name="焦土强袭")

        elif dec.kind == "discard_phase":
            c = self._pop_hand_card(seat, act.card_cid)
            self.discard_pile.append(c)
            self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 弃置 {c.short()}。")

        elif dec.kind == "respond_dodge":
            frame = self.stack.pop()
            if act.kind == "respond_yes":
                c = self._pop_hand_card(seat, act.card_cid)
                self.discard_pile.append(c)
                self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 打出 {c.short()} 闪避了{frame['reason']}。")
                self._emit_se("slash_dodged", src=frame.get("src"), dst=seat, dmg=frame.get("dmg", 1), reason=frame.get("reason", "【杀】"))
            else:
                self._push_damage(frame["src"], frame["dst"], frame["dmg"], frame["reason"])

        elif dec.kind == "respond_slash":
            frame = self.stack[-1]
            if frame["type"] == "wait_aoe_slash":
                self.stack.pop()
                if act.kind == "respond_yes":
                    c = self._pop_hand_card(seat, act.card_cid)
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 打出 {c.short()} 免疫了南蛮入侵。")
                else:
                    self._push_damage(frame["src"], frame["dst"], 1, "【南蛮入侵】")
            elif frame["type"] == "resolve_duel":
                u, t = frame["user"], frame["target"]
                other = u if seat == t else t
                if act.kind == "respond_yes":
                    c = self._pop_hand_card(seat, act.card_cid)
                    self.discard_pile.append(c)
                    self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 在决斗中打出 {c.short()}！")
                    frame["responder"] = other
                else:
                    self.stack.pop()
                    self._push_damage(other, seat, 1, "【决斗】")

        elif dec.kind == "respond_nullify":
            frame = self.stack[-1]
            if act.kind == "respond_yes":
                c = self._pop_hand_card(seat, act.card_cid)
                self.discard_pile.append(c)
                frame["negated"] = not frame["negated"]
                frame["last_nullifier"] = seat
                frame["depth"] += 1
                frame["order"] = self.clockwise_from(seat)
                frame["cursor"] = 0
                sc = frame["scroll_name"]
                t_seat = frame.get("target_seat")
                tgt_s = (
                    f"{t_seat+1}号位({self.players[t_seat].hero.name})"
                    if isinstance(t_seat, int) and 0 <= t_seat < len(self.players)
                    else "目标"
                )
                if sc in ("无中生有", "桃园结义"):
                    if frame["negated"]:
                        ev_msg = f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 打出 {c.short()} 阻止了 {tgt_s} 的【{sc}】！"
                    else:
                        ev_msg = f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 打出 {c.short()} 反无懈恢复了 {tgt_s} 的【{sc}】！"
                else:
                    if frame["negated"]:
                        ev_msg = f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 打出 {c.short()} 替 {tgt_s} 挡下了【{sc}】！"
                    else:
                        ev_msg = f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 打出 {c.short()} 反无懈使【{sc}】继续打击 {tgt_s}！"
                self.events.append(ev_msg)
            else:
                frame["cursor"] += 1

        elif dec.kind == "respond_dying":
            frame = self.stack[-1]
            v_seat = frame["victim"]
            if act.kind == "respond_yes":
                c = self._pop_hand_card(seat, act.card_cid)
                self.discard_pile.append(c)
                self.players[v_seat].hp += 1
                self.events.append(
                    f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 用 {c.short()} 救了 {v_seat+1}号位({self.players[v_seat].hero.name})，体力恢复至 {self.players[v_seat].hp}！"
                )
                self._emit_se(
                    "peach_save",
                    saver=seat,
                    victim=v_seat,
                    killer=frame.get("killer"),
                    card=c.name,
                    self_save=(seat == v_seat),
                )
            else:
                frame["cursor"] += 1

        elif dec.kind == "respond_kafka":
            frame = self.stack.pop()
            u = frame["user"]
            if act.kind == "give_card":
                c = self._pop_hand_card(seat, act.card_cid)
                self.players[u].hand.append(c)
                self.events.append(f"[R{self.round_num}] {seat+1}号位({p.hero.name}) 屈服于【言灵支配】，交出1张牌给 {u+1}号位(卡芙卡)。")
            else:
                self._push_damage(u, seat, 1, "【言灵支配】")

        self._advance()
        return act

    # ------------------------------------------------------------------
    # Engine-Computed Structured Observation Panel (for 2B LLM Agents!)
    # ------------------------------------------------------------------
    def _deduce_certain_roles_for_viewer(self, viewer_seat: int) -> dict[int, str]:
        """
        100% pure public-information mathematical deduction (ZERO role-peeking!):
        Given the fixed 5p multiset {主公:1, 忠臣:1, 反贼:2, 内奸:1}, subtract all publicly dead roles,
        the public Lord, and the viewer's own role. Whenever only ONE role type remains among the
        remaining unknown alive seats (e.g. Loyalist/Spy in 3p 主忠内 endgame, or Lord in 主反反),
        every unknown alive seat's role is mathematically 100% certain.
        """
        if self.num_players != 5 or self.boss_mode_active:
            return {}
        from collections import Counter as _Counter
        rem = _Counter({"主公": 1, "忠臣": 1, "反贼": 2, "内奸": 1})
        unknown_seats: list[int] = []
        for p in self.players:
            if (not p.alive) or p.seat == viewer_seat or p.role == "主公":
                if rem[p.role] > 0:
                    rem[p.role] -= 1
            else:
                unknown_seats.append(p.seat)
        rem_types = [r for r, c in rem.items() if c > 0]
        if unknown_seats and len(rem_types) == 1:
            only_role = rem_types[0]
            return {s: only_role for s in unknown_seats}
        return {}

    def render_observation(self, dec: PendingDecision) -> str:
        me = self.players[dec.seat]
        alive_cnt = len(self.alive_seats())
        dead_roles = [f"{p.seat+1}号({p.role})" for p in self.players if not p.alive]
        dead_str = "、".join(dead_roles) if dead_roles else "暂无阵亡"
        deduced_roles = self._deduce_certain_roles_for_viewer(me.seat)

        if self.num_players == 2:
            header = f"=== 崩铁×三国杀 1v1 单挑局（第{self.round_num}轮）==="
        elif self.boss_mode_active:
            header = f"=== 崩铁×三国杀 5人BOSS战·银狼Lv.999（第{self.round_num}轮 | 存活{alive_cnt}/5 | 已阵亡：{dead_str}）==="
        else:
            header = f"=== 崩铁×三国杀 5人身份局（第{self.round_num}轮 | 存活{alive_cnt}/5 | 已阵亡：{dead_str}）==="

        sl_disp = "无限(连弩)" if (me.weapon is not None and me.weapon.name == "诸葛连弩") else str(max(0, me.max_slashes(self.use_skills) - me.slashes_used))
        skill_line = f"【你的技能】{me.hero.skill_name}：{me.hero.skill_desc}" if self.use_skills else "【你的技能】本局为无技能纯牌局模式"
        if self.boss_mode_active and me.seat == self.boss_seat:
            skill_line += " | ⚡【银狼Lv.999开挂】出牌开始回满血；摸牌+3张；清0未救回时判红桃封号，非红桃减1上限回满。"
        lines = [
            header,
            f"【你的身份】{me.seat+1}号位 · {me.hero.name} · 身份：【{me.role}】",
            f"【胜利目标】{ROLE_GOALS[me.role]}",
            f"【你的状态】体力 {me.hp}/{me.max_hp} | 手牌上限 {me.hand_limit(self.use_skills)} | 攻击范围 {me.attack_range()} | 本回合剩余出杀 {sl_disp} | 装备：{me.equip_summary_obs()}",
            skill_line,
            f"【你的手牌({len(me.hand)}张)】" + ("、".join(c.obs_short() for c in me.hand) if me.hand else "空城"),
            "",
            "【全场座位信息（距离与射程已由引擎精确计算）】",
        ]
        for p in self.players:
            if not p.alive:
                lines.append(f"  {p.seat+1}号位 {p.hero.name} | ☠️已阵亡 | 亮明身份：【{p.role}】")
                continue
            if self.num_players == 2:
                pub_role = p.role if p.seat == me.seat else f"对手·{p.role}"
            elif self.boss_mode_active:
                if p.seat == me.seat:
                    pub_role = f"{p.role}·你自己"
                elif me.role == "讨伐同盟":
                    pub_role = "⚡唯一敌人·银狼BOSS·全力集火" if p.role == "银狼BOSS" else "🤝同盟队友·严禁攻击"
                else:
                    pub_role = "敌方·讨伐同盟"
            else:
                if p.seat == me.seat or p.role == "主公":
                    pub_role = p.role
                elif p.seat in deduced_roles:
                    pub_role = f"已推知·{deduced_roles[p.seat]}"
                else:
                    pub_role = "身份未知"
            if p.seat == me.seat:
                dist_tag = "你自己"
            else:
                d = self.distance(me.seat, p.seat)
                rng_tag = "可杀" if self.in_attack_range(me.seat, p.seat) else "够不着"
                dist_tag = f"距你={d}({rng_tag})"
            if self.use_skills:
                if p.seat == me.seat or not p.hero.skill_short:
                    sk = f" | 技能:{p.hero.skill_name}"
                else:
                    sk = f" | 技能:{p.hero.skill_name}({p.hero.skill_short})"
            else:
                sk = ""
            lines.append(
                f"  {p.seat+1}号位 {p.hero.name} [{pub_role}] | 体力{p.hp}/{p.max_hp} | 手牌{len(p.hand)} | 装备:{p.equip_summary_obs()} | {dist_tag}{sk}"
            )

        lines.append("")
        pub_summary = self._render_public_memory_summary(viewer_seat=me.seat)
        if pub_summary:
            lines.append(f"【本局公开攻防摘要（全历史客观统计）】{pub_summary}")
        lines.append("【近期牌桌公开动态】")
        for ev in self.events[-10:]:
            lines.append(f"  {ev}")

        lines.append("")
        lines.append(f"【当前待决策】{dec.prompt_note}")
        lines.append("【合法动作编号列表（只能从中选 1 个编号）】")
        for a in dec.legal_actions:
            boss_tag = ""
            if self.boss_mode_active and me.role == "讨伐同盟":
                is_help_act = (a.skill_id in ("sparkle", "march7th")) or ("回1血" in a.label) or ("假面剧场" in a.label)
                is_hostile_act = (
                    a.target is not None
                    and a.target != me.seat
                    and (not is_help_act)
                    and (a.kind in ("play_card", "use_skill"))
                )
                if is_hostile_act:
                    if a.target == self.boss_seat:
                        boss_tag = " 【🎯集火BOSS】"
                    else:
                        boss_tag = " 【⚠️严禁误伤同盟队友】"
                elif dec.kind == "respond_dying" and a.kind == "respond_yes":
                    v_s = dec.context.get("victim")
                    if v_s == self.boss_seat:
                        boss_tag = " 【⚠️严禁救BOSS】"
                    elif isinstance(v_s, int) and self.players[v_s].role == "讨伐同盟":
                        boss_tag = " 【🤝救同盟队友】"
            lines.append(f"  [{a.idx}] {a.label}{boss_tag}")
        lines.append('请先在思考中快速分析身份、血量、手牌与最优动作，然后严格输出唯一一行 JSON：{"action": 编号}')
        return "\n".join(lines)

    def _render_public_memory_summary(self, viewer_seat: int | None = None) -> str:
        """Objective public-fact summary across the entire match (prevents long-game scroll-off amnesia)."""
        if self.num_players == 2:
            return ""
        if self.boss_mode_active and self.boss_seat is not None:
            bp = self.players[self.boss_seat]
            n_ally = sum(1 for p in self.players if p.alive and p.seat != self.boss_seat)
            return (
                f"⚡BOSS战进行中：{bp.seat+1}号位银狼Lv.999(体力{bp.hp}/{bp.max_hp}) vs 讨伐同盟({n_ally}人存活)，"
                f"全员阵营已公开（全员与银狼基础距离为1；同盟出局时其余同盟各摸1牌）！"
            )
        import re as _re

        atk_l = [0] * 5
        hlp_l = [0] * 5
        kill_r = [0] * 5
        kill_c = [0] * 5
        dead_roles: dict[int, str] = {}

        r_atk = _re.compile(
            r"(\d)号位.*(?:对\s*(?:1号位|主公).*(?:杀|决斗|过河拆桥|顺手牵羊|猛攻|焦土强袭)|"
            r"(?:劈向|指向|重创|击伤|拆掉|杀)\s*(?:1号位|主公)|"
            r"植入弱点.*(?:1号位|主公)|"
            r"(?:阻止了|继续打击)\s*1号位)"
        )
        r_hlp = _re.compile(
            r"(\d)号位.*(?:救了\s*(?:1号位|主公)|为\s*(?:1号位|主公).*回1血|"
            r"令\s*(?:1号位|主公).*摸2张牌|替\s*1号位.*挡下了|反无懈恢复了\s*1号位)"
        )
        r_k1 = _re.compile(r"(\d)号位.*被\s*(\d)号位.*击杀.*【(反贼|忠臣|内奸)】")
        r_k2 = _re.compile(r"(\d)号位.*击杀\s*(\d)号位.*(反贼|忠臣|内奸)")

        # Pass 1: Lord-facing actions + revealed deaths
        for ev in self.events:
            m = r_k1.search(ev)
            if m:
                vs = int(m.group(1)) - 1
                ks = int(m.group(2)) - 1
                dr = m.group(3)
                if 0 <= vs < 5:
                    dead_roles[vs] = dr
                if 0 <= ks < 5:
                    if dr == "反贼":
                        kill_r[ks] += 1
                    elif dr == "忠臣":
                        kill_c[ks] += 1
                continue
            m = r_k2.search(ev)
            if m:
                ks = int(m.group(1)) - 1
                vs = int(m.group(2)) - 1
                dr = m.group(3)
                if 0 <= vs < 5:
                    dead_roles[vs] = dr
                if 0 <= ks < 5:
                    if dr == "反贼":
                        kill_r[ks] += 1
                    elif dr == "忠臣":
                        kill_c[ks] += 1
                continue
            m = r_atk.search(ev)
            if m:
                s = int(m.group(1)) - 1
                if 1 <= s < 5:
                    atk_l[s] += 1
                continue
            m = r_hlp.search(ev)
            if m:
                s = int(m.group(1)) - 1
                if 1 <= s < 5:
                    hlp_l[s] += 1

        # Publicly exposed rebels (strictly from public board facts — NEVER peeks hidden roles!)
        exposed_rebels = {
            s for s in range(1, 5)
            if dead_roles.get(s) == "反贼" or (dead_roles.get(s) not in ("忠臣", "内奸") and atk_l[s] >= 1 and hlp_l[s] == 0)
        }

        # Pass 2: Targeted hostile/helpful actions toward publicly exposed rebels
        hit_r = [0] * 5
        hlp_r = [0] * 5
        if exposed_rebels:
            r_hit_any = _re.compile(
                r"(?:\[R\d+\]\s*)?(\d)号位\([^)]+\).*(?:"
                r"对\s*(\d)号位\([^)]+\).*(?:打出.*【杀】|发起【决斗】|使用【过河拆桥】|使用【顺手牵羊】)|"
                r"(?:劈向|指向)\s*(\d)号位\([^)]+\)|"
                r"植入弱点】.*令\s*(\d)号位\([^)]+\)|"
                r"(?:阻止了|继续打击)\s*(\d)号位\([^)]+\))"
            )
            r_hlp_any = _re.compile(
                r"(?:\[R\d+\]\s*)?(\d)号位\([^)]+\).*(?:"
                r"救了\s*(\d)号位\([^)]+\)|"
                r"为\s*(\d)号位\([^)]+\)\s*回1血|"
                r"令\s*(\d)号位\([^)]+\)\s*摸2张牌|"
                r"(?:替|反无懈恢复了)\s*(\d)号位\([^)]+\))"
            )
            for ev in self.events:
                mh = r_hit_any.search(ev)
                if mh:
                    a_s = int(mh.group(1)) - 1
                    t_s = int(next(g for g in mh.groups()[1:] if g is not None)) - 1
                    if 1 <= a_s < 5 and t_s in exposed_rebels and a_s != t_s:
                        hit_r[a_s] += 1
                    continue
                mp = r_hlp_any.search(ev)
                if mp:
                    a_s = int(mp.group(1)) - 1
                    t_s = int(next(g for g in mp.groups()[1:] if g is not None)) - 1
                    if 1 <= a_s < 5 and t_s in exposed_rebels and a_s != t_s:
                        hlp_r[a_s] += 1

        parts: list[str] = []
        for s in range(1, 5):
            tags = []
            if atk_l[s] > 0:
                tags.append(f"攻主公×{atk_l[s]}")
            if hlp_l[s] > 0:
                tags.append(f"助主公×{hlp_l[s]}")
            if kill_r[s] > 0:
                tags.append(f"杀明反×{kill_r[s]}")
            if kill_c[s] > 0:
                tags.append(f"杀明忠×{kill_c[s]}")
            if hit_r[s] > 0:
                tags.append(f"帮主压敌×{hit_r[s]}")
            if hlp_r[s] > 0:
                tags.append(f"帮反方×{hlp_r[s]}")
            if tags:
                st = "已亡" if not self.players[s].alive else self.players[s].hero.name
                parts.append(f"{s+1}号({st}):{'/'.join(tags)}")
        base_str = "；".join(parts) if parts else "尚无明确攻防表态"

        # Objective 3-player endgame context (strictly public facts when both Rebels are dead!)
        dead_rebel_cnt = sum(1 for p in self.players if (not p.alive) and p.role == "反贼")
        alive_non_lord = [p.seat for p in self.players if p.alive and p.seat != 0]
        if dead_rebel_cnt >= 2 and self.players[0].alive and len(alive_non_lord) == 2:
            # Find index of 2nd Rebel death event
            rebel_death_ev_idx = -1
            seen_rd = 0
            for idx_e, ev in enumerate(self.events):
                m_d1 = r_k1.search(ev)
                m_d2 = r_k2.search(ev)
                dr_e = (m_d1.group(3) if m_d1 else (m_d2.group(3) if m_d2 else ""))
                if dr_e == "反贼":
                    seen_rd += 1
                    if seen_rd >= 2:
                        rebel_death_ev_idx = idx_e
                        break
            eg_hits: dict[tuple[int, int], int] = {}
            if rebel_death_ev_idx >= 0:
                r_eg_hit = _re.compile(
                    r"(?:\[R\d+\]\s*)?(\d)号位\([^)]+\).*(?:"
                    r"对\s*(\d)号位\([^)]+\).*(?:打出.*【杀】|发起【决斗】|使用【过河拆桥】|使用【顺手牵羊】)|"
                    r"(?:劈向|指向)\s*(\d)号位\([^)]+\)|"
                    r"植入弱点】.*令\s*(\d)号位\([^)]+\)|"
                    r"(?:阻止了|继续打击)\s*(\d)号位\([^)]+\))"
                )
                for ev in self.events[rebel_death_ev_idx + 1 :]:
                    me_h = r_eg_hit.search(ev)
                    if me_h:
                        a_s = int(me_h.group(1)) - 1
                        t_s = int(next(g for g in me_h.groups()[1:] if g is not None)) - 1
                        if a_s in alive_non_lord and t_s in (0, *alive_non_lord) and a_s != t_s:
                            eg_hits[(a_s, t_s)] = eg_hits.get((a_s, t_s), 0) + 1
            eg_bits = [
                f"{a+1}号攻{'主公' if t == 0 else f'{t+1}号'}×{cnt}"
                for (a, t), cnt in sorted(eg_hits.items())
            ]
            eg_act_str = "、".join(eg_bits) if eg_bits else "尚无直接互攻"
            s_a, s_b = alive_non_lord[0], alive_non_lord[1]
            pa, pb = self.players[s_a], self.players[s_b]
            state_str = f"{s_a+1}号({pa.hero.name},{pa.hp}血{len(pa.hand)}牌) vs {s_b+1}号({pb.hero.name},{pb.hp}血{len(pb.hand)}牌)"
            viewer_role = self.players[viewer_seat].role if (viewer_seat is not None and 0 <= viewer_seat < len(self.players)) else "主公"
            if viewer_role == "忠臣" and viewer_seat in alive_non_lord:
                other_s = s_b if viewer_seat == s_a else s_a
                po = self.players[other_s]
                base_str += (
                    f"｜【主忠内残局·内奸已明】两反均已阵亡，你是唯一忠臣，"
                    f"{other_s+1}号({po.hero.name},{po.hp}血{len(po.hand)}牌)必为唯一内奸！"
                    f"无须忌惮误伤，应全力攻拆击杀{other_s+1}号助主公获胜；两反亡后动向：{eg_act_str}"
                )
            elif viewer_role == "内奸" and viewer_seat in alive_non_lord:
                other_s = s_b if viewer_seat == s_a else s_a
                po = self.players[other_s]
                base_str += (
                    f"｜【主忠内残局·忠臣已明】两反均已阵亡，你是唯一内奸，"
                    f"{other_s+1}号({po.hero.name},{po.hp}血{len(po.hand)}牌)必为唯一忠臣！"
                    f"须优先全力压制并击杀{other_s+1}号再与主公单挑（切忌先杀主公）；两反亡后动向：{eg_act_str}"
                )
            else:
                if pa.hp >= 2 and pb.hp >= 2:
                    base_str += (
                        f"｜【主忠内残局·忠内未明·平衡削血】{state_str}"
                        f"（两方均≥2血无一击误杀忠臣风险，主公手牌充裕时宜平衡削血/拆牌压更肥一方、勿白弃进攻牌拖僵局，但切忌斩杀1血未明者）；"
                        f"两反亡后动向：{eg_act_str}"
                    )
                else:
                    base_str += (
                        f"｜【主忠内残局·忠内未明·防误杀1血】{state_str}"
                        f"（1血未明者若为忠臣误杀即弃全牌崩盘，切忌斩杀1血未明者，宜自保或非致命压制更厚一方）；"
                        f"两反亡后动向：{eg_act_str}"
                    )
        return base_str
