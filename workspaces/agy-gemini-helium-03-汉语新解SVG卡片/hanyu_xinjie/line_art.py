"""Minimalist editorial SVG line-art synthesizer for 汉语新解 cards.

Implements ``(线条图 (批判内核 解释))`` from ``docs/plan.md`` using pure
Python stdlib geometry. All motifs are authored on an internal ``240x150``
coordinate canvas and scaled uniformly inside the target ``Rect`` with zero
raw ``<text>`` elements.
"""

from __future__ import annotations

import hashlib
import math
import random
from typing import Callable
from xml.sax.saxutils import quoteattr

from .models import MondrianPalette, Rect

_VIEW_WIDTH = 240.0
_VIEW_HEIGHT = 150.0
_STROKE_WIDTH = 1.6

KNOWN_MOTIFS: tuple[str, ...] = (
    "sword_painkiller",
    "spiral_treadmill",
    "horizontal_anchor",
    "funnel_gears",
    "lens_handle",
    "gilded_clock",
    "mask_heart",
    "empty_box",
    "floating_circle",
    "cracked_crystal",
    "loose_knot",
)

# Order matters: more specific terms (e.g. 放大镜) must precede substrings (放大).
_KEYWORD_RULES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("sword_painkiller", ("剑", "刀", "止痛", "委婉")),
    ("spiral_treadmill", ("螺旋", "跑道", "卷", "竞争")),
    ("horizontal_anchor", ("躺", "地平线", "锚", "静止")),
    ("lens_handle", ("放大镜", "把手", "抓手")),
    ("funnel_gears", ("喇叭", "齿轮", "赋能", "放大")),
    ("gilded_clock", ("钟", "表", "加班", "福报")),
    ("mask_heart", ("面具", "情绪", "微笑")),
    ("empty_box", ("箱", "空", "舍", "剪")),
    ("floating_circle", ("佛", "禅", "圆", "涟漪")),
    ("cracked_crystal", ("钻", "酒杯", "精致", "穷", "账单")),
    ("loose_knot", ("结", "松弛", "丝带", "风")),
)


def _fmt(value: float) -> str:
    """Format a coordinate concisely for clean SVG output."""
    text = f"{value:.2f}"
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return "0" if text == "-0" else text


def select_motif(
    motif: str,
    critical_core: str = "",
    explanation: str = "",
    word: str = "",
) -> str:
    """Resolve an explicit motif or infer one from Chinese keywords."""
    candidate = (motif or "").strip().lower()
    if candidate in KNOWN_MOTIFS:
        return candidate

    for text in (word, critical_core, explanation):
        if not text:
            continue
        for motif_name, keywords in _KEYWORD_RULES:
            if any(keyword in text for keyword in keywords):
                return motif_name

    return "abstract"


def _arc_path(cx: float, cy: float, radius: float, start_deg: float, end_deg: float) -> str:
    """Build an SVG circular arc path sweeping clockwise in screen coords."""
    start_rad = math.radians(start_deg)
    end_rad = math.radians(end_deg)
    x1 = cx + radius * math.cos(start_rad)
    y1 = cy + radius * math.sin(start_rad)
    x2 = cx + radius * math.cos(end_rad)
    y2 = cy + radius * math.sin(end_rad)
    delta = end_deg - start_deg
    large_arc = 1 if abs(delta) > 180.0 else 0
    sweep = 1 if delta >= 0.0 else 0
    return (
        f"M {_fmt(x1)},{_fmt(y1)} "
        f"A {_fmt(radius)},{_fmt(radius)} 0 {large_arc},{sweep} {_fmt(x2)},{_fmt(y2)}"
    )


def _gear_path(
    cx: float,
    cy: float,
    r_outer: float,
    r_root: float,
    teeth: int,
) -> str:
    """Generate a crisp minimal flat-toothed gear outline path."""
    step = (2.0 * math.pi) / teeth
    half_tooth = step * 0.22
    half_valley = step * 0.28
    points: list[str] = []
    for i in range(teeth):
        angle = i * step
        angles_and_radii = (
            (angle - half_valley, r_root),
            (angle - half_tooth, r_outer),
            (angle + half_tooth, r_outer),
            (angle + half_valley, r_root),
        )
        for theta, radius in angles_and_radii:
            px = cx + radius * math.cos(theta)
            py = cy + radius * math.sin(theta)
            points.append(f"{_fmt(px)},{_fmt(py)}")
    return "M " + " L ".join(points) + " Z"


