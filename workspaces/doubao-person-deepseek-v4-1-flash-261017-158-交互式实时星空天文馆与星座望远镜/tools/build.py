# -*- coding: utf-8 -*-
"""Assemble the self-contained single-file HTML deliverable (index.html)."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

def read(name: str) -> str:
    return (SRC / name).read_text(encoding="utf-8")

style = read("style.css")
body = read("body.html")
catalog = read("catalog.js")
astro = read("astro.js")
render = read("render.js")
app = read("app.js")

html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#03060d">
<meta name="description" content="完全自包含的交互式实时星空天文馆与高倍目镜：真实球面三角星历、2124 颗亮星、24 个星座、37 个梅西耶深空天体、银河尘埃带与 Bortle 光污染模拟。">
<title>星穹 · Stellarium Web — 交互式实时星空天文馆与星座望远镜</title>
<style>
{style}
</style>
</head>
<body data-theme="blue">
{body}
<script>
{catalog}
</script>
<script>
{astro}
</script>
<script>
{render}
</script>
<script>
{app}
</script>
</body>
</html>
"""
# Write UTF-8 with LF regardless of host OS so rebuilds are byte-deterministic.
with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    f.write(html)
print(f"wrote {OUT} ({OUT.stat().st_size:,} bytes)")
