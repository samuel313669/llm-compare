#!/usr/bin/env python3
"""Build self-contained single-file Windows 95 HTML from src/ modules."""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

CORE_JS_ORDER = [
    "icons.js",
    "vfs.js",
    "dialogs.js",
    "wm.js",
    "desktop.js",
]

FORBIDDEN_PATTERNS = [
    (re.compile(r"此处省略"), "placeholder comment '此处省略'"),
    (re.compile(r"其余代码省略"), "placeholder comment '其余代码省略'"),
    (re.compile(r"\bTODO\b"), "TODO marker"),
    (re.compile(r"(?:src|href)\s*=\s*['\"]https?://", re.I), "external src/href URL"),
    (re.compile(r"url\s*\(\s*['\"]?https?://", re.I), "external CSS url()"),
    (re.compile(r"@import\s+", re.I), "CSS @import"),
]


def read_text(path: pathlib.Path) -> str:
    return path.read_text(encoding="utf-8")


def collect_css() -> str:
    parts: list[str] = []
    base = SRC / "styles.css"
    if base.exists():
        parts.append(f"/* === src/styles.css === */\n{read_text(base).strip()}")
    apps_dir = SRC / "apps"
    if apps_dir.exists():
        for css_file in sorted(apps_dir.glob("*.css")):
            rel = css_file.relative_to(ROOT).as_posix()
            parts.append(f"/* === {rel} === */\n{read_text(css_file).strip()}")
    return "\n\n".join(parts)


def collect_js() -> str:
    parts: list[str] = []
    for name in CORE_JS_ORDER:
        p = SRC / name
        if p.exists():
            parts.append(f"/* === src/{name} === */\n{read_text(p).strip()}")
    apps_dir = SRC / "apps"
    if apps_dir.exists():
        for js_file in sorted(apps_dir.glob("*.js")):
            rel = js_file.relative_to(ROOT).as_posix()
            parts.append(f"/* === {rel} === */\n{read_text(js_file).strip()}")
    main_js = SRC / "main.js"
    if main_js.exists():
        parts.append(f"/* === src/main.js === */\n{read_text(main_js).strip()}")
    return "\n\n".join(parts)


def validate_output(html: str) -> list[str]:
    errors: list[str] = []
    if "/*__WIN95_CSS__*/" in html or "/*__WIN95_JS__*/" in html:
        errors.append("unreplaced template placeholder")
    for pattern, desc in FORBIDDEN_PATTERNS:
        m = pattern.search(html)
        if m:
            errors.append(f"forbidden {desc}: {m.group(0)!r}")
    if "<!DOCTYPE html>" not in html and "<!doctype html>" not in html.lower():
        errors.append("missing DOCTYPE")
    return errors


def build() -> int:
    template_path = SRC / "template.html"
    if not template_path.exists():
        print(f"ERROR: missing template {template_path}", file=sys.stderr)
        return 1

    template = read_text(template_path)
    css = collect_css()
    js = collect_js()

    # Use lambda replacement so backslashes inside JS/CSS are not interpreted as regex escapes.
    html = template.replace("/*__WIN95_CSS__*/", css, 1)
    html = html.replace("/*__WIN95_JS__*/", js, 1)

    errors = validate_output(html)
    if errors:
        print("BUILD VALIDATION FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    OUT.write_text(html, encoding="utf-8", newline="\n")
    size_kb = OUT.stat().st_size / 1024
    print(f"Built {OUT.name}: {size_kb:.1f} KB ({len(html.splitlines())} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(build())
