/**
 * 2D scalar wave equation FDM solver (usable in Node tests and browser).
 * ∂²u/∂t² = c² ∇²u - γ ∂u/∂t
 */
export class WaveEngine {
  /**
   * @param {number} width
   * @param {number} height
   * @param {{ c?: number, gamma?: number, dt?: number, boundaryWidth?: number }} opts
   */
  constructor(width, height, opts = {}) {
    this.width = width;
    this.height = height;
    this.c = opts.c ?? 0.45;
    this.gamma = opts.gamma ?? 0.018;
    this.dt = opts.dt ?? 0.55;
    this.boundaryWidth = opts.boundaryWidth ?? 12;

    const n = width * height;
    this.u0 = new Float32Array(n);
    this.u1 = new Float32Array(n);
    this.u2 = new Float32Array(n);
    /** @type {Uint8Array} 0 = water, 1 = rigid wall */
    this.obstacles = new Uint8Array(n);

    this._damp = new Float32Array(n);
    this._buildBoundaryDamping();
    this.time = 0;
    this.impulses = [];
    this.drivers = [];
  }

  idx(x, y) {
    return y * this.width + x;
  }

  inBounds(x, y) {
    return x >= 0 && x < this.width && y >= 0 && y < this.height;
  }

  _buildBoundaryDamping() {
    const { width, height, boundaryWidth } = this;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dist = Math.min(x, y, width - 1 - x, height - 1 - y);
        let f = 1;
        if (dist < boundaryWidth) {
          const t = dist / boundaryWidth;
          f = t * t * (3 - 2 * t);
        }
        this._damp[this.idx(x, y)] = f;
      }
    }
  }

  clearField() {
    this.u0.fill(0);
    this.u1.fill(0);
    this.u2.fill(0);
    this.impulses.length = 0;
    this.time = 0;
  }

  clearObstacles() {
    this.obstacles.fill(0);
  }

  setWall(x, y, value = 1) {
    if (!this.inBounds(x, y)) return;
    const i = this.idx(x, y);
    this.obstacles[i] = value ? 1 : 0;
    this.u0[i] = 0;
    this.u1[i] = 0;
    this.u2[i] = 0;
  }

  addImpulse(gx, gy, radius, strength) {
    this.impulses.push({ gx, gy, radius, strength });
  }

  /**
   * @param {{ x: number, y: number, freq: number, amp: number, phase?: number }} d
   */
  addDriver(d) {
    this.drivers.push({
      x: d.x,
      y: d.y,
      freq: d.freq,
      amp: d.amp,
      phase: d.phase ?? 0,
      vx: d.vx ?? 0,
      vy: d.vy ?? 0,
    });
  }

  clearDrivers() {
    this.drivers.length = 0;
  }

  setDriverVelocity(index, vx, vy) {
    if (this.drivers[index]) {
      this.drivers[index].vx = vx;
      this.drivers[index].vy = vy;
    }
  }

  step(steps = 1) {
    for (let s = 0; s < steps; s++) {
      this._integrate();
      this.time += this.dt;
    }
  }

  _integrate() {
    const { width, height, c, gamma, dt } = this;
    const c2dt2 = c * c * dt * dt;
    const gdt = gamma * dt;
    const u0 = this.u0;
    const u1 = this.u1;
    const u2 = this.u2;
    const obs = this.obstacles;
    const damp = this._damp;

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (obs[i]) {
          u2[i] = 0;
          continue;
        }
        const lap =
          u1[i - 1] +
          u1[i + 1] +
          u1[i - width] +
          u1[i + width] -
          4 * u1[i];
        const vel = u1[i] - u0[i];
        let v = 2 * u1[i] - u0[i] + c2dt2 * lap - gdt * vel;
        v *= damp[i];
        u2[i] = v;
      }
    }

    for (const imp of this.impulses) {
      this._applyImpulse(imp);
    }
    this.impulses.length = 0;

    for (const d of this.drivers) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      const ix = Math.round(d.x);
      const iy = Math.round(d.y);
      const val = d.amp * Math.sin(d.freq * this.time + d.phase);
      this._stampDisk(ix, iy, 2, val);
    }

    const tmp = this.u0;
    this.u0 = this.u1;
    this.u1 = this.u2;
    this.u2 = tmp;
  }

  /** @param {{ gx: number, gy: number, radius: number, strength: number }} imp */
  _applyImpulse(imp) {
    const r = imp.radius;
    const r2 = r * r;
    const cx = imp.gx;
    const cy = imp.gy;
    const y0 = Math.max(1, Math.floor(cy - r));
    const y1 = Math.min(this.height - 2, Math.ceil(cy + r));
    const x0 = Math.max(1, Math.floor(cx - r));
    const x1 = Math.min(this.width - 2, Math.ceil(cx + r));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 > r2) continue;
        const i = this.idx(x, y);
        if (this.obstacles[i]) continue;
        const falloff = 1 - Math.sqrt(d2) / r;
        this.u1[i] += imp.strength * falloff;
      }
    }
  }

  _stampDisk(cx, cy, r, val) {
    const r2 = r * r;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r2) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!this.inBounds(x, y)) continue;
        const i = this.idx(x, y);
        if (this.obstacles[i]) continue;
        this.u1[i] += val;
      }
    }
  }

  /** Peak |u| for tests */
  maxAmplitude() {
    let m = 0;
    for (let i = 0; i < this.u1.length; i++) {
      const a = Math.abs(this.u1[i]);
      if (a > m) m = a;
    }
    return m;
  }

  sampleBilinear(fx, fy) {
    const x = Math.max(0, Math.min(this.width - 1.001, fx));
    const y = Math.max(0, Math.min(this.height - 1.001, fy));
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const w = this.width;
    const i00 = y0 * w + x0;
    const i10 = i00 + 1;
    const i01 = i00 + w;
    const i11 = i01 + 1;
    const u = this.u1;
    return (
      u[i00] * (1 - tx) * (1 - ty) +
      u[i10] * tx * (1 - ty) +
      u[i01] * (1 - tx) * ty +
      u[i11] * tx * ty
    );
  }
}