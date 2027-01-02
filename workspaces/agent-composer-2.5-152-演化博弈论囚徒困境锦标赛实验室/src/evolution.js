import { createRng } from "./prng.js";
import { STRATEGIES } from "./strategies.js";
import { runSingleMatch } from "./match.js";

export function normalizePopulation(weightsObj, totalPop) {
  const ids = STRATEGIES.map((s) => s.id);
  const rawWeights = ids.map((id) => Math.max(0, Number(weightsObj[id]) || 0));
  const sumW = rawWeights.reduce((a, b) => a + b, 0);
  const counts = {};

  if (sumW === 0) {
    const base = Math.floor(totalPop / ids.length);
    let rem = totalPop - base * ids.length;
    ids.forEach((id) => {
      counts[id] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    });
    return counts;
  }

  const exacts = rawWeights.map((w) => (w / sumW) * totalPop);
  const floors = exacts.map((x) => Math.floor(x));
  let deficit = totalPop - floors.reduce((a, b) => a + b, 0);

  const order = ids
    .map((id, i) => ({ i, rem: exacts[i] - floors[i], w: rawWeights[i] }))
    .filter((item) => item.w > 0)
    .sort((a, b) => b.rem - a.rem || b.w - a.w);

  for (let k = 0; k < deficit && order.length > 0; k++) {
    floors[order[k % order.length].i] += 1;
  }
  ids.forEach((id, i) => {
    counts[id] = floors[i];
  });
  return counts;
}

export function computePairwiseMeanMatrix(rounds, noisePct, payoff, seedBase, randomProb) {
  const n = STRATEGIES.length;
  const trials = noisePct > 0 ? 3 : 1;
  const avgMatrix = Array.from({ length: n }, () => Array(n).fill(0));
  const coopMatrix = Array.from({ length: n }, () => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      let sumA = 0;
      let sumB = 0;
      let cA = 0;
      let cB = 0;
      for (let t = 0; t < trials; t++) {
        const res = runSingleMatch(
          STRATEGIES[i].id,
          STRATEGIES[j].id,
          rounds,
          noisePct,
          payoff,
          seedBase + i * 31 + j * 17 + t * 997,
          randomProb
        );
        sumA += res.avgA;
        sumB += res.avgB;
        cA += res.coopRateA;
        cB += res.coopRateB;
      }
      avgMatrix[i][j] = sumA / trials;
      coopMatrix[i][j] = cA / trials;
      if (i !== j) {
        avgMatrix[j][i] = sumB / trials;
        coopMatrix[j][i] = cB / trials;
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
    if (countsArr[i] === 0) continue;
    let sumPay = 0;
    let sumCoop = 0;
    for (let j = 0; j < n; j++) {
      const oppCount = i === j ? Math.max(0, countsArr[j] - 1) : countsArr[j];
      sumPay += oppCount * avgMatrix[i][j];
      sumCoop += oppCount * coopMatrix[i][j];
    }
    const denom = Math.max(1, totalPop - 1);
    fitness[i] = sumPay / denom;
    coopWeighted += countsArr[i] * (sumCoop / denom);
  }
  return { fitness, coopRate: totalPop > 0 ? coopWeighted / totalPop : 0 };
}

export function stepPopulation(countsArr, fitness, totalPop, mechanism, elimK, mutationRate, rng) {
  const n = STRATEGIES.length;
  const next = [...countsArr];

  if (mechanism === "eliminate") {
    const individuals = [];
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < next[i]; c++) {
        individuals.push({ idx: i, fit: fitness[i], jitter: rng() * 1e-6 });
      }
    }
    individuals.sort((a, b) => a.fit - b.fit || a.jitter - b.jitter);
    const k = Math.min(elimK, Math.floor(totalPop / 2));
    for (let m = 0; m < k; m++) next[individuals[m].idx] -= 1;
    for (let m = 0; m < k; m++) {
      const top = individuals[individuals.length - 1 - m];
      next[top.idx] += 1;
    }
  } else {
    let minFit = Infinity;
    for (let i = 0; i < n; i++) {
      if (countsArr[i] > 0 && fitness[i] < minFit) minFit = fitness[i];
    }
    const shift = minFit < 0 ? -minFit + 0.1 : 0;
    const weights = countsArr.map((c, i) =>
      c > 0 ? c * Math.max(0.01, fitness[i] + shift) : 0
    );
    const sumW = weights.reduce((a, b) => a + b, 0);
    if (sumW > 0) {
      const targets = weights.map((w) => (w / sumW) * totalPop);
      const floors = targets.map((t) => Math.floor(t));
      let deficit = totalPop - floors.reduce((a, b) => a + b, 0);
      const remOrder = targets
        .map((t, i) => ({ i, rem: t - floors[i], active: countsArr[i] > 0 }))
        .filter((x) => x.active)
        .sort((a, b) => b.rem - a.rem || fitness[b.i] - fitness[a.i]);
      for (let d = 0; d < deficit && remOrder.length > 0; d++) {
        floors[remOrder[d % remOrder.length].i] += 1;
      }
      for (let i = 0; i < n; i++) next[i] = floors[i];
    }
  }

  if (mutationRate > 0) {
    const mutProb = mutationRate / 100;
    const preMut = [...next];
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < preMut[i]; c++) {
        if (rng() < mutProb && next[i] > 0) {
          const offset = 1 + Math.floor(rng() * (n - 1));
          const target = (i + offset) % n;
          next[i] -= 1;
          next[target] += 1;
        }
      }
    }
  }

  const sumCheck = next.reduce((a, b) => a + b, 0);
  if (sumCheck !== totalPop) {
    const diff = totalPop - sumCheck;
    const leadIdx = next.indexOf(Math.max(...next));
    next[leadIdx] += diff;
  }
  return next;
}

export function runEvolution(config) {
  const {
    weights,
    totalPop,
    gens,
    mechanism,
    elimK,
    mutationRate,
    noisePct,
    roundsPerMatch,
    payoff,
    randomCoopProb = 0.5,
    seedSim = 99001,
    seedMatrix = 44000,
  } = config;

  const initCounts = normalizePopulation(weights, totalPop);
  let curArr = STRATEGIES.map((s) => initCounts[s.id]);
  const history = [];
  const rng = createRng(seedSim + totalPop * 17 + gens * 31 + noisePct * 11);

  const { avgMatrix, coopMatrix } = computePairwiseMeanMatrix(
    roundsPerMatch,
    noisePct,
    payoff,
    seedMatrix + noisePct * 101,
    randomCoopProb
  );

  for (let g = 0; g <= gens; g++) {
    const { fitness, coopRate } = computeGenerationFitness(
      curArr,
      totalPop,
      avgMatrix,
      coopMatrix
    );
    const countsObj = {};
    STRATEGIES.forEach((s, i) => {
      countsObj[s.id] = curArr[i];
    });
    const total = curArr.reduce((a, b) => a + b, 0);
    history.push({
      gen: g,
      counts: countsObj,
      countsArr: [...curArr],
      total,
      fitness: [...fitness],
      coopRate,
    });
    if (g < gens) {
      curArr = stepPopulation(
        curArr,
        fitness,
        totalPop,
        mechanism,
        elimK,
        mutationRate,
        rng
      );
    }
  }

  return { initCounts, history };
}