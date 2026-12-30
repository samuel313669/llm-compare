import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SHARED_UNIFORMS = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(-4.0, 14.0, -19.0).normalize() },
  uCloudCenter: { value: new THREE.Vector2(40, 40) },
  uCloudRadius: { value: new THREE.Vector2(8.5, 6.8) },
  uCloudStrength: { value: 0.0 },
  uOrreryPos: { value: new THREE.Vector3(-8.0, 2.75, -6.4) },
  uOrreryPulse: { value: 0.0 },
  uGustStrength: { value: 0.0 },
  uPondCenter: { value: new THREE.Vector2(-0.3, 8.8) },
};

let _gradientMap = null;
export function getToonGradientMap() {
  if (_gradientMap) return _gradientMap;
  const data = new Uint8Array([
    76, 76, 76, 255,
    138, 138, 138, 255,
    206, 206, 206, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  _gradientMap = tex;
  return tex;
}

export function createToonMaterial(opts = {}) {
  const {
    color = 0xffffff,
    map = null,
    emissive = 0x000000,
    emissiveIntensity = 0.0,
    side = THREE.FrontSide,
    transparent = false,
    opacity = 1.0,
    alphaTest = 0.0,
    depthWrite = true,
    vertexColors = false,
    rimStrength = 0.32,
    rimColor = 0xffd284,
    shadowTint = 0x4b4879,
    shadowTintStrength = 0.42,
    isInterior = false,
    isCausticReceiver = false,
    isFoliage = false,
    swayAmp = 0.05,
    receiveShadow = true,
  } = opts;

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    emissive,
    emissiveIntensity,
    gradientMap: getToonGradientMap(),
    side,
    transparent,
    opacity,
    alphaTest,
    depthWrite,
    vertexColors,
  });

  const key = [
    'animeToon',
    isInterior ? 'int1' : 'int0',
    isCausticReceiver ? 'cau1' : 'cau0',
    isFoliage ? 'fol1' : 'fol0',
  ].join('_');

  mat.customProgramCacheKey = () => key;

  if (!map && !transparent && emissive === 0 && side === THREE.FrontSide && !vertexColors) {
    mat.userData.batchSpec = {
      rimStrength: Math.round(rimStrength * 5) / 5,
      rimColor,
      shadowTint,
      shadowTintStrength: Math.round(shadowTintStrength * 5) / 5,
      isInterior,
      isCausticReceiver,
      isFoliage,
      swayAmp,
      receiveShadow,
    };
    mat.userData.batchKey = [
      isInterior ? 'i1' : 'i0',
      isCausticReceiver ? 'c1' : 'c0',
      isFoliage ? 'f1' : 'f0',
      mat.userData.batchSpec.rimStrength.toFixed(1),
      rimColor.toString(16),
      shadowTint.toString(16),
    ].join('_');
  }

  const uRimCol = new THREE.Color(rimColor);
  const uShadowTintCol = new THREE.Color(shadowTint);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = SHARED_UNIFORMS.uTime;
    shader.uniforms.uSunDir = SHARED_UNIFORMS.uSunDir;
    shader.uniforms.uCloudCenter = SHARED_UNIFORMS.uCloudCenter;
    shader.uniforms.uCloudRadius = SHARED_UNIFORMS.uCloudRadius;
    shader.uniforms.uCloudStrength = SHARED_UNIFORMS.uCloudStrength;
    shader.uniforms.uOrreryPos = SHARED_UNIFORMS.uOrreryPos;
    shader.uniforms.uOrreryPulse = SHARED_UNIFORMS.uOrreryPulse;
    shader.uniforms.uGustStrength = SHARED_UNIFORMS.uGustStrength;
    shader.uniforms.uPondCenter = SHARED_UNIFORMS.uPondCenter;
    shader.uniforms.uRimColor = { value: uRimCol };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uShadowTint = { value: uShadowTintCol };
    shader.uniforms.uShadowTintStrength = { value: shadowTintStrength };
    shader.uniforms.uSwayAmp = { value: swayAmp };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uGustStrength;
        uniform float uSwayAmp;
        varying vec3 vAnimeWorldPos;
        varying vec3 vAnimeWorldNormal;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${
          isFoliage
            ? `
            vec4 swayBase = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              swayBase = instanceMatrix * swayBase;
            #endif
            vec4 swayWorld = modelMatrix * swayBase;
            float gustWave = sin(uTime * 2.2 - (swayWorld.x * 0.45 + swayWorld.z * 0.45));
            float breeze = sin(uTime * 1.4 + swayWorld.x * 0.9 + swayWorld.z * 0.7);
            float bend = (breeze * 0.45 + gustWave * (0.4 + 1.4 * uGustStrength)) * uSwayAmp;
            transformed.x += bend * max(0.0, position.y + 0.5);
            transformed.z += bend * 0.75 * max(0.0, position.y + 0.5);
            `
            : ''
        }`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 animeWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          animeWp = instanceMatrix * animeWp;
        #endif
        animeWp = modelMatrix * animeWp;
        vAnimeWorldPos = animeWp.xyz;
        vec3 animeWn = objectNormal;
        #ifdef USE_INSTANCING
          animeWn = mat3(instanceMatrix) * animeWn;
        #endif
        vAnimeWorldNormal = normalize(mat3(modelMatrix) * animeWn);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec2 uCloudCenter;
        uniform vec2 uCloudRadius;
        uniform float uCloudStrength;
        uniform vec3 uOrreryPos;
        uniform float uOrreryPulse;
        uniform vec2 uPondCenter;
        uniform vec3 uRimColor;
        uniform float uRimStrength;
        uniform vec3 uShadowTint;
        uniform float uShadowTintStrength;
        varying vec3 vAnimeWorldPos;
        varying vec3 vAnimeWorldNormal;`
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        `
        vec2 cloudDelta = (vAnimeWorldPos.xz - uCloudCenter) / max(uCloudRadius, vec2(0.01));
        float cloudWobble = 0.08 * sin(vAnimeWorldPos.x * 0.65 + vAnimeWorldPos.z * 0.55);
        float cloudDist = length(cloudDelta) + cloudWobble;
        float cloudMask = (1.0 - smoothstep(0.68, 1.15, cloudDist)) * uCloudStrength;

        vec3 sunDirN = normalize(uSunDir);
        vec3 wNorm = normalize(vAnimeWorldNormal);
        vec3 viewDirW = normalize(cameraPosition - vAnimeWorldPos);

        // Cloud dims direct sunlight cleanly
        reflectedLight.directDiffuse *= mix(1.0, 0.30, cloudMask);

        // Shift shadowed regions toward painterly blue-violet instead of muddy grey
        float directLuma = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
        float shadowFactor = 1.0 - smoothstep(0.02, 0.38, directLuma);
        vec3 tintedIndirect = mix(
          reflectedLight.indirectDiffuse,
          reflectedLight.indirectDiffuse * uShadowTint * 1.95,
          uShadowTintStrength * (0.45 + 0.55 * shadowFactor)
        );
        ${
          isInterior
            ? `
            tintedIndirect *= mix(0.68, 0.44, cloudMask);
            `
            : ''
        }

        // Warm late-afternoon anime rim highlight
        float fresnel = 1.0 - clamp(dot(wNorm, viewDirW), 0.0, 1.0);
        float sunFacing = clamp(dot(wNorm, sunDirN) * 0.5 + 0.5, 0.0, 1.0);
        float rimBand = smoothstep(0.64, 0.72, fresnel) * (0.28 + 0.72 * sunFacing);
        vec3 rimContrib = uRimColor * rimBand * uRimStrength * (1.0 - cloudMask * 0.78);

        ${
          isInterior
            ? `
            // Orrery projected constellation dots on studio ceiling & walls
            vec3 toFrag = vAnimeWorldPos - uOrreryPos;
            float fragDist = length(toFrag);
            vec3 starDir = toFrag / max(fragDist, 0.001);
            float rot = uTime * 0.075;
            float cs = cos(rot);
            float sn = sin(rot);
            vec3 rotDir = vec3(starDir.x * cs - starDir.z * sn, starDir.y, starDir.x * sn + starDir.z * cs);
            float theta = atan(rotDir.z, rotDir.x);
            float phi = asin(clamp(rotDir.y, -0.999, 0.999));
            vec2 starUv = vec2(theta * 5.2, phi * 5.2);
            vec2 cell = floor(starUv);
            vec2 fuv = fract(starUv) - 0.5;
            float rnd = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
            vec2 jitter = vec2(fract(rnd * 17.3) - 0.5, fract(rnd * 31.7) - 0.5) * 0.52;
            float starDot = 1.0 - smoothstep(0.04, 0.13, length(fuv - jitter));
            float hasStar = step(0.68, rnd);
            float inStudioCeiling = smoothstep(1.5, 2.3, vAnimeWorldPos.y) * smoothstep(6.2, 2.0, fragDist);
            float starVis = (0.22 + 0.85 * cloudMask + 1.15 * uOrreryPulse) * inStudioCeiling;
            vec3 starCol = mix(vec3(0.55, 0.88, 1.0), vec3(1.0, 0.88, 0.58), fract(rnd * 7.1));
            totalEmissiveRadiance += starCol * starDot * hasStar * starVis * 0.85;
            `
            : ''
        }

        ${
          isCausticReceiver
            ? `
            vec2 pondD = vAnimeWorldPos.xz - uPondCenter;
            float pondDist = length(pondD);
            float cMask = smoothstep(6.5, 3.6, pondDist) * (1.0 - cloudMask * 0.8);
            float w1 = sin(vAnimeWorldPos.x * 3.8 + uTime * 1.9 + sin(vAnimeWorldPos.z * 2.7 - uTime * 1.3));
            float w2 = cos(vAnimeWorldPos.z * 4.1 - uTime * 1.6 + cos(vAnimeWorldPos.x * 2.9 + uTime * 1.1));
            float causticBand = smoothstep(0.68, 0.82, (w1 + w2) * 0.5);
            rimContrib += vec3(0.58, 0.90, 1.0) * causticBand * cMask * 0.24;
            `
            : ''
        }

        vec3 outgoingLight = reflectedLight.directDiffuse + tintedIndirect + totalEmissiveRadiance + rimContrib;
        `
      );
  };

  if (receiveShadow) {
    mat.userData.receiveShadow = true;
  }
  return mat;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, repeatX = 1, repeatY = 1, srgb = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

