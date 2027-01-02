import { createRng } from "./prng.js";
import { calcSinglePayoff } from "./payoff.js";
import { getStrategy } from "./strategies.js";

export function applyNoise(intent, noiseProb, rng) {
  const p = Math.max(0, Math.min(0.5, Number(noiseProb) || 0));
  const flipped = p > 0 && rng() < p;
  return {
    intent,
    actual: flipped ? (intent === "C" ? "D" : "C") : intent,
    flipped,
  };
}

function emptySide() {
  return { history: [], score: 0, coop: 0 };
}

export function createMatch(options) {
  const {
    stratA,
    stratB,
    rounds = 20,
    noisePct = 0,
    payoff,
    seed = 42,
    randomCoopProb = 0.5,
  } = options;

  getStrategy(stratA);
  getStrategy(stratB);

  return {
    stratA,
    stratB,
    rounds: Math.max(1, Math.floor(rounds)),
    noisePct: Math.max(0, Math.min(50, Number(noisePct) || 0)),
    payoff: { ...payoff },
    randomCoopProb,
    rng: createRng(seed),
    seed,
    roundIndex: 0,
    a: emptySide(),
    b: emptySide(),
    trace: [],
    flips: 0,
    done: false,
  };
}

export function stepMatch(match, humanAction) {
  if (match.done) return null;

  const sA = getStrategy(match.stratA);
  const sB = getStrategy(match.stratB);
  const paramsA = {
    randomCoopProb: match.randomCoopProb,
    humanAction: match.stratA === "human" ? humanAction : undefined,
  };
  const paramsB = {
    randomCoopProb: match.randomCoopProb,
    humanAction: match.stratB === "human" ? humanAction : undefined,
  };

  if (match.stratA === "human" && humanAction !== "C" && humanAction !== "D") {
    throw new Error("Human player must choose C or D");
  }

  const intentA = sA.decide(
    match.a.history,
    match.b.history,
    match.payoff,
    match.roundIndex,
    match.rng,
    paramsA
  );
  const intentB = sB.decide(
    match.b.history,
    match.a.history,
    match.payoff,
    match.roundIndex,
    match.rng,
    paramsB
  );

  const noiseProb = match.noisePct / 100;
  const actA = applyNoise(intentA, noiseProb, match.rng);
  const actB = applyNoise(intentB, noiseProb, match.rng);
  const payA = calcSinglePayoff(actA.actual, actB.actual, match.payoff);
  const payB = calcSinglePayoff(actB.actual, actA.actual, match.payoff);

  match.a.history.push(actA.actual);
  match.b.history.push(actB.actual);
  match.a.score += payA;
  match.b.score += payB;
  if (actA.actual === "C") match.a.coop += 1;
  if (actB.actual === "C") match.b.coop += 1;
  if (actA.flipped) match.flips += 1;
  if (actB.flipped) match.flips += 1;

  const record = {
    round: match.roundIndex + 1,
    aIntent: actA.intent,
    aActual: actA.actual,
    aFlipped: actA.flipped,
    bIntent: actB.intent,
    bActual: actB.actual,
    bFlipped: actB.flipped,
    payA,
    payB,
    cumA: match.a.score,
    cumB: match.b.score,
  };
  match.trace.push(record);
  match.roundIndex += 1;
  if (match.roundIndex >= match.rounds) match.done = true;
  return record;
}

export function summarizeMatch(match) {
  const n = match.trace.length;
  return {
    stratA: match.stratA,
    stratB: match.stratB,
    rounds: n,
    totalA: match.a.score,
    totalB: match.b.score,
    avgA: n ? match.a.score / n : 0,
    avgB: n ? match.b.score / n : 0,
    coopRateA: n ? match.a.coop / n : 0,
    coopRateB: n ? match.b.coop / n : 0,
    flips: match.flips,
    trace: match.trace.slice(),
  };
}

export function runSingleMatch(
  stratA,
  stratB,
  rounds,
  noisePct,
  payoff,
  seed = 42,
  randomCoopProb = 0.5
) {
  const match = createMatch({
    stratA,
    stratB,
    rounds,
    noisePct,
    payoff,
    seed,
    randomCoopProb,
  });
  while (!match.done) stepMatch(match);
  return summarizeMatch(match);
}

export function mirrorMatchResult(result) {
  return {
    stratA: result.stratB,
    stratB: result.stratA,
    rounds: result.rounds,
    totalA: result.totalB,
    totalB: result.totalA,
    avgA: result.avgB,
    avgB: result.avgA,
    coopRateA: result.coopRateB,
    coopRateB: result.coopRateA,
    flips: result.flips,
    trace: result.trace.map((row) => ({
      round: row.round,
      aIntent: row.bIntent,
      aActual: row.bActual,
      aFlipped: row.bFlipped,
      bIntent: row.aIntent,
      bActual: row.aActual,
      bFlipped: row.aFlipped,
      payA: row.payB,
      payB: row.payA,
      cumA: row.cumB,
      cumB: row.cumA,
    })),
  };
}
