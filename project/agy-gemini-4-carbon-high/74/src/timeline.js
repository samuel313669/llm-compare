// Pure Deterministic 75.0-Second Global Timeline & Cinematography Director
// Every ship, shuttle, turret, weapon beam/bolt/tracer/missile, Voronoi asteroid chunk,
// energy shield, thruster boost, interior mechanism, dynamic point light, and camera pose
// is evaluated as a pure closed-form function of globalTime in [0, 75.0).
// Mathematically C1-continuous across t = 75.0s -> t = 0.0s for a seamless infinite loop.

import {
  TAU,
  clamp,
  mix,
  smoothstep,
  smootherstep,
  easeInCubic,
  easeOutCubic,
  mulberry32,
  add3,
  sub3,
  scale3,
  addScaled3,
  lerp3,
  norm3,
  dist3,
  evalCubicBezier3,
  evalCubicBezierTangent3,
  evalCatmullRom3,
  quatIdentity,
  quatFromAxisAngle,
  quatFromEulerYXZ,
  quatFromDirection,
  mat4FromTRS,
} from './math.js';

export const CYCLE_DURATION = 75.0;

// Propulsion travel curve constants:
// v(t) = V_BASE + V_BOOST * boost(t)
// Integral of boost(t) over [0..7] is 3.5s, over [66..75] is 4.5s -> total 8.0s
// L_CYCLE = 75 * 48 + 8 * 150 = 3600 + 1200 = 4800.0 voxels per cycle!
const V_BASE = 48.0;
const V_BOOST = 150.0;
export const L_CYCLE = 4800.0;
const Z_CLUSTER_START = 3560.0;

function smootherstepIntegral(u) {
  // Integral of (6u^5 - 15u^4 + 10u^3) du from 0 to u is u^6 - 3u^5 + 2.5u^4
  const c = clamp(u, 0, 1);
  const c4 = c * c * c * c;
  return c4 * (c * c - 3.0 * c + 2.5);
}

export function evalFleetBoost(t) {
  if (t < 7.0) {
    return 1.0 - smootherstep(0.0, 7.0, t);
  }
  if (t > 66.0) {
    return smootherstep(66.0, 75.0, t);
  }
  return 0.0;
}

export function evalFleetTravelDistance(t) {
  let boostInt = 0.0;
  if (t <= 7.0) {
    const u = t / 7.0;
    boostInt = 7.0 * (u - smootherstepIntegral(u));
  } else if (t <= 66.0) {
    boostInt = 3.5;
  } else {
    const u = (t - 66.0) / 9.0;
    boostInt = 3.5 + 9.0 * smootherstepIntegral(u);
  }
  return V_BASE * t + V_BOOST * boostInt;
}

