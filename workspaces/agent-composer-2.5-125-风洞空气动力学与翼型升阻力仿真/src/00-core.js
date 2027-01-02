/* ==========================================================================
 * AeroTunnel LBM — 00-core.js
 * Real D2Q9 Lattice-Boltzmann solver (BGK), halfway bounce-back obstacles,
 * momentum-exchange forces, aerodynamic coefficients and stability guards.
 * Pure dependency-free JavaScript. Registers on root.AeroTunnel.
 * ========================================================================== */
(function (root) {
  'use strict';
  const AT = (root.AeroTunnel = root.AeroTunnel || {});

  const NX = 280;
  const NY = 120;

  // D2Q9 lattice directions (physical coordinates: x right, y UP).
  // Grid row j increases downward, so source row = j + CY[k].
  const CX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
  const CY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
  const OPP = [0, 3, 4, 1, 2, 7, 8, 5, 6];
  const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];

  const W0 = W[0], W1 = W[1], W5 = W[5];
  const U_CLAMP = 0.38;        // max lattice velocity (Mach limiter, Ma ≈ 0.66)
  const U_CLAMP2 = U_CLAMP * U_CLAMP;
  const RHO_MIN = 0.25;
  const RHO_MAX = 2.30;

  function feqInto(arr, b, r, u, v) {
    const u2 = u * u + v * v;
    const one = 1 - 1.5 * u2;
    const rw1 = r * W1, rw5 = r * W5;
    const uu = u * u, vv = v * v, uv = u * v;
    arr[b]     = r * W0 * one;
    arr[b + 1] = rw1 * (one + 3 * u + 4.5 * uu);
    arr[b + 2] = rw1 * (one + 3 * v + 4.5 * vv);
    arr[b + 3] = rw1 * (one - 3 * u + 4.5 * uu);
    arr[b + 4] = rw1 * (one - 3 * v + 4.5 * vv);
    arr[b + 5] = rw5 * (one + 3 * (u + v) + 4.5 * (u + v) * (u + v));
    arr[b + 6] = rw5 * (one + 3 * (v - u) + 4.5 * (v - u) * (v - u));
    arr[b + 7] = rw5 * (one - 3 * (u + v) + 4.5 * (u + v) * (u + v));
    arr[b + 8] = rw5 * (one + 3 * (u - v) + 4.5 * (u - v) * (u - v));
  }

  class LBMSolver {
    constructor(nx, ny) {
      this.nx = nx || NX;
      this.ny = ny || NY;
      const N = this.nx * this.ny;
      this.N = N;
      this.f = new Float32Array(N * 9);
      this.g = new Float32Array(N * 9);
      this.rho = new Float32Array(N).fill(1);
      this.ux = new Float32Array(N);
      this.uy = new Float32Array(N);
      this.solid = new Uint8Array(N);

      // Flow / physics parameters
      this.targetU = 0.10;      // freestream lattice velocity set by slider
      this.curU = 0.10;         // ramped actual inlet velocity
      this.rampRate = 0.0022;   // per frame
      this.Re = 800;            // target Reynolds number
      this.L = 68;              // characteristic length (lattice cells)
      this.nuMin = 0.0008;
      this.tau = 0.55;
      this.omega = 1 / 0.55;
      this.reEff = 800;

      // Forces (lattice units) & coefficients
      this.forceX = 0;
      this.forceY = 0;
      this.FxS = 0;
      this.FyS = 0;
      this.coeffAlpha = 0.012;  // EMA per lattice step
      this.cl = 0;
      this.cd = 0;
      this.ld = 0;

      // Diagnostics / stability
      this.stepCount = 0;
      this.anomalies = 0;
      this.autoReset = true;
      this.lastAnomalyStep = -1;
      this.anomalyPulse = 0;
      this.maxRhoSeen = 1;
      this.minRhoSeen = 1;
      this.velLimitHits = 0;
      this.extraTau = 0;        // optional viscous cushion (not used by default)

      this.resetFlow(this.targetU);
    }

    /** Fill the whole domain with uniform equilibrium flow at velocity u. */
    resetFlow(u) {
      const U = (u === undefined) ? this.targetU : u;
      this.curU = U;
      const N = this.N;
      this.rho.fill(1);
      this.ux.fill(U);
      this.uy.fill(0);
      const f = this.f, g = this.g;
      for (let idx = 0; idx < N; idx++) {
        const b = idx * 9;
        feqInto(f, b, 1, U, 0);
        for (let k = 0; k < 9; k++) g[b + k] = f[b + k];
      }
      this.forceX = this.forceY = 0;
      this.FxS = this.FyS = 0;
      this.cl = this.cd = this.ld = 0;
      this.stepCount = 0;
      this.maxRhoSeen = 1;
      this.minRhoSeen = 1;
      this.updateTau();
    }

    updateTau() {
      const U = Math.max(this.curU, 1e-4);
      let nu = (U * this.L) / Math.max(this.Re, 1e-3);
      if (!(nu > this.nuMin)) nu = this.nuMin;
      const tau = 0.5 + 3 * nu + this.extraTau;
      this.nu = nu;
      this.tau = tau;
      this.omega = 1 / tau;
      this.reEff = (this.curU * this.L) / nu;
    }

    /** Update viscosity from U & Re without ramping U (used by UI slider). */
    setReynolds(Re) {
      this.Re = Math.max(1, Re);
      this.updateTau();
    }

    setTargetU(u) {
      this.targetU = u;
    }

    setCharacteristicLength(L) {
      this.L = L;
      this.updateTau();
    }

    /**
     * Install a new solid mask. Newly-solid cells freeze; newly-fluid cells
     * inherit the distribution of a fluid neighbour (or equilibrium).
     */
    setSolidMask(mask, resetAll) {
      const solid = this.solid, N = this.N;
      if (resetAll) {
        solid.set(mask);
        return;
      }
      const nx = this.nx, f = this.f, g = this.g;
      for (let idx = 0; idx < N; idx++) {
        const nm = mask[idx] ? 1 : 0;
        if (nm === solid[idx]) continue;
        solid[idx] = nm;
        if (nm === 0) {
          // solid -> fluid : find first fluid 4-neighbour and copy its f
          const i = idx % nx, j = (idx / nx) | 0;
          let src = -1;
          if (i > 0 && !solid[idx - 1]) src = idx - 1;
          else if (i < nx - 1 && !solid[idx + 1]) src = idx + 1;
          else if (j > 0 && !solid[idx - nx]) src = idx - nx;
          else if (j < this.ny - 1 && !solid[idx + nx]) src = idx + nx;
          const b = idx * 9;
          if (src >= 0) {
            const sb = src * 9;
            for (let k = 0; k < 9; k++) { f[b + k] = f[sb + k]; g[b + k] = f[sb + k]; }
          } else {
            feqInto(f, b, 1, this.curU, 0);
            for (let k = 0; k < 9; k++) g[b + k] = f[b + k];
          }
          this.rho[idx] = 1; this.ux[idx] = this.curU; this.uy[idx] = 0;
        }
      }
    }

    /** One full D2Q9 BGK step: collide (in place) + pull stream (into g) + BCs. */
    step() {
      const nx = this.nx, ny = this.ny, N = this.N;
      const f = this.f, g = this.g, solid = this.solid;
      const rho = this.rho, ux = this.ux, uy = this.uy;
      const om = this.omega, omc = 1 - om;
      let anomaly = false;

      // ---------------- 1. Collision (BGK, in place) ----------------
      for (let j = 0; j < ny && !anomaly; j++) {
        const row = j * nx;
        for (let i = 0; i < nx; i++) {
          const idx = row + i;
          const b = idx * 9;
          if (solid[idx]) {
            ux[idx] = 0; uy[idx] = 0;
            continue;
          }
          const f0 = f[b], f1 = f[b + 1], f2 = f[b + 2], f3 = f[b + 3], f4 = f[b + 4];
          const f5 = f[b + 5], f6 = f[b + 6], f7 = f[b + 7], f8 = f[b + 8];
          const r = f0 + f1 + f2 + f3 + f4 + f5 + f6 + f7 + f8;
          if (!(r > RHO_MIN && r < RHO_MAX)) { anomaly = true; break; }
          const inv = 1 / r;
          let u = (f1 - f3 + f5 - f6 - f7 + f8) * inv;
          let v = (f2 - f4 + f5 + f6 - f7 - f8) * inv;
          let u2 = u * u + v * v;
          if (u2 > U_CLAMP2) {
            const sc = U_CLAMP / Math.sqrt(u2);
            u *= sc; v *= sc; u2 = U_CLAMP2;
            this.velLimitHits++;
          }
          rho[idx] = r; ux[idx] = u; uy[idx] = v;
          if (r > this.maxRhoSeen) this.maxRhoSeen = r;
          if (r < this.minRhoSeen) this.minRhoSeen = r;

          const one = 1 - 1.5 * u2;
          const rw1 = r * W1, rw5 = r * W5;
          const uu = u * u, vv = v * v;
          const uv1 = u + v, uv2 = v - u, uv3 = u - v;
          const q1 = one + 3 * u + 4.5 * uu;
          const q2 = one + 3 * v + 4.5 * vv;
          const q3 = one - 3 * u + 4.5 * uu;
          const q4 = one - 3 * v + 4.5 * vv;
          const q5 = one + 3 * uv1 + 4.5 * uv1 * uv1;
          const q6 = one + 3 * uv2 + 4.5 * uv2 * uv2;
          const q7 = one - 3 * uv1 + 4.5 * uv1 * uv1;
          const q8 = one + 3 * uv3 + 4.5 * uv3 * uv3;

          f[b]     = omc * f0 + om * r * W0 * one;
          f[b + 1] = omc * f1 + om * rw1 * q1;
          f[b + 2] = omc * f2 + om * rw1 * q2;
          f[b + 3] = omc * f3 + om * rw1 * q3;
          f[b + 4] = omc * f4 + om * rw1 * q4;
          f[b + 5] = omc * f5 + om * rw5 * q5;
          f[b + 6] = omc * f6 + om * rw5 * q6;
          f[b + 7] = omc * f7 + om * rw5 * q7;
          f[b + 8] = omc * f8 + om * rw5 * q8;
        }
      }

      if (anomaly) {
        this.anomalies++;
        this.lastAnomalyStep = this.stepCount;
        this.anomalyPulse = 1;
        if (this.autoReset) {
          const keepRe = this.Re, keepL = this.L;
          this.resetFlow(this.targetU);
          this.Re = keepRe; this.L = keepL;
          this.updateTau();
        }
        return false;
      }

      // ---------------- 2. Streaming (pull) + halfway bounce-back + force ----------------
      let fx = 0, fy = 0;

      // Interior cells (1..nx-2, 1..ny-2)
      for (let j = 1; j < ny - 1; j++) {
        const row = j * nx;
        for (let i = 1; i < nx - 1; i++) {
          const idx = row + i;
          const b = idx * 9;
          if (solid[idx]) continue;
          let s;
          g[b] = f[b];

          s = idx - 1;
          if (solid[s]) { g[b + 1] = f[b + 3]; fx -= 2 * f[b + 3]; } else g[b + 1] = f[s * 9 + 1];
          s = idx + nx;
          if (solid[s]) { g[b + 2] = f[b + 4]; fy -= 2 * f[b + 4]; } else g[b + 2] = f[s * 9 + 2];
          s = idx + 1;
          if (solid[s]) { g[b + 3] = f[b + 1]; fx += 2 * f[b + 1]; } else g[b + 3] = f[s * 9 + 3];
          s = idx - nx;
          if (solid[s]) { g[b + 4] = f[b + 2]; fy += 2 * f[b + 2]; } else g[b + 4] = f[s * 9 + 4];
          s = idx - 1 + nx;
          if (solid[s]) { g[b + 5] = f[b + 7]; fx -= 2 * f[b + 7]; fy -= 2 * f[b + 7]; } else g[b + 5] = f[s * 9 + 5];
          s = idx + 1 + nx;
          if (solid[s]) { g[b + 6] = f[b + 8]; fx += 2 * f[b + 8]; fy -= 2 * f[b + 8]; } else g[b + 6] = f[s * 9 + 6];
          s = idx + 1 - nx;
          if (solid[s]) { g[b + 7] = f[b + 5]; fx += 2 * f[b + 5]; fy += 2 * f[b + 5]; } else g[b + 7] = f[s * 9 + 7];
          s = idx - 1 - nx;
          if (solid[s]) { g[b + 8] = f[b + 6]; fx -= 2 * f[b + 6]; fy += 2 * f[b + 6]; } else g[b + 8] = f[s * 9 + 8];
        }
      }

      // Top row j = 0 : free-slip wall (specular reflection), i = 1..nx-2
      {
        const row = 0;
        for (let i = 1; i < nx - 1; i++) {
          const idx = row + i, b = idx * 9;
          if (solid[idx]) continue;
          let s;
          g[b] = f[b];
          s = idx - 1;
          if (solid[s]) { g[b + 1] = f[b + 3]; fx -= 2 * f[b + 3]; } else g[b + 1] = f[s * 9 + 1];
          s = idx + nx;
          if (solid[s]) { g[b + 2] = f[b + 4]; fy -= 2 * f[b + 4]; } else g[b + 2] = f[s * 9 + 2];
          s = idx + 1;
          if (solid[s]) { g[b + 3] = f[b + 1]; fx += 2 * f[b + 1]; } else g[b + 3] = f[s * 9 + 3];
          g[b + 4] = f[b + 2];                           // free-slip
          s = idx - 1 + nx;
          if (solid[s]) { g[b + 5] = f[b + 7]; fx -= 2 * f[b + 7]; fy -= 2 * f[b + 7]; } else g[b + 5] = f[s * 9 + 5];
          s = idx + 1 + nx;
          if (solid[s]) { g[b + 6] = f[b + 8]; fx += 2 * f[b + 8]; fy -= 2 * f[b + 8]; } else g[b + 6] = f[s * 9 + 6];
          g[b + 7] = f[b + 6];                           // free-slip
          g[b + 8] = f[b + 5];                           // free-slip
        }
      }

      // Bottom row j = ny-1 : free-slip wall, i = 1..nx-2
      {
        const row = (ny - 1) * nx;
        for (let i = 1; i < nx - 1; i++) {
          const idx = row + i, b = idx * 9;
          if (solid[idx]) continue;
          let s;
          g[b] = f[b];
          s = idx - 1;
          if (solid[s]) { g[b + 1] = f[b + 3]; fx -= 2 * f[b + 3]; } else g[b + 1] = f[s * 9 + 1];
          g[b + 2] = f[b + 4];                           // free-slip
          s = idx + 1;
          if (solid[s]) { g[b + 3] = f[b + 1]; fx += 2 * f[b + 1]; } else g[b + 3] = f[s * 9 + 3];
          s = idx - nx;
          if (solid[s]) { g[b + 4] = f[b + 2]; fy += 2 * f[b + 2]; } else g[b + 4] = f[s * 9 + 4];
          g[b + 5] = f[b + 8];                           // free-slip
          g[b + 6] = f[b + 7];                           // free-slip
          s = idx + 1 - nx;
          if (solid[s]) { g[b + 7] = f[b + 5]; fx += 2 * f[b + 5]; fy += 2 * f[b + 5]; } else g[b + 7] = f[s * 9 + 7];
          s = idx - 1 - nx;
          if (solid[s]) { g[b + 8] = f[b + 6]; fx -= 2 * f[b + 6]; fy += 2 * f[b + 6]; } else g[b + 8] = f[s * 9 + 8];
        }
      }

      // Left column i = 0 : velocity inlet (equilibrium with neighbour density)
      {
        const U = this.curU;
        for (let j = 0; j < ny; j++) {
          const idx = j * nx, b = idx * 9;
          if (solid[idx]) continue;
          const nb = idx + 1;
          const rw = solid[nb] ? 1 : Math.max(0.5, Math.min(1.6, rho[nb]));
          feqInto(g, b, rw, U, 0);
        }
      }

      // Right column i = nx-1 : zero-gradient (non-reflecting) outlet
      {
        for (let j = 0; j < ny; j++) {
          const idx = j * nx + (nx - 1), b = idx * 9;
          if (solid[idx]) continue;
          const sb = (idx - 1) * 9;
          g[b] = g[sb]; g[b + 1] = g[sb + 1]; g[b + 2] = g[sb + 2];
          g[b + 3] = g[sb + 3]; g[b + 4] = g[sb + 4]; g[b + 5] = g[sb + 5];
          g[b + 6] = g[sb + 6]; g[b + 7] = g[sb + 7]; g[b + 8] = g[sb + 8];
        }
      }

      // Swap buffers
      this.f = g;
      this.g = f;
      this.stepCount++;

      // ---------------- 3. Momentum-exchange force & coefficients ----------------
      this.forceX = fx;
      this.forceY = fy;
      const a = this.coeffAlpha;
      this.FxS += a * (fx - this.FxS);
      this.FyS += a * (fy - this.FyS);
      this.updateCoeffs();
      if (this.anomalyPulse > 0) this.anomalyPulse--;
      return true;
    }

    updateCoeffs() {
      const Uref = Math.max(this.curU, 1e-3);
      const qRef = 0.5 * Uref * Uref * this.L;
      this.cl = this.FyS / qRef;
      this.cd = this.FxS / qRef;
      this.ld = this.cd > 1e-4 ? this.cl / this.cd : 0;
    }

    /** Advance one animation frame: ramp inlet speed, refresh tau, run substeps. */
    stepFrame(substeps) {
      const diff = this.targetU - this.curU;
      if (Math.abs(diff) > 1e-7) {
        const step = this.rampRate;
        this.curU += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
      }
      this.updateTau();
      let ok = true;
      const n = Math.max(1, substeps | 0);
      for (let s = 0; s < n; s++) {
        ok = this.step();
        if (!ok) break;
      }
      return ok;
    }

    /** Vorticity (curl) field with physical-y derivatives. */
    computeVorticity(out) {
      const nx = this.nx, ny = this.ny, ux = this.ux, uy = this.uy, solid = this.solid;
      for (let j = 0; j < ny; j++) {
        const row = j * nx;
        for (let i = 0; i < nx; i++) {
          const idx = row + i;
          if (solid[idx]) { out[idx] = 0; continue; }
          const im = i > 0 ? idx - 1 : idx;
          const ip = i < nx - 1 ? idx + 1 : idx;
          const up = j > 0 ? idx - nx : idx;       // row above (physical y+)
          const dn = j < ny - 1 ? idx + nx : idx;   // row below
          const dvdx = 0.5 * (uy[ip] - uy[im]);
          const dudy = 0.5 * (ux[up] - ux[dn]);
          out[idx] = dvdx - dudy;
        }
      }
    }
  }

  LBMSolver.NX = NX;
  LBMSolver.NY = NY;

  AT.Core = {
    NX, NY, CX, CY, OPP, W, U_CLAMP, RHO_MIN, RHO_MAX,
    LBMSolver, feqInto
  };
})(typeof window !== 'undefined' ? window : globalThis);