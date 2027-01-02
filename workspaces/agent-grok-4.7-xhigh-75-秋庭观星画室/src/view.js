import * as THREE from 'three';
import { H_STUDIO, H_TERRACE, POND } from './lib.js';

export const SPOTS = [
  { id: 'pano', name: '全景', pos: [1.8, 13.6, 25.2], target: [0.2, 1.5, 0.4], min: 10, max: 38, minPol: 0.18, maxPol: 1.42 },
  { id: 'section', name: '底座剖面', pos: [3.8, -0.55, 16.9], target: [0.2, -0.95, 12.0], min: 2.6, max: 16, minPol: 0.75, maxPol: 1.56 },
  { id: 'torii', name: '鸟居与参道', pos: [8.0, 2.3, 14.4], target: [8.0, 1.8, 5.2], min: 2.2, max: 12, minPol: 0.25, maxPol: 1.42 },
  { id: 'temizu', name: '手水舍', pos: [7.1, 3.7, -2.6], target: [5.35, 2.7, -4.55], min: 1.3, max: 6, minPol: 0.25, maxPol: 1.4 },
  { id: 'hall', name: '社殿', pos: [8.0, 4.6, -2.4], target: [8.0, 3.05, -7.4], min: 2.0, max: 8, minPol: 0.22, maxPol: 1.4 },
  { id: 'inari', name: '稻荷小祠', pos: [12.3, 3.9, -8.7], target: [10.6, 2.85, -10.9], min: 1.3, max: 6, minPol: 0.25, maxPol: 1.4 },
  { id: 'ginkgo', name: '御神木与红毡长凳', pos: [3.0, 3.3, -0.6], target: [-0.3, 2.3, -4.6], min: 2, max: 10, minPol: 0.22, maxPol: 1.4 },
  { id: 'stream', name: '溪、小桥与枯山水', pos: [-0.6, 3.1, 6.4], target: [1.6, 0.35, 3.2], min: 2, max: 10, minPol: 0.25, maxPol: 1.42 },
  { id: 'gate', name: '庭门、盆景架与菊花台', pos: [-8.4, 2.7, 14.0], target: [-7.2, 0.7, 6.2], min: 2, max: 10, minPol: 0.25, maxPol: 1.42 },
  { id: 'pond', name: '甜点水池', pos: [0.2, 3.6, 13.9], target: [POND.x, 0.22, POND.z], min: 2.2, max: 10, minPol: 0.2, maxPol: 1.42 },
  { id: 'engawa', name: '檐廊与花摊', pos: [-5.2, 2.3, 1.4], target: [-8.0, 1.15, -0.9], min: 1.5, max: 7, minPol: 0.25, maxPol: 1.4 },
  { id: 'studio', name: '画室全貌', pos: [-7.6, 6.8, 2.2], target: [-8.0, 1.15, -4.4], min: 2.2, max: 10, minPol: 0.12, maxPol: 1.28 },
  { id: 'globe', name: '观星球', pos: [-6.55, 1.95, -3.15], target: [-7.9, 1.48, -4.4], min: 0.7, max: 3.4, minPol: 0.2, maxPol: 1.45 },
  { id: 'paint', name: '画画的角落与茶席', pos: [-6.15, 1.85, -2.15], target: [-8.7, 1.05, -2.9], min: 0.8, max: 3.8, minPol: 0.25, maxPol: 1.45 },
  { id: 'read', name: '观星与读书的角落', pos: [-6.35, 1.85, -5.55], target: [-9.3, 1.15, -6.3], min: 0.8, max: 3.8, minPol: 0.25, maxPol: 1.45 },
  { id: 'lookout', name: '从拉门内向外望', pos: [-8.0, 1.68, -2.95], target: [0.8, 0.85, 8.8], min: 1.4, max: 6, minPol: 0.55, maxPol: 1.36 },
];

export const TOUR_DURATION = 90;