def _draw_sword_painkiller(palette: MondrianPalette) -> list[str]:
    """委婉: tilted slender blade resting beside a minimal capsule and drifting dust."""
    accent = quoteattr(palette.line_art_accent)
    blue = quoteattr(palette.accent_blue)
    yellow = quoteattr(palette.accent_yellow)
    return [
        # Subtle gallery ground line
        '<line x1="32" y1="124" x2="208" y2="124" stroke-width="1" stroke-opacity="0.3"/>',
        # Elegant tilted sword
        '<g transform="translate(114, 72) rotate(-25)">',
        '  <path d="M -42,-4.5 L 58,-3 L 76,0 L 58,3 L -42,4.5 Z"/>',
        '  <line x1="-34" y1="0" x2="62" y2="0" stroke-width="1" stroke-opacity="0.58"/>',
        '  <rect x="-45.5" y="-14" width="3.5" height="28" rx="1.6"/>',
        '  <path d="M -45.5,-3.2 L -66,-2.6 L -66,2.6 L -45.5,3.2 Z"/>',
        '  <circle cx="-71" cy="0" r="4.6"/>',
        f'  <circle cx="-71" cy="0" r="1.5" fill={yellow} stroke="none"/>',
        # Delicate drifting analgesic droplets / dust along upper sharp edge
        '  <path d="M 10,-9.5 Q 24,-14 38,-9.5" stroke-width="1" stroke-opacity="0.4" '
        'stroke-dasharray="2 3.5"/>',
        '  <circle cx="8" cy="-12" r="1.3" stroke-width="1"/>',
        f'  <circle cx="22" cy="-16.5" r="2.2" fill={accent} stroke="none"/>',
        '  <circle cx="34" cy="-11" r="1.1" stroke-width="1"/>',
        f'  <circle cx="46" cy="-17" r="1.5" fill={blue} stroke="none"/>',
        '  <circle cx="57" cy="-10.5" r="1.2" stroke-width="1"/>',
        "</g>",
        # Minimal medicine capsule resting beside blade
        '<g transform="translate(168, 106) rotate(-14)">',
        f'  <path d="M 0,-8 L 11,-8 A 8,8 0 0 1 11,8 L 0,8 Z" '
        f'fill={accent} fill-opacity="0.24" stroke="none"/>',
        '  <rect x="-19" y="-8" width="38" height="16" rx="8"/>',
        '  <line x1="0" y1="-8" x2="0" y2="8"/>',
        '  <path d="M -12,-3.8 L -5.5,-3.8" stroke-width="1.1" stroke-opacity="0.62"/>',
        "</g>",
        # Single tiny fallen dust speck on ground line
        f'<circle cx="136" cy="118" r="1.4" fill={accent} stroke="none"/>',
    ]


def _draw_spiral_treadmill(palette: MondrianPalette) -> list[str]:
    """内卷: tight inward-coiling elliptical track spiral with directional arrow and dot."""
    accent = quoteattr(palette.line_art_accent)
    blue = quoteattr(palette.accent_blue)
    cx, cy = 120.0, 74.0
    turns = 4.15
    steps = 150
    max_rx, max_ry = 60.0, 44.0
    min_rx, min_ry = 7.5, 5.5

    pts: list[str] = []
    arrow_pt: tuple[float, float] = (cx, cy)
    arrow_tan: tuple[float, float] = (1.0, 0.0)
    dot_pt: tuple[float, float] = (cx, cy)
    echo_pt: tuple[float, float] = (cx, cy)

    for i in range(steps + 1):
        t = i / steps
        theta = t * turns * 2.0 * math.pi - math.pi / 2.0
        rx = max_rx + (min_rx - max_rx) * t
        ry = max_ry + (min_ry - max_ry) * t
        x = cx + rx * math.cos(theta)
        y = cy + ry * math.sin(theta)
        pts.append(f"{_fmt(x)},{_fmt(y)}")

        if i == 22:
            echo_pt = (x, y)
        elif i == 54:
            arrow_pt = (x, y)
            # Forward derivative along spiral parameter t
            d_theta = turns * 2.0 * math.pi
            dx = (min_rx - max_rx) * math.cos(theta) - rx * math.sin(theta) * d_theta
            dy = (min_ry - max_ry) * math.sin(theta) + ry * math.cos(theta) * d_theta
            norm = math.hypot(dx, dy) or 1.0
            arrow_tan = (dx / norm, dy / norm)
        elif i == 112:
            dot_pt = (x, y)

    ax, ay = arrow_pt
    tx, ty = arrow_tan
    nx, ny = -ty, tx
    wing_len = 6.2
    wing_spread = 3.6
    w1x, w1y = ax - tx * wing_len + nx * wing_spread, ay - ty * wing_len + ny * wing_spread
    w2x, w2y = ax - tx * wing_len - nx * wing_spread, ay - ty * wing_len - ny * wing_spread

    spiral_d = "M " + pts[0] + " L " + " L ".join(pts[1:])
    arrow_d = (
        f"M {_fmt(w1x)},{_fmt(w1y)} L {_fmt(ax)},{_fmt(ay)} L {_fmt(w2x)},{_fmt(w2y)}"
    )

    return [
        # Outer stadium track reference ring
        f'<ellipse cx="{_fmt(cx)}" cy="{_fmt(cy)}" rx="72" ry="52" '
        'stroke-width="1" stroke-opacity="0.34" stroke-dasharray="3.5 5"/>',
        # Inward coiling spiral
        f'<path d="{spiral_d}"/>',
        # Subtle directional chevron riding the track
        f'<path d="{arrow_d}" stroke={accent}/>',
        # Echo runner dot on outer lap and lone runner dot trapped inside
        f'<circle cx="{_fmt(echo_pt[0])}" cy="{_fmt(echo_pt[1])}" r="2.2" '
        f'fill={blue} stroke="none"/>',
        f'<circle cx="{_fmt(dot_pt[0])}" cy="{_fmt(dot_pt[1])}" r="3.4" '
        f'fill={accent} stroke="none"/>',
        # Subtle center pivot pin
        f'<circle cx="{_fmt(cx)}" cy="{_fmt(cy)}" r="1.5" stroke-width="1"/>',
    ]


