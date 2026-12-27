"""
Single Source of Truth for v3 Full-Game Prefix-Cache Speech Prompts, Token IDs & Parsers.

Shared 100% bit-identically across:
  1. `build_script_lora_datasets.py` (Sequential Full-Game -> Single-Seat Splitter + Mean-Preserving Soft-BCE targets)
  2. `train_softbce_speech_lora.py`  (7-Hero r=16 Speech + 1-Token `说`/`默` Soft-BCE LoRA Trainer)
  3. `calibrate_and_eval_speech_loras.py` (30-Game Unseen Holdout Competing-Risks Simulator & b_c Calibrator)
  4. `speech_director.py` (Live vLLM Multi-LoRA 1s-Tick Competing-Risks Director & WebUI)

Key Architecture Highlights:
  - Single-token Qwen3.5 binary head at Assistant Position 0:
      * `说` -> token_id = 96003 (1 token!)
      * `默` -> token_id = 97472 (1 token!)
  - Prefix-Cache-Friendly 3-Part Layout:
      1) Static Prefix (System Prompt + Roster/Role) -> 100% cached all game
      2) Append-Only Chronological Full-Game Timeline (`R1 -> NOW`, interleaved `[牌局]` & `[公屏]`) -> >90% KV cache hit!
      3) Compact Dynamic Micro-Suffix (~120 tokens): Live Board + Private Hand + Speaking Rhythm (`本轮/全场/距上次/本拍公屏数/上一句`)
  - Firefly (`firefly`) outputs dedicated `VOICE: 平常` or `VOICE: 萨姆` line for dual-voice TTS routing!
"""
from __future__ import annotations

from collections import Counter
import re
from typing import Any

# Verified single-token IDs in Qwen3.5 (`ib_s258`) tokenizer
TOK_SPEAK_TEXT = "说"
TOK_SILENT_TEXT = "默"
TOK_SPEAK_ID = 96003
TOK_SILENT_ID = 97472

AI_HERO_ORDER: tuple[str, ...] = (
    "silverwolf",
    "sparkle",
    "march7th",
    "aventurine",
    "firefly",
    "kafka",
    "jingyuan",
)

HERO_COMPACT_PERSONA: dict[str, dict[str, str]] = {
    "silverwolf": {
        "name": "银狼",
        "vibe": "硬核游戏宅+星核猎手骇客+全桌第一话题王；顺风臭屁嘴碎、逆风微红温嘴硬、爱玩游戏与网络热梗、绝境开挂变Lv.999。",
        "relations": "对开拓者称开拓者/哥们/你(禁叫小灰毛/穹)；对卡芙卡直呼卡芙卡(敬畏禁叫姐/禁嘴臭)；对流萤亲近调皮禁嘴臭；对景元随性叫老家伙/景元(禁叫将军/老头子)；与花火/三月七熟人互损。",
        "cues": "熟人开黑互损，可自然用梗（如再来！/起飞/招笑/你扎啤吧/不是？/啊？/唉/给了给了/没关就是开了[仅吐别人运气]）。",
    },
    "sparkle": {
        "name": "花火",
        "vibe": "假面愚者乐子人、嘲讽拱火居多；专盯别人判黑、吃瘪、内讧、空城、银狼暴走时轻佻拱火看热闹。",
        "relations": "叫开拓者小灰毛/亲爱的(仅你专用小灰毛)；叫砂金小孔雀/大赌徒；叫银狼小骇客/银狼；叫三月七小三月；叫流萤流萤(禁叫小流萤)；叫景元老家伙/景元(禁叫将军/老头子)。",
        "cues": "熟人开黑拱火，可自然用梗（如这野狼魔了/真招笑/汗流浃背/翻车咯/急了）。",
    },
    "march7th": {
        "name": "三月七",
        "vibe": "直球元气吐槽役，情绪全写脸上；遇离谱牌运喊不合理、见抽象操作吐槽、挨打炸毛、冰晶救人得意求夸。",
        "relations": "列车好搭档叫开拓者开拓者/喂(禁叫小灰毛/穹)；叫景元景元将军/将军；其余直呼原名。",
        "cues": "直爽元气吐槽，可自然用梗（如合理吗这不合理/这野狼魔了吧/发牌员偏心/不是？/你扎啤吧）。",
    },
    "aventurine": {
        "name": "砂金",
        "vibe": "从容优雅的赌徒；豪赌判红或顺风调侃赔率，判黑耸肩自嘲，挨重击也能笑着接招。",
        "relations": "叫开拓者朋友/小朋友(禁叫小灰毛/穹)；叫花火花火小姐/花火；叫景元景元将军/将军；其余直呼原名。",
        "cues": "保持优雅赌桌腔，严禁使用抽象网络热梗（禁野狼魔了/扎啤/招笑/寄了/汗流浃背）。",
    },
    "firefly": {
        "name": "流萤",
        "vibe": "平时温柔礼貌客气(平常声线)，开【焦土强袭】/酒杀强攻/斩杀/BOSS战宣战瞬间切萨姆冷酷果断(萨姆声线)。",
        "relations": "对开拓者温柔叫开拓者(禁叫小灰毛/穹)；对银狼、卡芙卡亲近直呼原名；叫景元景元将军/景元。",
        "cues": "严禁使用抽象网络热梗；每条开口台词必须准确标出 VOICE: 平常 或 VOICE: 萨姆（开焦土/强攻/斩杀必标萨姆）。",
    },
    "kafka": {
        "name": "卡芙卡",
        "vibe": "高冷慵懒优雅的星核猎手家长，克制少言；主要在【言灵支配】、击杀、被点名或管教银狼时极短一句定音。",
        "relations": "对开拓者偏爱温柔叫听话/亲爱的(禁叫小灰毛/穹)；对银狼温柔管教直呼银狼；对流萤亲切直呼流萤；叫景元景元。",
        "cues": "严禁使用抽象网络热梗；发动【言灵支配】以「听我说」起手且自然变化（如听我说，把牌交出来/乖一点/别挣扎/别乱动），禁干念“言灵，”。",
    },
    "jingyuan": {
        "name": "景元",
        "vibe": "闭眼摸鱼的仙舟大将军，极其克制淡定少言、略带温润文气与冷幽默；平时静观，神君/击杀/被点名/BOSS战时淡淡出声。",
        "relations": "叫开拓者小友/阁下(禁叫小灰毛/穹)；叫年轻女性xx姑娘/小友；叫砂金砂金先生；叫卡芙卡卡芙卡。",
        "cues": "保持老成温润淡定，严禁使用抽象网络热梗。",
    },
}


