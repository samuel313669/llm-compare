import * as THREE from 'three';
import { getGroundHeight, WATER_LEVEL, fbm2D, clamp01, smoothstepRange } from './terrain.js';
import { SPINE_OFFSET } from './track.js';

const ENV_FOG_COLOR = 0x4a2952;
const ENV_FOG_DENSITY = 0.00095;
const ENV_STATION_X = -152.0;
const ENV_STATION_Z = 58.0;
const ENV_FERRIS_X = -36.0;
const ENV_FERRIS_Z = 12.0;
const ENV_FERRIS_ROT_Y = 0.32;
const ENV_FERRIS_RADIUS = 29.0;
const ENV_FERRIS_HUB_Y = 35.0;
const ENV_FERRIS_ROT_SPEED = 0.14;
const ENV_FERRIS_GONDOLA_COUNT = 16;
const ENV_NEON_RING_COUNT = 18;
const ENV_NEON_INNER_RADIUS = 3.45;
const ENV_NEON_PALETTE = [0x00f5ff, 0xff2ec4, 0xffb800, 0xa855f7];

/**
 * Deterministic seeded PRNG (Mulberry32) so park scenery layout is identical across reloads.
 */
function envCreateRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296.0;
  };
}

/**
 * Lightweight self-contained BufferGeometry merger (no external addon imports required).
 * Converts all inputs to non-indexed with position & normal attributes and disposes temporaries.
 */
