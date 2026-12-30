// Pure Deterministic 78.0-Second Global Cinematic Choreography & Fleet Simulation
// Every ship pose, shuttle path, weapon volley, asteroid cleavage chunk, shield wave,
// interior mechanism, dynamic point light, and camera spline is a closed-form function
// of global loop time `t in [0, LOOP_DURATION)`.
// Guarantees bit-exact frame seeking at 3fps / 60fps and seamless C1 loop closure (78.0 -> 0.0).

import {
  clamp,
  lerp,
  smoothstep,
  smootherstep,
  createRng,
  v3Add,
  v3Sub,
  v3Scale,
  v3Lerp,
  v3Norm,
  v3Dist,
  sampleKeyframes,
  bezier3,
  bezier3Deriv,
  mat4Identity,
  mat4Compose,
  mat4FromDir,
  mat4FromAxisAngle,
  mat4TransformPoint,
  DEG2RAD,
} from './math.js';

import {
  FLAGSHIP_THRUSTERS,
  FLAGSHIP_PULSE_MOUNTS,
  FLAGSHIP_SPINAL_MUZZLE,
} from './models/flagship.js';

import {
  ESCORT_THRUSTERS,
  ESCORT_CIWS_MOUNTS,
  VANGUARD_THRUSTERS,
  VANGUARD_MISSILE_CELLS,
} from './models/frigates.js';

import {
  BRIDGE_WORLD_OFFSET,
  HANGAR_PARKED_SHUTTLES,
} from './models/interiors.js';

export const LOOP_DURATION = 78.0;

// Exact integer-second export runs spanning the full 78s seamless loop.
// Run boundaries at t=20s (mid-hangar glide) and t=65s (mid-wide sweep) intentionally
// exercise continuous camera motion across export chunk seams!
export const EXPORT_RUNS = [
  { id: 'act1_fleet',    start: 0,  end: 20 },
  { id: 'act2_interior', start: 20, end: 46 },
  { id: 'act3_weapons',  start: 46, end: 65 },
  { id: 'act4_shields',  start: 65, end: 78 },
];

export const SUN_DIR = v3Norm([0.64, 0.40, 0.65]);

// ============================================================================
// 1. MULTI-TIER ARMADA FORMATION LAYOUT (1 Flagship + 20 Escorts + 16 Vanguards = 37 Warships)
// ============================================================================
function createFleetLayout() {
  // 20 Escort Frigates (近卫舰): close foreground fly-by, combat flankers, vertical & deep rear columns
  const escorts = [
    // #0, #1: Hero foreground fly-by escorts framing opening Shot 1!
    { pos: [365, -24, -180],   spread: [70, -10, 40],   shieldDelay: 0.45, heroCIWS: false },
    { pos: [420, 92, 165],     spread: [90, 25, 60],    shieldDelay: 0.70, heroCIWS: false },
    // #2, #3, #4, #5: Port-forward combat escorts firing CIWS during Shot 8!
    { pos: [315, 22, 410],     spread: [65, 10, 35],    shieldDelay: 0.55, heroCIWS: true },
    { pos: [375, -58, 535],    spread: [75, -18, 45],   shieldDelay: 0.80, heroCIWS: true },
    { pos: [248, 86, 465],     spread: [55, 24, 30],    shieldDelay: 0.90, heroCIWS: true },
    { pos: [295, -96, 330],    spread: [60, -24, 25],   shieldDelay: 1.05, heroCIWS: true },
    // Starboard inner & mid guard ring
    { pos: [-310, 18, 360],    spread: [-85, 12, 30],   shieldDelay: 0.65, heroCIWS: false },
    { pos: [-365, -66, 130],   spread: [-95, -20, 15],  shieldDelay: 0.95, heroCIWS: false },
    { pos: [-290, 118, -95],   spread: [-75, 28, -10],  shieldDelay: 1.25, heroCIWS: false },
    { pos: [-435, -20, -240],  spread: [-105, -8, -25], shieldDelay: 1.50, heroCIWS: false },
    // Dorsal & Ventral close citadel guard echelons (strong vertical 3D layering!)
    { pos: [175, 198, -60],    spread: [50, 48, 10],    shieldDelay: 0.85, heroCIWS: false },
    { pos: [-185, 212, 95],    spread: [-55, 52, 20],   shieldDelay: 1.10, heroCIWS: false },
    { pos: [165, -188, 70],    spread: [48, -44, 15],   shieldDelay: 1.00, heroCIWS: false },
    { pos: [-195, -196, -155], spread: [-55, -48, -15], shieldDelay: 1.35, heroCIWS: false },
    // Deep receding stern & outer trailing columns (depth & parallax!)
    { pos: [260, 48, -610],    spread: [65, 15, -40],   shieldDelay: 1.75, heroCIWS: false },
    { pos: [-275, -42, -640],  spread: [-70, -14, -45], shieldDelay: 1.85, heroCIWS: false },
    { pos: [490, 132, -520],   spread: [95, 30, -35],   shieldDelay: 2.05, heroCIWS: false },
    { pos: [-510, 96, -590],   spread: [-100, 26, -40], shieldDelay: 2.20, heroCIWS: false },
    { pos: [140, -112, -960],  spread: [45, -26, -60],  shieldDelay: 2.55, heroCIWS: false },
    { pos: [-180, 128, -1080], spread: [-55, 32, -70],  shieldDelay: 2.85, heroCIWS: false },
  ];

  // 16 Vanguard Frigates (前卫舰): forward spearhead & wide outer flanking perimeter
  const vanguards = [
    // #0, #1, #2, #3: Hero Port-Forward Missile Vanguards (visible out Bridge window & firing in Shot 8!)
    { pos: [360, 56, 650],     spread: [85, 18, 45],    shieldDelay: 0.60, heroMissile: true },
    { pos: [445, -34, 570],    spread: [105, -16, 40],  shieldDelay: 0.85, heroMissile: true },
    { pos: [195, 128, 720],    spread: [65, 36, 50],    shieldDelay: 0.95, heroMissile: true },
    { pos: [260, -124, 675],   spread: [78, -32, 42],   shieldDelay: 1.15, heroMissile: true },
    // Forward Starboard & Central Spearhead (clearly visible fanning outward through Bridge viewport!)
    { pos: [-220, 74, 730],    spread: [-95, 22, 55],   shieldDelay: 0.75, heroMissile: false },
    { pos: [-350, -48, 660],   spread: [-115, -20, 48], shieldDelay: 1.05, heroMissile: false },
    { pos: [-140, -118, 860],  spread: [-75, -34, 65],  shieldDelay: 1.25, heroMissile: false },
    { pos: [120, 152, 920],    spread: [70, 42, 70],    shieldDelay: 1.35, heroMissile: false },
    // Outer Wide Perimeter Outriders (dramatic silhouette framing across huge spatial width!)
    { pos: [645, 148, 310],    spread: [120, 35, 30],   shieldDelay: 1.55, heroMissile: false },
    { pos: [-660, 118, 280],   spread: [-125, 32, 25],  shieldDelay: 1.65, heroMissile: false },
    { pos: [690, -135, 140],   spread: [130, -35, 15],  shieldDelay: 1.80, heroMissile: false },
    { pos: [-685, -142, 85],   spread: [-128, -38, 12], shieldDelay: 1.95, heroMissile: false },
    { pos: [735, 48, -280],    spread: [110, 16, -20],  shieldDelay: 2.15, heroMissile: false },
    { pos: [-610, -28, -320],  spread: [-115, -10, -25],shieldDelay: 2.30, heroMissile: false },
    { pos: [410, 210, -820],   spread: [85, 45, -55],   shieldDelay: 2.65, heroMissile: false },
    { pos: [-430, -190, -890], spread: [-90, -42, -60], shieldDelay: 2.95, heroMissile: false },
  ];

  // Add deterministic individual sway seeds
  escorts.forEach((s, i) => { s.seed = 100 + i * 17.31; s.id = i; });
  vanguards.forEach((s, i) => { s.seed = 300 + i * 23.17; s.id = i; });
  return { escorts, vanguards };
}

