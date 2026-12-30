/**
 * WebGL 2 Rendering Engine:
 * - Procedural Studio Forge Environment Cubemap (IBL reflections)
 * - 1024x1024 Depth Texture Shadow Map with 3x3 PCF soft shadows
 * - MRT 3D Scene Pass (Color + 16-bit Linear Depth) for:
 *   - 3D Extruded Solids (metallic/roughness/emissive/opacity PBR)
 *   - 3D Planes (Shapes, Texts, Pre-comps in 3D space with alpha-discard holes)
 *   - 3D Particle Billboards & Ribbon Trails sharing exact depth buffer occlusion
 * - Camera Depth-of-Field Bokeh Pass
 * - 2D Compositing Pipeline: Masks (feather + invert), Track Mattes (Alpha/Luma/Inverted),
 *   Reorderable Effects (Gaussian Blur, Glow, Drop Shadow extending beyond bounds, HSL),
 *   Adjustment Layers, Blend Modes (Normal, Add, Screen, Multiply, Overlay)
 * - Deterministic Multi-Sample Shutter Motion Blur
 */

import { clamp, hexToRgb01, mat4Identity, mat4LookAt, mat4Multiply, mat4Ortho, v3Norm, v3Scale, v3Sub } from '../core/math.js';
import { evaluateCompAt } from '../core/evalComp.js';

const FULLSCREEN_VS = `#version 300 es
precision highp float;
const vec2 POS[4] = vec2[](vec2(-1.0,-1.0), vec2(1.0,-1.0), vec2(-1.0,1.0), vec2(1.0,1.0));
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uLightVP;
uniform mat4 uModel;
void main() {
  gl_Position = uLightVP * uModel * vec4(aPos, 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}`;

const PBR_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec2 aUv;

uniform mat4 uVP;
uniform mat4 uView;
uniform mat4 uModel;
uniform mat4 uLightVP;

out vec3 vWorldPos;
out vec3 vWorldNorm;
out vec2 vUv;
out float vViewDepth;
out vec4 vShadowCoord;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNorm = mat3(uModel) * aNorm;
  vUv = aUv;
  vec4 vp = uView * wp;
  vViewDepth = -vp.z;
  vShadowCoord = uLightVP * wp;
  gl_Position = uVP * wp;
}`;

const PBR_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vWorldNorm;
in vec2 vUv;
in float vViewDepth;
in vec4 vShadowCoord;

uniform vec3 uCamPos;
uniform vec3 uBaseColor;
uniform float uMetallic;
uniform float uRoughness;
uniform vec3 uEmissiveColor;
uniform float uEmissiveIntensity;
uniform float uOpacity;
uniform float uLayerOpacity;
uniform float uReceiveShadows;

uniform int uLightCount;
uniform int uLightTypes[6];
uniform vec3 uLightPos[6];
uniform vec3 uLightDir[6];
uniform vec3 uLightColor[6];
uniform float uLightIntensity[6];
uniform int uShadowLightIdx;

uniform samplerCube uEnvCube;
uniform sampler2D uShadowMap;
uniform float uDepthScale;

layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDepth;

float sampleShadow(vec4 sc, vec3 N, vec3 L) {
  if (uReceiveShadows < 0.5 || uShadowLightIdx < 0) return 1.0;
  vec3 proj = sc.xyz / max(sc.w, 1e-5);
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.999 || proj.z < 0.0) {
    return 1.0;
  }
  float bias = max(0.0022 * (1.0 - max(dot(N, L), 0.0)), 0.0008);
  vec2 texel = vec2(1.0 / 1024.0);
  float lit = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float d = texture(uShadowMap, proj.xy + vec2(x, y) * texel).r;
      lit += (proj.z - bias <= d) ? 1.0 : 0.0;
    }
  }
  return lit / 9.0;
}

vec4 encodeDepth(float d) {
  float n = clamp(d / uDepthScale, 0.0, 1.0);
  float hi = floor(n * 255.0) / 255.0;
  float lo = fract(n * 255.0);
  return vec4(hi, lo, 0.0, 1.0);
}

void main() {
  vec3 N = normalize(vWorldNorm);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCamPos - vWorldPos);
  float NdotV = max(dot(N, V), 0.001);

  float rough = clamp(uRoughness, 0.04, 1.0);
  float metal = clamp(uMetallic, 0.0, 1.0);
  vec3 F0 = mix(vec3(0.04), uBaseColor, metal);
  vec3 diffuseAlbedo = uBaseColor * (1.0 - metal);

  // Procedural Forge IBL Ambient & Specular Reflections
  vec3 R = reflect(-V, N);
  vec3 envDiff = textureLod(uEnvCube, N, 4.5).rgb;
  vec3 envSpec = textureLod(uEnvCube, R, rough * 5.0).rgb;
  vec3 F_ibl = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NdotV, 4.0);
  vec3 color = diffuseAlbedo * envDiff * 0.55 + envSpec * F_ibl * (1.15 - rough * 0.55);

  // Subtle brushed metal micro-grain modulation
  float grain = sin(vUv.x * 160.0 + vUv.y * 40.0) * 0.025 * metal;
  color *= (1.0 + grain);

  // Direct lights
  for (int i = 0; i < 6; i++) {
    if (i >= uLightCount) break;
    vec3 L;
    float atten = 1.0;
    if (uLightTypes[i] == 0) {
      L = normalize(-uLightDir[i]);
    } else {
      vec3 diff = uLightPos[i] - vWorldPos;
      float dist = length(diff);
      L = diff / max(dist, 1e-4);
      atten = 1.0 / (1.0 + 0.0000022 * dist * dist);
    }
    float NdotL = max(dot(N, L), 0.0);
    if (NdotL > 0.0) {
      vec3 H = normalize(V + L);
      float NdotH = max(dot(N, H), 0.0);
      float shininess = mix(160.0, 8.0, rough * rough);
      float specNorm = (shininess + 2.0) / 8.0;
      float specPow = pow(NdotH, shininess) * specNorm * 0.35;
      vec3 F = F0 + (1.0 - F0) * pow(1.0 - max(dot(H, V), 0.0), 5.0);
      vec3 rad = uLightColor[i] * uLightIntensity[i] * atten;
      float shad = (i == uShadowLightIdx) ? sampleShadow(vShadowCoord, N, L) : 1.0;
      color += (diffuseAlbedo / 3.14159 + F * specPow) * rad * NdotL * shad;
    }
  }

  // Incandescent emissive gradient (hotter in crevices & edges when emissiveIntensity is high)
  float fresnelGlow = pow(1.0 - NdotV, 2.2) * 0.45 + 0.75;
  vec3 emissive = uEmissiveColor * uEmissiveIntensity * fresnelGlow;
  if (uEmissiveIntensity > 1.2) {
    emissive += vec3(1.0, 0.85, 0.45) * (uEmissiveIntensity - 1.2) * 0.32;
  }
  color += emissive;

  // ACES-like gentle shoulder tone map preserving saturated forge glow
  color = color / (color + vec3(0.65));
  color = pow(clamp(color, 0.0, 1.0), vec3(0.95));

  float alpha = clamp(uOpacity * uLayerOpacity, 0.0, 1.0);
  if (alpha < 0.01) discard;
  outColor = vec4(color * alpha, alpha);
  outDepth = encodeDepth(vViewDepth);
}`;

const PLANE3D_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCompPos;
layout(location = 1) in vec2 aUv;
uniform mat4 uVP;
uniform mat4 uView;
uniform mat4 uModel;
out vec2 vUv;
out float vViewDepth;
void main() {
  vec4 wp = uModel * vec4(aCompPos, 0.0, 1.0);
  vec4 vp = uView * wp;
  vViewDepth = -vp.z;
  vUv = aUv;
  gl_Position = uVP * wp;
}`;

const PLANE3D_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in float vViewDepth;
uniform sampler2D uTex;
uniform float uOpacity;
uniform float uDepthScale;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDepth;
void main() {
  vec4 c = texture(uTex, vUv);
  float a = c.a * uOpacity;
  if (a < 0.02) discard;
  outColor = vec4(c.rgb * uOpacity, a);
  float n = clamp(vViewDepth / uDepthScale, 0.0, 1.0);
  outDepth = vec4(floor(n * 255.0) / 255.0, fract(n * 255.0), 0.0, 1.0);
}`;

