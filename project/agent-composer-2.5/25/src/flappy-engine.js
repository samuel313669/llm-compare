import { CANVAS, GAME, EVOLUTION, normalizeInputs } from "./constants.js";
import { MLP, createRandomGenome } from "./neural-network.js";

function makePipe(x, gapCenterY, gameH) {
  const gap = GAME.PIPE_GAP;
  const topH = gapCenterY - gap / 2;
  const bottomY = gapCenterY + gap / 2;
  return {
    x,
    topH: Math.max(20, topH),
    bottomY: Math.min(gameH - GAME.GROUND_H - 20, bottomY),
    scored: false,
  };
}

export function randomGapCenter(rng, gameH) {
  const min = 80;
  const max = gameH - GAME.GROUND_H - 80;
  return min + rng() * (max - min);
}

export class Bird {
  constructor(id, genome, hue) {
    this.id = id;
    this.net = new MLP(genome ?? createRandomGenome());
    this.y = CANVAS.GAME_H / 2;
    this.vy = 0;
    this.alive = true;
    this.score = 0;
    this.frames = 0;
    this.hue = hue ?? id * 137.5 % 360;
  }
}

function gameH() {
  return CANVAS.GAME_H;
}

export class FlappyWorld {
  constructor(options = {}) {
    this.rng = options.rng ?? Math.random;
    this.populationSize = options.populationSize ?? EVOLUTION.POPULATION_SIZE;
    this.reset();
  }

  reset() {
    this.frame = 0;
    this.pipes = [makePipe(280, randomGapCenter(this.rng, gameH()), gameH())];
    this.spawnTimer = 0;
    this.birds = [];
    for (let i = 0; i < this.populationSize; i++) {
      this.birds.push(new Bird(i, createRandomGenome(this.rng)));
    }
    this.feathers = [];
  }

  loadPopulation(genomes) {
    this.reset();
    this.birds = genomes.map((g, i) => new Bird(i, g));
  }

  aliveCount() {
    return this.birds.filter((b) => b.alive).length;
  }

  getLeader() {
    const alive = this.birds.filter((b) => b.alive);
    const pool = alive.length ? alive : this.birds;
    return pool.reduce((best, b) => {
      const fs = fitness(b);
      const bs = fitness(best);
      return fs > bs ? b : best;
    }, pool[0]);
  }

  nearestPipe() {
    let best = this.pipes[0];
    for (const p of this.pipes) {
      if (p.x + GAME.PIPE_W >= GAME.BIRD_X - GAME.BIRD_R && (!best || p.x < best.x)) {
        best = p;
      }
    }
    for (const p of this.pipes) {
      if (p.x > GAME.BIRD_X - GAME.BIRD_R && (!best || p.x < best.x)) best = p;
    }
    return best ?? this.pipes[this.pipes.length - 1];
  }

  rawStateFor(bird) {
    const pipe = this.nearestPipe();
    const gapTopY = pipe.topH;
    const gapBottomY = pipe.bottomY;
    const pipeDx = pipe.x - GAME.BIRD_X;
    return {
      birdY: bird.y,
      birdVy: bird.vy,
      pipeDx,
      gapTopY,
      gapBottomY,
    };
  }

  inputsFor(bird) {
    return normalizeInputs(this.rawStateFor(bird), gameH());
  }

  flapBird(bird) {
    if (!bird.alive) return;
    bird.vy = GAME.FLAP_VY;
  }

  step(steps = 1) {
    for (let s = 0; s < steps; s++) {
      this._stepOnce();
      if (this.aliveCount() === 0) break;
    }
  }

  _stepOnce() {
    this.frame++;
    this.spawnTimer++;
    if (this.spawnTimer >= GAME.PIPE_SPAWN_EVERY) {
      this.spawnTimer = 0;
      const lastX = this.pipes[this.pipes.length - 1].x;
      this.pipes.push(makePipe(lastX + 180, randomGapCenter(this.rng, gameH()), gameH()));
    }

    for (const pipe of this.pipes) pipe.x -= GAME.PIPE_SPEED;
    this.pipes = this.pipes.filter((p) => p.x > -GAME.PIPE_W - 10);

    for (const bird of this.birds) {
      if (!bird.alive) continue;
      bird.frames++;
      const inputs = this.inputsFor(bird);
      if (bird.net.shouldFlap(inputs)) this.flapBird(bird);

      bird.vy += GAME.GRAVITY;
      bird.y += bird.vy;

      if (bird.y < GAME.CEILING + bird.radius || bird.y > gameH() - GAME.GROUND_H) {
        this._killBird(bird);
        continue;
      }

      const pipe = this.nearestPipe();
      if (this._hitsPipe(bird, pipe)) {
        this._killBird(bird);
        continue;
      }

      if (!pipe.scored && pipe.x + GAME.PIPE_W < GAME.BIRD_X) {
        pipe.scored = true;
        bird.score++;
      }
    }
  }

  _killBird(bird) {
    bird.alive = false;
    this.feathers.push({
      x: GAME.BIRD_X,
      y: bird.y,
      life: 40,
      hue: bird.hue,
    });
  }

  _hitsPipe(bird, pipe) {
    const bx = GAME.BIRD_X;
    const br = GAME.BIRD_R;
    if (bx + br < pipe.x || bx - br > pipe.x + GAME.PIPE_W) return false;
    if (bird.y - br < pipe.topH) return true;
    if (bird.y + br > pipe.bottomY) return true;
    return false;
  }

  isGenerationOver() {
    return this.aliveCount() === 0;
  }

  collectFitness() {
    return this.birds.map((b) => ({
      genome: b.net.genome,
      fitness: fitness(b),
      score: b.score,
      frames: b.frames,
      id: b.id,
    }));
  }
}

Object.defineProperty(Bird.prototype, "radius", {
  get() {
    return GAME.BIRD_R;
  },
});

export function fitness(bird) {
  return bird.score * EVOLUTION.FITNESS_PIPE_WEIGHT + bird.frames * EVOLUTION.FITNESS_FRAME_WEIGHT;
}

/** Headless fast-forward until generation ends or maxFrames. */
export function simulateGeneration(genomes, options = {}) {
  const maxFrames = options.maxFrames ?? 8000;
  const rng = options.rng ?? Math.random;
  const world = new FlappyWorld({ rng, populationSize: genomes.length });
  world.loadPopulation(genomes.map((g) => g.slice()));
  let frames = 0;
  while (!world.isGenerationOver() && frames < maxFrames) {
    world.step(1);
    frames++;
  }
  return world.collectFitness();
}