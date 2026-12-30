import * as THREE from './vendor/three.module.min.js';

export const SUN_DIR = new THREE.Vector3(0.38, 0.83, 0.41).normalize();

export const MAT = {
  PAINT: 0.0,
  TILE: 1.0,
  SLIDE: 2.0,
  WOOD: 3.0,
  SAND: 4.0,
  ROCK: 5.0,
  FOLIAGE: 6.0,
  CLOTH: 7.0,
  EMISSIVE: 8.0,
  MICRO: 9.0,
};

export const PALETTE = {
  // Primary summer anime whites & sky blues
  WHITE: 0xfffdf9,
  WHITE_SOFT: 0xf3f9ff,
  WHITE_WARM: 0xfcf7ee,
  SKY_LIGHT: 0x7fd8ff,
  SKY: 0x2eb6ff,
  SKY_DEEP: 0x138be0,
  CYAN_BRIGHT: 0x39dcff,
  CYAN_ICE: 0xc2f4ff,

  // Accents: lemon yellow, mint green, sakura pink, soft lavender, apricot
  LEMON: 0xffda3d,
  LEMON_SOFT: 0xfff099,
  APRICOT: 0xff9b42,
  CORAL: 0xff6b7a,
  MINT: 0x37dfb4,
  MINT_SOFT: 0x9bf5dc,
  SAKURA: 0xff7da8,
  SAKURA_SOFT: 0xffb8cf,
  LAVENDER: 0xb18dff,
  LAVENDER_SOFT: 0xd9c8ff,
  NAVY_DARK: 0x26396b,

  // Plaza, deck & pool tiles
  TILE_CREAM: 0xf7fbff,
  TILE_AQUA: 0xd4f2ff,
  TILE_BLUE: 0x9be2ff,
  TILE_YELLOW: 0xfff2b2,
  POOL_FLOOR_SHALLOW: 0x8ef2ff,
  POOL_FLOOR_MID: 0x56defc,
  POOL_FLOOR_DEEP: 0x2ec2f2,
  POOL_WALL: 0xdff7ff,

  // Natural materials: sand, timber, rock, tropical foliage
  SAND: 0xfbf2df,
  SAND_WARM: 0xf4e6cb,
  WOOD_LIGHT: 0xebc292,
  WOOD: 0xdca974,
  WOOD_DARK: 0xc28c58,
  ROCK_LIGHT: 0xb8bec9,
  ROCK: 0x9ea5b3,
  ROCK_DARK: 0x858d9c,
  ROCK_WET: 0x6d7788,

  GRASS_SUN: 0x86e64e,
  GRASS: 0x6ed446,
  LEAF_BRIGHT: 0x9cf056,
  LEAF_MID: 0x5fd143,
  LEAF_DEEP: 0x36b24a,
  TRUNK: 0xc89a6c,
  TRUNK_DARK: 0xb08256,

  // Glowing accents
  NEON_CYAN: 0x52f7ff,
  NEON_PINK: 0xff6ec4,
  NEON_GOLD: 0xffe44d,
  NEON_VIOLET: 0xc18cff,
  GLASS_TINT: 0xb8f0ff,
};

const DEPTH_PACK_VERT = `
varying float vNormDepth;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec4 vp = viewMatrix * wp;
  gl_Position = projectionMatrix * vp;
  vNormDepth = gl_Position.z * 0.5 + 0.5;
}
`;

const DEPTH_PACK_FRAG = `
varying float vNormDepth;
vec4 packDepth(const in float depth) {
  const vec4 bitShift = vec4(16777216.0, 65536.0, 256.0, 1.0);
  const vec4 bitMask = vec4(0.0, 1.0 / 256.0, 1.0 / 256.0, 1.0 / 256.0);
  vec4 res = fract(depth * bitShift);
  res -= res.xxyz * bitMask;
  return res;
}
void main() {
  gl_FragColor = packDepth(clamp(vNormDepth, 0.0, 1.0));
}
`;

export function createSunShadowRig() {
  const target = new THREE.WebGLRenderTarget(2048, 2048, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true,
    stencilBuffer: false,
  });

  const cam = new THREE.OrthographicCamera(-210, 210, 185, -185, 10, 520);
  const center = new THREE.Vector3(0, 8, -10);
  cam.position.copy(center).addScaledVector(SUN_DIR, 260);
  cam.lookAt(center);
  cam.updateMatrixWorld(true);
  cam.updateProjectionMatrix();

  const shadowMatrix = new THREE.Matrix4();
  shadowMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);

  const depthMat = new THREE.ShaderMaterial({
    vertexShader: DEPTH_PACK_VERT,
    fragmentShader: DEPTH_PACK_FRAG,
    side: THREE.DoubleSide,
  });

  return {
    target,
    camera: cam,
    shadowMatrix,
    bake(renderer, meshes) {
      const tempScene = new THREE.Scene();
      const clones = [];
      for (const m of meshes) {
        if (!m || !m.geometry) continue;
        const proxy = new THREE.Mesh(m.geometry, depthMat);
        proxy.matrixAutoUpdate = false;
        m.updateMatrixWorld(true);
        proxy.matrix.copy(m.matrixWorld);
        proxy.matrixWorld.copy(m.matrixWorld);
        tempScene.add(proxy);
        clones.push(proxy);
      }
      const prevTarget = renderer.getRenderTarget();
      const prevClearColor = new THREE.Color();
      renderer.getClearColor(prevClearColor);
      const prevClearAlpha = renderer.getClearAlpha();

      renderer.setRenderTarget(target);
      renderer.setClearColor(0xffffff, 1.0);
      renderer.clear(true, true, false);
      renderer.render(tempScene, cam);

      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClearColor, prevClearAlpha);
    },
  };
}

