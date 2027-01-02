(function (global) {
  'use strict';

  var App = global.FluidApp = global.FluidApp || {};

  function clearGLErrors(gl) {
    while (gl.getError() !== gl.NO_ERROR) {
      // Drain pre-existing errors before capability probing
    }
  }

  function supportRenderTextureFormat(gl, internalFormat, format, type, filter) {
    clearGLErrors(gl);
    var texture = gl.createTexture();
    if (!texture) return false;

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter || gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter || gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
    } catch (e) {
      gl.deleteTexture(texture);
      return false;
    }

    var err = gl.getError();
    if (err !== gl.NO_ERROR) {
      gl.deleteTexture(texture);
      return false;
    }

    var fbo = gl.createFramebuffer();
    if (!fbo) {
      gl.deleteTexture(texture);
      return false;
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);

    var status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(texture);
    clearGLErrors(gl);

    return status === gl.FRAMEBUFFER_COMPLETE;
  }

  function getSupportedFormat(gl, internalFormat, format, type, testLinear) {
    if (!supportRenderTextureFormat(gl, internalFormat, format, type, testLinear ? gl.LINEAR : gl.NEAREST)) {
      if (gl.RGBA16F && internalFormat === gl.R16F) {
        return getSupportedFormat(gl, gl.RG16F, gl.RG, type, testLinear);
      }
      if (gl.RGBA16F && internalFormat === gl.RG16F) {
        return getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, type, testLinear);
      }
      if (gl.RGBA32F && internalFormat === gl.R32F) {
        return getSupportedFormat(gl, gl.RG32F, gl.RG, type, testLinear);
      }
      if (gl.RGBA32F && internalFormat === gl.RG32F) {
        return getSupportedFormat(gl, gl.RGBA32F, gl.RGBA, type, testLinear);
      }
      return null;
    }
    return {
      internalFormat: internalFormat,
      format: format
    };
  }

  function getWebGLContext(canvas, options) {
    var opts = options || {};
    var overrides = App.getQueryOverrides ? App.getQueryOverrides() : {};
    var forceWebGL1 = opts.forceWebGL1 || overrides.backend === 'webgl1';
    var forceUByte = opts.forceUByte || overrides.format === 'ubyte';
    var forceNoLinear = opts.forceNoLinear || overrides.noLinear === true;

    var params = {
      alpha: false,
      depth: false,
      stencil: false,
      antialias: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    };

    var gl = null;
    var isWebGL2 = false;

    if (!forceWebGL1) {
      gl = canvas.getContext('webgl2', params);
      isWebGL2 = !!gl;
    }

    if (!gl) {
      gl = canvas.getContext('webgl', params) || canvas.getContext('experimental-webgl', params);
      isWebGL2 = false;
    }

    if (!gl) {
      return null;
    }

    var formatRGBA = null;
    var formatRG = null;
    var formatR = null;
    var texType = gl.UNSIGNED_BYTE;
    var supportLinearFiltering = false;
    var usePackedUByte = false;
    var backendLabel = 'Unknown';
    var extensionsFound = [];

    if (!forceUByte) {
      if (isWebGL2) {
        var colorFloatExt = gl.getExtension('EXT_color_buffer_float');
        var colorHalfExt = gl.getExtension('EXT_color_buffer_half_float');
        var floatLinearExt = gl.getExtension('OES_texture_float_linear');
        if (colorFloatExt) extensionsFound.push('EXT_color_buffer_float');
        if (colorHalfExt) extensionsFound.push('EXT_color_buffer_half_float');
        if (floatLinearExt) extensionsFound.push('OES_texture_float_linear');

        // Prefer HALF_FLOAT (RGBA16F / RG16F / R16F) — fast, compact, and linearly filterable on WebGL2
        if (colorFloatExt || colorHalfExt) {
          var halfFloatType = gl.HALF_FLOAT;
          var linearCandidate = !forceNoLinear;
          formatRGBA = getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, halfFloatType, linearCandidate);
          if (formatRGBA) {
            formatRG = getSupportedFormat(gl, gl.RG16F, gl.RG, halfFloatType, linearCandidate) || formatRGBA;
            formatR = getSupportedFormat(gl, gl.R16F, gl.RED, halfFloatType, linearCandidate) || formatRG;
            texType = halfFloatType;
            supportLinearFiltering = linearCandidate;
            backendLabel = 'WebGL2 RGBA16F';
          } else if (!forceNoLinear) {
            // Retry half float without linear filtering (manual bilerp in GLSL)
            formatRGBA = getSupportedFormat(gl, gl.RGBA16F, gl.RGBA, halfFloatType, false);
            if (formatRGBA) {
              formatRG = getSupportedFormat(gl, gl.RG16F, gl.RG, halfFloatType, false) || formatRGBA;
              formatR = getSupportedFormat(gl, gl.R16F, gl.RED, halfFloatType, false) || formatRG;
              texType = halfFloatType;
              supportLinearFiltering = false;
              backendLabel = 'WebGL2 RGBA16F (Nearest+Bilerp)';
            }
          }
        }

        // Secondary WebGL2 fallback: 32-bit float
        if (!formatRGBA && colorFloatExt) {
          var canLinear32 = !!floatLinearExt && !forceNoLinear;
          formatRGBA = getSupportedFormat(gl, gl.RGBA32F, gl.RGBA, gl.FLOAT, canLinear32);
          if (formatRGBA) {
            formatRG = getSupportedFormat(gl, gl.RG32F, gl.RG, gl.FLOAT, canLinear32) || formatRGBA;
            formatR = getSupportedFormat(gl, gl.R32F, gl.RED, gl.FLOAT, canLinear32) || formatRG;
            texType = gl.FLOAT;
            supportLinearFiltering = canLinear32;
            backendLabel = canLinear32 ? 'WebGL2 RGBA32F' : 'WebGL2 RGBA32F (Nearest+Bilerp)';
          } else if (canLinear32) {
            formatRGBA = getSupportedFormat(gl, gl.RGBA32F, gl.RGBA, gl.FLOAT, false);
            if (formatRGBA) {
              formatRG = getSupportedFormat(gl, gl.RG32F, gl.RG, gl.FLOAT, false) || formatRGBA;
              formatR = getSupportedFormat(gl, gl.R32F, gl.RED, gl.FLOAT, false) || formatRG;
              texType = gl.FLOAT;
              supportLinearFiltering = false;
              backendLabel = 'WebGL2 RGBA32F (Nearest+Bilerp)';
            }
          }
        }
      } else {
        // WebGL1 fallback path: OES_texture_half_float -> OES_texture_float -> UNSIGNED_BYTE packed
        var halfFloatExt = gl.getExtension('OES_texture_half_float');
        var halfFloatLinearExt = gl.getExtension('OES_texture_half_float_linear');
        var colorHalfExt1 = gl.getExtension('EXT_color_buffer_half_float');
        var floatExt = gl.getExtension('OES_texture_float');
        var floatLinearExt1 = gl.getExtension('OES_texture_float_linear');
        var colorFloatExt1 = gl.getExtension('WEBGL_color_buffer_float');

        if (halfFloatExt) extensionsFound.push('OES_texture_half_float');
        if (halfFloatLinearExt) extensionsFound.push('OES_texture_half_float_linear');
        if (colorHalfExt1) extensionsFound.push('EXT_color_buffer_half_float');
        if (floatExt) extensionsFound.push('OES_texture_float');
        if (floatLinearExt1) extensionsFound.push('OES_texture_float_linear');
        if (colorFloatExt1) extensionsFound.push('WEBGL_color_buffer_float');

        if (halfFloatExt) {
          var hType = halfFloatExt.HALF_FLOAT_OES;
          var hLinear = !!halfFloatLinearExt && !forceNoLinear;
          if (supportRenderTextureFormat(gl, gl.RGBA, gl.RGBA, hType, hLinear ? gl.LINEAR : gl.NEAREST)) {
            formatRGBA = { internalFormat: gl.RGBA, format: gl.RGBA };
            formatRG = formatRGBA;
            formatR = formatRGBA;
            texType = hType;
            supportLinearFiltering = hLinear;
            backendLabel = hLinear ? 'WebGL1 HalfFloat' : 'WebGL1 HalfFloat (Nearest+Bilerp)';
          } else if (supportRenderTextureFormat(gl, gl.RGBA, gl.RGBA, hType, gl.NEAREST)) {
            formatRGBA = { internalFormat: gl.RGBA, format: gl.RGBA };
            formatRG = formatRGBA;
            formatR = formatRGBA;
            texType = hType;
            supportLinearFiltering = false;
            backendLabel = 'WebGL1 HalfFloat (Nearest+Bilerp)';
          }
        }

        if (!formatRGBA && floatExt) {
          var fLinear = !!floatLinearExt1 && !forceNoLinear;
          if (supportRenderTextureFormat(gl, gl.RGBA, gl.RGBA, gl.FLOAT, fLinear ? gl.LINEAR : gl.NEAREST)) {
            formatRGBA = { internalFormat: gl.RGBA, format: gl.RGBA };
            formatRG = formatRGBA;
            formatR = formatRGBA;
            texType = gl.FLOAT;
            supportLinearFiltering = fLinear;
            backendLabel = fLinear ? 'WebGL1 Float' : 'WebGL1 Float (Nearest+Bilerp)';
          } else if (supportRenderTextureFormat(gl, gl.RGBA, gl.RGBA, gl.FLOAT, gl.NEAREST)) {
            formatRGBA = { internalFormat: gl.RGBA, format: gl.RGBA };
            formatRG = formatRGBA;
            formatR = formatRGBA;
            texType = gl.FLOAT;
            supportLinearFiltering = false;
            backendLabel = 'WebGL1 Float (Nearest+Bilerp)';
          }
        }
      }
    }

    // Ultimate compatibility fallback: packed signed fields in RGBA UNSIGNED_BYTE.
    // Never crashes or produces black screens even when float FBOs are unsupported.
    if (!formatRGBA) {
      formatRGBA = { internalFormat: gl.RGBA, format: gl.RGBA };
      formatRG = formatRGBA;
      formatR = formatRGBA;
      texType = gl.UNSIGNED_BYTE;
      supportLinearFiltering = !forceNoLinear;
      usePackedUByte = true;
      backendLabel = (isWebGL2 ? 'WebGL2' : 'WebGL1') + ' UByte-Packed';
    }

    // Clamp max texture size info so mobile devices never allocate oversized FBOs
    var maxTexSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;

    return {
      gl: gl,
      ext: {
        isWebGL2: isWebGL2,
        formatRGBA: formatRGBA,
        formatRG: formatRG,
        formatR: formatR,
        texType: texType,
        supportLinearFiltering: supportLinearFiltering,
        usePackedUByte: usePackedUByte,
        backendLabel: backendLabel,
        maxTextureSize: maxTexSize,
        extensions: extensionsFound,
        forced: {
          backend: forceWebGL1 ? 'webgl1' : null,
          format: forceUByte ? 'ubyte' : null,
          noLinear: forceNoLinear
        }
      }
    };
  }

  function compileShader(gl, type, source, label) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);

    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
      gl.deleteShader(shader);
      throw new Error('Shader compile failed (' + (label || type) + '): ' + log);
    }
    return shader;
  }

  function createProgram(gl, vertexShader, fragmentShader, label) {
    var program = gl.createProgram();
    gl.attachShader(program, vertexShader);
    gl.attachShader(program, fragmentShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      var log = gl.getProgramInfoLog(program) || 'Unknown program link error';
      gl.deleteProgram(program);
      throw new Error('Program link failed (' + (label || 'program') + '): ' + log);
    }

    var uniforms = {};
    var uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < uniformCount; i++) {
      var info = gl.getActiveUniform(program, i);
      if (info && info.name) {
        uniforms[info.name] = gl.getUniformLocation(program, info.name);
      }
    }

    var attribPos = gl.getAttribLocation(program, 'aPosition');

    return {
      program: program,
      uniforms: uniforms,
      attribPos: attribPos,
      label: label || 'program',
      bind: function () {
        gl.useProgram(program);
      }
    };
  }

  function createQuad(gl) {
    var vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]),
      gl.STATIC_DRAW
    );

    var ebo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    gl.bufferData(
      gl.ELEMENT_ARRAY_BUFFER,
      new Uint16Array([0, 1, 2, 0, 2, 3]),
      gl.STATIC_DRAW
    );

    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);

    return {
      vbo: vbo,
      ebo: ebo,
      bind: function () {
        gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(0);
      },
      blit: function (targetFBO) {
        if (targetFBO == null) {
          gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        } else {
          gl.viewport(0, 0, targetFBO.width, targetFBO.height);
          gl.bindFramebuffer(gl.FRAMEBUFFER, targetFBO.fbo);
        }
        gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
      }
    };
  }

  function createFBO(gl, w, h, internalFormat, format, type, param) {
    gl.activeTexture(gl.TEXTURE0);
    var texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);

    var fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    var status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('Framebuffer incomplete: status=0x' + status.toString(16) + ' (' + w + 'x' + h + ')');
    }

    var texelSizeX = 1.0 / w;
    var texelSizeY = 1.0 / h;

    return {
      texture: texture,
      fbo: fbo,
      width: w,
      height: h,
      texelSizeX: texelSizeX,
      texelSizeY: texelSizeY,
      internalFormat: internalFormat,
      format: format,
      type: type,
      filter: param,
      attach: function (id) {
        gl.activeTexture(gl.TEXTURE0 + id);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        return id;
      },
      dispose: function () {
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(texture);
      }
    };
  }

  function createDoubleFBO(gl, w, h, internalFormat, format, type, param) {
    var fbo1 = createFBO(gl, w, h, internalFormat, format, type, param);
    var fbo2 = createFBO(gl, w, h, internalFormat, format, type, param);

    return {
      width: w,
      height: h,
      texelSizeX: fbo1.texelSizeX,
      texelSizeY: fbo1.texelSizeY,
      get read() { return fbo1; },
      set read(v) { fbo1 = v; },
      get write() { return fbo2; },
      set write(v) { fbo2 = v; },
      swap: function () {
        var temp = fbo1;
        fbo1 = fbo2;
        fbo2 = temp;
      },
      dispose: function () {
        fbo1.dispose();
        fbo2.dispose();
      }
    };
  }

  function getResolution(gl, resolution) {
    var w = Math.max(1, gl.drawingBufferWidth || gl.canvas.width || 1280);
    var h = Math.max(1, gl.drawingBufferHeight || gl.canvas.height || 720);
    var aspectRatio = w / h;
    if (aspectRatio < 1) {
      aspectRatio = 1.0 / aspectRatio;
    }

    var maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
    var min = Math.round(resolution);
    var max = Math.min(Math.round(resolution * aspectRatio), maxTex);

    if (w > h) {
      return { width: Math.min(max, maxTex), height: Math.min(min, maxTex) };
    }
    return { width: Math.min(min, maxTex), height: Math.min(max, maxTex) };
  }

  function resizeCanvas(canvas, maxDpr) {
    var dpr = Math.min(global.devicePixelRatio || 1, maxDpr || 2);
    var displayW = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    var displayH = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== displayW || canvas.height !== displayH) {
      canvas.width = displayW;
      canvas.height = displayH;
      return true;
    }
    return false;
  }

  App.GL = {
    getWebGLContext: getWebGLContext,
    supportRenderTextureFormat: supportRenderTextureFormat,
    compileShader: compileShader,
    createProgram: createProgram,
    createQuad: createQuad,
    createFBO: createFBO,
    createDoubleFBO: createDoubleFBO,
    getResolution: getResolution,
    resizeCanvas: resizeCanvas
  };
})(window);
