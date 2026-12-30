import { DEMO_SPEED, STORAGE_KEY, VIEW } from '../core/constants.js';
import { polarLayoutSnapshot, buildWatchSvg } from '../render/markup.js';
import { layoutGearTrain, gearRotationsAt } from '../core/gears.js';
import { createTimeEngine } from '../core/time.js';
import { createTourbillonClock, stepTourbillon } from '../core/tourbillon.js';
import { applyTheme, getTheme, listThemes } from './themes.js';

const gears = layoutGearTrain();

function safeStorage() {
  try {
    const probe = '__tw_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

function loadPrefs() {
  const storage = safeStorage();
  if (!storage) return {};
  try {
    return JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function savePrefs(prefs) {
  const storage = safeStorage();
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* file:// 或隐私模式忽略 */
  }
}

function $(id) {
  return document.getElementById(id);
}

function setPressed(button, pressed) {
  button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
  button.classList.toggle('active', pressed);
}

export function startWatchApp() {
  const slot = $('watch-slot');
  slot.innerHTML = buildWatchSvg();

  const prefs = loadPrefs();
  let themeId = prefs.themeId || 'classic';
  let lume = Boolean(prefs.lume);
  const engine = createTimeEngine({
    persist: (state) => savePrefs({ ...loadPrefs(), ...state, themeId, lume }),
  });
  if (prefs.mode === 'demo') engine.setMode('demo');
  if (Number.isFinite(prefs.reserveHours)) engine.restore({ reserveHours: prefs.reserveHours });

  const tourbillon = createTourbillonClock();
  applyTheme(themeId);
  document.body.classList.toggle('lume-on', lume);

  const themeButtons = [...document.querySelectorAll('[data-theme-id]')];
  const modeButtons = [...document.querySelectorAll('[data-mode]')];
  const lumeButton = $('btn-lume');
  const status = $('status');

  function syncControls() {
    for (const button of themeButtons) {
      setPressed(button, button.dataset.themeId === themeId);
    }
    for (const button of modeButtons) {
      setPressed(button, button.dataset.mode === engine.getMode());
    }
    setPressed(lumeButton, lume);
  }

  function setTheme(next) {
    themeId = getTheme(next).id;
    applyTheme(themeId);
    savePrefs({ ...loadPrefs(), themeId, lume, mode: engine.getMode(), reserveHours: engine.getReserveHours() });
    syncControls();
  }

  function setMode(next) {
    engine.setMode(next);
    savePrefs({ ...loadPrefs(), themeId, lume, mode: engine.getMode(), reserveHours: engine.getReserveHours() });
    syncControls();
  }

  function setLume(next) {
    lume = Boolean(next);
    document.body.classList.toggle('lume-on', lume);
    savePrefs({ ...loadPrefs(), themeId, lume, mode: engine.getMode(), reserveHours: engine.getReserveHours() });
    syncControls();
  }

  function wind() {
    engine.wind(18);
    const crown = $('crown-flutes');
    if (crown) {
      crown.animate(
        [{ transform: 'translate(548px, 280px) rotate(0deg)' }, { transform: 'translate(548px, 280px) rotate(48deg)' }],
        { duration: 280, easing: 'ease-out' },
      );
    }
    savePrefs({ ...loadPrefs(), themeId, lume, mode: engine.getMode(), reserveHours: engine.getReserveHours() });
  }

  themeButtons.forEach((button) => button.addEventListener('click', () => setTheme(button.dataset.themeId)));
  modeButtons.forEach((button) => button.addEventListener('click', () => setMode(button.dataset.mode)));
  lumeButton.addEventListener('click', () => setLume(!lume));
  $('crown')?.addEventListener('click', wind);
  $('watch')?.addEventListener('click', (event) => {
    const target = event.target;
    if (target && (target.id === 'crown' || target.closest?.('#crown'))) wind();
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === '1') setTheme('classic');
    if (event.key === '2') setTheme('obsidian');
    if (event.key === '3') setTheme('ivory');
    if (event.key === 'l' || event.key === 'L') setLume(!lume);
    if (event.key === 'd' || event.key === 'D') setMode(engine.getMode() === 'demo' ? 'realtime' : 'demo');
    if (event.key === 'w' || event.key === 'W') wind();
  });

  let lastTs = 0;
  function frame(ts) {
    const dt = lastTs ? (ts - lastTs) / 1000 : 0.016;
    lastTs = ts;
    const snap = engine.snapshot();
    const displaySec = snap.displayMs / 1000;

    $('hand-hour')?.setAttribute('transform', `rotate(${snap.hourAngle})`);
    $('hand-minute')?.setAttribute('transform', `rotate(${snap.minuteAngle})`);
    $('hand-second')?.setAttribute('transform', `rotate(${snap.secondAngle})`);
    $('power-reserve-hand')?.setAttribute('transform', `rotate(${snap.powerReserveAngle})`);
    const dateText = $('date-text');
    if (dateText) dateText.textContent = String(snap.dateNumber);

    const rotations = gearRotationsAt(displaySec, gears);
    rotations.forEach((item, index) => {
      const node = $(item.id);
      const gear = gears[index];
      if (node) node.setAttribute('transform', `translate(${gear.x} ${gear.y}) rotate(${item.rotationDeg})`);
    });

    const tour = stepTourbillon(tourbillon, dt, {
      displaySeconds: snap.seconds,
      speed: snap.speed,
      running: snap.running,
    });
    $('tourbillon-cage')?.setAttribute('transform', `rotate(${tour.cageAngle})`);
    $('balance-wheel')?.setAttribute(
      'transform',
      `translate(0 11.5) rotate(${tour.balanceAngle})`,
    );
    $('hairspring')?.setAttribute(
      'transform',
      `rotate(${tour.hairspringAngle}) scale(${tour.hairspringScale})`,
    );
    $('pallet-fork')?.setAttribute(
      'transform',
      `translate(15.4 -16.8) rotate(${tour.palletAngle})`,
    );
    $('escape-wheel')?.setAttribute(
      'transform',
      `translate(0 -16.8) rotate(${tour.escapeAngle})`,
    );

    if (status) {
      const modeLabel = snap.mode === 'demo' ? `演示 ${DEMO_SPEED}x` : '实时';
      const lumeLabel = lume ? ' · 夜光' : '';
      status.textContent = `${snap.isoLocal.replace('T', ' ')} · ${modeLabel}${lumeLabel} · 动力 ${Math.round(snap.powerReserveRatio * 100)}%`;
    }

    requestAnimationFrame(frame);
  }

  syncControls();
  requestAnimationFrame(frame);

  const api = {
    getState() {
      const snap = engine.snapshot();
      return {
        themeId,
        lume,
        mode: snap.mode,
        speed: snap.speed,
        dateNumber: snap.dateNumber,
        hourAngle: snap.hourAngle,
        minuteAngle: snap.minuteAngle,
        secondAngle: snap.secondAngle,
        powerReserveRatio: snap.powerReserveRatio,
        displayMs: snap.displayMs,
      };
    },
    setTheme,
    setMode,
    setLume,
    wind,
    getPolarLayout: polarLayoutSnapshot,
    listThemes,
    view: VIEW,
  };
  window.TourbillonWatch = api;
  return api;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => startWatchApp());
  } else {
    startWatchApp();
  }
}
