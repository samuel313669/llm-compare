"""Bundle modular sources in src/ into one standalone, zero-dependency index.html."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"


def build():
    template = (SRC / "index.template.html").read_text(encoding="utf-8")
    styles = (SRC / "styles.css").read_text(encoding="utf-8")
    scripts = "\n\n".join([
        (SRC / "engine.js").read_text(encoding="utf-8"),
        (SRC / "patterns.js").read_text(encoding="utf-8"),
        (SRC / "renderer.js").read_text(encoding="utf-8"),
        (SRC / "app.js").read_text(encoding="utf-8"),
    ])

    assert "/*__INLINE_STYLES__*/" in template, "Missing /*__INLINE_STYLES__*/ placeholder"
    assert "/*__INLINE_SCRIPTS__*/" in template, "Missing /*__INLINE_SCRIPTS__*/ placeholder"
    # Prevent accidental </script> termination inside inline JS
    safe_scripts = scripts.replace("</script", "<\\/script")

    html = (
        template
        .replace("/*__INLINE_STYLES__*/", styles)
        .replace("/*__INLINE_SCRIPTS__*/", safe_scripts)
    )
    OUT.write_text(html, encoding="utf-8")
    size_kb = OUT.stat().st_size / 1024
    print(f"Built standalone {OUT.name} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build()
