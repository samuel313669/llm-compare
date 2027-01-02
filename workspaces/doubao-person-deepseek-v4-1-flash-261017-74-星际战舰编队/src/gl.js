// WebGL2 基础辅助：着色器、网格 VAO、纹理与帧缓冲

export function createProgram(gl, vsSrc, fsSrc, name = 'prog') {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      console.error(`[shader ${name}] compile error:\n${log}\n${src.split('\n').map((l, i) => `${i + 1}: ${l}`).join('\n')}`);
      throw new Error(`Shader compile failed (${name}): ${log}`);
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog);
    console.error(`[program ${name}] link error:\n${log}`);
    throw new Error(`Program link failed (${name}): ${log}`);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  const locs = new Map();
  const obj = {
    name,
    prog,
    use() { gl.useProgram(prog); return obj; },
    loc(n) {
      if (!locs.has(n)) locs.set(n, gl.getUniformLocation(prog, n));
      return locs.get(n);
    },
  };
  return obj;
}

// 体素网格 VAO：24 字节交错顶点
// pos f32x3 (0..11) | normal i8x3 norm (12..14) | color u8x4 norm (15..18) | mat u8 (19) | ao u8 norm (20) | pad(21..23)
export function createVoxelMesh(gl, raw) {
  if (!raw || raw.vcount === 0) return null;
  const n = raw.vcount;
  const stride = 24;
  const buf = new ArrayBuffer(n * stride);
  const dv = new DataView(buf);
  const pos = raw.pos, nor = raw.nor, col = raw.col, mat = raw.mat, ao = raw.ao;
  for (let i = 0; i < n; i++) {
    const o = i * stride;
    dv.setFloat32(o, pos[i * 3], true);
    dv.setFloat32(o + 4, pos[i * 3 + 1], true);
    dv.setFloat32(o + 8, pos[i * 3 + 2], true);
    dv.setInt8(o + 12, nor[i * 3]);
    dv.setInt8(o + 13, nor[i * 3 + 1]);
    dv.setInt8(o + 14, nor[i * 3 + 2]);
    dv.setUint8(o + 15, col[i * 4]);
    dv.setUint8(o + 16, col[i * 4 + 1]);
    dv.setUint8(o + 17, col[i * 4 + 2]);
    dv.setUint8(o + 18, col[i * 4 + 3]);
    dv.setUint8(o + 19, mat[i]);
    dv.setUint8(o + 20, ao[i]);
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.BYTE, true, stride, 12);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, stride, 15);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, false, stride, 19);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 1, gl.UNSIGNED_BYTE, true, stride, 20);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(raw.idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, vbo, ibo, count: raw.idx.length, vertexCount: n };
}

// 简单索引网格：用于特效几何体（位置/法线/uv/可选切线）
export function createSimpleMesh(gl, { pos, nor, uv, indices, attrs = ['pos', 'uv'] }) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
  let loc = 0, strideFloats = 0;
  const spec = [];
  for (const a of attrs) {
    const size = a === 'pos' || a === 'nor' ? 3 : 2;
    spec.push([loc, size]);
    strideFloats += size;
    loc++;
  }
  let offset = 0;
  for (const [l, size] of spec) {
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, size, gl.FLOAT, false, strideFloats * 4, offset * 4);
    offset += size;
  }
  const ibo = gl.createBuffer();
  if (indices) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
  }
  gl.bindVertexArray(null);
  return { vao, vbo, ibo, count: indices ? indices.length : pos.length / strideFloats };
}

export function createFullscreenVAO(gl) {
  const vao = gl.createVertexArray();
  return vao;
}

export function createTexture2D(gl, w, h, opts = {}) {
  const {
    internalFormat = gl.RGBA16F,
    format = gl.RGBA,
    type = gl.HALF_FLOAT,
    filter = gl.LINEAR,
    wrap = gl.CLAMP_TO_EDGE,
    data = null,
  } = opts;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return tex;
}

export function createFBO(gl, tex) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    console.error('FBO incomplete:', status);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return fbo;
}

// 上传 RGBA8 图像/纹理数据
export function createRGBA8Texture(gl, w, h, data, filter = gl.LINEAR) {
  return createTexture2D(gl, w, h, {
    internalFormat: gl.RGBA8,
    format: gl.RGBA,
    type: gl.UNSIGNED_BYTE,
    filter,
    data,
  });
}