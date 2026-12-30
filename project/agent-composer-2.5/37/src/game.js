import { stepPhysics, createBall } from './physics.js';
import { V } from './math.js';
import {
  TABLE_W,
  TABLE_H,
  buildTableGeometry,
  createFlippers,
  createBumpers,
  createRollovers,
  createDropTargets,
  launcherBallSpawn,
} from './table.js';
import { createLauncherState, updateLauncher, releaseLaunch, startCharge } from './launcher.js';
import {
  createScoreState,
  collideBumpers,
  tickBumpers,
  hitRollover,
  hitDropTarget,
  updateMultiplierFromRollovers,
  checkMultiballUnlock,
  resolveBallBallCollisions,
  slingshotKick,
} from './gameplay.js';
import { createAudio } from './audio.js';

export function createPinballGame(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const scale = () => Math.min(canvas.clientWidth / TABLE_W, canvas.clientHeight / TABLE_H);
  let viewScale = 1;

  const walls = buildTableGeometry();
  const flippers = createFlippers();
  const bumpers = createBumpers();
  const rollovers = createRollovers();
  const dropTargets = createDropTargets();
  const launcher = createLauncherState();
  const scoreState = createScoreState();
  const audio = createAudio();

  let balls = [];
  let lives = 3;
  let highScore = Number(localStorage.getItem('cyberpinball-hi') || 0);
  let floatTexts = [];
  let sparks = [];
  let shake = 0;
  let multiballAwarded = false;
  let keys = new Set();

  function resize() {
    viewScale = scale();
    canvas.width = TABLE_W * dpr * viewScale;
    canvas.height = TABLE_H * dpr * viewScale;
    ctx.setTransform(dpr * viewScale, 0, 0, dpr * viewScale, 0, 0);
  }

  function spawnMainBall() {
    const b = launcherBallSpawn();
    b.isMultiball = false;
    balls = balls.filter((x) => x.isMultiball);
    balls.push(b);
  }

  function addMultiball() {
    const b = createBall(TABLE_W / 2, 200);
    b.isMultiball = true;
    b.vx = (Math.random() - 0.5) * 600;
    b.vy = 400;
    balls.push(b);
    audio.multiball();
    addFloat('MULTIBALL!', TABLE_W / 2, 120, '#f6f');
  }

  function addFloat(text, x, y, color = '#0ff') {
    floatTexts.push({ text, x, y, life: 1.2, color });
  }

  function resetRollovers() {
    rollovers.forEach((r) => (r.lit = false));
    updateMultiplierFromRollovers(rollovers, scoreState);
  }

  function drainBall(ball) {
    ball.active = false;
    audio.drain();
    shake = 8;
    if (!ball.isMultiball) {
      lives -= 1;
      scoreState.combo = 0;
      dropTargets.forEach((t) => (t.down = false));
      resetRollovers();
      multiballAwarded = false;
      if (lives > 0) {
        setTimeout(spawnMainBall, 800);
      }
    }
  }

  function nudge() {
    for (const b of balls) {
      if (!b.active) continue;
      b.vx += (Math.random() - 0.5) * 90;
      b.vy += (Math.random() - 0.5) * 60;
    }
    shake = 4;
  }

  function inputFlip() {
    flippers[0].pressed = keys.has('KeyA') || keys.has('ArrowLeft') || keys.has('ShiftLeft');
    flippers[1].pressed = keys.has('KeyD') || keys.has('ArrowRight') || keys.has('ShiftRight');
  }

  function update(dt) {
    inputFlip();
    const main = balls.find((b) => b.active && !b.isMultiball);

    if (keys.has('Space') || keys.has('ArrowDown')) {
      if (main && main.x > TABLE_W - 80) {
        if (!launcher.charging) startCharge(launcher);
        updateLauncher(launcher, dt, balls);
        audio.springPull(launcher.compression);
      }
    } else if (launcher.charging && main) {
      releaseLaunch(launcher, main);
      audio.launch();
    }

    updateLauncher(launcher, dt, balls);

    for (const f of flippers) {
      const was = f._prevPressed;
      if (f.pressed && !was) audio.flipper();
      f._prevPressed = f.pressed;
    }

    stepPhysics(balls, walls, flippers, dt);
    resolveBallBallCollisions(balls);

    for (const b of balls) {
      if (!b.active) continue;
      if (collideBumpers(b, bumpers, scoreState)) {
        audio.bumper();
        shake = 3;
        addFloat(`+${bumpers[0].score}`, b.x, b.y);
        for (let i = 0; i < 10; i++) {
          const ang = Math.random() * Math.PI * 2;
          sparks.push({
            x: b.x,
            y: b.y,
            vx: Math.cos(ang) * (200 + Math.random() * 300),
            vy: Math.sin(ang) * (200 + Math.random() * 300),
            life: 0.4 + Math.random() * 0.3,
          });
        }
      }
    }
    tickBumpers(bumpers, dt);

    for (const r of rollovers) {
      for (const b of balls) {
        if (!b.active) continue;
        if (
          Math.abs(b.x - r.x) < r.w &&
          Math.abs(b.y - r.y) < r.h + b.r &&
          hitRollover(r, scoreState)
        ) {
          audio.rollover();
          updateMultiplierFromRollovers(rollovers, scoreState);
        }
      }
    }

    for (const t of dropTargets) {
      for (const b of balls) {
        if (!b.active) continue;
        if (
          b.x > t.x - t.w / 2 &&
          b.x < t.x + t.w / 2 &&
          b.y > t.y - t.h / 2 &&
          b.y < t.y + t.h / 2 &&
          hitDropTarget(t, scoreState)
        ) {
          audio.target();
        }
      }
    }

    if (!multiballAwarded && checkMultiballUnlock(scoreState, dropTargets)) {
      multiballAwarded = true;
      addMultiball();
    }

    const slingSegs = walls.filter((w) => w.restitution > 0.6);
    for (const b of balls) {
      if (!b.active) continue;
      for (const s of slingSegs) {
        const cp = { x: (s.ax + s.bx) / 2, y: (s.ay + s.by) / 2 };
        if (Math.hypot(b.x - cp.x, b.y - cp.y) < 40) slingshotKick(b, s, scoreState);
      }
      if (b.y - b.r > TABLE_H - 35 && b.x > 145 && b.x < TABLE_W - 145) drainBall(b);
    }

    if (scoreState.score > highScore) {
      highScore = scoreState.score;
      localStorage.setItem('cyberpinball-hi', String(highScore));
    }

    floatTexts = floatTexts.filter((f) => {
      f.life -= dt;
      f.y -= 40 * dt;
      return f.life > 0;
    });
    for (const s of sparks) {
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    sparks = sparks.filter((s) => s.life > 0);
    shake = Math.max(0, shake - dt * 12);
  }

  function drawNeonLine(ax, ay, bx, by, color, w = 2) {
    ctx.shadowBlur = 12;
    ctx.shadowColor = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  function render() {
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.fillStyle = '#050508';
    ctx.fillRect(0, 0, TABLE_W, TABLE_H);

    for (const w of walls) drawNeonLine(w.ax, w.ay, w.bx, w.by, '#6cf9');

    for (const r of rollovers) {
      ctx.fillStyle = r.lit ? '#ff0' : '#234';
      ctx.fillRect(r.x - r.w / 2, r.y - r.h / 2, r.w, r.h);
    }

    for (const t of dropTargets) {
      if (!t.down) {
        ctx.fillStyle = '#f4a';
        ctx.strokeStyle = '#f8c';
        ctx.fillRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h);
        ctx.strokeRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h);
      }
    }

    for (const b of bumpers) {
      const g = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, b.r);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.4, '#f0f');
      g.addColorStop(1, '#408');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#faf';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    for (const f of flippers) {
      const len = f.length;
      const ex = f.pivotX + Math.cos(f.angle) * len;
      const ey = f.pivotY + Math.sin(f.angle) * len;
      drawNeonLine(f.pivotX, f.pivotY, ex, ey, '#0ff', 5);
      ctx.fillStyle = '#0ff';
      ctx.beginPath();
      ctx.arc(f.pivotX, f.pivotY, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Launcher spring
    const springX = TABLE_W - 38;
    ctx.strokeStyle = '#8af';
    ctx.beginPath();
    ctx.moveTo(springX, TABLE_H - 270);
    for (let i = 0; i < 8; i++) {
      const y = TABLE_H - 270 + i * ((launcher.springY - (TABLE_H - 270)) / 8);
      ctx.lineTo(springX + (i % 2 ? 8 : -8), y);
    }
    ctx.lineTo(springX, launcher.springY);
    ctx.stroke();

    for (const ball of balls) {
      if (!ball.active) continue;
      const trail = Math.min(12, Math.floor(V.len({ x: ball.vx, y: ball.vy }) / 400));
      for (let i = trail; i >= 0; i--) {
        const a = 0.15 + i * 0.04;
        ctx.fillStyle = `rgba(180,255,255,${a})`;
        ctx.beginPath();
        ctx.arc(ball.x - ball.vx * i * 0.003, ball.y - ball.vy * i * 0.003, ball.r * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
      const g = ctx.createRadialGradient(ball.x - 4, ball.y - 4, 2, ball.x, ball.y, ball.r);
      g.addColorStop(0, '#fff');
      g.addColorStop(0.5, '#bdf');
      g.addColorStop(1, '#468');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const s of sparks) {
      ctx.fillStyle = `rgba(255,120,255,${s.life})`;
      ctx.fillRect(s.x, s.y, 3, 3);
    }

    for (const f of floatTexts) {
      ctx.globalAlpha = f.life;
      ctx.fillStyle = f.color;
      ctx.font = 'bold 22px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    const hud = document.getElementById('hud');
    if (hud) {
      hud.textContent = `得分 ${scoreState.score}  ×${scoreState.multiplier}  生命 ${lives}  最高 ${highScore}`;
    }
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  function onKey(e, down) {
    if (down) keys.add(e.code);
    else keys.delete(e.code);
    if (down && e.code === 'KeyZ') nudge();
    if (down && (e.code === 'Space' || e.code === 'ArrowDown')) audio.resume();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  }

  window.addEventListener('keydown', (e) => onKey(e, true));
  window.addEventListener('keyup', (e) => onKey(e, false));

  canvas.addEventListener(
    'pointerdown',
    (e) => {
      audio.resume();
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * TABLE_W;
      if (x < TABLE_W / 2) flippers[0].pressed = true;
      else flippers[1].pressed = true;
    },
    { passive: true },
  );
  canvas.addEventListener('pointerup', () => {
    flippers[0].pressed = false;
    flippers[1].pressed = false;
  });
  canvas.addEventListener('pointerleave', () => {
    flippers[0].pressed = false;
    flippers[1].pressed = false;
  });

  const hint = document.getElementById('hint');
  if (hint) {
    hint.innerHTML =
      'A / ← / 左Shift 左挡板 · D / → / 右Shift 右挡板 · 空格 / ↓ 蓄力发射 · Z 轻摇 · 触屏左右半屏拍挡板';
  }

  resize();
  window.addEventListener('resize', resize);
  spawnMainBall();
  requestAnimationFrame(frame);

  return {
    balls,
    flippers,
    scoreState,
    lives: () => lives,
    nudge,
    addMultiball,
  };
}

export const PinballGame = { create: createPinballGame };