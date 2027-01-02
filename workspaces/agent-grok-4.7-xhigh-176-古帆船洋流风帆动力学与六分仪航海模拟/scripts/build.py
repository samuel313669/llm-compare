#!/usr/bin/env python3
"""Assemble AgeOfSail Nav into a single self-contained index.html."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
TMP_BUILD = ROOT / ".tmp" / "build"

JS_ORDER = [
    "js/00-math.js",
    "js/10-physics.js",
    "js/20-world.js",
    "js/30-chart.js",
    "js/40-sextant.js",
    "js/50-scenarios.js",
    "js/60-audio.js",
    "js/70-render.js",
    "js/80-ui.js",
]

HTML_SHELL = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>AgeOfSail Nav · 古帆船洋流风帆动力学与六分仪航海模拟</title>
<link rel="icon" href="data:image/svg+xml,<svg viewBox='0 0 32 32'><rect width='32' height='32' rx='6' fill='%230b1d3a'/><path d='M16 5 L7 26 L16 22 L25 26 Z' fill='%23e8d5a3'/><circle cx='16' cy='16' r='12' fill='none' stroke='%23c9a227' stroke-width='1.2'/></svg>">
<style>
{styles}
</style>
</head>
<body>
{body}
<script>
window.AOS = window.AOS || {{}};
{js}
</script>
</body>
</html>
"""


def main() -> int:
    styles = (SRC / "styles.css").read_text(encoding="utf-8")
    body = (SRC / "body.html").read_text(encoding="utf-8")
    chunks = []
    for rel in JS_ORDER:
        path = SRC / rel
        if not path.exists():
            raise FileNotFoundError(path)
        chunks.append(path.read_text(encoding="utf-8"))
    js = "\n;\n".join(chunks)
    html = HTML_SHELL.format(styles=styles, body=body, js=js)
    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")
    TMP_BUILD.mkdir(parents=True, exist_ok=True)
    meta = {
        "output": str(out),
        "bytes": len(html.encode("utf-8")),
        "modules": JS_ORDER,
    }
    (TMP_BUILD / "build-meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(f"Wrote {out} ({meta['bytes'] // 1024} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
