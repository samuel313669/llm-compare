/**
 * 8-Chapter Continuous Architectural Choreography & Monotonic Video Export Pacing.
 * Every visual grows continuously out of the physical B200 package nested at [0,0,0].
 */

import { clamp, lerp, invLerp, smoothstep, smootherstep, bellCurve } from './math.js';

export const EXPORT_DURATION_SEC = 56;

export const CHAPTERS = [
  {
    index: 0,
    id: 'ch-package',
    roman: 'I',
    title: '双生之印',
    stamp: 'TWIN RETICLES · CoWoS-L',
    start: 0.000,
    end: 0.135,
    anchor: 0.045,
    align: 'left',
    lines: [
      '两枚逼近光刻极限的硅晶并肩而立，四周八座显存高塔环伺。',
      '微米接缝之间金丝奔涌，双晶如同一颗完整的心脏起搏。'
    ]
  },
  {
    index: 1,
    id: 'ch-nocturne',
    roman: 'II',
    title: '硅上夜城',
    stamp: 'LITHOGRAPHIC NOCTURNE',
    start: 0.135,
    end: 0.260,
    anchor: 0.192,
    align: 'right',
    lines: [
      '俯瞰展开的版图，千万条铜走线渐次亮作夜色中的街巷与河岸。',
      '横跨中央裂谷的光流昼夜不息，将东西两座硅城连成一体。'
    ]
  },
  {
    index: 2,
    id: 'ch-swarm',
    roman: 'III',
    title: '万室同频',
    stamp: 'PARALLEL MICRO-CATHEDRALS',
    start: 0.260,
    end: 0.390,
    anchor: 0.322,
    align: 'left',
    lines: [
      '镜头沉入街区深处，一枚庞大的命题在半空碎作万千微光。',
      '万千工坊于同一拍节律里承接微光，齐声轰鸣。'
    ]
  },
  {
    index: 3,
    id: 'ch-rivers',
    roman: 'IV',
    title: '潮汐与饥渴',
    stamp: 'RIVERS OF HBM3e',
    start: 0.390,
    end: 0.515,
    anchor: 0.452,
    align: 'right',
    lines: [
      '流光自显存高塔倾泻，循中介层河道穿过缓存，灌入腹地再折返归海。',
      '断流处阵列黯然空等，洪峰过境时整片硅原炽然满载。'
    ]
  },
  {
    index: 4,
    id: 'ch-precision',
    roman: 'V',
    title: '刻度与微缩',
    stamp: 'GRAIN & MICROSCALING',
    start: 0.515,
    end: 0.640,
    anchor: 0.578,
    align: 'left',
    lines: [
      '色阶层层剥落为粗粝的版画块面与网点，双晶轮廓依然可辨。',
      '方寸分块各执一柄局部标尺，在极简的刻痕里重拾纤毫明暗。'
    ]
  },
  {
    index: 5,
    id: 'ch-loom',
    roman: 'VI',
    title: '经纬织思',
    stamp: 'OPTICAL TENSOR LOOM',
    start: 0.640,
    end: 0.765,
    anchor: 0.700,
    align: 'right',
    lines: [
      '纵横光束自计算单元升起，如织机经纬交错成发光的晶格。',
      '一缕碎裂的意象穿过层层经纬，在彼端凝结为澄明的形态。'
    ]
  },
  {
    index: 6,
    id: 'ch-scale',
    roman: 'VII',
    title: '群峰共鸣',
    stamp: 'NVL72 & CATHEDRAL OF SCALE',
    start: 0.765,
    end: 0.910,
    anchor: 0.842,
    align: 'left',
    lines: [
      '金铜脊索连缀群芯，电流注入钢铁阵列，冷液携走灼热呼吸。',
      '从托盘、整机柜到无垠机房，分散的微光沿链路汇成同一道回响。'
    ]
  },
  {
    index: 7,
    id: 'ch-return',
    roman: 'VIII',
    title: '归于方寸',
    stamp: 'RETURN TO THE DIE',
    start: 0.910,
    end: 1.000,
    anchor: 0.955,
    align: 'left',
    // §2.7: Ending chapter stops silently on the visual frame with no summary or explanatory text
    lines: []
  }
];

