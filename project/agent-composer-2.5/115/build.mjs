// Build script: inline CSS + chem-data + app.js into a single self-contained index.html
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const template = read('src/index.template.html');
const css = read('src/styles.css');
const chemData = read('src/chem-data.js');
const appJs = read('src/app.js');

const checks = [
  ['STYLES', '/*__STYLES__*/', css, template],
  ['CHEM_DATA', '/*__CHEM_DATA__*/', chemData, template],
  ['APP_JS', '/*__APP_JS__*/', appJs, template],
];
for (const [name, token, payload, tpl] of checks) {
  if (!tpl.includes(token)) throw new Error(`template missing token ${name}`);
  if (payload.includes(token)) throw new Error(`payload ${name} contains placeholder token`);
}
if (appJs.includes('</script')) throw new Error('app.js must not contain </script');
if (chemData.includes('</script')) throw new Error('chem-data.js must not contain </script');

let html = template
  .replace('/*__STYLES__*/', () => css)
  .replace('/*__CHEM_DATA__*/', () => chemData)
  .replace('/*__APP_JS__*/', () => appJs);

if (/\/(\*__[A-Z_]+__\*\/)/.test(html)) throw new Error('unresolved placeholder remains');

// sanity: single importmap, pinned version, no external data URLs
const importmaps = (html.match(/<script type="importmap">/g) || []).length;
if (importmaps !== 1) throw new Error(`expected exactly 1 importmap, found ${importmaps}`);
if (!html.includes('https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.js')) throw new Error('Three.js pinned CDN missing');
if (!html.includes('https://cdn.jsdelivr.net/npm/three@0.169.0/examples/jsm/')) throw new Error('Three.js addons CDN missing');
const htmlNoDataUri = html.replace(/data:[^"']*["']/g, '');
const externalUrls = [...htmlNoDataUri.matchAll(/https?:\/\/[^\s"'<>)]+/g)].map((m) => m[0]);
const allowed = /^https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.169\.0\//;
const badUrls = externalUrls.filter((u) => !allowed.test(u));
if (badUrls.length) throw new Error('unexpected external URLs: ' + badUrls.join(', '));
if (/TODO|FIXME|PLACEHOLDER/i.test(appJs + template + css)) throw new Error('TODO/placeholder marker in source');

const out = path.join(ROOT, 'index.html');
fs.writeFileSync(out, html, 'utf8');
const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log(`built index.html — ${kb} KB (css ${(css.length / 1024).toFixed(1)} KB, data ${(chemData.length / 1024).toFixed(1)} KB, app ${(appJs.length / 1024).toFixed(1)} KB)`);
console.log(`importmap: three@0.169.0 via cdn.jsdelivr.net; external URLs: ${externalUrls.length} (all pinned Three.js CDN)`);