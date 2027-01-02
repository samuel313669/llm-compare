"""Assemble standalone single-file index.html from modular src/ files."""

from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"


def read_text(path: Path) -> str:
    if not path.exists():
        raise FileNotFoundError(f"Missing required source file: {path}")
    return path.read_text(encoding="utf-8")


def build() -> Path:
    template = read_text(SRC / "template.html")
    styles = read_text(SRC / "styles.css")
    math_js = read_text(SRC / "math.js")
    presets_js = read_text(SRC / "presets.js")
    renderer_js = read_text(SRC / "renderer.js")
    app_js = read_text(SRC / "app.js")

    html = (
        template.replace("/*__INLINE_STYLES__*/", styles)
        .replace("/*__INLINE_MATH_JS__*/", math_js)
        .replace("/*__INLINE_PRESETS_JS__*/", presets_js)
        .replace("/*__INLINE_RENDERER_JS__*/", renderer_js)
        .replace("/*__INLINE_APP_JS__*/", app_js)
    )

    for marker in (
        "/*__INLINE_STYLES__*/",
        "/*__INLINE_MATH_JS__*/",
        "/*__INLINE_PRESETS_JS__*/",
        "/*__INLINE_RENDERER_JS__*/",
        "/*__INLINE_APP_JS__*/",
    ):
        if marker in html:
            raise RuntimeError(f"Unreplaced template placeholder: {marker}")

    OUT.write_text(html, encoding="utf-8")
    return OUT


if __name__ == "__main__":
    try:
        out_path = build()
        size_kb = out_path.stat().st_size / 1024
        print(f"Built standalone {out_path} ({size_kb:.1f} KB)")
    except Exception as exc:
        print(f"BUILD FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
