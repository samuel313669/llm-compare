import * as THREE from 'three';
import { resolveCircleAABB, vehicleAABB } from './collision.js';
import { HALF } from './config.js';

export function createVehicle() {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xe8334a,
    roughness: 0.35,
    metalness: 0.55,
  });
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 4.2), bodyMat);
  chassis.position.y = 0.65;
  chassis.castShadow = true;
  car.add(chassis);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 0.5, 2.2),
    new THREE.MeshStandardMaterial({ color: 0xc6283a, roughness: 0.4 }),
  );
  cabin.position.set(0, 1.05, -0.2);
  cabin.castShadow = true;
  car.add(cabin);

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.45, 1.4),
    new THREE.MeshStandardMaterial({
      color: 0x88ccee,
      transparent: true,
      opacity: 0.55,
      roughness: 0.1,
      metalness: 0.8,
    }),
  );
  glass.position.set(0, 1.08, 0.35);
  car.add(glass);

  const headL = makeLight(0xfff8e8, 0.2, 2.1);
  headL.position.set(-0.75, 0.6, 2.05);
  const headR = headL.clone();
  headR.position.x = 0.75;
  car.add(headL, headR);

  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xaa0000,
    emissive: 0x330000,
    emissiveIntensity: 0.2,
  });
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.2, 0.08), tailMat);
  tailL.position.set(-0.8, 0.55, -2.05);
  const tailR = tailL.clone();
  tailR.position.x = 0.8;
  car.add(tailL, tailR);
  car.userData.tailMeshes = [tailL, tailR];

  const wheels = [];
  const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.35, 12);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
  const positions = [
    [0.95, 0.42, 1.35, true],
    [-0.95, 0.42, 1.35, true],
    [0.95, 0.42, -1.35, false],
    [-0.95, 0.42, -1.35, false],
  ];
  for (const [x, y, z, steer] of positions) {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.rotation.z = Math.PI / 2;
    w.position.set(x, y, z);
    w.castShadow = true;
    w.userData.steer = steer;
    w.userData.roll = 0;
    car.add(w);
    wheels.push(w);
  }
  car.userData.wheels = wheels;

  car.userData.headMeshes = [headL, headR];

  return {
    mesh: car,
    state: {
      x: 0,
      z: 20,
      y: 0,
      yaw: Math.PI,
      speed: 0,
      vx: 0,
      vz: 0,
      steer: 0,
      pitch: 0,
      roll: 0,
    },
    physics: {
      maxSpeed: 38,
      accel: 28,
      brake: 35,
      turnRate: 2.4,
      grip: 7.5,
      driftGrip: 2.2,
      radius: 1.15,
    },
  };
}

function makeLight(color, emissiveIntensity, z) {
  return new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.22, 0.1),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity,
    }),
  );
}

export function updateVehicle(
  vehicle,
  input,
  dt,
  colliders,
  onCollision,
) {
  const { mesh, state, physics } = vehicle;
  const forward = input.forward;
  const brake = input.brake;
  const steerIn = input.steer;
  const handbrake = input.handbrake;

  let grip = handbrake ? physics.driftGrip : physics.grip;
  const speed = state.speed;

  if (forward > 0) {
    state.speed += physics.accel * forward * dt;
  }
  if (brake > 0) {
  state.speed -= physics.brake * brake * dt;
  }
  if (handbrake) {
    state.speed *= 1 - 3.5 * dt;
  }
  state.speed = THREE.MathUtils.clamp(state.speed, -14, physics.maxSpeed);

  const moving = Math.abs(speed) > 0.5;
  const turnScale = moving ? THREE.MathUtils.clamp(speed / 18, 0.35, 1.2) : 0;
  state.steer = THREE.MathUtils.lerp(
    state.steer,
    steerIn * physics.turnRate * turnScale,
    1 - Math.exp(-8 * dt),
  );
  if (Math.abs(steerIn) < 0.01 && moving) state.steer *= 1 - 4 * dt;

  state.yaw += state.steer * dt * (speed >= 0 ? 1 : -1);

  const fx = Math.sin(state.yaw);
  const fz = Math.cos(state.yaw);
  const targetVx = fx * speed;
  const targetVz = fz * speed;

  state.vx += (targetVx - state.vx) * grip * dt;
  state.vz += (targetVz - state.vz) * grip * dt;

  let nx = state.x + state.vx * dt;
  let nz = state.z + state.vz * dt;

  let hitAny = false;
  for (const box of colliders) {
    const res = resolveCircleAABB(nx, nz, physics.radius, box);
    if (res.hit) {
      hitAny = true;
      nx = res.x;
      nz = res.z;
      const dot = state.vx * res.nx + state.vz * res.nz;
      if (dot < 0) {
        state.vx -= res.nx * dot * 1.6;
        state.vz -= res.nz * dot * 1.6;
      }
      state.speed *= 0.55;
    }
  }

  const margin = physics.radius + 2;
  nx = THREE.MathUtils.clamp(nx, -HALF + margin, HALF - margin);
  nz = THREE.MathUtils.clamp(nz, -HALF + margin, HALF - margin);

  state.x = nx;
  state.z = nz;

  const accelPitch = forward > 0 ? -0.06 : brake > 0 ? 0.08 : 0;
  const rollTarget = -state.steer * 0.35 * THREE.MathUtils.clamp(Math.abs(speed) / 22, 0, 1);
  state.pitch = THREE.MathUtils.lerp(state.pitch, accelPitch, 1 - Math.exp(-6 * dt));
  state.roll = THREE.MathUtils.lerp(state.roll, rollTarget, 1 - Math.exp(-5 * dt));

  mesh.position.set(state.x, state.y, state.z);
  mesh.rotation.set(state.pitch, state.yaw, state.roll);

  const wheelSpin = speed * dt * 2.5;
  for (const w of mesh.userData.wheels) {
    w.userData.roll += wheelSpin;
    w.rotation.x = w.userData.roll;
    if (w.userData.steer) w.rotation.y = state.steer * 0.4;
  }

  const braking = brake > 0 || speed < -0.5;
  const tailInt = braking ? 1.4 : 0.2;
  for (const t of mesh.userData.tailMeshes) {
    t.material.emissiveIntensity = tailInt;
  }

  if (hitAny && onCollision) onCollision();

  const kmh = Math.abs(speed) * 3.6;
  return {
    speed,
    kmh,
    handbrake,
    drifting: handbrake && Math.abs(speed) > 6 && Math.abs(state.steer) > 0.3,
    braking,
    rearWheelWorld: getRearWheelPositions(mesh, state),
  };
}

