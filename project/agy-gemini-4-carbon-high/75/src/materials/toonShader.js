import * as THREE from '../vendor/three.module.min.js';

// Global shared uniforms updated every frame deterministically from simTime
export const globalToonUniforms = {
  uTime: { value: 0.0 },
  uSunDir: { value: new THREE.Vector3(-0.48, 0.53, -0.70).normalize() },
  uCloudCenter: { value: new THREE.Vector2(18.0, -18.0) },
  uCloudStrength: { value: 0.0 },
  uWindWaveX: { value: -30.0 },
  uWindAmp: { value: 0.0 },
  uStarPos: { value: new THREE.Vector3(-8.7, 2.18, -6.0) },
  uStarGlow: { value: 1.0 },
  uStarRot: { value: 0.0 },
  uRipple1: { value: new THREE.Vector4(0, 9.4, -10, 0) }, // x, z, startTime, amp
  uRipple2: { value: new THREE.Vector4(-1.2, 8.2, -10, 0) },
  uRipple3: { value: new THREE.Vector4(1.4, 9.8, -10, 0) }
};

let matCounter = 0;

/**
 * Creates a Three-to-Two Anime Background Art Cel-Shaded Material
 * built on MeshLambertMaterial so it participates in native Three.js directional shadows,
 * vertex colors, textures, and instancing without WebGL warnings.
 */
