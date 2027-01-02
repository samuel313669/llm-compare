"""Independent Mondrian perimeter background and decorative geometry generator.

Honors docs/plan.md principles:
- design-rule: "合理使用负空间，整体排版要有呼吸感"
- design-principles: 干净简洁典雅
- 配色风格: 蒙德里安风格设计感 + 随机几何图

Uses Python standard library only. All colored blocks and decorative accents
are strictly confined to the outer frame bands and quiet perimeter pockets so
the central typography zone always sits on calm, unobstructed negative space.
"""

from __future__ import annotations

from dataclasses import dataclass
import hashlib
import math
import random
from typing import Literal
from xml.sax.saxutils import quoteattr

from .models import CardConfig, MondrianPalette, Rect

BlockKind = Literal[
    "canvas",
    "panel",
    "accent_red",
    "accent_blue",
    "accent_yellow",
    "accent_neutral",
]
AccentShape = Literal["circle", "rect", "triangle", "line", "arc", "dots"]

_ALL_SHAPES: tuple[AccentShape, ...] = (
    "circle",
    "rect",
    "triangle",
    "line",
    "arc",
    "dots",
)
_COLOR_KINDS: tuple[BlockKind, ...] = (
    "accent_red",
    "accent_blue",
    "accent_yellow",
)

__all__ = [
    "AccentShape",
    "BlockKind",
    "GeometricAccent",
    "GeometryLayer",
    "MondrianBlock",
    "derive_seed",
    "generate_mondrian_geometry",
    "render_accents_svg",
    "render_background_svg",
    "render_geometry_svg",
]


@dataclass(frozen=True)
class MondrianBlock:
    """Single rectangular color block or surface in the Mondrian layer."""

    rect: Rect
    fill: str
    stroke: str
    stroke_width: float
    opacity: float
    kind: BlockKind


@dataclass(frozen=True)
class GeometricAccent:
    """Small restrained decorative geometric accent element."""

    shape: AccentShape
    svg_markup: str
    bounds: Rect


@dataclass(frozen=True)
class GeometryLayer:
    """Complete deterministic background and decorative geometry payload."""

    seed: int
    blocks: tuple[MondrianBlock, ...]
    grid_lines: tuple[tuple[float, float, float, float], ...]
    accents: tuple[GeometricAccent, ...]
    safe_panel: Rect


def derive_seed(text: str, explicit_seed: int | None = None) -> int:
    """Return a deterministic integer seed from ``text`` or ``explicit_seed``."""
    if explicit_seed is not None:
        return int(explicit_seed)
    digest = hashlib.sha256(text.encode("utf-8")).digest()
    return int.from_bytes(digest[:8], byteorder="big", signed=False)


def _fmt(value: float) -> str:
    """Format SVG numeric coordinates cleanly without trailing zeros."""
    rounded = round(float(value), 2)
    if rounded == 0:
        return "0"
    text = f"{rounded:.2f}".rstrip("0").rstrip(".")
    return "0" if text in ("", "-0") else text


def _rects_overlap(a: Rect, b: Rect, margin: float = 0.0) -> bool:
    """Return True if ``a`` overlaps ``b`` (optionally expanded by ``margin``)."""
    if a.width <= 0 or a.height <= 0 or b.width <= 0 or b.height <= 0:
        return False
    return not (
        a.right <= b.x - margin
        or a.x >= b.right + margin
        or a.bottom <= b.y - margin
        or a.y >= b.bottom + margin
    )


def _reading_zone(config: CardConfig) -> Rect:
    """Return the protected central reading zone reserved for typography."""
    x = float(config.padding + 16)
    y = float(config.padding + 50)
    width = max(0.0, float(config.width) - 2.0 * (float(config.padding) + 16.0))
    height = max(0.0, float(config.height) - 2.0 * (float(config.padding) + 40.0))
    return Rect(x=x, y=y, width=width, height=height)


def _frame_thickness(config: CardConfig) -> float:
    """Compute a restrained outer perimeter band thickness inside the canvas."""
    w = float(config.width)
    h = float(config.height)
    pad = float(config.padding)
    if pad < 10.0:
        return min(12.0, w * 0.04, h * 0.03)
    return min(pad, max(20.0, min(w, h) * 0.07))


def _block_color(palette: MondrianPalette, kind: BlockKind) -> str:
    """Look up the palette hex color corresponding to a Mondrian block kind."""
    if kind == "accent_red":
        return palette.accent_red
    if kind == "accent_blue":
        return palette.accent_blue
    if kind == "accent_yellow":
        return palette.accent_yellow
    if kind == "accent_neutral":
        return palette.accent_neutral
    if kind == "panel":
        return palette.paper_inner
    return palette.background


