import * as THREE from 'three';
import { getCameraMinGroundY } from '../park/layout.js';
import { clamp, smoothstep } from '../park/events.js';

export const VIEWPOINTS = [
  {
    id: 'panorama',
    code: '01',
    name: '全景',
    pos: [152, 108, 198],
    target: [0, 8, -16],
    minDistance: 45,
    maxDistance: 440,
  },
  {
    id: 'entrance',
    code: '02',
    name: '入口大门与广场',
    pos: [24, 16, 138],
    target: [0, 5, 92],
    minDistance: 12,
    maxDistance: 130,
  },
  {
    id: 'wavepool',
    code: '03',
    name: '超级造浪池与沙滩',
    pos: [38, 20, 52],
    target: [0, 1, 2],
    minDistance: 14,
    maxDistance: 130,
  },
  {
    id: 'lazyriver',
    code: '04',
    name: '漂流河：瀑布帘、喷水拱门和隧道',
    pos: [52, 14, -44],
    target: [-15, 3, -46],
    minDistance: 10,
    maxDistance: 120,
  },
  {
    id: 'skytower',
    code: '05',
    name: '晴空塔与滑道山',
    pos: [56, 44, -20],
    target: [0, 29, -86],
    minDistance: 20,
    maxDistance: 165,
  },
  {
    id: 'verticaldrop',
    code: '06',
    name: '垂直高速滑道与发射舱',
    pos: [-42, 34, -46],
    target: [-21, 24, -76],
    minDistance: 10,
    maxDistance: 110,
  },
  {
    id: 'loophelix',
    code: '07',
    name: '回环滑道与双螺旋管道',
    pos: [34, 28, -44],
    target: [6, 20, -76],
    minDistance: 12,
    maxDistance: 110,
  },
  {
    id: 'rainbow',
    code: '08',
    name: '彩虹竞速滑道',
    pos: [26, 22, -36],
    target: [6, 10, -70],
    minDistance: 10,
    maxDistance: 100,
  },
  {
    id: 'extreme',
    code: '09',
    name: '极限滑道区：巨型漏斗、巨碗、U 型滑板',
    pos: [-64, 34, -32],
    target: [-98, 16, -72],
    minDistance: 16,
    maxDistance: 130,
  },
  {
    id: 'family',
    code: '10',
    name: '家庭滑道区与家庭筏滑道',
    pos: [66, 28, -34],
    target: [94, 14, -72],
    minDistance: 14,
    maxDistance: 120,
  },
  {
    id: 'coaster',
    code: '11',
    name: '水上过山车',
    pos: [168, 24, -20],
    target: [128, 12, -44],
    minDistance: 14,
    maxDistance: 120,
  },
  {
    id: 'surf',
    code: '12',
    name: '冲浪模拟器',
    pos: [128, 14, 34],
    target: [102, 2, 15],
    minDistance: 8,
    maxDistance: 80,
  },
  {
    id: 'kids',
    code: '13',
    name: '儿童戏水城堡与大水桶',
    pos: [-68, 18, 114],
    target: [-104, 6, 86],
    minDistance: 12,
    maxDistance: 95,
  },
  {
    id: 'activity',
    code: '14',
    name: '活动池与浮板跳跳',
    pos: [-64, 15, 36],
    target: [-102, 2, 14],
    minDistance: 10,
    maxDistance: 85,
  },
  {
    id: 'hotspring',
    code: '15',
    name: '温泉休闲池与私人凉亭',
    pos: [-66, 14, -2],
    target: [-102, 2, -16],
    minDistance: 10,
    maxDistance: 85,
  },
  {
    id: 'dining',
    code: '16',
    name: '餐饮街',
    pos: [62, 16, 114],
    target: [104, 4, 89],
    minDistance: 12,
    maxDistance: 90,
  },
  {
    id: 'summit',
    code: '17',
    name: '塔顶俯瞰',
    pos: [18, 72, -124],
    target: [0, 8, 20],
    minDistance: 20,
    maxDistance: 220,
  },
  {
    id: 'bayblackhole',
    code: '18',
    name: '黑洞管道与海湾远眺',
    pos: [-156, 28, -40],
    target: [-110, 14, -76],
    minDistance: 14,
    maxDistance: 140,
  },
];

export class ViewpointController {
  constructor(camera, controls) {
    this.camera = camera;
    this.controls = controls;
    this.activeIndex = 0;

    this.flying = false;
    this.flightElapsed = 0;
    this.flightDuration = 1.15;
    this.fromPos = new THREE.Vector3();
    this.toPos = new THREE.Vector3();
    this.fromTarget = new THREE.Vector3();
    this.toTarget = new THREE.Vector3();

    this.onChangeCallbacks = [];

    // Stop automated flight immediately if user drags or zooms
    this.controls.addEventListener('start', () => {
      this.flying = false;
    });

    this.applyImmediate(0);
    this._bindUI();
  }

  onChange(cb) {
    this.onChangeCallbacks.push(cb);
  }

