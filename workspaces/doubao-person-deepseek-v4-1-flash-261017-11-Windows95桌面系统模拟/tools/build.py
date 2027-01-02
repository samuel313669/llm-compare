#!/usr/bin/env python3
"""Assemble the self-contained index.html from src/ modules.

Usage:
  python tools/build.py
  python tools/build.py --only calculator --out .scratch/calculator.html
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
DEFAULT_OUT = ROOT / "index.html"


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def build(out_path: Path, only: list[str] | None = None) -> tuple[int, list[str]]:
    template = read(SRC / "template.html")
    styles = read(SRC / "styles.css")
    icons = read(SRC / "icons.svg")
    shell = read(SRC / "shell.js")

    apps_dir = SRC / "apps"
    app_files = sorted(apps_dir.glob("*.js")) if apps_dir.exists() else []
    selected: list[Path] = []
    if only:
        names = [n.strip().lower() for n in only if n.strip()]
        for name in names:
            matches = [p for p in app_files if name in p.stem.lower()]
            if not matches:
                raise SystemExit(f"app module not found for --only {name!r}")
            selected.extend(matches)
    else:
        selected = app_files

    modules = [shell] + [read(p) for p in selected]
    scripts = "\n\n".join(modules)

    for label, chunk in (("styles", styles), ("icons", icons), ("scripts", scripts)):
        if "</script" in chunk.lower() and label == "scripts":
            raise SystemExit("scripts contain a closing </script> tag; inline build would break")
        if "/*__STYLES__*/" in chunk or "<!--__ICONS__-->" in chunk or "/*__SCRIPTS__*/" in chunk:
            if label == "scripts" and "/*__SCRIPTS__*/" in chunk:
                raise SystemExit("scripts contain the build placeholder")

    html = (
        template.replace("/*__STYLES__*/", styles)
        .replace("<!--__ICONS__-->", icons)
        .replace("/*__SCRIPTS__*/", scripts)
    )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(html, encoding="utf-8", newline="\n")

    module_names = ["shell"] + [p.stem for p in selected]
    return len(html.encode("utf-8")), module_names


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", default=str(DEFAULT_OUT), help="output html path")
    parser.add_argument("--only", default="", help="comma separated app module names (for isolated module builds)")
    args = parser.parse_args()

    out_path = Path(args.out)
    if not out_path.is_absolute():
        out_path = ROOT / out_path
    only = [s for s in args.only.split(",") if s.strip()] if args.only else None
    size, modules = build(out_path, only)
    try:
        rel = out_path.relative_to(ROOT)
    except ValueError:
        rel = out_path
    print(f"built {rel} ({size / 1024:.1f} KiB) modules: {', '.join(modules)}")


if __name__ == "__main__":
    sys.exit(main())