def _subtract_intervals(
    start: float,
    end: float,
    occupied: list[tuple[float, float]],
    gap: float = 6.0,
) -> list[tuple[float, float]]:
    """Return free intervals inside ``[start, end]`` avoiding ``occupied`` spans."""
    if end <= start:
        return []
    merged: list[tuple[float, float]] = []
    for lo, hi in sorted(occupied):
        c_lo = max(start, lo - gap)
        c_hi = min(end, hi + gap)
        if c_hi <= c_lo:
            continue
        if merged and c_lo <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], c_hi))
        else:
            merged.append((c_lo, c_hi))

    free: list[tuple[float, float]] = []
    cursor = start
    for lo, hi in merged:
        if lo > cursor:
            free.append((cursor, lo))
        cursor = max(cursor, hi)
    if cursor < end:
        free.append((cursor, end))
    return free


def _build_mondrian_blocks_and_lines(
    config: CardConfig,
    rng: random.Random,
    frame_t: float,
) -> tuple[
    tuple[MondrianBlock, ...],
    tuple[tuple[float, float, float, float], ...],
    dict[str, list[tuple[float, float]]],
]:
    """Build outer perimeter Mondrian blocks, border grid lines, and occupied spans."""
    w = float(config.width)
    h = float(config.height)
    palette = config.palette
    safe_panel = config.content_rect

    blocks: list[MondrianBlock] = [
        MondrianBlock(
            rect=Rect(0.0, 0.0, w, h),
            fill=palette.background,
            stroke="none",
            stroke_width=0.0,
            opacity=1.0,
            kind="canvas",
        ),
        MondrianBlock(
            rect=safe_panel,
            fill=palette.paper_inner,
            stroke=palette.grid_line,
            stroke_width=1.2,
            opacity=1.0,
            kind="panel",
        ),
    ]

    occupied: dict[str, list[tuple[float, float]]] = {
        "top": [],
        "bottom": [],
        "left": [],
        "right": [],
    }

    stroke_w = 1.4
    neutral_opacity = min(0.92, palette.accent_opacity + 0.04)

    # Polarity chooses which corner carries the primary anchor and diagonal counterweight.
    flip_x = rng.choice((False, True))
    flip_y = rng.choice((False, True))
    primary_band = "bottom" if flip_y else "top"
    counter_band = "top" if flip_y else "bottom"
    primary_side = "right" if flip_x else "left"
    counter_side = "left" if flip_x else "right"

    # Weighted color assignment keeps red/blue dominant and yellow as a crisp accent.
    color_order: list[BlockKind] = list(_COLOR_KINDS)
    if rng.random() < 0.45:
        color_order[0], color_order[1] = color_order[1], color_order[0]
    if rng.random() < 0.2:
        color_order[1], color_order[2] = color_order[2], color_order[1]
    extra_color: BlockKind = rng.choice(color_order)

    # Keep total saturated accent blocks strictly restrained (2–4).
    color_count = rng.choices((2, 3, 4), weights=(2, 5, 3))[0]

    def add_horiz_block(band: str, x0: float, length: float, kind: BlockKind) -> float:
        x_start = max(0.0, min(x0, w))
        x_end = max(x_start, min(x_start + length, w))
        bw = x_end - x_start
        if bw <= 0.5:
            return 0.0
        by = 0.0 if band == "top" else h - frame_t
        opacity = neutral_opacity if kind == "accent_neutral" else palette.accent_opacity
        blocks.append(
            MondrianBlock(
                rect=Rect(round(x_start, 2), round(by, 2), round(bw, 2), round(frame_t, 2)),
                fill=_block_color(palette, kind),
                stroke=palette.grid_line,
                stroke_width=stroke_w,
                opacity=round(opacity, 3),
                kind=kind,
            )
        )
        occupied[band].append((x_start, x_end))
        return bw

    def add_vert_block(band: str, y0: float, length: float, kind: BlockKind) -> float:
        inner_top = frame_t
        inner_bot = max(inner_top, h - frame_t)
        y_start = max(inner_top, min(y0, inner_bot))
        y_end = max(y_start, min(y_start + length, inner_bot))
        bh = y_end - y_start
        if bh <= 0.5:
            return 0.0
        bx = 0.0 if band == "left" else w - frame_t
        opacity = neutral_opacity if kind == "accent_neutral" else palette.accent_opacity
        blocks.append(
            MondrianBlock(
                rect=Rect(round(bx, 2), round(y_start, 2), round(frame_t, 2), round(bh, 2)),
                fill=_block_color(palette, kind),
                stroke=palette.grid_line,
                stroke_width=stroke_w,
                opacity=round(opacity, 3),
                kind=kind,
            )
        )
        occupied[band].append((y_start, y_end))
        return bh

    # 1. Primary horizontal anchor block in outer top/bottom frame band.
    anchor_len = round(rng.uniform(0.18, 0.29) * w, 1)
    anchor_len = min(anchor_len, w * 0.34)
    if primary_side == "left":
        add_horiz_block(primary_band, 0.0, anchor_len, color_order[0])
        neutral_len = round(rng.uniform(0.11, 0.20) * w, 1)
        add_horiz_block(primary_band, anchor_len, neutral_len, "accent_neutral")
    else:
        add_horiz_block(primary_band, w - anchor_len, anchor_len, color_order[0])
        neutral_len = round(rng.uniform(0.11, 0.20) * w, 1)
        add_horiz_block(
            primary_band,
            w - anchor_len - neutral_len,
            neutral_len,
            "accent_neutral",
        )

    # 2. Diagonal counterweight block on the opposite horizontal frame band.
    counter_len = round(rng.uniform(0.13, 0.22) * w, 1)
    counter_len = min(counter_len, w * 0.26)
    if counter_side == "left":
        add_horiz_block(counter_band, 0.0, counter_len, color_order[1])
    else:
        add_horiz_block(counter_band, w - counter_len, counter_len, color_order[1])

    # 3. Optional slender vertical accent bar + quiet neutral counterweight on sides.
    inner_h = max(0.0, h - 2.0 * frame_t)
    if inner_h > 48.0:
        side_n_len = round(rng.uniform(0.12, 0.22) * inner_h, 1)
        if flip_y:
            side_n_y = frame_t + rng.uniform(0.06, 0.16) * inner_h
        else:
            side_n_y = h - frame_t - side_n_len - rng.uniform(0.06, 0.16) * inner_h
        add_vert_block(primary_side, side_n_y, side_n_len, "accent_neutral")

        if color_count >= 3:
            v_len = round(rng.uniform(0.10, 0.19) * inner_h, 1)
            if flip_y:
                v_y = frame_t + rng.uniform(0.10, 0.24) * inner_h
            else:
                v_y = h - frame_t - v_len - rng.uniform(0.10, 0.24) * inner_h
            add_vert_block(counter_side, v_y, v_len, color_order[2])

    # 4. Optional crisp fourth saturated accent tab tucked into open corner.
    if color_count >= 4:
        tab_len = round(
            min(max(frame_t * 1.15, 0.06 * w), max(frame_t * 1.2, rng.uniform(0.07, 0.12) * w)),
            1,
        )
        free_primary = _subtract_intervals(0.0, w, occupied[primary_band], gap=10.0)
        free_counter = _subtract_intervals(0.0, w, occupied[counter_band], gap=10.0)
        placed_fourth = False
        if counter_side == "left" and free_primary:
            span_lo, span_hi = free_primary[-1]
            if span_hi - span_lo >= tab_len + 4.0:
                add_horiz_block(primary_band, w - tab_len, tab_len, extra_color)
                placed_fourth = True
        elif counter_side == "right" and free_primary:
            span_lo, span_hi = free_primary[0]
            if span_hi - span_lo >= tab_len + 4.0:
                add_horiz_block(primary_band, 0.0, tab_len, extra_color)
                placed_fourth = True
        if not placed_fourth and free_counter:
            if primary_side == "right":
                span_lo, span_hi = free_counter[-1]
                if span_hi - span_lo >= tab_len + 4.0:
                    add_horiz_block(counter_band, w - tab_len, tab_len, extra_color)
            else:
                span_lo, span_hi = free_counter[0]
                if span_hi - span_lo >= tab_len + 4.0:
                    add_horiz_block(counter_band, 0.0, tab_len, extra_color)

    # 2–4 asymmetric Mondrian structural lines strictly crossing the outer frame bands.
    grid_lines: list[tuple[float, float, float, float]] = []

    free_top = _subtract_intervals(frame_t + 12.0, w - frame_t - 12.0, occupied["top"], gap=8.0)
    if free_top:
        lo, hi = max(free_top, key=lambda iv: iv[1] - iv[0])
        tx = round(rng.uniform(lo + (hi - lo) * 0.25, lo + (hi - lo) * 0.75), 2)
        grid_lines.append((tx, 0.0, tx, round(frame_t, 2)))

    free_bot = _subtract_intervals(frame_t + 12.0, w - frame_t - 12.0, occupied["bottom"], gap=8.0)
    if free_bot:
        lo, hi = max(free_bot, key=lambda iv: iv[1] - iv[0])
        bx = round(rng.uniform(lo + (hi - lo) * 0.25, lo + (hi - lo) * 0.75), 2)
        grid_lines.append((bx, round(h - frame_t, 2), bx, round(h, 2)))

    free_left = _subtract_intervals(
        frame_t + 24.0, h - frame_t - 24.0, occupied["left"], gap=12.0
    )
    if free_left:
        lo, hi = max(free_left, key=lambda iv: iv[1] - iv[0])
        ly = round(rng.uniform(lo + (hi - lo) * 0.28, lo + (hi - lo) * 0.72), 2)
        grid_lines.append((0.0, ly, round(frame_t, 2), ly))

    if rng.random() > 0.25:
        free_right = _subtract_intervals(
            frame_t + 24.0, h - frame_t - 24.0, occupied["right"], gap=12.0
        )
        if free_right:
            lo, hi = max(free_right, key=lambda iv: iv[1] - iv[0])
            ry = round(rng.uniform(lo + (hi - lo) * 0.28, lo + (hi - lo) * 0.72), 2)
            grid_lines.append((round(w - frame_t, 2), ry, round(w, 2), ry))

    return tuple(blocks), tuple(grid_lines), occupied


