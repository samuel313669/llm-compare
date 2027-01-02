'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const templatePath = path.join(root, 'src', 'index.template.html');
const physicsPath = path.join(root, 'src', 'physics.js');
const appPath = path.join(root, 'src', 'app.js');
const outputPath = path.join(root, 'index.html');

function escapeForInlineScript(source) {
  return source.replace(/<\/script/gi, '<\\/script');
}

const template = fs.readFileSync(templatePath, 'utf8');
const physics = fs.readFileSync(physicsPath, 'utf8');
const app = fs.readFileSync(appPath, 'utf8');

const physicsMarker = '/*__PHYSICS__*/';
const appMarker = '/*__APP__*/';

if (!template.includes(physicsMarker) || !template.includes(appMarker)) {
  throw new Error('Template is missing an inline script marker.');
}

let html = template.replace(physicsMarker, function () {
  return escapeForInlineScript(physics);
});
html = html.replace(appMarker, function () {
  return escapeForInlineScript(app);
});

if (html.includes(physicsMarker) || html.includes(appMarker)) {
  throw new Error('Not all markers were replaced.');
}

fs.writeFileSync(outputPath, html, 'utf8');
const sizeKb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
console.log('Built ' + path.relative(root, outputPath) + ' (' + sizeKb + ' KB, single self-contained file)');