/**
 * Camera keyframes across normalized scroll progress p in [0, 1].
 * Interpolated via smooth Hermite splines so scale, perspective-to-orthographic
 * FOV, and orbit angles evolve continuously with zero cuts.
 */
const CAMERA_KEYFRAMES = [
  // Ch I: Hero opening 3/4 macro perspective & structural peel
  { p: 0.000, tx: -0.34, ty:  0.04, tz:  0.02, yaw: -0.54, pitch: 0.54, fov: 34.0, span:  2.65, depth: 18 },
  { p: 0.065, tx: -0.22, ty:  0.14, tz:  0.00, yaw:  0.38, pitch: 0.44, fov: 32.0, span:  3.05, depth: 20 },
  { p: 0.115, tx: -0.05, ty:  0.02, tz:  0.00, yaw:  0.08, pitch: 1.18, fov: 14.0, span:  2.85, depth: 20 },

  // Ch II: Pure top-down zenithal orthographic registration -> Nocturnal Die City
  { p: 0.145, tx:  0.00, ty:  0.00, tz:  0.00, yaw:  0.00, pitch: 1.53, fov:  3.4, span:  2.75, depth: 22 },
  { p: 0.220, tx:  0.14, ty:  0.00, tz:  0.04, yaw:  0.03, pitch: 1.51, fov:  4.2, span:  2.35, depth: 20 },

  // Ch III: Continuous scale dive into GPC -> SM -> 4,096 Instanced Compute Units
  { p: 0.275, tx:  0.58, ty:  0.16, tz:  0.16, yaw:  0.36, pitch: 0.72, fov: 30.0, span:  0.96, depth: 14 },
  { p: 0.330, tx:  0.64, ty:  0.22, tz:  0.12, yaw: -0.32, pitch: 0.52, fov: 35.0, span:  0.54, depth: 12 },
  { p: 0.375, tx:  0.32, ty:  0.12, tz:  0.04, yaw:  0.18, pitch: 0.68, fov: 30.0, span:  1.65, depth: 18 },

  // Ch IV: Oblique cutaway of HBM3e stacks -> Interposer trace rivers -> Twin Dies (Starve vs Flood)
  { p: 0.405, tx:  0.22, ty:  0.02, tz:  0.00, yaw:  0.48, pitch: 0.74, fov: 26.0, span:  2.85, depth: 22 },
  { p: 0.485, tx:  0.16, ty:  0.00, tz: -0.04, yaw: -0.26, pitch: 0.84, fov: 23.0, span:  2.72, depth: 22 },

  // Ch V: Sculptural relief framing for Bit-Depth Quantization & Block Microscaling
  { p: 0.525, tx: -0.18, ty:  0.02, tz:  0.00, yaw: -0.18, pitch: 1.06, fov: 15.0, span:  2.58, depth: 20 },
  { p: 0.615, tx: -0.10, ty:  0.05, tz:  0.00, yaw:  0.16, pitch: 0.94, fov: 17.0, span:  2.52, depth: 20 },

  // Ch VI: Tensor Core Optical Loom & 6-Stratum AI Inference Rising out of the SM Core
  { p: 0.655, tx:  0.18, ty:  0.86, tz:  0.00, yaw:  0.56, pitch: 0.36, fov: 31.0, span:  2.18, depth: 22 },
  { p: 0.730, tx:  0.12, ty:  0.94, tz:  0.00, yaw: -0.48, pitch: 0.32, fov: 30.0, span:  2.28, depth: 22 },

  // Ch VII: Continuous Multi-Scale Pull-Out: B200 -> GB200/HGX Tray -> GB200 NVL72 Rack -> Datacenter Hall
  { p: 0.772, tx: -0.35, ty:  0.15, tz:  0.00, yaw: -0.52, pitch: 0.58, fov: 26.0, span:  6.40, depth: 45 },
  { p: 0.805, tx: -0.45, ty:  0.20, tz:  0.00, yaw:  0.46, pitch: 0.52, fov: 20.0, span:  8.60, depth: 60 },
  { p: 0.838, tx: -1.20, ty:  0.30, tz:  0.00, yaw:  2.38, pitch: 0.32, fov: 16.0, span: 19.50, depth: 120 }, // Orbits behind NVL72 to showcase 5,000-cable copper spine & liquid manifolds!
  { p: 0.866, tx: -1.10, ty:  0.40, tz:  0.00, yaw:  0.62, pitch: 0.38, fov: 15.0, span: 22.00, depth: 150 },
  { p: 0.900, tx: -2.50, ty:  2.20, tz: -14.0, yaw:  0.42, pitch: 0.44, fov: 17.5, span: 54.00, depth: 340 },

  // Ch VIII: Reverse-Scale Telescope: Datacenter -> NVL72 Rack -> GB200 Tray -> Opening B200 Package
  { p: 0.935, tx:  0.00, ty:  0.40, tz: -2.00, yaw:  0.16, pitch: 0.46, fov: 24.0, span: 18.00, depth: 130 },
  { p: 0.968, tx:  0.00, ty:  0.06, tz:  0.00, yaw: -0.24, pitch: 0.52, fov: 30.0, span:  5.40, depth: 45 },
  { p: 1.000, tx:  0.00, ty:  0.02, tz:  0.00, yaw: -0.46, pitch: 0.55, fov: 33.0, span:  2.42, depth: 20 }
];

