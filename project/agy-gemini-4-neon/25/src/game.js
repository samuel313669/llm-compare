(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module && module.exports && typeof require === 'function';
  const nnMod = isNode ? require('./nn.js') : (root.NeuroFlappy || {});
  const createRng = nnMod.createRng || ((seed) => Math.random);

  const GAME_CONFIG = Object.freeze({
    width: 540,
    height: 620,
    groundHeight: 68,
    playHeight: 552,
    birdX: 132,
    birdRadius: 13,
    hitboxScale: 0.9,
    gravity: 0.44,
    flapImpulse: -7.5,
    maxVelocity: 11.5,
    minVelocity: -9.5,
    pipeWidth: 62,
    pipeGap: 138,
    pipeSpeed: 2.8,
    pipeSpacing: 235,
    firstPipeX: 430,
    pipeMinMargin: 64,
    maxParticles: 240,
    trailLength: 20,
  });

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function extractInputs(bird, nextPipe, config = GAME_CONFIG, out = null) {
    const cfg = config || GAME_CONFIG;
    const dst = out || [0, 0, 0, 0, 0];

    dst[0] = clamp((bird.y / cfg.playHeight) * 2 - 1, -1.5, 1.5);
    dst[1] = clamp(bird.vy / cfg.maxVelocity, -1, 1);

    if (nextPipe) {
      dst[2] = clamp(((nextPipe.x + nextPipe.width) - bird.x) / cfg.width, -1, 1);
      dst[3] = clamp((nextPipe.gapTop / cfg.playHeight) * 2 - 1, -1, 1);
      dst[4] = clamp((nextPipe.gapBottom / cfg.playHeight) * 2 - 1, -1, 1);
    } else {
      dst[2] = 1;
      dst[3] = -0.25;
      dst[4] = 0.25;
    }

    return dst;
  }

  class Pipe {
    constructor(id, x, gapTop, gapHeight = GAME_CONFIG.pipeGap, width = GAME_CONFIG.pipeWidth) {
      this.id = id;
      this.x = x;
      this.width = width;
      this.gapTop = gapTop;
      this.gapHeight = gapHeight;
      this.gapBottom = gapTop + gapHeight;
      this.gapCenter = gapTop + gapHeight * 0.5;
    }

    update(speed) {
      this.x -= speed;
    }

    isOffscreen() {
      return this.x + this.width < -16;
    }
  }

  class FeatherParticle {
    constructor(x, y, color, rng = Math.random) {
      const rand = typeof rng === 'function' ? rng : Math.random;
      const spreadAngle = rand() * Math.PI * 2;
      const speed = 0.65 + rand() * 1.95;

      this.x = x;
      this.y = y;
      this.vx = Math.cos(spreadAngle) * speed - 0.65;
      this.vy = Math.sin(spreadAngle) * speed * 0.75 - 0.75 - rand() * 0.85;
      this.angle = rand() * Math.PI * 2;
      this.vAngle = (rand() - 0.5) * 0.16;
      this.size = 4 + rand() * 4;
      this.color = color || 'hsl(190, 82%, 60%)';
      this.alpha = 0.85;
      this.life = 0;
      this.maxLife = 36 + Math.floor(rand() * 27);
      this.flutterPhase = rand() * Math.PI * 2;
      this.flutterSpeed = 0.12 + rand() * 0.14;
    }

    update() {
      this.life += 1;
      this.flutterPhase += this.flutterSpeed;
      this.vx *= 0.97;
      this.vy += 0.045;
      this.vy *= 0.985;
      this.x += this.vx + Math.sin(this.flutterPhase) * 0.35;
      this.y += this.vy;
      this.angle += this.vAngle + Math.cos(this.flutterPhase) * 0.025;
      const remaining = 1 - this.life / this.maxLife;
      this.alpha = remaining > 0 ? remaining * 0.85 : 0;
      return this.life < this.maxLife;
    }
  }

  class Bird {
    constructor(options = {}) {
      this.id = options.id ?? 0;
      this.brain = options.brain || null;
      this.isHuman = Boolean(options.isHuman);
      this.isElite = Boolean(options.isElite);
      this.isHallOfFame = Boolean(options.isHallOfFame);
      this.hue = options.hue ?? 190;
      this.color = options.color || `hsl(${this.hue}, 82%, 60%)`;
      this.radius = options.radius ?? GAME_CONFIG.birdRadius;
      this.x = options.x ?? GAME_CONFIG.birdX;
      this.y = options.y ?? GAME_CONFIG.playHeight * 0.48;
      this.vy = 0;
      this.alive = true;
      this.framesSurvived = 0;
      this.pipesPassed = 0;
      this.lastPassedPipeId = 0;
      this.fitness = 0;
      this.alignmentAccum = 0;
      this.lastDistanceToGapCenter = 0;
      this.wingPhase = (options.id || 0) * 0.7;
      this.flapAnimTimer = 0;
      this.rotation = 0;
      this.lastOutput = 0;
      this.lastInputs = new Float64Array(5);
      this.trail = [];
      this.deathReason = null;
    }

    resetState(config = GAME_CONFIG) {
      const cfg = config || GAME_CONFIG;
      this.x = cfg.birdX;
      this.y = cfg.playHeight * 0.48;
      this.vy = 0;
      this.alive = true;
      this.framesSurvived = 0;
      this.pipesPassed = 0;
      this.lastPassedPipeId = 0;
      this.fitness = 0;
      this.alignmentAccum = 0;
      this.lastDistanceToGapCenter = 0;
      this.flapAnimTimer = 0;
      this.rotation = 0;
      this.lastOutput = 0;
      this.lastInputs.fill(0);
      this.trail = [];
      this.deathReason = null;
    }

    flap(config = GAME_CONFIG) {
      if (!this.alive) return false;
      const cfg = config || GAME_CONFIG;
      this.vy = cfg.flapImpulse;
      this.flapAnimTimer = 10;
      return true;
    }

    think(inputs, config = GAME_CONFIG) {
      if (!this.alive || !this.brain) return 0;
      const out = this.brain.forward(inputs);
      this.lastOutput = out;
      if (out > 0.5) {
        this.flap(config);
      }
      return out;
    }

    updatePhysics(config = GAME_CONFIG) {
      const cfg = config || GAME_CONFIG;
      this.vy = clamp(this.vy + cfg.gravity, cfg.minVelocity, cfg.maxVelocity);
      this.y += this.vy;
      this.framesSurvived += 1;
      if (this.flapAnimTimer > 0) {
        this.flapAnimTimer -= 1;
      }
      this.wingPhase += this.flapAnimTimer > 0 ? 0.52 : 0.22;
      const targetRotation = clamp(this.vy * 0.11, -0.48, 1.32);
      this.rotation += (targetRotation - this.rotation) * 0.28;
    }

    recordTrail(maxLen = GAME_CONFIG.trailLength) {
      this.trail.push({ x: this.x, y: this.y });
      while (this.trail.length > maxLen) {
        this.trail.shift();
      }
    }
  }

  class GameWorld {
    constructor(options = {}) {
      this.config = Object.assign({}, GAME_CONFIG, options.config || {});
      if (
        options.config &&
        options.config.playHeight === undefined &&
        (options.config.height !== undefined || options.config.groundHeight !== undefined)
      ) {
        this.config.playHeight = this.config.height - this.config.groundHeight;
      }

      this.seed = options.seed ?? null;
      this.rng = options.rng || createRng(this.seed);
      this.pipes = [];
      this.birds = [];
      this.feathers = [];
      this.frameCount = 0;
      this.groundOffset = 0;
      this.nextPipeId = 1;
      this.aliveCount = 0;
      this.bestScoreThisRound = 0;
      this.leaderBird = null;
      this._inputBuf = new Float64Array(5);
    }

    spawnPipe(x) {
      const minTop = this.config.pipeMinMargin;
      const maxTop = Math.max(minTop, this.config.playHeight - this.config.pipeMinMargin - this.config.pipeGap);
      const gapTop = minTop + this.rng() * (maxTop - minTop);
      const pipe = new Pipe(
        this.nextPipeId++,
        x,
        gapTop,
        this.config.pipeGap,
        this.config.pipeWidth
      );
      this.pipes.push(pipe);
      return pipe;
    }

    resetRound(birds = [], options = {}) {
      if (options.rng) {
        this.rng = options.rng;
      } else if (options.seed !== undefined) {
        this.seed = options.seed;
        this.rng = createRng(this.seed);
      }

      this.pipes = [];
      this.feathers = [];
      this.frameCount = 0;
      this.groundOffset = 0;
      this.nextPipeId = 1;
      this.bestScoreThisRound = 0;

      const maxInitialX = this.config.width + this.config.pipeSpacing;
      for (let px = this.config.firstPipeX; px <= maxInitialX; px += this.config.pipeSpacing) {
        this.spawnPipe(px);
      }

      this.birds = Array.isArray(birds) ? birds : [];
      const keepState = Boolean(options.keepState);
      let alive = 0;
      let firstAlive = null;
      let bestScore = 0;

      for (let i = 0; i < this.birds.length; i++) {
        const bird = this.birds[i];
        if (!keepState) {
          bird.resetState(this.config);
        }
        if (bird.alive) {
          alive += 1;
          if (!firstAlive) firstAlive = bird;
        }
        if (bird.pipesPassed > bestScore) {
          bestScore = bird.pipesPassed;
        }
      }

      this.aliveCount = alive;
      this.bestScoreThisRound = bestScore;
      this.leaderBird = firstAlive || this.birds[0] || null;
      return this;
    }

    getNextPipe(birdX = this.config.birdX) {
      const threshold = birdX - this.config.birdRadius;
      for (let i = 0; i < this.pipes.length; i++) {
        const pipe = this.pipes[i];
        if (pipe.x + pipe.width >= threshold) {
          return pipe;
        }
      }
      return this.pipes[0] || null;
    }

    checkCollision(bird) {
      const r = bird.radius * this.config.hitboxScale;
      if (bird.y - r <= 0) {
        return 'ceiling';
      }
      if (bird.y + r >= this.config.playHeight) {
        return 'ground';
      }

      const r2 = r * r;
      const bx = bird.x;
      const by = bird.y;
      const playHeight = this.config.playHeight;

      for (let i = 0; i < this.pipes.length; i++) {
        const pipe = this.pipes[i];
        const pipeRight = pipe.x + pipe.width;
        if (bx + r < pipe.x || bx - r > pipeRight) {
          continue;
        }

        const closestX = clamp(bx, pipe.x, pipeRight);
        const dx = bx - closestX;
        const dx2 = dx * dx;

        const closestYTop = clamp(by, 0, pipe.gapTop);
        const dyTop = by - closestYTop;
        if (dx2 + dyTop * dyTop <= r2) {
          return 'pipe';
        }

        const closestYBot = clamp(by, pipe.gapBottom, playHeight);
        const dyBot = by - closestYBot;
        if (dx2 + dyBot * dyBot <= r2) {
          return 'pipe';
        }
      }

      return null;
    }

    spawnFeathers(bird, count = 4) {
      const maxParticles = this.config.maxParticles;
      for (let i = 0; i < count; i++) {
        if (this.feathers.length >= maxParticles) break;
        this.feathers.push(new FeatherParticle(bird.x, bird.y, bird.color, Math.random));
      }
    }

    step(options = {}) {
      const headless = Boolean(options.headless);
      const preferAiLeader = Boolean(options.preferAiLeader);
      const cfg = this.config;
      const speed = cfg.pipeSpeed;

      this.frameCount += 1;
      this.groundOffset = (this.groundOffset + speed) % 48;

      let pipeWriteIdx = 0;
      for (let i = 0; i < this.pipes.length; i++) {
        const pipe = this.pipes[i];
        pipe.update(speed);
        if (!pipe.isOffscreen()) {
          this.pipes[pipeWriteIdx++] = pipe;
        }
      }
      this.pipes.length = pipeWriteIdx;

      const spawnThreshold = cfg.width - cfg.pipeSpacing + cfg.pipeWidth;
      if (this.pipes.length === 0) {
        this.spawnPipe(cfg.width + cfg.pipeWidth);
      } else {
        while (this.pipes[this.pipes.length - 1].x <= spawnThreshold) {
          this.spawnPipe(this.pipes[this.pipes.length - 1].x + cfg.pipeSpacing);
        }
      }

      const nextPipe = this.getNextPipe(cfg.birdX);
      const halfPlayHeight = cfg.playHeight * 0.5;
      const targetY = nextPipe ? nextPipe.gapCenter : halfPlayHeight;

      const isBetterLeader = (a, b) => {
        if (!b) return true;
        if (a.pipesPassed !== b.pipesPassed) {
          return a.pipesPassed > b.pipesPassed;
        }
        if (a.framesSurvived !== b.framesSurvived) {
          return a.framesSurvived > b.framesSurvived;
        }
        if (preferAiLeader && a.isHuman !== b.isHuman) {
          return !a.isHuman;
        }
        const distA = Math.abs(a.y - targetY);
        const distB = Math.abs(b.y - targetY);
        if (distA !== distB) {
          return distA < distB;
        }
        if (a.isHuman !== b.isHuman) {
          return !a.isHuman;
        }
        return a.id < b.id;
      };

      let aliveCount = 0;
      let bestAlive = null;
      let bestOverall = null;
      let bestScore = this.bestScoreThisRound;

      for (let i = 0; i < this.birds.length; i++) {
        const bird = this.birds[i];

        if (bird.alive) {
          const birdNextPipe = bird.x === cfg.birdX ? nextPipe : this.getNextPipe(bird.x);
          extractInputs(bird, birdNextPipe, cfg, this._inputBuf);

          let thinkInputs = this._inputBuf;
          if (bird.lastInputs && bird.lastInputs.length >= 5) {
            bird.lastInputs[0] = this._inputBuf[0];
            bird.lastInputs[1] = this._inputBuf[1];
            bird.lastInputs[2] = this._inputBuf[2];
            bird.lastInputs[3] = this._inputBuf[3];
            bird.lastInputs[4] = this._inputBuf[4];
            thinkInputs = bird.lastInputs;
          }

          if (!bird.isHuman && bird.brain) {
            bird.think(thinkInputs, cfg);
          }

          bird.updatePhysics(cfg);

          for (let p = 0; p < this.pipes.length; p++) {
            const pipe = this.pipes[p];
            if (pipe.x + pipe.width < bird.x) {
              if (pipe.id > bird.lastPassedPipeId) {
                bird.pipesPassed += 1;
                bird.lastPassedPipeId = pipe.id;
              }
            } else {
              break;
            }
          }

          if (birdNextPipe) {
            const dist = Math.abs(bird.y - birdNextPipe.gapCenter);
            bird.lastDistanceToGapCenter = dist;
            bird.alignmentAccum += Math.max(0, 1 - dist / halfPlayHeight);
          }

          const hit = this.checkCollision(bird);
          if (hit) {
            bird.alive = false;
            bird.deathReason = hit;
            if (!headless) {
              this.spawnFeathers(bird, 4);
            }
          } else {
            aliveCount += 1;
            if (bird.pipesPassed > bestScore) {
              bestScore = bird.pipesPassed;
            }
            if (isBetterLeader(bird, bestAlive)) {
              bestAlive = bird;
            }
          }
        }

        if (bird.pipesPassed > bestScore) {
          bestScore = bird.pipesPassed;
        }
        if (isBetterLeader(bird, bestOverall)) {
          bestOverall = bird;
        }
      }

      this.aliveCount = aliveCount;
      this.bestScoreThisRound = bestScore;
      this.leaderBird = bestAlive || bestOverall;

      if (!headless) {
        const trailMax = cfg.trailLength;
        for (let i = 0; i < this.birds.length; i++) {
          const bird = this.birds[i];
          const isTracked = bird.alive && (bird === this.leaderBird || bird.isHuman);
          if (isTracked) {
            for (let t = 0; t < bird.trail.length; t++) {
              bird.trail[t].x -= speed;
            }
            bird.recordTrail(trailMax);
          } else if (bird.trail.length > 0) {
            for (let t = 0; t < bird.trail.length; t++) {
              bird.trail[t].x -= speed;
            }
            bird.trail.shift();
          }
        }

        let featherWriteIdx = 0;
        for (let i = 0; i < this.feathers.length; i++) {
          const feather = this.feathers[i];
          if (feather.update()) {
            this.feathers[featherWriteIdx++] = feather;
          }
        }
        this.feathers.length = featherWriteIdx;
      }

      return {
        aliveCount: this.aliveCount,
        allDead: this.aliveCount === 0,
        frameCount: this.frameCount,
        bestScore: this.bestScoreThisRound,
        leader: this.leaderBird,
        nextPipe,
      };
    }
  }

  const exportsObj = {
    GAME_CONFIG,
    Pipe,
    FeatherParticle,
    Bird,
    GameWorld,
    extractInputs,
    clamp,
  };

  if (isNode) {
    module.exports = exportsObj;
  } else {
    root.NeuroFlappy = root.NeuroFlappy || {};
    Object.assign(root.NeuroFlappy, exportsObj);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
