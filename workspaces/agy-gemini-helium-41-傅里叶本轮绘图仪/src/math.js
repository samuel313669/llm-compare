/**
 * Standalone core mathematics module for Fourier Epicycles drawing.
 * Pure ES2020 JavaScript with zero external dependencies.
 * Attaches `FourierMath` to `globalThis` for both inline browser usage and tests.
 */
(function (root) {
  'use strict';

  const TWO_PI = Math.PI * 2;
  const EPS = 1e-9;

  /**
   * Checks whether a point object has finite numeric x and y coordinates.
   * @param {{x: number, y: number}} p
   * @returns {boolean}
   */
  function isFinitePoint(p) {
    return Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.y);
  }

  /**
   * Computes total Euclidean arc length of a polyline or closed loop.
   * Returns 0 for fewer than 2 points.
   * @param {Array<{x: number, y: number}>} points
   * @param {boolean} [closed=true]
   * @returns {number}
   */
  function computePathLength(points, closed = true) {
    if (!Array.isArray(points) || points.length < 2) {
      return 0;
    }

    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const p0 = points[i - 1];
      const p1 = points[i];
      length += Math.hypot(p1.x - p0.x, p1.y - p0.y);
    }

    if (closed) {
      const first = points[0];
      const last = points[points.length - 1];
      length += Math.hypot(first.x - last.x, first.y - last.y);
    }

    return length;
  }

  /**
   * Filters consecutive points closer than `minDist` to suppress freehand jitter.
   * Always preserves the first point and keeps the last point if it moved meaningfully.
   * @param {Array<{x: number, y: number}>} points
   * @param {number} [minDist=3]
   * @returns {Array<{x: number, y: number}>}
   */
  function simplifyStroke(points, minDist = 3) {
    if (!Array.isArray(points) || points.length === 0) {
      return [];
    }

    const first = points[0];
    const result = [{ x: first.x, y: first.y }];
    if (points.length === 1) {
      return result;
    }

    const minDistSq = minDist > 0 ? minDist * minDist : 0;
    let lastKept = first;

    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      const dx = p.x - lastKept.x;
      const dy = p.y - lastKept.y;
      if (dx * dx + dy * dy >= minDistSq) {
        result.push({ x: p.x, y: p.y });
        lastKept = p;
      }
    }

    const last = points[points.length - 1];
    const tail = result[result.length - 1];
    if (Math.hypot(last.x - tail.x, last.y - tail.y) > EPS) {
      result.push({ x: last.x, y: last.y });
    }

    return result;
  }

  /**
   * Resamples a closed curve into exactly `sampleCount` arc-length-uniform points.
   * Strips consecutive near-duplicate points (tolerance 1e-9) and avoids duplicating
   * the starting point at the end so the result is periodic mod `sampleCount`.
   * @param {Array<{x: number, y: number}>} points
   * @param {number} [sampleCount=200]
   * @returns {Array<{x: number, y: number}>}
   */
  function resampleClosedCurve(points, sampleCount = 200) {
    const count = Math.max(0, Math.floor(sampleCount));
    if (!Array.isArray(points) || points.length === 0 || count === 0) {
      return [];
    }

    // Deduplicate consecutive near-identical or non-finite vertices.
    const clean = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!isFinitePoint(p)) {
        continue;
      }
      if (clean.length === 0) {
        clean.push({ x: p.x, y: p.y });
      } else {
        const prev = clean[clean.length - 1];
        if (Math.hypot(p.x - prev.x, p.y - prev.y) > EPS) {
          clean.push({ x: p.x, y: p.y });
        }
      }
    }

    // Remove trailing vertices that coincide with the start vertex to avoid zero-length wrap segments.
    while (clean.length > 1) {
      const first = clean[0];
      const last = clean[clean.length - 1];
      if (Math.hypot(last.x - first.x, last.y - first.y) <= EPS) {
        clean.pop();
      } else {
        break;
      }
    }

    if (clean.length < 2) {
      return [];
    }

    // Build cumulative arc lengths including the closing segment from last back to first.
    const segCount = clean.length;
    const cumLen = new Array(segCount + 1);
    cumLen[0] = 0;
    for (let i = 0; i < segCount; i++) {
      const p0 = clean[i];
      const p1 = clean[(i + 1) % segCount];
      cumLen[i + 1] = cumLen[i] + Math.hypot(p1.x - p0.x, p1.y - p0.y);
    }

    const totalLength = cumLen[segCount];
    if (!Number.isFinite(totalLength) || totalLength <= EPS) {
      return [];
    }

    const resampled = new Array(count);
    let segIdx = 0;

    for (let i = 0; i < count; i++) {
      const targetS = (i / count) * totalLength;
      while (segIdx < segCount - 1 && cumLen[segIdx + 1] < targetS) {
        segIdx++;
      }

      const s0 = cumLen[segIdx];
      const s1 = cumLen[segIdx + 1];
      const segLen = s1 - s0;
      const rawT = segLen > EPS ? (targetS - s0) / segLen : 0;
      const t = rawT < 0 ? 0 : rawT > 1 ? 1 : rawT;

      const p0 = clean[segIdx];
      const p1 = clean[(segIdx + 1) % segCount];
      resampled[i] = {
        x: p0.x + (p1.x - p0.x) * t,
        y: p0.y + (p1.y - p0.y) * t
      };
    }

    return resampled;
  }

  /**
   * Centers a curve at its arithmetic-mean centroid and uniformly scales it so
   * its maximum radius from the centroid equals `targetRadius`.
   * Arithmetic mean avoids near-zero signed-area division on self-intersecting loops.
   * @param {Array<{x: number, y: number}>} points
   * @param {number} [targetRadius=180]
   * @returns {{
   *   points: Array<{x: number, y: number}>,
   *   center: {x: number, y: number},
   *   scale: number,
   *   originalRadius: number
   * }}
   */
  function normalizeCurve(points, targetRadius = 180) {
    if (!Array.isArray(points) || points.length === 0) {
      return {
        points: [],
        center: { x: 0, y: 0 },
        scale: 1,
        originalRadius: 0
      };
    }

    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < points.length; i++) {
      sumX += points[i].x;
      sumY += points[i].y;
    }
    const cx = sumX / points.length;
    const cy = sumY / points.length;

    let maxR = 0;
    for (let i = 0; i < points.length; i++) {
      const r = Math.hypot(points[i].x - cx, points[i].y - cy);
      if (r > maxR) {
        maxR = r;
      }
    }

    if (maxR < EPS) {
      return {
        points: points.map(() => ({ x: 0, y: 0 })),
        center: { x: cx, y: cy },
        scale: 0,
        originalRadius: maxR
      };
    }

    const factor = targetRadius / maxR;
    const normalizedPoints = new Array(points.length);
    for (let i = 0; i < points.length; i++) {
      normalizedPoints[i] = {
        x: (points[i].x - cx) * factor,
        y: (points[i].y - cy) * factor
      };
    }

    return {
      points: normalizedPoints,
      center: { x: cx, y: cy },
      scale: factor,
      originalRadius: maxR
    };
  }

  /**
   * Computes the exact complex Discrete Fourier Transform of a 2D point sequence
   * z[n] = x[n] + i*y[n], folding frequencies into signed integers centered at 0
   * so clockwise and counter-clockwise low frequencies stay at small |freq|.
   * @param {Array<{x: number, y: number}>} points
   * @returns {Array<{freq: number, re: number, im: number, amp: number, phase: number}>}
   */
  function computeDFT(points) {
    if (!Array.isArray(points) || points.length === 0) {
      return [];
    }

    const N = points.length;
    const half = Math.floor(N / 2);
    const invN = 1 / N;
    const baseAngle = -TWO_PI / N;
    const coeffs = new Array(N);

    for (let k = 0; k < N; k++) {
      const freq = k <= half ? k : k - N;
      // Since freq === k (mod N), exp(-i*2pi*freq*n/N) equals exp(-i*2pi*k*n/N)
      // while keeping angle magnitudes smaller for negative frequencies.
      const step = baseAngle * freq;
      let re = 0;
      let im = 0;

      for (let n = 0; n < N; n++) {
        const phi = step * n;
        const c = Math.cos(phi);
        const s = Math.sin(phi);
        const px = points[n].x;
        const py = points[n].y;
        re += px * c - py * s;
        im += px * s + py * c;
      }

      re *= invN;
      im *= invN;
      coeffs[k] = {
        freq,
        re,
        im,
        amp: Math.hypot(re, im),
        phase: Math.atan2(im, re)
      };
    }

    return coeffs;
  }

  /**
   * Separates the DC offset (freq === 0) from rotating harmonics (freq !== 0),
   * sorts harmonics descending by amplitude (tie-breaking by |freq|, then freq ascending),
   * and computes total squared-amplitude energy of rotating harmonics.
   * @param {Array<{freq: number, re: number, im: number, amp: number, phase: number}>} coeffs
   * @returns {{
   *   dc: {freq: number, re: number, im: number, amp: number, phase: number},
   *   harmonics: Array<{freq: number, re: number, im: number, amp: number, phase: number}>,
   *   totalEnergy: number
   * }}
   */
  function separateAndSortHarmonics(coeffs) {
    let dc = null;
    const harmonics = [];

    if (Array.isArray(coeffs)) {
      for (let i = 0; i < coeffs.length; i++) {
        const c = coeffs[i];
        const copy = {
          freq: c.freq,
          re: c.re,
          im: c.im,
          amp: c.amp,
          phase: c.phase
        };
        if (c.freq === 0 && dc === null) {
          dc = copy;
        } else if (c.freq !== 0) {
          harmonics.push(copy);
        }
      }
    }

    if (dc === null) {
      dc = { freq: 0, re: 0, im: 0, amp: 0, phase: 0 };
    }

    harmonics.sort((a, b) => {
      if (b.amp !== a.amp) {
        return b.amp - a.amp;
      }
      const absDiff = Math.abs(a.freq) - Math.abs(b.freq);
      if (absDiff !== 0) {
        return absDiff;
      }
      return a.freq - b.freq;
    });

    let totalEnergy = 0;
    for (let i = 0; i < harmonics.length; i++) {
      const a = harmonics[i].amp;
      totalEnergy += a * a;
    }

    return { dc, harmonics, totalEnergy };
  }

  /**
   * Computes fraction in [0, 1] of total squared-amplitude energy captured by the
   * first `min(count, harmonics.length)` harmonics. Returns 1 when total energy is 0.
   * @param {Array<{amp: number}>} harmonics
   * @param {number} count
   * @returns {number}
   */
  function computeCumulativeEnergy(harmonics, count) {
    if (!Array.isArray(harmonics) || harmonics.length === 0) {
      return 1;
    }

    let total = 0;
    for (let i = 0; i < harmonics.length; i++) {
      const a = harmonics[i].amp;
      total += a * a;
    }

    if (total === 0) {
      return 1;
    }

    const safeCount = Number.isFinite(count) ? Math.floor(count) : 0;
    const m = Math.max(0, Math.min(safeCount, harmonics.length));
    if (m === harmonics.length) {
      return 1;
    }

    let captured = 0;
    for (let i = 0; i < m; i++) {
      const a = harmonics[i].amp;
      captured += a * a;
    }

    const ratio = captured / total;
    return ratio < 0 ? 0 : ratio > 1 ? 1 : ratio;
  }

  /**
   * Evaluates the epicycle vector chain at parameter `t` in radians.
   * Reuses entries inside `outChain` when an array is provided to minimize GC churn.
   * Pass `outChain = null` to skip chain recording and compute only the tip.
   * @param {{re: number, im: number}|null|undefined} dc
   * @param {Array<{freq: number, re: number, im: number, amp: number, phase: number}>} harmonics
   * @param {number} count
   * @param {number} t
   * @param {Array<object>|null} [outChain]
   * @returns {{x: number, y: number, chain: Array<object>|null}}
   */
  function evaluateEpicycles(dc, harmonics, count, t, outChain) {
    let x = dc ? dc.re : 0;
    let y = dc ? dc.im : 0;
    const list = Array.isArray(harmonics) ? harmonics : [];
    const safeCount = Number.isFinite(count) ? Math.floor(count) : 0;
    const m = Math.max(0, Math.min(safeCount, list.length));

    let chain = null;
    if (outChain !== null) {
      if (Array.isArray(outChain)) {
        chain = outChain;
        chain.length = m;
      } else {
        chain = new Array(m);
      }
    }

    for (let j = 0; j < m; j++) {
      const h = list[j];
      const theta = h.freq * t;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      const dx = h.re * c - h.im * s;
      const dy = h.re * s + h.im * c;
      const x0 = x;
      const y0 = y;
      x += dx;
      y += dy;

      if (chain !== null) {
        let entry = chain[j];
        if (entry) {
          entry.x0 = x0;
          entry.y0 = y0;
          entry.x1 = x;
          entry.y1 = y;
          entry.radius = h.amp;
          entry.freq = h.freq;
          entry.angle = h.phase + theta;
          entry.dx = dx;
          entry.dy = dy;
        } else {
          chain[j] = {
            x0,
            y0,
            x1: x,
            y1: y,
            radius: h.amp,
            freq: h.freq,
            angle: h.phase + theta,
            dx,
            dy
          };
        }
      }
    }

    return { x, y, chain };
  }

  /**
   * Fast allocation-free pen-tip evaluator for dense trail sub-stepping.
   * When `out` is provided, writes `{ x, y }` directly into it and returns it.
   * @param {{re: number, im: number}|null|undefined} dc
   * @param {Array<{freq: number, re: number, im: number}>} harmonics
   * @param {number} count
   * @param {number} t
   * @param {{x: number, y: number}} [out]
   * @returns {{x: number, y: number}}
   */
  function evaluateTip(dc, harmonics, count, t, out) {
    let x = dc ? dc.re : 0;
    let y = dc ? dc.im : 0;
    const list = Array.isArray(harmonics) ? harmonics : [];
    const safeCount = Number.isFinite(count) ? Math.floor(count) : 0;
    const m = Math.max(0, Math.min(safeCount, list.length));

    for (let j = 0; j < m; j++) {
      const h = list[j];
      const theta = h.freq * t;
      const c = Math.cos(theta);
      const s = Math.sin(theta);
      x += h.re * c - h.im * s;
      y += h.re * s + h.im * c;
    }

    if (out) {
      out.x = x;
      out.y = y;
      return out;
    }

    return { x, y };
  }

  /**
   * Reconstructs the curve using the first `count` rotating harmonics sampled
   * uniformly across t in [0, 2pi).
   * @param {{re: number, im: number}|null|undefined} dc
   * @param {Array<{freq: number, re: number, im: number}>} harmonics
   * @param {number} count
   * @param {number} [sampleCount=200]
   * @returns {Array<{x: number, y: number}>}
   */
  function reconstructCurve(dc, harmonics, count, sampleCount = 200) {
    const n = Math.max(0, Math.floor(sampleCount));
    const points = new Array(n);
    for (let i = 0; i < n; i++) {
      points[i] = evaluateTip(dc, harmonics, count, (i / n) * TWO_PI);
    }
    return points;
  }

  /**
   * End-to-end preprocessing and DFT pipeline for a raw closed stroke.
   * Returns `null` when the input has too few unique points or near-zero extent.
   * @param {Array<{x: number, y: number}>} rawPoints
   * @param {{sampleCount?: number, targetRadius?: number}} [options={}]
   * @returns {{
   *   resampled: Array<{x: number, y: number}>,
   *   dc: {freq: number, re: number, im: number, amp: number, phase: number},
   *   harmonics: Array<{freq: number, re: number, im: number, amp: number, phase: number}>,
   *   totalEnergy: number,
   *   sampleCount: number,
   *   normalization: {
   *     points: Array<{x: number, y: number}>,
   *     center: {x: number, y: number},
   *     scale: number,
   *     originalRadius: number
   *   }
   * }|null}
   */
  function prepareFourierCurve(rawPoints, options = {}) {
    const opts = options || {};
    const sampleCount = opts.sampleCount ?? 200;
    const targetRadius = opts.targetRadius ?? 180;

    const resampled = resampleClosedCurve(rawPoints, sampleCount);
    if (resampled.length < 2 || computePathLength(resampled, true) <= EPS) {
      return null;
    }

    const normalization = normalizeCurve(resampled, targetRadius);
    if (normalization.originalRadius < EPS) {
      return null;
    }

    const coeffs = computeDFT(normalization.points);
    const { dc, harmonics, totalEnergy } = separateAndSortHarmonics(coeffs);

    return {
      resampled,
      dc,
      harmonics,
      totalEnergy,
      sampleCount: resampled.length,
      normalization
    };
  }

  /**
   * Computes root-mean-square Euclidean distance between two equal-length point arrays.
   * Returns Infinity on empty arrays or mismatched lengths.
   * @param {Array<{x: number, y: number}>} pointsA
   * @param {Array<{x: number, y: number}>} pointsB
   * @returns {number}
   */
  function computeRMSE(pointsA, pointsB) {
    if (
      !Array.isArray(pointsA) ||
      !Array.isArray(pointsB) ||
      pointsA.length === 0 ||
      pointsA.length !== pointsB.length
    ) {
      return Infinity;
    }

    let sumSq = 0;
    for (let i = 0; i < pointsA.length; i++) {
      const dx = pointsA[i].x - pointsB[i].x;
      const dy = pointsA[i].y - pointsB[i].y;
      sumSq += dx * dx + dy * dy;
    }

    return Math.sqrt(sumSq / pointsA.length);
  }

  root.FourierMath = Object.freeze({
    computePathLength,
    simplifyStroke,
    resampleClosedCurve,
    normalizeCurve,
    computeDFT,
    separateAndSortHarmonics,
    computeCumulativeEnergy,
    evaluateEpicycles,
    evaluateTip,
    reconstructCurve,
    prepareFourierCurve,
    computeRMSE
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
