import {
  CASE,
  DATE_WINDOW,
  GEAR_TRAIN,
  POWER_RESERVE,
  TOURBILLON,
  VIEW,
} from './constants.js';
import { degToRad, dist, featureCenter, radToDeg, wrapDeg } from './geometry.js';

const TAU = Math.PI * 2;

function involutePolar(alpha) {
  return Math.tan(alpha) - alpha;
}

function polarPoint(radius, angle) {
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

function unwrapNear(angle, reference) {
  let value = angle;
  while (value - reference > Math.PI) value -= TAU;
  while (reference - value > Math.PI) value += TAU;
  return value;
}

function forwardDelta(from, to) {
  let delta = to - from;
  while (delta < 0) delta += TAU;
  while (delta >= TAU) delta -= TAU;
  return delta;
}

function rotatePoint(point, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: point.x * c - point.y * s, y: point.x * s + point.y * c };
}

function sampleInvolute(baseRadius, tMax, samples, mirror) {
  const points = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = (tMax * i) / samples;
    const x = baseRadius * (Math.cos(t) + t * Math.sin(t));
    const y = baseRadius * (Math.sin(t) - t * Math.cos(t));
    points.push({ x, y: mirror ? -y : y });
  }
  return points;
}

export function pitchRadius(teeth, module = GEAR_TRAIN.module) {
  return (module * teeth) / 2;
}

export function tipRadius(teeth, module = GEAR_TRAIN.module) {
  return pitchRadius(teeth, module) + GEAR_TRAIN.addendumCoeff * module;
}

export function rootRadius(teeth, module = GEAR_TRAIN.module) {
  return Math.max(module * 0.45, pitchRadius(teeth, module) - GEAR_TRAIN.dedendumCoeff * module);
}

export function baseRadius(teeth, module = GEAR_TRAIN.module, pressureAngleDeg = GEAR_TRAIN.pressureAngleDeg) {
  return pitchRadius(teeth, module) * Math.cos(degToRad(pressureAngleDeg));
}

export function centerDistance(teethA, teethB, module = GEAR_TRAIN.module) {
  return pitchRadius(teethA, module) + pitchRadius(teethB, module);
}

function tipHalfAngle(teeth, module, pressureAngleDeg, addendumRadius, base) {
  const pitchHalf = Math.PI / (2 * teeth);
  const alpha = degToRad(pressureAngleDeg);
  const alphaTip = Math.acos(Math.min(1, base / addendumRadius));
  return pitchHalf + involutePolar(alpha) - involutePolar(alphaTip);
}

function resolveAddendum(teeth, module, pressureAngleDeg) {
  const rp = pitchRadius(teeth, module);
  const rb = baseRadius(teeth, module, pressureAngleDeg);
  let ra = tipRadius(teeth, module);
  for (let i = 0; i < 18; i += 1) {
    if (tipHalfAngle(teeth, module, pressureAngleDeg, ra, rb) > 0.008) break;
    ra -= module * 0.04;
  }
  return Math.max(rp + module * 0.35, ra);
}

/**
 * 生成局部坐标系下的渐开线齿轮闭合轮廓。
 * 齿 0 中心对准 +X 轴；坐标系为数学坐标（Y 向上），渲染时再翻转到 SVG。
 */
