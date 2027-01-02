"""Builds the completely self-contained single-file index.html from src/ modules."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
TEMPLATE = SRC / "template.html"
OUTPUT = ROOT / "index.html"

# Ordered list of source modules; skips files that don't exist yet (for staged build)
MODULE_ORDER = [
    "constants.js",
    "physics.js",
    "prediction.js",
    "rules.js",
    "ai.js",
    "audio.js",
    "renderer.js",
    "input.js",
    "ui.js",
    "main.js",
]


def build() -> Path:
    template_text = TEMPLATE.read_text(encoding="utf-8")
    chunks: list[str] = []
    loaded: list[str] = []
    for name in MODULE_ORDER:
        path = SRC / name
        if path.exists():
            code = path.read_text(encoding="utf-8").strip()
            chunks.append(f"// >>> MODULE: {name}\n{code}\n// <<< MODULE: {name}")
            loaded.append(name)

    combined = "\n\n".join(chunks)
    if "/* __INLINE_SCRIPTS__ */" not in template_text:
        raise RuntimeError("Missing /* __INLINE_SCRIPTS__ */ placeholder in template.html")

    html = template_text.replace("/* __INLINE_SCRIPTS__ */", combined, 1)
    OUTPUT.write_text(html, encoding="utf-8")
    print(f"Built {OUTPUT.name} ({len(html):,} chars) from modules: {', '.join(loaded)}")
    return OUTPUT


if __name__ == "__main__":
    build()