function envMergeGeometries(geometries) {
  const prepared = [];
  let totalVerts = 0;

  for (let i = 0; i < geometries.length; i++) {
    const src = geometries[i];
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute('position');
    totalVerts += posAttr.count;
    prepared.push(g);
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (let i = 0; i < prepared.length; i++) {
    const g = prepared[i];
    const posAttr = g.getAttribute('position');
    const normAttr = g.getAttribute('normal');
    positions.set(posAttr.array, offset * 3);
    normals.set(normAttr.array, offset * 3);
    offset += posAttr.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

/**
 * Shortest distance squared from point (x, z) to the curved cobblestone promenade
 * connecting Station Plaza (-152, 58) to Ferris Wheel Plaza (-36, 12).
 */
function envPromenadeDistanceSq(x, z) {
  const ax = -142.0;
  const az = 56.0;
  const cx = -92.0;
  const cz = 46.0;
  const bx = -48.0;
  const bz = 18.0;

  let minD2 = Infinity;
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const inv = 1.0 - t;
    const px = inv * inv * ax + 2.0 * inv * t * cx + t * t * bx;
    const pz = inv * inv * az + 2.0 * inv * t * cz + t * t * bz;
    const dx = x - px;
    const dz = z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return minD2;
}

/**
 * Evaluates a point and outward unit normal along the curved Station-to-Ferris promenade.
 */
function envSamplePromenade(t) {
  const ax = -142.0;
  const az = 56.0;
  const cx = -92.0;
  const cz = 46.0;
  const bx = -48.0;
  const bz = 18.0;
  const inv = 1.0 - t;

  const x = inv * inv * ax + 2.0 * inv * t * cx + t * t * bx;
  const z = inv * inv * az + 2.0 * inv * t * cz + t * t * bz;
  const tx = 2.0 * inv * (cx - ax) + 2.0 * t * (bx - cx);
  const tz = 2.0 * inv * (cz - az) + 2.0 * t * (bz - cz);
  const len = Math.hypot(tx, tz) || 1.0;

  return { x, z, nx: -tz / len, nz: tx / len };
}

/**
 * Checks whether point (x, z) maintains at least `minDist` horizontal clearance
 * from every sampled point of the roller coaster track.
 */
function envIsClearOfTrack(track, x, z, minDist) {
  if (!track || !track.points) return true;
  const pts = track.points;
  const minD2 = minDist * minDist;
  for (let i = 0; i < pts.length; i++) {
    const dx = x - pts[i].x;
    const dz = z - pts[i].z;
    if (dx * dx + dz * dz < minD2) {
      return false;
    }
  }
  return true;
}

/**
 * Signed shortest cyclic arc-length delta (targetS - currentS) on a closed track loop.
 */
function envCyclicDeltaS(currentS, targetS, totalLength) {
  let d = ((targetS - currentS) % totalLength + totalLength) % totalLength;
  if (d > totalLength * 0.5) d -= totalLength;
  return d;
}

/**
 * 1. Dusk Orange-Pink-Purple Gradient Skybox with glowing sun, Mie halo,
 * drifting procedural sunset clouds, and twinkling twilight zenith stars.
 */
function envBuildSunsetSkybox(sunDirection) {
  const skyGeo = new THREE.SphereGeometry(1650, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDirection.clone() },
      uTime: { value: 0.0 },
    },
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

      float envHash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float envHash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      float envNoise2D(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = envHash21(i);
        float b = envHash21(i + vec2(1.0, 0.0));
        float c = envHash21(i + vec2(0.0, 1.0));
        float d = envHash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float envFbmClouds(vec2 p) {
        float val = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          val += amp * envNoise2D(p);
          p = rot * p * 2.04 + vec2(3.7, 1.9);
          amp *= 0.5;
        }
        return val;
      }

      vec3 envSrgbToLinear(vec3 c) {
        return pow(max(c, vec3(0.0001)), vec3(2.2));
      }

      void main() {
        vec3 dir = normalize(vDir);
        vec3 sunDir = normalize(uSunDir);

        float h = clamp(dir.y, 0.0, 1.0);
        float sunCos = dot(dir, sunDir);
        float sunPos = max(sunCos, 0.0001);
        float sunSide = clamp(sunCos * 0.5 + 0.5, 0.0001, 1.0);

        // Artistic sunset palette in linear space: apricot-gold -> coral-pink -> orchid-purple -> twilight indigo
        vec3 colHorizon = envSrgbToLinear(vec3(1.000, 0.541, 0.239)); // #ff8a3d
        vec3 colCoral   = envSrgbToLinear(vec3(1.000, 0.353, 0.490)); // #ff5a7d
        vec3 colOrchid  = envSrgbToLinear(vec3(0.431, 0.227, 0.588)); // #6e3a96
        vec3 colZenith  = envSrgbToLinear(vec3(0.071, 0.043, 0.157)); // #120b28

        vec3 antiHorizon = envSrgbToLinear(vec3(0.76, 0.36, 0.52));
        vec3 antiCoral   = envSrgbToLinear(vec3(0.56, 0.28, 0.58));

        // Azimuthal warmth: richer apricot-gold toward the sun, soft Belt-of-Venus rose-violet opposite
        vec3 warmHorizon = mix(antiHorizon, colHorizon, pow(sunSide, 0.72));
        vec3 warmCoral   = mix(antiCoral, colCoral, pow(sunSide, 0.82));

        vec3 sky = mix(warmHorizon, warmCoral, smoothstep(0.0, 0.13, h));
        sky = mix(sky, colOrchid, smoothstep(0.11, 0.38, h));
        sky = mix(sky, colZenith, smoothstep(0.32, 0.84, h));

        // Subtle below-horizon plum-amber blend so horizon never hard-clips
        if (dir.y < 0.0) {
          float below = clamp(-dir.y * 5.5, 0.0, 1.0);
          sky = mix(warmHorizon * 0.72, envSrgbToLinear(vec3(0.18, 0.10, 0.24)), below);
        }

        // Horizon golden atmospheric glow band near sun azimuth
        float horizGlow = exp(-abs(dir.y) * 9.0) * pow(sunPos, 2.8);
        sky += vec3(1.15, 0.30, 0.05) * horizGlow * 0.65;

        // Lush Mie atmospheric scattering halo & crisp incandescent sun disc (HDR for ACESFilmic)
        float mieBroad = pow(sunPos, 12.0);
        float mieTight = pow(sunPos, 120.0);
        float sunDisc  = smoothstep(0.9987, 0.99945, sunCos);

        sky += vec3(1.15, 0.30, 0.08) * mieBroad * 0.62;
        sky += vec3(1.65, 0.82, 0.22) * mieTight * 1.15;
        sky += vec3(4.20, 3.10, 1.65) * sunDisc;

        // Soft animated drifting procedural sunset clouds
        float cloudMask = 0.0;
        if (dir.y > 0.015) {
          vec2 cloudUv = dir.xz / (dir.y + 0.155);
          vec2 driftA = vec2(uTime * 0.0085, uTime * 0.0042);
          vec2 driftB = vec2(-uTime * 0.0048, uTime * 0.0064);

          float n1 = envFbmClouds(cloudUv * vec2(0.42, 0.62) + driftA);
          float n2 = envFbmClouds(cloudUv * vec2(0.95, 0.52) + driftB + vec2(4.1, 2.3));
          float density = n1 * 0.68 + n2 * 0.32;
          float wisps = smoothstep(0.47, 0.77, density);

          float bandFade = smoothstep(0.02, 0.14, dir.y) * (1.0 - smoothstep(0.60, 0.94, dir.y));
          cloudMask = wisps * bandFade;

          // Sunlit peach-gold silver linings facing sun, dusty rose-violet cloud bellies
          float sunEdge = pow(sunPos, 3.0);
          vec3 cloudLit = mix(
            envSrgbToLinear(vec3(0.98, 0.52, 0.56)),
            envSrgbToLinear(vec3(1.00, 0.74, 0.42)) * 1.35,
            sunEdge
          );
          vec3 cloudShade = mix(
            envSrgbToLinear(vec3(0.24, 0.14, 0.36)),
            envSrgbToLinear(vec3(0.56, 0.27, 0.46)),
            sunSide * 0.75
          );
          float litFactor = clamp(smoothstep(0.45, 0.80, n2) * 0.65 + sunEdge * 0.65, 0.0, 1.0);
          vec3 cloudCol = mix(cloudShade, cloudLit, litFactor);

          // Bright solar rim scatter through thin cloud edges near the sun
          cloudCol += vec3(1.45, 0.58, 0.16) * pow(sunPos, 18.0) * (1.0 - wisps * 0.45) * 0.65;

          sky = mix(sky, cloudCol, cloudMask * 0.78);
        }

        // Subtle twinkling twilight stars high near the zenith (y > 0.35)
        if (dir.y > 0.35) {
          float starZone = smoothstep(0.35, 0.72, dir.y) * (1.0 - cloudMask * 0.92);
          vec3 starGrid = dir * 195.0;
          vec3 cell = floor(starGrid);
          vec3 local = fract(starGrid) - 0.5;
          float rnd = envHash31(cell);
          if (rnd > 0.972) {
            vec3 starOffset = vec3(
              envHash31(cell + 13.7),
              envHash31(cell + 29.1),
              envHash31(cell + 47.3)
            ) - 0.5;
            float dStar = length(local - starOffset * 0.55);
            float core = 1.0 - smoothstep(0.02, 0.16, dStar);
            float twinkle = 0.62 + 0.38 * sin(uTime * (1.8 + fract(rnd * 83.1) * 3.4) + rnd * 62.83);
            vec3 starTint = mix(vec3(0.75, 0.84, 1.15), vec3(1.15, 0.88, 0.64), fract(rnd * 37.0));
            sky += starTint * core * twinkle * starZone * 1.15;
          }
        }

        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = 'SunsetSkybox';
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  return { mesh: skyMesh, material: skyMat };
}

/**
 * 2. Sunset Lighting Rig & Exponential Atmospheric Twilight Fog.
 */
function envBuildSunsetLighting(scene, sunDirection) {
  scene.fog = new THREE.FogExp2(ENV_FOG_COLOR, ENV_FOG_DENSITY);
  scene.background = new THREE.Color(0x2a173b);

  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'SunsetLights';

  // Primary low-angle golden sunset sun light casting soft shadows across the park
  const sunLight = new THREE.DirectionalLight(0xff9e5e, 2.6);
  sunLight.name = 'SunsetSunLight';
  sunLight.position.copy(sunDirection).multiplyScalar(320.0);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  sunLight.shadow.camera.left = -230;
  sunLight.shadow.camera.right = 230;
  sunLight.shadow.camera.top = 230;
  sunLight.shadow.camera.bottom = -230;
  sunLight.shadow.camera.near = 40;
  sunLight.shadow.camera.far = 760;
  sunLight.shadow.bias = -0.0014;
  sunLight.shadow.normalBias = 0.38;
  lightsGroup.add(sunLight);

  // Warm peach-top / deep twilight violet-bottom hemisphere fill
  const hemiLight = new THREE.HemisphereLight(0xffb596, 0x322254, 1.18);
  hemiLight.name = 'SunsetHemiLight';
  lightsGroup.add(hemiLight);

  // Opposite cool-magenta rim directional light to preserve crisp track & train silhouettes
  const rimLight = new THREE.DirectionalLight(0xd98cff, 0.85);
  rimLight.name = 'TwilightRimLight';
  rimLight.position.set(180, 120, 220);
  lightsGroup.add(rimLight);

  return lightsGroup;
}

/**
 * 3. Park Island Terrain Mesh conforming to exact getGroundHeight(x, z)
 * with painterly dusk shoreline sand, lush warm-olive meadow, and stone plazas.
 */
function envBuildParkTerrain() {
  const geo = new THREE.PlaneGeometry(760, 760, 148, 148);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.getAttribute('position');
  const vertCount = pos.count;
  const colors = new Float32Array(vertCount * 3);

  const cLakebedDeep = new THREE.Color(0x1b1c36);
  const cSandWet = new THREE.Color(0x9a6953);
  const cSandGold = new THREE.Color(0xd79b68);
  const cGrassBase = new THREE.Color(0x455c3f);
  const cGrassWarm = new THREE.Color(0x6d7644);
  const cGrassShadow = new THREE.Color(0x2f4338);
  const cPlazaStone = new THREE.Color(0x846f7b);
  const cPlazaWarm = new THREE.Color(0xa18482);
  const cTmp = new THREE.Color();

  for (let i = 0; i < vertCount; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getGroundHeight(x, z);
    pos.setY(i, y);

    const nMacro = fbm2D(x * 0.018 + 3.1, z * 0.018 - 1.7, 3);
    const nMicro = fbm2D(x * 0.065 - 7.4, z * 0.065 + 5.2, 2);

    if (y < -0.5) {
      const tDepth = smoothstepRange(-3.4, -0.5, y);
      cTmp.copy(cLakebedDeep).lerp(cSandWet, tDepth * 0.65);
    } else if (y < 0.9) {
      const tShore = smoothstepRange(-0.5, 0.9, y);
      cTmp.copy(cSandWet).lerp(cSandGold, smoothstepRange(0.0, 0.65, tShore));
      // Blend gracefully into meadow edge near upper shoreline
      const grassEdge = smoothstepRange(0.58, 1.0, tShore);
      cTmp.lerp(cGrassBase, grassEdge * 0.65);
    } else {
      const tElev = smoothstepRange(0.9, 3.8, y);
      cTmp.copy(cGrassShadow).lerp(cGrassBase, 0.45 + 0.55 * nMacro);
      cTmp.lerp(cGrassWarm, clamp01(tElev * 0.72 + (nMicro - 0.45) * 0.35));
    }

    // Station plaza soft dusk stone tint around (-152, 58)
    const dStationPlaza = Math.hypot((x - ENV_STATION_X) / 21.0, (z - ENV_STATION_Z) / 34.0);
    const stationMask = 1.0 - smoothstepRange(0.65, 1.15, dStationPlaza);

    // Ferris Wheel circular stone plaza around (-36, 12)
    const rFerris = Math.hypot(x - ENV_FERRIS_X, z - ENV_FERRIS_Z);
    const ferrisMask = 1.0 - smoothstepRange(18.5, 26.5, rFerris);
    const ferrisRingAccent = (1.0 - smoothstepRange(0.0, 2.2, Math.abs(rFerris - 16.5))) * 0.45;

    // Connecting lakeside cobblestone promenade between Station and Ferris Wheel
    const promDist = Math.sqrt(envPromenadeDistanceSq(x, z));
    const promMask = y > 0.7 ? 1.0 - smoothstepRange(3.2, 6.2, promDist) : 0.0;

    const stoneBlend = clamp01(Math.max(stationMask, ferrisMask, promMask * 0.9));
    if (stoneBlend > 0.001) {
      const tileTone = clamp01(nMicro * 0.65 + ferrisRingAccent);
      const stoneR = cPlazaStone.r + (cPlazaWarm.r - cPlazaStone.r) * tileTone;
      const stoneG = cPlazaStone.g + (cPlazaWarm.g - cPlazaStone.g) * tileTone;
      const stoneB = cPlazaStone.b + (cPlazaWarm.b - cPlazaStone.b) * tileTone;
      cTmp.r += (stoneR - cTmp.r) * stoneBlend;
      cTmp.g += (stoneG - cTmp.g) * stoneBlend;
      cTmp.b += (stoneB - cTmp.b) * stoneBlend;
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });

  const terrainMesh = new THREE.Mesh(geo, mat);
  terrainMesh.name = 'ParkTerrain';
  terrainMesh.receiveShadow = true;
  return terrainMesh;
}

/**
 * 4. Reflective Shimmering Sunset Lake with animated dual-layer wave normals,
 * Schlick Fresnel sunset-sky reflection, sparkling molten-gold sun path, and seamless fog blend.
 */
function envBuildSunsetLake(sunDirection) {
  const geo = new THREE.CircleGeometry(1400, 96);
  geo.rotateX(-Math.PI * 0.5);

  const fogColor = new THREE.Color(ENV_FOG_COLOR);

  const waterMat = new THREE.ShaderMaterial({
    fog: false,
    uniforms: {
      uTime: { value: 0.0 },
      uSunDir: { value: sunDirection.clone() },
      uFogColor: { value: fogColor },
      uFogDensity: { value: ENV_FOG_DENSITY },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;

      float envWaterHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float envWaterNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(envWaterHash(i), envWaterHash(i + vec2(1.0, 0.0)), u.x),
          mix(envWaterHash(i + vec2(0.0, 1.0)), envWaterHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      // Dual-layer animated wave surface height for finite-difference normal perturbation
      float envWaveHeight(vec2 xz, float t) {
        // Layer 1: gentle lake swells traveling softly across the sunset bay
        float swell = 0.0;
        swell += sin(dot(xz, vec2(0.11, 0.07)) + t * 1.15) * 0.38;
        swell += sin(dot(xz, vec2(-0.08, 0.13)) - t * 0.92) * 0.30;
        swell += sin(dot(xz, vec2(0.19, -0.15)) + t * 1.65) * 0.18;

        // Layer 2: dual drifting wind ripple noise fields for glittering sun sparkles
        float r1 = envWaterNoise(xz * 0.24 + vec2(t * 0.42, -t * 0.28));
        float r2 = envWaterNoise(xz * 0.56 + vec2(-t * 0.55, t * 0.48));
        return swell * 0.18 + (r1 * 0.6 + r2 * 0.4) * 0.34;
      }

      vec3 envLakeSrgbToLinear(vec3 c) {
        return pow(max(c, vec3(0.0001)), vec3(2.2));
      }

      vec3 envReflectSky(vec3 reflDir, vec3 sunDir) {
        float h = clamp(reflDir.y, 0.0, 1.0);
        float sunCos = dot(reflDir, sunDir);
        float sunPos = max(sunCos, 0.0001);
        float sunSide = clamp(sunCos * 0.5 + 0.5, 0.0001, 1.0);

        vec3 colHoriz  = mix(envLakeSrgbToLinear(vec3(0.76, 0.36, 0.52)), envLakeSrgbToLinear(vec3(1.00, 0.541, 0.239)), pow(sunSide, 0.72));
        vec3 colCoral  = mix(envLakeSrgbToLinear(vec3(0.56, 0.28, 0.58)), envLakeSrgbToLinear(vec3(1.00, 0.353, 0.490)), pow(sunSide, 0.82));
        vec3 colOrchid = envLakeSrgbToLinear(vec3(0.431, 0.227, 0.588));
        vec3 colZenith = envLakeSrgbToLinear(vec3(0.085, 0.052, 0.190));

        vec3 sky = mix(colHoriz, colCoral, smoothstep(0.0, 0.14, h));
        sky = mix(sky, colOrchid, smoothstep(0.12, 0.38, h));
        sky = mix(sky, colZenith, smoothstep(0.34, 0.82, h));

        sky += vec3(1.15, 0.30, 0.08) * pow(sunPos, 10.0) * 0.62;
        sky += vec3(1.60, 0.80, 0.22) * pow(sunPos, 80.0) * 0.85;
        return sky;
      }

      void main() {
        vec3 sunDir = normalize(uSunDir);
        vec3 toCam = cameraPosition - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 0.0001);

        // Compute smooth wave normal via centered finite differences
        float eps = mix(0.28, 1.4, smoothstep(40.0, 600.0, dist));
        float hL = envWaveHeight(vWorldPos.xz - vec2(eps, 0.0), uTime);
        float hR = envWaveHeight(vWorldPos.xz + vec2(eps, 0.0), uTime);
        float hD = envWaveHeight(vWorldPos.xz - vec2(0.0, eps), uTime);
        float hU = envWaveHeight(vWorldPos.xz + vec2(0.0, eps), uTime);

        float normalScale = mix(0.55, 0.20, smoothstep(70.0, 720.0, dist));
        vec3 N = normalize(vec3((hL - hR) * normalScale / eps, 1.0, (hD - hU) * normalScale / eps));

        // Schlick Fresnel reflection (clamped away from 0.0 before pow for strict WebGL safety)
        float cosTheta = clamp(dot(N, V), 0.0, 0.9999);
        float fresnel = 0.04 + 0.96 * pow(max(1.0 - cosTheta, 0.0001), 4.0);

        vec3 R = reflect(-V, N);
        R.y = max(R.y, 0.008);
        vec3 skyRefl = envReflectSky(normalize(R), sunDir);

        // Safe horizontal view-to-sun alignment (zero NaN even when looking vertically downward)
        vec2 viewHoriz = -V.xz;
        float viewHorizLen = length(viewHoriz);
        vec2 sunHorizDir = normalize(sunDir.xz);
        vec2 viewDirXZ = viewHorizLen > 0.0001 ? (viewHoriz / viewHorizLen) : sunHorizDir;
        float sunAzMatch = clamp(dot(viewDirXZ, sunHorizDir), 0.0001, 1.0);

        // Deep twilight lake body color in linear space
        vec3 deepBody = mix(
          envLakeSrgbToLinear(vec3(0.09, 0.08, 0.21)),
          envLakeSrgbToLinear(vec3(0.22, 0.12, 0.27)),
          sunAzMatch * 0.55
        );

        vec3 color = mix(deepBody, skyRefl, clamp(fresnel * 1.12 + 0.16, 0.0, 0.97));

        // Sparkling molten-gold sun-path specular shimmer across the water
        vec3 H = normalize(sunDir + V);
        float ndh = max(dot(N, H), 0.0001);
        float broadSheen = pow(ndh, 42.0);
        float tightGlint = pow(ndh, 300.0);

        // Micro-sparkle modulation along the solar reflection corridor
        float sparkleField = envWaterNoise(vWorldPos.xz * 0.95 + vec2(uTime * 1.1, -uTime * 0.85));
        float sparkleBurst = smoothstep(0.60, 0.92, sparkleField) * pow(sunAzMatch, 5.0);

        color += vec3(1.35, 0.44, 0.08) * broadSheen * 1.15;
        color += vec3(3.80, 2.25, 0.65) * tightGlint * (1.85 + sparkleBurst * 2.15);
        color += vec3(2.10, 0.95, 0.26) * sparkleBurst * pow(ndh, 18.0) * 0.85;

        // Exponential twilight fog matching scene.fog = FogExp2(0x4a2952, 0.00095) in exact linear space
        float fogDist = dist * uFogDensity;
        float fogFactor = 1.0 - exp(-fogDist * fogDist);

        // Blend horizon fog warmer in the sun's direction so lake melts into dusk sky seamlessly
        vec3 warmHorizonFog = envLakeSrgbToLinear(vec3(0.84, 0.44, 0.36));
        vec3 horizonFog = mix(uFogColor, warmHorizonFog, pow(sunAzMatch, 3.0) * 0.55);
        float edgeFade = smoothstep(780.0, 1360.0, length(vWorldPos.xz));
        color = mix(color, horizonFog, clamp(max(fogFactor, edgeFade), 0.0, 1.0));

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const lakeMesh = new THREE.Mesh(geo, waterMat);
  lakeMesh.name = 'SunsetLake';
  lakeMesh.position.y = WATER_LEVEL;
  return { mesh: lakeMesh, material: waterMat };
}

/**
 * Helper to construct a single circular ridged low-poly mountain ring with faceted dusk coloring
 * and a scenic alpine pass along the sun azimuth so the glowing sun disc shines majestically.
 */
function envCreateMountainRingMesh(options) {
  const {
    name,
    innerR,
    outerR,
    maxHeight,
    angSegs,
    radSegs,
    seedOffset,
    sunDirection,
    valleyColor,
    midColor,
    ridgeSunColor,
    passAttenuation,
  } = options;

  const vertCount = (angSegs + 1) * (radSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const indices = [];

  const sunHorizLen = Math.hypot(sunDirection.x, sunDirection.z) || 1.0;
  const sunHX = sunDirection.x / sunHorizLen;
  const sunHZ = sunDirection.z / sunHorizLen;

  for (let ri = 0; ri <= radSegs; ri++) {
    const v = ri / radSegs;
    const baseR = innerR + (outerR - innerR) * v;
    // Smooth mountain cross-section envelope: dips cleanly under water at both inner & outer rims
    const ridgeProfile = Math.sin(v * Math.PI);
    const sharpProfile = Math.pow(ridgeProfile, 1.15);

    for (let ai = 0; ai <= angSegs; ai++) {
      const a = (ai % angSegs) * ((Math.PI * 2.0) / angSegs);
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      // Periodic 3D-sampled noise around ring circumference so seam at a=0 / a=2PI is 100% seamless
      const nx = ca * 2.1 + seedOffset;
      const nz = sa * 2.1 - seedOffset * 0.7;
      const rShift = (fbm2D(nx * 1.4, nz * 1.4, 3) - 0.5) * (outerR - innerR) * 0.22 * ridgeProfile;
      const r = baseR + rShift;
      const x = ca * r;
      const z = sa * r;

      // Ridged multi-octave alpine noise
      const f1 = fbm2D(nx * 1.9 + v * 1.6, nz * 1.9 - v * 1.2, 4);
      const ridge1 = 1.0 - Math.abs(f1 * 2.0 - 1.0);
      const f2 = fbm2D(nx * 4.3 - v * 2.2 + 5.0, nz * 4.3 + v * 2.5 - 3.0, 3);
      const ridge2 = 1.0 - Math.abs(f2 * 2.0 - 1.0);

      // Carve a graceful sunset pass along sun azimuth so sun disc sits framed between flanking peaks
      const cosSun = ca * sunHX + sa * sunHZ;
      const sunPass = smoothstepRange(0.91, 0.998, cosSun);
      const flankingBoost = smoothstepRange(0.62, 0.88, cosSun) * (1.0 - smoothstepRange(0.88, 0.96, cosSun));
      const azMod = (1.0 - passAttenuation * sunPass) * (1.0 + 0.24 * flankingBoost);

      const rawPeak = (Math.pow(ridge1, 1.55) * 0.72 + Math.pow(ridge2, 1.7) * 0.28) * maxHeight * azMod;
      const y = -13.0 + (rawPeak + 14.0) * sharpProfile;

      const idx = ri * (angSegs + 1) + ai;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;
    }
  }

  for (let ri = 0; ri < radSegs; ri++) {
    for (let ai = 0; ai < angSegs; ai++) {
      const a0 = ri * (angSegs + 1) + ai;
      const a1 = a0 + 1;
      const b0 = (ri + 1) * (angSegs + 1) + ai;
      const b1 = b0 + 1;
      indices.push(a0, a1, b0);
      indices.push(a1, b1, b0);
    }
  }

  const indexedGeo = new THREE.BufferGeometry();
  indexedGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  indexedGeo.setIndex(indices);

  // Convert to non-indexed for crisp faceted low-poly mountain ridge shading
  const facetedGeo = indexedGeo.toNonIndexed();
  indexedGeo.dispose();
  facetedGeo.computeVertexNormals();

  const fPos = facetedGeo.getAttribute('position');
  const fNorm = facetedGeo.getAttribute('normal');
  const fColors = new Float32Array(fPos.count * 3);
  const cVal = new THREE.Color(valleyColor);
  const cMid = new THREE.Color(midColor);
  const cSun = new THREE.Color(ridgeSunColor);
  const cOut = new THREE.Color();

  for (let i = 0; i < fPos.count; i++) {
    const x = fPos.getX(i);
    const y = fPos.getY(i);
    const z = fPos.getZ(i);
    const nX = fNorm.getX(i);
    const nY = fNorm.getY(i);
    const nZ = fNorm.getZ(i);

    const hNorm = clamp01(y / maxHeight);
    const sunFace = clamp01(nX * sunDirection.x + nY * sunDirection.y + nZ * sunDirection.z);
    const distR = Math.hypot(x, z) || 1.0;
    const sunAzProximity = clamp01((x * sunHX + z * sunHZ) / distR * 0.5 + 0.5);

    cOut.copy(cVal).lerp(cMid, smoothstepRange(0.08, 0.62, hNorm));
    const sunlitWeight = clamp01(
      smoothstepRange(0.32, 0.92, hNorm) * (0.35 + 0.65 * sunFace) +
        smoothstepRange(0.55, 0.98, hNorm) * sunAzProximity * 0.42
    );
    cOut.lerp(cSun, sunlitWeight);

    fColors[i * 3] = cOut.r;
    fColors[i * 3 + 1] = cOut.g;
    fColors[i * 3 + 2] = cOut.b;
  }

  facetedGeo.setAttribute('color', new THREE.BufferAttribute(fColors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
    flatShading: true,
  });

  const mesh = new THREE.Mesh(facetedGeo, mat);
  mesh.name = name;
  return mesh;
}

/**
 * 5. Two-layer Distant Mountain Range Silhouette encircling the sunset bay.
 */
function envBuildDistantMountains(sunDirection) {
  const mountainsGroup = new THREE.Group();
  mountainsGroup.name = 'DistantMountains';

  // Inner dusk foothills ring (r = 450..680m)
  const foothills = envCreateMountainRingMesh({
    name: 'DistantMountainsInner',
    innerR: 450,
    outerR: 680,
    maxHeight: 92,
    angSegs: 112,
    radSegs: 7,
    seedOffset: 2.4,
    sunDirection,
    valleyColor: 0x24183c,
    midColor: 0x452654,
    ridgeSunColor: 0xae5668,
    passAttenuation: 0.72,
  });

  // Outer dramatic twilight alpine peaks ring (r = 700..1150m, up to 230m tall)
  const highPeaks = envCreateMountainRingMesh({
    name: 'DistantMountainsOuter',
    innerR: 700,
    outerR: 1150,
    maxHeight: 230,
    angSegs: 128,
    radSegs: 9,
    seedOffset: 9.7,
    sunDirection,
    valleyColor: 0x1d1333,
    midColor: 0x4e295c,
    ridgeSunColor: 0xe6845c,
    passAttenuation: 0.74,
  });

  mountainsGroup.add(foothills, highPeaks);
  return mountainsGroup;
}

/**
 * Builds a single merged 3-tiered stylized low-poly conifer canopy BufferGeometry.
 */
function envCreateStylizedCanopyGeometry() {
  const tier1 = new THREE.ConeGeometry(1.75, 2.75, 7, 1);
  tier1.translate(0, 3.05, 0);

  const tier2 = new THREE.ConeGeometry(1.36, 2.45, 7, 1);
  tier2.rotateY(0.45);
  tier2.translate(0, 4.55, 0);

  const tier3 = new THREE.ConeGeometry(0.92, 2.15, 7, 1);
  tier3.rotateY(0.9);
  tier3.translate(0, 5.95, 0);

  const merged = envMergeGeometries([tier1, tier2, tier3]);
  tier1.dispose();
  tier2.dispose();
  tier3.dispose();
  return merged;
}

/**
 * 6. ~300 Deterministic Stylized Low-Poly Park Trees (InstancedMesh)
 * with strict track (>=11.5m), Station (>=24m), Ferris Wheel (>=26m), and shoreline clearances.
 */
function envBuildLowPolyTrees(track) {
  const treesGroup = new THREE.Group();
  treesGroup.name = 'LowPolyTrees';

  const targetCount = 300;
  const rng = envCreateRng(20260719);
  const placements = [];

  const stationClearSq = 24.0 * 24.0;
  const ferrisClearSq = 26.0 * 26.0;
  const promClearSq = 6.0 * 6.0;

  const passes = [
    { minSpacing: 5.0, maxAttempts: 7000 },
    { minSpacing: 3.7, maxAttempts: 6000 },
  ];

  for (let p = 0; p < passes.length && placements.length < targetCount; p++) {
    const minSpacingSq = passes[p].minSpacing * passes[p].minSpacing;
    const maxAttempts = passes[p].maxAttempts;

    for (let attempt = 0; attempt < maxAttempts && placements.length < targetCount; attempt++) {
      // Sample across the entire park island bounding box
      const x = -295.0 + rng() * 510.0;
      const z = -155.0 + rng() * 405.0;

      const y = getGroundHeight(x, z);
      if (y <= 0.95) continue;

      // Station plaza clearance (>= 24m)
      const dxSt = x - ENV_STATION_X;
      const dzSt = z - ENV_STATION_Z;
      if (dxSt * dxSt + dzSt * dzSt < stationClearSq) continue;

      // Ferris wheel clearance (>= 26m)
      const dxFw = x - ENV_FERRIS_X;
      const dzFw = z - ENV_FERRIS_Z;
      if (dxFw * dxFw + dzFw * dzFw < ferrisClearSq) continue;

      // Keep connecting promenade open
      if (envPromenadeDistanceSq(x, z) < promClearSq) continue;

      // Strict track clearance (>= 11.5m horizontally from ALL track points)
      if (!envIsClearOfTrack(track, x, z, 11.5)) continue;

      // Minimum inter-tree spacing
      let tooClose = false;
      for (let j = 0; j < placements.length; j++) {
        const dx = x - placements[j].x;
        const dz = z - placements[j].z;
        if (dx * dx + dz * dz < minSpacingSq) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const scaleH = 0.78 + rng() * 0.72;
      const scaleW = (0.82 + rng() * 0.36) * (0.85 + 0.15 * scaleH);
      const rotY = rng() * Math.PI * 2.0;
      const tiltX = (rng() - 0.5) * 0.05;
      const tiltZ = (rng() - 0.5) * 0.05;
      const colorRoll = rng();

      placements.push({ x, y, z, scaleH, scaleW, rotY, tiltX, tiltZ, colorRoll });
    }
  }

  const count = placements.length;

  const trunkGeo = new THREE.CylinderGeometry(0.17, 0.34, 2.35, 6);
  trunkGeo.translate(0, 1.15, 0);
  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x4b332c,
    roughness: 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const canopyGeo = envCreateStylizedCanopyGeometry();
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.84,
    metalness: 0.04,
    flatShading: true,
  });

  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  trunkMesh.name = 'LowPolyTreeTrunks';
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;

  const canopyMesh = new THREE.InstancedMesh(canopyGeo, canopyMat, count);
  canopyMesh.name = 'LowPolyTreeCanopies';
  canopyMesh.castShadow = true;
  canopyMesh.receiveShadow = true;

  // Curated sunset conifer & warm autumn-dusk accent foliage palette
  const palette = [
    new THREE.Color(0x2b4b3d), // deep twilight pine
    new THREE.Color(0x365b45), // park cypress green
    new THREE.Color(0x4b6a44), // golden-hour olive pine
    new THREE.Color(0x637342), // sunlit warm moss cypress
    new THREE.Color(0xa65846), // dusk russet coral accent
    new THREE.Color(0xc47546), // sunset amber maple/cypress accent
  ];

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const tr = placements[i];
    dummy.position.set(tr.x, tr.y - 0.22, tr.z);
    dummy.rotation.set(tr.tiltX, tr.rotY, tr.tiltZ);
    dummy.scale.set(tr.scaleW, tr.scaleH, tr.scaleW);
    dummy.updateMatrix();

    trunkMesh.setMatrixAt(i, dummy.matrix);
    canopyMesh.setMatrixAt(i, dummy.matrix);

    // Weighted palette selection: mostly lush twilight conifers + ~16% sunset amber/coral trees
    let baseCol;
    if (tr.colorRoll < 0.30) {
      baseCol = palette[0];
    } else if (tr.colorRoll < 0.56) {
      baseCol = palette[1];
    } else if (tr.colorRoll < 0.74) {
      baseCol = palette[2];
    } else if (tr.colorRoll < 0.84) {
      baseCol = palette[3];
    } else if (tr.colorRoll < 0.93) {
      baseCol = palette[4];
    } else {
      baseCol = palette[5];
    }
    const shadeVar = 0.88 + (tr.scaleH - 0.78) * 0.28;
    colorTmp.copy(baseCol).multiplyScalar(shadeVar);
    canopyMesh.setColorAt(i, colorTmp);
  }

  trunkMesh.instanceMatrix.needsUpdate = true;
  canopyMesh.instanceMatrix.needsUpdate = true;
  if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;

  treesGroup.add(trunkMesh, canopyMesh);
  return { group: treesGroup, count };
}

/**
 * Helper to create a cylinder beam oriented precisely from point A to point B.
 */
function envCreateStrutMesh(pA, pB, radiusTop, radiusBot, radialSegs, material) {
  const diff = new THREE.Vector3().subVectors(pB, pA);
  const len = diff.length();
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBot, len, radialSegs);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.addVectors(pA, pB).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
  return mesh;
}

/**
 * 7. Rotating Illuminated Ferris Wheel Silhouette at (-36, ground, 12)
 * with A-frame steel legs, twin concentric rims, 16 spokes, glowing hub star,
 * 16 counter-rotated strictly upright gondolas, and 320 glowing LED bulbs.
 */
function envBuildFerrisWheel() {
  const fwGroup = new THREE.Group();
  fwGroup.name = 'FerrisWheel';
  const baseY = getGroundHeight(ENV_FERRIS_X, ENV_FERRIS_Z);
  fwGroup.position.set(ENV_FERRIS_X, baseY, ENV_FERRIS_Z);
  fwGroup.rotation.y = ENV_FERRIS_ROT_Y;

  const R = ENV_FERRIS_RADIUS;
  const hubY = ENV_FERRIS_HUB_Y;
  const rimZ = 2.1;

  // Materials
  const steelDarkMat = new THREE.MeshStandardMaterial({
    color: 0x353b52,
    metalness: 0.78,
    roughness: 0.34,
  });
  const steelRimMat = new THREE.MeshStandardMaterial({
    color: 0xd8dced,
    metalness: 0.82,
    roughness: 0.25,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x4b3f57,
    roughness: 0.78,
    metalness: 0.15,
  });
  const deckAccentMat = new THREE.MeshStandardMaterial({
    color: 0xffb347,
    emissive: 0xff8c24,
    emissiveIntensity: 1.25,
    roughness: 0.3,
  });
  const hubStarMat = new THREE.MeshStandardMaterial({
    color: 0xffdc7a,
    emissive: 0xff9436,
    emissiveIntensity: 1.85,
    metalness: 0.4,
    roughness: 0.25,
  });
  const gondolaWindowMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c4,
    emissive: 0xffbe55,
    emissiveIntensity: 1.55,
    roughness: 0.2,
  });
  const gondolaRoofMat = new THREE.MeshStandardMaterial({
    color: 0xf4ece6,
    metalness: 0.45,
    roughness: 0.35,
  });

  const gondolaHullPalette = [
    new THREE.MeshStandardMaterial({ color: 0xff5a7d, metalness: 0.45, roughness: 0.32 }),
    new THREE.MeshStandardMaterial({ color: 0xffa73b, metalness: 0.45, roughness: 0.32 }),
    new THREE.MeshStandardMaterial({ color: 0x38d9ff, metalness: 0.45, roughness: 0.32 }),
    new THREE.MeshStandardMaterial({ color: 0xb76eff, metalness: 0.45, roughness: 0.32 }),
  ];

  // Illuminated octagonal boarding pedestal deck
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(13.5, 14.5, 0.55, 24), deckMat);
  deck.position.y = 0.24;
  deck.receiveShadow = true;
  fwGroup.add(deck);

  const deckGlowRing = new THREE.Mesh(new THREE.TorusGeometry(13.6, 0.12, 8, 48), deckAccentMat);
  deckGlowRing.rotation.x = Math.PI * 0.5;
  deckGlowRing.position.y = 0.52;
  fwGroup.add(deckGlowRing);

  // Twin steel A-frame support legs + horizontal tie beams + cross-bracing
  const legFootingGeo = new THREE.CylinderGeometry(1.15, 1.45, 1.2, 8);
  for (const zSign of [-1, 1]) {
    const topPos = new THREE.Vector3(0, hubY, zSign * 3.15);
    const botL = new THREE.Vector3(-14.2, 0.1, zSign * 4.85);
    const botR = new THREE.Vector3(14.2, 0.1, zSign * 4.85);

    const legL = envCreateStrutMesh(botL, topPos, 0.52, 0.72, 10, steelDarkMat);
    const legR = envCreateStrutMesh(botR, topPos, 0.52, 0.72, 10, steelDarkMat);
    legL.castShadow = true;
    legR.castShadow = true;
    fwGroup.add(legL, legR);

    for (const footPt of [botL, botR]) {
      const footing = new THREE.Mesh(legFootingGeo, steelDarkMat);
      footing.position.set(footPt.x, 0.5, footPt.z);
      fwGroup.add(footing);
    }

    // Horizontal A-frame cross ties & X-bracing at 28% and 56% elevation
    const pL1 = new THREE.Vector3().lerpVectors(botL, topPos, 0.28);
    const pR1 = new THREE.Vector3().lerpVectors(botR, topPos, 0.28);
    const pL2 = new THREE.Vector3().lerpVectors(botL, topPos, 0.56);
    const pR2 = new THREE.Vector3().lerpVectors(botR, topPos, 0.56);

    fwGroup.add(
      envCreateStrutMesh(pL1, pR1, 0.22, 0.22, 8, steelDarkMat),
      envCreateStrutMesh(pL2, pR2, 0.20, 0.20, 8, steelDarkMat),
      envCreateStrutMesh(pL1, pR2, 0.14, 0.14, 6, steelDarkMat),
      envCreateStrutMesh(pR1, pL2, 0.14, 0.14, 6, steelDarkMat)
    );

    // Axle bearing pillow block housing
    const bearing = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 1.15, 14), steelDarkMat);
    bearing.rotation.x = Math.PI * 0.5;
    bearing.position.copy(topPos);
    fwGroup.add(bearing);
  }

  // Central steel axle shaft connecting both A-frame bearings
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 7.6, 14), steelRimMat);
  axle.rotation.x = Math.PI * 0.5;
  axle.position.set(0, hubY, 0);
  fwGroup.add(axle);

  // Rotating Wheel Group centered at (0, hubY, 0)
  const wheelGroup = new THREE.Group();
  wheelGroup.name = 'FerrisWheelRotor';
  wheelGroup.position.set(0, hubY, 0);
  fwGroup.add(wheelGroup);

  // Twin concentric outer, middle, and inner wheel rims
  const outerRimGeo = new THREE.TorusGeometry(R, 0.34, 10, 64);
  const innerRimGeo = new THREE.TorusGeometry(R * 0.74, 0.22, 8, 48);
  const coreRimGeo = new THREE.TorusGeometry(R * 0.40, 0.16, 8, 32);

  for (const zSign of [-1, 1]) {
    const zPos = zSign * rimZ;
    const outerRim = new THREE.Mesh(outerRimGeo, steelRimMat);
    outerRim.position.z = zPos;
    outerRim.castShadow = true;
    wheelGroup.add(outerRim);

    const innerRim = new THREE.Mesh(innerRimGeo, steelRimMat);
    innerRim.position.z = zPos;
    wheelGroup.add(innerRim);

    const coreRim = new THREE.Mesh(coreRimGeo, steelDarkMat);
    coreRim.position.z = zPos;
    wheelGroup.add(coreRim);
  }

  // Central glowing hub star medallions (front & back faces)
  const hubDrum = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, rimZ * 2.0 + 0.5, 16), steelDarkMat);
  hubDrum.rotation.x = Math.PI * 0.5;
  wheelGroup.add(hubDrum);

  const hubStarGeos = [];
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2.0;
    const ray = new THREE.ConeGeometry(0.62, 3.8, 4);
    ray.translate(0, 2.2, 0);
    ray.rotateZ(ang);
    hubStarGeos.push(ray);
  }
  const hubStarMerged = envMergeGeometries(hubStarGeos);
  for (let k = 0; k < hubStarGeos.length; k++) hubStarGeos[k].dispose();

  for (const zSign of [-1, 1]) {
    const starMesh = new THREE.Mesh(hubStarMerged, hubStarMat);
    starMesh.position.z = zSign * (rimZ + 0.38);
    wheelGroup.add(starMesh);

    const hubCoreGlow = new THREE.Mesh(new THREE.SphereGeometry(1.55, 14, 10), hubStarMat);
    hubCoreGlow.scale.set(1, 1, 0.45);
    hubCoreGlow.position.z = zSign * (rimZ + 0.38);
    wheelGroup.add(hubCoreGlow);
  }

  // 16 Radial steel spokes (front & back = 32) + 16 lateral rim tie trusses (InstancedMesh)
  const spokeCount = ENV_FERRIS_GONDOLA_COUNT;
  const spokeLen = R - 1.5;
  const spokeGeo = new THREE.CylinderGeometry(0.11, 0.14, spokeLen, 6);
  const spokesMesh = new THREE.InstancedMesh(spokeGeo, steelRimMat, spokeCount * 2);
  spokesMesh.name = 'FerrisWheelSpokes';

  const trussGeo = new THREE.CylinderGeometry(0.085, 0.085, rimZ * 2.0, 6);
  trussGeo.rotateX(Math.PI * 0.5);
  const trussesMesh = new THREE.InstancedMesh(trussGeo, steelDarkMat, spokeCount * 2);
  trussesMesh.name = 'FerrisWheelTrusses';

  const dummy = new THREE.Object3D();
  let spokeIdx = 0;
  let trussIdx = 0;

  for (let i = 0; i < spokeCount; i++) {
    const ang = (i / spokeCount) * Math.PI * 2.0;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const midR = 1.5 + spokeLen * 0.5;

    for (const zSign of [-1, 1]) {
      dummy.position.set(ca * midR, sa * midR, zSign * rimZ);
      dummy.rotation.set(0, 0, ang - Math.PI * 0.5);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      spokesMesh.setMatrixAt(spokeIdx++, dummy.matrix);
    }

    // Lateral cross-ties at inner rim & mid-outer rim
    for (const tieR of [R * 0.74, R * 0.40]) {
      dummy.position.set(ca * tieR, sa * tieR, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trussesMesh.setMatrixAt(trussIdx++, dummy.matrix);
    }
  }
  spokesMesh.instanceMatrix.needsUpdate = true;
  trussesMesh.instanceMatrix.needsUpdate = true;
  wheelGroup.add(spokesMesh, trussesMesh);

  // 16 Hanging Passenger Gondolas (counter-rotated each frame so they stay strictly upright)
  // Merge hanger + twin drop rods + canopy roof into 1 static frame geometry per gondola to minimize draw calls
  const gondolas = [];
  const hangerBarGeo = new THREE.CylinderGeometry(0.09, 0.09, rimZ * 2.0 + 0.3, 6);
  hangerBarGeo.rotateX(Math.PI * 0.5);
  const rodFGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.25, 6);
  rodFGeo.translate(0, -0.62, 0.78);
  const rodBGeo = new THREE.CylinderGeometry(0.045, 0.045, 1.25, 6);
  rodBGeo.translate(0, -0.62, -0.78);
  const roofGeo = new THREE.CylinderGeometry(0.85, 1.28, 0.36, 8);
  roofGeo.translate(0, -1.22, 0);
  const gondolaFrameGeo = envMergeGeometries([hangerBarGeo, rodFGeo, rodBGeo, roofGeo]);
  hangerBarGeo.dispose();
  rodFGeo.dispose();
  rodBGeo.dispose();
  roofGeo.dispose();

  const windowBandGeo = new THREE.BoxGeometry(1.88, 0.72, 1.52);
  const hullGeo = new THREE.BoxGeometry(2.02, 0.88, 1.66);

  for (let i = 0; i < spokeCount; i++) {
    const ang = (i / spokeCount) * Math.PI * 2.0;
    const gondola = new THREE.Group();
    gondola.name = `FerrisGondola_${i}`;
    gondola.position.set(Math.cos(ang) * R, Math.sin(ang) * R, 0);

    gondola.add(new THREE.Mesh(gondolaFrameGeo, steelDarkMat));

    const winBand = new THREE.Mesh(windowBandGeo, gondolaWindowMat);
    winBand.position.set(0, -1.72, 0);
    gondola.add(winBand);

    const hull = new THREE.Mesh(hullGeo, gondolaHullPalette[i % gondolaHullPalette.length]);
    hull.position.set(0, -2.42, 0);
    gondola.add(hull);

    wheelGroup.add(gondola);
    gondolas.push(gondola);
  }

  // Glowing warm-gold / sunset-pink / electric-cyan LED rim & spoke bulbs (InstancedMesh)
  const outerBulbPerSide = 64;
  const innerBulbPerSide = 32;
  const spokeBulbsPerSpoke = 4;
  const totalBulbs = (outerBulbPerSide + innerBulbPerSide + spokeCount * spokeBulbsPerSpoke) * 2;

  const bulbGeo = new THREE.SphereGeometry(0.24, 7, 6);
  // MeshBasicMaterial with HDR color multiplier preserves per-instance hue under ACESFilmicToneMapping
  const bulbMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.48, 1.48, 1.48),
  });
  const bulbsMesh = new THREE.InstancedMesh(bulbGeo, bulbMat, totalBulbs);
  bulbsMesh.name = 'FerrisWheelBulbs';

  const colGold = new THREE.Color(0xffcf56);
  const colPink = new THREE.Color(0xff4fa8);
  const colCyan = new THREE.Color(0x38f2ff);
  const bulbColors = [colGold, colPink, colCyan];

  let bIdx = 0;
  for (const zSign of [-1, 1]) {
    const zBulb = zSign * (rimZ + 0.32);

    // Outer rim bulbs (64 per side)
    for (let i = 0; i < outerBulbPerSide; i++) {
      const ang = (i / outerBulbPerSide) * Math.PI * 2.0;
      dummy.position.set(Math.cos(ang) * R, Math.sin(ang) * R, zBulb);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.08);
      dummy.updateMatrix();
      bulbsMesh.setMatrixAt(bIdx, dummy.matrix);
      bulbsMesh.setColorAt(bIdx, bulbColors[i % 3]);
      bIdx++;
    }

    // Inner rim bulbs (32 per side)
    for (let i = 0; i < innerBulbPerSide; i++) {
      const ang = (i / innerBulbPerSide) * Math.PI * 2.0;
      dummy.position.set(Math.cos(ang) * (R * 0.74), Math.sin(ang) * (R * 0.74), zBulb);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.95);
      dummy.updateMatrix();
      bulbsMesh.setMatrixAt(bIdx, dummy.matrix);
      bulbsMesh.setColorAt(bIdx, bulbColors[(i + 1) % 3]);
      bIdx++;
    }

    // Radial spoke accent bulbs (4 per spoke per side)
    for (let s = 0; s < spokeCount; s++) {
      const ang = (s / spokeCount) * Math.PI * 2.0;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      for (let k = 0; k < spokeBulbsPerSpoke; k++) {
        const rad = 6.2 + k * 5.2;
        dummy.position.set(ca * rad, sa * rad, zBulb);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(0.82);
        dummy.updateMatrix();
        bulbsMesh.setMatrixAt(bIdx, dummy.matrix);
        bulbsMesh.setColorAt(bIdx, (s + k) % 2 === 0 ? colGold : colPink);
        bIdx++;
      }
    }
  }
  bulbsMesh.instanceMatrix.needsUpdate = true;
  if (bulbsMesh.instanceColor) bulbsMesh.instanceColor.needsUpdate = true;
  wheelGroup.add(bulbsMesh);

  let wheelAngle = 0.0;
  return {
    group: fwGroup,
    wheelGroup,
    gondolas,
    bulbMat,
    bulbCount: totalBulbs,
    getAngle: () => wheelAngle,
    step(timeSec, dt) {
      wheelAngle += ENV_FERRIS_ROT_SPEED * dt;
      wheelGroup.rotation.z = wheelAngle;
      for (let i = 0; i < gondolas.length; i++) {
        gondolas[i].rotation.z = -wheelAngle;
      }
      // Subtle festive twinkle breathe across the illuminated LED rim bulbs
      const glowPulse = 1.38 + 0.16 * Math.sin(timeSec * 2.8);
      bulbMat.color.setRGB(glowPulse, glowPulse, glowPulse);
    },
  };
}

