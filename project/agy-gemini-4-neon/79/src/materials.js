import * as THREE from 'three';
import { SUN_DIR, SKY_HORIZON_COLOR, SKY_ZENITH_COLOR, SHADOW_TINT_COLOR, BOUNCE_CYAN_COLOR } from './palette.js';

/**
 * Shared shader uniforms updated every frame (both interactive & deterministic video export).
 */
export const SharedUniforms = {
  uTime: { value: 0.0 },
  uSunDir: { value: SUN_DIR.clone() },
  uWavePhase: { value: 0.0 },      // 0..1 progress inside active wave burst
  uWaveActive: { value: 0.0 },     // 0..1 wave burst envelope
  uWaveOriginTime: { value: 0.0 }, // seconds since current wave burst began
  uSkyHorizon: { value: SKY_HORIZON_COLOR.clone() },
  uSkyZenith: { value: SKY_ZENITH_COLOR.clone() },
  uShadowTint: { value: SHADOW_TINT_COLOR.clone() },
  uBounceCyan: { value: BOUNCE_CYAN_COLOR.clone() },
};

/**
 * Custom Summer Anime Voxel Material built on MeshLambertMaterial (retains Three.js PCFSoftShadowMap!).
 * Features:
 * - World-space 0.25m / 0.125m per-voxel micro-brightness variation (anti-aliased via fwidth -> zero shimmer!)
 * - Crisp voxel block seam shading up close, clean silhouette from afar
 * - Material-aware detail: ceramic tile grout, wet fiberglass specular + sparkles, underwater animated caustics, sand grain, wood grain, yellow-green->blue-green foliage shift
 * - Luminous lavender-blue shadow fill (never muddy dark!)
 * - Moving volumetric-style cumulus cloud shadows drifting across the park
 * - Cyan water & bright ground upward bounce illumination on undersides
 * - Anime sky rim lighting along sunlit silhouettes
 * - Soft pale-cyan aerial perspective distance haze
 */
