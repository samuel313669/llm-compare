// WebGL2 渲染器：2D 图层（形状/文字/预合成 + 蒙版 + 效果 + 混合模式 + 调整层 + 运动模糊）
// 与 3D 场景（三维实体 PBR、环境反射、灯光、阴影贴图、景深、粒子与拖尾、运动模糊）

import * as M from '../core/util.js';
const { mat4Multiply, mat4Invert, mat4LookAt, mat4Perspective, mat4Identity, transformPoint, DEG, clamp, lerp } = M;
import { flattenContour } from '../core/bezier.js';
import { triangulateGeo } from '../core/geometry.js';
import * as SH from './shaders.js';

function mat4Ortho(l, r, b, t, n, f) {
  return new Float32Array([
    2 / (r - l), 0, 0, 0,
    0, 2 / (t - b), 0, 0,
    0, 0, -2 / (f - n), 0,
    -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1
  ]);
}

function buildStrokeMesh(contours, width) {
  const pos = [], idx = [];
  const half = Math.max(0.05, width / 2);
  for (const c of contours) {
    const closed = c.closed !== false;
    const pts = flattenContour(c, 0.65);
    const n = pts.length;
    if (n < 2) continue;
    const segN = [];
    for (let i = 0; i < n - 1; i++) {
      const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1];
      const l = Math.hypot(dx, dy);
      segN.push(l > 1e-6 ? [-dy / l, dx / l] : [0, 0]);
    }
    let wrapN = [0, 0];
    if (closed) {
      const dx = pts[0][0] - pts[n - 1][0], dy = pts[0][1] - pts[n - 1][1];
      const l = Math.hypot(dx, dy);
      if (l > 1e-6) wrapN = [-dy / l, dx / l];
    }
    const base = pos.length / 2;
    for (let i = 0; i < n; i++) {
      let n1, n2;
      if (closed) {
        n1 = i === 0 ? wrapN : segN[i - 1];
        n2 = i === n - 1 ? wrapN : segN[i];
      } else {
        n1 = i === 0 ? segN[0] : segN[i - 1];
        n2 = i === n - 1 ? segN[n - 2] : segN[i];
      }
      let nx = n1[0] + n2[0], ny = n1[1] + n2[1];
      const l = Math.hypot(nx, ny);
      let mx, my;
      if (l < 1e-4) { mx = n1[0]; my = n1[1]; }
      else {
        nx /= l; ny /= l;
        const d = nx * n1[0] + ny * n1[1];
        const sc = Math.min(2.2, 1 / Math.max(d, 0.32));
        mx = nx * sc; my = ny * sc;
      }
      pos.push(pts[i][0] + mx * half, pts[i][1] + my * half, pts[i][0] - mx * half, pts[i][1] - my * half);
    }
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2, b = a + 1;
      const c2 = base + ((i + 1) % n) * 2, d2 = c2 + 1;
      idx.push(a, b, c2, b, d2, c2);
    }
  }
  return { positions: pos, indices: idx };
}

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('着色器编译失败: ' + log);
  }
  return sh;
}

