import { MACRO_CONST, MACRO_SHOCKS } from "./constants.js";
import { clamp, quarterLabel } from "./utils.js";

const C = MACRO_CONST;

export function calcMoneyMultiplier(rrrPct, shockCredit) {
  const rrrDec = clamp(rrrPct / 100, 0.02, 0.35);
  const excess = C.baseExcess + 0.038 * Math.max(0, shockCredit);
  return clamp((1 + C.cdRatio) / (C.cdRatio + rrrDec + excess), 1.6, 8.5);
}

export function calcTaylorRate(pi, yGap) {
  return clamp(C.rStar + pi + 0.5 * (pi - C.piStar) + 0.5 * yGap, 0.0, 12.0);
}

export function createMacroState() {
  return {
    totalQ: 0,
    playing: true,
    speed: 1,
    taylorRule: false,
    policyRate: 3.5,
    rrr: 10.0,
    taxRate: 20.0,
    fiscalG: 20.0,
    yGap: 0,
    gdpGrowth: 2.5,
    inflation: 2.0,
    piExp: 2.0,
    unemployment: 4.5,
    creditGrowth: 5.2,
    moneyMult: calcMoneyMultiplier(10.0, 0),
    deficitRatio: 2.1,
    primaryDeficit: 0.0,
    debtRatio: 69.0,
    shockDemand: 0,
    shockSupply: 0,
    shockTfp: 0,
    shockCredit: 0,
    scoreInf: 96,
    scoreEmp: 96,
    scoreOut: 95,
    scoreFis: 92,
    scoreTotal: 95,
    history: [],
    pendingEvent: null,
    statusText: "",
    statusTone: "calm",
    lastPulse: { kind: null, ttl: 0 },
    eventLog: [],
  };
}

