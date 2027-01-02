#!/usr/bin/env python3
"""Assemble src parts into a single self-contained index.html."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
TMP_BUILD = ROOT / ".tmp" / "build"

JS_ORDER = [
    "00-util.js",
    "10-model.js",
    "20-charts.js",
    "25-highlight.js",
    "30-render.js",
    "40-editor.js",
    "50-studio.js",
    "60-magic.js",
    "70-present.js",
    "80-persist.js",
    "90-app.js",
]

CSS_ORDER = [
    "00-base.css",
    "10-layout.css",
    "20-slide.css",
    "30-editor.css",
    "40-present.css",
]


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def main() -> int:
    css_parts = []
    for name in CSS_ORDER:
        path = SRC / "styles" / name
        if path.exists():
            css_parts.append(f"/* ==== {name} ==== */\n{read(path).strip()}")
    js_parts = []
    included = []
    for name in JS_ORDER:
        path = SRC / "js" / name
        if not path.exists():
            continue
        code = read(path)
        if "</script" in code.lower():
            raise SystemExit(f"Refusing to inline {name}: contains closing script tag")
        js_parts.append(f"/* ==== {name} ==== */\n{code.strip()}")
        included.append(name)

    if not css_parts or not js_parts:
        print("missing source parts", file=sys.stderr)
        return 1

    html = (
        read(SRC / "template.html")
        .replace("/*__STYLES__*/", "\n\n".join(css_parts))
        .replace("<!--__BODY__-->", read(SRC / "body.html"))
        .replace("/*__SCRIPTS__*/", "\n\n".join(js_parts))
    )
    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8", newline="\n")

    TMP_BUILD.mkdir(parents=True, exist_ok=True)
    bundle = TMP_BUILD / "bundle.js"
    bundle.write_text("\n\n".join(js_parts), encoding="utf-8")
    check = subprocess.run(
        ["node", "--check", str(bundle)],
        capture_output=True,
        text=True,
        cwd=str(ROOT),
    )
    if check.returncode != 0:
        sys.stderr.write(check.stdout + check.stderr)
        return check.returncode

    problems = []
    cleaned = html.replace("http://www.w3.org/2000/svg", "").replace(
        "http://www.w3.org/1999/xhtml", ""
    )
    if re.search(r"https?://", cleaned):
        problems.append("external URL found")
    if re.search(r"\bTODO\b|\bFIXME\b", html):
        problems.append("TODO/FIXME found")
    meta = {
        "output": str(out),
        "bytes": out.stat().st_size,
        "modules": included,
        "css": [n for n in CSS_ORDER if (SRC / "styles" / n).exists()],
        "problems": problems,
    }
    (TMP_BUILD / "build-meta.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(meta, ensure_ascii=False))
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
