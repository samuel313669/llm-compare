/**
 * WebGL2 context initialization, GLSL 300 es program compiler, and
 * resolution-independent offscreen framebuffer manager (supports up to 3840x2160 4K).
 */

export function createGLContext(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false, // Handled cleanly via offscreen FBO + custom post-pass
    depth: true,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true // Essential for deterministic videoExport frame capture
  });
  if (!gl) {
    throw new Error('WebGL2 is required to view this artwork.');
  }
  return gl;
}

export function compileShader(gl, type, source, label = 'shader') {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`[GLSL Compile Error - ${label}]: ${log}`);
  }
  return shader;
}

export function createProgram(gl, vsSource, fsSource, label = 'program') {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource, `${label}:VS`);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource, `${label}:FS`);
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error(`[GLSL Link Error - ${label}]: ${log}`);
  }

  // Cache active uniform and attribute locations
  const uniforms = {};
  const numUniforms = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < numUniforms; i++) {
    const info = gl.getActiveUniform(program, i);
    if (!info) continue;
    const cleanName = info.name.replace(/\[0\]$/, '');
    uniforms[cleanName] = gl.getUniformLocation(program, cleanName);
  }

  const attribs = {};
  const numAttribs = gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < numAttribs; i++) {
    const info = gl.getActiveAttrib(program, i);
    if (!info) continue;
    attribs[info.name] = gl.getAttribLocation(program, info.name);
  }

  return { program, uniforms, attribs };
}

/**
 * Manages primary RGBA8 + Depth24 scene FBO and quarter-res bloom FBO.
 * Uses universally supported RGBA8 + DEPTH_COMPONENT24 so both hardware GPUs
 * and headless SwiftShader rasterizers run at 100% reliability up to 3840x2160.
 */
export class FramebufferManager {
  constructor(gl) {
    this.gl = gl;
    this.width = 0;
    this.height = 0;
    this.sceneFbo = null;
    this.sceneColorTex = null;
    this.sceneDepthRb = null;

    this.bloomFbo = null;
    this.bloomTex = null;
    this.bloomWidth = 0;
    this.bloomHeight = 0;
  }

  resize(width, height) {
    const w = Math.max(16, Math.min(3840, Math.floor(width)));
    const h = Math.max(16, Math.min(2160, Math.floor(height)));
    if (w === this.width && h === this.height && this.sceneFbo) {
      return;
    }
    this.dispose();
    const gl = this.gl;
    this.width = w;
    this.height = h;

    // 1. Primary Scene FBO
    this.sceneColorTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sceneColorTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.sceneDepthRb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.sceneDepthRb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);

    this.sceneFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sceneColorTex, 0);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.sceneDepthRb);

    // 2. Quarter-resolution highlight bloom FBO
    this.bloomWidth = Math.max(8, Math.floor(w * 0.25));
    this.bloomHeight = Math.max(8, Math.floor(h * 0.25));
    this.bloomTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.bloomTex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      this.bloomWidth,
      this.bloomHeight,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.bloomFbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bloomFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bloomTex, 0);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
  }

  dispose() {
    const gl = this.gl;
    if (this.sceneFbo) gl.deleteFramebuffer(this.sceneFbo);
    if (this.sceneColorTex) gl.deleteTexture(this.sceneColorTex);
    if (this.sceneDepthRb) gl.deleteRenderbuffer(this.sceneDepthRb);
    if (this.bloomFbo) gl.deleteFramebuffer(this.bloomFbo);
    if (this.bloomTex) gl.deleteTexture(this.bloomTex);
    this.sceneFbo = null;
    this.bloomFbo = null;
  }
}
