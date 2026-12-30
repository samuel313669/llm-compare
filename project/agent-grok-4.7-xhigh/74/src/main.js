import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { meshVoxelGrid, geometryFromBake } from './voxel.js';
import {
  buildFlagship, buildGuard, buildVanguard, buildShuttle, buildTurret,
  buildPDGun, buildMissile, buildAsteroid, buildRockChunk,
  FLAGSHIP_LENGTH, GUARD_LENGTH, VANGUARD_LENGTH, SHUTTLE_LENGTH,
} from './build-ships.js';
import {
  voxelVert, voxelFrag, glassFrag, skyVert, skyFrag,
  shieldVert, shieldFrag, plumeVert, plumeFrag, beamFrag,
} from './shaders.js';
import {
  DURATION, loopTime, thrustAmount, shieldOpen, formationSpread,
  beamPower, pulsePower, pdPower, missilePower, asteroidBreak, shuttleState,
} from './direct.js';
import { clamp, lerp, smoother, smoothstep, hash11, catmullRom3 } from './math.js';

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.setClearColor(0x05070d, 1);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.4, 12000);
camera.position.set(80, 40, -400);

const sunDir = new THREE.Vector3(-0.55, 0.32, 0.28).normalize();
const voxelUniforms = {
  uSunDir: { value: sunDir },
  uSunColor: { value: new THREE.Color(0.92, 0.78, 0.60) },
  uAmbSky: { value: new THREE.Color(0.16, 0.22, 0.30) },
  uAmbGnd: { value: new THREE.Color(0.04, 0.05, 0.07) },
  uCamPos: { value: camera.position },
  uTime: { value: 0 },
  uInterior: { value: 0 },
  uFlash: { value: 0 },
  uFlashPos: { value: new THREE.Vector3() },
  uFlashColor: { value: new THREE.Color(1.0, 0.7, 0.35) },
  uShieldGlow: { value: 0 },
  uThrust: { value: 0.5 },
};

const voxelMat = new THREE.ShaderMaterial({
  uniforms: voxelUniforms,
  vertexShader: voxelVert,
  fragmentShader: voxelFrag,
});
const glowMat = new THREE.ShaderMaterial({
  uniforms: voxelUniforms,
  vertexShader: voxelVert,
  fragmentShader: voxelFrag,
});
const glassMat = new THREE.ShaderMaterial({
  uniforms: voxelUniforms,
  vertexShader: voxelVert,
  fragmentShader: glassFrag,
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
});

function makeVoxelObject(grid, origin) {
  const baked = meshVoxelGrid(grid, origin);
  const group = new THREE.Group();
  if (baked.opaque.count) group.add(new THREE.Mesh(geometryFromBake(THREE, baked.opaque), voxelMat));
  if (baked.glow.count) group.add(new THREE.Mesh(geometryFromBake(THREE, baked.glow), glowMat));
  if (baked.glass.count) group.add(new THREE.Mesh(geometryFromBake(THREE, baked.glass), glassMat));
  return group;
}

function makeShield(sx, sy, sz, color) {
  const geo = new THREE.SphereGeometry(1, 36, 24);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uCamPos: voxelUniforms.uCamPos,
      uTime: voxelUniforms.uTime,
      uOpen: { value: 0 },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: shieldVert,
    fragmentShader: shieldFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(sx, sy, sz);
  mesh.visible = false;
  return mesh;
}

function makePlume(len, rad, color) {
  const geo = new THREE.CylinderGeometry(rad * 0.25, rad, len, 12, 1, true);
  geo.rotateX(Math.PI / 2);
  geo.translate(0, 0, -len * 0.5);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: voxelUniforms.uTime,
      uBoost: { value: 0 },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: plumeVert,
    fragmentShader: plumeFrag,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(geo, mat);
}

console.time('build-voxels');
const flagBuilt = buildFlagship();
const guardBuilt = buildGuard();
const vanguardBuilt = buildVanguard();
const shuttleBuilt = buildShuttle();
const turretBuilt = buildTurret();
const pdBuilt = buildPDGun();
const missileBuilt = buildMissile();
console.timeEnd('build-voxels');

