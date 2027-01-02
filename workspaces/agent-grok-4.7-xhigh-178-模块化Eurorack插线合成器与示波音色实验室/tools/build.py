# -*- coding: utf-8 -*-
"""Inline src/ into a self-contained index.html. Usage: python -B tools/build.py"""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "00-data.js",
    "10-audio.js",
    "20-cables.js",
    "30-ui.js",
    "40-scope.js",
    "99-app.js",
]


def read(name: str) -> str:
    return (SRC / name).read_text(encoding="utf-8")


def main() -> None:
    css = read("styles.css")
    body = read("body.html")
    js = "\n\n".join(read(name) for name in JS_ORDER)
    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>ModularRack Synth — 模块化 Eurorack 插线合成器与示波音色实验室</title>
<style>
{css}
</style>
</head>
<body id="app">
{body}
<script>
(() => {{
"use strict";
{js}
}})();
</script>
</body>
</html>
"""
    OUT.write_text(html, encoding="utf-8")
    print(f"built {OUT} ({OUT.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