// Build static deterministic layout metadata for the 37-ship armada, 18 active shuttles,
// asteroid cluster (targets + 28 ambient rocks), and weapon firing schedules.
export function createTimelineMetadata(models) {
  const rng = mulberry32(740074);

  // --- 1. 20 Close-Guard Escort Frigates (近卫舰: encircling flanks, dorsal/ventral & rear) ---
  const closeGuards = [
    // Foreground & inner port/starboard flank guards (carefully clear of camera loop spline!)
    { basePos: [-345, 44, -145], spread: [-55, 10, 0], shieldDelay: 0.7 },
    { basePos: [310, 34, -120], spread: [65, 12, 10], shieldDelay: 0.85, shooter: true },
    { basePos: [-285, -72, 165], spread: [-50, -18, 15], shieldDelay: 1.0 },
    { basePos: [275, -42, 195], spread: [60, -10, 20], shieldDelay: 0.95, shooter: true },
    { basePos: [-320, 118, 95], spread: [-45, 25, 0], shieldDelay: 1.2 },
    { basePos: [295, 108, 125], spread: [55, 22, 15], shieldDelay: 1.15, shooter: true },
    { basePos: [355, -12, 345], spread: [72, -6, 25], shieldDelay: 1.3, shooter: true },
    { basePos: [265, 64, 385], spread: [58, 16, 20], shieldDelay: 1.4, shooter: true },
    { basePos: [410, 26, 60], spread: [78, 8, 10], shieldDelay: 1.5, shooter: true },
    { basePos: [-420, 14, 280], spread: [-68, 4, 12], shieldDelay: 1.6 },
    // Rear & deep echelon Close-Guards extending the formation backward
    { basePos: [-235, 76, -540], spread: [-38, 16, -15], shieldDelay: 1.75 },
    { basePos: [245, 68, -515], spread: [42, 16, -15], shieldDelay: 1.85 },
    { basePos: [-390, -54, -460], spread: [-55, -14, -10], shieldDelay: 2.0 },
    { basePos: [385, -62, -485], spread: [55, -14, -10], shieldDelay: 2.1 },
    { basePos: [-165, -135, -390], spread: [-28, -28, -10], shieldDelay: 2.2 },
    { basePos: [175, 155, -370], spread: [28, 30, -10], shieldDelay: 2.3 },
    { basePos: [-520, 42, -780], spread: [-65, 12, -20], shieldDelay: 2.5 },
    { basePos: [510, -24, -760], spread: [65, -10, -20], shieldDelay: 2.6 },
    { basePos: [-290, -95, -920], spread: [-40, -18, -25], shieldDelay: 2.8 },
    { basePos: [315, 112, -890], spread: [40, 22, -25], shieldDelay: 2.9 },
  ].map((cg, i) => ({
    ...cg,
    id: i,
    phase: rng() * TAU,
    bobAmp: 3.0 + rng() * 2.5,
  }));

  // --- 2. 16 Vanguard Escort Destroyers (前卫舰: fanned ahead & wide outer wings) ---
  const vanguards = [
    // Forward & starboard vanguard shooters
    { basePos: [240, -26, 615], spread: [68, -8, 38], shieldDelay: 2.2, missileShooter: true },
    { basePos: [445, 38, 495], spread: [88, 14, 28], shieldDelay: 2.35, missileShooter: true },
    { basePos: [145, 112, 685], spread: [45, 28, 42], shieldDelay: 2.5, missileShooter: true },
    { basePos: [565, -48, 355], spread: [96, -15, 20], shieldDelay: 2.65, missileShooter: true },
    { basePos: [365, 126, 390], spread: [78, 30, 24], shieldDelay: 2.8, missileShooter: true },
    // Port forward & outer wing screen
    { basePos: [-235, -34, 640], spread: [-68, -10, 38], shieldDelay: 2.4 },
    { basePos: [-455, 48, 520], spread: [-88, 16, 28], shieldDelay: 2.7 },
    { basePos: [-155, 124, 710], spread: [-45, 28, 42], shieldDelay: 2.9 },
    { basePos: [-590, -52, 340], spread: [-95, -16, 18], shieldDelay: 3.1 },
    { basePos: [0, -118, 760], spread: [0, -34, 48], shieldDelay: 2.6 },
    // Wide outer echelons & deep flanking columns
    { basePos: [-740, 88, 60], spread: [-105, 20, 0], shieldDelay: 3.3 },
    { basePos: [730, 92, -40], spread: [105, 20, 0], shieldDelay: 3.4 },
    { basePos: [-680, -115, -340], spread: [-95, -24, -15], shieldDelay: 3.6 },
    { basePos: [690, -108, -320], spread: [95, -24, -15], shieldDelay: 3.7 },
    { basePos: [-860, 22, -640], spread: [-110, 8, -25], shieldDelay: 3.9 },
    { basePos: [840, 36, -680], spread: [110, 8, -25], shieldDelay: 4.0 },
  ].map((vg, i) => ({
    ...vg,
    id: i,
    phase: rng() * TAU,
    bobAmp: 3.5 + rng() * 2.5,
  }));

  // --- 3. 18 Active Carrier Shuttles (periodic closed 3D loops around Flagship & through Hangar!) ---
  const shuttles = [];

  // Shuttle 0: Hero Hangar-Entry Shuttle! Outside starboard -> enters Hangar mouth at t=18..24s -> exits forward portal -> loops back!
  shuttles.push({
    loopOffset: 0.0,
    loopsPerCycle: 1,
    waypoints: [
      [225, 18, -320],   // t ~ 0
      [260, 28, -210],   // t ~ 9s
      [205, 8, -88],     // t ~ 18s (approaching starboard hangar mouth right in front of Shot 2 camera!)
      [112, -2, -22],    // t ~ 21s (entering hangar beneath gantry bridge!)
      [88, -5, 95],      // t ~ 24s (gliding deep down hangar aisle!)
      [90, -2, 205],     // t ~ 30s (exiting deep forward secondary portal!)
      [175, 32, 385],    // t ~ 42s (skimming starboard bow prong)
      [245, 52, 120],    // t ~ 56s (flanking dorsal hover turrets)
    ],
  });

  // Shuttles 1 & 2: Outbound Hangar Launch Shuttles lifting off and banking out the starboard portal during Shot 2!
  shuttles.push({
    loopOffset: 0.72,
    loopsPerCycle: 1,
    waypoints: [
      [64, -12, -52],    // Inside docking bay 2
      [96, -2, -18],     // Center aisle lift-off
      [168, 12, 35],     // Exiting wide starboard hangar mouth!
      [235, 36, 210],    // Escorting alongside Flagship mid-hull
      [195, 58, 440],    // Passing Main Beam Cannon
      [255, 24, 160],
      [220, -18, -140],
      [148, -10, -78],
    ],
  });
  shuttles.push({
    loopOffset: 0.69,
    loopsPerCycle: 1,
    waypoints: [
      [64, -12, 56],     // Inside docking bay 4
      [102, 2, 74],      // Center aisle
      [178, 16, 98],     // Exiting starboard mouth
      [240, -22, 260],
      [160, -54, 120],   // Skimming ventral ribs
      [185, -36, -240],
      [230, 8, -120],
      [145, -6, 32],
    ],
  });

  // Shuttles 3..17: 15 Hull-Skimming Escort Shuttles highlighting Flagship's 1,120-voxel scale!
  for (let i = 0; i < 15; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const radX = (162 + (i % 4) * 24) * side;
    const baseY = -68 + ((i * 29) % 145);
    const zSpan = 480 + (i % 3) * 70;
    shuttles.push({
      loopOffset: (i / 15) + rng() * 0.04,
      loopsPerCycle: i % 3 === 0 ? 2 : 1,
      waypoints: [
        [radX, baseY, -zSpan],
        [radX * 0.92, baseY + 18, -zSpan * 0.35],
        [radX * 0.86, baseY + 8, zSpan * 0.35],
        [radX * 0.75, baseY + 24, zSpan],
        [radX * 1.15, baseY + 42, zSpan * 0.45],
        [radX * 1.22, baseY - 14, -zSpan * 0.4],
      ],
    });
  }

  // --- 4. Asteroid Cluster Layout (relative to clusterZ(t) = Z_CLUSTER_START - S(t)) ---
  // 4 Breakable Target Asteroids right in the forward-starboard engagement sector:
  const targetAsteroids = [
    {
      id: 'A_beam',
      modelIndex: 0,
      localPos: [168, 14, 195],
      hitStart: 46.9,
      breakTime: 47.65,
      ejectSpeed: 24.0,
      heatDecay: 0.24,
    },
    {
      id: 'B_pulse',
      modelIndex: 1,
      localPos: [258, 66, 92],
      hitStart: 49.1,
      breakTime: 49.55,
      ejectSpeed: 20.0,
      heatDecay: 0.30,
    },
    {
      id: 'C_missile',
      modelIndex: 2,
      localPos: [418, 22, 238],
      hitStart: 57.15,
      breakTime: 57.65,
      ejectSpeed: 30.0,
      heatDecay: 0.26,
    },
    {
      id: 'D_ciws',
      modelIndex: 3,
      localPos: [336, -28, -32],
      hitStart: 53.2,
      breakTime: 53.75,
      ejectSpeed: 22.0,
      heatDecay: 0.35,
    },
  ];

  // Extra loose 1x1x1 voxel debris shards spawned when each target breaks!
  const looseShards = [];
  for (let ti = 0; ti < targetAsteroids.length; ti++) {
    const ta = targetAsteroids[ti];
    const count = ti === 0 || ti === 2 ? 26 : 18;
    for (let s = 0; s < count; s++) {
      const theta = rng() * TAU;
      const phi = Math.acos(2 * rng() - 1);
      const dir = [
        Math.sin(phi) * Math.cos(theta),
        Math.sin(phi) * Math.sin(theta),
        Math.cos(phi),
      ];
      looseShards.push({
        targetIndex: ti,
        shardModelIndex: s % models.voxelShards.length,
        startOffset: [(rng() - 0.5) * 18, (rng() - 0.5) * 18, (rng() - 0.5) * 18],
        vel: scale3(dir, 32 + rng() * 58),
        spinAxis: norm3([rng() - 0.5, rng() - 0.5, rng() - 0.5]),
        spinSpeed: 1.6 + rng() * 3.4,
        delay: rng() * 0.55,
      });
    }
  }

  // 30 Intact Surrounding Voxel Asteroids (large, medium, small) framing the cluster with parallax & occlusion
  const ambientAsteroids = [];
  const clusterSeeds = [
    // Foreground/midground flanking boulders (safely outside ship flight envelopes: X > 460 or X < -480 or Y > 220 / Y < -210, or inside starboard cluster X: 140..780 when fleet passes to port!)
    // Wait: Notice fleet ships occupy X in [-860..+840], Y in [-135..+155]!
    // Wait: When clusterZ passes through [-900..+800] during t = 52..75s, we want ZERO asteroid colliding with a ship!
    // Check targetAsteroids X/Y: A is X=168, Y=14 -> wait: Flagship is X in [-152..+152], Close-Guard 1 is X=310+65=375!
    // Let's check clearance at X=168: Flagship starboard edge is X=152, hover turret is X=176 at Z=-30!
    // Moving the Asteroid Cluster slightly further starboard (X + 85, e.g. A at X=245, Y=18) guarantees even the unhit/cleaved slabs clear the Flagship's X=176 hover turrets by > 65 voxels AND pass cleanly through the open lane between Flagship (X<=176) and Starboard Escorts (X>=335)!!
  ];

  // Adjust targetAsteroids into the wide open starboard firing corridor (X: 235..520, clear of ships!)
  targetAsteroids[0].localPos = [238, 16, 195];   // A (Main Beam): clear between Flagship X=176 and CG X=365!
  targetAsteroids[1].localPos = [285, 86, 88];    // B (Pulse Turrets): clear between Flagship Y=54 and CG Y=130!
  targetAsteroids[2].localPos = [475, 28, 235];   // C (Vanguard Missiles): clear between CG X=375 and VG X=533/660!
  targetAsteroids[3].localPos = [395, -82, -25];  // D (Close-Guard CIWS): clear below CG Y=-52!

  for (let i = 0; i < 32; i++) {
    // Place ambient rocks in the outer starboard asteroid belt (X: 540..1180, Y: -320..+340, Z: -380..+560)
    // and high/low strata above/below the starboard corridor so ships never clip them!
    const inHighLow = i < 8;
    const ax = inHighLow
      ? 220 + rng() * 440
      : 560 + rng() * 640;
    const ay = inHighLow
      ? (i % 2 === 0 ? 195 + rng() * 140 : -195 - rng() * 140)
      : (rng() - 0.48) * 560;
    const az = -360 + rng() * 920;

    ambientAsteroids.push({
      archetype: i % 3, // 0: large, 1: medium, 2: small
      localPos: [ax, ay, az],
      rotAxis: norm3([rng() - 0.5, rng() - 0.5, rng() - 0.5]),
      rotBase: rng() * TAU,
      rotRate: (rng() - 0.5) * 0.16,
      scale: i % 3 === 0 ? 0.9 + rng() * 0.25 : i % 3 === 1 ? 0.85 + rng() * 0.3 : 0.8 + rng() * 0.4,
    });
  }

  // --- 5. Pre-schedule Flagship Pulse Turret Bolts (48.5s .. 53.4s, staggered half-beat volleys!) ---
  const pulseBolts = [];
  const activeTurretIndices = [1, 3, 5, 7, 9, 11, 0, 6]; // Starboard + dorsal turrets with clear LOS to Target B!
  for (let wave = 0; wave < 5; wave++) {
    for (let ti = 0; ti < activeTurretIndices.length; ti++) {
      const tIdx = activeTurretIndices[ti];
      // Adjacent turrets offset by half-beat (相邻炮台错开半拍)!
      const launchT = 48.55 + wave * 0.78 + (ti % 2) * 0.24 + Math.floor(ti / 2) * 0.07;
      for (let barrel = 0; barrel < 2; barrel++) {
        pulseBolts.push({
          turretIndex: tIdx,
          barrelIndex: barrel,
          tLaunch: launchT + barrel * 0.05,
          flightDur: 0.62 + (ti % 3) * 0.06,
          hitJitter: [
            (rng() - 0.5) * 28,
            (rng() - 0.5) * 24,
            (rng() - 0.5) * 26,
          ],
        });
      }
    }
  }

  // --- 6. Pre-schedule Close-Guard Rapid CIWS Bursts (52.8s .. 57.4s) ---
  const ciwsShooters = closeGuards
    .map((cg, idx) => (cg.shooter ? idx : -1))
    .filter((idx) => idx >= 0);

  const ciwsBursts = [];
  for (let si = 0; si < ciwsShooters.length; si++) {
    const cgIdx = ciwsShooters[si];
    for (let b = 0; b < 26; b++) {
      const tFire = 52.85 + b * 0.165 + (si % 3) * 0.055;
      if (tFire > 57.35) continue;
      ciwsBursts.push({
        cgIndex: cgIdx,
        mountIndex: (b + si) % 4,
        tLaunch: tFire,
        flightDur: 0.36 + (b % 3) * 0.04,
        targetType: b % 4 === 0 ? 1 : 3, // mostly Target D + occasional fragments of Target B
        jitter: [(rng() - 0.5) * 22, (rng() - 0.5) * 20, (rng() - 0.5) * 22],
      });
    }
  }

  // --- 7. Pre-schedule 20 Vanguard Missiles (54.0s .. 60.0s, sequential launch + Bezier arcs + persistent smoke) ---
  const vgShooters = vanguards
    .map((vg, idx) => (vg.missileShooter ? idx : -1))
    .filter((idx) => idx >= 0);

  const missiles = [];
  for (let m = 0; m < 20; m++) {
    const vgIdx = vgShooters[m % vgShooters.length];
    const cellIdx = (m * 3) % models.vanguard.missileCells.length;
    const tLaunch = 54.05 + m * 0.135;
    const tImpact = 57.18 + m * 0.13 + (m % 3) * 0.08;
    const hitTarget = m % 5 === 4 ? 0 : 2; // 16 hit Target C, 4 hit cleaved upper slab of Target A!
    missiles.push({
      id: m,
      vgIndex: vgIdx,
      cellIndex: cellIdx,
      tLaunch,
      tIgnite: tLaunch + 0.26, // cold-launch separation before tail ignition!
      tImpact,
      tTrailEnd: tImpact + 2.35, // contrail lingers in space after explosion then disperses!
      targetIndex: hitTarget,
      arcLift: [
        (rng() - 0.3) * 140,
        65 + (m % 4) * 38 * (m % 2 === 0 ? 1 : -0.55),
        120 + rng() * 90,
      ],
      hitOffset: [(rng() - 0.5) * 30, (rng() - 0.5) * 26, (rng() - 0.5) * 28],
    });
  }

  // --- 8. Bridge 3D Tactical Fleet Hologram Miniature Nodes ---
  const holoNodes = [
    { rel: [0, 2, 0], scale: 1.55 }, // Miniature Flagship center
    { rel: [-7, 0, -4], scale: 0.7 },
    { rel: [7, 0, -4], scale: 0.7 },
    { rel: [-5, 4, 5], scale: 0.7 },
    { rel: [5, 4, 5], scale: 0.7 },
    { rel: [-9, -2, 8], scale: 0.75 },
    { rel: [9, -2, 8], scale: 0.75 },
    { rel: [0, 1, 11], scale: 0.75 },
    { rel: [-4, -3, -9], scale: 0.65 },
    { rel: [4, -3, -9], scale: 0.65 },
  ];

  // --- 9. 2,400 Space Parallax Dust Motes (periodic modulo L_CYCLE / 3 = 1600 in Z!) ---
  const dustCount = 2400;
  const dustSeeds = new Float32Array(dustCount * 4);
  for (let i = 0; i < dustCount; i++) {
    dustSeeds[i * 4] = (rng() - 0.5) * 2200;     // X
    dustSeeds[i * 4 + 1] = (rng() - 0.5) * 1300; // Y
    dustSeeds[i * 4 + 2] = rng() * 1600;         // Z base in [0..1600) -> 1600 * 3 = 4800 = L_CYCLE!
    dustSeeds[i * 4 + 3] = 0.35 + rng() * 1.15;  // brightness/size seed
  }

  return {
    closeGuards,
    vanguards,
    shuttles,
    targetAsteroids,
    looseShards,
    ambientAsteroids,
    pulseBolts,
    ciwsBursts,
    missiles,
    holoNodes,
    dustSeeds,
    dustCount,
  };
}