export const FLEET_LAYOUT = createFleetLayout();

// ============================================================================
// 2. SURGE, SPREAD, SHIELD & CLUSTER DRIFT CURVES (Seamless at t=78.0 -> t=0.0!)
// ============================================================================

// Finale surge ramps 0 -> 0.76 across 69.0..78.0 and seamlessly decays 0.76 -> 0 across 0.0..5.2!
export function getSurgeFactor(t) {
  if (t < 5.2) {
    return 0.76 * (1.0 - smootherstep(0.0, 5.2, t));
  }
  if (t > 69.0) {
    return 0.76 * smootherstep(69.0, 78.0, t);
  }
  return 0.0;
}

// Pre-combat widening (40..47s) and post-combat reformation (64..70.5s)
export function getSpreadFactor(t) {
  const open = smootherstep(39.5, 47.0, t);
  const close = smootherstep(63.8, 70.8, t);
  return open * (1.0 - close);
}

// Shield state per ship: cascades across fleet in Act 4 (65.2..70.5s) -> settles to 0.38 at t=78.0
// -> seamlessly fades 0.38 -> 0.0 across opening 0.0..4.8s!
export function getShieldState(t, delay) {
  if (t < 4.8) {
    return {
      deploy: 1.0,
      alpha: 0.38 * (1.0 - smootherstep(0.0, 4.8, t)),
    };
  }
  const tStart = 65.2 + delay;
  if (t < tStart) {
    return { deploy: 0.0, alpha: 0.0 };
  }
  const local = t - tStart;
  const deploy = smootherstep(0.0, 2.3, local);
  const fadeIn = smoothstep(0.0, 0.38, local);
  // Gently ease opacity down toward 0.38 by t=78.0 so loop seam is completely invisible!
  const tailEase = lerp(1.0, 0.38, smootherstep(73.2, 78.0, t));
  return { deploy, alpha: fadeIn * tailEase };
}

// Compute individual ship world transform at time `t`
export function getShipTransform(baseShip, t, isVanguard) {
  const spread = getSpreadFactor(t);
  const surge = getSurgeFactor(t);
  const s = baseShip.seed;

  // Gentle organic station-keeping hover & slow micro-yaw/roll
  const swayX = Math.sin(t * 0.42 + s) * 4.5 + Math.cos(t * 0.21 + s * 1.3) * 2.2;
  const swayY = Math.cos(t * 0.36 + s * 0.7) * 3.8;
  const swayZ = Math.sin(t * 0.28 + s * 1.7) * 5.0;

  // Surge wave propagates smoothly across formation so rear & flank ships visibly accelerate forward!
  const surgeLead = (isVanguard ? 46 : 32) * surge * (0.85 + 0.15 * Math.sin(s));

  const pos = [
    baseShip.pos[0] + baseShip.spread[0] * spread + swayX,
    baseShip.pos[1] + baseShip.spread[1] * spread + swayY,
    baseShip.pos[2] + baseShip.spread[2] * spread + swayZ + surgeLead,
  ];

  // Subtle banking yaw/roll during formation widening and station-keeping
  const spreadRate = (t > 39.5 && t < 47.0) ? 1.0 : (t > 63.8 && t < 70.8) ? -0.8 : 0.0;
  const sideSign = Math.sign(baseShip.pos[0] || 1);
  const yaw = Math.sin(t * 0.32 + s) * 0.018 + sideSign * spreadRate * 0.055 * Math.sin(clamp((t - 39.5) / 7.5, 0, 1) * Math.PI);
  const pitch = Math.cos(t * 0.27 + s) * 0.012;
  const roll = -sideSign * spreadRate * 0.07 + Math.sin(t * 0.45 + s * 0.5) * 0.02;

  return {
    pos,
    yaw,
    pitch,
    roll,
    matrix: mat4Compose(pos, yaw, pitch, roll),
  };
}

