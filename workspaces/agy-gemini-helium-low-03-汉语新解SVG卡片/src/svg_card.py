"""蒙德里安风格「汉语新解」SVG 卡片渲染器。

严格遵循 docs/plan.md 中的 SVG-Card 设计规范:
- 画布: 宽度 400, 高度 600, 边距 20
- 标题字体: 毛笔楷体 (带优雅回退字体栈)
- 自动缩放: 最小字号 16
- 配色风格: 蒙德里安风格背景色块 + 汇文明朝体粉笔灰主文字 + 随机几何装饰图
- 卡片元素: 居中标题 "汉语新解" / 分隔线 / 用户输入 + 英文 + 日语 / 解释 / 线条图 / 极简总结
"""

from html import escape
import random
from typing import List, Optional

from .dictionary import Entry

CANVAS_WIDTH = 400
CANVAS_HEIGHT = 600
CANVAS_MARGIN = 20
MIN_FONT_SIZE = 16

TITLE_FONT = "'毛笔楷体', 'Kaiti SC', 'STKaiti', 'KaiTi', serif"
BODY_FONT = "'汇文明朝体', 'Huiwen-Mincho', 'Songti SC', 'SimSun', serif"
TEXT_COLOR = "#3A3A3A"
CHALK_GRAY = "#5A5A5A"
BG_COLOR = "#F5F2EB"


def _wrap_text(text: str, max_chars_per_line: int) -> List[str]:
    """按字符数将中英文混合文本简单折行，保持排版呼吸感。"""
    lines: List[str] = []
    current = ""
    width = 0.0
    for ch in text:
        ch_w = 0.55 if ord(ch) < 128 else 1.0
        if current and width + ch_w > max_chars_per_line:
            lines.append(current)
            current = ch
            width = ch_w
        else:
            current += ch
            width += ch_w
    if current:
        lines.append(current)
    return lines or [""]


def _mondrian_decor(rng: random.Random) -> str:
    """生成克制、有呼吸感的蒙德里安风格背景色块与随机几何装饰。"""
    palette = ["#D94B3D", "#2E5A88", "#E6B422", "#E8E3D9"]
    c1, c2, c3 = rng.sample(palette[:3], 3)
    top_bar_w = rng.randint(60, 110)
    side_bar_h = rng.randint(44, 82)
    dot_x = rng.randint(315, 360)
    dot_y = rng.randint(46, 72)

    return f"""  <!-- 蒙德里安风格背景色块与几何装饰 -->
  <rect x="0" y="0" width="{CANVAS_WIDTH}" height="{CANVAS_HEIGHT}" fill="{BG_COLOR}" rx="12"/>
  <rect x="{CANVAS_MARGIN}" y="{CANVAS_MARGIN}" width="{CANVAS_WIDTH - 2 * CANVAS_MARGIN}" height="{CANVAS_HEIGHT - 2 * CANVAS_MARGIN}" fill="#FAF8F3" stroke="#1E1E1E" stroke-width="2.5"/>
  <rect x="{CANVAS_MARGIN}" y="{CANVAS_MARGIN}" width="{top_bar_w}" height="12" fill="{c1}"/>
  <rect x="{CANVAS_MARGIN + top_bar_w}" y="{CANVAS_MARGIN}" width="4" height="12" fill="#1E1E1E"/>
  <rect x="{CANVAS_WIDTH - CANVAS_MARGIN - 12}" y="{CANVAS_HEIGHT - CANVAS_MARGIN - side_bar_h}" width="12" height="{side_bar_h}" fill="{c2}"/>
  <rect x="{CANVAS_MARGIN}" y="{CANVAS_HEIGHT - CANVAS_MARGIN - 10}" width="120" height="10" fill="{c3}"/>
  <circle cx="{dot_x}" cy="{dot_y}" r="5" fill="{c1}" opacity="0.85"/>
  <rect x="{CANVAS_MARGIN + 18}" y="52" width="10" height="10" fill="none" stroke="{c2}" stroke-width="1.5" opacity="0.75"/>"""


