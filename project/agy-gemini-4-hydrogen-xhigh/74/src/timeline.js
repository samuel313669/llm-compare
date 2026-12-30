// Deterministic 78.0-second fleet showcase timeline & choreography
// Every entity, weapon, impact, asteroid chunk, shield, thruster, and camera pose
// is a pure closed-form function of global timeline time `t` in [0, TOTAL_DURATION).
// Guarantees bit-identical determinism at fps=3 and fps=60 and seamless loop t=78 -> t=0.

import {
  clamp, lerp, smoothstep, smootherstep, pulseWindow,
  mulberry32, v3Add, v3Sub, v3Scale, v3Norm, v3Lerp,
  m4FromTRS, m4FromDir, m4Identity, evalCatmullKeyframes,
} from './math.js';

export const TOTAL_DURATION = 78.0;

// Export run chunks sharing the single global timeline (all exact integers at 3fps & 60fps)
export const EXPORT_RUNS = [
  { id: 'fleet_reveal',       start: 0.0,  end: 19.0 }, // 19s -> 57 @3fps, 1140 @60fps
  { id: 'flagship_interiors', start: 19.0, end: 39.0 }, // 20s -> 60 @3fps, 1200 @60fps
  { id: 'weapons_barrage',    start: 39.0, end: 60.0 }, // 21s -> 63 @3fps, 1260 @60fps
  { id: 'shield_overdrive',   start: 60.0, end: 78.0 }, // 18s -> 54 @3fps, 1080 @60fps
];

// Precompute periodic cruise speed boost & cumulative travel integral S(t)
// S(78.0) is normalized to exact integer multiple of L_DUST = 640 so dust wraps seamlessly!
const L_DUST = 640.0;
const TABLE_N = 7800;
const _distTable = new Float64Array(TABLE_N + 1);

export function getBoostAt(t) {
  const tw = ((t % TOTAL_DURATION) + TOTAL_DURATION) % TOTAL_DURATION;
  const startFade = 1.0 - smoothstep(0.4, 7.0, tw);
  const endRamp = smoothstep(66.5, 76.2, tw);
  return clamp(Math.max(startFade, endRamp), 0, 1);
}

(function buildDistanceTable() {
  let acc = 0;
  const dt = TOTAL_DURATION / TABLE_N;
  for (let i = 0; i < TABLE_N; i++) {
    const tMid = (i + 0.5) * dt;
    const speed = 135.0 * (1.0 + 1.65 * getBoostAt(tMid));
    acc += speed * dt;
    _distTable[i + 1] = acc;
  }
  // Scale to exact integer multiple of L_DUST (12800 = 20 * 640)
  const targetTotal = Math.round(acc / L_DUST) * L_DUST;
  const scale = targetTotal / acc;
  for (let i = 0; i <= TABLE_N; i++) _distTable[i] *= scale;
})();

export function getTravelDist(t) {
  const tw = ((t % TOTAL_DURATION) + TOTAL_DURATION) % TOTAL_DURATION;
  const f = (tw / TOTAL_DURATION) * TABLE_N;
  const i = Math.min(TABLE_N - 1, f | 0);
  return lerp(_distTable[i], _distTable[i + 1], f - i);
}

// Static fleet formation blueprints (18 Guard Frigates + 18 Vanguard Frigates + 13 Flying Crafts)
const GUARD_SPECS = [
  // Close flankers & aft guard ring (seen passing foreground edges in Shot 1 & Shot 8)
  { base: [270, 26, -290],    phase: 0.2, amp: [5, 4, 6], shieldT: 63.2 },
  { base: [-285, 46, -240],   phase: 1.4, amp: [5, 4, 6], shieldT: 63.4 },
  { base: [315, -74, 80],     phase: 2.1, amp: [6, 5, 5], shieldT: 63.6 },
  { base: [-315, -66, 105],   phase: 3.3, amp: [6, 5, 5], shieldT: 63.8 },
  { base: [385, 92, -65],     phase: 0.8, amp: [7, 5, 6], shieldT: 64.0 },
  { base: [-380, 98, -50],    phase: 4.1, amp: [7, 5, 6], shieldT: 64.2 },
  // Mid-aft defensive shield wall
  { base: [455, -22, -410],   phase: 1.9, amp: [7, 5, 7], shieldT: 64.4 },
  { base: [-450, -18, -430],  phase: 5.0, amp: [7, 5, 7], shieldT: 64.6 },
  { base: [240, 118, -520],   phase: 2.7, amp: [6, 6, 7], shieldT: 64.8 },
  { base: [-245, -112, -510], phase: 3.9, amp: [6, 6, 7], shieldT: 65.0 },
  // Outer & deep trailing guard columns for dramatic depth perspective
  { base: [560, 58, -640],    phase: 0.5, amp: [8, 6, 8], shieldT: 65.2 },
  { base: [-550, 62, -660],   phase: 1.2, amp: [8, 6, 8], shieldT: 65.4 },
  { base: [360, -145, -740],  phase: 4.4, amp: [8, 6, 8], shieldT: 65.6 },
  { base: [-490, 145, -720],  phase: 2.4, amp: [8, 6, 8], shieldT: 65.8 },
  { base: [640, -90, -880],   phase: 5.5, amp: [9, 6, 8], shieldT: 66.0 },
  { base: [-620, -85, -900],  phase: 3.1, amp: [9, 6, 8], shieldT: 66.1 },
  { base: [190, -165, -980],  phase: 1.6, amp: [7, 5, 8], shieldT: 66.2 },
  { base: [-260, -175, -1040],phase: 4.8, amp: [7, 5, 8], shieldT: 66.3 },
];

const VANGUARD_SPECS = [
  // Forward spearhead & flanking vanguard arcs (flares outward before firing!)
  { base: [260, 44, 540],     spreadX: 95,  phase: 0.4, shieldT: 64.2 },
  { base: [-260, 40, 560],    spreadX: -95, phase: 1.7, shieldT: 64.4 },
  { base: [350, -52, 660],    spreadX: 110, phase: 2.8, shieldT: 64.6 },
  { base: [-345, -48, 680],   spreadX: -110,phase: 3.9, shieldT: 64.8 },
  { base: [185, 118, 740],    spreadX: 75,  phase: 1.1, shieldT: 65.0 },
  { base: [-185, -110, 760],  spreadX: -75, phase: 5.2, shieldT: 65.2 },
  // Outer sweeping forward wings
  { base: [510, 88, 490],     spreadX: 105, phase: 2.2, shieldT: 65.4 },
  { base: [-505, 82, 470],    spreadX: -105,phase: 4.5, shieldT: 65.6 },
  { base: [590, -96, 780],    spreadX: 90,  phase: 0.9, shieldT: 65.8 },
  { base: [-580, -92, 800],   spreadX: -90, phase: 3.4, shieldT: 66.0 },
  { base: [440, 145, 960],    spreadX: 80,  phase: 1.5, shieldT: 66.2 },
  { base: [-435, 140, 980],   spreadX: -80, phase: 4.9, shieldT: 66.4 },
  // Deep forward vanguard tip & distant trailing outer wings
  { base: [260, -145, 1120],  spreadX: 60,  phase: 2.6, shieldT: 66.6 },
  { base: [-250, 155, 1160],  spreadX: -60, phase: 5.7, shieldT: 66.8 },
  { base: [740, 28, 320],     spreadX: 85,  phase: 0.3, shieldT: 67.0 },
  { base: [-730, -24, 300],   spreadX: -85, phase: 3.7, shieldT: 67.1 },
  { base: [780, 142, -760],   spreadX: 40,  phase: 2.0, shieldT: 67.2 },
  { base: [-760, -138, -820], spreadX: -40, phase: 4.3, shieldT: 67.4 },
];

