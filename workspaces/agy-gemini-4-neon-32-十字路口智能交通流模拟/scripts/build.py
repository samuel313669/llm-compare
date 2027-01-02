"""Build script that assembles modular src/ files into a standalone single-file index.html."""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_ORDER = [
    "geometry.js",
    "vehicleRenderer.js",
    "renderer.js",
    "signals.js",
    "adaptive.js",
    "physics.js",
    "metrics.js",
    "ui.js",
    "app.js",
]

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>城市十字路口智能交通仿真与信号灯优化实验室</title>
  <style>
{styles}
  </style>
</head>
<body>
{body}
  <script>
{scripts}
  </script>
</body>
</html>
"""


def main():
    styles_path = SRC / "styles.css"
    styles = styles_path.read_text(encoding="utf-8") if styles_path.exists() else ""

    body_path = SRC / "body.html"
    body = body_path.read_text(encoding="utf-8") if body_path.exists() else (
        '  <div class="app-root"><canvas id="simCanvas" width="960" height="960"></canvas></div>'
    )

    chunks = []
    for name in JS_ORDER:
        p = SRC / name
        if p.exists():
            chunks.append(f"// ===== {name} =====\n" + p.read_text(encoding="utf-8"))

    html = HTML_TEMPLATE.format(
        styles=styles,
        body=body,
        scripts="\n\n".join(chunks),
    )
    OUT.write_text(html, encoding="utf-8")
    print(f"Built {OUT} ({len(html):,} bytes, {len(chunks)} JS modules)")


if __name__ == "__main__":
    main()
