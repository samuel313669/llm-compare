"""Assemble modular src/ files into a single completely self-contained index.html."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "neural.js",
    "game.js",
    "render_game.js",
    "render_lab.js",
    "app.js",
]


def build():
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")

    js_parts = []
    for name in JS_ORDER:
        path = SRC / name
        code = path.read_text(encoding="utf-8").strip()
        js_parts.append(f"/* === {name} === */\n{code}")
    bundle_js = "\n\n".join(js_parts)

    assert "/* __INLINE_CSS__ */" in template, "Missing /* __INLINE_CSS__ */ placeholder in template.html"
    assert "/* __INLINE_JS__ */" in template, "Missing /* __INLINE_JS__ */ placeholder in template.html"

    # Use lambda so regex/escape chars in JS/CSS are never altered
    html = template.replace("/* __INLINE_CSS__ */", css, 1)
    html = html.replace("/* __INLINE_JS__ */", bundle_js, 1)

    # Guard against accidental closing script tag inside inline JS
    if "</script>" in bundle_js.lower():
        raise ValueError("Inline JS bundle contains literal </script> tag!")

    OUT.write_text(html, encoding="utf-8")
    audit_self_contained(html)
    print(f"Built {OUT} ({OUT.stat().st_size:,} bytes)")


def audit_self_contained(html: str):
    """Fail if the built HTML references external scripts, stylesheets, fonts, or URLs."""
    forbidden_patterns = [
        (r"<script[^>]+src\s*=", "external <script src>"),
        (r"<link[^>]+href\s*=", "external <link href>"),
        (r"@import\s+url\(", "CSS @import url()"),
        (r"https?://", "http(s):// external URL"),
        (r"tensorflow", "TensorFlow reference"),
        (r"cdn\.", "CDN reference"),
    ]
    issues = []
    for pattern, desc in forbidden_patterns:
        matches = re.findall(pattern, html, flags=re.IGNORECASE)
        if matches:
            issues.append(f"{desc}: {matches[:3]}")
    if issues:
        raise AssertionError("Self-contained audit FAILED:\n  - " + "\n  - ".join(issues))
    print("Self-contained audit PASSED (zero external dependencies/URLs).")


if __name__ == "__main__":
    build()
