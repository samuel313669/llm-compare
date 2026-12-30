import * as THREE from 'three';
import { C } from './palette.js';
import { poseOnRide, rideProgress } from './slides.js';
import { riverCenter } from './terrain.js';

function voxelMat(color, opacity = 1) {
  return new THREE.MeshLambertMaterial({
    color,
    transparent: opacity < 1,
    opacity,
    flatShading: true,
  });
}

function makeRingMesh(color) {
  const g = new THREE.Group();
  const m = voxelMat(color);
  const parts = [
    [0.7, 0.22, 0.22, 0, 0, 0.55],
    [0.7, 0.22, 0.22, 0, 0, -0.55],
    [0.22, 0.22, 0.7, 0.55, 0, 0],
    [0.22, 0.22, 0.7, -0.55, 0, 0],
  ];
  for (const p of parts) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(p[0], p[1], p[2]), m);
    mesh.position.set(p[3], p[4], p[5]);
    g.add(mesh);
  }
  return g;
}

function makeRaft() {
  const g = new THREE.Group();
  const m = voxelMat(C.yellow);
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 1.8), m);
  g.add(body);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.18, 2.0), voxelMat(C.orange));
  rim.position.y = 0.08;
  g.add(rim);
  return g;
}

function makeMat() {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 1.3), voxelMat(C.white));
  return mesh;
}

