import { CANVAS, GAME, INPUT_LABELS } from "./constants.js";

export function drawBackground(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#6ec6ff");
  g.addColorStop(0.65, "#87ceeb");
  g.addColorStop(1, "#ded895");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

export function drawGame(ctx, world, opts) {
  const w = CANVAS.GAME_W;
  const h = CANVAS.GAME_H;
  drawBackground(ctx, w, h);
  ctx.fillStyle = "#6abf4b";
  ctx.fillRect(0, h - GAME.GROUND_H, w, GAME.GROUND_H);
  ctx.fillStyle = "#5aa33e";
  ctx.fillRect(0, h - GAME.GROUND_H, w, 6);

  for (const pipe of world.pipes) {
    ctx.fillStyle = "#4caf50";
    ctx.fillRect(pipe.x, 0, GAME.PIPE_W, pipe.topH);
    ctx.fillRect(pipe.x, pipe.bottomY, GAME.PIPE_W, h - pipe.bottomY - GAME.GROUND_H);
    ctx.fillStyle = "#388e3c";
    ctx.fillRect(pipe.x, pipe.topH - 24, GAME.PIPE_W + 4, 24);
    ctx.fillRect(pipe.x, pipe.bottomY, GAME.PIPE_W + 4, 24);
  }

  const leader = world.getLeader();
  const solo = opts.soloBest;
  const human = opts.humanBird;

  if (human) {
    if (human.alive) {
      drawBird(ctx, GAME.BIRD_X, human.y, human.hue ?? 55, true, true, true);
    }
  } else {
    for (const bird of world.birds) {
      if (!bird.alive && solo) continue;
      if (solo && bird !== leader) continue;
      const isLeader = bird === leader && bird.alive;
      drawBird(ctx, GAME.BIRD_X, bird.y, bird.hue, bird.alive, isLeader, false);
    }
  }

  for (const f of world.feathers) {
    const alpha = f.life / 40;
    ctx.globalAlpha = alpha * 0.5;
    ctx.fillStyle = `hsl(${f.hue},70%,70%)`;
    ctx.beginPath();
    ctx.ellipse(f.x, f.y, 3, 6, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    f.x -= 0.5;
    f.y += 0.3;
    f.life--;
  }
  world.feathers = world.feathers.filter((f) => f.life > 0);

  ctx.fillStyle = "#fff";
  ctx.font = "bold 18px system-ui,sans-serif";
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 3;
  const lines = [
    `第 ${opts.generation} 代`,
    `存活 ${world.aliveCount()} / ${world.birds.length}`,
    `冠军分 ${leader.score}`,
  ];
  lines.forEach((t, i) => {
    ctx.strokeText(t, 12, 28 + i * 22);
    ctx.fillText(t, 12, 28 + i * 22);
  });
}

function drawBird(ctx, x, y, hue, alive, leader, human) {
  if (!alive) return;
  ctx.save();
  if (leader) {
    ctx.shadowColor = "#ff5252";
    ctx.shadowBlur = 16;
  }
  const alpha = human ? 1 : leader ? 0.95 : 0.45;
  ctx.globalAlpha = alpha;
  if (leader) {
    ctx.fillStyle = "#ffd54f";
    ctx.beginPath();
    ctx.arc(x, y, GAME.BIRD_R + 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = human ? "#fff176" : `hsl(${hue},85%,55%)`;
  ctx.beginPath();
  ctx.arc(x, y, GAME.BIRD_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#222";
  ctx.beginPath();
  ctx.arc(x + 4, y - 2, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff9800";
  ctx.beginPath();
  ctx.moveTo(x + 8, y);
  ctx.lineTo(x + 16, y + 3);
  ctx.lineTo(x + 8, y + 6);
  ctx.fill();
  ctx.restore();
}

export function drawLab(ctx, leader, history, mutationRate) {
  const w = CANVAS.LAB_W;
  const h = CANVAS.LAB_H;
  ctx.fillStyle = "#0f1419";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#e0e6ed";
  ctx.font = "bold 16px system-ui,sans-serif";
  ctx.fillText("AI 透视实验室", 16, 28);
  ctx.font = "12px system-ui,sans-serif";
  ctx.fillStyle = "#8b9cb3";
  ctx.fillText(`变异率 ${(mutationRate * 100).toFixed(0)}%`, 16, 46);

  drawNN(ctx, leader, 16, 64, w - 32, 280);
  drawEvolutionChart(ctx, history, 16, 360, w - 32, h - 380);
}

function drawNN(ctx, bird, x, y, bw, bh) {
  if (!bird) return;
  const act = bird.net.getActivations();
  const weights = bird.net.getWeightsForViz();
  const layers = [5, 6, 1];
  const labels = [...INPUT_LABELS, "", "拍翅"];

  ctx.fillStyle = "#1a2332";
  ctx.fillRect(x, y, bw, bh);
  ctx.strokeStyle = "#2d3a4f";
  ctx.strokeRect(x, y, bw, bh);

  const pos = [];
  for (let l = 0; l < layers.length; l++) {
    const row = [];
    const n = layers[l];
    for (let i = 0; i < n; i++) {
      const px = x + 40 + (l * (bw - 80)) / (layers.length - 1);
      const py = y + 30 + ((i + 1) * (bh - 50)) / (n + 1);
      row.push({ px, py });
    }
    pos.push(row);
  }

  const maxW = Math.max(
    0.01,
    ...weights.ih.flat().map(Math.abs),
    ...weights.ho.map(Math.abs)
  );

  for (let hi = 0; hi < 6; hi++) {
    for (let ii = 0; ii < 5; ii++) {
      const wgt = weights.ih[hi][ii];
      drawSynapse(ctx, pos[0][ii], pos[1][hi], wgt, maxW);
    }
  }
  for (let hi = 0; hi < 6; hi++) {
    drawSynapse(ctx, pos[1][hi], pos[2][0], weights.ho[hi], maxW);
  }

  const acts = [act.inputs, act.hidden, [act.output]];
  for (let l = 0; l < layers.length; l++) {
    for (let i = 0; i < layers[l]; i++) {
      const { px, py } = pos[l][i];
      const v = acts[l][i] ?? 0;
      const bright = l === 2 ? v : (v + 1) / 2;
      ctx.fillStyle = `rgba(100,200,255,${0.25 + bright * 0.75})`;
      ctx.beginPath();
      ctx.arc(px, py, l === 0 ? 10 : 12, 0, Math.PI * 2);
      ctx.fill();
      if (l === 0) {
        ctx.fillStyle = "#aab";
        ctx.font = "10px system-ui,sans-serif";
        ctx.fillText(labels[i], x + 4, py + 3);
      }
    }
  }
  ctx.fillStyle = "#8b9cb3";
  ctx.font = "11px system-ui,sans-serif";
  ctx.fillText("冠军大脑 · 5-6-1", x + 8, y + 16);
}

function drawSynapse(ctx, a, b, wgt, maxW) {
  const t = Math.min(1, Math.abs(wgt) / maxW);
  ctx.strokeStyle = wgt >= 0 ? `rgba(76,175,80,${0.35 + t * 0.65})` : `rgba(244,67,54,${0.35 + t * 0.65})`;
  ctx.lineWidth = 0.5 + t * 3;
  ctx.beginPath();
  ctx.moveTo(a.px, a.py);
  ctx.lineTo(b.px, b.py);
  ctx.stroke();
}

function drawEvolutionChart(ctx, history, x, y, bw, bh) {
  ctx.fillStyle = "#1a2332";
  ctx.fillRect(x, y, bw, bh);
  ctx.strokeStyle = "#2d3a4f";
  ctx.strokeRect(x, y, bw, bh);
  ctx.fillStyle = "#8b9cb3";
  ctx.font = "11px system-ui,sans-serif";
  ctx.fillText("进化曲线（最高分 / 平均存活帧）", x + 8, y + 16);

  if (history.length < 2) return;
  const maxScore = Math.max(1, ...history.map((h) => h.bestScore));
  const maxFrames = Math.max(1, ...history.map((h) => h.avgFrames));
  const pad = 24;
  const innerW = bw - pad * 2;
  const innerH = bh - pad * 2;

  ctx.strokeStyle = "#ffd54f";
  ctx.lineWidth = 2;
  ctx.beginPath();
  history.forEach((h, i) => {
    const px = x + pad + (i / (history.length - 1)) * innerW;
    const py = y + pad + innerH - (h.bestScore / maxScore) * innerH;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();

  ctx.strokeStyle = "#64b5f6";
  ctx.beginPath();
  history.forEach((h, i) => {
    const px = x + pad + (i / (history.length - 1)) * innerW;
    const py = y + pad + innerH - (h.avgFrames / maxFrames) * innerH;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
}