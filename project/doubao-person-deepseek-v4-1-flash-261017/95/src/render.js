// ───────────────────────── 相机、生态世界渲染与镜头跟随 ─────────────────────────
const V = {
  canvas: null, ctx: null, vw: 1600, vh: 900, dpr: 1,
  cam: { x: 1200, y: 675, zoom: 0.667 },
  camTarget: { x: 1200, y: 675, zoom: 0.667 },
  baseZoom: 0.667,
  freeMode: false,
  realTime: 0,
  mouse: { sx: 0, sy: 0, wx: 0, wy: 0, inside: false, down: false, dragging: false, moved: false, downSX: 0, downSY: 0, downCam: null },
  hoverId: null,
  sprites: null,
  flakes: null,
  lastFollowId: null
};

function makeSprite(size, draw) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  return c;
}

function buildSprites() {
  const glow = makeSprite(64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(196,250,128,0.55)');
    gr.addColorStop(0.4, 'rgba(163,230,53,0.20)');
    gr.addColorStop(1, 'rgba(120,200,60,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const orb = makeSprite(48, (g, s) => {
    const gr = g.createRadialGradient(s * 0.40, s * 0.38, 1, s / 2, s / 2, s * 0.46);
    gr.addColorStop(0, 'rgba(252,255,224,1)');
    gr.addColorStop(0.28, 'rgba(217,249,157,1)');
    gr.addColorStop(0.62, 'rgba(132,204,62,1)');
    gr.addColorStop(0.86, 'rgba(63,120,32,0.9)');
    gr.addColorStop(1, 'rgba(40,84,26,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(s / 2, s / 2, s * 0.46, 0, TAU); g.fill();
  });
  V.sprites = { glow, orb };
}

function buildFlakes() {
  const fl = [];
  const rng = mulberry32(77123);
  for (let i = 0; i < 110; i++) {
    fl.push({ x: rng(), y: rng(), spd: 0.05 + rng() * 0.1, size: 1.1 + rng() * 2.2, phase: rng() * TAU, drift: 0.4 + rng() * 1.2 });
  }
  V.flakes = fl;
}

function resizeView(keepCamera) {
  V.vw = window.innerWidth;
  V.vh = window.innerHeight;
  V.dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cvs = V.canvas;
  cvs.width = Math.round(V.vw * V.dpr);
  cvs.height = Math.round(V.vh * V.dpr);
  if (!S.world) return;
  V.baseZoom = Math.max(V.vw / S.W, V.vh / S.H);
  if (!keepCamera) {
    V.camTarget = { x: S.W / 2, y: S.H / 2, zoom: V.baseZoom };
    V.cam = { x: S.W / 2, y: S.H / 2, zoom: V.baseZoom };
    V.freeMode = false;
  }
}

function snapCameraToWorld() {
  V.baseZoom = Math.max(V.vw / S.W, V.vh / S.H);
  V.cam = { x: S.W / 2, y: S.H / 2, zoom: V.baseZoom };
  V.camTarget = { x: S.W / 2, y: S.H / 2, zoom: V.baseZoom };
  V.freeMode = false;
  V.mouse.dragging = false;
}

function screenToWorld(sx, sy) {
  return { x: V.cam.x + (sx - V.vw / 2) / V.cam.zoom, y: V.cam.y + (sy - V.vh / 2) / V.cam.zoom };
}
function worldToScreen(wx, wy) {
  return { x: (wx - V.cam.x) * V.cam.zoom + V.vw / 2, y: (wy - V.cam.y) * V.cam.zoom + V.vh / 2 };
}

function clampCameraTarget(t) {
  const halfW = V.vw / (2 * t.zoom), halfH = V.vh / (2 * t.zoom);
  if (S.W <= halfW * 2) t.x = S.W / 2; else t.x = clamp(t.x, halfW, S.W - halfW);
  if (S.H <= halfH * 2) t.y = S.H / 2; else t.y = clamp(t.y, halfH, S.H - halfH);
}

function updateCamera(dtReal) {
  const sel = getSelected();
  if (sel) {
    const lead = 10;
    V.camTarget.x = sel.x + Math.cos(sel.angle) * lead;
    V.camTarget.y = sel.y + Math.sin(sel.angle) * lead;
    V.camTarget.zoom = V.baseZoom * UI.followZoomMul;
    V.freeMode = false;
  } else {
    V.freeMode = true;
    V.camTarget.zoom = clamp(V.camTarget.zoom, V.baseZoom, V.baseZoom * 4);
  }
  clampCameraTarget(V.camTarget);
  const k = 1 - Math.exp(-dtReal * (sel ? 6.5 : 4.2));
  V.cam.x += (V.camTarget.x - V.cam.x) * k;
  V.cam.y += (V.camTarget.y - V.cam.y) * k;
  V.cam.zoom += (V.camTarget.zoom - V.cam.zoom) * (1 - Math.exp(-dtReal * (sel ? 5.2 : 4.5)));
}

function getSelected() {
  if (UI.selectedId == null) return null;
  for (let i = 0; i < S.creatures.length; i++) {
    const c = S.creatures[i];
    if (c.id === UI.selectedId && c.alive) return c;
  }
  return null;
}

// ───────── 主渲染 ─────────
function renderFrame(dtReal) {
  if (!S.world) return;
  V.realTime += dtReal;
  const ctx = V.ctx, vw = V.vw, vh = V.vh;
  ctx.setTransform(V.dpr, 0, 0, V.dpr, 0, 0);
  ctx.clearRect(0, 0, vw, vh);
  ctx.fillStyle = '#06110f';
  ctx.fillRect(0, 0, vw, vh);

  const cam = V.cam;
  const zoom = cam.zoom;
  const halfW = vw / (2 * zoom), halfH = vh / (2 * zoom);
  const vx0 = cam.x - halfW, vy0 = cam.y - halfH, vx1 = cam.x + halfW, vy1 = cam.y + halfH;

  ctx.save();
  ctx.translate(vw / 2, vh / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-cam.x, -cam.y);

  // 地形
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(S.world.terrain, 0, 0, S.W, S.H);

  // 湖水波光
  drawWaterShimmer(ctx, S.world, vx0, vy0, vx1, vy1, V.realTime);

  // 腐殖养分光晕
  for (const b of S.blooms) {
    const k = 1 - b.t / b.dur;
    const pulse = 0.72 + 0.28 * Math.sin(V.realTime * 3 + b.x * 0.1);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, b.r * (1.15 - 0.15 * k));
    g.addColorStop(0, `hsla(${b.hue}, 80%, 62%, ${0.22 * k * pulse})`);
    g.addColorStop(0.55, `hsla(${b.hue}, 70%, 50%, ${0.08 * k})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.1, 0, TAU); ctx.fill();
    ctx.restore();
  }

  // 局部寒潮领域
  for (const z of S.coldZones) drawColdZone(ctx, z);

  // 植物
  drawPlants(ctx, vx0, vy0, vx1, vy1);

  // 岩石
  for (const rk of S.rocks) {
    if (rk.x + rk.r < vx0 || rk.x - rk.r > vx1 || rk.y + rk.r < vy0 || rk.y - rk.r > vy1) continue;
    drawRock(ctx, rk);
  }

  // 粒子（地面层）
  drawParticles(ctx, false);

  // 选中个体：视野射线扇区（先画在生物下层）
  const sel = getSelected();
  if (sel) drawSelectedRays(ctx, sel, V.realTime);

  // 生物
  const t = S.simTime;
  for (let i = 0; i < S.creatures.length; i++) {
    const c = S.creatures[i];
    if (!c.alive) continue;
    const m = c.r * 4 + 24;
    if (c.x < vx0 - m || c.x > vx1 + m || c.y < vy0 - m || c.y > vy1 + m) continue;
    drawCreature(ctx, c, t);
  }

  // 粒子（高空层：雨滴、雪、火花）
  drawParticles(ctx, true);

  // 选中目标连线与瞄准框
  if (sel) drawSelectedTarget(ctx, sel, V.realTime);

  // 悬浮数字
  for (const f of S.floaters) {
    const a = clamp01(f.life / f.maxLife);
    ctx.globalAlpha = a;
    ctx.font = `700 ${12 / zoom}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(3,16,12,0.8)';
    ctx.lineWidth = 3 / zoom;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  ctx.restore();

  // ───── 屏幕空间叠加层 ─────
  const si = seasonInfo(S.simTime, S.iceStrength);
  drawSeasonGrade(ctx, si, vw, vh);
  drawSnowfall(ctx, si, dtReal, vw, vh);
  drawBrushPreview(ctx);
  if (sel) drawSelectedScreenUI(ctx, sel, zoom, vw, vh);
}

function drawWaterShimmer(ctx, world, vx0, vy0, vx1, vy1, t) {
  for (const lake of world.lakes) {
    if (lake.cx + lake.rx * 2 < vx0 || lake.cx - lake.rx * 2 > vx1 || lake.cy + lake.ry * 2 < vy0 || lake.cy - lake.ry * 2 > vy1) continue;
    ctx.save();
    ctx.beginPath();
    for (const e of lake.ellipses) { ctx.moveTo(e.cx + e.rx, e.cy); ctx.ellipse(e.cx, e.cy, e.rx, e.ry, 0, 0, TAU); }
    ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) {
      const yy = lake.cy - lake.ry * 0.35 + k * lake.ry * 0.42 + Math.sin(t * 0.6 + k * 1.7) * 10;
      const shift = ((t * (9 + k * 4) + k * 130) % (lake.rx * 2.6)) - lake.rx * 1.3;
      const x0 = lake.cx + shift, w = 110 + k * 30;
      const g = ctx.createLinearGradient(x0 - w / 2, 0, x0 + w / 2, 0);
      g.addColorStop(0, 'rgba(190,240,230,0)');
      g.addColorStop(0.5, `rgba(190,240,230,${0.10 - k * 0.02})`);
      g.addColorStop(1, 'rgba(190,240,230,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x0 - w / 2, yy);
      ctx.quadraticCurveTo(x0, yy - 5 + Math.sin(t * 1.4 + k) * 3, x0 + w / 2, yy);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawColdZone(ctx, z) {
  const edge = Math.min(1, z.t / 0.22) * Math.min(1, (z.dur - z.t) / 0.45);
  if (edge <= 0) return;
  const { x, y, r } = z;
  ctx.save();
  ctx.globalAlpha = edge;
  // 冷凝光晕
  const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
  g.addColorStop(0, 'rgba(150,215,255,0.26)');
  g.addColorStop(0.55, 'rgba(110,185,255,0.14)');
  g.addColorStop(0.88, 'rgba(140,205,255,0.10)');
  g.addColorStop(1, 'rgba(140,205,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  // 冰晶环
  ctx.strokeStyle = 'rgba(190,232,255,0.75)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 9]);
  ctx.lineDashOffset = -V.realTime * 26;
  ctx.beginPath(); ctx.arc(x, y, r * 0.97, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  // 六角冰晶
  ctx.strokeStyle = 'rgba(210,240,255,0.55)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const a = V.realTime * 0.35 + i * Math.PI / 3;
    const r1 = r * 0.52, r2 = r * 0.66;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1);
    ctx.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
    ctx.moveTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
    ctx.lineTo(x + Math.cos(a + 0.35) * (r2 - 10), y + Math.sin(a + 0.35) * (r2 - 10));
    ctx.moveTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2);
    ctx.lineTo(x + Math.cos(a - 0.35) * (r2 - 10), y + Math.sin(a - 0.35) * (r2 - 10));
    ctx.stroke();
  }
  ctx.restore();
}

function drawPlants(ctx, vx0, vy0, vx1, vy1) {
  const sp = V.sprites;
  const t = V.realTime;
  const plants = S.plants;
  for (let i = 0; i < plants.length; i++) {
    const p = plants[i];
    if (!p.alive) continue;
    if (p.x < vx0 - 30 || p.x > vx1 + 30 || p.y < vy0 - 30 || p.y > vy1 + 30) continue;
    const g = p.grow;
    const r = p.r * (0.35 + 0.65 * g) * (1 + 0.05 * Math.sin(t * 1.9 + p.phase));
    // 微光
    const glowS = r * 7.2;
    ctx.globalAlpha = 0.72 * g;
    ctx.drawImage(sp.glow, p.x - glowS / 2, p.y - glowS / 2, glowS, glowS);
    // 能量球本体
    const orbS = r * 3.4;
    ctx.globalAlpha = Math.min(1, g * 1.25);
    ctx.drawImage(sp.orb, p.x - orbS / 2, p.y - orbS / 2, orbS, orbS);
  }
  ctx.globalAlpha = 1;
}

function drawRock(ctx, rk) {
  ctx.save();
  ctx.translate(rk.x, rk.y);
  // 阴影
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.ellipse(5, 7, rk.r * 1.05, rk.r * 0.78, 0, 0, TAU); ctx.fill();
  ctx.rotate(rk.rot * 0.15);
  // 多边形岩体
  const g = ctx.createLinearGradient(-rk.r, -rk.r, rk.r, rk.r);
  g.addColorStop(0, '#7d8b90');
  g.addColorStop(0.45, '#56646b');
  g.addColorStop(1, '#2c353c');
  ctx.fillStyle = g;
  ctx.beginPath();
  const v = rk.verts;
  ctx.moveTo(v[0].x, v[0].y);
  for (let i = 1; i < v.length; i++) ctx.lineTo(v[i].x, v[i].y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(15,22,26,0.75)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // 顶部受光面
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(v[0].x, v[0].y);
  for (let i = 1; i < v.length; i++) ctx.lineTo(v[i].x, v[i].y);
  ctx.closePath(); ctx.clip();
  ctx.fillStyle = 'rgba(200,220,225,0.16)';
  ctx.beginPath(); ctx.ellipse(-rk.r * 0.25, -rk.r * 0.35, rk.r * 0.7, rk.r * 0.45, -0.4, 0, TAU); ctx.fill();
  // 苔藓
  ctx.fillStyle = `rgba(96,142,78,${0.35 + rk.moss * 0.3})`;
  ctx.beginPath(); ctx.ellipse(-rk.r * 0.1, -rk.r * 0.52, rk.r * 0.5, rk.r * 0.2, -0.2, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(rk.r * 0.34, -rk.r * 0.2, rk.r * 0.22, rk.r * 0.13, 0.3, 0, TAU); ctx.fill();
  ctx.restore();
  // 裂纹
  ctx.strokeStyle = 'rgba(18,24,28,0.5)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-rk.r * 0.25, rk.r * 0.1); ctx.lineTo(rk.r * 0.05, rk.r * 0.32); ctx.lineTo(rk.r * 0.28, rk.r * 0.26);
  ctx.stroke();
  ctx.restore();
}

function drawParticles(ctx, upper) {
  const ps = S.particles;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    const k = clamp01(p.life / p.maxLife);
    if (p.type === 'ring') {
      if (upper) continue;
      const rr = p.r0 + (p.rMax - p.r0) * (1 - k * k);
      ctx.globalAlpha = k * 0.9;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.lw * (0.4 + 0.6 * k);
      ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, TAU); ctx.stroke();
    } else if (p.type === 'spark') {
      if (upper) continue;
      ctx.globalAlpha = k;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * k), 0, TAU); ctx.fill();
    } else if (p.type === 'rain') {
      if (!upper) continue;
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x, p.y + 22);
      ctx.stroke();
    } else if (p.type === 'snow') {
      if (!upper) continue;
      ctx.globalAlpha = k * 0.9;
      ctx.fillStyle = '#e8f6ff';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

// ───────── 生物绘制（每个个体按基因呈现独有外形） ─────────
function drawCreature(ctx, c, t) {
  const r = c.r, sp = c.species, hue = c.genes.hue, isCarn = sp.key === 'carn';
  const speedFrac = clamp01(c.speed / Math.max(1, c.maxSpeed));
  const L = r * (isCarn ? 2.78 : 2.42);
  const Wd = r * (isCarn ? 1.16 : 1.42);
  const wig = Math.sin(t * (5.5 + speedFrac * 8) + c.swimPhase) * (0.25 + 0.6 * speedFrac);

  ctx.save();
  ctx.translate(c.x, c.y);

  // 投影
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath(); ctx.ellipse(2.5, 4.5, L * 0.44, Wd * 0.56, c.angle, 0, TAU); ctx.fill();

  // 水下微光（家族色）
  ctx.globalCompositeOperation = 'lighter';
  const auraR = r * (2.6 + 0.5 * Math.sin(t * 2.4 + c.wobble));
  const ag = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, auraR);
  ag.addColorStop(0, hsla(hue, 85, 60, 0.15 + 0.08 * speedFrac));
  ag.addColorStop(1, hsla(hue, 80, 50, 0));
  ctx.fillStyle = ag;
  ctx.beginPath(); ctx.arc(0, 0, auraR, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  ctx.rotate(c.angle);

  // 尾鳍（随速度摆动）
  const tipX = -L * 0.56 - r * 0.95;
  const ty = wig * r * 1.05;
  ctx.fillStyle = hsla(hue, isCarn ? 76 : 66, isCarn ? 52 : 54, 0.78);
  ctx.beginPath();
  if (isCarn) {
    ctx.moveTo(-L * 0.38, -r * 0.14);
    ctx.quadraticCurveTo(-L * 0.62, ty * 0.5 - r * 0.3, tipX, ty - r * 0.78);
    ctx.lineTo(tipX + r * 0.55, ty - r * 0.12);
    ctx.lineTo(tipX + r * 0.05, ty);
    ctx.lineTo(tipX + r * 0.55, ty + r * 0.12);
    ctx.lineTo(tipX, ty + r * 0.78);
    ctx.quadraticCurveTo(-L * 0.62, ty * 0.5 + r * 0.3, -L * 0.38, r * 0.14);
  } else {
    ctx.moveTo(-L * 0.36, -r * 0.24);
    ctx.quadraticCurveTo(-L * 0.58, ty * 0.5 - r * 0.5, tipX, ty - r * 0.62);
    ctx.quadraticCurveTo(tipX + r * 0.35, ty, tipX, ty + r * 0.62);
    ctx.quadraticCurveTo(-L * 0.58, ty * 0.5 + r * 0.5, -L * 0.36, r * 0.24);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = hsla(hue - 10, 60, 26, 0.45);
  ctx.lineWidth = Math.max(0.7, r * 0.08);
  ctx.stroke();

  // 背鳍 / 背刺
  ctx.fillStyle = hsla(hue + (isCarn ? -6 : 14), 74, 48, 0.86);
  if (isCarn) {
    for (let k = 0; k < 3; k++) {
      const bx = -L * 0.22 + k * r * 0.56;
      const h = r * (0.52 - k * 0.07);
      ctx.beginPath();
      ctx.moveTo(bx - r * 0.2, -Wd * 0.44);
      ctx.lineTo(bx + r * 0.08, -Wd * 0.44 - h);
      ctx.lineTo(bx + r * 0.26, -Wd * 0.38);
      ctx.closePath(); ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.moveTo(-L * 0.14, -Wd * 0.46);
    ctx.quadraticCurveTo(-L * 0.04, -Wd * 0.46 - r * 0.62, L * 0.12, -Wd * 0.44);
    ctx.closePath(); ctx.fill();
  }

  // 胸鳍（划水）
  const finA = Math.sin(t * 7 + c.swimPhase) * 0.45;
  for (const sgn of [-1, 1]) {
    ctx.save();
    ctx.translate(-L * 0.08, sgn * Wd * 0.46);
    ctx.rotate(sgn * (0.4 + finA * 0.5));
    ctx.fillStyle = hsla(hue + 18, 72, 60, 0.62);
    ctx.beginPath();
    if (isCarn) {
      ctx.moveTo(0, 0); ctx.lineTo(-r * 1.15, sgn * r * 0.42); ctx.lineTo(r * 0.35, sgn * r * 0.18);
    } else {
      ctx.ellipse(0, 0, r * 0.72, r * 0.3, 0, 0, TAU);
    }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // 视野触须（长度随视野基因变化）
  const antLen = r * (0.95 + 1.55 * (c.genes.sense - 0.62) / 1.03);
  ctx.strokeStyle = hsla(hue + 22, 88, 72, 0.62);
  ctx.lineWidth = Math.max(0.9, r * 0.09);
  ctx.lineCap = 'round';
  for (const sgn of [-1, 1]) {
    const sway = Math.sin(t * 3.2 + c.swimPhase + sgn) * r * 0.16;
    const ex = L * 0.5 + antLen, ey = sgn * (r * 0.42 + antLen * 0.34) + sway;
    ctx.beginPath();
    ctx.moveTo(L * 0.36, sgn * r * 0.3);
    ctx.quadraticCurveTo(L * 0.55 + antLen * 0.5, sgn * r * 0.45 + sway * 0.5, ex, ey);
    ctx.stroke();
    ctx.fillStyle = hsla(hue + 30, 95, 78, 0.95);
    ctx.beginPath(); ctx.arc(ex, ey, Math.max(0.9, r * 0.12), 0, TAU); ctx.fill();
  }

  // 躯干
  const bodyPath = new Path2D();
  if (isCarn) {
    bodyPath.moveTo(L * 0.58, 0);
    bodyPath.quadraticCurveTo(L * 0.34, -Wd * 0.56, -L * 0.04, -Wd * 0.55);
    bodyPath.quadraticCurveTo(-L * 0.34, -Wd * 0.46, -L * 0.46, -Wd * 0.12);
    bodyPath.lineTo(-L * 0.46, Wd * 0.12);
    bodyPath.quadraticCurveTo(-L * 0.34, Wd * 0.46, -L * 0.04, Wd * 0.55);
    bodyPath.quadraticCurveTo(L * 0.34, Wd * 0.56, L * 0.58, 0);
  } else {
    bodyPath.moveTo(L * 0.52, 0);
    bodyPath.bezierCurveTo(L * 0.44, -Wd * 0.64, L * 0.04, -Wd * 0.64, -L * 0.3, -Wd * 0.42);
    bodyPath.quadraticCurveTo(-L * 0.48, -Wd * 0.2, -L * 0.42, 0);
    bodyPath.quadraticCurveTo(-L * 0.48, Wd * 0.2, -L * 0.3, Wd * 0.42);
    bodyPath.bezierCurveTo(L * 0.04, Wd * 0.64, L * 0.44, Wd * 0.64, L * 0.52, 0);
  }
  bodyPath.closePath();
  const bg = ctx.createLinearGradient(L * 0.45, -Wd * 0.55, -L * 0.4, Wd * 0.5);
  if (isCarn) {
    bg.addColorStop(0, hsla(hue + 16, 90, 66));
    bg.addColorStop(0.45, hsla(hue, 80, 52));
    bg.addColorStop(1, hsla(hue - 12, 74, 31));
  } else {
    bg.addColorStop(0, hsla(hue + 14, 82, 68));
    bg.addColorStop(0.45, hsla(hue, 74, 52));
    bg.addColorStop(1, hsla(hue - 12, 66, 32));
  }
  ctx.fillStyle = bg;
  ctx.fill(bodyPath);
  // 描边
  ctx.strokeStyle = isCarn ? 'rgba(40,10,8,0.6)' : 'rgba(4,30,24,0.55)';
  ctx.lineWidth = Math.max(0.7, r * 0.09);
  ctx.stroke(bodyPath);

  // 背部高光与花纹
  ctx.save();
  ctx.clip(bodyPath);
  ctx.fillStyle = hsla(hue + 24, 96, 80, 0.22);
  ctx.beginPath(); ctx.ellipse(L * 0.06, -Wd * 0.3, L * 0.34, Wd * 0.2, -0.05, 0, TAU); ctx.fill();
  ctx.fillStyle = hsla(hue - 18, 62, 22, isCarn ? 0.42 : 0.3);
  const ps = c.patternSeed;
  if (isCarn) {
    for (let k = 0; k < 3; k++) {
      const px = -L * 0.22 + k * r * 0.44;
      ctx.beginPath();
      ctx.moveTo(px, -Wd * 0.5);
      ctx.lineTo(px + r * 0.22, 0);
      ctx.lineTo(px, Wd * 0.5);
      ctx.lineTo(px + r * 0.34, Wd * 0.5);
      ctx.lineTo(px + r * 0.56, 0);
      ctx.lineTo(px + r * 0.34, -Wd * 0.5);
      ctx.closePath(); ctx.fill();
    }
  } else {
    for (let k = 0; k < 3; k++) {
      const px = -L * 0.18 + k * r * 0.42 + ((ps >> k) & 1) * 1.5;
      if ((ps >> (k + 2)) & 1) {
        ctx.beginPath(); ctx.ellipse(px, -Wd * 0.08 + k * r * 0.1, r * 0.2, r * 0.12, 0.4, 0, TAU); ctx.fill();
      } else {
        ctx.beginPath(); ctx.ellipse(px, 0, r * 0.14, Wd * 0.4, 0, 0, TAU); ctx.fill();
      }
    }
  }
  // 腹部亮带
  ctx.fillStyle = hsla(hue + 30, 90, 78, 0.16);
  ctx.beginPath(); ctx.ellipse(L * 0.16, Wd * 0.32, L * 0.26, Wd * 0.16, 0.06, 0, TAU); ctx.fill();
  // 受击闪红
  if (c.hitFlash > 0) {
    ctx.fillStyle = `rgba(255,96,80,${clamp01(c.hitFlash) * 0.55})`;
    ctx.fillRect(-L, -Wd, L * 2.4, Wd * 2.4);
  }
  ctx.restore();

  // 食肉者下颚与牙齿
  if (isCarn) {
    ctx.strokeStyle = 'rgba(40,8,8,0.7)';
    ctx.lineWidth = Math.max(0.8, r * 0.1);
    ctx.beginPath();
    ctx.moveTo(L * 0.56, 0);
    ctx.quadraticCurveTo(L * 0.42, Wd * 0.14, L * 0.24, Wd * 0.12);
    ctx.stroke();
    ctx.fillStyle = '#fff7ed';
    for (let k = 0; k < 2; k++) {
      const tx = L * 0.46 - k * r * 0.24;
      ctx.beginPath();
      ctx.moveTo(tx, Wd * 0.06 + k * r * 0.05);
      ctx.lineTo(tx - r * 0.1, Wd * 0.16 + k * r * 0.05);
      ctx.lineTo(tx - r * 0.2, Wd * 0.07 + k * r * 0.05);
      ctx.closePath(); ctx.fill();
    }
  } else {
    // 食草者小嘴
    ctx.strokeStyle = 'rgba(6,32,24,0.55)';
    ctx.lineWidth = Math.max(0.7, r * 0.08);
    ctx.beginPath();
    ctx.arc(L * 0.5, 0, r * 0.16, -0.8, 0.8);
    ctx.stroke();
  }

  // 眼睛（左右各一）
  for (const sgn of [-1, 1]) {
    const ex = L * (isCarn ? 0.27 : 0.25), ey = sgn * Wd * 0.22;
    ctx.fillStyle = isCarn ? 'rgba(255,238,170,0.95)' : 'rgba(232,255,248,0.95)';
    ctx.beginPath(); ctx.arc(ex, ey, r * (isCarn ? 0.21 : 0.19), 0, TAU); ctx.fill();
    ctx.fillStyle = isCarn ? '#7c2d12' : '#062019';
    ctx.beginPath(); ctx.ellipse(ex + r * 0.05, ey, r * (isCarn ? 0.07 : 0.1), r * (isCarn ? 0.16 : 0.1), 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(ex + r * 0.1, ey - r * 0.06, r * 0.05, 0, TAU); ctx.fill();
  }
  // 进食闪光
  if (c.eatFlash > 0) {
    ctx.globalAlpha = clamp01(c.eatFlash) * 0.75;
    ctx.strokeStyle = isCarn ? '#fdba74' : '#bef264';
    ctx.lineWidth = Math.max(1, r * 0.12);
    ctx.beginPath(); ctx.arc(L * 0.5, 0, r * (0.35 + (1 - c.eatFlash) * 0.75), 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // 新生光环
  if (c.birthFlash > 0) {
    ctx.globalAlpha = clamp01(c.birthFlash) * 0.8;
    ctx.strokeStyle = hsla(hue + 20, 92, 78, 0.9);
    ctx.lineWidth = Math.max(1, r * 0.1);
    ctx.beginPath(); ctx.arc(0, 0, r * (1.5 + (1 - c.birthFlash) * 2.2), 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

// ───────── 选中个体：探测射线、目标、标签 ─────────
function drawSelectedRays(ctx, c, rt) {
  const sp = c.species, n = sp.rays;
  ctx.save();
  ctx.translate(c.x, c.y);
  // 视野扇区
  ctx.fillStyle = 'rgba(120,235,220,0.05)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, c.senseRange, c.angle - sp.fanHalf, c.angle + sp.fanHalf);
  ctx.closePath();
  ctx.fill();

  const chanColor = ['rgba(190,245,130,', 'rgba(94,234,212,', 'rgba(255,120,135,', 'rgba(180,205,225,'];
  for (let r = 0; r < n; r++) {
    const ray = c.rays[r];
    const ex = ray.dx * ray.dist, ey = ray.dy * ray.dist;
    // 射线命中高亮色
    let hl = null, best = 0;
    for (let ch = 0; ch < 4; ch++) {
      const d = c.senseDet[r * 4 + ch];
      if (d && d.prox > best) { best = d.prox; hl = ch; }
    }
    const baseCol = hl != null ? chanColor[hl] + '0.72)' : 'rgba(170,238,255,0.40)';
    ctx.strokeStyle = 'rgba(130,230,250,0.13)';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = hl != null ? 1.7 : 1.15;
    ctx.setLineDash(hl != null ? [] : [5, 5]);
    ctx.lineDashOffset = -rt * 24;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.setLineDash([]);
    // 障碍命中端点
    if (ray.hitType) {
      ctx.fillStyle = ray.hitType === 'water' ? 'rgba(125,211,252,0.85)' : 'rgba(200,215,225,0.85)';
      ctx.beginPath(); ctx.arc(ex, ey, 2.6, 0, TAU); ctx.fill();
    }
    // 各通道感知到的实体：在实体处画彩色探测环
    for (let ch = 0; ch < 4; ch++) {
      const d = c.senseDet[r * 4 + ch];
      if (!d) continue;
      const px = d.x - c.x, py = d.y - c.y;
      const rr = 4.5 + 2.2 * Math.sin(rt * 5 + r + ch);
      ctx.strokeStyle = chanColor[ch] + '0.9)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU); ctx.stroke();
    }
  }
  // 射线原点环
  ctx.strokeStyle = 'rgba(180,245,240,0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(0, 0, c.r + 4, 0, TAU); ctx.stroke();
  ctx.restore();
}

function drawSelectedTarget(ctx, c, rt) {
  const isCarn = c.species.key === 'carn';
  const tgt = c.senseTarget;
  ctx.save();
  // 威胁连线（食草者感知到捕食者）
  if (c.senseThreat && c.senseThreatProx > 0.12) {
    const th = c.senseThreat;
    ctx.strokeStyle = 'rgba(255,110,125,0.5)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([6, 6]);
    ctx.lineDashOffset = -rt * 30;
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(th.x, th.y); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (tgt) {
    const col = isCarn ? '#ffd166' : '#bef264';
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -rt * 36;
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(tgt.x, tgt.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // 瞄准括角
    const rr = (tgt.kind === 'plant' ? 13 : 20) + 2 * Math.sin(rt * 5);
    ctx.save();
    ctx.translate(tgt.x, tgt.y);
    ctx.rotate(rt * 0.8);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(rr, rr * 0.45); ctx.lineTo(rr, rr); ctx.lineTo(rr * 0.45, rr);
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawSelectedScreenUI(ctx, sel, zoom, vw, vh) {
  const sx = (sel.x - V.cam.x) * zoom + vw / 2;
  const sy = (sel.y - V.cam.y) * zoom + vh / 2;
  const sr = Math.max(15, sel.r * zoom);
  const rt = V.realTime;
  // 选择环
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(rt * 0.8);
  ctx.strokeStyle = sel.species.key === 'carn' ? 'rgba(255,190,120,0.92)' : 'rgba(130,245,220,0.92)';
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 7]);
  ctx.beginPath(); ctx.arc(0, 0, sr + 8 + Math.sin(rt * 3) * 1.5, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  ctx.rotate(-rt * 0.8);
  // 四角追踪框
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1.6;
  const b = sr + 16;
  for (const sxn of [-1, 1]) for (const syn of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(sxn * b, syn * (b - 7)); ctx.lineTo(sxn * b, syn * b); ctx.lineTo(sxn * (b - 7), syn * b);
    ctx.stroke();
  }
  ctx.restore();

  // 名称标签
  const label = `${sel.id} · Gen ${sel.gen}`;
  ctx.save();
  ctx.font = '700 11.5px "Segoe UI", "Microsoft YaHei", sans-serif';
  const tw = ctx.measureText(label).width;
  const lw = tw + 18, lh = 21;
  const lx = clamp(sx - lw / 2, 6, vw - lw - 6);
  const ly = clamp(sy - sr - 22 - lh, 74, vh - lh - 6);
  ctx.fillStyle = 'rgba(5, 20, 17, 0.9)';
  ctx.strokeStyle = sel.species.key === 'carn' ? 'rgba(253,186,116,0.75)' : 'rgba(94,234,212,0.75)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, lx, ly, lw, lh, 7);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#effff8';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, lx + lw / 2, ly + lh / 2 + 0.5);
  ctx.beginPath();
  ctx.moveTo(sx - 5, ly + lh); ctx.lineTo(sx, ly + lh + 5); ctx.lineTo(sx + 5, ly + lh);
  ctx.fillStyle = 'rgba(5, 20, 17, 0.9)';
  ctx.fill();
  ctx.restore();

  // 目标文字标签
  const tgt = sel.senseTarget;
  if (tgt) {
    const col = sel.species.key === 'carn' ? '#ffd166' : '#bef264';
    const txt = sel.species.key === 'carn' ? `猎物 · ${tgt.id}` : '目标 · 植物';
    const tx = (tgt.x - V.cam.x) * zoom + vw / 2;
    const ty = (tgt.y - V.cam.y) * zoom + vh / 2 - (sel.species.key === 'carn' ? 30 : 20);
    ctx.save();
    ctx.font = '600 10.5px "Segoe UI", "Microsoft YaHei", sans-serif';
    const w2 = ctx.measureText(txt).width + 12;
    ctx.fillStyle = 'rgba(5, 18, 16, 0.82)';
    roundRect(ctx, tx - w2 / 2, ty - 9, w2, 18, 5);
    ctx.fill();
    ctx.fillStyle = col;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(txt, tx, ty + 0.5);
    ctx.restore();
  }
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

// ───────── 季节色调、霜冻、降雪、画笔预览 ─────────
function drawSeasonGrade(ctx, si, vw, vh) {
  const cols = [[126, 235, 160], [255, 224, 120], [255, 150, 72], [110, 175, 240]];
  const alphas = [0.04, 0.048, 0.085, 0.14];
  const i0 = si.idx, i1 = (si.idx + 1) % 4;
  const f = smoothstep(0.72, 1, si.frac);
  const r = lerp(cols[i0][0], cols[i1][0], f), g = lerp(cols[i0][1], cols[i1][1], f), b = lerp(cols[i0][2], cols[i1][2], f);
  const a = lerp(alphas[i0], alphas[i1], f);
  ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${a})`;
  ctx.fillRect(0, 0, vw, vh);

  // 冬季 / 寒潮霜冻边缘
  const winter = smoothstep(0.30, 0.10, si.tempBase);
  const frost = clamp01(winter * 0.9 + si.iceStrength * 0.75);
  if (frost > 0.01) {
    const cx = vw / 2, cy = vh * 0.46, R = Math.hypot(vw, vh) * 0.62;
    const gr = ctx.createRadialGradient(cx, cy, R * 0.38, cx, cy, R);
    gr.addColorStop(0, 'rgba(170,215,255,0)');
    gr.addColorStop(0.65, `rgba(170,215,255,${0.10 * frost})`);
    gr.addColorStop(1, `rgba(190,228,255,${0.34 * frost})`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, vw, vh);
  }
  if (si.iceStrength > 0.01) {
    ctx.fillStyle = `rgba(110,175,240,${0.12 * si.iceStrength})`;
    ctx.fillRect(0, 0, vw, vh);
  }
}

function drawSnowfall(ctx, si, dtReal, vw, vh) {
  const winter = smoothstep(0.30, 0.10, si.tempBase);
  let maxZone = 0;
  for (const z of S.coldZones) maxZone = Math.max(maxZone, Math.min(1, z.t / 0.25) * Math.min(1, (z.dur - z.t) / 0.5));
  const amount = clamp01(winter * 0.42 + si.iceStrength * 1.0 + maxZone * 0.4);
  const flakes = V.flakes;
  if (!flakes || amount < 0.02) return;
  const count = Math.floor(flakes.length * amount);
  ctx.save();
  ctx.fillStyle = '#eaf6ff';
  for (let i = 0; i < count; i++) {
    const f = flakes[i];
    f.y += f.spd * dtReal * (1 + si.iceStrength * 1.6);
    if (f.y > 1.02) f.y -= 1.04;
    const x = ((f.x + Math.sin(V.realTime * f.drift + f.phase) * 0.012) % 1 + 1) % 1;
    const y = f.y;
    ctx.globalAlpha = 0.25 + 0.55 * amount * (0.5 + 0.5 * Math.sin(f.phase + V.realTime));
    ctx.beginPath();
    ctx.arc(x * vw, y * vh, f.size * (0.7 + 0.5 * amount), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawBrushPreview(ctx) {
  const m = V.mouse;
  if (!m.inside || !S.world) return;
  const tool = UI.tool;
  if (tool === 'select') {
    // 悬停高亮
    if (V.hoverId) {
      const c = S.creatures.find((o) => o.id === V.hoverId && o.alive);
      if (c && c.id !== UI.selectedId) {
        const sc = worldToScreen(c.x, c.y);
        const rr = Math.max(12, c.r * V.cam.zoom * 2.2 + 6);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.arc(sc.x, sc.y, rr + Math.sin(V.realTime * 4) * 2, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }
    return;
  }
  const sc = worldToScreen(m.wx, m.wy);
  let R = 52, col = 'rgba(190,245,130,', fill = 'rgba(163,230,53,0.07)';
  if (tool === 'rock') {
    R = 30; col = 'rgba(200,215,225,';
    const bad = isWater(m.wx, m.wy) || S.rocks.length >= CFG.MAX_ROCKS;
    if (bad) { col = 'rgba(255,120,130,'; fill = 'rgba(255,100,110,0.08)'; }
    else fill = 'rgba(200,215,225,0.07)';
  } else if (tool === 'cold') {
    R = 150; col = 'rgba(150,215,255,'; fill = 'rgba(125,200,255,0.07)';
  }
  const pr = R * V.cam.zoom;
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath(); ctx.arc(sc.x, sc.y, pr, 0, TAU); ctx.fill();
  ctx.strokeStyle = col + '0.85)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 6]);
  ctx.lineDashOffset = -V.realTime * 20;
  ctx.beginPath(); ctx.arc(sc.x, sc.y, pr, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = col + '0.9)';
  ctx.beginPath();
  ctx.moveTo(sc.x - 6, sc.y); ctx.lineTo(sc.x + 6, sc.y);
  ctx.moveTo(sc.x, sc.y - 6); ctx.lineTo(sc.x, sc.y + 6);
  ctx.stroke();
  ctx.restore();
}

// 命中检测：屏幕坐标 → 生物
function creatureAtScreen(sx, sy) {
  let best = null, bestD = 1e9;
  for (let i = 0; i < S.creatures.length; i++) {
    const c = S.creatures[i];
    if (!c.alive) continue;
    const sc = worldToScreen(c.x, c.y);
    const d = Math.hypot(sc.x - sx, sc.y - sy);
    const hitR = Math.max(15, c.r * V.cam.zoom * 2.0 + 6);
    if (d < hitR && d < bestD) { bestD = d; best = c; }
  }
  return best;
}