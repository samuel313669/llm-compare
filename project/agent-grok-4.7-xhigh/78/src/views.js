import * as THREE from 'three';
import { satWorld } from './satellites.js';
import { MAIN } from './island.js';

function V(x, y, z) {
  return new THREE.Vector3(x, y, z);
}

export function createViewpoints() {
  const air = satWorld('airship');
  const mon = satWorld('monastery');
  const ww = satWorld('waterwheel');
  const ck = satWorld('clock');
  const ru = satWorld('ruins');
  const lh = satWorld('lighthouse');

  return [
    {
      id: 'pano', name: '全景',
      target: V(0, 6, 0),
      pos: V(55, 145, 355),
      min: 90, max: 480, minPolar: 0.28, maxPolar: 1.38,
    },
    {
      id: 'bottom', name: '岛底',
      target: V(0, -20, 46),
      pos: V(62, -28, 58),
      min: 16, max: 90, minPolar: 0.7, maxPolar: 2.3,
    },
    {
      id: 'gate', name: '城门与城墙',
      target: V(0, 8, 68),
      pos: V(18, 14, 108),
      min: 12, max: 55, minPolar: 0.6, maxPolar: 1.45,
    },
    {
      id: 'market', name: '下城集市',
      target: V(34, 12, 30),
      pos: V(46, 16, 44),
      min: 8, max: 28, minPolar: 0.35, maxPolar: 1.25,
    },
    {
      id: 'academy', name: '学院庭院与钟楼',
      target: V(-18, 13, -12),
      pos: V(-6, 22, 12),
      min: 10, max: 38, minPolar: 0.55, maxPolar: 1.4,
    },
    {
      id: 'stairs', name: '大台阶与礼仪广场',
      target: V(0, 18, 28),
      pos: V(14, 22, 52),
      min: 8, max: 36, minPolar: 0.55, maxPolar: 1.4,
    },
    {
      id: 'temple', name: '主殿',
      target: V(0, 34, 2),
      pos: V(28, 40, 52),
      min: 14, max: 56, minPolar: 0.5, maxPolar: 1.4,
    },
    {
      id: 'spire', name: '尖塔与水晶球',
      target: V(0, MAIN.templeY + 39, -4),
      pos: V(10, MAIN.templeY + 42, 12),
      min: 6, max: 28, minPolar: 0.4, maxPolar: 1.5,
    },
    {
      id: 'water', name: '水系',
      target: V(0, 24, -22),
      pos: V(24, 34, -46),
      min: 10, max: 48, minPolar: 0.45, maxPolar: 1.45,
    },
    {
      id: 'airship', name: '飞艇港岛',
      target: air.clone().add(V(6, 8, 6)),
      pos: air.clone().add(V(28, 16, 28)),
      min: 10, max: 48, minPolar: 0.5, maxPolar: 1.45,
    },
    {
      id: 'clock', name: '钟塔岛与悬索桥',
      target: ck.clone().add(V(0, 12, 4)),
      pos: ck.clone().add(V(30, 18, 34)),
      min: 10, max: 50, minPolar: 0.45, maxPolar: 1.45,
    },
    {
      id: 'monastery', name: '修道院岛与葡萄园',
      target: mon.clone().add(V(0, 4, 4)),
      pos: mon.clone().add(V(-6, 14, 40)),
      min: 10, max: 46, minPolar: 0.5, maxPolar: 1.45,
    },
    {
      id: 'wheel', name: '水车岛与渡槽',
      target: ww.clone().add(V(0, 8, 2)),
      pos: ww.clone().add(V(22, 16, 24)),
      min: 10, max: 50, minPolar: 0.45, maxPolar: 1.45,
    },
    {
      id: 'light', name: '灯塔岛',
      target: lh.clone().add(V(0, 12, 0)),
      pos: lh.clone().add(V(18, 16, 26)),
      min: 10, max: 50, minPolar: 0.45, maxPolar: 1.45,
    },
    {
      id: 'ruins', name: '废墟岛与断桥',
      target: ru.clone().add(V(0, 4, 2)),
      pos: ru.clone().add(V(22, 12, 24)),
      min: 10, max: 48, minPolar: 0.5, maxPolar: 1.45,
    },
    {
      id: 'ring', name: '外环道路',
      target: V(40, 4, 40),
      pos: V(90, 28, 150),
      min: 30, max: 180, minPolar: 0.4, maxPolar: 1.4,
    },
  ];
}

