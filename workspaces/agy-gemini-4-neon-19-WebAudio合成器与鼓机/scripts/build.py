"""Assemble the completely self-contained single-file TR-808 workstation index.html."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

JS_ORDER = [
    ROOT / "src" / "audio" / "drum-engine.js",
    ROOT / "src" / "audio" / "synth-engine.js",
    ROOT / "src" / "sequencer" / "presets.js",
    ROOT / "src" / "sequencer" / "scheduler.js",
    ROOT / "src" / "ui" / "visualizer.js",
    ROOT / "src" / "ui" / "keyboard.js",
    ROOT / "src" / "ui" / "knobs.js",
    ROOT / "src" / "app.js",
]

TEMPLATE_PATH = ROOT / "src" / "template.html"
CSS_PATH = ROOT / "src" / "ui" / "styles.css"
OUTPUT_PATH = ROOT / "index.html"


def build():
    template = TEMPLATE_PATH.read_text(encoding="utf-8")
    css = CSS_PATH.read_text(encoding="utf-8")

    js_chunks = []
    for path in JS_ORDER:
        rel = path.relative_to(ROOT).as_posix()
        code = path.read_text(encoding="utf-8").strip()
        # Prevent accidental closing </script> inside strings from breaking HTML parsing
        code = code.replace("</script>", "<\\/script>")
        js_chunks.append(f"/* === MODULE: {rel} === */\n{code}")

    inline_style = f"<style>\n{css}\n</style>"
    inline_script = "<script>\n" + "\n\n".join(js_chunks) + "\n</script>"

    assert "<!-- INLINE_CSS -->" in template, "Missing <!-- INLINE_CSS --> marker in src/template.html"
    assert "<!-- INLINE_JS -->" in template, "Missing <!-- INLINE_JS --> marker in src/template.html"

    html = template.replace("<!-- INLINE_CSS -->", inline_style, 1)
    html = html.replace("<!-- INLINE_JS -->", inline_script, 1)

    # Static self-containment verification: strictly zero external scripts, stylesheets, audio, or URLs
    # Ignore standard W3C SVG namespace string 'http://www.w3.org/2000/svg'
    sanitized = html.replace("http://www.w3.org/2000/svg", "")
    ext_urls = re.findall(r"https?://[^\s'\"<>)]+", sanitized, flags=re.IGNORECASE)
    assert not ext_urls, f"External URLs found in single-file build: {ext_urls[:5]}"
    assert not re.search(r"<script[^>]+src=", html, flags=re.IGNORECASE), "External <script src> found!"
    assert not re.search(r"<link[^>]+rel=['\"]?stylesheet", html, flags=re.IGNORECASE), "External stylesheet found!"

    OUTPUT_PATH.write_text(html, encoding="utf-8")
    size_kb = OUTPUT_PATH.stat().st_size / 1024
    print(f"Built self-contained {OUTPUT_PATH} ({size_kb:.1f} KB, {len(JS_ORDER)} inline JS modules, 0 external refs)")


if __name__ == "__main__":
    build()
