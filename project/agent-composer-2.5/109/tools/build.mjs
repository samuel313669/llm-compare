#!/usr/bin/env node
/**
 * 将 src/ 源码内联构建为项目根目录下的单文件自包含 HTML：
 *   floorplan-3d-studio.html
 * 仅通过 importmap 固定引入 Three.js CDN，不产生任何运行时外部本地依赖。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'src');

const IMPORT_HEADER = `import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
`;

const css = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');
const jsDir = path.join(srcDir, 'js');
const jsFiles = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort();
const jsBody = jsFiles
  .map((f) => `\n/* ================ ${f} ================ */\n${fs.readFileSync(path.join(jsDir, f), 'utf8')}`)
  .join('\n');

const template = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
const output = template
  .split('/*__INLINE_CSS__*/').join(css)
  .split('/*__INLINE_JS__*/').join(`${IMPORT_HEADER}${jsBody}`);

if (output.includes('__INLINE_CSS__') || output.includes('__INLINE_JS__')) {
  throw new Error('构建失败：仍有未替换的内联标记');
}
if (output.includes('</script>') && /<\/script>/g.test(jsBody)) {
  // 防止脚本片段中出现提前闭合 script 标签
  const count = (output.match(/<\/script>/g) || []).length;
  if (count !== 2) throw new Error(`脚本中包含意外的 </script> 标签（共 ${count} 个）`);
}

const outFile = path.join(root, 'floorplan-3d-studio.html');
fs.writeFileSync(outFile, output, 'utf8');
console.log(`[build] ${path.basename(outFile)} · ${(Buffer.byteLength(output, 'utf8') / 1024).toFixed(1)} KB · js 片段 ${jsFiles.join(', ')}`);