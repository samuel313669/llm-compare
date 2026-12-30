import * as THREE from 'three';
import { PAL, createMaterialLib } from '../core/materials.js';
import { group, canvasTexture, rngRange, mulberry32, clamp, lerp, smoothstep } from '../core/utils.js';

const M = createMaterialLib();

/* Cloud shadow passing over the diorama. Period 90s; shaded window 70s–88s. */
export function cloudFactor(t) {
  const c = ((t % 90) + 90) % 90;
  return clamp(smoothstep(70, 75, c) * (1 - smoothstep(83, 88, c)), 0, 1);
}

function cloudTexture(seed) {
  const rng = mulberry32(seed);
  return canvasTexture(512, 160, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      const cx = rngRange(rng, 60, w - 60);
      const cy = h * 0.48 + rngRange(rng, -22, 22);
      const rx = rngRange(rng, 45, 120);
      const ry = rngRange(rng, 10, 26);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, rx);
      g.addColorStop(0, `rgba(255,250,240,${rngRange(rng, 0.25, 0.5)})`);
      g.addColorStop(0.55, 'rgba(255,244,228,0.16)');
      g.addColorStop(1, 'rgba(255,244,228,0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.translate(-cx, -cy);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });
}

function buildShaftMesh(from, to, topW, bottomW, phase) {
  const dir = new THREE.Vector3().subVectors(to, from);
  const len = dir.length();
  dir.normalize();
  // horizontal normal perpendicular to shaft direction
  const zAxis = new THREE.Vector3(dir.z, 0, -dir.x);
  if (zAxis.lengthSq() < 1e-5) zAxis.set(0, 0, 1);
  zAxis.normalize();
  const xAxis = new THREE.Vector3().crossVectors(dir, zAxis).normalize();
  const basis = new THREE.Matrix4().makeBasis(xAxis, dir, zAxis);
  const quat = new THREE.Quaternion().setFromRotationMatrix(basis);

  const geo = new THREE.PlaneGeometry(1, 1, 1, 8);
  // taper: widen bottom (v=0) / narrow at top (v=1)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = pos.getY(i) + 0.5; // 0 bottom .. 1 top
    const w = lerp(bottomW, topW, v);
    pos.setX(i, pos.getX(i) * w);
  }
  geo.computeVertexNormals();

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    uniforms: {
      uColor: { value: new THREE.Color(0xffe3a0) },
      uOpacity: { value: 0.26 },
      uTime: { value: 0 },
      uPhase: { value: phase },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uPhase;
      varying vec2 vUv;
      void main() {
        float edge = smoothstep(0.0, 0.32, vUv.x) * (1.0 - smoothstep(0.68, 1.0, vUv.x));
        float along = smoothstep(0.0, 0.12, vUv.y) * (0.52 + 0.48 * vUv.y) * (1.0 - smoothstep(0.9, 1.0, vUv.y));
        float shimmer = 0.72 + 0.28 * sin(uPhase + uTime * 0.22 + vUv.y * 4.5 + uPhase * 2.0);
        float streak = 0.82 + 0.18 * sin(vUv.x * 21.0 + uPhase * 3.0 + uTime * 0.1);
        float a = edge * along * shimmer * streak * uOpacity;
        gl_FragColor = vec4(uColor * 1.15, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(from).add(to).multiplyScalar(0.5);
  mesh.quaternion.copy(quat);
  mesh.scale.set(1, len, 1);
  mesh.renderOrder = 8;
  mesh.frustumCulled = false;
  return mesh;
}

export function buildSky(ctx) {
  const root = group(ctx.scene, 'sky');
  const sunDir = new THREE.Vector3(-0.36, 0.74, -0.66).normalize();

  /* ---------- Sky dome ---------- */
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x77b0dc) },
      uMid: { value: new THREE.Color(0xb9dcee) },
      uHorizon: { value: new THREE.Color(0xfbe9ca) },
      uLow: { value: new THREE.Color(0xbfdcee) },
      uSun: { value: new THREE.Color(0xffe0a6) },
      uSunDir: { value: sunDir.clone() },
      uTime: { value: 0 },
      uCloud: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uLow;
      uniform vec3 uSun;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uCloud;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.3, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.3, h));
        col = mix(col, uTop, smoothstep(0.2, 0.82, h));
        // warm afternoon sun haze behind the ginkgo
        float sd = max(dot(d, normalize(uSunDir)), 0.0);
        col = mix(col, uSun, pow(sd, 4.0) * 0.5);
        col += uSun * pow(sd, 26.0) * 0.38;
        // thin cirrus streaks
        float az = atan(d.x, d.z);
        float b1 = sin(az * 6.0 + d.y * 15.0 + uTime * 0.014) * 0.5 + 0.5;
        float b2 = sin(az * 12.0 - d.y * 23.0 + 1.7 + uTime * 0.02) * 0.5 + 0.5;
        float wisps = smoothstep(0.58, 0.94, b1 * b2 * 1.7) * smoothstep(0.16, 0.4, h) * (1.0 - smoothstep(0.78, 0.98, h));
        col = mix(col, vec3(1.0, 0.97, 0.91), wisps * 0.6);
        // cool dim while cloud covers the sun
        col = mix(col, col * vec3(0.82, 0.87, 0.98), uCloud * 0.45);
        // below horizon: soft pale-blue backdrop for the floating diorama
        vec3 low = mix(uHorizon, uLow, 1.0 - smoothstep(-0.12, 0.03, d.y));
        col = mix(low, col, smoothstep(-0.03, 0.04, d.y));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(170, 40, 24), domeMat);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  root.add(dome);

  /* ---------- Lights ---------- */
  const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x8a7464, 1.0);
  root.add(hemi);

  const sun = new THREE.DirectionalLight(0xffdca4, 2.35);
  sun.position.set(-9.5, 22, -17);
  sun.target.position.set(0.6, 0, 1.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -19;
  sun.shadow.camera.right = 19;
  sun.shadow.camera.top = 19;
  sun.shadow.camera.bottom = -19;
  sun.shadow.camera.near = 3;
  sun.shadow.camera.far = 58;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.045;
  root.add(sun);
  root.add(sun.target);

  const fill = new THREE.DirectionalLight(0xaac9ff, 0.5);
  fill.position.set(14, 10, 20);
  fill.target.position.set(0, 1, 0);
  root.add(fill);
  root.add(fill.target);

  const warmBounce = new THREE.DirectionalLight(0xffd3b0, 0.22);
  warmBounce.position.set(4, 4, 16);
  root.add(warmBounce);

  /* ---------- Light shafts slanting from the ginkgo to the garden/pond ---------- */
  const shafts = group(root, 'shafts');
  const shaftDefs = [
    { from: [-2.15, 10.3, -4.4], to: [-0.25, 0.06, 2.1], topW: 0.75, bottomW: 2.9, phase: 0.0 },
    { from: [-1.35, 9.7, -4.9], to: [1.75, 0.06, 4.9], topW: 0.6, bottomW: 2.5, phase: 1.4 },
    { from: [-2.95, 9.5, -4.1], to: [-1.7, 0.06, 0.6], topW: 0.5, bottomW: 1.8, phase: 2.6 },
  ];
  const shaftMats = [];
  shaftDefs.forEach((s, i) => {
    const from = new THREE.Vector3(...s.from);
    const to = new THREE.Vector3(...s.to);
    for (let k = 0; k < 2; k++) {
      const m = buildShaftMesh(from, to, s.topW, s.bottomW, s.phase + k * 0.8);
      // second plane rotated around the shaft axis for volume
      if (k === 1) {
        const dir = new THREE.Vector3().subVectors(to, from).normalize();
        m.rotateOnAxis(dir, Math.PI / 2);
      }
      shafts.add(m);
      shaftMats.push(m.material);
    }
  });

  /* ---------- Floating dust motes inside the shafts ---------- */
  const rng = mulberry32(90210);
  const DUST_N = 90;
  const dustPos = new Float32Array(DUST_N * 3);
  const dustBase = [];
  for (let i = 0; i < DUST_N; i++) {
    const s = shaftDefs[i % shaftDefs.length];
    const k = rng();
    const u = 1 - Math.pow(rng(), 1.4); // more near the bottom
    const px = lerp(s.from[0], s.to[0], u) + rngRange(rng, -1.3, 1.3) * (0.3 + u * 0.7);
    const py = lerp(s.from[1], s.to[1], u) + rngRange(rng, -0.3, 0.3);
    const pz = lerp(s.from[2], s.to[2], u) + rngRange(rng, -0.9, 0.9) * (0.3 + u * 0.7) + k * 0.5;
    dustBase.push({ x: px, y: py, z: pz, ph: rng() * Math.PI * 2, sp: rngRange(rng, 0.15, 0.45), amp: rngRange(rng, 0.12, 0.36) });
    dustPos[i * 3] = px; dustPos[i * 3 + 1] = py; dustPos[i * 3 + 2] = pz;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: ctx.glowTex,
    color: 0xffe6ae,
    size: 0.13,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  dust.renderOrder = 9;
  root.add(dust);

  /* ---------- Drifting cloud sprites high in the sky ---------- */
  const clouds = group(root, 'clouds');
  const cloudSprites = [];
  const cloudDefs = [
    { x: -55, y: 40, z: -120, sx: 78, sy: 22, seed: 11, speed: 0.55 },
    { x: 40, y: 46, z: -125, sx: 92, sy: 24, seed: 27, speed: 0.4 },
    { x: 95, y: 34, z: -105, sx: 64, sy: 18, seed: 41, speed: 0.62 },
    { x: -110, y: 32, z: -100, sx: 70, sy: 17, seed: 58, speed: 0.5 },
  ];
  cloudDefs.forEach((c, i) => {
    const mat = new THREE.SpriteMaterial({
      map: cloudTexture(c.seed),
      color: 0xfff8ec,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
      fog: false,
      rotation: (i % 2 ? 1 : -1) * 0.06,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(c.x, c.y, c.z);
    sp.scale.set(c.sx, c.sy, 1);
    sp.renderOrder = -5;
    clouds.add(sp);
    cloudSprites.push({ sp, def: c });
  });

  /* ---------- Per-frame update ---------- */
  ctx.onUpdate((t, dt, state) => {
    const cloud = state.cloud ?? 0;
    domeMat.uniforms.uTime.value = t;
    domeMat.uniforms.uCloud.value = cloud;
    sun.intensity = lerp(2.35, 1.15, cloud);
    sun.color.setHex(cloud > 0.5 ? 0xffe6c4 : 0xffdca4);
    hemi.intensity = lerp(1.0, 0.8, cloud);
    fill.intensity = lerp(0.5, 0.36, cloud);
    warmBounce.intensity = lerp(0.22, 0.14, cloud);
    for (const m of shaftMats) {
      m.uniforms.uTime.value = t;
      m.uniforms.uOpacity.value = 0.26 * (1 - cloud * 0.78);
    }
    // dust drifts slowly
    for (let i = 0; i < DUST_N; i++) {
      const b = dustBase[i];
      const x = b.x + Math.sin(t * b.sp + b.ph) * b.amp;
      const y = b.y + Math.sin(t * b.sp * 0.7 + b.ph * 1.7) * b.amp * 0.75;
      const z = b.z + Math.cos(t * b.sp * 0.8 + b.ph * 0.6) * b.amp * 0.6;
      dustPos[i * 3] = x; dustPos[i * 3 + 1] = y; dustPos[i * 3 + 2] = z;
    }
    dustGeo.attributes.position.needsUpdate = true;
    dustMat.opacity = 0.85 * (1 - cloud * 0.6);
    for (const { sp, def } of cloudSprites) {
      const x = ((def.x + t * def.speed + 140) % 280) - 140;
      sp.position.x = x;
    }
  });

  ctx.sky = { sun, hemi, fill, dome, shafts, dust };
  ctx.reg('sky', root);
  return root;
}