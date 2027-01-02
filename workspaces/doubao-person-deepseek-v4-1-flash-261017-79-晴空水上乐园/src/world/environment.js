import * as THREE from 'three';
import { VoxelBuilder, PAL, mulberry32, hash01 } from '../core/voxel.js';
import { mountainHeight, MOUNTAIN } from './layout.js';

export const SEA_Y = -0.82;

export function createSea(scene) {
  const uniforms = { uTime: { value: 0 } };
  const geo = new THREE.PlaneGeometry(2600, 2200, 72, 60);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec3 p = position;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        float swell = sin(wp.x * 0.035 + uTime * 0.55) * 0.22
                    + sin(wp.z * 0.048 - uTime * 0.42) * 0.16
                    + sin((wp.x + wp.z) * 0.08 + uTime * 0.8) * 0.08;
        wp.y += swell;
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }

      void main() {
        vec2 p = vWorld.xz;
        vec2 q = max(abs(p - vec2(-17.5, 55.0)) - vec2(197.5, 187.0), 0.0);
        float dLand = length(q);
        float shallow = exp(-dLand / 42.0);
        vec3 deep = vec3(0.035, 0.38, 0.74);
        vec3 mid = vec3(0.08, 0.58, 0.86);
        vec3 shal = vec3(0.34, 0.9, 0.86);
        vec3 col = mix(deep, mid, smoothstep(0.0, 150.0, dLand));
        col = mix(col, shal, shallow * 0.92);

        // gentle horizontal wave bands
        float w1 = noise(p * 0.035 + vec2(uTime * 0.22, -uTime * 0.14));
        float w2 = noise(p * 0.09 - vec2(uTime * 0.3, uTime * 0.1));
        col += vec3(0.1, 0.18, 0.16) * (w1 - 0.5) * 0.55;
        col += vec3(0.1, 0.16, 0.14) * (w2 - 0.5) * 0.35;

        // shore foam lines
        float bands = sin(dLand * 0.55 - uTime * 0.9 + noise(p * 0.12) * 3.0) * 0.5 + 0.5;
        float foam = smoothstep(0.62, 0.95, bands) * exp(-dLand / 24.0);
        foam += (1.0 - smoothstep(0.0, 5.0, dLand)) * 0.65;
        col = mix(col, vec3(0.96, 1.0, 1.0), clamp(foam, 0.0, 1.0));

        // sun glints
        vec2 g = floor(p * 0.55);
        float sp = hash(g + floor(uTime * 1.6));
        float twinkle = step(0.988, sp) * smoothstep(0.3, 0.9, w2);
        col += vec3(1.0, 0.94, 0.75) * twinkle * 0.65;

        // atmospheric fade into the horizon fog
        float dist = length(vWorld - cameraPosition);
        vec3 fogCol = vec3(0.66, 0.88, 1.0);
        col = mix(col, fogCol, smoothstep(420.0, 1350.0, dist));

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(260, SEA_Y, -320);
  mesh.receiveShadow = false;
  scene.add(mesh);
  return {
    mesh,
    update(t) {
      uniforms.uTime.value = t;
    },
  };
}

