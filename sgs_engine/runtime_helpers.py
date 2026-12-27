"""
Self-contained pure-Python runtime helpers for HSR x SGS (ZERO torch / vllm / training-script dependencies).
"""
from __future__ import annotations

import json
import re
from typing import TYPE_CHECKING, Any

if TYPE_CHECKING:
    import aiohttp
    from .engine import PendingDecision, SGSGame

# ---------------------------------------------------------------------------
# Speech Guardrail Constants & Event Polishing
# ---------------------------------------------------------------------------
ABSTRACT_MEMES = (
    "野狼魔了", "扎啤", "招笑", "没有人类了", "是人？", "汗流浃背", "红温", "寄了",
    "阳寿", "抽象", "没关就是开了", "这让你运到了", "狼尊", "白嫖", "发牌员",
)
FORBIDDEN_CARDS = (
    "乐不思蜀", "兵粮寸断", "闪电", "藤甲", "白银狮子", "古锭刀",
    "借刀杀人", "五谷丰登", "铁索连环", "火攻",
)
HAND_LEAK_RE = re.compile(
    r"(我手里|我手上|我摸到了|我留着|我还有|手里只剩|手上只剩)\s*"
    r"(有|就|只有|只剩|全是|握着|捏着)?\s*[一二两三四1-4]?\s*张?\s*"
    r"(杀|闪|桃|酒|无懈|顺手|过河|决斗|南蛮|万箭)"
)
NON_MEME_HERO_IDS = {"firefly", "kafka", "aventurine", "jingyuan"}
ROLE_LEAK_RE = re.compile(r"(我是|本座是|咱是|作为)(内奸|反贼|忠臣)|亮明.*(内奸|反贼|忠臣)")
STAGE_BRACKET_RE = re.compile(r"[（(][^）)]{1,12}[)）]|\*[^*]{1,12}\*")
STIFF_CLICHES = (
    "区区", "愚蠢", "可笑至极", "休想得逞", "地图炮",
    "记小本本", "嘴倒是比你命长", "下回合第一个", "菜就多练",
)
_AOE_DUP_RE = re.compile(
    r"打出\s*[^；]*?【无懈可击】干预【(南蛮入侵|万箭齐发|桃园结义)】！；【\1】\(仅对([^)]+)\)被【无懈可击】抵消！"
)


def polish_event_string(s: str, human_seat_num: int) -> str:
    out = _AOE_DUP_RE.sub(r"打出【无懈可击】，仅抵消了【\1】对\2的效果！", s)
    out = out.replace(f"{human_seat_num}号位(穹)", f"{human_seat_num}号位(开拓者)")
    out = out.replace(f"{human_seat_num}号(穹)", f"{human_seat_num}号(开拓者)")
    return out


# ---------------------------------------------------------------------------
# Local 2B Decision Prompt & Action Parser
# ---------------------------------------------------------------------------
SGS_SYSTEM_PROMPT = (
    "你是《崩铁×三国杀》资深策略玩家，目标是按当前对局模式与阵营胜利条件赢得牌局。\n"
    "【核心规则】出牌阶段每结算1个动作后仍可继续出牌连招；5人局固定1主1忠2反1内，存活≥3人时主公阵亡反贼直胜（内奸必保主）；"
    "【闪】仅抵消杀/万箭；【桃】仅回血/濒死救人；【酒】限1次下杀+1伤或自救；【无懈可击】仅抵消锦囊（绝不能挡杀或英雄技能）；"
    "【桃园结义】仅已受伤者回1血；【决斗】目标先出杀；同类装备顶旧；弃牌阶段选中的牌会被扔掉。\n"
    '请先在 <think>...</think> 内分析身份局势、距离防具、斩杀线与出牌顺序，然后仅输出一行合法 JSON：{"action": 编号}（勿输出多余文字）。'
)


def parse_action_json(raw_text: str, n_actions: int) -> tuple[int, bool, str]:
    """Parse strict `{"action": k}` after </think>. Returns (idx, strict_ok, think_str)."""
    s = (raw_text or "").strip()
    if "</think>" in s:
        th, body = s.split("</think>", 1)
        th = th.replace("<think>", "").strip()
        body = body.strip()
    else:
        th, body = "", s

    m = re.search(r'\{[^{}]*"action"\s*:\s*(-?\d+)[^{}]*\}', body)
    if m:
        k = int(m.group(1))
        if 0 <= k < n_actions:
            return k, True, th
    m2 = re.search(r"action[^0-9\-]{0,5}(\d+)", body, re.I)
    if m2:
        k = int(m2.group(1))
        if 0 <= k < n_actions:
            return k, False, th
    return 0, False, th


