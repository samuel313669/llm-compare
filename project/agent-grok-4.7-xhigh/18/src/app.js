'use strict';

(function () {
  const constants = window.GargantuaConstants;
  const cameraApi = window.GargantuaCamera;
  const rendererApi = window.GargantuaRenderer;
  const shaders = window.GargantuaShaders;

  const canvas = document.getElementById('cosmos');
  const fatal = document.getElementById('fatal');
  const fatalMessage = document.getElementById('fatalMessage');

  const state = {
    camera: cameraApi.createCamera(),
    time: 0,
    mass: constants.CONSTANTS.DEFAULT_MASS,
    spin: constants.CONSTANTS.DEFAULT_SPIN,
    exposure: constants.CONSTANTS.DEFAULT_EXPOSURE,
    bloom: constants.CONSTANTS.DEFAULT_BLOOM,
    scheme: 0,
    fps: 0,
    frames: 0,
    lastFpsTime: 0,
    compileOk: false
  };

  function showFatal(message) {
    fatal.hidden = false;
    fatalMessage.textContent = message;
  }

  let renderer;
  try {
    renderer = rendererApi.createRenderer(canvas, shaders);
    state.compileOk = true;
  } catch (err) {
    showFatal(String(err && err.message ? err.message : err));
    window.__GARGANTUA__ = {
      ready: false,
      error: String(err && err.message ? err.message : err),
      getState: function () { return state; }
    };
    return;
  }

  function resize() {
    renderer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
  }

  function bindUi() {
    const panel = document.getElementById('panel');
    const toggle = document.getElementById('panelToggle');
    const panelState = document.getElementById('panelState');
    toggle.addEventListener('click', function () {
      const collapsed = panel.classList.toggle('collapsed');
      toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      panelState.textContent = collapsed ? '展开' : '收起';
    });

    function bindRange(id, key, valueId, digits) {
      const input = document.getElementById(id);
      const label = document.getElementById(valueId);
      input.addEventListener('input', function () {
        state[key] = Number(input.value);
        label.textContent = state[key].toFixed(digits);
      });
    }

    bindRange('massRange', 'mass', 'massValue', 2);
    bindRange('spinRange', 'spin', 'spinValue', 2);
    bindRange('exposureRange', 'exposure', 'exposureValue', 2);

    const autoBtn = document.getElementById('autoOrbit');
    autoBtn.addEventListener('click', function () {
      cameraApi.setAutoOrbit(state.camera, !state.camera.autoOrbit);
      autoBtn.classList.toggle('active', state.camera.autoOrbit);
      autoBtn.textContent = state.camera.autoOrbit ? '自动环绕：开' : '自动环绕：关';
    });

    document.getElementById('schemes').addEventListener('click', function (event) {
      const btn = event.target.closest('button[data-scheme]');
      if (!btn) return;
      state.scheme = Number(btn.getAttribute('data-scheme'));
      Array.prototype.forEach.call(document.querySelectorAll('#schemes button'), function (el) {
        el.classList.toggle('active', el === btn);
      });
    });
  }

  function bindPointer() {
    let lastX = 0;
    let lastY = 0;

    canvas.addEventListener('pointerdown', function (event) {
      if (event.button !== 0) return;
      state.camera.dragging = true;
      canvas.classList.add('dragging');
      lastX = event.clientX;
      lastY = event.clientY;
      canvas.setPointerCapture(event.pointerId);
    });

    canvas.addEventListener('pointermove', function (event) {
      if (!state.camera.dragging) return;
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      cameraApi.orbitBy(state.camera, dx * 0.005, -dy * 0.005);
    });

    function endDrag(event) {
      state.camera.dragging = false;
      canvas.classList.remove('dragging');
      if (event && event.pointerId != null) {
        try { canvas.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
      }
    }

    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', function (event) {
      event.preventDefault();
      cameraApi.zoomBy(state.camera, event.deltaY * 0.0012);
    }, { passive: false });
  }

  bindUi();
  bindPointer();
  resize();
  window.addEventListener('resize', resize);

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    state.time += dt;
    cameraApi.updateCamera(state.camera, dt);
    renderer.draw(state);
    state.frames += 1;
    if (now - state.lastFpsTime >= 500) {
      state.fps = (state.frames * 1000) / (now - state.lastFpsTime);
      state.frames = 0;
      state.lastFpsTime = now;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__GARGANTUA__ = {
    ready: true,
    error: '',
    phase: 1,
    getState: function () {
      const basis = cameraApi.cameraBasis(state.camera);
      return {
        time: state.time,
        mass: state.mass,
        spin: state.spin,
        exposure: state.exposure,
        bloom: state.bloom,
        scheme: state.scheme,
        fps: state.fps,
        compileOk: state.compileOk,
        camera: {
          yaw: state.camera.yaw,
          pitch: state.camera.pitch,
          distance: state.camera.distance,
          autoOrbit: state.camera.autoOrbit
        },
        view: {
          cssWidth: renderer.view.cssWidth,
          cssHeight: renderer.view.cssHeight,
          dpr: renderer.view.dpr,
          pixelW: renderer.view.pixelW,
          pixelH: renderer.view.pixelH
        },
        position: basis.position
      };
    },
    setParam: function (key, value) {
      if (key === 'mass' || key === 'spin' || key === 'exposure' || key === 'bloom' || key === 'scheme') {
        state[key] = Number(value);
      }
      if (key === 'autoOrbit') cameraApi.setAutoOrbit(state.camera, Boolean(value));
      if (key === 'yaw') {
        state.camera.yaw = Number(value);
        state.camera.targetYaw = Number(value);
      }
      if (key === 'pitch') {
        state.camera.pitch = cameraApi.clampPitch(Number(value));
        state.camera.targetPitch = state.camera.pitch;
      }
      if (key === 'distance') {
        state.camera.distance = cameraApi.clampDistance(Number(value));
        state.camera.targetDistance = state.camera.distance;
      }
    },
    sampleCanvas: function () {
      renderer.draw(state);
      const pixels = renderer.readPixels();
      let sum = 0;
      let max = 0;
      let dark = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const lum = pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722;
        sum += lum;
        if (lum > max) max = lum;
        if (lum < 8) dark += 1;
      }
      const count = pixels.length / 4;
      const cx = Math.floor(renderer.view.pixelW / 2);
      const cy = Math.floor(renderer.view.pixelH / 2);
      const idx = (cy * renderer.view.pixelW + cx) * 4;
      return {
        mean: sum / count,
        max: max,
        darkRatio: dark / count,
        center: [pixels[idx], pixels[idx + 1], pixels[idx + 2]],
        width: renderer.view.pixelW,
        height: renderer.view.pixelH
      };
    }
  };
})();