export function createAnimeVoxelMaterial({
  useVoxelAttrs = true,
  defaultVoxelSize = 0.25,
  defaultMatType = 0,
  transparent = false,
  opacity = 1.0,
  side = THREE.FrontSide,
  depthWrite = true,
  roughnessHint = 0.5,
  emissiveBoost = 0.0,
  windSway = 0.0,
} = {}) {
  const mat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    vertexColors: true,
    transparent,
    opacity,
    side,
    depthWrite,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = SharedUniforms.uTime;
    shader.uniforms.uSunDir = SharedUniforms.uSunDir;
    shader.uniforms.uSkyHorizon = SharedUniforms.uSkyHorizon;
    shader.uniforms.uShadowTint = SharedUniforms.uShadowTint;
    shader.uniforms.uBounceCyan = SharedUniforms.uBounceCyan;
    shader.uniforms.uDefaultVoxelSize = { value: defaultVoxelSize };
    shader.uniforms.uDefaultMatType = { value: defaultMatType };
    shader.uniforms.uEmissiveBoost = { value: emissiveBoost };
    shader.uniforms.uWindSway = { value: windSway };
    shader.uniforms.uIsTranslucent = { value: transparent ? 1.0 : 0.0 };

    // Vertex injection
    const attrDecl = useVoxelAttrs
      ? `attribute float aAO;
         attribute float aMatType;
         attribute float aVoxelSize;`
      : ``;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        ${attrDecl}
        uniform float uTime;
        uniform float uDefaultVoxelSize;
        uniform float uDefaultMatType;
        uniform float uWindSway;
        varying vec3 vWPos;
        varying vec3 vWNorm;
        varying float vAO;
        varying float vMatType;
        varying float vVoxelSize;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vAO = ${useVoxelAttrs ? 'aAO' : '1.0'};
        vMatType = ${useVoxelAttrs ? 'aMatType' : 'uDefaultMatType'};
        vVoxelSize = ${useVoxelAttrs ? 'max(aVoxelSize, 0.0625)' : 'uDefaultVoxelSize'};
        if (uWindSway > 0.001) {
          float sway = sin(uTime * 1.9 + position.x * 0.25 + position.z * 0.22) * uWindSway;
          float hFactor = clamp(position.y * 0.12, 0.0, 1.5);
          transformed.x += sway * hFactor;
          transformed.z += cos(uTime * 1.5 + position.x * 0.18) * uWindSway * 0.6 * hFactor;
        }`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 _wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          _wp = instanceMatrix * _wp;
        #endif
        _wp = modelMatrix * _wp;
        vWPos = _wp.xyz;
        mat3 _nm = mat3(modelMatrix);
        #ifdef USE_INSTANCING
          _nm = _nm * mat3(instanceMatrix);
        #endif
        vWNorm = normalize(_nm * objectNormal);`
      );

    // Fragment injection
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSkyHorizon;
        uniform vec3 uShadowTint;
        uniform vec3 uBounceCyan;
        uniform float uEmissiveBoost;
        uniform float uIsTranslucent;
        varying vec3 vWPos;
        varying vec3 vWNorm;
        varying float vAO;
        varying float vMatType;
        varying float vVoxelSize;

        float vHash3(vec3 p) {
          p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float vNoise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
          float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
          float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
          float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        // Animated underwater caustics pattern
        float causticsPattern(vec2 p, float t) {
          vec2 p1 = p * 0.55 + vec2(t * 0.45, -t * 0.32);
          vec2 p2 = p * 0.72 + vec2(-t * 0.38, t * 0.51);
          float w1 = sin(p1.x * 2.3 + sin(p1.y * 2.1 + t)) * cos(p1.y * 2.4 + cos(p1.x * 1.9 - t));
          float w2 = sin(p2.x * 2.7 - cos(p2.y * 2.2 - t * 1.1)) * cos(p2.y * 2.5 + sin(p2.x * 2.3));
          float c = abs(w1 + w2) * 0.5;
          return pow(clamp(1.0 - c, 0.0, 1.0), 4.0);
        }

        // Slow drifting cumulus cloud shadow field across the park
        float cloudShadow(vec2 xz, float t) {
          vec2 p = xz * 0.0085 + vec2(t * 0.012, t * 0.007);
          float n = vNoise2(p) * 0.65 + vNoise2(p * 2.1 + 3.7) * 0.35;
          return smoothstep(0.56, 0.78, n);
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 wn = normalize(vWNorm);
        float vs = vVoxelSize;
        // Pull slightly inside the face so voxel ID is stable on exact grid planes
        vec3 cellCoord = floor((vWPos - wn * (vs * 0.02)) / vs);
        vec3 cellFrac = fract(vWPos / vs);

        // Anti-aliased fade factor based on screen-space voxel density (prevents distant shimmer!)
        vec3 fw = fwidth(vWPos / vs);
        float maxFw = max(max(fw.x, fw.y), fw.z);
        float detailFade = 1.0 - smoothstep(0.22, 0.72, maxFw);

        // Per-voxel subtle tone variation (+/- 3.5%)
        float vh = vHash3(cellCoord) - 0.5;
        diffuseColor.rgb *= (1.0 + vh * 0.075 * detailFade);

        // Subtle crisp voxel seam bevel along the two axes tangent to the face
        vec3 absN = abs(wn);
        vec2 faceUV = (absN.y > 0.5) ? cellFrac.xz : ((absN.x > 0.5) ? cellFrac.zy : cellFrac.xy);
        float edgeDist = min(min(faceUV.x, 1.0 - faceUV.x), min(faceUV.y, 1.0 - faceUV.y));
        float seam = 1.0 - smoothstep(0.0, 0.085, edgeDist);
        float seamStrength = (vMatType > 0.5 && vMatType < 1.5) ? 0.075 : 0.042;
        diffuseColor.rgb *= (1.0 - seam * seamStrength * detailFade);

        // Material-specific surface micro-craft
        // 1: Glazed Ceramic Tile grout (every 2x2 voxels = 0.5m tiles)
        if (vMatType > 0.5 && vMatType < 1.5) {
          vec2 tileF = fract(vWPos.xz * 1.0);
          float grout = 1.0 - smoothstep(0.0, 0.045, min(min(tileF.x, 1.0 - tileF.x), min(tileF.y, 1.0 - tileF.y)));
          diffuseColor.rgb *= (1.0 - grout * 0.06 * detailFade * absN.y);
        }
        // 3: Underwater Pool Tile — bright cyan-white animated caustics!
        if (vMatType > 2.5 && vMatType < 3.5) {
          float caust = causticsPattern(vWPos.xz, uTime);
          vec2 tileF = fract(vWPos.xz * 2.0);
          float grout = 1.0 - smoothstep(0.0, 0.06, min(min(tileF.x, 1.0 - tileF.x), min(tileF.y, 1.0 - tileF.y)));
          diffuseColor.rgb *= (1.0 - grout * 0.08 * detailFade);
          diffuseColor.rgb += vec3(0.32, 0.52, 0.58) * caust * 0.52;
        }
        // 4: Warm Wood Planks
        if (vMatType > 3.5 && vMatType < 4.5) {
          float plank = fract(vWPos.z * 2.0);
          float plankLine = 1.0 - smoothstep(0.0, 0.06, min(plank, 1.0 - plank));
          diffuseColor.rgb *= (1.0 - plankLine * 0.085 * detailFade * absN.y);
        }
        // 5: Beach Sand subtle sunlit sparkle grain
        if (vMatType > 4.5 && vMatType < 5.5) {
          float grain = vHash3(floor(vWPos * 8.0)) - 0.5;
          diffuseColor.rgb *= (1.0 + grain * 0.055 * detailFade);
        }
        // 6: Rock wet darkening near waterline (y < 1.2)
        if (vMatType > 5.5 && vMatType < 6.5) {
          float wet = 1.0 - smoothstep(-0.2, 1.4, vWPos.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.76, 0.84, 0.94), wet * 0.65);
        }
        // 7: Foliage sunlit yellow-green shift vs shaded blue-green shift
        if (vMatType > 6.5 && vMatType < 7.5) {
          float sunDotF = clamp(dot(wn, uSunDir), 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.86, 0.96, 1.06), diffuseColor.rgb * vec3(1.08, 1.06, 0.88), sunDotF);
        }`
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        `vec3 wnL = normalize(vWNorm);
        vec3 viewDirW = normalize(cameraPosition - vWPos);
        float ndl = dot(wnL, uSunDir);

        // Anime soft-key direct lighting enhancement & luminous lavender-blue shadow tint
        float cShadow = cloudShadow(vWPos.xz, uTime);
        vec3 litBase = reflectedLight.directDiffuse * (1.0 - cShadow * 0.16) + reflectedLight.indirectDiffuse;

        // Luminous sky-violet shadow lift so shaded faces remain airy & crisp
        float shadeMask = 1.0 - smoothstep(-0.15, 0.45, ndl);
        vec3 shadowFill = diffuseColor.rgb * uShadowTint * 0.24 * shadeMask;

        // Water & bright white ground upward cyan bounce light on undersides
        float underMask = clamp(-wnL.y * 0.85 + 0.15, 0.0, 1.0) * (1.0 - smoothstep(0.0, 28.0, max(vWPos.y, 0.0)));
        vec3 cyanBounce = diffuseColor.rgb * uBounceCyan * 0.28 * underMask;

        // Anime sky rim highlight on edges facing sky/sun
        float fresnel = pow(1.0 - clamp(dot(wnL, viewDirW), 0.0, 1.0), 3.0);
        float skyFace = clamp(wnL.y * 0.5 + 0.65, 0.0, 1.0);
        float rimStrength = (vMatType > 1.5 && vMatType < 2.5) ? 0.34 : 0.16;
        vec3 rimLight = mix(vec3(0.85, 0.97, 1.0), vec3(1.0, 1.0, 0.97), clamp(ndl, 0.0, 1.0)) * fresnel * skyFace * rimStrength;

        // Crisp wet specular highlights (slides, glazed tiles, chrome metal, wet rock)
        vec3 halfV = normalize(uSunDir + viewDirW);
        float ndh = max(dot(wnL, halfV), 0.0);
        float specPow = 48.0;
        float specAmp = 0.0;
        if (vMatType > 1.5 && vMatType < 2.5) { // Wet fiberglass slide
          specPow = 54.0;
          specAmp = 0.52;
        } else if (vMatType > 0.5 && vMatType < 1.5) { // Glazed ceramic tile
          specPow = 64.0;
          specAmp = 0.22;
        } else if (vMatType > 7.5 && vMatType < 8.5) { // Chrome metal
          specPow = 84.0;
          specAmp = 0.70;
        } else if (vMatType > 5.5 && vMatType < 6.5 && vWPos.y < 1.4) { // Wet rock
          specPow = 42.0;
          specAmp = 0.20;
        }
        float spec = pow(ndh, specPow) * specAmp * (1.0 - cShadow * 0.5) * smoothstep(-0.05, 0.15, ndl);
        // Subtle crisp sunlight micro-sparkle on wet slides & tiles
        float sparkle = 0.0;
        if (specAmp > 0.18) {
          float sh = vHash3(floor(vWPos * 3.0));
          sparkle = smoothstep(0.985, 1.0, sh) * pow(ndh, 16.0) * 0.45 * detailFade;
        }

        // Translucent slide glass sheen
        if (uIsTranslucent > 0.5) {
          rimLight += vec3(0.75, 0.96, 1.0) * fresnel * 0.55;
          spec += pow(ndh, 72.0) * 0.85;
        }

        // Soft anime AO (tinted luminous sky-blue rather than muddy dark)
        vec3 aoColor = mix(vec3(0.76, 0.85, 0.98), vec3(1.0), clamp(vAO, 0.0, 1.0));

        vec3 outgoingLight = (litBase + shadowFill + cyanBounce) * aoColor
          + rimLight
          + vec3(1.0, 0.99, 0.95) * (spec + sparkle)
          + diffuseColor.rgb * uEmissiveBoost
          + totalEmissiveRadiance;

        // Clean pale-cyan summer aerial perspective: razor-sharp across the entire park, airy mist only on far bay/city/hills!
        float distCam = length(cameraPosition - vWPos);
        float haze = smoothstep(320.0, 880.0, distCam) * 0.52;
        outgoingLight = mix(outgoingLight, uSkyHorizon, haze);`
      );
  };

  mat.customProgramCacheKey = () =>
    `anime_voxel_${useVoxelAttrs ? 1 : 0}_${transparent ? 1 : 0}_${emissiveBoost > 0 ? 1 : 0}_${windSway > 0 ? 1 : 0}`;
  return mat;
}

/**
 * Custom Animated Clear Anime Water Shader (Wave Pool, Lazy River, Pools, Ocean Bay, Surf Ramp).
 * mode:
 *   0 = Clear Pool (Activity, Kids, Splashdown, Onsen)
 *   1 = Super Wave Pool (synchronized travelling wave train + shore swash)
 *   2 = Lazy River (directional UV flow synced to tube speed)
 *   3 = Ocean Bay (vast turquoise->deep azure swell + horizon blend)
 *   4 = Surf Simulator Ramp (high-speed upward surging foaming wave sheet)
 *   5 = Slide Internal Flowing Ribbon
 */
export function createWaterMaterial(mode = 0, options = {}) {
  const shallowColor = new THREE.Color(options.shallowColor ?? 0x45f2ff);
  const deepColor = new THREE.Color(options.deepColor ?? 0x0b8ae8);
  const opacity = options.opacity ?? (mode === 3 ? 0.94 : mode === 4 ? 0.92 : 0.78);
  const flowSpeed = options.flowSpeed ?? 1.0;

  return new THREE.ShaderMaterial({
    transparent: mode !== 3,
    depthWrite: mode === 3,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SharedUniforms.uTime,
      uSunDir: SharedUniforms.uSunDir,
      uSkyHorizon: SharedUniforms.uSkyHorizon,
      uSkyZenith: SharedUniforms.uSkyZenith,
      uWaveActive: SharedUniforms.uWaveActive,
      uWaveOriginTime: SharedUniforms.uWaveOriginTime,
      uShallowColor: { value: shallowColor },
      uDeepColor: { value: deepColor },
      uOpacity: { value: opacity },
      uFlowSpeed: { value: flowSpeed },
      uMode: { value: mode },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uMode;
      uniform float uWaveActive;
      uniform float uWaveOriginTime;
      attribute float aDepth;
      varying vec3 vWPos;
      varying vec2 vUv;
      varying float vDepth;
      varying float vWaveH;
      varying float vCrest;

      // Analytical wave height for Super Wave Pool (synced with JS floating-tube physics!)
      void computeWavePool(vec3 wp, out float h, out float crest) {
        h = 0.0;
        crest = 0.0;
        // Gentle ambient ripple always present
        h += sin(wp.x * 0.22 + uTime * 1.9) * 0.045 + cos(wp.z * 0.28 - uTime * 1.6) * 0.04;

        // Active wave burst: 5 progressive waves launching from z = -22 toward z = +26
        if (uWaveActive > 0.001) {
          float distFromWall = wp.z - (-22.0); // 0 at deep wall, ~48 at beach
          float speed = 6.2; // meters/sec
          float shoaling = smoothstep(0.0, 14.0, distFromWall) * (1.0 - smoothstep(42.0, 49.0, distFromWall));
          for (int k = 0; k < 5; k++) {
            float fk = float(k);
            float launchT = fk * 2.05;
            float waveAge = uWaveOriginTime - launchT;
            if (waveAge > -0.6 && waveAge < 11.0) {
              float frontZ = -22.0 + waveAge * speed;
              float dz = wp.z - frontZ;
              // Progressive height: wave 1..5 grows taller!
              float amp = (0.36 + fk * 0.10) * uWaveActive * (0.45 + 0.65 * shoaling);
              // Sharper asymmetric wave crest as it nears shallow beach
              float width = mix(3.4, 2.1, smoothstep(10.0, 40.0, distFromWall));
              float env = exp(-(dz * dz) / (width * width));
              float steep = sin(clamp(dz / width, -1.5, 1.5) * 1.2) * 0.18 * amp;
              float wh = amp * env - steep * env;
              h += wh;
              crest = max(crest, env * smoothstep(0.20, 0.58, amp));
            }
          }
        }
      }

      void main() {
        vUv = uv;
        vDepth = aDepth;
        vec3 pos = position;
        vec4 wp4 = modelMatrix * vec4(pos, 1.0);
        float wh = 0.0;
        float cr = 0.0;

        if (abs(uMode - 1.0) < 0.1) {
          computeWavePool(wp4.xyz, wh, cr);
          pos.y += wh;
          wp4 = modelMatrix * vec4(pos, 1.0);
        } else if (abs(uMode - 3.0) < 0.1) {
          // Ocean gentle swell
          wh = sin(wp4.x * 0.045 + uTime * 0.95) * 0.22 + cos(wp4.z * 0.055 - uTime * 0.78) * 0.18;
          pos.y += wh;
          wp4 = modelMatrix * vec4(pos, 1.0);
        } else if (abs(uMode - 0.0) < 0.1 || abs(uMode - 2.0) < 0.1) {
          wh = sin(wp4.x * 0.4 + uTime * 2.1) * 0.025 + cos(wp4.z * 0.45 - uTime * 1.8) * 0.025;
          pos.y += wh;
          wp4 = modelMatrix * vec4(pos, 1.0);
        } else if (abs(uMode - 4.0) < 0.1) {
          // Surf simulator surging standing wave ripples
          wh = sin(uv.y * 18.0 - uTime * 14.0) * 0.08 + cos(uv.x * 10.0 + uTime * 6.0) * 0.04;
          pos.y += wh;
          wp4 = modelMatrix * vec4(pos, 1.0);
          cr = smoothstep(0.68, 0.95, uv.y) * 0.85;
        }

        vWPos = wp4.xyz;
        vWaveH = wh;
        vCrest = cr;
        gl_Position = projectionMatrix * viewMatrix * wp4;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSkyHorizon;
      uniform vec3 uSkyZenith;
      uniform vec3 uShallowColor;
      uniform vec3 uDeepColor;
      uniform float uOpacity;
      uniform float uFlowSpeed;
      uniform float uMode;

      varying vec3 vWPos;
      varying vec2 vUv;
      varying float vDepth;
      varying float vWaveH;
      varying float vCrest;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      float caustics(vec2 p, float t) {
        vec2 a = p * 0.58 + vec2(t * 0.42, -t * 0.34);
        vec2 b = p * 0.78 + vec2(-t * 0.36, t * 0.48);
        float c1 = sin(a.x * 2.2 + sin(a.y * 2.1 + t)) * cos(a.y * 2.3 + cos(a.x * 1.9 - t));
        float c2 = sin(b.x * 2.6 - cos(b.y * 2.3 - t * 1.1)) * cos(b.y * 2.4 + sin(b.x * 2.1));
        return pow(clamp(1.0 - abs(c1 + c2) * 0.5, 0.0, 1.0), 4.2);
      }

      void main() {
        vec3 V = normalize(cameraPosition - vWPos);

        // Domain-specific ripple coordinates
        vec2 flowUV = vWPos.xz * 0.24;
        if (abs(uMode - 2.0) < 0.1) {
          // Lazy river directional scroll along vUv.y
          flowUV = vec2(vUv.x * 3.0, vUv.y * 0.42 - uTime * uFlowSpeed * 0.55);
        } else if (abs(uMode - 4.0) < 0.1) {
          // Surf simulator high-speed upward sheet
          flowUV = vec2(vUv.x * 5.0, vUv.y * 4.5 - uTime * 3.8);
        } else if (abs(uMode - 5.0) < 0.1) {
          // Slide water ribbon flowing fast down-slide
          flowUV = vec2(vUv.x * 2.2, vUv.y * 1.4 - uTime * 3.2);
        } else if (abs(uMode - 3.0) < 0.1) {
          flowUV = vWPos.xz * 0.055;
        }

        // Animated procedural surface normal
        float t = uTime * 1.15;
        float n1 = noise2(flowUV * 2.3 + vec2(t * 0.35, -t * 0.28));
        float n2 = noise2(flowUV * 4.6 + vec2(-t * 0.45, t * 0.38));
        float nx = (n1 - 0.5) * 0.24 + (n2 - 0.5) * 0.14;
        float nz = (n2 - 0.5) * 0.24 - (n1 - 0.5) * 0.14;
        if (abs(uMode - 1.0) < 0.1) {
          nz -= vWaveH * 0.42;
        }
        vec3 N = normalize(vec3(nx, 1.0, nz));

        // Depth-driven clear turquoise -> vibrant anime azure color
        float depthT = clamp(vDepth, 0.0, 1.0);
        if (abs(uMode - 3.0) < 0.1) {
          // Ocean shallow tropical turquoise near seawall, rich saturated marine azure further out
          float shoreDist = length(max(abs(vWPos.xz) - vec2(170.0, 120.0), vec2(0.0)));
          depthT = smoothstep(4.0, 120.0, shoreDist);
        }
        vec3 waterCol = mix(uShallowColor, uDeepColor, depthT);

        // Refracted luminous caustics glowing vividly inside pools & river
        if (uMode < 2.5 || abs(uMode - 5.0) < 0.1) {
          float ca = caustics(vWPos.xz + vec2(n1 * 0.65), uTime);
          waterCol += vec3(0.35, 0.72, 0.85) * ca * (1.0 - depthT * 0.25) * 0.52;
        } else if (abs(uMode - 3.0) < 0.1) {
          // Subtle sunlit ocean surface wave highlights
          float swell = smoothstep(0.55, 0.88, n1 * 0.6 + n2 * 0.4);
          waterCol += vec3(0.08, 0.24, 0.32) * swell;
        }

        // Crisp sky & cumulus reflection via grazing Fresnel (preserving vivid turquoise water color!)
        float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.6);
        vec3 reflDir = reflect(-V, N);
        float skyGrad = smoothstep(0.0, 0.55, max(reflDir.y, 0.0));
        vec3 skyRefl = mix(vec3(0.45, 0.84, 1.0), uSkyZenith, skyGrad);
        float cloudRefl = smoothstep(0.58, 0.76, noise2(reflDir.xz / (max(reflDir.y, 0.22)) * 1.4 + uTime * 0.015));
        skyRefl = mix(skyRefl, vec3(0.98, 1.0, 1.0), cloudRefl * 0.38);
        waterCol = mix(waterCol, skyRefl, clamp(fresnel * 0.52 + 0.04, 0.0, 0.62));

        // Intense sunlit specular glints & twinkling summer sparkles on wave crests
        vec3 H = normalize(uSunDir + V);
        float ndh = max(dot(N, H), 0.0);
        float spec = pow(ndh, 110.0) * 1.65 + pow(ndh, 24.0) * 0.22;
        float glintNoise = noise2(flowUV * 12.0 + vec2(uTime * 0.9, -uTime * 0.7));
        float sparkle = smoothstep(0.80, 0.95, glintNoise) * pow(ndh, 16.0) * 1.55;
        waterCol += vec3(1.0, 0.99, 0.96) * (spec + sparkle);

        // Surf simulator high-speed foam streaks & wave crests
        if (abs(uMode - 4.0) < 0.1) {
          float streak = smoothstep(0.50, 0.84, noise2(vec2(vUv.x * 16.0, vUv.y * 5.0 - uTime * 7.5)));
          waterCol = mix(waterCol, vec3(0.95, 0.99, 1.0), clamp(streak * 0.55 + vCrest * 0.78, 0.0, 0.95));
        }

        // Slide ribbon bright speed sheen
        if (abs(uMode - 5.0) < 0.1) {
          float streak = smoothstep(0.56, 0.86, noise2(vec2(vUv.x * 6.0, vUv.y * 2.5 - uTime * 5.2)));
          waterCol = mix(waterCol, vec3(0.92, 0.99, 1.0), streak * 0.48);
        }

        // Wave pool vivid white crest foam highlight
        if (abs(uMode - 1.0) < 0.1 && vCrest > 0.04) {
          float fPatch = smoothstep(0.30, 0.72, noise2(vWPos.xz * 0.85 - vec2(0.0, uTime * 1.6)));
          waterCol = mix(waterCol, vec3(0.96, 0.995, 1.0), clamp(vCrest * (0.55 + 0.45 * fPatch), 0.0, 0.95));
        }

        // Moving cumulus cloud shadow over water
        vec2 cp = vWPos.xz * 0.0085 + vec2(uTime * 0.012, uTime * 0.007);
        float cSh = smoothstep(0.56, 0.78, noise2(cp) * 0.65 + noise2(cp * 2.1 + 3.7) * 0.35);
        waterCol *= (1.0 - cSh * 0.14);

        // Clean aerial perspective haze only in far distance (keeps pools & near ocean dazzlingly vivid!)
        float distCam = length(cameraPosition - vWPos);
        float haze = smoothstep(340.0, 1050.0, distCam) * (abs(uMode - 3.0) < 0.1 ? 0.68 : 0.45);
        waterCol = mix(waterCol, uSkyHorizon, haze);

        // Alpha: ultra-clear in shallow spots so tiled floor & caustics shine through, richer in deep zones!
        float alpha = uOpacity;
        if (uMode < 2.5) {
          alpha = mix(uOpacity * 0.72, min(uOpacity + 0.16, 0.95), clamp(depthT * 0.75 + fresnel * 0.45 + vCrest * 0.45, 0.0, 1.0));
        }
        gl_FragColor = vec4(waterCol, alpha);
      }
    `,
  });
}

