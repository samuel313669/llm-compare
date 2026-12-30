/**
 * Deterministic 76.0-second global cinema timeline for 「星际战舰编队：旗舰与护卫舰」.
 *
 * Every transform, weapon shot, fracture chunk, shield wave, thruster boost, shuttle loop,
 * interior mechanism, dynamic local light, and camera cut/sweep is a PURE function of `t ∈ [0, 76.0)`.
 * Ensures:
 *   - Identical visuals & speeds at 3 fps and 60 fps during `window.videoExport`
 *   - Instant order-independent seeking across all run segments without drifting state
 *   - Seamless visual handoff from t = 76.0s back to t = 0.0s (no blackouts, no resets in frame!)
 */

import {
  clamp, lerp, smoothstep, smootherstep, easeOutCubic, easeInCubic,
  mulberry32, sampleSplineVec3, sampleSplineScalar,
  mat4Create, mat4FromTRS, mat4FromForward, mat4TransformPoint,
  v3Add, v3Sub, v3Scale, v3Lerp, v3Norm, v3QuadraticBezier, DEG2RAD,
} from './math.js';

export const LOOP_DURATION = 76.0;

// Contiguous global export chunks (no camera/action resets across boundaries!)
export const EXPORT_RUNS = [
  { id: 'arrival',   start: 0.0,  end: 18.0 },
  { id: 'interiors', start: 18.0, end: 40.0 },
  { id: 'broadside', start: 40.0, end: 63.0 },
  { id: 'ascent',    start: 63.0, end: 76.0 },
];

export function getRunSpec(runId) {
  return EXPORT_RUNS.find((r) => r.id === runId) || EXPORT_RUNS[0];
}

// --- Deterministic Fleet Formation Roster (33 warships + 12 shuttles) ---
export function createFleetLayout() {
  const rng = mulberry32(20261224);

  // 14 Close Guard Frigates 「铁羽级」 — tight inner shell around flagship flanks, upper/lower & stern
  const guards = [
    // Close flanking foreground & midground pairs (clearly readable size contrast beside flagship!)
    { base: [305,  -18,  -90], fan: [45, -10, 0],  phase: 0.2 },
    { base: [-310,  22, -135], fan: [-45, 10, 0],  phase: 1.1 },
    { base: [268,   92,  210], fan: [65, 22, 0],   phase: 2.3 },
    { base: [-275, -78,  185], fan: [-62, -18, 0], phase: 3.1 },
    { base: [365,   65, -390], fan: [50, 12, 0],   phase: 0.8 },
    { base: [-380, -58, -420], fan: [-48, -14, 0], phase: 1.9 },
    // Rear guard screen stretching back into deep space
    { base: [185,  120, -640], fan: [35, 20, 0],   phase: 2.7 },
    { base: [-195, 118, -680], fan: [-35, 18, 0],  phase: 3.9 },
    { base: [220, -110, -760], fan: [40, -22, 0],  phase: 4.5 },
    { base: [-230,-115, -790], fan: [-42, -20, 0], phase: 5.1 },
    { base: [470,  -95, -240], fan: [75, -16, 0],  phase: 1.4 },
    { base: [-485,  90, -290], fan: [-78, 16, 0],  phase: 2.8 },
    { base: [120,  155, -1020], fan: [22, 24, 0],  phase: 3.4 },
    { base: [-135,-145, -1120], fan: [-22, -24, 0],phase: 4.9 },
  ];

  // 18 Vanguard Missile Frigates 「长翎级」 — sweeping wide forward & outer wings + deep trailing columns!
  const vanguards = [
    // Forward hero missile strike wings (fan outward before broadside!)
    { base: [345,   32,  490], fan: [95,  16, -20], phase: 0.1, fires: true },
    { base: [-355,  38,  520], fan: [-98, 22, -10], phase: 0.7, fires: true },
    { base: [510,  -45,  340], fan: [105, -15, 10], phase: 1.4, fires: true },
    { base: [-515,  -8,  320], fan: [-102, 5, 15],  phase: 2.1, fires: true },
    { base: [255,  112,  650], fan: [88,  32, -25], phase: 2.9, fires: true },
    { base: [-260,-105,  640], fan: [-90, -28,-20], phase: 3.4, fires: true },
    // Outer sweeping chevron echelons (multi-depth parallax!)
    { base: [640,   88,  140], fan: [80, 12, 0],    phase: 0.5, fires: false },
    { base: [-660,  76,  120], fan: [-82, 10, 0],   phase: 1.8, fires: false },
    { base: [740, -112, -160], fan: [92, -14, 0],   phase: 2.4, fires: false },
    { base: [-725,-124, -195], fan: [-90, -16, 0],  phase: 3.6, fires: false },
    { base: [640, -135, -480], fan: [72, -18, 0],   phase: 4.1, fires: false },
    { base: [-580,-152, -540], fan: [-74, -20, 0],  phase: 4.8, fires: false },
    // Deep horizon escort columns giving endless fleet depth!
    { base: [420,   42, -980], fan: [50, 10, 0],    phase: 1.2, fires: false },
    { base: [-435,  55,-1040], fan: [-52, 12, 0],   phase: 2.6, fires: false },
    { base: [680,  -45,-1280], fan: [65, -8, 0],    phase: 3.8, fires: false },
    { base: [-690, -35,-1340], fan: [-68, -6, 0],   phase: 5.2, fires: false },
    { base: [320, -185,-1540], fan: [45, -12, 0],   phase: 0.9, fires: false },
    { base: [-340, 195,-1620], fan: [-45, 14, 0],   phase: 1.7, fires: false },
  ];

  // 12 Active Shuttles 「梭影级」 looping along flagship hull, turrets, stern & inside hangar!
  const shuttles = [];
  for (let i = 0; i < 12; i++) {
    shuttles.push({
      id: i,
      phase: i / 12,
      speed: 0.045 + (i % 4) * 0.008,
      orbitType: i < 4 ? 'hangar' : (i < 8 ? 'hull' : 'flank'),
      radius: 170 + rng() * 140,
      yOff: -35 + (i % 5) * 28,
    });
  }

  return { guards, vanguards, shuttles };
}