function getRearWheelPositions(mesh, state) {
  const fx = Math.sin(state.yaw);
  const fz = Math.cos(state.yaw);
  const rx = -fz;
  const rz = fx;
  const back = -1.35;
  const spread = 0.95;
  return [
    {
      x: state.x + fx * back + rx * spread,
      z: state.z + fz * back + rz * spread,
    },
    {
      x: state.x + fx * back - rx * spread,
      z: state.z + fz * back - rz * spread,
    },
  ];
}

export function pushCone(cone, carX, carZ, speed) {
  const dx = cone.position.x - carX;
  const dz = cone.position.z - carZ;
  const d = Math.sqrt(dx * dx + dz * dz) || 1;
  const f = Math.min(12, Math.abs(speed) * 0.8);
  cone.userData.vel.x += (dx / d) * f;
  cone.userData.vel.z += (dz / d) * f;
  cone.userData.vel.y += 4 + Math.abs(speed) * 0.15;
}

export function updateCones(cones, dt, colliders) {
  for (const cone of cones) {
    const v = cone.userData.vel;
    v.y -= 18 * dt;
    cone.position.x += v.x * dt;
    cone.position.z += v.z * dt;
    cone.position.y += v.y * dt;
    if (cone.position.y < 0.6) {
      cone.position.y = 0.6;
      v.y = Math.abs(v.y) * 0.35;
      v.x *= 0.6;
      v.z *= 0.6;
    }
    cone.rotation.x += cone.userData.angVel.x * dt;
    cone.rotation.y += cone.userData.angVel.y * dt;
    cone.rotation.z += cone.userData.angVel.z * dt;

    for (const box of colliders) {
      const res = resolveCircleAABB(
        cone.position.x,
        cone.position.z,
        0.5,
        box,
      );
      if (res.hit) {
        cone.position.x = res.x;
        cone.position.z = res.z;
        v.x = res.nx * Math.abs(v.x) * 0.5;
        v.z = res.nz * Math.abs(v.z) * 0.5;
      }
    }
    v.x *= 1 - 1.2 * dt;
    v.z *= 1 - 1.2 * dt;
  }
}

export function updateCoins(coins, carX, carZ, dt, onCollect) {
  let collected = 0;
  for (const coin of coins) {
    if (coin.userData.collected) continue;
    coin.userData.phase += dt * 3;
    coin.position.y = 1.2 + Math.sin(coin.userData.phase) * 0.25;
    coin.rotation.z += dt * 2;
    const dx = coin.position.x - carX;
    const dz = coin.position.z - carZ;
    if (dx * dx + dz * dz < 2.2 * 2.2) {
      coin.userData.collected = true;
      coin.visible = false;
      collected++;
      if (onCollect) onCollect();
    }
  }
  return collected;
}

export function coneCarHits(cones, carX, carZ, radius = 2.2) {
  for (const cone of cones) {
    const dx = cone.position.x - carX;
    const dz = cone.position.z - carZ;
    if (dx * dx + dz * dz < radius * radius) return cone;
  }
  return null;
}