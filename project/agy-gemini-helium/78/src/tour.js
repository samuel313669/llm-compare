// 14-shot 56-second cinematic camera tour & deterministic occasional ambient events (§14.2 & §14.3)

import { lerp, v3, clamp, smootherstep } from './math.js';

export const TOUR_DURATION = 56.0;

// 14 purposefully paced shots hitting every required group of prompt §14.3:
// Steady primary motion inside each shot, already moving on frame 0, alternating scales & directions.
const SHOTS = [
  // 1. Opening Panorama rise emerging directly from swirling cloud sea (already moving!)
  {
    dur: 5.0, fov: 46,
    eye0: [12, -26, 206], eye1: [24, 34, 184],
    tgt0: [0, -14, -4],   tgt1: [0, 6, -4],
  },
  // 2. Underbelly vertical climb: bottom crystals -> anchor chains -> Guardian Statue niche
  {
    dur: 4.5, fov: 46,
    eye0: [16, -48, 62],  eye1: [12, -11, 56],
    tgt0: [0, -42, 4],    tgt1: [0, -13, 24],
  },
  // 3. Through Main Gate rising toward Market Square colorful awnings & fountain
  {
    dur: 3.8, fov: 45,
    eye0: [0, 6.2, 52],   eye1: [-20, 12.2, 29],
    tgt0: [0, 6.2, 16],   tgt1: [-12, 3.8, 17],
  },
  // 4. Lateral glide past Academy Cloister lawn & Lower Town Clock Tower
  {
    dur: 3.2, fov: 44,
    eye0: [35, 17, 30],   eye1: [39, 20, 2],
    tgt0: [14, 10, 11],   tgt1: [18, 16, 4],
  },
  // 5. Ascending Grand Ceremonial Stairs past statues toward Cathedral Portal & Rose Window
  {
    dur: 4.5, fov: 44,
    eye0: [0, 12, 36],    eye1: [0, 23, 18.5],
    tgt0: [0, 19, 4],     tgt1: [0, 26.5, 5.5],
  },
  // 6. Close-up climbing golden ribs of Main Dome up Spire to glowing Crystal Orb & interlocking rings!
  {
    dur: 4.0, fov: 44,
    eye0: [18, 43, 18],   eye1: [14, 59.5, 19.5],
    tgt0: [0, 44, -2.5],  tgt1: [0, 57.5, -2.5],
  },
  // 7. Waterworks part 1: Waterwheel spinning paddles -> down the Stone Arch Aqueduct
  {
    dur: 4.0, fov: 46,
    eye0: [24, 30, -82],  eye1: [-18, 28, -44],
    tgt0: [6, 25, -75],   tgt1: [0, 20, -34],
  },
  // 8. Waterworks part 2: Terraced cascades -> cliff-edge waterfall plunge into billowing mist
  {
    dur: 3.8, fov: 46,
    eye0: [-34, 18, -28], eye1: [-46, -14, 52],
    tgt0: [-14, 6, -14],  tgt1: [-24, -18, 24],
  },
  // 9. Airship Port: wooden pier, hoisting crane & swaying moored Airship
  {
    dur: 4.2, fov: 45,
    eye0: [-108, 16, 62], eye1: [-88, 24, 84],
    tgt0: [-70, 10, 42],  tgt1: [-64, 9, 36],
  },
  // 10. Suspension Bridge sweep toward Bell Tower (bell tolls & startled birds rise!)
  {
    dur: 3.8, fov: 45,
    eye0: [38, 10, -24],  eye1: [86, 24, -14],
    tgt0: [64, 12, -37],  tgt1: [66, 17, -38],
  },
  // 11. Monastery Cloister & stepped contour Vineyard terraces
  {
    dur: 3.4, fov: 45,
    eye0: [-104, 16, -24], eye1: [-86, 14, -64],
    tgt0: [-68, 3, -39],   tgt1: [-66, 3, -38],
  },
  // 12. Ruins Temple & collapsed stone bridge with temporary wooden planks
  {
    dur: 3.4, fov: 45,
    eye0: [92, 10, 62],   eye1: [48, 8, 56],
    tgt0: [66, -1, 35],   tgt1: [48, -2, 26],
  },
  // 13. Outer Ring Road & Lighthouse sweeping beam across the clouds
  {
    dur: 3.8, fov: 47,
    eye0: [82, 12, 118],  eye1: [-24, 18, 134],
    tgt0: [48, -1, 86],   tgt1: [-8, -2, 92],
  },
  // 14. Grand Finale Pullback (slowing gracefully to rest on the iconic hero Panorama!)
  {
    dur: 4.6, fov: 45,
    eye0: [-56, 36, 152], eye1: [14, 48, 186],
    tgt0: [0, 12, -2],    tgt1: [0, 3, -4],
    easeOut: true,
  },
];

export function evaluateTourCamera(tSec) {
  const t = clamp(tSec, 0, TOUR_DURATION);
  let acc = 0;
  for (let i = 0; i < SHOTS.length; i++) {
    const s = SHOTS[i];
    if (t <= acc + s.dur || i === SHOTS.length - 1) {
      let u = clamp((t - acc) / s.dur, 0, 1);
      if (s.easeOut) {
        u = 1.0 - Math.pow(1.0 - u, 2.2);
      } else if (i === 0) {
        u = lerp(u, smootherstep(0, 1, u), 0.28);
      }
      return {
        eye: v3.lerp(s.eye0, s.eye1, u),
        target: v3.lerp(s.tgt0, s.tgt1, u),
        fov: s.fov,
        shotIndex: i,
      };
    }
    acc += s.dur;
  }
  const last = SHOTS[SHOTS.length - 1];
  return { eye: last.eye1.slice(), target: last.tgt1.slice(), fov: last.fov, shotIndex: SHOTS.length - 1 };
}

// Single-at-a-time occasional environmental events (§14.2) driven deterministically by time!
export function evaluateEvents(tSec) {
  const cycle = ((tSec % 48.0) + 48.0) % 48.0;
  // Event windows (never overlap — at most ONE noticeable event at once!):
  // 1) [2.0..14.0]: Crane lifts/swings crate at Airship Port
  // 2) [36.0..41.5]: Bell Tower tolls (aligned near Shot 10!) & nearby birds scatter upward!
  // 3) [18.0..28.0]: Traveling wind gust wave sweeps banners sequentially across whole citadel!

  let bellAngle = 0;
  let birdPanic = 0;
  if (cycle >= 36.0 && cycle <= 41.5) {
    const p = (cycle - 36.0) / 5.5;
    const env = Math.sin(p * Math.PI);
    bellAngle = Math.sin(p * Math.PI * 6.5) * 0.42 * env;
    birdPanic = env;
  }

  let craneYaw = -0.3;
  let craneDrop = 0.0;
  if (cycle >= 2.0 && cycle <= 14.0) {
    const p = (cycle - 2.0) / 12.0;
    craneYaw = -0.3 + Math.sin(p * Math.PI * 2.0) * 0.65;
    craneDrop = Math.sin(p * Math.PI) * 1.9;
  }

  let gustStrength = 0;
  let gustCenter = [0, 0];
  if (cycle >= 18.0 && cycle <= 28.0) {
    const p = (cycle - 18.0) / 10.0;
    gustStrength = Math.sin(p * Math.PI) * 1.35;
    gustCenter = [lerp(-110, 110, p), lerp(30, -30, p)];
  }

  return { bellAngle, birdPanic, craneYaw, craneDrop, gustStrength, gustCenter };
}
