import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const src = path.join(root, 'src');

const cards = ['sunny', 'rain', 'snow', 'storm'];

const read = (file) => readFile(file, 'utf8');

const [template, sharedCss, sharedJs] = await Promise.all([
  read(path.join(src, 'template.html')),
  read(path.join(src, 'shared.css')),
  read(path.join(src, 'shared.js')),
]);

const cardFiles = await Promise.all(
  cards.map(async (name) => ({
    name,
    html: await read(path.join(src, 'cards', `${name}.html`)),
    css: await read(path.join(src, 'cards', `${name}.css`)),
    js: await read(path.join(src, 'cards', `${name}.js`)),
  })),
);

const css = [
  '/* ================= shared design system ================= */',
  sharedCss.trim(),
  ...cardFiles.map(({ name, css: cardCss }) => `/* ================= card: ${name} ================= */\n${cardCss.trim()}`),
].join('\n\n');

const js = [
  '/* ================= shared helpers ================= */',
  sharedJs.trim(),
  ...cardFiles.map(({ name, js: cardJs }) => `/* ================= card: ${name} ================= */\n${cardJs.trim()}`),
].join('\n\n');

let html = template;

// Inject card scene fragments.
for (const { name, html: sceneHtml } of cardFiles) {
  const marker = `<!-- @scene:${name} -->`;
  if (!html.includes(marker)) {
    throw new Error(`Template is missing scene marker: ${marker}`);
  }
  html = html.replace(marker, () => sceneHtml.trim());
}

// Inject CSS and JS (function replacer keeps "$" sequences in code intact).
for (const [marker, code] of [
  ['/* __INLINE_CSS__ */', css],
  ['/* __INLINE_JS__ */', js],
]) {
  if (!html.includes(marker)) {
    throw new Error(`Template is missing inline marker: ${marker}`);
  }
  html = html.replace(marker, () => code);
}

const leftovers = html.match(/__(?:INLINE_CSS|INLINE_JS)__|@scene:[a-z]+/g);
if (leftovers) {
  throw new Error(`Unresolved build placeholders: ${leftovers.join(', ')}`);
}

const outFile = path.join(root, 'index.html');
await writeFile(outFile, html, 'utf8');

const bytes = Buffer.byteLength(html, 'utf8');
console.log(`[build] index.html written (${bytes} bytes, ${cards.length} cards)`);
