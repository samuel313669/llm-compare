# -*- coding: utf-8 -*-
"""把 src/ 拼装成自包含单文件 index.html。用法：python -B tools/build.py"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<title>BioMech Trainer · 人体关节生物力学与健身动作受力分析仪</title>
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

    return re.sub(r"//\s*#include\s+\"([^\"]+)\"", repl, text)


def main():
    css = read(SRC / "styles.css")
    body = read(SRC / "body.html")
    js_parts = []
    for p in sorted(SRC.glob("*.js")):
        js_parts.append(expand_includes(read(p)))
    js = "\n\n".join(js_parts)
    OUT.write_text(TEMPLATE.format(css=css, body=body, js=js), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size // 1024} KiB)")


if __name__ == "__main__":
    sys.exit(main() or 0)
