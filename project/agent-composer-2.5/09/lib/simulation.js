import { positions, rk4Step } from "./physics.js";

/** Neon gradient hues for each pendulum index. */
export function neonPalette(count) {
  const colors = [];
  for (let i = 0; i < count; i++) {
    const hue = (280 + (i * 360) / Math.max(count, 1)) % 360;
    colors.push(`hsl(${hue} 100% 62%)`);
  }
  return colors;
}

export class PendulumEnsemble {
  /**
   * @param {number} count 1–10
   * @param {object} params physics params
   * @param {number[]} baseState
   * @param {number} angleEpsilon default 0.001 rad
   */
  constructor(count, params, baseState, angleEpsilon = 0.001) {
    this.count = Math.min(10, Math.max(1, count));
    this.params = { ...params };
    this.angleEpsilon = angleEpsilon;
    this.states = [];
    this.trails = [];
    this.trailMax = 400;
    for (let i = 0; i < this.count; i++) {
      const s = baseState.slice();
      s[0] += i * angleEpsilon;
      this.states.push(s);
      this.trails.push([]);
    }
    this.colors = neonPalette(this.count);
  }

  reset(baseState, count = this.count) {
    this.count = Math.min(10, Math.max(1, count));
    this.states = [];
    this.trails = [];
    for (let i = 0; i < this.count; i++) {
      const s = baseState.slice();
      s[0] += i * this.angleEpsilon;
      this.states.push(s);
      this.trails.push([]);
    }
    this.colors = neonPalette(this.count);
  }

  setParams(params) {
    this.params = { ...this.params, ...params };
  }

  step(dt) {
    const { params, trailMax } = this;
    for (let i = 0; i < this.count; i++) {
      this.states[i] = rk4Step(this.states[i], params, dt);
      const { x2, y2 } = positions(this.states[i], params);
      const trail = this.trails[i];
      trail.push({ x: x2, y: y2 });
      if (trail.length > trailMax) {
        trail.splice(0, trail.length - trailMax);
      }
    }
  }

  /** Sub-stepped RK4 for display stability. */
  stepScaled(frameDt, speed) {
    const total = frameDt * speed;
    const subDt = 0.005;
    let remaining = total;
    while (remaining > 0) {
      const dt = Math.min(subDt, remaining);
      this.step(dt);
      remaining -= dt;
    }
  }
}