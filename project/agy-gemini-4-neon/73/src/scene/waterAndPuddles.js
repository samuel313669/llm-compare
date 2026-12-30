import * as THREE from 'three';
import {
  DIORAMA,
  SHARED_UNIFORMS,
  evalWaveHeight,
} from '../config.js';

/**
 * Checks whether a point (x, z) is inside solid land/quay/breakwater (returns true if dry land).
 */
function isPointInsideLand(x, z) {
  // West quay arm & hillside (except slipway water overlap x > -2.35)
  if (x <= DIORAMA.WEST_QUAY_X + 0.02) {
    // Allow slipway water entry from x = -2.35 to -1.5, Z ∈ [-5.6, -3.5]
    return true;
  }
  // South quay arm
  if (x <= DIORAMA.SOUTH_QUAY_MAX_X + 0.02 && z >= DIORAMA.SOUTH_QUAY_Z - 0.02) {
    return true;
  }
  // Lower boarding platform footprint (X ∈ [-0.1, 1.85], Z ∈ [4.35, 5.4])
  if (x >= -0.12 && x <= 1.87 && z >= 4.33 && z <= 5.42) {
    return true;
  }
  // Short breakwater arm
  if (x <= DIORAMA.BREAKWATER_MAX_X && z >= DIORAMA.BREAKWATER_Z_MIN && z <= DIORAMA.BREAKWATER_Z_MAX) {
    return true;
  }
  // Circular breakwater head
  const dx = x - DIORAMA.BREAKWATER_MAX_X;
  const dz = z - (-6.5);
  if (dx * dx + dz * dz <= 1.24 * 1.24) {
    return true;
  }
  return false;
}

/**
 * Builds a clean subdivided harbor water surface mesh covering the exact water area
 * of the 24x24 square diorama, with crisp perimeter triangles along the quay & breakwater.
 */