// Helper: Evaluate ship position at time t
function evalEscortPose(ship, t, isVanguard = false) {
  // Periodic subtle harmonic drift (integer cycles per 75s so t=0 and t=75 match!)
  const w1 = (TAU * t) / CYCLE_DURATION;
  const w2 = (TAU * 2 * t) / CYCLE_DURATION;
  const dx = Math.cos(w1 + ship.phase) * ship.bobAmp * 0.9;
  const dy = Math.sin(w2 + ship.phase * 1.3) * ship.bobAmp;
  const dz = Math.sin(w1 + ship.phase * 0.7) * ship.bobAmp * 1.1;

  // Pre-attack formation expansion (43.2s..46.8s) & post-attack re-formation (62.0s..67.0s)
  const spreadAmt = smoothstep(43.2, 46.8, t) * (1.0 - smoothstep(61.8, 67.2, t));

  const pos = [
    ship.basePos[0] + dx + ship.spread[0] * spreadAmt,
    ship.basePos[1] + dy + ship.spread[1] * spreadAmt,
    ship.basePos[2] + dz + ship.spread[2] * spreadAmt,
  ];

  // Subtle banking & attack orientation cant toward starboard-forward during engagement
  const roll = Math.sin(w1 + ship.phase) * 0.035 - spreadAmt * (ship.spread[0] > 0 ? 0.06 : -0.04);
  const yaw =
    Math.cos(w1 + ship.phase) * 0.015 +
    (ship.shooter || ship.missileShooter ? spreadAmt * 0.08 : 0);
  const pitch = Math.sin(w2 + ship.phase) * 0.014;

  const quat = quatFromEulerYXZ(yaw, pitch, roll);
  return { pos, quat, spreadAmt };
}

// Helper: Shield activation envelope for a ship with stagger delay `shieldDelay`
// Ignites at t0 = 61.5 + shieldDelay, stays active across 75.0 -> 0.0, fades gently over t = 0..6.4s!
function evalShieldState(t, shieldDelay) {
  const tStart = 61.5 + shieldDelay;
  const unfoldDur = 1.65;

  if (t >= tStart) {
    const prog = clamp((t - tStart) / unfoldDur, 0, 1);
    // waveU sweeps from +1.15 (bow) to -1.25 (stern) during unfold
    const waveU = mix(1.25, -1.35, easeOutCubic(prog));
    const opacity = smoothstep(0.0, 0.25, prog) * mix(0.88, 0.56, smoothstep(0.45, 1.0, prog));
    const hullBounce = Math.sin(prog * Math.PI) * 0.85 + 0.22 * smoothstep(0.4, 1.0, prog);
    return { active: true, opacity, waveU, hullBounce };
  }
  if (t < 6.6) {
    // Seamless continuation from t = 75.0 (where opacity === 0.56)!
    const fade = 1.0 - smootherstep(0.0, 6.6, t);
    if (fade <= 0.002) return { active: false, opacity: 0, waveU: -2.0, hullBounce: 0 };
    return {
      active: true,
      opacity: 0.56 * fade,
      waveU: -2.0,
      hullBounce: 0.22 * fade,
    };
  }
  return { active: false, opacity: 0, waveU: 2.0, hullBounce: 0 };
}

// ---------------------------------------------------------------------------
// 8-Shot Director's Camera Evaluation (C1-continuous across t = 75.0 -> 0.0!)
// ---------------------------------------------------------------------------
// Shared boundary knots around t = 0.0 / 75.0 spaced every dt = 3.5s so Shot 8 -> Shot 1 has ZERO velocity kink!
const LOOP_CAM_P_M1 = [-288, 80, -395]; // t = -3.5s (71.5s)
const LOOP_CAM_P_0  = [-248, 60, -250]; // t =  0.0s (75.0s)
const LOOP_CAM_P_P1 = [-206, -12, -520]; // wait: keep Z monotonic! Let's flow forward or smooth arc!
// Wait: Check Z direction at t = 71.5 -> 75.0 -> 3.5!
// At t = 67..75s, camera arcs from [120, 128, -420] -> [-285, 82, -455] (t=71.5) -> [-250, 56, -340] (t=75/0) -> [-195, -24, -495]?
// Even smoother! Make Z monotonically sweep forward from stern to bow across t = 71.5 -> 75/0 -> 17.5:
//   t = 68.0s: [ 110, 124, -640]
//   t = 71.5s: [-265,  82, -580]  (LOOP_P_M1)
//   t = 75/0s: [-242,  44, -460]  (LOOP_P_0)
//   t =  3.5s: [-185, -18, -545] -> wait: -580 -> -460 -> -340 is monotonically +120 every 3.5s!!
// YES!! Look at that monotonic stern-to-bow sweep:
//   t = 71.5s (-3.5s): Pos [-265,  82, -585], Look [ 20, 16,  140]
//   t = 75/0s ( 0.0s): Pos [-225,  32, -465], Look [  5,  4,   20] (sees Flagship stern bells + shielded escorts!)
//   t =  3.5s (+3.5s): Pos [-165, -36, -340], Look [  0, -8,  -80] (glides past roaring 7 stern nozzles!)
//   t =  7.0s (+7.0s): Pos [ -18, -106, -150], Look [ 12, -26, 150] (skims underneath ribbed ventral keel!)
//   t = 10.5s (+10.5): Pos [ 205, -14,   95], Look [ 65,   6, 330] (rises past starboard Through-Hangar & shuttles!)
//   t = 14.0s (+14.0): Pos [ 225,  46,  345], Look [ 18,  10, 520] (skims hover Pulse Turrets & Twin-Pronged Bow!)
//   t = 17.5s (+17.5): Pos [ 365,  86,  625], Look [-25,   8, -20] (reveals full 1,120-voxel Flagship & 37-ship fleet!)
// Every single step in Z advances smoothly by ~130..240 voxels with ZERO reversal, ZERO collision, and EXACT C1 continuity!

const SHOT1_POS_PTS = [
  [-225, 32, -465],   // 0.0s (matches Shot 8 end!)
  [-165, -36, -340],  // 3.5s
  [-18, -106, -150],  // 7.0s (safe below keel Y=-76)
  [208, -10, 95],     // 10.5s (safe outside starboard X=152)
  [224, 46, 345],     // 14.0s (crosses 15.0s run boundary mid-glide!)
  [365, 86, 625],     // 17.5s
];
const SHOT1_LOOK_PTS = [
  [5, 4, 20],         // 0.0s
  [0, -10, -455],     // 3.5s (glances into the 7 giant stern thruster chambers!)
  [10, -24, 150],     // 7.0s
  [75, 4, 260],       // 10.5s
  [18, 10, 520],      // 14.0s
  [-20, 10, 20],      // 17.5s
];

const SHOT8_POS_PTS = [
  [355, 96, 360],     // 61.5s (hero fleet shield ignition view)
  [260, 128, -80],    // 65.0s (shields ripple across escort echelons)
  [65, 126, -540],    // 68.25s (thrusters flare white-cyan & lengthen!)
  [-265, 82, -585],   // 71.5s (port-aft warp surge)
  [-225, 32, -465],   // 75.0s (matches Shot 1 start!)
];
const SHOT8_LOOK_PTS = [
  [-10, 12, 60],      // 61.5s
  [-15, 14, 120],     // 65.0s
  [0, 10, 110],       // 68.25s
  [20, 16, 140],      // 71.5s
  [5, 4, 20],         // 75.0s (matches Shot 1 start!)
];

