import * as THREE from 'three';
import { C, VS } from './palette.js';
import { vx, fillBoxM } from './shapes.js';

function stampChannel(world, p, tangent, radius, color, mode) {
  const t = tangent.clone().normalize();
  let up = new THREE.Vector3(0, 1, 0);
  if (Math.abs(t.dot(up)) > 0.92) up = new THREE.Vector3(1, 0, 0);
  const side = new THREE.Vector3().crossVectors(t, up).normalize();
  const nrm = new THREE.Vector3().crossVectors(side, t).normalize();
  const r = radius;
  const thick = Math.max(0.38, VS * 1.6);
  const pad = r + 0.45;
  const x0 = vx(p.x - pad), x1 = vx(p.x + pad);
  const y0 = vx(p.y - pad), y1 = vx(p.y + pad);
  const z0 = vx(p.z - pad), z1 = vx(p.z + pad);
  const v = new THREE.Vector3();
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        v.set((x + 0.5) * VS - p.x, (y + 0.5) * VS - p.y, (z + 0.5) * VS - p.z);
        const along = v.dot(t);
        if (Math.abs(along) > 0.2) continue;
        v.addScaledVector(t, -along);
        const dist = v.length();
        if (dist > r || dist < r - thick) continue;
        const upness = v.dot(nrm);
        if (mode === 'open' && upness > 0.18) continue;
        let col = color;
        if (mode === 'clear' && ((x + y + z) & 7) === 0) col = C.glass;
        if (mode === 'dark') col = ((x * 3 + z) & 7) === 0 ? C.star : C.darkTube;
        if (upness < -r + thick + 0.12) col = mode === 'dark' ? C.darkTube : C.skyDeep;
        world.set(x, y, z, col);
      }
    }
  }
}

export function stampCurve(world, curve, radius, color, mode = 'open') {
  const len = curve.getLength();
  const n = Math.max(8, Math.ceil(len / 0.25));
  const frames = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    stampChannel(world, p, tan, radius, color, mode);
    frames.push({ p, tan, u, dist: u * len });
  }
  return { curve, frames, length: len, radius, color, mode };
}

export function helixPoints(cx, cz, y0, y1, r, turns, phase = 0) {
  const pts = [];
  const n = Math.ceil(turns * 18);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = phase + t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(cx + Math.cos(a) * r, y0 + (y1 - y0) * t, cz + Math.sin(a) * r));
  }
  return pts;
}

export function makeCurve(points) {
  return new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35);
}

export function loopPoints(cx, cy, cz, r, axis = 'x') {
  const pts = [];
  for (let i = 0; i <= 20; i++) {
    const a = -Math.PI / 2 + (i / 20) * Math.PI * 2;
    if (axis === 'x') pts.push(new THREE.Vector3(cx, cy + Math.sin(a) * r, cz + Math.cos(a) * r));
    else pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cz));
  }
  return pts;
}