// Target asteroid relative positions inside Cluster Center
const TARGET_OFFSETS = [
  [25, 12, 65],    // 0: Giant rock - Spinal Main Beam target
  [-145, 58, -15], // 1: Medium-large - Pulse Turret target
  [175, -34, -75], // 2: Medium-large - Pulse + CIWS target
  [-62, -26, 155], // 3: Massive rock - Vanguard Missile target
  [128, 78, 120],  // 4: Secondary Missile + CIWS target
];

const BG_ROCK_OFFSETS = [
  [-245, -105, 35],
  [260, 112, 180],
  [-180, 130, 220],
  [220, -118, -120],
  [-70, -135, -90],
  [65, 135, 250],
  [310, 24, 60],
  [-320, 18, 140],
];

// Deterministic camera spline keyframes (seamless wrap t=0.0 === t=78.0!)
const CAM_KEYS = [
  // Shot 1: Post-overdrive trail -> sweeping forward past Guard Frigates & Crafts along Flagship
  { t: 0.0,  pos: [-245, 148, -860], target: [18, 10, 100],    fov: 52, roll: -0.04 },
  { t: 3.4,  pos: [195, 58, -730],   target: [18, 8, -120],    fov: 52, roll: 0.03 },
  { t: 6.8,  pos: [305, -28, -440],  target: [15, 0, -20],     fov: 54, roll: 0.07 },
  { t: 10.2, pos: [330, -52, -110],  target: [-10, 12, 160],   fov: 55, roll: 0.05 },
  { t: 13.6, pos: [345, 76, 360],    target: [0, 18, 180],     fov: 54, roll: -0.06 },
  // Shot 2: Close flank glide past Pulse Turrets & Small Crafts toward Starboard Hangar Mouth
  { t: 16.5, pos: [255, 28, 310],    target: [105, 8, 95],     fov: 52, roll: -0.04 },
  { t: 19.0, pos: [186, 6, 138],     target: [100, 0, -10],    fov: 53, roll: -0.02 },
  // Shot 3: Through-Hangar flight following Craft #0 well ahead under overhead bridges toward Aft Portal
  { t: 20.6, pos: [134, 2, 92],      target: [96, -2, -75],    fov: 58, roll: 0.03 },
  { t: 22.8, pos: [98, -3, -8],      target: [96, -1, -155],   fov: 60, roll: 0.0 },
  { t: 24.6, pos: [95, -4, -136],    target: [64, -10, -235],  fov: 60, roll: -0.03 },
  // Shot 4: Power Core Atrium spiral ascent inside unobstructed r=76 vertical chasm
  { t: 25.8, pos: [58, -18, -236],   target: [0, -6, -285],    fov: 64, roll: 0.06 },
  { t: 27.6, pos: [0, 16, -360],     target: [0, 8, -285],     fov: 65, roll: 0.04 },
  { t: 29.2, pos: [-56, 44, -236],   target: [0, 28, -285],    fov: 63, roll: -0.05 },
  { t: 30.2, pos: [0, 64, -172],     target: [0, 68, -70],     fov: 58, roll: 0.0 },
  // Shot 5: Wide Command Bridge sweep past consoles & holographic fleet projection out panoramic viewport
  { t: 31.8, pos: [-18, 78, -124],   target: [6, 70, -50],     fov: 58, roll: -0.03 },
  { t: 33.6, pos: [-8, 80, -68],     target: [0, 56, 260],     fov: 56, roll: 0.0 },
  { t: 34.8, pos: [0, 62, -30],      target: [0, 24, 120],     fov: 58, roll: 0.0 },
  // Shot 6: Energy Loading & Conduit Corridor high-speed glide down advancing energy blocks
  { t: 36.2, pos: [5, 13, 28],       target: [0, 10, 240],     fov: 62, roll: 0.02 },
  { t: 38.0, pos: [-5, 8, 175],      target: [0, 13, 380],     fov: 62, roll: -0.02 },
  { t: 39.0, pos: [0, 7, 255],       target: [0, 18, 455],     fov: 60, roll: 0.0 },
  { t: 40.4, pos: [0, 9, 385],       target: [0, 32, 560],     fov: 56, roll: 0.0 },
  // Shot 7A: Spinal Main Cannon ignition & blazing beam connecting muzzle -> Target Asteroid #0
  { t: 42.1, pos: [58, 62, 600],     target: [20, 30, 480],    fov: 52, roll: -0.04 },
  { t: 44.3, pos: [-48, 84, 465],    target: [68, 30, 725],    fov: 50, roll: -0.02 },
  { t: 47.0, pos: [38, 76, 560],     target: [105, 28, 870],   fov: 48, roll: 0.03 },
  // Shot 7B: Pulse Turrets & Guard Frigate CIWS peppering Targets #1 & #2
  { t: 49.5, pos: [330, 72, 220],    target: [60, 20, 760],    fov: 50, roll: 0.04 },
  { t: 51.8, pos: [-290, 56, 460],   target: [40, 10, 860],    fov: 50, roll: -0.05 },
  // Shot 7C: Vanguard Missile curved arcs & delayed massive asteroid cleavage (#3 & #4)
  { t: 54.4, pos: [-160, 68, 710],   target: [65, 16, 940],    fov: 50, roll: -0.03 },
  { t: 57.2, pos: [195, 58, 660],    target: [48, 12, 910],    fov: 52, roll: 0.04 },
  // Shot 8: Pullback wide & high -> Sequential Shield Ignition across full fleet -> Overdrive Acceleration
  { t: 60.0, pos: [-230, 105, 420],  target: [20, 18, 120],    fov: 53, roll: -0.02 },
  { t: 63.2, pos: [-635, 250, 255],  target: [0, 8, -30],      fov: 55, roll: -0.03 },
  { t: 66.8, pos: [-610, 240, -230], target: [10, 10, 70],     fov: 55, roll: -0.04 },
  { t: 70.5, pos: [-460, 190, -640], target: [12, 10, 100],    fov: 53, roll: -0.04 },
  { t: 74.5, pos: [-310, 160, -790], target: [12, 10, 105],    fov: 52, roll: -0.04 },
  { t: 78.0, pos: [-245, 148, -860], target: [18, 10, 100],    fov: 52, roll: -0.04 },
];