def _draw_horizontal_anchor(palette: MondrianPalette) -> list[str]:
    """躺平: calm wide horizon, minimal resting figure, and small grounded anchor beneath."""
    blue = quoteattr(palette.accent_blue)
    yellow = quoteattr(palette.accent_yellow)
    return [
        # Distant calm sun accent in upper-right negative space
        f'<circle cx="182" cy="40" r="10.5" fill={yellow} fill-opacity="0.2" '
        f'stroke={yellow} stroke-width="1.3"/>',
        # Wide calm horizon
        '<line x1="26" y1="86" x2="214" y2="86"/>',
        # Minimal resting geometric figure silhouette above horizon
        '<circle cx="72" cy="73.5" r="8"/>',
        '<path d="M 85,82 Q 108,70 132,81 L 150,65 L 170,82 L 178,82"/>',
        '<line x1="88" y1="82" x2="178" y2="82" stroke-width="1.1" stroke-opacity="0.45"/>',
        # Subtle horizontal ripple echoes below horizon
        '<line x1="42" y1="99" x2="104" y2="99" stroke-width="1" stroke-opacity="0.34"/>',
        '<line x1="138" y1="99" x2="198" y2="99" stroke-width="1" stroke-opacity="0.34"/>',
        '<line x1="62" y1="126" x2="178" y2="126" stroke-width="1" stroke-opacity="0.28"/>',
        # Small grounded anchor hanging calmly underneath center horizon
        '<line x1="120" y1="86" x2="120" y2="91" stroke-width="1.2"/>',
        '<circle cx="120" cy="94" r="3"/>',
        '<line x1="120" y1="97" x2="120" y2="119"/>',
        '<line x1="112" y1="103" x2="128" y2="103"/>',
        '<path d="M 105,112 Q 120,126 135,112"/>',
        '<path d="M 103,115 L 105,112 L 108.5,113"/>',
        '<path d="M 131.5,113 L 135,112 L 137,115"/>',
        f'<circle cx="120" cy="119.5" r="2.2" fill={blue} stroke="none"/>',
    ]


def _draw_funnel_gears(palette: MondrianPalette) -> list[str]:
    """赋能: geometric megaphone/funnel radiating concentric waves beside two clean gears."""
    accent = quoteattr(palette.line_art_accent)
    blue = quoteattr(palette.accent_blue)
    large_gear = _gear_path(62.0, 84.0, 21.0, 16.5, 8)
    small_gear = _gear_path(91.0, 52.0, 12.5, 9.2, 6)
    wave_1 = _arc_path(160.0, 70.0, 18.0, -40.0, 40.0)
    wave_2 = _arc_path(160.0, 70.0, 29.0, -44.0, 44.0)
    wave_3 = _arc_path(160.0, 70.0, 40.0, -46.0, 46.0)
    return [
        # Two clean interlocking minimal toothed gears
        f'<path d="{large_gear}"/>',
        '<circle cx="62" cy="84" r="9.5"/>',
        '<circle cx="62" cy="84" r="2.8"/>',
        f'<path d="{small_gear}"/>',
        '<circle cx="91" cy="52" r="4.8"/>',
        f'<circle cx="91" cy="52" r="2.1" fill={blue} stroke="none"/>',
        # Dashed transmission hairline into funnel
        '<line x1="84" y1="81" x2="108" y2="77" stroke-width="1.1" '
        'stroke-opacity="0.48" stroke-dasharray="2.5 3.5"/>',
        # Minimal megaphone / funnel
        '<g transform="translate(132, 74) rotate(-8)">',
        '  <path d="M -21,-5.5 L 25,-22 L 25,22 L -21,5.5 Z"/>',
        '  <ellipse cx="25" cy="0" rx="5.2" ry="22"/>',
        '  <path d="M -27,-3.8 L -21,-3.8 M -27,3.8 L -21,3.8"/>',
        '  <path d="M -9,9.5 L -14,25 L -7,26.5 L -1.5,11.5"/>',
        f'  <circle cx="25" cy="0" r="2.4" fill={accent} stroke="none"/>',
        "</g>",
        # Concentric radiating arc waves
        f'<path d="{wave_1}"/>',
        f'<path d="{wave_2}" stroke={blue} stroke-opacity="0.82"/>',
        f'<path d="{wave_3}" stroke-width="1.1" stroke-opacity="0.48" stroke-dasharray="3 4"/>',
    ]