  applyImmediate(index) {
    const vp = VIEWPOINTS[clamp(index, 0, VIEWPOINTS.length - 1)];
    this.activeIndex = VIEWPOINTS.indexOf(vp);
    this.flying = false;
    this.camera.position.set(...vp.pos);
    this.controls.target.set(...vp.target);
    this.controls.minDistance = vp.minDistance;
    this.controls.maxDistance = vp.maxDistance;
    this.controls.update();
    this._syncUI();
  }

  flyTo(index) {
    const targetIdx = ((index % VIEWPOINTS.length) + VIEWPOINTS.length) % VIEWPOINTS.length;
    const vp = VIEWPOINTS[targetIdx];
    this.activeIndex = targetIdx;

    this.fromPos.copy(this.camera.position);
    this.fromTarget.copy(this.controls.target);
    this.toPos.set(...vp.pos);
    this.toTarget.set(...vp.target);

    const dist = this.fromPos.distanceTo(this.toPos);
    this.flightDuration = clamp(0.75 + dist * 0.0035, 0.85, 1.55);
    this.flightElapsed = 0;
    this.flying = true;

    this.controls.minDistance = vp.minDistance;
    this.controls.maxDistance = vp.maxDistance;
    this._syncUI();
  }

  next() {
    this.flyTo(this.activeIndex + 1);
  }

  prev() {
    this.flyTo(this.activeIndex - 1);
  }

  update(dt) {
    if (this.flying) {
      this.flightElapsed += dt;
      const rawT = clamp(this.flightElapsed / this.flightDuration, 0, 1);
      const u = smoothstep(0, 1, rawT);
      this.camera.position.lerpVectors(this.fromPos, this.toPos, u);
      this.controls.target.lerpVectors(this.fromTarget, this.toTarget, u);
      // Gentle flight arc clearance over obstacles
      const dist = this.fromPos.distanceTo(this.toPos);
      const arcBoost = Math.sin(u * Math.PI) * Math.min(18, dist * 0.07);
      this.camera.position.y += arcBoost;
      if (rawT >= 1) {
        this.flying = false;
      }
    }

    this.controls.update();

    // Prevent camera from penetrating ground, pools, or slide mountain
    const minY = getCameraMinGroundY(this.camera.position.x, this.camera.position.z);
    if (this.camera.position.y < minY) {
      this.camera.position.y = minY;
    }
    if (this.controls.target.y < -1.0) {
      this.controls.target.y = -1.0;
    }
  }

  _bindUI() {
    const prevBtn = document.getElementById('vp-prev');
    const nextBtn = document.getElementById('vp-next');
    const listEl = document.getElementById('vp-list');
    const panelEl = document.getElementById('vp-panel');
    const toggleBtn = document.getElementById('vp-toggle');

    if (listEl) {
      listEl.innerHTML = '';
      VIEWPOINTS.forEach((vp, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vp-option';
        btn.dataset.index = String(idx);
        btn.innerHTML = `<span class="vp-opt-code">${vp.code}</span><span class="vp-opt-name">${vp.name}</span>`;
        btn.addEventListener('click', () => {
          this.flyTo(idx);
          if (panelEl && typeof panelEl.hidePopover === 'function' && panelEl.matches(':popover-open')) {
            panelEl.hidePopover();
          } else if (panelEl) {
            panelEl.classList.remove('is-open-fallback');
          }
        });
        listEl.appendChild(btn);
      });
    }

    // Progressive fallback for browsers without native Popover API
    if (panelEl && toggleBtn && !Object.hasOwn(HTMLElement.prototype, 'popover')) {
      toggleBtn.addEventListener('click', () => {
        panelEl.classList.toggle('is-open-fallback');
      });
    }

    if (prevBtn) prevBtn.addEventListener('click', () => this.prev());
    if (nextBtn) nextBtn.addEventListener('click', () => this.next());

    window.addEventListener('keydown', (e) => {
      if (document.body.classList.contains('is-exporting')) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === ']') {
        this.next();
      } else if (e.key === 'ArrowLeft' || e.key === '[') {
        this.prev();
      } else if (e.key >= '1' && e.key <= '9') {
        this.flyTo(parseInt(e.key, 10) - 1);
      } else if (e.key === '0') {
        this.flyTo(9);
      }
    });

    this._syncUI();
  }

  _syncUI() {
    const vp = VIEWPOINTS[this.activeIndex];
    const codeEl = document.getElementById('vp-current-code');
    const nameEl = document.getElementById('vp-current-name');
    if (codeEl) codeEl.textContent = vp.code;
    if (nameEl) nameEl.textContent = vp.name;

    const options = document.querySelectorAll('.vp-option');
    options.forEach((opt) => {
      const active = Number(opt.dataset.index) === this.activeIndex;
      opt.classList.toggle('is-active', active);
      opt.setAttribute('aria-current', active ? 'true' : 'false');
    });

    for (const cb of this.onChangeCallbacks) cb(vp, this.activeIndex);
  }
}
