#!/usr/bin/env python3
"""CyberPinball single-file builder.

Inlines src/style.css and the JS modules listed in JS_FILES into src/index.template.html,
producing a fully self-contained ./index.html (no external requests, no build tooling needed
at runtime).
"""
from __future__ import annotations

import argparse
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "src"
TEMPLATE = SRC / "index.template.html"
OUT = ROOT / "index.html"

CSS_FILES = ["style.css"]

# Order matters: each module attaches itself to the shared global namespace.
JS_FILES = [
    "physics.js",
    "table.js",
    "audio.js",
    "effects.js",
    "game.js",
    "render.js",
    "main.js",
]

EXTERNAL_PATTERNS = [
    (re.compile(r"<script[^>]+\bsrc\s*=", re.I), "<script src=...> external script"),
    (re.compile(r"<link[^>]+\bhref\s*=", re.I), "<link href=...> external resource"),
    (re.compile(r"@import\s", re.I), "CSS @import"),
    (re.compile(r"url\(\s*['\"]?https?://", re.I), "CSS url(http...)"),
    (re.compile(r"https?://", re.I), "http(s):// URL literal"),
    (re.compile(r"<img[^>]+\bsrc\s*=", re.I), "<img src=...> external image"),
    (re.compile(r"<(audio|video|source|iframe)[^>]+>", re.I), "embedded media/iframe tag"),
]


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def build(strict: bool = False) -> dict:
    template = read_text(TEMPLATE)

    css_parts = []
    for name in CSS_FILES:
        p = SRC / name
        if not p.exists():
            raise FileNotFoundError(f"missing CSS source: {p}")
        css_parts.append(f"/* ===== {name} ===== */\n{read_text(p).strip()}")
    css = "\n".join(css_parts)

    js_parts = []
    missing = []
    included = []
    for name in JS_FILES:
        p = SRC / name
        if not p.exists():
            missing.append(name)
            continue
        code = read_text(p).strip()
        if re.search(r"</script", code, re.I):
            raise ValueError(f"JS source {name} contains a literal </script> (would break inline HTML)")
        js_parts.append(f"/* ===== {name} ===== */\n{code}")
        included.append(name)

    if strict and missing:
        raise FileNotFoundError(f"strict build failed, missing JS modules: {missing}")

    js = "\n\n".join(js_parts)
    html = template.replace("/*__CSS__*/", css).replace("/*__JS__*/", js)

    for pattern, label in EXTERNAL_PATTERNS:
        m = pattern.search(html)
        if m:
            raise ValueError(f"self-contained check failed ({label}): ...{html[max(0, m.start() - 40):m.end() + 40]!r}...")

    OUT.write_text(html, encoding="utf-8", newline="\n")

    data = OUT.read_bytes()
    return {
        "out": str(OUT),
        "bytes": len(data),
        "sha256": hashlib.sha256(data).hexdigest()[:16],
        "modules": included,
        "missing": missing,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--strict", action="store_true", help="fail if any expected JS module is missing")
    args = ap.parse_args()
    try:
        info = build(strict=args.strict)
    except Exception as exc:  # noqa: BLE001
        print(f"[build] FAILED: {exc}", file=sys.stderr)
        return 1
    print(f"[build] OK -> {info['out']} ({info['bytes']} bytes, sha256:{info['sha256']}...)")
    print(f"[build] modules: {', '.join(info['modules'])}")
    if info["missing"]:
        print(f"[build] not yet present: {', '.join(info['missing'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())