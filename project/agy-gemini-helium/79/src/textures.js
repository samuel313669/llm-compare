// Procedural Canvas2D textures for park signage (unified rounded white + sky blue + lemon yellow game-UI style)
// Zero external images or fonts required.

const FONT = '"Noto Sans CJK SC","PingFang SC","Microsoft YaHei",system-ui,sans-serif';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawRingLogo(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = '#31B2F4';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FAFDFE';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#31B2F4';
  ctx.beginPath();
  ctx.moveTo(cx - r, cy + r * 0.1);
  ctx.quadraticCurveTo(cx - r * 0.35, cy - r * 0.25, cx, cy + r * 0.12);
  ctx.quadraticCurveTo(cx + r * 0.35, cy + r * 0.45, cx + r, cy + r * 0.05);
  ctx.lineTo(cx + r, cy + r);
  ctx.lineTo(cx - r, cy + r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = r * 0.11;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.8, cy + r * 0.22);
  ctx.quadraticCurveTo(cx - r * 0.3, cy - r * 0.12, cx, cy + r * 0.2);
  ctx.quadraticCurveTo(cx + r * 0.35, cy + r * 0.48, cx + r * 0.8, cy + r * 0.14);
  ctx.stroke();
  ctx.restore();

  // Sun sparkle
  ctx.fillStyle = '#FFE14D';
  ctx.beginPath();
  ctx.arc(cx + r * 0.32, cy - r * 0.28, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function createGateSignCanvas() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#31B2F4';
  roundRect(ctx, 12, 12, 1000, 232, 46);
  ctx.fill();
  ctx.fillStyle = '#FAFDFE';
  roundRect(ctx, 26, 26, 972, 204, 36);
  ctx.fill();
  ctx.fillStyle = '#FFE14D';
  roundRect(ctx, 44, 186, 936, 22, 11);
  ctx.fill();

  drawRingLogo(ctx, 148, 120, 74);
  ctx.fillStyle = '#1477BE';
  ctx.font = `900 108px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('晴空水上乐园', 248, 116);
  return c;
}

export function createLogoCanvas() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  drawRingLogo(ctx, 256, 256, 238);
  return c;
}

export function createParkMapCanvas() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 640;
  const ctx = c.getContext('2d');

  // Outer card
  ctx.fillStyle = '#31B2F4';
  roundRect(ctx, 0, 0, 1024, 640, 34);
  ctx.fill();
  ctx.fillStyle = '#F3FAFF';
  roundRect(ctx, 18, 18, 988, 604, 24);
  ctx.fill();

  // Header
  ctx.fillStyle = '#31B2F4';
  roundRect(ctx, 40, 36, 944, 78, 22);
  ctx.fill();
  drawRingLogo(ctx, 90, 75, 28);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `900 40px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText('晴空水上乐园 · 园区导览图', 136, 77);
  ctx.fillStyle = '#FFE14D';
  roundRect(ctx, 814, 52, 146, 46, 23);
  ctx.fill();
  ctx.fillStyle = '#17446A';
  ctx.font = `900 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('MAP 01', 887, 76);

  // Sea background top
  ctx.fillStyle = '#9CE4FC';
  roundRect(ctx, 44, 134, 936, 462, 22);
  ctx.fill();
  ctx.fillStyle = '#B7EC9E';
  roundRect(ctx, 64, 166, 896, 412, 20);
  ctx.fill();

  // Lazy river loop
  ctx.strokeStyle = '#32B8F4';
  ctx.lineWidth = 28;
  roundRect(ctx, 142, 314, 740, 168, 56);
  ctx.stroke();

  // Zones
  const zones = [
    { x: 76,  y: 178, w: 256, h: 118, col: '#FF9AB8', id: 'A1', name: '极限滑道区' },
    { x: 356, y: 170, w: 312, h: 126, col: '#31B2F4', id: 'S1', name: '晴空塔与中央滑道' },
    { x: 692, y: 178, w: 256, h: 118, col: '#48DDB0', id: 'F1', name: '家庭滑道区' },
    { x: 172, y: 344, w: 184, h: 112, col: '#58D6F7', id: 'P1', name: '活动池 · 温泉' },
    { x: 382, y: 340, w: 260, h: 118, col: '#2DAEF2', id: 'W1', name: '超级造浪池与沙滩' },
    { x: 668, y: 344, w: 184, h: 112, col: '#79E3CC', id: 'C1', name: '冲浪 · 过山车' },
    { x: 76,  y: 500, w: 256, h: 70,  col: '#FFE14D', id: 'K1', name: '儿童戏水城堡' },
    { x: 356, y: 500, w: 312, h: 70,  col: '#FFFFFF', id: 'E1', name: '入口广场 · 服务楼' },
    { x: 692, y: 500, w: 256, h: 70,  col: '#FFAE52', id: 'D1', name: '美食街 · 露台' },
  ];

  for (const z of zones) {
    ctx.fillStyle = z.col;
    roundRect(ctx, z.x, z.y, z.w, z.h, 16);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, z.x + 12, z.y + 12, 54, 30, 10);
    ctx.fill();
    ctx.fillStyle = '#17446A';
    ctx.font = `900 18px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(z.id, z.x + 39, z.y + 28);

    ctx.fillStyle = z.col === '#FFFFFF' ? '#17446A' : (z.col === '#FFE14D' ? '#17446A' : '#FFFFFF');
    ctx.font = `900 22px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(z.name, z.x + z.w * 0.5, z.y + z.h * 0.62);
  }
  return c;
}

export function createShopSignCanvas(code, title, subtitle, bgHex, accentHex = '#FFE14D') {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 6, 6, 500, 148, 28);
  ctx.fill();
  ctx.fillStyle = bgHex;
  roundRect(ctx, 16, 16, 480, 128, 20);
  ctx.fill();

  ctx.fillStyle = accentHex;
  roundRect(ctx, 32, 34, 86, 92, 18);
  ctx.fill();
  ctx.fillStyle = '#17446A';
  ctx.font = `900 38px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 75, 82);

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.font = `900 50px ${FONT}`;
  ctx.fillText(title, 138, 66);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText(subtitle, 140, 114);
  return c;
}