// Build periodic padded camera keys so t=0 and t=78 have identical C1/C2 Catmull-Rom tangents!
const CAM_KEYS_CYCLIC = [
  { ...CAM_KEYS[CAM_KEYS.length - 2], t: CAM_KEYS[CAM_KEYS.length - 2].t - TOTAL_DURATION },
  ...CAM_KEYS,
  { ...CAM_KEYS[1], t: CAM_KEYS[1].t + TOTAL_DURATION },
];

// Precompute deterministic missile launch specs (36 missiles from forward Vanguard Frigates)
const MISSILE_SPECS = (() => {
  const rng = mulberry32(9917);
  const specs = [];
  for (let i = 0; i < 36; i++) {
    const vIdx = i % 10; // forward 10 Vanguard Frigates
    const side = i % 2 === 0 ? 1 : -1;
    const slotX = side * (40 + ((i >> 1) % 2) * 10);
    const slotZ = -40 + ((i >> 2) % 3) * 22;
    const launchT = 46.8 + i * 0.165;
    const flightDur = 3.25 + (i % 4) * 0.28;
    const targetIdx = (i % 3 === 0) ? 4 : 3; // mostly hit giant Target #3, some hit #4
    const arcLift = 48 + rng() * 95;
    const arcSide = side * (70 + rng() * 110);
    specs.push({
      vIdx, slotPos: [slotX, 10, slotZ],
      launchT, flightDur, impactT: launchT + flightDur,
      targetIdx,
      hitOff: [(rng() - 0.5) * 42, (rng() - 0.5) * 34, (rng() - 0.5) * 42],
      arcLift, arcSide,
    });
  }
  return specs;
})();

// Precompute deterministic Pulse Turret shot events (12 turrets x 6 shots = 72 bolts)
const PULSE_SHOTS = (() => {
  const rng = mulberry32(4421);
  const shots = [];
  for (let b = 0; b < 6; b++) {
    for (let tIdx = 0; tIdx < 12; tIdx++) {
      const fireT = 43.0 + b * 1.15 + (tIdx % 4) * 0.26 + Math.floor(tIdx / 4) * 0.14;
      const targetIdx = (tIdx + b) % 2 === 0 ? 1 : 2;
      shots.push({
        tIdx, fireT,
        flightDur: 0.72 + rng() * 0.18,
        targetIdx,
        hitOff: [(rng() - 0.5) * 36, (rng() - 0.5) * 28, (rng() - 0.5) * 36],
      });
    }
  }
  return shots;
})();

// Precompute Guard Frigate CIWS rapid-fire bursts
const CIWS_BURSTS = (() => {
  const rng = mulberry32(7733);
  const bursts = [];
  // Active foreground/starboard Guard Frigates [0, 1, 2, 3, 4, 5]
  const activeGuards = [0, 1, 2, 3, 4, 5];
  for (const gIdx of activeGuards) {
    for (let c = 0; c < 4; c++) {
      for (let s = 0; s < 14; s++) {
        const fireT = 45.6 + (gIdx % 3) * 0.35 + c * 0.18 + s * 0.52;
        if (fireT > 54.0) continue;
        const targetIdx = (gIdx + c) % 2 === 0 ? 2 : 4;
        bursts.push({
          gIdx, cIdx: c, fireT,
          flightDur: 0.52 + rng() * 0.12,
          targetIdx,
          hitOff: [(rng() - 0.5) * 30, (rng() - 0.5) * 24, (rng() - 0.5) * 30],
        });
      }
    }
  }
  return bursts;
})();

function getClusterZ(t) {
  // Battle Cluster A approaches continuously from z=+3400 (t=0) -> +820 (t=42..60) -> -2500 (t=78)
  if (t < 41.0) {
    const u = smoothstep(0.0, 41.0, t);
    return lerp(3400, 820, u);
  }
  if (t < 60.0) {
    return lerp(820, 740, (t - 41.0) / 19.0);
  }
  // Overdrive sweep behind fleet & camera (camera reaches -950 at t=78; cluster at -2500 is miles behind!)
  const u = smootherstep(60.0, 76.5, t);
  return lerp(740, -2500, u);
}

function getNextClusterZ(t) {
  // Fresh intact Cluster B rushes in from far ahead (+6400 at t=64 -> +3400 at t=78 == Cluster A at t=0!)
  if (t < 64.0) return null;
  const u = smootherstep(64.0, 78.0, t);
  return lerp(6400, 3400, u);
}

function evalCraftPose(idx, t) {
  const w = (2 * Math.PI) / TOTAL_DURATION;
  if (idx === 0) {
    // Return Shuttle: flies starboard flank -> banks into Hangar mouth (t=19..24.6) -> loops smoothly via port belly
    const keys = [
      { t: 0.0,  pos: [198, -22, -260], target: [200, -16, -120], fov: 50 },
      { t: 8.0,  pos: [215, 16, 180],   target: [200, 22, 320],  fov: 50 },
      { t: 15.0, pos: [210, 28, 360],   target: [180, 14, 210],  fov: 50 },
      { t: 18.2, pos: [172, 6, 145],    target: [120, 0, 40],    fov: 50 },
      { t: 20.5, pos: [106, -4, 15],    target: [98, -4, -95],   fov: 50 },
      { t: 22.8, pos: [98, -4, -82],    target: [96, -4, -170],  fov: 50 },
      { t: 25.0, pos: [92, -4, -175],   target: [60, -8, -250],  fov: 50 },
      { t: 32.0, pos: [0, -185, -360],  target: [-140, -150, -420], fov: 50 },
      { t: 48.0, pos: [-240, -90, 180], target: [-180, -40, 320], fov: 50 },
      { t: 64.0, pos: [-190, 68, -480], target: [40, 20, -440],  fov: 50 },
      { t: 78.0, pos: [198, -22, -260], target: [200, -16, -120], fov: 50 },
    ];
    const p = evalCatmullKeyframes(keys, t);
    const dir = v3Norm(v3Sub(p.target, p.pos));
    return { pos: p.pos, dir, roll: Math.sin(w * t * 3) * 0.25 };
  }
  if (idx === 1) {
    // Launch Interceptor: launches forward down upper hangar lane past camera (t=21..24.5) out front slot!
    const keys = [
      { t: 0.0,  pos: [175, 42, 460],  target: [170, 48, 600],  fov: 50 },
      { t: 10.0, pos: [140, 86, -120], target: [110, 48, -260], fov: 50 },
      { t: 19.5, pos: [96, 10, -135],  target: [100, 10, 0],    fov: 50 },
      { t: 22.6, pos: [100, 10, 35],   target: [104, 10, 190],  fov: 50 },
      { t: 25.0, pos: [104, 10, 235],  target: [130, 16, 380],  fov: 50 },
      { t: 36.0, pos: [195, 58, 520],  target: [210, 45, 650],  fov: 50 },
      { t: 54.0, pos: [280, -36, 220], target: [240, 10, 440],  fov: 50 },
      { t: 78.0, pos: [175, 42, 460],  target: [170, 48, 600],  fov: 50 },
    ];
    const p = evalCatmullKeyframes(keys, t);
    const dir = v3Norm(v3Sub(p.target, p.pos));
    return { pos: p.pos, dir, roll: Math.cos(w * t * 2) * 0.2 };
  }

  // Remaining 11 crafts on clean periodic patrol orbits along Flagship hull & escorts
  const rng = mulberry32(310 + idx * 71);
  const rx = 185 + rng() * 140;
  const ry = 55 + rng() * 65;
  const rz = 260 + rng() * 240;
  const zCenter = (rng() - 0.35) * 420;
  const sideSign = idx % 2 === 0 ? 1 : -1;
  const freq = idx < 5 ? 2 : 1; // 2 or 1 cycles per 78s for exact seamless wrap!
  const ph = rng() * Math.PI * 2;
  const ang = w * freq * t + ph;
  const angDt = w * freq;

  const x = sideSign * (165 + Math.cos(ang) * 45 + Math.sin(ang * 2) * 20) + (idx >= 5 ? sideSign * (rx - 160) : 0);
  const y = Math.sin(ang) * ry + (idx % 3 - 1) * 26;
  const z = zCenter + Math.sin(ang) * rz;

  const dx = sideSign * (-Math.sin(ang) * 45 * angDt + Math.cos(ang * 2) * 40 * angDt);
  const dy = Math.cos(ang) * ry * angDt;
  const dz = Math.cos(ang) * rz * angDt + 160; // forward bias along fleet heading

  return {
    pos: [x, y, z],
    dir: v3Norm([dx, dy, dz]),
    roll: -dx * 0.008,
  };
}