function makeProgram(gl, vsSrc, fsSrc, label) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('着色器链接失败(' + label + '): ' + gl.getProgramInfoLog(prog));
  }
  const cache = new Map();
  return {
    prog,
    label,
    use() { gl.useProgram(prog); },
    u(name) {
      if (!cache.has(name)) cache.set(name, gl.getUniformLocation(prog, name));
      return cache.get(name);
    }
  };
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: true, depth: false, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'
    });
    if (!gl) throw new Error('当前环境不支持 WebGL2');
    this.gl = gl;
    this.pool = new Map();
    this.poolCount = 0;
    this._init();
  }

  _init() {
    const gl = this.gl;
    const P = {};
    P.copy = makeProgram(gl, SH.VS_QUAD, SH.FS_COPY, 'copy');
    P.accum = makeProgram(gl, SH.VS_QUAD, SH.FS_ACCUM, 'accum');
    P.present = makeProgram(gl, SH.VS_QUAD, SH.FS_PRESENT, 'present');
    P.blur = makeProgram(gl, SH.VS_QUAD, SH.FS_BLUR, 'blur');
    P.maskCombine = makeProgram(gl, SH.VS_QUAD, SH.FS_MASK_COMBINE, 'maskCombine');
    P.applyMask = makeProgram(gl, SH.VS_QUAD, SH.FS_APPLY_MASK, 'applyMask');
    P.applyMatte = makeProgram(gl, SH.VS_QUAD, SH.FS_APPLY_MATTE, 'applyMatte');
    P.bright = makeProgram(gl, SH.VS_QUAD, SH.FS_BRIGHT, 'bright');
    P.glowAdd = makeProgram(gl, SH.VS_QUAD, SH.FS_GLOW_ADD, 'glowAdd');
    P.shadowComp = makeProgram(gl, SH.VS_QUAD, SH.FS_SHADOW_COMPOSE, 'shadowComp');
    P.hsl = makeProgram(gl, SH.VS_QUAD, SH.FS_HSL, 'hsl');
    P.composite = makeProgram(gl, SH.VS_QUAD, SH.FS_COMPOSITE, 'composite');
    P.mixAdj = makeProgram(gl, SH.VS_QUAD, SH.FS_MIX_ADJ, 'mixAdj');
    P.solid2d = makeProgram(gl, SH.VS_2D, SH.FS_2D_SOLID, 'solid2d');
    P.precomp = makeProgram(gl, SH.VS_PRECOMP, SH.FS_PRECOMP, 'precomp');
    P.mesh = makeProgram(gl, SH.VS_MESH, SH.FS_MESH, 'mesh');
    P.shadow = makeProgram(gl, SH.VS_SHADOW, SH.FS_SHADOW, 'shadow');
    P.particle = makeProgram(gl, SH.VS_PARTICLE, SH.FS_PARTICLE, 'particle');
    P.trail = makeProgram(gl, SH.VS_TRAIL, SH.FS_TRAIL, 'trail');
    P.dof = makeProgram(gl, SH.VS_QUAD, SH.FS_DOF, 'dof');
    this.P = P;
    // 全屏四边形
    const quad = gl.createVertexArray();
    gl.bindVertexArray(quad);
    const qb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, qb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.quadVAO = quad;
    this.quadBuf = qb;
    // 预合成四边形
    this.pcVAO = gl.createVertexArray();
    this.pcBuf = gl.createBuffer();
    this.pcIdx = gl.createBuffer();
    gl.bindVertexArray(this.pcVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.pcBuf);
    gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.pcIdx);
    gl.bindVertexArray(null);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  resize(w, h) {
    w = Math.max(2, Math.floor(w)); h = Math.max(2, Math.floor(h));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
  }

  // ---------- 目标池 ----------
  _createTarget(w, h, depthMode) {
    const gl = this.gl;
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let depthTex = null, depthRB = null;
    if (depthMode === 'depthTex') {
      depthTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, depthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
    } else if (depthMode === 'depthRB') {
      depthRB = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthRB);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthRB);
    }
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      console.warn('FBO incomplete 0x' + status.toString(16));
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex, w, h, depth: depthMode || 'none', depthTex, depthRB };
  }

  acquire(w, h, depthMode = 'none') {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    const key = w + 'x' + h + '|' + depthMode;
    const arr = this.pool.get(key);
    if (arr && arr.length) {
      this.poolCount--;
      return arr.pop();
    }
    return this._createTarget(w, h, depthMode);
  }

  release(t) {
    if (!t) return;
    const key = t.w + 'x' + t.h + '|' + t.depth;
    let arr = this.pool.get(key);
    if (!arr) { arr = []; this.pool.set(key, arr); }
    if (arr.length < 2 && this.poolCount < 42) {
      arr.push(t);
      this.poolCount++;
    } else {
      this._destroyTarget(t);
    }
  }

  _destroyTarget(t) {
    if (!t) return;
    const gl = this.gl;
    if (t.fb) gl.deleteFramebuffer(t.fb);
    if (t.tex) gl.deleteTexture(t.tex);
    if (t.depthTex) gl.deleteTexture(t.depthTex);
    if (t.depthRB) gl.deleteRenderbuffer(t.depthRB);
  }

  releaseAll() {
    for (const arr of this.pool.values()) for (const t of arr) this._destroyTarget(t);
    this.pool.clear(); this.poolCount = 0;
  }

  _bind(rt) {
    const gl = this.gl;
    if (rt) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, rt.fb);
      gl.viewport(0, 0, rt.w, rt.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }
  }
  _clear(rt, col = [0, 0, 0, 0]) {
    const gl = this.gl;
    this._bind(rt);
    gl.clearColor(col[0], col[1], col[2], col[3]);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | (rt && rt.depth !== 'none' ? gl.DEPTH_BUFFER_BIT : 0));
  }
  _tex(unit, tex) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }
  _drawQuad(prog) {
    const gl = this.gl;
    prog.use();
    gl.bindVertexArray(this.quadVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
  _fullPass(prog, dst, bindFn) {
    const gl = this.gl;
    this._bind(dst);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    prog.use();
    bindFn(prog);
    gl.bindVertexArray(this.quadVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }

  // ---------- 对外渲染入口 ----------
  render(host, comp, time, opts = {}) {
    const gl = this.gl;
    const cw = this.canvas.width, ch = this.canvas.height;
    if (cw < 2 || ch < 2) return;
    this.host = host;
    const scale = clamp(cw / comp.width, 0.3, 1.75);
    const main = this._renderComp(host, comp, time, scale, 0);
    if (!main) return;
    this._bind(null);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.clearColor(0.02, 0.02, 0.025, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const P = this.P;
    P.present.use();
    this._tex(0, main.tex);
    gl.uniform1i(P.present.u('uTex'), 0);
    const bg = comp.bgColor || [0.04, 0.04, 0.05, 1];
    gl.uniform4f(P.present.u('uBg'), bg[0], bg[1], bg[2], 1);
    gl.bindVertexArray(this.quadVAO);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    this.release(main);
  }

  _is3D(layer) {
    if (layer.type === 'particles' || layer.type === 'solid3d') return true;
    if (layer.type === 'shape') return !!layer.extrude?.enabled;
    if (layer.type === 'text') return !!layer.text?.extrude?.enabled;
    return false;
  }

  _renderComp(host, comp, time, scale, depth) {
    const W = Math.max(2, Math.round(comp.width * scale));
    const H = Math.max(2, Math.round(comp.height * scale));
    let main = this.acquire(W, H, 'none');
    this._clear(main, [0, 0, 0, 0]);
    const env = host.env();
    let threeDDone = false;
    const layers = comp.layers || [];
    const matteSources = new Set();
    for (const l of layers) {
      if (l && l.matte && l.matte.sourceId && host.layerActive(l, time)) matteSources.add(l.matte.sourceId);
    }
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i];
      if (!host.layerActive(layer, time)) continue;
      if (matteSources.has(layer.id)) continue; // 作为轨道遮罩源的图层只参与遮罩
      try {
        const type = layer.type;
        if (type === 'camera' || type === 'light' || type === 'field' || type === 'tone' || type === 'null') continue;
        if (type === 'adjustment') {
          main = this._applyAdjustment(host, layer, comp, time, scale, main, W, H, env);
          continue;
        }
        if (this._is3D(layer)) {
          if (!threeDDone) {
            threeDDone = true;
            const t3 = this._render3DGroup(host, comp, time, scale, env);
            if (t3) {
              main = this._composite(main, t3.tex, [0, 0, comp.width, comp.height], 1, 'normal', comp, W, H);
              this.release(t3);
            }
          }
          continue;
        }
        if (type === 'shape' || type === 'text' || type === 'precomp') {
          const info = this._render2DLayer(host, comp, layer, time, scale, env);
          if (info) {
            if (layer.matte && layer.matte.sourceId) {
              const msrc = comp.layers.find(l => l.id === layer.matte.sourceId);
              if (msrc && msrc !== layer && ['shape', 'text', 'precomp'].includes(msrc.type) && !(msrc.matte && msrc.matte.sourceId)) {
                this._applyMatte(host, comp, layer, msrc, time, scale, env, info);
              }
            }
            const lt = host.localTimeOf(layer, time);
            const opacity = clamp(host.evalProp(layer.transform.opacity, layer, comp, lt, env) / 100, 0, 1);
            if (opacity > 0.001 && info.rect.w > 0 && info.rect.h > 0) {
              main = this._composite(main, info.tex.tex, info.rect, opacity, layer.blendMode, comp, W, H);
            }
            this.release(info.tex);
          }
        }
      } catch (e) {
        console.error('渲染图层失败:', layer.name, e);
      }
    }
    return main;
  }

  // ---------- 2D 图层 ----------
  _motionTimes(comp, time, force) {
    const mb = comp.motionBlur;
    if (!force || !mb || !mb.enabled) return [time];
    const n = Math.max(1, Math.min(12, Math.round(mb.samples ?? 6)));
    if (n <= 1) return [time];
    const shutter = (mb.shutterAngle ?? 180) / 360 / comp.fps;
    const phase = (((mb.shutterPhase ?? -90) + 90) / 360) / comp.fps;
    const out = [];
    const dur = comp.duration ?? Infinity;
    for (let k = 0; k < n; k++) {
      // 取样时间夹在 [0, duration] 内：首末帧的半快门越过时间边界时按边界冻结，避免该段 3D 图层被整组裁掉
      let ts = time + phase + (((k + 0.5) / n) - 0.5) * shutter;
      ts = Math.min(dur, Math.max(0, ts));
      out.push(ts);
    }
    return out;
  }

  _effectPad(host, layer, comp, ts, env) {
    const lt = ts - (layer.startTime || 0);
    let pad = 0;
    for (const eff of layer.effects || []) {
      if (!eff || eff.enabled === false) continue;
      const ev = (p) => host.evalProp(p, layer, comp, lt, env);
      try {
        if (eff.type === 'blur') pad += Math.max(0, ev(eff.params.radius)) * 2.1;
        else if (eff.type === 'glow' || eff.type === 'bloom') pad += Math.max(0, ev(eff.params.radius)) * 2.5 + 4;
        else if (eff.type === 'shadow') {
          const off = ev(eff.params.offset);
          pad += Math.max(Math.abs(off[0]), Math.abs(off[1])) + Math.max(0, ev(eff.params.softness)) * 2.1;
        }
      } catch (e) { /* 忽略损坏的效果 */ }
    }
    return pad;
  }

  _boundsAt(host, layer, comp, ts, env) {
    const world = host.worldMatrix(layer, comp, ts, env);
    const lb = host.localBounds(layer, comp, ts, env) || { x: -10, y: -10, w: 20, h: 20 };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [lx, ly] of [[lb.x, lb.y], [lb.x + lb.w, lb.y], [lb.x + lb.w, lb.y + lb.h], [lb.x, lb.y + lb.h]]) {
      const p = transformPoint(world, [lx, ly, 0]);
      x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]);
      y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
    }
    // 描边宽度补偿
    let strokePad = 0;
    const lt = ts - (layer.startTime || 0);
    try {
      if (layer.type === 'shape') {
        const st = layer.shape?.style?.stroke;
        if (st && st.enabled) {
          const sw = host.evalProp(st.width, layer, comp, lt, env);
          const sx = Math.hypot(world[0], world[1] || 0), sy = Math.hypot(world[4], world[5] || 0);
          strokePad += sw * Math.max(sx, sy) * 0.65;
        }
      } else if (layer.type === 'text') {
        const st = layer.text?.stroke;
        if (st && st.enabled) {
          const sw = host.evalProp(st.width, layer, comp, lt, env);
          const sx = Math.hypot(world[0], world[1] || 0), sy = Math.hypot(world[4], world[5] || 0);
          strokePad += sw * Math.max(sx, sy) * 0.65;
        }
      }
    } catch (e) { /* ignore */ }
    const pad = strokePad + this._effectPad(host, layer, comp, ts, env) + 2;
    return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad, pad };
  }

  _render2DLayer(host, comp, layer, time, scale, env) {
    const times = this._motionTimes(comp, time, layer.motionBlur && comp.motionBlur && comp.motionBlur.enabled);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const ts of times) {
      const b = this._boundsAt(host, layer, comp, ts, env);
      if (!isFinite(b.x0) || !isFinite(b.y0)) continue;
      x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0);
      x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1);
    }
    if (!isFinite(x0) || x1 <= x0 || y1 <= y0) return null;
    x0 = Math.floor(x0); y0 = Math.floor(y0);
    const w = Math.ceil(x1 - x0), h = Math.ceil(y1 - y0);
    const rect = { x: x0, y: y0, w: Math.max(2, w), h: Math.max(2, h) };
    // 极端大的图层（全屏背景+大半径发光等）限制目标尺寸：减小有效采样比例，保证坐标不错位
    const MAXPIX = 3072;
    let effScale = scale;
    const maxPx = Math.max(rect.w, rect.h) * scale;
    if (maxPx > MAXPIX) effScale = scale * MAXPIX / maxPx;
    const rw = Math.max(2, Math.round(rect.w * effScale));
    const rh = Math.max(2, Math.round(rect.h * effScale));
    if (times.length <= 1) {
      let rt = this.acquire(rw, rh, 'none');
      this._drawLayerBase(host, layer, comp, time, effScale, env, rt, rect);
      rt = this._applyMasks(host, layer, comp, time, effScale, env, rt, rect);
      rt = this._applyEffects(host, layer, comp, time, effScale, env, rt, rect);
      return { tex: rt, rect };
    }
    // 运动模糊：按快门区间多次取样后累加平均（预乘空间平均，最后还原直通 alpha）
    let acc = this.acquire(rw, rh, 'none');
    this._clear(acc, [0, 0, 0, 0]);
    const weight = 1 / times.length;
    for (const ts of times) {
      let s = this.acquire(rw, rh, 'none');
      this._drawLayerBase(host, layer, comp, ts, effScale, env, s, rect);
      s = this._applyMasks(host, layer, comp, ts, effScale, env, s, rect);
      s = this._applyEffects(host, layer, comp, ts, effScale, env, s, rect);
      const acc2 = this.acquire(rw, rh, 'none');
      this._fullPass(this.P.accum, acc2, (p) => {
        this._tex(0, acc.tex); this._tex(1, s.tex);
        const gl = this.gl;
        gl.uniform1i(p.u('uPrev'), 0); gl.uniform1i(p.u('uSrc'), 1); gl.uniform1f(p.u('uWeight'), weight);
      });
      this.release(acc); this.release(s); acc = acc2;
    }
    const out = this.acquire(rw, rh, 'none');
    this._fullPass(this.P.copy, out, (p) => {
      this._tex(0, acc.tex);
      const gl = this.gl;
      gl.uniform1i(p.u('uTex'), 0); gl.uniform1f(p.u('uWeight'), 1); gl.uniform1i(p.u('uUnpremult'), 1);
    });
    this.release(acc);
    return { tex: out, rect };
  }

  _drawTriangles(prog, positions, indices, color, world, rect, disabledBlend) {
    const gl = this.gl;
    if (!indices || !indices.length) return;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, positions instanceof Float32Array ? positions : new Float32Array(positions), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
    gl.uniformMatrix4fv(prog.u('uWorld'), false, world);
    gl.uniform4f(prog.u('uRect'), rect.x, rect.y, rect.w, rect.h);
    gl.uniform4f(prog.u('uColor'), color[0], color[1], color[2], color[3] ?? 1);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    gl.deleteBuffer(vb); gl.deleteBuffer(ib); gl.deleteVertexArray(vao);
  }

  _drawLayerBase(host, layer, comp, ts, scale, env, rt, rect) {
    const gl = this.gl;
    const rw = rt.w, rh = rt.h;
    this._bind(rt);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const lt = ts - (layer.startTime || 0);
    const world = host.worldMatrix(layer, comp, ts, env);
    if (layer.type === 'precomp') {
      const src = (host.project.comps || []).find(c => c.id === layer.source?.compId);
      if (!src) return;
      const srcTime = host.precompTime(layer, comp, ts, env);
      const srcTarget = this._renderComp(host, src, srcTime, scale, (this._depth || 0) + 1);
      this._bind(rt);
      if (!srcTarget) return;
      const P = this.P.precomp;
      P.use();
      gl.bindVertexArray(this.pcVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pcBuf);
      const sw = src.width, sh = src.height;
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, sw, 0, 1, 1, sw, sh, 1, 0, 0, sh, 0, 0]), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 16, 8);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.pcIdx);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
      gl.disable(gl.BLEND);
      this._tex(0, srcTarget.tex);
      gl.uniform1i(P.u('uTex'), 0);
      gl.uniform1f(P.u('uOpacity'), 1);
      gl.uniformMatrix4fv(P.u('uWorld'), false, world);
      gl.uniform4f(P.u('uRect'), rect.x, rect.y, rect.w, rect.h);
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
      gl.bindVertexArray(null);
      this.release(srcTarget);
      return;
    }
    const P = this.P.solid2d;
    P.use();
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const drawGroups = (groups) => {
      for (const g of groups) {
        if (!g.contours || !g.contours.length) continue;
        const op = g.opacity ?? 1;
        if (op <= 0.002) continue;
        if (g.fill && g.fill.enabled !== false) {
          const c = g.fill.color || [1, 1, 1, 1];
          if ((c[3] ?? 1) * op > 0.002) {
            const tri = triangulateGeo(g.contours, 0.35);
            this._drawTriangles(P, tri.positions, tri.indices, [c[0], c[1], c[2], (c[3] ?? 1) * op], world, rect);
          }
        }
        if (g.stroke && g.stroke.enabled && (g.stroke.width || 0) > 0.05) {
          const c = g.stroke.color || [1, 1, 1, 1];
          if ((c[3] ?? 1) * op > 0.002) {
            const sm = buildStrokeMesh(g.contours, g.stroke.width);
            this._drawTriangles(P, sm.positions, sm.indices, [c[0], c[1], c[2], (c[3] ?? 1) * op], world, rect);
          }
        }
      }
    };
    if (layer.type === 'shape') {
      const sp = host.evalShapePipeline(layer, comp, ts, env);
      drawGroups([{ contours: sp.contours, fill: sp.style.fill, stroke: sp.style.stroke, opacity: 1 }]);
    } else if (layer.type === 'text') {
      const tc = host.evalTextConfig(layer, comp, ts, env);
      const groups = new Map();
      for (const g of tc.glyphs) {
        const op = Math.round(clamp(g.opacity ?? 1, 0, 1) * 200) / 200;
        if (op <= 0.002) continue;
        if (!groups.has(op)) groups.set(op, []);
        groups.get(op).push(...(g.contours || []));
      }
      const list = [];
      for (const [op, contours] of groups) {
        list.push({ contours, fill: tc.fill, stroke: tc.stroke, opacity: op });
      }
      drawGroups(list);
    }
  }

  _drawMaskGeometry(host, layer, comp, ts, env, rt, rect, contours, color) {
    const gl = this.gl;
    if (!contours || !contours.length) return;
    const tri = triangulateGeo(contours, 0.5);
    if (!tri.indices.length) return;
    const world = host.worldMatrix(layer, comp, ts, env);
    const P = this.P.solid2d;
    P.use();
    gl.disable(gl.BLEND);
    this._bind(rt);
    gl.disable(gl.DEPTH_TEST);
    this._drawTriangles(P, tri.positions, tri.indices, color, world, rect);
  }

  _blurPass(srcTex, dst, dx, dy, radiusPx) {
    const gl = this.gl;
    const stepPx = Math.max(0.15, radiusPx * 0.156);
    this._fullPass(this.P.blur, dst, (p) => {
      this._tex(0, srcTex);
      gl.uniform1i(p.u('uTex'), 0);
      gl.uniform2f(p.u('uStep'), (dx * stepPx) / dst.w, (dy * stepPx) / dst.h);
    });
  }

  _blurTarget(rt, radiusPx) {
    if (!rt || radiusPx < 0.3) return rt;
    const tmp = this.acquire(rt.w, rt.h, 'none');
    const out = this.acquire(rt.w, rt.h, 'none');
    this._blurPass(rt.tex, tmp, 1, 0, radiusPx);
    this._blurPass(tmp.tex, out, 0, 1, radiusPx);
    this.release(rt); this.release(tmp);
    return out;
  }

  _applyMatte(host, comp, layer, matteLayer, time, scale, env, info) {
    const gl = this.gl;
    const mInfo = this._render2DLayer(host, comp, matteLayer, time, scale, env);
    if (!mInfo || !mInfo.tex) return;
    const rt = info.tex;
    const out = this.acquire(rt.w, rt.h, 'none');
    const lr = info.rect, mr = mInfo.rect;
    const matte = layer.matte || {};
    this._fullPass(this.P.applyMatte, out, (p) => {
      this._tex(0, rt.tex); this._tex(1, mInfo.tex.tex);
      gl.uniform1i(p.u('uLayer'), 0); gl.uniform1i(p.u('uMatte'), 1);
      gl.uniform4f(p.u('uLayerRect'), lr.x, lr.y, lr.w, lr.h);
      gl.uniform4f(p.u('uMatteRect'), mr.x, mr.y, mr.w, mr.h);
      gl.uniform1i(p.u('uMode'), matte.mode === 'luma' ? 1 : 0);
      gl.uniform1i(p.u('uInvert'), matte.invert ? 1 : 0);
    });
    this.release(rt); this.release(mInfo.tex);
    info.tex = out;
  }

  _applyMasks(host, layer, comp, ts, scale, env, rt, rect) {
    const gl = this.gl;
    const masks = (layer.masks || []).filter(m => m && m.enabled !== false);
    if (!masks.length) return rt;
    const rw = rt.w, rh = rt.h;
    let acc = this.acquire(rw, rh, 'none');
    this._clear(acc, [0, 0, 0, 0]);
    const lt = ts - (layer.startTime || 0);
    for (const mask of masks) {
      let mt = this.acquire(rw, rh, 'none');
      const inv = !!mask.invert;
      this._clear(mt, inv ? [1, 1, 1, 1] : [0, 0, 0, 0]);
      const contours = host.evalMaskContours(mask, layer, comp, ts, env);
      this._drawMaskGeometry(host, layer, comp, ts, env, mt, rect, contours, inv ? [0, 0, 0, 1] : [1, 1, 1, 1]);
      const feather = host.evalProp(mask.feather, layer, comp, lt, env);
      const fr = feather * scale;
      if (fr > 0.35) mt = this._blurTarget(mt, fr);
      const opacity = clamp(host.evalProp(mask.opacity, layer, comp, lt, env) / 100, 0, 1);
      const mode = mask.mode === 'subtract' ? 1 : mask.mode === 'intersect' ? 2 : 0;
      const acc2 = this.acquire(rw, rh, 'none');
      this._fullPass(this.P.maskCombine, acc2, (p) => {
        this._tex(0, acc.tex); this._tex(1, mt.tex);
        gl.uniform1i(p.u('uAcc'), 0); gl.uniform1i(p.u('uMask'), 1);
        gl.uniform1i(p.u('uMode'), mode); gl.uniform1f(p.u('uMaskOpacity'), opacity);
      });
      this.release(acc); this.release(mt);
      acc = acc2;
    }
    const out = this.acquire(rw, rh, 'none');
    this._fullPass(this.P.applyMask, out, (p) => {
      this._tex(0, rt.tex); this._tex(1, acc.tex);
      gl.uniform1i(p.u('uLayer'), 0); gl.uniform1i(p.u('uMask'), 1);
    });
    this.release(rt); this.release(acc);
    return out;
  }

  _applyEffects(host, layer, comp, ts, scale, env, rt, rect) {
    const gl = this.gl;
    const lt = ts - (layer.startTime || 0);
    for (const eff of layer.effects || []) {
      if (!eff || eff.enabled === false) continue;
      const pr = eff.params || {};
      const ev = (p, d) => p ? host.evalProp(p, layer, comp, lt, env) : d;
      try {
        if (eff.type === 'blur') {
          const r = Math.max(0, ev(pr.radius, 0)) * scale;
          if (r > 0.3) rt = this._blurTarget(rt, r);
        } else if (eff.type === 'glow' || eff.type === 'bloom') {
          const threshold = clamp(ev(pr.threshold, 0.45), 0, 1);
          const radius = Math.max(0.5, ev(pr.radius, 30) * scale);
          const intensity = Math.max(0, ev(pr.intensity, 1.2));
          const tint = eff.type === 'glow' ? ev(pr.color, [1, 1, 1, 1]) : [1, 1, 1, 1];
          const bright = this.acquire(rt.w, rt.h, 'none');
          this._fullPass(this.P.bright, bright, (p) => {
            this._tex(0, rt.tex); gl.uniform1i(p.u('uTex'), 0); gl.uniform1f(p.u('uThreshold'), threshold);
          });
          const blurred = this._blurTarget(bright, radius);
          const out = this.acquire(rt.w, rt.h, 'none');
          this._fullPass(this.P.glowAdd, out, (p) => {
            this._tex(0, rt.tex); this._tex(1, blurred.tex);
            gl.uniform1i(p.u('uSrc'), 0); gl.uniform1i(p.u('uGlow'), 1);
            gl.uniform4f(p.u('uTint'), tint[0], tint[1], tint[2], tint[3] ?? 1);
            gl.uniform1f(p.u('uIntensity'), intensity);
          });
          this.release(rt); this.release(blurred);
          rt = out;
        } else if (eff.type === 'shadow') {
          const off = ev(pr.offset, [16, 18]);
          const soft = Math.max(0, ev(pr.softness, 20) * scale);
          const op = clamp(ev(pr.opacity, 0.65), 0, 1);
          const col = ev(pr.color, [0, 0, 0, 1]);
          let sh = this.acquire(rt.w, rt.h, 'none');
          this._fullPass(this.P.copy, sh, (p) => {
            this._tex(0, rt.tex); gl.uniform1i(p.u('uTex'), 0); gl.uniform1f(p.u('uWeight'), 1); gl.uniform1i(p.u('uUnpremult'), 0);
          });
          sh = this._blurTarget(sh, Math.max(0.4, soft));
          const out = this.acquire(rt.w, rt.h, 'none');
          this._fullPass(this.P.shadowComp, out, (p) => {
            this._tex(0, rt.tex); this._tex(1, sh.tex);
            gl.uniform1i(p.u('uSrc'), 0); gl.uniform1i(p.u('uShadowBlur'), 1);
            gl.uniform2f(p.u('uOffsetUv'), -(off[0] * scale) / rt.w, (off[1] * scale) / rt.h);
            gl.uniform1f(p.u('uShadowOpacity'), op);
            gl.uniform4f(p.u('uShadowColor'), col[0], col[1], col[2], col[3] ?? 1);
          });
          this.release(rt); this.release(sh);
          rt = out;
        } else if (eff.type === 'hsl') {
          const hue = ev(pr.hue, 0), sat = ev(pr.saturation, 0) / 100, light = ev(pr.lightness, 0) / 100;
          if (Math.abs(hue) > 0.01 || Math.abs(sat) > 0.01 || Math.abs(light) > 0.01) {
            const out = this.acquire(rt.w, rt.h, 'none');
            this._fullPass(this.P.hsl, out, (p) => {
              this._tex(0, rt.tex); gl.uniform1i(p.u('uTex'), 0);
              gl.uniform1f(p.u('uHue'), hue); gl.uniform1f(p.u('uSat'), sat); gl.uniform1f(p.u('uLight'), light);
            });
            this.release(rt); rt = out;
          }
        }
      } catch (e) {
        console.warn('应用效果失败', eff.type, e);
      }
    }
    return rt;
  }

  _composite(dstTarget, srcTex, rect, opacity, blendMode, comp, W, H) {
    const gl = this.gl;
    const out = this.acquire(W, H, 'none');
    const rx = Array.isArray(rect) ? rect[0] : rect.x;
    const ry = Array.isArray(rect) ? rect[1] : rect.y;
    const rw = Array.isArray(rect) ? rect[2] : rect.w;
    const rh = Array.isArray(rect) ? rect[3] : rect.h;
    const blendMap = { normal: 0, add: 1, screen: 2, multiply: 3, overlay: 4 };
    this._fullPass(this.P.composite, out, (p) => {
      this._tex(0, dstTarget.tex); this._tex(1, srcTex);
      gl.uniform1i(p.u('uDst'), 0); gl.uniform1i(p.u('uSrc'), 1);
      gl.uniform4f(p.u('uRect'), rx, ry, rw, rh);
      gl.uniform2f(p.u('uCompSize'), comp.width, comp.height);
      gl.uniform1f(p.u('uOpacity'), opacity);
      gl.uniform1i(p.u('uBlend'), blendMap[blendMode] ?? 0);
    });
    this.release(dstTarget);
    return out;
  }

  // ---------- 调整层 ----------
  _applyAdjustment(host, layer, comp, time, scale, main, W, H, env) {
    const gl = this.gl;
    const lt = host.localTimeOf(layer, time);
    const opacity = clamp(host.evalProp(layer.transform.opacity, layer, comp, lt, env) / 100, 0, 1);
    if (opacity <= 0.001) return main;
    const rect = { x: 0, y: 0, w: comp.width, h: comp.height };
    // 复制当前画面并应用调整层效果
    let adjusted = this.acquire(W, H, 'none');
    this._fullPass(this.P.copy, adjusted, (p) => {
      this._tex(0, main.tex); gl.uniform1i(p.u('uTex'), 0); gl.uniform1f(p.u('uWeight'), 1); gl.uniform1i(p.u('uUnpremult'), 0);
    });
    adjusted = this._applyEffects(host, layer, comp, time, W / comp.width, env, adjusted, rect);
    // 蒙版覆盖（调整层的蒙版在整幅合成上生效）
    let covTex = null;
    const masks = (layer.masks || []).filter(m => m && m.enabled !== false);
    if (masks.length) {
      const acc = this.acquire(W, H, 'none');
      this._clear(acc, [0, 0, 0, 0]);
      let cur = acc;
      for (const mask of masks) {
        let mt = this.acquire(W, H, 'none');
        const inv = !!mask.invert;
        this._clear(mt, inv ? [1, 1, 1, 1] : [0, 0, 0, 0]);
        const contours = host.evalMaskContours(mask, layer, comp, time, env);
        this._drawMaskGeometry(host, layer, comp, time, env, mt, rect, contours, inv ? [0, 0, 0, 1] : [1, 1, 1, 1]);
        const fr = host.evalProp(mask.feather, layer, comp, lt, env) * scale;
        if (fr > 0.35) mt = this._blurTarget(mt, fr);
        const op = clamp(host.evalProp(mask.opacity, layer, comp, lt, env) / 100, 0, 1);
        const mode = mask.mode === 'subtract' ? 1 : mask.mode === 'intersect' ? 2 : 0;
        const nxt = this.acquire(W, H, 'none');
        this._fullPass(this.P.maskCombine, nxt, (p) => {
          this._tex(0, cur.tex); this._tex(1, mt.tex);
          gl.uniform1i(p.u('uAcc'), 0); gl.uniform1i(p.u('uMask'), 1);
          gl.uniform1i(p.u('uMode'), mode); gl.uniform1f(p.u('uMaskOpacity'), op);
        });
        this.release(cur); this.release(mt);
        cur = nxt;
      }
      covTex = cur;
    }
    const out = this.acquire(W, H, 'none');
    this._fullPass(this.P.mixAdj, out, (p) => {
      this._tex(0, main.tex); this._tex(1, adjusted.tex);
      gl.uniform1i(p.u('uOrig'), 0); gl.uniform1i(p.u('uAdj'), 1);
      if (covTex) { this._tex(2, covTex.tex); gl.uniform1i(p.u('uMask'), 2); }
      gl.uniform1i(p.u('uHasMask'), covTex ? 1 : 0);
      gl.uniform1f(p.u('uAmount'), opacity);
    });
    this.release(main); this.release(adjusted); if (covTex) this.release(covTex);
    return out;
  }

  // ---------- 3D 场景 ----------
  _render3DGroup(host, comp, time, scale, env) {
    const all3d = (comp.layers || []).filter(l => this._is3D(l) && host.layerActive(l, time));
    if (!all3d.length) return null;
    const anyMB = !!(comp.motionBlur && comp.motionBlur.enabled && all3d.some(l => l.motionBlur));
    if (!anyMB) return this._render3DOnce(host, comp, time, scale, env, all3d);
    const times = this._motionTimes(comp, time, true);
    const W = Math.max(2, Math.round(comp.width * scale));
    const H = Math.max(2, Math.round(comp.height * scale));
    let acc = this.acquire(W, H, 'none');
    this._clear(acc, [0, 0, 0, 0]);
    const weight = 1 / times.length;
    for (const ts of times) {
      const envS = host.env();
      const active = all3d.filter(l => host.layerActive(l, ts));
      let s = null;
      if (active.length) s = this._render3DOnce(host, comp, ts, scale, envS, active);
      if (!s) continue;
      const acc2 = this.acquire(W, H, 'none');
      this._fullPass(this.P.accum, acc2, (p) => {
        this._tex(0, acc.tex); this._tex(1, s.tex);
        const gl = this.gl;
        gl.uniform1i(p.u('uPrev'), 0); gl.uniform1i(p.u('uSrc'), 1); gl.uniform1f(p.u('uWeight'), weight);
      });
      this.release(acc); this.release(s); acc = acc2;
    }
    const out = this.acquire(W, H, 'none');
    this._fullPass(this.P.copy, out, (p) => {
      this._tex(0, acc.tex);
      const gl = this.gl;
      gl.uniform1i(p.u('uTex'), 0); gl.uniform1f(p.u('uWeight'), 1); gl.uniform1i(p.u('uUnpremult'), 1);
    });
    this.release(acc);
    return out;
  }

  _render3DOnce(host, comp, time, scale, env, all3d) {
    const gl = this.gl;
    const W = Math.max(2, Math.round(comp.width * scale));
    const H = Math.max(2, Math.round(comp.height * scale));
    const cam = host.evalCamera(comp, time, env);
    const lights = host.evalLights(comp, time, env);
    const meshes = [];
    const particles = [];
    for (const l of all3d) {
      if (l.type === 'particles') {
        const pd = host.evalParticles(l, comp, time, env);
        if (pd && pd.particles.length) particles.push({ layer: l, data: pd });
      } else {
        const info = host.evalMeshLayer(l, comp, time, env);
        if (info) meshes.push(info);
      }
    }
    if (!meshes.length && !particles.length) return null;
    // 阴影
    let shadow = null;
    let shadowLightIdx = -1;
    for (let i = 0; i < lights.length; i++) {
      if (lights[i].castShadow && lights[i].intensity > 0.5) { shadowLightIdx = i; break; }
    }
    if (shadowLightIdx >= 0 && meshes.some(m => m.castShadow && m.opacity > 0.3)) {
      shadow = this._renderShadowMap(host, comp, time, meshes, lights[shadowLightIdx], env);
    }
    // 主渲染目标（带深度纹理供景深）
    const rt = this.acquire(W, H, 'depthTex');
    this._bind(rt);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const camPos = cam.eye;
    // 灯光打包
    const lpos = new Float32Array(8 * 3), lcol = new Float32Array(8 * 3), ldir = new Float32Array(8 * 3), ltype = new Int32Array(8);
    const LS = 0.055;
    for (let i = 0; i < Math.min(8, lights.length); i++) {
      const L = lights[i];
      lpos[i * 3] = L.pos[0]; lpos[i * 3 + 1] = L.pos[1]; lpos[i * 3 + 2] = L.pos[2];
      lcol[i * 3] = L.color[0] * L.intensity * LS; lcol[i * 3 + 1] = L.color[1] * L.intensity * LS; lcol[i * 3 + 2] = L.color[2] * L.intensity * LS;
      ldir[i * 3] = L.dir[0]; ldir[i * 3 + 1] = L.dir[1]; ldir[i * 3 + 2] = L.dir[2];
      ltype[i] = L.type === 'directional' ? 1 : 0;
    }
    const P = this.P.mesh;
    P.use();
    gl.uniformMatrix4fv(P.u('uViewProj'), false, cam.viewProj);
    gl.uniform3f(P.u('uCamPos'), camPos[0], camPos[1], camPos[2]);
    gl.uniform1i(P.u('uLightCount'), Math.min(8, lights.length));
    gl.uniform3fv(P.u('uLightPos'), lpos);
    gl.uniform3fv(P.u('uLightColor'), lcol);
    gl.uniform3fv(P.u('uLightDir'), ldir);
    gl.uniform1iv(P.u('uLightType'), ltype);
    gl.uniform1i(P.u('uHasShadow'), shadow ? 1 : 0);
    gl.uniform1i(P.u('uShadowLight'), shadow ? shadowLightIdx : -1);
    if (shadow) {
      gl.uniformMatrix4fv(P.u('uShadowMat'), false, shadow.mat);
      this._tex(3, shadow.tex);
      gl.uniform1i(P.u('uShadowMap'), 3);
    } else {
      gl.uniformMatrix4fv(P.u('uShadowMat'), false, mat4Identity());
    }
    const drawMesh = (m) => {
      if (!m.mesh.indices.length) return;
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, m.mesh.positions, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      const nb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, nb);
      gl.bufferData(gl.ARRAY_BUFFER, m.mesh.normals || new Float32Array(m.mesh.positions.length), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.mesh.indices), gl.STATIC_DRAW);
      gl.uniformMatrix4fv(P.u('uModel'), false, m.world);
      const mat = m.material;
      const bc = mat.baseColor || [0.7, 0.72, 0.76, 1];
      gl.uniform4f(P.u('uBaseColor'), bc[0], bc[1], bc[2], bc[3] ?? 1);
      gl.uniform1f(P.u('uMetal'), mat.metalness ?? 0.8);
      gl.uniform1f(P.u('uRough'), mat.roughness ?? 0.35);
      const em = mat.emission || [1, 0.4, 0.1, 1];
      gl.uniform4f(P.u('uEmission'), em[0], em[1], em[2], 1);
      gl.uniform1f(P.u('uEmissionStrength'), mat.emissionStrength ?? 0);
      gl.uniform1f(P.u('uOpacity'), m.opacity);
      gl.drawElements(gl.TRIANGLES, m.mesh.indices.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      gl.deleteBuffer(vb); gl.deleteBuffer(nb); gl.deleteBuffer(ib); gl.deleteVertexArray(vao);
    };
    // 不透明网格
    gl.disable(gl.BLEND); gl.depthMask(true);
    for (const m of meshes) if (m.opacity >= 0.995) drawMesh(m);
    // 半透明网格
    if (meshes.some(m => m.opacity < 0.995)) {
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const m of meshes) if (m.opacity < 0.995) drawMesh(m);
    }
    // 粒子与拖尾
    if (particles.length) this._drawParticles(host, comp, time, env, particles, cam, rt);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);
    if (shadow) this._destroyShadow(shadow);
    // 景深
    let out = rt;
    if (cam.aperture > 0.02) {
      const dofOut = this.acquire(W, H, 'none');
      this._fullPass(this.P.dof, dofOut, (p) => {
        this._tex(0, rt.tex); this._tex(1, rt.depthTex);
        const gl2 = this.gl;
        gl2.uniform1i(p.u('uColor'), 0); gl2.uniform1i(p.u('uDepth'), 1);
        gl2.uniform2f(p.u('uTexel'), 1 / W, 1 / H);
        gl2.uniform1f(p.u('uNear'), cam.near); gl2.uniform1f(p.u('uFar'), cam.far);
        gl2.uniform1f(p.u('uFocus'), cam.focus); gl2.uniform1f(p.u('uAperture'), cam.aperture);
        gl2.uniform1f(p.u('uScale'), W / comp.width);
      });
      this.release(rt);
      out = dofOut;
    }
    return out;
  }

  _createShadowTarget(size) {
    const gl = this.gl;
    const fb = gl.createFramebuffer();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex, size };
  }
  _destroyShadow(s) {
    const gl = this.gl;
    if (s.fb) gl.deleteFramebuffer(s.fb);
    if (s.tex) gl.deleteTexture(s.tex);
  }

  _renderShadowMap(host, comp, time, meshes, light, env) {
    const gl = this.gl;
    const size = 1024;
    const sm = this._createShadowTarget(size);
    const center = light.target || [comp.width / 2, comp.height / 2, 0];
    let view, proj;
    if (light.type === 'directional') {
      const dir = light.dir;
      const eye = [center[0] - dir[0] * 2800, center[1] - dir[1] * 2800, center[2] - dir[2] * 2800];
      view = mat4LookAt(eye, center, [0, -1, 0]);
      proj = mat4Ortho(-1500, 1500, -1500, 1500, 50, 9000);
    } else {
      const eye = light.pos;
      view = mat4LookAt(eye, center, [0, -1, 0]);
      proj = mat4Perspective(78 * DEG, 1, 30, 9000);
    }
    const mat = mat4Multiply(proj, view);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sm.fb);
    gl.viewport(0, 0, size, size);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const P = this.P.shadow;
    P.use();
    gl.uniformMatrix4fv(P.u('uLightViewProj'), false, mat);
    gl.colorMask(false, false, false, false);
    for (const m of meshes) {
      if (!m.castShadow || m.opacity < 0.25 || !m.mesh.indices.length) continue;
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, m.mesh.positions, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(m.mesh.indices), gl.STATIC_DRAW);
      gl.uniformMatrix4fv(P.u('uModel'), false, m.world);
      gl.drawElements(gl.TRIANGLES, m.mesh.indices.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
      gl.deleteBuffer(vb); gl.deleteBuffer(ib); gl.deleteVertexArray(vao);
    }
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb: sm.fb, tex: sm.tex, mat, size };
  }

  _drawParticles(host, comp, time, env, parts, cam, rt) {
    const gl = this.gl;
    const W = rt.w, H = rt.h;
    this._bind(rt);
    gl.viewport(0, 0, W, H);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    const right = cam.right;
    // 粒子公告板
    const pData = [];
    const pos = (v) => { if (Array.isArray(v) || ArrayBuffer.isView(v)) return [v[0], v[1], v[2] || 0]; return [0, 0, 0]; };
    for (const part of parts) {
      const simT = part.data.localTime;
      const lt = simT;
      for (const p of part.data.particles) {
        if (simT < p.birth || simT > p.birth + p.life) continue;
        const age = clamp((simT - p.birth) / p.life, 0, 1);
        const size = lerp(p.size0, p.size1, age);
        if (size <= 0.01) continue;
        let col = p.colorOverride || [lerp(p.c0[0], p.c1[0], age), lerp(p.c0[1], p.c1[1], age), lerp(p.c0[2], p.c1[2], age)];
        const ca = p.colorOverride ? (p.colorOverride[3] ?? 1) : (p.c0[3] !== undefined && p.c1[3] !== undefined ? lerp(p.c0[3], p.c1[3], age) : 1);
        const op = lerp(p.op0, p.op1, age) * ca;
        if (op <= 0.002) continue;
        const r = Math.min(1, col[0] * 1.35), g = Math.min(1, col[1] * 1.35), b = Math.min(1, col[2] * 1.35);
        const cx = p.pos[0], cy = p.pos[1], cz = p.pos[2] || 0;
        const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]];
        for (const c of corners) pData.push(cx, cy, cz, c[0], c[1], r, g, b, clamp(op, 0, 1), size);
      }
    }
    if (pData.length) {
      const P = this.P.particle;
      P.use();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniformMatrix4fv(P.u('uView'), false, cam.view);
      gl.uniformMatrix4fv(P.u('uProj'), false, cam.proj);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pData), gl.DYNAMIC_DRAW);
      const stride = 10 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 20);
      gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 36);
      gl.drawArrays(gl.TRIANGLES, 0, pData.length / 10);
      gl.bindVertexArray(null);
      gl.deleteBuffer(vb); gl.deleteVertexArray(vao);
    }
    // 拖尾
    const tData = [];
    for (const part of parts) {
      const cfg = part.layer.particles;
      const tr = cfg.trails;
      if (!tr || !tr.enabled) continue;
      const layer = part.layer;
      const ltime = time - (layer.startTime || 0);
      let width = 3, color = [1, 0.9, 0.7, 1], fade = 0.88;
      try {
        width = host.evalProp(tr.width, layer, comp, ltime, env);
        color = host.evalProp(tr.color, layer, comp, ltime, env);
        fade = clamp(host.evalProp(tr.fade, layer, comp, ltime, env), 0, 1);
      } catch (e) { /* ignore */ }
      const half = Math.max(0.1, width / 2);
      for (const p of part.data.particles) {
        if (!p.trail || p.trail.length < 2) continue;
        const pts = p.trail;
        const n = pts.length;
        for (let i = 1; i < n; i++) {
          const p0 = pos(pts[i - 1]), p1 = pos(pts[i]);
          const age = (n - 1 - i);
          const a = Math.pow(fade, age) * (p.op0 ?? 1);
          if (a <= 0.004) continue;
          const ox = right[0] * half, oy = right[1] * half, oz = right[2] * half;
          const c0 = [color[0], color[1], color[2], clamp(a * (color[3] ?? 1), 0, 1)];
          // 三角形 1
          tData.push(p0[0] - ox, p0[1] - oy, p0[2] - oz, -1, ...c0);
          tData.push(p0[0] + ox, p0[1] + oy, p0[2] + oz, 1, ...c0);
          tData.push(p1[0] + ox, p1[1] + oy, p1[2] + oz, 1, ...c0);
          // 三角形 2
          tData.push(p0[0] - ox, p0[1] - oy, p0[2] - oz, -1, ...c0);
          tData.push(p1[0] + ox, p1[1] + oy, p1[2] + oz, 1, ...c0);
          tData.push(p1[0] - ox, p1[1] - oy, p1[2] - oz, -1, ...c0);
        }
      }
    }
    if (tData.length) {
      const P = this.P.trail;
      P.use();
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniformMatrix4fv(P.u('uViewProj'), false, cam.viewProj);
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vb = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vb);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(tData), gl.DYNAMIC_DRAW);
      const stride = 8 * 4;
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, stride, 12);
      gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 16);
      gl.drawArrays(gl.TRIANGLES, 0, tData.length / 8);
      gl.bindVertexArray(null);
      gl.deleteBuffer(vb); gl.deleteVertexArray(vao);
    }
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }
}