const COMMON_GLSL = `
uniform float uTime;
uniform vec3 uSunDir;
uniform sampler2D uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uWaveEventAmp;
uniform float uWaveEventTime;
uniform float uFastShadow;

float unpackDepth(const in vec4 rgbaDepth) {
  const vec4 bitShift = vec4(1.0 / 16777216.0, 1.0 / 65536.0, 1.0 / 256.0, 1.0);
  return dot(rgbaDepth, bitShift);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float cloudShadowMask(vec2 xz, float t) {
  vec2 uv = xz * 0.0085 + vec2(-t * 0.014, t * 0.008);
  float n1 = valueNoise(uv);
  float c = (uFastShadow > 0.5) ? n1 : (n1 * 0.68 + valueNoise(uv * 2.1 + 3.7) * 0.32);
  return 1.0 - 0.19 * smoothstep(0.56, 0.78, c);
}

float sampleSunShadow(vec3 worldPos, vec3 N) {
  vec4 sc = uShadowMatrix * vec4(worldPos + N * 0.18, 1.0);
  vec3 proj = sc.xyz / sc.w;
  vec2 uv = proj.xy * 0.5 + 0.5;
  float current = proj.z * 0.5 + 0.5;
  if (uv.x < 0.002 || uv.x > 0.998 || uv.y < 0.002 || uv.y > 0.998 || current > 0.998) {
    return 1.0;
  }
  float bias = 0.0018;
  if (uFastShadow > 0.5) {
    float d0 = unpackDepth(texture2D(uShadowMap, uv));
    return (current - bias <= d0) ? 1.0 : 0.0;
  }
  float texel = 1.0 / 2048.0;
  float lit = 0.0;
  vec2 offsets[5];
  offsets[0] = vec2(0.0, 0.0);
  offsets[1] = vec2(-1.1, -0.5) * texel;
  offsets[2] = vec2(1.1, -0.4) * texel;
  offsets[3] = vec2(-0.5, 1.1) * texel;
  offsets[4] = vec2(0.6, 1.1) * texel;
  for (int i = 0; i < 5; i++) {
    float d = unpackDepth(texture2D(uShadowMap, uv + offsets[i]));
    lit += (current - bias <= d) ? 1.0 : 0.0;
  }
  return lit * 0.2;
}

float causticPattern(vec2 p, float t) {
  vec2 uv1 = p * 0.72 + vec2(t * 0.45, -t * 0.32);
  vec2 uv2 = p * 0.85 + vec2(-t * 0.38, t * 0.41);
  float v1 = abs(sin(uv1.x + sin(uv1.y * 1.3)) * cos(uv1.y + cos(uv1.x * 1.2)));
  float v2 = abs(sin(uv2.x * 1.1 - cos(uv2.y)) * cos(uv2.y * 1.15 + sin(uv2.x)));
  float c = pow(1.0 - min(v1, v2), 4.5);
  return clamp(c, 0.0, 1.0);
}

vec3 applyAerialPerspective(vec3 col, vec3 worldPos, vec3 camPos) {
  float dist = length(worldPos - camPos);
  float haze = smoothstep(230.0, 760.0, dist) * 0.62;
  vec3 horizonTint = vec3(0.76, 0.92, 1.0);
  return mix(col, horizonTint, haze);
}
`;

const VOXEL_VERT = `
attribute float aMat;
attribute float aAO;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vColor;
varying float vMat;
varying float vAO;

uniform float uTime;

void main() {
  vec3 pos = position;
  vec3 nrm = normal;
  float matId = aMat;

  #ifdef USE_COLOR
    vColor = color;
  #else
    vColor = vec3(1.0);
  #endif
  #ifdef USE_INSTANCING_COLOR
    vColor *= instanceColor;
  #endif

  vec4 wp = vec4(pos, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
    mat3 im = mat3(instanceMatrix);
    nrm = normalize(im * nrm);
  #endif
  wp = modelMatrix * wp;
  nrm = normalize(mat3(modelMatrix) * nrm);

  // Subtle deterministic wind sway for foliage (6.0) and cloth/flags/umbrellas (7.0)
  if (abs(matId - 6.0) < 0.4) {
    float sway = sin(uTime * 1.85 + wp.x * 0.22 + wp.z * 0.19) * 0.11
               + cos(uTime * 2.6 + wp.z * 0.35) * 0.04;
    wp.x += sway;
    wp.z += sway * 0.55;
  } else if (abs(matId - 7.0) < 0.4) {
    float flutter = sin(uTime * 3.8 + wp.x * 0.65 + wp.y * 0.5 + wp.z * 0.6) * 0.075;
    wp.x += flutter;
    wp.z += flutter * 0.7;
  }

  vWorldPos = wp.xyz;
  vWorldNormal = nrm;
  vMat = matId;
  vAO = aAO;

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const VOXEL_FRAG = `
${COMMON_GLSL}

