"""Zero-dependency bundler that assembles modular src/ files into a single
100% self-contained index.html file.
"""

from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_MODULES = [
    "audio/engine.js",
    "audio/drums.js",
    "audio/synth.js",
    "core/presets.js",
    "core/sequencer.js",
    "ui/controls.js",
    "ui/keyboard.js",
    "ui/app.js",
]

CSS_FILES = [
    "styles.css",
]


def read_if_exists(rel_path: str) -> str:
    p = SRC / rel_path
    if not p.exists():
        return ""
    return p.read_text(encoding="utf-8")


def build() -> Path:
    template_path = SRC / "template.html"
    if not template_path.exists():
        raise FileNotFoundError(f"Missing template: {template_path}")

    template = template_path.read_text(encoding="utf-8")

    css_parts = []
    for rel in CSS_FILES:
        content = read_if_exists(rel)
        if content:
            css_parts.append(f"/* === {rel} === */\n{content.strip()}")
    css_bundle = "\n\n".join(css_parts)

    js_parts = [
        "(function (global) {",
        "  'use strict';",
        "  const TR808 = (global.TR808 = global.TR808 || {});",
    ]
    for rel in JS_MODULES:
        content = read_if_exists(rel)
        if content:
            js_parts.append(f"  // === {rel} ===")
            js_parts.append(content.strip())
    js_parts.append("})(typeof window !== 'undefined' ? window : globalThis);")
    js_bundle = "\n\n".join(js_parts)

    # Avoid accidental </script> or </style> closing tags inside inlined blocks
    if "</script" in js_bundle.lower():
        raise ValueError("JS bundle contains literal </script> sequence")
    if "</style" in css_bundle.lower():
        raise ValueError("CSS bundle contains literal </style> sequence")

    html = template.replace("/*__INLINED_CSS__*/", css_bundle)
    html = html.replace("/*__INLINED_JS__*/", js_bundle)

    # Sanity check: ensure no unresolved placeholders remain
    if "/*__INLINED_CSS__*/" in html or "/*__INLINED_JS__*/" in html:
        raise ValueError("Template placeholder replacement failed")

    # Sanity check: disallow external http(s) URLs in active markup/css/js
    url_pattern = re.compile(r"https?://", re.IGNORECASE)
    matches = url_pattern.findall(html)
    if matches:
        raise ValueError(f"Found forbidden external URL reference(s) ({len(matches)}) in output")

    OUT.write_text(html, encoding="utf-8")
    return OUT


if __name__ == "__main__":
    try:
        out = build()
        size_kb = out.stat().st_size / 1024.0
        print(f"Built {out.name} ({size_kb:.1f} KB)")
    except Exception as exc:
        print(f"Build failed: {exc}", file=sys.stderr)
        sys.exit(1)
