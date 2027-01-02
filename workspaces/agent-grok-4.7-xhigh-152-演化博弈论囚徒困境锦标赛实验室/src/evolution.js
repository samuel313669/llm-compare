import { createRng, hashSeed } from "./prng.js";
import { STRATEGIES } from "./strategies.js";
import { runSingleMatch } from "./match.js";

export function normalizePopulation(weightsObj, totalPop) {
  const ids = STRATEGIES.map((s) => s.id);
  const raw = ids.map((id) => Math.max(0, Number(weightsObj[id]) || 0));
  const sumW = raw.reduce((a, b) => a + b, 0);
  const counts = {};

  if (sumW === 0) {
    const base = Math.floor(totalPop / ids.length);
    let rem = totalPop - base * ids.length;
    ids.forEach((id) => {
      counts[id] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    });
    return counts;
  }

  const exact = raw.map((w) => (w / sumW) * totalPop);
  const floors = exact.map((x) => Math.floor(x));
  let deficit = totalPop - floors.reduce((a, b) => a + b, 0);
  const order = ids
    .map((id, i) => ({ i, rem: exact[i] - floors[i], w: raw[i] }))
    .filter((item) => item.w > 0)
    .sort((a, b) => b.rem - a.rem || b.w - a.w || a.i - b.i);

  for (let k = 0; k < deficit && order.length; k++) {
    floors[order[k % order.length].i] += 1;
  }
  ids.forEach((id, i) => {
    counts[id] = floors[i];
  });

  const check = ids.reduce((s, id) => s + counts[id], 0);
  if (check !== totalPop) {
    counts[ids[0]] += totalPop - check;
  }
  return counts;
}

export function allocateByWeights(weights, totalPop) {
  const n = weights.length;
  const safe = weights.map((w) => Math.max(0, w));
  const sumW = safe.reduce((a, b) => a + b, 0);
  if (sumW <= 0) {
    const even = Array(n).fill(0);
    even[0] = totalPop;
    return even;
  }
  const exact = safe.map((w) => (w / sumW) * totalPop);
  const floors = exact.map((x) => Math.floor(x));
  let deficit = totalPop - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((x, i) => ({ i, rem: x - floors[i], w: safe[i] }))
    .filter((item) => item.w > 0)
    .sort((a, b) => b.rem - a.rem || b.w - a.w || a.i - b.i);
  for (let k = 0; k < deficit && order.length; k++) {
    floors[order[k % order.length].i] += 1;
  }
  const check = floors.reduce((a, b) => a + b, 0);
  if (check !== totalPop) floors[order[0]?.i ?? 0] += totalPop - check;
  return floors;
}

export function computePairwiseMeanMatrix(
  rounds,
  noisePct,
  payoff,
  seedBase,
  randomCoopProb
) {
  const n = STRATEGIES.length;
  const trials = noisePct > 0 ? 4 : 1;
  const avgMatrix = Array.from({ length: n }, () => Array(n).fill(0));
  const coopMatrix = Array.from({ length: n }, () => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let sumA = 0;
      let sumB = 0;
      let coopA = 0;
      let coopB = 0;
      for (let t = 0; t < trials; t++) {
        const seed = hashSeed(`${seedBase}|${i}|${j}|${t}|${rounds}|${noisePct}`);
        const res = runSingleMatch(
          STRATEGIES[i].id,
          STRATEGIES[j].id,
          rounds,
          noisePct,
          payoff,
          seed,
          randomCoopProb
        );
        sumA += res.avgA;
        sumB += res.avgB;
        coopA += res.coopRateA;
        coopB += res.coopRateB;
      }
      avgMatrix[i][j] = sumA / trials;
      coopMatrix[i][j] = coopA / trials;
      if (i !== j) {
        avgMatrix[j][i] = sumB / trials;
        coopMatrix[j][i] = coopB / trials;
      }
    }
  }
  return { avgMatrix, coopMatrix };
}

export function computeGenerationFitness(countsArr, totalPop, avgMatrix, coopMatrix) {
  const n = STRATEGIES.length;
  const fitness = Array(n).fill(0);
  let coopWeighted = 0;

  for (let i = 0; i < n; i++) {
    if (countsArr[i] <= 0) continue;
    let pay = 0;
    let coop = 0;
    let denom = 0;
    for (let j = 0; j < n; j++) {
      const opp = i === j ? Math.max(0, countsArr[j] - 1) : countsArr[j];
      pay += opp * avgMatrix[i][j];
      coop += opp * coopMatrix[i][j];
      denom += opp;
    }
    fitness[i] = denom > 0 ? pay / denom : 0;
    coopWeighted += countsArr[i] * (denom > 0 ? coop / denom : 0);
  }

  return {
    fitness,
    coopRate: totalPop > 0 ? coopWeighted / totalPop : 0,
  };
}

function applyMutation(next, mutationRate, rng) {
  const n = next.length;
  if (!(mutationRate > 0) || n < 2) return next;
  const p = mutationRate / 100;
  const snapshot = next.slice();
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < snapshot[i]; c++) {
      if (rng() < p && next[i] > 0) {
        const offset = 1 + Math.floor(rng() * (n - 1));
        const target = (i + offset) % n;
        next[i] -= 1;
        next[target] += 1;
      }
    }
  }
  return next;
}

function conserve(next, totalPop) {
  const sum = next.reduce((a, b) => a + b, 0);
  if (sum === totalPop) return next;
  const diff = totalPop - sum;
  let idx = 0;
  for (let i = 1; i < next.length; i++) {
    if (next[i] > next[idx]) idx = i;
  }
  next[idx] += diff;
  if (next[idx] < 0) next[idx] = 0;
  return next;
}

