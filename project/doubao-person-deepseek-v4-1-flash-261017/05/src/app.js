(function () {
  'use strict';

  const P = window.HeptagonPhysics;
  const TAU = Math.PI * 2;
  const MAX_BALLS = 24;
  const SUBSTEPS = 8;
  const TWO_PI_OVER_7 = TAU / 7;

  const PALETTE_HEX = [
    '#ff5d73', '#ff8a4c', '#ffb13d', '#ffd84d',
    '#b7e84a', '#6ee86b', '#2ee6a6', '#2dd4bf',
    '#35d0f4', '#4ca8ff', '#5b7cff', '#7c6cff',
    '#a66bff', '#d56bff', '#ff6be6', '#ff6bb5',
    '#ff7f7f', '#e6a15c', '#c7b36b', '#92c47a',
    '#57c7b8', '#58a6c7', '#7e90d9', '#b08ad9'
  ];

  const FX_COLORS = {
    warm: [255, 239, 204],
    gold: [255, 196, 104],
    white: [220, 248, 255],
    cyan: [111, 231, 255]
  };

  const dom = {
    canvas: document.getElementById('scene'),
    topbar: document.getElementById('topbar'),
    controls: document.getElementById('controls'),
    hint: document.getElementById('hint'),
    toast: document.getElementById('toast'),
    gravity: document.getElementById('gravity'),
    gravityValue: document.getElementById('gravity-value'),
    restitution: document.getElementById('restitution'),
    restitutionValue: document.getElementById('restitution-value'),
    rotation: document.getElementById('rotation'),
    rotationValue: document.getElementById('rotation-value'),
    rotationControl: document.querySelector('.control-rotation'),
    count: document.getElementById('count'),
    countValue: document.getElementById('count-value'),
    hudRotation: document.getElementById('hud-rotation'),
    hudCount: document.getElementById('hud-count'),
    hudFps: document.getElementById('hud-fps'),
    pauseBtn: document.getElementById('pause-btn'),
    pauseLabel: document.getElementById('pause-label'),
    resetBtn: document.getElementById('reset-btn')
  };

  const ctx = dom.canvas.getContext('2d');

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    playfield: { cx: 0, cy: 0, radius: 300 },
    ballRadius: 17,
    paused: false,
    gravity: 800,
    restitution: 0.86,
    rotationDeg: 96,
    count: 10,
    nextBallId: 1,
    edgeFlash: new Float32Array(7),
    particles: [],
    shockwaves: [],
    spawnRings: [],
    ambientDots: [],
    ambientTime: 0,
    fpsFrames: 0,
    fpsTime: 0,
    lastTime: 0,
    toastTimer: 0,
    resizeRaf: 0
  };

  let sim = null;

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }

  function mixRgb(rgb, target, t) {
    return [
      Math.round(rgb[0] + (target[0] - rgb[0]) * t),
      Math.round(rgb[1] + (target[1] - rgb[1]) * t),
      Math.round(rgb[2] + (target[2] - rgb[2]) * t)
    ];
  }

  function rgbCss(rgb) {
    return 'rgb(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ')';
  }

  function rgbaCss(rgb, alpha) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')';
  }

  const PALETTE_INFO = PALETTE_HEX.map(function (hex) {
    const rgb = hexToRgb(hex);
    const yiq = (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000;
    return {
      hex: hex,
      rgb: rgb,
      ink: yiq > 150 ? '#06131f' : '#f8fdff'
    };
  });

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function easeOutBack(x) {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    const p = x - 1;
    return 1 + c3 * p * p * p + c1 * p * p;
  }

  function getBallRadius(containerRadius) {
    return clamp(containerRadius * 0.056, 10.5, 19);
  }

  function setRangeFill(input) {
    const min = Number(input.min);
    const max = Number(input.max);
    const value = Number(input.value);
    const pct = max > min ? ((value - min) / (max - min)) * 100 : 0;
    input.style.setProperty('--fill', clamp(pct, 0, 100).toFixed(2) + '%');
  }

  function formatSignedDeg(value) {
    const rounded = Math.round(value);
    return (rounded > 0 ? '+' : '') + rounded + '°/s';
  }

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add('is-visible');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(function () {
      dom.toast.classList.remove('is-visible');
    }, 1900);
  }

  function initAmbientDots() {
    const rand = mulberry32(0x51a7c0de);
    state.ambientDots = [];
    for (let i = 0; i < 46; i += 1) {
      state.ambientDots.push({
        u: rand(),
        v: rand(),
        size: 0.7 + rand() * 1.6,
        phase: rand() * TAU,
        speed: 0.1 + rand() * 0.26,
        drift: 6 + rand() * 20,
        alpha: 0.055 + rand() * 0.15
      });
    }
  }

  function computePlayfield() {
    const W = state.width;
    const H = state.height;
    const topRect = dom.topbar.getBoundingClientRect();
    const controlsRect = dom.controls.getBoundingClientRect();
    const hintRect = dom.hint.getBoundingClientRect();

    const topSafe = Math.max(topRect.bottom, controlsRect.bottom) + 12;
    const bottomLimit = Math.min(H - 6, hintRect.top - 10);
    const avail = Math.max(120, bottomLimit - topSafe);
    const cx = W / 2;
    const cy = topSafe + avail / 2;
    const compact = W < 560;
    const widthFactor = compact ? 0.4 : 0.355;
    const radius = Math.max(72, Math.min(W * widthFactor, avail * 0.45, 430));

    return { cx: cx, cy: cy, radius: radius };
  }

  function resizeSurface() {
    const hadSim = sim !== null;
    const oldC = hadSim
      ? { cx: sim.container.cx, cy: sim.container.cy, radius: sim.container.radius }
      : null;

    state.width = Math.max(1, window.innerWidth);
    state.height = Math.max(1, window.innerHeight);
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    dom.canvas.width = Math.round(state.width * state.dpr);
    dom.canvas.height = Math.round(state.height * state.dpr);
    dom.canvas.style.width = state.width + 'px';
    dom.canvas.style.height = state.height + 'px';

    const pf = computePlayfield();
    const nextBallRadius = getBallRadius(pf.radius);

    if (hadSim) {
      const scale = pf.radius / oldC.radius;
      const c = sim.container;
      c.cx = pf.cx;
      c.cy = pf.cy;
      c.radius = pf.radius;
      const maxCenter = Math.max(12, P.getContainerMetrics(c).inradius - nextBallRadius - 2);

      for (let i = 0; i < sim.balls.length; i += 1) {
        const ball = sim.balls[i];
        let x = pf.cx + (ball.x - oldC.cx) * scale;
        let y = pf.cy + (ball.y - oldC.cy) * scale;
        ball.vx *= scale;
        ball.vy *= scale;
        P.setBallRadius(ball, nextBallRadius);
        const dx = x - pf.cx;
        const dy = y - pf.cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxCenter) {
          x = pf.cx + (dx / dist) * maxCenter;
          y = pf.cy + (dy / dist) * maxCenter;
        }
        ball.x = x;
        ball.y = y;
        ball.trail = [];
      }

      state.edgeFlash = new Float32Array(c.sides);
      state.particles.length = 0;
      state.shockwaves.length = 0;
      state.spawnRings.length = 0;
    }

    state.ballRadius = nextBallRadius;
    state.playfield = pf;
  }

  function makeBall(number, x, y, options) {
    const opts = options || {};
    const info = PALETTE_INFO[(number - 1) % PALETTE_INFO.length];
    const ball = P.createBall({
      id: state.nextBallId,
      number: number,
      x: x,
      y: y,
      radius: state.ballRadius,
      color: info.hex
    });
    state.nextBallId += 1;

    ball.palette = {
      rgb: info.rgb,
      mid: rgbCss(info.rgb),
      light: rgbCss(mixRgb(info.rgb, [255, 255, 255], 0.52)),
      dark: rgbCss(mixRgb(info.rgb, [4, 12, 22], 0.36)),
      rim: rgbCss(mixRgb(info.rgb, [2, 8, 16], 0.68)),
      glow: rgbaCss(info.rgb, 0.62),
      ink: info.ink
    };
    ball.trail = [];
    ball.pop = opts.pop != null ? opts.pop : 1;
    return ball;
  }

  function seedInitialBalls(count) {
    const rand = mulberry32(0x5eed1234);
    const c = sim.container;
    const metrics = P.getContainerMetrics(c);
    const maxCenter = Math.max(18, metrics.inradius - state.ballRadius - 10);
    const gap = state.ballRadius * 2 + 6;
    const gapSq = gap * gap;
    const placed = [];

    for (let i = 0; i < count; i += 1) {
      let pos = null;
      for (let attempt = 0; attempt < 900; attempt += 1) {
        const angle = rand() * TAU;
        const rho = Math.sqrt(rand()) * maxCenter * 0.86;
        const x = c.cx + Math.cos(angle) * rho;
        const y = c.cy + Math.sin(angle) * rho;
        let free = true;
        for (let k = 0; k < placed.length; k += 1) {
          const dx = placed[k].x - x;
          const dy = placed[k].y - y;
          if (dx * dx + dy * dy < gapSq) {
            free = false;
            break;
          }
        }
        if (free) {
          pos = { x: x, y: y };
          break;
        }
      }

      if (!pos) {
        const angle = i * 2.399963229728653;
        const rho = maxCenter * (0.38 + 0.52 * ((i % 5) / 4));
        pos = {
          x: c.cx + Math.cos(angle) * rho,
          y: c.cy + Math.sin(angle) * rho
        };
      }

      const ball = makeBall(i + 1, pos.x, pos.y, { pop: 1 });
      const dx = pos.x - c.cx;
      const dy = pos.y - c.cy;
      const radial = Math.atan2(dy, dx);
      const tangentDir = radial + Math.PI / 2;
      const jitter = (rand() - 0.5) * 1.3;
      const speed = 110 + rand() * 95;
      const inward = (rand() - 0.5) * 80;
      const direction = tangentDir + jitter;

      ball.vx = Math.cos(direction) * speed - Math.cos(radial) * inward;
      ball.vy = Math.sin(direction) * speed - Math.sin(radial) * inward;
      ball.spin = (rand() - 0.5) * 2.8;
      ball.angle = rand() * TAU;

      sim.balls.push(ball);
      placed.push(ball);
    }
  }

  function findFreeSpawn(px, py, radius) {
    const c = sim.container;
    const inradius = P.getContainerMetrics(c).inradius;
    const maxCenter = Math.max(10, inradius - radius - 8);
    const minGap = radius * 2 + 4;
    const minGapSq = minGap * minGap;

    function clampPoint(x, y) {
      const dx = x - c.cx;
      const dy = y - c.cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxCenter) {
        return {
          x: c.cx + (dx / dist) * maxCenter,
          y: c.cy + (dy / dist) * maxCenter
        };
      }
      return { x: x, y: y };
    }

    function isFree(point) {
      for (let i = 0; i < sim.balls.length; i += 1) {
        const ball = sim.balls[i];
        const dx = ball.x - point.x;
        const dy = ball.y - point.y;
        if (dx * dx + dy * dy < minGapSq) return false;
      }
      return true;
    }

    const desired = clampPoint(px, py);
    if (isFree(desired)) return desired;

    const step = radius * 2 + 4;
    for (let ring = 1; ring <= 10; ring += 1) {
      const count = ring * 6;
      const distance = step * ring * 0.78;
      for (let k = 0; k < count; k += 1) {
        const angle = (k / count) * TAU + ring * 0.37;
        const candidate = clampPoint(
          desired.x + Math.cos(angle) * distance,
          desired.y + Math.sin(angle) * distance
        );
        if (isFree(candidate)) return candidate;
      }
    }

    for (let k = 0; k < 140; k += 1) {
      const angle = k * 2.399963229728653;
      const rho = Math.sqrt((k + 0.5) / 140) * maxCenter;
      const candidate = {
        x: c.cx + Math.cos(angle) * rho,
        y: c.cy + Math.sin(angle) * rho
      };
      if (isFree(candidate)) return candidate;
    }

    return null;
  }

  function appendBallAt(px, py) {
    if (!sim) return null;
    if (sim.balls.length >= MAX_BALLS) {
      showToast('已达上限 ' + MAX_BALLS + ' 颗小球');
      return null;
    }

    const spawn = findFreeSpawn(px, py, state.ballRadius);
    if (!spawn) {
      showToast('空余空间不足，无法再添加小球');
      return null;
    }

    const number = sim.balls.length + 1;
    const ball = makeBall(number, spawn.x, spawn.y, { pop: 0 });
    const angle = Math.random() * TAU;
    const speed = 95 + Math.random() * 105;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed - 38;
    ball.spin = (Math.random() - 0.5) * 4.2;
    ball.angle = Math.random() * TAU;

    sim.balls.push(ball);
    state.spawnRings.push({
      x: spawn.x,
      y: spawn.y,
      radius: state.ballRadius,
      life: 0.52,
      maxLife: 0.52,
      rgb: ball.palette.rgb
    });
    return ball;
  }

  function syncCountUI() {
    const count = sim ? sim.balls.length : state.count;
    state.count = count;
    dom.count.value = String(count);
    setRangeFill(dom.count);
    dom.countValue.textContent = count + ' 颗';
    dom.hudCount.textContent = String(count);
  }

  function setBallCount(target) {
    if (!sim) return;
    const desired = clamp(Math.round(target), 1, MAX_BALLS);

    while (sim.balls.length > desired) {
      sim.balls.pop();
    }

    while (sim.balls.length < desired) {
      const c = sim.container;
      const metrics = P.getContainerMetrics(c);
      const maxCenter = Math.max(10, metrics.inradius - state.ballRadius - 8);
      const angle = Math.random() * TAU;
      const rho = Math.sqrt(Math.random()) * maxCenter * 0.82;
      const added = appendBallAt(
        c.cx + Math.cos(angle) * rho,
        c.cy + Math.sin(angle) * rho
      );
      if (!added) break;
    }

    syncCountUI();
  }

  function updateRotationUI() {
    const value = state.rotationDeg;
    const text = formatSignedDeg(value);
    dom.rotationValue.textContent = text;
    dom.hudRotation.textContent = text;
    dom.rotationControl.classList.toggle('is-negative', value < 0);
    dom.rotationControl.classList.toggle('is-zero', value === 0);
  }

  function syncControlUI() {
    dom.gravityValue.textContent = state.gravity + ' px/s²';
    dom.restitutionValue.textContent = state.restitution.toFixed(2);
    dom.countValue.textContent = state.count + ' 颗';
    dom.hudCount.textContent = String(state.count);
    setRangeFill(dom.gravity);
    setRangeFill(dom.restitution);
    setRangeFill(dom.rotation);
    setRangeFill(dom.count);
    updateRotationUI();
  }

  function resetSimulation(showMessage) {
    const pf = state.playfield;
    state.ballRadius = getBallRadius(pf.radius);
    sim = P.createSimulation({
      cx: pf.cx,
      cy: pf.cy,
      radius: pf.radius,
      sides: 7,
      rotation: 0,
      angularVelocity: (state.rotationDeg * Math.PI) / 180,
      gravity: state.gravity,
      restitution: state.restitution,
      wallFriction: 0.45,
      ballRestitution: 1,
      ballFriction: 0.16,
      substeps: SUBSTEPS,
      airDrag: 0.012,
      spinDrag: 0.05,
      maxSpeed: 3200,
      maxSpin: 80
    });

    state.nextBallId = 1;
    state.edgeFlash = new Float32Array(7);
    state.particles.length = 0;
    state.shockwaves.length = 0;
    state.spawnRings.length = 0;

    const target = clamp(Math.round(state.count) || 10, 1, MAX_BALLS);
    seedInitialBalls(target);
    syncCountUI();
    if (showMessage) showToast('模拟已重置');
  }

  function togglePause() {
    state.paused = !state.paused;
    dom.pauseBtn.classList.toggle('is-paused', state.paused);
    dom.pauseBtn.setAttribute('aria-pressed', state.paused ? 'true' : 'false');
    dom.pauseLabel.textContent = state.paused ? '继续' : '暂停';
  }

  function handleCollisions(events) {
    const ballMap = new Map();
    for (let i = 0; i < sim.balls.length; i += 1) {
      ballMap.set(sim.balls[i].id, sim.balls[i]);
    }

    for (let i = 0; i < events.wallHits.length; i += 1) {
      const hit = events.wallHits[i];
      if (hit.speed < 22) continue;
      const strength = clamp(hit.speed / 720, 0.14, 1);
      if (hit.edgeIndex >= 0 && hit.edgeIndex < state.edgeFlash.length) {
        const current = state.edgeFlash[hit.edgeIndex];
        state.edgeFlash[hit.edgeIndex] = Math.min(
          1,
          Math.max(current, 0.38 + 0.62 * strength)
        );
      }
      const ball = ballMap.get(hit.ballId);
      const rgb = ball ? ball.palette.rgb : FX_COLORS.cyan;
      emitWallSparks(hit, strength, rgb);
      if (hit.speed > 120) {
        addShockwave(hit.x, hit.y, state.ballRadius * 0.35, 0.26, FX_COLORS.gold);
      }
    }

    for (let i = 0; i < events.ballHits.length; i += 1) {
      const hit = events.ballHits[i];
      if (hit.speed < 32) continue;
      const strength = clamp(hit.speed / 650, 0.14, 1);
      const a = ballMap.get(hit.aId);
      const b = ballMap.get(hit.bId);
      const colors = [
        a ? a.palette.rgb : FX_COLORS.cyan,
        b ? b.palette.rgb : FX_COLORS.white
      ];
      emitBallSparks(hit, strength, colors);
      if (hit.speed > 150) {
        addShockwave(hit.x, hit.y, state.ballRadius * 0.3, 0.22, FX_COLORS.white);
      }
    }
  }

  function addShockwave(x, y, radius, life, rgb) {
    if (state.shockwaves.length >= 90) return;
    state.shockwaves.push({
      x: x,
      y: y,
      r: radius,
      life: life,
      maxLife: life,
      rgb: rgb
    });
  }

  function emitWallSparks(hit, strength, rgb) {
    const count = Math.min(7, 2 + Math.round(strength * 5));
    const baseAngle = Math.atan2(hit.ny, hit.nx);
    for (let i = 0; i < count && state.particles.length < 240; i += 1) {
      const angle = baseAngle + (Math.random() - 0.5) * 1.9;
      const speed = 65 + Math.random() * (120 + strength * 320);
      const life = 0.2 + Math.random() * 0.24;
      const pick = Math.random();
      const color = pick < 0.45 ? FX_COLORS.warm : pick < 0.75 ? FX_COLORS.gold : rgb;
      state.particles.push({
        x: hit.x,
        y: hit.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: life,
        maxLife: life,
        size: 1 + Math.random() * 1.9,
        rgb: color
      });
    }
  }

  function emitBallSparks(hit, strength, colors) {
    const count = Math.min(6, 2 + Math.round(strength * 4));
    const baseAngle = Math.atan2(hit.ny, hit.nx);
    for (let i = 0; i < count && state.particles.length < 240; i += 1) {
      const side = Math.random() < 0.5 ? 1 : -1;
      const angle =
        baseAngle + side * (Math.PI / 2) + (Math.random() - 0.5) * 1.8;
      const speed = 45 + Math.random() * (95 + strength * 210);
      const life = 0.18 + Math.random() * 0.2;
      const color = colors[Math.random() < 0.5 ? 0 : 1];
      state.particles.push({
        x: hit.x,
        y: hit.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: life,
        maxLife: life,
        size: 1 + Math.random() * 1.8,
        rgb: color
      });
    }
  }

  function updateTrails() {
    const maxTrail = 15;
    for (let i = 0; i < sim.balls.length; i += 1) {
      const ball = sim.balls[i];
      const trail = ball.trail;
      const last = trail[trail.length - 1];
      if (!last || (ball.x - last.x) * (ball.x - last.x) + (ball.y - last.y) * (ball.y - last.y) > 1.44) {
        trail.push({ x: ball.x, y: ball.y });
        if (trail.length > maxTrail) trail.shift();
      }
    }
  }

  function updateEffects(dt) {
    const decay = Math.exp(-6.8 * dt);
    for (let i = 0; i < state.edgeFlash.length; i += 1) {
      state.edgeFlash[i] *= decay;
      if (state.edgeFlash[i] < 0.01) state.edgeFlash[i] = 0;
    }

    if (state.particles.length) {
      const drag = Math.exp(-3.2 * dt);
      let write = 0;
      for (let i = 0; i < state.particles.length; i += 1) {
        const p = state.particles[i];
        p.life -= dt;
        if (p.life <= 0) continue;
        p.vx *= drag;
        p.vy = p.vy * drag + 220 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        state.particles[write] = p;
        write += 1;
      }
      state.particles.length = write;
    }

    if (state.shockwaves.length) {
      let write = 0;
      for (let i = 0; i < state.shockwaves.length; i += 1) {
        const wave = state.shockwaves[i];
        wave.life -= dt;
        if (wave.life <= 0) continue;
        state.shockwaves[write] = wave;
        write += 1;
      }
      state.shockwaves.length = write;
    }

    if (state.spawnRings.length) {
      let write = 0;
      for (let i = 0; i < state.spawnRings.length; i += 1) {
        const ring = state.spawnRings[i];
        ring.life -= dt;
        if (ring.life <= 0) continue;
        state.spawnRings[write] = ring;
        write += 1;
      }
      state.spawnRings.length = write;
    }
  }

  /* ---------- Rendering ---------- */

  function drawBackdrop(W, H) {
    ctx.save();
    const spacing = 44;
    ctx.fillStyle = 'rgba(92,175,230,0.10)';
    for (let y = spacing * 0.55; y < H; y += spacing) {
      for (let x = spacing * 0.45; x < W; x += spacing) {
        ctx.fillRect(x, y, 1.4, 1.4);
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    const t = state.ambientTime;
    for (let i = 0; i < state.ambientDots.length; i += 1) {
      const dot = state.ambientDots[i];
      const x = dot.u * W + Math.sin(t * dot.speed + dot.phase) * dot.drift;
      const y = dot.v * H + Math.cos(t * dot.speed * 0.82 + dot.phase * 1.7) * dot.drift * 0.7;
      const alpha = dot.alpha * (0.55 + 0.45 * Math.sin(t * dot.speed * 1.4 + dot.phase));
      ctx.fillStyle = 'rgba(112,215,255,' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x, y, dot.size, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGyro(c) {
    const R = c.radius;
    const gap = clamp(R * 0.085, 10, 26);
    const t = sim.time;

    ctx.save();
    ctx.translate(c.cx, c.cy);

    const rOuter = R + gap * 1.92;
    ctx.save();
    ctx.rotate(-t * 0.065 - 0.1);
    ctx.strokeStyle = 'rgba(82,195,240,0.16)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 7; i += 1) {
      const a0 = (i * TAU) / 7 + 0.12;
      ctx.beginPath();
      ctx.arc(0, 0, rOuter, a0, a0 + TWO_PI_OVER_7 - 0.28);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(t * 0.04);
    const rTick = R + gap * 1.16;
    const ticks = 70;
    for (let i = 0; i < ticks; i += 1) {
      const a = (i * TAU) / ticks;
      const major = i % 7 === 0;
      const len = major ? gap * 0.34 : gap * 0.16;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ctx.strokeStyle = major ? 'rgba(117,219,250,0.34)' : 'rgba(98,185,226,0.14)';
      ctx.lineWidth = major ? 1.3 : 1;
      ctx.beginPath();
      ctx.moveTo(ca * (rTick - len / 2), sa * (rTick - len / 2));
      ctx.lineTo(ca * (rTick + len / 2), sa * (rTick + len / 2));
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(-t * 0.09);
    ctx.strokeStyle = 'rgba(96,192,236,0.12)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, R + gap * 0.58, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    ctx.fillStyle = 'rgba(130,224,255,0.45)';
    for (let i = 0; i < 4; i += 1) {
      const a = (i * TAU) / 4 + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rOuter, Math.sin(a) * rOuter, 1.8, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawInterior(c, vertices) {
    const R = c.radius;
    const local = vertices.map(function (v) {
      return { x: v.x - c.cx, y: v.y - c.cy };
    });

    ctx.save();
    ctx.translate(c.cx, c.cy);

    ctx.beginPath();
    for (let i = 0; i < local.length; i += 1) {
      if (i === 0) ctx.moveTo(local[i].x, local[i].y);
      else ctx.lineTo(local[i].x, local[i].y);
    }
    ctx.closePath();
    const fill = ctx.createLinearGradient(-R * 0.85, -R * 0.92, R * 0.78, R * 0.9);
    fill.addColorStop(0, 'rgba(17,53,86,0.62)');
    fill.addColorStop(0.52, 'rgba(9,28,50,0.55)');
    fill.addColorStop(1, 'rgba(5,14,28,0.74)');
    ctx.fillStyle = fill;
    ctx.fill();

    ctx.save();
    ctx.clip();

    const glow = ctx.createRadialGradient(0, R * 0.06, R * 0.05, 0, 0, R * 0.95);
    glow.addColorStop(0, 'rgba(39,183,224,0.105)');
    glow.addColorStop(0.55, 'rgba(27,111,170,0.035)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-R, -R, R * 2, R * 2);

    const scales = [0.76, 0.5];
    for (let s = 0; s < scales.length; s += 1) {
      const scale = scales[s];
      ctx.beginPath();
      for (let i = 0; i < local.length; i += 1) {
        const x = local[i].x * scale;
        const y = local[i].y * scale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.setLineDash(scale > 0.6 ? [3, 7] : []);
      ctx.strokeStyle = scale > 0.6 ? 'rgba(115,215,250,0.085)' : 'rgba(115,215,250,0.065)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(102,205,242,0.045)';
    ctx.lineWidth = 1;
    for (let i = 0; i < local.length; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(local[i].x, local[i].y);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(110,217,252,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.075, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([2, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.165, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(130,223,255,0.2)';
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.moveTo(0, -7);
    ctx.lineTo(0, 7);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }

  function drawTrails() {
    if (!sim.balls.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let b = 0; b < sim.balls.length; b += 1) {
      const ball = sim.balls[b];
      const trail = ball.trail;
      if (!trail || trail.length < 2) continue;
      const rgb = ball.palette.rgb;
      const denom = trail.length - 1;
      for (let i = 1; i < trail.length; i += 1) {
        const f = i / denom;
        const alpha = f * f * 0.22;
        ctx.strokeStyle =
          'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, ball.radius * 0.48 * f);
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawRings() {
    if (!state.spawnRings.length && !state.shockwaves.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (let i = 0; i < state.spawnRings.length; i += 1) {
      const ring = state.spawnRings[i];
      const p = clamp(ring.life / ring.maxLife, 0, 1);
      const radius = ring.radius + (1 - p) * state.ballRadius * 1.9;
      const rgb = ring.rgb;
      ctx.strokeStyle =
        'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (p * 0.72).toFixed(3) + ')';
      ctx.lineWidth = 0.8 + 1.5 * p;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, TAU);
      ctx.stroke();
    }

    for (let i = 0; i < state.shockwaves.length; i += 1) {
      const wave = state.shockwaves[i];
      const p = clamp(wave.life / wave.maxLife, 0, 1);
      const radius = wave.r + (1 - p) * 24;
      const rgb = wave.rgb;
      ctx.strokeStyle =
        'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (p * p * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 0.6 + 1.4 * p;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, radius, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBalls() {
    for (let i = 0; i < sim.balls.length; i += 1) {
      const ball = sim.balls[i];
      const r = ball.radius;
      const pop = clamp(ball.pop, 0, 1);
      const scale = pop >= 1 ? 1 : 0.28 + 0.72 * easeOutBack(pop);
      const pal = ball.palette;

      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.scale(scale, scale);

      ctx.save();
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = Math.min(26, 12 + r * 0.5);
      const body = ctx.createRadialGradient(-r * 0.36, -r * 0.42, r * 0.08, 0, 0, r * 1.05);
      body.addColorStop(0, pal.light);
      body.addColorStop(0.36, pal.mid);
      body.addColorStop(0.78, pal.dark);
      body.addColorStop(1, pal.rim);
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = 'rgba(255,255,255,0.30)';
      ctx.lineWidth = Math.max(0.8, r * 0.065);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.97, 0, TAU);
      ctx.stroke();

      const shade = ctx.createLinearGradient(-r, -r, r, r);
      shade.addColorStop(0, 'rgba(255,255,255,0.20)');
      shade.addColorStop(0.42, 'rgba(255,255,255,0)');
      shade.addColorStop(1, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.arc(0, 0, r - 0.3, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.48)';
      ctx.lineWidth = Math.max(1.2, r * 0.09);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, -2.52, -1.68);
      ctx.stroke();

      ctx.rotate(ball.angle);
      ctx.strokeStyle = 'rgba(255,255,255,0.34)';
      ctx.lineWidth = Math.max(1, r * 0.055);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.83);
      ctx.lineTo(0, -r * 0.68);
      ctx.stroke();

      const label = String(ball.number);
      const fontPx = r * (label.length >= 2 ? 0.76 : 0.95);
      ctx.font = '800 ' + fontPx.toFixed(1) + 'px "Bahnschrift","DIN Alternate","Segoe UI",sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.ink;
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = 2;
      ctx.shadowOffsetY = 1;
      ctx.fillText(label, 0, r * 0.04);

      ctx.restore();
    }
  }

  function drawParticles() {
    if (!state.particles.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      const ratio = clamp(p.life / p.maxLife, 0, 1);
      const alpha = ratio * ratio * 0.86;
      const rgb = p.rgb;
      ctx.fillStyle =
        'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.55 + 0.45 * ratio), 0, TAU);
      ctx.fill();
      ctx.strokeStyle =
        'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + (alpha * 0.5).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.7, p.size * 0.5);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.016, p.y - p.vy * 0.016);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawEdges(c, vertices) {
    const edges = P.getEdges(c);
    const flashes = state.edgeFlash;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    for (let i = 0; i < edges.length; i += 1) {
      ctx.moveTo(edges[i].a.x, edges[i].a.y);
      ctx.lineTo(edges[i].b.x, edges[i].b.y);
    }
    ctx.strokeStyle = 'rgba(31,162,232,0.17)';
    ctx.lineWidth = 8;
    ctx.shadowColor = 'rgba(34,190,255,0.52)';
    ctx.shadowBlur = 24;
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    ctx.beginPath();
    for (let i = 0; i < edges.length; i += 1) {
      ctx.moveTo(edges[i].a.x, edges[i].a.y);
      ctx.lineTo(edges[i].b.x, edges[i].b.y);
    }
    ctx.strokeStyle = 'rgba(68,212,255,0.95)';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(34,211,238,0.9)';
    ctx.shadowBlur = 13;
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.beginPath();
    for (let i = 0; i < edges.length; i += 1) {
      ctx.moveTo(edges[i].a.x, edges[i].a.y);
      ctx.lineTo(edges[i].b.x, edges[i].b.y);
    }
    ctx.strokeStyle = 'rgba(214,249,255,0.68)';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < edges.length; i += 1) {
      const f = flashes[i] || 0;
      if (f < 0.015) continue;
      const edge = edges[i];
      ctx.beginPath();
      ctx.moveTo(edge.a.x, edge.a.y);
      ctx.lineTo(edge.b.x, edge.b.y);

      ctx.strokeStyle = 'rgba(255,190,84,' + (0.24 * f).toFixed(3) + ')';
      ctx.lineWidth = 10 + 8 * f;
      ctx.shadowColor = '#ffae42';
      ctx.shadowBlur = 26 * f;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,236,190,' + (0.95 * f).toFixed(3) + ')';
      ctx.lineWidth = 2.4 + 3.2 * f;
      ctx.shadowBlur = 18 * f;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,' + (0.95 * f).toFixed(3) + ')';
      ctx.lineWidth = 1.1 + 1.2 * f;
      ctx.shadowBlur = 0;
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    for (let i = 0; i < vertices.length; i += 1) {
      const v = vertices[i];
      const prev = (i - 1 + flashes.length) % flashes.length;
      const f = Math.max(flashes[i] || 0, flashes[prev] || 0);

      if (f > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = 'rgba(255,178,66,' + (0.2 * f).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(v.x, v.y, 7 + 11 * f, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.fillStyle = '#071622';
      ctx.strokeStyle =
        f > 0.02
          ? 'rgba(255,229,174,' + (0.65 + 0.35 * f).toFixed(3) + ')'
          : 'rgba(108,229,255,0.95)';
      ctx.lineWidth = 1.7;
      ctx.shadowColor = f > 0.02 ? 'rgba(255,176,64,0.9)' : 'rgba(45,212,238,0.8)';
      ctx.shadowBlur = 10 + 12 * f;
      ctx.beginPath();
      ctx.arc(v.x, v.y, 4.4 + f * 1.6, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = f > 0.02 ? '#fff1cf' : '#8ef2ff';
      ctx.beginPath();
      ctx.arc(v.x, v.y, 1.5, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function render() {
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ctx.clearRect(0, 0, state.width, state.height);
    if (!sim) return;

    const container = sim.container;
    const vertices = P.getVertices(container);

    drawBackdrop(state.width, state.height);
    drawGyro(container);
    drawInterior(container, vertices);
    drawTrails();
    drawRings();
    drawBalls();
    drawParticles();
    drawEdges(container, vertices);
  }

  function updateFps(rawDt) {
    if (!(rawDt > 0 && rawDt < 0.25)) return;
    state.fpsFrames += 1;
    state.fpsTime += rawDt;
    if (state.fpsTime >= 0.5) {
      const fps = clamp(Math.round(state.fpsFrames / state.fpsTime), 1, 240);
      dom.hudFps.textContent = String(fps);
      state.fpsFrames = 0;
      state.fpsTime = 0;
    }
  }

  function loop(now) {
    if (!state.lastTime) state.lastTime = now;
    const rawDt = (now - state.lastTime) / 1000;
    state.lastTime = now;
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.05);

    if (sim) {
      if (!state.paused) {
        const events = P.step(sim, dt);
        if (events.wallHits.length || events.ballHits.length) {
          handleCollisions(events);
        }
        updateTrails();
        state.ambientTime += dt;
      }

      for (let i = 0; i < sim.balls.length; i += 1) {
        const ball = sim.balls[i];
        if (ball.pop < 1) ball.pop = Math.min(1, ball.pop + dt * 4.8);
      }

      updateEffects(dt);
      render();
    }

    updateFps(rawDt);
    window.requestAnimationFrame(loop);
  }

  /* ---------- Events ---------- */

  function handleCanvasPointer(e) {
    if (!sim) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const x = e.clientX;
    const y = e.clientY;
    for (let i = 0; i < sim.balls.length; i += 1) {
      const ball = sim.balls[i];
      const dx = x - ball.x;
      const dy = y - ball.y;
      const reach = ball.radius + 3;
      if (dx * dx + dy * dy <= reach * reach) return;
    }

    e.preventDefault();
    if (appendBallAt(x, y)) {
      syncCountUI();
    }
  }

  function scheduleResize() {
    if (state.resizeRaf) return;
    state.resizeRaf = window.requestAnimationFrame(function () {
      state.resizeRaf = 0;
      resizeSurface();
      if (sim) render();
    });
  }

  function handleKeyDown(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = e.target && e.target.tagName;
    const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.code === 'Space') {
      if (inField || tag === 'BUTTON') return;
      e.preventDefault();
      togglePause();
    } else if (e.key === 'r' || e.key === 'R') {
      if (inField) return;
      e.preventDefault();
      resetSimulation(true);
    }
  }

  function bindEvents() {
    dom.gravity.addEventListener('input', function () {
      state.gravity = Number(dom.gravity.value);
      if (sim) sim.container.gravity = state.gravity;
      dom.gravityValue.textContent = state.gravity + ' px/s²';
      setRangeFill(dom.gravity);
    });

    dom.restitution.addEventListener('input', function () {
      state.restitution = Number(dom.restitution.value);
      if (sim) sim.container.restitution = state.restitution;
      dom.restitutionValue.textContent = state.restitution.toFixed(2);
      setRangeFill(dom.restitution);
    });

    dom.rotation.addEventListener('input', function () {
      state.rotationDeg = Number(dom.rotation.value);
      if (sim) sim.container.angularVelocity = (state.rotationDeg * Math.PI) / 180;
      setRangeFill(dom.rotation);
      updateRotationUI();
    });

    dom.count.addEventListener('input', function () {
      setBallCount(Number(dom.count.value));
    });

    dom.pauseBtn.addEventListener('click', togglePause);
    dom.resetBtn.addEventListener('click', function () {
      resetSimulation(true);
    });

    dom.canvas.addEventListener('pointerdown', handleCanvasPointer);
    window.addEventListener('resize', scheduleResize);
    window.addEventListener('keydown', handleKeyDown);
  }

  function init() {
    initAmbientDots();

    state.gravity = Number(dom.gravity.value);
    state.restitution = Number(dom.restitution.value);
    state.rotationDeg = Number(dom.rotation.value);
    state.count = Number(dom.count.value);

    syncControlUI();
    resizeSurface();
    resetSimulation(false);
    bindEvents();

    state.lastTime = performance.now();
    window.requestAnimationFrame(loop);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();