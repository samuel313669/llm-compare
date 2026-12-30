import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE } from './config.js';

/**
 * Shared reactive anime lighting uniforms updated every simulation tick.
 */
export const TOON_UNIFORMS = {
  uSunDir: { value: new THREE.Vector3(-0.58, 0.56, -0.59).normalize() },
  uTime: { value: 0 },
  uCloudCenter: { value: new THREE.Vector2(-30, -30) },
  uCloudRadius: { value: 11.5 },
  uCloudStrength: { value: 0.0 },
  uShadowTint: { value: new THREE.Color(0x4e4d88) },
  uRimColor: { value: new THREE.Color(0xffdba0) },
  uOrreryPos: { value: new THREE.Vector3(-7.6, 2.75, -4.6) },
  uOrreryGlow: { value: 1.0 },
  uWaterCausticsIntensity: { value: 0.45 },
};

// Shared 4-band crisp anime cel-shading gradient map
let _gradientMap4 = null;
let _gradientMap3 = null;

function buildGradientTexture(stops) {
  const data = new Uint8Array(stops.length * 4);
  for (let i = 0; i < stops.length; i++) {
    const v = stops[i];
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, stops.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function getGradientMap(bands = 4) {
  if (bands === 3) {
    if (!_gradientMap3) _gradientMap3 = buildGradientTexture([88, 178, 255]);
    return _gradientMap3;
  }
  if (!_gradientMap4) _gradientMap4 = buildGradientTexture([72, 146, 212, 255]);
  return _gradientMap4;
}

/**
 * Create a unified Japanese anime cel-shaded material with:
 * - Stepped toon bands + cool blue-violet shadow tint
 * - Warm golden sunset rim lighting
 * - Optional crisp cel specular gleam (brass, glazed roof tile, polished engawa)
 * - Optional backlit translucency (leaves, petals, shoji)
 * - World-space passing cloud shadow sweep & optional dappled komorebi light
 * - Subtle interior celestial glow bounce near the Orrery
 */
export function createToonMaterial(options = {}) {
  const {
    color = 0xffffff,
    map = null,
    emissive = 0x000000,
    emissiveIntensity = 0.0,
    emissiveMap = null,
    transparent = false,
    opacity = 1.0,
    alphaTest = 0.0,
    side = THREE.FrontSide,
    depthWrite = true,
    vertexColors = false,
    bands = 4,
    rimStrength = 0.28,
    specStrength = 0.0,
    specThreshold = 0.92,
    translucency = 0.0,
    komorebi = 0.0,
    causticsReceive = 0.0,
    orreryBounce = 0.0,
    shadowTintStrength = 0.42,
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
    transparent,
    opacity,
    alphaTest,
    side,
    depthWrite,
    vertexColors,
    gradientMap: getGradientMap(bands),
    polygonOffset,
    polygonOffsetFactor,
    polygonOffsetUnits,
  });

  const localUniforms = {
    uRimStrength: { value: rimStrength },
    uSpecStrength: { value: specStrength },
    uSpecThreshold: { value: specThreshold },
    uTranslucency: { value: translucency },
    uKomorebi: { value: komorebi },
    uCausticsReceive: { value: causticsReceive },
    uOrreryBounce: { value: orreryBounce },
    uShadowTintStrength: { value: shadowTintStrength },
  };

  mat.userData.toonUniforms = localUniforms;

  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, TOON_UNIFORMS, localUniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vToonWorldPos;
        varying vec3 vToonWorldNormal;
        `
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 toonWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          toonWp = instanceMatrix * toonWp;
        #endif
        toonWp = modelMatrix * toonWp;
        vToonWorldPos = toonWp.xyz;

        vec3 toonWn = objectNormal;
        #ifdef USE_INSTANCING
          toonWn = mat3( instanceMatrix ) * toonWn;
        #endif
        vToonWorldNormal = normalize( mat3( modelMatrix ) * toonWn );
        `
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform float uTime;
        uniform vec2 uCloudCenter;
        uniform float uCloudRadius;
        uniform float uCloudStrength;
        uniform vec3 uShadowTint;
        uniform vec3 uRimColor;
        uniform vec3 uOrreryPos;
        uniform float uOrreryGlow;
        uniform float uWaterCausticsIntensity;

        uniform float uRimStrength;
        uniform float uSpecStrength;
        uniform float uSpecThreshold;
        uniform float uTranslucency;
        uniform float uKomorebi;
        uniform float uCausticsReceive;
        uniform float uOrreryBounce;
        uniform float uShadowTintStrength;

        varying vec3 vToonWorldPos;
        varying vec3 vToonWorldNormal;

        float toonHash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }
        `
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        `
        vec3 nW = normalize( vToonWorldNormal );
        if ( !gl_FrontFacing ) nW = -nW;
        vec3 vW = normalize( cameraPosition - vToonWorldPos );

        // Cloud shadow ellipse sweeping smoothly across the diorama
        vec2 cDelta = (vToonWorldPos.xz - uCloudCenter) / vec2(uCloudRadius * 1.25, uCloudRadius * 0.88);
        float cDist = length(cDelta);
        float cloudCover = (1.0 - smoothstep(0.42, 1.08, cDist)) * uCloudStrength;
        float sunVis = 1.0 - cloudCover * 0.72;

        // Dappled tree sunlight (komorebi) on courtyard / engawa / tatami
        float komoFactor = 1.0;
        if (uKomorebi > 0.001) {
          vec2 kp = vToonWorldPos.xz * 0.75 + vec2(sin(uTime * 0.45) * 0.12, cos(uTime * 0.37) * 0.12);
          float d1 = sin(kp.x * 2.3 + sin(kp.y * 1.9)) * cos(kp.y * 2.1 - cos(kp.x * 1.7));
          float d2 = sin(kp.x * 4.7 - kp.y * 3.9 + uTime * 0.35);
          float dapple = smoothstep(-0.15, 0.35, d1 * 0.7 + d2 * 0.3);
          komoFactor = mix(1.0, mix(0.80, 1.07, dapple), uKomorebi * sunVis);
        }

        // Cool blue-violet anime shadow tinting on shaded / occluded regions
        float directLum = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
        float litAmount = clamp(directLum * 1.35 * sunVis, 0.0, 1.0);
        float shadeWeight = (1.0 - litAmount) * uShadowTintStrength;
        vec3 directTinted = reflectedLight.directDiffuse * sunVis * komoFactor;
        vec3 indirectTinted = mix(reflectedLight.indirectDiffuse, reflectedLight.indirectDiffuse * uShadowTint * 1.35, shadeWeight);

        // Warm golden Fresnel rim highlight on sunlit edges
        float ndotv = clamp(dot(nW, vW), 0.0, 1.0);
        float sunFacing = smoothstep(-0.25, 0.55, dot(nW, uSunDir));
        float rimBand = smoothstep(0.56, 0.74, 1.0 - ndotv) * sunFacing * sunVis * uRimStrength;
        vec3 rimAdd = uRimColor * rimBand * 0.55;

        // Crisp anime cel specular highlight
        vec3 specAdd = vec3(0.0);
        if (uSpecStrength > 0.001) {
          vec3 halfV = normalize(uSunDir + vW);
          float ndoth = max(dot(nW, halfV), 0.0);
          float specStep = smoothstep(uSpecThreshold - 0.015, uSpecThreshold + 0.015, ndoth);
          specAdd = uRimColor * specStep * uSpecStrength * sunVis;
        }

        // Backlit autumn leaf / petal / shoji glow
        vec3 transAdd = vec3(0.0);
        if (uTranslucency > 0.001) {
          float backLight = pow(clamp(dot(vW, -uSunDir), 0.0, 1.0), 2.5);
          float thinRim = smoothstep(0.15, 0.9, backLight + (1.0 - ndotv) * 0.35);
          transAdd = diffuseColor.rgb * vec3(1.25, 0.72, 0.32) * thinRim * uTranslucency * sunVis;
        }

        // Subtle stylized water caustics reflected onto tart wall, veranda & atelier ceiling
        vec3 causticAdd = vec3(0.0);
        if (uCausticsReceive > 0.001) {
          vec2 cp = vToonWorldPos.xz * 1.1 + vec2(vToonWorldPos.y * 0.45, -vToonWorldPos.y * 0.35);
          float c1 = sin(cp.x * 2.8 + uTime * 1.45) * cos(cp.y * 3.1 - uTime * 1.18);
          float c2 = sin((cp.x + cp.y) * 2.4 - uTime * 1.6);
          float ribbon = smoothstep(0.56, 0.66, c1 * 0.55 + c2 * 0.45);
          causticAdd = vec3(0.55, 0.88, 1.0) * ribbon * uCausticsReceive * uWaterCausticsIntensity * sunVis;
        }

        // Soft cool-blue & pale-gold bounce light from the Orrery inside the studio
        vec3 orreryAdd = vec3(0.0);
        if (uOrreryBounce > 0.001) {
          float od = length(vToonWorldPos - uOrreryPos);
          float atten = 1.0 / (1.0 + od * od * 0.22);
          float roomBoost = 1.0 + cloudCover * 0.55;
          vec3 celTint = mix(vec3(0.36, 0.78, 1.0), vec3(1.0, 0.86, 0.52), 0.28 + 0.22 * sin(uTime * 0.9 + od));
          orreryAdd = diffuseColor.rgb * celTint * atten * uOrreryBounce * uOrreryGlow * roomBoost * 0.82;
        }

        vec3 outgoingLight = directTinted + indirectTinted + totalEmissiveRadiance + rimAdd + specAdd + transAdd + causticAdd + orreryAdd;
        `
      );
  };

  mat.customProgramCacheKey = () => 'anime-cel-toon-v1';
  return mat;
}

// Shared inverted-hull anime ink outline material factory (cached by thickness & color)
const _outlineMatCache = new Map();

export function getOutlineMaterial(thickness = 0.022, color = PALETTE.inkOutline) {
  const key = `${thickness.toFixed(4)}_${color}`;
  if (_outlineMatCache.has(key)) return _outlineMatCache.get(key);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(color) },
    },
    vertexShader: `
      uniform float uThickness;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.5, -mvPos.z);
        // Gently scale line thickness with distance so outlines stay crisp & delicate near and far
        float scaledThickness = uThickness * clamp(dist * 0.058, 0.38, 1.75);
        vec3 extruded = position + normalize(normal) * scaledThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: true,
  });

  _outlineMatCache.set(key, mat);
  return mat;
}

