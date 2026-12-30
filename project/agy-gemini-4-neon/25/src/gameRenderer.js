(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module && module.exports && typeof require === 'function';
  const gameMod = isNode ? require('./game.js') : (root.NeuroFlappy || {});
  const GAME_CONFIG = gameMod.GAME_CONFIG || {
    width: 540,
    height: 620,
    groundHeight: 68,
    playHeight: 552,
    birdX: 132,
    birdRadius: 13,
    pipeWidth: 62,
    pipeGap: 138,
  };

  const FONT_SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif';
  const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace';
  const TWO_PI = Math.PI * 2;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function createDeterministicRng(seed) {
    let a = (seed >>> 0) || 0x1337c0de;
    return function next() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r || 0, w * 0.5, h * 0.5));
    ctx.beginPath();
    if (radius <= 0) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      return;
    }
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.arcTo(x + w, y, x + w, y + radius, radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
    ctx.lineTo(x + radius, y + h);
    ctx.arcTo(x, y + h, x, y + h - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
    ctx.closePath();
  }

  function drawEllipsePath(ctx, cx, cy, rx, ry, rotation) {
    if (typeof ctx.ellipse === 'function') {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rotation || 0, 0, TWO_PI);
      return;
    }
    ctx.save();
    ctx.translate(cx, cy);
    if (rotation) ctx.rotate(rotation);
    ctx.scale(rx, ry);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TWO_PI);
    ctx.restore();
  }

  function setDashSafe(ctx, segments) {
    if (typeof ctx.setLineDash === 'function') {
      ctx.setLineDash(segments);
    }
  }

  function measureTextWidthSafe(ctx, text, approxCharWidth) {
    if (typeof ctx.measureText === 'function') {
      const m = ctx.measureText(text);
      if (m && typeof m.width === 'number') {
        return m.width;
      }
    }
    return String(text).length * (approxCharWidth || 7.5);
  }

  function makeLinearGradient(ctx, x0, y0, x1, y1, stops, fallback) {
    if (typeof ctx.createLinearGradient !== 'function') {
      return fallback;
    }
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    if (!grad || typeof grad.addColorStop !== 'function') {
      return fallback;
    }
    for (let i = 0; i < stops.length; i += 2) {
      grad.addColorStop(stops[i], stops[i + 1]);
    }
    return grad;
  }

  function makeRadialGradient(ctx, x0, y0, r0, x1, y1, r1, stops, fallback) {
    if (typeof ctx.createRadialGradient !== 'function') {
      return fallback;
    }
    const grad = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
    if (!grad || typeof grad.addColorStop !== 'function') {
      return fallback;
    }
    for (let i = 0; i < stops.length; i += 2) {
      grad.addColorStop(stops[i], stops[i + 1]);
    }
    return grad;
  }

  class GameRenderer {
    constructor(options = {}) {
      this.config = Object.assign({}, GAME_CONFIG, options.config || {});
      if (
        options.config &&
        options.config.playHeight === undefined &&
        (options.config.height !== undefined || options.config.groundHeight !== undefined)
      ) {
        this.config.playHeight = this.config.height - this.config.groundHeight;
      }

      this._initScenery();
    }

    _initScenery() {
      const lw = this.config.width;
      const playH = this.config.playHeight;
      const rand = createDeterministicRng(20260419);

      // 32 deterministic static stars in the upper sky
      const starTints = ['#e0f2fe', '#bae6fd', '#f8fafc', '#fde68a', '#7dd3fc'];
      this.stars = new Array(32);
      for (let i = 0; i < 32; i++) {
        this.stars[i] = {
          x: 14 + rand() * (lw - 28),
          y: 16 + rand() * (playH * 0.54),
          r: 0.75 + rand() * 1.25,
          baseAlpha: 0.24 + rand() * 0.52,
          twinkleSpeed: 0.022 + rand() * 0.045,
          phase: rand() * TWO_PI,
          tint: starTints[Math.floor(rand() * starTints.length)],
        };
      }

      // 5 stylized soft parallax clouds
      const cloudSpan = lw + 180;
      this.clouds = new Array(5);
      for (let i = 0; i < 5; i++) {
        const baseX = (i / 5) * cloudSpan + rand() * 48;
        const baseY = 74 + (i % 3) * 48 + rand() * 24;
        const scale = 0.78 + rand() * 0.45;
        this.clouds[i] = {
          x: baseX,
          y: baseY,
          scale,
          alpha: 0.075 + rand() * 0.055,
          span: cloudSpan,
          puffs: [
            { dx: -32 * scale, dy: 6 * scale, rx: 24 * scale, ry: 12 * scale },
            { dx: -10 * scale, dy: -4 * scale, rx: 30 * scale, ry: 16 * scale },
            { dx: 18 * scale, dy: 0, rx: 27 * scale, ry: 14 * scale },
            { dx: 38 * scale, dy: 7 * scale, rx: 20 * scale, ry: 10 * scale },
          ],
        };
      }

      // Distant parallax cyber-lab skyline blocks (tile width = lw)
      this.skylineTileWidth = lw;
      this.skylineBlocks = [];
      let sx = 0;
      let idx = 0;
      while (sx < lw) {
        const bw = 24 + Math.floor(rand() * 34);
        const bh = 36 + Math.floor(rand() * 88);
        const hasSpire = rand() > 0.62;
        const hasDome = !hasSpire && bw >= 34 && rand() > 0.58;
        const windows = [];
        const cols = Math.max(1, Math.floor((bw - 10) / 9));
        const rows = Math.max(1, Math.floor((bh - 18) / 14));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (rand() > 0.64) {
              windows.push({
                rx: 6 + c * 9,
                ry: 10 + r * 14,
                bright: rand() > 0.7,
              });
            }
          }
        }
        this.skylineBlocks.push({
          x: sx,
          w: bw,
          h: bh,
          hasSpire,
          spireH: hasSpire ? 12 + Math.floor(rand() * 20) : 0,
          hasDome,
          windows,
          id: idx++,
        });
        sx += bw + 4 + Math.floor(rand() * 12);
      }

      // Far rolling horizon hills (tile width = lw)
      this.hillPoints = [];
      const hillSegs = 12;
      for (let i = 0; i <= hillSegs; i++) {
        const t = i / hillSegs;
        const h = 48 + Math.sin(t * TWO_PI) * 18 + Math.sin(t * TWO_PI * 2 + 1.1) * 11;
        this.hillPoints.push({ x: t * lw, y: playH - h });
      }
    }

    render(ctx, width, height, world, state = {}) {
      if (!ctx) return;

      const cfg = this.config;
      const lw = cfg.width;
      const lh = cfg.height;
      const drawW = width > 0 ? width : lw;
      const drawH = height > 0 ? height : lh;

      const uiState = state || {};
      const mode = uiState.mode || 'flock';
      const generation = uiState.generation !== undefined ? uiState.generation : 1;
      const birds = world && Array.isArray(world.birds) ? world.birds : [];
      const totalPopulation = uiState.totalPopulation !== undefined ? uiState.totalPopulation : birds.length;
      const allTimeBestScore = uiState.allTimeBestScore !== undefined ? uiState.allTimeBestScore : 0;
      const speedMultiplier = uiState.speedMultiplier !== undefined ? uiState.speedMultiplier : 1;
      const paused = Boolean(uiState.paused);
      const showSensors = uiState.showSensors !== undefined ? Boolean(uiState.showSensors) : true;
      const challengeResult = uiState.challengeResult || null;
      const toastText = uiState.toastText || '';
      const toastAlpha = typeof uiState.toastAlpha === 'number' ? uiState.toastAlpha : 0;

      const frameCount = world && typeof world.frameCount === 'number' ? world.frameCount : 0;
      const groundOffset = world && typeof world.groundOffset === 'number' ? world.groundOffset : 0;
      const pipes = world && Array.isArray(world.pipes) ? world.pipes : [];
      const feathers = world && Array.isArray(world.feathers) ? world.feathers : [];
      const aliveCount = world && typeof world.aliveCount === 'number' ? world.aliveCount : 0;
      const bestScoreThisRound = world && typeof world.bestScoreThisRound === 'number' ? world.bestScoreThisRound : 0;

      // Identify human bird & AI leader cleanly across modes
      let humanBird = null;
      let aiLeader = null;
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        if (!b) continue;
        if (b.isHuman) {
          humanBird = b;
        } else if (!aiLeader) {
          aiLeader = b;
        }
      }

      if (mode === 'challenge') {
        if (world && world.leaderBird && !world.leaderBird.isHuman) {
          aiLeader = world.leaderBird;
        } else {
          let bestAi = null;
          for (let i = 0; i < birds.length; i++) {
            const b = birds[i];
            if (!b || b.isHuman) continue;
            if (!bestAi || (b.alive && !bestAi.alive) || b.pipesPassed > bestAi.pipesPassed) {
              bestAi = b;
            }
          }
          aiLeader = bestAi;
        }
      } else {
        aiLeader = (world && world.leaderBird) ? world.leaderBird : aiLeader;
      }

      const focusBird = (aiLeader && aiLeader.alive) ? aiLeader : null;
      const nextPipe = (world && typeof world.getNextPipe === 'function')
        ? world.getNextPipe(focusBird ? focusBird.x : cfg.birdX)
        : (pipes[0] || null);

      ctx.save();
      ctx.scale(drawW / lw, drawH / lh);
      ctx.beginPath();
      ctx.rect(0, 0, lw, lh);
      ctx.clip();

      // 1. Sky, stars, telemetry grid, parallax skyline & clouds
      this._drawBackground(ctx, lw, cfg.playHeight, frameCount);

      // 2. Pipes & explicit gap measurement indicator on nextPipe
      this._drawPipes(ctx, pipes, nextPipe, cfg.playHeight);
      if (nextPipe) {
        this._drawGapMeasurement(ctx, nextPipe, lw);
      }

      // 3. Sensor sightlines from focus bird to upcoming pipe gap
      if (showSensors && focusBird && nextPipe) {
        this._drawSensors(ctx, focusBird, nextPipe);
      }

      // 4. Feather particles of eliminated birds
      if (feathers.length > 0) {
        this._drawFeathers(ctx, feathers);
      }

      // 5. Birds (flock / solo / challenge)
      if (mode === 'flock') {
        this._drawFlockBirds(ctx, birds, aiLeader, aliveCount);
        if (aiLeader && aiLeader.alive) {
          this._drawLeaderBird(ctx, aiLeader, frameCount, '#1', 0);
        }
      } else if (mode === 'solo') {
        if (aiLeader && aiLeader.alive) {
          this._drawLeaderBird(ctx, aiLeader, frameCount, 'SOLO 冠军', 0);
        }
      } else if (mode === 'challenge') {
        const bothAlive = Boolean(aiLeader && aiLeader.alive && humanBird && humanBird.alive);
        const closeVertical = bothAlive && Math.abs(humanBird.y - aiLeader.y) < 26;
        if (aiLeader && aiLeader.alive) {
          this._drawLeaderBird(ctx, aiLeader, frameCount, 'AI 冠军', closeVertical ? 4 : 0);
        }
        if (humanBird && humanBird.alive) {
          this._drawHumanBird(ctx, humanBird, frameCount, closeVertical ? -10 : 0);
        }
      }

      // 6. Scrolling Cyber Ground
      this._drawGround(ctx, lw, lh, cfg.playHeight, groundOffset);

      // 7. Top Glassmorphic HUD
      this._drawHUD(ctx, lw, {
        mode,
        generation,
        aliveCount,
        totalPopulation,
        bestScoreThisRound,
        allTimeBestScore,
        speedMultiplier,
        paused,
        humanBird,
        aiLeader,
        challengeResult,
      });

      // 8. Challenge finish modal overlay
      if (challengeResult && challengeResult.finished) {
        this._drawChallengeResult(ctx, lw, cfg.playHeight, challengeResult, frameCount);
      }

      // 9. Celebratory bottom toast banner
      if (toastText && toastAlpha > 0.02) {
        this._drawToast(ctx, lw, cfg.playHeight, toastText, toastAlpha);
      }

      ctx.restore();
    }

    _drawBackground(ctx, lw, playH, frameCount) {
      // Deep cyber-lab twilight vertical gradient
      const skyGrad = makeLinearGradient(
        ctx,
        0,
        0,
        0,
        playH,
        [
          0, '#071022',
          0.52, '#0d2140',
          0.86, '#153459',
          1, '#1a4268',
        ],
        '#0d2140'
      );
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, lw, playH);

      // Subtle atmospheric horizon cyan bloom
      const horizonGlow = makeRadialGradient(
        ctx,
        lw * 0.5,
        playH * 0.96,
        12,
        lw * 0.5,
        playH * 0.96,
        lw * 0.72,
        [
          0, 'rgba(56, 189, 248, 0.14)',
          0.55, 'rgba(14, 165, 233, 0.05)',
          1, 'rgba(14, 165, 233, 0)',
        ],
        'rgba(56, 189, 248, 0.05)'
      );
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, playH * 0.35, lw, playH * 0.65);

      // Subtle twinkling stars
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const twinkle = 0.55 + 0.45 * Math.sin(frameCount * s.twinkleSpeed + s.phase);
        ctx.globalAlpha = s.baseAlpha * twinkle;
        ctx.fillStyle = s.tint;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TWO_PI);
        ctx.fill();

        if (s.r > 1.55) {
          ctx.strokeStyle = s.tint;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(s.x - s.r * 2.2, s.y);
          ctx.lineTo(s.x + s.r * 2.2, s.y);
          ctx.moveTo(s.x, s.y - s.r * 2.2);
          ctx.lineTo(s.x, s.y + s.r * 2.2);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // Faint cyan telemetry horizon grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.055)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      const gridStepY = 46;
      for (let gy = gridStepY; gy < playH; gy += gridStepY) {
        ctx.moveTo(0, gy + 0.5);
        ctx.lineTo(lw, gy + 0.5);
      }
      const gridStepX = 54;
      const gridOffX = (frameCount * 0.25) % gridStepX;
      for (let gx = -gridOffX; gx <= lw; gx += gridStepX) {
        ctx.moveTo(gx + 0.5, 0);
        ctx.lineTo(gx + 0.5, playH);
      }
      ctx.stroke();

      // Parallax soft clouds drifting slowly
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        const cx = ((c.x - frameCount * 0.45) % c.span + c.span) % c.span - 90;
        ctx.fillStyle = `rgba(148, 210, 255, ${c.alpha.toFixed(3)})`;
        for (let p = 0; p < c.puffs.length; p++) {
          const puff = c.puffs[p];
          drawEllipsePath(ctx, cx + puff.dx, c.y + puff.dy, puff.rx, puff.ry, 0);
          ctx.fill();
        }
      }

      // Far parallax rolling silhouette hills
      const hillOff = (frameCount * 0.14) % lw;
      ctx.fillStyle = 'rgba(10, 27, 52, 0.72)';
      for (let copy = 0; copy < 2; copy++) {
        const baseX = copy * lw - hillOff;
        ctx.beginPath();
        ctx.moveTo(baseX, playH);
        for (let i = 0; i < this.hillPoints.length; i++) {
          ctx.lineTo(baseX + this.hillPoints[i].x, this.hillPoints[i].y);
        }
        ctx.lineTo(baseX + lw, playH);
        ctx.closePath();
        ctx.fill();
      }

      // Distant parallax cyber-lab skyline silhouette (scrolls at frameCount * 0.25)
      const skyTileW = this.skylineTileWidth;
      const skyOff = (frameCount * 0.25) % skyTileW;
      for (let copy = 0; copy < 2; copy++) {
        const baseX = copy * skyTileW - skyOff;
        for (let i = 0; i < this.skylineBlocks.length; i++) {
          const b = this.skylineBlocks[i];
          const bx = baseX + b.x;
          if (bx + b.w < -10 || bx > lw + 10) continue;
          const by = playH - b.h;

          ctx.fillStyle = 'rgba(8, 20, 40, 0.84)';
          ctx.fillRect(bx, by, b.w, b.h);

          // Subtle cyber top edge
          ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.fillRect(bx, by, b.w, 1.5);

          if (b.hasSpire) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(bx + b.w * 0.5, by);
            ctx.lineTo(bx + b.w * 0.5, by - b.spireH);
            ctx.stroke();
            ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
            ctx.beginPath();
            ctx.arc(bx + b.w * 0.5, by - b.spireH, 1.5, 0, TWO_PI);
            ctx.fill();
          } else if (b.hasDome) {
            ctx.fillStyle = 'rgba(10, 26, 50, 0.9)';
            ctx.beginPath();
            ctx.arc(bx + b.w * 0.5, by, b.w * 0.34, Math.PI, 0);
            ctx.fill();
          }

          // Subtle window lights
          for (let w = 0; w < b.windows.length; w++) {
            const win = b.windows[w];
            ctx.fillStyle = win.bright ? 'rgba(125, 211, 252, 0.24)' : 'rgba(56, 189, 248, 0.12)';
            ctx.fillRect(bx + win.rx, by + win.ry, 3.5, 5);
          }
        }
      }
    }

    _drawPipes(ctx, pipes, nextPipe, playH) {
      const capHeight = 22;
      const capOverhang = 4;

      for (let i = 0; i < pipes.length; i++) {
        const pipe = pipes[i];
        if (!pipe) continue;

        const px = pipe.x;
        const pw = pipe.width;
        const isNext = nextPipe && pipe.id === nextPipe.id;

        // Cylindrical 3D-shaded emerald/teal gradient
        const bodyGrad = makeLinearGradient(
          ctx,
          px,
          0,
          px + pw,
          0,
          [
            0.0, '#064e3b',
            0.16, '#047857',
            0.35, '#10b981',
            0.48, '#6ee7b7',
            0.62, '#10b981',
            0.86, '#047857',
            1.0, '#022c22',
          ],
          '#10b981'
        );

        const capX = px - capOverhang;
        const capW = pw + capOverhang * 2;
        const capGrad = makeLinearGradient(
          ctx,
          capX,
          0,
          capX + capW,
          0,
          [
            0.0, '#043d2e',
            0.16, '#059669',
            0.34, '#34d399',
            0.47, '#a7f3d0',
            0.62, '#10b981',
            0.85, '#047857',
            1.0, '#022c22',
          ],
          '#34d399'
        );

        const neonStroke = isNext ? 'rgba(110, 231, 183, 0.62)' : 'rgba(52, 211, 153, 0.34)';

        // --- TOP PIPE ---
        const topCapH = Math.min(capHeight, Math.max(0, pipe.gapTop));
        const topBodyH = Math.max(0, pipe.gapTop - topCapH);

        if (topBodyH > 0) {
          ctx.fillStyle = bodyGrad;
          ctx.fillRect(px, 0, pw, topBodyH + 2);

          // Shadow band immediately above cap
          ctx.fillStyle = 'rgba(2, 20, 16, 0.35)';
          ctx.fillRect(px, Math.max(0, topBodyH - 4), pw, 5);

          ctx.strokeStyle = neonStroke;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + 0.5, 0);
          ctx.lineTo(px + 0.5, topBodyH);
          ctx.moveTo(px + pw - 0.5, 0);
          ctx.lineTo(px + pw - 0.5, topBodyH);
          ctx.stroke();
        }

        if (topCapH > 0) {
          const topCapY = pipe.gapTop - topCapH;
          drawRoundedRect(ctx, capX, topCapY, capW, topCapH, 4);
          ctx.fillStyle = capGrad;
          ctx.fill();

          // Bevel highlight & subtle neon edge
          ctx.fillStyle = 'rgba(209, 250, 229, 0.36)';
          ctx.fillRect(capX + 3, topCapY + 2, capW - 6, 2);
          ctx.fillStyle = 'rgba(2, 24, 18, 0.38)';
          ctx.fillRect(capX + 2, pipe.gapTop - 3, capW - 4, 2.5);

          drawRoundedRect(ctx, capX + 0.5, topCapY + 0.5, capW - 1, topCapH - 1, 4);
          ctx.strokeStyle = neonStroke;
          ctx.lineWidth = isNext ? 1.4 : 1;
          ctx.stroke();
        }

        // --- BOTTOM PIPE ---
        const botSpace = Math.max(0, playH - pipe.gapBottom);
        const botCapH = Math.min(capHeight, botSpace);
        const botBodyY = pipe.gapBottom + botCapH;
        const botBodyH = Math.max(0, playH - botBodyY);

        if (botBodyH > 0) {
          ctx.fillStyle = bodyGrad;
          ctx.fillRect(px, botBodyY - 2, pw, botBodyH + 2);

          // Cast shadow underneath bottom cap
          ctx.fillStyle = 'rgba(2, 20, 16, 0.44)';
          ctx.fillRect(px, botBodyY, pw, 6);

          ctx.strokeStyle = neonStroke;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px + 0.5, botBodyY);
          ctx.lineTo(px + 0.5, playH);
          ctx.moveTo(px + pw - 0.5, botBodyY);
          ctx.lineTo(px + pw - 0.5, playH);
          ctx.stroke();
        }

        if (botCapH > 0) {
          drawRoundedRect(ctx, capX, pipe.gapBottom, capW, botCapH, 4);
          ctx.fillStyle = capGrad;
          ctx.fill();

          // Top lip specular highlight
          ctx.fillStyle = 'rgba(209, 250, 229, 0.45)';
          ctx.fillRect(capX + 3, pipe.gapBottom + 2, capW - 6, 2.2);
          ctx.fillStyle = 'rgba(2, 24, 18, 0.34)';
          ctx.fillRect(capX + 2, pipe.gapBottom + botCapH - 3, capW - 4, 2.2);

          drawRoundedRect(ctx, capX + 0.5, pipe.gapBottom + 0.5, capW - 1, botCapH - 1, 4);
          ctx.strokeStyle = neonStroke;
          ctx.lineWidth = isNext ? 1.4 : 1;
          ctx.stroke();
        }
      }
    }

    _drawGapMeasurement(ctx, pipe, lw) {
      const cx = pipe.x + pipe.width * 0.5;
      const topY = pipe.gapTop + 3;
      const botY = pipe.gapBottom - 3;
      const midY = pipe.gapCenter;

      if (cx < -20 || cx > lw + 20) return;

      ctx.save();

      // Subtle glowing vertical dashed bracket spanning gapTop to gapBottom
      ctx.strokeStyle = 'rgba(56, 235, 205, 0.78)';
      ctx.lineWidth = 1.5;
      setDashSafe(ctx, [4, 4]);
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, botY);
      ctx.stroke();
      setDashSafe(ctx, []);

      // Top & bottom horizontal tick brackets + tiny arrows
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      // Top tick
      ctx.moveTo(cx - 10, topY);
      ctx.lineTo(cx + 10, topY);
      ctx.moveTo(cx - 3.5, topY + 5);
      ctx.lineTo(cx, topY);
      ctx.lineTo(cx + 3.5, topY + 5);
      // Bottom tick
      ctx.moveTo(cx - 10, botY);
      ctx.lineTo(cx + 10, botY);
      ctx.moveTo(cx - 3.5, botY - 5);
      ctx.lineTo(cx, botY);
      ctx.lineTo(cx + 3.5, botY - 5);
      ctx.stroke();

      // Glowing center target diamond at gapCenter
      const glow = makeRadialGradient(
        ctx,
        cx,
        midY,
        1,
        cx,
        midY,
        13,
        [
          0, 'rgba(103, 232, 249, 0.55)',
          0.6, 'rgba(52, 211, 153, 0.2)',
          1, 'rgba(52, 211, 153, 0)',
        ],
        'rgba(103, 232, 249, 0.3)'
      );
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, midY, 13, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#a5f3fc';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, midY - 4.5);
      ctx.lineTo(cx + 4.5, midY);
      ctx.lineTo(cx, midY + 4.5);
      ctx.lineTo(cx - 4.5, midY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crisp pill label: "间距 138px"
      const label = `间距 ${Math.round(pipe.gapHeight)}px`;
      ctx.font = `600 10.5px ${FONT_MONO}`;
      const textW = measureTextWidthSafe(ctx, label, 6.8);
      const pillW = Math.ceil(textW + 14);
      const pillH = 19;

      let pillX = cx + 10;
      if (pillX + pillW > lw - 8) {
        pillX = cx - 10 - pillW;
      }
      pillX = clamp(pillX, 6, lw - pillW - 6);
      const pillY = midY - pillH * 0.5;

      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 9.5);
      ctx.fillStyle = 'rgba(6, 20, 38, 0.84)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.68)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#a7f3d0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pillX + pillW * 0.5, midY + 0.5);

      ctx.restore();
    }

    _drawSensors(ctx, bird, nextPipe) {
      const bx = bird.x;
      const by = bird.y;
      const tx = nextPipe.x;
      const topY = nextPipe.gapTop;
      const botY = nextPipe.gapBottom;

      ctx.save();

      // Subtle translucent lidar scan cone
      ctx.fillStyle = 'rgba(56, 189, 248, 0.055)';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, topY);
      ctx.lineTo(tx, botY);
      ctx.closePath();
      ctx.fill();

      // Dashed sightline beam to upper gap corner
      setDashSafe(ctx, [5, 4]);
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.58)';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, topY);
      ctx.stroke();

      // Dashed sightline beam to lower gap corner
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.58)';
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(tx, botY);
      ctx.stroke();

      // Horizontal ΔX indicator line
      const dxTargetX = Math.max(bx, tx);
      if (dxTargetX - bx > 8) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.52)';
        ctx.lineWidth = 1.15;
        setDashSafe(ctx, [3, 4]);
        ctx.beginPath();
        ctx.moveTo(bx + bird.radius, by);
        ctx.lineTo(dxTargetX, by);
        ctx.stroke();

        // Compact ΔX readout tag when there is comfortable span
        const dxSpan = dxTargetX - bx;
        if (dxSpan > 62) {
          setDashSafe(ctx, []);
          const dxPx = Math.max(0, Math.round((nextPipe.x + nextPipe.width) - bx));
          const dxLabel = `ΔX ${dxPx}`;
          ctx.font = `600 9.5px ${FONT_MONO}`;
          const tw = measureTextWidthSafe(ctx, dxLabel, 6);
          const lx = bx + dxSpan * 0.52;
          const ly = by - 10;

          drawRoundedRect(ctx, lx - tw * 0.5 - 5, ly - 7, tw + 10, 14, 7);
          ctx.fillStyle = 'rgba(10, 20, 38, 0.72)';
          ctx.fill();
          ctx.fillStyle = '#fde68a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(dxLabel, lx, ly + 0.5);
        }
      }

      setDashSafe(ctx, []);

      // Crisp anchor dots at upper & lower pipe gap corners
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(tx, topY, 3.2, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(tx, botY, 3.2, 0, TWO_PI);
      ctx.fill();

      ctx.restore();
    }

    _drawFeathers(ctx, feathers) {
      for (let i = 0; i < feathers.length; i++) {
        const f = feathers[i];
        if (!f || f.alpha <= 0.01) continue;

        const len = (f.size || 5) * 1.65;
        const w = (f.size || 5) * 0.52;

        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.angle || 0);
        ctx.globalAlpha = clamp(f.alpha, 0, 1);

        // Tapered curved feather body
        ctx.beginPath();
        ctx.moveTo(-len * 0.52, 0);
        ctx.quadraticCurveTo(0, -w, len * 0.56, 0);
        ctx.quadraticCurveTo(0, w * 0.85, -len * 0.52, 0);
        ctx.closePath();
        ctx.fillStyle = f.color || '#7dd3fc';
        ctx.fill();

        // Delicate white quill highlight stroke
        ctx.beginPath();
        ctx.moveTo(-len * 0.68, 0.15);
        ctx.quadraticCurveTo(0, -w * 0.12, len * 0.48, 0);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
        ctx.lineWidth = 0.85;
        ctx.stroke();

        ctx.restore();
      }
    }

    _drawFlockBirds(ctx, birds, leaderBird, aliveCount) {
      const flockAlpha = aliveCount > 25 ? 0.54 : 0.76;

      ctx.save();
      ctx.globalAlpha = flockAlpha;
      for (let i = 0; i < birds.length; i++) {
        const bird = birds[i];
        if (!bird || !bird.alive || bird === leaderBird || bird.isHuman) continue;
        this._drawStandardBird(ctx, bird);
      }
      ctx.restore();
    }

    _drawStandardBird(ctx, bird) {
      const r = bird.radius || 13;
      const flapBoost = bird.flapAnimTimer > 0 ? 1.55 : 0.85;
      const wingAngle = Math.sin(bird.wingPhase || 0) * 0.65 * flapBoost;

      ctx.save();
      ctx.translate(bird.x, bird.y);
      ctx.rotate(bird.rotation || 0);

      // Subtle tail feathers
      ctx.fillStyle = bird.color || '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-r * 0.88, -2);
      ctx.lineTo(-r * 1.38, -5.5);
      ctx.lineTo(-r * 1.18, 0);
      ctx.lineTo(-r * 1.36, 4.5);
      ctx.lineTo(-r * 0.88, 2.5);
      ctx.closePath();
      ctx.fill();

      // Smooth oval body
      drawEllipsePath(ctx, 0, 0, r * 1.12, r * 0.9, 0);
      ctx.fillStyle = bird.color || '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.58)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Soft belly highlight
      drawEllipsePath(ctx, r * 0.08, r * 0.34, r * 0.68, r * 0.36, -0.1);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.fill();

      // Animated flapping wing
      ctx.save();
      ctx.translate(-r * 0.16, r * 0.06);
      ctx.rotate(wingAngle);
      drawEllipsePath(ctx, -r * 0.14, 0, r * 0.54, r * 0.31, -0.18);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
      ctx.restore();

      // Sharp beak
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(r * 0.88, -r * 0.12);
      ctx.lineTo(r * 1.48, r * 0.06);
      ctx.lineTo(r * 0.88, r * 0.25);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(r * 0.86, r * 0.14);
      ctx.lineTo(r * 1.34, r * 0.18);
      ctx.lineTo(r * 0.86, r * 0.36);
      ctx.closePath();
      ctx.fill();

      // Crisp eye + dark pupil
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.45, -r * 0.24, 3.6, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(r * 0.53, -r * 0.24, 1.85, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.57, -r * 0.31, 0.65, 0, TWO_PI);
      ctx.fill();

      ctx.restore();
    }

    _drawTrail(ctx, trail, style) {
      if (!Array.isArray(trail) || trail.length < 2) return;
      const len = trail.length;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      for (let i = 1; i < len; i++) {
        const p0 = trail[i - 1];
        const p1 = trail[i];
        const t = i / (len - 1);
        const alpha = t * t * style.maxAlpha;

        ctx.strokeStyle = style.getOuterColor(t, alpha);
        ctx.lineWidth = 1.4 + t * style.maxWidth;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();

        if (t > 0.35) {
          ctx.strokeStyle = style.getCoreColor(t, alpha * 0.85);
          ctx.lineWidth = 0.7 + t * (style.maxWidth * 0.36);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      ctx.restore();
    }

    _drawLeaderBird(ctx, bird, frameCount, badgeText, badgeOffsetY) {
      // 1. Tapered glowing gold-to-red flight trail
      this._drawTrail(ctx, bird.trail, {
        maxAlpha: 0.78,
        maxWidth: 6.8,
        getOuterColor: (t, a) => {
          const g = Math.round(68 + t * 145);
          const b = Math.round(68 * (1 - t) + 36 * t);
          return `rgba(251, ${g}, ${b}, ${a.toFixed(3)})`;
        },
        getCoreColor: (_t, a) => `rgba(254, 249, 195, ${a.toFixed(3)})`,
      });

      const pulse = 0.5 + 0.5 * Math.sin(frameCount * 0.14);
      const r = (bird.radius || 13) * 1.08;
      const flapBoost = bird.flapAnimTimer > 0 ? 1.6 : 0.9;
      const wingAngle = Math.sin(bird.wingPhase || 0) * 0.72 * flapBoost;

      // 2. Pulsing radiant red-gold aura
      ctx.save();
      const outerR = 27 + pulse * 6;
      const redAura = makeRadialGradient(
        ctx,
        bird.x,
        bird.y,
        4,
        bird.x,
        bird.y,
        outerR,
        [
          0, 'rgba(239, 68, 68, 0.34)',
          0.55, 'rgba(239, 68, 68, 0.16)',
          1, 'rgba(239, 68, 68, 0)',
        ],
        'rgba(239, 68, 68, 0.22)'
      );
      ctx.fillStyle = redAura;
      ctx.beginPath();
      ctx.arc(bird.x, bird.y, outerR, 0, TWO_PI);
      ctx.fill();

      const innerR = 19 + pulse * 3;
      const goldHalo = makeRadialGradient(
        ctx,
        bird.x,
        bird.y,
        2,
        bird.x,
        bird.y,
        innerR,
        [
          0, 'rgba(254, 240, 138, 0.55)',
          0.55, 'rgba(251, 191, 36, 0.35)',
          1, 'rgba(251, 191, 36, 0)',
        ],
        'rgba(251, 191, 36, 0.36)'
      );
      ctx.fillStyle = goldHalo;
      ctx.beginPath();
      ctx.arc(bird.x, bird.y, innerR, 0, TWO_PI);
      ctx.fill();

      // Subtle glowing halo ring
      ctx.strokeStyle = `rgba(251, 146, 60, ${(0.36 + pulse * 0.26).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bird.x, bird.y, r + 4.5 + pulse * 2, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();

      // 3. Molten gold champion bird body + crown
      ctx.save();
      ctx.translate(bird.x, bird.y);
      ctx.rotate(bird.rotation || 0);

      // Flame-tinted tail feathers
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, -3);
      ctx.lineTo(-r * 1.48, -6.5);
      ctx.lineTo(-r * 1.18, 0);
      ctx.lineTo(-r * 1.46, 5.5);
      ctx.lineTo(-r * 0.85, 3);
      ctx.closePath();
      ctx.fill();

      // Golden body gradient (#fef08a -> #f59e0b -> #dc2626 trim)
      const bodyGrad = makeLinearGradient(
        ctx,
        -r * 0.4,
        -r,
        r * 0.4,
        r,
        [
          0.0, '#fef08a',
          0.48, '#f59e0b',
          0.86, '#ea580c',
          1.0, '#dc2626',
        ],
        '#f59e0b'
      );
      drawEllipsePath(ctx, 0, 0, r * 1.14, r * 0.92, 0);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Upper golden specular sheen
      drawEllipsePath(ctx, -r * 0.08, -r * 0.34, r * 0.64, r * 0.28, -0.15);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.fill();

      // Bright gold flapping wing
      ctx.save();
      ctx.translate(-r * 0.16, r * 0.06);
      ctx.rotate(wingAngle);
      drawEllipsePath(ctx, -r * 0.14, 0, r * 0.58, r * 0.33, -0.18);
      ctx.fillStyle = '#fef9c3';
      ctx.fill();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      // Sharp beak
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(r * 0.88, -r * 0.14);
      ctx.lineTo(r * 1.54, r * 0.04);
      ctx.lineTo(r * 0.88, r * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(r * 0.88, r * 0.16);
      ctx.lineTo(r * 1.36, r * 0.2);
      ctx.lineTo(r * 0.88, r * 0.38);
      ctx.closePath();
      ctx.fill();

      // Eye + sharp glint
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.45, -r * 0.24, 4.1, 0, TWO_PI);
      ctx.fill();
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 0.7;
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(r * 0.54, -r * 0.24, 2.1, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.59, -r * 0.32, 0.8, 0, TWO_PI);
      ctx.fill();

      // Tiny crisp 3-point golden crown right above its head
      const cy = -r * 0.88;
      ctx.beginPath();
      ctx.moveTo(-6.5, cy + 1);
      ctx.lineTo(-7.5, cy - 6.5);
      ctx.lineTo(-2.8, cy - 3);
      ctx.lineTo(0, cy - 8.5);
      ctx.lineTo(2.8, cy - 3);
      ctx.lineTo(7.5, cy - 6.5);
      ctx.lineTo(6.5, cy + 1);
      ctx.closePath();
      ctx.fillStyle = '#fde047';
      ctx.fill();
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tiny ruby jewel at center of crown
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, cy - 1.5, 1.3, 0, TWO_PI);
      ctx.fill();

      ctx.restore();

      // 4. Upright floating sleek badge pill (#1 / AI 冠军 / SOLO 冠军)
      this._drawBirdBadge(
        ctx,
        bird.x,
        Math.max(62, bird.y - 34 + (badgeOffsetY || 0)),
        badgeText || '#1',
        {
          bgTop: 'rgba(153, 27, 27, 0.92)',
          bgBottom: 'rgba(180, 83, 9, 0.92)',
          border: '#fbbf24',
          text: '#fef08a',
        }
      );
    }

    _drawHumanBird(ctx, bird, frameCount, badgeOffsetY) {
      // 1. Glowing electric cyan flight trail
      this._drawTrail(ctx, bird.trail, {
        maxAlpha: 0.82,
        maxWidth: 6.4,
        getOuterColor: (t, a) => {
          const g = Math.round(132 + t * 88);
          return `rgba(56, ${g}, 248, ${a.toFixed(3)})`;
        },
        getCoreColor: (_t, a) => `rgba(224, 242, 254, ${a.toFixed(3)})`,
      });

      const pulse = 0.5 + 0.5 * Math.sin(frameCount * 0.16 + 1.2);
      const r = (bird.radius || 13) * 1.06;
      const flapBoost = bird.flapAnimTimer > 0 ? 1.65 : 0.9;
      const wingAngle = Math.sin(bird.wingPhase || 0) * 0.72 * flapBoost;

      // 2. Pulsing electric cyan halo
      ctx.save();
      const haloR = 25 + pulse * 5;
      const cyanHalo = makeRadialGradient(
        ctx,
        bird.x,
        bird.y,
        3,
        bird.x,
        bird.y,
        haloR,
        [
          0, 'rgba(56, 189, 248, 0.48)',
          0.55, 'rgba(14, 165, 233, 0.2)',
          1, 'rgba(14, 165, 233, 0)',
        ],
        'rgba(56, 189, 248, 0.3)'
      );
      ctx.fillStyle = cyanHalo;
      ctx.beginPath();
      ctx.arc(bird.x, bird.y, haloR, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = `rgba(125, 211, 252, ${(0.42 + pulse * 0.25).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bird.x, bird.y, r + 4 + pulse * 1.8, 0, TWO_PI);
      ctx.stroke();
      ctx.restore();

      // 3. Bright cyan/cobalt body with crisp white rim
      ctx.save();
      ctx.translate(bird.x, bird.y);
      ctx.rotate(bird.rotation || 0);

      // Tail feathers
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, -3);
      ctx.lineTo(-r * 1.44, -6);
      ctx.lineTo(-r * 1.16, 0);
      ctx.lineTo(-r * 1.42, 5);
      ctx.lineTo(-r * 0.85, 3);
      ctx.closePath();
      ctx.fill();

      const bodyGrad = makeLinearGradient(
        ctx,
        -r * 0.3,
        -r,
        r * 0.3,
        r,
        [
          0.0, '#bae6fd',
          0.45, '#0ea5e9',
          1.0, '#0369a1',
        ],
        '#0ea5e9'
      );
      drawEllipsePath(ctx, 0, 0, r * 1.14, r * 0.92, 0);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = 1.65;
      ctx.stroke();

      // Flapping wing
      ctx.save();
      ctx.translate(-r * 0.16, r * 0.06);
      ctx.rotate(wingAngle);
      drawEllipsePath(ctx, -r * 0.14, 0, r * 0.56, r * 0.32, -0.18);
      ctx.fillStyle = '#e0f2fe';
      ctx.fill();
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();

      // Beak
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(r * 0.88, -r * 0.12);
      ctx.lineTo(r * 1.5, r * 0.05);
      ctx.lineTo(r * 0.88, r * 0.25);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(r * 0.88, r * 0.15);
      ctx.lineTo(r * 1.32, r * 0.19);
      ctx.lineTo(r * 0.88, r * 0.36);
      ctx.closePath();
      ctx.fill();

      // Crisp eye
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.45, -r * 0.24, 4, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(r * 0.54, -r * 0.24, 2, 0, TWO_PI);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r * 0.58, -r * 0.32, 0.75, 0, TWO_PI);
      ctx.fill();

      ctx.restore();

      // 4. Floating YOU badge
      this._drawBirdBadge(
        ctx,
        bird.x,
        Math.max(62, bird.y - 34 + (badgeOffsetY || 0)),
        'YOU',
        {
          bgTop: 'rgba(3, 105, 161, 0.94)',
          bgBottom: 'rgba(14, 116, 144, 0.94)',
          border: '#38bdf8',
          text: '#ffffff',
        }
      );
    }

    _drawBirdBadge(ctx, cx, cy, label, theme) {
      ctx.save();
      ctx.font = `700 10.5px ${FONT_SANS}`;
      const textW = measureTextWidthSafe(ctx, label, 7.5);
      const pillW = Math.max(28, Math.ceil(textW + 14));
      const pillH = 18;
      const px = cx - pillW * 0.5;
      const py = cy - pillH * 0.5;

      const grad = makeLinearGradient(
        ctx,
        px,
        py,
        px,
        py + pillH,
        [0, theme.bgTop, 1, theme.bgBottom],
        theme.bgTop
      );
      drawRoundedRect(ctx, px, py, pillW, pillH, 9);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Small downward pointer
      ctx.fillStyle = theme.border;
      ctx.beginPath();
      ctx.moveTo(cx - 3.5, py + pillH);
      ctx.lineTo(cx + 3.5, py + pillH);
      ctx.lineTo(cx, py + pillH + 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = theme.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy + 0.5);
      ctx.restore();
    }

    _drawGround(ctx, lw, lh, playH, groundOffset) {
      const groundH = lh - playH;
      if (groundH <= 0) return;

      ctx.save();

      // Dark slate cyber-ground base gradient
      const baseGrad = makeLinearGradient(
        ctx,
        0,
        playH,
        0,
        lh,
        [
          0, '#0b1324',
          0.45, '#080e1c',
          1, '#060a14',
        ],
        '#0b1324'
      );
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, playH, lw, groundH);

      // Luminous emerald-cyan top grass/energy strip
      const stripH = Math.min(11, groundH);
      const stripGrad = makeLinearGradient(
        ctx,
        0,
        playH,
        0,
        playH + stripH,
        [
          0, '#34d399',
          0.55, '#10b981',
          1, '#047857',
        ],
        '#10b981'
      );
      ctx.fillStyle = stripGrad;
      ctx.fillRect(0, playH, lw, stripH);

      // Animated diagonal chevron pattern synced to world.groundOffset (mod 48; 24 divides 48 evenly)
      const period = 24;
      const offset = ((groundOffset || 0) % period + period) % period;

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, playH, lw, stripH);
      ctx.clip();
      ctx.fillStyle = 'rgba(167, 243, 208, 0.34)';
      for (let x = -period - offset; x < lw + period; x += period) {
        ctx.beginPath();
        ctx.moveTo(x, playH + stripH);
        ctx.lineTo(x + 9, playH);
        ctx.lineTo(x + 17, playH);
        ctx.lineTo(x + 8, playH + stripH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Lower ground scrolling cyber-telemetry slanted ribs
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, playH + stripH, lw, groundH - stripH);
      ctx.clip();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.085)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = -period * 2 - offset; x < lw + period * 2; x += period) {
        ctx.moveTo(x + 14, playH + stripH + 2);
        ctx.lineTo(x - 10, lh);
      }
      ctx.stroke();

      // Subtle horizontal telemetry line & ruler ticks
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, playH + stripH + 14.5);
      ctx.lineTo(lw, playH + stripH + 14.5);
      ctx.stroke();

      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      for (let x = -period - offset; x < lw + period; x += period) {
        ctx.fillRect(x, playH + stripH + 11, 1.5, 7);
      }
      ctx.restore();

      // Crisp neon top horizon border line
      ctx.fillStyle = '#6ee7b7';
      ctx.fillRect(0, playH, lw, 2);

      // Subtle upward glow on horizon seam
      const seamGlow = makeLinearGradient(
        ctx,
        0,
        playH - 8,
        0,
        playH,
        [0, 'rgba(52, 211, 153, 0)', 1, 'rgba(52, 211, 153, 0.24)'],
        'rgba(52, 211, 153, 0.12)'
      );
      ctx.fillStyle = seamGlow;
      ctx.fillRect(0, playH - 8, lw, 8);

      ctx.restore();
    }

    _drawHUD(ctx, lw, info) {
      const isChallenge = info.mode === 'challenge';
      const isSolo = info.mode === 'solo';
      const padX = isChallenge ? 10 : 12;
      const topY = 10;
      const pillH = 44;

      // --- TOP-LEFT PILL: Mode / Generation + Alive Counter + Vitality Bar ---
      const leftW = isChallenge ? 156 : 178;
      this._drawGlassPill(ctx, padX, topY, leftW, pillH, 12);

      const dotColor = isChallenge ? '#38bdf8' : (isSolo ? '#fbbf24' : '#34d399');
      ctx.fillStyle = dotColor;
      ctx.beginPath();
      ctx.arc(padX + 14, topY + 15, 3.6, 0, TWO_PI);
      ctx.fill();

      const modeTitle = isChallenge
        ? '人机挑战'
        : (isSolo ? 'Solo 冠军秀' : `第 ${info.generation} 代`);

      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 12.5px ${FONT_SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(modeTitle, padX + 23, topY + 15);

      if (isSolo || isChallenge) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = `600 10px ${FONT_MONO}`;
        ctx.textAlign = 'right';
        ctx.fillText(`G${info.generation}`, padX + leftW - 10, topY + 15);
      }

      // Live alive counter + sleek mini vitality bar
      const totalPop = Math.max(0, info.totalPopulation || 0);
      const alive = Math.max(0, info.aliveCount || 0);
      const ratio = totalPop > 0 ? clamp(alive / totalPop, 0, 1) : 0;
      const vitalityColor = ratio > 0.45 ? '#34d399' : (ratio > 0.16 ? '#fbbf24' : '#f87171');

      ctx.fillStyle = '#cbd5e1';
      ctx.font = `600 10.5px ${FONT_MONO}`;
      ctx.textAlign = 'left';
      ctx.fillText(`存活 ${alive} / ${totalPop}`, padX + 11, topY + 32);

      const barW = isChallenge ? 48 : 62;
      const barH = 5;
      const barX = padX + leftW - barW - 10;
      const barY = topY + 29.5;
      drawRoundedRect(ctx, barX, barY, barW, barH, 2.5);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.fill();

      if (ratio > 0) {
        drawRoundedRect(ctx, barX, barY, Math.max(4, barW * ratio), barH, 2.5);
        ctx.fillStyle = vitalityColor;
        ctx.fill();
      }

      // --- TOP-RIGHT PILL: Current Round Score + All-Time Best + Speed Badge ---
      const rightW = isChallenge ? 156 : 186;
      const rightX = lw - padX - rightW;
      this._drawGlassPill(ctx, rightX, topY, rightW, pillH, 12);

      const bestNow = Math.max(0, info.bestScoreThisRound || 0);
      const allTime = Math.max(bestNow, info.allTimeBestScore || 0);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 10.5px ${FONT_SANS}`;
      ctx.fillText('得分', rightX + 11, topY + 15);
      ctx.fillStyle = '#fef08a';
      ctx.font = `700 13px ${FONT_MONO}`;
      ctx.fillText(String(bestNow), rightX + 38, topY + 15);

      ctx.fillStyle = '#94a3b8';
      ctx.font = `600 10.5px ${FONT_SANS}`;
      ctx.fillText('最高', rightX + 11, topY + 32);
      ctx.fillStyle = '#6ee7b7';
      ctx.font = `700 12px ${FONT_MONO}`;
      ctx.fillText(String(allTime), rightX + 38, topY + 32);

      // Speed multiplier badge
      const spd = info.speedMultiplier || 1;
      const spdText = `${spd}x`;
      const spdBg = spd >= 20
        ? 'rgba(236, 72, 153, 0.26)'
        : (spd >= 5 ? 'rgba(245, 158, 11, 0.26)' : 'rgba(56, 189, 248, 0.2)');
      const spdBorder = spd >= 20
        ? 'rgba(244, 114, 182, 0.7)'
        : (spd >= 5 ? 'rgba(251, 191, 36, 0.7)' : 'rgba(56, 189, 248, 0.55)');
      const spdTextColor = spd >= 20 ? '#fbcfe8' : (spd >= 5 ? '#fde68a' : '#bae6fd');

      const badgeW = isChallenge ? 42 : 46;
      const badgeH = 24;
      const badgeX = rightX + rightW - badgeW - 9;
      const badgeY = topY + (pillH - badgeH) * 0.5;
      drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 8);
      ctx.fillStyle = spdBg;
      ctx.fill();
      ctx.strokeStyle = spdBorder;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = spdTextColor;
      ctx.font = `700 11.5px ${FONT_MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(spdText, badgeX + badgeW * 0.5, badgeY + badgeH * 0.5 + 0.5);

      // --- TOP-CENTER: Challenge VS Scoreboard Pill ---
      if (isChallenge) {
        const cr = info.challengeResult;
        const humanScore = cr && typeof cr.humanScore === 'number'
          ? cr.humanScore
          : (info.humanBird ? info.humanBird.pipesPassed : 0);
        const aiScore = cr && typeof cr.aiScore === 'number'
          ? cr.aiScore
          : (info.aiLeader ? info.aiLeader.pipesPassed : 0);

        const vsW = 178;
        const vsH = 38;
        const vsX = (lw - vsW) * 0.5;
        const vsY = topY + 3;
        this._drawGlassPill(ctx, vsX, vsY, vsW, vsH, 12, 'rgba(56, 189, 248, 0.42)');

        ctx.textBaseline = 'middle';
        ctx.textAlign = 'right';
        ctx.font = `700 12px ${FONT_MONO}`;
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(`YOU ${humanScore}`, lw * 0.5 - 16, vsY + vsH * 0.5 + 0.5);

        ctx.textAlign = 'center';
        ctx.font = `700 10.5px ${FONT_SANS}`;
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('VS', lw * 0.5, vsY + vsH * 0.5 + 0.5);

        ctx.textAlign = 'left';
        ctx.font = `700 12px ${FONT_MONO}`;
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(`AI ${aiScore}`, lw * 0.5 + 16, vsY + vsH * 0.5 + 0.5);
      }

      // --- PAUSED BADGE ---
      if (info.paused) {
        const pw = 84;
        const ph = 24;
        const px = (lw - pw) * 0.5;
        const py = isChallenge ? topY + 46 : topY + 10;

        drawRoundedRect(ctx, px, py, pw, ph, 12);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.fillStyle = '#fde68a';
        ctx.font = `700 11px ${FONT_SANS}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('已暂停', lw * 0.5, py + ph * 0.5 + 0.5);
      }
    }

    _drawGlassPill(ctx, x, y, w, h, r, borderColor) {
      drawRoundedRect(ctx, x, y, w, h, r);
      ctx.fillStyle = 'rgba(8, 17, 34, 0.78)';
      ctx.fill();
      ctx.strokeStyle = borderColor || 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle inner specular highlight along top edge
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + r, y + 1.5);
      ctx.lineTo(x + w - r, y + 1.5);
      ctx.stroke();
    }

    _drawChallengeResult(ctx, lw, playH, result, frameCount) {
      ctx.save();

      // Soft focus backdrop dim
      ctx.fillStyle = 'rgba(4, 10, 22, 0.44)';
      ctx.fillRect(0, 0, lw, playH);

      const cardW = 352;
      const cardH = 212;
      const cx = (lw - cardW) * 0.5;
      const cy = playH * 0.47 - cardH * 0.5;

      const winner = result.winner || 'tie';
      let bannerText = '⚡ 平局！实力相当!';
      let accentColor = '#a78bfa';
      let bannerBg = 'rgba(139, 92, 246, 0.22)';

      if (winner === 'human') {
        bannerText = '🏆 你击败了 AI 冠军!';
        accentColor = '#38bdf8';
        bannerBg = 'rgba(14, 165, 233, 0.22)';
      } else if (winner === 'ai') {
        bannerText = '🤖 AI 冠军获胜!';
        accentColor = '#fbbf24';
        bannerBg = 'rgba(245, 158, 11, 0.22)';
      }

      // Glassmorphic card shell
      drawRoundedRect(ctx, cx, cy, cardW, cardH, 16);
      ctx.fillStyle = 'rgba(9, 19, 38, 0.9)';
      ctx.fill();
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Winner header strip
      drawRoundedRect(ctx, cx + 14, cy + 14, cardW - 28, 38, 10);
      ctx.fillStyle = bannerBg;
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 17px ${FONT_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bannerText, lw * 0.5, cy + 33);

      // Score comparison panels
      const boxW = 132;
      const boxH = 82;
      const boxY = cy + 66;
      const leftBoxX = cx + 22;
      const rightBoxX = cx + cardW - 22 - boxW;

      // Human score box
      drawRoundedRect(ctx, leftBoxX, boxY, boxW, boxH, 12);
      ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
      ctx.fill();
      ctx.strokeStyle = winner === 'human' ? '#38bdf8' : 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = winner === 'human' ? 1.5 : 1;
      ctx.stroke();

      ctx.fillStyle = '#7dd3fc';
      ctx.font = `700 11.5px ${FONT_SANS}`;
      ctx.fillText('YOU 人类玩家', leftBoxX + boxW * 0.5, boxY + 22);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 30px ${FONT_MONO}`;
      ctx.fillText(String(result.humanScore ?? 0), leftBoxX + boxW * 0.5, boxY + 55);

      // Center VS label
      ctx.fillStyle = '#94a3b8';
      ctx.font = `700 14px ${FONT_MONO}`;
      ctx.fillText('VS', lw * 0.5, boxY + boxH * 0.5);

      // AI score box
      drawRoundedRect(ctx, rightBoxX, boxY, boxW, boxH, 12);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
      ctx.fill();
      ctx.strokeStyle = winner === 'ai' ? '#fbbf24' : 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = winner === 'ai' ? 1.5 : 1;
      ctx.stroke();

      ctx.fillStyle = '#fde68a';
      ctx.font = `700 11.5px ${FONT_SANS}`;
      ctx.fillText('AI 进化冠军', rightBoxX + boxW * 0.5, boxY + 22);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 30px ${FONT_MONO}`;
      ctx.fillText(String(result.aiScore ?? 0), rightBoxX + boxW * 0.5, boxY + 55);

      // Bottom prompt pill with subtle breathing highlight
      const promptPulse = 0.72 + 0.28 * Math.sin(frameCount * 0.1);
      const promptW = 244;
      const promptH = 32;
      const promptX = (lw - promptW) * 0.5;
      const promptY = cy + cardH - promptH - 16;

      drawRoundedRect(ctx, promptX, promptY, promptW, promptH, 16);
      ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
      ctx.fill();
      ctx.strokeStyle = `rgba(148, 163, 184, ${(0.45 * promptPulse).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = `rgba(226, 232, 240, ${promptPulse.toFixed(3)})`;
      ctx.font = `600 12.5px ${FONT_SANS}`;
      ctx.fillText('按 Space / 点击画布 再来一局', lw * 0.5, promptY + promptH * 0.5 + 0.5);

      ctx.restore();
    }

    _drawToast(ctx, lw, playH, toastText, toastAlpha) {
      ctx.save();
      ctx.globalAlpha = clamp(toastAlpha, 0, 1);

      ctx.font = `700 12.5px ${FONT_SANS}`;
      const textW = measureTextWidthSafe(ctx, toastText, 9);
      const pillW = clamp(Math.ceil(textW + 30), 156, lw - 32);
      const pillH = 32;
      const px = (lw - pillW) * 0.5;
      const py = playH - 46;

      drawRoundedRect(ctx, px, py, pillW, pillH, 16);
      ctx.fillStyle = 'rgba(12, 24, 46, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(toastText, lw * 0.5, py + pillH * 0.5 + 0.5);

      ctx.restore();
    }
  }

  GameRenderer.drawRoundedRect = drawRoundedRect;

  const exportsObj = { GameRenderer };
  if (isNode) {
    module.exports = exportsObj;
  } else {
    root.NeuroFlappy = root.NeuroFlappy || {};
    Object.assign(root.NeuroFlappy, exportsObj);
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