const _texCache = new Map();
function cachedTex(key, builder) {
  if (_texCache.has(key)) return _texCache.get(key);
  const t = builder();
  _texCache.set(key, t);
  return t;
}

export function getWoodTexture(base = '#6f4b34', grain = '#503220', planks = 6) {
  return cachedTex(`wood_${base}_${grain}_${planks}`, () => {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    const rng = mulberry32(101 + planks);
    const pw = 256 / planks;
    for (let i = 0; i < planks; i++) {
      const shade = (rng() - 0.5) * 18;
      ctx.fillStyle = shade > 0 ? 'rgba(255,235,205,0.06)' : 'rgba(28,15,10,0.08)';
      ctx.fillRect(i * pw, 0, pw, 256);
      ctx.strokeStyle = grain;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(i * pw, 0);
      ctx.lineTo(i * pw, 256);
      ctx.stroke();
      for (let g = 0; g < 16; g++) {
        const gx = i * pw + rng() * pw;
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(42,24,14,0.18)' : 'rgba(255,220,185,0.08)';
        ctx.lineWidth = 1 + rng() * 1.4;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.bezierCurveTo(gx + (rng() - 0.5) * 6, 85, gx + (rng() - 0.5) * 6, 170, gx, 256);
        ctx.stroke();
      }
    }
    return toTexture(c, 1, 1);
  });
}

