(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  RI.chemistryFromCo2 = function chemistryFromCo2(co2PpmAbovePreindustrial) {
    const d = co2PpmAbovePreindustrial || 0;
    const ph = RI.BASE_PH - 0.42 * Math.log10(1 + d / 90);
    const omega = RI.BASE_OMEGA * Math.exp(-0.62 * (RI.BASE_PH - ph));
    const dox = RI.BASE_DO - 0.35 * (d / 400) + 0.1 * (ph - RI.BASE_PH);
    return {
      ph: RI.clamp(ph, 7.45, 8.2),
      omega: RI.clamp(omega, 0.35, 4.2),
      dissolvedOxygen: RI.clamp(dox, 4.5, 8.5)
    };
  };

  RI.bleachingStress = function bleachingStress(sst, bleachingFrac, dhw) {
    const excess = Math.max(0, sst - (RI.BASE_SST + 1.0));
    const symLoss = RI.clamp(excess * 0.35 + dhw * 0.008 + bleachingFrac * 0.02, 0, 1);
    const colorV = 1 - symLoss;
    return { symLoss, colorV, mortalityBoost: symLoss > 0.65 ? (symLoss - 0.65) * 2.2 : 0 };
  };

  RI.defaultBiomass = () => [1.2, 1.0, 0.25, 0.55, 0.7, 0.18, 0.5];

  RI.deriveRates = function deriveRates(y, env) {
    const [P, C, A, U, F, S, D] = y;
    const { sst, ph, omega, dissolvedOxygen: DOx = RI.BASE_DO, fishParrot, fishShark, mpa, hysteresis, agentBoost } = env;
    void DOx;
    const ab = agentBoost || { graze: 1, pred: 1 };
    const bleach = RI.bleachingStress(sst, env.bleachFrac || 0, env.dhw || 0);
    const tempFactor = RI.clamp(1 - Math.abs(sst - (RI.BASE_SST + 0.4)) * 0.12, 0.35, 1.1);
    const light = tempFactor * (1 - bleach.symLoss * 0.4);
    const calc = RI.clamp((omega - 0.9) / 2.2, -0.35, 1.2) * (1 - bleach.mortalityBoost);

    const fishParrotEff = RI.clamp(1 - fishParrot * (mpa ? 0.35 : 1), 0.08, 1);
    const fishSharkEff = RI.clamp(1 - fishShark * (mpa ? 0.4 : 1), 0.05, 1);
    const mpaRecruit = mpa ? 1.35 : 1;

    const gP = 0.42 * light * P * (1 - P / 2.4);
    const nutRecycle = 0.38 * D * RI.EFFICIENCY;

    const algaeGr = 0.28 * (1 + hysteresis * 0.8 + bleach.symLoss * 0.6) * A * (1 - C / 1.4) * (1 - A / 2.2);
    const grazeUF = ab.graze * (0.22 * U * A + 0.18 * F * A * fishParrotEff);
    const grazeCoralUrchin = ab.graze * 0.12 * U * C * RI.clamp(1 - F * 0.3, 0.2, 1);

    const coralGrow = mpaRecruit * calc * 0.35 * P * C * (1 - C / 1.8) * (1 - A / 1.6);
    const coralMort = bleach.mortalityBoost * 0.45 * C + grazeCoralUrchin * 0.3 + RI.clamp(1 - calc, 0, 1) * 0.08 * C;

    const dP = gP + nutRecycle - 0.55 * P * C - 0.2 * P - 0.05 * P * F;
    const dC = coralGrow - coralMort - 0.06 * C;
    const dA = algaeGr - grazeUF - 0.05 * A;

    const dU = 0.2 * grazeUF + 0.1 * grazeCoralUrchin - 0.35 * U * (0.4 + S * fishSharkEff) - 0.04 * U;
    const dF = 0.35 * grazeUF * fishParrotEff + 0.15 * P * F * fishParrotEff
      - 0.4 * F * (0.25 + S * fishSharkEff * ab.pred) - 0.08 * F * fishParrot * (mpa ? 0.2 : 1);
    const dS = 0.22 * F * S * fishSharkEff * ab.pred - 0.12 * S - 0.15 * S * fishShark * (mpa ? 0.15 : 1);
    const dD = 0.15 * (C + A + U + F) * (1 - D / 1.4) + 0.08 * (bleach.mortalityBoost * C) - 0.12 * D;

    return {
      d: [dP, dC, dA, dU, dF, dS, dD],
      flows: {
        pToC: 0.55 * P * C * RI.EFFICIENCY,
        algaeToUF: grazeUF * RI.EFFICIENCY,
        fToS: 0.22 * F * S * fishSharkEff * RI.EFFICIENCY * ab.pred,
        detritusToD: 0.12 * (C + A + F) * RI.EFFICIENCY,
        dToP: nutRecycle
      },
      calc,
      bleach
    };
  };

  RI.rk4Step = function rk4Step(y, dt, env) {
    const f = (yy) => RI.deriveRates(yy, env).d;
    const k1 = f(y);
    const y2 = y.map((v, i) => v + k1[i] * dt * 0.5);
    const k2 = f(y2);
    const y3 = y.map((v, i) => v + k2[i] * dt * 0.5);
    const k3 = f(y3);
    const y4 = y.map((v, i) => v + k3[i] * dt);
    const k4 = f(y4);
    return y.map((v, i) => Math.max(0, v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])));
  };

  RI.shannon = function shannon(y) {
    const sum = y.reduce((a, b) => a + Math.max(b, 1e-6), 0);
    let h = 0;
    for (let i = 0; i < y.length; i++) {
      const p = Math.max(y[i], 1e-8) / sum;
      h -= p * Math.log(p);
    }
    return h;
  };

  RI.normalizeCover = function normalizeCover(y) {
    const c = y[RI.C];
    const a = y[RI.A];
    const total = Math.max(0.15, c + a + 0.35);
    return { coral: RI.clamp(c / total, 0, 1), algae: RI.clamp(a / total, 0, 1) };
  };
})();