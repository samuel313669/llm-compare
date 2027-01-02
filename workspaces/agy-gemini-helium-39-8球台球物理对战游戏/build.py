"""Assemble modular src/ files into a completely self-contained index.html."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"

JS_ORDER = [
    "constants.js",
    "physics.js",
    "aiming.js",
    "rules.js",
    "ai.js",
    "audio.js",
    "renderer.js",
    "game.js",
]


def build(out_path: Path | None = None) -> Path:
    template_path = SRC / "index.template.html"
    css_path = SRC / "styles.css"
    target = out_path or (ROOT / "index.html")

    html = template_path.read_text(encoding="utf-8")
    css = css_path.read_text(encoding="utf-8")

    js_parts = []
    for name in JS_ORDER:
        p = SRC / name
        if not p.exists():
            raise FileNotFoundError(f"Missing source module: {p}")
        js_parts.append(f"/* === {name} === */\n" + p.read_text(encoding="utf-8"))

    js_bundle = "\n\n".join(js_parts)

    if "/*__INLINE_CSS__*/" not in html or "/*__INLINE_JS__*/" not in html:
        raise ValueError("Template missing inline CSS/JS placeholders")

    out = html.replace("/*__INLINE_CSS__*/", css).replace("/*__INLINE_JS__*/", js_bundle)
    target.write_text(out, encoding="utf-8")
    print(f"Built {target} ({len(out.encode('utf-8')):,} bytes)")
    return target


if __name__ == "__main__":
    build()
