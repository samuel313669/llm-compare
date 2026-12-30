import { NN } from "./constants.js";

const { INPUTS, HIDDEN, OUTPUTS } = NN;

function sigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

function tanh(x) {
  return Math.tanh(x);
}

/** Weight layout: ih (INPUTS*HIDDEN), hb (HIDDEN), ho (HIDDEN*OUTPUTS), bo (OUTPUTS) */
export function genomeLength() {
  return INPUTS * HIDDEN + HIDDEN + HIDDEN * OUTPUTS + OUTPUTS;
}

export function createRandomGenome(rng = Math.random) {
  const len = genomeLength();
  const g = new Float64Array(len);
  for (let i = 0; i < len; i++) {
    g[i] = (rng() * 2 - 1) * 0.6;
  }
  return g;
}

export function cloneGenome(genome) {
  return new Float64Array(genome);
}

export class MLP {
  constructor(genome) {
    this.genome = genome ?? createRandomGenome();
    if (this.genome.length !== genomeLength()) {
      throw new Error(`Genome length ${this.genome.length} !== ${genomeLength()}`);
    }
    this._lastHidden = new Float64Array(HIDDEN);
    this._lastOutput = 0;
    this._lastInputs = new Float64Array(INPUTS);
  }

  forward(inputs) {
    if (inputs.length !== INPUTS) {
      throw new Error(`Expected ${INPUTS} inputs`);
    }
    const g = this.genome;
    let off = 0;
    for (let i = 0; i < INPUTS; i++) this._lastInputs[i] = inputs[i];

    for (let h = 0; h < HIDDEN; h++) {
      let sum = g[INPUTS * HIDDEN + h];
      for (let i = 0; i < INPUTS; i++) {
        sum += inputs[i] * g[off++];
      }
      this._lastHidden[h] = tanh(sum);
    }

    let outSum = g[off + HIDDEN * OUTPUTS];
    for (let h = 0; h < HIDDEN; h++) {
      outSum += this._lastHidden[h] * g[off++];
    }
    this._lastOutput = sigmoid(outSum);
    return this._lastOutput;
  }

  shouldFlap(inputs) {
    return this.forward(inputs) > 0.5;
  }

  getActivations() {
    return {
      inputs: Array.from(this._lastInputs),
      hidden: Array.from(this._lastHidden),
      output: this._lastOutput,
    };
  }

  getWeightsForViz() {
    const g = this.genome;
    const ih = [];
    let off = 0;
    for (let h = 0; h < HIDDEN; h++) {
      const row = [];
      for (let i = 0; i < INPUTS; i++) row.push(g[off++]);
      ih.push(row);
    }
    const hb = [];
    for (let h = 0; h < HIDDEN; h++) hb.push(g[INPUTS * HIDDEN + h]);
    const ho = [];
    for (let h = 0; h < HIDDEN; h++) ho.push(g[INPUTS * HIDDEN + HIDDEN + h]);
    const bo = g[g.length - 1];
    return { ih, hb, ho, bo };
  }
}