/**
 * 8. ~24 Festive Sunset Promenade Lamp Posts lining the Station Plaza,
 * connecting lakeside promenade, and Ferris Wheel waterfront plaza.
 */
function envBuildPromenadeLamps(track) {
  const lampsGroup = new THREE.Group();
  lampsGroup.name = 'ParkLamps';

  const candidates = [];

  // Station plaza promenade lamps (east side of boarding station)
  for (const z of [38, 48, 58, 68, 78]) {
    candidates.push({ x: -141.5, z });
  }
  // West boarding entrance accents
  for (const z of [44, 62, 76]) {
    candidates.push({ x: -162.0, z });
  }

  // Curved walkway connecting Station Plaza to Ferris Wheel Plaza (pairs flanking path)
  for (const t of [0.16, 0.36, 0.56, 0.76, 0.94]) {
    const pt = envSamplePromenade(t);
    candidates.push({ x: pt.x + pt.nx * 4.4, z: pt.z + pt.nz * 4.4 });
    candidates.push({ x: pt.x - pt.nx * 4.4, z: pt.z - pt.nz * 4.4 });
  }

  // Ferris Wheel lakeside plaza perimeter arc
  for (let i = 0; i < 8; i++) {
    const ang = -0.9 + (i / 7) * (Math.PI * 1.65);
    const r = 20.5;
    candidates.push({
      x: ENV_FERRIS_X + Math.cos(ang) * r,
      z: ENV_FERRIS_Z + Math.sin(ang) * r,
    });
  }

  const validPosts = [];
  for (let i = 0; i < candidates.length && validPosts.length < 24; i++) {
    const c = candidates[i];
    const y = getGroundHeight(c.x, c.z);
    if (y <= 0.65) continue;
    if (!envIsClearOfTrack(track, c.x, c.z, 8.2)) continue;

    // Avoid lamp collisions with each other
    let overlap = false;
    for (let j = 0; j < validPosts.length; j++) {
      const dx = c.x - validPosts[j].x;
      const dz = c.z - validPosts[j].z;
      if (dx * dx + dz * dz < 16.0) {
        overlap = true;
        break;
      }
    }
    if (overlap) continue;
    validPosts.push({ x: c.x, y, z: c.z });
  }

  const count = validPosts.length;

  // Tapered wrought-iron pole + base pedestal + decorative neck collar merged cleanly
  const basePed = new THREE.CylinderGeometry(0.18, 0.28, 0.65, 8);
  basePed.translate(0, 0.32, 0);
  const shaft = new THREE.CylinderGeometry(0.065, 0.11, 4.15, 8);
  shaft.translate(0, 2.55, 0);
  const collar = new THREE.CylinderGeometry(0.24, 0.11, 0.24, 8);
  collar.translate(0, 4.55, 0);
  const poleGeo = envMergeGeometries([basePed, shaft, collar]);
  basePed.dispose();
  shaft.dispose();
  collar.dispose();

  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x262436,
    metalness: 0.72,
    roughness: 0.38,
  });

  const globeGeo = new THREE.SphereGeometry(0.32, 10, 8);
  const globeMat = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: 0xffa430,
    emissiveIntensity: 2.15,
    roughness: 0.2,
  });

  const polesMesh = new THREE.InstancedMesh(poleGeo, poleMat, count);
  polesMesh.name = 'ParkLampPoles';
  polesMesh.castShadow = true;

  const globesMesh = new THREE.InstancedMesh(globeGeo, globeMat, count);
  globesMesh.name = 'ParkLampGlobes';

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const p = validPosts[i];
    dummy.position.set(p.x, p.y - 0.08, p.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    polesMesh.setMatrixAt(i, dummy.matrix);

    dummy.position.set(p.x, p.y + 4.82, p.z);
    dummy.updateMatrix();
    globesMesh.setMatrixAt(i, dummy.matrix);
  }
  polesMesh.instanceMatrix.needsUpdate = true;
  globesMesh.instanceMatrix.needsUpdate = true;

  lampsGroup.add(polesMesh, globesMesh);

  // Two gentle warm plaza accent lights so boarding area & Ferris wheel deck glow invitingly
  const stationGlow = new THREE.PointLight(0xffad4d, 22, 48, 1.7);
  stationGlow.position.set(ENV_STATION_X + 8.0, getGroundHeight(ENV_STATION_X + 8.0, ENV_STATION_Z) + 6.5, ENV_STATION_Z);
  lampsGroup.add(stationGlow);

  const ferrisGlow = new THREE.PointLight(0xffa458, 28, 62, 1.6);
  ferrisGlow.position.set(ENV_FERRIS_X, getGroundHeight(ENV_FERRIS_X, ENV_FERRIS_Z) + 8.0, ENV_FERRIS_Z);
  lampsGroup.add(ferrisGlow);

  return { group: lampsGroup, count };
}

