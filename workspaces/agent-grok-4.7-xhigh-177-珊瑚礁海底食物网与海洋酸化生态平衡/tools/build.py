# -*- coding: utf-8 -*-
"""把 src/ 拼装成自包含单文件 index.html。用法：python -B tools/build.py"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"
TMP_BUILD = ROOT / ".tmp" / "build"

JS_ORDER = [
    "00-core.js",
    "10-chem.js",
    "20-ode.js",
    "30-agents.js",
    "40-render.js",
    "50-viz.js",
    "60-audio.js",
    "99-app.js",
]

TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>ReefEco Sim · 珊瑚礁食物网与海洋酸化生态平衡</title>
<link rel="icon" href="data:image/svg+xml,<svg viewBox='0 0 32 32'><rect width='32' height='32' rx='7' fill='%23062a3a'/><path d='M6 22c4-8 8-12 10-12s6 4 10 12' fill='none' stroke='%237ee0d6' stroke-width='1.6'/><circle cx='16' cy='14' r='3.2' fill='%23ff8b7a'/></svg>">
<style>
{css}
</style>
</head>
<body>
{body}
<script>
window.ReefEcoInternal = window.ReefEcoInternal || {{}};
{js}
</script>
</body>
</html>
"""


def main() -> int:
    css = (SRC / "styles.css").read_text(encoding="utf-8")
    body = (SRC / "body.html").read_text(encoding="utf-8")
    chunks = []
    for name in JS_ORDER:
        path = SRC / name
        if not path.exists():
            raise FileNotFoundError(path)
        chunks.append(path.read_text(encoding="utf-8"))
    html = TEMPLATE.format(css=css, body=body, js="\n;\n".join(chunks))
    OUT.write_text(html, encoding="utf-8")
    TMP_BUILD.mkdir(parents=True, exist_ok=True)
    meta = {
        "output": str(OUT),
        "bytes": len(html.encode("utf-8")),
        "modules": JS_ORDER,
    }
    (TMP_BUILD / "build-meta.json").write_text(
        json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"Wrote {OUT} ({meta['bytes'] // 1024} KiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
