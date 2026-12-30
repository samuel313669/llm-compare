import * as THREE from '../vendor/three.module.min.js';

/**
 * Shared global uniforms updated deterministically every frame by worldDirector.
 */
export const globalUniforms = {
  uTime: { value: 0.0 },
  uSunDir: { value: new THREE.Vector3(0.48, 0.74, -0.47).normalize() },
  uCloudCenter: { value: new THREE.Vector2(40.0, -40.0) },
  uCloudStrength: { value: 0.0 },
  uDayDarken: { value: 0.0 },
  uRainIntensity: { value: 0.48 },
  uGustFront: { value: -30.0 },
  uGustStrength: { value: 0.0 },
  uBoatWake: { value: new THREE.Vector4(0.4, -6.8, 0.0, 0.0) }, // x, z, yaw, speed
};

let sharedToonGradient = null;

export function getAnimeGradientMap() {
  if (sharedToonGradient) return sharedToonGradient;
  // 4-band soft high-key anime cel ramp
  const data = new Uint8Array([
    132, 132, 132, 255,
    182, 182, 182, 255,
    228, 228, 228, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  sharedToonGradient = tex;
  return tex;
}

/**
 * Creates a high-key anime cel-shaded MeshToonMaterial with:
 * - Sea-glass deep teal shadow tinting (#2a5c6d) for crisp cold/warm watercolor contrast
 * - Directional cloud-shadow sweep across the 36x36 diorama base
 * - Optional rain-wetness sky reflection & soft golden specular sheen
 * - Optional upward shimmering water-caustic projection (warehouse & cabin ceilings)
 */
export function createToonMaterial({
  color = 0xffffff,
  map = null,
  emissive = 0x000000,
  emissiveMap = null,
  emissiveIntensity = 1.0,
  bumpMap = null,
  bumpScale = 0.02,
  transparent = false,
  opacity = 1.0,
  side = THREE.FrontSide,
  wetness = 0.0,
  caustics = 0.0,
  warmRim = 0.18,
  shadowTint = 0x2b5f70,
  depthWrite = true,
  alphaTest = 0.0,
} = {}) {
  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    gradientMap: getAnimeGradientMap(),
    emissive,
    emissiveMap,
    emissiveIntensity,
    bumpMap,
    bumpScale,
    transparent,
    opacity,
    side,
    depthWrite,
    alphaTest,
  });

  const shadowCol = new THREE.Color(shadowTint);

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = globalUniforms.uTime;
    shader.uniforms.uSunDir = globalUniforms.uSunDir;
    shader.uniforms.uCloudCenter = globalUniforms.uCloudCenter;
    shader.uniforms.uCloudStrength = globalUniforms.uCloudStrength;
    shader.uniforms.uDayDarken = globalUniforms.uDayDarken;
    shader.uniforms.uWetness = { value: wetness };
    shader.uniforms.uCaustics = { value: caustics };
    shader.uniforms.uWarmRim = { value: warmRim };
    shader.uniforms.uShadowTint = { value: shadowCol };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPosAnime;
        varying vec3 vWorldNormalAnime;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 wpAnime = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          wpAnime = instanceMatrix * wpAnime;
        #endif
        wpAnime = modelMatrix * wpAnime;
        vWorldPosAnime = wpAnime.xyz;
        mat3 nMatAnime = mat3( modelMatrix );
        #ifdef USE_INSTANCING
          nMatAnime = nMatAnime * mat3( instanceMatrix );
        #endif
        vWorldNormalAnime = normalize( nMatAnime * objectNormal );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec2 uCloudCenter;
        uniform float uCloudStrength;
        uniform float uDayDarken;
        uniform float uWetness;
        uniform float uCaustics;
        uniform float uWarmRim;
        uniform vec3 uShadowTint;
        varying vec3 vWorldPosAnime;
        varying vec3 vWorldNormalAnime;`
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        vec3 wn = normalize(vWorldNormalAnime);
        vec3 viewDirW = normalize(cameraPosition - vWorldPosAnime);

        // Moving thin cloud shadow band sweeping across the square base
        vec2 cDelta = vWorldPosAnime.xz - uCloudCenter;
        float cloudProj = dot(cDelta, normalize(vec2(0.76, -0.65)));
        float cloudMask = exp(-pow(cloudProj * 0.085, 2.0)) * uCloudStrength;
        float sunVis = clamp(1.0 - cloudMask * 0.65 - uDayDarken * 0.32, 0.25, 1.0);

        // High-key low-contrast anime shadow lifting toward refreshing deep sea-teal
        float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
        float shadeFactor = smoothstep(0.62, 0.14, luma);
        vec3 tealLifted = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.62 + uShadowTint * 0.44, shadeFactor * 0.55);

        // Cloud shadow gently dims sunlit highlights
        tealLifted *= mix(0.84, 1.03, sunVis);

        // Warm golden sunshower rim & top highlight
        float ndl = max(dot(wn, normalize(uSunDir)), 0.0);
        float fres = pow(1.0 - max(dot(wn, viewDirW), 0.0), 2.8);
        vec3 warmGold = vec3(1.0, 0.91, 0.70);
        tealLifted += warmGold * (fres * (0.35 + 0.65 * ndl) * uWarmRim * sunVis);

        // Wet concrete & rain-slicked surface sky bounce + crisp damp sheen
        if (uWetness > 0.01) {
          float upFacing = smoothstep(0.45, 0.95, wn.y);
          float puddlePatch = smoothstep(0.38, 0.68,
            0.5 + 0.32 * sin(vWorldPosAnime.x * 0.65 + 1.2) * cos(vWorldPosAnime.z * 0.58 - 0.7)
            + 0.18 * sin(vWorldPosAnime.x * 1.9 - vWorldPosAnime.z * 1.6));
          float wetMask = uWetness * upFacing * (0.45 + 0.55 * puddlePatch);
          vec3 skyTint = vec3(0.82, 0.94, 0.96);
          float skyFres = pow(1.0 - max(dot(wn, viewDirW), 0.0), 2.1);
          tealLifted = mix(tealLifted, tealLifted * 0.92 + skyTint * 0.18, wetMask * (0.4 + 0.6 * skyFres));

          // Soft sun glint on damp patches
          vec3 halfV = normalize(normalize(uSunDir) + viewDirW);
          float spec = smoothstep(0.965, 0.992, max(dot(wn, halfV), 0.0));
          tealLifted += vec3(1.0, 0.95, 0.80) * spec * wetMask * 0.38 * sunVis;
        }

        // Upward water-caustic shimmer on warehouse ceiling & boat awning ceilings
        if (uCaustics > 0.01) {
          vec2 cp = vWorldPosAnime.xz * 1.45;
          float c1 = sin(cp.x * 2.3 + uTime * 1.35 + sin(cp.y * 1.9 - uTime * 0.95));
          float c2 = cos(cp.y * 2.6 - uTime * 1.15 + cos(cp.x * 2.1 + uTime * 0.85));
          float causticNet = smoothstep(0.45, 0.88, (c1 + c2) * 0.5);
          float downFacing = smoothstep(-0.15, -0.85, wn.y) * 0.75 + 0.25;
          tealLifted += vec3(0.56, 0.92, 0.90) * causticNet * uCaustics * downFacing * (0.35 + 0.65 * sunVis) * 0.34;
        }

        gl_FragColor.rgb = tealLifted;`
      );
  };

  // Ensure each parametric combination caches cleanly in Three.js program cache
  mat.customProgramCacheKey = () =>
    `anime_toon_${wetness.toFixed(2)}_${caustics.toFixed(2)}_${warmRim.toFixed(2)}_${shadowCol.getHexString()}`;

  return mat;
}