function sampleCameraKeyframes(p) {
  const cp = clamp(p, 0, 1);
  let idx = 0;
  while (idx < CAMERA_KEYFRAMES.length - 2 && cp > CAMERA_KEYFRAMES[idx + 1].p) {
    idx++;
  }
  const k0 = CAMERA_KEYFRAMES[idx];
  const k1 = CAMERA_KEYFRAMES[idx + 1];
  const t = smootherstep(k0.p, k1.p, cp);

  // Exponential interpolation for scale (span & depth) gives natural logarithmic zoom across 4 orders of magnitude!
  const logSpan = lerp(Math.log(k0.span), Math.log(k1.span), t);
  const logDepth = lerp(Math.log(k0.depth), Math.log(k1.depth), t);

  return {
    targetX: lerp(k0.tx, k1.tx, t),
    targetY: lerp(k0.ty, k1.ty, t),
    targetZ: lerp(k0.tz, k1.tz, t),
    yaw: lerp(k0.yaw, k1.yaw, t),
    pitch: lerp(k0.pitch, k1.pitch, t),
    fovDeg: lerp(k0.fov, k1.fov, t),
    orthoSpan: Math.exp(logSpan),
    depthSpan: Math.exp(logDepth)
  };
}

export function getChapterIndexAt(p) {
  const cp = clamp(p, 0, 1);
  for (let i = 0; i < CHAPTERS.length; i++) {
    if (cp >= CHAPTERS[i].start && cp <= CHAPTERS[i].end) {
      return i;
    }
  }
  return CHAPTERS.length - 1;
}

/**
 * Evaluates all continuous 3D/2D/shader parameters for scroll progress p in [0,1] and time (sec).
 */