const PARTICLE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec2 aQuad;
layout(location = 2) in float aSize;
layout(location = 3) in vec4 aColor;

uniform mat4 uVP;
uniform mat4 uView;
uniform vec3 uCamRight;
uniform vec3 uCamUp;

out vec2 vQuad;
out vec4 vColor;
out float vViewDepth;

void main() {
  vec3 wp = aPos + (uCamRight * aQuad.x + uCamUp * aQuad.y) * aSize;
  vec4 vp = uView * vec4(wp, 1.0);
  vViewDepth = -vp.z;
  vQuad = aQuad;
  vColor = aColor;
  gl_Position = uVP * vec4(wp, 1.0);
}`;

const PARTICLE_FS = `#version 300 es
precision highp float;
in vec2 vQuad;
in vec4 vColor;
in float vViewDepth;
uniform float uIsTrail;
uniform float uDepthScale;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDepth;
void main() {
  float a;
  if (uIsTrail > 0.5) {
    float edge = 1.0 - abs(vQuad.y);
    a = smoothstep(0.0, 0.9, edge) * vColor.a;
  } else {
    float r = length(vQuad);
    if (r > 1.0) discard;
    float core = exp(-r * r * 5.0);
    float halo = smoothstep(1.0, 0.0, r) * 0.45;
    a = clamp(core + halo, 0.0, 1.0) * vColor.a;
  }
  if (a < 0.01) discard;
  outColor = vec4(vColor.rgb * a, a * 0.65);
  float n = clamp(vViewDepth / uDepthScale, 0.0, 1.0);
  outDepth = vec4(floor(n * 255.0) / 255.0, fract(n * 255.0), 0.0, 1.0);
}`;

const DOF_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uColorTex;
uniform sampler2D uDepthTex;
uniform vec2 uTexelSize;
uniform float uFocusDist;
uniform float uAperture;
uniform float uDepthScale;
out vec4 outColor;

float readDepth(vec2 uv) {
  vec2 d = texture(uDepthTex, uv).rg;
  return (d.r + d.g / 255.0) * uDepthScale;
}

void main() {
  vec4 center = texture(uColorTex, vUv);
  if (uAperture < 0.1) {
    outColor = center;
    return;
  }
  float d = readDepth(vUv);
  float coc = clamp(abs(d - uFocusDist) / max(uFocusDist, 100.0) * uAperture * 1.4, 0.0, 1.0);
  if (d <= 0.5 || coc < 0.03) {
    outColor = center;
    return;
  }
  float radius = coc * 9.0;
  vec4 acc = center;
  float wSum = 1.0;
  const vec2 TAPS[8] = vec2[](
    vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0),
    vec2(0.707, 0.707), vec2(-0.707, 0.707), vec2(0.707, -0.707), vec2(-0.707, -0.707)
  );
  for (int i = 0; i < 8; i++) {
    vec2 suv = clamp(vUv + TAPS[i] * uTexelSize * radius, 0.001, 0.999);
    float sd = readDepth(suv);
    float scoc = clamp(abs(sd - uFocusDist) / max(uFocusDist, 100.0) * uAperture * 1.4, 0.0, 1.0);
    float w = clamp(scoc * 1.5 + 0.25, 0.0, 1.0);
    acc += texture(uColorTex, suv) * w;
    wSum += w;
  }
  outColor = acc / wSum;
}`;

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
uniform float uRadius;
out vec4 outColor;
void main() {
  if (uRadius < 0.3) {
    outColor = texture(uTex, vUv);
    return;
  }
  vec4 sum = vec4(0.0);
  float wSum = 0.0;
  float sigma = max(uRadius * 0.45, 0.5);
  for (int i = -6; i <= 6; i++) {
    float fi = float(i);
    float w = exp(-(fi * fi) / (2.0 * sigma * sigma));
    vec2 off = uDir * (fi * (uRadius / 6.0));
    vec2 suv = vUv + off;
    if (suv.x >= 0.0 && suv.x <= 1.0 && suv.y >= 0.0 && suv.y <= 1.0) {
      sum += texture(uTex, suv) * w;
    }
    wSum += w;
  }
  outColor = sum / wSum;
}`;

const GLOW_EXTRACT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uThreshold;
out vec4 outColor;
void main() {
  vec4 c = texture(uTex, vUv);
  vec3 straight = c.a > 0.001 ? c.rgb / c.a : vec3(0.0);
  float lum = dot(straight, vec3(0.2126, 0.7152, 0.0722));
  float f = smoothstep(uThreshold * 0.75, uThreshold + 0.25, lum);
  outColor = vec4(c.rgb * f, c.a * f);
}`;

const GLOW_ADD_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBaseTex;
uniform sampler2D uBloomTex;
uniform float uIntensity;
out vec4 outColor;
void main() {
  vec4 base = texture(uBaseTex, vUv);
  vec4 bloom = texture(uBloomTex, vUv);
  vec3 rgb = min(vec3(1.0), base.rgb + bloom.rgb * uIntensity);
  float maxC = max(rgb.r, max(rgb.g, rgb.b));
  float a = clamp(max(base.a, max(bloom.a * clamp(uIntensity, 0.0, 1.0), maxC)), 0.0, 1.0);
  outColor = vec4(rgb, a);
}`;

const SHADOW_DROP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBaseTex;
uniform sampler2D uBlurAlphaTex;
uniform vec2 uOffsetUv;
uniform vec3 uColor;
uniform float uOpacity;
out vec4 outColor;
void main() {
  vec4 base = texture(uBaseTex, vUv);
  vec2 suv = vUv - uOffsetUv;
  float sa = (suv.x >= 0.0 && suv.x <= 1.0 && suv.y >= 0.0 && suv.y <= 1.0) ? texture(uBlurAlphaTex, suv).a : 0.0;
  sa *= uOpacity;
  vec3 col = base.rgb + uColor * sa * (1.0 - base.a);
  float a = base.a + sa * (1.0 - base.a);
  outColor = vec4(col, a);
}`;

const HSL_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uHue;
uniform float uSat;
uniform float uLight;
out vec4 outColor;