export function stepMacroCore(macro, noiseScale = 0.08, record = true) {
  macro.totalQ += 1;

  macro.shockDemand = clamp(macro.shockDemand * 0.78, -9, 9);
  macro.shockSupply = clamp(macro.shockSupply * 0.84, -5, 10);
  macro.shockTfp = clamp(macro.shockTfp * 0.88, -5, 6);
  macro.shockCredit = clamp(macro.shockCredit * 0.81, 0, 7);
  if (Math.abs(macro.shockDemand) < 0.02) macro.shockDemand = 0;
  if (Math.abs(macro.shockSupply) < 0.02) macro.shockSupply = 0;
  if (Math.abs(macro.shockTfp) < 0.02) macro.shockTfp = 0;
  if (Math.abs(macro.shockCredit) < 0.02) macro.shockCredit = 0;

  if (macro.taylorRule) {
    const targetI = calcTaylorRate(macro.inflation, macro.yGap);
    macro.policyRate = clamp(macro.policyRate * 0.58 + targetI * 0.42, 0, 12);
  }

  const mMult = calcMoneyMultiplier(macro.rrr, macro.shockCredit);
  macro.moneyMult = mMult;
  const anchoredPiExp = 0.55 * macro.piExp + 0.45 * C.piStar;
  const realRateIS = macro.policyRate - anchoredPiExp;
  const creditTarget =
    5.2 +
    1.55 * (mMult - 4.48) -
    1.05 * (macro.policyRate - C.iStar) +
    0.35 * macro.yGap -
    4.2 * macro.shockCredit;
  macro.creditGrowth = clamp(0.42 * macro.creditGrowth + 0.58 * creditTarget, -12, 24);

  const fiscalImpulse = 0.85 * (macro.fiscalG - C.gStar) - 0.6 * (macro.taxRate - C.tauStar);

  const nD = noiseScale * Math.sin(macro.totalQ * 1.17);
  const yTarget =
    -0.82 * (realRateIS - C.rStar) -
    0.16 * (macro.rrr - C.rrrStar) +
    0.92 * fiscalImpulse +
    0.12 * (macro.creditGrowth - 5.2) +
    macro.shockDemand -
    0.24 * Math.max(0, macro.shockSupply) -
    0.5 * macro.shockCredit +
    0.3 * macro.shockTfp +
    nD;
  const prevGap = macro.yGap;
  macro.yGap = clamp(0.6 * prevGap + 0.4 * yTarget, -12, 10);
  macro.gdpGrowth = clamp(
    C.gPot + 0.72 * macro.shockTfp + (macro.yGap - prevGap) * 1.95 + 0.22 * macro.yGap,
    -10,
    11
  );

  const nP = noiseScale * 0.6 * Math.cos(macro.totalQ * 0.89);
  macro.piExp = clamp(0.66 * macro.piExp + 0.2 * macro.inflation + 0.14 * C.piStar, -3, 14);
  const piTarget =
    macro.piExp +
    0.36 * macro.yGap +
    0.82 * macro.shockSupply -
    0.18 * macro.shockTfp +
    0.045 * (macro.creditGrowth - 5.2) +
    nP;
  macro.inflation = clamp(0.3 * macro.inflation + 0.7 * piTarget, -4, 18);

  const uTarget = C.uStar - 0.52 * macro.yGap + 0.32 * Math.max(0, -macro.shockTfp);
  macro.unemployment = clamp(0.54 * macro.unemployment + 0.46 * uTarget, 2.0, 16.0);

  const autoTaxRatio = macro.taxRate * (1 + 0.008 * macro.yGap);
  macro.primaryDeficit = clamp(macro.fiscalG - autoTaxRatio, -12, 18);
  const effDebtRate = 0.45 * macro.policyRate + 0.55 * C.iStar;
  const interestPct = (macro.debtRatio * effDebtRate) / 100;
  macro.deficitRatio = clamp(macro.primaryDeficit + interestPct, -10, 22);
  const nomG = macro.gdpGrowth + macro.inflation;
  macro.debtRatio = clamp(
    macro.debtRatio * ((1 + effDebtRate / 400) / Math.max(0.85, 1 + nomG / 400)) +
      macro.primaryDeficit / 4,
    10,
    220
  );

  const sInfNow = 100 - clamp(Math.abs(macro.inflation - C.piStar) * 14.5, 0, 100);
  const sEmpNow = 100 - clamp(Math.abs(macro.unemployment - C.uStar) * 16.5, 0, 100);
  const sOutNow =
    100 - clamp(Math.abs(macro.gdpGrowth - C.gPot) * 11 + Math.abs(macro.yGap) * 5.5, 0, 100);
  const sFisNow =
    100 -
    clamp(
      Math.max(0, macro.deficitRatio - 3.0) * 9.5 +
        Math.max(0, macro.debtRatio - 75) * 0.65 +
        Math.max(0, -macro.deficitRatio - 4.0) * 5,
      0,
      100
    );
  macro.scoreInf = macro.scoreInf * 0.72 + sInfNow * 0.28;
  macro.scoreEmp = macro.scoreEmp * 0.72 + sEmpNow * 0.28;
  macro.scoreOut = macro.scoreOut * 0.72 + sOutNow * 0.28;
  macro.scoreFis = macro.scoreFis * 0.72 + sFisNow * 0.28;
  macro.scoreTotal =
    0.3 * macro.scoreInf + 0.25 * macro.scoreEmp + 0.25 * macro.scoreOut + 0.2 * macro.scoreFis;

  if (macro.lastPulse && macro.lastPulse.ttl > 0) macro.lastPulse.ttl -= 1;

  if (record) {
    macro.history.push({
      q: macro.totalQ,
      gdp: macro.gdpGrowth,
      cpi: macro.inflation,
      piExp: macro.piExp,
      unemp: macro.unemployment,
      rate: macro.policyRate,
      rrr: macro.rrr,
      deficit: macro.deficitRatio,
      debt: macro.debtRatio,
      credit: macro.creditGrowth,
      yGap: macro.yGap,
      mult: macro.moneyMult,
      shockSupply: macro.shockSupply,
      event: macro.pendingEvent,
    });
    if (macro.history.length > C.historyMax) macro.history.shift();
    macro.pendingEvent = null;
  }

  assertFiniteSnapshot(macro);
  updateMacroNarrative(macro);
  return macro;
}

