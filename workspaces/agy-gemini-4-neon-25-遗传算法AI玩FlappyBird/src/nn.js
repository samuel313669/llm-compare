(function (root) {
  'use strict';

  /**
   * Deterministic Mulberry32 PRNG returning values in [0, 1).
   * Falls back to Math.random when seed is omitted or null.
   * @param {number|string|null|undefined} seed
   * @returns {function(): number}
   */
  function createRng(seed) {
    if (seed === undefined || seed === null) {
      return Math.random;
    }

    let state;
    if (typeof seed === 'string') {
      state = 2166136261;
      for (let i = 0; i < seed.length; i++) {
        state ^= seed.charCodeAt(i);
        state = Math.imul(state, 16777619);
      }
      state >>>= 0;
    } else {
      state = Number(seed) >>> 0;
    }

    return function mulberry32() {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Standard normal N(0, 1) sample via Box-Muller transform.
   * Stateless with respect to global scope so deterministic RNG streams stay isolated.
   * @param {function(): number} [rng=Math.random]
   * @returns {number}
   */
  function gaussianRandom(rng = Math.random) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    const rawU1 = rand();
    const u1 = Number.isFinite(rawU1) ? Math.max(1e-12, Math.min(1, rawU1)) : 1e-12;
    const rawU2 = rand();
    const u2 = Number.isFinite(rawU2) ? rawU2 : 0;
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  }

  /**
   * Hyperbolic tangent activation function.
   * @param {number} x
   * @returns {number}
   */
  function tanh(x) {
    return Math.tanh(x);
  }

  /**
   * Rectified Linear Unit activation function.
   * @param {number} x
   * @returns {number}
   */
  function relu(x) {
    return x > 0 ? x : 0;
  }

  /**
   * Numerically stable logistic sigmoid activation function.
   * @param {number} x
   * @returns {number}
   */
  function sigmoid(x) {
    if (x >= 0) {
      return 1 / (1 + Math.exp(-x));
    }
    const ex = Math.exp(x);
    return ex / (1 + ex);
  }

  /**
   * Descriptors for the 5 normalized Flappy Bird input features.
   */
  const INPUT_FEATURE_LABELS = Object.freeze([
    Object.freeze({ key: 'birdY', label: '小鸟高度 Y', shortLabel: 'Y' }),
    Object.freeze({ key: 'birdVy', label: '垂直速度 Vy', shortLabel: 'Vy' }),
    Object.freeze({ key: 'pipeDx', label: '管道距离 ΔX', shortLabel: 'ΔX' }),
    Object.freeze({ key: 'gapTop', label: '上缺口 Top', shortLabel: 'Top' }),
    Object.freeze({ key: 'gapBottom', label: '下缺口 Bot', shortLabel: 'Bot' }),
  ]);

  function copyIntoTypedArray(target, source, name) {
    if (!source || typeof source.length !== 'number' || source.length !== target.length) {
      throw new RangeError(
        `Invalid ${name} length: expected ${target.length}, received ${source ? source.length : source}`
      );
    }
    for (let i = 0; i < target.length; i++) {
      const v = source[i];
      target[i] = Number.isFinite(v) ? v : 0;
    }
  }

  /**
   * Lightweight single-hidden-layer feedforward Multi-Layer Perceptron (MLP).
   * Default topology: 5 -> 6 -> 1 (43 parameters).
   */
  class NeuralNetwork {
    /**
     * @param {number} [inputCount=5]
     * @param {number} [hiddenCount=6]
     * @param {number} [outputCount=1]
     * @param {Object} [options={}]
     * @param {'tanh'|'relu'} [options.activation='tanh']
     * @param {boolean} [options.skipInit=false]
     * @param {function(): number} [options.rng]
     * @param {number|string} [options.seed]
     */
    constructor(inputCount = 5, hiddenCount = 6, outputCount = 1, options = {}) {
      if (!Number.isInteger(inputCount) || inputCount <= 0) {
        throw new RangeError(`inputCount must be a positive integer, received ${inputCount}`);
      }
      if (!Number.isInteger(hiddenCount) || hiddenCount <= 0) {
        throw new RangeError(`hiddenCount must be a positive integer, received ${hiddenCount}`);
      }
      if (!Number.isInteger(outputCount) || outputCount <= 0) {
        throw new RangeError(`outputCount must be a positive integer, received ${outputCount}`);
      }

      const opts = options && typeof options === 'object' ? options : {};

      this.inputCount = inputCount;
      this.hiddenCount = hiddenCount;
      this.outputCount = outputCount;
      this.activation = opts.activation === 'relu' ? 'relu' : 'tanh';

      // Flattened row-major parameter storage:
      // wIH[h * inputCount + i], wHO[o * hiddenCount + h]
      this.wIH = new Float64Array(hiddenCount * inputCount);
      this.bH = new Float64Array(hiddenCount);
      this.wHO = new Float64Array(outputCount * hiddenCount);
      this.bO = new Float64Array(outputCount);

      // Cached activation buffers for zero-allocation forward passes & UI visualization
      this.lastInputs = new Float64Array(inputCount);
      this.lastHidden = new Float64Array(hiddenCount);
      this.lastOutputs = new Float64Array(outputCount);

      if (!opts.skipInit) {
        const rng = typeof opts.rng === 'function'
          ? opts.rng
          : (opts.seed !== undefined && opts.seed !== null ? createRng(opts.seed) : Math.random);

        const scaleIH = Math.sqrt(2 / (inputCount + hiddenCount));
        const scaleHO = Math.sqrt(2 / (hiddenCount + outputCount));

        for (let i = 0; i < this.wIH.length; i++) {
          this.wIH[i] = gaussianRandom(rng) * scaleIH;
        }
        for (let i = 0; i < this.bH.length; i++) {
          this.bH[i] = gaussianRandom(rng) * 0.3;
        }
        for (let i = 0; i < this.wHO.length; i++) {
          this.wHO[i] = gaussianRandom(rng) * scaleHO;
        }
        for (let i = 0; i < this.bO.length; i++) {
          this.bO[i] = gaussianRandom(rng) * 0.35;
        }
      }
    }

    /**
     * Total trainable scalar parameter count (43 for 5-6-1).
     * @returns {number}
     */
    get parameterCount() {
      return this.wIH.length + this.bH.length + this.wHO.length + this.bO.length;
    }

    /**
     * Forward propagation pass. Updates cached activation buffers in-place without GC allocations.
     * @param {ArrayLike<number>} inputs
     * @returns {number} Primary output activation in (0, 1)
     */
    forward(inputs) {
      const inputCount = this.inputCount;
      if (!inputs || typeof inputs.length !== 'number' || inputs.length < inputCount) {
        throw new RangeError(
          `Expected at least ${inputCount} input values, received ${inputs ? inputs.length : inputs}`
        );
      }

      const lastInputs = this.lastInputs;
      for (let i = 0; i < inputCount; i++) {
        const v = inputs[i];
        lastInputs[i] = Number.isFinite(v) ? v : 0;
      }

      const hiddenCount = this.hiddenCount;
      const wIH = this.wIH;
      const bH = this.bH;
      const lastHidden = this.lastHidden;
      const useRelu = this.activation === 'relu';

      for (let h = 0; h < hiddenCount; h++) {
        let sum = bH[h];
        const rowOffset = h * inputCount;
        for (let i = 0; i < inputCount; i++) {
          sum += wIH[rowOffset + i] * lastInputs[i];
        }
        lastHidden[h] = useRelu ? (sum > 0 ? sum : 0) : Math.tanh(sum);
      }

      const outputCount = this.outputCount;
      const wHO = this.wHO;
      const bO = this.bO;
      const lastOutputs = this.lastOutputs;

      for (let o = 0; o < outputCount; o++) {
        let sum = bO[o];
        const rowOffset = o * hiddenCount;
        for (let h = 0; h < hiddenCount; h++) {
          sum += wHO[rowOffset + h] * lastHidden[h];
        }
        lastOutputs[o] = sigmoid(sum);
      }

      return lastOutputs[0];
    }

    /**
     * Evaluates the network and returns true when the bird should flap (output > 0.5).
     * @param {ArrayLike<number>} inputs
     * @returns {boolean}
     */
    decide(inputs) {
      return this.forward(inputs) > 0.5;
    }

    /**
     * Creates a deep independent copy including parameters, activation type, and cached activations.
     * @returns {NeuralNetwork}
     */
    clone() {
      const copy = new NeuralNetwork(this.inputCount, this.hiddenCount, this.outputCount, {
        activation: this.activation,
        skipInit: true,
      });
      copy.wIH.set(this.wIH);
      copy.bH.set(this.bH);
      copy.wHO.set(this.wHO);
      copy.bO.set(this.bO);
      copy.lastInputs.set(this.lastInputs);
      copy.lastHidden.set(this.lastHidden);
      copy.lastOutputs.set(this.lastOutputs);
      return copy;
    }

    /**
     * Flattens all weights and biases into a new Float64Array: [...wIH, ...bH, ...wHO, ...bO].
     * @returns {Float64Array}
     */
    getGenome() {
      const genome = new Float64Array(this.parameterCount);
      let offset = 0;
      genome.set(this.wIH, offset);
      offset += this.wIH.length;
      genome.set(this.bH, offset);
      offset += this.bH.length;
      genome.set(this.wHO, offset);
      offset += this.wHO.length;
      genome.set(this.bO, offset);
      return genome;
    }

    /**
     * Loads a flattened parameter genome into wIH, bH, wHO, and bO.
     * @param {ArrayLike<number>} genome
     * @returns {NeuralNetwork}
     */
    setGenome(genome) {
      const expected = this.parameterCount;
      if (!genome || typeof genome.length !== 'number' || genome.length !== expected) {
        throw new RangeError(
          `Genome length mismatch: expected ${expected}, received ${genome ? genome.length : genome}`
        );
      }

      let offset = 0;
      for (let i = 0; i < this.wIH.length; i++, offset++) {
        const v = genome[offset];
        this.wIH[i] = Number.isFinite(v) ? v : 0;
      }
      for (let i = 0; i < this.bH.length; i++, offset++) {
        const v = genome[offset];
        this.bH[i] = Number.isFinite(v) ? v : 0;
      }
      for (let i = 0; i < this.wHO.length; i++, offset++) {
        const v = genome[offset];
        this.wHO[i] = Number.isFinite(v) ? v : 0;
      }
      for (let i = 0; i < this.bO.length; i++, offset++) {
        const v = genome[offset];
        this.bO[i] = Number.isFinite(v) ? v : 0;
      }

      return this;
    }

    /**
     * Returns an immutable-friendly plain JS snapshot for network topology visualization.
     * @returns {Object}
     */
    getSnapshot() {
      return {
        inputCount: this.inputCount,
        hiddenCount: this.hiddenCount,
        outputCount: this.outputCount,
        activation: this.activation,
        inputs: Array.from(this.lastInputs),
        hidden: Array.from(this.lastHidden),
        outputs: Array.from(this.lastOutputs),
        wIH: Array.from(this.wIH),
        bH: Array.from(this.bH),
        wHO: Array.from(this.wHO),
        bO: Array.from(this.bO),
        shouldFlap: this.lastOutputs[0] > 0.5,
      };
    }

    /**
     * Serializes network topology, weights, biases, and last activations to a plain JSON object.
     * @returns {Object}
     */
    toJSON() {
      return {
        inputCount: this.inputCount,
        hiddenCount: this.hiddenCount,
        outputCount: this.outputCount,
        activation: this.activation,
        wIH: Array.from(this.wIH),
        bH: Array.from(this.bH),
        wHO: Array.from(this.wHO),
        bO: Array.from(this.bO),
        lastInputs: Array.from(this.lastInputs),
        lastHidden: Array.from(this.lastHidden),
        lastOutputs: Array.from(this.lastOutputs),
      };
    }

    /**
     * Reconstructs a NeuralNetwork instance from serialized JSON data or string.
     * @param {Object|string} data
     * @returns {NeuralNetwork}
     */
    static fromJSON(data) {
      const parsed = typeof data === 'string' ? JSON.parse(data) : data;
      if (!parsed || typeof parsed !== 'object') {
        throw new TypeError('Invalid NeuralNetwork JSON data');
      }

      const nn = new NeuralNetwork(
        parsed.inputCount,
        parsed.hiddenCount,
        parsed.outputCount,
        {
          activation: parsed.activation,
          skipInit: true,
        }
      );

      if (Array.isArray(parsed.genome) || ArrayBuffer.isView(parsed.genome)) {
        nn.setGenome(parsed.genome);
      } else {
        copyIntoTypedArray(nn.wIH, parsed.wIH, 'wIH');
        copyIntoTypedArray(nn.bH, parsed.bH, 'bH');
        copyIntoTypedArray(nn.wHO, parsed.wHO, 'wHO');
        copyIntoTypedArray(nn.bO, parsed.bO, 'bO');
      }

      const savedInputs = parsed.lastInputs || parsed.inputs;
      const savedHidden = parsed.lastHidden || parsed.hidden;
      const savedOutputs = parsed.lastOutputs || parsed.outputs;

      if (savedInputs && savedInputs.length === nn.inputCount) {
        copyIntoTypedArray(nn.lastInputs, savedInputs, 'lastInputs');
      }
      if (savedHidden && savedHidden.length === nn.hiddenCount) {
        copyIntoTypedArray(nn.lastHidden, savedHidden, 'lastHidden');
      }
      if (savedOutputs && savedOutputs.length === nn.outputCount) {
        copyIntoTypedArray(nn.lastOutputs, savedOutputs, 'lastOutputs');
      }

      return nn;
    }
  }

  const exportsObj = {
    NeuralNetwork,
    INPUT_FEATURE_LABELS,
    tanh,
    sigmoid,
    relu,
    gaussianRandom,
    createRng,
  };

  if (typeof module !== 'undefined' && module && module.exports && typeof require === 'function') {
    module.exports = exportsObj;
  } else {
    root.NeuroFlappy = root.NeuroFlappy || {};
    Object.assign(root.NeuroFlappy, exportsObj);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