def _build_accent(
    shape: AccentShape,
    slot: Rect,
    rng: random.Random,
    palette: MondrianPalette,
    color: str,
) -> GeometricAccent:
    """Create a minimalist geometric accent centered within ``slot``."""
    if color in (palette.grid_line, palette.divider):
        opacity = round(rng.uniform(0.42, 0.65), 2)
    else:
        opacity = round(rng.uniform(0.55, 0.78), 2)
    sw = round(rng.uniform(1.0, 1.35), 2)
    half_sw = sw / 2.0

    # Reserve stroke half-width so rendered ink stays strictly inside slot.
    avail_w = max(2.0, slot.width - sw - 2.0)
    avail_h = max(2.0, slot.height - sw - 2.0)
    size = min(avail_w, avail_h)
    cx = slot.cx
    cy = slot.cy

    if shape == "circle":
        r = max(2.5, min(size * 0.44, rng.uniform(3.6, 7.2)))
        r = min(r, max(1.0, (slot.width - sw) / 2.0), max(1.0, (slot.height - sw) / 2.0))
        fill_attr = "none" if rng.random() < 0.72 else color
        if fill_attr == "none":
            markup = (
                f'<circle cx="{_fmt(cx)}" cy="{_fmt(cy)}" r="{_fmt(r)}" '
                f'fill="none" stroke={quoteattr(color)} stroke-width="{_fmt(sw)}" '
                f'stroke-opacity="{_fmt(opacity)}"/>'
            )
        else:
            markup = (
                f'<circle cx="{_fmt(cx)}" cy="{_fmt(cy)}" r="{_fmt(r)}" '
                f'fill={quoteattr(color)} fill-opacity="{_fmt(round(opacity * 0.45, 2))}" '
                f'stroke={quoteattr(color)} stroke-width="{_fmt(sw)}" '
                f'stroke-opacity="{_fmt(opacity)}"/>'
            )
        bounds = Rect(
            x=round(cx - r - half_sw, 2),
            y=round(cy - r - half_sw, 2),
            width=round(2.0 * (r + half_sw), 2),
            height=round(2.0 * (r + half_sw), 2),
        )
        return GeometricAccent(shape="circle", svg_markup=markup, bounds=bounds)

    if shape == "rect":
        rw = max(3.5, min(avail_w * 0.78, rng.uniform(7.0, 14.0)))
        rh = max(3.0, min(avail_h * 0.78, rng.uniform(4.5, 9.5)))
        rx = cx - rw / 2.0
        ry = cy - rh / 2.0
        filled = rng.random() < 0.45
        if filled:
            markup = (
                f'<rect x="{_fmt(rx)}" y="{_fmt(ry)}" '
                f'width="{_fmt(rw)}" height="{_fmt(rh)}" '
                f'fill={quoteattr(color)} fill-opacity="{_fmt(round(opacity * 0.32, 2))}" '
                f'stroke={quoteattr(color)} stroke-width="{_fmt(sw)}" '
                f'stroke-opacity="{_fmt(opacity)}"/>'
            )
        else:
            markup = (
                f'<rect x="{_fmt(rx)}" y="{_fmt(ry)}" '
                f'width="{_fmt(rw)}" height="{_fmt(rh)}" '
                f'fill="none" stroke={quoteattr(color)} stroke-width="{_fmt(sw)}" '
                f'stroke-opacity="{_fmt(opacity)}"/>'
            )
        bounds = Rect(
            x=round(rx - half_sw, 2),
            y=round(ry - half_sw, 2),
            width=round(rw + sw, 2),
            height=round(rh + sw, 2),
        )
        return GeometricAccent(shape="rect", svg_markup=markup, bounds=bounds)

    if shape == "triangle":
        side = max(4.5, min(size * 0.85, rng.uniform(7.5, 13.0)))
        tw = side
        th = side * 0.86
        orient = rng.choice((0, 1, 2, 3))
        x0, x1 = cx - tw / 2.0, cx + tw / 2.0
        y0, y1 = cy - th / 2.0, cy + th / 2.0
        if orient == 0:
            pts = ((x0, y1), (x1, y1), (cx, y0))
        elif orient == 1:
            pts = ((x0, y0), (x1, y0), (x0, y1))
        elif orient == 2:
            pts = ((x0, y0), (x1, y0), (x1, y1))
        else:
            pts = ((x0, y1), (x1, y1), (x0, y0))
        pts_str = " ".join(f"{_fmt(px)},{_fmt(py)}" for px, py in pts)
        if rng.random() < 0.35:
            markup = (
                f'<polygon points="{pts_str}" '
                f'fill={quoteattr(color)} fill-opacity="{_fmt(round(opacity * 0.28, 2))}" '
                f'stroke={quoteattr(color)} stroke-width="{_fmt(sw)}" '
                f'stroke-opacity="{_fmt(opacity)}" stroke-linejoin="miter"/>'
            )
        else:
            markup = (
                f'<polygon points="{pts_str}" fill="none" '
                f'stroke={quoteattr(color)} stroke-width="{_fmt(sw)}" '
                f'stroke-opacity="{_fmt(opacity)}" stroke-linejoin="miter"/>'
            )
        min_x = min(p[0] for p in pts) - half_sw
        max_x = max(p[0] for p in pts) + half_sw
        min_y = min(p[1] for p in pts) - half_sw
        max_y = max(p[1] for p in pts) + half_sw
        bounds = Rect(
            x=round(min_x, 2),
            y=round(min_y, 2),
            width=round(max_x - min_x, 2),
            height=round(max_y - min_y, 2),
        )
        return GeometricAccent(shape="triangle", svg_markup=markup, bounds=bounds)

    if shape == "line":
        if slot.width >= slot.height * 1.4:
            span = max(5.0, min(avail_w * 0.78, rng.uniform(10.0, 22.0)))
            x1, x2 = cx - span / 2.0, cx + span / 2.0
            y1 = y2 = cy
        elif slot.height >= slot.width * 1.4:
            span = max(5.0, min(avail_h * 0.78, rng.uniform(10.0, 22.0)))
            x1 = x2 = cx
            y1, y2 = cy - span / 2.0, cy + span / 2.0
        else:
            span = max(4.5, min(size * 0.76, rng.uniform(8.0, 14.0)))
            if rng.random() < 0.5:
                x1, y1 = cx - span / 2.0, cy + span / 2.0
                x2, y2 = cx + span / 2.0, cy - span / 2.0
            else:
                x1, y1 = cx - span / 2.0, cy - span / 2.0
                x2, y2 = cx + span / 2.0, cy + span / 2.0
        markup = (
            f'<line x1="{_fmt(x1)}" y1="{_fmt(y1)}" x2="{_fmt(x2)}" y2="{_fmt(y2)}" '
            f'stroke={quoteattr(color)} stroke-width="{_fmt(sw)}" '
            f'stroke-opacity="{_fmt(opacity)}" stroke-linecap="square"/>'
        )
        min_x = min(x1, x2) - half_sw
        max_x = max(x1, x2) + half_sw
        min_y = min(y1, y2) - half_sw
        max_y = max(y1, y2) + half_sw
        bounds = Rect(
            x=round(min_x, 2),
            y=round(min_y, 2),
            width=round(max_x - min_x, 2),
            height=round(max_y - min_y, 2),
        )
        return GeometricAccent(shape="line", svg_markup=markup, bounds=bounds)

    if shape == "arc":
        r = max(3.5, min(size * 0.72, rng.uniform(6.0, 11.5)))
        r = min(r, max(2.0, avail_w * 0.85), max(2.0, avail_h * 0.85))
        quadrant = rng.choice((0, 1, 2, 3))
        if quadrant == 0:
            x1, y1 = cx - r / 2.0, cy + r / 2.0
            x2, y2 = cx + r / 2.0, cy - r / 2.0
            sweep = 0
        elif quadrant == 1:
            x1, y1 = cx - r / 2.0, cy - r / 2.0
            x2, y2 = cx + r / 2.0, cy + r / 2.0
            sweep = 1
        elif quadrant == 2:
            x1, y1 = cx - r / 2.0, cy + r / 2.0
            x2, y2 = cx + r / 2.0, cy - r / 2.0
            sweep = 1
        else:
            x1, y1 = cx - r / 2.0, cy - r / 2.0
            x2, y2 = cx + r / 2.0, cy + r / 2.0
            sweep = 0
        # Compute exact quarter-arc span inside the slot centered at (cx, cy).
        arc_d = f"M {_fmt(x1)} {_fmt(y1)} A {_fmt(r)} {_fmt(r)} 0 0 {sweep} {_fmt(x2)} {_fmt(y2)}"
        markup = (
            f'<path d="{arc_d}" fill="none" stroke={quoteattr(color)} '
            f'stroke-width="{_fmt(sw)}" stroke-opacity="{_fmt(opacity)}" '
            f'stroke-linecap="round"/>'
        )
        bounds = Rect(
            x=round(cx - r / 2.0 - half_sw, 2),
            y=round(cy - r / 2.0 - half_sw, 2),
            width=round(r + sw, 2),
            height=round(r + sw, 2),
        )
        return GeometricAccent(shape="arc", svg_markup=markup, bounds=bounds)

    # "dots": minimalist rhythmic 1x3 or 2x2 dot cluster.
    dot_r = round(min(1.6, max(1.0, size * 0.14)), 2)
    step = round(max(dot_r * 3.1, min(6.2, min(avail_w, avail_h) * 0.45)), 2)
    if slot.width >= slot.height * 1.45 and avail_w >= step * 2.0 + dot_r * 2.0:
        offsets = [(-step, 0.0), (0.0, 0.0), (step, 0.0)]
    elif slot.height >= slot.width * 1.45 and avail_h >= step * 2.0 + dot_r * 2.0:
        offsets = [(0.0, -step), (0.0, 0.0), (0.0, step)]
    elif avail_w >= step + dot_r * 2.0 and avail_h >= step + dot_r * 2.0:
        offsets = [
            (-step / 2.0, -step / 2.0),
            (step / 2.0, -step / 2.0),
            (-step / 2.0, step / 2.0),
            (step / 2.0, step / 2.0),
        ]
    else:
        offsets = [(0.0, 0.0)]

    circles = [
        f'<circle cx="{_fmt(cx + dx)}" cy="{_fmt(cy + dy)}" r="{_fmt(dot_r)}"/>'
        for dx, dy in offsets
    ]
    markup = (
        f'<g fill={quoteattr(color)} fill-opacity="{_fmt(opacity)}">'
        + "".join(circles)
        + "</g>"
    )
    min_x = min(cx + dx - dot_r for dx, _ in offsets)
    max_x = max(cx + dx + dot_r for dx, _ in offsets)
    min_y = min(cy + dy - dot_r for _, dy in offsets)
    max_y = max(cy + dy + dot_r for _, dy in offsets)
    bounds = Rect(
        x=round(min_x, 2),
        y=round(min_y, 2),
        width=round(max_x - min_x, 2),
        height=round(max_y - min_y, 2),
    )
    return GeometricAccent(shape="dots", svg_markup=markup, bounds=bounds)