def _draw_lens_handle(palette: MondrianPalette) -> list[str]:
    """抓手: magnifying lens framing an offset wireframe cube/handle with crosshair tick."""
    accent = quoteattr(palette.line_art_accent)
    blue = quoteattr(palette.accent_blue)
    glint_arc = _arc_path(106.0, 68.0, 32.0, -148.0, -96.0)
    return [
        # Outer magnifying lens frame and subtle inner optical arc
        '<circle cx="106" cy="68" r="38"/>',
        f'<path d="{glint_arc}" stroke-width="1.1" stroke-opacity="0.5"/>',
        # Collar and cylindrical handle
        '<g transform="translate(133, 95) rotate(42)">',
        '  <line x1="-1" y1="-3.2" x2="7" y2="-3.2"/>',
        '  <line x1="-1" y1="3.2" x2="7" y2="3.2"/>',
        '  <rect x="7" y="-5.2" width="42" height="10.4" rx="5.2"/>',
        '  <line x1="16" y1="-5.2" x2="16" y2="5.2" stroke-width="1.1" stroke-opacity="0.5"/>',
        "</g>",
        # Offset wireframe cube with crisp top grip handle inside lens
        '<g transform="translate(2, 3)">',
        # Back hidden edges (delicate dashed)
        '  <path d="M 104,48 L 104,70 M 86,78 L 104,70 L 122,78" '
        'stroke-width="1" stroke-opacity="0.42" stroke-dasharray="2.5 3"/>',
        # Front isometric cube outline
        '  <polygon points="104,48 122,57 122,78 104,87 86,78 86,57"/>',
        '  <path d="M 86,57 L 104,66 L 122,57 M 104,66 L 104,87"/>',
        # Minimal arched grip bar atop cube
        f'  <path d="M 94,52 L 94,45 L 114,45 L 114,52" stroke={blue} stroke-width="1.5"/>',
        "</g>",
        # Crisp diagonal crosshair tick across upper-right quadrant of lens
        f'<path d="M 119,50 L 129,40 M 121,42 L 127,48" stroke={accent} stroke-width="1.4"/>',
        # Subtle external framing corner tick
        f'<path d="M 60,40 L 60,30 L 70,30" stroke={blue} stroke-width="1.1" stroke-opacity="0.65"/>',
        f'<circle cx="152" cy="48" r="2" fill={accent} stroke="none"/>',
    ]


def _draw_gilded_clock(palette: MondrianPalette) -> list[str]:
    """福报: minimal clock face with hands, ribbon bow/halo arc, and radiating ticks."""
    accent = quoteattr(palette.line_art_accent)
    yellow = quoteattr(palette.accent_yellow)
    cx, cy = 120.0, 86.0
    radius = 33.0
    ticks: list[str] = []
    for hour in range(12):
        angle = math.radians(hour * 30.0 - 90.0)
        inner = radius - (5.8 if hour % 3 == 0 else 3.0)
        outer = radius - 1.2
        x1 = cx + inner * math.cos(angle)
        y1 = cy + inner * math.sin(angle)
        x2 = cx + outer * math.cos(angle)
        y2 = cy + outer * math.sin(angle)
        width_attr = ' stroke-width="1.5"' if hour % 3 == 0 else ' stroke-width="1"'
        ticks.append(
            f'<line x1="{_fmt(x1)}" y1="{_fmt(y1)}" x2="{_fmt(x2)}" y2="{_fmt(y2)}"{width_attr}/>'
        )

    # Subtle radiating halo ticks cleanly outside the halo arc
    halo_rays: list[str] = []
    for deg in (-145.0, -120.0, -90.0, -60.0, -35.0):
        rad = math.radians(deg)
        x1 = cx + 43.0 * math.cos(rad)
        y1 = 66.0 + 43.0 * math.sin(rad)
        x2 = cx + 50.0 * math.cos(rad)
        y2 = 66.0 + 50.0 * math.sin(rad)
        halo_rays.append(
            f'<line x1="{_fmt(x1)}" y1="{_fmt(y1)}" x2="{_fmt(x2)}" y2="{_fmt(y2)}" '
            f'stroke={yellow} stroke-width="1.2" stroke-opacity="0.82"/>'
        )

    halo_arc = _arc_path(cx, 66.0, 38.0, -138.0, -42.0)

    return [
        # Halo arc and radiating ticks
        f'<path d="{halo_arc}" stroke={yellow} stroke-width="1.3" stroke-opacity="0.85"/>',
        *halo_rays,
        # Delicate ribbon bow perched atop clock crown
        '<path d="M 116,49 C 102,37 90,42 94,52 C 97,59 109,55 116,51"/>',
        '<path d="M 124,49 C 138,37 150,42 146,52 C 143,59 131,55 124,51"/>',
        '<path d="M 117,53 L 108,63 M 123,53 L 132,63" stroke-width="1.1" stroke-opacity="0.55"/>',
        f'<circle cx="120" cy="50.5" r="3.4" fill={accent} fill-opacity="0.2" stroke={accent}/>',
        # Minimal circular clock face
        f'<circle cx="{_fmt(cx)}" cy="{_fmt(cy)}" r="{_fmt(radius)}"/>',
        f'<circle cx="{_fmt(cx)}" cy="{_fmt(cy)}" r="27.5" stroke-width="0.9" stroke-opacity="0.34"/>',
        *ticks,
        # Clock hands (quietly suggesting 9 o'clock overtime)
        '<line x1="120" y1="86" x2="101" y2="86" stroke-width="2"/>',
        '<line x1="120" y1="86" x2="120" y2="62"/>',
        f'<line x1="120" y1="86" x2="135" y2="99" stroke={accent} stroke-width="1"/>',
        f'<circle cx="120" cy="86" r="2.6" fill={accent} stroke="none"/>',
        # Subtle gallery base rule
        '<line x1="88" y1="126" x2="152" y2="126" stroke-width="1" stroke-opacity="0.3"/>',
    ]


