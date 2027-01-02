"""Build script to assemble the modular sources into a 100% standalone index.html.

Zero external runtime dependencies: all CSS, GLSL shaders, Camera, UI, and WebGL Engine
are embedded inline so index.html opens cleanly via file:// in any modern browser.
"""

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"


def safe_inline_script(js_text: str) -> str:
    """Prevent accidental </script> termination inside inline JS blocks."""
    return re.sub(r"</script", r"<\/script", js_text, flags=re.IGNORECASE)


def build() -> pathlib.Path:
    css = (SRC / "styles.css").read_text(encoding="utf-8")
    shaders_js = safe_inline_script((SRC / "shaders.js").read_text(encoding="utf-8"))
    camera_js = safe_inline_script((SRC / "camera.js").read_text(encoding="utf-8"))
    ui_js = safe_inline_script((SRC / "ui.js").read_text(encoding="utf-8"))
    engine_js = safe_inline_script((SRC / "engine.js").read_text(encoding="utf-8"))

    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>3D 曼德尔球分形雕塑 · Mandelbulb Raymarching</title>
  <style>
{css}
  </style>
</head>
<body>
  <canvas id="mandelbulb-canvas" aria-label="3D 曼德尔球分形雕塑实时 WebGL 画布"></canvas>
  <div id="ui-root"></div>

  <script>
// === Module 1: GLSL Raymarching Shaders ===
{shaders_js}

// === Module 2: 360° Orbital Camera & Canyon Proximity Controller ===
{camera_js}

// === Module 3: Control Panel & Auto-Breathing Morph Animation ===
{ui_js}

// === Module 4: Pure Native WebGL Runtime Engine ===
{engine_js}
  </script>
</body>
</html>
"""

    # Sanity check: ensure zero external network references in built HTML
    forbidden = re.findall(r"""(?:src|href)\s*=\s*["']https?://""", html, flags=re.IGNORECASE)
    if forbidden:
        raise RuntimeError(f"Standalone check failed! External URLs found: {forbidden}")

    OUT.write_text(html, encoding="utf-8")
    print(f"Built standalone single-file HTML: {OUT} ({OUT.stat().st_size:,} bytes)")
    return OUT


if __name__ == "__main__":
    try:
        build()
    except Exception as exc:
        print(f"BUILD FAILED: {exc}", file=sys.stderr)
        sys.exit(1)
