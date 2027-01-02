import { spawn } from 'node:child_process';
import http from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chromePath =
  process.env.CHROME_PATH ||
  [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Users\\Administrator\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  ].find((p) => existsSync(p));

const mime = { '.html': 'text/html; charset=utf-8', '.png': 'image/png' };
const server = http.createServer(async (req, res) => {
  try {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const target = path.resolve(root, rel);
    if (!target.startsWith(root)) {
      res.writeHead(403);
      res.end();
      return;
    }
    const data = await readFile(target);
    res.writeHead(200, { 'Content-Type': mime[path.extname(target)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const debugPort = 9222 + Math.floor(Math.random() * 500);
const userDir = path.join(os.tmpdir(), `elevator-smoke-${Date.now()}`);
const url = `http://127.0.0.1:${port}/index.html`;

const browser = spawn(
  chromePath,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--window-size=1440,1000',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDir}`,
    url,
  ],
  { stdio: 'ignore' }
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getPageTarget() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.url.includes('index.html'));
      if (page) return page;
    } catch {}
    await sleep(150);
  }
  throw new Error('未找到页面目标');
}

let ws;
let seq = 0;
const pending = new Map();
const events = [];

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject, method });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const res = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`页面异常: ${JSON.stringify(res.exceptionDetails)}`);
  }
  return res.result ? res.result.value : undefined;
}

async function waitFor(expression, timeoutMs = 8000, label = expression) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await evaluate(expression)) return true;
    await sleep(60);
  }
  throw new Error(`等待超时: ${label}`);
}