export function generateInvoluteGearPoints(teeth, options = {}) {
  const module = options.module ?? GEAR_TRAIN.module;
  const pressureAngleDeg = options.pressureAngleDeg ?? GEAR_TRAIN.pressureAngleDeg;
  const flankSamples = options.flankSamples ?? 7;
  const arcSamples = options.arcSamples ?? 4;

  const rp = pitchRadius(teeth, module);
  const rb = baseRadius(teeth, module, pressureAngleDeg);
  const rf = rootRadius(teeth, module);
  const ra = resolveAddendum(teeth, module, pressureAngleDeg);
  const alpha = degToRad(pressureAngleDeg);
  const pitchHalf = Math.PI / (2 * teeth);
  const baseHalf = pitchHalf + involutePolar(alpha);
  const tMax = Math.sqrt(Math.max(0, (ra / rb) ** 2 - 1));
  const tMin = rf < rb ? 0 : Math.sqrt(Math.max(0, (rf / rb) ** 2 - 1));
  const toothAngle = TAU / teeth;

  const leftFlank = sampleInvolute(rb, tMax, flankSamples, false).filter((_, i, arr) => {
    const t = (tMax * i) / (arr.length - 1);
    return t + 1e-9 >= tMin;
  });
  const rightFlank = sampleInvolute(rb, tMax, flankSamples, true).filter((_, i, arr) => {
    const t = (tMax * i) / (arr.length - 1);
    return t + 1e-9 >= tMin;
  });

  const points = [];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const center = tooth * toothAngle;
    const leftBase = center - baseHalf;
    const rightBase = center + baseHalf;

    const leftFlankStart = rotatePoint(leftFlank[0], leftBase);
    const rightFlankStart = rotatePoint(rightFlank[0], rightBase);
    const leftRootAngle = rf < rb
      ? leftBase
      : unwrapNear(Math.atan2(leftFlankStart.y, leftFlankStart.x), leftBase);
    const rightRootAngle = rf < rb
      ? rightBase
      : unwrapNear(Math.atan2(rightFlankStart.y, rightFlankStart.x), rightBase);

    points.push(polarPoint(rf, leftRootAngle));
    if (rf < rb) {
      points.push(polarPoint(rb, leftBase));
    }
    for (const p of leftFlank) {
      points.push(rotatePoint(p, leftBase));
    }

    const leftTip = rotatePoint(leftFlank[leftFlank.length - 1], leftBase);
    const rightTip = rotatePoint(rightFlank[rightFlank.length - 1], rightBase);
    const leftTipAngle = unwrapNear(Math.atan2(leftTip.y, leftTip.x), center);
    const rightTipAngle = leftTipAngle + forwardDelta(
      leftTipAngle,
      unwrapNear(Math.atan2(rightTip.y, rightTip.x), center),
    );
    for (let i = 1; i < arcSamples; i += 1) {
      const a = leftTipAngle + ((rightTipAngle - leftTipAngle) * i) / arcSamples;
      points.push(polarPoint(ra, a));
    }

    for (let i = rightFlank.length - 1; i >= 0; i -= 1) {
      points.push(rotatePoint(rightFlank[i], rightBase));
    }
    if (rf < rb) {
      points.push(polarPoint(rb, rightBase));
    }
    points.push(polarPoint(rf, rightRootAngle));

    const nextLeftBase = (tooth + 1) * toothAngle - baseHalf;
    const nextLeftFlank = rotatePoint(leftFlank[0], nextLeftBase);
    const nextLeftRoot = rf < rb
      ? nextLeftBase
      : unwrapNear(Math.atan2(nextLeftFlank.y, nextLeftFlank.x), nextLeftBase);
    const rootSweep = forwardDelta(rightRootAngle, nextLeftRoot);
    for (let i = 1; i < arcSamples; i += 1) {
      const a = rightRootAngle + (rootSweep * i) / arcSamples;
      points.push(polarPoint(rf, a));
    }
  }

  return {
    teeth,
    module,
    pitchRadius: rp,
    baseRadius: rb,
    rootRadius: rf,
    tipRadius: ra,
    points,
  };
}

export function pointsToPath(points, { close = true, yFlip = true } = {}) {
  if (!points.length) return '';
  const fmt = (p) => `${p.x.toFixed(3)},${(yFlip ? -p.y : p.y).toFixed(3)}`;
  const cmds = [`M${fmt(points[0])}`];
  for (let i = 1; i < points.length; i += 1) {
    cmds.push(`L${fmt(points[i])}`);
  }
  if (close) cmds.push('Z');
  return cmds.join(' ');
}

export function generateInvoluteGearPath(teeth, options = {}) {
  const gear = generateInvoluteGearPoints(teeth, options);
  return {
    ...gear,
    path: pointsToPath(gear.points),
    hubPath: pointsToPath(circlePoints(Math.max(gear.module * 2.4, gear.rootRadius * 0.28), 28)),
  };
}

function circlePoints(radius, count) {
  return Array.from({ length: count }, (_, i) => polarPoint(radius, (TAU * i) / count));
}

function nearlySamePoint(a, b, eps = 1e-7) {
  return Math.hypot(a.x - b.x, a.y - b.y) <= eps;
}

