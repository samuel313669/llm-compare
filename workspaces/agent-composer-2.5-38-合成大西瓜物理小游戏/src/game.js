import {
  boxWalls,
  createBody,
  stepPhysics,
  updateSettled,
} from './physics.js';
import { createDropQueue, fruitName, fruitRadius } from './fruits.js';
import { applyComboScores, applyMergePush, processMerges } from './merge.js';
import {
  canDrop,
  createFloatText,
  createParticleBurst,
  drawFloatTexts,
  drawParticles,
  updateFloatTexts,
  updateJelly,
  updateParticles,
} from './effects.js';
import { createSuikaAudio } from './audio.js';
import {
  drawAimLine,
  drawBox,
  drawFruit,
  drawHudLabels,
  drawPreviewFruit,
  encyclopediaHtml,
} from './render.js';
import {
  evaluateDanger,
  formatGameOverHtml,
  loadHighScore,
  saveHighScore,
  warningFlashAlpha,
} from './gameover.js';

const BOX = { left: 24, right: 376, top: 72, bottom: 600 };
const DANGER_Y = BOX.top + 48;

function clampDropX(x) {
  const r = fruitRadius(1);
  return Math.max(BOX.left + r, Math.min(BOX.right - r, x));
}

export const SuikaGame = {
  create(canvas, options = {}) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const walls = boxWalls(BOX);
    const rng = options.rng ?? Math.random;
    const dropQueue = createDropQueue(rng);
    const audio = createSuikaAudio();
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('overlay');
    const modal = document.getElementById('modal');

    const state = {
      bodies: [],
      particles: [],
      floatTexts: [],
      score: 0,
      maxLevel: 1,
      unlocked: new Set([dropQueue.current]),
      pending: null,
      aimX: (BOX.left + BOX.right) / 2,
      lastDropMs: 0,
      combo: { count: 0, window: 0 },
      danger: { timer: 0 },
      phase: 'playing',
      time: 0,
    };

    function refreshSidebar() {
      if (sidebar) sidebar.innerHTML = encyclopediaHtml(state.unlocked);
    }

    function spawnFromDrop(x) {
      const level = dropQueue.current;
      const r = fruitRadius(level);
      const body = createBody(x, BOX.top + r + 4, level, r);
      body.vy = 40;
      state.bodies.push(body);
      state.unlocked.add(level);
      dropQueue.advance();
      state.pending = null;
    }

    function dropFruit() {
      const nowMs = performance.now();
      if (!canDrop(nowMs, state.lastDropMs)) return;
      if (state.pending) return;
      if (state.phase !== 'playing') return;
      state.lastDropMs = nowMs;
      spawnFromDrop(state.aimX);
    }

    function onMergeEvents(rawEvents) {
      if (!rawEvents.length) return;
      const { events, total } = applyComboScores(rawEvents, state.combo);
      state.score += total;
      for (const ev of events) {
        state.unlocked.add(ev.newLevel);
        state.maxLevel = Math.max(state.maxLevel, ev.newLevel);
        state.particles.push(...createParticleBurst(ev.x, ev.y, ev.level, 16));
        state.floatTexts.push(createFloatText(ev.x, ev.y - 10, `+${ev.score}`));
        if (ev.combo > 1) {
          state.floatTexts.push(createFloatText(ev.x, ev.y - 28, `Combo x${ev.combo}!`, 'combo'));
        }
        if (ev.newBody) applyMergePush(state.bodies, ev.x, ev.y, ev.newBody.r);
        audio.playPop(ev.level);
        if (ev.grandSlam) audio.playGrandSlam();
      }
      refreshSidebar();
    }

    function resetGame() {
      state.bodies = [];
      state.particles = [];
      state.floatTexts = [];
      state.score = 0;
      state.maxLevel = 1;
      state.unlocked = new Set([dropQueue.current]);
      state.pending = null;
      state.danger.timer = 0;
      state.combo = { count: 0, window: 0 };
      state.phase = 'playing';
      state.lastDropMs = 0;
      if (overlay) overlay.classList.remove('show');
      refreshSidebar();
    }

    function showGameOver() {
      state.phase = 'over';
      const high = saveHighScore(state.score);
      if (modal) {
        modal.innerHTML = formatGameOverHtml(state.score, high, fruitName(state.maxLevel));
        const btn = modal.querySelector('#btn-retry');
        if (btn) btn.addEventListener('click', resetGame, { once: true });
      }
      if (overlay) overlay.classList.add('show');
    }

    function pointerX(ev) {
      const rect = canvas.getBoundingClientRect();
      const sx = canvas.width / rect.width;
      const clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
      return (clientX - rect.left) * sx;
    }

    canvas.addEventListener('pointermove', (ev) => {
      state.aimX = clampDropX(pointerX(ev));
    });
    canvas.addEventListener('pointerdown', (ev) => {
      audio.unlock();
      state.aimX = clampDropX(pointerX(ev));
      dropFruit();
    });

    refreshSidebar();
    loadHighScore();

    let last = performance.now();
    function frame(now) {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      state.time += dt;

      if (state.phase === 'playing') {
        stepPhysics(state.bodies, walls, dt, { box: BOX });
        for (const b of state.bodies) {
          if (b.active) updateSettled(b, dt, BOX.bottom);
        }
        const merges = processMerges(state.bodies, state.time, createBody);
        onMergeEvents(merges);
        updateJelly(state.bodies, dt);
        const danger = evaluateDanger(
          state.bodies.filter((b) => b.active),
          DANGER_Y,
          state.danger,
          dt
        );
        if (danger.phase === 'gameover') showGameOver();
      }

      state.particles = updateParticles(state.particles, dt);
      state.floatTexts = updateFloatTexts(state.floatTexts, dt);

      ctx.clearRect(0, 0, W, H);
      const flash =
        state.danger.timer > 0 && state.phase === 'playing'
          ? warningFlashAlpha(state.danger.timer)
          : 0;
      drawBox(ctx, BOX, DANGER_Y, flash);
      for (const b of state.bodies) {
        if (b.active) drawFruit(ctx, b, state.time);
      }
      drawParticles(ctx, state.particles);
      drawFloatTexts(ctx, state.floatTexts);

      drawHudLabels(ctx, W, dropQueue.current, dropQueue.next);
      drawPreviewFruit(ctx, dropQueue.current, 44, 46, 20);
      drawPreviewFruit(ctx, dropQueue.next, W - 44, 46, 18);

      if (state.phase === 'playing') {
        drawAimLine(ctx, state.aimX, BOX.top, BOX.bottom);
        const r = fruitRadius(dropQueue.current);
        const ghost = {
          x: state.aimX,
          y: BOX.top + r + 4,
          r,
          level: dropQueue.current,
          angle: 0,
          jelly: 1,
          blinkUntil: 0,
        };
        ctx.globalAlpha = 0.85;
        drawFruit(ctx, ghost, state.time);
        ctx.globalAlpha = 1;
      }

      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.font = '600 15px system-ui,sans-serif';
      ctx.fillText(`得分 ${state.score}`, BOX.left, BOX.bottom + 28);
      if (state.danger.timer > 0 && state.phase === 'playing') {
        const left = Math.max(0, 3 - state.danger.timer);
        ctx.fillStyle = '#ff6b8a';
        ctx.fillText(`⚠ ${left.toFixed(1)}s`, BOX.right - 54, BOX.top + 18);
      }

      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    return { resetGame, getScore: () => state.score };
  },
};