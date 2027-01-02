#!/usr/bin/env python3
"""
Assemble modular src/ files into a completely self-contained single-file index.html.
Zero external runtime dependencies.
"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "constants.js",
    "engine.js",
    "renderer.js",
    "controls.js",
    "dashboard.js",
    "app.js",
]


def build():
    template_path = SRC / "template.html"
    styles_path = SRC / "styles.css"

    if not template_path.exists():
        print(f"ERROR: Missing {template_path}", file=sys.stderr)
        sys.exit(1)
    if not styles_path.exists():
        print(f"ERROR: Missing {styles_path}", file=sys.stderr)
        sys.exit(1)

    template = template_path.read_text(encoding="utf-8")
    styles = styles_path.read_text(encoding="utf-8")

    js_chunks = []
    for name in JS_ORDER:
        p = SRC / name
        if p.exists():
            content = p.read_text(encoding="utf-8").strip()
            if content:
                js_chunks.append(f"// ===== {name} =====\n{content}")

    combined_js = "\n\n".join(js_chunks)

    if "/*__INLINE_STYLES__*/" not in template:
        print("ERROR: template.html missing /*__INLINE_STYLES__*/ placeholder", file=sys.stderr)
        sys.exit(1)
    if "/*__INLINE_SCRIPTS__*/" not in template:
        print("ERROR: template.html missing /*__INLINE_SCRIPTS__*/ placeholder", file=sys.stderr)
        sys.exit(1)

    html = template.replace("/*__INLINE_STYLES__*/", styles).replace(
        "/*__INLINE_SCRIPTS__*/", combined_js
    )

    OUT.write_text(html, encoding="utf-8")
    print(f"Built {OUT} ({len(html):,} chars, modules: {[n for n in JS_ORDER if (SRC / n).exists()]})")


if __name__ == "__main__":
    build()
