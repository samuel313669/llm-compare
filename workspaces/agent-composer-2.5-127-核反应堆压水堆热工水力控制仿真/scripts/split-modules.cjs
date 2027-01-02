'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
let src = fs.readFileSync(path.join(root, '.tmp', 'extracted-app.js'), 'utf8');
// strip accidental IIFE header if present
src = src.replace(/^\(function \(\) \{\s*"use strict";\s*/, '').replace(/\}\)\(\);\s*$/, '');

const phyEnd = src.indexOf('  /* ---------- audio ---------- */');
if (phyEnd < 0) throw new Error('audio marker not found');
let phy = src.slice(0, phyEnd);
const ui = src.slice(phyEnd);

// Physics: class-based, no DOM
phy = phy
  .replace(/const S = \{\};/, 'class PWREngine {\n  constructor(opts = {}) {\n    this.opts = opts;\n    this.state = {};\n  }\n')
  .replace(/\bS\./g, 'this.state.')
  .replace(/\bS\b(?!tate)/g, 'this.state')
  .replace(/function hotState\(\)/, 'hotState()')
  .replace(/function coldState\(\)/, 'coldState()')
  .replace(/function reactivity\(\)/, 'reactivity()')
  .replace(/function alarms\(\)/, 'alarms()')
  .replace(/function maybeAutoScram\(\)/, 'maybeAutoScram()')
  .replace(/function doScram\(reason\)/, 'doScram(reason)')
  .replace(/function stepPhysics\(dt\)/, 'stepPhysics(dt)')
  .replace(/function sanitize\(\)/, 'sanitize()')
  .replace(/function rkLoop\(frameDt\)/, 'rkLoop(frameDt)');

// Remove UI-only lines from doScram
phy = phy.replace(
  /coverOpen = true;\s*document\.getElementById\("scramCover"\)\.classList\.add\("open"\);\s*syncToggles\(\);\s*log\([^)]+\);\s*playScram\(\);/,
  'this.state.dumpManual = false;\n    if (this.opts.onScram) this.opts.onScram(reason);'
);

phy = phy.replace(
  /if \(!S\.loadRej && S\.Pstm < 7\.05 && !document\.getElementById\("btnDump"\)\.classList\.contains\("manual"\)\)/,
  'if (!this.state.loadRej && this.state.Pstm < 7.05 && !this.state.dumpManual)'
);

// log() calls in stepPhysics -> optional
phy = phy.replace(/\s*log\([^)]+\);\s*/g, (m) => {
  if (m.includes('热备用') || m.includes('机组并网') || m.includes('临界')) {
    return m.replace('log(', 'if (this.opts.onLog) this.opts.onLog(');
  }
  return '';
});

// hotState add dumpManual
phy = phy.replace(
  'Cherenkov: n\n    });\n    this.state.rho = 0;',
  'Cherenkov: n,\n      dumpManual: false\n    });\n    this.state.rho = 0;'
);

const phyFooter = `
  simulate(seconds, dtFrame = 0.016) {
    const steps = Math.max(1, Math.round(seconds / dtFrame));
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) this.rkLoop(dt);
    return this.state;
  }
}

const PWR = {
  RATED_MWT,
  RATED_MWE,
  gridTarget,
  xeEq,
  tsat,
  clamp,
  PWREngine
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = PWR;
}
if (typeof globalThis !== 'undefined') {
  globalThis.PWR = PWR;
}
`;

const physicsOut =
  `'use strict';\n\n` +
  phy.replace(/^\s*const particles[\s\S]*?const gaugeDefs[\s\S]*?;\s*/m, '') +
  phyFooter;

// UI part: use engine
let app =
  `(function () {\n  "use strict";\n\n` +
  `  const { PWREngine, RATED_MWT, RATED_MWE, gridTarget, clamp } = PWR;\n` +
  `  const engine = new PWREngine({\n` +
  `    onScram(reason) {\n` +
  `      coverOpen = true;\n` +
  `      document.getElementById("scramCover").classList.add("open");\n` +
  `      syncToggles();\n` +
  `      log(reason || "手动紧急停堆 SCRAM：控制棒自由落棒", "r");\n` +
  `      playScram();\n` +
  `    },\n` +
  `    onLog(msg, cls) { log(msg, cls); }\n` +
  `  });\n` +
  `  const S = engine.state;\n` +
  `  const hotState = () => engine.hotState();\n` +
  `  const coldState = () => engine.coldState();\n` +
  `  const alarms = () => engine.alarms();\n` +
  `  const doScram = (r) => engine.doScram(r);\n` +
  `  const rkLoop = (dt) => engine.rkLoop(dt);\n` +
  ui.replace(/const RATED_MWT[\s\S]*?function tsat\(p\) \{[\s\S]*?\}\s*/, '')
    .replace(/const S = \{\};\s*/, '')
    .replace(/function hotState\(\)[\s\S]*?function rkLoop\(frameDt\) \{[\s\S]*?\}\s*/, '');

app = app.replace('function doScram(reason) {', 'function doScramUI(reason) {');
app = app.replace(/function doScram\(reason\)[\s\S]*?playScram\(\);\s*\}/, '');
// remove duplicate doScram in bind - already uses doScram which points to engine

app += `
  window.__PWR = { engine, state: S, ready: true };
})();
`;

fs.writeFileSync(path.join(root, 'src', 'physics.js'), physicsOut);
fs.writeFileSync(path.join(root, 'src', 'app.js'), app);
console.log('physics.js', physicsOut.length, 'app.js', app.length);