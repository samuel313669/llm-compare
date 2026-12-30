/** Build obstacle walls & drivers for classic demos */

/**
 * @param {WaveEngine} eng
 * @param {number} slitGap cells between slits
 * @param {number} slitWidth
 */
export function setupDoubleSlit(eng, slitGap = 14, slitWidth = 3) {
  eng.clearField();
  eng.clearObstacles();
  eng.clearDrivers();
  const w = eng.width;
  const h = eng.height;
  const barX = Math.floor(w * 0.42);
  const cy = (h / 2) | 0;
  for (let y = 1; y < h - 1; y++) {
    if (y < cy - slitGap - slitWidth || y > cy + slitGap + slitWidth) {
      eng.setWall(barX, y, 1);
    } else if (y >= cy - slitWidth && y <= cy + slitWidth) {
      /* slit A */
    } else if (y >= cy + slitGap - slitWidth && y <= cy + slitGap + slitWidth) {
      /* slit B */
    } else {
      eng.setWall(barX, y, 1);
    }
  }
  const planeX = 10;
  const ampLine = 0.22;
  for (let y = 8; y < h - 8; y += 4) {
    eng.addDriver({ x: planeX, y, freq: 0.32, amp: ampLine, phase: 0 });
  }
}

export function setupTwoPointSources(eng) {
  eng.clearField();
  eng.clearObstacles();
  eng.clearDrivers();
  const cx = (eng.width / 2) | 0;
  const cy = (eng.height / 2) | 0;
  const sep = 22;
  const f = 0.28;
  eng.addDriver({ x: cx, y: cy - sep, freq: f, amp: 0.7, phase: 0 });
  eng.addDriver({ x: cx, y: cy + sep, freq: f, amp: 0.7, phase: 0 }); // 2nd source gets UI phase offset
}

/**
 * @param {WaveEngine} eng
 * @param {number} slitWidth
 */
export function setupSingleSlit(eng, slitWidth = 6) {
  eng.clearField();
  eng.clearObstacles();
  eng.clearDrivers();
  const w = eng.width;
  const h = eng.height;
  const barX = Math.floor(w * 0.38);
  const cy = (h / 2) | 0;
  for (let y = 1; y < h - 1; y++) {
    if (y < cy - slitWidth || y > cy + slitWidth) eng.setWall(barX, y, 1);
  }
  eng.addDriver({ x: 12, y: cy, freq: 0.26, amp: 0.85, phase: 0 });
}

export function setupDoppler(eng) {
  eng.clearField();
  eng.clearObstacles();
  eng.clearDrivers();
  eng.addDriver({
    x: eng.width * 0.25,
    y: eng.height * 0.5,
    freq: 0.35,
    amp: 0.75,
    phase: 0,
    vx: 0.35,
    vy: 0,
  });
}

export function setupEllipseFocus(eng) {
  eng.clearField();
  eng.clearObstacles();
  eng.clearDrivers();
  const w = eng.width;
  const h = eng.height;
  const cx = w * 0.5;
  const cy = h * 0.5;
  const a = w * 0.38;
  const b = h * 0.34;
  const thick = 2.2;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const nx = (x - cx) / a;
      const ny = (y - cy) / b;
      const r = Math.sqrt(nx * nx + ny * ny);
      if (Math.abs(r - 1) * Math.min(a, b) < thick) eng.setWall(x, y, 1);
    }
  }
  const c = Math.sqrt(Math.max(1, a * a - b * b));
  eng.addDriver({ x: cx - c, y: cy, freq: 0.3, amp: 0.65, phase: 0 });
}