def _draw_mask_heart(palette: MondrianPalette) -> list[str]:
    """情绪价值: split curved mask silhouette beside a geometric heart suspended on a thread."""
    accent = quoteattr(palette.line_art_accent)
    blue = quoteattr(palette.accent_blue)
    return [
        # Minimalist ceiling support tick & vertical thread
        '<line x1="156" y1="22" x2="184" y2="22" stroke-width="1.1" stroke-opacity="0.5"/>',
        '<line x1="170" y1="22" x2="170" y2="68" stroke-width="1.1" stroke-opacity="0.72"/>',
        # Split curved mask silhouette
        f'<path d="M 90,36 C 72,36 60,55 62,82 C 64,102 76,115 90,118 '
        f'C 84,96 96,62 90,36 Z" fill={blue} fill-opacity="0.1" stroke="none"/>',
        '<path d="M 90,36 C 110,36 122,55 120,82 C 118,102 104,115 90,118 '
        'C 76,115 64,102 62,82 C 60,55 72,36 90,36 Z"/>',
        # Gentle S-curve dividing seam
        '<path d="M 90,36 C 96,62 84,96 90,118" stroke-width="1.2" stroke-opacity="0.72"/>',
        # Quiet side (left): flat closed eye and subdued curve
        '<line x1="70" y1="69" x2="81" y2="69"/>',
        '<path d="M 74,97 Q 81,93 87,96" stroke-width="1.3"/>',
        # Smiling side (right): graceful arched eye and polite smile
        '<path d="M 98,70 Q 104,63 110,70"/>',
        '<path d="M 94,95 Q 102,102 110,94"/>',
        # Small geometric diamond-heart suspended on thread
        f'<polygon points="170,68 180,58 190,68 170,96 150,68 160,58" '
        f'fill={accent} fill-opacity="0.12" stroke={accent}/>',
        '<path d="M 150,68 L 190,68 M 160,58 L 170,96 L 180,58" '
        f'stroke={accent} stroke-width="0.9" stroke-opacity="0.48"/>',
        f'<circle cx="170" cy="68" r="2.1" fill={accent} stroke="none"/>',
        # Restrained ground line
        '<line x1="48" y1="128" x2="192" y2="128" stroke-width="1" stroke-opacity="0.28"/>',
    ]


