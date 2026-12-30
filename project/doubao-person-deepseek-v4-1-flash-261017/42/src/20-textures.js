/* ============================================================
   20-textures.js — 程序化像素纹理（64×64，全部由确定性随机数生成）
   墙面：砖墙 / 石墙 / 苔石 / 铁墙 / 出口闸门(封印) / 出口闸门(开启)
   平面：石板地面 / 拱顶天花板
   ============================================================ */

function texBuilder(seed) {
  const data = new Uint32Array(TEX_SIZE * TEX_SIZE);
  const rnd = mulberry32(seed);
  const api = {
    data, rnd,
    range(a, b) { return a + (b - a) * rnd(); },
    int(a, b) { return (a + (b - a + 1) * rnd()) | 0; },
    /* 环绕写像素（用于无缝平铺） */
    wpx(x, y, r, g, b) {
      data[((y & 63) << 6) | (x & 63)] = packRGBA(r, g, b, 255);
    },
    px(x, y, r, g, b) {
      if (x < 0 || y < 0 || x >= 64 || y >= 64) return;
      data[(y << 6) | x] = packRGBA(r, g, b, 255);
    },
    get(x, y) {
      const c = data[((y & 63) << 6) | (x & 63)];
      return [cR(c), cG(c), cB(c)];
    },
    wadd(x, y, dr, dg, db) {
      const c = data[((y & 63) << 6) | (x & 63)];
      api.wpx(x, y, cR(c) + dr, cG(c) + dg, cB(c) + db);
    },
  };
  return api;
}

/* ---------- 1. 砖墙：错缝红砖 + 深色灰缝 + 高光/阴影倒角 ---------- */
function genBrick() {
  const T = texBuilder(0xB21C4);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const n = T.range(-5, 5);
      T.px(x, y, 42 + n, 33 + n, 30 + n);
    }
  }
  const bh = 8, bw = 16;
  for (let row = 0; row < 8; row++) {
    const y0 = row * bh;
    const off = (row & 1) ? 8 : 0;
    for (let col = -1; col < 4; col++) {
      const x0 = col * bw + off;
      const tone = T.rnd();
      let br, bg, bb;
      if (tone < 0.14) { br = T.range(84, 100); bg = T.range(40, 50); bb = T.range(34, 42); }
      else if (tone < 0.3) { br = T.range(150, 172); bg = T.range(80, 96); bb = T.range(58, 72); }
      else { br = T.range(118, 148); bg = T.range(52, 66); bb = T.range(38, 50); }
      for (let yy = 1; yy <= 6; yy++) {
        for (let xx = 1; xx <= 14; xx++) {
          let r = br + T.range(-7, 7), g = bg + T.range(-5, 5), b = bb + T.range(-4, 4);
          if (yy === 1) { r += 16; g += 12; b += 8; }
          if (yy === 6) { r -= 24; g -= 14; b -= 10; }
          if (xx === 1) { r += 8; g += 6; b += 4; }
          if (xx === 14) { r -= 12; g -= 8; b -= 6; }
          if (T.rnd() < 0.06) { r -= 26; g -= 20; b -= 16; }
          T.wpx(x0 + xx, y0 + yy, r, g, b);
        }
      }
      if (T.rnd() < 0.22) {
        const cx = T.int(1, 12);
        const cy = T.int(1, 5);
        for (let k = 0; k < 4; k++) T.wpx(x0 + cx + (k & 1), y0 + cy + (k >> 1), 36, 29, 27);
      }
    }
    for (let x = 0; x < 64; x++) {
      if (T.rnd() < 0.7) T.wadd(x, y0, -6, -5, -5);
    }
  }
  return T.data;
}

