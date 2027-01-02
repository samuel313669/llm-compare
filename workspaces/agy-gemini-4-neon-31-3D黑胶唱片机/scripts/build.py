"""
Builds the standalone single-file index.html from src/ modules.
Zero external build dependencies (Python 3 stdlib only).
"""
from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

# Deterministic topological module bundle order (only existing files are included)
MODULE_ORDER = [
    "config.js",
    "textures.js",
    "audioEngine.js",
    "turntableModel.js",
    "scene.js",
    "interaction.js",
    "ui.js",
    "main.js",
]

IMPORT_RE = re.compile(
    r"^\s*import\s+(.+?)\s+from\s+['\"]([^'\"]+)['\"]\s*;?\s*$",
    re.MULTILINE,
)
EXPORT_DECL_RE = re.compile(
    r"^(\s*)export\s+(?=(?:async\s+)?(?:function|class|const|let|var)\b)",
    re.MULTILINE,
)
EXPORT_DEFAULT_RE = re.compile(r"^\s*export\s+default\s+", re.MULTILINE)


def process_modules() -> str:
    external_imports: list[str] = []
    seen_external: set[str] = set()
    bodies: list[str] = []

    for mod_name in MODULE_ORDER:
        mod_path = SRC / mod_name
        if not mod_path.exists():
            continue
        code = mod_path.read_text(encoding="utf-8")

        # Separate external CDN imports (three, three/addons/...) from internal ./ imports
        def handle_import(match: re.Match[str]) -> str:
            spec = match.group(2)
            full_line = match.group(0).strip()
            if spec.startswith("./") or spec.startswith("../"):
                return ""
            if full_line not in seen_external:
                seen_external.add(full_line)
                external_imports.append(full_line)
            return ""

        code = IMPORT_RE.sub(handle_import, code)
        code = EXPORT_DECL_RE.sub(r"\1", code)
        code = EXPORT_DEFAULT_RE.sub("", code)
        bodies.append(f"// ===== Module: {mod_name} =====\n{code.strip()}")

    header = "\n".join(external_imports)
    joined_bodies = "\n\n".join(bodies)
    return f"{header}\n\n{joined_bodies}\n"


def build() -> pathlib.Path:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")
    js = process_modules()

    if "/*__INLINE_CSS__*/" not in template or "/*__INLINE_JS__*/" not in template:
        raise RuntimeError("src/template.html is missing inline placeholders")

    html = template.replace("/*__INLINE_CSS__*/", css).replace("/*__INLINE_JS__*/", js)
    OUT.write_text(html, encoding="utf-8")
    print(f"Built {OUT} ({OUT.stat().st_size:,} bytes)")
    return OUT


if __name__ == "__main__":
    build()
