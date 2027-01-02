import { GRID, CELL, HALF, WORLD } from './config.js';

export function bindHud() {
  const speedEl = document.getElementById('speed-value');
  const driftEl = document.getElementById('drift-score');
  const coinEl = document.getElementById('coin-count');
  const coinTotalEl = document.getElementById('coin-total');
  const minimap = document.getElementById('minimap');
  const ctx = minimap.getContext('2d');
  const hud = document.getElementById('hud');

  return {
    show() {
      hud.hidden = false;
    },
    setCoinTotal(n) {
      coinTotalEl.textContent = String(n);
    },
    update({ kmh, driftScore, coinsCollected, coinTotal, carX, carZ, yaw }) {
      speedEl.textContent = String(Math.round(kmh));
      driftEl.textContent = String(Math.round(driftScore));
      coinEl.textContent = String(coinsCollected);
      coinTotalEl.textContent = String(coinTotal);
      drawMinimap(ctx, minimap.width, minimap.height, carX, carZ, yaw);
    },
  };
}

function drawMinimap(ctx, w, h, carX, carZ, yaw) {
  ctx.clearRect(0, 0, w, h);
  const scale = (w * 0.42) / WORLD;
  const cx = w / 2;
  const cy = h / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-yaw);
  ctx.fillStyle = 'rgba(30,40,55,0.9)';
  ctx.fillRect(-w / 2, -h / 2, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= GRID; i++) {
    const p = i * CELL - HALF;
    const y = p * scale;
    ctx.beginPath();
    ctx.moveTo(-w / 2, y);
    ctx.lineTo(w / 2, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(y, -h / 2);
    ctx.lineTo(y, h / 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#e53935';
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(5, 6);
  ctx.lineTo(-5, 6);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
  ctx.save();
  ctx.translate(cx, cy);
  const px = carX * scale;
  const py = carZ * scale;
  ctx.fillStyle = '#ff5252';
  ctx.beginPath();
  ctx.arc(px, py, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}