uniform float uOpacity;
uniform float uIsTranslucent;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vColor;
varying float vMat;
varying float vAO;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float matId = floor(vMat + 0.5);

  // Emissive material (LEDs, crystals, neon rings)
  if (abs(matId - 8.0) < 0.4) {
    float pulse = 0.92 + 0.12 * sin(uTime * 3.4 + vWorldPos.x * 0.4 + vWorldPos.z * 0.4);
    vec3 emCol = vColor * (1.28 * pulse);
    emCol = applyAerialPerspective(emCol, vWorldPos, cameraPosition);
    gl_FragColor = vec4(emCol, uOpacity);
    return;
  }

  // Pick 2D plane coordinates aligned with voxel face normal
  vec3 absN = abs(N);
  vec2 planeCoord;
  float faceHashBias = 0.0;
  if (absN.y >= absN.x && absN.y >= absN.z) {
    planeCoord = vWorldPos.xz;
    faceHashBias = 1.7;
  } else if (absN.x >= absN.z) {
    planeCoord = vWorldPos.zy;
    faceHashBias = 3.1;
  } else {
    planeCoord = vWorldPos.xy;
    faceHashBias = 5.3;
  }

  float voxSize = (abs(matId - 9.0) < 0.4) ? 0.125 : 0.25;
  vec2 cellUv = planeCoord / voxSize;
  vec2 cellId = floor(cellUv + 0.0005);
  vec2 cellFrac = fract(cellUv);

  // Anti-aliased distance fade for per-voxel micro-variation & seam AO
  vec2 fw = fwidth(cellUv);
  float pixelFootprint = max(fw.x, fw.y);
  float detailVis = 1.0 - smoothstep(0.28, 0.92, pixelFootprint);

  // Subtle per-voxel luminance difference (clean flat blocks up close, crisp silhouette far)
  float cellRand = hash21(cellId + faceHashBias);
  float voxelJitter = (cellRand - 0.5) * 0.052 * detailVis;

  // Soft voxel seam micro-AO
  vec2 edgeDist = min(cellFrac, 1.0 - cellFrac);
  float minEdge = min(edgeDist.x, edgeDist.y);
  float seamWidth = max(0.055, pixelFootprint * 0.85);
  float seamAO = mix(1.0, 0.925 + 0.075 * smoothstep(0.0, seamWidth, minEdge), detailVis);

  vec3 baseCol = clamp(vColor * (1.0 + voxelJitter), 0.0, 1.15);

  // Material-specific texture touches
  float specPower = 36.0;
  float specStrength = 0.10;

  if (abs(matId - 1.0) < 0.4) {
    // Glazed ceramic tile: crisp larger 0.5m tile grout + wet specular + underwater caustics
    vec2 tileFrac = fract(vWorldPos.xz * 2.0);
    float tileLine = min(min(tileFrac.x, 1.0 - tileFrac.x), min(tileFrac.y, 1.0 - tileFrac.y));
    float groutVis = 1.0 - smoothstep(0.25, 0.95, max(fwidth(vWorldPos.x * 2.0), fwidth(vWorldPos.z * 2.0)));
    baseCol *= mix(1.0, 0.94 + 0.06 * smoothstep(0.0, 0.07, tileLine), groutVis);
    specStrength = 0.24;
    specPower = 54.0;
    // Underwater caustics on submerged pool floors & walls
    if (vWorldPos.y < 0.14) {
      float depthFactor = smoothstep(0.14, -0.35, vWorldPos.y);
      float caust = causticPattern(vWorldPos.xz, uTime);
      baseCol = mix(baseCol, baseCol * vec3(0.84, 0.98, 1.05) + vec3(0.16, 0.28, 0.32) * caust, depthFactor * 0.85);
    }
  } else if (abs(matId - 2.0) < 0.4) {
    // Glossy wet fiberglass waterslide
    specStrength = 0.52;
    specPower = 68.0;
  } else if (abs(matId - 4.0) < 0.4) {
    // Creamy off-white beach sand with mineral sparkle & wet shoreline band
    baseCol *= (0.985 + 0.035 * cellRand);
    // Wet sand wash zone at wave pool beach edge (z in [13, 18.5], |x| < 53)
    if (abs(vWorldPos.x) < 53.5 && vWorldPos.z > 12.0 && vWorldPos.z < 20.0 && vWorldPos.y < 0.85) {
      float washReach = 15.2 + uWaveEventAmp * (2.6 * (0.5 + 0.5 * sin(uTime * 1.9)));
      float wetMask = 1.0 - smoothstep(washReach - 1.2, washReach + 0.8, vWorldPos.z);
      baseCol = mix(baseCol, baseCol * vec3(0.87, 0.91, 0.95), wetMask * 0.65);
      specStrength = mix(0.08, 0.34, wetMask);
    }
  } else if (abs(matId - 5.0) < 0.4) {
    // Rock cliffs: wet darker sheen near lower water levels
    float wetRock = 1.0 - smoothstep(0.2, 2.2, vWorldPos.y);
    baseCol = mix(baseCol, baseCol * vec3(0.80, 0.86, 0.93), wetRock * 0.55);
    specStrength = mix(0.08, 0.28, wetRock);
  } else if (abs(matId - 6.0) < 0.4) {
    // Tropical foliage: sunlit yellow-green tops -> cool blue-green undersides
    vec3 warmLeaf = baseCol * vec3(1.07, 1.06, 0.86);
    vec3 coolLeaf = baseCol * vec3(0.76, 0.95, 1.04);
    baseCol = mix(coolLeaf, warmLeaf, clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
    specStrength = 0.14;
  }

  // Summer afternoon anime lighting: soft contrast, luminous lavender-blue shadows
  float ndl = dot(N, uSunDir);
  float sunWrap = smoothstep(-0.18, 0.55, ndl);
  float shadowMapVal = (uIsTranslucent > 0.5) ? 1.0 : sampleSunShadow(vWorldPos, N);
  float cloudVal = cloudShadowMask(vWorldPos.xz, uTime);
  float directLit = sunWrap * (0.32 + 0.68 * shadowMapVal) * cloudVal;

  // Sky hemisphere light + cyan bounce light from pools & white decks underneath
  vec3 sunLightCol = vec3(1.05, 1.02, 0.96);
  vec3 skyShadowCol = vec3(0.73, 0.83, 0.98);
  vec3 cyanBounceCol = vec3(0.56, 0.91, 0.99);

  float skyUp = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
  float bounceDown = clamp(-N.y, 0.0, 1.0) * 0.34 + (1.0 - abs(N.y)) * 0.10;

  vec3 lightAccum = mix(skyShadowCol * (0.84 + 0.14 * skyUp), sunLightCol * 1.06, directLit);
  lightAccum += cyanBounceCol * bounceDown * 0.42;

  // Combined vertex cavity AO & voxel seam AO (kept luminous so no dark dirty shadows)
  float ao = mix(0.78, 1.0, clamp(vAO, 0.0, 1.0)) * seamAO;
  vec3 litCol = baseCol * lightAccum * ao;

  // Crisp anime skyward rim light to separate slides, towers & canopies from background
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  float skyRim = fresnel * smoothstep(-0.1, 0.75, N.y) * 0.24;
  litCol += vec3(0.82, 0.96, 1.0) * skyRim;

  // Bright anime specular & sun sparkle glints on glossy surfaces
  vec3 H = normalize(uSunDir + V);
  float spec = pow(max(dot(N, H), 0.0), specPower) * specStrength * (0.35 + 0.65 * directLit);
  if (abs(matId - 2.0) < 0.4) {
    // Extra crisp fiberglass highlight ribbon
    spec += smoothstep(0.955, 0.992, max(dot(N, H), 0.0)) * 0.38 * cloudVal;
  }
  litCol += vec3(1.0, 0.99, 0.96) * spec;

  if (uIsTranslucent > 0.5) {
    // Clear acrylic tube: brighter Fresnel glass edge highlight
    litCol = mix(litCol, vec3(0.94, 0.99, 1.0), fresnel * 0.55);
  }

  litCol = applyAerialPerspective(litCol, vWorldPos, cameraPosition);

  float alpha = (uIsTranslucent > 0.5) ? clamp(uOpacity + fresnel * 0.28 + spec * 0.45, 0.25, 0.88) : uOpacity;
  gl_FragColor = vec4(litCol, alpha);
}
`;

export function createVoxelMaterial(sharedUniforms, { translucent = false, opacity = 1.0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uShadowMap: sharedUniforms.uShadowMap,
      uShadowMatrix: sharedUniforms.uShadowMatrix,
      uWaveEventAmp: sharedUniforms.uWaveEventAmp,
      uWaveEventTime: sharedUniforms.uWaveEventTime,
      uOpacity: { value: opacity },
      uIsTranslucent: { value: translucent ? 1.0 : 0.0 },
    },
    vertexShader: VOXEL_VERT,
    fragmentShader: VOXEL_FRAG,
    vertexColors: true,
    transparent: translucent,
    depthWrite: !translucent,
    side: translucent ? THREE.DoubleSide : THREE.FrontSide,
    extensions: { derivatives: true },
  });
}

const WATER_VERT = `
attribute float aDepth;
attribute float aZone;

