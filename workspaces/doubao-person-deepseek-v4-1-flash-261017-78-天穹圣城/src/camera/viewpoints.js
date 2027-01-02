// Viewpoint definitions + CameraRig: smooth fly-to, OrbitControls limits, camera collision clamps.
import * as THREE from 'three';
import { C, SATELLITES, cityGroundY, rockRadiusAt } from '../core/layout.js';

export const VIEWPOINTS = [
  {
    id: 'panorama', name: '全景',
    pos: [88, 126, 238], target: [0, 74, -2], fov: 42,
    min: 150, max: 480, minPolar: 0.5, maxPolar: 1.58, minY: 36,
  },
  {
    id: 'islandBottom', name: '岛底',
    pos: [50, 15, 96], target: [0, 21, 10], fov: 46,
    min: 36, max: 145, minPolar: 0.55, maxPolar: 1.72, minY: 5,
  },
  {
    id: 'gateWalls', name: '城门与城墙',
    pos: [0, 71, 88], target: [0, 63, 46], fov: 45,
    min: 16, max: 100, minPolar: 0.5, maxPolar: 1.62, minY: 12,
  },
  {
    id: 'market', name: '下城集市',
    pos: [-30, 74.5, 24], target: [-21.2, 64.0, 36.8], fov: 46,
    min: 6, max: 18, minPolar: 0.65, maxPolar: 1.5, minY: 63,
  },
  {
    id: 'academy', name: '学院庭院与钟楼',
    pos: [-42, 86, 38], target: [-24.6, 74, 18.2], fov: 46,
    min: 12, max: 42, minPolar: 0.55, maxPolar: 1.42, minY: 70,
  },
  {
    id: 'grandStairs', name: '大台阶与礼仪广场',
    pos: [0.5, 73, 46.5], target: [0, 85, 9], fov: 48,
    min: 10, max: 44, minPolar: 0.55, maxPolar: 1.48, minY: 64,
  },
  {
    id: 'cathedral', name: '主殿',
    pos: [34, 108, 46], target: [0, 98, -3], fov: 44,
    min: 22, max: 105, minPolar: 0.45, maxPolar: 1.48, minY: 84,
  },
  {
    id: 'spireOrb', name: '尖塔与水晶球',
    pos: [24, 143, 30], target: [0, 139.5, -9], fov: 40,
    min: 12, max: 82, minPolar: 0.35, maxPolar: 1.62, minY: 96,
  },
  {
    id: 'waterSystem', name: '水系',
    pos: [36, 108, -66], target: [0, 86, -28], fov: 46,
    min: 16, max: 95, minPolar: 0.5, maxPolar: 1.48, minY: 66,
  },
  {
    id: 'airship', name: '飞艇港岛',
    pos: [-142, 96, 96], target: [-108, 82, 62], fov: 46,
    min: 14, max: 95, minPolar: 0.5, maxPolar: 1.5, minY: 30,
  },
  {
    id: 'clockTower', name: '钟塔岛与悬索桥',
    pos: [36, 92, -94], target: [78, 77, -47], fov: 46,
    min: 15, max: 100, minPolar: 0.48, maxPolar: 1.5, minY: 30,
  },
  {
    id: 'monastery', name: '修道院岛与葡萄园',
    pos: [-142, 88, -92], target: [-88, 67, -52], fov: 46,
    min: 14, max: 100, minPolar: 0.48, maxPolar: 1.5, minY: 24,
  },
  {
    id: 'waterwheel', name: '水车岛与渡槽',
    pos: [-32, 114, -128], target: [0, 101, -100], fov: 46,
    min: 12, max: 100, minPolar: 0.45, maxPolar: 1.5, minY: 60,
  },
  {
    id: 'lighthouse', name: '灯塔岛',
    pos: [96, 70, 166], target: [68, 57, 118], fov: 46,
    min: 12, max: 100, minPolar: 0.48, maxPolar: 1.55, minY: 20,
  },
  {
    id: 'ruins', name: '废墟岛与断桥',
    pos: [126, 78, 94], target: [88, 62, 52], fov: 46,
    min: 12, max: 100, minPolar: 0.48, maxPolar: 1.55, minY: 22,
  },
  {
    id: 'outerRing', name: '外环道路',
    pos: [64, 150, 168], target: [0, 64, 0], fov: 48,
    min: 110, max: 420, minPolar: 0.4, maxPolar: 1.32, minY: 60,
  },
];

export const VP_INDEX = Object.fromEntries(VIEWPOINTS.map((v, i) => [v.id, i]));

const easeInOutCubic = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

// Push a camera position out of the main rock / below walkable surfaces.
export function clampCameraPosition(p, extraMinY = 4.2) {
  const r = Math.hypot(p.x, p.z);
  let minY = extraMinY;
  if (r <= C.rimR + 1.5) {
    const g = cityGroundY(r);
    minY = Math.max(minY, g + 2.2);
    // main island rock cone (below the city)
    if (p.y < C.rimY + 4 && r > 0.001) {
      const rr = Math.min(C.rimR - 3.0, rockRadiusAt(p.y) + 3.5);
      if (r < rr) {
        const s = rr / r;
        p.x *= s;
        p.z *= s;
      }
    }
  }
  for (const s of SATELLITES) {
    const dx = p.x - s.x;
    const dz = p.z - s.z;
    const d = Math.hypot(dx, dz);
    // satellite rock cone / building zone: push out horizontally when beside the island, lift when above
    if (d < s.r + 2.0) {
      if (p.y > s.top - 4) {
        minY = Math.max(minY, s.top + 2.2);
      } else {
        // push away from the satellite body
        const ax = d > 0.01 ? dx / d : 1;
        const az = d > 0.01 ? dz / d : 0;
        const rr = s.r + 2.0;
        p.x = s.x + ax * rr;
        p.z = s.z + az * rr;
      }
    }
  }
  if (p.y < minY) p.y = minY;
  return p;
}