console.time('mesh-voxels');
const flagship = makeVoxelObject(flagBuilt.grid, flagBuilt.origin);
const guardProto = makeVoxelObject(guardBuilt.grid, guardBuilt.origin);
const vanguardProto = makeVoxelObject(vanguardBuilt.grid, vanguardBuilt.origin);
const shuttleProto = makeVoxelObject(shuttleBuilt.grid, shuttleBuilt.origin);
const turretProto = makeVoxelObject(turretBuilt.grid, turretBuilt.origin);
const pdProto = makeVoxelObject(pdBuilt.grid, pdBuilt.origin);
const missileProto = makeVoxelObject(missileBuilt.grid, missileBuilt.origin);
console.timeEnd('mesh-voxels');

const sockets = flagBuilt.sockets;
scene.add(flagship);

const flagShield = makeShield(128, 118, 545, 0x7ad7ff);
flagship.add(flagShield);

const flagPlumes = [];
for (const e of sockets.engines) {
  const p = makePlume(90, Math.max(8, e.r * 0.9), 0xff9a3c);
  p.position.set(e.x, e.y, e.z - 2);
  flagship.add(p);
  flagPlumes.push(p);
}

const turrets = [];
for (const s of sockets.turrets) {
  const t = turretProto.clone(true);
  t.position.set(s.x, s.y, s.z);
  t.rotation.y = s.side > 0 ? 0.6 : -0.6;
  flagship.add(t);
  turrets.push({ mesh: t, socket: s });
}

const guards = [];
const vanguards = [];
const guardLayout = [
  [-150, 20, -40], [150, 18, -30], [-170, -24, -90], [170, -20, -80],
  [-120, 40, -160], [120, 38, -150], [-90, -10, -210], [90, -8, -200],
  [-200, 8, -20], [200, 10, -10], [-60, 55, -120], [60, 52, -110],
];
const vanLayout = [
  [-80, 10, 280], [80, 12, 290], [-180, 30, 340], [180, 28, 350],
  [-260, -10, 300], [260, -6, 310], [0, 40, 380], [-40, -30, 420],
  [50, -28, 430], [-220, 50, 460], [230, 46, 470], [-120, 8, 520],
  [130, 6, 530], [-300, 16, 400], [310, 14, 410], [0, -40, 360],
  [-160, -36, 250], [170, -34, 260],
];

function addEscort(proto, built, layout, list, kind, shieldScale) {
  layout.forEach((p, i) => {
    const g = new THREE.Group();
    const body = proto.clone(true);
    g.add(body);
    const shield = makeShield(shieldScale[0], shieldScale[1], shieldScale[2], kind === 'guard' ? 0x8be0ff : 0x79c8ff);
    g.add(shield);
    const plumes = [];
    for (const e of built.sockets.engines) {
      const plume = makePlume(kind === 'guard' ? 28 : 34, kind === 'guard' ? 4.5 : 3.8, 0xffa24a);
      plume.position.set(e.x, e.y, e.z - 1);
      g.add(plume);
      plumes.push(plume);
    }
    const guns = [];
    if (kind === 'guard') {
      for (const gun of built.sockets.guns) {
        const m = pdProto.clone(true);
        m.position.set(gun.x, gun.y, gun.z);
        g.add(m);
        guns.push(m);
      }
    }
    g.userData.home = { x: p[0], y: p[1], z: p[2] };
    g.userData.phase = i * 0.7;
    scene.add(g);
    list.push({ group: g, shield, plumes, guns, home: g.userData.home, phase: i * 0.7, kind });
  });
}

addEscort(guardProto, guardBuilt, guardLayout, guards, 'guard', [24, 18, 92]);
addEscort(vanguardProto, vanguardBuilt, vanLayout, vanguards, 'vanguard', [22, 16, 102]);

const shuttles = [];
for (let i = 0; i < 8; i++) {
  const m = shuttleProto.clone(true);
  const plume = makePlume(8, 1.4, 0xffb060);
  plume.position.set(shuttleBuilt.sockets.engine.x, shuttleBuilt.sockets.engine.y, shuttleBuilt.sockets.engine.z);
  m.add(plume);
  scene.add(m);
  shuttles.push({ mesh: m, bay: sockets.shuttleBays[i % sockets.shuttleBays.length] });
}

