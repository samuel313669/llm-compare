#!/usr/bin/env python3
"""Build DataMotion Studio into a single self-contained index.html."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
TMP_BUILD = ROOT / ".tmp" / "build"

JS_ORDER = [
    "core.js",
    "templates/line-race.js",
    "templates/bubble.js",
    "templates/sankey.js",
    "templates/treemap.js",
    "audio.js",
    "exporter.js",
    "app.js",
]

HTML_SHELL = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>DataMotion Studio · 代码驱动动态图表视频生成器</title>
<style>
{styles}
</style>
</head>
<body data-theme="deep-space">
{body}
<script>
{script}
</script>
</body>
</html>
"""


def build() -> int:
    styles = (SRC / "styles.css").read_text(encoding="utf-8")
    body = (SRC / "body.html").read_text(encoding="utf-8")

    parts: list[str] = []
    included: list[str] = []
    for rel in JS_ORDER:
        p = SRC / rel
        if not p.exists():
            continue
        code = p.read_text(encoding="utf-8")
        if "</script" in code.lower():
            raise SystemExit(f"Refusing to inline {rel}: contains closing script tag")
        parts.append(f"/* ===== {rel} ===== */\n{code}")
        included.append(rel)

    bundle = "(function () {\n'use strict';\n" + "\n\n".join(parts) + "\n})();\n"

    TMP_BUILD.mkdir(parents=True, exist_ok=True)
    bundle_path = TMP_BUILD / "bundle.js"
    bundle_path.write_text(bundle, encoding="utf-8")

    html = HTML_SHELL.format(styles=styles, body=body, script=bundle)
    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")

    meta = {
        "output": str(out),
        "bytes": out.stat().st_size,
        "modules": included,
        "line_count": html.count("\n") + 1,
    }
    (TMP_BUILD / "build-meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    node = shutil.which("node")
    if node:
        proc = subprocess.run([node, "--check", str(bundle_path)], capture_output=True, text=True)
        if proc.returncode != 0:
            sys.stderr.write(proc.stdout + "\n" + proc.stderr)
            return proc.returncode
    print(json.dumps(meta, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(build())