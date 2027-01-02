// WebGL2 底层：着色器、顶点布局、阴影贴图与后处理（Bloom + 色调映射）
export function compileShader(gl, type, src, name = '') {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    console.error(`[shader:${name}] 编译失败:\n${log}`);
    throw new Error(`Shader compile failed (${name}): ${log}`);
  }
  return sh;
}

export function createProgram(gl, vsSrc, fsSrc, name = '') {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, name + '.vs');
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, name + '.fs');
  const p = gl.createProgram();
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p);
    console.error(`[program:${name}] 链接失败:\n${log}`);
    throw new Error(`Program link failed (${name}): ${log}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    if (!info) continue;
    const base = info.name.replace(/\[0\]$/, '');
    uniforms[base] = gl.getUniformLocation(p, info.name);
  }
  return { program: p, u: uniforms, name };
}

/** 创建交错顶点数组对象。attrs: [{loc,size}]，stride 为各 size 之和 */
export function makeVAO(gl, data, attrs) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  const stride = attrs.reduce((s, a) => s + a.size, 0);
  let offset = 0;
  for (const a of attrs) {
    gl.enableVertexAttribArray(a.loc);
    gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, stride * 4, offset * 4);
    offset += a.size;
  }
  gl.bindVertexArray(null);
  return { vao, buf, count: data.length / stride };
}

export function deleteVAO(gl, obj) {
  if (!obj) return;
  if (obj.buf) gl.deleteBuffer(obj.buf);
  if (obj.vao) gl.deleteVertexArray(obj.vao);
}

// ---------------------------------------------------------------------------
// GLSL 源码
// ---------------------------------------------------------------------------
export const MESH_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec4 aColor;
layout(location=3) in float aPart;
uniform mat4 uModel;
uniform mat4 uPart[8];
uniform mat4 uViewProj;
uniform mat4 uLightVP;
out vec3 vWorld;
out vec3 vNormal;
out vec4 vColor;
out vec4 vShadowCoord;
void main(){
  mat4 m = uModel * uPart[int(aPart + 0.5)];
  vec4 wp = m * vec4(aPos, 1.0);
  vWorld = wp.xyz;
  vNormal = normalize(mat3(m) * aNormal);
  vColor = aColor;
  vShadowCoord = uLightVP * wp;
  gl_Position = uViewProj * wp;
}`;

export const MESH_FS = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec4 vColor;
in vec4 vShadowCoord;
uniform vec3 uCamPos;
uniform vec4 uTint;
uniform float uEmissive;
uniform float uFlash;
uniform float uAlpha;
uniform float uSpec;
uniform float uHighlight;
uniform float uTime;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uRimColor;
uniform vec3 uPointPos[6];
uniform vec3 uPointColor[6];
uniform float uPointRange[6];
uniform sampler2D uShadowMap;
uniform vec2 uShadowTexel;
out vec4 outColor;
float shadowFactor(){
  vec3 sc = vShadowCoord.xyz / vShadowCoord.w;
  sc = sc * 0.5 + 0.5;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
  float bias = 0.0022;
  float sum = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float d = texture(uShadowMap, sc.xy + vec2(float(x), float(y)) * uShadowTexel).r;
      sum += (sc.z - bias <= d) ? 1.0 : 0.0;
    }
  }
  return sum / 9.0;
}
void main(){
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorld);
  vec3 L = normalize(uLightDir);
  float emissive = vColor.a;
  vec3 base = vColor.rgb * uTint.rgb;
  float sh = shadowFactor();
  float ndl = max(dot(N, L), 0.0);
  vec3 direct = uLightColor * ndl * sh;
  vec3 hemi = mix(uGroundColor, uSkyColor, N.y * 0.5 + 0.5);
  vec3 col = base * (hemi * 0.58 + direct);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 42.0) * uSpec * sh;
  col += uLightColor * spec;
  for (int i = 0; i < 6; i++) {
    vec3 d = uPointPos[i] - vWorld;
    float dist = length(d);
    float att = clamp(1.0 - dist / max(uPointRange[i], 0.001), 0.0, 1.0);
    att = att * att;
    float nl = max(dot(N, d / max(dist, 0.001)), 0.0);
    col += base * uPointColor[i] * (nl * att * 1.9);
  }
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  col += uRimColor * rim * (0.22 + emissive * 0.4);
  float pulse = 0.82 + 0.18 * sin(uTime * 4.2 + vWorld.x * 1.4 + vWorld.z * 1.1);
  vec3 em = base * (1.35 + uEmissive * 2.3) * pulse + base * 0.2;
  col = mix(col, em, emissive);
  col += vec3(1.0, 0.93, 0.86) * uFlash * 0.95;
  col += uRimColor * (uHighlight * (0.55 + rim * 1.1));
  float distCam = length(uCamPos - vWorld);
  float f = clamp(1.0 - exp(-uFogDensity * uFogDensity * distCam * distCam), 0.0, 0.88);
  col = mix(col, uFogColor, f);
  outColor = vec4(col, uTint.a * uAlpha);
}`;

export const DEPTH_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=3) in float aPart;
uniform mat4 uModel;
uniform mat4 uPart[8];
uniform mat4 uLightVP;
void main(){
  mat4 m = uModel * uPart[int(aPart + 0.5)];
  gl_Position = uLightVP * (m * vec4(aPos, 1.0));
}`;

