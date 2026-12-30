import * as THREE from 'three';
import { MAT_GROUPS } from './palette.js';

export const sharedShaderUniforms = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.52, 0.76, 0.38).normalize() },
};

// Shared GLSL snippet for cloud shadow field & underwater caustics so terrain, pools, and water match seamlessly
export const SHARED_ENV_GLSL = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float valueNoise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

// Fast smooth drifting cumulus cloud shadows over the park (synchronized with sky clouds)
float cloudShadowFactor(vec2 xz, float time) {
  vec2 p = xz - vec2(time * 2.8, time * 1.1);
  float w1 = sin(p.x * 0.036 + p.y * 0.014) * cos(p.y * 0.032 - p.x * 0.012);
  float w2 = sin(p.x * 0.019 - p.y * 0.025 + 1.4);
  float density = (w1 * 0.65 + w2 * 0.35) * 0.5 + 0.5;
  float shadowMask = smoothstep(0.64, 0.84, density);
  return mix(1.0, 0.74, shadowMask);
}

// Crisp animated swimming-pool caustics
float waterCausticPattern(vec2 xz, float time) {
  vec2 p = xz * 0.55;
  float a = sin(p.x * 2.1 + time * 1.9 + sin(p.y * 1.7 - time * 1.3));
  float b = sin(p.y * 2.4 - time * 1.6 + cos(p.x * 1.9 + time * 1.1));
  float c = sin((p.x + p.y) * 1.6 + time * 1.4);
  float v = abs(a + b + c * 0.6) * 0.38;
  return pow(clamp(1.0 - v, 0.0, 1.0), 3.2);
}
`;

const MAT_KIND_ID = {
  [MAT_GROUPS.PAINT]: 0.0,
  [MAT_GROUPS.TILE]: 1.0,
  [MAT_GROUPS.SLIDE]: 2.0,
  [MAT_GROUPS.GLASS]: 3.0,
  [MAT_GROUPS.WOOD]: 4.0,
  [MAT_GROUPS.SAND]: 5.0,
  [MAT_GROUPS.ROCK]: 6.0,
  [MAT_GROUPS.FOLIAGE]: 7.0,
  [MAT_GROUPS.METAL]: 8.0,
  [MAT_GROUPS.EMISSIVE]: 9.0,
};

function enhanceAnimeVoxelMaterial(material, group, voxelSize = 0.25) {
  const kind = MAT_KIND_ID[group] ?? 0.0;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedShaderUniforms.uTime;
    shader.uniforms.uSunDir = sharedShaderUniforms.uSunDir;
    shader.uniforms.uVoxelSize = { value: voxelSize };
    shader.uniforms.uMatKind = { value: kind };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vVoxelWPos;
        varying vec3 vVoxelWNorm;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 vxWPos = vec4(transformed, 1.0);
        vec3 vxWNorm = objectNormal;
        #ifdef USE_INSTANCING
          vxWPos = instanceMatrix * vxWPos;
          vxWNorm = mat3(instanceMatrix) * vxWNorm;
        #endif
        vVoxelWPos = (modelMatrix * vxWPos).xyz;
        vVoxelWNorm = normalize(mat3(modelMatrix) * vxWNorm);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uVoxelSize;
        uniform float uMatKind;
        uniform vec3 uSunDir;
        varying vec3 vVoxelWPos;
        varying vec3 vVoxelWNorm;
        ${SHARED_ENV_GLSL}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 cellCoord = floor((vVoxelWPos - vVoxelWNorm * 0.002) / uVoxelSize);
        float cellRand = hash31(cellCoord);
        float jitterAmp = (uMatKind > 4.5 && uMatKind < 7.5) ? 0.055 : 0.028;
        diffuseColor.rgb *= 1.0 + (cellRand - 0.5) * jitterAmp;

        vec3 localUV = fract((vVoxelWPos - vVoxelWNorm * 0.002) / uVoxelSize);
        vec3 edgeMask = step(abs(vVoxelWNorm), vec3(0.5));
        float distEdge = min(
          mix(1.0, min(localUV.x, 1.0 - localUV.x), edgeMask.x),
          min(
            mix(1.0, min(localUV.y, 1.0 - localUV.y), edgeMask.y),
            mix(1.0, min(localUV.z, 1.0 - localUV.z), edgeMask.z)
          )
        );
        if (uMatKind == 1.0) {
          float grout = smoothstep(0.0, 0.075, distEdge);
          diffuseColor.rgb *= mix(0.89, 1.01, grout);
        } else if (uMatKind != 3.0 && uMatKind != 9.0) {
          float softSeam = smoothstep(0.0, 0.045, distEdge);
          diffuseColor.rgb *= mix(0.955, 1.005, softSeam);
        }

        bool insidePark = abs(vVoxelWPos.x) < 168.0 && abs(vVoxelWPos.z) < 118.0;
        if (insidePark && vVoxelWPos.y < -0.22 && uMatKind != 3.0 && uMatKind != 9.0) {
          float caust = waterCausticPattern(vVoxelWPos.xz, uTime);
          float depthFade = clamp((-0.2 - vVoxelWPos.y) * 0.45, 0.25, 1.0);
          diffuseColor.rgb += vec3(0.22, 0.40, 0.44) * caust * depthFade;
        } else if (insidePark && vVoxelWPos.y >= -0.22 && vVoxelWPos.y < 0.06 && (uMatKind == 1.0 || uMatKind == 5.0 || uMatKind == 6.0)) {
          diffuseColor.rgb *= 0.90;
        }`
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        vec3 nW = normalize(vVoxelWNorm);
        vec3 vDir = normalize(cameraPosition - vVoxelWPos);
        float cloudF = cloudShadowFactor(vVoxelWPos.xz, uTime);

        reflectedLight.directDiffuse *= cloudF;

        // Luminous pale-cyan upward water bounce on eaves & slide undersides
        float underBounce = smoothstep(0.15, -0.85, nW.y);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.16, 0.30, 0.35) * underBounce;

        // Crisp sky-facing anime rim highlight separating slides, towers & foliage
        float fres = pow(1.0 - max(dot(nW, vDir), 0.0), 2.8);
        float skyFacing = smoothstep(-0.25, 0.65, nW.y);
        float rimStrength = (uMatKind == 2.0) ? 0.34 : (uMatKind == 7.0 ? 0.22 : 0.18);
        reflectedLight.indirectDiffuse += vec3(0.55, 0.88, 1.0) * fres * skyFacing * rimStrength * cloudF;

        // Sunlit specular pin highlights along glossy wet fiberglass slides & glazed tiles
        if (uMatKind == 2.0 || uMatKind == 1.0 || uMatKind == 8.0) {
          vec3 hVec = normalize(uSunDir + vDir);
          float specPin = pow(max(dot(nW, hVec), 0.0), uMatKind == 2.0 ? 44.0 : 56.0);
          reflectedLight.directDiffuse += vec3(0.65, 0.70, 0.72) * specPin * cloudF;
        }`
      );
  };

  material.customProgramCacheKey = () => `anime_voxel_${group}_${voxelSize}`;
  return material;
}

export function createVoxelMaterialSet(voxelSize = 0.25) {
  const mats = {};

  mats[MAT_GROUPS.PAINT] = enhanceAnimeVoxelMaterial(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAT_GROUPS.PAINT,
    voxelSize
  );

  mats[MAT_GROUPS.TILE] = enhanceAnimeVoxelMaterial(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAT_GROUPS.TILE,
    voxelSize
  );

  mats[MAT_GROUPS.SLIDE] = enhanceAnimeVoxelMaterial(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAT_GROUPS.SLIDE,
    voxelSize
  );

  mats[MAT_GROUPS.GLASS] = new THREE.MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.38,
    emissive: new THREE.Color(0x9be7ff),
    emissiveIntensity: 0.18,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  mats[MAT_GROUPS.WOOD] = enhanceAnimeVoxelMaterial(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAT_GROUPS.WOOD,
    voxelSize
  );

  mats[MAT_GROUPS.SAND] = enhanceAnimeVoxelMaterial(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAT_GROUPS.SAND,
    voxelSize
  );

  mats[MAT_GROUPS.ROCK] = enhanceAnimeVoxelMaterial(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAT_GROUPS.ROCK,
    voxelSize
  );

  mats[MAT_GROUPS.FOLIAGE] = enhanceAnimeVoxelMaterial(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAT_GROUPS.FOLIAGE,
    voxelSize
  );

  mats[MAT_GROUPS.METAL] = enhanceAnimeVoxelMaterial(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    MAT_GROUPS.METAL,
    voxelSize
  );

  mats[MAT_GROUPS.EMISSIVE] = new THREE.MeshBasicMaterial({
    vertexColors: true,
  });

  return mats;
}

export function buildMeshesFromVoxelSpace(voxelSpace, materialSet, options = {}) {
  const {
    castShadow = true,
    receiveShadow = true,
    skipBottomFaces = false,
    computeAO = true,
    name = 'voxel-group',
  } = options;
  const geos = voxelSpace.buildGeometries({ skipBottomFaces, computeAO });
  const group = new THREE.Group();
  group.name = name;

  for (const [matKey, geo] of Object.entries(geos)) {
    const mat = materialSet[matKey] || materialSet[MAT_GROUPS.PAINT];
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `${name}-${matKey}`;
    mesh.castShadow = castShadow && matKey !== MAT_GROUPS.GLASS;
    mesh.receiveShadow = receiveShadow;
    if (matKey === MAT_GROUPS.GLASS) {
      mesh.renderOrder = 3;
    }
    group.add(mesh);
  }
  return group;
}