def _collect_accent_slots(
    config: CardConfig,
    frame_t: float,
    occupied: dict[str, list[tuple[float, float]]],
    grid_lines: tuple[tuple[float, float, float, float], ...],
    reading_zone: Rect,
) -> tuple[list[Rect], list[Rect]]:
    """Collect non-overlapping inner-corner pockets and open outer-band pockets."""
    w = float(config.width)
    h = float(config.height)
    pad = float(config.padding)
    inner_slots: list[Rect] = []
    outer_slots: list[Rect] = []

    def is_valid_slot(rect: Rect) -> bool:
        if rect.width < 10.0 or rect.height < 10.0:
            return False
        if rect.x < 1.0 or rect.y < 1.0 or rect.right > w - 1.0 or rect.bottom > h - 1.0:
            return False
        if _rects_overlap(rect, reading_zone, margin=2.0):
            return False
        return True

    # Quiet inner corner pockets strictly above/below the reading zone and flanking title.
    usable_w = w - 2.0 * pad
    pocket_w = min(40.0, max(16.0, (usable_w - 88.0) / 2.0))
    if usable_w >= 80.0:
        top_y = pad + 8.0
        top_h = min(32.0, reading_zone.y - 4.0 - top_y)
        if top_h >= 12.0:
            tl = Rect(pad + 10.0, top_y, pocket_w, top_h)
            tr = Rect(w - pad - 10.0 - pocket_w, top_y, pocket_w, top_h)
            if is_valid_slot(tl):
                inner_slots.append(tl)
            if is_valid_slot(tr):
                inner_slots.append(tr)

        bot_top = reading_zone.bottom + 4.0
        bot_bottom = h - pad - 6.0
        bot_h = min(20.0, bot_bottom - bot_top)
        if bot_h >= 11.0:
            bot_y = bot_top + (bot_bottom - bot_top - bot_h) / 2.0
            bl = Rect(pad + 10.0, bot_y, pocket_w, bot_h)
            br = Rect(w - pad - 10.0 - pocket_w, bot_y, pocket_w, bot_h)
            if is_valid_slot(bl):
                inner_slots.append(bl)
            if is_valid_slot(br):
                inner_slots.append(br)

    # Open unoccupied stretches along the outer perimeter bands (avoiding grid lines too).
    line_occ: dict[str, list[tuple[float, float]]] = {
        k: list(v) for k, v in occupied.items()
    }
    for x1, y1, x2, y2 in grid_lines:
        if math.isclose(x1, x2):
            if y2 <= frame_t + 0.5:
                line_occ["top"].append((x1 - 4.0, x1 + 4.0))
            elif y1 >= h - frame_t - 0.5:
                line_occ["bottom"].append((x1 - 4.0, x1 + 4.0))
        elif math.isclose(y1, y2):
            if x2 <= frame_t + 0.5:
                line_occ["left"].append((y1 - 4.0, y1 + 4.0))
            elif x1 >= w - frame_t - 0.5:
                line_occ["right"].append((y1 - 4.0, y1 + 4.0))

    band_inset = 2.0
    band_span = max(0.0, frame_t - 2.0 * band_inset)
    if band_span >= 10.0:
        for band, by in (("top", band_inset), ("bottom", h - frame_t + band_inset)):
            for lo, hi in _subtract_intervals(frame_t + 8.0, w - frame_t - 8.0, line_occ[band], gap=10.0):
                length = hi - lo
                if length < 24.0:
                    continue
                slot_w = min(28.0, length - 4.0)
                mid = (lo + hi) / 2.0
                cand = Rect(round(mid - slot_w / 2.0, 2), round(by, 2), round(slot_w, 2), round(band_span, 2))
                if is_valid_slot(cand):
                    outer_slots.append(cand)
        for band, bx in (("left", band_inset), ("right", w - frame_t + band_inset)):
            for lo, hi in _subtract_intervals(frame_t + 16.0, h - frame_t - 16.0, line_occ[band], gap=14.0):
                length = hi - lo
                if length < 28.0:
                    continue
                slot_h = min(28.0, length - 4.0)
                mid = (lo + hi) / 2.0
                cand = Rect(round(bx, 2), round(mid - slot_h / 2.0, 2), round(band_span, 2), round(slot_h, 2))
                if is_valid_slot(cand):
                    outer_slots.append(cand)

    return inner_slots, outer_slots


