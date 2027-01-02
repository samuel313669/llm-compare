import fs from "node:fs";
import vm from "node:vm";

const html = fs.readFileSync(new URL("./index.html", import.meta.url), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)[1];

function makeEl(id) {
  const el = {
    id,
    children: [],
    dataset: {},
    style: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, on) { if (on === undefined) { this._s.has(c) ? this._s.delete(c) : this._s.add(c); } else if (on) this._s.add(c); else this._s.delete(c); },
      contains(c) { return this._s.has(c); }
    },
    textContent: "",
    innerHTML: "",
    value: "",
    checked: false,
    parentElement: { clientWidth: 800, clientHeight: 600 },
    addEventListener() {},
    closest() { return null; },
    getContext() {
      return {
        setTransform() {},
        clearRect() {},
        fillRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        stroke() {},
        fill() {},
        arc() {},
        arcTo() {},
        closePath() {},
        quadraticCurveTo() {},
        createRadialGradient() { return { addColorStop() {} }; },
        fillText() {},
        save() {},
        restore() {},
        setLineDash() {},
        measureText() { return { width: 0 }; }
      };
    }
  };
  return el;
}

const ids = [
  "boards","cvL","cvR","modeSeg","gridSeg","seedInput","reseedBtn","cardL","cardR",
  "titleL","titleR","statusL","statusR","banner","bannerCard","bannerTitle","bannerText",
  "bannerRestart","algoL","algoR","pauseBtn","stepBtn","restartBtn","manualBtn","speedSeg",
  "togPath","togEscape","togHam","togSound","statsL","fillL","statsR","fillR","barR",
  "algoHelp","scoreList","autoRestart"
];
const elements = Object.fromEntries(ids.map((id) => [id, makeEl(id)]));
elements.modeSeg.children = [{ dataset: { mode: "single" }, classList: elements.modeSeg.classList }, { dataset: { mode: "dual" }, classList: elements.modeSeg.classList }];
elements.gridSeg.children = ["12x10","20x16","24x18"].map((g) => ({ dataset: { grid: g }, classList: makeEl("x").classList }));
elements.speedSeg.children = ["1","5","20","turbo"].map((s) => ({ dataset: { speed: s }, classList: makeEl("x").classList }));
elements.cvL.parentElement = { clientWidth: 800, clientHeight: 600 };
elements.cvR.parentElement = { clientWidth: 400, clientHeight: 600 };

const document = {
  body: makeEl("body"),
  getElementById: (id) => elements[id] || makeEl(id),
  title: ""
};
document.body.classList = makeEl("body").classList;

const windowObj = {
  devicePixelRatio: 1,
  SnakeAIArena: null,
  addEventListener() {},
  AudioContext: function () {},
  webkitAudioContext: function () {}
};

const sandbox = {
  window: windowObj,
  document,
  localStorage: {
    _d: {},
    getItem(k) { return this._d[k] || null; },
    setItem(k, v) { this._d[k] = String(v); }
  },
  performance: { now: () => Date.now() },
  requestAnimationFrame: () => 0,
  console,
  Math,
  Uint8Array,
  Int32Array,
  Float64Array,
  Map,
  Set
};
sandbox.window = windowObj;
windowObj.document = document;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);

const A = sandbox.window.SnakeAIArena;
if (!A) {
  console.error("SnakeAIArena missing");
  process.exit(1);
}

const cycles = {};
for (const [W, H] of [[12,10],[20,16],[24,18],[11,10],[10,11],[15,8],[8,15],[4,4],[6,5]]) {
  cycles[`${W}x${H}`] = A.validateCycle(W, H);
}

const cases = [
  ["shortcut", 12, 10, 128320, 20000],
  ["hamilton", 12, 10, 128320, 40000],
  ["shortcut", 20, 16, 128320, 80000],
  ["hamilton", 20, 16, 7, 120000],
  ["shortcut", 24, 18, 99, 160000],
  ["hamilton", 24, 18, 99, 220000],
  ["greedy", 20, 16, 128320, 8000],
  ["safeastar", 12, 10, 128320, 40000],
  ["safeastar", 20, 16, 42, 60000],
  ["shortcut", 12, 10, 1, 20000],
  ["hamilton", 12, 10, 2, 40000],
  ["shortcut", 20, 16, 3, 80000]
];

const runs = [];
for (const c of cases) {
  const t0 = Date.now();
  const r = A.runSilent(c[0], c[1], c[2], c[3], c[4]);
  r.ms = Date.now() - t0;
  runs.push(r);
}

A.ui.algoL = "shortcut";
A.ui.algoR = "greedy";
A.ui.seed = 128320;
// Re-init games with same seed for dual apple sync check (games created at boot)
const sameFirstApple = A.games.L && A.games.R && A.games.L.apple && A.games.R.apple &&
  A.games.L.apple.x === A.games.R.apple.x && A.games.L.apple.y === A.games.R.apple.y;

const hamWins = runs.filter((r) => r.algo === "hamilton");
const shortWins = runs.filter((r) => r.algo === "shortcut");
const summary = {
  cycles,
  runs,
  sameFirstApple,
  hamiltonAllWin: hamWins.every((r) => r.won && r.length === r.W * r.H),
  shortcutAllWin: shortWins.every((r) => r.won && r.length === r.W * r.H),
  greedyDied: runs.find((r) => r.algo === "greedy")?.dead === true,
  shortcutFasterThanHamilton: (() => {
    const h = runs.find((r) => r.algo === "hamilton" && r.W === 12);
    const s = runs.find((r) => r.algo === "shortcut" && r.W === 12 && r.seed === 128320);
    return h && s ? s.steps < h.steps : false;
  })()
};

const outPath = new URL("./artifacts/algo-test-report.json", import.meta.url);
fs.writeFileSync(outPath, JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (!summary.hamiltonAllWin || !summary.shortcutAllWin || !Object.values(cycles).every(Boolean)) {
  process.exit(2);
}
if (!summary.greedyDied) {
  console.error("greedy should die");
  process.exit(3);
}