def _draw_empty_box(palette: MondrianPalette) -> list[str]:
    """断舍离: open isometric box with minimal square, circle, and triangle drifting upward."""
    accent = quoteattr(palette.line_art_accent)
    blue = quoteattr(palette.accent_blue)
    yellow = quoteattr(palette.accent_yellow)
    return [
        # Floating geometric shapes drifting gently upward out of open box
        f'<circle cx="92" cy="31" r="7" stroke={blue} fill={blue} fill-opacity="0.1"/>',
        '<g transform="translate(126, 22) rotate(18)">',
        f'  <rect x="-6.5" y="-6.5" width="13" height="13" stroke={yellow}/>',
        "</g>",
        f'<polygon points="150,27 158,41 142,41" stroke={accent}/>',
        # Airy dashed rising guide trails
        '<line x1="97" y1="42" x2="103" y2="62" stroke-width="1" '
        'stroke-opacity="0.38" stroke-dasharray="2 4"/>',
        '<line x1="124" y1="34" x2="122" y2="56" stroke-width="1" '
        'stroke-opacity="0.38" stroke-dasharray="2 4"/>',
        '<line x1="146" y1="46" x2="140" y2="64" stroke-width="1" '
        'stroke-opacity="0.38" stroke-dasharray="2 4"/>',
        # Hidden inner vertical back edge
        '<line x1="120" y1="56" x2="120" y2="92" stroke-width="1" '
        'stroke-opacity="0.34" stroke-dasharray="2.5 3.5"/>',
        # Main open isometric cube body
        '<polygon points="120,56 156,74 156,110 120,128 84,110 84,74"/>',
        '<path d="M 84,74 L 120,92 L 156,74 M 120,92 L 120,128"/>',
        # Folded-open flaps
        '<path d="M 84,74 L 68,85 L 104,103 L 120,92"/>',
        '<path d="M 156,74 L 172,85 L 136,103 L 120,92"/>',
        '<path d="M 84,74 L 74,58 L 110,40 L 120,56"/>',
        '<path d="M 156,74 L 166,58 L 130,40 L 120,56"/>',
        f'<circle cx="110" cy="22" r="1.6" fill={accent} stroke="none"/>',
    ]


def _draw_floating_circle(palette: MondrianPalette) -> list[str]:
    """佛系: serene open ensō-style circular arc above two calm wavy lines and a stone dot."""
    yellow = quoteattr(palette.accent_yellow)
    blue = quoteattr(palette.accent_blue)
    enso_outer = _arc_path(120.0, 58.0, 34.0, 48.0, 368.0)
    enso_inner = _arc_path(119.0, 57.5, 30.2, 62.0, 350.0)
    return [
        # Serene open ensō arc with whisper-light inner echo
        f'<path d="{enso_outer}" stroke-width="2.1"/>',
        f'<path d="{enso_inner}" stroke-width="0.9" stroke-opacity="0.38"/>',
        # Quiet accent dot nestled inside the opening gap
        f'<circle cx="148" cy="77" r="2.8" fill={yellow} stroke="none"/>',
        # Tiny grounded pebble / stone dot hovering just above water ripples
        f'<ellipse cx="120" cy="103" rx="4.2" ry="2.2" fill={blue} fill-opacity="0.24" stroke={blue}/>',
        '<circle cx="132" cy="104.5" r="1.4" stroke-width="1" stroke-opacity="0.65"/>',
        # Two calm horizontal wavy lines
        '<path d="M 40,115 Q 60,110 80,115 T 120,115 T 160,115 T 200,115" '
        'stroke-width="1.35" stroke-opacity="0.82"/>',
        '<path d="M 68,125 Q 81,121 94,125 T 120,125 T 146,125 T 172,125" '
        'stroke-width="1.1" stroke-opacity="0.45"/>',
    ]


def _draw_cracked_crystal(palette: MondrianPalette) -> list[str]:
    """精致穷: faceted diamond/crystal perched atop a thin zig-zag receipt and coin stack."""
    accent = quoteattr(palette.line_art_accent)
    yellow = quoteattr(palette.accent_yellow)
    blue = quoteattr(palette.accent_blue)
    return [
        # Small sparkle crosshair by crown
        f'<path d="M 78,29 L 78,39 M 73,34 L 83,34" stroke={yellow} stroke-width="1.2"/>',
        f'<circle cx="164" cy="36" r="1.7" fill={blue} stroke="none"/>',
        # Faceted diamond outline
        '<polygon points="98,32 142,32 156,50 120,86 84,50"/>',
        '<line x1="84" y1="50" x2="156" y2="50"/>',
        '<path d="M 98,32 L 106,50 L 120,32 L 134,50 L 142,32"/>',
        '<path d="M 106,50 L 120,86 L 134,50"/>',
        # Delicate hairline crack inside right facet
        f'<path d="M 135,51 L 129,60 L 133,66 L 125,74" stroke={accent} stroke-width="1.35"/>',
        # Thin zig-zag receipt perched directly below crystal tip
        '<path d="M 96,91 L 102,88 L 108,91 L 114,88 L 120,91 L 126,88 '
        'L 132,91 L 138,88 L 144,91 L 144,127 L 138,130 L 132,127 '
        'L 126,130 L 120,127 L 114,130 L 108,127 L 102,130 L 96,127 Z"/>',
        '<line x1="104" y1="101" x2="136" y2="101" stroke-width="1" '
        'stroke-opacity="0.5" stroke-dasharray="10 4 4 2"/>',
        '<line x1="104" y1="109" x2="136" y2="109" stroke-width="1" '
        'stroke-opacity="0.5" stroke-dasharray="13 3 3 1"/>',
        '<line x1="104" y1="117" x2="136" y2="117" stroke-width="1" '
        'stroke-opacity="0.5" stroke-dasharray="8 6 5 1"/>',
        # Thin dwindling coin stack resting to the right
        '<ellipse cx="168" cy="127" rx="10" ry="3"/>',
        '<ellipse cx="168" cy="122" rx="10" ry="3"/>',
        '<ellipse cx="168" cy="117" rx="10" ry="3"/>',
        f'<line x1="158" y1="117" x2="158" y2="127" stroke-width="1"/>',
        f'<line x1="178" y1="117" x2="178" y2="127" stroke-width="1"/>',
        '<line x1="48" y1="130" x2="192" y2="130" stroke-width="1" stroke-opacity="0.28"/>',
    ]