varying vec3 vWorldPos;
varying float vDepth;
varying float vZone;
varying float vWaveCrest;
varying vec3 vNormalApprox;

uniform float uTime;
uniform float uWaveEventAmp;
uniform float uWaveEventTime;

vec2 evalWaveHeightAndSlope(vec3 p, float zone, float depth) {
  float h = 0.0;
  float dz = 0.0;
  float crest = 0.0;

  if (abs(zone - 0.0) < 0.3) {
    // Super Wave Pool: gentle ambient swell + periodic 5-wave progressive set
    float ambient = sin(p.z * 0.34 - uTime * 2.1 + cos(p.x * 0.12)) * 0.06
                  + cos(p.x * 0.28 + uTime * 1.6) * 0.035;
    // Progressive wave train traveling from z=-28 to z=+20
    float travel = (p.z + 28.0) - uWaveEventTime * 7.2;
    float shoal = smoothstep(-28.0, 12.0, p.z) * (1.0 - smoothstep(15.0, 21.0, p.z));
    float trainEnv = exp(-pow(travel * 0.055, 2.0)) * uWaveEventAmp;
    float phase = (p.z * 0.52 - uTime * 3.85) + 0.18 * sin(p.x * 0.08);
    // Steepening asymmetric wave profile
    float s = sin(phase);
    float steep = s + 0.32 * sin(2.0 * phase);
    float waveH = steep * (0.28 + 0.42 * shoal) * trainEnv;
    h = ambient + waveH;
    dz = cos(phase) * 0.52 * (0.28 + 0.42 * shoal) * trainEnv;
    crest = clamp(smoothstep(0.32, 0.95, s) * trainEnv * (0.45 + 0.75 * shoal), 0.0, 1.0);
  } else if (abs(zone - 1.0) < 0.3) {
    // Lazy river ripples
    h = sin(p.x * 0.55 + uTime * 2.4) * 0.032 + cos(p.z * 0.55 - uTime * 2.1) * 0.032;
  } else if (abs(zone - 4.0) < 0.3) {
    // Exterior ocean bay swell
    h = sin(p.z * 0.09 + p.x * 0.05 + uTime * 1.15) * 0.22
      + cos(p.x * 0.14 - uTime * 0.9) * 0.12;
    crest = smoothstep(0.24, 0.34, h) * 0.35;
  } else {
    // Splash pools, activity pool, hot springs
    h = sin(p.x * 0.75 + uTime * 2.8) * 0.028 + cos(p.z * 0.72 - uTime * 2.5) * 0.028;
  }
  return vec2(h, crest);
}

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec2 wc = evalWaveHeightAndSlope(wp.xyz, aZone, aDepth);
  vec2 wcX = evalWaveHeightAndSlope(wp.xyz + vec3(0.45, 0.0, 0.0), aZone, aDepth);
  vec2 wcZ = evalWaveHeightAndSlope(wp.xyz + vec3(0.0, 0.0, 0.45), aZone, aDepth);

  wp.y += wc.x;
  vec3 dx = vec3(0.45, wcX.x - wc.x, 0.0);
  vec3 dz = vec3(0.0, wcZ.x - wc.x, 0.45);
  vNormalApprox = normalize(cross(dz, dx));

  vWorldPos = wp.xyz;
  vDepth = aDepth;
  vZone = aZone;
  vWaveCrest = wc.y;

  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WATER_FRAG = `
${COMMON_GLSL}

varying vec3 vWorldPos;
varying float vDepth;
varying float vZone;
varying float vWaveCrest;
varying vec3 vNormalApprox;

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);

  // High-frequency normal perturbation for dancing summer water ripples & sun glints
  float flowScale = (abs(vZone - 4.0) < 0.3) ? 0.25 : 1.15;
  vec2 p = vWorldPos.xz * flowScale;
  float r1 = sin(p.x * 2.3 + uTime * 2.7 + sin(p.y * 1.7 - uTime * 1.9));
  float r2 = cos(p.y * 2.6 - uTime * 2.4 + cos(p.x * 1.9 + uTime * 2.1));
  vec3 rippleN = normalize(vNormalApprox + vec3(r1 * 0.085, 0.0, r2 * 0.085));

  // Depth-based crystal cyan-to-saturated-azure absorption
  vec3 shallowCol = vec3(0.32, 0.93, 0.98);
  vec3 midCol     = vec3(0.11, 0.75, 0.97);
  vec3 deepCol    = vec3(0.05, 0.50, 0.90);

  if (abs(vZone - 3.0) < 0.3) {
    // Hot springs: slightly warmer mint-turquoise
    shallowCol = vec3(0.38, 0.96, 0.90);
    midCol = vec3(0.18, 0.84, 0.86);
  } else if (abs(vZone - 4.0) < 0.3) {
    // Ocean bay: turquoise near coast -> deep summer sea blue offshore
    shallowCol = vec3(0.22, 0.88, 0.92);
    midCol = vec3(0.08, 0.66, 0.89);
    deepCol = vec3(0.05, 0.44, 0.82);
  }

  float dMid = smoothstep(0.25, 1.5, vDepth);
  float dDeep = smoothstep(1.4, 4.2, vDepth);
  vec3 waterCol = mix(shallowCol, midCol, dMid);
  waterCol = mix(waterCol, deepCol, dDeep);

  // Subtle caustic glow scattered within shallow water volume
  if (abs(vZone - 4.0) > 0.3) {
    float c = causticPattern(vWorldPos.xz * 0.9, uTime);
    waterCol += vec3(0.14, 0.24, 0.26) * c * (1.0 - dDeep * 0.7);
  }

  // Fresnel reflection of summer azure sky & bright white cumulus clouds
  float fresnel = pow(1.0 - clamp(dot(rippleN, V), 0.0, 1.0), 3.4);
  vec3 R = reflect(-V, rippleN);
  float cloudRefl = smoothstep(0.55, 0.82, valueNoise(R.xz / max(0.18, R.y + 0.35) * 1.4 + uTime * 0.02));
  vec3 skyRefl = mix(vec3(0.45, 0.82, 1.0), vec3(0.98, 0.99, 1.0), cloudRefl * 0.65);
  waterCol = mix(waterCol, skyRefl, clamp(fresnel * 0.72 + 0.08, 0.0, 0.82));

  // Sun shadow & drifting cloud shadow modulation
  float sunVis = (abs(vZone - 4.0) < 0.3) ? 1.0 : (0.55 + 0.45 * sampleSunShadow(vWorldPos, vec3(0.0, 1.0, 0.0)));
  float cloudVal = cloudShadowMask(vWorldPos.xz, uTime);
  waterCol *= (0.76 + 0.28 * sunVis * cloudVal);

  // Dense sparkling white sun glints on sunlit wave peaks
  vec3 H = normalize(uSunDir + V);
  float specBroad = pow(max(dot(rippleN, H), 0.0), 90.0) * 0.65;
  float glintNoise = hash21(floor(vWorldPos.xz * 3.5) + floor(uTime * 5.0) * 0.13);
  float sparkle = pow(max(dot(rippleN, H), 0.0), 220.0) * step(0.42, glintNoise) * 1.65;
  waterCol += vec3(1.0, 0.99, 0.97) * (specBroad + sparkle) * sunVis * cloudVal;

  // White-cyan foam tint along rolling wave crests
  waterCol = mix(waterCol, vec3(0.93, 0.99, 1.0), vWaveCrest * 0.78);

  waterCol = applyAerialPerspective(waterCol, vWorldPos, cameraPosition);

  // Transparent in shallows so voxel pool floor & caustics show clearly through
  float baseAlpha = (abs(vZone - 4.0) < 0.3)
    ? mix(0.72, 0.96, smoothstep(0.3, 3.5, vDepth))
    : mix(0.42, 0.80, smoothstep(0.15, 2.6, vDepth));
  float alpha = clamp(baseAlpha + fresnel * 0.22 + vWaveCrest * 0.3 + specBroad * 0.35, 0.38, 0.97);

  gl_FragColor = vec4(waterCol, alpha);
}
`;

