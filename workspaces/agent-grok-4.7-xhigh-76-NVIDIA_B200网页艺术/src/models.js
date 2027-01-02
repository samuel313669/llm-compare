import * as THREE from "three";
import {
  makeDieTexture,
  makeSubstrateTexture,
  makeInterposerTexture,
} from "./textures.js";

export const PAL = {
  silicon: 0x1a2228,
  substrate: 0x101612,
  copper: 0xc9a36a,
  copperBright: 0xf0d7a2,
  hbm: 0x163834,
  hbmTop: 0x1f6f68,
  seam: 0xffe6b0,
  board: 0x0d1412,
  rack: 0x12161a,
  grace: 0x1c2420,
  power: 0xe08a3c,
  cool: 0x6ec8e0,
};

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function slab(w, d, h, r, mat) {
  const geo = new THREE.BoxGeometry(w, h, d, 1, 1, 1);
  geo.translate(0, h / 2, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function phys(opts) {
  return new THREE.MeshPhysicalMaterial({
    metalness: 0.4,
    roughness: 0.32,
    clearcoat: 0.45,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.05,
    ...opts,
  });
}

export function createPackage() {
  const root = new THREE.Group();
  root.name = "package";

  const mats = {
    substrate: phys({
      color: PAL.substrate,
      map: makeSubstrateTexture(),
      metalness: 0.55,
      roughness: 0.42,
    }),
    interposer: phys({
      color: 0x222a2e,
      map: makeInterposerTexture(),
      metalness: 0.7,
      roughness: 0.22,
      iridescence: 0.35,
    }),
    dieA: phys({
      color: 0xffffff,
      map: makeDieTexture(2),
      metalness: 0.18,
      roughness: 0.38,
      iridescence: 0.45,
      iridescenceIOR: 1.3,
      iridescenceThicknessRange: [100, 280],
      emissive: 0x1a140c,
      emissiveIntensity: 0.18,
    }),
    dieB: phys({
      color: 0xffffff,
      map: makeDieTexture(9),
      metalness: 0.18,
      roughness: 0.38,
      iridescence: 0.45,
      iridescenceIOR: 1.3,
      iridescenceThicknessRange: [100, 280],
      emissive: 0x1a140c,
      emissiveIntensity: 0.18,
    }),
    hbm: phys({
      color: PAL.hbm,
      metalness: 0.5,
      roughness: 0.3,
      iridescence: 0.4,
    }),
    hbmTop: phys({
      color: PAL.hbmTop,
      metalness: 0.28,
      roughness: 0.22,
      iridescence: 0.7,
      iridescenceIOR: 1.4,
      emissive: 0x1a6b66,
      emissiveIntensity: 0.35,
    }),
    copper: phys({
      color: PAL.copper,
      metalness: 1,
      roughness: 0.22,
      anisotropy: 0.7,
    }),
    spreader: phys({
      color: 0x6a675f,
      metalness: 0.92,
      roughness: 0.32,
      anisotropy: 0.55,
    }),
    seam: new THREE.MeshStandardMaterial({
      color: 0x3a2a14,
      emissive: PAL.copperBright,
      emissiveIntensity: 0.85,
      roughness: 0.4,
      metalness: 0.2,
    }),
  };

  const substrate = slab(6.6, 5.4, 0.16, 0.12, mats.substrate);
  substrate.position.y = 0;
  substrate.name = "substrate";

  const interposer = slab(5.7, 4.5, 0.07, 0.08, mats.interposer);
  interposer.position.y = 0.18;
  interposer.name = "interposer";

  const dieA = slab(2.15, 2.55, 0.055, 0.04, mats.dieA);
  dieA.position.set(-1.12, 0.28, 0);
  dieA.name = "dieA";
  const dieB = slab(2.15, 2.55, 0.055, 0.04, mats.dieB);
  dieB.position.set(1.12, 0.28, 0);
  dieB.name = "dieB";

  const seam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 2.5), mats.seam);
  seam.position.set(0, 0.34, 0);
  seam.name = "seam";

  const hbmGroup = new THREE.Group();
  hbmGroup.name = "hbm";
  const hbmPositions = [];
  for (const x of [-2.62, 2.62]) {
    for (const z of [-1.55, -0.52, 0.52, 1.55]) {
      hbmPositions.push([x, z]);
    }
  }
  hbmPositions.forEach(([x, z], i) => {
    const stack = new THREE.Group();
    stack.position.set(x, 0.28, z);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.06, 0.92), mats.hbm);
    stack.add(base);
    for (let k = 0; k < 8; k++) {
      const layer = new THREE.Mesh(
        new THREE.BoxGeometry(0.74, 0.045, 0.86),
        k === 7 ? mats.hbmTop : mats.hbm
      );
      layer.position.y = 0.06 + k * 0.052;
      stack.add(layer);
    }
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.03, 0.88), mats.hbmTop);
    cap.position.y = 0.5;
    stack.add(cap);
    stack.userData.index = i;
    hbmGroup.add(stack);
  });

  const spreader = slab(5.9, 4.7, 0.08, 0.1, mats.spreader);
  spreader.position.y = 0.92;
  spreader.name = "spreader";

  const bumps = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.035, 6, 6),
    mats.copper,
    18 * 16
  );
  const dummy = new THREE.Object3D();
  let bi = 0;
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 18; x++) {
      dummy.position.set(-2.9 + x * 0.34, -0.04, -2.4 + z * 0.32);
      dummy.updateMatrix();
      bumps.setMatrixAt(bi++, dummy.matrix);
    }
  }
  bumps.name = "bumps";

  root.add(substrate, interposer, dieA, dieB, seam, hbmGroup, spreader, bumps);
  root.userData.parts = { substrate, interposer, dieA, dieB, seam, hbmGroup, spreader, bumps };
  root.userData.mats = mats;
  return root;
}

