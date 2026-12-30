import * as THREE from 'three';
import { PALETTE } from '../scene/constants.js';

export const globalToonUniforms = {
  uTime: { value: 0 },
  uCloudCenter: { value: new THREE.Vector2(18, -14) },
  uCloudDim: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
  uSunStrength: { value: 1.0 },
  uWindStrength: { value: 0.25 },
  uGustFrontX: { value: 18.0 },
  uGustStrength: { value: 0.0 },
  uRainIntensity: { value: 0.6 },
};

let cachedGradientMap = null;

function getAnimeGradientMap() {
  if (cachedGradientMap) return cachedGradientMap;
  const width = 256;
  const data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const u = i / (width - 1);
    // 3-step anime ramp with tiny smooth transitions to prevent staircase aliasing
    let val;
    if (u < 0.36) {
      val = 0.48;
    } else if (u < 0.40) {
      const t = (u - 0.36) / 0.04;
      val = 0.48 + (0.78 - 0.48) * t;
    } else if (u < 0.68) {
      val = 0.78;
    } else if (u < 0.72) {
      const t = (u - 0.68) / 0.04;
      val = 0.78 + (1.0 - 0.78) * t;
    } else {
      val = 1.0;
    }
    const byte = Math.round(val * 255);
    const idx = i * 4;
    data[idx] = byte;
    data[idx + 1] = byte;
    data[idx + 2] = byte;
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradientMap = tex;
  return tex;
}

/**
 * Creates a cel-shaded Japanese anime material with:
 * - 3-band crisp diffuse ramp
 * - Deep cyan shadow tinting (never muddy gray/black)
 * - Global drifting cloud shadow attenuation
 * - Optional rain-wet sheen + warm sunlit rim highlight
 */
