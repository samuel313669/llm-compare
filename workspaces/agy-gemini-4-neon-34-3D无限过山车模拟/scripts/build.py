#!/usr/bin/env python3
"""
Deterministic single-file bundler for the 3D Sunset Roller Coaster Simulator.
Reads modular JS sources from src/ and emits a 100% standalone index.html
with <script type="importmap"> importing Three.js CDN & OrbitControls.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(ROOT, "src")
OUT_HTML = os.path.join(ROOT, "index.html")

THREE_VERSION = "0.170.0"

# Ordered list of modules to inline when present in src/
MODULE_ORDER = [
    "terrain.js",
    "track.js",
    "physics.js",
    "train.js",
    "environment.js",
    "audio.js",
    "cameraAndHud.js",
    "main.js",
]

RELATIVE_IMPORT_RE = re.compile(
    r"^\s*import\s+(?:[\s\S]*?\s+from\s+)?['\"]\./[^'\"]+['\"]\s*;?\s*$",
    re.MULTILINE,
)
THREE_IMPORT_RE = re.compile(
    r"^\s*import\s+[\s\S]*?\s+from\s+['\"]three(?:/addons/[^'\"]+)?['\"]\s*;?\s*$",
    re.MULTILINE,
)


def strip_module_wrappers(code: str) -> str:
    code = RELATIVE_IMPORT_RE.sub("", code)
    code = THREE_IMPORT_RE.sub("", code)
    # Strip leading 'export ' on declarations (export const/let/var/function/class)
    code = re.sub(r"(?m)^export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)", "", code)
    # Strip standalone `export { ... };`
    code = re.sub(r"(?m)^\s*export\s*\{[^}]*\}\s*;?\s*$", "", code)
    return code.strip()


def load_style() -> str:
    css_path = os.path.join(SRC_DIR, "styles.css")
    if os.path.exists(css_path):
        with open(css_path, "r", encoding="utf-8") as f:
            return f.read().strip()
    return """* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 100%; height: 100%; overflow: hidden; background: #140d1f; font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #fff; }
#canvas-container { position: fixed; inset: 0; width: 100vw; height: 100vh; }
canvas { display: block; width: 100%; height: 100%; }"""


def load_hud_markup() -> str:
    html_path = os.path.join(SRC_DIR, "hud.html")
    if os.path.exists(html_path):
        with open(html_path, "r", encoding="utf-8") as f:
            return f.read().strip()
    return ""


def build():
    chunks = []
    included = []
    for filename in MODULE_ORDER:
        path = os.path.join(SRC_DIR, filename)
        if not os.path.exists(path):
            continue
        with open(path, "r", encoding="utf-8") as f:
            raw = f.read()
        cleaned = strip_module_wrappers(raw)
        chunks.append(f"// ==================== {filename} ====================\n{cleaned}")
        included.append(filename)

    if not chunks:
        print("Error: no source modules found in src/", file=sys.stderr)
        sys.exit(1)

    css = load_style()
    hud_html = load_hud_markup()
    js_body = "\n\n".join(chunks)

    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>3D 落日游乐园过山车第一人称模拟器 | Sunset Hypercoaster</title>
  <style>
{css}
  </style>
  <script type="importmap">
  {{
    "imports": {{
      "three": "https://cdn.jsdelivr.net/npm/three@{THREE_VERSION}/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@{THREE_VERSION}/examples/jsm/"
    }}
  }}
  </script>
</head>
<body>
  <div id="canvas-container"></div>
  {hud_html}
  <script type="module">
import * as THREE from 'three';
import {{ OrbitControls }} from 'three/addons/controls/OrbitControls.js';

{js_body}
  </script>
</body>
</html>
"""
    with open(OUT_HTML, "w", encoding="utf-8", newline="\n") as f:
        f.write(html)
    print(f"Built {OUT_HTML} ({len(html):,} bytes) from {included}")


if __name__ == "__main__":
    build()
