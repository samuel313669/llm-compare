(() => {
  'use strict';

  const TWO_PI = Math.PI * 2;
  const EMPTY_ARRAY = Object.freeze([]);
  const MIN_CIRCLE_SCREEN_RADIUS = 0.65;
  const MIN_VECTOR_SCREEN_RADIUS = 1.2;
  const MIN_ARROW_SCREEN_RADIUS = 7;
  const MIN_JOINT_SCREEN_RADIUS = 8;

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function isFinitePoint(pt) {
    return (
      pt !== null &&
      pt !== undefined &&
      Number.isFinite(pt.x) &&
      Number.isFinite(pt.y)
    );
  }

  function sanitizeCamera(camera) {
    const x = Number.isFinite(camera && camera.x) ? camera.x : 0;
    const y = Number.isFinite(camera && camera.y) ? camera.y : 0;
    const zoom =
      Number.isFinite(camera && camera.zoom) && camera.zoom > 1e-6
        ? camera.zoom
        : 1;
    return { x, y, zoom };
  }

  function sanitizeViewport(viewport) {
    const width =
      Number.isFinite(viewport && viewport.width) && viewport.width > 0
        ? viewport.width
        : 0;
    const height =
      Number.isFinite(viewport && viewport.height) && viewport.height > 0
        ? viewport.height
        : 0;
    const dpr =
      Number.isFinite(viewport && viewport.dpr) && viewport.dpr > 0
        ? viewport.dpr
        : 1;
    const centerYOffset = Number.isFinite(viewport && viewport.centerYOffset)
      ? viewport.centerYOffset
      : 0;
    return { width, height, dpr, centerYOffset };
  }

  function worldToScreen(wx, wy, camera, viewport) {
    const cam = sanitizeCamera(camera);
    const vp = sanitizeViewport(viewport);
    const safeWx = Number.isFinite(wx) ? wx : 0;
    const safeWy = Number.isFinite(wy) ? wy : 0;
    const cx = vp.width * 0.5;
    const cy = vp.height * 0.5 + vp.centerYOffset;
    return {
      x: cx + (safeWx - cam.x) * cam.zoom,
      y: cy + (safeWy - cam.y) * cam.zoom,
    };
  }

  function screenToWorld(sx, sy, camera, viewport) {
    const cam = sanitizeCamera(camera);
    const vp = sanitizeViewport(viewport);
    const safeSx = Number.isFinite(sx) ? sx : 0;
    const safeSy = Number.isFinite(sy) ? sy : 0;
    const cx = vp.width * 0.5;
    const cy = vp.height * 0.5 + vp.centerYOffset;
    return {
      x: cam.x + (safeSx - cx) / cam.zoom,
      y: cam.y + (safeSy - cy) / cam.zoom,
    };
  }

  function computeFitZoom(viewport, targetRadius = 180) {
    const vp = sanitizeViewport(viewport);
    if (vp.width <= 0 || vp.height <= 0) return 1;

    const r =
      Number.isFinite(targetRadius) && targetRadius > 1e-6
        ? targetRadius
        : 180;

    const defaultTop = Math.min(vp.height * 0.14, clamp(vp.height * 0.1, 56, 84));
    const defaultBottom = Math.min(
      vp.height * 0.18,
      clamp(vp.height * 0.14, 88, 128)
    );
    const topPad = Number.isFinite(viewport && viewport.topClearance)
      ? Math.max(0, viewport.topClearance)
      : defaultTop;
    const bottomPad = Number.isFinite(viewport && viewport.bottomClearance)
      ? Math.max(0, viewport.bottomClearance)
      : defaultBottom;
    const sidePad = clamp(vp.width * 0.06, 20, 72);

    const cy = vp.height * 0.5 + vp.centerYOffset;
    const topRoom = cy - topPad;
    const bottomRoom = vp.height - bottomPad - cy;
    const halfAvailH = Math.max(vp.height * 0.21, Math.min(topRoom, bottomRoom));
    const halfAvailW = Math.max(vp.width * 0.25, vp.width * 0.5 - sidePad);

    // Pad beyond targetRadius so the outermost swinging epicycles remain visible.
    const effectiveRadius = r * 1.32;
    const rawZoom = Math.min(halfAvailW, halfAvailH) / effectiveRadius;
    return clamp(rawZoom, 0.08, 6);
  }

  function setScreenTransform(ctx, vp) {
    ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
  }

  function setWorldTransform(ctx, vp, cam) {
    const cx = vp.width * 0.5;
    const cy = vp.height * 0.5 + vp.centerYOffset;
    ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
    ctx.translate(cx, cy);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
  }

  function chooseGridSpacing(zoom) {
    const rawStep = 48 / zoom;
    const exp = Math.floor(Math.log10(rawStep));
    const base = Math.pow(10, exp);
    const norm = rawStep / base;
    let minorStep;
    let majorEvery;

    if (norm <= 1) {
      minorStep = base;
      majorEvery = 5;
    } else if (norm <= 2) {
      minorStep = 2 * base;
      majorEvery = 5;
    } else if (norm <= 5) {
      minorStep = 5 * base;
      majorEvery = 4;
    } else {
      minorStep = 10 * base;
      majorEvery = 5;
    }

    return { minorStep, majorEvery };
  }

  function drawBackground(ctx, vp, cam, dc) {
    setScreenTransform(ctx, vp);
    const cx = vp.width * 0.5;
    const cy = vp.height * 0.5 + vp.centerYOffset;
    const maxDim = Math.max(vp.width, vp.height);

    const vignette = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxDim * 0.72);
    vignette.addColorStop(0, '#0d172d');
    vignette.addColorStop(0.52, '#070d1b');
    vignette.addColorStop(1, '#040710');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, vp.width, vp.height);

    const anchorX = dc ? dc.re : 0;
    const anchorY = dc ? dc.im : 0;
    const anchor = worldToScreen(anchorX, anchorY, cam, vp);
    if (
      anchor.x > -maxDim &&
      anchor.x < vp.width + maxDim &&
      anchor.y > -maxDim &&
      anchor.y < vp.height + maxDim
    ) {
      const ambientR = clamp(maxDim * 0.34, 160, 480);
      const glow = ctx.createRadialGradient(
        anchor.x,
        anchor.y,
        0,
        anchor.x,
        anchor.y,
        ambientR
      );
      glow.addColorStop(0, 'rgba(38, 92, 190, 0.11)');
      glow.addColorStop(0.45, 'rgba(22, 56, 128, 0.055)');
      glow.addColorStop(1, 'rgba(10, 22, 50, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, vp.width, vp.height);
    }
  }

  function drawGrid(ctx, vp, cam) {
    setScreenTransform(ctx, vp);

    const topLeft = screenToWorld(0, 0, cam, vp);
    const bottomRight = screenToWorld(vp.width, vp.height, cam, vp);
    const minWx = Math.min(topLeft.x, bottomRight.x);
    const maxWx = Math.max(topLeft.x, bottomRight.x);
    const minWy = Math.min(topLeft.y, bottomRight.y);
    const maxWy = Math.max(topLeft.y, bottomRight.y);

    const { minorStep, majorEvery } = chooseGridSpacing(cam.zoom);
    if (!Number.isFinite(minorStep) || minorStep <= 0) return;

    const iStartX = Math.floor(minWx / minorStep);
    const iEndX = Math.ceil(maxWx / minorStep);
    const iStartY = Math.floor(minWy / minorStep);
    const iEndY = Math.ceil(maxWy / minorStep);

    // Guard against pathological ranges if zoom is extremely small.
    if (iEndX - iStartX > 400 || iEndY - iStartY > 400) return;

    const cx = vp.width * 0.5;
    const cy = vp.height * 0.5 + vp.centerYOffset;
    const snap = (v) => Math.round(v) + 0.5;

    ctx.lineWidth = 1;
    ctx.setLineDash([]);

    // Minor grid lines.
    ctx.beginPath();
    for (let i = iStartX; i <= iEndX; i += 1) {
      if (i === 0 || i % majorEvery === 0) continue;
      const sx = snap(cx + (i * minorStep - cam.x) * cam.zoom);
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, vp.height);
    }
    for (let j = iStartY; j <= iEndY; j += 1) {
      if (j === 0 || j % majorEvery === 0) continue;
      const sy = snap(cy + (j * minorStep - cam.y) * cam.zoom);
      ctx.moveTo(0, sy);
      ctx.lineTo(vp.width, sy);
    }
    ctx.strokeStyle = 'rgba(104, 148, 224, 0.055)';
    ctx.stroke();

    // Major grid lines.
    ctx.beginPath();
    for (let i = iStartX; i <= iEndX; i += 1) {
      if (i === 0 || i % majorEvery !== 0) continue;
      const sx = snap(cx + (i * minorStep - cam.x) * cam.zoom);
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, vp.height);
    }
    for (let j = iStartY; j <= iEndY; j += 1) {
      if (j === 0 || j % majorEvery !== 0) continue;
      const sy = snap(cy + (j * minorStep - cam.y) * cam.zoom);
      ctx.moveTo(0, sy);
      ctx.lineTo(vp.width, sy);
    }
    ctx.strokeStyle = 'rgba(104, 148, 224, 0.11)';
    ctx.stroke();

    // Main X/Y blueprint axes.
    const originX = cx - cam.x * cam.zoom;
    const originY = cy - cam.y * cam.zoom;
    const hasAxisX = originY >= -1 && originY <= vp.height + 1;
    const hasAxisY = originX >= -1 && originX <= vp.width + 1;

    if (hasAxisX || hasAxisY) {
      ctx.beginPath();
      if (hasAxisX) {
        const sy = snap(originY);
        ctx.moveTo(0, sy);
        ctx.lineTo(vp.width, sy);
      }
      if (hasAxisY) {
        const sx = snap(originX);
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, vp.height);
      }
      ctx.strokeStyle = 'rgba(128, 178, 255, 0.19)';
      ctx.stroke();
    }

    // Crisp origin crosshair ring at world (0, 0).
    if (
      originX >= -20 &&
      originX <= vp.width + 20 &&
      originY >= -20 &&
      originY <= vp.height + 20
    ) {
      ctx.beginPath();
      ctx.arc(originX, originY, 4.5, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(148, 198, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(originX, originY, 1.5, 0, TWO_PI);
      ctx.fillStyle = 'rgba(170, 212, 255, 0.42)';
      ctx.fill();
    }
  }

  function drawGuide(ctx, vp, cam, guidePoints) {
    if (!guidePoints || guidePoints.length < 2) return;

    setWorldTransform(ctx, vp, cam);
    ctx.beginPath();
    let started = false;
    let count = 0;

    for (let i = 0; i < guidePoints.length; i += 1) {
      const pt = guidePoints[i];
      if (!isFinitePoint(pt)) {
        started = false;
        continue;
      }
      if (!started) {
        ctx.moveTo(pt.x, pt.y);
        started = true;
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
      count += 1;
    }

    if (count < 2) return;
    ctx.closePath();
    ctx.strokeStyle = 'rgba(108, 184, 255, 0.16)';
    ctx.lineWidth = 1.2 / cam.zoom;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([5 / cam.zoom, 5 / cam.zoom]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawCircles(ctx, vp, cam, chain) {
    if (chain.length === 0) return;

    setWorldTransform(ctx, vp, cam);
    ctx.setLineDash([]);

    const midLow = [];
    const midHigh = [];
    const tiny = [];
    const joints = [];

    for (let i = 0; i < chain.length; i += 1) {
      const seg = chain[i];
      if (!seg) continue;
      const x0 = seg.x0;
      const y0 = seg.y0;
      const radius = seg.radius;
      if (
        !Number.isFinite(x0) ||
        !Number.isFinite(y0) ||
        !Number.isFinite(radius) ||
        radius <= 0
      ) {
        continue;
      }

      const sr = radius * cam.zoom;
      if (sr < MIN_CIRCLE_SCREEN_RADIUS) continue;

      if (sr >= MIN_JOINT_SCREEN_RADIUS) {
        joints.push(seg);
      }

      if (sr > 25) {
        const t = clamp((sr - 25) / 140, 0, 1);
        const alpha = 0.28 + 0.1 * t;
        ctx.beginPath();
        ctx.arc(x0, y0, radius, 0, TWO_PI);
        ctx.strokeStyle = `rgba(108, 184, 255, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.1 / cam.zoom;
        ctx.stroke();
      } else if (sr >= 13) {
        midHigh.push(seg);
      } else if (sr >= 6) {
        midLow.push(seg);
      } else {
        tiny.push(seg);
      }
    }

    if (midHigh.length > 0) {
      ctx.beginPath();
      for (let i = 0; i < midHigh.length; i += 1) {
        const s = midHigh[i];
        ctx.moveTo(s.x0 + s.radius, s.y0);
        ctx.arc(s.x0, s.y0, s.radius, 0, TWO_PI);
      }
      ctx.strokeStyle = 'rgba(118, 178, 255, 0.26)';
      ctx.lineWidth = 0.9 / cam.zoom;
      ctx.stroke();
    }

    if (midLow.length > 0) {
      ctx.beginPath();
      for (let i = 0; i < midLow.length; i += 1) {
        const s = midLow[i];
        ctx.moveTo(s.x0 + s.radius, s.y0);
        ctx.arc(s.x0, s.y0, s.radius, 0, TWO_PI);
      }
      ctx.strokeStyle = 'rgba(118, 178, 255, 0.2)';
      ctx.lineWidth = 0.85 / cam.zoom;
      ctx.stroke();
    }

    if (tiny.length > 0) {
      ctx.beginPath();
      for (let i = 0; i < tiny.length; i += 1) {
        const s = tiny[i];
        ctx.moveTo(s.x0 + s.radius, s.y0);
        ctx.arc(s.x0, s.y0, s.radius, 0, TWO_PI);
      }
      ctx.strokeStyle = 'rgba(130, 198, 255, 0.14)';
      ctx.lineWidth = 0.7 / cam.zoom;
      ctx.stroke();
    }

    if (joints.length > 0) {
      const jointR = 1.6 / cam.zoom;
      ctx.beginPath();
      for (let i = 0; i < joints.length; i += 1) {
        const s = joints[i];
        ctx.moveTo(s.x0 + jointR, s.y0);
        ctx.arc(s.x0, s.y0, jointR, 0, TWO_PI);
      }
      ctx.fillStyle = 'rgba(155, 206, 255, 0.42)';
      ctx.fill();
    }
  }

  function drawVectors(ctx, vp, cam, chain) {
    if (chain.length === 0) return;

    setWorldTransform(ctx, vp, cam);
    ctx.setLineDash([]);

    const fineShafts = [];
    const midShafts = [];
    const dominantShafts = [];
    const midArrows = [];
    const dominantArrows = [];

    for (let i = 0; i < chain.length; i += 1) {
      const seg = chain[i];
      if (!seg) continue;
      const { x0, y0, x1, y1 } = seg;
      if (
        !Number.isFinite(x0) ||
        !Number.isFinite(y0) ||
        !Number.isFinite(x1) ||
        !Number.isFinite(y1)
      ) {
        continue;
      }

      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < 1e-9) continue;

      const worldR =
        Number.isFinite(seg.radius) && seg.radius > 0 ? seg.radius : len;
      const sr = worldR * cam.zoom;
      if (sr < MIN_VECTOR_SCREEN_RADIUS) continue;

      if (sr >= MIN_ARROW_SCREEN_RADIUS) {
        const ux = dx / len;
        const uy = dy / len;
        const px = -uy;
        const py = ux;
        const arrowLenPx = clamp(sr * 0.22, 4, 10);
        const arrowLen = arrowLenPx / cam.zoom;
        const halfW = arrowLen * 0.4;
        const bx = x1 - ux * arrowLen;
        const by = y1 - uy * arrowLen;
        // Tuck the butt end slightly inside the base of the arrowhead to prevent gaps.
        const sx1 = x1 - ux * (arrowLen * 0.88);
        const sy1 = y1 - uy * (arrowLen * 0.88);
        const arrow = {
          tipX: x1,
          tipY: y1,
          lx: bx + px * halfW,
          ly: by + py * halfW,
          rx: bx - px * halfW,
          ry: by - py * halfW,
        };

        if (sr >= 25) {
          dominantShafts.push({ x0, y0, x1: sx1, y1: sy1 });
          dominantArrows.push(arrow);
        } else {
          midShafts.push({ x0, y0, x1: sx1, y1: sy1 });
          midArrows.push(arrow);
        }
      } else {
        fineShafts.push({ x0, y0, x1, y1 });
      }
    }

    if (fineShafts.length > 0) {
      ctx.beginPath();
      for (let i = 0; i < fineShafts.length; i += 1) {
        const s = fineShafts[i];
        ctx.moveTo(s.x0, s.y0);
        ctx.lineTo(s.x1, s.y1);
      }
      ctx.strokeStyle = 'rgba(128, 206, 255, 0.58)';
      ctx.lineWidth = 0.95 / cam.zoom;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    if (midShafts.length > 0) {
      ctx.beginPath();
      for (let i = 0; i < midShafts.length; i += 1) {
        const s = midShafts[i];
        ctx.moveTo(s.x0, s.y0);
        ctx.lineTo(s.x1, s.y1);
      }
      ctx.strokeStyle = 'rgba(164, 216, 255, 0.74)';
      ctx.lineWidth = 1.2 / cam.zoom;
      ctx.lineCap = 'butt';
      ctx.stroke();
    }

    if (dominantShafts.length > 0) {
      ctx.beginPath();
      for (let i = 0; i < dominantShafts.length; i += 1) {
        const s = dominantShafts[i];
        ctx.moveTo(s.x0, s.y0);
        ctx.lineTo(s.x1, s.y1);
      }
      ctx.strokeStyle = 'rgba(196, 224, 255, 0.88)';
      ctx.lineWidth = 1.55 / cam.zoom;
      ctx.lineCap = 'butt';
      ctx.stroke();
    }

    if (midArrows.length > 0) {
      ctx.beginPath();
      for (let i = 0; i < midArrows.length; i += 1) {
        const a = midArrows[i];
        ctx.moveTo(a.tipX, a.tipY);
        ctx.lineTo(a.lx, a.ly);
        ctx.lineTo(a.rx, a.ry);
        ctx.closePath();
      }
      ctx.fillStyle = 'rgba(164, 216, 255, 0.78)';
      ctx.fill();
    }

    if (dominantArrows.length > 0) {
      ctx.beginPath();
      for (let i = 0; i < dominantArrows.length; i += 1) {
        const a = dominantArrows[i];
        ctx.moveTo(a.tipX, a.tipY);
        ctx.lineTo(a.lx, a.ly);
        ctx.lineTo(a.rx, a.ry);
        ctx.closePath();
      }
      ctx.fillStyle = 'rgba(210, 232, 255, 0.92)';
      ctx.fill();
    }
  }

  function analyzeTrail(trail) {
    let validCount = 0;
    let first = null;
    let last = null;
    let prev = null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let stepSum = 0;
    let stepCount = 0;

    for (let i = 0; i < trail.length; i += 1) {
      const pt = trail[i];
      if (!isFinitePoint(pt)) {
        prev = null;
        continue;
      }
      if (!first) first = pt;
      last = pt;
      validCount += 1;
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
      if (prev) {
        stepSum += Math.hypot(pt.x - prev.x, pt.y - prev.y);
        stepCount += 1;
      }
      prev = pt;
    }

    const avgStep = stepCount > 0 ? stepSum / stepCount : 0;
    const bboxDiag = validCount >= 2 ? Math.hypot(maxX - minX, maxY - minY) : 0;
    return { validCount, first, last, avgStep, bboxDiag };
  }

  function tracePolyline(ctx, points, startIdx, endIdx, closeLoop) {
    ctx.beginPath();
    let started = false;
    for (let i = startIdx; i <= endIdx; i += 1) {
      const pt = points[i];
      if (!isFinitePoint(pt)) {
        started = false;
        continue;
      }
      if (!started) {
        ctx.moveTo(pt.x, pt.y);
        started = true;
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
    }
    if (closeLoop) ctx.closePath();
  }

  function drawTrail(ctx, vp, cam, trail, trailLoopComplete, time) {
    if (trail.length < 2) return;

    const stats = analyzeTrail(trail);
    if (stats.validCount < 2) return;

    let shouldClose = false;
    if (trailLoopComplete && stats.first && stats.last) {
      const gap = Math.hypot(
        stats.last.x - stats.first.x,
        stats.last.y - stats.first.y
      );
      const maxGap = Math.min(
        Math.max(16, stats.avgStep * 4),
        Math.max(36, stats.bboxDiag * 0.15)
      );
      shouldClose = gap <= maxGap;
    }

    setWorldTransform(ctx, vp, cam);
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const lastIdx = trail.length - 1;

    // Pass 1: Outer soft amber halo.
    tracePolyline(ctx, trail, 0, lastIdx, shouldClose);
    ctx.strokeStyle = 'rgba(245, 175, 42, 0.13)';
    ctx.lineWidth = 11 / cam.zoom;
    ctx.stroke();

    // Pass 2: Mid warm gold glow.
    tracePolyline(ctx, trail, 0, lastIdx, shouldClose);
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.28)';
    ctx.lineWidth = 5.2 / cam.zoom;
    ctx.stroke();

    // Pass 3: Crisp golden ink core.
    tracePolyline(ctx, trail, 0, lastIdx, shouldClose);
    ctx.strokeStyle = 'rgba(255, 212, 92, 0.94)';
    ctx.lineWidth = 2.1 / cam.zoom;
    ctx.stroke();

    // Leading luminous white-gold comet tail over the last ~18% of points.
    const tailLen = Math.min(
      trail.length,
      Math.max(2, Math.min(180, Math.round(trail.length * 0.18)))
    );
    const tailStart = trail.length - tailLen;
    const segTotal = lastIdx - tailStart;
    const buckets = Math.min(8, Math.max(1, segTotal));

    for (let b = 0; b < buckets; b += 1) {
      const idx0 = tailStart + Math.floor((b * segTotal) / buckets);
      const idx1 = tailStart + Math.floor(((b + 1) * segTotal) / buckets);
      if (idx1 <= idx0) continue;

      const u = (b + 1) / buckets;
      const alpha = 0.08 + 0.88 * u * u;
      const r = 255;
      const g = Math.round(218 + 27 * u);
      const blue = Math.round(112 + 88 * u);

      tracePolyline(ctx, trail, idx0, idx1, false);
      ctx.strokeStyle = `rgba(${r}, ${g}, ${blue}, ${alpha.toFixed(3)})`;
      ctx.lineWidth = (1.75 + 0.95 * u) / cam.zoom;
      ctx.stroke();

      if (b === buckets - 1) {
        ctx.strokeStyle = 'rgba(255, 242, 185, 0.28)';
        ctx.lineWidth = 6 / cam.zoom;
        ctx.stroke();
      }
    }

    // Subtle pulsing start marker during the first lap so the closing point is legible.
    if (!trailLoopComplete && stats.first) {
      setScreenTransform(ctx, vp);
      const sp = worldToScreen(stats.first.x, stats.first.y, cam, vp);
      const pulse = 1 + 0.12 * Math.sin(time * 3.5);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 4.5 * pulse, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(245, 197, 66, 0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2.2, 0, TWO_PI);
      ctx.fillStyle = 'rgba(255, 224, 130, 0.56)';
      ctx.fill();
    }
  }

  function drawAnchorAndTip(ctx, vp, cam, dc, tip, followTip, time) {
    setScreenTransform(ctx, vp);
    ctx.setLineDash([]);

    if (dc) {
      const sp = worldToScreen(dc.re, dc.im, cam, vp);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 4.2, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(130, 184, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 2, 0, TWO_PI);
      ctx.fillStyle = 'rgba(182, 218, 255, 0.56)';
      ctx.fill();
    }

    if (!tip) return;

    const sp = worldToScreen(tip.x, tip.y, cam, vp);
    const pulse = 1 + 0.09 * Math.sin(time * 3.8);

    if (followTip) {
      const ringR = 17 + 0.8 * Math.sin(time * 3.8);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, ringR, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.26)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const innerTick = 11.5;
      const outerTick = 22.5;
      ctx.beginPath();
      ctx.moveTo(sp.x - outerTick, sp.y);
      ctx.lineTo(sp.x - innerTick, sp.y);
      ctx.moveTo(sp.x + innerTick, sp.y);
      ctx.lineTo(sp.x + outerTick, sp.y);
      ctx.moveTo(sp.x, sp.y - outerTick);
      ctx.lineTo(sp.x, sp.y - innerTick);
      ctx.moveTo(sp.x, sp.y + innerTick);
      ctx.lineTo(sp.x, sp.y + outerTick);
      ctx.strokeStyle = 'rgba(255, 232, 160, 0.32)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const haloR = 20 * pulse;
    const halo = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, haloR);
    halo.addColorStop(0, 'rgba(255, 252, 232, 0.92)');
    halo.addColorStop(0.18, 'rgba(255, 228, 128, 0.58)');
    halo.addColorStop(0.48, 'rgba(245, 186, 56, 0.22)');
    halo.addColorStop(1, 'rgba(245, 168, 32, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, haloR, 0, TWO_PI);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 3.2, 0, TWO_PI);
    ctx.fillStyle = '#fff6d6';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  function drawDraftStroke(ctx, vp, draftStroke, time) {
    if (!draftStroke || draftStroke.length === 0) return;

    setScreenTransform(ctx, vp);
    ctx.fillStyle = 'rgba(4, 8, 18, 0.44)';
    ctx.fillRect(0, 0, vp.width, vp.height);

    let first = null;
    let last = null;
    let validCount = 0;
    for (let i = 0; i < draftStroke.length; i += 1) {
      const pt = draftStroke[i];
      if (!isFinitePoint(pt)) continue;
      if (!first) first = pt;
      last = pt;
      validCount += 1;
    }

    if (validCount === 0 || !first || !last) return;

    // Dashed closing preview back to the start point.
    if (validCount >= 3 && Math.hypot(last.x - first.x, last.y - first.y) > 4) {
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(first.x, first.y);
      ctx.strokeStyle = 'rgba(245, 197, 66, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.lineCap = 'round';
      ctx.setLineDash([6, 6]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (validCount >= 2) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      tracePolyline(ctx, draftStroke, 0, draftStroke.length - 1, false);
      ctx.strokeStyle = 'rgba(245, 178, 46, 0.22)';
      ctx.lineWidth = 9;
      ctx.stroke();

      tracePolyline(ctx, draftStroke, 0, draftStroke.length - 1, false);
      ctx.strokeStyle = 'rgba(245, 200, 74, 0.42)';
      ctx.lineWidth = 4.5;
      ctx.stroke();

      tracePolyline(ctx, draftStroke, 0, draftStroke.length - 1, false);
      ctx.strokeStyle = 'rgba(255, 240, 186, 0.96)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // Glowing anchor ring at the starting point so closing the loop is obvious.
    const startPulse = 1 + 0.14 * Math.sin(time * 4.5);
    ctx.beginPath();
    ctx.arc(first.x, first.y, 10 * startPulse, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(245, 197, 66, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(first.x, first.y, 5.5, 0, TWO_PI);
    ctx.strokeStyle = 'rgba(255, 232, 148, 0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(first.x, first.y, 2.2, 0, TWO_PI);
    ctx.fillStyle = '#fff5d0';
    ctx.fill();

    // Active pen dot at the latest point.
    const penHalo = ctx.createRadialGradient(last.x, last.y, 0, last.x, last.y, 14);
    penHalo.addColorStop(0, 'rgba(255, 242, 190, 0.72)');
    penHalo.addColorStop(0.45, 'rgba(245, 197, 66, 0.25)');
    penHalo.addColorStop(1, 'rgba(245, 175, 42, 0)');
    ctx.fillStyle = penHalo;
    ctx.beginPath();
    ctx.arc(last.x, last.y, 14, 0, TWO_PI);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(last.x, last.y, 3, 0, TWO_PI);
    ctx.fillStyle = '#fff9e2';
    ctx.fill();
  }

  function render(ctx, viewport, state) {
    if (!ctx) return;
    const vp = sanitizeViewport(viewport);
    if (vp.width <= 0 || vp.height <= 0) return;

    const cam = sanitizeCamera(state && state.camera);
    const rawDc = state && state.dc;
    const dc =
      rawDc && Number.isFinite(rawDc.re) && Number.isFinite(rawDc.im)
        ? rawDc
        : null;
    const chain =
      state && Array.isArray(state.chain) ? state.chain : EMPTY_ARRAY;
    const tip = state && isFinitePoint(state.tip) ? state.tip : null;
    const trail =
      state && Array.isArray(state.trail) ? state.trail : EMPTY_ARRAY;
    const trailLoopComplete = Boolean(state && state.trailLoopComplete);
    const guidePoints =
      state && Array.isArray(state.guidePoints) ? state.guidePoints : null;
    const draftStroke =
      state && Array.isArray(state.draftStroke) ? state.draftStroke : null;
    const rawOpts = state && state.options ? state.options : null;
    const showGuide = Boolean(rawOpts && rawOpts.showGuide);
    const showCircles = rawOpts ? rawOpts.showCircles !== false : true;
    const showVectors = rawOpts ? rawOpts.showVectors !== false : true;
    const followTip = Boolean(rawOpts && rawOpts.followTip);
    const time = Number.isFinite(state && state.time) ? state.time : 0;

    ctx.save();
    try {
      drawBackground(ctx, vp, cam, dc);
      drawGrid(ctx, vp, cam);

      if (showGuide && guidePoints) {
        drawGuide(ctx, vp, cam, guidePoints);
      }

      if (showCircles) {
        drawCircles(ctx, vp, cam, chain);
      }

      if (showVectors) {
        drawVectors(ctx, vp, cam, chain);
      }

      if (trail.length >= 2) {
        drawTrail(ctx, vp, cam, trail, trailLoopComplete, time);
      }

      drawAnchorAndTip(ctx, vp, cam, dc, tip, followTip, time);

      if (draftStroke && draftStroke.length > 0) {
        drawDraftStroke(ctx, vp, draftStroke, time);
      }
    } finally {
      ctx.restore();
    }
  }

  globalThis.FourierRenderer = Object.freeze({
    worldToScreen,
    screenToWorld,
    computeFitZoom,
    render,
  });
})();