const results = [];
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`);
}

try {
  const page = await getPageTarget();
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve);
    ws.addEventListener('error', reject);
  });
  ws.addEventListener('message', (evt) => {
    const msg = JSON.parse(evt.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
      else p.resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      events.push({ type: 'exception', detail: msg.params });
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      events.push({ type: 'console-error', detail: msg.params.args.map((a) => a.value ?? a.description).join(' ') });
    }
  });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Log.enable');
  await waitFor('document.readyState === "complete" && !!window.__sim', 10000);

  // 初始布局
  const layout = await evaluate(`(() => ({
    title: document.title,
    floors: document.querySelectorAll('#building-grid .floor-row').length,
    floorsOrder: [...document.querySelectorAll('#building-grid .floor-row')].map(r => Number(r.dataset.floor)),
    topUp: !!document.querySelector('.floor-row[data-floor="12"] .hall-btn[data-dir="UP"]'),
    topDown: !!document.querySelector('.floor-row[data-floor="12"] .hall-btn[data-dir="DOWN"]'),
    bottomDown: !!document.querySelector('.floor-row[data-floor="1"] .hall-btn[data-dir="DOWN"]'),
    bottomUp: !!document.querySelector('.floor-row[data-floor="1"] .hall-btn[data-dir="UP"]'),
    shafts: document.querySelectorAll('.shaft').length,
    cars: [...document.querySelectorAll('.car')].map(c => c.dataset.elevator),
    cards: [...document.querySelectorAll('.elevator-card')].map(c => c.dataset.elevator),
    scrollH: document.documentElement.scrollHeight,
    innerH: window.innerHeight,
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth
  }))()`);
  console.log('layout', layout);
  check('title', layout.title.includes('智慧大厦'));
  check('12 floors', layout.floors === 12 && layout.floorsOrder[0] === 12 && layout.floorsOrder[11] === 1);
  check('hall button boundary rules', !layout.topUp && layout.topDown && !layout.bottomDown && layout.bottomUp);
  check('3 shafts/cars/cards', layout.shafts === 3 && layout.cars.join() === 'A,B,C' && layout.cards.join() === 'A,B,C');

  // 实时动画推进检查（真实时间）
  const t0 = await evaluate('window.__sim.time');
  await sleep(1200);
  const t1 = await evaluate('window.__sim.time');
  const posMoved = await evaluate('(() => window.__sim.elevators.some(e => e.floorsTraveled > 0 || e.position !== [1,5,9]["ABC".indexOf(e.id)]))()');
  const clockText = await evaluate('document.getElementById("sim-clock").textContent');
  check('sim advances in real time', t1 > t0 + 0.8, `${t0.toFixed(2)} -> ${t1.toFixed(2)}`);
  check('elevators moved from initial', posMoved, `clock=${clockText}`);

  // 截图运行中
  await mkdir(path.join(root, 'artifacts'), { recursive: true });
  async function screenshot(name) {
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(root, 'artifacts', name), Buffer.from(data, 'base64'));
  }
  await screenshot('live-1.png');

  // 重置并切手动确定性测试
  await evaluate('window.__sim.reset({ trafficMode: "manual", speed: 1 })');
  await waitFor('Math.abs(window.__sim.time) < 0.5', 3000, 'reset applied');
  await sleep(150);
  const metricReset = await evaluate('document.getElementById("metric-delivered").textContent');
  check('reset clears metrics', metricReset === '0', metricReset);

  // 点击 5F 上行
  await evaluate('document.querySelector(".floor-row[data-floor=\\"5\\"] .hall-btn[data-dir=\\"UP\\"]").click()');
  await waitFor('document.querySelector(".floor-row[data-floor=\\"5\\"] .hall-btn[data-dir=\\"UP\\"]").classList.contains("is-lit")', 3000, '5F up lit');
  const callInfo = await evaluate(`(() => {
    const call = window.__sim.calls.get('5:UP');
    return call && { assignedTo: call.assignedTo, pax: call.passengers.length, dest: call.passengers[0].dest, holders: window.__sim.elevators.filter(e => e.assignedCalls.has('5:UP')).map(e => e.id) };
  })()`);
  console.log('callInfo', callInfo);
  check('one elevator assigned', callInfo && callInfo.holders.length === 1 && callInfo.holders[0] === callInfo.assignedTo);
  const chipInfo = await evaluate(`(() => { const el = document.querySelector('.floor-row[data-floor="5"] .waiting-person'); return el && { dest: el.dataset.dest, dir: el.dataset.dir, text: el.textContent.trim() }; })()`);
  console.log('chipInfo', chipInfo);
  check('waiting chip rendered', chipInfo && chipInfo.dir === 'UP' && Number(chipInfo.dest) > 5);

  // B 梯 5F 开门动画
  await waitFor('window.__sim.getElevator("B").state === "DOOR_OPENING" || window.__sim.getElevator("B").state === "DOOR_OPEN"', 3000, 'B door opening');
  await sleep(250);
  const doorInfo = await evaluate(`(() => { const c = document.querySelector('.car[data-elevator="B"]'); return { state: c.dataset.state, door: c.style.getPropertyValue('--door-open'), load: c.querySelector('.car-load').textContent, openVar: getComputedStyle(c).getPropertyValue('--door-open') }; })()`);
  console.log('doorInfo', doorInfo);
  check('door open progress visible', Number(doorInfo.openVar) > 0 && Number(doorInfo.openVar) <= 1, JSON.stringify(doorInfo));
  await waitFor('window.__sim.getElevator("B").load >= 1', 3000, 'B boarded');
  await waitFor('!document.querySelector(".floor-row[data-floor=\\"5\\"] .hall-btn[data-dir=\\"UP\\"]").classList.contains("is-lit")', 3000, '5F up unlit');
  const loadDom = await evaluate('document.querySelector(\'.car[data-elevator="B"] .car-load\').textContent');
  check('car load text updated', loadDom.startsWith('1/'), loadDom);
  await screenshot('live-2.png');

  // 内部选层面板
  await evaluate('document.querySelector(\'.car[data-elevator="C"]\').click()');
  await waitFor('!document.getElementById("cop-overlay").hidden', 2000, 'cop open');
  const copCount = await evaluate('document.querySelectorAll("#cop-overlay .cop-btn").length');
  check('COP 12 floor buttons', copCount === 12, String(copCount));
  await evaluate('document.querySelector(\'.cop-btn[data-floor="7"]\').click()');
  await waitFor('window.__sim.getElevator("C").manualTargets.has(7)', 2000, 'manual target 7');
  await waitFor('document.querySelector(\'.elevator-card[data-elevator="C"] .target-chip[data-floor="7"]\') !== null', 2000, 'target chip');
  await screenshot('live-cop.png');
  await evaluate('document.getElementById("cop-close").click()');
  const copHidden = await evaluate('document.getElementById("cop-overlay").hidden');
  check('COP closes', copHidden === true);

  // 模式与速度
  await evaluate('window.__sim.reset({ trafficMode: "manual", speed: 1 })');
  await sleep(120);
  await evaluate('document.querySelector(\'[data-speed="5"]\').click()');
  check('speed 5 works', (await evaluate('window.__sim.speed')) === 5);
  await evaluate('document.querySelector(\'[data-mode="morning"]\').click()');
  await sleep(500);
  const modeCheck = await evaluate(`(() => {
    const calls = [...window.__sim.calls.values()].map(c => ({ floor: c.floor, dir: c.direction }));
    const logModes = [...document.querySelectorAll('.log-entry[data-type="mode"]')].length;
    const active = document.querySelector('[data-mode="morning"]').classList.contains('is-active');
    const callLogs = [...document.querySelectorAll('.log-entry[data-type="call"]')].map(el => ({ floor: el.dataset.floor, dir: el.dataset.direction }));
    return { mode: window.__sim.trafficMode, generated: window.__sim.stats.generated, calls, logModes, active, callLogs };
  })()`);
  console.log('modeCheck', modeCheck);
  check('morning mode active', modeCheck.mode === 'morning' && modeCheck.active && modeCheck.logModes >= 1);
  check('morning traffic generated', modeCheck.generated > 0);
  await sleep(800);
  await screenshot('live-morning.png');

  console.log('events', events);
  check('no console errors/exceptions', events.length === 0, JSON.stringify(events).slice(0, 300));
} catch (err) {
  console.error('SMOKE ERROR', err);
  results.push({ name: 'exception', ok: false, detail: String(err) });
} finally {
  try {
    if (ws) ws.close();
  } catch {}
  try {
    browser.kill();
  } catch {}
  server.close();
  await sleep(300);
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exitCode = 1;
}
