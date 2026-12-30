(function (global) {
  'use strict';

  const TAU = Math.PI * 2;
  const SUN_NORM_X = 0.38;
  const SUN_NORM_Y = 0.92;

  // Trail slice styling (oldest -> newest). Only ~15 stroke() calls total for 500x40 trails.
  const TRAIL_SLICE_COUNT = 5;
  const TRAIL_WIDTHS = [0.36, 0.50, 0.66, 0.82, 1.00];
  const TRAIL_COOL_ALPHAS = [0.022, 0.048, 0.088, 0.136, 0.194];
  const TRAIL_WARM_ALPHAS = [0.026, 0.056, 0.098, 0.150, 0.216];
  const TRAIL_FEAR_ALPHAS = [0.040, 0.084, 0.148, 0.222, 0.312];

  // Bird depth bucket visual thresholds
  const DEPTH_FAR_MAX = 0.40;
  const DEPTH_MID_MAX = 0.72;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function createRng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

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

  function makeOffscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  /**
   * Museum-grade poetic HTML5 Canvas renderer for Boids Starling Murmuration.
   * Zero external dependencies, zero per-frame typed-array/object GC churn.
   */
  class MurmurationRenderer {
    constructor(canvas, sim) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.sim = sim;

      this.width = 1;
      this.height = 1;
      this.dpr = 1;
      this._time = 0;
      this._disposed = false;

      const cap = Math.max(500, sim && sim.maxBoids ? sim.maxBoids : 500);
      this._maxBoids = cap;

      // Preallocated depth buckets (zero allocation per frame)
      this._bucketFar = new Int32Array(cap);
      this._bucketMid = new Int32Array(cap);
      this._bucketNear = new Int32Array(cap);
      this._bucketLowRim = new Int32Array(cap);
      this._bucketPanicRim = new Int32Array(cap);

      // Preallocated trail group buckets (cool upper sky, warm lower sky, startled)
      this._trailCool = new Int32Array(cap);
      this._trailWarm = new Int32Array(cap);
      this._trailFear = new Int32Array(cap);

      // Precomputed trail stroke style strings so render loop allocates zero strings
      this._trailCoolStyles = TRAIL_COOL_ALPHAS.map(
        (a) => 'rgba(196,210,242,' + a.toFixed(3) + ')'
      );
      this._trailWarmStyles = TRAIL_WARM_ALPHAS.map(
        (a) => 'rgba(244,206,184,' + a.toFixed(3) + ')'
      );
      this._trailFearStyles = TRAIL_FEAR_ALPHAS.map(
        (a) => 'rgba(255,190,166,' + a.toFixed(3) + ')'
      );

      // Reusable debug label collision slots (avoid per-frame array/object allocation)
      this._labelSlots = [];
      for (let i = 0; i < 8; i++) {
        this._labelSlots.push({
          text: '',
          color: '',
          x: 0,
          y: 0,
          w: 0,
        });
      }

      // Reusable arrow descriptors for debug vectors
      this._arrowDefs = [
        { key: 'separation', label: '分离 Sep', color: '#ff6b6b', width: 2.0, dashed: false },
        { key: 'alignment', label: '对齐 Ali', color: '#4ecdc4', width: 2.0, dashed: false },
        { key: 'cohesion', label: '凝聚 Coh', color: '#ffd166', width: 2.0, dashed: false },
        { key: 'boundary', label: '边界 Bnd', color: '#ff9f43', width: 1.9, dashed: true },
        { key: 'interaction', label: '交互 Int', color: '#ff9f43', width: 2.1, dashed: false },
        { key: 'total', label: '合力 Total', color: '#c084fc', width: 2.6, dashed: false },
      ];

      // Offscreen cached layers (rebuilt only on resize)
      this._skyCanvas = null;
      this._horizonFarCanvas = null;
      this._horizonNearCanvas = null;
      this._grainPatternCanvas = this._buildGrainTile(256);
      this._cloudSprites = [
        this._buildCloudSprite(360, 118, [88, 72, 118], [164, 112, 130], 0.55, 11),
        this._buildCloudSprite(420, 128, [118, 78, 108], [218, 146, 122], 0.50, 29),
        this._buildCloudSprite(340, 104, [146, 94, 106], [238, 174, 132], 0.46, 47),
      ];

      // Deterministic celestial & atmospheric elements
      this._stars = this._createStars(74);
      this._clouds = this._createClouds();
      this._mistBands = this._createMistBands();

      const initW = (sim && sim.width) || canvas.clientWidth || 1280;
      const initH = (sim && sim.height) || canvas.clientHeight || 720;
      const initDpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;
      this.resize(initW, initH, initDpr);
    }

    _buildGrainTile(size) {
      const c = makeOffscreen(size, size);
      const g = c.getContext('2d');
      const img = g.createImageData(size, size);
      const data = img.data;
      const rng = createRng(90210);
      for (let i = 0; i < data.length; i += 4) {
        const n = rng() - 0.5;
        // Subtle monochrome grain centered at neutral mid-tone using very low alpha
        const lum = n >= 0 ? 255 : 18;
        data[i] = lum;
        data[i + 1] = lum;
        data[i + 2] = lum + (n >= 0 ? 0 : 14);
        data[i + 3] = Math.round(Math.abs(n) * 14); // max alpha ~7/255 (~2.7%)
      }
      g.putImageData(img, 0, 0);
      return c;
    }

    _buildCloudSprite(w, h, topRgb, bottomRgb, density, seed) {
      const c = makeOffscreen(w, h);
      const g = c.getContext('2d');
      const rng = createRng(seed * 7919);

      const puffCount = 13;
      for (let i = 0; i < puffCount; i++) {
        const t = i / (puffCount - 1);
        const cx = w * (0.16 + t * 0.68) + (rng() - 0.5) * w * 0.08;
        const arch = Math.sin(t * Math.PI);
        const cy = h * (0.56 - arch * 0.14) + (rng() - 0.5) * h * 0.16;
        const rx = w * (0.13 + arch * 0.12 + rng() * 0.06);
        const ry = h * (0.15 + arch * 0.18 + rng() * 0.07);

        // Soft cool twilight body
        g.save();
        g.translate(cx, cy);
        g.scale(1, ry / rx);
        const grad = g.createRadialGradient(0, -rx * 0.12, rx * 0.04, 0, 0, rx);
        const aBase = (0.085 + arch * 0.065) * density;
        grad.addColorStop(0, 'rgba(' + topRgb[0] + ',' + topRgb[1] + ',' + topRgb[2] + ',' + aBase.toFixed(4) + ')');
        grad.addColorStop(0.55, 'rgba(' + topRgb[0] + ',' + topRgb[1] + ',' + topRgb[2] + ',' + (aBase * 0.48).toFixed(4) + ')');
        grad.addColorStop(1, 'rgba(' + topRgb[0] + ',' + topRgb[1] + ',' + topRgb[2] + ',0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, rx, 0, TAU);
        g.fill();
        g.restore();

        // Warm sunset under-lighting along lower belly
        if (arch > 0.18) {
          g.save();
          g.translate(cx, cy + ry * 0.36);
          g.scale(1, (ry * 0.48) / (rx * 0.85));
          const uRad = rx * 0.85;
          const uGrad = g.createRadialGradient(0, 0, uRad * 0.05, 0, 0, uRad);
          const aWarm = (0.075 + arch * 0.07) * density;
          uGrad.addColorStop(0, 'rgba(' + bottomRgb[0] + ',' + bottomRgb[1] + ',' + bottomRgb[2] + ',' + aWarm.toFixed(4) + ')');
          uGrad.addColorStop(0.6, 'rgba(' + bottomRgb[0] + ',' + bottomRgb[1] + ',' + bottomRgb[2] + ',' + (aWarm * 0.35).toFixed(4) + ')');
          uGrad.addColorStop(1, 'rgba(' + bottomRgb[0] + ',' + bottomRgb[1] + ',' + bottomRgb[2] + ',0)');
          g.fillStyle = uGrad;
          g.beginPath();
          g.arc(0, 0, uRad, 0, TAU);
          g.fill();
          g.restore();
        }
      }
      return c;
    }

    _createStars(count) {
      const rng = createRng(202604);
      const stars = [];
      // First item: delicate evening star (Venus)
      stars.push({
        nx: 0.77,
        ny: 0.16,
        r: 1.75,
        baseAlpha: 0.56,
        twinkleAmp: 0.14,
        freq: 0.62,
        phase: 0.8,
        tint: '255,244,228',
        halo: true,
      });
      for (let i = 0; i < count; i++) {
        // Heavily bias stars into upper zenith; fade out well above horizon
        const u = rng();
        const ny = Math.pow(u, 1.55) * 0.52 + 0.025;
        const heightFade = clamp(1 - (ny - 0.04) / 0.50, 0, 1);
        const warm = rng() > 0.68;
        stars.push({
          nx: rng(),
          ny: ny,
          r: 0.5 + Math.pow(rng(), 2.2) * 1.15,
          baseAlpha: (0.10 + rng() * 0.28) * heightFade * heightFade,
          twinkleAmp: 0.05 + rng() * 0.12,
          freq: 0.45 + rng() * 1.15,
          phase: rng() * TAU,
          tint: warm ? '255,232,208' : '212,224,252',
          halo: false,
        });
      }
      return stars;
    }

    _createClouds() {
      return [
        { sprite: 0, nx: 0.14, ny: 0.29, nw: 0.34, nh: 0.14, speed: 0.0022, alpha: 0.58 },
        { sprite: 0, nx: 0.72, ny: 0.24, nw: 0.38, nh: 0.13, speed: 0.0018, alpha: 0.48 },
        { sprite: 1, nx: 0.44, ny: 0.47, nw: 0.44, nh: 0.16, speed: 0.0031, alpha: 0.54 },
        { sprite: 1, nx: 0.90, ny: 0.52, nw: 0.36, nh: 0.14, speed: 0.0026, alpha: 0.46 },
        { sprite: 2, nx: 0.24, ny: 0.66, nw: 0.42, nh: 0.14, speed: 0.0040, alpha: 0.62 },
        { sprite: 2, nx: 0.68, ny: 0.69, nw: 0.38, nh: 0.13, speed: 0.0035, alpha: 0.50 },
        { sprite: 2, nx: 0.04, ny: 0.77, nw: 0.34, nh: 0.11, speed: 0.0046, alpha: 0.48 },
        { sprite: 1, nx: 0.52, ny: 0.75, nw: 0.46, nh: 0.12, speed: 0.0038, alpha: 0.44 },
      ];
    }

    _createMistBands() {
      return [
        { nx: 0.18, ny: 0.915, nw: 0.46, nh: 0.065, speed: 0.0065, alpha: 0.20, warm: true },
        { nx: 0.64, ny: 0.928, nw: 0.52, nh: 0.062, speed: 0.0052, alpha: 0.16, warm: false },
        { nx: 0.39, ny: 0.946, nw: 0.42, nh: 0.055, speed: 0.0078, alpha: 0.18, warm: true },
      ];
    }

    resize(width, height, dpr) {
      if (this._disposed) return;
      const w = Math.max(1, Math.round(width || this.canvas.clientWidth || 1280));
      const h = Math.max(1, Math.round(height || this.canvas.clientHeight || 720));
      const nextDpr = clamp(Number(dpr) || 1, 1, 3);

      this.width = w;
      this.height = h;
      this.dpr = nextDpr;

      this.canvas.width = Math.round(w * nextDpr);
      this.canvas.height = Math.round(h * nextDpr);
      this.ctx.setTransform(nextDpr, 0, 0, nextDpr, 0, 0);

      this._rebuildBackdrop(w, h, Math.min(nextDpr, 2));
    }

    _rebuildBackdrop(w, h, skyDpr) {
      // 1. Cached dusk sky + sunset core + anti-banding procedural grain
      const sw = Math.max(1, Math.round(w * skyDpr));
      const sh = Math.max(1, Math.round(h * skyDpr));
      const sky = makeOffscreen(sw, sh);
      const sg = sky.getContext('2d');
      sg.setTransform(skyDpr, 0, 0, skyDpr, 0, 0);

      const baseGrad = sg.createLinearGradient(0, 0, 0, h);
      baseGrad.addColorStop(0.0, '#0b1025');
      baseGrad.addColorStop(0.20, '#141735');
      baseGrad.addColorStop(0.38, '#23204c');
      baseGrad.addColorStop(0.55, '#3e2d5e');
      baseGrad.addColorStop(0.71, '#6a4162');
      baseGrad.addColorStop(0.84, '#9e5d64');
      baseGrad.addColorStop(0.93, '#c8826b');
      baseGrad.addColorStop(1.0, '#e3a87b');
      sg.fillStyle = baseGrad;
      sg.fillRect(0, 0, w, h);

      // Off-center warm amber-peach sunset core near left-center horizon
      const sunX = w * SUN_NORM_X;
      const sunY = h * SUN_NORM_Y;
      const maxDim = Math.max(w, h);

      const wideBloom = sg.createRadialGradient(sunX, sunY, maxDim * 0.01, sunX, sunY, maxDim * 0.72);
      wideBloom.addColorStop(0.0, 'rgba(244,186,136,0.34)');
      wideBloom.addColorStop(0.24, 'rgba(218,136,108,0.20)');
      wideBloom.addColorStop(0.52, 'rgba(138,76,94,0.10)');
      wideBloom.addColorStop(1.0, 'rgba(60,45,92,0)');
      sg.fillStyle = wideBloom;
      sg.fillRect(0, 0, w, h);

      const coreBloom = sg.createRadialGradient(sunX, sunY, maxDim * 0.005, sunX, sunY, maxDim * 0.28);
      coreBloom.addColorStop(0.0, 'rgba(255,228,186,0.36)');
      coreBloom.addColorStop(0.32, 'rgba(242,178,128,0.22)');
      coreBloom.addColorStop(0.72, 'rgba(196,112,98,0.06)');
      coreBloom.addColorStop(1.0, 'rgba(196,112,98,0)');
      sg.fillStyle = coreBloom;
      sg.fillRect(0, 0, w, h);

      // Soft horizontal dusk horizon luminosity band
      const bandGrad = sg.createLinearGradient(0, h * 0.79, 0, h * 0.99);
      bandGrad.addColorStop(0.0, 'rgba(227,168,123,0)');
      bandGrad.addColorStop(0.55, 'rgba(232,164,122,0.11)');
      bandGrad.addColorStop(1.0, 'rgba(246,194,142,0.18)');
      sg.fillStyle = bandGrad;
      sg.fillRect(0, h * 0.79, w, h * 0.21);

      // Delicate upper-corner vignette framing the flock stage
      const vig = sg.createRadialGradient(w * 0.46, h * 0.56, maxDim * 0.26, w * 0.5, h * 0.5, maxDim * 0.80);
      vig.addColorStop(0.0, 'rgba(10,12,28,0)');
      vig.addColorStop(0.72, 'rgba(10,12,28,0.08)');
      vig.addColorStop(1.0, 'rgba(8,10,24,0.32)');
      sg.fillStyle = vig;
      sg.fillRect(0, 0, w, h);

      // Procedural anti-banding grain baked once
      if (this._grainPatternCanvas) {
        const pat = sg.createPattern(this._grainPatternCanvas, 'repeat');
        if (pat) {
          sg.fillStyle = pat;
          sg.fillRect(0, 0, w, h);
        }
      }

      this._skyCanvas = sky;

      // 2. Cached distant rolling horizon ridges (max height <= ~10.8% of viewport)
      this._horizonFarCanvas = this._buildHorizonLayer(
        w,
        h,
        skyDpr,
        [
          { yBase: 0.924, amp1: 0.022, f1: 1.7, p1: 0.5, amp2: 0.008, f2: 4.1, p2: 1.9, valleyDip: 0.016, color: 'rgba(66,44,74,0.44)' },
          { yBase: 0.942, amp1: 0.019, f1: 2.2, p1: 2.3, amp2: 0.007, f2: 5.3, p2: 0.4, valleyDip: 0.014, color: 'rgba(38,26,52,0.72)' },
        ],
        false,
        w * SUN_NORM_X
      );

      this._horizonNearCanvas = this._buildHorizonLayer(
        w,
        h,
        skyDpr,
        [
          { yBase: 0.958, amp1: 0.016, f1: 1.4, p1: 4.0, amp2: 0.006, f2: 4.8, p2: 2.7, valleyDip: 0.012, color: 'rgba(14,13,26,0.96)' },
        ],
        true,
        w * SUN_NORM_X
      );
    }

    _buildHorizonLayer(w, h, dpr, ridges, addCrestDetails, sunX) {
      const c = makeOffscreen(w * dpr, h * dpr);
      const g = c.getContext('2d');
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      const segs = 120;
      for (let r = 0; r < ridges.length; r++) {
        const rd = ridges[r];
        g.beginPath();
        g.moveTo(0, h + 2);
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const x = t * w;
          // Gentle valley dip around the sunset core so the warm glow shines through cleanly
          const distSun = (t - SUN_NORM_X) / 0.24;
          const valley = Math.exp(-distSun * distSun) * rd.valleyDip;
          // Subtle rise toward outer margins while staying strictly below ~10.8% height
          const edgeRise = Math.pow(Math.abs(t - 0.5) * 2, 2.2) * 0.014;
          const wave =
            Math.sin(t * Math.PI * rd.f1 + rd.p1) * rd.amp1 +
            Math.sin(t * Math.PI * rd.f2 + rd.p2) * rd.amp2;
          const ny = clamp(rd.yBase - wave - edgeRise + valley, 0.892, 0.985);
          g.lineTo(x, ny * h);
        }
        g.lineTo(w, h + 2);
        g.closePath();
        g.fillStyle = rd.color;
        g.fill();

        // Ultra-subtle backlit warm rim highlight on the nearest hill crest facing sunset core
        if (addCrestDetails) {
          g.beginPath();
          for (let i = 0; i <= segs; i++) {
            const t = i / segs;
            const x = t * w;
            const distSun = (t - SUN_NORM_X) / 0.24;
            const valley = Math.exp(-distSun * distSun) * rd.valleyDip;
            const edgeRise = Math.pow(Math.abs(t - 0.5) * 2, 2.2) * 0.014;
            const wave =
              Math.sin(t * Math.PI * rd.f1 + rd.p1) * rd.amp1 +
              Math.sin(t * Math.PI * rd.f2 + rd.p2) * rd.amp2;
            const ny = clamp(rd.yBase - wave - edgeRise + valley, 0.892, 0.985);
            if (i === 0) g.moveTo(x, ny * h);
            else g.lineTo(x, ny * h);
          }
          const rimGrad = g.createLinearGradient(0, 0, w, 0);
          const sNorm = clamp(sunX / w, 0.1, 0.9);
          rimGrad.addColorStop(0.0, 'rgba(227,168,123,0.02)');
          rimGrad.addColorStop(Math.max(0.02, sNorm - 0.26), 'rgba(227,168,123,0.06)');
          rimGrad.addColorStop(sNorm, 'rgba(255,212,168,0.28)');
          rimGrad.addColorStop(Math.min(0.98, sNorm + 0.26), 'rgba(218,142,118,0.07)');
          rimGrad.addColorStop(1.0, 'rgba(180,120,140,0.02)');
          g.strokeStyle = rimGrad;
          g.lineWidth = 1.2;
          g.stroke();

          // Tiny understated cypress/pine silhouette tufts tucked near outer edges for quiet scale
          const tufts = [
            { t: 0.055, s: 1.0 },
            { t: 0.071, s: 0.72 },
            { t: 0.082, s: 0.56 },
            { t: 0.912, s: 0.65 },
            { t: 0.926, s: 1.05 },
            { t: 0.941, s: 0.78 },
          ];
          g.fillStyle = 'rgba(14,13,26,0.95)';
          for (let k = 0; k < tufts.length; k++) {
            const tf = tufts[k];
            const distSun = (tf.t - SUN_NORM_X) / 0.24;
            const valley = Math.exp(-distSun * distSun) * rd.valleyDip;
            const edgeRise = Math.pow(Math.abs(tf.t - 0.5) * 2, 2.2) * 0.014;
            const wave =
              Math.sin(tf.t * Math.PI * rd.f1 + rd.p1) * rd.amp1 +
              Math.sin(tf.t * Math.PI * rd.f2 + rd.p2) * rd.amp2;
            const baseY = clamp(rd.yBase - wave - edgeRise + valley, 0.892, 0.985) * h + 2;
            const tx = tf.t * w;
            const th = Math.min(22, h * 0.026) * tf.s;
            const tw = th * 0.34;
            g.beginPath();
            g.moveTo(tx, baseY - th);
            g.quadraticCurveTo(tx + tw * 0.85, baseY - th * 0.35, tx + tw, baseY + 2);
            g.lineTo(tx - tw, baseY + 2);
            g.quadraticCurveTo(tx - tw * 0.85, baseY - th * 0.35, tx, baseY - th);
            g.closePath();
            g.fill();
          }
        }
      }
      return c;
    }

    render(dtSeconds) {
      if (this._disposed) return;
      const ctx = this.ctx;
      const sim = this.sim;
      const w = this.width;
      const h = this.height;
      const dt = clamp(Number.isFinite(dtSeconds) ? dtSeconds : 1 / 60, 0, 0.05);
      // Let atmosphere breathe softly even when physics simulation is paused
      this._time += sim && sim.params && sim.params.paused ? dt * 0.28 : dt;

      // 1. Cached dusk sky backdrop
      if (this._skyCanvas) {
        ctx.drawImage(this._skyCanvas, 0, 0, w, h);
      } else {
        ctx.fillStyle = '#0d1229';
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Delicate twinkling upper zenith stars
      this._drawStars(ctx, w, h);

      // 3. Slow-drifting layered dusk clouds
      this._drawClouds(ctx, w, h);

      // 4. Rolling twilight hills + whisper-soft drifting ground mist veil
      if (this._horizonFarCanvas) {
        ctx.drawImage(this._horizonFarCanvas, 0, 0, w, h);
      }
      this._drawGroundMist(ctx, w, h);
      if (this._horizonNearCanvas) {
        ctx.drawImage(this._horizonNearCanvas, 0, 0, w, h);
      }

      if (!sim) return;

      // 5. Sculpted twilight stone monolith obstacles (+ placement ghost in obstacle mode)
      this._drawObstacles(ctx, sim, w, h);

      // 6. Luminous translucent silk flight trails (batched across birds)
      const trailLen = sim.params.trailLength | 0;
      if (trailLen > 0) {
        this._drawTrails(ctx, sim, trailLen);
      }

      // 7. Depth-bucketed sculpted flapping starling silhouettes
      this._drawFlock(ctx, sim);

      // 8. Interactive entities (predator hawk / attractor lantern orb)
      this._drawInteractiveEntity(ctx, sim);

      // 9. Teaching debug overlay
      if (sim.params.debugMode && sim.debugInfo) {
        this._drawDebugOverlay(ctx, sim, sim.debugInfo);
      }
    }

    _drawStars(ctx, w, h) {
      const stars = this._stars;
      const t = this._time;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const tw = Math.sin(t * s.freq + s.phase);
        const alpha = clamp(s.baseAlpha + tw * s.twinkleAmp * s.baseAlpha * 1.4, 0.02, 0.85);
        const x = s.nx * w;
        const y = s.ny * h;
        if (s.halo) {
          const hr = s.r * 5.2;
          const grad = ctx.createRadialGradient(x, y, 0.3, x, y, hr);
          grad.addColorStop(0, 'rgba(' + s.tint + ',' + (alpha * 0.42).toFixed(3) + ')');
          grad.addColorStop(1, 'rgba(' + s.tint + ',0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, hr, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(' + s.tint + ',' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(x, y, s.r, 0, TAU);
        ctx.fill();
      }
    }

    _drawClouds(ctx, w, h) {
      const clouds = this._clouds;
      const sprites = this._cloudSprites;
      const t = this._time;
      ctx.save();
      for (let i = 0; i < clouds.length; i++) {
        const cl = clouds[i];
        const sp = sprites[cl.sprite];
        const cw = cl.nw * w;
        const ch = cl.nh * h;
        const span = w + cw;
        const rawX = (cl.nx * span + t * cl.speed * w) % span;
        const x = rawX - cw * 0.5;
        const y = cl.ny * h + Math.sin(t * 0.14 + i * 1.7) * 4;
        ctx.globalAlpha = cl.alpha;
        ctx.drawImage(sp, x - cw * 0.5, y - ch * 0.5, cw, ch);
      }
      ctx.restore();
    }

    _drawGroundMist(ctx, w, h) {
      const bands = this._mistBands;
      const t = this._time;
      const warmSprite = this._cloudSprites[2];
      const coolSprite = this._cloudSprites[1];
      ctx.save();
      for (let i = 0; i < bands.length; i++) {
        const mb = bands[i];
        const mw = mb.nw * w;
        const mh = mb.nh * h;
        const span = w + mw;
        const rawX = (mb.nx * span + t * mb.speed * w) % span;
        const x = rawX - mw * 0.5;
        const y = mb.ny * h;
        ctx.globalAlpha = mb.alpha;
        ctx.drawImage(mb.warm ? warmSprite : coolSprite, x - mw * 0.5, y - mh * 0.5, mw, mh);
      }
      ctx.restore();
    }

    _drawObstacles(ctx, sim, w, h) {
      const obstacles = sim.obstacles;
      const ptr = sim.pointer;
      const inObsMode = sim.params.mode === 'obstacle' && ptr && ptr.active;
      const sunX = w * SUN_NORM_X;
      const sunY = h * SUN_NORM_Y;
      let hoveredId = -1;

      if (inObsMode) {
        for (let i = obstacles.length - 1; i >= 0; i--) {
          const ob = obstacles[i];
          const dx = ptr.x - ob.x;
          const dy = ptr.y - ob.y;
          const hr = ob.r + 8;
          if (dx * dx + dy * dy <= hr * hr) {
            hoveredId = ob.id;
            break;
          }
        }
      }

      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        const x = ob.x;
        const y = ob.y;
        const r = ob.r;
        const isHovered = ob.id === hoveredId;

        // Direction toward warm sunset core for consistent atmospheric rim lighting
        let lx = sunX - x;
        let ly = sunY - y;
        const lLen = Math.hypot(lx, ly) || 1;
        lx /= lLen;
        ly /= lLen;

        // Soft avoidance cushion halo
        const haloR = r + 30;
        const halo = ctx.createRadialGradient(x, y, r * 0.88, x, y, haloR);
        halo.addColorStop(0, isHovered ? 'rgba(255,134,122,0.22)' : 'rgba(186,158,196,0.14)');
        halo.addColorStop(0.55, isHovered ? 'rgba(255,134,122,0.08)' : 'rgba(116,96,148,0.05)');
        halo.addColorStop(1, 'rgba(60,45,92,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(x, y, haloR, 0, TAU);
        ctx.fill();

        // Delicate outer safety cushion ring
        ctx.strokeStyle = isHovered ? 'rgba(255,148,136,0.52)' : 'rgba(218,194,218,0.15)';
        ctx.lineWidth = isHovered ? 1.4 : 0.9;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.arc(x, y, r + 10, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);

        // Sculpted twilight stone monolith body with directional sunset shading
        const bodyGrad = ctx.createRadialGradient(
          x + lx * r * 0.52,
          y + ly * r * 0.52,
          r * 0.08,
          x - lx * r * 0.2,
          y - ly * r * 0.2,
          r * 1.25
        );
        bodyGrad.addColorStop(0.0, '#6a4b5c');
        bodyGrad.addColorStop(0.32, '#3d2e4c');
        bodyGrad.addColorStop(0.72, '#211b35');
        bodyGrad.addColorStop(1.0, '#110f22');
        ctx.fillStyle = bodyGrad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();

        // Inner sculpted stone crown bevel
        ctx.strokeStyle = 'rgba(232,190,168,0.14)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(x, y, r * 0.78, 0, TAU);
        ctx.stroke();

        // Top subtle stone grain/highlight sheen
        const capGrad = ctx.createRadialGradient(
          x + lx * r * 0.26,
          y + ly * r * 0.26,
          1,
          x,
          y,
          r * 0.78
        );
        capGrad.addColorStop(0, 'rgba(220,166,142,0.16)');
        capGrad.addColorStop(1, 'rgba(24,20,40,0.0)');
        ctx.fillStyle = capGrad;
        ctx.beginPath();
        ctx.arc(x, y, r * 0.78, 0, TAU);
        ctx.fill();

        // Crisp warm dusk rim arc facing the horizon glow
        const rimAngle = Math.atan2(ly, lx);
        ctx.strokeStyle = isHovered ? 'rgba(255,172,150,0.68)' : 'rgba(242,188,148,0.44)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(x, y, r - 0.8, rimAngle - 1.12, rimAngle + 1.12);
        ctx.stroke();

        // Subtle dark outer silhouette contour
        ctx.strokeStyle = 'rgba(8,8,18,0.58)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.stroke();
      }

      // Ghost preview when hovering empty sky in obstacle mode
      if (inObsMode && hoveredId === -1) {
        const pulse = 0.5 + 0.5 * Math.sin(this._time * 3.8);
        const gr = 34;
        ctx.save();
        ctx.fillStyle = 'rgba(240,198,166,' + (0.045 + pulse * 0.025).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(ptr.x, ptr.y, gr, 0, TAU);
        ctx.fill();

        ctx.strokeStyle = 'rgba(244,206,178,' + (0.34 + pulse * 0.16).toFixed(3) + ')';
        ctx.lineWidth = 1.25;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(ptr.x, ptr.y, gr, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(248,220,194,0.52)';
        ctx.beginPath();
        ctx.arc(ptr.x, ptr.y, 2.2, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawTrails(ctx, sim, maxLen) {
      const n = sim.count;
      if (n <= 0) return;

      const cap = sim.trailCapacity;
      const trailX = sim.trailX;
      const trailY = sim.trailY;
      const trailHead = sim.trailHead;
      const trailCount = sim.trailCount;
      const py = sim.py;
      const fear = sim.fear;
      const warmY = this.height * 0.58;

      const coolArr = this._trailCool;
      const warmArr = this._trailWarm;
      const fearArr = this._trailFear;
      let nCool = 0;
      let nWarm = 0;
      let nFear = 0;

      for (let i = 0; i < n; i++) {
        if (trailCount[i] < 2) continue;
        if (fear[i] > 0.22) {
          fearArr[nFear++] = i;
        } else if (py[i] >= warmY) {
          warmArr[nWarm++] = i;
        } else {
          coolArr[nCool++] = i;
        }
      }

      const slices = maxLen <= 6 ? 2 : maxLen <= 14 ? 3 : TRAIL_SLICE_COUNT;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (nCool > 0) {
        this._strokeTrailGroup(ctx, coolArr, nCool, this._trailCoolStyles, slices, maxLen, cap, trailX, trailY, trailHead, trailCount);
      }
      if (nWarm > 0) {
        this._strokeTrailGroup(ctx, warmArr, nWarm, this._trailWarmStyles, slices, maxLen, cap, trailX, trailY, trailHead, trailCount);
      }
      if (nFear > 0) {
        this._strokeTrailGroup(ctx, fearArr, nFear, this._trailFearStyles, slices, maxLen, cap, trailX, trailY, trailHead, trailCount);
      }

      ctx.restore();
    }

    _strokeTrailGroup(ctx, indices, count, styles, slices, maxLen, cap, trailX, trailY, trailHead, trailCount) {
      const styleOffset = TRAIL_SLICE_COUNT - slices;
      for (let s = 0; s < slices; s++) {
        // s = 0 is oldest tail, s = slices - 1 is freshest wake near bird
        const fracOld = 1 - s / slices;
        const fracNew = 1 - (s + 1) / slices;
        const ageStart = Math.round(fracOld * maxLen); // larger age (older)
        const ageEnd = Math.round(fracNew * maxLen);   // smaller age (newer)
        if (ageStart <= ageEnd) continue;

        // Slightly coarser sampling on distant tail segments when trail is very long
        const step = maxLen > 24 && s < slices - 2 ? 2 : 1;
        const styleIdx = styleOffset + s;

        ctx.strokeStyle = styles[styleIdx];
        ctx.lineWidth = TRAIL_WIDTHS[styleIdx];
        ctx.beginPath();

        let drewAny = false;
        for (let b = 0; b < count; b++) {
          const i = indices[b];
          const avail = trailCount[i] < maxLen ? trailCount[i] : maxLen;
          const maxAge = avail - 1;
          if (maxAge <= ageEnd) continue;

          const startAge = ageStart < maxAge ? ageStart : maxAge;
          const head = trailHead[i];
          const base = i * cap;

          let slot = base + ((head - startAge + cap) % cap);
          let prevX = trailX[slot];
          let prevY = trailY[slot];
          let started = false;

          for (let age = startAge - step; ; age -= step) {
            const clampedAge = age < ageEnd ? ageEnd : age;
            slot = base + ((head - clampedAge + cap) % cap);
            const curX = trailX[slot];
            const curY = trailY[slot];
            const dx = curX - prevX;
            const dy = curY - prevY;
            if (dx * dx + dy * dy < 8100) {
              if (!started) {
                ctx.moveTo(prevX, prevY);
                started = true;
                drewAny = true;
              }
              ctx.lineTo(curX, curY);
            } else {
              started = false;
            }
            prevX = curX;
            prevY = curY;
            if (clampedAge <= ageEnd) break;
          }
        }

        if (drewAny) {
          ctx.stroke();
        }
      }
    }

    _drawFlock(ctx, sim) {
      const n = sim.count;
      if (n <= 0) return;

      const px = sim.px;
      const py = sim.py;
      const heading = sim.heading;
      const wingPhase = sim.wingPhase;
      const depth = sim.depth;
      const bank = sim.bank;
      const fear = sim.fear;
      const lowRimY = this.height * 0.56;

      const farBuf = this._bucketFar;
      const midBuf = this._bucketMid;
      const nearBuf = this._bucketNear;
      const lowRimBuf = this._bucketLowRim;
      const panicRimBuf = this._bucketPanicRim;
      let nFar = 0;
      let nMid = 0;
      let nNear = 0;
      let nLowRim = 0;
      let nPanicRim = 0;

      for (let i = 0; i < n; i++) {
        const d = depth[i];
        if (d < DEPTH_FAR_MAX) {
          farBuf[nFar++] = i;
        } else if (d < DEPTH_MID_MAX) {
          midBuf[nMid++] = i;
        } else {
          nearBuf[nNear++] = i;
          if (fear[i] > 0.28) {
            panicRimBuf[nPanicRim++] = i;
          } else if (py[i] > lowRimY) {
            lowRimBuf[nLowRim++] = i;
          }
        }
      }

      // Far depth layer: softer atmospheric twilight slate-indigo
      if (nFar > 0) {
        ctx.fillStyle = 'rgba(44,39,76,0.56)';
        this._fillBirdBatch(ctx, farBuf, nFar, px, py, heading, wingPhase, depth, bank);
      }

      // Mid depth layer: crisp deep obsidian-plum
      if (nMid > 0) {
        ctx.fillStyle = 'rgba(24,18,42,0.82)';
        this._fillBirdBatch(ctx, midBuf, nMid, px, py, heading, wingPhase, depth, bank);
      }

      // Near depth layer: rich near-black ink-violet ("黑云压城" foreground silhouette)
      if (nNear > 0) {
        ctx.fillStyle = 'rgba(11,9,22,0.95)';
        this._fillBirdBatch(ctx, nearBuf, nNear, px, py, heading, wingPhase, depth, bank);
      }

      // Subtle gilded dusk rim highlight along leading/lower wings of low foreground birds
      if (nLowRim > 0) {
        ctx.strokeStyle = 'rgba(238,176,132,0.28)';
        ctx.lineWidth = 0.85;
        ctx.lineCap = 'round';
        this._strokeBirdRimBatch(ctx, lowRimBuf, nLowRim, px, py, heading, wingPhase, depth, bank);
      }

      // Whisper-soft warm-rose glint on startled foreground birds darting from hawk
      if (nPanicRim > 0) {
        ctx.strokeStyle = 'rgba(255,184,152,0.34)';
        ctx.lineWidth = 0.9;
        ctx.lineCap = 'round';
        this._strokeBirdRimBatch(ctx, panicRimBuf, nPanicRim, px, py, heading, wingPhase, depth, bank);
      }
    }

    _fillBirdBatch(ctx, indices, count, px, py, heading, wingPhase, depth, bank) {
      ctx.beginPath();
      for (let k = 0; k < count; k++) {
        const i = indices[k];
        const x = px[i];
        const y = py[i];
        const ang = heading[i];
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        const d = depth[i];
        const s = 2.55 + d * 2.45; // far ~2.9 -> near ~5.0

        const wp = wingPhase[i];
        const lift = Math.sin(wp);
        const flex = Math.cos(wp);
        const bk = bank[i];

        // Graceful crescent starling/swift wings: wide forward-arched wrist + concave trailing edge
        const baseSpan = s * (1.88 + 0.42 * lift);
        const spanL = baseSpan * (1 + bk * 0.24);
        const spanR = baseSpan * (1 - bk * 0.24);
        const tipX = s * (-0.38 + 0.42 * lift - 0.16 * flex);
        const wristX = s * (0.48 + 0.20 * lift);
        const elbowX = s * (-0.18 + 0.08 * lift);
        const bodyW = s * 0.20;

        // Slender tapered beak/head
        const nx = x + c * (1.38 * s);
        const ny = y + sn * (1.38 * s);

        // Upper leading arc (shoulder -> forward wrist -> arched outer wing -> pointed wingtip)
        const s1x = x + c * (0.58 * s) - sn * (-bodyW);
        const s1y = y + sn * (0.58 * s) + c * (-bodyW);
        const w1x = x + c * wristX - sn * (-spanL * 0.50);
        const w1y = y + sn * wristX + c * (-spanL * 0.50);
        const o1x = x + c * (wristX * 0.34 + tipX * 0.66) - sn * (-spanL * 0.88);
        const o1y = y + sn * (wristX * 0.34 + tipX * 0.66) + c * (-spanL * 0.88);
        const t1x = x + c * tipX - sn * (-spanL);
        const t1y = y + sn * tipX + c * (-spanL);
        // Concave organic trailing curve back to sleek waist
        const tr1x = x + c * elbowX - sn * (-spanL * 0.42);
        const tr1y = y + sn * elbowX + c * (-spanL * 0.42);
        const f1x = x + c * (-0.42 * s) - sn * (-bodyW * 0.82);
        const f1y = y + sn * (-0.42 * s) + c * (-bodyW * 0.82);

        // Slender slightly forked tail (never a wide delta wedge)
        const tlx = x + c * (-1.28 * s) - sn * (-0.16 * s);
        const tly = y + sn * (-1.28 * s) + c * (-0.16 * s);
        const tnx = x + c * (-1.08 * s);
        const tny = y + sn * (-1.08 * s);
        const trx = x + c * (-1.28 * s) - sn * (0.16 * s);
        const try_ = y + sn * (-1.28 * s) + c * (0.16 * s);

        // Lower wing mirroring upper with banking asymmetry
        const f2x = x + c * (-0.42 * s) - sn * (bodyW * 0.82);
        const f2y = y + sn * (-0.42 * s) + c * (bodyW * 0.82);
        const tr2x = x + c * elbowX - sn * (spanR * 0.42);
        const tr2y = y + sn * elbowX + c * (spanR * 0.42);
        const t2x = x + c * tipX - sn * spanR;
        const t2y = y + sn * tipX + c * spanR;
        const o2x = x + c * (wristX * 0.34 + tipX * 0.66) - sn * (spanR * 0.88);
        const o2y = y + sn * (wristX * 0.34 + tipX * 0.66) + c * (spanR * 0.88);
        const w2x = x + c * wristX - sn * (spanR * 0.50);
        const w2y = y + sn * wristX + c * (spanR * 0.50);
        const s2x = x + c * (0.58 * s) - sn * bodyW;
        const s2y = y + sn * (0.58 * s) + c * bodyW;

        ctx.moveTo(nx, ny);
        ctx.quadraticCurveTo(s1x, s1y, w1x, w1y);
        ctx.quadraticCurveTo(o1x, o1y, t1x, t1y);
        ctx.quadraticCurveTo(tr1x, tr1y, f1x, f1y);
        ctx.lineTo(tlx, tly);
        ctx.lineTo(tnx, tny);
        ctx.lineTo(trx, try_);
        ctx.lineTo(f2x, f2y);
        ctx.quadraticCurveTo(tr2x, tr2y, t2x, t2y);
        ctx.quadraticCurveTo(o2x, o2y, w2x, w2y);
        ctx.quadraticCurveTo(s2x, s2y, nx, ny);
        ctx.closePath();
      }
      ctx.fill();
    }

    _strokeBirdRimBatch(ctx, indices, count, px, py, heading, wingPhase, depth, bank) {
      ctx.beginPath();
      for (let k = 0; k < count; k++) {
        const i = indices[k];
        const x = px[i];
        const y = py[i];
        const ang = heading[i];
        const c = Math.cos(ang);
        const sn = Math.sin(ang);
        const s = 2.55 + depth[i] * 2.45;
        const wp = wingPhase[i];
        const lift = Math.sin(wp);
        const flex = Math.cos(wp);
        const bk = bank[i];
        // Pick whichever wing edge sits lower in screen space (closer to horizon glow)
        const side = c >= 0 ? 1 : -1;
        const span = s * (1.88 + 0.42 * lift) * (1 - side * bk * 0.24);
        const tipX = s * (-0.38 + 0.42 * lift - 0.16 * flex);
        const wristX = s * (0.48 + 0.20 * lift);

        const nx = x + c * (1.28 * s);
        const ny = y + sn * (1.28 * s);
        const wx = x + c * wristX - sn * (side * span * 0.52);
        const wy = y + sn * wristX + c * (side * span * 0.52);
        const tx = x + c * tipX - sn * (side * span * 0.96);
        const ty = y + sn * tipX + c * (side * span * 0.96);

        ctx.moveTo(nx, ny);
        ctx.quadraticCurveTo(wx, wy, tx, ty);
      }
      ctx.stroke();
    }

    _drawInteractiveEntity(ctx, sim) {
      const ptr = sim.pointer;
      if (!ptr || !ptr.active) return;

      const mode = sim.params.mode;
      if (mode === 'predator') {
        this._drawPredatorHawk(ctx, ptr);
      } else if (mode === 'attractor') {
        this._drawAttractorLantern(ctx, ptr);
      }
    }

    _drawPredatorHawk(ctx, ptr) {
      const x = ptr.smoothedX;
      const y = ptr.smoothedY;
      const ang = ptr.heading;
      const t = this._time;
      const wingS = 1 + Math.sin(ptr.wingPhase) * 0.09;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);

      // Subtle dual slipstream wake ribbons trailing behind hawk
      ctx.strokeStyle = 'rgba(244,186,162,0.14)';
      ctx.lineWidth = 1.1;
      ctx.lineCap = 'round';
      for (let side = -1; side <= 1; side += 2) {
        const yOff = side * 19 * wingS;
        const sway = Math.sin(t * 7.5 + side) * 2.5;
        ctx.beginPath();
        ctx.moveTo(-14, yOff);
        ctx.quadraticCurveTo(-36, yOff + sway, -62, yOff * 0.72 - sway * 0.6);
        ctx.stroke();
      }

      // Restrained pulsing crimson-amber threat rings (world-centered around hawk)
      const wavePhase = (t * 0.62) % 1;
      const waveR = 26 + wavePhase * 86;
      const waveAlpha = (1 - wavePhase) * (1 - wavePhase) * 0.22;
      ctx.strokeStyle = 'rgba(226,96,86,' + waveAlpha.toFixed(3) + ')';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(0, 0, waveR, 0, TAU);
      ctx.stroke();

      const innerPulse = 0.5 + 0.5 * Math.sin(t * 3.4);
      const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, 42);
      aura.addColorStop(0, 'rgba(218,86,78,' + (0.14 + innerPulse * 0.05).toFixed(3) + ')');
      aura.addColorStop(0.6, 'rgba(212,110,82,0.05)');
      aura.addColorStop(1, 'rgba(212,110,82,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(232,108,90,' + (0.28 + innerPulse * 0.12).toFixed(3) + ')';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.arc(0, 0, 27 + innerPulse * 2, 0, TAU);
      ctx.stroke();

      // Broad soaring falcon/hawk silhouette with notched primary feathers
      const s = 13.8;
      const sp = 2.08 * s * wingS;
      ctx.beginPath();
      // Hooked beak/head
      ctx.moveTo(1.52 * s, 0);
      ctx.quadraticCurveTo(1.12 * s, -0.22 * s, 0.72 * s, -0.28 * s);
      // Upper broad leading edge curving to swept wrist & falcon wingtip
      ctx.bezierCurveTo(0.66 * s, -0.95 * s * wingS, 0.44 * s, -sp * 0.78, -0.06 * s, -sp);
      // Three subtle notched primary wingtip feathers (upper wing)
      ctx.lineTo(-0.34 * s, -sp * 0.90);
      ctx.lineTo(-0.24 * s, -sp * 0.79);
      ctx.lineTo(-0.56 * s, -sp * 0.74);
      ctx.lineTo(-0.42 * s, -sp * 0.62);
      ctx.lineTo(-0.68 * s, -sp * 0.56);
      // Swept inner trailing edge back to flank
      ctx.quadraticCurveTo(-0.74 * s, -0.44 * s * wingS, -0.58 * s, -0.24 * s);
      // Wedge/fan tail
      ctx.lineTo(-1.58 * s, -0.42 * s);
      ctx.quadraticCurveTo(-1.72 * s, 0, -1.58 * s, 0.42 * s);
      // Lower flank
      ctx.lineTo(-0.58 * s, 0.24 * s);
      // Lower trailing edge + three notched primary feathers
      ctx.quadraticCurveTo(-0.74 * s, 0.44 * s * wingS, -0.68 * s, sp * 0.56);
      ctx.lineTo(-0.42 * s, sp * 0.62);
      ctx.lineTo(-0.56 * s, sp * 0.74);
      ctx.lineTo(-0.24 * s, sp * 0.79);
      ctx.lineTo(-0.34 * s, sp * 0.90);
      ctx.lineTo(-0.06 * s, sp);
      // Lower leading edge back to shoulder & beak
      ctx.bezierCurveTo(0.44 * s, sp * 0.78, 0.66 * s, 0.95 * s * wingS, 0.72 * s, 0.28 * s);
      ctx.quadraticCurveTo(1.12 * s, 0.22 * s, 1.52 * s, 0);
      ctx.closePath();

      ctx.fillStyle = '#140c18';
      ctx.fill();
      ctx.strokeStyle = 'rgba(235,126,96,0.58)';
      ctx.lineWidth = 1.15;
      ctx.stroke();

      // Subtle warm crimson highlight crest along dorsal wing leading edges
      ctx.strokeStyle = 'rgba(255,176,138,0.34)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(1.12 * s, 0);
      ctx.quadraticCurveTo(0.55 * s, -0.82 * s * wingS, 0.02 * s, -sp * 0.92);
      ctx.moveTo(1.12 * s, 0);
      ctx.quadraticCurveTo(0.55 * s, 0.82 * s * wingS, 0.02 * s, sp * 0.92);
      ctx.stroke();

      ctx.restore();
    }

    _drawAttractorLantern(ctx, ptr) {
      const x = ptr.x;
      const y = ptr.y;
      const t = this._time;
      const breathe = 0.5 + 0.5 * Math.sin(t * 2.4);

      ctx.save();
      ctx.translate(x, y);

      // Warm golden atmospheric glow halo
      const outerR = 112 + breathe * 14;
      const outerGlow = ctx.createRadialGradient(0, 0, 4, 0, 0, outerR);
      outerGlow.addColorStop(0.0, 'rgba(255,228,162,0.30)');
      outerGlow.addColorStop(0.28, 'rgba(246,192,118,0.14)');
      outerGlow.addColorStop(0.62, 'rgba(224,148,96,0.05)');
      outerGlow.addColorStop(1.0, 'rgba(224,148,96,0)');
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, TAU);
      ctx.fill();

      // Concentric breathing ripples
      for (let k = 0; k < 3; k++) {
        const rp = (t * 0.42 + k / 3) % 1;
        const rr = 16 + rp * 82;
        const ra = (1 - rp) * (1 - rp) * 0.30;
        ctx.strokeStyle = 'rgba(255,214,142,' + ra.toFixed(3) + ')';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.arc(0, 0, rr, 0, TAU);
        ctx.stroke();
      }

      // Subtle counter-clockwise orbital vortex arcs matching physics swirl
      ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        const orbR = 46 + k * 19;
        const baseA = -t * (0.95 - k * 0.16) + k * 2.094;
        ctx.strokeStyle = 'rgba(255,222,158,' + (0.24 - k * 0.05).toFixed(3) + ')';
        ctx.lineWidth = 1.15 - k * 0.18;
        ctx.beginPath();
        ctx.arc(0, 0, orbR, baseA, baseA + 0.92);
        ctx.stroke();

        // Tiny glowing firefly mote leading each arc
        const mx = Math.cos(baseA) * orbR;
        const my = Math.sin(baseA) * orbR;
        ctx.fillStyle = 'rgba(255,244,206,' + (0.68 - k * 0.14).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(mx, my, 1.9 - k * 0.3, 0, TAU);
        ctx.fill();
      }

      // Inner luminous lantern orb core
      const coreGlow = ctx.createRadialGradient(0, 0, 1.5, 0, 0, 22);
      coreGlow.addColorStop(0.0, 'rgba(255,250,232,0.96)');
      coreGlow.addColorStop(0.32, 'rgba(255,218,140,0.72)');
      coreGlow.addColorStop(0.70, 'rgba(238,162,98,0.22)');
      coreGlow.addColorStop(1.0, 'rgba(238,162,98,0)');
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#fff9e6';
      ctx.beginPath();
      ctx.arc(0, 0, 4.6 + breathe * 0.8, 0, TAU);
      ctx.fill();

      ctx.restore();
    }

    _drawDebugOverlay(ctx, sim, dbg) {
      const fx = dbg.x;
      const fy = dbg.y;
      const percR = dbg.perceptionRadius;
      const sepR = dbg.separationRadius;
      const hdg = dbg.heading;
      const fovRad = dbg.fovRad;
      const fullCircle = fovRad >= TAU - 0.02;
      const halfFov = fovRad * 0.5;
      const px = sim.px;
      const py = sim.py;

      ctx.save();

      // 1. Forward FOV sector tint & dimmed blind-spot wedge
      if (!fullCircle) {
        // Blind spot wedge behind focal bird
        ctx.fillStyle = 'rgba(10,14,32,0.32)';
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.arc(fx, fy, percR, hdg + halfFov, hdg + TAU - halfFov, false);
        ctx.closePath();
        ctx.fill();

        // Soft cyan-tinted forward perception sector
        const fovGrad = ctx.createRadialGradient(fx, fy, sepR * 0.6, fx, fy, percR);
        fovGrad.addColorStop(0, 'rgba(78,205,196,0.03)');
        fovGrad.addColorStop(0.72, 'rgba(78,205,196,0.095)');
        fovGrad.addColorStop(1, 'rgba(110,214,234,0.14)');
        ctx.fillStyle = fovGrad;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.arc(fx, fy, percR, hdg - halfFov, hdg + halfFov, false);
        ctx.closePath();
        ctx.fill();

        // FOV boundary edge rays
        ctx.strokeStyle = 'rgba(128,226,226,0.58)';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + Math.cos(hdg - halfFov) * percR, fy + Math.sin(hdg - halfFov) * percR);
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + Math.cos(hdg + halfFov) * percR, fy + Math.sin(hdg + halfFov) * percR);
        ctx.stroke();
      } else {
        const fovGrad = ctx.createRadialGradient(fx, fy, sepR * 0.6, fx, fy, percR);
        fovGrad.addColorStop(0, 'rgba(78,205,196,0.03)');
        fovGrad.addColorStop(1, 'rgba(110,214,234,0.11)');
        ctx.fillStyle = fovGrad;
        ctx.beginPath();
        ctx.arc(fx, fy, percR, 0, TAU);
        ctx.fill();
      }

      // 2. Outer perception radius dashed circle (cool cyan-blue)
      ctx.strokeStyle = 'rgba(112,208,236,0.56)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(fx, fy, percR, 0, TAU);
      ctx.stroke();

      // 3. Inner separation radius dashed circle (warm coral-red)
      ctx.fillStyle = 'rgba(255,107,107,0.06)';
      ctx.beginPath();
      ctx.arc(fx, fy, sepR, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,107,107,0.68)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(fx, fy, sepR, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);

      // 4. Neighbor tethers (batched)
      const neighbors = dbg.neighbors;
      if (neighbors && neighbors.length > 0) {
        ctx.strokeStyle = 'rgba(192,226,255,0.28)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        for (let k = 0; k < neighbors.length; k++) {
          const j = neighbors[k];
          ctx.moveTo(fx, fy);
          ctx.lineTo(px[j], py[j]);
        }
        ctx.stroke();

        ctx.fillStyle = 'rgba(186,232,255,0.78)';
        ctx.beginPath();
        for (let k = 0; k < neighbors.length; k++) {
          const j = neighbors[k];
          const nx = px[j];
          const ny = py[j];
          ctx.moveTo(nx + 2.4, ny);
          ctx.arc(nx, ny, 2.4, 0, TAU);
        }
        ctx.fill();
      }

      // Close neighbors triggering separation (warm coral tethers + rings)
      const closeNeighbors = dbg.closeNeighbors;
      if (closeNeighbors && closeNeighbors.length > 0) {
        ctx.strokeStyle = 'rgba(255,114,114,0.66)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let k = 0; k < closeNeighbors.length; k++) {
          const j = closeNeighbors[k];
          ctx.moveTo(fx, fy);
          ctx.lineTo(px[j], py[j]);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,134,134,0.92)';
        ctx.fillStyle = 'rgba(255,107,107,0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let k = 0; k < closeNeighbors.length; k++) {
          const j = closeNeighbors[k];
          const nx = px[j];
          const ny = py[j];
          ctx.moveTo(nx + 4.2, ny);
          ctx.arc(nx, ny, 4.2, 0, TAU);
        }
        ctx.fill();
        ctx.stroke();
      }

      // 5. Cohesion centroid (emerald diamond + ring + subtle dashed tether)
      const cc = dbg.cohesionCenter;
      if (cc) {
        ctx.strokeStyle = 'rgba(52,211,153,0.45)';
        ctx.lineWidth = 1.05;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(cc.x, cc.y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = 'rgba(52,211,153,0.90)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(cc.x, cc.y, 7.5, 0, TAU);
        ctx.stroke();

        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.moveTo(cc.x, cc.y - 4.4);
        ctx.lineTo(cc.x + 4.4, cc.y);
        ctx.lineTo(cc.x, cc.y + 4.4);
        ctx.lineTo(cc.x - 4.4, cc.y);
        ctx.closePath();
        ctx.fill();
      }

      // 6. Focal bird luminous halo (unmistakable inside 500-bird cloud)
      const pulse = 0.5 + 0.5 * Math.sin(this._time * 5.0);
      const focalGlow = ctx.createRadialGradient(fx, fy, 3, fx, fy, 20 + pulse * 3);
      focalGlow.addColorStop(0, 'rgba(248,250,252,0.46)');
      focalGlow.addColorStop(0.5, 'rgba(116,220,234,0.22)');
      focalGlow.addColorStop(1, 'rgba(116,220,234,0)');
      ctx.fillStyle = focalGlow;
      ctx.beginPath();
      ctx.arc(fx, fy, 20 + pulse * 3, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(248,250,252,0.92)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(fx, fy, 9.5 + pulse * 1.4, 0, TAU);
      ctx.stroke();

      // Tiny bright dot marking exact center of focal bird
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, TAU);
      ctx.fill();

      // 7. Color-coded force & velocity vector arrows + non-overlapping pill labels
      const maxForceRef = Math.max(0.05, 0.145 * (sim.params.maxSpeed / 4.2));
      const forceScale = 44 / maxForceRef;
      const forces = dbg.forces;
      let labelCount = 0;
      const slots = this._labelSlots;

      ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Velocity arrow (crisp white directional arrow)
      if (dbg.speed > 0.05) {
        const vx = dbg.vx;
        const vy = dbg.vy;
        const vLen = clamp(dbg.speed * 13.5, 32, 92);
        const dirX = vx / dbg.speed;
        const dirY = vy / dbg.speed;
        const ex = fx + dirX * vLen;
        const ey = fy + dirY * vLen;
        this._drawVectorArrow(ctx, fx, fy, ex, ey, '#f8fafc', 2.0, false);

        const sl = slots[labelCount++];
        sl.text = '速度 Vel';
        sl.color = '#f8fafc';
        sl.x = ex + dirX * 28;
        sl.y = ey + dirY * 14;
        sl.w = ctx.measureText(sl.text).width + 12;
      }

      // Force arrows
      const defs = this._arrowDefs;
      for (let d = 0; d < defs.length; d++) {
        const def = defs[d];
        const vec = forces[def.key];
        if (!vec) continue;
        const mag = Math.hypot(vec.x, vec.y);
        const eps = def.key === 'boundary' || def.key === 'interaction' ? 0.004 : 0.0018;
        if (mag <= eps) continue;

        const rawLen = mag * forceScale;
        const len = clamp(rawLen, 22, 96);
        const dirX = vec.x / mag;
        const dirY = vec.y / mag;
        const ex = fx + dirX * len;
        const ey = fy + dirY * len;

        this._drawVectorArrow(ctx, fx, fy, ex, ey, def.color, def.width, def.dashed);

        if (labelCount < slots.length) {
          const sl = slots[labelCount++];
          sl.text = def.label;
          sl.color = def.color;
          sl.x = ex + dirX * 28;
          sl.y = ey + dirY * 15;
          sl.w = ctx.measureText(sl.text).width + 12;
        }
      }

      // Gentle vertical collision nudge so labels stay crisp and legible
      const pillH = 18;
      for (let i = 0; i < labelCount; i++) {
        const a = slots[i];
        a.x = clamp(a.x, a.w * 0.5 + 8, this.width - a.w * 0.5 - 8);
        a.y = clamp(a.y, pillH * 0.5 + 8, this.height - pillH * 0.5 - 8);
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < labelCount; i++) {
          for (let j = i + 1; j < labelCount; j++) {
            const a = slots[i];
            const b = slots[j];
            const minDX = (a.w + b.w) * 0.5 + 4;
            const dx = Math.abs(a.x - b.x);
            const dy = a.y - b.y;
            if (dx < minDX && Math.abs(dy) < pillH + 3) {
              const push = ((pillH + 3) - Math.abs(dy)) * 0.5 + 0.5;
              if (dy >= 0) {
                a.y += push;
                b.y -= push;
              } else {
                a.y -= push;
                b.y += push;
              }
            }
          }
        }
      }
      for (let i = 0; i < labelCount; i++) {
        const a = slots[i];
        a.y = clamp(a.y, pillH * 0.5 + 8, this.height - pillH * 0.5 - 8);
      }

      // Draw tiny pill badges
      for (let i = 0; i < labelCount; i++) {
        const sl = slots[i];
        const px0 = sl.x - sl.w * 0.5;
        const py0 = sl.y - pillH * 0.5;
        traceRoundRect(ctx, px0, py0, sl.w, pillH, 9);
        ctx.fillStyle = 'rgba(11,15,32,0.82)';
        ctx.fill();
        ctx.strokeStyle = sl.color;
        ctx.globalAlpha = 0.72;
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.fillStyle = sl.color;
        ctx.fillText(sl.text, sl.x, sl.y + 0.5);
      }

      ctx.restore();
    }

    _drawVectorArrow(ctx, x1, y1, x2, y2, color, lineWidth, dashed) {
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 6) return;
      const ux = dx / len;
      const uy = dy / len;
      const headLen = 7 + lineWidth * 1.4;
      const headW = 3.2 + lineWidth * 0.75;
      const shaftEndX = x2 - ux * (headLen * 0.72);
      const shaftEndY = y2 - uy * (headLen * 0.72);

      // Subtle dark backing stroke for effortless contrast over bright horizon or dense cloud
      ctx.strokeStyle = 'rgba(8,10,22,0.45)';
      ctx.lineWidth = lineWidth + 2.0;
      ctx.lineCap = 'round';
      ctx.setLineDash(dashed ? [5, 4] : []);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(shaftEndX, shaftEndY);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(shaftEndX, shaftEndY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Filled crisp arrowhead
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - ux * headLen - uy * headW, y2 - uy * headLen + ux * headW);
      ctx.lineTo(x2 - ux * headLen + uy * headW, y2 - uy * headLen - ux * headW);
      ctx.closePath();
      ctx.fill();
    }

    dispose() {
      this._disposed = true;
      const release = (c) => {
        if (c) {
          c.width = 0;
          c.height = 0;
        }
      };
      release(this._skyCanvas);
      release(this._horizonFarCanvas);
      release(this._horizonNearCanvas);
      release(this._grainPatternCanvas);
      if (this._cloudSprites) {
        for (let i = 0; i < this._cloudSprites.length; i++) {
          release(this._cloudSprites[i]);
        }
        this._cloudSprites.length = 0;
      }
      this._skyCanvas = null;
      this._horizonFarCanvas = null;
      this._horizonNearCanvas = null;
      this._grainPatternCanvas = null;
    }
  }

  global.MurmurationRenderer = MurmurationRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