export function createCelMaterial({
  color = 0xffffff,
  map = null,
  emissive = 0x000000,
  emissiveIntensity = 1.0,
  transparent = false,
  opacity = 1.0,
  alphaTest = 0.0,
  side = THREE.FrontSide,
  vertexColors = false,
  specularStrength = 0.0,
  specularColor = 0xfff3d6,
  shininess = 36.0,
  rimStrength = 0.28,
  translucency = 0.0,
  receiveCaustics = 0.0,
  receiveStarDots = 0.0,
  shadowTint = 0x5d5d8e,
  warmTint = 0xfff0d2,
  windSway = 0.0,
  depthWrite = true
} = {}) {
  const mat = new THREE.MeshLambertMaterial({
    color,
    map,
    emissive,
    emissiveIntensity,
    transparent,
    opacity,
    alphaTest,
    side,
    vertexColors,
    depthWrite
  });

  const matId = ++matCounter;
  const uSpecColor = new THREE.Color(specularColor);
  const uShadowTint = new THREE.Color(shadowTint);
  const uWarmTint = new THREE.Color(warmTint);

  mat.customProgramCacheKey = () => 'cel75_v1';

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = globalToonUniforms.uTime;
    shader.uniforms.uSunDir = globalToonUniforms.uSunDir;
    shader.uniforms.uCloudCenter = globalToonUniforms.uCloudCenter;
    shader.uniforms.uCloudStrength = globalToonUniforms.uCloudStrength;
    shader.uniforms.uWindWaveX = globalToonUniforms.uWindWaveX;
    shader.uniforms.uWindAmp = globalToonUniforms.uWindAmp;
    shader.uniforms.uStarPos = globalToonUniforms.uStarPos;
    shader.uniforms.uStarGlow = globalToonUniforms.uStarGlow;
    shader.uniforms.uStarRot = globalToonUniforms.uStarRot;

    shader.uniforms.uSpecStrength = { value: specularStrength };
    shader.uniforms.uSpecColor = { value: uSpecColor };
    shader.uniforms.uShininess = { value: shininess };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.uniforms.uTranslucency = { value: translucency };
    shader.uniforms.uReceiveCaustics = { value: receiveCaustics };
    shader.uniforms.uReceiveStarDots = { value: receiveStarDots };
    shader.uniforms.uShadowTint = { value: uShadowTint };
    shader.uniforms.uWarmTint = { value: uWarmTint };
    shader.uniforms.uWindSway = { value: windSway };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        uniform float uTime;
        uniform float uWindWaveX;
        uniform float uWindAmp;
        uniform float uWindSway;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        if (uWindSway > 0.001) {
          vec4 baseWp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            baseWp = instanceMatrix * baseWp;
          #endif
          baseWp = modelMatrix * baseWp;
          float gustDist = abs(baseWp.x - uWindWaveX);
          float localGust = uWindAmp * exp(-gustDist * gustDist * 0.045);
          float breeze = 0.25 + localGust * 1.9;
          float phase = baseWp.x * 0.9 + baseWp.z * 0.7 + uTime * (1.8 + localGust * 2.2);
          float hFactor = clamp(transformed.y + 0.5, 0.0, 3.0);
          transformed.x += sin(phase) * 0.045 * uWindSway * breeze * hFactor;
          transformed.z += cos(phase * 0.83) * 0.032 * uWindSway * breeze * hFactor;
        }`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 celWp = vec4( transformed, 1.0 );
        vec3 celWn = objectNormal;
        #ifdef USE_INSTANCING
          celWp = instanceMatrix * celWp;
          celWn = mat3( instanceMatrix ) * celWn;
        #endif
        celWp = modelMatrix * celWp;
        vWorldPos = celWp.xyz;
        vWorldNormal = normalize( mat3( modelMatrix ) * celWn );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPos;
        varying vec3 vWorldNormal;
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec2 uCloudCenter;
        uniform float uCloudStrength;
        uniform vec3 uStarPos;
        uniform float uStarGlow;
        uniform float uStarRot;
        uniform float uSpecStrength;
        uniform vec3 uSpecColor;
        uniform float uShininess;
        uniform float uRimStrength;
        uniform float uTranslucency;
        uniform float uReceiveCaustics;
        uniform float uReceiveStarDots;
        uniform vec3 uShadowTint;
        uniform vec3 uWarmTint;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        // Moving dappled tree-leaf shadow pattern under ginkgo & corner maples
        float canopyDapple(vec3 wp, float t) {
          vec2 sunProj = wp.xz - uSunDir.xz * (max(wp.y, 0.0) / max(uSunDir.y, 0.25));
          float dGinkgo = length(sunProj - vec2(-0.6, -1.2));
          float dMaple1 = length(sunProj - vec2(-9.6, 8.8));
          float dMaple2 = length(sunProj - vec2(10.2, 4.2));
          float mask = smoothstep(4.6, 1.8, dGinkgo) * 0.85
                     + smoothstep(2.9, 0.9, dMaple1) * 0.7
                     + smoothstep(3.0, 1.0, dMaple2) * 0.7;
          mask = clamp(mask, 0.0, 1.0);
          if (mask < 0.01 || wp.y > 5.2) return 1.0;
          vec2 uv = sunProj * 1.65 + vec2(sin(t * 0.7 + sunProj.y) * 0.14, cos(t * 0.55 + sunProj.x) * 0.14);
          float n = sin(uv.x * 2.4) * cos(uv.y * 2.3) + 0.5 * sin((uv.x + uv.y) * 4.1 + t * 0.9);
          float leafHole = smoothstep(-0.25, 0.35, n);
          return mix(1.0, 0.38 + 0.62 * leafHole, mask * 0.68);
        }

        // Stylized cel-stepped water caustics
        float pondCaustics(vec3 wp, float t) {
          vec2 p = wp.xz * 1.8 + vec2(wp.y * 0.9, -wp.y * 0.6);
          float c1 = sin(p.x * 2.3 + t * 1.4) + cos(p.y * 2.5 - t * 1.1);
          float c2 = sin((p.x - p.y) * 2.9 - t * 1.3);
          float v = abs(c1 + c2 * 0.7);
          return smoothstep(1.45, 1.72, v);
        }

        // Projected constellation light dots from the indoor Star-Globe
        float starConstellationDots(vec3 wp, float rot) {
          vec3 dir = normalize(wp - uStarPos);
          if (dir.y < -0.15) return 0.0;
          float phi = atan(dir.z, dir.x) + rot;
          float theta = acos(clamp(dir.y, -1.0, 1.0));
          vec2 grid = vec2(phi * 4.454, theta * 5.2);
          vec2 cell = floor(grid);
          vec2 f = fract(grid) - 0.5;
          float rnd = hash21(cell);
          if (rnd < 0.58) return 0.0;
          vec2 offset = vec2(fract(rnd * 13.7) - 0.5, fract(rnd * 29.3) - 0.5) * 0.45;
          float d = length(f - offset);
          float dotGlow = smoothstep(0.11, 0.035, d);
          // Subtle constellation line segment on selected cells
          float lineGlow = 0.0;
          if (rnd > 0.82) {
            float ld = abs(f.x * 0.7 - f.y * 0.7) + step(0.36, length(f));
            lineGlow = smoothstep(0.045, 0.01, ld) * 0.35;
          }
          return dotGlow + lineGlow;
        }`
      )
      .replace(
        'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
        `// Extract real shadow-attenuated direct lighting ratio
        float baseLuma = max(dot(diffuseColor.rgb, vec3(0.3333)), 0.06);
        float directRatio = clamp(dot(reflectedLight.directDiffuse, vec3(0.3333)) / (baseLuma * 2.1), 0.0, 1.35);

        // Passing cloud shadow sweep across the diorama base
        float cloudDist = length((vWorldPos.xz - uCloudCenter) * vec2(0.085, 0.11));
        float cloudCover = uCloudStrength * smoothstep(1.25, 0.25, cloudDist);
        float sunVis = 1.0 - cloudCover * 0.72;

        // Dappled canopy shadow
        float dapple = canopyDapple(vWorldPos, uTime);
        float litVal = directRatio * dapple * sunVis;

        // Quantize into crisp 3-step anime cel bands
        float band1 = smoothstep(0.16, 0.23, litVal);
        float band2 = smoothstep(0.50, 0.58, litVal);

        // Cool blue-violet shadow vs warm golden sunlight
        float skyUp = clamp(vWorldNormal.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 shadowCol = diffuseColor.rgb * mix(uShadowTint * 0.82, mix(uShadowTint, vec3(0.82, 0.80, 0.94), 0.42), skyUp);
        vec3 midCol = diffuseColor.rgb * vec3(0.95, 0.88, 0.82);
        vec3 sunCol = diffuseColor.rgb * uWarmTint * 1.16;

        vec3 celLight = mix(shadowCol, midCol, band1);
        celLight = mix(celLight, sunCol, band2);

        // Indoor washitsu ambience: slightly dimmer than bright outdoors except under skylight
        bool isIndoor = (vWorldPos.x < -5.58 && vWorldPos.x > -11.82 && vWorldPos.z < -2.78 && vWorldPos.z > -9.22 && vWorldPos.y < 3.62);
        if (isIndoor) {
          float skylightDist = length(vWorldPos.xz - vec2(-8.7, -6.0));
          float skylightSpot = smoothstep(1.25, 0.55, skylightDist) * sunVis;
          celLight *= mix(0.68, 1.08, skylightSpot);
        }

        // Backlit warm rim light & leaf/petal subsurface translucency
        vec3 viewDirW = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(normalize(vWorldNormal), viewDirW), 0.0, 1.0);
        float backSun = clamp(dot(-uSunDir, viewDirW) * 0.6 + 0.4, 0.0, 1.0);
        float rim = smoothstep(0.56, 0.78, 1.0 - ndotv) * uRimStrength * backSun * sunVis * (0.35 + 0.65 * band1);
        celLight += diffuseColor.rgb * vec3(1.0, 0.80, 0.44) * rim * 0.75;

        if (uTranslucency > 0.01) {
          float backLit = clamp(dot(-normalize(vWorldNormal), uSunDir), 0.0, 1.0);
          celLight += diffuseColor.rgb * vec3(1.15, 0.76, 0.30) * backLit * uTranslucency * sunVis * (0.45 + 0.55 * dapple);
        }

        // Crisp stepped specular highlight (brass, glazed tiles, polished engawa, ceramics)
        if (uSpecStrength > 0.01) {
          vec3 halfW = normalize(uSunDir + viewDirW);
          float specRaw = pow(clamp(dot(normalize(vWorldNormal), halfW), 0.0, 1.0), uShininess);
          float specStep = smoothstep(0.46, 0.56, specRaw) * (0.3 + 0.7 * band1) * sunVis;
          celLight += uSpecColor * specStep * uSpecStrength;
        }

        // Indoor Star-Globe cool cyan-gold glow & ceiling/wall constellation dots
        float starDist = length(vWorldPos - uStarPos);
        if (starDist < 5.2) {
          vec3 toStar = normalize(uStarPos - vWorldPos);
          float starFacing = clamp(dot(normalize(vWorldNormal), toStar) * 0.65 + 0.35, 0.0, 1.0);
          float starAtten = smoothstep(5.0, 0.45, starDist);
          float starStep = 0.45 * smoothstep(0.15, 0.25, starAtten) + 0.55 * smoothstep(0.52, 0.65, starAtten);
          vec3 starHue = mix(vec3(0.32, 0.76, 1.0), vec3(1.0, 0.86, 0.52), 0.28);
          float indoorBoost = isIndoor ? (1.0 + cloudCover * 0.65) : 0.35;
          celLight += starHue * starStep * starFacing * 0.32 * uStarGlow * indoorBoost;

          if (uReceiveStarDots > 0.01 && isIndoor) {
            float dots = starConstellationDots(vWorldPos, uStarRot);
            float dotVis = (0.48 + 0.72 * cloudCover) * uStarGlow * smoothstep(4.9, 1.1, starDist);
            celLight += mix(vec3(0.58, 0.90, 1.0), vec3(1.0, 0.91, 0.65), 0.4) * dots * dotVis * uReceiveStarDots;
          }
        }

        // Water caustics reflected onto tart crust, engawa underside & studio ceiling
        if (uReceiveCaustics > 0.01) {
          float cVal = pondCaustics(vWorldPos, uTime);
          celLight += vec3(0.55, 0.88, 0.96) * cVal * uReceiveCaustics * (0.35 + 0.65 * sunVis) * 0.28;
        }

        vec3 outgoingLight = celLight + totalEmissiveRadiance;`
      );
  };

  return mat;
}

