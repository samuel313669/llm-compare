from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent

JS_MODULES = [
    ROOT / "src" / "core" / "address.js",
    ROOT / "src" / "core" / "formula.js",
    ROOT / "src" / "data" / "format.js",
    ROOT / "src" / "data" / "csv.js",
    ROOT / "src" / "data" / "sample.js",
    ROOT / "src" / "core" / "workbook.js",
    ROOT / "src" / "ui" / "app.js",
]

TEMPLATE_PATH = ROOT / "src" / "ui" / "template.html"
CSS_PATH = ROOT / "src" / "ui" / "styles.css"
OUT_PATH = ROOT / "index.html"


def build() -> None:
    template = TEMPLATE_PATH.read_text(encoding="utf-8")
    css = CSS_PATH.read_text(encoding="utf-8")

    js_parts = ["/* MiniSheet — Self-Contained Pure Vanilla JS Engine */"]
    for mod in JS_MODULES:
        rel = mod.relative_to(ROOT).as_posix()
        code = mod.read_text(encoding="utf-8").strip()
        js_parts.append(f"\n/* --- {rel} --- */\n{code}")
    combined_js = "\n".join(js_parts)

    # Escape accidental closing script tag sequence inside inline JS
    combined_js = combined_js.replace("</script", "<\\/script")

    if "/*__INLINE_CSS__*/" not in template:
        raise ValueError("Missing /*__INLINE_CSS__*/ placeholder in template.html")
    if "/*__INLINE_JS__*/" not in template:
        raise ValueError("Missing /*__INLINE_JS__*/ placeholder in template.html")

    html = template.replace("/*__INLINE_CSS__*/", css, 1)
    html = html.replace("/*__INLINE_JS__*/", combined_js, 1)

    OUT_PATH.write_text(html, encoding="utf-8")
    print(f"Built {OUT_PATH} ({len(html.encode('utf-8')):,} bytes)")


if __name__ == "__main__":
    try:
        build()
    except Exception as exc:
        print(f"BUILD FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