def role_won(role: str, winner_faction: str | None) -> float:
    if winner_faction == "平局" or winner_faction is None:
        return 0.5
    if role in ("主公", "忠臣"):
        return 1.0 if winner_faction == "主忠" else 0.0
    if role == "反贼":
        return 1.0 if winner_faction == "反贼" else 0.0
    if role == "内奸":
        return 1.0 if winner_faction == "内奸" else 0.0
    if role in ("红方", "蓝方", "银狼BOSS", "讨伐同盟"):
        return 1.0 if winner_faction == role else 0.0
    return 0.0


# ---------------------------------------------------------------------------
# Optional Cloud / Dev-Mode Helpers (No Hard Dependency on API Keys)
# ---------------------------------------------------------------------------
def build_alive_skills_dossier(game: "SGSGame") -> str:
    if not game.use_skills:
        return "（本局为无技能纯牌局）"
    lines = []
    for p in game.players:
        if p.alive:
            lines.append(f"- {p.seat+1}号位 {p.hero.name}：【{p.hero.skill_name}】{p.hero.skill_desc}")
    return "\n".join(lines)


def _parse_json_loose(content: str) -> dict[str, Any] | None:
    if not content:
        return None
    try:
        obj = json.loads(content)
        return obj if isinstance(obj, dict) else None
    except Exception:
        m = re.search(r"\{.*\}", content, flags=re.S)
        if m:
            try:
                obj = json.loads(m.group(0))
                return obj if isinstance(obj, dict) else None
            except Exception:
                return None
    return None


def strip_obs_footer(obs: str) -> str:
    lines = obs.rstrip().splitlines()
    if lines and ('{"action":' in lines[-1] or "唯一一行 JSON" in lines[-1]):
        lines = lines[:-1]
    return "\n".join(lines)


SYS_V14B_HYBRID = (
    '你是《崩铁×三国杀》资深实战玩家。请输出唯一一个合法 JSON 对象：\n'
    '{"think": "按下方5段结构写出的精炼、有深度的第一人称中文思考", "action": 合法动作纯整数编号}\n\n'
    "【一、本局精确规则与实战要点（严格遵守，勿套用未实装特效）】\n"
    "1. 基础与连招：摸牌默认2张（1v1先手首回合摸1）；默认限出1杀；弃牌手牌上限=当前体力（穹被动+1）。"
    "出牌阶段每结算1个动作后仍可继续出牌连招（先无中/拆/顺/装武器/喝酒再出杀）。菜单末尾固定为“结束出牌阶段”。\n"
    "2. 距离与装备：赤兔(-1马)仅缩自己看他人距离-1（最低1）；的卢(+1马)令他人看自己距离+1；基础攻距1，"
    "武器替换为对应范围：诸葛连弩(距1/无限杀不扩距)、青釭剑(距2/破防无视仁王八卦)、青龙偃月刀(距3无特效)、方天画戟(距4无特效)；"
    "防具：仁王盾(免黑杀)、八卦阵(判红闪)。同类装备顶旧铁律：装新武器会立刻顶掉旧武器并失去旧武器特效。\n"
    "3. 5人身份局：1主1忠2反1内，存活≥3人时主公阵亡反贼直胜、内奸同步判负（此时内奸必保主）；"
    "2反阵亡后忠臣眼中剩余非主公必为内奸；主公误杀忠臣弃全牌；击杀反贼奖摸3牌。1v1单挑纯敌对，击杀对手即胜。\n"
    "4. 牌效铁律：【杀】可用【闪】抵消；【闪】仅抵消【杀】与【万箭齐发】；【桃】自回1血或濒死救任意角色；"
    "【酒】限1次下杀+1伤或濒死自救；【决斗】无距离限制且由目标先出杀；【桃园结义】仅已受伤者回1血；"
    "【无懈可击】仅抵消锦囊或反无懈恢复锦囊；景元【神君敕令】不可闪避、无视防具且限距≤2；弃牌阶段选中某选项表示【扔掉】该牌。\n\n"
    "【二、统一 5 段精炼思考脚手架】\n"
    "请在 `think` 中按以下 5 个标题输出自然第一人称中文：\n"
    "1. 局势判断：\n2. 选项筛查：\n3. 连招与代价：\n4. 核心深算：\n5. 落子确认：选择：[k] 完整动作名。\n"
)

