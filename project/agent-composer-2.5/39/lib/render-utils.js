import { ballType, BALL_COLORS, SOLID, STRIPE } from './balls.js';
import { BALL_RADIUS } from './table.js';

export function ballLabel(id) {
  return id === 0 ? '' : String(id);
}

export function isStripe(id) {
  return ballType(id) === STRIPE;
}

export function ballFillColor(id) {
  return BALL_COLORS[id]?.fill ?? '#888';
}

/** Draw ball on canvas 2d context (browser). */
export function drawBall(ctx, ball, alpha = 1) {
  if (ball.pocketed && ball.sinking != null && ball.sinking <= 0) return;
  const r = BALL_RADIUS;
  const shrink = ball.sinking != null ? Math.max(0, ball.sinking) : 1;
  const drawR = r * shrink;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, drawR, 0, Math.PI * 2);
  const col = BALL_COLORS[ball.id] || BALL_COLORS[1];
  const grad = ctx.createRadialGradient(
    ball.x - drawR * 0.35,
    ball.y - drawR * 0.35,
    drawR * 0.1,
    ball.x,
    ball.y,
    drawR
  );
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, col.fill);
  grad.addColorStop(1, shade(col.fill, -40));
  ctx.fillStyle = grad;
  ctx.fill();
  if (isStripe(ball.id)) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = col.stripe;
    ctx.fillRect(ball.x - drawR, ball.y - drawR * 0.35, drawR * 2, drawR * 0.7);
    ctx.restore();
  }
  if (ball.id !== 0) {
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, drawR * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = '#f7f4ee';
    ctx.fill();
    ctx.fillStyle = '#111';
    ctx.font = `bold ${Math.floor(drawR * 0.85)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ballLabel(ball.id), ball.x, ball.y + 1);
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.25 * alpha;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y + drawR * 1.1, drawR * 0.9, drawR * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) + amount;
  let g = ((n >> 8) & 0xff) + amount;
  let b = (n & 0xff) + amount;
  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return `rgb(${r},${g},${b})`;
}

export function drawTable(ctx, width, height) {
  const TABLE_OUT = { w: 800, h: 440 };
  ctx.clearRect(0, 0, width, height);
  const bg = ctx.createRadialGradient(400, 220, 50, 400, 220, 450);
  bg.addColorStop(0, '#3d8f5a');
  bg.addColorStop(0.55, '#2d6e47');
  bg.addColorStop(1, '#1f4d31');
  ctx.fillStyle = '#1a120c';
  ctx.fillRect(0, 0, width, height);
  roundRect(ctx, 8, 8, TABLE_OUT.w - 16, TABLE_OUT.h - 16, 12);
  ctx.fillStyle = '#5c3d2e';
  ctx.fill();
  const felt = ctx.createRadialGradient(400, 200, 30, 400, 220, 380);
  felt.addColorStop(0, '#4da870');
  felt.addColorStop(0.7, '#358055');
  felt.addColorStop(1, '#2a6b46');
  roundRect(ctx, 20, 20, TABLE_OUT.w - 40, TABLE_OUT.h - 40, 6);
  ctx.fillStyle = felt;
  ctx.fill();
  drawPockets(ctx);
  drawCorners(ctx);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPockets(ctx) {
  const pockets = [
    [40, 40],
    [400, 36],
    [760, 40],
    [40, 400],
    [400, 404],
    [760, 400],
  ];
  for (const [px, py] of pockets) {
    const g = ctx.createRadialGradient(px, py, 2, px, py, 22);
    g.addColorStop(0, '#0a0a0a');
    g.addColorStop(1, '#000000');
    ctx.beginPath();
    ctx.arc(px, py, 20, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
  }
}

function drawCorners(ctx) {
  const pts = [
    [24, 24],
    [776, 24],
    [24, 416],
    [776, 416],
  ];
  for (const [x, y] of pts) {
    ctx.fillStyle = '#b87333';
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function groupName(g) {
  if (g === SOLID) return '全色 Solids';
  if (g === STRIPE) return '花色 Stripes';
  return '未定';
}