// Flagship world transform (slight majestic breathing & surge forward feel)
export function getFlagshipTransform(t) {
  const surge = getSurgeFactor(t);
  const pos = [
    Math.sin(t * 0.22) * 2.2,
    Math.cos(t * 0.19) * 1.8,
    surge * 18.0,
  ];
  const yaw = Math.sin(t * 0.17) * 0.006;
  const pitch = Math.cos(t * 0.15) * 0.005;
  const roll = Math.sin(t * 0.21) * 0.008;
  return { pos, yaw, pitch, roll, matrix: mat4Compose(pos, yaw, pitch, roll) };
}

// ============================================================================
// 3. ASTEROID CLUSTER DRIFT & SEAMLESS TWO-CLUSTER LOOP REPLACEMENT
// ============================================================================
// Cluster A starts far ahead (zOff = +1360 at t=0), reaches combat range at t=46..64s,
// then sweeps rapidly backward past the fleet & far behind the camera (zOff = -2500 at t=78s)!
// Cluster B (fresh unbroken cluster!) enters far ahead during 67..78s, arriving at exact
// zOff = +1360 at t=78.0s === Cluster A at t=0.0s!
export function getClusterADriftZ(t) {
  if (t <= 46.0) {
    // Steady closing approach across Act 1 & Act 2 (1360 -> 60)
    return lerp(1360, 60, t / 46.0);
  }
  if (t <= 64.0) {
    // Slower relative drift during combat showcase (60 -> -75)
    return lerp(60, -75, (t - 46.0) / 18.0);
  }
  // Dramatic acceleration surge sweep! Shards fly rapidly past stern & vanish far behind camera!
  const u = (t - 64.0) / 14.0;
  return -75 - (u * 320 + Math.pow(u, 2.15) * 2180);
}

export function getClusterBDriftZ(t) {
  // Fresh approaching unbroken cluster emerging far on the forward horizon during finale surge!
  if (t < 66.0) return 99999; // Not visible yet
  const u = (t - 66.0) / 12.0;
  return lerp(3750, 1360, smootherstep(0, 1, u));
}

// Hero Asteroid base positions (when driftZ = 0, around t ~ 50s combat peak!)
export const HERO_ASTEROIDS = {
  alpha: { basePos: [44, 14, 1085],  hitTime: 49.4, rotSeed: [0.2, 0.5, 0.1] },  // Spinal Beam target!
  beta:  { basePos: [255, -24, 915], hitTime: 51.6, rotSeed: [-0.4, 0.3, 0.2] }, // Pulse + CIWS target!
  gamma: { basePos: [320, 58, 1175], hitTime: 59.6, rotSeed: [0.3, -0.5, 0.4] }, // Missile Salvo target!
};

// 10 Companion unhit voxel rocks framing the asteroid field with occlusion & depth parallax
export const AMBIENT_ROCKS = [
  { basePos: [-125, 92, 1180],  large: true,  spin: [0.05, 0.08, 0.03] },
  { basePos: [465, -78, 1040],  large: true,  spin: [-0.04, 0.06, 0.05] },
  { basePos: [165, 138, 1320],  large: true,  spin: [0.03, -0.07, 0.04] },
  { basePos: [-65, -108, 960],  large: true,  spin: [0.06, 0.04, -0.05] },
  { basePos: [395, 145, 985],   large: false, spin: [-0.09, 0.11, 0.06] },
  { basePos: [130, -95, 1210],  large: false, spin: [0.10, -0.08, 0.07] },
  { basePos: [525, 34, 1290],   large: false, spin: [0.07, 0.09, -0.08] },
  { basePos: [-235, 12, 1090],  large: false, spin: [-0.08, -0.06, 0.09] },
  { basePos: [215, 38, 815],    large: false, spin: [0.12, 0.05, 0.04] },
  { basePos: [360, -118, 845],  large: false, spin: [-0.06, 0.10, -0.07] },
];

export function getHeroAsteroidCenter(key, t, isClusterB = false) {
  const cfg = HERO_ASTEROIDS[key];
  const dz = isClusterB ? getClusterBDriftZ(t) : getClusterADriftZ(t);
  return [cfg.basePos[0], cfg.basePos[1], cfg.basePos[2] + dz];
}

// ============================================================================
// 4. DETERMINISTIC 4-WEAPON SCHEDULE (Spinal Beam, 16 Pulse Turrets, CIWS, 18 Missiles)
// ============================================================================

