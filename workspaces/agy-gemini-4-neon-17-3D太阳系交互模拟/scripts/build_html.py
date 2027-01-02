"""Assemble modular src/ files into a standalone single-file index.html."""

from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

MODULE_ORDER = [
    SRC / "data" / "solarData.js",
    SRC / "textures" / "planetTextures.js",
    SRC / "scene" / "celestialSystem.js",
    SRC / "ui" / "hudController.js",
    SRC / "main.js",
]

CSS_FILES = [
    SRC / "styles" / "hud.css",
]

RELATIVE_IMPORT_RE = re.compile(
    r"^[ \t]*import\s+(?:[\s\S]*?\s+from\s+)?['\"]\.\.?/[^'\"]+['\"]\s*;?[ \t]*\r?\n?",
    re.MULTILINE,
)
EXTERNAL_IMPORT_RE = re.compile(
    r"^[ \t]*import\s+[\s\S]*?\s+from\s+['\"](three(?:/[^'\"]*)?)['\"]\s*;?[ \t]*\r?\n?",
    re.MULTILINE,
)
EXPORT_DECL_RE = re.compile(
    r"^([ \t]*)export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)",
    re.MULTILINE,
)
EXPORT_LIST_RE = re.compile(
    r"^[ \t]*export\s*\{[\s\S]*?\}\s*;?[ \t]*\r?\n?",
    re.MULTILINE,
)


def strip_module_glue(code: str) -> tuple[list[str], str]:
    """Extract Three.js external imports and strip relative imports / export keywords."""
    external_imports: list[str] = []

    def _collect_external(match: re.Match[str]) -> str:
        stmt = match.group(0).strip()
        if stmt not in external_imports:
            external_imports.append(stmt)
        return ""

    code = EXTERNAL_IMPORT_RE.sub(_collect_external, code)
    code = RELATIVE_IMPORT_RE.sub("", code)
    code = EXPORT_DECL_RE.sub(r"\1", code)
    code = EXPORT_LIST_RE.sub("", code)
    return external_imports, code.strip()


def build_html() -> pathlib.Path:
    css_chunks: list[str] = []
    for css_path in CSS_FILES:
        if css_path.exists():
            css_chunks.append(f"/* === {css_path.relative_to(ROOT).as_posix()} === */\n" + css_path.read_text(encoding="utf-8").strip())

    all_external_imports: list[str] = []
    js_chunks: list[str] = []

    for mod_path in MODULE_ORDER:
        if not mod_path.exists():
            continue
        raw = mod_path.read_text(encoding="utf-8")
        exts, body = strip_module_glue(raw)
        for ext in exts:
            if ext not in all_external_imports:
                all_external_imports.append(ext)
        if body:
            rel = mod_path.relative_to(ROOT).as_posix()
            js_chunks.append(f"// ============================================================================\n// Module: {rel}\n// ============================================================================\n{body}")

    # Guarantee canonical external imports appear cleanly once
    if not any("from 'three'" in imp or 'from "three"' in imp for imp in all_external_imports):
        all_external_imports.insert(0, "import * as THREE from 'three';")
    if not any("OrbitControls.js" in imp for imp in all_external_imports):
        all_external_imports.append("import { OrbitControls } from 'three/addons/controls/OrbitControls.js';")

    # Deduplicate while preserving order
    dedup_imports = list(dict.fromkeys(all_external_imports))

    css_block = "\n\n".join(css_chunks) if css_chunks else """* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 100%; height: 100%; overflow: hidden; background: #02040a; color: #e6f1ff; font-family: system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif; }
#canvas-container { position: fixed; inset: 0; width: 100vw; height: 100vh; }"""

    js_block = "\n\n".join(dedup_imports) + "\n\n" + "\n\n".join(js_chunks)

    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>3D 太阳系全景交互探索器</title>
  <script type="importmap">
  {{
    "imports": {{
      "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
    }}
  }}
  </script>
  <style>
{css_block}
  </style>
</head>
<body>
  <div id="canvas-container" aria-label="3D 太阳系全景交互画布"></div>
  <div id="labels-layer" aria-hidden="true"></div>
  <div id="hud-root"></div>

  <script type="module">
{js_block}
  </script>
</body>
</html>
"""
    OUT.write_text(html, encoding="utf-8")
    return OUT


if __name__ == "__main__":
    out = build_html()
    print(f"Built {out} ({out.stat().st_size} bytes)")
    sys.exit(0)
