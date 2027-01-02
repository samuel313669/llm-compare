"""Build script that bundles src/ modules into a single self-contained index.html."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "pieces.js",
    "audio.js",
    "engine.js",
    "ai.js",
    "ui.js",
]


def build(include_missing: bool = False) -> Path:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css_path = SRC / "styles.css"
    css = css_path.read_text(encoding="utf-8") if css_path.exists() else ""

    js_parts = []
    for name in JS_ORDER:
        path = SRC / name
        if path.exists():
            content = path.read_text(encoding="utf-8").strip()
            js_parts.append(f"/* === {name} === */\n{content}")
        elif not include_missing:
            raise FileNotFoundError(f"Missing required source file: {path}")

    bundled_js = "\n\n".join(js_parts)

    html = template.replace("/* __INLINE_CSS__ */", css)
    html = html.replace("/* __INLINE_JS__ */", bundled_js)

    if "/* __INLINE_CSS__ */" in html or "/* __INLINE_JS__ */" in html:
        raise RuntimeError("Template placeholder replacement failed.")

    OUT.write_text(html, encoding="utf-8")
    return OUT


if __name__ == "__main__":
    allow_partial = "--partial" in sys.argv
    out_path = build(include_missing=allow_partial)
    size_kb = out_path.stat().st_size / 1024
    print(f"Built {out_path} ({size_kb:.1f} KB)")
