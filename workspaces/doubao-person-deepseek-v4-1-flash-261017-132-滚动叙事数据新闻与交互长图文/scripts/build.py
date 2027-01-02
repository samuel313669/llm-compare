#!/usr/bin/env python3
"""Assemble src/ parts into one self-contained HTML file (scrollydata-story.html)."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
OUT = ROOT / "scrollydata-story.html"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def main() -> int:
    css_files = sorted((SRC / "styles").glob("*.css"))
    js_files = sorted((SRC / "js").glob("*.js"))
    if not css_files or not js_files:
        print("missing source parts", file=sys.stderr)
        return 1
    css = "\n\n".join(read(p).strip() for p in css_files)
    js = "\n\n".join(read(p).strip() for p in js_files)
    body = read(SRC / "body.html")
    html = (
        read(SRC / "template.html")
        .replace("/*__STYLES__*/", css)
        .replace("<!--__BODY__-->", body)
        .replace("/*__SCRIPTS__*/", js)
    )
    OUT.write_text(html, encoding="utf-8", newline="\n")

    problems = []
    cleaned = html.replace("http://www.w3.org/2000/svg", "")
    if re.search(r"https?://", cleaned):
        problems.append("external URL found")
    if re.search(r"\bTODO\b|\bFIXME\b", html):
        problems.append("TODO/FIXME found")
    if "</script>" in js:
        problems.append("unescaped </script> inside JS")
    size_kb = len(html.encode("utf-8")) / 1024
    print(f"built {OUT.name}: {size_kb:.1f} KB, {html.count(chr(10)) + 1} lines "
          f"({len(css_files)} css, {len(js_files)} js)")
    for p in problems:
        print("WARN:", p)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())