/**
 * Deterministic positions for 5 destructible hero asteroids, 6 CIWS targets & ambient belt.
 */
export function createAsteroidLayout() {
  const rng = mulberry32(424242);
  const hero = [
    // Hero 0: Giant central main beam target right down bow sightline!
    { id: 0, pos: [28, 12, 1290],    r: [68, 52, 62], hitTime: 44.8, splitTime: 46.8, weapon: 'beam' },
    // Hero 1: Starboard pulse target
    { id: 1, pos: [275, 62, 1080],   r: [42, 34, 38], hitTime: 50.0, splitTime: 52.8, weapon: 'pulse' },
    // Hero 2: Port pulse target
    { id: 2, pos: [-255, -34, 1130], r: [44, 32, 40], hitTime: 50.6, splitTime: 53.5, weapon: 'pulse' },
    // Hero 3: Starboard missile target
    { id: 3, pos: [335, -24, 1360],  r: [54, 42, 48], hitTime: 57.6, splitTime: 58.6, weapon: 'missile' },
    // Hero 4: Port missile target
    { id: 4, pos: [-305, 58, 1340],  r: [50, 44, 46], hitTime: 58.2, splitTime: 59.3, weapon: 'missile' },
  ];

  // 6 smaller CIWS targets scattered between fleet and hero cluster
  const ciws = [
    { pos: [175,  24,  880], r: [16, 14, 15], hitTime: 50.6 },
    { pos: [-185, 36,  910], r: [15, 13, 16], hitTime: 51.4 },
    { pos: [215, -48,  960], r: [18, 15, 16], hitTime: 52.2 },
    { pos: [-210,-52,  940], r: [17, 14, 15], hitTime: 53.0 },
    { pos: [140,  78, 1020], r: [16, 14, 14], hitTime: 53.8 },
    { pos: [-145, 70,  990], r: [15, 13, 16], hitTime: 54.6 },
  ];

  // 22 ambient framing rocks giving layered depth parallax
  const ambient = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + rng() * 0.4;
    const dist = 360 + rng() * 580;
    const x = Math.cos(a) * dist;
    const y = (rng() - 0.5) * 320;
    const z = 820 + rng() * 1100;
    ambient.push({
      pos: [x, y, z],
      scale: 0.7 + rng() * 1.4,
      yaw: rng() * Math.PI * 2,
      pitch: rng() * Math.PI,
      spin: 0.03 + rng() * 0.06,
      variant: i % 4,
    });
  }
  return { hero, ciws, ambient };
}

