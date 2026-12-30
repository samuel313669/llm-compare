/**
 * Pure native WebGL1 3D Renderer + synchronized 2D tactical overlay canvas.
 * Features:
 *  - RGBA depth shadow map pass (directional PCF 4-tap)
 *  - Blinn-Phong + hemisphere ambient + rim light + exponential atmospheric fog
 *  - Deep protocol layer grids & flowing distant AS network clusters
 *  - Animated entry-colored route ribbons & dashed reroute preview ribbons
 *  - Crisp projected 2D canvas overlay: HP/shield bars, encryption padlocks, node cooldowns, floating text, virtual demo cursor
 */
import { BOSS_DEFS, ENEMY_DEFS, ENTRY_COLORS, EXIT_COLORS, GAME_CONSTANTS, TOWER_DEFS } from '../data.js';
import { tileKey } from '../pathfinding.js';
import {
  hexToRgb,
  mat4Invert,
  mat4LookAt,
  mat4Multiply,
  mat4Ortho,
  mat4Perspective,
  mat4TRS,
  projectPoint,
  rayPlaneY,
  unprojectRay,
} from './math.js';
import {
  buildBox,
  buildCylinder,
  buildOctahedron,
  buildPlane,
  buildSphere,
  buildTorus,
  createMeshBuffers,
} from './mesh.js';
import {
  drawEnemyModel,
  drawHazardOverlay,
  drawIsolatorModel,
  drawNodeChassis,
  drawObstacleProp,
  drawPortalModel,
  drawTowerModel,
} from './models.js';
import { createProceduralTextures } from './textures.js';

const SHADOW_SIZE = 1024;

const SHADOW_VS = `
attribute vec3 aPos;
uniform mat4 uLightMVP;
void main() {
  gl_Position = uLightMVP * vec4(aPos, 1.0);
}
`;

const SHADOW_FS = `
precision highp float;
vec4 packDepth(float depth) {
  const vec4 bitShift = vec4(16777216.0, 65536.0, 256.0, 1.0);
  const vec4 bitMask = vec4(0.0, 1.0 / 256.0, 1.0 / 256.0, 1.0 / 256.0);
  vec4 res = fract(depth * bitShift);
  res -= res.xxyz * bitMask;
  return res;
}
void main() {
  gl_FragColor = packDepth(gl_FragCoord.z);
}
`;

const MAIN_VS = `
attribute vec3 aPos;
attribute vec3 aNorm;
attribute vec2 aUv;
uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat4 uLightVP;
varying vec3 vWorldPos;
varying vec3 vNorm;
varying vec2 vUv;
varying vec4 vLightPos;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNorm = normalize(mat3(uModel) * aNorm);
  vUv = aUv;
  vLightPos = uLightVP * wp;
  gl_Position = uViewProj * wp;
}
`;

const MAIN_FS = `
precision highp float;
uniform sampler2D uTex;
uniform sampler2D uShadowMap;
uniform vec2 uUvScroll;
uniform vec2 uUvScale;
uniform vec3 uColor;
uniform vec3 uEmissive;
uniform float uAlpha;
uniform float uUnlit;
uniform vec3 uEye;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uRimColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uUseShadow;

varying vec3 vWorldPos;
varying vec3 vNorm;
varying vec2 vUv;
varying vec4 vLightPos;

float unpackDepth(vec4 rgba) {
  const vec4 bitShift = vec4(1.0 / 16777216.0, 1.0 / 65536.0, 1.0 / 256.0, 1.0);
  return dot(rgba, bitShift);
}

float calcShadow() {
  if (uUseShadow < 0.5) return 1.0;
  vec3 sc = vLightPos.xyz / vLightPos.w;
  sc = sc * 0.5 + 0.5;
  if (sc.x < 0.0 || sc.x > 1.0 || sc.y < 0.0 || sc.y > 1.0 || sc.z > 1.0) return 1.0;
  float bias = 0.0045;
  float texel = 1.0 / 1024.0;
  float sum = 0.0;
  for (int x = -1; x <= 1; x += 2) {
    for (int y = -1; y <= 1; y += 2) {
      float d = unpackDepth(texture2D(uShadowMap, sc.xy + vec2(float(x), float(y)) * texel * 1.3));
      sum += (sc.z - bias > d) ? 0.52 : 1.0;
    }
  }
  return sum * 0.25;
}

void main() {
  vec4 texCol = texture2D(uTex, vUv * uUvScale + uUvScroll);
  vec3 albedo = texCol.rgb * uColor;
  vec3 col;

  if (uUnlit > 0.5) {
    col = albedo + uEmissive;
  } else {
    vec3 N = normalize(vNorm);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(uEye - vWorldPos);
    vec3 H = normalize(L + V);

    float ndl = max(dot(N, L), 0.0);
    float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.34;
    float hemi = N.y * 0.5 + 0.5;
    vec3 amb = mix(uAmbientGround, uAmbientSky, hemi) * 0.62;
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.26;
    float sh = calcShadow();

    col = albedo * (amb + uSunColor * ndl * 0.96 * sh) + uSunColor * spec * sh + uRimColor * rim + uEmissive;
  }

  float dist = length(uEye - vWorldPos);
  float fogF = clamp(1.0 - exp(-pow(dist * uFogDensity, 1.85)), 0.0, 0.88);
  col = mix(col, uFogColor, fogF);

  gl_FragColor = vec4(col, uAlpha * texCol.a);
}
`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('GLSL compile error: ' + gl.getShaderInfoLog(s));
  }
  return s;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('GLSL link error: ' + gl.getProgramInfoLog(prog));
  }
  return prog;
}

