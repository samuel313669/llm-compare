import * as THREE from 'three';
import { createToonMaterial, SHARED_UNIFORMS, markDynamic, mergeStaticMeshes, mulberry32 } from './materials.js';
import { POND_CENTER } from './baseAndTerrain.js';

function createMapleLeafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.04);
  s.lineTo(0.02, -0.01);
  s.lineTo(0.08, -0.02);
  s.lineTo(0.045, 0.025);
  s.lineTo(0.09, 0.065);
  s.lineTo(0.03, 0.055);
  s.lineTo(0, 0.11);
  s.lineTo(-0.03, 0.055);
  s.lineTo(-0.09, 0.065);
  s.lineTo(-0.045, 0.025);
  s.lineTo(-0.08, -0.02);
  s.lineTo(-0.02, -0.01);
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

function createGinkgoLeafGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.045);
  s.lineTo(0.075, 0.045);
  s.quadraticCurveTo(0.04, 0.09, 0.008, 0.068);
  s.lineTo(0, 0.045);
  s.lineTo(-0.008, 0.068);
  s.quadraticCurveTo(-0.04, 0.09, -0.075, 0.045);
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

export function buildFoliageAndSky(scene, sunLight) {
  const group = new THREE.Group();
  group.name = 'FoliageAndSky';
  const rng = mulberry32(6606);

  // =========================================================================
  // 1. AUTUMN AFTERNOON SKY DOME WITH CIRRUS CLOUDS
  // =========================================================================
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: SHARED_UNIFORMS.uTime,
      uSunDir: SHARED_UNIFORMS.uSunDir,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        float h = clamp(vDir.y, -0.25, 1.0);
        vec3 zenith = vec3(0.24, 0.56, 0.90);
        vec3 midSky = vec3(0.50, 0.78, 0.96);
        vec3 horizon = vec3(0.84, 0.91, 0.95);
        vec3 col = mix(horizon, midSky, smoothstep(-0.14, 0.04, h));
        col = mix(col, zenith, smoothstep(0.04, 0.36, h));

        // Subtle warm glow near late-afternoon sun direction
        float sunDot = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.84, 0.56) * pow(sunDot, 10.0) * 0.38;

        // Wispy high cirrus clouds (卷云)
        vec2 cUv = vDir.xz / max(0.18, abs(vDir.y) + 0.16);
        float w1 = sin(cUv.x * 1.4 + uTime * 0.025 + sin(cUv.y * 1.8) * 1.2);
        float w2 = cos(cUv.y * 2.3 - cUv.x * 0.7 + uTime * 0.015);
        float cirrus = smoothstep(0.50, 0.84, (w1 + w2) * 0.5) * smoothstep(-0.02, 0.16, h);
        col = mix(col, vec3(0.99, 0.98, 0.96), cirrus * 0.50);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = markDynamic(new THREE.Mesh(new THREE.SphereGeometry(95, 28, 20), skyMat));
  group.add(skyDome);

  // =========================================================================
  // 2. SUNBEAM SHAFTS & FLOATING DUST MOTES (§10.2)
  // =========================================================================
  const shaftMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uOpacity: { value: 0.13 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vDist;
      void main() {
        vUv = uv;
        vDist = abs(uv.x - 0.5) * 2.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vUv;
      varying float vDist;
      void main() {
        float radial = pow(1.0 - clamp(vDist, 0.0, 1.0), 1.6);
        float vert = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
        gl_FragColor = vec4(1.0, 0.86, 0.54, radial * vert * uOpacity);
      }
    `,
  });

  // Two courtyard sunbeam shafts passing through Ginkgo crown onto courtyard & pond (avoiding studio front!)
  const sunShafts = [];
  const shaftSpecs = [
    { pos: new THREE.Vector3(-0.6, 4.8, 1.0), rot: new THREE.Euler(0.55, 0, -0.20), rTop: 0.75, rBot: 2.35, h: 10.5 },
    { pos: new THREE.Vector3(0.4, 4.5, 4.2), rot: new THREE.Euler(0.58, 0, -0.18), rTop: 0.65, rBot: 2.15, h: 10.0 },
    // Skylight shaft shining straight onto Orrery inside Atelier!
    { pos: new THREE.Vector3(-8.0, 4.05, -7.2), rot: new THREE.Euler(0.28, 0, -0.05), rTop: 0.62, rBot: 1.15, h: 3.1 },
  ];
  for (const sp of shaftSpecs) {
    const sh = markDynamic(new THREE.Mesh(
      new THREE.CylinderGeometry(sp.rTop, sp.rBot, sp.h, 16, 1, true),
      shaftMat.clone()
    ));
    sh.position.copy(sp.pos);
    sh.rotation.copy(sp.rot);
    group.add(sh);
    sunShafts.push(sh);
  }

  // Floating dust motes inside the courtyard sunbeams
  const dustCount = 45;
  const beamDust = [];
  const bDustGeo = new THREE.SphereGeometry(0.032, 5, 5);
  const bDustMat = new THREE.MeshBasicMaterial({
    color: 0xffe9a6,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < dustCount; i++) {
    const m = markDynamic(new THREE.Mesh(bDustGeo, bDustMat));
    group.add(m);
    beamDust.push({
      mesh: m,
      x0: -2.2 + rng() * 4.2,
      y0: 0.6 + rng() * 5.2,
      z0: -1.5 + rng() * 8.5,
      phase: rng() * Math.PI * 2,
    });
  }

  // =========================================================================
  // 3. ANCIENT SACRED GINKGO (御神木) at (-2.05, 3.25, -4.65)
  // =========================================================================
  const barkMat = createToonMaterial({ color: 0x5c4333, rimStrength: 0.25 });
  const ropeMat = createToonMaterial({ color: 0xcab178 });
  const shideMat = createToonMaterial({ color: 0xfbf8ef, side: THREE.DoubleSide });
  const ginkgoGoldMat = createToonMaterial({
    color: 0xf4bd34,
    rimStrength: 0.55,
    rimColor: 0xfff3a8,
    isFoliage: true,
    swayAmp: 0.045,
  });
  const ginkgoBrightMat = createToonMaterial({
    color: 0xfbd550,
    rimStrength: 0.6,
    rimColor: 0xffffca,
    isFoliage: true,
    swayAmp: 0.055,
  });

  const ginkgoGroup = new THREE.Group();
  ginkgoGroup.position.set(-2.05, 3.25, -4.65);

  const gTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.76, 5.2, 12), barkMat);
  gTrunk.position.y = 2.6;
  gTrunk.castShadow = true;
  gTrunk.receiveShadow = true;
  ginkgoGroup.add(gTrunk);

  // Shimenawa rope & white shide around Ginkgo trunk
  const gRope = new THREE.Mesh(new THREE.TorusGeometry(0.59, 0.10, 8, 22), ropeMat);
  gRope.rotation.x = Math.PI / 2;
  gRope.position.y = 1.65;
  ginkgoGroup.add(gRope);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    const sh = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28, 0.02), shideMat);
    sh.position.set(Math.cos(a) * 0.67, 1.48, Math.sin(a) * 0.67);
    sh.rotation.y = -a + Math.PI / 2;
    ginkgoGroup.add(sh);
  }

  // Major branches + sculpted layered golden canopy (height reaches ~Y=12.4, width < 1/3 base!)
  const gBranchSpecs = [
    [0, 4.4, 0, -1.2, 6.4, -0.6, 0.22],
    [0, 4.5, 0, 1.3, 6.5, 0.5, 0.22],
    [0, 4.7, 0, 0.2, 6.9, 1.1, 0.20],
    [0, 4.6, 0, -0.4, 7.1, -1.1, 0.20],
  ];
  for (const [x0, y0, z0, x1, y1, z1, r] of gBranchSpecs) {
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)]);
    const b = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, r, 7, false), barkMat);
    b.castShadow = true;
    ginkgoGroup.add(b);
  }

  const gCrownPuffs = [
    [0, 7.6, 0, 1.85], [-1.5, 6.5, -0.7, 1.45], [1.6, 6.7, 0.6, 1.42],
    [0.3, 7.2, 1.4, 1.38], [-0.6, 7.3, -1.3, 1.35],
    [-1.1, 8.2, 0.5, 1.25], [1.1, 8.1, -0.4, 1.22], [0.0, 8.85, 0.1, 1.28],
  ];
  gCrownPuffs.forEach(([px, py, pz, pr], idx) => {
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(pr, 1),
      idx % 2 === 0 ? ginkgoGoldMat : ginkgoBrightMat
    );
    puff.scale.set(1.18, 0.78, 1.12);
    puff.position.set(px, py, pz);
    puff.castShadow = true;
    puff.receiveShadow = true;
    ginkgoGroup.add(puff);
  });

  // Instanced fan-shaped Ginkgo leaves around outer canopy so leaf shape is unmistakable!
  const ginkgoLeafGeo = createGinkgoLeafGeometry();
  const ginkgoCanopyLeafMat = createToonMaterial({
    color: 0xfde05a,
    side: THREE.DoubleSide,
    isFoliage: true,
    swayAmp: 0.06,
    rimStrength: 0.65,
  });
  const gLeafCount = 320;
  const gCanopyLeaves = new THREE.InstancedMesh(ginkgoLeafGeo, ginkgoCanopyLeafMat, gLeafCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < gLeafCount; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 1.15 + rng() * 2.15;
    const h = 5.3 + rng() * 4.0;
    dummy.position.set(Math.cos(a) * rad, h, Math.sin(a) * rad);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    dummy.scale.setScalar(1.55 + rng() * 0.85);
    dummy.updateMatrix();
    gCanopyLeaves.setMatrixAt(i, dummy.matrix);
  }
  ginkgoGroup.add(gCanopyLeaves);
  group.add(ginkgoGroup);

  // =========================================================================
  // 4. AUTUMN MAPLE TREES, LEANING PINE, PERSIMMON, CAMELLIA, NANDINA, BAMBOO & CEDAR
  // =========================================================================
  const mapleCrimsonMat = createToonMaterial({
    color: 0xd13a2a,
    rimStrength: 0.58,
    rimColor: 0xff9b5e,
    isFoliage: true,
    swayAmp: 0.045,
  });
  const mapleOrangeMat = createToonMaterial({
    color: 0xec6c2d,
    rimStrength: 0.62,
    rimColor: 0xffcb78,
    isFoliage: true,
    swayAmp: 0.045,
  });

  function buildMapleTree(x, y, z, scale, mat) {
    const tg = new THREE.Group();
    tg.position.set(x, y, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.24 * scale, 2.3 * scale, 8), barkMat);
    trunk.position.y = 1.1 * scale;
    trunk.rotation.z = (rng() - 0.5) * 0.16;
    trunk.castShadow = true;
    tg.add(trunk);

    const puffs = [
      [0, 2.55, 0, 1.05], [-0.75, 2.25, 0.4, 0.78], [0.78, 2.32, -0.35, 0.80], [0.1, 2.9, 0.25, 0.72],
    ];
    for (const [px, py, pz, pr] of puffs) {
      const p = new THREE.Mesh(new THREE.DodecahedronGeometry(pr * scale, 1), mat);
      p.scale.set(1.25, 0.72, 1.15);
      p.position.set(px * scale, py * scale, pz * scale);
      p.castShadow = true;
      p.receiveShadow = true;
      tg.add(p);
    }
    group.add(tg);
  }

  // Maples framing corners & junctions (never blocking Torii, Gate, or Pond!)
  buildMapleTree(-10.8, 0, 10.3, 1.05, mapleCrimsonMat);
  buildMapleTree(-10.8, 0, 2.4, 0.95, mapleOrangeMat);
  buildMapleTree(10.85, 0, 10.8, 1.02, mapleOrangeMat);
  buildMapleTree(10.75, 0, 1.6, 1.08, mapleCrimsonMat);
  buildMapleTree(1.2, 3.26, -9.8, 0.92, mapleCrimsonMat);

  // Palmate Maple Leaf Instanced Accent Tufts around maples
  const mapleLeafGeo = createMapleLeafGeometry();
  const mapleLeafMat = createToonMaterial({
    color: 0xe64e34,
    side: THREE.DoubleSide,
    isFoliage: true,
    swayAmp: 0.06,
    rimStrength: 0.65,
  });
  const mCanopyLeaves = new THREE.InstancedMesh(mapleLeafGeo, mapleLeafMat, 220);
  const mCenters = [[-10.8, 2.5, 10.3], [-10.8, 2.3, 2.4], [10.85, 2.5, 10.8], [10.75, 2.6, 1.6]];
  for (let i = 0; i < 220; i++) {
    const c = mCenters[i % 4];
    const a = rng() * Math.PI * 2;
    const r = 0.55 + rng() * 1.25;
    dummy.position.set(c[0] + Math.cos(a) * r, c[1] + (rng() - 0.3) * 1.2, c[2] + Math.sin(a) * r);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    dummy.scale.setScalar(1.45 + rng() * 0.7);
    dummy.updateMatrix();
    mCanopyLeaves.setMatrixAt(i, dummy.matrix);
  }
  group.add(mCanopyLeaves);

  // Gnarled Leaning Pine over Pond (-4.6, 0, 4.7)
  const pineGroup = new THREE.Group();
  pineGroup.position.set(-4.6, 0, 4.7);
  const pineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.45, 1.35, 0.55),
    new THREE.Vector3(1.15, 2.15, 1.15),
    new THREE.Vector3(1.75, 2.35, 1.65),
  ]);
  const pineTrunk = new THREE.Mesh(new THREE.TubeGeometry(pineCurve, 12, 0.14, 7, false), barkMat);
  pineTrunk.castShadow = true;
  pineGroup.add(pineTrunk);
  const pineMat = createToonMaterial({ color: 0x3b6e41, rimStrength: 0.35, isFoliage: true, swayAmp: 0.03 });
  for (const [px, py, pz, pr] of [[0.65, 2.0, 0.65, 0.65], [1.45, 2.45, 1.45, 0.78], [1.95, 2.38, 1.75, 0.56]]) {
    const pad = new THREE.Mesh(new THREE.DodecahedronGeometry(pr, 1), pineMat);
    pad.scale.set(1.4, 0.45, 1.2);
    pad.position.set(px, py, pz);
    pad.castShadow = true;
    pineGroup.add(pad);
  }
  group.add(pineGroup);

  // Bare Persimmon Tree Loaded with Orange Persimmons (-3.65, 0, -9.85)
  const persimTree = new THREE.Group();
  persimTree.position.set(-3.65, 0, -9.85);
  const pTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.20, 3.1, 8), barkMat);
  pTrunk.position.y = 1.55;
  pTrunk.rotation.z = -0.1;
  persimTree.add(pTrunk);
  const persimMat = createToonMaterial({ color: 0xf16b22, rimStrength: 0.45 });
  for (let b = 0; b < 5; b++) {
    const a = (b * Math.PI * 2) / 5;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 1.45, 5), barkMat);
    br.position.set(Math.cos(a) * 0.45, 3.2, Math.sin(a) * 0.45);
    br.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
    persimTree.add(br);
    for (let k = 0; k < 3; k++) {
      const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), persimMat);
      fruit.position.set(
        Math.cos(a) * (0.45 + k * 0.28) + (rng() - 0.5) * 0.2,
        3.1 + k * 0.25 + rng() * 0.2,
        Math.sin(a) * (0.45 + k * 0.28) + (rng() - 0.5) * 0.2
      );
      persimTree.add(fruit);
    }
  }
  group.add(persimTree);

  // Pink Camellia & Scarlet-Berried Nandina by front-left fence
  const camShrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), pineMat);
  camShrub.position.set(-11.0, 0.42, 10.6);
  group.add(camShrub);
  const pinkMat = createToonMaterial({ color: 0xf2829c, rimStrength: 0.4 });
  for (let i = 0; i < 6; i++) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), pinkMat);
    fl.position.set(-11.0 + (rng() - 0.5) * 0.65, 0.55 + rng() * 0.3, 10.6 + (rng() - 0.5) * 0.55);
    group.add(fl);
  }
  const nandinaMat = createToonMaterial({ color: 0xd92e2e });
  for (let n = 0; n < 5; n++) {
    const nx = -5.2 + (rng() - 0.5) * 0.4;
    const nz = 10.8 + (rng() - 0.5) * 0.4;
    const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.72, 5), pineMat);
    st.position.set(nx, 0.36, nz);
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.065, 6, 6), nandinaMat);
    berry.position.set(nx, 0.72, nz);
    group.add(st, berry);
  }

  // Single Rear Row: Bamboo Grove behind Studio (X in [-11.5, -4.6], Z ~ -11.3)
  const bambooStalkMat = createToonMaterial({ color: 0x6f9e46, rimStrength: 0.35, isFoliage: true, swayAmp: 0.05 });
  const bambooLeafMat = createToonMaterial({ color: 0x86b355, rimStrength: 0.4, isFoliage: true, swayAmp: 0.07 });
  for (let bx = -11.4; bx <= -4.6; bx += 0.46) {
    const bh = 4.6 + rng() * 2.4;
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.062, bh, 7), bambooStalkMat);
    const bz = -11.45 + (rng() - 0.5) * 0.45;
    stalk.position.set(bx, bh / 2, bz);
    stalk.rotation.z = (rng() - 0.5) * 0.06;
    stalk.castShadow = true;
    group.add(stalk);
    const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), bambooLeafMat);
    tuft.scale.set(1.4, 0.65, 1.1);
    tuft.position.set(bx, bh - 0.2, bz);
    group.add(tuft);
  }

  // Single Rear Row: Cedar Forest behind Shrine (X in [-1.0, 11.4], Z ~ -11.3, terraceY=3.26)
  const cedarMat = createToonMaterial({ color: 0x355c3c, rimStrength: 0.32, isFoliage: true, swayAmp: 0.03 });
  const cedarMatLight = createToonMaterial({ color: 0x446d46, rimStrength: 0.35, isFoliage: true, swayAmp: 0.03 });
  for (let cx = -0.8; cx <= 11.4; cx += 1.05) {
    const ch = 4.2 + rng() * 2.2;
    const cz = -11.45 + (rng() - 0.5) * 0.4;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 1.4, 7), barkMat);
    trunk.position.set(cx, 3.26 + 0.7, cz);
    group.add(trunk);
    for (let t = 0; t < 4; t++) {
      const f = t / 3;
      const r = 0.92 * (1 - f * 0.58);
      const h = ch * (0.42 - f * 0.08);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), (t + Math.round(cx)) % 2 === 0 ? cedarMat : cedarMatLight);
      cone.position.set(cx, 3.26 + 1.35 + f * ch * 0.62, cz);
      cone.rotation.y = t * 0.4 + rng() * 0.4;
      cone.castShadow = true;
      group.add(cone);
    }
  }

  // Soft Drifting Forest Mist Layers behind Bamboo & Cedar with smooth elliptical alpha falloff (§2.7)
  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xf4f2eb) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        vec2 d = (vUv - 0.5) * vec2(2.0, 2.2);
        float alpha = pow(max(0.0, 1.0 - dot(d, d)), 2.2) * 0.28;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const mistPlanes = [];
  for (let m = 0; m < 4; m++) {
    const mp = markDynamic(new THREE.Mesh(new THREE.PlaneGeometry(11.5, 3.4), mistMat));
    mp.position.set(-5.0 + m * 4.5, 3.3 + (m % 2) * 1.2, -10.95 - (m % 2) * 0.35);
    group.add(mp);
    mistPlanes.push({ mesh: mp, x0: mp.position.x, phase: m * 1.5 });
  }

  // =========================================================================
  // 5. CONTINUOUS FALLING LEAVES, ACCUMULATION & STREAM LEAVES (§13.2)
  // =========================================================================
  const fallCount = 90;
  const fallingMaple = new THREE.InstancedMesh(mapleLeafGeo, mapleLeafMat, fallCount);
  const fallingGinkgo = new THREE.InstancedMesh(ginkgoLeafGeo, ginkgoCanopyLeafMat, fallCount);
  group.add(fallingMaple, fallingGinkgo);

  const leafParticles = [];
  for (let i = 0; i < fallCount * 2; i++) {
    const isMaple = i < fallCount;
    leafParticles.push({
      isMaple,
      idx: i % fallCount,
      x0: isMaple ? -10 + rng() * 20 : -5.5 + rng() * 7.0,
      z0: isMaple ? -9 + rng() * 19 : -8.0 + rng() * 9.5,
      yTop: isMaple ? 4.5 + rng() * 3.5 : 9.2 + rng() * 3.0,
      period: 8.5 + rng() * 5.0,
      phase: rng() * 20,
      spinRate: 2.2 + rng() * 2.5,
      swayFreq: 2.4 + rng() * 1.6,
      landY: 0.04,
    });
  }

  // Pre-settled + gradually accumulating fallen leaves on ground, stairs & pond!
  const settledCount = 120;
  const settledLeaves = new THREE.InstancedMesh(ginkgoLeafGeo, ginkgoCanopyLeafMat, settledCount);
  const settledMaple = new THREE.InstancedMesh(mapleLeafGeo, mapleLeafMat, settledCount);
  group.add(settledLeaves, settledMaple);

  const settledSpecs = [];
  for (let i = 0; i < settledCount * 2; i++) {
    const isMaple = i < settledCount;
    let sx, sy, sz;
    if (!isMaple && i % 3 !== 0) {
      // Thick carpet under Ginkgo & around bench
      sx = -3.8 + rng() * 4.5;
      sz = -6.0 + rng() * 4.5;
      sy = sz < -4.0 && sx > -2.2 ? 3.29 : 0.04;
    } else if (i % 5 === 0) {
      // On stone stairs!
      const stepIdx = Math.floor(rng() * 14);
      sx = 7.0 + rng() * 2.0;
      sy = 0.25 + (stepIdx / 13) * 3.02;
      sz = 2.7 - stepIdx * 0.56;
    } else if (i % 7 === 0) {
      // Floating on pond surface!
      const a = -0.3 - rng() * 2.6;
      const r = 0.8 + rng() * 2.3;
      sx = POND_CENTER.x + Math.cos(a) * r;
      sz = POND_CENTER.y + Math.sin(a) * r;
      sy = -0.02;
    } else {
      sx = -10.5 + rng() * 21;
      sz = -9.5 + rng() * 20;
      sy = sz < -4.0 && sx > -2.2 ? 3.29 : 0.04;
      if (sx < -4.5 && sz < -1.2 && sz > -10.2) sy = 1.16; // veranda
    }
    settledSpecs.push({
      isMaple,
      idx: i % settledCount,
      x: sx,
      y: sy,
      z: sz,
      rotY: rng() * Math.PI * 2,
      appearTime: i < 140 ? 0.0 : ((i - 140) / 100) * 75.0,
    });
  }

  // Stream-carried leaves drifting along water path from Chozuya waterfall to Pond!
  const streamLeafCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(1.38, 0.08, -3.7),
    new THREE.Vector3(0.95, 0.08, -1.8),
    new THREE.Vector3(0.22, 0.08, -0.1),
    new THREE.Vector3(-0.06, 0.08, 1.4),
    new THREE.Vector3(-0.22, 0.08, 3.8),
    new THREE.Vector3(-0.32, 0.01, 6.4),
    new THREE.Vector3(-0.65, -0.02, 7.9),
  ]);
  const streamLeaves = [];
  for (let i = 0; i < 8; i++) {
    const lf = markDynamic(new THREE.Mesh(mapleLeafGeo, mapleLeafMat));
    lf.rotation.x = -Math.PI / 2;
    lf.scale.setScalar(1.35);
    group.add(lf);
    streamLeaves.push({ mesh: lf, phase: i / 8 });
  }

  mergeStaticMeshes(group);
  scene.add(group);

  // =========================================================================
  // DETERMINISTIC ATMOSPHERE, WIND GUST & CLOUD CONTROLLER
  // =========================================================================
  function getGustWave(t) {
    // Smooth periodic wind gusts passing from Torii (+X, +Z) to Atelier (-X, -Z)
    // Tour highlights gusts around t = 28s & t = 67.5s
    const cycle = t % 38.0;
    const g1 = Math.exp(-Math.pow((cycle - 28.0) / 3.2, 2));
    const g2 = Math.exp(-Math.pow((t - 67.5) / 2.8, 2));
    const strength = Math.max(g1, g2);
    // Wavefront sweeps from +16 down to -16 across (x + z)
    const frontCoord = 14.0 - ((cycle - 24.0) / 8.5) * 28.0;
    const front2 = 14.0 - ((t - 64.5) / 7.0) * 28.0;
    return { strength, frontCoord, g1, g2, front2 };
  }

  function gustAt(x, z, t) {
    const w = getGustWave(t);
    const d1 = Math.exp(-Math.pow((x + z - w.frontCoord) / 5.5, 2)) * w.g1;
    const d2 = Math.exp(-Math.pow((x + z - w.front2) / 5.5, 2)) * w.g2;
    return Math.min(1.0, Math.max(d1, d2) + 0.08 * Math.sin(t * 0.7));
  }

  function getCloudState(t) {
    // Smooth cloud sweeps overhead around t = 37s and vividly around t = 75s (Orrery shot!)
    const c1 = Math.exp(-Math.pow((t - 37.0) / 4.2, 2)) * 0.65;
    const c2 = Math.exp(-Math.pow((t - 75.5) / 4.5, 2)) * 0.92;
    const strength = Math.min(1.0, Math.max(c1, c2));
    // Sweeps across (-8, -6) during c2
    const cx = c2 >= c1 ? -8.0 + (t - 75.5) * 2.2 : 1.0 + (t - 37.0) * 2.5;
    const cz = c2 >= c1 ? -6.5 + (t - 75.5) * 1.1 : 1.5 + (t - 37.0) * 1.0;
    return { strength, cx, cz };
  }

  function update(t) {
    const w = getGustWave(t);
    SHARED_UNIFORMS.uGustStrength.value = w.strength;

    const cs = getCloudState(t);
    SHARED_UNIFORMS.uCloudStrength.value = cs.strength;
    SHARED_UNIFORMS.uCloudCenter.value.set(cs.cx, cs.cz);

    // Attenuate sunLight & sunbeam shafts during cloud cover
    if (sunLight) {
      sunLight.intensity = 2.45 * (1.0 - cs.strength * 0.62);
    }
    for (const sh of sunShafts) {
      sh.material.uniforms.uOpacity.value = 0.13 * (1.0 - cs.strength * 0.80);
    }
    for (const bd of beamDust) {
      bd.mesh.position.set(
        bd.x0 + Math.sin(t * 0.55 + bd.phase) * 0.25 - w.strength * 0.35,
        bd.y0 + Math.cos(t * 0.42 + bd.phase) * 0.18,
        bd.z0 + Math.sin(t * 0.48 + bd.phase * 1.3) * 0.22
      );
      bd.mesh.visible = cs.strength < 0.72;
    }

    // Forest mist gentle drift
    for (const mp of mistPlanes) {
      mp.mesh.position.x = mp.x0 + Math.sin(t * 0.18 + mp.phase) * 0.85;
    }

    // Falling leaves (Maple spins & spirals; Ginkgo rocks side-to-side!)
    for (const lp of leafParticles) {
      const u = ((t + lp.phase) % lp.period) / lp.period;
      const y = lp.yTop * (1.0 - u) + lp.landY * u;
      const windPush = w.strength * u * 2.2;
      if (lp.isMaple) {
        const px = lp.x0 + Math.cos(t * 1.4 + lp.phase) * (0.45 + w.strength * 0.6) - windPush;
        const pz = lp.z0 + Math.sin(t * 1.2 + lp.phase) * (0.45 + w.strength * 0.4) - windPush * 0.5;
        dummy.position.set(px, y, pz);
        dummy.rotation.set(t * lp.spinRate, t * lp.spinRate * 0.8, t * lp.spinRate * 0.5);
        dummy.scale.setScalar(1.25);
        dummy.updateMatrix();
        fallingMaple.setMatrixAt(lp.idx, dummy.matrix);
      } else {
        // Ginkgo sways side to side like a falling fan leaf!
        const sway = Math.sin(t * lp.swayFreq + lp.phase) * (0.55 + w.strength * 0.8);
        const px = lp.x0 + sway - windPush;
        const pz = lp.z0 + Math.cos(t * 0.9 + lp.phase) * 0.32 - windPush * 0.4;
        dummy.position.set(px, y, pz);
        dummy.rotation.set(0.5 * Math.cos(t * lp.swayFreq), lp.phase, Math.sin(t * lp.swayFreq + lp.phase) * 0.95);
        dummy.scale.setScalar(1.3);
        dummy.updateMatrix();
        fallingGinkgo.setMatrixAt(lp.idx, dummy.matrix);
      }
    }
    fallingMaple.instanceMatrix.needsUpdate = true;
    fallingGinkgo.instanceMatrix.needsUpdate = true;

    // Accumulated ground/stairs/pond leaves
    for (const sp of settledSpecs) {
      const visible = t >= sp.appearTime;
      dummy.position.set(sp.x, sp.y, sp.z);
      dummy.rotation.set(-Math.PI / 2, 0, sp.rotY);
      dummy.scale.setScalar(visible ? 1.25 : 0.0001);
      dummy.updateMatrix();
      if (sp.isMaple) settledMaple.setMatrixAt(sp.idx, dummy.matrix);
      else settledLeaves.setMatrixAt(sp.idx, dummy.matrix);
    }
    settledMaple.instanceMatrix.needsUpdate = true;
    settledLeaves.instanceMatrix.needsUpdate = true;

    // Stream-carried leaves flowing down from Chozuya -> Arch Bridge -> Pond!
    for (const sl of streamLeaves) {
      const u = (t * 0.065 + sl.phase) % 1.0;
      const pt = streamLeafCurve.getPoint(u);
      sl.mesh.position.copy(pt);
      sl.mesh.rotation.z = t * 0.8 + sl.phase * 6.0;
    }
  }

  return { group, update, gustAt, getCloudState };
}
