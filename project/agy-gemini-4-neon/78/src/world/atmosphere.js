import * as THREE from 'three';
import { WORLD, DISTANT_ISLANDS, SATELLITES } from '../config/layout.js';
import { createRng } from '../core/prng.js';
import { buildInvertedRockGeometry } from '../core/geometryHelpers.js';

/**
 * Golden late-afternoon sky dome with warm golden horizon, cerulean zenith,
 * solar disc, and Mie scattering halo.
 */
function createSkyDome(sunDir) {
  const geo = new THREE.SphereGeometry(920, 48, 32);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform vec3 uSunDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.35, 1.0);

        vec3 zenithCol = vec3(0.11, 0.28, 0.58);
        vec3 midSkyCol = vec3(0.28, 0.55, 0.80);
        vec3 horizonWarm = vec3(0.98, 0.74, 0.45);
        vec3 horizonCool = vec3(0.60, 0.66, 0.82);
        vec3 belowCol = vec3(0.45, 0.49, 0.66);

        float sunAlign = max(dot(d, uSunDir), 0.0);
        vec3 horiz = mix(horizonCool, horizonWarm, pow(sunAlign * 0.5 + 0.5, 1.45));

        vec3 col = mix(horiz, midSkyCol, smoothstep(-0.02, 0.26, h));
        col = mix(col, zenithCol, smoothstep(0.22, 0.78, h));
        col = mix(belowCol, col, smoothstep(-0.22, 0.02, h));

        // Mie forward scattering golden glow + bright solar disc
        float mie = pow(sunAlign, 6.0) * 0.36 + pow(sunAlign, 28.0) * 0.48;
        float sunDisc = smoothstep(0.9985, 0.9996, dot(d, uSunDir));
        col += vec3(1.0, 0.80, 0.46) * mie;
        col += vec3(1.4, 1.25, 0.95) * sunDisc;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  return mesh;
}

/**
 * Continuous undulating sea of clouds beneath the islands with sunlit warm crests
 * and cool lavender-blue troughs blending into horizon haze.
 */
