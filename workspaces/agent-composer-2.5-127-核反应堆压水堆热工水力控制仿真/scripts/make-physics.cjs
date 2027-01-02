'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const lines = fs.readFileSync(path.join(root, '.tmp', 'extracted-app.js'), 'utf8').split(/\r?\n/);
const slice = lines.slice(99, 483).join('\n'); // hotState .. rkLoop

let classBody = slice
  .replace(/^  function hotState/m, '  hotState')
  .replace(/^  function /gm, '  ')
  .replace(/\bS\./g, 'this.state.');

classBody = classBody.replace(/([^a-zA-Z.])S([^a-zA-Z])/g, '$1this.state$2');
classBody = classBody.replace(
  /coverOpen = true;[\s\S]*?playScram\(\);/,
  'if (this.opts.onScram) this.opts.onScram(reason);'
);
classBody = classBody.replace(
  /!document\.getElementById\("btnDump"\)\.classList\.contains\("manual"\)/,
  '!this.state.dumpManual'
);
classBody = classBody.replace(/\s*log\([^)]+\);\s*/g, (m) => {
  if (m.includes('热备用') || m.includes('并网')) {
    return m.replace('log(', 'if (this.opts.onLog) this.opts.onLog(');
  }
  return '';
});
classBody = classBody.replace('syncToggles();\n', '');
classBody = classBody.replace(
  'Cherenkov: n\n    });\n    this.state.rho = 0;',
  'Cherenkov: n,\n      dumpManual: false\n    });\n    this.state.rho = 0;'
);
classBody = classBody
  .replace(/= reactivity\(\)/g, '= this.reactivity()')
  .replace(/\n      doScram\(/g, '\n      this.doScram(')
  .replace(/\n    maybeAutoScram\(\);/g, '\n    this.maybeAutoScram();')
  .replace(/\n    sanitize\(\);/g, '\n    this.sanitize();')
  .replace(/i\+\+\) stepPhysics\(dt\)/g, 'i++) this.stepPhysics(dt)');
classBody = classBody.replace(/this\.this\./g, 'this.');

const final = `'use strict';

const RATED_MWT = 3000;
const RATED_MWE = 1000;
const BETA = 0.0065;
const LAMBDA = 0.055;
const LDEC = 0.077;
const W_ROD = 0.052;
const ALPHA_M = -6.2e-4;
const ALPHA_F = -4.2e-5;
const W_XE = 0.026;
const UA0 = 119;
const CP_PRI = 820;
const P_SET = 15.5;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const finite = (v, fb) => (Number.isFinite(v) ? v : fb);
const rodWorthFrac = (z) => {
  const x = clamp(z, 0, 1);
  return x * x * (3 - 2 * x);
};

function tsat(p) {
  const table = [
    [0.08, 93], [0.1, 99.6], [0.5, 151.8], [1, 179.9], [2, 212.4],
    [3, 233.9], [4, 250.4], [5, 263.9], [6, 275.6], [6.8, 283.8],
    [8, 295.0], [10, 311.0], [12, 324.6], [14, 336.6], [15.5, 344.8],
    [16.5, 350.7], [18, 357.0]
  ];
  p = clamp(p, 0.08, 18);
  for (let i = 1; i < table.length; i++) {
    if (p <= table[i][0]) {
      const [p0, t0] = table[i - 1];
      const [p1, t1] = table[i];
      return lerp(t0, t1, (p - p0) / (p1 - p0));
    }
  }
  return 357;
}

function gridTarget(hour) {
  const h = ((hour % 24) + 24) % 24;
  const morning = Math.exp(-Math.pow((h - 9.2) / 1.8, 2));
  const evening = Math.exp(-Math.pow((h - 19.4) / 2.1, 2));
  const night = 0.62 + 0.04 * Math.sin(h);
  const base = 640 + 210 * morning + 250 * evening + 40 * Math.sin(h * 0.7);
  const noise = 8 * Math.sin(h * 11.3) + 5 * Math.sin(h * 27.1);
  return clamp(base * (h < 6 ? night / 0.7 : 1) + noise, 520, 930);
}

function xeEq(prel) {
  const p = clamp(prel, 0, 1.3);
  return p / (0.35 + 0.65 * p + 0.15 * p * p);
}

class PWREngine {
  constructor(opts = {}) {
    this.opts = opts;
    this.state = {};
  }

${classBody}

  simulate(seconds, frameDt = 0.016) {
    const steps = Math.max(1, Math.round(seconds / frameDt));
    const dt = seconds / steps;
    for (let i = 0; i < steps; i++) this.rkLoop(dt);
    return this.state;
  }
}

const PWR = { RATED_MWT, RATED_MWE, gridTarget, xeEq, tsat, clamp, PWREngine };
if (typeof module !== 'undefined' && module.exports) module.exports = PWR;
if (typeof globalThis !== 'undefined') globalThis.PWR = PWR;
`;

fs.writeFileSync(path.join(root, 'src', 'physics.js'), final);
console.log('wrote physics.js', final.length);