/**
 * Attach a crisp, delicate anime inverted-hull outline child to a mesh.
 */
export function addOutline(mesh, thickness = 0.022, color = PALETTE.inkOutline) {
  if (!mesh || !mesh.geometry) return mesh;
  const outline = new THREE.Mesh(mesh.geometry, getOutlineMaterial(thickness, color));
  outline.name = `${mesh.name || 'mesh'}_outline`;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.renderOrder = -1;
  mesh.add(outline);
  return mesh;
}

/**
 * Helper to create a cel-shaded mesh with shadow flags & optional anime outline.
 */
export function createToonMesh(geometry, material, opts = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = opts.castShadow !== undefined ? opts.castShadow : true;
  mesh.receiveShadow = opts.receiveShadow !== undefined ? opts.receiveShadow : true;
  if (opts.name) mesh.name = opts.name;
  if (opts.outline) {
    const t = typeof opts.outline === 'number' ? opts.outline : 0.02;
    addOutline(mesh, t, opts.outlineColor || PALETTE.inkOutline);
  }
  return mesh;
}

function normalizeForMerge(geo) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  // Strip unused attributes so all geometries in a material bucket match strictly
  const keep = ['position', 'normal', 'uv', 'color'];
  for (const attr of Object.keys(g.attributes)) {
    if (!keep.includes(attr)) g.deleteAttribute(attr);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/**
 * Merge static meshes sharing identical material & attribute layouts inside a local pivot
 * (e.g., an individual swaying flower bouquet so 80 petals become 3 draw calls!).
 */
export function mergeLocalGroup(group) {
  group.updateMatrixWorld(true);
  const invRoot = group.matrixWorld.clone().invert();
  const buckets = new Map();
  const toRemove = [];

  group.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return;
    if (!obj.geometry || !obj.material || Array.isArray(obj.material)) return;
    if (obj.userData && obj.userData._isDynamic) return;
    const hasUV = !!obj.geometry.attributes.uv;
    const hasCol = !!obj.geometry.attributes.color;
    const key = `${obj.material.uuid}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}_${obj.renderOrder}_${hasUV ? 1 : 0}_${hasCol ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: obj.material,
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
        renderOrder: obj.renderOrder,
        geos: [],
        meshes: [],
      };
      buckets.set(key, bucket);
    }
    const localMat = invRoot.clone().multiply(obj.matrixWorld);
    const g = normalizeForMerge(obj.geometry);
    g.applyMatrix4(localMat);
    bucket.geos.push(g);
    bucket.meshes.push(obj);
  });

  for (const b of buckets.values()) {
    if (b.geos.length < 2) {
      b.geos.forEach((g) => g.dispose());
      continue;
    }
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.renderOrder = b.renderOrder;
    group.add(mesh);
    toRemove.push(...b.meshes);
  }
  for (const m of toRemove) {
    if (m.parent) m.parent.remove(m);
  }
}

/**
 * Batch all static meshes in the scene into shared per-material buffers while leaving
 * every object in `dynamicNodes` (and their descendants) completely untouched.
 */
export function optimizeStaticScene(scene, dynamicNodes = []) {
  for (const node of dynamicNodes) {
    if (!node) continue;
    node.traverse((child) => {
      child.userData._isDynamic = true;
    });
  }

  scene.updateMatrixWorld(true);
  const buckets = new Map();
  const toRemove = [];

  scene.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return;
    if (!obj.geometry || !obj.material || Array.isArray(obj.material)) return;
    if (obj.userData && obj.userData._isDynamic) return;
    // Skip transparent custom shaders / overlays so draw sorting stays exact
    if (obj.material.transparent) return;

    const hasUV = !!obj.geometry.attributes.uv;
    const hasCol = !!obj.geometry.attributes.color;
    const key = `${obj.material.uuid}_${obj.castShadow ? 1 : 0}_${obj.receiveShadow ? 1 : 0}_${obj.renderOrder}_${hasUV ? 1 : 0}_${hasCol ? 1 : 0}`;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: obj.material,
        castShadow: obj.castShadow,
        receiveShadow: obj.receiveShadow,
        renderOrder: obj.renderOrder,
        geos: [],
        meshes: [],
      };
      buckets.set(key, bucket);
    }
    const g = normalizeForMerge(obj.geometry);
    g.applyMatrix4(obj.matrixWorld);
    bucket.geos.push(g);
    bucket.meshes.push(obj);
  });

  const batchRoot = new THREE.Group();
  batchRoot.name = 'staticMergedBatches';
  for (const b of buckets.values()) {
    if (b.geos.length < 2) {
      b.geos.forEach((g) => g.dispose());
      continue;
    }
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.material);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.renderOrder = b.renderOrder;
    batchRoot.add(mesh);
    toRemove.push(...b.meshes);
  }

  const removeSet = new Set(toRemove);
  for (const m of toRemove) {
    for (const child of [...m.children]) {
      if (!removeSet.has(child)) {
        scene.attach(child);
      }
    }
    if (m.parent) m.parent.remove(m);
  }
  scene.add(batchRoot);
}

