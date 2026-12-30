/**
 * Narrative structure, deterministic variable-speed export pacing LUT,
 * and continuous multi-scale camera/shader state choreography for the 8 chapters.
 */

export const EXPORT_DURATION_SEC = 64.0;

export const CHAPTERS = [
  {
    id: 0,
    code: '01',
    name: '双晶之胎',
    scaleText: '10 mm',
    bandVh: 280,
    focusBias: 0.0,
  },
  {
    id: 1,
    code: '02',
    name: '硅城群落',
    scaleText: '400 μm',
    bandVh: 250,
    focusBias: 0.35,
  },
  {
    id: 2,
    code: '03',
    name: '脉动之潮',
    scaleText: '2.5 mm',
    bandVh: 250,
    focusBias: 0.35,
  },
  {
    id: 3,
    code: '04',
    name: '量化之阶',
    scaleText: '8 mm · 4-BIT',
    bandVh: 250,
    focusBias: 0.35,
  },
  {
    id: 4,
    code: '05',
    name: '经纬织机',
    scaleText: '45 μm',
    bandVh: 270,
    focusBias: 0.35,
  },
  {
    id: 5,
    code: '06',
    name: '全域互联',
    scaleText: '0.6 m → 2.1 m',
    bandVh: 280,
    focusBias: 0.35,
  },
  {
    id: 6,
    code: '07',
    name: '热流之城',
    scaleText: '18 m',
    bandVh: 240,
    focusBias: 0.35,
  },
  {
    id: 7,
    code: '08',
    name: '归微',
    scaleText: '10 mm',
    bandVh: 180,
    focusBias: 0.5,
  },
];

// Compute cumulative vh ranges and normalized u boundaries (maxScroll = totalVh - 100)
const totalVh = CHAPTERS.reduce((acc, c) => acc + c.bandVh, 0);
export const MAX_SCROLL_VH = totalVh - 100;

let accVh = 0;
export const CHAPTER_RANGES = CHAPTERS.map((ch) => {
  const startVh = accVh;
  const endVh = accVh + ch.bandVh;
  accVh = endVh;
  const startU = Math.min(1, startVh / MAX_SCROLL_VH);
  const endU = Math.min(1, endVh / MAX_SCROLL_VH);
  // Target scroll position when jumping to a chapter
  const jumpVh = ch.id === 0 ? 0 : Math.min(MAX_SCROLL_VH, startVh + ch.bandVh * 0.24);
  const jumpU = jumpVh / MAX_SCROLL_VH;
  return {
    ...ch,
    startVh,
    endVh,
    startU,
    endU,
    jumpU,
  };
});

/**
 * Strictly positive variable-rate speed profile over normalized scroll u in [0, 1].
 * Slower over dense visual moments (dual-die seam, starvation wave, micro-scaling, tensor loom),
 * brisker across transitional sweeps and multi-rack pullback.
 * Integrated into a strictly monotonic LUT so videoExport never pauses.
 */
function rawSpeedAtProgress(s) {
  const gauss = (center, width, amp) => {
    const d = (s - center) / width;
    return amp * Math.exp(-d * d);
  };
  let v = 1.0;
  v -= gauss(0.03, 0.04, 0.34); // Hero opening settle
  v -= gauss(0.11, 0.04, 0.28); // Dual-die city & seam
  v += gauss(0.21, 0.05, 0.18); // Compute swarm dive
  v -= gauss(0.34, 0.05, 0.26); // Data flow & starvation contrast
  v -= gauss(0.46, 0.05, 0.34); // Quantization & micro-scaling reveal
  v -= gauss(0.60, 0.05, 0.26); // Tensor loom & AI inference
  v += gauss(0.75, 0.06, 0.28); // Scale pullout 1 -> 8 -> GB200 -> NVL72
  v -= gauss(0.87, 0.04, 0.16); // Power & liquid cooling inspection
  v += gauss(0.95, 0.04, 0.32); // Rapid return sweep
  return Math.max(0.54, v);
}

const LUT_SIZE = 2048;
const timeToScrollLUT = new Float64Array(LUT_SIZE + 1);
(() => {
  // Compute duration density dt/du = 1 / speed(u), integrate to get t(u), then invert to u(t)
  const uSamples = new Float64Array(LUT_SIZE + 1);
  const tCumulative = new Float64Array(LUT_SIZE + 1);
  for (let i = 0; i <= LUT_SIZE; i++) {
    const u = i / LUT_SIZE;
    uSamples[i] = u;
    if (i > 0) {
      const uMid = (i - 0.5) / LUT_SIZE;
      const dt = (1.0 / LUT_SIZE) / rawSpeedAtProgress(uMid);
      tCumulative[i] = tCumulative[i - 1] + dt;
    }
  }
  const totalT = tCumulative[LUT_SIZE];
  for (let i = 0; i <= LUT_SIZE; i++) {
    tCumulative[i] /= totalT;
  }

  let k = 0;
  for (let j = 0; j <= LUT_SIZE; j++) {
    const targetT = j / LUT_SIZE;
    while (k < LUT_SIZE - 1 && tCumulative[k + 1] < targetT) k++;
    const t0 = tCumulative[k];
    const t1 = tCumulative[k + 1];
    const frac = t1 > t0 ? (targetT - t0) / (t1 - t0) : 0;
    timeToScrollLUT[j] = uSamples[k] + frac * (uSamples[k + 1] - uSamples[k]);
  }
  timeToScrollLUT[0] = 0;
  timeToScrollLUT[LUT_SIZE] = 1;
})();