/* ---------- 2. 石墙：大块错缝条石 + 斜向明暗 + 裂纹与崩口 ---------- */
function genStone() {
  const T = texBuilder(0x5704E);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const n = T.range(-4, 4);
      T.px(x, y, 36 + n, 34 + n, 33 + n);
    }
  }
  const bw = 32, bh = 16;
  for (let row = 0; row < 4; row++) {
    const y0 = row * bh;
    const off = (row & 1) ? 16 : 0;
    for (let col = -1; col < 2; col++) {
      const x0 = col * bw + off;
      const base = T.range(108, 132);
      const tint = T.range(-4, 4);
      for (let yy = 1; yy <= 14; yy++) {
        for (let xx = 1; xx <= 30; xx++) {
          const grad = (1 - (xx / 31) * 0.5 - (yy / 15) * 0.5) * 26 - 8;
          const n = T.range(-6, 6);
          let r = base + grad + n + 4, g = base - 5 + grad + n + tint, b = base - 14 + grad + n - tint;
          if (yy === 1) { r += 18; g += 18; b += 16; }
          if (xx === 1) { r += 8; g += 8; b += 8; }
          if (yy === 14) { r -= 26; g -= 26; b -= 24; }
          if (xx === 30) { r -= 16; g -= 16; b -= 14; }
          T.wpx(x0 + xx, y0 + yy, r, g, b);
        }
      }
      const cracks = T.rnd() < 0.55 ? 1 : 2;
      for (let k = 0; k < cracks; k++) {
        let cx = x0 + T.int(4, 26), cy = y0 + T.int(2, 12);
        let dx = T.rnd() < 0.5 ? 1 : -1;
        const len = T.int(5, 11);
        for (let s = 0; s < len; s++) {
          T.wadd(cx, cy, -38, -36, -34);
          if (T.rnd() < 0.55) cx += dx;
          if (T.rnd() < 0.8) cy += 1;
          if (T.rnd() < 0.2) dx = -dx;
          if (cy > y0 + 14) cy = y0 + 14;
        }
      }
      for (let k = 0; k < 3; k++) {
        if (T.rnd() < 0.5) {
          const px0 = x0 + T.int(2, 28), py0 = y0 + T.int(2, 12);
          T.wadd(px0, py0, -18, -18, -16);
          T.wadd(px0 + 1, py0, -12, -12, -12);
        }
      }
    }
  }
  return T.data;
}

/* ---------- 3. 苔石墙：青灰石块 + 大片苔藓斑块 + 垂挂苔丝 ---------- */
function genMoss() {
  const T = texBuilder(0x30555);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const n = T.range(-4, 4);
      T.px(x, y, 28 + n, 36 + n, 30 + n);
    }
  }
  /* 青灰砖块 */
  for (let row = 0; row < 4; row++) {
    const y0 = row * 16;
    const off = (row & 1) ? 16 : 0;
    for (let col = -1; col < 2; col++) {
      const x0 = col * 32 + off;
      const base = T.range(76, 98);
      for (let yy = 1; yy <= 14; yy++) {
        for (let xx = 1; xx <= 30; xx++) {
          const grad = (1 - (xx / 31) * 0.5 - (yy / 15) * 0.5) * 22 - 8;
          const n = T.range(-6, 6);
          let r = base - 8 + grad + n, g = base + 6 + grad + n, b = base - 12 + grad + n;
          if (yy === 1) { r += 12; g += 16; b += 10; }
          if (yy === 14) { r -= 22; g -= 20; b -= 18; }
          if (xx === 30) { r -= 12; g -= 10; b -= 10; }
          T.wpx(x0 + xx, y0 + yy, r, g, b);
        }
      }
    }
  }
  /* 苔藓斑块 */
  for (let k = 0; k < 6; k++) {
    const cx = T.int(0, 63), cy = T.int(0, 63);
    const rx = T.range(6, 13), ry = T.range(4, 9);
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) {
      for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        const d = nx * nx + ny * ny;
        if (d < 1 && T.rnd() < 0.86 - d * 0.35) {
          const bright = T.rnd() < 0.12;
          const n = T.range(-10, 10);
          if (bright) T.wpx(x, y, 104 + n, 160 + n, 72 + n);
          else T.wpx(x, y, 50 + n, 104 + n * 1.2, 46 + n * 0.6);
        }
      }
    }
  }
  /* 垂挂苔丝 */
  for (let k = 0; k < 12; k++) {
    const sx = T.int(0, 63), sy = T.int(0, 50), len = T.int(5, 14), wid = T.rnd() < 0.4 ? 2 : 1;
    for (let j = 0; j < len; j++) {
      for (let i = 0; i < wid; i++) {
        const n = T.range(-8, 8);
        T.wpx(sx + i, sy + j, 42 + n, 88 + n, 40 + n * 0.6);
      }
    }
  }
  /* 浅色地衣斑点 */
  for (let k = 0; k < 14; k++) {
    T.wpx(T.int(0, 63), T.int(0, 63), 146, 168, 124);
  }
  return T.data;
}

