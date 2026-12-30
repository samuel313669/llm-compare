import * as THREE from 'three';
import { clamp, smoothstep } from '../park/events.js';
import { getCameraMinGroundY } from '../park/layout.js';

export const TOUR_DURATION = 56.0;

// 14-shot deterministic 56-second showcase aligned with the park's non-overlapping 56s event timeline.
// Cinematography rules:
// - Starts moving immediately on frame 0; steady primary motion per shot; hard cuts in motion;
// - Covers: Panorama (x2), Entrance+Fountain, Wave Pool surge, Lazy River Waterfall+Tunnel,
//   Slides (Extreme Bowl/Funnel/Halfpipe, Twin Helix close-up, Vertical Drop trapdoor, AquaLoop,
//   6-Lane Rainbow Racer, Water Coaster boosters+Family Raft), Surf Simulator, Activity+Hot Springs,
//   Kids Castle Tipping Bucket, and Atmosphere Finale (Sky Tower summit overlook + Cloud Shadow sweep).
const TOUR_SHOTS = [
  {
    name: '01-bay-panorama-flyin',
    start: 0.0,
    end: 4.5,
    pos0: [172, 92, 192],
    pos1: [96, 62, 146],
    tgt0: [0, 8, -14],
    tgt1: [0, 6, 8],
    ease: 'linear',
  },
  {
    name: '02-gate-and-plaza-fountain',
    start: 4.5,
    end: 8.5,
    pos0: [0, 8.2, 128],
    pos1: [0, 11.0, 74],
    tgt0: [0, 5.5, 86],
    tgt1: [0, 4.0, 14],
    ease: 'gentleOut',
  },
  {
    name: '03-wavepool-incoming-surge',
    start: 8.5,
    end: 12.5,
    pos0: [8, 5.8, 44],
    pos1: [-6, 6.4, 4],
    tgt0: [0, 1.5, -10],
    tgt1: [0, 2.0, -32],
    ease: 'linear',
  },
  {
    name: '04-lazyriver-waterfall-tunnel',
    start: 12.5,
    end: 16.5,
    pos0: [34, 4.8, -46],
    pos1: [-40, 4.2, -46],
    tgt0: [16, 2.2, -46],
    tgt1: [-56, 2.0, -46],
    ease: 'linear',
  },
  {
    name: '05-extreme-bowl-funnel-halfpipe',
    start: 16.5,
    end: 20.5,
    pos0: [-64, 24, -40],
    pos1: [-126, 28, -48],
    tgt0: [-88, 14, -72],
    tgt1: [-112, 14, -68],
    ease: 'linear',
  },
  {
    name: '06-twin-helix-closeup',
    start: 20.5,
    end: 24.0,
    pos0: [8, 38, -76],
    pos1: [-4, 17, -60],
    tgt0: [-10, 28, -79],
    tgt1: [-10, 10, -72],
    ease: 'linear',
  },
  {
    name: '07-vertical-drop-trapdoor',
    start: 24.0,
    end: 27.5,
    pos0: [-36, 48, -66],
    pos1: [-36, 14, -46],
    tgt0: [-21, 44, -90],
    tgt1: [-21, 4, -68],
    ease: 'followDrop',
  },
  {
    name: '08-aqualoop-360-transparent',
    start: 27.5,
    end: 30.5,
    pos0: [42, 24, -58],
    pos1: [34, 22, -82],
    tgt0: [24, 20, -70],
    tgt1: [24, 18, -70],
    ease: 'linear',
  },
  {
    name: '09-rainbow-6lane-racer',
    start: 30.5,
    end: 34.5,
    pos0: [24, 30, -74],
    pos1: [22, 10, -44],
    tgt0: [6, 20, -78],
    tgt1: [6, 3, -58],
    ease: 'linear',
  },
  {
    name: '10-family-raft-water-coaster',
    start: 34.5,
    end: 38.5,
    pos0: [76, 24, -52],
    pos1: [152, 20, -28],
    tgt0: [92, 14, -74],
    tgt1: [126, 11, -38],
    ease: 'linear',
  },
  {
    name: '11-surf-simulator-wave',
    start: 38.5,
    end: 41.5,
    pos0: [124, 10, 26],
    pos1: [84, 12, 6],
    tgt0: [102, 2.5, 16],
    tgt1: [102, 2.5, 15],
    ease: 'linear',
  },
  {
    name: '12-activity-pool-hotsprings',
    start: 41.5,
    end: 45.0,
    pos0: [-74, 12, 26],
    pos1: [-128, 15, -4],
    tgt0: [-102, 2.0, 14],
    tgt1: [-104, 2.5, -16],
    ease: 'linear',
  },
  {
    name: '13-kids-castle-tipping-bucket',
    start: 45.0,
    end: 49.5,
    pos0: [-74, 16, 110],
    pos1: [-124, 14, 110],
    tgt0: [-104, 9.0, 86],
    tgt1: [-104, 6.5, 86],
    ease: 'linear',
  },
  {
    name: '14-summit-overlook-cloud-sweep',
    start: 49.5,
    end: 56.0,
    pos0: [12, 62, -108],
    pos1: [148, 104, 186],
    tgt0: [0, 14, -20],
    tgt1: [0, 8, -12],
    ease: 'gentleSettle',
  },
];

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _t0 = new THREE.Vector3();
const _t1 = new THREE.Vector3();

export function applyTourCameraAt(camera, t) {
  const time = clamp(t, 0, TOUR_DURATION);
  let shot = TOUR_SHOTS[TOUR_SHOTS.length - 1];
  for (let i = 0; i < TOUR_SHOTS.length; i++) {
    if (time <= TOUR_SHOTS[i].end || i === TOUR_SHOTS.length - 1) {
      shot = TOUR_SHOTS[i];
      break;
    }
  }

  const dur = Math.max(0.001, shot.end - shot.start);
  const rawU = clamp((time - shot.start) / dur, 0, 1);

  let u = rawU;
  if (shot.ease === 'gentleOut') {
    u = rawU * (1.25 - 0.25 * rawU);
  } else if (shot.ease === 'followDrop') {
    // Hold slightly on capsule countdown, accelerate smoothly with drop
    u = rawU < 0.35 ? rawU * 0.25 : 0.0875 + smoothstep(0.35, 1.0, rawU) * 0.9125;
  } else if (shot.ease === 'gentleSettle') {
    // Smooth final ease-out into resting panoramic finale
    u = 1 - Math.pow(1 - rawU, 2.2);
  }

  _p0.set(...shot.pos0);
  _p1.set(...shot.pos1);
  _t0.set(...shot.tgt0);
  _t1.set(...shot.tgt1);

  camera.position.lerpVectors(_p0, _p1, u);
  // Safety clearance check (skip inside crystal tunnel shot 04 where river ceiling is 4.5m)
  if (shot.name !== '04-lazyriver-waterfall-tunnel' && shot.name !== '02-gate-and-plaza-fountain') {
    const minY = getCameraMinGroundY(camera.position.x, camera.position.z);
    if (camera.position.y < minY) camera.position.y = minY;
  }

  const lookTarget = new THREE.Vector3().lerpVectors(_t0, _t1, u);
  camera.up.set(0, 1, 0);
  camera.lookAt(lookTarget);
  return shot.name;
}
