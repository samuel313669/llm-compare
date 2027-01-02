'use strict';

const constantsApi = typeof require === 'function' ? require('./constants.js') : window.GargantuaConstants;
const cameraApi = typeof require === 'function' ? require('./camera.js') : window.GargantuaCamera;

function compileShader(gl, type, source, label) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) || 'unknown compile error';
    gl.deleteShader(shader);
    throw new Error((label || 'shader') + ' compile failed: ' + log);
  }
  return shader;
}

function linkProgram(gl, vsSource, fsSource) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSource, 'vertex');
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSource, 'fragment');
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, 'aPos');
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) || 'unknown link error';
    gl.deleteProgram(program);
    throw new Error('program link failed: ' + log);
  }
  return program;
}

function createRenderer(canvas, shaders) {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  }) || canvas.getContext('experimental-webgl');

  if (!gl) {
    throw new Error('WebGL unavailable');
  }

  const program = linkProgram(gl, shaders.VERTEX_SHADER, shaders.FRAGMENT_SHADER);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const attrib = gl.getAttribLocation(program, 'aPos');
  const uniforms = {
    resolution: gl.getUniformLocation(program, 'uResolution'),
    time: gl.getUniformLocation(program, 'uTime'),
    camPos: gl.getUniformLocation(program, 'uCamPos'),
    camBasis: gl.getUniformLocation(program, 'uCamBasis'),
    tanHalfFov: gl.getUniformLocation(program, 'uTanHalfFov'),
    mass: gl.getUniformLocation(program, 'uMass'),
    spin: gl.getUniformLocation(program, 'uSpin'),
    exposure: gl.getUniformLocation(program, 'uExposure'),
    bloom: gl.getUniformLocation(program, 'uBloom'),
    scheme: gl.getUniformLocation(program, 'uScheme')
  };

  const view = {
    cssWidth: 1,
    cssHeight: 1,
    dpr: 1,
    pixelW: 1,
    pixelH: 1
  };

  function resize(cssWidth, cssHeight, devicePixelRatio) {
    const size = constantsApi.computeBackingStoreSize(cssWidth, cssHeight, devicePixelRatio);
    view.cssWidth = size.cssWidth;
    view.cssHeight = size.cssHeight;
    view.dpr = size.dpr;
    view.pixelW = size.pixelW;
    view.pixelH = size.pixelH;
    canvas.width = size.pixelW;
    canvas.height = size.pixelH;
    canvas.style.width = size.cssWidth + 'px';
    canvas.style.height = size.cssHeight + 'px';
    gl.viewport(0, 0, size.pixelW, size.pixelH);
    return size;
  }

  function draw(state) {
    const basis = cameraApi.cameraBasis(state.camera);
    const pos = basis.position;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(attrib);
    gl.vertexAttribPointer(attrib, 2, gl.FLOAT, false, 0, 0);
    if (uniforms.resolution) gl.uniform2f(uniforms.resolution, view.pixelW, view.pixelH);
    if (uniforms.time) gl.uniform1f(uniforms.time, state.time || 0);
    if (uniforms.camPos) gl.uniform3f(uniforms.camPos, pos.x, pos.y, pos.z);
    if (uniforms.camBasis) {
      gl.uniformMatrix3fv(uniforms.camBasis, false, new Float32Array([
        basis.right.x, basis.right.y, basis.right.z,
        basis.up.x, basis.up.y, basis.up.z,
        basis.forward.x, basis.forward.y, basis.forward.z
      ]));
    }
    if (uniforms.tanHalfFov) {
      gl.uniform1f(uniforms.tanHalfFov, Math.tan((constantsApi.CONSTANTS.FOV_DEG * Math.PI) / 360));
    }
    if (uniforms.mass) gl.uniform1f(uniforms.mass, state.mass);
    if (uniforms.spin) gl.uniform1f(uniforms.spin, state.spin);
    if (uniforms.exposure) gl.uniform1f(uniforms.exposure, state.exposure);
    if (uniforms.bloom) gl.uniform1f(uniforms.bloom, state.bloom);
    if (uniforms.scheme) gl.uniform1f(uniforms.scheme, state.scheme);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function readPixels() {
    const pixels = new Uint8Array(view.pixelW * view.pixelH * 4);
    gl.readPixels(0, 0, view.pixelW, view.pixelH, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  }

  return {
    gl,
    program,
    view,
    resize,
    draw,
    readPixels,
    getCompileLog: function () {
      return {
        vertex: '',
        fragment: '',
        program: ''
      };
    }
  };
}

const api = {
  compileShader,
  linkProgram,
  createRenderer
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
}

if (typeof window !== 'undefined') {
  window.GargantuaRenderer = api;
}