const sky = new THREE.Mesh(
  new THREE.SphereGeometry(8000, 32, 24),
  new THREE.ShaderMaterial({
    uniforms: { uTime: voxelUniforms.uTime },
    vertexShader: skyVert,
    fragmentShader: skyFrag,
    side: THREE.BackSide,
    depthWrite: false,
  })
);
scene.add(sky);

const dustGeo = new THREE.BufferGeometry();
const DUST = 900;
const dustPos = new Float32Array(DUST * 3);
for (let i = 0; i < DUST; i++) {
  dustPos[i * 3] = (hash11(i * 3.1) - 0.5) * 900;
  dustPos[i * 3 + 1] = (hash11(i * 5.7) - 0.5) * 420;
  dustPos[i * 3 + 2] = (hash11(i * 9.2) - 0.5) * 1600;
}
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  color: 0xb9d4e6, size: 1.4, transparent: true, opacity: 0.55, depthWrite: false,
}));
scene.add(dust);

const asteroidDefs = [
  { kind: 'beam', seed: 3, r: 46, x: 70, y: -10, z: 980 },
  { kind: 'missile', seed: 8, r: 38, x: 150, y: 18, z: 1040 },
  { kind: 'pulse', seed: 12, r: 26, x: 20, y: 24, z: 920 },
  { kind: 'pd', seed: 17, r: 16, x: 110, y: -28, z: 900 },
  { kind: 'none', seed: 21, r: 22, x: -40, y: 8, z: 1100 },
  { kind: 'none', seed: 25, r: 14, x: 200, y: -6, z: 860 },
  { kind: 'none', seed: 29, r: 18, x: -90, y: 30, z: 1000 },
];

const asteroids = asteroidDefs.map((d) => {
  const built = buildAsteroid(d.seed, d.r);
  const mesh = makeVoxelObject(built.grid, built.origin);
  scene.add(mesh);
  const chunks = [];
  const n = d.r > 30 ? 5 : d.r > 18 ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const cb = buildRockChunk(d.seed + i * 3, Math.max(5, d.r * (0.28 + (i % 3) * 0.06)));
    const cm = makeVoxelObject(cb.grid, cb.origin);
    cm.visible = false;
    scene.add(cm);
    chunks.push(cm);
  }
  return { ...d, mesh, chunks, base: { x: d.x, y: d.y, z: d.z } };
});

const beamGeo = new THREE.CylinderGeometry(3.2, 5.5, 1, 16, 1, true);
beamGeo.rotateX(Math.PI / 2);
const beamMat = new THREE.ShaderMaterial({
  uniforms: { uTime: voxelUniforms.uTime, uPower: { value: 0 } },
  vertexShader: plumeVert,
  fragmentShader: beamFrag,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
});
const beam = new THREE.Mesh(beamGeo, beamMat);
beam.visible = false;
scene.add(beam);

const pulseBolts = [];
const pulseGeo = new THREE.SphereGeometry(1.6, 8, 8);
const pulseMat = new THREE.MeshBasicMaterial({ color: 0xffc56a, transparent: true, opacity: 0.95 });
for (let i = 0; i < 48; i++) {
  const m = new THREE.Mesh(pulseGeo, pulseMat);
  m.visible = false;
  scene.add(m);
  pulseBolts.push(m);
}

const tracers = [];
const tracerGeo = new THREE.BoxGeometry(0.35, 0.35, 8);
const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0 });
for (let i = 0; i < 80; i++) {
  const m = new THREE.Mesh(tracerGeo, tracerMat);
  m.visible = false;
  scene.add(m);
  tracers.push(m);
}

const missiles = [];
const missileTrails = [];
const trailGeo = new THREE.CylinderGeometry(0.35, 1.1, 18, 6, 1, true);
trailGeo.rotateX(Math.PI / 2);
const trailMat = new THREE.MeshBasicMaterial({
  color: 0xffb060, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
});
for (let i = 0; i < 24; i++) {
  const m = missileProto.clone(true);
  m.scale.setScalar(1.8);
  m.visible = false;
  scene.add(m);
  missiles.push(m);
  const tr = new THREE.Mesh(trailGeo, trailMat);
  tr.visible = false;
  scene.add(tr);
  missileTrails.push(tr);
}

