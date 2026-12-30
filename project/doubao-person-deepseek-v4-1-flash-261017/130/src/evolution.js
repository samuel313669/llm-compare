/* =====================================================================
 * TetriEvo AI — Stage 3: Online genetic evolution engine (Population = 9)
 * Elitism (top 3) + tournament selection + uniform crossover + Gaussian mutation.
 * Pure logic (no DOM / no timers). Depends on TE from engine.js + ai.js.
 * ===================================================================== */
(function (global) {
  'use strict';
  var TE = global.TetriEvo || (global.TetriEvo = {});
  var GENE_KEYS = ['wH', 'wL', 'wHoles', 'wB'];

  // Exploration bounds for random founders & clamping (match slider ranges).
  var GENE_BOUNDS = {
    wH: [-1.0, 0.5],
    wL: [0.0, 2.0],
    wHoles: [-1.0, 1.0],
    wB: [-1.0, 1.0]
  };
  // "Random chaos" founder sampling space: signs of height / hole / bumpiness
  // genes are random, so many founders actively reward stacking height,
  // digging holes or rugged terrain; line reward is kept non-negative.
  var FOUNDER_RANGE = {
    wH: [-0.8, 0.5],
    wL: [0.02, 0.95],
    wHoles: [-0.5, 0.55],
    wB: [-0.4, 0.45]
  };

  function clampGene(key, v) {
    var b = GENE_BOUNDS[key];
    if (!isFinite(v)) return 0;
    return v < b[0] ? b[0] : (v > b[1] ? b[1] : v);
  }

  function EvolutionArena(opts) {
    opts = opts || {};
    this.popSize = 9;
    this.eliteCount = 3;
    this.capLines = opts.capLines || 100;
    this.baseSeed = opts.baseSeed == null ? 20261224 : opts.baseSeed;
    this.rngSeed = opts.rngSeed == null ? 987654321 : opts.rngSeed;
    this.reset();
  }

  EvolutionArena.prototype.reset = function () {
    this.rng = TE.mulberry32(this.rngSeed);
    this.gen = 0;
    this.history = [];
    this.bestEver = null;
    this.lastSummary = null;
    this.lastSigma = 0;
    this.population = [];
    for (var i = 0; i < this.popSize; i++) {
      this.population.push({ genes: this.randomFounderGenes(), elite: false, parents: null });
    }
    this.startGeneration();
  };

  EvolutionArena.prototype.randomFounderGenes = function () {
    var g = {};
    for (var k = 0; k < GENE_KEYS.length; k++) {
      var key = GENE_KEYS[k], r = FOUNDER_RANGE[key];
      g[key] = clampGene(key, r[0] + this.rng() * (r[1] - r[0]));
    }
    return g;
  };

  EvolutionArena.prototype.randomUniformGene = function () {
    var g = {};
    for (var k = 0; k < GENE_KEYS.length; k++) {
      var key = GENE_KEYS[k], r = GENE_BOUNDS[key];
      g[key] = r[0] + this.rng() * (r[1] - r[0]);
    }
    return g;
  };

  EvolutionArena.prototype.genSeed = function (gen) {
    // Deterministic, well-mixed per-generation seed shared fairly by all 9 individuals.
    return (Math.imul(this.baseSeed + gen * 2654435761, 2246822519) ^ (gen * 0x9E3779B1)) >>> 0;
  };

  EvolutionArena.prototype.startGeneration = function () {
    this.gen++;
    var seed = this.genSeed(this.gen);
    this.currentSeed = seed;
    var self = this;
    this.individuals = this.population.map(function (p, i) {
      var engine = new TE.TetrisEngine(seed);
      return {
        index: i,
        label: '#' + (i + 1),
        gen: self.gen,
        genes: { wH: p.genes.wH, wL: p.genes.wL, wHoles: p.genes.wHoles, wB: p.genes.wB },
        elite: !!p.elite,
        parents: p.parents || null,
        engine: engine,
        alive: true,
        status: 'alive', // alive | capped | dead
        lines: 0,
        score: 0,
        pieces: 0,
        lastPlan: null
      };
    });
    this.genStartLines = 0;
  };

  /**
   * Advance one individual by exactly one AI-placed piece.
   * Returns the engine lock event (or null when nothing happened).
   */
  EvolutionArena.prototype.stepIndividual = function (ind) {
    if (!ind || !ind.alive) return null;
    var eng = ind.engine;
    if (eng.gameOver) {
      ind.status = 'dead'; ind.alive = false;
      ind.lines = eng.lines; ind.score = eng.score; ind.pieces = eng.pieces;
      return null;
    }
    var plans = TE.enumeratePlacements(eng, ind.genes, 3);
    if (!plans.length) {
      ind.status = 'dead'; ind.alive = false;
      eng.gameOver = true;
      return null;
    }
    ind.lastPlan = plans[0];
    var ev = TE.executePlan(eng, plans[0]);
    ind.lines = eng.lines;
    ind.score = eng.score;
    ind.pieces = eng.pieces;
    if (ev) ev.pieces = eng.pieces;
    if (eng.lines >= this.capLines) {
      // Fitness is capped at the per-generation line limit (a final Tetris may overshoot by ≤3 lines).
      ind.rawLines = eng.lines;
      ind.lines = this.capLines;
      ind.status = 'capped';
      ind.alive = false;
    } else if (eng.gameOver) {
      ind.status = 'dead';
      ind.alive = false;
    }
    return ev;
  };

  EvolutionArena.prototype.aliveCount = function () {
    var n = 0;
    for (var i = 0; i < this.individuals.length; i++) if (this.individuals[i].alive) n++;
    return n;
  };

  EvolutionArena.prototype.allDone = function () {
    return this.aliveCount() === 0;
  };

  EvolutionArena.prototype.rankIndividuals = function (list) {
    return (list || this.individuals).slice().sort(function (a, b) {
      if (b.lines !== a.lines) return b.lines - a.lines;
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    });
  };

  EvolutionArena.prototype.gaussian = function () {
    var u = 0, v = 0;
    while (u === 0) u = this.rng();
    while (v === 0) v = this.rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  EvolutionArena.prototype.tournament = function (ranked, size) {
    var k = size || 3;
    var best = null;
    for (var i = 0; i < k; i++) {
      var pick = ranked[Math.floor(this.rng() * ranked.length)];
      if (!best || pick.lines > best.lines || (pick.lines === best.lines && pick.score > best.score)) best = pick;
    }
    return best;
  };

  EvolutionArena.prototype.crossover = function (g1, g2) {
    var child = {};
    for (var k = 0; k < GENE_KEYS.length; k++) {
      var key = GENE_KEYS[k];
      var r = this.rng();
      if (r < 0.42) child[key] = g1[key];
      else if (r < 0.84) child[key] = g2[key];
      else child[key] = (g1[key] + g2[key]) / 2;
    }
    return child;
  };

  EvolutionArena.prototype.mutate = function (genes, sigma) {
    for (var k = 0; k < GENE_KEYS.length; k++) {
      var key = GENE_KEYS[k];
      if (this.rng() < 0.70) {
        genes[key] = clampGene(key, genes[key] + this.gaussian() * sigma);
      }
    }
    return genes;
  };

  EvolutionArena.prototype.evolve = function () {
    var ranked = this.rankIndividuals();
    var nextPop = [];
    var i, key, j;
    // 1) Elitism: copy top 3 gene sets verbatim.
    for (i = 0; i < this.eliteCount; i++) {
      var eg = {};
      for (j = 0; j < GENE_KEYS.length; j++) { key = GENE_KEYS[j]; eg[key] = ranked[i].genes[key]; }
      nextPop.push({ genes: eg, elite: true, parents: [ranked[i].index, ranked[i].index] });
    }
    // 2) Offspring: tournament → uniform/blend crossover → Gaussian mutation.
    var sigma = Math.max(0.016, 0.13 * Math.pow(0.84, this.gen - 1));
    this.lastSigma = sigma;
    while (nextPop.length < this.popSize) {
      var p1 = this.tournament(ranked, 3);
      var p2 = this.tournament(ranked, 3);
      var child = this.crossover(p1.genes, p2.genes);
      this.mutate(child, sigma);
      for (j = 0; j < GENE_KEYS.length; j++) { key = GENE_KEYS[j]; child[key] = clampGene(key, child[key]); }
      nextPop.push({ genes: child, elite: false, parents: [p1.index, p2.index] });
    }
    this.population = nextPop;
  };

  EvolutionArena.prototype.finishGeneration = function () {
    var inds = this.individuals;
    var n = inds.length;
    var sumLines = 0, sumScore = 0, maxLines = 0, maxScore = 0;
    var gSum = { wH: 0, wL: 0, wHoles: 0, wB: 0 };
    var i, j;
    for (i = 0; i < n; i++) {
      var ind = inds[i];
      sumLines += ind.lines;
      sumScore += ind.score;
      if (ind.lines > maxLines) maxLines = ind.lines;
      if (ind.score > maxScore) maxScore = ind.score;
      for (j = 0; j < GENE_KEYS.length; j++) gSum[GENE_KEYS[j]] += ind.genes[GENE_KEYS[j]];
    }
    var avgGenes = {};
    for (j = 0; j < GENE_KEYS.length; j++) avgGenes[GENE_KEYS[j]] = gSum[GENE_KEYS[j]] / n;
    var ranked = this.rankIndividuals();
    var best = ranked[0];
    var bestGenes = { wH: best.genes.wH, wL: best.genes.wL, wHoles: best.genes.wHoles, wB: best.genes.wB };
    var entry = {
      gen: this.gen,
      avgLines: sumLines / n,
      maxLines: maxLines,
      avgScore: sumScore / n,
      maxScore: maxScore,
      avgGenes: avgGenes,
      bestGenes: bestGenes,
      bestIndex: best.index,
      bestPieces: best.pieces,
      seed: this.currentSeed,
      sigma: this.lastSigma
    };
    this.history.push(entry);
    this.lastSummary = entry;
    if (!this.bestEver || best.lines > this.bestEver.lines || (best.lines === this.bestEver.lines && best.score > this.bestEver.score)) {
      this.bestEver = { gen: this.gen, lines: best.lines, score: best.score, genes: bestGenes, index: best.index };
    }
    this.evolve();
    this.startGeneration();
    return entry;
  };

  TE.EVOLUTION_GENE_KEYS = GENE_KEYS;
  TE.EVOLUTION_GENE_BOUNDS = GENE_BOUNDS;
  TE.EvolutionArena = EvolutionArena;

  if (typeof module !== 'undefined' && module.exports) module.exports = TE;
})(typeof globalThis !== 'undefined' ? globalThis : this);