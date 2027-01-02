(function (global) {
  'use strict';

  function createShader(gl, type, source) {
    var shader = gl.createShader(type);
    if (!shader) {
      throw new Error('Failed to create WebGL shader object.');
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      var log = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
      gl.deleteShader(shader);
      throw new Error((type === gl.VERTEX_SHADER ? 'Vertex' : 'Fragment') + ' shader error:\n' + log);
    }
    return shader;
  }

  function createProgram(gl, vertexSource, fragmentSource) {
    var vs = createShader(gl, gl.VERTEX_SHADER, vertexSource);
    var fs = createShader(gl, gl.FRAGMENT_SHADER, fragmentSource);
    var program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      throw new Error('Failed to create WebGL program.');
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      var log = gl.getProgramInfoLog(program) || 'Unknown program link error';
      gl.deleteProgram(program);
      throw new Error('Program link error:\n' + log);
    }
    return program;
  }

  function computeDprCap(detail) {
    var nativeDpr = global.devicePixelRatio || 1;
    if (detail < 0.85) return Math.min(nativeDpr, 1.0);
    if (detail > 1.2) return Math.min(nativeDpr, 2.0);
    return Math.min(nativeDpr, 1.5);
  }

  function bootMandelbulbApp() {
    var canvas = document.getElementById('mandelbulb-canvas');
    var uiRoot = document.getElementById('ui-root');
    if (!canvas || !uiRoot) {
      throw new Error('Missing #mandelbulb-canvas or #ui-root container.');
    }

    var Shaders = global.MandelbulbShaders;
    var CameraMod = global.MandelbulbCamera;
    var UIMod = global.MandelbulbUI;
    if (!Shaders || !CameraMod || !UIMod) {
      throw new Error('Required Mandelbulb modules are not loaded.');
    }

    var camera = CameraMod.createCameraController(canvas, {
      yaw: 0.58,
      pitch: 0.28,
      radius: 3.22,
      fov: 0.785398,
      powerHint: 8.0
    });

    var currentDetail = 1.0;
    var resizePending = true;

    var ui = UIMod.createUIController(uiRoot, {
      palettes: Shaders.PALETTES,
      onPowerChange: function (power) {
        camera.setPowerHint(power);
      },
      onPaletteChange: function () {},
      onAutoOrbitChange: function (enabled) {
        camera.setAutoOrbit(enabled);
      },
      onDetailChange: function (detail) {
        currentDetail = detail;
        resizePending = true;
      },
      onResetView: function () {
        camera.reset(false);
      }
    });

    // Pure native WebGL initialization (WebGL 2 preferred, clean WebGL 1 fallback)
    var contextAttrs = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    };
    var gl = canvas.getContext('webgl2', contextAttrs) ||
             canvas.getContext('webgl', contextAttrs) ||
             canvas.getContext('experimental-webgl', contextAttrs);

    if (!gl) {
      ui.showError('当前浏览器或显卡环境不支持 WebGL 实时渲染，请尝试启用硬件加速或使用最新版 Chrome / Edge / Firefox。');
      return null;
    }

    var isWebGL2 = (typeof WebGL2RenderingContext !== 'undefined') && (gl instanceof WebGL2RenderingContext);
    var glState = {
      program: null,
      vbo: null,
      posLoc: -1,
      uniforms: null,
      contextLost: false
    };

    function initGLResources() {
      var program = createProgram(gl, Shaders.vertexSource, Shaders.fragmentSource);
      var vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      // Single oversized fullscreen triangle (no diagonal quad seam)
      var verts = new Float32Array([
        -1.0, -1.0,
         3.0, -1.0,
        -1.0,  3.0
      ]);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);

      var posLoc = gl.getAttribLocation(program, 'a_position');
      var uniforms = {
        u_resolution: gl.getUniformLocation(program, 'u_resolution'),
        u_time: gl.getUniformLocation(program, 'u_time'),
        u_power: gl.getUniformLocation(program, 'u_power'),
        u_camPos: gl.getUniformLocation(program, 'u_camPos'),
        u_camTarget: gl.getUniformLocation(program, 'u_camTarget'),
        u_camUp: gl.getUniformLocation(program, 'u_camUp'),
        u_fov: gl.getUniformLocation(program, 'u_fov'),
        u_palette: gl.getUniformLocation(program, 'u_palette'),
        u_detail: gl.getUniformLocation(program, 'u_detail'),
        u_aoStrength: gl.getUniformLocation(program, 'u_aoStrength')
      };

      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.disable(gl.CULL_FACE);

      glState.program = program;
      glState.vbo = vbo;
      glState.posLoc = posLoc;
      glState.uniforms = uniforms;
    }

    try {
      initGLResources();
    } catch (err) {
      ui.showError('WebGL 着色器初始化失败：' + (err && err.message ? err.message : String(err)));
      throw err;
    }

    function syncCanvasSize() {
      var rect = canvas.getBoundingClientRect();
      var cssW = Math.max(1, Math.round(rect.width || global.innerWidth || 1));
      var cssH = Math.max(1, Math.round(rect.height || global.innerHeight || 1));
      var dpr = computeDprCap(currentDetail);
      var targetW = Math.max(1, Math.round(cssW * dpr));
      var targetH = Math.max(1, Math.round(cssH * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      resizePending = false;
    }

    var onResize = function () {
      resizePending = true;
    };
    global.addEventListener('resize', onResize);

    var resizeObserver = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(function () {
        resizePending = true;
      });
      resizeObserver.observe(canvas);
    }

    canvas.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      glState.contextLost = true;
    }, false);

    canvas.addEventListener('webglcontextrestored', function () {
      glState.contextLost = false;
      try {
        initGLResources();
        resizePending = true;
      } catch (err) {
        ui.showError('WebGL 上下文恢复失败：' + (err && err.message ? err.message : String(err)));
      }
    }, false);

    var startTime = performance.now();
    var lastTime = startTime;
    var elapsedSec = 0;
    var frameCount = 0;
    var fpsAccumFrames = 0;
    var fpsAccumTime = 0;
    var currentFps = 60;
    var lastTelemetryPush = 0;
    var rafId = 0;
    var destroyed = false;

    function drawFrame(dt) {
      if (glState.contextLost || !glState.program) return;

      if (resizePending) {
        syncCanvasSize();
      }

      ui.update(dt);
      var uiState = ui.getState();
      camera.setPowerHint(uiState.power);
      camera.update(dt);
      var cam = camera.getUniformData();

      var u = glState.uniforms;
      gl.useProgram(glState.program);
      gl.uniform2f(u.u_resolution, canvas.width, canvas.height);
      gl.uniform1f(u.u_time, elapsedSec);
      gl.uniform1f(u.u_power, uiState.power);
      gl.uniform3f(u.u_camPos, cam.camPos[0], cam.camPos[1], cam.camPos[2]);
      gl.uniform3f(u.u_camTarget, cam.camTarget[0], cam.camTarget[1], cam.camTarget[2]);
      gl.uniform3f(u.u_camUp, cam.camUp[0], cam.camUp[1], cam.camUp[2]);
      gl.uniform1f(u.u_fov, cam.fov);
      gl.uniform1i(u.u_palette, uiState.palette);
      gl.uniform1f(u.u_detail, uiState.detail);
      gl.uniform1f(u.u_aoStrength, 1.0);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
      frameCount += 1;

      if (elapsedSec - lastTelemetryPush >= 0.25 || frameCount === 1) {
        lastTelemetryPush = elapsedSec;
        ui.setTelemetry({
          fps: Math.round(currentFps),
          surfaceDist: cam.surfaceDist,
          radius: cam.radius
        });
      }
    }

    function tick(now) {
      if (destroyed) return;
      var rawDt = (now - lastTime) * 0.001;
      lastTime = now;
      var dt = Math.min(Math.max(rawDt, 0.0), 0.1);
      elapsedSec = (now - startTime) * 0.001;

      if (rawDt > 0.0001 && rawDt < 1.0) {
        fpsAccumFrames += 1;
        fpsAccumTime += rawDt;
        if (fpsAccumTime >= 0.35) {
          currentFps = fpsAccumFrames / fpsAccumTime;
          fpsAccumFrames = 0;
          fpsAccumTime = 0;
        }
      }

      drawFrame(dt);
      rafId = global.requestAnimationFrame(tick);
    }

    syncCanvasSize();
    drawFrame(0.0);
    rafId = global.requestAnimationFrame(tick);

    var app = {
      gl: gl,
      canvas: canvas,
      camera: camera,
      ui: ui,
      renderNow: function (dt) {
        var step = typeof dt === 'number' ? dt : 0.016;
        elapsedSec += step;
        drawFrame(step);
      },
      getDiagnostics: function () {
        var cam = camera.getUniformData();
        var uiState = ui.getState();
        return {
          webglVersion: isWebGL2 ? 'WebGL2' : 'WebGL1',
          glError: gl.getError(),
          width: canvas.width,
          height: canvas.height,
          frameCount: frameCount,
          fps: Math.round(currentFps),
          power: uiState.power,
          breathing: uiState.breathing,
          palette: uiState.palette,
          autoOrbit: uiState.autoOrbit,
          detail: uiState.detail,
          collapsed: uiState.collapsed,
          camera: cam
        };
      },
      destroy: function () {
        if (destroyed) return;
        destroyed = true;
        if (rafId) global.cancelAnimationFrame(rafId);
        global.removeEventListener('resize', onResize);
        if (resizeObserver) resizeObserver.disconnect();
        camera.destroy();
        ui.destroy();
        if (glState.vbo) gl.deleteBuffer(glState.vbo);
        if (glState.program) gl.deleteProgram(glState.program);
      }
    };

    global.__MANDELBULB_APP__ = app;
    return app;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootMandelbulbApp);
  } else {
    bootMandelbulbApp();
  }
})(window);
