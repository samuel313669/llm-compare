import * as THREE from 'three';
import { PALETTE, clamp, lerp } from './config.js';

/**
 * PolyDrive City — Cinematic Day / Cyber-Neon Night Lighting & Sky System
 *
 * Includes:
 *  - Procedural gradient sky dome (ShaderMaterial) with sunlit haze -> cyber indigo night,
 *    glowing daytime sun halo disc, and crisp silver-blue full moon disc at night.
 *  - 18 clustered low-poly drifting clouds (fading 0.92 day -> 0.06 night).
 *  - 450 twinkling stars on a sky hemisphere (fading 0.0 day -> 0.95 night).
 *  - Following 2048x2048 directional shadow map snapped to 2m increments (zero shadow swim).
 *  - Smooth eased ~0.75s day/night transition with instant snap & target propagation.
 */

const _LIGHT_SKY_RADIUS = 480;
const _LIGHT_STAR_RADIUS = 430;
const _LIGHT_STAR_COUNT = 450;
const _LIGHT_CLOUD_COUNT = 18;
const _LIGHT_CLOUD_MIN_Y = 85;
const _LIGHT_CLOUD_MAX_Y = 115;
const _LIGHT_CLOUD_WRAP = 275;

const _LIGHT_TRANSITION_DURATION = 0.75;
const _LIGHT_SHADOW_SNAP = 2;

const _LIGHT_DAY_SUN_INTENSITY = 2.25;
const _LIGHT_NIGHT_SUN_INTENSITY = 0.34;

const _LIGHT_DAY_SUN_OFFSET = Object.freeze({ x: -55, y: 145, z: 95 });
const _LIGHT_NIGHT_SUN_OFFSET = Object.freeze({ x: -32, y: 128, z: -110 });

const _LIGHT_DAY_FOG_DENSITY = 0.0022;
const _LIGHT_NIGHT_FOG_DENSITY = 0.0045;

const _LIGHT_SKY_COLORS = Object.freeze({
  dayZenith: 0x2d7fe6,
  dayMid: 0x6cb8ff,
  dayHorizon: 0xd8f0ff,
  dayGround: PALETTE.day.fogColor,
  nightZenith: 0x040715,
  nightMid: 0x09112b,
  nightHorizon: 0x16244f,
  nightGround: 0x091028,
});

const _LIGHT_DAY_FOG_HEX = PALETTE.day.fogColor; // 0xcbe8ff
const _LIGHT_NIGHT_FOG_HEX = 0x091028;

const _LIGHT_SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vWorldDir;

