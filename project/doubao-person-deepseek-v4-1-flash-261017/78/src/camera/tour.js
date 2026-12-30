// Built-in tour camera group: 15 shots, 57 seconds total (final camera design is tuned in phase 6).
import * as THREE from 'three';
import { TOUR_DURATION } from '../core/layout.js';

const _pos = new THREE.Vector3();
const _look = new THREE.Vector3();

export function createTour() {
  const duration = TOUR_DURATION;
  // temporary skeleton: one slow orbit shot (replaced by the 15-shot programme in phase 6)
  const shots = [
    {
      t0: 0,
      t1: duration,
      name: 'placeholder-orbit',
      eval(u) {
        const a = -0.35 + u * 0.9;
        _pos.set(Math.sin(a) * 250, 120 + Math.sin(u * 2.2) * 14, Math.cos(a) * 250);
        _look.set(0, 74, 0);
        return { pos: _pos, look: _look, fov: 42 };
      },
    },
  ];

  function apply(camera, t) {
    const tt = Math.max(0, Math.min(duration - 1e-6, t));
    let shot = shots[shots.length - 1];
    for (const s of shots) {
      if (tt >= s.t0 && tt < s.t1) {
        shot = s;
        break;
      }
    }
    const u = (tt - shot.t0) / (shot.t1 - shot.t0);
    const r = shot.eval(Math.max(0, Math.min(1, u)), tt);
    camera.position.copy(r.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(r.look);
    if (camera.fov !== r.fov) {
      camera.fov = r.fov;
      camera.updateProjectionMatrix();
    }
  }

  return { duration, shots, apply };
}