// Shared ink line material for fine hand-drawn architectural anime edges
const inkMaterialCache = new Map();
export function addInkEdges(mesh, { threshold = 32, color = 0x3b2d3b, opacity = 0.38 } = {}) {
  if (!mesh || !mesh.geometry) return null;
  const key = `${color}_${opacity.toFixed(2)}`;
  let lineMat = inkMaterialCache.get(key);
  if (!lineMat) {
    lineMat = new THREE.LineBasicMaterial({
      color,
      transparent: opacity < 0.99,
      opacity,
      depthWrite: false
    });
    inkMaterialCache.set(key, lineMat);
  }
  const edges = new THREE.EdgesGeometry(mesh.geometry, threshold);
  const lines = new THREE.LineSegments(edges, lineMat);
  lines.raycast = () => {};
  mesh.add(lines);
  return lines;
}

// Distance-compensated backface silhouette outline for key organic & hero props
const hullMaterialCache = new Map();
export function addSilhouetteOutline(mesh, { thickness = 0.018, color = 0x362836 } = {}) {
  if (!mesh || !mesh.geometry) return null;
  const key = `${thickness.toFixed(4)}_${color}`;
  let hullMat = hullMaterialCache.get(key);
  if (!hullMat) {
    const col = new THREE.Color(color);
    hullMat = new THREE.ShaderMaterial({
      uniforms: {
        uThickness: { value: thickness },
        uColor: { value: col }
      },
      vertexShader: `
        uniform float uThickness;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float distScale = clamp(-mvPos.z * 0.08, 0.45, 2.2);
          vec3 extruded = position + normalize(normal) * (uThickness * distScale);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        void main() {
          gl_FragColor = vec4(uColor, 1.0);
        }
      `,
      side: THREE.BackSide
    });
    hullMaterialCache.set(key, hullMat);
  }
  const outline = new THREE.Mesh(mesh.geometry, hullMat);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.raycast = () => {};
  mesh.add(outline);
  return outline;
}