export function createLife(scene, rides, foamSites, falls) {
  const root = new THREE.Group();
  scene.add(root);

  const riders = [];
  for (const ride of rides) {
    if (!ride.curve && ride.kind !== 'funnel' && ride.kind !== 'bowl' && ride.kind !== 'halfpipe') continue;
    const count = ride.kind === 'raft' ? 2 : ride.race ? 1 : 3;
    for (let i = 0; i < count; i++) {
      let obj;
      if (ride.kind === 'raft') obj = makeRaft();
      else if (ride.kind === 'mat') obj = makeMat();
      else obj = makeRingMesh(i % 2 ? C.yellow : C.pink);
      obj.visible = false;
      root.add(obj);
      riders.push({ ride, obj, offset: i / count });
    }
  }

  const riverRings = [];
  for (let i = 0; i < 16; i++) {
    const obj = makeRingMesh(C.umbrellas[i % 5]);
    root.add(obj);
    riverRings.push({ obj, t: i / 16 });
  }

  const poolFloats = [];
  for (let i = 0; i < 14; i++) {
    const obj = i < 10 ? makeRingMesh(C.rainbow[i % 6]) : makeRaft();
    obj.position.set(-18 + (i % 5) * 8, 0.4, 8 + Math.floor(i / 5) * 8);
    root.add(obj);
    poolFloats.push({ obj, x: obj.position.x, z: obj.position.z, ph: i * 0.7 });
  }

  const foamCount = Math.min(1800, foamSites.length + 400);
  const foamMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.28, 0.08, 0.28),
    new THREE.MeshLambertMaterial({ color: C.foam, transparent: true, opacity: 0.9 }),
    foamCount
  );
  foamMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(foamMesh);
  const foam = [];
  for (let i = 0; i < foamCount; i++) {
    const s = foamSites[i % Math.max(1, foamSites.length)] || { x: 0, z: 40, y: 0.3 };
    foam.push({
      x: s.x + (Math.random() - 0.5) * 0.4,
      z: s.z + (Math.random() - 0.5) * 0.4,
      y: s.y,
      life: Math.random(),
      vx: (Math.random() - 0.5) * 0.3,
      vz: 0.2 + Math.random() * 0.3,
    });
  }

  const particleN = 900;
  const particles = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.12, 0.12, 0.12),
    new THREE.MeshLambertMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.85 }),
    particleN
  );
  particles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(particles);
  const parts = [];
  for (let i = 0; i < particleN; i++) {
    parts.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1 });
  }

  const dummy = new THREE.Object3D();

  const bucket = new THREE.Group();
  const bucketBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.2, 3.2), voxelMat(C.sky));
  bucket.add(bucketBody);
  bucket.position.set(-120, 11.2, 88);
  root.add(bucket);

  const flags = [];
  for (let i = 0; i < 9; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.7, 1.1), voxelMat(C.rainbow[i % 6]));
    f.position.set(-12 + i * 2.8, 11.6, -18.4);
    root.add(f);
    flags.push(f);
  }

  const boats = [];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Group();
    b.add(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 1.1), voxelMat(C.white)));
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.4, 1.6), voxelMat(i === 3 ? C.white : C.sky));
    sail.position.y = 1.4;
    b.add(sail);
    b.position.set(40 + i * 28, 0.1, -160 - i * 8);
    if (i === 3) b.scale.set(2.4, 1.6, 2.2);
    root.add(b);
    boats.push(b);
  }

  const clouds = [];
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Group();
    for (let k = 0; k < 7; k++) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(6 + (k % 3) * 2, 2.2, 4 + (k % 2) * 2),
        new THREE.MeshBasicMaterial({ color: 0xf7fbff })
      );
      box.position.set((k - 3) * 3.2, (k % 3) * 0.8, ((k * 3) % 5) - 2);
      c.add(box);
    }
    c.position.set(-80 + i * 30, 48 + (i % 3) * 4, -40 - i * 12);
    root.add(c);
    clouds.push(c);
  }

  const splashEmitters = [
    { x: 5, y: 1.4, z: -36, rate: 8 },
    { x: -4, y: 1.4, z: -38, rate: 7 },
    { x: 0, y: 1.2, z: -30, rate: 10 },
    { x: -120, y: 1.0, z: 88, rate: 4 },
    { x: 0, y: 2.6, z: 92, rate: 12 },
    { x: 98, y: 0.8, z: 10, rate: 9 },
    { x: -30, y: 2.2, z: -68, rate: 8 },
    { x: 24, y: 2.2, z: -72, rate: 8 },
  ];

  let spawnCursor = 0;
  function spawnParticle(x, y, z, spread = 1) {
    const p = parts[spawnCursor++ % particleN];
    p.x = x + (Math.random() - 0.5) * spread;
    p.y = y;
    p.z = z + (Math.random() - 0.5) * spread;
    p.vx = (Math.random() - 0.5) * 2.2;
    p.vy = 1.5 + Math.random() * 2.5;
    p.vz = (Math.random() - 0.5) * 2.2;
    p.life = 0;
    p.max = 0.6 + Math.random() * 0.7;
  }

  const fallMeshes = [];
  for (const f of falls) {
    const strips = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.7, 0.35),
        new THREE.MeshLambertMaterial({ color: 0xd8f8ff, transparent: true, opacity: 0.7 })
      );
      root.add(m);
      strips.push(m);
    }
    fallMeshes.push({ f, strips });
  }

  const state = {
    wavePhase: 0,
    bucketAngle: 0,
    countdown: 18,
  };

  function update(time, dt) {
    const cycle = 22;
    const wt = time % cycle;
    state.countdown = Math.max(0, cycle - wt);
    state.wavePhase = wt > 16 ? (wt - 16) / 6 : 0;

    for (const r of riders) {
      const ride = r.ride;
      if (ride.kind === 'funnel') {
        const u = ((time + ride.delay) % ride.period) / ride.period;
        const a = u * Math.PI * 8;
        const rad = 5.5 - u * 3.2;
        r.obj.visible = true;
        r.obj.position.set(ride.center.x + Math.cos(a) * rad, ride.center.y + Math.sin(u * Math.PI) * 2.2, ride.center.z + Math.sin(a) * rad);
        r.obj.rotation.y = a;
        continue;
      }
      if (ride.kind === 'bowl') {
        const u = ((time + ride.delay) % ride.period) / ride.period;
        const a = u * u * Math.PI * 10;
        const rad = 6.2 * (1 - u * 0.75);
        r.obj.visible = u < 0.92;
        r.obj.position.set(ride.center.x + Math.cos(a) * rad, 8.5 - u * 6, ride.center.z + Math.sin(a) * rad);
        continue;
      }
      if (ride.kind === 'halfpipe') {
        const u = ((time + ride.delay) % ride.period) / ride.period;
        const z = ride.center.z + Math.sin(u * Math.PI * 2) * 8;
        const wall = Math.abs(Math.sin(u * Math.PI * 2));
        r.obj.visible = true;
        r.obj.position.set(ride.center.x, 4.2 + wall * 6.5, z);
        r.obj.rotation.x = Math.cos(u * Math.PI * 2) * 0.6;
        continue;
      }
      const localT = (time + ride.delay + r.offset * ride.period) % ride.period;
      const fake = { ...ride, delay: 0 };
      const u = rideProgress({ ...ride, delay: 0 }, localT);
      if (u == null || !ride.curve) {
        r.obj.visible = false;
        continue;
      }
      const pose = poseOnRide(ride, u);
      if (!pose) {
        r.obj.visible = false;
        continue;
      }
      r.obj.visible = true;
      r.obj.position.copy(pose.p);
      const look = pose.p.clone().add(pose.tan);
      r.obj.lookAt(look);
      r.obj.rotateX(Math.PI / 2);
      if (u > 0.92 && Math.random() < 0.2) spawnParticle(pose.p.x, pose.p.y, pose.p.z, 1.4);
    }

    for (const rr of riverRings) {
      rr.t = (rr.t + dt * 0.018) % 1;
      const p = riverCenter(rr.t);
      const p2 = riverCenter((rr.t + 0.01) % 1);
      rr.obj.position.set(p.x, 0.28 + Math.sin(time * 2 + rr.t * 10) * 0.05, p.z);
      rr.obj.lookAt(p2.x, 0.28, p2.z);
    }

    for (const fl of poolFloats) {
      const wave = state.wavePhase > 0 ? Math.sin(fl.z * 0.2 - time * 2) * state.wavePhase * 0.4 : 0;
      fl.obj.position.y = 0.38 + Math.sin(time * 1.4 + fl.ph) * 0.08 + wave;
      fl.obj.position.z = fl.z + (state.wavePhase > 0.3 ? state.wavePhase * 4 : 0);
      fl.obj.rotation.z = Math.sin(time * 1.2 + fl.ph) * 0.08;
    }

    for (let i = 0; i < foam.length; i++) {
      const f = foam[i];
      f.life += dt * 0.35;
      if (f.life > 1) {
        f.life = 0;
        const s = foamSites[(i * 17 + Math.floor(time * 3)) % Math.max(1, foamSites.length)];
        if (s) { f.x = s.x; f.z = s.z; f.y = s.y; }
      }
      f.x += f.vx * dt;
      f.z += f.vz * dt * 0.3;
      const fade = 1 - f.life;
      dummy.position.set(f.x, f.y + Math.sin(time * 3 + i) * 0.03, f.z);
      dummy.scale.setScalar(0.6 + fade * 0.6);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      foamMesh.setMatrixAt(i, dummy.matrix);
    }
    foamMesh.instanceMatrix.needsUpdate = true;

    for (const em of splashEmitters) {
      if (Math.random() < em.rate * dt) spawnParticle(em.x, em.y, em.z, 1.2);
    }
    if (state.wavePhase > 0.4 && Math.random() < 0.6) {
      spawnParticle(-20 + Math.random() * 40, 0.5, 36 + Math.random() * 6, 3);
    }

    const bucketCycle = time % 16;
    let ang = 0;
    if (bucketCycle > 10 && bucketCycle < 11) ang = (bucketCycle - 10) * 0.3;
    else if (bucketCycle >= 11 && bucketCycle < 12.2) ang = 0.3 + (bucketCycle - 11) * 1.1;
    else if (bucketCycle >= 12.2 && bucketCycle < 14) ang = 1.6 * Math.max(0, 1 - (bucketCycle - 12.2) / 1.8) + Math.sin((bucketCycle - 12.2) * 10) * 0.08;
    bucket.rotation.z = ang;
    if (bucketCycle > 11 && bucketCycle < 13.2) {
      for (let k = 0; k < 4; k++) spawnParticle(-120, 10, 88, 2.5);
    }

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.life >= p.max) {
        dummy.scale.setScalar(0);
        dummy.position.set(0, -20, 0);
        dummy.updateMatrix();
        particles.setMatrixAt(i, dummy.matrix);
        continue;
      }
      p.life += dt;
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = 1 - p.life / p.max;
      dummy.position.set(p.x, p.y, p.z);
      dummy.scale.setScalar(Math.max(0.05, k));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      particles.setMatrixAt(i, dummy.matrix);
    }
    particles.instanceMatrix.needsUpdate = true;

    for (const fm of fallMeshes) {
      for (let i = 0; i < fm.strips.length; i++) {
        const u = ((time * 0.7 + i / fm.strips.length) % 1);
        const y = fm.f.y0 + (fm.f.y1 - fm.f.y0) * u;
        fm.strips[i].position.set(fm.f.x, y, fm.f.z);
      }
    }

    for (let i = 0; i < flags.length; i++) {
      flags[i].rotation.y = Math.sin(time * 3 + i) * 0.4;
    }
    for (let i = 0; i < boats.length; i++) {
      boats[i].position.x = 20 + ((time * (1.2 + i * 0.3) + i * 40) % 160);
      boats[i].position.y = 0.05 + Math.sin(time + i) * 0.08;
    }
    for (let i = 0; i < clouds.length; i++) {
      clouds[i].position.x = -100 + ((time * 1.5 + i * 40) % 220);
    }

    return state;
  }

  return { update, bucket, state };
}
