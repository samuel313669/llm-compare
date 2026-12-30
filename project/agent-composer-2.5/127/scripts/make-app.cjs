'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
let src = fs.readFileSync(path.join(root, '.tmp', 'extracted-app.js'), 'utf8');
src = src.replace(/^\(function \(\) \{\s*"use strict";\s*/, '').replace(/\}\)\(\);\s*$/, '');

const audioIdx = src.indexOf('  /* ---------- audio ---------- */');
if (audioIdx < 0) throw new Error('no audio marker');
let ui = src.slice(audioIdx);

const preAudio = src.slice(0, audioIdx);
const declMatch = preAudio.match(
  /const particles[\s\S]*?function simClock\(\)[\s\S]*?\}\s*\n/
);
if (!declMatch) throw new Error('decl block not found');
const declBlock = declMatch[0];

const header = `(function () {
  "use strict";
  const { PWREngine, RATED_MWT, RATED_MWE, gridTarget, clamp } = PWR;
  const lerp = (a, b, t) => a + (b - a) * t;
  const engine = new PWREngine({
    onScram(reason) {
      coverOpen = true;
      document.getElementById("scramCover").classList.add("open");
      syncToggles();
      log(reason || "手动紧急停堆 SCRAM：控制棒自由落棒", "r");
      playScram();
    },
    onLog(msg, cls) { log(msg, cls); }
  });
  const S = engine.state;
  const hotState = () => { engine.hotState(); S.loadRej = false; S.rcpTrip = false; S.loca = false; };
  const coldState = () => engine.coldState();
  const alarms = () => engine.alarms();
  const rkLoop = (dt) => engine.rkLoop(dt);
  function doScram(reason) { engine.doScram(reason); }

${declBlock}
`;

ui = ui.replace(
  /document\.getElementById\("btnDump"\)\.classList\.contains\("manual"\)/g,
  'S.dumpManual'
);
ui = ui.replace(
  /document\.getElementById\("btnDump"\)\.onclick = \(\) => \{/,
  `document.getElementById("btnDump").onclick = () => {
      S.dumpManual = true;`
);

ui = ui.replace(
  /document\.getElementById\("btnReset"\)\.onclick = \(\) => \{[\s\S]*?log\("机组复位/,
  `document.getElementById("btnReset").onclick = () => {
      hotState();
      S.autoRod = true; S.autoLoad = true;
      coverOpen = false;
      document.getElementById("scramCover").classList.remove("open");
      document.getElementById("btnDump").classList.remove("manual");
      S.dumpManual = false;
      ack = false; syncToggles();
      log("机组复位`
);

const footer = `
  hotState();
  spawnParticles();
  buildGauges();
  bind();
  syncToggles();
  setMute(true);
  log("CoreGuard PWR 上电：热态功率运行，自动跟踪电网负荷", "c");
  log("提示：首次点击页面后可启用主控室声效；默认静音", "c");
  window.__PWR = { engine, state: S, ready: true };
  requestAnimationFrame(frame);
})();
`;

const tailMark = '\n  hotState();\n  spawnParticles();\n  buildGauges();\n  bind();\n  syncToggles();\n  setMute(true);\n  log("CoreGuard PWR 上电';
const tailIdx = ui.lastIndexOf(tailMark);
if (tailIdx >= 0) ui = ui.slice(0, tailIdx);

const app = header + ui + footer;
fs.writeFileSync(path.join(root, 'src', 'app.js'), app);
console.log('wrote app.js', app.length);