function lerpV(a, b, t) {
  return a.clone().lerp(b, t);
}

export function createTour() {
  const air = satWorld('airship');
  const mon = satWorld('monastery');
  const ww = satWorld('waterwheel');
  const ck = satWorld('clock');
  const ru = satWorld('ruins');
  const lh = satWorld('lighthouse');

  const shots = [
    { dur: 5.0, from: V(40, -40, 180), to: V(90, 50, 230), lookFrom: V(0, -10, 20), lookTo: V(0, 12, 0) },
    { dur: 4.5, from: V(90, 50, 230), to: V(-160, 48, 80), lookFrom: V(0, 12, 0), lookTo: V(0, 10, 0) },
    { dur: 4.2, from: V(20, -50, 70), to: V(8, -16, 78), lookFrom: V(0, -40, 10), lookTo: V(0, -16, 56) },
    { dur: 4.0, from: V(6, 12, 108), to: V(22, 14, 40), lookFrom: V(0, 8, 70), lookTo: V(24, 10, 24) },
    { dur: 3.4, from: V(-4, 18, 6), to: V(-28, 18, -8), lookFrom: V(-16, 12, -10), lookTo: V(-8, 18, -22) },
    { dur: 4.2, from: V(8, 12, 54), to: V(6, 30, 28), lookFrom: V(0, 16, 36), lookTo: V(0, 34, 12) },
    { dur: 3.8, from: V(8, 42, 10), to: V(4, MAIN.templeY + 40, 6), lookFrom: V(0, 40, -4), lookTo: V(0, MAIN.templeY + 39, -4) },
    { dur: 4.4, from: ww.clone().add(V(10, 12, 16)), to: V(6, 8, 50), lookFrom: ww.clone().add(V(0, 8, 6)), lookTo: V(10, -20, 60) },
    { dur: 3.6, from: air.clone().add(V(24, 10, 22)), to: air.clone().add(V(8, 14, 10)), lookFrom: air.clone().add(V(10, 6, 8)), lookTo: air.clone().add(V(8, 14, 6)) },
    { dur: 3.8, from: ck.clone().add(V(-18, 8, 28)), to: ck.clone().add(V(4, 16, 8)), lookFrom: ck.clone().add(V(0, 4, 12)), lookTo: ck.clone().add(V(0, 16, 0)) },
    { dur: 3.4, from: mon.clone().add(V(16, 8, 20)), to: mon.clone().add(V(-6, 6, 10)), lookFrom: mon.clone().add(V(0, 3, 2)), lookTo: mon.clone().add(V(0, 3, 10)) },
    { dur: 3.4, from: ru.clone().add(V(18, 8, 20)), to: ru.clone().add(V(-20, 6, -10)), lookFrom: ru.clone().add(V(0, 4, 2)), lookTo: ru.clone().lerp(V(40, 0, 20), 0.4) },
    { dur: 3.6, from: lh.clone().add(V(30, 10, 10)), to: lh.clone().add(V(-10, 18, 30)), lookFrom: lh.clone().add(V(0, 18, 0)), lookTo: V(40, -40, 40) },
    { dur: 3.6, from: V(150, 18, 40), to: V(-40, 22, 170), lookFrom: air.clone(), lookTo: mon.clone() },
    { dur: 4.1, from: V(-40, 22, 170), to: V(100, 58, 240), lookFrom: V(0, 16, 0), lookTo: V(0, 10, 0) },
  ];

  let total = 0;
  shots.forEach((s) => {
    s.t0 = total;
    total += s.dur;
    s.t1 = total;
  });

  function sample(time) {
    const t = Math.min(Math.max(time, 0), total - 1e-4);
    const shot = shots.find((s) => t >= s.t0 && t < s.t1) || shots[shots.length - 1];
    const u = (t - shot.t0) / shot.dur;
    return {
      pos: lerpV(shot.from, shot.to, u),
      look: lerpV(shot.lookFrom, shot.lookTo, u),
    };
  }

  return { shots, duration: total, sample };
}
