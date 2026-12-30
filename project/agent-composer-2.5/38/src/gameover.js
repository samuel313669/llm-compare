export const SETTLE_BEFORE_WARN_SEC = 1.5;
export const WARNING_COUNTDOWN_SEC = 3;
export const STORAGE_KEY = 'suika-merge-highscore';

export function loadHighScore(storage = globalThis.localStorage) {
  try {
    const v = parseInt(storage?.getItem(STORAGE_KEY) ?? '0', 10);
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score, storage = globalThis.localStorage) {
  try {
    const prev = loadHighScore(storage);
    if (score > prev) storage?.setItem(STORAGE_KEY, String(score));
    return Math.max(score, prev);
  } catch {
    return score;
  }
}

/** Fruits whose center is above danger line (smaller y). */
export function fruitAboveLine(body, dangerY) {
  return body.y - body.r < dangerY;
}

export function evaluateDanger(bodies, dangerY, state, dt = 1 / 60) {
  let offender = false;
  for (const b of bodies) {
    if (!b.active) continue;
    if (!fruitAboveLine(b, dangerY)) continue;
    if ((b.settledTime ?? 0) < SETTLE_BEFORE_WARN_SEC) {
      state.timer = 0;
      return { phase: 'ok', timer: 0 };
    }
    offender = true;
  }
  if (!offender) {
    state.timer = 0;
    return { phase: 'ok', timer: 0 };
  }
  state.timer += dt;
  if (state.timer >= WARNING_COUNTDOWN_SEC) {
    return { phase: 'gameover', timer: state.timer };
  }
  return { phase: 'warn', timer: state.timer };
}

export function warningFlashAlpha(timer) {
  return 0.5 + 0.5 * Math.sin(timer * 14);
}

export function formatGameOverHtml(score, high, maxFruitName) {
  return `<h2>本局结束</h2>
<p>得分：<strong>${score}</strong></p>
<p>最高纪录：${high}</p>
<p>本局最高水果：${maxFruitName}</p>
<button type="button" id="btn-retry">再来一局</button>`;
}