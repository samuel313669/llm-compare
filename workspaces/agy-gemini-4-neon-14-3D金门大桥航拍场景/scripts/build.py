#!/usr/bin/env python3
"""
Deterministic single-file HTML assembler for the 3D Golden Gate Bridge scene.

Reads modular ES source files from src/ in topological dependency order,
strips internal relative imports/exports while preserving Three.js CDN imports,
and emits a 100% self-contained single-file `index.html` with `<script type="importmap">`.
"""

from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "src"
OUT_FILE = ROOT / "index.html"

# Ordered module list (automatically skips modules not yet created in earlier phases)
MODULE_ORDER = [
    "config.js",
    "core/scene.js",
    "bridge/materials.js",
    "bridge/towers.js",
    "bridge/cables.js",
    "bridge/deck.js",
    "env/water.js",
    "env/terrain_sky.js",
    "env/traffic.js",
    "systems/lighting.js",
    "systems/camera.js",
    "ui/hud.js",
    "main.js",
]

IMPORT_LINE_RE = re.compile(
    r"^\s*import\s+(?:.+?\s+from\s+)?['\"]([^'\"]+)['\"]\s*;?\s*$",
    re.MULTILINE,
)

EXPORT_PREFIX_RE = re.compile(
    r"^(\s*)export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)",
    re.MULTILINE,
)


def extract_and_strip_module(source: str, rel_path: str) -> tuple[list[str], str]:
    """Separate external Three.js imports from local relative imports and inline the body."""
    external_imports: list[str] = []
    kept_lines: list[str] = []

    for line in source.splitlines():
        m = IMPORT_LINE_RE.match(line)
        if m:
            spec = m.group(1)
            if spec.startswith("."):
                # Internal module import -> omitted because all modules are concatenated in order
                continue
            external_imports.append(line.strip())
            continue
        kept_lines.append(line)

    body = "\n".join(kept_lines)
    body = EXPORT_PREFIX_RE.sub(r"\1", body)
    return external_imports, f"// === Module: src/{rel_path} ===\n{body.strip()}\n"


def deduplicate_imports(import_lines: list[str]) -> str:
    """Deduplicate identical external ES module imports cleanly."""
    seen: set[str] = set()
    ordered: list[str] = []
    for line in import_lines:
        normalized = re.sub(r"\s+", " ", line).strip()
        if normalized not in seen:
            seen.add(normalized)
            ordered.append(normalized)
    return "\n".join(ordered)


def load_styles() -> str:
    css_path = SRC_DIR / "ui" / "styles.css"
    if css_path.exists():
        return css_path.read_text(encoding="utf-8").strip()
    return """
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
html, body {
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #0a0f1c;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  color: #f3f5f8;
  user-select: none;
}
#canvas-container {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
}
#canvas-container canvas {
  display: block;
  width: 100%;
  height: 100%;
}
#loading-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  background: radial-gradient(circle at 50% 45%, #1d263b 0%, #080d18 100%);
  z-index: 100;
  transition: opacity 0.7s ease, visibility 0.7s ease;
}
#loading-overlay.hidden {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}
.loader-title {
  font-size: 15px;
  letter-spacing: 0.28em;
  text-transform: uppercase;
  color: #e8b08a;
}
.loader-bar {
  width: 180px;
  height: 2px;
  background: rgba(255, 255, 255, 0.14);
  overflow: hidden;
  border-radius: 2px;
}
.loader-bar::after {
  content: "";
  display: block;
  width: 45%;
  height: 100%;
  background: linear-gradient(90deg, transparent, #c0362c, #ffb86c);
  animation: slide 1.1s infinite ease-in-out;
}
@keyframes slide {
  0% { transform: translateX(-120%); }
  100% { transform: translateX(280%); }
}
""".strip()


def load_hud_markup() -> str:
    hud_html_path = SRC_DIR / "ui" / "hud.html"
    if hud_html_path.exists():
        return hud_html_path.read_text(encoding="utf-8").strip()
    return """
  <div id="scene-badge" class="scene-badge" aria-label="Scene Title">
    <span class="badge-dot"></span>
    <div class="badge-text">
      <div class="badge-title">GOLDEN GATE BRIDGE</div>
      <div class="badge-sub">SAN FRANCISCO BAY · AERIAL VIEW</div>
    </div>
  </div>
""".strip()


def build() -> pathlib.Path:
    all_external_imports: list[str] = []
    module_chunks: list[str] = []

    for rel in MODULE_ORDER:
        path = SRC_DIR / rel
        if not path.exists():
            continue
        source = path.read_text(encoding="utf-8")
        ext_imports, chunk = extract_and_strip_module(source, rel)
        all_external_imports.extend(ext_imports)
        module_chunks.append(chunk)

    imports_block = deduplicate_imports(all_external_imports)
    code_block = "\n\n".join(module_chunks)
    styles = load_styles()
    hud_markup = load_hud_markup()

    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>3D 旧金山金门大桥海湾航拍场景 · Golden Gate Bridge Aerial</title>
  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230d182b'/%3E%3Cpath d='M9 6v20M23 6v20M3 20h26M3 14q6 5 6-6q7 14 14 0q0 11 6 6' stroke='%23C0362C' stroke-width='2.2' fill='none' stroke-linecap='round'/%3E%3C/svg%3E" />
  <style>
{styles}
  </style>
  <script type="importmap">
  {{
    "imports": {{
      "three": "https://cdn.jsdelivr.net/npm/three@0.168.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.168.0/examples/jsm/"
    }}
  }}
  </script>
</head>
<body>
  <div id="canvas-container"></div>

  <div id="loading-overlay">
    <div class="loader-title">GOLDEN GATE BRIDGE</div>
    <div class="loader-bar"></div>
  </div>

{hud_markup}

  <script type="module">
{imports_block}

{code_block}
  </script>
</body>
</html>
"""
    OUT_FILE.write_text(html, encoding="utf-8")
    return OUT_FILE


if __name__ == "__main__":
    out = build()
    print(f"Built standalone HTML: {out} ({out.stat().st_size:,} bytes)")