function segmentsIntersect(a, b, c, d) {
  if (nearlySamePoint(a, c) || nearlySamePoint(a, d) || nearlySamePoint(b, c) || nearlySamePoint(b, d)) {
    return false;
  }
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);
  const eps = 1e-9;
  if (Math.abs(abC) < eps || Math.abs(abD) < eps || Math.abs(cdA) < eps || Math.abs(cdB) < eps) {
    return false;
  }
  return abC * abD < 0 && cdA * cdB < 0;
}

export function pathSelfIntersects(points) {
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    for (let j = i + 1; j < n; j += 1) {
      if (Math.abs(i - j) <= 1 || (i === 0 && j === n - 1)) continue;
      if (i === 0 && j === n - 1) continue;
      const adjacent = Math.min(Math.abs(i - j), n - Math.abs(i - j)) <= 1;
      if (adjacent) continue;
      const c = points[j];
      const d = points[(j + 1) % n];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

export function countTeethFromOutline(points) {
  const radii = points.map((p) => Math.hypot(p.x, p.y));
  const maxR = Math.max(...radii);
  const minR = Math.min(...radii);
  const threshold = minR + 0.72 * (maxR - minR);
  let count = 0;
  let high = radii[0] >= threshold;
  for (let i = 1; i <= radii.length; i += 1) {
    const nextHigh = radii[i % radii.length] >= threshold;
    if (!high && nextHigh) count += 1;
    high = nextHigh;
  }
  return count;
}

export function measureToothPeaks(points, teeth) {
  const samples = teeth * 24;
  const radii = [];
  for (let i = 0; i < samples; i += 1) {
    const angle = (TAU * i) / samples;
    let best = 0;
    for (const p of points) {
      const pa = Math.atan2(p.y, p.x);
      let delta = Math.abs(pa - angle);
      delta = Math.min(delta, TAU - delta);
      if (delta < TAU / samples) best = Math.max(best, Math.hypot(p.x, p.y));
    }
    radii.push(best);
  }
  const mean = radii.reduce((sum, value) => sum + value, 0) / radii.length;
  const peaks = [];
  for (let i = 0; i < samples; i += 1) {
    const prev = radii[(i - 1 + samples) % samples];
    const next = radii[(i + 1) % samples];
    if (radii[i] >= prev && radii[i] > next && radii[i] > mean) {
      peaks.push((TAU * i) / samples);
    }
  }
  const merged = [];
  for (const angle of peaks) {
    if (!merged.length || Math.min(Math.abs(angle - merged[merged.length - 1]), TAU - Math.abs(angle - merged[merged.length - 1])) > TAU / (teeth * 3)) {
      merged.push(angle);
    }
  }
  return { peakCount: merged.length, firstPeakAngle: merged[0] ?? null, expected: teeth };
}

const LAYOUT_HEADINGS_DEG = Object.freeze([200, 250, 310]);
const LAYOUT_START = Object.freeze({ x: 214, y: 248 });

export function layoutGearTrain(options = {}) {
  const teeth = options.teeth ?? GEAR_TRAIN.teeth;
  const module = options.module ?? GEAR_TRAIN.module;
  const start = options.start ?? LAYOUT_START;
  const headings = options.headings ?? LAYOUT_HEADINGS_DEG;

  const gears = teeth.map((z, index) => {
    const profile = generateInvoluteGearPath(z, { module });
    return {
      id: `gear-${index + 1}`,
      index,
      teeth: z,
      module,
      ...profile,
      x: 0,
      y: 0,
      baseRotationDeg: 0,
      direction: index % 2 === 0 ? 1 : -1,
    };
  });

  gears[0].x = start.x;
  gears[0].y = start.y;

  for (let i = 0; i < gears.length - 1; i += 1) {
    const heading = degToRad(headings[i]);
    const cd = centerDistance(gears[i].teeth, gears[i + 1].teeth, module);
    gears[i + 1].x = gears[i].x + cd * Math.cos(heading);
    gears[i + 1].y = gears[i].y + cd * Math.sin(heading);
  }

  for (let i = 0; i < gears.length - 1; i += 1) {
    const a = gears[i];
    const b = gears[i + 1];
    const lineDeg = radToDeg(Math.atan2(b.y - a.y, b.x - a.x));
    if (i === 0) {
      a.baseRotationDeg = wrapDeg(lineDeg);
    }
    const gapOffset = 180 / b.teeth;
    b.baseRotationDeg = wrapDeg(lineDeg + 180 - gapOffset);
  }

  return gears;
}

export function gearAngularVelocity(teeth, driverPeriodSec = GEAR_TRAIN.driverPeriodSec) {
  const omega = [360 / driverPeriodSec];
  for (let i = 0; i < teeth.length - 1; i += 1) {
    omega.push((-omega[i] * teeth[i]) / teeth[i + 1]);
  }
  return omega;
}

export function gearRotationsAt(timeSec, gears = layoutGearTrain()) {
  const omega = gearAngularVelocity(gears.map((g) => g.teeth));
  return gears.map((gear, index) => ({
    id: gear.id,
    rotationDeg: gear.baseRotationDeg + omega[index] * timeSec,
    omegaDegPerSec: omega[index],
    direction: Math.sign(omega[index]) || 1,
  }));
}

export function verifyGearTrain(gears = layoutGearTrain()) {
  const issues = [];
  const tourbillon = featureCenter(TOURBILLON.distance, TOURBILLON.watchDeg);
  const date = featureCenter(DATE_WINDOW.distance, DATE_WINDOW.watchDeg);
  const reserve = featureCenter(POWER_RESERVE.distance, POWER_RESERVE.watchDeg);
  const omega = gearAngularVelocity(gears.map((g) => g.teeth));

  if (gears.length < 4) issues.push('齿轮数量少于 4');

  for (let i = 0; i < gears.length; i += 1) {
    const gear = gears[i];
    const originDist = Math.hypot(gear.x - VIEW.cx, gear.y - VIEW.cy);
    if (originDist + gear.tipRadius > CASE.dial - 2) {
      issues.push(`${gear.id} 超出表盘`);
    }
    if (dist(gear, tourbillon) < gear.tipRadius + TOURBILLON.plateRadius + 2) {
      issues.push(`${gear.id} 与陀飞轮干涉`);
    }
    if (dist(gear, date) < gear.tipRadius + 18) {
      issues.push(`${gear.id} 与日期窗干涉`);
    }
    if (dist(gear, reserve) < gear.tipRadius + POWER_RESERVE.radius + 2) {
      issues.push(`${gear.id} 与动力储存干涉`);
    }
    if (pathSelfIntersects(gear.points)) {
      issues.push(`${gear.id} 齿廓自交`);
    }
    if (i > 0) {
      const prev = gears[i - 1];
      const cd = dist(prev, gear);
      const expected = centerDistance(prev.teeth, gear.teeth, gear.module);
      if (Math.abs(cd - expected) > 0.05) {
        issues.push(`${prev.id}/${gear.id} 中心距 ${cd.toFixed(3)} ≠ ${expected.toFixed(3)}`);
      }
      if (Math.abs(prev.module - gear.module) > 1e-9) {
        issues.push(`${prev.id}/${gear.id} 模数不一致`);
      }
      if (Math.sign(omega[i - 1]) === Math.sign(omega[i])) {
        issues.push(`${prev.id}/${gear.id} 转向未相反`);
      }
      const ratio = Math.abs(omega[i] / omega[i - 1]);
      const expectedRatio = prev.teeth / gear.teeth;
      if (Math.abs(ratio - expectedRatio) > 1e-9) {
        issues.push(`${prev.id}/${gear.id} 转速比错误`);
      }
    }
  }

  return { ok: issues.length === 0, issues, omega };
}

export function spokePath(inner, outer, count, width) {
  const parts = [];
  for (let i = 0; i < count; i += 1) {
    const angle = (TAU * i) / count;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const px = -dy * width;
    const py = dx * width;
    const x1 = dx * inner;
    const y1 = dy * inner;
    const x2 = dx * outer;
    const y2 = dy * outer;
    parts.push(
      `M${(x1 + px).toFixed(2)},${(-(y1 + py)).toFixed(2)} L${(x2 + px).toFixed(2)},${(-(y2 + py)).toFixed(2)} L${(x2 - px).toFixed(2)},${(-(y2 - py)).toFixed(2)} L${(x1 - px).toFixed(2)},${(-(y1 - py)).toFixed(2)} Z`,
    );
  }
  return parts.join(' ');
}
