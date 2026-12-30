import { TOURBILLON } from './constants.js';
import { clamp, degToRad, wrapDeg } from './geometry.js';

const TWO_PI = Math.PI * 2;

export const TOURBILLON_LAYOUT = Object.freeze({
  balance: Object.freeze({ x: 0, y: 11.5, rim: 15.6, hub: 2.4 }),
  escape: Object.freeze({ x: 0, y: -16.8, teeth: TOURBILLON.escapeTeeth, tip: 8.6, root: 6.3, hub: 2.15 }),
  pallet: Object.freeze({
    x: 15.4,
    y: -16.8,
    jewelRadius: 1.05,
    entry: Object.freeze({ x: -8.55, y: -3.15 }),
    exit: Object.freeze({ x: -8.55, y: 3.15 }),
    amplitudeDeg: 7.4,
  }),
  cageRadius: TOURBILLON.cageRadius,
});

export function hairspringPath(turns = 5.4, inner = 2.6, outer = 12.8, samples = 180) {
  const points = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const angle = t * turns * TWO_PI;
    const radius = inner + (outer - inner) * t;
    points.push({
      x: radius * Math.cos(angle),
      y: radius * Math.sin(angle),
    });
  }
  const cmds = [`M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`];
  for (let i = 1; i < points.length; i += 1) {
    cmds.push(`L${points[i].x.toFixed(2)},${points[i].y.toFixed(2)}`);
  }
  return cmds.join(' ');
}

export function createTourbillonClock() {
  return {
    cageAngle: 0,
    visualTime: 0,
    lastBeat: -1,
    escapeAngle: 0,
  };
}

function visualEscapementHz(speed) {
  return speed > 1 ? TOURBILLON.balanceHz : TOURBILLON.balanceHz;
}

export function stepTourbillon(state, dtReal, { displaySeconds, speed = 1, running = true } = {}) {
  const dt = clamp(dtReal, 0, 0.08);
  if (running) {
    state.cageAngle = wrapDeg((displaySeconds / TOURBILLON.periodSec) * 360);
    state.visualTime += dt;
  }

  const hz = visualEscapementHz(speed);
  const phase = state.visualTime * hz * TWO_PI;
  const balanceAngle = Math.sin(phase) * TOURBILLON.balanceAmplitudeDeg;
  const beatIndex = Math.floor(state.visualTime * hz * 2 + 1e-9);
  if (beatIndex !== state.lastBeat) {
    if (state.lastBeat >= 0 && running) {
      state.escapeAngle = wrapDeg(state.escapeAngle + 180 / TOURBILLON.escapeTeeth);
    }
    state.lastBeat = beatIndex;
  }

  const palletAngle = Math.sin(phase) * TOURBILLON_LAYOUT.pallet.amplitudeDeg;
  const hairspringScale = 1 + Math.cos(phase) * 0.045;
  const hairspringAngle = balanceAngle * 0.18;

  return {
    cageAngle: state.cageAngle,
    balanceAngle,
    palletAngle,
    escapeAngle: state.escapeAngle,
    hairspringScale,
    hairspringAngle,
    beatIndex,
    phase,
    hz,
  };
}

export function palletJewelWorld(palletAngleDeg, which) {
  const pallet = TOURBILLON_LAYOUT.pallet;
  const local = which === 'exit' ? pallet.exit : pallet.entry;
  const rad = degToRad(palletAngleDeg);
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: pallet.x + local.x * c - local.y * s,
    y: pallet.y + local.x * s + local.y * c,
  };
}

export function jewelEscapeClearance(palletAngleDeg) {
  const escape = TOURBILLON_LAYOUT.escape;
  const jewelR = TOURBILLON_LAYOUT.pallet.jewelRadius;
  const jewels = ['entry', 'exit'].map((which) => {
    const p = palletJewelWorld(palletAngleDeg, which);
    const d = Math.hypot(p.x - escape.x, p.y - escape.y);
    return {
      which,
      distance: d,
      hubGap: d - jewelR - escape.hub,
      rootGap: d - jewelR - escape.root,
    };
  });
  return jewels;
}

export function verifyTourbillonGeometry() {
  const issues = [];
  const escape = TOURBILLON_LAYOUT.escape;
  const balance = TOURBILLON_LAYOUT.balance;
  const pallet = TOURBILLON_LAYOUT.pallet;
  const samples = [];

  for (let angle = -pallet.amplitudeDeg; angle <= pallet.amplitudeDeg + 1e-9; angle += 0.4) {
    for (const jewel of jewelEscapeClearance(angle)) {
      samples.push(jewel);
      if (jewel.hubGap < 0.55) {
        issues.push(`${jewel.which} 宝石侵入擒纵轮轮毂，间隙 ${jewel.hubGap.toFixed(2)}`);
      }
    }
  }

  const balanceEscape = Math.hypot(balance.x - escape.x, balance.y - escape.y);
  if (balanceEscape < balance.rim + escape.tip + 1.2) {
    issues.push('摆轮与擒纵轮重叠');
  }

  const palletToEscape = Math.hypot(pallet.x - escape.x, pallet.y - escape.y);
  if (palletToEscape < escape.tip + 4) {
    issues.push('擒纵叉轴心过于靠近擒纵轮');
  }

  const minHub = Math.min(...samples.map((s) => s.hubGap));
  return {
    ok: issues.length === 0,
    issues,
    minHubGap: minHub,
    balanceEscape,
  };
}

export function tourbillonCenter() {
  return {
    watchDeg: TOURBILLON.watchDeg,
    distance: TOURBILLON.distance,
  };
}
