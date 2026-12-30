(function (root) {
  'use strict';

  var BoidsSim = root.BoidsSim = root.BoidsSim || {};
  var TWO_PI = Math.PI * 2;
  var DEG_TO_RAD = Math.PI / 180;

  // Palette constants aligned with UI legend & twilight dusk theme
  var DEBUG_COLORS = {
    separation: '#ff7b89',
    alignment: '#6ce5ff',
    cohesion: '#ffd27d',
    interaction: '#c59bff',
    velocity: '#f4f7ff'
  };

  // Deterministic pseudo-random generator for reproducible starry twilight sky & hills
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * High-performance poetic Canvas 2D renderer for Boids Starling Murmuration.
   *
   * Visual architecture:
   * 1. Pre-rendered offscreen deep blue-violet dusk sky (multi-stop twilight gradient,
   *    soft afterglow, painted dusk clouds, distant horizon hill silhouette) for <0.2ms blit.
   * 2. Subtle live twinkling zenith stars & drifting twilight mist bands.
   * 3. 3-tier batched gossamer luminous flight trails from each boid's Float32Array ring buffer.
   * 4. 3-layer depth-batched articulated starling silhouettes (swept wings + banking rim catch)
   *    evoking natural "黑云压城" murmuration waves at solid 60 FPS for 500 birds.
   * 5. Interactive visuals: soaring Eagle predator, glowing golden-amber Food attractor,
   *    sculpted twilight monolith Cylindrical obstacles.
   * 6. Museum-grade Teaching Debug Mode overlay (perception circle, 270° FOV wedge,
   *    rear blind spot, separation zone, neighbor filaments, labeled force vectors).
   */
  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.width = 1280;
      this.height = 720;
      this.dpr = 1;

      this._skyCanvas = document.createElement('canvas');
      this._skyCtx = this._skyCanvas.getContext('2d');
      this._twinkleStars = [];
      this._cloudWisps = [];
      this._isNeighborMask = new Uint8Array(1024);
    }

    resize(width, height, dpr) {
      this.width = Math.max(1, Math.round(width || 1280));
      this.height = Math.max(1, Math.round(height || 720));
      this.dpr = Math.max(1, Math.min(2, dpr || 1));

      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';

      this._rebuildSkyBackdrop();
    }

    /**
     * Pre-render the deep blue-violet dusk sky, subtle afterglow, twilight cloud bands,
     * static stars, and soft distant horizon hills onto an offscreen canvas.
     */
    _rebuildSkyBackdrop() {
      var w = this.width;
      var h = this.height;
      var dpr = this.dpr;

      this._skyCanvas.width = Math.round(w * dpr);
      this._skyCanvas.height = Math.round(h * dpr);

      var sctx = this._skyCtx;
      if (!sctx) return;

      sctx.save();
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // 1. Deep blue-violet twilight vertical gradient
      var skyGrad = sctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0.00, '#090d24');
      skyGrad.addColorStop(0.22, '#151942');
      skyGrad.addColorStop(0.46, '#2a245c');
      skyGrad.addColorStop(0.67, '#49356e');
      skyGrad.addColorStop(0.83, '#7b507c');
      skyGrad.addColorStop(0.94, '#b87584');
      skyGrad.addColorStop(1.00, '#dca08a');
      sctx.fillStyle = skyGrad;
      sctx.fillRect(0, 0, w, h);

      // 2. Soft low-horizon sunset afterglow radial wash (backlights the dark starling waves)
      var glowX = w * 0.44;
      var glowY = h * 1.03;
      var glowR = Math.max(w * 0.72, h * 0.85);
      var afterglow = sctx.createRadialGradient(glowX, glowY, glowR * 0.04, glowX, glowY, glowR);
      afterglow.addColorStop(0.00, 'rgba(246, 190, 152, 0.34)');
      afterglow.addColorStop(0.28, 'rgba(216, 138, 150, 0.19)');
      afterglow.addColorStop(0.60, 'rgba(128, 86, 158, 0.07)');
      afterglow.addColorStop(1.00, 'rgba(20, 18, 52, 0)');
      sctx.fillStyle = afterglow;
      sctx.fillRect(0, 0, w, h);

      // Secondary upper-right cool indigo zenith veil for poetic depth
      var zenithVeil = sctx.createRadialGradient(w * 0.85, h * 0.08, 10, w * 0.85, h * 0.08, Math.max(w, h) * 0.72);
      zenithVeil.addColorStop(0, 'rgba(11, 14, 42, 0.32)');
      zenithVeil.addColorStop(1, 'rgba(11, 14, 42, 0)');
      sctx.fillStyle = zenithVeil;
      sctx.fillRect(0, 0, w, h);

      var rand = mulberry32(20261220);

      // 3. Static faint twilight stars in the upper 52% of sky
      this._twinkleStars = [];
      var starCount = Math.max(36, Math.min(85, Math.round((w * h) / 14000)));
      for (var si = 0; si < starCount; si++) {
        var sx = rand() * w;
        var sy = Math.pow(rand(), 1.55) * (h * 0.56);
        var sr = 0.45 + rand() * 1.15;
        var heightFade = Math.max(0, 1 - sy / (h * 0.58));
        var baseAlpha = (0.12 + rand() * 0.42) * heightFade;

        if (si < 22) {
          // Animated twinkle subset drawn live each frame
          this._twinkleStars.push({
            x: sx,
            y: sy,
            r: sr,
            alpha: baseAlpha * 1.25,
            phase: rand() * TWO_PI,
            speed: 0.0008 + rand() * 0.0018,
            tint: rand() > 0.35 ? '234, 232, 255' : '255, 224, 210'
          });
        } else {
          sctx.beginPath();
          sctx.arc(sx, sy, sr, 0, TWO_PI);
          sctx.fillStyle = 'rgba(232, 230, 255, ' + baseAlpha.toFixed(3) + ')';
          sctx.fill();
        }
      }

      // 4. Soft painterly twilight cloud bands (static ambient layers)
      var cloudBands = [
        { cx: w * 0.24, cy: h * 0.68, rx: w * 0.34, ry: h * 0.055, color: 'rgba(190, 134, 166, 0.085)' },
        { cx: w * 0.72, cy: h * 0.58, rx: w * 0.32, ry: h * 0.048, color: 'rgba(150, 118, 184, 0.075)' },
        { cx: w * 0.48, cy: h * 0.79, rx: w * 0.46, ry: h * 0.062, color: 'rgba(236, 168, 152, 0.095)' },
        { cx: w * 0.16, cy: h * 0.46, rx: w * 0.28, ry: h * 0.040, color: 'rgba(38, 30, 82, 0.16)' },
        { cx: w * 0.80, cy: h * 0.74, rx: w * 0.30, ry: h * 0.042, color: 'rgba(44, 30, 74, 0.14)' }
      ];
      for (var ci = 0; ci < cloudBands.length; ci++) {
        var c = cloudBands[ci];
        sctx.save();
        sctx.translate(c.cx, c.cy);
        sctx.scale(1, c.ry / Math.max(1, c.rx));
        var cg = sctx.createRadialGradient(0, 0, c.rx * 0.08, 0, 0, c.rx);
        cg.addColorStop(0, c.color);
        cg.addColorStop(0.55, c.color);
        cg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        sctx.fillStyle = cg;
        sctx.beginPath();
        sctx.arc(0, 0, c.rx, 0, TWO_PI);
        sctx.fill();
        sctx.restore();
      }

      // Live slow-drifting mist wisps metadata
      this._cloudWisps = [
        { x: w * 0.2, y: h * 0.74, rx: w * 0.26, ry: h * 0.032, speed: 0.0042, color: 'rgba(224, 172, 178, 0.055)' },
        { x: w * 0.72, y: h * 0.63, rx: w * 0.22, ry: h * 0.026, speed: 0.0028, color: 'rgba(176, 148, 214, 0.048)' }
      ];

      // 5. Distant poetic dusk hills / horizon silhouette (low 5-6% band so sky stays wide open)
      this._drawHorizonSilhouette(sctx, w, h, rand);

      sctx.restore();
    }

    _drawHorizonSilhouette(sctx, w, h, rand) {
      // Far misty ridge
      sctx.beginPath();
      sctx.moveTo(0, h);
      var steps = 48;
      for (var i = 0; i <= steps; i++) {
        var t = i / steps;
        var x = t * w;
        var ridge =
          Math.sin(t * Math.PI * 2.1 + 0.6) * (h * 0.018) +
          Math.sin(t * Math.PI * 5.3 + 1.4) * (h * 0.008) +
          Math.cos(t * Math.PI * 1.1) * (h * 0.012);
        var y = h * 0.945 - ridge;
        sctx.lineTo(x, y);
      }
      sctx.lineTo(w, h);
      sctx.closePath();
      var farHillGrad = sctx.createLinearGradient(0, h * 0.90, 0, h);
      farHillGrad.addColorStop(0, 'rgba(26, 20, 49, 0.58)');
      farHillGrad.addColorStop(1, 'rgba(14, 12, 30, 0.85)');
      sctx.fillStyle = farHillGrad;
      sctx.fill();

      // Closer low dusk treeline silhouette
      sctx.beginPath();
      sctx.moveTo(0, h);
      var treeSteps = 96;
      for (var j = 0; j <= treeSteps; j++) {
        var tj = j / treeSteps;
        var tx = tj * w;
        var baseSlope =
          Math.sin(tj * Math.PI * 1.6 + 2.2) * (h * 0.011) +
          Math.sin(tj * Math.PI * 4.2 + 0.3) * (h * 0.005);
        // Subtle tiny foliage undulation along edges
        var edgeWeight = 0.45 + 0.55 * Math.pow(Math.abs(tj - 0.5) * 2, 1.3);
        var canopy = (rand() * 0.0065 + Math.sin(tj * 42) * 0.0022) * h * edgeWeight;
        var ty = h * 0.974 - baseSlope - canopy;
        sctx.lineTo(tx, ty);
      }
      sctx.lineTo(w, h);
      sctx.closePath();
      sctx.fillStyle = 'rgba(11, 10, 24, 0.92)';
      sctx.fill();
    }

    /**
     * Render a complete twilight frame.
     * @param {Object} engine       FlockingEngine instance
     * @param {Object} interaction  InteractionManager instance (optional)
     * @param {number} nowMs        performance.now() timestamp
     */
    render(engine, interaction, nowMs) {
      var ctx = this.ctx;
      if (!ctx || !engine) return;

      var w = this.width;
      var h = this.height;
      var t = nowMs || 0;

      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      // Layer 1: Cached twilight sky backdrop
      ctx.drawImage(this._skyCanvas, 0, 0, w, h);

      // Layer 2: Subtle animated zenith twinkle stars + slow mist drift
      this._renderAmbientAtmosphere(ctx, t, w, h);

      // Layer 3: Cylindrical obstacles (ambient back-aura & sculpted monolith pillars)
      if (interaction && interaction.obstacles && interaction.obstacles.length > 0) {
        this._renderObstacles(ctx, interaction.obstacles, t);
      }

      // Layer 4: Delicate gossamer luminous flight trails (3 batched opacity/width tiers)
      var trailLength = engine.config ? (engine.config.trailLength | 0) : 18;
      if (trailLength > 1) {
        this._renderTrails(ctx, engine.boids, trailLength);
      }

      // Layer 5: Articulated starling silhouettes ("黑云压城" murmuration depth layers)
      this._renderStarlings(ctx, engine.boids);

      // Layer 6: Interactive cursor entities (Eagle predator / Food attractor glow)
      if (interaction) {
        if (interaction.attractor && interaction.attractor.alpha > 0.015) {
          this._renderAttractor(ctx, interaction.attractor, t);
        }
        if (interaction.predator && interaction.predator.alpha > 0.015) {
          this._renderPredator(ctx, interaction.predator, engine.config, t);
        }
      }

      // Layer 7: Teaching Debug Mode overlay (perception circle, FOV wedge, neighbors, force vectors)
      if (engine.config && engine.config.debugMode) {
        var snap = engine.getDebugSnapshot(interaction);
        if (snap) {
          this._renderDebugOverlay(ctx, engine.boids, snap);
        }
      }

      ctx.restore();
    }

    _renderAmbientAtmosphere(ctx, t, w) {
      // Twinkling dusk stars
      var stars = this._twinkleStars;
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var pulse = 0.52 + 0.48 * Math.sin(t * s.speed + s.phase);
        var a = s.alpha * pulse;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TWO_PI);
        ctx.fillStyle = 'rgba(' + s.tint + ', ' + a.toFixed(3) + ')';
        ctx.fill();
      }

      // Ultra-subtle drifting horizon mist wisps
      var wisps = this._cloudWisps;
      for (var j = 0; j < wisps.length; j++) {
        var c = wisps[j];
        var span = w + c.rx * 2;
        var cx = ((c.x + t * c.speed) % span) - c.rx;
        ctx.save();
        ctx.translate(cx, c.y);
        ctx.scale(1, c.ry / Math.max(1, c.rx));
        var wg = ctx.createRadialGradient(0, 0, c.rx * 0.1, 0, 0, c.rx);
        wg.addColorStop(0, c.color);
        wg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = wg;
        ctx.beginPath();
        ctx.arc(0, 0, c.rx, 0, TWO_PI);
        ctx.fill();
        ctx.restore();
      }
    }

    /**
     * Draw ultra-fine luminous gossamer trails in 3 batched stroke passes (zero allocations).
     */
    _renderTrails(ctx, boids, trailLength) {
      var maxPts = BoidsSim.MAX_TRAIL_POINTS || 40;
      var count = boids.length;
      if (count === 0) return;

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Three progressive luminance/width tiers: tail (oldest) -> mid -> head (newest luminous tip)
      var tiers = [
        { startFrac: 0.00, endFrac: 0.44, width: 0.65, stroke: 'rgba(182, 174, 244, 0.095)' },
        { startFrac: 0.40, endFrac: 0.76, width: 0.95, stroke: 'rgba(218, 206, 255, 0.21)' },
        { startFrac: 0.72, endFrac: 1.00, width: 1.25, stroke: 'rgba(255, 234, 222, 0.35)' }
      ];

      for (var ti = 0; ti < tiers.length; ti++) {
        var tier = tiers[ti];
        ctx.beginPath();
        for (var i = 0; i < count; i++) {
          var b = boids[i];
          var tc = b.trailCount;
          if (tc < 2) continue;

          var len = tc < trailLength ? tc : trailLength;
          if (len < 2) continue;

          var head = b.trailHead;
          var tx = b.trailX;
          var ty = b.trailY;

          var kStart = Math.floor((len - 1) * tier.startFrac);
          var kEnd = Math.ceil((len - 1) * tier.endFrac);
          if (kEnd <= kStart) continue;

          var firstIdx = (head - len + 1 + kStart + maxPts * 2) % maxPts;
          var prevX = tx[firstIdx];
          var prevY = ty[firstIdx];
          ctx.moveTo(prevX, prevY);

          for (var k = kStart + 1; k <= kEnd; k++) {
            var idx = (head - len + 1 + k + maxPts * 2) % maxPts;
            var px = tx[idx];
            var py = ty[idx];
            var dx = px - prevX;
            var dy = py - prevY;
            if (dx * dx + dy * dy < 3600) {
              ctx.lineTo(px, py);
            } else {
              ctx.moveTo(px, py);
            }
            prevX = px;
            prevY = py;
          }
        }
        ctx.lineWidth = tier.width;
        ctx.strokeStyle = tier.stroke;
        ctx.stroke();
      }

      // Delicate rose-pearl panic gleam for actively fleeing birds
      var hasPanic = false;
      for (var p = 0; p < count; p++) {
        if (boids[p].panicLevel > 0.32 && boids[p].trailCount >= 2) {
          if (!hasPanic) {
            hasPanic = true;
            ctx.beginPath();
          }
          var pb = boids[p];
          var pLen = Math.min(pb.trailCount, Math.min(trailLength, 10));
          var pHead = pb.trailHead;
          var ptx = pb.trailX;
          var pty = pb.trailY;
          var pFirst = (pHead - pLen + 1 + maxPts * 2) % maxPts;
          var pPrevX = ptx[pFirst];
          var pPrevY = pty[pFirst];
          ctx.moveTo(pPrevX, pPrevY);
          for (var pk = 1; pk < pLen; pk++) {
            var pIdx = (pHead - pLen + 1 + pk + maxPts * 2) % maxPts;
            var ppx = ptx[pIdx];
            var ppy = pty[pIdx];
            var pdx = ppx - pPrevX;
            var pdy = ppy - pPrevY;
            if (pdx * pdx + pdy * pdy < 3600) {
              ctx.lineTo(ppx, ppy);
            } else {
              ctx.moveTo(ppx, ppy);
            }
            pPrevX = ppx;
            pPrevY = ppy;
          }
        }
      }
      if (hasPanic) {
        ctx.lineWidth = 1.15;
        ctx.strokeStyle = 'rgba(255, 196, 212, 0.36)';
        ctx.stroke();
      }
    }

    /**
     * Draw articulated starling arrow-bird silhouettes grouped into 3 atmospheric depth tones
     * (3 batched fills + 1 subtle sunset banking rim-flash pass for murmuration shimmer waves).
     */
    _renderStarlings(ctx, boids) {
      var count = boids.length;
      if (count === 0) return;

      // 3 velvety twilight ink tones from farthest dusk plum to foreground deep ink-obsidian
      var layers = [
        { minShade: 0.00, maxShade: 0.34, fill: 'rgba(30, 24, 58, 0.80)' },
        { minShade: 0.34, maxShade: 0.68, fill: 'rgba(18, 15, 39, 0.90)' },
        { minShade: 0.68, maxShade: 1.01, fill: 'rgba(10, 9, 24, 0.96)' }
      ];

      for (var li = 0; li < layers.length; li++) {
        var layer = layers[li];
        ctx.beginPath();
        for (var i = 0; i < count; i++) {
          var b = boids[i];
          var shade = typeof b.shade === 'number' ? b.shade : 0.5;
          if (shade < layer.minShade || shade >= layer.maxShade) continue;

          this._appendStarlingPath(ctx, b, 1.0);
        }
        ctx.fillStyle = layer.fill;
        ctx.fill();
      }

      // Subtle twilight rim glint on birds banking sharply (creates organic murmuration wave shimmer!)
      var hasShimmer = false;
      for (var j = 0; j < count; j++) {
        var sb = boids[j];
        var bank = Math.abs(sb.turnRate || 0);
        if (bank > 0.032 || sb.panicLevel > 0.45) {
          if (!hasShimmer) {
            hasShimmer = true;
            ctx.beginPath();
          }
          var s = 6.2 * (sb.size || 1);
          var cos = Math.cos(sb.heading);
          var sin = Math.sin(sb.heading);
          var nx = -sin;
          var ny = cos;
          var flap = Math.sin(sb.wingPhase || 0);
          var wingSpan = s * (0.86 + flap * 0.24);
          var wingBack = s * (0.28 - flap * 0.14);

          // Fine luminous leading-edge catchlight along beak and outer wing
          ctx.moveTo(sb.x - cos * wingBack + nx * wingSpan, sb.y - sin * wingBack + ny * wingSpan);
          ctx.lineTo(sb.x + cos * (s * 1.12), sb.y + sin * (s * 1.12));
          ctx.lineTo(sb.x - cos * wingBack - nx * wingSpan, sb.y - sin * wingBack - ny * wingSpan);
        }
      }
      if (hasShimmer) {
        ctx.lineWidth = 0.75;
        ctx.strokeStyle = 'rgba(244, 214, 224, 0.30)';
        ctx.stroke();
      }
    }

    /**
     * Append a single sleek swept-wing starling silhouette to the current canvas path.
     * Uses direct trig projection (no save/restore/rotate overhead).
     */
    _appendStarlingPath(ctx, b, scaleMult) {
      var s = 6.2 * (b.size || 1) * scaleMult;
      var cos = Math.cos(b.heading);
      var sin = Math.sin(b.heading);
      var nx = -sin;
      var ny = cos;

      // Subtle wingbeat + asymmetric banking foreshortening when turning
      var flap = Math.sin(b.wingPhase || 0);
      var turn = b.turnRate || 0;
      var bankTilt = turn > 0.14 ? 0.14 : (turn < -0.14 ? -0.14 : turn);

      var leftSpan = s * (0.92 + flap * 0.24) * (1 - bankTilt * 1.6);
      var rightSpan = s * (0.92 + flap * 0.24) * (1 + bankTilt * 1.6);
      var wingSweep = s * (0.34 - flap * 0.16);
      var shoulderFwd = s * 0.26;
      var tailBack = s * 0.92;
      var tailHalfW = s * 0.24;
      var beakFwd = s * 1.14;

      var x = b.x;
      var y = b.y;

      // Nose / pointed beak
      ctx.moveTo(x + cos * beakFwd, y + sin * beakFwd);
      // Left leading wing edge -> swept pointed wingtip
      ctx.lineTo(x + cos * shoulderFwd + nx * (leftSpan * 0.36), y + sin * shoulderFwd + ny * (leftSpan * 0.36));
      ctx.lineTo(x - cos * wingSweep + nx * leftSpan, y - sin * wingSweep + ny * leftSpan);
      // Left inner trailing edge -> waist
      ctx.lineTo(x - cos * (s * 0.36) + nx * (s * 0.18), y - sin * (s * 0.36) + ny * (s * 0.18));
      // Sleek notched swallow/starling tail
      ctx.lineTo(x - cos * tailBack + nx * tailHalfW, y - sin * tailBack + ny * tailHalfW);
      ctx.lineTo(x - cos * (s * 0.68), y - sin * (s * 0.68));
      ctx.lineTo(x - cos * tailBack - nx * tailHalfW, y - sin * tailBack - ny * tailHalfW);
      // Right waist -> swept pointed wingtip -> right shoulder
      ctx.lineTo(x - cos * (s * 0.36) - nx * (s * 0.18), y - sin * (s * 0.36) - ny * (s * 0.18));
      ctx.lineTo(x - cos * wingSweep - nx * rightSpan, y - sin * wingSweep - ny * rightSpan);
      ctx.lineTo(x + cos * shoulderFwd - nx * (rightSpan * 0.36), y + sin * shoulderFwd - ny * (rightSpan * 0.36));
      ctx.closePath();
    }

    /**
     * Render sculpted twilight cylindrical obstacle pillars with subtle airflow aura.
     */
    _renderObstacles(ctx, obstacles, t) {
      for (var i = 0; i < obstacles.length; i++) {
        var obs = obstacles[i];
        var x = obs.x;
        var y = obs.y;
        var r = obs.radius;
        var glow = obs.hitGlow || 0;

        // Soft ambient avoidance airflow halo
        var auraR = r + 24 + glow * 10;
        var aura = ctx.createRadialGradient(x, y, r * 0.85, x, y, auraR);
        aura.addColorStop(0, 'rgba(196, 178, 255, ' + (0.14 + glow * 0.24).toFixed(3) + ')');
        aura.addColorStop(0.55, 'rgba(155, 130, 224, ' + (0.05 + glow * 0.10).toFixed(3) + ')');
        aura.addColorStop(1, 'rgba(120, 96, 190, 0)');
        ctx.beginPath();
        ctx.arc(x, y, auraR, 0, TWO_PI);
        ctx.fillStyle = aura;
        ctx.fill();

        // Subtle animated outer airflow guide ring
        var rippleR = r + 10 + Math.sin(t * 0.0024 + i * 1.3) * 2.5;
        ctx.beginPath();
        ctx.arc(x, y, rippleR, 0, TWO_PI);
        ctx.strokeStyle = 'rgba(208, 194, 255, ' + (0.12 + glow * 0.26).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Sculpted twilight basalt pillar cap (3D cylindrical top-left moonlight shading)
        var bodyGrad = ctx.createRadialGradient(x - r * 0.32, y - r * 0.32, r * 0.08, x, y, r);
        bodyGrad.addColorStop(0.0, '#342e5c');
        bodyGrad.addColorStop(0.55, '#191636');
        bodyGrad.addColorStop(1.0, '#0c0b20');
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TWO_PI);
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        // Inner subtle architectural bevel ring
        ctx.beginPath();
        ctx.arc(x, y, r * 0.72, 0, TWO_PI);
        ctx.strokeStyle = 'rgba(182, 166, 236, ' + (0.10 + glow * 0.14).toFixed(3) + ')';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Crisp luminous twilight rim
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TWO_PI);
        ctx.strokeStyle = 'rgba(224, 206, 255, ' + (0.36 + glow * 0.45).toFixed(3) + ')';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }

    /**
     * Render soaring Eagle Predator silhouette and subtle panic shockwave aura.
     */
    _renderPredator(ctx, pred, config, t) {
      var a = pred.alpha;
      var x = pred.x;
      var y = pred.y;
      var pR = (config && config.predatorRadius) || 165;

      // Subtle danger perception perimeter & pulsing swoop shockwave
      var pulse = (pred.pulsePhase % TWO_PI) / TWO_PI;
      var waveR = 26 + pulse * (pR * 0.78);
      var waveAlpha = (1 - pulse) * 0.24 * a;

      ctx.beginPath();
      ctx.arc(x, y, waveR, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(255, 126, 146, ' + waveAlpha.toFixed(3) + ')';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Whisper-thin predator fear boundary halo
      ctx.beginPath();
      ctx.arc(x, y, pR, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(255, 130, 152, ' + (0.10 * a).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 8]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Soft crimson-plum glow behind hawk silhouette
      var aura = ctx.createRadialGradient(x, y, 4, x, y, 44);
      aura.addColorStop(0, 'rgba(255, 110, 136, ' + (0.26 * a).toFixed(3) + ')');
      aura.addColorStop(0.55, 'rgba(176, 68, 108, ' + (0.10 * a).toFixed(3) + ')');
      aura.addColorStop(1, 'rgba(120, 40, 80, 0)');
      ctx.beginPath();
      ctx.arc(x, y, 44, 0, TWO_PI);
      ctx.fillStyle = aura;
      ctx.fill();

      // Majestic soaring Eagle / Hawk silhouette
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(pred.heading);

      var flap = Math.sin(pred.wingPhase || (t * 0.006));
      var span = 24 + flap * 4.5;
      var wingSweep = -4 - flap * 3.2;

      ctx.beginPath();
      // Hooked raptor head
      ctx.moveTo(16.5, 0);
      ctx.quadraticCurveTo(11, -3.2, 6, -3.8);
      // Left broad soaring wing with swept raptor primaries
      ctx.quadraticCurveTo(4, -span * 0.56, wingSweep + 3, -span);
      ctx.lineTo(wingSweep - 4.5, -span * 0.90);
      ctx.lineTo(wingSweep - 6.5, -span * 0.72);
      ctx.quadraticCurveTo(-4, -span * 0.36, -6.5, -4.2);
      // Fanned raptor tail
      ctx.lineTo(-16.5, -6.4);
      ctx.quadraticCurveTo(-18.5, 0, -16.5, 6.4);
      ctx.lineTo(-6.5, 4.2);
      // Right broad soaring wing
      ctx.quadraticCurveTo(-4, span * 0.36, wingSweep - 6.5, span * 0.72);
      ctx.lineTo(wingSweep - 4.5, span * 0.90);
      ctx.lineTo(wingSweep + 3, span);
      ctx.quadraticCurveTo(4, span * 0.56, 6, 3.8);
      ctx.quadraticCurveTo(11, 3.2, 16.5, 0);
      ctx.closePath();

      ctx.fillStyle = 'rgba(16, 8, 26, ' + (0.94 * a).toFixed(3) + ')';
      ctx.fill();
      ctx.lineWidth = 1.15;
      ctx.strokeStyle = 'rgba(255, 148, 166, ' + (0.68 * a).toFixed(3) + ')';
      ctx.stroke();

      ctx.restore();
    }

    /**
     * Render glowing golden-amber Food Attractor lure with swirling orbital halo & motes.
     */
    _renderAttractor(ctx, attr, t) {
      var a = attr.alpha;
      var x = attr.x;
      var y = attr.y;
      var pulse = Math.sin(attr.pulsePhase || (t * 0.004));

      // Warm golden-amber luminous bloom
      var outerR = 86 + pulse * 6;
      var bloom = ctx.createRadialGradient(x, y, 2, x, y, outerR);
      bloom.addColorStop(0.00, 'rgba(255, 240, 192, ' + (0.62 * a).toFixed(3) + ')');
      bloom.addColorStop(0.18, 'rgba(255, 210, 128, ' + (0.30 * a).toFixed(3) + ')');
      bloom.addColorStop(0.55, 'rgba(240, 168, 126, ' + (0.09 * a).toFixed(3) + ')');
      bloom.addColorStop(1.00, 'rgba(240, 168, 126, 0)');
      ctx.beginPath();
      ctx.arc(x, y, outerR, 0, TWO_PI);
      ctx.fillStyle = bloom;
      ctx.fill();

      // Delicate swirling orbital ring guide (~78px preferred orbit)
      var rot = t * 0.0009 * (attr.swirlDir < 0 ? -1 : 1);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.arc(0, 0, 76, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(255, 220, 146, ' + (0.18 * a).toFixed(3) + ')';
      ctx.lineWidth = 1;
      ctx.setLineDash([8, 12]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner pulsing halo ring
      ctx.beginPath();
      ctx.arc(0, 0, 22 + pulse * 3, 0, TWO_PI);
      ctx.strokeStyle = 'rgba(255, 232, 174, ' + (0.42 * a).toFixed(3) + ')';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      // Drifting golden firefly/seed motes orbiting the core
      for (var m = 0; m < 7; m++) {
        var angle = rot * (1.6 + (m % 3) * 0.45) + (m * TWO_PI) / 7;
        var dist = 12 + (m % 4) * 9 + Math.sin(t * 0.003 + m * 2.1) * 3;
        var mx = x + Math.cos(angle) * dist;
        var my = y + Math.sin(angle) * dist;
        var mr = 1.2 + (m % 3) * 0.55;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, TWO_PI);
        ctx.fillStyle = 'rgba(255, 240, 198, ' + ((0.55 + 0.35 * Math.sin(t * 0.005 + m)) * a).toFixed(3) + ')';
        ctx.fill();
      }

      // Luminous core pearl
      ctx.beginPath();
      ctx.arc(x, y, 4.4 + pulse * 0.6, 0, TWO_PI);
      ctx.fillStyle = 'rgba(255, 248, 224, ' + (0.94 * a).toFixed(3) + ')';
      ctx.fill();
    }

    /**
     * Render Teaching Debug Mode overlay: perception disk, forward FOV wedge,
     * rear blind spot, inner separation zone, neighbor filaments, and labeled force vectors.
     */
    _renderDebugOverlay(ctx, boids, snap) {
      var x = snap.x;
      var y = snap.y;
      var r = snap.perceptionRadius;
      var sepR = snap.separationRadius;
      var heading = snap.heading;
      var halfFov = ((snap.fovAngleDeg || 270) * 0.5) * DEG_TO_RAD;
      var startA = heading - halfFov;
      var endA = heading + halfFov;

      // 1. Forward FOV perception sector fill
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, r, startA, endA, false);
      ctx.closePath();
      var fovGrad = ctx.createRadialGradient(x, y, 4, x, y, r);
      fovGrad.addColorStop(0, 'rgba(108, 229, 255, 0.14)');
      fovGrad.addColorStop(0.75, 'rgba(108, 229, 255, 0.075)');
      fovGrad.addColorStop(1, 'rgba(108, 229, 255, 0.03)');
      ctx.fillStyle = fovGrad;
      ctx.fill();

      // Forward FOV outer arc + side rays
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(startA) * r, y + Math.sin(startA) * r);
      ctx.lineTo(x, y);
      ctx.lineTo(x + Math.cos(endA) * r, y + Math.sin(endA) * r);
      ctx.strokeStyle = 'rgba(108, 229, 255, 0.34)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, r, startA, endA, false);
      ctx.strokeStyle = 'rgba(108, 229, 255, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Rear blind-spot dashed arc
      if ((snap.fovAngleDeg || 270) < 359) {
        ctx.beginPath();
        ctx.arc(x, y, r, endA, startA + TWO_PI, false);
        ctx.strokeStyle = 'rgba(202, 188, 245, 0.28)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 2. Inner separation radius ring
      if (sepR > 2) {
        ctx.beginPath();
        ctx.arc(x, y, sepR, 0, TWO_PI);
        ctx.fillStyle = 'rgba(255, 123, 137, 0.06)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 123, 137, 0.56)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 3. Visible neighbor filaments & adaptive-opacity highlight halos (stays airy even in dense flocks)
      var neighbors = snap.neighborIndices || [];
      if (neighbors.length > 0) {
        var densityScale = Math.min(1, 3.6 / Math.sqrt(neighbors.length));
        var lineAlpha = Math.max(0.06, 0.28 * densityScale);
        var ringAlpha = Math.max(0.16, 0.62 * densityScale);
        var ringRadius = neighbors.length > 40 ? 4.4 : 6.0;

        ctx.beginPath();
        for (var ni = 0; ni < neighbors.length; ni++) {
          var nIdx = neighbors[ni];
          var nb = boids[nIdx];
          if (!nb) continue;
          ctx.moveTo(x, y);
          ctx.lineTo(nb.x, nb.y);
        }
        ctx.strokeStyle = 'rgba(136, 228, 255, ' + lineAlpha.toFixed(3) + ')';
        ctx.lineWidth = 0.75;
        ctx.stroke();

        ctx.beginPath();
        for (var nj = 0; nj < neighbors.length; nj++) {
          var nb2 = boids[neighbors[nj]];
          if (!nb2) continue;
          ctx.moveTo(nb2.x + ringRadius, nb2.y);
          ctx.arc(nb2.x, nb2.y, ringRadius, 0, TWO_PI);
        }
        ctx.strokeStyle = 'rgba(136, 228, 255, ' + ringAlpha.toFixed(3) + ')';
        ctx.lineWidth = 0.95;
        ctx.stroke();
      }

      // 4. Crisp focal bird highlight silhouette + focus ring
      var focalBoid = boids[snap.boidIndex];
      if (focalBoid) {
        ctx.beginPath();
        ctx.arc(x, y, 11.5, 0, TWO_PI);
        ctx.strokeStyle = 'rgba(255, 246, 220, 0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        this._appendStarlingPath(ctx, focalBoid, 1.32);
        ctx.fillStyle = '#fff8e8';
        ctx.fill();
        ctx.strokeStyle = '#181434';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 5. Color-coded labeled force vectors + velocity vector
      var forces = snap.forces;
      if (forces) {
        // Velocity vector (scaled cleanly to ~42-68px)
        this._drawVectorArrow(ctx, x, y, snap.vx * 14, snap.vy * 14, DEBUG_COLORS.velocity, '速度', true, 24, 72);

        // Classic three flocking forces (scaled strongly for clear readability)
        var forceScale = 520;
        this._drawVectorArrow(ctx, x, y, forces.separation.x * forceScale, forces.separation.y * forceScale, DEBUG_COLORS.separation, '分离', false, 20, 108);
        this._drawVectorArrow(ctx, x, y, forces.alignment.x * forceScale, forces.alignment.y * forceScale, DEBUG_COLORS.alignment, '对齐', false, 20, 108);
        this._drawVectorArrow(ctx, x, y, forces.cohesion.x * forceScale, forces.cohesion.y * forceScale, DEBUG_COLORS.cohesion, '凝聚', false, 20, 108);

        // External interaction vector (predator + attractor + obstacle)
        var extX = (forces.predator ? forces.predator.x : 0) +
          (forces.attractor ? forces.attractor.x : 0) +
          (forces.obstacle ? forces.obstacle.x : 0);
        var extY = (forces.predator ? forces.predator.y : 0) +
          (forces.attractor ? forces.attractor.y : 0) +
          (forces.obstacle ? forces.obstacle.y : 0);
        if (extX * extX + extY * extY > 1e-7) {
          this._drawVectorArrow(ctx, x, y, extX * forceScale, extY * forceScale, DEBUG_COLORS.interaction, '交互', false, 22, 118);
        }
      }
    }

    _drawVectorArrow(ctx, ox, oy, dx, dy, color, label, dashed, minPx, maxPx) {
      var len = Math.sqrt(dx * dx + dy * dy);
      if (!Number.isFinite(len) || len < 1.2) return;

      var drawLen = len;
      if (drawLen < minPx) drawLen = minPx;
      if (drawLen > maxPx) drawLen = maxPx;

      var ux = dx / len;
      var uy = dy / len;
      var ex = ox + ux * drawLen;
      var ey = oy + uy * drawLen;

      // Subtle dark halo behind vector shaft for readability over any twilight tone
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = 'rgba(8, 8, 22, 0.55)';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Main colored vector shaft
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ex, ey);
      ctx.strokeStyle = color;
      ctx.lineWidth = dashed ? 1.8 : 2.2;
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Crisp filled arrowhead
      var headLen = 8.5;
      var headWidth = 4.5;
      var px = -uy;
      var py = ux;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - ux * headLen + px * headWidth, ey - uy * headLen + py * headWidth);
      ctx.lineTo(ex - ux * headLen - px * headWidth, ey - uy * headLen - py * headWidth);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      // Compact pill label near arrowhead
      if (label) {
        var lx = ex + ux * 13;
        var ly = ey + uy * 13;
        ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(10, 10, 26, 0.85)';
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = color;
        ctx.fillText(label, lx, ly);
      }
    }
  }

  BoidsSim.Renderer = Renderer;
})(typeof window !== 'undefined' ? window : globalThis);
