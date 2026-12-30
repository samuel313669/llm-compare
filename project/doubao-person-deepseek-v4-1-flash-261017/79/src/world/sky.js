import * as THREE from 'three';
import { VoxelBuilder, PAL, mulberry32 } from '../core/voxel.js';

export const SUN_DIR = new THREE.Vector3(0.52, 0.7, 0.49).normalize();

export function createSky(scene) {
  const uniforms = {
    uSunDir: { value: SUN_DIR.clone() },
    uTime: { value: 0 },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float s = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          s += a * noise(p);
          p = p * 2.03 + 17.3;
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.08, 1.0);

        vec3 horizon = vec3(0.7, 0.93, 1.0);
        vec3 mid = vec3(0.17, 0.63, 1.0);
        vec3 zenith = vec3(0.012, 0.24, 0.84);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.26, h));
        col = mix(col, zenith, smoothstep(0.18, 0.8, h));

        // warm bright haze near the horizon
        col += vec3(0.05, 0.04, 0.018) * (1.0 - smoothstep(0.0, 0.24, h));

        // sun disc and broad glow
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        float disc = smoothstep(0.9992, 0.9998, sd);
        float glow = pow(sd, 48.0) * 0.5 + pow(sd, 6.0) * 0.15;
        col += vec3(1.0, 0.96, 0.82) * disc * 1.6;
        col += vec3(1.0, 0.93, 0.75) * glow;

        // high wispy cirrus
        if (d.y > 0.06) {
          vec2 uv = d.xz / (d.y + 0.25);
          float n = fbm(uv * 1.6 + vec2(uTime * 0.002, 0.0));
          float wisp = smoothstep(0.58, 0.82, n) * smoothstep(0.06, 0.26, d.y) * (1.0 - smoothstep(0.55, 0.92, d.y));
          col = mix(col, vec3(1.0, 0.995, 0.99), wisp * 0.56);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 28), skyMat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);

  // Soft lens glow sprite at the sun
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 256; glowCanvas.height = 256;
  const gctx = glowCanvas.getContext('2d');
  const grad = gctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,252,232,1)');
  grad.addColorStop(0.16, 'rgba(255,244,200,0.75)');
  grad.addColorStop(0.45, 'rgba(255,238,185,0.18)');
  grad.addColorStop(1, 'rgba(255,238,185,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 256, 256);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glowSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
    opacity: 0.9,
  }));
  glowSprite.position.copy(SUN_DIR).multiplyScalar(1100);
  glowSprite.scale.set(460, 460, 1);
  scene.add(glowSprite);

  return {
    dome,
    glowSprite,
    update(t) {
      uniforms.uTime.value = t;
      glowSprite.position.copy(SUN_DIR).multiplyScalar(1100);
    },
  };
}

export function createClouds(scene) {
  const rand = mulberry32(4207);
  const cloudDefs = [
    { x: -360, y: 122, z: -250, s: 1.25, sp: 2.2 },
    { x: -130, y: 138, z: -310, s: 1.4, sp: 1.7 },
    { x: 130, y: 126, z: -280, s: 1.15, sp: 2.0 },
    { x: 360, y: 140, z: -240, s: 1.35, sp: 1.6 },
    { x: 470, y: 118, z: -20, s: 1.05, sp: 2.3 },
    { x: 420, y: 150, z: 190, s: 1.2, sp: 1.8 },
    { x: -430, y: 130, z: 150, s: 1.15, sp: 2.1 },
    { x: -470, y: 150, z: -30, s: 1.0, sp: 1.7 },
    { x: -190, y: 205, z: -60, s: 0.75, sp: 2.5 },
    { x: 210, y: 215, z: 80, s: 0.7, sp: 2.0 },
    { x: 20, y: 220, z: -170, s: 0.68, sp: 1.9 },
  ];

  const groups = [];
  for (const def of cloudDefs) {
    const b = new VoxelBuilder();
    const n = 9 + Math.floor(rand() * 5);
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1) - 0.5) * 56;
      const arch = Math.cos((i / (n - 1) - 0.5) * Math.PI);
      const w = 10 + rand() * 12;
      const h = 8 + arch * 15 + rand() * 7;
      const d = 14 + rand() * 12;
      const cx = t + (rand() - 0.5) * 8;
      const cz = (rand() - 0.5) * 18;
      const cy = 4 + arch * 6 + rand() * 5;
      const col = rand() > 0.55 ? PAL.white : (rand() > 0.5 ? PAL.warmWhite : PAL.ice);
      b.box(cx - w / 2, cy, cz - d / 2, cx + w / 2, cy + h, cz + d / 2, col, 'matte', { jitter: 0.015, flat: true });
      // bright sunlit cap
      b.box(cx - w * 0.34, cy + h, cz - d * 0.32, cx + w * 0.34, cy + h + 2.4, cz + d * 0.32, PAL.white, 'matte', { flat: true, jitter: 0.01 });
      // pale blue flat underside
      b.box(cx - w * 0.42, cy - 1.8, cz - d * 0.38, cx + w * 0.42, cy, cz + d * 0.38, 0xcfeeff, 'matte', { flat: true, jitter: 0.01, faces: 0x3f });
    }
    const mesh = b.toMesh('matte', { castShadow: false, receiveShadow: false });
    const g = new THREE.Group();
    g.add(mesh);
    g.position.set(def.x, def.y, def.z);
    g.scale.setScalar(def.s);
    g.userData = { baseX: def.x, baseZ: def.z, speed: def.sp };
    scene.add(g);
    groups.push(g);
  }

  // Soft drifting cloud shadows on the ground
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256; shCanvas.height = 256;
  const sctx = shCanvas.getContext('2d');
  const grad = sctx.createRadialGradient(128, 128, 6, 128, 128, 126);
  grad.addColorStop(0, 'rgba(38,72,118,0.55)');
  grad.addColorStop(0.55, 'rgba(38,72,118,0.3)');
  grad.addColorStop(1, 'rgba(38,72,118,0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 256, 256);
  const shTex = new THREE.CanvasTexture(shCanvas);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shTex,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    color: 0x3b6da3,
    toneMapped: false,
  });
  const shadowDefs = [
    { x: -110, z: -20, w: 95, d: 55, sp: 2.4, off: 0 },
    { x: 120, z: 34, w: 80, d: 48, sp: 2.0, off: 130 },
    { x: -45, z: 86, w: 86, d: 46, sp: 2.7, off: 230 },
    { x: 30, z: -58, w: 100, d: 52, sp: 1.8, off: 320 },
  ];
  const shadowMeshes = [];
  for (const def of shadowDefs) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.d), shadowMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(def.x, 0.72, def.z);
    mesh.renderOrder = 1;
    mesh.userData = def;
    scene.add(mesh);
    shadowMeshes.push(mesh);
  }

  const RANGE = 760;
  return {
    groups,
    shadowMeshes,
    update(t) {
      for (const g of groups) {
        const u = g.userData;
        let x = u.baseX + t * u.speed;
        x = (((x + RANGE / 2) % RANGE) + RANGE) % RANGE - RANGE / 2;
        g.position.x = x;
      }
      for (const m of shadowMeshes) {
        const d = m.userData;
        let x = d.x + t * d.sp;
        x = (((x + 260) % 520) + 520) % 520 - 260;
        m.position.x = x;
        m.position.z = d.z + Math.sin(t * 0.045 + d.off) * 8;
      }
    },
  };
}