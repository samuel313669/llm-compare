import * as THREE from 'three';

const mats = {};
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!mats[key]) {
    mats[key] = new THREE.MeshStandardMaterial({
      color, metalness: opts.metal ?? 0.35, roughness: opts.rough ?? 0.42,
      emissive: opts.emissive ?? 0x000000, emissiveIntensity: opts.ei ?? 0.6,
      transparent: !!opts.transparent, opacity: opts.opacity ?? 1,
    });
  }
  return mats[key];
}

function add(g, mesh, x = 0, y = 0, z = 0) {
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
  return mesh;
}

export function makeTower(type, lv = 1, branch = null, facing = 0) {
  const g = new THREE.Group();
  g.userData.kind = 'tower';
  if (type === 'firewall') {
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 0.22, 8), mat(0x1b4f72, { metal: 0.6 })), 0, 0.12, 0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.28), mat(0x3ee0ff, { emissive: 0x14607a, ei: 0.8 })), 0, 0.7, 0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.22), mat(0x7af0ff, { emissive: 0x1a88aa })), 0, 1.15, 0.04);
    if (lv >= 2) add(g, new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 8, 16), mat(0xffffff, { emissive: 0x88eeff })), 0, 1.45, 0);
    g.userData.muzzle = new THREE.Vector3(0, 0.9, 0.4);
  } else if (type === 'honeypot') {
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.58, 0.7, 10), mat(0xc9842a, { emissive: 0x5a3208 })), 0, 0.4, 0);
    add(g, new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 10), mat(0xffc857, { emissive: 0x885510, transparent: true, opacity: 0.9 })), 0, 0.95, 0);
    add(g, new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 8, 18), mat(0xffe6a8, { emissive: 0xaa7722 })), 0, 0.72, 0).rotation.x = Math.PI / 2;
    if (lv >= 2) {
      const col = branch === 'mirror' ? 0x9ad0ff : 0xff8a4c;
      add(g, new THREE.Mesh(new THREE.OctahedronGeometry(0.22), mat(col, { emissive: col })), 0, 1.4, 0);
    }
  } else if (type === 'airgap') {
    add(g, new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 1.15), mat(0x3a3320)), 0, 0.1, 0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.9), mat(0xd4b15a, { metal: 0.7, emissive: 0x4a3a10 })), -0.38, 0.7, 0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.15, 0.9), mat(0xd4b15a, { metal: 0.7, emissive: 0x4a3a10 })), 0.38, 0.7, 0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.16, 0.2), mat(0xffe08a, { emissive: 0x886611 })), 0, 1.2, 0);
    if (lv >= 2) add(g, new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 1.05), mat(0xfff1c2, { emissive: 0xaa8833 })), 0, 1.38, 0);
  } else if (type === 'interceptor') {
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.28, 8), mat(0x243044)), 0, 0.16, 0);
    const head = new THREE.Group();
    add(head, new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.7), mat(0x8ecbff, { emissive: 0x1a4a77 })), 0, 0.55, 0);
    const barrel = add(head, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.9, 8), mat(0xdfefff, { metal: 0.8 })), 0, 0.55, 0.55);
    barrel.rotation.x = Math.PI / 2;
    if (lv >= 2) {
      const col = branch === 'pierce' ? 0xff6b8a : 0x7dffb3;
      add(head, new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.7), mat(col, { emissive: col })), 0.28, 0.55, 0.4);
    }
    head.rotation.y = facing;
    g.add(head);
    g.userData.head = head;
  } else if (type === 'sandbox') {
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.2, 6), mat(0x1d3b32)), 0, 0.12, 0);
    add(g, new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12, 0, Math.PI * 2, 0, Math.PI / 1.6), mat(0x7dffb3, { transparent: true, opacity: 0.55, emissive: 0x1a6644 })), 0, 0.28, 0);
    add(g, new THREE.Mesh(new THREE.OctahedronGeometry(0.22), mat(0xd8ffe9, { emissive: 0x33aa77 })), 0, 0.7, 0);
    if (lv >= 2) add(g, new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.05, 8, 20), mat(0xb8ffd8, { emissive: 0x228855 })), 0, 0.35, 0).rotation.x = Math.PI / 2;
  } else if (type === 'repair') {
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.9, 8), mat(0xe8f4ff, { metal: 0.2, rough: 0.35 })), 0, 0.5, 0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 0.12), mat(0x3dff9a, { emissive: 0x118844 })), 0, 0.85, 0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.55), mat(0x3dff9a, { emissive: 0x118844 })), 0, 0.85, 0);
    add(g, new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mat(0xffffff, { emissive: 0x66ffcc })), 0, 1.15, 0);
    if (lv >= 2) add(g, new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.05, 8, 16), mat(0x9dffd0, { emissive: 0x22aa66 })), 0, 0.5, 0).rotation.x = Math.PI / 2;
  }
  g.userData.baseY = 0;
  return g;
}

