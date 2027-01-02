(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  function weissK0(T, S) {
    const t = T / 100;
    return Math.exp(
      -60.2409 + 93.4517 / t + 23.3585 * Math.log(t) +
      S * (0.023517 - 0.023656 * t + 0.0047036 * t * t)
    );
  }

  function luekerK1K2(T, S) {
    const lnT = Math.log(T);
    const pK1 = 3633.86 / T - 61.2172 + 9.6777 * lnT - 0.011555 * S + 0.0001152 * S * S;
    const pK2 = 471.78 / T + 25.9290 - 3.16967 * lnT - 0.01781 * S + 0.0001122 * S * S;
    return { K1: Math.pow(10, -pK1), K2: Math.pow(10, -pK2) };
  }

  function milleroKw(T, S) {
    const lnKw =
      148.9802 - 13847.26 / T - 23.6521 * Math.log(T) +
      (-5.977 + 118.67 / T + 1.0495 * Math.log(T)) * Math.sqrt(S) - 0.01615 * S;
    return Math.exp(lnKw);
  }

  function dicksonKb(T, S) {
    const lnKb =
      (-8966.90 - 2890.53 * Math.sqrt(S) - 77.942 * S + 1.728 * S * Math.sqrt(S) - 0.0996 * S * S) / T +
      148.0248 + 137.1942 * Math.sqrt(S) + 1.62142 * S -
      (24.4344 + 25.085 * Math.sqrt(S) + 0.2474 * S) * Math.log(T) +
      0.053105 * Math.sqrt(S) * T;
    return Math.exp(lnKb);
  }

  function kspAragonite(T, S) {
    const logK =
      -171.945 - 0.077993 * T + 2903.293 / T + 71.595 * Math.log10(T) +
      (-0.068393 + 0.0017276 * T + 88.135 / T) * Math.sqrt(S) -
      0.10018 * S + 0.0059415 * S * Math.sqrt(S);
    return Math.pow(10, logK);
  }

  RI.chemistry = function chemistry(pco2ppm, sstC, salinity) {
    const T = (sstC == null ? RI.BASE_SST : sstC) + 273.15;
    const S = salinity == null ? 35 : salinity;
    const pCO2 = Math.max(180, pco2ppm) * 1e-6;
    const K0 = weissK0(T, S);
    const { K1, K2 } = luekerK1K2(T, S);
    const Kw = milleroKw(T, S);
    const Kb = dicksonKb(T, S);
    const TB = 0.0004157 * (S / 35);
    const TA = 2300e-6;
    const CO2 = K0 * pCO2;

    let H = 7.8e-9;
    for (let i = 0; i < 18; i++) {
      const H2 = H * H;
      const HCO3 = (K1 * CO2) / H;
      const CO3 = (K1 * K2 * CO2) / H2;
      const OH = Kw / H;
      const BOH4 = (TB * Kb) / (Kb + H);
      const f = HCO3 + 2 * CO3 + OH - H + BOH4 - TA;
      const dHCO3 = -(K1 * CO2) / H2;
      const dCO3 = -2 * (K1 * K2 * CO2) / (H2 * H);
      const dOH = -Kw / H2;
      const dBOH4 = -(TB * Kb) / ((Kb + H) * (Kb + H));
      const df = dHCO3 + 2 * dCO3 + dOH - 1 + dBOH4;
      const next = H - f / df;
      if (!isFinite(next) || next <= 0) break;
      if (Math.abs(next - H) < 1e-16) { H = next; break; }
      H = next;
    }

    const pH = -Math.log10(H);
    const CO3 = (K1 * K2 * CO2) / (H * H);
    const HCO3 = (K1 * CO2) / H;
    const Ca = 0.0102821 * (S / 35);
    const Ksp = kspAragonite(T, S);
    const omega = (Ca * CO3) / Ksp;
    const o2sat = 9.2 - 0.14 * ((sstC == null ? RI.BASE_SST : sstC) - 24);
    return {
      ph: RI.clamp(pH, 7.35, 8.35),
      omega: RI.clamp(omega, 0.2, 5.2),
      dissolvedOxygen: RI.clamp(o2sat, 4.2, 8.8),
      hco3: HCO3 * 1e6,
      co3: CO3 * 1e6,
      pco2: pco2ppm,
      dic: (CO2 + HCO3 + CO3) * 1e6
    };
  };

  RI.calcificationIndex = function calcificationIndex(omega, bleachFrac) {
    const raw = (omega - 1.05) / 2.35;
    return RI.clamp(raw, -0.45, 1.2) * (1 - 0.72 * RI.sat(bleachFrac || 0));
  };
})();
