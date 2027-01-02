/* ZenGo 形势热力：多尺度指数衰减辐射、连通松弛、领地归属与叫吃扫描 */
(function (root) {
  'use strict';

  const EMPTY = 0;
  const BLACK = 1;
  const WHITE = 2;

  const DEFAULT_SCALES = [1.35, 2.8, 5.2];
  const STONE_FLOOR = 1.35;
  const STONE_EXTRA = 0.85;
  const RELAX_SELF = 1.0;
  const RELAX_SAME = 0.64;
  const RELAX_EMPTY = 0.16;
  const RELAX_STONE = 0.42;
  const SAME_EPS = 0.04;
  const DEFAULT_THRESHOLD = 0.18;
  const NORM_FLOOR = 8.75;

  const neighborCache = Object.create(null);
  const kernelCache = Object.create(null);
  const scratchCache = Object.create(null);
  const scanCache = Object.create(null);

  function clampSize(size) {
    const s = size | 0;
    return s > 1 ? s : 19;
  }

  function defaultKomi(komi) {
    if (komi == null || komi === '') return 7.5;
    const k = +komi;
    return isFinite(k) ? k : 7.5;
  }

  function defaultTemperature(size) {
    if (size <= 9) return 8;
    if (size <= 13) return 10;
    return 12;
  }

  function defaultIterations(size) {
    if (size <= 9) return 8;
    if (size <= 13) return 10;
    return 12;
  }

  function getNeighbors(size) {
    if (neighborCache[size]) return neighborCache[size];
    const n = size * size;
    const off = new Int16Array(n * 4);
    const cnt = new Uint8Array(n);
    for (let p = 0; p < n; p++) {
      const x = p % size;
      const y = (p / size) | 0;
      let k = 0;
      const base = p << 2;
      if (x > 0) off[base + k++] = p - 1;
      if (x + 1 < size) off[base + k++] = p + 1;
      if (y > 0) off[base + k++] = p - size;
      if (y + 1 < size) off[base + k++] = p + size;
      cnt[p] = k;
    }
    const packed = { off: off, cnt: cnt };
    neighborCache[size] = packed;
    return packed;
  }

  function scaleKey(scales) {
    let key = '';
    for (let i = 0; i < scales.length; i++) {
      if (i) key += ',';
      key += scales[i];
    }
    return key;
  }

  function buildKernel(size, scales) {
    const span = size * 2 - 1;
    const kernel = new Float32Array(span * span);
    const nScales = scales.length;
    for (let dy = 1 - size; dy <= size - 1; dy++) {
      const row = (dy + size - 1) * span;
      for (let dx = 1 - size; dx <= size - 1; dx++) {
        const dist = Math.sqrt(dx * dx + dy * dy);
        let acc = 0;
        for (let s = 0; s < nScales; s++) {
          acc += Math.exp(-dist / scales[s]);
        }
        kernel[row + (dx + size - 1)] = acc;
      }
    }
    return { span: span, data: kernel };
  }

  function getKernel(size, scales) {
    const key = size + '|' + scaleKey(scales);
    if (kernelCache[key]) return kernelCache[key];
    const built = buildKernel(size, scales);
    kernelCache[key] = built;
    return built;
  }

  function getScratch(size) {
    if (scratchCache[size]) return scratchCache[size];
    const n = size * size;
    const buf = {
      fieldA: new Float32Array(n),
      fieldB: new Float32Array(n),
      contour: new Float32Array(n),
      contourTmp: new Float32Array(n),
      clamp: new Float32Array(n),
    };
    scratchCache[size] = buf;
    return buf;
  }

  function getScanBuf(size) {
    if (scanCache[size]) return scanCache[size];
    const n = size * size;
    const buf = {
      seen: new Uint8Array(n),
      libSeen: new Uint8Array(n),
      stack: new Int16Array(n),
    };
    scanCache[size] = buf;
    return buf;
  }

  function resolveScales(opts) {
    if (opts && opts.scales && opts.scales.length) {
      const src = opts.scales;
      const out = new Array(src.length);
      for (let i = 0; i < src.length; i++) {
        const v = +src[i];
        out[i] = v > 0.05 ? v : DEFAULT_SCALES[Math.min(i, DEFAULT_SCALES.length - 1)];
      }
      return out;
    }
    return DEFAULT_SCALES;
  }

  function radiate(board, size, field, kernelPack) {
    const n = size * size;
    const span = kernelPack.span;
    const kernel = kernelPack.data;
    const origin = size - 1;
    field.fill(0);
    for (let sy = 0; sy < size; sy++) {
      const srow = sy * size;
      for (let sx = 0; sx < size; sx++) {
        const stone = board[srow + sx];
        if (!stone) continue;
        const sign = stone === BLACK ? 1 : -1;
        for (let y = 0; y < size; y++) {
          const krow = (y - sy + origin) * span;
          const brow = y * size;
          const dx0 = origin - sx;
          for (let x = 0; x < size; x++) {
            field[brow + x] += sign * kernel[krow + dx0 + x];
          }
        }
      }
    }
    for (let p = 0; p < n; p++) {
      const c = board[p];
      if (!c) continue;
      const sign = c === BLACK ? 1 : -1;
      const mag = Math.abs(field[p]) + STONE_EXTRA;
      field[p] = sign * (mag < STONE_FLOOR ? STONE_FLOOR : mag);
    }
  }

  function relax(board, size, src, dst, clamp, iterations) {
    const n = size * size;
    const nbr = getNeighbors(size);
    const off = nbr.off;
    const cnt = nbr.cnt;
    let a = src;
    let b = dst;
    for (let it = 0; it < iterations; it++) {
      for (let p = 0; p < n; p++) {
        if (board[p]) {
          b[p] = clamp[p];
          continue;
        }
        const v = a[p];
        let acc = v * RELAX_SELF;
        let wsum = RELAX_SELF;
        const base = p << 2;
        const kmax = cnt[p];
        for (let i = 0; i < kmax; i++) {
          const q = off[base + i];
          const nq = a[q];
          let w;
          if (board[q]) w = RELAX_STONE;
          else if ((v > SAME_EPS && nq > SAME_EPS) || (v < -SAME_EPS && nq < -SAME_EPS)) w = RELAX_SAME;
          else w = RELAX_EMPTY;
          acc += nq * w;
          wsum += w;
        }
        b[p] = acc / wsum;
      }
      const tmp = a;
      a = b;
      b = tmp;
    }
    return a;
  }

  function normalizeField(board, size, field) {
    const n = size * size;
    let maxAbs = 0;
    for (let p = 0; p < n; p++) {
      const a = field[p] < 0 ? -field[p] : field[p];
      if (a > maxAbs) maxAbs = a;
    }
    if (maxAbs > 1e-8) {
      const denom = maxAbs > NORM_FLOOR ? maxAbs : NORM_FLOOR;
      const inv = 1 / denom;
      for (let p = 0; p < n; p++) {
        let v = field[p] * inv;
        if (v > 1) v = 1;
        else if (v < -1) v = -1;
        field[p] = v;
      }
    } else {
      field.fill(0);
    }
    for (let p = 0; p < n; p++) {
      const c = board[p];
      if (c === BLACK) field[p] = 1;
      else if (c === WHITE) field[p] = -1;
    }
  }

  function smoothContour(board, size, field, out, tmp) {
    const n = size * size;
    const nbr = getNeighbors(size);
    const off = nbr.off;
    const cnt = nbr.cnt;
    for (let pass = 0; pass < 2; pass++) {
      const src = pass === 0 ? field : tmp;
      const dst = pass === 0 ? tmp : out;
      for (let p = 0; p < n; p++) {
        if (board[p]) {
          dst[p] = board[p] === BLACK ? 1 : -1;
          continue;
        }
        let acc = src[p] * 4;
        let w = 4;
        const base = p << 2;
        const kmax = cnt[p];
        for (let i = 0; i < kmax; i++) {
          acc += src[off[base + i]] * 2;
          w += 2;
        }
        const x = p % size;
        const y = (p / size) | 0;
        if (x > 0 && y > 0) {
          acc += src[p - size - 1];
          w += 1;
        }
        if (x + 1 < size && y > 0) {
          acc += src[p - size + 1];
          w += 1;
        }
        if (x > 0 && y + 1 < size) {
          acc += src[p + size - 1];
          w += 1;
        }
        if (x + 1 < size && y + 1 < size) {
          acc += src[p + size + 1];
          w += 1;
        }
        dst[p] = acc / w;
      }
    }
    for (let p = 0; p < n; p++) {
      let v = out[p];
      if (v > 1) v = 1;
      else if (v < -1) v = -1;
      out[p] = v;
    }
  }

  function computeInfluence(board, size, komi, opts) {
    size = clampSize(size);
    komi = defaultKomi(komi);
    opts = opts || {};
    const n = size * size;
    const srcBoard = board && board.length >= n ? board : new Uint8Array(n);
    const scales = resolveScales(opts);
    const kernelPack = getKernel(size, scales);
    const scratch = getScratch(size);
    let iterations = opts.iterations != null ? (opts.iterations | 0) : defaultIterations(size);
    if (iterations < 8) iterations = 8;
    if (iterations > 14) iterations = 14;
    const threshold = opts.threshold != null && isFinite(+opts.threshold)
      ? +opts.threshold
      : DEFAULT_THRESHOLD;
    const temperature = opts.temperature != null && +opts.temperature > 0.5
      ? +opts.temperature
      : defaultTemperature(size);

    radiate(srcBoard, size, scratch.fieldA, kernelPack);
    for (let p = 0; p < n; p++) scratch.clamp[p] = scratch.fieldA[p];

    const relaxed = relax(
      srcBoard,
      size,
      scratch.fieldA,
      scratch.fieldB,
      scratch.clamp,
      iterations
    );

    const field = new Float32Array(n);
    field.set(relaxed);
    normalizeField(srcBoard, size, field);

    const owner = new Int8Array(n);
    let blackStones = 0;
    let whiteStones = 0;
    let blackTerr = 0;
    let whiteTerr = 0;
    for (let p = 0; p < n; p++) {
      const c = srcBoard[p];
      if (c === BLACK) {
        owner[p] = 1;
        blackStones++;
      } else if (c === WHITE) {
        owner[p] = -1;
        whiteStones++;
      } else if (field[p] > threshold) {
        owner[p] = 1;
        blackTerr++;
      } else if (field[p] < -threshold) {
        owner[p] = -1;
        whiteTerr++;
      } else {
        owner[p] = 0;
      }
    }

    const secure = estimateSecureTerritory(srcBoard, size);
    const blackSoft = Math.max(0, blackTerr - secure.black);
    const whiteSoft = Math.max(0, whiteTerr - secure.white);
    const blackEst = blackStones + secure.black + blackSoft * 0.38;
    const whiteEst = whiteStones + secure.white + whiteSoft * 0.38;
    const leadBlack = blackEst - (whiteEst + komi);
    const temp = Math.max(temperature, size * 0.95);
    let winrateEst = 1 / (1 + Math.exp(-leadBlack / temp));
    if (winrateEst < 0) winrateEst = 0;
    else if (winrateEst > 1) winrateEst = 1;

    const contour = new Float32Array(n);
    smoothContour(srcBoard, size, field, scratch.contour, scratch.contourTmp);
    contour.set(scratch.contour);

    return {
      field: field,
      owner: owner,
      blackEst: blackEst,
      whiteEst: whiteEst,
      leadBlack: leadBlack,
      winrateEst: winrateEst,
      contour: contour,
    };
  }

  function estimateSecureTerritory(board, size) {
    const n = size * size;
    const nbr = getNeighbors(size);
    const seen = new Uint8Array(n);
    let black = 0;
    let white = 0;
    for (let p = 0; p < n; p++) {
      if (board[p] || seen[p]) continue;
      const stack = [p];
      seen[p] = 1;
      let count = 0;
      let touchB = false;
      let touchW = false;
      while (stack.length) {
        const q = stack.pop();
        count++;
        const base = q << 2;
        const kmax = nbr.cnt[q];
        for (let i = 0; i < kmax; i++) {
          const r = nbr.off[base + i];
          if (!board[r]) {
            if (!seen[r]) {
              seen[r] = 1;
              stack.push(r);
            }
          } else if (board[r] === BLACK) touchB = true;
          else if (board[r] === WHITE) touchW = true;
        }
      }
      const openLimit = size * 2;
      if (touchB && !touchW) black += count <= openLimit ? count : count * 0.12;
      else if (touchW && !touchB) white += count <= openLimit ? count : count * 0.12;
    }
    return { black: black, white: white };
  }

  function scanAtari(board, size) {
    size = clampSize(size);
    const n = size * size;
    const srcBoard = board && board.length >= n ? board : new Uint8Array(n);
    const nbr = getNeighbors(size);
    const off = nbr.off;
    const cnt = nbr.cnt;
    const buf = getScanBuf(size);
    const seen = buf.seen;
    const libSeen = buf.libSeen;
    const stack = buf.stack;
    seen.fill(0);
    const groups = [];

    for (let start = 0; start < n; start++) {
      const color = srcBoard[start];
      if (!color || seen[start]) continue;

      let sp = 0;
      stack[sp++] = start;
      seen[start] = 1;
      const stones = [];
      const liberties = [];
      libSeen.fill(0);

      while (sp) {
        const p = stack[--sp];
        stones.push(p);
        const base = p << 2;
        const kmax = cnt[p];
        for (let i = 0; i < kmax; i++) {
          const q = off[base + i];
          const v = srcBoard[q];
          if (v === EMPTY) {
            if (!libSeen[q]) {
              libSeen[q] = 1;
              liberties.push(q);
            }
          } else if (v === color && !seen[q]) {
            seen[q] = 1;
            stack[sp++] = q;
          }
        }
      }

      const libertyCount = liberties.length;
      if (libertyCount === 1 || libertyCount === 2) {
        groups.push({
          color: color,
          stones: stones,
          liberties: liberties,
          libertyCount: libertyCount,
          escape: libertyCount === 1 ? liberties[0] : liberties.slice(),
        });
      }
    }
    return groups;
  }

  function estimateScore(board, size, komi) {
    return computeInfluence(board, size, komi);
  }

  const api = {
    computeInfluence: computeInfluence,
    scanAtari: scanAtari,
    estimateScore: estimateScore,
  };

  if (typeof window !== 'undefined') {
    window.ZenGoHeatmap = api;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.ZenGoHeatmap = api;
  }
  if (root) {
    root.ZenGoHeatmap = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
