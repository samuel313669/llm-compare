import * as THREE from 'three';

const FONT = '"Microsoft YaHei", "Noto Sans SC", "SimHei", "Arial Black", sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawWaveIcon(ctx, cx, cy, s, color = '#27bdf2') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = s * 0.11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.05, s * 0.33, Math.PI, 0);
  ctx.stroke();
  for (let k = 0; k < 2; k++) {
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const x = cx - s * 0.52 + (i / 20) * s * 1.04;
      const y = cy + s * (0.26 + k * 0.2) + Math.sin(i * 0.7 + k) * s * 0.06;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawIcon(ctx, icon, cx, cy, s, accent) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const a = accent;
  if (icon === 'icecream') {
    ctx.fillStyle = '#f3b56f';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.24, cy);
    ctx.lineTo(cx + s * 0.24, cy);
    ctx.lineTo(cx, cy + s * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd84f';
    ctx.beginPath(); ctx.arc(cx - s * 0.13, cy - s * 0.05, s * 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff9fc0';
    ctx.beginPath(); ctx.arc(cx + s * 0.13, cy - s * 0.05, s * 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff6e5';
    ctx.beginPath(); ctx.arc(cx, cy - s * 0.26, s * 0.2, 0, 7); ctx.fill();
  } else if (icon === 'shaved') {
    ctx.fillStyle = '#bdeeff';
    ctx.beginPath();
    ctx.ellipse(cx, cy + s * 0.08, s * 0.5, s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff7ff';
    ctx.beginPath(); ctx.arc(cx, cy - s * 0.14, s * 0.35, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ff9fc0';
    ctx.beginPath(); ctx.arc(cx - s * 0.15, cy - s * 0.26, s * 0.1, 0, 7); ctx.fill();
    ctx.fillStyle = '#7de9b7';
    ctx.beginPath(); ctx.arc(cx + s * 0.1, cy - s * 0.3, s * 0.1, 0, 7); ctx.fill();
    ctx.fillStyle = a;
    ctx.fillRect(cx + s * 0.26, cy - s * 0.24, s * 0.09, s * 0.55);
  } else if (icon === 'juice') {
    ctx.fillStyle = '#ffd447';
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.3, cy - s * 0.25);
    ctx.lineTo(cx + s * 0.3, cy - s * 0.25);
    ctx.lineTo(cx + s * 0.2, cy + s * 0.48);
    ctx.lineTo(cx - s * 0.2, cy + s * 0.48);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ff6d7a'; ctx.lineWidth = s * 0.1;
    ctx.beginPath(); ctx.moveTo(cx + s * 0.08, cy - s * 0.22); ctx.lineTo(cx + s * 0.3, cy - s * 0.68); ctx.stroke();
    ctx.fillStyle = '#ffb070';
    ctx.beginPath(); ctx.arc(cx - s * 0.29, cy - s * 0.32, s * 0.18, 0, 7); ctx.fill();
  } else if (icon === 'burger') {
    ctx.fillStyle = '#ffcb6b';
    ctx.beginPath(); ctx.arc(cx, cy - s * 0.24, s * 0.48, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#68d77f'; ctx.fillRect(cx - s * 0.48, cy - s * 0.2, s * 0.96, s * 0.11);
    ctx.fillStyle = '#ff756b'; ctx.fillRect(cx - s * 0.44, cy - s * 0.04, s * 0.88, s * 0.18);
    ctx.fillStyle = '#ffd069';
    roundRect(ctx, cx - s * 0.44, cy + s * 0.18, s * 0.88, s * 0.2, s * 0.1); ctx.fill();
  } else if (icon === 'bbq') {
    ctx.strokeStyle = '#d79b58'; ctx.lineWidth = s * 0.09;
    ctx.beginPath(); ctx.moveTo(cx - s * 0.42, cy + s * 0.45); ctx.lineTo(cx + s * 0.42, cy - s * 0.45); ctx.stroke();
    ctx.fillStyle = '#ff7968';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath(); ctx.arc(cx + i * s * 0.23, cy - i * s * 0.23, s * 0.18, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#ffbc45';
    ctx.beginPath(); ctx.arc(cx + s * 0.3, cy + s * 0.34, s * 0.14, 0, 7); ctx.fill();
  } else if (icon === 'gift') {
    ctx.fillStyle = a; roundRect(ctx, cx - s * 0.4, cy - s * 0.15, s * 0.8, s * 0.6, s * 0.08); ctx.fill();
    ctx.fillStyle = '#ffd84f'; ctx.fillRect(cx - s * 0.47, cy - s * 0.25, s * 0.94, s * 0.18);
    ctx.fillRect(cx - s * 0.08, cy - s * 0.25, s * 0.16, s * 0.7);
    ctx.strokeStyle = '#ffd84f'; ctx.lineWidth = s * 0.1;
    ctx.beginPath(); ctx.arc(cx - s * 0.17, cy - s * 0.38, s * 0.16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + s * 0.17, cy - s * 0.38, s * 0.16, 0, Math.PI * 2); ctx.stroke();
  } else if (icon === 'surf') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.5);
    ctx.fillStyle = a;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.22, s * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-s * 0.04, -s * 0.45, s * 0.08, s * 0.9);
    ctx.restore();
    drawWaveIcon(ctx, cx + s * 0.05, cy + s * 0.25, s * 0.9, '#27bdf2');
  } else if (icon === 'castle') {
    ctx.fillStyle = '#ff9fc0';
    ctx.fillRect(cx - s * 0.38, cy - s * 0.08, s * 0.24, s * 0.52);
    ctx.fillStyle = '#ffd84f';
    ctx.fillRect(cx - s * 0.12, cy - s * 0.3, s * 0.28, s * 0.74);
    ctx.fillStyle = '#55d2ff';
    ctx.fillRect(cx + s * 0.2, cy - s * 0.02, s * 0.22, s * 0.46);
    ctx.fillStyle = '#ff746f';
    ctx.beginPath(); ctx.moveTo(cx - s * 0.44, cy - s * 0.08); ctx.lineTo(cx - s * 0.26, cy - s * 0.42); ctx.lineTo(cx - s * 0.08, cy - s * 0.08); ctx.fill();
    ctx.fillStyle = '#ffdc3f';
    ctx.beginPath(); ctx.moveTo(cx - s * 0.16, cy - s * 0.3); ctx.lineTo(cx + s * 0.02, cy - s * 0.68); ctx.lineTo(cx + s * 0.2, cy - s * 0.3); ctx.fill();
  } else if (icon === 'food') {
    ctx.strokeStyle = a; ctx.lineWidth = s * 0.1;
    ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.45); ctx.lineTo(cx, cy - s * 0.1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy - s * 0.52); ctx.quadraticCurveTo(cx - s * 0.28, cy - s * 0.05, cx, cy - s * 0.1); ctx.quadraticCurveTo(cx + s * 0.28, cy - s * 0.05, cx + s * 0.3, cy - s * 0.52); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx - s * 0.22, cy - s * 0.05, s * 0.18, 0, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + s * 0.22, cy - s * 0.05, s * 0.18, 0, Math.PI); ctx.stroke();
  } else if (icon === 'fountain') {
    ctx.fillStyle = '#bdeeff';
    ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.32, s * 0.52, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#55d2ff';
    ctx.fillRect(cx - s * 0.07, cy - s * 0.08, s * 0.14, s * 0.42);
    ctx.beginPath(); ctx.arc(cx - s * 0.24, cy + s * 0.05, s * 0.11, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + s * 0.24, cy + s * 0.05, s * 0.11, 0, 7); ctx.fill();
  } else if (icon === 'ring') {
    ctx.strokeStyle = a; ctx.lineWidth = s * 0.22;
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.38, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = s * 0.07;
    ctx.beginPath(); ctx.arc(cx, cy, s * 0.38, 0.2, 1.4); ctx.stroke();
  } else if (icon === 'wave') {
    drawWaveIcon(ctx, cx, cy, s * 1.2, a);
  } else if (icon === 'slide') {
    ctx.strokeStyle = a; ctx.lineWidth = s * 0.16;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.45, cy - s * 0.35);
    ctx.bezierCurveTo(cx + s * 0.35, cy - s * 0.3, cx - s * 0.5, cy + s * 0.1, cx + s * 0.42, cy + s * 0.35);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx - s * 0.42, cy - s * 0.33, s * 0.16, 0, 7); ctx.fill();
  } else {
    drawWaveIcon(ctx, cx, cy, s * 1.1, a);
  }
  ctx.restore();
}

