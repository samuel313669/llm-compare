"""
SkyVoyager Single-File HTML Bundler
Bundles modular ES files in src/ into a standalone, zero-local-dependency index.html
that loads Three.js via <script type="importmap"> CDN.
"""

import os
import re
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
SRC_DIR = os.path.join(ROOT, "src")
TEMPLATE_PATH = os.path.join(SRC_DIR, "template.html")
OUTPUT_PATH = os.path.join(ROOT, "index.html")

# Topological dependency order
MODULE_ORDER = [
    ("config", "config.js"),
    ("terrain", "terrain.js"),
    ("aircraft", "aircraft.js"),
    ("world", "world.js"),
    ("flightPhysics", "flightPhysics.js"),
    ("hud", "hud.js"),
    ("audio", "audio.js"),
    ("main", "main.js"),
]

# Matches single-line or multi-line ESM imports
IMPORT_THREE_RE = re.compile(
    r"^\s*import\s+\*\s+as\s+THREE\s+from\s+['\"]three['\"]\s*;?\s*$",
    re.MULTILINE,
)
LOCAL_IMPORT_RE = re.compile(
    r"^\s*import\s*\{([^}]+)\}\s*from\s*['\"]\./([A-Za-z0-9_]+)\.js['\"]\s*;?\s*$",
    re.MULTILINE | re.DOTALL,
)
EXPORT_DECL_RE = re.compile(
    r"^(\s*)export\s+(const|let|var|function|class)\s+([A-Za-z0-9_$]+)",
    re.MULTILINE,
)


def transform_module(mod_key: str, filename: str) -> str:
    path = os.path.join(SRC_DIR, filename)
    with open(path, "r", encoding="utf-8") as f:
        code = f.read()

    # Remove `import * as THREE from 'three';` (provided once at top of <script type="module">)
    code = IMPORT_THREE_RE.sub("", code)

    # Convert local named imports into destructuring from the corresponding IIFE module namespace
    def replace_local_import(match: re.Match) -> str:
        specifiers = match.group(1)
        dep_name = match.group(2)
        # Support `a as b` syntax if ever used
        cleaned = re.sub(r"\s+as\s+", ": ", specifiers)
        cleaned = " ".join(cleaned.split())
        return f"const {{ {cleaned} }} = __mod_{dep_name};"

    code = LOCAL_IMPORT_RE.sub(replace_local_import, code)

    # Collect exported symbol names and strip the `export` keyword
    exports = []

    def replace_export(match: re.Match) -> str:
        indent, kw, name = match.group(1), match.group(2), match.group(3)
        exports.append(name)
        return f"{indent}{kw} {name}"

    code = EXPORT_DECL_RE.sub(replace_export, code)

    # Sanity check: ensure no leftover import/export statements remain
    leftover = re.findall(r"^\s*(?:import|export)\s+.*$", code, re.MULTILINE)
    if leftover:
        raise RuntimeError(f"Unhandled import/export in {filename}: {leftover}")

    indented = "\n".join("  " + line if line.strip() else "" for line in code.strip().splitlines())
    export_obj = ", ".join(exports)
    return (
        f"// ============================================================================\n"
        f"// Module: src/{filename}\n"
        f"// ============================================================================\n"
        f"const __mod_{mod_key} = (() => {{\n"
        f"{indented}\n"
        f"  return {{ {export_obj} }};\n"
        f"}})();\n"
    )


def build():
    with open(TEMPLATE_PATH, "r", encoding="utf-8") as f:
        template = f.read()

    placeholder = "/* __INLINED_APP_BUNDLE__ */"
    if placeholder not in template:
        raise RuntimeError(f"Placeholder {placeholder} not found in {TEMPLATE_PATH}")

    sections = ["import * as THREE from 'three';\n"]
    for mod_key, filename in MODULE_ORDER:
        sections.append(transform_module(mod_key, filename))

    bundle_js = "\n".join(sections)
    final_html = template.replace(placeholder, bundle_js)

    with open(OUTPUT_PATH, "w", encoding="utf-8", newline="\n") as f:
        f.write(final_html)

    size_kb = os.path.getsize(OUTPUT_PATH) / 1024
    print(f"Built standalone single-file HTML: {OUTPUT_PATH} ({size_kb:.1f} KB, {len(MODULE_ORDER)} modules)")


if __name__ == "__main__":
    try:
        build()
    except Exception as exc:
        print("BUILD FAILED:", exc, file=sys.stderr)
        sys.exit(1)