/**
 * 9. 18 Spectacular Glowing Neon Portal Rings spaced evenly along track.ranges.neon_tunnel,
 * oriented precisely by the track's twist-free frame with animated traveling energy pulses
 * that intensify dramatically as the train enters and streaks through the tunnel.
 */
function envBuildNeonTunnel(track) {
  const tunnelGroup = new THREE.Group();
  tunnelGroup.name = 'NeonTunnelRings';

  const range = track && track.ranges ? track.ranges.neon_tunnel : null;
  if (!range || range.endS <= range.startS + 6.0) {
    return {
      group: tunnelGroup,
      rings: [],
      startS: 0,
      endS: 0,
      count: 0,
      update() {},
    };
  }

  const s0 = range.startS + 3.0;
  const s1 = range.endS - 3.0;
  const ringCount = ENV_NEON_RING_COUNT;
  const centerUpOffset = 1.15;

  // Inner clear radius = 3.45m -> neon torus major radius = 3.58m with tube = 0.13m (3.58 - 0.13 = 3.45m!)
  const neonTubeR = 0.13;
  const neonMajorR = ENV_NEON_INNER_RADIUS + neonTubeR; // 3.58m
  const outerTubeR = 0.22;
  const outerMajorR = neonMajorR + neonTubeR + outerTubeR - 0.04; // 3.89m snug outer housing

  const outerFrameGeo = new THREE.TorusGeometry(outerMajorR, outerTubeR, 10, 44);
  const neonTorusGeo = new THREE.TorusGeometry(neonMajorR, neonTubeR, 12, 48);

  // Dark brushed metallic outer architectural frame + track spine anchor cradle
  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a2c,
    metalness: 0.84,
    roughness: 0.26,
  });

  // 4 sleek architectural radial fins around outer ring perimeter
  const finGeo = new THREE.BoxGeometry(0.18, 0.56, 0.56);

  // Support cradle anchoring bottom of outer arch cleanly UP to the track spine underside
  // Local origin is (sample.pos + 1.15 * normal), so track spine center is at y = -(1.15 + SPINE_OFFSET) = -1.73m
  const spineLocalY = -(centerUpOffset + SPINE_OFFSET);
  const cradleGeos = [];
  // Spine clamp collar gripping the track backbone cleanly below the rails & bogies
  const collarBox = new THREE.BoxGeometry(0.76, 0.56, 0.62);
  collarBox.translate(0, spineLocalY - 0.10, 0);
  cradleGeos.push(collarBox);

  // Center vertical structural web linking spine collar down to ring bottom frame
  const webH = Math.abs(-outerMajorR - (spineLocalY - 0.22));
  const centerWeb = new THREE.BoxGeometry(0.24, webH, 0.38);
  centerWeb.translate(0, (spineLocalY - 0.22 - outerMajorR) * 0.5, 0);
  cradleGeos.push(centerWeb);

  // Twin angled V-struts bracing the lower left & right outer arch to the spine collar
  for (const xSign of [-1, 1]) {
    const pTop = new THREE.Vector3(xSign * 0.28, spineLocalY - 0.12, 0);
    const pBot = new THREE.Vector3(xSign * 1.52, -3.52, 0);
    const diff = new THREE.Vector3().subVectors(pTop, pBot);
    const strut = new THREE.CylinderGeometry(0.11, 0.14, diff.length(), 6);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.clone().normalize());
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3().addVectors(pTop, pBot).multiplyScalar(0.5),
      q,
      new THREE.Vector3(1, 1, 1)
    );
    strut.applyMatrix4(m);
    cradleGeos.push(strut);
  }
  const supportFootGeo = envMergeGeometries(cradleGeos);
  for (let i = 0; i < cradleGeos.length; i++) cradleGeos[i].dispose();

  // Merge outer ring housing + 4 architectural perimeter fins + track spine cradle into ONE InstancedMesh!
  const outerArchParts = [outerFrameGeo];
  for (const deg of [45, 135, 225, 315]) {
    const a = THREE.MathUtils.degToRad(deg);
    const fin = finGeo.clone();
    fin.rotateZ(a - Math.PI * 0.5);
    fin.translate(Math.cos(a) * (outerMajorR + 0.16), Math.sin(a) * (outerMajorR + 0.16), 0);
    outerArchParts.push(fin);
  }
  outerArchParts.push(supportFootGeo);
  const mergedOuterArchGeo = envMergeGeometries(outerArchParts);
  for (let i = 0; i < outerArchParts.length; i++) outerArchParts[i].dispose();
  finGeo.dispose();

  const outerArchesInstanced = new THREE.InstancedMesh(mergedOuterArchGeo, frameMat, ringCount);
  outerArchesInstanced.name = 'NeonTunnelOuterArches';
  outerArchesInstanced.castShadow = true;
  tunnelGroup.add(outerArchesInstanced);

  const rings = [];
  const sample = track.sampleAtS(s0);
  const negT = new THREE.Vector3();
  const basisMat = new THREE.Matrix4();
  const instMat = new THREE.Matrix4();
  const hotFlashColor = new THREE.Color(0xffffff);

  for (let i = 0; i < ringCount; i++) {
    const frac = ringCount > 1 ? i / (ringCount - 1) : 0.5;
    const s = s0 + (s1 - s0) * frac;
    track.sampleAtS(s, sample);

    negT.copy(sample.tangent).negate();
    basisMat.makeBasis(sample.right, sample.normal, negT);

    const worldCenter = sample.pos.clone().addScaledVector(sample.normal, centerUpOffset);
    instMat.copy(basisMat).setPosition(worldCenter);
    outerArchesInstanced.setMatrixAt(i, instMat);

    // Vibrant glowing saturated neon inner torus (kept below ACES white-clip so cyan/magenta/gold stay rich!)
    const baseHex = ENV_NEON_PALETTE[i % ENV_NEON_PALETTE.length];
    const baseColor = new THREE.Color(baseHex);
    const neonMat = new THREE.MeshStandardMaterial({
      color: baseColor.clone(),
      emissive: baseColor.clone(),
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.08,
    });
    const neonMesh = new THREE.Mesh(neonTorusGeo, neonMat);
    neonMesh.name = `NeonRing_${i}`;
    neonMesh.position.copy(worldCenter);
    neonMesh.quaternion.setFromRotationMatrix(basisMat);
    tunnelGroup.add(neonMesh);

    rings.push({
      group: neonMesh,
      material: neonMat,
      baseColor,
      s,
      worldCenter,
    });
  }
  outerArchesInstanced.instanceMatrix.needsUpdate = true;

  // Dynamic traveling neon accent light illuminating the coaster nose inside the tunnel
  const tunnelPulseLight = new THREE.PointLight(0x00f5ff, 0.0, 26.0, 1.7);
  tunnelPulseLight.name = 'NeonTunnelGlowLight';
  tunnelGroup.add(tunnelPulseLight);

  const tmpCol = new THREE.Color();
  const totalLength = track.totalLength;

  return {
    group: tunnelGroup,
    rings,
    startS: s0,
    endS: s1,
    count: rings.length,
    update(timeSec, physics) {
      const hasPhysics = Boolean(physics && Number.isFinite(physics.s));
      const trainS = hasPhysics ? physics.s : -9999.0;

      // Determine smooth global excitement as train approaches and streaks through the tunnel
      let tunnelExcitement = 0.0;
      if (hasPhysics) {
        const dFromStart = envCyclicDeltaS(s0, trainS, totalLength);
        const span = s1 - s0;
        if (dFromStart >= -42.0 && dFromStart <= span + 24.0) {
          const entryRamp = smoothstepRange(-42.0, -4.0, dFromStart);
          const exitRamp = 1.0 - smoothstepRange(span + 2.0, span + 24.0, dFromStart);
          tunnelExcitement = clamp01(entryRamp * exitRamp);
        }
      }

      let nearestRing = null;
      let nearestAbsD = Infinity;

      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];

        // Continuous traveling energy wave along the 18 portals
        const waveSpeed = 4.4 + tunnelExcitement * 6.5;
        const primaryWave = 0.5 + 0.5 * Math.sin(timeSec * waveSpeed - i * 0.62);
        const crispSurge = Math.pow(0.5 + 0.5 * Math.sin(timeSec * (waveSpeed * 1.45) - i * 0.95), 4.0);

        let proximityBoost = 0.0;
        if (hasPhysics) {
          const dsRing = envCyclicDeltaS(ring.s, trainS, totalLength);
          const absD = Math.abs(dsRing);
          if (absD < nearestAbsD) {
            nearestAbsD = absD;
            nearestRing = ring;
          }
          // Intense luminous shockwave right as the train blasts through each ring
          proximityBoost = Math.exp(-(absD * absD) / 72.0);
        }

        const intensity =
          0.95 +
          primaryWave * 0.42 +
          crispSurge * (0.35 + tunnelExcitement * 0.45) +
          tunnelExcitement * 0.35 +
          proximityBoost * 0.85;

        ring.material.emissiveIntensity = intensity;
        // Preserve vivid neon cyan / magenta / amber hue without clipping to pure white under ACES
        tmpCol.copy(ring.baseColor).lerp(hotFlashColor, clamp01(proximityBoost * 0.16 + crispSurge * 0.06));
        ring.material.emissive.copy(tmpCol);
      }

      // Track the train with a colorful neon point light while inside the tunnel
      if (nearestRing && tunnelExcitement > 0.02 && nearestAbsD < 28.0) {
        const lightFactor = tunnelExcitement * Math.exp(-(nearestAbsD * nearestAbsD) / 180.0);
        tunnelPulseLight.position.copy(nearestRing.worldCenter);
        tunnelPulseLight.color.copy(nearestRing.baseColor);
        tunnelPulseLight.intensity = 34.0 * lightFactor;
      } else {
        tunnelPulseLight.intensity = 0.0;
      }
    },
  };
}

