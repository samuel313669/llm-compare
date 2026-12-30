import * as THREE from 'three';

export function createDriftSmoke(scene) {
  const max = 120;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(max * 3);
  const life = new Float32Array(max);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xaaaaaa,
    size: 0.9,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  scene.add(points);
  let head = 0;

  return {
    emit(x, y, z) {
      const i = head % max;
      head++;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y + 0.15;
      positions[i * 3 + 2] = z;
      life[i] = 1;
      geo.attributes.position.needsUpdate = true;
    },
    update(dt) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt * 1.2;
        positions[i * 3 + 1] += dt * 0.6;
      }
      geo.attributes.position.needsUpdate = true;
      mat.opacity = 0.35 + Math.sin(performance.now() * 0.003) * 0.05;
    },
  };
}

export function createSkidMarks(scene, limit = 200) {
  const group = new THREE.Group();
  scene.add(group);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x111111,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const marks = [];

  return {
    add(x, z, yaw) {
      const seg = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.9), mat);
      seg.rotation.x = -Math.PI / 2;
      seg.rotation.z = yaw;
      seg.position.set(x, 0.13, z);
      group.add(seg);
      marks.push({ mesh: seg, t: 2.5 });
      while (marks.length > limit) {
        const old = marks.shift();
        group.remove(old.mesh);
        old.mesh.geometry.dispose();
      }
    },
    update(dt) {
      for (let i = marks.length - 1; i >= 0; i--) {
        marks[i].t -= dt;
        marks[i].mesh.material.opacity = Math.max(0, marks[i].t / 2.5) * 0.55;
        if (marks[i].t <= 0) {
          group.remove(marks[i].mesh);
          marks[i].mesh.geometry.dispose();
          marks.splice(i, 1);
        }
      }
    },
  };
}

export function createScreenShake(camera) {
  let trauma = 0;
  return {
    bump(amount = 0.35) {
      trauma = Math.min(1, trauma + amount);
    },
    update(dt) {
      if (trauma <= 0) return;
      trauma = Math.max(0, trauma - dt * 1.8);
      const shake = trauma * trauma;
      camera.position.x += (Math.random() - 0.5) * shake * 0.35;
      camera.position.y += (Math.random() - 0.5) * shake * 0.2;
    },
    getTrauma: () => trauma,
  };
}