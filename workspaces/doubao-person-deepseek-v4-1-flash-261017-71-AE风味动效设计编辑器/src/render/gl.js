// WebGL2 底层封装：上下文、着色器程序、渲染目标池、全屏通道与动态缓冲

export function createGL(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: true, antialias: false, depth: false, stencil: false,
    premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance'
  });
  if (!gl) throw new Error('当前浏览器不支持 WebGL 2');
  return gl;
}

export function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh);
    gl.deleteShader(sh);
    throw new Error('着色器编译失败: ' + log + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n'));
  }
  return sh;
}

export function createProgram(gl, vsSrc, fsSrc, name = '') {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs); gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    gl.deleteProgram(prog);
    throw new Error('着色器链接失败(' + name + '): ' + log);
  }
  const uniforms = new Map();
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(prog, i);
    if (!info) continue;
    const base = info.name.replace(/\[0\]$/, '');
    uniforms.set(base, gl.getUniformLocation(prog, info.name));
  }
  return { prog, uniforms, name };
}

// 渲染目标（颜色纹理 + FBO）
export class RenderTargetPool {
  constructor(renderer) {
    this.r = renderer;
    this.gl = renderer.gl;
    this.free = new Map(); // key -> [rt]
    this.inUse = new Set();
    this.allocated = 0;
  }
  _key(w, h, depth) { return `${w}x${h}${depth ? ':d' : ''}`; }
  _create(w, h, depth) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let depthTex = null;
    if (depth) {
      depthTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, depthTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const rt = { tex, fbo, depthTex, w, h, depth: !!depth, _pool: this };
    this.allocated++;
    return rt;
  }
  acquire(w, h, depth = false) {
    w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
    const key = this._key(w, h, depth);
    const list = this.free.get(key);
    const rt = list && list.length ? list.pop() : this._create(w, h, depth);
    this.inUse.add(rt);
    return rt;
  }
  release(rt) {
    if (!rt || !this.inUse.has(rt)) return;
    this.inUse.delete(rt);
    const key = this._key(rt.w, rt.h, rt.depth);
    let list = this.free.get(key);
    if (!list) { list = []; this.free.set(key, list); }
    list.push(rt);
  }
  releaseAll() {
    for (const rt of [...this.inUse]) this.release(rt);
  }
}

// 独立深度阴影图（只含深度纹理）
export class ShadowMapPool {
  constructor(renderer) { this.r = renderer; this.gl = renderer.gl; this.free = []; this.inUse = new Set(); }
  _create(size) {
    const gl = this.gl;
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
    return { tex, fbo, size, isShadow: true };
  }
  acquire(size = 1536) {
    let sm = this.free.pop();
    if (!sm) sm = this._create(size);
    this.inUse.add(sm);
    return sm;
  }
  release(sm) { if (sm && this.inUse.delete(sm)) this.free.push(sm); }
  releaseAll() { for (const sm of [...this.inUse]) this.release(sm); }
}