// Deterministic 56-second, 14-shot cinematic camera tour for window.videoExport ('tour').
// Every shot has ONE primary steady camera motion, cuts occur in motion (except finale resting hold),
// covers every required park group, and aligns with EventDirector showcase beats.

import { lerp, smoothstep, v3Lerp } from '../math.js';

export const TOUR_DURATION = 56.0;

const SHOTS = [
  // 1. Wide aerial arrival from SE bay over palm treeline
  { t0: 0.0, t1: 5.0, fov: 46, eval(u) {
    return { eye: v3Lerp([190, 82, 165], [108, 66, 152], u), target: v3Lerp([-10, 12, -22], [0, 10, -16], u) };
  }},
  // 2. Glide under grand entrance arch past choreographed fountain toward wave pool
  { t0: 5.0, t1: 9.0, fov: 50, eval(u) {
    return { eye: v3Lerp([0, 9.5, 132], [0, 9.0, 66], u), target: v3Lerp([0, 10.5, 40], [0, 9.5, -24], u) };
  }},
  // 3. Low skim forward across Super Wave Pool as wave train rushes toward beach
  { t0: 9.0, t1: 13.5, fov: 50, eval(u) {
    return { eye: v3Lerp([8, 6.2, 34], [-4, 5.2, 6], u), target: v3Lerp([0, 4.5, -20], [-2, 6.5, -48], u) };
  }},
  // 4. Lazy river drift tracking toward Waterfall Curtain & glowing Crystal Tunnel
  { t0: 13.5, t1: 17.5, fov: 50, eval(u) {
    return { eye: v3Lerp([-58, 6.8, -22], [-22, 5.8, -23.5], u), target: v3Lerp([-26, 4.2, -24], [8, 4.8, -24], u) };
  }},
  // 5. Close-up tracking Double Helix intertwined translucent tubes
  { t0: 17.5, t1: 21.0, fov: 48, eval(u) {
    return { eye: v3Lerp([-11, 34, -56], [-12, 17, -34], u), target: v3Lerp([-27, 26, -64], [-24, 12, -48], u) };
  }},
  // 6. Vertical Drop glass Launch Capsule countdown -> trapdoor plunge!
  { t0: 21.0, t1: 25.0, fov: 48, eval(u) {
    const dropU = smoothstep(0.28, 0.95, u);
    return { eye: v3Lerp([12, 43.5, -56], [15, 16.0, -34], dropU), target: v3Lerp([-2.5, 42.5, -73], [-2.5, 11.0, -52], dropU) };
  }},
  // 7. Vertical 360° translucent Loop side sweep
  { t0: 25.0, t1: 28.5, fov: 48, eval(u) {
    return { eye: v3Lerp([-34, 24, -40], [-30, 21, -60], u), target: [-15.8, 20.5, -50.0] };
  }},
  // 8. Extreme Zone: rising arc from Giant Funnel into spinning Space Bowl
  { t0: 28.5, t1: 32.5, fov: 48, eval(u) {
    return { eye: v3Lerp([-108, 17, -24], [-60, 29, -28], u), target: v3Lerp([-96, 12, -52], [-66, 12, -55], u) };
  }},
  // 9. Rainbow Racer 6-Lane downhill chase past finish rank lights
  { t0: 32.5, t1: 36.5, fov: 48, eval(u) {
    return { eye: v3Lerp([32, 34, -64], [32, 13, -24], u), target: v3Lerp([17, 22, -62], [17, 7, -38], u) };
  }},
  // 10. Water Coaster tracking jet-boosted hills sweeping East over Lazy River
  { t0: 36.5, t1: 40.5, fov: 48, eval(u) {
    return { eye: v3Lerp([166, 26, -42], [160, 19, 26], u), target: v3Lerp([128, 12, -32], [108, 8, 16], u) };
  }},
  // 11. Kids Splash Castle: Giant Tipping Bucket wobble, dump & deluge!
  { t0: 40.5, t1: 44.5, fov: 48, eval(u) {
    return { eye: v3Lerp([-74, 23, 108], [-64, 17, 98], u), target: [-90, 11.5, 83] };
  }},
  // 12. Lateral glide across Action Pool lilypads over to Surf Simulator wave
  { t0: 44.5, t1: 48.0, fov: 48, eval(u) {
    return { eye: v3Lerp([-74, 16, 46], [88, 16, 28], u), target: v3Lerp([-82, 5, 18], [92, 4, -2], u) };
  }},
  // 13. Elevated orbit around Slide Mountain showing drifting cloud shadows & layered towers
  { t0: 48.0, t1: 52.0, fov: 46, eval(u) {
    const ang = lerp(-0.55, 0.35, u);
    return { eye: [Math.sin(ang) * 195, 78, Math.cos(ang) * 175], target: [0, 15, -35] };
  }},
  // 14. Tower-top panoramic finale slowing gracefully to hold
  { t0: 52.0, t1: 56.0, fov: 48, eval(u) {
    const eased = 1 - Math.pow(1 - u, 2.2); // Gentle deceleration to graceful end rest
    return { eye: v3Lerp([-18, 62, -74], [-42, 76, -98], eased), target: v3Lerp([0, 6, 18], [8, 4, 12], eased) };
  }},
];

export function evaluateTourCamera(t) {
  const sec = Math.max(0, Math.min(TOUR_DURATION, t));
  for (const shot of SHOTS) {
    if (sec <= shot.t1) {
      const u = (sec - shot.t0) / Math.max(0.001, shot.t1 - shot.t0);
      const res = shot.eval(Math.max(0, Math.min(1, u)));
      return { eye: res.eye, target: res.target, fov: shot.fov };
    }
  }
  const last = SHOTS[SHOTS.length - 1];
  const res = last.eval(1);
  return { eye: res.eye, target: res.target, fov: last.fov };
}
