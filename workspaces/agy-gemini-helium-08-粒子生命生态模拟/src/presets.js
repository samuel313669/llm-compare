(function (global) {
  'use strict';

  const MAX_SPECIES = 6;

  const SPECIES_PALETTE = Object.freeze([
    Object.freeze({ id: 0, name: '电光青', en: 'Cyan',    hex: '#00f0ff', rgb: Object.freeze([0, 240, 255]),   coreHex: '#d9fbff' }),
    Object.freeze({ id: 1, name: '霓虹品', en: 'Magenta', hex: '#ff3d9a', rgb: Object.freeze([255, 61, 154]),  coreHex: '#ffe0ef' }),
    Object.freeze({ id: 2, name: '荧光翠', en: 'Lime',    hex: '#3dff8b', rgb: Object.freeze([61, 255, 139]),  coreHex: '#dcffea' }),
    Object.freeze({ id: 3, name: '炽耀金', en: 'Amber',   hex: '#ffb830', rgb: Object.freeze([255, 184, 48]),  coreHex: '#fff3d4' }),
    Object.freeze({ id: 4, name: '极光紫', en: 'Violet',  hex: '#9d6bff', rgb: Object.freeze([157, 107, 255]), coreHex: '#ede3ff' }),
    Object.freeze({ id: 5, name: '珊瑚绯', en: 'Coral',   hex: '#ff5e57', rgb: Object.freeze([255, 94, 87]),   coreHex: '#ffe3e1' })
  ]);

  function clampUnit(value) {
    if (!Number.isFinite(value)) return 0;
    const clamped = value < -1 ? -1 : (value > 1 ? 1 : value);
    const rounded = Math.round(clamped * 100) / 100;
    return Object.is(rounded, -0) ? 0 : rounded;
  }

  function normalizeSpeciesCount(k) {
    if (!Number.isFinite(k)) return MAX_SPECIES;
    const count = Math.floor(k);
    if (count < 1) return 1;
    if (count > MAX_SPECIES) return MAX_SPECIES;
    return count;
  }

  function freezeMatrix(rows) {
    return Object.freeze(rows.map(function (row) {
      return Object.freeze(row.map(clampUnit));
    }));
  }

  const PRESETS = Object.freeze([
    Object.freeze({
      id: 'snakes',
      name: '捕食链',
      en: 'Snakes',
      subtitle: '首尾相追的游蛇群落，形成蜿蜒穿梭的循环捕食链',
      spawnPattern: 'uniform',
      recommended: Object.freeze({
        rMax: 96,
        beta: 0.28,
        friction: 0.14,
        timeScale: 1.0,
        forceStrength: 5.5,
        coreStrength: 2.2,
        boundaryMode: 'wrap'
      }),
      matrices: Object.freeze({
        6: freezeMatrix([
          [ 0.74,  0.86, -0.14, -0.22, -0.18, -0.58],
          [-0.56,  0.76,  0.82,  0.10, -0.20, -0.16],
          [-0.20, -0.60,  0.72,  0.88, -0.12, -0.22],
          [-0.18, -0.16, -0.54,  0.78,  0.84,  0.08],
          [-0.22, -0.20, -0.14, -0.62,  0.74,  0.80],
          [ 0.85, -0.18, -0.22, -0.12, -0.56,  0.75]
        ]),
        5: freezeMatrix([
          [ 0.74,  0.86, -0.16, -0.20, -0.58],
          [-0.54,  0.76,  0.82,  0.08, -0.18],
          [-0.20, -0.62,  0.72,  0.88, -0.14],
          [-0.14, -0.18, -0.56,  0.78,  0.84],
          [ 0.82, -0.16, -0.22, -0.60,  0.74]
        ])
      })
    }),
    Object.freeze({
      id: 'cells',
      name: '细胞共生',
      en: 'Cells',
      subtitle: '强核排斥与双层膜共生，自组织出脉动分裂的细胞群',
      spawnPattern: 'uniform',
      recommended: Object.freeze({
        rMax: 84,
        beta: 0.34,
        friction: 0.22,
        timeScale: 1.0,
        forceStrength: 3.6,
        coreStrength: 3.6,
        boundaryMode: 'wrap'
      }),
      matrices: Object.freeze({
        6: freezeMatrix([
          [ 0.48,  0.54, -0.42, -0.34, -0.46, -0.30],
          [ 0.28,  0.42, -0.30,  0.22, -0.34, -0.18],
          [-0.42, -0.32,  0.50,  0.52, -0.44, -0.36],
          [-0.32,  0.14,  0.26,  0.44, -0.30,  0.18],
          [-0.46, -0.30, -0.44, -0.32,  0.46,  0.56],
          [-0.28,  0.16, -0.36, -0.18,  0.24,  0.42]
        ]),
        5: freezeMatrix([
          [ 0.48,  0.52, -0.44, -0.32,  0.28],
          [ 0.26,  0.42,  0.20, -0.30, -0.38],
          [-0.42, -0.32,  0.50,  0.54, -0.34],
          [-0.30,  0.22,  0.28,  0.44,  0.26],
          [-0.36,  0.34,  0.18, -0.30,  0.46]
        ])
      })
    }),
    Object.freeze({
      id: 'galaxy',
      name: '星系旋涡',
      en: 'Galaxy',
      subtitle: '柔和引力核与切向旋臂，勾勒出优雅旋转的星系涡流',
      spawnPattern: 'disk',
      recommended: Object.freeze({
        rMax: 108,
        beta: 0.30,
        friction: 0.14,
        timeScale: 0.95,
        forceStrength: 2.8,
        coreStrength: 3.3,
        boundaryMode: 'wrap'
      }),
      matrices: Object.freeze({
        6: freezeMatrix([
          [ 0.38,  0.62, -0.18, -0.32, -0.28, -0.40],
          [ 0.26,  0.28,  0.68, -0.22, -0.36, -0.34],
          [-0.24,  0.18,  0.26,  0.70, -0.24, -0.38],
          [-0.30, -0.26,  0.14,  0.24,  0.68, -0.22],
          [-0.28, -0.34, -0.28,  0.16,  0.26,  0.66],
          [ 0.64, -0.28, -0.36, -0.24,  0.14,  0.30]
        ]),
        5: freezeMatrix([
          [ 0.38,  0.64, -0.20, -0.32, -0.42],
          [ 0.24,  0.28,  0.70, -0.26, -0.36],
          [-0.26,  0.18,  0.26,  0.72, -0.28],
          [-0.32, -0.28,  0.16,  0.24,  0.68],
          [ 0.66, -0.26, -0.34,  0.14,  0.30]
        ])
      })
    }),
    Object.freeze({
      id: 'chaos',
      name: '混沌汤',
      en: 'Chaos',
      subtitle: '强吸引与急排斥激烈交织，不断迸发重组的高能原汤',
      spawnPattern: 'uniform',
      recommended: Object.freeze({
        rMax: 92,
        beta: 0.26,
        friction: 0.10,
        timeScale: 1.15,
        forceStrength: 6.0,
        coreStrength: 2.0,
        boundaryMode: 'wrap'
      }),
      matrices: Object.freeze({
        6: freezeMatrix([
          [ 0.22, -0.86,  0.92, -0.34,  0.76, -0.68],
          [ 0.88, -0.28, -0.78,  0.84, -0.42,  0.64],
          [-0.72,  0.94,  0.18, -0.82,  0.58,  0.36],
          [ 0.66, -0.64,  0.86, -0.36, -0.88,  0.74],
          [-0.84,  0.72, -0.46,  0.90,  0.26, -0.76],
          [ 0.54,  0.48, -0.92, -0.58,  0.82, -0.24]
        ]),
        5: freezeMatrix([
          [ 0.20, -0.88,  0.90, -0.38,  0.76],
          [ 0.86, -0.30, -0.74,  0.84, -0.48],
          [-0.68,  0.92,  0.16, -0.82,  0.62],
          [ 0.72, -0.62,  0.88, -0.34, -0.86],
          [-0.84,  0.66, -0.52,  0.94,  0.24]
        ])
      })
    })
  ]);

  function clearMatrix() {
    const matrix = new Array(MAX_SPECIES);
    for (let i = 0; i < MAX_SPECIES; i++) {
      matrix[i] = [0, 0, 0, 0, 0, 0];
    }
    return matrix;
  }

  function getPresetById(id) {
    for (let i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].id === id) {
        return PRESETS[i];
      }
    }
    return PRESETS[0];
  }

  function getMatrixForSpecies(preset, k) {
    const targetPreset = preset && preset.matrices ? preset : PRESETS[0];
    const count = normalizeSpeciesCount(k);
    const source = targetPreset.matrices[count] || targetPreset.matrices[MAX_SPECIES] || targetPreset.matrices[5];
    const result = clearMatrix();
    for (let i = 0; i < count; i++) {
      const row = source && source[i];
      for (let j = 0; j < count; j++) {
        result[i][j] = row && Number.isFinite(row[j]) ? clampUnit(row[j]) : 0;
      }
    }
    return result;
  }

  function hashSeed(seed) {
    if (typeof seed === 'number' && Number.isFinite(seed)) {
      return (seed >>> 0) || 1;
    }
    const text = String(seed);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) || 1;
  }

  function createRng(seed) {
    if (seed === undefined || seed === null) {
      return Math.random;
    }
    let state = hashSeed(seed);
    return function () {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function sampleRange(rng, min, max) {
    return clampUnit(min + rng() * (max - min));
  }

  function sampleBalancedOffDiagonal(rng) {
    const roll = rng();
    if (roll < 0.12) {
      return sampleRange(rng, -0.12, 0.12);
    }
    if (roll < 0.56) {
      return rng() < 0.55 ? sampleRange(rng, 0.46, 0.96) : sampleRange(rng, 0.14, 0.46);
    }
    return rng() < 0.55 ? sampleRange(rng, -0.96, -0.46) : sampleRange(rng, -0.46, -0.14);
  }

  function sampleBalancedDiagonal(rng, symmetric) {
    const roll = rng();
    if (symmetric) {
      if (roll < 0.78) return sampleRange(rng, 0.45, 0.92);
      if (roll < 0.92) return sampleRange(rng, -0.68, -0.18);
      return sampleRange(rng, -0.12, 0.12);
    }
    if (roll < 0.65) return sampleRange(rng, 0.30, 0.90);
    if (roll < 0.90) return sampleRange(rng, -0.62, -0.14);
    return sampleRange(rng, -0.12, 0.12);
  }

  function ensureDynamicContrast(matrix, count, symmetric, rng) {
    if (count < 2) {
      if (matrix[0][0] === 0) {
        matrix[0][0] = rng() < 0.5 ? sampleRange(rng, 0.50, 0.85) : sampleRange(rng, -0.85, -0.50);
      }
      return;
    }

    const minStrong = Math.max(2, Math.ceil(count * 0.6));
    let strongPos = 0;
    let strongNeg = 0;
    const weakSlots = [];

    for (let i = 0; i < count; i++) {
      const startJ = symmetric ? i : 0;
      for (let j = startJ; j < count; j++) {
        const value = matrix[i][j];
        const weight = symmetric && i !== j ? 2 : 1;
        if (value > 0.45) {
          strongPos += weight;
        } else if (value < -0.45) {
          strongNeg += weight;
        } else {
          weakSlots.push([i, j]);
        }
      }
    }

    // Shuffle weak slots so forced accents distribute evenly.
    for (let i = weakSlots.length - 1; i > 0; i--) {
      const swap = Math.floor(rng() * (i + 1));
      const tmp = weakSlots[i];
      weakSlots[i] = weakSlots[swap];
      weakSlots[swap] = tmp;
    }

    let slotIdx = 0;
    while (strongPos < minStrong && slotIdx < weakSlots.length) {
      const pair = weakSlots[slotIdx++];
      const val = sampleRange(rng, 0.52, 0.94);
      matrix[pair[0]][pair[1]] = val;
      if (symmetric) matrix[pair[1]][pair[0]] = val;
      strongPos += symmetric && pair[0] !== pair[1] ? 2 : 1;
    }

    while (strongNeg < minStrong && slotIdx < weakSlots.length) {
      const pair = weakSlots[slotIdx++];
      const val = sampleRange(rng, -0.94, -0.52);
      matrix[pair[0]][pair[1]] = val;
      if (symmetric) matrix[pair[1]][pair[0]] = val;
      strongNeg += symmetric && pair[0] !== pair[1] ? 2 : 1;
    }

    // Fallback if every slot was already saturated with one sign.
    if (strongPos < minStrong) {
      const i = Math.floor(rng() * count);
      const j = (i + 1) % count;
      const val = sampleRange(rng, 0.55, 0.92);
      matrix[i][j] = val;
      if (symmetric) matrix[j][i] = val;
    }
    if (strongNeg < minStrong) {
      const i = Math.floor(rng() * count);
      const j = (i + (count > 2 ? 2 : 1)) % count;
      const val = sampleRange(rng, -0.92, -0.55);
      matrix[i][j] = val;
      if (symmetric) matrix[j][i] = val;
    }
  }

  function randomizeMatrix(speciesCount, options) {
    const count = normalizeSpeciesCount(speciesCount);
    const opts = options || {};
    const style = opts.style === 'symmetric' || opts.style === 'cyclic' ? opts.style : 'balanced';
    const rng = createRng(opts.seed);
    const matrix = clearMatrix();

    if (style === 'symmetric') {
      for (let i = 0; i < count; i++) {
        matrix[i][i] = sampleBalancedDiagonal(rng, true);
        for (let j = i + 1; j < count; j++) {
          const val = sampleBalancedOffDiagonal(rng);
          matrix[i][j] = val;
          matrix[j][i] = val;
        }
      }
      ensureDynamicContrast(matrix, count, true, rng);
      return matrix;
    }

    if (style === 'cyclic') {
      const order = [];
      for (let i = 0; i < count; i++) {
        order.push(i);
      }
      for (let i = order.length - 1; i > 0; i--) {
        const swap = Math.floor(rng() * (i + 1));
        const tmp = order[i];
        order[i] = order[swap];
        order[swap] = tmp;
      }
      const direction = rng() < 0.5 ? 1 : -1;

      for (let pos = 0; pos < count; pos++) {
        const rowSpecies = order[pos];
        const nextSpecies = order[(pos + direction + count) % count];
        const prevSpecies = order[(pos - direction + count) % count];

        for (let j = 0; j < count; j++) {
          if (j === rowSpecies) {
            matrix[rowSpecies][j] = sampleRange(rng, 0.50, 0.86);
          } else if (j === nextSpecies) {
            matrix[rowSpecies][j] = sampleRange(rng, 0.56, 0.94);
          } else if (j === prevSpecies) {
            matrix[rowSpecies][j] = sampleRange(rng, -0.78, -0.44);
          } else {
            matrix[rowSpecies][j] = rng() < 0.18
              ? sampleRange(rng, 0.10, 0.36)
              : sampleRange(rng, -0.46, 0.08);
          }
        }
      }
      ensureDynamicContrast(matrix, count, false, rng);
      return matrix;
    }

    // Default: 'balanced' asymmetric emergent rules
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < count; j++) {
        matrix[i][j] = i === j
          ? sampleBalancedDiagonal(rng, false)
          : sampleBalancedOffDiagonal(rng);
      }
    }
    ensureDynamicContrast(matrix, count, false, rng);
    return matrix;
  }

  function symmetrizeMatrix(matrix, k) {
    const count = normalizeSpeciesCount(k);
    const result = clearMatrix();
    for (let i = 0; i < MAX_SPECIES; i++) {
      const row = matrix && matrix[i];
      for (let j = 0; j < MAX_SPECIES; j++) {
        result[i][j] = row && Number.isFinite(row[j]) ? clampUnit(row[j]) : 0;
      }
    }
    for (let i = 0; i < count; i++) {
      result[i][i] = clampUnit(result[i][i]);
      for (let j = i + 1; j < count; j++) {
        const avg = clampUnit((result[i][j] + result[j][i]) / 2);
        result[i][j] = avg;
        result[j][i] = avg;
      }
    }
    return result;
  }

  function invertMatrix(matrix, k) {
    const count = normalizeSpeciesCount(k);
    const result = clearMatrix();
    for (let i = 0; i < MAX_SPECIES; i++) {
      const row = matrix && matrix[i];
      for (let j = 0; j < MAX_SPECIES; j++) {
        const val = row && Number.isFinite(row[j]) ? clampUnit(row[j]) : 0;
        result[i][j] = i < count && j < count ? clampUnit(-val) : val;
      }
    }
    return result;
  }

  global.ParticleLifePresets = Object.freeze({
    SPECIES_PALETTE,
    PRESETS,
    getPresetById,
    getMatrixForSpecies,
    randomizeMatrix,
    symmetrizeMatrix,
    invertMatrix,
    clearMatrix
  });
})(typeof window !== 'undefined' ? window : globalThis);