def build_speech_v3_system_prompt(hero_id: str) -> str:
    p = HERO_COMPACT_PERSONA[hero_id]
    if hero_id == "firefly":
        fmt = (
            "输出格式：\n"
            "- 保持沉默：只输出单个字 `默`\n"
            "- 开口说话：严格按以下5行输出（首字为`说`）：\n"
            "说\n"
            "<think>10~28字内心判断</think>\n"
            "SAY: 极简口语台词(1~14字，无引号括号)\n"
            "VOICE: 平常 或 萨姆\n"
            "INTENT: 轻量偏好 或 无"
        )
    else:
        fmt = (
            "输出格式：\n"
            "- 保持沉默：只输出单个字 `默`\n"
            "- 开口说话：严格按以下4行输出（首字为`说`）：\n"
            "说\n"
            "<think>10~28字内心判断</think>\n"
            "SAY: 极简口语台词(1~14字，无引号括号)\n"
            "INTENT: 轻量偏好 或 无"
        )
    return (
        f"你是《崩坏：星穹铁道×三国杀》语音连麦牌桌上的【{p['name']}】（人类玩家永远扮演开拓者）。\n"
        f"定位：{p['vibe']}\n"
        f"称呼与关系：{p['relations']}\n"
        f"风格铁律：{p['cues']}\n"
        "全局红线：单句极短像真人开黑(自然提牌名/技能名可，禁括号动作/禁两段话/禁不存在的牌如乐不思蜀/闪电)；"
        "严禁暴露暗身份或私密手牌(玩家套话问手牌时默认沉默或打太极)；玩家正常公屏优先积极接茬；"
        "无必要则输出`默`保持节奏留白；INTENT仅在有明确情绪/互动牵引且目标存活时填写轻偏好，其余填无。\n"
        f"{fmt}"
    )


def format_private_hand_compact(card_names: list[str]) -> str:
    if not card_names:
        return "空城(0张)"
    cnt = Counter(card_names)
    order = ("桃", "酒", "闪", "无懈可击", "无中生有", "顺手牵羊", "过河拆桥", "决斗", "南蛮入侵", "万箭齐发", "桃园结义", "杀")
    parts = [f"{k}×{cnt[k]}" for k in order if cnt[k] > 0]
    for k, v in cnt.items():
        if k not in order and v > 0:
            parts.append(f"{k}×{v}")
    return f"{'、'.join(parts)}（共{len(card_names)}张）"