export const DEPTH_FS = `#version 300 es
precision mediump float;
void main(){}`;

export const SURFACE_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in float aEmis;
layout(location=4) in vec2 aUv;
layout(location=5) in float aType;
uniform mat4 uModel;
uniform mat4 uViewProj;
out vec3 vWorld;
out vec3 vNormal;
out vec3 vColor;
out float vEmis;
out vec2 vUv;
out float vType;
void main(){
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorld = wp.xyz;
  vNormal = normalize(mat3(uModel) * aNormal);
  vColor = aColor; vEmis = aEmis; vUv = aUv; vType = aType;
  gl_Position = uViewProj * wp;
}`;

export const SURFACE_FS = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec3 vNormal;
in vec3 vColor;
in float vEmis;
in vec2 vUv;
in float vType;
uniform float uTime;
uniform float uAlpha;
uniform vec3 uCamPos;
uniform vec3 uLightDir;
uniform vec3 uLightColor;
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uAccent;
uniform vec3 uFogColor;
uniform float uFogDensity;
out vec4 outColor;
void main(){
  int t = int(vType + 0.5);
  vec3 base = vColor;
  float glow = 0.0;
  vec2 uv = vUv;
  float edge = max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0;
  if (t == 0) {
    // 活跃链路：面板 + 电路轨迹 + 流动数据脉冲
    base *= 1.0 - 0.42 * smoothstep(0.84, 0.97, edge);
    base += base * 0.22 * smoothstep(0.66, 0.7, edge) * (1.0 - smoothstep(0.7, 0.74, edge));
    float traceY = abs(uv.y - 0.5);
    float trace = smoothstep(0.055, 0.015, traceY);
    float gaps = step(0.08, fract(uv.x * 2.0 + 0.1));
    base += base * 0.35 * trace * gaps;
    float sideTrace = smoothstep(0.028, 0.0, abs(abs(uv.y - 0.5) - 0.3)) * step(0.5, fract(uv.x * 3.0 + uv.y));
    base += base * 0.4 * sideTrace;
    float flow = pow(0.5 + 0.5 * sin((uv.x * 1.6 + uv.y * 0.5 - uTime * 1.35) * 6.2831853), 10.0);
    glow += flow * trace * 1.25;
  } else if (t == 1) {
    // 旧链路：琥珀色、虚线刻度、较慢脉冲
    base *= 1.0 - 0.35 * smoothstep(0.82, 0.97, edge);
    float dash = step(0.42, fract(uv.x * 5.0));
    float rail = smoothstep(0.05, 0.012, abs(uv.y - 0.5)) * dash;
    base += base * 0.45 * rail;
    float tick = smoothstep(0.035, 0.0, abs(abs(uv.y - 0.5) - 0.33)) * step(0.5, fract(uv.x * 2.0));
    base *= 1.0 - 0.3 * tick;
    float flow = pow(0.5 + 0.5 * sin((uv.x * 1.1 - uTime * 0.55) * 6.2831853), 12.0);
    glow += flow * smoothstep(0.09, 0.0, abs(uv.y - 0.5)) * 0.9;
  } else if (t == 2) {
    // 平台：金属甲板、铆钉、细刷纹
    base *= 0.82 + 0.18 * smoothstep(0.2, 0.9, edge);
    float rivet = smoothstep(0.09, 0.02, length(fract(uv * 2.0) - 0.08));
    base *= 1.0 - 0.28 * rivet;
    base *= 0.94 + 0.06 * sin(uv.y * 46.0);
    float rimLine = smoothstep(0.055, 0.02, abs(edge - 0.86));
    base += base * 0.5 * rimLine;
  } else if (t == 3) {
    // 交换节点：轮毂同心环 + 辐条
    vec2 d = uv * 2.0 - 1.0;
    float r = length(d);
    float ang = atan(d.y, d.x);
    float ring = smoothstep(0.06, 0.0, abs(r - 0.55));
    float spokes = step(0.86, cos(ang * 8.0 + uTime * 0.35)) * smoothstep(0.75, 0.35, r) * smoothstep(0.12, 0.3, r);
    base *= 1.0 - 0.35 * smoothstep(0.82, 0.98, edge);
    base += base * (ring * 0.7 + spokes * 0.35);
    glow += ring * 0.35 + spokes * 0.18;
  } else if (t == 4 || t == 5) {
    // 入口/出口基座：脉冲同心环
    vec2 d = uv * 2.0 - 1.0;
    float r = length(d);
    float wave = 0.5 + 0.5 * sin(r * 12.0 - uTime * 3.0);
    float rings = smoothstep(0.1, 0.0, abs(fract(r * 2.2 - uTime * 0.35) - 0.5));
    base *= 1.0 - 0.3 * smoothstep(0.84, 0.98, edge);
    glow += (rings * 0.55 + wave * 0.12) * smoothstep(0.95, 0.25, r);
  } else if (t == 6) {
    // 协议层网格
    vec2 g = abs(fract(uv * 10.0) - 0.5);
    float line = smoothstep(0.48, 0.5, max(g.x, g.y));
    float scan = smoothstep(0.08, 0.0, abs(fract(uv.y * 2.0 - uTime * 0.06) - 0.5));
    base *= 0.55;
    glow += line * 0.35 + scan * 0.35;
  } else if (t == 7) {
    base *= 0.86 + 0.14 * smoothstep(0.0, 0.5, uv.y);
    base *= 1.0 - 0.22 * smoothstep(0.88, 1.0, uv.y);
  }
  vec3 N = normalize(vNormal);
  float nl = max(dot(N, normalize(uLightDir)), 0.0);
  vec3 hemi = mix(uGroundColor, uSkyColor, N.y * 0.5 + 0.5);
  vec3 col = base * (hemi * 0.62 + uLightColor * nl * 0.75);
  col += (base * 0.9 + uAccent * 0.35) * glow;
  col = mix(col, base + uAccent * glow, vEmis);
  float distCam = length(uCamPos - vWorld);
  float f = clamp(1.0 - exp(-uFogDensity * uFogDensity * distCam * distCam), 0.0, 0.9);
  col = mix(col, uFogColor, f);
  outColor = vec4(col, uAlpha);
}`;

