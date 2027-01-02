"""Assemble modular source files into a single self-contained index.html."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "spatial-grid.js",
    "flocking.js",
    "interaction.js",
    "renderer.js",
    "ui.js",
    "app.js",
]


def build() -> Path:
    template_path = SRC / "template.html"
    if not template_path.exists():
        raise FileNotFoundError(f"Missing template: {template_path}")

    html = template_path.read_text(encoding="utf-8")

    css_path = SRC / "styles.css"
    css_content = css_path.read_text(encoding="utf-8") if css_path.exists() else ""

    js_chunks = []
    included = []
    for name in JS_ORDER:
        path = SRC / name
        if path.exists():
            included.append(name)
            code = path.read_text(encoding="utf-8").strip()
            js_chunks.append(f"// ===== {name} =====\n{code}")

    js_content = "\n\n".join(js_chunks)

    if "/* {{INLINE_CSS}} */" not in html:
        raise ValueError("Template missing /* {{INLINE_CSS}} */ placeholder")
    if "/* {{INLINE_JS}} */" not in html:
        raise ValueError("Template missing /* {{INLINE_JS}} */ placeholder")

    output = html.replace("/* {{INLINE_CSS}} */", css_content)
    output = output.replace("/* {{INLINE_JS}} */", js_content)

    # Sanity check: ensure no external script/stylesheet dependencies crept in
    ext_refs = re.findall(r'(?:src|href)\s*=\s*["\']https?://', output, flags=re.IGNORECASE)
    if ext_refs:
        raise ValueError(f"External dependencies forbidden in standalone HTML: {ext_refs}")

    OUT.write_text(output, encoding="utf-8")
    print(f"Built {OUT.name} ({len(output):,} bytes) with modules: {', '.join(included)}")
    return OUT


if __name__ == "__main__":
    build()
