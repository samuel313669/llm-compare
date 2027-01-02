#!/usr/bin/env python3
"""Assemble modular vanilla JS files into a single standalone index.html."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
OUT_HTML = ROOT / "index.html"

MODULE_ORDER = [
    "config.js",
    "textures.js",
    "map.js",
    "raycaster.js",
    "player.js",
    "minimap.js",
    "audio.js",
    "entities.js",
    "sprites.js",
    "weapon.js",
    "hud.js",
    "main.js",
]

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>CRYPT 3D — 复古 DDA 射线投射迷宫射击</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
    html, body {
      width: 100%;
      height: 100%;
      background: #07080b;
      color: #e6dfd1;
      font-family: "Courier New", Consolas, "Lucida Console", monospace;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #game-shell {
      position: relative;
      width: min(100vw, calc(100vh * 1.6));
      height: min(100vh, calc(100vw / 1.6));
      max-width: 1280px;
      max-height: 800px;
      border: 3px solid #353844;
      box-shadow: 0 0 40px rgba(0, 0, 0, 0.9), inset 0 0 12px rgba(0, 0, 0, 0.8);
      background: #000;
    }
    #game-canvas {
      display: block;
      width: 100%;
      height: 100%;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      cursor: crosshair;
    }
    .crt-scanlines {
      pointer-events: none;
      position: absolute;
      inset: 0;
      background: repeating-linear-gradient(
        to bottom,
        rgba(0, 0, 0, 0.0) 0px,
        rgba(0, 0, 0, 0.0) 2px,
        rgba(0, 0, 0, 0.14) 3px,
        rgba(0, 0, 0, 0.0) 4px
      );
      opacity: 0.55;
    }
  </style>
</head>
<body>
  <div id="game-shell">
    <canvas id="game-canvas" width="960" height="600"></canvas>
    <div class="crt-scanlines"></div>
  </div>
  <script>
/* ============================================================================
 * CRYPT 3D — Standalone Single-File HTML5 Canvas 2D DDA Raycasting FPS
 * Pure Vanilla JavaScript + HTML5 Canvas 2D + Web Audio API (Zero Dependencies)
 * ============================================================================ */
__BUNDLED_JS__
  </script>
</body>
</html>
"""


def build() -> None:
    chunks = []
    included = []
    for name in MODULE_ORDER:
        path = SRC_DIR / name
        if path.exists():
            code = path.read_text(encoding="utf-8")
            chunks.append(f"// ===== MODULE: {name} =====\n{code.strip()}\n")
            included.append(name)

    if not chunks:
        print("Error: no source modules found in src/", file=sys.stderr)
        sys.exit(1)

    bundled = "\n".join(chunks)
    html = HTML_TEMPLATE.replace("__BUNDLED_JS__", bundled)
    OUT_HTML.write_text(html, encoding="utf-8")
    print(f"Built {OUT_HTML} ({len(html)} bytes) from {len(included)} modules: {', '.join(included)}")


if __name__ == "__main__":
    build()