export const FX_VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aColor;
layout(location=2) in vec2 aUv;
layout(location=3) in float aMode;
uniform mat4 uViewProj;
out vec4 vColor;
out vec2 vUv;
out float vMode;
void main(){
  vColor = aColor; vUv = aUv; vMode = aMode;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

export const FX_FS = `#version 300 es
precision highp float;
in vec4 vColor;
in vec2 vUv;
in float vMode;
out vec4 outColor;
void main(){
  float shape = 1.0;
  int m = int(vMode + 0.5);
  if (m == 1) {
    float r = length(vUv * 2.0 - 1.0);
    shape = pow(clamp(1.0 - r, 0.0, 1.0), 1.7);
  } else if (m == 2) {
    float r = length(vUv * 2.0 - 1.0);
    shape = smoothstep(0.20, 0.02, abs(r - 0.82));
  } else if (m == 3) {
    float s = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159);
    shape = pow(s, 0.85);
  } else if (m == 4) {
    vec2 d = abs(vUv * 2.0 - 1.0);
    float e = max(d.x, d.y);
    shape = smoothstep(1.0, 0.9, e) * (0.35 + 0.65 * smoothstep(0.72, 0.96, e));
  } else if (m == 5) {
    // 半透明填充方块（带描边）
    vec2 d = abs(vUv * 2.0 - 1.0);
    float e = max(d.x, d.y);
    shape = 0.3 + 0.7 * smoothstep(0.78, 0.95, e);
  } else if (m == 6) {
    // 斜线警示条纹
    float s = step(0.5, fract((vUv.x + vUv.y) * 3.0));
    shape = 0.35 + 0.45 * s;
  }
  outColor = vec4(vColor.rgb * vColor.a * shape, 1.0);
}`;

export const SKY_VS = `#version 300 es
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.9995, 1.0);
}`;

export const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec3 uAccent;
uniform vec3 uHorizon;
uniform float uTime;
out vec4 outColor;
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  vec2 uv = vUv;
  float y = smoothstep(0.0, 1.0, uv.y);
  vec3 col = mix(uBottom, uTop, pow(y, 0.75));
  // 地平线光带
  float hz = exp(-pow((uv.y - 0.36) * 4.2, 2.0));
  col += uHorizon * hz * 0.42;
  // 星云波纹
  float n = sin(uv.x * 5.0 + uTime * 0.03) * sin(uv.y * 7.0 - 1.3) + sin((uv.x + uv.y) * 11.0) * 0.35;
  col += uAccent * 0.055 * (0.5 + 0.5 * n);
  // 星点
  vec2 gp = uv * vec2(190.0, 110.0);
  vec2 id = floor(gp);
  vec2 f = fract(gp) - 0.5;
  float rnd = hash21(id);
  float star = step(0.994, rnd) * smoothstep(0.28, 0.0, length(f));
  float twinkle = 0.65 + 0.35 * sin(uTime * 2.0 + rnd * 40.0);
  col += vec3(0.75, 0.9, 1.0) * star * twinkle * 1.3 * smoothstep(0.15, 0.5, uv.y);
  outColor = vec4(col, 1.0);
}`;

const QUAD_VS = `#version 300 es
out vec2 vUv;
void main(){
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const BRIGHT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform float uThreshold;
out vec4 outColor;
void main(){
  vec3 c = texture(uScene, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = max(l - uThreshold, 0.0) / max(l, 0.0001);
  outColor = vec4(c * k, 1.0);
}`;

const BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
out vec4 outColor;
void main(){
  vec3 c = texture(uTex, vUv).rgb * 0.227027;
  c += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  c += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  c += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  c += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  outColor = vec4(c, 1.0);
}`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uTime;
uniform float uExposure;
uniform float uBloomStrength;
uniform float uVignette;
out vec4 outColor;
vec3 aces(vec3 x){
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
void main(){
  vec3 c = texture(uScene, vUv).rgb;
  vec3 b = texture(uBloom, vUv).rgb;
  c += b * uBloomStrength;
  c *= uExposure;
  c = aces(c * 1.08);
  // 轻微暗角
  vec2 q = vUv - 0.5;
  float vig = 1.0 - uVignette * dot(q, q) * 1.9;
  c *= clamp(vig, 0.0, 1.0);
  // 极轻胶片颗粒
  float g = fract(sin(dot(vUv * 1024.0 + uTime * 13.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  c += g * 0.012;
  c = pow(max(c, 0.0), vec3(1.0 / 2.2));
  outColor = vec4(c, 1.0);
}`;

/** 后处理管线：场景 → 泛光提取/模糊 → 色调映射合成到屏幕 */
export class PostFX {
  constructor(gl) {
    this.gl = gl;
    this.sceneProg = createProgram(gl, QUAD_VS, BRIGHT_FS, 'bright');
    this.blurProg = createProgram(gl, QUAD_VS, BLUR_FS, 'blur');
    this.compProg = createProgram(gl, QUAD_VS, COMPOSITE_FS, 'composite');
    this.emptyVao = gl.createVertexArray();
    this.floatOk = !!gl.getExtension('EXT_color_buffer_float');
    this.hdr = this.floatOk;
    this.w = 0; this.h = 0;
    this.targets = null;
  }

  makeTarget(w, h, depth = false) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (this.hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, rb, w, h };
  }

  freeTarget(t) {
    if (!t) return;
    const gl = this.gl;
    gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); if (t.rb) gl.deleteRenderbuffer(t.rb);
  }

  resize(w, h) {
    if (this.targets && this.w === w && this.h === h) return;
    this.w = Math.max(2, Math.floor(w));
    this.h = Math.max(2, Math.floor(h));
    if (this.targets) {
      const t = this.targets;
      this.freeTarget(t.scene); this.freeTarget(t.a); this.freeTarget(t.b);
    }
    const bw = Math.max(2, Math.floor(this.w / 2)), bh = Math.max(2, Math.floor(this.h / 2));
    this.targets = {
      scene: this.makeTarget(this.w, this.h, true),
      a: this.makeTarget(bw, bh, false),
      b: this.makeTarget(bw, bh, false),
      bw, bh,
    };
  }

  bindScene() {
    const gl = this.gl, t = this.targets;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.scene.fbo);
    gl.viewport(0, 0, t.scene.w, t.scene.h);
  }

  render(time, exposure = 1.0, bloomStrength = 0.95, vignette = 0.55) {
    const gl = this.gl, t = this.targets;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.emptyVao);
    // 1. 提取亮部
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.a.fbo);
    gl.viewport(0, 0, t.bw, t.bh);
    gl.useProgram(this.sceneProg.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.scene.tex);
    gl.uniform1i(this.sceneProg.u.uScene, 0);
    gl.uniform1f(this.sceneProg.u.uThreshold, 0.78);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 2. 两轮高斯模糊（半分辨率）
    gl.useProgram(this.blurProg.program);
    gl.uniform1i(this.blurProg.u.uTex, 0);
    for (let i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.b.fbo);
      gl.bindTexture(gl.TEXTURE_2D, t.a.tex);
      gl.uniform2f(this.blurProg.u.uDir, (1 + i) / t.bw, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.a.fbo);
      gl.bindTexture(gl.TEXTURE_2D, t.b.tex);
      gl.uniform2f(this.blurProg.u.uDir, 0, (1 + i) / t.bh);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // 3. 合成到屏幕
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.compProg.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t.scene.tex);
    gl.uniform1i(this.compProg.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, t.a.tex);
    gl.uniform1i(this.compProg.u.uBloom, 1);
    gl.uniform1f(this.compProg.u.uTime, time);
    gl.uniform1f(this.compProg.u.uExposure, exposure);
    gl.uniform1f(this.compProg.u.uBloomStrength, bloomStrength);
    gl.uniform1f(this.compProg.u.uVignette, vignette);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }
}