export class SceneRenderer {
  constructor(glCanvas, overlayCanvas) {
    this.canvas = glCanvas;
    this.overlayCanvas = overlayCanvas;
    this.octx = overlayCanvas.getContext('2d');

    const gl = glCanvas.getContext('webgl', {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    }) || glCanvas.getContext('experimental-webgl', {
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) throw new Error('WebGL not available in this browser');
    this.gl = gl;

    this.shadowProg = linkProgram(gl, SHADOW_VS, SHADOW_FS);
    this.mainProg = linkProgram(gl, MAIN_VS, MAIN_FS);
    this.shadowLoc = {
      aPos: gl.getAttribLocation(this.shadowProg, 'aPos'),
      uLightMVP: gl.getUniformLocation(this.shadowProg, 'uLightMVP'),
    };
    this.mainLoc = {
      aPos: gl.getAttribLocation(this.mainProg, 'aPos'),
      aNorm: gl.getAttribLocation(this.mainProg, 'aNorm'),
      aUv: gl.getAttribLocation(this.mainProg, 'aUv'),
      uModel: gl.getUniformLocation(this.mainProg, 'uModel'),
      uViewProj: gl.getUniformLocation(this.mainProg, 'uViewProj'),
      uLightVP: gl.getUniformLocation(this.mainProg, 'uLightVP'),
      uTex: gl.getUniformLocation(this.mainProg, 'uTex'),
      uShadowMap: gl.getUniformLocation(this.mainProg, 'uShadowMap'),
      uUvScroll: gl.getUniformLocation(this.mainProg, 'uUvScroll'),
      uUvScale: gl.getUniformLocation(this.mainProg, 'uUvScale'),
      uColor: gl.getUniformLocation(this.mainProg, 'uColor'),
      uEmissive: gl.getUniformLocation(this.mainProg, 'uEmissive'),
      uAlpha: gl.getUniformLocation(this.mainProg, 'uAlpha'),
      uUnlit: gl.getUniformLocation(this.mainProg, 'uUnlit'),
      uEye: gl.getUniformLocation(this.mainProg, 'uEye'),
      uSunDir: gl.getUniformLocation(this.mainProg, 'uSunDir'),
      uSunColor: gl.getUniformLocation(this.mainProg, 'uSunColor'),
      uAmbientSky: gl.getUniformLocation(this.mainProg, 'uAmbientSky'),
      uAmbientGround: gl.getUniformLocation(this.mainProg, 'uAmbientGround'),
      uRimColor: gl.getUniformLocation(this.mainProg, 'uRimColor'),
      uFogColor: gl.getUniformLocation(this.mainProg, 'uFogColor'),
      uFogDensity: gl.getUniformLocation(this.mainProg, 'uFogDensity'),
      uUseShadow: gl.getUniformLocation(this.mainProg, 'uUseShadow'),
    };

    this.meshes = {
      box: createMeshBuffers(gl, buildBox(1, 1, 1)),
      cyl: createMeshBuffers(gl, buildCylinder(0.5, 0.5, 1, 16)),
      sphere: createMeshBuffers(gl, buildSphere(0.5, 10, 14)),
      torus: createMeshBuffers(gl, buildTorus(0.5, 0.06, 24, 8)),
      thinRing: createMeshBuffers(gl, buildTorus(0.5, 0.015, 40, 8)),
      plane: createMeshBuffers(gl, buildPlane(1, 1)),
      oct: createMeshBuffers(gl, buildOctahedron(0.5, 1.0)),
    };
    this.textures = createProceduralTextures(gl);
    this.initShadowFBO();

    // Camera state (Blender-style orbit / pan / zoom)
    this.defaultCam = { yaw: -0.05, pitch: 0.93, dist: 17.8, target: [5.75, 0.1, 4.35] };
    this.cam = {
      yaw: this.defaultCam.yaw,
      pitch: this.defaultCam.pitch,
      dist: this.defaultCam.dist,
      target: [...this.defaultCam.target],
    };
    this.camOverride = null; // Used by choreographed demos

    this.viewProj = new Float32Array(16);
    this.invViewProj = new Float32Array(16);
    this.lightVP = new Float32Array(16);
    this.eyePos = [6, 12, 16];
    this.width = 1280;
    this.height = 720;
    this.tmpM = new Float32Array(16);
    this.tmpMVP = new Float32Array(16);

    // Distant clusters (deterministic positions)
    this.distantClusters = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.15;
      const rad = 16 + (i % 3) * 5.2;
      this.distantClusters.push({
        x: 6 + Math.cos(a) * rad,
        z: 4 + Math.sin(a) * rad * 0.78,
        y: -2.6 + (i % 4) * 1.1,
        h: 2.2 + (i % 5) * 1.25,
        w: 0.75 + (i % 3) * 0.4,
      });
    }

    this.resize();
  }

  initShadowFBO() {
    const gl = this.gl;
    this.shadowEnabled = true;
    try {
      this.shadowTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SHADOW_SIZE, SHADOW_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      this.shadowRB = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.shadowRB);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, SHADOW_SIZE, SHADOW_SIZE);

