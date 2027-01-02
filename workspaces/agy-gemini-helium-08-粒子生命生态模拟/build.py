"""Bundle modular src/ assets into standalone zero-dependency single-file index.html."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
OUT = ROOT / "index.html"


def build():
    html = (SRC / "template.html").read_text(encoding="utf-8")
    replacements = {
        "/*__INLINE_CSS__*/": (SRC / "ui.css").read_text(encoding="utf-8"),
        "/*__INLINE_PHYSICS__*/": (SRC / "physics.js").read_text(encoding="utf-8"),
        "/*__INLINE_PRESETS__*/": (SRC / "presets.js").read_text(encoding="utf-8"),
        "/*__INLINE_RENDERER__*/": (SRC / "renderer.js").read_text(encoding="utf-8"),
        "/*__INLINE_MATRIX_UI__*/": (SRC / "matrix_ui.js").read_text(encoding="utf-8"),
        "/*__INLINE_APP__*/": (SRC / "app.js").read_text(encoding="utf-8"),
    }
    for token, content in replacements.items():
        assert token in html, f"Missing placeholder {token}"
        html = html.replace(token, content)

    # Guard: ensure zero leftover placeholders and zero external URL dependencies.
    leftover = re.findall(r"/\*__INLINE_[A-Z_]+__\*/", html)
    assert not leftover, f"Unresolved placeholders: {leftover}"
    ext_urls = re.findall(r"""(?:src|href|url)\s*[=(]\s*['"]?\s*https?://""", html, re.I)
    assert not ext_urls, f"External dependencies detected: {ext_urls}"

    OUT.write_text(html, encoding="utf-8")
    print(f"Built standalone single-file {OUT} ({OUT.stat().st_size:,} bytes, 0 external deps)")


if __name__ == "__main__":
    build()
