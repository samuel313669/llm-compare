#!/usr/bin/env python3
"""Build script for AeroTunnel LBM — inlines CSS and JS modules into one
fully self-contained index.html (zero external dependencies)."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / 'src'
MODULES = ['00-core.js', '10-geometry.js', '15-metrics.js', '20-render.js', '30-ui.js']


def build(out_path: Path) -> Path:
    template = (SRC / 'template.html').read_text(encoding='utf-8')
    css = (SRC / 'style.css').read_text(encoding='utf-8')
    scripts = []
    for name in MODULES:
        code = (SRC / name).read_text(encoding='utf-8')
        if '</script' in code.lower():
            raise SystemExit(f'[build] {name} contains a literal </script> tag')
        scripts.append(f'<script data-module="{name}">\n{code}\n</script>')
    html = template.replace('/*__STYLE__*/', css).replace('<!--__SCRIPTS__-->', '\n'.join(scripts))

    # hard guarantees: no external resources, no placeholders left
    problems = []
    if re.search(r'https?://', html):
        problems.append('external URL found')
    if re.search(r'<script[^>]+src=', html) or re.search(r'<link[^>]+href=', html):
        problems.append('external script/link found')
    if '__STYLE__' in html or '__SCRIPTS__' in html:
        problems.append('unresolved placeholder')
    if re.search(r'\bTODO\b|\bFIXME\b', html):
        problems.append('TODO/FIXME marker found')
    if problems:
        raise SystemExit('[build] validation failed: ' + '; '.join(problems))

    out_path.write_text(html, encoding='utf-8')
    return out_path


def main() -> int:
    out = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / 'index.html'
    build(out)
    html = out.read_text(encoding='utf-8')
    print(f'[build] wrote {out} ({len(html):,} chars, {len(html.encode("utf-8")) / 1024:.1f} KiB)')
    print(f'[build] modules: {", ".join(MODULES)}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())