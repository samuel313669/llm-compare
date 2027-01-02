#!/usr/bin/env python3
"""Assemble modular src/ files into a standalone single-file index.html."""

from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

MODULE_ORDER = [
    "data.js",
    "textures.js",
    "environment.js",
    "solar-system.js",
    "controls.js",
    "hud.js",
    "main.js",
]

RELATIVE_IMPORT_RE = re.compile(
    r"^\s*import\s+(?:[\s\S]*?\s+from\s+)?['\"]\./[^'\"]+['\"]\s*;?\s*$",
    re.MULTILINE,
)
THREE_IMPORT_RE = re.compile(
    r"^\s*import\s+[\s\S]*?\s+from\s+['\"]three(?:/[^'\"]*)?['\"]\s*;?\s*$",
    re.MULTILINE,
)
EXPORT_DECL_RE = re.compile(
    r"^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)",
    re.MULTILINE,
)
EXPORT_BLOCK_RE = re.compile(r"^\s*export\s*\{[^}]*\}\s*;?\s*$", re.MULTILINE)


def strip_module_glue(code: str, three_imports: list[str], seen_imports: set[str]) -> str:
    """Collect Three.js imports and strip internal relative imports / exports."""
    for match in THREE_IMPORT_RE.finditer(code):
        stmt = match.group(0).strip()
        if not stmt.endswith(";"):
            stmt += ";"
        if stmt not in seen_imports:
            seen_imports.add(stmt)
            three_imports.append(stmt)

    cleaned = THREE_IMPORT_RE.sub("", code)
    cleaned = RELATIVE_IMPORT_RE.sub("", cleaned)
    cleaned = EXPORT_BLOCK_RE.sub("", cleaned)
    cleaned = EXPORT_DECL_RE.sub("", cleaned)
    return cleaned.strip()


def build(require_all: bool = False) -> pathlib.Path:
    template = (SRC / "ui-template.html").read_text(encoding="utf-8")
    styles = (SRC / "styles.css").read_text(encoding="utf-8")

    three_imports: list[str] = []
    seen_imports: set[str] = set()
    sections: list[str] = []
    missing: list[str] = []

    for filename in MODULE_ORDER:
        mod_path = SRC / filename
        if not mod_path.exists():
            missing.append(filename)
            if require_all:
                raise FileNotFoundError(f"Missing required module: {mod_path}")
            continue
        raw = mod_path.read_text(encoding="utf-8")
        cleaned = strip_module_glue(raw, three_imports, seen_imports)
        sections.append(f"// ===== Module: {filename} =====\n{cleaned}")

    if not three_imports:
        three_imports = [
            "import * as THREE from 'three';",
            "import { OrbitControls } from 'three/addons/controls/OrbitControls.js';",
        ]

    header_imports = "\n".join(three_imports)
    bundle_js = f"{header_imports}\n\n" + "\n\n".join(sections) + "\n"

    if "/*__INLINE_STYLES__*/" not in template:
        raise ValueError("Template missing /*__INLINE_STYLES__*/ placeholder")
    if "/*__INLINE_SCRIPTS__*/" not in template:
        raise ValueError("Template missing /*__INLINE_SCRIPTS__*/ placeholder")

    output_html = template.replace("/*__INLINE_STYLES__*/", styles)
    output_html = output_html.replace("/*__INLINE_SCRIPTS__*/", bundle_js)

    OUT.write_text(output_html, encoding="utf-8")
    status = "complete" if not missing else f"partial (pending: {', '.join(missing)})"
    print(f"Built {OUT.name} ({len(output_html):,} chars) [{status}]")
    return OUT


if __name__ == "__main__":
    build(require_all="--all" in sys.argv[1:])
