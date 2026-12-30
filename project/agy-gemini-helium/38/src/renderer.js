/* Storybook hand-drawn Canvas 2D renderer for the 11-level Suika Merge game. */
(function (global) {
  'use strict';

  const config =
    typeof module !== 'undefined' && module.exports && typeof require === 'function'
      ? require('./fruits.js')
      : global.SuikaConfig;

  const TAU = Math.PI * 2;
  const JAR_RADIUS = 22;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function hexToRgb(hex) {
    if (!hex || typeof hex !== 'string') return { r: 60, g: 38, b: 28 };
    const clean = hex.replace('#', '');
    const full =
      clean.length === 3
        ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
        : clean.slice(0, 6);
    const num = parseInt(full, 16);
    if (Number.isNaN(num)) return { r: 60, g: 38, b: 28 };
    return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
  }

  function rgba(hex, alpha) {
    const c = hexToRgb(hex);
    return `rgba(${c.r}, ${c.g}, ${c.b}, ${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  function mixHex(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    const k = clamp(t, 0, 1);
    const r = Math.round(a.r + (b.r - a.r) * k);
    const g = Math.round(a.g + (b.g - a.g) * k);
    const bl = Math.round(a.b + (b.b - a.b) * k);
    return `rgb(${r}, ${g}, ${bl})`;
  }

  // Deterministic pseudo-random helper in [0, 1) (zero flicker across frames).
  function hash01(seed) {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function getStrokeWidth(r, outlineScale) {
    const base = Math.max(1.15, Math.min(5.0, r * 0.044 + 1.0));
    return base * (outlineScale > 0 ? outlineScale : 1);
  }

  function roundedBottomJarPath(ctx, w, h, radius) {
    const r = Math.max(0, Math.min(radius, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h - r);
    ctx.quadraticCurveTo(w, h, w - r, h);
    ctx.lineTo(r, h);
    ctx.quadraticCurveTo(0, h, 0, h - r);
    ctx.closePath();
  }

  function openBottomJarPath(ctx, w, h, radius) {
    const r = Math.max(0, Math.min(radius, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, h - r);
    ctx.quadraticCurveTo(0, h, r, h);
    ctx.lineTo(w - r, h);
    ctx.quadraticCurveTo(w, h, w, h - r);
    ctx.lineTo(w, 0);
  }

  function roundedRectPath(ctx, x, y, w, h, rad) {
    const r = Math.max(0, Math.min(rad, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Draws a soft storybook leaf with central vein and highlight edge.
  function drawLeaf(ctx, x, y, length, width, angle, color, darkColor, outlineColor, lw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const grad = ctx.createLinearGradient(0, -width * 0.5, length, width * 0.5);
    grad.addColorStop(0, mixHex(color, '#F4FFE0', 0.34));
    grad.addColorStop(0.55, color);
    grad.addColorStop(1, darkColor || mixHex(color, outlineColor, 0.28));

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(length * 0.24, -width * 0.95, length * 0.72, -width * 0.85, length, 0);
    ctx.bezierCurveTo(length * 0.72, width * 0.85, length * 0.24, width * 0.95, 0, 0);
    ctx.closePath();

    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle sunlit upper half sheen
    ctx.beginPath();
    ctx.moveTo(length * 0.08, -width * 0.05);
    ctx.bezierCurveTo(length * 0.3, -width * 0.62, length * 0.65, -width * 0.55, length * 0.86, -width * 0.06);
    ctx.quadraticCurveTo(length * 0.48, -width * 0.14, length * 0.08, -width * 0.05);
    ctx.fillStyle = 'rgba(255, 255, 232, 0.28)';
    ctx.fill();

    // Center vein
    ctx.beginPath();
    ctx.moveTo(length * 0.06, 0);
    ctx.quadraticCurveTo(length * 0.45, -width * 0.08, length * 0.82, 0);
    ctx.strokeStyle = mixHex(darkColor || color, '#E9FFD1', 0.42);
    ctx.lineWidth = Math.max(0.7, lw * 0.48);
    ctx.stroke();

    // Warm dark outline
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(length * 0.24, -width * 0.95, length * 0.72, -width * 0.85, length, 0);
    ctx.bezierCurveTo(length * 0.72, width * 0.85, length * 0.24, width * 0.95, 0, 0);
    ctx.closePath();
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = Math.max(0.95, lw * 0.72);
    ctx.stroke();

    ctx.restore();
  }

  // Draws a soft curved crescent specular highlight + optional tiny dot.
  function drawGlossHighlight(ctx, r, cxRatio, cyRatio, rxRatio, ryRatio, rot, alpha, includeDot) {
    ctx.save();
    ctx.translate(r * cxRatio, r * cyRatio);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * rxRatio, r * ryRatio, 0, 0, TAU);
    ctx.fillStyle = `rgba(255, 255, 248, ${alpha})`;
    ctx.fill();
    if (includeDot !== false) {
      ctx.beginPath();
      ctx.ellipse(r * rxRatio * 0.95, r * ryRatio * 1.15, r * ryRatio * 0.56, r * ryRatio * 0.44, 0.25, 0, TAU);
      ctx.fillStyle = `rgba(255, 255, 248, ${(alpha * 0.86).toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
  }

  // Soft warm ambient underside bounce light clipped inside body.
  function drawRimBounce(ctx, r, colorHex, alpha) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(r * 0.08, r * 0.22, r * 0.84, 0.25 * Math.PI, 0.85 * Math.PI);
    ctx.strokeStyle = rgba(colorHex, alpha);
    ctx.lineWidth = Math.max(1.2, r * 0.08);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  function drawFourPointSparkle(ctx, x, y, size, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.quadraticCurveTo(size * 0.18, -size * 0.18, size, 0);
    ctx.quadraticCurveTo(size * 0.18, size * 0.18, 0, size);
    ctx.quadraticCurveTo(-size * 0.18, size * 0.18, -size, 0);
    ctx.quadraticCurveTo(-size * 0.18, -size * 0.18, 0, -size);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Subtle pearlescent teardrop seed pointing radially outward from center when drawn at angle.
  function drawTeardropSeed(ctx, x, y, len, wid, angle, color, lw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(-len * 0.55, 0);
    ctx.bezierCurveTo(-len * 0.1, -wid, len * 0.65, -wid * 0.78, len * 0.55, 0);
    ctx.bezierCurveTo(len * 0.65, wid * 0.78, -len * 0.1, wid, -len * 0.55, 0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (len >= 4.2) {
      ctx.beginPath();
      ctx.ellipse(-len * 0.06, -wid * 0.25, len * 0.19, wid * 0.16, -0.2, 0, TAU);
      ctx.fillStyle = 'rgba(255, 252, 240, 0.58)';
      ctx.fill();
    }
    if (lw > 0) {
      ctx.strokeStyle = 'rgba(30, 18, 16, 0.35)';
      ctx.lineWidth = Math.max(0.4, lw * 0.22);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Shared 5-point calyx helper (orange & tomato).
  function drawStarCalyx(ctx, cx, cy, outerR, innerR, points, fillLight, fillDark, outlineColor, lw, curl) {
    ctx.save();
    ctx.translate(cx, cy);
    const grad = ctx.createRadialGradient(0, -innerR * 0.2, innerR * 0.1, 0, innerR * 0.4, outerR * 1.15);
    grad.addColorStop(0, fillLight);
    grad.addColorStop(1, fillDark);

    ctx.beginPath();
    for (let i = 0; i < points; i++) {
      const a0 = -Math.PI * 0.5 + (i / points) * TAU + 0.18;
      const aTip = a0 + (TAU / points) * 0.5;
      const aMid1 = a0 + (TAU / points) * 0.22;
      const aMid2 = a0 + (TAU / points) * 0.78;
      const tipScale = curl ? 1 + (i % 2 === 0 ? 0.14 : -0.02) : 1;
      const ix = Math.cos(a0) * innerR;
      const iy = Math.sin(a0) * innerR * 0.48;
      const tx = Math.cos(aTip) * outerR * tipScale;
      const ty = Math.sin(aTip) * outerR * (curl ? 0.58 : 0.45) + (curl ? outerR * 0.14 : 0);
      if (i === 0) ctx.moveTo(ix, iy);
      else ctx.lineTo(ix, iy);
      ctx.quadraticCurveTo(
        Math.cos(aMid1) * outerR * 0.62,
        Math.sin(aMid1) * outerR * 0.34 - (curl ? outerR * 0.08 : 0),
        tx,
        ty
      );
      ctx.quadraticCurveTo(
        Math.cos(aMid2) * outerR * 0.62,
        Math.sin(aMid2) * outerR * 0.34 - (curl ? outerR * 0.04 : 0),
        Math.cos(a0 + TAU / points) * innerR,
        Math.sin(a0 + TAU / points) * innerR * 0.48
      );
    }
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = outlineColor;
    ctx.lineWidth = Math.max(0.85, lw * 0.68);
    ctx.stroke();
    ctx.restore();
  }

  // Body painters for each of the 11 fruits. Each draws centered at (0, 0) with physics radius r.

  function drawGrape(ctx, r, def, lw) {
    const grad = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.08, 0, r * 0.05, r * 1.06);
    grad.addColorStop(0, '#E0C0FF');
    grad.addColorStop(0.28, def.highlightColor);
    grad.addColorStop(0.68, def.bodyColor);
    grad.addColorStop(1, def.shadowColor);

    // Subtle plump berry silhouette with delicate crown dimple
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94);
    ctx.bezierCurveTo(r * 0.56, -r * 1.02, r * 1.02, -r * 0.54, r * 1.0, 0.04 * r);
    ctx.bezierCurveTo(r * 0.98, r * 0.64, r * 0.54, r * 1.01, 0, r * 1.0);
    ctx.bezierCurveTo(-r * 0.54, r * 1.01, -r * 0.98, r * 0.64, -r * 1.0, 0.04 * r);
    ctx.bezierCurveTo(-r * 1.02, -r * 0.54, -r * 0.56, -r * 1.02, 0, -r * 0.94);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Powdery matte waxy bloom patch
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.26, r * 0.44, r * 0.32, -0.58, 0, TAU);
    ctx.fillStyle = 'rgba(240, 224, 255, 0.30)';
    ctx.fill();
    drawRimBounce(ctx, r, '#D7A8FF', 0.32);
    // Tiny top dimple shadow
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.86, r * 0.26, r * 0.11, 0, 0, TAU);
    ctx.fillStyle = rgba(def.shadowColor, 0.45);
    ctx.fill();
    ctx.restore();

    drawGlossHighlight(ctx, r, -0.35, -0.44, 0.2, 0.1, -0.62, 0.72, true);

    // Warm outline
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.94);
    ctx.bezierCurveTo(r * 0.56, -r * 1.02, r * 1.02, -r * 0.54, r * 1.0, 0.04 * r);
    ctx.bezierCurveTo(r * 0.98, r * 0.64, r * 0.54, r * 1.01, 0, r * 1.0);
    ctx.bezierCurveTo(-r * 0.54, r * 1.01, -r * 0.98, r * 0.64, -r * 1.0, 0.04 * r);
    ctx.bezierCurveTo(-r * 1.02, -r * 0.54, -r * 0.56, -r * 1.02, 0, -r * 0.94);
    ctx.closePath();
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Cute tiny mint leaf on the left
    drawLeaf(ctx, -r * 0.04, -r * 0.98, r * 0.62, r * 0.34, -2.55, '#68CE78', '#3B944A', '#265630', lw);

    // Curled woody brown vine stem
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.91);
    ctx.bezierCurveTo(r * 0.04, -r * 1.24, r * 0.26, -r * 1.38, r * 0.44, -r * 1.25);
    ctx.bezierCurveTo(r * 0.56, -r * 1.16, r * 0.48, -r * 1.02, r * 0.34, -r * 1.08);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = Math.max(1.8, lw * 1.5);
    ctx.stroke();
    ctx.strokeStyle = def.stemColor;
    ctx.lineWidth = Math.max(0.95, lw * 0.8);
    ctx.stroke();

    // Tiny crown bump ring where stem joins berry
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.91, r * 0.14, r * 0.065, 0, 0, TAU);
    ctx.fillStyle = def.stemColor;
    ctx.fill();
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = Math.max(0.75, lw * 0.5);
    ctx.stroke();
  }

  function traceCherryBody(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.84);
    ctx.bezierCurveTo(r * 0.46, -r * 1.10, r * 1.05, -r * 0.68, r * 1.0, 0.02 * r);
    ctx.bezierCurveTo(r * 0.96, r * 0.68, r * 0.50, r * 1.01, 0, r * 0.99);
    ctx.bezierCurveTo(-r * 0.50, r * 1.01, -r * 0.96, r * 0.68, -r * 1.0, 0.02 * r);
    ctx.bezierCurveTo(-r * 1.05, -r * 0.68, -r * 0.46, -r * 1.10, 0, -r * 0.84);
    ctx.closePath();
  }

  function drawCherry(ctx, r, def, lw) {
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.06, 0, r * 0.08, r * 1.08);
    grad.addColorStop(0, '#FFAEBC');
    grad.addColorStop(0.24, def.highlightColor);
    grad.addColorStop(0.62, def.bodyColor);
    grad.addColorStop(1, def.shadowColor);

    traceCherryBody(ctx, r);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.clip();
    drawRimBounce(ctx, r, '#FF9BAE', 0.34);
    // Soft heart-dimple hollow shadow under stem socket
    const dimpleGrad = ctx.createRadialGradient(0, -r * 0.84, r * 0.02, 0, -r * 0.78, r * 0.36);
    dimpleGrad.addColorStop(0, rgba(def.shadowColor, 0.65));
    dimpleGrad.addColorStop(1, rgba(def.shadowColor, 0));
    ctx.fillStyle = dimpleGrad;
    ctx.beginPath();
    ctx.arc(0, -r * 0.78, r * 0.36, 0, TAU);
    ctx.fill();
    ctx.restore();

    // Glossy ruby specular highlights
    drawGlossHighlight(ctx, r, -0.41, -0.34, 0.22, 0.11, -0.78, 0.82, true);
    drawGlossHighlight(ctx, r, 0.46, -0.46, 0.09, 0.055, 0.55, 0.42, false);

    traceCherryBody(ctx, r);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Twin arched brown stems meeting in a cute node at top
    const nodeX = r * 0.2;
    const nodeY = -r * 1.48;

    ctx.beginPath();
    ctx.moveTo(-r * 0.03, -r * 0.82);
    ctx.bezierCurveTo(-r * 0.12, -r * 1.18, -r * 0.02, -r * 1.38, nodeX, nodeY);
    ctx.moveTo(r * 0.05, -r * 0.82);
    ctx.bezierCurveTo(r * 0.26, -r * 1.06, r * 0.34, -r * 1.30, nodeX, nodeY);
    ctx.strokeStyle = '#3E1F0F';
    ctx.lineWidth = Math.max(2.0, lw * 1.55);
    ctx.stroke();
    ctx.strokeStyle = def.stemColor;
    ctx.lineWidth = Math.max(1.0, lw * 0.8);
    ctx.stroke();

    // Cute bright emerald leaf sprouting from the stem node
    drawLeaf(ctx, nodeX, nodeY, r * 0.68, r * 0.34, 0.22, def.leafColor, '#267834', '#1F4B24', lw);

    // Stem junction knot
    ctx.beginPath();
    ctx.arc(nodeX, nodeY, Math.max(1.5, r * 0.095), 0, TAU);
    ctx.fillStyle = def.stemColor;
    ctx.fill();
    ctx.strokeStyle = '#3E1F0F';
    ctx.lineWidth = Math.max(0.85, lw * 0.58);
    ctx.stroke();
  }

  function drawOrange(ctx, r, def, lw) {
    const rx = r * 1.015;
    const ry = r * 0.985;
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.08, 0, r * 0.06, r * 1.06);
    grad.addColorStop(0, '#FFE79A');
    grad.addColorStop(0.28, def.highlightColor);
    grad.addColorStop(0.68, def.bodyColor);
    grad.addColorStop(1, def.shadowColor);

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.clip();
    drawRimBounce(ctx, r, '#FFD37D', 0.30);

    // Delicate procedural citrus peel pore dots (away from eyes)
    const poreCount = r < 15 ? 10 : 20;
    for (let i = 0; i < poreCount; i++) {
      const a = hash01(i * 3.1 + 1) * TAU;
      const dist = r * (0.58 + hash01(i * 7.3 + 2) * 0.34);
      const px = Math.cos(a) * dist;
      const py = Math.sin(a) * dist;
      // Leave clean face center
      if (Math.abs(px) < r * 0.44 && py > -r * 0.14 && py < r * 0.36) continue;
      const pr = Math.max(0.65, r * (0.022 + hash01(i * 11.7) * 0.015));
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, TAU);
      ctx.fillStyle = py < -r * 0.1 && px < r * 0.2 ? 'rgba(255, 244, 185, 0.42)' : 'rgba(155, 62, 6, 0.24)';
      ctx.fill();
    }
    ctx.restore();

    drawGlossHighlight(ctx, r, -0.34, -0.38, 0.24, 0.11, -0.56, 0.65, true);

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Tilted bright leaf sprouting from top calyx
    drawLeaf(ctx, r * 0.04, -ry * 0.94, r * 0.64, r * 0.32, -0.45, def.leafColor, '#2F8227', '#214E1B', lw);

    // Cute 5-point green star calyx + stubby stem
    drawStarCalyx(ctx, 0, -ry * 0.92, r * 0.30, r * 0.13, 5, '#6CD156', '#338B2B', '#214E1B', lw, false);

    ctx.beginPath();
    ctx.moveTo(0, -ry * 0.92);
    ctx.quadraticCurveTo(-r * 0.03, -ry * 1.12, -r * 0.08, -ry * 1.20);
    ctx.strokeStyle = '#3B2310';
    ctx.lineWidth = Math.max(1.8, lw * 1.45);
    ctx.stroke();
    ctx.strokeStyle = def.stemColor;
    ctx.lineWidth = Math.max(0.95, lw * 0.72);
    ctx.stroke();
  }

  function traceLemonBody(ctx, r) {
    // Plump sunny lemon with subtle adorable top & bottom nubs
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.07);
    ctx.bezierCurveTo(r * 0.22, -r * 1.07, r * 0.30, -r * 0.95, r * 0.56, -r * 0.80);
    ctx.bezierCurveTo(r * 0.96, -r * 0.54, r * 0.99, -r * 0.08, r * 0.97, r * 0.05);
    ctx.bezierCurveTo(r * 0.95, r * 0.52, r * 0.74, r * 0.78, r * 0.44, r * 0.91);
    ctx.bezierCurveTo(r * 0.24, r * 0.99, r * 0.18, r * 1.06, 0, r * 1.06);
    ctx.bezierCurveTo(-r * 0.18, r * 1.06, -r * 0.24, r * 0.99, -r * 0.44, r * 0.91);
    ctx.bezierCurveTo(-r * 0.74, r * 0.78, -r * 0.95, r * 0.52, -r * 0.97, r * 0.05);
    ctx.bezierCurveTo(-r * 0.99, -r * 0.08, -r * 0.96, -r * 0.54, -r * 0.56, -r * 0.80);
    ctx.bezierCurveTo(-r * 0.30, -r * 0.95, -r * 0.22, -r * 1.07, 0, -r * 1.07);
    ctx.closePath();
  }

  function drawLemon(ctx, r, def, lw) {
    const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.08, r * 0.04, r * 0.08, r * 1.12);
    grad.addColorStop(0, '#FFFFD4');
    grad.addColorStop(0.28, def.highlightColor);
    grad.addColorStop(0.66, def.bodyColor);
    grad.addColorStop(1, def.shadowColor);

    traceLemonBody(ctx, r);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.clip();
    drawRimBounce(ctx, r, '#FFF3A8', 0.36);

    // Subtle shading around lower nub tip
    const nubGrad = ctx.createRadialGradient(0, r * 1.02, r * 0.02, 0, r * 0.98, r * 0.40);
    nubGrad.addColorStop(0, 'rgba(182, 130, 0, 0.34)');
    nubGrad.addColorStop(1, 'rgba(182, 130, 0, 0)');
    ctx.fillStyle = nubGrad;
    ctx.beginPath();
    ctx.arc(0, r * 0.98, r * 0.40, 0, TAU);
    ctx.fill();

    // Fine lemon peel pores
    const pores = r < 16 ? 12 : 24;
    for (let i = 0; i < pores; i++) {
      const a = hash01(i * 4.7 + 5) * TAU;
      const d = r * (0.56 + hash01(i * 9.1 + 8) * 0.36);
      const px = Math.cos(a) * d * 0.92;
      const py = Math.sin(a) * d * 0.96;
      if (Math.abs(px) < r * 0.42 && py > -r * 0.14 && py < r * 0.34) continue;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.6, r * 0.021), 0, TAU);
      ctx.fillStyle = py < -r * 0.1 ? 'rgba(255, 255, 230, 0.48)' : 'rgba(176, 128, 4, 0.22)';
      ctx.fill();
    }

    // Pale silky crescent sheen sweeping along left shoulder
    ctx.beginPath();
    ctx.arc(-r * 0.02, 0, r * 0.77, Math.PI * 1.06, Math.PI * 1.43);
    ctx.strokeStyle = 'rgba(255, 255, 238, 0.56)';
    ctx.lineWidth = Math.max(1.8, r * 0.12);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    drawGlossHighlight(ctx, r, -0.34, -0.45, 0.18, 0.09, -0.62, 0.72, false);

    traceLemonBody(ctx, r);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Crisp green leaf sprig (one main leaf + tiny side bud) at top nub
    drawLeaf(ctx, r * 0.03, -r * 1.03, r * 0.56, r * 0.27, -0.36, def.leafColor, '#338C25', '#215419', lw);
    drawLeaf(ctx, -r * 0.02, -r * 1.03, r * 0.36, r * 0.19, -2.52, '#78D64E', '#3D9429', '#215419', lw);

    ctx.beginPath();
    ctx.moveTo(0, -r * 1.02);
    ctx.lineTo(r * 0.03, -r * 1.18);
    ctx.strokeStyle = '#4B3611';
    ctx.lineWidth = Math.max(1.5, lw * 1.1);
    ctx.stroke();
  }

  function drawKiwi(ctx, r, def, lw) {
    // Tiny soft fuzzy rind ticks around outer edge
    const fuzzCount = r < 16 ? 18 : 34;
    ctx.save();
    ctx.strokeStyle = def.rindDarkColor;
    ctx.lineWidth = Math.max(0.75, lw * 0.44);
    for (let i = 0; i < fuzzCount; i++) {
      const a = (i / fuzzCount) * TAU + (hash01(i * 5.3) - 0.5) * 0.09;
      const len = r * (0.055 + hash01(i * 8.9 + 1) * 0.045);
      const tilt = (hash01(i * 2.7 + 4) - 0.5) * 0.45;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r * 0.96), Math.sin(a) * (r * 0.96));
      ctx.lineTo(Math.cos(a + tilt * 0.15) * (r + len), Math.sin(a + tilt * 0.15) * (r + len));
      ctx.stroke();
    }
    ctx.restore();

    // Outer earthy fuzzy brown rind ring
    const rindGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.28, r * 0.4, 0, 0, r * 1.05);
    rindGrad.addColorStop(0, '#BA8552');
    rindGrad.addColorStop(0.75, def.rindColor);
    rindGrad.addColorStop(1, def.rindDarkColor);

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = rindGrad;
    ctx.fill();
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Vibrant emerald-lime inner flesh
    const fleshR = r * 0.855;
    const fleshGrad = ctx.createRadialGradient(-r * 0.18, -r * 0.20, r * 0.1, 0, 0, fleshR);
    fleshGrad.addColorStop(0, '#D7F58E');
    fleshGrad.addColorStop(0.45, def.highlightColor);
    fleshGrad.addColorStop(0.76, def.bodyColor);
    fleshGrad.addColorStop(1, def.shadowColor);

    ctx.beginPath();
    ctx.arc(0, 0, fleshR, 0, TAU);
    ctx.fillStyle = fleshGrad;
    ctx.fill();

    // Subtle translucent pale radial flesh rays + starburst creamy core
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, fleshR, 0, TAU);
    ctx.clip();

    const rayCount = 16;
    ctx.strokeStyle = 'rgba(246, 252, 206, 0.34)';
    ctx.lineWidth = Math.max(0.9, r * 0.045);
    for (let i = 0; i < rayCount; i++) {
      const a = (i / rayCount) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.18, Math.sin(a) * r * 0.18);
      ctx.lineTo(Math.cos(a) * fleshR * 0.94, Math.sin(a) * fleshR * 0.94);
      ctx.stroke();
    }

    // Creamy starburst core
    ctx.beginPath();
    const corePoints = 12;
    for (let i = 0; i < corePoints * 2; i++) {
      const a = (i / (corePoints * 2)) * TAU;
      const rad = i % 2 === 0 ? r * (0.43 + hash01(i * 3.3) * 0.05) : r * 0.31;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const coreGrad = ctx.createRadialGradient(0, 0, r * 0.04, 0, 0, r * 0.48);
    coreGrad.addColorStop(0, '#FFFFEE');
    coreGrad.addColorStop(0.65, def.coreColor);
    coreGrad.addColorStop(1, 'rgba(218, 244, 150, 0.25)');
    ctx.fillStyle = coreGrad;
    ctx.fill();

    // Radiating ring of glossy dark teardrop seeds framing the face
    const seedCount = r < 18 ? 12 : 16;
    for (let i = 0; i < seedCount; i++) {
      const a = (i / seedCount) * TAU + 0.11;
      const sr = r * 0.61;
      const sx = Math.cos(a) * sr;
      const sy = Math.sin(a) * sr;
      drawTeardropSeed(ctx, sx, sy, Math.max(2.6, r * 0.115), Math.max(1.25, r * 0.052), a, def.seedColor, 0);
    }

    // Crisp inner flesh rim shadow
    ctx.beginPath();
    ctx.arc(0, 0, fleshR, 0, TAU);
    ctx.strokeStyle = 'rgba(54, 96, 16, 0.32)';
    ctx.lineWidth = Math.max(1.0, lw * 0.65);
    ctx.stroke();

    // Soft juicy sheen
    ctx.beginPath();
    ctx.arc(0, 0, fleshR * 0.84, Math.PI * 1.12, Math.PI * 1.48);
    ctx.strokeStyle = 'rgba(255, 255, 242, 0.44)';
    ctx.lineWidth = Math.max(1.4, r * 0.085);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  function traceTomatoBody(ctx, r) {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.88);
    ctx.bezierCurveTo(r * 0.56, -r * 1.01, r * 1.04, -r * 0.62, r * 1.02, r * 0.02);
    ctx.bezierCurveTo(r * 1.0, r * 0.64, r * 0.56, r * 0.99, 0, r * 0.97);
    ctx.bezierCurveTo(-r * 0.56, r * 0.99, -r * 1.0, r * 0.64, -r * 1.02, r * 0.02);
    ctx.bezierCurveTo(-r * 1.04, -r * 0.62, -r * 0.56, -r * 1.01, 0, -r * 0.88);
    ctx.closePath();
  }

  function drawTomato(ctx, r, def, lw) {
    const grad = ctx.createRadialGradient(-r * 0.30, -r * 0.32, r * 0.08, 0, r * 0.08, r * 1.08);
    grad.addColorStop(0, '#FFB9A8');
    grad.addColorStop(0.25, def.highlightColor);
    grad.addColorStop(0.64, def.bodyColor);
    grad.addColorStop(1, def.shadowColor);

    traceTomatoBody(ctx, r);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Subtle vertical tomato lobe highlight & shade bands
    const lobeOffsets = [-0.52, 0, 0.52];
    for (let i = 0; i < lobeOffsets.length; i++) {
      const lx = lobeOffsets[i] * r;
      ctx.beginPath();
      ctx.moveTo(lx * 0.3, -r * 0.92);
      ctx.quadraticCurveTo(lx * 1.35, -r * 0.04, lx * 0.35, r * 0.98);
      ctx.strokeStyle = i === 0 ? 'rgba(255, 224, 210, 0.24)' : 'rgba(155, 20, 12, 0.12)';
      ctx.lineWidth = r * 0.17;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    drawRimBounce(ctx, r, '#FFAE96', 0.28);

    // Soft shadow under calyx sepals
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.72, r * 0.44, r * 0.16, 0, 0, TAU);
    ctx.fillStyle = rgba(def.shadowColor, 0.30);
    ctx.fill();
    ctx.restore();

    // Bright lacquered curved specular reflection
    drawGlossHighlight(ctx, r, -0.40, -0.34, 0.24, 0.105, -0.68, 0.76, true);

    traceTomatoBody(ctx, r);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Lively curved 5-point green calyx draping over red shoulders
    drawStarCalyx(ctx, 0, -r * 0.79, r * 0.52, r * 0.18, 5, '#64C852', '#2B7D2C', '#1D4C1E', lw, true);

    // Curled thick green tomato stem
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.80);
    ctx.bezierCurveTo(-r * 0.02, -r * 1.12, r * 0.20, -r * 1.24, r * 0.28, -r * 1.12);
    ctx.bezierCurveTo(r * 0.33, -r * 1.05, r * 0.24, -r * 0.98, r * 0.16, -r * 1.03);
    ctx.strokeStyle = '#1D4C1E';
    ctx.lineWidth = Math.max(2.2, lw * 1.6);
    ctx.stroke();
    ctx.strokeStyle = '#58B647';
    ctx.lineWidth = Math.max(1.1, lw * 0.85);
    ctx.stroke();
  }

  function tracePeachBody(ctx, r) {
    // Iconic velvety peach heart silhouette with soft top cleft
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.84);
    ctx.bezierCurveTo(r * 0.44, -r * 1.08, r * 1.02, -r * 0.68, r * 1.01, -r * 0.02);
    ctx.bezierCurveTo(r * 1.0, r * 0.62, r * 0.48, r * 0.99, 0, r * 1.01);
    ctx.bezierCurveTo(-r * 0.48, r * 0.99, -r * 1.0, r * 0.62, -r * 1.01, -r * 0.02);
    ctx.bezierCurveTo(-r * 1.02, -r * 0.68, -r * 0.44, -r * 1.08, 0, -r * 0.84);
    ctx.closePath();
  }

  function drawPeach(ctx, r, def, lw) {
    const grad = ctx.createRadialGradient(-r * 0.26, -r * 0.22, r * 0.08, 0, r * 0.06, r * 1.12);
    grad.addColorStop(0, '#FFF1E2');
    grad.addColorStop(0.28, def.highlightColor);
    grad.addColorStop(0.58, def.bodyColor);
    grad.addColorStop(0.88, '#F06F97');
    grad.addColorStop(1, def.shadowColor);

    tracePeachBody(ctx, r);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.clip();
    // Rosy velvet blush glows on sides
    const leftBlush = ctx.createRadialGradient(-r * 0.56, r * 0.05, r * 0.06, -r * 0.56, r * 0.05, r * 0.55);
    leftBlush.addColorStop(0, 'rgba(255, 112, 148, 0.40)');
    leftBlush.addColorStop(1, 'rgba(255, 112, 148, 0)');
    ctx.fillStyle = leftBlush;
    ctx.fillRect(-r * 1.1, -r, r * 1.2, r * 2);

    const rightBlush = ctx.createRadialGradient(r * 0.56, -r * 0.05, r * 0.06, r * 0.56, -r * 0.05, r * 0.55);
    rightBlush.addColorStop(0, 'rgba(255, 92, 134, 0.44)');
    rightBlush.addColorStop(1, 'rgba(255, 92, 134, 0)');
    ctx.fillStyle = rightBlush;
    ctx.fillRect(-r * 0.1, -r, r * 1.2, r * 2);

    // Subtle velvety peach cleft curve dipping from top notch
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.86);
    ctx.bezierCurveTo(-r * 0.11, -r * 0.58, -r * 0.08, -r * 0.34, 0.02 * r, -r * 0.16);
    ctx.strokeStyle = 'rgba(202, 62, 106, 0.46)';
    ctx.lineWidth = Math.max(1.1, r * 0.048);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Soft highlight edge right next to cleft
    ctx.beginPath();
    ctx.moveTo(r * 0.05, -r * 0.82);
    ctx.bezierCurveTo(-r * 0.04, -r * 0.56, -r * 0.01, -r * 0.36, r * 0.07, -r * 0.20);
    ctx.strokeStyle = 'rgba(255, 244, 232, 0.48)';
    ctx.lineWidth = Math.max(1.0, r * 0.04);
    ctx.stroke();

    drawRimBounce(ctx, r, '#FFD8CF', 0.36);

    // Tiny soft velvety cream fuzz dots near edge rim
    if (r >= 24) {
      for (let i = 0; i < 16; i++) {
        const a = hash01(i * 6.7 + 12) * TAU;
        const d = r * (0.76 + hash01(i * 3.9 + 5) * 0.16);
        ctx.beginPath();
        ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * 0.016, 0, TAU);
        ctx.fillStyle = 'rgba(255, 248, 240, 0.34)';
        ctx.fill();
      }
    }
    ctx.restore();

    drawGlossHighlight(ctx, r, -0.36, -0.40, 0.21, 0.095, -0.58, 0.54, true);

    tracePeachBody(ctx, r);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Twin tapered peach leaves + cute brown stem
    drawLeaf(ctx, -r * 0.02, -r * 0.86, r * 0.62, r * 0.25, -2.55, '#68C85E', '#3A8E36', '#214F20', lw);
    drawLeaf(ctx, r * 0.02, -r * 0.86, r * 0.56, r * 0.24, -0.55, def.leafColor, '#337E2F', '#214F20', lw);

    ctx.beginPath();
    ctx.moveTo(0, -r * 0.82);
    ctx.quadraticCurveTo(r * 0.04, -r * 1.05, r * 0.12, -r * 1.15);
    ctx.strokeStyle = '#4A2814';
    ctx.lineWidth = Math.max(2.0, lw * 1.4);
    ctx.stroke();
    ctx.strokeStyle = def.stemColor;
    ctx.lineWidth = Math.max(1.0, lw * 0.72);
    ctx.stroke();
  }

  function drawPineappleCrown(ctx, r, def, lw) {
    const blades = [
      // Back dark-jade blades
      { x: -0.22, y: -0.92, ang: -1.16, len: 0.66, wid: 0.18, c: def.leafDarkColor, c2: '#185923' },
      { x: 0.22, y: -0.92, ang: 1.16, len: 0.66, wid: 0.18, c: def.leafDarkColor, c2: '#185923' },
      { x: -0.14, y: -0.96, ang: -0.68, len: 0.78, wid: 0.21, c: '#298B38', c2: def.leafDarkColor },
      { x: 0.14, y: -0.96, ang: 0.68, len: 0.78, wid: 0.21, c: '#298B38', c2: def.leafDarkColor },
      // Middle emerald blades
      { x: -0.07, y: -0.98, ang: -0.34, len: 0.84, wid: 0.22, c: def.leafColor, c2: '#237A31' },
      { x: 0.07, y: -0.98, ang: 0.34, len: 0.84, wid: 0.22, c: def.leafColor, c2: '#237A31' },
      // Center tall spear blade
      { x: 0, y: -1.0, ang: 0, len: 0.90, wid: 0.24, c: '#54C655', c2: '#2C8C38' },
      // Front playful short sprout blades
      { x: -0.16, y: -0.90, ang: -0.90, len: 0.48, wid: 0.18, c: '#5ED05C', c2: def.leafColor },
      { x: 0.16, y: -0.90, ang: 0.90, len: 0.48, wid: 0.18, c: '#5ED05C', c2: def.leafColor },
      { x: 0, y: -0.90, ang: 0.06, len: 0.46, wid: 0.20, c: '#72DC67', c2: def.leafColor },
    ];

    for (let i = 0; i < blades.length; i++) {
      const b = blades[i];
      ctx.save();
      ctx.translate(r * b.x, r * b.y);
      ctx.rotate(b.ang);
      const len = r * b.len;
      const wid = r * b.wid;
      const bg = ctx.createLinearGradient(0, 0, 0, -len);
      bg.addColorStop(0, b.c2);
      bg.addColorStop(0.55, b.c);
      bg.addColorStop(1, mixHex(b.c, '#E8FFB8', 0.32));

      ctx.beginPath();
      ctx.moveTo(-wid * 0.55, r * 0.08);
      ctx.bezierCurveTo(-wid * 0.72, -len * 0.38, -wid * 0.36, -len * 0.78, 0, -len);
      ctx.bezierCurveTo(wid * 0.36, -len * 0.78, wid * 0.72, -len * 0.38, wid * 0.55, r * 0.08);
      ctx.closePath();
      ctx.fillStyle = bg;
      ctx.fill();

      // Subtle blade center highlight
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(wid * 0.06, -len * 0.48, 0, -len * 0.88);
      ctx.strokeStyle = 'rgba(232, 255, 192, 0.38)';
      ctx.lineWidth = Math.max(0.7, lw * 0.4);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-wid * 0.55, r * 0.08);
      ctx.bezierCurveTo(-wid * 0.72, -len * 0.38, -wid * 0.36, -len * 0.78, 0, -len);
      ctx.bezierCurveTo(wid * 0.36, -len * 0.78, wid * 0.72, -len * 0.38, wid * 0.55, r * 0.08);
      ctx.closePath();
      ctx.strokeStyle = '#184A21';
      ctx.lineWidth = Math.max(0.9, lw * 0.66);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPineapple(ctx, r, def, lw) {
    // Draw spiky fanned crown behind upper rim seam
    drawPineappleCrown(ctx, r, def, lw);

    const rx = r * 0.96;
    const ry = r * 1.0;
    const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.30, r * 0.08, r * 0.06, r * 0.12, r * 1.12);
    grad.addColorStop(0, '#FFF7B5');
    grad.addColorStop(0.28, def.highlightColor);
    grad.addColorStop(0.66, def.bodyColor);
    grad.addColorStop(1, def.shadowColor);

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // Hand-drawn spherical diagonal diamond cross-hatch scale lattice
    const step = r * 0.36;
    const maxOff = r * 1.45;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(138, 82, 8, 0.42)';
    ctx.lineWidth = Math.max(1.0, r * 0.036);

    for (let d = -maxOff; d <= maxOff; d += step) {
      // +42 deg bowed curves
      ctx.beginPath();
      ctx.moveTo(d - r * 0.9, -r * 1.15);
      ctx.quadraticCurveTo(d * 0.85, 0, d + r * 0.9, r * 1.15);
      ctx.stroke();
      // -42 deg bowed curves
      ctx.beginPath();
      ctx.moveTo(d + r * 0.9, -r * 1.15);
      ctx.quadraticCurveTo(d * 0.85, 0, d - r * 0.9, r * 1.15);
      ctx.stroke();
    }

    // Soft pale specular dots inside scales (skip face center for crispness)
    const rows = r < 18 ? 3 : 5;
    const cols = r < 18 ? 3 : 5;
    for (let gy = -rows; gy <= rows; gy++) {
      for (let gx = -cols; gx <= cols; gx++) {
        const sx = (gx + (Math.abs(gy) % 2) * 0.5) * step * 0.96;
        const sy = gy * step * 0.58;
        if (sx * sx + sy * sy > r * r * 0.92) continue;
        if (Math.abs(sx) < r * 0.44 && sy > -r * 0.14 && sy < r * 0.36) continue;
        ctx.beginPath();
        ctx.arc(sx, sy - r * 0.03, Math.max(1.0, r * 0.032), 0, TAU);
        ctx.fillStyle = 'rgba(255, 250, 198, 0.52)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx, sy + r * 0.06, Math.max(0.8, r * 0.024), 0, TAU);
        ctx.fillStyle = 'rgba(148, 86, 6, 0.34)';
        ctx.fill();
      }
    }

    // Soft golden radial wash over face center so cute eyes pop clearly
    const faceWash = ctx.createRadialGradient(0, r * 0.12, r * 0.08, 0, r * 0.12, r * 0.54);
    faceWash.addColorStop(0, 'rgba(255, 232, 118, 0.46)');
    faceWash.addColorStop(1, 'rgba(255, 232, 118, 0)');
    ctx.fillStyle = faceWash;
    ctx.beginPath();
    ctx.arc(0, r * 0.12, r * 0.54, 0, TAU);
    ctx.fill();

    drawRimBounce(ctx, r, '#FFE47D', 0.28);
    ctx.restore();

    drawGlossHighlight(ctx, r, -0.34, -0.36, 0.21, 0.095, -0.58, 0.56, true);

    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Small decorative crown collar rim at very top seam
    ctx.beginPath();
    ctx.moveTo(-r * 0.30, -r * 0.94);
    ctx.quadraticCurveTo(0, -r * 0.80, r * 0.30, -r * 0.94);
    ctx.strokeStyle = '#1E5A28';
    ctx.lineWidth = Math.max(1.2, lw * 0.72);
    ctx.stroke();
  }

  function drawCoconut(ctx, r, def, lw) {
    // Rich cocoa-brown shell
    const shellGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.18, r * 0.08, 0, r * 0.12, r * 1.08);
    shellGrad.addColorStop(0, '#C99364');
    shellGrad.addColorStop(0.32, def.highlightColor);
    shellGrad.addColorStop(0.68, def.bodyColor);
    shellGrad.addColorStop(1, def.shadowColor);

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = shellGrad;
    ctx.fill();

    ctx.save();
    ctx.clip();

    // Fine curved deterministic coconut fiber lines
    const fibers = r < 18 ? 10 : 22;
    for (let i = 0; i < fibers; i++) {
      const fx = (hash01(i * 4.3 + 2) - 0.5) * r * 1.85;
      const fy = (hash01(i * 7.7 + 9) - 0.22) * r * 1.45;
      const flen = r * (0.20 + hash01(i * 2.9 + 3) * 0.28);
      const curve = (hash01(i * 5.1) - 0.5) * r * 0.14;
      ctx.beginPath();
      ctx.moveTo(fx - flen * 0.4, fy);
      ctx.quadraticCurveTo(fx, fy + curve, fx + flen * 0.5, fy + (hash01(i * 1.7) - 0.5) * r * 0.08);
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(218, 168, 122, 0.34)' : 'rgba(66, 36, 16, 0.26)';
      ctx.lineWidth = Math.max(0.75, r * 0.02);
      ctx.stroke();
    }

    // Subtle classic 3-dot coconut mark on lower-right flank
    const dots = [
      { x: 0.62, y: 0.44, d: 0.068 },
      { x: 0.74, y: 0.34, d: 0.056 },
      { x: 0.67, y: 0.59, d: 0.052 },
    ];
    for (let i = 0; i < dots.length; i++) {
      ctx.beginPath();
      ctx.ellipse(r * dots[i].x, r * dots[i].y, r * dots[i].d, r * dots[i].d * 0.85, -0.35, 0, TAU);
      ctx.fillStyle = 'rgba(54, 28, 12, 0.46)';
      ctx.fill();
    }

    drawRimBounce(ctx, r, '#D9A576', 0.26);

    // Scalloped creamy-white broken inner edge showing white coconut flesh/milk rim at top
    const topCracks = [];
    const crackSteps = 12;
    for (let i = 0; i <= crackSteps; i++) {
      const t = i / crackSteps;
      const x = -r * 1.04 + t * r * 2.08;
      const baseCurve = -r * 0.32 - Math.cos((t - 0.5) * Math.PI) * r * 0.14;
      const scallop = Math.sin(t * Math.PI * 6) * r * 0.055 + (i % 2 === 0 ? -r * 0.025 : r * 0.025);
      topCracks.push({ x, y: baseCurve + scallop });
    }

    // Dark hairline shell fracture shadow just under white edge
    ctx.beginPath();
    ctx.moveTo(-r * 1.1, -r * 1.1);
    ctx.lineTo(r * 1.1, -r * 1.1);
    for (let i = topCracks.length - 1; i >= 0; i--) {
      ctx.lineTo(topCracks[i].x, topCracks[i].y + r * 0.045);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(58, 31, 14, 0.36)';
    ctx.fill();

    // Thick scalloped snow-white coconut flesh crown
    const fleshGrad = ctx.createLinearGradient(0, -r, 0, -r * 0.25);
    fleshGrad.addColorStop(0, '#FFFFFF');
    fleshGrad.addColorStop(0.65, def.fleshColor);
    fleshGrad.addColorStop(1, '#E8DCC6');

    ctx.beginPath();
    ctx.moveTo(-r * 1.08, -r * 1.08);
    ctx.lineTo(r * 1.08, -r * 1.08);
    for (let i = topCracks.length - 1; i >= 0; i--) {
      const pt = topCracks[i];
      if (i === topCracks.length - 1) ctx.lineTo(pt.x, pt.y);
      else {
        const next = topCracks[i + 1];
        ctx.quadraticCurveTo((next.x + pt.x) * 0.5, next.y, pt.x, pt.y);
      }
    }
    ctx.closePath();
    ctx.fillStyle = fleshGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 96, 62, 0.42)';
    ctx.lineWidth = Math.max(0.9, lw * 0.56);
    ctx.stroke();

    // Subtle cool translucent coconut milk pool inside top opening
    const milkGrad = ctx.createRadialGradient(-r * 0.14, -r * 0.78, r * 0.04, 0, -r * 0.74, r * 0.68);
    milkGrad.addColorStop(0, '#FFFFFF');
    milkGrad.addColorStop(0.72, '#EAF4F2');
    milkGrad.addColorStop(1, '#D5E5E2');
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.76, r * 0.68, r * 0.22, 0, 0, TAU);
    ctx.fillStyle = milkGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(168, 184, 178, 0.55)';
    ctx.lineWidth = Math.max(0.8, lw * 0.4);
    ctx.stroke();

    // Glossy milk ripple gleam
    ctx.beginPath();
    ctx.ellipse(-r * 0.18, -r * 0.80, r * 0.22, r * 0.055, -0.08, 0, TAU);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.fill();
    ctx.restore();

    // Main warm cocoa outline
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Cute tiny green palm sprig tucked on right rim
    drawLeaf(ctx, r * 0.58, -r * 0.68, r * 0.44, r * 0.19, -0.58, '#5CC354', '#31842D', '#1F511E', lw);
    drawLeaf(ctx, r * 0.56, -r * 0.68, r * 0.34, r * 0.15, -1.24, '#4CAE47', '#2A7527', '#1F511E', lw);
  }

  function drawHalfWatermelon(ctx, r, def, lw) {
    // Outer emerald-striped green rind ring
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = def.rindColor;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();

    // Dark-jade alternating curved rind stripes around rim
    const stripeCount = 12;
    ctx.fillStyle = def.rindDarkColor;
    for (let i = 0; i < stripeCount; i++) {
      const a0 = (i / stripeCount) * TAU;
      const aSpan = (TAU / stripeCount) * 0.42;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 1.04, a0, a0 + aSpan);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Crisp pale-white pith rim
    const pithR = r * 0.855;
    ctx.beginPath();
    ctx.arc(0, 0, pithR, 0, TAU);
    ctx.fillStyle = def.pithColor;
    ctx.fill();

    // Juicy rosy-coral flesh gradient
    const fleshR = r * 0.775;
    const fleshGrad = ctx.createRadialGradient(-r * 0.18, -r * 0.22, r * 0.08, 0, 0, fleshR);
    fleshGrad.addColorStop(0, '#FFAEBA');
    fleshGrad.addColorStop(0.32, def.highlightColor);
    fleshGrad.addColorStop(0.68, def.bodyColor);
    fleshGrad.addColorStop(1, def.shadowColor);

    ctx.beginPath();
    ctx.arc(0, 0, fleshR, 0, TAU);
    ctx.fillStyle = fleshGrad;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, fleshR, 0, TAU);
    ctx.clip();

    // Subtle juicy translucent radial veins
    ctx.strokeStyle = 'rgba(255, 224, 228, 0.18)';
    ctx.lineWidth = Math.max(1.0, r * 0.045);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.14;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24);
      ctx.lineTo(Math.cos(a) * fleshR, Math.sin(a) * fleshR);
      ctx.stroke();
    }

    // Concentric curved rows of glossy black teardrop seeds (kept nicely off the face)
    const outerSeeds = r < 18 ? 10 : 14;
    for (let i = 0; i < outerSeeds; i++) {
      const a = (i / outerSeeds) * TAU - Math.PI * 0.5;
      const sx = Math.cos(a) * r * 0.59;
      const sy = Math.sin(a) * r * 0.59;
      drawTeardropSeed(ctx, sx, sy, Math.max(2.6, r * 0.105), Math.max(1.25, r * 0.052), a, def.seedColor, 0);
    }
    if (r >= 26) {
      // Inner subtle arc seeds top & bottom framing the face
      const innerAngles = [-2.28, -1.57, -0.86, 0.92, 1.57, 2.22];
      for (let i = 0; i < innerAngles.length; i++) {
        const a = innerAngles[i];
        const sx = Math.cos(a) * r * 0.41;
        const sy = Math.sin(a) * r * 0.41;
        drawTeardropSeed(ctx, sx, sy, r * 0.088, r * 0.043, a, def.seedColor, 0);
      }
    }

    // Wet specular gleam arc along upper-left flesh
    ctx.beginPath();
    ctx.arc(0, 0, fleshR * 0.84, Math.PI * 1.12, Math.PI * 1.48);
    ctx.strokeStyle = 'rgba(255, 250, 250, 0.48)';
    ctx.lineWidth = Math.max(1.6, r * 0.075);
    ctx.lineCap = 'round';
    ctx.stroke();
    drawGlossHighlight(ctx, r, -0.32, -0.38, 0.14, 0.055, -0.66, 0.56, true);
    ctx.restore();

    // Subtle crisp pith inner line + warm dark-green outer outline
    ctx.beginPath();
    ctx.arc(0, 0, pithR, 0, TAU);
    ctx.strokeStyle = 'rgba(32, 108, 44, 0.28)';
    ctx.lineWidth = Math.max(0.8, lw * 0.42);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  function drawWatermelon(ctx, r, def, lw) {
    // Deep emerald-to-jade spherical gradient
    const grad = ctx.createRadialGradient(-r * 0.30, -r * 0.32, r * 0.08, r * 0.05, r * 0.08, r * 1.08);
    grad.addColorStop(0, '#A6F28C');
    grad.addColorStop(0.28, def.highlightColor);
    grad.addColorStop(0.64, def.bodyColor);
    grad.addColorStop(1, def.shadowColor);

    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();

    // Iconic wavy hand-drawn dark-jade tiger stripes converging gently at poles
    const stripePositions = [-0.82, -0.52, -0.22, 0.08, 0.38, 0.68, 0.94];
    for (let i = 0; i < stripePositions.length; i++) {
      const k = stripePositions[i];
      const baseX = k * r;
      const width = r * (0.068 + (1 - Math.abs(k) * 0.6) * 0.036);
      const segments = 14;
      const leftPts = [];
      const rightPts = [];

      for (let s = 0; s <= segments; s++) {
        const u = s / segments; // 0 top pole -> 1 bottom pole
        const y = -r * 1.04 + u * r * 2.08;
        const bulge = Math.sin(u * Math.PI); // 0 at poles, 1 at equator
        const centerX = baseX * (0.16 + bulge * 0.94);
        const wave = Math.sin(u * Math.PI * 5.0 + i * 1.6) * r * 0.044;
        const halfW = width * (0.28 + bulge * 0.85) * (0.86 + 0.24 * Math.sin(u * Math.PI * 8.0 + i * 2.3));
        leftPts.push({ x: centerX + wave - halfW, y });
        rightPts.push({ x: centerX + wave + halfW, y });
      }

      ctx.beginPath();
      ctx.moveTo(leftPts[0].x, leftPts[0].y);
      for (let s = 1; s < leftPts.length; s++) {
        ctx.lineTo(leftPts[s].x, leftPts[s].y);
      }
      for (let s = rightPts.length - 1; s >= 0; s--) {
        ctx.lineTo(rightPts[s].x, rightPts[s].y);
      }
      ctx.closePath();

      const sg = ctx.createLinearGradient(0, -r, 0, r);
      sg.addColorStop(0, '#0F4E1C');
      sg.addColorStop(0.5, def.stripeColor);
      sg.addColorStop(1, '#092B11');
      ctx.fillStyle = sg;
      ctx.globalAlpha = 0.78;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Soft bright emerald radial wash over face center so royal expression pops cleanly over stripes
    const faceWash = ctx.createRadialGradient(0, r * 0.08, r * 0.06, 0, r * 0.08, r * 0.50);
    faceWash.addColorStop(0, 'rgba(130, 228, 108, 0.52)');
    faceWash.addColorStop(0.65, 'rgba(84, 192, 78, 0.24)');
    faceWash.addColorStop(1, 'rgba(52, 162, 68, 0)');
    ctx.fillStyle = faceWash;
    ctx.beginPath();
    ctx.arc(0, r * 0.08, r * 0.50, 0, TAU);
    ctx.fill();

    // Soft bright spherical sheen window along upper-left side
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.38, r * 0.29, r * 0.14, -0.62, 0, TAU);
    ctx.fillStyle = 'rgba(232, 255, 224, 0.34)';
    ctx.fill();

    // Subtle sunny bottom bounce light
    drawRimBounce(ctx, r, '#99EC80', 0.34);

    // Subtle dimple shadow at stem crown pole
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.90, r * 0.26, r * 0.08, 0, 0, TAU);
    ctx.fillStyle = 'rgba(10, 44, 16, 0.42)';
    ctx.fill();
    ctx.restore();

    drawGlossHighlight(ctx, r, -0.36, -0.40, 0.20, 0.088, -0.62, 0.62, true);

    // Regal warm dark-jade outline
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.strokeStyle = def.outlineColor;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Bright double leaf crown on top
    drawLeaf(ctx, -r * 0.02, -r * 0.95, r * 0.42, r * 0.20, -2.52, '#6CE060', '#2E9139', '#0E3B16', lw);
    drawLeaf(ctx, r * 0.02, -r * 0.95, r * 0.44, r * 0.21, -0.62, def.leafColor, '#288533', '#0E3B16', lw);

    // Curly golden-green vine tendril spiralling playfully out to the right
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.92);
    ctx.bezierCurveTo(r * 0.02, -r * 1.18, r * 0.20, -r * 1.28, r * 0.32, -r * 1.16);
    ctx.bezierCurveTo(r * 0.42, -r * 1.05, r * 0.34, -r * 0.94, r * 0.24, -r * 0.99);
    ctx.bezierCurveTo(r * 0.17, -r * 1.03, r * 0.22, -r * 1.11, r * 0.28, -r * 1.08);
    ctx.strokeStyle = '#1B3A14';
    ctx.lineWidth = Math.max(2.1, lw * 1.38);
    ctx.stroke();
    ctx.strokeStyle = '#8BC34A';
    ctx.lineWidth = Math.max(1.0, lw * 0.72);
    ctx.stroke();
  }

  // Animated radiant golden shimmer halo & sparkles for the ultimate level-11 watermelon.
  function drawWatermelonHalo(ctx, r, time, alpha) {
    const t = time || 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 3.4);

    ctx.save();
    ctx.globalAlpha *= alpha;

    const haloR = r * (1.28 + pulse * 0.09);
    const halo = ctx.createRadialGradient(0, 0, r * 0.85, 0, 0, haloR);
    halo.addColorStop(0, `rgba(255, 224, 96, ${(0.34 + pulse * 0.14).toFixed(3)})`);
    halo.addColorStop(0.55, `rgba(255, 206, 74, ${(0.14 + pulse * 0.08).toFixed(3)})`);
    halo.addColorStop(1, 'rgba(255, 206, 74, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, haloR, 0, TAU);
    ctx.fill();

    // Gentle orbiting twinkling star sparkles
    const sparkles = 6;
    for (let i = 0; i < sparkles; i++) {
      const baseA = (i / sparkles) * TAU + t * 0.42;
      const dist = r * (1.13 + 0.09 * Math.sin(t * 2.6 + i * 2.1));
      const twinkle = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 4.8 + i * 1.9), 2);
      const sz = r * (0.075 + 0.045 * twinkle);
      drawFourPointSparkle(
        ctx,
        Math.cos(baseA) * dist,
        Math.sin(baseA) * dist,
        sz,
        i % 2 === 0 ? '#FFF6B8' : '#FFD44D',
        twinkle * 0.9
      );
    }
    ctx.restore();
  }

  function getFaceLayout(level) {
    switch (level) {
      case 1: return { y: 0.13, scale: 1.06, eyeSep: 0.31 };
      case 2: return { y: 0.14, scale: 1.02, eyeSep: 0.30 };
      case 3: return { y: 0.10, scale: 0.98, eyeSep: 0.28 };
      case 4: return { y: 0.08, scale: 0.95, eyeSep: 0.27 };
      case 5: return { y: 0.05, scale: 0.88, eyeSep: 0.24 };
      case 6: return { y: 0.14, scale: 0.95, eyeSep: 0.28 };
      case 7: return { y: 0.13, scale: 0.94, eyeSep: 0.29 };
      case 8: return { y: 0.12, scale: 0.92, eyeSep: 0.27 };
      case 9: return { y: 0.19, scale: 0.92, eyeSep: 0.27 };
      case 10: return { y: 0.05, scale: 0.88, eyeSep: 0.25 };
      case 11: return { y: 0.09, scale: 0.88, eyeSep: 0.25 };
      default: return { y: 0.10, scale: 0.96, eyeSep: 0.28 };
    }
  }

  function drawEyeGloss(ctx, ex, ey, erx, ery, inkColor) {
    ctx.fillStyle = inkColor;
    ctx.beginPath();
    ctx.ellipse(ex, ey, erx, ery, 0, 0, TAU);
    ctx.fill();

    // Subtle warm lower inner sheen
    ctx.fillStyle = 'rgba(255, 224, 210, 0.18)';
    ctx.beginPath();
    ctx.ellipse(ex + erx * 0.12, ey + ery * 0.42, erx * 0.48, ery * 0.24, 0, 0, TAU);
    ctx.fill();

    // Dual crisp white catchlights
    ctx.fillStyle = '#FFFDF7';
    ctx.beginPath();
    ctx.ellipse(ex - erx * 0.28, ey - ery * 0.30, Math.max(0.65, erx * 0.36), Math.max(0.65, ery * 0.32), -0.2, 0, TAU);
    ctx.fill();
    if (erx >= 1.7) {
      ctx.beginPath();
      ctx.arc(ex + erx * 0.28, ey + ery * 0.28, Math.max(0.45, erx * 0.18), 0, TAU);
      ctx.fill();
    }
  }

  function drawExpressionFace(ctx, r, def, expression, blinkProgress, time, lw) {
    const layout = getFaceLayout(def.level);
    const fs = r * layout.scale;
    const fy = r * layout.y;
    const eyeSep = r * layout.eyeSep;
    const eyeY = fy - fs * 0.05;
    const cheekX = eyeSep + fs * 0.13;
    const cheekY = fy + fs * 0.12;
    const cheekRx = fs * 0.125;
    const cheekRy = fs * 0.072;

    // Warm ink tone derived from fruit outline (never harsh pure black!)
    const inkColor = mixHex(def.outlineColor, '#2A1816', 0.42);
    const lineThick = Math.max(1.05, Math.min(3.8, fs * 0.052));

    let expr = expression || 'normal';
    if (blinkProgress > 0.5 && expr !== 'surprised' && expr !== 'panic' && expr !== 'dizzy') {
      expr = 'blink';
    }

    const jitterX = expr === 'panic' ? Math.sin((time || 0) * 42) * r * 0.022 : 0;
    const jitterY = expr === 'panic' ? Math.cos((time || 0) * 37) * r * 0.015 : 0;

    ctx.save();
    ctx.translate(jitterX, jitterY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Delicate rosy blush cheeks
    const blushBoost = expr === 'happy' ? 1.25 : 1.0;
    ctx.save();
    ctx.globalAlpha *= Math.min(1, blushBoost);
    ctx.fillStyle = def.cheekColor;
    ctx.beginPath();
    ctx.ellipse(-cheekX, cheekY, cheekRx, cheekRy, -0.08, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cheekX, cheekY, cheekRx, cheekRy, 0.08, 0, TAU);
    ctx.fill();
    ctx.restore();

    const eyeRx = fs * 0.088;
    const eyeRy = fs * 0.11;

    if (expr === 'normal') {
      const partialSquash = blinkProgress > 0 && blinkProgress <= 0.5 ? Math.max(0.28, 1 - blinkProgress * 1.45) : 1;
      drawEyeGloss(ctx, -eyeSep, eyeY, eyeRx, eyeRy * partialSquash, inkColor);
      drawEyeGloss(ctx, eyeSep, eyeY, eyeRx, eyeRy * partialSquash, inkColor);

      // Sweet curved smile
      ctx.beginPath();
      ctx.moveTo(-fs * 0.115, fy + fs * 0.10);
      ctx.quadraticCurveTo(0, fy + fs * 0.215, fs * 0.115, fy + fs * 0.10);
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = lineThick;
      ctx.stroke();
    } else if (expr === 'blink') {
      // Adorable curved closed eyes
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = lineThick * 1.05;
      for (const side of [-1, 1]) {
        const ex = side * eyeSep;
        ctx.beginPath();
        ctx.moveTo(ex - eyeRx * 1.05, eyeY + eyeRy * 0.12);
        ctx.quadraticCurveTo(ex, eyeY - eyeRy * 0.65, ex + eyeRx * 1.05, eyeY + eyeRy * 0.12);
        ctx.stroke();
      }
      // Sweet tiny contented smile
      ctx.beginPath();
      ctx.moveTo(-fs * 0.095, fy + fs * 0.11);
      ctx.quadraticCurveTo(0, fy + fs * 0.195, fs * 0.095, fy + fs * 0.11);
      ctx.lineWidth = lineThick * 0.95;
      ctx.stroke();
    } else if (expr === 'surprised') {
      // Wide sparkling eyes
      drawEyeGloss(ctx, -eyeSep, eyeY - fs * 0.015, eyeRx * 1.18, eyeRy * 1.18, inkColor);
      drawEyeGloss(ctx, eyeSep, eyeY - fs * 0.015, eyeRx * 1.18, eyeRy * 1.18, inkColor);
      // Tiny raised brows
      if (r >= 18) {
        ctx.strokeStyle = inkColor;
        ctx.lineWidth = lineThick * 0.72;
        ctx.beginPath();
        ctx.arc(-eyeSep, eyeY - eyeRy * 1.25, eyeRx * 0.8, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(eyeSep, eyeY - eyeRy * 1.25, eyeRx * 0.8, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      // Cute surprised "O" mouth
      ctx.beginPath();
      ctx.ellipse(0, fy + fs * 0.145, fs * 0.068, fs * 0.088, 0, 0, TAU);
      ctx.fillStyle = '#E85B74';
      ctx.fill();
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = lineThick * 0.88;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, fy + fs * 0.18, fs * 0.036, fs * 0.028, 0, 0, TAU);
      ctx.fillStyle = '#FFB5C2';
      ctx.fill();
    } else if (expr === 'happy') {
      // Joyful upturned crescent ^ ^ eyes
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = lineThick * 1.12;
      for (const side of [-1, 1]) {
        const ex = side * eyeSep;
        ctx.beginPath();
        ctx.moveTo(ex - eyeRx * 1.1, eyeY + eyeRy * 0.25);
        ctx.quadraticCurveTo(ex, eyeY - eyeRy * 0.92, ex + eyeRx * 1.1, eyeY + eyeRy * 0.25);
        ctx.stroke();
      }
      // Wide open cheerful grin
      ctx.beginPath();
      ctx.moveTo(-fs * 0.15, fy + fs * 0.085);
      ctx.quadraticCurveTo(0, fy + fs * 0.055, fs * 0.15, fy + fs * 0.085);
      ctx.quadraticCurveTo(fs * 0.125, fy + fs * 0.26, 0, fy + fs * 0.265);
      ctx.quadraticCurveTo(-fs * 0.125, fy + fs * 0.26, -fs * 0.15, fy + fs * 0.085);
      ctx.closePath();
      ctx.fillStyle = '#E85470';
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      ctx.ellipse(0, fy + fs * 0.24, fs * 0.095, fs * 0.068, 0, 0, TAU);
      ctx.fillStyle = '#FFAEBE';
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = lineThick * 0.92;
      ctx.stroke();
    } else if (expr === 'panic') {
      // Worried slanted brows + trembling wide eyes
      drawEyeGloss(ctx, -eyeSep, eyeY, eyeRx * 1.12, eyeRy * 1.14, inkColor);
      drawEyeGloss(ctx, eyeSep, eyeY, eyeRx * 1.12, eyeRy * 1.14, inkColor);

      ctx.strokeStyle = inkColor;
      ctx.lineWidth = lineThick * 0.82;
      ctx.beginPath();
      ctx.moveTo(-eyeSep - eyeRx * 1.1, eyeY - eyeRy * 1.15);
      ctx.lineTo(-eyeSep + eyeRx * 0.85, eyeY - eyeRy * 1.65);
      ctx.moveTo(eyeSep + eyeRx * 1.1, eyeY - eyeRy * 1.15);
      ctx.lineTo(eyeSep - eyeRx * 0.85, eyeY - eyeRy * 1.65);
      ctx.stroke();

      // Wavy anxious mouth
      const mw = fs * 0.155;
      const my = fy + fs * 0.15;
      ctx.beginPath();
      ctx.moveTo(-mw, my + fs * 0.015);
      ctx.bezierCurveTo(-mw * 0.5, my - fs * 0.065, -mw * 0.15, my + fs * 0.06, 0, my);
      ctx.bezierCurveTo(mw * 0.15, my - fs * 0.06, mw * 0.5, my + fs * 0.065, mw, my - fs * 0.01);
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = lineThick * 0.92;
      ctx.stroke();

      // Cute tiny panicked sweat drop near upper-right temple
      if (r >= 17) {
        const dropBob = Math.sin((time || 0) * 9) * r * 0.02;
        const sx = eyeSep + fs * 0.24;
        const sy = eyeY - fs * 0.22 + dropBob;
        const sr = fs * 0.068;
        ctx.beginPath();
        ctx.moveTo(sx, sy - sr * 1.4);
        ctx.quadraticCurveTo(sx + sr * 1.05, sy + sr * 0.25, sx, sy + sr * 0.78);
        ctx.quadraticCurveTo(sx - sr * 1.05, sy + sr * 0.25, sx, sy - sr * 1.4);
        ctx.closePath();
        ctx.fillStyle = '#B4EAFF';
        ctx.fill();
        ctx.strokeStyle = '#3F86A8';
        ctx.lineWidth = Math.max(0.7, lw * 0.42);
        ctx.stroke();
      }
    } else if (expr === 'dizzy') {
      // Adorable > < squint eyes
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = lineThick * 1.12;
      const sz = eyeRx * 1.08;
      // Left eye '>'
      ctx.beginPath();
      ctx.moveTo(-eyeSep - sz * 0.85, eyeY - sz * 0.72);
      ctx.lineTo(-eyeSep + sz * 0.75, eyeY);
      ctx.lineTo(-eyeSep - sz * 0.85, eyeY + sz * 0.72);
      // Right eye '<'
      ctx.moveTo(eyeSep + sz * 0.85, eyeY - sz * 0.72);
      ctx.lineTo(eyeSep - sz * 0.75, eyeY);
      ctx.lineTo(eyeSep + sz * 0.85, eyeY + sz * 0.72);
      ctx.stroke();

      // Tiny surprised 'o' mouth
      ctx.beginPath();
      ctx.ellipse(0, fy + fs * 0.14, fs * 0.052, fs * 0.062, 0, 0, TAU);
      ctx.fillStyle = '#E85B74';
      ctx.fill();
      ctx.strokeStyle = inkColor;
      ctx.lineWidth = lineThick * 0.82;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawFruitBody(ctx, r, def, lw) {
    switch (def.level) {
      case 1: drawGrape(ctx, r, def, lw); break;
      case 2: drawCherry(ctx, r, def, lw); break;
      case 3: drawOrange(ctx, r, def, lw); break;
      case 4: drawLemon(ctx, r, def, lw); break;
      case 5: drawKiwi(ctx, r, def, lw); break;
      case 6: drawTomato(ctx, r, def, lw); break;
      case 7: drawPeach(ctx, r, def, lw); break;
      case 8: drawPineapple(ctx, r, def, lw); break;
      case 9: drawCoconut(ctx, r, def, lw); break;
      case 10: drawHalfWatermelon(ctx, r, def, lw); break;
      case 11: drawWatermelon(ctx, r, def, lw); break;
      default: drawOrange(ctx, r, def, lw); break;
    }
  }

  function drawFruit(ctx, x, y, level, options) {
    if (!ctx) return;
    const opts = options || {};
    const def = config.getFruitDef(level);
    const r = opts.radius > 0 ? opts.radius : def.radius;
    const angle = opts.angle || 0;
    const scaleX = opts.scaleX != null ? opts.scaleX : 1;
    const scaleY = opts.scaleY != null ? opts.scaleY : 1;
    const expression = opts.expression || 'normal';
    const blinkProgress = opts.blinkProgress || 0;
    const dangerPulse = opts.dangerPulse || 0;
    const alpha = opts.alpha != null ? opts.alpha : 1;
    const highlightGlow = opts.highlightGlow || 0;
    const time = opts.time || 0;
    const shadow = Boolean(opts.shadow);
    const outlineScale = opts.outlineScale != null ? opts.outlineScale : 1;

    if (alpha <= 0.001) return;

    ctx.save();
    ctx.globalAlpha *= clamp(alpha, 0, 1);
    ctx.translate(x, y);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Optional soft grounded drop shadow (in world space before rotation)
    if (shadow) {
      ctx.save();
      ctx.scale(scaleX, scaleY);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.86, r * 0.86, r * 0.24, 0, 0, TAU);
      ctx.fillStyle = 'rgba(110, 68, 36, 0.20)';
      ctx.fill();
      ctx.restore();
    }

    // Soft pulsing crimson warning ring behind the fruit during overflow danger
    if (dangerPulse > 0) {
      const pulse = clamp(dangerPulse, 0, 1);
      const ringWave = 0.5 + 0.5 * Math.sin(time * 12);
      const outerR = r * (1.16 + ringWave * 0.12);
      const warnGrad = ctx.createRadialGradient(0, 0, r * 0.88, 0, 0, outerR);
      warnGrad.addColorStop(0, `rgba(255, 68, 68, ${(0.56 * pulse).toFixed(3)})`);
      warnGrad.addColorStop(1, 'rgba(255, 68, 68, 0)');
      ctx.fillStyle = warnGrad;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, TAU);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(0, 0, r * (1.06 + ringWave * 0.05), 0, TAU);
      ctx.strokeStyle = `rgba(232, 42, 48, ${(0.72 * pulse).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.8, r * 0.065);
      ctx.stroke();
    }

    // Optional highlight glow (e.g. fresh merge birth or combo shimmer)
    if (highlightGlow > 0) {
      const g = clamp(highlightGlow, 0, 1);
      const glowGrad = ctx.createRadialGradient(0, 0, r * 0.72, 0, 0, r * 1.38);
      glowGrad.addColorStop(0, `rgba(255, 244, 178, ${(0.62 * g).toFixed(3)})`);
      glowGrad.addColorStop(1, 'rgba(255, 232, 132, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.38, 0, TAU);
      ctx.fill();
    }

    // Ultimate watermelon golden radiant aura & sparkles in world space
    if (def.level === 11 && opts.time != null) {
      drawWatermelonHalo(ctx, r * Math.max(scaleX, scaleY), time, 0.92);
    }

    ctx.rotate(angle);
    ctx.scale(scaleX, scaleY);

    const lw = getStrokeWidth(r, outlineScale);
    drawFruitBody(ctx, r, def, lw);
    drawExpressionFace(ctx, r, def, expression, blinkProgress, time, lw);

    ctx.restore();
  }

  function renderFruitIcon(canvas, level, options) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const opts = options || {};
    const def = config.getFruitDef(level);

    const dpr =
      opts.dpr != null
        ? Math.max(1, opts.dpr)
        : Math.max(1, Math.min(3, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));

    const logicalW =
      opts.width ||
      opts.size ||
      (canvas.clientWidth > 0 ? canvas.clientWidth : canvas.width || 48);
    const logicalH =
      opts.height ||
      opts.size ||
      (canvas.clientHeight > 0 ? canvas.clientHeight : canvas.height || logicalW);

    const targetW = Math.max(1, Math.round(logicalW * dpr));
    const targetH = Math.max(1, Math.round(logicalH * dpr));

    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, logicalW, logicalH);

    const minDim = Math.min(logicalW, logicalH);
    // Comfortable per-fruit padding so stems, cherry knots, and pineapple crowns never clip
    let radiusFactor = 0.36;
    let centerYFactor = 0.56;
    if (def.level === 2) {
      radiusFactor = 0.30;
      centerYFactor = 0.62;
    } else if (def.level === 8) {
      radiusFactor = 0.295;
      centerYFactor = 0.635;
    } else if (def.level === 5) {
      radiusFactor = 0.39;
      centerYFactor = 0.51;
    } else if (def.level === 10) {
      radiusFactor = 0.405;
      centerYFactor = 0.50;
    } else if (def.level === 9) {
      radiusFactor = 0.39;
      centerYFactor = 0.51;
    } else if (def.level === 4) {
      radiusFactor = 0.345;
      centerYFactor = 0.55;
    } else if (def.level === 11) {
      radiusFactor = 0.335;
      centerYFactor = 0.56;
    }

    const drawR = opts.radius > 0 ? opts.radius : minDim * radiusFactor;
    drawFruit(ctx, logicalW * 0.5, logicalH * centerYFactor, def.level, {
      radius: drawR,
      angle: opts.angle || 0,
      expression: opts.expression || 'normal',
      blinkProgress: opts.blinkProgress || 0,
      time: opts.time,
      outlineScale: opts.outlineScale != null ? opts.outlineScale : 0.94,
      shadow: Boolean(opts.shadow),
      alpha: opts.alpha != null ? opts.alpha : 1,
      highlightGlow: opts.highlightGlow || 0,
    });
  }

  function drawPlayfieldBackdrop(ctx, w, h, dangerY, dangerState, time) {
    if (!ctx) return;
    const t = time || 0;
    const ds = dangerState || null;
    const dangerActive = Boolean(ds && (ds.dangerActive || ds.active));
    const pulse = 0.5 + 0.5 * Math.sin(t * 9.2);

    ctx.save();
    roundedBottomJarPath(ctx, w, h, JAR_RADIUS);

    // Warm translucent frosted cream-glass interior
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, 'rgba(255, 252, 245, 0.72)');
    bgGrad.addColorStop(0.45, 'rgba(255, 246, 232, 0.80)');
    bgGrad.addColorStop(0.86, 'rgba(249, 233, 209, 0.86)');
    bgGrad.addColorStop(1, 'rgba(238, 214, 180, 0.90)');
    ctx.fillStyle = bgGrad;
    ctx.fill();

    ctx.clip();

    // Subtle soft vertical glass grain streaks
    for (let i = 0; i < 9; i++) {
      const gx = (i + 0.5) * (w / 9) + (hash01(i * 3.7) - 0.5) * 14;
      const gw = 10 + hash01(i * 5.9 + 2) * 24;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 252, 0.14)' : 'rgba(218, 186, 146, 0.06)';
      ctx.fillRect(gx - gw * 0.5, 0, gw, h);
    }

    // Ultra subtle storybook polka speckles for gentle depth
    ctx.fillStyle = 'rgba(220, 178, 130, 0.11)';
    for (let row = 0; row < 10; row++) {
      for (let col = 0; col < 7; col++) {
        const px = (col + (row % 2) * 0.5) * (w / 6.5);
        const py = dangerY + 26 + row * ((h - dangerY - 40) / 9.5);
        ctx.beginPath();
        ctx.arc(px, py, 2.1, 0, TAU);
        ctx.fill();
      }
    }

    // Warm top rim openness hint (subtle soft light entering the open mouth of the jar)
    const openGlow = ctx.createLinearGradient(0, 0, 0, 34);
    openGlow.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
    openGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = openGlow;
    ctx.fillRect(0, 0, w, 34);

    // Inner side depth shadow so container feels softly curved like a jar
    const leftShade = ctx.createLinearGradient(0, 0, 22, 0);
    leftShade.addColorStop(0, 'rgba(186, 144, 98, 0.18)');
    leftShade.addColorStop(1, 'rgba(186, 144, 98, 0)');
    ctx.fillStyle = leftShade;
    ctx.fillRect(0, 0, 22, h);

    const rightShade = ctx.createLinearGradient(w, 0, w - 22, 0);
    rightShade.addColorStop(0, 'rgba(186, 144, 98, 0.18)');
    rightShade.addColorStop(1, 'rgba(186, 144, 98, 0)');
    ctx.fillStyle = rightShade;
    ctx.fillRect(w - 22, 0, 22, h);

    // Gentle floor contact shadow gradient
    const floorGrad = ctx.createLinearGradient(0, h - 30, 0, h);
    floorGrad.addColorStop(0, 'rgba(168, 118, 72, 0)');
    floorGrad.addColorStop(1, 'rgba(148, 96, 52, 0.24)');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, h - 30, w, 30);

    // Compute danger progress & remaining time defensively
    const duration = (ds && ds.duration) || config.DANGER_DURATION || 3.0;
    let progress = 0;
    let remaining = null;
    if (dangerActive && ds) {
      if (typeof ds.dangerProgress === 'number') progress = clamp(ds.dangerProgress, 0, 1);
      else if (typeof ds.progress === 'number') progress = clamp(ds.progress, 0, 1);
      else if (typeof ds.ratio === 'number') progress = clamp(ds.ratio, 0, 1);
      else if (typeof ds.dangerTimer === 'number') progress = clamp(ds.dangerTimer / duration, 0, 1);
      else if (typeof ds.elapsed === 'number') progress = clamp(ds.elapsed / duration, 0, 1);
      else if (typeof ds.remaining === 'number') progress = clamp(1 - ds.remaining / duration, 0, 1);
      else if (typeof ds.timer === 'number') progress = clamp(ds.timer / duration, 0, 1);

      remaining =
        typeof ds.remaining === 'number'
          ? Math.max(0, ds.remaining)
          : Math.max(0, duration * (1 - progress));
    }

    // Glowing amber-red danger zone wash above dangerY when active
    if (dangerActive) {
      const washAlpha = 0.10 + progress * 0.16 + pulse * 0.10;
      const warnWash = ctx.createLinearGradient(0, 0, 0, dangerY + 14);
      warnWash.addColorStop(0, `rgba(255, 86, 62, ${(washAlpha * 1.15).toFixed(3)})`);
      warnWash.addColorStop(0.75, `rgba(255, 118, 66, ${(washAlpha * 0.72).toFixed(3)})`);
      warnWash.addColorStop(1, 'rgba(255, 86, 62, 0)');
      ctx.fillStyle = warnWash;
      ctx.fillRect(0, 0, w, dangerY + 14);
    }

    // Crisp dashed red danger line at dangerY
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([8, 7]);
    if (dangerActive) {
      ctx.lineDashOffset = -t * 36;
      // Soft outer crimson glow under dashed line
      ctx.strokeStyle = `rgba(255, 68, 56, ${(0.32 + pulse * 0.28).toFixed(3)})`;
      ctx.lineWidth = 6.5;
      ctx.moveTo(8, dangerY);
      ctx.lineTo(w - 8, dangerY);
      ctx.stroke();

      ctx.strokeStyle = `rgba(224, 38, 42, ${(0.78 + pulse * 0.22).toFixed(3)})`;
      ctx.lineWidth = 2.6;
    } else {
      ctx.strokeStyle = 'rgba(218, 78, 78, 0.36)';
      ctx.lineWidth = 1.8;
    }
    ctx.beginPath();
    ctx.moveTo(8, dangerY);
    ctx.lineTo(w - 8, dangerY);
    ctx.stroke();
    ctx.restore();

    // Minimal wall triangle notches flanking dangerY
    const notchColor = dangerActive ? `rgba(224, 42, 46, ${(0.82 + pulse * 0.18).toFixed(3)})` : 'rgba(218, 78, 78, 0.42)';
    ctx.fillStyle = notchColor;
    ctx.beginPath();
    ctx.moveTo(0, dangerY - 5);
    ctx.lineTo(7, dangerY);
    ctx.lineTo(0, dangerY + 5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w, dangerY - 5);
    ctx.lineTo(w - 7, dangerY);
    ctx.lineTo(w, dangerY + 5);
    ctx.closePath();
    ctx.fill();

    // Crisp warning pill / countdown indicator when dangerActive
    if (dangerActive) {
      const label = remaining !== null ? `${remaining.toFixed(1)}s` : '!';
      const pillW = 74;
      const pillH = 24;
      const px = w - pillW - 12;
      const py = Math.max(8, dangerY - pillH - 6);

      ctx.save();
      roundedRectPath(ctx, px, py, pillW, pillH, pillH * 0.5);
      ctx.fillStyle = `rgba(218, 40, 44, ${(0.88 + pulse * 0.12).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 240, 224, 0.92)';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Tiny crisp vector warning triangle icon inside pill
      const tx = px + 16;
      const ty = py + pillH * 0.5;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 6);
      ctx.lineTo(tx + 6.5, ty + 5.5);
      ctx.lineTo(tx - 6.5, ty + 5.5);
      ctx.closePath();
      ctx.fillStyle = '#FFE875';
      ctx.fill();
      ctx.strokeStyle = '#6E1418';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      ctx.fillStyle = '#6E1418';
      ctx.fillRect(tx - 0.9, ty - 2.3, 1.8, 4.4);
      ctx.beginPath();
      ctx.arc(tx, ty + 3.6, 1.0, 0, TAU);
      ctx.fill();

      // Countdown text
      ctx.fillStyle = '#FFF9F0';
      ctx.font = '700 12.5px "Fredoka", "Nunito", "PingFang SC", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px + 29, py + pillH * 0.5 + 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawAimGuide(ctx, dropX, spawnY, landingY, level, cooldownRatio, time) {
    if (!ctx) return;
    const def = config.getFruitDef(level);
    const r = def.radius;
    const cd = clamp(cooldownRatio || 0, 0, 1);
    const fade = Math.max(0.16, 1 - cd * 0.78);
    const t = time || 0;

    ctx.save();
    ctx.globalAlpha *= fade;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const lineStartY = spawnY + r * 0.92;
    const lineEndY = landingY - r * 0.94;

    if (lineEndY > lineStartY + 4) {
      // Soft ivory backing dash so guide stays crisp against warm glass or fruits
      ctx.beginPath();
      ctx.setLineDash([5, 6]);
      ctx.moveTo(dropX, lineStartY);
      ctx.lineTo(dropX, lineEndY);
      ctx.strokeStyle = 'rgba(255, 252, 244, 0.55)';
      ctx.lineWidth = 3.2;
      ctx.stroke();

      // Refined warm fruit-tinted dashed aim line
      ctx.strokeStyle = rgba(def.shadowColor, 0.44);
      ctx.lineWidth = 1.65;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Delicate ghost ring preview at landing point matching held fruit radius
    if (landingY > spawnY + 6) {
      const ringGrad = ctx.createRadialGradient(dropX - r * 0.25, landingY - r * 0.25, r * 0.1, dropX, landingY, r);
      ringGrad.addColorStop(0, rgba(def.highlightColor, 0.14));
      ringGrad.addColorStop(1, rgba(def.bodyColor, 0.08));

      ctx.beginPath();
      ctx.arc(dropX, landingY, r, 0, TAU);
      ctx.fillStyle = ringGrad;
      ctx.fill();

      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = rgba(def.outlineColor, 0.34);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // Subtle center landing pin dot
      ctx.beginPath();
      ctx.arc(dropX, landingY, Math.max(2.0, Math.min(3.5, r * 0.08)), 0, TAU);
      ctx.fillStyle = rgba(def.outlineColor, 0.36);
      ctx.fill();
    }

    // Cute bouncing drop arrow right under the held fruit
    const bob = Math.sin(t * 5.2) * 2.8;
    const ay = spawnY + r + 8 + bob;
    if (ay < landingY - r * 0.45 || landingY <= spawnY + r * 1.4) {
      ctx.beginPath();
      ctx.moveTo(dropX - 6.5, ay - 3.5);
      ctx.lineTo(dropX, ay + 3.5);
      ctx.lineTo(dropX + 6.5, ay - 3.5);
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.85)';
      ctx.lineWidth = 4.2;
      ctx.stroke();

      ctx.strokeStyle = rgba(def.outlineColor, 0.62);
      ctx.lineWidth = 2.1;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawBoxForeground(ctx, w, h) {
    if (!ctx) return;

    ctx.save();
    roundedBottomJarPath(ctx, w, h, JAR_RADIUS);
    ctx.clip();

    // Left glossy inner vertical glass reflection strips
    const leftWide = ctx.createLinearGradient(0, 0, 18, 0);
    leftWide.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
    leftWide.addColorStop(0.5, 'rgba(255, 255, 255, 0.14)');
    leftWide.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = leftWide;
    ctx.fillRect(4, 10, 12, h - 34);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    roundedRectPath(ctx, 8, 18, 4.5, h * 0.46, 2.25);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
    roundedRectPath(ctx, 8, h * 0.46 + 28, 4.5, 24, 2.25);
    ctx.fill();

    // Right delicate vertical glass reflection strip
    const rightStrip = ctx.createLinearGradient(w - 14, 0, w, 0);
    rightStrip.addColorStop(0, 'rgba(255, 255, 255, 0)');
    rightStrip.addColorStop(0.55, 'rgba(255, 255, 255, 0.22)');
    rightStrip.addColorStop(1, 'rgba(255, 255, 255, 0.08)');
    ctx.fillStyle = rightStrip;
    ctx.fillRect(w - 13, 14, 9, h - 38);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    roundedRectPath(ctx, w - 10, 26, 3, h * 0.30, 1.5);
    ctx.fill();

    // Soft glossy bottom lip reflection curve inside jar floor
    ctx.beginPath();
    ctx.moveTo(JAR_RADIUS + 8, h - 6);
    ctx.lineTo(w - JAR_RADIUS - 8, h - 6);
    ctx.strokeStyle = 'rgba(255, 255, 250, 0.34)';
    ctx.lineWidth = 3.0;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Warm crisp storybook outer container outline (left, bottom, right — open top!)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle soft inner highlight rim stroke
    openBottomJarPath(ctx, w, h, JAR_RADIUS);
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.65)';
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Warm wooden-caramel jar rim outline
    openBottomJarPath(ctx, w, h, JAR_RADIUS);
    ctx.strokeStyle = 'rgba(138, 86, 48, 0.62)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Tiny cute rounded rim caps at open top-left & top-right corners
    for (const cx of [0, w]) {
      ctx.beginPath();
      ctx.ellipse(cx, 2, 4.5, 3.2, 0, 0, TAU);
      ctx.fillStyle = '#FFF4E2';
      ctx.fill();
      ctx.strokeStyle = 'rgba(138, 86, 48, 0.68)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  const renderer = Object.freeze({
    drawFruit,
    renderFruitIcon,
    drawPlayfieldBackdrop,
    drawAimGuide,
    drawBoxForeground,
  });

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = renderer;
  }
  global.SuikaRenderer = renderer;
})(typeof window !== 'undefined' ? window : globalThis);