def _draw_loose_knot(palette: MondrianPalette) -> list[str]:
    """松弛感: smooth single-curve untied ribbon loop unwinding into a breathing wave and dot."""
    accent = quoteattr(palette.line_art_accent)
    blue = quoteattr(palette.accent_blue)
    yellow = quoteattr(palette.accent_yellow)
    return [
        # Graceful continuous single-curve untied ribbon loop unwinding rightward
        '<path d="M 28,88 C 52,88 76,78 92,56 C 104,39 84,28 70,44 '
        'C 54,62 66,94 94,94 C 118,94 128,68 150,68 '
        'C 168,68 176,84 196,80" stroke-width="1.8"/>',
        # Soft whisper echo along loop curve for silk delicacy
        '<path d="M 73,48 C 60,64 70,90 95,90 C 115,90 124,72 146,72" '
        'stroke-width="0.95" stroke-opacity="0.34"/>',
        # Gentle secondary untied tail drifting downward-left
        f'<path d="M 92,94 C 86,108 70,114 54,112" stroke={blue} '
        'stroke-width="1.35" stroke-opacity="0.72"/>',
        # Floating breathing dot & tiny companion speck
        f'<circle cx="204" cy="60" r="3.2" fill={accent} stroke="none"/>',
        f'<circle cx="186" cy="48" r="1.7" fill={yellow} stroke="none"/>',
        '<circle cx="42" cy="64" r="1.4" stroke-width="1" stroke-opacity="0.5"/>',
    ]


def _draw_abstract(
    palette: MondrianPalette,
    *,
    word: str,
    critical_core: str,
    explanation: str,
    seed: int | None,
) -> list[str]:
    """Deterministic minimal Bauhaus/editorial fallback composition."""
    if seed is not None:
        rng_seed = seed
    else:
        payload = f"{word}|{critical_core}|{explanation}".encode("utf-8")
        digest = hashlib.sha256(payload).digest()
        rng_seed = int.from_bytes(digest[:8], "big")

    rng = random.Random(rng_seed)
    accents = [palette.line_art_accent, palette.accent_blue, palette.accent_yellow]
    rng.shuffle(accents)
    primary_accent = quoteattr(accents[0])
    secondary_accent = quoteattr(accents[1])

    # Intersecting hairline axes
    axis_y = rng.uniform(72.0, 96.0)
    axis_x = rng.uniform(96.0, 144.0)
    axis_left = rng.uniform(30.0, 48.0)
    axis_right = rng.uniform(192.0, 210.0)
    axis_top = rng.uniform(20.0, 32.0)
    axis_bottom = rng.uniform(118.0, 130.0)

    # Balanced fulcrum triangle resting on horizontal axis
    tri_cx = axis_x + rng.choice((-1.0, 1.0)) * rng.uniform(16.0, 34.0)
    tri_cx = max(62.0, min(178.0, tri_cx))
    tri_half_w = rng.uniform(12.0, 20.0)
    tri_h = rng.uniform(18.0, 30.0)
    tri_apex_y = axis_y - tri_h if rng.random() < 0.72 else axis_y + tri_h

    # Offset concentric circle pair on opposite quadrant
    circle_cx = 240.0 - tri_cx + rng.uniform(-14.0, 14.0)
    circle_cx = max(56.0, min(184.0, circle_cx))
    circle_cy = rng.uniform(48.0, 74.0)
    outer_r = rng.uniform(20.0, 30.0)
    inner_r = outer_r * rng.uniform(0.46, 0.66)
    inner_dx = rng.uniform(-5.5, 5.5)
    inner_dy = rng.uniform(-4.5, 4.5)

    # Floating arc
    arc_cx = rng.uniform(88.0, 152.0)
    arc_cy = rng.uniform(52.0, 88.0)
    arc_r = rng.uniform(32.0, 44.0)
    arc_start = rng.uniform(-160.0, -30.0)
    arc_sweep = rng.uniform(75.0, 135.0)
    arc_d = _arc_path(arc_cx, arc_cy, arc_r, arc_start, arc_start + arc_sweep)

    # Small floating Mondrian frame square
    sq_size = rng.uniform(10.0, 17.0)
    sq_x = rng.uniform(38.0, 184.0)
    sq_y = rng.uniform(26.0, 108.0)

    # Dashed tension line connecting circle center to fulcrum apex
    dot1_x = tri_cx
    dot1_y = tri_apex_y
    dot2_x = circle_cx + inner_dx
    dot2_y = circle_cy + inner_dy

    return [
        # Hairline intersecting axes
        f'<line x1="{_fmt(axis_left)}" y1="{_fmt(axis_y)}" '
        f'x2="{_fmt(axis_right)}" y2="{_fmt(axis_y)}" stroke-width="1" stroke-opacity="0.45"/>',
        f'<line x1="{_fmt(axis_x)}" y1="{_fmt(axis_top)}" '
        f'x2="{_fmt(axis_x)}" y2="{_fmt(axis_bottom)}" stroke-width="1" stroke-opacity="0.4"/>',
        # Dashed tension line linking geometry
        f'<line x1="{_fmt(dot1_x)}" y1="{_fmt(dot1_y)}" '
        f'x2="{_fmt(dot2_x)}" y2="{_fmt(dot2_y)}" '
        'stroke-width="1" stroke-opacity="0.52" stroke-dasharray="3 4"/>',
        # Floating arc
        f'<path d="{arc_d}" stroke={secondary_accent} stroke-width="1.4" stroke-opacity="0.82"/>',
        # Offset concentric circles
        f'<circle cx="{_fmt(circle_cx)}" cy="{_fmt(circle_cy)}" r="{_fmt(outer_r)}"/>',
        f'<circle cx="{_fmt(circle_cx + inner_dx)}" cy="{_fmt(circle_cy + inner_dy)}" '
        f'r="{_fmt(inner_r)}" stroke-width="1.1" stroke-opacity="0.6" stroke-dasharray="2.5 3.5"/>',
        # Balanced fulcrum triangle
        f'<polygon points="{_fmt(tri_cx - tri_half_w)},{_fmt(axis_y)} '
        f'{_fmt(tri_cx + tri_half_w)},{_fmt(axis_y)} {_fmt(tri_cx)},{_fmt(tri_apex_y)}"/>',
        # Small open structural square
        f'<rect x="{_fmt(sq_x - sq_size * 0.5)}" y="{_fmt(sq_y - sq_size * 0.5)}" '
        f'width="{_fmt(sq_size)}" height="{_fmt(sq_size)}" stroke-width="1.2" stroke-opacity="0.72"/>',
        # Restrained accent dots
        f'<circle cx="{_fmt(dot1_x)}" cy="{_fmt(dot1_y)}" r="2.8" '
        f'fill={primary_accent} stroke="none"/>',
        f'<circle cx="{_fmt(dot2_x)}" cy="{_fmt(dot2_y)}" r="2.1" '
        f'fill={secondary_accent} stroke="none"/>',
    ]


