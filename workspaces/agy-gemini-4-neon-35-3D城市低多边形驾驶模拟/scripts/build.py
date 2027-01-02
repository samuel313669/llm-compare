"""
Zero-dependency bundler that assembles modular ES files from src/ into a single
standalone index.html using <script type="importmap"> for Three.js CDN.
"""

from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT_HTML = ROOT / "index.html"

# Ordered list of source modules (only existing ones are included so early phases build cleanly)
MODULE_ORDER = [
    "config.js",
    "city.js",
    "props.js",
    "vfx.js",
    "car.js",
    "physics.js",
    "lighting.js",
    "camera.js",
    "audio.js",
    "hud.js",
    "main.js",
]

IMPORT_THREE_RE = re.compile(r"^\s*import\s+\*\s+as\s+THREE\s+from\s+['\"]three['\"]\s*;?\s*$", re.MULTILINE)
LOCAL_IMPORT_RE = re.compile(
    r"^\s*import\s+(?:[\s\S]*?)\s+from\s+['\"]\./[^'\"]+['\"]\s*;?\s*$",
    re.MULTILINE,
)
EXPORT_DECL_RE = re.compile(
    r"^(\s*)export\s+(?=(?:default\s+)?(?:function|async\s+function|class|const|let|var)\b)",
    re.MULTILINE,
)
EXPORT_DEFAULT_RE = re.compile(r"^(\s*)export\s+default\s+", re.MULTILINE)
EXPORT_LIST_RE = re.compile(r"^\s*export\s*\{[^}]*\}\s*;?\s*$", re.MULTILINE)


def strip_module_wrappers(code: str, filename: str) -> str:
    code = IMPORT_THREE_RE.sub("", code)
    code = LOCAL_IMPORT_RE.sub("", code)
    code = EXPORT_DECL_RE.sub(r"\1", code)
    code = EXPORT_DEFAULT_RE.sub(r"\1", code)
    code = EXPORT_LIST_RE.sub("", code)
    return f"// ==================== {filename} ====================\n{code.strip()}\n"


def build() -> Path:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")

    js_parts = ["import * as THREE from 'three';\n"]
    included = []
    for mod in MODULE_ORDER:
        mod_path = SRC / mod
        if mod_path.exists():
            raw = mod_path.read_text(encoding="utf-8")
            js_parts.append(strip_module_wrappers(raw, mod))
            included.append(mod)

    bundled_js = "\n".join(js_parts)

    # Sanity check: ensure no leftover relative imports
    leftover = LOCAL_IMPORT_RE.findall(bundled_js)
    if leftover:
        raise RuntimeError(f"Unstripped local imports found: {leftover}")

    html = template.replace("/*__INLINE_CSS__*/", css).replace("/*__INLINE_JS__*/", bundled_js)
    OUT_HTML.write_text(html, encoding="utf-8")
    print(f"Built {OUT_HTML.name} ({len(html):,} bytes) from modules: {', '.join(included)}")
    return OUT_HTML


if __name__ == "__main__":
    build()
