#!/usr/bin/env python3
"""Build self-contained single-file Windows 95 Desktop OS HTML (index.html)."""

from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

CSS_ORDER = [
    "css/win95.css",
]

JS_ORDER = [
    "js/core.js",
    "js/icons.js",
    "js/vfs.js",
    "js/dialog.js",
    "js/wm.js",
    "js/taskbar.js",
    "js/desktop.js",
]


def read_if_exists(path: Path) -> str:
    if path.exists():
        return path.read_text(encoding="utf-8")
    return ""


def build() -> Path:
    css_parts = []
    for rel in CSS_ORDER:
        p = SRC / rel
        if p.exists():
            css_parts.append(f"/* === {rel} === */\n" + p.read_text(encoding="utf-8"))

    apps_dir = SRC / "apps"
    if apps_dir.exists():
        for css_file in sorted(apps_dir.glob("*.css")):
            rel = f"apps/{css_file.name}"
            css_parts.append(f"/* === {rel} === */\n" + css_file.read_text(encoding="utf-8"))

    js_parts = []
    for rel in JS_ORDER:
        p = SRC / rel
        if p.exists():
            js_parts.append(f"// === {rel} ===\n" + p.read_text(encoding="utf-8"))

    if apps_dir.exists():
        for js_file in sorted(apps_dir.glob("*.js")):
            rel = f"apps/{js_file.name}"
            js_parts.append(f"// === {rel} ===\n" + js_file.read_text(encoding="utf-8"))

    main_js = SRC / "js/main.js"
    if main_js.exists():
        js_parts.append("// === js/main.js ===\n" + main_js.read_text(encoding="utf-8"))

    combined_css = "\n\n".join(css_parts)
    combined_js = "\n\n".join(js_parts)

    html = f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Windows 95</title>
  <style>
{combined_css}
  </style>
</head>
<body>
  <div id="win95-root" class="win95-root">
    <div id="desktop" class="desktop" tabindex="0" aria-label="Windows 95 桌面">
      <div id="desktop-icons" class="desktop-icons" role="list"></div>
      <div id="desktop-marquee" class="desktop-marquee" hidden></div>
    </div>
    <div id="windows-layer" class="windows-layer"></div>
    <div id="modal-layer" class="modal-layer"></div>
    <div id="context-menu-layer" class="context-menu-layer"></div>
    <div id="start-menu-layer" class="start-menu-layer"></div>
    <div id="taskbar" class="taskbar" role="toolbar" aria-label="任务栏"></div>
    <div id="power-screen" class="power-screen" hidden></div>
  </div>
  <script>
{combined_js}
  </script>
</body>
</html>
"""
    OUT.write_text(html, encoding="utf-8")
    return OUT


def verify(html_path: Path) -> list[str]:
    text = html_path.read_text(encoding="utf-8")
    errors = []

    if re.search(r"<script[^>]+src=", text, re.IGNORECASE):
        errors.append("Found external <script src=...> tag")
    if re.search(r"<link[^>]+href=", text, re.IGNORECASE):
        errors.append("Found external <link href=...> tag")
    if re.search(r"<img[^>]+src=['\"]https?://", text, re.IGNORECASE):
        errors.append("Found external image URL")
    if re.search(r"url\(['\"]?https?://", text, re.IGNORECASE):
        errors.append("Found external CSS url()")
    for forbidden in ["此处省略", "TODO:", "FIXME:", "placeholder implementation"]:
        if forbidden in text:
            errors.append(f"Found forbidden placeholder string: {forbidden}")

    # Allow only SVG namespace URIs (http://www.w3.org/2000/svg)
    urls = re.findall(r"https?://[^\s'\"<>)]+", text)
    bad_urls = [u for u in urls if not u.startswith("http://www.w3.org/2000/svg")]
    if bad_urls:
        errors.append(f"Found unexpected external URLs: {bad_urls[:5]}")

    return errors


if __name__ == "__main__":
    out_path = build()
    print(f"Built {out_path} ({out_path.stat().st_size:,} bytes)")
    if "--verify" in sys.argv:
        errs = verify(out_path)
        if errs:
            print("VERIFICATION FAILED:")
            for e in errs:
                print(f"  - {e}")
            sys.exit(1)
        print("VERIFICATION PASSED: 100% self-contained single-file HTML.")
