import * as THREE from 'three';
import { PALETTE, SHARED_UNIFORMS } from '../config.js';

// Soft-edged 4-band anime cel gradient map for high-key low-contrast Japanese watercolor/anime look
function createCelGradientTexture() {
  const width = 16;
  const data = new Uint8Array(width * 4);
  // 4 luminous bands: deep-shadow lift (145) -> mid-shadow (188) -> lit base (234) -> bright sunlit (255)
  const values = [
    146, 146, 146, 152,
    190, 190, 190, 196,
    236, 236, 236, 240,
    255, 255, 255, 255,
  ];
  for (let i = 0; i < width; i++) {
    const v = values[i];
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export const CEL_GRADIENT_MAP = createCelGradientTexture();

const ANIME_GLSL_HELPERS = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uShadowTint;
uniform vec3 uRimColor;
uniform vec3 uSkyColor;
uniform float uWetness;
uniform float uRimStrength;
uniform float uCausticsStrength;
uniform float uShadowLift;
uniform float uAerialFade;
uniform float uSubmergeTint;
varying vec3 vAnimeWorldPos;
varying vec3 vAnimeWorldNormal;

float animeCloudShadow(vec2 xz, float t) {
  float cx = xz.x * 0.085 - t * 0.26;
  float cz = xz.y * 0.075 + t * 0.14;
  float softDrift = 0.5 + 0.5 * sin(cx + sin(cz * 1.3) * 0.7);
  float ambientCloud = smoothstep(0.68, 0.96, softDrift) * 0.22;

  float cycleT = mod(t, 64.0);
  float passStart = 48.2;
  float passEnd = 54.6;
  float passShadow = 0.0;
  if (cycleT >= passStart && cycleT <= passEnd) {
    float u = (cycleT - passStart) / (passEnd - passStart);
    float front = mix(16.0, -16.0, u);
    float diag = xz.x * 0.75 - xz.y * 0.66;
    float d = diag - front;
    float band = exp(-(d * d) / 78.0);
    float env = sin(u * 3.14159265);
    passShadow = band * env * 0.78;
  }
  return clamp(ambientCloud + passShadow, 0.0, 0.88);
}

float animeCaustics(vec3 wp, float t) {
  vec2 p = wp.xz * 0.95 + vec2(wp.y * 0.35, -wp.y * 0.22);
  float a = sin(p.x * 2.1 + t * 1.35 + sin(p.y * 1.7 - t * 0.95));
  float b = sin(p.y * 2.4 - t * 1.18 + cos(p.x * 1.9 + t * 0.82));
  float c = sin((p.x + p.y) * 1.6 + t * 1.05);
  float web = 1.0 - abs(a + b * 0.7 + c * 0.4) * 0.52;
  return smoothstep(0.62, 0.93, web);
}
`;

/**
 * Create a three-render-two (三渲二) Japanese anime cel material with:
 * - High-key low-contrast watercolor cel bands
 * - Deep sea-teal shadow tinting
 * - Drifting world-space cloud shadows
 * - Rain-wet sky sheen & warm brassy-gold rim highlights
 * - Optional shimmering water caustics on ceilings & undersides
 * - Optional underwater teal depth attenuation below Y = 0
 */
export function createAnimeMaterial(options = {}) {
  const {
    color = 0xffffff,
    map = null,
    emissive = 0x000000,
    emissiveMap = null,
    emissiveIntensity = 1.0,
    wetness = 0.18,
    rimStrength = 0.22,
    caustics = 0.0,
    shadowLift = 0.28,
    aerialFade = 0.0,
    submergeTint = 0.0,
    transparent = false,
    opacity = 1.0,
    side = THREE.FrontSide,
    alphaTest = 0.0,
    depthWrite = true,
    vertexColors = false,
    polygonOffset = false,
    polygonOffsetFactor = 0,
    polygonOffsetUnits = 0,
  } = options;

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    emissive,
    emissiveMap,
    emissiveIntensity,
    gradientMap: CEL_GRADIENT_MAP,
    transparent,
    opacity,
    side,
    alphaTest,
    depthWrite,
    vertexColors,
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
  });

  const localUniforms = {
    uWetness: { value: wetness },
    uRimStrength: { value: rimStrength },
    uCausticsStrength: { value: caustics },
    uShadowLift: { value: shadowLift },
    uAerialFade: { value: aerialFade },
    uSubmergeTint: { value: submergeTint },
  };
  mat.userData.animeUniforms = localUniforms;

  mat.customProgramCacheKey = () => 'anime-cel-v1';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = SHARED_UNIFORMS.uTime;
    shader.uniforms.uSunDir = SHARED_UNIFORMS.uSunDir;
    shader.uniforms.uShadowTint = SHARED_UNIFORMS.uShadowTint;
    shader.uniforms.uRimColor = SHARED_UNIFORMS.uRimColor;
    shader.uniforms.uSkyColor = SHARED_UNIFORMS.uSkyColor;
    shader.uniforms.uWetness = localUniforms.uWetness;
    shader.uniforms.uRimStrength = localUniforms.uRimStrength;
    shader.uniforms.uCausticsStrength = localUniforms.uCausticsStrength;
    shader.uniforms.uShadowLift = localUniforms.uShadowLift;
    shader.uniforms.uAerialFade = localUniforms.uAerialFade;
    shader.uniforms.uSubmergeTint = localUniforms.uSubmergeTint;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vAnimeWorldPos;
        varying vec3 vAnimeWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 animeLocalPos = vec4( transformed, 1.0 );
        vec3 animeLocalNorm = objectNormal;
        #ifdef USE_INSTANCING
          animeLocalPos = instanceMatrix * animeLocalPos;
          animeLocalNorm = mat3( instanceMatrix ) * animeLocalNorm;
        #endif
        vec4 animeWp = modelMatrix * animeLocalPos;
        vAnimeWorldPos = animeWp.xyz;
        vAnimeWorldNormal = normalize( mat3( modelMatrix ) * animeLocalNorm );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${ANIME_GLSL_HELPERS}`)
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        float animeCloud = animeCloudShadow(vAnimeWorldPos.xz, uTime);
        float sunClear = 1.0 - animeCloud * 0.72;

        // Modulate direct sun with drifting cloud veil
        reflectedLight.directDiffuse *= sunClear;

        // Measure total illumination to apply high-key sea-teal shadow tinting
        float dirLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
        float shadowFactor = 1.0 - smoothstep(0.08, 0.42, dirLum);

        // Luminous deep-teal shadow shift (watercolor anime low-contrast clarity)
        vec3 tealShade = diffuseColor.rgb * mix(vec3(1.0), uShadowTint * 1.38, 0.42);
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, max(reflectedLight.indirectDiffuse, tealShade * (0.45 + uShadowLift * 0.35)), shadowFactor * 0.65);

        vec3 N = normalize(vAnimeWorldNormal);
        vec3 V = normalize(cameraPosition - vAnimeWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float ndh = clamp(dot(N, H), 0.0, 1.0);
        float ndl = dot(N, L);

        // Rain-wet surface sky sheen + crisp warm-gold wet highlight
        if (uWetness > 0.001) {
          float fresnel = pow(1.0 - ndv, 3.0);
          float upFace = smoothstep(0.25, 0.92, N.y);
          float wetBand = smoothstep(0.84, 0.95, ndh) * step(0.05, ndl) * sunClear;
          vec3 skySheen = uSkyColor * (0.14 + 0.34 * fresnel) * uWetness * (0.45 + 0.55 * upFace) * (0.65 + 0.35 * sunClear);
          vec3 goldSpec = uRimColor * wetBand * uWetness * 0.58;
          reflectedLight.directDiffuse += skySheen + goldSpec;
        }

        // Crisp anime golden sunlit rim light
        if (uRimStrength > 0.001) {
          float rim = smoothstep(0.56, 0.88, 1.0 - ndv) * smoothstep(-0.15, 0.45, ndl);
          reflectedLight.directDiffuse += uRimColor * rim * uRimStrength * sunClear * 0.48;
        }

        // Shimmering water caustics projected onto warehouse ceiling & boat undersides
        if (uCausticsStrength > 0.001) {
          float caust = animeCaustics(vAnimeWorldPos, uTime);
          float downFacing = (1.0 - smoothstep(-0.65, 0.15, N.y)) * 0.75 + 0.25;
          vec3 caustColor = mix(vec3(0.58, 0.94, 0.95), uRimColor, 0.38);
          reflectedLight.directDiffuse += caustColor * caust * uCausticsStrength * downFacing * (0.28 + 0.72 * sunClear);
        }

        // Underwater sea-glass tint for submerged seawalls / seabed / props below Y = 0
        if (uSubmergeTint > 0.001 && vAnimeWorldPos.y < 0.05) {
          float subD = 1.0 - smoothstep(-0.65, 0.05, vAnimeWorldPos.y);
          float caustSub = animeCaustics(vAnimeWorldPos * 1.15, uTime * 1.1);
          vec3 underCol = mix(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.17, 0.53, 0.62) * diffuseColor.rgb * 1.45, subD * 0.52 * uSubmergeTint);
          underCol += vec3(0.45, 0.90, 0.90) * caustSub * subD * 0.16 * sunClear * uSubmergeTint;
          reflectedLight.directDiffuse = underCol * 0.55;
          reflectedLight.indirectDiffuse = underCol * 0.45;
        }

        // Optional aerial perspective mist fade for distant elements
        if (uAerialFade > 0.001) {
          float distCam = length(cameraPosition - vAnimeWorldPos);
          float haze = smoothstep(26.0, 95.0, distCam) * uAerialFade;
          vec3 hazeCol = vec3(0.87, 0.95, 0.96);
          reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse, hazeCol * 0.5, haze);
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, hazeCol * 0.5, haze);
        }
        `
      );
  };

  return mat;
}

/**
 * Shared screen-space-clamped inverted-hull anime outline material factory.
 * Expands slightly along vertex normal, clamped by camera distance so ink lines stay crisp
 * and razor-thin at both diorama overview and teacup close-up!
 */
const outlineMaterialCache = new Map();

export function getOutlineMaterial(thickness = 0.016, colorHex = PALETTE.inkOutline) {
  const key = `${thickness.toFixed(4)}_${colorHex}`;
  if (outlineMaterialCache.has(key)) return outlineMaterialCache.get(key);

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: true,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uThickness: { value: thickness },
    },
    vertexShader: /* glsl */ `
      uniform float uThickness;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float dist = length(cameraPosition - worldPos.xyz);
        // Adaptive thin anime line: scales gently with distance, clamped so close-ups stay razor fine
        float adaptive = uThickness * clamp(dist * 0.068, 0.24, 1.85);
        vec3 displaced = position + normalize(normal) * adaptive;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
  });
  outlineMaterialCache.set(key, mat);
  return mat;
}

