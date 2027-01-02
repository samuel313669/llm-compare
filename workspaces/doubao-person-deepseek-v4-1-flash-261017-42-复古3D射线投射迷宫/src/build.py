#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""将 src/ 下的模块拼接为单文件自包含的 index.html，并做静态自检。"""
import os
import re
import subprocess
import sys

SRC_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SRC_DIR)
TEMPLATE = os.path.join(SRC_DIR, 'template.html')
OUT_FILE = os.path.join(ROOT, 'index.html')
CHECK_FILE = os.path.join(ROOT, '.tmp', 'bundle_check.js')

FORBIDDEN = ['http://', 'https://', '//cdn', 'TODO', 'FIXME', 'placeholder', 'lorem ipsum',
             'eval(', 'new Function', 'document.write', 'fetch(', 'XMLHttpRequest', 'WebSocket',
             'import(', 'require(', '<script src', '<link ']


def read(path):
    with open(path, 'r', encoding='utf-8') as f:
        return f.read()


def main():
    template = read(TEMPLATE)
    js_files = sorted(f for f in os.listdir(SRC_DIR) if f.endswith('.js'))
    if not js_files:
        print('[build] no js modules found')
        return 1

    parts = []
    for name in js_files:
        code = read(os.path.join(SRC_DIR, name)).rstrip() + '\n'
        parts.append('/* ==================== %s ==================== */\n%s' % (name, code))
    bundle = "'use strict';\n(function () {\n" + '\n'.join(parts) + '})();\n'

    # 防止脚本内容提前闭合 <script>
    if '</script' in bundle.lower():
        print('[build] ERROR: bundle contains </script>')
        return 1

    html = template.replace('__INLINE_JS__', bundle)
    if '__INLINE_JS__' in html:
        print('[build] ERROR: placeholder not replaced')
        return 1

    # 静态自检（模板去掉内联脚本后再查，避免误报；脚本单独查）
    problems = []
    for token in FORBIDDEN:
        if token.lower() in bundle.lower():
            problems.append('JS contains forbidden token: %r' % token)
    # 模板中除 <script>/<style> 等正常标签外不应引用外部资源
    template_head = template.split('<script>')[0]
    for token in ['http://', 'https://', 'src="', "src='", '<link', '@import', 'url(']:
        if token.lower() in template_head.lower():
            problems.append('template contains external reference token: %r' % token)
    if problems:
        print('[build] STATIC CHECK FAILED:')
        for p in problems:
            print('   -', p)
        return 1

    with open(OUT_FILE, 'w', encoding='utf-8', newline='\n') as f:
        f.write(html)
    os.makedirs(os.path.dirname(CHECK_FILE), exist_ok=True)
    with open(CHECK_FILE, 'w', encoding='utf-8', newline='\n') as f:
        f.write(bundle)

    node = subprocess.run(['node', '--check', CHECK_FILE], capture_output=True, text=True)
    if node.returncode != 0:
        print('[build] node --check FAILED:\n' + node.stdout + node.stderr)
        return 1

    js_lines = bundle.count('\n')
    print('[build] modules: %s' % ', '.join(js_files))
    print('[build] node --check OK, bundle %d lines / %d bytes' % (js_lines, len(bundle.encode('utf-8'))))
    print('[build] wrote %s (%d bytes)' % (OUT_FILE, os.path.getsize(OUT_FILE)))
    return 0


if __name__ == '__main__':
    sys.exit(main())