const flashes = [];
const flashGeo = new THREE.SphereGeometry(1, 10, 10);
for (let i = 0; i < 16; i++) {
  const m = new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({
    color: 0xffd090, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.visible = false;
  scene.add(m);
  flashes.push(m);
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.32, 0.42, 0.62);
composer.addPass(bloom);
composer.addPass(new OutputPass());

const camPos = { x: 0, y: 0, z: 0 };
const camLook = { x: 0, y: 0, z: 0 };

function roomCam(t) {
  const R = sockets.rooms;
  const H = sockets.hangarMouth;
  if (t < 7.2) {
    return path(t, 0, 7.2, [
      [420, 160, -980], [380, 140, -920], [330, 120, -860], [290, 108, -800],
    ], [
      [0, 10, -20], [10, 8, 60], [0, 6, 140], [-20, 8, 200],
    ], 52, 48, 0);
  }
  if (t < 16.4) {
    return path(t, 7.2, 16.4, [
      [360, 48, 220], [380, 40, 340], [370, 52, 480], [280, 60, 620], [90, 42, 740],
    ], [
      [180, 16, 300], [40, 10, 380], [0, 4, 520], [0, -6, 560], [0, -10, 540],
    ], 48, 42, 0);
  }
  if (t < 24.2) {
    const s = path(t, 16.4, 24.2, [
      [H.x + 70, H.y + 10, H.z + 30],
      [H.x + 18, H.y + 2, H.z + 4],
      [R.hangar.cx + 8, R.hangar.cy + 6, R.hangar.cz + 90],
      [R.hangar.cx, R.hangar.cy + 4, R.hangar.cz - 20],
      [R.hangar.cx - 4, R.hangar.cy + 8, R.hangar.z0 + 36],
    ], [
      [H.x - 10, H.y, H.z - 20],
      [R.hangar.cx, R.hangar.cy, R.hangar.cz],
      [R.hangar.cx, R.hangar.cy + 2, R.hangar.z0 + 50],
      [R.hangar.cx, R.hangar.cy + 4, R.hangar.z0 + 8],
      [R.bridge.cx, R.bridge.y0 + 18, R.bridge.z0 + 20],
    ], 54, 50, 0);
    s.interior = smoothstep(18.0, 19.6, t);
    return s;
  }
  if (t < 32.0) {
    const b = R.bridge;
    return path(t, 24.2, 32.0, [
      [b.cx + 22, b.y0 + 16, b.z0 + 18],
      [b.cx + 8, b.cy + 8, b.cz - 16],
      [b.cx - 26, b.cy + 14, b.cz + 6],
      [b.cx - 6, b.cy + 2, b.z1 - 22],
      [b.cx + 4, b.cy, b.cz + 8],
    ], [
      [b.cx, b.cy - 4, b.cz + 10],
      [b.cx, b.cy - 2, b.z1 - 4],
      [b.cx, b.cy, b.z1 + 50],
      [0, 10, 620],
      [R.core.cx + 20, R.core.cy, R.core.cz],
    ], 56, 50, 1);
  }
  if (t < 40.2) {
    const c = R.core;
    return path(t, 32.0, 40.2, [
      [c.cx + 86, c.cy - 52, c.cz - 58],
      [c.cx + 78, c.cy - 6, c.cz - 20],
      [c.cx - 74, c.cy + 28, c.cz + 22],
      [c.cx + 20, c.cy + 86, c.cz + 36],
      [c.cx + 80, c.cy + 10, c.cz - 10],
    ], [
      [c.cx, c.cy, c.cz],
      [c.cx, c.cy + 8, c.cz],
      [c.cx, c.cy + 16, c.cz],
      [c.cx, c.cy, c.cz],
      [R.corridor.cx, R.corridor.cy, R.corridor.cz],
    ], 58, 52, 1);
  }
  if (t < 47.4) {
    const h = R.corridor;
    return path(t, 40.2, 47.4, [
      [h.cx, h.cy + 6, h.z0 + 18],
      [h.cx + 3, h.cy + 4, h.cz - 50],
      [h.cx - 2, h.cy + 8, h.cz + 30],
      [h.cx, h.cy + 4, h.z1 - 28],
      [h.cx + 6, h.cy + 2, h.z1 - 10],
    ], [
      [h.cx, h.cy, h.cz - 20],
      [h.cx, h.cy, h.z1 - 20],
      [h.cx, h.cy + 2, h.z1 - 4],
      [h.cx, h.cy, h.z1 + 8],
      [40, 8, 180],
    ], 54, 48, 1);
  }
  if (t < 52.0) {
    return path(t, 47.4, 52.0, [
      [180, 40, 80], [240, 56, 220], [280, 48, 380], [250, 42, 520],
    ], [
      [0, 8, 280], [40, 6, 520], [80, 0, 820], [90, -4, 980],
    ], 46, 42, 0);
  }
  if (t < 63.2) {
    return path(t, 52.0, 63.2, [
      [430, 90, 430], [450, 86, 540], [430, 80, 640], [410, 84, 600], [400, 92, 500],
    ], [
      [0, -10, 554], [70, -8, 980], [110, -6, 1000], [90, -2, 960], [20, 6, 400],
    ], 46, 48, 0);
  }
  if (t < 70.4) {
    return path(t, 63.2, 70.4, [
      [400, 92, 500], [420, 190, 40], [80, 230, -280], [-280, 190, -620],
    ], [
      [20, 8, 200], [0, 10, 20], [0, 6, -60], [0, 8, -20],
    ], 50, 52, 0);
  }
  return path(t, 70.4, 78.0, [
    [-240, 180, -560], [40, 175, -760], [260, 168, -900], [420, 160, -980],
  ], [
    [0, 6, -20], [0, 8, 20], [0, 8, 0], [0, 10, -20],
  ], 52, 52, 0);
}

function path(t, t0, t1, pos, look, fov0, fov1, interior) {
  const u = smoother((t - t0) / (t1 - t0));
  const pk = pos.map((p) => ({ x: p[0], y: p[1], z: p[2] }));
  const lk = look.map((p) => ({ x: p[0], y: p[1], z: p[2] }));
  catmullRom3(camPos, pk, u);
  catmullRom3(camLook, lk, u);
  return {
    px: camPos.x, py: camPos.y, pz: camPos.z,
    lx: camLook.x, ly: camLook.y, lz: camLook.z,
    fov: lerp(fov0, fov1, u),
    interior,
  };
}

function scrollZ(t) {
  const cruise = 8;
  const boost = smoother(smoothstep(64, 76, t));
  return cruise * t + boost * 90;
}

function asteroidZ(a, t) {
  const br = asteroidBreak(t, a.kind);
  const hitDrift = br * (40 + br * 80);
  const accel = smoother(smoothstep(64, 78, t)) * 160;
  return a.base.z - hitDrift - accel;
}

function applyTime(tRaw) {
  const t = loopTime(tRaw);
  const scroll = scrollZ(t);
  const thrust = thrustAmount(t);
  const spread = formationSpread(t);
  voxelUniforms.uTime.value = t;
  voxelUniforms.uThrust.value = thrust;
  voxelUniforms.uShieldGlow.value = shieldOpen(t, 0) * 0.8;

  flagship.position.set(0, Math.sin(t * 0.35) * 1.4, 0);
  flagship.rotation.y = Math.sin(t * 0.17) * 0.015;
  flagship.rotation.z = Math.sin(t * 0.21) * 0.01;
  flagShield.material.uniforms.uOpen.value = shieldOpen(t, 0);
  flagShield.visible = flagShield.material.uniforms.uOpen.value > 0.02;
  flagShield.scale.setScalar(1);
  flagShield.scale.set(128 * (0.94 + 0.08 * shieldOpen(t, 0)), 118 * (0.94 + 0.08 * shieldOpen(t, 0)), 545 * (0.94 + 0.08 * shieldOpen(t, 0)));

  for (const p of flagPlumes) {
    p.material.uniforms.uBoost.value = thrust;
    p.scale.set(1 + thrust * 0.15, 1 + thrust * 0.15, 0.7 + thrust * 0.9);
  }

  const aim = asteroidBreak(t, 'pulse') > 0 ? 1 : 0;
  turrets.forEach((tr, i) => {
    tr.mesh.rotation.y = (tr.socket.side > 0 ? 0.7 : -0.7) + aim * 0.4 * tr.socket.side;
    tr.mesh.rotation.x = -0.15 - aim * 0.2;
  });

  function placeEscort(e, i, distMul) {
    const h = e.home;
    const bob = Math.sin(t * 0.4 + e.phase) * 2.2;
    const outward = spread * distMul;
    e.group.position.set(
      h.x + Math.sign(h.x || 1) * outward + Math.sin(t * 0.25 + e.phase) * 3,
      h.y + bob,
      h.z + Math.cos(t * 0.22 + e.phase) * 4
    );
    e.group.rotation.y = Math.sin(t * 0.2 + e.phase) * 0.04;
    e.group.rotation.z = Math.sin(t * 0.18 + e.phase) * 0.03;
    const so = shieldOpen(t, 0.15 + (i % 7) * 0.12);
    e.shield.material.uniforms.uOpen.value = so;
    e.shield.visible = so > 0.02;
    for (const p of e.plumes) {
      p.material.uniforms.uBoost.value = thrust;
      p.scale.z = 0.7 + thrust * 0.85;
    }
  }
  guards.forEach((e, i) => placeEscort(e, i, 46));
  vanguards.forEach((e, i) => placeEscort(e, i + 3, 70));

  shuttles.forEach((s, i) => {
    const st = shuttleState(t, i, sockets.hangarMouth, s.bay);
    s.mesh.position.set(st.x, st.y, st.z);
    s.mesh.rotation.y = st.yaw;
  });

  const flashAmt = Math.max(beamPower(t), pulsePower(t) * 0.6, missilePower(t) * 0.8);
  voxelUniforms.uFlash.value = flashAmt;
  voxelUniforms.uFlashPos.value.set(90, 0, 980);
  voxelUniforms.uFlashColor.value.set(1.0, 0.62, 0.28);

  asteroids.forEach((a, ai) => {
    const br = asteroidBreak(t, a.kind);
    const z = asteroidZ(a, t);
    a.mesh.position.set(a.base.x, a.base.y + Math.sin(t * 0.2 + ai) * 2, z);
    a.mesh.rotation.y = t * 0.05 + ai;
    a.mesh.rotation.x = t * 0.03;
    a.mesh.visible = br < 0.98;
    a.chunks.forEach((c, i) => {
      c.visible = br > 0.05;
      const ang = (i / a.chunks.length) * Math.PI * 2 + ai;
      const dist = br * (18 + i * 10);
      c.position.set(
        a.base.x + Math.cos(ang) * dist,
        a.base.y + Math.sin(ang * 1.3) * dist * 0.6 + br * 6,
        z + Math.sin(ang) * dist - br * 20
      );
      c.rotation.x = br * (1.2 + i);
      c.rotation.y = br * (0.8 + i * 0.4);
    });
  });

  const bp = beamPower(t);
  beam.visible = bp > 0.04;
  beamMat.uniforms.uPower.value = bp;
  if (beam.visible) {
    const mz = sockets.beamMuzzle;
    const target = asteroids[0];
    const tz = asteroidZ(target, t);
    const dx = target.base.x - mz.x;
    const dy = target.base.y - mz.y;
    const dz = tz - mz.z;
    const len = Math.max(40, Math.hypot(dx, dy, dz));
    beam.position.set(mz.x + dx * 0.5, mz.y + dy * 0.5, mz.z + dz * 0.5);
    beam.scale.set(1, 1, len);
    beam.lookAt(target.base.x, target.base.y, tz);
  }

  const pp = pulsePower(t);
  pulseBolts.forEach((b, i) => {
    const local = ((t * 2.4 + i * 0.13) % 1);
    b.visible = pp > 0.05;
    if (!b.visible) return;
    const src = sockets.turrets[i % sockets.turrets.length];
    const tz = asteroidZ(asteroids[2], t);
    b.position.set(
      lerp(src.x, 20 + (i % 5) * 8, local),
      lerp(src.y, 24, local),
      lerp(src.z, tz, local)
    );
    b.scale.setScalar(0.8 + pp);
  });

  const dp = pdPower(t);
  tracers.forEach((tr, i) => {
    tr.visible = dp > 0.05;
    if (!tr.visible) return;
    const g = guards[i % guards.length];
    const local = ((t * 6.5 + i * 0.07) % 1);
    const tz = asteroidZ(asteroids[3], t);
    tr.position.set(
      lerp(g.group.position.x, 110, local),
      lerp(g.group.position.y, -28, local),
      lerp(g.group.position.z + 40, tz, local)
    );
    tr.lookAt(110, -28, tz);
  });

  const mp = missilePower(t);
  missiles.forEach((m, i) => {
    const launch = 55.2 + (i % 8) * 0.18;
    const u = clamp((t - launch) / 4.2, 0, 1);
    m.visible = mp > 0.02 && t >= launch && u < 1;
    missileTrails[i].visible = m.visible;
    if (!m.visible) return;
    const vg = vanguards[i % vanguards.length];
    const tz = asteroidZ(asteroids[1], t);
    const arc = Math.sin(u * Math.PI) * (18 + (i % 5) * 4);
    m.position.set(
      lerp(vg.group.position.x, 150, u) + Math.sin(i) * 6,
      lerp(vg.group.position.y, 18, u) + arc,
      lerp(vg.group.position.z + 40, tz, smoother(u))
    );
    m.lookAt(150, 18, tz);
    missileTrails[i].position.copy(m.position);
    missileTrails[i].position.z -= 10;
    missileTrails[i].lookAt(150, 18, tz);
  });

  flashes.forEach((f, i) => {
    const hitT = 54.4 + i * 0.45;
    const life = t - hitT;
    const on = life > 0 && life < 0.7 && t > 54;
    f.visible = on;
    if (!on) return;
    f.position.set(70 + (i % 4) * 18, -8 + (i % 3) * 10, asteroidZ(asteroids[0], t) - i * 8);
    const s = 6 + life * 28;
    f.scale.setScalar(s);
    f.material.opacity = (1 - life / 0.7) * 0.7;
  });

  const dustArr = dust.geometry.attributes.position.array;
  for (let i = 0; i < DUST; i++) {
    let z = dustPos[i * 3 + 2] - scrollZ(t) * (1.8 + thrust);
    z = ((z + 800) % 1600) - 800;
    dustArr[i * 3] = dustPos[i * 3];
    dustArr[i * 3 + 1] = dustPos[i * 3 + 1];
    dustArr[i * 3 + 2] = z;
  }
  dust.geometry.attributes.position.needsUpdate = true;

  const cam = roomCam(t);
  camera.position.set(cam.px, cam.py, cam.pz);
  camera.lookAt(cam.lx, cam.ly, cam.lz);
  camera.fov = cam.fov;
  camera.updateProjectionMatrix();
  voxelUniforms.uInterior.value = cam.interior;
  sky.position.copy(camera.position);
  window.__cam = { t, px: cam.px, py: cam.py, pz: cam.pz, lx: cam.lx, ly: cam.ly, lz: cam.lz, interior: cam.interior };

  return t;
}

function renderFrame() {
  composer.render();
}

let playing = true;
let exportMode = false;
let playStart = performance.now();
let frozenT = 0;

function currentPlayTime() {
  return (performance.now() - playStart) / 1000;
}

function tick() {
  if (!exportMode && playing) {
    applyTime(currentPlayTime());
    renderFrame();
  }
  requestAnimationFrame(tick);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
}
window.addEventListener('resize', resize);

applyTime(0);
renderFrame();
requestAnimationFrame(tick);

const RUNS = {
  tour: { start: 0, duration: DURATION },
};

window.videoExport = {
  runs: ['tour'],
  async begin(runId, { fps }) {
    const run = RUNS[runId] || RUNS.tour;
    exportMode = true;
    playing = false;
    const frames = Math.round(run.duration * fps);
    this._run = run;
    this._fps = fps;
    this._frames = frames;
    applyTime(run.start);
    renderFrame();
    return { frames };
  },
  async frame(i) {
    const t = this._run.start + i / this._fps;
    applyTime(t);
    renderFrame();
    await new Promise((r) => requestAnimationFrame(r));
  },
  end() {
    exportMode = false;
    playing = true;
    playStart = performance.now() - frozenT * 1000;
  },
};

window.__fleetInfo = {
  flagshipLength: FLAGSHIP_LENGTH,
  flagshipGrid: flagBuilt.sockets.gridSize,
  guardLength: GUARD_LENGTH,
  vanguardLength: VANGUARD_LENGTH,
  shuttleLength: SHUTTLE_LENGTH,
  ships: 1 + guards.length + vanguards.length,
  duration: DURATION,
};
window.__fleetDebug = {
  sockets,
  origin: flagBuilt.origin,
};

resize();