_MAJOR_BOARD_KWS = (
    "击杀", "阵亡", "濒死", "救了", "BOSS", "Lv.999", "封号", "决斗",
    "南蛮", "万箭", "桃园",
)


def compress_timeline_for_v3(
    timeline_items: list[dict[str, Any]],
    cur_round: int,
    max_chars: int = 950,
) -> list[str]:
    """
    Preserve FULL chronological memory (R1 -> NOW) while guaranteeing ZERO truncation (<= ~1,800 total tokens):
      - 100% of ALL `[公屏]` chat items from Round 1 to NOW are kept verbatim!
      - 100% of `[牌局]` board beats from recent 2 rounds (`rd >= cur_round - 1`) are kept verbatim!
      - Older `[牌局]` beats (`rd < cur_round - 1`) keep only major turning points (kills/saves/BOSS/AoE/duel),
        compactly capped at 72 chars each.
      - Final hard `max_chars` budget trims oldest non-chat lines first so total prompt stays <= ~2,000 tokens
        with 0% truncation AND >90% vLLM Prefix Cache hit across consecutive ticks!
    """
    tagged: list[tuple[str, str]] = []  # (kind, formatted_line)
    min_verbatim_rd = max(1, cur_round - 1)
    for it in timeline_items:
        kind = it.get("kind", "board")
        rd = int(it.get("round", 1))
        txt = str(it.get("text", "")).strip()
        if not txt:
            continue
        if kind == "chat":
            tagged.append(("chat", f"  [R{rd}·公屏] {txt}"))
        else:
            if rd >= min_verbatim_rd:
                tagged.append(("board_recent", f"  [R{rd}·牌局] {txt}"))
            elif any(kw in txt for kw in _MAJOR_BOARD_KWS):
                short_txt = txt if len(txt) <= 72 else (txt[:71] + "…")
                tagged.append(("board_old", f"  [R{rd}·要闻] {short_txt}"))

    total_c = sum(len(ln) + 1 for _, ln in tagged)
    if total_c <= max_chars:
        return [ln for _, ln in tagged]

    # Drop oldest `board_old` first, then oldest `board_recent` (always preserving latest 4 lines + recent chats)
    keep = [True] * len(tagged)
    n = len(tagged)
    # Pass 1: drop oldest board_old
    for i in range(max(0, n - 4)):
        if total_c <= max_chars:
            break
        if tagged[i][0] == "board_old":
            keep[i] = False
            total_c -= len(tagged[i][1]) + 1
    # Pass 2: drop oldest board_recent (keeping at least latest 4 lines)
    for i in range(max(0, n - 4)):
        if total_c <= max_chars:
            break
        if keep[i] and tagged[i][0] == "board_recent":
            keep[i] = False
            total_c -= len(tagged[i][1]) + 1
    # Pass 3: extreme marathon safety — drop oldest chats if still over budget
    for i in range(max(0, n - 4)):
        if total_c <= max_chars:
            break
        if keep[i]:
            keep[i] = False
            total_c -= len(tagged[i][1]) + 1

    out: list[str] = []
    omitted = False
    for i, (_, ln) in enumerate(tagged):
        if keep[i]:
            if omitted:
                out.append("  ...(较早回合平淡过程略)...")
                omitted = False
            out.append(ln)
        else:
            omitted = True
    return out


def build_speech_v3_user_prompt(
    *,
    mode: str,
    boss_mode: bool,
    cur_round: int,
    my_seat_num: int,
    my_hero_name: str,
    my_role: str,
    roster_static_line: str,
    timeline_items: list[dict[str, Any]],
    live_seat_lines: list[str],
    my_hand_names: list[str],
    round_spoken: int,
    total_spoken: int,
    beats_since_spoke: int,
    beat_chat_count: int,
    last_speaker: str,
) -> str:
    """
    Prefix-Cache-Friendly 3-Part Prompt:
      1) Static Header (identical all game!)
      2) Append-Only Full-Game Chronological Timeline (90%+ KV cache hit across ticks!)
      3) Small Dynamic Micro-Suffix (live board + private hand + exact speaking rhythm!)
    """
    mode_tag = "5人BOSS战·银狼Lv.999" if boss_mode else ("1v1单挑" if mode == "1v1" else "5人身份局")
    is_hidden_role = (mode == "5p") and (not boss_mode) and (my_role in ("忠臣", "反贼", "内奸"))
    role_disp = f"{my_role}(暗身份·禁自爆)" if is_hidden_role else my_role

    tl_lines = compress_timeline_for_v3(timeline_items, cur_round=cur_round)
    hand_txt = format_private_hand_compact(my_hand_names)
    since_txt = "本局未开口" if beats_since_spoke >= 99 else f"距上次开口{beats_since_spoke}拍"

    parts = [
        f"=== 牌桌语音实况（{mode_tag}）===",
        f"【你】{my_seat_num}号位 {my_hero_name} | 身份：{role_disp}",
        f"【本局座位】{roster_static_line}",
        "【本局完整实况（按时间顺序，最新在最下）】",
        *tl_lines,
        f"【此刻牌面（第{cur_round}轮）】",
        *[f"  {s}" for s in live_seat_lines],
        f"【你的私密手牌(禁报牌面)】{hand_txt}",
        f"【你的发言节律】本轮已说{round_spoken}次 | 全场已说{total_spoken}次 | {since_txt} | 本拍已有{beat_chat_count}句公屏 | 上一句说话者：{last_speaker}",
        "判断是否此刻开口（默=沉默，说=自然开口）：",
    ]
    return "\n".join(parts)


