(function (global) {
  'use strict';

  const Suika = (global.Suika = global.Suika || {});

  const TWO_PI = Math.PI * 2;
  const FONT_FAMILY =
    "'Fredoka', 'Nunito', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', system-ui, sans-serif";

  const GRAND_SLAM_JUICE_COLORS = Object.freeze([
    '#ff3b5c', // Ruby red
    '#ff6e84', // Bright ruby
    '#2dd46a', // Emerald green
    '#7ef2a1', // Mint emerald
    '#ffd43b', // Sunny gold
    '#fff08a', // Light gold
  ]);

  const CONFETTI_COLORS = Object.freeze([
    '#ff4764', // Ruby
    '#2dd46a', // Emerald
    '#ffd43b', // Gold
    '#ff8a3d', // Tangerine
    '#ff70a6', // Berry pink
    '#4cc9f0', // Sky cyan
    '#fff7d6', // Cream
  ]);

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function easeOutCubic(t) {
    const inv = 1 - clamp(t, 0, 1);
    return 1 - inv * inv * inv;
  }

  function easeOutBack(t) {
    const x = clamp(t, 0, 1);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const xm1 = x - 1;
    return 1 + c3 * xm1 * xm1 * xm1 + c1 * xm1 * xm1;
  }

  /**
   * Springy overshoot scale-in curve peaking around ~1.18 then settling smoothly to 1.0.
   */
  function springScaleIn(t) {
    const x = clamp(t, 0, 1);
    if (x < 0.55) {
      return lerp(0.32, 1.18, easeOutBack(x / 0.55));
    }
    const settle = (x - 0.55) / 0.45;
    return lerp(1.18, 1.0, easeOutCubic(settle));
  }

  /**
   * Universal rounded rectangle path (avoids reliance on newer ctx.roundRect).
   */
  function traceRoundedRect(ctx, x, y, w, h, radius) {
    const r = Math.min(radius, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  /**
   * Draws a cute plump 4-point hand-drawn sparkle star centered at (0, 0).
   */
  function traceFourPointStar(ctx, outerR, innerRatio) {
    const r = outerR;
    const w = r * (innerRatio != null ? innerRatio : 0.24);
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(w * 0.45, -w * 0.45, r, 0);
    ctx.quadraticCurveTo(w * 0.45, w * 0.45, 0, r);
    ctx.quadraticCurveTo(-w * 0.45, w * 0.45, -r, 0);
    ctx.quadraticCurveTo(-w * 0.45, -w * 0.45, 0, -r);
    ctx.closePath();
  }

  class VFXSystem {
    constructor() {
      this.particles = [];
      this.rings = [];
      this.popups = [];
      this.banners = [];
      this.shakeTime = 0;
      this.shakeDuration = 0;
      this.shakeIntensity = 0;
      this._shakePhase = 0.85;
      this._shakeSeed = 0.6;
    }

    reset() {
      this.particles = [];
      this.rings = [];
      this.popups = [];
      this.banners = [];
      this.shakeTime = 0;
      this.shakeDuration = 0;
      this.shakeIntensity = 0;
      this._shakePhase = 0.85;
      this._shakeSeed = 0.6;
    }

    /**
     * Spawns full juicy merge celebration VFX for a fruit synthesis or Double-Watermelon Grand Slam.
     * @param {{ x: number, y: number, level: number, scoreGain?: number, combo?: number, isGrandSlam?: boolean }} evt
     */
    spawnMergeEffect(evt) {
      if (!evt) return;
      const cfg = Suika.CONFIG || { CANVAS_WIDTH: 444, CANVAS_HEIGHT: 620 };
      const fruits = Suika.FRUITS || [];
      const maxIndex = Math.max(0, fruits.length - 1);
      const level = clamp(Math.floor(evt.level != null ? evt.level : 0), 0, maxIndex);
      const fruit = fruits[level] || {
        radius: 26,
        score: 2,
        color: '#ff8a1f',
        colorLight: '#ffc168',
        colorDark: '#cc5800',
        juiceColor: '#ff962e',
        outlineColor: '#7a3b10',
        hasSeeds: false,
        seedColor: '#241416',
      };

      const x = evt.x != null ? evt.x : cfg.CANVAS_WIDTH * 0.5;
      const y = evt.y != null ? evt.y : cfg.CANVAS_HEIGHT * 0.5;
      const scoreGain = evt.scoreGain != null ? evt.scoreGain : fruit.score || 0;
      const combo = evt.combo != null ? evt.combo : 1;
      const isGrandSlam = Boolean(evt.isGrandSlam);
      const isUltimateWatermelon = level === 10 && !isGrandSlam;
      const radius = fruit.radius || 26;

      // (a) Fruit-colored juice splash droplets
      this._spawnJuiceDroplets(x, y, level, fruit, radius, isGrandSlam);

      // (b) Cute 4-point hand-drawn sparkle stars (+ extra golden sparkles on Lv 11 Watermelon)
      this._spawnMergeSparkles(x, y, level, fruit, radius, combo, isGrandSlam, isUltimateWatermelon);

      // (c) Tumbling teardrop black seeds for seed-bearing fruits (Kiwi, Half Watermelon, Watermelon) or Grand Slam
      if (fruit.hasSeeds === true || isGrandSlam) {
        this._spawnSeeds(x, y, level, fruit, radius, isGrandSlam);
      }

      // (d) Expanding shockwave ring(s)
      this._spawnMergeRings(x, y, level, fruit, radius, isGrandSlam);

      // (e) Floating score popup
      if (scoreGain > 0) {
        this._spawnScorePopup(x, y, level, fruit, radius, scoreGain, combo, isGrandSlam);
      }

      // (f) Vibrant floating combo badge when combo >= 2
      if (combo >= 2) {
        this._spawnComboPopup(x, y, radius, combo);
      }

      // (g) Grand Slam celebratory confetti ribbons + centered prominent banner
      if (isGrandSlam) {
        this._spawnConfetti(x, y, 48, true);
        this._spawnBanner(
          'grand_slam',
          `🍉 终极爆瓜大满贯！双倍暴击 +${scoreGain}`,
          cfg.CANVAS_WIDTH * 0.5,
          178,
          2.45
        );
      }

      // (h) Lv 11 Ultimate Watermelon milestone banner + festive golden accents
      if (isUltimateWatermelon) {
        this._spawnConfetti(x, y, 22, false);
        this._spawnBanner(
          'watermelon',
          '🍉 终极无敌大西瓜诞生！',
          cfg.CANVAS_WIDTH * 0.5,
          174,
          2.25
        );
      }

      // (i) Subtle tactile micro screen-shake scaled to impact tier
      if (isGrandSlam) {
        this._triggerShake(9.0, 0.45);
      } else if (level === 10) {
        this._triggerShake(6.0, 0.3);
      } else if (level >= 5) {
        const t = (level - 5) / 4; // 0..1 across levels 5..9
        this._triggerShake(lerp(1.5, 4.5, t), lerp(0.12, 0.22, t));
      }

      this._enforceParticleBudget();
    }

    /**
     * Spawns a subtle cute air-puff ring + 4 micro sparkles when releasing a fruit.
     */
    spawnDropPuff(x, y, level) {
      const fruits = Suika.FRUITS || [];
      const maxIndex = Math.max(0, fruits.length - 1);
      const idx = clamp(Math.floor(level != null ? level : 0), 0, maxIndex);
      const fruit = fruits[idx] || { radius: 22, colorLight: '#fff3d6', juiceColor: '#ffd480' };
      const r = fruit.radius || 22;

      this.rings.push({
        x,
        y,
        startR: Math.max(6, r * 0.42),
        endR: r * 1.18 + 14,
        lineWidth: 2.8,
        color: 'rgba(255, 252, 240, 0.92)',
        glowColor: fruit.colorLight || '#fff3d6',
        alpha: 0.62,
        age: 0,
        duration: 0.26,
        delay: 0,
      });

      const baseAngle = randRange(0, Math.PI * 0.5);
      for (let i = 0; i < 4; i++) {
        const angle = baseAngle + i * (Math.PI * 0.5) + randRange(-0.22, 0.22);
        const speed = randRange(36, 72);
        const dist = r * randRange(0.28, 0.52);
        this.particles.push({
          kind: 'sparkle',
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 12,
          gravity: 40,
          drag: 3.4,
          size: randRange(4.2, 6.4),
          color: i % 2 === 0 ? '#fffdf2' : fruit.colorLight || '#ffe9a6',
          strokeColor: fruit.juiceColor || '#ffd080',
          angle: randRange(0, Math.PI * 0.5),
          omega: randRange(-3.2, 3.2),
          twinklePhase: randRange(0, TWO_PI),
          age: 0,
          life: randRange(0.25, 0.36),
        });
      }
    }

    /**
     * Advances all active VFX animations, decays screen shake, and removes finished items.
     */
    update(dt) {
      if (!dt || dt <= 0) return;
      const step = Math.min(dt, 0.1);

      // Decay screen shake
      if (this.shakeTime > 0) {
        this.shakeTime = Math.max(0, this.shakeTime - step);
        this._shakePhase += step * 58;
        if (this.shakeTime <= 0) {
          this.shakeTime = 0;
          this.shakeDuration = 0;
          this.shakeIntensity = 0;
        }
      }

      // Update expanding rings
      let ringWrite = 0;
      for (let i = 0; i < this.rings.length; i++) {
        const ring = this.rings[i];
        if (ring.delay > 0) {
          ring.delay -= step;
          if (ring.delay < 0) {
            ring.age += -ring.delay;
            ring.delay = 0;
          }
        } else {
          ring.age += step;
        }
        if (ring.age < ring.duration) {
          this.rings[ringWrite++] = ring;
        }
      }
      this.rings.length = ringWrite;

      // Update particles (droplets, sparkles, seeds, confetti)
      let partWrite = 0;
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.age += step;
        if (p.age >= p.life) continue;

        if (p.drag > 0) {
          const damp = Math.exp(-p.drag * step);
          p.vx *= damp;
          p.vy *= damp;
        }
        p.vy += p.gravity * step;
        p.x += p.vx * step;
        p.y += p.vy * step;
        p.angle += p.omega * step;

        if (p.kind === 'confetti') {
          p.x += Math.sin(p.swayPhase + p.age * p.swayFreq) * p.swayAmp * step;
          p.flipPhase += p.flipSpeed * step;
        }

        this.particles[partWrite++] = p;
      }
      this.particles.length = partWrite;

      // Update floating score & combo popups
      let popWrite = 0;
      for (let i = 0; i < this.popups.length; i++) {
        const pop = this.popups[i];
        pop.age += step;
        if (pop.age >= pop.duration) continue;

        pop.y += pop.vy * step;
        pop.vy *= Math.exp(-1.75 * step);
        this.popups[popWrite++] = pop;
      }
      this.popups.length = popWrite;

      // Update celebration banners
      let bannerWrite = 0;
      for (let i = 0; i < this.banners.length; i++) {
        const b = this.banners[i];
        b.age += step;
        if (b.age < b.duration) {
          this.banners[bannerWrite++] = b;
        }
      }
      this.banners.length = bannerWrite;
    }

    /**
     * Returns current tactile screen-shake offset { x, y } in CSS pixels.
     */
    getShakeOffset() {
      if (this.shakeTime <= 0 || this.shakeDuration <= 0 || this.shakeIntensity <= 0) {
        return { x: 0, y: 0 };
      }
      const progress = clamp(this.shakeTime / this.shakeDuration, 0, 1);
      const envelope = this.shakeIntensity * Math.pow(progress, 1.45);
      const angle = this._shakePhase + this._shakeSeed;
      const wobble = 0.72 + 0.28 * Math.sin(this._shakePhase * 1.9 + this._shakeSeed * 3.1);
      return {
        x: Math.cos(angle) * envelope * wobble,
        y: Math.sin(angle * 1.13 + 0.4) * envelope * wobble,
      };
    }

    /**
     * Renders all active VFX layers cleanly in back-to-front order:
     * rings -> particles (droplets, seeds, confetti, 4-point stars) -> popups -> banners.
     */
    render(ctx) {
      if (!ctx) return;
      this._renderRings(ctx);
      this._renderParticles(ctx);
      this._renderPopups(ctx);
      this._renderBanners(ctx);
    }

    // -------------------------------------------------------------------------
    // Internal spawning helpers
    // -------------------------------------------------------------------------

    _spawnJuiceDroplets(x, y, level, fruit, radius, isGrandSlam) {
      const count = isGrandSlam ? 52 : 14 + level * 2;
      const palette = isGrandSlam
        ? GRAND_SLAM_JUICE_COLORS
        : [fruit.juiceColor || fruit.color, fruit.colorLight || fruit.juiceColor, fruit.color || fruit.juiceColor];

      for (let i = 0; i < count; i++) {
        const baseAngle = (i / count) * TWO_PI + randRange(-0.26, 0.26);
        const speedMin = isGrandSlam ? 135 : 68 + radius * 1.1;
        const speedMax = isGrandSlam ? 420 : 180 + radius * 2.1 + level * 14;
        const speed = randRange(speedMin, speedMax);
        const spawnDist = radius * randRange(0.14, isGrandSlam ? 0.55 : 0.44);

        const size = isGrandSlam
          ? randRange(3.6, 9.2)
          : randRange(2.4 + level * 0.14, 5.2 + level * 0.46);

        const color = isGrandSlam
          ? palette[i % palette.length]
          : i % 3 === 0
            ? palette[1]
            : i % 5 === 0
              ? palette[2]
              : palette[0];

        this.particles.push({
          kind: 'droplet',
          x: x + Math.cos(baseAngle) * spawnDist,
          y: y + Math.sin(baseAngle) * spawnDist,
          vx: Math.cos(baseAngle) * speed,
          vy: Math.sin(baseAngle) * speed - randRange(28, isGrandSlam ? 115 : 68),
          gravity: 520,
          drag: randRange(1.4, 2.2),
          size,
          color,
          outlineColor: isGrandSlam ? 'rgba(90, 26, 20, 0.28)' : fruit.outlineColor || 'rgba(60, 30, 15, 0.25)',
          angle: baseAngle,
          omega: 0,
          age: 0,
          life: randRange(0.45, 0.85),
        });
      }
    }

    _spawnMergeSparkles(x, y, level, fruit, radius, combo, isGrandSlam, isUltimateWatermelon) {
      const baseCount = isGrandSlam
        ? 26
        : Math.min(20, 5 + Math.floor(level * 0.85) + (combo >= 2 ? Math.min(8, combo * 2) : 0));
      const extraGold = isUltimateWatermelon ? 14 : 0;
      const total = baseCount + extraGold;

      for (let i = 0; i < total; i++) {
        const isGoldenExtra = i >= baseCount || isGrandSlam;
        const angle = (i / total) * TWO_PI + randRange(-0.28, 0.28);
        const speed = isGrandSlam
          ? randRange(95, 310)
          : isGoldenExtra
            ? randRange(80, 240)
            : randRange(55 + radius * 0.65, 145 + radius * 1.45 + combo * 14);
        const dist = radius * randRange(0.24, 0.65);

        const size = isGrandSlam
          ? randRange(7.5, 15.5)
          : isGoldenExtra
            ? randRange(7.0, 14.0)
            : randRange(5.2 + level * 0.28, 9.6 + level * 0.45 + Math.min(4, combo));

        const color = isGoldenExtra
          ? i % 3 === 0
            ? '#fffef0'
            : i % 3 === 1
              ? '#ffe066'
              : '#ffd034'
          : i % 3 === 0
            ? '#fffdf2'
            : i % 3 === 1
              ? '#ffe680'
              : fruit.colorLight || '#fff3b0';

        const strokeColor = isGoldenExtra ? '#d98a00' : fruit.juiceColor || '#e09a2b';

        this.particles.push({
          kind: 'sparkle',
          x: x + Math.cos(angle) * dist,
          y: y + Math.sin(angle) * dist,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - randRange(18, 56),
          gravity: isGoldenExtra ? 55 : 70,
          drag: randRange(2.2, 3.2),
          size,
          color,
          strokeColor,
          angle: randRange(0, Math.PI * 0.5),
          omega: randRange(-3.6, 3.6),
          twinklePhase: randRange(0, TWO_PI),
          age: 0,
          life: randRange(isGrandSlam || isGoldenExtra ? 0.58 : 0.45, isGrandSlam || isGoldenExtra ? 0.98 : 0.78),
        });
      }
    }

    _spawnSeeds(x, y, level, fruit, radius, isGrandSlam) {
      // Strictly 4..10 tumbling teardrop black seeds
      const count = isGrandSlam
        ? 10
        : clamp(4 + Math.floor(level * 0.5) + (Math.random() < 0.5 ? 0 : 1), 4, 10);
      const seedColor = fruit.seedColor || '#241416';

      for (let i = 0; i < count; i++) {
        const spread = (i / count) * TWO_PI + randRange(-0.25, 0.25);
        const speed = randRange(isGrandSlam ? 130 : 85, isGrandSlam ? 310 : 215);
        const dist = radius * randRange(0.18, 0.45);
        const scale = level <= 5 && !isGrandSlam ? randRange(3.6, 4.9) : randRange(4.8, 6.8);

        this.particles.push({
          kind: 'seed',
          x: x + Math.cos(spread) * dist,
          y: y + Math.sin(spread) * dist,
          vx: Math.cos(spread) * speed,
          vy: Math.sin(spread) * speed - randRange(65, isGrandSlam ? 175 : 130),
          gravity: 620,
          drag: 0.9,
          size: scale,
          color: seedColor,
          angle: randRange(0, TWO_PI),
          omega: randRange(-11, 11),
          age: 0,
          life: randRange(0.58, 0.92),
        });
      }
    }

    _spawnMergeRings(x, y, level, fruit, radius, isGrandSlam) {
      if (isGrandSlam) {
        // 3 golden-emerald-ruby shockwave rings
        const specs = [
          { color: '#ff4764', glow: '#ff9eb0', startR: 28, endR: 225, lw: 8.5, dur: 0.56, delay: 0.0 },
          { color: '#2dd46a', glow: '#98f5b8', startR: 24, endR: 255, lw: 7.5, dur: 0.64, delay: 0.06 },
          { color: '#ffd43b', glow: '#fff2a6', startR: 20, endR: 285, lw: 6.5, dur: 0.72, delay: 0.12 },
        ];
        for (let i = 0; i < specs.length; i++) {
          const s = specs[i];
          this.rings.push({
            x,
            y,
            startR: s.startR,
            endR: s.endR,
            lineWidth: s.lw,
            color: s.color,
            glowColor: s.glow,
            alpha: 0.92,
            age: 0,
            duration: s.dur,
            delay: s.delay,
          });
        }
        return;
      }

      // Primary shockwave ring
      this.rings.push({
        x,
        y,
        startR: Math.max(10, radius * 0.42),
        endR: radius * 1.85 + 26,
        lineWidth: clamp(3.6 + level * 0.42, 3.6, 8.2),
        color: fruit.juiceColor || fruit.color,
        glowColor: fruit.colorLight || '#fff3c4',
        alpha: 0.85,
        age: 0,
        duration: 0.36 + level * 0.015,
        delay: 0,
      });

      // Secondary delayed ring for level >= 6
      if (level >= 6) {
        this.rings.push({
          x,
          y,
          startR: Math.max(14, radius * 0.52),
          endR: radius * 2.25 + 38,
          lineWidth: clamp(2.8 + level * 0.3, 4.2, 6.6),
          color: level === 10 ? '#ffd43b' : fruit.colorLight || fruit.juiceColor,
          glowColor: '#fffdf2',
          alpha: 0.78,
          age: 0,
          duration: 0.44 + level * 0.018,
          delay: 0.06,
        });
      }
    }

    _spawnScorePopup(x, y, level, fruit, radius, scoreGain, combo, isGrandSlam) {
      const cfg = Suika.CONFIG || { CANVAS_WIDTH: 444, CANVAS_HEIGHT: 620 };
      const fontSize = isGrandSlam
        ? 32
        : clamp(Math.round(17 + level * 1.15 + (combo >= 3 ? 2 : 0)), 17, 29);

      const startY = clamp(y - radius * 0.25 - 6, 46, cfg.CANVAS_HEIGHT - 44);
      const isGolden = isGrandSlam || level >= 9 || scoreGain >= 150;

      this.popups.push({
        kind: 'score',
        text: `+${scoreGain}`,
        x,
        y: startY,
        vy: isGrandSlam ? -92 : -68 - level * 1.8,
        age: 0,
        duration: isGrandSlam ? 1.25 : 0.92 + level * 0.02,
        fontSize,
        fillColor: isGolden ? '#ffe45e' : '#fffef5',
        fillColor2: isGolden ? '#ff9f1c' : fruit.colorLight || '#ffe5a8',
        outlineColor: isGrandSlam ? '#7a1226' : '#592c12',
        combo,
        isGrandSlam,
        tilt: randRange(-0.045, 0.045),
      });
    }

    _spawnComboPopup(x, y, radius, combo) {
      const cfg = Suika.CONFIG || { CANVAS_WIDTH: 444, CANVAS_HEIGHT: 620 };
      const scaleBoost = Math.min(10, (combo - 2) * 2.2);
      const fontSize = Math.round(18 + scaleBoost);
      const startY = clamp(y - radius * 0.42 - 34, 42, cfg.CANVAS_HEIGHT - 70);

      this.popups.push({
        kind: 'combo',
        text: `Combo x${combo}!`,
        x,
        y: startY,
        vy: -76 - Math.min(24, combo * 3),
        age: 0,
        duration: 1.12 + Math.min(0.28, (combo - 2) * 0.06),
        fontSize,
        fillColor: '#ffe066',
        fillColor2: '#ff6b6b',
        outlineColor: '#54210c',
        combo,
        isGrandSlam: false,
        tilt: combo % 2 === 0 ? -0.055 : 0.055,
      });
    }

    _spawnConfetti(x, y, count, isGrandSlam) {
      const cfg = Suika.CONFIG || { CANVAS_WIDTH: 444, CANVAS_HEIGHT: 620 };
      const palette = isGrandSlam
        ? CONFETTI_COLORS
        : ['#ffd43b', '#2dd46a', '#ff5978', '#fff3a1', '#7ef2a1'];

      for (let i = 0; i < count; i++) {
        const fromTop = isGrandSlam && i % 3 === 0;
        const spawnX = fromTop ? randRange(36, cfg.CANVAS_WIDTH - 36) : x + randRange(-26, 26);
        const spawnY = fromTop ? randRange(48, 128) : y + randRange(-20, 20);

        const angle = fromTop ? randRange(Math.PI * 0.15, Math.PI * 0.85) : randRange(-Math.PI, 0);
        const speed = fromTop ? randRange(40, 120) : randRange(130, 340);

        this.particles.push({
          kind: 'confetti',
          x: spawnX,
          y: spawnY,
          vx: fromTop ? randRange(-85, 85) : Math.cos(angle) * speed,
          vy: fromTop ? randRange(-55, 25) : Math.sin(angle) * speed - randRange(40, 110),
          gravity: randRange(195, 290),
          drag: randRange(1.2, 1.85),
          width: randRange(7.5, 12.5),
          height: randRange(3.6, 5.8),
          color: palette[i % palette.length],
          angle: randRange(0, TWO_PI),
          omega: randRange(-6.5, 6.5),
          flipPhase: randRange(0, TWO_PI),
          flipSpeed: randRange(7.0, 13.0),
          swayPhase: randRange(0, TWO_PI),
          swayFreq: randRange(4.0, 7.5),
          swayAmp: randRange(24, 58),
          age: 0,
          life: randRange(1.05, isGrandSlam ? 1.85 : 1.45),
        });
      }
    }

    _spawnBanner(kind, text, x, y, duration) {
      // Offset vertically if another banner is already showing near the same y
      let targetY = y;
      for (let i = 0; i < this.banners.length; i++) {
        if (Math.abs(this.banners[i].y - targetY) < 58) {
          targetY += 62;
        }
      }
      const cfg = Suika.CONFIG || { CANVAS_WIDTH: 444, CANVAS_HEIGHT: 620 };
      targetY = clamp(targetY, 118, cfg.CANVAS_HEIGHT - 120);

      this.banners.push({
        kind,
        text,
        x,
        y: targetY,
        age: 0,
        duration,
      });
    }

    _triggerShake(intensity, duration) {
      const currentRemaining =
        this.shakeDuration > 0 ? this.shakeIntensity * (this.shakeTime / this.shakeDuration) : 0;
      if (intensity >= currentRemaining) {
        this.shakeIntensity = intensity;
        this.shakeDuration = duration;
        this.shakeTime = duration;
        this._shakeSeed = randRange(0.25, TWO_PI - 0.25);
        this._shakePhase = 0.85;
      }
    }

    _enforceParticleBudget() {
      const MAX_PARTICLES = 320;
      if (this.particles.length > MAX_PARTICLES) {
        this.particles.splice(0, this.particles.length - MAX_PARTICLES);
      }
    }

    // -------------------------------------------------------------------------
    // Rendering layers
    // -------------------------------------------------------------------------

    _renderRings(ctx) {
      if (this.rings.length === 0) return;
      ctx.save();
      for (let i = 0; i < this.rings.length; i++) {
        const ring = this.rings[i];
        if (ring.delay > 0) continue;

        const t = clamp(ring.age / ring.duration, 0, 1);
        const eased = easeOutCubic(t);
        const r = lerp(ring.startR, ring.endR, eased);
        const alpha = ring.alpha * Math.pow(1 - t, 1.45);
        const lw = Math.max(0.5, ring.lineWidth * (1 - t * 0.84));
        if (alpha <= 0.01) continue;

        // Soft luminous outer halo
        if (ring.glowColor) {
          ctx.save();
          ctx.globalAlpha = alpha * 0.38;
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, r, 0, TWO_PI);
          ctx.strokeStyle = ring.glowColor;
          ctx.lineWidth = lw + 3.2;
          ctx.stroke();
          ctx.restore();
        }

        // Crisp main shockwave ring
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, r, 0, TWO_PI);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = lw;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    _renderParticles(ctx) {
      if (this.particles.length === 0) return;

      // Render in visual depth order: droplets -> seeds -> confetti -> sparkles
      for (let pass = 0; pass < 4; pass++) {
        const targetKind =
          pass === 0 ? 'droplet' : pass === 1 ? 'seed' : pass === 2 ? 'confetti' : 'sparkle';

        for (let i = 0; i < this.particles.length; i++) {
          const p = this.particles[i];
          if (p.kind !== targetKind) continue;

          if (pass === 0) {
            this._drawDroplet(ctx, p);
          } else if (pass === 1) {
            this._drawSeed(ctx, p);
          } else if (pass === 2) {
            this._drawConfetti(ctx, p);
          } else {
            this._drawSparkle(ctx, p);
          }
        }
      }
    }

    _drawDroplet(ctx, p) {
      const t = clamp(p.age / p.life, 0, 1);
      const shrink = 1 - Math.pow(t, 1.35) * 0.82;
      const alpha = t < 0.15 ? t / 0.15 : Math.pow(1 - (t - 0.15) / 0.85, 1.3);
      const r = p.size * shrink;
      if (r <= 0.4 || alpha <= 0.01) return;

      const speed = Math.hypot(p.vx, p.vy);
      const stretch = 1 + clamp(speed / 360, 0, 0.58);
      const squash = 1 / Math.sqrt(stretch);
      const motionAngle = speed > 18 ? Math.atan2(p.vy, p.vx) : p.angle;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(motionAngle);
      ctx.scale(stretch, squash);

      // Juicy body
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TWO_PI);
      ctx.fillStyle = p.color;
      ctx.fill();

      // Subtle warm outline for hand-drawn pop
      if (r >= 2.2) {
        ctx.lineWidth = Math.min(1.3, r * 0.2);
        ctx.strokeStyle = p.outlineColor;
        ctx.stroke();
      }

      // Glossy little white sheen on larger droplets
      if (r >= 2.8) {
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.3, Math.max(0.9, r * 0.28), 0, TWO_PI);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.fill();
      }

      ctx.restore();
    }

    _drawSeed(ctx, p) {
      const t = clamp(p.age / p.life, 0, 1);
      const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      const scale = t < 0.12 ? lerp(0.5, 1, t / 0.12) : 1 - t * 0.18;
      if (alpha <= 0.01) return;

      const len = p.size * scale;
      const wid = len * 0.54;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      // Teardrop watermelon/kiwi seed silhouette
      ctx.beginPath();
      ctx.moveTo(0, -len);
      ctx.bezierCurveTo(wid * 1.15, -len * 0.18, wid * 0.95, len * 0.82, 0, len * 0.88);
      ctx.bezierCurveTo(-wid * 0.95, len * 0.82, -wid * 1.15, -len * 0.18, 0, -len);
      ctx.closePath();
      ctx.fillStyle = p.color;
      ctx.fill();

      // Tiny glossy speck on seed belly
      ctx.beginPath();
      ctx.arc(-wid * 0.24, len * 0.14, Math.max(0.7, wid * 0.22), 0, TWO_PI);
      ctx.fillStyle = 'rgba(255, 248, 232, 0.58)';
      ctx.fill();

      ctx.restore();
    }

    _drawConfetti(ctx, p) {
      const t = clamp(p.age / p.life, 0, 1);
      const alpha = t < 0.72 ? 1 : 1 - (t - 0.72) / 0.28;
      if (alpha <= 0.01) return;

      const flip = Math.cos(p.flipPhase);
      const scaleY = Math.max(0.18, Math.abs(flip));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.scale(1, scaleY);

      const hw = p.width * 0.5;
      const hh = p.height * 0.5;
      traceRoundedRect(ctx, -hw, -hh, p.width, p.height, 1.5);
      ctx.fillStyle = p.color;
      ctx.fill();

      // Subtle shaded back-face tint when flipped
      if (flip < 0) {
        ctx.fillStyle = 'rgba(35, 15, 10, 0.18)';
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.fillRect(-hw + 1, -hh + 0.5, p.width - 2, hh * 0.65);
      }

      ctx.restore();
    }

    _drawSparkle(ctx, p) {
      const t = clamp(p.age / p.life, 0, 1);
      const popIn = t < 0.22 ? easeOutBack(t / 0.22) : 1;
      const fadeScale = t < 0.35 ? 1 : 1 - Math.pow((t - 0.35) / 0.65, 1.35);
      const twinkle = 0.84 + 0.16 * Math.sin(p.twinklePhase + p.age * 22);
      const r = p.size * popIn * fadeScale * twinkle;
      const alpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      if (r <= 0.6 || alpha <= 0.01) return;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);

      traceFourPointStar(ctx, r, 0.24);
      ctx.fillStyle = p.color;
      ctx.fill();

      ctx.lineWidth = Math.max(0.9, r * 0.13);
      ctx.strokeStyle = p.strokeColor;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Bright pinprick center
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(0.8, r * 0.18), 0, TWO_PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.restore();
    }

    _renderPopups(ctx) {
      if (this.popups.length === 0) return;
      const cfg = Suika.CONFIG || { CANVAS_WIDTH: 444, CANVAS_HEIGHT: 620 };
      const canvasW = cfg.CANVAS_WIDTH || 444;
      const edgePad = 14;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      for (let i = 0; i < this.popups.length; i++) {
        const pop = this.popups[i];
        const t = clamp(pop.age / pop.duration, 0, 1);
        const enterT = clamp(t / 0.26, 0, 1);
        const scale = springScaleIn(enterT);
        const alpha = t < 0.64 ? 1 : 1 - Math.pow((t - 0.64) / 0.36, 1.35);
        if (alpha <= 0.01) continue;

        ctx.save();
        ctx.globalAlpha = alpha;

        if (pop.kind === 'combo') {
          this._drawComboPopup(ctx, pop, t, scale, canvasW, edgePad);
        } else {
          this._drawScorePopup(ctx, pop, scale, canvasW, edgePad);
        }

        ctx.restore();
      }
      ctx.restore();
    }

    _drawScorePopup(ctx, pop, scale, canvasW, edgePad) {
      ctx.font = `900 ${pop.fontSize}px ${FONT_FAMILY}`;
      const metrics = ctx.measureText(pop.text);
      const halfW = (metrics.width * 0.5 + 8) * Math.max(1, scale);
      const drawX = clamp(pop.x, edgePad + halfW, canvasW - edgePad - halfW);

      ctx.translate(drawX, pop.y);
      ctx.rotate(pop.tilt);
      ctx.scale(scale, scale);

      const grad = ctx.createLinearGradient(0, -pop.fontSize * 0.55, 0, pop.fontSize * 0.55);
      grad.addColorStop(0, pop.fillColor);
      grad.addColorStop(1, pop.fillColor2);

      // Soft warm drop shadow
      ctx.fillStyle = 'rgba(72, 32, 10, 0.24)';
      ctx.fillText(pop.text, 0, 2.5);

      // Crisp hand-drawn outline
      ctx.lineWidth = Math.max(4.0, pop.fontSize * 0.22);
      ctx.strokeStyle = pop.outlineColor;
      ctx.strokeText(pop.text, 0, 0);

      // Cream inner rim on Grand Slam popups
      if (pop.isGrandSlam) {
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = '#fff9d6';
        ctx.strokeText(pop.text, 0, 0);
      }

      ctx.fillStyle = grad;
      ctx.fillText(pop.text, 0, 0);
    }

    _drawComboPopup(ctx, pop, t, scale, canvasW, edgePad) {
      const combo = pop.combo || 2;
      ctx.font = `900 ${pop.fontSize}px ${FONT_FAMILY}`;
      const textW = ctx.measureText(pop.text).width;
      const padX = 13;
      const pillW = textW + padX * 2;
      const pillH = pop.fontSize + 12;

      const maxScaleW = pillW * Math.max(1, scale) * 0.5 + 8;
      const drawX = clamp(pop.x, edgePad + maxScaleW, canvasW - edgePad - maxScaleW);
      const wiggle = pop.tilt + Math.sin(t * 14) * (combo >= 4 ? 0.045 : 0.02);

      ctx.translate(drawX, pop.y);
      ctx.rotate(wiggle);
      ctx.scale(scale, scale);

      // Pill badge background scaled with combo excitement
      const bgGrad = ctx.createLinearGradient(-pillW * 0.5, -pillH * 0.5, pillW * 0.5, pillH * 0.5);
      if (combo >= 5) {
        bgGrad.addColorStop(0, '#ff4d6d');
        bgGrad.addColorStop(0.35, '#ffbe0b');
        bgGrad.addColorStop(0.7, '#2ec4b6');
        bgGrad.addColorStop(1, '#8338ec');
      } else if (combo === 4) {
        bgGrad.addColorStop(0, '#ff4d8d');
        bgGrad.addColorStop(0.55, '#ff8c42');
        bgGrad.addColorStop(1, '#ffd43b');
      } else if (combo === 3) {
        bgGrad.addColorStop(0, '#ff6b4a');
        bgGrad.addColorStop(1, '#ff3366');
      } else {
        bgGrad.addColorStop(0, '#ffd94a');
        bgGrad.addColorStop(1, '#ff8e2b');
      }

      // Drop shadow
      traceRoundedRect(ctx, -pillW * 0.5, -pillH * 0.5 + 2.5, pillW, pillH, pillH * 0.5);
      ctx.fillStyle = 'rgba(72, 24, 12, 0.25)';
      ctx.fill();

      // Badge fill & hand-drawn double border
      traceRoundedRect(ctx, -pillW * 0.5, -pillH * 0.5, pillW, pillH, pillH * 0.5);
      ctx.fillStyle = bgGrad;
      ctx.fill();
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#5c210e';
      ctx.stroke();

      traceRoundedRect(ctx, -pillW * 0.5 + 2, -pillH * 0.5 + 2, pillW - 4, pillH - 4, (pillH - 4) * 0.5);
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = 'rgba(255, 252, 232, 0.72)';
      ctx.stroke();

      // Cute flanking mini stars for combo >= 3
      if (combo >= 3) {
        const starR = 4.6 + Math.min(2.4, (combo - 3) * 0.8);
        const starOffset = pillW * 0.5 + 4;
        for (let side = -1; side <= 1; side += 2) {
          ctx.save();
          ctx.translate(side * starOffset, -pillH * 0.24);
          ctx.rotate(t * 5 * side);
          traceFourPointStar(ctx, starR, 0.26);
          ctx.fillStyle = '#fff9c4';
          ctx.fill();
          ctx.lineWidth = 1.2;
          ctx.strokeStyle = '#b85c00';
          ctx.stroke();
          ctx.restore();
        }
      }

      // Bold outlined badge text
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = '#521d0c';
      ctx.strokeText(pop.text, 0, 0.5);

      ctx.fillStyle = '#fffef7';
      ctx.fillText(pop.text, 0, 0.5);
    }

    _renderBanners(ctx) {
      if (this.banners.length === 0) return;
      const cfg = Suika.CONFIG || { CANVAS_WIDTH: 444, CANVAS_HEIGHT: 620 };
      const canvasW = cfg.CANVAS_WIDTH || 444;
      const outerMargin = 16;
      const maxBannerW = canvasW - outerMargin * 2;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      for (let i = 0; i < this.banners.length; i++) {
        const b = this.banners[i];
        const t = clamp(b.age / b.duration, 0, 1);

        // Bouncy spring entrance -> gentle festive bob -> clean fade-up exit
        const enterT = clamp(t / 0.16, 0, 1);
        const exitT = t > 0.78 ? (t - 0.78) / 0.22 : 0;
        const scale = springScaleIn(enterT) * (1 - exitT * 0.08);
        const alpha = (t < 0.06 ? t / 0.06 : 1) * (1 - Math.pow(exitT, 1.5));
        if (alpha <= 0.01) continue;

        const bobY = Math.sin(b.age * 5.2) * 2.5 - exitT * 18;
        const isGrandSlam = b.kind === 'grand_slam';

        // Fit font cleanly inside maxBannerW so text is NEVER clipped at left/right edges
        const horizontalPad = 24;
        const maxTextW = maxBannerW - horizontalPad * 2;
        let fontSize = isGrandSlam ? 18 : 20;
        ctx.font = `900 ${fontSize}px ${FONT_FAMILY}`;
        let textW = ctx.measureText(b.text).width;
        while (textW > maxTextW && fontSize > 12) {
          fontSize -= 1;
          ctx.font = `900 ${fontSize}px ${FONT_FAMILY}`;
          textW = ctx.measureText(b.text).width;
        }

        const bannerW = Math.min(maxBannerW, Math.max(240, textW + horizontalPad * 2));
        const bannerH = isGrandSlam ? 54 : 50;
        // Clamp visual scale so overshoot peak + outer 4px border stays comfortably inside CANVAS_WIDTH
        const safeScale = Math.min(scale, (canvasW - 20) / bannerW);
        const centerX = clamp(b.x, bannerW * safeScale * 0.5 + 10, canvasW - bannerW * safeScale * 0.5 - 10);
        const centerY = b.y + bobY;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(centerX, centerY);
        ctx.scale(safeScale, safeScale);

        const x0 = -bannerW * 0.5;
        const y0 = -bannerH * 0.5;
        const cornerR = bannerH * 0.5;

        // Warm drop shadow
        traceRoundedRect(ctx, x0, y0 + 4.5, bannerW, bannerH, cornerR);
        ctx.fillStyle = 'rgba(56, 18, 12, 0.28)';
        ctx.fill();

        // Main banner gradient plaque
        const grad = ctx.createLinearGradient(x0, y0, x0 + bannerW, y0 + bannerH);
        if (isGrandSlam) {
          grad.addColorStop(0, '#e62e4d');
          grad.addColorStop(0.5, '#ff8c2b');
          grad.addColorStop(1, '#22b55a');
        } else {
          grad.addColorStop(0, '#27a64c');
          grad.addColorStop(0.55, '#34c759');
          grad.addColorStop(1, '#1c853c');
        }

        traceRoundedRect(ctx, x0, y0, bannerW, bannerH, cornerR);
        ctx.fillStyle = grad;
        ctx.fill();

        // Upper glossy sheen clipped inside banner
        ctx.save();
        ctx.clip();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.19)';
        ctx.fillRect(x0, y0, bannerW, bannerH * 0.44);

        // Moving subtle festive shine sweep
        const sweepX = lerp(x0 - 60, x0 + bannerW + 60, (b.age * 0.85) % 1);
        ctx.fillStyle = 'rgba(255, 252, 224, 0.22)';
        ctx.beginPath();
        ctx.moveTo(sweepX, y0);
        ctx.lineTo(sweepX + 26, y0);
        ctx.lineTo(sweepX + 8, y0 + bannerH);
        ctx.lineTo(sweepX - 18, y0 + bannerH);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // Outer warm dark outline + sunny gold inner trim
        traceRoundedRect(ctx, x0, y0, bannerW, bannerH, cornerR);
        ctx.lineWidth = 4.0;
        ctx.strokeStyle = isGrandSlam ? '#61131f' : '#124a22';
        ctx.stroke();

        traceRoundedRect(ctx, x0 + 3, y0 + 3, bannerW - 6, bannerH - 6, cornerR - 3);
        ctx.lineWidth = 2.0;
        ctx.strokeStyle = '#ffe46b';
        ctx.stroke();

        // Twinkling decorative corner stars inside bounds
        const starPositions = [
          { sx: x0 + 14, sy: y0 + 6, sr: 6.2, sp: 0 },
          { sx: x0 + bannerW - 14, sy: y0 + 6, sr: 6.2, sp: 1.4 },
          { sx: x0 + 20, sy: y0 + bannerH - 6, sr: 4.5, sp: 2.3 },
          { sx: x0 + bannerW - 20, sy: y0 + bannerH - 6, sr: 4.5, sp: 3.1 },
        ];
        for (let s = 0; s < starPositions.length; s++) {
          const st = starPositions[s];
          const pulse = 0.72 + 0.28 * Math.sin(b.age * 9.5 + st.sp);
          ctx.save();
          ctx.translate(st.sx, st.sy);
          ctx.rotate(b.age * 2.2 + st.sp);
          traceFourPointStar(ctx, st.sr * pulse, 0.26);
          ctx.fillStyle = '#fffbe0';
          ctx.fill();
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = '#d98600';
          ctx.stroke();
          ctx.restore();
        }

        // Crisp readable banner text
        ctx.font = `900 ${fontSize}px ${FONT_FAMILY}`;
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = isGrandSlam ? '#59121e' : '#0f3d1c';
        ctx.strokeText(b.text, 0, 1);

        ctx.fillStyle = '#fffef2';
        ctx.fillText(b.text, 0, 1);

        ctx.restore();
      }

      ctx.restore();
    }
  }

  Suika.VFXSystem = VFXSystem;
})(window);
