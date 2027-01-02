function island(ctx, x, y, w, h, shade) {
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + w * 0.2, y - h, x + w * 0.5, y - h * 0.7);
  ctx.quadraticCurveTo(x + w * 0.8, y - h * 1.1, x + w, y);
  ctx.lineTo(x + w * 0.82, y + h * 0.55);
  ctx.quadraticCurveTo(x + w * 0.5, y + h * 0.9, x + w * 0.18, y + h * 0.5);
  ctx.closePath();
  ctx.fill();
}

function cloud(ctx, x, y, s, a) {
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  ctx.beginPath();
  ctx.ellipse(x, y, 70 * s, 22 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 40 * s, y - 8 * s, 46 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.ellipse(x - 36 * s, y - 4 * s, 40 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawBg(ctx, t, scene) {
  const w = 1920, h = 1080;
  const battle = scene === 'battle' || scene === 'burst';
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (battle) {
    g.addColorStop(0, '#1a0a10');
    g.addColorStop(0.4, '#3a1812');
    g.addColorStop(0.72, '#5a2414');
    g.addColorStop(1, '#1a0c08');
  } else if (scene === 'result') {
    g.addColorStop(0, '#0c1830');
    g.addColorStop(0.55, '#1c3a58');
    g.addColorStop(1, '#d8c49a');
  } else {
    g.addColorStop(0, '#071428');
    g.addColorStop(0.42, '#16385a');
    g.addColorStop(0.7, '#3d6a88');
    g.addColorStop(1, '#d7e4ee');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  if (!battle) {
    ctx.fillStyle = 'rgba(255, 230, 170, 0.85)';
    ctx.beginPath();
    ctx.arc(1480, 180, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 230, 170, 0.18)';
    ctx.beginPath();
    ctx.arc(1480, 180, 110, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255, 90, 40, 0.35)';
    ctx.beginPath();
    ctx.arc(960, 820, 280, 0, Math.PI * 2);
    ctx.fill();
  }

  const drift = (t * 18) % 2200;
  island(ctx, -80 + (drift * 0.15) % 200, 620, 280, 90, battle ? '#2a1410' : '#1a3348');
  island(ctx, 420, 700, 360, 120, battle ? '#3a1a12' : '#21425a');
  island(ctx, 980, 640, 300, 100, battle ? '#2c1610' : '#1c3a52');
  island(ctx, 1480 - (drift * 0.1) % 160, 710, 340, 110, battle ? '#24120e' : '#183448');
  island(ctx, 200, 860, 520, 80, battle ? '#4a2014' : '#cfdce6');
  island(ctx, 1100, 900, 700, 90, battle ? '#3a1810' : '#e8eef4');

  for (let i = 0; i < 9; i++) {
    const x = ((i * 240 - drift * (0.4 + i * 0.05)) % 2200) - 140;
    const y = 180 + (i % 4) * 70 + Math.sin(t * 0.4 + i) * 8;
    cloud(ctx, x, y, 0.8 + (i % 3) * 0.25, battle ? 0.08 : 0.22 + (i % 3) * 0.06);
  }
  for (let i = 0; i < 6; i++) {
    const x = ((i * 340 + drift * 0.7) % 2300) - 180;
    cloud(ctx, x, 780 + (i % 2) * 40, 1.4, battle ? 0.1 : 0.35);
  }

  if (!battle) {
    const sx = 1180 + Math.sin(t * 0.25) * 20;
    const sy = 430 + Math.sin(t * 0.4) * 8;
    ctx.fillStyle = '#d8c48a';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 160, sy + 10);
    ctx.lineTo(sx + 140, sy + 28);
    ctx.lineTo(sx + 10, sy + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a6a28';
    ctx.fillRect(sx + 50, sy - 28, 8, 30);
    ctx.fillStyle = '#f0d78c';
    ctx.beginPath();
    ctx.moveTo(sx + 54, sy - 28);
    ctx.lineTo(sx + 90, sy - 10);
    ctx.lineTo(sx + 54, sy - 4);
    ctx.fill();
  } else {
    for (let i = 0; i < 40; i++) {
      const px = (i * 97 + t * 40) % 1920;
      const py = 1080 - ((t * 50 + i * 37) % 700);
      ctx.fillStyle = `rgba(255, ${120 + (i % 80)}, 40, ${0.25 + (i % 5) * 0.08})`;
      ctx.fillRect(px, py, 3, 3);
    }
    ctx.strokeStyle = 'rgba(255, 120, 40, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(200, 980);
    ctx.quadraticCurveTo(700, 900, 1200, 1000);
    ctx.quadraticCurveTo(1500, 1040, 1800, 960);
    ctx.stroke();
  }

  ctx.fillStyle = battle ? 'rgba(20, 6, 4, 0.28)' : 'rgba(6, 12, 20, 0.22)';
  ctx.fillRect(0, 0, w, h);
}
