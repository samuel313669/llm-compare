/**
 * 3D 太阳系全景交互探索器 — 三维天体场景图、着色器与动力学引擎
 *
 * 构建深空星海、炽热动态太阳与双层日冕、八大行星及月球、
 * 地球云层与瑞利大气蓝边、土星/天王星/海王星双面径向星环、
 * 小行星带 InstancedMesh、椭圆轨道线与精准 Raycaster 拾取代理。
 */

import * as THREE from 'three';
import {
  CELESTIAL_BODIES,
  SIMULATION_CONFIG,
  computeEllipticalOrbitPoint,
  sampleOrbitPoints,
  getBodyById,
} from '../data/solarData.js';
import { createPlanetTextureBundle } from '../textures/planetTextures.js';

// ============================================================================
// Internal Deterministic PRNG & Scene Layer Builders
// ============================================================================

function createSceneRng(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createStarfieldPoints(pixelRatio) {
  const { count, minRadius, maxRadius } = SIMULATION_CONFIG.starfield;
  const rand = createSceneRng(20260409);

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  // Realistic stellar blackbody spectral palette (O/B -> A -> F/G -> K -> M)
  const spectralPalette = [
    { threshold: 0.16, hex: 0x9bbcff }, // O/B blue-white
    { threshold: 0.28, hex: 0xc2d8ff }, // B/A pale ice-blue
    { threshold: 0.52, hex: 0xf4f7ff }, // A crisp white
    { threshold: 0.76, hex: 0xfff1d6 }, // F/G warm cream
    { threshold: 0.92, hex: 0xffd199 }, // K golden-amber
    { threshold: 1.0, hex: 0xffa66e },  // M warm orange-amber
  ];

  // Tilted galactic plane rotation (34 deg around X, 22 deg around Z)
  const galTiltX = THREE.MathUtils.degToRad(34);
  const galTiltZ = THREE.MathUtils.degToRad(22);
  const cosX = Math.cos(galTiltX);
  const sinX = Math.sin(galTiltX);
  const cosZ = Math.cos(galTiltZ);
  const sinZ = Math.sin(galTiltZ);

  const tmpColor = new THREE.Color();
  const galacticCutoff = Math.floor(count * 0.35);

  for (let i = 0; i < count; i++) {
    let dirX;
    let dirY;
    let dirZ;
    let isMilkyWay = false;

    if (i < galacticCutoff) {
      // ~35% concentrated along a tilted Milky Way galactic band
      isMilkyWay = true;
      const lon = rand() * Math.PI * 2;
      const gauss = (rand() + rand() + rand() - 1.5) * 0.26;
      const bandWarp = Math.sin(lon * 2.0 + 0.7) * 0.045;
      const lat = Math.max(-1.35, Math.min(1.35, gauss + bandWarp));
      const cosLat = Math.cos(lat);

      const gx = cosLat * Math.cos(lon);
      const gy = Math.sin(lat);
      const gz = cosLat * Math.sin(lon);

      // Rotate around X then Z to slant the galactic belt across the sky
      const rx = gx;
      const ry = gy * cosX - gz * sinX;
      const rz = gy * sinX + gz * cosX;

      dirX = rx * cosZ - ry * sinZ;
      dirY = rx * sinZ + ry * cosZ;
      dirZ = rz;
    } else {
      // ~65% isotropic celestial sphere
      const cosPhi = rand() * 2 - 1;
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const theta = rand() * Math.PI * 2;
      dirX = sinPhi * Math.cos(theta);
      dirY = cosPhi;
      dirZ = sinPhi * Math.sin(theta);
    }

    const radius = minRadius + rand() * (maxRadius - minRadius);
    const p3 = i * 3;
    positions[p3] = dirX * radius;
    positions[p3 + 1] = dirY * radius;
    positions[p3 + 2] = dirZ * radius;

    // Pick blackbody hue (Milky Way stars lean slightly cooler/richer white-blue)
    const specRoll = isMilkyWay ? Math.pow(rand(), 1.15) : rand();
    let hex = 0xf4f7ff;
    for (let s = 0; s < spectralPalette.length; s++) {
      if (specRoll <= spectralPalette[s].threshold) {
        hex = spectralPalette[s].hex;
        break;
      }
    }

    tmpColor.setHex(hex);
    const lum = 0.52 + Math.pow(rand(), 1.45) * 0.62;
    colors[p3] = tmpColor.r * lum;
    colors[p3 + 1] = tmpColor.g * lum;
    colors[p3 + 2] = tmpColor.b * lum;

    // Power-law star point sizes with occasional bright navigational beacons
    const sizeRoll = rand();
    if (sizeRoll > 0.972) {
      sizes[i] = 5.4 + rand() * 3.8;
    } else if (sizeRoll > 0.84) {
      sizes[i] = 3.0 + rand() * 2.2;
    } else {
      sizes[i] = 1.35 + rand() * 1.65;
    }

    phases[i] = rand() * Math.PI * 2;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uPixelRatio;

      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;

      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vColor = aColor;
        float slowWave = sin(uTime * 1.25 + aPhase);
        float fastWave = cos(uTime * 2.6 + aPhase * 1.73);
        vTwinkle = 0.84 + 0.11 * slowWave + 0.05 * fastWave;

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        float distScale = 1080.0 / max(-mvPosition.z, 1.0);
        gl_PointSize = clamp(aSize * uPixelRatio * distScale, 1.15, 14.0 * uPixelRatio);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vTwinkle;

      void main() {
        vec2 centered = gl_PointCoord - vec2(0.5);
        float dist = length(centered);
        if (dist > 0.5) discard;

        float core = smoothstep(0.24, 0.0, dist);
        float halo = exp(-dist * 7.2) * 0.68;
        float edgeFade = smoothstep(0.5, 0.24, dist);
        float alpha = clamp((core * 0.95 + halo) * edgeFade * vTwinkle, 0.0, 1.0);

        vec3 col = mix(vColor, vec3(1.0), core * 0.52) * 1.22;
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const starfield = new THREE.Points(geometry, material);
  starfield.name = 'deep_space_starfield';
  starfield.frustumCulled = false;
  return starfield;
}

function createSunShaderMaterial(sunMapTexture) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: sunMapTexture },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform sampler2D uMap;
      uniform float uTime;

      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        float poleMask = sin(vUv.y * 3.14159265);
        float w1 = sin(vUv.x * 12.5663706 + uTime * 0.46) * cos(vUv.y * 9.424778 - uTime * 0.34);
        float w2 = cos(vUv.x * 18.8495559 - uTime * 0.58) * sin(vUv.y * 12.5663706 + uTime * 0.42);

        vec2 uvA = vec2(
          vUv.x + uTime * 0.011 + w1 * 0.008 * poleMask,
          clamp(vUv.y + w2 * 0.006 * poleMask, 0.004, 0.996)
        );
        vec2 uvB = vec2(
          vUv.x - uTime * 0.016 + 0.37 + w2 * 0.010 * poleMask,
          clamp(1.0 - vUv.y + w1 * 0.007 * poleMask, 0.004, 0.996)
        );

        vec3 texA = texture2D(uMap, uvA).rgb;
        vec3 texB = texture2D(uMap, uvB).rgb;

        float churn = 0.5 + 0.24 * sin(uTime * 0.62 + w1 * 2.8 + w2 * 2.1);
        vec3 plasma = mix(texA, texB, churn * 0.44) + texA * texB * 0.52;

        float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.3);
        float hotRim = pow(1.0 - ndotv, 4.2);

        vec3 color = plasma * (1.12 + 0.36 * ndotv);
        color += vec3(1.55, 0.58, 0.08) * fresnel * 0.92;
        color += vec3(2.35, 1.62, 0.72) * hotRim * 0.80;

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

function createEarthAtmosphereMaterial(atmosphereColorHex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(atmosphereColorHex || '#4fa8ff') },
      uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);

        vec4 mvPosition = viewMatrix * worldPosition;
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);

        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform vec3 uSunPosition;

      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        // BackSide outer Rayleigh halo: 0 at outer silhouette, peaking cleanly right along Earth's limb
        float ndotv = max(dot(-normalize(vNormal), normalize(vViewDir)), 0.0);
        float rim = pow(ndotv, 4.2);

        vec3 sunDir = normalize(uSunPosition - vWorldPos);
        float sunAlign = dot(normalize(vWorldNormal), sunDir);
        float dayBoost = 0.34 + 1.05 * smoothstep(-0.35, 0.50, sunAlign);

        float alpha = clamp(rim * 2.4 * dayBoost, 0.0, 0.92);
        vec3 rimColor = mix(uColor, vec3(0.72, 0.94, 1.0), clamp(rim * 0.85, 0.0, 1.0)) * 1.35;

        gl_FragColor = vec4(rimColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.BackSide,
  });
}