export function getTatamiTexture() {
  return cachedTex('tatami', () => {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c9bf82';
    ctx.fillRect(0, 0, 256, 256);
    const rng = mulberry32(202);
    for (let y = 0; y < 256; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(135,128,72,0.18)' : 'rgba(245,238,188,0.16)';
      ctx.fillRect(0, y, 256, 2);
    }
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(110,104,54,0.12)' : 'rgba(250,245,205,0.12)';
      ctx.fillRect(rng() * 256, rng() * 256, 10 + rng() * 16, 1.5);
    }
    // Traditional dark indigo tatami border
    ctx.fillStyle = '#333b56';
    ctx.fillRect(0, 0, 256, 14);
    ctx.fillRect(0, 242, 256, 14);
    ctx.strokeStyle = '#c5a55d';
    ctx.lineWidth = 1.5;
    for (let x = 8; x < 256; x += 22) {
      ctx.beginPath();
      ctx.arc(x, 7, 3, 0, Math.PI * 2);
      ctx.arc(x, 249, 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    return toTexture(c, 2, 2);
  });
}

export function getRoofTileTexture() {
  return cachedTex('roof_tiles', () => {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#404554';
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const cols = 8;
    const rw = 256 / cols;
    const rh = 256 / rows;
    const rng = mulberry32(303);
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = col * rw;
        const y = r * rh;
        ctx.fillStyle = rng() > 0.35 ? '#484e5f' : '#3a3f4d';
        ctx.fillRect(x + 1, y + 1, rw - 2, rh - 3);
        // Cel highlight ridge
        ctx.fillStyle = 'rgba(176,192,216,0.22)';
        ctx.fillRect(x + 3, y + 3, 4, rh - 6);
        // Bottom lip shadow
        ctx.fillStyle = '#252834';
        ctx.fillRect(x, y + rh - 4, rw, 4);
      }
    }
    return toTexture(c, 2, 2);
  });
}

