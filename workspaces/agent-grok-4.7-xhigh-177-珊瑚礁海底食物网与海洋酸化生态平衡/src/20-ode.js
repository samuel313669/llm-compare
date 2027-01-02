(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  RI.bleachingStress = function bleachingStress(sst, dhw, prevBleach) {
    const hot = Math.max(0, sst - (RI.MMM + 1.0));
    const fromDhw = RI.smooth(1.0, 8.0, dhw);
    const fromTemp = RI.smooth(0.2, 2.4, hot);
    const target = RI.sat(0.62 * fromDhw + 0.55 * fromTemp);
    const bleach = RI.lerp(prevBleach || 0, target, 0.18);
    const mortality = dhw > 8 ? RI.smooth(8, 14, dhw) * 0.85 + RI.smooth(0.7, 1, bleach) * 0.25
      : RI.smooth(0.78, 1, bleach) * 0.18;
    return { bleach, mortality, hot };
  };

  RI.shannon = function shannon(y) {
    const sum = y.reduce((a, b) => a + Math.max(b, 1e-8), 0);
    let h = 0;
    for (let i = 0; i < y.length; i++) {
      const p = Math.max(y[i], 1e-8) / sum;
      h -= p * Math.log(p);
    }
    return h;
  };

  RI.normalizeCover = function normalizeCover(y) {
    const c = Math.max(0, y[RI.C]);
    const a = Math.max(0, y[RI.A]);
    const total = Math.max(0.18, c + a + 0.22);
    return {
      coral: RI.clamp(c / total, 0, 1),
      algae: RI.clamp(a / total, 0, 1)
    };
  };

  function holling(n, h) {
    return n / (h + n);
  }

  RI.deriveRates = function deriveRates(y, env) {
    const P = Math.max(1e-6, y[0]);
    const C = Math.max(1e-6, y[1]);
    const A = Math.max(1e-6, y[2]);
    const U = Math.max(1e-6, y[3]);
    const F = Math.max(1e-6, y[4]);
    const S = Math.max(1e-6, y[5]);
    const D = Math.max(1e-6, y[6]);

    const sst = env.sst;
    const omega = env.omega;
    const bleach = env.bleachFrac || 0;
    const hyst = env.hysteresis || 0;
    const mpa = !!env.mpa;
    const ab = env.agentBoost || { graze: 1, pred: 1, recycle: 1, photo: 1 };
    const cover = RI.normalizeCover(y);
    const bleachInfo = RI.bleachingStress(sst, env.dhw || 0, bleach);
    const calc = RI.calcificationIndex(omega, bleachInfo.bleach);

    const fishF = RI.clamp(env.fishParrot || 0, 0, 1) * (mpa ? 0.22 : 1);
    const fishS = RI.clamp(env.fishShark || 0, 0, 1) * (mpa ? 0.18 : 1);
    const recruit = (mpa ? 1.34 : 1) * RI.clamp(calc, 0.02, 1.15) * (1 - 0.86 * hyst);
    const light = RI.clamp(1.04 - Math.abs(sst - 27.6) * 0.07, 0.5, 1.1) * (0.8 + 0.2 * ab.photo);
    const turbid = RI.clamp((sst - 27.2) * 0.07 + (8.08 - env.ph) * 0.22, 0, 0.4);

    const recycle = 0.38 * D * ab.recycle;
    const gP = 0.70 * light * (1 - turbid) * P * (1 - P / 1.85) + 0.08 * recycle * holling(P, 0.25);
    const zooDemand = 0.16 * C * holling(P, 0.38) * (1 - 0.8 * bleachInfo.bleach);

    const algaeK = 1.85 + 0.35 * hyst;
    const openSubstrate = RI.clamp(1.15 - 0.62 * cover.coral + 0.55 * bleachInfo.bleach + 0.4 * hyst, 0.12, 1.35);
    const gA = 0.60 * openSubstrate * A * (1 - A / algaeK) + 0.018;

    const herbF = F * (1 - 0.80 * fishF);
    const grazeU = ab.graze * 0.12 * U * holling(A, 0.46);
    const grazeF = ab.graze * 0.275 * herbF * holling(A, 0.40);
    const urchinOnCoral = ab.graze * 0.06 * U * holling(C, 0.45) * RI.clamp(1.05 - herbF, 0.12, 1.1);

    const smother = RI.clamp((cover.algae - 0.26) / 0.40, 0, 1);
    const coralGrow = recruit * 0.22 * C * (0.45 + 0.55 * holling(P, 0.4)) * (1 - C / 1.28) * (1 - 0.9 * smother);
    const coralDie =
      0.028 * C +
      bleachInfo.mortality * 0.36 * C +
      urchinOnCoral * 0.18 +
      RI.clamp(-calc, 0, 0.55) * 0.22 * C +
      0.24 * smother * C * (0.55 + hyst);

    const prey = F + 0.30 * U;
    const pred = ab.pred * 0.18 * S * holling(prey, 0.42) * (1 - 0.25 * fishS);
    const refuge = RI.clamp(0.52 + 0.48 * cover.coral * (1 - 0.4 * bleachInfo.bleach), 0.4, 1);

    const dP = gP - zooDemand - 0.08 * P - 0.02 * F * holling(P, 0.5) + 0.05 * recycle;
    const dC = coralGrow - coralDie;
    const dA = gA - grazeU - grazeF - 0.02 * A;
    const dU =
      0.72 * (grazeU + 0.45 * urchinOnCoral) * refuge -
      0.09 * S * holling(U, 0.30) * ab.pred * (1 - 0.6 * fishS) -
      0.032 * U * (1 + 0.18 * U) +
      (fishS > 0.5 ? 0.02 * U * (1 - U / 0.95) : 0);
    const dF =
      0.62 * grazeF * refuge +
      0.035 * F * holling(P, 0.45) -
      pred * (F / (prey + 1e-6)) -
      0.042 * F -
      0.24 * fishF * F +
      (mpa ? 0.04 * F * (1 - F / 1.15) : 0);
    const dS =
      0.40 * pred -
      0.042 * S -
      0.20 * fishS * S +
      (mpa ? 0.016 * S * (1 - S / 0.38) : 0);
    const carcass = 0.06 * (C * bleachInfo.mortality + 0.10 * A + 0.07 * (U + F) + Math.max(0, -dC));
    const dD = 0.14 * (0.38 + carcass + 0.07 * (C + A)) * (1 - D / 1.35) * ab.recycle - 0.085 * D;

    const scale = 0.72;
    const flows = {
      efficiency: RI.EFFICIENCY,
      pToC: Math.max(0, zooDemand * RI.EFFICIENCY),
      pToF: Math.max(0, 0.02 * F * holling(P, 0.5) * RI.EFFICIENCY),
      algaeToU: Math.max(0, grazeU * RI.EFFICIENCY),
      algaeToF: Math.max(0, grazeF * RI.EFFICIENCY),
      coralToU: Math.max(0, urchinOnCoral * RI.EFFICIENCY),
      fToS: Math.max(0, pred * (F / (prey + 1e-6)) * RI.EFFICIENCY),
      uToS: Math.max(0, pred * (0.30 * U / (prey + 1e-6)) * RI.EFFICIENCY),
      detritusToD: Math.max(0, (0.08 * (C + A + F + U) + carcass) * RI.EFFICIENCY),
      dToP: Math.max(0, 0.05 * recycle),
      habitatCF: Math.max(0, cover.coral * F * 0.08)
    };

    return {
      d: [dP, dC, dA, dU, dF, dS, dD].map((v) => v * scale),
      flows,
      calc,
      bleach: bleachInfo.bleach,
      mortality: bleachInfo.mortality,
      cover
    };
  };

  RI.rk4Step = function rk4Step(y, dt, env) {
    const f = (yy) => RI.deriveRates(yy, env).d;
    const k1 = f(y);
    const y2 = y.map((v, i) => Math.max(0, v + k1[i] * dt * 0.5));
    const k2 = f(y2);
    const y3 = y.map((v, i) => Math.max(0, v + k2[i] * dt * 0.5));
    const k3 = f(y3);
    const y4 = y.map((v, i) => Math.max(0, v + k3[i] * dt));
    const k4 = f(y4);
    return y.map((v, i) => Math.max(0.002, v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])));
  };
})();
