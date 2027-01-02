import { CANVAS, EVOLUTION } from "./constants.js";
import { FlappyWorld } from "./flappy-engine.js";
import { createNextGeneration, initialPopulation } from "./evolution.js";
import { drawGame, drawLab } from "./render.js";
import { MLP } from "./neural-network.js";

function sortedGenomeBest(results) {
  const best = results.reduce((a, b) => (b.fitness > a.fitness ? b : a));
  return best.genome.slice();
}

export class NeuroEvolutionApp {
  constructor(dom) {
    this.gameCanvas = dom.gameCanvas;
    this.labCanvas = dom.labCanvas;
    this.gameCtx = this.gameCanvas.getContext("2d");
    this.labCtx = this.labCanvas.getContext("2d");

    this.generation = 1;
    this.history = [];
    this.mutationRate = EVOLUTION.MUTATION_RATE_DEFAULT;
    this.speed = 1;
    this.soloBest = false;
    this.humanMode = false;
    this.skipping = false;

    this.world = new FlappyWorld();
    this.humanBird = null;
    this.championGenome = null;

    this._bindControls(dom);
    this._recordGenStats();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  _bindControls(dom) {
    dom.speed.addEventListener("input", () => {
      this.speed = Number(dom.speed.value);
    });
    dom.mutation.addEventListener("input", () => {
      this.mutationRate = Number(dom.mutation.value) / 100;
    });
    dom.soloBtn.addEventListener("click", () => {
      this.soloBest = !this.soloBest;
      dom.soloBtn.textContent = this.soloBest ? "显示全群" : "只看冠军 (Solo)";
    });
    dom.humanBtn.addEventListener("click", () => this._toggleHuman(dom));
    dom.resetBtn.addEventListener("click", () => this.reset(dom));
    dom.skipBtn.addEventListener("click", () => this._skipGeneration());
  }

  reset(dom) {
    this.generation = 1;
    this.history = [];
    this.humanMode = false;
    this.soloBest = false;
    this.humanBird = null;
    dom.soloBtn.textContent = "只看冠军 (Solo)";
    dom.humanBtn.textContent = "亲自挑战 AI";
    const genomes = initialPopulation(EVOLUTION.POPULATION_SIZE);
    this.world.loadPopulation(genomes);
    this.championGenome = null;
    this._recordGenStats();
  }

  _toggleHuman(dom) {
    this.humanMode = !this.humanMode;
    if (this.humanMode) {
      dom.humanBtn.textContent = "返回 AI 训练";
      const genome =
        this.championGenome ?? this.world.getLeader().net.genome;
      this.humanBird = {
        y: CANVAS.GAME_H / 2,
        vy: 0,
        alive: true,
        score: 0,
        frames: 0,
        net: new MLP(genome.slice()),
        hue: 55,
      };
      this.soloBest = true;
    } else {
      dom.humanBtn.textContent = "亲自挑战 AI";
      this.humanBird = null;
    }
  }

  _skipGeneration() {
    if (this.humanMode) return;
    this.skipping = true;
  }

  _evolve() {
    const results = this.world.collectFitness();
    const { genomes, stats } = createNextGeneration(results, {
      mutationRate: this.mutationRate,
    });
    this.history.push({
      generation: this.generation,
      bestScore: stats.bestScore,
      avgFrames: stats.avgFrames,
      bestFitness: stats.bestFitness,
    });
    this.championGenome = sortedGenomeBest(results);
    this.generation++;
    this.world.loadPopulation(genomes);
  }

  _recordGenStats() {
    this.history.push({
      generation: this.generation,
      bestScore: 0,
      avgFrames: 0,
      bestFitness: 0,
    });
  }

  _stepHuman() {
    const w = this.world;
    const h = this.humanBird;
    if (!h.alive) return;

    h.frames++;
    h.vy += 0.35;
    h.y += h.vy;
    const pipe = w.nearestPipe();
    if (
      h.y < 10 ||
      h.y > CANVAS.GAME_H - 48 ||
      w._hitsPipe(h, pipe)
    ) {
      h.alive = false;
      return;
    }
    if (!pipe.scored && pipe.x + 52 < 80) {
      pipe.scored = true;
      h.score++;
    }
  }

  flapHuman() {
    if (this.humanMode && this.humanBird?.alive) {
      this.humanBird.vy = -6.2;
    }
  }

  _loop() {
    if (!this.humanMode) {
      const steps = this.skipping
        ? 99999
        : Math.max(1, Math.floor(this.speed));
      if (this.skipping) {
        while (!this.world.isGenerationOver()) {
          this.world.step(8);
        }
        this.skipping = false;
        this._evolve();
      } else {
        for (let i = 0; i < steps; i++) {
          if (this.world.isGenerationOver()) {
            this._evolve();
            break;
          }
          this.world.step(1);
        }
      }
    } else {
      const steps = Math.max(1, Math.floor(this.speed));
      for (let i = 0; i < steps; i++) {
        this.world.step(1);
        this._stepHuman();
        if (this.world.isGenerationOver() || !this.humanBird.alive) break;
      }
    }

    const leader = this.humanMode && this.humanBird?.alive
      ? { ...this.humanBird, net: this.humanBird.net }
      : this.world.getLeader();

    drawGame(this.gameCtx, this.world, {
      generation: this.generation,
      soloBest: this.soloBest,
      humanBird: this.humanMode ? this.humanBird : null,
    });
    drawLab(this.labCtx, leader, this.history, this.mutationRate);

    requestAnimationFrame(this._loop);
  }
}

export function bootstrapNeuroEvolution(dom) {
  return new NeuroEvolutionApp(dom);
}