"""Bundle src/* modules into standalone single-file index.html."""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

MODULE_ORDER = [
    "constants.js",
    "textures.js",
    "world.js",
    "physics.js",
    "interaction.js",
    "environment.js",
    "ui.js",
    "main.js",
]

HTML_TEMPLATE = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Mini Minecraft — 3D 体素沙盒世界</title>
  <style>
{css}
  </style>
  <script type="importmap">
    {{
      "imports": {{
        "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
        "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
      }}
    }}
  </script>
</head>
<body>
  <canvas id="game-canvas"></canvas>

  <div id="hud">
    <div class="hud-card">
      <div class="hud-metrics">
        <span id="hud-fps">FPS: --</span>
        <span id="hud-coords">XYZ: 0.0, 0.0, 0.0</span>
        <span id="hud-time" class="hud-pill">白天</span>
        <span id="hud-fly" class="hud-pill" style="display:none">飞行中</span>
      </div>
      <div class="hud-hints" style="margin-top:4px">
        <kbd>WASD</kbd> 移动 · <kbd>空格</kbd> 跳跃 / 双击飞行 · <kbd>Shift</kbd> 下降/潜行<br>
        <kbd>左键</kbd> 破坏 · <kbd>右键</kbd> 建造 · <kbd>1-9/0</kbd> 滚轮切方块 · <kbd>T</kbd> 锁白天 · <kbd>R</kbd> 重置
      </div>
    </div>
    <div class="hud-actions">
      <button id="btn-day-lock" class="hud-btn" type="button">锁定白天 (T)</button>
      <button id="btn-reset" class="hud-btn" type="button">重置世界 (R)</button>
    </div>
  </div>

  <div id="crosshair" class="hidden" aria-hidden="true"></div>

  <div id="hotbar-wrap">
    <div id="hotbar-label">草方块</div>
    <div id="hotbar" role="toolbar" aria-label="快捷物品栏"></div>
  </div>

  <div id="overlay">
    <div class="overlay-panel">
      <div class="overlay-title">3D 体素沙盒世界</div>
      <div class="overlay-sub">
        程序化像素纹理 · 48×48 起伏丘陵与水面<br>
        点击开始进入第一人称指针锁定模式，按 <strong>Esc</strong> 暂停释放鼠标
      </div>
      <button id="play-btn" type="button">点击进入世界</button>
      <div class="overlay-grid">
        <div><strong>WASD</strong> 水平移动</div>
        <div><strong>鼠标</strong> 环视瞄准</div>
        <div><strong>空格</strong> 跳跃 / 双击飞行</div>
        <div><strong>Shift</strong> 下降 / 潜行</div>
        <div><strong>左键</strong> 破坏并爆出像素粒子</div>
        <div><strong>右键</strong> 沿表面外法线放置</div>
        <div><strong>1–9 / 0 / 滚轮</strong> 切换方块</div>
        <div><strong>T / R</strong> 锁白天 / 重置世界</div>
      </div>
    </div>
  </div>

  <div id="toast" role="status" aria-live="polite"></div>

  <script type="module">
import * as THREE from 'three';
import {{ PointerLockControls }} from 'three/addons/controls/PointerLockControls.js';

{js}
  </script>
</body>
</html>
"""


def build() -> Path:
    css = (SRC / "style.css").read_text(encoding="utf-8").strip()
    parts = []
    for name in MODULE_ORDER:
        path = SRC / name
        if not path.exists():
            continue
        code = path.read_text(encoding="utf-8").strip()
        parts.append(f"// ==================== {name} ====================\n{code}")
    js = "\n\n".join(parts)
    html = HTML_TEMPLATE.format(css=css, js=js)
    OUT.write_text(html, encoding="utf-8")
    print(f"Built {OUT} ({len(html):,} bytes, {len(parts)} modules)")
    return OUT


if __name__ == "__main__":
    build()