/**
 * Adds a thin inverted-hull outline child mesh (ideal for curved/organic/boat silhouettes).
 */
export function addHullOutline(mesh, thickness = 0.015, colorHex = PALETTE.inkOutline) {
  const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial(thickness, colorHex));
  outline.name = `${mesh.name || 'mesh'}_outline`;
  outline.renderOrder = -1;
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return outline;
}

const edgeLineMatCache = new Map();
export function getEdgeLineMaterial(colorHex = PALETTE.inkOutline, opacity = 0.62) {
  const key = `${colorHex}_${opacity.toFixed(2)}`;
  if (edgeLineMatCache.has(key)) return edgeLineMatCache.get(key);
  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: opacity < 0.99,
    opacity,
    depthWrite: false,
  });
  edgeLineMatCache.set(key, mat);
  return mat;
}

/**
 * Adds crisp architectural anime ink crease lines via EdgesGeometry.
 */
export function addEdgeOutline(mesh, thresholdAngle = 30, colorHex = PALETTE.inkOutline, opacity = 0.62) {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const line = new THREE.LineSegments(edges, getEdgeLineMaterial(colorHex, opacity));
  line.name = `${mesh.name || 'mesh'}_edges`;
  line.renderOrder = 1;
  mesh.add(line);
  return line;
}