const SHOTS = [
  { t0: 0, t1: 7, from: { p: [1.6, 14.2, 27.4], t: [0.2, 1.4, 0.2] }, to: { p: [2.4, 11.4, 20.6], t: [0.2, 1.6, 0.4] } },
  { t0: 7, t1: 14, from: { p: [2.4, 11.4, 20.6], t: [0.2, 1.4, 0] }, to: { p: [-4.5, 11.2, -22.5], t: [0, 1.8, -1] } },
  { t0: 14, t1: 21, from: { p: [8, 2.2, 13.5], t: [8, 1.8, 8] }, to: { p: [8, 3.6, -4.6], t: [8, 3.2, -7.4] } },
  { t0: 21, t1: 27, from: { p: [8, 2.0, 11.2], t: [4, 1.2, 4] }, to: { p: [8, 2.2, 11.4], t: [-7.8, 1.6, -4.2] } },
  { t0: 27, t1: 33, from: { p: [6.2, 3.6, -3.2], t: [5.4, 2.6, -4.6] }, to: { p: [11.2, 3.8, -8.2], t: [10.6, 2.9, -10.6] } },
  { t0: 33, t1: 39, from: { p: [1.4, 2.6, -4.2], t: [-0.3, 2.4, -5.5] }, to: { p: [0.6, 7.4, -3.6], t: [-0.3, 6.6, -5.5] } },
  { t0: 39, t1: 45, from: { p: [4.4, 1.6, -2.4], t: [3.4, 0.3, -0.4] }, to: { p: [1.6, 1.4, 6.4], t: [0.2, 0.3, 8.2] } },
  { t0: 45, t1: 50, from: { p: [-6.2, 1.8, 8.8], t: [-4.7, 0.2, 7.3] }, to: { p: [-1.6, 1.8, -1.2], t: [-0.3, 0.5, -2.6] } },
  { t0: 50, t1: 56, from: { p: [-8.2, 1.8, 13.2], t: [-8.2, 0.8, 10.4] }, to: { p: [-5.4, 1.8, 3.2], t: [-5.6, 0.6, 1.2] } },
  { t0: 56, t1: 62, from: { p: [3.8, 2.4, 12.4], t: [0.2, 0.3, 8.5] }, to: { p: [-2.4, 2.0, 11.2], t: [0.2, 0.3, 8.4] } },
  { t0: 62, t1: 67, from: { p: [1.4, 0.9, 10.4], t: [0.2, 0.15, 8.6] }, to: { p: [2.8, 0.8, 10.8], t: [2.4, 0.3, 10.2] } },
  { t0: 67, t1: 72, from: { p: [1.6, 0.6, 14.6], t: [0.2, -0.2, 11.4] }, to: { p: [-2.4, 0.4, 14.2], t: [-0.4, -0.6, 10.6] } },
  { t0: 72, t1: 77, from: { p: [-8.0, 5.6, -1.2], t: [-8.0, 2.4, -4.4] }, to: { p: [-6.4, 4.8, -3.2], t: [-8.0, 2.2, -4.6] } },
  { t0: 77, t1: 82, from: { p: [-5.2, 1.8, -0.4], t: [-7.6, 1.2, -1.0] }, to: { p: [-6.0, 1.7, -0.2], t: [-8.2, 1.2, -1.0] } },
  { t0: 82, t1: 86, from: { p: [-8.0, 1.7, -1.6], t: [-8.0, 1.2, -3.4] }, to: { p: [-7.3, 1.7, -3.4], t: [-7.9, 1.5, -4.4] } },
  { t0: 86, t1: 90, from: { p: [-7.2, 1.7, -3.6], t: [-7.9, 1.5, -4.4] }, to: { p: [-8.0, 1.7, -3.3], t: [0.2, 0.7, 8.2] } },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerp3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function createView(camera, controls, ui) {
  let current = SPOTS[0];
  let tween = null;
  let exporting = false;

  function applySpot(spot, instant) {
    current = spot;
    controls.minDistance = spot.min;
    controls.maxDistance = spot.max;
    controls.minPolarAngle = spot.minPol;
    controls.maxPolarAngle = spot.maxPol;
    if (instant) {
      camera.position.set(...spot.pos);
      controls.target.set(...spot.target);
      controls.update();
      tween = null;
    } else {
      controls.enabled = false;
      tween = {
        start: performance.now(),
        dur: 1250,
        p0: camera.position.toArray(),
        t0: controls.target.toArray(),
        p1: spot.pos,
        t1: spot.target,
      };
    }
    ui.setActive(spot.id);
  }

  function update(dt) {
    if (exporting) return;
    if (!tween) return;
    const u = Math.min(1, (performance.now() - tween.start) / tween.dur);
    const s = u * u * (3 - 2 * u);
    const p = lerp3(tween.p0, tween.p1, s);
    const t = lerp3(tween.t0, tween.t1, s);
    camera.position.set(...p);
    controls.target.set(...t);
    camera.lookAt(...t);
    if (u >= 1) {
      tween = null;
      controls.enabled = !exporting;
      controls.update();
    }
  }

  function applyTour(time) {
    const shot = SHOTS.find((s) => time >= s.t0 && time < s.t1) || SHOTS[SHOTS.length - 1];
    const u = Math.min(1, Math.max(0, (time - shot.t0) / (shot.t1 - shot.t0)));
    const p = lerp3(shot.from.p, shot.to.p, u);
    const t = lerp3(shot.from.t, shot.to.t, u);
    camera.position.set(...p);
    camera.lookAt(...t);
    controls.target.set(...t);
  }

  return {
    applySpot,
    update,
    applyTour,
    get current() { return current; },
    get isTweening() { return !!tween; },
    setExporting(v) { exporting = v; controls.enabled = !v; },
    cycle(dir) {
      const i = SPOTS.findIndex((s) => s.id === current.id);
      applySpot(SPOTS[(i + dir + SPOTS.length) % SPOTS.length], false);
    },
  };
}

export function bindUI(view) {
  const nav = document.getElementById('spots');
  const list = document.getElementById('spots-list');
  const toggle = document.getElementById('spots-toggle');
  SPOTS.forEach((s) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = s.name;
    b.dataset.id = s.id;
    b.addEventListener('click', () => view.applySpot(s, false));
    list.appendChild(b);
  });
  toggle.addEventListener('click', () => nav.classList.toggle('open'));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === ']') view.cycle(1);
    if (e.key === 'ArrowLeft' || e.key === '[') view.cycle(-1);
    const n = Number(e.key);
    if (n >= 1 && n <= 9) view.applySpot(SPOTS[n - 1], false);
  });
  return {
    setActive(id) {
      [...list.children].forEach((b) => b.classList.toggle('active', b.dataset.id === id));
    },
    setExporting(v) {
      nav.classList.toggle('exporting', v);
    },
  };
}