// Precompute deterministic Pulse Turret bolts (4 staggered salvos across 49.6..56.0s!)
function buildPulseBolts() {
  const bolts = [];
  const rng = createRng(7474);
  for (let salvo = 0; salvo < 4; salvo++) {
    const salvoBase = 49.6 + salvo * 1.48;
    for (let ti = 0; ti < FLAGSHIP_PULSE_MOUNTS.length; ti++) {
      const m = FLAGSHIP_PULSE_MOUNTS[ti];
      // Prioritize port-side & dorsal turrets visible in Shots 7-8, plus staggered starboard fire!
      const fireT = salvoBase + m.phase * 0.145 + (salvo % 2) * 0.05;
      // Aim primarily at Hero Asteroid Beta (and occasional shots onto Alpha's rim!)
      const targetKey = (salvo === 0 && ti % 3 === 0) ? 'alpha' : 'beta';
      const spreadOff = [(rng() - 0.5) * 34, (rng() - 0.5) * 28, (rng() - 0.5) * 28];
      const flightDur = 0.72 + rng() * 0.22;
      bolts.push({ turretIdx: ti, fireT, hitT: fireT + flightDur, targetKey, spreadOff });
    }
  }
  return bolts;
}

// Precompute Escort CIWS rapid-fire bursts (staccato twin-barrel alternating streams across 54.4..60.0s!)
function buildCIWSBursts() {
  const rounds = [];
  const rng = createRng(7488);
  const heroEscorts = [2, 3, 4, 5]; // Port-forward combat escorts
  for (const ei of heroEscorts) {
    for (let mi = 0; mi < 4; mi++) {
      // 2 tight bursts per mount, 12 rapid alternating rounds per burst!
      for (let burst = 0; burst < 2; burst++) {
        const bStart = 54.4 + burst * 2.55 + (ei - 2) * 0.22 + mi * 0.16;
        for (let r = 0; r < 11; r++) {
          const fireT = bStart + r * 0.115;
          const barrel = r % 2 === 0 ? 1 : -1;
          // Aim at Beta's freshly cleaved chunks & nearby ambient rock!
          const targetKey = (r + ei) % 4 === 0 ? 'gamma' : 'beta';
          const spreadOff = [(rng() - 0.5) * 68, (rng() - 0.5) * 58, (rng() - 0.5) * 65];
          const flightDur = 0.58 + rng() * 0.18;
          rounds.push({ escortIdx: ei, mountIdx: mi, barrel, fireT, hitT: fireT + flightDur, targetKey, spreadOff });
        }
      }
    }
  }
  return rounds;
}

// Precompute 18 Vanguard Voxel Missiles with multi-tier sweeping Bezier arcs (55.4..61.8s!)
function buildVanguardMissiles() {
  const missiles = [];
  const rng = createRng(7499);
  const shooters = [0, 1, 2, 3]; // Hero Missile Vanguards!
  for (let i = 0; i < 18; i++) {
    const vIdx = shooters[i % shooters.length];
    const cellIdx = (Math.floor(i / shooters.length) * 3 + (i % 3)) % VANGUARD_MISSILE_CELLS.length;
    const launchT = 55.4 + i * 0.135;
    const igniteDur = 0.42; // Cold ejection separation before rocket ignition!
    const flightDur = 3.05 + (i % 5) * 0.22;
    const hitT = launchT + igniteDur + flightDur;

    // Dramatic staggered vertical & lateral sweeping arc offsets so trails fan across space!
    const arcSide = ((i % 2 === 0) ? 1 : -1) * (85 + rng() * 140);
    const arcLift = (i % 3 === 0 ? 1 : i % 3 === 1 ? -0.7 : 0.45) * (95 + rng() * 95);
    const hitOff = [(rng() - 0.5) * 38, (rng() - 0.5) * 34, (rng() - 0.5) * 34];

    missiles.push({
      id: i,
      vanguardIdx: vIdx,
      cellLocal: VANGUARD_MISSILE_CELLS[cellIdx],
      launchT,
      igniteT: launchT + igniteDur,
      hitT,
      arcSide,
      arcLift,
      hitOff,
      targetKey: i % 5 === 4 ? 'alpha' : 'gamma',
    });
  }
  return missiles;
}

export const PULSE_BOLTS = buildPulseBolts();
export const CIWS_ROUNDS = buildCIWSBursts();
export const VANGUARD_MISSILES = buildVanguardMissiles();

// Spinal Beam Cannon state at time `t`
export function getSpinalBeamState(t) {
  const chargeStart = 46.5;
  const fireStart = 48.2;
  const fireEnd = 52.8;
  const fadeEnd = 53.9;

  if (t < chargeStart || t > fadeEnd) {
    return { active: false, charge: 0, beamPower: 0, startFrac: 0, endFrac: 0, muzzleOrb: 0 };
  }
  if (t < fireStart) {
    const u = (t - chargeStart) / (fireStart - chargeStart);
    return {
      active: true,
      charge: smootherstep(0, 1, u),
      beamPower: 0,
      startFrac: 0,
      endFrac: 0,
      muzzleOrb: Math.pow(u, 1.5),
    };
  }
  if (t <= fireEnd) {
    const uFire = (t - fireStart) / (fireEnd - fireStart);
    const extend = clamp((t - fireStart) / 0.14, 0, 1); // Blindingly fast beam extension from bow to Alpha!
    const pulse = 1.0 + 0.12 * Math.sin(t * 32.0) + 0.08 * Math.cos(t * 53.0);
    return {
      active: true,
      charge: 1.25 + 0.15 * Math.sin(t * 20.0),
      beamPower: pulse * smoothstep(0.0, 0.04, uFire),
      startFrac: 0.0,
      endFrac: extend,
      muzzleOrb: 1.25,
    };
  }
  // Cut-off & forward tail detachment (`52.8 .. 53.9s`)
  const uFade = (t - fireEnd) / (fadeEnd - fireEnd);
  return {
    active: true,
    charge: Math.max(0, 1.0 - uFade * 1.3),
    beamPower: Math.max(0, 1.0 - uFade) * 0.85,
    startFrac: smoothstep(0.0, 0.72, uFade), // Snaps cleanly away from muzzle!
    endFrac: 1.0,
    muzzleOrb: Math.max(0, 0.9 - uFade * 1.5),
  };
}