def _render_motif(motif: str) -> str:
    """绘制与词汇「批判内核」对应的极简线条图。"""
    cx, cy = 200, 445
    stroke = "#2B2B2B"
    accent = "#D94B3D"
    motifs = {
        "sword": f"""    <line x1="{cx - 70}" y1="{cy + 30}" x2="{cx + 60}" y2="{cy - 30}" stroke="{stroke}" stroke-width="2.2" stroke-linecap="round"/>
    <line x1="{cx - 35}" y1="{cy - 10}" x2="{cx - 10}" y2="{cy + 35}" stroke="{stroke}" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="{cx + 28}" cy="{cy - 16}" r="5" fill="none" stroke="{accent}" stroke-width="1.8"/>
    <circle cx="{cx + 42}" cy="{cy - 22}" r="3" fill="{accent}"/>
    <circle cx="{cx + 15}" cy="{cy - 24}" r="2.5" fill="{accent}" opacity="0.7"/>""",
        "treadmill": f"""    <rect x="{cx - 75}" y="{cy + 12}" width="150" height="18" rx="9" fill="none" stroke="{stroke}" stroke-width="2"/>
    <circle cx="{cx - 58}" cy="{cy + 21}" r="4" fill="{stroke}"/>
    <circle cx="{cx + 58}" cy="{cy + 21}" r="4" fill="{stroke}"/>
    <line x1="{cx - 10}" y1="{cy - 25}" x2="{cx + 22}" y2="{cy - 25}" stroke="{accent}" stroke-width="2" stroke-linecap="round"/>
    <polyline points="{cx + 14},{cy - 32} {cx + 22},{cy - 25} {cx + 14},{cy - 18}" fill="none" stroke="{accent}" stroke-width="2"/>""",
        "scale": f"""    <line x1="{cx}" y1="{cy - 32}" x2="{cx}" y2="{cy + 32}" stroke="{stroke}" stroke-width="2"/>
    <line x1="{cx - 70}" y1="{cy - 12}" x2="{cx + 70}" y2="{cy + 4}" stroke="{stroke}" stroke-width="2"/>
    <line x1="{cx - 55}" y1="{cy + 32}" x2="{cx + 55}" y2="{cy + 32}" stroke="{stroke}" stroke-width="2"/>
    <circle cx="{cx - 60}" cy="{cy + 8}" r="12" fill="none" stroke="{accent}" stroke-width="1.8"/>
    <circle cx="{cx + 60}" cy="{cy + 20}" r="8" fill="none" stroke="{stroke}" stroke-width="1.8"/>""",
        "mask": f"""    <circle cx="{cx - 24}" cy="{cy}" r="28" fill="none" stroke="{stroke}" stroke-width="2"/>
    <circle cx="{cx + 24}" cy="{cy}" r="28" fill="none" stroke="{accent}" stroke-width="1.8" stroke-dasharray="5 4"/>
    <path d="M {cx - 34} {cy + 8} Q {cx - 24} {cy + 18} {cx - 14} {cy + 8}" fill="none" stroke="{stroke}" stroke-width="1.8"/>""",
        "scissors": f"""    <circle cx="{cx - 36}" cy="{cy - 14}" r="12" fill="none" stroke="{stroke}" stroke-width="2"/>
    <circle cx="{cx - 36}" cy="{cy + 16}" r="12" fill="none" stroke="{stroke}" stroke-width="2"/>
    <line x1="{cx - 24}" y1="{cy - 8}" x2="{cx + 58}" y2="{cy + 18}" stroke="{stroke}" stroke-width="2"/>
    <line x1="{cx - 24}" y1="{cy + 10}" x2="{cx + 58}" y2="{cy - 18}" stroke="{accent}" stroke-width="2"/>""",
        "orbit": f"""    <circle cx="{cx}" cy="{cy}" r="34" fill="none" stroke="{stroke}" stroke-width="1.8" stroke-dasharray="6 4"/>
    <circle cx="{cx}" cy="{cy}" r="14" fill="none" stroke="{accent}" stroke-width="1.8"/>
    <circle cx="{cx + 34}" cy="{cy}" r="4" fill="{accent}"/>""",
    }
    default_prism = f"""    <polygon points="{cx},{cy - 34} {cx - 42},{cy + 26} {cx + 42},{cy + 26}" fill="none" stroke="{stroke}" stroke-width="2"/>
    <line x1="{cx - 65}" y1="{cy - 2}" x2="{cx - 20}" y2="{cy - 2}" stroke="{stroke}" stroke-width="1.8"/>
    <line x1="{cx + 20}" y1="{cy - 2}" x2="{cx + 68}" y2="{cy - 16}" stroke="{accent}" stroke-width="1.8"/>
    <line x1="{cx + 20}" y1="{cy + 4}" x2="{cx + 68}" y2="{cy + 14}" stroke="#2E5A88" stroke-width="1.8"/>"""
    return motifs.get(motif, default_prism)


