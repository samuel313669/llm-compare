(function (root) {
  'use strict';

  const NS = root.FlappyNeuroLab || (root.FlappyNeuroLab = {});

  const INPUT_SIZE = 5;
  const HIDDEN_SIZE = 6;
  const OUTPUT_SIZE = 1;
  const TOTAL_GENES = INPUT_SIZE * HIDDEN_SIZE + HIDDEN_SIZE + HIDDEN_SIZE * OUTPUT_SIZE + OUTPUT_SIZE; // 43

  const DEFAULT_GA_CONFIG = Object.freeze({
    populationSize: 100,
    elitismRate: 0.08, // 8% -> 8 elites preserved verbatim (within 5%-10%)
    mutationRate: 0.12, // per-gene mutation probability
    mutationScale: 0.35, // Gaussian std dev for micro-mutation
    bigJumpChance: 0.08, // occasional larger step inside a mutation to escape plateaus
    crossoverBlendChance: 0.35, // continuous blend vs uniform gene pick
    weightBound: 5.0,
    selectionPower: 1.8, // fitness weighting exponent for roulette selection
    explorerRatio: 0.10, // small fraction of offspring with elevated mutation for diversity
    preserveBestEverSlot: true, // keep an unmutated copy of all-time best in the elite pool
  });

  function clamp(value, min, max) {
    return value < min ? min : (value > max ? max : value);
  }

  function sigmoid(x) {
    if (x > 40) return 1;
    if (x < -40) return 0;
    return 1 / (1 + Math.exp(-x));
  }

  function createRng(seed) {
    if (seed === undefined || seed === null) {
      return Math.random;
    }
    let s = seed >>> 0;
    return function mulberry32() {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createGaussian(rng) {
    let spare = null;
    return function nextGaussian() {
      if (spare !== null) {
        const val = spare;
        spare = null;
        return val;
      }
      let u = 0;
      let v = 0;
      while (u <= 1e-12) u = rng();
      v = rng();
      const mag = Math.sqrt(-2.0 * Math.log(u));
      const z0 = mag * Math.cos(2.0 * Math.PI * v);
      spare = mag * Math.sin(2.0 * Math.PI * v);
      return z0;
    };
  }

  /**
   * Pure hand-written feedforward MLP: 5 -> 6 (tanh) -> 1 (sigmoid).
   * Flap triggers when output > 0.5.
   */
  class NeuralNetwork {
    constructor(rng, weightBound) {
      const rand = rng || Math.random;
      const gauss = createGaussian(rand);
      this.weightBound = weightBound || DEFAULT_GA_CONFIG.weightBound;

      this.inputSize = INPUT_SIZE;
      this.hiddenSize = HIDDEN_SIZE;
      this.outputSize = OUTPUT_SIZE;

      // Parameters (43 total genes)
      this.wIH = new Float64Array(INPUT_SIZE * HIDDEN_SIZE); // index: h * INPUT_SIZE + i
      this.bH = new Float64Array(HIDDEN_SIZE);
      this.wHO = new Float64Array(HIDDEN_SIZE);
      this.bO = 0;

      // Live activation caches for topology visualization
      this.lastInputs = new Float64Array(INPUT_SIZE);
      this.lastHidden = new Float64Array(HIDDEN_SIZE);
      this.lastOutput = 0.5;
      this.lastFlap = false;

      if (rng !== false) {
        this.randomize(gauss);
      }
    }

    randomize(gauss) {
      const g = gauss || createGaussian(Math.random);
      // Xavier-scaled Gaussian init so hidden tanh sits in responsive active range
      const ihScale = Math.sqrt(2 / (INPUT_SIZE + HIDDEN_SIZE)) * 2.1; // ~0.90
      const hoScale = Math.sqrt(2 / (HIDDEN_SIZE + OUTPUT_SIZE)) * 1.8; // ~0.96
      const b = this.weightBound;

      for (let i = 0; i < this.wIH.length; i++) {
        this.wIH[i] = clamp(g() * ihScale, -b, b);
      }
      for (let h = 0; h < this.bH.length; h++) {
        this.bH[h] = clamp(g() * 0.45, -b, b);
      }
      for (let h = 0; h < this.wHO.length; h++) {
        this.wHO[h] = clamp(g() * hoScale, -b, b);
      }
      this.bO = clamp(g() * 0.45, -b, b);
    }

    predict(inputs) {
      const lastIn = this.lastInputs;
      const x0 = inputs[0];
      const x1 = inputs[1];
      const x2 = inputs[2];
      const x3 = inputs[3];
      const x4 = inputs[4];
      lastIn[0] = x0;
      lastIn[1] = x1;
      lastIn[2] = x2;
      lastIn[3] = x3;
      lastIn[4] = x4;

      const wIH = this.wIH;
      const bH = this.bH;
      const lastH = this.lastHidden;
      const wHO = this.wHO;

      let outSum = this.bO;
      for (let h = 0; h < HIDDEN_SIZE; h++) {
        const offset = h * INPUT_SIZE;
        const z =
          wIH[offset] * x0 +
          wIH[offset + 1] * x1 +
          wIH[offset + 2] * x2 +
          wIH[offset + 3] * x3 +
          wIH[offset + 4] * x4 +
          bH[h];
        const act = Math.tanh(z);
        lastH[h] = act;
        outSum += wHO[h] * act;
      }

      const out = sigmoid(outSum);
      this.lastOutput = out;
      this.lastFlap = out > 0.5;
      return out;
    }

    shouldFlap(inputs) {
      return this.predict(inputs) > 0.5;
    }

    clone() {
      const copy = new NeuralNetwork(false, this.weightBound);
      copy.wIH.set(this.wIH);
      copy.bH.set(this.bH);
      copy.wHO.set(this.wHO);
      copy.bO = this.bO;
      copy.lastInputs.set(this.lastInputs);
      copy.lastHidden.set(this.lastHidden);
      copy.lastOutput = this.lastOutput;
      copy.lastFlap = this.lastFlap;
      return copy;
    }

    getGenes() {
      const genes = new Float64Array(TOTAL_GENES);
      let idx = 0;
      genes.set(this.wIH, idx);
      idx += this.wIH.length;
      genes.set(this.bH, idx);
      idx += this.bH.length;
      genes.set(this.wHO, idx);
      idx += this.wHO.length;
      genes[idx] = this.bO;
      return genes;
    }

    setGenes(genes) {
      if (!genes || genes.length !== TOTAL_GENES) {
        throw new Error('Expected genome length ' + TOTAL_GENES + ', got ' + (genes ? genes.length : 0));
      }
      const b = this.weightBound;
      let idx = 0;
      for (let i = 0; i < this.wIH.length; i++, idx++) {
        this.wIH[i] = clamp(genes[idx], -b, b);
      }
      for (let h = 0; h < this.bH.length; h++, idx++) {
        this.bH[h] = clamp(genes[idx], -b, b);
      }
      for (let h = 0; h < this.wHO.length; h++, idx++) {
        this.wHO[h] = clamp(genes[idx], -b, b);
      }
      this.bO = clamp(genes[idx], -b, b);
    }

    serialize() {
      return {
        layers: [INPUT_SIZE, HIDDEN_SIZE, OUTPUT_SIZE],
        weightBound: this.weightBound,
        genes: Array.from(this.getGenes()),
      };
    }

    static deserialize(data) {
      const nn = new NeuralNetwork(false, data && data.weightBound ? data.weightBound : DEFAULT_GA_CONFIG.weightBound);
      nn.setGenes(data.genes);
      return nn;
    }

    /**
     * Plain snapshot for UI visualization without exposing mutable typed arrays.
     */
    getTopologySnapshot() {
      return {
        layers: [INPUT_SIZE, HIDDEN_SIZE, OUTPUT_SIZE],
        inputs: Array.from(this.lastInputs),
        hidden: Array.from(this.lastHidden),
        output: this.lastOutput,
        flap: this.lastFlap,
        wIH: Array.from(this.wIH),
        bH: Array.from(this.bH),
        wHO: Array.from(this.wHO),
        bO: this.bO,
        weightBound: this.weightBound,
      };
    }
  }

  /**
   * Fitness-weighted Genetic Algorithm with strict elitism, crossover, and Gaussian mutation.
   */
  class GeneticPopulation {
    constructor(options) {
      const opts = Object.assign({}, DEFAULT_GA_CONFIG, options || {});
      this.populationSize = Math.max(10, Math.round(opts.populationSize));
      this.elitismRate = clamp(opts.elitismRate, 0.05, 0.10);
      this.eliteCount = Math.max(1, Math.round(this.populationSize * this.elitismRate));
      this.mutationRate = clamp(opts.mutationRate, 0.005, 0.8);
      this.mutationScale = Math.max(0.01, opts.mutationScale);
      this.bigJumpChance = clamp(opts.bigJumpChance, 0, 0.5);
      this.crossoverBlendChance = clamp(opts.crossoverBlendChance, 0, 1);
      this.weightBound = Math.max(1.0, opts.weightBound);
      this.selectionPower = Math.max(0.5, opts.selectionPower);
      this.explorerRatio = clamp(opts.explorerRatio, 0, 0.35);
      this.preserveBestEverSlot = Boolean(opts.preserveBestEverSlot);

      this.rng = opts.rng || createRng(opts.seed);
      this.gauss = createGaussian(this.rng);

      this.generation = 1;
      this.stagnationCount = 0;
      this.genomes = [];
      this.history = [];
      this.bestEver = null;

      this.initRandomPopulation();
    }

    initRandomPopulation() {
      this.generation = 1;
      this.stagnationCount = 0;
      this.history = [];
      this.bestEver = null;
      this.genomes = [];
      for (let i = 0; i < this.populationSize; i++) {
        const nn = new NeuralNetwork(false, this.weightBound);
        nn.randomize(this.gauss);
        this.genomes.push(nn);
      }
      return this.genomes;
    }

    setMutationRate(rate) {
      this.mutationRate = clamp(Number(rate), 0.005, 0.8);
      return this.mutationRate;
    }

    _buildSelectionWeights(sortedEntries) {
      const n = sortedEntries.length;
      const minFit = sortedEntries[n - 1].fitness;
      const shift = minFit < 0 ? -minFit : 0;
      const weights = new Float64Array(n);
      let total = 0;
      for (let i = 0; i < n; i++) {
        const shifted = Math.max(0, sortedEntries[i].fitness + shift) + 1e-3;
        const w = Math.pow(shifted, this.selectionPower);
        weights[i] = w;
        total += w;
      }
      return { weights, total };
    }

    _pickParent(sortedEntries, weights, total) {
      let r = this.rng() * total;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i];
        if (r <= 0) return sortedEntries[i].brain;
      }
      return sortedEntries[0].brain;
    }

    _crossoverAndMutate(parentA, parentB, mutRate, mutScale) {
      const genesA = parentA.getGenes();
      const genesB = parentB.getGenes();
      const childGenes = new Float64Array(TOTAL_GENES);
      const b = this.weightBound;
      const rng = this.rng;
      const gauss = this.gauss;

      for (let i = 0; i < TOTAL_GENES; i++) {
        let val;
        if (rng() < this.crossoverBlendChance) {
          const alpha = rng();
          val = genesA[i] * alpha + genesB[i] * (1 - alpha);
        } else {
          val = rng() < 0.5 ? genesA[i] : genesB[i];
        }

        if (rng() < mutRate) {
          const stepScale = rng() < this.bigJumpChance ? mutScale * 2.1 : mutScale;
          val += gauss() * stepScale;
        }
        childGenes[i] = clamp(val, -b, b);
      }

      const child = new NeuralNetwork(false, this.weightBound);
      child.setGenes(childGenes);
      return child;
    }

    /**
     * Evaluate one finished generation and produce the next generation.
     * entries: Array<{ brain: NeuralNetwork, fitness: number, score: number, frames: number }>
     */
    evolve(entries) {
      if (!entries || entries.length === 0) {
        throw new Error('Cannot evolve an empty generation');
      }

      const sorted = entries
        .map((e) => ({
          brain: e.brain,
          fitness: Number.isFinite(e.fitness) ? e.fitness : 0,
          score: Number.isFinite(e.score) ? e.score : 0,
          frames: Number.isFinite(e.frames) ? e.frames : 0,
        }))
        .sort((a, b) => {
          if (b.fitness !== a.fitness) return b.fitness - a.fitness;
          if (b.score !== a.score) return b.score - a.score;
          return b.frames - a.frames;
        });

      const genBest = sorted[0];
      let sumScore = 0;
      let sumFrames = 0;
      let sumFitness = 0;
      for (let i = 0; i < sorted.length; i++) {
        sumScore += sorted[i].score;
        sumFrames += sorted[i].frames;
        sumFitness += sorted[i].fitness;
      }

      const avgScore = sumScore / sorted.length;
      const avgFrames = sumFrames / sorted.length;
      const avgFitness = sumFitness / sorted.length;

      const prevBestScore = this.bestEver ? this.bestEver.score : -1;
      const prevBestFitness = this.bestEver ? this.bestEver.fitness : -Infinity;
      const improved =
        !this.bestEver ||
        genBest.score > prevBestScore ||
        (genBest.score === prevBestScore && genBest.fitness > prevBestFitness);

      const currentGen = this.generation;
      if (improved) {
        this.bestEver = {
          brain: genBest.brain.clone(),
          score: genBest.score,
          fitness: genBest.fitness,
          frames: genBest.frames,
          generation: currentGen,
        };
        this.stagnationCount = 0;
      } else {
        this.stagnationCount += 1;
      }

      const stats = {
        generation: currentGen,
        maxScore: genBest.score,
        avgScore: avgScore,
        maxFrames: genBest.frames,
        avgFrames: avgFrames,
        maxFitness: genBest.fitness,
        avgFitness: avgFitness,
        bestEverScore: this.bestEver.score,
        eliteCount: this.eliteCount,
        mutationRate: this.mutationRate,
      };
      this.history.push(stats);

      // Build next generation
      const nextGenomes = [];
      const eliteCount = Math.min(this.eliteCount, this.populationSize);
      const keepBestEverInPool =
        this.preserveBestEverSlot &&
        this.bestEver &&
        eliteCount >= 2 &&
        (genBest.score < this.bestEver.score || genBest.fitness < this.bestEver.fitness);

      const genEliteSlots = keepBestEverInPool ? eliteCount - 1 : eliteCount;
      for (let i = 0; i < genEliteSlots; i++) {
        nextGenomes.push(sorted[i % sorted.length].brain.clone());
      }
      if (keepBestEverInPool) {
        // Reserve one elite slot for the all-time champion so noisy pipes cannot erase learned flight
        nextGenomes.push(this.bestEver.brain.clone());
      }

      // Pool for parent selection: top half + fitness weighting keeps high signal
      const poolSize = Math.max(eliteCount, Math.min(sorted.length, Math.ceil(sorted.length * 0.65)));
      const parentPool = sorted.slice(0, poolSize);
      const { weights, total } = this._buildSelectionWeights(parentPool);

      // Gentle exploration boost only if stuck in a plateau for several generations
      const plateauBoost = this.stagnationCount >= 4 ? Math.min(1.65, 1 + (this.stagnationCount - 3) * 0.15) : 1.0;
      const normalMutRate = clamp(this.mutationRate * plateauBoost, 0.005, 0.75);
      const normalMutScale = this.mutationScale * (plateauBoost > 1 ? 1.15 : 1.0);
      const explorerCount = Math.floor((this.populationSize - eliteCount) * this.explorerRatio);

      while (nextGenomes.length < this.populationSize) {
        const isExplorer = nextGenomes.length >= this.populationSize - explorerCount;
        const parentA = this._pickParent(parentPool, weights, total);
        let parentB = this._pickParent(parentPool, weights, total);
        if (parentB === parentA && parentPool.length > 1) {
          parentB = this._pickParent(parentPool, weights, total);
        }

        const mutRate = isExplorer ? clamp(normalMutRate * 1.9, 0.05, 0.8) : normalMutRate;
        const mutScale = isExplorer ? normalMutScale * 1.65 : normalMutScale;
        nextGenomes.push(this._crossoverAndMutate(parentA, parentB, mutRate, mutScale));
      }

      this.genomes = nextGenomes;
      this.generation += 1;

      return {
        stats,
        genomes: this.genomes,
        eliteCount,
        nextGeneration: this.generation,
      };
    }

    getBestEverBrain() {
      return this.bestEver ? this.bestEver.brain.clone() : (this.genomes[0] ? this.genomes[0].clone() : null);
    }

    getHistory() {
      return this.history.slice();
    }
  }

  NS.NEURAL_CONSTANTS = Object.freeze({
    INPUT_SIZE,
    HIDDEN_SIZE,
    OUTPUT_SIZE,
    TOTAL_GENES,
    INPUT_LABELS: Object.freeze([
      '小鸟 Y 高度',
      '垂直速度 Vy',
      '管道水平距离',
      '上缺口 Y',
      '下缺口 Y',
    ]),
    DEFAULT_GA_CONFIG,
  });

  NS.createRng = createRng;
  NS.sigmoid = sigmoid;
  NS.NeuralNetwork = NeuralNetwork;
  NS.GeneticPopulation = GeneticPopulation;
})(typeof globalThis !== 'undefined' ? globalThis : window);
