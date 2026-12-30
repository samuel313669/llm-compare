/* 构建单文件 GeneLab.html：内联 CSS / 引擎 / 各阶段前端模块 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const src = join(root, 'src');
const read = (p) => readFileSync(join(src, p), 'utf8');
const optionalRead = (p, pending) => existsSync(join(src, p)) ? read(p) : `/* ${pending} pending */`;

const template = read('template.html');

function inject(html, token, content) {
  if (!html.includes(token)) throw new Error('模板缺少占位标记: ' + token);
  return html.replace(token, () => content);
}

let out = template;
out = inject(out, '/*__STYLES__*/', read('styles.css'));
out = inject(out, '/*__ENGINE__*/', read('engine.js'));
out = inject(out, '/*__APP_CORE__*/', optionalRead('app-core.js', 'app-core'));
out = inject(out, '/*__STAGES12__*/', optionalRead('stages12.js', 'stages12'));
out = inject(out, '/*__STAGES3__*/', optionalRead('stages3.js', 'stages3'));
out = inject(out, '/*__CRISPR__*/', optionalRead('crispr.js', 'crispr'));

/* 校验：不得残留未替换标记 */
const leftover = out.match(/\/\*__[A-Z0-9_]+__\*\//g);
if (leftover) throw new Error('存在未替换标记: ' + leftover.join(', '));

const outPath = join(root, 'GeneLab.html');
writeFileSync(outPath, out, 'utf8');
const modules = ['app-core.js', 'stages12.js', 'stages3.js', 'crispr.js'].filter((f) => existsSync(join(src, f)));
console.log('Built GeneLab.html:', (Buffer.byteLength(out, 'utf8') / 1024).toFixed(1) + ' KB', '| modules:', modules.join(', '));