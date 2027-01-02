#!/usr/bin/env python3
"""Assemble DataMotion Studio into a single self-contained index.html."""

from __future__ import annotations

import json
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
<link rel="icon" href="data:image/svg+xml,<svg viewBox='0 0 32 32'><rect width='32' height='32' rx='8' fill='%23081424'/><circle cx='16' cy='16' r='8' fill='%233ee0c5'/></svg>">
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
        path = SRC / rel
        if not path.exists():
            continue
        code = path.read_text(encoding="utf-8")
        if "</script" in code.lower():
            raise SystemExit(f"Refusing to inline {rel}: contains closing script tag")
        parts.append(f"/* ==== {rel} ==== */\n{code}")
        included.append(rel)

    script = "\n\n".join(parts)
    html = HTML_SHELL.format(styles=styles, body=body, script=script)
    out = ROOT / "index.html"
    out.write_text(html, encoding="utf-8")

    TMP_BUILD.mkdir(parents=True, exist_ok=True)
    bundle = TMP_BUILD / "bundle.js"
    bundle.write_text(script, encoding="utf-8")
    check = subprocess.run(
        ["node", "--check", str(bundle)],
        capture_output=True,
        text=True,
        cwd=str(ROOT),
    )
    if check.returncode != 0:
        sys.stderr.write(check.stdout + check.stderr)
        return check.returncode

    meta = {
        "output": str(out),
        "bytes": out.stat().st_size,
        "modules": included,
        "bundle": str(bundle),
    }
    (TMP_BUILD / "build-meta.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(meta, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(build())
