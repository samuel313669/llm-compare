/*!
 * work/textures.js — AURELIA Atelier 33 程序化贴图库
 *
 * 契约：见 work/CONTRACTS.md 第 1 节。
 * - 单文件 IIFE，无外部依赖，不依赖 Three.js，不访问网络。
 * - 挂载 window.VinylTextures，所有函数返回 HTMLCanvasElement。
 * - 所有随机量均来自固定种子的确定性伪随机（mulberry32 / 整数 hash），
 *   相同参数多次调用结果逐像素一致。
 */
(function (global) {
  'use strict';

  var TAU = Math.PI * 2;
  var SERIF = '"Noto Serif SC", "Songti SC", Georgia, "Times New Roman", serif';
  var MONO = '"Space Mono", "Courier New", monospace';

  // ======================================================================
  // 基础工具
  // ======================================================================

  /** 确定性 PRNG（mulberry32） */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** 2D 整数哈希 → [0,1) */
  function hash2(ix, iy, seed) {
    var h = Math.imul(ix | 0, 0x27d4eb2d) ^ Math.imul(iy | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  /** 周期性 2D value noise：x/y 以格点为单位，px/py 为整数周期（保证可平铺） */
  function valueNoiseP(x, y, px, py, seed) {
    var ix = Math.floor(x), iy = Math.floor(y);
    var fx = x - ix, fy = y - iy;
    var ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    var x0 = ((ix % px) + px) % px, x1 = (x0 + 1) % px;
    var y0 = ((iy % py) + py) % py, y1 = (y0 + 1) % py;
    var a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
    var c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
    var top = a + (b - a) * ux;
    var bot = c + (d - c) * ux;
    return top + (bot - top) * uy;
  }

  /** 周期性 fbm，结果约在 [0,1] */
  function fbmP(x, y, px, py, seed, oct) {
    var amp = 0.5, sum = 0, norm = 0;
    for (var i = 0; i < oct; i++) {
      sum += amp * valueNoiseP(x, y, px, py, seed + i * 1013);
      norm += amp;
      x *= 2; y *= 2; px *= 2; py *= 2; amp *= 0.5;
    }
    return sum / norm;
  }

  /** 周期性 1D value noise（用于拉丝/年轮等一维条纹） */
  function noise1P(x, period, seed) {
    var i = Math.floor(x), f = x - i;
    var w = f * f * (3 - 2 * f);
    var p = Math.max(1, Math.round(period));
    var i0 = ((i % p) + p) % p, i1 = (i0 + 1) % p;
    var a = hash2(i0, 0, seed), b = hash2(i1, 0, seed);
    return a + (b - a) * w;
  }

  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    var t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /**
   * 取 2D 上下文。显式声明 willReadFrequently：
   * - 贴图生成后会被大量读取（getImageData / 上传为 WebGL 纹理），CPU 后端更快；
   * - CPU 光栅化可避免 GPU 字形缓存在文字抗锯齿上出现的偶发 ±1 抖动，保证逐像素可复现。
   */
  function ctx2d(canvas) {
    return canvas.getContext('2d', { willReadFrequently: true });
  }

  /** 由色标构建 512 级色带查找表，用于逐像素上色 */
  function buildRamp(stops, n) {
    n = n || 512;
    var out = [new Uint8Array(n), new Uint8Array(n), new Uint8Array(n)];
    for (var i = 0; i < n; i++) {
      var t = i / (n - 1);
      var k = 0;
      while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
      var a = stops[k], b = stops[k + 1];
      var f = clamp01((t - a[0]) / Math.max(1e-6, b[0] - a[0]));
      out[0][i] = Math.round(lerp(a[1][0], b[1][0], f));
      out[1][i] = Math.round(lerp(a[1][1], b[1][1], f));
      out[2][i] = Math.round(lerp(a[1][2], b[1][2], f));
    }
    return out;
  }

  /** 给不透明画布叠加纸张/胶片颗粒（逐像素，不改动 alpha） */
  function addPaperGrain(ctx, w, h, seed, strength, chroma) {
    var img = ctx.getImageData(0, 0, w, h), d = img.data;
    var s = strength == null ? 8 : strength;
    var ch = chroma || 0;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        var n = (hash2(x, y, seed) - 0.5) * 2 * s;
        var n2 = ch ? (hash2(x, y, seed + 7) - 0.5) * 2 * ch : 0;
        d[i] = clamp(d[i] + n + n2, 0, 255);
        d[i + 1] = clamp(d[i + 1] + n, 0, 255);
        d[i + 2] = clamp(d[i + 2] + n - n2, 0, 255);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function ring(ctx, cx, cy, r, lw, color) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    ctx.stroke();
  }

  function diamond(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.72, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.72, 0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /** 手动字距排版文字（canvas 原生 letterSpacing 兼容性不足，逐字绘制） */
  function measureSpaced(ctx, text, spacing) {
    var chars = Array.from(text);
    var widths = [];
    var w = 0;
    for (var i = 0; i < chars.length; i++) {
      var cw = ctx.measureText(chars[i]).width;
      widths.push(cw);
      w += cw;
    }
    w += spacing * Math.max(0, chars.length - 1);
    return { chars: chars, widths: widths, width: w };
  }

  /**
   * 水平字距文字。x 为锚点（由 opts.align 决定：left/center/right），y 为基线。
   */
  function drawSpacedText(ctx, text, x, y, opts) {
    opts = opts || {};
    var spacing = opts.spacing == null ? 0 : opts.spacing;
    var align = opts.align || 'center';
    ctx.save();
    ctx.font = opts.font;
    ctx.textBaseline = opts.baseline || 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillStyle = opts.fill || '#000';
    if (opts.shadow) {
      ctx.shadowColor = opts.shadow.color;
      ctx.shadowBlur = opts.shadow.blur;
      ctx.shadowOffsetX = opts.shadow.x || 0;
      ctx.shadowOffsetY = opts.shadow.y || 0;
    }
    var m = measureSpaced(ctx, text, spacing);
    var startX = x;
    if (align === 'center') startX = x - m.width / 2;
    else if (align === 'right') startX = x - m.width;
    var px = startX;
    for (var i = 0; i < m.chars.length; i++) {
      ctx.fillText(m.chars[i], px, y);
      px += m.widths[i] + spacing;
    }
    ctx.restore();
    return m.width;
  }

  /**
   * 弧形文字。centerAngle 为文字中心所在角度（canvas 弧度，-π/2 为正上方，π/2 为正下方）。
   * inside=false：文字沿外圈顶部弧度展开；inside=true：沿内圈底部弧度展开（文字正立可读）。
   */
  function drawArcText(ctx, text, cx, cy, radius, centerAngle, opts) {
    opts = opts || {};
    var spacing = opts.spacing == null ? 0 : opts.spacing;
    var inside = !!opts.inside;
    ctx.save();
    ctx.font = opts.font;
    ctx.fillStyle = opts.fill || '#000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (opts.shadow) {
      ctx.shadowColor = opts.shadow.color;
      ctx.shadowBlur = opts.shadow.blur;
      ctx.shadowOffsetX = opts.shadow.x || 0;
      ctx.shadowOffsetY = opts.shadow.y || 0;
    }
    var chars = Array.from(text);
    var widths = [];
    var total = 0;
    for (var i = 0; i < chars.length; i++) {
      var w = ctx.measureText(chars[i]).width;
      widths.push(w);
      total += w;
    }
    total += spacing * Math.max(0, chars.length - 1);
    var span = total / radius;
    var angle = inside ? centerAngle + span / 2 : centerAngle - span / 2;
    var dir = inside ? -1 : 1;
    for (var j = 0; j < chars.length; j++) {
      var halfArc = (widths[j] / 2) / radius;
      var a = angle + dir * halfArc;
      var x = cx + Math.cos(a) * radius;
      var y = cy + Math.sin(a) * radius;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(a + (inside ? -Math.PI / 2 : Math.PI / 2));
      ctx.fillText(chars[j], 0, 0);
      ctx.restore();
      angle += dir * ((widths[j] + spacing) / radius);
    }
    ctx.restore();
  }

  // ======================================================================
  // 1. 胡桃木纹（可平铺，1024×1024）
  // ======================================================================

  var WOOD_PALETTES = {
    walnut: {
      stops: [
        [0.00, [24, 13, 7]],
        [0.16, [42, 24, 12]],
        [0.40, [74, 43, 23]],
        [0.64, [106, 65, 36]],
        [0.86, [140, 92, 54]],
        [1.00, [178, 126, 80]]
      ]
    },
    oak: {
      stops: [
        [0.00, [56, 34, 17]],
        [0.30, [98, 64, 34]],
        [0.60, [142, 100, 56]],
        [1.00, [198, 154, 98]]
      ]
    },
    dark: {
      stops: [
        [0.00, [14, 8, 5]],
        [0.35, [32, 19, 11]],
        [0.70, [58, 34, 20]],
        [1.00, [98, 64, 40]]
      ]
    }
  };

  function createWoodTexture(opts) {
    opts = opts || {};
    var size = Math.max(64, Math.round(opts.size || 1024));
    var tone = WOOD_PALETTES[opts.tone] ? opts.tone : 'walnut';
    var seed = (opts.seed == null ? 0x77A1A7 : opts.seed) >>> 0;
    var ramp = buildRamp(WOOD_PALETTES[tone].stops, 512);

    var canvas = makeCanvas(size, size);
    var ctx = ctx2d(canvas);
    var img = ctx.createImageData(size, size);
    var data = img.data;

    // 少量木节（位置上避开边缘，平铺时木节保持完整）
    var rng = mulberry32(seed ^ 0x51A7BEEF);
    var knots = [];
    for (var k = 0; k < 3; k++) {
      knots.push({
        x: 0.16 + rng() * 0.68,
        y: 0.14 + rng() * 0.72,
        radius: 0.014 + rng() * 0.020,
        stretch: 0.62 + rng() * 0.34, // 沿木纹方向（x）拉长
        swirl: 8.5 + rng() * 5.5,
        strength: 0.78 + rng() * 0.22
      });
    }

    var inv = 1 / size;
    var fFine = Math.max(8, Math.round(size / 4));          // 细纤维纵向频率
    var fPore = Math.max(24, Math.round(fFine * 2));         // 导管孔频率

    for (var y = 0; y < size; y++) {
      var v = (y + 0.5) * inv;
      for (var x = 0; x < size; x++) {
        var u = (x + 0.5) * inv;

        // —— 流动扭曲场（周期性，可平铺）——
        var w1 = fbmP(u * 2, v * 2, 2, 2, seed, 2);
        var w2 = valueNoiseP(u * 3, v * 5, 3, 5, seed + 17);

        // —— 主年轮：沿 x 方向流动的深色晚材线 ——
        var g = v * 9 + (w1 - 0.5) * 4.6 + (w2 - 0.5) * 1.05;
        g += Math.sin((u * 2 + w1 * 1.05) * TAU) * 0.85;
        var ringV = 0.5 + 0.5 * Math.sin(g * TAU);

        // —— 次细纹 ——
        var g2 = v * 23 + (w1 - 0.5) * 9.5 + Math.sin((u * 3 - w2 * 0.8) * TAU) * 1.35;
        var ring2 = 0.5 + 0.5 * Math.sin(g2 * TAU);

        var late = Math.pow(ringV, 3.4);
        var late2 = Math.pow(ring2, 4.2);

        // —— 细纤维 / 导管孔（沿水平方向拉长）——
        var fib = valueNoiseP(u * 4, v * fFine, 4, fFine, seed + 71);
        var poreN = valueNoiseP(u * 48, v * fPore, 48, fPore, seed + 131);
        var pore = Math.max(0, poreN - 0.78) / 0.22;

        var lum = 0.58 + (w1 - 0.5) * 0.34 + (ringV - 0.5) * 0.18
          - late * 0.34 - late2 * 0.12
          + (fib - 0.5) * 0.16 - pore * pore * 0.22;

        // —— 木节 ——
        for (var q = 0; q < knots.length; q++) {
          var kn = knots[q];
          var dx = u - kn.x; if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
          var dy = v - kn.y; if (dy > 0.5) dy -= 1; else if (dy < -0.5) dy += 1;
          dx /= kn.stretch;
          var rr = Math.sqrt(dx * dx + dy * dy) / kn.radius;
          if (rr < 3.4) {
            var ang = Math.atan2(dy, dx);
            var sw = Math.sin(rr * kn.swirl + Math.sin(ang * 2 + 1.7) * 1.4 + w2 * 2.2);
            var fall = Math.exp(-rr * rr * 0.8);
            var knotRing = (0.5 + 0.5 * sw) * fall;
            var knotDark = Math.exp(-rr * rr * 2.2) * kn.strength;
            lum -= knotRing * 0.12 + knotDark * 0.42;
            lum -= Math.exp(-rr * rr * 0.35) * 0.08;
          }
        }

        // —— 细颗粒 ——
        lum += (hash2(x, y, seed + 5) - 0.5) * 0.05;

        lum = lum < 0 ? 0 : lum > 1 ? 1 : lum;
        var li = (lum * 511) | 0;
        var p = (y * size + x) * 4;
        data[p] = ramp[0][li];
        data[p + 1] = ramp[1][li];
        data[p + 2] = ramp[2][li];
        data[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  // ======================================================================
  // 2. 拉丝金属（linear 横向拉丝 / radial 同心拉丝）
  // ======================================================================

  function paintBrushedLinear(ctx, w, h, seed, opts) {
    opts = opts || {};
    var img = ctx.createImageData(w, h), d = img.data;
    var base = opts.base == null ? 0.78 : opts.base;
    var fY = Math.max(16, Math.round(h / 2));
    for (var y = 0; y < h; y++) {
      var v = (y + 0.5) / h;
      var sLong = noise1P(v * 28, 28, seed);
      var sMid = noise1P(v * 170, 170, seed + 1);
      var sFine = noise1P(v * fY, fY, seed + 2);
      var row = base + (sLong - 0.5) * 0.11 + (sMid - 0.5) * 0.13 + (sFine - 0.5) * 0.11;
      for (var x = 0; x < w; x++) {
        var u = (x + 0.5) / w;
        var along = valueNoiseP(u * 3, v * 36, 3, 36, seed + 3);
        var along2 = valueNoiseP(u * 9, v * 120, 9, 120, seed + 4);
        var b = row + (along - 0.5) * 0.10 + (along2 - 0.5) * 0.07 + (hash2(x, y, seed + 5) - 0.5) * 0.035;
        b = b < 0 ? 0 : b > 1.25 ? 1.25 : b;
        var val = Math.min(255, b * 224);
        var p = (y * w + x) * 4;
        d[p] = val * 0.985;
        d[p + 1] = val * 0.992;
        d[p + 2] = val;
        d[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function paintBrushedRadial(ctx, size, seed, opts) {
    opts = opts || {};
    var img = ctx.createImageData(size, size), d = img.data;
    var half = size / 2;
    var base = opts.base == null ? 0.78 : opts.base;
    var fRad = Math.max(32, Math.round(size / 2));
    for (var y = 0; y < size; y++) {
      var dy = (y + 0.5 - half) / half;
      for (var x = 0; x < size; x++) {
        var dx = (x + 0.5 - half) / half;
        var r = Math.sqrt(dx * dx + dy * dy);
        var ang = Math.atan2(dy, dx);
        var a = ((ang + Math.PI) / TAU) * 12;       // 角度方向 12 周期（缓变）
        var n1 = noise1P(r * 18, 18, seed);
        var n2 = noise1P(r * 110, 110, seed + 1);
        var n3 = noise1P(r * fRad, fRad, seed + 2);
        var angN = valueNoiseP(a, r * 7, 12, 7, seed + 3);
        var b = base + (n1 - 0.5) * 0.10 + (n2 - 0.5) * 0.10 + (n3 - 0.5) * 0.14
          + (angN - 0.5) * 0.07 + (hash2(x, y, seed + 5) - 0.5) * 0.03;
        // 旋压金属的柔和径向光泽
        b += 0.045 * Math.cos((r - 0.42) * Math.PI * 2.0) - 0.03 * smoothstep(0.75, 1.05, r);
        b = b < 0 ? 0 : b > 1.25 ? 1.25 : b;
        var val = Math.min(255, b * 224);
        var p = (y * size + x) * 4;
        d[p] = val * 0.985;
        d[p + 1] = val * 0.992;
        d[p + 2] = val;
        d[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function addLinearBrushing(ctx, w, h, seed, count) {
    var rng = mulberry32(seed ^ 0xA11CE5);
    ctx.save();
    ctx.lineCap = 'butt';
    for (var i = 0; i < count; i++) {
      var y = rng() * h;
      var len = (0.15 + rng() * 0.85) * w;
      var x0 = rng() * Math.max(1, w - len);
      var light = rng() > 0.45;
      var a = 0.025 + rng() * (light ? 0.06 : 0.055);
      ctx.strokeStyle = light ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + a.toFixed(3) + ')';
      ctx.lineWidth = 0.5 + rng() * 1.1;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(Math.min(w, x0 + len), y + (rng() - 0.5) * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function addRadialBrushing(ctx, size, seed, count) {
    var rng = mulberry32(seed ^ 0x0A11CE);
    var c = size / 2;
    ctx.save();
    ctx.lineCap = 'butt';
    for (var i = 0; i < count; i++) {
      var r = (0.06 + rng() * 0.92) * c;
      var a0 = rng() * TAU;
      var span = 0.15 + rng() * 1.6;
      var light = rng() > 0.45;
      var a = 0.028 + rng() * (light ? 0.06 : 0.05);
      ctx.strokeStyle = light ? 'rgba(255,255,255,' + a.toFixed(3) + ')' : 'rgba(0,0,0,' + a.toFixed(3) + ')';
      ctx.lineWidth = 0.5 + rng() * 1.2;
      ctx.beginPath();
      ctx.arc(c, c, r, a0, a0 + span);
      ctx.stroke();
    }
    ctx.restore();
  }

  function createBrushedMetalTexture(opts) {
    opts = opts || {};
    var s = Math.max(64, Math.round(opts.size || 1024));
    var mode = opts.mode === 'radial' ? 'radial' : 'linear';
    var canvas = makeCanvas(s, s), ctx = ctx2d(canvas);
    if (mode === 'radial') {
      var seedR = 0xB2AD1A;
      paintBrushedRadial(ctx, s, seedR);
      addRadialBrushing(ctx, s, seedR, 70);
    } else {
      var seedL = 0x11EAA0;
      paintBrushedLinear(ctx, s, s, seedL);
      addLinearBrushing(ctx, s, s, seedL, 120);
      // 横向柔和的光泽带（金属各向异性高光暗示）
      var g = ctx.createLinearGradient(0, 0, s, 0);
      g.addColorStop(0.00, 'rgba(255,255,255,0.00)');
      g.addColorStop(0.22, 'rgba(255,255,255,0.09)');
      g.addColorStop(0.40, 'rgba(255,255,255,0.015)');
      g.addColorStop(0.62, 'rgba(255,255,255,0.085)');
      g.addColorStop(0.82, 'rgba(255,255,255,0.01)');
      g.addColorStop(1.00, 'rgba(0,0,0,0.10)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    }
    return canvas;
  }

  // ======================================================================
  // 3. 转盘顶面（同心拉丝 + 外圈两圈测速频闪点）
  // ======================================================================

  function createPlatterTopTexture(opts) {
    opts = opts || {};
    var s = Math.max(128, Math.round(opts.size || 1024));
    var canvas = makeCanvas(s, s), ctx = ctx2d(canvas);
    var C = s / 2, R = s / 2;
    var seed = 0x51AB1E;

    // 同心拉丝底
    paintBrushedRadial(ctx, s, seed, { base: 0.80 });
    addRadialBrushing(ctx, s, seed, 60);

    // 机加工同心细线
    var lines = [[0.862, 0.22, 1.6], [0.876, 0.15, 1.0], [0.978, 0.28, 2.0], [0.995, 0.38, 1.5]];
    ctx.save();
    for (var i = 0; i < lines.length; i++) {
      ctx.beginPath();
      ctx.arc(C, C, R * lines[i][0], 0, TAU);
      ctx.strokeStyle = 'rgba(30,22,14,' + lines[i][1] + ')';
      ctx.lineWidth = lines[i][2];
      ctx.stroke();
    }
    ctx.restore();

    // 外圈两圈频闪点：内圈 180 点、外圈 216 点，交替暖白 / 黄铜色
    // 位置说明：半径 0.905R 与 0.955R，位于 r ≤ 0.88R 的黑胶覆盖区之外。
    var warmWhite = '#fff0d2', warmWhite2 = '#ffedc6';
    var brass = '#d9a658', brass2 = '#cf9a4c';
    var rings = [
      { radius: 0.905, count: 180, dot: 0.0092, phase: 0 },
      { radius: 0.955, count: 216, dot: 0.0076, phase: 0.5 }
    ];
    ctx.save();
    for (var rI = 0; rI < rings.length; rI++) {
      var rg = rings[rI];
      var rad = R * rg.radius;
      var dotR = Math.max(1.2, R * rg.dot);
      for (var j = 0; j < rg.count; j++) {
        var a = ((j + rg.phase) / rg.count) * TAU;
        var x = C + Math.cos(a) * rad, y = C + Math.sin(a) * rad;
        var alt = (j % 2 === 0);
        var col = rI === 0 ? (alt ? warmWhite : brass) : (alt ? brass2 : warmWhite2);
        // 轻微投影，模拟油墨印入金属表面的层次
        ctx.beginPath();
        ctx.arc(x + 0.9, y + 0.9, dotR * 1.08, 0, TAU);
        ctx.fillStyle = 'rgba(28,20,12,0.45)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, dotR, 0, TAU);
        ctx.fillStyle = col;
        ctx.fill();
      }
    }
    ctx.restore();
    return canvas;
  }

  // ======================================================================
  // 4/5. 黑胶音槽法线贴图 & 粗糙度贴图
  // ======================================================================

  var GROOVE_LAYOUT = {
    labelR: 0.335,                       // 贴纸外缘半径（归一化）
    edgeR: 0.992,                        // 唱片外缘
    tracks: [                            // 5 个音轨区间 [起始 r, 结束 r]
      [0.346, 0.452],
      [0.470, 0.568],
      [0.586, 0.684],
      [0.702, 0.800],
      [0.818, 0.918]
    ]
  };

  /** 音轨包络：音轨内为 1，音轨间隔/导入区为 0，边界平滑过渡 */
  function grooveTrackEnv(r) {
    var L = GROOVE_LAYOUT;
    if (r < L.labelR || r > L.edgeR) return 0;
    var a = 0;
    for (var i = 0; i < L.tracks.length; i++) {
      var s = L.tracks[i][0], e = L.tracks[i][1];
      if (r > s - 0.007 && r < e + 0.007) {
        var t = clamp01(Math.min(r - (s - 0.007), (e + 0.007) - r) / 0.014);
        a = Math.max(a, t * t * (3 - 2 * t));
      }
    }
    return a;
  }

  function createGrooveNormalMap(opts) {
    opts = opts || {};
    var s = Math.max(128, Math.round(opts.size || 1024));
    var seed = 0x6A00FE;
    var canvas = makeCanvas(s, s), ctx = ctx2d(canvas);
    var img = ctx.createImageData(s, s), d = img.data;
    var half = s / 2;
    var L = GROOVE_LAYOUT;

    var LUT_N = 2048;
    var envLUT = new Float32Array(LUT_N);
    for (var e0 = 0; e0 < LUT_N; e0++) envLUT[e0] = grooveTrackEnv((e0 / (LUT_N - 1)) * 1.05);

    var F1 = TAU * 152;   // 主音槽：径向约 2.2px 一条的高频细环（以 1024 为基准）
    var F2 = TAU * 61;    // 次级粗细变化
    var F3 = TAU * 13;    // 缓慢径向起伏（wow）
    var STRENGTH = 0.46;

    for (var y = 0; y < s; y++) {
      var dy = (y + 0.5 - half) / half;
      for (var x = 0; x < s; x++) {
        var dx = (x + 0.5 - half) / half;
        var p = (y * s + x) * 4;
        var r = Math.sqrt(dx * dx + dy * dy);
        if (r < L.labelR || r >= L.edgeR) {
          d[p] = 128; d[p + 1] = 128; d[p + 2] = 255; d[p + 3] = 255;
          continue;
        }
        var env = envLUT[Math.min(LUT_N - 1, ((r / 1.05) * (LUT_N - 1)) | 0)];
        var u = (x + 0.5) / s, v = (y + 0.5) / s;

        // 不规则磨损：低频谱斑块
        var wn = fbmP(u * 3, v * 3, 3, 3, seed + 33, 2);
        var wear = smoothstep(0.54, 0.74, wn);

        // 振幅：音轨内 1.0；音轨间隔带 / 导入区保留 0.10 弱纹
        var baseAmp = Math.max(env, (r > 0.34 && r < 0.975) ? 0.10 : 0.0);
        var fade = smoothstep(L.labelR, L.labelR + 0.012, r) * (1 - smoothstep(L.edgeR - 0.014, L.edgeR, r));
        var amp = baseAmp * (1 - wear * 0.45) * fade;

        var wow = Math.sin(r * F3 + 1.3) * 1.1 + (wn - 0.5) * 0.8;
        var slope = (
          Math.cos(r * F1 + wow) * 0.92 +
          Math.cos(r * F2 - 0.6 + wow * 0.6) * 0.50 +
          Math.cos(r * F3 * 2.1 + 0.4) * 0.28
        ) * amp * STRENGTH;

        var radX = dx / r, radY = dy / r;
        // 切空间法线（图像 y 轴向下，转换为切线空间 y 向上）：(-dh/dx, +dh/dy_img, 1)
        var nx = -slope * radX;
        var ny = slope * radY;

        // 磨损斑块内叠加不规则微扰动
        if (wear > 0.001) {
          var m1 = valueNoiseP(u * 70, v * 70, 70, 70, seed + 55) - 0.5;
          var m2 = valueNoiseP(u * 70, v * 70, 70, 70, seed + 56) - 0.5;
          nx += m1 * 0.30 * wear;
          ny += m2 * 0.30 * wear;
        }

        var inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        nx *= inv; ny *= inv;
        var nz = inv;
        d[p] = (nx * 0.5 + 0.5) * 255;
        d[p + 1] = (ny * 0.5 + 0.5) * 255;
        d[p + 2] = (nz * 0.5 + 0.5) * 255;
        d[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // 少量细划痕 / 唱片套摩擦痕（制造不规则磨损的视觉记忆点）
    var rng = mulberry32(seed ^ 0x5C4A7C4);
    ctx.save();
    for (var i = 0; i < 9; i++) {
      var rr = (0.42 + rng() * 0.52) * half;
      var a0 = rng() * TAU;
      var span = 0.08 + rng() * 0.55;
      ctx.beginPath();
      ctx.arc(half, half, rr, a0, a0 + span);
      ctx.lineWidth = 0.8 + rng() * 1.1;
      var flip = rng() > 0.5;
      ctx.strokeStyle = flip
        ? 'rgba(255,150,250,' + (0.22 + rng() * 0.20).toFixed(3) + ')'
        : 'rgba(150,190,255,' + (0.20 + rng() * 0.20).toFixed(3) + ')';
      ctx.stroke();
    }
    for (var j = 0; j < 3; j++) {
      var ang = rng() * TAU, r0 = (0.45 + rng() * 0.35) * half;
      var x0 = half + Math.cos(ang) * r0, y0 = half + Math.sin(ang) * r0;
      var len = (0.08 + rng() * 0.12) * half;
      var da = rng() * TAU;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + Math.cos(da) * len, y0 + Math.sin(da) * len);
      ctx.lineWidth = 0.9 + rng() * 0.9;
      ctx.strokeStyle = 'rgba(200,170,255,0.30)';
      ctx.stroke();
    }
    ctx.restore();
    return canvas;
  }

  function createGrooveRoughnessMap(opts) {
    opts = opts || {};
    var s = Math.max(128, Math.round(opts.size || 1024));
    var seed = 0x60F5E5;
    var canvas = makeCanvas(s, s), ctx = ctx2d(canvas);
    var img = ctx.createImageData(s, s), d = img.data;
    var half = s / 2;
    var L = GROOVE_LAYOUT;

    var LUT_N = 1024;
    var envLUT = new Float32Array(LUT_N);
    for (var e0 = 0; e0 < LUT_N; e0++) envLUT[e0] = grooveTrackEnv((e0 / (LUT_N - 1)) * 1.05);

    var F1 = TAU * 152, F2 = TAU * 61;

    for (var y = 0; y < s; y++) {
      var dy = (y + 0.5 - half) / half;
      for (var x = 0; x < s; x++) {
        var dx = (x + 0.5 - half) / half;
        var p = (y * s + x) * 4;
        var r = Math.sqrt(dx * dx + dy * dy);
        var u = (x + 0.5) / s, v = (y + 0.5) / s;
        var rough;
        if (r < L.labelR || r >= L.edgeR) {
          rough = 0.58; // 中心贴纸区 / 唱片边缘（纸张与倒角区域更粗糙）
        } else {
          var env = envLUT[Math.min(LUT_N - 1, ((r / 1.05) * (LUT_N - 1)) | 0)];
          var wn = fbmP(u * 3, v * 3, 3, 3, seed + 33, 2);
          var wear = smoothstep(0.54, 0.74, wn);
          var blotch = valueNoiseP(u * 5, v * 5, 5, 5, seed + 11);
          // 基础半光泽 + 环纹造成的细微粗糙度变化
          rough = 0.34
            + 0.045 * Math.sin(r * F1 + Math.sin(r * F2) * 0.8)
            + (blotch - 0.5) * 0.07
            + wear * 0.17
            - (1 - env) * 0.055; // 曲目间的光滑间隔带更平整、更反光
          // 极少灰尘点
          var dust = valueNoiseP(u * 220, v * 220, 220, 220, seed + 41);
          var dm = smoothstep(0.90, 0.985, dust);
          rough = lerp(rough, 0.82, dm * 0.85);
        }
        rough = clamp01(rough);
        var g8 = Math.round(rough * 255);
        d[p] = g8; d[p + 1] = g8; d[p + 2] = g8; d[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // 再点缀约 30 个细小灰尘 / 绒屑点
    var rng = mulberry32(seed ^ 0xD057);
    ctx.save();
    for (var i = 0; i < 30; i++) {
      var a = rng() * TAU, rr = (0.35 + rng() * 0.62) * half;
      var px = half + Math.cos(a) * rr, py = half + Math.sin(a) * rr;
      var rad = 0.7 + rng() * 1.9;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, TAU);
      ctx.fillStyle = 'rgba(205,205,205,' + (0.45 + rng() * 0.35).toFixed(2) + ')';
      ctx.fill();
    }
    ctx.restore();
    return canvas;
  }

  // ======================================================================
  // 6. 复古纸质中央贴纸（classic / amber / cream）
  // ======================================================================

  function drawCenterHole(ctx, cx, cy, scale) {
    ctx.save();
    var r = 15 * (scale || 1);
    // 孔周围压痕阴影
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.48, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fill();
    var g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#2c231b');
    g.addColorStop(0.55, '#130e0a');
    g.addColorStop(1, '#050403');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  function addLabelAging(ctx, s, variant) {
    // 边缘做旧暗角
    var g = ctx.createRadialGradient(s / 2, s / 2, s * 0.30, s / 2, s / 2, s * 0.72);
    g.addColorStop(0, 'rgba(30,18,8,0)');
    g.addColorStop(0.75, 'rgba(30,18,8,0.08)');
    g.addColorStop(1, 'rgba(24,14,6,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);

    // 轻微大尺度做旧色斑
    var seedMix = variant === 'classic' ? 1 : variant === 'amber' ? 2 : 3;
    var rng = mulberry32(0xC0FFEE ^ seedMix);
    ctx.save();
    for (var i = 0; i < 14; i++) {
      var x = rng() * s, y = rng() * s, r = (0.06 + rng() * 0.16) * s;
      var dark = rng() > 0.4;
      var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, dark ? 'rgba(40,22,10,0.07)' : 'rgba(255,236,200,0.05)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 纸纹颗粒
    addPaperGrain(ctx, s, s, 0xA1B0 + seedMix * 97, 7, 3);
  }

  function createAlbumLabel(variant, opts) {
    opts = opts || {};
    var s = Math.max(128, Math.round(opts.size || 1024));
    var v = variant === 'amber' || variant === 'cream' ? variant : 'classic';
    var canvas = makeCanvas(s, s), ctx = ctx2d(canvas);
    var k = s / 1024;
    var C = 512, RR = 512;

    ctx.save();
    ctx.scale(k, k);

    if (v === 'classic') {
      // ---------- classic：奶油纸 + 海军蓝 / 焦糖橙太阳纹 ----------
      var bg = ctx.createRadialGradient(C, C, 80, C, C, RR * 1.02);
      bg.addColorStop(0, '#f7edd6');
      bg.addColorStop(0.62, '#efe0c0');
      bg.addColorStop(1, '#dfc9a0');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1024, 1024);

      var navy = '#1f3556', navyDeep = '#16263f', caramel = '#c96f2c', caramelDeep = '#a8571f', cream = '#f4e8cf';

      // 外圈边饰
      ring(ctx, C, C, 482, 6, navy);
      ring(ctx, C, C, 468, 2, navy);
      ring(ctx, C, C, 458, 3.5, caramel);

      // 顶部弧形文字
      drawArcText(ctx, 'AURELIA RECORDING CO. · HIGH FIDELITY', C, C, 420, -Math.PI / 2, {
        font: '600 27px ' + SERIF, fill: navy, spacing: 6
      });

      // 太阳纹环：40 道海军蓝 / 焦糖橙交替射线（外径 334）
      var rays = 40;
      for (var i = 0; i < rays; i++) {
        var a0 = (i / rays) * TAU, a1 = ((i + 0.5) / rays) * TAU;
        ctx.beginPath();
        ctx.moveTo(C, C);
        ctx.arc(C, C, 334, a0, a1);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? navy : caramel;
        ctx.fill();
      }
      ring(ctx, C, C, 338, 3, navy);
      ring(ctx, C, C, 346, 1.5, caramel);

      // 内圆（奶油底）
      ctx.beginPath();
      ctx.arc(C, C, 204, 0, TAU);
      var inner = ctx.createRadialGradient(C, C - 40, 20, C, C, 204);
      inner.addColorStop(0, '#fcf5e3');
      inner.addColorStop(1, '#f0e2c5');
      ctx.fillStyle = inner;
      ctx.fill();
      ring(ctx, C, C, 204, 5, navy);
      ring(ctx, C, C, 192, 1.5, caramel);

      // 标题（位于中心孔上方）
      drawSpacedText(ctx, 'AURELIA', C, 456, { font: '700 62px ' + SERIF, fill: navy, spacing: 8 });
      // 孔两侧的小菱形
      diamond(ctx, C - 60, 512, 6.5, caramelDeep);
      diamond(ctx, C + 60, 512, 6.5, caramelDeep);
      // 孔下文字
      drawSpacedText(ctx, 'HIGH FIDELITY', C, 592, { font: '600 27px ' + SERIF, fill: navy, spacing: 9 });
      drawSpacedText(ctx, 'LONG PLAYING · MICROGROOVE', C, 628, { font: '400 14px ' + MONO, fill: caramelDeep, spacing: 2.5 });

      // 底部信息：SIDE A / 33⅓ RPM（弧）/ STEREO
      drawSpacedText(ctx, 'SIDE A', 252, 806, { font: '700 30px ' + SERIF, fill: navy, spacing: 4 });
      drawSpacedText(ctx, 'STEREO', 772, 806, { font: '700 28px ' + SERIF, fill: navy, spacing: 5 });
      drawArcText(ctx, '33⅓ RPM', C, C, 400, Math.PI / 2, {
        font: '700 30px ' + MONO, fill: navyDeep, spacing: 5, inside: true
      });
      diamond(ctx, C, 836, 8, caramelDeep);

      // 底部两角的小装饰点
      diamond(ctx, 200, 892, 5, caramelDeep);
      diamond(ctx, 824, 892, 5, caramelDeep);

      drawCenterHole(ctx, C, C, 1);
    } else if (v === 'amber') {
      // ---------- amber：墨绿 + 黄铜金 Art Deco 扇形 ----------
      var bg2 = ctx.createRadialGradient(C, C - 90, 120, C, C, RR * 1.05);
      bg2.addColorStop(0, '#1f4e3d');
      bg2.addColorStop(0.55, '#153c30');
      bg2.addColorStop(1, '#0b241d');
      ctx.fillStyle = bg2;
      ctx.fillRect(0, 0, 1024, 1024);

      var gold = '#d2ac60', goldHi = '#eccf8f', goldDeep = '#a9853f';

      // 金线边框
      ring(ctx, C, C, 483, 4.5, gold);
      ring(ctx, C, C, 471, 1.5, goldDeep);
      ring(ctx, C, C, 452, 2.5, gold);

      // Art Deco 扇形：以 (C, 716) 为原点向上半圆展开
      var ox = C, oy = 716, fanR = 398;
      ctx.save();
      ctx.beginPath();
      ctx.arc(C, C, 446, 0, TAU);
      ctx.clip();
      var nRays = 32;
      for (var rI = 0; rI < nRays; rI++) {
        var ra0 = Math.PI + (rI / nRays) * Math.PI + 0.016;
        var ra1 = Math.PI + ((rI + 0.42) / nRays) * Math.PI - 0.016;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.arc(ox, oy, fanR, ra0, ra1);
        ctx.closePath();
        ctx.fillStyle = rI % 2 === 0 ? gold : goldDeep;
        ctx.globalAlpha = 0.92;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 金色同心弧
      var arcRs = [128, 196, 264, 332, fanR];
      for (var aI = 0; aI < arcRs.length; aI++) {
        ctx.beginPath();
        ctx.arc(ox, oy, arcRs[aI], Math.PI, TAU);
        ctx.strokeStyle = goldHi;
        ctx.lineWidth = arcRs[aI] === fanR ? 3 : 1.8;
        ctx.stroke();
      }
      // 原点处的小半日轮
      ctx.beginPath();
      ctx.arc(ox, oy, 52, Math.PI, TAU);
      ctx.closePath();
      ctx.fillStyle = goldHi;
      ctx.fill();
      ctx.restore();

      // 中央墨绿铭牌带（标题 + 中心孔 + 副标题）
      var bx = 148, by = 378, bw = 728, bh = 212, br = 14;
      roundRect(ctx, bx, by, bw, bh, br);
      ctx.fillStyle = 'rgba(8,30,24,0.93)';
      ctx.fill();
      roundRect(ctx, bx, by, bw, bh, br);
      ctx.strokeStyle = gold;
      ctx.lineWidth = 3;
      ctx.stroke();
      roundRect(ctx, bx + 10, by + 10, bw - 20, bh - 20, 8);
      ctx.strokeStyle = goldDeep;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      drawSpacedText(ctx, 'AURELIA', C, 470, { font: '700 90px ' + SERIF, fill: goldHi, spacing: 18 });
      drawSpacedText(ctx, 'ATELIER 33 · HIGH FIDELITY', C, 562, { font: '600 20px ' + MONO, fill: gold, spacing: 5 });
      diamond(ctx, 192, 512, 8, gold);
      diamond(ctx, 832, 512, 8, gold);

      // 顶部弧形小字
      drawArcText(ctx, 'AURELIA RECORDING LABORATORIES', C, C, 438, -Math.PI / 2, {
        font: '600 23px ' + MONO, fill: gold, spacing: 6
      });

      // 底部信息
      drawSpacedText(ctx, 'SIDE A · 33⅓ RPM · STEREO', C, 842, { font: '600 27px ' + MONO, fill: goldHi, spacing: 4.5 });
      diamond(ctx, 222, 834, 6, gold);
      diamond(ctx, 802, 834, 6, gold);

      // 中心孔外圈金环
      ring(ctx, C, C, 19.5, 2.5, gold);
      drawCenterHole(ctx, C, C, 1);
    } else {
      // ---------- cream：酒红 + 奶油色中世纪几何花纹 ----------
      var bg3 = ctx.createRadialGradient(C, C, 90, C, C, RR * 1.02);
      bg3.addColorStop(0, '#77232f');
      bg3.addColorStop(0.6, '#621a26');
      bg3.addColorStop(1, '#45111a');
      ctx.fillStyle = bg3;
      ctx.fillRect(0, 0, 1024, 1024);

      var cream2 = '#f1e3c4', creamDim = '#dcc79e';

      ring(ctx, C, C, 484, 5, cream2);
      ring(ctx, C, C, 472, 1.5, cream2);
      ring(ctx, C, C, 462, 2.5, cream2);
      ring(ctx, C, C, 366, 2, cream2);
      ring(ctx, C, C, 356, 1, creamDim);

      // 外环中世纪菱形 / 圆点纹样带（r 374..456）
      var nMotif = 40;
      for (var m = 0; m < nMotif; m++) {
        var ma = ((m + 0.5) / nMotif) * TAU;
        var mx = C + Math.cos(ma) * 416, my = C + Math.sin(ma) * 416;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ma);
        var dh = 31, dw = 17;
        ctx.beginPath();
        ctx.moveTo(dh, 0);
        ctx.lineTo(0, dw);
        ctx.lineTo(-dh, 0);
        ctx.lineTo(0, -dw);
        ctx.closePath();
        if (m % 2 === 0) {
          ctx.fillStyle = cream2;
          ctx.fill();
        } else {
          ctx.strokeStyle = cream2;
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, 6, 0, TAU);
          ctx.fillStyle = cream2;
          ctx.fill();
        }
        ctx.restore();
        // 菱形之间的小圆点
        var da = (m / nMotif) * TAU;
        ctx.beginPath();
        ctx.arc(C + Math.cos(da) * 416, C + Math.sin(da) * 416, 5, 0, TAU);
        ctx.fillStyle = creamDim;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(C + Math.cos(da) * 447, C + Math.sin(da) * 447, 3.2, 0, TAU);
        ctx.fillStyle = creamDim;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(C + Math.cos(da) * 385, C + Math.sin(da) * 385, 3.2, 0, TAU);
        ctx.fillStyle = creamDim;
        ctx.fill();
      }

      // 内场：低透明放射细线（中世纪玫瑰花窗感）
      ctx.save();
      ctx.beginPath();
      ctx.arc(C, C, 354, 0, TAU);
      ctx.clip();
      ctx.strokeStyle = 'rgba(241,227,196,0.26)';
      ctx.lineWidth = 1.5;
      for (var rl = 0; rl < 24; rl++) {
        var la = ((rl + 0.5) / 24) * TAU;
        ctx.beginPath();
        ctx.moveTo(C + Math.cos(la) * 110, C + Math.sin(la) * 110);
        ctx.lineTo(C + Math.cos(la) * 354, C + Math.sin(la) * 354);
        ctx.stroke();
      }
      ctx.restore();
      ring(ctx, C, C, 258, 1.5, 'rgba(241,227,196,0.45)');
      ring(ctx, C, C, 118, 1.5, 'rgba(241,227,196,0.5)');

      // 顶部小弧文
      drawArcText(ctx, 'AURELIA RECORDS · EST. 1933', C, C, 296, -Math.PI / 2, {
        font: '600 25px ' + SERIF, fill: creamDim, spacing: 6
      });

      // 标题 + 孔 + 底部信息
      drawSpacedText(ctx, 'AURELIA', C, 452, { font: '700 86px ' + SERIF, fill: cream2, spacing: 10 });
      diamond(ctx, C - 66, 512, 6.5, creamDim);
      diamond(ctx, C + 66, 512, 6.5, creamDim);
      drawSpacedText(ctx, 'SIDE A · 33⅓ RPM · STEREO', C, 588, { font: '700 30px ' + MONO, fill: cream2, spacing: 6 });
      drawSpacedText(ctx, 'HIGH FIDELITY · LONG PLAYING', C, 634, { font: '600 19px ' + SERIF, fill: creamDim, spacing: 7 });

      drawCenterHole(ctx, C, C, 1);
    }

    ctx.restore();

    addLabelAging(ctx, s, v);
    return canvas;
  }

  // ======================================================================
  // 7. 机身黄铜铭牌（1024×180）
  // ======================================================================

  function createBrandPlate(opts) {
    opts = opts || {};
    var W = Math.max(64, Math.round(opts.width || 1024));
    var H = Math.max(32, Math.round(opts.height || 180));
    var canvas = makeCanvas(W, H), ctx = ctx2d(canvas);
    var seed = 0xB4A55;

    // —— 横向拉丝黄铜底 ——
    var img = ctx.createImageData(W, H), d = img.data;
    var fY = Math.max(16, Math.round(H / 2));
    for (var y = 0; y < H; y++) {
      var v = (y + 0.5) / H;
      var sLong = noise1P(v * 20, 20, seed);
      var sMid = noise1P(v * 110, 110, seed + 1);
      var sFine = noise1P(v * fY, fY, seed + 2);
      // 垂直光泽：中上部高光带 + 底部压暗 + 顶边倒角
      var sheen = 0.60
        + 0.30 * Math.exp(-Math.pow((v - 0.34) / 0.34, 2))
        - 0.22 * smoothstep(0.62, 1.0, v)
        - 0.18 * (1 - smoothstep(0.0, 0.10, v));
      var row = sheen + (sLong - 0.5) * 0.08 + (sMid - 0.5) * 0.09 + (sFine - 0.5) * 0.08;
      for (var x = 0; x < W; x++) {
        var u = (x + 0.5) / W;
        var along = valueNoiseP(u * 3, v * 24, 3, 24, seed + 3);
        var b = row + (along - 0.5) * 0.10 + (hash2(x, y, seed + 5) - 0.5) * 0.03;
        b = b < 0 ? 0 : b > 1.35 ? 1.35 : b;
        var p = (y * W + x) * 4;
        d[p] = Math.min(255, b * 226);
        d[p + 1] = Math.min(255, b * 188);
        d[p + 2] = Math.min(255, b * 118);
        d[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // —— 横向拉丝细痕 ——
    var rng = mulberry32(0xB4A55 ^ 0x5C7A7C);
    ctx.save();
    for (var i = 0; i < 70; i++) {
      var sy = rng() * H, sx0 = rng() * W * 0.7, slen = (0.1 + rng() * 0.3) * W;
      ctx.strokeStyle = rng() > 0.5
        ? 'rgba(255,240,200,' + (0.04 + rng() * 0.07).toFixed(3) + ')'
        : 'rgba(60,38,14,' + (0.04 + rng() * 0.07).toFixed(3) + ')';
      ctx.lineWidth = 0.5 + rng() * 0.9;
      ctx.beginPath();
      ctx.moveTo(sx0, sy);
      ctx.lineTo(Math.min(W, sx0 + slen), sy);
      ctx.stroke();
    }
    ctx.restore();

    // —— 以下以 1024×180 设计坐标绘制，等比缩放居中 ——
    var k = Math.min(W / 1024, H / 180);
    ctx.save();
    ctx.translate((W - 1024 * k) / 2, (H - 180 * k) / 2);
    ctx.scale(k, k);

    // 内嵌雕刻边框
    roundRect(ctx, 14, 13, 996, 154, 12);
    ctx.strokeStyle = 'rgba(62,40,16,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    roundRect(ctx, 15.5, 14.6, 993, 151, 12);
    ctx.strokeStyle = 'rgba(255,238,196,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // 四角铆钉
    var rv = 8.5;
    var rivets = [[36, 34], [1024 - 36, 34], [36, 180 - 34], [1024 - 36, 180 - 34]];
    for (var rvI = 0; rvI < rivets.length; rvI++) {
      var rx = rivets[rvI][0], ry = rivets[rvI][1];
      var g = ctx.createRadialGradient(rx - rv * 0.35, ry - rv * 0.35, rv * 0.1, rx, ry, rv);
      g.addColorStop(0, '#f2d698');
      g.addColorStop(0.55, '#b98d4a');
      g.addColorStop(1, '#6c4a1e');
      ctx.beginPath();
      ctx.arc(rx, ry, rv, 0, TAU);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = 'rgba(50,30,10,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rx - rv * 0.55, ry);
      ctx.lineTo(rx + rv * 0.55, ry);
      ctx.strokeStyle = 'rgba(60,36,12,0.75)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 雕刻文字：右下亮边 + 深色字槽
    function engrave(text, x, y, font, spacing) {
      drawSpacedText(ctx, text, x + 1.3, y + 1.5, { font: font, fill: 'rgba(255,238,196,0.42)', spacing: spacing });
      drawSpacedText(ctx, text, x, y, { font: font, fill: 'rgba(56,34,12,0.86)', spacing: spacing });
    }

    engrave('AURELIA', 512, 88, '700 72px ' + SERIF, 18);

    // 分隔线 + 菱形
    ctx.strokeStyle = 'rgba(60,38,14,0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(512 - 250, 114);
    ctx.lineTo(512 - 18, 114);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(512 + 18, 114);
    ctx.lineTo(512 + 250, 114);
    ctx.stroke();
    diamond(ctx, 512, 114, 6.5, 'rgba(60,38,14,0.72)');

    engrave('ATELIER 33 · HIGH FIDELITY', 512, 147, '600 24px ' + MONO, 9);

    ctx.restore();
    return canvas;
  }

  // ======================================================================
  // 8. 透明底控制标签
  // ======================================================================

  function createControlLabel(text, opts) {
    opts = opts || {};
    var W = Math.max(8, Math.round(opts.width || 512));
    var H = Math.max(8, Math.round(opts.height || 128));
    var color = opts.color || '#e8c997';
    var align = opts.align === 'left' || opts.align === 'right' ? opts.align : 'center';
    var canvas = makeCanvas(W, H), ctx = ctx2d(canvas);
    ctx.clearRect(0, 0, W, H);

    var raw = String(text == null ? '' : text);
    var lines = raw.split('\n');
    var fontFamily = SERIF;
    var spacingRatio = 0.16;
    var maxW = W * 0.92;

    function layoutAt(fs) {
      ctx.font = '600 ' + fs + 'px ' + fontFamily;
      var spacing = fs * spacingRatio;
      var widest = 0;
      var rows = lines.map(function (line) {
        var chars = Array.from(line);
        var widths = chars.map(function (ch) { return ctx.measureText(ch).width; });
        var w = widths.reduce(function (a, b) { return a + b; }, 0) + spacing * Math.max(0, chars.length - 1);
        if (w > widest) widest = w;
        return { chars: chars, widths: widths, spacing: spacing, width: w };
      });
      return { rows: rows, widest: widest };
    }

    // 自动收缩字号以适配画布
    var fs = Math.max(10, Math.floor(H * (lines.length > 1 ? 0.46 : 0.52)));
    var lay = layoutAt(fs);
    while (fs > 8 && (lay.widest > maxW || fs * 1.25 * lines.length > H * 0.94)) {
      fs -= 1;
      lay = layoutAt(fs);
    }

    ctx.font = '600 ' + fs + 'px ' + fontFamily;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = Math.max(2, fs * 0.10);
    ctx.shadowOffsetY = Math.max(1, fs * 0.04);

    var lineH = fs * 1.25;
    var startY = H / 2 - ((lines.length - 1) * lineH) / 2;
    for (var li = 0; li < lay.rows.length; li++) {
      var row = lay.rows[li];
      var x;
      if (align === 'left') x = W * 0.04;
      else if (align === 'right') x = W * 0.96 - row.width;
      else x = (W - row.width) / 2;
      var y = startY + li * lineH;
      for (var i = 0; i < row.chars.length; i++) {
        var cw = row.widths[i];
        ctx.fillText(row.chars[i], x + cw / 2, y);
        x += cw + row.spacing;
      }
    }
    return canvas;
  }

  // ======================================================================
  // 9. 场景背景（1600×900）
  // ======================================================================

  function createBackgroundTexture(opts) {
    opts = opts || {};
    var W = Math.max(64, Math.round(opts.width || 1600));
    var H = Math.max(64, Math.round(opts.height || 900));
    var canvas = makeCanvas(W, H), ctx = ctx2d(canvas);

    // 深咖啡底
    ctx.fillStyle = '#0d0806';
    ctx.fillRect(0, 0, W, H);

    // 主径向柔光：暖琥珀 → 深咖啡
    ctx.save();
    ctx.translate(W * 0.5, H * 0.44);
    ctx.scale(1.25, 1.0);
    var R = Math.max(W, H) * 0.62;
    var main = ctx.createRadialGradient(0, 0, R * 0.04, 0, 0, R);
    main.addColorStop(0.00, 'rgba(176,112,58,0.98)');
    main.addColorStop(0.18, 'rgba(142,86,42,0.92)');
    main.addColorStop(0.42, 'rgba(84,48,24,0.86)');
    main.addColorStop(0.68, 'rgba(38,21,12,0.92)');
    main.addColorStop(0.88, 'rgba(15,9,6,1)');
    main.addColorStop(1.00, 'rgba(10,6,4,1)');
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill();
    ctx.restore();

    // 右上暖色台灯光晕
    var lamp = ctx.createRadialGradient(W * 0.74, H * 0.10, 0, W * 0.74, H * 0.10, Math.max(W, H) * 0.45);
    lamp.addColorStop(0, 'rgba(255,190,110,0.42)');
    lamp.addColorStop(0.35, 'rgba(230,140,70,0.16)');
    lamp.addColorStop(1, 'rgba(120,60,25,0)');
    ctx.fillStyle = lamp;
    ctx.fillRect(0, 0, W, H);

    // 底部桌面压暗
    var floor = ctx.createLinearGradient(0, H * 0.62, 0, H);
    floor.addColorStop(0, 'rgba(6,4,3,0)');
    floor.addColorStop(1, 'rgba(4,2,2,0.62)');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 0, W, H);

    // 柔和散景光斑
    var rng = mulberry32(0xBAACB0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (var i = 0; i < 26; i++) {
      var bx = W * (0.12 + rng() * 0.76), by = H * (0.08 + rng() * 0.5);
      var br = (8 + rng() * 34) * (W / 1600);
      var a = 0.035 + rng() * 0.055;
      var g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
      g.addColorStop(0, 'rgba(255,190,120,' + a.toFixed(3) + ')');
      g.addColorStop(0.7, 'rgba(255,160,90,' + (a * 0.35).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,150,80,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // 暗角
    var vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.28, W / 2, H / 2, Math.hypot(W, H) * 0.62);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(0.7, 'rgba(0,0,0,0.26)');
    vig.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);

    // 细颗粒
    addPaperGrain(ctx, W, H, 0xB6A11, 5, 2.5);
    return canvas;
  }

  // ======================================================================
  // 10. 复古唱片封套（768×768，variant 0|1|2）
  // ======================================================================

  function drawSleeveFrame(ctx, S, color, lw) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lw || 2;
    ctx.strokeRect(26, 26, S - 52, S - 52);
    ctx.lineWidth = (lw || 2) * 0.5;
    ctx.strokeRect(33, 33, S - 66, S - 66);
    ctx.restore();
  }

  function ageSleeve(ctx, S, seed) {
    // 做旧色斑
    var rng = mulberry32(seed ^ 0x5EED);
    ctx.save();
    for (var i = 0; i < 22; i++) {
      var x = rng() * S, y = rng() * S, r = (0.05 + rng() * 0.18) * S;
      var dark = rng() > 0.42;
      var g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, dark ? 'rgba(30,16,8,0.09)' : 'rgba(255,240,210,0.06)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    // 四边磨损压暗
    var edges = [
      [0, 0, S, 0, 0, 0, 0, 46],
      [0, S, S, S, 0, S - 46, 0, S],
      [0, 0, 0, S, 0, 0, 46, 0],
      [S, 0, S, S, S - 46, 0, S, 0]
    ];
    for (var e = 0; e < edges.length; e++) {
      var ed = edges[e];
      var gr = ctx.createLinearGradient(ed[0], ed[1], ed[4], ed[5]);
      gr.addColorStop(0, 'rgba(20,10,5,0.34)');
      gr.addColorStop(1, 'rgba(20,10,5,0)');
      // 线性渐变只在对应边界附近生效，直接铺满画布即可
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, S, S);
    }
    // 四角磨损发白
    var corners = [[0, 0], [S, 0], [0, S], [S, S]];
    for (var c = 0; c < corners.length; c++) {
      var cg = ctx.createRadialGradient(corners[c][0], corners[c][1], 0, corners[c][0], corners[c][1], 74);
      cg.addColorStop(0, 'rgba(240,225,200,0.22)');
      cg.addColorStop(0.5, 'rgba(220,200,170,0.08)');
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = cg;
      ctx.fillRect(0, 0, S, S);
    }
    // 唱片压痕（圆形浅槽）
    ctx.strokeStyle = 'rgba(0,0,0,0.14)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S * 0.295, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,215,0.10)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S * 0.295 + 2.5, 0, TAU);
    ctx.stroke();
    // 左侧折痕
    var fold = ctx.createLinearGradient(30, 0, 46, 0);
    fold.addColorStop(0, 'rgba(0,0,0,0)');
    fold.addColorStop(0.5, 'rgba(255,240,215,0.14)');
    fold.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = fold;
    ctx.fillRect(30, 0, 16, S);
    ctx.restore();
    // 纸纹颗粒
    addPaperGrain(ctx, S, S, seed ^ 0x9A9A, 9, 3.5);
  }

  function createSleeveArt(variant) {
    var S = 768;
    var v = variant === 1 || variant === 2 ? variant : 0;
    var canvas = makeCanvas(S, S), ctx = ctx2d(canvas);

    if (v === 0) {
      // ---------- Vol.01 Midnight Blue ----------
      var bg = ctx.createLinearGradient(0, 0, S * 0.4, S);
      bg.addColorStop(0, '#173447');
      bg.addColorStop(0.55, '#102432');
      bg.addColorStop(1, '#0a1620');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, S, S);
      // 右上柔光
      var glow = ctx.createRadialGradient(560, 190, 10, 560, 190, 330);
      glow.addColorStop(0, 'rgba(64,120,146,0.55)');
      glow.addColorStop(1, 'rgba(20,50,70,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, S, S);

      var cream = '#e9d9b8', rust = '#c9622c', blue = '#6f95a8', mustard = '#d3a24a';

      // 左上雨滴（竖向胶囊）
      var rng = mulberry32(0x1001);
      for (var i = 0; i < 9; i++) {
        var dx = 70 + i * 22 + (rng() - 0.5) * 6;
        var dy = 110 + rng() * 130;
        var dh = 26 + rng() * 34;
        ctx.fillStyle = i % 3 === 0 ? rust : (i % 3 === 1 ? cream : blue);
        roundRect(ctx, dx, dy, 7, dh, 3.5);
        ctx.fill();
      }

      // 同心弧（彩虹式四分之一圆弧，原点在左下）
      var ox = 86, oy = 600;
      var arcDefs = [
        [350, mustard], [280, blue], [210, cream], [140, rust]
      ];
      for (var a = 0; a < arcDefs.length; a++) {
        ctx.beginPath();
        ctx.arc(ox, oy, arcDefs[a][0], -1.48, -0.10);
        ctx.strokeStyle = arcDefs[a][1];
        ctx.lineWidth = 30;
        ctx.lineCap = 'butt';
        ctx.stroke();
      }

      // 五线谱 + 音符点
      for (var l = 0; l < 5; l++) {
        var ly = 318 + l * 22;
        ctx.strokeStyle = 'rgba(233,217,184,0.38)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(246, ly);
        ctx.lineTo(712, ly);
        ctx.stroke();
      }
      var notePos = [[330, 362, rust], [416, 340, cream], [508, 384, mustard], [596, 362, rust], [668, 340, cream]];
      for (var n = 0; n < notePos.length; n++) {
        ctx.beginPath();
        ctx.ellipse(notePos[n][0], notePos[n][1], 11, 8, -0.35, 0, TAU);
        ctx.fillStyle = notePos[n][2];
        ctx.fill();
      }

      // 奶油色月亮（右侧大圆）
      ctx.beginPath();
      ctx.arc(560, 218, 112, 0, TAU);
      ctx.fillStyle = cream;
      ctx.fill();
      // 月面弧形切口（形成月牙感）
      ctx.beginPath();
      ctx.arc(596, 190, 96, 0, TAU);
      ctx.fillStyle = '#15303f';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(560, 218, 112, 0, TAU);
      ctx.strokeStyle = 'rgba(233,217,184,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // 底部信息区
      ctx.fillStyle = cream;
      ctx.fillRect(54, 616, 660, 3);
      drawSpacedText(ctx, 'AURELIA SESSIONS', 56, 62, { font: '600 16px ' + MONO, fill: cream, spacing: 4, align: 'left' });
      drawSpacedText(ctx, 'VOL. 01', 712, 62, { font: '600 16px ' + MONO, fill: mustard, spacing: 4, align: 'right' });
      drawSpacedText(ctx, 'MIDNIGHT BLUE', 54, 682, { font: '700 62px ' + SERIF, fill: cream, spacing: 3, align: 'left' });
      drawSpacedText(ctx, 'THE AURELIA QUARTET', 56, 720, { font: '600 17px ' + MONO, fill: blue, spacing: 5, align: 'left' });
      drawSpacedText(ctx, 'STEREO · AL-3301', 712, 720, { font: '600 14px ' + MONO, fill: cream, spacing: 2, align: 'right' });

      drawSleeveFrame(ctx, S, 'rgba(233,217,184,0.75)', 2.5);
      ageSleeve(ctx, S, 0x1001);
    } else if (v === 1) {
      // ---------- Vol.02 Golden Hour ----------
      var bg2 = ctx.createLinearGradient(0, 0, S * 0.3, S);
      bg2.addColorStop(0, '#e3aa42');
      bg2.addColorStop(0.6, '#d39234');
      bg2.addColorStop(1, '#bd7828');
      ctx.fillStyle = bg2;
      ctx.fillRect(0, 0, S, S);
      var glow2 = ctx.createRadialGradient(170, 150, 10, 170, 150, 420);
      glow2.addColorStop(0, 'rgba(248,208,120,0.65)');
      glow2.addColorStop(1, 'rgba(220,160,60,0)');
      ctx.fillStyle = glow2;
      ctx.fillRect(0, 0, S, S);

      var espresso = '#2a1a12', cream2 = '#f3e3c2', rust2 = '#b84e22', olive = '#6f6a3a';

      // 大落日圆盘 + 横向条纹切口
      ctx.save();
      ctx.beginPath();
      ctx.arc(302, 300, 168, 0, TAU);
      ctx.clip();
      ctx.fillStyle = rust2;
      ctx.fillRect(100, 100, 420, 420);
      for (var sIdx = 0; sIdx < 7; sIdx++) {
        var sy = 246 + sIdx * 40;
        var sh = 8 + sIdx * 2.6;
        ctx.fillStyle = '#e3aa42';
        ctx.fillRect(100, sy, 420, sh);
      }
      ctx.restore();

      // 放射光线
      ctx.save();
      ctx.strokeStyle = 'rgba(243,227,194,0.65)';
      ctx.lineWidth = 5;
      var rayDefs = [[-0.95, 420], [-0.62, 470], [-0.28, 500]];
      for (var r = 0; r < rayDefs.length; r++) {
        ctx.beginPath();
        ctx.moveTo(302 + Math.cos(rayDefs[r][0]) * 190, 300 + Math.sin(rayDefs[r][0]) * 190);
        ctx.lineTo(302 + Math.cos(rayDefs[r][0]) * rayDefs[r][1], 300 + Math.sin(rayDefs[r][0]) * rayDefs[r][1]);
        ctx.stroke();
      }
      ctx.restore();

      // 右上小圆装饰
      ctx.beginPath();
      ctx.arc(612, 190, 56, 0, TAU);
      ctx.fillStyle = espresso;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(612, 190, 82, 0, TAU);
      ctx.strokeStyle = 'rgba(243,227,194,0.7)';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(646, 148, 18, 0, TAU);
      ctx.fillStyle = olive;
      ctx.fill();

      // 天际线 / 均衡器剪影
      var bars = [96, 150, 74, 180, 118, 205, 90, 160, 132, 190, 80, 140, 104];
      var bX = 58;
      for (var b = 0; b < bars.length; b++) {
        var bw = 34, gap = 15;
        ctx.fillStyle = espresso;
        ctx.fillRect(bX, 566 - bars[b], bw, bars[b] + 10);
        bX += bw + gap;
      }

      // 页脚深色信息带
      ctx.fillStyle = espresso;
      ctx.fillRect(0, 610, S, S - 610);
      ctx.fillStyle = cream2;
      ctx.fillRect(54, 610, 660, 0);
      drawSpacedText(ctx, 'AURELIA SESSIONS', 56, 62, { font: '600 16px ' + MONO, fill: espresso, spacing: 4, align: 'left' });
      drawSpacedText(ctx, 'VOL. 02', 712, 62, { font: '600 16px ' + MONO, fill: espresso, spacing: 4, align: 'right' });
      drawSpacedText(ctx, 'GOLDEN HOUR', 54, 678, { font: '700 60px ' + SERIF, fill: cream2, spacing: 3, align: 'left' });
      drawSpacedText(ctx, 'AURELIA QUARTET · LIVE AT DUSK', 56, 718, { font: '600 16px ' + MONO, fill: '#d3a24a', spacing: 4, align: 'left' });
      drawSpacedText(ctx, 'STEREO · AL-3302', 712, 718, { font: '600 14px ' + MONO, fill: cream2, spacing: 2, align: 'right' });

      drawSleeveFrame(ctx, S, 'rgba(42,26,18,0.85)', 2.5);
      ageSleeve(ctx, S, 0x2002);
    } else {
      // ---------- Vol.03 Rainy Café ----------
      var bg3 = ctx.createLinearGradient(0, 0, S * 0.5, S);
      bg3.addColorStop(0, '#31201a');
      bg3.addColorStop(0.55, '#241610');
      bg3.addColorStop(1, '#170e0a');
      ctx.fillStyle = bg3;
      ctx.fillRect(0, 0, S, S);
      var glow3 = ctx.createRadialGradient(340, 290, 20, 340, 290, 360);
      glow3.addColorStop(0, 'rgba(110,68,42,0.55)');
      glow3.addColorStop(1, 'rgba(50,30,18,0)');
      ctx.fillStyle = glow3;
      ctx.fillRect(0, 0, S, S);

      var cream3 = '#ead9b8', rose = '#c8826b', rain = '#7c9aa8', mustard3 = '#d3a14a';

      // 顶部玫瑰圆 + 小黄圆
      ctx.beginPath();
      ctx.arc(606, 172, 72, 0, TAU);
      ctx.fillStyle = rose;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(150, 128, 30, 0, TAU);
      ctx.fillStyle = mustard3;
      ctx.fill();

      // 竖向雨丝
      var rng2 = mulberry32(0x3003);
      for (var q = 0; q < 54; q++) {
        var rx = 40 + rng2() * (S - 80);
        var ry = 96 + rng2() * 470;
        var rl = 26 + rng2() * 76;
        ctx.strokeStyle = 'rgba(124,154,168,' + (0.28 + rng2() * 0.45).toFixed(2) + ')';
        ctx.lineWidth = 2 + rng2() * 2.2;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 3, ry + rl);
        ctx.stroke();
      }

      // 咖啡杯：同心圆环 + 杯把
      var ccx = 360, ccy = 318;
      ctx.beginPath();
      ctx.arc(ccx, ccy, 228, 0, TAU);
      ctx.strokeStyle = 'rgba(234,217,184,0.45)';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ccx, ccy, 150, 0, TAU);
      ctx.strokeStyle = cream3;
      ctx.lineWidth = 26;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ccx, ccy, 110, 0, TAU);
      ctx.strokeStyle = 'rgba(234,217,184,0.6)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ccx, ccy, 64, 0, TAU);
      ctx.strokeStyle = rose;
      ctx.lineWidth = 8;
      ctx.stroke();
      // 杯把
      ctx.beginPath();
      ctx.arc(ccx + 168, ccy, 52, -1.25, 1.25);
      ctx.strokeStyle = cream3;
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.stroke();

      // 蒸汽（三条波浪线）
      ctx.save();
      ctx.strokeStyle = 'rgba(234,217,184,0.55)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      var steams = [286, 352, 418];
      for (var st = 0; st < steams.length; st++) {
        var sx = steams[st];
        ctx.beginPath();
        ctx.moveTo(sx, 168);
        ctx.bezierCurveTo(sx - 22, 138, sx + 22, 112, sx - 6, 82);
        ctx.stroke();
      }
      ctx.restore();

      // 底部信息区
      ctx.fillStyle = cream3;
      ctx.fillRect(54, 616, 660, 3);
      drawSpacedText(ctx, 'AURELIA SESSIONS', 56, 62, { font: '600 16px ' + MONO, fill: cream3, spacing: 4, align: 'left' });
      drawSpacedText(ctx, 'VOL. 03', 712, 62, { font: '600 16px ' + MONO, fill: rose, spacing: 4, align: 'right' });
      drawSpacedText(ctx, 'RAINY CAFÉ', 54, 682, { font: '700 62px ' + SERIF, fill: cream3, spacing: 4, align: 'left' });
      drawSpacedText(ctx, 'AURELIA QUARTET · AFTER HOURS', 56, 720, { font: '600 16px ' + MONO, fill: rain, spacing: 4, align: 'left' });
      drawSpacedText(ctx, 'STEREO · AL-3303', 712, 720, { font: '600 14px ' + MONO, fill: cream3, spacing: 2, align: 'right' });

      drawSleeveFrame(ctx, S, 'rgba(234,217,184,0.7)', 2.5);
      ageSleeve(ctx, S, 0x3003);
    }
    return canvas;
  }

  // ======================================================================
  // 11. 软径向光斑（128）
  // ======================================================================

  function createGlowTexture(opts) {
    opts = opts || {};
    var s = Math.max(8, Math.round(opts.size || 128));
    var canvas = makeCanvas(s, s), ctx = ctx2d(canvas);
    var img = ctx.createImageData(s, s), d = img.data;
    var half = s / 2;
    for (var y = 0; y < s; y++) {
      var dy = (y + 0.5 - half) / half;
      for (var x = 0; x < s; x++) {
        var dx = (x + 0.5 - half) / half;
        var dist = Math.sqrt(dx * dx + dy * dy);
        // 高斯核心 + 柔和长尾，边缘严格归零
        var a = Math.exp(-dist * dist * 3.4) * (1 - smoothstep(0.76, 1.0, dist));
        var p = (y * s + x) * 4;
        d[p] = 255; d[p + 1] = 255; d[p + 2] = 255;
        d[p + 3] = Math.round(clamp01(a) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  // ======================================================================
  // 12. 唱盘皮垫（1024：深色毛毡 + 边缘缝线）
  // ======================================================================

  function createMatTexture(opts) {
    opts = opts || {};
    var s = Math.max(128, Math.round(opts.size || 1024));
    var seed = 0x3A7E1;
    var canvas = makeCanvas(s, s), ctx = ctx2d(canvas);
    var half = s / 2;

    // —— 毛毡底：多尺度噪声 + 细颗粒 ——
    var img = ctx.createImageData(s, s), d = img.data;
    for (var y = 0; y < s; y++) {
      var v = (y + 0.5) / s;
      for (var x = 0; x < s; x++) {
        var u = (x + 0.5) / s;
        var n1 = fbmP(u * 36, v * 36, 36, 36, seed, 2);
        var n2 = valueNoiseP(u * 140, v * 140, 140, 140, seed + 9);
        var val = 0.52 + (n1 - 0.5) * 0.85 + (n2 - 0.5) * 0.30 + (hash2(x, y, seed + 3) - 0.5) * 0.20;
        val = clamp01(val);
        var p = (y * s + x) * 4;
        d[p] = 14 + val * 52;
        d[p + 1] = 13 + val * 46;
        d[p + 2] = 12 + val * 40;
        d[p + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // —— 毛毡绒毛：数千条短纤维 ——
    var rng = mulberry32(seed ^ 0xF1BE7);
    var fiberCount = Math.round(4200 * (s / 1024) * (s / 1024));
    ctx.save();
    ctx.lineCap = 'round';
    for (var i = 0; i < fiberCount; i++) {
      var fx = rng() * s, fy = rng() * s;
      var ang = rng() * TAU;
      var len = (3 + rng() * 11) * (s / 1024);
      var lightF = rng() > 0.42;
      var a = lightF ? 0.03 + rng() * 0.07 : 0.06 + rng() * 0.12;
      ctx.strokeStyle = lightF
        ? 'rgba(188,172,150,' + a.toFixed(3) + ')'
        : 'rgba(0,0,0,' + a.toFixed(3) + ')';
      ctx.lineWidth = (0.6 + rng() * 0.8) * (s / 1024);
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();

    // —— 整体压光阴影：中心略亮，边缘略暗 ——
    var shade = ctx.createRadialGradient(half, half, half * 0.2, half, half, half);
    shade.addColorStop(0, 'rgba(255,240,220,0.06)');
    shade.addColorStop(0.7, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,0,0,0.30)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, s, s);

    // —— 边缘压槽 + 缝线 ——
    var k = s / 1024;
    var R = 470 * k;            // 缝线所在半径
    ctx.save();
    // 压槽
    ctx.beginPath();
    ctx.arc(half, half, R, 0, TAU);
    ctx.strokeStyle = 'rgba(0,0,0,0.42)';
    ctx.lineWidth = 11 * k;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(half, half, R, 0, TAU);
    ctx.strokeStyle = 'rgba(0,0,0,0.30)';
    ctx.lineWidth = 1.6 * k;
    ctx.stroke();
    // 外沿包边线
    ring(ctx, half, half, 492 * k, 5 * k, 'rgba(0,0,0,0.35)');
    ring(ctx, half, half, 496 * k, 1.5 * k, 'rgba(255,235,205,0.08)');

    // 缝线：沿圆周四等分，每段内为连续针脚（长针 + 短空）
    var stitchR = R;
    var segCount = 96;
    var segArc = TAU / segCount;
    for (var q = 0; q < segCount; q++) {
      var a0 = q * segArc + segArc * 0.14;
      var a1 = q * segArc + segArc * 0.86;
      // 针脚投影
      ctx.beginPath();
      ctx.arc(half, half, stitchR + 1.2 * k, a0, a1);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 5.6 * k;
      ctx.lineCap = 'round';
      ctx.stroke();
      // 暖米色缝线
      var tVar = rng();
      ctx.beginPath();
      ctx.arc(half, half, stitchR, a0, a1);
      ctx.strokeStyle = tVar > 0.5 ? '#b7a07c' : '#a8916d';
      ctx.lineWidth = 4.0 * k;
      ctx.lineCap = 'round';
      ctx.stroke();
      // 线头高光
      ctx.beginPath();
      ctx.arc(half, half, stitchR - 0.8 * k, a0 + segArc * 0.05, a1 - segArc * 0.05);
      ctx.strokeStyle = 'rgba(255,238,210,0.22)';
      ctx.lineWidth = 1.2 * k;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();

    // —— 轻微颗粒总噪 ——
    addPaperGrain(ctx, s, s, seed ^ 0x77, 4, 1.5);
    return canvas;
  }

  // ======================================================================
  // 导出
  // ======================================================================

  global.VinylTextures = {
    createWoodTexture: createWoodTexture,
    createBrushedMetalTexture: createBrushedMetalTexture,
    createPlatterTopTexture: createPlatterTopTexture,
    createGrooveNormalMap: createGrooveNormalMap,
    createGrooveRoughnessMap: createGrooveRoughnessMap,
    createAlbumLabel: createAlbumLabel,
    createBrandPlate: createBrandPlate,
    createControlLabel: createControlLabel,
    createBackgroundTexture: createBackgroundTexture,
    createSleeveArt: createSleeveArt,
    createGlowTexture: createGlowTexture,
    createMatTexture: createMatTexture
  };
})(typeof window !== 'undefined' ? window : globalThis);