vec3 rgb2hsl(vec3 c) {
  float mx = max(c.r, max(c.g, c.b));
  float mn = min(c.r, min(c.g, c.b));
  float h = 0.0, s = 0.0, l = (mx + mn) * 0.5;
  if (mx != mn) {
    float d = mx - mn;
    s = l > 0.5 ? d / (2.0 - mx - mn) : d / (mx + mn);
    if (mx == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
    else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
    else h = (c.r - c.g) / d + 4.0;
    h /= 6.0;
  }
  return vec3(h, s, l);
}

float hue2rgb(float p, float q, float t) {
  if (t < 0.0) t += 1.0;
  if (t > 1.0) t -= 1.0;
  if (t < 1.0/6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0/3.0) return p + (q - p) * (2.0/3.0 - t) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  if (hsl.y == 0.0) return vec3(hsl.z);
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(
    hue2rgb(p, q, hsl.x + 1.0/3.0),
    hue2rgb(p, q, hsl.x),
    hue2rgb(p, q, hsl.x - 1.0/3.0)
  );
}

void main() {
  vec4 c = texture(uTex, vUv);
  if (c.a < 0.001) { outColor = c; return; }
  vec3 st = clamp(c.rgb / c.a, 0.0, 1.0);
  vec3 hsl = rgb2hsl(st);
  hsl.x = fract(hsl.x + uHue / 360.0);
  hsl.y = clamp(hsl.y * (1.0 + uSat / 100.0), 0.0, 1.0);
  hsl.z = clamp(hsl.z + uLight / 100.0, 0.0, 1.0);
  vec3 rgb = hsl2rgb(hsl);
  outColor = vec4(rgb * c.a, c.a);
}`;

const MASK_MATTE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSrcTex;
uniform sampler2D uMaskTex;
uniform int uMode; // 0=alpha mask, 1=luma matte, 2=luma inverted, 3=alpha inverted
uniform float uInvert;
out vec4 outColor;
void main() {
  vec4 s = texture(uSrcTex, vUv);
  vec4 m = texture(uMaskTex, vUv);
  float f = 1.0;
  if (uMode == 0) f = m.a;
  else if (uMode == 3) f = 1.0 - m.a;
  else if (uMode == 1) f = dot(m.rgb, vec3(0.2126, 0.7152, 0.0722));
  else if (uMode == 2) f = m.a > 0.001 ? (1.0 - dot(m.rgb, vec3(0.2126, 0.7152, 0.0722))) : 1.0;
  if (uInvert > 0.5) f = 1.0 - f;
  outColor = s * clamp(f, 0.0, 1.0);
}`;

const BLEND_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uDstTex;
uniform sampler2D uSrcTex;
uniform int uBlendMode; // 0=normal, 1=add, 2=screen, 3=multiply, 4=overlay
uniform float uOpacity;
out vec4 outColor;

void main() {
  vec4 dst = texture(uDstTex, vUv);
  vec4 src = texture(uSrcTex, vUv) * uOpacity;
  vec3 sRgb = src.a > 0.001 ? src.rgb / src.a : vec3(0.0);
  vec3 dRgb = dst.a > 0.001 ? dst.rgb / dst.a : vec3(0.0);

  vec3 blended = sRgb;
  if (uBlendMode == 1) {
    // Additive: straight add weighted by alpha
    outColor = vec4(min(vec3(1.0), dst.rgb + src.rgb), clamp(dst.a + src.a * (1.0 - dst.a), 0.0, 1.0));
    return;
  } else if (uBlendMode == 2) {
    blended = 1.0 - (1.0 - dRgb) * (1.0 - sRgb);
  } else if (uBlendMode == 3) {
    blended = dRgb * sRgb;
  } else if (uBlendMode == 4) {
    vec3 lo = 2.0 * dRgb * sRgb;
    vec3 hi = 1.0 - 2.0 * (1.0 - dRgb) * (1.0 - sRgb);
    blended = mix(lo, hi, step(0.5, dRgb));
  }

  // Porter-Duff over with blended overlap region (exact over transparent/semi-transparent dst!)
  vec3 outRgb = src.a * dst.a * blended + src.rgb * (1.0 - dst.a) + dst.rgb * (1.0 - src.a);
  float outA = src.a + dst.a * (1.0 - src.a);
  outColor = vec4(outRgb, outA);
}`;

const ACCUM_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uAccTex;
uniform sampler2D uSampleTex;
uniform float uWeight;
out vec4 outColor;
void main() {
  vec4 a = texture(uAccTex, vUv);
  vec4 s = texture(uSampleTex, vUv);
  outColor = a + s * uWeight;
}`;

const BLIT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec3 uBgColor;
uniform float uCompositeBg;
out vec4 outColor;
void main() {
  vec4 c = texture(uTex, vUv);
  if (uCompositeBg > 0.5) {
    vec3 rgb = c.rgb + uBgColor * (1.0 - c.a);
    outColor = vec4(rgb, 1.0);
  } else {
    outColor = c;
  }
}`;

export class WebGL2Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      depth: true,
      premultipliedAlpha: true,
    });
    if (!this.gl) {
      throw new Error('当前环境不支持 WebGL 2');
    }

    this.rasterCanvas = document.createElement('canvas');
    this.rasterCtx = this.rasterCanvas.getContext('2d');
    this.width = 960;
    this.height = 540;
    this.meshBuffers = new WeakMap();
    this.fbos = {};
    this._initGL();
  }

  _compileShader(type, src) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error(`GLSL 编译失败: ${log}`);
    }
    return s;
  }

  _createProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const p = gl.createProgram();
    const vs = this._compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this._compileShader(gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(`GLSL 链接失败: ${gl.getProgramInfoLog(p)}`);
    }
    const uniforms = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p, i);
      uniforms[info.name] = gl.getUniformLocation(p, info.name);
      if (info.name.endsWith('[0]')) {
        const base = info.name.slice(0, -3);
        for (let k = 0; k < info.size; k++) {
          uniforms[`${base}[${k}]`] = gl.getUniformLocation(p, `${base}[${k}]`);
        }
      }
    }
    return { prog: p, u: uniforms };
  }

  _initGL() {
    const gl = this.gl;
    this.progs = {
      shadow: this._createProgram(SHADOW_VS, SHADOW_FS),
      pbr: this._createProgram(PBR_VS, PBR_FS),
      plane3d: this._createProgram(PLANE3D_VS, PLANE3D_FS),
      particle: this._createProgram(PARTICLE_VS, PARTICLE_FS),
      dof: this._createProgram(FULLSCREEN_VS, DOF_FS),
      blur: this._createProgram(FULLSCREEN_VS, BLUR_FS),
      glowExtract: this._createProgram(FULLSCREEN_VS, GLOW_EXTRACT_FS),
      glowAdd: this._createProgram(FULLSCREEN_VS, GLOW_ADD_FS),
      dropShadow: this._createProgram(FULLSCREEN_VS, SHADOW_DROP_FS),
      hsl: this._createProgram(FULLSCREEN_VS, HSL_FS),
      maskMatte: this._createProgram(FULLSCREEN_VS, MASK_MATTE_FS),
      blend: this._createProgram(FULLSCREEN_VS, BLEND_FS),
      accum: this._createProgram(FULLSCREEN_VS, ACCUM_FS),
      blit: this._createProgram(FULLSCREEN_VS, BLIT_FS),
    };

    this.emptyVao = gl.createVertexArray();
    this.planeVao = gl.createVertexArray();
    this.planeVbo = gl.createBuffer();
    this.partVao = gl.createVertexArray();
    this.partVbo = gl.createBuffer();

    this.layer2dTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.layer2dTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this._buildForgeCubemap();
    this._buildShadowFBO();
    this.resize(this.width, this.height);
  }

  _buildForgeCubemap() {
    const gl = this.gl;
    const size = 128;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);

    const faces = [
      gl.TEXTURE_CUBE_MAP_POSITIVE_X,
      gl.TEXTURE_CUBE_MAP_NEGATIVE_X,
      gl.TEXTURE_CUBE_MAP_POSITIVE_Y,
      gl.TEXTURE_CUBE_MAP_NEGATIVE_Y,
      gl.TEXTURE_CUBE_MAP_POSITIVE_Z,
      gl.TEXTURE_CUBE_MAP_NEGATIVE_Z,
    ];
    const dirs = [
      (u, v) => [1, -v, -u],
      (u, v) => [-1, -v, u],
      (u, v) => [u, 1, v],
      (u, v) => [u, -1, -v],
      (u, v) => [u, -v, 1],
      (u, v) => [-u, -v, -1],
    ];

    const buf = new Uint8Array(size * size * 4);
    for (let f = 0; f < 6; f++) {
      let ptr = 0;
      for (let y = 0; y < size; y++) {
        const v = (y / (size - 1)) * 2 - 1;
        for (let x = 0; x < size; x++) {
          const u = (x / (size - 1)) * 2 - 1;
          const d = v3Norm(dirs[f](u, v));
          // Studio Forge Environment: cool steel skylight top-left, warm molten hearth glow below, crisp specular strip lights!
          const sky = clamp(d[1] * 0.5 + 0.5, 0, 1);
          let r = 0.08 + sky * 0.12;
          let g = 0.10 + sky * 0.15;
          let b = 0.14 + sky * 0.24;

          // Warm amber forge hearth bounce from below
          const hearth = Math.pow(clamp(-d[1] * 0.8 + 0.2, 0, 1), 2.0);
          r += hearth * 0.72;
          g += hearth * 0.26;
          b += hearth * 0.06;

          // Crisp overhead-right softbox strip reflection
          const strip1 = Math.exp(-Math.pow(d[0] - 0.55, 2) * 18 - Math.pow(d[1] - 0.62, 2) * 22);
          // Cool cyan-blue rim strip left-back
          const strip2 = Math.exp(-Math.pow(d[0] + 0.68, 2) * 16 - Math.pow(d[1] - 0.35, 2) * 16);
          // Warm side key bounce
          const strip3 = Math.exp(-Math.pow(d[2] - 0.75, 2) * 14 - Math.pow(d[1] + 0.15, 2) * 16);

          r += strip1 * 0.95 + strip2 * 0.35 + strip3 * 0.45;
          g += strip1 * 0.86 + strip2 * 0.65 + strip3 * 0.28;
          b += strip1 * 0.78 + strip2 * 0.95 + strip3 * 0.16;

          buf[ptr++] = clamp(Math.round(r * 255), 0, 255);
          buf[ptr++] = clamp(Math.round(g * 255), 0, 255);
          buf[ptr++] = clamp(Math.round(b * 255), 0, 255);
          buf[ptr++] = 255;
        }
      }
      gl.texImage2D(faces[f], 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    }
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.envCube = tex;
  }

  _buildShadowFBO() {
    const gl = this.gl;
    const size = 1024;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.shadowFBO = { fbo, tex, size };
  }

  _createColorFBO(w, h, withDepthMRT = false) {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    let depthTex = null;
    let rbo = null;
    if (withDepthMRT) {
      depthTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, depthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, depthTex, 0);

      rbo = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    } else {
      gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, depthTex, rbo, w, h };
  }

  _disposeFBO(f) {
    if (!f) return;
    const gl = this.gl;
    gl.deleteFramebuffer(f.fbo);
    gl.deleteTexture(f.tex);
    if (f.depthTex) gl.deleteTexture(f.depthTex);
    if (f.rbo) gl.deleteRenderbuffer(f.rbo);
  }

  resize(w, h) {
    const nw = clamp(Math.round(w), 64, 1920);
    const nh = clamp(Math.round(h), 64, 1080);
    if (this.canvas.width !== nw || this.canvas.height !== nh) {
      this.canvas.width = nw;
      this.canvas.height = nh;
    }
    if (this.fbos.compA && this.fbos.compA.w === nw && this.fbos.compA.h === nh) return;

    for (const k of Object.keys(this.fbos)) this._disposeFBO(this.fbos[k]);
    this.width = nw;
    this.height = nh;
    this.rasterCanvas.width = nw;
    this.rasterCanvas.height = nh;

    this.fbos = {
      compA: this._createColorFBO(nw, nh),
      compB: this._createColorFBO(nw, nh),
      scene3d: this._createColorFBO(nw, nh, true),
      dofOut: this._createColorFBO(nw, nh),
      layerA: this._createColorFBO(nw, nh),
      layerB: this._createColorFBO(nw, nh),
      fxTemp: this._createColorFBO(nw, nh),
      maskTemp: this._createColorFBO(nw, nh),
      matteTemp: this._createColorFBO(nw, nh),
      accumA: this._createColorFBO(nw, nh),
      accumB: this._createColorFBO(nw, nh),
      precompOut: this._createColorFBO(nw, nh),
    };
  }

  _getMeshBuffers(mesh) {
    const gl = this.gl;
    let entry = this.meshBuffers.get(mesh);
    if (!entry) {
      const vao = gl.createVertexArray();
      const vboPos = gl.createBuffer();
      const vboNorm = gl.createBuffer();
      const vboUv = gl.createBuffer();
      const ebo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vboPos);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, vboNorm);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, vboUv);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
      gl.bindVertexArray(null);
      entry = { vao, vboPos, vboNorm, vboUv, ebo, uploadedVerts: -1, uploadedIdx: -1 };
      this.meshBuffers.set(mesh, entry);
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, entry.vboPos);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, entry.vboNorm);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.DYNAMIC_DRAW);
    if (entry.uploadedVerts !== mesh.uvs.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.vboUv);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.uvs, gl.STATIC_DRAW);
      entry.uploadedVerts = mesh.uvs.length;
    }
    if (entry.uploadedIdx !== mesh.indices.length) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.ebo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
      entry.uploadedIdx = mesh.indices.length;
    }
    return entry;
  }

  _drawFullscreen(progObj, targetFbo, setupFn) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo ? targetFbo.fbo : null);
    gl.viewport(0, 0, targetFbo ? targetFbo.w : this.width, targetFbo ? targetFbo.h : this.height);
    if (targetFbo) gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(progObj.prog);
    setupFn(progObj.u);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  _clearFBO(fbo, r = 0, g = 0, b = 0, a = 0) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.fbo);
    gl.viewport(0, 0, fbo.w, fbo.h);
    gl.drawBuffers(fbo.depthTex ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0]);
    gl.clearColor(r, g, b, a);
    gl.clear(gl.COLOR_BUFFER_BIT | (fbo.depthTex ? gl.DEPTH_BUFFER_BIT : 0));
  }

  /**
   * Rasterizes a 2D Shape or Text layer onto `this.layer2dTex` in comp pixel space.
   */
  _rasterize2DToTex(comp, layer, evalState) {
    const ctx = this.rasterCtx;
    const rw = this.width, rh = this.height;
    const sx = rw / comp.width;
    const sy = rh / comp.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, rw, rh);
    ctx.save();
    ctx.scale(sx, sy);

    const h = evalState.hierarchy.get(layer.id);
    if (!layer.is3D && h) {
      const m = h.compWorldMat;
      // 2D affine projection from compWorldMat
      ctx.transform(m[0], m[1], m[4], m[5], m[12], m[13]);
    } else if (layer.is3D) {
      // Draw centered in comp coordinates for 3D plane projection
      ctx.translate(comp.width * 0.5, comp.height * 0.5);
    }

    const geo = evalState.geo2dCache.get(layer.id);
    if (layer.type === 'text' && geo) {
      const units = geo.unitPolys || [];
      for (const up of units) {
        if (up.opacity <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = up.opacity;
        ctx.beginPath();
        for (const poly of up.polys) {
          if (poly.pts.length < 2) continue;
          ctx.moveTo(poly.pts[0][0], poly.pts[0][1]);
          for (let i = 1; i < poly.pts.length; i++) ctx.lineTo(poly.pts[i][0], poly.pts[i][1]);
          if (poly.closed) ctx.closePath();
        }
        ctx.fillStyle = geo.fillColor || '#ffffff';
        ctx.fill('evenodd');
        if (geo.strokeWidth > 0.1) {
          ctx.strokeStyle = geo.strokeColor || '#000000';
          ctx.lineWidth = geo.strokeWidth;
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (layer.type === 'shape' && geo) {
      for (const poly of geo.polys || []) {
        if (poly.pts.length < 2) continue;
        const op = poly.opacity ?? 1;
        if (op <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = op;
        ctx.beginPath();
        ctx.moveTo(poly.pts[0][0], poly.pts[0][1]);
        for (let i = 1; i < poly.pts.length; i++) ctx.lineTo(poly.pts[i][0], poly.pts[i][1]);
        if (poly.closed) ctx.closePath();
        if (geo.fillEnabled && poly.closed) {
          ctx.fillStyle = geo.fillColor || '#ffffff';
          ctx.fill('evenodd');
        }
        if (geo.strokeEnabled && geo.strokeWidth > 0.1) {
          ctx.strokeStyle = geo.strokeColor || '#ffffff';
          ctx.lineWidth = geo.strokeWidth;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    ctx.restore();

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.layer2dTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.rasterCanvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    return this.layer2dTex;
  }

  _rasterizeMasksToFBO(comp, layer, masks, targetFbo) {
    const ctx = this.rasterCtx;
    const rw = this.width, rh = this.height;
    const sx = rw / comp.width, sy = rh / comp.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, rw, rh);

    const h = evalStateCache.get(comp.id)?.hierarchy.get(layer.id);
    ctx.save();
    ctx.scale(sx, sy);
    if (h) {
      const m = h.compWorldMat;
      ctx.transform(m[0], m[1], m[4], m[5], m[12], m[13]);
    }
    for (const msk of masks) {
      ctx.save();
      ctx.globalAlpha = msk.opacity;
      ctx.beginPath();
      for (const poly of msk.polys) {
        if (poly.pts.length < 3) continue;
        ctx.moveTo(poly.pts[0][0], poly.pts[0][1]);
        for (let i = 1; i < poly.pts.length; i++) ctx.lineTo(poly.pts[i][0], poly.pts[i][1]);
        ctx.closePath();
      }
      ctx.fillStyle = '#ffffff';
      ctx.fill('evenodd');
      ctx.restore();
    }
    ctx.restore();

    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.layer2dTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.rasterCanvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

    const maxFeather = Math.max(...masks.map((m) => m.feather || 0), 0);
    if (maxFeather > 0.5) {
      this._runBlur(this.layer2dTex, this.fbos.fxTemp, targetFbo, maxFeather * sx);
    } else {
      this._drawFullscreen(this.progs.blit, targetFbo, (u) => {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.layer2dTex);
        gl.uniform1i(u.uTex, 0);
        gl.uniform1f(u.uCompositeBg, 0);
      });
    }
  }

  _runBlur(srcTex, pingFbo, dstFbo, radiusPx) {
    const gl = this.gl;
    const rad = clamp(radiusPx, 0, 64);
    this._drawFullscreen(this.progs.blur, pingFbo, (u) => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.uniform1i(u.uTex, 0);
      gl.uniform2f(u.uDir, 1 / pingFbo.w, 0);
      gl.uniform1f(u.uRadius, rad);
    });
    this._drawFullscreen(this.progs.blur, dstFbo, (u) => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pingFbo.tex);
      gl.uniform1i(u.uTex, 0);
      gl.uniform2f(u.uDir, 0, 1 / dstFbo.h);
      gl.uniform1f(u.uRadius, rad);
    });
  }

  _applyEffectsStack(comp, effects, curFbo, altFbo) {
    const gl = this.gl;
    const scaleX = this.width / comp.width;
    let active = curFbo;
    let scratch = altFbo;
    const swap = () => { [active, scratch] = [scratch, active]; };

    for (const eff of effects) {
      if (eff.type === 'blur') {
        const r = Number(eff.params.radius) || 0;
        if (r > 0.3) {
          this._runBlur(active.tex, this.fbos.fxTemp, scratch, r * scaleX);
          swap();
        }
      } else if (eff.type === 'glow') {
        const thresh = clamp(Number(eff.params.threshold) ?? 0.55, 0, 1);
        const rad = Number(eff.params.radius) || 28;
        const intensity = Math.max(0, Number(eff.params.intensity) ?? 0.85);
        if (intensity > 0.01) {
          this._drawFullscreen(this.progs.glowExtract, this.fbos.fxTemp, (u) => {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, active.tex);
            gl.uniform1i(u.uTex, 0);
            gl.uniform1f(u.uThreshold, thresh);
          });
          this._runBlur(this.fbos.fxTemp.tex, this.fbos.maskTemp, this.fbos.matteTemp, rad * scaleX);
          this._drawFullscreen(this.progs.glowAdd, scratch, (u) => {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, active.tex);
            gl.uniform1i(u.uBaseTex, 0);
            gl.activeTexture(gl.TEXTURE1);
            gl.bindTexture(gl.TEXTURE_2D, this.fbos.matteTemp.tex);
            gl.uniform1i(u.uBloomTex, 1);
            gl.uniform1f(u.uIntensity, intensity);
          });
          swap();
        }
      } else if (eff.type === 'dropShadow') {
        const ox = (Number(eff.params.offsetX) || 0) / comp.width;
        const oy = -(Number(eff.params.offsetY) || 0) / comp.height;
        const blurR = (Number(eff.params.blur) || 12) * scaleX;
        const op = clamp((Number(eff.params.opacity) ?? 65) / 100, 0, 1);
        const rgb = hexToRgb01(eff.params.color || '#000000');
        this._runBlur(active.tex, this.fbos.fxTemp, this.fbos.matteTemp, blurR);
        this._drawFullscreen(this.progs.dropShadow, scratch, (u) => {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, active.tex);
          gl.uniform1i(u.uBaseTex, 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, this.fbos.matteTemp.tex);
          gl.uniform1i(u.uBlurAlphaTex, 1);
          gl.uniform2f(u.uOffsetUv, ox, oy);
          gl.uniform3f(u.uColor, rgb[0], rgb[1], rgb[2]);
          gl.uniform1f(u.uOpacity, op);
        });
        swap();
      } else if (eff.type === 'hsl') {
        const h = Number(eff.params.hue) || 0;
        const s = Number(eff.params.saturation) || 0;
        const l = Number(eff.params.lightness) || 0;
        this._drawFullscreen(this.progs.hsl, scratch, (u) => {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, active.tex);
          gl.uniform1i(u.uTex, 0);
          gl.uniform1f(u.uHue, h);
          gl.uniform1f(u.uSat, s);
          gl.uniform1f(u.uLight, l);
        });
        swap();
      }
    }
    return active;
  }

  _blendInto(dstFbo, srcTex, outFbo, blendModeStr, opacity01) {
    const gl = this.gl;
    const modeMap = { normal: 0, add: 1, screen: 2, multiply: 3, overlay: 4 };
    const mode = modeMap[blendModeStr] ?? 0;
    this._drawFullscreen(this.progs.blend, outFbo, (u) => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dstFbo.tex);
      gl.uniform1i(u.uDstTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.uniform1i(u.uSrcTex, 1);
      gl.uniform1i(u.uBlendMode, mode);
      gl.uniform1f(u.uOpacity, clamp(opacity01, 0, 1));
    });
  }

  /**
   * Renders a group of 3D-space layers (`mesh3d`, `particle`, 3D `shape`/`text`/`precomp`)
   * into `scene3d` FBO with Shadow Map + Depth Test + Camera DOF, outputting `dofOut`.
   */
  _render3DBatch(project, comp, evalState, layersInBatch, t, precompTextures) {
    const gl = this.gl;
    const depthScale = 6000.0;
    const cam = evalState.activeCam;

    // 1. Shadow Pass from primary shadow-casting light
    const shadowLightIdx = evalState.lights.findIndex((l) => l.castShadows);
    let lightVP = mat4Identity();
    if (shadowLightIdx >= 0) {
      const sl = evalState.lights[shadowLightIdx];
      const lView = mat4LookAt(sl.pos, sl.target, [0, 1, 0]);
      const lProj = mat4Ortho(-680, 680, -560, 560, 60, 2600);
      lightVP = mat4Multiply(lProj, lView);

      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO.fbo);
      gl.viewport(0, 0, this.shadowFBO.size, this.shadowFBO.size);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.clear(gl.DEPTH_BUFFER_BIT);

      gl.useProgram(this.progs.shadow.prog);
      gl.uniformMatrix4fv(this.progs.shadow.u.uLightVP, false, new Float32Array(lightVP));

      for (const layer of layersInBatch) {
        if (layer.type !== 'mesh3d') continue;
        const mInfo = evalState.mesh3dMap.get(layer.id);
        if (!mInfo?.mesh || !mInfo.castShadows || mInfo.material.opacity <= 0.02) continue;
        const h = evalState.hierarchy.get(layer.id);
        const buf = this._getMeshBuffers(mInfo.mesh);
        gl.uniformMatrix4fv(this.progs.shadow.u.uModel, false, new Float32Array(h.meshWorldMat));
        gl.bindVertexArray(buf.vao);
        gl.drawElements(gl.TRIANGLES, mInfo.mesh.indices.length, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
    }

    // 2. Main 3D Scene Pass (MRT: Color + Packed Linear Depth)
    this._clearFBO(this.fbos.scene3d, 0, 0, 0, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.scene3d.fbo);
    gl.viewport(0, 0, this.fbos.scene3d.w, this.fbos.scene3d.h);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    const vpArr = new Float32Array(cam.vpMat);
    const viewArr = new Float32Array(cam.viewMat);
    const lightVP_Arr = new Float32Array(lightVP);

    // Draw 3D meshes (opaque first, then semi-transparent)
    const meshLayers = layersInBatch.filter((l) => l.type === 'mesh3d');
    const opaqueMeshes = [];
    const transMeshes = [];
    for (const l of meshLayers) {
      const mInfo = evalState.mesh3dMap.get(l.id);
      const h = evalState.hierarchy.get(l.id);
      if (!mInfo?.mesh || !h) continue;
      const totOp = (mInfo.material.opacity ?? 1) * (h.vals.opacity / 100);
      if (totOp <= 0.01) continue;
      if (totOp >= 0.98) opaqueMeshes.push({ l, mInfo, h, totOp });
      else transMeshes.push({ l, mInfo, h, totOp });
    }

    const drawMeshBatch = (items, isTrans) => {
      if (items.length === 0) return;
      if (isTrans) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
      } else {
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      }

      const p = this.progs.pbr;
      gl.useProgram(p.prog);
      const u = p.u;
      gl.uniformMatrix4fv(u.uVP, false, vpArr);
      gl.uniformMatrix4fv(u.uView, false, viewArr);
      gl.uniformMatrix4fv(u.uLightVP, false, lightVP_Arr);
      gl.uniform3f(u.uCamPos, cam.pos[0], cam.pos[1], cam.pos[2]);
      gl.uniform1f(u.uDepthScale, depthScale);

      const nLights = Math.min(6, evalState.lights.length);
      gl.uniform1i(u.uLightCount, nLights);
      gl.uniform1i(u.uShadowLightIdx, shadowLightIdx);
      for (let i = 0; i < nLights; i++) {
        const lt = evalState.lights[i];
        gl.uniform1i(u[`uLightTypes[${i}]`], lt.lightType === 'parallel' ? 0 : 1);
        gl.uniform3f(u[`uLightPos[${i}]`], lt.pos[0], lt.pos[1], lt.pos[2]);
        const dir = v3Norm(v3Sub(lt.target, lt.pos));
        gl.uniform3f(u[`uLightDir[${i}]`], dir[0], dir[1], dir[2]);
        gl.uniform3f(u[`uLightColor[${i}]`], lt.color[0], lt.color[1], lt.color[2]);
        gl.uniform1f(u[`uLightIntensity[${i}]`], lt.intensity);
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.envCube);
      gl.uniform1i(u.uEnvCube, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.shadowFBO.tex);
      gl.uniform1i(u.uShadowMap, 1);

      for (const { mInfo, h } of items) {
        const mat = mInfo.material;
        const buf = this._getMeshBuffers(mInfo.mesh);
        gl.uniformMatrix4fv(u.uModel, false, new Float32Array(h.meshWorldMat));
        gl.uniform3f(u.uBaseColor, mat.baseColor[0], mat.baseColor[1], mat.baseColor[2]);
        gl.uniform1f(u.uMetallic, mat.metallic);
        gl.uniform1f(u.uRoughness, mat.roughness);
        gl.uniform3f(u.uEmissiveColor, mat.emissiveColor[0], mat.emissiveColor[1], mat.emissiveColor[2]);
        gl.uniform1f(u.uEmissiveIntensity, mat.emissiveIntensity);
        gl.uniform1f(u.uOpacity, mat.opacity);
        gl.uniform1f(u.uLayerOpacity, h.vals.opacity / 100);
        gl.uniform1f(u.uReceiveShadows, mInfo.receiveShadows ? 1.0 : 0.0);

        gl.bindVertexArray(buf.vao);
        gl.drawElements(gl.TRIANGLES, mInfo.mesh.indices.length, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
    };

    drawMeshBatch(opaqueMeshes, false);

    // Draw 3D Planes (3D-enabled shape, text, precomp) sharing exact depth buffer!
    const planes3D = layersInBatch.filter((l) => l.is3D && ['shape', 'text', 'precomp'].includes(l.type));
    if (planes3D.length > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(true);

      const p3 = this.progs.plane3d;
      gl.useProgram(p3.prog);
      gl.uniformMatrix4fv(p3.u.uVP, false, vpArr);
      gl.uniformMatrix4fv(p3.u.uView, false, viewArr);
      gl.uniform1f(p3.u.uDepthScale, depthScale);

      for (const layer of planes3D) {
        const h = evalState.hierarchy.get(layer.id);
        const op = clamp((h?.vals.opacity ?? 100) / 100, 0, 1);
        if (op <= 0.01) continue;

        let tex = null;
        let hw = comp.width * 0.5, hh = comp.height * 0.5;
        if (layer.type === 'precomp') {
          const pc = precompTextures.get(layer.id);
          if (!pc) continue;
          tex = pc.tex;
          hw = pc.compW * 0.5;
          hh = pc.compH * 0.5;
          // Precomp plane vertices are [0..compW, 0..compH] relative to anchor
          const verts = new Float32Array([
            0, 0, 0, 1,
            pc.compW, 0, 1, 1,
            0, pc.compH, 0, 0,
            pc.compW, pc.compH, 1, 0,
          ]);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.planeVbo);
          gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
        } else {
          tex = this._rasterize2DToTex(comp, layer, evalState);
          const verts = new Float32Array([
            -hw, -hh, 0, 1,
            hw, -hh, 1, 1,
            -hw, hh, 0, 0,
            hw, hh, 1, 0,
          ]);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.planeVbo);
          gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
        }

        gl.uniformMatrix4fv(p3.u.uModel, false, new Float32Array(h.worldMat));
        gl.uniform1f(p3.u.uOpacity, op);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(p3.u.uTex, 0);

        gl.bindVertexArray(this.planeVao);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.planeVbo);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.bindVertexArray(null);
    }

    drawMeshBatch(transMeshes, true);

    // Draw 3D Particles & Trails participating in shared Depth Buffer!
    const pLayers = layersInBatch.filter((l) => l.type === 'particle');
    if (pLayers.length > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);

      const pp = this.progs.particle;
      gl.useProgram(pp.prog);
      gl.uniformMatrix4fv(pp.u.uVP, false, vpArr);
      gl.uniformMatrix4fv(pp.u.uView, false, viewArr);
      gl.uniform1f(pp.u.uDepthScale, depthScale);

      // Extract camera Right and Up from viewMat
      const vm = cam.viewMat;
      const camRight = [vm[0], vm[4], vm[8]];
      const camUp = [vm[1], vm[5], vm[9]];
      gl.uniform3f(pp.u.uCamRight, camRight[0], camRight[1], camRight[2]);
      gl.uniform3f(pp.u.uCamUp, camUp[0], camUp[1], camUp[2]);

      const QUAD = [[-1, -1], [1, -1], [-1, 1], [1, -1], [1, 1], [-1, 1]];

      for (const pl of pLayers) {
        const pRes = evalState.particleResults.get(pl.id);
        const h = evalState.hierarchy.get(pl.id);
        const layerOp = (h?.vals.opacity ?? 100) / 100;
        if (!pRes || pRes.particles.length === 0 || layerOp <= 0.01) continue;

        // 1. Trails
        const tCfg = pRes.trailConfig;
        if (tCfg?.enabled) {
          const trailVerts = [];
          const tCol = hexToRgb01(tCfg.color || '#ffb44c');
          const tWidth = Number(tCfg.width) || 3;
          const fade = Number(tCfg.fade) ?? 0.85;

          for (const pt of pRes.particles) {
            const tr = pt.trail;
            if (!tr || tr.length < 2) continue;
            const lifeFrac = clamp(pt.age / pt.life, 0, 1);
            const ptAlpha = (1 - lifeFrac * lifeFrac) * pt.opacity * layerOp * 0.72;
            if (ptAlpha <= 0.01) continue;

            for (let k = 0; k < tr.length - 1; k++) {
              const p0 = tr[k], p1 = tr[k + 1];
              const f0 = k / (tr.length - 1);
              const f1 = (k + 1) / (tr.length - 1);
              const w0 = tWidth * f0 * 0.5;
              const w1 = tWidth * f1 * 0.5;
              const a0 = ptAlpha * Math.pow(f0, 1.5) * fade;
              const a1 = ptAlpha * Math.pow(f1, 1.5) * fade;

              const dir = v3Sub(p1, p0);
              const viewVec = v3Sub(cam.pos, p0);
              let side = [
                dir[1] * viewVec[2] - dir[2] * viewVec[1],
                dir[2] * viewVec[0] - dir[0] * viewVec[2],
                dir[0] * viewVec[1] - dir[1] * viewVec[0],
              ];
              const sl = Math.hypot(side[0], side[1], side[2]) || 1;
              side = [side[0] / sl, side[1] / sl, side[2] / sl];

              const pushV = (pos, qy, sz, a) => {
                trailVerts.push(
                  pos[0] + side[0] * qy * sz,
                  pos[1] + side[1] * qy * sz,
                  pos[2] + side[2] * qy * sz,
                  0, qy, 0,
                  tCol[0], tCol[1], tCol[2], a
                );
              };
              pushV(p0, -1, w0, a0);
              pushV(p0, 1, w0, a0);
              pushV(p1, 1, w1, a1);
              pushV(p0, -1, w0, a0);
              pushV(p1, 1, w1, a1);
              pushV(p1, -1, w1, a1);
            }
          }

          if (trailVerts.length > 0) {
            gl.uniform1f(pp.u.uIsTrail, 1.0);
            gl.uniform3f(pp.u.uCamRight, 0, 0, 0);
            gl.uniform3f(pp.u.uCamUp, 0, 0, 0);
            this._uploadAndDrawParticles(new Float32Array(trailVerts));
            gl.uniform3f(pp.u.uCamRight, camRight[0], camRight[1], camRight[2]);
            gl.uniform3f(pp.u.uCamUp, camUp[0], camUp[1], camUp[2]);
          }
        }

        // 2. Particle Billboards
        const pVerts = [];
        for (const pt of pRes.particles) {
          const lifeFrac = clamp(pt.age / pt.life, 0, 1);
          const sz = pt.size * (1 - lifeFrac * 0.55);
          const r = pt.colorStart[0] + (pt.colorEnd[0] - pt.colorStart[0]) * lifeFrac;
          const g = pt.colorStart[1] + (pt.colorEnd[1] - pt.colorStart[1]) * lifeFrac;
          const b = pt.colorStart[2] + (pt.colorEnd[2] - pt.colorStart[2]) * lifeFrac;
          const a = (1 - lifeFrac * lifeFrac) * pt.opacity * layerOp;
          if (a <= 0.01) continue;
          for (const [qx, qy] of QUAD) {
            pVerts.push(pt.pos[0], pt.pos[1], pt.pos[2], qx, qy, sz, r, g, b, a);
          }
        }
        if (pVerts.length > 0) {
          gl.uniform1f(pp.u.uIsTrail, 0.0);
          this._uploadAndDrawParticles(new Float32Array(pVerts));
        }
      }
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // 3. Camera Depth of Field Pass
    this._drawFullscreen(this.progs.dof, this.fbos.dofOut, (u) => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fbos.scene3d.tex);
      gl.uniform1i(u.uColorTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.fbos.scene3d.depthTex);
      gl.uniform1i(u.uDepthTex, 1);
      gl.uniform2f(u.uTexelSize, 1 / this.fbos.scene3d.w, 1 / this.fbos.scene3d.h);
      gl.uniform1f(u.uFocusDist, cam.focusDistance);
      gl.uniform1f(u.uAperture, cam.aperture);
      gl.uniform1f(u.uDepthScale, depthScale);
    });
    return this.fbos.dofOut;
  }

  _uploadAndDrawParticles(floatData) {
    const gl = this.gl;
    gl.bindVertexArray(this.partVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.partVbo);
    gl.bufferData(gl.ARRAY_BUFFER, floatData, gl.DYNAMIC_DRAW);
    const stride = 40;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 20);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 24);
    gl.drawArrays(gl.TRIANGLES, 0, floatData.length / 10);
    gl.bindVertexArray(null);
  }

  /**
   * Renders a Composition into an FBO (`targetFbo`) at time `t` (single temporal sample).
   */
  _renderCompSample(project, comp, t, targetFbo, options = {}, depth = 0) {
    if (depth > 4) return null;
    const evalState = evaluateCompAt(project, comp, t, options);
    evalStateCache.set(comp.id, evalState);

    // Pre-render visible Pre-comps first into cached offscreen textures
    const precompTextures = new Map();
    for (const layer of comp.layers || []) {
      if (layer.type !== 'precomp' || layer.visible === false) continue;
      const inP = layer.inPoint ?? 0, outP = layer.outPoint ?? comp.duration;
      if (t < inP || t > outP) continue;
      const subComp = project.comps.find((c) => c.id === layer.precomp?.compId);
      if (!subComp) continue;
      const subT = evalState.layerExtras.get(layer.id)?.precompTime ?? 0;
      const subFbo = this._createColorFBO(Math.min(this.width, subComp.width), Math.min(this.height, subComp.height));
      this._renderCompSample(project, subComp, clamp(subT, 0, subComp.duration), subFbo, {}, depth + 1);
      precompTextures.set(layer.id, { fbo: subFbo, tex: subFbo.tex, compW: subComp.width, compH: subComp.height });
    }

    const gl = this.gl;
    let compCur = this.fbos.compA;
    let compAlt = this.fbos.compB;
    if (depth > 0) {
      // Avoid clobbering parent compA/B when rendering subcomp
      compCur = this._createColorFBO(targetFbo.w, targetFbo.h);
      compAlt = this._createColorFBO(targetFbo.w, targetFbo.h);
    }
    this._clearFBO(compCur, 0, 0, 0, 0);

    const swapComp = () => { [compCur, compAlt] = [compAlt, compCur]; };

    // Determine visible layers bottom-to-top, grouping contiguous 3D scene layers
    const layers = comp.layers || [];
    const consumedAsMatte = new Set();
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i];
      if (l.trackMatte && l.trackMatte !== 'none' && i > 0) {
        consumedAsMatte.add(layers[i - 1].id);
      }
    }

    const isLayerActive = (l) => {
      if (l.visible === false || consumedAsMatte.has(l.id)) return false;
      const inP = l.inPoint ?? 0, outP = l.outPoint ?? comp.duration;
      return t >= inP && t <= outP;
    };

    const is3DBatchMember = (l) => {
      if (l.type === 'mesh3d' || l.type === 'particle') return true;
      if (l.is3D && ['shape', 'text', 'precomp'].includes(l.type)) {
        const ex = evalState.layerExtras.get(l.id);
        // If it has custom 2D masks, effects, or non-normal blend mode, render via 2D pipeline unless pure 3D
        if (l.blendMode && l.blendMode !== 'normal') return false;
        if ((ex?.masks?.length || 0) > 0) return false;
        if (l.trackMatte && l.trackMatte !== 'none') return false;
        return true;
      }
      return false;
    };

    let idx = layers.length - 1;
    while (idx >= 0) {
      const layer = layers[idx];
      if (!isLayerActive(layer)) {
        idx--;
        continue;
      }

      if (is3DBatchMember(layer)) {
        const batch = [];
        while (idx >= 0) {
          const cand = layers[idx];
          if (!isLayerActive(cand)) { idx--; continue; }
          if (is3DBatchMember(cand)) {
            batch.push(cand);
            idx--;
          } else {
            break;
          }
        }
        const sceneOut = this._render3DBatch(project, comp, evalState, batch, t, precompTextures);
        this._blendInto(compCur, sceneOut.tex, compAlt, 'normal', 1.0);
        swapComp();
        continue;
      }

      if (layer.type === 'adjustment') {
        const ex = evalState.layerExtras.get(layer.id);
        const h = evalState.hierarchy.get(layer.id);
        const op = clamp((h?.vals.opacity ?? 100) / 100, 0, 1);
        if (op > 0.01 && (ex?.effects?.length || 0) > 0) {
          this._drawFullscreen(this.progs.blit, this.fbos.layerA, (u) => {
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, compCur.tex);
            gl.uniform1i(u.uTex, 0);
            gl.uniform1f(u.uCompositeBg, 0);
          });
          const fxOut = this._applyEffectsStack(comp, ex.effects, this.fbos.layerA, this.fbos.layerB);
          let finalTex = fxOut.tex;
          if (ex.masks.length > 0) {
            this._rasterizeMasksToFBO(comp, layer, ex.masks, this.fbos.maskTemp);
            this._drawFullscreen(this.progs.maskMatte, this.fbos.matteTemp, (u) => {
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, fxOut.tex);
              gl.uniform1i(u.uSrcTex, 0);
              gl.activeTexture(gl.TEXTURE1);
              gl.bindTexture(gl.TEXTURE_2D, this.fbos.maskTemp.tex);
              gl.uniform1i(u.uMaskTex, 1);
              gl.uniform1i(u.uMode, 0);
              gl.uniform1f(u.uInvert, ex.masks.some((m) => m.inverted) ? 1.0 : 0.0);
            });
            finalTex = this.fbos.matteTemp.tex;
          }
          this._blendInto(compCur, finalTex, compAlt, layer.blendMode || 'normal', op);
          swapComp();
        }
        idx--;
        continue;
      }

      if (layer.type === 'shape' || layer.type === 'text' || layer.type === 'precomp') {
        const ex = evalState.layerExtras.get(layer.id);
        const h = evalState.hierarchy.get(layer.id);
        const op = clamp((h?.vals.opacity ?? 100) / 100, 0, 1);
        if (op > 0.01) {
          let srcTex;
          if (layer.type === 'precomp') {
            const pc = precompTextures.get(layer.id);
            if (!pc) { idx--; continue; }
            if (layer.is3D) {
              // Render single 3D plane into scene3d so perspective & blend mode both apply!
              const sceneOut = this._render3DBatch(project, comp, evalState, [layer], t, precompTextures);
              srcTex = sceneOut.tex;
            } else {
              // Composite 2D precomp with its transform
              this._clearFBO(this.fbos.layerA, 0, 0, 0, 0);
              const p3 = this.progs.plane3d;
              gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.layerA.fbo);
              gl.viewport(0, 0, this.fbos.layerA.w, this.fbos.layerA.h);
              gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
              gl.disable(gl.DEPTH_TEST);
              gl.enable(gl.BLEND);
              gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
              gl.useProgram(p3.prog);
              gl.uniformMatrix4fv(p3.u.uVP, false, new Float32Array(evalState.activeCam.vpMat));
              gl.uniformMatrix4fv(p3.u.uView, false, new Float32Array(evalState.activeCam.viewMat));
              gl.uniformMatrix4fv(p3.u.uModel, false, new Float32Array(h.worldMat));
              gl.uniform1f(p3.u.uOpacity, 1.0);
              gl.uniform1f(p3.u.uDepthScale, 6000.0);
              const verts = new Float32Array([0, 0, 0, 1, pc.compW, 0, 1, 1, 0, pc.compH, 0, 0, pc.compW, pc.compH, 1, 0]);
              gl.bindVertexArray(this.planeVao);
              gl.bindBuffer(gl.ARRAY_BUFFER, this.planeVbo);
              gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
              gl.enableVertexAttribArray(0);
              gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
              gl.enableVertexAttribArray(1);
              gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, pc.tex);
              gl.uniform1i(p3.u.uTex, 0);
              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
              gl.bindVertexArray(null);
              srcTex = this.fbos.layerA.tex;
            }
          } else {
            srcTex = this._rasterize2DToTex(comp, layer, evalState);
          }

          // Copy srcTex to layerA if not already there
          if (srcTex !== this.fbos.layerA.tex) {
            this._drawFullscreen(this.progs.blit, this.fbos.layerA, (u) => {
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, srcTex);
              gl.uniform1i(u.uTex, 0);
              gl.uniform1f(u.uCompositeBg, 0);
            });
          }

          let curLayerFbo = this.fbos.layerA;
          if ((ex?.effects?.length || 0) > 0) {
            curLayerFbo = this._applyEffectsStack(comp, ex.effects, this.fbos.layerA, this.fbos.layerB);
          }

          if ((ex?.masks?.length || 0) > 0) {
            const outFbo = curLayerFbo === this.fbos.layerA ? this.fbos.layerB : this.fbos.layerA;
            this._rasterizeMasksToFBO(comp, layer, ex.masks, this.fbos.maskTemp);
            this._drawFullscreen(this.progs.maskMatte, outFbo, (u) => {
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, curLayerFbo.tex);
              gl.uniform1i(u.uSrcTex, 0);
              gl.activeTexture(gl.TEXTURE1);
              gl.bindTexture(gl.TEXTURE_2D, this.fbos.maskTemp.tex);
              gl.uniform1i(u.uMaskTex, 1);
              gl.uniform1i(u.uMode, 0);
              gl.uniform1f(u.uInvert, ex.masks.some((m) => m.inverted) ? 1.0 : 0.0);
            });
            curLayerFbo = outFbo;
          }

          // Track Matte (using layer immediately above if present!)
          if (layer.trackMatte && layer.trackMatte !== 'none' && idx > 0) {
            const matteLayer = layers[idx - 1];
            const matteTex = this._rasterize2DToTex(comp, matteLayer, evalState);
            const matteModeMap = { alpha: 0, luma: 1, lumaInverted: 2, alphaInverted: 3 };
            const outFbo = curLayerFbo === this.fbos.layerA ? this.fbos.layerB : this.fbos.layerA;
            this._drawFullscreen(this.progs.maskMatte, outFbo, (u) => {
              gl.activeTexture(gl.TEXTURE0);
              gl.bindTexture(gl.TEXTURE_2D, curLayerFbo.tex);
              gl.uniform1i(u.uSrcTex, 0);
              gl.activeTexture(gl.TEXTURE1);
              gl.bindTexture(gl.TEXTURE_2D, matteTex);
              gl.uniform1i(u.uMaskTex, 1);
              gl.uniform1i(u.uMode, matteModeMap[layer.trackMatte] ?? 0);
              gl.uniform1f(u.uInvert, 0.0);
            });
            curLayerFbo = outFbo;
          }

          this._blendInto(compCur, curLayerFbo.tex, compAlt, layer.blendMode || 'normal', layer.is3D ? 1.0 : op);
          swapComp();
        }
      }
      idx--;
    }

    // Blit final sample to targetFbo
    this._drawFullscreen(this.progs.blit, targetFbo, (u) => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, compCur.tex);
      gl.uniform1i(u.uTex, 0);
      gl.uniform1f(u.uCompositeBg, 0);
    });

    if (depth > 0) {
      this._disposeFBO(compCur);
      this._disposeFBO(compAlt);
    }
    for (const pc of precompTextures.values()) {
      this._disposeFBO(pc.fbo);
    }

    return evalState;
  }

  /**
   * Public render entry point: renders `comp` at `t` to the WebGL 2 canvas,
   * applying temporal shutter Motion Blur when enabled without mutating simulation state!
   * Returns the main `evalState` at center time `t` for aligned Gizmo overlays.
   */
  render(project, comp, t, options = {}) {
    const gl = this.gl;
    const mb = comp.motionBlur || { enabled: false };
    const hasBlurLayers = (comp.layers || []).some((l) => l.visible !== false && l.motionBlur && t >= (l.inPoint ?? 0) && t <= (l.outPoint ?? comp.duration));
    const useMB = Boolean(mb.enabled && hasBlurLayers && !options.disableMotionBlur);
    const numSamples = useMB ? (options.mbSamples || (options.interactive ? 3 : 5)) : 1;

    const bgRgb = hexToRgb01(comp.bgColor || '#0c0e13');
    let mainEval = null;

    if (numSamples <= 1) {
      mainEval = this._renderCompSample(project, comp, t, this.fbos.accumA, options, 0);
      this._drawFullscreen(this.progs.blit, null, (u) => {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.fbos.accumA.tex);
        gl.uniform1i(u.uTex, 0);
        gl.uniform3f(u.uBgColor, bgRgb[0], bgRgb[1], bgRgb[2]);
        gl.uniform1f(u.uCompositeBg, comp.transparentBg ? 0.0 : 1.0);
      });
    } else {
      const frameDur = 1 / (comp.fps || 60);
      const shutterDur = frameDur * ((mb.shutterAngle ?? 180) / 360);
      const phaseShift = frameDur * ((mb.shutterPhase ?? -90) / 360);
      const tStart = t + phaseShift;

      let accCur = this.fbos.accumA;
      let accAlt = this.fbos.accumB;
      this._clearFBO(accCur, 0, 0, 0, 0);
      const weight = 1 / numSamples;

      for (let s = 0; s < numSamples; s++) {
        const st = clamp(tStart + (s / Math.max(1, numSamples - 1)) * shutterDur, 0, comp.duration);
        const ev = this._renderCompSample(project, comp, st, this.fbos.precompOut, options, 0);
        if (Math.abs(st - t) < 1e-4 || s === Math.floor(numSamples / 2)) {
          mainEval = ev;
        }
        this._drawFullscreen(this.progs.accum, accAlt, (u) => {
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, accCur.tex);
          gl.uniform1i(u.uAccTex, 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, this.fbos.precompOut.tex);
          gl.uniform1i(u.uSampleTex, 1);
          gl.uniform1f(u.uWeight, weight);
        });
        [accCur, accAlt] = [accAlt, accCur];
      }
      if (!mainEval) mainEval = evaluateCompAt(project, comp, t, options);

      this._drawFullscreen(this.progs.blit, null, (u) => {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, accCur.tex);
        gl.uniform1i(u.uTex, 0);
        gl.uniform3f(u.uBgColor, bgRgb[0], bgRgb[1], bgRgb[2]);
        gl.uniform1f(u.uCompositeBg, comp.transparentBg ? 0.0 : 1.0);
      });
    }

    gl.flush();
    return mainEval;
  }
}

const evalStateCache = new Map();
