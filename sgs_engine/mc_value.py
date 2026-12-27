"""
True Information-Set Counterfactual Monte-Carlo Value Engine (`V_MC(s, a)`) for Branch 2.

Upgraded v2 (2026-12-24):
  1. Exact Bayesian Hidden-Role Determinization over ALL alive non-Lord, non-viewer seats:
     enumerates all valid permutations of the remaining hidden role multiset (at most 3!=6 or 4!=24)
     weighted by public suspicion likelihood, eliminating single-seat cheating leaks!
  2. Renegade Secondary Progress Shaping (strictly subordinate to true win=1.0):
     gives smooth signal for keeping Lord alive (>=3 alive Lord death = 0.0), eliminating rebels,
     and reaching Lord-vs-Renegade endgame (0.22) even when rollout bot baseline Renegade WR is low.
  3. Two-Stage Adaptive Racing (`eval_actions_mc_racing` / optional `racing=True`):
     Stage 1 screens all actions with M1 worlds, prunes clearly dominated actions (>0.16 behind),
     and concentrates Stage 2 budget (up to M2=96..128 worlds) on Top candidates for 2x sharper precision!
"""
from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor
import copy
import itertools
import math
import multiprocessing
import os
import random

from .bots import StrongHeuristicBot, infer_rebel_suspicion
from .cards import Card
from .engine import Action, PendingDecision, SGSGame


def _role_outcome_score(game: SGSGame, seat: int, shape_renegade: bool = True) -> float:
    role = game.players[seat].role
    wf = game.winner_faction
    if getattr(game, "boss_mode_active", False) or role in ("银狼BOSS", "讨伐同盟"):
        if wf is None or wf == "平局":
            bs = getattr(game, "boss_seat", None)
            if bs is not None:
                boss_hp = game.players[bs].hp / max(1, game.players[bs].max_hp)
                return (0.45 + 0.10 * boss_hp) if role == "银狼BOSS" else (0.55 - 0.10 * boss_hp)
            return 0.50
        return 1.0 if wf == role else 0.0
    if game.num_players == 2:
        if wf is None or wf == "平局":
            opp = 1 - seat
            return max(0.35, min(0.65, 0.50 + 0.03 * (game.players[seat].hp - game.players[opp].hp)))
        return 1.0 if wf == role else 0.0
    if wf is None or wf == "平局":
        me_alive = 1.0 if game.players[seat].alive else 0.0
        lord_hp = game.players[0].hp / max(1, game.players[0].max_hp)
        if role in ("主公", "忠臣"):
            return 0.48 + 0.04 * lord_hp
        if role == "反贼":
            return 0.52 - 0.04 * lord_hp
        return 0.46 + 0.06 * me_alive
    if role in ("主公", "忠臣"):
        return 1.0 if wf == "主忠" else 0.0
    if role == "反贼":
        return 1.0 if wf == "反贼" else 0.0
    if role == "内奸":
        if wf == "内奸":
            return 1.0
        if not shape_renegade:
            return 0.0
        # Strictly subordinate secondary shaping for Renegade so MC has clean "protect Lord -> clear Rebels -> duel Lord" gradient
        if wf == "反贼":
            # Lord died with >=3 alive -> catastrophic Renegade failure!
            return 0.0
        # wf == "主忠": Lord survived and Rebels were cleared!
        dead_rebels = sum(1 for p in game.players if (not p.alive) and p.role == "反贼")
        # Check if Renegade made it to final 1v1 showdown with Lord (all other 3 non-Lord roles dead)
        others_dead = sum(1 for s in range(1, 5) if s != seat and (not game.players[s].alive))
        if others_dead == 3:
            return 0.22
        if dead_rebels >= 2:
            return 0.12
        if dead_rebels == 1:
            return 0.06
        return 0.02
    return 0.0