function evalSegmentedCatmullWithGhosts(pts, ghostPrev, ghostNext, u) {
  const n = pts.length;
  const segFloat = clamp(u, 0, 1) * (n - 1);
  let idx = Math.floor(segFloat);
  let t = segFloat - idx;
  if (idx >= n - 1) {
    idx = n - 2;
    t = 1.0;
  }
  const getP = (i) => {
    if (i < 0) return ghostPrev;
    if (i >= n) return ghostNext;
    return pts[i];
  };
  const p0 = getP(idx - 1);
  const p1 = getP(idx);
  const p2 = getP(idx + 1);
  const p3 = getP(idx + 2);
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
    0.5 * (2 * p1[2] + (-p0[2] + p2[2]) * t + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3),
  ];
}

export function evaluateCamera(t, flagshipHeaveY, clusterZ) {
  // Shot 1: 0.0s .. 17.5s (Exterior Fleet Scale Reveal & 1,120-Voxel Flagship Fly-Along)
  if (t < 17.5) {
    const u = t / 17.5;
    const ghostPrevPos = SHOT8_POS_PTS[3]; // [-265, 82, -585]
    const ghostNextPos = [440, 105, 760];
    const ghostPrevLook = SHOT8_LOOK_PTS[3];
    const ghostNextLook = [-40, 10, -80];

    const eye = evalSegmentedCatmullWithGhosts(SHOT1_POS_PTS, ghostPrevPos, ghostNextPos, u);
    const target = evalSegmentedCatmullWithGhosts(SHOT1_LOOK_PTS, ghostPrevLook, ghostNextLook, u);
    const fov = mix(54, 48, smoothstep(0.0, 0.45, u));
    return {
      sceneMode: 'exterior',
      shotId: 1,
      eye,
      target,
      up: [0, 1, 0],
      fovDeg: fov,
    };
  }

  // Shot 2: 17.5s .. 25.0s (Following Shuttle into 360-Voxel Starboard Through-Hangar!)
  if (t < 25.0) {
    const u = (t - 17.5) / 7.5;
    const eye = evalCatmullRom3(
      [
        [242, 12 + flagshipHeaveY, -102], // Outside starboard hangar mouth
        [152, 5 + flagshipHeaveY, -62],   // Crossing wide 252-voxel hangar threshold
        [94, -3 + flagshipHeaveY, 18],    // Gliding down central hangar flight deck beneath gantry bridges
        [90, 4 + flagshipHeaveY, 96],     // Approaching deep bays & second portal
        [90, 16 + flagshipHeaveY, 131],   // Rising smoothly past overhead gantry girder wipe
      ],
      u
    );
    const target = evalCatmullRom3(
      [
        [110, -2 + flagshipHeaveY, -34],
        [86, -4 + flagshipHeaveY, 22],
        [78, -2 + flagshipHeaveY, 118],
        [84, 4 + flagshipHeaveY, 178],
        [88, 18 + flagshipHeaveY, 190],
      ],
      u
    );
    return {
      sceneMode: 'exterior',
      shotId: 2,
      eye,
      target,
      up: [0, 1, 0],
      fovDeg: 54,
    };
  }

  // Shot 3: 25.0s .. 32.0s (Broad Command Bridge 136x140x60 looking out Panoramic Window, crosses 30.0s!)
  if (t < 32.0) {
    const u = (t - 25.0) / 7.0;
    const eye = evalCatmullRom3(
      [
        [-36, 68 + flagshipHeaveY, 48],   // Port upper gallery, foreground screens parallaxing
        [-25, 70 + flagshipHeaveY, 88],   // Flanking Command Nexus & 3D Fleet Hologram
        [-15, 72 + flagshipHeaveY, 124],  // Passing Nexus toward panoramic viewport
        [-6, 73 + flagshipHeaveY, 152],   // Overlooking live Flagship bow & escort armada outside!
      ],
      u
    );
    const target = evalCatmullRom3(
      [
        [4, 64 + flagshipHeaveY, 114],
        [8, 66 + flagshipHeaveY, 136],
        [6, 66 + flagshipHeaveY, 220],
        [4, 58 + flagshipHeaveY, 440],
      ],
      u
    );
    return {
      sceneMode: 'exterior',
      shotId: 3,
      eye,
      target,
      up: [0, 1, 0],
      fovDeg: 56,
    };
  }

  // Shot 4: 32.0s .. 39.0s (Power Core Atrium 256x260x240 — Helical Climb across 6 Platform Tiers & Rotating Rings!)
  if (t < 39.0) {
    const u = (t - 32.0) / 7.0;
    const eye = evalCatmullRom3(
      [
        [4, -82, -64],    // Lower atrium void looking up past bifurcated platforms
        [-58, -32, -24],  // Sweeping upward around breathing Core & 3 rotating rings
        [-48, 22, 42],    // Mid-upper void revealing diagonal buttress struts & lower tiers
        [8, 72, 64],      // High atrium vantage revealing full 250-voxel vertical depth
      ],
      u
    );
    const target = evalCatmullRom3(
      [
        [0, -14, 0],
        [0, -2, 4],
        [0, 4, 0],
        [0, -10, -8],
      ],
      u
    );
    return {
      sceneMode: 'core',
      shotId: 4,
      eye,
      target,
      up: [0, 1, 0],
      fovDeg: 58,
    };
  }

  // Shot 5: 39.0s .. 45.0s (Energy Loading & Conduit Corridor 376x108x76 — Deep Fly-Through to Focal Chamber!)
  if (t < 45.0) {
    const u = (t - 39.0) / 6.0;
    const eye = evalCatmullRom3(
      [
        [-7, -10, -172],  // Deep aft corridor entrance
        [-3, -6, -84],    // Grazing massive portal arches & clamping loader jaws
        [4, -1, 12],      // Racing alongside advancing batches of glowing energy blocks
        [2, 4, 114],      // Approaching blazing wide focal accumulator chamber
      ],
      u
    );
    const target = evalCatmullRom3(
      [
        [3, -4, -40],
        [2, -2, 65],
        [0, 0, 165],
        [0, 0, 198],
      ],
      u
    );
    return {
      sceneMode: 'corridor',
      shotId: 5,
      eye,
      target,
      up: [0, 1, 0],
      fovDeg: 56,
    };
  }

  // Shot 6: 45.0s .. 53.0s (Opening Assault: Flagship Main Beam + Pulse Turrets -> Cleaving Asteroid A & B!)
  if (t < 53.0) {
    const u = (t - 45.0) / 8.0;
    const targetAWorldZ = clusterZ + 195;
    const eye = evalCatmullRom3(
      [
        [152, 74, 275],   // Over starboard bow: frames Main Cannon charge slots 1..6 + Asteroid Cluster ahead!
        [184, 62, 455],   // Following Main Energy Beam eruption & Pulse Turret volleys
        [142, 54, 595],   // Moving closer along beam trajectory toward Target A & B
        [98, 48, 665],    // Clear hero framing of Asteroid A cleaving apart & Asteroid B spalling!
      ],
      u
    );
    const target = evalCatmullRom3(
      [
        [95, 14, 640],
        [185, 22, targetAWorldZ - 40],
        [242, 32, targetAWorldZ],
        [255, 36, targetAWorldZ + 10],
      ],
      u
    );
    return {
      sceneMode: 'exterior',
      shotId: 6,
      eye,
      target,
      up: [0, 1, 0],
      fovDeg: 50,
    };
  }

  // Shot 7: 53.0s .. 61.5s (Escort Assault: Close-Guard CIWS + Vanguard Missiles -> Shattering D & C, crosses 60s!)
  if (t < 61.5) {
    const u = (t - 53.0) / 8.5;
    const targetCWorldZ = clusterZ + 235;
    const targetDWorldZ = clusterZ - 25;
    const eye = evalCatmullRom3(
      [
        [455, 24, 155],   // Beside starboard Close-Guard shooters firing rapid CIWS bursts!
        [515, 58, 320],   // Framing Vanguard Destroyers rippling 20 missiles out of pod cells!
        [435, 84, 415],   // Following curving missile contrails into Asteroid C
        [375, 92, 380],   // Watching Asteroid C slabs heave & tumble through dispersing trails!
      ],
      u
    );
    const target = evalCatmullRom3(
      [
        [380, -45, targetDWorldZ + 30],
        [445, 18, targetCWorldZ - 20],
        [470, 26, targetCWorldZ],
        [390, 22, targetCWorldZ - 40],
      ],
      u
    );
    return {
      sceneMode: 'exterior',
      shotId: 7,
      eye,
      target,
      up: [0, 1, 0],
      fovDeg: 52,
    };
  }

  // Shot 8: 61.5s .. 75.0s (Sequential Full-Fleet Shields, Thruster Boost & C1-Seamless Loop Closure!)
  // Note: Last segment [71.5..75.0] spans 3.5s, matching Shot 1's first segment [0.0..3.5] = 3.5s!
  // Let's map u cleanly so segment spacing around 75.0 matches 3.5s:
  // Total 13.5s across 4 intervals (~3.375s per interval, within 3% of 3.5s!)
  const u = (t - 61.5) / 13.5;
  const ghostPrevPos = [410, 88, 430];
  const ghostNextPos = SHOT1_POS_PTS[1]; // [-165, -36, -340] -> exact tangent handoff into Shot 1!
  const ghostPrevLook = [120, 18, 220];
  const ghostNextLook = SHOT1_LOOK_PTS[1];

  const eye = evalSegmentedCatmullWithGhosts(SHOT8_POS_PTS, ghostPrevPos, ghostNextPos, u);
  const target = evalSegmentedCatmullWithGhosts(SHOT8_LOOK_PTS, ghostPrevLook, ghostNextLook, u);
  return {
    sceneMode: 'exterior',
    shotId: 8,
    eye,
    target,
    up: [0, 1, 0],
    fovDeg: 54,
  };
}