/* ---------- 4. 铁墙：蓝灰铆接钢板 + 黄黑警示条 ---------- */
function genIron() {
  const T = texBuilder(0x1404);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const streak = Math.sin(x * 0.85 + y * 0.15) * 4;
      const n = T.range(-7, 7);
      T.px(x, y, 58 + streak + n, 70 + streak + n, 88 + streak + n);
    }
  }
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      const x0 = px * 32, y0 = py * 32;
      /* 每块钢板轻微色差 */
      const shift = T.range(-6, 6);
      for (let y = 2; y < 30; y++) {
        for (let x = 2; x < 30; x++) T.wadd(x0 + x, y0 + y, shift, shift, shift * 0.8);
      }
      for (let i = 0; i < 32; i++) {
        T.wadd(x0 + i, y0 + 1, 30, 34, 38);
        T.wadd(x0 + i, y0 + 30, -30, -32, -34);
        T.wadd(x0 + 1, y0 + i, 18, 20, 22);
        T.wadd(x0 + 30, y0 + i, -18, -20, -22);
      }
      for (let i = 0; i < 64; i++) {
        T.wpx(x0 + i, y0, 22, 26, 36);
        T.wpx(x0, y0 + i, 24, 28, 38);
      }
      /* 四角铆钉 */
      const rivets = [[5, 5], [26, 5], [5, 26], [26, 26]];
      for (const [rx, ry] of rivets) {
        const cx = x0 + rx, cy = y0 + ry;
        T.wpx(cx, cy, 180, 192, 210);
        T.wpx(cx - 1, cy, 132, 144, 162); T.wpx(cx + 1, cy, 132, 144, 162);
        T.wpx(cx, cy - 1, 132, 144, 162); T.wpx(cx, cy + 1, 132, 144, 162);
        T.wpx(cx - 1, cy - 1, 70, 80, 98); T.wpx(cx + 1, cy + 1, 34, 40, 52);
        T.wpx(cx - 1, cy + 1, 54, 62, 78); T.wpx(cx + 1, cy - 1, 64, 72, 90);
        T.wpx(cx + 2, cy + 1, 30, 36, 48); T.wpx(cx + 1, cy + 2, 30, 36, 48);
      }
    }
  }
  /* 底部黄黑警示条（斜纹） */
  for (let y = 52; y <= 59; y++) {
    for (let x = 0; x < 64; x++) {
      const stripe = ((x + y) % 12) < 6;
      const n = T.range(-9, 9);
      let r, g, b;
      if (stripe) { r = 190 + n; g = 140 + n; b = 44 + n * 0.6; }
      else { r = 32 + n; g = 30 + n; b = 34 + n; }
      if (y === 52) { r += 22; g += 20; b += 14; }
      if (y === 59) { r -= 28; g -= 24; b -= 18; }
      T.wpx(x, y, r, g, b);
    }
  }
  return T.data;
}

/* ---------- 5. 出口闸门（封印）：暗红余烬背景 + 铁栅栏 + 青铜封印盘 ---------- */
function genGateLocked() {
  const T = texBuilder(0x10CC);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const gy = 1 - Math.abs(y - 32) / 38;
      const gx = 0.5 + 0.5 * Math.pow(Math.sin((x / 64) * Math.PI * 8), 2);
      const n = T.range(-8, 8);
      T.px(x, y, 52 + gy * 112 * gx + n, 10 + gy * 14 * gx + n * 0.3, 9 + gy * 8 * gx + n * 0.3);
    }
  }
  /* 8 根竖直铁栅 */
  for (let k = 0; k < 8; k++) {
    const x0 = 1 + k * 8;
    for (let y = 0; y < 64; y++) {
      for (let i = 0; i < 5; i++) {
        let r = 64, g = 46, b = 44;
        if (i === 0) { r += 38; g += 34; b += 34; }
        if (i === 1) { r += 16; g += 14; b += 14; }
        if (i === 3) { r -= 14; g -= 12; b -= 12; }
        if (i === 4) { r -= 30; g -= 26; b -= 26; }
        const n = T.range(-5, 5);
        T.wpx(x0 + i, y, r + n, g + n, b + n);
      }
    }
  }
  /* 两道横向铁梁 */
  for (const y0 of [9, 48]) {
    for (let y = 0; y < 6; y++) {
      for (let x = 0; x < 64; x++) {
        let r = 86, g = 56, b = 42;
        if (y === 0) { r += 30; g += 24; b += 16; }
        if (y === 5) { r -= 26; g -= 20; b -= 14; }
        const n = T.range(-5, 5);
        T.wpx(x, y0 + y, r + n, g + n, b + n);
      }
    }
    for (let k = 0; k < 8; k++) {
      T.wpx(3 + k * 8, y0 + 2, 190, 160, 110);
      T.wpx(3 + k * 8, y0 + 3, 110, 86, 58);
    }
  }
  /* 中央青铜封印盘 + 发光钥匙孔 */
  for (let y = -13; y <= 13; y++) {
    for (let x = -13; x <= 13; x++) {
      const d = Math.hypot(x, y);
      const px = 32 + x, py = 32 + y;
      if (d <= 12.2 && d >= 9.6) {
        const lit = -x * 0.45 - y * 0.55;
        const n = T.range(-8, 8);
        T.wpx(px, py, 168 + lit + n, 122 + lit * 0.8 + n, 54 + lit * 0.4 + n * 0.6);
      } else if (d < 9.6) {
        let r = 46, g = 20, b = 18;
        const n = T.range(-5, 5);
        if (Math.hypot(x, y + 2) < 2.3 || (Math.abs(x) < 1.4 && y >= -1 && y <= 5)) {
          r = 255; g = 120 + T.rnd() * 70; b = 54;
        }
        if (d > 5.8 && d < 7.9) {
          const ang = Math.atan2(y, x);
          if (Math.abs(Math.sin(ang * 4)) > 0.8) { r = 238; g = 78; b = 40; }
        }
        T.wpx(px, py, r + n, g + n, b + n);
      }
    }
  }
  return T.data;
}