def _sample_bayesian_hidden_roles(game: SGSGame, viewer_seat: int, rng: random.Random) -> None:
    """
    Re-sample hidden roles of ALL alive non-Lord, non-viewer seats from the exact remaining role
    multiset, weighted by public suspicion scores (`infer_rebel_suspicion`).
    Guarantees:
      - Zero cheating oracle leakage (never uses true hidden roles of any alive seat except viewer!)
      - Exact pigeonhole role-count conservation (1 Lord, 1 Loyalist, 2 Rebels, 1 Renegade)
      - Respects public attack/help evidence softly (e.g. a seat that attacked Lord is very likely Rebel,
        small chance Renegade, near-zero Loyalist; a seat that helped Lord is likely Loyalist or disguised Renegade).
    """
    if game.num_players != 5 or getattr(game, "boss_mode_active", False):
        return
    unknown_seats = [
        s for s in range(1, 5)
        if s != viewer_seat and game.players[s].alive
    ]
    if len(unknown_seats) < 2:
        return

    # Remaining role pool is exact multiset of these alive unknown seats (invariant under permutation!)
    rem_roles = sorted(game.players[s].role for s in unknown_seats)
    uniq_perms = sorted(set(itertools.permutations(rem_roles)))
    if len(uniq_perms) <= 1:
        return

    susp = infer_rebel_suspicion(game, viewer_seat)
    log_ws: list[float] = []
    for perm in uniq_perms:
        lp = 0.0
        for s, r in zip(unknown_seats, perm):
            sc = max(-4.0, min(4.0, float(susp.get(s, 0.0))))
            if r == "反贼":
                lp += 0.85 * sc
            elif r == "忠臣":
                # Attacking Lord strongly rules out Loyalist; helping Lord strongly favors Loyalist
                lp += (-1.35 * sc) if sc > 0 else (-0.95 * sc)
            elif r == "内奸":
                # Renegade tends to stay neutral or help Lord early, rarely hard-rushes Lord early
                lp += (-0.55 * sc) if sc > 1.5 else (-0.12 * abs(sc))
        log_ws.append(lp)

    m_lp = max(log_ws)
    ws = [math.exp(x - m_lp) for x in log_ws]
    tot = sum(ws)
    pick = rng.random() * tot
    acc = 0.0
    chosen = uniq_perms[-1]
    for perm, w in zip(uniq_perms, ws):
        acc += w
        if pick <= acc:
            chosen = perm
            break

    for s, nr in zip(unknown_seats, chosen):
        game.players[s].role = nr


def _determinize_world(base_game: SGSGame, viewer_seat: int, world_seed: int) -> SGSGame:
    """Deep-copy game state and re-shuffle unseen cards AND Bayesian hidden roles."""
    g = copy.deepcopy(base_game)
    rng = random.Random(world_seed)
    g.rng = random.Random(world_seed ^ 0x5A3C9E1)
    # Prevent easter egg from firing randomly inside hypothetical MC rollouts
    if hasattr(g, "boss_egg_prob"):
        g.boss_egg_prob = 0.0

    unseen: list[Card] = list(g.deck)
    other_counts: list[tuple[int, int]] = []
    for s in range(g.num_players):
        if s != viewer_seat and g.players[s].alive:
            other_counts.append((s, len(g.players[s].hand)))
            unseen.extend(g.players[s].hand)
            g.players[s].hand.clear()

    rng.shuffle(unseen)
    pos = 0
    for s, cnt in other_counts:
        g.players[s].hand = unseen[pos : pos + cnt]
        pos += cnt
    g.deck = unseen[pos:]

    _sample_bayesian_hidden_roles(g, viewer_seat, rng)
    return g


def _rollout_subset(
    game: SGSGame,
    viewer: int,
    action_indices: list[int],
    world_start: int,
    n_worlds: int,
    seed_base: int,
    max_rollout_rounds: int,
    shape_renegade: bool = True,
) -> dict[int, float]:
    totals: dict[int, float] = {idx: 0.0 for idx in action_indices}
    for m in range(world_start, world_start + n_worlds):
        w_seed = seed_base + m * 131
        world_template = _determinize_world(game, viewer, w_seed)
        world_template.max_rounds = max(world_template.round_num + 12, max_rollout_rounds)
        for idx in action_indices:
            g = copy.deepcopy(world_template)
            g.apply_action(idx)
            bots = [StrongHeuristicBot(seed=w_seed + s * 17) for s in range(g.num_players)]
            guard = 0
            while (not g.done) and (g.pending is not None) and guard < 600:
                dec = g.pending
                g.apply_action(bots[dec.seat].act(g, dec))
                guard += 1
            totals[idx] += _role_outcome_score(g, viewer, shape_renegade=shape_renegade)
    return totals


