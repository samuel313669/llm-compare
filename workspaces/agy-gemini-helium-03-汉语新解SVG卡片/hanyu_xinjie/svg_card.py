"""SVG 1.1 card composer implementing (SVG-Card 解释) from docs/plan.md."""

from __future__ import annotations

from html import escape
from xml.sax.saxutils import quoteattr

from .geometry import generate_mondrian_geometry, render_accents_svg, render_background_svg
from .layout import CardLayout, FittedText, compute_card_layout
from .line_art import render_line_art_svg
from .models import CardConfig, CardData


def _render_text_block(
    block: FittedText,
    *,
    element_id: str,
    fill: str,
    font_family: str,
    font_weight: str = "400",
    letter_spacing: float = 0.0,
    font_style: str = "normal",
    opacity: float = 1.0,
) -> str:
    """Render a FittedText block as a crisp multi-tspan SVG <text> element."""
    attrs = [
        f"id={quoteattr(element_id)}",
        f'x="{block.x:g}"',
        f'y="{block.baseline_y:g}"',
        f"text-anchor={quoteattr(block.anchor)}",
        f"fill={quoteattr(fill)}",
        f"font-family={quoteattr(font_family)}",
        f'font-size="{block.font_size}"',
        f"font-weight={quoteattr(font_weight)}",
    ]
    if font_style != "normal":
        attrs.append(f"font-style={quoteattr(font_style)}")
    if letter_spacing > 0:
        attrs.append(f'letter-spacing="{letter_spacing:g}"')
    if opacity < 1.0:
        attrs.append(f'opacity="{opacity:g}"')

    if len(block.lines) == 1:
        content = escape(block.lines[0], quote=False)
        return f"    <text {' '.join(attrs)}>{content}</text>"

    # Emit one <text> element per wrapped line with explicit absolute y coordinates.
    # This renders identically across browsers, Qt/QSvgRenderer, Cairo, and design tools
    # (unlike <tspan dy="..."> which some static SVG renderers ignore).
    line_nodes: list[str] = []
    for index, line in enumerate(block.lines):
        line_y = round(block.baseline_y + index * block.line_height, 2)
        line_attrs = [
            f"id={quoteattr(f'{element_id}-line-{index}')}",
            f'x="{block.x:g}"',
            f'y="{line_y:g}"',
            f"text-anchor={quoteattr(block.anchor)}",
            f"fill={quoteattr(fill)}",
            f"font-family={quoteattr(font_family)}",
            f'font-size="{block.font_size}"',
            f"font-weight={quoteattr(font_weight)}",
        ]
        if font_style != "normal":
            line_attrs.append(f"font-style={quoteattr(font_style)}")
        if letter_spacing > 0:
            line_attrs.append(f'letter-spacing="{letter_spacing:g}"')
        if opacity < 1.0:
            line_attrs.append(f'opacity="{opacity:g}"')
        line_nodes.append(f"      <text {' '.join(line_attrs)}>{escape(line, quote=False)}</text>")

    group_attrs = [
        f"id={quoteattr(element_id)}",
        f"font-family={quoteattr(font_family)}",
        f'font-size="{block.font_size}"',
    ]
    joined = "\n".join(line_nodes)
    return f"    <g {' '.join(group_attrs)}>\n{joined}\n    </g>"


def _render_divider(coords: tuple[float, float, float, float], *, stroke: str, stroke_width: float, opacity: float = 1.0, element_id: str) -> str:
    x1, y1, x2, y2 = coords
    return (
        f'    <line id={quoteattr(element_id)} '
        f'x1="{x1:g}" y1="{y1:g}" x2="{x2:g}" y2="{y2:g}" '
        f"stroke={quoteattr(stroke)} stroke-width=\"{stroke_width:g}\" "
        f'stroke-linecap="round" opacity="{opacity:g}" />'
    )