// Compute exact world position & direction of a Vanguard Missile at time `t`
export function evaluateMissile(m, t) {
  const vShip = FLEET_LAYOUT.vanguards[m.vanguardIdx];
  const vTrans = getShipTransform(vShip, Math.min(t, m.igniteT + 0.5), true);
  const pLaunch = mat4TransformPoint(vTrans.matrix, m.cellLocal);
  const pEject = [pLaunch[0] + Math.sign(m.cellLocal[0]) * 18, pLaunch[1] + 28, pLaunch[2] + 30];

  const targetCenter = getHeroAsteroidCenter(m.targetKey, m.hitT, false);
  const pTarget = v3Add(targetCenter, m.hitOff);

  const mid1 = [
    lerp(pEject[0], pTarget[0], 0.34) + m.arcSide * 0.85,
    lerp(pEject[1], pTarget[1], 0.34) + m.arcLift,
    lerp(pEject[2], pTarget[2], 0.30) + 45,
  ];
  const mid2 = [
    lerp(pEject[0], pTarget[0], 0.74) + m.arcSide * 0.45,
    lerp(pEject[1], pTarget[1], 0.74) + m.arcLift * 0.45,
    lerp(pEject[2], pTarget[2], 0.74) - 25,
  ];

  const samplePos = (time) => {
    if (time <= m.launchT) return pLaunch;
    if (time <= m.igniteT) {
      const u = (time - m.launchT) / (m.igniteT - m.launchT);
      return v3Lerp(pLaunch, pEject, smoothstep(0, 1, u));
    }
    const uRaw = clamp((time - m.igniteT) / (m.hitT - m.igniteT), 0, 1);
    // Accelerating rocket curve (slow ignition -> blistering terminal dive!)
    const u = Math.pow(uRaw, 1.38);
    return bezier3(pEject, mid1, mid2, pTarget, u);
  };

  const sampleDir = (time) => {
    if (time <= m.igniteT) return v3Norm(v3Sub(pEject, pLaunch));
    const uRaw = clamp((time - m.igniteT) / (m.hitT - m.igniteT), 0.001, 0.999);
    const u = Math.pow(uRaw, 1.38);
    return v3Norm(bezier3Deriv(pEject, mid1, mid2, pTarget, u));
  };

  return { pLaunch, pTarget, samplePos, sampleDir };
}

// ============================================================================
// 5. CONTINUOUS SHUTTLE CHOREOGRAPHY (7 Parked + 15 Active Flying Shuttles)
// ============================================================================
export function getActiveShuttles(t, flagshipMatrix) {
  const results = [];

  // 1) 7 Parked Shuttles inside the Hangar Bay recessed alcoves
  for (let i = 0; i < HANGAR_PARKED_SHUTTLES.length; i++) {
    const ps = HANGAR_PARKED_SHUTTLES[i];
    const worldPos = mat4TransformPoint(flagshipMatrix, ps.pos);
    results.push({
      pos: worldPos,
      matrix: mat4Compose(worldPos, ps.yaw, 0, 0),
      thrusterPower: 0.15, // Idle warm standby glow
      inHangar: true,
    });
  }

  // 2) Hero Shuttle #1 (Leads camera smoothly along Flagship flank & RIGHT INTO the Hangar Bay 11..27s!)
  {
    // Loopable continuous orbital patrol -> hangar return -> deep bay cruise -> launch cycle
    const s1Keys = [
      { t: 0.0,  pos: [176, -12, -290], target: [0,0,0], fov: 50 },
      { t: 5.5,  pos: [192, -32, 35],   target: [0,0,0], fov: 50 },
      { t: 10.5, pos: [218, 22, 320],   target: [0,0,0], fov: 50 },
      { t: 13.0, pos: [218, 12, 210],   target: [0,0,0], fov: 50 },
      { t: 16.0, pos: [178, 2, 118],    target: [0,0,0], fov: 50 },
      { t: 18.6, pos: [108, -4, 72],    target: [0,0,0], fov: 50 },
      { t: 21.5, pos: [78, -8, -14],    target: [0,0,0], fov: 50 },
      { t: 25.0, pos: [76, -12, -135],  target: [0,0,0], fov: 50 },
      { t: 30.0, pos: [80, -16, -175],  target: [0,0,0], fov: 50 },
      { t: 45.0, pos: [168, 14, 96],    target: [0,0,0], fov: 50 },
      { t: 62.0, pos: [224, 52, 280],   target: [0,0,0], fov: 50 },
      { t: 72.0, pos: [210, 14, -110],  target: [0,0,0], fov: 50 },
      { t: 78.0, pos: [176, -12, -290], target: [0,0,0], fov: 50 },
    ];
    const pNow = sampleKeyframes(s1Keys, t).pos;
    const pNext = sampleKeyframes(s1Keys, (t + 0.12) % LOOP_DURATION).pos;
    const dir = v3Norm(v3Sub(pNext, pNow));
    const wp = mat4TransformPoint(flagshipMatrix, pNow);
    const bank = clamp(-dir[0] * 0.45, -0.45, 0.45);
    results.push({
      pos: wp,
      matrix: mat4FromDir(wp, dir, [0, 1, 0], bank),
      thrusterPower: 0.9,
      inHangar: pNow[0] < 138 && pNow[2] > -210 && pNow[2] < 165,
    });
  }

  // 3) Hero Shuttle #2 (Departing OUT of the deep Hangar Bay past the camera toward open space during Shot 3!)
  {
    const s2Keys = [
      { t: 0.0,  pos: [170, 38, 165],   target: [0,0,0], fov: 50 },
      { t: 16.0, pos: [82, -16, -178],  target: [0,0,0], fov: 50 },
      { t: 20.5, pos: [84, -8, -88],    target: [0,0,0], fov: 50 },
      { t: 23.8, pos: [88, 2, 34],      target: [0,0,0], fov: 50 },
      { t: 26.8, pos: [148, 8, 118],    target: [0,0,0], fov: 50 },
      { t: 48.0, pos: [248, 62, 340],   target: [0,0,0], fov: 50 },
      { t: 66.0, pos: [215, 48, 250],   target: [0,0,0], fov: 50 },
      { t: 78.0, pos: [170, 38, 165],   target: [0,0,0], fov: 50 },
    ];
    const pNow = sampleKeyframes(s2Keys, t).pos;
    const pNext = sampleKeyframes(s2Keys, (t + 0.12) % LOOP_DURATION).pos;
    const dir = v3Norm(v3Sub(pNext, pNow));
    const wp = mat4TransformPoint(flagshipMatrix, pNow);
    results.push({
      pos: wp,
      matrix: mat4FromDir(wp, dir, [0, 1, 0], clamp(-dir[0] * 0.35, -0.35, 0.35)),
      thrusterPower: 0.85,
      inHangar: pNow[0] < 138 && pNow[2] > -210 && pNow[2] < 165,
    });
  }

  // 4) 13 Continuous Exterior Hull-Skimming Patrol Shuttles (instant 40:1 scale contrast along Flagship!)
  for (let i = 0; i < 13; i++) {
    const phase = (t / LOOP_DURATION) * Math.PI * 2 + i * 0.483;
    const side = i % 2 === 0 ? 1 : -1;
    // Closed periodic Lissajous-like orbital paths skimming safely outside the Flagship hull!
    const zSpan = 420 + (i % 3) * 65;
    const xBase = side * (175 + (i % 4) * 38);
    const yBase = ((i % 5) - 2) * 34;

    const evalLocal = (ang) => [
      xBase + Math.sin(ang * 2.0 + i) * 38,
      yBase + Math.cos(ang * 3.0 + i * 1.4) * 28,
      Math.sin(ang + i * 0.7) * zSpan,
    ];

    const p0 = evalLocal(phase);
    const p1 = evalLocal(phase + 0.03);
    const dir = v3Norm(v3Sub(p1, p0));
    const wp = mat4TransformPoint(flagshipMatrix, p0);
    results.push({
      pos: wp,
      matrix: mat4FromDir(wp, dir, [0, 1, 0], Math.sin(phase * 2.0 + i) * 0.32),
      thrusterPower: 0.78 + 0.4 * getSurgeFactor(t),
      inHangar: false,
    });
  }

  return results;
}

