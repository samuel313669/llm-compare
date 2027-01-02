# -*- coding: utf-8 -*-
"""把 src/ 拼装成自包含单文件 index.html。用法：python -B tools/build.py"""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "00-cards.js",
    "01-evaluator.js",
    "02-engine.js",
    "03-ai.js",
    "04-equity.js",
    "05-audio.js",
    "06-render.js",
    "07-app.js",
]


def read(p: Path) -> str:
    return p.read_text(encoding="utf-8")


def main():
    missing = [name for name in JS_ORDER if not (SRC / name).is_file()]
    if missing:
        raise SystemExit("缺少源文件: " + ", ".join(missing))
    css = read(SRC / "styles.css")
    body = read(SRC / "body.html")
    js = "\n\n".join(read(SRC / name) for name in JS_ORDER)
    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="color-scheme" content="dark">
<link rel="icon" href="data:image/svg+xml,<svg viewBox='0 0 64 64'><rect width='64' height='64' rx='12' fill='%230e6a42'/><text x='32' y='42' text-anchor='middle' font-size='34' fill='%23f3e0a4'>♠</text></svg>">
<title>HoldemEQ AI · 德州扑克 AI 对弈与实时胜率蒙特卡洛计算台</title>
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
    OUT.write_text(html, encoding="utf-8")
    print(f"Wrote {OUT} ({OUT.stat().st_size // 1024} KiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main() or 0)