/**
 * Builds the complete painterly Sunset Amusement Park environment and attaches it to `scene`.
 */
export function buildSunsetEnvironment(scene, track) {
  const group = new THREE.Group();
  group.name = 'SunsetEnvironment';

  const sunDirection = new THREE.Vector3(-0.28, 0.145, -0.948).normalize();

  // 1. Dusk Orange-Pink-Purple Gradient Skybox
  const sky = envBuildSunsetSkybox(sunDirection);
  group.add(sky.mesh);

  // 2. Sunset Lighting Rig & Atmospheric Fog
  const lightsGroup = envBuildSunsetLighting(scene, sunDirection);
  group.add(lightsGroup);

  // 3. Park Island Terrain
  const terrainMesh = envBuildParkTerrain();
  group.add(terrainMesh);

  // 4. Reflective Shimmering Sunset Lake
  const lake = envBuildSunsetLake(sunDirection);
  group.add(lake.mesh);

  // 5. Layered Distant Mountain Range Silhouette
  const mountains = envBuildDistantMountains(sunDirection);
  group.add(mountains);

  // 6. Stylized Low-Poly Park Trees (~300 InstancedMesh trees with strict clearances)
  const trees = envBuildLowPolyTrees(track);
  group.add(trees.group);

  // 7. Rotating Illuminated Ferris Wheel Silhouette
  const ferris = envBuildFerrisWheel();
  group.add(ferris.group);

  // 8. Festive Sunset Promenade Lamp Posts
  const lamps = envBuildPromenadeLamps(track);
  group.add(lamps.group);

  // 9. Neon Glowing Tunnel Rings along track.ranges.neon_tunnel
  const neonTunnel = envBuildNeonTunnel(track);
  group.add(neonTunnel.group);

  scene.add(group);

  const ferrisWheel = {
    group: ferris.group,
    wheelGroup: ferris.wheelGroup,
    gondolas: ferris.gondolas,
    getAngle: ferris.getAngle,
  };

  const counts = {
    trees: trees.count,
    lamps: lamps.count,
    neonRings: neonTunnel.count,
    ferrisGondolas: ferris.gondolas.length,
    ferrisBulbs: ferris.bulbCount,
  };

  function update(timeSec, dt, physics) {
    const t = Number.isFinite(timeSec) ? timeSec : 0.0;
    const safeDt = Math.min(Math.max(Number.isFinite(dt) ? dt : 0.0, 0.0), 0.1);

    sky.material.uniforms.uTime.value = t;
    lake.material.uniforms.uTime.value = t;
    ferris.step(t, safeDt);
    neonTunnel.update(t, physics);
  }

  return {
    group,
    sunDirection,
    ferrisWheel,
    neonTunnel,
    counts,
    update,
  };
}