export function evaluateTimeline(p, time, state) {
  const cp = clamp(p, 0, 1);
  const cam = sampleCameraKeyframes(cp);
  const chapterIndex = getChapterIndexAt(cp);

  // Add subtle ambient breathing & interactive user orbit nudge (attenuated in strict top-down orthographic Ch II)
  const orthoLock = bellCurve(cp, 0.125, 0.145, 0.225, 0.255);
  const orbitFreedom = 1 - orthoLock * 0.88;
  const exportMode = state ? state.exportMode : false;

  const userYaw = (!exportMode && state) ? state.dragOrbitYaw.value * orbitFreedom : 0;
  const userPitch = (!exportMode && state) ? state.dragOrbitPitch.value * orbitFreedom : 0;
  const breathYaw = Math.sin(time * 0.32) * 0.025 * orbitFreedom;
  const breathPitch = Math.cos(time * 0.27) * 0.014 * orbitFreedom;

  cam.yaw += userYaw + breathYaw;
  cam.pitch = clamp(cam.pitch + userPitch + breathPitch, 0.12, 1.545);

  // 1. Package structural explode & lid peel
  const storyExplode = bellCurve(cp, 0.018, 0.052, 0.088, 0.128) * 0.86;
  let packageExplode = storyExplode;
  if (!exportMode && state && state.userExplodeChoice !== null) {
    // User choice persists across chapters, gracefully attenuating only at extreme datacenter zoom
    const macroWeight = 1 - smoothstep(0.77, 0.83, cp) + smoothstep(0.95, 0.99, cp);
    packageExplode = clamp(lerp(storyExplode, state.explodeOffsetSpring.value, 0.88) * macroWeight, 0, 1.1);
  } else if (!exportMode && state) {
    packageExplode = clamp(storyExplode + state.explodeOffsetSpring.value * 0.5, 0, 1.1);
  }

  // Lift outer heatspreader lid cleanly aside during Ch II..VI so internal dies, NV-HBI seam & HBM3e are clear
  const lidLift = clamp(
    smoothstep(0.03, 0.07, cp) * (1 - smoothstep(0.76, 0.80, cp)) + packageExplode * 0.65,
    0,
    1
  );

  // 2. World-space solid 3D cross-section plane
  // During export, showcase a brief subtle section sweep late in Ch I; interactively controlled via drag / [C]
  let clipPlaneX = 9.0; // > 4.0 means no clipping
  if (exportMode) {
    const exportSlice = bellCurve(cp, 0.078, 0.092, 0.106, 0.122);
    if (exportSlice > 0.01) {
      clipPlaneX = lerp(2.6, -0.35, exportSlice);
    }
  } else if (state && state.sectionPosSpring.value < 1.55) {
    clipPlaneX = state.sectionPosSpring.value * 2.2;
  }

  // 3. Ch I-II: NV-HBI Cross-Die Seam Glow & Nocturnal Lithographic City Morph
  const seamFlow = clamp(
    0.35 + bellCurve(cp, 0.04, 0.08, 0.25, 0.30) * 0.75 + bellCurve(cp, 0.43, 0.46, 0.50, 0.53) * 0.5,
    0,
    1.3
  );
  const cityMorph = bellCurve(cp, 0.125, 0.155, 0.232, 0.272);

  // 4. Ch III: Compute Unit Micro-Cathedral Extrusion & Parallel Task Swarm
  const coreDive = bellCurve(cp, 0.245, 0.280, 0.365, 0.402);
  const swarmCycle = invLerp(0.262, 0.385, cp);

  // 5. Ch IV: HBM3e Data Rivers & Starvation vs. Full-Load Contrast
  const riverChapterWeight = bellCurve(cp, 0.380, 0.402, 0.502, 0.530);
  // In Ch IV: first half (0.39..0.448) is starved dark-wait (0.08); second half (0.448..0.515) floods to full load (1.0)!
  const autoFloodWave = smoothstep(0.440, 0.472, cp);
  let computeLoad = lerp(0.55, lerp(0.06, 1.0, autoFloodWave), riverChapterWeight);
  if (!exportMode && state && Math.abs(state.tideBiasSpring.value) > 0.01) {
    const bias = state.tideBiasSpring.value;
    computeLoad = bias > 0
      ? lerp(computeLoad, 1.0, bias)
      : lerp(computeLoad, 0.05, -bias);
  }
  const hbmFlow = clamp(0.18 + riverChapterWeight * (0.22 + 0.82 * computeLoad) + seamFlow * 0.15, 0, 1.2);
  // Sweeping tide front across the silicon X-axis (-2.4 to +2.4) for vivid visual contrast on the die!
  const tideFrontX = riverChapterWeight > 0.05
    ? lerp(-2.5, 2.8, clamp(computeLoad * 1.15 - 0.06, 0, 1))
    : 3.5;

  // 6. Ch V: Precision Bit-Depth Reduction & Shared Block Scale Factor (Microscaling)
  const precisionWeight = bellCurve(cp, 0.512, 0.532, 0.625, 0.646);
  // Bit reduction ramps up immediately in Ch V (52% -> 56.5%) and stays active throughout Ch V
  const quantizeAmount = precisionWeight * smoothstep(0.516, 0.556, cp);
  // Block Microscaling sweeps in across the second half of Ch V (57.2% -> 61.5%), recovering detail within 4 levels!
  const microscaleAmount = precisionWeight * smoothstep(0.570, 0.610, cp);
  const microscaleSweepX = invLerp(0.568, 0.612, cp);

  // 7. Ch VI: Tensor Core Optical Loom & 6-Stratum AI Inference
  const loomUnfold = bellCurve(cp, 0.634, 0.660, 0.744, 0.770);
  const inferencePhase = clamp(invLerp(0.652, 0.748, cp), 0, 1);

  // 8. Ch VII & VIII: Multi-Scale Expansion (Tray -> NVL72 Rack -> Datacenter) & Return
  const trayReveal = bellCurve(cp, 0.758, 0.778, 0.962, 0.985);
  const rackReveal = bellCurve(cp, 0.798, 0.818, 0.938, 0.964);
  const datacenterReveal = bellCurve(cp, 0.850, 0.872, 0.916, 0.942);
  // Distributed task scatter -> compute -> NVLink convergence wave across racks
  const allReduceWave = invLerp(0.858, 0.912, cp);

  return {
    progress: cp,
    time,
    chapterIndex,
    chapter: CHAPTERS[chapterIndex],
    camera: cam,
    packageExplode,
    lidLift,
    clipPlaneX,
    seamFlow,
    cityMorph,
    coreDive,
    swarmCycle,
    riverChapterWeight,
    computeLoad,
    hbmFlow,
    tideFrontX,
    precisionWeight,
    quantizeAmount,
    microscaleAmount,
    microscaleSweepX,
    loomUnfold,
    inferencePhase,
    trayReveal,
    rackReveal,
    datacenterReveal,
    allReduceWave
  };
}