export function createAnimeMaterial(options = {}) {
  const {
    color = 0xffffff,
    map = null,
    emissive = 0x000000,
    emissiveIntensity = 1.0,
    emissiveMap = null,
    transparent = false,
    opacity = 1.0,
    side = THREE.FrontSide,
    alphaTest = 0,
    depthWrite = true,
    wetness = 0.18,
    rimStrength = 0.18,
    shadowCyan = 0.28,
    cloudAffect = 1.0,
    vertexColors = false,
    polygonOffset = false,
    polygonOffsetFactor = 0,
    polygonOffsetUnits = 0,
  } = options;

  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    emissive,
    emissiveIntensity,
    emissiveMap,
    gradientMap: getAnimeGradientMap(),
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

  mat.userData.wetness = wetness;
  mat.userData.rimStrength = rimStrength;
  mat.userData.shadowCyan = shadowCyan;
  mat.userData.cloudAffect = cloudAffect;

  mat.customProgramCacheKey = () => 'anime-toon-v1';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = globalToonUniforms.uTime;
    shader.uniforms.uCloudCenter = globalToonUniforms.uCloudCenter;
    shader.uniforms.uCloudDim = globalToonUniforms.uCloudDim;
    shader.uniforms.uSunDir = globalToonUniforms.uSunDir;
    shader.uniforms.uSunStrength = globalToonUniforms.uSunStrength;
    shader.uniforms.uWetness = { value: wetness };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uShadowCyan = { value: shadowCyan };
    shader.uniforms.uCloudAffect = { value: cloudAffect };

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
        vec4 animeWp = vec4( transformed, 1.0 );
        vec3 animeWn = objectNormal;
        #ifdef USE_INSTANCING
          animeWp = instanceMatrix * animeWp;
          animeWn = mat3( instanceMatrix ) * animeWn;
        #endif
        animeWp = modelMatrix * animeWp;
        animeWn = normalize( mat3( modelMatrix ) * animeWn );
        vAnimeWorldPos = animeWp.xyz;
        vAnimeWorldNormal = animeWn;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uCloudCenter;
        uniform float uCloudDim;
        uniform vec3 uSunDir;
        uniform float uSunStrength;
        uniform float uWetness;
        uniform float uRimStrength;
        uniform float uShadowCyan;
        uniform float uCloudAffect;
        varying vec3 vAnimeWorldPos;
        varying vec3 vAnimeWorldNormal;`
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        `
        // Moving cloud shadow field across the diorama
        float cloudDist = length((vAnimeWorldPos.xz - uCloudCenter) * vec2(0.85, 1.15));
        float cloudPatch = 1.0 - smoothstep(4.5, 13.5, cloudDist);
        float cloudAtten = 1.0 - uCloudDim * cloudPatch * 0.44 * uCloudAffect;

        // Direct light softened by passing cloud shadow
        vec3 directLit = reflectedLight.directDiffuse * cloudAtten;
        vec3 indirectLit = reflectedLight.indirectDiffuse * mix(1.0, 0.88, uCloudDim * cloudPatch * uCloudAffect);

        // Deep cyan-teal shadow tint (Section 8.2 & 9.2)
        float directLum = dot(directLit, vec3(0.299, 0.587, 0.114));
        float shadowAmt = 1.0 - smoothstep(0.02, 0.24, directLum);
        vec3 cyanTint = vec3(0.20, 0.44, 0.54) * diffuseColor.rgb;
        indirectLit = mix(indirectLit, mix(indirectLit, cyanTint * 1.35, 0.55), shadowAmt * uShadowCyan);

        // Wetness specular & warm-gold sunward anime rim
        vec3 viewDirW = normalize(cameraPosition - vAnimeWorldPos);
        vec3 nW = normalize(vAnimeWorldNormal);
        vec3 halfVec = normalize(uSunDir + viewDirW);
        float ndh = max(0.0, dot(nW, halfVec));
        float wetSpec = smoothstep(0.92, 0.96, ndh) * uWetness * cloudAtten * uSunStrength;
        // Subtle puddle sheen on upward wet surfaces
        float upWet = smoothstep(0.65, 0.95, nW.y) * smoothstep(0.55, 0.85, pow(max(0.0, dot(reflect(-viewDirW, nW), uSunDir)), 3.0));
        wetSpec += upWet * uWetness * 0.32 * cloudAtten * uSunStrength;

        float fresnel = 1.0 - max(0.0, dot(nW, viewDirW));
        float sunFacing = clamp(dot(nW, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
        float rim = smoothstep(0.68, 0.86, fresnel) * sunFacing * uRimStrength * cloudAtten * uSunStrength;

        vec3 warmHighlight = vec3(1.0, 0.94, 0.78) * (wetSpec * 0.42 + rim * 0.32);
        vec3 outgoingLight = directLit + indirectLit + warmHighlight + totalEmissiveRadiance;
        `
      );
  };

  return mat;
}

const outlineMaterialCache = new Map();

export function getOutlineMaterial(color = PALETTE.OUTLINE_INK, opacity = 0.75) {
  const key = `${color}-${opacity}`;
  if (outlineMaterialCache.has(key)) return outlineMaterialCache.get(key);
  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.BackSide,
    transparent: opacity < 1,
    opacity,
  });
  outlineMaterialCache.set(key, mat);
  return mat;
}

const hullOutlineCache = new Map();

/**
 * Adds a slender anime ink outline child mesh (inverted hull along vertex normals).
 */
export function addOutline(mesh, thickness = 0.016, color = PALETTE.OUTLINE_INK, opacity = 0.72) {
  if (!mesh || !mesh.geometry) return null;
  const key = `${thickness.toFixed(4)}-${color}-${opacity.toFixed(2)}`;
  let mat = hullOutlineCache.get(key);
  if (!mat) {
    mat = new THREE.ShaderMaterial({
      uniforms: {
        uThickness: { value: thickness },
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
      },
      vertexShader: `
        uniform float uThickness;
        void main() {
          vec3 displaced = position + normal * uThickness;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        void main() {
          gl_FragColor = vec4(uColor, uOpacity);
        }
      `,
      side: THREE.BackSide,
      transparent: opacity < 1,
      depthWrite: true,
    });
    hullOutlineCache.set(key, mat);
  }
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.name = `${mesh.name || 'mesh'}_outline`;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.raycast = () => {};
  mesh.add(outline);
  return outline;
}

/**
 * Generates smooth vertex normals on a copy of BufferGeometry if sharp box edges would split outline hulls.
 */
export function createSmoothOutline(mesh, thickness = 0.015, color = PALETTE.OUTLINE_INK, opacity = 0.65) {
  if (!mesh || !mesh.geometry) return null;
  // Scale slightly from local center for sharp-edged boxes/cylinders to prevent cracked outline corners
  const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial(color, opacity));
  mesh.geometry.computeBoundingBox();
  const bb = mesh.geometry.boundingBox;
  const size = new THREE.Vector3();
  bb.getSize(size);
  const sx = size.x > 0.001 ? (size.x + thickness * 2) / size.x : 1.02;
  const sy = size.y > 0.001 ? (size.y + thickness * 2) / size.y : 1.02;
  const sz = size.z > 0.001 ? (size.z + thickness * 2) / size.z : 1.02;
  const center = new THREE.Vector3();
  bb.getCenter(center);
  outline.position.copy(center).multiplyScalar(1 - 1);
  outline.scale.set(sx, sy, sz);
  // Compensate offset center after scaling
  outline.position.set(
    center.x * (1 - sx),
    center.y * (1 - sy),
    center.z * (1 - sz)
  );
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.raycast = () => {};
  mesh.add(outline);
  return outline;
}
