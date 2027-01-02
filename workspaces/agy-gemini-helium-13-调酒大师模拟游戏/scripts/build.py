#!/usr/bin/env python3
"""Bundle modular src/ files into a single standalone index.html."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "data/ingredients.js",
    "data/recipes.js",
    "data/guests.js",
    "engine/scoring.js",
    "engine/physics.js",
    "engine/renderer.js",
    "audio/sfx.js",
    "ui/recipeBook.js",
    "ui/guestPanel.js",
    "ui/hud.js",
    "app.js",
]

CSS_ORDER = [
    "styles/main.css",
]


def read_if_exists(rel: str) -> str:
    p = SRC / rel
    if not p.exists():
        return ""
    return p.read_text(encoding="utf-8")


def build() -> Path:
    template_path = SRC / "template.html"
    if not template_path.exists():
        raise FileNotFoundError(f"Missing template: {template_path}")

    template = template_path.read_text(encoding="utf-8")

    css_parts = []
    for rel in CSS_ORDER:
        content = read_if_exists(rel)
        if content:
            css_parts.append(f"/* === {rel} === */\n{content}")
    css_bundle = "\n\n".join(css_parts)

    js_parts = []
    for rel in JS_ORDER:
        content = read_if_exists(rel)
        if content:
            js_parts.append(f"// === {rel} ===\n{content}")
    js_bundle = "\n\n".join(js_parts)

    # Escape </script> inside inline JS safely just in case
    js_bundle = re.sub(r"</(script)>", r"<\/\1>", js_bundle, flags=re.IGNORECASE)

    html = template.replace("/*__INLINE_CSS__*/", css_bundle)
    html = html.replace("//__INLINE_JS__", js_bundle)

    OUT.write_text(html, encoding="utf-8")
    return OUT


def audit_standalone(html_path: Path) -> list[str]:
    text = html_path.read_text(encoding="utf-8")
    issues = []
    # Check for external http(s) asset references inside HTML tags or CSS url()
    for pat, label in [
        (r'<script[^>]+src\s*=', "external script tag"),
        (r'<link[^>]+href\s*=\s*["\']https?://', "external stylesheet/link"),
        (r'<img[^>]+src\s*=\s*["\']https?://', "external img src"),
        (r'url\(\s*["\']?https?://', "external CSS url()"),
        (r'@import\s+["\']?https?://', "external CSS @import"),
    ]:
        if re.search(pat, text, flags=re.IGNORECASE):
            issues.append(f"Found {label}")
    # Also forbid local relative script/img/link references
    for pat, label in [
        (r'<img[^>]+src\s*=\s*["\'](?!data:)', "non-data img src"),
        (r'<link[^>]+rel\s*=\s*["\']stylesheet["\']', "external stylesheet link"),
    ]:
        if re.search(pat, text, flags=re.IGNORECASE):
            issues.append(f"Found {label}")
    return issues


if __name__ == "__main__":
    out_file = build()
    issues = audit_standalone(out_file)
    size_kb = out_file.stat().st_size / 1024.0
    print(f"Built {out_file} ({size_kb:.1f} KB)")
    if issues:
        print("AUDIT FAILED:", "; ".join(issues), file=sys.stderr)
        sys.exit(1)
    print("Standalone audit passed: zero external dependencies.")
