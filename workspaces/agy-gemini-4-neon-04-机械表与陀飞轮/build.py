"""Build script that bundles modular src/ files into a completely self-contained index.html."""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

JS_MODULES = [
    "themes.js",
    "timekeeping.js",
    "gears.js",
    "tourbillon.js",
    "textures.js",
    "case-dial.js",
    "movement-render.js",
    "hands-crystal.js",
    "watch-renderer.js",
    "ui.js",
]

DEFAULT_TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <title>AURELIUS CAL. T-01 — 高级镂空陀飞轮机械腕表</title>
  <style>
/*__INLINE_CSS__*/
  </style>
</head>
<body>
  <main class="stage" id="watch-stage">
    <div class="watch-shell" id="watch-shell">
      <canvas id="watch-canvas" aria-label="高级镂空陀飞轮机械腕表实时模拟器"></canvas>
    </div>
    <nav class="control-dock" id="control-dock" aria-label="腕表控制面板">
      <div class="dock-group" role="group" aria-label="配色主题">
        <button class="dock-btn theme-btn active" data-theme="blue-gold" type="button">
          <span class="swatch swatch-blue-gold" aria-hidden="true"></span>
          <span>经典蓝金</span>
        </button>
        <button class="dock-btn theme-btn" data-theme="black-steel" type="button">
          <span class="swatch swatch-black-steel" aria-hidden="true"></span>
          <span>暗夜黑钢</span>
        </button>
        <button class="dock-btn theme-btn" data-theme="ivory-vintage" type="button">
          <span class="swatch swatch-ivory-vintage" aria-hidden="true"></span>
          <span>复古象牙白</span>
        </button>
      </div>
      <span class="dock-sep" aria-hidden="true"></span>
      <div class="dock-group" role="group" aria-label="走时模式">
        <button class="dock-btn mode-btn active" data-mode="realtime" type="button">实时模式</button>
        <button class="dock-btn mode-btn" data-mode="demo" type="button">演示 60x</button>
      </div>
      <span class="dock-sep" aria-hidden="true"></span>
      <div class="dock-group" role="group" aria-label="夜光模式">
        <button class="dock-btn lume-btn" id="lume-toggle" type="button" aria-pressed="false">
          <span class="lume-dot" aria-hidden="true"></span>
          <span>夜光模式</span>
        </button>
      </div>
    </nav>
  </main>
  <script>
/*__INLINE_JS__*/
  </script>
</body>
</html>
"""


def build() -> pathlib.Path:
    template_path = SRC / "template.html"
    template = template_path.read_text(encoding="utf-8") if template_path.exists() else DEFAULT_TEMPLATE

    css_path = SRC / "styles.css"
    css_code = css_path.read_text(encoding="utf-8") if css_path.exists() else (
        "html,body{margin:0;padding:0;width:100%;height:100%;background:#060a12;color:#e8edf5;"
        "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;overflow:hidden;}"
        ".stage{width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;}"
        "#watch-canvas{display:block;}"
    )

    js_parts: list[str] = []
    included: list[str] = []
    for name in JS_MODULES:
        p = SRC / name
        if p.exists():
            included.append(name)
            js_parts.append(f"// ===== {name} =====\n" + p.read_text(encoding="utf-8"))

    js_bundle = "\n\n".join(js_parts)
    # Prevent accidental </script> sequence inside inline JS
    if "</script" in js_bundle.lower():
        raise ValueError("Inline JS contains forbidden '</script' sequence.")

    html = template.replace("/*__INLINE_CSS__*/", css_code).replace("/*__INLINE_JS__*/", js_bundle)

    # Strict self-contained verification: forbid any external HTTP(S) references or external asset tags
    forbidden_patterns = [
        r"https?://",
        r"<script[^>]+src=",
        r"<link[^>]+href=",
        r"<img[^>]+src=",
        r"@import\s",
    ]
    for pat in forbidden_patterns:
        match = re.search(pat, html, flags=re.IGNORECASE)
        if match:
            raise ValueError(f"Self-contained check failed: found forbidden pattern {pat!r} -> {match.group(0)!r}")

    OUT.write_text(html, encoding="utf-8")
    print(f"Built {OUT.name} ({len(html):,} bytes) from {len(included)} JS modules: {', '.join(included)}")
    return OUT


if __name__ == "__main__":
    build()