export function buildSlides(world, detail) {
  const rides = [];

  const towerTop = 46;
  const midPlat = 32;
  const lowPlat = 20;
  const summit = 14.5;

  const drop = makeCurve([
    new THREE.Vector3(2.5, towerTop, -86),
    new THREE.Vector3(2.5, towerTop - 1, -84),
    new THREE.Vector3(3.2, 28, -78),
    new THREE.Vector3(4.0, 8, -62),
    new THREE.Vector3(4.5, 2.2, -48),
    new THREE.Vector3(5.0, 1.2, -36),
  ]);
  rides.push({ id: 'drop', kind: 'ring', ...stampCurve(world, drop, 1.15, C.coral, 'clear'), period: 9.5, delay: 0 });

  fillBoxM(world, 1.2, towerTop - 0.2, -88.2, 4.2, towerTop + 2.4, -85.2, C.glass);
  fillBoxM(world, 1.4, towerTop - 0.1, -88.0, 4.0, towerTop + 0.15, -85.4, C.sky);

  const loopPts = [
    new THREE.Vector3(-3.5, towerTop, -86),
    new THREE.Vector3(-6, towerTop - 2, -80),
    new THREE.Vector3(-8, 36, -74),
    ...loopPoints(-8, 30, -68, 5.2, 'x'),
    new THREE.Vector3(-8, 22, -62),
    new THREE.Vector3(-6, 8, -50),
    new THREE.Vector3(-4, 1.4, -38),
  ];
  rides.push({ id: 'loop', kind: 'ring', ...stampCurve(world, makeCurve(loopPts), 1.2, C.yellow, 'clear'), period: 11, delay: 2.2 });

  const h1 = helixPoints(0, -86, midPlat, 3.2, 11, 2.4, 0.2);
  h1.push(new THREE.Vector3(12, 1.5, -40));
  rides.push({ id: 'helixA', kind: 'ring', ...stampCurve(world, makeCurve(h1), 1.15, C.sky, 'clear'), period: 13, delay: 1.1 });

  const h2 = helixPoints(0, -86, midPlat - 1, 3.0, 13.2, 2.4, 0.2 + Math.PI);
  h2.push(new THREE.Vector3(-12, 1.5, -40));
  rides.push({ id: 'helixB', kind: 'ring2', ...stampCurve(world, makeCurve(h2), 1.15, C.lemon, 'clear'), period: 13.4, delay: 3.4 });

  for (let i = 0; i < 6; i++) {
    const x = -10 + i * 4;
    const pts = [
      new THREE.Vector3(x, midPlat - 1, -82),
      new THREE.Vector3(x, 24, -72),
      new THREE.Vector3(x, 18, -64),
      new THREE.Vector3(x, 20.5, -58),
      new THREE.Vector3(x, 14, -50),
      new THREE.Vector3(x, 16.2, -46),
      new THREE.Vector3(x, 8, -38),
      new THREE.Vector3(x, 1.3, -30),
    ];
    rides.push({
      id: 'rainbow' + i,
      kind: 'mat',
      ...stampCurve(world, makeCurve(pts), 0.95, C.rainbow[i], 'open'),
      period: 8.2,
      delay: 0,
      race: true,
    });
  }
  fillBoxM(world, -12, -0.4, -32, 16, 0.2, -26, C.poolFloor);

  const funnelPath = makeCurve([
    new THREE.Vector3(-118, 28, -92),
    new THREE.Vector3(-124, 24, -84),
    new THREE.Vector3(-128, 20, -76),
    new THREE.Vector3(-122, 16, -70),
  ]);
  rides.push({ id: 'funnelIn', kind: 'ring', ...stampCurve(world, funnelPath, 1.3, C.mint, 'open'), period: 12, delay: 0.6 });
  for (let y = 8; y <= 18; y += 0.25) {
    const t = (y - 8) / 10;
    const r = 2.2 + t * 6.5;
    world.fillRing(vx(-128), vx(-72), vx(y), r / VS, (r + 0.45) / VS, C.pink);
  }
  rides.push({
    id: 'funnel',
    kind: 'funnel',
    center: new THREE.Vector3(-128, 12, -72),
    period: 7.5,
    delay: 1.5,
    curve: funnelPath,
    length: 20,
  });
  const funnelOut = makeCurve([
    new THREE.Vector3(-128, 8.2, -72),
    new THREE.Vector3(-120, 4, -64),
    new THREE.Vector3(-112, 1.4, -52),
  ]);
  rides.push({ id: 'funnelOut', kind: 'ring', ...stampCurve(world, funnelOut, 1.25, C.pink, 'open'), period: 10, delay: 4 });

  for (let y = 2; y <= 10; y += 0.25) {
    const t = (y - 2) / 8;
    const r = 3 + t * 7;
    world.fillRing(vx(-108), vx(-58), vx(y), (r - 0.4) / VS, r / VS, C.purple);
  }
  world.fillDisk(vx(-108), vx(-58), vx(1.6), 2.2 / VS, C.poolDeep);
  rides.push({
    id: 'bowl',
    kind: 'bowl',
    center: new THREE.Vector3(-108, 6, -58),
    period: 8,
    delay: 0.8,
  });
  const bowlIn = makeCurve([
    new THREE.Vector3(-112, 27, -90),
    new THREE.Vector3(-110, 18, -74),
    new THREE.Vector3(-108, 10.2, -64),
  ]);
  stampCurve(world, bowlIn, 1.2, C.purple, 'open');

  const half = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const a = Math.PI * t;
    half.push(new THREE.Vector3(-92 + Math.cos(a) * 0.2, 4 + Math.sin(a) * 8, -70 + (t - 0.5) * 18));
  }
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const z = -79 + t * 18;
    const wall = 8 * Math.sin(t * Math.PI);
    for (let s = -5; s <= 5; s++) {
      const x = -92 + s * 0.35;
      const y = 3.2 + Math.abs(s) * 0.15 + (Math.abs(s) > 3 ? wall * 0.15 : 0);
      world.set(vx(x), vx(y), vx(z), C.orange);
    }
    world.set(vx(-92 - 2.0), vx(3.2 + wall), vx(z), C.orange);
    world.set(vx(-92 + 2.0), vx(3.2 + wall), vx(z), C.orange);
  }
  rides.push({
    id: 'halfpipe',
    kind: 'halfpipe',
    center: new THREE.Vector3(-92, 5, -70),
    period: 6.4,
    delay: 0.3,
  });

  const black = helixPoints(-100, -88, 26, 4, 7, 1.8, 1);
  black.push(new THREE.Vector3(-96, 1.6, -48));
  rides.push({ id: 'black', kind: 'ring', ...stampCurve(world, makeCurve(black), 1.2, C.darkTube, 'dark'), period: 12.5, delay: 2.8 });

  const family = makeCurve([
    new THREE.Vector3(112, 22, -88),
    new THREE.Vector3(120, 18, -78),
    new THREE.Vector3(124, 14, -68),
    new THREE.Vector3(118, 10, -58),
    new THREE.Vector3(110, 6, -50),
    new THREE.Vector3(104, 1.5, -40),
  ]);
  rides.push({ id: 'family', kind: 'raft', ...stampCurve(world, family, 2.1, C.sky, 'open'), period: 14, delay: 1.4 });

  const p1 = helixPoints(118, -90, 20, 3, 6.5, 1.6, 0);
  p1.push(new THREE.Vector3(108, 1.5, -42));
  rides.push({ id: 'parentA', kind: 'ring2', ...stampCurve(world, makeCurve(p1), 1.15, C.mint, 'clear'), period: 12, delay: 2 });
  const p2 = helixPoints(126, -90, 18, 3, 6.2, 1.5, 1.2);
  p2.push(new THREE.Vector3(122, 1.5, -42));
  rides.push({ id: 'parentB', kind: 'ring2', ...stampCurve(world, makeCurve(p2), 1.15, C.pink, 'clear'), period: 11.2, delay: 4.5 });

  for (let k = 0; k < 3; k++) {
    const x = 98 + k * 6;
    const pts = [
      new THREE.Vector3(x, 10, -70),
      new THREE.Vector3(x, 8, -64),
      new THREE.Vector3(x, 8.8, -60),
      new THREE.Vector3(x, 6, -54),
      new THREE.Vector3(x, 6.6, -50),
      new THREE.Vector3(x, 1.4, -42),
    ];
    rides.push({ id: 'waveS' + k, kind: 'mat', ...stampCurve(world, makeCurve(pts), 1.4, C.umbrellas[k], 'open'), period: 7 + k, delay: k * 1.3 });
  }

  const coasterPts = [
    new THREE.Vector3(118, 21, -86),
    new THREE.Vector3(132, 16, -74),
    new THREE.Vector3(140, 10, -60),
    new THREE.Vector3(138, 14.5, -50),
    new THREE.Vector3(130, 8, -38),
    new THREE.Vector3(136, 12.8, -26),
    new THREE.Vector3(128, 6, -12),
    new THREE.Vector3(122, 10.5, 2),
    new THREE.Vector3(114, 4, 16),
    new THREE.Vector3(108, 1.4, 36),
  ];
  rides.push({ id: 'coaster', kind: 'raft', ...stampCurve(world, makeCurve(coasterPts), 1.7, C.coral, 'open'), period: 16, delay: 0.5, jets: true });

  fillBoxM(world, -14, -0.5, -33, 18, 0.15, -25.5, C.poolDeep);

  return rides;
}

export function poseOnRide(ride, t) {
  const frames = ride.frames;
  if (!frames || frames.length < 2) return null;
  const u = Math.min(0.999, Math.max(0, t));
  let i = 0;
  while (i < frames.length - 2 && frames[i + 1].u < u) i++;
  const a = frames[i];
  const b = frames[Math.min(i + 1, frames.length - 1)];
  const span = Math.max(1e-6, b.u - a.u);
  const k = (u - a.u) / span;
  const p = a.p.clone().lerp(b.p, k);
  const tan = a.tan.clone().lerp(b.tan, k).normalize();
  if (!Number.isFinite(p.x) || !Number.isFinite(tan.x)) return null;
  return { p, tan };
}

export function rideProgress(ride, time) {
  const local = (time + ride.delay) % ride.period;
  const go = ride.period * 0.72;
  if (local > go) return null;
  let u = local / go;
  const slopeBoost = 0.15;
  u = Math.pow(u, 0.92);
  return u;
}
