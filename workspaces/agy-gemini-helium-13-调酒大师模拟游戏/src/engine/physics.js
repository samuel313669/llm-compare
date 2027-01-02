(function (global) {
  'use strict';

  const BAR_DATA = global.MIDNIGHT_BAR;
  const GLASS_TYPES = BAR_DATA.GLASS_TYPES;
  const ICE_TYPES = BAR_DATA.ICE_TYPES;
  const INGREDIENTS = BAR_DATA.INGREDIENTS;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpRgba(c1, c2, t) {
    return [
      Math.round(lerp(c1[0], c2[0], t)),
      Math.round(lerp(c1[1], c2[1], t)),
      Math.round(lerp(c1[2], c2[2], t)),
      lerp(c1[3], c2[3], t),
    ];
  }

  /**
   * Shared geometry helper used by BOTH physics simulation and Canvas renderer
   * so liquid, bubbles, ice, and garnishes never escape glass bounds.
   */
  function computeGlassGeometry(w, h, glassType) {
    const spec = GLASS_TYPES[glassType] || GLASS_TYPES.highball;
    const scaleUnit = Math.min(w * 0.44, h * 0.56);
    const cx = w * 0.5;
    const coasterY = h * 0.87;
    const baseY = coasterY - 5;

    const fullBowlW = Math.max(118, Math.min(182, scaleUnit * 0.78));
    const maxGlassH = Math.max(210, Math.min(310, h * 0.58));

    const stemHeight = maxGlassH * spec.shape.stemHeightRatio;
    const bowlHeight = maxGlassH * spec.shape.heightRatio;
    const wall = Math.max(4.5, fullBowlW * 0.042);

    const topHalfW = (fullBowlW * spec.shape.topWidthRatio) * 0.5;
    const bottomHalfW = (fullBowlW * spec.shape.bottomWidthRatio) * 0.5;
    const footHalfW = spec.shape.stemHeightRatio > 0 ? fullBowlW * 0.34 : bottomHalfW;

    const innerBottomY = baseY - stemHeight - spec.shape.baseThickness;
    const rimY = innerBottomY - bowlHeight;
    const innerTopHalfW = Math.max(24, topHalfW - wall);
    const innerBottomHalfW = Math.max(18, bottomHalfW - wall);

    const widthAt = (y) => {
      const t = clamp((innerBottomY - y) / Math.max(1, bowlHeight), 0, 1);
      if (glassType === 'coupe') {
        // Flared margarita/coupe profile (smooth concave-to-wide bowl)
        const curve = Math.pow(t, 0.78);
        return lerp(bottomHalfW, topHalfW, curve);
      }
      return lerp(bottomHalfW, topHalfW, t);
    };

    const innerWidthAt = (y) => Math.max(14, widthAt(y) - wall);

    // Precompute accurate frustum volume LUT (normalized 0..1 height -> 0..1 volume)
    const steps = 32;
    const cumVol = new Float32Array(steps + 1);
    let totalVolIntegral = 0;
    for (let i = 1; i <= steps; i++) {
      const t0 = (i - 1) / steps;
      const t1 = i / steps;
      const y0 = innerBottomY - t0 * bowlHeight;
      const y1 = innerBottomY - t1 * bowlHeight;
      const r0 = innerWidthAt(y0);
      const r1 = innerWidthAt(y1);
      totalVolIntegral += 0.5 * (r0 * r0 + r1 * r1) * (1 / steps);
      cumVol[i] = totalVolIntegral;
    }
    for (let i = 1; i <= steps; i++) {
      cumVol[i] /= totalVolIntegral;
    }

    const fillFractionForMl = (ml) => {
      const target = clamp(ml / spec.maxCapacity, 0, 1);
      if (target <= 0) return 0;
      if (target >= 1) return 1;
      for (let i = 1; i <= steps; i++) {
        if (cumVol[i] >= target) {
          const span = Math.max(1e-6, cumVol[i] - cumVol[i - 1]);
          const local = (target - cumVol[i - 1]) / span;
          return ((i - 1) + local) / steps;
        }
      }
      return 1;
    };

    const fillYForMl = (ml) => {
      const frac = fillFractionForMl(ml);
      // Leave tiny breathing safety margin (3px) below top lip at exact 100% cap
      const usableH = bowlHeight - 3;
      return innerBottomY - frac * usableH;
    };

    return {
      glassType,
      spec,
      w,
      h,
      cx,
      coasterY,
      baseY,
      wall,
      rimY,
      innerBottomY,
      bowlHeight,
      stemHeight,
      topHalfW,
      bottomHalfW,
      innerTopHalfW,
      innerBottomHalfW,
      footHalfW,
      baseThickness: spec.shape.baseThickness,
      widthAt,
      innerWidthAt,
      fillFractionForMl,
      fillYForMl,
    };
  }

  class BarPhysics {
    constructor(initialGlass) {
      this.waveCount = 19;
      this.waveOffsets = new Float32Array(this.waveCount);
      this.waveVelocities = new Float32Array(this.waveCount);
      this.dustMotes = [];
      for (let i = 0; i < 24; i++) {
        this.dustMotes.push({
          x: Math.random(),
          y: Math.random() * 0.85,
          r: 0.9 + Math.random() * 1.9,
          speed: 0.008 + Math.random() * 0.016,
          phase: Math.random() * Math.PI * 2,
          alpha: 0.14 + Math.random() * 0.30,
        });
      }
      this.onEvent = null; // optional callback for SFX / toast: (type, payload) => {}
      this.reset(initialGlass || 'highball');
    }

    emit(type, payload) {
      if (typeof this.onEvent === 'function') {
        this.onEvent(type, payload);
      }
    }

    reset(glassType) {
      this.glassType = GLASS_TYPES[glassType] ? glassType : 'highball';
      this.maxCapacity = GLASS_TYPES[this.glassType].maxCapacity;
      this.layers = [];
      this.volumes = {};
      this.totalLiquid = 0;
      this.iceType = 'none';
      this.iceDisplacementMl = 0;
      this.visualFillMl = 0;
      this.wasChilledWithIce = false;
      this.garnishes = [];
      this.garnishDropAnim = {};

      this.blendProgress = 0;
      this.blendedColor = [235, 240, 242, 0.35];
      this.carbonation = 0;
      this.frost = 0;
      this.foamLevel = 0;

      this.activePour = null;
      this.streamAlpha = 0;
      this.isOverflowing = false;
      this.pourWarnTimer = 0;
      this.pourWarnText = '';
      this.spillCount = 0;
      this.spillMl = 0;
      this.puddles = [];
      this._overflowPulse = 0;
      this._lastOverflowCountTime = -99;

      this.waveOffsets.fill(0);
      this.waveVelocities.fill(0);

      this.bubbles = [];
      this.splashes = [];
      this.iceBodies = [];
      this.lastPouredLabel = null;

      this.stirAnim = { active: false, progress: 0, duration: 1.45, vortex: 0 };
      this.shakeAnim = {
        active: false,
        progress: 0,
        duration: 1.55,
        strainAfter: false,
        offsetX: 0,
        offsetY: 0,
        angle: 0,
      };
      this.stirCount = 0;
      this.shakeCount = 0;
      this.lastMethod = null;
      this.time = this.time || 0;
      this._bubbleAccum = 0;
    }

    setGlass(glassType) {
      if (!GLASS_TYPES[glassType] || glassType === this.glassType) return;
      this.glassType = glassType;
      this.maxCapacity = GLASS_TYPES[glassType].maxCapacity;
      // Scale/clamp existing liquid safely if switching to a smaller glass
      if (this.totalLiquid > this.maxCapacity) {
        const scale = this.maxCapacity / this.totalLiquid;
        Object.keys(this.volumes).forEach((k) => {
          this.volumes[k] *= scale;
        });
        this.layers.forEach((l) => {
          l.amount *= scale;
        });
        this.recomputeTotals();
      }
      // Rebuild ice body shapes cleanly to match new glass proportions
      if (this.iceType !== 'none') {
        this._spawnIceBodies(this.iceType);
      }
      this.exciteWave(0.5, 4.5);
      this.emit('glass', { glassType });
    }

    recomputeTotals() {
      let sum = 0;
      const vols = {};
      this.layers.forEach((l) => {
        if (l.amount > 0.001) {
          sum += l.amount;
          vols[l.id] = (vols[l.id] || 0) + l.amount;
        }
      });
      this.volumes = vols;
      this.totalLiquid = Math.min(this.maxCapacity, sum);

      if (this.totalLiquid > 0.01) {
        let r = 0, g = 0, b = 0, a = 0;
        let carbSum = 0;
        this.layers.forEach((l) => {
          const w = l.amount / sum;
          const ing = INGREDIENTS[l.id];
          const rgba = ing ? ing.rgba : [230, 230, 230, 0.5];
          r += rgba[0] * w;
          g += rgba[1] * w;
          b += rgba[2] * w;
          a += rgba[3] * w;
          if (ing && ing.carbonation > 0) {
            carbSum += ing.carbonation * Math.min(1, w * 1.45);
          }
        });
        this.blendedColor = [Math.round(r), Math.round(g), Math.round(b), clamp(a, 0.30, 0.94)];
        this.carbonation = clamp(Math.max(this.carbonation * 0.985, carbSum), 0, 1);
      } else {
        this.blendedColor = [235, 240, 242, 0.32];
        this.carbonation = 0;
      }

      // Compute ice displacement capped safely so visual fill never breaks rim
      const iceSpec = ICE_TYPES[this.iceType] || ICE_TYPES.none;
      const rawIceDisp = iceSpec.displacementMl || 0;
      // When empty, ice sits at bottom occupying visual height, gradually displaced as liquid rises
      const effectiveIceDisp = this.totalLiquid > 2 ? rawIceDisp * clamp(this.totalLiquid / 40, 0.4, 1) : 0;
      this.iceDisplacementMl = rawIceDisp;
      this.visualFillMl = clamp(this.totalLiquid + effectiveIceDisp, 0, this.maxCapacity);
    }

    getSortedLayers() {
      // Heavy density layers settle toward the bottom when blendProgress < 1
      return this.layers
        .slice()
        .sort((a, b) => (INGREDIENTS[b.id].density - INGREDIENTS[a.id].density));
    }

    getBlendedColorAt(normHeightFromBottom) {
      if (this.layers.length === 0 || this.totalLiquid <= 0.1) {
        return [230, 240, 245, 0.32];
      }
      const sorted = this.getSortedLayers();
      const total = sorted.reduce((acc, l) => acc + l.amount, 0);
      let acc = 0;
      let layerColor = this.blendedColor;
      const h = clamp(normHeightFromBottom, 0, 1);

      for (let i = 0; i < sorted.length; i++) {
        const l = sorted[i];
        const start = acc / total;
        const end = (acc + l.amount) / total;
        const ingColor = INGREDIENTS[l.id].rgba;
        if (h >= start && h <= end) {
          // Soft gradient blending across neighboring layer boundaries
          const span = Math.max(0.02, end - start);
          const local = (h - start) / span;
          if (local > 0.72 && i < sorted.length - 1) {
            const nextColor = INGREDIENTS[sorted[i + 1].id].rgba;
            layerColor = lerpRgba(ingColor, nextColor, ((local - 0.72) / 0.28) * 0.5);
          } else if (local < 0.28 && i > 0) {
            const prevColor = INGREDIENTS[sorted[i - 1].id].rgba;
            layerColor = lerpRgba(ingColor, prevColor, ((0.28 - local) / 0.28) * 0.5);
          } else {
            layerColor = ingColor;
          }
          break;
        }
        acc += l.amount;
      }

      const mixT = clamp(this.blendProgress, 0, 1);
      return lerpRgba(layerColor, this.blendedColor, mixT);
    }

    startPour(ingredientId) {
      if (this.stirAnim.active || this.shakeAnim.active) return false;
      const ing = INGREDIENTS[ingredientId];
      if (!ing) return false;
      this.activePour = {
        ingredientId,
        flowRate: ing.flowRate,
        bottleProgress: 0,
        startTime: this.time,
        pourSide: this.activePour ? this.activePour.pourSide : 1,
      };
      this.emit('pourStart', { ingredientId, ingredient: ing });
      return true;
    }

    stopPour() {
      if (this.activePour) {
        this.emit('pourStop', { ingredientId: this.activePour.ingredientId });
      }
      this.activePour = null;
      this.isOverflowing = false;
    }

    _spawnIceBodies(iceType) {
      this.iceBodies = [];
      const spec = ICE_TYPES[iceType];
      if (!spec || spec.count === 0) return;

      if (iceType === 'largeCube') {
        this.iceBodies.push({
          nx: 0,
          depth: 0.48,
          vx: 0,
          vy: 0,
          angle: 0.14,
          vAngle: 0,
          size: 0.42, // fraction of inner width
          shape: 'large',
          aspect: 0.96,
          shimmer: Math.random() * Math.PI * 2,
        });
      } else if (iceType === 'cube') {
        const count = 4;
        for (let i = 0; i < count; i++) {
          this.iceBodies.push({
            nx: -0.46 + (i / (count - 1)) * 0.92 + (Math.random() - 0.5) * 0.12,
            depth: 0.25 + (i % 2) * 0.34,
            vx: 0,
            vy: 0,
            angle: (Math.random() - 0.5) * 0.9,
            vAngle: (Math.random() - 0.5) * 0.3,
            size: 0.26 + Math.random() * 0.04,
            shape: 'cube',
            aspect: 0.92 + Math.random() * 0.14,
            shimmer: Math.random() * Math.PI * 2,
          });
        }
      } else if (iceType === 'crushed') {
        const count = 16;
        for (let i = 0; i < count; i++) {
          this.iceBodies.push({
            nx: (Math.random() * 2 - 1) * 0.68,
            depth: 0.14 + Math.random() * 0.72,
            vx: 0,
            vy: 0,
            angle: Math.random() * Math.PI * 2,
            vAngle: (Math.random() - 0.5) * 0.5,
            size: 0.11 + Math.random() * 0.06,
            shape: 'crushed',
            aspect: 0.7 + Math.random() * 0.55,
            shimmer: Math.random() * Math.PI * 2,
          });
        }
      }
    }

    setIce(iceType) {
      if (this.stirAnim.active || this.shakeAnim.active) return false;
      if (!ICE_TYPES[iceType]) return false;
      this.iceType = iceType;
      if (iceType !== 'none') {
        this.wasChilledWithIce = true;
        this.frost = clamp(this.frost + 0.16, 0, 1);
        this._spawnIceBodies(iceType);
        this.exciteWave(0.5, iceType === 'largeCube' ? 8 : 6);
        this.emit('ice', { iceType });
      } else {
        this.iceBodies = [];
      }
      this.recomputeTotals();
      return true;
    }

    toggleGarnish(garnishId) {
      if (this.stirAnim.active || this.shakeAnim.active) return false;
      const idx = this.garnishes.indexOf(garnishId);
      if (idx >= 0) {
        this.garnishes.splice(idx, 1);
        delete this.garnishDropAnim[garnishId];
        return false;
      }
      this.garnishes.push(garnishId);
      this.garnishDropAnim[garnishId] = 0;
      if (garnishId === 'saltRim') {
        this.emit('salt', {});
      } else {
        this.exciteWave(0.65, 3.2);
        this.emit('garnish', { garnishId });
      }
      return true;
    }

    startStir() {
      if (this.stirAnim.active || this.shakeAnim.active) return false;
      this.stopPour();
      this.stirAnim.active = true;
      this.stirAnim.progress = 0;
      this.stirAnim.vortex = 1;
      this.stirCount += 1;
      this.lastMethod = 'stir';
      this.emit('stir', {});
      return true;
    }

    startShake(strainIce) {
      if (this.stirAnim.active || this.shakeAnim.active) return false;
      this.stopPour();
      this.shakeAnim.active = true;
      this.shakeAnim.progress = 0;
      this.shakeAnim.strainAfter = Boolean(strainIce);
      this.shakeCount += 1;
      this.lastMethod = 'shake';
      this.emit('shake', {});
      return true;
    }

    exciteWave(normX, impulse) {
      const idx = clamp(Math.round(normX * (this.waveCount - 1)), 0, this.waveCount - 1);
      for (let i = 0; i < this.waveCount; i++) {
        const dist = Math.abs(i - idx);
        if (dist <= 3) {
          this.waveVelocities[i] += impulse * (1 - dist / 4);
        }
      }
    }

    _addLiquid(ingredientId, amount) {
      const ing = INGREDIENTS[ingredientId];
      if (!ing || amount <= 0) return;
      const room = Math.max(0, this.maxCapacity - this.totalLiquid);
      const added = Math.min(room, amount);

      if (added > 0.0001) {
        const existing = this.layers.find((l) => l.id === ingredientId);
        if (existing) {
          existing.amount += added;
        } else {
          this.layers.push({
            id: ingredientId,
            amount: added,
          });
          // Slight unblending when new contrasting density ingredient enters
          if (this.layers.length > 1) {
            this.blendProgress *= 0.62;
          }
        }
        if (ing.carbonation > 0) {
          this.foamLevel = clamp(this.foamLevel + added * 0.014, 0, 1);
          this.carbonation = clamp(Math.max(this.carbonation, ing.carbonation), 0, 1);
        }
        this.recomputeTotals();
      }

      // Track overflow strictly WITHOUT letting liquid escape capacity!
      const overflowAmt = amount - added;
      if (overflowAmt > 0.0001 || this.totalLiquid >= this.maxCapacity - 0.1) {
        this.isOverflowing = true;
        this.spillMl += Math.max(overflowAmt, amount * 0.35);
        this.pourWarnTimer = 2.6;
        this.pourWarnText = `满杯警告！已达 ${this.maxCapacity}ml 上限，倒洒扣分！`;

        if (this.time - this._lastOverflowCountTime > 0.75) {
          this.spillCount += 1;
          this._lastOverflowCountTime = this.time;
          this.emit('overflow', { spillCount: this.spillCount, spillMl: this.spillMl });
        }

        // Spawn bounded puddle on the coaster area (never flying off canvas)
        this._overflowPulse += amount;
        if (this._overflowPulse >= 8 && this.puddles.length < 18) {
          this._overflowPulse = 0;
          const side = this.puddles.length % 2 === 0 ? 1 : -1;
          this.puddles.push({
            offsetX: side * (0.65 + Math.random() * 0.75), // relative to bottomHalfW
            radiusX: 12 + Math.random() * 20,
            radiusY: 4 + Math.random() * 5,
            color: ing.rgba.slice(),
            alpha: clamp(ing.rgba[3] * 0.78, 0.35, 0.78),
          });
        }
      } else {
        this.isOverflowing = false;
      }
    }

    step(dt, geomWidth, geomHeight) {
      const stepDt = Math.min(Math.max(dt, 0), 0.05);
      this.time += stepDt;

      // Ambient dust motes
      for (let i = 0; i < this.dustMotes.length; i++) {
        const m = this.dustMotes[i];
        m.y -= m.speed * stepDt;
        m.x += Math.sin(this.time * 0.7 + m.phase) * 0.004 * stepDt;
        if (m.y < -0.05) {
          m.y = 0.92;
          m.x = Math.random();
        }
        if (m.x < 0) m.x += 1;
        if (m.x > 1) m.x -= 1;
      }

      // Fade warning timer
      if (this.pourWarnTimer > 0) {
        this.pourWarnTimer = Math.max(0, this.pourWarnTimer - stepDt);
      }

      // Garnish drop animation
      Object.keys(this.garnishDropAnim).forEach((k) => {
        this.garnishDropAnim[k] = Math.min(1, this.garnishDropAnim[k] + stepDt * 3.8);
      });

      // Active pouring
      if (this.activePour) {
        const ing = INGREDIENTS[this.activePour.ingredientId];
        this.activePour.bottleProgress = Math.min(1, this.activePour.bottleProgress + stepDt * 5.2);
        this.streamAlpha = Math.min(1, this.streamAlpha + stepDt * 7.5);
        if (this.activePour.bottleProgress > 0.35) {
          const poured = this.activePour.flowRate * stepDt;
          this._addLiquid(this.activePour.ingredientId, poured);
          this.lastPouredLabel = {
            text: `${ing.shortName} ${Math.round(this.volumes[ing.id] || 0)} ml`,
            color: ing.labelAccent,
            timer: 1.5,
          };

          // Excite surface waves at stream entry point
          this.exciteWave(0.46, Math.min(18, 8 + this.activePour.flowRate * 0.14) * stepDt * 8.5);

          // Micro splash droplets inside/near liquid surface
          if (Math.random() < 0.65 && this.splashes.length < 36) {
            const geom = computeGlassGeometry(geomWidth || 640, geomHeight || 420, this.glassType);
            const surfY = geom.fillYForMl(this.visualFillMl);
            this.splashes.push({
              x: geom.cx + (Math.random() - 0.5) * 14,
              y: surfY,
              vx: (Math.random() - 0.5) * 65,
              vy: -35 - Math.random() * 55,
              r: 1.4 + Math.random() * 2.2,
              color: ing.rgba.slice(),
              life: 0,
              maxLife: 0.28 + Math.random() * 0.22,
            });
          }

          // Extra bubbles when pouring carbonated mixers
          if (ing.carbonation > 0 && this.bubbles.length < 110) {
            for (let b = 0; b < 3; b++) {
              this.bubbles.push({
                nx: (Math.random() * 2 - 1) * 0.85,
                ny: 0.05 + Math.random() * 0.72,
                r: 1.1 + Math.random() * 2.5,
                speed: 0.35 + Math.random() * 0.45,
                wobblePhase: Math.random() * Math.PI * 2,
                wobbleAmp: 0.03 + Math.random() * 0.04,
                alpha: 0.5 + Math.random() * 0.4,
              });
            }
          }
        }
      } else {
        this.streamAlpha = Math.max(0, this.streamAlpha - stepDt * 6.5);
        this.isOverflowing = false;
      }

      if (this.lastPouredLabel) {
        this.lastPouredLabel.timer -= stepDt;
        if (this.lastPouredLabel.timer <= 0) this.lastPouredLabel = null;
      }

      // Passive gentle mixing (very slow; never undo a completed stir/shake blend!)
      if (this.layers.length > 1 && !this.stirAnim.active && !this.shakeAnim.active && this.blendProgress < 0.45) {
        this.blendProgress = Math.min(0.45, this.blendProgress + stepDt * 0.015);
      }

      // Stir animation
      if (this.stirAnim.active) {
        this.stirAnim.progress += stepDt / this.stirAnim.duration;
        this.blendProgress = Math.min(1, this.blendProgress + stepDt * 1.15);
        this.frost = Math.min(1, this.frost + stepDt * 0.28);
        this.exciteWave(0.5 + Math.sin(this.time * 14) * 0.28, 12 * stepDt * 8);
        this.iceBodies.forEach((b) => {
          b.vx += Math.cos(this.time * 8 + b.shimmer) * 1.8 * stepDt;
          b.vAngle += 0.9 * stepDt;
        });
        if (this.stirAnim.progress >= 1) {
          this.stirAnim.active = false;
          this.stirAnim.progress = 0;
          this.blendProgress = 1;
          // Slight chill effect; dry martini strains ice after stir cleanly
          this.emit('stirDone', {});
        }
      } else {
        this.stirAnim.vortex = Math.max(0, this.stirAnim.vortex - stepDt * 0.9);
      }

      // Shake animation
      if (this.shakeAnim.active) {
        this.shakeAnim.progress += stepDt / this.shakeAnim.duration;
        const p = this.shakeAnim.progress;
        const env = Math.sin(p * Math.PI);
        this.shakeAnim.offsetX = Math.sin(p * Math.PI * 12) * 20 * env;
        this.shakeAnim.offsetY = Math.abs(Math.sin(p * Math.PI * 12)) * -18 * env - 16 * env;
        this.shakeAnim.angle = Math.sin(p * Math.PI * 6) * 0.22 * env;
        this.blendProgress = Math.min(1, this.blendProgress + stepDt * 1.6);
        this.frost = Math.min(1, this.frost + stepDt * 0.65);
        // Shaking carbonated drinks loses fizz!
        if (this.carbonation > 0) {
          this.carbonation = Math.max(0.12, this.carbonation - stepDt * 0.55);
          this.foamLevel = Math.min(1, this.foamLevel + stepDt * 0.45);
        }
        if (this.shakeAnim.progress >= 1) {
          this.shakeAnim.active = false;
          this.shakeAnim.progress = 0;
          this.shakeAnim.offsetX = 0;
          this.shakeAnim.offsetY = 0;
          this.shakeAnim.angle = 0;
          this.blendProgress = 1;
          if (this.shakeAnim.strainAfter && this.iceType !== 'none') {
            this.wasChilledWithIce = true;
            this.iceType = 'none';
            this.iceBodies = [];
            this.recomputeTotals();
          }
          this.exciteWave(0.5, 9);
          this.emit('shakeDone', {});
        }
      }

      // Spring-damper wave propagation (clamped strictly so surface never shoots above rim!)
      const stiffness = 135;
      const damping = 5.4;
      const spread = 0.22;
      for (let i = 0; i < this.waveCount; i++) {
        const y = this.waveOffsets[i];
        let acc = -stiffness * y - damping * this.waveVelocities[i];
        if (i > 0) acc += spread * stiffness * (this.waveOffsets[i - 1] - y);
        if (i < this.waveCount - 1) acc += spread * stiffness * (this.waveOffsets[i + 1] - y);
        this.waveVelocities[i] += acc * stepDt;
      }
      for (let i = 0; i < this.waveCount; i++) {
        this.waveOffsets[i] = clamp(this.waveOffsets[i] + this.waveVelocities[i] * stepDt, -7.5, 7.5);
      }

      // Decay foam collar gently
      if (!this.activePour) {
        this.foamLevel = Math.max(this.carbonation * 0.16, this.foamLevel - stepDt * 0.08);
      }

      // Rising carbonation bubbles (normalized coordinates strictly inside liquid!)
      if (this.carbonation > 0.05 && this.totalLiquid > 5) {
        this._bubbleAccum += this.carbonation * 24 * stepDt;
        while (this._bubbleAccum >= 1 && this.bubbles.length < 95) {
          this._bubbleAccum -= 1;
          this.bubbles.push({
            nx: (Math.random() * 2 - 1) * 0.88,
            ny: Math.random() * 0.12,
            r: 0.9 + Math.random() * 2.1,
            speed: 0.18 + Math.random() * 0.30,
            wobblePhase: Math.random() * Math.PI * 2,
            wobbleAmp: 0.025 + Math.random() * 0.035,
            alpha: 0.42 + Math.random() * 0.42,
          });
        }
      }
      for (let i = this.bubbles.length - 1; i >= 0; i--) {
        const b = this.bubbles[i];
        b.ny += b.speed * stepDt;
        b.nx += Math.sin(this.time * 5 + b.wobblePhase) * b.wobbleAmp * stepDt;
        b.nx = clamp(b.nx, -0.9, 0.9);
        if (b.ny >= 0.99 || this.totalLiquid <= 2) {
          this.bubbles.splice(i, 1);
        }
      }

      // Update splash droplets
      for (let i = this.splashes.length - 1; i >= 0; i--) {
        const s = this.splashes[i];
        s.life += stepDt;
        s.x += s.vx * stepDt;
        s.y += s.vy * stepDt;
        s.vy += 260 * stepDt;
        if (s.life >= s.maxLife) {
          this.splashes.splice(i, 1);
        }
      }

      // Buoyant ice physics & gentle pairwise collisions
      const iceCount = this.iceBodies.length;
      for (let i = 0; i < iceCount; i++) {
        const b = this.iceBodies[i];
        const bob = Math.sin(this.time * 2.2 + b.shimmer) * 0.025;
        const targetDepth = b.shape === 'large'
          ? (this.totalLiquid > 15 ? 0.56 : 0.72)
          : b.shape === 'crushed'
            ? clamp(0.16 + (i % 5) * 0.15, 0.14, 0.85)
            : clamp(0.24 + (i % 2) * 0.28, 0.18, 0.72);
        b.depth = lerp(b.depth, clamp(targetDepth + bob, 0.1, 0.9), stepDt * 3.2);
        b.nx += b.vx * stepDt;
        b.vx *= Math.pow(0.18, stepDt);
        b.angle += b.vAngle * stepDt;
        b.vAngle *= Math.pow(0.22, stepDt);
        // Gentle tilt settling
        const wallLimit = Math.max(0.08, 0.88 - b.size * 0.68);
        if (b.nx < -wallLimit) {
          b.nx = -wallLimit;
          b.vx = Math.abs(b.vx) * 0.45;
        } else if (b.nx > wallLimit) {
          b.nx = wallLimit;
          b.vx = -Math.abs(b.vx) * 0.45;
        }
      }
      // Simple repulsion so cubes don't stack identically
      for (let i = 0; i < iceCount; i++) {
        for (let j = i + 1; j < iceCount; j++) {
          const a = this.iceBodies[i];
          const b = this.iceBodies[j];
          const dx = b.nx - a.nx;
          const dy = b.depth - a.depth;
          const dist = Math.hypot(dx, dy) || 0.001;
          const minDist = (a.size + b.size) * 0.65;
          if (dist < minDist) {
            const push = (minDist - dist) * 0.45;
            const nx = dx / dist;
            a.nx -= nx * push;
            b.nx += nx * push;
          }
        }
      }
    }

    getScoringState() {
      return {
        glassType: this.glassType,
        volumes: Object.assign({}, this.volumes),
        iceType: this.iceType,
        wasChilledWithIce: this.wasChilledWithIce,
        garnishes: this.garnishes.slice(),
        stirCount: this.stirCount,
        shakeCount: this.shakeCount,
        lastMethod: this.lastMethod,
        spillCount: this.spillCount,
        spillMl: Math.round(this.spillMl),
      };
    }
  }

  global.MIDNIGHT_BAR = global.MIDNIGHT_BAR || {};
  global.MIDNIGHT_BAR.computeGlassGeometry = computeGlassGeometry;
  global.MIDNIGHT_BAR.BarPhysics = BarPhysics;
})(typeof window !== 'undefined' ? window : globalThis);