// ============================================================================
// 6. CINEMATIC CAMERA DIRECTOR & SCENE MODE DISPATCH (78.0s Seamless Loop!)
// ============================================================================
// Scene modes optimize rendering and control interior vs exterior lighting:
//   'exterior' : Full 37-ship Armada, Asteroids, Weapons, Shields, Space Dust (also draws Hangar nested in Flagship!)
//   'hangar'   : Through-Hangar Bay + Flagship Port Flank + Live Exterior Space visible out open mouth!
//   'reactor'  : 256x256x256 Multi-Deck Power Core Atrium + 4 Counter-Rotating Split Rings!
//   'corridor' : 360x104x72 Energy Loading & Conduit Corridor + Moving Slugs & Abstract Clamps!
//   'bridge'   : 136x136x62 Command Bridge + Live 3D Holo Fleet + Live Exterior Fleet/Bow/Asteroids out Viewport!

// Shot 1: Continuous Fleet Scale Reveal (0.0 .. 12.5s) with cyclic phantom keyframe at -2.8s for C1 loop!
const CAM_SHOT1 = [
  { t: -2.8, pos: [525, 62, -370],  target: [30, 12, 95],   fov: 49, roll: -0.02 }, // Phantom from Shot 9!
  { t:  0.0, pos: [472, 26, -345],  target: [35, 10, 115],  fov: 48, roll: -0.04 }, // EXACT loop anchor!
  { t:  3.2, pos: [338, -28, -90],  target: [12, 8, 210],   fov: 48, roll: -0.05 }, // Foreground escort sweeps off lower-left!
  { t:  6.4, pos: [248, -88, 175],  target: [0, -14, 360],  fov: 52, roll:  0.06 }, // Swoops under ventral belly ribs!
  { t:  9.5, pos: [295, 185, 595],  target: [0, 14, 150],   fov: 48, roll: -0.03 }, // Grand unobstructed bow-to-stern Flagship & armada vista!
  { t: 12.5, pos: [355, 118, 610],  target: [75, 18, 400],  fov: 46, roll:  0.00 }, // Reveals forward Vanguards & Asteroid horizon!
];

// Shot 2 + Shot 3: Continuous Shuttle Chase into 380-Voxel Through-Hangar (12.5 .. 26.5s, crosses t=20s seamlessly!)
const CAM_SHOT23 = [
  { t: 12.5, pos: [252, 22, 268],   target: [148, 4, 112],  fov: 50, roll: -0.05 },
  { t: 15.6, pos: [216, 10, 140],   target: [96, 0, 86],    fov: 52, roll: -0.04 },
  { t: 18.5, pos: [138, 4, 96],     target: [78, -2, -25],  fov: 55, roll: -0.02 }, // Enters cavernous Hangar Mouth!
  { t: 20.0, pos: [92, 3, 62],      target: [77, -3, -95],  fov: 56, roll:  0.00 }, // Crosses Run 1->2 seamlessly!
  { t: 23.0, pos: [79, 2, -16],     target: [77, -4, -185], fov: 56, roll:  0.01 }, // Under gantries & blast arch!
  { t: 26.5, pos: [74, 0, -116],    target: [56, -4, -206], fov: 54, roll:  0.02 }, // Sweeps past foreground pier!
];

