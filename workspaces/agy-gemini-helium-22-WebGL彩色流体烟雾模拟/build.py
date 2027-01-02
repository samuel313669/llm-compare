"""Bundle modular src/ files into a completely self-contained single-file index.html."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "config.js",
    "gl-utils.js",
    "shaders.js",
    "fluid-engine.js",
    "interaction.js",
    "ui.js",
    "app.js",
]


def build() -> None:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")

    js_parts = []
    for name in JS_ORDER:
        path = SRC / name
        if path.exists():
            content = path.read_text(encoding="utf-8")
            js_parts.append(f"/* === {name} === */\n{content}")

    bundled_js = "\n\n".join(js_parts)
    output = template.replace("/*__INLINE_CSS__*/", css).replace("/*__INLINE_JS__*/", bundled_js)
    OUT.write_text(output, encoding="utf-8")
    print(f"Built {OUT} ({OUT.stat().st_size:,} bytes) from {len(js_parts)} JS module(s).")


if __name__ == "__main__":
    build()