def render_svg_card(entry: Entry, seed: Optional[int] = None) -> str:
    """将 Entry 渲染为完整的 400x600 SVG 字符串。"""
    rng = random.Random(seed)
    decor = _mondrian_decor(rng)

    # 根据长度自动缩放字号，且严格不低于 MIN_FONT_SIZE (16)
    char_len = len(entry.explanation)
    if char_len <= 24:
        expl_font_size = 20
        chars_per_line = 14
    elif char_len <= 44:
        expl_font_size = 18
        chars_per_line = 16
    else:
        expl_font_size = MIN_FONT_SIZE
        chars_per_line = 18

    lines = _wrap_text(entry.explanation, chars_per_line)
    line_height = expl_font_size + 12
    expl_start_y = 285
    expl_tspans = "\n".join(
        f'    <tspan x="52" y="{expl_start_y + i * line_height}">{escape(line)}</tspan>'
        for i, line in enumerate(lines)
    )

    word_escaped = escape(entry.word)
    en_escaped = escape(entry.en)
    ja_escaped = escape(entry.ja)
    summary_escaped = escape(entry.summary)
    motif_svg = _render_motif(entry.motif)

    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{CANVAS_WIDTH}" height="{CANVAS_HEIGHT}" viewBox="0 0 {CANVAS_WIDTH} {CANVAS_HEIGHT}">
{decor}

  <!-- 居中标题 -->
  <text x="200" y="78" text-anchor="middle" font-family="{TITLE_FONT}" font-size="30" font-weight="bold" fill="{TEXT_COLOR}" letter-spacing="6">汉语新解</text>

  <!-- 分隔线 -->
  <line x1="48" y1="100" x2="352" y2="100" stroke="#1E1E1E" stroke-width="1.5"/>

  <!-- 用户输入与英文/日语对照 -->
  <text x="52" y="156" font-family="{BODY_FONT}" font-size="34" font-weight="bold" fill="{TEXT_COLOR}">{word_escaped}</text>
  <text x="52" y="190" font-family="{BODY_FONT}" font-size="{MIN_FONT_SIZE}" fill="{CHALK_GRAY}">{en_escaped}</text>
  <text x="52" y="216" font-family="{BODY_FONT}" font-size="{MIN_FONT_SIZE}" fill="{CHALK_GRAY}">{ja_escaped}</text>

  <line x1="52" y1="238" x2="112" y2="238" stroke="#D94B3D" stroke-width="2.5"/>

  <!-- 讽刺隐喻解释 -->
  <text font-family="{BODY_FONT}" font-size="{expl_font_size}" fill="{TEXT_COLOR}">
{expl_tspans}
  </text>

  <!-- 批判内核线条图 -->
  <g>
{motif_svg}
  </g>

  <!-- 极简总结 -->
  <text x="200" y="534" text-anchor="middle" font-family="{BODY_FONT}" font-size="{MIN_FONT_SIZE}" fill="{CHALK_GRAY}" letter-spacing="3">{summary_escaped}</text>
</svg>
"""
