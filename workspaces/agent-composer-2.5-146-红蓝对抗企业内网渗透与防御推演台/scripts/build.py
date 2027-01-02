#!/usr/bin/env python3
"""Assemble CyberRange Ops into a single self-contained index.html."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
TMP_BUILD = ROOT / ".tmp" / "build"

JS_ORDER = [
    "js/20-network.js",
    "js/00-core.js",
    "js/10-topology.js",
    "js/30-red-team.js",
    "js/40-blue-team.js",
    "js/50-mitre-alerts.js",
    "js/60-scenarios.js",
    "js/90-ui.js",
]

HTML_SHELL = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>CyberRange Ops · 红蓝对抗企业内网渗透与防御推演台</title>
<link rel="icon" href="data:image/svg+xml,<svg viewBox='0 0 32 32'><rect width='32' height='32' rx='6' fill='%2306121c'/><path d='M6 20 L16 8 L26 20' fill='none' stroke='%2322d3ee' stroke-width='1.5'/><circle cx='16' cy='22' r='3' fill='%23f43f5e'/></svg>">
<style>
{styles}
</style>
</head>
<body>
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
        encoding="utf-8",
        errors="replace",
    )
    if check.returncode != 0:
        print(check.stderr or check.stdout, file=sys.stderr)
        return 1

    meta = {
        "output": str(out),
        "bytes": out.stat().st_size,
        "modules": included,
        "nodeCheck": "ok",
    }
    (TMP_BUILD / "build-meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(json.dumps(meta))
    return 0


if __name__ == "__main__":
    raise SystemExit(build())