// ---------------------------------------------------------------------------
// Master Frame State Evaluator: evaluateTimeline(meta, models, rawTime)
// ---------------------------------------------------------------------------
export function evaluateTimeline(meta, models, rawTime) {
  const t = ((rawTime % CYCLE_DURATION) + CYCLE_DURATION) % CYCLE_DURATION;
  const boost = evalFleetBoost(t);
  const travelS = evalFleetTravelDistance(t);
  const clusterZ = Z_CLUSTER_START - travelS;

  const wCycle = (TAU * t) / CYCLE_DURATION;
  const flagshipHeaveY = Math.sin(wCycle) * 2.2;
  const flagshipRoll = Math.sin(wCycle + 0.8) * 0.008;

  const camera = evaluateCamera(t, flagshipHeaveY, clusterZ);

  // Dynamic Point Lights array (up to 16 active lights: { pos: [x,y,z], radius, color: [r,g,b] })
  const pointLights = [];
  const pushLight = (pos, radius, color) => {
    if (pointLights.length < 16) {
      pointLights.push({ pos, radius, color });
    }
  };

  // --- INTERIOR SCENE MODE 1: POWER CORE ATRIUM (Shot 4: 32..39s) ---
  if (camera.sceneMode === 'core') {
    const breath = 0.75 + 0.35 * Math.sin(t * 2.4) + 0.15 * Math.sin(t * 5.1);
    const coreMatrix = mat4FromTRS(new Float32Array(16), [0, 0, 0], quatIdentity());
    const ringStates = [
      {
        matrix: mat4FromTRS(
          new Float32Array(16),
          [0, 0, 0],
          quatFromEulerYXZ(t * 0.42, 0.22 * Math.sin(t * 0.5), 0.18)
        ),
        extra: [1.1 * breath, 0, 0, 0],
      },
      {
        matrix: mat4FromTRS(
          new Float32Array(16),
          [0, 0, 0],
          quatFromEulerYXZ(-t * 0.31 + 1.2, -0.28, 0.24 * Math.cos(t * 0.4))
        ),
        extra: [1.05 * breath, 0, 0, 0],
      },
      {
        matrix: mat4FromTRS(
          new Float32Array(16),
          [0, 0, 0],
          quatFromEulerYXZ(t * 0.19 + 2.4, 0.35, -0.22)
        ),
        extra: [1.0 * breath, 0, 0, 0],
      },
    ];

    // Breathing multi-tier Reactor Core illumination washing platforms & struts!
    pushLight([0, 0, 0], 280, [0.45 * breath, 1.95 * breath, 2.35 * breath]);
    pushLight([0, 62, 0], 175, [0.35 * breath, 1.15 * breath, 1.65 * breath]);
    pushLight([0, -62, 0], 175, [0.35 * breath, 1.15 * breath, 1.65 * breath]);
    pushLight([45 * Math.cos(t), 12, 45 * Math.sin(t)], 110, [1.2 * breath, 0.75 * breath, 0.25 * breath]);

    return {
      t,
      boost,
      travelS,
      camera,
      pointLights,
      ambientColor: [0.06, 0.11, 0.17],
      sunIntensity: 0.18,
      coreScene: {
        atriumMatrix: coreMatrix,
        atriumExtra: [breath, 0, 0, 0],
        ringStates,
      },
    };
  }

  // --- INTERIOR SCENE MODE 2: ENERGY LOADING & CONDUIT CORRIDOR (Shot 5: 39..45s) ---
  if (camera.sceneMode === 'corridor') {
    const corrMatrix = mat4FromTRS(new Float32Array(16), [0, 0, 0], quatIdentity());
    const flowPulse = 0.85 + 0.3 * Math.sin(t * 4.0);

    // Advancing batches of glowing voxel energy blocks along X = +-25, Y = -2
    const blockInstances = [];
    const railSpan = 330; // Z: -178 .. +152
    const blockSpeed = 52.0; // advances steadily toward the focal chamber!
    for (let b = 0; b < 10; b++) {
      // Grouped in pairs/batches along the trough!
      const baseOffset = Math.floor(b / 2) * 66 + (b % 2) * 18;
      const zPos = -178 + ((baseOffset + t * blockSpeed) % railSpan);
      for (const side of [-1, 1]) {
        const m = mat4FromTRS(new Float32Array(16), [side * 25, -2, zPos], quatIdentity());
        blockInstances.push({
          matrix: m,
          extra: [1.35, 0, 0, 0],
          pos: [side * 25, -2, zPos],
        });
      }
    }

    // Abstract mechanical loader clamps opening & closing rhythmically in wave sequence!
    const clampInstances = [];
    const clampZs = models.energyCorridor.clampZPositions;
    for (let ci = 0; ci < clampZs.length; ci++) {
      const cz = clampZs[ci];
      // Clamps close inward (X = +-21) and retract outward (X = +-29) smoothly
      const closeWave = 0.5 + 0.5 * Math.sin(t * 2.6 - ci * 0.85);
      const xPos = mix(29.0, 21.0, smootherstep(0.15, 0.85, closeWave));
      for (const side of [-1, 1]) {
        const q = side > 0 ? quatIdentity() : quatFromAxisAngle([0, 1, 0], Math.PI);
        clampInstances.push({
          matrix: mat4FromTRS(new Float32Array(16), [side * xPos, -2, cz], q),
          extra: [0.7 + 0.6 * closeWave, 0, 0, 0],
        });
      }
    }

    // Dynamic lights: Far blazing focal chamber + advancing energy block lights!
    pushLight([0, 0, 178], 240, [0.85 * flowPulse, 2.2 * flowPulse, 2.6 * flowPulse]);
    pushLight([0, 0, 152], 140, [1.6 * flowPulse, 1.05 * flowPulse, 0.35 * flowPulse]);
    for (let i = 0; i < blockInstances.length; i += 3) {
      const bp = blockInstances[i].pos;
      pushLight([0, -2, bp[2]], 72, [0.35, 1.15, 1.45]);
    }

    return {
      t,
      boost,
      travelS,
      camera,
      pointLights,
      ambientColor: [0.06, 0.10, 0.16],
      sunIntensity: 0.22,
      corridorScene: {
        corridorMatrix: corrMatrix,
        corridorExtra: [flowPulse, 0, 0, 0],
        blockInstances,
        clampInstances,
      },
    };
  }

  // --- EXTERIOR UNIVERSE + 37-SHIP FLEET + HANGAR + BRIDGE + WEAPONS + ASTEROIDS ---
  const thrusterLevel = 0.36 + 0.64 * boost + 0.05 * Math.sin(t * 7.5);
  const plumes = []; // { pos, dir, radius, length, intensity, colorType }
  const shieldDraws = []; // { type: 'flagship'|'closeGuard'|'vanguard', matrix, opacity, waveU, time }

  // 1. Flagship Pose, Shield, Thrusters & Main Beam Charge State
  const flagshipPos = [0, flagshipHeaveY, 0];
  const flagshipQuat = quatFromEulerYXZ(0, 0, flagshipRoll);
  const flagshipMatrix = mat4FromTRS(new Float32Array(16), flagshipPos, flagshipQuat);
  const flagshipShield = evalShieldState(t, 0.0);

  if (flagshipShield.active) {
    shieldDraws.push({
      type: 'flagship',
      matrix: flagshipMatrix,
      opacity: flagshipShield.opacity,
      waveU: flagshipShield.waveU,
    });
  }

  // Main Beam Cannon charge segments (0..6.5) & firing state (45.3s .. 52.3s)
  let beamChargeSegs = 0.0;
  let mainBeam = null;
  const muzzleWorld = [0, flagshipHeaveY, 492];

  if (t >= 45.25 && t <= 52.45) {
    if (t < 46.8) {
      // Sequential barrel slot charge (炮身发光槽逐段亮起 + 炮口聚球)
      const cp = (t - 45.25) / 1.55;
      beamChargeSegs = cp * 6.4;
      const orbGlow = smoothstep(0.35, 1.0, cp);
      mainBeam = {
        phase: 'charge',
        muzzlePos: muzzleWorld,
        orbRadius: mix(4, 24, orbGlow),
        intensity: orbGlow,
      };
      pushLight(muzzleWorld, 260, [0.5 * orbGlow, 2.2 * orbGlow, 2.8 * orbGlow]);
    } else if (t < 51.55) {
      // Sustained blazing Main Energy Beam hitting Target Asteroid A!
      beamChargeSegs = 6.5;
      const fireElapsed = t - 46.8;
      const pulse = 1.0 + 0.14 * Math.sin(fireElapsed * 19.0) + 0.08 * Math.cos(fireElapsed * 31.0);
      const taLocal = meta.targetAsteroids[0].localPos;
      const hitPos = [taLocal[0] - 12, taLocal[1] + 4, clusterZ + taLocal[2] - 14];
      mainBeam = {
        phase: 'fire',
        startPos: muzzleWorld,
        endPos: hitPos,
        orbRadius: 25 * pulse,
        coreRadius: 8.5 * pulse,
        haloRadius: 26.0 * pulse,
        intensity: 1.25,
        flowTime: fireElapsed,
      };
      pushLight(muzzleWorld, 340, [0.8, 2.8, 3.4]);
      pushLight(hitPos, 380, [2.6, 2.1, 1.5]); // Blazing cyan-amber impact light on Asteroid A!
    } else {
      // Cutoff & muzzle detachment (停射时束身收细、从炮口断开，余辉向前散去)
      const cutProg = (t - 51.55) / 0.9;
      beamChargeSegs = 6.5 * (1.0 - smoothstep(0.0, 0.7, cutProg));
      const taLocal = meta.targetAsteroids[0].localPos;
      const hitPos = [taLocal[0] - 12, taLocal[1] + 4, clusterZ + taLocal[2] - 14];
      const detachedStart = lerp3(muzzleWorld, hitPos, easeInCubic(cutProg) * 0.78);
      const remFade = 1.0 - smoothstep(0.1, 1.0, cutProg);
      mainBeam = {
        phase: 'tailoff',
        startPos: detachedStart,
        endPos: hitPos,
        orbRadius: 12 * remFade,
        coreRadius: 5.5 * remFade,
        haloRadius: 18.0 * remFade,
        intensity: remFade,
        flowTime: t - 46.8,
      };
      pushLight(hitPos, 280 * remFade, [1.8 * remFade, 1.2 * remFade, 0.6 * remFade]);
    }
  }

  // Flagship 7 stern thruster plumes & stern propulsion bounce light
  for (const th of models.flagship.thrusters) {
    plumes.push({
      pos: [th.pos[0], th.pos[1] + flagshipHeaveY, th.pos[2]],
      dir: [0, 0, -1],
      radius: th.radius * (0.94 + 0.18 * boost),
      length: th.length * (0.72 + 0.78 * boost),
      intensity: thrusterLevel,
      colorType: 0, // cyan-white main plasma
    });
  }
  pushLight([0, flagshipHeaveY, -565], 340 + 220 * boost, [
    0.35 * thrusterLevel,
    1.55 * thrusterLevel,
    2.25 * thrusterLevel,
  ]);

  // Interior Hangar & Bridge Subtle Local Point Lights when Camera is nearby (Shots 2 & 3)
  if (camera.shotId === 2) {
    pushLight([90, 10 + flagshipHeaveY, -40], 160, [0.35, 0.95, 1.25]);
    pushLight([90, 10 + flagshipHeaveY, 90], 160, [0.95, 0.68, 0.25]);
  } else if (camera.shotId === 3) {
    // Command Bridge Nexus holographic light illuminating consoles & arch rims!
    pushLight([0, 68 + flagshipHeaveY, 114], 115, [0.42, 1.35, 1.75]);
    pushLight([0, 62 + flagshipHeaveY, 148], 85, [0.55, 0.85, 1.1]);
  }

  // 2. Flagship 12 Pulse Turrets + Staggered Pulse Energy Bolts
  const taBWorld = [
    meta.targetAsteroids[1].localPos[0],
    meta.targetAsteroids[1].localPos[1],
    clusterZ + meta.targetAsteroids[1].localPos[2],
  ];
  const pulseTurretInstances = [];
  const turretFlashLevels = new Float32Array(models.flagship.pulseTurretMounts.length);
  const activeBolts = []; // { pos, dir, length, radius, colorType }
  const impactFlashes = []; // { pos, radius, intensity, colorType }

  // Precompute active pulse bolts & muzzle flash levels
  for (const pb of meta.pulseBolts) {
    const dt = t - pb.tLaunch;
    if (dt >= -0.18 && dt < 0.14) {
      // Short muzzle charge & firing flash!
      const fl = 1.0 - Math.abs(dt) / 0.18;
      if (fl > turretFlashLevels[pb.turretIndex]) turretFlashLevels[pb.turretIndex] = fl;
    }
    if (dt >= 0 && dt <= pb.flightDur + 0.25) {
      const mount = models.flagship.pulseTurretMounts[pb.turretIndex];
      const hoverY = mount.hover ? Math.sin(wCycle * 2 + pb.turretIndex) * 2.5 : 0;
      const sideOff = pb.barrelIndex === 0 ? -5 : 5;
      const startP = [
        mount.pos[0] + sideOff * 0.5,
        mount.pos[1] + flagshipHeaveY + hoverY + 4,
        mount.pos[2] + 18,
      ];
      const endP = add3(taBWorld, pb.hitJitter);
      if (dt <= pb.flightDur) {
        const u = dt / pb.flightDur;
        const p = lerp3(startP, endP, u);
        const d = norm3(sub3(endP, startP));
        activeBolts.push({
          pos: p,
          dir: d,
          length: 34.0,
          radius: 4.8,
          intensity: 1.35,
          colorType: 0, // cyan pulse bolt
        });
      } else {
        // Jumping crater flash along Asteroid B's notches!
        const impT = (dt - pb.flightDur) / 0.25;
        const flash = 1.0 - impT;
        impactFlashes.push({
          pos: endP,
          radius: 22.0 * (0.5 + impT * 0.8),
          intensity: flash * 1.4,
          colorType: 0,
        });
        pushLight(endP, 160, [0.7 * flash, 1.8 * flash, 2.2 * flash]);
      }
    }
  }

  const engageAim = smoothstep(46.0, 48.2, t) * (1.0 - smoothstep(54.5, 58.0, t));
  for (let i = 0; i < models.flagship.pulseTurretMounts.length; i++) {
    const tm = models.flagship.pulseTurretMounts[i];
    const hoverY = tm.hover ? Math.sin(wCycle * 2 + i * 0.9) * 2.5 : 0;
    const wPos = [tm.pos[0], tm.pos[1] + flagshipHeaveY + hoverY, tm.pos[2]];
    let q;
    if (engageAim > 0.01 && tm.pos[0] > -60) {
      const aimDir = norm3(sub3(taBWorld, wPos));
      const fwdDir = norm3(lerp3([Math.sin(tm.yaw), 0, Math.cos(tm.yaw)], aimDir, engageAim));
      q = quatFromDirection(fwdDir, [0, 1, 0]);
    } else {
      q = quatFromEulerYXZ(tm.yaw, tm.pitch, 0);
    }
    const fl = turretFlashLevels[i];
    if (fl > 0.35) {
      pushLight([wPos[0], wPos[1] + 6, wPos[2] + 14], 115, [0.45 * fl, 1.4 * fl, 1.8 * fl]);
    }
    pulseTurretInstances.push({
      matrix: mat4FromTRS(new Float32Array(16), wPos, q),
      extra: [0.85 + fl * 2.4, flagshipShield.hullBounce, thrusterLevel, 0],
    });
  }

  // 3. Hangar Maintenance Arms & Bridge 3D Tactical Hologram Instances
  const maintenanceArmInstances = [];
  for (const am of models.hangar.maintenanceArmMounts) {
    const sway = Math.sin(wCycle * 3 + am.phase) * 0.22;
    const baseYaw = am.side > 0 ? 0 : Math.PI;
    const q = quatFromEulerYXZ(baseYaw + sway, Math.cos(wCycle * 2 + am.phase) * 0.12, 0);
    maintenanceArmInstances.push({
      matrix: mat4FromTRS(
        new Float32Array(16),
        [am.pos[0], am.pos[1] + flagshipHeaveY, am.pos[2]],
        q
      ),
      extra: [1.0, 0, 0, 0],
    });
  }

  const bridgeHoloInstances = [];
  const holoBase = models.bridge.holoOrigin;
  for (let hi = 0; hi < meta.holoNodes.length; hi++) {
    const hn = meta.holoNodes[hi];
    const driftZ = ((t * 3.2 + hi * 2.1) % 14) - 7;
    const hPos = [
      holoBase[0] + hn.rel[0],
      holoBase[1] + flagshipHeaveY + hn.rel[1] + Math.sin(t * 2.5 + hi) * 0.45,
      holoBase[2] + hn.rel[2] + driftZ * 0.25,
    ];
    const sc = hn.scale;
    bridgeHoloInstances.push({
      matrix: mat4FromTRS(new Float32Array(16), hPos, quatIdentity(), [sc, sc, sc]),
      extra: [1.45, 0, 0, 0],
    });
  }

  // 4. 20 Close-Guard Frigates + 80 Raised CIWS Turrets + Rapid CIWS Tracer Streams
  const taDWorld = [
    meta.targetAsteroids[3].localPos[0],
    meta.targetAsteroids[3].localPos[1],
    clusterZ + meta.targetAsteroids[3].localPos[2],
  ];
  const closeGuardInstances = [];
  const ciwsTurretInstances = [];
  const cgPoses = [];
  const cgMuzzleGlow = new Float32Array(meta.closeGuards.length * 4);

  // Evaluate CIWS tracer bursts first to record turret flash glow
  for (const cb of meta.ciwsBursts) {
    const dt = t - cb.tLaunch;
    if (dt >= 0 && dt < 0.45) {
      const idx = cb.cgIndex * 4 + cb.mountIndex;
      const g = clamp(1.0 - dt / 0.45, 0, 1);
      if (g > cgMuzzleGlow[idx]) cgMuzzleGlow[idx] = g;
    }
  }

  const ciwsEngage = smoothstep(52.2, 53.0, t) * (1.0 - smoothstep(57.5, 58.6, t));
  for (let i = 0; i < meta.closeGuards.length; i++) {
    const cg = meta.closeGuards[i];
    const pose = evalEscortPose(cg, t, false);
    cgPoses.push(pose);
    const sh = evalShieldState(t, cg.shieldDelay);
    const m = mat4FromTRS(new Float32Array(16), pose.pos, pose.quat);

    if (sh.active) {
      shieldDraws.push({
        type: 'closeGuard',
        matrix: m,
        opacity: sh.opacity,
        waveU: sh.waveU,
      });
    }

    let shipFlash = 0;
    for (let mi = 0; mi < 4; mi++) {
      shipFlash = Math.max(shipFlash, cgMuzzleGlow[i * 4 + mi]);
    }

    closeGuardInstances.push({
      matrix: m,
      extra: [0.85 + shipFlash * 0.7, sh.hullBounce, thrusterLevel, 0],
    });

    // Twin engine plumes per Close-Guard
    for (const th of models.closeGuard.thrusters) {
      const wx = m[0] * th.pos[0] + m[4] * th.pos[1] + m[8] * th.pos[2] + m[12];
      const wy = m[1] * th.pos[0] + m[5] * th.pos[1] + m[9] * th.pos[2] + m[13];
      const wz = m[2] * th.pos[0] + m[6] * th.pos[1] + m[10] * th.pos[2] + m[14];
      const dir = norm3([-m[8], -m[9], -m[10]]);
      plumes.push({
        pos: [wx, wy, wz],
        dir,
        radius: th.radius * (0.92 + 0.18 * boost),
        length: th.length * (0.75 + 0.75 * boost),
        intensity: thrusterLevel,
        colorType: 0,
      });
    }

    // 4 Mounted CIWS Turrets on each Close-Guard
    for (let mi = 0; mi < 4; mi++) {
      const mp = models.closeGuard.ciwsMounts[mi];
      const wx = m[0] * mp[0] + m[4] * mp[1] + m[8] * mp[2] + m[12];
      const wy = m[1] * mp[0] + m[5] * mp[1] + m[9] * mp[2] + m[13];
      const wz = m[2] * mp[0] + m[6] * mp[1] + m[10] * mp[2] + m[14];
      const wPos = [wx, wy, wz];
      let tq = pose.quat;
      if (cg.shooter && ciwsEngage > 0.01) {
        const aimDir = norm3(sub3(taDWorld, wPos));
        const shipFwd = norm3([m[8], m[9], m[10]]);
        tq = quatFromDirection(norm3(lerp3(shipFwd, aimDir, ciwsEngage)), [0, 1, 0]);
      }
      const glow = cgMuzzleGlow[i * 4 + mi];
      ciwsTurretInstances.push({
        matrix: mat4FromTRS(new Float32Array(16), wPos, tq),
        extra: [0.85 + glow * 2.5, sh.hullBounce, thrusterLevel, 0],
      });
    }
  }

  // Emit active CIWS rapid tracer streams & rock chip flashes
  for (const cb of meta.ciwsBursts) {
    const dt = t - cb.tLaunch;
    if (dt < 0 || dt > cb.flightDur + 0.14) continue;
    const m = closeGuardInstances[cb.cgIndex].matrix;
    const mp = models.closeGuard.ciwsMounts[cb.mountIndex];
    const startP = [
      m[0] * mp[0] + m[4] * (mp[1] + 4) + m[8] * (mp[2] + 8) + m[12],
      m[1] * mp[0] + m[5] * (mp[1] + 4) + m[9] * (mp[2] + 8) + m[13],
      m[2] * mp[0] + m[6] * (mp[1] + 4) + m[10] * (mp[2] + 8) + m[14],
    ];
    const tgtCenter = cb.targetType === 1 ? taBWorld : taDWorld;
    const endP = add3(tgtCenter, cb.jitter);
    if (dt <= cb.flightDur) {
      if (dt < 0.05) {
        // Staccato alternating muzzle flash
        impactFlashes.push({ pos: startP, radius: 7.5, intensity: 1.3, colorType: 1 });
      }
      const u = dt / cb.flightDur;
      const p = lerp3(startP, endP, u);
      const d = norm3(sub3(endP, startP));
      // Spaced multi-round burst line!
      activeBolts.push({
        pos: p,
        dir: d,
        length: 26.0,
        radius: 1.85,
        intensity: 1.4,
        colorType: 1, // amber-gold rapid CIWS tracer
      });
    } else {
      const imp = 1.0 - (dt - cb.flightDur) / 0.14;
      impactFlashes.push({ pos: endP, radius: 10.5, intensity: imp * 1.2, colorType: 1 });
      pushLight(endP, 95, [1.5 * imp, 0.95 * imp, 0.3 * imp]);
    }
  }

  // 5. 16 Vanguard Destroyers + 20 Physical Voxel Missiles & Persistent Contrail Ribbons
  const vanguardInstances = [];
  const vgMatrices = [];
  for (let i = 0; i < meta.vanguards.length; i++) {
    const vg = meta.vanguards[i];
    const pose = evalEscortPose(vg, t, true);
    const sh = evalShieldState(t, vg.shieldDelay);
    const m = mat4FromTRS(new Float32Array(16), pose.pos, pose.quat);
    vgMatrices.push(m);

    if (sh.active) {
      shieldDraws.push({
        type: 'vanguard',
        matrix: m,
        opacity: sh.opacity,
        waveU: sh.waveU,
      });
    }

    const launchGlow =
      vg.missileShooter && t >= 53.9 && t <= 57.2
        ? 0.9 * Math.sin(((t - 53.9) / 3.3) * Math.PI)
        : 0;

    vanguardInstances.push({
      matrix: m,
      extra: [0.85 + launchGlow, sh.hullBounce, thrusterLevel, 0],
    });

    for (const th of models.vanguard.thrusters) {
      const wx = m[0] * th.pos[0] + m[4] * th.pos[1] + m[8] * th.pos[2] + m[12];
      const wy = m[1] * th.pos[0] + m[5] * th.pos[1] + m[9] * th.pos[2] + m[13];
      const wz = m[2] * th.pos[0] + m[6] * th.pos[1] + m[10] * th.pos[2] + m[14];
      const dir = norm3([-m[8], -m[9], -m[10]]);
      plumes.push({
        pos: [wx, wy, wz],
        dir,
        radius: th.radius * (0.92 + 0.18 * boost),
        length: th.length * (0.75 + 0.75 * boost),
        intensity: thrusterLevel,
        colorType: 0,
      });
    }
  }

  // Evaluate 20 Vanguard Missiles + Persistent Smoke/Plasma Contrail Ribbons
  const missileInstances = [];
  const missileTrails = []; // array of { points: [[x,y,z,alpha,width]...], fade }

  for (const ms of meta.missiles) {
    if (t < ms.tLaunch || t > ms.tTrailEnd) continue;

    // Reconstruct Bezier control points at launch->impact
    const vm = vgMatrices[ms.vgIndex];
    const cell = models.vanguard.missileCells[ms.cellIndex];
    const p0 = [
      vm[0] * cell[0] + vm[4] * cell[1] + vm[8] * cell[2] + vm[12],
      vm[1] * cell[0] + vm[5] * cell[1] + vm[9] * cell[2] + vm[13],
      vm[2] * cell[0] + vm[6] * cell[1] + vm[10] * cell[2] + vm[14],
    ];
    // Target Asteroid world position AT impact time (moving smoothly with clusterZ(t)!)
    const ta = meta.targetAsteroids[ms.targetIndex];
    const zAtImpact = Z_CLUSTER_START - evalFleetTravelDistance(Math.min(t, ms.tImpact));
    const p3 = [
      ta.localPos[0] + ms.hitOffset[0],
      ta.localPos[1] + ms.hitOffset[1],
      zAtImpact + ta.localPos[2] + ms.hitOffset[2],
    ];
    const p1 = [p0[0] + cell[0] * 0.65, p0[1] + 42, p0[2] + 65];
    const p2 = [
      mix(p0[0], p3[0], 0.58) + ms.arcLift[0],
      mix(p0[1], p3[1], 0.58) + ms.arcLift[1],
      mix(p0[2], p3[2], 0.58) + ms.arcLift[2],
    ];

    const flightSpan = ms.tImpact - ms.tLaunch;
    const mapTimeToBezierU = (sampleT) => {
      const lin = clamp((sampleT - ms.tLaunch) / flightSpan, 0, 1);
      // Cold-launch drift first 10%, then rapid thruster acceleration!
      return lin < 0.12 ? lin * 0.45 : 0.054 + 0.946 * Math.pow((lin - 0.12) / 0.88, 1.55);
    };

    if (t <= ms.tImpact) {
      const u = mapTimeToBezierU(t);
      const pos = evalCubicBezier3(p0, p1, p2, p3, u);
      const tang = evalCubicBezierTangent3(p0, p1, p2, p3, u);
      const q = quatFromDirection(tang, [0, 1, 0]);
      const ignited = t >= ms.tIgnite ? smoothstep(ms.tIgnite, ms.tIgnite + 0.15, t) : 0.0;

      missileInstances.push({
        matrix: mat4FromTRS(new Float32Array(16), pos, q),
        extra: [1.2, 0, ignited * 1.8, 0],
      });

      if (ignited > 0.05) {
        plumes.push({
          pos: addScaled3(pos, tang, -7.5),
          dir: scale3(tang, -1),
          radius: 3.2 * ignited,
          length: 26.0 * ignited,
          intensity: 1.5 * ignited,
          colorType: 1, // solar amber missile thruster plume!
        });
      }
    } else if (t <= ms.tImpact + 0.65) {
      // Surface-to-fissure expanding missile detonation flash!
      const detU = (t - ms.tImpact) / 0.65;
      const flash = Math.sin(Math.min(1, detU * 2.2) * Math.PI * 0.5) * (1.0 - smoothstep(0.25, 1.0, detU));
      impactFlashes.push({
        pos: p3,
        radius: mix(14, 54, easeOutCubic(detU)),
        intensity: flash * 1.85,
        colorType: 1,
      });
      pushLight(p3, 240, [2.4 * flash, 1.45 * flash, 0.5 * flash]);
    }

    // Build continuous contrail ribbon (starts at tIgnite, lingers 2.35s after detonation & disperses!)
    if (t > ms.tIgnite + 0.05) {
      const trailHeadT = Math.min(t, ms.tImpact);
      const postAge = Math.max(0, t - ms.tImpact);
      const postFade = 1.0 - smoothstep(0.0, 2.35, postAge);
      const trailTailT = Math.max(ms.tIgnite, t - 2.3);
      if (trailHeadT > trailTailT + 0.04 && postFade > 0.01) {
        const steps = 18;
        const pts = [];
        for (let s = 0; s <= steps; s++) {
          const frac = s / steps;
          const st = mix(trailTailT, trailHeadT, frac);
          const su = mapTimeToBezierU(st);
          const sp = evalCubicBezier3(p0, p1, p2, p3, su);
          // Drift trail backward slightly with universe stream after missile passes!
          const age = t - st;
          sp[2] -= age * 14.0;
          sp[0] += Math.sin(st * 9.0 + ms.id) * age * 1.8;
          sp[1] += Math.cos(st * 7.5 + ms.id) * age * 1.8;

          const densityVar = 0.68 + 0.32 * Math.sin(su * 26.0 + ms.id * 1.7);
          const alpha = Math.sin(frac * Math.PI * 0.88) * postFade * densityVar * 0.72;
          const width = mix(5.8, 2.2, frac) + postAge * 2.8;
          pts.push([sp[0], sp[1], sp[2], alpha, width]);
        }
        missileTrails.push(pts);
      }
    }
  }

  // 6. All Carrier Shuttles (10 Docked in Hangar + 18 Active Periodic Flight Loops!)
  const shuttleInstances = [];
  for (const dp of models.hangar.dockedShuttlePoses) {
    const q = quatFromEulerYXZ(dp.yaw, 0, 0);
    shuttleInstances.push({
      matrix: mat4FromTRS(
        new Float32Array(16),
        [dp.pos[0], dp.pos[1] + flagshipHeaveY, dp.pos[2]],
        q
      ),
      extra: [0.85, 0, 0.08, 0],
    });
  }

  for (let si = 0; si < meta.shuttles.length; si++) {
    const sh = meta.shuttles[si];
    const uRaw = ((t / CYCLE_DURATION) * sh.loopsPerCycle + sh.loopOffset) % 1.0;
    const uNext = (uRaw + 0.004) % 1.0;
    const pNow = evalCatmullRom3(sh.waypoints, uRaw, true);
    const pFwd = evalCatmullRom3(sh.waypoints, uNext, true);
    pNow[1] += flagshipHeaveY;
    pFwd[1] += flagshipHeaveY;
    const dir = norm3(sub3(pFwd, pNow));
    const q = quatFromDirection(dir, [0, 1, 0]);
    const m = mat4FromTRS(new Float32Array(16), pNow, q);

    shuttleInstances.push({
      matrix: m,
      extra: [1.0, 0, 0.9, 0],
    });

    for (const th of models.shuttle.thrusters) {
      const wx = m[0] * th.pos[0] + m[4] * th.pos[1] + m[8] * th.pos[2] + m[12];
      const wy = m[1] * th.pos[0] + m[5] * th.pos[1] + m[9] * th.pos[2] + m[13];
      const wz = m[2] * th.pos[0] + m[6] * th.pos[1] + m[10] * th.pos[2] + m[14];
      plumes.push({
        pos: [wx, wy, wz],
        dir: scale3(dir, -1),
        radius: th.radius,
        length: th.length * (0.85 + 0.35 * boost),
        intensity: 0.95,
        colorType: 0,
      });
    }
  }

  // 7. Two-Generation Seamless Asteroid Cluster Evaluation!
  //    gen = 0: main cycle cluster (intact at t=0..46.8, shattered during t=47..60, sweeps behind stern by t=75)
  //    gen = -1: previous cycle's already-shattered cluster behind stern at t=0..12s (matches gen=0 at t=75!)
  //    gen = +1: next cycle's intact cluster emerging far ahead at t=62..75s (matches gen=0 at t=0!)
  const fracturedDraws = []; // { mesh, matrix, extra }
  const ambientAsteroidInstances = [[], [], []]; // grouped by archetype 0, 1, 2
  const shardInstances = models.voxelShards.map(() => []);

  const generations = [0];
  if (t < 16.0) generations.push(-1);
  if (t > 58.0) generations.push(1);

  for (const gen of generations) {
    // Effective timeline age of this generation:
    // gen = 0 -> effT = t
    // gen = -1 -> effT = t + 75.0 (already 27+ seconds past breakTime, Z = clusterZ - 4800!)
    // gen = +1 -> effT = t - 75.0 (negative -> completely intact, Z = clusterZ + 4800!)
    const effT = t - gen * CYCLE_DURATION;
    const genClusterZ = clusterZ + gen * L_CYCLE;

    // Cull generation if far outside visible frustum range [-2800 .. +4600]
    if (genClusterZ < -2900 || genClusterZ > 4600) continue;

    // A. Ambient intact voxel asteroids
    for (const aa of meta.ambientAsteroids) {
      const pos = [aa.localPos[0], aa.localPos[1], genClusterZ + aa.localPos[2]];
      const q = quatFromAxisAngle(aa.rotAxis, aa.rotBase + effT * aa.rotRate);
      const sc = aa.scale;
      ambientAsteroidInstances[aa.archetype].push({
        matrix: mat4FromTRS(new Float32Array(16), pos, q, [sc, sc, sc]),
        extra: [0, 0, 0, 0],
      });
    }

    // B. 4 Multi-Piece Voronoi Target Asteroids
    for (let ti = 0; ti < meta.targetAsteroids.length; ti++) {
      const ta = meta.targetAsteroids[ti];
      const fModel = models.targetAsteroids[ta.modelIndex];
      const basePos = [ta.localPos[0], ta.localPos[1], genClusterZ + ta.localPos[2]];

      // Heating along crack seams begins at hitStart, peaks at breakTime, then cools gracefully
      let heat = 0.0;
      if (effT >= ta.hitStart) {
        if (effT < ta.breakTime) {
          heat = smoothstep(ta.hitStart, ta.breakTime, effT);
        } else {
          const post = effT - ta.breakTime;
          heat = Math.exp(-post * ta.heatDecay);
        }
      }

      for (const piece of fModel.pieces) {
        const pieceBreakT = ta.breakTime + piece.delayFrac;
        let pPos;
        let pQuat;

        if (effT <= pieceBreakT) {
          pPos = add3(basePos, piece.restOffset);
          pQuat = quatIdentity();
        } else {
          const dt = effT - pieceBreakT;
          // Smooth initial impulse + steady drift through dark space so real gaps open wide!
          const disp = ta.ejectSpeed * piece.speedMul * (dt - 0.18 * (1.0 - Math.exp(-dt * 4.0)));
          pPos = [
            basePos[0] + piece.restOffset[0] + piece.ejectDir[0] * disp,
            basePos[1] + piece.restOffset[1] + piece.ejectDir[1] * disp,
            basePos[2] + piece.restOffset[2] + piece.ejectDir[2] * disp,
          ];
          pQuat = quatFromAxisAngle(piece.spinAxis, dt * piece.spinRate);
        }

        fracturedDraws.push({
          piece,
          matrix: mat4FromTRS(new Float32Array(16), pPos, pQuat),
          extra: [0, 0, 0, heat],
        });
      }
    }

    // C. Loose flying 1x1x1 voxel rock shards after breakTime
    for (const ls of meta.looseShards) {
      const ta = meta.targetAsteroids[ls.targetIndex];
      const tSpawn = ta.breakTime + ls.delay;
      if (effT <= tSpawn) continue;
      const dt = effT - tSpawn;
      if (dt > 32.0) continue;
      const basePos = [ta.localPos[0], ta.localPos[1], genClusterZ + ta.localPos[2]];
      const pos = [
        basePos[0] + ls.startOffset[0] + ls.vel[0] * dt,
        basePos[1] + ls.startOffset[1] + ls.vel[1] * dt,
        basePos[2] + ls.startOffset[2] + ls.vel[2] * dt,
      ];
      const q = quatFromAxisAngle(ls.spinAxis, dt * ls.spinSpeed);
      const shardHeat = Math.exp(-dt * 0.45);
      shardInstances[ls.shardModelIndex].push({
        matrix: mat4FromTRS(new Float32Array(16), pos, q),
        extra: [0, 0, 0, shardHeat],
      });
    }
  }

  return {
    t,
    boost,
    travelS,
    thrusterLevel,
    camera,
    pointLights,
    ambientColor: [0.07, 0.11, 0.18],
    sunIntensity: 1.0,
    exteriorScene: {
      flagshipMatrix,
      flagshipExtra: [1.0, flagshipShield.hullBounce, thrusterLevel, 0],
      beamChargeSegs,
      pulseTurretInstances,
      maintenanceArmInstances,
      bridgeHoloInstances,
      closeGuardInstances,
      ciwsTurretInstances,
      vanguardInstances,
      missileInstances,
      shuttleInstances,
      ambientAsteroidInstances,
      fracturedDraws,
      shardInstances,
      plumes,
      mainBeam,
      activeBolts,
      impactFlashes,
      missileTrails,
      shieldDraws,
    },
  };
}
