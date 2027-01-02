(function (root) {
  'use strict';

  var BoidsSim = root.BoidsSim = root.BoidsSim || {};

  /**
   * Minimal fallback renderer used only before Phase 3's artistic Renderer module is loaded.
   */
  class FallbackRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 1;
      this.height = 1;
      this.dpr = 1;
    }

    resize(width, height, dpr) {
      this.width = Math.max(1, width);
      this.height = Math.max(1, height);
      this.dpr = dpr || 1;
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';
    }

    render(engine, interaction) {
      var ctx = this.ctx;
      if (!ctx) return;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      var grad = ctx.createLinearGradient(0, 0, 0, this.height);
      grad.addColorStop(0, '#0c1030');
      grad.addColorStop(0.55, '#2b2458');
      grad.addColorStop(1, '#7c527a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);

      // Obstacles
      if (interaction && interaction.obstacles) {
        for (var oi = 0; oi < interaction.obstacles.length; oi++) {
          var obs = interaction.obstacles[oi];
          ctx.beginPath();
          ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(20, 18, 42, 0.85)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(205, 190, 255, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      // Boids
      var boids = engine.boids;
      ctx.fillStyle = 'rgba(14, 12, 28, 0.9)';
      for (var i = 0; i < boids.length; i++) {
        var b = boids[i];
        var cos = Math.cos(b.heading);
        var sin = Math.sin(b.heading);
        var s = 6 * (b.size || 1);
        ctx.beginPath();
        ctx.moveTo(b.x + cos * s, b.y + sin * s);
        ctx.lineTo(b.x - cos * s * 0.7 - sin * s * 0.55, b.y - sin * s * 0.7 + cos * s * 0.55);
        ctx.lineTo(b.x - cos * s * 0.35, b.y - sin * s * 0.35);
        ctx.lineTo(b.x - cos * s * 0.7 + sin * s * 0.55, b.y - sin * s * 0.7 - cos * s * 0.55);
        ctx.closePath();
        ctx.fill();
      }

      // Predator / Attractor indicators
      if (interaction && interaction.predator && interaction.predator.alpha > 0.02) {
        var pred = interaction.predator;
        ctx.beginPath();
        ctx.arc(pred.x, pred.y, 14, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 110, 130, ' + (0.55 * pred.alpha) + ')';
        ctx.fill();
      }
      if (interaction && interaction.attractor && interaction.attractor.alpha > 0.02) {
        var attr = interaction.attractor;
        ctx.beginPath();
        ctx.arc(attr.x, attr.y, 12, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 215, 125, ' + (0.75 * attr.alpha) + ')';
        ctx.fill();
      }

      // Debug overlay
      if (engine.config.debugMode) {
        var snap = engine.getDebugSnapshot(interaction);
        if (snap) {
          ctx.beginPath();
          ctx.arc(snap.x, snap.y, snap.perceptionRadius, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(130, 220, 255, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          var drawVec = function (vx, vy, scale, color) {
            if (Math.hypot(vx, vy) < 1e-4) return;
            ctx.beginPath();
            ctx.moveTo(snap.x, snap.y);
            ctx.lineTo(snap.x + vx * scale, snap.y + vy * scale);
            ctx.strokeStyle = color;
            ctx.lineWidth = 2;
            ctx.stroke();
          };
          drawVec(snap.forces.separation.x, snap.forces.separation.y, 420, '#ff7b89');
          drawVec(snap.forces.alignment.x, snap.forces.alignment.y, 420, '#6ce5ff');
          drawVec(snap.forces.cohesion.x, snap.forces.cohesion.y, 420, '#ffd27d');
        }
      }

      ctx.restore();
    }
  }

  function bootstrap() {
    var canvas = document.getElementById('sky-canvas');
    if (!canvas || !BoidsSim.FlockingEngine) {
      return null;
    }

    var width = Math.max(320, window.innerWidth || 1280);
    var height = Math.max(240, window.innerHeight || 720);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    var engine = new BoidsSim.FlockingEngine(width, height);
    var interaction = typeof BoidsSim.InteractionManager === 'function'
      ? new BoidsSim.InteractionManager(width, height)
      : null;
    var renderer = typeof BoidsSim.Renderer === 'function'
      ? new BoidsSim.Renderer(canvas)
      : new FallbackRenderer(canvas);

    renderer.resize(width, height, dpr);

    var paused = false;
    var ui = null;

    function setPaused(nextPaused) {
      paused = !!nextPaused;
      if (ui && typeof ui.setPaused === 'function') {
        ui.setPaused(paused);
      }
    }

    function resetAll() {
      var def = BoidsSim.DEFAULT_CONFIG;
      engine.updateConfig({
        boidCount: def.boidCount,
        perceptionRadius: def.perceptionRadius,
        separationWeight: def.separationWeight,
        alignmentWeight: def.alignmentWeight,
        cohesionWeight: def.cohesionWeight,
        maxSpeed: def.maxSpeed,
        trailLength: def.trailLength,
        debugMode: false,
        separationRadiusOverride: false
      });
      engine.resetFlock();
      if (interaction) {
        interaction.clearObstacles();
        interaction.setMode('predator');
        interaction.clearPointer();
      }
      setPaused(false);
      if (ui && typeof ui.syncFromState === 'function') {
        ui.syncFromState();
      }
    }

    if (typeof BoidsSim.UIController === 'function') {
      ui = new BoidsSim.UIController({
        engine: engine,
        interaction: interaction,
        onReset: resetAll,
        onPauseToggle: function () {
          setPaused(!paused);
        }
      });
      ui.syncFromState();
    }

    // Resize listener
    function handleResize() {
      width = Math.max(320, window.innerWidth || 1280);
      height = Math.max(240, window.innerHeight || 720);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      engine.resize(width, height);
      if (interaction) {
        interaction.resize(width, height);
      }
      renderer.resize(width, height, dpr);
    }
    window.addEventListener('resize', handleResize);

    // Pointer interaction on canvas
    function getCanvasPos(e) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
      };
    }

    canvas.addEventListener('pointermove', function (e) {
      if (!interaction) return;
      var pos = getCanvasPos(e);
      interaction.setPointer(pos.x, pos.y, true, false);
    });

    canvas.addEventListener('pointerdown', function (e) {
      if (!interaction) return;
      var pos = getCanvasPos(e);
      interaction.pointer.down = true;
      interaction.setPointer(pos.x, pos.y, true, false);

      if (e.button === 0) {
        var res = interaction.handleCanvasClick(pos.x, pos.y, engine, {
          button: 0,
          shiftKey: e.shiftKey,
          altKey: e.altKey
        });
        if (ui && res && (res.action === 'obstacle-added' || res.action === 'boid-selected')) {
          ui.syncFromState();
        }
      }
    });

    canvas.addEventListener('pointerup', function () {
      if (interaction) {
        interaction.pointer.down = false;
      }
    });

    canvas.addEventListener('pointerleave', function () {
      if (interaction) {
        interaction.pointer.down = false;
        interaction.clearPointer();
      }
    });

    canvas.addEventListener('contextmenu', function (e) {
      if (!interaction) return;
      var pos = getCanvasPos(e);
      var removed = interaction.removeObstacleAt(pos.x, pos.y);
      if (removed || interaction.mode === 'obstacle') {
        e.preventDefault();
        if (ui) ui.syncFromState();
      }
    });

    // Animation loop
    var lastTime = performance.now();
    var smoothFps = 60;
    var hudTimer = 0;

    function stepOnce(dtNorm) {
      if (interaction) {
        interaction.update(dtNorm);
      }
      engine.step(dtNorm, interaction);
      if (interaction && interaction.obstacles.length > 0 && typeof interaction.enforceObstacleClearance === 'function') {
        interaction.enforceObstacleClearance(engine.boids);
      }
    }

    function frame(now) {
      var elapsed = now - lastTime;
      lastTime = now;
      if (elapsed > 0 && elapsed < 250) {
        var instFps = 1000 / elapsed;
        smoothFps = smoothFps * 0.9 + instFps * 0.1;
      }

      var dtNorm = Math.max(0.25, Math.min(2.0, elapsed / 16.6667));
      if (!paused) {
        stepOnce(dtNorm);
      }

      renderer.render(engine, interaction, now);

      hudTimer += elapsed;
      if (ui && hudTimer >= 120) {
        hudTimer = 0;
        var snap = engine.config.debugMode ? engine.getDebugSnapshot(interaction) : null;
        ui.updateTelemetry(
          Math.round(smoothFps),
          engine.boids.length,
          interaction ? interaction.obstacles.length : 0,
          snap
        );
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);

    var appApi = {
      engine: engine,
      interaction: interaction,
      renderer: renderer,
      ui: ui,
      getPaused: function () { return paused; },
      setPaused: setPaused,
      stepFrames: function (n, dtNorm) {
        var count = Math.max(1, n | 0);
        var dt = dtNorm || 1.0;
        for (var i = 0; i < count; i++) {
          stepOnce(dt);
        }
        renderer.render(engine, interaction, performance.now());
      },
      renderNow: function () {
        renderer.render(engine, interaction, performance.now());
      },
      resetAll: resetAll
    };

    root.__BOIDS_APP__ = appApi;
    return appApi;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(typeof window !== 'undefined' ? window : globalThis);
