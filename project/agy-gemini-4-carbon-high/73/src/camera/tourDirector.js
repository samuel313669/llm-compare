import * as THREE from '../vendor/three.module.min.js';
import { clamp, smootherstep } from '../utils/math.js';

export const TOUR_DURATION = 60.0;

/**
 * 12-shot built-in anime cinematography sequence (~60s) showcasing the entire L-shaped harbor,
 * moored boats, bollard seagull takeoff, instrument cases & dripping umbrella + puddle reflection,
 * harbor cat under overturned sampan looking at lens, sequential sea-gust wave, wheelhouse interior,
 * co-op warehouse sunbeams & crates, waiting room floor-to-ceiling glass, underwater cutaway cross-section
 * & scattering fish school, breakwater lighthouse & tetrapod foam, and departing fishing boat with wake.
 */
const TOUR_SHOTS = [
  {
    // 1. Wide: High outer-harbor aerial push-in toward L-shaped quay, breakwater & sunshower
    t0: 0.0,
    t1: 5.5,
    fromPos: [24.5, 14.6, 24.0],
    toPos: [18.8, 10.2, 19.4],
    fromTarget: [-2.4, 1.4, -2.4],
    toTarget: [-2.8, 1.3, -1.8],
    fov: 42,
  },
  {
    // 2. Medium: Lateral dolly along quay gliding past moored white fishing boats, buoys & posterized reflections
    t0: 5.5,
    t1: 10.5,
    fromPos: [8.4, 4.1, 9.4],
    toPos: [7.5, 3.6, -4.6],
    fromTarget: [-2.2, 1.15, 3.8],
    toTarget: [-1.8, 1.15, -4.0],
    fov: 40,
  },
  {
    // 3. Close-up: Perched seagull on matte-black bollard -> gentle push-in -> gull flaps wings & flies off!
    t0: 10.5,
    t1: 15.2,
    fromPos: [2.35, 2.85, 13.05],
    toPos: [0.95, 2.40, 11.25],
    fromTarget: [-0.70, 1.86, 7.55],
    toTarget: [0.45, 2.85, 5.20],
    fov: 36,
  },
  {
    // 4. Medium: Two silver-grey instrument cases & rain-beaded transparent umbrella dripping beside reflective puddle
    t0: 15.2,
    t1: 20.0,
    fromPos: [-1.15, 2.38, 12.55],
    toPos: [0.45, 2.12, 11.65],
    fromTarget: [1.95, 1.48, 8.45],
    toTarget: [2.45, 1.48, 7.65],
    fov: 38,
  },
  {
    // 5. Close-up: Harbor cat sheltered beneath propped gunwale of overturned wooden sampan, lifting head to lens
    t0: 20.0,
    t1: 24.4,
    fromPos: [-5.85, 1.62, 9.45],
    toPos: [-6.35, 1.46, 9.85],
    fromTarget: [-7.95, 1.18, 11.18],
    toTarget: [-8.02, 1.18, 11.24],
    fov: 36,
  },
  {
    // 6. Medium: Sea gust arrives — harbor ripples, windsock, flags, drying nets & float strings sway sequentially
    t0: 24.4,
    t1: 29.6,
    fromPos: [-2.6, 3.35, 1.35],
    toPos: [-3.3, 3.45, -0.75],
    fromTarget: [-6.4, 2.55, -5.1],
    toTarget: [-6.7, 2.75, -6.5],
    fov: 42,
  },
  {
    // 7. Close-up: Unobstructed push-in onto wheelhouse helm, glowing radar & fishfinder, sea chart, thermos & raincoat
    t0: 29.6,
    t1: 34.6,
    fromPos: [-0.72, 1.68, -1.05],
    toPos: [-1.05, 1.46, -0.45],
    fromTarget: [-2.12, 0.96, 0.78],
    toTarget: [-2.15, 0.92, 0.82],
    fov: 38,
  },
  {
    // 8. Medium: Harbor street tracking past glowing vending machine & half-raised roller shutter into warehouse sunbeams
    t0: 34.6,
    t1: 39.6,
    fromPos: [-6.05, 2.68, 6.45],
    toPos: [-6.15, 2.55, 1.15],
    fromTarget: [-12.6, 2.48, 3.85],
    toTarget: [-12.6, 2.45, 2.85],
    fov: 42,
  },
  {
    // 9. Medium: Unobstructed lateral dolly right outside floor-to-ceiling waiting room glass (between net rack & glass!)
    t0: 39.6,
    t1: 44.5,
    fromPos: [-8.05, 2.48, -2.55],
    toPos: [-8.05, 2.48, -6.75],
    fromTarget: [-12.8, 2.32, -4.55],
    toTarget: [-12.8, 2.38, -5.85],
    fov: 45,
  },
  {
    // 10. Medium: Descending along square diorama cutaway side wall to inspect tidal seawall, seabed, tires & scattering fish
    t0: 44.5,
    t1: 49.5,
    fromPos: [22.6, 2.35, 9.15],
    toPos: [21.0, -1.35, 5.15],
    fromTarget: [13.8, -0.45, 6.25],
    toTarget: [14.2, -1.55, 3.85],
    fov: 40,
  },
  {
    // 11. Medium: Full red-and-white lighthouse from tetrapod foam base to cupola as Boat #4 rounds the breakwater tip
    t0: 49.5,
    t1: 54.0,
    fromPos: [13.2, 4.15, -4.45],
    toPos: [14.2, 4.45, -7.45],
    fromTarget: [5.15, 2.85, -9.75],
    toTarget: [5.65, 2.75, -10.15],
    fov: 42,
  },
  {
    // 12. Wide: Rising high with cruising white fishing boat & trailing white V-wake into panoramic sunshower finale
    t0: 54.0,
    t1: 60.0,
    fromPos: [15.4, 6.2, -1.6],
    toPos: [23.6, 13.9, 22.6],
    fromTarget: [4.2, 0.85, -5.8],
    toTarget: [-2.2, 1.30, -1.8],
    fov: 42,
  },
];