def eval_actions_mc(
    game: SGSGame,
    action_indices: list[int],
    n_worlds: int = 24,
    seed_base: int = 90000,
    max_rollout_rounds: int = 25,
    racing: bool = False,
    stage1_worlds: int = 24,
    stage2_worlds: int = 96,
    prune_gap: float = 0.16,
    min_keep: int = 3,
    shape_renegade: bool = True,
) -> dict[int, float]:
    """
    Evaluate each legal action in `action_indices` using Information-Set CRN Monte-Carlo rollouts.
    When `racing=True` and `len(unique_idxs) > min_keep`:
      - Stage 1 evaluates all actions with `stage1_worlds` worlds.
      - Stage 2 prunes actions > `prune_gap` below Stage-1 leader (keeping at least `min_keep` top actions)
        and adds extra worlds up to `max(n_worlds, stage2_worlds)` for high-precision ranking!
    """
    assert game.pending is not None and not game.done
    viewer = game.pending.seat
    unique_idxs = sorted(set(action_indices))

    if (not racing) or len(unique_idxs) <= min_keep:
        m_tot = max(n_worlds, stage2_worlds) if racing else n_worlds
        tots = _rollout_subset(
            game, viewer, unique_idxs, 0, m_tot, seed_base, max_rollout_rounds, shape_renegade=shape_renegade
        )
        return {idx: round(tots[idx] / max(1, m_tot), 4) for idx in unique_idxs}

    m1 = min(stage1_worlds, n_worlds)
    m2_tot = max(n_worlds, stage2_worlds)
    t1 = _rollout_subset(
        game, viewer, unique_idxs, 0, m1, seed_base, max_rollout_rounds, shape_renegade=shape_renegade
    )
    scores1 = {idx: t1[idx] / max(1, m1) for idx in unique_idxs}
    ranked = sorted(unique_idxs, key=lambda i: scores1[i], reverse=True)
    v_top = scores1[ranked[0]]
    survivors = [i for i in ranked if (v_top - scores1[i]) <= prune_gap]
    if len(survivors) < min_keep:
        survivors = ranked[:min_keep]

    extra = m2_tot - m1
    out: dict[int, float] = {}
    if extra > 0:
        t2 = _rollout_subset(
            game, viewer, survivors, m1, extra, seed_base, max_rollout_rounds, shape_renegade=shape_renegade
        )
        for idx in unique_idxs:
            if idx in t2:
                out[idx] = round((t1[idx] + t2[idx]) / float(m2_tot), 4)
            else:
                out[idx] = round(scores1[idx], 4)
    else:
        out = {idx: round(scores1[idx], 4) for idx in unique_idxs}
    return out


def _mp_worker(task: tuple) -> tuple[int, dict[int, float]]:
    if len(task) == 5:
        gid, game, action_indices, n_worlds, seed_base = task
        return gid, eval_actions_mc(game, action_indices, n_worlds=n_worlds, seed_base=seed_base)
    gid, game, action_indices, n_worlds, seed_base, kw = task
    return gid, eval_actions_mc(game, action_indices, n_worlds=n_worlds, seed_base=seed_base, **kw)


def eval_batch_mc_parallel(
    tasks: list[tuple],
    max_workers: int | None = None,
) -> dict[int, dict[int, float]]:
    """Evaluate a batch of `(gid, game, action_indices, n_worlds, seed_base[, kwargs_dict])` across CPU cores."""
    workers = max_workers or min(12, max(1, (os.cpu_count() or 4) - 2))
    out: dict[int, dict[int, float]] = {}
    if workers <= 1 or len(tasks) <= 1:
        for t in tasks:
            gid, res = _mp_worker(t)
            out[gid] = res
        return out
    ctx = multiprocessing.get_context("spawn")
    with ProcessPoolExecutor(max_workers=workers, mp_context=ctx) as ex:
        for gid, res in ex.map(_mp_worker, tasks):
            out[gid] = res
    return out