/**
 * Strictly monotonic piecewise cubic Hermite curve (Fritsch-Carlson) mapping normalized
 * export time u in [0, 1] -> scroll progress p in [0, 1].
 * Guarantees dp/du > 0 everywhere ("页面从开头到结尾一直在滚动，中途不停顿") while
 * modulating scroll pace gracefully across chapters.
 */
const EXPORT_KNOTS = [
  { u: 0.000, p: 0.000 },
  { u: 0.145, p: 0.135 }, // Ch I: Package peel & cross-section (8.1s)
  { u: 0.265, p: 0.260 }, // Ch II: Nocturnal die city (6.7s)
  { u: 0.390, p: 0.390 }, // Ch III: 4,096 Parallel swarm dive (7.0s)
  { u: 0.515, p: 0.515 }, // Ch IV: Starvation vs HBM3e flood (7.0s)
  { u: 0.645, p: 0.640 }, // Ch V: Precision quantization & block microscaling (7.3s)
  { u: 0.775, p: 0.765 }, // Ch VI: Tensor optical loom & AI inference (7.3s)
  { u: 0.915, p: 0.910 }, // Ch VII: GB200 -> NVL72 -> Datacenter all-reduce (7.8s)
  { u: 1.000, p: 1.000 }  // Ch VIII: Continuous telescope back to B200 die (4.8s)
];

// Precompute monotone Fritsch-Carlson tangents
const EXPORT_SLOPES = (() => {
  const n = EXPORT_KNOTS.length;
  const secants = new Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    secants[i] = (EXPORT_KNOTS[i + 1].p - EXPORT_KNOTS[i].p) / (EXPORT_KNOTS[i + 1].u - EXPORT_KNOTS[i].u);
  }
  const m = new Array(n);
  m[0] = secants[0];
  m[n - 1] = secants[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = 0.5 * (secants[i - 1] + secants[i]);
  }
  for (let i = 0; i < n - 1; i++) {
    const d = secants[i];
    const a = m[i] / d;
    const b = m[i + 1] / d;
    const h = Math.hypot(a, b);
    if (h > 3) {
      const tau = 3 / h;
      m[i] = tau * a * d;
      m[i + 1] = tau * b * d;
    }
  }
  return m;
})();

export function evaluateExportScrollCurve(uRaw) {
  const u = clamp(uRaw, 0, 1);
  if (u <= 0) return 0;
  if (u >= 1) return 1;

  let i = 0;
  while (i < EXPORT_KNOTS.length - 2 && u > EXPORT_KNOTS[i + 1].u) {
    i++;
  }
  const k0 = EXPORT_KNOTS[i];
  const k1 = EXPORT_KNOTS[i + 1];
  const h = k1.u - k0.u;
  const t = (u - k0.u) / h;
  const t2 = t * t;
  const t3 = t2 * t;

  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  return clamp(
    h00 * k0.p + h10 * h * EXPORT_SLOPES[i] + h01 * k1.p + h11 * h * EXPORT_SLOPES[i + 1],
    0,
    1
  );
}
