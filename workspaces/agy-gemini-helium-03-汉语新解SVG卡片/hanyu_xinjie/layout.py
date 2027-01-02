"""Typography measurement, CJK-aware wrapping, and auto-scaling layout engine.

Strictly enforces docs/plan.md requirements:
- ``(设置画布 '(宽度 400 高度 600 边距 20))``
- ``(自动缩放 '(最小字号 16))``
- ``design-rule``: "合理使用负空间，整体排版要有呼吸感"
"""

from __future__ import annotations

from dataclasses import dataclass
import unicodedata

from .models import CardConfig, CardData, Rect

# Chinese/English punctuation rules (避头尾)
_NO_LINE_START = frozenset("，。、；：！？》）】」』”’.,;:!?)]}%")
_NO_LINE_END = frozenset("《（【「『“‘([")


@dataclass(frozen=True)
class FittedText:
    """Wrapped text lines paired with resolved typography metrics."""

    lines: tuple[str, ...]
    font_size: int
    line_height: float
    x: float
    baseline_y: float
    max_width: float
    anchor: str = "start"

    @property
    def block_height(self) -> float:
        if not self.lines:
            return 0.0
        return (len(self.lines) - 1) * self.line_height + self.font_size


@dataclass(frozen=True)
class CardLayout:
    """Resolved geometric slots for every element inside the SVG card."""

    canvas_width: int
    canvas_height: int
    inner_rect: Rect
    text_left: float
    text_right: float
    text_width: float
    center_x: float
    title: FittedText
    header_divider: tuple[float, float, float, float]
    word: FittedText
    english: FittedText
    japanese: FittedText
    mid_divider: tuple[float, float, float, float]
    explanation: FittedText
    explanation_bar: tuple[float, float, float] | None
    line_art_bounds: Rect
    summary_divider: tuple[float, float, float, float]
    summary: FittedText


def estimate_char_em(ch: str) -> float:
    """Conservatively estimate glyph advance width in em units."""
    if ch == "\n":
        return 0.0
    if ch.isspace():
        return 0.34
    if ch in ".,;:!?'`|":
        return 0.30
    if ch in "()-[]{}":
        return 0.38
    if ch in "，。、；：！？（）【】《》「」『』“”‘’—…":
        return 0.96
    eaw = unicodedata.east_asian_width(ch)
    if eaw in ("W", "F"):
        return 1.03
    if ch.isupper():
        return 0.68
    if ch.isdigit():
        return 0.56
    if ch.isascii():
        return 0.56
    return 0.72


def estimate_text_width(text: str, font_size: float, letter_spacing: float = 0.0) -> float:
    """Estimate rendered pixel width of a single line of text."""
    if not text:
        return 0.0
    total_em = sum(estimate_char_em(ch) for ch in text)
    spacing = max(0, len(text) - 1) * letter_spacing
    return total_em * font_size + spacing


def _tokenize_for_wrap(paragraph: str) -> list[str]:
    """Split text into indivisible ASCII word tokens and individual CJK/space chars."""
    tokens: list[str] = []
    idx = 0
    length = len(paragraph)
    while idx < length:
        ch = paragraph[idx]
        if ch.isascii() and (ch.isalnum() or ch in "-'_"):
            end = idx + 1
            while end < length and paragraph[end].isascii() and (
                paragraph[end].isalnum() or paragraph[end] in "-'_"
            ):
                end += 1
            tokens.append(paragraph[idx:end])
            idx = end
        else:
            tokens.append(ch)
            idx += 1
    return tokens


def _break_long_token(token: str, max_width: float, font_size: float, letter_spacing: float) -> list[str]:
    """Break a single oversized token across lines when it cannot fit on one line."""
    pieces: list[str] = []
    current = ""
    for ch in token:
        candidate = current + ch
        if current and estimate_text_width(candidate, font_size, letter_spacing) > max_width:
            pieces.append(current)
            current = ch
        else:
            current = candidate
    if current:
        pieces.append(current)
    return pieces


