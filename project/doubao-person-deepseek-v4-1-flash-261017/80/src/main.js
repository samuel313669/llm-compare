import {
  defaultLoadouts, CANONICAL_TEAM, DEMO_DIFFICULTY, DEMO_MISSION_ID,
  teamPower, CHAR_BY_ID,
} from './data.js';
import { icon } from './icons.js';
import { q, showToast } from './ui.js';

const SCREEN_LOADERS = {
  title: () => import('./screens/title.js').then(m => m.createTitleScreen),
  story: () => import('./screens/story.js').then(m => m.createStoryScreen),
  quest: () => import('./screens/quest.js').then(m => m.createQuestScreen),
  formation: () => import('./screens/formation.js').then(m => m.createFormationScreen),
  battle: () => import('./screens/battle.js').then(m => m.createBattleScreen),
  ultimate: () => import('./screens/battle.js').then(m => m.createUltimateShowcaseScreen),
  results: () => import('./screens/results.js').then(m => m.createResultsScreen),
  tour: () => import('./tour.js').then(m => m.createTourController),
};

const PARENTS = {
  title: null,
  story: 'title',
  quest: 'story',
  formation: 'quest',
  battle: 'formation',
  ultimate: 'battle',
  results: 'battle',
};

const DIRECTORY = [
  { id: 'title',     no: '01', label: '标题',     icon: 'windrose' },
  { id: 'story',     no: '02', label: '剧情',     icon: 'book' },
  { id: 'quest',     no: '03', label: '任务柜台', icon: 'quest' },
  { id: 'formation', no: '04', label: '编队养成', icon: 'shield' },
  { id: 'battle',    no: '05', label: '战斗',     icon: 'boss' },
  { id: 'ultimate',  no: '06', label: '奥义连锁', icon: 'spark' },
  { id: 'results',   no: '07', label: '结算',     icon: 'chest' },
];

export const state = {
  screen: 'title',
  history: [],
  exportMode: false,
  tour: { active: false, playing: false, t: 0, fps: 30 },
  settings: {
    masterVolume: 80,
    textSpeed: 'normal',
    screenShake: true,
    keyHints: true,
  },
  title: { started: false, menuIndex: 0 },
  story: { line: 0, auto: false, fast: false, chapterCard: false, glossary: null, screenMode: 'dialogue' },
  quest: { difficulty: DEMO_DIFFICULTY, selectedId: DEMO_MISSION_ID },
  team: [...CANONICAL_TEAM],
  loadouts: defaultLoadouts(),
  formation: {
    selectedSlot: 0,
    detailOpen: false,
    detailChar: null,
    targetSkill: 0,
    targetSigil: 0,
    preview: null,
    switchedChar: null,
    justChanged: null,
  },
  missionId: DEMO_MISSION_ID,
  results: { skipped: false, revealT: 0, fromTour: false, battleStats: null },
  battle: { launched: false, showcase: false },
};

export const root = q('#screen-root');
const stage = q('#stage');
const viewport = q('#viewport');
const wipe = q('#scene-wipe');
const directory = q('#directory');
const stageShell = q('#stage-shell');

let controller = null;
let controllerToken = 0;
let transitioning = false;
let loadingPromises = new Map();
let tourCtl = null;
let lastFrame = performance.now();

function loadFactory(name) {
  if (!SCREEN_LOADERS[name]) return Promise.reject(new Error('Unknown screen: ' + name));
  if (!loadingPromises.has(name)) {
    loadingPromises.set(name, SCREEN_LOADERS[name]().catch(err => {
      loadingPromises.delete(name);
      throw err;
    }));
  }
  return loadingPromises.get(name);
}

function placeholderFactory(name) {
  return () => ({
    name,
    mount(el) {
      el.innerHTML = `<section class="screen placeholder-screen" style="display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,#183b58,#071321 70%);color:#f5e9ce">
        <div style="text-align:center">
          <div class="kicker" style="justify-content:center;margin-bottom:14px">STAGE UNDER CONSTRUCTION</div>
          <h2 style="font-family:var(--font-serif);font-size:52px;letter-spacing:.2em">${name}</h2>
          <p style="margin-top:16px;color:#b5a482;letter-spacing:.16em">此界面将在下一阶段接入</p>
        </div>
      </section>`;
    },
    destroy() {},
    onKey(e) { if (e.key === 'Escape') ctx.back(); },
    tick() {},
  });
}

