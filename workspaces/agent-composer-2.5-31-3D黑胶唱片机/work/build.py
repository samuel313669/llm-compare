#!/usr/bin/env python3
"""Assemble the single-file vinyl-turntable.html from work/ parts."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "work"


def read(name: str, fallback: str = "") -> str:
    path = WORK / name
    return path.read_text(encoding="utf-8") if path.exists() else fallback


def main() -> None:
    template = read("template.html")
    style = read("style.css")
    textures = read("textures.js", "window.VinylTextures = window.VinylTextures || {};")
    audio = read("audio-engine.js", "window.VinylAudioEngine = window.VinylAudioEngine || class {};")
    app_parts = sorted(WORK.glob("app.part*.js"))
    app = "\n".join(p.read_text(encoding="utf-8") for p in app_parts) if app_parts else read("app.js", "/* app pending */")

    # Guard against accidental </script> sequences inside inlined JS.
    def safe_inline(js: str) -> str:
        return js.replace("</script>", "<\\/script>")

    html = (
        template.replace("/*__STYLE__*/", style)
        .replace("/*__TEXTURES__*/", safe_inline(textures))
        .replace("/*__AUDIO__*/", safe_inline(audio))
        .replace("/*__APP__*/", safe_inline(app))
    )
    out = ROOT / "vinyl-turntable.html"
    out.write_text(html, encoding="utf-8", newline="\n")
    print(f"built {out} ({len(html.encode('utf-8')) / 1024:.1f} KiB)")


if __name__ == "__main__":
    main()