export function createServer() {
  const root = new THREE.Group();
  root.name = "hgx";
  const boardMat = phys({ color: PAL.board, metalness: 0.45, roughness: 0.4 });
  const chipMat = phys({
    color: 0x1a2228,
    metalness: 0.5,
    roughness: 0.28,
    iridescence: 0.5,
  });
  const copper = phys({ color: PAL.copper, metalness: 1, roughness: 0.25 });
  const nvMat = phys({ color: 0x182028, metalness: 0.6, roughness: 0.3 });

  const board = slab(11.6, 9.4, 0.12, 0.1, boardMat);
  root.add(board);

  const gpuProto = createMiniPackage(chipMat, copper);
  const positions = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      positions.push([-3.9 + c * 2.6, 1.7 - r * 3.4]);
    }
  }
  positions.forEach(([x, z], i) => {
    const g = gpuProto.clone();
    g.position.set(x, 0.14, z);
    g.userData.gpuIndex = i;
    g.name = "gpu" + i;
    root.add(g);
  });

  for (let i = 0; i < 4; i++) {
    const sw = slab(1.1, 1.1, 0.16, 0.06, nvMat);
    sw.position.set(-1.8 + (i % 2) * 3.6, 0.16, -0.1 + Math.floor(i / 2) * 0.0);
    sw.position.z = i < 2 ? -0.15 : 0.15;
    root.add(sw);
  }

  const cpuL = slab(1.8, 1.8, 0.18, 0.08, copper);
  cpuL.position.set(-4.6, 0.16, 0);
  const cpuR = cpuL.clone();
  cpuR.position.x = 4.6;
  root.add(cpuL, cpuR);

  const traces = new THREE.Group();
  const lineMat = new THREE.LineBasicMaterial({
    color: PAL.copperBright,
    transparent: true,
    opacity: 0.55,
  });
  positions.forEach(([x, z]) => {
    const pts = [
      new THREE.Vector3(x, 0.22, z),
      new THREE.Vector3(x * 0.3, 0.22, z * 0.2),
      new THREE.Vector3(0, 0.22, 0),
    ];
    traces.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
  });
  traces.name = "nvlink";
  root.add(traces);
  root.userData.gpuPositions = positions;
  return root;
}

function createMiniPackage(chipMat, copper) {
  const g = new THREE.Group();
  const body = slab(2.1, 1.7, 0.08, 0.05, chipMat);
  g.add(body);
  const d1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.85), chipMat);
  d1.position.set(-0.38, 0.1, 0);
  const d2 = d1.clone();
  d2.position.x = 0.38;
  g.add(d1, d2);
  for (const x of [-0.82, 0.82]) {
    for (const z of [-0.45, 0.45]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.38), chipMat);
      h.position.set(x, 0.14, z);
      g.add(h);
    }
  }
  return g;
}

