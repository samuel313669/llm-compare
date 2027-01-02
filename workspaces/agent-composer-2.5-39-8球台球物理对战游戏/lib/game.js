import { createFullSet } from './rack.js';
import { stepPhysics, allStopped, strikeCueBall, ballBallPairs, SUBSTEPS } from './physics.js';
import { drawTable, drawBall, groupName, ballFillColor } from './render-utils.js';
import {
  aimFromMouse,
  pullPower,
  cueStickPoints,
  canShowCue,
  buildAimState,
  MIN_PULL_SHOT,
} from './aim.js';
import { initialRuleState, shotResult, P1, P2, remainingIcons, opponent } from './rules.js';
import { aiChooseShot } from './ai.js';
import { createAudioEngine } from './audio.js';
import { innerBounds, BALL_RADIUS } from './table.js';
import { norm, len, sub } from './vec2.js';
import { cueAimPrediction } from './geometry.js';

export function startGame(canvas) {
  const ctx = canvas.getContext('2d');
  const audio = createAudioEngine();
  let balls = createFullSet();
  let rules = initialRuleState('local');
  let aimDir = { x: 0, y: -1 };
  let dragging = false;
  let pull = 0;
  let mouse = { x: 400, y: 220 };
  let showGuides = true;
  let shotEvents = null;
  let firstHit = null;
  let pocketedThisShot = [];
  let aiThinking = false;

  const cueBall = () => balls.find((b) => b.id === 0);

  function resetRack() {
    balls = createFullSet();
    rules = initialRuleState(rules.mode);
    shotEvents = null;
    firstHit = null;
    pocketedThisShot = [];
    aiThinking = false;
  }

  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    const sx = canvas.width / r.width;
    const sy = canvas.height / r.height;
    return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
  }

  function placeCueBall(x, y) {
    const b = innerBounds();
    const cue = cueBall();
    if (!cue) return;
    cue.x = Math.max(b.left + BALL_RADIUS, Math.min(b.right - BALL_RADIUS, x));
    cue.y = Math.max(b.top + BALL_RADIUS, Math.min(b.bottom - BALL_RADIUS, y));
    let ok = true;
    for (const other of balls) {
      if (other.id === 0 || other.pocketed) continue;
      if (len(sub(cue, other)) < BALL_RADIUS * 2.2) ok = false;
    }
    if (ok) {
      rules = { ...rules, ballInHand: false, ballInHandPlayer: null };
    }
  }

  function onShotEnd() {
    const cue = cueBall();
    const scratch = !cue || cue.pocketed;
    if (cue && cue.pocketed) {
      cue.pocketed = false;
      cue.active = true;
      const s = { x: 400, y: 120 };
      cue.x = s.x;
      cue.y = s.y;
      cue.vx = cue.vy = 0;
    }
    const res = shotResult(rules, {
      pocketed: pocketedThisShot,
      cueScratch: scratch,
      firstHit: firstHit,
    });
    rules = res.state;
    pocketedThisShot = [];
    firstHit = null;
    if (rules.mode === 'ai' && rules.current === P2 && !rules.gameOver) {
      setTimeout(runAiShot, 600);
    }
  }

  function runAiShot() {
    if (!allStopped(balls) || rules.gameOver) return;
    aiThinking = true;
    const cue = cueBall();
    const shot = aiChooseShot(balls, cue, rules, P2);
    aimDir = shot.aimDir;
    aiThinking = false;
    strikeCueBall(cue, aimDir, shot.power);
    audio.resume();
    audio.playBallHit(shot.power * 20);
  }

  function trackShot() {
    if (allStopped(balls)) {
      if (shotEvents === 'active') {
        shotEvents = 'done';
        onShotEnd();
      }
      return;
    }
    shotEvents = shotEvents || 'active';
    const pairs = ballBallPairs(balls);
    for (const [a, b] of pairs) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;
      const spd = Math.abs((b.vx - a.vx) * nx + (b.vy - a.vy) * ny);
      if (spd > 0.5) audio.playBallHit(spd);
      if (a.id === 0 && firstHit == null && b.id !== 0) firstHit = b.id;
      if (b.id === 0 && firstHit == null && a.id !== 0) firstHit = a.id;
    }
    for (const ball of balls) {
      if (ball._wasPocketed) continue;
      if (ball.pocketed) {
        ball._wasPocketed = true;
        pocketedThisShot.push(ball.id);
        audio.playPocket();
        if (ball.sinking == null) ball.sinking = 1;
      }
    }
    for (const ball of balls) {
      if (ball.sinking != null && ball.sinking > 0) ball.sinking -= 0.02;
    }
  }

  canvas.addEventListener('mousemove', (e) => {
    mouse = canvasPos(e);
    if (rules.ballInHand && rules.ballInHandPlayer === rules.current && canShowCue(balls)) {
      placeCueBall(mouse.x, mouse.y);
    }
    const cue = cueBall();
    if (cue && canShowCue(balls) && !rules.gameOver && !aiThinking) {
      aimDir = aimFromMouse(cue, mouse.x, mouse.y);
    }
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    audio.resume();
    if (!canShowCue(balls) || rules.gameOver) return;
    if (rules.mode === 'ai' && rules.current === P2) return;
    if (rules.ballInHand) return;
    dragging = true;
    pull = 0;
  });

  canvas.addEventListener('mouseup', (e) => {
    if (e.button === 2) {
      dragging = false;
      pull = 0;
      return;
    }
    if (!dragging) return;
    dragging = false;
    if (pull >= MIN_PULL_SHOT) {
      const cue = cueBall();
      const power = pullPower(pull);
      strikeCueBall(cue, aimDir, power);
      audio.playBallHit(power * 22);
      firstHit = null;
      pocketedThisShot = [];
      shotEvents = null;
    }
    pull = 0;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('mousemove', () => {
    if (!dragging) return;
    const cue = cueBall();
    const toMouse = sub(mouse, { x: cue.x, y: cue.y });
    const along = toMouse.x * aimDir.x + toMouse.y * aimDir.y;
    pull = Math.max(0, -along);
  });

  document.getElementById('btnMode')?.addEventListener('click', () => {
    const mode = rules.mode === 'local' ? 'ai' : 'local';
    rules = initialRuleState(mode);
    resetRack();
  });

  document.getElementById('btnGuides')?.addEventListener('click', () => {
    showGuides = !showGuides;
  });

  document.getElementById('btnReset')?.addEventListener('click', resetRack);

  function drawHud() {
    const p1 = remainingIcons(rules, P1);
    const p2 = remainingIcons(rules, P2);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, 800, 36);
    ctx.fillStyle = '#e8d9b5';
    ctx.font = '14px Georgia, serif';
    ctx.textAlign = 'left';
    const g1 = rules.groups[P1] ? groupName(rules.groups[P1]) : '未定';
    const g2 = rules.groups[P2] ? groupName(rules.groups[P2]) : '未定';
    ctx.fillText(`P1 (${g1}) · 剩 ${p1.ids.length} | P2 (${g2}) · 剩 ${p2.ids.length}`, 12, 22);
    ctx.textAlign = 'right';
    const turn = rules.current === P1 ? 'P1 击球' : rules.mode === 'ai' ? 'AI 击球' : 'P2 击球';
    ctx.fillText(rules.gameOver ? `胜方: P${rules.winner}` : turn, 788, 22);
    const drawIcons = (ids, x0) => {
      ids.slice(0, 7).forEach((id, i) => {
        ctx.beginPath();
        ctx.arc(x0 + i * 14, 30, 5, 0, Math.PI * 2);
        ctx.fillStyle = ballFillColor(id);
        ctx.fill();
      });
    };
    drawIcons(p1.ids, 320);
    drawIcons(p2.ids, 520);
  }

  function drawGuides(cue, pred) {
    if (!pred || pred.type === 'none') return;
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    if (pred.type === 'ball') {
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(pred.ghost.x, pred.ghost.y, BALL_RADIUS, 0, Math.PI * 2);
      ctx.stroke();
      const contact = { x: cue.x + aimDir.x * pred.hitT, y: cue.y + aimDir.y * pred.hitT };
      ctx.beginPath();
      ctx.moveTo(cue.x, cue.y);
      ctx.lineTo(contact.x, contact.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,220,120,0.7)';
      ctx.beginPath();
      ctx.moveTo(pred.targetBall.x, pred.targetBall.y);
      ctx.lineTo(pred.targetBall.x + pred.targetDir.x * 120, pred.targetBall.y + pred.targetDir.y * 120);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(180,220,255,0.65)';
      ctx.beginPath();
      ctx.moveTo(contact.x, contact.y);
      ctx.lineTo(contact.x + pred.cueDeflectDir.x * 100, contact.y + pred.cueDeflectDir.y * 100);
      ctx.stroke();
    } else if (pred.type === 'cushion') {
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.moveTo(cue.x, cue.y);
      ctx.lineTo(pred.point.x, pred.point.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCue(cue) {
    const { tip, butt } = cueStickPoints(cue, aimDir, dragging ? pull : 0);
    ctx.save();
    ctx.strokeStyle = '#c4a574';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(butt.x, butt.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
    ctx.fillStyle = '#2b4a6f';
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (dragging) {
      const pw = pullPower(pull);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(720, 80, 16, 280);
      ctx.fillStyle = `rgb(${200 + pw * 55},${80 - pw * 60},${60})`;
      ctx.fillRect(720, 360 - pw * 280, 16, pw * 280);
    }
  }

  function frame() {
    stepPhysics(balls, SUBSTEPS);
    trackShot();
    drawTable(ctx, 800, 440);
    const cue = cueBall();
    const aimState =
      cue && showGuides && canShowCue(balls) ? buildAimState(balls, cue, aimDir, true) : null;
    if (aimState?.pred) drawGuides(cue, aimState.pred);
    for (const b of balls) drawBall(ctx, b);
    if (
      cue &&
      canShowCue(balls) &&
      !rules.gameOver &&
      !(rules.mode === 'ai' && rules.current === P2) &&
      !rules.ballInHand
    ) {
      drawCue(cue);
    }
    if (rules.ballInHand && rules.ballInHandPlayer === rules.current && canShowCue(balls)) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '13px sans-serif';
      ctx.fillText('自由球：移动鼠标摆放母球', 280, 56);
    }
    drawHud();
    requestAnimationFrame(frame);
  }

  frame();
}