export class CameraRig {
  constructor(camera, controls, opts = {}) {
    this.camera = camera;
    this.controls = controls;
    this.currentIndex = 0;
    this.flying = false;
    this.exporting = false;
    this.flyT = 0;
    this.flyDur = 1.8;
    this.onChange = opts.onChange || (() => {});
    this.from = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 42 };
    this.to = { pos: new THREE.Vector3(), target: new THREE.Vector3(), fov: 42 };
    this.tmp = new THREE.Vector3();
    this.lift = 0;
    this.minYExtra = 4.2;
    this.applyInstant(0);
  }

  _applyLimits(vp) {
    const c = this.controls;
    c.minDistance = vp.min;
    c.maxDistance = vp.max;
    c.minPolarAngle = vp.minPolar;
    c.maxPolarAngle = vp.maxPolar;
    this.minYExtra = vp.minY ?? 4.2;
  }

  applyInstant(idx) {
    const vp = VIEWPOINTS[idx];
    this.currentIndex = idx;
    this.flying = false;
    this.camera.position.set(...vp.pos);
    this.camera.fov = vp.fov;
    this.camera.updateProjectionMatrix();
    this.controls.target.set(...vp.target);
    this._applyLimits(vp);
    this.controls.enabled = !this.exporting;
    this.controls.update();
    clampCameraPosition(this.camera.position, this.minYExtra);
    this.camera.lookAt(this.controls.target);
    this.onChange(idx);
  }

  switchTo(idx, instant = false) {
    if (this.exporting) return;
    idx = ((idx % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    if (idx === this.currentIndex && !this.flying) return;
    if (instant) {
      this.applyInstant(idx);
      return;
    }
    const vp = VIEWPOINTS[idx];
    this.from.pos.copy(this.camera.position);
    this.from.target.copy(this.controls.target);
    this.from.fov = this.camera.fov;
    this.to.pos.set(...vp.pos);
    this.to.target.set(...vp.target);
    this.to.fov = vp.fov;
    const dist = this.from.pos.distanceTo(this.to.pos);
    this.flyDur = Math.min(2.6, Math.max(1.3, 1.15 + dist / 420));
    this.flyT = 0;
    this.flying = true;
    this.nextIndex = idx;
    this.lift = Math.min(46, dist * 0.12);
    this.controls.enabled = false;
  }

  next(step = 1) {
    this.switchTo(this.currentIndex + step);
  }

  setExporting(on) {
    this.exporting = on;
    if (on) {
      this.flying = false;
      this.controls.enabled = false;
    } else {
      this.controls.enabled = true;
    }
  }

  update(dt) {
    if (this.exporting) return;
    if (this.flying) {
      this.flyT = Math.min(1, this.flyT + dt / this.flyDur);
      const u = easeInOutCubic(this.flyT);
      const p = this.camera.position;
      p.lerpVectors(this.from.pos, this.to.pos, u);
      p.y += Math.sin(Math.PI * this.flyT) * this.lift;
      this.controls.target.lerpVectors(this.from.target, this.to.target, u);
      this.camera.fov = this.from.fov + (this.to.fov - this.from.fov) * u;
      this.camera.updateProjectionMatrix();
      // keep intermediate limits generous while flying
      if (this.flyT >= 1) {
        this.flying = false;
        this.currentIndex = this.nextIndex;
        const vp = VIEWPOINTS[this.currentIndex];
        this.controls.target.set(...vp.target);
        this._applyLimits(vp);
        this.controls.enabled = true;
        this.controls.update();
        this.onChange(this.currentIndex);
      }
      clampCameraPosition(p, 4.2);
      this.camera.lookAt(this.controls.target);
    } else {
      this.controls.update();
      const before = this.camera.position.clone();
      clampCameraPosition(this.camera.position, this.minYExtra);
      if (before.distanceToSquared(this.camera.position) > 1e-8) {
        this.camera.lookAt(this.controls.target);
      }
    }
  }

  // Used by tests: sample extreme orbit positions and return the worst safety margin.
  sampleSafety(idx) {
    const vp = VIEWPOINTS[idx];
    const target = new THREE.Vector3(...vp.target);
    let worst = Infinity;
    const nAz = 12;
    for (let ia = 0; ia < nAz; ia++) {
      const az = (ia / nAz) * Math.PI * 2;
      for (const polar of [vp.minPolar, (vp.minPolar + vp.maxPolar) / 2, vp.maxPolar]) {
        for (const dist of [vp.min, vp.max]) {
          const p = new THREE.Vector3(
            target.x + dist * Math.sin(polar) * Math.sin(az),
            target.y + dist * Math.cos(polar),
            target.z + dist * Math.sin(polar) * Math.cos(az),
          );
          clampCameraPosition(p, vp.minY ?? 4.2);
          // margin: how far above local ground / outside rock
          const r = Math.hypot(p.x, p.z);
          let ground = 4.2;
          if (r <= C.rimR + 1.5) {
            ground = Math.max(ground, cityGroundY(r) + 2.2);
            if (p.y < C.rimY + 4) ground = Math.max(ground, 0);
          }
          for (const s of SATELLITES) {
            if (Math.hypot(p.x - s.x, p.z - s.z) < s.r + 2.0) ground = Math.max(ground, s.top + 2.2);
          }
          worst = Math.min(worst, p.y - ground);
        }
      }
    }
    return worst;
  }
}