export function createWaterMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: sharedUniforms.uSunDir,
      uShadowMap: sharedUniforms.uShadowMap,
      uShadowMatrix: sharedUniforms.uShadowMatrix,
      uWaveEventAmp: sharedUniforms.uWaveEventAmp,
      uWaveEventTime: sharedUniforms.uWaveEventTime,
    },
    vertexShader: WATER_VERT,
    fragmentShader: WATER_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  });
}

const SKY_VERT = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = `
uniform vec3 uSunDir;
uniform float uTime;
varying vec3 vDir;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.2);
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

void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, 0.0, 1.0);

  // Saturated summer azure zenith -> soft luminous cyan-white horizon
  vec3 zenithCol  = vec3(0.09, 0.54, 0.96);
  vec3 midSkyCol  = vec3(0.32, 0.77, 1.00);
  vec3 horizonCol = vec3(0.84, 0.96, 1.00);

  vec3 col = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.24, h));
  col = mix(col, zenithCol, smoothstep(0.20, 0.78, h));

  // Delicate high-altitude cirrus wisps
  if (h > 0.14) {
    vec2 cuv = d.xz / (h + 0.18) * 1.35 + vec2(uTime * 0.006, -uTime * 0.004);
    float cir1 = noise2(cuv * vec2(2.8, 0.9));
    float cir2 = noise2(cuv * vec2(5.4, 1.7) + 4.2);
    float cirrus = smoothstep(0.62, 0.86, cir1 * 0.65 + cir2 * 0.35) * smoothstep(0.14, 0.38, h) * (1.0 - smoothstep(0.62, 0.92, h));
    col = mix(col, vec3(0.97, 0.99, 1.0), cirrus * 0.36);
  }

  // Warm afternoon sun halo & bright core
  float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
  col += vec3(1.0, 0.97, 0.88) * pow(sunCos, 16.0) * 0.22;
  col += vec3(1.0, 0.99, 0.95) * pow(sunCos, 380.0) * 1.35;

  gl_FragColor = vec4(col, 1.0);
}
`;

