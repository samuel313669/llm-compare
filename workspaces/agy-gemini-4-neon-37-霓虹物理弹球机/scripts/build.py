"""
Deterministic bundler that assembles all vanilla JS modules from src/ into a single,
100% self-contained HTML file at the project root: index.html
Zero external scripts, stylesheets, fonts, images, or libraries.
"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / "src"

MODULE_ORDER = [
    "physics.js",
    "table.js",
    "rules.js",
    "audio.js",
    "renderer.js",
    "main.js",
]


def build():
    template = (SRC / "template.html").read_text(encoding="utf-8")
    marker = "<!-- __INLINE_BUNDLE__ -->"
    if marker not in template:
        raise RuntimeError(f"Template missing marker: {marker}")

    chunks = []
    for mod in MODULE_ORDER:
        path = SRC / mod
        code = path.read_text(encoding="utf-8")
        # Escape any closing script tag sequences defensively
        code = code.replace("</script>", "<\\/script>")
        chunks.append(f"// ===== {mod} =====\n{code}")

    bundle_tag = "<script>\n" + "\n\n".join(chunks) + "\n</script>"
    output_html = template.replace(marker, bundle_tag)

    out_path = ROOT / "index.html"
    out_path.write_text(output_html, encoding="utf-8")
    size_kb = out_path.stat().st_size / 1024
    print(f"Built self-contained single-file HTML: {out_path} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build()
