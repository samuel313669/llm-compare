'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const coreMatch = html.match(/<script id="bartender-core">[\s\S]*?<\/script>/);
if (!coreMatch) {
  throw new Error('找不到 bartender-core');
}
const core = coreMatch[0].replace("VERSION: '1.0.0-stage4'", "VERSION: '1.0.0'");
const shell = fs.readFileSync(path.join(root, 'tools', 'stage5-shell.html'), 'utf8');
if (!shell.includes('<!--CORE-->')) {
  throw new Error('stage5-shell.html 缺少 <!--CORE-->');
}
fs.writeFileSync(path.join(root, 'index.html'), shell.replace('<!--CORE-->', core));
console.log('assembled index.html');