void main() {
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const _LIGHT_SKY_FRAGMENT_SHADER = /* glsl */ `
uniform float uNight;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;

uniform vec3 uDayZenith;
uniform vec3 uDayMid;
uniform vec3 uDayHorizon;
uniform vec3 uDayGround;

uniform vec3 uNightZenith;
uniform vec3 uNightMid;
uniform vec3 uNightHorizon;
uniform vec3 uNightGround;

varying vec3 vWorldDir;

void main() {
  vec3 dir = normalize(vWorldDir);
  float h = dir.y;

  vec3 zenithCol = mix(uDayZenith, uNightZenith, uNight);
  vec3 midCol = mix(uDayMid, uNightMid, uNight);
  vec3 horizonCol = mix(uDayHorizon, uNightHorizon, uNight);
  vec3 groundCol = mix(uDayGround, uNightGround, uNight);

  // Smooth vertical multi-stop sky gradient (horizon -> mid-sky -> zenith)
  float lowerT = smoothstep(0.0, 0.28, max(h, 0.0));
  float upperT = smoothstep(0.20, 0.86, max(h, 0.0));
  vec3 skyCol = mix(horizonCol, midCol, lowerT);
  skyCol = mix(skyCol, zenithCol, upperT);

  // Atmospheric horizon glow band (sunlit mist by day, deep cyber indigo haze by night)
  float horizonBand = exp(-abs(h) * 8.0);
  vec3 dayMist = vec3(0.14, 0.12, 0.08);
  vec3 nightCyberHaze = vec3(0.012, 0.028, 0.085);
  skyCol += mix(dayMist, nightCyberHaze, uNight) * horizonBand;

  // Smooth transition below horizon to match exponential fog cleanly
  if (h < 0.0) {
    float belowT = smoothstep(0.0, -0.26, h);
    skyCol = mix(horizonCol, groundCol, belowT);
  }

  // Daytime sun halo & glowing disc
  float dayVis = 1.0 - smoothstep(0.04, 0.68, uNight);
  if (dayVis > 0.001) {
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunDisc = smoothstep(0.9978, 0.9992, sunDot);
    float sunInnerHalo = pow(sunDot, 120.0);
    float sunOuterGlow = pow(sunDot, 10.0);
    vec3 sunScatter = sunOuterGlow * vec3(0.22, 0.17, 0.08)
                    + sunInnerHalo * vec3(0.92, 0.80, 0.48)
                    + sunDisc * vec3(2.35, 2.15, 1.72);
    skyCol += sunScatter * dayVis;
  }

  // Nighttime crisp glowing silver-blue full moon disc & lunar corona
  float nightVis = smoothstep(0.28, 0.92, uNight);
  if (nightVis > 0.001) {
    vec3 mDir = normalize(uMoonDir);
    float moonDot = max(dot(dir, mDir), 0.0);
    float moonDisc = smoothstep(0.99892, 0.99928, moonDot);
    float moonRim = smoothstep(0.99875, 0.99928, moonDot) - moonDisc;
    float mare = 0.90 + 0.10 * sin(dir.x * 165.0 + dir.y * 95.0) * cos(dir.y * 140.0 - dir.z * 82.0);
    float moonInnerHalo = pow(moonDot, 260.0);
    float moonOuterHalo = pow(moonDot, 28.0);

    vec3 moonSurface = vec3(1.18, 1.38, 1.68) * mare;
    vec3 moonGlow = moonOuterHalo * vec3(0.028, 0.056, 0.135)
                  + moonInnerHalo * vec3(0.32, 0.48, 0.72)
                  + moonRim * vec3(0.55, 0.74, 1.0);

    skyCol += moonGlow * nightVis;
    skyCol = mix(skyCol, moonSurface, moonDisc * nightVis);
  }

  gl_FragColor = vec4(skyCol, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const _LIGHT_STAR_VERTEX_SHADER = /* glsl */ `
attribute float aSize;
attribute float aPhase;
attribute float aSpeed;
attribute vec3 aColor;

uniform float uTime;
uniform float uPixelRatio;

varying float vTwinkle;
varying vec3 vColor;

void main() {
  vColor = aColor;
  vTwinkle = 0.74 + 0.26 * sin(uTime * aSpeed + aPhase);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = clamp(aSize * uPixelRatio * (0.86 + 0.20 * vTwinkle), 1.4, 8.5);
}
`;

const _LIGHT_STAR_FRAGMENT_SHADER = /* glsl */ `
uniform float uOpacity;

varying float vTwinkle;
varying vec3 vColor;

void main() {
  vec2 delta = gl_PointCoord - vec2(0.5);
  float dist = length(delta);
  if (dist > 0.5) discard;

  float glow = smoothstep(0.5, 0.06, dist);
  float alpha = glow * vTwinkle * uOpacity;
  gl_FragColor = vec4(vColor, alpha);
}
`;

function _lightCreateRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _lightSmoothstep01(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function _lightCreateSkyDome() {
  const geo = new THREE.SphereGeometry(_LIGHT_SKY_RADIUS, 24, 16);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uNight: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.38, 0.72, 0.58).normalize() },
      uMoonDir: { value: new THREE.Vector3(-0.06, 0.27, -0.961).normalize() },
      uDayZenith: { value: new THREE.Color(_LIGHT_SKY_COLORS.dayZenith) },
      uDayMid: { value: new THREE.Color(_LIGHT_SKY_COLORS.dayMid) },
      uDayHorizon: { value: new THREE.Color(_LIGHT_SKY_COLORS.dayHorizon) },
      uDayGround: { value: new THREE.Color(_LIGHT_SKY_COLORS.dayGround) },
      uNightZenith: { value: new THREE.Color(_LIGHT_SKY_COLORS.nightZenith) },
      uNightMid: { value: new THREE.Color(_LIGHT_SKY_COLORS.nightMid) },
      uNightHorizon: { value: new THREE.Color(_LIGHT_SKY_COLORS.nightHorizon) },
      uNightGround: { value: new THREE.Color(_LIGHT_SKY_COLORS.nightGround) },
    },
    vertexShader: _LIGHT_SKY_VERTEX_SHADER,
    fragmentShader: _LIGHT_SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const skyMesh = new THREE.Mesh(geo, mat);
  skyMesh.name = 'sky_dome';
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;
  return { skyMesh, skyMat: mat };
}

function _lightCreateClouds(rng) {
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'sky_clouds';

  const puffIcoGeo = new THREE.IcosahedronGeometry(1, 1);
  const puffBoxGeo = new THREE.BoxGeometry(1.55, 0.9, 1.35);

  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe6f2ff,
    emissiveIntensity: 0.34,
    roughness: 0.94,
    metalness: 0.0,
    flatShading: true,
    fog: false,
    transparent: true,
    opacity: 0.92,
    depthWrite: true,
  });

  // Curated hero northern vista anchors + stratified outer coverage (18 clouds total)
  const presetAnchors = [
    { x: -75, z: -135, y: 92 },
    { x: 20, z: -165, y: 98 },
    { x: 115, z: -120, y: 90 },
    { x: -145, z: -65, y: 104 },
    { x: 155, z: -35, y: 96 },
  ];

  const clouds = [];

  for (let i = 0; i < _LIGHT_CLOUD_COUNT; i++) {
    let cx;
    let cy;
    let cz;

    if (i < presetAnchors.length) {
      cx = presetAnchors[i].x;
      cy = presetAnchors[i].y;
      cz = presetAnchors[i].z;
    } else {
      const idx = i - presetAnchors.length;
      const cols = 4;
      const rows = 4;
      const cellCol = idx % cols;
      const cellRow = Math.floor(idx / cols) % rows;
      const cellW = (_LIGHT_CLOUD_WRAP * 1.8) / cols;
      const cellD = (_LIGHT_CLOUD_WRAP * 1.8) / rows;
      cx = -_LIGHT_CLOUD_WRAP * 0.9 + (cellCol + 0.15 + rng() * 0.7) * cellW;
      cz = -_LIGHT_CLOUD_WRAP * 0.9 + (cellRow + 0.15 + rng() * 0.7) * cellD;
      cy = lerp(_LIGHT_CLOUD_MIN_Y, _LIGHT_CLOUD_MAX_Y, rng());
    }

    const cluster = new THREE.Group();
    const overallScale = 0.85 + rng() * 0.55;
    const puffCount = 4 + Math.floor(rng() * 3); // 4..6 soft low-poly puffs

    // Central cumulus body puff
    const mainGeo = i % 4 === 0 ? puffBoxGeo : puffIcoGeo;
    const mainPuff = new THREE.Mesh(mainGeo, cloudMat);
    mainPuff.scale.set(
      (7.2 + rng() * 2.8) * overallScale,
      (3.4 + rng() * 1.3) * overallScale,
      (5.2 + rng() * 2.0) * overallScale
    );
    mainPuff.renderOrder = -2;
    cluster.add(mainPuff);

    // Flanking low-poly cumulus puffs forming a stylized soft cluster
    for (let p = 1; p < puffCount; p++) {
      const angle = ((p - 1) / (puffCount - 1)) * Math.PI * 2 + (rng() - 0.5) * 0.55;
      const radial = (4.8 + rng() * 4.4) * overallScale;
      const useBox = p === puffCount - 1 && i % 3 === 1;
      const puff = new THREE.Mesh(useBox ? puffBoxGeo : puffIcoGeo, cloudMat);

      const px = Math.cos(angle) * radial * 1.18;
      const pz = Math.sin(angle) * radial * 0.82;
      const isCrown = p === 1 && rng() > 0.35;
      const py = isCrown ? (1.4 + rng() * 1.3) * overallScale : (-0.7 + rng() * 1.2) * overallScale;

      puff.position.set(px, py, pz);
      puff.scale.set(
        (3.8 + rng() * 3.4) * overallScale,
        (2.3 + rng() * 1.6) * overallScale,
        (3.4 + rng() * 2.6) * overallScale
      );
      puff.rotation.set(
        (rng() - 0.5) * 0.25,
        rng() * Math.PI,
        (rng() - 0.5) * 0.2
      );
      puff.renderOrder = -2;
      cluster.add(puff);
    }

    cluster.position.set(cx, cy, cz);
    cluster.rotation.y = (rng() - 0.5) * 0.6;
    cloudGroup.add(cluster);

    clouds.push({
      group: cluster,
      x: cx,
      baseY: cy,
      z: cz,
      speedX: 1.5 + rng() * 2.3,
      speedZ: (rng() - 0.5) * 0.65,
      bobAmp: 0.35 + rng() * 0.5,
      bobSpeed: 0.28 + rng() * 0.35,
      phase: rng() * Math.PI * 2,
    });
  }

  return { cloudGroup, cloudMat, clouds };
}

function _lightCreateStarfield(rng) {
  const positions = new Float32Array(_LIGHT_STAR_COUNT * 3);
  const sizes = new Float32Array(_LIGHT_STAR_COUNT);
  const phases = new Float32Array(_LIGHT_STAR_COUNT);
  const speeds = new Float32Array(_LIGHT_STAR_COUNT);
  const colors = new Float32Array(_LIGHT_STAR_COUNT * 3);

  const starPalette = [
    [1.0, 1.0, 1.0],       // Crisp pure white
    [0.78, 0.90, 1.0],     // Ice blue
    [0.88, 0.94, 1.0],     // Cool silver-white
    [1.0, 0.94, 0.78],     // Warm pale gold
    [0.82, 0.78, 1.0],     // Soft cyber violet
  ];

  for (let i = 0; i < _LIGHT_STAR_COUNT; i++) {
    // Uniform area distribution across upper sky hemisphere (elev >= ~3.2 deg)
    const yNorm = lerp(0.055, 1.0, rng());
    const theta = rng() * Math.PI * 2;
    const rHoriz = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));

    positions[i * 3] = _LIGHT_STAR_RADIUS * rHoriz * Math.cos(theta);
    positions[i * 3 + 1] = _LIGHT_STAR_RADIUS * yNorm;
    positions[i * 3 + 2] = _LIGHT_STAR_RADIUS * rHoriz * Math.sin(theta);

    const isBrightStar = rng() < 0.14;
    sizes[i] = isBrightStar ? 3.2 + rng() * 1.9 : 1.5 + rng() * 1.7;
    phases[i] = rng() * Math.PI * 2;
    speeds[i] = 1.2 + rng() * 2.8;

    const tint = starPalette[Math.floor(rng() * starPalette.length)];
    const brightness = isBrightStar ? 1.0 : 0.68 + rng() * 0.32;
    colors[i * 3] = tint[0] * brightness;
    colors[i * 3 + 1] = tint[1] * brightness;
    colors[i * 3 + 2] = tint[2] * brightness;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;

  const starMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uPixelRatio: { value: dpr },
    },
    vertexShader: _LIGHT_STAR_VERTEX_SHADER,
    fragmentShader: _LIGHT_STAR_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    fog: false,
    blending: THREE.AdditiveBlending,
  });
  starMat.opacity = 0;

  const starField = new THREE.Points(geo, starMat);
  starField.name = 'sky_starfield';
  starField.frustumCulled = false;
  starField.renderOrder = -5;
  starField.visible = false;

  return { starField, starMat };
}

export function createLighting(scene) {
  const rng = _lightCreateRng(20260799);

  // 1. Procedural Sky Dome, Clouds & Starfield
  const { skyMesh, skyMat } = _lightCreateSkyDome();
  const { cloudGroup, cloudMat, clouds } = _lightCreateClouds(rng);
  const { starField, starMat } = _lightCreateStarfield(rng);

  if (scene) {
    scene.add(skyMesh);
    scene.add(starField);
    scene.add(cloudGroup);
  }

  // 2. Scene Lights & Crisp Following Shadow Map
  const sun = new THREE.DirectionalLight(PALETTE.day.sunColor, _LIGHT_DAY_SUN_INTENSITY);
  sun.name = 'sun_moon_light';
  sun.position.set(_LIGHT_DAY_SUN_OFFSET.x, _LIGHT_DAY_SUN_OFFSET.y, _LIGHT_DAY_SUN_OFFSET.z);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 25;
  sun.shadow.camera.far = 340;
  sun.shadow.camera.left = -95;
  sun.shadow.camera.right = 95;
  sun.shadow.camera.top = 95;
  sun.shadow.camera.bottom = -95;
  sun.shadow.bias = -0.00045;
  sun.shadow.normalBias = 0.04;
  sun.shadow.camera.updateProjectionMatrix();

  const hemi = new THREE.HemisphereLight(
    PALETTE.day.hemiSky,
    PALETTE.day.hemiGround,
    PALETTE.day.hemiIntensity
  );
  hemi.name = 'sky_hemi_light';

  const ambient = new THREE.AmbientLight(
    PALETTE.day.ambientColor,
    PALETTE.day.ambientIntensity
  );
  ambient.name = 'scene_ambient_light';

  const fog = new THREE.FogExp2(_LIGHT_DAY_FOG_HEX, _LIGHT_DAY_FOG_DENSITY);
  const bgColor = new THREE.Color(_LIGHT_DAY_FOG_HEX);

  if (scene) {
    scene.add(sun);
    scene.add(sun.target);
    scene.add(hemi);
    scene.add(ambient);
    scene.fog = fog;
    scene.background = bgColor;
  }

  // Pre-allocated color endpoints (zero per-frame allocations)
  const daySunCol = new THREE.Color(PALETTE.day.sunColor);
  const nightSunCol = new THREE.Color(PALETTE.night.sunColor);

  const dayHemiSkyCol = new THREE.Color(PALETTE.day.hemiSky);
  const nightHemiSkyCol = new THREE.Color(PALETTE.night.hemiSky);
  const dayHemiGroundCol = new THREE.Color(PALETTE.day.hemiGround);
  const nightHemiGroundCol = new THREE.Color(PALETTE.night.hemiGround);

  const dayAmbientCol = new THREE.Color(PALETTE.day.ambientColor);
  const nightAmbientCol = new THREE.Color(PALETTE.night.ambientColor);

  const dayFogCol = new THREE.Color(_LIGHT_DAY_FOG_HEX);
  const nightFogCol = new THREE.Color(_LIGHT_NIGHT_FOG_HEX);

  const dayCloudCol = new THREE.Color(0xffffff);
  const nightCloudCol = new THREE.Color(0x233364);
  const dayCloudEmissive = new THREE.Color(0xe6f2ff);
  const nightCloudEmissive = new THREE.Color(0x0d1736);

  // Transition & anchor state
  let targetNight = 0;
  let rawNight = 0;
  let nightFactor = 0;
  let internalElapsed = 0;

  let anchorX = 0;
  let anchorZ = 0;
  let lastTargets = null;
  const appliedTargetNight = new WeakMap();

  function _updateSunShadowTransform() {
    const snapX = Math.round(anchorX / _LIGHT_SHADOW_SNAP) * _LIGHT_SHADOW_SNAP;
    const snapZ = Math.round(anchorZ / _LIGHT_SHADOW_SNAP) * _LIGHT_SHADOW_SNAP;
    const offX = lerp(_LIGHT_DAY_SUN_OFFSET.x, _LIGHT_NIGHT_SUN_OFFSET.x, nightFactor);
    const offY = lerp(_LIGHT_DAY_SUN_OFFSET.y, _LIGHT_NIGHT_SUN_OFFSET.y, nightFactor);
    const offZ = lerp(_LIGHT_DAY_SUN_OFFSET.z, _LIGHT_NIGHT_SUN_OFFSET.z, nightFactor);

    sun.target.position.set(snapX, 0, snapZ);
    sun.position.set(snapX + offX, offY, snapZ + offZ);
    sun.target.updateMatrixWorld();
  }

  function _applySceneLighting() {
    // Sky dome shader
    skyMat.uniforms.uNight.value = nightFactor;

    // Directional sun/moon light
    sun.color.copy(daySunCol).lerp(nightSunCol, nightFactor);
    sun.intensity = lerp(_LIGHT_DAY_SUN_INTENSITY, _LIGHT_NIGHT_SUN_INTENSITY, nightFactor);
    _updateSunShadowTransform();

    // Hemisphere & Ambient lights
    hemi.color.copy(dayHemiSkyCol).lerp(nightHemiSkyCol, nightFactor);
    hemi.groundColor.copy(dayHemiGroundCol).lerp(nightHemiGroundCol, nightFactor);
    hemi.intensity = lerp(PALETTE.day.hemiIntensity, PALETTE.night.hemiIntensity, nightFactor);

    ambient.color.copy(dayAmbientCol).lerp(nightAmbientCol, nightFactor);
    ambient.intensity = lerp(PALETTE.day.ambientIntensity, PALETTE.night.ambientIntensity, nightFactor);

    // Exponential Fog & Background fallback
    if (scene && scene.fog) {
      scene.fog.color.copy(dayFogCol).lerp(nightFogCol, nightFactor);
      scene.fog.density = lerp(_LIGHT_DAY_FOG_DENSITY, _LIGHT_NIGHT_FOG_DENSITY, nightFactor);
      bgColor.copy(scene.fog.color);
    } else {
      fog.color.copy(dayFogCol).lerp(nightFogCol, nightFactor);
      fog.density = lerp(_LIGHT_DAY_FOG_DENSITY, _LIGHT_NIGHT_FOG_DENSITY, nightFactor);
      bgColor.copy(fog.color);
    }

    // Drifting low-poly clouds (0.92 day -> 0.06 night)
    const cloudOpacity = lerp(0.92, 0.06, nightFactor);
    cloudMat.opacity = cloudOpacity;
    cloudMat.depthWrite = cloudOpacity > 0.25;
    cloudMat.color.copy(dayCloudCol).lerp(nightCloudCol, nightFactor);
    cloudMat.emissive.copy(dayCloudEmissive).lerp(nightCloudEmissive, nightFactor);
    cloudMat.emissiveIntensity = lerp(0.34, 0.06, nightFactor);

    // Twinkling starfield (0.0 day -> 0.95 night)
    const starOpacity = nightFactor <= 0 ? 0 : Math.pow(nightFactor, 1.25) * 0.95;
    starMat.uniforms.uOpacity.value = starOpacity;
    starMat.opacity = starOpacity;
    starField.visible = starOpacity > 0.004;
  }

  function _propagateTargets(targets, force) {
    const activeTargets = targets || lastTargets;
    if (!activeTargets || typeof activeTargets !== 'object') return;

    const keys = Object.keys(activeTargets);
    for (let i = 0; i < keys.length; i++) {
      const item = activeTargets[keys[i]];
      if (!item || typeof item.setNightFactor !== 'function') continue;

      if (force || appliedTargetNight.get(item) !== nightFactor) {
        item.setNightFactor(nightFactor);
        appliedTargetNight.set(item, nightFactor);
      }
    }
  }

  function applyNow(targets) {
    if (targets && typeof targets === 'object') {
      lastTargets = targets;
    }
    _applySceneLighting();
    _propagateTargets(targets, true);
  }

  function setNightMode(isNight, instant = false) {
    targetNight = isNight ? 1 : 0;
    if (instant) {
      rawNight = targetNight;
      nightFactor = targetNight;
      applyNow(lastTargets);
    }
  }

  function toggleNightMode(instant = false) {
    const nextIsNight = !(targetNight > 0.5);
    setNightMode(nextIsNight, instant);
    return nextIsNight;
  }

  function update(dt, elapsed, carState, targets) {
    const safeDt = Number.isFinite(dt) ? Math.max(0, dt) : 0.016;
    internalElapsed += safeDt;
    const time = Number.isFinite(elapsed) ? elapsed : internalElapsed;

    if (targets && typeof targets === 'object') {
      lastTargets = targets;
    }

    // 1. Smoothly animate nightFactor toward targetNight (~0.75s eased transition)
    const prevNight = nightFactor;
    if (rawNight !== targetNight) {
      const step = safeDt / _LIGHT_TRANSITION_DURATION;
      if (rawNight < targetNight) {
        rawNight = Math.min(targetNight, rawNight + step);
      } else {
        rawNight = Math.max(targetNight, rawNight - step);
      }
      nightFactor = _lightSmoothstep01(rawNight);
    }

    // 2. Track car XZ for sky dome, starfield & 2m-snapped directional shadow follow
    if (carState && Number.isFinite(carState.x) && Number.isFinite(carState.z)) {
      anchorX = carState.x;
      anchorZ = carState.z;
    }
    skyMesh.position.set(anchorX, 0, anchorZ);
    starField.position.set(anchorX, 0, anchorZ);

    // 3. Drift low-poly clouds across the city & gently float
    const wrapSpan = _LIGHT_CLOUD_WRAP * 2;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.x =
        ((((c.x + c.speedX * safeDt + _LIGHT_CLOUD_WRAP) % wrapSpan) + wrapSpan) % wrapSpan) -
        _LIGHT_CLOUD_WRAP;
      c.z =
        ((((c.z + c.speedZ * safeDt + _LIGHT_CLOUD_WRAP) % wrapSpan) + wrapSpan) % wrapSpan) -
        _LIGHT_CLOUD_WRAP;
      const y = c.baseY + Math.sin(time * c.bobSpeed + c.phase) * c.bobAmp;
      c.group.position.set(c.x, y, c.z);
    }

    // 4. Advance starfield twinkle clock
    starMat.uniforms.uTime.value = time;

    // 5. Apply scene lighting & propagate nightFactor to targets
    _applySceneLighting();
    _propagateTargets(targets, Math.abs(nightFactor - prevNight) > 1e-7);
  }

  // Initialize crisp daytime state immediately
  applyNow();

  return {
    sun,
    hemi,
    ambient,
    skyMesh,
    setNightMode,
    toggleNightMode,
    isNight: () => targetNight > 0.5,
    getNightFactor: () => nightFactor,
    applyNow,
    update,
    getDiagnostics: () => ({
      isNight: targetNight > 0.5,
      nightFactor,
      sunIntensity: sun.intensity,
      hemiIntensity: hemi.intensity,
      fogDensity: scene.fog ? scene.fog.density : 0,
      fogColorHex: scene.fog ? scene.fog.color.getHex() : 0,
    }),
  };
}