/* ---------- 6. 出口闸门（开启）：翠绿能量漩涡 + 锈铁门框 ---------- */
function genGateOpen() {
  const T = texBuilder(0x0BE7);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = x - 32, dy = y - 32;
      const d = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const swirl = 0.5 + 0.5 * Math.sin(ang * 3 + d * 0.42);
      const core = Math.max(0, 1 - d / 27);
      let r = 10 + core * core * 150 + swirl * 26 * core + 30 * swirl;
      let g = 84 + core * 160 + swirl * 74 * core;
      let b = 62 + core * 112 + swirl * 40 * core;
      if (d > 24) {
        const t = Math.min(1, (d - 24) / 10);
        r *= 1 - t * 0.72; g *= 1 - t * 0.52; b *= 1 - t * 0.52;
      }
      const n = T.range(-4, 4);
      T.px(x, y, r + n, g + n, b + n);
    }
  }
  /* 残留的栅栏断桩（上部与下部） */
  for (let k = 0; k < 8; k++) {
    const x0 = 1 + k * 8;
    for (let y = 4; y <= 10; y++) {
      for (let i = 0; i < 5; i++) {
        const fade = (y - 4) / 6;
        T.wpx(x0 + i, y, 46 + i * 8 + fade * 20, 70 - i * 4 + fade * 16, 58 - i * 3);
      }
    }
    for (let y = 53; y <= 59; y++) {
      for (let i = 0; i < 5; i++) {
        const fade = (59 - y) / 6;
        T.wpx(x0 + i, y, 46 + i * 8 + fade * 20, 70 - i * 4 + fade * 16, 58 - i * 3);
      }
    }
  }
  /* 铁门框（4px） */
  for (let i = 0; i < 64; i++) {
    for (let t = 0; t < 4; t++) {
      const n = T.range(-4, 4);
      const top = t === 0 ? 34 : t === 3 ? -26 : 0;
      T.wpx(i, t, 50 + top + n, 56 + top + n, 66 + top + n);
      T.wpx(i, 63 - t, 50 - top * 0.4 + n, 56 - top * 0.4 + n, 66 - top * 0.4 + n);
      T.wpx(t, i, 46 + top + n, 52 + top + n, 62 + top + n);
      T.wpx(63 - t, i, 46 - top * 0.4 + n, 52 - top * 0.4 + n, 62 - top * 0.4 + n);
    }
  }
  /* 门框内缘的翠绿光晕线 + 四角铆钉 */
  for (let i = 5; i < 59; i++) {
    T.wpx(i, 4, 110, 240, 176);
    T.wpx(i, 59, 92, 216, 158);
    T.wpx(4, i, 110, 240, 176);
    T.wpx(59, i, 92, 216, 158);
  }
  for (const [rx, ry] of [[1.5, 1.5], [61.5, 1.5], [1.5, 61.5], [61.5, 61.5]]) {
    for (let yy = -1; yy <= 1; yy++) {
      for (let xx = -1; xx <= 1; xx++) T.wpx(Math.round(rx + xx), Math.round(ry + yy), 150 + xx * 18, 170 + yy * 18, 120);
    }
  }
  return T.data;
}