V13_PART_HEADERS = [("1.", "局势判断"), ("2.", "选项筛查"), ("3.", "连招与代价"), ("4.", "核心深算"), ("5.", "落子确认")]
V13_LEAK_RE = re.compile(
    r"(JSON|json|题目|系统可能|规则书|参考动作|参考答案|标准答案|复盘校准|蒙特卡洛|V_MC|mc_override|提示词|引擎|模板|模型|教师|胜率校准|一线优解池)"
)
V13_EN_LEAK_RE = re.compile(r"[A-Za-z]{3,}(?:\s+[A-Za-z]{2,}){2,}")
V13_DRAFT_LOOP_RE = re.compile(r"(等等[，,。！]|不对[，,。！]|重新评估|方案\s*[ABC甲乙丙])")


def est_peak_cny(ptok: int, hit_tok: int, ctok: int) -> float:
    miss_t = max(0, ptok - hit_tok)
    return miss_t * 2.0e-6 + hit_tok * 0.2e-6 + ctok * 8.0e-6


async def fetch_balance(session: "aiohttp.ClientSession", key: str) -> float:
    import aiohttp as _aiohttp
    async with session.get(
        "https://api.deepseek.com/user/balance",
        headers={"Authorization": f"Bearer {key}"},
        timeout=_aiohttp.ClientTimeout(total=15),
    ) as resp:
        return float((await resp.json())["balance_infos"][0]["total_balance"])


def expand_bracket_indices(text: str) -> set[int]:
    found: set[int] = set()
    for m in re.finditer(r"\[(\d+)\]", text):
        found.add(int(m.group(1)))
    for m in re.finditer(r"\[(\d+(?:[、,/]\d+)+)\]", text):
        for tok in re.split(r"[、,/]", m.group(1)):
            if tok.isdigit():
                found.add(int(tok))
    return found


def check_single_sentence_halluc(think: str) -> str | None:
    clauses = re.split(r"[。！？\n；;]+", think)
    for cl in clauses:
        s = cl.strip()
        if not s:
            continue
        if re.search(r"(?:余杀|剩余出杀)\s*99", s):
            return "余杀99"
        if "青龙" in s and re.search(r"(?<!无)(?<!没有)(?<!不具)(?<!不含)追杀", s):
            return "青龙刀追杀幻想"
        if re.search(r"(?<!无)(?<!没有)(?:三目标|3目标|指定三名|指定3名|杀三人|杀3人)", s):
            return "方天三目标幻想"
        if "神君" in s and "无视距离" in s:
            for sub in re.split(r"[，,]+", s):
                if "神君" in sub and re.search(r"神君[^，,]{0,14}(?<!不)(?<!并非)(?<!绝非)无视距离", sub):
                    return "神君无视距离幻想"
        if "赤兔" in s and re.search(r"(?:攻击范围|射程).{0,4}(?:变|为|至|到)3", s):
            return "赤兔范围3幻想"
        if "连弩" in s and re.search(r"连弩[^，,]{0,6}(?<!不)(?<!无)(?<!绝不)(?<!并未)(?:扩距|增加攻击范围|扩大射程|扩大攻击范围)", s):
            return "连弩扩距幻想"
        if "无懈" in s:
            for sub in re.split(r"[，,]+", s):
                if "无懈" not in sub:
                    continue
                if re.search(r"(?:不能|无法|不可|绝不|并非|不).{0,6}(?:挡|防|抵消|应对|无懈)|(?:挡|防|抵消|应对)(?:不了|不住)", sub):
                    continue
                if "闪" in sub and "锦囊" in sub and "神君" not in sub:
                    continue
                if re.search(r"无懈.{0,18}(?:挡|防|抵消|应对).{0,18}(?:神君|(?<!斩)(?<!击)(?<!误)(?<!必)(?<!自)(?<!反)(?<!物理)杀)", sub):
                    return "无懈挡杀幻想"
        if "桃" in s and not re.search(r"(?:不能|无法|不可).{0,4}(?:挡|解)", s):
            if re.search(r"桃.{0,6}(?:挡杀|解杀|挡决斗|抵消杀)", s):
                return "桃挡杀幻想"
        if "闪" in s and not re.search(r"(?:不能|无法|不可).{0,4}(?:挡|防|抵消)", s):
            if re.search(r"闪.{0,6}(?:挡决斗|防决斗|抵消决斗|挡南蛮|防南蛮)", s):
                return "闪挡决斗南蛮幻想"
    return None


