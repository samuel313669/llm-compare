"""汉语新解核心包。"""

from .persona import START_PROMPT, SYSTEM_PROMPT, start
from .dictionary import Entry, explain, list_words
from .svg_card import render_svg_card

__all__ = [
    "START_PROMPT",
    "SYSTEM_PROMPT",
    "start",
    "Entry",
    "explain",
    "list_words",
    "render_svg_card",
]
