import { EVOLUTION } from "./constants.js";
import {
  createRandomGenome,
  cloneGenome,
  genomeLength,
} from "./neural-network.js";

export function computeEliteCount(popSize, ratio = EVOLUTION.ELITE_RATIO) {
  return Math.max(1, Math.floor(popSize * ratio));
}

export function sortByFitness(results) {
  return [...results].sort((a, b) => b.fitness - a.fitness);
}

function weightedPick(sorted, rng) {
  const n = sorted.length;
  let sum = 0;
  const weights = sorted.map((_, i) => {
    const w = n - i;
    sum += w;
    return w;
  });
  let r = rng() * sum;
  for (let i = 0; i < n; i++) {
    r -= weights[i];
    if (r <= 0) return sorted[i];
  }
  return sorted[n - 1];
}

export function crossover(parentA, parentB, rng = Math.random) {
  const len = genomeLength();
  const child = new Float64Array(len);
  const point = Math.floor(rng() * len);
  for (let i = 0; i < len; i++) {
    child[i] = i < point ? parentA[i] : parentB[i];
  }
  return child;
}

export function mutate(genome, rate, strength, rng = Math.random) {
  const g = cloneGenome(genome);
  for (let i = 0; i < g.length; i++) {
    if (rng() < rate) {
      g[i] += (rng() * 2 - 1) * strength;
    }
  }
  return g;
}

export function createNextGeneration(fitnessResults, options = {}) {
  const popSize = options.populationSize ?? EVOLUTION.POPULATION_SIZE;
  const mutationRate = options.mutationRate ?? EVOLUTION.MUTATION_RATE_DEFAULT;
  const mutationStrength = options.mutationStrength ?? EVOLUTION.MUTATION_STRENGTH;
  const eliteRatio = options.eliteRatio ?? EVOLUTION.ELITE_RATIO;
  const rng = options.rng ?? Math.random;

  const sorted = sortByFitness(fitnessResults);
  const eliteN = computeEliteCount(popSize, eliteRatio);
  const next = [];

  const bestFitness = sorted[0].fitness;
  for (let i = 0; i < eliteN; i++) {
    next.push(cloneGenome(sorted[i].genome));
  }

  while (next.length < popSize) {
    const p1 = weightedPick(sorted, rng);
    const p2 = weightedPick(sorted, rng);
    let child = crossover(p1.genome, p2.genome, rng);
    child = mutate(child, mutationRate, mutationStrength, rng);
    next.push(child);
  }

  return {
    genomes: next,
    stats: {
      bestFitness,
      avgFitness: sorted.reduce((s, r) => s + r.fitness, 0) / sorted.length,
      bestScore: sorted[0].score,
      avgFrames:
        sorted.reduce((s, r) => s + r.frames, 0) / sorted.length,
      eliteN,
    },
  };
}

export function initialPopulation(size, rng = Math.random) {
  return Array.from({ length: size }, () => createRandomGenome(rng));
}