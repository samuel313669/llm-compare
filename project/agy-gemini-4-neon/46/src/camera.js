(function (root) {
  'use strict';

  var TWO_PI = Math.PI * 2.0;
  var MAX_PITCH = Math.PI * 0.485;

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  /**
   * Spherical Y-up 3D Mandelbulb Distance Estimator (matches tests/test_math.py).
   * Returns a non-negative finite distance estimate (never NaN or Infinity).
   *
   * @param {number} px
   * @param {number} py
   * @param {number} pz
   * @param {number} [power=8.0]
   * @returns {number}
   */
  function estimateMandelbulbDE(px, py, pz, power) {
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) {
      return 0.0;
    }

    var p = Number.isFinite(power) ? Math.max(1.0, power) : 8.0;
    var iterations = 10;
    var bailout = 2.5;

    var zx = px;
    var zy = py;
    var zz = pz;
    var dr = 1.0;
    var r = 0.0;

    for (var i = 0; i < iterations; i++) {
      var r2 = zx * zx + zy * zy + zz * zz;
      r = Math.sqrt(r2);
      if (r > bailout) {
        break;
      }
      if (r < 1e-8) {
        zx = px;
        zy = py;
        zz = pz;
        continue;
      }

      var cosTheta = zy / r;
      if (cosTheta > 1.0) cosTheta = 1.0;
      else if (cosTheta < -1.0) cosTheta = -1.0;

      var theta = Math.acos(cosTheta);
      var phi = Math.atan2(zz, zx);

      dr = Math.pow(r, p - 1.0) * p * dr + 1.0;

      var zr = Math.pow(r, p);
      theta *= p;
      phi *= p;

      var sinT = Math.sin(theta);
      zx = zr * sinT * Math.cos(phi) + px;
      zy = zr * Math.cos(theta) + py;
      zz = zr * sinT * Math.sin(phi) + pz;

      if (
        !Number.isFinite(zx) ||
        !Number.isFinite(zy) ||
        !Number.isFinite(zz) ||
        !Number.isFinite(dr)
      ) {
        return 0.0;
      }
    }

    if (!Number.isFinite(r) || r <= 1.0 || !Number.isFinite(dr) || dr <= 0.0) {
      return 0.0;
    }

    var de = (0.5 * Math.log(r) * r) / dr;
    if (!Number.isFinite(de) || de < 0.0) {
      return 0.0;
    }
    return de;
  }

  /**
   * Creates an interactive spherical orbit / deep-canyon zoom / off-center pan
   * camera controller with exponential inertia and smart fractal surface guard.
   *
   * @param {HTMLCanvasElement|null} canvas
   * @param {Object} [options]
   */
  function createCameraController(canvas, options) {
    var opts = options || {};

    // Sculptural hero framing defaults
    var initialYaw = Number.isFinite(opts.yaw) ? opts.yaw : 0.58;
    var initialPitch = clamp(
      Number.isFinite(opts.pitch) ? opts.pitch : 0.28,
      -MAX_PITCH,
      MAX_PITCH
    );
    var initialRadius = Number.isFinite(opts.radius) ? opts.radius : 3.22;
    var initialTarget =
      Array.isArray(opts.target) && opts.target.length === 3
        ? [
            Number.isFinite(opts.target[0]) ? opts.target[0] : 0.0,
            Number.isFinite(opts.target[1]) ? opts.target[1] : 0.0,
            Number.isFinite(opts.target[2]) ? opts.target[2] : 0.0,
          ]
        : [0.0, 0.0, 0.0];

    var fov = Number.isFinite(opts.fov) ? opts.fov : 0.785398; // 45 deg
    var baseMinRadius = Number.isFinite(opts.minRadius) ? opts.minRadius : 0.42;
    var offCenterMinRadius = Number.isFinite(opts.offCenterMinRadius)
      ? opts.offCenterMinRadius
      : 0.12;
    var maxRadius = Number.isFinite(opts.maxRadius) ? opts.maxRadius : 5.5;
    var maxTargetRadius = Number.isFinite(opts.maxTargetRadius)
      ? opts.maxTargetRadius
      : 1.35;

    var damping = Number.isFinite(opts.damping) ? Math.max(0.5, opts.damping) : 10.0;
    var orbitSensitivity = Number.isFinite(opts.orbitSpeed) ? opts.orbitSpeed : 0.0055;
    var panSensitivity = Number.isFinite(opts.panSpeed) ? opts.panSpeed : 0.0014;
    var zoomSensitivity = Number.isFinite(opts.zoomSensitivity)
      ? opts.zoomSensitivity
      : 0.0012;
    var autoOrbitSpeed = Number.isFinite(opts.autoOrbitSpeed)
      ? opts.autoOrbitSpeed
      : 0.14;
    var safeSurfaceDist = Number.isFinite(opts.minSurfaceDist)
      ? opts.minSurfaceDist
      : 0.035;
    var hardSurfaceFloor = Math.min(safeSurfaceDist * 0.35, 0.012);

    // Damped current state
    var yaw = initialYaw;
    var pitch = initialPitch;
    var target = [initialTarget[0], initialTarget[1], initialTarget[2]];
    var targetTarget = [target[0], target[1], target[2]];

    // Desired target state
    var targetYaw = yaw;
    var targetPitch = pitch;
    var radius = initialRadius;
    var targetRadius = initialRadius;

    // Derived camera state
    var camPos = [0.0, 0.0, 0.0];
    var camUp = [0.0, 1.0, 0.0];
    var powerHint = Number.isFinite(opts.powerHint) ? clamp(opts.powerHint, 1.0, 20.0) : 8.0;
    var surfaceDist = 0.0;

    // Auto-orbit state
    var autoOrbit = Boolean(opts.autoOrbit);
    var autoOrbitFactor = autoOrbit ? 1.0 : 0.0;

    // Pointer / touch interaction state
    var destroyed = false;
    var dragMode = 'none'; // 'none' | 'orbit' | 'pan' | 'pinch'
    var isDragging = false;
    var lastX = 0.0;
    var lastY = 0.0;
    var lastPinchDist = 0.0;
    var lastMidX = 0.0;
    var lastMidY = 0.0;
    var previousCursor = null;

    function clampTargetVec(vec) {
      var len = Math.sqrt(vec[0] * vec[0] + vec[1] * vec[1] + vec[2] * vec[2]);
      if (len > maxTargetRadius && len > 0.0) {
        var s = maxTargetRadius / len;
        vec[0] *= s;
        vec[1] *= s;
        vec[2] *= s;
      }
    }

    function getEffectiveMinRadius() {
      var tx = targetTarget[0];
      var ty = targetTarget[1];
      var tz = targetTarget[2];
      var distFromOrigin = Math.sqrt(tx * tx + ty * ty + tz * tz);
      // Smoothly unlock closer orbiting (down to 0.12) when panning off-center into canyons/spires
      var t = clamp((distFromOrigin - 0.05) / 0.45, 0.0, 1.0);
      var smooth = t * t * (3.0 - 2.0 * t);
      return baseMinRadius + (offCenterMinRadius - baseMinRadius) * smooth;
    }

    function getCanyonAngularScale() {
      if (radius >= 1.35) {
        return 1.0;
      }
      var ratio = clamp(radius / 1.35, 0.0, 1.0);
      return 0.22 + 0.78 * Math.pow(ratio, 0.85);
    }

    function computeCameraBasis(curYaw, curPitch) {
      var cosPitch = Math.cos(curPitch);
      var sinPitch = Math.sin(curPitch);
      var sinYaw = Math.sin(curYaw);
      var cosYaw = Math.cos(curYaw);

      return {
        // Unit vector from target to camera
        dirX: cosPitch * sinYaw,
        dirY: sinPitch,
        dirZ: cosPitch * cosYaw,
        // Camera right vector: normalize(cross(forward, worldUp))
        rightX: cosYaw,
        rightY: 0.0,
        rightZ: -sinYaw,
        // Camera true up vector: cross(right, forward)
        upX: -sinPitch * sinYaw,
        upY: cosPitch,
        upZ: -sinPitch * cosYaw,
      };
    }

    function syncCamPosAndSurface() {
      var basis = computeCameraBasis(yaw, pitch);
      camPos[0] = target[0] + radius * basis.dirX;
      camPos[1] = target[1] + radius * basis.dirY;
      camPos[2] = target[2] + radius * basis.dirZ;
      surfaceDist = estimateMandelbulbDE(camPos[0], camPos[1], camPos[2], powerHint);
    }

    function setCursor(value) {
      if (canvas && canvas.style) {
        canvas.style.cursor = value;
      }
    }

    /**
     * Pan the camera look-at target along the camera's right and up axes
     * (in world units, clamped within |target| <= 1.35).
     *
     * @param {number} dx - Offset along camera right vector
     * @param {number} dy - Offset along camera up vector
     * @param {boolean} [immediate=false]
     */
    function panBy(dx, dy, immediate) {
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
        return;
      }
      var basis = computeCameraBasis(yaw, pitch);
      targetTarget[0] += dx * basis.rightX + dy * basis.upX;
      targetTarget[1] += dx * basis.rightY + dy * basis.upY;
      targetTarget[2] += dx * basis.rightZ + dy * basis.upZ;
      clampTargetVec(targetTarget);

      if (immediate) {
        target[0] = targetTarget[0];
        target[1] = targetTarget[1];
        target[2] = targetTarget[2];
        targetRadius = clamp(targetRadius, getEffectiveMinRadius(), maxRadius);
        radius = clamp(radius, getEffectiveMinRadius(), maxRadius);
        syncCamPosAndSurface();
      }
    }

    /**
     * Orbit camera target angles by delta yaw/pitch in radians.
     *
     * @param {number} dYaw
     * @param {number} dPitch
     * @param {boolean} [immediate=false]
     */
    function orbitBy(dYaw, dPitch, immediate) {
      if (Number.isFinite(dYaw)) {
        targetYaw += dYaw;
      }
      if (Number.isFinite(dPitch)) {
        targetPitch = clamp(targetPitch + dPitch, -MAX_PITCH, MAX_PITCH);
      }
      if (immediate) {
        yaw = targetYaw;
        pitch = targetPitch;
        syncCamPosAndSurface();
      }
    }

    /**
     * Multiply targetRadius by factor and clamp to safe range.
     *
     * @param {number} factor - Values < 1 zoom in, values > 1 zoom out
     * @param {boolean} [immediate=false]
     */
    function zoomBy(factor, immediate) {
      if (!Number.isFinite(factor) || factor <= 0.0) {
        return;
      }
      var minR = getEffectiveMinRadius();
      targetRadius = clamp(targetRadius * factor, minR, maxRadius);
      if (immediate) {
        radius = targetRadius;
        syncCamPosAndSurface();
      }
    }

    /**
     * Reset camera back to sculptural hero framing.
     *
     * @param {boolean} [immediate=false]
     */
    function reset(immediate) {
      // Wrap current yaw to the shortest angular arc toward initialYaw to prevent multi-turn unwind
      var diff = ((yaw - initialYaw) % TWO_PI + TWO_PI) % TWO_PI;
      if (diff > Math.PI) {
        diff -= TWO_PI;
      }
      yaw = initialYaw + diff;

      targetYaw = initialYaw;
      targetPitch = initialPitch;
      targetTarget[0] = initialTarget[0];
      targetTarget[1] = initialTarget[1];
      targetTarget[2] = initialTarget[2];
      clampTargetVec(targetTarget);
      targetRadius = clamp(initialRadius, getEffectiveMinRadius(), maxRadius);

      if (immediate) {
        yaw = targetYaw;
        pitch = targetPitch;
        radius = targetRadius;
        target[0] = targetTarget[0];
        target[1] = targetTarget[1];
        target[2] = targetTarget[2];
        syncCamPosAndSurface();
      }
    }

    function setAutoOrbit(enabled) {
      autoOrbit = Boolean(enabled);
      if (!autoOrbit) {
        autoOrbitFactor = 0.0;
      }
    }

    function getAutoOrbit() {
      return autoOrbit;
    }

    function setPowerHint(power) {
      if (Number.isFinite(power)) {
        powerHint = clamp(power, 1.0, 20.0);
        surfaceDist = estimateMandelbulbDE(camPos[0], camPos[1], camPos[2], powerHint);
      }
    }

    /**
     * Advance smooth exponential damping, auto-orbit, and fractal proximity guard.
     *
     * @param {number} dt - Frame delta time in seconds (clamped to [0, 0.1])
     */
    function update(dt) {
      var safeDt = Number.isFinite(dt) ? clamp(dt, 0.0, 0.1) : 0.0;

      // Optional turntable auto-orbit, paused cleanly while user drags
      if (autoOrbit && !isDragging) {
        autoOrbitFactor += (1.0 - autoOrbitFactor) * (1.0 - Math.exp(-3.0 * safeDt));
        targetYaw += autoOrbitSpeed * autoOrbitFactor * safeDt;
      } else {
        autoOrbitFactor = 0.0;
      }

      // Keep target parameters strictly within bounds
      clampTargetVec(targetTarget);
      targetPitch = clamp(targetPitch, -MAX_PITCH, MAX_PITCH);
      var minR = getEffectiveMinRadius();
      targetRadius = clamp(targetRadius, minR, maxRadius);

      // Exponential inertia damping
      var alpha = 1.0 - Math.exp(-damping * safeDt);
      yaw += (targetYaw - yaw) * alpha;
      pitch += (targetPitch - pitch) * alpha;
      radius += (targetRadius - radius) * alpha;
      target[0] += (targetTarget[0] - target[0]) * alpha;
      target[1] += (targetTarget[1] - target[1]) * alpha;
      target[2] += (targetTarget[2] - target[2]) * alpha;

      syncCamPosAndSurface();

      // Smart Surface Proximity Guard: glide smoothly over fractal terrain and never clip inside
      var guardSteps = 0;
      while (surfaceDist < hardSurfaceFloor && radius < maxRadius && guardSteps < 48) {
        var escapeStep = Math.max(safeSurfaceDist - surfaceDist, 0.035);
        radius = Math.min(maxRadius, radius + escapeStep);
        syncCamPosAndSurface();
        guardSteps++;
      }

      if (surfaceDist < safeSurfaceDist && radius < maxRadius) {
        var deficit = safeSurfaceDist - surfaceDist;
        var cushionAlpha = Math.max(1.0 - Math.exp(-16.0 * safeDt), 0.22);
        radius = Math.min(maxRadius, radius + deficit * cushionAlpha);
        syncCamPosAndSurface();
      }

      // Sync targetRadius outward when proximity guard engages to eliminate jitter/bouncing
      if (guardSteps > 0 || surfaceDist < safeSurfaceDist) {
        var safeTargetR = radius + Math.max(0.0, safeSurfaceDist - surfaceDist) * 0.5;
        if (targetRadius < safeTargetR) {
          targetRadius = Math.min(maxRadius, safeTargetR);
        }
      }
    }

    function getUniformData() {
      return {
        camPos: [camPos[0], camPos[1], camPos[2]],
        camTarget: [target[0], target[1], target[2]],
        camUp: [camUp[0], camUp[1], camUp[2]],
        fov: fov,
        radius: radius,
        yaw: yaw,
        pitch: pitch,
        surfaceDist: surfaceDist,
      };
    }

    // -------------------------------------------------------------------------
    // Input Event Handlers (Mouse, Wheel, Touch, Double-Click)
    // -------------------------------------------------------------------------

    function applyScreenDragOrbit(dxPx, dyPx) {
      var angSpeed = orbitSensitivity * getCanyonAngularScale();
      targetYaw -= dxPx * angSpeed;
      targetPitch = clamp(targetPitch + dyPx * angSpeed, -MAX_PITCH, MAX_PITCH);
    }

    function applyScreenDragPan(dxPx, dyPx) {
      var scale = radius * panSensitivity;
      // Dragging pointer right pulls sculpture right -> target shifts along -right
      // Dragging pointer down pulls sculpture down -> target shifts along +up
      panBy(-dxPx * scale, dyPx * scale, false);
    }

    function onMouseDown(e) {
      if (destroyed) return;
      if (e.button === 0 && !e.shiftKey) {
        dragMode = 'orbit';
      } else if (e.button === 2 || e.button === 1 || (e.button === 0 && e.shiftKey)) {
        dragMode = 'pan';
      } else {
        return;
      }

      e.preventDefault();
      isDragging = true;
      autoOrbitFactor = 0.0;
      lastX = e.clientX;
      lastY = e.clientY;
      setCursor('grabbing');
    }

    function onMouseMove(e) {
      if (destroyed || !isDragging || (dragMode !== 'orbit' && dragMode !== 'pan')) {
        return;
      }
      var dx = e.clientX - lastX;
      var dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;

      if (dragMode === 'orbit') {
        applyScreenDragOrbit(dx, dy);
      } else if (dragMode === 'pan') {
        applyScreenDragPan(dx, dy);
      }
    }

    function endDrag() {
      if (!isDragging) return;
      isDragging = false;
      dragMode = 'none';
      setCursor('grab');
    }

    function onWheel(e) {
      if (destroyed) return;
      e.preventDefault();

      var delta = e.deltaY;
      if (!Number.isFinite(delta) || delta === 0) {
        return;
      }

      // Normalize WheelEvent.deltaMode: 0 = pixel, 1 = line, 2 = page
      if (e.deltaMode === 1) {
        delta *= 24.0;
      } else if (e.deltaMode === 2) {
        var pageHeight = canvas && canvas.clientHeight ? canvas.clientHeight : 600.0;
        delta *= Math.max(pageHeight * 0.5, 240.0);
      }

      // Boost subtle trackpad pinch-zoom wheel events (ctrlKey)
      if (e.ctrlKey) {
        delta *= 3.0;
      }

      delta = clamp(delta, -250.0, 250.0);
      var factor = Math.exp(delta * zoomSensitivity);
      zoomBy(factor, false);
    }

    function onContextMenu(e) {
      if (destroyed) return;
      e.preventDefault();
    }

    function onDblClick(e) {
      if (destroyed) return;
      e.preventDefault();
      reset(false);
    }

    function getTouchPinchMetrics(touches) {
      var t0 = touches[0];
      var t1 = touches[1];
      var dx = t1.clientX - t0.clientX;
      var dy = t1.clientY - t0.clientY;
      return {
        dist: Math.sqrt(dx * dx + dy * dy),
        midX: 0.5 * (t0.clientX + t1.clientX),
        midY: 0.5 * (t0.clientY + t1.clientY),
      };
    }

    function onTouchStart(e) {
      if (destroyed || !e.touches || e.touches.length === 0) return;
      e.preventDefault();
      isDragging = true;
      autoOrbitFactor = 0.0;

      if (e.touches.length === 1) {
        dragMode = 'orbit';
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
      } else {
        dragMode = 'pinch';
        var metrics = getTouchPinchMetrics(e.touches);
        lastPinchDist = metrics.dist;
        lastMidX = metrics.midX;
        lastMidY = metrics.midY;
      }
    }

    function onTouchMove(e) {
      if (destroyed || !e.touches || e.touches.length === 0) return;
      e.preventDefault();

      if (e.touches.length === 1 && dragMode === 'orbit') {
        var t = e.touches[0];
        var dx = t.clientX - lastX;
        var dy = t.clientY - lastY;
        lastX = t.clientX;
        lastY = t.clientY;
        applyScreenDragOrbit(dx, dy);
      } else if (e.touches.length >= 2) {
        var metrics = getTouchPinchMetrics(e.touches);
        if (dragMode !== 'pinch') {
          dragMode = 'pinch';
          lastPinchDist = metrics.dist;
          lastMidX = metrics.midX;
          lastMidY = metrics.midY;
          return;
        }

        if (lastPinchDist > 4.0 && metrics.dist > 4.0) {
          var pinchFactor = clamp(lastPinchDist / metrics.dist, 0.75, 1.35);
          zoomBy(pinchFactor, false);
        }

        var mdx = metrics.midX - lastMidX;
        var mdy = metrics.midY - lastMidY;
        applyScreenDragPan(mdx, mdy);

        lastPinchDist = metrics.dist;
        lastMidX = metrics.midX;
        lastMidY = metrics.midY;
      }
    }

    function onTouchEnd(e) {
      if (destroyed) return;
      if (!e.touches || e.touches.length === 0) {
        isDragging = false;
        dragMode = 'none';
      } else if (e.touches.length === 1) {
        // Seamlessly continue 1-finger orbit without jump when lifting second finger
        dragMode = 'orbit';
        lastX = e.touches[0].clientX;
        lastY = e.touches[0].clientY;
      } else {
        dragMode = 'pinch';
        var metrics = getTouchPinchMetrics(e.touches);
        lastPinchDist = metrics.dist;
        lastMidX = metrics.midX;
        lastMidY = metrics.midY;
      }
    }

    // Bind listeners
    var hasCanvas = Boolean(canvas && typeof canvas.addEventListener === 'function');
    var hasWindow = typeof window !== 'undefined' && typeof window.addEventListener === 'function';

    if (hasCanvas) {
      if (canvas.style) {
        previousCursor = canvas.style.cursor;
        canvas.style.cursor = 'grab';
      }
      canvas.addEventListener('mousedown', onMouseDown);
      canvas.addEventListener('wheel', onWheel, { passive: false });
      canvas.addEventListener('contextmenu', onContextMenu);
      canvas.addEventListener('dblclick', onDblClick);
      canvas.addEventListener('touchstart', onTouchStart, { passive: false });
      canvas.addEventListener('touchmove', onTouchMove, { passive: false });
      canvas.addEventListener('touchend', onTouchEnd);
      canvas.addEventListener('touchcancel', onTouchEnd);
    }

    if (hasCanvas && hasWindow) {
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', endDrag);
      window.addEventListener('blur', endDrag);
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true;
      isDragging = false;
      dragMode = 'none';

      if (hasCanvas) {
        canvas.removeEventListener('mousedown', onMouseDown);
        canvas.removeEventListener('wheel', onWheel, { passive: false });
        canvas.removeEventListener('contextmenu', onContextMenu);
        canvas.removeEventListener('dblclick', onDblClick);
        canvas.removeEventListener('touchstart', onTouchStart, { passive: false });
        canvas.removeEventListener('touchmove', onTouchMove, { passive: false });
        canvas.removeEventListener('touchend', onTouchEnd);
        canvas.removeEventListener('touchcancel', onTouchEnd);
        if (canvas.style && previousCursor !== null) {
          canvas.style.cursor = previousCursor;
        }
      }

      if (hasCanvas && hasWindow) {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', endDrag);
        window.removeEventListener('blur', endDrag);
      }
    }

    // Clamp initial target & radius and compute initial camPos / surfaceDist
    clampTargetVec(target);
    clampTargetVec(targetTarget);
    radius = clamp(initialRadius, getEffectiveMinRadius(), maxRadius);
    targetRadius = radius;
    syncCamPosAndSurface();

    return {
      update: update,
      getUniformData: getUniformData,
      setAutoOrbit: setAutoOrbit,
      getAutoOrbit: getAutoOrbit,
      setPowerHint: setPowerHint,
      reset: reset,
      zoomBy: zoomBy,
      orbitBy: orbitBy,
      panBy: panBy,
      destroy: destroy,
    };
  }

  root.MandelbulbCamera = {
    createCameraController: createCameraController,
    estimateMandelbulbDE: estimateMandelbulbDE,
  };
})(typeof window !== 'undefined' ? window : globalThis);