_MOTIF_DRAWERS: dict[str, Callable[[MondrianPalette], list[str]]] = {
    "sword_painkiller": _draw_sword_painkiller,
    "spiral_treadmill": _draw_spiral_treadmill,
    "horizontal_anchor": _draw_horizontal_anchor,
    "funnel_gears": _draw_funnel_gears,
    "lens_handle": _draw_lens_handle,
    "gilded_clock": _draw_gilded_clock,
    "mask_heart": _draw_mask_heart,
    "empty_box": _draw_empty_box,
    "floating_circle": _draw_floating_circle,
    "cracked_crystal": _draw_cracked_crystal,
    "loose_knot": _draw_loose_knot,
}


def render_line_art_svg(
    bounds: Rect,
    palette: MondrianPalette,
    *,
    motif: str = "auto",
    critical_core: str = "",
    explanation: str = "",
    word: str = "",
    seed: int | None = None,
) -> str:
    """Render minimalist SVG line art scaled uniformly inside ``bounds``."""
    resolved = select_motif(motif, critical_core=critical_core, explanation=explanation, word=word)
    if resolved in _MOTIF_DRAWERS:
        primitives = _MOTIF_DRAWERS[resolved](palette)
    else:
        primitives = _draw_abstract(
            palette,
            word=word,
            critical_core=critical_core,
            explanation=explanation,
            seed=seed,
        )

    scale = min(bounds.width / _VIEW_WIDTH, bounds.height / _VIEW_HEIGHT)
    tx = bounds.x + (bounds.width - _VIEW_WIDTH * scale) / 2.0
    ty = bounds.y + (bounds.height - _VIEW_HEIGHT * scale) / 2.0
    transform = f"translate({_fmt(tx)}, {_fmt(ty)}) scale({scale:.4f})"

    body = "\n".join(f"  {line}" for line in primitives)
    return (
        f'<g id="layer-line-art" data-motif={quoteattr(resolved)} '
        f'transform={quoteattr(transform)} fill="none" '
        f'stroke={quoteattr(palette.line_art_stroke)} '
        f'stroke-width="{_fmt(_STROKE_WIDTH)}" '
        f'stroke-linecap="round" stroke-linejoin="round">\n'
        f"{body}\n"
        f"</g>"
    )