export function createGB200() {
  const root = new THREE.Group();
  root.name = "gb200";
  const boardMat = phys({ color: 0x101816, metalness: 0.5, roughness: 0.38 });
  const graceMat = phys({
    color: PAL.grace,
    metalness: 0.55,
    roughness: 0.26,
    iridescence: 0.3,
  });
  const copper = phys({ color: PAL.copper, metalness: 1, roughness: 0.24 });
  const chipMat = phys({ color: 0x1a2228, metalness: 0.5, roughness: 0.28, iridescence: 0.55 });

  const board = slab(7.4, 3.2, 0.1, 0.08, boardMat);
  root.add(board);
  const grace = slab(1.7, 1.7, 0.16, 0.08, graceMat);
  grace.position.set(0, 0.14, 0);
  root.add(grace);
  const g1 = createMiniPackage(chipMat, copper);
  g1.position.set(-2.3, 0.12, 0);
  const g2 = createMiniPackage(chipMat, copper);
  g2.position.set(2.3, 0.12, 0);
  root.add(g1, g2);
  const link = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.02, 0.06),
    new THREE.MeshBasicMaterial({ color: PAL.copperBright })
  );
  link.position.y = 0.2;
  root.add(link);
  return root;
}

export function createRack() {
  const root = new THREE.Group();
  root.name = "rack";
  const frameMat = phys({ color: PAL.rack, metalness: 0.7, roughness: 0.32 });
  const trayMat = phys({ color: 0x2a3338, metalness: 0.4, roughness: 0.42, emissive: 0x1a140c, emissiveIntensity: 0.12 });
  const switchMat = phys({ color: 0x243430, metalness: 0.45, roughness: 0.36, emissive: 0x0c2420, emissiveIntensity: 0.18 });
  const copper = phys({ color: PAL.copper, metalness: 1, roughness: 0.28 });
  const coolMat = phys({
    color: 0x1a3a42,
    metalness: 0.4,
    roughness: 0.2,
    transparent: true,
    opacity: 0.85,
  });

  const postGeo = new THREE.BoxGeometry(0.14, 12.4, 0.14);
  const postMat = phys({ color: 0x3a3428, metalness: 0.75, roughness: 0.28 });
  [[-1.7, -1.15], [1.7, -1.15], [-1.7, 1.15], [1.7, 1.15]].forEach(([x, z]) => {
    const p = new THREE.Mesh(postGeo, postMat);
    p.position.set(x, 6.2, z);
    root.add(p);
  });

  const trays = [];
  for (let i = 0; i < 27; i++) {
    const isSwitch = i % 3 === 2;
    const tray = slab(3.2, 2.15, 0.28, 0.04, isSwitch ? switchMat : trayMat);
    const lip = new THREE.Mesh(
      new THREE.BoxGeometry(3.22, 0.04, 0.06),
      new THREE.MeshBasicMaterial({ color: isSwitch ? 0x4fd1c5 : 0xc9a36a })
    );
    lip.position.set(0, 0.26, 1.08);
    tray.position.set(0, 0.4 + i * 0.44, 0);
    tray.userData.switch = isSwitch;
    tray.add(lip);
    root.add(tray);
    trays.push(tray);
    if (!isSwitch) {
      const gb = createGB200();
      gb.scale.setScalar(0.38);
      gb.position.set(0, 0.56 + i * 0.44, 0);
      root.add(gb);
    } else {
      const chip = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.7), copper);
      chip.position.set(0, 0.58 + i * 0.44, 0);
      root.add(chip);
    }
  }

  const manifoldL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 12.2, 12), coolMat);
  manifoldL.position.set(-1.85, 6.2, 0.9);
  const manifoldR = manifoldL.clone();
  manifoldR.position.x = 1.85;
  root.add(manifoldL, manifoldR);

  const spine = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 12.0, 1.8),
    new THREE.MeshBasicMaterial({ color: 0xc9a36a, transparent: true, opacity: 0.35 })
  );
  spine.position.set(0, 6.2, -1.2);
  spine.name = "spine";
  root.add(spine);

  const bus = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 0.18), copper);
  bus.position.set(0, 0.08, 1.2);
  root.add(bus);

  root.userData.trays = trays;
  return root;
}

export function createHall() {
  const root = new THREE.Group();
  root.name = "hall";
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 60),
    phys({ color: 0x0a0c0e, metalness: 0.3, roughness: 0.55 })
  );
  floor.rotation.x = -Math.PI / 2;
  root.add(floor);

  const proto = createRack();
  const racks = [];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 8; i++) {
      const r = proto.clone();
      r.position.set(-14 + i * 4.0, 0, row === 0 ? -4.2 : 4.2);
      r.rotation.y = row === 0 ? 0 : Math.PI;
      root.add(r);
      racks.push(r);
    }
  }
  root.userData.racks = racks;
  return root;
}