/**
 * Crystal-clear anime glass shader for cockpit windows, waiting room glass, and clear umbrella.
 * Keeps objects behind the glass 100% legible while painting subtle pale cyan-white diagonal sheen streaks.
 */
export function createAnimeGlassMaterial({
  tint = 0xdff6f8,
  opacity = 0.22,
  streakOpacity = 0.24,
  side = THREE.DoubleSide,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side,
    uniforms: {
      uTint: { value: new THREE.Color(tint) },
      uBaseOpacity: { value: opacity },
      uStreakOpacity: { value: streakOpacity },
      uTime: SHARED_UNIFORMS.uTime,
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTint;
      uniform float uBaseOpacity;
      uniform float uStreakOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - abs(dot(N, V)), 2.5);

        // Crisp anime diagonal gloss streaks
        float diag = vUv.x * 1.15 + vUv.y * 0.85;
        float s1 = smoothstep(0.46, 0.48, diag) * (1.0 - smoothstep(0.55, 0.57, diag));
        float s2 = smoothstep(0.60, 0.615, diag) * (1.0 - smoothstep(0.64, 0.655, diag));
        float streak = (s1 * 0.8 + s2 * 0.55) * uStreakOpacity;

        // Subtle fine rain bead glints on glass
        vec2 gUv = vUv * vec2(18.0, 14.0);
        vec2 cell = floor(gUv);
        vec2 f = fract(gUv);
        float h = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.5453);
        float dropY = fract(h + uTime * (0.04 + 0.03 * h));
        float bead = (1.0 - smoothstep(0.05, 0.16, length(f - vec2(0.5, dropY)))) * step(0.62, h);

        vec3 col = mix(uTint, vec3(1.0, 0.99, 0.95), clamp(fresnel * 0.7 + streak + bead * 0.8, 0.0, 1.0));
        float alpha = clamp(uBaseOpacity + fresnel * 0.24 + streak + bead * 0.28, 0.0, 0.72);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
