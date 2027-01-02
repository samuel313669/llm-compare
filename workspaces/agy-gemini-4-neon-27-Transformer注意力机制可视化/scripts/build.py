"""Zero-dependency single-file HTML compiler for Transformer Self-Attention Interactive Lab."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "engine.js",
    "arcs.js",
    "heatmap.js",
    "pipeline.js",
    "app.js",
]


def build() -> Path:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")

    js_parts = []
    for name in JS_ORDER:
        content = (SRC / name).read_text(encoding="utf-8")
        # Safeguard against accidental </script> closing tags inside inline script
        safe_content = content.replace("</script>", "<\\/script>")
        js_parts.append(f"// ===== {name} =====\n{safe_content.strip()}\n")

    bundled_js = "\n".join(js_parts)

    assert "/*__INLINE_CSS__*/" in template, "Missing /*__INLINE_CSS__*/ marker in template.html"
    assert "/*__INLINE_JS__*/" in template, "Missing /*__INLINE_JS__*/ marker in template.html"

    html = template.replace("/*__INLINE_CSS__*/", css, 1).replace("/*__INLINE_JS__*/", bundled_js, 1)
    OUT.write_text(html, encoding="utf-8")
    print(f"Built standalone single-file HTML: {OUT} ({len(html):,} chars, {OUT.stat().st_size:,} bytes)")
    return OUT


if __name__ == "__main__":
    build()