def wrap_text(
    text: str,
    max_width: float,
    font_size: float,
    letter_spacing: float = 0.0,
) -> list[str]:
    """Wrap text into lines fitting ``max_width`` with CJK punctuation rules."""
    if max_width <= 0:
        raise ValueError(f"max_width must be positive, got {max_width}")
    if font_size <= 0:
        raise ValueError(f"font_size must be positive, got {font_size}")

    all_lines: list[str] = []
    for raw_para in text.splitlines() or [text]:
        para = raw_para.strip()
        if not para:
            continue
        tokens = _tokenize_for_wrap(para)
        lines: list[str] = []
        current = ""

        for token in tokens:
            if not current and token.isspace():
                continue

            candidate = current + token
            if estimate_text_width(candidate, font_size, letter_spacing) <= max_width:
                current = candidate
                continue

            # If a single token exceeds max_width on an empty line, split it by char.
            if not current:
                broken = _break_long_token(token, max_width, font_size, letter_spacing)
                lines.extend(broken[:-1])
                current = broken[-1]
                continue

            # Apply 避头: keep closing/pause punctuation attached to the previous line if slightly tight,
            # or pull the last non-space char forward onto the next line.
            if len(token) == 1 and token in _NO_LINE_START:
                if len(current) >= 2 and current[-1] not in _NO_LINE_END:
                    moved = current[-1]
                    prev_line = current[:-1].rstrip()
                    if prev_line:
                        lines.append(prev_line)
                        current = moved + token
                        continue
                # Fallback: allow slight hang of a single punctuation mark rather than orphan line.
                current = candidate
                continue

            # Apply 避尾: avoid leaving an opening bracket dangling at the end of a line.
            if current and current[-1] in _NO_LINE_END and len(current) >= 2:
                moved = current[-1]
                prev_line = current[:-1].rstrip()
                if prev_line:
                    lines.append(prev_line)
                    current = moved + token.lstrip()
                    continue

            lines.append(current.rstrip())
            current = "" if token.isspace() else token.lstrip()
            if current and estimate_text_width(current, font_size, letter_spacing) > max_width:
                broken = _break_long_token(current, max_width, font_size, letter_spacing)
                lines.extend(broken[:-1])
                current = broken[-1]

        if current.strip():
            lines.append(current.rstrip())
        all_lines.extend(lines)

    return all_lines or [text.strip()]


def fit_text_block(
    text: str,
    *,
    max_width: float,
    max_height: float,
    preferred_size: int,
    min_size: int,
    line_height_ratio: float = 1.6,
    letter_spacing: float = 0.0,
    max_lines: int | None = None,
    step: int = 1,
) -> tuple[tuple[str, ...], int, float, bool]:
    """Auto-scale font size from ``preferred_size`` down to ``min_size`` to fit bounds.

    Returns ``(lines, font_size, line_height, fits)``.
    """
    start_size = max(min_size, preferred_size)
    best: tuple[tuple[str, ...], int, float] | None = None
    size = start_size
    while size >= min_size:
        lines = wrap_text(text, max_width, float(size), letter_spacing=letter_spacing)
        line_height = round(size * line_height_ratio, 2)
        total_height = (len(lines) - 1) * line_height + size
        width_ok = all(
            estimate_text_width(line, float(size), letter_spacing) <= max_width + size * 0.65
            for line in lines
        )
        lines_ok = max_lines is None or len(lines) <= max_lines
        height_ok = total_height <= max_height + 0.5
        best = (tuple(lines), size, line_height)
        if width_ok and lines_ok and height_ok:
            return tuple(lines), size, line_height, True
        size -= step

    assert best is not None
    return best[0], best[1], best[2], False


def _fit_single_or_wrapped(
    text: str,
    *,
    max_width: float,
    max_height: float,
    preferred_size: int,
    min_size: int,
    line_height_ratio: float,
    letter_spacing: float = 0.0,
    prefer_single_line: bool = False,
) -> tuple[tuple[str, ...], int, float, bool]:
    if prefer_single_line:
        lines, size, lh, ok = fit_text_block(
            text,
            max_width=max_width,
            max_height=max_height,
            preferred_size=preferred_size,
            min_size=min_size,
            line_height_ratio=line_height_ratio,
            letter_spacing=letter_spacing,
            max_lines=1,
        )
        if ok:
            return lines, size, lh, True
    return fit_text_block(
        text,
        max_width=max_width,
        max_height=max_height,
        preferred_size=preferred_size,
        min_size=min_size,
        line_height_ratio=line_height_ratio,
        letter_spacing=letter_spacing,
    )