export function getIshigakiTexture() {
  return cachedTex('ishigaki', () => {
    const c = makeCanvas(512, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#4b474f';
    ctx.fillRect(0, 0, 512, 256);
    const rng = mulberry32(404);
    const rows = 6;
    const rh = 256 / rows;
    const tones = ['#7d777c', '#8f8888', '#6f6a72', '#978e86', '#76717a'];
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -28;
      while (x < 512) {
        const w = 44 + rng() * 44;
        const h = rh - 4;
        const y = r * rh + 2;
        ctx.fillStyle = tones[Math.floor(rng() * tones.length)];
        ctx.beginPath();
        ctx.roundRect(x + 2, y, w - 4, h, 6);
        ctx.fill();
        // Top highlight edge
        ctx.fillStyle = 'rgba(255,240,220,0.22)';
        ctx.fillRect(x + 6, y + 2, w - 12, 4);
        // Moss patches in crevices
        if (rng() > 0.55) {
          ctx.fillStyle = '#5c7e45';
          ctx.beginPath();
          ctx.arc(x + w * rng(), y + h, 5 + rng() * 7, 0, Math.PI * 2);
          ctx.fill();
        }
        x += w;
      }
    }
    return toTexture(c, 2, 1);
  });
}

export function getSoilStrataTexture() {
  return cachedTex('soil_strata', () => {
    const c = makeCanvas(512, 256);
    const ctx = c.getContext('2d');
    // Band 1: Moss & humus rim
    ctx.fillStyle = '#4e6f3a';
    ctx.fillRect(0, 0, 512, 24);
    ctx.fillStyle = '#4a3022';
    ctx.fillRect(0, 24, 512, 46);
    // Band 2: Warm clay loam
    ctx.fillStyle = '#6c4932';
    ctx.fillRect(0, 70, 512, 72);
    // Band 3: Gravelly earth
    ctx.fillStyle = '#594235';
    ctx.fillRect(0, 142, 512, 56);
    // Band 4: Slate bedrock
    ctx.fillStyle = '#45434f';
    ctx.fillRect(0, 198, 512, 58);

    const rng = mulberry32(505);
    // Wavy stratum dividers
    ctx.strokeStyle = 'rgba(30,20,18,0.38)';
    ctx.lineWidth = 3;
    [24, 70, 142, 198].forEach((by) => {
      ctx.beginPath();
      ctx.moveTo(0, by);
      for (let x = 0; x <= 512; x += 32) {
        ctx.lineTo(x, by + (rng() - 0.5) * 9);
      }
      ctx.stroke();
    });
    // Leaf flecks in top humus
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = rng() > 0.5 ? '#c85035' : '#dfa138';
      ctx.fillRect(rng() * 512, 16 + rng() * 30, 5, 3);
    }
    // Pebbles & rocks
    for (let i = 0; i < 90; i++) {
      const py = 125 + rng() * 115;
      const pr = 3 + rng() * (py > 195 ? 14 : 7);
      ctx.fillStyle = rng() > 0.5 ? '#6d6975' : '#585461';
      ctx.beginPath();
      ctx.ellipse(rng() * 512, py, pr * 1.3, pr * 0.85, rng() * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return toTexture(c, 2, 1);
  });
}

export function getKaresansuiTexture() {
  return cachedTex('karesansui', () => {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ece6d8';
    ctx.fillRect(0, 0, 512, 512);

    // Parallel raked wave lines
    for (let y = 0; y < 512; y += 16) {
      ctx.strokeStyle = '#d3cab7';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wy = y + Math.sin(x * 0.045) * 5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
      ctx.strokeStyle = '#f8f4ea';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wy = y - 4 + Math.sin(x * 0.045) * 5;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }

    // Concentric stone rings
    const centers = [
      [165, 175, 105],
      [345, 310, 120],
    ];
    for (const [cx, cy, maxR] of centers) {
      ctx.fillStyle = '#ece6d8';
      ctx.beginPath();
      ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
      ctx.fill();
      for (let r = 20; r <= maxR; r += 13) {
        ctx.strokeStyle = '#cec4af';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#faf7ef';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    return toTexture(c, 1, 1);
  });
}

export function getTartCrustTexture() {
  return cachedTex('tart_crust', () => {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#dca255';
    ctx.fillRect(0, 0, 256, 256);
    const rng = mulberry32(606);
    for (let i = 0; i < 400; i++) {
      const r = 1 + rng() * 4;
      ctx.fillStyle = rng() > 0.45 ? '#c48336' : '#f2c77b';
      ctx.beginPath();
      ctx.arc(rng() * 256, rng() * 256, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return toTexture(c, 2, 2);
  });
}

export function getTokonomaScrollTexture() {
  return cachedTex('tokonoma_scroll', () => {
    const c = makeCanvas(128, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#cfc2a3';
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = '#f5eedc';
    ctx.fillRect(14, 24, 100, 198);
    // Crescent moon & autumn mist ink wash
    ctx.fillStyle = '#e7be6a';
    ctx.beginPath();
    ctx.arc(74, 68, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5eedc';
    ctx.beginPath();
    ctx.arc(80, 64, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#383037';
    ctx.font = 'bold 26px serif';
    ctx.textAlign = 'center';
    ctx.fillText('星', 54, 126);
    ctx.fillText('秋', 54, 162);
    ctx.fillStyle = '#b93f32';
    ctx.fillRect(72, 174, 12, 12);
    return toTexture(c, 1, 1);
  });
}

export function getEaselPaintingTexture() {
  return cachedTex('easel_painting', () => {
    const c = makeCanvas(256, 192);
    const ctx = c.getContext('2d');
    // Unfinished canvas: sky gradient & rough pencil lines + painted Torii & pond
    const grad = ctx.createLinearGradient(0, 0, 0, 192);
    grad.addColorStop(0, '#9bd0f0');
    grad.addColorStop(0.58, '#f5d89e');
    grad.addColorStop(1, '#f4efe2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 192);
    // Foliage silhouette
    ctx.fillStyle = '#e8ad36';
    ctx.beginPath();
    ctx.arc(78, 70, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d45136';
    ctx.beginPath();
    ctx.arc(196, 86, 32, 0, Math.PI * 2);
    ctx.fill();
    // Moss lawn wash
    ctx.fillStyle = '#759c4d';
    ctx.fillRect(18, 122, 220, 44);
    // Painted vermilion Torii
    ctx.fillStyle = '#d94836';
    ctx.fillRect(148, 84, 7, 52);
    ctx.fillRect(194, 84, 7, 52);
    ctx.fillRect(136, 78, 76, 8);
    ctx.fillRect(144, 94, 60, 6);
    // Pond blue wash
    ctx.fillStyle = '#5bb7db';
    ctx.beginPath();
    ctx.ellipse(86, 148, 46, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    // Pencil construction lines in unfinished corner
    ctx.strokeStyle = 'rgba(70,60,70,0.45)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, 236, 172);
    ctx.beginPath();
    ctx.moveTo(20, 165);
    ctx.lineTo(235, 115);
    ctx.stroke();
    return toTexture(c, 1, 1);
  });
}

export function getStarChartTexture() {
  return cachedTex('star_chart', () => {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1d2642';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#d8b467';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.beginPath();
    ctx.arc(128, 128, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(128, 128, 60, 0, Math.PI * 2);
    ctx.stroke();
    const rng = mulberry32(707);
    const pts = [];
    for (let i = 0; i < 36; i++) {
      const a = rng() * Math.PI * 2;
      const r = 12 + rng() * 76;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      pts.push([x, y]);
      ctx.fillStyle = rng() > 0.4 ? '#fff4d2' : '#96d7ff';
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + rng() * 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(232,198,122,0.58)';
    ctx.lineWidth = 1;
    for (let i = 0; i < pts.length - 1; i += 2) {
      ctx.beginPath();
      ctx.moveTo(pts[i][0], pts[i][1]);
      ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
      ctx.stroke();
    }
    ctx.fillStyle = '#ebd08b';
    ctx.font = '12px serif';
    ctx.fillText('秋夜星図', 18, 30);
    return toTexture(c, 1, 1);
  });
}

export function getMoonPhaseTexture() {
  return cachedTex('moon_phase', () => {
    const c = makeCanvas(256, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#272c44';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#d4b375';
    ctx.strokeRect(6, 6, 244, 116);
    for (let i = 0; i < 7; i++) {
      const cx = 28 + i * 33;
      const cy = 64;
      ctx.fillStyle = '#f2d388';
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.fill();
      if (i !== 3) {
        ctx.fillStyle = '#272c44';
        const offset = (i - 3) * 4.5;
        ctx.beginPath();
        ctx.arc(cx + offset, cy, 10.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return toTexture(c, 1, 1);
  });
}

export function getNotebookTexture() {
  return cachedTex('notebook', () => {
    const c = makeCanvas(256, 192);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f6ecd7';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#b9ab94';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(128, 6);
    ctx.lineTo(128, 186);
    ctx.stroke();
    // Ruled lines & handwritten astronomy diagrams
    ctx.strokeStyle = 'rgba(130,115,96,0.35)';
    ctx.lineWidth = 1;
    for (let y = 26; y < 176; y += 16) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(116, y);
      ctx.moveTo(140, y);
      ctx.lineTo(242, y);
      ctx.stroke();
    }
    // Left page: armillary sketch
    ctx.strokeStyle = '#40343a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(64, 72, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(64, 72, 28, 10, 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#3c3035';
    ctx.font = '11px serif';
    ctx.fillText('十月廿四 観測記録', 18, 126);
    ctx.fillText('金星・木星合', 18, 146);
    // Right page: constellation diagram
    ctx.strokeStyle = '#2d4b7a';
    ctx.beginPath();
    ctx.moveTo(156, 48);
    ctx.lineTo(186, 66);
    ctx.lineTo(218, 52);
    ctx.lineTo(205, 96);
    ctx.stroke();
    [
      [156, 48],
      [186, 66],
      [218, 52],
      [205, 96],
    ].forEach(([px, py]) => {
      ctx.fillStyle = '#d19838';
      ctx.beginPath();
      ctx.arc(px, py, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
    return toTexture(c, 1, 1);
  });
}

export function getEmaTexture(variant = 0) {
  return cachedTex(`ema_${variant}`, () => {
    const c = makeCanvas(128, 96);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e7c995';
    ctx.fillRect(0, 0, 128, 96);
    ctx.strokeStyle = '#b4874e';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 120, 88);
    if (variant % 3 === 0) {
      // Star motif
      ctx.fillStyle = '#e8aa35';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 22 : 9;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const x = 64 + Math.cos(a) * r;
        const y = 46 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    } else if (variant % 3 === 1) {
      // Mini Torii & maple
      ctx.fillStyle = '#d74c39';
      ctx.fillRect(42, 34, 44, 6);
      ctx.fillRect(48, 38, 6, 32);
      ctx.fillRect(74, 38, 6, 32);
    } else {
      // Crescent & wish calligraphy
      ctx.fillStyle = '#3f537a';
      ctx.beginPath();
      ctx.arc(54, 48, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e7c995';
      ctx.beginPath();
      ctx.arc(61, 44, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#40312d';
      ctx.font = 'bold 14px serif';
      ctx.fillText('星願', 76, 56);
    }
    return toTexture(c, 1, 1);
  });
}

export function getSakeBarrelTexture(variant = 0) {
  return cachedTex(`sake_${variant}`, () => {
    const c = makeCanvas(256, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d8c298';
    ctx.fillRect(0, 0, 256, 128);
    // Straw matting ribs
    ctx.strokeStyle = '#a88c5d';
    ctx.lineWidth = 2;
    for (let x = 0; x < 256; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }
    // Center emblem label
    const colors = ['#c64234', '#2c4c7a', '#557d46'];
    ctx.fillStyle = '#f8f2e4';
    ctx.fillRect(72, 18, 112, 92);
    ctx.strokeStyle = colors[variant % 3];
    ctx.lineWidth = 4;
    ctx.strokeRect(78, 24, 100, 80);
    ctx.fillStyle = colors[variant % 3];
    ctx.beginPath();
    ctx.arc(128, 64, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8f2e4';
    ctx.font = 'bold 20px serif';
    ctx.textAlign = 'center';
    ctx.fillText(['星宮', '秋星', '月見'][variant % 3], 128, 72);
    return toTexture(c, 1, 1);
  });
}

export function getToriiPlaqueTexture() {
  return cachedTex('torii_plaque', () => {
    const c = makeCanvas(128, 192);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#2d2326';
    ctx.fillRect(0, 0, 128, 192);
    ctx.strokeStyle = '#dfb15b';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 112, 176);
    ctx.fillStyle = '#f3cb74';
    ctx.font = 'bold 34px serif';
    ctx.textAlign = 'center';
    ctx.fillText('星', 64, 58);
    ctx.fillText('宮', 64, 106);
    ctx.fillText('社', 64, 154);
    return toTexture(c, 1, 1);
  });
}

export function getStonePillarTexture() {
  return cachedTex('stone_pillar', () => {
    const c = makeCanvas(96, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#a39f9a';
    ctx.fillRect(0, 0, 96, 256);
    ctx.fillStyle = '#474345';
    ctx.font = 'bold 28px serif';
    ctx.textAlign = 'center';
    ['星', '宮', '神', '社'].forEach((ch, idx) => {
      ctx.fillText(ch, 48, 54 + idx * 46);
    });
    return toTexture(c, 1, 1);
  });
}

export function getFlowerSignTexture() {
  return cachedTex('flower_sign', () => {
    const c = makeCanvas(128, 96);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#43332d';
    ctx.fillRect(0, 0, 128, 96);
    ctx.strokeStyle = '#e6c588';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 116, 84);
    ctx.fillStyle = '#f9eed9';
    ctx.font = 'bold 20px serif';
    ctx.textAlign = 'center';
    ctx.fillText('秋の花', 64, 42);
    ctx.font = '14px serif';
    ctx.fillStyle = '#f0a674';
    ctx.fillText('✿ 切り花 ✿', 64, 70);
    return toTexture(c, 1, 1);
  });
}

export function getSketchTexture(kind = 'maple') {
  return cachedTex(`sketch_${kind}`, () => {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f7eed8';
    ctx.fillRect(0, 0, 128, 128);
    // Washi tape strip at top
    ctx.fillStyle = '#d96952';
    ctx.fillRect(38, 2, 52, 12);
    ctx.strokeStyle = '#4c3e45';
    ctx.lineWidth = 2;
    if (kind === 'maple') {
      ctx.fillStyle = 'rgba(218, 86, 54, 0.72)';
      ctx.beginPath();
      ctx.moveTo(64, 24);
      ctx.lineTo(76, 50);
      ctx.lineTo(104, 48);
      ctx.lineTo(82, 70);
      ctx.lineTo(94, 98);
      ctx.lineTo(64, 82);
      ctx.lineTo(34, 98);
      ctx.lineTo(46, 70);
      ctx.lineTo(24, 48);
      ctx.lineTo(52, 50);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (kind === 'torii') {
      ctx.strokeStyle = '#c84a36';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(26, 40);
      ctx.lineTo(102, 40);
      ctx.moveTo(34, 54);
      ctx.lineTo(94, 54);
      ctx.moveTo(42, 40);
      ctx.lineTo(40, 102);
      ctx.moveTo(86, 40);
      ctx.lineTo(88, 102);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#384b7a';
      ctx.beginPath();
      ctx.moveTo(30, 82);
      ctx.lineTo(52, 50);
      ctx.lineTo(80, 62);
      ctx.lineTo(98, 36);
      ctx.stroke();
      [
        [30, 82],
        [52, 50],
        [80, 62],
        [98, 36],
      ].forEach(([x, y]) => {
        ctx.fillStyle = '#e5aa3d';
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    return toTexture(c, 1, 1);
  });
}

export function getLimeSliceTexture() {
  return cachedTex('lime_slice', () => {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#5da434';
    ctx.beginPath();
    ctx.arc(64, 64, 60, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8f5c8';
    ctx.beginPath();
    ctx.arc(64, 64, 53, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a0 = (i * Math.PI) / 4 + 0.08;
      const a1 = ((i + 1) * Math.PI) / 4 - 0.08;
      ctx.fillStyle = i % 2 === 0 ? '#a9df4b' : '#96d43d';
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.arc(64, 64, 48, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#f2fae0';
    ctx.beginPath();
    ctx.arc(64, 64, 7, 0, Math.PI * 2);
    ctx.fill();
    return toTexture(c, 1, 1);
  });
}

export function getStarfruitSliceTexture() {
  return cachedTex('starfruit_slice', () => {
    const c = makeCanvas(128, 128);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = '#e5cf4a';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 58 : 27;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f9ee94';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 48 : 22;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    // Seeds
    ctx.fillStyle = '#6c4928';
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      ctx.beginPath();
      ctx.ellipse(64 + Math.cos(a) * 14, 64 + Math.sin(a) * 14, 3.2, 2, a, 0, Math.PI * 2);
      ctx.fill();
    }
    return toTexture(c, 1, 1);
  });
}

export function getOrreryRingTexture() {
  return cachedTex('orrery_ring', () => {
    const c = makeCanvas(512, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d9ae54';
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = '#f8df96';
    ctx.fillRect(0, 4, 512, 10);
    ctx.strokeStyle = '#6b4714';
    ctx.lineWidth = 2;
    for (let x = 0; x < 512; x += 8) {
      const tall = x % 32 === 0 ? 18 : 10;
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x, 64 - tall);
      ctx.stroke();
    }
    ctx.fillStyle = '#734a14';
    ctx.font = '14px serif';
    const glyphs = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];
    for (let i = 0; i < glyphs.length; i++) {
      ctx.fillText(glyphs[i], 14 + i * 42, 36);
    }
    return toTexture(c, 1, 1);
  });
}

export function markDynamic(obj) {
  if (obj) obj.userData.dynamic = true;
  return obj;
}

const _vertexColorMatCache = new Map();

export function mergeStaticMeshes(rootGroup) {
  rootGroup.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(rootGroup.matrixWorld).invert();
  const buckets = new Map();
  const toRemove = [];

  function hasDynamicAncestor(obj) {
    let cur = obj;
    while (cur && cur !== rootGroup) {
      if (cur.userData && cur.userData.dynamic) return true;
      cur = cur.parent;
    }
    return false;
  }

  function getBatchMaterial(origMat) {
    const bKey = origMat.userData && origMat.userData.batchKey;
    if (!bKey) return null;
    if (!_vertexColorMatCache.has(bKey)) {
      _vertexColorMatCache.set(
        bKey,
        createToonMaterial({
          ...origMat.userData.batchSpec,
          color: 0xffffff,
          vertexColors: true,
        })
      );
    }
    return _vertexColorMatCache.get(bKey);
  }

  rootGroup.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || Array.isArray(obj.material)) return;
    if (hasDynamicAncestor(obj)) return;
    if (!obj.geometry || !obj.geometry.attributes || !obj.geometry.attributes.position) return;

    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    const relMat = new THREE.Matrix4().multiplyMatrices(rootInv, obj.matrixWorld);
    g.applyMatrix4(relMat);
    if (!g.attributes.normal) g.computeVertexNormals();

    for (const attrName of Object.keys(g.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv' && attrName !== 'color') {
        g.deleteAttribute(attrName);
      }
    }
    if (!g.attributes.uv) {
      const count = g.attributes.position.count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    const origMat = obj.material;
    const vcMat = getBatchMaterial(origMat);
    const useMat = vcMat || origMat;
    if (vcMat) {
      const count = g.attributes.position.count;
      const cols = new Float32Array(count * 3);
      const c = origMat.color;
      for (let i = 0; i < count; i++) {
        cols[i * 3] = c.r;
        cols[i * 3 + 1] = c.g;
        cols[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    } else if (g.attributes.color) {
      g.deleteAttribute('color');
    }

    const key = `${useMat.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}|${vcMat ? 1 : 0}`;
    if (!buckets.has(key)) {
      buckets.set(key, { mat: useMat, cast: obj.castShadow, recv: obj.receiveShadow, geoms: [] });
    }
    buckets.get(key).geoms.push(g);
    toRemove.push(obj);
  });

  for (const m of toRemove) {
    if (m.parent) m.parent.remove(m);
  }

  for (const bucket of buckets.values()) {
    if (bucket.geoms.length === 0) continue;
    const merged = bucket.geoms.length === 1 ? bucket.geoms[0] : mergeGeometries(bucket.geoms, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, bucket.mat);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = bucket.recv;
    rootGroup.add(mesh);
  }
}

