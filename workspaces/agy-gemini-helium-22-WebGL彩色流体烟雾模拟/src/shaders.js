(function (global) {
  'use strict';

  var App = global.FluidApp = global.FluidApp || {};

  // Exact neutral zero (128 / 255) ensures 8-bit UNORM quantization never drifts at rest.
  var PACK_CONSTANTS = {
    ZERO: 128.0 / 255.0,
    VEL_MAX: 120.0,
    DIV_MAX: 100.0,
    CURL_MAX: 140.0,
    PRESSURE_MAX: 160.0
  };

  function fmtFloat(n) {
    var s = String(n);
    if (s.indexOf('.') === -1 && s.indexOf('e') === -1 && s.indexOf('E') === -1) {
      return s + '.0';
    }
    return s;
  }

  var FRAG_HEADER = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    'precision highp sampler2D;',
    '#else',
    'precision mediump float;',
    'precision mediump sampler2D;',
    '#endif',
    ''
  ].join('\n');

  function buildPackHelpers(usePacked) {
    if (!usePacked) {
      return [
        'vec2 unpackVel (vec2 p) { return p; }',
        'vec2 packVel (vec2 v) { return v; }',
        'float unpackDiv (float p) { return p; }',
        'float packDiv (float v) { return v; }',
        'float unpackCurl (float p) { return p; }',
        'float packCurl (float v) { return v; }',
        'float unpackPressure (float p) { return p; }',
        'float packPressure (float v) { return v; }',
        ''
      ].join('\n');
    }

    var velMax = fmtFloat(PACK_CONSTANTS.VEL_MAX);
    var divMax = fmtFloat(PACK_CONSTANTS.DIV_MAX);
    var curlMax = fmtFloat(PACK_CONSTANTS.CURL_MAX);
    var pressureMax = fmtFloat(PACK_CONSTANTS.PRESSURE_MAX);

    return [
      'const float PACK_ZERO = 128.0 / 255.0;',
      'const float VEL_MAX = ' + velMax + ';',
      'const float DIV_MAX = ' + divMax + ';',
      'const float CURL_MAX = ' + curlMax + ';',
      'const float PRESSURE_MAX = ' + pressureMax + ';',
      '',
      'vec2 unpackVel (vec2 p) { return (p - PACK_ZERO) * (2.0 * VEL_MAX); }',
      'vec2 packVel (vec2 v) { return clamp(v / (2.0 * VEL_MAX) + PACK_ZERO, 0.0, 1.0); }',
      'float unpackDiv (float p) { return (p - PACK_ZERO) * (2.0 * DIV_MAX); }',
      'float packDiv (float v) { return clamp(v / (2.0 * DIV_MAX) + PACK_ZERO, 0.0, 1.0); }',
      'float unpackCurl (float p) { return (p - PACK_ZERO) * (2.0 * CURL_MAX); }',
      'float packCurl (float v) { return clamp(v / (2.0 * CURL_MAX) + PACK_ZERO, 0.0, 1.0); }',
      'float unpackPressure (float p) { return (p - PACK_ZERO) * (2.0 * PRESSURE_MAX); }',
      'float packPressure (float v) { return clamp(v / (2.0 * PRESSURE_MAX) + PACK_ZERO, 0.0, 1.0); }',
      ''
    ].join('\n');
  }

  function buildBilerpHelper(supportLinear) {
    if (supportLinear) {
      return [
        'vec4 sampleField (sampler2D sam, vec2 uv, vec2 tsize) {',
        '  return texture2D(sam, uv);',
        '}',
        ''
      ].join('\n');
    }

    return [
      'vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {',
      '  vec2 st = uv / tsize - 0.5;',
      '  vec2 iuv = floor(st);',
      '  vec2 fuv = fract(st);',
      '  vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);',
      '  vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);',
      '  vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);',
      '  vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);',
      '  return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);',
      '}',
      '',
      'vec4 sampleField (sampler2D sam, vec2 uv, vec2 tsize) {',
      '  return bilerp(sam, uv, tsize);',
      '}',
      ''
    ].join('\n');
  }

  function createSources(ext) {
    var opts = ext || {};
    var usePacked = !!opts.usePackedUByte;
    var supportLinear = !!opts.supportLinearFiltering;

    var packHelpers = buildPackHelpers(usePacked);
    var sampleHelper = buildBilerpHelper(supportLinear);

    // GLSL ES 1.00 shared vertex shader for all full-screen fluid & post passes.
    var baseVertexShader = [
      'precision highp float;',
      '',
      'attribute vec2 aPosition;',
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      'uniform vec2 texelSize;',
      '',
      'void main () {',
      '  vUv = aPosition * 0.5 + 0.5;',
      '  vL = vUv - vec2(texelSize.x, 0.0);',
      '  vR = vUv + vec2(texelSize.x, 0.0);',
      '  vT = vUv + vec2(0.0, texelSize.y);',
      '  vB = vUv - vec2(0.0, texelSize.y);',
      '  gl_Position = vec4(aPosition, 0.0, 1.0);',
      '}'
    ].join('\n');

    var blurShader = [
      FRAG_HEADER,
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      'uniform sampler2D uTexture;',
      '',
      'void main () {',
      '  vec4 sum = texture2D(uTexture, vUv) * 0.40;',
      '  sum += texture2D(uTexture, vL) * 0.15;',
      '  sum += texture2D(uTexture, vR) * 0.15;',
      '  sum += texture2D(uTexture, vT) * 0.15;',
      '  sum += texture2D(uTexture, vB) * 0.15;',
      '  gl_FragColor = vec4(sum.rgb, 1.0);',
      '}'
    ].join('\n');

    var clearShader = [
      FRAG_HEADER,
      usePacked ? 'const float PACK_ZERO = 128.0 / 255.0;' : '',
      'varying vec2 vUv;',
      'uniform sampler2D uTexture;',
      'uniform float value;',
      'uniform int uIsSigned;',
      '',
      'void main () {',
      '  vec3 base = texture2D(uTexture, vUv).rgb;',
      usePacked
        ? '  if (uIsSigned == 1) {\n    vec3 scaled = clamp((base - PACK_ZERO) * value + PACK_ZERO, 0.0, 1.0);\n    gl_FragColor = vec4(scaled, 1.0);\n    return;\n  }'
        : '',
      '  gl_FragColor = vec4(base * value, 1.0);',
      '}'
    ].join('\n');

    var colorShader = [
      FRAG_HEADER,
      'uniform vec4 color;',
      '',
      'void main () {',
      '  gl_FragColor = color;',
      '}'
    ].join('\n');

    var splatShader = [
      FRAG_HEADER,
      packHelpers,
      'varying vec2 vUv;',
      'uniform sampler2D uTarget;',
      'uniform float aspectRatio;',
      'uniform vec3 color;',
      'uniform vec2 point;',
      'uniform float radius;',
      'uniform int uIsVelocity;',
      'uniform int uIsDye;',
      '',
      'void main () {',
      '  vec2 p = vUv - point;',
      '  p.x *= aspectRatio;',
      '  vec3 splat = exp(-dot(p, p) / max(radius, 0.0001)) * color;',
      '  vec3 base = texture2D(uTarget, vUv).rgb;',
      '  if (uIsVelocity == 1) {',
      usePacked
        ? '    vec2 vel = unpackVel(base.xy) + splat.xy;\n    gl_FragColor = vec4(packVel(vel), 0.0, 1.0);'
        : '    vec2 vel = clamp(base.xy + splat.xy, -900.0, 900.0);\n    gl_FragColor = vec4(vel, 0.0, 1.0);',
      '  } else if (uIsDye == 1) {',
      usePacked
        ? '    vec3 added = splat * (1.0 - base * 0.36);\n    gl_FragColor = vec4(clamp(base + added, 0.0, 1.0), 1.0);'
        : '    vec3 added = splat * (1.0 - min(base, vec3(1.8)) * 0.34);\n    gl_FragColor = vec4(min(max(base + added, vec3(0.0)), vec3(1.95)), 1.0);',
      '  } else {',
      usePacked
        ? '    gl_FragColor = vec4(clamp(base + splat, 0.0, 1.0), 1.0);'
        : '    gl_FragColor = vec4(base + splat, 1.0);',
      '  }',
      '}'
    ].join('\n');

    var curlShader = [
      FRAG_HEADER,
      packHelpers,
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      'uniform sampler2D uVelocity;',
      '',
      'void main () {',
      '  float L = unpackVel(texture2D(uVelocity, vL).xy).y;',
      '  float R = unpackVel(texture2D(uVelocity, vR).xy).y;',
      '  float T = unpackVel(texture2D(uVelocity, vT).xy).x;',
      '  float B = unpackVel(texture2D(uVelocity, vB).xy).x;',
      '  float vorticity = 0.5 * (R - L - T + B);',
      usePacked
        ? '  gl_FragColor = vec4(packCurl(vorticity), PACK_ZERO, PACK_ZERO, 1.0);'
        : '  gl_FragColor = vec4(vorticity, 0.0, 0.0, 1.0);',
      '}'
    ].join('\n');

    var vorticityShader = [
      FRAG_HEADER,
      packHelpers,
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      'uniform sampler2D uVelocity;',
      'uniform sampler2D uCurl;',
      'uniform float curl;',
      'uniform float dt;',
      '',
      'void main () {',
      '  float L = unpackCurl(texture2D(uCurl, vL).x);',
      '  float R = unpackCurl(texture2D(uCurl, vR).x);',
      '  float T = unpackCurl(texture2D(uCurl, vT).x);',
      '  float B = unpackCurl(texture2D(uCurl, vB).x);',
      '  float C = unpackCurl(texture2D(uCurl, vUv).x);',
      '',
      '  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));',
      '  force /= length(force) + 0.002;',
      '  force *= curl * C;',
      '  force.y *= -1.0;',
      '',
      '  vec2 vel = unpackVel(texture2D(uVelocity, vUv).xy);',
      '  vel += force * dt;',
      usePacked
        ? '  gl_FragColor = vec4(packVel(vel), PACK_ZERO, 1.0);'
        : '  vel = clamp(vel, -1000.0, 1000.0);\n  gl_FragColor = vec4(vel, 0.0, 1.0);',
      '}'
    ].join('\n');

    var divergenceShader = [
      FRAG_HEADER,
      packHelpers,
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      'uniform sampler2D uVelocity;',
      '',
      'void main () {',
      '  float L = unpackVel(texture2D(uVelocity, vL).xy).x;',
      '  float R = unpackVel(texture2D(uVelocity, vR).xy).x;',
      '  float T = unpackVel(texture2D(uVelocity, vT).xy).y;',
      '  float B = unpackVel(texture2D(uVelocity, vB).xy).y;',
      '  vec2 C = unpackVel(texture2D(uVelocity, vUv).xy);',
      '',
      '  if (vL.x < 0.0) { L = -C.x; }',
      '  if (vR.x > 1.0) { R = -C.x; }',
      '  if (vT.y > 1.0) { T = -C.y; }',
      '  if (vB.y < 0.0) { B = -C.y; }',
      '',
      '  float div = 0.5 * (R - L + T - B);',
      usePacked
        ? '  gl_FragColor = vec4(packDiv(div), PACK_ZERO, PACK_ZERO, 1.0);'
        : '  gl_FragColor = vec4(div, 0.0, 0.0, 1.0);',
      '}'
    ].join('\n');

    var pressureShader = [
      FRAG_HEADER,
      packHelpers,
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      'uniform sampler2D uPressure;',
      'uniform sampler2D uDivergence;',
      '',
      'void main () {',
      '  float L = unpackPressure(texture2D(uPressure, vL).x);',
      '  float R = unpackPressure(texture2D(uPressure, vR).x);',
      '  float T = unpackPressure(texture2D(uPressure, vT).x);',
      '  float B = unpackPressure(texture2D(uPressure, vB).x);',
      '  float C = unpackPressure(texture2D(uPressure, vUv).x);',
      '  float div = unpackDiv(texture2D(uDivergence, clamp(vUv, 0.0, 1.0)).x);',
      '',
      '  if (vL.x < 0.0) { L = C; }',
      '  if (vR.x > 1.0) { R = C; }',
      '  if (vT.y > 1.0) { T = C; }',
      '  if (vB.y < 0.0) { B = C; }',
      '',
      '  float pressure = (L + R + B + T - div) * 0.25;',
      usePacked
        ? '  gl_FragColor = vec4(packPressure(pressure), PACK_ZERO, PACK_ZERO, 1.0);'
        : '  gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);',
      '}'
    ].join('\n');

    var gradientSubtractShader = [
      FRAG_HEADER,
      packHelpers,
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      'uniform sampler2D uPressure;',
      'uniform sampler2D uVelocity;',
      '',
      'void main () {',
      '  float L = unpackPressure(texture2D(uPressure, vL).x);',
      '  float R = unpackPressure(texture2D(uPressure, vR).x);',
      '  float T = unpackPressure(texture2D(uPressure, vT).x);',
      '  float B = unpackPressure(texture2D(uPressure, vB).x);',
      '  float C = unpackPressure(texture2D(uPressure, vUv).x);',
      '',
      '  if (vL.x < 0.0) { L = C; }',
      '  if (vR.x > 1.0) { R = C; }',
      '  if (vT.y > 1.0) { T = C; }',
      '  if (vB.y < 0.0) { B = C; }',
      '',
      '  vec2 vel = unpackVel(texture2D(uVelocity, vUv).xy);',
      '  vel.xy -= 0.5 * vec2(R - L, T - B);',
      usePacked
        ? '  gl_FragColor = vec4(packVel(vel), PACK_ZERO, 1.0);'
        : '  vel = clamp(vel, -1000.0, 1000.0);\n  gl_FragColor = vec4(vel, 0.0, 1.0);',
      '}'
    ].join('\n');

    var advectionShader = [
      FRAG_HEADER,
      packHelpers,
      sampleHelper,
      'varying vec2 vUv;',
      'uniform sampler2D uVelocity;',
      'uniform sampler2D uSource;',
      'uniform vec2 texelSize;',
      'uniform vec2 dyeTexelSize;',
      'uniform float dt;',
      'uniform float dissipation;',
      'uniform int uIsVelocity;',
      '',
      'void main () {',
      '  vec2 srcTexel = (uIsVelocity == 1) ? texelSize : dyeTexelSize;',
      '  vec2 vel = unpackVel(sampleField(uVelocity, vUv, texelSize).xy);',
      '  vec2 coord = clamp(vUv - dt * vel * texelSize, 0.5 * srcTexel, 1.0 - 0.5 * srcTexel);',
      '  vec4 result = sampleField(uSource, coord, srcTexel);',
      '  float decay = 1.0 / (1.0 + max(dissipation, 0.0) * dt);',
      '  if (uIsVelocity == 1) {',
      usePacked
        ? '    gl_FragColor = vec4(packVel(unpackVel(result.xy) * decay), PACK_ZERO, 1.0);'
        : '    gl_FragColor = vec4(clamp(result.xy * decay, -1000.0, 1000.0), 0.0, 1.0);',
      '  } else {',
      usePacked
        ? '    gl_FragColor = vec4(clamp(result.rgb * decay, 0.0, 1.0), 1.0);'
        : '    gl_FragColor = vec4(max(result.rgb * decay, vec3(0.0)), 1.0);',
      '  }',
      '}'
    ].join('\n');

    var bloomPrefilterShader = [
      FRAG_HEADER,
      'varying vec2 vUv;',
      'uniform sampler2D uTexture;',
      'uniform vec3 curve;',
      'uniform float threshold;',
      '',
      'void main () {',
      '  vec3 c = texture2D(uTexture, vUv).rgb;',
      '  float br = max(c.r, max(c.g, c.b));',
      '  float rq = clamp(br - curve.x, 0.0, curve.y);',
      '  rq = curve.z * rq * rq;',
      '  c *= max(rq, br - threshold) / max(br, 0.0001);',
      '  gl_FragColor = vec4(max(c, vec3(0.0)), 1.0);',
      '}'
    ].join('\n');

    var bloomBlurShader = [
      FRAG_HEADER,
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      'uniform sampler2D uTexture;',
      '',
      'void main () {',
      '  vec3 sum = texture2D(uTexture, vUv).rgb * 0.40;',
      '  sum += texture2D(uTexture, vL).rgb * 0.15;',
      '  sum += texture2D(uTexture, vR).rgb * 0.15;',
      '  sum += texture2D(uTexture, vT).rgb * 0.15;',
      '  sum += texture2D(uTexture, vB).rgb * 0.15;',
      '  gl_FragColor = vec4(sum, 1.0);',
      '}'
    ].join('\n');

    var bloomFinalShader = [
      FRAG_HEADER,
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      'uniform sampler2D uTexture;',
      'uniform float intensity;',
      '',
      'void main () {',
      '  vec3 sum = texture2D(uTexture, vUv).rgb * 0.28;',
      '  sum += texture2D(uTexture, vL).rgb * 0.18;',
      '  sum += texture2D(uTexture, vR).rgb * 0.18;',
      '  sum += texture2D(uTexture, vT).rgb * 0.18;',
      '  sum += texture2D(uTexture, vB).rgb * 0.18;',
      '  gl_FragColor = vec4(sum * intensity, 1.0);',
      '}'
    ].join('\n');

    var displayShader = [
      FRAG_HEADER,
      'varying vec2 vUv;',
      'varying vec2 vL;',
      'varying vec2 vR;',
      'varying vec2 vT;',
      'varying vec2 vB;',
      '',
      'uniform sampler2D uTexture;',
      'uniform sampler2D uBloom;',
      'uniform vec2 texelSize;',
      'uniform vec2 uResolution;',
      'uniform vec3 uBgColor;',
      'uniform int uMode;',
      'uniform float uBloomIntensity;',
      'uniform float uShadingStrength;',
      'uniform float uExposure;',
      'uniform float uTime;',
      'uniform float uUseBloom;',
      '',
      // Precision-safe procedural hash (avoids sin()-based artifacts on mobile GPUs).
      'float hash12 (vec2 p) {',
      '  vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
      '  p3 += dot(p3, p3.yzx + 33.33);',
      '  return fract((p3.x + p3.y) * p3.z);',
      '}',
      '',
      'float valueNoise (vec2 p) {',
      '  vec2 i = floor(p);',
      '  vec2 f = fract(p);',
      '  vec2 u = f * f * (3.0 - 2.0 * f);',
      '  float a = hash12(i);',
      '  float b = hash12(i + vec2(1.0, 0.0));',
      '  float c = hash12(i + vec2(0.0, 1.0));',
      '  float d = hash12(i + vec2(1.0, 1.0));',
      '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
      '}',
      '',
      'float fbmPaper (vec2 p) {',
      '  float v = 0.0;',
      '  float amp = 0.5;',
      '  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);',
      '  for (int i = 0; i < 4; i++) {',
      '    v += amp * valueNoise(p);',
      '    p = rot * p * 2.04 + vec2(17.1, 31.7);',
      '    amp *= 0.5;',
      '  }',
      '  return v;',
      '}',
      '',
      // Triangular PDF anti-banding dither (±0.65 / 255.0).
      'float triDither (vec2 fragCoord) {',
      '  float r1 = hash12(fragCoord + vec2(0.7, 1.3));',
      '  float r2 = hash12(fragCoord * 1.13 + vec2(19.1, 7.7));',
      '  return (r1 + r2 - 1.0) * (0.65 / 255.0);',
      '}',
      '',
      // Narkowicz ACES Filmic curve for incandescent highlight roll-off.
      'vec3 acesFilm (vec3 x) {',
      '  const float a = 2.51;',
      '  const float b = 0.03;',
      '  const float c = 2.43;',
      '  const float d = 0.59;',
      '  const float e = 0.14;',
      '  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);',
      '}',
      '',
      'void main () {',
      '  vec3 c = max(texture2D(uTexture, vUv).rgb, vec3(0.0));',
      '  vec3 cL = max(texture2D(uTexture, vL).rgb, vec3(0.0));',
      '  vec3 cR = max(texture2D(uTexture, vR).rgb, vec3(0.0));',
      '  vec3 cT = max(texture2D(uTexture, vT).rgb, vec3(0.0));',
      '  vec3 cB = max(texture2D(uTexture, vB).rgb, vec3(0.0));',
      '  float dither = triDither(gl_FragCoord.xy);',
      '',
      '  if (uMode == 1) {',
      '    // --- Ink wash mode: procedural Xuan rice paper + Beer-Lambert + capillary edge pooling ---',
      '    vec2 res = max(uResolution, vec2(1.0));',
      '    vec2 px = vUv * res;',
      '    vec2 aspectUv = (vUv - 0.5) * vec2(res.x / res.y, 1.0);',
      '',
      '    // Layered pulp mottling and crossed anisotropic mulberry fibers.',
      '    float pulpCoarse = fbmPaper(aspectUv * 5.2 + vec2(3.7, 9.2));',
      '    float pulpFine = valueNoise(px * 0.065 + vec2(11.3, 4.1));',
      '    float fiberA = valueNoise(vec2(px.x * 0.045, px.y * 0.42) + vec2(2.1, 14.7));',
      '    float fiberB = valueNoise(vec2(px.x * 0.36 + px.y * 0.14, px.y * 0.055 - px.x * 0.08) + vec2(19.4, 5.3));',
      '    float fibers = smoothstep(0.62, 0.92, fiberA) * 0.55 + smoothstep(0.65, 0.95, fiberB) * 0.45;',
      '',
      '    // Sparse organic cellulose flecks.',
      '    float fleckDark = smoothstep(0.992, 0.999, hash12(floor(px * 0.55)));',
      '    float fleckLight = smoothstep(0.985, 0.998, hash12(floor(px * 0.38) + vec2(43.2, 17.9)));',
      '',
      '    vec3 paper = uBgColor;',
      '    paper += (pulpCoarse - 0.5) * vec3(0.032, 0.030, 0.026);',
      '    paper += (pulpFine - 0.5) * vec3(0.018, 0.017, 0.014);',
      '    paper += fibers * vec3(0.016, 0.014, 0.008);',
      '    paper -= fleckDark * vec3(0.068, 0.072, 0.082);',
      '    paper += fleckLight * vec3(0.014, 0.012, 0.008);',
      '',
      '    // Subtle warm deckle edge vignette.',
      '    float edgeWobble = (pulpCoarse - 0.5) * 0.08;',
      '    float inkDist = length((vUv - 0.5) * vec2(1.04, 1.0)) + edgeWobble;',
      '    float deckle = smoothstep(0.42, 0.96, inkDist);',
      '    paper *= mix(vec3(1.0), vec3(0.925, 0.902, 0.860), deckle * 0.88);',
      '',
      '    // Beer-Lambert pigment absorption gently modulated by paper tooth.',
      '    float absorbMod = 1.0 + (pulpCoarse - 0.5) * 0.16 + fibers * 0.08;',
      '    vec3 transmittance = exp(-c * 2.15 * absorbMod);',
      '',
      '    // Capillary ink edge darkening (wet pigment pooling along fiber boundaries).',
      '    float cDen = dot(c, vec3(0.3333));',
      '    float lDen = dot(cL, vec3(0.3333));',
      '    float rDen = dot(cR, vec3(0.3333));',
      '    float tDen = dot(cT, vec3(0.3333));',
      '    float bDen = dot(cB, vec3(0.3333));',
      '    float gradDen = length(vec2(rDen - lDen, tDen - bDen));',
      '    float edgeMask = smoothstep(0.015, 0.28, cDen) * smoothstep(0.004, 0.16, gradDen);',
      '    vec3 edgeTint = mix(vec3(0.88, 0.86, 0.82), clamp(transmittance * 1.15, 0.0, 1.0), 0.35);',
      '    float edgeStrength = (0.14 + 0.18 * clamp(uShadingStrength, 0.0, 1.0)) * edgeMask;',
      '',
      '    vec3 inkColor = paper * transmittance;',
      '    inkColor *= mix(vec3(1.0), edgeTint * 0.72, clamp(edgeStrength, 0.0, 0.45));',
      '    gl_FragColor = vec4(clamp(inkColor + vec3(dither), 0.0, 1.0), 1.0);',
      '    return;',
      '  }',
      '',
      '  // --- Emissive HDR mode: silky 3D volumetric shading + bloom + ACES tone mapping ---',
      '  float dC = length(c);',
      '  float dx = length(cR) - length(cL);',
      '  float dy = length(cT) - length(cB);',
      '  vec3 normal = normalize(vec3(dx, dy, 0.16));',
      '  vec3 lightDir = normalize(vec3(0.40, -0.50, 0.77));',
      '  vec3 halfVec = normalize(lightDir + vec3(0.0, 0.0, 1.0));',
      '',
      '  float shadeMix = clamp(uShadingStrength, 0.0, 1.0);',
      '  float diffuse = dot(normal, lightDir) * 0.5 + 0.5;',
      '  float shadeFactor = mix(1.0, 0.70 + 0.58 * diffuse, shadeMix);',
      '  float spec = pow(max(dot(normal, halfVec), 0.0), 18.0);',
      '  float specAmt = spec * 0.22 * shadeMix * smoothstep(0.04, 0.45, dC);',
      '  vec3 shadedDye = c * shadeFactor + mix(c, vec3(1.0), 0.45) * specAmt;',
      '',
      '  vec3 bloom = max(texture2D(uBloom, vUv).rgb, vec3(0.0));',
      '  vec3 bloomScaled = bloom * max(uBloomIntensity, 0.0) * clamp(uUseBloom, 0.0, 1.0);',
      '',
      '  vec3 hdr = max(shadedDye * max(uExposure, 0.0), vec3(0.0)) + bloomScaled;',
      '  vec3 mapped = acesFilm(hdr);',
      '',
      '  // Subtle gallery vignette preserving deep preset background hue.',
      '  float dist = length((vUv - 0.5) * vec2(1.08, 1.0));',
      '  float vignette = 1.0 - 0.18 * smoothstep(0.38, 0.92, dist);',
      '  vec3 bg = uBgColor * vignette;',
      '',
      '  // Screen composite keeps empty dark ground pure while incandescent plumes never clip.',
      '  vec3 color = bg + mapped - bg * mapped;',
      '  gl_FragColor = vec4(clamp(color + vec3(dither), 0.0, 1.0), 1.0);',
      '}'
    ].join('\n');

    // Diagnostic readback shader: maps signed float channels into RGBA UNSIGNED_BYTE.
    var diagPackShader = [
      FRAG_HEADER,
      'varying vec2 vUv;',
      'uniform sampler2D uTexture;',
      'uniform float uScale;',
      'uniform int uChannel;',
      '',
      'void main () {',
      '  vec4 v = texture2D(uTexture, vUv);',
      '  float invRange = 1.0 / (2.0 * max(uScale, 0.0001));',
      '  vec3 rgb = v.rgb;',
      '  if (uChannel == 1) {',
      '    rgb = vec3(v.r);',
      '  } else if (uChannel == 2) {',
      '    rgb = vec3(v.g);',
      '  } else if (uChannel == 3) {',
      '    rgb = vec3(v.b);',
      '  } else if (uChannel == 4) {',
      '    rgb = vec3(v.a);',
      '  }',
      '  gl_FragColor = vec4(clamp(rgb * invRange + 0.5, 0.0, 1.0), 1.0);',
      '}'
    ].join('\n');

    return {
      baseVertexShader: baseVertexShader,
      blurShader: blurShader,
      clearShader: clearShader,
      colorShader: colorShader,
      splatShader: splatShader,
      curlShader: curlShader,
      vorticityShader: vorticityShader,
      divergenceShader: divergenceShader,
      pressureShader: pressureShader,
      gradientSubtractShader: gradientSubtractShader,
      advectionShader: advectionShader,
      bloomPrefilterShader: bloomPrefilterShader,
      bloomBlurShader: bloomBlurShader,
      bloomFinalShader: bloomFinalShader,
      displayShader: displayShader,
      diagPackShader: diagPackShader
    };
  }

  App.Shaders = {
    PACK_CONSTANTS: PACK_CONSTANTS,
    createSources: createSources
  };
})(window);
