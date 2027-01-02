"""Build script that bundles src/ assets into a completely self-contained index.html."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"

JS_ORDER = [
    "grid.js",
    "algorithms.js",
    "mazes.js",
    "renderer.js",
    "app.js",
]

CSS_MARKER = "/*__INLINE_CSS__*/"
JS_MARKER = "/*__INLINE_JS__*/"


def build():
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")

    js_parts = []
    for name in JS_ORDER:
        path = SRC / name
        if not path.exists():
            raise FileNotFoundError(f"Missing JS module: {path}")
        code = path.read_text(encoding="utf-8").strip()
        js_parts.append(f"/* === {name} === */\n{code}")
    combined_js = "\n\n".join(js_parts)

    # Guard against accidental </script> sequence inside inline JS
    safe_js = combined_js.replace("</script", "<\\/script")

    if CSS_MARKER not in template:
        raise ValueError(f"Missing CSS marker {CSS_MARKER} in template.html")
    if JS_MARKER not in template:
        raise ValueError(f"Missing JS marker {JS_MARKER} in template.html")

    output = template.replace(CSS_MARKER, css, 1).replace(JS_MARKER, safe_js, 1)

    # Verify zero external resource links remain
    external_patterns = [
        r'<script[^>]+src\s*=',
        r'<link[^>]+href\s*=\s*["\']https?://',
        r'url\(\s*["\']?https?://',
        r'@import\s+',
    ]
    for pat in external_patterns:
        if re.search(pat, output, flags=re.IGNORECASE):
            raise RuntimeError(f"External dependency detected matching pattern: {pat}")

    out_path = ROOT / "index.html"
    out_path.write_text(output, encoding="utf-8")
    print(f"Built {out_path} ({len(output):,} chars, {out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    try:
        build()
    except Exception as exc:
        print(f"BUILD FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
