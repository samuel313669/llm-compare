import { EVOLUTION } from "./constants.js";
import { randomWeights, cloneWeights } from "./ai-evaluator.js";
import { TetrisEngine } from "./tetris-engine.js";
import { decideMove } from "./ai-evaluator.js";
import { createRng } from "./prng.js";
import { SevenBag } from "./bag.js";

const GENE_KEYS = ["height", "lines", "holes", "bumpiness"];

export function cloneGenome(genome) {
  return cloneWeights(genome);
}

export function createRandomGenome(rng = Math.random) {
  return randomWeights(rng);
}

export function crossover(a, b, rng = Math.random) {
  const child = {};
  for (const k of GENE_KEYS) {
    child[k] = rng() < 0.5 ? a[k] : b[k];
  }
  return child;
}

export function mutate(genome, rng = Math.random, rate = EVOLUTION.MUTATION_RATE, strength = EVOLUTION.MUTATION_STRENGTH) {
  const g = cloneGenome(genome);
  for (const k of GENE_KEYS) {
    if (rng() < rate) {
      const delta = (rng() + rng() + rng() + rng() - 2) * strength;
      g[k] += delta;
    }
  }
  return g;
}

export function eliteCount(popSize = EVOLUTION.POPULATION_SIZE) {
  return Math.min(EVOLUTION.ELITE_MAX, Math.max(EVOLUTION.ELITE_MIN, Math.round(popSize / 4)));
}

export function createNextGeneration(results, options = {}) {
  const popSize = options.populationSize ?? EVOLUTION.POPULATION_SIZE;
  const rng = options.rng ?? Math.random;
  const sorted = [...results].sort((a, b) => b.fitness - a.fitness);
  const eN = eliteCount(popSize);
  const genomes = [];
  for (let i = 0; i < eN; i++) genomes.push(cloneGenome(sorted[i].genome));

  function pickParent() {
    const pool = sorted.slice(0, Math.max(3, Math.floor(sorted.length / 2)));
    return pool[Math.floor(rng() * pool.length)];
  }

  while (genomes.length < popSize) {
    const p1 = pickParent();
    const p2 = pickParent();
    let child = crossover(p1.genome, p2.genome, rng);
    child = mutate(child, rng, options.mutationRate, options.mutationStrength);
    genomes.push(child);
  }

  const avgLines =
    results.reduce((s, r) => s + r.lines, 0) / Math.max(1, results.length);
  const bestLines = sorted[0]?.lines ?? 0;
  const avgGenes = {};
  for (const k of GENE_KEYS) {
    avgGenes[k] = results.reduce((s, r) => s + r.genome[k], 0) / Math.max(1, results.length);
  }

  return {
    genomes,
    stats: {
      generationBestLines: bestLines,
      generationAvgLines: avgLines,
      bestGenome: cloneGenome(sorted[0].genome),
      avgGenes,
    },
  };
}

export function simulateIndividual(genome, options = {}) {
  const seed = options.seed ?? 1;
  const maxLines = options.maxLines ?? EVOLUTION.MAX_LINES_PER_GENERATION;
  const maxPieces = options.maxPieces ?? 5000;
  const bag = new SevenBag(createRng(seed));
  const engine = new TetrisEngine({ bag, seed, autoPlay: true });

  let pieces = 0;
  while (engine.alive && engine.lines < maxLines && pieces < maxPieces) {
    const move = decideMove(
      {
        board: engine.exportBoard(),
        current: engine.current.type,
        hold: engine.hold,
        holdUsed: engine.holdUsed,
        queue: engine.peekQueue(3),
      },
      genome,
    );
    if (!move) {
      engine.alive = false;
      break;
    }
    if (move.usedHold) engine.tryHold();
    engine.applyAIMove(move.rot, move.x);
    pieces++;
  }

  return {
    genome: cloneGenome(genome),
    fitness: engine.lines * 1000 + engine.score,
    lines: engine.lines,
    score: engine.score,
    pieces,
    alive: engine.alive,
  };
}

export function simulateGeneration(genomes, options = {}) {
  const baseSeed = options.baseSeed ?? 100;
  return genomes.map((g, i) =>
    simulateIndividual(g, { ...options, seed: baseSeed + i * 17 }),
  );
}