function assertFiniteSnapshot(macro) {
  const keys = [
    "gdpGrowth",
    "inflation",
    "unemployment",
    "policyRate",
    "yGap",
    "debtRatio",
    "scoreTotal",
    "moneyMult",
    "creditGrowth",
    "deficitRatio",
  ];
  for (const k of keys) {
    if (!Number.isFinite(macro[k])) throw new Error(`macro.${k} not finite`);
  }
}

export function updateMacroNarrative(macro) {
  if (macro.lastPulse && macro.lastPulse.ttl > 0 && macro.statusTone === "pulse") return;
  if (macro.inflation >= 5.0 && macro.gdpGrowth < 1.2) {
    macro.statusText = "滞胀警报：通胀高企而产出低迷。";
    macro.statusTone = "crimson";
  } else if (macro.inflation >= 4.5) {
    macro.statusText = "经济偏热：通胀明显高于 2% 目标。";
    macro.statusTone = "crimson";
  } else if (macro.inflation <= 0.0 && macro.yGap < -2.0) {
    macro.statusText = "通缩陷阱风险：需宽松货币与财政配合。";
    macro.statusTone = "crimson";
  } else if (macro.unemployment >= 6.8) {
    macro.statusText = "劳动力市场承压：失业率显著高于自然率。";
    macro.statusTone = "crimson";
  } else {
    macro.statusText = "经济围绕潜在增速平稳运行，通胀锚定于 2% 目标附近。";
    macro.statusTone = "calm";
  }
}

export function pushLog(macro, text) {
  macro.eventLog.unshift({ t: quarterLabel(macro.totalQ).replace(" ", ""), text });
  if (macro.eventLog.length > 20) macro.eventLog.length = 20;
}

export function initMacroBaseline(macro) {
  Object.assign(macro, createMacroState());
  macro.totalQ = 0;
  macro.history = [];
  for (let i = 1; i <= 80; i++) {
    if (i === 14) {
      macro.shockDemand -= 2.2;
      macro.pendingEvent = "历史周期调整";
    }
    if (i === 30) {
      macro.shockTfp += 1.6;
      macro.shockDemand += 1.1;
      macro.pendingEvent = "效率提升波";
    }
    if (i === 48) {
      macro.shockSupply += 2.2;
      macro.shockDemand -= 0.7;
      macro.pendingEvent = "能源价格波动";
    }
    if (i === 62) macro.shockDemand += 1.1;
    stepMacroCore(macro, 0.11, true);
  }
  macro.shockDemand = 0;
  macro.shockSupply = 0;
  macro.shockTfp = 0;
  macro.shockCredit = 0;
  macro.policyRate = 3.5;
  macro.statusText = "已完成 20 年平稳基态预演，实时运行中；可拖动政策杠杆或触发外生冲击。";
  macro.statusTone = "calm";
  pushLog(macro, "基态就绪：通胀 2.0%、失业率 4.5%、平稳运行中");
  return macro;
}

