(function (root) {
  'use strict';

  const NS = root.FlappyNeuroLab || (root.FlappyNeuroLab = {});

  const FONT_UI = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, -apple-system, sans-serif';
  const FONT_SCORE = '"SF Pro Display", "Segoe UI", "Roboto", "Helvetica Neue", Arial, sans-serif';
  const FONT_MONO = '"Cascadia Mono", "SF Mono", "JetBrains Mono", "Consolas", monospace';

  const DEFAULT_WORLD = {
    width: 520,
    height: 640,
    groundHeight: 82,
    playHeight: 558,
    pipeWidth: 68,
    pipeGap: 148,
    birdRadius: 13,
    pipeSpeed: 3.1,
  };

  // Precomputed deterministic star field (upper twilight band)
  const STARS = [
    { x: 38, y: 34, r: 1.1, p: 0.4, b: 0.72 },
    { x: 74, y: 78, r: 0.9, p: 1.8, b: 0.55 },
    { x: 112, y: 26, r: 1.4, p: 2.6, b: 0.85 },
    { x: 158, y: 92, r: 0.8, p: 0.9, b: 0.48 },
    { x: 196, y: 42, r: 1.0, p: 4.1, b: 0.65 },
    { x: 244, y: 18, r: 1.2, p: 3.2, b: 0.78 },
    { x: 292, y: 66, r: 0.9, p: 5.0, b: 0.52 },
    { x: 334, y: 30, r: 1.5, p: 1.3, b: 0.88 },
    { x: 378, y: 84, r: 0.85, p: 2.2, b: 0.50 },
    { x: 426, y: 24, r: 1.2, p: 4.6, b: 0.75 },
    { x: 468, y: 58, r: 1.0, p: 0.6, b: 0.62 },
    { x: 498, y: 112, r: 0.8, p: 3.7, b: 0.44 },
    { x: 56, y: 138, r: 0.75, p: 2.9, b: 0.36 },
    { x: 218, y: 126, r: 0.9, p: 5.5, b: 0.40 },
    { x: 404, y: 136, r: 0.75, p: 1.5, b: 0.38 },
  ];

  // Seamless 360px back skyline buildings (kept sleek so the warm dawn horizon glows cleanly)
  const SKYLINE_FAR = [
    { x: 0, w: 34, h: 52, roof: 'flat' },
    { x: 32, w: 28, h: 76, roof: 'step' },
    { x: 58, w: 42, h: 46, roof: 'flat' },
    { x: 96, w: 24, h: 92, roof: 'spire' },
    { x: 118, w: 36, h: 60, roof: 'flat' },
    { x: 152, w: 30, h: 82, roof: 'dome' },
    { x: 180, w: 44, h: 42, roof: 'flat' },
    { x: 222, w: 26, h: 98, roof: 'antenna' },
    { x: 246, w: 38, h: 64, roof: 'step' },
    { x: 282, w: 34, h: 50, roof: 'flat' },
    { x: 314, w: 28, h: 78, roof: 'spire' },
    { x: 340, w: 24, h: 48, roof: 'flat' },
  ];

  // Seamless 360px closer skyline buildings
  const SKYLINE_NEAR = [
    { x: 0, w: 30, h: 36, roof: 'flat', winSeed: 1 },
    { x: 28, w: 26, h: 54, roof: 'slant', winSeed: 2 },
    { x: 52, w: 38, h: 32, roof: 'flat', winSeed: 3 },
    { x: 88, w: 22, h: 66, roof: 'antenna', winSeed: 4 },
    { x: 108, w: 34, h: 44, roof: 'step', winSeed: 5 },
    { x: 140, w: 28, h: 34, roof: 'flat', winSeed: 6 },
    { x: 166, w: 32, h: 62, roof: 'flat', winSeed: 7 },
    { x: 196, w: 24, h: 40, roof: 'slant', winSeed: 8 },
    { x: 218, w: 40, h: 30, roof: 'flat', winSeed: 9 },
    { x: 256, w: 26, h: 74, roof: 'spire', winSeed: 10 },
    { x: 280, w: 32, h: 48, roof: 'step', winSeed: 11 },
    { x: 310, w: 28, h: 38, roof: 'flat', winSeed: 12 },
    { x: 336, w: 26, h: 52, roof: 'flat', winSeed: 13 },
  ];

  // Back parallax cloud specs (period 360px, speed 0.5x)
  const CLOUDS_BACK = [
    { x: 42, y: 186, s: 0.92 },
    { x: 168, y: 244, s: 1.08 },
    { x: 294, y: 158, s: 0.76 },
  ];

  // Front parallax cloud specs (period 720px, speed 1.0x)
  const CLOUDS_FRONT = [
    { x: 56, y: 134, s: 0.88 },
    { x: 248, y: 204, s: 1.16 },
    { x: 454, y: 112, s: 0.78 },
    { x: 618, y: 236, s: 0.96 },
  ];

  function traceRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function hash01(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function drawSkyAndHorizon(ctx, W, playH, frameCount) {
    // Rich luminous twilight-to-dawn vertical sky gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, playH);
    skyGrad.addColorStop(0.0, '#0c2952');
    skyGrad.addColorStop(0.30, '#144c7e');
    skyGrad.addColorStop(0.58, '#1d6fa5');
    skyGrad.addColorStop(0.81, '#56b4cc');
    skyGrad.addColorStop(0.95, '#d8b798');
    skyGrad.addColorStop(1.0, '#f5c792');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, playH + 2);

    // Subtle upper zenith radial vignette for atmospheric richness
    const zenith = ctx.createRadialGradient(W * 0.25, 0, 10, W * 0.25, 0, W * 0.95);
    zenith.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    zenith.addColorStop(1, 'rgba(6, 18, 40, 0)');
    ctx.fillStyle = zenith;
    ctx.fillRect(0, 0, W, playH);

    // Delicate twinkling stars in upper sky
    for (let i = 0; i < STARS.length; i++) {
      const st = STARS[i];
      const twinkle = 0.65 + 0.35 * Math.sin(frameCount * 0.045 + st.p);
      ctx.fillStyle = 'rgba(224, 242, 254, ' + (st.b * twinkle).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft glowing sun / dawn horizon halo
    const sunX = W * 0.68;
    const sunY = playH - 64;

    const wideHalo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 260);
    wideHalo.addColorStop(0.0, 'rgba(255, 244, 214, 0.62)');
    wideHalo.addColorStop(0.22, 'rgba(245, 199, 146, 0.36)');
    wideHalo.addColorStop(0.55, 'rgba(86, 180, 204, 0.14)');
    wideHalo.addColorStop(1.0, 'rgba(29, 111, 165, 0)');
    ctx.fillStyle = wideHalo;
    ctx.fillRect(0, Math.max(0, sunY - 260), W, playH - Math.max(0, sunY - 260));

    // Warm inner sun disc softly diffused behind horizon silhouettes
    const sunDisc = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 48);
    sunDisc.addColorStop(0.0, 'rgba(255, 251, 235, 0.88)');
    sunDisc.addColorStop(0.45, 'rgba(253, 224, 155, 0.42)');
    sunDisc.addColorStop(1.0, 'rgba(245, 199, 146, 0)');
    ctx.fillStyle = sunDisc;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 48, 0, Math.PI * 2);
    ctx.fill();

    // Horizon warm mist band
    const mist = ctx.createLinearGradient(0, playH - 135, 0, playH);
    mist.addColorStop(0, 'rgba(245, 199, 146, 0)');
    mist.addColorStop(0.58, 'rgba(245, 199, 146, 0.24)');
    mist.addColorStop(1, 'rgba(255, 224, 178, 0.52)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, playH - 135, W, 137);
  }

  function drawFluffyCloud(ctx, cx, cy, scale, isFront) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Build stylized flat-bottom fluffy silhouette
    ctx.beginPath();
    ctx.moveTo(-42, 10);
    ctx.lineTo(42, 10);
    ctx.bezierCurveTo(52, 10, 54, -4, 42, -7);
    ctx.bezierCurveTo(40, -18, 25, -22, 17, -15);
    ctx.bezierCurveTo(11, -30, -12, -31, -19, -17);
    ctx.bezierCurveTo(-30, -21, -43, -13, -41, -3);
    ctx.bezierCurveTo(-51, -2, -52, 10, -42, 10);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, -30, 0, 11);
    if (isFront) {
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.52)');
      grad.addColorStop(0.55, 'rgba(204, 238, 255, 0.32)');
      grad.addColorStop(1.0, 'rgba(245, 204, 158, 0.22)');
    } else {
      grad.addColorStop(0.0, 'rgba(235, 246, 255, 0.26)');
      grad.addColorStop(0.62, 'rgba(148, 218, 252, 0.16)');
      grad.addColorStop(1.0, 'rgba(245, 204, 158, 0.14)');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Soft bright top crest rim
    ctx.strokeStyle = isFront ? 'rgba(255, 255, 255, 0.34)' : 'rgba(224, 242, 254, 0.14)';
    ctx.lineWidth = isFront ? 1.1 : 0.8;
    ctx.beginPath();
    ctx.moveTo(-36, -6);
    ctx.bezierCurveTo(-29, -18, -21, -16, -18, -14);
    ctx.bezierCurveTo(-11, -28, 10, -27, 16, -13);
    ctx.bezierCurveTo(24, -19, 36, -15, 39, -5);
    ctx.stroke();

    ctx.restore();
  }

  function drawSkylineTile(ctx, baseX, playH, buildings, isNear, frameCount) {
    ctx.save();
    ctx.translate(baseX, 0);

    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      const topY = playH - b.h;

      // Building silhouette body
      ctx.fillStyle = isNear ? 'rgba(14, 41, 68, 0.84)' : 'rgba(22, 62, 99, 0.48)';
      ctx.fillRect(b.x, topY, b.w, b.h + 2);

      // Subtle horizon rim light on right/sunward edge
      if (isNear) {
        ctx.fillStyle = 'rgba(245, 199, 146, 0.12)';
        ctx.fillRect(b.x + b.w - 1.5, topY, 1.5, b.h);
      }

      // Roof architectural silhouette details
      ctx.fillStyle = isNear ? 'rgba(14, 41, 68, 0.84)' : 'rgba(22, 62, 99, 0.48)';
      if (b.roof === 'step') {
        ctx.fillRect(b.x + 4, topY - 10, b.w - 8, 11);
        ctx.fillRect(b.x + 9, topY - 17, b.w - 18, 8);
      } else if (b.roof === 'spire') {
        ctx.beginPath();
        ctx.moveTo(b.x + 3, topY + 1);
        ctx.lineTo(b.x + b.w * 0.5, topY - 22);
        ctx.lineTo(b.x + b.w - 3, topY + 1);
        ctx.closePath();
        ctx.fill();
      } else if (b.roof === 'dome') {
        ctx.beginPath();
        ctx.arc(b.x + b.w * 0.5, topY, b.w * 0.36, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
      } else if (b.roof === 'slant') {
        ctx.beginPath();
        ctx.moveTo(b.x, topY + 1);
        ctx.lineTo(b.x + b.w, topY - 12);
        ctx.lineTo(b.x + b.w, topY + 1);
        ctx.closePath();
        ctx.fill();
      } else if (b.roof === 'antenna') {
        const ax = b.x + b.w * 0.5;
        ctx.fillRect(ax - 1, topY - 24, 2, 25);
        const pulse = 0.55 + 0.45 * Math.sin(frameCount * 0.08 + i * 1.9);
        ctx.fillStyle = 'rgba(251, 113, 133, ' + (pulse * (isNear ? 0.85 : 0.45)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(ax, topY - 24, isNear ? 1.8 : 1.3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Tiny warm lit windows on nearer skyline
      if (isNear) {
        const cols = Math.max(2, Math.floor((b.w - 8) / 7));
        const rows = Math.max(2, Math.floor((b.h - 14) / 10));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const chance = hash01(b.winSeed * 37 + r * 13 + c * 7);
            if (chance > 0.62) {
              const wx = b.x + 5 + c * 7;
              const wy = topY + 8 + r * 10;
              const isCool = chance > 0.90;
              const alpha = 0.24 + (chance - 0.62) * 1.05;
              ctx.fillStyle = isCool
                ? 'rgba(186, 230, 253, ' + (alpha * 0.7).toFixed(3) + ')'
                : 'rgba(253, 224, 130, ' + alpha.toFixed(3) + ')';
              ctx.fillRect(wx, wy, 3, 4);
            }
          }
        }
      }
    }

    ctx.restore();
  }

  function drawParallaxLayers(ctx, W, playH, cloudOffset, frameCount) {
    // Layer 1: back clouds (period 360px, speed 0.5x so cloudOffset % 720 wraps seamlessly)
    const backShift = (cloudOffset * 0.5) % 360;
    for (let rep = -1; rep <= 2; rep++) {
      const originX = rep * 360 - backShift;
      for (let i = 0; i < CLOUDS_BACK.length; i++) {
        const c = CLOUDS_BACK[i];
        const cx = originX + c.x;
        if (cx > -90 && cx < W + 90) {
          drawFluffyCloud(ctx, cx, c.y, c.s, false);
        }
      }
    }

    // Soft distant horizon hills behind skyline
    ctx.fillStyle = 'rgba(21, 58, 92, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, playH);
    ctx.lineTo(0, playH - 36);
    ctx.bezierCurveTo(W * 0.22, playH - 72, W * 0.38, playH - 22, W * 0.58, playH - 52);
    ctx.bezierCurveTo(W * 0.78, playH - 80, W * 0.90, playH - 30, W, playH - 44);
    ctx.lineTo(W, playH);
    ctx.closePath();
    ctx.fill();

    // Distant skyline silhouettes (period 360px, seamless under cloudOffset % 720)
    const farSkyShift = (cloudOffset * 0.5) % 360;
    for (let rep = 0; rep <= 2; rep++) {
      const ox = rep * 360 - farSkyShift;
      if (ox < W + 10 && ox + 360 > -10) {
        drawSkylineTile(ctx, ox, playH, SKYLINE_FAR, false, frameCount);
      }
    }

    // Foreground skyline silhouettes (period 360px, speed 0.5x slightly offset for depth)
    const nearSkyShift = (cloudOffset * 0.5 + 140) % 360;
    for (let rep = 0; rep <= 2; rep++) {
      const ox = rep * 360 - nearSkyShift;
      if (ox < W + 10 && ox + 360 > -10) {
        drawSkylineTile(ctx, ox, playH, SKYLINE_NEAR, true, frameCount);
      }
    }

    // Layer 2: foreground stylized clouds (period 720px, speed 1.0x)
    const frontShift = cloudOffset % 720;
    for (let rep = -1; rep <= 1; rep++) {
      const originX = rep * 720 - frontShift;
      for (let i = 0; i < CLOUDS_FRONT.length; i++) {
        const c = CLOUDS_FRONT[i];
        const cx = originX + c.x;
        if (cx > -90 && cx < W + 90) {
          drawFluffyCloud(ctx, cx, c.y, c.s, true);
        }
      }
    }
  }

  function createPipeGradient(ctx, x, w) {
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0.0, '#04382c');
    g.addColorStop(0.14, '#059669');
    g.addColorStop(0.28, '#34d399');
    g.addColorStop(0.36, '#a7f3d0');
    g.addColorStop(0.46, '#10b981');
    g.addColorStop(0.74, '#057a55');
    g.addColorStop(0.92, '#064e3b');
    g.addColorStop(1.0, '#022c22');
    return g;
  }

  function drawPipeSegment(ctx, x, y, w, h, capY, isTop, isFocus, playH) {
    if (h <= 0) return;

    const capOverhang = 6;
    const capH = 26;
    const capX = x - capOverhang;
    const capW = w + capOverhang * 2;
    const bodyGrad = createPipeGradient(ctx, x, w);
    const capGrad = createPipeGradient(ctx, capX, capW);

    // Subtle cast shadow along right side of pipe body
    ctx.fillStyle = 'rgba(2, 20, 18, 0.22)';
    ctx.fillRect(x + w, y, 5, h);

    // Cylindrical pipe body
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(x, y, w, h);

    // Soft glass-like inner specular streak
    ctx.fillStyle = 'rgba(236, 253, 245, 0.22)';
    ctx.fillRect(x + w * 0.26, y, 5, h);

    // Warm horizon rim bounce light on the right bevel
    ctx.fillStyle = 'rgba(253, 230, 138, 0.14)';
    ctx.fillRect(x + w - 4, y, 2, h);

    // Crisp dark outer bevel border
    ctx.strokeStyle = 'rgba(2, 34, 27, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x, y, w, h);

    // Shadow cast directly beneath/above overhanging rim cap
    if (isTop) {
      ctx.fillStyle = 'rgba(2, 24, 20, 0.42)';
      ctx.fillRect(x + 1, capY - 7, w - 2, 7);
    } else {
      ctx.fillStyle = 'rgba(2, 24, 20, 0.42)';
      ctx.fillRect(x + 1, capY + capH, w - 2, 7);
    }

    // Overhanging beveled rim cap
    traceRoundRect(ctx, capX, capY, capW, capH, 4.5);
    ctx.fillStyle = capGrad;
    ctx.fill();

    // Specular streak on cap
    ctx.fillStyle = 'rgba(236, 253, 245, 0.28)';
    ctx.fillRect(capX + capW * 0.26, capY + 2, 6, capH - 4);

    // Top/bottom metallic lip bevel highlights
    const lipY = isTop ? capY + capH - 3.5 : capY + 1.5;
    ctx.fillStyle = isFocus ? 'rgba(167, 243, 208, 0.72)' : 'rgba(110, 231, 183, 0.48)';
    ctx.fillRect(capX + 3, lipY, capW - 6, 2.2);

    const outerLipY = isTop ? capY + 1.5 : capY + capH - 3.5;
    ctx.fillStyle = 'rgba(2, 34, 27, 0.35)';
    ctx.fillRect(capX + 3, outerLipY, capW - 6, 2);

    // Crisp rim cap border
    traceRoundRect(ctx, capX, capY, capW, capH, 4.5);
    ctx.strokeStyle = isFocus ? 'rgba(110, 231, 183, 0.90)' : 'rgba(2, 34, 27, 0.85)';
    ctx.lineWidth = isFocus ? 1.8 : 1.6;
    ctx.stroke();

    // Subtle ground ambient shadow right where bottom pipe meets grass
    if (!isTop) {
      const gShadow = ctx.createLinearGradient(0, playH - 22, 0, playH);
      gShadow.addColorStop(0, 'rgba(2, 24, 20, 0)');
      gShadow.addColorStop(1, 'rgba(2, 24, 20, 0.38)');
      ctx.fillStyle = gShadow;
      ctx.fillRect(x, playH - 22, w, 22);
    }
  }

  function drawGapCorridorAndCaliper(ctx, pipe, pipeW, pipeGap, isFocus) {
    const gapH = pipe.gapBottom - pipe.gapTop;
    if (gapH <= 0) return;

    // Translucent luminous gap corridor tint
    const tint = ctx.createLinearGradient(pipe.x, pipe.gapTop, pipe.x + pipeW, pipe.gapTop);
    if (isFocus) {
      tint.addColorStop(0, 'rgba(110, 231, 183, 0.14)');
      tint.addColorStop(0.5, 'rgba(167, 243, 208, 0.22)');
      tint.addColorStop(1, 'rgba(110, 231, 183, 0.10)');
    } else {
      tint.addColorStop(0, 'rgba(110, 231, 183, 0.05)');
      tint.addColorStop(0.5, 'rgba(110, 231, 183, 0.09)');
      tint.addColorStop(1, 'rgba(110, 231, 183, 0.04)');
    }
    ctx.fillStyle = tint;
    ctx.fillRect(pipe.x - 2, pipe.gapTop, pipeW + 4, gapH);

    // Subtle top/bottom gap boundary dashed lines
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = isFocus ? 'rgba(167, 243, 208, 0.45)' : 'rgba(167, 243, 208, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pipe.x - 4, pipe.gapTop);
    ctx.lineTo(pipe.x + pipeW + 4, pipe.gapTop);
    ctx.moveTo(pipe.x - 4, pipe.gapBottom);
    ctx.lineTo(pipe.x + pipeW + 4, pipe.gapBottom);
    ctx.stroke();
    ctx.restore();

    if (!isFocus) return;

    // Crisp vertical gap caliper inside the upcoming focus pipe
    const cx = pipe.x + pipeW * 0.5;
    const topEnd = pipe.gapTop + 6;
    const botEnd = pipe.gapBottom - 6;
    const midY = (pipe.gapTop + pipe.gapBottom) * 0.5;

    ctx.save();
    ctx.strokeStyle = 'rgba(236, 253, 245, 0.68)';
    ctx.fillStyle = 'rgba(236, 253, 245, 0.85)';
    ctx.lineWidth = 1.25;

    // Vertical stem (split around pill label)
    ctx.beginPath();
    ctx.moveTo(cx, topEnd);
    ctx.lineTo(cx, midY - 12);
    ctx.moveTo(cx, midY + 12);
    ctx.lineTo(cx, botEnd);
    ctx.stroke();

    // Top arrowhead
    ctx.beginPath();
    ctx.moveTo(cx, pipe.gapTop + 2);
    ctx.lineTo(cx - 4, pipe.gapTop + 9);
    ctx.lineTo(cx + 4, pipe.gapTop + 9);
    ctx.closePath();
    ctx.fill();

    // Bottom arrowhead
    ctx.beginPath();
    ctx.moveTo(cx, pipe.gapBottom - 2);
    ctx.lineTo(cx - 4, pipe.gapBottom - 9);
    ctx.lineTo(cx + 4, pipe.gapBottom - 9);
    ctx.closePath();
    ctx.fill();

    // Clean small badge neatly inside caliper
    const label = 'GAP ' + Math.round(pipeGap) + 'px';
    ctx.font = '600 8.5px ' + FONT_MONO;
    const textW = ctx.measureText(label).width;
    const pw = textW + 8;
    const ph = 15;
    traceRoundRect(ctx, cx - pw * 0.5, midY - ph * 0.5, pw, ph, 7.5);
    ctx.fillStyle = 'rgba(6, 44, 36, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.50)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#d1fae5';
    ctx.fillText(label, cx, midY + 0.5);

    ctx.restore();
  }

  function drawPipes(ctx, pipes, world, focusPipe) {
    if (!pipes || pipes.length === 0) return;
    const pipeW = world.pipeWidth;
    const playH = world.playHeight;
    const capH = 26;

    for (let i = 0; i < pipes.length; i++) {
      const p = pipes[i];
      if (p.x > world.width + 20 || p.x + pipeW < -20) continue;
      const isFocus = focusPipe && p.id === focusPipe.id;

      drawGapCorridorAndCaliper(ctx, p, pipeW, world.pipeGap, isFocus);

      // Upper pipe (body above cap + rim cap ending at gapTop)
      drawPipeSegment(ctx, p.x, 0, pipeW, p.gapTop - capH, p.gapTop - capH, true, isFocus, playH);

      // Lower pipe (rim cap starting at gapBottom + body down to playHeight)
      drawPipeSegment(
        ctx,
        p.x,
        p.gapBottom + capH,
        pipeW,
        playH - (p.gapBottom + capH),
        p.gapBottom,
        false,
        isFocus,
        playH
      );
    }
  }

  function drawNeuralSightlines(ctx, bird, pipe, world, isChallenge) {
    if (!bird || !bird.alive || !pipe) return;

    const accentRgb = isChallenge ? '56, 189, 248' : '253, 224, 71';
    const accentSolid = isChallenge ? '#7dd3fc' : '#fde047';
    const anchorX = pipe.x;
    const gapMidY = (pipe.gapTop + pipe.gapBottom) * 0.5;
    const exitX = pipe.x + world.pipeWidth;
    const dx = Math.max(0, Math.round(exitX - bird.x));

    ctx.save();

    // Dashed lines to gapTop & gapBottom corners
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = 'rgba(' + accentRgb + ', 0.62)';

    ctx.beginPath();
    ctx.moveTo(bird.x, bird.y);
    ctx.lineTo(anchorX, pipe.gapTop);
    ctx.moveTo(bird.x, bird.y);
    ctx.lineTo(anchorX, pipe.gapBottom);
    ctx.stroke();

    // Subtle fainter dotted guideline to gap center
    ctx.setLineDash([2, 5]);
    ctx.lineWidth = 1.0;
    ctx.strokeStyle = 'rgba(' + accentRgb + ', 0.28)';
    ctx.beginPath();
    ctx.moveTo(bird.x, bird.y);
    ctx.lineTo(anchorX, gapMidY);
    ctx.stroke();

    // Horizontal distance marker (Δx) along bird.y
    const startX = bird.x + world.birdRadius + 4;
    const targetX = bird.x < pipe.x ? pipe.x : exitX;
    if (targetX > startX + 8) {
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.52)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(startX, bird.y);
      ctx.lineTo(targetX, bird.y);
      // Little perpendicular end ticks
      ctx.moveTo(startX, bird.y - 3.5);
      ctx.lineTo(startX, bird.y + 3.5);
      ctx.moveTo(targetX, bird.y - 3.5);
      ctx.lineTo(targetX, bird.y + 3.5);
      ctx.stroke();

      const dxLabel = 'Δx ' + dx;
      ctx.font = '600 9.5px ' + FONT_MONO;
      const tw = ctx.measureText(dxLabel).width;
      const lx = (startX + targetX) * 0.5;
      const ly = bird.y - 12;
      if (targetX - startX > tw + 12) {
        traceRoundRect(ctx, lx - tw * 0.5 - 4, ly - 7, tw + 8, 14, 6);
        ctx.fillStyle = 'rgba(8, 22, 42, 0.72)';
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e0f2fe';
        ctx.fillText(dxLabel, lx, ly + 0.5);
      }
    }

    // Bright anchor dots + halo rings on gap corners
    ctx.setLineDash([]);
    const anchors = [pipe.gapTop, pipe.gapBottom];
    for (let i = 0; i < anchors.length; i++) {
      const ay = anchors[i];
      ctx.fillStyle = 'rgba(' + accentRgb + ', 0.28)';
      ctx.beginPath();
      ctx.arc(anchorX, ay, 7.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accentSolid;
      ctx.beginPath();
      ctx.arc(anchorX, ay, 3.6, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Subtle target ring on center of gap
    ctx.strokeStyle = 'rgba(' + accentRgb + ', 0.42)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(anchorX, gapMidY, 4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  function drawGround(ctx, W, H, playH, groundH, groundOffset, mode) {
    const offset = ((groundOffset % 48) + 48) % 48;

    // Soft contact shadow directly along horizon / grass lip
    const horizonShade = ctx.createLinearGradient(0, playH - 8, 0, playH);
    horizonShade.addColorStop(0, 'rgba(2, 20, 18, 0)');
    horizonShade.addColorStop(1, 'rgba(2, 20, 18, 0.28)');
    ctx.fillStyle = horizonShade;
    ctx.fillRect(0, playH - 8, W, 8);

    // 1. Lush grass top lip (18px tall)
    const grassH = 18;
    const grassGrad = ctx.createLinearGradient(0, playH, 0, playH + grassH);
    grassGrad.addColorStop(0.0, '#4ade80');
    grassGrad.addColorStop(0.35, '#22c55e');
    grassGrad.addColorStop(0.85, '#15803d');
    grassGrad.addColorStop(1.0, '#14532d');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, playH, W, grassH);

    // Scrolling chevron / blade stripes inside grass lip (period 48px)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, playH, W, grassH);
    ctx.clip();

    for (let x = -48 - offset; x < W + 48; x += 24) {
      ctx.fillStyle = 'rgba(134, 239, 172, 0.28)';
      ctx.beginPath();
      ctx.moveTo(x, playH + grassH);
      ctx.lineTo(x + 9, playH);
      ctx.lineTo(x + 17, playH);
      ctx.lineTo(x + 8, playH + grassH);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp sunlit top edge highlight
    ctx.fillStyle = 'rgba(220, 252, 231, 0.65)';
    ctx.fillRect(0, playH, W, 2.2);

    // Subtle dark grass overhang line
    ctx.fillStyle = 'rgba(5, 46, 22, 0.65)';
    ctx.fillRect(0, playH + grassH - 2, W, 2);
    ctx.restore();

    // 2. Thin earthy transition rim beneath grass
    const earthY = playH + grassH;
    const earthRimH = 6;
    const earthRimGrad = ctx.createLinearGradient(0, earthY, 0, earthY + earthRimH);
    earthRimGrad.addColorStop(0, '#5b3f30');
    earthRimGrad.addColorStop(1, '#262127');
    ctx.fillStyle = earthRimGrad;
    ctx.fillRect(0, earthY, W, earthRimH);

    // 3. Layered earthy/dark-slate tiled ground harmonizing with dark lab chassis
    const slateY = earthY + earthRimH;
    const slateH = Math.max(0, H - slateY);
    const slateGrad = ctx.createLinearGradient(0, slateY, 0, H);
    slateGrad.addColorStop(0.0, '#1c2434');
    slateGrad.addColorStop(0.45, '#121a2a');
    slateGrad.addColorStop(1.0, '#0a0f1c');
    ctx.fillStyle = slateGrad;
    ctx.fillRect(0, slateY, W, slateH);

    // Subtle scrolling staggered slate/soil block grid (period 48px)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, slateY, W, slateH);
    ctx.clip();

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    // Horizontal course lines
    ctx.beginPath();
    ctx.moveTo(0, slateY + 18);
    ctx.lineTo(W, slateY + 18);
    ctx.moveTo(0, slateY + 38);
    ctx.lineTo(W, slateY + 38);
    ctx.stroke();

    // Vertical staggered brick joints + subtle top bevel
    for (let x = -48 - offset; x < W + 48; x += 48) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.fillRect(x + 2, slateY + 1, 44, 15);
      ctx.fillRect(x + 26, slateY + 20, 44, 16);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.beginPath();
      ctx.moveTo(x, slateY);
      ctx.lineTo(x, slateY + 18);
      ctx.moveTo(x + 24, slateY + 18);
      ctx.lineTo(x + 24, slateY + 38);
      ctx.moveTo(x, slateY + 38);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.restore();

    // Ultra-subtle ground caption centered inside bottom band
    const caption = mode === 'challenge'
      ? '空格 / 点击屏幕拍打翅膀'
      : '5→6→1 神经网络 · 实时决策';
    ctx.save();
    ctx.font = '500 11.5px ' + FONT_UI;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = mode === 'challenge'
      ? 'rgba(125, 211, 252, 0.72)'
      : 'rgba(203, 213, 225, 0.50)';
    ctx.fillText(caption, W * 0.5, playH + groundH * 0.65);
    ctx.restore();
  }

  function drawRibbonTrail(ctx, trail, pipeSpeed, theme) {
    if (!trail || trail.length < 2) return;
    const len = trail.length;
    const speed = pipeSpeed || 3.1;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 1; i < len; i++) {
      const t = i / (len - 1); // 0 oldest -> 1 newest
      const x0 = trail[i - 1].x - 5 - (len - 1 - (i - 1)) * speed;
      const y0 = trail[i - 1].y;
      const x1 = trail[i].x - 5 - (len - 1 - i) * speed;
      const y1 = trail[i].y;

      let stroke;
      if (theme === 'player') {
        const alpha = 0.05 + t * t * 0.62;
        stroke = t > 0.58
          ? 'rgba(186, 230, 253, ' + alpha.toFixed(3) + ')'
          : 'rgba(56, 189, 248, ' + alpha.toFixed(3) + ')';
      } else {
        // Luminous gold -> amber -> crimson fading tail
        const alpha = 0.06 + t * t * 0.66;
        if (t > 0.64) {
          stroke = 'rgba(253, 224, 71, ' + alpha.toFixed(3) + ')';
        } else if (t > 0.30) {
          stroke = 'rgba(251, 146, 60, ' + alpha.toFixed(3) + ')';
        } else {
          stroke = 'rgba(244, 63, 94, ' + alpha.toFixed(3) + ')';
        }
      }

      // Sleek tapered outer glow ribbon
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.0 + Math.pow(t, 1.35) * 6.8;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();

      // Bright inner comet core near tail
      if (t > 0.38) {
        ctx.strokeStyle = theme === 'player'
          ? 'rgba(255, 255, 255, ' + ((t - 0.38) * 0.72).toFixed(3) + ')'
          : 'rgba(254, 249, 195, ' + ((t - 0.38) * 0.72).toFixed(3) + ')';
        ctx.lineWidth = 0.6 + t * 2.2;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawCrown(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.beginPath();
    ctx.moveTo(-6.5, 2);
    ctx.lineTo(-7.5, -5);
    ctx.lineTo(-2.8, -1.5);
    ctx.lineTo(0, -7.5);
    ctx.lineTo(2.8, -1.5);
    ctx.lineTo(7.5, -5);
    ctx.lineTo(6.5, 2);
    ctx.closePath();

    const cg = ctx.createLinearGradient(0, -7.5, 0, 2);
    cg.addColorStop(0, '#fef08a');
    cg.addColorStop(0.55, '#facc15');
    cg.addColorStop(1, '#d97706');
    ctx.fillStyle = cg;
    ctx.fill();

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 0.9;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Tiny crimson center jewel
    ctx.fillStyle = '#f43f5e';
    ctx.beginPath();
    ctx.arc(0, -1.4, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawFloatingBadge(ctx, x, y, text, bg, border, textColor) {
    ctx.save();
    ctx.font = '700 10px ' + FONT_MONO;
    const tw = ctx.measureText(text).width;
    const pw = tw + 10;
    const ph = 15;
    traceRoundRect(ctx, x - pw * 0.5, y - ph * 0.5, pw, ph, 7.5);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = textColor;
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  function drawBirdSprite(ctx, bird, style, frameCount) {
    const isLeader = style === 'leader';
    const isPlayer = style === 'player';
    const isRival = style === 'rival';
    const isHero = isLeader || isPlayer;

    const scale = isLeader ? 1.12 : (isPlayer ? 1.08 : (isRival ? 1.04 : 0.96));
    const wingWave = Math.sin(bird.wingPhase || 0);
    const flapBoost = bird.flapFlash || 0;
    const wingAngle = -0.32 + wingWave * 0.52 - flapBoost * 0.58;

    ctx.save();
    ctx.translate(bird.x, bird.y);

    // Pulsing radial aura for leader / player / rival (drawn behind body)
    if (isLeader) {
      const pulse = 1.0 + 0.14 * Math.sin(frameCount * 0.14);
      const auraR = 34 * pulse;
      const aura = ctx.createRadialGradient(0, 0, 5, 0, 0, auraR);
      aura.addColorStop(0.0, 'rgba(253, 224, 71, 0.58)');
      aura.addColorStop(0.42, 'rgba(249, 115, 22, 0.30)');
      aura.addColorStop(0.75, 'rgba(244, 63, 94, 0.12)');
      aura.addColorStop(1.0, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    } else if (isPlayer) {
      const pulse = 1.0 + 0.12 * Math.sin(frameCount * 0.14);
      const auraR = 31 * pulse;
      const aura = ctx.createRadialGradient(0, 0, 5, 0, 0, auraR);
      aura.addColorStop(0.0, 'rgba(186, 230, 253, 0.55)');
      aura.addColorStop(0.48, 'rgba(56, 189, 248, 0.28)');
      aura.addColorStop(1.0, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    } else if (isRival) {
      const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, 26);
      aura.addColorStop(0.0, 'rgba(253, 224, 71, 0.36)');
      aura.addColorStop(1.0, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(bird.angle || 0);
    ctx.scale(scale, scale);

    if (isHero) {
      ctx.shadowColor = isLeader ? 'rgba(251, 146, 60, 0.72)' : 'rgba(56, 189, 248, 0.75)';
      ctx.shadowBlur = 12;
    }

    // Palette per bird type
    const hue = bird.hue !== undefined ? bird.hue : 200;
    let bodyTop;
    let bodyMid;
    let bodyBot;
    let outline;
    let wingFill;
    let wingEdge;

    if (isLeader) {
      bodyTop = '#fef08a';
      bodyMid = '#f59e0b';
      bodyBot = '#ea580c';
      outline = '#7c2d12';
      wingFill = '#fde047';
      wingEdge = '#e11d48';
    } else if (isPlayer) {
      bodyTop = '#ffffff';
      bodyMid = '#7dd3fc';
      bodyBot = '#0284c7';
      outline = '#0c4a6e';
      wingFill = '#e0f2fe';
      wingEdge = '#0369a1';
    } else if (isRival) {
      bodyTop = '#fef9c3';
      bodyMid = '#fbbf24';
      bodyBot = '#d97706';
      outline = '#78350f';
      wingFill = '#fde68a';
      wingEdge = '#e11d48';
    } else {
      bodyTop = 'hsl(' + hue + ', 92%, 78%)';
      bodyMid = 'hsl(' + hue + ', 85%, 60%)';
      bodyBot = 'hsl(' + hue + ', 78%, 42%)';
      outline = 'hsla(' + hue + ', 72%, 18%, 0.82)';
      wingFill = 'hsl(' + hue + ', 90%, 72%)';
      wingEdge = 'hsla(' + hue + ', 80%, 28%, 0.65)';
    }

    // 1. Sleek tail plumes
    ctx.beginPath();
    ctx.moveTo(-11, -1);
    ctx.lineTo(-20, -5.5);
    ctx.lineTo(-16.5, 0.5);
    ctx.lineTo(-19.5, 4.5);
    ctx.lineTo(-10, 3.5);
    ctx.closePath();
    ctx.fillStyle = isLeader ? '#e11d48' : (isPlayer ? '#38bdf8' : bodyBot);
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = isHero ? 1.15 : 0.9;
    ctx.stroke();

    // 2. Plump oval body
    ctx.beginPath();
    ctx.ellipse(0, 0, 14.5, 11.8, 0, 0, Math.PI * 2);
    const bodyGrad = ctx.createLinearGradient(0, -12, 0, 12);
    bodyGrad.addColorStop(0.0, bodyTop);
    bodyGrad.addColorStop(0.55, bodyMid);
    bodyGrad.addColorStop(1.0, bodyBot);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Disable blur for fine inner details so edges stay razor sharp
    ctx.shadowBlur = 0;

    // Soft belly highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.ellipse(2, 5.2, 8.5, 4.2, -0.06, 0, Math.PI * 2);
    ctx.fill();

    // Crisp body outline
    ctx.beginPath();
    ctx.ellipse(0, 0, 14.5, 11.8, 0, 0, Math.PI * 2);
    ctx.strokeStyle = outline;
    ctx.lineWidth = isHero ? 1.45 : 1.05;
    ctx.stroke();

    // 3. Orange two-tone beak
    ctx.beginPath();
    ctx.moveTo(11.5, -2.2);
    ctx.lineTo(20.5, 0.8);
    ctx.lineTo(11.5, 2.2);
    ctx.closePath();
    ctx.fillStyle = '#fb923c';
    ctx.fill();
    ctx.strokeStyle = '#7c2d12';
    ctx.lineWidth = 0.95;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(11.5, 1.8);
    ctx.lineTo(18.5, 1.8);
    ctx.lineTo(11.8, 5.2);
    ctx.closePath();
    ctx.fillStyle = '#ea580c';
    ctx.fill();
    ctx.stroke();

    // 4. Expressive eye (sclera + dark pupil + catchlight)
    ctx.beginPath();
    ctx.arc(6.6, -3.5, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 1.0;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(8.1, -3.4, 2.15, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(8.8, -4.3, 0.85, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    // 5. Fluttering animated wing (pivoted near back center)
    ctx.save();
    ctx.translate(-2.5, 2.2);
    ctx.rotate(wingAngle);

    ctx.beginPath();
    ctx.ellipse(-2.5, 0.5, 8.6, 5.0, -0.1, 0, Math.PI * 2);
    ctx.fillStyle = wingFill;
    ctx.fill();
    ctx.strokeStyle = wingEdge;
    ctx.lineWidth = isLeader ? 1.85 : (isHero ? 1.35 : 1.05);
    ctx.stroke();

    // Subtle wing feather crease
    ctx.strokeStyle = isLeader ? 'rgba(225, 29, 72, 0.55)' : 'rgba(255, 255, 255, 0.40)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(-8.0, 0.2);
    ctx.quadraticCurveTo(-2.5, 3.0, 3.0, 0.4);
    ctx.stroke();

    ctx.restore();

    // 6. Golden crown on leader (and subtle small crown on rival)
    if (isLeader) {
      drawCrown(ctx, 1.5, -13.5, 0.95);
    } else if (isRival) {
      drawCrown(ctx, 1.5, -13.0, 0.72);
    }

    ctx.restore();

    // 7. Upright floating badges for challenge mode
    if (isPlayer) {
      drawFloatingBadge(
        ctx,
        bird.x,
        bird.y - 29,
        'YOU',
        'rgba(2, 132, 199, 0.88)',
        'rgba(186, 230, 253, 0.85)',
        '#f8fafc'
      );
    } else if (isRival) {
      drawFloatingBadge(
        ctx,
        bird.x,
        bird.y - 27,
        'AI',
        'rgba(120, 53, 15, 0.82)',
        'rgba(253, 224, 71, 0.78)',
        '#fef08a'
      );
    }
  }

  function drawBirds(ctx, state, world) {
    const mode = state.mode || 'training';
    const birds = state.birds || [];
    const pipeSpeed = world.pipeSpeed || 3.1;
    const frameCount = state.frameCount || 0;

    if (mode === 'challenge') {
      const rival = state.rivalBird;
      const player = state.playerBird;

      if (rival && rival.alive) {
        if (rival.trail && rival.trail.length > 1) {
          drawRibbonTrail(ctx, rival.trail, pipeSpeed, 'leader');
        }
        ctx.save();
        ctx.globalAlpha = 0.82;
        drawBirdSprite(ctx, rival, 'rival', frameCount);
        ctx.restore();
      }

      if (player && player.alive) {
        if (player.trail && player.trail.length > 1) {
          drawRibbonTrail(ctx, player.trail, pipeSpeed, 'player');
        }
        drawBirdSprite(ctx, player, 'player', frameCount);
      }
      return;
    }

    const leader = state.leaderBird;
    const popSize = Math.max(1, state.populationSize || birds.length || 1);
    const aliveFrac = Math.min(1, (state.aliveCount || 0) / popSize);
    const normalAlpha = mode === 'solo' ? 0.85 : Math.min(0.82, 0.50 + (1 - aliveFrac) * 0.28);

    // Draw non-leader alive birds first
    if (birds.length > 0) {
      ctx.save();
      ctx.globalAlpha = normalAlpha;
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        if (!b || !b.alive) continue;
        if (b.isLeader || (leader && b.id === leader.id)) continue;
        drawBirdSprite(ctx, b, 'normal', frameCount);
      }
      ctx.restore();
    }

    // Draw #1 leader LAST with glowing ribbon trail, aura, crimson wing edge & golden crown
    if (leader && leader.alive) {
      if (leader.trail && leader.trail.length > 1) {
        drawRibbonTrail(ctx, leader.trail, pipeSpeed, 'leader');
      }
      drawBirdSprite(ctx, leader, 'leader', frameCount);
    }
  }

  function drawFeathers(ctx, feathers) {
    if (!feathers || feathers.length === 0) return;
    ctx.save();
    for (let i = 0; i < feathers.length; i++) {
      const f = feathers[i];
      if (!f || f.alpha <= 0.01) continue;

      const len = f.length || 11;
      const wid = (f.size || 5) * 0.52;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.alpha));
      ctx.translate(f.x, f.y);
      ctx.rotate(f.angle || 0);

      // Curved leaf-like feather silhouette
      ctx.beginPath();
      ctx.moveTo(-len * 0.55, 0);
      ctx.quadraticCurveTo(-len * 0.1, -wid * 1.45, len * 0.55, -wid * 0.12);
      ctx.quadraticCurveTo(-len * 0.05, wid * 1.3, -len * 0.55, 0);
      ctx.closePath();
      ctx.fillStyle = f.color || '#fde047';
      ctx.fill();

      // Delicate central quill line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(-len * 0.72, 0.2);
      ctx.quadraticCurveTo(0, -wid * 0.25, len * 0.45, -wid * 0.1);
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();
  }

  function drawPopups(ctx, popups) {
    if (!popups || popups.length === 0) return;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < popups.length; i++) {
      const pop = popups[i];
      if (!pop || pop.alpha <= 0.01) continue;
      const isRecord = String(pop.text).indexOf('新纪录') !== -1;

      ctx.globalAlpha = Math.max(0, Math.min(1, pop.alpha));
      ctx.font = (isRecord ? '800 17px ' : '700 15px ') + FONT_UI;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(7, 18, 36, 0.78)';
      ctx.strokeText(pop.text, pop.x, pop.y);

      ctx.fillStyle = pop.color || '#fde047';
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  function drawHudPill(ctx, x, y, h, text, dotColor, alignRight) {
    ctx.save();
    ctx.font = '600 12.5px ' + FONT_UI;
    const tw = ctx.measureText(text).width;
    const padL = dotColor ? 22 : 12;
    const padR = 12;
    const w = Math.ceil(tw + padL + padR);
    const drawX = alignRight ? x - w : x;

    traceRoundRect(ctx, drawX, y, w, h, h * 0.5);
    ctx.fillStyle = 'rgba(7, 17, 34, 0.66)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Subtle inner top highlight line
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(drawX + 12, y + 1.4);
    ctx.lineTo(drawX + w - 12, y + 1.4);
    ctx.stroke();

    if (dotColor) {
      ctx.fillStyle = dotColor;
      ctx.beginPath();
      ctx.arc(drawX + 12, y + h * 0.5, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(text, drawX + (dotColor ? 21 : 12), y + h * 0.5 + 0.5);
    ctx.restore();
  }

  function drawHud(ctx, W, state) {
    const mode = state.mode || 'training';
    const currentScore = state.currentScore !== undefined ? state.currentScore : 0;
    const bestScore = state.bestEverScore !== undefined ? state.bestEverScore : 0;
    const generation = state.generation !== undefined ? state.generation : 1;
    const aliveCount = state.aliveCount !== undefined ? state.aliveCount : 0;
    const populationSize = state.populationSize !== undefined ? state.populationSize : 100;

    // Top-left status pill
    let leftText;
    let leftDot;
    if (mode === 'solo') {
      leftText = '冠军独飞';
      leftDot = '#facc15';
    } else if (mode === 'challenge') {
      const pScore = state.playerBird ? state.playerBird.score : currentScore;
      const rScore = state.rivalBird ? state.rivalBird.score : 0;
      leftText = '你 ' + pScore + ' : ' + rScore + ' AI';
      leftDot = '#38bdf8';
    } else {
      leftText = '存活 ' + aliveCount + ' / ' + populationSize;
      leftDot = aliveCount > 0 ? '#4ade80' : '#fb7185';
    }
    drawHudPill(ctx, 14, 14, 30, leftText, leftDot, false);

    // Top-right generation / best record pill
    let rightText;
    let rightDot;
    if (mode === 'training') {
      rightText = '第 ' + generation + ' 代';
      rightDot = '#fde047';
    } else {
      rightText = '最高纪录 ' + bestScore;
      rightDot = '#f59e0b';
    }
    drawHudPill(ctx, W - 14, 14, 30, rightText, rightDot, true);

    // Top-center large tabular score cleanly balanced between left/right HUD pills
    ctx.save();
    ctx.font = '800 44px ' + FONT_SCORE;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const scoreStr = String(currentScore);

    ctx.shadowColor = 'rgba(4, 14, 32, 0.58)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 3;

    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(7, 22, 46, 0.62)';
    ctx.strokeText(scoreStr, W * 0.5, 11);

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    const scoreGrad = ctx.createLinearGradient(0, 11, 0, 56);
    scoreGrad.addColorStop(0.0, '#ffffff');
    scoreGrad.addColorStop(0.65, '#f1f5f9');
    scoreGrad.addColorStop(1.0, '#bae6fd');
    ctx.fillStyle = scoreGrad;
    ctx.fillText(scoreStr, W * 0.5, 11);
    ctx.restore();
  }

  function drawVignetteAndFlash(ctx, W, H, flashAlpha) {
    // Ultra-subtle inner edge vignette to seat canvas smoothly in lab chassis
    const edge = ctx.createRadialGradient(W * 0.5, H * 0.45, W * 0.32, W * 0.5, H * 0.45, H * 0.72);
    edge.addColorStop(0, 'rgba(0, 0, 0, 0)');
    edge.addColorStop(1, 'rgba(4, 12, 26, 0.28)');
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, W, H);

    // Screen flash overlay on generation evolve or collision
    if (flashAlpha && flashAlpha > 0.005) {
      ctx.fillStyle = 'rgba(255, 250, 236, ' + Math.min(0.65, flashAlpha * 0.85).toFixed(3) + ')';
      ctx.fillRect(0, 0, W, H);
    }
  }

  /**
   * Pure HTML5 Canvas 2D renderer for the Flappy Bird evolutionary arena.
   */
  NS.renderGame = function renderGame(ctx, width, height, state) {
    if (!ctx || !state || !width || !height) return;

    const world = state.world || DEFAULT_WORLD;
    const W = world.width || DEFAULT_WORLD.width;
    const H = world.height || DEFAULT_WORLD.height;
    const groundH = world.groundHeight || DEFAULT_WORLD.groundHeight;
    const playH = world.playHeight || (H - groundH);
    const frameCount = state.frameCount || 0;
    const mode = state.mode || 'training';

    const focusBird = mode === 'challenge'
      ? (state.playerBird || state.leaderBird)
      : state.leaderBird;
    const focusPipe = mode === 'challenge'
      ? (state.nextPipeForPlayer || state.nextPipeForLeader)
      : state.nextPipeForLeader;

    ctx.save();
    ctx.scale(width / W, height / H);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    // 1. Sky gradient, twinkling stars, sun / dawn halo
    drawSkyAndHorizon(ctx, W, playH, frameCount);

    // 2. Parallax fluffy clouds + layered skyline silhouette
    drawParallaxLayers(ctx, W, playH, state.cloudOffset || 0, frameCount);

    // 3. Beveled emerald/jade cylindrical pipes + translucent gap corridor + caliper
    drawPipes(ctx, state.pipes, world, focusPipe);

    // 4. Crisp dashed neural sightlines when enabled
    if (state.showSightlines && focusBird && focusPipe) {
      drawNeuralSightlines(ctx, focusBird, focusPipe, world, mode === 'challenge');
    }

    // 5. Scrolling lush grass + earthy/slate ground strip + subtle caption
    drawGround(ctx, W, H, playH, groundH, state.groundOffset || 0, mode);

    // 6. Flocks of birds + highlighted leader / challenge rival & player
    drawBirds(ctx, state, world);

    // 7. Delicate drifting feathers
    drawFeathers(ctx, state.feathers);

    // 8. Floating score popups
    drawPopups(ctx, state.popups);

    // 9. Crisp in-canvas HUD
    drawHud(ctx, W, state);

    // 10. Edge vignette + screen flash overlay
    drawVignetteAndFlash(ctx, W, H, state.flashAlpha || 0);

    ctx.restore();
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
