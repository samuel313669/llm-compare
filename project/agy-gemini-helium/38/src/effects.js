/* Canvas juice, particles, shockwave rings, popups, screen shake, hitstop & jelly springs. */
(function (global) {
  'use strict';

  const MAX_PARTICLES = 360;
  const MAX_RINGS = 28;
  const MAX_POPUPS = 32;
  const GRAND_SLAM_HITSTOP = 0.055;

  const CONFETTI_COLORS = Object.freeze([
    '#FF4E68',
    '#FFD84D',
    '#38D158',
    '#FF9A2E',
    '#57C7FF',
    '#C070FF',
    '#FFFFFF',
  ]);

  const STAR_COLORS = Object.freeze(['#FFE86E', '#FFFFFF', '#FFD13A', '#8BFF99']);

  const FONT_FAMILY =
    '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Rounded Mplus 1c", system-ui, sans-serif';

  let cachedConfig = null;
  function getConfig() {
    if (global.SuikaConfig) return global.SuikaConfig;
    if (cachedConfig) return cachedConfig;
    if (typeof require === 'function') {
      try {
        cachedConfig = require('./fruits.js');
        return cachedConfig;
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  function getFruitMeta(level) {
    const cfg = getConfig();
    if (cfg && typeof cfg.getFruitDef === 'function') {
      return cfg.getFruitDef(level);
    }
    return {
      level: level || 1,
      radius: 16 + Math.max(0, (level || 1) - 1) * 7,
      bodyColor: '#FF9824',
      juiceColors: ['#FF9824', '#FFD170', '#FFFFFF'],
      seedColor: null,
    };
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function pick(arr) {
    return arr[(Math.random() * arr.length) | 0];
  }

  function easeOutBack(t) {
    const c1 = 1.85;
    const c3 = c1 + 1;
    const u = clamp(t, 0, 1) - 1;
    return 1 + c3 * u * u * u + c1 * u * u;
  }

  function drawFourPointStar(ctx, x, y, outerR, innerR, rotation) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / 4;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  class EffectsManager {
    constructor() {
      this._droplets = [];
      this._seeds = [];
      this._confetti = [];
      this._stars = [];
      this._rings = [];
      this._popups = [];
      this._jellies = new Map();

      this._shakeAmp = 0;
      this._shakeMaxAmp = 0;
      this._shakeTimer = 0;
      this._shakeDuration = 0;
      this._shakeFreq = 46;
      this._shakeX = 0;
      this._shakeY = 0;

      this._hitstop = 0;
    }

    reset() {
      this._droplets.length = 0;
      this._seeds.length = 0;
      this._confetti.length = 0;
      this._stars.length = 0;
      this._rings.length = 0;
      this._popups.length = 0;
      this._jellies.clear();

      this._shakeAmp = 0;
      this._shakeMaxAmp = 0;
      this._shakeTimer = 0;
      this._shakeDuration = 0;
      this._shakeX = 0;
      this._shakeY = 0;

      this._hitstop = 0;
    }

    _particleCount() {
      return (
        this._droplets.length +
        this._seeds.length +
        this._confetti.length +
        this._stars.length
      );
    }

    _makeRoomForParticles(needed) {
      let overflow = this._particleCount() + needed - MAX_PARTICLES;
      while (overflow > 0) {
        if (this._droplets.length > 0) {
          this._droplets.shift();
        } else if (this._confetti.length > 0) {
          this._confetti.shift();
        } else if (this._seeds.length > 0) {
          this._seeds.shift();
        } else if (this._stars.length > 0) {
          this._stars.shift();
        } else {
          break;
        }
        overflow--;
      }
    }

    _pushRing(ring) {
      if (this._rings.length >= MAX_RINGS) {
        this._rings.shift();
      }
      this._rings.push(ring);
    }

    _pushPopup(popup) {
      if (this._popups.length >= MAX_POPUPS) {
        this._popups.shift();
      }
      this._popups.push(popup);
    }

    _triggerShake(amplitude, duration, freq) {
      if (amplitude >= this._shakeAmp || this._shakeTimer <= 0) {
        this._shakeAmp = amplitude;
        this._shakeMaxAmp = amplitude;
        this._shakeDuration = duration;
        this._shakeTimer = duration;
        this._shakeFreq = freq || 46;
        // Apply immediate punch offset so frame 0 (including hitstop) feels alive.
        const angle = Math.random() * Math.PI * 2;
        this._shakeX = Math.cos(angle) * amplitude * 0.85;
        this._shakeY = Math.sin(angle) * amplitude * 0.85;
      } else {
        this._shakeAmp = Math.min(18, Math.max(this._shakeAmp, amplitude * 0.9));
        this._shakeMaxAmp = Math.max(this._shakeMaxAmp, this._shakeAmp);
        this._shakeTimer = Math.max(this._shakeTimer, duration * 0.8);
      }
    }

    spawnMergeBurst(x, y, level, combo, score) {
      const lv = clamp(Number(level) || 1, 1, 11);
      const cb = Math.max(1, Number(combo) || 1);
      const sc = Number(score) || 0;
      const def = getFruitMeta(lv);
      const r = def.radius || 24;
      const colors =
        def.juiceColors && def.juiceColors.length > 0
          ? def.juiceColors
          : [def.bodyColor || '#FF9824'];
      const primaryColor = colors[0];
      const accentColor = colors[Math.min(2, colors.length - 1)];

      // 1. Soft radial splash halo + translucent expanding shockwave ring
      this._pushRing({
        kind: 'halo',
        x,
        y,
        delay: 0,
        age: 0,
        life: 0.34 + lv * 0.015,
        startR: r * 0.35,
        endR: r * 1.95,
        color: primaryColor,
        accentColor,
        alpha: 0.42,
        lineWidth: 0,
      });
      this._pushRing({
        kind: 'ring',
        x,
        y,
        delay: 0,
        age: 0,
        life: 0.36 + lv * 0.014,
        startR: r * 0.55,
        endR: r * 2.25,
        color: primaryColor,
        accentColor,
        alpha: 0.72,
        lineWidth: 4.5 + lv * 0.45,
      });

      // 2. Fruit-colored juice splash droplets
      const dropletCount = Math.min(34, 11 + lv * 2);
      const seedCount = def.seedColor ? (lv >= 10 ? 7 : 4) : 0;
      const starCount = lv >= 7 || cb >= 3 ? Math.min(7, 2 + (lv >= 9 ? 2 : 0) + (cb >= 3 ? 2 : 0)) : 0;
      this._makeRoomForParticles(dropletCount + seedCount + starCount);

      for (let i = 0; i < dropletCount; i++) {
        const angle = (Math.PI * 2 * i) / dropletCount + (Math.random() - 0.5) * 0.42;
        const speed = (105 + Math.random() * 190) * (0.78 + lv * 0.048);
        const startDist = r * (0.2 + Math.random() * 0.35);
        const size = (2.6 + Math.random() * 4.4) * (0.85 + lv * 0.05);
        this._droplets.push({
          x: x + Math.cos(angle) * startDist,
          y: y + Math.sin(angle) * startDist,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (40 + Math.random() * 85),
          radius: size,
          color: pick(colors),
          age: 0,
          life: 0.42 + Math.random() * 0.36,
          gravity: 690 + Math.random() * 240,
          drag: 2.1 + Math.random() * 1.1,
          gloss: size >= 2.8,
        });
      }

      // 3. Optional fruit seeds (kiwi / tomato / half_watermelon / watermelon)
      if (seedCount > 0) {
        for (let i = 0; i < seedCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 135 + Math.random() * 185;
          this._seeds.push({
            x: x + Math.cos(angle) * r * 0.3,
            y: y + Math.sin(angle) * r * 0.3,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - (80 + Math.random() * 90),
            w: 2.4 + (lv >= 10 ? 1.1 : 0.4),
            h: 4.5 + (lv >= 10 ? 2.1 : 0.8),
            angle: Math.random() * Math.PI * 2,
            spin: (Math.random() - 0.5) * 18,
            color: def.seedColor,
            age: 0,
            life: 0.62 + Math.random() * 0.35,
            gravity: 780,
          });
        }
      }

      // 4. Accent sparkle stars for big fruits or combo >= 3
      for (let i = 0; i < starCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 65 + Math.random() * 125;
        this._stars.push({
          x: x + Math.cos(angle) * r * 0.45,
          y: y + Math.sin(angle) * r * 0.45,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 45,
          size: 5 + Math.random() * 5.5,
          rotation: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 5.5,
          phase: Math.random() * Math.PI * 2,
          color: pick(STAR_COLORS),
          age: 0,
          life: 0.55 + Math.random() * 0.28,
        });
      }

      // 5. Floating score popup
      if (sc > 0) {
        const fontSize = Math.round(clamp(20 + lv * 1.35 + (cb >= 2 ? 2 : 0), 20, 38));
        this._pushPopup({
          kind: 'score',
          text: `+${sc}`,
          x,
          y: y - r * 0.32,
          vy: -68 - Math.min(28, lv * 2.2),
          fontSize,
          fill: lv >= 9 ? '#FFF2A6' : '#FFFFFF',
          stroke: lv >= 9 ? '#7C3900' : '#3C2314',
          strokeWidth: Math.max(4, fontSize * 0.2),
          age: 0,
          life: 0.92 + Math.min(0.28, lv * 0.025),
          delay: 0,
        });
      }

      // 6. Bold warm glowing Combo xN! floating callout
      if (cb >= 2) {
        const comboSize = Math.round(clamp(23 + Math.min(cb, 8) * 2.1, 24, 42));
        const fill =
          cb >= 6 ? '#FF6B9E' : cb >= 4 ? '#FFAE2B' : '#FFE45E';
        const stroke = cb >= 6 ? '#61102B' : '#6B2F00';
        this._pushPopup({
          kind: 'combo',
          text: `Combo x${cb}!`,
          x: x + (Math.random() - 0.5) * 14,
          y: y - r * 0.62 - 28,
          vy: -56,
          fontSize: comboSize,
          fill,
          stroke,
          glowColor: cb >= 6 ? 'rgba(255, 86, 150, 0.52)' : 'rgba(255, 194, 48, 0.58)',
          strokeWidth: Math.max(4.5, comboSize * 0.22),
          age: 0,
          life: 1.15,
          delay: 0,
        });
      }

      // 7. Subtle micro screen shake for level >= 7 (stronger on 9-10)
      if (lv >= 7) {
        const baseAmp =
          lv >= 11 ? 9.0 : lv === 10 ? 7.4 : lv === 9 ? 5.2 : lv === 8 ? 3.4 : 2.2;
        const amp = baseAmp + (cb >= 4 ? 1.2 : 0);
        this._triggerShake(amp, 0.16 + (lv - 7) * 0.04, 48);
      }
    }

    spawnGrandSlam(x, y, score) {
      const sc = Number(score) || 4096;
      const melon = getFruitMeta(11);
      const juiceColors =
        melon.juiceColors && melon.juiceColors.length > 0
          ? melon.juiceColors
          : ['#FF4E68', '#38B349', '#FFD84D', '#7CE374'];

      // 1. Short crisp hitstop + energetic damped screen shake
      this._hitstop = Math.max(this._hitstop, GRAND_SLAM_HITSTOP);
      this._triggerShake(14, 0.56, 44);

      // 2. Three staggered golden-emerald shockwave sunburst rings + warm flash halo
      this._pushRing({
        kind: 'halo',
        x,
        y,
        delay: 0,
        age: 0,
        life: 0.62,
        startR: 32,
        endR: 280,
        color: '#FFE86E',
        accentColor: '#38D158',
        alpha: 0.68,
        lineWidth: 0,
      });

      const burstSpecs = [
        { delay: 0, color: '#FFD84D', accent: '#FFF6B3', endR: 255, life: 0.62, width: 11, rays: 14 },
        { delay: 0.085, color: '#38C858', accent: '#A8FF9E', endR: 305, life: 0.72, width: 9, rays: 12 },
        { delay: 0.175, color: '#FF5470', accent: '#FFE680', endR: 345, life: 0.82, width: 7, rays: 16 },
      ];
      for (let i = 0; i < burstSpecs.length; i++) {
        const s = burstSpecs[i];
        this._pushRing({
          kind: 'sunburst',
          x,
          y,
          delay: s.delay,
          age: 0,
          life: s.life,
          startR: 28,
          endR: s.endR,
          color: s.color,
          accentColor: s.accent,
          alpha: 0.9,
          lineWidth: s.width,
          rays: s.rays,
        });
      }

      // 3. Rich burst of watermelon juice droplets + shiny seeds + confetti ribbons + golden stars
      const dropletCount = 46;
      const seedCount = 16;
      const confettiCount = 42;
      const starCount = 22;
      this._makeRoomForParticles(dropletCount + seedCount + confettiCount + starCount);

      for (let i = 0; i < dropletCount; i++) {
        const angle = (Math.PI * 2 * i) / dropletCount + (Math.random() - 0.5) * 0.28;
        const speed = 150 + Math.random() * 360;
        const size = 4 + Math.random() * 6.5;
        this._droplets.push({
          x: x + Math.cos(angle) * (18 + Math.random() * 24),
          y: y + Math.sin(angle) * (18 + Math.random() * 24),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (90 + Math.random() * 140),
          radius: size,
          color: pick(juiceColors),
          age: 0,
          life: 0.72 + Math.random() * 0.52,
          gravity: 740 + Math.random() * 220,
          drag: 1.85 + Math.random() * 0.9,
          gloss: true,
        });
      }

      for (let i = 0; i < seedCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 180 + Math.random() * 280;
        this._seeds.push({
          x: x + Math.cos(angle) * 24,
          y: y + Math.sin(angle) * 24,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (110 + Math.random() * 130),
          w: 3.4,
          h: 6.8,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 20,
          color: melon.seedColor || '#241B1E',
          age: 0,
          life: 0.95 + Math.random() * 0.48,
          gravity: 760,
        });
      }

      for (let i = 0; i < confettiCount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 140 + Math.random() * 320;
        this._confetti.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (160 + Math.random() * 180),
          w: 7 + Math.random() * 6,
          h: 3.8 + Math.random() * 2.8,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 10,
          flipPhase: Math.random() * Math.PI * 2,
          flipSpeed: 7 + Math.random() * 8,
          swayPhase: Math.random() * Math.PI * 2,
          swayAmp: 38 + Math.random() * 44,
          color: pick(CONFETTI_COLORS),
          age: 0,
          life: 1.5 + Math.random() * 0.95,
          gravity: 240 + Math.random() * 120,
          drag: 2.3,
        });
      }

      for (let i = 0; i < starCount; i++) {
        const angle = (Math.PI * 2 * i) / starCount + (Math.random() - 0.5) * 0.25;
        const speed = 120 + Math.random() * 240;
        this._stars.push({
          x: x + Math.cos(angle) * 22,
          y: y + Math.sin(angle) * 22,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (60 + Math.random() * 80),
          size: 8 + Math.random() * 9,
          rotation: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 6,
          phase: Math.random() * Math.PI * 2,
          color: pick(STAR_COLORS),
          age: 0,
          life: 0.9 + Math.random() * 0.65,
        });
      }

      // 4. Bold celebratory floating banner
      this._pushPopup({
        kind: 'banner',
        text: '终极爆瓜大满贯!',
        x,
        y: y - 34,
        vy: -36,
        fontSize: 34,
        fill: '#FFE85E',
        stroke: '#134D1E',
        glowColor: 'rgba(255, 224, 72, 0.7)',
        strokeWidth: 7,
        age: 0,
        life: 2.1,
        delay: 0,
      });

      this._pushPopup({
        kind: 'banner_sub',
        text: `+${sc}  ×2暴击!`,
        x,
        y: y + 12,
        vy: -30,
        fontSize: 27,
        fill: '#FFFFFF',
        stroke: '#A3142C',
        glowColor: 'rgba(255, 84, 112, 0.58)',
        strokeWidth: 5.5,
        age: 0,
        life: 1.95,
        delay: 0.08,
      });
    }

    spawnDropPuff(x, y, level) {
      const lv = clamp(Number(level) || 1, 1, 11);
      const r = 10 + lv * 2.4;
      this._pushRing({
        kind: 'puff',
        x,
        y,
        delay: 0,
        age: 0,
        life: 0.24,
        startR: r * 0.35,
        endR: r * 1.45,
        color: '#FFF4DE',
        accentColor: '#FFFFFF',
        alpha: 0.52,
        lineWidth: 2.6 + lv * 0.16,
      });
    }

    triggerJelly(bodyId, sx, sy) {
      if (bodyId === undefined || bodyId === null) return;
      const targetSx = clamp(Number.isFinite(sx) ? sx : 1.18, 0.55, 1.6);
      const targetSy = clamp(Number.isFinite(sy) ? sy : 0.84, 0.55, 1.6);
      const existing = this._jellies.get(bodyId);
      if (existing) {
        existing.sx = targetSx;
        existing.sy = targetSy;
        existing.vx *= 0.25;
        existing.vy *= 0.25;
      } else {
        this._jellies.set(bodyId, {
          sx: targetSx,
          sy: targetSy,
          vx: 0,
          vy: 0,
        });
      }
    }

    getJellyScale(bodyId) {
      const j = this._jellies.get(bodyId);
      if (!j) return { scaleX: 1, scaleY: 1 };
      return { scaleX: j.sx, scaleY: j.sy };
    }

    pruneJellies(activeBodyIds) {
      if (!activeBodyIds) return;
      const activeSet =
        activeBodyIds instanceof Set ? activeBodyIds : new Set(activeBodyIds);
      for (const id of this._jellies.keys()) {
        if (!activeSet.has(id)) {
          this._jellies.delete(id);
        }
      }
    }

    getShakeOffset() {
      return { x: this._shakeX, y: this._shakeY };
    }

    getStats() {
      return {
        particles: this._particleCount(),
        rings: this._rings.length,
        popups: this._popups.length,
        activeJellies: this._jellies.size,
        hitstopRemaining: this._hitstop,
        shaking: this._shakeTimer > 0 && this._shakeAmp > 0.05,
      };
    }

    step(dt) {
      const safeDt = !Number.isFinite(dt) || dt <= 0 ? 0 : Math.min(dt, 0.05);

      if (this._hitstop > 0) {
        this._hitstop = Math.max(0, this._hitstop - safeDt);
        // Slightly jitter punch offset during hitstop freeze for impact weight.
        if (this._shakeTimer > 0 && this._shakeAmp > 0.1) {
          this._shakeX = (Math.random() - 0.5) * 1.9 * this._shakeAmp;
          this._shakeY = (Math.random() - 0.5) * 1.9 * this._shakeAmp;
        }
        return {
          hitstopActive: true,
          shakeX: this._shakeX,
          shakeY: this._shakeY,
        };
      }

      // 1. Screen shake decay (smooth damped harmonic wobble)
      if (this._shakeTimer > 0) {
        this._shakeTimer = Math.max(0, this._shakeTimer - safeDt);
        const progress =
          this._shakeDuration > 0 ? 1 - this._shakeTimer / this._shakeDuration : 1;
        const envelope = Math.pow(Math.max(0, 1 - progress), 2.1);
        this._shakeAmp = this._shakeMaxAmp * envelope;
        const phase = progress * this._shakeDuration * this._shakeFreq;
        this._shakeX = Math.sin(phase * 1.13) * this._shakeAmp;
        this._shakeY = Math.cos(phase * 1.47 + 0.6) * this._shakeAmp;
        if (this._shakeTimer <= 0 || this._shakeAmp < 0.05) {
          this._shakeTimer = 0;
          this._shakeAmp = 0;
          this._shakeX = 0;
          this._shakeY = 0;
        }
      } else {
        this._shakeX = 0;
        this._shakeY = 0;
      }

      // 2. Rings
      for (let i = this._rings.length - 1; i >= 0; i--) {
        const ring = this._rings[i];
        if (ring.delay > 0) {
          ring.delay -= safeDt;
          continue;
        }
        ring.age += safeDt;
        if (ring.age >= ring.life) {
          this._rings.splice(i, 1);
        }
      }

      // 3. Juice droplets
      for (let i = this._droplets.length - 1; i >= 0; i--) {
        const d = this._droplets[i];
        d.age += safeDt;
        if (d.age >= d.life) {
          this._droplets.splice(i, 1);
          continue;
        }
        const dragFactor = Math.max(0, 1 - d.drag * safeDt);
        d.vx *= dragFactor;
        d.vy = d.vy * dragFactor + d.gravity * safeDt;
        d.x += d.vx * safeDt;
        d.y += d.vy * safeDt;
      }

      // 4. Seeds
      for (let i = this._seeds.length - 1; i >= 0; i--) {
        const s = this._seeds[i];
        s.age += safeDt;
        if (s.age >= s.life) {
          this._seeds.splice(i, 1);
          continue;
        }
        s.vy += s.gravity * safeDt;
        s.vx *= Math.max(0, 1 - 1.1 * safeDt);
        s.x += s.vx * safeDt;
        s.y += s.vy * safeDt;
        s.angle += s.spin * safeDt;
      }

      // 5. Confetti ribbons
      for (let i = this._confetti.length - 1; i >= 0; i--) {
        const c = this._confetti[i];
        c.age += safeDt;
        if (c.age >= c.life) {
          this._confetti.splice(i, 1);
          continue;
        }
        const dragFactor = Math.max(0, 1 - c.drag * safeDt);
        c.vx *= dragFactor;
        c.vy = c.vy * dragFactor + c.gravity * safeDt;
        c.flipPhase += c.flipSpeed * safeDt;
        c.swayPhase += 5.2 * safeDt;
        c.x += (c.vx + Math.sin(c.swayPhase) * c.swayAmp) * safeDt;
        c.y += c.vy * safeDt;
        c.angle += c.spin * safeDt;
      }

      // 6. Sparkle stars
      for (let i = this._stars.length - 1; i >= 0; i--) {
        const st = this._stars[i];
        st.age += safeDt;
        if (st.age >= st.life) {
          this._stars.splice(i, 1);
          continue;
        }
        const dragFactor = Math.max(0, 1 - 2.6 * safeDt);
        st.vx *= dragFactor;
        st.vy *= dragFactor;
        st.x += st.vx * safeDt;
        st.y += st.vy * safeDt;
        st.rotation += st.spin * safeDt;
      }

      // 7. Floating popups & banners
      for (let i = this._popups.length - 1; i >= 0; i--) {
        const p = this._popups[i];
        if (p.delay > 0) {
          p.delay -= safeDt;
          continue;
        }
        p.age += safeDt;
        if (p.age >= p.life) {
          this._popups.splice(i, 1);
          continue;
        }
        p.y += p.vy * safeDt;
        p.vy *= Math.max(0, 1 - (p.kind === 'banner' || p.kind === 'banner_sub' ? 2.4 : 1.7) * safeDt);
      }

      // 8. Jelly damped spring-oscillators (2 sub-steps for crisp stability)
      if (this._jellies.size > 0 && safeDt > 0) {
        const subDt = safeDt * 0.5;
        const stiffness = 285;
        const damping = 13.5;
        for (const [id, j] of this._jellies.entries()) {
          for (let step = 0; step < 2; step++) {
            const ax = stiffness * (1 - j.sx) - damping * j.vx;
            const ay = stiffness * (1 - j.sy) - damping * j.vy;
            j.vx += ax * subDt;
            j.vy += ay * subDt;
            j.sx += j.vx * subDt;
            j.sy += j.vy * subDt;
          }
          j.sx = clamp(j.sx, 0.52, 1.62);
          j.sy = clamp(j.sy, 0.52, 1.62);
          if (
            Math.abs(j.sx - 1) < 0.002 &&
            Math.abs(j.sy - 1) < 0.002 &&
            Math.abs(j.vx) < 0.015 &&
            Math.abs(j.vy) < 0.015
          ) {
            this._jellies.delete(id);
          }
        }
      }

      return {
        hitstopActive: false,
        shakeX: this._shakeX,
        shakeY: this._shakeY,
      };
    }

    render(ctx) {
      if (!ctx) return;

      // 1. Splash halos, shockwave rings, sunbursts & drop puffs
      for (let i = 0; i < this._rings.length; i++) {
        const ring = this._rings[i];
        if (ring.delay > 0) continue;
        const t = clamp(ring.age / ring.life, 0, 1);
        const eased = 1 - Math.pow(1 - t, 3);
        const r = ring.startR + (ring.endR - ring.startR) * eased;
        const alpha = ring.alpha * (1 - t);
        if (alpha <= 0.01 || r <= 0.5) continue;

        ctx.save();
        if (ring.kind === 'halo') {
          ctx.globalAlpha = alpha;
          if (typeof ctx.createRadialGradient === 'function') {
            const grad = ctx.createRadialGradient(ring.x, ring.y, r * 0.08, ring.x, ring.y, r);
            grad.addColorStop(0, ring.accentColor || '#FFFFFF');
            grad.addColorStop(0.45, ring.color);
            grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = grad;
          } else {
            ctx.fillStyle = ring.color;
          }
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
          ctx.fill();
        } else if (ring.kind === 'sunburst') {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = Math.max(1.2, ring.lineWidth * (1 - t * 0.8));
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
          ctx.stroke();

          // Inner bright highlight rim
          ctx.strokeStyle = ring.accentColor || '#FFFFFF';
          ctx.lineWidth = Math.max(1, ring.lineWidth * 0.35 * (1 - t));
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, r * 0.94, 0, Math.PI * 2);
          ctx.stroke();

          // Radiating sunburst spikes
          const rayCount = ring.rays || 12;
          const innerRay = r * 0.78;
          const outerRay = r * 1.18;
          ctx.strokeStyle = ring.accentColor || ring.color;
          ctx.lineWidth = Math.max(1.5, 4.5 * (1 - t));
          ctx.lineCap = 'round';
          for (let j = 0; j < rayCount; j++) {
            const a = (Math.PI * 2 * j) / rayCount + t * 0.25;
            ctx.beginPath();
            ctx.moveTo(ring.x + Math.cos(a) * innerRay, ring.y + Math.sin(a) * innerRay);
            ctx.lineTo(ring.x + Math.cos(a) * outerRay, ring.y + Math.sin(a) * outerRay);
            ctx.stroke();
          }
        } else {
          // 'ring' or 'puff'
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = Math.max(0.8, ring.lineWidth * (1 - t * 0.82));
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Juice splash droplets (with specular gloss dot inside larger droplets)
      for (let i = 0; i < this._droplets.length; i++) {
        const d = this._droplets[i];
        const t = clamp(d.age / d.life, 0, 1);
        const scale = t < 0.15 ? 0.75 + (t / 0.15) * 0.25 : 1 - Math.pow((t - 0.15) / 0.85, 1.5);
        const curR = d.radius * Math.max(0.08, scale);
        const alpha = t < 0.65 ? 0.94 : 0.94 * (1 - (t - 0.65) / 0.35);
        if (alpha <= 0.02 || curR <= 0.4) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, curR, 0, Math.PI * 2);
        ctx.fill();

        if (d.gloss && curR >= 2.2) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
          ctx.beginPath();
          ctx.arc(d.x - curR * 0.3, d.y - curR * 0.3, curR * 0.28, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Fruit seeds
      for (let i = 0; i < this._seeds.length; i++) {
        const s = this._seeds[i];
        const t = clamp(s.age / s.life, 0, 1);
        const alpha = t < 0.72 ? 0.95 : 0.95 * (1 - (t - 0.72) / 0.28);
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, s.w * 0.5, s.h * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.beginPath();
        ctx.ellipse(-s.w * 0.14, -s.h * 0.14, s.w * 0.16, s.h * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 4. Fluttering confetti ribbons
      for (let i = 0; i < this._confetti.length; i++) {
        const c = this._confetti[i];
        const t = clamp(c.age / c.life, 0, 1);
        const alpha = t < 0.7 ? 0.96 : 0.96 * (1 - (t - 0.7) / 0.3);
        if (alpha <= 0.02) continue;

        const flipScale = Math.cos(c.flipPhase);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.angle);
        ctx.scale(1, Math.max(0.18, Math.abs(flipScale)));
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
        ctx.restore();
      }

      // 5. Twinkling 4-point star sparkles
      for (let i = 0; i < this._stars.length; i++) {
        const st = this._stars[i];
        const t = clamp(st.age / st.life, 0, 1);
        const twinkle = 0.65 + 0.35 * Math.sin(t * Math.PI * 5 + st.phase);
        const env = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
        const outerR = st.size * env * twinkle;
        if (outerR <= 0.5) continue;

        ctx.save();
        ctx.globalAlpha = clamp(env * 1.1, 0, 1);
        ctx.fillStyle = st.color;
        drawFourPointStar(ctx, st.x, st.y, outerR, outerR * 0.3, st.rotation);
        ctx.restore();
      }

      // 6. Outlined floating score, combo & grand-slam banners
      for (let i = 0; i < this._popups.length; i++) {
        const p = this._popups[i];
        if (p.delay > 0) continue;
        const t = clamp(p.age / p.life, 0, 1);

        const popInDur = p.kind === 'banner' || p.kind === 'banner_sub' ? 0.22 : 0.2;
        const scale =
          t < popInDur
            ? Math.max(0.15, easeOutBack(t / popInDur))
            : p.kind === 'banner'
              ? 1 + Math.sin((t - popInDur) * Math.PI * 4) * 0.045 * (1 - t)
              : 1;
        const alpha = t < 0.62 ? 1 : Math.max(0, 1 - (t - 0.62) / 0.38);
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;
        ctx.font = `900 ${p.fontSize}px ${FONT_FAMILY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;

        // Soft glow halo behind combo & grand-slam banners (fast, no heavy shadowBlur)
        if (p.glowColor) {
          ctx.strokeStyle = p.glowColor;
          ctx.lineWidth = p.strokeWidth * 2.1;
          ctx.strokeText(p.text, 0, 0);
        }

        // Crisp dark outline
        ctx.strokeStyle = p.stroke || '#3C2314';
        ctx.lineWidth = p.strokeWidth || 5;
        ctx.strokeText(p.text, 0, 0);

        // Bright readable fill
        ctx.fillStyle = p.fill || '#FFFFFF';
        ctx.fillText(p.text, 0, 0);
        ctx.restore();
      }
    }
  }

  const api = { EffectsManager };
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  global.SuikaEffects = api;
})(typeof window !== 'undefined' ? window : globalThis);