function createCloudSeaDeck(sharedUniforms, sunDir) {
  const geo = new THREE.PlaneGeometry(1800, 1800, 72, 72);
  geo.rotateX(-Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying float vBillow;
      uniform float uTime;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(3.1, 1.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 pos = position;
        vec2 drift = vec2(uTime * 0.0085, -uTime * 0.0052);
        float b1 = fbm(pos.xz * 0.0065 + drift);
        float b2 = fbm(pos.xz * 0.015 - drift * 1.4 + 4.3);
        float h = (b1 * 0.72 + b2 * 0.28);
        pos.y += (h - 0.5) * 28.0;
        vBillow = h;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      varying float vBillow;
      uniform float uTime;
      uniform vec3 uSunDir;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec2 p = vWorldPos.xz * 0.012 + vec2(uTime * 0.012, -uTime * 0.007);
        float detail = noise(p * 2.2) * 0.5 + noise(p * 4.8 + 2.4) * 0.5;
        float crest = clamp(vBillow * 0.8 + detail * 0.32, 0.0, 1.0);

        vec3 shadowCol = vec3(0.42, 0.48, 0.68);
        vec3 midCol = vec3(0.80, 0.78, 0.84);
        vec3 litCol = vec3(0.99, 0.88, 0.70);

        vec3 col = mix(shadowCol, midCol, smoothstep(0.22, 0.62, crest));
        col = mix(col, litCol, smoothstep(0.56, 0.88, crest));

        // Subtle golden sunward forward glow across cloud crests
        vec3 fromCenter = normalize(vWorldPos - vec3(0.0, -70.0, 0.0));
        float sunSide = clamp(dot(fromCenter.xz, uSunDir.xz) * 0.5 + 0.5, 0.0, 1.0);
        col += vec3(0.12, 0.07, 0.01) * sunSide * crest;

        // Soft circular shadow right beneath main island core
        float distMain = length(vWorldPos.xz);
        float underShadow = (1.0 - smoothstep(18.0, 74.0, distMain)) * 0.30;
        col *= mix(vec3(1.0), vec3(0.50, 0.57, 0.78), underShadow);

        // Seamless horizon haze fade
        float edgeDist = length(vWorldPos.xz);
        vec3 horizFog = vec3(0.82, 0.76, 0.70);
        col = mix(col, horizFog, smoothstep(280.0, 760.0, edgeDist));
        float alpha = 1.0 - smoothstep(680.0, 880.0, edgeDist);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = WORLD.cloudSeaY - 9;
  return mesh;
}

/**
 * 3D Volumetric billowing cloud puffs (InstancedMesh of softly shaded low-poly cloud billows)
 * drifting smoothly between and below the floating islands + high sky cloud bands.
 */
function createVolumetricCloudClusters(sunDir) {
  const rng = createRng(9101);
  const puffGeo = new THREE.IcosahedronGeometry(1.0, 1);

  // Soft painterly volumetric cloud shader (lit top warm gold, shaded underside lavender-blue)
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uSunDir: { value: sunDir.clone().normalize() },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 localPos = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          vec4 wp = modelMatrix * instanceMatrix * localPos;
          vNormalW = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        #else
          vec4 wp = modelMatrix * localPos;
          vNormalW = normalize(mat3(modelMatrix) * normal);
        #endif
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      uniform vec3 uSunDir;
      void main() {
        vec3 N = normalize(vNormalW);
        float ndl = dot(N, uSunDir) * 0.5 + 0.5;
        float up = N.y * 0.5 + 0.5;

        vec3 underCol = vec3(0.46, 0.52, 0.72);
        vec3 midCol = vec3(0.85, 0.83, 0.86);
        vec3 topSunCol = vec3(1.00, 0.89, 0.72);

        vec3 col = mix(underCol, midCol, smoothstep(0.18, 0.68, up * 0.65 + ndl * 0.35));
        col = mix(col, topSunCol, smoothstep(0.55, 0.95, ndl * 0.72 + up * 0.28));

        // Aerial perspective blend into golden-mist horizon
        float dist = length(vWorldPos.xz);
        vec3 fogCol = vec3(0.82, 0.76, 0.70);
        col = mix(col, fogCol, smoothstep(240.0, 640.0, dist) * 0.78);

        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });

  const puffs = [];

  // 1) Rich sea-of-clouds billows surrounding the main island & weaving between satellite islands
  const clusterCount = 115;
  for (let c = 0; c < clusterCount; c++) {
    const a = rng() * Math.PI * 2;
    const dist = 46 + Math.pow(rng(), 0.72) * 340;
    const cx = Math.cos(a) * dist;
    const cz = Math.sin(a) * dist;
    // Keep slightly lower right under main rock crystal tip so crystal stays clear
    const nearCore = dist < 68;
    const cy = nearCore
      ? WORLD.cloudSeaY - 9 - rng() * 6
      : WORLD.cloudSeaY - 5 + (rng() - 0.35) * 14;
    const baseScale = 10 + rng() * 18;
    const subCount = 4 + Math.floor(rng() * 4);
    const driftSpeed = 1.4 + rng() * 1.4;

    for (let s = 0; s < subCount; s++) {
      const ang = (s / subCount) * Math.PI * 2 + rng() * 0.6;
      const offR = s === 0 ? 0 : baseScale * (0.45 + rng() * 0.45);
      puffs.push({
        baseX: cx + Math.cos(ang) * offR,
        baseY: cy + (s === 0 ? baseScale * 0.14 : (rng() - 0.5) * baseScale * 0.28),
        baseZ: cz + Math.sin(ang) * offR,
        sx: baseScale * (0.65 + rng() * 0.55),
        sy: baseScale * (0.32 + rng() * 0.22),
        sz: baseScale * (0.65 + rng() * 0.55),
        rotY: rng() * Math.PI * 2,
        driftSpeed,
        bobPhase: rng() * Math.PI * 2,
        layer: 'sea',
      });
    }
  }

  // 2) High sky golden cloud banks above the horizon (leaving gaps for diagonal god rays!)
  for (let c = 0; c < 34; c++) {
    const a = rng() * Math.PI * 2;
    const dist = 210 + rng() * 280;
    const cx = Math.cos(a) * dist;
    const cz = Math.sin(a) * dist;
    const cy = 112 + rng() * 58;
    const baseScale = 16 + rng() * 22;
    for (let s = 0; s < 4; s++) {
      puffs.push({
        baseX: cx + (rng() - 0.5) * baseScale * 1.6,
        baseY: cy + (rng() - 0.5) * baseScale * 0.28,
        baseZ: cz + (rng() - 0.5) * baseScale * 1.3,
        sx: baseScale * (0.9 + rng() * 0.6),
        sy: baseScale * (0.24 + rng() * 0.16),
        sz: baseScale * (0.7 + rng() * 0.5),
        rotY: rng() * Math.PI * 2,
        driftSpeed: 0.9 + rng() * 0.9,
        bobPhase: rng() * Math.PI * 2,
        layer: 'high',
      });
    }
  }

  const inst = new THREE.InstancedMesh(puffGeo, cloudMat, puffs.length);
  inst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const updateClouds = (t) => {
    const wrap = 820;
    const half = wrap * 0.5;
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      let x = p.baseX + t * p.driftSpeed;
      let z = p.baseZ - t * p.driftSpeed * 0.48;
      // Seamless wrap around world bounds
      x = ((((x + half) % wrap) + wrap) % wrap) - half;
      z = ((((z + half) % wrap) + wrap) % wrap) - half;
      const y = p.baseY + Math.sin(t * 0.22 + p.bobPhase) * 0.7;

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.set(p.sx, p.sy, p.sz);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };
  updateClouds(0);

  return { mesh: inst, updateClouds };
}

/**
 * Soft diagonal volumetric crepuscular god rays piercing from late-afternoon sky cloud gaps
 * across the Citadel and onto the cloud sea.
 */
function createSunbeams(sharedUniforms, sunDir) {
  const group = new THREE.Group();
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        // Edge softness so cone never looks geometric
        float edge = pow(abs(dot(normalize(vNormalW), V)), 1.65);
        // Longitudinal fade at top and bottom ends
        float along = smoothstep(0.0, 0.26, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        // Subtle animated atmospheric shimmer bands
        float shimmer = 0.78 + 0.22 * sin(vUv.x * 18.84 + uTime * 0.35 + vWorldPos.x * 0.02);
        vec3 col = vec3(1.0, 0.83, 0.48);
        float alpha = edge * along * shimmer * 0.088;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Orient rays parallel to sunDir (pouring from upper-left to lower-right)
  const rayDir = sunDir.clone().negate().normalize(); // direction light travels
  const up = new THREE.Vector3(0, -1, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(up, rayDir);

  const specs = [
    { target: new THREE.Vector3(-18, 20, -10), rTop: 9, rBot: 30, len: 290 },
    { target: new THREE.Vector3(24, 14, 18), rTop: 11, rBot: 34, len: 310 },
    { target: new THREE.Vector3(-75, -18, 40), rTop: 12, rBot: 38, len: 300 },
    { target: new THREE.Vector3(75, -24, -45), rTop: 10, rBot: 34, len: 300 },
    { target: new THREE.Vector3(-4, -36, 75), rTop: 8, rBot: 28, len: 280 },
    { target: new THREE.Vector3(105, -30, 62), rTop: 11, rBot: 35, len: 295 },
  ];

  for (const s of specs) {
    const geo = new THREE.CylinderGeometry(s.rTop, s.rBot, s.len, 24, 1, true);
    const mesh = new THREE.Mesh(geo, beamMat);
    mesh.position.copy(s.target).addScaledVector(sunDir, s.len * 0.28);
    mesh.quaternion.copy(quat);
    mesh.renderOrder = 4;
    group.add(mesh);
  }
  return group;
}

/**
 * Distant misty floating island silhouettes for deep aerial perspective.
 */
function createDistantIslands() {
  const group = new THREE.Group();
  const hazeMat = new THREE.MeshBasicMaterial({
    color: 0xa09da8,
    transparent: true,
    opacity: 0.56,
  });

  DISTANT_ISLANDS.forEach((d, idx) => {
    const g = new THREE.Group();
    const rock = new THREE.Mesh(
      buildInvertedRockGeometry({
        topRadius: 24 * d.scale,
        depth: 32 * d.scale,
        radialSegments: 18,
        heightSegments: 8,
        seedOffset: 70 + idx * 17,
      }),
      hazeMat
    );
    g.add(rock);

    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.5 * d.scale, 4.2 * d.scale, 18 * d.scale, 8), hazeMat);
    tower.position.y = 9 * d.scale;
    g.add(tower);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.9 * d.scale, 10 * d.scale, 8), hazeMat);
    spire.position.y = 23 * d.scale;
    g.add(spire);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(5.5 * d.scale, 8, 6), hazeMat);
    dome.position.set(7 * d.scale, 3 * d.scale, -3 * d.scale);
    g.add(dome);

    g.position.copy(d.position);
    group.add(g);
  });

  return group;
}

