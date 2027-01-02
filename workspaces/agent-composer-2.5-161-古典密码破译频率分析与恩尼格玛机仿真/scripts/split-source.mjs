import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcHtml = fs.readFileSync(path.join(root, '.tmp', 'source-index.html'), 'utf8');

const styleMatch = /<style>([\s\S]*?)<\/style>/.exec(srcHtml);
const scriptMatch = /<script>\s*\(\(\) => \{([\s\S]*)\}\)\(\);\s*<\/script>/.exec(srcHtml);
if (!styleMatch || !scriptMatch) throw new Error('parse failed');

const bodyMatch = srcHtml.match(/<body[^>]*>([\s\S]*?)<script>/);
const bodyInner = bodyMatch[1].trim();

const shell = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>CipherLab Enigma · 古典密码破译与恩尼格玛 M3 仿真台</title>
  <style>
/*__CSS__*/
  </style>
</head>
<body>
${bodyInner}
<script>
/*__CORE__*/
</script>
<script>
/*__APP__*/
</script>
</body>
</html>
`;

const scriptBody = scriptMatch[1];

const alphaStart = scriptBody.indexOf('const ALPHA = ');
const audioStart = scriptBody.indexOf('// Web Audio Mechanical');
const cryptoStart = scriptBody.indexOf('// Enigma M3 Pure Cryptographic Engine');
const mode1Start = scriptBody.indexOf('// Mode 1 State & UI Controller');
const statsStart = scriptBody.indexOf('function computeLetterStats');
const statsEnd = scriptBody.indexOf('function renderMysteriesGrid');

const prelude = scriptBody.slice(alphaStart, audioStart).trim();
const idxStart = scriptBody.indexOf('function idxOf(ch)', cryptoStart);
const cryptoChunk = scriptBody.slice(idxStart, mode1Start).trim();
const statsChunk = scriptBody.slice(statsStart, statsEnd).trim();

const core = `/* ===== CIPHER_ENGINE_START ===== */
(() => {
  "use strict";
${prelude}

${cryptoChunk}

${statsChunk}

  globalThis.__CIPHER_ENGINE_EXPORT__ = {
    ALPHA,
    QWERTY_ROWS,
    ETAOIN_ORDER,
    PLUG_COLORS,
    ROTORS,
    REFLECTORS,
    idxOf,
    charOf,
    buildRotorTable,
    buildPlugMap,
    stepEnigmaState,
    encryptCharWithTrace,
    cloneEnigmaConfig,
    runEnigmaBatch,
    computeLetterStats,
    computeChiSquared,
    findBestCaesarShift,
    computeVigenerePeriodStats,
    findKasiskiRepeats,
    EN_FREQ_PCT,
  };
})();
/* ===== CIPHER_ENGINE_END ===== */
`;

const uiHelpers = scriptBody.slice(audioStart, cryptoStart);
const uiFromMode1 = scriptBody.slice(mode1Start, statsStart);
const appBeforeStats = `${uiHelpers}\n\n${uiFromMode1}`;
const appAfterStats = scriptBody.slice(statsEnd);

const app = `(() => {
  "use strict";
  const E = globalThis.__CIPHER_ENGINE_EXPORT__;
  const {
    ALPHA,
    QWERTY_ROWS,
    ETAOIN_ORDER,
    PLUG_COLORS,
    ROTORS,
    REFLECTORS,
    idxOf,
    charOf,
    buildRotorTable,
    buildPlugMap,
    stepEnigmaState,
    encryptCharWithTrace,
    cloneEnigmaConfig,
    runEnigmaBatch,
    computeLetterStats,
    computeChiSquared,
    findBestCaesarShift,
    computeVigenerePeriodStats,
    findKasiskiRepeats,
    EN_FREQ_PCT,
  } = E;

${appBeforeStats.trim()}

${appAfterStats.trim()}

  window.__CIPHERLAB__ = {
    engine: E,
    runEnigmaBatch,
    encryptCharWithTrace,
    cloneEnigmaConfig,
    computeLetterStats,
    getEnigmaState: () => ({ ...enigmaState }),
  };
})();
`;

fs.mkdirSync(path.join(root, 'src'), { recursive: true });
fs.writeFileSync(path.join(root, 'src', 'shell.html'), shell, 'utf8');
fs.writeFileSync(path.join(root, 'src', 'app.css'), styleMatch[1].trim(), 'utf8');
fs.writeFileSync(path.join(root, 'src', 'core.js'), core, 'utf8');
fs.writeFileSync(path.join(root, 'src', 'app.js'), app, 'utf8');
console.log('Split complete.');