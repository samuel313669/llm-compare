const woodCache = { key: '', canvas: null };

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function buildWoodTexture(w, h, inst) {
  const key = inst + ':' + w + 'x' + h;
  if (woodCache.key === key && woodCache.canvas) return woodCache.canvas;
  const c = document.createElement('canvas');
  c.width = Math.max(8, w);
  c.height = Math.max(8, h);
  const ctx = c.getContext('2d');
  const pal = inst === 'guqin'
    ? { a: '#3a2416', b: '#2a180f', c: '#4a2e1c', grain: 'rgba(18,10,6,0.28)' }
    : inst === 'pipa'
      ? { a: '#6a3a22', b: '#4a2616', c: '#7a4828', grain: 'rgba(40,18,8,0.26)' }
      : { a: '#6b2e1c', b: '#4a1e12', c: '#7d3a24', grain: 'rgba(28,10,6,0.30)' };
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, pal.a);
  g.addColorStop(0.45, pal.b);
  g.addColorStop(1, pal.c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    const wave = Math.sin(y * 0.085) * 7 + Math.sin(y * 0.021) * 14;
    ctx.strokeStyle = pal.grain;
    ctx.globalAlpha = 0.18 + hash2(y, 3) * 0.22;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 10) {
      ctx.lineTo(x, y + Math.sin((x + wave) * 0.03) * 1.6 + hash2(x, y) * 0.8);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const sheen = ctx.createLinearGradient(0, 0, 0, h);
  sheen.addColorStop(0, 'rgba(255, 214, 150, 0.16)');
  sheen.addColorStop(0.18, 'rgba(255, 214, 150, 0.04)');
  sheen.addColorStop(0.55, 'rgba(0,0,0,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 22; i++) {
    const x = hash2(i, 9) * w;
    const y = hash2(i, 4) * h;
    ctx.fillStyle = 'rgba(255, 210, 140, 0.05)';
    ctx.beginPath();
    ctx.ellipse(x, y, 36 + hash2(i, 1) * 54, 7 + hash2(i, 2) * 12, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  woodCache.key = key;
  woodCache.canvas = c;
  return c;
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function resizeStage() {
  const wrap = stageCanvas.parentElement;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.max(320, wrap.clientWidth);
  const H = Math.max(280, wrap.clientHeight);
  stageCanvas.width = Math.floor(W * dpr);
  stageCanvas.height = Math.floor(H * dpr);
  stageCanvas.style.width = W + 'px';
  stageCanvas.style.height = H + 'px';
  const wfH = Math.max(92, Math.min(148, H * 0.28));
  const bodyX = 16;
  const bodyY = wfH + 8;
  const bodyW = W - 32;
  const bodyH = H - bodyY - 12;
  state.geo = {
    W, H, dpr, wfTop: 0, wfBot: wfH,
    bodyX, bodyY, bodyW, bodyH,
    innerX: bodyX + 28, innerY: bodyY + 18,
    innerW: bodyW - 56, innerH: bodyH - 36
  };
}

function getActiveStringCount() {
  return INST_INFO[state.inst].strings;
}

function getStringY(strIdx) {
  const g = state.geo;
  const count = getActiveStringCount();
  if (state.inst === 'pipa') {
    const midY = g.innerY + g.innerH * 0.52;
    const neckHalf = Math.max(42, g.innerH * 0.26);
    return midY - neckHalf + (strIdx + 0.5) * ((neckHalf * 2) / 4);
  }
  const pad = 14;
  const span = g.innerH - pad * 2;
  return g.innerY + pad + (strIdx + 0.5) * (span / count);
}

function midiOfString(strIdx) {
  const fine = state.fineOffsets[state.inst][strIdx] || 0;
  if (state.inst === 'guzheng') {
    return (GUZHENG_TUNINGS[state.tuneKey].midis[strIdx] || 62) + fine / 100;
  }
  if (state.inst === 'guqin') {
    return (GUQIN_STRINGS[state.tuneKey][strIdx] || 50) + fine / 100;
  }
  return (PIPA_OPEN[strIdx] || 50) + (state.pipaFret[strIdx] || 0) + fine / 100;
}

function targetBridgeX(strIdx) {
  const midi = midiOfString(strIdx);
  const freq = midiToFreq(midi);
  const fMin = midiToFreq(36);
  const fMax = midiToFreq(88);
  const t = Math.max(0, Math.min(1, (freq - fMin) / (fMax - fMin)));
  const sCurve = Math.sin((strIdx / 20) * Math.PI * 2) * 0.028;
  // Low strings are longer: bridges sit toward the left. High strings sit toward the nut.
  return 0.18 + t * 0.46 + sCurve;
}

function getBridgeAbsX(strIdx) {
  const g = state.geo;
  if (state.inst === 'guzheng') {
    return g.innerX + (state.strings[strIdx].bridgeXCur || targetBridgeX(strIdx)) * g.innerW;
  }
  if (state.inst === 'guqin') return g.innerX + g.innerW * 0.12;
  return g.innerX + g.innerW * 0.18;
}

function getNutAbsX() {
  const g = state.geo;
  return g.innerX + g.innerW * 0.93;
}

function getWaterfallLaneX(strIdx) {
  if (state.inst === 'guzheng') return getBridgeAbsX(strIdx);
  const g = state.geo;
  const count = getActiveStringCount();
  return g.innerX + ((strIdx + 0.5) / count) * g.innerW;
}

function getPipaFretX(fret) {
  const g = state.geo;
  const x0 = g.innerX + g.innerW * 0.22;
  const x1 = g.innerX + g.innerW * 0.90;
  const t = fret / PIPA_FRETS;
  return x0 + (x1 - x0) * (1 - Math.pow(2, -t * 2));
}

function spawnParticles(x, y, n, hue) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 1.8,
      vy: -0.4 - Math.random() * 1.4,
      life: 1,
      hue: hue || 42,
      r: 1.2 + Math.random() * 2.2
    });
  }
}