export class TourDirector {
  constructor() {
    this.duration = TOUR_DURATION;
    this._tmpPos = new THREE.Vector3();
    this._tmpTarget = new THREE.Vector3();
  }

  _findShot(t) {
    const clamped = clamp(t, 0, this.duration);
    for (let i = 0; i < TOUR_SHOTS.length; i++) {
      const s = TOUR_SHOTS[i];
      if (clamped >= s.t0 && (clamped < s.t1 || i === TOUR_SHOTS.length - 1)) {
        const u = smootherstep(0, 1, (clamped - s.t0) / Math.max(0.0001, s.t1 - s.t0));
        return { shot: s, u };
      }
    }
    return { shot: TOUR_SHOTS[TOUR_SHOTS.length - 1], u: 1 };
  }

  /**
   * Returns deterministic camera world position at time `t` (used by WorldDirector 1/60s proximity sub-stepper).
   */
  sampleCameraPosition(t) {
    const { shot, u } = this._findShot(t);
    return new THREE.Vector3(
      THREE.MathUtils.lerp(shot.fromPos[0], shot.toPos[0], u),
      THREE.MathUtils.lerp(shot.fromPos[1], shot.toPos[1], u),
      THREE.MathUtils.lerp(shot.fromPos[2], shot.toPos[2], u)
    );
  }

  /**
   * Applies deterministic tour camera pose & projection at time `t`.
   */
  applyToCamera(t, camera) {
    const { shot, u } = this._findShot(t);
    this._tmpPos.set(
      THREE.MathUtils.lerp(shot.fromPos[0], shot.toPos[0], u),
      THREE.MathUtils.lerp(shot.fromPos[1], shot.toPos[1], u),
      THREE.MathUtils.lerp(shot.fromPos[2], shot.toPos[2], u)
    );
    this._tmpTarget.set(
      THREE.MathUtils.lerp(shot.fromTarget[0], shot.toTarget[0], u),
      THREE.MathUtils.lerp(shot.fromTarget[1], shot.toTarget[1], u),
      THREE.MathUtils.lerp(shot.fromTarget[2], shot.toTarget[2], u)
    );

    camera.position.copy(this._tmpPos);
    camera.up.set(0, 1, 0);
    camera.lookAt(this._tmpTarget);
    if (Math.abs(camera.fov - shot.fov) > 0.001) {
      camera.fov = shot.fov;
      camera.updateProjectionMatrix();
    }
    camera.updateMatrixWorld(true);
  }
}
