import * as THREE from 'three';
import { sharedShaderUniforms, SHARED_ENV_GLSL } from '../voxel/materials.js';
import {
  getMasterEvents,
  getWavePoolSurfaceY,
  WAVE_LAUNCH_TIMES,
  WAVE_SPEED,
  MASTER_CYCLE,
  detHash,
  fract,
  clamp,
  smoothstep,
} from '../park/events.js';

// Translucent Anime Water Shader for Pools, Lazy River, and Slide Water Ribbons
function createWaterShaderMaterial(options = {}) {
  const {
    isWavePool = false,
    isRiver = false,
    isSlideWater = false,
    shallowColor = new THREE.Color(0x52ebef),
    deepColor = new THREE.Color(0x0284c7),
    baseOpacity = 0.72,
    flowSpeed = 0.0,
  } = options;

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: isSlideWater ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uTime: sharedShaderUniforms.uTime,
      uSunDir: sharedShaderUniforms.uSunDir,
      uShallowColor: { value: shallowColor },
      uDeepColor: { value: deepColor },
      uBaseOpacity: { value: baseOpacity },
      uFlowSpeed: { value: flowSpeed },
      uIsWavePool: { value: isWavePool ? 1.0 : 0.0 },
      uIsRiver: { value: isRiver ? 1.0 : 0.0 },
      uIsSlide: { value: isSlideWater ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uIsWavePool;
      uniform float uIsRiver;
      uniform float uIsSlide;
      varying vec3 vWPos;
      varying vec3 vWNorm;
      varying vec2 vUv;
      varying float vCrest;

      float wavePoolY(vec2 xz, float t, out float crestOut) {
        float m = mod(t, 56.0);
        float y = -0.25 + sin(xz.x * 0.22 + t * 2.1) * 0.04 + cos(xz.y * 0.26 - t * 1.7) * 0.035;
        crestOut = 0.0;

        // Pre-wave deep-end swell
        if (m >= 8.0 && m < 9.6) {
          float deepMask = smoothstep(-8.0, -28.0, xz.y);
          float swell = sin(clamp((m - 8.0) / 1.6, 0.0, 1.0) * 3.14159265);
          y += deepMask * swell * 0.42;
        }

        // 5 progressive waves launching from z=-28 to z=+26
        for (int w = 0; w < 5; w++) {
          float lt = 8.8 + float(w) * 1.0;
          float age = m - lt;
          if (age >= -0.2 && age <= 6.2) {
            float waveZ = -28.0 + age * 9.6;
            float dist = xz.y - waveZ;
            float width = 4.2;
            if (abs(dist) < width * 2.2) {
              float ampGrow = 0.55 + float(w) * 0.14;
              float shoalFactor = 1.0 + smoothstep(6.0, 22.0, xz.y) * 0.45 - smoothstep(22.0, 28.0, xz.y) * 0.85;
              float env = exp(-(dist * dist) / (width * width));
              float crestShape = env * (1.0 - 0.25 * clamp(dist / width, -1.0, 1.0));
              float h = ampGrow * shoalFactor * crestShape;
              y += h;
              crestOut = max(crestOut, env * (0.55 + smoothstep(8.0, 22.0, xz.y) * 0.65));
            }
          }
        }
        return y;
      }

      void main() {
        vUv = uv;
        vec3 pos = position;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vec3 norm = normalMatrix * normal;
        vCrest = 0.0;

        if (uIsWavePool > 0.5) {
          float crest = 0.0;
          float y = wavePoolY(worldPos.xz, uTime, crest);
          float c1 = 0.0;
          float yx = wavePoolY(worldPos.xz + vec2(0.45, 0.0), uTime, c1);
          float yz = wavePoolY(worldPos.xz + vec2(0.0, 0.45), uTime, c1);
          worldPos.y = y;
          vec3 nW = normalize(vec3((y - yx) / 0.45, 1.0, (y - yz) / 0.45));
          vWNorm = nW;
          vCrest = crest;
        } else if (uIsSlide < 0.5) {
          float rip = sin(worldPos.x * 0.65 + uTime * 2.6) * 0.025 + cos(worldPos.z * 0.72 - uTime * 2.2) * 0.022;
          worldPos.y += rip;
          float dx = cos(worldPos.x * 0.65 + uTime * 2.6) * 0.65 * 0.025;
          float dz = -sin(worldPos.z * 0.72 - uTime * 2.2) * 0.72 * 0.022;
          vWNorm = normalize(vec3(-dx, 1.0, -dz));
        } else {
          vWNorm = normalize(mat3(modelMatrix) * normal);
        }

        vWPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform float uBaseOpacity;
      uniform float uFlowSpeed;
      uniform float uIsWavePool;
      uniform float uIsRiver;
      uniform float uIsSlide;
      varying vec3 vWPos;
      varying vec3 vWNorm;
      varying vec2 vUv;
      varying float vCrest;
      ${SHARED_ENV_GLSL}

      void main() {
        vec3 N = normalize(vWNorm);
        vec3 V = normalize(cameraPosition - vWPos);

        // Micro ripples in fragment normal for sparkling anime water
        vec2 flowCoord = vWPos.xz;
        if (uIsSlide > 0.5) {
          flowCoord = vUv * vec2(2.0, 28.0) - vec2(0.0, uTime * uFlowSpeed);
        } else if (uIsRiver > 0.5) {
          flowCoord = vUv * vec2(4.0, 64.0) - vec2(0.0, uTime * uFlowSpeed);
        }
        float r1 = sin(flowCoord.x * 2.3 + uTime * 2.8) * cos(flowCoord.y * 2.7 - uTime * 2.4);
        float r2 = sin((flowCoord.x - flowCoord.y) * 3.9 + uTime * 3.6);
        N = normalize(N + vec3(r1 * 0.07, 0.0, r2 * 0.07));

        // Depth-based color transition (Wave pool deepens toward z = -28)
        float depthFactor = 0.35;
        if (uIsWavePool > 0.5) {
          depthFactor = clamp((24.0 - vWPos.z) / 52.0, 0.08, 1.0);
        }
        vec3 waterCol = mix(uShallowColor, uDeepColor, depthFactor);

        // Fresnel sky & cumulus reflection (stronger at grazing angles)
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 reflDir = reflect(-V, N);
        float skyGrad = smoothstep(0.0, 0.6, reflDir.y);
        vec3 skyRefl = mix(vec3(0.84, 0.96, 1.0), vec3(0.28, 0.68, 0.96), skyGrad);
        // Reflected fluffy cumulus hint
        float cloudRefl = smoothstep(0.55, 0.80, valueNoise2(reflDir.xz * 2.5 + vec2(uTime * 0.05, 0.0)));
        skyRefl = mix(skyRefl, vec3(1.0), cloudRefl * 0.35);

        vec3 col = mix(waterCol, skyRefl, clamp(fresnel * 0.72 + 0.08, 0.0, 0.85));

        // Moving cloud shadow over park water
        float cloudF = cloudShadowFactor(vWPos.xz, uTime);
        col *= mix(0.84, 1.0, 1.0 - (1.0 - cloudF));

        // Crisp sun specular & anime glitter sparkles on wave crests
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 120.0);
        vec2 rUv = vec2(flowCoord.x * 0.72 - flowCoord.y * 0.69, flowCoord.x * 0.69 + flowCoord.y * 0.72);
        float sparkleNoise = hash21(floor(rUv * 2.8) + floor(uTime * 5.0) * 0.17);
        float glitter = step(0.976, sparkleNoise) * smoothstep(0.18, 0.75, max(dot(N, uSunDir), 0.0));
        col += vec3(1.0, 0.99, 0.94) * (spec * 1.15 + glitter * 0.80) * cloudF;

        // White breaking wave crest & slide flow foam streaks
        if (uIsWavePool > 0.5 && vCrest > 0.42) {
          float crestWhite = smoothstep(0.42, 0.88, vCrest);
          col = mix(col, vec3(0.94, 0.99, 1.0), crestWhite * 0.65);
        }
        if (uIsSlide > 0.5) {
          float streak = smoothstep(0.65, 0.95, sin(vUv.y * 50.0 - uTime * uFlowSpeed * 6.0) * 0.5 + 0.5);
          col = mix(col, vec3(0.92, 0.99, 1.0), streak * 0.32);
        }

        float alpha = mix(uBaseOpacity, 0.92, depthFactor * 0.45 + fresnel * 0.35);
        if (uIsWavePool > 0.5) {
          // Taper gently onto shallow sand beach
          alpha *= smoothstep(27.5, 21.0, vWPos.z);
        }
        gl_FragColor = vec4(col, clamp(alpha, 0.25, 0.93));
      }
    `,
  });
}

// Helper to build a closed lazy river water ring mesh with flow UVs
function createLazyRiverWaterMesh(riverPoints, halfWidth, waterY, material) {
  const curve = new THREE.CatmullRomCurve3(riverPoints, true, 'catmullrom', 0.35);
  const segs = 220;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();

    const inner = p.clone().addScaledVector(right, -halfWidth);
    const outer = p.clone().addScaledVector(right, halfWidth);
    // Snap outer/inner vertices softly toward 0.25m stepped shoreline alignment
    positions.push(inner.x, waterY, inner.z);
    positions.push(outer.x, waterY, outer.z);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, t * 8, 1, t * 8);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'lazy-river-water';
  mesh.renderOrder = 2;
  return { mesh, curve };
}

// Create curved water flow ribbon down a slide spline
export function createSlideWaterRibbon(curve, width = 1.1, yOffset = -0.55) {
  const segs = 96;
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    let right = new THREE.Vector3().crossVectors(tan, up);
    if (right.lengthSq() < 1e-4) right = new THREE.Vector3(1, 0, 0);
    else right.normalize();
    const binorm = new THREE.Vector3().crossVectors(right, tan).normalize();

    const center = p.clone().addScaledVector(binorm, yOffset);
    const left = center.clone().addScaledVector(right, -width * 0.5);
    const rgt = center.clone().addScaledVector(right, width * 0.5);

    positions.push(left.x, left.y, left.z, rgt.x, rgt.y, rgt.z);
    normals.push(binorm.x, binorm.y, binorm.z, binorm.x, binorm.y, binorm.z);
    uvs.push(0, t, 1, t);

    if (i < segs) {
      const a = i * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const mat = createWaterShaderMaterial({
    isSlideWater: true,
    shallowColor: new THREE.Color(0x67f2f8),
    deepColor: new THREE.Color(0x22b8cf),
    baseOpacity: 0.62,
    flowSpeed: 1.8,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return mesh;
}

export class WaterSystem {
  constructor(scene, lazyRiverPoints) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'water-system';
    scene.add(this.group);

    this.emitters = [];
    this.foamSlots = [];
    this.streamBars = [];

    this._buildWaterSurfaces(lazyRiverPoints);
    this._initParticleInstancedMesh();
    this._initFoamInstancedMesh();
    this._initFlowStreamInstancedMesh();
  }

  _buildWaterSurfaces(lazyRiverPoints) {
    // 1. Super Wave Pool Fan-Shaped Surface (x in [-52, 52], z in [-28, +26])
    // Width tapers from 92m at beach (z=+26) to 56m at wave machine (z=-28)
    const wpGeo = new THREE.PlaneGeometry(1, 1, 96, 84);
    wpGeo.rotateX(-Math.PI / 2);
    const posAttr = wpGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const u = posAttr.getX(i); // -0.5 .. +0.5
      const v = posAttr.getZ(i); // -0.5 .. +0.5
      const z = v * 54.0 - 1.0; // -28 .. +26
      const tWidth = (z + 28.0) / 54.0; // 0 at back, 1 at beach
      const halfW = THREE.MathUtils.lerp(28.0, 48.0, tWidth);
      const x = Math.round(u * 2.0 * halfW * 4) / 4; // snapped to 0.25m voxel shoreline!
      posAttr.setXYZ(i, x, -0.25, z);
    }
    wpGeo.computeVertexNormals();
    const wpMat = createWaterShaderMaterial({
      isWavePool: true,
      shallowColor: new THREE.Color(0x52ebef),
      deepColor: new THREE.Color(0x0277bd),
      baseOpacity: 0.72,
    });
    const wpMesh = new THREE.Mesh(wpGeo, wpMat);
    wpMesh.name = 'wave-pool-water';
    wpMesh.renderOrder = 2;
    this.group.add(wpMesh);

    // 2. Lazy River Ring Surface
    const riverMat = createWaterShaderMaterial({
      isRiver: true,
      shallowColor: new THREE.Color(0x5ae8f2),
      deepColor: new THREE.Color(0x0ea5e9),
      baseOpacity: 0.68,
      flowSpeed: 0.32,
    });
    const { mesh: riverMesh, curve: riverCurve } = createLazyRiverWaterMesh(lazyRiverPoints, 5.25, -0.25, riverMat);
    this.riverCurve = riverCurve;
    this.group.add(riverMesh);

    // 3. Static / Rippling Rectangular & Circular Pool Basins
    const poolMat = createWaterShaderMaterial({
      shallowColor: new THREE.Color(0x5ef0ec),
      deepColor: new THREE.Color(0x139ad6),
      baseOpacity: 0.66,
    });
    const addRectPool = (name, x, y, z, w, d) => {
      const geo = new THREE.PlaneGeometry(w, d, Math.max(8, Math.round(w / 2)), Math.max(8, Math.round(d / 2)));
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, poolMat);
      m.position.set(x, y, z);
      m.name = name;
      m.renderOrder = 2;
      this.group.add(m);
    };
    const addCirclePool = (name, x, y, z, r) => {
      const geo = new THREE.CircleGeometry(r, 32);
      geo.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(geo, poolMat);
      m.position.set(x, y, z);
      m.name = name;
      m.renderOrder = 2;
      this.group.add(m);
    };

    // Kids Shallow Splash Pool (Front-Left)
    addRectPool('kids-pool-water', -106, 0.75, 86, 68, 40);
    // Plaza Central Fountain Basin
    addCirclePool('plaza-fountain-water', 0, 1.45, 88, 7.2);
    // Activity Pool (Mid-Left)
    addRectPool('activity-pool-water', -103, -0.25, 16, 48, 34);
    // Cascading Hot Springs (Mid-Left Rear)
    addCirclePool('hotspring-top-water', -116, 2.05, -22, 6.2);
    addCirclePool('hotspring-mid-water', -101, 1.30, -18, 7.2);
    addCirclePool('hotspring-low-water', -87, 0.55, -22, 6.8);
    addCirclePool('hotspring-front-water', -103, 0.55, -8, 6.2);
    // Water Coaster Splash Pool (Mid-Right)
    addRectPool('coaster-splash-water', 106, -0.25, -14, 34, 24);
    // Surf Simulator Basin (Mid-Right)
    addRectPool('surf-pool-water', 102, 0.25, 16, 22, 22);
    // Back Row Slide Runout / Plunge Pools (between Slide Mountain & Lazy River)
    addRectPool('central-splash-water', 0, -0.25, -56, 56, 16);
    addRectPool('extreme-splash-water', -96, -0.25, -58, 56, 18);
    addRectPool('family-splash-water', 94, -0.25, -58, 48, 16);
  }

  _initParticleInstancedMesh() {
    // Non-tumbling axis-aligned voxel water spray, fountain jets, splashes & bubbles
    this.maxParticles = 3200;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe6fbff,
      emissive: 0xb8f4ff,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.0,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
    });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    this.particleMesh.name = 'voxel-water-particles';
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.renderOrder = 4;
    this.group.add(this.particleMesh);
  }

  _initFoamInstancedMesh() {
    // Flat grid-aligned white voxel foam squares hugging water surfaces
    this.maxFoam = 2400;
    const geo = new THREE.BoxGeometry(0.25, 0.08, 0.25);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xf4fcff,
      emissive: 0xcdf7ff,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.foamMesh = new THREE.InstancedMesh(geo, mat, this.maxFoam);
    this.foamMesh.name = 'voxel-water-foam';
    this.foamMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.foamMesh.frustumCulled = false;
    this.foamMesh.renderOrder = 3;
    this.group.add(this.foamMesh);

    // Pre-populate deterministic foam anchor slots across pools, river banks, slide exits & waterfalls
    const addFoamStrip = (x0, z0, x1, z1, y, count, flowX = 0, flowZ = 0, zone = 'static') => {
      for (let i = 0; i < count; i++) {
        const u = (i + 0.5) / count;
        this.foamSlots.push({
          x: THREE.MathUtils.lerp(x0, x1, u),
          y,
          z: THREE.MathUtils.lerp(z0, z1, u),
          flowX,
          flowZ,
          zone,
          seed: this.foamSlots.length + 1,
        });
      }
    };

    // Wave pool side shorelines & shallow foam
    addFoamStrip(-28, -28, -48, 25, -0.22, 65, 0.2, 0.8, 'wavepool');
    addFoamStrip(28, -28, 48, 25, -0.22, 65, -0.2, 0.8, 'wavepool');
    // Beach swash foam band (advances/recedes with waves)
    for (let i = 0; i < 180; i++) {
      this.foamSlots.push({
        x: (detHash(i, 1) - 0.5) * 90,
        y: -0.21,
        z: 18 + detHash(i, 2) * 9.5,
        flowX: 0,
        flowZ: 1.4,
        zone: 'wavecrest',
        seed: i + 500,
      });
    }
    // Slide splash exits, waterfall bases & surf foam
    const splashHotspots = [
      { x: 0, z: -56, y: -0.21, r: 16, n: 120 },     // central slide splash pool
      { x: -96, z: -58, y: -0.21, r: 16, n: 110 },   // extreme slide splash pool
      { x: 94, z: -58, y: -0.21, r: 14, n: 90 },     // family slide splash pool
      { x: 106, z: -14, y: -0.21, r: 10, n: 75 },    // coaster splashdown
      { x: 102, z: 16, y: 0.30, r: 6, n: 85 },       // surf simulator foam
      { x: 24, z: -47, y: -0.21, r: 5, n: 65 },       // lazy river waterfall curtain base
      { x: -103, z: 16, y: -0.21, r: 12, n: 60 },    // activity pool
      { x: -106, z: 86, y: 0.78, r: 16, n: 90 },     // kids pool under tipping castle
    ];
    for (const hs of splashHotspots) {
      for (let i = 0; i < hs.n; i++) {
        const a = detHash(i, hs.x) * Math.PI * 2;
        const rad = Math.sqrt(detHash(i, hs.z + 9)) * hs.r;
        this.foamSlots.push({
          x: hs.x + Math.cos(a) * rad,
          y: hs.y,
          z: hs.z + Math.sin(a) * rad * 0.55,
          flowX: Math.cos(a) * 1.2,
          flowZ: Math.sin(a) * 1.2,
          zone: 'hotspot',
          seed: this.foamSlots.length + 1000,
        });
      }
    }
    // Lazy river stepped bank foam lines
    for (let i = 0; i < 420; i++) {
      const tPos = i / 420;
      const p = this.riverCurve.getPointAt(tPos);
      const tan = this.riverCurve.getTangentAt(tPos).normalize();
      const side = i % 2 === 0 ? -4.7 : 4.7;
      const right = new THREE.Vector3(-tan.z, 0, tan.x);
      this.foamSlots.push({
        x: p.x + right.x * side,
        y: -0.22,
        z: p.z + right.z * side,
        flowX: tan.x * 2.2,
        flowZ: tan.z * 2.2,
        zone: 'river',
        seed: i + 3000,
      });
    }
  }

  _initFlowStreamInstancedMesh() {
    // Segmented translucent voxel water bars for waterfalls, tipping bucket cascade, coaster jets & surf sheet
    this.maxStreams = 900;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xaef6ff,
      emissive: 0x7ae7fa,
      emissiveIntensity: 0.28,
      roughness: 0.15,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    this.streamMesh = new THREE.InstancedMesh(geo, mat, this.maxStreams);
    this.streamMesh.name = 'voxel-water-streams';
    this.streamMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.streamMesh.frustumCulled = false;
    this.streamMesh.renderOrder = 3;
    this.group.add(this.streamMesh);
  }

  // Register a deterministic particle emitter
  addParticleEmitter(cfg) {
    this.emitters.push({
      id: this.emitters.length + 1,
      origin: new THREE.Vector3(...cfg.origin),
      vel: new THREE.Vector3(...cfg.vel),
      spread: new THREE.Vector3(...(cfg.spread || [0.6, 0.4, 0.6])),
      gravity: cfg.gravity ?? -9.8,
      count: cfg.count ?? 24,
      life: cfg.life ?? 1.2,
      size: cfg.size ?? 0.18,
      mode: cfg.mode || 'always', // 'always' | 'fountain' | 'bucket' | 'arch' | 'bubble'
      fountainGroup: cfg.fountainGroup ?? 0,
      color: new THREE.Color(cfg.color ?? 0xe8fbff),
    });
  }

  // Register a waterfall / flowing water curtain column
  addWaterfallColumn(cfg) {
    this.streamBars.push({
      origin: new THREE.Vector3(...cfg.origin),
      dir: new THREE.Vector3(...(cfg.dir || [0, -1, 0.18])).normalize(),
      length: cfg.length ?? 10,
      width: cfg.width ?? 3.5,
      speed: cfg.speed ?? 6.5,
      count: cfg.count ?? 32,
      mode: cfg.mode || 'always', // 'always' | 'bucket'
      seed: this.streamBars.length + 1,
    });
  }

  update(t) {
    sharedShaderUniforms.uTime.value = t;
    const events = getMasterEvents(t);
    const dummy = new THREE.Object3D();

    // 1. Update Analytical Voxel Water Particles (zero rotation — grid aligned!)
    let pIdx = 0;
    for (let e = 0; e < this.emitters.length && pIdx < this.maxParticles; e++) {
      const em = this.emitters[e];
      let activeScale = 1.0;

      if (em.mode === 'fountain') {
        if (!events.fountainActive) {
          // Gentle ambient fountain idle height
          activeScale = em.fountainGroup === 0 ? 0.35 : 0.0;
        } else {
          // Choreographed multi-phase Plaza Fountain Show
          const fp = events.fountainPhase;
          if (em.fountainGroup === 0) activeScale = 0.8 + 0.4 * Math.sin(fp * Math.PI * 4);
          else if (em.fountainGroup === 1) activeScale = fp < 0.5 ? 1.0 : 0.3;
          else activeScale = fp >= 0.35 ? 1.05 : 0.25;
        }
      } else if (em.mode === 'bucket') {
        activeScale = events.bucketDumpIntensity;
      } else if (em.mode === 'arch') {
        // Intermittent Lazy River Spray Arch
        activeScale = Math.sin(t * 1.15 + em.id) > -0.2 ? 1.0 : 0.0;
      }

      if (activeScale <= 0.02) continue;

      for (let k = 0; k < em.count && pIdx < this.maxParticles; k++) {
        const phi = detHash(em.id, k, 1) * em.life;
        const u = (t + phi) / em.life;
        const cycle = Math.floor(u);
        const age = u - cycle;
        const tau = age * em.life;

        const rx = (detHash(em.id, k, cycle * 3 + 1) - 0.5) * 2.0;
        const ry = (detHash(em.id, k, cycle * 3 + 2) - 0.5) * 2.0;
        const rz = (detHash(em.id, k, cycle * 3 + 3) - 0.5) * 2.0;

        const vx = em.vel.x * activeScale + rx * em.spread.x;
        const vy = em.vel.y * activeScale + ry * em.spread.y;
        const vz = em.vel.z * activeScale + rz * em.spread.z;

        const px = em.origin.x + vx * tau;
        const py = em.origin.y + vy * tau + 0.5 * em.gravity * tau * tau;
        const pz = em.origin.z + vz * tau;

        // Shrink smoothly from birth to death (no tumbling!)
        const fade = em.mode === 'bubble'
          ? Math.sin(age * Math.PI)
          : (1.0 - age * 0.85) * smoothstep(0.0, 0.08, age);
        const sc = em.size * fade * clamp(activeScale, 0.4, 1.2);
        if (sc <= 0.015) continue;

        dummy.position.set(px, py, pz);
        dummy.rotation.set(0, 0, 0); // Strictly axis-aligned!
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        this.particleMesh.setMatrixAt(pIdx, dummy.matrix);
        this.particleMesh.setColorAt(pIdx, em.color);
        pIdx++;
      }
    }
    this.particleMesh.count = pIdx;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    // 2. Update Flat Grid-Aligned Voxel Foam Squares
    let fIdx = 0;
    const m = events.cycleTime;
    for (let i = 0; i < this.foamSlots.length && fIdx < this.maxFoam; i++) {
      const slot = this.foamSlots[i];
      const life = 2.6 + detHash(slot.seed, 2) * 1.6;
      const u = (t + detHash(slot.seed, 3) * life) / life;
      const age = fract(u);
      const fade = Math.sin(age * Math.PI);

      let wx = slot.x + slot.flowX * age * 1.5;
      let wz = slot.z + slot.flowZ * age * 1.5;
      let wy = slot.y;
      let sizeScale = 1.0 + detHash(slot.seed, 4) * 1.4;

      if (slot.zone === 'wavepool') {
        wy = getWavePoolSurfaceY(wx, wz, t) + 0.02;
      } else if (slot.zone === 'wavecrest') {
        // Ride breaking waves & wash onto beach sand
        const activeWave = WAVE_LAUNCH_TIMES.find((lt) => m - lt >= 1.5 && m - lt <= 5.8);
        if (activeWave !== undefined) {
          const wzFront = -28.0 + (m - activeWave) * WAVE_SPEED;
          wz = clamp(wzFront + (detHash(slot.seed, 9) - 0.5) * 3.5, 4, 29.0);
          wy = Math.max(-0.22, getWavePoolSurfaceY(wx, wz, t) + 0.03);
          sizeScale *= 1.5;
        } else {
          wz = 23.0 + detHash(slot.seed, 5) * 4.0 + Math.sin(t * 1.2 + slot.seed) * 0.6;
          wy = -0.20;
        }
      }

      // Strictly snap flat foam blocks to 0.25m voxel grid!
      const gx = Math.round(wx * 4) * 0.25;
      const gz = Math.round(wz * 4) * 0.25;
      const sc = sizeScale * fade;
      if (sc < 0.15) continue;

      dummy.position.set(gx, wy, gz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(sc, 1.0, sc);
      dummy.updateMatrix();
      this.foamMesh.setMatrixAt(fIdx, dummy.matrix);
      fIdx++;
    }
    this.foamMesh.count = fIdx;
    this.foamMesh.instanceMatrix.needsUpdate = true;

    // 3. Update Flowing Translucent Voxel Water Bars (Waterfalls & Tipping Bucket Cascade)
    let sIdx = 0;
    for (let b = 0; b < this.streamBars.length && sIdx < this.maxStreams; b++) {
      const bar = this.streamBars[b];
      let strength = 1.0;
      if (bar.mode === 'bucket') {
        strength = events.bucketDumpIntensity;
        if (strength <= 0.02) continue;
      }

      for (let k = 0; k < bar.count && sIdx < this.maxStreams; k++) {
        const lane = (detHash(bar.seed, k, 1) - 0.5) * bar.width;
        const speedMul = 0.8 + detHash(bar.seed, k, 2) * 0.4;
        const prog = fract((t * bar.speed * speedMul) / bar.length + detHash(bar.seed, k, 3));
        const dist = prog * bar.length;

        const px = bar.origin.x + lane + bar.dir.x * dist;
        const py = bar.origin.y + bar.dir.y * dist;
        const pz = bar.origin.z + bar.dir.z * dist;

        const snapX = Math.round(px * 4) * 0.25;
        const snapZ = Math.round(pz * 4) * 0.25;
        const lenY = (0.75 + detHash(bar.seed, k, 4) * 1.1) * strength;

        dummy.position.set(snapX, py, snapZ);
        dummy.rotation.set(0, 0, 0); // Axis-aligned voxel bar!
        dummy.scale.set(0.32 * strength, lenY, 0.32 * strength);
        dummy.updateMatrix();
        this.streamMesh.setMatrixAt(sIdx, dummy.matrix);
        sIdx++;
      }
    }
    this.streamMesh.count = sIdx;
    this.streamMesh.instanceMatrix.needsUpdate = true;
  }
}