def route_thinking_mode_v14b(game: "SGSGame", dec: "PendingDecision") -> tuple[str, str]:
    n_act = len(dec.legal_actions)
    me = game.players[dec.seat]
    kind = dec.kind
    labels = [a.label for a in dec.legal_actions]
    if kind == "play_phase":
        if n_act >= 6:
            return "deep", "complex_play_N>=6"
        if me.weapon is not None and any(
            lb.startswith("装备 ") and any(w in lb for w in ("诸葛连弩", "青釭剑", "青龙偃月刀", "方天画戟"))
            for lb in labels
        ):
            return "deep", "weapon_overwrite"
        if n_act >= 5 and any(("拆装备:" in lb or "顺装备:" in lb) for lb in labels):
            return "deep", "multizone_strip"
        if me.hero.hero_id == "firefly" and n_act >= 4 and any(a.skill_id == "firefly" for a in dec.legal_actions):
            return "deep", "firefly_tradeoff"
        if me.hp < me.max_hp and len(me.hand) > me.hp and any(("【桃】" in lb or "【冰晶照拂】" in lb) for lb in labels):
            return "deep", "injured_overlimit_heal"
        if game.num_players == 2 and n_act >= 3:
            opp = game.players[1 - dec.seat]
            has_tactical = any(any(k in lb for k in ("【酒】", "【决斗】", "【神君敕令】", "【南蛮入侵】", "【万箭齐发】")) for lb in labels)
            if has_tactical or opp.armor is not None:
                return "deep", "1v1_key_play"
        if game.num_players == 5 and len(game.alive_seats()) <= 3 and n_act >= 4:
            return "deep", "5p_endgame"
        return "fast", "routine_play"
    if kind in ("discard_phase", "respond_kafka") and n_act >= 4:
        return "deep", f"{kind}_N>=4"
    if kind == "respond_slash" and n_act >= 2:
        if any("决斗" in lb for lb in labels) or me.hp <= 2:
            return "deep", "duel_or_lowhp_slash"
    if kind == "respond_dying" and game.num_players == 5 and len(game.alive_seats()) <= 3:
        return "deep", "5p_endgame_dying"
    return "fast", f"routine_{kind}"


def validate_v14b_hybrid(
    game: "SGSGame",
    dec: "PendingDecision",
    obj: dict[str, Any] | None,
) -> tuple[bool, list[str], dict[str, Any] | None, bool]:
    if not isinstance(obj, dict):
        return False, ["invalid_json"], None, False
    think = str(obj.get("think", "")).strip()
    act_raw = obj.get("action")
    menu = [a.label for a in dec.legal_actions]
    n_act = len(menu)
    errs: list[str] = []
    native_action_ok = False
    act_int: int | None = None

    if isinstance(act_raw, int) and not isinstance(act_raw, bool) and 0 <= act_raw < n_act:
        act_int = act_raw
        native_action_ok = True
    elif isinstance(act_raw, str):
        m_num = re.match(r"^\s*\[?(\d+)\]?\s*$", act_raw)
        if m_num:
            cand = int(m_num.group(1))
            if 0 <= cand < n_act:
                act_int = cand
                native_action_ok = act_raw.strip().isdigit()
    if act_int is None:
        m_sal = re.search(r"5\.\s*落子确认[：:][^\n]*?选择[：:]\s*\[(\d+)\]", think)
        if m_sal:
            cand = int(m_sal.group(1))
            if 0 <= cand < n_act:
                act_int = cand
                errs.append(f"salvaged_action_from_part5(raw={act_raw!r})")
    if act_int is None:
        return False, [f"bad_action(raw={act_raw!r})"], None, False

    mh = check_single_sentence_halluc(think)
    if mh is not None:
        errs.append(f"rule_halluc({mh})")
    return len(errs) == 0, errs, {"think": think, "action": act_int}, native_action_ok