export function createCity(countX = 12, countZ = 16) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  geo.translate(0, 0.5, 0);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x243038,
    metalness: 0.22,
    roughness: 0.48,
    emissive: 0xc9a36a,
    emissiveIntensity: 0.22,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, countX * countZ * 2);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors = [];
  const dummy = new THREE.Object3D();
  let i = 0;
  for (const ox of [-1.12, 1.12]) {
    for (let z = 0; z < countZ; z++) {
      for (let x = 0; x < countX; x++) {
        dummy.position.set(
          ox - 0.95 + (x + 0.5) * (1.9 / countX),
          0.34,
          -1.15 + (z + 0.5) * (2.3 / countZ)
        );
        dummy.scale.set(1.7 / countX, 0.001, 2.1 / countZ);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        const c = new THREE.Color().setHSL(0.1, 0.35, 0.18 + ((x * 3 + z) % 5) * 0.03);
        mesh.setColorAt(i, c);
        colors.push(c.clone());
        i++;
      }
    }
  }
  mesh.userData = { countX, countZ, dummy, colors };
  mesh.name = "city";
  return mesh;
}

export function createComputeField(n = 48) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x2c3a42,
    metalness: 0.22,
    roughness: 0.4,
    emissive: 0xc9a36a,
    emissiveIntensity: 0.55,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, n * n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const dummy = new THREE.Object3D();
  let i = 0;
  const span = 2.2;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      dummy.position.set(-span / 2 + (x + 0.5) * (span / n), 0, -span / 2 + (z + 0.5) * (span / n));
      dummy.scale.setScalar(span / n * 0.72);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, new THREE.Color(0x2a3840));
      i++;
    }
  }
  mesh.name = "compute";
  mesh.userData.n = n;
  return mesh;
}

export function createParticles(count, color) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    seeds[i] = Math.random();
    positions[i * 3] = 0;
    positions[i * 3 + 1] = 0;
    positions[i * 3 + 2] = 0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("seed", new THREE.BufferAttribute(seeds, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSize: { value: 3.2 },
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 1 },
    },
    vertexShader: `
      attribute float seed;
      uniform float uTime;
      uniform float uSize;
      varying float vSeed;
      void main() {
        vSeed = seed;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(uSize * (0.55 + seed * 0.5) * (90.0 / max(0.4, -mv.z)), 1.0, 7.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying float vSeed;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float d = dot(p, p);
        if (d > 1.0) discard;
        float a = smoothstep(1.0, 0.1, d) * uOpacity;
        gl_FragColor = vec4(uColor * (0.7 + vSeed * 0.6), a);
      }
    `,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

export function createLoom() {
  const root = new THREE.Group();
  root.name = "loom";
  const warpMat = new THREE.LineBasicMaterial({ color: 0xf0d7a2, transparent: true, opacity: 0.0 });
  const weftMat = new THREE.LineBasicMaterial({ color: 0x7ee0d6, transparent: true, opacity: 0.0 });
  const warpMeshMat = new THREE.MeshBasicMaterial({ color: 0xf0d7a2, transparent: true, opacity: 0.0 });
  const weftMeshMat = new THREE.MeshBasicMaterial({ color: 0x4fd1c5, transparent: true, opacity: 0.0 });
  const n = 18;
  for (let i = 0; i < n; i++) {
    const x = -1.6 + (i / (n - 1)) * 3.2;
    const wg = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, 0, -1.6),
      new THREE.Vector3(x, 0, 1.6),
    ]);
    root.add(new THREE.Line(wg, warpMat));
    const warpBar = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 3.2), warpMeshMat);
    warpBar.position.set(x, 0.01, 0);
    root.add(warpBar);
    const z = -1.6 + (i / (n - 1)) * 3.2;
    const fg = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1.6, 0.01, z),
      new THREE.Vector3(1.6, 0.01, z),
    ]);
    root.add(new THREE.Line(fg, weftMat));
    const weftBar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.012, 0.012), weftMeshMat);
    weftBar.position.set(0, 0.02, z);
    root.add(weftBar);
  }
  const knots = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.018, 6, 6),
    new THREE.MeshBasicMaterial({ color: 0xc9a36a }),
    n * n
  );
  const dummy = new THREE.Object3D();
  let k = 0;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      dummy.position.set(-1.6 + (x / (n - 1)) * 3.2, 0.02, -1.6 + (z / (n - 1)) * 3.2);
      dummy.updateMatrix();
      knots.setMatrixAt(k++, dummy.matrix);
    }
  }
  root.add(knots);
  root.userData = { warpMat, weftMat, warpMeshMat, weftMeshMat, knots, n };
  return root;
}