/* ---------- 7. 地板：暖色石板方砖 + 深色砖缝 ---------- */
function genFloor() {
  const T = texBuilder(0xF100);
  const tile = 16;
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const x0 = tx * tile, y0 = ty * tile;
      const base = T.range(82, 100);
      const warm = T.range(-4, 5);
      for (let y = 0; y < tile; y++) {
        for (let x = 0; x < tile; x++) {
          const n = T.range(-7, 7);
          let r = base + 14 + warm + n, g = base + 2 + warm + n, b = base - 14 + n;
          if (x === 0 || y === 0) { r = 32 + T.range(-3, 3); g = 27; b = 25; }
          else {
            if (x === 1 || y === 1) { r += 14; g += 12; b += 8; }
            if (x === tile - 1) { r -= 22; g -= 20; b -= 16; }
            if (y === tile - 1) { r -= 22; g -= 20; b -= 16; }
            const roll = T.rnd();
            if (roll < 0.05) { r += T.range(14, 28); g += T.range(10, 22); b += T.range(8, 16); }
            else if (roll < 0.09) { r -= 22; g -= 18; b -= 14; }
          }
          T.px(x0 + x, y0 + y, r, g, b);
        }
      }
    }
  }
  for (let k = 0; k < 26; k++) {
    const x = T.int(0, 63), y = T.int(0, 63);
    T.wadd(x, y, 16, 13, 9);
    if (T.rnd() < 0.5) T.wadd(x + 1, y, 10, 8, 6);
  }
  return T.data;
}

/* ---------- 8. 天花板：冷色拱顶石板 + 深缝 ---------- */
function genCeiling() {
  const T = texBuilder(0xC111);
  const slab = 32;
  for (let sy = 0; sy < 2; sy++) {
    for (let sx = 0; sx < 2; sx++) {
      const x0 = sx * slab, y0 = sy * slab;
      const base = T.range(40, 50);
      for (let y = 0; y < slab; y++) {
        for (let x = 0; x < slab; x++) {
          const n = T.range(-5, 5);
          const grad = (1 - (x + y) / 62) * 10;
          let r = base + 4 + grad + n, g = base + 2 + grad + n, b = base + 22 + grad + n;
          if (x === 0 || y === 0) { r = 16; g = 16; b = 28; }
          else {
            if (x === 1 || y === 1) { r += 10; g += 10; b += 16; }
            if (x === slab - 1 || y === slab - 1) { r -= 12; g -= 12; b -= 10; }
          }
          T.px(x0 + x, y0 + y, r, g, b);
        }
      }
      /* 细裂纹 */
      let cx = x0 + T.int(6, 24), cy = y0 + T.int(4, 12);
      for (let s = 0; s < 10; s++) {
        T.wadd(cx, cy, -10, -10, -8);
        cx += T.rnd() < 0.6 ? 1 : 0;
        cy += T.rnd() < 0.7 ? 1 : 0;
      }
    }
  }
  return T.data;
}

function createTextures() {
  const defs = [
    { id: 1, key: 'brick', name: '砖墙', gen: genBrick },
    { id: 2, key: 'stone', name: '石墙', gen: genStone },
    { id: 3, key: 'moss', name: '苔石墙', gen: genMoss },
    { id: 4, key: 'iron', name: '铁墙', gen: genIron },
    { id: 5, key: 'gateLocked', name: '出口闸门(封印)', gen: genGateLocked },
    { id: 6, key: 'gateOpen', name: '出口闸门(开启)', gen: genGateOpen },
  ];
  const byId = [null];
  const walls = {};
  const list = [];
  for (const d of defs) {
    const tex = { id: d.id, key: d.key, name: d.name, w: TEX_SIZE, h: TEX_SIZE, data: d.gen() };
    byId.push(tex);
    walls[d.key] = tex;
    list.push(tex);
  }
  const floor = { id: 0, key: 'floor', name: '石板地面', w: TEX_SIZE, h: TEX_SIZE, data: genFloor() };
  const ceiling = { id: -1, key: 'ceiling', name: '拱顶天花板', w: TEX_SIZE, h: TEX_SIZE, data: genCeiling() };
  return {
    floor, ceiling, byId, walls, list,
    all: [floor, ceiling, ...list],
    byKey: { floor, ceiling, ...walls },
  };
}

/* 纹理统计（供调试与测试使用） */
function textureStats(tex) {
  const d = tex.data;
  const n = d.length;
  let sr = 0, sg = 0, sb = 0, sl = 0, sl2 = 0;
  const uniq = new Set();
  for (let i = 0; i < n; i++) {
    const c = d[i];
    const r = cR(c), g = cG(c), b = cB(c);
    sr += r; sg += g; sb += b;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    sl += lum; sl2 += lum * lum;
    uniq.add(c);
  }
  const meanLum = sl / n;
  return {
    key: tex.key, name: tex.name, w: tex.w, h: tex.h,
    meanR: +(sr / n).toFixed(2), meanG: +(sg / n).toFixed(2), meanB: +(sb / n).toFixed(2),
    meanLum: +meanLum.toFixed(2),
    variance: +(sl2 / n - meanLum * meanLum).toFixed(2),
    uniqueColors: uniq.size,
  };
}