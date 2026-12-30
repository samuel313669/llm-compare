import * as THREE from 'three';
import { LAYOUT, clamp, smootherstep } from '../scene/constants.js';

const SHOTS = [
  {
    // 1. Wide establishing push-in from outside port over L-quay, breakwater & sunshower
    start: 0.0,
    end: 6.5,
    pos0: [23.5, 16.5, 25.5],
    pos1: [17.5, 12.6, 19.2],
    tgt0: [-1.0, 0.9, -0.5],
    tgt1: [-0.8, 1.1, -0.7],
    fov0: 42,
    fov1: 40,
  },
  {
    // 2. Mid glide along quay & moored fishing boats + numbered buoys
    start: 6.5,
    end: 11.5,
    pos0: [6.4, 4.1, 11.6],
    pos1: [4.7, 3.6, 2.2],
    tgt0: [-1.4, 1.1, 4.2],
    tgt1: [1.0, 0.9, -1.7],
    fov0: 42,
    fov1: 42,
  },
  {
    // 3. Close-up: perched seagull on bollard takes off as lens approaches
    start: 11.5,
    end: 16.5,
    pos0: [-0.45, 2.55, 10.85],
    pos1: [-1.35, 2.5, 9.55],
    tgt0: [-2.65, 1.98, 8.5],
    tgt1: [0.35, 2.85, 6.8],
    fov0: 38,
    fov1: 40,
  },
  {
    // 4. Mid shot: silver instrument hard cases, leaning clear umbrella & puddle reflection
    start: 16.5,
    end: 21.5,
    pos0: [-6.45, 2.95, 9.45],
    pos1: [-5.75, 2.75, 8.55],
    tgt0: [-3.95, 1.5, 6.45],
    tgt1: [-3.75, 1.56, 6.15],
    fov0: 42,
    fov1: 40,
  },
  {
    // 5. Close-up: harbor cat emerging from overturned wooden sampan & looking up at camera
    start: 21.5,
    end: 26.5,
    pos0: [-2.15, 2.15, 10.75],
    pos1: [-2.65, 1.98, 10.45],
    tgt0: [-4.85, 1.05, 10.75],
    tgt1: [-4.85, 1.08, 10.55],
    fov0: 38,
    fov1: 36,
  },
  {
    // 6. Mid shot: sea gust sweeps shoreward through windsock, flags, drying net & float garlands
    start: 26.5,
    end: 31.5,
    pos0: [9.8, 4.35, -0.7],
    pos1: [6.4, 4.05, -1.7],
    tgt0: [2.4, 2.45, -6.5],
    tgt1: [1.6, 2.5, -6.8],
    fov0: 42,
    fov1: 42,
  },
  {
    // 7. Close-up: inside Boat 2 cockpit through open doorway & clear glass (helm, glowing radar/sonar, chart, thermos, raincoat, talisman)
    start: 31.5,
    end: 37.0,
    pos0: [0.56, 1.44, -0.45],
    pos1: [0.22, 1.32, 0.04],
    tgt0: [-0.36, 0.96, 1.48],
    tgt1: [-0.36, 0.95, 1.52],
    fov0: 40,
    fov1: 38,
  },
  {
    // 8. Mid shot: Co-op Warehouse interior through half-raised rolling shutter (golden sunbeams, caustics, crates, blackboard)
    start: 37.0,
    end: 42.5,
    pos0: [-4.4, 2.55, 1.45],
    pos1: [-6.15, 2.45, 1.65],
    tgt0: [-11.8, 2.75, 1.7],
    tgt1: [-12.2, 2.8, 1.65],
    fov0: 42,
    fov1: 40,
  },
  {
    // 9. Mid track: Ferry Waiting Room through floor-to-ceiling glass (benches, timetable, radio, kettle, pothos, tilted clock)
    start: 42.5,
    end: 47.0,
    pos0: [-5.4, 2.75, -3.15],
    pos1: [-5.75, 2.68, -6.45],
    tgt0: [-11.2, 2.65, -4.8],
    tgt1: [-11.4, 2.7, -5.85],
    fov0: 42,
    fov1: 40,
  },
  {
    // 10. Mid shot: drop down alongside cutaway wall & underwater cross-section (tires, anchor, gravel, seawall & fish school)
    start: 47.0,
    end: 52.0,
    pos0: [6.4, 0.4, 22.8],
    pos1: [5.1, -0.58, 20.5],
    tgt0: [4.8, -1.65, 11.5],
    tgt1: [4.2, -1.65, 10.8],
    fov0: 40,
    fov1: 38,
  },
  {
    // 11. Mid shot: breakwater lighthouse, tetrapod surf & faint sunshower rainbow
    start: 52.0,
    end: 56.0,
    pos0: [20.2, 4.4, 0.4],
    pos1: [18.5, 4.5, -2.1],
    tgt0: [12.7, 2.85, -5.5],
    tgt1: [12.6, 2.95, -5.6],
    fov0: 45,
    fov1: 45,
  },
  {
    // 12. Wide pull-up finale: following departing white fishing boat & wake past breakwater
    start: 56.0,
    end: 60.0,
    pos0: [18.4, 5.2, -15.4],
    pos1: [22.6, 12.0, -19.6],
    tgt0: [11.8, 0.65, -7.5],
    tgt1: [6.5, 0.85, -3.5],
    fov0: 44,
    fov1: 44,
  },
];

const tmpP0 = new THREE.Vector3();
const tmpP1 = new THREE.Vector3();
const tmpT0 = new THREE.Vector3();
const tmpT1 = new THREE.Vector3();

export function applyTourCamera(camera, t) {
  const cyc = clamp(t, 0, LAYOUT.TOUR_DURATION);
  let shot = SHOTS[SHOTS.length - 1];
  for (const s of SHOTS) {
    if (cyc >= s.start && cyc <= s.end) {
      shot = s;
      break;
    }
  }
  const u = smootherstep(shot.start, shot.end, cyc);
  tmpP0.set(...shot.pos0);
  tmpP1.set(...shot.pos1);
  tmpT0.set(...shot.tgt0);
  tmpT1.set(...shot.tgt1);

  camera.position.lerpVectors(tmpP0, tmpP1, u);
  const lookAt = tmpT0.lerp(tmpT1, u);
  camera.fov = shot.fov0 + (shot.fov1 - shot.fov0) * u;
  camera.updateProjectionMatrix();
  camera.lookAt(lookAt);
  camera.updateMatrixWorld();
  return lookAt;
}
