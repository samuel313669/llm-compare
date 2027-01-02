# -*- coding: utf-8 -*-
"""Assemble src/ into a self-contained index.html. Usage: python -B tools/build.py"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>MedScan MPR · 医学 CT 断层影像多平面重建与窗宽窗位工作站</title>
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


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def main() -> int:
    css = read(SRC / "styles.css")
    body = read(SRC / "body.html")
    js_files = sorted(SRC.glob("*.js"))
    if not js_files:
        print("No JS sources in src/", file=sys.stderr)
        return 1
    js = "\n\n".join(read(p) for p in js_files)
    OUT.write_text(TEMPLATE.format(css=css, body=body, js=js), encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size // 1024} KiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