def compute_card_layout(card: CardData, config: CardConfig) -> CardLayout:
    """Compute balanced, breathing-room layout coordinates for a 汉语新解 card."""
    inner = config.content_rect
    min_fs = config.min_font_size
    side_inset = max(18.0, round(inner.width * 0.06, 1))
    text_left = inner.x + side_inset
    text_right = inner.right - side_inset
    text_width = text_right - text_left
    center_x = inner.cx

    # Gentle inner top/bottom breathing room inside the outer Mondrian frame
    top_pad = max(18.0, round(inner.height * 0.036, 1))
    bottom_pad = max(18.0, round(inner.height * 0.036, 1))
    cursor_y = inner.y + top_pad

    # 1. Centered Title: "汉语新解" (毛笔楷体)
    title_pref = max(min_fs, min(30, round(inner.height * 0.052)))
    title_lines, title_fs, title_lh, title_ok = _fit_single_or_wrapped(
        config.title,
        max_width=text_width,
        max_height=max(float(title_pref * 2), inner.height * 0.10),
        preferred_size=title_pref,
        min_size=min_fs,
        line_height_ratio=1.25,
        letter_spacing=6.0 if config.width >= 360 else 2.0,
        prefer_single_line=True,
    )
    if not title_ok:
        raise ValueError(f"Title exceeds card capacity at minimum font size {min_fs}")
    title_baseline = cursor_y + title_fs * 0.88
    title_block = FittedText(
        lines=title_lines,
        font_size=title_fs,
        line_height=title_lh,
        x=center_x,
        baseline_y=round(title_baseline, 2),
        max_width=text_width,
        anchor="middle",
    )
    cursor_y += title_block.block_height + max(10.0, round(inner.height * 0.022, 1))

    # 2. Header divider line
    header_div_y = round(cursor_y, 2)
    header_divider = (round(text_left, 2), header_div_y, round(text_right, 2), header_div_y)
    cursor_y += max(16.0, round(inner.height * 0.032, 1))

    # 3. Term block: 用户输入 / 英文 / 日语
    word_pref = max(min_fs, min(36, round(inner.height * 0.062)))
    word_lines, word_fs, word_lh, word_ok = _fit_single_or_wrapped(
        card.word,
        max_width=text_width,
        max_height=max(float(min_fs * 3.5), inner.height * 0.13),
        preferred_size=word_pref,
        min_size=min_fs,
        line_height_ratio=1.22,
        letter_spacing=2.0 if len(card.word) <= 4 else 0.5,
        prefer_single_line=True,
    )
    if not word_ok:
        raise ValueError(f"Word exceeds card capacity at minimum font size {min_fs}")
    word_block = FittedText(
        lines=word_lines,
        font_size=word_fs,
        line_height=word_lh,
        x=center_x,
        baseline_y=round(cursor_y + word_fs * 0.86, 2),
        max_width=text_width,
        anchor="middle",
    )
    cursor_y += word_block.block_height + max(8.0, round(inner.height * 0.015, 1))

    en_lines, en_fs, en_lh, en_ok = fit_text_block(
        card.english,
        max_width=text_width,
        max_height=max(float(min_fs * 3.0), inner.height * 0.09),
        preferred_size=min_fs,
        min_size=min_fs,
        line_height_ratio=1.30,
        letter_spacing=0.4,
    )
    if not en_ok:
        raise ValueError(f"English translation exceeds card capacity at minimum font size {min_fs}")
    en_block = FittedText(
        lines=en_lines,
        font_size=en_fs,
        line_height=en_lh,
        x=center_x,
        baseline_y=round(cursor_y + en_fs * 0.84, 2),
        max_width=text_width,
        anchor="middle",
    )
    cursor_y += en_block.block_height + 6.0

    ja_lines, ja_fs, ja_lh, ja_ok = fit_text_block(
        card.japanese,
        max_width=text_width,
        max_height=max(float(min_fs * 3.0), inner.height * 0.09),
        preferred_size=min_fs,
        min_size=min_fs,
        line_height_ratio=1.32,
        letter_spacing=0.4,
    )
    if not ja_ok:
        raise ValueError(f"Japanese translation exceeds card capacity at minimum font size {min_fs}")
    ja_block = FittedText(
        lines=ja_lines,
        font_size=ja_fs,
        line_height=ja_lh,
        x=center_x,
        baseline_y=round(cursor_y + ja_fs * 0.84, 2),
        max_width=text_width,
        anchor="middle",
    )
    cursor_y += ja_block.block_height + max(14.0, round(inner.height * 0.025, 1))

    # 4. Mid subtle divider
    mid_div_y = round(cursor_y, 2)
    mid_div_half = min(28.0, text_width * 0.12)
    mid_divider = (
        round(center_x - mid_div_half, 2),
        mid_div_y,
        round(center_x + mid_div_half, 2),
        mid_div_y,
    )
    cursor_y += max(16.0, round(inner.height * 0.030, 1))

    # 5. Budget remaining vertical space between explanation, line art, and summary
    bottom_limit = inner.bottom - bottom_pad
    remaining = bottom_limit - cursor_y

    # Reserve summary first (bottom-anchored so card footer stays poised)
    summary_lines, summary_fs, summary_lh, summary_ok = fit_text_block(
        card.summary,
        max_width=text_width - 12.0,
        max_height=max(float(min_fs * 3.2), remaining * 0.24),
        preferred_size=min_fs,
        min_size=min_fs,
        line_height_ratio=1.38,
        letter_spacing=0.6,
    )
    if not summary_ok:
        raise ValueError(f"Summary exceeds card capacity at minimum font size {min_fs}")
    summary_height = (len(summary_lines) - 1) * summary_lh + summary_fs
    summary_top = bottom_limit - summary_height
    summary_block = FittedText(
        lines=summary_lines,
        font_size=summary_fs,
        line_height=summary_lh,
        x=center_x,
        baseline_y=round(summary_top + summary_fs * 0.84, 2),
        max_width=text_width - 12.0,
        anchor="middle",
    )
    summary_div_y = round(summary_top - 12.0, 2)
    summary_div_half = min(18.0, text_width * 0.07)
    summary_divider = (
        round(center_x - summary_div_half, 2),
        summary_div_y,
        round(center_x + summary_div_half, 2),
        summary_div_y,
    )

    available_middle = (summary_div_y - 12.0) - cursor_y
    if available_middle < min_fs + 50.0:
        raise ValueError(f"Insufficient vertical space for explanation and line art at min font size {min_fs}")

    # Explanation gets slight left indent for an editorial vertical hairline accent bar
    bar_gap = 12.0
    exp_x = text_left + bar_gap
    exp_max_width = text_width - bar_gap - 4.0

    # Target ideal line-art height (~156px on 400x600); gracefully flexes down to 92px for long prose.
    ideal_art_h = min(156.0, available_middle * 0.56)
    min_art_h = min(92.0, available_middle * 0.40)

    # Prefer refined editorial 20px body prose (steps down to >= min_fs when needed).
    exp_pref = max(min_fs, min(20, round(inner.height * 0.036)))
    exp_lines, exp_fs, exp_lh, exp_ok = fit_text_block(
        card.explanation,
        max_width=exp_max_width,
        max_height=max(float(exp_pref * 2.2), available_middle - ideal_art_h - 14.0),
        preferred_size=exp_pref,
        min_size=min_fs,
        line_height_ratio=1.68,
        letter_spacing=0.3,
    )
    if not exp_ok:
        # Flex line art downward to give explanation maximum breathing room at >= min_fs
        exp_lines, exp_fs, exp_lh, exp_ok = fit_text_block(
            card.explanation,
            max_width=exp_max_width,
            max_height=max(float(min_fs), available_middle - min_art_h - 12.0),
            preferred_size=min(exp_pref, min_fs + 2),
            min_size=min_fs,
            line_height_ratio=1.52,
            letter_spacing=0.2,
        )
    if not exp_ok:
        raise ValueError(
            f"Explanation exceeds card capacity at minimum font size {min_fs}"
        )

    # Avoid single-character orphans (e.g. "名。" / "下。") on line 3 by gently scaling down >= min_fs.
    def _visible_len(line: str) -> int:
        return sum(1 for ch in line if ch not in "，。、；：！？（）【】《》「」『』“”‘’,.!?;: ")

    if len(exp_lines) >= 3 and _visible_len(exp_lines[-1]) <= 2 and exp_fs > min_fs:
        target_lines = len(exp_lines) - 1
        for candidate_fs in range(exp_fs - 1, min_fs - 1, -1):
            c_lines, c_fs, c_lh, c_ok = fit_text_block(
                card.explanation,
                max_width=exp_max_width,
                max_height=max(float(candidate_fs * target_lines * 1.8), available_middle - ideal_art_h - 14.0),
                preferred_size=candidate_fs,
                min_size=candidate_fs,
                line_height_ratio=1.68,
                letter_spacing=0.3,
                max_lines=target_lines,
            )
            if c_ok and len(c_lines) == target_lines:
                exp_lines, exp_fs, exp_lh = c_lines, c_fs, c_lh
                break

    # Gently prefer natural comma/clause break when wrapping yields 2 lines and keeps both within bounds.
    if len(exp_lines) == 2 and "\n" not in card.explanation:
        best_clause: tuple[str, str] | None = None
        best_diff = float("inf")
        raw = card.explanation.strip()
        for sep in ("，", ",", "；", ";"):
            start_idx = 0
            while True:
                pos = raw.find(sep, start_idx)
                if pos == -1:
                    break
                left = raw[: pos + 1].rstrip()
                right = raw[pos + 1 :].lstrip()
                if left and right:
                    lw = estimate_text_width(left, float(exp_fs), 0.3)
                    rw = estimate_text_width(right, float(exp_fs), 0.3)
                    if lw <= exp_max_width and rw <= exp_max_width:
                        diff = abs(lw - rw)
                        if diff < best_diff:
                            best_diff = diff
                            best_clause = (left, right)
                start_idx = pos + 1
        if best_clause is not None:
            exp_lines = best_clause

    exp_height = (len(exp_lines) - 1) * exp_lh + exp_fs
    gap_after_exp = 16.0 if available_middle - exp_height >= ideal_art_h + 16.0 else 10.0
    exp_block = FittedText(
        lines=exp_lines,
        font_size=exp_fs,
        line_height=exp_lh,
        x=round(exp_x, 2),
        baseline_y=round(cursor_y + exp_fs * 0.86, 2),
        max_width=exp_max_width,
        anchor="start",
    )
    exp_bar = (
        round(text_left, 2),
        round(cursor_y + 2.0, 2),
        round(cursor_y + exp_height + 2.0, 2),
    )

    # 6. Line art box centered in remaining space between explanation and summary divider
    art_zone_top = cursor_y + exp_height + gap_after_exp
    art_zone_bottom = summary_div_y - 12.0
    art_zone_h = max(48.0, art_zone_bottom - art_zone_top)
    art_h = min(156.0, art_zone_h)
    art_w = min(text_width, art_h * 1.68)
    art_x = round(center_x - art_w / 2.0, 2)
    art_y = round(art_zone_top + (art_zone_h - art_h) / 2.0, 2)
    line_art_bounds = Rect(art_x, art_y, round(art_w, 2), round(art_h, 2))

    return CardLayout(
        canvas_width=config.width,
        canvas_height=config.height,
        inner_rect=inner,
        text_left=round(text_left, 2),
        text_right=round(text_right, 2),
        text_width=round(text_width, 2),
        center_x=round(center_x, 2),
        title=title_block,
        header_divider=header_divider,
        word=word_block,
        english=en_block,
        japanese=ja_block,
        mid_divider=mid_divider,
        explanation=exp_block,
        explanation_bar=exp_bar,
        line_art_bounds=line_art_bounds,
        summary_divider=summary_divider,
        summary=summary_block,
    )