// Shot 4: Power Core Atrium Multi-Deck Spiral Ascension (26.5 .. 33.5s) — Wide cathedral chasm r ~ 86!
const CAM_SHOT4 = [
  { t: 26.5, pos: [88, -74, -26],   target: [0, -16, 0],    fov: 62, roll: -0.04 },
  { t: 28.8, pos: [60, -16, 68],    target: [0, 12, 0],     fov: 64, roll: -0.02 },
  { t: 31.2, pos: [-44, 34, 78],    target: [0, 32, 0],     fov: 64, roll:  0.03 },
  { t: 33.5, pos: [-84, 78, 22],    target: [-8, 56, -10],  fov: 60, roll:  0.04 },
];

// Shot 5: Energy Loading & Conduit Corridor Push (33.5 .. 39.5s)
const CAM_SHOT5 = [
  { t: 33.5, pos: [-6, -5, -158],   target: [0, 0, 165],    fov: 60, roll:  0.02 },
  { t: 35.8, pos: [4, 1, -55],      target: [0, 0, 175],    fov: 60, roll: -0.03 },
  { t: 38.0, pos: [-4, 4, 52],      target: [0, 2, 184],    fov: 58, roll:  0.02 },
  { t: 39.5, pos: [9, 7, 122],      target: [0, 5, 186],    fov: 56, roll:  0.03 },
];

// Shot 6: Wide Command Bridge Panorama & Live Exterior Fleet through Panoramic Viewport (39.5 .. 46.0s)
// Coordinates are in Bridge local space (shifted by BRIDGE_WORLD_OFFSET + Flagship pos when rendered!)
const CAM_SHOT6_LOCAL = [
  { t: 39.5, pos: [36, 18, -50],    target: [0, 11, 20],    fov: 60, roll: -0.03 }, // Sweeping hall view: consoles both sides + roof arches!
  { t: 41.8, pos: [26, 14, -14],    target: [-4, 11, 26],   fov: 58, roll: -0.02 }, // Framing dark-basin Hub + live 3D holo fleet + window!
  { t: 43.8, pos: [-16, 14, 18],    target: [12, 9, 105],   fov: 54, roll:  0.01 }, // Looking past holo out panoramic window!
  { t: 46.0, pos: [2, 14, 46],      target: [28, 8, 220],   fov: 48, roll:  0.00 }, // Pushing straight toward bow & asteroids!
];

// Shot 7: Flagship Spinal Beam Main Cannon + Pulse Turrets Broadside (46.0 .. 54.5s)
const CAM_SHOT7 = [
  { t: 46.0, pos: [176, 82, 628],   target: [0, 8, 405],    fov: 50, roll: -0.03 }, // Hero framing of twin-pronged bow & 9 charging slots!
  { t: 47.7, pos: [172, 74, 595],   target: [4, 6, 470],    fov: 50, roll: -0.02 }, // Peak 9-slot ignition & condensing muzzle plasma orb!
  { t: 48.7, pos: [188, 68, 565],   target: [38, 14, 980],  fov: 50, roll: -0.01 }, // Beam blasts right out of glowing bow maw into Alpha!
  { t: 51.0, pos: [224, 68, 790],   target: [92, 12, 1055], fov: 48, roll:  0.02 }, // Tracks beam into cleaving Alpha + Pulse bolts!
  { t: 54.5, pos: [338, 28, 665],   target: [248, -18, 910],fov: 48, roll:  0.03 }, // Pulse barrage hammering Beta!
];

// Shot 8: Escort CIWS Rapid-Fire + Vanguard Missile Salvo & Delayed Cleavage (54.5 .. 65.0s)
const CAM_SHOT8 = [
  { t: 54.5, pos: [396, 56, 360],   target: [275, -14, 845],fov: 48, roll: -0.03 }, // Close Port Escort CIWS staccato fire!
  { t: 56.9, pos: [528, 92, 535],   target: [380, 48, 860], fov: 48, roll: -0.02 }, // Hero Vanguards launching 18 voxel missiles!
  { t: 59.4, pos: [478, 120, 835],  target: [322, 58, 1145],fov: 50, roll:  0.02 }, // Riding curved missile trails into Gamma!
  { t: 62.2, pos: [446, 76, 905],   target: [298, 44, 1110],fov: 50, roll:  0.01 }, // Gamma delayed cleavage & voxel shards!
  { t: 65.0, pos: [590, 96, 510],   target: [40, 12, 160],  fov: 50, roll:  0.00 }, // Crosses Run 3->4 seamlessly!
];

// Shot 9: Cascading Fleet Shields, Thruster Surge & C1 Seamless Loop Return (65.0 .. 78.0s)
const CAM_SHOT9 = [
  { t: 65.0, pos: [590, 96, 510],   target: [40, 12, 160],  fov: 50, roll:  0.00 }, // Seamless from Shot 8!
  { t: 68.5, pos: [705, 138, 155],  target: [10, 8, -45],   fov: 52, roll:  0.02 }, // Full-armada cascading shields vista!
  { t: 72.2, pos: [565, 108, -235], target: [20, 8, 55],    fov: 52, roll:  0.01 }, // Unobstructed panoramic engine surge & shards sweeping past!
  { t: 75.2, pos: [525, 62, -370],  target: [30, 12, 95],   fov: 49, roll: -0.02 }, // Gliding smoothly into loop entry!
  { t: 78.0, pos: [472, 26, -345],  target: [35, 10, 115],  fov: 48, roll: -0.04 }, // EXACT match to t=0.0!
  { t: 81.2, pos: [338, -28, -90],  target: [12, 8, 210],   fov: 48, roll: -0.05 }, // Phantom from Shot 1 for exact C1 tangent!
];