export function layout() {
  const cw = viewport.clientWidth;
  const ch = viewport.clientHeight;
  const scale = Math.max(0.05, Math.min(cw / 1600, ch / 900));
  const x = (cw - 1600 * scale) / 2;
  const y = (ch - 900 * scale) / 2;
  stage.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${scale.toFixed(6)})`;
  stage.dataset.scale = String(scale);
}

function buildDirectory() {
  directory.innerHTML = `
    <div class="dir-label">界面目录</div>
    ${DIRECTORY.map(d => `<button class="dir-btn" type="button" data-screen="${d.id}" title="跳转到「${d.label}」"><span class="dir-no">${d.no}</span>${d.label}</button>`).join('')}
    <button class="dir-btn dir-play" type="button" data-action="play-tour">${icon('play')}<span>演示录像</span></button>
  `;
  directory.addEventListener('click', e => {
    const play = e.target.closest('[data-action="play-tour"]');
    if (play) {
      if (window.__toggleTourPlayback) window.__toggleTourPlayback();
      return;
    }
    const btn = e.target.closest('[data-screen]');
    if (!btn) return;
    if (ctx.state.exportMode) return;
    if (window.__stopTourPlayback) window.__stopTourPlayback();
    navigate(btn.dataset.screen, { clearHistory: true, directory: true });
  });
  updateDirectory();
}

export function updateDirectory() {
  directory.querySelectorAll('[data-screen]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.screen === state.screen);
  });
}

function destroyCurrent() {
  if (controller) {
    try { controller.destroy?.(); } catch (err) { console.warn(err); }
    controller = null;
  }
}

async function installScreen(name, opts = {}) {
  destroyCurrent();
  state.screen = name;
  root.innerHTML = '';
  updateDirectory();
  let factory;
  try {
    factory = await loadFactory(name);
  } catch (err) {
    console.warn(`Screen "${name}" loader unavailable, using placeholder.`, err?.message || err);
    factory = placeholderFactory(name);
  }
  if (opts.token !== undefined && opts.token !== controllerToken) return false;
  controller = factory(ctx);
  controller.name = name;
  controller.mount(root, opts);
  if (opts.tour) {
    // handled by tour controller
  }
  stage.dataset.screen = name;
  return true;
}

export async function mountScreenImmediate(name, opts = {}) {
  controllerToken++;
  const token = controllerToken;
  return installScreen(name, { ...opts, token });
}

function runWipe(midCallback) {
  return new Promise(resolve => {
    if (state.exportMode) { midCallback(); resolve(); return; }
    transitioning = true;
    wipe.classList.remove('cover', 'reveal');
    void wipe.offsetWidth;
    wipe.classList.add('cover');
    window.setTimeout(async () => {
      await midCallback();
      wipe.classList.remove('cover');
      wipe.classList.add('reveal');
      window.setTimeout(() => {
        wipe.classList.remove('reveal');
        transitioning = false;
        resolve();
      }, 340);
    }, 275);
  });
}

export async function navigate(name, opts = {}) {
  if (!SCREEN_LOADERS[name]) return;
  if (transitioning && !opts.force) return;
  if (opts.clearHistory) state.history = [];
  else if (opts.push !== false && state.screen && state.screen !== name) state.history.push(state.screen);

  if (state.exportMode) {
    await mountScreenImmediate(name, opts);
    return;
  }
  await runWipe(async () => {
    await mountScreenImmediate(name, opts);
  });
}

export async function back() {
  if (transitioning) return;
  let target = state.history.pop();
  if (!target || target === state.screen) target = PARENTS[state.screen] || 'title';
  await navigate(target, { push: false });
}

export function applySettings() {
  document.body.classList.toggle('hide-hints', !state.settings.keyHints);
  document.body.dataset.textSpeed = state.settings.textSpeed;
}

function preloadAll() {
  return Promise.all(Object.keys(SCREEN_LOADERS).map(async name => {
    try { await loadFactory(name); } catch (err) { /* missing module during staged build */ }
  }));
}

export const ctx = {
  state,
  root,
  stage,
  navigate,
  back,
  layout,
  showToast,
  preloadAll,
  applySettings,
  startFromTitle(kind) {
    if (kind === 'new') {
      state.loadouts = defaultLoadouts();
      state.team = [...CANONICAL_TEAM];
      state.quest = { difficulty: DEMO_DIFFICULTY, selectedId: DEMO_MISSION_ID };
      state.story = { ...state.story, line: 0, auto: false, fast: false, chapterCard: false, screenMode: 'dialogue', glossary: null };
      state.results.skipped = false;
      state.results.revealT = 0;
    }
    state.missionId = DEMO_MISSION_ID;
    navigate('story', { fresh: kind === 'new' });
  },
  enterFormationDetail(charId) {
    state.formation.detailOpen = true;
    state.formation.detailChar = charId;
    state.formation.preview = null;
    state.formation.justChanged = null;
  },
  enterBattle(opts = {}) {
    state.battle = { launched: true, showcase: Boolean(opts.showcase) };
    return navigate(opts.showcase ? 'ultimate' : 'battle', opts);
  },
  async enterResults(payload = {}) {
    state.results.skipped = false;
    state.results.revealT = 0;
    state.results.fromTour = Boolean(payload.fromTour);
    state.results.battleStats = payload.stats || null;
    return navigate('results', { clearHistory: false });
  },
  // --- deterministic helpers used by the tour / exporter ---
  async tourEnsureScreen(name) {
    if (controller?.name === name) return controller;
    controllerToken++;
    const token = controllerToken;
    destroyCurrent();
    state.screen = name;
    root.innerHTML = '';
    updateDirectory();
    const factory = await loadFactory(name);
    if (token !== controllerToken) return controller;
    controller = factory(ctx);
    controller.name = name;
    controller.mount(root, {});
    stage.dataset.screen = name;
    return controller;
  },
  getController() { return controller; },
  setTourCtl(c) { tourCtl = c; },
  setExportMode(on) {
    state.exportMode = Boolean(on);
    document.body.classList.toggle('export-mode', state.exportMode);
    layout();
  },
  directoryEl() { return directory; },
};

window.__APP__ = { state, ctx, navigate, back, mountScreenImmediate };

// ---------- global events ----------
window.addEventListener('keydown', e => {
  if (state.exportMode) return;
  if (tourCtl && state.tour.playing) {
    tourCtl.onKey?.(e);
    return;
  }
  controller?.onKey?.(e);
});
window.addEventListener('resize', layout);

function frameLoop(now) {
  const rawDt = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = Math.max(0, Math.min(rawDt, 0.05));
  if (!state.exportMode) {
    if (state.tour.playing && tourCtl) tourCtl.playTick(dt);
    else controller?.tick?.(dt);
  }
  requestAnimationFrame(frameLoop);
}

async function boot() {
  buildDirectory();
  layout();
  applySettings();
  await mountScreenImmediate('title');
  preloadAll();
  requestAnimationFrame(now => { lastFrame = now; requestAnimationFrame(frameLoop); });
  window.__APP_READY__ = true;
}

boot();

export default ctx;