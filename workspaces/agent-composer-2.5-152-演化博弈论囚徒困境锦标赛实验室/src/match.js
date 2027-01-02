import { createRng } from "./prng.js";
import { calcSinglePayoff } from "./payoff.js";
import { STRATEGY_MAP } from "./strategies.js";

export function applyNoise(intent, noiseProb, rng) {
  const flipped = noiseProb > 0 && rng() < noiseProb;
  const actual = flipped ? (intent === "C" ? "D" : "C") : intent;
  return { intent, actual, flipped };
}

export function runSingleMatch(
  stratAId,
  stratBId,
  rounds,
  noisePct,
  payoff,
  seed = 42,
  randomProb = 0.5
) {
  const sA = STRATEGY_MAP[stratAId];
  const sB = STRATEGY_MAP[stratBId];
  if (!sA || !sB) throw new Error(`Unknown strategy: ${stratAId} or ${stratBId}`);

  const rng = createRng(seed);
  const noiseProb = noisePct / 100;
  const histA = [];
  const histB = [];
  const trace = [];
  let cumA = 0;
  let cumB = 0;
  let coopA = 0;
  let coopB = 0;
  let flips = 0;
  const params = { randomCoopProb: randomProb };

  for (let r = 0; r < rounds; r++) {
    const rawA = sA.decide(histA, histB, payoff, r, rng, params);
    const rawB = sB.decide(histB, histA, payoff, r, rng, params);
    const resA = applyNoise(rawA, noiseProb, rng);
    const resB = applyNoise(rawB, noiseProb, rng);
    const payA = calcSinglePayoff(resA.actual, resB.actual, payoff);
    const payB = calcSinglePayoff(resB.actual, resA.actual, payoff);
    cumA += payA;
    cumB += payB;
    if (resA.actual === "C") coopA++;
    if (resB.actual === "C") coopB++;
    if (resA.flipped) flips++;
    if (resB.flipped) flips++;
    histA.push(resA.actual);
    histB.push(resB.actual);
    trace.push({
      round: r + 1,
      aIntent: resA.intent,
      aActual: resA.actual,
      aFlipped: resA.flipped,
      bIntent: resB.intent,
      bActual: resB.actual,
      bFlipped: resB.flipped,
      payA,
      payB,
      cumA,
      cumB,
    });
  }

  return {
    totalA: cumA,
    totalB: cumB,
    avgA: rounds > 0 ? cumA / rounds : 0,
    avgB: rounds > 0 ? cumB / rounds : 0,
    coopRateA: rounds > 0 ? coopA / rounds : 0,
    coopRateB: rounds > 0 ? coopB / rounds : 0,
    flips,
    trace,
  };
}

/** Mirror match result when row/col players are swapped. */
export function mirrorMatchResult(res) {
  return {
    totalA: res.totalB,
    totalB: res.totalA,
    avgA: res.avgB,
    avgB: res.avgA,
    coopRateA: res.coopRateB,
    coopRateB: res.coopRateA,
    flips: res.flips,
    trace: res.trace.map((t) => ({
      round: t.round,
      aIntent: t.bIntent,
      aActual: t.bActual,
      aFlipped: t.bFlipped,
      bIntent: t.aIntent,
      bActual: t.aActual,
      bFlipped: t.aFlipped,
      payA: t.payB,
      payB: t.payA,
      cumA: t.cumB,
      cumB: t.cumA,
    })),
  };
}