export function scrollProgressForExportTime(timeSec) {
  const tn = Math.max(0, Math.min(1, timeSec / EXPORT_DURATION_SEC));
  const scaled = tn * LUT_SIZE;
  const idx = Math.min(LUT_SIZE - 1, Math.floor(scaled));
  const frac = scaled - idx;
  return timeToScrollLUT[idx] + frac * (timeToScrollLUT[idx + 1] - timeToScrollLUT[idx]);
}

export function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function mix(a, b, t) {
  return a + (b - a) * t;
}

export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * Determine active chapter index from normalized scroll u in [0, 1].
 */
export function getActiveChapter(u) {
  for (let i = CHAPTER_RANGES.length - 1; i >= 0; i--) {
    if (u >= CHAPTER_RANGES[i].startU - 0.015) return i;
  }
  return 0;
}

/**
 * Pure deterministic evaluator of all camera, model morph, lighting, shader, and SVG cues.
 * No randomness, no wall clock reads.
 */
export function evaluateSceneState(u, animTime, user) {
  // Normalized chapter envelopes (smooth overlapping transitions)
  const wCity = smoothstep(0.06, 0.13, u) * (1 - smoothstep(0.50, 0.56, u));
  const wSeamGlow = smoothstep(0.04, 0.12, u) * (1 - smoothstep(0.38, 0.48, u)) + smoothstep(0.94, 0.99, u) * 0.4;
  const wSwarm = smoothstep(0.13, 0.19, u) * (1 - smoothstep(0.28, 0.34, u));
  const wDataFlow = smoothstep(0.25, 0.31, u) * (1 - smoothstep(0.41, 0.46, u));
  const wQuantize = smoothstep(0.38, 0.43, u) * (1 - smoothstep(0.51, 0.55, u));
  const wMicroScale = smoothstep(0.45, 0.50, u) * (1 - smoothstep(0.52, 0.56, u));
  const wLoom = smoothstep(0.52, 0.57, u) * (1 - smoothstep(0.65, 0.69, u));
  const wInference = smoothstep(0.58, 0.62, u) * (1 - smoothstep(0.66, 0.70, u));

  // Scale ladder in Ch 6 & Ch 7 & Ch 8 return (well-spaced per-scale visibility windows)
  const wHGX = smoothstep(0.64, 0.68, u) * (1 - smoothstep(0.71, 0.745, u));
  const wGB200 = smoothstep(0.695, 0.73, u) * (1 - smoothstep(0.77, 0.805, u));
  const wRack = smoothstep(0.755, 0.795, u) * (1 - smoothstep(0.92, 0.96, u));
  const wDatacenter = smoothstep(0.83, 0.875, u) * (1 - smoothstep(0.92, 0.96, u));
  const wThermal = smoothstep(0.84, 0.885, u) * (1 - smoothstep(0.92, 0.96, u));
  const wReturn = smoothstep(0.93, 0.99, u);

  // Package layer visibility (always present at chip scale, fades gracefully only when pulled out to full rack hall, returns at end)
  const chipFocus = clamp01(1.0 - smoothstep(0.70, 0.76, u) + wReturn);

  // Base narrative explode (breathing reveal in Ch 1, plus persistent user explode toggle)
  const autoExplode = smoothstep(0.02, 0.06, u) * (1 - smoothstep(0.08, 0.13, u)) * 0.55;
  const explode = clamp01(Math.max(autoExplode, user.explode));

  // Camera spherical coordinates (azimuth, elevation, distance) & lookAt target
  // Offset tx slightly negative so the 3D subject breathes in the center-right studio field away from left copy
  const camKeys = [
    { u: 0.00, az: 0.58, el: 0.46, dist: 5.75, tx: -0.58, ty: 0.06, tz: 0.12, fov: 35 },  // Ch1 hero 3/4
    { u: 0.07, az: 0.24, el: 0.68, dist: 4.95, tx: -0.48, ty: 0.05, tz: 0.08, fov: 34 },  // Ch1 explode + tilt
    { u: 0.13, az: 0.04, el: 1.24, dist: 3.45, tx: -0.34, ty: 0.04, tz: 0.02, fov: 33 },  // Ch1 die city + seam
    { u: 0.21, az: -0.18, el: 0.92, dist: 2.35, tx: 0.02, ty: 0.06, tz: 0.12, fov: 35 },  // Ch2 compute swarm
    { u: 0.30, az: -0.48, el: 0.64, dist: 4.65, tx: -0.36, ty: 0.05, tz: 0.04, fov: 34 },  // Ch3 HBM3e->die trace view
    { u: 0.39, az: 0.06, el: 1.16, dist: 4.25, tx: -0.42, ty: 0.04, tz: 0.04, fov: 33 },   // Ch4 precision portrait
    { u: 0.50, az: 0.10, el: 1.10, dist: 4.05, tx: -0.38, ty: 0.04, tz: 0.04, fov: 33 },   // Ch4 microscale clear
    { u: 0.57, az: 0.46, el: 0.52, dist: 2.65, tx: 0.08, ty: 0.38, tz: 0.02, fov: 38 },   // Ch5 tensor loom
    { u: 0.64, az: 0.34, el: 0.46, dist: 3.10, tx: 0.05, ty: 0.32, tz: 0.02, fov: 38 },   // Ch5 inference flow
    { u: 0.68, az: 0.52, el: 0.72, dist: 9.80, tx: -1.10, ty: 0.00, tz: 0.00, fov: 36 },  // Ch6 HGX 8-GPU full baseboard
    { u: 0.74, az: -0.42, el: 0.62, dist: 7.20, tx: -0.75, ty: 0.12, tz: 0.00, fov: 36 }, // Ch6 GB200 superchip blade
    { u: 0.79, az: 0.65, el: 0.24, dist: 14.8, tx: -1.10, ty: 3.15, tz: 0.00, fov: 38 },  // Ch6 NVL72 rack full height
    { u: 0.83, az: 2.48, el: 0.24, dist: 14.4, tx: 0.85, ty: 3.15, tz: 0.00, fov: 38 },   // Ch6 NVL72 rear NVLink spine!
    { u: 0.88, az: 0.02, el: 0.34, dist: 19.2, tx: -1.15, ty: 3.05, tz: 0.00, fov: 40 },  // Ch7 Datacenter aisle + thermal (unobstructed!)
    { u: 0.94, az: 0.48, el: 0.40, dist: 9.50, tx: -0.85, ty: 0.65, tz: 0.00, fov: 37 },  // Ch8 diving back
    { u: 1.00, az: 0.58, el: 0.46, dist: 5.75, tx: -0.58, ty: 0.06, tz: 0.12, fov: 35 },  // Ch8 exact opening hero
  ];

  let k0 = camKeys[0];
  let k1 = camKeys[camKeys.length - 1];
  for (let i = 0; i < camKeys.length - 1; i++) {
    if (u >= camKeys[i].u && u <= camKeys[i + 1].u) {
      k0 = camKeys[i];
      k1 = camKeys[i + 1];
      break;
    }
  }
  const segT = k1.u > k0.u ? (u - k0.u) / (k1.u - k0.u) : 0;
  const st = segT * segT * (3 - 2 * segT);

  // Subtle deterministic breathing drift so static view feels alive, damped at hero rest
  const drift = (1 - wReturn * 0.7) * 0.015;
  const az = mix(k0.az, k1.az, st) + user.orbitYaw + Math.sin(animTime * 0.22) * drift;
  const el = Math.max(0.14, Math.min(1.48, mix(k0.el, k1.el, st) + user.orbitPitch + Math.cos(animTime * 0.18) * drift * 0.5));
  const scaleMul = Math.pow(2.0, -user.scaleBias * 0.75);
  const dist = Math.max(1.05, mix(k0.dist, k1.dist, st) * scaleMul);
  const tx = mix(k0.tx, k1.tx, st);
  const ty = mix(k0.ty, k1.ty, st);
  const tz = mix(k0.tz, k1.tz, st);
  const fov = mix(k0.fov, k1.fov, st);

  // Quantization strength in Ch4 (ramps up to heavy 4-color dither, then microscale restores crisp edges)
  const quantRaw = smoothstep(0.39, 0.445, u) * (1 - smoothstep(0.505, 0.545, u));
  const microReveal = smoothstep(0.452, 0.498, u) * (1 - smoothstep(0.515, 0.55, u));
  const bitDepth = mix(24.0, 2.0, quantRaw); // 24 -> 2 bits (4 tonal steps)

  // Starved vs Saturated phase in Ch3 (smooth cyclical or scroll-driven wave from starved dark -> flooded bright)
  const flowPhase = clamp01((u - 0.26) / 0.13);
  // Early in Ch3 left die is starved while right edges ignite; then full wave sweeps across both dies
  const waveProgress = clamp01(flowPhase * 1.45 - 0.15 + Math.sin(animTime * 0.85) * 0.08);

  return {
    u,
    animTime,
    activeChapter: getActiveChapter(u),
    cam: { az, el, dist, tx, ty, tz, fov },
    explode,
    cutaway: user.cutaway,
    cutPlaneX: user.cutPlaneX,
    lensActive: user.lensActive,
    pointer: user.pointer,
    weights: {
      chipFocus,
      city: wCity,
      seamGlow: wSeamGlow,
      swarm: wSwarm,
      dataFlow: wDataFlow,
      quantize: quantRaw,
      microReveal,
      bitDepth,
      loom: wLoom,
      inference: wInference,
      hgx: wHGX,
      gb200: wGB200,
      rack: wRack,
      datacenter: wDatacenter,
      thermal: wThermal,
      returnHero: wReturn,
      waveProgress,
    },
  };
}