/**
 * Unified Graphic Signage Texture Factory (§13):
 * Crisp rounded-pill white + sky-blue + lemon-yellow anime game-UI style park boards.
 */
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createParkGateSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  // Crisp rounded white pill board with sky-blue frame
  ctx.fillStyle = '#1ea7f5';
  roundRectPath(ctx, 8, 8, 1008, 240, 54);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, 22, 22, 980, 212, 42);
  ctx.fill();

  // Lemon yellow accent ribbon along bottom
  ctx.fillStyle = '#ffe247';
  roundRectPath(ctx, 48, 194, 928, 22, 11);
  ctx.fill();

  // Circular Clear Sky Ring Emblem on left
  ctx.save();
  ctx.translate(128, 114);
  ctx.strokeStyle = '#1ea7f5';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();
  // Sun dot
  ctx.fillStyle = '#ffe247';
  ctx.beginPath();
  ctx.arc(20, -18, 18, 0, Math.PI * 2);
  ctx.fill();
  // Wave curl inside emblem
  ctx.fillStyle = '#26b4ff';
  ctx.beginPath();
  ctx.arc(0, 26, 36, Math.PI, 0);
  ctx.fill();
  ctx.restore();

  // Bold title
  ctx.fillStyle = '#0e69b8';
  ctx.font = '900 94px "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('晴空水上乐园', 222, 102);

  // Subtitle
  ctx.fillStyle = '#26b4ff';
  ctx.font = '800 32px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('CLEAR SKY WATERPARK  ·  SUMMER RESORT', 226, 166);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createRideBadgeTexture(code, title, accentHex = '#1ea7f5', iconType = 'slide') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  // Outer frame
  ctx.fillStyle = accentHex;
  roundRectPath(ctx, 6, 6, 500, 180, 34);
  ctx.fill();

  // White inner card
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, 18, 18, 476, 156, 26);
  ctx.fill();

  // Colored badge block on left
  ctx.fillStyle = accentHex;
  roundRectPath(ctx, 32, 34, 134, 124, 22);
  ctx.fill();

  // Lemon yellow dot badge
  ctx.fillStyle = '#ffe247';
  ctx.beginPath();
  ctx.arc(146, 52, 14, 0, Math.PI * 2);
  ctx.fill();

  // Ride code
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 99, 102);

  // Ride title
  ctx.textAlign = 'left';
  ctx.fillStyle = '#124675';
  ctx.font = '800 44px "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(title, 186, 84);

  // Decorative wave bar under title
  ctx.fillStyle = '#ffe247';
  roundRectPath(ctx, 186, 128, 180, 14, 7);
  ctx.fill();
  ctx.fillStyle = accentHex;
  roundRectPath(ctx, 376, 128, 90, 14, 7);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createParkMapTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');

  // Frame
  ctx.fillStyle = '#1ea7f5';
  roundRectPath(ctx, 6, 6, 500, 372, 26);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, 16, 16, 480, 352, 20);
  ctx.fill();

  // Header
  ctx.fillStyle = '#1ea7f5';
  roundRectPath(ctx, 28, 26, 456, 48, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('晴空水上乐园 · 全园导览图', 256, 50);

  // Map canvas area
  ctx.fillStyle = '#e7f8ff';
  roundRectPath(ctx, 28, 84, 456, 268, 14);
  ctx.fill();

  // Back Row: Mountain & 3 Slide Zones
  ctx.fillStyle = '#8be474';
  roundRectPath(ctx, 42, 94, 428, 72, 22);
  ctx.fill();
  // Extreme (L), Sky Tower (C), Family (R)
  ctx.fillStyle = '#ff7da6';
  roundRectPath(ctx, 56, 104, 114, 52, 12);
  ctx.fill();
  ctx.fillStyle = '#1ea7f5';
  roundRectPath(ctx, 190, 100, 132, 60, 14);
  ctx.fill();
  ctx.fillStyle = '#3ce0ad';
  roundRectPath(ctx, 342, 104, 114, 52, 12);
  ctx.fill();

  // Lazy River ring
  ctx.strokeStyle = '#38d2ff';
  ctx.lineWidth = 14;
  roundRectPath(ctx, 56, 180, 400, 96, 36);
  ctx.stroke();

  // Wave Pool (center)
  ctx.fillStyle = '#1298f0';
  ctx.beginPath();
  ctx.moveTo(212, 192);
  ctx.lineTo(300, 192);
  ctx.lineTo(324, 256);
  ctx.lineTo(188, 256);
  ctx.closePath();
  ctx.fill();
  // Beach
  ctx.fillStyle = '#fae8be';
  ctx.fillRect(186, 254, 140, 14);

  // Activity/Onsen (left) & Surf/Coaster (right)
  ctx.fillStyle = '#4de8c6';
  roundRectPath(ctx, 74, 194, 96, 68, 12);
  ctx.fill();
  ctx.fillStyle = '#ffd93d';
  roundRectPath(ctx, 342, 194, 96, 68, 12);
  ctx.fill();

  // Front row: Kids Castle, Entrance Plaza, Dining Street
  ctx.fillStyle = '#ff9bc0';
  roundRectPath(ctx, 56, 294, 114, 46, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1ea7f5';
  ctx.lineWidth = 3;
  roundRectPath(ctx, 194, 294, 124, 46, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffb55e';
  roundRectPath(ctx, 342, 294, 114, 46, 12);
  ctx.fill();

  // Labels
  ctx.font = '800 15px "PingFang SC", "Noto Sans CJK SC", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('极限滑道', 113, 130);
  ctx.fillText('晴空塔·主滑道', 256, 130);
  ctx.fillText('家庭滑道', 399, 130);
  ctx.fillText('超级造浪池', 256, 224);
  ctx.fillStyle = '#0e527d';
  ctx.fillText('活动·温泉', 122, 228);
  ctx.fillText('冲浪·过山车', 390, 228);
  ctx.fillText('入口广场', 256, 317);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('戏水城堡', 113, 317);
  ctx.fillText('餐饮街', 399, 317);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Live dynamic Wave Maker Countdown Screen texture (updated deterministically from simulation time).
 */
export function createWaveCountdownScreen() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  let lastKey = '';

  function update(secondsUntilWave, isWaving, blinkPhase) {
    const secInt = Math.max(0, Math.ceil(secondsUntilWave));
    const key = isWaving ? `W_${Math.floor(blinkPhase * 2)}` : `C_${secInt}`;
    if (key === lastKey) return;
    lastKey = key;

    // Deep luminous sky screen backdrop
    ctx.fillStyle = '#0e4d8a';
    ctx.fillRect(0, 0, 512, 256);

    // Bright frame border
    ctx.strokeStyle = isWaving ? '#ffe247' : '#38c8ff';
    ctx.lineWidth = 14;
    roundRectPath(ctx, 10, 10, 492, 236, 24);
    ctx.stroke();

    // Header badge
    ctx.fillStyle = isWaving ? '#ffe247' : '#26b4ff';
    roundRectPath(ctx, 36, 28, 440, 48, 14);
    ctx.fill();
    ctx.fillStyle = isWaving ? '#0f3c68' : '#ffffff';
    ctx.font = '900 26px "PingFang SC", "Noto Sans CJK SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isWaving ? '超级造浪进行中 · WAVE ON!' : '下次造浪倒计时 · NEXT WAVE', 256, 52);

    // Main LED display
    if (isWaving) {
      const flash = Math.floor(blinkPhase * 2) % 2 === 0;
      ctx.fillStyle = flash ? '#ffe247' : '#6cf2ff';
      ctx.font = '900 96px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('WAVE!!', 256, 152);
    } else {
      const mm = String(Math.floor(secInt / 60)).padStart(2, '0');
      const ss = String(secInt % 60).padStart(2, '0');
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 104px "Segoe UI", monospace, sans-serif';
      ctx.fillText(`${mm}:${ss}`, 256, 154);
    }

    // Animated wave equalizer bars at bottom
    for (let i = 0; i < 16; i++) {
      const bh = isWaving ? 16 + ((i * 7 + Math.floor(blinkPhase * 4)) % 18) : 10;
      ctx.fillStyle = isWaving ? '#5df2ff' : '#2ea9ef';
      ctx.fillRect(46 + i * 27, 232 - bh, 18, bh);
    }

    tex.needsUpdate = true;
  }

  update(12, false, 0);
  return { texture: tex, update };
}