def render_svg_card(
    card: CardData,
    config: CardConfig | None = None,
    *,
    layout: CardLayout | None = None,
) -> str:
    """Render a complete 400x600 Mondrian-styled 汉语新解 SVG card."""
    cfg = config or CardConfig()
    palette = cfg.palette
    resolved_layout = layout or compute_card_layout(card, cfg)

    seed_text = f"{card.word}:{card.critical_core}"
    geometry_layer = generate_mondrian_geometry(cfg, seed_text=seed_text)
    bg_svg = render_background_svg(geometry_layer)
    accents_svg = render_accents_svg(geometry_layer)
    line_art_svg = render_line_art_svg(
        resolved_layout.line_art_bounds,
        palette,
        motif=card.motif,
        critical_core=card.critical_core,
        explanation=card.explanation,
        word=card.word,
        seed=geometry_layer.seed,
    )

    title_svg = _render_text_block(
        resolved_layout.title,
        element_id="card-title",
        fill=palette.text_primary,
        font_family=cfg.title_font_family,
        font_weight="600",
        letter_spacing=6.0 if cfg.width >= 360 else 2.0,
    )
    header_div_svg = _render_divider(
        resolved_layout.header_divider,
        element_id="divider-header",
        stroke=palette.divider,
        stroke_width=1.0,
        opacity=0.65,
    )
    word_svg = _render_text_block(
        resolved_layout.word,
        element_id="card-word",
        fill=palette.text_primary,
        font_family=cfg.body_font_family,
        font_weight="700",
        letter_spacing=2.0 if len(card.word) <= 4 else 0.5,
    )
    en_svg = _render_text_block(
        resolved_layout.english,
        element_id="card-english",
        fill=palette.text_secondary,
        font_family=cfg.latin_font_family,
        font_style="italic",
        letter_spacing=0.4,
    )
    ja_svg = _render_text_block(
        resolved_layout.japanese,
        element_id="card-japanese",
        fill=palette.text_muted,
        font_family=cfg.body_font_family,
        letter_spacing=0.4,
    )
    mid_div_svg = _render_divider(
        resolved_layout.mid_divider,
        element_id="divider-mid",
        stroke=palette.accent_red,
        stroke_width=1.4,
        opacity=0.85,
    )
    exp_bar_svg = ""
    if resolved_layout.explanation_bar is not None:
        bx, by1, by2 = resolved_layout.explanation_bar
        exp_bar_svg = (
            f'    <line id="explanation-accent-bar" x1="{bx:g}" y1="{by1:g}" '
            f'x2="{bx:g}" y2="{by2:g}" stroke={quoteattr(palette.accent_blue)} '
            f'stroke-width="2" stroke-linecap="round" opacity="0.72" />\n'
        )
    exp_svg = _render_text_block(
        resolved_layout.explanation,
        element_id="card-explanation",
        fill=palette.text_primary,
        font_family=cfg.body_font_family,
        font_weight="500",
        letter_spacing=0.3,
    )
    summary_div_svg = _render_divider(
        resolved_layout.summary_divider,
        element_id="divider-summary",
        stroke=palette.divider,
        stroke_width=0.9,
        opacity=0.5,
    )
    summary_svg = _render_text_block(
        resolved_layout.summary,
        element_id="card-summary",
        fill=palette.text_muted,
        font_family=cfg.body_font_family,
        letter_spacing=0.6,
    )

    svg_title = escape(f"{cfg.title} · {card.word}", quote=False)
    svg_desc = escape(f"{card.word}（{card.english} / {card.japanese}）：{card.explanation}", quote=False)

    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" '
        f'width="{cfg.width}" height="{cfg.height}" '
        f'viewBox="0 0 {cfg.width} {cfg.height}" '
        f'role="img" aria-labelledby="svg-title svg-desc" '
        f'data-theme={quoteattr(cfg.theme)} data-seed="{geometry_layer.seed}">\n'
        f"  <title id=\"svg-title\">{svg_title}</title>\n"
        f"  <desc id=\"svg-desc\">{svg_desc}</desc>\n"
        f"{bg_svg}\n"
        f"{accents_svg}\n"
        f'  <g id="layer-typography">\n'
        f"{title_svg}\n"
        f"{header_div_svg}\n"
        f"{word_svg}\n"
        f"{en_svg}\n"
        f"{ja_svg}\n"
        f"{mid_div_svg}\n"
        f"{exp_bar_svg}"
        f"{exp_svg}\n"
        f"  </g>\n"
        f"{line_art_svg}\n"
        f'  <g id="layer-summary">\n'
        f"{summary_div_svg}\n"
        f"{summary_svg}\n"
        f"  </g>\n"
        f"</svg>\n"
    )