function createPlanetaryRingMesh(body, ringMap) {
  const { innerRadius, outerRadius, opacity } = body.ring;
  const geometry = new THREE.RingGeometry(innerRadius, outerRadius, 128, 2);

  // Remap UVs radially (u: inner -> outer, v: 0.5) BEFORE rotating into equatorial plane
  const posAttr = geometry.attributes.position;
  const uvAttr = geometry.attributes.uv;
  const radialSpan = Math.max(outerRadius - innerRadius, 1e-5);

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const r = Math.hypot(x, y);
    const u = Math.min(1, Math.max(0, (r - innerRadius) / radialSpan));
    uvAttr.setXY(i, u, 0.5);
  }
  uvAttr.needsUpdate = true;

  geometry.rotateX(-Math.PI / 2);

  const material = new THREE.MeshStandardMaterial({
    map: ringMap,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    roughness: 0.75,
    metalness: 0.04,
    emissive: new THREE.Color(body.accentColor),
    emissiveMap: ringMap,
    emissiveIntensity: body.id === 'saturn' ? 0.34 : 0.24,
  });

  const ringMesh = new THREE.Mesh(geometry, material);
  ringMesh.name = `ring_${body.id}`;
  ringMesh.userData.bodyId = body.id;
  return ringMesh;
}

