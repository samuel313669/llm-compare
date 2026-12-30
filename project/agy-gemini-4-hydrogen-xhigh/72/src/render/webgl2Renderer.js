import {
  mat4Identity,
  mat4Mul,
  mat4Ortho,
  mat4LookAt,
  mat4TRS,
  OrbitCamera,
} from './math3d.js';
import { buildAllGeometries } from './geometry.js';
import { tileKey } from '../sim/pathfinding.js';
import { TOWER_CATALOG } from '../data/catalog.js';

function hexToRgb01(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uLightVP;
uniform mat4 uModel;
void main() {
  gl_Position = uLightVP * uModel * vec4(aPos, 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}`;

const MAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColor;
layout(location=3) in float aEmissive;
layout(location=4) in float aMetallic;

uniform mat4 uVP;
uniform mat4 uModel;
uniform mat4 uLightVP;

out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vColor;
out float vEmissive;
out float vMetallic;
out vec4 vLightSpacePos;

void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = mat3(uModel) * aNormal;
  vColor = aColor;
  vEmissive = aEmissive;
  vMetallic = aMetallic;
  vLightSpacePos = uLightVP * wp;
  gl_Position = uVP * wp;
}`;

const MAIN_FS = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vColor;
in float vEmissive;
in float vMetallic;
in vec4 vLightSpacePos;

uniform sampler2D uShadowMap;
uniform vec3 uCamPos;
uniform vec3 uLightDir;
uniform vec3 uTintColor;
uniform float uTintMix;
uniform float uFlash;
uniform float uAlpha;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uAccent;
uniform float uEmissiveBoost;

out vec4 outColor;

float calcShadow(vec4 lsPos, vec3 n) {
  vec3 proj = lsPos.xyz / lsPos.w;
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z > 1.0) return 0.0;
  float bias = max(0.0028 * (1.0 - dot(n, uLightDir)), 0.0010);
  vec2 texel = vec2(1.0 / 512.0);
  float sh = 0.0;
  for (int x = -1; x <= 1; x += 2) {
    for (int y = -1; y <= 1; y += 2) {
      float pcf = texture(uShadowMap, proj.xy + vec2(float(x), float(y)) * texel).r;
      sh += (proj.z - bias > pcf) ? 1.0 : 0.0;
    }
  }
  return sh * 0.25;
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uLightDir);
  vec3 H = normalize(L + V);

  vec3 base = mix(vColor, uTintColor, uTintMix);
  float ndl = max(dot(N, L), 0.0);
  float hemi = 0.5 + 0.5 * N.y;
  vec3 ambient = mix(vec3(0.09, 0.12, 0.18), vec3(0.24, 0.34, 0.48), hemi) * base;

  float shadow = calcShadow(vLightSpacePos, N);
  vec3 diff = base * (ndl * 0.92) * (1.0 - shadow * 0.68);

  float shininess = mix(16.0, 96.0, vMetallic);
  float spec = pow(max(dot(N, H), 0.0), shininess) * mix(0.22, 0.78, vMetallic) * (1.0 - shadow * 0.75);

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 rim = uAccent * fresnel * (0.28 + 0.25 * vEmissive);

  vec3 emissive = base * (vEmissive * uEmissiveBoost);
  vec3 col = ambient + diff + vec3(spec) + rim + emissive;
  col = mix(col, vec3(1.0, 0.96, 0.92), uFlash * 0.72);

  float dist = length(uCamPos - vWorldPos);
  float fog = 1.0 - exp(-pow(max(0.0, dist - 14.0) * uFogDensity, 2.0));
  col = mix(col, uFogColor, clamp(fog, 0.0, 0.92));

  outColor = vec4(col, uAlpha);
}`;

const PLANE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQuad;
uniform mat4 uVP;
uniform mat4 uModel;
out vec2 vUv;
out vec3 vWorldPos;
void main() {
  vUv = aQuad * 0.5 + 0.5;
  vec4 wp = uModel * vec4(aQuad.x, 0.0, aQuad.y, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = uVP * wp;
}`;

const STRATA_FS = `#version 300 es
precision highp float;
in vec2 vUv;
in vec3 vWorldPos;
uniform float uTime;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uAlpha;
uniform int uMode; // 0 = protocol grid, 1 = public river, 2 = airgap laser
out vec4 outColor;

void main() {
  if (uMode == 0) {
    float gx = smoothstep(0.95, 0.995, abs(cos(vWorldPos.x * 1.570796)));
    float gz = smoothstep(0.95, 0.995, abs(cos(vWorldPos.z * 1.570796)));
    float line = max(gx, gz);
    float pulseX = smoothstep(0.92, 1.0, sin(vWorldPos.x * 0.8 - uTime * 2.2));
    float pulseZ = smoothstep(0.92, 1.0, sin(vWorldPos.z * 0.8 + uTime * 1.7));
    float radial = exp(-length(vWorldPos.xz - vec2(8.0, 5.0)) * 0.048);
    vec3 col = mix(uColorA, uColorB, 0.45 * pulseX + 0.45 * pulseZ);
    float a = (line * 0.42 + (pulseX + pulseZ) * 0.14) * radial * uAlpha;
    if (a < 0.01) discard;
    outColor = vec4(col * 1.35, a);
  } else if (uMode == 1) {
    // 骨干流域：湍急的公网洪流
    float flow = sin(vWorldPos.x * 2.4 - uTime * 4.5 + sin(vWorldPos.z * 6.0) * 1.3);
    float ripple = sin(vWorldPos.x * 5.2 - uTime * 7.2 - vWorldPos.z * 4.0);
    float band = smoothstep(0.2, 0.95, 0.5 + 0.35 * flow + 0.25 * ripple);
    vec3 col = mix(uColorA, uColorB, band);
    outColor = vec4(col * 1.25, 0.88);
  } else {
    // 气隙深层：高压激光扫描帷幕
    float scan = 0.5 + 0.5 * sin(vWorldPos.x * 7.0 + uTime * 5.0);
    float beam = smoothstep(0.75, 1.0, sin(vWorldPos.z * 12.0 - uTime * 8.0));
    vec3 col = mix(uColorA, uColorB, beam * 0.7 + scan * 0.3);
    outColor = vec4(col * 1.3, 0.48 + beam * 0.35);
  }
}`;

const SKY_VS = `#version 300 es
precision highp float;
layout(location=0) in vec2 aQuad;
out vec2 vUv;
void main() {
  vUv = aQuad * 0.5 + 0.5;
  gl_Position = vec4(aQuad, 0.9999, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop;
uniform vec3 uBottom;
uniform vec3 uAccent;
out vec4 outColor;
void main() {
  float h = clamp(vUv.y, 0.0, 1.0);
  vec3 col = mix(uBottom, uTop, pow(h, 0.75));
  float horizon = exp(-pow((h - 0.36) * 4.5, 2.0));
  col += uAccent * horizon * 0.14;
  outColor = vec4(col, 1.0);
}`;

export class WebGL2Renderer {
  constructor(glCanvas, overlayCanvas) {
    this.canvas = glCanvas;
    this.overlay = overlayCanvas;
    this.ctx2d = overlayCanvas.getContext('2d');
    this.camera = new OrbitCamera();

    const gl = glCanvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('浏览器未开启 WebGL 2，无法初始化 3D 渲染器');
    }
    this.gl = gl;
    this.ready = false;
    this.width = 1440;
    this.height = 900;
    this.dpr = 1;