/**
 * Clear architectural / cabin / umbrella glass material that preserves full visibility of interiors
 * while showing delicate anime sky-edge reflections and warm sun glints.
 */
export function createClearGlassMaterial({
  tint = 0xdff4f7,
  opacity = 0.24,
  rainBeads = false,
} = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: globalUniforms.uTime,
      uSunDir: globalUniforms.uSunDir,
      uTint: { value: new THREE.Color(tint) },
      uOpacity: { value: opacity },
      uRainBeads: { value: rainBeads ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uTint;
      uniform float uOpacity;
      uniform float uRainBeads;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec3 n = normalize(vWorldNormal);
        vec3 v = normalize(cameraPosition - vWorldPos);
        float fres = pow(1.0 - abs(dot(n, v)), 2.4);

        // Diagonal anime glass reflection band
        float sheenBand = smoothstep(0.46, 0.50, fract((vUv.x * 0.8 + vUv.y * 1.1) * 1.2))
                        * (1.0 - smoothstep(0.54, 0.58, fract((vUv.x * 0.8 + vUv.y * 1.1) * 1.2)));

        vec3 col = mix(uTint, vec3(1.0, 0.98, 0.92), fres * 0.55 + sheenBand * 0.35);
        float alpha = clamp(uOpacity + fres * 0.28 + sheenBand * 0.14, 0.08, 0.68);

        if (uRainBeads > 0.5) {
          vec2 grid = vUv * vec2(26.0, 18.0);
          vec2 id = floor(grid);
          vec2 gv = fract(grid) - 0.5;
          float rnd = hash21(id);
          if (rnd > 0.38) {
            vec2 offset = (vec2(rnd, fract(rnd * 17.3)) - 0.5) * 0.42;
            offset.y -= fract(uTime * (0.08 + rnd * 0.12) + rnd * 6.0) * 0.18;
            float d = length(gv - offset);
            float bead = smoothstep(0.16, 0.06, d);
            col = mix(col, vec3(1.0, 0.94, 0.76), bead * 0.85);
            alpha = max(alpha, bead * 0.72);
          }
        }

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
