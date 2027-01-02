"""Deterministic single-file HTML builder for the Apple iPod Classic replica.

Inlines src/styles.css and available src/*.js modules into src/template.html
to produce a completely standalone index.html with zero external dependencies.
"""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "tracks.js",
    "covers.js",
    "audio.js",
    "brick.js",
    "app.js",
]


def build(strict: bool = False) -> Path:
    template_path = SRC / "template.html"
    css_path = SRC / "styles.css"

    if not template_path.exists():
        raise FileNotFoundError(f"Missing template: {template_path}")
    if not css_path.exists():
        raise FileNotFoundError(f"Missing stylesheet: {css_path}")

    template = template_path.read_text(encoding="utf-8")
    css = css_path.read_text(encoding="utf-8")

    js_chunks = []
    for name in JS_ORDER:
        path = SRC / name
        if path.exists():
            code = path.read_text(encoding="utf-8").replace("</script>", "<\\/script>")
            js_chunks.append(f"/* === {name} === */\n{code}")
        elif strict:
            raise FileNotFoundError(f"Missing required JS module: {path}")

    html = template.replace("/* __INLINE_CSS__ */", css)
    html = html.replace("/* __INLINE_JS__ */", "\n\n".join(js_chunks))

    OUT.write_text(html, encoding="utf-8")
    size_kb = OUT.stat().st_size / 1024
    print(f"Built {OUT.name} ({size_kb:.1f} KB) with {len(js_chunks)} JS modules.")
    return OUT


if __name__ == "__main__":
    build(strict="--strict" in sys.argv)