    this.initShaders();
    this.initShadowFBO();
    this.initBuffers();
    this.initDistantClusters();
    this.ready = true;
  }

  compileShader(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      throw new Error(`Shader compile error: ${log}`);
    }
    return sh;
  }

  linkProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const prog = gl.createProgram();
    gl.attachShader(prog, this.compileShader(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(prog, this.compileShader(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Program link error: ${gl.getProgramInfoLog(prog)}`);
    }
    return prog;
  }

  initShaders() {
    const gl = this.gl;
    this.shadowProg = this.linkProgram(SHADOW_VS, SHADOW_FS);
    this.mainProg = this.linkProgram(MAIN_VS, MAIN_FS);
    this.strataProg = this.linkProgram(PLANE_VS, STRATA_FS);
    this.skyProg = this.linkProgram(SKY_VS, SKY_FS);

    this.uShadow = {
      uLightVP: gl.getUniformLocation(this.shadowProg, 'uLightVP'),
      uModel: gl.getUniformLocation(this.shadowProg, 'uModel'),
    };
    this.uMain = {
      uVP: gl.getUniformLocation(this.mainProg, 'uVP'),
      uModel: gl.getUniformLocation(this.mainProg, 'uModel'),
      uLightVP: gl.getUniformLocation(this.mainProg, 'uLightVP'),
      uShadowMap: gl.getUniformLocation(this.mainProg, 'uShadowMap'),
      uCamPos: gl.getUniformLocation(this.mainProg, 'uCamPos'),
      uLightDir: gl.getUniformLocation(this.mainProg, 'uLightDir'),
      uTintColor: gl.getUniformLocation(this.mainProg, 'uTintColor'),
      uTintMix: gl.getUniformLocation(this.mainProg, 'uTintMix'),
      uFlash: gl.getUniformLocation(this.mainProg, 'uFlash'),
      uAlpha: gl.getUniformLocation(this.mainProg, 'uAlpha'),
      uFogColor: gl.getUniformLocation(this.mainProg, 'uFogColor'),
      uFogDensity: gl.getUniformLocation(this.mainProg, 'uFogDensity'),
      uAccent: gl.getUniformLocation(this.mainProg, 'uAccent'),
      uEmissiveBoost: gl.getUniformLocation(this.mainProg, 'uEmissiveBoost'),
    };
    this.uStrata = {
      uVP: gl.getUniformLocation(this.strataProg, 'uVP'),
      uModel: gl.getUniformLocation(this.strataProg, 'uModel'),
      uTime: gl.getUniformLocation(this.strataProg, 'uTime'),
      uColorA: gl.getUniformLocation(this.strataProg, 'uColorA'),
      uColorB: gl.getUniformLocation(this.strataProg, 'uColorB'),
      uAlpha: gl.getUniformLocation(this.strataProg, 'uAlpha'),
      uMode: gl.getUniformLocation(this.strataProg, 'uMode'),
    };
    this.uSky = {
      uTop: gl.getUniformLocation(this.skyProg, 'uTop'),
      uBottom: gl.getUniformLocation(this.skyProg, 'uBottom'),
      uAccent: gl.getUniformLocation(this.skyProg, 'uAccent'),
    };
  }

  initShadowFBO() {
    const gl = this.gl;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 512, 512, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.shadowFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  createMeshVAO(floatData) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, floatData, gl.STATIC_DRAW);

    const stride = 11 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
    gl.enableVertexAttribArray(4);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, stride, 40);

    gl.bindVertexArray(null);
    return { vao, count: floatData.length / 11 };
  }

  initBuffers() {
    const gl = this.gl;
    const raw = buildAllGeometries();
    this.rawMeshes = raw;
    this.meshes = {};
    for (const [k, arr] of Object.entries(raw)) {
      this.meshes[k] = this.createMeshVAO(arr);
    }
    this.identityMat = mat4Identity();
    this.cachedMapId = null;
    this.staticMapMesh = null;
    this.staticSpiresMesh = null;

    // 全屏四边形（用于天空背景与协议层平面）
    this.quadVAO = gl.createVertexArray();
    const qbo = gl.createBuffer();
    gl.bindVertexArray(this.quadVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, qbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  appendMeshTransformed(out, src, m, tint = null, tintMix = 0) {
    const m0 = m[0], m1 = m[1], m2 = m[2];
    const m4 = m[4], m5 = m[5], m6 = m[6];
    const m8 = m[8], m9 = m[9], m10 = m[10];
    const m12 = m[12], m13 = m[13], m14 = m[14];
    for (let i = 0; i < src.length; i += 11) {
      const px = src[i], py = src[i + 1], pz = src[i + 2];
      const nx = src[i + 3], ny = src[i + 4], nz = src[i + 5];
      let r = src[i + 6], g = src[i + 7], b = src[i + 8];
      if (tint && tintMix > 0) {
        r = r * (1 - tintMix) + tint[0] * tintMix;
        g = g * (1 - tintMix) + tint[1] * tintMix;
        b = b * (1 - tintMix) + tint[2] * tintMix;
      }
      const wnx = m0 * nx + m4 * ny + m8 * nz;
      const wny = m1 * nx + m5 * ny + m9 * nz;
      const wnz = m2 * nx + m6 * ny + m10 * nz;
      const nLen = Math.hypot(wnx, wny, wnz) || 1;
      out.push(
        m0 * px + m4 * py + m8 * pz + m12,
        m1 * px + m5 * py + m9 * pz + m13,
        m2 * px + m6 * py + m10 * pz + m14,
        wnx / nLen,
        wny / nLen,
        wnz / nLen,
        r,
        g,
        b,
        src[i + 9],
        src[i + 10]
      );
    }
  }

  ensureStaticMapBatch(map) {
    if (this.cachedMapId === map.id && this.staticMapMesh) return;
    this.cachedMapId = map.id;
    const gl = this.gl;

    if (!this.staticSpiresMesh) {
      const spArr = [];
      for (const sp of this.distantSpires) {
        const mm = mat4TRS(sp.x, sp.y, sp.z, 0, sp.rot, 0, sp.sx, sp.sy, sp.sx);
        this.appendMeshTransformed(spArr, this.rawMeshes.distantSpire, mm);
      }
      this.staticSpiresMesh = this.createMeshVAO(new Float32Array(spArr));
    }

    if (this.staticMapMesh && this.staticMapMesh.vao) {
      gl.deleteVertexArray(this.staticMapMesh.vao);
    }
    const mapArr = [];
    for (let gz = 0; gz < map.rows; gz++) {
      for (let gx = 0; gx < map.cols; gx++) {
        const ch = map.grid[gz][gx];
        const mm = mat4TRS(gx, 0, gz, 0, 0, 0, 1, 1, 1);
        if (ch === 'L' || ch === 'A' || ch === 'B' || ch === 'C' || ch === 'X' || ch === 'Y') {
          this.appendMeshTransformed(mapArr, this.rawMeshes.tileLink, mm);
        } else if (ch === 'G') {
          this.appendMeshTransformed(mapArr, this.rawMeshes.tileLegacy, mm);
        } else if (ch === 'P') {
          this.appendMeshTransformed(mapArr, this.rawMeshes.tilePlatform, mm);
        } else if (ch === 'N') {
          this.appendMeshTransformed(mapArr, this.rawMeshes.tileNodeBase, mm);
        } else if (ch === '.' && map.theme.hazardType !== 'airgap') {
          if (gx > 0 && gx < map.cols - 1 && gz > 0 && gz < map.rows - 1) {
            const rm = mat4TRS(gx, 0, gz, 0, ((gx + gz) % 4) * Math.PI * 0.5, 0, 1, 1, 1);
            this.appendMeshTransformed(mapArr, this.rawMeshes.obstacleRack, rm);
          }
        } else if (ch === '.' && map.theme.hazardType === 'airgap') {
          const inGap = gx >= 5 && gx <= 11 && gz >= 4 && gz <= 6;
          if (!inGap && gx > 0 && gx < map.cols - 1 && gz > 0 && gz < map.rows - 1) {
            this.appendMeshTransformed(mapArr, this.rawMeshes.obstacleRack, mm, [0.95, 0.48, 0.16], 0.25);
          }
        }
      }
    }
    for (const en of Object.values(map.entries)) {
      const col = hexToRgb01(en.color);
      const pm = mat4TRS(en.x, 0.02, en.z, 0, en.x < 8 ? Math.PI * 0.5 : -Math.PI * 0.5, 0, 1, 1, 1);
      this.appendMeshTransformed(mapArr, this.rawMeshes.portalArch, pm, col, 0.38);
    }
    this.staticMapMesh = this.createMeshVAO(new Float32Array(mapArr));
  }

  initDistantClusters() {
    this.distantSpires = [];
    for (let i = 0; i < 22; i++) {
      const ang = (i / 22) * Math.PI * 2 + 0.12;
      const rad = 18.5 + (i % 3) * 4.8;
      this.distantSpires.push({
        x: 8.0 + Math.cos(ang) * rad * 1.15,
        y: -4.2 - (i % 4) * 0.9,
        z: 5.0 + Math.sin(ang) * rad * 0.85,
        sx: 0.7 + (i % 3) * 0.45,
        sy: 0.8 + (i % 4) * 0.55,
        rot: ang,
      });
    }
  }

  resize(cssWidth, cssHeight, dpr = window.devicePixelRatio || 1) {
    this.dpr = Math.min(2, dpr);
    this.width = Math.max(320, cssWidth);
    this.height = Math.max(240, cssHeight);
    const pw = Math.round(this.width * this.dpr);
    const ph = Math.round(this.height * this.dpr);

    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    if (this.overlay.width !== pw || this.overlay.height !== ph) {
      this.overlay.width = pw;
      this.overlay.height = ph;
    }
    this.camera.updateMatrices(this.width, this.height);
  }

  drawMeshShadow(mesh, modelMat) {
    const gl = this.gl;
    gl.uniformMatrix4fv(this.uShadow.uModel, false, modelMat);
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  drawMeshMain(mesh, modelMat, opts = {}) {
    const gl = this.gl;
    const tint = opts.tint || [1, 1, 1];
    gl.uniformMatrix4fv(this.uMain.uModel, false, modelMat);
    gl.uniform3fv(this.uMain.uTintColor, tint);
    gl.uniform1f(this.uMain.uTintMix, opts.tintMix ?? 0.0);
    gl.uniform1f(this.uMain.uFlash, opts.flash ?? 0.0);
    gl.uniform1f(this.uMain.uAlpha, opts.alpha ?? 1.0);
    gl.uniform1f(this.uMain.uEmissiveBoost, opts.emissive ?? 1.0);
    gl.bindVertexArray(mesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  render(sim, interactionState = {}, demoDirector = null) {
    const gl = this.gl;
    const t = sim.simTime;
    const map = sim.map;
    const theme = map.theme;

    this.camera.updateMatrices(this.width, this.height);

    // 计算方向光 VP 矩阵覆盖整个 17x11 战场
    const lightDir = [0.38, 0.86, 0.34];
    const dLen = Math.hypot(lightDir[0], lightDir[1], lightDir[2]);
    const ld = [lightDir[0] / dLen, lightDir[1] / dLen, lightDir[2] / dLen];
    const lightEye = [8.0 + ld[0] * 18, ld[1] * 18, 5.0 + ld[2] * 18];
    const lightView = mat4LookAt(lightEye, [8.0, 0.0, 5.0], [0, 1, 0]);
    const lightProj = mat4Ortho(-13, 13, -11, 11, 2, 42);
    const lightVP = mat4Mul(lightProj, lightView);

    const drawCalls = this.collectDrawCalls(sim, t, interactionState);

    // --- PASS 0: 阴影深度图 ---
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
    gl.viewport(0, 0, 512, 512);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.FRONT);
    gl.useProgram(this.shadowProg);
    gl.uniformMatrix4fv(this.uShadow.uLightVP, false, lightVP);

    for (const dc of drawCalls.opaque) {
      if (dc.castShadow !== false) {
        this.drawMeshShadow(dc.mesh, dc.model);
      }
    }
    gl.cullFace(gl.BACK);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // --- PASS 1: 主画布背景与远景协议层 ---
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(theme.bgBottom[0], theme.bgBottom[1], theme.bgBottom[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 天空渐变背景
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.skyProg);
    gl.uniform3fv(this.uSky.uTop, theme.bgTop);
    gl.uniform3fv(this.uSky.uBottom, theme.bgBottom);
    gl.uniform3fv(this.uSky.uAccent, theme.accent);
    gl.bindVertexArray(this.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // --- PASS 2: 主阴影光照几何体 ---
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(this.mainProg);
    gl.uniformMatrix4fv(this.uMain.uVP, false, this.camera.vp);
    gl.uniformMatrix4fv(this.uMain.uLightVP, false, lightVP);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(this.uMain.uShadowMap, 0);
    gl.uniform3fv(this.uMain.uCamPos, this.camera.eye);
    gl.uniform3fv(this.uMain.uLightDir, ld);
    gl.uniform3fv(this.uMain.uFogColor, theme.fogColor);
    gl.uniform1f(this.uMain.uFogDensity, theme.fogDensity);
    gl.uniform3fv(this.uMain.uAccent, theme.accent);

    for (const dc of drawCalls.opaque) {
      this.drawMeshMain(dc.mesh, dc.model, dc.opts);
    }

    // --- PASS 3: 纵深协议层、公网流/气隙激光帷幕与半透明路由/特效 ---
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);

    // 纵深三层协议层平面
    gl.useProgram(this.strataProg);
    gl.uniformMatrix4fv(this.uStrata.uVP, false, this.camera.vp);
    gl.uniform1f(this.uStrata.uTime, t);
    gl.bindVertexArray(this.quadVAO);

    for (const layer of [
      { y: -1.65, scale: 34, a: 0.42 },
      { y: -4.8, scale: 50, a: 0.28 },
    ]) {
      const lm = mat4TRS(8.0, layer.y, 5.0, 0, 0, 0, layer.scale, 1, layer.scale);
      gl.uniformMatrix4fv(this.uStrata.uModel, false, lm);
      gl.uniform3fv(this.uStrata.uColorA, theme.accent);
      gl.uniform3fv(this.uStrata.uColorB, theme.secondary);
      gl.uniform1f(this.uStrata.uAlpha, layer.a);
      gl.uniform1i(this.uStrata.uMode, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 地图特色地形动态层：公网洪流 或 中央气隙激光帷幕（单次合批绘制）
    if (theme.hazardType === 'river') {
      const rm = mat4TRS(8.0, -0.06, 4.0, 0, 0, 0, 8.5, 1, 0.49);
      gl.uniformMatrix4fv(this.uStrata.uModel, false, rm);
      gl.uniform3fv(this.uStrata.uColorA, [0.04, 0.35, 0.55]);
      gl.uniform3fv(this.uStrata.uColorB, [0.18, 0.92, 0.98]);
      gl.uniform1f(this.uStrata.uAlpha, 0.9);
      gl.uniform1i(this.uStrata.uMode, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (theme.hazardType === 'airgap') {
      const am = mat4TRS(8.0, -0.14, 5.0, 0, 0, 0, 3.5, 1, 1.5);
      gl.uniformMatrix4fv(this.uStrata.uModel, false, am);
      gl.uniform3fv(this.uStrata.uColorA, [0.42, 0.08, 0.12]);
      gl.uniform3fv(this.uStrata.uColorB, [0.98, 0.45, 0.18]);
      gl.uniform1f(this.uStrata.uAlpha, 0.78);
      gl.uniform1i(this.uStrata.uMode, 2);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 半透明路由丝带、攻击范围环、护盾穹顶与特效
    gl.useProgram(this.mainProg);
    for (const dc of drawCalls.transparent) {
      this.drawMeshMain(dc.mesh, dc.model, dc.opts);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);

    // --- PASS 4: 同步 2D 投影 HUD 标注层（血条/状态/节点标签/航线提示/虚拟演示光标） ---
    this.render2DOverlay(sim, interactionState, demoDirector);
  }

  collectDrawCalls(sim, t, interactionState) {
    const opaque = [];
    const transparent = [];
    const map = sim.map;

    this.ensureStaticMapBatch(map);

    // 1. 合批远景网络集群与静态地图网格（仅 2 次 Draw Call）
    opaque.push({
      mesh: this.staticSpiresMesh,
      model: this.identityMat,
      castShadow: false,
      opts: { emissive: 0.9 },
    });
    opaque.push({
      mesh: this.staticMapMesh,
      model: this.identityMat,
      castShadow: true,
      opts: { emissive: 1.0 },
    });

    // 远景往来数据流弧线光点
    for (let i = 0; i < this.distantSpires.length; i += 3) {
      const sp = this.distantSpires[i];
      const nextSp = this.distantSpires[(i + 5) % this.distantSpires.length];
      const phase = (t * 0.28 + i * 0.19) % 1.0;
      const ax = sp.x + (nextSp.x - sp.x) * phase;
      const az = sp.z + (nextSp.z - sp.z) * phase;
      const ay = (sp.y + 1.5) * (1 - phase) + (nextSp.y + 1.5) * phase + Math.sin(phase * Math.PI) * 3.8;
      transparent.push({
        mesh: this.meshes.unitSphere,
        model: mat4TRS(ax, ay, az, 0, 0, 0, 0.14, 0.14, 0.14),
        opts: { tint: map.theme.accent, tintMix: 0.9, alpha: 0.85, emissive: 2.0 },
      });
    }

    // 2. 动态地形要素：交换节点状态环、应急隔离器、协议降级高亮、Boss 路障
    for (const ns of sim.nodeStates.values()) {
      const ringCol = ns.isolatedBy
        ? [0.98, 0.25, 0.32]
        : ns.resyncCooldown > 0
          ? [0.98, 0.68, 0.18]
          : [0.18, 0.92, 0.68];
      opaque.push({
        mesh: this.meshes.nodeRing,
        model: mat4TRS(ns.x, 0, ns.z, 0, t * (ns.isolatedBy ? 0.5 : 1.6), 0, 1, 1, 1),
        opts: { tint: ringCol, tintMix: 0.95, emissive: 1.5 },
      });
      if (ns.isolatedBy === 'isolator') {
        opaque.push({
          mesh: this.meshes.tower_gatekeeper_jaw,
          model: mat4TRS(ns.x, 0.05, ns.z, 0, 0, 0, 0.95, 0.9, 0.95),
          opts: { tint: [1.0, 0.78, 0.18], tintMix: 0.45, emissive: 1.3 },
        });
        transparent.push({
          mesh: this.meshes.unitSphere,
          model: mat4TRS(ns.x, 0.35, ns.z, 0, 0, 0, 0.48, 0.48, 0.48),
          opts: { tint: [0.98, 0.72, 0.18], tintMix: 0.95, alpha: 0.26, emissive: 1.2 },
        });
      }
    }

    for (const dKey of sim.downgradeSet) {
      const [dx, dz] = dKey.split(',').map(Number);
      transparent.push({
        mesh: this.meshes.unitDisc,
        model: mat4TRS(dx, 0.04, dz, 0, 0, 0, 0.46, 1, 0.46),
        opts: { tint: [0.98, 0.62, 0.16], tintMix: 0.95, alpha: 0.38, emissive: 1.5 },
      });
    }

    for (const hazard of sim.bossHazards) {
      const isBh = hazard.kind === 'blackhole';
      opaque.push({
        mesh: this.meshes.tower_gatekeeper_jaw,
        model: mat4TRS(hazard.x, 0.1, hazard.z, 0, t * 2.5, 0, 1.15, 0.85, 1.15),
        opts: { tint: isBh ? [0.16, 0.92, 0.86] : [0.98, 0.22, 0.36], tintMix: 0.85, emissive: 1.8 },
      });
    }

    // 3. 旋转出口核心
    for (const [xk, ex] of Object.entries(map.exits)) {
      const col = xk === 'Y' ? [0.98, 0.65, 0.22] : [0.22, 0.92, 0.72];
      opaque.push({
        mesh: this.meshes.exitCore,
        model: mat4TRS(ex.x, 0.02, ex.z, 0, t * 0.7, 0, 1.05, 1.05, 1.05),
        opts: { tint: col, tintMix: 0.35, emissive: 1.4 },
      });
    }

    // 4. 远景与跨网数据流粒子（正常业务流量）
    for (const p of sim.ambientPackets) {
      if (p.segIdx >= p.path.length - 1) continue;
      const a = p.path[p.segIdx];
      const b = p.path[p.segIdx + 1];
      const px = a.x + (b.x - a.x) * p.t;
      const pz = a.z + (b.z - a.z) * p.t;
      const col = hexToRgb01(p.color);
      transparent.push({
        mesh: this.meshes.unitSphere,
        model: mat4TRS(px, 0.14, pz, 0, 0, 0, 0.09, 0.09, 0.09),
        opts: { tint: col, tintMix: 0.95, alpha: 0.85, emissive: 1.8 },
      });
    }

    // 5. 当前路径可视化丝带 + 悬停改道预览丝带
    for (const [ek, r] of Object.entries(sim.routesByEntry)) {
      if (!r || !r.reachable || r.path.length < 2) continue;
      const col = hexToRgb01(map.entries[ek].color);
      this.appendRouteRibbon(transparent, r.path, col, 0.08, 0.14, 0.42, t, false);
    }

    const preview = interactionState.hoverPreview;
    if (preview && preview.ok && preview.nextRoutes && preview.changedEntries && preview.changedEntries.length > 0) {
      for (const ek of preview.changedEntries) {
        const nr = preview.nextRoutes[ek];
        if (nr && nr.reachable) {
          this.appendRouteRibbon(transparent, nr.path, [0.98, 0.36, 0.88], 0.15, 0.20, 0.82, t * 1.6, true);
        }
      }
    }

    // 6. 防御塔（多部件分体动画）
    for (const tw of sim.towers) {
      if (!tw.alive) continue;
      const baseY = sim.getTileChar(tw.x, tw.z) === 'P' ? 0.28 : 0.02;
      const encTint = tw.encryptedTimer > 0 ? [0.85, 0.26, 0.95] : [1, 1, 1];
      const encMix = tw.encryptedTimer > 0 ? 0.42 : 0.0;
      const opts = { tint: encTint, tintMix: encMix, flash: tw.hitFlash * 2.5 };

      if (tw.type === 'firewall') {
        opaque.push({ mesh: this.meshes.tower_firewall_base, model: mat4TRS(tw.x, baseY, tw.z, 0, tw.yaw, 0, 1, 1, 1), opts });
        const spread = 0.26 + tw.recoil * 0.12;
        opaque.push({ mesh: this.meshes.tower_firewall_wing, model: mat4TRS(tw.x - spread, baseY, tw.z, 0, 0, 0, 1, 1, 1), opts });
        opaque.push({ mesh: this.meshes.tower_firewall_wing, model: mat4TRS(tw.x + spread, baseY, tw.z, 0, Math.PI, 0, 1, 1, 1), opts });
        if (tw.level >= 2) {
          opaque.push({ mesh: this.meshes.tower_firewall_lv2, model: mat4TRS(tw.x, baseY, tw.z, 0, tw.muzzleYaw, 0, 1, 1, 1), opts });
        }
      } else if (tw.type === 'honeypot') {
        opaque.push({ mesh: this.meshes.tower_honeypot_base, model: mat4TRS(tw.x, baseY, tw.z, 0, 0, 0, 1, 1, 1), opts });
        opaque.push({ mesh: this.meshes.tower_honeypot_ring, model: mat4TRS(tw.x, baseY + 0.56, tw.z, 0.35, t * 2.4, 0.2, 1, 1, 1), opts });
        opaque.push({ mesh: this.meshes.tower_honeypot_ring, model: mat4TRS(tw.x, baseY + 0.40, tw.z, -0.35, -t * 1.9, 0.2, 1.15, 1.15, 1.15), opts });
        if (tw.branch === 'A') {
          opaque.push({ mesh: this.meshes.tower_honeypot_A, model: mat4TRS(tw.x, baseY, tw.z, 0, t * 0.6, 0, 1, 1, 1), opts });
        } else if (tw.branch === 'B') {
          opaque.push({ mesh: this.meshes.tower_honeypot_B, model: mat4TRS(tw.x, baseY, tw.z, 0, 0, 0, 1, 1, 1), opts });
        }
      } else if (tw.type === 'gatekeeper') {
        opaque.push({ mesh: this.meshes.tower_gatekeeper_base, model: mat4TRS(tw.x, baseY, tw.z, 0, 0, 0, 1, 1, 1), opts });
        opaque.push({ mesh: this.meshes.tower_gatekeeper_jaw, model: mat4TRS(tw.x, baseY, tw.z, 0, 0, 0, 1, 1, 1), opts });
        if (tw.level >= 2) {
          opaque.push({ mesh: this.meshes.tower_gatekeeper_lv2, model: mat4TRS(tw.x, baseY, tw.z, 0, 0, 0, 1, 1, 1), opts });
        }
      } else if (tw.type === 'interceptor') {
        opaque.push({ mesh: this.meshes.tower_interceptor_base, model: mat4TRS(tw.x, baseY, tw.z, 0, tw.yaw, 0, 1, 1, 1), opts });
        const headMesh = tw.branch === 'A'
          ? this.meshes.tower_interceptor_A
          : tw.branch === 'B'
            ? this.meshes.tower_interceptor_B
            : this.meshes.tower_interceptor_head1;
        const rx = -Math.sin(tw.muzzleYaw) * tw.recoil * 0.14;
        const rz = -Math.cos(tw.muzzleYaw) * tw.recoil * 0.14;
        opaque.push({ mesh: headMesh, model: mat4TRS(tw.x + rx, baseY, tw.z + rz, 0, tw.muzzleYaw, 0, 1, 1, 1), opts });
        // 底座方向扇区微弱提示
        transparent.push({
          mesh: this.meshes.unitSector,
          model: mat4TRS(tw.x, baseY + 0.04, tw.z, 0, tw.yaw, 0, 0.72, 1, 0.72),
          opts: { tint: [0.18, 0.85, 0.98], tintMix: 0.95, alpha: 0.22, emissive: 1.2 },
        });
      } else if (tw.type === 'sandbox') {
        opaque.push({ mesh: this.meshes.tower_sandbox_base, model: mat4TRS(tw.x, baseY, tw.z, 0, 0, 0, 1, 1, 1), opts });
        opaque.push({ mesh: this.meshes.tower_sandbox_radar, model: mat4TRS(tw.x, baseY + 0.56, tw.z, 0, t * 2.1, 0, 1, 1, 1), opts });
        if (tw.level >= 2) {
          opaque.push({ mesh: this.meshes.tower_sandbox_lv2, model: mat4TRS(tw.x, baseY + Math.sin(t * 3) * 0.05, tw.z, 0, -t * 1.4, 0, 1, 1, 1), opts });
        }
        // 持续扫描雷达波纹
        const scanR = 0.5 + tw.scanPhase * tw.revealRadius;
        transparent.push({
          mesh: this.meshes.unitRing,
          model: mat4TRS(tw.x, 0.10, tw.z, 0, 0, 0, scanR, 0.5, scanR),
          opts: { tint: [0.98, 0.58, 0.22], tintMix: 0.95, alpha: (1 - tw.scanPhase) * 0.42, emissive: 1.5 },
        });
      } else if (tw.type === 'repair') {
        opaque.push({ mesh: this.meshes.tower_repair_base, model: mat4TRS(tw.x, baseY, tw.z, 0, t * 0.9, 0, 1, 1, 1), opts });
        opaque.push({ mesh: this.meshes.tower_repair_ring, model: mat4TRS(tw.x, baseY + 0.62, tw.z, t * 1.5, t * 1.2, 0, 1, 1, 1), opts });
        opaque.push({ mesh: this.meshes.tower_repair_ring, model: mat4TRS(tw.x, baseY + 0.62, tw.z, -t * 1.1, 0, t * 1.4, 1.16, 1.16, 1.16), opts });
        if (tw.level >= 2) {
          opaque.push({ mesh: this.meshes.tower_repair_lv2, model: mat4TRS(tw.x, baseY, tw.z, 0, -t * 0.8, 0, 1, 1, 1), opts });
        }
      }

      // 护盾 / 加密 / 节点隔离屏障特效
      if (tw.shield > 0) {
        transparent.push({
          mesh: this.meshes.unitSphere,
          model: mat4TRS(tw.x, baseY + 0.45, tw.z, 0, t, 0, 0.56, 0.56, 0.56),
          opts: { tint: [0.22, 0.95, 0.68], tintMix: 0.95, alpha: 0.25, emissive: 1.3 },
        });
      }
      if (tw.encryptedTimer > 0) {
        transparent.push({
          mesh: this.meshes.unitRing,
          model: mat4TRS(tw.x, baseY + 0.55, tw.z, 0.4, t * 3.0, 0.2, 0.46, 0.8, 0.46),
          opts: { tint: [0.88, 0.28, 0.98], tintMix: 0.95, alpha: 0.78, emissive: 1.8 },
        });
      }
    }

    // 7. 敌人与 Boss（分体关节动态运动）
    for (const e of sim.enemies) {
      if (!e.alive) continue;
      const lungeOffset = e.lungeAnim * 0.16;
      const lx = e.x + Math.sin(e.yaw) * lungeOffset;
      const lz = e.z + Math.cos(e.yaw) * lungeOffset;
      const eOpts = {
        flash: e.hitFlash * 3.2,
        tint: e.slowTimer > 0 ? [0.25, 0.85, 0.98] : e.burnTimer > 0 ? [1.0, 0.52, 0.18] : [1, 1, 1],
        tintMix: e.slowTimer > 0 ? 0.35 : e.burnTimer > 0 ? 0.35 : 0.0,
      };

      if (e.type === 'worm') {
        const sc = e.isClone ? 0.76 : 1.0;
        const bob = Math.sin(e.walkCycle) * 0.04;
        opaque.push({ mesh: this.meshes.enemy_worm_head, model: mat4TRS(lx, 0.02 + bob, lz, 0, e.yaw, 0, sc, sc, sc), opts: eOpts });
        for (let s = 1; s <= 4; s++) {
          const lag = s * 0.18 * sc;
          const sway = Math.sin(e.walkCycle - s * 1.1) * 0.09 * sc;
          const sx = lx - Math.sin(e.yaw) * lag + Math.cos(e.yaw) * sway;
          const sz = lz - Math.cos(e.yaw) * lag - Math.sin(e.yaw) * sway;
          const segS = sc * (1 - s * 0.11);
          opaque.push({ mesh: this.meshes.enemy_worm_seg, model: mat4TRS(sx, 0.02, sz, 0, e.yaw, 0, segS, segS, segS), opts: eOpts });
        }
      } else if (e.type === 'flood') {
        const bob = Math.abs(Math.sin(e.walkCycle)) * 0.06;
        opaque.push({ mesh: this.meshes.enemy_flood_core, model: mat4TRS(lx, bob, lz, 0, e.yaw, 0, 1, 1, 1), opts: eOpts });
        for (let c = 0; c < 4; c++) {
          const ang = t * 3.2 + (c * Math.PI) / 2;
          const cx = lx + Math.cos(ang) * 0.34;
          const cz = lz + Math.sin(ang) * 0.34;
          const cy = 0.28 + Math.sin(t * 5 + c) * 0.10;
          opaque.push({ mesh: this.meshes.enemy_flood_cube, model: mat4TRS(cx, cy, cz, t * 2 + c, t * 3, 0, 1, 1, 1), opts: eOpts });
        }
      } else if (e.type === 'trojan') {
        const bob = Math.sin(e.walkCycle * 0.7) * 0.04;
        if (e.cloaked) {
          opaque.push({ mesh: this.meshes.enemy_trojan_cloaked, model: mat4TRS(lx, 0.04 + bob, lz, 0, e.yaw, 0, 1, 1, 1), opts: eOpts });
        } else {
          opaque.push({ mesh: this.meshes.enemy_trojan_revealed, model: mat4TRS(lx, 0.04 + bob, lz, 0, e.yaw + t * 1.8, 0, 1, 1, 1), opts: eOpts });
        }
      } else if (e.type === 'ransom') {
        const hover = 0.08 + Math.sin(t * 3.5 + e.id) * 0.05;
        opaque.push({ mesh: this.meshes.enemy_ransom_body, model: mat4TRS(lx, hover, lz, e.lungeAnim * 0.3, e.yaw, 0, 1, 1, 1), opts: eOpts });
        opaque.push({ mesh: this.meshes.enemy_ransom_ring, model: mat4TRS(lx, hover + 0.44, lz, 0.5, t * 2.8, 0.3, 1, 1, 1), opts: eOpts });
      } else if (e.type === 'hotspot') {
        const flyY = e.y + Math.sin(t * 4.5 + e.id) * 0.08;
        opaque.push({ mesh: this.meshes.enemy_hotspot_body, model: mat4TRS(lx, flyY, lz, 0.12, e.yaw, 0, 1, 1, 1), opts: eOpts });
        opaque.push({ mesh: this.meshes.enemy_hotspot_rotor, model: mat4TRS(lx - 0.28, flyY + 0.10, lz, 0, t * 18, 0, 1, 1, 1), opts: eOpts });
        opaque.push({ mesh: this.meshes.enemy_hotspot_rotor, model: mat4TRS(lx + 0.28, flyY + 0.10, lz, 0, -t * 18, 0, 1, 1, 1), opts: eOpts });
        // 地面投影环，清晰区分飞行层坐标
        transparent.push({
          mesh: this.meshes.unitRing,
          model: mat4TRS(lx, 0.06, lz, 0, 0, 0, 0.32, 0.5, 0.32),
          opts: { tint: [0.22, 0.88, 1.0], tintMix: 0.95, alpha: 0.48, emissive: 1.4 },
        });
      } else if (e.type === 'packer') {
        opaque.push({ mesh: this.meshes.enemy_packer_body, model: mat4TRS(lx, 0.02, lz, 0, e.yaw, 0, 1, 1, 1), opts: eOpts });
        opaque.push({ mesh: this.meshes.enemy_packer_fins, model: mat4TRS(lx, 0.34, lz, 0, t * 2.1, 0, 1, 1, 1), opts: eOpts });
      } else if (e.type === 'boss_puppet') {
        const p2 = e.bossPhase >= 2;
        const bossOpts = { ...eOpts, tint: p2 ? [1.0, 0.24, 0.28] : [1, 1, 1], tintMix: p2 ? 0.35 : 0 };
        opaque.push({ mesh: this.meshes.boss_puppet_core, model: mat4TRS(lx, 0.02, lz, 0, e.yaw, 0, 1.15, 1.15, 1.15), opts: bossOpts });
        for (let p = 0; p < 4; p++) {
          const ang = t * (p2 ? 3.5 : 1.8) + (p * Math.PI) / 2;
          opaque.push({
            mesh: this.meshes.boss_puppet_pod,
            model: mat4TRS(lx + Math.cos(ang) * 0.62, 0.65 + Math.sin(t * 4 + p) * 0.1, lz + Math.sin(ang) * 0.62, 0, -ang, 0, 1, 1, 1),
            opts: bossOpts,
          });
        }
      } else if (e.type === 'boss_mirage') {
        const p2 = e.bossPhase >= 2;
        opaque.push({ mesh: this.meshes.boss_mirage_core, model: mat4TRS(lx, 0.08 + Math.sin(t * 2.5) * 0.06, lz, 0, t * 1.1, 0, 1.15, 1.15, 1.15), opts: eOpts });
        opaque.push({ mesh: this.meshes.boss_mirage_ring, model: mat4TRS(lx, 0.78, lz, 0.45, t * (p2 ? 3.6 : 1.8), 0.25, 1.15, 1.15, 1.15), opts: eOpts });
        opaque.push({ mesh: this.meshes.boss_mirage_ring, model: mat4TRS(lx, 0.96, lz, -0.45, -t * (p2 ? 3.2 : 1.6), -0.25, 0.95, 0.95, 0.95), opts: eOpts });
      } else if (e.type === 'boss_lurk') {
        const alpha = e.cloaked ? 0.42 : 1.0;
        const targetList = e.cloaked ? transparent : opaque;
        const p3 = e.bossPhase >= 3;
        const wingSpread = e.bossPhase >= 2 ? 0.18 : 0.05;
        const bOpts = { ...eOpts, alpha, tint: p3 ? [1.0, 0.22, 0.35] : [1, 1, 1], tintMix: p3 ? 0.38 : 0.0 };
        targetList.push({ mesh: this.meshes.boss_lurk_core, model: mat4TRS(lx, 0.06, lz, 0, e.yaw, 0, 1.15, 1.15, 1.15), opts: bOpts });
        targetList.push({ mesh: this.meshes.boss_lurk_wing, model: mat4TRS(lx, 0.72, lz, 0, e.yaw - wingSpread, 0, 1.15, 1.15, 1.15), opts: bOpts });
        targetList.push({ mesh: this.meshes.boss_lurk_wing, model: mat4TRS(lx, 0.72, lz, 0, e.yaw + Math.PI + wingSpread, 0, 1.15, 1.15, -1.15), opts: bOpts });
      }

      // 敌方护盾与诱捕禁锢圈
      if (e.shield > 0) {
        transparent.push({
          mesh: this.meshes.unitSphere,
          model: mat4TRS(lx, e.y + 0.18, lz, 0, 0, 0, e.isBoss ? 0.75 : 0.38, e.isBoss ? 0.75 : 0.38, e.isBoss ? 0.75 : 0.38),
          opts: { tint: [1.0, 0.86, 0.24], tintMix: 0.95, alpha: 0.28, emissive: 1.4 },
        });
      }
      if (e.snaredTimer > 0) {
        transparent.push({
          mesh: this.meshes.unitRing,
          model: mat4TRS(lx, 0.14, lz, 0, t * 4, 0, 0.38, 1.4, 0.38),
          opts: { tint: [0.85, 0.42, 1.0], tintMix: 0.95, alpha: 0.85, emissive: 1.8 },
        });
      }
    }

    // 8. 弹道与光束
    for (const p of sim.projectiles) {
      const col = hexToRgb01(p.color);
      if (p.kind === 'rail_beam') {
        const mx = (p.sx + p.tx) * 0.5;
        const my = (p.sy + p.ty) * 0.5;
        const mz = (p.sz + p.tz) * 0.5;
        const len = Math.hypot(p.tx - p.sx, p.tz - p.sz);
        const yaw = Math.atan2(p.tx - p.sx, p.tz - p.sz);
        const fade = Math.max(0.05, 1 - p.progress);
        transparent.push({
          mesh: this.meshes.unitBox,
          model: mat4TRS(mx, my, mz, 0, yaw, 0, 0.08 * fade + 0.03, 0.08 * fade + 0.03, len),
          opts: { tint: col, tintMix: 0.98, alpha: fade * 0.95, emissive: 2.4 },
        });
      } else {
        transparent.push({
          mesh: this.meshes.unitSphere,
          model: mat4TRS(p.x, p.y, p.z, 0, 0, 0, 0.11, 0.11, 0.11),
          opts: { tint: col, tintMix: 0.95, alpha: 0.95, emissive: 2.2 },
        });
      }
    }

    // 9. 战斗与道具特效、Boss 预警
    for (const v of sim.vfx) {
      const col = hexToRgb01(v.color);
      const frac = Math.max(0, v.timer / v.maxTimer);
      if (v.kind === 'heal_beam' && v.extra) {
        const mx = (v.x + v.extra.tx) * 0.5;
        const my = (v.y + v.extra.ty) * 0.5;
        const mz = (v.z + v.extra.tz) * 0.5;
        const dx = v.extra.tx - v.x;
        const dy = v.extra.ty - v.y;
        const dz = v.extra.tz - v.z;
        const len = Math.hypot(dx, dy, dz);
        const yaw = Math.atan2(dx, dz);
        const pitch = -Math.asin(Math.max(-1, Math.min(1, dy / (len || 1))));
        transparent.push({
          mesh: this.meshes.unitBox,
          model: mat4TRS(mx, my, mz, pitch, yaw, 0, 0.06, 0.06, len),
          opts: { tint: col, tintMix: 0.95, alpha: frac * 0.85, emissive: 2.0 },
        });
      } else {
        transparent.push({
          mesh: this.meshes.unitRing,
          model: mat4TRS(v.x, v.y, v.z, 0, 0, 0, Math.max(0.1, v.radius), 0.7, Math.max(0.1, v.radius)),
          opts: { tint: col, tintMix: 0.95, alpha: frac * 0.82, emissive: 1.9 },
        });
      }
    }

    // 协议降级持久范围区
    for (const dz of sim.downgradeZones) {
      const pulse = 0.92 + Math.sin(t * 4) * 0.06;
      transparent.push({
        mesh: this.meshes.unitRing,
        model: mat4TRS(dz.x, 0.11, dz.z, 0, t * 0.8, 0, dz.radius * pulse, 0.6, dz.radius * pulse),
        opts: { tint: [0.98, 0.65, 0.16], tintMix: 0.95, alpha: 0.72, emissive: 1.7 },
      });
    }

    // Boss 地形预警脉冲
    for (const bw of sim.bossWarnings) {
      const pulse = 0.55 + Math.abs(Math.sin(t * 8)) * 0.35;
      transparent.push({
        mesh: this.meshes.unitDisc,
        model: mat4TRS(bw.x, 0.12, bw.z, 0, 0, 0, 0.55, 1, 0.55),
        opts: { tint: [1.0, 0.18, 0.28], tintMix: 0.95, alpha: pulse, emissive: 2.0 },
      });
      transparent.push({
        mesh: this.meshes.unitRing,
        model: mat4TRS(bw.x, 0.22, bw.z, 0, t * 3, 0, 0.65, 1.2, 0.65),
        opts: { tint: [1.0, 0.32, 0.22], tintMix: 0.95, alpha: 0.9, emissive: 2.0 },
      });
    }

    // 10. 玩家悬停/待确认朝向部署预览
    const hx = interactionState.hoverX;
    const hz = interactionState.hoverZ;
    if (hx != null && hz != null && (interactionState.activeTool || interactionState.pendingOrient)) {
      const tx = interactionState.pendingOrient ? interactionState.pendingOrient.x : hx;
      const tz = interactionState.pendingOrient ? interactionState.pendingOrient.z : hz;
      const ok = interactionState.pendingOrient ? true : Boolean(preview && preview.ok);
      const pCol = ok ? [0.22, 0.95, 0.75] : [0.98, 0.24, 0.32];
      const baseY = sim.getTileChar(tx, tz) === 'P' ? 0.32 : 0.08;

      transparent.push({
        mesh: this.meshes.unitDisc,
        model: mat4TRS(tx, baseY, tz, 0, 0, 0, 0.48, 1, 0.48),
        opts: { tint: pCol, tintMix: 0.95, alpha: 0.55, emissive: 1.8 },
      });

      const tool = interactionState.pendingOrient
        ? `tower:interceptor`
        : interactionState.activeTool;

      if (tool && tool.startsWith('tower:')) {
        const type = tool.split(':')[1];
        const def = TOWER_CATALOG[type];
        const rad = def.lv1.range || def.lv1.tauntRadius || 0;
        if (type === 'interceptor') {
          const dir = interactionState.pendingOrient ? interactionState.pendingOrient.dir : interactionState.previewDir || 'S';
          const dirYawMap = { N: Math.PI, E: Math.PI * 0.5, S: 0, W: -Math.PI * 0.5 };
          transparent.push({
            mesh: this.meshes.unitSector,
            model: mat4TRS(tx, baseY + 0.02, tz, 0, dirYawMap[dir] ?? 0, 0, rad, 1, rad),
            opts: { tint: pCol, tintMix: 0.95, alpha: 0.25, emissive: 1.4 },
          });
        } else if (rad > 0.8) {
          transparent.push({
            mesh: this.meshes.unitRing,
            model: mat4TRS(tx, baseY + 0.02, tz, 0, 0, 0, rad, 0.6, rad),
            opts: { tint: pCol, tintMix: 0.95, alpha: 0.72, emissive: 1.6 },
          });
        }
      } else if (tool && tool.startsWith('item:')) {
        const itemId = tool.split(':')[1];
        if (itemId === 'downgrade') {
          transparent.push({
            mesh: this.meshes.unitRing,
            model: mat4TRS(tx, 0.14, tz, 0, 0, 0, 2.25, 0.7, 2.25),
            opts: { tint: pCol, tintMix: 0.95, alpha: 0.78, emissive: 1.7 },
          });
        }
      }
    }

    // 选中防御塔射程圈高亮
    if (interactionState.selectedTowerId) {
      const sel = sim.getTowerById(interactionState.selectedTowerId);
      if (sel) {
        const baseY = sim.getTileChar(sel.x, sel.z) === 'P' ? 0.32 : 0.08;
        const rad = sel.range || sel.tauntRadius || 1.1;
        if (sel.type === 'interceptor') {
          transparent.push({
            mesh: this.meshes.unitSector,
            model: mat4TRS(sel.x, baseY + 0.02, sel.z, 0, sel.yaw, 0, rad, 1, rad),
            opts: { tint: [0.22, 0.88, 1.0], tintMix: 0.95, alpha: 0.22, emissive: 1.5 },
          });
        } else {
          transparent.push({
            mesh: this.meshes.unitRing,
            model: mat4TRS(sel.x, baseY + 0.02, sel.z, 0, 0, 0, rad, 0.6, rad),
            opts: { tint: [0.22, 0.88, 1.0], tintMix: 0.95, alpha: 0.72, emissive: 1.6 },
          });
        }
      }
    }

    return { opaque, transparent };
  }

  appendRouteRibbon(list, path, color, y, width, alpha, t, isPreview) {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i];
      const b = path[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const wave = 0.72 + 0.28 * Math.sin(t * 5.0 - i * 0.85);
      const len = isPreview ? (i % 2 === 0 ? 0.72 : 0.45) : 0.92;
      list.push({
        mesh: this.meshes.unitBox,
        model: mat4TRS(mx, y, mz, 0, yaw, 0, width, 0.025, len),
        opts: {
          tint: color,
          tintMix: 0.95,
          alpha: alpha * wave,
          emissive: isPreview ? 2.1 : 1.5,
        },
      });
    }
  }

  render2DOverlay(sim, interactionState, demoDirector) {
    const ctx = this.ctx2d;
    const w = this.width;
    const h = this.height;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, w, h);

    // 1. 入口 / 出口拓扑标记
    ctx.font = '600 12px "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const preview = interactionState.hoverPreview;
    for (const [ek, en] of Object.entries(sim.map.entries)) {
      const p = this.camera.project(en.x, 1.38, en.z, w, h);
      if (!p.visible) continue;
      const isBlockedAlert = preview && preview.connectivityBlocked && preview.blockedEntryKey === ek;
      const changed = preview && preview.ok && preview.changedEntries && preview.changedEntries.includes(ek);
      const label = `${ek} ${en.label.split('·')[1]?.trim() || ''}`;
      this.drawPill(ctx, p.x, p.y, label, isBlockedAlert ? '#ef4444' : changed ? '#f472b6' : en.color, isBlockedAlert ? 'rgba(127,29,29,0.92)' : 'rgba(10,16,28,0.84)');
    }

    for (const [xk, ex] of Object.entries(sim.map.exits)) {
      const p = this.camera.project(ex.x, 1.55, ex.z, w, h);
      if (!p.visible) continue;
      const col = xk === 'Y' ? '#fbbf24' : '#34d399';
      this.drawPill(ctx, p.x, p.y, `${xk} ${ex.short}`, col, 'rgba(10,18,28,0.88)');
    }

    // 2. 交换节点状态简标（仅在隔离、冷却或悬停时凸显）
    for (const ns of sim.nodeStates.values()) {
      const isHovered = interactionState.hoverX === ns.x && interactionState.hoverZ === ns.z;
      if (!ns.isolatedBy && ns.resyncCooldown <= 0 && !isHovered) continue;
      const p = this.camera.project(ns.x, 0.92, ns.z, w, h);
      if (!p.visible) continue;
      let txt = `${ns.id} 直通`;
      let col = '#34d399';
      if (ns.isolatedBy === 'isolator') {
        txt = `${ns.id} 应急隔离 ${Math.ceil(ns.isolatorTimer)}s`;
        col = '#fbbf24';
      } else if (ns.isolatedBy === 'tower') {
        txt = `${ns.id} 已隔离`;
        col = '#f43f5e';
      } else if (ns.resyncCooldown > 0) {
        txt = `${ns.id} 冷却 ${ns.resyncCooldown.toFixed(1)}s`;
        col = '#fb923c';
      }
      this.drawPill(ctx, p.x, p.y, txt, col, 'rgba(12,18,30,0.88)', 11);
      if (ns.isolatedBy === 'isolator') {
        this.drawBar(ctx, p.x, p.y + 13, 42, 4, ns.isolatorHp / ns.isolatorMaxHp, 0, '#fbbf24');
      }
    }

    // 3. 阻挡连线（显性交代谁挡住了谁）
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    for (const e of sim.enemies) {
      if (!e.alive || !e.blockingTowerId) continue;
      const bt = sim.getTowerById(e.blockingTowerId);
      if (!bt) continue;
      const pe = this.camera.project(e.x, 0.35, e.z, w, h);
      const pt = this.camera.project(bt.x, 0.45, bt.z, w, h);
      if (!pe.visible || !pt.visible) continue;
      ctx.strokeStyle = bt.type === 'honeypot' ? 'rgba(192,132,252,0.85)' : 'rgba(56,189,248,0.85)';
      ctx.beginPath();
      ctx.moveTo(pe.x, pe.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 4. 塔耐久条与加密/冷却标
    for (const tw of sim.towers) {
      if (!tw.alive) continue;
      const isSelected = interactionState.selectedTowerId === tw.id;
      if (tw.hp >= tw.maxHp && tw.shield <= 0 && tw.encryptedTimer <= 0 && !isSelected) continue;
      const baseY = sim.getTileChar(tw.x, tw.z) === 'P' ? 1.18 : 0.92;
      const p = this.camera.project(tw.x, baseY, tw.z, w, h);
      if (!p.visible) continue;
      this.drawBar(ctx, p.x, p.y, 44, 5, tw.hp / tw.maxHp, tw.shield / tw.maxHp, '#38bdf8');
      if (tw.encryptedTimer > 0) {
        this.drawPill(ctx, p.x, p.y - 13, `加密 ${tw.encryptedTimer.toFixed(1)}s`, '#e879f9', 'rgba(46,16,66,0.9)', 10);
      }
    }

    // 5. 敌人与 Boss 血条与状态
    for (const e of sim.enemies) {
      if (!e.alive) continue;
      const p = this.camera.project(e.x, e.y + (e.isBoss ? 1.55 : 0.72), e.z, w, h);
      if (!p.visible) continue;
      const bw = e.isBoss ? 76 : 34;
      const bh = e.isBoss ? 6 : 4;
      const barCol = e.isBoss ? '#f43f5e' : e.cloaked ? '#10b981' : '#fb7185';
      this.drawBar(ctx, p.x, p.y, bw, bh, e.hp / e.maxHp, e.shield / e.maxHp, barCol);
      if (e.isBoss) {
        const phaseLabel =
          e.type === 'boss_lurk'
            ? (e.bossPhase === 1 ? '潜伏' : e.bossPhase === 2 ? '提权' : '破坏')
            : `阶段 ${e.bossPhase}`;
        this.drawPill(ctx, p.x, p.y - 14, `${e.name} · ${phaseLabel}`, '#fb7185', 'rgba(38,10,20,0.92)', 11);
      } else if (e.snaredTimer > 0) {
        this.drawPill(ctx, p.x, p.y - 11, '诱捕', '#c084fc', 'rgba(30,14,48,0.88)', 9);
      } else if (e.revealed && e.type === 'trojan') {
        this.drawPill(ctx, p.x, p.y - 11, '已显形', '#facc15', 'rgba(42,30,8,0.88)', 9);
      }
    }

    // 6. Boss 预警文字标
    for (const bw of sim.bossWarnings) {
      const p = this.camera.project(bw.x, 0.95, bw.z, w, h);
      if (!p.visible) continue;
      this.drawPill(ctx, p.x, p.y, `⚠ ${bw.label} ${bw.timer.toFixed(1)}s`, '#fecdd3', 'rgba(159,18,57,0.94)', 11);
    }

    // 7. 飘字反馈
    ctx.font = '700 12px "Noto Sans CJK SC", sans-serif';
    for (const ft of sim.floatingTexts) {
      const p = this.camera.project(ft.x, ft.y, ft.z, w, h);
      if (!p.visible) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, ft.timer / (ft.maxTimer * 0.5)));
      ctx.fillStyle = '#05080f';
      ctx.fillText(ft.text, p.x + 1, p.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, p.x, p.y);
      ctx.globalAlpha = 1;
    }

    // 8. 改道拒绝提示（直指会封死的位置与受影响入口）
    if (preview && !preview.ok && preview.reason && interactionState.hoverX != null) {
      const p = this.camera.project(interactionState.hoverX, 1.05, interactionState.hoverZ, w, h);
      if (p.visible) {
        this.drawPill(ctx, p.x, p.y, `✕ ${preview.reason}`, '#fecaca', 'rgba(127,29,29,0.95)', 12);
      }
    }

    // 9. 实战演示虚拟光标（基于演示时间确定性插值，确保 fps=3 与 fps=60 像素一致）
    if (demoDirector && demoDirector.active && demoDirector.cursor.visible) {
      const resolveSpec = (spec) => {
        if (!spec) return { x: w * 0.5, y: h * 0.5 };
        if (spec.domId) {
          const el = document.getElementById(spec.domId);
          if (el) {
            const r = el.getBoundingClientRect();
            return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
          }
        }
        if (spec.world) {
          const p = this.camera.project(spec.world.x, 0.25, spec.world.z, w, h);
          if (p.visible) return { x: p.x, y: p.y };
        }
        return { x: w * 0.5, y: h * 0.5 };
      };

      const cur = demoDirector.cursor;
      let cx, cy;
      if (cur.fromSpec && cur.toSpec) {
        const a = resolveSpec(cur.fromSpec);
        const b = resolveSpec(cur.toSpec);
        const k = Math.max(0, Math.min(1, cur.lerpT ?? 1));
        const sk = k * k * (3 - 2 * k);
        cx = a.x + (b.x - a.x) * sk;
        cy = a.y + (b.y - a.y) * sk;
      } else {
        const p = resolveSpec(
          cur.domTargetId ? { domId: cur.domTargetId } : cur.worldTarget ? { world: cur.worldTarget } : null
        );
        cx = p.x;
        cy = p.y;
      }
      this.drawDemoCursor(ctx, cx, cy, cur);
    }

    ctx.restore();
  }

  drawPill(ctx, x, y, text, borderColor, bgColor, fontSize = 11) {
    ctx.font = `600 ${fontSize}px "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
    const metrics = ctx.measureText(text);
    const pw = metrics.width + 14;
    const ph = fontSize + 8;
    const rx = x - pw * 0.5;
    const ry = y - ph * 0.5;

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(rx, ry, pw, ph, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.fillText(text, x, y + 0.5);
  }

  drawBar(ctx, x, y, w, h, hpRatio, shieldRatio, color) {
    const rx = x - w * 0.5;
    const ry = y - h * 0.5;
    ctx.fillStyle = 'rgba(5, 10, 18, 0.85)';
    ctx.fillRect(rx - 1, ry - 1, w + 2, h + 2);
    const clampedHp = Math.max(0, Math.min(1, hpRatio));
    ctx.fillStyle = color;
    ctx.fillRect(rx, ry, w * clampedHp, h);
    if (shieldRatio > 0) {
      const sw = w * Math.min(1, shieldRatio);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(rx, ry - 2, sw, 2);
    }
  }

  drawDemoCursor(ctx, x, y, cursor) {
    ctx.save();
    if (cursor.clicking) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (cursor.draggingType) {
      const label = cursor.draggingType.includes('gatekeeper') ? '网闸' : '协议降级';
      this.drawPill(ctx, x + 36, y + 24, `拖放: ${label}`, '#fde047', 'rgba(15,23,42,0.92)', 12);
    } else if (cursor.label) {
      this.drawPill(ctx, x + 44, y + 22, cursor.label, '#38bdf8', 'rgba(15,23,42,0.90)', 11);
    }
    // 科技箭头光标
    ctx.translate(x, y);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0ea5e9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 22);
    ctx.lineTo(6, 17);
    ctx.lineTo(13, 24);
    ctx.lineTo(17, 21);
    ctx.lineTo(10, 14);
    ctx.lineTo(17, 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
