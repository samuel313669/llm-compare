#!/usr/bin/env python3
"""Assemble modular src/ files into a completely self-contained single-file index.html."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "utils.js",
    "formula_parser.js",
    "formula_eval.js",
    "formula_engine.js",
    "format.js",
    "csv_storage.js",
    "demo.js",
    "state.js",
    "grid.js",
    "main.js",
]


def build() -> None:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")

    js_parts = []
    for name in JS_ORDER:
        path = SRC / name
        if path.exists():
            code = path.read_text(encoding="utf-8").strip()
            js_parts.append(f"// ===== {name} =====\n{code}")

    bundle_js = (
        "(function () {\n"
        "  'use strict';\n"
        "  const MS = {};\n\n"
        + "\n\n".join(js_parts)
        + "\n})();\n"
    )

    html = template.replace("/* __INLINE_CSS__ */", css).replace(
        "// __INLINE_JS__", bundle_js
    )
    OUT.write_text(html, encoding="utf-8")
    print(f"Built {OUT} ({len(html):,} bytes, {len(js_parts)} JS modules)")


if __name__ == "__main__":
    build()
