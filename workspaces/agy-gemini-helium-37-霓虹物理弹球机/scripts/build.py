#!/usr/bin/env python3
"""Bundle modular src/ files into a completely self-contained single-file index.html."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "table.js",
    "physics.js",
    "audio.js",
    "renderer.js",
    "game.js",
]


def build() -> None:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")

    js_parts = []
    for name in JS_ORDER:
        path = SRC / name
        if not path.exists():
            print(f"[build] Missing module: {path}", file=sys.stderr)
            sys.exit(1)
        code = path.read_text(encoding="utf-8")
        # Guard against accidental </script> inside JS source
        if "</script>" in code.lower():
            raise ValueError(f"Unsafe </script> sequence found in {name}")
        js_parts.append(f"// === {name} ===\n{code}")

    bundle_js = "\n\n".join(js_parts)

    html = template.replace("/*__INLINE_CSS__*/", css).replace(
        "/*__INLINE_JS__*/", bundle_js
    )

    OUT.write_text(html, encoding="utf-8")
    print(f"[build] Wrote {OUT} ({len(html.encode('utf-8'))} bytes)")


if __name__ == "__main__":
    build()