export function createSkyDomeMesh(sharedUniforms) {
  const geo = new THREE.SphereGeometry(980, 40, 24);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sharedUniforms.uSunDir,
      uTime: sharedUniforms.uTime,
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -10;
  return mesh;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function createSignageSystem() {
  // 1. Main Entrance Gate Sign Texture
  const gateCanvas = document.createElement('canvas');
  gateCanvas.width = 1024;
  gateCanvas.height = 256;
  const gctx = gateCanvas.getContext('2d');
  roundRectPath(gctx, 8, 8, 1008, 240, 44);
  gctx.fillStyle = '#FFFDF9';
  gctx.fill();
  gctx.lineWidth = 14;
  gctx.strokeStyle = '#2EB6FF';
  gctx.stroke();

  roundRectPath(gctx, 28, 28, 200, 200, 34);
  gctx.fillStyle = '#2EB6FF';
  gctx.fill();
  // Sun-Ring Park Emblem
  gctx.beginPath();
  gctx.arc(128, 128, 60, 0, Math.PI * 2);
  gctx.lineWidth = 22;
  gctx.strokeStyle = '#FFDA3D';
  gctx.stroke();
  gctx.beginPath();
  gctx.arc(128, 146, 36, 0, Math.PI);
  gctx.lineWidth = 12;
  gctx.strokeStyle = '#FFFDF9';
  gctx.stroke();

  gctx.fillStyle = '#174A75';
  gctx.font = '900 94px "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
  gctx.textBaseline = 'middle';
  gctx.fillText('晴空水上乐园', 262, 112);

  roundRectPath(gctx, 265, 174, 480, 44, 22);
  gctx.fillStyle = '#FFDA3D';
  gctx.fill();
  gctx.fillStyle = '#5A4100';
  gctx.font = '800 24px system-ui, sans-serif';
  gctx.fillText('SUNNY BAY VOXEL WATERPARK', 292, 197);

  const gateTexture = new THREE.CanvasTexture(gateCanvas);
  gateTexture.colorSpace = THREE.SRGBColorSpace;

  // 2. Illustrated Park Directory Map Texture
  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = 768;
  mapCanvas.height = 512;
  const mctx = mapCanvas.getContext('2d');
  roundRectPath(mctx, 8, 8, 752, 496, 32);
  mctx.fillStyle = '#FFFDF9';
  mctx.fill();
  mctx.lineWidth = 12;
  mctx.strokeStyle = '#2EB6FF';
  mctx.stroke();

  roundRectPath(mctx, 26, 24, 716, 62, 18);
  mctx.fillStyle = '#2EB6FF';
  mctx.fill();
  mctx.fillStyle = '#FFFFFF';
  mctx.font = '800 32px "PingFang SC", "Noto Sans CJK SC", sans-serif';
  mctx.fillText('乐园全区导览图  PARK MAP', 48, 65);

  // Map ocean & park ground
  roundRectPath(mctx, 32, 102, 704, 380, 20);
  mctx.fillStyle = '#B9EEFF';
  mctx.fill();
  roundRectPath(mctx, 56, 124, 624, 340, 24);
  mctx.fillStyle = '#DDF8C8';
  mctx.fill();

  // Slide mountain back row
  roundRectPath(mctx, 74, 134, 588, 104, 22);
  mctx.fillStyle = '#A8E29B';
  mctx.fill();

  // Lazy river loop
  roundRectPath(mctx, 98, 242, 540, 128, 52);
  mctx.lineWidth = 18;
  mctx.strokeStyle = '#2FC8FF';
  mctx.stroke();

  // Fan wave pool & sandy beach
  mctx.beginPath();
  mctx.moveTo(310, 252);
  mctx.lineTo(426, 252);
  mctx.lineTo(476, 328);
  mctx.lineTo(260, 328);
  mctx.closePath();
  mctx.fillStyle = '#22B6FF';
  mctx.fill();
  roundRectPath(mctx, 258, 326, 220, 30, 10);
  mctx.fillStyle = '#FBF0D5';
  mctx.fill();

  // Zone badges on map
  const zones = [
    ['01 晴空塔', 326, 156, '#2EB6FF'],
    ['06 极限滑道', 112, 166, '#FF7DA8'],
    ['10 家庭滑道', 514, 166, '#37DFB4'],
    ['16 温泉活动', 120, 286, '#48D7B8'],
    ['14 造浪沙滩', 324, 290, '#FFDA3D'],
    ['12 冲浪过山车', 512, 286, '#FF9B42'],
    ['13 戏水城堡', 116, 404, '#FF7DA8'],
    ['入口广场', 330, 404, '#2EB6FF'],
    ['餐饮街', 530, 404, '#FFDA3D'],
  ];
  for (const [label, zx, zy, col] of zones) {
    roundRectPath(mctx, zx, zy, 118, 34, 11);
    mctx.fillStyle = col;
    mctx.fill();
    mctx.fillStyle = col === '#FFDA3D' ? '#5A4100' : '#FFFFFF';
    mctx.font = '800 16px "PingFang SC", "Noto Sans CJK SC", sans-serif';
    mctx.fillText(label, zx + 10, zy + 23);
  }

  const mapTexture = new THREE.CanvasTexture(mapCanvas);
  mapTexture.colorSpace = THREE.SRGBColorSpace;

  // 3. Individual Ride / Zone Project Sign Cards
  const makeBadgeTexture = (numStr, title, accentHex = '#2EB6FF') => {
    const c = document.createElement('canvas');
    c.width = 384;
    c.height = 160;
    const ctx = c.getContext('2d');
    roundRectPath(ctx, 6, 6, 372, 148, 28);
    ctx.fillStyle = '#FFFDF9';
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = accentHex;
    ctx.stroke();

    roundRectPath(ctx, 22, 24, 96, 112, 20);
    ctx.fillStyle = '#FFDA3D';
    ctx.fill();
    ctx.fillStyle = '#5B4100';
    ctx.font = '900 48px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(numStr, 70, 82);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#184770';
    ctx.font = '900 42px "PingFang SC", "Noto Sans CJK SC", sans-serif';
    ctx.fillText(title, 136, 72);

    roundRectPath(ctx, 136, 104, 214, 24, 12);
    ctx.fillStyle = accentHex;
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const badges = {
    skyTower: makeBadgeTexture('01', '晴空塔', '#2EB6FF'),
    freefall: makeBadgeTexture('02', '垂直高速', '#FF6B7A'),
    loop: makeBadgeTexture('03', '透明回环', '#FF7DA8'),
    helix: makeBadgeTexture('04', '双螺旋管', '#2EB6FF'),
    rainbow: makeBadgeTexture('05', '彩虹竞速', '#FF9B42'),
    funnel: makeBadgeTexture('06', '巨型漏斗', '#2EB6FF'),
    bowl: makeBadgeTexture('07', '超级巨碗', '#37DFB4'),
    halfpipe: makeBadgeTexture('08', 'U型滑板', '#FF7DA8'),
    blackhole: makeBadgeTexture('09', '黑洞管道', '#5B6EE1'),
    familyRaft: makeBadgeTexture('10', '家庭圆筏', '#37DFB4'),
    coaster: makeBadgeTexture('11', '水上过山车', '#FF9B42'),
    surf: makeBadgeTexture('12', '冲浪模拟', '#2EB6FF'),
    castle: makeBadgeTexture('13', '戏水城堡', '#FF7DA8'),
    wavePool: makeBadgeTexture('14', '超级造浪', '#2EB6FF'),
    lazyRiver: makeBadgeTexture('15', '环园漂流', '#37DFB4'),
    spa: makeBadgeTexture('16', '活动温泉', '#37DFB4'),
    locker: makeBadgeTexture('A', '更衣储物', '#2EB6FF'),
    rental: makeBadgeTexture('B', '游客泳圈', '#FF9B42'),
  };

  // 4. Dynamic Wave Machine Countdown LED Texture
  const waveScreenCanvas = document.createElement('canvas');
  waveScreenCanvas.width = 512;
  waveScreenCanvas.height = 192;
  const wctx = waveScreenCanvas.getContext('2d');
  const waveScreenTexture = new THREE.CanvasTexture(waveScreenCanvas);
  waveScreenTexture.colorSpace = THREE.SRGBColorSpace;
  let lastWaveKey = '';

  function updateWaveScreen(secondsLeft, isWaveActive) {
    const key = isWaveActive ? 'WAVE_ON' : `S_${secondsLeft}`;
    if (key === lastWaveKey) return;
    lastWaveKey = key;

    roundRectPath(wctx, 4, 4, 504, 184, 24);
    wctx.fillStyle = isWaveActive ? '#0F5C9E' : '#13375B';
    wctx.fill();
    wctx.lineWidth = 8;
    wctx.strokeStyle = isWaveActive ? '#FFDA3D' : '#2EB6FF';
    wctx.stroke();

    if (isWaveActive) {
      wctx.fillStyle = '#FFDA3D';
      wctx.font = '900 58px "PingFang SC", system-ui, sans-serif';
      wctx.textAlign = 'center';
      wctx.textBaseline = 'middle';
      wctx.fillText('超级巨浪进行中!', 256, 76);

      wctx.fillStyle = '#58F5FF';
      wctx.font = '900 38px system-ui, sans-serif';
      wctx.fillText('~~~  WAVE ON!  ~~~', 256, 140);
    } else {
      wctx.fillStyle = '#8FE0FF';
      wctx.font = '800 32px "PingFang SC", system-ui, sans-serif';
      wctx.textAlign = 'center';
      wctx.textBaseline = 'middle';
      wctx.fillText('下一波造浪倒计时', 256, 56);

      wctx.fillStyle = secondsLeft <= 3 ? '#FFDA3D' : '#FFFFFF';
      wctx.font = '900 76px system-ui, sans-serif';
      const pad = String(Math.max(0, secondsLeft)).padStart(2, '0');
      wctx.fillText(`00 : ${pad}`, 256, 130);
    }
    waveScreenTexture.needsUpdate = true;
  }

  updateWaveScreen(11, false);

  return {
    gateTexture,
    mapTexture,
    badges,
    waveScreenTexture,
    updateWaveScreen,
  };
}