/**
 * Circling bird flocks around Cathedral & Bell Towers + startled flock on Bell Tower Island,
 * rendered as a SINGLE InstancedMesh (1 draw call!) with per-instance flapping wings in vertex shader.
 */
function createBirds(sharedUniforms) {
  // Single gull geometry: body + twin wings (outer wing tips have |x| > 0.15 so shader flaps them!)
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    // Left wing
    0.0, 0.0, 0.24,   -0.95, 0.12, -0.05,   0.0, 0.0, -0.26,
    // Right wing
    0.0, 0.0, 0.24,    0.0, 0.0, -0.26,     0.95, 0.12, -0.05,
    // Tail fin
    0.0, 0.0, -0.14,  -0.18, 0.0, -0.52,    0.18, 0.0, -0.52,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();

  const birdMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
    },
    vertexShader: `
      attribute float aPhase;
      uniform float uTime;
      void main() {
        vec3 p = position;
        float wingSpan = abs(p.x);
        if (wingSpan > 0.2) {
          p.y += sin(uTime * 10.5 + aPhase) * 0.42 * wingSpan;
        }
        vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      void main() {
        gl_FragColor = vec4(0.98, 0.95, 0.89, 1.0);
      }
    `,
  });

  const rng = createRng(5521);
  const orbitingBirds = [];
  const flockCenters = [
    { center: new THREE.Vector3(0, 56, -5), rx: 32, rz: 26, yAmp: 4.5, count: 10, speed: 0.24 },
    { center: new THREE.Vector3(16, 36, 14), rx: 24, rz: 20, yAmp: 3.0, count: 8, speed: -0.29 },
    { center: new THREE.Vector3(-28, 28, -22), rx: 22, rz: 24, yAmp: 3.5, count: 7, speed: 0.22 },
  ];

  for (const f of flockCenters) {
    for (let i = 0; i < f.count; i++) {
      orbitingBirds.push({
        center: f.center,
        rx: f.rx + (rng() - 0.5) * 9,
        rz: f.rz + (rng() - 0.5) * 9,
        yOff: (rng() - 0.5) * 7,
        yAmp: f.yAmp,
        speed: f.speed * (0.9 + rng() * 0.2),
        phase: (i / f.count) * Math.PI * 2 + rng() * 0.45,
        scale: 0.9 + rng() * 0.45,
      });
    }
  }

  const bellPos = SATELLITES.belltower.position;
  const bellBirds = [];
  for (let i = 0; i < 14; i++) {
    bellBirds.push({
      angle: (i / 14) * Math.PI * 2 + rng() * 0.3,
      radiusBase: 5.5 + rng() * 2.5,
      yBase: bellPos.y + 21.5 + (rng() - 0.5) * 3.5,
      burstSpeed: 12 + rng() * 8,
      burstRise: 10 + rng() * 9,
      phase: rng() * Math.PI * 2,
      scale: 0.95 + rng() * 0.35,
    });
  }

  const totalCount = orbitingBirds.length + bellBirds.length;
  const phases = new Float32Array(totalCount);
  for (let i = 0; i < orbitingBirds.length; i++) phases[i] = orbitingBirds[i].phase;
  for (let i = 0; i < bellBirds.length; i++) phases[orbitingBirds.length + i] = bellBirds[i].phase;
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phases, 1));

  const inst = new THREE.InstancedMesh(geo, birdMat, totalCount);
  inst.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const updateBirds = (t, bellBurstFactor) => {
    let idx = 0;
    for (const b of orbitingBirds) {
      const a = t * b.speed + b.phase;
      const x = b.center.x + Math.cos(a) * b.rx;
      const z = b.center.z + Math.sin(a) * b.rz;
      const y = b.center.y + b.yOff + Math.sin(a * 2.0 + b.phase) * b.yAmp;

      const da = 0.04 * Math.sign(b.speed);
      const nx = b.center.x + Math.cos(a + da) * b.rx;
      const nz = b.center.z + Math.sin(a + da) * b.rz;
      const ny = b.center.y + b.yOff + Math.sin((a + da) * 2.0 + b.phase) * b.yAmp;

      dummy.position.set(x, y, z);
      dummy.scale.setScalar(b.scale);
      dummy.lookAt(nx, ny, nz);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }

    for (const bb of bellBirds) {
      const spin = t * (0.45 + bellBurstFactor * 1.15) + bb.angle;
      const r = bb.radiusBase + bellBurstFactor * bb.burstSpeed;
      const y = bb.yBase + Math.sin(t * 1.4 + bb.phase) * 1.2 + bellBurstFactor * bb.burstRise;
      const x = bellPos.x + Math.cos(spin) * r;
      const z = bellPos.z + Math.sin(spin) * r;

      const nx = bellPos.x + Math.cos(spin + 0.12) * (r + 0.5);
      const nz = bellPos.z + Math.sin(spin + 0.12) * (r + 0.5);
      dummy.position.set(x, y, z);
      dummy.scale.setScalar(bb.scale);
      dummy.lookAt(nx, y + bellBurstFactor * 0.8, nz);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  updateBirds(0, 0);
  return { group: inst, updateBirds };
}

export function buildAtmosphere(scene, renderer, sharedUniforms) {
  const sunDir = WORLD.sunDirection;
  const skyDome = createSkyDome(sunDir);
  scene.add(skyDome);

  // Crisp aerial perspective fog — keeps Citadel vivid while distant silhouettes fade poetically
  scene.fog = new THREE.FogExp2(0xd6c2ab, 0.00078);

  // Lighting rig: warm golden afternoon key + cool blue-violet shadow fill + sky/cloud hemisphere bounce
  const sunLight = new THREE.DirectionalLight(0xffd28c, 2.25);
  sunLight.position.copy(WORLD.sunPosition);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 100;
  sunLight.shadow.camera.far = 520;
  const sBounds = 115;
  sunLight.shadow.camera.left = -sBounds;
  sunLight.shadow.camera.right = sBounds;
  sunLight.shadow.camera.top = sBounds;
  sunLight.shadow.camera.bottom = -sBounds;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.08;
  scene.add(sunLight);

  const hemiLight = new THREE.HemisphereLight(0x88b8ee, 0x625a82, 0.92);
  scene.add(hemiLight);

  const rimFill = new THREE.DirectionalLight(0x708cd0, 0.58);
  rimFill.position.set(160, 48, -140);
  scene.add(rimFill);

  const cloudDeck = createCloudSeaDeck(sharedUniforms, sunDir);
  scene.add(cloudDeck);

  const { mesh: cloudClusters, updateClouds } = createVolumetricCloudClusters(sunDir);
  scene.add(cloudClusters);

  const sunbeams = createSunbeams(sharedUniforms, sunDir);
  scene.add(sunbeams);

  const distantIslands = createDistantIslands();
  scene.add(distantIslands);

  const { group: birdsGroup, updateBirds } = createBirds(sharedUniforms);
  scene.add(birdsGroup);

  return {
    sunLight,
    updateClouds,
    updateBirds,
  };
}
