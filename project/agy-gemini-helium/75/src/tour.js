import { lerp, vec3Lerp, clamp } from './math.js';
import { GLOBE_POS, STUDIO_Y, TERRACE_Y, POND_X, POND_Z, TORII_X } from './world/diorama.js';

/**
 * Built-in ~90s cinematic 'tour' with 14 steady continuous-motion shots covering every required
 * area from docs/plan.md Section 13.8. Zero static openings, hard cuts mid-motion.
 */
const SHOTS = [
  // 1. Opening wide pull-in (already moving!) showing full diorama, slanting sun, god rays & falling leaves
  { dur: 7.0, e0: [12.5, 13.0, 26.5], e1: [9.0, 10.6, 22.8], t0: [0.0, 1.4, 0.2], t1: [0.2, 1.5, 0.0], fov: 38 },
  // 2. Half-orbit rear sweep showing cedar grove, bamboo grove & misty forest backdrop
  { dur: 7.0, e0: [17.5, 9.2, -16.5], e1: [-15.5, 9.0, -16.2], t0: [0.8, 2.2, -2.5], t1: [-1.2, 2.2, -2.5], fov: 40 },
  // 3. Through grand torii up stone stairs past lanterns & spider lilies toward Honden
  { dur: 7.0, e0: [TORII_X, 2.0, 10.6], e1: [TORII_X, 3.85, -1.8], t0: [TORII_X, 2.2, -4.5], t1: [TORII_X, 3.2, -6.2], fov: 44 },
  // 4. Looking back from under torii across pond straight into glowing stargazing globe!
  { dur: 6.0, e0: [TORII_X - 0.1, 2.3, 6.2], e1: [TORII_X - 0.8, 2.15, 5.2], t0: [GLOBE_POS[0], GLOBE_POS[1], GLOBE_POS[2]], t1: [GLOBE_POS[0], GLOBE_POS[1], GLOBE_POS[2]], fov: 44 },
  // 5. Lateral glide past chozuya, ema rack, omikuji & mini Inari senbon torii
  { dur: 6.5, e0: [0.8, TERRACE_Y + 2.2, -0.8], e1: [6.5, TERRACE_Y + 2.1, -2.2], t0: [3.0, TERRACE_Y + 1.0, -5.2], t1: [7.6, TERRACE_Y + 0.85, -7.2], fov: 42 },
  // 6. Rise up the sacred ginkgo trunk from wall-gripping roots to golden canopy
  { dur: 6.0, e0: [2.8, 1.4, 1.6], e1: [3.1, 6.6, 1.8], t0: [-0.35, 1.8, -3.1], t1: [-0.35, 5.8, -3.3], fov: 44 },
  // 7. Follow brook past shishi-odoshi & red arched bridge into tart pond
  { dur: 6.5, e0: [3.2, 2.1, -1.2], e1: [2.6, 1.8, 4.1], t0: [1.5, 0.25, -0.8], t1: [0.4, 0.1, 4.8], fov: 42 },
  // 8. Karesansui concentric ripples, mossy boulders & red-felt bench with wagasa
  { dur: 6.0, e0: [-5.4, 3.6, 8.6], e1: [-2.6, 2.8, 1.6], t0: [-4.05, 0.1, 5.55], t1: [-0.35, 0.8, -1.48], fov: 42 },
  // 9. Enter garden gate past postbox, bike, stone well & bonsai/mum stand
  { dur: 6.0, e0: [-8.2, 2.8, 10.6], e1: [-6.8, 2.6, 4.1], t0: [-6.1, 0.8, 7.6], t1: [-3.15, 0.65, 1.65], fov: 44 },
  // 10. Fruit tart pond close sweep: scalloped crust, lime stepping stones, koi & cake server!
  { dur: 6.5, e0: [-3.4, 3.6, 11.4], e1: [4.2, 3.2, 10.6], t0: [POND_X, -0.1, POND_Z], t1: [POND_X + 0.8, -0.1, POND_Z + 0.2], fov: 42 },
  // 11. Sink along front cutaway showing jelly cross-section, soil strata, roots & swimming koi
  { dur: 6.0, e0: [-3.2, 0.6, 15.2], e1: [3.0, -0.6, 14.4], t0: [-0.1, -0.45, 8.6], t1: [0.1, -0.6, 8.6], fov: 40 },
  // 12. Glide over cutaway studio roof, trusses & skylight, then along engawa flower stall
  { dur: 6.5, e0: [-10.8, 6.2, -1.5], e1: [-2.0, 2.8, 3.4], t0: [-5.3, STUDIO_Y + 1.8, -3.9], t1: [-3.35, STUDIO_Y + 0.85, 0.05], fov: 42 },
  // 13. Enter open shoji doors past unfinished painting easel toward aligning stargazing globe!
  { dur: 7.0, e0: [-7.8, STUDIO_Y + 2.3, -1.1], e1: [-7.0, STUDIO_Y + 1.8, -3.3], t0: [-5.5, STUDIO_Y + 0.9, -3.3], t1: [GLOBE_POS[0], GLOBE_POS[1], GLOBE_POS[2]], fov: 42 },
  // 14. Quiet settling pullback from window framing pond & torii out to full golden diorama
  { dur: 7.0, e0: [-5.2, STUDIO_Y + 1.5, -2.0], e1: [8.8, 12.2, 23.6], t0: [2.2, 0.9, 6.2], t1: [0.0, 1.45, 0.2], fov: 39 },
];

export const TOUR_DURATION = SHOTS.reduce((s, sh) => s + sh.dur, 0); // 90.0s

export function sampleTourCamera(tSec) {
  let acc = 0;
  for (let i = 0; i < SHOTS.length; i++) {
    const sh = SHOTS[i];
    if (tSec <= acc + sh.dur || i === SHOTS.length - 1) {
      const u = clamp((tSec - acc) / sh.dur, 0, 1);
      // Last shot settles smoothly; middle shots run steady primary velocity!
      const s = i === SHOTS.length - 1 ? 1 - Math.pow(1 - u, 2.2) : u;
      return {
        eye: vec3Lerp(sh.e0, sh.e1, s),
        target: vec3Lerp(sh.t0, sh.t1, s),
        fov: sh.fov,
      };
    }
    acc += sh.dur;
  }
  const last = SHOTS[SHOTS.length - 1];
  return { eye: last.e1, target: last.t1, fov: last.fov };
}
