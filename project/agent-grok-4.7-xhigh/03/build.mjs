import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

export const MODULE_ORDER = [
  'core/constants.js',
  'core/prng.js',
  'core/lexicon.js',
  'core/interpret.js',
  'core/typography.js',
  'core/mondrian.js',
  'core/motifs.js',
  'core/layout.js',
  'render/svg.js',
  'render/canvas.js',
  'ui/app.js',
];

function indent(text, prefix) {
  return String(text)
    .split('\n')
    .map((line) => (line.length > 0 ? prefix + line : line))
    .join('\n');
}

function resolveImport(fromId, specifier) {
  if (!specifier.startsWith('.')) {
    throw new Error(`模块 ${fromId} 只支持相对路径导入：${specifier}`);
  }
  const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromId), specifier));
  if (!MODULE_ORDER.includes(resolved)) {
    throw new Error(`模块 ${fromId} 导入了不在构建清单中的模块：${specifier} -> ${resolved}`);
  }
  return resolved;
}

function parseBindingList(list, context) {
  return list
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const match = item.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
      if (!match) throw new Error(`${context}：无法解析绑定 ${item}`);
      return { local: match[1], alias: match[2] || null };
    });
}

export function transformModule(id, source) {
  let code = String(source).replace(/\r\n/g, '\n');
  const exported = new Map();

  code = code.replace(
    /^import\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"];?[ \t]*$/gm,
    (match, names, specifier) => {
      const target = resolveImport(id, specifier);
      const bindings = parseBindingList(names, `${id} import`).map(({ local, alias }) =>
        alias ? `${local}: ${alias}` : local,
      );
      return `const { ${bindings.join(', ')} } = __require(${JSON.stringify(target)});`;
    },
  );

  code = code.replace(/^import\s*['"]([^'"]+)['"];?[ \t]*$/gm, (match, specifier) => {
    const target = resolveImport(id, specifier);
    return `__require(${JSON.stringify(target)});`;
  });

  code = code.replace(
    /^export\s+(async\s+function|function|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm,
    (match, kind, name) => {
      exported.set(name, name);
      return `${kind} ${name}`;
    },
  );

  code = code.replace(/^export\s*\{([\s\S]*?)\}\s*;?[ \t]*$/gm, (match, names) => {
    for (const { local, alias } of parseBindingList(names, `${id} export`)) {
      exported.set(alias || local, local);
    }
    return '';
  });

  const leftover = code.match(/^\s*(?:import|export)\b.*$/m);
  if (leftover) {
    throw new Error(`模块 ${id} 存在未能转换的语句：${leftover[0].trim()}`);
  }

  const exportLines = [...exported.entries()]
    .map(([name, local]) => `exports.${name} = ${local};`)
    .join('\n');

  const body = [code.trim(), exportLines].filter(Boolean).join('\n\n');
  return [
    `  ${JSON.stringify(id)}: function (module, exports, __require) {`,
    `    'use strict';`,
    indent(body, '    '),
    `  },`,
  ].join('\n');
}

export function buildBundle() {
  const definitions = MODULE_ORDER.map((id) => {
    const filePath = path.join(ROOT, 'src', id);
    if (!existsSync(filePath)) throw new Error(`缺少源码模块：src/${id}`);
    return transformModule(id, readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n'));
  });

  const bundle = [
    '(function () {',
    "  'use strict';",
    '',
    '  var __modules = {',
    definitions.join('\n'),
    '  };',
    '  var __cache = {};',
    '',
    '  function __require(id) {',
    '    if (Object.prototype.hasOwnProperty.call(__cache, id)) return __cache[id];',
    '    var factory = __modules[id];',
    "    if (!factory) throw new Error('未知模块：' + id);",
    '    var module = { exports: {} };',
    '    __cache[id] = module.exports;',
    '    factory(module, module.exports, __require);',
    '    return module.exports;',
    '  }',
    '',
    "  var __app = __require('ui/app.js');",
    '  function __boot() { __app.startApp(); }',
    "  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', __boot);",
    '  else __boot();',
    '})();',
    '',
  ].join('\n');

  return bundle.replace(/<\/script/gi, '<\\/script');
}

export function buildHtml() {
  const templatePath = path.join(ROOT, 'src/index.template.html');
  const cssPath = path.join(ROOT, 'src/ui/styles.css');
  const template = readFileSync(templatePath, 'utf8').replace(/\r\n/g, '\n');
  const css = readFileSync(cssPath, 'utf8').replace(/\r\n/g, '\n').trim();
  const bundle = buildBundle();

  if (!template.includes('/*__STYLES__*/') || !template.includes('/*__SCRIPT__*/')) {
    throw new Error('模板缺少 /*__STYLES__*/ 或 /*__SCRIPT__*/ 占位符');
  }

  let html = template
    .replace('/*__STYLES__*/', () => css)
    .replace('/*__SCRIPT__*/', () => bundle);
  html = html.replace(
    '<head>',
    '<head>\n  <!-- 汉语新解 · 0.3 · 本文件由 build.mjs 生成；请修改 src/ 后重新运行 npm run build -->',
  );
  return html.replace(/\r\n/g, '\n');
}

export function buildProject() {
  const html = buildHtml();
  const outPath = path.join(ROOT, 'index.html');
  writeFileSync(outPath, html, 'utf8');
  return { html, outPath, bytes: Buffer.byteLength(html, 'utf8'), modules: MODULE_ORDER.length };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  const result = buildProject();
  console.log(`已生成 index.html：${(result.bytes / 1024).toFixed(1)} KB，内联 ${result.modules} 个模块`);
}