export function evaluateScene(tRaw, models) {
  const t = ((tRaw % TOTAL_DURATION) + TOTAL_DURATION) % TOTAL_DURATION;
  const w = (2 * Math.PI) / TOTAL_DURATION;
  const boost = getBoostAt(t);
  const travelDist = getTravelDist(t);

  // 1. Camera Evaluation
  const cam = evalCatmullKeyframes(CAM_KEYS_CYCLIC, t);
  // Subtle micro-impulse vibration only during main cannon discharge (42.4..47.3) & missile blasts
  const beamFire = pulseWindow(t, 42.4, 47.4, 0.25, 0.5);
  const camShake = beamFire * 0.45 * Math.sin(t * 43.0);
  cam.pos[0] += camShake;
  cam.pos[1] += camShake * 0.6;

  // Determine which interior halls are relevant / visible from camera position
  const [cx, cy, cz] = cam.pos;
  const showHangar = (cx > 30 && cx < 290 && cy > -70 && cy < 95 && cz > -210 && cz < 320);
  const showAtrium = (Math.abs(cx) < 160 && Math.abs(cy) < 150 && cz > -440 && cz < -120);
  const showBridge = (Math.abs(cx) < 105 && cy > 38 && cy < 130 && cz > -190 && cz < 30);
  const showCorridor = (Math.abs(cx) < 85 && cy > -45 && cy < 68 && cz > -55 && cz < 410);

  // 2. Flagship & Shield/Thruster State
  const flagPos = [
    Math.sin(w * t) * 2.5,
    Math.cos(w * t * 2) * 1.8,
    0,
  ];
  const flagMat = m4FromTRS(flagPos, Math.sin(w * t) * 0.004, Math.cos(w * t) * 0.003, Math.sin(w * t * 2) * 0.006);

  // Shield deployment & natural dissipation at start of loop
  function evalShield(deployStart) {
    if (t < 8.0) {
      // Continuation from t=78 overdrive! Natural thinning from 0.78 -> 0.0
      const rem = 1.0 - smootherstep(0.0, 6.8, t);
      return { deploy: 1.0, intensity: 0.78 * rem, ripple: 0.25 * rem };
    }
    if (t < deployStart) return { deploy: 0, intensity: 0, ripple: 0 };
    const deploy = smootherstep(deployStart, deployStart + 2.4, t);
    const wavePeak = pulseWindow(t, deployStart, deployStart + 3.2, 0.4, 1.5);
    const steady = smoothstep(deployStart, deployStart + 2.0, t) * 0.78;
    return { deploy, intensity: Math.max(steady, wavePeak * 1.05), ripple: wavePeak };
  }

  const flagShield = evalShield(62.0);
  const engineBoost = 1.0 + boost * 1.95;

  // 3. Spinal Main Cannon Coils & Beam State
  const cannonCharge = smoothstep(40.4, 42.4, t) * (1.0 - smoothstep(47.2, 47.9, t));
  const beamCore = pulseWindow(t, 42.35, 47.45, 0.28, 0.45);
  const coilEmissives = new Float32Array(12);
  for (let i = 0; i < 12; i++) {
    const chase = smoothstep(40.4 + i * 0.11, 40.9 + i * 0.11, t) * (1.0 - smoothstep(47.2, 47.8, t));
    coilEmissives[i] = 0.7 + chase * 3.8;
  }

  // 4. Cluster A & Target Asteroids (plus Cluster B intact incoming)
  const clusterZ = getClusterZ(t);
  const clusterOrigin = [110, 12, clusterZ];
  const nextClusterZ = getNextClusterZ(t);

  // Target world positions & fracture progress
  const targets = TARGET_OFFSETS.map((off, idx) => {
    const pos = [clusterOrigin[0] + off[0], clusterOrigin[1] + off[1], clusterOrigin[2] + off[2]];
    let hitT = 999;
    let maxCrack = 0;
    let emberGlow = 0;
    if (idx === 0) {
      hitT = 44.1; // Main Beam cleaves Target 0
      const heatUp = smoothstep(42.6, 44.3, t);
      const coolDown = 1.0 - smoothstep(47.2, 58.0, t);
      emberGlow = heatUp * coolDown * 2.4;
      maxCrack = smoothstep(44.1, 56.0, t);
    } else if (idx === 1) {
      hitT = 45.2; // Pulse Turrets crack Target 1
      emberGlow = pulseWindow(t, 44.4, 55.0, 0.6, 4.0) * 1.8;
      maxCrack = smoothstep(45.2, 57.0, t) * 0.72;
    } else if (idx === 2) {
      hitT = 46.2; // Pulse + CIWS chew Target 2
      emberGlow = pulseWindow(t, 45.5, 56.5, 0.7, 4.0) * 1.7;
      maxCrack = smoothstep(46.2, 58.0, t) * 0.85;
    } else if (idx === 3) {
      hitT = 51.8; // Vanguard Missiles delay-cleave massive Target 3
      emberGlow = pulseWindow(t, 50.6, 61.0, 0.7, 4.5) * 2.5;
      maxCrack = smoothstep(51.8, 63.0, t) * 1.1;
    } else {
      hitT = 52.4; // Missiles + CIWS shatter Target 4
      emberGlow = pulseWindow(t, 51.2, 61.0, 0.7, 4.5) * 2.0;
      maxCrack = smoothstep(52.4, 63.0, t) * 0.95;
    }
    return { pos, hitT, emberGlow, maxCrack };
  });

  // 5. Guard Frigates (18) & CIWS Turrets (72)
  const guards = GUARD_SPECS.map((sp, i) => {
    const pos = [
      sp.base[0] + Math.sin(w * t + sp.phase) * sp.amp[0],
      sp.base[1] + Math.cos(w * t * 2 + sp.phase) * sp.amp[1],
      sp.base[2] + Math.sin(w * t + sp.phase * 1.7) * sp.amp[2],
    ];
    const yaw = Math.sin(w * t + sp.phase) * 0.025;
    const pitch = Math.cos(w * t + sp.phase) * 0.015;
    const mat = m4FromTRS(pos, yaw, pitch, Math.sin(w * t * 2 + sp.phase) * 0.02);
    const shield = evalShield(sp.shieldT);
    return { pos, mat, shield, idx: i };
  });

  // 6. Vanguard Frigates (18)
  const combatSpread = smoothstep(38.0, 44.5, t) * (1.0 - smoothstep(57.5, 65.5, t));
  const vanguards = VANGUARD_SPECS.map((sp, i) => {
    const pos = [
      sp.base[0] + sp.spreadX * combatSpread + Math.sin(w * t + sp.phase) * 6,
      sp.base[1] + Math.cos(w * t * 2 + sp.phase) * 4,
      sp.base[2] + Math.sin(w * t + sp.phase * 1.3) * 7,
    ];
    const yaw = (sp.spreadX > 0 ? 1 : -1) * combatSpread * 0.045 + Math.sin(w * t + sp.phase) * 0.02;
    const mat = m4FromTRS(pos, yaw, Math.cos(w * t + sp.phase) * 0.015, -yaw * 0.4);
    const shield = evalShield(sp.shieldT);
    return { pos, mat, shield, idx: i };
  });

  // 7. Flying Small Crafts (13) + Parked Crafts (7 when Hangar shown)
  const flyingCrafts = [];
  for (let i = 0; i < 13; i++) {
    const c = evalCraftPose(i, t);
    flyingCrafts.push(m4FromDir(c.pos, c.dir, c.roll));
  }

  // 8. Flagship Pulse Turrets (8 hull + 4 floating pylons)
  const pulseTurretTransforms = [];
  const pulseMuzzles = [];
  const allPulsePositions = [
    ...models.flagship.hullTurretMounts,
    ...models.flagship.pylonTurretOffsets.map((p, k) => [
      p[0] + Math.sin(w * t * 3 + k) * 4,
      p[1] + Math.cos(w * t * 4 + k) * 3,
      p[2] + Math.sin(w * t * 2 + k) * 5,
    ]),
  ];
  for (let i = 0; i < allPulsePositions.length; i++) {
    const bp = allPulsePositions[i];
    const worldBase = [bp[0] + flagPos[0], bp[1] + flagPos[1], bp[2] + flagPos[2]];
    const tgt = targets[i % 2 === 0 ? 1 : 2].pos;
    // Slews gently between forward cruise and target during barrage
    const aimBlend = smoothstep(41.5, 43.2, t) * (1.0 - smoothstep(52.0, 56.0, t));
    const aimDir = v3Norm(v3Lerp([0, 0, 1], v3Norm(v3Sub(tgt, worldBase)), aimBlend));
    const mat = m4FromDir(worldBase, aimDir, 0);
    pulseTurretTransforms.push(mat);
    pulseMuzzles.push([
      worldBase[0] + aimDir[0] * 25,
      worldBase[1] + aimDir[1] * 25 + 4,
      worldBase[2] + aimDir[2] * 25,
      aimDir,
    ]);
  }

  // 9. CIWS Turrets (18 guards x 4 = 72)
  const ciwsTransforms = [];
  const ciwsMuzzles = [];
  for (let gi = 0; gi < guards.length; gi++) {
    const gp = guards[gi].pos;
    for (let ci = 0; ci < models.guard.ciwsMounts.length; ci++) {
      const mOff = models.guard.ciwsMounts[ci];
      const worldBase = [gp[0] + mOff[0], gp[1] + mOff[1] + 3, gp[2] + mOff[2]];
      const aimBlend = gi < 6 ? smoothstep(44.2, 45.6, t) * (1.0 - smoothstep(54.2, 57.5, t)) : 0;
      const tgt = targets[(gi + ci) % 2 === 0 ? 2 : 4].pos;
      const aimDir = v3Norm(v3Lerp([0, 0, 1], v3Norm(v3Sub(tgt, worldBase)), aimBlend));
      ciwsTransforms.push(m4FromDir(worldBase, aimDir, 0));
      ciwsMuzzles.push({ pos: [worldBase[0] + aimDir[0] * 17, worldBase[1] + aimDir[1] * 17 + 3, worldBase[2] + aimDir[2] * 17], dir: aimDir });
    }
  }

  // 10. Active Weapons VFX & Projectiles (Beams, Bolts, CIWS Tracers, Missiles, Impact Flashes)
  const vfxInstances = []; // { mat, color: [r,g,b,a], param: [kind, phase, seed, soft] }
  const activeMissiles = []; // { mat }
  const dynamicLights = []; // { pos: [x,y,z], rad, col: [r,g,b], intensity }

  // A) Flagship Spinal Main Beam + Muzzle Charge + Impact Flare
  const muzzlePos = [flagPos[0], flagPos[1] + 35, flagPos[2] + 518];
  if (cannonCharge > 0.01) {
    const orbScale = 6 + cannonCharge * 18 + Math.sin(t * 24) * 1.5;
    vfxInstances.push({
      mat: m4FromTRS(muzzlePos, 0, 0, 0, orbScale),
      color: [0.45, 0.96, 1.35, cannonCharge * 1.2],
      param: [3, 0.45, 0.1, 1],
    });
    dynamicLights.push({ pos: muzzlePos, rad: 380, col: [0.35, 0.92, 1.0], intensity: cannonCharge * 3.2 });
  }
  if (beamCore > 0.01) {
    const t0Pos = targets[0].pos;
    const beamVec = v3Sub(t0Pos, muzzlePos);
    const beamLen = Math.hypot(beamVec[0], beamVec[1], beamVec[2]);
    const beamDir = [beamVec[0] / beamLen, beamVec[1] / beamLen, beamVec[2] / beamLen];
    // Detach tail smoothly at end of shot (47.0..47.45)
    const tailCut = smoothstep(47.0, 47.45, t);
    const startPt = v3Add(muzzlePos, v3Scale(beamDir, tailCut * beamLen * 0.88));
    const curLen = beamLen * (1 - tailCut * 0.88);
    const bWidth = (10.5 + 3.2 * Math.sin(t * 19.0)) * Math.sqrt(beamCore);

    vfxInstances.push({
      mat: m4FromDir(startPt, beamDir, 0, [bWidth, bWidth, curLen]),
      color: [0.38, 0.94, 1.30, beamCore * 1.35],
      param: [0, 0, 0.2, 1],
    });
    // Impact shock flash at Target 0
    const hitPulse = smoothstep(42.5, 43.3, t) * (1.0 - smoothstep(47.1, 48.2, t));
    if (hitPulse > 0.01) {
      vfxInstances.push({
        mat: m4FromTRS(t0Pos, 0, 0, 0, 52 * hitPulse + 14),
        color: [0.65, 0.98, 1.35, hitPulse * 1.2],
        param: [3, (t * 2.5) % 1, 0.5, 1],
      });
      dynamicLights.push({ pos: t0Pos, rad: 340, col: [0.6, 0.95, 1.0], intensity: hitPulse * 3.8 });
    }
  }

  // B) Pulse Turret Bolts
  for (let i = 0; i < PULSE_SHOTS.length; i++) {
    const sh = PULSE_SHOTS[i];
    const muz = pulseMuzzles[sh.tIdx];
    // Brief muzzle flash
    const mFlash = pulseWindow(t, sh.fireT - 0.08, sh.fireT + 0.16, 0.05, 0.10);
    if (mFlash > 0.02) {
      vfxInstances.push({
        mat: m4FromTRS(muz, 0, 0, 0, 8 * mFlash + 2),
        color: [0.45, 0.95, 1.3, mFlash * 1.1],
        param: [3, 0.2, i * 0.13, 1],
      });
    }
    const u = (t - sh.fireT) / sh.flightDur;
    if (u >= 0 && u <= 1.0) {
      const tgtPos = v3Add(targets[sh.targetIdx].pos, sh.hitOff);
      const boltVec = v3Sub(tgtPos, muz);
      const boltDir = v3Norm(boltVec);
      const bPos = v3Lerp(muz, tgtPos, u);
      const bTail = v3Sub(bPos, v3Scale(boltDir, 42));
      vfxInstances.push({
        mat: m4FromDir(bTail, boltDir, 0, [4.5, 4.5, 46]),
        color: [0.45, 0.96, 1.35, 1.3],
        param: [2, u, i * 0.07, 1],
      });
    }
    // Impact spark flash on target surface
    const imp = pulseWindow(t, sh.fireT + sh.flightDur - 0.04, sh.fireT + sh.flightDur + 0.28, 0.04, 0.20);
    if (imp > 0.02) {
      const tgtPos = v3Add(targets[sh.targetIdx].pos, sh.hitOff);
      vfxInstances.push({
        mat: m4FromTRS(tgtPos, 0, 0, 0, 16 * imp + 5),
        color: [0.75, 0.95, 1.3, imp],
        param: [3, imp, i * 0.19, 1],
      });
    }
  }

  // C) Guard CIWS Rapid Tracers
  for (let i = 0; i < CIWS_BURSTS.length; i++) {
    const b = CIWS_BURSTS[i];
    const mInfo = ciwsMuzzles[b.gIdx * 4 + b.cIdx];
    const mFlash = pulseWindow(t, b.fireT - 0.03, b.fireT + 0.09, 0.02, 0.06);
    if (mFlash > 0.02) {
      vfxInstances.push({
        mat: m4FromTRS(mInfo.pos, 0, 0, 0, 5.0 * mFlash + 1.5),
        color: [1.3, 0.78, 0.32, mFlash],
        param: [3, 0.15, i * 0.1, 1],
      });
    }
    const u = (t - b.fireT) / b.flightDur;
    if (u >= 0 && u <= 1.0) {
      const tgtPos = v3Add(targets[b.targetIdx].pos, b.hitOff);
      const tDir = v3Norm(v3Sub(tgtPos, mInfo.pos));
      const pNow = v3Lerp(mInfo.pos, tgtPos, u);
      const pTail = v3Sub(pNow, v3Scale(tDir, 28));
      vfxInstances.push({
        mat: m4FromDir(pTail, tDir, 0, [2.2, 2.2, 28]),
        color: [1.35, 0.82, 0.34, 1.25],
        param: [2, u, i * 0.11, 1],
      });
    }
  }

  // D) Vanguard Missiles (Physical voxel missiles + curving glowing trails + delayed impacts)
  for (let i = 0; i < MISSILE_SPECS.length; i++) {
    const ms = MISSILE_SPECS[i];
    if (t < ms.launchT || t > ms.impactT + 2.2) continue;

    const vgPos = vanguards[ms.vIdx].pos;
    const startPos = [vgPos[0] + ms.slotPos[0], vgPos[1] + ms.slotPos[1], vgPos[2] + ms.slotPos[2]];
    const tgtPos = v3Add(targets[ms.targetIdx].pos, ms.hitOff);

    // Curved cubic Bezier trajectory after cold vertical lift
    const p0 = startPos;
    const p1 = [startPos[0] + ms.arcSide * 0.35, startPos[1] + ms.arcLift * 0.85, startPos[2] + 90];
    const p2 = [lerp(startPos[0], tgtPos[0], 0.65) + ms.arcSide, lerp(startPos[1], tgtPos[1], 0.5) + ms.arcLift, lerp(startPos[2], tgtPos[2], 0.68)];
    const p3 = tgtPos;

    const evalBez = (u) => {
      const iu = 1 - u;
      const a = iu * iu * iu, b = 3 * iu * iu * u, c = 3 * iu * u * u, d = u * u * u;
      return [
        a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
        a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
        a * p0[2] + b * p1[2] + c * p2[2] + d * p3[2],
      ];
    };

    const elapsed = t - ms.launchT;
    if (t <= ms.impactT) {
      // Cold drift for first 0.35s, then accelerating along curve
      const rawU = elapsed / ms.flightDur;
      const u = rawU < 0.12 ? rawU * 0.45 : 0.054 + 0.946 * Math.pow((rawU - 0.12) / 0.88, 1.35);
      const pos = evalBez(u);
      const posNext = evalBez(Math.min(1, u + 0.02));
      const dir = v3Norm(v3Sub(posNext, pos));
      activeMissiles.push({ mat: m4FromDir(pos, dir, elapsed * 3.0) });

      // Ignite luminous amber tail & segmented curved ribbon once clear of rack (elapsed > 0.32s)
      if (elapsed > 0.32) {
        const segs = 5;
        const uTailStart = Math.max(0.05, u - 0.24);
        for (let s = 0; s < segs; s++) {
          const ua = lerp(uTailStart, u, s / segs);
          const ub = lerp(uTailStart, u, (s + 1) / segs);
          const pa = evalBez(ua), pb = evalBez(ub);
          const segVec = v3Sub(pb, pa);
          const segLen = Math.hypot(segVec[0], segVec[1], segVec[2]);
          if (segLen > 0.5) {
            const fade = (s + 1) / segs;
            vfxInstances.push({
              mat: m4FromDir(pa, [segVec[0] / segLen, segVec[1] / segLen, segVec[2] / segLen], 0, [1.8 + fade * 1.4, 1.8 + fade * 1.4, segLen]),
              color: [1.35, 0.72 + fade * 0.25, 0.22, 0.85 * fade],
              param: [2, fade, i * 0.05, 1],
            });
          }
        }
      }
    } else {
      // Lingering curved smoke/plasma trail dissolving after impact + impact flash
      const post = (t - ms.impactT) / 2.2;
      const impFlash = Math.max(0, 1.0 - post * 3.2);
      if (impFlash > 0.01) {
        vfxInstances.push({
          mat: m4FromTRS(tgtPos, 0, 0, 0, 26 * (1 - impFlash * 0.4) + 8),
          color: [1.4, 0.86, 0.36, impFlash * 1.15],
          param: [3, 1.0 - impFlash, i * 0.21, 1],
        });
      }
      // Fade lingering trail segments
      const fadeTrail = Math.max(0, 1.0 - post);
      if (fadeTrail > 0.05) {
        const segs = 4;
        for (let s = 0; s < segs; s++) {
          const ua = lerp(0.70, 0.99, s / segs);
          const ub = lerp(0.70, 0.99, (s + 1) / segs);
          const pa = evalBez(ua), pb = evalBez(ub);
          const segVec = v3Sub(pb, pa);
          const segLen = Math.hypot(segVec[0], segVec[1], segVec[2]);
          if (segLen > 0.5) {
            vfxInstances.push({
              mat: m4FromDir(pa, [segVec[0] / segLen, segVec[1] / segLen, segVec[2] / segLen], 0, [2.2, 2.2, segLen]),
              color: [0.95, 0.56, 0.25, fadeTrail * 0.42 * ((s + 1) / segs)],
              param: [2, 0.5, i * 0.05, 1],
            });
          }
        }
      }
    }
  }

  // E) Thruster Plumes (Flagship 10 nozzles + 18x2 Guard nozzles + 18x4 Vanguard nozzles + Flying Crafts)
  const addPlume = (pos, dir, r, len, alphaBoost = 1.0, seed = 0) => {
    vfxInstances.push({
      mat: m4FromDir(pos, dir, 0, [r, r, len]),
      color: [0.35 + boost * 0.25, 0.92, 1.35, 0.78 * alphaBoost],
      param: [1, boost, seed, 1],
    });
  };

  // Flagship 6 main + 4 aux stern plumes
  const fPlumeLen = 145 * engineBoost;
  const fAuxLen = 75 * engineBoost;
  const flagMainNoz = [
    [-32, 20, -568], [32, 20, -568],
    [-32, -22, -568], [32, -22, -568],
    [-78, 0, -554], [78, 0, -554],
  ];
  for (let i = 0; i < flagMainNoz.length; i++) {
    const n = flagMainNoz[i];
    addPlume([flagPos[0] + n[0], flagPos[1] + n[1], flagPos[2] + n[2]], [0, 0, -1], 16 + boost * 5, fPlumeLen, 1.05, i * 0.7);
  }
  const flagAuxNoz = [[-112, 14, -520], [112, 14, -520], [-112, -14, -520], [112, -14, -520]];
  for (let i = 0; i < flagAuxNoz.length; i++) {
    const n = flagAuxNoz[i];
    addPlume([flagPos[0] + n[0], flagPos[1] + n[1], flagPos[2] + n[2]], [0, 0, -1], 8 + boost * 3, fAuxLen, 0.9, i * 1.1);
  }

  for (let i = 0; i < guards.length; i++) {
    const gp = guards[i].pos;
    addPlume([gp[0] - 15, gp[1], gp[2] - 102], [0, 0, -1], 8 + boost * 2.5, 52 * engineBoost, 0.85, i * 0.4);
    addPlume([gp[0] + 15, gp[1], gp[2] - 102], [0, 0, -1], 8 + boost * 2.5, 52 * engineBoost, 0.85, i * 0.4 + 0.2);
  }
  for (let i = 0; i < vanguards.length; i++) {
    const vp = vanguards[i].pos;
    for (const [ox, oy] of [[-13, 4], [13, 4], [-13, -5], [13, -5]]) {
      addPlume([vp[0] + ox, vp[1] + oy, vp[2] - 112], [0, 0, -1], 5 + boost * 1.8, 44 * engineBoost, 0.75, i * 0.3);
    }
  }

  // F) Space Dust Streaks wrapping deterministically via travelDist (period = L_DUST = 640)
  // Only render dust outside closed interior rooms so dust doesn't clip across Bridge consoles!
  const insideInterior = showAtrium || showBridge || showCorridor;
  if (!insideInterior) {
    const dustRng = mulberry32(8192);
    const streakLen = 10 + boost * 48;
    for (let i = 0; i < 95; i++) {
      const dx = (dustRng() - 0.5) * 1400;
      const dy = (dustRng() - 0.5) * 520;
      const z0 = dustRng() * L_DUST;
      const zRel = (((z0 - travelDist) % L_DUST) + L_DUST) % L_DUST;
      // Place dust box centered around camera's Z window [-320, +320]
      const zWorld = Math.round((cam.pos[2] - 320) / L_DUST) * L_DUST + zRel;
      // Keep dust cleanly outside flagship hull box
      if (Math.abs(dx) < 175 && Math.abs(dy) < 155 && zWorld > -580 && zWorld < 580) continue;
      vfxInstances.push({
        mat: m4FromDir([dx, dy, zWorld], [0, 0, -1], 0, [0.45, 0.45, streakLen]),
        color: [0.65, 0.88, 1.15, 0.38 + boost * 0.38],
        param: [4, boost, i * 0.1, 1],
      });
    }
  }

  // G) Dynamic Event Lights (up to 8 lights passed to Voxel Shader!)
  // Add interior lights when inside interiors, or engine overdrive / missile / shield lights outside
  if (showAtrium) {
    const breath = 0.75 + 0.45 * Math.sin(t * 2.4);
    dynamicLights.push({ pos: [0, 0, -285], rad: 280, col: [0.30, 0.92, 1.0], intensity: 2.2 * breath });
  }
  if (showBridge) {
    dynamicLights.push({ pos: [0, 74, -86], rad: 110, col: [0.32, 0.90, 1.0], intensity: 1.5 });
  }
  if (showHangar) {
    dynamicLights.push({ pos: [98, 6, 40], rad: 180, col: [0.35, 0.86, 1.0], intensity: 1.3 });
    dynamicLights.push({ pos: [98, 8, -100], rad: 150, col: [1.0, 0.72, 0.35], intensity: 0.9 });
  }
  if (showCorridor) {
    dynamicLights.push({ pos: [0, 12, cam.pos[2] + 55], rad: 160, col: [0.32, 0.92, 1.0], intensity: 1.7 });
  }
  // Aft engine overdrive light illuminating stern cowlings & nearby escorts
  dynamicLights.push({ pos: [0, 0, -610], rad: 340, col: [0.35, 0.92, 1.0], intensity: 1.1 + boost * 2.1 });
  // Target #3 missile burst glow
  const misImpactGlow = pulseWindow(t, 50.8, 57.8, 0.6, 2.2);
  if (misImpactGlow > 0.01) {
    dynamicLights.push({ pos: targets[3].pos, rad: 320, col: [1.0, 0.65, 0.28], intensity: misImpactGlow * 3.0 });
  }

  // 11. Interior Dynamic Animations (Core rings, Bridge holo fleet, Corridor clamps & blocks)
  const coreBreath = 0.75 + 0.45 * Math.sin(t * 2.4);
  const atriumRings = [
    m4FromTRS([0, -48, -285], t * 0.55, Math.sin(t * 0.6) * 0.08, 0),
    m4FromTRS([0, 0, -285],   -t * 0.72, 0, Math.cos(t * 0.5) * 0.10),
    m4FromTRS([0, 48, -285],  t * 0.48, -Math.sin(t * 0.4) * 0.07, 0),
  ];

  // Corridor advancing energy blocks (2 rails x 12 blocks cycling cleanly) & reciprocating clamps
  const corridorBlocks = [];
  const corridorClamps = [];
  if (showCorridor) {
    for (let b = 0; b < 12; b++) {
      const zCycle = (((b / 12) * 330 + t * 48) % 330) - 20;
      corridorBlocks.push(m4FromTRS([0, -10, zCycle], 0, 0, 0));
      corridorBlocks.push(m4FromTRS([0, 26, (zCycle + 165) % 330 - 20], 0, 0, 0));
    }
    for (let c = 0; c < 7; c++) {
      const bz = 10 + c * 42;
      const stroke = Math.sin(t * 2.2 + c * 0.75) * 4.5;
      corridorClamps.push(m4FromTRS([19 + stroke, 8, bz], 0, 0, 0));
      corridorClamps.push(m4FromTRS([-19 - stroke, 8, bz], Math.PI, 0, 0));
    }
  }

  // Bridge tactical holo projection dots (spinning & drifting slightly over table)
  const holoBlips = [];
  if (showBridge) {
    const tc = models.interiors.bridge.tableCenter;
    holoBlips.push({ mat: m4FromTRS(tc, 0, 0, 0, 1.0), isFlag: true });
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + t * 0.28;
      const rad = 6 + (i % 3) * 3.5;
      const bp = [tc[0] + Math.cos(ang) * rad, tc[1] + ((i % 5) - 2) * 1.1, tc[2] + Math.sin(ang) * rad];
      holoBlips.push({ mat: m4FromTRS(bp, 0, 0, 0, 1.0), isFlag: false });
    }
  }

  // 12. Asteroid Chunk Transforms + Splinter Debris Particles + Background Rocks
  const asteroidChunkDraws = [];
  const splinterDraws = [];
  const bgRockDraws = [];

  for (let ai = 0; ai < models.asteroids.targets.length; ai++) {
    const tgtSpec = models.asteroids.targets[ai];
    const tInfo = targets[ai];
    const dtHit = Math.max(0, t - tInfo.hitT);

    for (let ci = 0; ci < tgtSpec.chunks.length; ci++) {
      const ch = tgtSpec.chunks[ci];
      const sepSpeed = ch.isBig ? 10.5 : 22.0;
      const sepDist = dtHit > 0 ? Math.pow(dtHit, 0.85) * sepSpeed * tInfo.maxCrack : 0;
      const pos = [
        tInfo.pos[0] + ch.centroid[0] + ch.outDir[0] * sepDist,
        tInfo.pos[1] + ch.centroid[1] + ch.outDir[1] * sepDist,
        tInfo.pos[2] + ch.centroid[2] + ch.outDir[2] * sepDist - dtHit * 6.0,
      ];
      const ang = dtHit * ch.spinSpeed;
      const mat = m4FromTRS(
        pos,
        ang * ch.spinAxis[0],
        ang * ch.spinAxis[1],
        ang * ch.spinAxis[2]
      );
      asteroidChunkDraws.push({
        ai, ci, mat,
        emberGlow: tInfo.emberGlow,
      });
    }

    // Emit flying 1-3 voxel splinters when struck!
    if (dtHit > 0 && dtHit < 22.0) {
      const spRng = mulberry32(5500 + ai * 193);
      for (let s = 0; s < 18; s++) {
        const dx = spRng() - 0.5, dy = spRng() - 0.5, dz = spRng() - 0.5;
        const dL = Math.hypot(dx, dy, dz) || 1;
        const spd = 28 + spRng() * 48;
        const sDist = dtHit * spd;
        const spPos = [
          tInfo.pos[0] + (dx / dL) * (15 + sDist),
          tInfo.pos[1] + (dy / dL) * (15 + sDist),
          tInfo.pos[2] + (dz / dL) * (15 + sDist) - dtHit * 10,
        ];
        const rot = dtHit * (2.5 + spRng() * 4.0);
        splinterDraws.push({
          modelIdx: s % models.asteroids.splinters.length,
          mat: m4FromTRS(spPos, rot, rot * 0.7, rot * 1.3),
          emberGlow: Math.max(0, tInfo.emberGlow * (1 - dtHit * 0.12)),
        });
      }
    }
  }

  // Intact background rocks in Cluster A + Incoming Cluster B on horizon!
  for (let i = 0; i < BG_ROCK_OFFSETS.length; i++) {
    const off = BG_ROCK_OFFSETS[i];
    bgRockDraws.push({
      modelIdx: i % models.asteroids.bgRocks.length,
      mat: m4FromTRS(
        [clusterOrigin[0] + off[0], clusterOrigin[1] + off[1], clusterOrigin[2] + off[2]],
        i * 0.9, i * 0.4, 0
      ),
    });
    if (nextClusterZ !== null) {
      bgRockDraws.push({
        modelIdx: i % models.asteroids.bgRocks.length,
        mat: m4FromTRS(
          [clusterOrigin[0] + off[0], clusterOrigin[1] + off[1], nextClusterZ + off[2]],
          i * 0.9, i * 0.4, 0
        ),
      });
    }
  }
  if (nextClusterZ !== null) {
    // Render intact hero silhouettes of Next Cluster B far ahead on horizon
    for (let ai = 0; ai < TARGET_OFFSETS.length; ai++) {
      const off = TARGET_OFFSETS[ai];
      bgRockDraws.push({
        modelIdx: ai % models.asteroids.bgRocks.length,
        mat: m4FromTRS(
          [clusterOrigin[0] + off[0], clusterOrigin[1] + off[1], nextClusterZ + off[2]],
          ai * 1.2, 0.3, 0
        ),
      });
    }
  }

  return {
    t,
    boost,
    cam,
    flagPos,
    flagMat,
    flagShield,
    coilEmissives,
    guards,
    vanguards,
    flyingCrafts,
    pulseTurretTransforms,
    ciwsTransforms,
    activeMissiles,
    vfxInstances,
    dynamicLights,
    showHangar,
    showAtrium,
    showBridge,
    showCorridor,
    coreBreath,
    atriumRings,
    corridorBlocks,
    corridorClamps,
    holoBlips,
    asteroidChunkDraws,
    splinterDraws,
    bgRockDraws,
  };
}
