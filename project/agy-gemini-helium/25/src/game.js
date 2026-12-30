(function (root) {
  'use strict';

  const NS = root.FlappyNeuroLab || (root.FlappyNeuroLab = {});
  const { NeuralNetwork, GeneticPopulation, createRng } = NS;

  const WORLD = Object.freeze({
    width: 520,
    height: 640,
    groundHeight: 82,
    playHeight: 558, // height - groundHeight
    birdX: 118,
    birdRadius: 13,
    pipeWidth: 68,
    pipeGap: 148,
    pipeSpacing: 265,
    firstPipeX: 415,
    pipeSpeed: 3.1,
    gravity: 0.37,
    jumpVelocity: -6.75,
    maxFallVelocity: 10.5,
    minGapTop: 64,
    maxGapBottom: 558 - 64,
    maxFeathers: 280,
    maxTrailPoints: 16,
    defaultSkipCapTicks: 4500,
    defaultFlapCooldown: 0,
  });

  function clamp(value, min, max) {
    return value < min ? min : (value > max ? max : value);
  }

  function birdHueColor(hue, alpha) {
    return 'hsla(' + hue + ', 86%, 62%, ' + alpha + ')';
  }

  function makeBird(id, brain, opts) {
    const options = opts || {};
    const hue = options.hue !== undefined ? options.hue : ((id * 137.508) % 360);
    return {
      id: id,
      brain: brain,
      x: WORLD.birdX,
      y: options.startY !== undefined ? options.startY : WORLD.playHeight * 0.46,
      vy: 0,
      angle: 0,
      wingPhase: (id * 0.7) % (Math.PI * 2),
      flapFlash: 0,
      flapCooldown: 0,
      alive: true,
      isLeader: false,
      isPlayer: Boolean(options.isPlayer),
      isRival: Boolean(options.isRival),
      hue: Math.round(hue),
      color: options.color || birdHueColor(Math.round(hue), 0.78),
      glowColor: options.glowColor || birdHueColor(Math.round(hue), 0.95),
      score: 0,
      frames: 0,
      fitness: 0,
      deathBonus: 0,
      trail: [],
      passedPipeIds: new Set(),
    };
  }

  function extractInputs(bird, pipe) {
    const gapTop = pipe ? pipe.gapTop : (WORLD.playHeight - WORLD.pipeGap) * 0.5;
    const gapBottom = pipe ? pipe.gapBottom : gapTop + WORLD.pipeGap;
    const dx = pipe ? (pipe.x + WORLD.pipeWidth - bird.x) : WORLD.width;
    return [
      clamp((bird.y / WORLD.playHeight) * 2 - 1, -1.2, 1.2),
      clamp(bird.vy / WORLD.maxFallVelocity, -1, 1),
      clamp((dx / (WORLD.pipeSpacing + WORLD.pipeWidth)) * 2 - 1, -1, 1.4),
      (gapTop / WORLD.playHeight) * 2 - 1,
      (gapBottom / WORLD.playHeight) * 2 - 1,
    ];
  }

  class FlappySimulation {
    constructor(options) {
      const opts = options || {};
      this.populationSize = opts.populationSize || 100;
      this.elitismRate = opts.elitismRate !== undefined ? opts.elitismRate : 0.08;
      this.mutationRate = opts.mutationRate !== undefined ? opts.mutationRate : 0.12;
      this.flapCooldownTicks = opts.flapCooldownTicks !== undefined ? opts.flapCooldownTicks : WORLD.defaultFlapCooldown;
      this.seed = opts.seed !== undefined ? opts.seed : null;
      this.pipeRng = createRng(this.seed !== null ? (this.seed ^ 0x9E3779B9) : null);
      this.fxRng = createRng(this.seed !== null ? (this.seed ^ 0x85EBCA6B) : null);

      this.population = new GeneticPopulation({
        populationSize: this.populationSize,
        elitismRate: this.elitismRate,
        mutationRate: this.mutationRate,
        rng: createRng(this.seed),
      });

      this.mode = 'training'; // 'training' | 'solo' | 'challenge'
      this.challengeState = 'ready'; // 'ready' | 'playing' | 'ended'
      this.challengeResult = null;
      this.soloRestartTimer = 0;

      // Active run state
      this.birds = [];
      this.pipes = [];
      this.nextPipeId = 1;
      this.feathers = [];
      this.popups = [];
      this.frameCount = 0;
      this.groundOffset = 0;
      this.cloudOffset = 0;
      this.flashAlpha = 0;
      this.currentScore = 0;
      this.aliveCount = this.populationSize;
      this.leaderBird = null;
      this.playerBird = null;
      this.rivalBird = null;
      this.pendingEvents = []; // for audio/UI feedback: { type, value }
      this.pausedTrainingState = null;

      // Run-level tracking
      this.lastToast = null;
      this.bestEverScore = 0;
      this.bestEverGen = 1;
      this.showSightlines = true;

      this._startTrainingGeneration(false);
    }

    _emit(type, value) {
      this.pendingEvents.push({ type: type, value: value });
    }

    consumeEvents() {
      if (this.pendingEvents.length === 0) return [];
      const evs = this.pendingEvents;
      this.pendingEvents = [];
      return evs;
    }

    setToast(text, kind) {
      this.lastToast = { text: text, kind: kind || 'info', ttl: 180 };
    }

    setShowSightlines(show) {
      this.showSightlines = Boolean(show);
    }

    setMutationRate(rate) {
      this.mutationRate = this.population.setMutationRate(rate);
      return this.mutationRate;
    }

    _randomGapTop(prevGapTop) {
      const maxTop = WORLD.maxGapBottom - WORLD.pipeGap;
      const minTop = WORLD.minGapTop;
      if (typeof prevGapTop === 'number' && this.pipeRng() < 0.72) {
        // Keep consecutive gaps varied yet fair and readable
        const delta = (this.pipeRng() * 2 - 1) * 185;
        return clamp(prevGapTop + delta, minTop, maxTop);
      }
      return minTop + this.pipeRng() * (maxTop - minTop);
    }

    _spawnPipe(x) {
      const prev = this.pipes.length > 0 ? this.pipes[this.pipes.length - 1] : null;
      const gapTop = Math.round(this._randomGapTop(prev ? prev.gapTop : null));
      const pipe = {
        id: this.nextPipeId++,
        x: x,
        gapTop: gapTop,
        gapBottom: gapTop + WORLD.pipeGap,
        passedByLeader: false,
        passedByPlayer: false,
      };
      this.pipes.push(pipe);
      return pipe;
    }

    _resetPipes() {
      this.pipes = [];
      this.nextPipeId = 1;
      let x = WORLD.firstPipeX;
      while (x < WORLD.width + WORLD.pipeSpacing) {
        this._spawnPipe(x);
        x += WORLD.pipeSpacing;
      }
    }

    _startTrainingGeneration(keepFeathers) {
      this._resetPipes();
      this.frameCount = 0;
      this.currentScore = 0;
      this.flashAlpha = 0;
      this.popups = [];
      if (!keepFeathers) {
        this.feathers = [];
      }

      const genomes = this.population.genomes;
      this.birds = new Array(genomes.length);
      for (let i = 0; i < genomes.length; i++) {
        // Spread colors evenly across vibrant hues; elites get warm gold-tinted distinct glow
        const hue = Math.round((i / genomes.length) * 330 + 18) % 360;
        const b = makeBird(i, genomes[i], {
          hue: hue,
          color: birdHueColor(hue, 0.70),
          glowColor: birdHueColor(hue, 0.92),
          startY: WORLD.playHeight * 0.46,
        });
        this.birds[i] = b;
      }
      this.aliveCount = this.birds.length;
      this.playerBird = null;
      this.rivalBird = null;
      this.leaderBird = this.birds[0] || null;
      if (this.leaderBird) {
        this.leaderBird.isLeader = true;
        // Pre-warm inputs for frame 0 neural visualization
        this.leaderBird.brain.predict(extractInputs(this.leaderBird, this._getNextPipe(this.leaderBird.x)));
      }
    }

    _saveTrainingState() {
      if (this.mode !== 'training' || this.pausedTrainingState) return;
      this.pausedTrainingState = {
        birds: this.birds,
        pipes: this.pipes,
        nextPipeId: this.nextPipeId,
        feathers: this.feathers,
        popups: this.popups,
        frameCount: this.frameCount,
        currentScore: this.currentScore,
        aliveCount: this.aliveCount,
        leaderBird: this.leaderBird,
        groundOffset: this.groundOffset,
        cloudOffset: this.cloudOffset,
        flashAlpha: this.flashAlpha,
      };
    }

    _restoreTrainingState() {
      const saved = this.pausedTrainingState;
      this.pausedTrainingState = null;
      if (!saved) {
        this._startTrainingGeneration(false);
        return;
      }
      this.birds = saved.birds;
      this.pipes = saved.pipes;
      this.nextPipeId = saved.nextPipeId;
      this.feathers = saved.feathers;
      this.popups = saved.popups;
      this.frameCount = saved.frameCount;
      this.currentScore = saved.currentScore;
      this.aliveCount = saved.aliveCount;
      this.leaderBird = saved.leaderBird;
      this.playerBird = null;
      this.rivalBird = null;
      this.groundOffset = saved.groundOffset;
      this.cloudOffset = saved.cloudOffset;
      this.flashAlpha = saved.flashAlpha;
      this.challengeResult = null;
    }

    _pickShowcaseBrain() {
      if (this.population.bestEver && this.population.bestEver.brain) {
        return {
          brain: this.population.bestEver.brain.clone(),
          label: '历史冠军大脑 (第 ' + this.population.bestEver.generation + ' 代)',
        };
      }
      const leader = this.leaderBird || (this.pausedTrainingState && this.pausedTrainingState.leaderBird);
      if (leader && leader.brain) {
        return {
          brain: leader.brain.clone(),
          label: '当前领头鸟大脑 (第 ' + this.population.generation + ' 代)',
        };
      }
      return {
        brain: this.population.genomes[0].clone(),
        label: '随机初始大脑 (第 1 代)',
      };
    }

    enterTrainingMode() {
      if (this.mode === 'training') return;
      this.mode = 'training';
      this.challengeState = 'ready';
      this.challengeResult = null;
      this.soloRestartTimer = 0;
      this._restoreTrainingState();
      this.setToast('已返回百鸟训练模式', 'info');
    }

    enterSoloBestMode() {
      if (this.mode === 'solo') {
        this.enterTrainingMode();
        return 'training';
      }
      if (this.mode === 'training') {
        this._saveTrainingState();
      }
      this.mode = 'solo';
      this.challengeResult = null;
      this._startSoloRun();
      this.setToast('冠军独飞模式：正在演示当前最强 AI', 'info');
      return 'solo';
    }

    _startSoloRun() {
      const picked = this._pickShowcaseBrain();
      this.showcaseLabel = picked.label;
      this._resetPipes();
      this.feathers = [];
      this.popups = [];
      this.frameCount = 0;
      this.currentScore = 0;
      this.flashAlpha = 0;
      this.soloRestartTimer = 0;

      const champ = makeBird(0, picked.brain, {
        hue: 45,
        color: '#facc15',
        glowColor: '#ef4444',
        startY: WORLD.playHeight * 0.46,
      });
      champ.isLeader = true;
      this.birds = [champ];
      this.leaderBird = champ;
      this.playerBird = null;
      this.rivalBird = null;
      this.aliveCount = 1;
      champ.brain.predict(extractInputs(champ, this._getNextPipe(champ.x)));
    }

    enterChallengeMode() {
      if (this.mode === 'challenge') {
        this.enterTrainingMode();
        return 'training';
      }
      if (this.mode === 'training') {
        this._saveTrainingState();
      }
      this.mode = 'challenge';
      this.restartChallenge();
      return 'challenge';
    }

    restartChallenge() {
      const picked = this._pickShowcaseBrain();
      this.showcaseLabel = picked.label;
      this._resetPipes();
      this.feathers = [];
      this.popups = [];
      this.frameCount = 0;
      this.currentScore = 0;
      this.flashAlpha = 0;
      this.challengeState = 'ready';
      this.challengeResult = null;

      const player = makeBird(1001, null, {
        isPlayer: true,
        hue: 192,
        color: '#38bdf8',
        glowColor: '#e0f2fe',
        startY: WORLD.playHeight * 0.46,
      });
      const rival = makeBird(1002, picked.brain, {
        isRival: true,
        hue: 44,
        color: 'rgba(250, 204, 21, 0.85)',
        glowColor: '#ef4444',
        startY: WORLD.playHeight * 0.46,
      });
      rival.isLeader = true;

      this.playerBird = player;
      this.rivalBird = rival;
      this.leaderBird = rival;
      this.birds = [rival, player];
      this.aliveCount = 2;
      rival.brain.predict(extractInputs(rival, this._getNextPipe(rival.x)));
    }

    playerFlap() {
      if (this.mode !== 'challenge' || !this.playerBird) return false;
      if (this.challengeState === 'ready') {
        this.challengeState = 'playing';
      }
      if (this.challengeState !== 'playing' || !this.playerBird.alive) return false;
      this.playerBird.vy = WORLD.jumpVelocity;
      this.playerBird.flapFlash = 1.0;
      this._emit('flap', 'player');
      return true;
    }

    reset() {
      if (this.seed !== null) {
        this.pipeRng = createRng(this.seed ^ 0x9E3779B9);
        this.fxRng = createRng(this.seed ^ 0x85EBCA6B);
        this.population = new GeneticPopulation({
          populationSize: this.populationSize,
          elitismRate: this.elitismRate,
          mutationRate: this.mutationRate,
          rng: createRng(this.seed),
        });
      } else {
        this.population.initRandomPopulation();
      }
      this.mode = 'training';
      this.challengeState = 'ready';
      this.challengeResult = null;
      this.pausedTrainingState = null;
      this.soloRestartTimer = 0;
      this.bestEverScore = 0;
      this.bestEverGen = 1;
      this.groundOffset = 0;
      this.cloudOffset = 0;
      this._startTrainingGeneration(false);
      this.setToast('已重置，从第 1 代重新进化', 'info');
    }

    _getNextPipe(birdX) {
      let best = null;
      for (let i = 0; i < this.pipes.length; i++) {
        const pipe = this.pipes[i];
        if (pipe.x + WORLD.pipeWidth >= birdX - WORLD.birdRadius) {
          best = pipe;
          break;
        }
      }
      return best;
    }

    _checkCollision(bird) {
      const r = WORLD.birdRadius - 1.5; // slightly forgiving crisp hitbox
      if (bird.y - r <= 0 || bird.y + r >= WORLD.playHeight) {
        return true;
      }
      for (let i = 0; i < this.pipes.length; i++) {
        const p = this.pipes[i];
        if (bird.x + r > p.x && bird.x - r < p.x + WORLD.pipeWidth) {
          if (bird.y - r < p.gapTop || bird.y + r > p.gapBottom) {
            return true;
          }
        }
      }
      return false;
    }

    _spawnFeathers(bird) {
      const count = bird.isLeader || bird.isPlayer ? 12 : 4;
      for (let i = 0; i < count; i++) {
        if (this.feathers.length >= WORLD.maxFeathers) {
          this.feathers.shift();
        }
        const angle = this.fxRng() * Math.PI * 2;
        const speed = (bird.isLeader || bird.isPlayer ? 1.4 : 0.7) + this.fxRng() * 2.6;
        const color = bird.isPlayer
          ? (i % 2 === 0 ? '#7dd3fc' : '#f8fafc')
          : (bird.isLeader ? (i % 2 === 0 ? '#fde047' : '#fb7185') : birdHueColor(bird.hue, 0.88));
        this.feathers.push({
          x: bird.x + (this.fxRng() - 0.5) * 8,
          y: bird.y + (this.fxRng() - 0.5) * 8,
          vx: Math.cos(angle) * speed - 0.8,
          vy: Math.sin(angle) * speed - 1.6,
          angle: this.fxRng() * Math.PI * 2,
          vAngle: (this.fxRng() - 0.5) * 0.22,
          size: (bird.isLeader || bird.isPlayer ? 5.5 : 4.2) + this.fxRng() * 3.5,
          length: 9 + this.fxRng() * 5,
          color: color,
          alpha: 0.92,
          life: 0,
          maxLife: 46 + Math.floor(this.fxRng() * 30),
          wobblePhase: this.fxRng() * Math.PI * 2,
        });
      }
    }

    _spawnPopup(x, y, text, color) {
      this.popups.push({
        x: x,
        y: y,
        text: text,
        color: color || '#fde047',
        alpha: 1.0,
        vy: -1.1,
      });
      if (this.popups.length > 10) {
        this.popups.shift();
      }
    }

    _updateParticles() {
      for (let i = this.feathers.length - 1; i >= 0; i--) {
        const f = this.feathers[i];
        f.life += 1;
        f.wobblePhase += 0.16;
        f.vx += Math.sin(f.wobblePhase) * 0.04;
        f.vx *= 0.96;
        f.vy += 0.065;
        if (f.vy > 2.2) f.vy = 2.2;
        f.x += f.vx;
        f.y += f.vy;
        f.angle += f.vAngle;
        f.alpha = Math.max(0, 1 - f.life / f.maxLife);
        if (f.life >= f.maxLife || f.y > WORLD.height + 16) {
          this.feathers.splice(i, 1);
        }
      }

      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.y += pop.vy;
        pop.alpha -= 0.025;
        if (pop.alpha <= 0) {
          this.popups.splice(i, 1);
        }
      }

      if (this.flashAlpha > 0) {
        this.flashAlpha = Math.max(0, this.flashAlpha - 0.05);
      }
    }

    _computeFitness(bird, nextPipe) {
      let bonus = bird.deathBonus;
      if (bird.alive && nextPipe) {
        const gapCenter = (nextPipe.gapTop + nextPipe.gapBottom) * 0.5;
        const dx = Math.max(0, nextPipe.x + WORLD.pipeWidth - bird.x);
        const horiz = clamp(1 - dx / (WORLD.pipeSpacing + WORLD.pipeWidth), 0, 1);
        const vert = clamp(1 - Math.abs(bird.y - gapCenter) / (WORLD.playHeight * 0.6), 0, 1);
        bonus = horiz * 45 + vert * 55;
      }
      return bird.frames + bird.score * 650 + bonus;
    }

    _recordDeathBonus(bird, nextPipe) {
      if (!nextPipe) {
        bird.deathBonus = 0;
        return;
      }
      const gapCenter = (nextPipe.gapTop + nextPipe.gapBottom) * 0.5;
      const dx = Math.max(0, nextPipe.x + WORLD.pipeWidth - bird.x);
      const horiz = clamp(1 - dx / (WORLD.pipeSpacing + WORLD.pipeWidth), 0, 1);
      const vert = clamp(1 - Math.abs(bird.y - gapCenter) / (WORLD.playHeight * 0.6), 0, 1);
      bird.deathBonus = horiz * 45 + vert * 55;
    }

    _advancePipes(recordFx) {
      for (let i = this.pipes.length - 1; i >= 0; i--) {
        const p = this.pipes[i];
        p.x -= WORLD.pipeSpeed;
        if (p.x + WORLD.pipeWidth < -24) {
          this.pipes.splice(i, 1);
        }
      }
      const last = this.pipes[this.pipes.length - 1];
      if (!last || last.x < WORLD.width - WORLD.pipeSpacing + 95) {
        const spawnX = last ? last.x + WORLD.pipeSpacing : WORLD.firstPipeX;
        this._spawnPipe(spawnX);
      }
      if (recordFx) {
        this.groundOffset = (this.groundOffset + WORLD.pipeSpeed) % 48;
        this.cloudOffset = (this.cloudOffset + 0.42) % (WORLD.width + 200);
      }
    }

    _stepBirdPhysics(bird, nextPipe, recordTrail, allowAi) {
      bird.frames += 1;
      bird.wingPhase += 0.34;
      if (bird.flapFlash > 0) {
        bird.flapFlash = Math.max(0, bird.flapFlash - 0.14);
      }
      if (bird.flapCooldown > 0) {
        bird.flapCooldown -= 1;
      }

      if (allowAi && bird.brain) {
        const inputs = extractInputs(bird, nextPipe);
        const flap = bird.brain.shouldFlap(inputs);
        if (flap && bird.flapCooldown === 0) {
          bird.vy = WORLD.jumpVelocity;
          bird.flapFlash = 1.0;
          bird.flapCooldown = this.flapCooldownTicks;
          if (bird.isLeader && this.mode === 'solo') {
            this._emit('flap', 'solo');
          }
        }
      }

      bird.vy += WORLD.gravity;
      if (bird.vy > WORLD.maxFallVelocity) {
        bird.vy = WORLD.maxFallVelocity;
      }
      bird.y += bird.vy;
      bird.angle = clamp(bird.vy * 0.085, -0.52, 1.25);

      if (recordTrail && (bird.isLeader || bird.isPlayer)) {
        bird.trail.push({ x: bird.x, y: bird.y });
        if (bird.trail.length > WORLD.maxTrailPoints) {
          bird.trail.shift();
        }
      }

      // Score pipes whose right edge passes the bird center
      let scored = false;
      for (let i = 0; i < this.pipes.length; i++) {
        const p = this.pipes[i];
        if (!bird.passedPipeIds.has(p.id) && p.x + WORLD.pipeWidth < bird.x) {
          bird.passedPipeIds.add(p.id);
          bird.score += 1;
          scored = true;
          if (bird.isPlayer) p.passedByPlayer = true;
          if (bird.isLeader) p.passedByLeader = true;
        }
      }
      return scored;
    }

    _updateLeaderAndScores(recordFx) {
      let bestAlive = null;
      let alive = 0;
      const nextPipe = this._getNextPipe(WORLD.birdX);

      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        b.isLeader = false;
        if (b.alive) {
          alive += 1;
          b.fitness = this._computeFitness(b, nextPipe);
          if (!bestAlive || b.score > bestAlive.score || (b.score === bestAlive.score && b.fitness > bestAlive.fitness)) {
            bestAlive = b;
          }
        }
      }

      this.aliveCount = alive;
      if (bestAlive) {
        bestAlive.isLeader = true;
        const prevScore = this.currentScore;
        this.leaderBird = bestAlive;
        this.currentScore = bestAlive.score;
        if (this.currentScore > this.bestEverScore) {
          const oldBest = this.bestEverScore;
          this.bestEverScore = this.currentScore;
          this.bestEverGen = this.population.generation;
          if (recordFx && this.currentScore > 0 && oldBest < this.currentScore) {
            this._spawnPopup(bestAlive.x + 12, bestAlive.y - 26, '新纪录 ' + this.currentScore + '!', '#fde047');
            this._emit('record', this.currentScore);
          }
        } else if (recordFx && this.currentScore > prevScore) {
          this._emit('score', this.currentScore);
        }
      }
    }

    _finishTrainingGeneration(recordFx) {
      const entries = this.birds.map((b) => ({
        brain: b.brain,
        fitness: b.fitness,
        score: b.score,
        frames: b.frames,
      }));
      const result = this.population.evolve(entries);
      if (this.population.bestEver && this.population.bestEver.score > this.bestEverScore) {
        this.bestEverScore = this.population.bestEver.score;
        this.bestEverGen = this.population.bestEver.generation;
      }
      if (recordFx) {
        this.flashAlpha = 0.25;
        this._emit('evolve', result.stats);
      }
      this._startTrainingGeneration(recordFx);
      return result.stats;
    }

    /**
     * Advance simulation by exactly one fixed physics tick.
     * opts: { skipFx?: boolean }
     */
    step(opts) {
      const skipFx = Boolean(opts && opts.skipFx);
      const recordFx = !skipFx;

      if (this.lastToast) {
        this.lastToast.ttl -= 1;
        if (this.lastToast.ttl <= 0) this.lastToast = null;
      }

      if (this.mode === 'challenge') {
        return this._stepChallenge(recordFx);
      }

      if (this.mode === 'solo') {
        return this._stepSolo(recordFx);
      }

      return this._stepTraining(recordFx);
    }

    _stepTraining(recordFx) {
      this.frameCount += 1;
      this._advancePipes(recordFx);
      const nextPipe = this._getNextPipe(WORLD.birdX);

      let newlyDead = 0;
      for (let i = 0; i < this.birds.length; i++) {
        const b = this.birds[i];
        if (!b.alive) continue;
        this._stepBirdPhysics(b, nextPipe, recordFx, true);
        if (this._checkCollision(b)) {
          b.alive = false;
          this._recordDeathBonus(b, nextPipe);
          b.fitness = this._computeFitness(b, nextPipe);
          newlyDead += 1;
          if (recordFx) {
            this._spawnFeathers(b);
          }
        }
      }

      this._updateLeaderAndScores(recordFx);
      if (recordFx) {
        this._updateParticles();
      }

      if (this.aliveCount === 0) {
        const stats = this._finishTrainingGeneration(recordFx);
        return { generationFinished: true, stats: stats, newlyDead: newlyDead };
      }
      return { generationFinished: false, stats: null, newlyDead: newlyDead };
    }

    _stepSolo(recordFx) {
      const champ = this.leaderBird;
      if (!champ) {
        this._startSoloRun();
        return { generationFinished: false };
      }
      if (!champ.alive) {
        if (recordFx) this._updateParticles();
        this.soloRestartTimer += 1;
        if (this.soloRestartTimer > 75) {
          this._startSoloRun();
        }
        return { generationFinished: false, soloEnded: true };
      }

      this.frameCount += 1;
      this._advancePipes(recordFx);
      const nextPipe = this._getNextPipe(WORLD.birdX);
      const scored = this._stepBirdPhysics(champ, nextPipe, recordFx, true);
      if (scored) {
        this.currentScore = champ.score;
        if (recordFx) {
          this._spawnPopup(champ.x + 12, champ.y - 24, '+1', '#fde047');
          this._emit('score', champ.score);
        }
      }
      champ.fitness = this._computeFitness(champ, nextPipe);

      if (this._checkCollision(champ)) {
        champ.alive = false;
        this.aliveCount = 0;
        this.soloRestartTimer = 0;
        if (recordFx) {
          this._spawnFeathers(champ);
          this.flashAlpha = 0.25;
          this._emit('crash', 'solo');
        }
      }

      if (recordFx) this._updateParticles();
      return { generationFinished: false };
    }

    _stepChallenge(recordFx) {
      if (this.challengeState === 'ready') {
        this.frameCount += 1;
        const bob = Math.sin(this.frameCount * 0.08) * 7;
        const baseY = WORLD.playHeight * 0.46;
        if (this.playerBird) {
          this.playerBird.y = baseY + bob;
          this.playerBird.wingPhase += 0.22;
        }
        if (this.rivalBird) {
          this.rivalBird.y = baseY - bob * 0.5;
          this.rivalBird.wingPhase += 0.22;
          this.rivalBird.brain.predict(extractInputs(this.rivalBird, this._getNextPipe(this.rivalBird.x)));
        }
        if (recordFx) {
          this.groundOffset = (this.groundOffset + WORLD.pipeSpeed * 0.5) % 48;
          this.cloudOffset = (this.cloudOffset + 0.35) % (WORLD.width + 200);
        }
        return { generationFinished: false };
      }

      if (this.challengeState === 'ended') {
        if (recordFx) this._updateParticles();
        return { generationFinished: false, challengeEnded: true };
      }

      this.frameCount += 1;
      this._advancePipes(recordFx);
      const nextPipe = this._getNextPipe(WORLD.birdX);

      const player = this.playerBird;
      const rival = this.rivalBird;

      if (rival && rival.alive) {
        this._stepBirdPhysics(rival, nextPipe, recordFx, true);
        if (this._checkCollision(rival)) {
          rival.alive = false;
          if (recordFx) this._spawnFeathers(rival);
        }
      }

      if (player && player.alive) {
        const scored = this._stepBirdPhysics(player, nextPipe, recordFx, false);
        if (scored) {
          this.currentScore = player.score;
          if (recordFx) {
            this._spawnPopup(player.x + 12, player.y - 24, '+1', '#38bdf8');
            this._emit('score', player.score);
          }
        }
        if (this._checkCollision(player)) {
          player.alive = false;
          this.challengeState = 'ended';
          if (recordFx) {
            this._spawnFeathers(player);
            this.flashAlpha = 0.35;
            this._emit('crash', 'player');
          }
          const pScore = player.score;
          const rScore = rival ? rival.score : 0;
          const rAlive = rival ? rival.alive : false;
          let winner = 'tie';
          if (rAlive || rScore > pScore) winner = 'ai';
          else if (pScore > rScore) winner = 'player';
          this.challengeResult = {
            playerScore: pScore,
            rivalScore: rScore,
            rivalAlive: rAlive,
            winner: winner,
          };
        }
      }

      this.aliveCount = (player && player.alive ? 1 : 0) + (rival && rival.alive ? 1 : 0);
      if (recordFx) this._updateParticles();
      return { generationFinished: false };
    }

    /**
     * Fast-forward until the current generation finishes or hits maxTicks safety cap.
     * Prevents infinite loops once the AI masters Flappy Bird!
     */
    skipGeneration(maxTicks) {
      if (this.mode !== 'training') {
        this.enterTrainingMode();
      }
      const cap = Math.max(200, maxTicks || WORLD.defaultSkipCapTicks);
      let ticks = 0;
      let stats = null;
      let capped = false;

      while (ticks < cap) {
        ticks += 1;
        const res = this.step({ skipFx: true });
        if (res.generationFinished) {
          stats = res.stats;
          break;
        }
      }

      if (!stats) {
        capped = true;
        // Force-finalize current generation safely using current live fitness
        const nextPipe = this._getNextPipe(WORLD.birdX);
        for (let i = 0; i < this.birds.length; i++) {
          const b = this.birds[i];
          if (b.alive) {
            b.fitness = this._computeFitness(b, nextPipe);
          }
        }
        stats = this._finishTrainingGeneration(false);
        this.setToast(
          '本代已存活达 ' + cap + ' 帧上限（最高 ' + stats.maxScore + ' 分），已自动结算进入第 ' + this.population.generation + ' 代',
          'success'
        );
      } else {
        this.setToast(
          '第 ' + stats.generation + ' 代结算：最高 ' + stats.maxScore + ' 分 · 平均存活 ' + Math.round(stats.avgFrames) + ' 帧',
          'info'
        );
      }

      return {
        generationFinished: true,
        stats: stats,
        ticksExecuted: ticks,
        capped: capped,
      };
    }

    getRenderState() {
      const trainingRef = this.mode === 'training' ? this : (this.pausedTrainingState || this);
      const leader = this.leaderBird;
      const topology = leader && leader.brain ? leader.brain.getTopologySnapshot() : null;

      let avgFramesCurrent = 0;
      if (this.birds.length > 0) {
        let sum = 0;
        for (let i = 0; i < this.birds.length; i++) {
          sum += this.birds[i].frames;
        }
        avgFramesCurrent = Math.round(sum / this.birds.length);
      }

      const nextPipeForLeader = leader ? this._getNextPipe(leader.x) : this._getNextPipe(WORLD.birdX);
      const nextPipeForPlayer = this.playerBird ? this._getNextPipe(this.playerBird.x) : null;

      return {
        world: WORLD,
        mode: this.mode,
        challengeState: this.challengeState,
        challengeResult: this.challengeResult,
        generation: this.population.generation,
        aliveCount: this.aliveCount,
        populationSize: this.mode === 'solo' ? 1 : (this.mode === 'challenge' ? 2 : this.populationSize),
        trainingAliveCount: trainingRef.aliveCount,
        trainingPopulationSize: this.populationSize,
        currentScore: this.currentScore,
        bestEverScore: this.bestEverScore,
        bestEverGen: this.bestEverGen,
        avgFramesCurrent: avgFramesCurrent,
        eliteCount: this.population.eliteCount,
        mutationRate: this.population.mutationRate,
        frameCount: this.frameCount,
        groundOffset: this.groundOffset,
        cloudOffset: this.cloudOffset,
        pipes: this.pipes,
        birds: this.birds,
        leaderBird: leader,
        playerBird: this.playerBird,
        rivalBird: this.rivalBird,
        nextPipeForLeader: nextPipeForLeader,
        nextPipeForPlayer: nextPipeForPlayer,
        feathers: this.feathers,
        popups: this.popups,
        flashAlpha: this.flashAlpha,
        showSightlines: this.showSightlines,
        showcaseLabel: this.showcaseLabel || '',
        topology: topology,
        flapIndicator: topology ? topology.flap : false,
        history: this.population.getHistory(),
        lastToast: this.lastToast,
        soloRestartTimer: this.soloRestartTimer,
      };
    }
  }

  NS.WORLD = WORLD;
  NS.extractInputs = extractInputs;
  NS.FlappySimulation = FlappySimulation;
})(typeof globalThis !== 'undefined' ? globalThis : window);
