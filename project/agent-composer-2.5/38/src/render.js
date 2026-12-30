import { fruitColor, fruitName, fruitRadius, MAX_LEVEL } from './fruits.js';

export const RENDER_TIER_COUNT = MAX_LEVEL;

function drawEyes(ctx, x, y, r, angle, surprised) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const er = r * 0.11;
  const ey = -r * 0.08;
  const ex = r * 0.22;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(side * ex, ey, er, er * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b1b0e';
    const pupil = surprised ? er * 0.85 : er * 0.55;
    ctx.beginPath();
    ctx.arc(side * ex, ey + (surprised ? 0 : er * 0.1), pupil, 0, Math.PI * 2);
    ctx.fill();
    if (surprised) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = r * 0.04;
      ctx.beginPath();
      ctx.arc(side * ex, ey - er * 0.8, er * 0.9, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = 'rgba(40,20,10,.7)';
  ctx.lineWidth = r * 0.05;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (surprised) {
    ctx.arc(0, r * 0.12, r * 0.12, 0, Math.PI);
  } else {
    ctx.arc(0, r * 0.05, r * 0.18, 0.15, Math.PI - 0.15);
  }
  ctx.stroke();
  ctx.restore();
}

function highlight(ctx, x, y, r) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.05, x, y, r);
  g.addColorStop(0, 'rgba(255,255,255,.55)');
  g.addColorStop(0.35, 'rgba(255,255,255,.12)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function baseFruit(ctx, x, y, r, base, edge) {
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, base);
  g.addColorStop(0.85, edge);
  g.addColorStop(1, 'rgba(0,0,0,.15)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

const tierPainters = {
  1(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#9b5de5', '#5a2d91');
    for (let i = 0; i < 5; i++) {
      const a = angle + (i * Math.PI * 2) / 5;
      ctx.fillStyle = '#c77dff';
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r, angle, surprised);
  },
  2(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#ff4d6d', '#b9133a');
    ctx.fillStyle = '#2d6a22';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.85, r * 0.25, r * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r * 0.9, angle, surprised);
  },
  3(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#ff9f1c', '#cc6b00');
    ctx.strokeStyle = 'rgba(180,80,0,.35)';
    ctx.lineWidth = r * 0.06;
    for (let i = 0; i < 6; i++) {
      const a = angle + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#2d5a1e';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.2, y - r * 0.78, r * 0.2, r * 0.1, 0.4, 0, Math.PI * 2);
    ctx.fill();
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r, angle, surprised);
  },
  4(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#ffe566', '#d4a800');
    ctx.strokeStyle = 'rgba(200,160,0,.25)';
    ctx.lineWidth = r * 0.05;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(x + i * r * 0.15, y, r * 0.12, r * 0.85, angle, 0, Math.PI * 2);
      ctx.stroke();
    }
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r, angle, surprised);
  },
  5(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#8fd14f', '#4a8c2a');
    ctx.fillStyle = 'rgba(60,40,20,.55)';
    for (let i = 0; i < 18; i++) {
      const a = angle + i * 1.1;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55, r * 0.055, 0, Math.PI * 2);
      ctx.fill();
    }
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r, angle, surprised);
  },
  6(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#ff5a5f', '#c41c3a');
    ctx.fillStyle = '#3d7c2f';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.9);
    ctx.lineTo(x - r * 0.15, y - r * 1.1);
    ctx.lineTo(x + r * 0.2, y - r * 1.05);
    ctx.fill();
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r, angle, surprised);
  },
  7(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#ffc2d4', '#ff8fab');
    ctx.fillStyle = 'rgba(255,120,150,.35)';
    ctx.beginPath();
    ctx.arc(x - r * 0.15, y + r * 0.1, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r, angle, surprised);
  },
  8(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#f4c430', '#c98500');
    ctx.fillStyle = '#2d6a22';
    for (let i = 0; i < 7; i++) {
      const a = angle - Math.PI / 2 + (i - 3) * 0.22;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * r * 0.2, y - r * 0.75);
      ctx.lineTo(x + Math.cos(a) * r * 0.55, y - r * 1.15);
      ctx.lineTo(x + Math.cos(a + 0.12) * r * 0.25, y - r * 0.8);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(140,90,0,.45)';
    ctx.lineWidth = r * 0.07;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 5; col++) {
        const px = x + (col - 2) * r * 0.22;
        const py = y + (row - 1.5) * r * 0.22;
        ctx.strokeRect(px - r * 0.08, py - r * 0.08, r * 0.16, r * 0.16);
      }
    }
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r, angle, surprised);
  },
  9(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#c49a6c', '#8b5e3c');
    ctx.fillStyle = '#f5f0e6';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,50,30,.5)';
    ctx.lineWidth = r * 0.06;
    for (let i = 0; i < 3; i++) {
      const a = angle + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5);
      ctx.stroke();
    }
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r, angle, surprised);
  },
  10(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#ff6b8a', '#c9184a');
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = '#3cb371';
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI * 0.15, Math.PI * 0.85);
    ctx.lineTo(r * 0.95, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#1e6b42';
    ctx.lineWidth = r * 0.12;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * r * 0.22, -r * 0.2);
      ctx.lineTo(i * r * 0.28, r * 0.75);
      ctx.stroke();
    }
    ctx.restore();
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r * 0.85, angle, surprised);
  },
  11(body, ctx, surprised) {
    const { x, y, r, angle } = body;
    baseFruit(ctx, x, y, r, '#ff4757', '#c41c3a');
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle * 0.3);
    ctx.fillStyle = '#2d8f57';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#145a32';
    ctx.lineWidth = r * 0.14;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.15, Math.sin(a) * r * 0.15);
      ctx.lineTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,.08)';
    ctx.beginPath();
    ctx.arc(x + r * 0.05, y + r * 0.05, r * 0.92, 0, Math.PI * 2);
    ctx.fill();
    highlight(ctx, x, y, r);
    drawEyes(ctx, x, y, r, angle, surprised);
  },
};

