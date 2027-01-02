# -*- coding: utf-8 -*-
"""Assemble modular sources into a single self-contained index.html."""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
JS_DIR = SRC / "js"
OUT = ROOT / "index.html"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8").replace("\r\n", "\n")


def main() -> None:
    template = read(SRC / "template.html")
    styles = read(SRC / "styles.css")
    body = read(SRC / "body.html")
    js_files = sorted(JS_DIR.glob("*.js"))
    if not js_files:
        raise SystemExit("no JS modules found")
    scripts = "\n\n".join(f"/* === {p.name} === */\n{read(p)}" for p in js_files)
    html = (
        template.replace("/* {{STYLES}} */", styles)
        .replace("<!-- {{BODY}} -->", body)
        .replace("/* {{SCRIPTS}} */", scripts)
    )
    OUT.write_text(html, encoding="utf-8", newline="\n")
    print(f"built {OUT} ({OUT.stat().st_size} bytes) from {len(js_files)} modules")


if __name__ == "__main__":
    main()