export function createCountdownCanvas() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  return c;
}

export function updateCountdownCanvas(canvas, secsLeft, activeWave) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#113A5C';
  roundRect(ctx, 0, 0, 512, 256, 26);
  ctx.fill();
  ctx.strokeStyle = activeWave ? '#FFE14D' : '#58D3FF';
  ctx.lineWidth = 14;
  roundRect(ctx, 10, 10, 492, 236, 20);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (activeWave) {
    ctx.fillStyle = '#FFE14D';
    ctx.font = `900 68px ${FONT}`;
    ctx.fillText('造浪中!', 256, 106);
    ctx.fillStyle = '#6CF3FF';
    ctx.font = `800 36px ${FONT}`;
    ctx.fillText('WAVE TIME', 256, 184);
  } else {
    ctx.fillStyle = '#9CE4FF';
    ctx.font = `800 34px ${FONT}`;
    ctx.fillText('下次造浪倒计时', 256, 66);
    const s = Math.max(0, Math.ceil(secsLeft));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 108px monospace`;
    ctx.fillText(`${mm}:${ss}`, 256, 162);
  }
}

export function createRankBoardCanvas() {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 160;
  return c;
}

export function updateRankBoardCanvas(canvas, ranks, raceActive) {
  const ctx = canvas.getContext('2d');
  const laneCols = ['#FF8EB3', '#FF7A66', '#FFE14D', '#41DFB1', '#31B2F4', '#B49DF7'];
  ctx.fillStyle = '#123A5A';
  roundRect(ctx, 0, 0, 640, 160, 20);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 8;
  roundRect(ctx, 6, 6, 628, 148, 16);
  ctx.stroke();

  const w = 96;
  for (let i = 0; i < 6; i++) {
    const x = 22 + i * 100;
    ctx.fillStyle = laneCols[i];
    roundRect(ctx, x, 20, w, 120, 14);
    ctx.fill();
    ctx.fillStyle = i === 2 ? '#17446A' : '#FFFFFF';
    ctx.font = `900 58px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const r = ranks[i];
    ctx.fillText(raceActive && r > 0 ? String(r) : `${i + 1}`, x + w * 0.5, 84);
  }
}

// Helper to emit a double-sided or single-sided textured quad (pos3 + uv2 + normal3 = 8 floats/vert)
export function createSignBatch() {
  const items = [];
  return {
    items,
    add(cx, cy, cz, width, height, normalDir, canvas, opts = {}) {
      // normalDir: '+Z', '-Z', '+X', '-X', '+Y'
      const hw = width * 0.5;
      const hh = height * 0.5;
      let p0, p1, p2, p3, n;
      if (normalDir === '+Z') {
        n = [0, 0, 1];
        p0 = [cx - hw, cy - hh, cz]; p1 = [cx + hw, cy - hh, cz];
        p2 = [cx + hw, cy + hh, cz]; p3 = [cx - hw, cy + hh, cz];
      } else if (normalDir === '-Z') {
        n = [0, 0, -1];
        p0 = [cx + hw, cy - hh, cz]; p1 = [cx - hw, cy - hh, cz];
        p2 = [cx - hw, cy + hh, cz]; p3 = [cx + hw, cy + hh, cz];
      } else if (normalDir === '+X') {
        n = [1, 0, 0];
        p0 = [cx, cy - hh, cz + hw]; p1 = [cx, cy - hh, cz - hw];
        p2 = [cx, cy + hh, cz - hw]; p3 = [cx, cy + hh, cz + hw];
      } else if (normalDir === '-X') {
        n = [-1, 0, 0];
        p0 = [cx, cy - hh, cz - hw]; p1 = [cx, cy - hh, cz + hw];
        p2 = [cx, cy + hh, cz + hw]; p3 = [cx, cy + hh, cz - hw];
      } else {
        n = [0, 1, 0];
        p0 = [cx - hw, cy, cz + hh]; p1 = [cx + hw, cy, cz + hh];
        p2 = [cx + hw, cy, cz - hh]; p3 = [cx - hw, cy, cz - hh];
      }
      const verts = new Float32Array([
        ...p0, 0, 1, ...n,
        ...p1, 1, 1, ...n,
        ...p2, 1, 0, ...n,
        ...p0, 0, 1, ...n,
        ...p2, 1, 0, ...n,
        ...p3, 0, 0, ...n,
      ]);
      items.push({ verts, canvas, emissive: opts.emissive ?? 0, dynamicId: opts.dynamicId ?? null });
    },
  };
}