export function stepPopulation(
  countsArr,
  fitness,
  totalPop,
  mechanism,
  elimK,
  mutationRate,
  rng
) {
  const n = STRATEGIES.length;
  let next = countsArr.slice();

  if (mechanism === "eliminate") {
    const individuals = [];
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < next[i]; c++) {
        individuals.push({ idx: i, fit: fitness[i], jitter: rng() });
      }
    }
    individuals.sort((a, b) => a.fit - b.fit || a.jitter - b.jitter);
    const k = Math.max(0, Math.min(Math.floor(elimK), Math.floor(totalPop / 2), individuals.length));
    for (let m = 0; m < k; m++) next[individuals[m].idx] -= 1;
    const champion = individuals[individuals.length - 1];
    for (let m = 0; m < k; m++) next[champion.idx] += 1;
  } else {
    let minFit = Infinity;
    for (let i = 0; i < n; i++) {
      if (countsArr[i] > 0 && fitness[i] < minFit) minFit = fitness[i];
    }
    if (!Number.isFinite(minFit)) minFit = 0;
    const shift = minFit < 0 ? -minFit + 0.05 : 0;
    const weights = countsArr.map((c, i) =>
      c > 0 ? c * Math.max(0.01, fitness[i] + shift) : 0
    );
    next = allocateByWeights(weights, totalPop);
  }

  applyMutation(next, mutationRate, rng);
  return conserve(next, totalPop);
}

export function interpretHistory(history) {
  if (!history.length) return "尚未开始演化。";
  const first = history[0];
  const last = history[history.length - 1];
  const ids = STRATEGIES.map((s) => s.id);
  const nameOf = (id) => STRATEGIES.find((s) => s.id === id).name;

  const ranked = ids
    .map((id) => ({ id, n: last.counts[id] || 0, start: first.counts[id] || 0 }))
    .sort((a, b) => b.n - a.n);
  const leader = ranked[0];
  const extinct = ranked.filter((r) => r.n === 0 && r.start > 0).map((r) => nameOf(r.id));
  const absent = ranked.filter((r) => r.n === 0 && r.start === 0).map((r) => nameOf(r.id));
  const survivors = ranked.filter((r) => r.n > 0);

  const deltas = ids
    .map((id) => ({
      id,
      d: (last.counts[id] || 0) - (first.counts[id] || 0),
    }))
    .sort((a, b) => b.d - a.d);

  const riser = deltas[0];
  const faller = deltas[deltas.length - 1];
  const coopNow = last.coopRate;
  const coopWas = first.coopRate;

  const parts = [];
  parts.push(
    `第 ${last.gen} 代由「${nameOf(leader.id)}」领先，人口 ${leader.n}（${(
      (leader.n / last.total) *
      100
    ).toFixed(1)}%）。`
  );
  if (riser.d > 0) {
    parts.push(`「${nameOf(riser.id)}」扩张最明显，净增 ${riser.d}。`);
  }
  if (faller.d < 0) {
    parts.push(`「${nameOf(faller.id)}」收缩最明显，净减 ${-faller.d}。`);
  }
  if (extinct.length) {
    parts.push(`已淘汰：${extinct.join("、")}。`);
  } else if (survivors.length > 1) {
    parts.push(`仍有 ${survivors.length} 种策略共存。`);
  }
  if (absent.length && last.gen === first.gen) {
    parts.push(`本局未入场：${absent.join("、")}。`);
  }
  const coopTrend =
    coopNow > coopWas + 0.03 ? "上升" : coopNow < coopWas - 0.03 ? "下降" : "大致持平";
  parts.push(
    `总体合作率由 ${(coopWas * 100).toFixed(1)}% ${coopTrend}至 ${(coopNow * 100).toFixed(1)}%。`
  );
  return parts.join("");
}

export function runEvolution(config) {
  const {
    weights,
    totalPop = 120,
    gens = 30,
    mechanism = "proportional",
    elimK = 6,
    mutationRate = 0,
    noisePct = 0,
    roundsPerMatch = 24,
    payoff,
    randomCoopProb = 0.5,
    seedSim = 99001,
    seedMatrix = 44000,
  } = config;

  const initCounts = normalizePopulation(weights, totalPop);
  let current = STRATEGIES.map((s) => initCounts[s.id]);
  const history = [];
  const rng = createRng(
    hashSeed(`${seedSim}|${totalPop}|${gens}|${noisePct}|${mechanism}`)
  );

  const { avgMatrix, coopMatrix } = computePairwiseMeanMatrix(
    roundsPerMatch,
    noisePct,
    payoff,
    seedMatrix + noisePct * 17,
    randomCoopProb
  );

  for (let g = 0; g <= gens; g++) {
    const { fitness, coopRate } = computeGenerationFitness(
      current,
      totalPop,
      avgMatrix,
      coopMatrix
    );
    const counts = {};
    STRATEGIES.forEach((s, i) => {
      counts[s.id] = current[i];
    });
    const total = current.reduce((a, b) => a + b, 0);
    history.push({
      gen: g,
      counts,
      countsArr: current.slice(),
      total,
      fitness: fitness.slice(),
      coopRate,
    });
    if (g < gens) {
      current = stepPopulation(
        current,
        fitness,
        totalPop,
        mechanism,
        elimK,
        mutationRate,
        rng
      );
    }
  }

  return {
    initCounts,
    history,
    avgMatrix,
    summary: interpretHistory(history),
  };
}
