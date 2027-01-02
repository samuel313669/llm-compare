# -*- coding: utf-8 -*-
"""Bundle src/* into a single self-contained index.html."""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
JS_ORDER = [
    "00-math.js",
    "10-scenes.js",
    "20-pipeline.js",
    "30-scopes.js",
    "40-ui.js",
    "90-app.js",
]


def main() -> None:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    styles = (SRC / "styles.css").read_text(encoding="utf-8")
    body = (SRC / "body.html").read_text(encoding="utf-8")
    chunks = []
    for name in JS_ORDER:
        chunks.append((SRC / "js" / name).read_text(encoding="utf-8"))
    html = (
        template.replace("/*__STYLES__*/", styles)
        .replace("<!--__BODY__-->", body)
        .replace("/*__SCRIPT__*/", "\n\n".join(chunks))
    )
    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")
    print(f"wrote {out} ({out.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