def generate_mondrian_geometry(
    config: CardConfig,
    seed_text: str = "",
) -> GeometryLayer:
    """Generate a deterministic Mondrian perimeter layout and restrained geometric accents."""
    seed = derive_seed(seed_text, explicit_seed=config.seed)
    rng = random.Random(seed)
    palette = config.palette
    frame_t = _frame_thickness(config)
    reading_zone = _reading_zone(config)

    blocks, grid_lines, occupied = _build_mondrian_blocks_and_lines(config, rng, frame_t)
    inner_slots, outer_slots = _collect_accent_slots(
        config, frame_t, occupied, grid_lines, reading_zone
    )

    rng.shuffle(inner_slots)
    rng.shuffle(outer_slots)

    target_count = rng.randint(4, 7)
    chosen_slots: list[Rect] = []
    # Balance inner quiet corner accents with subtle outer perimeter accents.
    inner_take = min(len(inner_slots), max(2, (target_count + 1) // 2))
    chosen_slots.extend(inner_slots[:inner_take])
    remaining = target_count - len(chosen_slots)
    chosen_slots.extend(outer_slots[:remaining])
    if len(chosen_slots) < target_count:
        extra_inner = inner_slots[inner_take:]
        chosen_slots.extend(extra_inner[: target_count - len(chosen_slots)])

    shapes: list[AccentShape] = list(_ALL_SHAPES)
    rng.shuffle(shapes)
    accent_colors: list[str] = [
        palette.accent_red,
        palette.accent_blue,
        palette.accent_yellow,
        palette.grid_line,
        palette.divider,
    ]
    rng.shuffle(accent_colors)
    accents: list[GeometricAccent] = []
    for idx, slot in enumerate(chosen_slots):
        shape = shapes[idx % len(shapes)]
        color = accent_colors[idx % len(accent_colors)]
        accent = _build_accent(shape, slot, rng, palette, color)
        if (
            accent.bounds.x >= 0.0
            and accent.bounds.y >= 0.0
            and accent.bounds.right <= float(config.width)
            and accent.bounds.bottom <= float(config.height)
            and not _rects_overlap(accent.bounds, reading_zone)
        ):
            accents.append(accent)

    return GeometryLayer(
        seed=seed,
        blocks=blocks,
        grid_lines=grid_lines,
        accents=tuple(accents),
        safe_panel=config.content_rect,
    )


def _infer_grid_color(layer: GeometryLayer, grid_color: str | None) -> str:
    """Resolve grid line stroke color from explicit value or layer blocks."""
    if grid_color is not None:
        return grid_color
    for block in layer.blocks:
        if block.kind not in ("canvas", "panel") and block.stroke != "none":
            return block.stroke
    for block in layer.blocks:
        if block.kind == "panel" and block.stroke != "none":
            return block.stroke
    return "#35383E"


def render_background_svg(
    layer: GeometryLayer,
    grid_color: str | None = None,
    theme: str | None = None,
) -> str:
    """Render the Mondrian perimeter background and structural border lines."""
    resolved_grid = _infer_grid_color(layer, grid_color)
    attrs = ['id="layer-mondrian-bg"']
    if theme:
        attrs.append(f"data-theme={quoteattr(theme)}")
    attrs.append(f"data-seed={quoteattr(str(layer.seed))}")
    lines = [f"<g {' '.join(attrs)}>"]

    # Draw canvas first, then safe_panel, then perimeter blocks so small/zero padding stays visible.
    ordered_blocks = sorted(
        layer.blocks,
        key=lambda b: 0 if b.kind == "canvas" else (1 if b.kind == "panel" else 2),
    )
    for block in ordered_blocks:
        parts = [
            f'x="{_fmt(block.rect.x)}"',
            f'y="{_fmt(block.rect.y)}"',
            f'width="{_fmt(block.rect.width)}"',
            f'height="{_fmt(block.rect.height)}"',
            f"fill={quoteattr(block.fill)}",
        ]
        if block.opacity < 0.999:
            parts.append(f'fill-opacity="{_fmt(block.opacity)}"')
        if block.stroke != "none" and block.stroke_width > 0:
            parts.append(f"stroke={quoteattr(block.stroke)}")
            parts.append(f'stroke-width="{_fmt(block.stroke_width)}"')
        lines.append(f"  <rect {' '.join(parts)}/>")

    if layer.grid_lines:
        lines.append(
            f'  <g id="mondrian-grid-lines" stroke={quoteattr(resolved_grid)} '
            f'stroke-width="1.2" stroke-linecap="square">'
        )
        for x1, y1, x2, y2 in layer.grid_lines:
            lines.append(
                f'    <line x1="{_fmt(x1)}" y1="{_fmt(y1)}" '
                f'x2="{_fmt(x2)}" y2="{_fmt(y2)}"/>'
            )
        lines.append("  </g>")

    lines.append("</g>")
    return "\n".join(lines)


def render_accents_svg(layer: GeometryLayer) -> str:
    """Render the restrained random geometric accents layer."""
    lines = [f'<g id="layer-decorative-geometry" data-seed={quoteattr(str(layer.seed))}>']
    for accent in layer.accents:
        lines.append(f"  {accent.svg_markup}")
    lines.append("</g>")
    return "\n".join(lines)


def render_geometry_svg(layer: GeometryLayer, palette: MondrianPalette) -> str:
    """Render both Mondrian background and decorative geometry SVG fragments."""
    bg = render_background_svg(layer, grid_color=palette.grid_line, theme=palette.name)
    accents = render_accents_svg(layer)
    return f"{bg}\n{accents}"
