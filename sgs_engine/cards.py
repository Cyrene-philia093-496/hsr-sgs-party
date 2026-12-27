"""Core card definitions and 71-card balanced 5-player deck for HSR x SGS Arena."""
from __future__ import annotations

from dataclasses import dataclass
import random

RED_SUITS = ("♥", "♦")
BLACK_SUITS = ("♠", "♣")


@dataclass(frozen=True)
class Card:
    cid: int
    name: str
    suit: str
    rank: str
    kind: str  # "basic" | "scroll" | "weapon" | "armor" | "horse_atk" | "horse_def"
    attack_range: int = 1

    @property
    def is_red(self) -> bool:
        return self.suit in RED_SUITS

    @property
    def is_black(self) -> bool:
        return self.suit in BLACK_SUITS

    @property
    def color_zh(self) -> str:
        return "红" if self.is_red else "黑"

    def short(self) -> str:
        return f"{self.suit}{self.rank}【{self.name}】"

    def equip_tag(self) -> str:
        tag = CARD_OBS_TAGS.get(self.name, "")
        return f"{self.name}({tag})" if tag else self.name

    def obs_short(self) -> str:
        tag = CARD_OBS_TAGS.get(self.name, "")
        return f"{self.suit}{self.rank}【{self.name}】({tag})" if tag else self.short()


CARD_OBS_TAGS: dict[str, str] = {
    "诸葛连弩": "距1/无限杀",
    "青釭剑": "距2/破防",
    "青龙偃月刀": "距3",
    "方天画戟": "距4",
    "仁王盾": "免黑杀",
    "八卦阵": "判红闪",
    "无懈可击": "抵锦囊",
}


def build_standard_deck(rng: random.Random | None = None) -> list[Card]:
    """Build a crisp, balanced 71-card deck tailored for 5-player identity games."""
    specs: list[tuple[str, str, str, str, int]] = []

    # 杀 x 22 (14 black, 8 red)
    black_slash_ranks = ["7", "8", "8", "9", "9", "10", "10", "J", "4", "5", "6", "7", "8", "9"]
    for i, r in enumerate(black_slash_ranks):
        specs.append(("杀", "♠" if i < 7 else "♣", r, "basic", 1))
    red_slash_ranks = ["10", "10", "J", "6", "7", "8", "9", "K"]
    for i, r in enumerate(red_slash_ranks):
        specs.append(("杀", "♥" if i < 3 else "♦", r, "basic", 1))

    # 闪 x 12 (all red)
    dodge_ranks = ["2", "2", "K", "2", "3", "4", "5", "6", "7", "8", "9", "J"]
    for i, r in enumerate(dodge_ranks):
        specs.append(("闪", "♥" if i < 3 else "♦", r, "basic", 1))

    # 桃 x 7 (all red)
    for i, r in enumerate(["3", "4", "6", "7", "8", "9", "Q"]):
        specs.append(("桃", "♥" if i < 6 else "♦", r, "basic", 1))

    # 酒 x 3 (all black)
    for suit, r in (("♠", "3"), ("♠", "9"), ("♣", "3")):
        specs.append(("酒", suit, r, "basic", 1))

    # 锦囊 Scrolls x 19
    for r in ("7", "8", "9"):
        specs.append(("无中生有", "♥", r, "scroll", 1))
    for suit, r in (("♠", "3"), ("♠", "4"), ("♣", "3")):
        specs.append(("过河拆桥", suit, r, "scroll", 1))
    for suit, r in (("♠", "3"), ("♦", "4")):
        specs.append(("顺手牵羊", suit, r, "scroll", 1))
    for suit, r in (("♠", "A"), ("♣", "A")):
        specs.append(("决斗", suit, r, "scroll", 1))
    for suit, r in (("♠", "7"), ("♣", "7")):
        specs.append(("南蛮入侵", suit, r, "scroll", 1))
    specs.append(("万箭齐发", "♥", "A", "scroll", 1))
    specs.append(("桃园结义", "♥", "A", "scroll", 1))
    for suit, r in (("♠", "J"), ("♣", "Q"), ("♦", "Q")):
        specs.append(("无懈可击", suit, r, "scroll", 1))

    # 装备 Equipment x 8
    specs.append(("诸葛连弩", "♣", "A", "weapon", 1))
    specs.append(("青釭剑", "♠", "6", "weapon", 2))
    specs.append(("青龙偃月刀", "♠", "5", "weapon", 3))
    specs.append(("方天画戟", "♦", "Q", "weapon", 4))
    specs.append(("八卦阵", "♠", "2", "armor", 1))
    specs.append(("仁王盾", "♣", "2", "armor", 1))
    specs.append(("赤兔(-1马)", "♥", "5", "horse_atk", 1))
    specs.append(("的卢(+1马)", "♣", "5", "horse_def", 1))

    deck = [Card(cid=i + 1, name=n, suit=s, rank=r, kind=k, attack_range=ar) for i, (n, s, r, k, ar) in enumerate(specs)]
    if rng is not None:
        rng.shuffle(deck)
    return deck