function addSailboat(scale = 1.4, hullColor = PAL.white, sailAccent = PAL.sky) {
  const b = new VoxelBuilder();
  // stepped hull
  b.box(-3.0, 0.0, -1.15, 2.4, 1.0, 1.15, hullColor, 'gloss');
  b.box(2.4, 0.25, -0.85, 3.6, 0.95, 0.85, hullColor, 'gloss');
  b.box(3.6, 0.42, -0.45, 4.4, 0.9, 0.45, hullColor, 'gloss');
  b.box(-2.8, 0.82, -1.05, 2.2, 1.2, 1.05, PAL.skyPale, 'gloss');
  // stripe
  b.box(-2.5, 0.5, -1.2, 2.2, 0.74, 1.2, sailAccent, 'gloss');
  // cabin
  b.box(-1.5, 1.1, -0.55, 0.5, 1.85, 0.55, PAL.white, 'matte');
  b.box(-1.2, 1.55, -0.62, 0.2, 1.85, 0.62, PAL.glassBlue, 'gloss');
  // mast
  b.box(-0.15, 1.8, -0.12, 0.15, 10.8, 0.12, PAL.warmWhite, 'matte');
  // main sail stepped triangle
  for (let i = 0; i < 9; i++) {
    const y0 = 2.2 + i * 0.86;
    const w = (9 - i) * 0.48;
    b.box(-0.1, y0, -0.08, 0.4 + w, y0 + 0.88, 0.08, i === 5 ? sailAccent : PAL.white, 'matte', { flat: true, jitter: 0.01 });
  }
  // jib
  for (let i = 0; i < 6; i++) {
    const y0 = 2.3 + i * 0.72;
    const w = (6 - i) * 0.4;
    b.box(0.4, y0, -0.07, 0.4 + w, y0 + 0.74, 0.07, i % 3 === 1 ? PAL.skyPale : PAL.warmWhite, 'matte', { flat: true, jitter: 0.01 });
  }
  // flag
  b.box(0.15, 10.4, -0.08, 1.1, 11.05, 0.08, PAL.coral, 'matte');
  const group = b.toGroup({ castShadow: true, receiveShadow: true });
  group.scale.setScalar(scale);
  return group;
}

function addCruiseShip() {
  const b = new VoxelBuilder();
  // hull (long axis x)
  b.box(-26, 0, -7, 20, 4.6, 7, PAL.white, 'gloss');
  b.box(20, 0.8, -5.4, 27, 4.2, 5.4, PAL.white, 'gloss');
  b.box(27, 1.4, -3.4, 32, 3.8, 3.4, PAL.white, 'gloss');
  b.box(-25, 1.2, -7.15, 18, 2.5, 7.15, PAL.skyDeep, 'gloss');
  // upper decks
  b.box(-19, 4.6, -5.8, 15, 7.8, 5.8, PAL.white, 'matte');
  b.box(-15, 7.8, -4.8, 9, 10.4, 4.8, PAL.warmWhite, 'matte');
  b.box(-9, 10.4, -3.6, 3, 12.3, 3.6, PAL.white, 'matte');
  // window bands
  for (let row = 0; row < 3; row++) {
    const y = 5.0 + row * 1.0;
    b.box(-18, y, -5.95, 14, y + 0.48, 5.95, PAL.glassDark, 'gloss', { flat: true });
    b.box(13.5, y, -5.5, 15.2, y + 0.48, 5.5, PAL.glassDark, 'gloss', { flat: true });
  }
  b.box(-14, 8.15, -4.95, 8, 8.65, 4.95, PAL.glassBlue, 'gloss', { flat: true });
  // life boats
  for (let i = 0; i < 6; i++) {
    const x = -16 + i * 5.2;
    b.box(x, 6.6, 5.9, x + 2.6, 7.35, 6.7, PAL.orange, 'matte');
    b.box(x, 6.6, -6.7, x + 2.6, 7.35, -5.9, PAL.orange, 'matte');
  }
  // funnels
  b.box(-6, 12.3, -1.9, -0.5, 16.2, 1.9, PAL.skyDeep, 'gloss');
  b.box(-6, 14.7, -1.9, -0.5, 15.5, 1.9, PAL.lemon, 'gloss');
  // bow mast + decks
  b.box(25.5, 4.3, -0.2, 25.9, 8.2, 0.2, PAL.white, 'matte');
  b.box(-23, 4.6, -4.8, -18, 5.2, 4.8, PAL.skyPale, 'gloss');
  const mesh = b.toMesh('matte');
  const group = new THREE.Group();
  group.add(mesh);
  // Merge gloss pieces too
  for (const mat of ['gloss']) {
    const m = b.toMesh(mat);
    if (m) group.add(m);
  }
  // wake
  const wake = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.36, depthWrite: false })
  );
  wake.rotation.x = -Math.PI / 2;
  wake.position.set(-34, 0.08, 0);
  group.add(wake);
  group.scale.setScalar(1.25);
  return group;
}

