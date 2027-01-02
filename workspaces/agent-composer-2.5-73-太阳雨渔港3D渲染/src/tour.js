import * as THREE from 'three';
import { CFG } from './config.js';

function ease(t) {
  return t * t * (3 - 2 * t);
}

const AX = CFG.armInnerX;
const FZ = CFG.frontInnerZ;
const BZ = CFG.breakwaterZ;

const SHOTS = [
  { t0: 0, t1: 6, from: { p: [18, 13, 20], l: [0, 1, 0] }, to: { p: [12.5, 8.4, 15.2], l: [-1, 1, 0.4] } },
  { t0: 6, t1: 11, from: { p: [7.5, 3.1, 10.6], l: [2.2, 1.1, 5.4] }, to: { p: [-1.4, 2.9, 10.2], l: [-3.6, 1.1, 4.6] } },
  { t0: 11, t1: 15, from: { p: [-6.3, 2.25, 3.4], l: [AX - 0.55, CFG.quayTop + 0.55, 2.05] }, to: { p: [-5.7, 2.1, 2.9], l: [AX - 0.55, CFG.quayTop + 0.55, 2.05] } },
  { t0: 15, t1: 20, from: { p: [-1.4, 2.45, 10.8], l: [-2.7, 1.4, 7.9] }, to: { p: [-3.2, 2.2, 10.1], l: [-2.5, 1.38, 7.6] } },
  { t0: 20, t1: 24, from: { p: [10.0, 1.75, 9.1], l: [8.5, 1.42, 7.55] }, to: { p: [9.35, 1.58, 8.55], l: [8.5, 1.42, 7.55] } },
  { t0: 24, t1: 29, from: { p: [-8.2, 3.1, -2.4], l: [-11.2, 2.0, -5.4] }, to: { p: [-6.2, 2.9, -5.0], l: [-4.8, 2.1, -7.2] } },
  { t0: 29, t1: 34, from: { p: [-1.25, 1.48, -0.55], l: [-2.75, 1.18, -0.55] }, to: { p: [-1.85, 1.38, -0.52], l: [-2.78, 1.16, -0.55] } },
  { t0: 34, t1: 40, from: { p: [-4.5, 2.55, -2.2], l: [-7.28, 2.15, -2.2] }, to: { p: [-5.15, 2.45, -2.2], l: [-7.28, 2.1, -2.2] } },
  { t0: 40, t1: 45, from: { p: [-4.3, 2.4, 3.05], l: [-7.14, 2.28, 3.05] }, to: { p: [-4.9, 2.32, 3.05], l: [-7.14, 2.24, 3.05] } },
  { t0: 45, t1: 50, from: { p: [16.8, 0.6, 3.2], l: [10, -0.8, 0.4] }, to: { p: [16.2, -1.15, 0.6], l: [6, -1.5, -0.4] } },
  { t0: 50, t1: 55, from: { p: [10.2, 3.3, -5.2], l: [AX + 9.5, 3.1, BZ] }, to: { p: [8.4, 2.7, -7.0], l: [AX + 9.5, 2.9, BZ] } },
  { t0: 55, t1: 60, from: { p: [5.5, 4.2, -1.5], l: [AX + 1.1, 1.0, -3.6] }, to: { p: [13, 9.5, 8], l: [1, 1, -4] } },
];

export function applyTourCamera(camera, controls, time) {
  const t = Math.max(0, Math.min(CFG.tourSeconds, time));
  let shot = SHOTS[SHOTS.length - 1];
  for (const s of SHOTS) {
    if (t >= s.t0 && t < s.t1) {
      shot = s;
      break;
    }
  }
  const u = ease((t - shot.t0) / Math.max(0.0001, shot.t1 - shot.t0));
  const px = THREE.MathUtils.lerp(shot.from.p[0], shot.to.p[0], u);
  const py = THREE.MathUtils.lerp(shot.from.p[1], shot.to.p[1], u);
  const pz = THREE.MathUtils.lerp(shot.from.p[2], shot.to.p[2], u);
  const lx = THREE.MathUtils.lerp(shot.from.l[0], shot.to.l[0], u);
  const ly = THREE.MathUtils.lerp(shot.from.l[1], shot.to.l[1], u);
  const lz = THREE.MathUtils.lerp(shot.from.l[2], shot.to.l[2], u);
  camera.position.set(px, py, pz);
  camera.lookAt(lx, ly, lz);
  if (controls) {
    controls.target.set(lx, ly, lz);
    controls.enabled = false;
  }
}

export function createVideoExport(api) {
  const state = {
    active: false,
    fps: 60,
    frames: 0,
  };

  window.videoExport = {
    runs: ['tour'],
    async begin(runId, { fps } = { fps: 60 }) {
      if (runId !== 'tour') throw new Error('unknown run');
      state.active = true;
      state.fps = fps || 60;
      state.frames = Math.round(CFG.tourSeconds * state.fps);
      api.setExportMode(true);
      api.renderAt(0, state.fps);
      return { frames: state.frames };
    },
    async frame(i) {
      if (!state.active) throw new Error('not in export');
      api.renderAt(i / state.fps, state.fps);
    },
    end() {
      state.active = false;
      api.setExportMode(false);
    },
  };
}
