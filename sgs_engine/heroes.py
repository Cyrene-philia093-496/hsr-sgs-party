"""Modular Honkai: Star Rail x SGS Hero Registry (easily swappable on Dec 28 official drop)."""
from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class HeroSpec:
    hero_id: str
    name: str
    max_hp: int
    skill_name: str
    skill_desc: str
    faction: str
    skill_short: str = ""  # Compact 10-16 char tag shown on OTHER seats (generalizes to Dec 28 new heroes!)
    persona_hint: str = ""  # Used only in Step 4+; kept out of Step 1-2 pure tactics


HSR_HEROES: dict[str, HeroSpec] = {
    "jingyuan": HeroSpec(
        hero_id="jingyuan",
        name="景元",
        max_hp=4,
        skill_name="神君敕令",
        skill_desc="出牌阶段限一次，可弃1张手牌，对距离≤2的一名其他角色造成1点雷电伤害。",
        faction="仙舟罗浮",
        skill_short="弃1牌对距≤2打1雷伤",
    ),
    "aventurine": HeroSpec(
        hero_id="aventurine",
        name="砂金",
        max_hp=3,
        skill_name="筹码豪赌",
        skill_desc="被动：每受到1次伤害摸1张牌。主动：出牌阶段限一次，判定1张牌，若为红色则摸2张牌。",
        faction="星际和平公司",
        skill_short="受伤摸1;出牌判红摸2",
    ),
    "silverwolf": HeroSpec(
        hero_id="silverwolf",
        name="银狼",
        max_hp=3,
        skill_name="植入弱点",
        skill_desc="出牌阶段限一次，令一名有手牌的其他角色随机弃置1张手牌；若弃置的是【闪】或【桃】，你摸1张牌。",
        faction="星核猎手",
        skill_short="令他人弃1;弃闪桃自摸1",
    ),
    "sparkle": HeroSpec(
        hero_id="sparkle",
        name="花火",
        max_hp=3,
        skill_name="假面剧场",
        skill_desc="出牌阶段限一次，弃1张手牌令一名其他角色摸2张牌；若该角色当前满血，你额外摸1张牌。",
        faction="假面愚者",
        skill_short="弃1令他摸2;满血自摸1",
    ),
    "kafka": HeroSpec(
        hero_id="kafka",
        name="卡芙卡",
        max_hp=3,
        skill_name="言灵支配",
        skill_desc="出牌阶段限一次，弃1张黑色手牌指定一名其他角色，其须选择交给你1张手牌，否则受到1点伤害。",
        faction="星核猎手",
        skill_short="弃黑令他交1牌或受1伤",
    ),
    "march7th": HeroSpec(
        hero_id="march7th",
        name="三月七",
        max_hp=4,
        skill_name="冰晶照拂",
        skill_desc="出牌阶段限一次，弃1张红色手牌，令一名已受伤的角色（含自己）回复1点体力。",
        faction="星穹列车",
        skill_short="弃红令1受伤者回1血",
    ),
    "firefly": HeroSpec(
        hero_id="firefly",
        name="流萤",
        max_hp=5,
        skill_name="焦土强袭",
        skill_desc="出牌阶段限一次（体力≥2可用），失去1点体力，本回合下张【杀】伤害+1且无视距离与防具。",
        faction="星核猎手",
        skill_short="自损1血下杀+1伤无视距防",
    ),
    "trailblazer": HeroSpec(
        hero_id="trailblazer",
        name="穹",
        max_hp=4,
        skill_name="银河球棒",
        skill_desc="被动：出牌阶段【杀】的使用次数上限+1，且手牌上限+1。",
        faction="星穹列车",
        skill_short="被动:出杀上限+1,手牌上限+1",
    ),
}

DEFAULT_HERO_ORDER = list(HSR_HEROES.keys())
