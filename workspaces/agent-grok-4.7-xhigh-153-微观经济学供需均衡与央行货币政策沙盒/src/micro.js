import { clamp, integrateLinearPos, integrateWelfareSlice, integrateOverprodLoss } from "./utils.js";

const DEFAULT_MICRO = {
  a: 100,
  b: 1.0,
  c: 0,
  d: 1.0,
  pcMode: "none",
  pcPrice: 50,
  tax: 0,
  qMax: 100,
  pMax: 100,
};

export function createMicroState(overrides = {}) {
  return { ...DEFAULT_MICRO, ...overrides };
}

/** Solve linear supply/demand market with tax, ceiling/floor, and welfare metrics. */
export function solveMicro(input = {}) {
  const micro = { ...DEFAULT_MICRO, ...input };
  const a = clamp(micro.a, 20, 200);
  const b = clamp(micro.b, 0.18, 4.0);
  const c = clamp(micro.c, -85, 80);
  const d = clamp(micro.d, 0.18, 4.0);
  const t = clamp(micro.tax, -35, 45);
  const Pd = (q) => (a - q) / b;
  const Ps = (q) => (q - c) / d;
  const Qd = (p) => a - b * p;
  const Qs = (p) => c + d * p;

  const pChokeD = a / b;
  const pChokeS = Math.max(0, -c / d);
  let pStar;
  let qStar;
  let marketClosed = false;

  if (pChokeD <= pChokeS + 1e-6) {
    marketClosed = true;
    pStar = 0.5 * (pChokeD + pChokeS);
    qStar = 0;
  } else {
    pStar = (a - c) / (b + d);
    if (pStar <= 0) {
      pStar = 0;
      qStar = Math.max(0, a);
    } else {
      qStar = Math.max(0, a - b * pStar);
    }
  }

  const cs0 = qStar > 0 ? integrateLinearPos(0, qStar, -1 / b, a / b - pStar) : 0;
  const ps0 = qStar > 0 ? Math.max(0, integrateWelfareSlice(0, qStar, a, b, c, d) - cs0) : 0;
  const w0 = Math.max(0, cs0 + ps0);

  let pb = pStar;
  let ps = pStar;
  let qt = qStar;
  if (!marketClosed && Math.abs(t) > 1e-6) {
    pb = (a - c + d * t) / (b + d);
    ps = pb - t;
    qt = a - b * pb;
    if (t > 0 && qt <= 0) {
      qt = 0;
      pb = pChokeD;
      ps = pChokeS;
    } else if (t < 0) {
      if (pb < 0) {
        pb = 0;
        qt = Math.max(0, a);
        ps = Math.max(0, Ps(qt));
      }
      if (ps < 0) ps = 0;
    }
  }

  let binding = false;
  let shortage = 0;
  let surplus = 0;
  const pc = clamp(micro.pcPrice, 0, micro.pMax);

  if (micro.pcMode === "ceiling" && !marketClosed) {
    if (pc < pb - 1e-6) {
      binding = true;
      pb = pc;
      ps = Math.max(0, pb - Math.max(0, t));
      if (t < 0) ps = Math.max(0, pb - t);
      const qdAtC = Math.max(0, Qd(pb));
      const qsAtC = Math.max(0, Qs(ps));
      qt = Math.min(qdAtC, qsAtC);
      shortage = Math.max(0, qdAtC - qsAtC);
    }
  } else if (micro.pcMode === "floor" && !marketClosed) {
    if (pc > ps + 1e-6) {
      binding = true;
      ps = pc;
      pb = Math.max(0, ps + t);
      const qdAtF = Math.max(0, Qd(pb));
      const qsAtF = Math.max(0, Qs(ps));
      qt = Math.min(qdAtF, qsAtF);
      surplus = Math.max(0, qsAtF - qdAtF);
    }
  }

  qt = Math.max(0, qt);
  pb = Math.max(0, pb);
  ps = Math.max(0, ps);

  const cs = qt > 0 ? integrateLinearPos(0, qt, -1 / b, a / b - pb) : 0;
  let psVal = 0;
  if (qt > 0) {
    const mcArea = integrateLinearPos(0, qt, 1 / d, -c / d);
    psVal = Math.max(0, ps * qt - mcArea);
  }
  const govRev = (pb - ps) * qt;

  let dwl = 0;
  if (qt < qStar - 1e-6) {
    dwl = integrateWelfareSlice(qt, qStar, a, b, c, d);
  } else if (qt > qStar + 1e-6) {
    dwl = integrateOverprodLoss(qStar, qt, a, b, c, d);
  }
  dwl = Math.max(0, dwl);

  const totalWelfare = Math.max(0, cs + psVal + govRev);
  const efficiency = w0 > 1e-4 ? clamp((totalWelfare / w0) * 100, 0, 100) : 100;

  const ed = qStar > 0.2 ? (b * pStar) / qStar : null;
  const es = qStar > 0.2 ? (d * pStar) / qStar : null;

  let buyerShare = 50;
  let sellerShare = 50;
  if (!marketClosed) {
    buyerShare = clamp((d / (b + d)) * 100, 0, 100);
    sellerShare = 100 - buyerShare;
  }

  return {
    a,
    b,
    c,
    d,
    t,
    Pd,
    Ps,
    Qd,
    Qs,
    pChokeD,
    pChokeS,
    pStar,
    qStar,
    marketClosed,
    pb,
    ps,
    qt,
    binding,
    shortage,
    surplus,
    pc,
    cs: Math.max(0, cs),
    psVal,
    govRev,
    dwl,
    w0,
    cs0,
    ps0,
    totalWelfare,
    efficiency,
    ed,
    es,
    buyerShare,
    sellerShare,
  };
}

export function elasticityTag(e) {
  if (e === null || !Number.isFinite(e)) return "—";
  if (e < 0.88) return "缺乏";
  if (e > 1.12) return "富有";
  return "单位";
}

export function applyMicroPreset(state, preset) {
  if (!preset) return state;
  state.a = preset.a;
  state.b = preset.b;
  state.c = preset.c;
  state.d = preset.d;
  state.pcMode = preset.pcMode;
  state.pcPrice = preset.pcPrice;
  state.tax = preset.tax;
  return state;
}
