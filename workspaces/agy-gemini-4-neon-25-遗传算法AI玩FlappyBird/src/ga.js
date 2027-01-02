(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module && module.exports && typeof require === 'function';
  const nnMod = isNode ? require('./nn.js') : (root.NeuroFlappy || {});
  const gameMod = isNode ? require('./game.js') : (root.NeuroFlappy || {});

  const { NeuralNetwork, gaussianRandom, createRng } = nnMod;
  const { Bird, GAME_CONFIG, clamp } = gameMod;

  const clampVal = typeof clamp === 'function'
    ? clamp
    : (v, min, max) => (v < min ? min : (v > max ? max : v));

  /**
   * Default hyperparameters for Neuroevolution Genetic Algorithm.
   */
  const GA_DEFAULTS = Object.freeze({
    populationSize: 90,
    eliteRatio: 0.08,
    mutationRate: 0.14,
    mutationScale: 0.35,
    weightClamp: 6.0,
    inputCount: 5,
    hiddenCount: 6,
    outputCount: 1,
    activation: 'tanh',
    fitnessPower: 2.0,
    fastForwardMaxFrames: 5400,
  });

  /**
   * Generates vibrant distinct HSL colors across the spectrum using golden-angle spacing
   * so adjacent birds have crisp visual separation.
   * @param {number} index
   * @param {number} [total]
   * @returns {{ hue: number, color: string }}
   */
  function generateBirdColor(index, total) {
    const idx = Number.isFinite(index) ? index : 0;
    const rawHue = ((idx * 137.508) % 360 + 360) % 360;
    const hue = Math.round(rawHue) % 360;
    return {
      hue,
      color: `hsl(${hue}, 82%, 60%)`,
    };
  }

  /**
   * Computes scalar fitness combining survival duration, pipes cleared,
   * smooth gap-alignment shaping, and final proximity to gap center.
   * @param {Object} bird
   * @param {Object} [config=GAME_CONFIG]
   * @returns {number}
   */
  function computeFitness(bird, config = GAME_CONFIG) {
    if (!bird) return 1;
    const cfg = config || GAME_CONFIG;
    const playHeight = cfg && Number.isFinite(cfg.playHeight) && cfg.playHeight > 0
      ? cfg.playHeight
      : GAME_CONFIG.playHeight;

    const framesSurvived = Number.isFinite(bird.framesSurvived) ? Math.max(0, bird.framesSurvived) : 0;
    const pipesPassed = Number.isFinite(bird.pipesPassed) ? Math.max(0, bird.pipesPassed) : 0;
    const alignmentAccum = Number.isFinite(bird.alignmentAccum) ? Math.max(0, bird.alignmentAccum) : 0;
    const lastDist = Number.isFinite(bird.lastDistanceToGapCenter) ? Math.max(0, bird.lastDistanceToGapCenter) : 0;

    const closeness = bird.alive
      ? 1
      : Math.max(0, 1 - lastDist / (playHeight * 0.5));

    let raw = framesSurvived + pipesPassed * 600 + alignmentAccum * 0.45 + closeness * 35;

    if (bird.deathReason === 'ceiling' && pipesPassed === 0) {
      raw *= 0.85;
    }

    if (!Number.isFinite(raw)) {
      return 1;
    }
    return Math.max(1, raw);
  }

  /**
   * Fitness-proportionate roulette-wheel selection over `{ bird, weight }` entries.
   * Safely falls back to `scoredEntries[0]` on floating-point edge cases.
   * @param {Array<{ bird: Object, weight: number }>} scoredEntries
   * @param {number} totalWeight
   * @param {function(): number} [rng=Math.random]
   * @returns {{ bird: Object, weight: number }|null}
   */
  function selectParentWeighted(scoredEntries, totalWeight, rng = Math.random) {
    if (!Array.isArray(scoredEntries) || scoredEntries.length === 0) {
      return null;
    }

    const rand = typeof rng === 'function' ? rng : Math.random;
    let total = totalWeight;

    if (!Number.isFinite(total) || total <= 0) {
      total = 0;
      for (let i = 0; i < scoredEntries.length; i++) {
        const entry = scoredEntries[i];
        const w = entry && Number.isFinite(entry.weight) && entry.weight > 0 ? entry.weight : 0;
        total += w;
      }
      if (total <= 0) {
        return scoredEntries[0];
      }
    }

    let threshold = rand() * total;
    for (let i = 0; i < scoredEntries.length; i++) {
      const entry = scoredEntries[i];
      const w = entry && Number.isFinite(entry.weight) && entry.weight > 0 ? entry.weight : 0;
      threshold -= w;
      if (threshold <= 0) {
        return entry;
      }
    }

    return scoredEntries[0];
  }

  /**
   * Combines two flattened parent genomes into a new Float64Array child genome.
   * Uses 50% uniform gene crossover and 50% per-gene arithmetic blending (alpha in [0.2, 0.8]).
   * @param {ArrayLike<number>} genomeA
   * @param {ArrayLike<number>} genomeB
   * @param {function(): number} [rng=Math.random]
   * @returns {Float64Array}
   */
  function crossoverGenomes(genomeA, genomeB, rng = Math.random) {
    if (
      !genomeA ||
      !genomeB ||
      typeof genomeA.length !== 'number' ||
      typeof genomeB.length !== 'number' ||
      genomeA.length !== genomeB.length
    ) {
      throw new RangeError(
        `Parent genome length mismatch: ${genomeA ? genomeA.length : genomeA} vs ${genomeB ? genomeB.length : genomeB}`
      );
    }

    const rand = typeof rng === 'function' ? rng : Math.random;
    const len = genomeA.length;
    const child = new Float64Array(len);

    if (rand() < 0.5) {
      for (let i = 0; i < len; i++) {
        const val = rand() < 0.5 ? genomeA[i] : genomeB[i];
        child[i] = Number.isFinite(val) ? val : 0;
      }
    } else {
      for (let i = 0; i < len; i++) {
        const a = Number.isFinite(genomeA[i]) ? genomeA[i] : 0;
        const b = Number.isFinite(genomeB[i]) ? genomeB[i] : 0;
        const alpha = 0.2 + rand() * 0.6;
        child[i] = a === b ? a : alpha * a + (1 - alpha) * b;
      }
    }

    return child;
  }

  /**
   * Mutates a genome in place with per-gene Gaussian perturbation clamped to [-weightClamp, weightClamp].
   * Does nothing when mutationRate <= 0.
   * @param {Float64Array|Array<number>} genome
   * @param {number} mutationRate
   * @param {number} mutationScale
   * @param {number} [weightClamp=6.0]
   * @param {function(): number} [rng=Math.random]
   * @returns {Float64Array|Array<number>}
   */
  function mutateGenome(genome, mutationRate, mutationScale, weightClamp = 6.0, rng = Math.random) {
    if (!genome || typeof genome.length !== 'number') {
      return genome;
    }
    if (!Number.isFinite(mutationRate) || mutationRate <= 0) {
      return genome;
    }

    const rand = typeof rng === 'function' ? rng : Math.random;
    const scale = Number.isFinite(mutationScale) ? mutationScale : GA_DEFAULTS.mutationScale;
    const limit = Number.isFinite(weightClamp) && weightClamp > 0 ? weightClamp : GA_DEFAULTS.weightClamp;

    for (let i = 0; i < genome.length; i++) {
      if (rand() < mutationRate) {
        const base = Number.isFinite(genome[i]) ? genome[i] : 0;
        const mutated = base + gaussianRandom(rand) * scale;
        genome[i] = clampVal(mutated, -limit, limit);
      }
    }

    return genome;
  }

  /**
   * Computes elite count: 5%-10% (min 5) for standard populations >= 50,
   * gracefully scaled to [1, popSize] for small custom test populations.
   * @param {number} popSize
   * @param {number} eliteRatio
   * @returns {number}
   */
  function computeEliteCount(popSize, eliteRatio) {
    if (popSize <= 0) return 0;
    if (popSize < 50) {
      return Math.max(1, Math.min(popSize, Math.round(popSize * eliteRatio)));
    }
    return Math.max(5, Math.min(Math.floor(popSize * 0.1), Math.round(popSize * eliteRatio)));
  }

  /**
   * Neuroevolution manager coordinating population creation, fitness evaluation,
   * elitism + Hall-of-Fame preservation, crossover, mutation, and headless fast-forward.
   */
  class GeneticEvolution {
    /**
     * @param {Object} [options={}]
     */
    constructor(options = {}) {
      const opts = options && typeof options === 'object' ? options : {};

      this.populationSize = Number.isInteger(opts.populationSize) && opts.populationSize > 0
        ? opts.populationSize
        : GA_DEFAULTS.populationSize;
      this.eliteRatio = Number.isFinite(opts.eliteRatio) ? opts.eliteRatio : GA_DEFAULTS.eliteRatio;
      this.mutationRate = Number.isFinite(opts.mutationRate)
        ? clampVal(opts.mutationRate, 0, 1)
        : GA_DEFAULTS.mutationRate;
      this.mutationScale = Number.isFinite(opts.mutationScale) ? opts.mutationScale : GA_DEFAULTS.mutationScale;
      this.weightClamp = Number.isFinite(opts.weightClamp) && opts.weightClamp > 0
        ? opts.weightClamp
        : GA_DEFAULTS.weightClamp;
      this.inputCount = Number.isInteger(opts.inputCount) && opts.inputCount > 0
        ? opts.inputCount
        : GA_DEFAULTS.inputCount;
      this.hiddenCount = Number.isInteger(opts.hiddenCount) && opts.hiddenCount > 0
        ? opts.hiddenCount
        : GA_DEFAULTS.hiddenCount;
      this.outputCount = Number.isInteger(opts.outputCount) && opts.outputCount > 0
        ? opts.outputCount
        : GA_DEFAULTS.outputCount;
      this.activation = opts.activation === 'relu' ? 'relu' : GA_DEFAULTS.activation;
      this.fitnessPower = Number.isFinite(opts.fitnessPower) && opts.fitnessPower > 0
        ? opts.fitnessPower
        : GA_DEFAULTS.fitnessPower;
      this.fastForwardMaxFrames = Number.isFinite(opts.fastForwardMaxFrames) && opts.fastForwardMaxFrames > 0
        ? Math.floor(opts.fastForwardMaxFrames)
        : GA_DEFAULTS.fastForwardMaxFrames;

      this.seed = opts.seed ?? null;
      this.rng = typeof opts.rng === 'function' ? opts.rng : createRng(this.seed);

      this.generation = 1;
      this.history = [];
      this.hallOfFame = null;
      this.allTimeBestScore = 0;
      this.allTimeBestFitness = 0;
      this.population = [];
    }

    /**
     * Adjusts per-gene mutation probability, clamped to [0, 0.5].
     * @param {number} rate
     * @returns {number}
     */
    setMutationRate(rate) {
      const numeric = Number(rate);
      if (!Number.isFinite(numeric)) {
        return this.mutationRate;
      }
      this.mutationRate = clampVal(numeric, 0, 0.5);
      return this.mutationRate;
    }

    /**
     * Resets evolution state to Generation 1 and spawns a fresh random population.
     * @returns {Array<Bird>}
     */
    createInitialPopulation() {
      this.generation = 1;
      this.history = [];
      this.hallOfFame = null;
      this.allTimeBestScore = 0;
      this.allTimeBestFitness = 0;

      const pop = new Array(this.populationSize);
      for (let i = 0; i < this.populationSize; i++) {
        const { hue, color } = generateBirdColor(i, this.populationSize);
        const brain = new NeuralNetwork(
          this.inputCount,
          this.hiddenCount,
          this.outputCount,
          {
            activation: this.activation,
            rng: this.rng,
          }
        );
        pop[i] = new Bird({
          id: i + 1,
          brain,
          hue,
          color,
          isElite: false,
          isHallOfFame: false,
        });
      }

      this.population = pop;
      return this.population;
    }

    /**
     * Assigns computed fitness to each bird and returns a new array sorted descending by fitness.
     * @param {Array<Bird>} [birds=this.population]
     * @param {Object} [config=GAME_CONFIG]
     * @returns {Array<Bird>}
     */
    evaluatePopulation(birds = this.population, config = GAME_CONFIG) {
      const list = Array.isArray(birds) ? birds : [];
      const cfg = config || GAME_CONFIG;

      for (let i = 0; i < list.length; i++) {
        const bird = list[i];
        if (bird) {
          bird.fitness = computeFitness(bird, cfg);
        }
      }

      const sorted = list.slice();
      sorted.sort((a, b) => {
        const fitDiff = (b.fitness || 0) - (a.fitness || 0);
        if (fitDiff !== 0) return fitDiff;
        const scoreDiff = (b.pipesPassed || 0) - (a.pipesPassed || 0);
        if (scoreDiff !== 0) return scoreDiff;
        const frameDiff = (b.framesSurvived || 0) - (a.framesSurvived || 0);
        if (frameDiff !== 0) return frameDiff;
        return (a.id || 0) - (b.id || 0);
      });

      return sorted;
    }

    /**
     * Evaluates the finished generation, updates Hall-of-Fame & history stats,
     * and generates the next population via verbatim elitism + fitness-weighted crossover & mutation.
     * @param {Array<Bird>} [birds=this.population]
     * @param {Object} [options={}]
     * @returns {{ generation: number, stats: Object, population: Array<Bird>, hallOfFame: Object|null }}
     */
    evolve(birds = this.population, options = {}) {
      const opts = options && typeof options === 'object' ? options : {};
      const cfg = opts.config || GAME_CONFIG;
      const sourceBirds = Array.isArray(birds) ? birds.filter((b) => b && !b.isHuman && b.brain) : [];

      if (sourceBirds.length === 0) {
        this.createInitialPopulation();
        return {
          generation: this.generation,
          stats: null,
          population: this.population,
          hallOfFame: this.hallOfFame,
        };
      }

      const sorted = this.evaluatePopulation(sourceBirds, cfg);
      const count = sorted.length;
      const bestBird = sorted[0];

      let bestScore = 0;
      let sumScore = 0;
      let sumFitness = 0;
      let sumSurvivalFrames = 0;
      let maxSurvivalFrames = 0;

      for (let i = 0; i < count; i++) {
        const b = sorted[i];
        const pipes = Number.isFinite(b.pipesPassed) ? b.pipesPassed : 0;
        const frames = Number.isFinite(b.framesSurvived) ? b.framesSurvived : 0;
        const fit = Number.isFinite(b.fitness) ? b.fitness : 1;

        if (pipes > bestScore) bestScore = pipes;
        if (frames > maxSurvivalFrames) maxSurvivalFrames = frames;
        sumScore += pipes;
        sumFitness += fit;
        sumSurvivalFrames += frames;
      }

      const avgScore = sumScore / count;
      const bestFitness = bestBird.fitness;
      const avgFitness = sumFitness / count;
      const avgSurvivalFrames = sumSurvivalFrames / count;
      const avgSurvivalSec = avgSurvivalFrames / 60;
      const capped = Boolean(opts.capped);

      if (
        !this.hallOfFame ||
        bestBird.pipesPassed > this.hallOfFame.pipesPassed ||
        (bestBird.pipesPassed === this.hallOfFame.pipesPassed && bestBird.fitness >= this.hallOfFame.fitness)
      ) {
        this.hallOfFame = {
          brain: bestBird.brain.clone(),
          fitness: bestBird.fitness,
          pipesPassed: bestBird.pipesPassed,
          framesSurvived: bestBird.framesSurvived,
          generation: this.generation,
        };
      }

      this.allTimeBestScore = Math.max(this.allTimeBestScore, bestScore);
      this.allTimeBestFitness = Math.max(this.allTimeBestFitness, bestFitness);

      const stats = {
        generation: this.generation,
        bestScore,
        avgScore,
        bestFitness,
        avgFitness,
        avgSurvivalFrames,
        avgSurvivalSec,
        maxSurvivalFrames,
        allTimeBestScore: this.allTimeBestScore,
        capped,
      };
      this.history.push(stats);

      const popSize = this.populationSize;
      const eliteCount = computeEliteCount(popSize, this.eliteRatio);
      const nextPop = new Array(popSize);

      const useHallOfFameGuard = Boolean(
        this.hallOfFame && bestBird.pipesPassed < this.hallOfFame.pipesPassed
      );

      // 1. Verbatim elite preservation (zero mutation)
      for (let i = 0; i < eliteCount; i++) {
        const { hue, color } = generateBirdColor(i, popSize);
        let eliteBrain;
        let isHallOfFame = false;

        if (useHallOfFameGuard) {
          if (i === 0) {
            eliteBrain = this.hallOfFame.brain.clone();
            isHallOfFame = true;
          } else {
            const srcBird = sorted[Math.min(i - 1, count - 1)];
            eliteBrain = srcBird.brain.clone();
          }
        } else {
          const srcBird = sorted[Math.min(i, count - 1)];
          eliteBrain = srcBird.brain.clone();
          isHallOfFame = i === 0;
        }

        nextPop[i] = new Bird({
          id: i + 1,
          brain: eliteBrain,
          hue,
          color,
          isElite: true,
          isHallOfFame,
        });
      }

      // 2. Build fitness-weighted parent pool & cache parent genomes once
      const weightedPool = new Array(count);
      const genomeMap = new Map();
      let totalWeight = 0;

      for (let i = 0; i < count; i++) {
        const bird = sorted[i];
        const weight = Math.pow(Math.max(1, bird.fitness), this.fitnessPower);
        weightedPool[i] = { bird, weight };
        totalWeight += weight;
        genomeMap.set(bird, bird.brain.getGenome());
      }

      // 3. Breed remaining offspring via roulette selection, crossover, and dual-scale mutation
      const fineScale = this.mutationScale * 0.45;
      const exploreScale = this.mutationScale;

      for (let i = eliteCount; i < popSize; i++) {
        const parentA = selectParentWeighted(weightedPool, totalWeight, this.rng);
        let parentB = selectParentWeighted(weightedPool, totalWeight, this.rng);
        if (count > 1 && parentB === parentA) {
          parentB = selectParentWeighted(weightedPool, totalWeight, this.rng);
        }

        const genomeA = genomeMap.get(parentA.bird);
        const genomeB = genomeMap.get(parentB.bird);
        const childGenome = crossoverGenomes(genomeA, genomeB, this.rng);

        const scale = ((i - eliteCount) & 1) === 0 ? fineScale : exploreScale;
        mutateGenome(childGenome, this.mutationRate, scale, this.weightClamp, this.rng);

        const childBrain = new NeuralNetwork(
          this.inputCount,
          this.hiddenCount,
          this.outputCount,
          {
            activation: this.activation,
            skipInit: true,
          }
        );
        childBrain.setGenome(childGenome);

        const { hue, color } = generateBirdColor(i, popSize);
        nextPop[i] = new Bird({
          id: i + 1,
          brain: childBrain,
          hue,
          color,
          isElite: false,
          isHallOfFame: false,
        });
      }

      this.generation += 1;
      this.population = nextPop;

      return {
        generation: this.generation,
        stats,
        population: nextPop,
        hallOfFame: this.hallOfFame,
      };
    }

    /**
     * Headlessly simulates the remainder of the current generation up to maxFrames,
     * evolves the next generation, and resets the world for the new flock.
     * @param {Object} world - GameWorld instance
     * @param {Object} [options={}]
     * @returns {{ steps: number, capped: boolean, evolutionResult: Object }}
     */
    fastForwardGeneration(world, options = {}) {
      if (!world || typeof world.step !== 'function' || typeof world.resetRound !== 'function') {
        throw new TypeError('fastForwardGeneration requires a valid GameWorld instance');
      }

      const opts = options && typeof options === 'object' ? options : {};
      const maxFrames = Number.isFinite(opts.maxFrames) && opts.maxFrames > 0
        ? Math.floor(opts.maxFrames)
        : this.fastForwardMaxFrames;

      let steps = 0;
      let res = { allDead: world.aliveCount === 0 };

      while (!res.allDead && steps < maxFrames) {
        res = world.step({ headless: true });
        steps += 1;
      }

      const capped = !res.allDead;
      const evolutionResult = this.evolve(world.birds, {
        config: world.config,
        capped,
      });
      world.resetRound(this.population);

      return {
        steps,
        capped,
        evolutionResult,
      };
    }

    /**
     * Returns an independent clone of the Hall-of-Fame champion brain (or best available).
     * @returns {NeuralNetwork|null}
     */
    getChampionBrain() {
      if (this.hallOfFame && this.hallOfFame.brain) {
        return this.hallOfFame.brain.clone();
      }
      if (this.population.length > 0 && this.population[0] && this.population[0].brain) {
        return this.population[0].brain.clone();
      }
      return null;
    }
  }

  const exportsObj = {
    GA_DEFAULTS,
    computeFitness,
    crossoverGenomes,
    mutateGenome,
    selectParentWeighted,
    generateBirdColor,
    GeneticEvolution,
  };

  if (isNode) {
    module.exports = exportsObj;
  } else {
    root.NeuroFlappy = root.NeuroFlappy || {};
    Object.assign(root.NeuroFlappy, exportsObj);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