      this.shadowFBO = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.shadowTex, 0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.shadowRB);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        this.shadowEnabled = false;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    } catch {
      this.shadowEnabled = false;
    }
  }

  resetCamera(map = null) {
    if (map) {
      this.defaultCam.target = [(map.width - 1) * 0.5 - 0.15, 0.1, (map.height - 1) * 0.5 + 0.32];
      const aspect = this.width / Math.max(1, this.height);
      const baseDist = aspect < 1.55 ? 19.6 : 17.8;
      this.defaultCam.dist = baseDist;
    }
    this.cam.yaw = this.defaultCam.yaw;
    this.cam.pitch = this.defaultCam.pitch;
    this.cam.dist = this.defaultCam.dist;
    this.cam.target = [...this.defaultCam.target];
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.floor(this.canvas.clientWidth || window.innerWidth));
    const h = Math.max(240, Math.floor(this.canvas.clientHeight || window.innerHeight));
    this.width = w;
    this.height = h;
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.overlayCanvas.width = Math.floor(w * dpr);
      this.overlayCanvas.height = Math.floor(h * dpr);
      this.octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  updateCameraMatrices(engine, timeSec) {
    const active = this.camOverride || this.cam;
    const shake = engine.screenShake * 0.22;
    const sx = shake > 0 ? Math.sin(timeSec * 57) * shake : 0;
    const sy = shake > 0 ? Math.cos(timeSec * 63) * shake * 0.6 : 0;

    const cp = Math.cos(active.pitch);
    const sp = Math.sin(active.pitch);
    const eye = [
      active.target[0] + Math.sin(active.yaw) * cp * active.dist + sx,
      active.target[1] + sp * active.dist + sy,
      active.target[2] + Math.cos(active.yaw) * cp * active.dist,
    ];
    this.eyePos = eye;

    const aspect = this.width / Math.max(1, this.height);
    const proj = mat4Perspective((42 * Math.PI) / 180, aspect, 0.5, 110);
    const view = mat4LookAt(eye, [active.target[0] + sx * 0.5, active.target[1], active.target[2]], [0, 1, 0]);
    mat4Multiply(proj, view, this.viewProj);
    mat4Invert(this.viewProj, this.invViewProj);

    // Directional sun shadow camera
    const pal = engine.map.themePalette;
    const sd = pal.sunDir;
    const slen = Math.hypot(sd[0], sd[1], sd[2]) || 1;
    const lightEye = [6 - (sd[0] / slen) * 16, (sd[1] / slen) * 20, 4 - (sd[2] / slen) * 16];
    const lightProj = mat4Ortho(-10.5, 10.5, -9.5, 9.5, 2, 46);
    const lightView = mat4LookAt(lightEye, [6, 0, 4], [0, 1, 0]);
    mat4Multiply(lightProj, lightView, this.lightVP);
  }

  pickTile(screenX, screenY, engine) {
    const ray = unprojectRay(screenX, screenY, this.width, this.height, this.invViewProj);
    // Test elevated platform plane first, then ground plane
    const hp = rayPlaneY(ray, GAME_CONSTANTS.PLATFORM_HEIGHT);
    if (hp) {
      const tx = Math.round(hp[0]);
      const tz = Math.round(hp[2]);
      const t = engine.getTile(tx, tz);
      if (t && t.type === 'platform') return { x: tx, z: tz, tile: t };
    }
    const gp = rayPlaneY(ray, 0.05);
    if (gp) {
      const tx = Math.round(gp[0]);
      const tz = Math.round(gp[2]);
      const t = engine.getTile(tx, tz);
      if (t) return { x: tx, z: tz, tile: t };
    }
    return null;
  }

  render(engine, uiState = {}) {
    const gl = this.gl;
    const pal = engine.map.themePalette;
    const t = engine.time + (uiState.visualClock || 0);
    this.updateCameraMatrices(engine, t);

    // Gather draw commands for casters (opaque) & translucent FX
    const opaque = [];
    const trans = [];
    const enqueue = (mesh, model, col, emi = [0, 0, 0], opts = null) => {
      const item = {
        mesh,
        model: new Float32Array(model),
        col,
        emi,
        alpha: opts?.alpha ?? 1.0,
        tex: opts?.tex || 'white',
        uvScroll: opts?.uvScroll || [0, 0],
        uvScale: opts?.uvScale || [1, 1],
        unlit: opts?.unlit ? 1.0 : 0.0,
        additive: Boolean(opts?.additive),
        castShadow: opts?.castShadow !== false,
      };
      if (item.alpha < 0.99 || item.additive) trans.push(item);
      else opaque.push(item);
    };

    this.buildSceneCommands(engine, uiState, t, enqueue);

    // 1. Directional shadow map pass
    if (this.shadowEnabled) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFBO);
      gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
      gl.clearColor(1, 1, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(this.shadowProg);
      for (const cmd of opaque) {
        if (!cmd.castShadow) continue;
        const m = this.meshes[cmd.mesh];
        gl.bindBuffer(gl.ARRAY_BUFFER, m.vboPos);
        gl.enableVertexAttribArray(this.shadowLoc.aPos);
        gl.vertexAttribPointer(this.shadowLoc.aPos, 3, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);
        mat4Multiply(this.lightVP, cmd.model, this.tmpMVP);
        gl.uniformMatrix4fv(this.shadowLoc.uLightMVP, false, this.tmpMVP);
        gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    // 2. Main pass
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(pal.skyBottom[0], pal.skyBottom[1], pal.skyBottom[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    gl.useProgram(this.mainProg);
    gl.uniformMatrix4fv(this.mainLoc.uViewProj, false, this.viewProj);
    gl.uniformMatrix4fv(this.mainLoc.uLightVP, false, this.lightVP);
    gl.uniform3fv(this.mainLoc.uEye, this.eyePos);
    const sd = pal.sunDir;
    const sl = Math.hypot(sd[0], sd[1], sd[2]) || 1;
    gl.uniform3f(this.mainLoc.uSunDir, -sd[0] / sl, sd[1] / sl, -sd[2] / sl);
    gl.uniform3fv(this.mainLoc.uSunColor, pal.sunColor);
    gl.uniform3fv(this.mainLoc.uAmbientSky, pal.ambientSky);
    gl.uniform3fv(this.mainLoc.uAmbientGround, pal.ambientGround);
    gl.uniform3fv(this.mainLoc.uRimColor, pal.rimColor);
    gl.uniform3fv(this.mainLoc.uFogColor, pal.fogColor);
    gl.uniform1f(this.mainLoc.uFogDensity, pal.fogDensity);
    gl.uniform1f(this.mainLoc.uUseShadow, this.shadowEnabled ? 1.0 : 0.0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex || this.textures.white);
    gl.uniform1i(this.mainLoc.uShadowMap, 1);

    const drawCmd = (cmd) => {
      const m = this.meshes[cmd.mesh];
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vboPos);
      gl.enableVertexAttribArray(this.mainLoc.aPos);
      gl.vertexAttribPointer(this.mainLoc.aPos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vboNorm);
      gl.enableVertexAttribArray(this.mainLoc.aNorm);
      gl.vertexAttribPointer(this.mainLoc.aNorm, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.vboUv);
      gl.enableVertexAttribArray(this.mainLoc.aUv);
      gl.vertexAttribPointer(this.mainLoc.aUv, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ibo);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[cmd.tex] || this.textures.white);
      gl.uniform1i(this.mainLoc.uTex, 0);
      gl.uniformMatrix4fv(this.mainLoc.uModel, false, cmd.model);
      gl.uniform2fv(this.mainLoc.uUvScroll, cmd.uvScroll);
      gl.uniform2fv(this.mainLoc.uUvScale, cmd.uvScale);
      gl.uniform3fv(this.mainLoc.uColor, cmd.col);
      gl.uniform3fv(this.mainLoc.uEmissive, cmd.emi);
      gl.uniform1f(this.mainLoc.uAlpha, cmd.alpha);
      gl.uniform1f(this.mainLoc.uUnlit, cmd.unlit);

      gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0);
    };

    gl.disable(gl.BLEND);
    gl.depthMask(true);
    for (const cmd of opaque) drawCmd(cmd);

    // Translucent & additive FX
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    for (const cmd of trans) {
      if (cmd.additive) gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      drawCmd(cmd);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);

    // 3. Synchronized crisp 2D tactical overlay (HP/shield bars, labels, route tags, virtual demo cursor)
    this.renderOverlay(engine, uiState, t);
  }

  buildSceneCommands(engine, uiState, t, draw) {
    const map = engine.map;
    const pal = map.themePalette;
    const m = this.tmpM;

    const put = (mesh, x, y, z, ry, sx, sy, sz, col, emi = [0, 0, 0], opts = null) => {
      mat4TRS(x, y, z, ry, sx, sy, sz, opts?.rx || 0, opts?.rz || 0, m);
      draw(mesh, m, col, emi, opts);
    };

    // Deep Protocol Layer floating floor below battlefield
    put('plane', 6, -2.8, 4, 0, 62, 1, 54, [0.45, 0.72, 0.90], [0.02, 0.08, 0.14], {
      tex: 'protoGrid', uvScale: [16, 14], uvScroll: [t * 0.03, t * 0.012], castShadow: false,
    });
    // Secondary deeper grid
    put('plane', 6, -5.2, 4, 0, 74, 1, 64, [0.22, 0.42, 0.62], [0.01, 0.04, 0.08], {
      tex: 'protoGrid', uvScale: [20, 16], uvScroll: [-t * 0.015, t * 0.01], alpha: 0.7, castShadow: false,
    });

    // Travelling data pulses on the protocol layer
    for (let i = 0; i < 16; i++) {
      const z = -6 + (i % 8) * 3.0;
      const px = -12 + ((t * (2.6 + (i % 3) * 0.8) + i * 3.7) % 36);
      put('box', px, -2.65, z, 0, 1.35, 0.06, 0.12, pal.gridAccent, pal.gridAccent, { unlit: true, castShadow: false });
    }

    // Distant AS Network Clusters in atmospheric fog
    for (let i = 0; i < this.distantClusters.length; i++) {
      const c = this.distantClusters[i];
      put('box', c.x, c.y + c.h * 0.5, c.z, 0.2 * i, c.w, c.h, c.w, [0.16, 0.22, 0.30], [0, 0, 0], { tex: 'rack', castShadow: false });
      put('box', c.x, c.y + c.h + 0.08, c.z, 0.2 * i, c.w * 0.72, 0.08, c.w * 0.72, pal.protoColor, pal.protoColor, { unlit: true, castShadow: false });
    }

    // Under-board solid chassis frame (makes the battlefield feel like a thick floating slab!)
    put('box', (map.width - 1) * 0.5, -0.52, (map.height - 1) * 0.5, 0, map.width + 0.55, 0.36, map.height + 0.55, [0.10, 0.15, 0.22], [0, 0, 0], { castShadow: false });
    put('box', (map.width - 1) * 0.5, -0.72, (map.height - 1) * 0.5, 0, map.width + 0.15, 0.08, map.height + 0.15, pal.gridAccent, pal.gridAccent, { alpha: 0.45, unlit: true, castShadow: false });

    // Terrain Tiles
    for (let z = 0; z < map.height; z++) {
      for (let x = 0; x < map.width; x++) {
        const tile = map.tiles[z][x];
        const k = tileKey(x, z);
        const downgraded = engine.downgradedKeys.has(k);

        if (tile.type === 'obstacle') {
          drawObstacleProp(draw, map, tile, t);
          continue;
        }
        if (tile.type === 'platform') {
          put('box', x, GAME_CONSTANTS.PLATFORM_HEIGHT * 0.5 - 0.14, z, 0, 0.96, GAME_CONSTANTS.PLATFORM_HEIGHT + 0.28, 0.96, [0.96, 0.99, 1.0], [0, 0, 0], { tex: 'platform' });
          // Recessed glowing waist collar strictly below top deck (zero z-fighting!)
          put('box', x, GAME_CONSTANTS.PLATFORM_HEIGHT - 0.09, z, 0, 0.99, 0.055, 0.99, pal.gridAccent, [pal.gridAccent[0] * 0.45, pal.gridAccent[1] * 0.45, pal.gridAccent[2] * 0.45], { unlit: true, castShadow: false });
          continue;
        }
        if (tile.type === 'legacy' || downgraded) {
          put('box', x, -0.14, z, 0, 0.97, 0.28, 0.97, downgraded ? [1.0, 0.85, 0.55] : [0.95, 0.9, 0.82], downgraded ? [0.24, 0.12, 0.02] : [0, 0, 0], { tex: 'legacy' });
          continue;
        }
        if (tile.type === 'node') {
          const iso = engine.isolatedKeys.has(k);
          const cd = (engine.nodeCooldowns[k] || 0) / GAME_CONSTANTS.NODE_REISOLATE_COOLDOWN;
          put('box', x, -0.13, z, 0, 0.98, 0.30, 0.98, [0.95, 0.96, 1.0], [0, 0, 0], { tex: 'node' });
          drawNodeChassis(draw, x, z, iso, cd, t);
          continue;
        }
        if (tile.type === 'entry') {
          put('box', x, -0.14, z, 0, 0.98, 0.28, 0.98, [0.85, 0.94, 1.0], [0, 0, 0], { tex: 'link' });
          drawPortalModel(draw, x, z, false, tile.id, t);
          continue;
        }
        if (tile.type === 'exit') {
          put('box', x, -0.14, z, 0, 0.98, 0.28, 0.98, [0.85, 1.0, 0.94], [0, 0, 0], { tex: 'link' });
          drawPortalModel(draw, x, z, true, tile.id, t, engine.coreHp / engine.maxCoreHp);
          continue;
        }
        // standard link
        put('box', x, -0.14, z, 0, 0.97, 0.28, 0.97, [0.92, 0.96, 1.0], [0, 0, 0], { tex: 'link' });
      }
    }

    // Active 3D route ribbons (color-coded per entry!)
    const entryIds = Object.keys(map.entries);
    entryIds.forEach((eid, idx) => {
      const r = engine.routes[eid];
      if (!r || !r.path || r.path.length < 2) return;
      const col = ENTRY_COLORS[eid].rgb;
      const offset = (idx - (entryIds.length - 1) * 0.5) * 0.14;
      const flash = engine.routeFlashTimer > 0 && engine.changedRouteEntries.has(eid);
      const pulse = flash ? 0.65 + 0.35 * Math.sin(t * 14) : 0.48;

      for (let i = 0; i < r.path.length - 1; i++) {
        const a = r.path[i];
        const b = r.path[i + 1];
        const mx = (a.x + b.x) * 0.5 + (a.z === b.z ? 0 : offset);
        const mz = (a.z + b.z) * 0.5 + (a.x === b.x ? 0 : offset);
        const horiz = a.z === b.z;
        put('box', mx, 0.045, mz, horiz ? 0 : Math.PI / 2, 1.02, 0.03, flash ? 0.12 : 0.075, col, [col[0] * pulse, col[1] * pulse, col[2] * pulse], { alpha: flash ? 0.92 : 0.68, unlit: true, castShadow: false });
      }
      // Animated chevron packet bead streaming along route
      const segs = r.path.length - 1;
      for (let p = 0; p < 3; p++) {
        const frac = ((t * 1.65 + p * (segs / 3)) % segs);
        const si = Math.floor(frac);
        const st = frac - si;
        const a = r.path[si];
        const b = r.path[si + 1];
        const px = a.x + (b.x - a.x) * st + (a.z === b.z ? 0 : offset);
        const pz = a.z + (b.z - a.z) * st + (a.x === b.x ? 0 : offset);
        put('oct', px, 0.10, pz, Math.atan2(a.x - b.x, a.z - b.z), 0.18, 0.08, 0.24, col, col, { unlit: true, additive: true, castShadow: false });
      }
    });

    // Live Preview Overlay (drag/hover placement or item!)
    const prev = uiState.preview;
    if (prev && prev.tile) {
      const tx = prev.tile.x;
      const tz = prev.tile.z;
      const okCol = prev.valid ? [0.22, 0.94, 0.72] : [1.0, 0.26, 0.36];
      put('box', tx, (prev.tile.type === 'platform' ? GAME_CONSTANTS.PLATFORM_HEIGHT : 0) + 0.06, tz, 0, 0.98, 0.08, 0.98, okCol, okCol, { alpha: 0.48, unlit: true, castShadow: false });

      if (prev.zoneTiles) {
        for (const zt of prev.zoneTiles) {
          if (zt.x < 0 || zt.x >= map.width || zt.z < 0 || zt.z >= map.height) continue;
          put('box', zt.x, 0.09, zt.z, 0, 0.92, 0.05, 0.92, okCol, okCol, { alpha: 0.26, unlit: true, castShadow: false });
        }
      } else if (prev.range && prev.range > 0) {
        put('thinRing', tx, (prev.tile.type === 'platform' ? GAME_CONSTANTS.PLATFORM_HEIGHT : 0.05) + 0.08, tz, 0, prev.range * 2.0, 1.0, prev.range * 2.0, okCol, [okCol[0] * 0.45, okCol[1] * 0.45, okCol[2] * 0.45], { alpha: 0.90, unlit: true, castShadow: false });
      }

      // Preview reroute ribbons (crisp luminous amber-gold dashed bars!)
      if (prev.routes && prev.changedEntries && prev.changedEntries.length > 0) {
        for (const eid of prev.changedEntries) {
          const r = prev.routes[eid];
          if (!r || !r.path) continue;
          const col = [1.0, 0.78, 0.14];
          const emi = [0.35, 0.24, 0.02];
          for (let i = 0; i < r.path.length - 1; i++) {
            const a = r.path[i];
            const b = r.path[i + 1];
            const mx = (a.x + b.x) * 0.5;
            const mz = (a.z + b.z) * 0.5;
            const dash = (i + Math.floor(t * 4)) % 2 === 0;
            if (!dash) continue;
            put('box', mx, 0.14, mz, a.z === b.z ? 0 : Math.PI / 2, 0.78, 0.05, 0.17, col, emi, { alpha: 0.96, unlit: true, castShadow: false });
          }
        }
      }
      // If rejected because it seals an entry, highlight that entry tile in flashing crimson!
      if (!prev.routingValid && prev.blockedEntries) {
        for (const eid of prev.blockedEntries) {
          const en = map.entries[eid];
          if (!en) continue;
          put('thinRing', en.x, 0.26, en.z, t * 4, 1.35, 1.2, 1.35, [1, 0.2, 0.3], [0.6, 0.1, 0.15], { alpha: 0.95, unlit: true, castShadow: false });
        }
      }
    }

    // Selected tower range highlight
    if (uiState.selectedTowerId) {
      const sel = engine.towers.find((tw) => tw.id === uiState.selectedTowerId && !tw.dead);
      if (sel) {
        const st = engine.getTowerStats(sel);
        const def = TOWER_DEFS[sel.type];
        const col = hexToRgb(def.accent);
        const sy = engine.getTile(sel.x, sel.z)?.type === 'platform' ? GAME_CONSTANTS.PLATFORM_HEIGHT + 0.06 : 0.08;
        put('thinRing', sel.x, sy, sel.z, 0, 1.08, 1.2, 1.08, [1.0, 0.92, 0.45], [0.55, 0.48, 0.15], { unlit: true, castShadow: false });
        if (def.directional) {
          const dir = sel.facing;
          const fwd = st.rangeForward;
          const side = st.rangeSide;
          const fv = [{ dx: 1, dz: 0 }, { dx: 0, dz: 1 }, { dx: -1, dz: 0 }, { dx: 0, dz: -1 }][dir];
          for (let f = 0; f <= fwd; f++) {
            for (let s = -side; s <= side; s++) {
              const zx = sel.x + fv.dx * f - fv.dz * s;
              const zz = sel.z + fv.dz * f + fv.dx * s;
              if (zx < 0 || zx >= map.width || zz < 0 || zz >= map.height) continue;
              put('box', zx, 0.085, zz, 0, 0.88, 0.04, 0.88, col, [col[0] * 0.35, col[1] * 0.35, col[2] * 0.35], { alpha: 0.22, unlit: true, castShadow: false });
            }
          }
        } else if (st.range > 0 || st.detectRadius > 0) {
          const rad = st.detectRadius ?? st.range;
          put('thinRing', sel.x, sy + 0.02, sel.z, 0, rad * 2.0, 1.0, rad * 2.0, col, [col[0] * 0.45, col[1] * 0.45, col[2] * 0.45], { alpha: 0.82, unlit: true, castShadow: false });
        }
      }
    }

    // Active temporary terrain items & boss hazards
    for (const iso of engine.isolators) drawIsolatorModel(draw, iso, t);
    for (const bh of engine.blackholes) drawHazardOverlay(draw, bh, 'blackhole', t);
    for (const ld of engine.lockdowns) drawHazardOverlay(draw, ld, 'lockdown', t);
    for (const dg of engine.downgrades) {
      put('thinRing', dg.x, 0.14, dg.z, t * 1.1, dg.radius * 2, 1.1, dg.radius * 2, [0.96, 0.68, 0.22], [0.5, 0.3, 0.05], { alpha: 0.92, unlit: true, castShadow: false });
    }

    // Towers
    for (const tw of engine.towers) {
      if (tw.dead) continue;
      const tile = engine.getTile(tw.x, tw.z);
      const baseH = tile?.type === 'platform' ? GAME_CONSTANTS.PLATFORM_HEIGHT : 0;
      drawTowerModel(draw, tw, baseH, t, tile);
    }

    // Enemies & Bosses
    for (const e of engine.enemies) {
      if (e.dead || e.reached) continue;
      drawEnemyModel(draw, e, t);
    }

    // Beams (laser, railgun, heal tether, ransom tether)
    for (const b of engine.beams) {
      const k = 1 - b.age / b.duration;
      const dx = b.x2 - b.x1;
      const dy = b.y2 - b.y1;
      const dz = b.z2 - b.z1;
      const len = Math.hypot(dx, dy, dz) || 0.01;
      const mx = (b.x1 + b.x2) * 0.5;
      const my = (b.y1 + b.y2) * 0.5;
      const mz = (b.z1 + b.z2) * 0.5;
      const yaw = Math.atan2(-dz, dx);
      const pitch = Math.atan2(dy, Math.hypot(dx, dz));
      const c = hexToRgb(b.color);
      put('box', mx, my, mz, yaw, len, b.width * k, b.width * k, c, [c[0] * 0.6, c[1] * 0.6, c[2] * 0.6], { rz: pitch, alpha: 0.94 * k, unlit: true, additive: true, castShadow: false });
    }

    // Expanding shockwave rings (sleek thin glowing ripples)
    for (const r of engine.rings) {
      const p = r.age / r.duration;
      const rad = r.radius * (0.20 + 0.85 * (1 - (1 - p) * (1 - p)));
      const c = hexToRgb(r.color);
      put('thinRing', r.x, r.y, r.z, 0, rad * 2, 1.35, rad * 2, c, [c[0] * 0.5, c[1] * 0.5, c[2] * 0.5], { alpha: Math.max(0, 1 - p) * 0.92, unlit: true, castShadow: false });
    }

    // Particles
    for (const pt of engine.particles) {
      const k = 1 - pt.age / pt.duration;
      const c = hexToRgb(pt.color);
      put('oct', pt.x, pt.y, pt.z, pt.age * 5, pt.size * k, pt.size * k, pt.size * k, c, c, { alpha: k, unlit: true, additive: true, castShadow: false });
    }
  }

  renderOverlay(engine, uiState, t) {
    const ctx = this.octx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle atmospheric vignette framing
    const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(3,7,14,0.48)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);

    if (uiState.isTitleScreen) return;

    const map = engine.map;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Entry & Exit sharp badges
    for (const en of Object.values(map.entries)) {
      const p = projectPoint(en.x, 1.38, en.z, this.viewProj, w, h);
      if (!p || !p.visible) continue;
      const col = ENTRY_COLORS[en.id]?.hex || '#4cb8ff';
      drawTag(ctx, p.x, p.y, `${en.id} · ${en.label}`, col, '#06111d');
    }
    for (const ex of Object.values(map.exits)) {
      const p = projectPoint(ex.x, 1.92, ex.z, this.viewProj, w, h);
      if (!p || !p.visible) continue;
      const col = engine.coreHp / engine.maxCoreHp < 0.35 ? '#ff556c' : (EXIT_COLORS[ex.id]?.hex || '#3ee09b');
      drawTag(ctx, p.x, p.y, `${ex.id} · ${ex.label}`, col, '#041410');
    }

    // Switch Node status & cooldown rings
    for (const node of Object.values(map.nodes)) {
      const k = tileKey(node.x, node.z);
      const cd = engine.nodeCooldowns[k] || 0;
      const iso = engine.isolatedKeys.has(k);
      const p = projectPoint(node.x, iso ? 1.56 : 0.62, node.z, this.viewProj, w, h);
      if (!p || !p.visible) continue;
      if (cd > 0) {
        ctx.fillStyle = 'rgba(10,16,24,0.88)';
        ctx.strokeStyle = '#9aa8b8';
        ctx.lineWidth = 1.5;
        roundRect(ctx, p.x - 28, p.y - 10, 56, 20, 6);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#d4e0ec';
        ctx.font = 'bold 11px "Liberation Mono","DejaVu Sans Mono",monospace';
        ctx.fillText(`CD ${cd.toFixed(1)}s`, p.x, p.y);
      } else if (iso) {
        const holdTimer = engine.nodeHoldTimers[k] || 0;
        const pct = Math.min(1, holdTimer / GAME_CONSTANTS.NODE_HOLD_INTEL_INTERVAL);
        const tower = engine.getTowerAt(node.x, node.z);
        if (tower) {
          ctx.fillStyle = 'rgba(16,24,34,0.82)';
          roundRect(ctx, p.x - 24, p.y - 9, 48, 17, 5);
          ctx.fill();
          ctx.fillStyle = '#f4b14b';
          ctx.font = 'bold 10px "Noto Sans CJK SC",sans-serif';
          ctx.fillText('已隔离', p.x, p.y - 0.5);
          // Tiny intel hold progress bar
          ctx.fillStyle = 'rgba(244,177,75,0.28)';
          ctx.fillRect(p.x - 20, p.y + 6, 40, 2.5);
          ctx.fillStyle = '#f4c860';
          ctx.fillRect(p.x - 20, p.y + 6, 40 * pct, 2.5);
        }
      }
    }

    // Emergency Isolator HP / timer bars
    for (const iso of engine.isolators) {
      const p = projectPoint(iso.x, 1.32, iso.z, this.viewProj, w, h);
      if (!p || !p.visible) continue;
      drawBar(ctx, p.x, p.y, 38, 5, iso.hp / iso.maxHp, '#f4b14b', 0, '#0c131c');
      ctx.font = 'bold 10px "Liberation Mono",monospace';
      ctx.fillStyle = '#ffd985';
      ctx.fillText(`${iso.remaining.toFixed(0)}s`, p.x, p.y - 9);
    }

    // Tower HP / Shield / Level / Encryption Lock / Block pip badges
    for (const tw of engine.towers) {
      if (tw.dead) continue;
      const tile = engine.getTile(tw.x, tw.z);
      const yTop = (tile?.type === 'platform' ? GAME_CONSTANTS.PLATFORM_HEIGHT : 0) + 1.24;
      const p = projectPoint(tw.x, yTop, tw.z, this.viewProj, w, h);
      if (!p || !p.visible) continue;

      const hpRatio = tw.hp / tw.maxHp;
      const showHp = hpRatio < 0.999 || tw.shield > 0 || tw.id === uiState.selectedTowerId || tw.encryptedTimer > 0;
      if (showHp) {
        drawBar(ctx, p.x, p.y, 40, 5, hpRatio, '#42e39a', tw.shield / tw.maxHp, '#0b121c');
      }
      if (tw.level >= 2) {
        ctx.fillStyle = tw.branch ? '#ffd260' : '#65e8ff';
        ctx.font = 'bold 10px "Liberation Mono",monospace';
        ctx.fillText(tw.branch ? '★Lv2' : 'Lv2', p.x + 26, p.y);
      }
      if (tw.encryptedTimer > 0) {
        ctx.fillStyle = '#e066ff';
        ctx.strokeStyle = '#1b0824';
        ctx.lineWidth = 3;
        ctx.font = 'bold 12px "Noto Sans CJK SC",sans-serif';
        ctx.strokeText(`🔒 ${tw.encryptedTimer.toFixed(1)}s`, p.x, p.y - 13);
        ctx.fillText(`🔒 ${tw.encryptedTimer.toFixed(1)}s`, p.x, p.y - 13);
      }
      const st = engine.getTowerStats(tw);
      if (st.block > 0 && tw.blockedCount > 0) {
        ctx.font = 'bold 10px "Liberation Mono",monospace';
        ctx.fillStyle = '#8ef5ea';
        ctx.fillText(`${tw.blockedCount}/${st.block}`, p.x - 28, p.y);
      }
    }

    // Enemy HP / Shield / Status tags
    for (const e of engine.enemies) {
      if (e.dead || e.reached) continue;
      const yTop = e.isBoss ? 2.22 : (e.flying ? e.y + 0.56 : 0.88);
      const p = projectPoint(e.x, yTop, e.z, this.viewProj, w, h);
      if (!p || !p.visible) continue;

      const bw = e.isBoss ? 86 : 32;
      const bh = e.isBoss ? 8 : 4.5;
      const barCol = e.isBoss ? '#ff385c' : (e.type === 'trojan' && !e.revealed ? '#80c8ff' : '#ff5f6e');
      if (e.isBoss || e.hp < e.maxHp || e.shield > 0) {
        drawBar(ctx, p.x, p.y, bw, bh, e.hp / e.maxHp, barCol, e.shield / e.maxHp, '#0b1018');
      }
      if (e.isBoss) {
        const phaseTxt = e.bossId === 'zheying'
          ? (e.bossPhase === 1 ? '潜伏' : e.bossPhase === 2 ? '提权' : '破坏')
          : (e.bossPhase === 1 ? '阶段 I' : '阶段 II');
        drawTag(ctx, p.x, p.y - 14, `${e.name} · ${phaseTxt}`, BOSS_DEFS[e.bossId].color, '#16060e');
      } else {
        const badges = [];
        if (e.type === 'trojan' && !e.revealed) badges.push('伪装');
        if (e.vulnerableTimer > 0) badges.push('易伤');
        if (e.silencedTimer > 0) badges.push('静默');
        if (badges.length) {
          ctx.font = 'bold 10px "Noto Sans CJK SC",sans-serif';
          ctx.fillStyle = '#ffd670';
          ctx.fillText(badges.join('·'), p.x, p.y - 9);
        }
      }
    }

    // Boss hazard warnings
    for (const bh of engine.blackholes) {
      const p = projectPoint(bh.x, 1.05, bh.z, this.viewProj, w, h);
      if (!p || !p.visible) continue;
      drawTag(ctx, p.x, p.y, bh.pending ? `伪路由预警 ${bh.warning.toFixed(1)}s` : `黑洞 ${bh.remaining.toFixed(0)}s`, '#c27dff', '#18062a');
    }
    for (const ld of engine.lockdowns) {
      const p = projectPoint(ld.x, 1.15, ld.z, this.viewProj, w, h);
      if (!p || !p.visible) continue;
      drawTag(ctx, p.x, p.y, ld.pending ? `锁死预警 ${ld.warning.toFixed(1)}s` : `环路锁死 ${ld.remaining.toFixed(0)}s`, '#ff5268', '#22060a');
    }

    // Placement rejection banner in world-space right above cursor tile!
    if (uiState.preview && !uiState.preview.valid && uiState.preview.tile && uiState.preview.reason) {
      const p = projectPoint(uiState.preview.tile.x, 1.35, uiState.preview.tile.z, this.viewProj, w, h);
      if (p) {
        drawTag(ctx, p.x, p.y - 16, `✕ ${uiState.preview.reason}`, '#ff4d66', '#22060c');
      }
    } else if (uiState.preview && uiState.preview.valid && uiState.preview.changedEntries?.length > 0 && uiState.preview.tile) {
      const p = projectPoint(uiState.preview.tile.x, 1.38, uiState.preview.tile.z, this.viewProj, w, h);
      if (p) {
        drawTag(ctx, p.x, p.y - 16, `改道预览: ${uiState.preview.changedEntries.join(' / ')}`, '#f5c249', '#241804');
      }
    }

    // Floating combat & resource text
    for (const ft of engine.floatTexts) {
      const p = projectPoint(ft.x, ft.y, ft.z, this.viewProj, w, h);
      if (!p) continue;
      const alpha = Math.max(0, 1 - ft.age / ft.duration);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${Math.round(13 * ft.size)}px "Noto Sans CJK SC","Liberation Mono",sans-serif`;
      ctx.strokeStyle = 'rgba(4,8,16,0.92)';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ft.text, p.x, p.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, p.x, p.y);
      ctx.restore();
    }

    // Virtual demo cursor (when running Demo 1/2/3!)
    if (uiState.demoCursor && uiState.demoCursor.visible) {
      const cx = uiState.demoCursor.x * w;
      const cy = uiState.demoCursor.y * h;
      const down = uiState.demoCursor.down;
      ctx.save();
      ctx.translate(cx, cy);
      if (down) {
        ctx.strokeStyle = 'rgba(66,232,216,0.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 16 + Math.sin(t * 16) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#071422';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 22);
      ctx.lineTo(6, 17);
      ctx.lineTo(12, 26);
      ctx.lineTo(16, 23);
      ctx.lineTo(10, 14);
      ctx.lineTo(18, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (uiState.demoCursor.label) {
        ctx.font = 'bold 12px "Noto Sans CJK SC",sans-serif';
        const tw = ctx.measureText(uiState.demoCursor.label).width + 16;
        ctx.fillStyle = 'rgba(10,20,32,0.92)';
        ctx.strokeStyle = '#36d6cc';
        ctx.lineWidth = 1.5;
        roundRect(ctx, 18, 6, tw, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#8ef5ee';
        ctx.textAlign = 'left';
        ctx.fillText(uiState.demoCursor.label, 26, 18);
      }
      ctx.restore();
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawTag(ctx, x, y, text, borderColor, bgColor) {
  ctx.font = 'bold 12px "Noto Sans CJK SC","Liberation Mono",sans-serif';
  const tw = ctx.measureText(text).width + 16;
  ctx.fillStyle = bgColor;
  ctx.globalAlpha = 0.90;
  roundRect(ctx, x - tw / 2, y - 11, tw, 22, 6);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = borderColor;
  ctx.fillText(text, x, y + 0.5);
}

function drawBar(ctx, x, y, w, h, ratio, fillColor, shieldRatio = 0, bg = '#0b1018') {
  const r = Math.max(0, Math.min(1, ratio));
  ctx.fillStyle = bg;
  ctx.fillRect(x - w / 2 - 1, y - h / 2 - 1, w + 2, h + 2);
  ctx.fillStyle = fillColor;
  ctx.fillRect(x - w / 2, y - h / 2, w * r, h);
  if (shieldRatio > 0) {
    const sr = Math.min(1, shieldRatio);
    ctx.fillStyle = 'rgba(110, 232, 255, 0.88)';
    ctx.fillRect(x - w / 2, y - h / 2, w * sr, Math.max(2, h * 0.48));
  }
}
