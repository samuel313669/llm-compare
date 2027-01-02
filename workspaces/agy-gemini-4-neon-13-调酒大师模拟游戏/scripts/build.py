#!/usr/bin/env python3
"""Assemble modular src/ files into the single standalone index.html deliverable."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "recipes.js",
    "scoring.js",
    "svg_assets.js",
    "audio.js",
    "physics.js",
    "app.js",
]


def build(include_missing_placeholders: bool = False) -> Path:
    template_path = SRC / "template.html"
    if not template_path.exists():
        raise FileNotFoundError(f"Missing template: {template_path}")

    html = template_path.read_text(encoding="utf-8")

    css_path = SRC / "styles.css"
    css_text = css_path.read_text(encoding="utf-8") if css_path.exists() else ""

    js_blocks = []
    for name in JS_ORDER:
        p = SRC / name
        if p.exists():
            content = p.read_text(encoding="utf-8").strip()
            js_blocks.append(f"// ===== {name} =====\n{content}")
        elif not include_missing_placeholders:
            raise FileNotFoundError(f"Missing JS module: {p}")

    combined_js = "\n\n".join(js_blocks)

    if "/*__INLINE_CSS__*/" not in html or "/*__INLINE_JS__*/" not in html:
        raise ValueError("Template must contain /*__INLINE_CSS__*/ and /*__INLINE_JS__*/ markers.")

    out_html = html.replace("/*__INLINE_CSS__*/", css_text).replace("/*__INLINE_JS__*/", combined_js)
    OUT.write_text(out_html, encoding="utf-8")
    return OUT


if __name__ == "__main__":
    allow_partial = "--partial" in sys.argv
    out_file = build(include_missing_placeholders=allow_partial)
    size_kb = out_file.stat().st_size / 1024
    print(f"Built {out_file.name} ({size_kb:.1f} KB)")
