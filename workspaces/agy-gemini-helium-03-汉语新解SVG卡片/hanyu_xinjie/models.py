"""Core data models and design constants for 汉语新解 SVG cards."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

ThemeName = Literal["mondrian", "chalkboard"]

# Exact greeting and title constants from docs/plan.md
CARD_TITLE = "汉语新解"
START_GREETING = "说吧, 他们又用哪个词来忽悠你了?"
FEW_SHOT_WORD = "委婉"
FEW_SHOT_EXPLANATION = "刺向他人时, 决定在剑刃上撒上止痛药。"

# Default canvas spec from docs/plan.md: (设置画布 '(宽度 400 高度 600 边距 20))
DEFAULT_WIDTH = 400
DEFAULT_HEIGHT = 600
DEFAULT_PADDING = 20
DEFAULT_MIN_FONT_SIZE = 16

# Font stacks honoring 毛笔楷体 (title) and 汇文明朝体 (body) with graceful CJK fallbacks
TITLE_FONT_FAMILY = (
    "'LXGW WenKai', 'Ma Shan Zheng', 'KaiTi', 'STKaiti', '楷体', '毛笔楷体', serif"
)
BODY_FONT_FAMILY = (
    "'Huiwen-mincho', 'HuiwenMincho', '汇文明朝体', 'Source Han Serif SC', 'Noto Serif SC', "
    "'Songti SC', 'STSong', 'SimSun', serif"
)
LATIN_FONT_FAMILY = (
    "'Huiwen-mincho', 'Georgia', 'Times New Roman', 'Noto Serif', serif"
)


@dataclass(frozen=True)
class Rect:
    """Axis-aligned rectangle in SVG canvas coordinates."""

    x: float
    y: float
    width: float
    height: float

    def __post_init__(self) -> None:
        if self.width < 0 or self.height < 0:
            raise ValueError(
                f"Rect dimensions must be non-negative, got ({self.width}, {self.height})"
            )

    @property
    def right(self) -> float:
        return self.x + self.width

    @property
    def bottom(self) -> float:
        return self.y + self.height

    @property
    def cx(self) -> float:
        return self.x + self.width / 2.0

    @property
    def cy(self) -> float:
        return self.y + self.height / 2.0


@dataclass(frozen=True)
class MondrianPalette:
    """Color palette implementing 蒙德里安风格设计感 + 粉笔灰 typography."""

    name: ThemeName
    background: str
    paper_inner: str
    grid_line: str
    accent_red: str
    accent_blue: str
    accent_yellow: str
    accent_neutral: str
    text_primary: str
    text_secondary: str
    text_muted: str
    divider: str
    line_art_stroke: str
    line_art_accent: str
    accent_opacity: float


PALETTES: dict[ThemeName, MondrianPalette] = {
    # Classic gallery paper with restrained low-saturation Mondrian blocks and slate chalk-gray ink
    "mondrian": MondrianPalette(
        name="mondrian",
        background="#F3EFE6",
        paper_inner="#F7F4EE",
        grid_line="#35383E",
        accent_red="#C24632",
        accent_blue="#2E5D88",
        accent_yellow="#D8A642",
        accent_neutral="#E6E0D3",
        text_primary="#43464B",     # 粉笔灰 (deep chalk-graphite, ~8.3:1 contrast on #F7F4EE)
        text_secondary="#5B5E64",   # softer chalk-gray (~5.8:1 contrast)
        text_muted="#696C72",       # caption chalk-gray (~4.8:1 contrast)
        divider="#4E5258",
        line_art_stroke="#3C3F45",
        line_art_accent="#C24632",
        accent_opacity=0.88,
    ),
    # Dark slate chalkboard with light chalk-gray ink and muted Mondrian strips
    "chalkboard": MondrianPalette(
        name="chalkboard",
        background="#1D2024",
        paper_inner="#22262B",
        grid_line="#4B5158",
        accent_red="#B84B39",
        accent_blue="#3A6B94",
        accent_yellow="#C89B3C",
        accent_neutral="#2C3138",
        text_primary="#D8D6CF",     # 粉笔灰 (chalk light gray, ~10.4:1 contrast on #22262B)
        text_secondary="#B8B5AD",   # muted chalk (~7.5:1 contrast)
        text_muted="#A3A098",       # subtle chalk (~5.8:1 contrast)
        divider="#757A80",
        line_art_stroke="#D8D6CF",
        line_art_accent="#D8A642",
        accent_opacity=0.82,
    ),
}


def get_palette(theme: str = "mondrian") -> MondrianPalette:
    """Return the requested palette, raising ValueError for unknown themes."""
    if theme not in PALETTES:
        valid = ", ".join(sorted(PALETTES))
        raise ValueError(f"Unknown theme {theme!r}. Expected one of: {valid}")
    return PALETTES[theme]


@dataclass(frozen=True)
class CardConfig:
    """Canvas and typography configuration matching docs/plan.md."""

    width: int = DEFAULT_WIDTH
    height: int = DEFAULT_HEIGHT
    padding: int = DEFAULT_PADDING
    min_font_size: int = DEFAULT_MIN_FONT_SIZE
    title: str = CARD_TITLE
    theme: ThemeName = "mondrian"
    title_font_family: str = TITLE_FONT_FAMILY
    body_font_family: str = BODY_FONT_FAMILY
    latin_font_family: str = LATIN_FONT_FAMILY
    seed: int | None = None

    def __post_init__(self) -> None:
        if self.width < 200 or self.height < 300:
            raise ValueError(
                f"Canvas too small ({self.width}x{self.height}); minimum is 200x300"
            )
        if self.padding < 0 or self.padding * 2 >= min(self.width, self.height):
            raise ValueError(f"Invalid padding {self.padding} for {self.width}x{self.height}")
        if self.min_font_size < DEFAULT_MIN_FONT_SIZE:
            raise ValueError(
                f"min_font_size must be >= {DEFAULT_MIN_FONT_SIZE} per docs/plan.md, "
                f"got {self.min_font_size}"
            )
        if self.theme not in PALETTES:
            valid = ", ".join(sorted(PALETTES))
            raise ValueError(f"Unknown theme {self.theme!r}. Expected one of: {valid}")

    @property
    def content_rect(self) -> Rect:
        return Rect(
            x=float(self.padding),
            y=float(self.padding),
            width=float(self.width - self.padding * 2),
            height=float(self.height - self.padding * 2),
        )

    @property
    def palette(self) -> MondrianPalette:
        return PALETTES[self.theme]


@dataclass(frozen=True)
class CardData:
    """Structured result of (汉语新解 用户输入) ready for (SVG-Card 解释)."""

    word: str
    english: str
    japanese: str
    explanation: str
    critical_core: str
    summary: str
    motif: str = "auto"
    source: str = "builtin"
    style_notes: tuple[str, ...] = field(default_factory=tuple)

    def __post_init__(self) -> None:
        for field_name in ("word", "english", "japanese", "explanation", "critical_core", "summary"):
            value = getattr(self, field_name)
            if not isinstance(value, str) or not value.strip():
                raise ValueError(f"CardData.{field_name} must be a non-empty string")
        object.__setattr__(self, "word", self.word.strip())
        object.__setattr__(self, "english", self.english.strip())
        object.__setattr__(self, "japanese", self.japanese.strip())
        object.__setattr__(self, "explanation", self.explanation.strip())
        object.__setattr__(self, "critical_core", self.critical_core.strip())
        object.__setattr__(self, "summary", self.summary.strip())
        object.__setattr__(self, "motif", (self.motif or "auto").strip().lower())

    def to_dict(self) -> dict[str, object]:
        return {
            "word": self.word,
            "english": self.english,
            "japanese": self.japanese,
            "explanation": self.explanation,
            "critical_core": self.critical_core,
            "summary": self.summary,
            "motif": self.motif,
            "source": self.source,
            "style_notes": list(self.style_notes),
        }