export function applyScenario(macro, name) {
  macro.taylorRule = false;
  const labels = {
    softlanding: "软着陆控通胀",
    stagflation: "七十年代滞胀",
    deflation: "通缩流动性陷阱",
  };
  macro.lastPulse = { kind: name, ttl: 8, label: labels[name] || name };
  macro.statusTone = "pulse";
  macro.statusText = `挑战剧本已加载：${macro.lastPulse.label}。观察冲击沿五部门传导，并用利率、准备金、税率与财政支出做逆周期调节。`;
  if (name === "softlanding") {
    macro.policyRate = 2.0;
    macro.rrr = 9.0;
    macro.taxRate = 19.0;
    macro.fiscalG = 22.0;
    macro.inflation = 5.9;
    macro.piExp = 4.9;
    macro.yGap = 2.6;
    macro.gdpGrowth = 3.9;
    macro.unemployment = 3.5;
    macro.shockDemand = 2.1;
    macro.shockSupply = 1.6;
    macro.debtRatio = 74;
    macro.creditGrowth = 11.4;
    macro.pendingEvent = "剧本: 软着陆控通胀";
  } else if (name === "stagflation") {
    macro.policyRate = 4.5;
    macro.inflation = 8.4;
    macro.piExp = 6.9;
    macro.yGap = -2.2;
    macro.gdpGrowth = -0.8;
    macro.unemployment = 7.4;
    macro.shockDemand = -1.0;
    macro.shockSupply = 5.1;
    macro.shockTfp = -0.8;
    macro.shockCredit = 0.8;
    macro.pendingEvent = "剧本: 七十年代滞胀";
  } else if (name === "deflation") {
    macro.policyRate = 0.0;
    macro.rrr = 12.5;
    macro.taxRate = 21.5;
    macro.fiscalG = 19.5;
    macro.inflation = -0.9;
    macro.piExp = -0.4;
    macro.yGap = -5.4;
    macro.gdpGrowth = -2.6;
    macro.unemployment = 8.7;
    macro.shockDemand = -4.2;
    macro.shockCredit = 2.5;
    macro.debtRatio = 82;
    macro.creditGrowth = -5.5;
    macro.pendingEvent = "剧本: 通缩流动性陷阱";
  }
  stepMacroCore(macro, 0.05, true);
  pushLog(macro, `加载挑战剧本：${name}`);
  return macro;
}

export function triggerMacroShock(macro, kind) {
  const def = MACRO_SHOCKS[kind];
  if (!def) return macro;
  def.apply(macro);
  macro.pendingEvent = def.label;
  macro.lastPulse = { kind, ttl: 9, label: def.label };
  macro.statusTone = "pulse";
  macro.statusText = `外生冲击「${def.label}」正在沿家庭、企业、银行、央行与财政链条扩散。`;
  stepMacroCore(macro, 0.06, true);
  pushLog(macro, `外生冲击：${def.label}`);
  return macro;
}

export function phillipsSeries(history) {
  return history.map((h) => ({ u: h.unemp, pi: h.cpi, q: h.q }));
}

export function stabilityScores(macro) {
  return {
    inflation: macro.scoreInf,
    employment: macro.scoreEmp,
    output: macro.scoreOut,
    fiscal: macro.scoreFis,
    total: macro.scoreTotal,
  };
}

export function runMacroSteps(macro, n, noiseScale = 0.08) {
  for (let i = 0; i < n; i++) stepMacroCore(macro, noiseScale, true);
  return macro;
}

export function flowMagnitudes(macro) {
  const cons = clamp(18 + 1.4 * macro.yGap + 0.35 * (macro.gdpGrowth - C.gPot), 6, 36);
  const invest = clamp(10 + 0.55 * macro.creditGrowth - 0.7 * (macro.policyRate - C.iStar), 3, 28);
  const credit = clamp(12 + 0.9 * macro.creditGrowth + 1.1 * (macro.moneyMult - 4.48), 4, 32);
  const tax = clamp(macro.taxRate * 0.72 + 0.2 * Math.max(0, macro.yGap), 6, 30);
  const gov = clamp(macro.fiscalG * 0.78, 6, 30);
  const wage = clamp(16 + 1.1 * macro.yGap, 6, 32);
  const deposit = clamp(14 + 0.4 * macro.creditGrowth, 6, 28);
  const reserve = clamp(8 + 0.55 * macro.rrr - 0.25 * (macro.policyRate - C.iStar), 4, 22);
  const ratePulse = clamp(0.35 + 0.08 * macro.policyRate, 0.2, 1.4);
  return { cons, invest, credit, tax, gov, wage, deposit, reserve, ratePulse };
}