function drawStudyBackdrop(ctx, g) {
  const sky = ctx.createLinearGradient(0, 0, 0, g.wfBot + 10);
  sky.addColorStop(0, '#1a110c');
  sky.addColorStop(0.55, '#2a1a11');
  sky.addColorStop(1, '#1b120c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, g.W, g.H);

  const lamp = ctx.createRadialGradient(g.W * 0.68, g.wfBot * 0.28, 10, g.W * 0.68, g.wfBot * 0.28, g.W * 0.46);
  lamp.addColorStop(0, 'rgba(242, 188, 104, 0.20)');
  lamp.addColorStop(0.5, 'rgba(176, 108, 46, 0.07)');
  lamp.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(0, 0, g.W, g.wfBot + 20);

  ctx.beginPath();
  ctx.moveTo(0, g.wfBot);
  for (let x = 0; x <= g.W; x += 22) {
    const t = x / g.W;
    const y = g.wfBot * 0.62 - Math.sin(t * 5.4 + 0.3) * 18 - Math.cos(t * 2.2) * 12;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(g.W, g.wfBot);
  ctx.closePath();
  ctx.fillStyle = 'rgba(78, 56, 38, 0.28)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, g.wfBot);
  for (let x = 0; x <= g.W; x += 18) {
    const t = x / g.W;
    const y = g.wfBot * 0.80 - Math.sin(t * 7.1 + 1.6) * 11;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(g.W, g.wfBot);
  ctx.closePath();
  ctx.fillStyle = 'rgba(48, 32, 22, 0.40)';
  ctx.fill();
}

function drawWaterfall(ctx, g, now) {
  const count = getActiveStringCount();
  for (let i = 0; i < count; i++) {
    const lx = getWaterfallLaneX(i);
    const isGreen = state.inst === 'guzheng' && GREEN_INDICES_GZ.has(i);
    const flash = state.strings[i].flash;
    ctx.beginPath();
    ctx.moveTo(lx, 8);
    ctx.lineTo(lx, g.wfBot + 2);
    ctx.strokeStyle = flash > 0.05
      ? `rgba(245, 211, 147, ${0.18 + flash * 0.5})`
      : (isGreen ? 'rgba(90, 164, 132, 0.24)' : 'rgba(217, 174, 98, 0.10)');
    ctx.lineWidth = flash > 0.05 ? 1.7 : 1;
    ctx.stroke();
    ctx.fillStyle = isGreen ? '#6db894' : 'rgba(223, 176, 98, 0.5)';
    ctx.beginPath();
    ctx.arc(lx, g.wfBot, flash > 0.05 ? 3.6 : 2.1, 0, Math.PI * 2);
    ctx.fill();
  }

  const bar = ctx.createLinearGradient(g.bodyX, 0, g.bodyX + g.bodyW, 0);
  bar.addColorStop(0, 'rgba(223, 176, 98, 0.04)');
  bar.addColorStop(0.2, 'rgba(245, 211, 147, 0.7)');
  bar.addColorStop(0.8, 'rgba(245, 211, 147, 0.7)');
  bar.addColorStop(1, 'rgba(223, 176, 98, 0.04)');
  ctx.strokeStyle = bar;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(g.bodyX, g.wfBot);
  ctx.lineTo(g.bodyX + g.bodyW, g.wfBot);
  ctx.stroke();

  const score = getCurrentScore();
  if (!score) return;
  const beatMs = 60000 / (score.bpm * state.tempo);
  const lookAhead = 4.2;
  const playBeat = state.playBeat;
  score.notes.forEach((n) => {
    const dt = n.b - playBeat;
    if (dt < -0.15 || dt > lookAhead) return;
    const strIdx = Math.max(0, Math.min(count - 1, n.s - 1));
    const lx = getWaterfallLaneX(strIdx);
    const y = g.wfBot - (dt / lookAhead) * (g.wfBot - 16);
    const h = Math.max(8, (n.d / lookAhead) * (g.wfBot - 16));
    const tech = TECH_META[n.t] || TECH_META.tuo;
    const near = state.practice && Math.abs(dt) < 0.18;
    ctx.fillStyle = near ? 'rgba(196, 69, 50, 0.92)' : 'rgba(243, 211, 154, 0.88)';
    roundRectPath(ctx, lx - 8, y - h, 16, Math.max(14, h), 4);
    ctx.fill();
    ctx.fillStyle = '#2a1a10';
    ctx.font = '11px "Songti SC", SimSun, serif';
    ctx.textAlign = 'center';
    ctx.fillText(tech.cn, lx, Math.max(14, y - 4));
  });
}

function drawCarvedEnds(ctx, g, inst) {
  const leftW = 26;
  const rightW = 30;
  ctx.fillStyle = inst === 'guqin' ? '#24160e' : '#3a1c12';
  ctx.fillRect(g.innerX, g.innerY, leftW, g.innerH);
  ctx.fillRect(g.innerX + g.innerW - rightW, g.innerY, rightW, g.innerH);
  ctx.strokeStyle = 'rgba(243, 211, 154, 0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(g.innerX + 4, g.innerY + 8, leftW - 8, g.innerH - 16);
  ctx.strokeRect(g.innerX + g.innerW - rightW + 4, g.innerY + 8, rightW - 8, g.innerH - 16);
  ctx.fillStyle = 'rgba(243, 211, 154, 0.18)';
  for (let i = 0; i < 5; i++) {
    const y = g.innerY + 22 + i * ((g.innerH - 44) / 4);
    ctx.beginPath();
    ctx.arc(g.innerX + leftW / 2, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(g.innerX + g.innerW - rightW / 2, y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStandingString(ctx, x0, x1, y, str, now) {
  const len = x1 - x0;
  const amp = str.amp;
  ctx.beginPath();
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = x0 + u * len;
    let disp = 0;
    if (amp > 0.01) {
      const p = str.pluckPos || 0.28;
      for (let n = 1; n <= 5; n++) {
        const harmW = Math.sin(n * Math.PI * p) / n;
        const decay = Math.exp(-str.age * (0.55 + n * 0.22));
        disp += harmW * Math.sin(n * Math.PI * u) * Math.sin(now * 0.012 * n + str.phase) * decay;
      }
      disp *= amp * 11;
    }
    if (i === 0) ctx.moveTo(x, y + disp);
    else ctx.lineTo(x, y + disp);
  }
  ctx.stroke();
}

function drawGuzhengBody(ctx, g, now) {
  roundRectPath(ctx, g.bodyX, g.bodyY, g.bodyW, g.bodyH, 10);
  ctx.fillStyle = '#2a140c';
  ctx.fill();
  const wood = buildWoodTexture(Math.floor(g.innerW), Math.floor(g.innerH), 'guzheng');
  ctx.save();
  roundRectPath(ctx, g.innerX, g.innerY, g.innerW, g.innerH, 6);
  ctx.clip();
  ctx.drawImage(wood, g.innerX, g.innerY, g.innerW, g.innerH);
  const sheen = ctx.createLinearGradient(g.innerX, g.innerY, g.innerX, g.innerY + g.innerH);
  sheen.addColorStop(0, 'rgba(255, 220, 160, 0.10)');
  sheen.addColorStop(0.5, 'rgba(0,0,0,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = sheen;
  ctx.fillRect(g.innerX, g.innerY, g.innerW, g.innerH);
  ctx.restore();
  drawCarvedEnds(ctx, g, 'guzheng');

  const nutX = getNutAbsX();
  ctx.fillStyle = '#d8c39a';
  ctx.fillRect(nutX - 3, g.innerY + 6, 6, g.innerH - 12);

  for (let i = 0; i < 21; i++) {
    const y = getStringY(i);
    const bx = getBridgeAbsX(i);
    const isGreen = GREEN_INDICES_GZ.has(i);
    const flash = state.strings[i].flash;
    const highlight = state.practiceTarget === i || flash > 0.08;
    ctx.strokeStyle = highlight ? '#ffe7b0' : (isGreen ? '#7dcea8' : '#f0dfc0');
    ctx.lineWidth = highlight ? 2.2 : (isGreen ? 1.85 : 1.25);
    ctx.shadowColor = flash > 0.05 ? 'rgba(243, 211, 154, 0.7)' : 'transparent';
    ctx.shadowBlur = flash > 0.05 ? 8 : 0;
    drawStandingString(ctx, g.innerX + 18, nutX, y, state.strings[i], now);
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#c4a06a';
    ctx.beginPath();
    ctx.moveTo(bx, y - 8);
    ctx.lineTo(bx + 7, y);
    ctx.lineTo(bx, y + 8);
    ctx.lineTo(bx - 7, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(80, 46, 22, 0.7)';
    ctx.stroke();

    const midi = midiOfString(i);
    const deg = degreeFromMidi(midi, GUZHENG_TUNINGS[state.tuneKey].tonicMidi);
    ctx.fillStyle = isGreen ? '#9fd4ba' : 'rgba(243, 226, 196, 0.82)';
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText((i + 1) + ' ' + deg.deg, g.innerX + 4, y + 3);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(243, 211, 154, 0.78)';
    ctx.fillText(midiToName(midi), g.innerX + g.innerW - 34, y + 3);
  }
}

function drawGuqinBody(ctx, g, now) {
  roundRectPath(ctx, g.bodyX + 40, g.bodyY + 8, g.bodyW - 80, g.bodyH - 16, 28);
  ctx.fillStyle = '#24160f';
  ctx.fill();
  const wood = buildWoodTexture(Math.floor(g.innerW), Math.floor(g.innerH), 'guqin');
  ctx.save();
  roundRectPath(ctx, g.innerX, g.innerY, g.innerW, g.innerH, 18);
  ctx.clip();
  ctx.drawImage(wood, g.innerX, g.innerY, g.innerW, g.innerH);
  ctx.restore();
  drawCarvedEnds(ctx, g, 'guqin');

  GUQIN_HUI.forEach((h) => {
    const x = g.innerX + g.innerW * (0.14 + h.frac * 0.74);
    ctx.fillStyle = 'rgba(232, 214, 176, 0.85)';
    ctx.beginPath();
    ctx.arc(x, g.innerY + 10, 3.1, 0, Math.PI * 2);
    ctx.fill();
  });

  for (let i = 0; i < 7; i++) {
    const y = getStringY(i);
    ctx.strokeStyle = state.strings[i].flash > 0.08 ? '#f6d48a' : '#d7c49a';
    ctx.lineWidth = 1.3 + (6 - i) * 0.12;
    drawStandingString(ctx, g.innerX + 20, g.innerX + g.innerW - 22, y, state.strings[i], now);
    ctx.fillStyle = 'rgba(243, 226, 196, 0.8)';
    ctx.font = '11px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(String(i + 1), g.innerX + 6, y + 3);
  }
}

function drawPipaBody(ctx, g, now) {
  const cx = g.bodyX + g.bodyW * 0.58;
  const cy = g.bodyY + g.bodyH * 0.55;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, g.bodyW * 0.28, g.bodyH * 0.42, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#3a2014';
  ctx.fill();
  ctx.clip();
  const wood = buildWoodTexture(Math.floor(g.innerW), Math.floor(g.innerH), 'pipa');
  ctx.drawImage(wood, g.innerX, g.innerY, g.innerW, g.innerH);
  ctx.restore();

  ctx.fillStyle = '#4a2a18';
  roundRectPath(ctx, g.innerX + 8, g.innerY + g.innerH * 0.28, g.innerW * 0.34, g.innerH * 0.44, 8);
  ctx.fill();

  for (let f = 0; f <= PIPA_FRETS; f++) {
    const x = getPipaFretX(f);
    ctx.strokeStyle = f <= 6 ? 'rgba(232, 214, 176, 0.55)' : 'rgba(196, 160, 110, 0.35)';
    ctx.lineWidth = f <= 6 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(x, getStringY(0) - 10);
    ctx.lineTo(x, getStringY(3) + 10);
    ctx.stroke();
  }

  for (let i = 0; i < 4; i++) {
    const y = getStringY(i);
    ctx.strokeStyle = state.strings[i].flash > 0.08 ? '#f6d48a' : '#e0d0aa';
    ctx.lineWidth = 1.4 + i * 0.25;
    drawStandingString(ctx, g.innerX + 16, g.innerX + g.innerW - 18, y, state.strings[i], now);
  }
}

function drawParticles(ctx, dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.02;
    p.life -= dt * 1.4;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    ctx.fillStyle = `hsla(${p.hue}, 80%, 68%, ${p.life})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    const r = state.ripples[i];
    r.rad += dt * 46;
    r.life -= dt * 1.1;
    if (r.life <= 0) {
      state.ripples.splice(i, 1);
      continue;
    }
    ctx.strokeStyle = `rgba(243, 211, 154, ${r.life * 0.55})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.rad, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function renderStage(now) {
  const ctx = stageCanvas.getContext('2d');
  const g = state.geo;
  ctx.setTransform(g.dpr, 0, 0, g.dpr, 0, 0);
  drawStudyBackdrop(ctx, g);
  drawWaterfall(ctx, g, now);
  if (state.inst === 'guzheng') drawGuzhengBody(ctx, g, now);
  else if (state.inst === 'guqin') drawGuqinBody(ctx, g, now);
  else drawPipaBody(ctx, g, now);
  drawParticles(ctx, 1 / 60);

  const osc = document.getElementById('oscCanvas');
  const octx = osc.getContext('2d');
  const data = new Float32Array(128);
  audioEngine.getOscData(data);
  octx.fillStyle = '#0d0907';
  octx.fillRect(0, 0, osc.width, osc.height);
  octx.strokeStyle = '#e0b56a';
  octx.beginPath();
  for (let i = 0; i < data.length; i++) {
    const x = (i / (data.length - 1)) * osc.width;
    const y = osc.height * 0.5 - data[i] * osc.height * 0.42;
    if (i === 0) octx.moveTo(x, y);
    else octx.lineTo(x, y);
  }
  octx.stroke();
}

function canvasPoint(ev) {
  const rect = stageCanvas.getBoundingClientRect();
  return { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
}

function hitString(pt) {
  const count = getActiveStringCount();
  let best = 0;
  let bestD = 1e9;
  for (let i = 0; i < count; i++) {
    const d = Math.abs(pt.y - getStringY(i));
    if (d < bestD) { bestD = d; best = i; }
  }
  const thresh = state.inst === 'pipa' ? 16 : 11;
  if (bestD > thresh) return null;
  return best;
}

function pluckPosFromX(strIdx, x) {
  const bx = getBridgeAbsX(strIdx);
  const nx = getNutAbsX();
  const t = (x - bx) / Math.max(1, nx - bx);
  return Math.max(0.08, Math.min(0.48, 0.10 + t * 0.36));
}

function brightnessLabel(pos) {
  if (pos < 0.18) return '近柱 · 亮脆';
  if (pos > 0.36) return '居中 · 圆润';
  return '中前 · 清越';
}

function onPointerDown(ev) {
  stageCanvas.setPointerCapture(ev.pointerId);
  const pt = canvasPoint(ev);
  const strIdx = hitString(pt);
  state.pointer = { down: true, lastStr: strIdx, bend: false, x: pt.x, y: pt.y };
  if (strIdx == null) return;
  audioEngine.ensureAudio();
  hideUnlockBanner();
  const bx = getBridgeAbsX(strIdx);
  if (state.inst !== 'pipa' && pt.x < bx - 4) {
    state.pointer.bend = true;
    state.bendStr = strIdx;
    applyBendFromPointer(strIdx, pt);
    return;
  }
  let harmonic = 1;
  if (state.inst === 'guqin') {
    const g = state.geo;
    for (const h of GUQIN_HUI) {
      const hx = g.innerX + g.innerW * (0.14 + h.frac * 0.74);
      if (Math.abs(pt.x - hx) < 8) { harmonic = h.harm; break; }
    }
  }
  if (state.inst === 'pipa') {
    let fret = 0;
    let best = 1e9;
    for (let f = 0; f <= PIPA_FRETS; f++) {
      const d = Math.abs(pt.x - getPipaFretX(f));
      if (d < best) { best = d; fret = f; }
    }
    state.pipaFret[strIdx] = fret;
  }
  const pos = pluckPosFromX(strIdx, pt.x);
  const tech = state.lunzhi || state.shiftDown
    ? (state.inst === 'pipa' ? 'lun' : 'yao')
    : (harmonic > 1 ? 'fan' : state.defaultTech);
  executePluck({ strIdx, vel: state.velocity, pos, tech, harmonicNum: harmonic, recordable: true });
  if (tech === 'lun' || tech === 'yao') startTremolo(strIdx, pos, tech);
}

function applyBendFromPointer(strIdx, pt) {
  const y0 = getStringY(strIdx);
  const dy = y0 - pt.y;
  const cents = Math.max(-80, Math.min(220, dy * 4.2));
  const vib = Math.abs(pt.x - state.pointer.x) > 2 || Math.abs(dy) > 6 ? 18 + Math.min(22, Math.abs(dy)) : 0;
  state.strings[strIdx].targetBendCents = cents;
  audioEngine.setStringBend(strIdx, cents, vib);
  document.getElementById('hudBend').textContent = (cents >= 0 ? '+' : '') + Math.round(cents) + '¢';
  if (state.recording) {
    recordBendSample(strIdx, cents, vib);
  }
}

function onPointerMove(ev) {
  if (!state.pointer.down) return;
  const pt = canvasPoint(ev);
  if (state.pointer.bend && state.bendStr != null) {
    applyBendFromPointer(state.bendStr, pt);
    state.pointer.x = pt.x;
    state.pointer.y = pt.y;
    return;
  }
  const strIdx = hitString(pt);
  if (strIdx != null && strIdx !== state.pointer.lastStr) {
    const pos = pluckPosFromX(strIdx, pt.x);
    executePluck({
      strIdx, vel: state.velocity * 0.92, pos, tech: 'gua', recordable: true
    });
    state.pointer.lastStr = strIdx;
  }
  state.pointer.x = pt.x;
  state.pointer.y = pt.y;
}

function onPointerUp() {
  if (state.bendStr != null) {
    const s = state.bendStr;
    state.strings[s].targetBendCents = 0;
    audioEngine.setStringBend(s, 0, 0);
    document.getElementById('hudBend').textContent = '0¢';
  }
  stopTremolo();
  state.pointer.down = false;
  state.pointer.bend = false;
  state.bendStr = null;
}

function bindStageEvents() {
  stageCanvas.addEventListener('pointerdown', onPointerDown);
  stageCanvas.addEventListener('pointermove', onPointerMove);
  stageCanvas.addEventListener('pointerup', onPointerUp);
  stageCanvas.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('resize', () => { resizeStage(); });
}