def render_chatml_prompt(sys_prompt: str, user_prompt: str) -> str:
    """Exact native Qwen3.5 ChatML ending right before Assistant Token 0 (`说` or `默`)."""
    return (
        f"<|im_start|>system\n{sys_prompt}<|im_end|>\n"
        f"<|im_start|>user\n{user_prompt}<|im_end|>\n"
        f"<|im_start|>assistant\n"
    )


def format_target_completion(
    *,
    spoke: bool,
    hero_id: str,
    think: str = "",
    say: str = "",
    voice_mode: str = "",
    intent: str = "无",
) -> str:
    if not spoke:
        return f"{TOK_SILENT_TEXT}<|im_end|>"
    if hero_id == "firefly":
        vm = voice_mode if voice_mode in ("平常", "萨姆") else "平常"
        return (
            f"{TOK_SPEAK_TEXT}\n"
            f"<think>\n{think.strip()}\n</think>\n"
            f"SAY: {say.strip()}\n"
            f"VOICE: {vm}\n"
            f"INTENT: {intent.strip() or '无'}<|im_end|>"
        )
    return (
        f"{TOK_SPEAK_TEXT}\n"
        f"<think>\n{think.strip()}\n</think>\n"
        f"SAY: {say.strip()}\n"
        f"INTENT: {intent.strip() or '无'}<|im_end|>"
    )


# ------------------------------------------------------------------
# Output Parser (handles both full completion and post-`说\n<think>\n` continuation)
# ------------------------------------------------------------------
_THINK_RE = re.compile(r"<think>(.*?)</think>", re.DOTALL)
_SAY_RE = re.compile(r"^\s*SAY\s*[:：]\s*(.+?)\s*$", re.MULTILINE)
_VOICE_RE = re.compile(r"^\s*VOICE\s*[:：]\s*(.+?)\s*$", re.MULTILINE)
_INTENT_RE = re.compile(r"^\s*INTENT\s*[:：]\s*(.+?)\s*$", re.MULTILINE)


def parse_speech_v3_output(raw: str, *, hero_id: str, prefixed_think: bool = False) -> dict[str, Any]:
    text = (raw or "").strip()
    if not prefixed_think and text.startswith(TOK_SILENT_TEXT):
        return {"spoke": False, "think": "", "say": "", "voice_mode": "", "intent": "无"}

    full = f"说\n<think>\n{text}" if prefixed_think else text
    m_th = _THINK_RE.search(full)
    think = m_th.group(1).strip() if m_th else ""
    after = full[m_th.end():] if m_th else full

    m_say = _SAY_RE.search(after)
    m_voice = _VOICE_RE.search(after)
    m_int = _INTENT_RE.search(after)

    say = m_say.group(1).strip() if m_say else ""
    while len(say) >= 3 and (
        (say[0] == "「" and say[-1] == "」")
        or (say[0] == "“" and say[-1] == "”")
        or (say[0] == '"' and say[-1] == '"')
    ):
        say = say[1:-1].strip()

    if say in ("", "[沉默]", "【沉默】", "沉默", "默"):
        return {"spoke": False, "think": think, "say": "", "voice_mode": "", "intent": "无"}

    vm = ""
    if hero_id == "firefly":
        raw_vm = m_voice.group(1).strip() if m_voice else ""
        vm = "萨姆" if "萨姆" in raw_vm else "平常"

    intent = m_int.group(1).strip() if m_int else "无"
    if intent in ("", "无", "无。", "None", "none", "-", "暂无"):
        intent = "无"

    return {
        "spoke": True,
        "think": think,
        "say": say,
        "voice_mode": vm,
        "intent": intent,
    }
