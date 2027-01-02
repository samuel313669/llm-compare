"""Bundle src/* into the single self-contained index.html deliverable."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"

MODULES = ["core.js", "world.js", "brain.js", "creatures.js", "render.js", "ui.js", "main.js"]


def main():
    template = (SRC / "index.template.html").read_text(encoding="utf-8")
    css = (SRC / "styles.css").read_text(encoding="utf-8")
    js_parts = []
    for name in MODULES:
        p = SRC / name
        if p.exists():
            js_parts.append(f"// ══════════════════ {name} ══════════════════\n" + p.read_text(encoding="utf-8"))
    js = "(function () {\n'use strict';\n" + "\n\n".join(js_parts) + "\n})();"
    html = template.replace("/*__STYLES__*/", css).replace("/*__SCRIPTS__*/", js)
    if "</script>" in js:
        raise SystemExit("JS contains forbidden </script> sequence")
    OUT.write_text(html, encoding="utf-8")
    print(f"Built {OUT.name}: {len(html):,} chars, {len(MODULES)} modules")


if __name__ == "__main__":
    main()