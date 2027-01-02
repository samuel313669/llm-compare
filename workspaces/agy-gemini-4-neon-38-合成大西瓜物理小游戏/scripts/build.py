#!/usr/bin/env python3
"""
Builds the completely self-contained single-file `index.html` from modular files in `src/`.
Zero external dependencies, offline-ready.
"""

from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
OUT_FILE = ROOT / "index.html"

JS_ORDER = [
    "fruits.js",
    "renderer.js",
    "physics.js",
    "audio.js",
    "vfx.js",
    "game.js",
]

DEFAULT_TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>合成大西瓜 · Suika Merge</title>
  <style>
/*__INLINE_CSS__*/
  </style>
</head>
<body>
  <div id="app"></div>
  <script>
/*__INLINE_JS__*/
  </script>
</body>
</html>
"""


def build() -> Path:
    template_path = SRC_DIR / "template.html"
    css_path = SRC_DIR / "styles.css"

    template = template_path.read_text(encoding="utf-8") if template_path.exists() else DEFAULT_TEMPLATE
    css = css_path.read_text(encoding="utf-8") if css_path.exists() else ""

    js_chunks = []
    for fname in JS_ORDER:
        p = SRC_DIR / fname
        if p.exists():
            content = p.read_text(encoding="utf-8")
            js_chunks.append(f"// ===== {fname} =====\n{content}")

    bundled_js = "\n\n".join(js_chunks)

    html = template.replace("/*__INLINE_CSS__*/", css).replace("/*__INLINE_JS__*/", bundled_js)

    # Guard against accidental external asset references
    forbidden = re.findall(r'(?:src|href)\s*=\s*["\']https?://', html, flags=re.IGNORECASE)
    if forbidden:
        raise RuntimeError(f"External URL references detected in bundled HTML: {forbidden}")

    OUT_FILE.write_text(html, encoding="utf-8")
    print(f"Built self-contained {OUT_FILE} ({OUT_FILE.stat().st_size:,} bytes, {len(js_chunks)} JS modules)")
    return OUT_FILE


if __name__ == "__main__":
    build()