export function drawFruit(ctx, body, now = 0) {
  const level = Math.min(MAX_LEVEL, Math.max(1, body.level));
  const surprised = body.blinkUntil > now;
  const scale = body.jelly ?? 1;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.scale(scale, scale);
  ctx.translate(-body.x, -body.y);
  const paint = tierPainters[level] ?? tierPainters[1];
  paint(body, ctx, surprised);
  ctx.restore();
}

export function drawPreviewFruit(ctx, level, cx, cy, maxR = 22) {
  const r = Math.min(maxR, fruitRadius(level) * 0.35);
  const fake = { x: cx, y: cy, r, angle: 0, level, jelly: 1, blinkUntil: 0 };
  drawFruit(ctx, fake, 0);
}

export function drawBox(ctx, box, dangerY, flashAlpha) {
  const { left, right, top, bottom } = box;
  const w = right - left;
  const h = bottom - top;
  const bg = ctx.createLinearGradient(0, top, 0, bottom);
  bg.addColorStop(0, 'rgba(255,255,255,.06)');
  bg.addColorStop(1, 'rgba(0,0,0,.15)');
  ctx.fillStyle = bg;
  ctx.fillRect(left, top, w, h);
  ctx.strokeStyle = 'rgba(255,220,180,.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.lineTo(right, top);
  ctx.stroke();
  ctx.setLineDash([10, 8]);
  ctx.strokeStyle = `rgba(255,70,90,${0.55 + flashAlpha * 0.45})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(left, dangerY);
  ctx.lineTo(right, dangerY);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawAimLine(ctx, x, top, bottom) {
  ctx.save();
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = 'rgba(255,255,255,.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x, bottom);
  ctx.stroke();
  ctx.restore();
}

export function drawHudLabels(ctx, w, current, nextLevel) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.font = '600 13px system-ui,sans-serif';
  ctx.fillText('当前待落水果', 12, 22);
  ctx.textAlign = 'right';
  ctx.fillText('Next', w - 12, 22);
  ctx.font = '11px system-ui,sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  ctx.textAlign = 'left';
  ctx.fillText(fruitName(current), 12, 38);
  ctx.textAlign = 'right';
  ctx.fillText(fruitName(nextLevel), w - 12, 38);
  ctx.restore();
}

export function encyclopediaHtml(unlocked) {
  let html = '';
  for (let lv = 1; lv <= MAX_LEVEL; lv++) {
    const cls = unlocked.has(lv) ? 'ency-item unlocked' : 'ency-item';
    const color = fruitColor(lv);
    html += `<div class="${cls}"><span class="ency-dot" style="background:${color}"></span><span>${lv}.${fruitName(lv)}</span></div>`;
  }
  return html;
}