// --- Camera Program (exact seamless t=76.0 -> t=0.0 handoff!) ---
const CAM_ARRIVAL_KEYS = [
  // t=0.0s matches t=76.0s EXACTLY — unobstructed wide epic aft-starboard hero vista!
  { t: 0.0,  p: [690, 178, -740], target: [-15,  8,   90], fov: 49 },
  { t: 3.8,  p: [525, 108, -360], target: [20,  14,  180], fov: 48 },
  { t: 7.4,  p: [535, 142,   90], target: [0,   12,  -20], fov: 49 },
  { t: 10.6, p: [475, 134,  620], target: [0,   16,   80], fov: 48 },
  { t: 13.6, p: [340, -18,  410], target: [95,   4,  110], fov: 50 },
  { t: 16.0, p: [248,   8,  156], target: [142,  6,   96], fov: 52 },
  { t: 18.0, p: [138,   9,  122], target: [138,  2,  -45], fov: 57 },
];

const CAM_HANGAR_KEYS = [
  { t: 18.0, p: [138,   9,  122], target: [138,  2,  -45], fov: 57 },
  { t: 20.4, p: [136,   7,   72], target: [136,  1,  -95], fov: 58 },
  { t: 22.8, p: [136,   4,   -4], target: [140,  2, -148], fov: 58 },
  { t: 24.5, p: [138,   2,  -88], target: [142,  3, -149], fov: 60 },
];

const CAM_BRIDGE_KEYS = [
  { t: 24.5, p: [-42,  14,  -46], target: [0,   -2,   48], fov: 60 },
  { t: 26.8, p: [-20,   9,  -30], target: [0,    0,   52], fov: 58 },
  { t: 28.8, p: [ 22,  10,  -18], target: [-4,   1,   68], fov: 59 },
  { t: 30.5, p: [ 12,   6,   18], target: [0,    2,  140], fov: 62 },
];

const CAM_REACTOR_KEYS = [
  // Clean open cathedral air gap spiral (r=82, y in [-28..+44], strictly clear of rings<=64 & balconies>=88!)
  { t: 30.5, p: [ 80, -14,   14], target: [0,    2,    0], fov: 66 },
  { t: 32.5, p: [ 18,   2,  -80], target: [0,    0,    0], fov: 66 },
  { t: 34.4, p: [-78,  10,  -18], target: [0,    2,    0], fov: 66 },
  { t: 36.0, p: [-16,  38,   78], target: [0,    0,    0], fov: 66 },
];

const CAM_CONDUIT_KEYS = [
  { t: 36.0, p: [ -8,   4, -162], target: [0,    4,   80], fov: 64 },
  { t: 37.6, p: [  8,   1,  -62], target: [0,    2,  160], fov: 64 },
  { t: 39.0, p: [ -5,  -1,   42], target: [0,    2,  188], fov: 65 },
  { t: 40.0, p: [  0,   0,  136], target: [0,    2,  196], fov: 68 },
];

const CAM_BROADSIDE_KEYS = [
  // Establish clear bow canyon + fanning escorts + target asteroid cluster triangle!
  { t: 40.0, p: [225,  72,  680], target: [0,    8,  340], fov: 50 },
  { t: 43.4, p: [290, 128,  280], target: [16,  10,  880], fov: 52 },
  // Iconic Main Beam frame (elevated cleanly ABOVE flanking Vanguard wing!): Bow + Beam + Hero 0!
  { t: 46.8, p: [365, 198,  310], target: [22,  14,  920], fov: 52 },
  { t: 49.6, p: [425, 192,  460], target: [48,  16, 1080], fov: 51 },
  // Swing wide & elevated for Flagship Pulse Salvos + Guard CIWS rapid crossfire!
  { t: 52.8, p: [470, 218,  260], target: [95,  14,  990], fov: 53 },
  { t: 55.6, p: [505, 196,  560], target: [70,  14, 1180], fov: 52 },
  // High-angle heroic Missile Salvo arcs & delayed rolling detonations!
  { t: 59.2, p: [-525, 205, 480], target: [60,  12, 1240], fov: 52 },
  { t: 63.0, p: [465, 178,  680], target: [10,  14,  180], fov: 51 },
];

