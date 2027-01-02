"""Bundle modular src/ files into a completely self-contained single-file index.html."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "fruits.js",
    "physics.js",
    "renderer.js",
    "audio.js",
    "effects.js",
    "game.js",
]


def build(allow_missing_game: bool = False) -> Path:
    template_path = SRC / "template.html"
    styles_path = SRC / "styles.css"

    if not template_path.exists():
        raise FileNotFoundError(f"Missing template: {template_path}")
    html = template_path.read_text(encoding="utf-8")

    css = styles_path.read_text(encoding="utf-8") if styles_path.exists() else ""

    scripts = []
    for name in JS_ORDER:
        p = SRC / name
        if p.exists():
            scripts.append(f"// ===== {name} =====\n" + p.read_text(encoding="utf-8"))
        elif not allow_missing_game:
            raise FileNotFoundError(f"Missing source module: {p}")

    bundled_js = "\n\n".join(scripts)
    # Prevent accidental premature closing </script> inside inline JS
    bundled_js = bundled_js.replace("</script>", "<\\/script>")

    html = html.replace("/*__INLINE_CSS__*/", css)
    html = html.replace("/*__INLINE_JS__*/", bundled_js)

    OUT.write_text(html, encoding="utf-8")
    return OUT


if __name__ == "__main__":
    partial = "--partial" in sys.argv
    out_path = build(allow_missing_game=partial)
    size_kb = out_path.stat().st_size / 1024
    print(f"Built {out_path} ({size_kb:.1f} KB)")
