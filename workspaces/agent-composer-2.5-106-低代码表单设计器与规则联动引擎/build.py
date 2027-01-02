# -*- coding: utf-8 -*-
"""FormForge Low-Code 单文件构建脚本：把 src/ 下的模块拼成完全自包含的 formforge-lowcode.html。"""
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "formforge-lowcode.html"

JS_PARTS = [
    "util.js",
    "icons.js",
    "templates.js",
    "expr.js",
    "schema.js",
    "engine.js",
    "store.js",
    "render-topbar.js",
    "render-palette.js",
    "render-design.js",
    "render-inspector.js",
    "rule-editor.js",
    "render-preview.js",
    "render-schema.js",
    "modals.js",
    "events-design.js",
    "events-rule-editor.js",
    "events-preview.js",
    "events-schema.js",
    "init.js",
]


def build() -> pathlib.Path:
    css = (SRC / "styles.css").read_text(encoding="utf-8")
    html = (SRC / "index.template.html").read_text(encoding="utf-8")
    chunks = []
    for name in JS_PARTS:
        path = SRC / "js" / name
        if path.exists():
            chunks.append(f"\n/* ============================================================\n   {name}\n   ============================================================ */\n")
            chunks.append(path.read_text(encoding="utf-8"))
    script = "(function () {\n'use strict';\n" + "\n".join(chunks) + "\n})();\n"
    if "</script" in script.lower():
        script = script.replace("</script", "<\\/script")
    html = html.replace("/*__STYLES__*/", css).replace("/*__SCRIPT__*/", script)
    OUT.write_text(html, encoding="utf-8")
    size_kb = OUT.stat().st_size / 1024
    print(f"[build] {OUT.name}  {size_kb:.1f} KB  ({len(script.splitlines())} JS lines)")
    return OUT


if __name__ == "__main__":
    build()