function createAsteroidBeltSystem() {
  const beltCfg = SIMULATION_CONFIG.asteroidBelt;
  const { count, innerRadius, outerRadius, verticalSpread } = beltCfg;
  const rand = createSceneRng(20260719);

  // Perturb icosahedron deterministically by vertex direction so shared corners stay watertight
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const posAttr = geometry.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const crag =
      0.82 +
      0.24 * Math.sin(nx * 5.3 + ny * 3.7 + nz * 4.9) +
      0.14 * Math.cos(nx * 9.1 - ny * 6.4 + nz * 7.2);
    posAttr.setXYZ(i, nx * crag, ny * crag, nz * crag);
  }
  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.08,
    flatShading: true,
  });

  const instancedMesh = new THREE.InstancedMesh(geometry, material, count);
  instancedMesh.name = 'main_asteroid_belt';

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const rockPalette = [0x78726b, 0x92897d, 0xa89b8a, 0x8a7968, 0xb59c7f, 0x69645e];

  for (let i = 0; i < count; i++) {
    // Gaussian-like bell concentration across the Mars-Jupiter gap
    const radialBell = (rand() + rand() + rand()) / 3;
    const radius = innerRadius + radialBell * (outerRadius - innerRadius);
    const angle = rand() * Math.PI * 2;

    const vertBell = (rand() + rand() + rand() - 1.5) / 1.5;
    const yOffset = vertBell * verticalSpread;

    dummy.position.set(Math.cos(angle) * radius, yOffset, Math.sin(angle) * radius);
    dummy.rotation.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);

    const baseScale = 0.08 + Math.pow(rand(), 2.35) * 0.34;
    dummy.scale.set(
      baseScale * (0.68 + rand() * 0.72),
      baseScale * (0.56 + rand() * 0.64),
      baseScale * (0.68 + rand() * 0.72)
    );
    dummy.updateMatrix();
    instancedMesh.setMatrixAt(i, dummy.matrix);

    const baseHex = rockPalette[(rand() * rockPalette.length) | 0];
    color.setHex(baseHex);
    const tint = 0.8 + rand() * 0.42;
    color.multiplyScalar(tint);
    instancedMesh.setColorAt(i, color);
  }

  instancedMesh.instanceMatrix.needsUpdate = true;
  if (instancedMesh.instanceColor) {
    instancedMesh.instanceColor.needsUpdate = true;
  }

  const asteroidBeltGroup = new THREE.Group();
  asteroidBeltGroup.name = 'asteroid_belt_group';
  asteroidBeltGroup.add(instancedMesh);

  return { asteroidBelt: instancedMesh, asteroidBeltGroup };
}

