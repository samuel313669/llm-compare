#!/usr/bin/env python3
"""Bundle modular vanilla HTML/CSS/JS sources into a standalone index.html."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"


def build() -> Path:
    template = (SRC / "template.html").read_text(encoding="utf-8")
    styles = (SRC / "styles.css").read_text(encoding="utf-8")
    simulation = (SRC / "simulation.js").read_text(encoding="utf-8")
    renderer = (SRC / "renderer.js").read_text(encoding="utf-8")
    ui = (SRC / "ui.js").read_text(encoding="utf-8")

    # Escape accidental closing script tags if any appear in JS strings.
    js_bundle = "\n\n".join(
        [
            "// ===== Simulation Core & Spatial Grid =====",
            simulation.strip(),
            "// ===== Dusk Canvas Renderer =====",
            renderer.strip(),
            "// ===== Interactive Controls & App Boot =====",
            ui.strip(),
        ]
    ).replace("</script>", "<\\/script>")

    html = template.replace("/* __INLINE_STYLES__ */", styles.strip())
    html = html.replace("/* __INLINE_SCRIPTS__ */", js_bundle)

    if "/* __INLINE_STYLES__ */" in html or "/* __INLINE_SCRIPTS__ */" in html:
        raise RuntimeError("Template placeholder substitution failed")

    OUT.write_text(html, encoding="utf-8")
    print(f"Built {OUT} ({OUT.stat().st_size:,} bytes)")
    return OUT


if __name__ == "__main__":
    build()