export function buildEnvironment(V, scene) {
  const rand = mulberry32(9137);

  // -------------------------------------------------------------------------
  // Mainland slab and bright lawn plates
  // -------------------------------------------------------------------------
  V.box(-215, -1.3, -132, 180, -0.18, 242, PAL.rockWarm, 'matte', { noBottom: true });
  V.box(-170, -0.2, -120, 170, 0.02, 120, PAL.grass, 'matte', { noBottom: true });
  V.box(-215, -0.2, -132, -170, 0.0, 242, PAL.grassLight, 'matte', { noBottom: true });
  V.box(-170, -0.2, 120, 180, 0.0, 242, PAL.grassLight, 'matte', { noBottom: true });
  V.box(-170, -0.2, -132, 180, 0.01, -120, PAL.sand, 'matte', { noBottom: true });

  // Voxel shoreline shelves (right/east + back/north)
  for (let z = -130; z < 190; z += 5) {
    const w1 = 5 + Math.floor(hash01(z, 4) * 3) * 2.5;
    V.box(178, -0.62, z, 178 + w1, -0.14, z + 5, PAL.sandLight, 'matte', { noBottom: true });
    if (z > -126 && z < 130) {
      V.box(178 + w1, -0.74, z, 190 + w1, -0.42, z + 5, PAL.sand, 'matte', { noBottom: true });
    } else {
      V.box(178 + w1, -0.76, z, 196 + w1, -0.48, z + 5, PAL.sand, 'matte', { noBottom: true });
    }
  }
  for (let x = -168; x < 180; x += 5) {
    const w = 4 + Math.floor(hash01(x, 11) * 3) * 2.5;
    V.box(x, -0.64, -132 - w, x + 5, -0.16, -132, PAL.sandLight, 'matte', { noBottom: true });
    V.box(x, -0.78, -132 - w - 10, x + 5, -0.5, -132 - w, PAL.sand, 'matte', { noBottom: true });
  }

  // -------------------------------------------------------------------------
  // Stepped voxel mountain
  // -------------------------------------------------------------------------
  const step = 1.5;
  const xStart = -140.25 + step / 2;
  for (let ix = 0; ix < Math.floor(280.5 / step); ix++) {
    const x = xStart + ix * step;
    for (let iz = 0; iz < Math.floor(84 / step); iz++) {
      const z = MOUNTAIN.zFoot - 0.75 - iz * step;
      const h = mountainHeight(x, z);
      if (h <= 0) continue;
      const n = hash01(ix * 0.37, iz * 0.61);
      const rockCol = n > 0.72 ? PAL.rockLight : n > 0.32 ? PAL.rockWarm : PAL.rock;
      V.box(x - step / 2, 0.02, z - step / 2, x + step / 2, h, z + step / 2, rockCol, 'matte', { noBottom: true });
      const capCol = n > 0.76 ? PAL.grassLight : h > 12.5 ? PAL.grass : n > 0.35 ? PAL.grassDark : PAL.leafLight;
      V.box(x - step / 2, h, z - step / 2, x + step / 2, h + 0.25, z + step / 2, capCol, 'matte', { noTop: false, noBottom: true, jitter: 0.05 });
      // occasional exposed rock block / terraced accent
      if (n > 0.9 && h > 2.5) {
        V.box(x - 0.5, h + 0.25, z - 0.5, x + 0.5, h + 0.85, z + 0.5, PAL.rockLight, 'matte');
      }
    }
  }

  // bold cliff blocks along the front to give the mountain voxel character
  const cliffSpots = [
    [-58, -39, 4.5, 3.2], [-12, -40, 5.0, 3.0], [34, -45, 4.0, 4.2],
    [64, -40, 4.2, 3.0], [108, -42, 4.0, 2.6], [-122, -44, 4.0, 3.4],
  ];
  for (const [cx, cz, w, h] of cliffSpots) {
    V.box(cx - w, 0.02, cz - 2.2, cx + w, h, cz + 2.2, PAL.rockWarm, 'matte', { noBottom: true });
    V.box(cx - w * 0.74, h, cz - 1.5, cx + w * 0.74, h + 1.1, cz + 1.5, PAL.rockLight, 'matte');
    V.box(cx - w * 0.9, h + 1.1, cz - 1.9, cx + w * 0.9, h + 1.4, cz + 1.9, PAL.grassLight, 'matte');
  }

  // scattered boulders on the lower slopes
  for (let i = 0; i < 46; i++) {
    const x = (rand() - 0.5) * 240;
    const z = -36 - rand() * 60;
    const h = mountainHeight(x, z);
    if (h < 0.45) continue;
    const s = 0.6 + rand() * 1.5;
    const col = rand() > 0.5 ? PAL.rock : PAL.rockLight;
    V.box(x - s, h + 0.25, z - s * 0.8, x + s, h + 0.25 + s * 1.2, z + s * 0.8, col, 'matte');
    if (rand() > 0.5) V.box(x - s * 0.6, h + 0.25 + s * 1.2, z - s * 0.4, x + s * 0.4, h + 0.25 + s * 1.8, z + s * 0.5, col, 'matte');
  }

  // -------------------------------------------------------------------------
  // Distant skyline — pastel high-rises on the far right/bay side
  // -------------------------------------------------------------------------
  const cityCols = [PAL.white, PAL.warmWhite, PAL.skyPale, PAL.ice, 0xe9f4ff, 0xd4efff, 0xfff1e4];
  const cityDefs = [
    [248, -242, 18, 46, 16], [274, -228, 16, 62, 16], [296, -252, 20, 78, 18],
    [322, -232, 16, 52, 16], [345, -260, 20, 88, 20], [372, -238, 18, 64, 18],
    [396, -270, 22, 94, 20], [424, -244, 18, 58, 16], [448, -282, 22, 74, 20],
    [478, -248, 18, 50, 16], [228, -214, 14, 30, 14], [262, -200, 14, 38, 14],
    [300, -204, 14, 30, 14], [338, -208, 16, 42, 14], [378, -210, 14, 34, 14],
    [418, -214, 16, 40, 14], [462, -212, 14, 30, 14], [506, -222, 16, 42, 14],
    [284, -282, 20, 68, 18], [330, -300, 22, 82, 18], [380, -310, 22, 72, 18],
    [430, -318, 24, 86, 20], [474, -316, 20, 58, 18], [352, -286, 18, 55, 16],
  ];
  for (let i = 0; i < cityDefs.length; i++) {
    const [cx, cz, w, h, d] = cityDefs[i];
    const col = cityCols[i % cityCols.length];
    V.box(cx - w / 2, -0.82, cz - d / 2, cx + w / 2, h, cz + d / 2, col, 'matte', { noBottom: true, jitter: 0.01 });
    // stepped crown
    V.box(cx - w * 0.32, h, cz - d * 0.32, cx + w * 0.32, h + 4 + (i % 3) * 3, cz + d * 0.32, PAL.white, 'matte', { jitter: 0.01 });
    if (i % 4 === 0) {
      V.box(cx - 0.5, h + 8, cz - 0.5, cx + 0.5, h + 22, cz + 0.5, PAL.chrome, 'metal', { noBottom: true });
    }
    // window stripes on the camera-facing (+z) side
    const rows = Math.max(3, Math.floor(h / 9));
    for (let r = 1; r < rows; r++) {
      const wy = r * 8.2;
      const bandCol = i % 3 === 0 ? 0x7ccdf0 : 0x9cdcf6;
      V.box(cx - w * 0.38, wy, cz + d / 2, cx + w * 0.38, wy + 1.8, cz + d / 2 + 0.25, bandCol, 'matte', { flat: true, jitter: 0.01 });
    }
  }
  // landmark sail-shaped tower
  V.box(414, -0.82, -262, 430, 82, -244, PAL.white, 'matte', { noBottom: true });
  V.box(418, 82, -258, 426, 104, -248, PAL.skyPale, 'gloss');
  V.box(420.5, 104, -255, 423.5, 128, -251, PAL.white, 'matte');
  V.box(417, 24, -244.2, 427, 78, -244, PAL.glassBlue, 'gloss', { flat: true });

  // -------------------------------------------------------------------------
  // Distant green ridge on the far left
  // -------------------------------------------------------------------------
  const ridgeMounds = [
    [-400, -240, 180, 56, 120], [-310, -280, 150, 72, 110], [-230, -310, 130, 60, 100],
    [-455, -180, 130, 42, 100], [-360, -190, 140, 46, 90],
  ];
  ridgeMounds.forEach(([cx, cz, w, h, d], idx) => {
    const cols = [0x76c3a4, 0x8fd0b4, 0xa9dfc3, 0x95d4b8, 0x7fc7a8];
    const layers = 6;
    for (let l = 0; l < layers; l++) {
      const f = 1 - l / layers;
      const lw = w * (0.38 + 0.62 * f);
      const ld = d * (0.38 + 0.62 * f);
      const y0 = -0.85 + (h / layers) * l;
      const y1 = -0.85 + (h / layers) * (l + 1) + 0.6;
      V.box(cx - lw / 2, y0, cz - ld / 2, cx + lw / 2, y1, cz + ld / 2, cols[(idx + l) % cols.length], 'matte', { noBottom: true, jitter: 0.015 });
    }
  });
  // small far islands
  for (const [ix, iz, iw, ih] of [[120, -350, 56, 10], [200, -390, 38, 7], [-80, -410, 48, 9]]) {
    V.box(ix - iw / 2, -0.82, iz - iw * 0.28, ix + iw / 2, ih, iz + iw * 0.28, 0x78c5a4, 'matte', { noBottom: true });
    V.box(ix - iw * 0.32, ih, iz - iw * 0.18, ix + iw * 0.32, ih + 2.2, iz + iw * 0.18, 0xa8dfc5, 'matte');
  }

  // -------------------------------------------------------------------------
  // Boats: sailboats and a cruise ship beyond the shore
  // -------------------------------------------------------------------------
  const boats = [];
  const sailDefs = [
    { cx: 248, cz: -76, rx: 34, rz: 28, speed: 0.06, phase: 0.3, col: PAL.white, acc: PAL.sky },
    { cx: 300, cz: -40, rx: 44, rz: 34, speed: 0.05, phase: 1.8, col: PAL.warmWhite, acc: PAL.coral },
    { cx: 276, cz: -112, rx: 30, rz: 22, speed: 0.07, phase: 3.1, col: PAL.white, acc: PAL.lemon },
    { cx: 342, cz: -92, rx: 48, rz: 36, speed: 0.045, phase: 4.4, col: PAL.ice, acc: PAL.mint },
  ];
  for (const d of sailDefs) {
    const g = addSailboat(1.15, d.col, d.acc);
    scene.add(g);
    boats.push({ group: g, ...d, type: 'sail' });
  }
  const cruise = addCruiseShip();
  scene.add(cruise);
  boats.push({ group: cruise, type: 'cruise', phase: 1.2 });

  return {
    boats,
    update(t) {
      for (const b of boats) {
        if (b.type === 'sail') {
          const a = b.phase + t * b.speed;
          const x = b.cx + Math.cos(a) * b.rx;
          const z = b.cz + Math.sin(a) * b.rz;
          const dx = -Math.sin(a) * b.rx;
          const dz = Math.cos(a) * b.rz;
          b.group.position.set(x, SEA_Y, z);
          b.group.rotation.y = Math.atan2(-dz, dx);
          b.group.rotation.z = Math.sin(t * 1.3 + b.phase) * 0.035;
          b.group.position.y += Math.sin(t * 1.1 + b.phase) * 0.12;
        } else {
          const u = (t * 0.0035 + 0.15) % 1;
          const x = 380 - u * 150;
          const z = -112 + Math.sin(u * Math.PI) * 34;
          b.group.position.set(x, SEA_Y, z);
          b.group.rotation.y = Math.atan2(0, 1) + Math.sin(u * Math.PI) * 0.22;
          b.group.position.y += Math.sin(t * 0.7) * 0.08;
        }
      }
    },
  };
}