function createOrbitLineMesh(body) {
  const sampledPoints = sampleOrbitPoints(body, 220);
  const positions = new Float32Array(sampledPoints.length * 3);

  for (let i = 0; i < sampledPoints.length; i++) {
    const pt = sampledPoints[i];
    const i3 = i * 3;
    positions[i3] = pt.x;
    positions[i3 + 1] = pt.y;
    positions[i3 + 2] = pt.z;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const baseOpacity = body.parentId ? 0.3 : 0.34;
  const material = new THREE.LineBasicMaterial({
    color: new THREE.Color(body.orbitColor),
    transparent: true,
    opacity: baseOpacity,
    depthWrite: false,
  });

  const line = new THREE.Line(geometry, material);
  line.name = `orbit_line_${body.id}`;
  line.userData.bodyId = body.id;
  line.userData.baseOpacity = baseOpacity;
  return line;
}

// ============================================================================
// Public Scene Factory
// ============================================================================

export function createSolarSystemScene(container) {
  const initWidth = Math.max(1, (container && container.clientWidth) || window.innerWidth || 1280);
  const initHeight = Math.max(1, (container && container.clientHeight) || window.innerHeight || 720);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02040b);

  const camera = new THREE.PerspectiveCamera(45, initWidth / initHeight, 0.1, 4500);
  camera.position.set(
    SIMULATION_CONFIG.overviewCameraPos[0],
    SIMULATION_CONFIG.overviewCameraPos[1],
    SIMULATION_CONFIG.overviewCameraPos[2]
  );
  camera.lookAt(
    SIMULATION_CONFIG.overviewTarget[0],
    SIMULATION_CONFIG.overviewTarget[1],
    SIMULATION_CONFIG.overviewTarget[2]
  );

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  const initialPixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(initialPixelRatio);
  renderer.setSize(initWidth, initHeight);

  if (container) {
    container.appendChild(renderer.domElement);
  }

  // Generate all procedural offscreen Canvas 2D planet & ring textures
  const textures = createPlanetTextureBundle(THREE);

  // Deep-space 5500-star Milky Way + celestial sphere starfield
  const starfield = createStarfieldPoints(initialPixelRatio);
  scene.add(starfield);

  // Solar & ambient space lighting
  const sunLight = new THREE.PointLight(0xfff3de, 3.3, 0, 0.06);
  sunLight.position.set(0, 0, 0);
  scene.add(sunLight);

  const ambientLight = new THREE.AmbientLight(0x283a5c, 0.44);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0x4a6aa3, 0x0e1628, 0.24);
  scene.add(hemiLight);

  // Core registries
  const bodiesMap = new Map();
  const pickableMeshes = [];
  const orbitLines = new Map();
  const orbitLinesGroup = new THREE.Group();
  orbitLinesGroup.name = 'orbit_lines_group';
  scene.add(orbitLinesGroup);

  // Shared invisible yet raycastable material for hit proxies
  const sharedHitMaterial = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });

  const bumpScaleByBody = {
    mercury: 0.14,
    moon: 0.14,
    mars: 0.12,
    earth: 0.08,
    venus: 0.03,
  };

  let sunMaterial = null;
  let sunCoronaInner = null;
  let sunCoronaOuter = null;

  // Phase 1: Instantiate every celestial body group, surface mesh, layers & hit proxy
  for (let i = 0; i < CELESTIAL_BODIES.length; i++) {
    const body = CELESTIAL_BODIES[i];
    const tex = textures[body.id] || {};

    const orbitNode = new THREE.Group();
    orbitNode.name = `orbit_${body.id}`;

    const tiltGroup = new THREE.Group();
    tiltGroup.name = `tilt_${body.id}`;
    tiltGroup.rotation.z = THREE.MathUtils.degToRad(body.axialTilt || 0);
    orbitNode.add(tiltGroup);

    const isLargeSphere =
      body.id === 'sun' || body.id === 'earth' || body.id === 'jupiter' || body.id === 'saturn';
    const segW = isLargeSphere ? 64 : body.id === 'moon' ? 36 : 48;
    const segH = isLargeSphere ? 48 : body.id === 'moon' ? 28 : 36;
    const sphereGeometry = new THREE.SphereGeometry(body.radius, segW, segH);

    let mesh;
    let cloudsMesh = null;
    let atmosphereMesh = null;
    let ringMesh = null;

    if (body.id === 'sun') {
      sunMaterial = createSunShaderMaterial(tex.map);
      mesh = new THREE.Mesh(sphereGeometry, sunMaterial);

      // Dual additive radial corona glow sprites around the Sun
      const innerCoronaMat = new THREE.SpriteMaterial({
        map: tex.glowMap,
        color: new THREE.Color(1.55, 1.15, 0.62),
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      sunCoronaInner = new THREE.Sprite(innerCoronaMat);
      sunCoronaInner.name = 'sun_corona_inner';
      sunCoronaInner.scale.set(44, 44, 1);
      orbitNode.add(sunCoronaInner);

      const outerCoronaMat = new THREE.SpriteMaterial({
        map: tex.glowMap,
        color: new THREE.Color(1.25, 0.74, 0.30),
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      sunCoronaOuter = new THREE.Sprite(outerCoronaMat);
      sunCoronaOuter.name = 'sun_corona_outer';
      sunCoronaOuter.scale.set(84, 84, 1);
      orbitNode.add(sunCoronaOuter);
    } else {
      const isGiant =
        body.id === 'jupiter' ||
        body.id === 'saturn' ||
        body.id === 'uranus' ||
        body.id === 'neptune';
      const roughness = body.id === 'earth' ? 0.92 : isGiant ? 0.78 : 0.88;

      const matOptions = {
        map: tex.map || null,
        roughness,
        metalness: 0.02,
      };
      if (tex.bumpMap) {
        matOptions.bumpMap = tex.bumpMap;
        matOptions.bumpScale = bumpScaleByBody[body.id] ?? 0.06;
      }
      if (tex.roughnessMap) {
        matOptions.roughnessMap = tex.roughnessMap;
      }

      const planetMaterial = new THREE.MeshStandardMaterial(matOptions);
      mesh = new THREE.Mesh(sphereGeometry, planetMaterial);

      // Earth dynamic cloud deck + sapphire Fresnel atmospheric rim glow
      if (body.id === 'earth') {
        if (tex.cloudsMap) {
          const cloudsGeo = new THREE.SphereGeometry(body.radius * 1.016, 48, 36);
          const cloudsMat = new THREE.MeshStandardMaterial({
            map: tex.cloudsMap,
            transparent: true,
            opacity: 0.88,
            depthWrite: false,
            roughness: 0.95,
            metalness: 0.0,
          });
          cloudsMesh = new THREE.Mesh(cloudsGeo, cloudsMat);
          cloudsMesh.name = 'earth_clouds';
          cloudsMesh.renderOrder = 1;
          tiltGroup.add(cloudsMesh);
        }

        const atmosphereGeo = new THREE.SphereGeometry(body.radius * 1.15, 48, 36);
        const atmosphereMat = createEarthAtmosphereMaterial(body.atmosphereColor);
        atmosphereMesh = new THREE.Mesh(atmosphereGeo, atmosphereMat);
        atmosphereMesh.name = 'earth_atmosphere';
        atmosphereMesh.renderOrder = 2;
        tiltGroup.add(atmosphereMesh);
      }

      // Planetary rings (Saturn, Uranus, Neptune)
      if (body.ring && tex.ringMap) {
        ringMesh = createPlanetaryRingMesh(body, tex.ringMap);
        tiltGroup.add(ringMesh);
      }
    }

    mesh.name = `mesh_${body.id}`;
    mesh.userData.bodyId = body.id;
    tiltGroup.add(mesh);

    // Invisible raycastable hit proxy (must keep visible = true for Raycaster)
    const hitGeo = new THREE.SphereGeometry(body.hitRadius || body.radius * 1.35, 16, 12);
    const hitMesh = new THREE.Mesh(hitGeo, sharedHitMaterial);
    hitMesh.name = `hit_${body.id}`;
    hitMesh.visible = true;
    hitMesh.userData.bodyId = body.id;
    orbitNode.add(hitMesh);

    pickableMeshes.push(hitMesh, mesh);

    // Position immediately at initialAngle
    const initAngle = body.initialAngle || 0;
    const initPt = computeEllipticalOrbitPoint(body, initAngle);
    orbitNode.position.set(initPt.x, initPt.y, initPt.z);

    bodiesMap.set(body.id, {
      data: body,
      orbitNode,
      tiltGroup,
      mesh,
      hitMesh,
      cloudsMesh,
      atmosphereMesh,
      ringMesh,
      orbitLine: null,
      orbitAngle: initAngle,
    });
  }

  // Phase 2: Mount hierarchy (parent-child) & translucent elliptical orbit lines
  for (const entry of bodiesMap.values()) {
    const body = entry.data;
    const parentBody = body.parentId ? getBodyById(body.parentId) : null;
    const parentEntry = parentBody ? bodiesMap.get(parentBody.id) : null;

    if (parentEntry) {
      parentEntry.orbitNode.add(entry.orbitNode);
    } else {
      scene.add(entry.orbitNode);
    }

    if (body.orbitRadius > 0) {
      const orbitLine = createOrbitLineMesh(body);
      if (parentEntry) {
        parentEntry.orbitNode.add(orbitLine);
      } else {
        orbitLinesGroup.add(orbitLine);
      }
      entry.orbitLine = orbitLine;
      orbitLines.set(body.id, orbitLine);
    }
  }

  // Main Asteroid Belt between Mars and Jupiter
  const { asteroidBelt, asteroidBeltGroup } = createAsteroidBeltSystem();
  scene.add(asteroidBeltGroup);

  // Ensure initial world matrices are immediately fresh before first update()
  scene.updateMatrixWorld(true);

  let solarTime = 0;

  function update(dt, { paused = false, speed = 1 } = {}) {
    const clampedDt = Math.min(Math.max(Number.isFinite(dt) ? dt : 0, 0), 0.1);
    solarTime += clampedDt;

    // Keep Sun plasma, corona breathing & subtle star twinkle alive even when paused
    if (sunMaterial) {
      sunMaterial.uniforms.uTime.value = solarTime;
    }
    starfield.material.uniforms.uTime.value = solarTime;

    if (sunCoronaInner && sunCoronaOuter) {
      const innerBreath = 1 + Math.sin(solarTime * 1.15) * 0.028;
      const outerBreath = 1 + Math.cos(solarTime * 0.78) * 0.036;
      sunCoronaInner.scale.set(44 * innerBreath, 44 * innerBreath, 1);
      sunCoronaOuter.scale.set(84 * outerBreath, 84 * outerBreath, 1);
      sunCoronaInner.material.opacity = 0.94 + Math.sin(solarTime * 1.45) * 0.03;
      sunCoronaOuter.material.opacity = 0.54 + Math.cos(solarTime * 0.92) * 0.04;
    }

    let deltaSimDays = 0;
    if (!paused) {
      const effectiveSpeed = Number.isFinite(speed) ? speed : 1;

      for (const entry of bodiesMap.values()) {
        const { data, orbitNode, mesh, cloudsMesh } = entry;

        if (data.orbitRadius > 0) {
          entry.orbitAngle += data.orbitSpeed * clampedDt * effectiveSpeed;
          const pt = computeEllipticalOrbitPoint(data, entry.orbitAngle);
          orbitNode.position.set(pt.x, pt.y, pt.z);
        }

        mesh.rotation.y += data.rotationSpeed * clampedDt * effectiveSpeed;

        if (cloudsMesh) {
          cloudsMesh.rotation.y += data.rotationSpeed * 1.28 * clampedDt * effectiveSpeed;
        }
      }

      asteroidBeltGroup.rotation.y +=
        SIMULATION_CONFIG.asteroidBelt.baseSpeed * clampedDt * effectiveSpeed;

      deltaSimDays = clampedDt * effectiveSpeed * SIMULATION_CONFIG.earthDaysPerRealSecond;
    }

    scene.updateMatrixWorld(false);
    return deltaSimDays;
  }

  function getBodyWorldPosition(id, outVec = new THREE.Vector3()) {
    const entry = bodiesMap.get(id);
    if (!entry) {
      return outVec.set(0, 0, 0);
    }
    entry.orbitNode.updateWorldMatrix(true, false);
    return entry.orbitNode.getWorldPosition(outVec);
  }

  function setOrbitsVisible(visible) {
    const show = Boolean(visible);
    for (const line of orbitLines.values()) {
      line.visible = show;
    }
  }

  function highlightOrbit(activeId, hoveredId = null) {
    const hasHighlight = Boolean(
      (activeId && orbitLines.has(activeId)) || (hoveredId && orbitLines.has(hoveredId))
    );

    for (const [id, line] of orbitLines.entries()) {
      if (!hasHighlight) {
        line.material.opacity = line.userData.baseOpacity;
      } else if (id === activeId || id === hoveredId) {
        line.material.opacity = 0.85;
      } else {
        line.material.opacity = 0.22;
      }
    }
  }

  function resize(width, height) {
    const w = Math.max(
      1,
      Math.floor(width || (container && container.clientWidth) || window.innerWidth || 1)
    );
    const h = Math.max(
      1,
      Math.floor(height || (container && container.clientHeight) || window.innerHeight || 1)
    );
    camera.aspect = w / h;
    camera.updateProjectionMatrix();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    starfield.material.uniforms.uPixelRatio.value = dpr;
  }

  function render() {
    renderer.render(scene, camera);
  }

  return {
    scene,
    camera,
    renderer,
    textures,
    bodiesMap,
    pickableMeshes,
    starfield,
    asteroidBelt,
    asteroidBeltGroup,
    orbitLines,
    orbitLinesGroup,
    sunLight,
    update,
    getBodyWorldPosition,
    setOrbitsVisible,
    highlightOrbit,
    resize,
    render,
  };
}