function createHarborWaterGeometry() {
  const seg = 56;
  const size = DIORAMA.SIZE;
  const step = size / seg;
  const half = DIORAMA.HALF;

  const positions = [];
  const uvs = [];
  const indices = [];
  const vertIndex = new Int32Array((seg + 1) * (seg + 1)).fill(-1);

  const getVert = (ix, iz) => {
    const key = iz * (seg + 1) + ix;
    if (vertIndex[key] !== -1) return vertIndex[key];
    const x = -half + ix * step;
    const z = -half + iz * step;
    const idx = positions.length / 3;
    positions.push(x, 0, z);
    uvs.push((x + half) / size, (z + half) / size);
    vertIndex[key] = idx;
    return idx;
  };

  for (let iz = 0; iz < seg; iz++) {
    for (let ix = 0; ix < seg; ix++) {
      const cx = -half + (ix + 0.5) * step;
      const cz = -half + (iz + 0.5) * step;
      const inLand =
        isPointInsideLand(cx, cz) &&
        isPointInsideLand(cx - step * 0.45, cz) &&
        isPointInsideLand(cx + step * 0.45, cz) &&
        isPointInsideLand(cx, cz - step * 0.45) &&
        isPointInsideLand(cx, cz + step * 0.45);
      if (inLand) continue;

      const a = getVert(ix, iz);
      const b = getVert(ix + 1, iz);
      const c = getVert(ix + 1, iz + 1);
      const d = getVert(ix, iz + 1);
      indices.push(a, d, b, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds an animated translucent vertical water cutaway curtain along an outer diorama edge.
 */
function createWaterCutawayWall(x0, z0, x1, z1, segments, material) {
  const geom = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const x = x0 + (x1 - x0) * u;
    const z = z0 + (z1 - z0) * u;
    // Top edge (wave-animated)
    positions.push(x, 0.0, z);
    uvs.push(u, 1.0);
    // Bottom edge (flush on seabed)
    positions.push(x, DIORAMA.SEABED_Y + 0.01, z);
    uvs.push(u, 0.0);
  }
  for (let i = 0; i < segments; i++) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    indices.push(a, b, c, b, d, c);
  }
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, material);
  mesh.renderOrder = 4;
  return { mesh, geom, segments, x0, z0, x1, z1 };
}

/**
 * Builds the anime posterized harbor water, translucent cutaway water profiles,
 * surging tetrapod foam rings, and live-reflecting concrete quay puddles!
 */
export function buildWaterAndPuddles(scene) {
  const waterGroup = new THREE.Group();
  waterGroup.name = 'water_and_puddles';
  scene.add(waterGroup);

  // Planar reflection RenderTarget + mirrored camera (512x512 ideal for crisp cel-posterized blocks!)
  const reflectionRT = new THREE.WebGLRenderTarget(512, 512, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.UnsignedByteType,
  });
  const reflectionCamera = new THREE.PerspectiveCamera();
  const reflectionMatrix = new THREE.Matrix4();
  const textureMatrix = new THREE.Matrix4();

  // =========================================================================
  // 1. POSTERIZED ANIME HARBOR WATER SURFACE SHADER
  // =========================================================================
  const waterUniforms = {
    uTime: SHARED_UNIFORMS.uTime,
    uSunDir: SHARED_UNIFORMS.uSunDir,
    uRainIntensity: SHARED_UNIFORMS.uRainIntensity,
    uGustFrontX: SHARED_UNIFORMS.uGustFrontX,
    uGustStrength: SHARED_UNIFORMS.uGustStrength,
    uWakeCenter: SHARED_UNIFORMS.uWakeCenter,
    uWakeStrength: SHARED_UNIFORMS.uWakeStrength,
    uWakeTime: SHARED_UNIFORMS.uWakeTime,
    uReflectionMap: { value: reflectionRT.texture },
    uTextureMatrix: { value: textureMatrix },
    // Dynamic boat hull footprints (4 boats: x, z, radius, active) for hull contact foam
    uBoatPos: {
      value: [
        new THREE.Vector4(4.1, 4.42, 1.35, 1.0),
        new THREE.Vector4(-1.5, 3.1, 1.15, 1.0),
        new THREE.Vector4(-1.5, -1.1, 1.2, 1.0),
        new THREE.Vector4(2.2, -4.65, 1.25, 1.0),
      ],
    },
  };

  const waterMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: waterUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uGustFrontX;
      uniform float uGustStrength;
      uniform vec2 uWakeCenter;
      uniform float uWakeStrength;
      uniform float uWakeTime;
      uniform mat4 uTextureMatrix;

      varying vec3 vWorldPos;
      varying vec4 vProjUv;
      varying float vWaveH;
      varying float vGustWave;
      varying float vWakeRing;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float x = wp.x;
        float z = wp.z;

        // Multi-layered gentle harbor swell
        float w1 = sin(x * 0.62 + z * 0.44 + uTime * 1.45) * 0.032;
        float w2 = cos(x * 0.95 - z * 0.72 + uTime * 1.92) * 0.020;
        float w3 = sin(x * 1.65 + z * 1.35 - uTime * 2.40) * 0.011;

        // Propagating wind-gust fine ripple band sweeping East -> West
        float proj = x * 0.92 - z * 0.26;
        float gd = proj - uGustFrontX;
        float gustMask = uGustStrength * exp(-(gd * gd) / 24.0);
        float gustW = sin(x * 3.1 - z * 1.5 + uTime * 4.5) * 0.015 * gustMask;

        // Expanding circular wake wave from departing boat
        float dWake = length(wp.xz - uWakeCenter);
        float wakeR = uWakeTime * 2.4;
        float wakeDiff = dWake - wakeR;
        float wakeEnv = uWakeStrength * exp(-(wakeDiff * wakeDiff) / 1.45) * (1.0 - smoothstep(1.0, 14.0, dWake));
        float wakeW = sin(wakeDiff * 4.8) * 0.042 * wakeEnv;

        float h = w1 + w2 + w3 + gustW + wakeW;
        wp.y += h;
        vWorldPos = wp.xyz;
        vWaveH = h;
        vGustWave = gustMask;
        vWakeRing = wakeEnv;

        vProjUv = uTextureMatrix * vec4(wp.x, 0.0, wp.z, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uRainIntensity;
      uniform sampler2D uReflectionMap;
      uniform vec4 uBoatPos[4];

      varying vec3 vWorldPos;
      varying vec4 vProjUv;
      varying float vWaveH;
      varying float vGustWave;
      varying float vWakeRing;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float animeCloudShadow(vec2 xz, float t) {
        float cx = xz.x * 0.085 - t * 0.26;
        float cz = xz.y * 0.075 + t * 0.14;
        float softDrift = 0.5 + 0.5 * sin(cx + sin(cz * 1.3) * 0.7);
        float ambientCloud = smoothstep(0.68, 0.96, softDrift) * 0.22;
        float cycleT = mod(t, 64.0);
        float passShadow = 0.0;
        if (cycleT >= 48.2 && cycleT <= 54.6) {
          float u = (cycleT - 48.2) / 6.4;
          float front = mix(16.0, -16.0, u);
          float diag = xz.x * 0.75 - xz.y * 0.66;
          float d = diag - front;
          passShadow = exp(-(d * d) / 78.0) * sin(u * 3.14159265) * 0.78;
        }
        return clamp(ambientCloud + passShadow, 0.0, 0.88);
      }

      // Concentric anime raindrop ripples across harbor water
      float rainRipples(vec2 xz, float t, float intensity) {
        float total = 0.0;
        for (int layer = 0; layer < 2; layer++) {
          float scale = layer == 0 ? 0.55 : 0.82;
          vec2 uv = xz * scale + float(layer) * 17.3;
          vec2 id = floor(uv);
          vec2 f = fract(uv);
          float h = hash21(id + float(layer) * 31.7);
          float speed = 0.72 + h * 0.45;
          float life = fract(t * speed + h * 7.13);
          vec2 center = vec2(0.2 + 0.6 * hash21(id + 3.1), 0.2 + 0.6 * hash21(id + 9.7));
          float dist = length(f - center);
          float radius = life * 0.42;
          float ring = 1.0 - smoothstep(0.0, 0.036, abs(dist - radius));
          float fade = (1.0 - life) * smoothstep(0.0, 0.12, life);
          float isAlive = step(1.0 - intensity * 0.88, h);
          total += ring * fade * isAlive;
        }
        return clamp(total, 0.0, 1.0);
      }

      // Signed approximate distance to quay walls / breakwater / tetrapod zones for crisp shoreline foam
      float shoreDistance(vec2 p) {
        float d = 10.0;
        // West quay face x = -2.4, z ∈ [-5.6, 5.4]
        if (p.y > -5.7 && p.y < 5.5) d = min(d, abs(p.x - (-2.4)));
        // South quay face z = 5.4, x ∈ [-2.4, 6.4]
        if (p.x > -2.5 && p.x < 6.5) d = min(d, abs(p.y - 5.4));
        // South quay east wall x = 6.4, z ∈ [5.4, 12.0]
        if (p.y > 5.3 && p.y < 12.1) d = min(d, abs(p.x - 6.4));
        // Breakwater faces z = -5.6 & z = -7.4 for x ∈ [-2.4, 5.6]
        if (p.x > -2.5 && p.x < 5.7) {
          d = min(d, abs(p.y - (-5.6)));
          d = min(d, abs(p.y - (-7.4)));
        }
        // Circular breakwater head at (5.6, -6.5), radius 1.25
        d = min(d, max(0.0, length(p - vec2(5.6, -6.5)) - 1.25));
        // Slipway waterline near x = -2.2, z ∈ [-5.6, -3.5]
        if (p.y > -5.6 && p.y < -3.5) d = min(d, abs(p.x - (-2.2)));
        return d;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float t = uTime;
        float cloud = animeCloudShadow(p, t);
        float sunClear = 1.0 - cloud * 0.78;

        // Wave gradient for planar reflection UV warp & crisp cel-fractured reflection blocks
        float wx = cos(p.x * 0.62 + p.y * 0.44 + t * 1.45) * 0.032 +
                   sin(p.x * 1.45 - p.y * 1.15 + t * 2.2) * 0.024 +
                   sin(p.x * 3.2 - p.y * 1.4 + t * 4.5) * 0.022 * vGustWave;
        float wz = sin(p.x * 0.85 - p.y * 0.92 + t * 1.75) * 0.030 +
                   cos(p.x * 1.75 + p.y * 1.35 - t * 2.5) * 0.020;

        float rip = rainRipples(p, t, uRainIntensity);

        // Sample live planar reflection & convert linear RenderTarget -> sRGB for crisp anime luminance!
        vec2 refUv = vProjUv.xy / max(vProjUv.w, 0.0001);
        vec2 warp = vec2(wx * 1.25 + rip * 0.012, wz * 0.90 + vWakeRing * 0.028);
        // Subtle horizontal anime block-slicing so boat & lighthouse reflections fracture into clean ribbons
        float sliceShift = sin(p.y * 5.2 + t * 2.1 + sin(p.x * 1.9) * 1.1) * 0.012;
        vec2 sampleUv = clamp(refUv + warp + vec2(sliceShift, 0.0), vec2(0.01), vec2(0.99));
        vec3 rawRefLin = texture2D(uReflectionMap, sampleUv).rgb;
        vec3 rawRef = pow(max(rawRefLin, vec3(0.0)), vec3(1.0 / 2.2));

        // POSTERIZED (色块化) ANIME WATER REFLECTION!
        // Crisp graphic color blocks of deep harbor blue-teal, sea-glass cyan, sunlit aqua & bright boat-white!
        float lum = dot(rawRef, vec3(0.299, 0.587, 0.114));
        float sat = max(max(rawRef.r, rawRef.g), rawRef.b) - min(min(rawRef.r, rawRef.g), rawRef.b);
        float waveChop = sin(p.x * 2.2 + p.y * 3.6 + t * 2.0) * 0.055;
        float qLum = lum + waveChop;

        vec3 colDeepBlue = vec3(0.14, 0.45, 0.57);   // Deep harbor blue-teal shadow block
        vec3 colSeaTeal  = vec3(0.29, 0.69, 0.74);   // Signature sea-glass teal block
        vec3 colAquaMid  = vec3(0.55, 0.86, 0.87);   // Sunlit pale turquoise sky block
        vec3 colBoatWht  = vec3(0.94, 0.98, 0.98);   // Crisp boat-hull & sky-white reflection block

        vec3 postRef = colDeepBlue;
        postRef = mix(postRef, colSeaTeal, smoothstep(0.40, 0.43, qLum));
        postRef = mix(postRef, colAquaMid, smoothstep(0.64, 0.67, qLum));
        postRef = mix(postRef, colBoatWht, smoothstep(0.84, 0.87, qLum));

        // Preserve vibrant accent reflections (red lighthouse, orange buoys, yellow hazard curb) as crisp flat blocks!
        float isWarmAccent = step(0.15, rawRef.r - rawRef.b) * step(0.18, sat);
        vec3 warmBlock = mix(vec3(0.88, 0.43, 0.34), vec3(0.95, 0.82, 0.38), smoothstep(0.48, 0.68, rawRef.g));
        postRef = mix(postRef, warmBlock, isWarmAccent * 0.68);

        // View-angle Fresnel: steep angle looks cleanly THROUGH to seabed/tires/fish; grazing shows posterized reflections
        vec3 N = normalize(vec3(-wx * 2.0, 1.0, -wz * 2.0));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.0);

        // Luminous clear sea-glass water body color
        float dShore = shoreDistance(p);
        vec3 waterBase = mix(vec3(0.42, 0.83, 0.83), vec3(0.24, 0.65, 0.72), smoothstep(0.2, 6.2, dShore));
        vec3 waterCol = mix(waterBase, postRef, clamp(0.54 + fresnel * 0.42, 0.0, 0.92));

        // Darken softly under passing cloud shadow
        waterCol *= mix(1.0, 0.80, cloud);

        // Crisp cel-shaded white shoreline foam + boat contact foam + wake ring crest
        float shoreWave = sin(t * 2.2 + p.x * 1.8 - p.y * 1.4) * 0.07;
        float shoreFoam = 1.0 - smoothstep(0.10 + shoreWave, 0.22 + shoreWave, dShore);
        float shoreFoam2 = smoothstep(0.28, 0.32, dShore) * (1.0 - smoothstep(0.40, 0.46, dShore)) *
                           step(0.22, sin(p.x * 3.0 + p.y * 2.7 - t * 2.6));

        float boatFoam = 0.0;
        for (int i = 0; i < 4; i++) {
          vec4 bp = uBoatPos[i];
          if (bp.w > 0.5) {
            float db = length(p - bp.xy);
            float bWave = sin(t * 2.4 + float(i) * 1.7 + p.x * 2.5) * 0.045;
            boatFoam = max(boatFoam, (1.0 - smoothstep(bp.z - 0.08 + bWave, bp.z + 0.14 + bWave, db)) *
                                     smoothstep(bp.z - 0.42, bp.z - 0.18, db));
          }
        }

        float wakeFoam = smoothstep(0.36, 0.62, vWakeRing) * step(0.1, sin(length(p - vec2(4.0, -5.0)) * 5.0 - t * 6.0));
        float gustShimmer = vGustWave * smoothstep(0.62, 0.85, sin(p.x * 5.2 - p.y * 2.6 + t * 6.5)) * 0.42;

        float totalFoam = clamp(shoreFoam * 0.82 + shoreFoam2 * 0.32 + boatFoam * 0.48 + wakeFoam * 0.68, 0.0, 1.0);
        waterCol = mix(waterCol, vec3(0.96, 0.99, 0.99), totalFoam);

        // Concentric raindrop ripple bright white-cyan rings
        waterCol = mix(waterCol, vec3(0.95, 0.99, 1.0), rip * 0.52);

        // Crisp intermittent anime water glints (粼光) — warm gold & sky-white diamond sparkles!
        vec2 glintCell = floor(p * 2.5);
        vec2 glintF = fract(p * 2.5) - 0.5;
        float gh = hash21(glintCell);
        float glintBlink = smoothstep(0.72, 0.96, sin(t * (2.6 + gh * 3.1) + gh * 25.0));
        vec3 H = normalize(normalize(uSunDir) + V);
        float specMask = smoothstep(0.50, 0.90, dot(N, H));
        float diamond = 1.0 - smoothstep(0.06, 0.19, abs(glintF.x) * 1.4 + abs(glintF.y) * 2.2);
        float glint = diamond * glintBlink * (0.32 + 0.68 * specMask) * sunClear * step(0.30, gh);
        waterCol += mix(vec3(1.0, 0.95, 0.78), vec3(1.0, 0.99, 0.95), gh) * (glint * 0.95 + gustShimmer * sunClear);

        // Crystal-clear translucent sea-glass alpha: reveals seabed, tires & fish cleanly while showing vivid posterized reflections!
        float alpha = clamp(0.52 + fresnel * 0.34 + totalFoam * 0.38 + rip * 0.16, 0.48, 0.94);
        gl_FragColor = vec4(waterCol, alpha);
      }
    `,
  });

  const waterMesh = new THREE.Mesh(createHarborWaterGeometry(), waterMat);
  waterMesh.name = 'harbor_water_surface';
  waterMesh.renderOrder = 3;
  waterGroup.add(waterMesh);

  // =========================================================================
  // 2. TRANSLUCENT TEAL-GREEN WATER CUTAWAY PROFILE WALLS
  // =========================================================================
  const cutawayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SHARED_UNIFORMS.uTime,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWp;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWp;
      void main() {
        // Vertical sea-glass depth gradient (bright crystal cyan at top -> rich translucent teal near seabed)
        vec3 topCol = vec3(0.45, 0.84, 0.84);
        vec3 midCol = vec3(0.24, 0.65, 0.72);
        vec3 botCol = vec3(0.14, 0.45, 0.56);
        vec3 col = mix(botCol, midCol, smoothstep(0.0, 0.55, vUv.y));
        col = mix(col, topCol, smoothstep(0.55, 0.98, vUv.y));

        // Subtle anime diagonal glass sheen & vertical underwater caustic shafts
        float ray = sin(vWp.x * 1.1 + vWp.z * 0.9 + vUv.y * 1.6 + uTime * 0.85) * 0.5 + 0.5;
        col += vec3(0.46, 0.90, 0.90) * pow(ray, 3.0) * vUv.y * 0.16;

        // Crisp bright meniscus rim right along the undulating wave top edge!
        float meniscus = smoothstep(0.955, 0.992, vUv.y);
        col = mix(col, vec3(0.93, 0.99, 0.99), meniscus * 0.82);

        // Crisp thin ink line along bottom seabed seam & outer vertical edges
        float border = max(1.0 - smoothstep(0.0, 0.025, vUv.y), max(1.0 - smoothstep(0.0, 0.012, vUv.x), smoothstep(0.988, 1.0, vUv.x)));
        col = mix(col, vec3(0.16, 0.36, 0.45), border * 0.45);

        float alpha = clamp(0.32 + (1.0 - vUv.y) * 0.18 + meniscus * 0.46, 0.28, 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Exposed cutaway water walls flush with the 24x24 square diorama boundary:
  // 1) East full wall: X = +12, Z ∈ [-12, +12]
  // 2) South right wall: Z = +12, X ∈ [+6.4, +12]
  // 3) North right wall: Z = -12, X ∈ [-2.4, +12]
  const cutawayWalls = [
    createWaterCutawayWall(12.0, -12.0, 12.0, 12.0, 48, cutawayMat),
    createWaterCutawayWall(6.4, 12.0, 12.0, 12.0, 20, cutawayMat),
    createWaterCutawayWall(-2.4, -12.0, 12.0, -12.0, 36, cutawayMat),
  ];
  for (const cw of cutawayWalls) {
    waterGroup.add(cw.mesh);
  }

  // =========================================================================
  // 3. SURGING CEL-SHADED FOAM AMONG TETRAPODS (消波块之间的克制白色浪花)
  // =========================================================================
  const foamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SHARED_UNIFORMS.uTime,
      uWakeBoost: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWakeBoost;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);
        float pulse = 0.5 + 0.5 * sin(uTime * 1.9 + ang * 3.0);
        float edge = 0.62 + 0.14 * sin(ang * 5.0 + uTime * 1.6) + 0.10 * pulse + uWakeBoost * 0.14;
        float outerRing = (1.0 - smoothstep(edge - 0.06, edge, r)) * smoothstep(edge - 0.34, edge - 0.18, r);
        float innerBlot = (1.0 - smoothstep(0.32 + pulse * 0.08, 0.38 + pulse * 0.08, r)) * 0.55;
        float alpha = clamp((outerRing * 0.85 + innerBlot) * (0.68 + 0.32 * uWakeBoost), 0.0, 0.88);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(0.95, 0.99, 0.99, alpha);
      }
    `,
  });

  const tetrapodFoamSpots = [
    [6.95, -6.55, 1.55],
    [6.55, -7.55, 1.45],
    [5.35, -7.85, 1.35],
    [7.25, -7.2, 1.35],
    [6.95, 10.65, 1.45],
    [7.62, 11.1, 1.3],
    [6.98, 9.65, 1.25],
  ];
  const foamPatches = [];
  for (let i = 0; i < tetrapodFoamSpots.length; i++) {
    const [fx, fz, rad] = tetrapodFoamSpots[i];
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(rad * 2, rad * 2), foamMat);
    patch.rotation.x = -Math.PI / 2;
    patch.rotation.z = i * 1.1;
    patch.position.set(fx, 0.045, fz);
    patch.renderOrder = 5;
    waterGroup.add(patch);
    foamPatches.push({ mesh: patch, x: fx, z: fz, baseR: rad, phase: i * 0.9 });
  }

  // =========================================================================
  // 4. CONCRETE QUAY RAIN PUDDLES WITH LIVE PLANAR REFLECTION + CONCENTRIC RIPPLES
  // =========================================================================
  const puddleMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uTime: SHARED_UNIFORMS.uTime,
      uRainIntensity: SHARED_UNIFORMS.uRainIntensity,
      uReflectionMap: { value: reflectionRT.texture },
      uTextureMatrix: { value: textureMatrix },
    },
    vertexShader: /* glsl */ `
      uniform mat4 uTextureMatrix;
      varying vec2 vUv;
      varying vec3 vWp;
      varying vec4 vProjUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        // Project onto reflection plane (offset slight upward tilt for crisp quay-level boat/lamppost reflection)
        vProjUv = uTextureMatrix * vec4(wp.x, 0.0, wp.z, 1.0);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uRainIntensity;
      uniform sampler2D uReflectionMap;
      varying vec2 vUv;
      varying vec3 vWp;
      varying vec4 vProjUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.12, 567.89));
        p += dot(p, p + 33.4);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float ang = atan(p.y, p.x);
        // Organic irregular puddle contour
        float boundary = 0.78 + 0.14 * sin(ang * 3.0 + 0.8) + 0.08 * cos(ang * 5.0 - 1.1);
        float dist = length(p);
        float mask = 1.0 - smoothstep(boundary - 0.16, boundary, dist);
        if (mask < 0.01) discard;

        // Concentric raindrop & umbrella-drip ripples on puddle surface
        float rip = 0.0;
        for (int k = 0; k < 3; k++) {
          float fk = float(k);
          float life = fract(uTime * (0.58 + fk * 0.17) + fk * 0.37);
          vec2 c = vec2(sin(fk * 2.3) * 0.32, cos(fk * 1.9) * 0.28);
          float rd = length(p - c);
          float ring = 1.0 - smoothstep(0.0, 0.048, abs(rd - life * 0.56));
          rip += ring * (1.0 - life) * smoothstep(0.0, 0.1, life);
        }
        rip = clamp(rip * (0.55 + 0.6 * uRainIntensity), 0.0, 1.0);

        // Sample live reflected scene (boats, lamppost, sky & flying seagulls!) + linear->sRGB gamma!
        vec2 refUv = vProjUv.xy / max(vProjUv.w, 0.0001);
        vec2 sampleUv = clamp(refUv + vec2(rip * 0.014, -0.018 + rip * 0.010), vec2(0.01), vec2(0.99));
        vec3 refCol = pow(max(texture2D(uReflectionMap, sampleUv).rgb, vec3(0.0)), vec3(1.0 / 2.2));

        // Clean high-key anime sky-glass puddle reflection
        vec3 skyTint = vec3(0.82, 0.94, 0.96);
        vec3 col = mix(skyTint, refCol * 1.04, 0.74);
        // Subtle crisp wet concrete rim darkening
        float rim = smoothstep(boundary - 0.20, boundary - 0.04, dist);
        col = mix(col, vec3(0.62, 0.74, 0.78), rim * 0.38);
        // Bright white concentric ripple highlights
        col = mix(col, vec3(0.99, 1.0, 1.0), rip * 0.72);

        gl_FragColor = vec4(col, mask * 0.80);
      }
    `,
  });

  // 4 organic quay puddles (prominent one right beside instrument cases & clear umbrella!)
  const puddleSpecs = [
    { x: 2.35, z: 7.45, sx: 2.55, sz: 1.85, ry: 0.25 }, // Foreground puddle beside cases & umbrella (Shot 4!)
    { x: -3.55, z: 3.15, sx: 1.75, sz: 1.25, ry: -0.4 }, // Waterfront street puddle near waiting room
    { x: -4.15, z: -1.65, sx: 1.85, sz: 1.35, ry: 0.6 }, // Puddle outside Co-op Warehouse roller shutter
    { x: -6.25, z: 9.15, sx: 2.40, sz: 1.65, ry: -0.22 }, // Broad foreground-left quay puddle reflecting waiting room & sky!
  ];
  for (const ps of puddleSpecs) {
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(ps.sx, ps.sz), puddleMat);
    pm.rotation.x = -Math.PI / 2;
    pm.rotation.z = ps.ry;
    pm.position.set(ps.x, DIORAMA.QUAY_Y + 0.008, ps.z);
    pm.renderOrder = 2;
    waterGroup.add(pm);
  }

  // =========================================================================
  // LIVE PLANAR REFLECTION PASS RENDERER + CUTAWAY WAVE SYNC
  // =========================================================================
  const normal = new THREE.Vector3(0, 1, 0);
  const clipPlane = new THREE.Plane(normal, 0.02);
  const lookAtTarget = new THREE.Vector3();
  const view = new THREE.Vector3();
  const camWorldPos = new THREE.Vector3();

  function renderReflection(renderer, sceneRef, mainCamera, skipObjects = null) {
    // Only need reflection pass when camera is above water surface
    mainCamera.getWorldPosition(camWorldPos);
    if (camWorldPos.y < -0.15) return;

    // Mirror camera across Y = 0
    reflectionCamera.copy(mainCamera);
    reflectionCamera.position.set(camWorldPos.x, -camWorldPos.y, camWorldPos.z);

    // Compute mirrored look-at target
    view.set(0, 0, -1).applyQuaternion(mainCamera.quaternion);
    lookAtTarget.copy(camWorldPos).add(view);
    lookAtTarget.y = -lookAtTarget.y;

    reflectionCamera.up.set(0, 1, 0);
    reflectionCamera.lookAt(lookAtTarget);
    reflectionCamera.updateMatrixWorld();
    reflectionCamera.updateProjectionMatrix();

    // Update projective texture matrix (maps world pos -> reflectionRT UV)
    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(reflectionCamera.projectionMatrix);
    textureMatrix.multiply(reflectionCamera.matrixWorldInverse);

    // Render scene above Y = 0 cleanly without water surface or rain particles
    const prevVis = waterGroup.visible;
    const prevTarget = renderer.getRenderTarget();
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevClip = renderer.clippingPlanes;
    const savedSkip = [];

    waterGroup.visible = false;
    if (skipObjects) {
      for (const obj of skipObjects) {
        if (obj) {
          savedSkip.push([obj, obj.visible]);
          obj.visible = false;
        }
      }
    }
    renderer.shadowMap.autoUpdate = false;
    renderer.clippingPlanes = [clipPlane];
    renderer.setRenderTarget(reflectionRT);
    renderer.clear();
    renderer.render(sceneRef, reflectionCamera);

    for (const [obj, vis] of savedSkip) obj.visible = vis;
    renderer.setRenderTarget(prevTarget);
    renderer.clippingPlanes = prevClip;
    renderer.shadowMap.autoUpdate = prevShadowAuto;
    waterGroup.visible = prevVis;
  }

  function resize(w, h) {
    const rw = Math.min(768, Math.max(384, Math.round(w * 0.35)));
    const rh = Math.min(768, Math.max(384, Math.round(h * 0.35)));
    if (reflectionRT.width !== rw || reflectionRT.height !== rh) {
      reflectionRT.setSize(rw, rh);
    }
  }

  function update(t, boatPositions = null, wakeFoamBoost = 0) {
    // Sync top vertices of the 3 translucent cutaway water walls to match exact wave surface height!
    for (const cw of cutawayWalls) {
      const pos = cw.geom.attributes.position;
      for (let i = 0; i <= cw.segments; i++) {
        const u = i / cw.segments;
        const x = cw.x0 + (cw.x1 - cw.x0) * u;
        const z = cw.z0 + (cw.z1 - cw.z0) * u;
        const wy = evalWaveHeight(x, z, t);
        pos.setY(i * 2, wy);
      }
      pos.needsUpdate = true;
    }

    // Update tetrapod surging foam height & wake boost
    foamMat.uniforms.uWakeBoost.value = wakeFoamBoost;
    for (const fp of foamPatches) {
      const wy = evalWaveHeight(fp.x, fp.z, t);
      fp.mesh.position.y = wy + 0.035;
      const sc = 1.0 + Math.sin(t * 1.45 + fp.phase) * 0.06 + wakeFoamBoost * 0.12;
      fp.mesh.scale.set(sc, sc, 1);
    }

    // Sync boat hull footprints for dynamic hull foam
    if (boatPositions) {
      for (let i = 0; i < Math.min(4, boatPositions.length); i++) {
        const bp = boatPositions[i];
        waterUniforms.uBoatPos.value[i].set(bp.x, bp.z, bp.radius, bp.active ? 1.0 : 0.0);
      }
    }
  }

  return {
    waterGroup,
    waterMesh,
    reflectionRT,
    renderReflection,
    resize,
    update,
  };
}