const CAM_ASCENT_KEYS = [
  { t: 63.0, p: [465, 178,  680], target: [10,  14,  180], fov: 51 },
  { t: 66.8, p: [715, 245,  320], target: [0,   12,  -40], fov: 52 },
  { t: 70.2, p: [780, 224, -260], target: [0,    8,   55], fov: 51 },
  { t: 73.2, p: [740, 198, -540], target: [-8,   8,   80], fov: 50 },
  // Exact seamless match to CAM_ARRIVAL_KEYS[0]!
  { t: 76.0, p: [690, 178, -740], target: [-15,  8,   90], fov: 49 },
];

/**
 * Evaluate forward-travel offset & acceleration factor so fleet continuously advances
 * through cosmos and leaves shattered battle asteroids safely behind before loop wrap!
 */
export function evaluateTravel(tRaw) {
  const t = ((tRaw % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION;
  // Smooth acceleration surge during t ∈ [69..76] decaying naturally during [0..6]
  const surgeEnd = smoothstep(68.8, 74.8, t);
  const surgeStart = 1.0 - smoothstep(0.0, 5.5, t);
  const accel = Math.max(surgeEnd, surgeStart * 0.85);
  // Subtle cruising speed + big surge for whipping dust parallax
  const travelZ = t * 52.0 + Math.pow(smoothstep(68.5, 76.0, t), 1.8) * 1450.0;
  // Cluster world offset relative to fleet: intact ahead at t=0..40, locked in front during broadside t=40..64, receding behind fast at t=64..76!
  let battleClusterZShift = 0;
  if (t >= 64.0) {
    battleClusterZShift = -Math.pow(smoothstep(64.0, 76.0, t), 1.65) * 3200.0;
  } else if (t < 18.0) {
    // Next fresh intact asteroid cluster smoothly approaching far ahead during cruise!
    battleClusterZShift = (1.0 - smoothstep(0.0, 40.0, t)) * 1850.0;
  } else if (t < 40.0) {
    battleClusterZShift = (1.0 - smoothstep(0.0, 40.0, t)) * 1850.0;
  }
  return { accel, travelZ, battleClusterZShift };
}

/**
 * Determine active space/interior mode & camera pose at global time t.
 */
export function evaluateCamera(tRaw) {
  const t = ((tRaw % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION;
  let mode = 'space';
  let keys = CAM_ARRIVAL_KEYS;
  if (t < 18.0) {
    mode = 'space';
    keys = CAM_ARRIVAL_KEYS;
  } else if (t < 24.5) {
    mode = 'hangar';
    keys = CAM_HANGAR_KEYS;
  } else if (t < 30.5) {
    mode = 'bridge';
    keys = CAM_BRIDGE_KEYS;
  } else if (t < 36.0) {
    mode = 'reactor';
    keys = CAM_REACTOR_KEYS;
  } else if (t < 40.0) {
    mode = 'conduit';
    keys = CAM_CONDUIT_KEYS;
  } else if (t < 63.0) {
    mode = 'space';
    keys = CAM_BROADSIDE_KEYS;
  } else {
    mode = 'space';
    keys = CAM_ASCENT_KEYS;
  }

  const pos = sampleSplineVec3(keys, 'p', t);
  const target = sampleSplineVec3(keys, 'target', t);
  const fov = sampleSplineScalar(keys, 'fov', t);

  // Subtle heavy cinema camera handheld sway during main beam impact & missile blasts!
  let shake = 0;
  if (t > 44.8 && t < 49.4) shake = 0.8 * Math.sin(t * 28.0);
  if (t > 57.5 && t < 60.4) shake += 1.1 * Math.sin(t * 34.0) * smoothstep(60.4, 57.8, t);
  if (shake !== 0 && mode === 'space') {
    pos[0] += shake * 1.1;
    pos[1] += shake * 0.7;
  }

  return { mode, pos, target, fov: fov * DEG2RAD, up: [0, 1, 0] };
}

/**
 * Evaluate active ship transforms, shield deployment/opacity, thruster surge,
 * turrets, shuttles, missiles, beams, CIWS, explosions, asteroid fractures & lights!
 */
export function evaluateWorldState(tRaw, fleet, asteroids, flagshipDef, guardDef, vanguardDef) {
  const t = ((tRaw % LOOP_DURATION) + LOOP_DURATION) % LOOP_DURATION;
  const { accel, travelZ, battleClusterZShift } = evaluateTravel(t);

  // Fan-out escorts smoothly before broadside & rejoin formation for high-speed cruise!
  const fanOut = smoothstep(39.0, 43.2, t) * (1.0 - smoothstep(62.5, 69.5, t));

  // Fleet-wide thruster surge multiplier
  const thrustBoost = 0.25 + accel * 1.65;

  // Shield waves (flagship first at t=63.2s, escorts cascade outward; afterglow thins over t=0..7s!)
  const shieldStateFor = (delay, isFlagship = false) => {
    if (t >= 63.0) {
      const localT = t - (63.2 + delay);
      const deploy = clamp(localT / (isFlagship ? 3.2 : 2.1), 0, 1);
      const op = localT > 0 ? smoothstep(0, 0.4, localT) * lerp(1.0, 0.78, smoothstep(3.0, 7.0, localT)) : 0;
      return { deploy, opacity: op, glow: op * (0.5 + 0.5 * (1 - deploy * 0.5)) };
    }
    if (t < 8.5) {
      // Seamless continuation of post-acceleration thinning shield afterglow!
      const fade = 1.0 - smoothstep(0.5, 7.8, t);
      return { deploy: 1.0, opacity: fade * 0.62, glow: fade * 0.48 };
    }
    return { deploy: 0, opacity: 0, glow: 0 };
  };

  // Flagship subtle alive sway (near zero so hangar stays aligned!)
  const flagPos = [Math.sin(t * 0.25) * 1.2, Math.cos(t * 0.31) * 0.8, 0];
  const flagMat = mat4Create();
  mat4FromTRS(flagMat, flagPos, 0, 0, Math.sin(t * 0.22) * 0.004, 1);
  const flagShield = shieldStateFor(0.0, true);

  // Guard Frigates (14)
  const guardStates = fleet.guards.map((g, i) => {
    const px = g.base[0] + g.fan[0] * fanOut + Math.sin(t * 0.35 + g.phase) * 4.5;
    const py = g.base[1] + g.fan[1] * fanOut + Math.cos(t * 0.28 + g.phase * 1.3) * 3.8;
    const pz = g.base[2] + g.fan[2] * fanOut + Math.sin(t * 0.22 + g.phase * 0.7) * 6.0;
    const yaw = Math.sin(t * 0.25 + g.phase) * 0.025 + fanOut * (g.base[0] > 0 ? -0.06 : 0.06);
    const pitch = Math.cos(t * 0.2 + g.phase) * 0.015;
    const roll = Math.sin(t * 0.24 + g.phase) * 0.035;
    const mat = mat4Create();
    mat4FromTRS(mat, [px, py, pz], yaw, pitch, roll, 1);
    const sh = shieldStateFor(0.9 + (i % 6) * 0.45 + Math.abs(g.base[2]) * 0.0008, false);
    return { pos: [px, py, pz], mat, shield: sh, phase: g.phase };
  });

  // Vanguard Missile Frigates (18)
  const vanguardStates = fleet.vanguards.map((vg, i) => {
    const px = vg.base[0] + vg.fan[0] * fanOut + Math.cos(t * 0.30 + vg.phase) * 5.2;
    const py = vg.base[1] + vg.fan[1] * fanOut + Math.sin(t * 0.26 + vg.phase * 1.2) * 4.0;
    const pz = vg.base[2] + vg.fan[2] * fanOut + Math.cos(t * 0.19 + vg.phase * 0.9) * 6.8;
    const yaw = Math.cos(t * 0.22 + vg.phase) * 0.022 + fanOut * (vg.base[0] > 0 ? -0.075 : 0.075);
    const pitch = Math.sin(t * 0.18 + vg.phase) * 0.018;
    const roll = Math.cos(t * 0.21 + vg.phase) * 0.04;
    const mat = mat4Create();
    mat4FromTRS(mat, [px, py, pz], yaw, pitch, roll, 1);
    const sh = shieldStateFor(1.3 + (i % 7) * 0.42 + Math.abs(vg.base[2]) * 0.001, false);
    return { pos: [px, py, pz], mat, shield: sh, phase: vg.phase, fires: vg.fires };
  });

  // Active Shuttles (12) — darting smoothly out of the open starboard hangar, hugging flagship hull, returning!
  const shuttleStates = fleet.shuttles.map((s) => {
    const u = (t * s.speed + s.phase) % 1.0;
    let pos = [0, 0, 0];
    let fwd = [0, 0, 1];
    if (s.orbitType === 'hangar') {
      // Launch straight down starboard hangar corridor, arc wide outside bow, sweep back!
      const p0 = [142, -10, -100];
      const p1 = [142,  -4,  150];
      const p2 = [235,  14,  280];
      const p3 = [275,  42,   60];
      const p4 = [228,  10, -120];
      const keys = [
        { t: 0.0, p: p0 }, { t: 0.30, p: p1 }, { t: 0.52, p: p2 },
        { t: 0.78, p: p3 }, { t: 0.94, p: p4 }, { t: 1.0, p: p0 },
      ];
      pos = sampleSplineVec3(keys, 'p', u);
      const nextP = sampleSplineVec3(keys, 'p', (u + 0.015) % 1.0);
      fwd = v3Norm(v3Sub(nextP, pos));
    } else if (s.orbitType === 'hull') {
      const ang = u * Math.PI * 2;
      const side = (s.id % 2 === 0) ? 1 : -1;
      pos = [
        side * (165 + Math.sin(ang) * 95),
        s.yOff + Math.cos(ang * 2) * 38,
        Math.cos(ang) * 440 + 40,
      ];
      const na = ((u + 0.015) % 1.0) * Math.PI * 2;
      const np = [
        side * (165 + Math.sin(na) * 95),
        s.yOff + Math.cos(na * 2) * 38,
        Math.cos(na) * 440 + 40,
      ];
      fwd = v3Norm(v3Sub(np, pos));
    } else {
      const ang = u * Math.PI * 2;
      pos = [
        Math.sin(ang) * (s.radius + 110),
        Math.cos(ang * 2) * 72 + 20,
        Math.cos(ang) * 340 - 120,
      ];
      const na = ((u + 0.015) % 1.0) * Math.PI * 2;
      const np = [
        Math.sin(na) * (s.radius + 110),
        Math.cos(na * 2) * 72 + 20,
        Math.cos(na) * 340 - 120,
      ];
      fwd = v3Norm(v3Sub(np, pos));
    }
    const mat = mat4Create();
    mat4FromForward(mat, pos, fwd, [0, 1, 0], 1);
    return { pos, fwd, mat };
  });

  // Hero Asteroid World Positions (shift back smoothly after battle so loop wrap stays pristine!)
  const heroStates = asteroids.hero.map((h) => {
    const wp = [h.pos[0], h.pos[1], h.pos[2] + battleClusterZShift];
    const hitT = t - h.hitTime;
    const splitT = t - h.splitTime;
    // Glow along interior fracture seams before & during splitting
    const crackHeat = hitT > 0 ? smoothstep(0, 1.4, hitT) * (1.0 - smoothstep(2.2, 8.5, splitT)) : 0;
    const splitElapsed = Math.max(0, splitT);
    return { ...h, worldPos: wp, hitT, splitT, crackHeat, splitElapsed };
  });

  // Flagship Main Beam Cannon state (t = 43.2 .. 49.8s)
  const beamCharge = (t >= 42.6 && t < 49.8)
    ? smoothstep(42.6, 44.6, t) * (1.0 - smoothstep(49.2, 49.8, t))
    : 0;
  const beamActive = (t >= 44.6 && t < 49.7)
    ? smoothstep(44.6, 44.82, t) * (1.0 - smoothstep(49.15, 49.7, t))
    : 0;
  const beamOrigin = mat4TransformPoint(flagMat, flagshipDef.beamMuzzle);
  const beamTarget = heroStates[0].worldPos;

  // Dynamic Local Event Lights (max 6)
  const lights = [];
  if (beamCharge > 0.05 || beamActive > 0.05) {
    lights.push({
      pos: beamOrigin,
      range: 520,
      col: [0.28, 0.88, 1.0],
      intensity: (beamCharge * 1.8 + beamActive * 2.4),
    });
  }
  if (beamActive > 0.05) {
    lights.push({
      pos: beamTarget,
      range: 420,
      col: [0.55, 0.92, 1.0],
      intensity: beamActive * 3.6,
    });
  }

  // Flagship Pulse Turret Salvos (staggered half-beat across 12 turrets, t = 49.2 .. 55.8s!)
  const pulseBolts = [];
  const turretStates = flagshipDef.turretMounts.map((m, idx) => {
    const hoverY = m.hover ? Math.sin(t * 1.4 + idx) * 2.2 : 0;
    const basePos = mat4TransformPoint(flagMat, [m.pos[0], m.pos[1] + hoverY, m.pos[2]]);
    const targetHero = m.pos[0] >= 0 ? heroStates[1] : heroStates[2];
    const dir = v3Norm(v3Sub(targetHero.worldPos, basePos));
    const baseMat = mat4Create();
    mat4FromTRS(baseMat, basePos, 0, 0, 0, 1);
    const barrelMat = mat4Create();
    mat4FromForward(barrelMat, basePos, dir, [0, 1, 0], 1);

    let flash = 0;
    // Each turret fires 4 staggered bursts (half-beat offset!)
    for (let s = 0; s < 4; s++) {
      const fireT = 49.2 + (idx % 6) * 0.24 + s * 1.15;
      const age = t - fireT;
      if (age >= -0.05 && age <= 0.16) flash = Math.max(flash, 1.0 - Math.abs(age) / 0.18);
      const flightDur = 0.72;
      if (age >= 0 && age <= flightDur + 0.35) {
        const muzzleW = [basePos[0] + dir[0] * 28, basePos[1] + dir[1] * 28, basePos[2] + dir[2] * 28];
        if (age <= flightDur) {
          const u = age / flightDur;
          const jitter = [(idx % 3 - 1) * 10, ((s % 2) - 0.5) * 8, 0];
          const hitP = v3Add(targetHero.worldPos, jitter);
          const pHead = v3Lerp(muzzleW, hitP, u);
          const pTail = v3Lerp(muzzleW, hitP, Math.max(0, u - 0.13));
          pulseBolts.push({ p0: pTail, p1: pHead, hit: false, age: 0, pos: pHead });
        } else {
          // Brief impact spark flash on rock face!
          const hitP = v3Add(targetHero.worldPos, [(idx % 3 - 1) * 10, ((s % 2) - 0.5) * 8, -28]);
          pulseBolts.push({ p0: hitP, p1: hitP, hit: true, age: age - flightDur, pos: hitP });
        }
      }
    }
    return { baseMat, barrelMat, flash, pos: basePos };
  });

  if (pulseBolts.length > 0 && lights.length < 5) {
    lights.push({ pos: heroStates[1].worldPos, range: 260, col: [0.35, 0.88, 1.0], intensity: 2.1 });
  }

  // Guard Frigate Rapid CIWS Staccato Tracers (t = 50.0 .. 57.8s!)
  const ciwsTracers = [];
  for (let i = 0; i < 6; i++) {
    const g = guardStates[i];
    const tgt = asteroids.ciws[i];
    const tgtPos = [tgt.pos[0], tgt.pos[1], tgt.pos[2] + battleClusterZShift];
    const offsets = guardDef.ciwsOffsets;
    for (let k = 0; k < 2; k++) {
      const mount = mat4TransformPoint(g.mat, offsets[k]);
      const baseFire = 50.0 + i * 0.25 + k * 0.12;
      // 18 tight staccato rapid pulses per turret!
      for (let b = 0; b < 18; b++) {
        const ft = baseFire + b * 0.26;
        const age = t - ft;
        const dur = 0.42;
        if (age >= 0 && age <= dur + 0.18) {
          if (age <= dur) {
            const u = age / dur;
            const spread = [Math.sin(b * 2.1 + i) * 6, Math.cos(b * 3.3) * 6, 0];
            const endP = v3Add(tgtPos, spread);
            ciwsTracers.push({
              p0: v3Lerp(mount, endP, Math.max(0, u - 0.10)),
              p1: v3Lerp(mount, endP, u),
              hit: false,
            });
          } else {
            ciwsTracers.push({ p0: tgtPos, p1: tgtPos, hit: true, age: age - dur });
          }
        }
      }
    }
  }

  // Vanguard Missile Salvos — curved arcing amber-trailed physical voxel missiles (t = 54.6 .. 60.4s!)
  const missiles = [];
  const blasts = [];
  const launchers = vanguardStates.filter((v) => v.fires); // 6 forward hero vanguard frigates!
  for (let li = 0; li < launchers.length; li++) {
    const vg = launchers[li];
    const targetHero = vg.pos[0] >= 0 ? heroStates[3] : heroStates[4];
    const ports = vanguardDef.missilePorts;
    // Launch 3 staggered missiles per vanguard frigate = 18 curving hero missiles!
    for (let m = 0; m < 3; m++) {
      const portLocal = ports[(m * 4 + li) % ports.length];
      const startP = mat4TransformPoint(vg.mat, portLocal);
      const launchT = 54.6 + li * 0.22 + m * 0.55;
      const flightDur = 2.65 + (m % 2) * 0.3;
      const age = t - launchT;
      if (age < 0) continue;

      // High sweeping arc control point curving gracefully outward then diving into asteroid!
      const sideSign = vg.pos[0] >= 0 ? 1 : -1;
      const ctrlP = [
        lerp(startP[0], targetHero.worldPos[0], 0.45) + sideSign * (75 + m * 38),
        lerp(startP[1], targetHero.worldPos[1], 0.42) + 88 + (m - 1) * 44,
        lerp(startP[2], targetHero.worldPos[2], 0.48),
      ];
      const hitJitter = [(m - 1) * 18, (li % 2 - 0.5) * 14, -22];
      const endP = v3Add(targetHero.worldPos, hitJitter);

      if (age <= flightDur) {
        const u = Math.pow(age / flightDur, 1.18); // visibly accelerates after clearing launch tube!
        const pos = v3QuadraticBezier(startP, ctrlP, endP, u);
        const nextU = Math.min(1, u + 0.02);
        const nextP = v3QuadraticBezier(startP, ctrlP, endP, nextU);
        const fwd = v3Norm(v3Sub(nextP, pos));
        const mat = mat4Create();
        mat4FromForward(mat, pos, fwd, [0, 1, 0], 1);
        // Sample trailing curve points
        const trail = [];
        const segs = 9;
        for (let k = 0; k <= segs; k++) {
          const tu = Math.max(0, u - 0.38 * (1 - k / segs));
          trail.push(v3QuadraticBezier(startP, ctrlP, endP, tu));
        }
        missiles.push({ pos, fwd, mat, trail, ignited: age > 0.22 });
      } else if (age <= flightDur + 2.4) {
        // Delayed rolling detonation & fading smoke/trail glow!
        const blastAge = age - flightDur;
        blasts.push({ pos: endP, age: blastAge, dur: 2.4, color: [1.0, 0.55, 0.16], scale: 68 });
        if (blastAge < 1.2) {
          const fade = 1.0 - blastAge / 1.2;
          const trail = [];
          for (let k = 0; k <= 7; k++) {
            const tu = 0.58 + 0.42 * (k / 7);
            trail.push(v3QuadraticBezier(startP, ctrlP, endP, tu));
          }
          missiles.push({ pos: endP, fwd: [0, 0, 1], mat: null, trail, fade, ignited: false });
        }
      }
    }
  }

  // Add hero beam detonation flash on Hero 0 split!
  if (t >= 46.5 && t <= 51.0) {
    blasts.push({ pos: heroStates[0].worldPos, age: t - 46.5, dur: 4.5, color: [0.38, 0.92, 1.0], scale: 120 });
  }
  if (blasts.length > 0 && lights.length < 6) {
    const b0 = blasts[blasts.length - 1];
    lights.push({ pos: b0.pos, range: 460, col: b0.color, intensity: Math.max(0, 1 - b0.age / b0.dur) * 3.8 });
  }

  // Engine glow light bouncing onto flagship stern during acceleration
  if (accel > 0.05 && lights.length < 6) {
    lights.push({ pos: [0, 0, -560], range: 360, col: [0.22, 0.78, 1.0], intensity: accel * 2.4 });
  }

  return {
    t,
    accel,
    travelZ,
    battleClusterZShift,
    thrustBoost,
    flagMat,
    flagShield,
    guardStates,
    vanguardStates,
    shuttleStates,
    heroStates,
    turretStates,
    beamCharge,
    beamActive,
    beamOrigin,
    beamTarget,
    pulseBolts,
    ciwsTracers,
    missiles,
    blasts,
    lights,
  };
}
