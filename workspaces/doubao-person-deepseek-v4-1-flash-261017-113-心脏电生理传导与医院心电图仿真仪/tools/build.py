# -*- coding: utf-8 -*-
"""把 src/ 下的分片源拼装成自包含单文件 CardioPulse.html。

用法：python tools/build.py
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "CardioPulse.html"

TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>CardioPulse · 心脏电生理传导与实时 ECG 仿真监护仪</title>
<style>
{css}
</style>
</head>
<body>
{body}
<script>
{js}
</script>
</body>
</html>
"""


def read(p: Path) -> str:
    return p.read_text(encoding="utf-8")


def expand_includes(text: str) -> str:
    def repl(m):
        name = m.group(1).strip()
        return read(SRC / name)
    return re.sub(r"<!--@include:([^>]+?)-->", repl, text)


def main():
    css = read(SRC / "styles.css")
    body = expand_includes(read(SRC / "body.html"))
    js_parts = []
    for f in sorted((SRC / "js").glob("*.js")):
        js_parts.append(f"/* ==================== {f.name} ==================== */\n" + read(f))
    js = "\n\n".join(js_parts)
    html = TEMPLATE.format(css=css, body=body, js=js)
    for bad in ("</script>\n</body>",):
        pass
    OUT.write_text(html, encoding="utf-8", newline="\n")
    lines = html.count("\n") + 1
    print(f"[build] {OUT.name}: {len(html.encode('utf-8'))/1024:.1f} KiB, {lines} lines")


if __name__ == "__main__":
    main()