export function makeEnemy(type, revealed = true) {
  const g = new THREE.Group();
  g.userData.kind = 'enemy';
  if (type === 'worm') {
    for (let i = 0; i < 5; i++) {
      const s = 0.22 - i * 0.02;
      add(g, new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), mat(0xff4d8d, { emissive: 0x661133 })), 0, 0.28, -i * 0.28);
    }
    add(g, new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.28, 8), mat(0xffd0e0, { emissive: 0xaa3355 })), 0, 0.3, 0.28).rotation.x = Math.PI / 2;
  } else if (type === 'flood') {
    add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.48, 0), mat(0xff5a3c, { emissive: 0x771100 })), 0, 0.5, 0);
    add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), mat(0xffb199, { emissive: 0x883311 })), 0.28, 0.42, 0.1);
    add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), mat(0xff8866, { emissive: 0x662200 })), -0.26, 0.38, -0.08);
  } else if (type === 'trojan') {
    const body = add(g, new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.38, 0.7), mat(revealed ? 0xc084ff : 0x8aa0b8, { emissive: revealed ? 0x4a1877 : 0x223344 })), 0, 0.32, 0);
    g.userData.body = body;
    if (revealed) {
      add(g, new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 6), mat(0xff66aa, { emissive: 0x881144 })), 0.22, 0.32, 0.4).rotation.x = Math.PI / 2;
      add(g, new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 6), mat(0xff66aa, { emissive: 0x881144 })), -0.22, 0.32, 0.4).rotation.x = Math.PI / 2;
    }
  } else if (type === 'ransom') {
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.7, 0.4), mat(0xffcc33, { emissive: 0x665500 })), 0, 0.5, 0);
    add(g, new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.05, 8, 12), mat(0x222222)), 0, 0.78, 0.18);
    add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6), mat(0xffeeaa, { emissive: 0xaa8800 })), 0.28, 0.7, 0);
  } else if (type === 'hotspot') {
    add(g, new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), mat(0x66f0ff, { emissive: 0x117788, transparent: true, opacity: 0.85 })), 0, 1.35, 0);
    add(g, new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.04, 8, 16), mat(0xb8ffff, { emissive: 0x33aacc })), 0, 1.35, 0).rotation.x = Math.PI / 2;
    g.userData.fly = true;
  } else if (type === 'packer') {
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7), mat(0x8899aa, { metal: 0.6 })), 0, 0.4, 0);
    add(g, new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.78), mat(0xdde6ee, { emissive: 0x445566 })), 0, 0.72, 0);
  } else if (type === 'wan') {
    add(g, new THREE.Mesh(new THREE.IcosahedronGeometry(0.95, 1), mat(0x7a3cff, { emissive: 0x2a1066 })), 0, 1.0, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      add(g, new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mat(0xff4d8d, { emissive: 0x661133 })), Math.cos(a) * 1.1, 0.7, Math.sin(a) * 1.1);
    }
  } else if (type === 'mirage') {
    add(g, new THREE.Mesh(new THREE.OctahedronGeometry(0.9), mat(0x66d0ff, { emissive: 0x114466, transparent: true, opacity: 0.8 })), 0, 1.05, 0);
    add(g, new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 8, 24), mat(0xffffff, { emissive: 0x88ccff })), 0, 1.05, 0).rotation.x = Math.PI / 2.4;
  } else if (type === 'shade') {
    add(g, new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.6, 7), mat(0x1a1020, { emissive: 0x3a1044 })), 0, 0.9, 0);
    add(g, new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), mat(0xff3355, { emissive: 0xaa1122 })), 0, 1.55, 0.15);
    add(g, new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.05, 8, 18), mat(0xaa66ff, { emissive: 0x552288 })), 0, 0.4, 0).rotation.x = Math.PI / 2;
  }
  return g;
}

export function makeIsolator() {
  const g = new THREE.Group();
  add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.4, 0.9, 6), mat(0xffaa44, { emissive: 0x663300 })), 0, 0.5, 0);
  add(g, new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.7), mat(0xffe0aa, { emissive: 0x885511 })), 0, 1.0, 0);
  return g;
}

export function animateModel(obj, t, state) {
  const k = obj.userData.kind;
  if (k === 'enemy') {
    obj.position.y = (obj.userData.fly ? 0 : 0) + Math.sin(t * 8 + (obj.userData.eid || 0)) * 0.05;
    obj.rotation.z = Math.sin(t * 6) * 0.08;
    if (state?.hit) obj.scale.setScalar(1 + Math.sin(t * 40) * 0.06);
    else obj.scale.setScalar(1);
  } else if (k === 'tower') {
    if (obj.userData.head && state?.facing != null) obj.userData.head.rotation.y = state.facing;
    obj.rotation.y += 0; 
    const core = obj.children[1];
    if (core) core.position.y += Math.sin(t * 3) * 0.002;
  }
}
