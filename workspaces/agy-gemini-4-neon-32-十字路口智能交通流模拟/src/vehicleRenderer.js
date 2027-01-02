// ============================================================================
// Module 2: Detailed Top-Down Vehicle Renderer & Vehicle Specification Catalog
// Pure Canvas 2D API, zero external dependencies, 60+ vehicles @ 60 FPS
// Local vehicle coords: front = +x, rear = -x, left = -y, right = +y (y-down)
// ============================================================================
(function (global) {
  'use strict';

  // --------------------------------------------------------------------------
  // 1. Vehicle Specifications & Curated Color Palettes (matched to LANE_W = 44)
  // --------------------------------------------------------------------------
  const VEHICLE_SPECS = {
    sedan: {
      type: 'sedan',
      name: '小汽车',
      length: 38,
      width: 18,
      maxSpeed: 165,
      accel: 95,
      decel: 165,
      spawnWeight: 0.56,
      palette: [
        { name: '珍珠白', color: '#f1f5f9', accentColor: '#cbd5e1' },
        { name: '宝石蓝', color: '#2563eb', accentColor: '#1d4ed8' },
        { name: '曜石红', color: '#dc2626', accentColor: '#991b1b' },
        { name: '香槟银', color: '#d8d0c1', accentColor: '#a69d8e' },
        { name: '星际灰', color: '#64748b', accentColor: '#475569' },
        { name: '碧玉青', color: '#0d9488', accentColor: '#0f766e' },
        { name: '活力橙', color: '#f97316', accentColor: '#c2410c' }
      ]
    },
    suv: {
      type: 'suv',
      name: 'SUV',
      length: 44,
      width: 20,
      maxSpeed: 152,
      accel: 82,
      decel: 150,
      spawnWeight: 0.28,
      palette: [
        { name: '午夜蓝', color: '#284b8c', accentColor: '#1e3a6d' },
        { name: '森林绿', color: '#1f7050', accentColor: '#14533b' },
        { name: '暖古铜', color: '#a8693e', accentColor: '#7d4b29' },
        { name: '曜岩灰', color: '#556375', accentColor: '#3c4756' },
        { name: '象牙白', color: '#eee9de', accentColor: '#c9c1b0' }
      ]
    },
    bus: {
      type: 'bus',
      name: '公交车',
      length: 68,
      width: 22,
      maxSpeed: 118,
      accel: 52,
      decel: 115,
      spawnWeight: 0.11,
      palette: [
        { name: '薄荷绿白', color: '#f4f7f8', accentColor: '#10b981' },
        { name: '晴空蓝白', color: '#f4f7f8', accentColor: '#0ea5e9' }
      ]
    },
    ambulance: {
      type: 'ambulance',
      name: '救护车',
      length: 50,
      width: 20,
      maxSpeed: 182,
      accel: 108,
      decel: 175,
      spawnWeight: 0.05,
      palette: [
        { name: '急救红白', color: '#f8fafc', accentColor: '#ef4444' }
      ]
    }
  };

  // --------------------------------------------------------------------------
  // 2. Color Shading & Offscreen Glow/Beam Sprite Cache (Zero shadowBlur!)
  // --------------------------------------------------------------------------
  const shadeCache = Object.create(null);

  function clampByte(n) {
    return n < 0 ? 0 : n > 255 ? 255 : n | 0;
  }

  function shadeColor(hex, delta) {
    if (typeof hex !== 'string' || hex.charAt(0) !== '#') return hex || '#94a3b8';
    const key = hex + '|' + delta;
    if (shadeCache[key]) return shadeCache[key];

    let h = hex.slice(1);
    if (h.length === 3) {
      h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    }
    const num = parseInt(h, 16);
    if (Number.isNaN(num)) return hex;

    const r = clampByte(((num >> 16) & 255) + delta);
    const g = clampByte(((num >> 8) & 255) + delta);
    const b = clampByte((num & 255) + delta);
    const out = 'rgb(' + r + ',' + g + ',' + b + ')';
    shadeCache[key] = out;
    return out;
  }

  // Offscreen pre-rendered radial glow sprites & soft headlight cone sprite
  const spriteCache = Object.create(null);

  function canCreateOffscreen() {
    return typeof document !== 'undefined' && typeof document.createElement === 'function';
  }

  function getGlowSprite(key, stop0, stop1, stop2) {
    if (spriteCache[key] !== undefined) return spriteCache[key];
    if (!canCreateOffscreen()) {
      spriteCache[key] = null;
      return null;
    }
    const size = 64;
    const half = size * 0.5;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    if (!g) {
      spriteCache[key] = null;
      return null;
    }
    const grad = g.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, stop0);
    grad.addColorStop(0.28, stop1);
    grad.addColorStop(0.64, stop2);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    spriteCache[key] = c;
    return c;
  }

  function getHeadlightBeamSprite(key, rgbStr) {
    if (spriteCache[key] !== undefined) return spriteCache[key];
    if (!canCreateOffscreen()) {
      spriteCache[key] = null;
      return null;
    }
    const w = 64;
    const h = 44;
    const cy = h * 0.5;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (!g) {
      spriteCache[key] = null;
      return null;
    }

    // Layered concentric forward cones for silky feathered lateral + longitudinal falloff
    const layers = [
      { nearY: 3.0, farY: 20.5, a0: 0.08, a1: 0.03 },
      { nearY: 2.2, farY: 14.5, a0: 0.11, a1: 0.045 },
      { nearY: 1.5, farY: 8.5,  a0: 0.12, a1: 0.04 }
    ];
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      const grad = g.createLinearGradient(0, cy, w, cy);
      grad.addColorStop(0, 'rgba(' + rgbStr + ',' + L.a0 + ')');
      grad.addColorStop(0.45, 'rgba(' + rgbStr + ',' + L.a1 + ')');
      grad.addColorStop(1, 'rgba(' + rgbStr + ',0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, cy - L.nearY);
      g.lineTo(w, cy - L.farY);
      g.lineTo(w, cy + L.farY);
      g.lineTo(0, cy + L.nearY);
      g.closePath();
      g.fill();
    }
    spriteCache[key] = c;
    return c;
  }

  function drawGlow(ctx, key, x, y, radius, alpha, stop0, stop1, stop2) {
    const sprite = getGlowSprite(key, stop0, stop1, stop2);
    const prevAlpha = ctx.globalAlpha;
    if (sprite) {
      ctx.globalAlpha = prevAlpha * alpha;
      ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
      ctx.globalAlpha = prevAlpha;
      return;
    }
    // Fallback when running in headless/mock canvas context without document
    ctx.globalAlpha = prevAlpha * alpha;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, stop0);
    grad.addColorStop(0.3, stop1);
    grad.addColorStop(0.65, stop2);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = prevAlpha;
  }

  // --------------------------------------------------------------------------
  // 3. Geometry & Style Helpers
  // --------------------------------------------------------------------------
  function roundedRectPath(ctx, x, y, w, h, rTL, rTR, rBR, rBL) {
    const maxR = Math.min(w * 0.5, h * 0.5);
    const r1 = Math.min(rTL || 0, maxR);
    const r2 = Math.min(rTR !== undefined ? rTR : r1, maxR);
    const r3 = Math.min(rBR !== undefined ? rBR : r1, maxR);
    const r4 = Math.min(rBL !== undefined ? rBL : r1, maxR);

    ctx.beginPath();
    ctx.moveTo(x + r1, y);
    ctx.lineTo(x + w - r2, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r2);
    ctx.lineTo(x + w, y + h - r3);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r3, y + h);
    ctx.lineTo(x + r4, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r4);
    ctx.lineTo(x, y + r1);
    ctx.quadraticCurveTo(x, y, x + r1, y);
    ctx.closePath();
  }

  function resolveVehicleParams(v) {
    const spec = VEHICLE_SPECS[v && v.type] || VEHICLE_SPECS.sedan;
    const length = (v && v.length) || spec.length;
    const width = (v && v.width) || spec.width;

    let color;
    let accentColor;
    if (v && v.color && typeof v.color === 'object') {
      color = v.color.color || spec.palette[0].color;
      accentColor = v.accentColor || v.color.accentColor || spec.palette[0].accentColor;
    } else {
      color = (v && typeof v.color === 'string' && v.color) ? v.color : spec.palette[0].color;
      if (v && typeof v.accentColor === 'string' && v.accentColor) {
        accentColor = v.accentColor;
      } else {
        const match = spec.palette.find(function (p) { return p.color === color; });
        if (match) {
          accentColor = match.accentColor;
        } else if (spec.type === 'bus' || spec.type === 'ambulance') {
          accentColor = spec.palette[0].accentColor;
        } else {
          accentColor = shadeColor(color, -24);
        }
      }
    }

    return { spec, length, width, hl: length * 0.5, hw: width * 0.5, color, accentColor };
  }

  function makeMetallicGradient(ctx, baseColor, hw) {
    const grad = ctx.createLinearGradient(0, -hw, 0, hw);
    grad.addColorStop(0.0, shadeColor(baseColor, 16));
    grad.addColorStop(0.24, shadeColor(baseColor, 32));
    grad.addColorStop(0.54, baseColor);
    grad.addColorStop(0.84, shadeColor(baseColor, -18));
    grad.addColorStop(1.0, shadeColor(baseColor, -34));
    return grad;
  }

  function makeGlassGradient(ctx, x0, y0, x1, y1) {
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0.0, '#0f172a');
    grad.addColorStop(0.38, '#1e293b');
    grad.addColorStop(0.72, '#334155');
    grad.addColorStop(1.0, '#0f172a');
    return grad;
  }

  // Pick a curated palette style for spawning a vehicle of a given type
  function pickAppearance(type, rng) {
    const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.sedan;
    const rand = typeof rng === 'function' ? rng() : Math.random();
    const idx = Math.min(spec.palette.length - 1, Math.floor(rand * spec.palette.length));
    const entry = spec.palette[idx];
    return {
      color: entry.color,
      accentColor: entry.accentColor,
      variantName: entry.name
    };
  }

  // Pick a random vehicle type weighted by realistic city traffic mix
  function pickVehicleType(rng) {
    const rand = typeof rng === 'function' ? rng() : Math.random();
    const types = ['sedan', 'suv', 'bus', 'ambulance'];
    let acc = 0;
    for (let i = 0; i < types.length; i++) {
      acc += VEHICLE_SPECS[types[i]].spawnWeight;
      if (rand <= acc) return types[i];
    }
    return 'sedan';
  }

  // --------------------------------------------------------------------------
  // 4. Pass 1: World-Space Soft Contact Drop Shadow & Forward Headlight Beams
  // --------------------------------------------------------------------------
  function drawShadowAndBeams(ctx, v, p) {
    const hl = p.hl;
    const hw = p.hw;
    const L = p.length;
    const W = p.width;
    const frontR = p.spec.type === 'sedan' ? 5.6 : p.spec.type === 'bus' ? 5.2 : 4.6;
    const rearR = p.spec.type === 'sedan' ? 4.2 : 3.0;

    // 4a. Consistent world-space directional drop shadow (offset +2.4, +3.2)
    ctx.save();
    ctx.translate(v.x + 2.4, v.y + 3.2);
    ctx.rotate(v.angle);

    // Outer soft ambient penumbra
    ctx.fillStyle = 'rgba(6, 10, 18, 0.22)';
    roundedRectPath(ctx, -hl - 1.4, -hw - 1.2, L + 2.8, W + 2.4, rearR + 1.5, frontR + 1.5, frontR + 1.5, rearR + 1.5);
    ctx.fill();

    // Inner tight contact umbra
    ctx.fillStyle = 'rgba(4, 8, 15, 0.32)';
    roundedRectPath(ctx, -hl + 0.2, -hw + 0.2, L - 0.4, W - 0.4, rearR, frontR, frontR, rearR);
    ctx.fill();
    ctx.restore();

    // 4b. Dual translucent forward headlight beams on asphalt surface
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);

    const isAmb = p.spec.type === 'ambulance';
    const isBus = p.spec.type === 'bus';
    const beamLen = isAmb ? 38 : isBus ? 35 : 29;
    const beamH = isBus ? 22 : 18;
    const lampY = hw - (isBus ? 3.2 : 2.8);
    const beamKey = isAmb ? 'beam_cool' : 'beam_warm';
    const beamRgb = isAmb ? '236, 248, 255' : '255, 250, 224';
    const sprite = getHeadlightBeamSprite(beamKey, beamRgb);

    if (sprite) {
      ctx.drawImage(sprite, hl - 1.5, -lampY - beamH * 0.5, beamLen, beamH);
      ctx.drawImage(sprite, hl - 1.5, lampY - beamH * 0.5, beamLen, beamH);
    } else {
      // Fallback gradient cones
      for (let side = -1; side <= 1; side += 2) {
        const ly = side * lampY;
        const grad = ctx.createLinearGradient(hl - 1, ly, hl + beamLen, ly);
        grad.addColorStop(0, 'rgba(' + beamRgb + ', 0.20)');
        grad.addColorStop(0.5, 'rgba(' + beamRgb + ', 0.07)');
        grad.addColorStop(1, 'rgba(' + beamRgb + ', 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(hl - 1, ly - 1.8);
        ctx.lineTo(hl + beamLen, ly - beamH * 0.48);
        ctx.lineTo(hl + beamLen, ly + beamH * 0.48);
        ctx.lineTo(hl - 1, ly + 1.8);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 5. Vehicle Type-Specific Body Renderers (Local Space: front = +x)
  // --------------------------------------------------------------------------
  function drawWheelsAndMirrors(ctx, hl, hw, L, mirrorX, bodyColor, mirrorStyle) {
    // 4 subtle tire edges peeking slightly outside wheel arches
    const wheelW = Math.min(8.0, Math.max(5.5, L * 0.16));
    const frontAxleX = mirrorStyle === 'bus' ? hl * 0.48 : hl * 0.40;
    const rearAxleX = mirrorStyle === 'bus' ? -hl * 0.68 : -hl * 0.72;
    ctx.fillStyle = '#0f172a';
    roundedRectPath(ctx, frontAxleX, -hw - 0.8, wheelW, 1.8, 0.7);
    ctx.fill();
    roundedRectPath(ctx, frontAxleX, hw - 1.0, wheelW, 1.8, 0.7);
    ctx.fill();
    roundedRectPath(ctx, rearAxleX, -hw - 0.8, wheelW, 1.8, 0.7);
    ctx.fill();
    roundedRectPath(ctx, rearAxleX, hw - 1.0, wheelW, 1.8, 0.7);
    ctx.fill();

    // Side wing mirrors
    if (mirrorStyle === 'bus') {
      // Extended forward bus arm mirrors
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(hl * 0.84, -hw + 0.5);
      ctx.lineTo(hl * 0.96, -hw - 2.0);
      ctx.moveTo(hl * 0.84, hw - 0.5);
      ctx.lineTo(hl * 0.96, hw + 2.0);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      roundedRectPath(ctx, hl * 0.91, -hw - 2.8, 3.0, 1.5, 0.6);
      ctx.fill();
      roundedRectPath(ctx, hl * 0.91, hw + 1.3, 3.0, 1.5, 0.6);
      ctx.fill();
    } else {
      ctx.fillStyle = shadeColor(bodyColor, -12);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
      ctx.lineWidth = 0.6;
      // Left mirror (-y)
      roundedRectPath(ctx, mirrorX, -hw - 2.0, 2.7, 2.1, 0.9);
      ctx.fill();
      ctx.stroke();
      // Right mirror (+y)
      roundedRectPath(ctx, mirrorX, hw - 0.1, 2.7, 2.1, 0.9);
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawSedanBody(ctx, p, isBraking) {
    const hl = p.hl;
    const hw = p.hw;
    const L = p.length;
    const W = p.width;

    drawWheelsAndMirrors(ctx, hl, hw, L, hl * 0.20, p.color, 'car');

    // Sleek tapered chassis with metallic 3D sheen
    roundedRectPath(ctx, -hl, -hw, L, W, 4.2, 5.6, 5.6, 4.2);
    ctx.fillStyle = makeMetallicGradient(ctx, p.color, hw);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 15, 26, 0.55)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // Subtle front grille intake bar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    roundedRectPath(ctx, hl - 1.1, -hw * 0.42, 1.1, W * 0.42, 0.5);
    ctx.fill();

    // Sculpted hood crease lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(hl * 0.44, -hw * 0.52);
    ctx.lineTo(hl * 0.86, -hw * 0.36);
    ctx.moveTo(hl * 0.44, hw * 0.52);
    ctx.lineTo(hl * 0.86, hw * 0.36);
    ctx.stroke();

    // Trunk panel line
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.moveTo(-hl * 0.82, -hw * 0.62);
    ctx.lineTo(-hl * 0.82, hw * 0.62);
    ctx.stroke();

    // Panoramic dark-tinted greenhouse glass base
    roundedRectPath(ctx, -hl * 0.66, -hw * 0.78, L * 0.54, W * 0.78, 3.0, 3.6, 3.6, 3.0);
    ctx.fillStyle = makeGlassGradient(ctx, -hl * 0.66, -hw * 0.78, hl * 0.42, hw * 0.78);
    ctx.fill();

    // Subtle glass reflection streaks on front windshield & rear window
    ctx.strokeStyle = 'rgba(226, 238, 255, 0.32)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(hl * 0.16, -hw * 0.58);
    ctx.lineTo(hl * 0.34, -hw * 0.16);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(226, 238, 255, 0.18)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(hl * 0.22, hw * 0.10);
    ctx.lineTo(hl * 0.33, hw * 0.42);
    ctx.moveTo(-hl * 0.57, -hw * 0.48);
    ctx.lineTo(-hl * 0.47, -hw * 0.12);
    ctx.stroke();

    // B-pillar subtle dividers along side glass
    ctx.strokeStyle = shadeColor(p.color, -18);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-hl * 0.10, -hw * 0.78);
    ctx.lineTo(-hl * 0.10, -hw * 0.62);
    ctx.moveTo(-hl * 0.10, hw * 0.62);
    ctx.lineTo(-hl * 0.10, hw * 0.78);
    ctx.stroke();

    // Clean raised roof panel
    const roofGrad = ctx.createLinearGradient(0, -hw * 0.64, 0, hw * 0.64);
    roofGrad.addColorStop(0, shadeColor(p.color, 26));
    roofGrad.addColorStop(0.55, shadeColor(p.color, 10));
    roofGrad.addColorStop(1, shadeColor(p.color, -8));
    roundedRectPath(ctx, -hl * 0.40, -hw * 0.63, L * 0.25, W * 0.63, 2.4, 2.6, 2.6, 2.4);
    ctx.fillStyle = roofGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // Sleek subtle sunroof tint on roof
    roundedRectPath(ctx, -hl * 0.16, -hw * 0.42, L * 0.11, W * 0.42, 1.3);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.fill();

    // Front warm-white LED headlights
    drawHeadlightLenses(ctx, hl, hw, 2.4, 3.1, '#fffbeb', '#fde68a');

    // Rear tail lights + center 3rd brake light strip
    drawTailLightLenses(ctx, hl, hw, 1.9, 3.3, isBraking, -hl * 0.66, 5.4);
  }

  function drawSuvBody(ctx, p, isBraking) {
    const hl = p.hl;
    const hw = p.hw;
    const L = p.length;
    const W = p.width;

    drawWheelsAndMirrors(ctx, hl, hw, L, hl * 0.26, p.color, 'car');

    // Muscular SUV chassis
    roundedRectPath(ctx, -hl, -hw, L, W, 3.2, 4.6, 4.6, 3.2);
    ctx.fillStyle = makeMetallicGradient(ctx, p.color, hw);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 15, 26, 0.6)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Bold front grille & bumper bevel
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    roundedRectPath(ctx, hl - 1.3, -hw * 0.48, 1.3, W * 0.48, 0.5);
    ctx.fill();

    // Muscular hood power-dome contour
    roundedRectPath(ctx, hl * 0.48, -hw * 0.48, hl * 0.38, W * 0.48, 1.8);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.20)';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Longer SUV cabin greenhouse & larger rear cargo glass
    roundedRectPath(ctx, -hl * 0.87, -hw * 0.81, L * 0.66, W * 0.81, 2.3, 3.2, 3.2, 2.3);
    ctx.fillStyle = makeGlassGradient(ctx, -hl * 0.87, -hw * 0.81, hl * 0.45, hw * 0.81);
    ctx.fill();

    // Windshield specular glints
    ctx.strokeStyle = 'rgba(226, 238, 255, 0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(hl * 0.20, -hw * 0.62);
    ctx.lineTo(hl * 0.38, -hw * 0.16);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(226, 238, 255, 0.20)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.moveTo(-hl * 0.81, -hw * 0.52);
    ctx.lineTo(-hl * 0.74, -hw * 0.12);
    ctx.stroke();

    // C-pillar & B-pillar body supports
    ctx.strokeStyle = shadeColor(p.color, -14);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-hl * 0.04, -hw * 0.81);
    ctx.lineTo(-hl * 0.04, -hw * 0.66);
    ctx.moveTo(-hl * 0.04, hw * 0.66);
    ctx.lineTo(-hl * 0.04, hw * 0.81);
    ctx.moveTo(-hl * 0.46, -hw * 0.81);
    ctx.lineTo(-hl * 0.46, -hw * 0.66);
    ctx.moveTo(-hl * 0.46, hw * 0.66);
    ctx.lineTo(-hl * 0.46, hw * 0.81);
    ctx.stroke();

    // Extended SUV roof panel + subtle rear roof spoiler lip
    const roofGrad = ctx.createLinearGradient(0, -hw * 0.68, 0, hw * 0.68);
    roofGrad.addColorStop(0, shadeColor(p.color, 26));
    roofGrad.addColorStop(0.55, shadeColor(p.color, 10));
    roofGrad.addColorStop(1, shadeColor(p.color, -8));
    roundedRectPath(ctx, -hl * 0.70, -hw * 0.68, L * 0.43, W * 0.68, 2.0, 2.5, 2.5, 2.0);
    ctx.fillStyle = roofGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // Anodized silver roof luggage rails + twin crossbars
    const railX0 = -hl * 0.60;
    const railLen = L * 0.34;
    const railY = hw * 0.55;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(railX0, -railY + 0.5, railLen, 1.3);
    ctx.fillRect(railX0, railY - 0.5, railLen, 1.3);

    ctx.fillStyle = '#cbd5e1';
    roundedRectPath(ctx, railX0, -railY - 0.4, railLen, 1.25, 0.6);
    ctx.fill();
    roundedRectPath(ctx, railX0, railY - 0.85, railLen, 1.25, 0.6);
    ctx.fill();

    // Crossbars
    ctx.fillStyle = 'rgba(203, 213, 225, 0.78)';
    ctx.fillRect(-hl * 0.44, -railY, 1.2, railY * 2);
    ctx.fillRect(-hl * 0.08, -railY, 1.2, railY * 2);

    // Front headlights
    drawHeadlightLenses(ctx, hl, hw, 2.5, 3.4, '#fffbeb', '#fde68a');

    // Rear tail lights + high-mount spoiler 3rd brake bar
    drawTailLightLenses(ctx, hl, hw, 2.1, 3.7, isBraking, -hl * 0.72, 6.6);
  }

  function drawBusBody(ctx, p, isBraking) {
    const hl = p.hl;
    const hw = p.hw;
    const L = p.length;
    const W = p.width;

    drawWheelsAndMirrors(ctx, hl, hw, L, hl * 0.86, p.accentColor, 'bus');

    // Outer transit chassis painted in vibrant livery accent color (emerald / sky-blue)
    roundedRectPath(ctx, -hl, -hw, L, W, 3.0, 5.2, 5.2, 3.0);
    ctx.fillStyle = makeMetallicGradient(ctx, p.accentColor, hw);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10, 15, 26, 0.62)';
    ctx.lineWidth = 0.95;
    ctx.stroke();

    // Flush dark-tinted side window trim bands along both sides
    ctx.fillStyle = '#142030';
    ctx.fillRect(-hl * 0.82, -hw + 0.55, L * 0.78, 1.85);
    ctx.fillRect(-hl * 0.82, hw - 2.4, L * 0.78, 1.85);

    // Subtle side window mullion ticks
    ctx.strokeStyle = 'rgba(241, 245, 249, 0.35)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let wx = -hl * 0.70; wx <= hl * 0.62; wx += 9.5) {
      ctx.moveTo(wx, -hw + 0.6);
      ctx.lineTo(wx, -hw + 2.3);
      ctx.moveTo(wx, hw - 2.3);
      ctx.lineTo(wx, hw - 0.6);
    }
    ctx.stroke();

    // Crisp white transit upper roof deck
    const roofGrad = ctx.createLinearGradient(0, -hw + 2.5, 0, hw - 2.5);
    roofGrad.addColorStop(0, shadeColor(p.color, 8));
    roofGrad.addColorStop(0.55, p.color);
    roofGrad.addColorStop(1, shadeColor(p.color, -14));
    roundedRectPath(ctx, -hl + 3.8, -hw + 2.5, L - 10.6, W - 5.0, 2.2, 2.8, 2.8, 2.2);
    ctx.fillStyle = roofGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Transit livery roof racing stripes running longitudinally
    ctx.fillStyle = p.accentColor;
    ctx.fillRect(-hl + 5.2, -hw + 3.4, L - 14.0, 1.35);
    ctx.fillRect(-hl + 5.2, hw - 4.75, L - 14.0, 1.35);

    // Wide panoramic front transit windshield
    roundedRectPath(ctx, hl * 0.75, -(hw - 1.7), L * 0.10, (hw - 1.7) * 2, 1.5, 3.0, 3.0, 1.5);
    ctx.fillStyle = makeGlassGradient(ctx, hl * 0.75, -hw, hl * 0.94, hw);
    ctx.fill();

    // Windshield specular reflection streak
    ctx.strokeStyle = 'rgba(226, 238, 255, 0.36)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hl * 0.79, -hw * 0.62);
    ctx.lineTo(hl * 0.89, -hw * 0.10);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226, 238, 255, 0.20)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(hl * 0.80, hw * 0.16);
    ctx.lineTo(hl * 0.88, hw * 0.56);
    ctx.stroke();

    // Front destination roof hatch / escape hatch
    roundedRectPath(ctx, hl * 0.45, -3.5, 5.4, 7.0, 1.0);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Dual rooftop AC condenser units (front-mid and rear-mid)
    const acCenters = [hl * 0.13, -hl * 0.35];
    for (let i = 0; i < acCenters.length; i++) {
      const cx = acCenters[i];
      const acW = 12.6;
      const acH = 10.6;
      // Soft casing shadow
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      roundedRectPath(ctx, cx - acW * 0.5 + 0.8, -acH * 0.5 + 0.8, acW, acH, 2.0);
      ctx.fill();
      // White/silver pod body
      roundedRectPath(ctx, cx - acW * 0.5, -acH * 0.5, acW, acH, 2.0);
      ctx.fillStyle = '#e8eef3';
      ctx.fill();
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
      ctx.lineWidth = 0.75;
      ctx.stroke();

      // Recessed dual fan grilles inside AC unit
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.arc(cx - 2.6, 0, 2.3, 0, Math.PI * 2);
      ctx.arc(cx + 2.6, 0, 2.3, 0, Math.PI * 2);
      ctx.fill();

      // Fan hub / cross louvers
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(cx - 4.4, 0);
      ctx.lineTo(cx - 0.8, 0);
      ctx.moveTo(cx + 0.8, 0);
      ctx.lineTo(cx + 4.4, 0);
      ctx.stroke();
    }

    // Rear engine grille louver vents
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let gx = -hl + 1.4; gx <= -hl + 3.4; gx += 1.0) {
      ctx.moveTo(gx, -hw * 0.56);
      ctx.lineTo(gx, hw * 0.56);
    }
    ctx.stroke();

    // Front headlights + top amber clearance markers
    drawHeadlightLenses(ctx, hl, hw, 2.2, 3.5, '#fffbeb', '#fde68a');
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(hl * 0.90, -hw + 2.0, 1.3, 1.4);
    ctx.fillRect(hl * 0.90, hw - 3.4, 1.3, 1.4);

    // Rear tail lights + high-mount transit center brake bar
    drawTailLightLenses(ctx, hl, hw, 2.0, 3.8, isBraking, -hl + 4.4, 7.6);
  }

  function drawAmbulanceBody(ctx, p, isBraking, simTime) {
    const hl = p.hl;
    const hw = p.hw;
    const L = p.length;
    const W = p.width;

    drawWheelsAndMirrors(ctx, hl, hw, L, hl * 0.54, p.color, 'car');

    // 1. Front van cab (slightly tapered shoulders)
    roundedRectPath(ctx, hl * 0.24, -(hw - 0.4), hl * 0.76, (hw - 0.4) * 2, 1.8, 4.8, 4.8, 1.8);
    ctx.fillStyle = makeMetallicGradient(ctx, p.color, hw);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    // 2. Modular medical box body (full width, crisp bright white)
    roundedRectPath(ctx, -hl, -hw, L * 0.67, W, 2.6, 1.8, 1.8, 2.6);
    ctx.fillStyle = makeMetallicGradient(ctx, '#ffffff', hw);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    // Bold vivid crimson emergency side stripes along the medical box shoulders
    ctx.fillStyle = p.accentColor;
    ctx.fillRect(-hl + 2.8, -hw + 0.8, L * 0.67 - 4.2, 2.1);
    ctx.fillRect(-hl + 2.8, hw - 2.9, L * 0.67 - 4.2, 2.1);

    // Crimson hood emergency accent stripes (twin high-vis racing bars)
    ctx.fillStyle = p.accentColor;
    roundedRectPath(ctx, hl * 0.69, -hw * 0.44, hl * 0.25, 2.0, 0.7);
    ctx.fill();
    roundedRectPath(ctx, hl * 0.69, hw * 0.44 - 2.0, hl * 0.25, 2.0, 0.7);
    ctx.fill();

    // Rear high-visibility red/white emergency chevron edge
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-hl + 0.7, -hw + 2.6, 2.2, W - 5.2);
    ctx.fillStyle = '#f8fafc';
    for (let cy = -hw + 3.6; cy < hw - 3.6; cy += 3.6) {
      ctx.fillRect(-hl + 0.7, cy, 2.2, 1.5);
    }

    // Cab front windshield (dark tinted with clean glint)
    roundedRectPath(ctx, hl * 0.42, -(hw - 2.1), hl * 0.25, (hw - 2.1) * 2, 1.6, 2.8, 2.8, 1.6);
    ctx.fillStyle = makeGlassGradient(ctx, hl * 0.42, -hw, hl * 0.68, hw);
    ctx.fill();

    ctx.strokeStyle = 'rgba(226, 238, 255, 0.36)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(hl * 0.47, -hw * 0.56);
    ctx.lineTo(hl * 0.61, -hw * 0.10);
    ctx.stroke();

    // Recessed medical box roof panel outline
    roundedRectPath(ctx, -hl + 3.6, -hw + 3.4, L * 0.67 - 6.0, W - 6.8, 1.6);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 0.7;
    ctx.stroke();

    // Small rear medical ventilation pod
    roundedRectPath(ctx, -hl * 0.82, -2.8, 4.2, 5.6, 1.0);
    ctx.fillStyle = '#e2e8f0';
    ctx.fill();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.4)';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // Crisp vivid red medical cross centered on the medical box roof
    const crossX = -hl * 0.24;
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(crossX - 5.2, -1.75, 10.4, 3.5);
    ctx.fillRect(crossX - 1.75, -5.2, 3.5, 10.4);
    // Subtle bright crimson core highlight on cross
    ctx.fillStyle = '#f87171';
    ctx.fillRect(crossX - 4.4, -0.75, 8.8, 1.5);
    ctx.fillRect(crossX - 0.75, -4.4, 1.5, 8.8);

    // Animated alternating RED & BLUE rooftop emergency lightbar (~5 Hz)
    const strobe = getAmbulanceStrobeState(simTime);
    const barX = hl * 0.26;
    const barW = 3.6;
    const barH = 14.4;

    // Lightbar dark housing
    roundedRectPath(ctx, barX - barW * 0.5, -barH * 0.5, barW, barH, 1.3);
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.lineWidth = 0.6;
    ctx.stroke();

    // Silver center divider bridge
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(barX - 1.2, -1.1, 2.4, 2.2);

    // Left emergency lens (-y): RED
    roundedRectPath(ctx, barX - 1.35, -6.5, 2.7, 5.1, 0.9);
    ctx.fillStyle = strobe.redActive ? '#ff2a3c' : '#7f1d1d';
    ctx.fill();
    if (strobe.redActive) {
      roundedRectPath(ctx, barX - 0.7, -5.5, 1.4, 3.1, 0.6);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }

    // Right emergency lens (+y): BLUE
    roundedRectPath(ctx, barX - 1.35, 1.4, 2.7, 5.1, 0.9);
    ctx.fillStyle = strobe.blueActive ? '#38bdf8' : '#1e3a8a';
    ctx.fill();
    if (strobe.blueActive) {
      roundedRectPath(ctx, barX - 0.7, 2.4, 1.4, 3.1, 0.6);
      ctx.fillStyle = '#f0f9ff';
      ctx.fill();
    }

    // Mini rear-corner alternating strobe diodes (opposite phase for authentic emergency look)
    ctx.fillStyle = strobe.blueActive ? '#ff3b4e' : '#7f1d1d';
    ctx.fillRect(-hl + 3.0, -hw + 1.0, 2.0, 1.8);
    ctx.fillStyle = strobe.redActive ? '#38bdf8' : '#1e3a8a';
    ctx.fillRect(-hl + 3.0, hw - 2.8, 2.0, 1.8);

    // Cool xenon LED headlights
    drawHeadlightLenses(ctx, hl, hw - 0.4, 2.4, 3.3, '#f0f9ff', '#bae6fd');

    // Rear tail lights + roof-center 3rd brake strip
    drawTailLightLenses(ctx, hl, hw, 2.0, 3.6, isBraking, -hl + 2.9, 6.0);
  }

  // --------------------------------------------------------------------------
  // 6. Shared Light Lenses (Headlights, Brake Tail Lights, Amber Turn Signals)
  // --------------------------------------------------------------------------
  function drawHeadlightLenses(ctx, hl, hw, lenX, lenY, coreColor, rimColor) {
    const x = hl - lenX - 0.35;
    const yLeft = -hw + 1.35;
    const yRight = hw - 1.35 - lenY;

    // Outer warm/cool lens housing
    ctx.fillStyle = rimColor;
    roundedRectPath(ctx, x, yLeft, lenX, lenY, 1.0);
    ctx.fill();
    roundedRectPath(ctx, x, yRight, lenX, lenY, 1.0);
    ctx.fill();

    // Bright LED inner core
    ctx.fillStyle = coreColor;
    roundedRectPath(ctx, x + 0.55, yLeft + 0.55, lenX - 0.8, lenY - 1.1, 0.6);
    ctx.fill();
    roundedRectPath(ctx, x + 0.55, yRight + 0.55, lenX - 0.8, lenY - 1.1, 0.6);
    ctx.fill();
  }

  function drawTailLightLenses(ctx, hl, hw, lenX, lenY, isBraking, thirdX, thirdH) {
    const x = -hl + 0.35;
    const yLeft = -hw + 1.3;
    const yRight = hw - 1.3 - lenY;

    if (isBraking) {
      // Bright incandescent crimson brake lamps
      ctx.fillStyle = '#ff1e2e';
      roundedRectPath(ctx, x, yLeft, lenX + 0.3, lenY, 0.8);
      ctx.fill();
      roundedRectPath(ctx, x, yRight, lenX + 0.3, lenY, 0.8);
      ctx.fill();

      // Hot filament highlight strip
      ctx.fillStyle = '#ffd0d5';
      ctx.fillRect(x + 0.35, yLeft + 0.7, lenX * 0.55, lenY - 1.4);
      ctx.fillRect(x + 0.35, yRight + 0.7, lenX * 0.55, lenY - 1.4);

      // High-visibility 3rd center brake light strip
      ctx.fillStyle = '#ff1e2e';
      roundedRectPath(ctx, thirdX - 0.8, -thirdH * 0.5, 1.7, thirdH, 0.7);
      ctx.fill();
      ctx.fillStyle = '#ffc8cf';
      ctx.fillRect(thirdX - 0.35, -thirdH * 0.38, 0.75, thirdH * 0.76);
    } else {
      // Subtle dim dark-red tail light lenses
      ctx.fillStyle = '#6f1820';
      roundedRectPath(ctx, x, yLeft, lenX, lenY, 0.7);
      ctx.fill();
      roundedRectPath(ctx, x, yRight, lenX, lenY, 0.7);
      ctx.fill();

      ctx.fillStyle = '#9b222c';
      ctx.fillRect(x + 0.3, yLeft + 0.8, lenX * 0.5, lenY - 1.6);
      ctx.fillRect(x + 0.3, yRight + 0.8, lenX * 0.5, lenY - 1.6);
    }
  }

  function getTurnBlinkOn(simTime) {
    // Clean ~2.5 Hz blink (5 half-cycles per second)
    const t = Number.isFinite(simTime) ? simTime : 0;
    const tick = Math.floor(t * 5);
    return ((tick % 2) + 2) % 2 === 0;
  }

  function getAmbulanceStrobeState(simTime) {
    // Crisp ~5 Hz alternating red & blue emergency lightbar
    const t = Number.isFinite(simTime) ? simTime : 0;
    const cycle = ((t * 5) % 1 + 1) % 1;
    const redActive = cycle < 0.5;
    return { redActive: redActive, blueActive: !redActive };
  }

  function drawTurnSignalLenses(ctx, v, p, simTime) {
    if (v.turnSignal !== 'left' && v.turnSignal !== 'right') return;
    if (!getTurnBlinkOn(simTime)) return;

    // Local convention (front = +x, canvas y-down):
    // LEFT side = -y (sideSign = -1), RIGHT side = +y (sideSign = +1)
    const sideSign = v.turnSignal === 'left' ? -1 : 1;
    const hl = p.hl;
    const hw = p.hw;
    const yCorner = sideSign * (hw - 1.25);

    const frontX = hl - 2.3;
    const rearX = -hl + 1.8;

    // Front corner amber LED
    ctx.fillStyle = '#ffaa00';
    roundedRectPath(ctx, frontX - 1.4, yCorner - 1.0, 2.8, 2.0, 0.8);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(frontX - 0.7, yCorner - 0.45, 1.4, 0.9);

    // Rear corner amber LED
    ctx.fillStyle = '#ffaa00';
    roundedRectPath(ctx, rearX - 1.4, yCorner - 1.0, 2.8, 2.0, 0.8);
    ctx.fill();
    ctx.fillStyle = '#fef9c3';
    ctx.fillRect(rearX - 0.7, yCorner - 0.45, 1.4, 0.9);

    // Mid-side amber repeater marker on long buses
    if (p.spec.type === 'bus') {
      const midX = hl * 0.34;
      const ySide = sideSign * (hw - 0.7);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(midX - 1.2, ySide - 0.6, 2.4, 1.2);
    }
  }

  // --------------------------------------------------------------------------
  // 7. Pass 2: Vehicle Body + Lenses
  // --------------------------------------------------------------------------
  function drawBodyAndLenses(ctx, v, p, simTime) {
    const isBraking = Boolean(v.isBraking);

    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);

    switch (p.spec.type) {
      case 'suv':
        drawSuvBody(ctx, p, isBraking);
        break;
      case 'bus':
        drawBusBody(ctx, p, isBraking);
        break;
      case 'ambulance':
        drawAmbulanceBody(ctx, p, isBraking, simTime);
        break;
      case 'sedan':
      default:
        drawSedanBody(ctx, p, isBraking);
        break;
    }

    drawTurnSignalLenses(ctx, v, p, simTime);
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 8. Pass 3: Luminous Light Blooms (Brakes, Turn Signals, Ambulance Siren)
  // --------------------------------------------------------------------------
  function drawLightGlows(ctx, v, p, simTime) {
    const isBraking = Boolean(v.isBraking);
    const hasTurn = (v.turnSignal === 'left' || v.turnSignal === 'right') && getTurnBlinkOn(simTime);
    const isAmb = p.spec.type === 'ambulance';

    if (!isBraking && !hasTurn && !isAmb) return;

    const hl = p.hl;
    const hw = p.hw;

    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);

    // 8a. Brake tail light crimson radial bloom behind rear bumper
    if (isBraking) {
      const rearX = -hl - 0.6;
      const tailY = hw - 2.9;
      drawGlow(
        ctx, 'brake_red', rearX, -tailY, 12.5, 0.85,
        'rgba(255, 70, 88, 0.92)', 'rgba(255, 30, 46, 0.48)', 'rgba(220, 20, 40, 0.14)'
      );
      drawGlow(
        ctx, 'brake_red', rearX, tailY, 12.5, 0.85,
        'rgba(255, 70, 88, 0.92)', 'rgba(255, 30, 46, 0.48)', 'rgba(220, 20, 40, 0.14)'
      );
      // Soft merged rear bumper brake aura
      drawGlow(
        ctx, 'brake_red', -hl - 2.2, 0, 15.5, 0.42,
        'rgba(255, 70, 88, 0.92)', 'rgba(255, 30, 46, 0.48)', 'rgba(220, 20, 40, 0.14)'
      );
    }

    // 8b. Blinking amber turn signal golden radial halos (front & rear of turning side)
    if (hasTurn) {
      const sideSign = v.turnSignal === 'left' ? -1 : 1;
      const yCorner = sideSign * (hw - 1.0);
      drawGlow(
        ctx, 'turn_amber', hl - 2.1, yCorner, 11.0, 0.92,
        'rgba(254, 240, 138, 0.95)', 'rgba(251, 191, 36, 0.56)', 'rgba(245, 158, 11, 0.16)'
      );
      drawGlow(
        ctx, 'turn_amber', -hl + 1.6, yCorner, 11.0, 0.92,
        'rgba(254, 240, 138, 0.95)', 'rgba(251, 191, 36, 0.56)', 'rgba(245, 158, 11, 0.16)'
      );
    }

    // 8c. Ambulance vivid alternating red & blue rooftop lightbar radial halos
    if (isAmb) {
      const strobe = getAmbulanceStrobeState(simTime);
      const barX = hl * 0.26;
      if (strobe.redActive) {
        drawGlow(
          ctx, 'siren_red', barX, -4.0, 20.0, 0.95,
          'rgba(255, 160, 170, 0.96)', 'rgba(255, 34, 58, 0.62)', 'rgba(220, 38, 38, 0.18)'
        );
        drawGlow(
          ctx, 'siren_red', barX, -4.0, 31.0, 0.34,
          'rgba(255, 160, 170, 0.96)', 'rgba(255, 34, 58, 0.62)', 'rgba(220, 38, 38, 0.18)'
        );
        // Rear right mini-blue flash glow
        drawGlow(
          ctx, 'siren_blue', -hl + 3.5, hw - 1.8, 9.5, 0.65,
          'rgba(186, 230, 253, 0.95)', 'rgba(56, 189, 248, 0.62)', 'rgba(37, 99, 235, 0.18)'
        );
      } else {
        drawGlow(
          ctx, 'siren_blue', barX, 4.0, 20.0, 0.95,
          'rgba(186, 230, 253, 0.95)', 'rgba(56, 189, 248, 0.62)', 'rgba(37, 99, 235, 0.18)'
        );
        drawGlow(
          ctx, 'siren_blue', barX, 4.0, 31.0, 0.34,
          'rgba(186, 230, 253, 0.95)', 'rgba(56, 189, 248, 0.62)', 'rgba(37, 99, 235, 0.18)'
        );
        // Rear left mini-red flash glow
        drawGlow(
          ctx, 'siren_red', -hl + 3.5, -hw + 1.8, 9.5, 0.65,
          'rgba(255, 160, 170, 0.96)', 'rgba(255, 34, 58, 0.62)', 'rgba(220, 38, 38, 0.18)'
        );
      }
    }

    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // 9. Public API: drawVehicle & drawVehicles
  // --------------------------------------------------------------------------
  function drawVehicle(ctx, v, simTime) {
    if (!ctx || !v) return;
    const p = resolveVehicleParams(v);
    drawShadowAndBeams(ctx, v, p);
    drawBodyAndLenses(ctx, v, p, simTime);
    drawLightGlows(ctx, v, p, simTime);
  }

  function drawVehicles(ctx, vehicles, simTime) {
    if (!ctx || !vehicles || vehicles.length === 0) return;

    const n = vehicles.length;
    const normalItems = [];
    const emergencyItems = [];

    for (let i = 0; i < n; i++) {
      const v = vehicles[i];
      if (!v) continue;
      const item = { v: v, p: resolveVehicleParams(v) };
      if (item.p.spec.type === 'ambulance') {
        emergencyItems.push(item);
      } else {
        normalItems.push(item);
      }
    }

    const ordered = emergencyItems.length > 0 ? normalItems.concat(emergencyItems) : normalItems;
    const count = ordered.length;

    // Pass 1: Ground shadows & forward headlight cones (never wash over ahead vehicle roofs)
    for (let i = 0; i < count; i++) {
      drawShadowAndBeams(ctx, ordered[i].v, ordered[i].p);
    }

    // Pass 2: Detailed vehicle bodies, glazing, roof fixtures & light lenses
    for (let i = 0; i < count; i++) {
      drawBodyAndLenses(ctx, ordered[i].v, ordered[i].p, simTime);
    }

    // Pass 3: Luminous radial glows (brake blooms, amber turn halos, ambulance flashing lightbars)
    for (let i = 0; i < count; i++) {
      drawLightGlows(ctx, ordered[i].v, ordered[i].p, simTime);
    }
  }

  global.VehicleRenderer = {
    VEHICLE_SPECS,
    drawVehicle,
    drawVehicles,
    pickAppearance,
    pickVehicleType
  };
})(window);