export function getSceneAndCamera(t, flagshipPos) {
  let mode = 'exterior';
  let raw;

  if (t < 12.5) {
    mode = 'exterior';
    raw = sampleKeyframes(CAM_SHOT1, t);
  } else if (t < 26.5) {
    // Seamlessly switch to 'hangar' flag once inside/approaching mouth (exterior still visible out mouth!)
    mode = t < 15.2 ? 'exterior' : 'hangar';
    raw = sampleKeyframes(CAM_SHOT23, t);
    // Keep camera locked to flagship reference frame while inside hangar!
    raw.pos = v3Add(raw.pos, flagshipPos);
    raw.target = v3Add(raw.target, flagshipPos);
  } else if (t < 33.5) {
    mode = 'reactor';
    raw = sampleKeyframes(CAM_SHOT4, t);
  } else if (t < 39.5) {
    mode = 'corridor';
    raw = sampleKeyframes(CAM_SHOT5, t);
  } else if (t < 46.0) {
    mode = 'bridge';
    raw = sampleKeyframes(CAM_SHOT6_LOCAL, t);
    // Transform Bridge camera into live Flagship dorsal citadel world coordinates
    // so looking through the panoramic window shows the REAL exterior bow, Vanguards, and Asteroids!
    const off = v3Add(BRIDGE_WORLD_OFFSET, flagshipPos);
    raw.pos = v3Add(raw.pos, off);
    raw.target = v3Add(raw.target, off);
  } else if (t < 54.5) {
    mode = 'exterior';
    raw = sampleKeyframes(CAM_SHOT7, t);
  } else if (t < 65.0) {
    mode = 'exterior';
    raw = sampleKeyframes(CAM_SHOT8, t);
  } else {
    mode = 'exterior';
    raw = sampleKeyframes(CAM_SHOT9, t);
  }

  // Subtle weapon-impact camera tremor during spinal beam & missile climax (zero motion sickness)
  if (mode === 'exterior') {
    const beamShake = (t > 48.2 && t < 52.8) ? 0.55 : 0.0;
    const gammaShake = (t > 59.5 && t < 61.2) ? (1.0 - (t - 59.5) / 1.7) * 1.15 : 0.0;
    const amp = beamShake + gammaShake;
    if (amp > 0.01) {
      raw.pos[0] += Math.sin(t * 47.0) * amp;
      raw.pos[1] += Math.cos(t * 53.0) * amp * 0.8;
    }
  }

  return {
    mode,
    pos: raw.pos,
    target: raw.target,
    fovRad: raw.fov * DEG2RAD,
    roll: raw.roll || 0,
  };
}

// ============================================================================
// 7. HELPER TO COMPUTE PIECE KINEMATICS FOR FRACTURING HERO ASTEROIDS
// ============================================================================
export function evaluateHeroAsteroidPieces(asteroidModel, cfg, centerPos, t, isClusterB = false) {
  const results = [];
  const tSince = isClusterB ? -1 : (t - cfg.hitTime);

  // Pre-impact gentle rock tumble
  const baseSpin = t * 0.045;
  const baseAxis = v3Norm(cfg.rotSeed);

  for (let i = 0; i < asteroidModel.pieces.length; i++) {
    const pc = asteroidModel.pieces[i];
    const dt = tSince - pc.delay;

    if (dt <= 0) {
      // Unbroken: interlocks seamlessly at exact original centroid offset!
      const rotM = mat4FromAxisAngle([0, 0, 0], baseAxis, baseSpin);
      const rc = mat4TransformPoint(rotM, pc.localCentroid);
      const wp = v3Add(centerPos, rc);
      const mat = mat4FromAxisAngle(wp, baseAxis, baseSpin);
      // Slight pre-cleavage seam glow right as beam / missiles strike!
      const preGlow = (!isClusterB && tSince > -0.75 && tSince <= pc.delay)
        ? smoothstep(-0.75, pc.delay, tSince) * 0.72
        : 0.0;
      results.push({ mesh: pc.mesh, matrix: mat, heat: preGlow });
    } else {
      // Fractured: genuine stepped voxel cleavage separation + multi-axis tumbling + cooling molten rock!
      // Slight deceleration eases the initial explosive burst into majestic space drift
      const driftDist = dt * 0.82 + Math.min(dt, 2.2) * 0.25;
      const rotM0 = mat4FromAxisAngle([0, 0, 0], baseAxis, baseSpin);
      const rc = mat4TransformPoint(rotM0, pc.localCentroid);
      const wp = [
        centerPos[0] + rc[0] + pc.vel[0] * driftDist,
        centerPos[1] + rc[1] + pc.vel[1] * driftDist,
        centerPos[2] + rc[2] + pc.vel[2] * driftDist,
      ];
      const ang = baseSpin + dt * pc.spinSpeed;
      const mat = mat4FromAxisAngle(wp, pc.spinAxis, ang);
      // Molten fracture faces blaze orange-white right after cleavage, cooling over ~6.5 seconds!
      const heat = Math.exp(-dt * 0.34);
      results.push({ mesh: pc.mesh, matrix: mat, heat });
    }
  }
  return results;
}