export function makeSignTexture({
  title,
  subtitle = '',
  number = '',
  accent = '#2ec4ff',
  accent2 = '#ffdb43',
  bg = '#ffffff',
  icon = 'wave',
  width = 640,
  height = 224,
  textColor = '#173f6b',
} = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  // card shadow + card
  ctx.save();
  ctx.shadowColor = 'rgba(20, 70, 110, 0.22)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = bg;
  roundRect(ctx, 10, 10, width - 20, height - 20, height * 0.21);
  ctx.fill();
  ctx.restore();

  // accent edge
  ctx.save();
  roundRect(ctx, 10, 10, width - 20, height - 20, height * 0.21);
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, width, height * 0.14);
  ctx.fillStyle = accent2;
  ctx.fillRect(0, height - height * 0.08, width, height * 0.12);
  // subtle wave corner
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.arc(width * 0.85, height * 0.8, height * 0.55, 0, 7); ctx.fill();
  ctx.restore();

  const padX = width * 0.05;
  const iconSize = height * 0.52;
  const iconX = padX + iconSize * 0.55;
  const iconY = height * 0.52;
  // icon tile
  ctx.fillStyle = accent;
  roundRect(ctx, padX, height * 0.26, iconSize, iconSize, height * 0.15);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  roundRect(ctx, padX + 6, height * 0.26 + 6, iconSize - 12, iconSize - 12, height * 0.12);
  ctx.fill();
  drawIcon(ctx, icon, iconX, iconY, iconSize * 0.62, accent);

  let textX = padX + iconSize + width * 0.045;
  if (number) {
    ctx.fillStyle = accent;
    const badgeR = height * 0.17;
    const bx = padX + iconSize + width * 0.045 + badgeR;
    const by = height * 0.45;
    ctx.beginPath(); ctx.arc(bx, by, badgeR, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${badgeR * 1.02}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number).padStart(2, '0'), bx, by + 1);
    textX = bx + badgeR + width * 0.035;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textColor;
  const titleLen = [...title].length;
  const availW = width - textX - padX * 0.8;
  const titleSize = Math.min(height * 0.34, (availW / Math.max(1, titleLen)) * 1.45);
  ctx.font = `900 ${titleSize}px ${FONT}`;
  ctx.fillText(title, textX, subtitle ? height * 0.44 : height * 0.52);

  if (subtitle) {
    ctx.fillStyle = '#5d7fa3';
    const subSize = Math.min(height * 0.16, titleSize * 0.52);
    ctx.font = `700 ${subSize}px ${FONT}`;
    ctx.fillText(subtitle, textX + 2, height * 0.72);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function makeWideSignTexture(text, { accent = '#2ec4ff', accent2 = '#ffdb43', bg = '#ffffff', textColor = '#173f6b' } = {}) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 1024, 256);
  ctx.save();
  roundRect(ctx, 8, 8, 1008, 240, 56);
  ctx.clip();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1024, 34);
  ctx.fillStyle = accent2;
  ctx.fillRect(0, 224, 1024, 32);
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = accent;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(840 + i * 46, 160, 78, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  roundRect(ctx, 10, 10, 1004, 236, 54);
  ctx.stroke();

  // sun / wave emblem
  ctx.fillStyle = accent;
  ctx.beginPath(); ctx.arc(98, 128, 48, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(98, 128, 35, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd84f';
  ctx.beginPath(); ctx.arc(98, 118, 19, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(98, 130, 28, 0.15, Math.PI - 0.15); ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = `900 112px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 580, 126);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeRooftopSignTexture(text, accent = '#2ec4ff') {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 192;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 6, 6, 756, 180, 34); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 12;
  roundRect(ctx, 12, 12, 744, 168, 28); ctx.stroke();
  ctx.fillStyle = '#ffd84f';
  ctx.fillRect(40, 150, 688, 12);
  ctx.fillStyle = '#1c4b78';
  ctx.font = `900 84px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 384, 88);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeMapTexture() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 640;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fffdf6';
  roundRect(ctx, 0, 0, 1024, 640, 42); ctx.fill();
  // header
  ctx.fillStyle = '#34c6ff';
  roundRect(ctx, 0, 0, 1024, 94, 42); ctx.fill();
  ctx.fillStyle = '#34c6ff';
  ctx.fillRect(0, 54, 1024, 40);
  ctx.fillStyle = '#ffdc3f';
  ctx.fillRect(0, 86, 1024, 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 46px ${FONT}`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('晴空水上乐园 · 导览图', 44, 48);
  ctx.font = `700 22px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText('SKY WATER PARK', 980, 50);

  // map field
  const ox = 62, oy = 132, sx = 900 / 340, sy = 430 / 240;
  const X = (x) => ox + (x + 170) * sx;
  const Z = (z) => oy + (z + 120) * sy;
  ctx.fillStyle = '#e8f8d8';
  roundRect(ctx, X(-170), Z(-120), 340 * sx, 240 * sy, 22); ctx.fill();
  // sea corners
  ctx.fillStyle = '#a9e9fb';
  ctx.beginPath(); ctx.moveTo(X(170), Z(-120)); ctx.lineTo(X(170), Z(-20)); ctx.quadraticCurveTo(X(140), Z(-120), X(170), Z(-120)); ctx.fill();
  // mountain
  ctx.fillStyle = '#b7dfa2';
  ctx.beginPath(); ctx.ellipse(X(0), Z(-78), 120 * sx, 40 * sy, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#d6d2c2';
  ctx.beginPath(); ctx.ellipse(X(0), Z(-80), 62 * sx, 22 * sy, 0, 0, 7); ctx.fill();
  // river loop
  ctx.strokeStyle = '#44d8ef';
  ctx.lineWidth = 8 * sx;
  const rw = 108 * sx * 2, rh = 51 * sy * 2;
  roundRect(ctx, X(-108), Z(-20), rw, rh, 16 * sx); ctx.stroke();
  // wave pool fan
  ctx.fillStyle = '#4bd3f2';
  ctx.beginPath();
  ctx.moveTo(X(-18), Z(2)); ctx.lineTo(X(18), Z(2));
  ctx.lineTo(X(44), Z(62)); ctx.lineTo(X(-44), Z(62)); ctx.closePath(); ctx.fill();
  // beach
  ctx.fillStyle = '#ffe8af';
  ctx.fillRect(X(-62), Z(62), 124 * sx, 15 * sy);
  // activity + hot spring
  ctx.fillStyle = '#59d8ee';
  roundRect(ctx, X(-94), Z(18), 32 * sx, 26 * sy, 8); ctx.fill();
  ctx.fillStyle = '#7de6e1';
  [-2, 4, 8].forEach((zz, i) => { ctx.beginPath(); ctx.arc(X(-84 + i * 3), Z(zz), (7 - i) * sx, 0, 7); ctx.fill(); });
  // kids
  ctx.fillStyle = '#69dcf1';
  roundRect(ctx, X(-111), Z(91), 58 * sx, 20 * sy, 10); ctx.fill();
  ctx.fillStyle = '#ffd84f'; ctx.beginPath(); ctx.arc(X(-82), Z(101), 8 * sx, 0, 7); ctx.fill();
  // surf + coaster pool
  ctx.fillStyle = '#4fd8ef';
  roundRect(ctx, X(60), Z(24), 16 * sx, 22 * sy, 8); ctx.fill();
  roundRect(ctx, X(62), Z(-2), 18 * sx, 12 * sy, 8); ctx.fill();
  // food street
  ctx.fillStyle = '#ffd3c0';
  roundRect(ctx, X(48), Z(88), 66 * sx, 26 * sy, 8); ctx.fill();
  // gate
  ctx.fillStyle = '#ffdf4d';
  roundRect(ctx, X(-16), Z(108), 32 * sx, 6 * sy, 6); ctx.fill();
  // labels
  const labels = [
    [-82, -70, '极限滑道'], [0, -72, '晴空塔'], [84, -70, '家庭滑道'],
    [-78, 31, '活动池'], [0, 32, '超级造浪池'], [68, 34, '冲浪'],
    [-82, 101, '戏水城堡'], [0, 98, '入口广场'], [82, 102, '餐饮街'],
  ];
  ctx.font = `800 17px ${FONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  labels.forEach(([x, z, text]) => {
    const px = X(x), pz = Z(z);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    const w = ctx.measureText(text).width + 20;
    roundRect(ctx, px - w / 2, pz - 14, w, 28, 12); ctx.fill();
    ctx.fillStyle = '#24527d';
    ctx.fillText(text, px, pz + 1);
  });
  // legend
  ctx.textAlign = 'left';
  const legend = [['#4bd3f2', '水域'], ['#b7dfa2', '绿化/山体'], ['#ffe8af', '沙滩'], ['#ffd3c0', '餐饮']];
  legend.forEach(([col, text], i) => {
    ctx.fillStyle = col;
    roundRect(ctx, 70 + i * 150, 592, 24, 18, 5); ctx.fill();
    ctx.fillStyle = '#416184';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText(text, 104 + i * 150, 602);
  });
  ctx.fillStyle = '#ff6e7e';
  ctx.beginPath(); ctx.arc(920, 602, 12, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.font = `900 13px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText('你在这里', 920, 602);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function makeCountdownScreen() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let lastKey = '';

  function draw(seconds, active, waveNumber = 0) {
    const sec = Math.max(0, Math.ceil(seconds));
    const key = `${sec}-${active}-${waveNumber}`;
    if (key === lastKey) return;
    lastKey = key;
    const ctx = c.getContext('2d');
    ctx.fillStyle = active ? '#0d78d8' : '#17375e';
    roundRect(ctx, 4, 4, 504, 248, 36); ctx.fill();
    ctx.strokeStyle = active ? '#7deeff' : '#4a89c6';
    ctx.lineWidth = 10;
    roundRect(ctx, 10, 10, 492, 236, 32); ctx.stroke();
    ctx.fillStyle = active ? '#fff36a' : '#bdefff';
    ctx.font = `900 30px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(active ? `造浪进行中 · 第 ${waveNumber} 道浪` : '下一场造浪', 256, 56);
    ctx.fillStyle = active ? '#ffffff' : '#ffdc3f';
    ctx.font = `900 128px ${FONT}`;
    ctx.fillText(active ? 'WAVE' : String(sec).padStart(2, '0'), 256, 150);
    // progress bar
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, 70, 222, 372, 12, 6); ctx.fill();
    ctx.fillStyle = active ? '#7df0ff' : '#ffdc3f';
    const frac = active ? Math.min(1, waveNumber / 5) : 1 - Math.min(1, (sec % 60) / 60);
    roundRect(ctx, 70, 222, Math.max(12, 372 * frac), 12, 6); ctx.fill();
    tex.needsUpdate = true;
  }
  return { canvas: c, texture: tex, draw };
}

export function makeCircularLogoTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(256, 256, 246, 0, 7); ctx.fill();
  ctx.strokeStyle = '#35c6ff'; ctx.lineWidth = 34;
  ctx.beginPath(); ctx.arc(256, 256, 222, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffdc3f'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(256, 256, 190, 0.15, Math.PI - 0.15); ctx.stroke();
  // sun
  ctx.fillStyle = '#ffcf3f';
  ctx.beginPath(); ctx.arc(256, 214, 64, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffb42e'; ctx.lineWidth = 14; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(a) * 82, 214 + Math.sin(a) * 82);
    ctx.lineTo(256 + Math.cos(a) * 110, 214 + Math.sin(a) * 110);
    ctx.stroke();
  }
  // wave
  ctx.fillStyle = '#35c6ff';
  ctx.beginPath();
  ctx.moveTo(92, 320);
  ctx.bezierCurveTo(160, 238, 222, 350, 286, 292);
  ctx.bezierCurveTo(342, 240, 388, 310, 422, 280);
  ctx.lineTo(422, 386);
  ctx.lineTo(92, 386);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8fe7ff';
  ctx.beginPath();
  ctx.moveTo(120, 342);
  ctx.bezierCurveTo(180, 296, 250, 370, 326, 320);
  ctx.lineTo(400, 360); ctx.lineTo(124, 384); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 16; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(110, 318);
  ctx.bezierCurveTo(170, 250, 222, 346, 286, 292);
  ctx.bezierCurveTo(342, 242, 388, 306, 420, 280);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function addSignPlane(scene, texture, { x, y, z, w, h, rotY = 0, rotX = 0, doubleSided = false, renderOrder = 4 }) {
  const geo = new THREE.PlaneGeometry(w, h);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rotX, rotY, 0);
  mesh.renderOrder = renderOrder;
  scene.add(mesh);
  return mesh;
}