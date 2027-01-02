"""Bundles modular src/ files into a 100% self-contained single index.html."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "src" / "templates" / "watch.html"
CSS_FILE = ROOT / "src" / "css" / "watch.css"
OUT_FILE = ROOT / "index.html"

JS_ORDER = [
    "geometry.js",
    "timeEngine.js",
    "themes.js",
    "svgDefs.js",
    "dialRenderer.js",
    "gearTrainRenderer.js",
    "tourbillonRenderer.js",
    "handsAndComplications.js",
    "controller.js",
    "app.js",
]


def build() -> Path:
    html = TEMPLATE.read_text(encoding="utf-8")
    css = CSS_FILE.read_text(encoding="utf-8")

    js_chunks: list[str] = []
    js_dir = ROOT / "src" / "js"
    for name in JS_ORDER:
        path = js_dir / name
        if not path.exists():
            continue
        code = path.read_text(encoding="utf-8").strip()
        js_chunks.append(f"/* === {name} === */\n{code}")

    bundled_js = "\n\n".join(js_chunks)

    if "/*__INLINE_CSS__*/" not in html or "/*__INLINE_JS__*/" not in html:
        raise RuntimeError("Template missing /*__INLINE_CSS__*/ or /*__INLINE_JS__*/ markers")

    # Replace via literal replace to avoid regex backslash issues
    output = html.replace("/*__INLINE_CSS__*/", css).replace("/*__INLINE_JS__*/", bundled_js)
    OUT_FILE.write_text(output, encoding="utf-8")
    return OUT_FILE


if __name__ == "__main__":
    out = build()
    size_kb = out.stat().st_size / 1024
    print(f"Built {out} ({size_kb:.1f} KB)")