/**
 * Custom Anime Sky Dome Shader with late-autumn clear cerulean gradient,
 * warm western sun glow, and drifting hand-painted cirrus clouds.
 */
export function createAnimeSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: globalToonUniforms.uTime,
      uSunDir: globalToonUniforms.uSunDir
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uTime;
      uniform vec3 uSunDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.07 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -0.15, 1.0);

        // Late-autumn afternoon anime sky palette
        vec3 zenith = vec3(0.42, 0.67, 0.88);
        vec3 midSky = vec3(0.67, 0.83, 0.94);
        vec3 horizon = vec3(0.97, 0.88, 0.74);
        vec3 below = vec3(0.86, 0.83, 0.82);

        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.28, h));
        col = mix(col, zenith, smoothstep(0.24, 0.78, h));
        if (h < 0.0) {
          col = mix(horizon, below, smoothstep(0.0, -0.15, h));
        }

        // Warm western afternoon sun glow
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);
        col += vec3(1.0, 0.82, 0.52) * pow(sunAmt, 7.0) * 0.36;
        col += vec3(1.0, 0.94, 0.78) * smoothstep(0.992, 0.998, sunAmt) * 0.75;

        // Wispy high-altitude cirrus clouds (flat cel-stepped painterly strokes)
        if (d.y > 0.06) {
          vec2 skyUv = d.xz / (d.y + 0.24) * 1.4;
          skyUv += vec2(uTime * 0.012, -uTime * 0.008);
          float streak = fbm(vec2(skyUv.x * 1.8, skyUv.y * 0.65));
          float wisp = fbm(vec2(skyUv.x * 3.4 + streak * 1.2, skyUv.y * 1.2));
          float cloudMask = smoothstep(0.58, 0.68, streak * 0.65 + wisp * 0.45) * smoothstep(0.06, 0.24, d.y);
          float cloudHighlight = smoothstep(0.67, 0.74, streak * 0.65 + wisp * 0.45);
          vec3 cloudShadowCol = vec3(0.88, 0.87, 0.91);
          vec3 cloudLitCol = vec3(1.0, 0.96, 0.89);
          col = mix(col, mix(cloudShadowCol, cloudLitCol, cloudHighlight), cloudMask * 0.72);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

/**
 * Translucent Blue Fruit-Jelly Pond Water Shader with flat-shaded anime reflections,
 * stepped specular sparkles, gust wavelets, and leaf-impact ripples.
 */
export function createJellyWaterMaterial({ isCrossSection = false } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: globalToonUniforms.uTime,
      uSunDir: globalToonUniforms.uSunDir,
      uCloudCenter: globalToonUniforms.uCloudCenter,
      uCloudStrength: globalToonUniforms.uCloudStrength,
      uWindWaveX: globalToonUniforms.uWindWaveX,
      uWindAmp: globalToonUniforms.uWindAmp,
      uRipple1: globalToonUniforms.uRipple1,
      uRipple2: globalToonUniforms.uRipple2,
      uRipple3: globalToonUniforms.uRipple3,
      uIsSection: { value: isCrossSection ? 1.0 : 0.0 }
    },
    vertexShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying vec3 vNormalW;
      uniform float uTime;
      uniform float uIsSection;
      void main() {
        vUv = uv;
        vec3 pos = position;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        if (uIsSection < 0.5) {
          float wave = sin(wp.x * 1.9 + uTime * 1.6) * 0.014 + cos(wp.z * 2.2 - uTime * 1.3) * 0.012;
          wp.y += wave;
        }
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      varying vec2 vUv;
      varying vec3 vNormalW;
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec2 uCloudCenter;
      uniform float uCloudStrength;
      uniform float uWindWaveX;
      uniform float uWindAmp;
      uniform vec4 uRipple1;
      uniform vec4 uRipple2;
      uniform vec4 uRipple3;
      uniform float uIsSection;

      float evalRipple(vec2 xz, vec4 rip, float t) {
        float age = t - rip.z;
        if (age < 0.0 || age > 3.2 || rip.w <= 0.0) return 0.0;
        float r = length(xz - rip.xy);
        float ringR = age * 0.72;
        float band = smoothstep(0.09, 0.02, abs(r - ringR)) + 0.55 * smoothstep(0.07, 0.015, abs(r - ringR * 0.62));
        return band * (1.0 - age / 3.2) * rip.w;
      }

      void main() {
        float cloudDist = length((vWorldPos.xz - uCloudCenter) * vec2(0.085, 0.11));
        float sunVis = 1.0 - uCloudStrength * smoothstep(1.25, 0.25, cloudDist) * 0.65;

        if (uIsSection > 0.5) {
          // Vertical jelly cross-section face: clear aqua top -> deeper cerulean base + crisp top meniscus line
          float depthT = clamp((vWorldPos.y + 0.95) / 1.02, 0.0, 1.0);
          vec3 deepJelly = vec3(0.16, 0.54, 0.74);
          vec3 topJelly = vec3(0.42, 0.83, 0.94);
          vec3 col = mix(deepJelly, topJelly, depthT);
          // Subtle cel highlight bands inside jelly
          float band = smoothstep(0.48, 0.55, sin(vWorldPos.x * 2.2 + vWorldPos.y * 4.0 + uTime * 0.9));
          col += vec3(0.12, 0.22, 0.26) * band * 0.35 * sunVis;
          float topRim = smoothstep(0.88, 0.97, depthT);
          col = mix(col, vec3(0.86, 0.98, 1.0), topRim * 0.72);
          gl_FragColor = vec4(col, 0.54);
          return;
        }

        // Top jelly water surface: flat-shaded color-block reflections + crisp sparkles
        vec2 p = vWorldPos.xz;
        float gustDist = abs(p.x - uWindWaveX);
        float gust = uWindAmp * exp(-gustDist * gustDist * 0.05);

        vec2 warp = vec2(
          sin(p.y * 2.6 + uTime * 1.5) * (0.14 + gust * 0.18),
          cos(p.x * 2.4 - uTime * 1.3) * (0.14 + gust * 0.18)
        );
        vec2 rp = p + warp;

        vec3 waterBase = vec3(0.28, 0.73, 0.88);
        // Flat color-blocked anime reflection patches (golden ginkgo & crimson pine/maple & sky)
        float ginkgoRefl = step(length((rp - vec2(-0.8, 7.3)) * vec2(0.48, 0.75)), 1.25);
        float skyRefl = step(0.32, sin(rp.x * 1.15 + rp.y * 0.85));
        vec3 col = mix(waterBase, vec3(0.48, 0.84, 0.95), skyRefl * 0.45);
        col = mix(col, vec3(0.82, 0.85, 0.56), ginkgoRefl * 0.28 * sunVis);

        // Crisp cel-shaded wave highlights & wind wavelets
        float sparkleWave = sin(p.x * 4.4 + uTime * 2.1) * cos(p.y * 4.1 - uTime * 1.7);
        float sparkle = step(0.68 - gust * 0.22, sparkleWave) * sunVis;
        col = mix(col, vec3(0.93, 0.99, 1.0), sparkle * 0.65);

        if (gust > 0.08) {
          float fineRip = step(0.55, sin(p.x * 14.0 + uTime * 9.0 + sin(p.y * 6.0)));
          col = mix(col, vec3(0.82, 0.96, 1.0), fineRip * gust * 0.42);
        }

        // Leaf impact expanding ripple rings
        float rip = evalRipple(p, uRipple1, uTime)
                  + evalRipple(p, uRipple2, uTime)
                  + evalRipple(p, uRipple3, uTime);
        col = mix(col, vec3(0.95, 1.0, 1.0), clamp(rip, 0.0, 1.0) * 0.78);

        // Jelly shore foam/meniscus ring
        float shoreDist = length(p - vec2(-0.2, 9.4));
        float shoreHighlight = smoothstep(3.45, 3.68, shoreDist);
        col = mix(col, vec3(0.85, 0.97, 1.0), shoreHighlight * 0.42);

        gl_FragColor = vec4(col, 0.64);
      }
    `
  });
}

/**
 * Glowing Celestial Planet Core Shader for the Star-Globe
 */
export function createStarPlanetMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: globalToonUniforms.uTime,
      uStarGlow: globalToonUniforms.uStarGlow
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vPosObj;
      varying vec3 vViewPos;
      void main() {
        vPosObj = position;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalV;
      varying vec3 vPosObj;
      varying vec3 vViewPos;
      uniform float uTime;
      uniform float uStarGlow;
      void main() {
        vec3 p = normalize(vPosObj);
        float flow1 = sin(p.y * 7.0 + uTime * 1.1 + sin(p.x * 5.0 - uTime * 0.7) * 1.5);
        float flow2 = cos(p.x * 6.0 - p.z * 5.0 + uTime * 0.85);
        float bandA = smoothstep(0.05, 0.25, flow1 * 0.6 + flow2 * 0.4);
        float bandB = smoothstep(0.55, 0.72, flow1 * 0.5 - flow2 * 0.5);

        vec3 deepAzure = vec3(0.18, 0.56, 0.86);
        vec3 brightCyan = vec3(0.52, 0.90, 1.0);
        vec3 paleGold = vec3(1.0, 0.91, 0.62);

        vec3 col = mix(deepAzure, brightCyan, bandA);
        col = mix(col, paleGold, bandB * 0.75);

        float fres = pow(1.0 - clamp(dot(normalize(vNormalV), normalize(vViewPos)), 0.0, 1.0), 2.0);
        col = mix(col, paleGold, fres * 0.65);
        col *= (0.95 + (uStarGlow - 1.0) * 0.55);

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
}

/**
 * Soft Cel-Shaded Volumetric Sunbeam Cone Material
 */
export function createSunbeamMaterial({ color = 0xffe4a3, baseOpacity = 0.16 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uBaseOpacity: { value: baseOpacity },
      uCloudStrength: globalToonUniforms.uCloudStrength
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      uniform vec3 uColor;
      uniform float uBaseOpacity;
      uniform float uCloudStrength;
      void main() {
        float edgeFade = pow(abs(dot(normalize(vNormalV), normalize(vViewPos))), 1.45);
        float vFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
        float celStep = 0.45 + 0.55 * smoothstep(0.35, 0.65, edgeFade);
        float sunVis = 1.0 - uCloudStrength * 0.78;
        float alpha = uBaseOpacity * edgeFade * vFade * celStep * sunVis;
        gl_FragColor = vec4(uColor, alpha);
      }
    `
  });
}
