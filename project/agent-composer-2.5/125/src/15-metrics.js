/* ==========================================================================
 * AeroTunnel LBM — 15-metrics.js
 * Flow-state diagnostics derived from the real velocity field:
 *   · chord-aligned separation probe (recirculation fraction above the wing)
 *   · slow lift average, buffeting amplitude, running lift peak
 *   · STALL detector with hysteresis (separation + buffeting + lift droop)
 * Pure dependency-free JavaScript. Works in browser and Node.
 * ========================================================================== */
(function (root) {
  'use strict';
  const AT = (root.AeroTunnel = root.AeroTunnel || {});

  class StallMonitor {
    constructor() {
      this.rev = 0;        // instantaneous reverse-flow fraction in the wing probe box
      this.revSlow = 0;    // ~0.8 s EMA of rev
      this.slow = 0;       // ~1.1 s EMA of CL
      this.peak = 0;       // slowly-decaying running peak of CL
      this.osc = 0;        // smoothed buffeting amplitude |CL - slow|
      this.oscMean = 0;    // slow EMA of osc (~2 s)
      this.stable = 0;     // steps elapsed since the last AoA / Re / flow change
      this.active = false; // STALL latch
      this.onsetAoa = null;
      this.hasProbe = false;
      // thresholds (calibrated on the Re 900 NACA 2412 baseline)
      this.revOn = 0.135;
      this.revOff = 0.105;
      this.oscOn = 0.085;
      this.aoaOn = 11;
      this.aoaOff = 6;
      this.armSteps = 480;
    }

    reset(cl) {
      this.slow = cl || 0;
      this.peak = Math.max(0, cl || 0);
      this.osc = 0;
      this.oscMean = 0;
      this.rev = 0;
      this.revSlow = 0;
      this.stable = 0;
      this.active = false;
    }

    /** AoA was increased (or otherwise changed): re-arm the settling timer. */
    onAoAChange(cl, decreased) {
      this.stable = 0;
      if (decreased) this.peak = Math.max(0, cl);
    }

    /**
     * Fraction of fluid nodes with streamwise (chord-wise) velocity below
     * 0.05 U∞ inside a chord-aligned box over the suction side + near wake.
     * probe = { pivotX, pivotY, chord }
     */
    computeSeparation(solver, probe, aoaDeg) {
      const c = probe.chord;
      const th = (aoaDeg * Math.PI) / 180;
      const cdx = Math.cos(th), cdy = -Math.sin(th); // chord unit vector, grid coords (y down)
      const ndx = Math.sin(th), ndy = Math.cos(th);  // normal (up-ish for AoA > 0)
      const px = probe.pivotX, py = probe.pivotY;
      const nx = solver.nx, ny = solver.ny;
      const solid = solver.solid, ux = solver.ux, uy = solver.uy;
      const U = Math.max(solver.curU, 1e-4);
      const i0 = Math.max(2, Math.floor(px - 0.35 * c));
      const i1 = Math.min(nx - 3, Math.ceil(px + 1.55 * c));
      const j0 = Math.max(2, Math.floor(py - 0.95 * c));
      const j1 = Math.min(ny - 3, Math.ceil(py + 0.75 * c));
      const sMin = 0.05 * c, sMax = 1.25 * c, nMin = -0.25 * c, nMax = 0.40 * c;
      let total = 0, rev = 0;
      for (let j = j0; j <= j1; j++) {
        const row = j * nx;
        const dy0 = j - py;
        for (let i = i0; i <= i1; i++) {
          const k = row + i;
          if (solid[k]) continue;
          const dx0 = i - px;
          const s = dx0 * cdx + dy0 * cdy;
          if (s < sMin || s > sMax) continue;
          const nn = dx0 * ndx + dy0 * ndy;
          if (nn < nMin || nn > nMax) continue;
          total++;
          const uc = (ux[k] * cdx + uy[k] * cdy) / U;
          if (uc < 0.05) rev++;
        }
      }
      return total > 0 ? rev / total : 0;
    }

    /**
     * Advance monitoring by nSteps solver steps. `probe` may be null for
     * non-stallable models / hand-drawn obstacles (monitor then idles).
     */
    update(solver, nSteps, probe, aoaDeg, stallable) {
      this.hasProbe = !!(stallable && probe);
      if (!this.hasProbe) {
        this.active = false;
        this.rev = 0;
        this.revSlow = 0;
        this.osc = 0;
        this.oscMean = 0;
        return;
      }
      this.stable += nSteps;
      this.rev = this.computeSeparation(solver, probe, aoaDeg);
      this.revSlow += (this.rev - this.revSlow) * (1 - Math.exp(-nSteps / 200));
      const cl = solver.cl;
      // slow EMA (~260 lattice steps ≈ 1.1 s at 240 steps/s)
      this.slow += (cl - this.slow) * (1 - Math.exp(-nSteps / 260));
      if (this.slow > this.peak) this.peak = this.slow;
      else this.peak = Math.max(this.slow, this.peak * Math.exp(-nSteps / 2400));
      const dev = Math.abs(cl - this.slow);
      this.osc += (dev - this.osc) * (1 - Math.exp(-nSteps / 160));
      this.oscMean += (this.osc - this.oscMean) * (1 - Math.exp(-nSteps / 500));

      if (!this.active) {
        const liftDroop = this.slow < 0.86 * this.peak;
        const armed = this.stable >= this.armSteps;
        if (armed && aoaDeg >= this.aoaOn && this.revSlow >= this.revOn &&
            (this.oscMean >= this.oscOn || liftDroop)) {
          this.active = true;
          if (this.onsetAoa === null || aoaDeg < this.onsetAoa) this.onsetAoa = aoaDeg;
        }
      } else {
        if (aoaDeg <= this.aoaOff || this.revSlow <= this.revOff) this.active = false;
      }
    }

    /** Coarse qualitative regime used by the readout panel. */
    regime() {
      if (!this.hasProbe) return 'none';
      if (this.active) return 'stall';
      if (this.revSlow >= 0.095) return 'separated';
      return 'attached';
    }
  }

  AT.Metrics = { StallMonitor };
})(typeof window !== 'undefined' ? window : globalThis);