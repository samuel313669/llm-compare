(function (global) {
  'use strict';

  var App = global.FluidApp = global.FluidApp || {};

  var DEFAULT_PACK_CONSTANTS = {
    ZERO: 128.0 / 255.0,
    VEL_MAX: 80.0,
    DIV_MAX: 80.0,
    CURL_MAX: 100.0,
    PRESSURE_MAX: 120.0
  };

  function copyProps(target, source) {
    if (!source) return target;
    for (var key in source) {
      if (Object.prototype.hasOwnProperty.call(source, key)) {
        target[key] = source[key];
      }
    }
    return target;
  }

  function clamp(val, minVal, maxVal) {
    if (val < minVal) return minVal;
    if (val > maxVal) return maxVal;
    return val;
  }

  function finiteOr(val, fallback) {
    return typeof val === 'number' && isFinite(val) ? val : fallback;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function inspectUniformTypes(gl, progObj) {
    var types = {};
    var count = gl.getProgramParameter(progObj.program, gl.ACTIVE_UNIFORMS);
    for (var i = 0; i < count; i++) {
      var info = gl.getActiveUniform(progObj.program, i);
      if (info && info.name) {
        types[info.name] = info.type;
      }
    }
    progObj.uniformTypes = types;
    return progObj;
  }

  function formatTimestamp() {
    var d = new Date();
    return (
      d.getFullYear() +
      pad2(d.getMonth() + 1) +
      pad2(d.getDate()) +
      '-' +
      pad2(d.getHours()) +
      pad2(d.getMinutes()) +
      pad2(d.getSeconds())
    );
  }

  function disposeFBO(fbo) {
    if (fbo && typeof fbo.dispose === 'function') {
      fbo.dispose();
    }
  }

  class FluidEngine {
    constructor(canvas, initialOptions) {
      this.canvas = canvas;
      this.options = copyProps({}, initialOptions);
      this.params = copyProps({}, App.Defaults);

      if (this.options.params) {
        copyProps(this.params, this.options.params);
      }
      if (this.options.presetId) {
        this.params.presetId = this.options.presetId;
      }

      this.preset = App.getPreset(this.params.presetId);
      this.params.presetId = this.preset.id;
      this.params.bloomIntensity = finiteOr(this.preset.bloomIntensity, this.params.bloomIntensity);
      this.params.bloomThreshold = finiteOr(this.preset.bloomThreshold, this.params.bloomThreshold);

      this.ready = false;
      this.contextLost = false;
      this.initError = null;
      this.stepCount = 0;
      this.simTime = 0;

      this.gl = null;
      this.ext = null;
      this.packConstants = DEFAULT_PACK_CONSTANTS;
      this.quad = null;
      this.baseVertexShader = null;
      this.programs = {};

      this.dye = null;
      this.velocity = null;
      this.divergence = null;
      this.curl = null;
      this.pressure = null;
      this.bloom = null;
      this.bloomFramebuffers = [];

      this._diagSize = 64;
      this._diagFBO = null;
      this._diagBuffer = null;

      this._lastCanvasW = 0;
      this._lastCanvasH = 0;
      this._disposed = false;

      this._onContextLost = this.handleContextLost.bind(this);
      this._onContextRestored = this.handleContextRestored.bind(this);

      if (!this.canvas || !App.GL) {
        this.initError = 'Canvas or FluidApp.GL unavailable';
        return;
      }

      App.GL.resizeCanvas(this.canvas, 2);

      var ctx = App.GL.getWebGLContext(this.canvas, this.options);
      if (!ctx || !ctx.gl) {
        this.initError = 'WebGL context could not be created';
        return;
      }

      this.gl = ctx.gl;
      this.ext = ctx.ext;

      this.canvas.addEventListener('webglcontextlost', this._onContextLost, false);
      this.canvas.addEventListener('webglcontextrestored', this._onContextRestored, false);

      this._initPipeline();
    }

    _initPipeline() {
      var gl = this.gl;
      if (!gl || this._disposed) return false;

      try {
        if (!App.Shaders || typeof App.Shaders.createSources !== 'function') {
          throw new Error('FluidApp.Shaders.createSources is not available');
        }

        this.packConstants = copyProps(
          copyProps({}, DEFAULT_PACK_CONSTANTS),
          App.Shaders.PACK_CONSTANTS
        );

        var sources = App.Shaders.createSources(this.ext);

        this.quad = App.GL.createQuad(gl);
        this.baseVertexShader = App.GL.compileShader(
          gl,
          gl.VERTEX_SHADER,
          sources.baseVertexShader,
          'baseVertexShader'
        );

        this.programs = {};
        var fragNames = [
          ['clear', 'clearShader'],
          ['color', 'colorShader'],
          ['splat', 'splatShader'],
          ['curl', 'curlShader'],
          ['vorticity', 'vorticityShader'],
          ['divergence', 'divergenceShader'],
          ['pressure', 'pressureShader'],
          ['gradientSubtract', 'gradientSubtractShader'],
          ['advection', 'advectionShader'],
          ['bloomPrefilter', 'bloomPrefilterShader'],
          ['bloomBlur', 'bloomBlurShader'],
          ['bloomFinal', 'bloomFinalShader'],
          ['display', 'displayShader'],
          ['diagPack', 'diagPackShader']
        ];

        for (var i = 0; i < fragNames.length; i++) {
          var key = fragNames[i][0];
          var srcKey = fragNames[i][1];
          var fragSource = sources[srcKey];
          if (!fragSource) {
            throw new Error('Missing shader source: ' + srcKey);
          }
          var fragShader = App.GL.compileShader(gl, gl.FRAGMENT_SHADER, fragSource, srcKey);
          var prog = App.GL.createProgram(gl, this.baseVertexShader, fragShader, key);
          inspectUniformTypes(gl, prog);
          gl.deleteShader(fragShader);
          this.programs[key] = prog;
        }

        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);

        this._initFramebuffers(false);

        this._lastCanvasW = this.canvas.width;
        this._lastCanvasH = this.canvas.height;
        this.ready = true;
        this.initError = null;
        return true;
      } catch (err) {
        this.ready = false;
        this.initError = err && err.message ? err.message : String(err);
        if (global.console && typeof global.console.error === 'function') {
          global.console.error('FluidEngine initialization failed:', err);
        }
        this._releaseGLResources();
        return false;
      }
    }

    _setScalar(prog, name, val) {
      var loc = prog.uniforms[name];
      if (loc === undefined || loc === null) return;
      var t = prog.uniformTypes[name];
      var gl = this.gl;
      if (t === gl.INT || t === gl.BOOL || t === gl.SAMPLER_2D) {
        gl.uniform1i(loc, Math.round(val));
      } else {
        gl.uniform1f(loc, val);
      }
    }

    _bindQuadForProgram(prog) {
      var gl = this.gl;
      if (prog && prog.attribPos > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.quad.vbo);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.quad.ebo);
        gl.vertexAttribPointer(prog.attribPos, 2, gl.FLOAT, false, 0, 0);
        gl.enableVertexAttribArray(prog.attribPos);
      } else {
        this.quad.bind();
      }
    }

    _clearTarget(targetFBO, isSigned) {
      var gl = this.gl;
      var zero = isSigned && this.ext.usePackedUByte ? this.packConstants.ZERO : 0.0;
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetFBO.fbo);
      gl.viewport(0, 0, targetFBO.width, targetFBO.height);
      gl.clearColor(zero, zero, zero, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    _copyTexture(sourceFBO, destFBO, isSigned) {
      var gl = this.gl;
      var prog = this.programs.clear;
      gl.disable(gl.BLEND);
      prog.bind();
      this._bindQuadForProgram(prog);
      gl.uniform1i(prog.uniforms.uTexture, sourceFBO.attach(0));
      gl.uniform1f(prog.uniforms.value, 1.0);
      this._setScalar(prog, 'uIsSigned', isSigned ? 1 : 0);
      this.quad.blit(destFBO);
    }

    _getTargetDyeResolution() {
      var res = Math.max(64, Math.round(finiteOr(this.params.dyeResolution, 1024)));
      if (this.ext.usePackedUByte && this.ext.maxTextureSize <= 2048) {
        res = Math.min(res, 768);
      }
      return App.GL.getResolution(this.gl, res);
    }

    _initFramebuffers(preserveExisting) {
      var gl = this.gl;
      var ext = this.ext;
      var simRes = App.GL.getResolution(gl, Math.max(32, Math.round(finiteOr(this.params.simResolution, 192))));
      var dyeRes = this._getTargetDyeResolution();
      var bloomRes = App.GL.getResolution(gl, Math.max(32, Math.round(finiteOr(this.params.bloomResolution, 256))));

      var texType = ext.texType;
      var rgba = ext.formatRGBA;
      var rg = ext.formatRG;
      var r = ext.formatR;
      var linearFilter = ext.supportLinearFiltering ? gl.LINEAR : gl.NEAREST;

      var prevDye = this.dye;
      var prevVelocity = this.velocity;
      var prevPressure = this.pressure;
      var prevDivergence = this.divergence;
      var prevCurl = this.curl;

      var needSim =
        !prevVelocity ||
        prevVelocity.width !== simRes.width ||
        prevVelocity.height !== simRes.height;
      var needDye =
        !prevDye ||
        prevDye.width !== dyeRes.width ||
        prevDye.height !== dyeRes.height;

      if (needDye) {
        var newDye = App.GL.createDoubleFBO(
          gl,
          dyeRes.width,
          dyeRes.height,
          rgba.internalFormat,
          rgba.format,
          texType,
          linearFilter
        );
        if (preserveExisting && prevDye) {
          this._copyTexture(prevDye.read, newDye.read, false);
          this._clearTarget(newDye.write, false);
        } else {
          this._clearTarget(newDye.read, false);
          this._clearTarget(newDye.write, false);
        }
        this.dye = newDye;
        disposeFBO(prevDye);
      }

      if (needSim) {
        var newVelocity = App.GL.createDoubleFBO(
          gl,
          simRes.width,
          simRes.height,
          rg.internalFormat,
          rg.format,
          texType,
          linearFilter
        );
        if (preserveExisting && prevVelocity) {
          this._copyTexture(prevVelocity.read, newVelocity.read, true);
          this._clearTarget(newVelocity.write, true);
        } else {
          this._clearTarget(newVelocity.read, true);
          this._clearTarget(newVelocity.write, true);
        }
        this.velocity = newVelocity;
        disposeFBO(prevVelocity);

        var newPressure = App.GL.createDoubleFBO(
          gl,
          simRes.width,
          simRes.height,
          r.internalFormat,
          r.format,
          texType,
          gl.NEAREST
        );
        if (preserveExisting && prevPressure) {
          this._copyTexture(prevPressure.read, newPressure.read, true);
          this._clearTarget(newPressure.write, true);
        } else {
          this._clearTarget(newPressure.read, true);
          this._clearTarget(newPressure.write, true);
        }
        this.pressure = newPressure;
        disposeFBO(prevPressure);

        var newDivergence = App.GL.createFBO(
          gl,
          simRes.width,
          simRes.height,
          r.internalFormat,
          r.format,
          texType,
          gl.NEAREST
        );
        this._clearTarget(newDivergence, true);
        this.divergence = newDivergence;
        disposeFBO(prevDivergence);

        var newCurl = App.GL.createFBO(
          gl,
          simRes.width,
          simRes.height,
          r.internalFormat,
          r.format,
          texType,
          gl.NEAREST
        );
        this._clearTarget(newCurl, true);
        this.curl = newCurl;
        disposeFBO(prevCurl);
      }

      this._initBloomFramebuffers(bloomRes, rgba, texType, linearFilter);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    }

    _disposeBloomFramebuffers() {
      disposeFBO(this.bloom);
      this.bloom = null;
      if (this.bloomFramebuffers) {
        for (var i = 0; i < this.bloomFramebuffers.length; i++) {
          disposeFBO(this.bloomFramebuffers[i]);
        }
      }
      this.bloomFramebuffers = [];
    }

    _initBloomFramebuffers(bloomRes, rgba, texType, filter) {
      var gl = this.gl;
      var targetLevels = Math.max(1, Math.min(8, Math.round(finiteOr(this.params.bloomIterations, 6))));

      this._disposeBloomFramebuffers();

      this.bloom = App.GL.createFBO(
        gl,
        bloomRes.width,
        bloomRes.height,
        rgba.internalFormat,
        rgba.format,
        texType,
        filter
      );
      this._clearTarget(this.bloom, false);

      var pyramid = [];
      for (var i = 0; i < targetLevels; i++) {
        var w = bloomRes.width >> (i + 1);
        var h = bloomRes.height >> (i + 1);
        if (w < 2 || h < 2) break;
        var fbo = App.GL.createFBO(
          gl,
          w,
          h,
          rgba.internalFormat,
          rgba.format,
          texType,
          filter
        );
        this._clearTarget(fbo, false);
        pyramid.push(fbo);
      }
      this.bloomFramebuffers = pyramid;
    }

    _ensureDiagFBO() {
      if (this._diagFBO) return this._diagFBO;
      var gl = this.gl;
      var s = this._diagSize;
      this._diagFBO = App.GL.createFBO(
        gl,
        s,
        s,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        gl.NEAREST
      );
      this._diagBuffer = new Uint8Array(s * s * 4);
      return this._diagFBO;
    }

    _runCurl() {
      var gl = this.gl;
      var prog = this.programs.curl;
      prog.bind();
      this._bindQuadForProgram(prog);
      gl.uniform2f(prog.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(prog.uniforms.uVelocity, this.velocity.read.attach(0));
      this.quad.blit(this.curl);
    }

    _runVorticity(dt) {
      var gl = this.gl;
      var prog = this.programs.vorticity;
      prog.bind();
      this._bindQuadForProgram(prog);
      gl.uniform2f(prog.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(prog.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(prog.uniforms.uCurl, this.curl.attach(1));
      gl.uniform1f(prog.uniforms.curl, this.params.curl);
      gl.uniform1f(prog.uniforms.dt, dt);
      this.quad.blit(this.velocity.write);
      this.velocity.swap();
    }

    _runDivergence() {
      var gl = this.gl;
      var prog = this.programs.divergence;
      prog.bind();
      this._bindQuadForProgram(prog);
      gl.uniform2f(prog.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(prog.uniforms.uVelocity, this.velocity.read.attach(0));
      this.quad.blit(this.divergence);
    }

    _runPressureClear() {
      var gl = this.gl;
      var prog = this.programs.clear;
      prog.bind();
      this._bindQuadForProgram(prog);
      gl.uniform1i(prog.uniforms.uTexture, this.pressure.read.attach(0));
      gl.uniform1f(prog.uniforms.value, this.params.pressureDissipation);
      this._setScalar(prog, 'uIsSigned', 1);
      this.quad.blit(this.pressure.write);
      this.pressure.swap();
    }

    _runPressureJacobi(iterations) {
      var gl = this.gl;
      var prog = this.programs.pressure;
      var iters = Math.max(0, Math.round(finiteOr(iterations, 18)));
      prog.bind();
      this._bindQuadForProgram(prog);
      gl.uniform2f(prog.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(prog.uniforms.uDivergence, this.divergence.attach(0));
      for (var i = 0; i < iters; i++) {
        gl.uniform1i(prog.uniforms.uPressure, this.pressure.read.attach(1));
        this.quad.blit(this.pressure.write);
        this.pressure.swap();
      }
    }

    _runGradientSubtract() {
      var gl = this.gl;
      var prog = this.programs.gradientSubtract;
      prog.bind();
      this._bindQuadForProgram(prog);
      gl.uniform2f(prog.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      gl.uniform1i(prog.uniforms.uPressure, this.pressure.read.attach(0));
      gl.uniform1i(prog.uniforms.uVelocity, this.velocity.read.attach(1));
      this.quad.blit(this.velocity.write);
      this.velocity.swap();
    }

    _runAdvection(dt) {
      var gl = this.gl;
      var prog = this.programs.advection;
      prog.bind();
      this._bindQuadForProgram(prog);

      gl.uniform2f(prog.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      if (prog.uniforms.dyeTexelSize) {
        gl.uniform2f(prog.uniforms.dyeTexelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      }
      gl.uniform1i(prog.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(prog.uniforms.uSource, this.velocity.read.attach(1));
      gl.uniform1f(prog.uniforms.dt, dt);
      gl.uniform1f(prog.uniforms.dissipation, this.params.velocityDissipation);
      this._setScalar(prog, 'uIsVelocity', 1);
      this.quad.blit(this.velocity.write);
      this.velocity.swap();

      if (prog.uniforms.dyeTexelSize) {
        gl.uniform2f(prog.uniforms.dyeTexelSize, this.dye.texelSizeX, this.dye.texelSizeY);
      }
      gl.uniform1i(prog.uniforms.uVelocity, this.velocity.read.attach(0));
      gl.uniform1i(prog.uniforms.uSource, this.dye.read.attach(1));
      gl.uniform1f(prog.uniforms.dissipation, this.params.densityDissipation);
      this._setScalar(prog, 'uIsVelocity', 0);
      this.quad.blit(this.dye.write);
      this.dye.swap();
    }

    step(dt) {
      if (!this.ready || this.contextLost || this.params.paused) return false;
      var gl = this.gl;
      var clampedDt = clamp(finiteOr(dt, 0.016), 0.001, 0.025);

      gl.disable(gl.BLEND);

      // 1. Curl -> 2. Vorticity Confinement -> 3. Divergence
      this._runCurl();
      this._runVorticity(clampedDt);
      this._runDivergence();

      // 4. Pressure Scale / Clear -> 5. Jacobi Pressure Projection -> 6. Gradient Subtract
      this._runPressureClear();
      this._runPressureJacobi(this.params.pressureIterations);
      this._runGradientSubtract();

      // 7. Advect Velocity -> 8. Advect Dye
      this._runAdvection(clampedDt);

      this.stepCount += 1;
      this.simTime += clampedDt;
      return true;
    }

    _applyBloom(source, destination) {
      if (!this.bloomFramebuffers || this.bloomFramebuffers.length === 0) return;

      var gl = this.gl;
      var prefilter = this.programs.bloomPrefilter;
      var blur = this.programs.bloomBlur;
      var finalProg = this.programs.bloomFinal;

      gl.disable(gl.BLEND);

      var last = destination;
      var threshold = finiteOr(this.preset.bloomThreshold, this.params.bloomThreshold);
      var knee = threshold * finiteOr(this.params.bloomSoftKnee, 0.68) + 0.0001;
      var curve0 = threshold - knee;
      var curve1 = knee * 2.0;
      var curve2 = 0.25 / knee;

      prefilter.bind();
      this._bindQuadForProgram(prefilter);
      gl.uniform3f(prefilter.uniforms.curve, curve0, curve1, curve2);
      gl.uniform1f(prefilter.uniforms.threshold, threshold);
      gl.uniform1i(prefilter.uniforms.uTexture, source.attach(0));
      this.quad.blit(last);

      blur.bind();
      this._bindQuadForProgram(blur);
      for (var i = 0; i < this.bloomFramebuffers.length; i++) {
        var dest = this.bloomFramebuffers[i];
        gl.uniform2f(blur.uniforms.texelSize, last.texelSizeX, last.texelSizeY);
        gl.uniform1i(blur.uniforms.uTexture, last.attach(0));
        this.quad.blit(dest);
        last = dest;
      }

      gl.blendFunc(gl.ONE, gl.ONE);
      gl.enable(gl.BLEND);
      for (var j = this.bloomFramebuffers.length - 2; j >= 0; j--) {
        var baseTex = this.bloomFramebuffers[j];
        gl.uniform2f(blur.uniforms.texelSize, last.texelSizeX, last.texelSizeY);
        gl.uniform1i(blur.uniforms.uTexture, last.attach(0));
        this.quad.blit(baseTex);
        last = baseTex;
      }
      gl.disable(gl.BLEND);

      finalProg.bind();
      this._bindQuadForProgram(finalProg);
      gl.uniform2f(finalProg.uniforms.texelSize, last.texelSizeX, last.texelSizeY);
      gl.uniform1i(finalProg.uniforms.uTexture, last.attach(0));
      // Keep final pass unscaled so displayShader applies uBloomIntensity once.
      gl.uniform1f(finalProg.uniforms.intensity, 1.0);
      this.quad.blit(destination);
    }

    render() {
      if (!this.ready || this.contextLost) return false;
      var gl = this.gl;

      var isEmissive = this.preset.mode === 'emissive';
      var useBloom =
        isEmissive &&
        !!this.params.bloom &&
        !!this.bloom &&
        this.bloomFramebuffers.length > 0;

      if (useBloom) {
        this._applyBloom(this.dye.read, this.bloom);
      }

      gl.disable(gl.BLEND);

      var prog = this.programs.display;
      prog.bind();
      this._bindQuadForProgram(prog);

      gl.uniform1i(prog.uniforms.uTexture, this.dye.read.attach(0));
      var bloomTexObj = this.bloom || this.dye.read;
      gl.uniform1i(prog.uniforms.uBloom, bloomTexObj.attach(1));

      if (prog.uniforms.texelSize) {
        gl.uniform2f(prog.uniforms.texelSize, this.dye.texelSizeX, this.dye.texelSizeY);
      }
      if (prog.uniforms.uResolution) {
        gl.uniform2f(
          prog.uniforms.uResolution,
          Math.max(1, gl.drawingBufferWidth),
          Math.max(1, gl.drawingBufferHeight)
        );
      }

      var bg = this.preset.bgColor || [0.014, 0.022, 0.048];
      if (prog.uniforms.uBgColor) {
        gl.uniform3f(prog.uniforms.uBgColor, bg[0], bg[1], bg[2]);
      }

      var bloomIntensity = useBloom
        ? finiteOr(this.preset.bloomIntensity, this.params.bloomIntensity)
        : 0.0;
      var shadingStrength = this.params.shading
        ? finiteOr(this.preset.shadingStrength, 0.32)
        : 0.0;
      var exposure = finiteOr(this.preset.exposure, 1.0);

      this._setScalar(prog, 'uMode', this.preset.mode === 'ink' ? 1 : 0);
      this._setScalar(prog, 'uUseBloom', useBloom ? 1 : 0);
      if (prog.uniforms.uBloomIntensity) {
        gl.uniform1f(prog.uniforms.uBloomIntensity, bloomIntensity);
      }
      if (prog.uniforms.uShadingStrength) {
        gl.uniform1f(prog.uniforms.uShadingStrength, shadingStrength);
      }
      if (prog.uniforms.uExposure) {
        gl.uniform1f(prog.uniforms.uExposure, exposure);
      }
      if (prog.uniforms.uTime) {
        gl.uniform1f(prog.uniforms.uTime, this.simTime);
      }

      this.quad.blit(null);
      return true;
    }

    update(dt) {
      if (!this.ready || this.contextLost) return false;
      this.step(dt);
      this.render();
      return true;
    }

    _correctRadius(radius) {
      var w = this.gl.drawingBufferWidth || this.canvas.width || 1280;
      var h = this.gl.drawingBufferHeight || this.canvas.height || 720;
      var aspectRatio = w / Math.max(1, h);
      if (aspectRatio > 1.0) {
        return radius * aspectRatio;
      }
      return radius;
    }

    splat(x, y, dx, dy, color, radiusScale) {
      if (!this.ready || this.contextLost) return false;

      var sx = clamp(finiteOr(x, 0.5), 0.0, 1.0);
      var sy = clamp(finiteOr(y, 0.5), 0.0, 1.0);
      var vdx = finiteOr(dx, 0.0);
      var vdy = finiteOr(dy, 0.0);
      var rScale = Math.max(0.1, finiteOr(radiusScale, 1.0));

      var gl = this.gl;
      var prog = this.programs.splat;
      var aspectRatio =
        (gl.drawingBufferWidth || this.canvas.width || 1280) /
        Math.max(1, gl.drawingBufferHeight || this.canvas.height || 720);
      var baseRadius = (finiteOr(this.params.splatRadius, 0.28) / 100.0) * rScale;
      var radius = this._correctRadius(baseRadius);

      gl.disable(gl.BLEND);
      prog.bind();
      this._bindQuadForProgram(prog);

      if (prog.uniforms.texelSize) {
        gl.uniform2f(prog.uniforms.texelSize, this.velocity.texelSizeX, this.velocity.texelSizeY);
      }
      gl.uniform1f(prog.uniforms.aspectRatio, aspectRatio);
      gl.uniform2f(prog.uniforms.point, sx, sy);
      gl.uniform1f(prog.uniforms.radius, radius);

      // Velocity splat: scale gently in packed UByte mode so drags stay responsive below VEL_MAX.
      var velScale = this.ext.usePackedUByte ? 0.42 : 1.0;
      gl.uniform1i(prog.uniforms.uTarget, this.velocity.read.attach(0));
      gl.uniform3f(prog.uniforms.color, vdx * velScale, vdy * velScale, 0.0);
      this._setScalar(prog, 'uIsVelocity', 1);
      this._setScalar(prog, 'uIsDye', 0);
      this.quad.blit(this.velocity.write);
      this.velocity.swap();

      // Dye splat
      var c = color || (App.pickPresetColor ? App.pickPresetColor(this.preset) : [0.2, 0.8, 1.0]);
      var dyeBoost = finiteOr(this.preset.dyeBoost, 1.0);
      var dyeScale = dyeBoost * (this.ext.usePackedUByte ? 0.78 : this.preset.mode === 'ink' ? 0.78 : 0.92);
      var cr = Math.max(0.0, finiteOr(c[0], 0.0) * dyeScale);
      var cg = Math.max(0.0, finiteOr(c[1], 0.0) * dyeScale);
      var cb = Math.max(0.0, finiteOr(c[2], 0.0) * dyeScale);

      if (prog.uniforms.texelSize) {
        gl.uniform2f(prog.uniforms.texelSize, this.dye.texelSizeX, this.dye.texelSizeY);
      }
      gl.uniform1i(prog.uniforms.uTarget, this.dye.read.attach(0));
      gl.uniform3f(prog.uniforms.color, cr, cg, cb);
      this._setScalar(prog, 'uIsVelocity', 0);
      this._setScalar(prog, 'uIsDye', 1);
      this.quad.blit(this.dye.write);
      this.dye.swap();

      return true;
    }

    multipleSplats(count, options) {
      if (!this.ready || this.contextLost) return false;
      var opts = options || {};
      var n = Math.max(1, Math.min(20, Math.round(finiteOr(count, 4))));
      var baseAngle = Math.random() * Math.PI * 2.0;
      var swirlDir = Math.random() < 0.5 ? 1.0 : -1.0;
      var colorStart = Math.floor(Math.random() * this.preset.colors.length);
      var inkIndices = [0, 2, 1, 3, 4, 5];
      var warmSteps = Math.max(0, Math.min(20, Math.round(finiteOr(opts.warmSteps, 0))));
      var isPacked = !!this.ext.usePackedUByte;

      // Launch each plume from an intimate colliding spiral ring with strong tangential swirl
      // so streams wrap around each other into one cohesive intertwined vortex sculpture.
      var plumes = [];
      for (var i = 0; i < n; i++) {
        var angle = baseAngle + (i / n) * Math.PI * 2.0 + (Math.random() - 0.5) * 0.28;
        var ringRadius = 0.14 + Math.random() * 0.09;
        var startX = clamp(0.5 + Math.cos(angle) * ringRadius, 0.16, 0.84);
        var startY = clamp(0.5 + Math.sin(angle) * ringRadius, 0.18, 0.82);

        var targetX = 0.5 + (Math.random() - 0.5) * 0.06;
        var targetY = 0.5 + (Math.random() - 0.5) * 0.06;
        var inX = targetX - startX;
        var inY = targetY - startY;
        var len = Math.sqrt(inX * inX + inY * inY) || 1.0;
        inX /= len;
        inY /= len;

        var tanX = -inY * swirlDir;
        var tanY = inX * swirlDir;
        var swirlMix = 0.58 + Math.random() * 0.28;
        var dirX = inX + tanX * swirlMix;
        var dirY = inY + tanY * swirlMix;
        var dLen = Math.sqrt(dirX * dirX + dirY * dirY) || 1.0;
        dirX /= dLen;
        dirY /= dLen;

        var speed = isPacked ? (85.0 + Math.random() * 30.0) : (165.0 + Math.random() * 75.0);
        var colorIndex = this.preset.mode === 'ink'
          ? inkIndices[i % inkIndices.length]
          : colorStart + i;
        var colorPhase = (colorIndex % this.preset.colors.length) / this.preset.colors.length;
        var brightness = this.preset.mode === 'ink' ? 0.72 : 0.78;
        var radiusScale = 0.54 + Math.random() * 0.22;

        plumes.push({
          x: startX,
          y: startY,
          dx: dirX,
          dy: dirY,
          speed: speed,
          swirl: swirlDir * (0.09 + Math.random() * 0.06),
          colorPhase: colorPhase,
          brightness: brightness,
          radiusScale: radiusScale
        });
      }

      // Sweep 5 softly refilled comet pulses along each curved arc so streams stay solid,
      // silky, and luminous with zero hollowed-out circles.
      var pulseCount = opts.ribbon === false ? 1 : 5;
      var wasPaused = this.params.paused;
      if (pulseCount > 1 && !wasPaused) {
        this.params.paused = false;
      }

      for (var p = 0; p < pulseCount; p++) {
        var fade = 0.52 + 0.42 * Math.sin(((p + 0.5) / pulseCount) * Math.PI);
        for (var j = 0; j < plumes.length; j++) {
          var pl = plumes[j];
          var cs = Math.cos(pl.swirl * p);
          var sn = Math.sin(pl.swirl * p);
          var vx = (pl.dx * cs - pl.dy * sn);
          var vy = (pl.dx * sn + pl.dy * cs);
          var stepDist = p * 0.015;
          var px = clamp(pl.x + vx * stepDist, 0.10, 0.90);
          var py = clamp(pl.y + vy * stepDist, 0.12, 0.88);
          var phaseShift = this.preset.mode === 'ink' ? 0.0 : (p * 0.032);
          var col = App.samplePresetColor(this.preset, pl.colorPhase + phaseShift, pl.brightness * fade);
          this.splat(px, py, vx * pl.speed * (0.85 + 0.15 * fade), vy * pl.speed * (0.85 + 0.15 * fade), col, pl.radiusScale * (0.84 + 0.22 * (1.0 - p / pulseCount)));
        }
        if (p < pulseCount - 1 && !wasPaused) {
          this.step(0.016);
        }
      }

      if (warmSteps > 0 && !wasPaused) {
        for (var w = 0; w < warmSteps; w++) {
          this.step(0.016);
        }
      }
      this.params.paused = wasPaused;

      return true;
    }

    clear() {
      if (!this.ready || this.contextLost) return false;
      var gl = this.gl;

      this._clearTarget(this.dye.read, false);
      this._clearTarget(this.dye.write, false);
      this._clearTarget(this.velocity.read, true);
      this._clearTarget(this.velocity.write, true);
      this._clearTarget(this.divergence, true);
      this._clearTarget(this.curl, true);
      this._clearTarget(this.pressure.read, true);
      this._clearTarget(this.pressure.write, true);

      if (this.bloom) {
        this._clearTarget(this.bloom, false);
      }
      for (var i = 0; i < this.bloomFramebuffers.length; i++) {
        this._clearTarget(this.bloomFramebuffers[i], false);
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      this.render();
      return true;
    }

    setPreset(presetId, options) {
      var opts = options || {};
      this.preset = App.getPreset(presetId);
      this.params.presetId = this.preset.id;
      this.params.bloomIntensity = finiteOr(this.preset.bloomIntensity, this.params.bloomIntensity);
      this.params.bloomThreshold = finiteOr(this.preset.bloomThreshold, this.params.bloomThreshold);

      if (!this.ready || this.contextLost) {
        return this.preset;
      }

      if (opts.reset !== false) {
        this.clear();
        if (opts.burstCount > 0) {
          this.multipleSplats(opts.burstCount, { warmSteps: opts.warmSteps || 0 });
        }
        this.render();
      } else {
        this.render();
      }

      return this.preset;
    }

    setParam(key, value) {
      if (key === 'presetId') {
        return this.setPreset(value);
      }

      if (key === 'paused' || key === 'bloom' || key === 'shading') {
        this.params[key] = !!value;
        return this.params[key];
      }

      var num = Number(value);
      if (!isFinite(num)) return this.params[key];

      if (key === 'pressureIterations') {
        this.params.pressureIterations = Math.round(clamp(num, 0, 64));
      } else if (key === 'densityDissipation' || key === 'velocityDissipation') {
        var lim = App.SliderLimits && App.SliderLimits[key];
        this.params[key] = clamp(num, lim ? lim.min : 0.0, lim ? lim.max : 5.0);
      } else if (key === 'pressureDissipation') {
        this.params.pressureDissipation = clamp(num, 0.0, 1.0);
      } else if (key === 'curl') {
        this.params.curl = clamp(num, 0.0, 100.0);
      } else if (key === 'splatRadius') {
        this.params.splatRadius = clamp(num, 0.02, 2.0);
      } else if (key === 'splatForce') {
        this.params.splatForce = clamp(num, 100.0, 30000.0);
      } else if (key === 'bloomIntensity') {
        this.params.bloomIntensity = clamp(num, 0.0, 3.0);
      } else if (key === 'bloomThreshold') {
        this.params.bloomThreshold = clamp(num, 0.0, 2.0);
      } else if (key === 'bloomSoftKnee') {
        this.params.bloomSoftKnee = clamp(num, 0.0, 1.0);
      } else if (
        key === 'simResolution' ||
        key === 'dyeResolution' ||
        key === 'bloomResolution' ||
        key === 'bloomIterations'
      ) {
        if (key === 'bloomIterations') {
          this.params.bloomIterations = Math.round(clamp(num, 1, 8));
        } else {
          this.params[key] = Math.round(clamp(num, 32, 2048));
        }
        if (this.ready && !this.contextLost) {
          this._initFramebuffers(true);
        }
      } else {
        this.params[key] = num;
      }

      return this.params[key];
    }

    getParams() {
      var snap = copyProps({}, this.params);
      snap.preset = copyProps({}, this.preset);
      return snap;
    }

    resize() {
      if (!this.canvas || !App.GL) return false;
      var changed = App.GL.resizeCanvas(this.canvas, 2);
      if (!this.ready || this.contextLost) return changed;

      var w = this.gl.drawingBufferWidth || this.canvas.width;
      var h = this.gl.drawingBufferHeight || this.canvas.height;
      if (w < 16 || h < 16) return changed;

      if (!changed && this._lastCanvasW === w && this._lastCanvasH === h) {
        return false;
      }

      this._initFramebuffers(true);
      this._lastCanvasW = w;
      this._lastCanvasH = h;
      this.render();
      return true;
    }

    captureHighResPNG() {
      if (!this.ready || this.contextLost) {
        return null;
      }

      var gl = this.gl;
      var origW = this.canvas.width;
      var origH = this.canvas.height;
      var aspect = origW / Math.max(1, origH);
      var maxRb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096;
      var maxDim = Math.min(maxRb, this.ext.maxTextureSize || 4096, 3840);

      var targetW = origW;
      var targetH = origH;

      if (aspect >= 1.0) {
        if (targetW < 1920) {
          targetW = 1920;
          targetH = Math.max(1, Math.round(targetW / aspect));
        }
      } else {
        if (targetH < 1920) {
          targetH = 1920;
          targetW = Math.max(1, Math.round(targetH * aspect));
        }
      }

      if (targetW > maxDim) {
        targetW = maxDim;
        targetH = Math.max(1, Math.round(targetW / aspect));
      }
      if (targetH > maxDim) {
        targetH = maxDim;
        targetW = Math.max(1, Math.round(targetH * aspect));
      }

      var resized = targetW !== origW || targetH !== origH;
      var dataUrl = '';
      var exportW = origW;
      var exportH = origH;

      try {
        if (resized) {
          this.canvas.width = targetW;
          this.canvas.height = targetH;
        }
        this.render();
        exportW = gl.drawingBufferWidth || targetW;
        exportH = gl.drawingBufferHeight || targetH;
        dataUrl = this.canvas.toDataURL('image/png');
      } finally {
        if (resized) {
          this.canvas.width = origW;
          this.canvas.height = origH;
        }
        this.render();
      }

      return {
        dataUrl: dataUrl,
        width: exportW,
        height: exportH,
        filename:
          'fluid-smoke-' +
          this.preset.id +
          '-' +
          exportW +
          'x' +
          exportH +
          '-' +
          formatTimestamp() +
          '.png'
      };
    }

    handleContextLost(event) {
      if (event && typeof event.preventDefault === 'function') {
        event.preventDefault();
      }
      this.contextLost = true;
      this.ready = false;
      if (typeof this.options.onContextLost === 'function') {
        this.options.onContextLost(event);
      }
    }

    handleContextRestored() {
      if (this._disposed) return;
      this.contextLost = false;
      this.dye = null;
      this.velocity = null;
      this.divergence = null;
      this.curl = null;
      this.pressure = null;
      this.bloom = null;
      this.bloomFramebuffers = [];
      this._diagFBO = null;

      var ok = this._initPipeline();
      if (ok) {
        this.multipleSplats(4, { warmSteps: 4 });
        this.render();
      }
      if (typeof this.options.onContextRestored === 'function') {
        this.options.onContextRestored(ok);
      }
    }

    _releaseGLResources() {
      var gl = this.gl;
      if (!gl || this.contextLost) return;

      disposeFBO(this.dye);
      disposeFBO(this.velocity);
      disposeFBO(this.divergence);
      disposeFBO(this.curl);
      disposeFBO(this.pressure);
      this._disposeBloomFramebuffers();
      disposeFBO(this._diagFBO);

      this.dye = null;
      this.velocity = null;
      this.divergence = null;
      this.curl = null;
      this.pressure = null;
      this._diagFBO = null;

      if (this.programs) {
        for (var key in this.programs) {
          if (Object.prototype.hasOwnProperty.call(this.programs, key) && this.programs[key]) {
            gl.deleteProgram(this.programs[key].program);
          }
        }
      }
      this.programs = {};

      if (this.baseVertexShader) {
        gl.deleteShader(this.baseVertexShader);
        this.baseVertexShader = null;
      }

      if (this.quad) {
        if (this.quad.vbo) gl.deleteBuffer(this.quad.vbo);
        if (this.quad.ebo) gl.deleteBuffer(this.quad.ebo);
        this.quad = null;
      }
    }

    dispose() {
      if (this._disposed) return;
      this._disposed = true;
      this.ready = false;

      if (this.canvas) {
        this.canvas.removeEventListener('webglcontextlost', this._onContextLost, false);
        this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored, false);
      }

      this._releaseGLResources();
    }

    getDebugInfo() {
      var ext = this.ext || {};
      return {
        ready: this.ready,
        contextLost: this.contextLost,
        initError: this.initError,
        backendLabel: ext.backendLabel || 'Unavailable',
        isWebGL2: !!ext.isWebGL2,
        supportLinearFiltering: !!ext.supportLinearFiltering,
        usePackedUByte: !!ext.usePackedUByte,
        simWidth: this.velocity ? this.velocity.width : 0,
        simHeight: this.velocity ? this.velocity.height : 0,
        dyeWidth: this.dye ? this.dye.width : 0,
        dyeHeight: this.dye ? this.dye.height : 0,
        bloomWidth: this.bloom ? this.bloom.width : 0,
        bloomHeight: this.bloom ? this.bloom.height : 0,
        pressureIterations: this.params.pressureIterations,
        stepCount: this.stepCount,
        simTime: this.simTime,
        paused: !!this.params.paused,
        presetId: this.preset ? this.preset.id : this.params.presetId,
        mode: this.preset ? this.preset.mode : 'emissive',
        canvasWidth: this.canvas ? this.canvas.width : 0,
        canvasHeight: this.canvas ? this.canvas.height : 0,
        bloomLevels: this.bloomFramebuffers ? this.bloomFramebuffers.length : 0
      };
    }

    _readDiagRaw(sourceFBO, scale, channel, targetBuf) {
      var gl = this.gl;
      var diag = this._ensureDiagFBO();
      gl.disable(gl.BLEND);

      var prog = this.programs.diagPack;
      prog.bind();
      this._bindQuadForProgram(prog);
      gl.uniform1i(prog.uniforms.uTexture, sourceFBO.attach(0));
      gl.uniform1f(prog.uniforms.uScale, scale);
      this._setScalar(prog, 'uChannel', channel);
      this.quad.blit(diag);

      gl.bindFramebuffer(gl.FRAMEBUFFER, diag.fbo);
      gl.readPixels(0, 0, diag.width, diag.height, gl.RGBA, gl.UNSIGNED_BYTE, targetBuf);
    }

    _readCopyRaw(sourceFBO, scaleFactor, targetBuf) {
      var gl = this.gl;
      var diag = this._ensureDiagFBO();
      gl.disable(gl.BLEND);

      var prog = this.programs.clear;
      prog.bind();
      this._bindQuadForProgram(prog);
      gl.uniform1i(prog.uniforms.uTexture, sourceFBO.attach(0));
      gl.uniform1f(prog.uniforms.value, scaleFactor);
      this._setScalar(prog, 'uIsSigned', 0);
      this.quad.blit(diag);

      gl.bindFramebuffer(gl.FRAMEBUFFER, diag.fbo);
      gl.readPixels(0, 0, diag.width, diag.height, gl.RGBA, gl.UNSIGNED_BYTE, targetBuf);
    }

    _computeSignedScalarStats(buf, pixelCount, scale, zeroOffset, eps) {
      var sumAbs = 0.0;
      var sumSq = 0.0;
      var maxAbs = 0.0;
      var nonZero = 0;
      for (var i = 0; i < pixelCount; i++) {
        var v = (buf[i * 4] / 255.0 - zeroOffset) * 2.0 * scale;
        var av = Math.abs(v);
        sumAbs += av;
        sumSq += v * v;
        if (av > maxAbs) maxAbs = av;
        if (av > eps) nonZero += 1;
      }
      return {
        meanAbs: sumAbs / pixelCount,
        maxAbs: maxAbs,
        rms: Math.sqrt(sumSq / pixelCount),
        energy: sumSq,
        nonZeroRatio: nonZero / pixelCount
      };
    }

    _computeVelocityStats(buf, pixelCount, scale, zeroOffset, eps) {
      var sumAbs = 0.0;
      var sumSq = 0.0;
      var maxAbs = 0.0;
      var nonZero = 0;
      for (var i = 0; i < pixelCount; i++) {
        var vx = (buf[i * 4] / 255.0 - zeroOffset) * 2.0 * scale;
        var vy = (buf[i * 4 + 1] / 255.0 - zeroOffset) * 2.0 * scale;
        var mag = Math.sqrt(vx * vx + vy * vy);
        sumAbs += mag;
        sumSq += mag * mag;
        if (mag > maxAbs) maxAbs = mag;
        if (mag > eps) nonZero += 1;
      }
      return {
        meanAbs: sumAbs / pixelCount,
        maxAbs: maxAbs,
        rms: Math.sqrt(sumSq / pixelCount),
        energy: sumSq,
        nonZeroRatio: nonZero / pixelCount
      };
    }

    sampleFieldStats(fieldName, scaleOverride) {
      if (!this.ready || this.contextLost) return null;
      var gl = this.gl;
      var fbo = null;
      var defaultScale = this.packConstants.VEL_MAX;

      if (fieldName === 'dye') {
        fbo = this.dye.read;
        defaultScale = this.ext.usePackedUByte ? 1.0 : 4.0;
      } else if (fieldName === 'velocity') {
        fbo = this.velocity.read;
        defaultScale = this.ext.usePackedUByte ? this.packConstants.VEL_MAX : 200.0;
      } else if (fieldName === 'divergence') {
        fbo = this.divergence;
        defaultScale = this.packConstants.DIV_MAX;
      } else if (fieldName === 'curl') {
        fbo = this.curl;
        defaultScale = this.packConstants.CURL_MAX;
      } else if (fieldName === 'pressure') {
        fbo = this.pressure.read;
        defaultScale = this.packConstants.PRESSURE_MAX;
      } else {
        throw new Error('Unknown fieldName: ' + fieldName);
      }

      var diag = this._ensureDiagFBO();
      var w = diag.width;
      var h = diag.height;
      var n = w * h;
      var isPacked = !!this.ext.usePackedUByte;
      var zeroOffset = this.packConstants.ZERO;
      var scale = finiteOr(scaleOverride, defaultScale);
      var stats;

      if (fieldName === 'dye') {
        var invScale = 1.0 / scale;
        this._readCopyRaw(fbo, invScale, this._diagBuffer);
        var sumAbs = 0.0;
        var sumSq = 0.0;
        var maxAbs = 0.0;
        var nonZero = 0;
        var dyeEps = 0.004 * scale;
        for (var i = 0; i < n; i++) {
          var r = (this._diagBuffer[i * 4] / 255.0) * scale;
          var g = (this._diagBuffer[i * 4 + 1] / 255.0) * scale;
          var b = (this._diagBuffer[i * 4 + 2] / 255.0) * scale;
          var avg = (r + g + b) / 3.0;
          var peak = Math.max(r, g, b);
          sumAbs += avg;
          sumSq += (r * r + g * g + b * b) / 3.0;
          if (peak > maxAbs) maxAbs = peak;
          if (peak > dyeEps) nonZero += 1;
        }
        stats = {
          meanAbs: sumAbs / n,
          maxAbs: maxAbs,
          rms: Math.sqrt(sumSq / n),
          energy: sumSq,
          nonZeroRatio: nonZero / n
        };
      } else if (isPacked) {
        this._readCopyRaw(fbo, 1.0, this._diagBuffer);
        var packedEps = (1.0 / 255.0) * 2.0 * scale;
        if (fieldName === 'velocity') {
          stats = this._computeVelocityStats(this._diagBuffer, n, scale, zeroOffset, packedEps);
        } else {
          stats = this._computeSignedScalarStats(this._diagBuffer, n, scale, zeroOffset, packedEps);
        }
      } else {
        // Float / Half-Float path: refine scale adaptively when caller didn't force one
        // so tiny post-projection divergence stays well above RGBA8 1-LSB quantization.
        // Note: diagPackShader maps uChannel == 0 -> raw v.rgb packed into RGBA8.
        var ladders = scaleOverride !== undefined ? [scale] : [scale, scale * 0.15, scale * 0.025, scale * 0.005];
        for (var li = 0; li < ladders.length; li++) {
          scale = Math.max(0.05, ladders[li]);
          var floatEps = (1.5 / 255.0) * 2.0 * scale;
          this._readDiagRaw(fbo, scale, 0, this._diagBuffer);
          if (fieldName === 'velocity') {
            stats = this._computeVelocityStats(this._diagBuffer, n, scale, zeroOffset, floatEps);
          } else {
            stats = this._computeSignedScalarStats(this._diagBuffer, n, scale, zeroOffset, floatEps);
          }
          if (scaleOverride !== undefined || stats.maxAbs >= scale * 0.12 || scale <= 0.06) {
            break;
          }
        }
      }

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);

      stats.width = w;
      stats.height = h;
      stats.scale = scale;
      stats.mode = isPacked ? 'packed-ubyte' : 'float-diag-pack';
      return stats;
    }

    measureProjection() {
      if (!this.ready || this.contextLost) return null;
      var gl = this.gl;
      gl.disable(gl.BLEND);

      var dt = 0.016;
      this._runCurl();
      this._runVorticity(dt);
      this._runDivergence();
      var beforeStats = this.sampleFieldStats('divergence');

      gl.disable(gl.BLEND);
      this._runPressureClear();
      this._runPressureJacobi(this.params.pressureIterations);
      this._runGradientSubtract();
      this._runDivergence();
      var afterStats = this.sampleFieldStats('divergence');

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);

      var beforeDivRms = beforeStats ? beforeStats.rms : 0;
      var afterDivRms = afterStats ? afterStats.rms : 0;
      var beforeDivMax = beforeStats ? beforeStats.maxAbs : 0;
      var afterDivMax = afterStats ? afterStats.maxAbs : 0;

      return {
        beforeDivRms: beforeDivRms,
        afterDivRms: afterDivRms,
        beforeDivMax: beforeDivMax,
        afterDivMax: afterDivMax,
        ratio: beforeDivRms > 1e-6 ? afterDivRms / beforeDivRms : 0
      };
    }
  }

  App.FluidEngine = FluidEngine;
})(window);
