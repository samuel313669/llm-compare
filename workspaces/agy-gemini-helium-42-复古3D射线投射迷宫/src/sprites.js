// Deterministic procedural 64x64 pixel-art sprite generator (pure vanilla JS).
// Attaches G.Sprites with packed Uint32Array RGBA frames (alpha=0 background, alpha=255 solid).
G.Sprites = (function () {
  const SIZE = G.CONST.TEX_SIZE;
  const packRGBA = G.packRGBA;
  const unpackR = G.unpackR;
  const unpackG = G.unpackG;
  const unpackB = G.unpackB;
  const unpackA = G.unpackA;
  const clamp = G.clamp;

  // --- Palettes ---

  const TROOPER_SLATE = [
    [32, 36, 46],
    [52, 58, 72],
    [78, 86, 102],
    [108, 118, 136],
    [146, 158, 178],
  ];

  const TROOPER_SUIT = [
    [20, 22, 28],
    [32, 36, 44],
    [48, 52, 64],
  ];

  const TROOPER_CRIMSON = [
    [72, 16, 22],
    [118, 26, 32],
    [168, 38, 42],
    [216, 62, 54],
    [248, 112, 92],
  ];

  const STEEL = [
    [28, 32, 40],
    [56, 62, 74],
    [94, 104, 118],
    [144, 156, 172],
    [204, 214, 228],
  ];

  const LEATHER = [
    [48, 34, 22],
    [78, 56, 34],
    [116, 84, 48],
    [154, 114, 66],
  ];

  const BRASS = [
    [96, 68, 20],
    [158, 118, 34],
    [214, 172, 58],
    [252, 226, 118],
  ];

  const GUNMETAL = [
    [26, 30, 38],
    [46, 52, 62],
    [70, 78, 90],
    [100, 110, 124],
    [142, 152, 168],
  ];

  const BRONZE = [
    [62, 38, 16],
    [108, 66, 24],
    [158, 102, 36],
    [208, 144, 54],
    [248, 198, 96],
  ];

  const CYAN_GLOW = [
    [18, 96, 120],
    [34, 176, 208],
    [88, 236, 255],
    [208, 255, 255],
  ];

  const AMBER_GLOW = [
    [136, 56, 12],
    [224, 118, 24],
    [255, 184, 48],
    [255, 236, 144],
  ];

  const ENAMEL_WHITE = [
    [114, 126, 142],
    [168, 180, 196],
    [214, 222, 232],
    [240, 244, 250],
    [255, 255, 255],
  ];

  const MED_RED = [
    [122, 18, 24],
    [184, 26, 32],
    [228, 40, 44],
    [255, 112, 104],
  ];

  const OLIVE = [
    [34, 42, 26],
    [54, 66, 38],
    [78, 94, 54],
    [108, 126, 74],
    [142, 162, 102],
  ];

  const GOLD = [
    [92, 52, 12],
    [152, 94, 18],
    [208, 144, 34],
    [246, 200, 68],
    [255, 242, 152],
  ];

  const BLOOD = [
    [56, 8, 12],
    [98, 14, 20],
    [148, 22, 26],
    [192, 38, 38],
  ];

  const COPPER = [
    [118, 60, 24],
    [182, 102, 42],
    [232, 150, 74],
    [255, 204, 134],
  ];

  // --- Low-level pixel canvas helpers ---

  function createCanvas() {
    return new Uint32Array(SIZE * SIZE);
  }

  function pack(r, g, b) {
    return packRGBA(clamp(r | 0, 0, 255), clamp(g | 0, 0, 255), clamp(b | 0, 0, 255), 255);
  }

  function setPx(buf, x, y, rgb) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || ix >= SIZE || iy < 0 || iy >= SIZE) return;
    buf[iy * SIZE + ix] = pack(rgb[0], rgb[1], rgb[2]);
  }

  function setRGB(buf, x, y, r, g, b) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || ix >= SIZE || iy < 0 || iy >= SIZE) return;
    buf[iy * SIZE + ix] = pack(r, g, b);
  }

  function isOpaque(buf, x, y) {
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return false;
    return unpackA(buf[y * SIZE + x]) > 0;
  }

  function tintPx(buf, x, y, r, g, b, amount) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || ix >= SIZE || iy < 0 || iy >= SIZE) return;
    const idx = iy * SIZE + ix;
    const c = buf[idx];
    if (unpackA(c) === 0) return;
    const sr = unpackR(c);
    const sg = unpackG(c);
    const sb = unpackB(c);
    buf[idx] = pack(
      sr + (r - sr) * amount,
      sg + (g - sg) * amount,
      sb + (b - sb) * amount
    );
  }

  function hash2(x, y) {
    let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function fillRect(buf, x, y, w, h, rgb) {
    const x0 = x | 0;
    const y0 = y | 0;
    const x1 = x0 + (w | 0);
    const y1 = y0 + (h | 0);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        setPx(buf, px, py, rgb);
      }
    }
  }

  function bevelRect(buf, x, y, w, h, ramp, darkEdges) {
    const x0 = x | 0;
    const y0 = y | 0;
    const x1 = x0 + (w | 0) - 1;
    const y1 = y0 + (h | 0) - 1;
    const lo = ramp[0];
    const sh = ramp[Math.min(1, ramp.length - 1)];
    const mid = ramp[Math.min(2, ramp.length - 1)];
    const hi = ramp[Math.min(3, ramp.length - 1)];
    const topHi = ramp[ramp.length - 1];
    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        let col = mid;
        if (darkEdges && (px === x0 || px === x1 || py === y0 || py === y1)) {
          col = py === y0 ? hi : lo;
        } else if (py === y0 && px === x0) {
          col = topHi;
        } else if (py === y0) {
          col = px < x1 ? hi : mid;
        } else if (px === x0) {
          col = py < y1 ? hi : sh;
        } else if (py === y1 || px === x1) {
          col = lo;
        } else if (py === y1 - 1 || px === x1 - 1) {
          col = sh;
        }
        setPx(buf, px, py, col);
      }
    }
  }

  function shadedEllipse(buf, cx, cy, rx, ry, ramp, lx, ly) {
    const minX = Math.floor(cx - rx - 0.5);
    const maxX = Math.ceil(cx + rx + 0.5);
    const minY = Math.floor(cy - ry - 0.5);
    const maxY = Math.ceil(cy + ry + 0.5);
    const lightX = lx !== undefined ? lx : cx - rx * 0.35;
    const lightY = ly !== undefined ? ly : cy - ry * 0.45;
    const maxIdx = ramp.length - 1;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        const d2 = nx * nx + ny * ny;
        if (d2 > 1.0) continue;
        const nz = Math.sqrt(Math.max(0, 1.0 - d2));
        const dx = (lightX - cx) / Math.max(0.1, rx);
        const dy = (lightY - cy) / Math.max(0.1, ry);
        const dl = Math.sqrt(dx * dx + dy * dy + 1.0);
        const dot = (nx * dx + ny * dy + nz * 0.9) / dl;
        const lit = clamp(dot * 0.95 + 0.12 - d2 * 0.18, 0, 1);
        const idx = clamp(Math.floor(lit * ramp.length), 0, maxIdx);
        setPx(buf, x, y, ramp[idx]);
      }
    }
  }

  function fillEllipse(buf, cx, cy, rx, ry, rgb) {
    const minX = Math.floor(cx - rx - 0.5);
    const maxX = Math.ceil(cx + rx + 0.5);
    const minY = Math.floor(cy - ry - 0.5);
    const maxY = Math.ceil(cy + ry + 0.5);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.0) {
          setPx(buf, x, y, rgb);
        }
      }
    }
  }

  function drawLine(buf, x0, y0, x1, y1, rgb) {
    let ix0 = x0 | 0;
    let iy0 = y0 | 0;
    const ix1 = x1 | 0;
    const iy1 = y1 | 0;
    const dx = Math.abs(ix1 - ix0);
    const dy = -Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      setPx(buf, ix0, iy0, rgb);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        ix0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  function drawCapsule(buf, x0, y0, x1, y1, r, ramp) {
    const minX = Math.floor(Math.min(x0, x1) - r - 1);
    const maxX = Math.ceil(Math.max(x0, x1) + r + 1);
    const minY = Math.floor(Math.min(y0, y1) - r - 1);
    const maxY = Math.ceil(Math.max(y0, y1) + r + 1);
    const vx = x1 - x0;
    const vy = y1 - y0;
    const len2 = vx * vx + vy * vy || 1;
    const maxIdx = ramp.length - 1;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const t = clamp(((x - x0) * vx + (y - y0) * vy) / len2, 0, 1);
        const px = x0 + vx * t;
        const py = y0 + vy * t;
        const dx = x - px;
        const dy = y - py;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > r) continue;
        const nx = dx / Math.max(0.01, r);
        const ny = dy / Math.max(0.01, r);
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const lit = clamp((-nx * 0.35 - ny * 0.65 + nz * 0.68) * 0.85 + 0.25, 0, 1);
        const idx = clamp(Math.floor(lit * ramp.length), 0, maxIdx);
        setPx(buf, x, y, ramp[idx]);
      }
    }
  }

  function fillPoly(buf, pts, rgb) {
    let minY = SIZE;
    let maxY = 0;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i][1] < minY) minY = pts[i][1];
      if (pts[i][1] > maxY) maxY = pts[i][1];
    }
    minY = Math.max(0, Math.floor(minY));
    maxY = Math.min(SIZE - 1, Math.ceil(maxY));

    for (let y = minY; y <= maxY; y++) {
      const scanY = y + 0.5;
      const nodes = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const yi = pts[i][1];
        const yj = pts[j][1];
        if ((yi < scanY && yj >= scanY) || (yj < scanY && yi >= scanY)) {
          const xi = pts[i][0];
          const xj = pts[j][0];
          nodes.push(xi + ((scanY - yi) / (yj - yi)) * (xj - xi));
        }
      }
      nodes.sort((a, b) => a - b);
      for (let k = 0; k + 1 < nodes.length; k += 2) {
        const xs = Math.max(0, Math.floor(nodes[k]));
        const xe = Math.min(SIZE - 1, Math.ceil(nodes[k + 1] - 0.5));
        for (let x = xs; x <= xe; x++) {
          setPx(buf, x, y, rgb);
        }
      }
    }
  }

  // Fill angled bevelled plate polygon with top-left directional ramp shading
  function shadedPoly(buf, pts, ramp) {
    let minX = SIZE, maxX = 0, minY = SIZE, maxY = 0;
    for (let i = 0; i < pts.length; i++) {
      if (pts[i][0] < minX) minX = pts[i][0];
      if (pts[i][0] > maxX) maxX = pts[i][0];
      if (pts[i][1] < minY) minY = pts[i][1];
      if (pts[i][1] > maxY) maxY = pts[i][1];
    }
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const temp = createCanvas();
    fillPoly(temp, pts, ramp[0]);
    const maxIdx = ramp.length - 1;
    for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(SIZE - 1, Math.ceil(maxY)); y++) {
      for (let x = Math.max(0, Math.floor(minX)); x <= Math.min(SIZE - 1, Math.ceil(maxX)); x++) {
        if (!isOpaque(temp, x, y)) continue;
        const nUp = isOpaque(temp, x, y - 1);
        const nDn = isOpaque(temp, x, y + 1);
        const nL = isOpaque(temp, x - 1, y);
        const nR = isOpaque(temp, x + 1, y);
        let idx;
        if (!nDn || !nR) {
          idx = 0;
        } else if (!nUp) {
          idx = maxIdx;
        } else if (!nL) {
          idx = Math.max(1, maxIdx - 1);
        } else {
          const grad = 1 - ((x - minX) / spanX * 0.35 + (y - minY) / spanY * 0.65);
          idx = clamp(1 + Math.floor(grad * (maxIdx - 1.1)), 1, maxIdx - 1);
        }
        setPx(buf, x, y, ramp[idx]);
      }
    }
  }

  // Subtle horizontal metallic sheen / grit within existing opaque pixels
  function applySurfaceGrit(buf, strength, yMin, yMax) {
    for (let y = yMin; y <= yMax; y++) {
      for (let x = 0; x < SIZE; x++) {
        const idx = y * SIZE + x;
        const c = buf[idx];
        if (unpackA(c) === 0) continue;
        const n = (hash2(x * 1.7 + 3, y * 2.3 + 7) - 0.5) * strength;
        buf[idx] = pack(unpackR(c) + n, unpackG(c) + n, unpackB(c) + n);
      }
    }
  }

  // Crisp 1px 4-connected dark outline pass around opaque pixels
  function applyOutline(buf, r, g, b) {
    const src = new Uint32Array(buf);
    const col = pack(r, g, b);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const idx = y * SIZE + x;
        if (unpackA(src[idx]) > 0) continue;
        const hit =
          (x > 0 && unpackA(src[idx - 1]) > 0) ||
          (x < SIZE - 1 && unpackA(src[idx + 1]) > 0) ||
          (y > 0 && unpackA(src[idx - SIZE]) > 0) ||
          (y < SIZE - 1 && unpackA(src[idx + SIZE]) > 0);
        if (hit) {
          buf[idx] = col;
        }
      }
    }
  }

  // Apply pain/hit flash keeping shading hierarchy intact so silhouette & armor stay crisp
  function applyHurtFlash(buf, mode) {
    for (let i = 0; i < buf.length; i++) {
      const c = buf[i];
      if (unpackA(c) === 0) continue;
      const r = unpackR(c);
      const g = unpackG(c);
      const b = unpackB(c);
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      if (mode === 'crimson') {
        if (lum > 0.72) {
          buf[i] = pack(255, 248, 242);
        } else if (lum > 0.44) {
          buf[i] = pack(255, 118 + (lum - 0.44) * 340, 108 + (lum - 0.44) * 300);
        } else if (lum > 0.22) {
          buf[i] = pack(206 + lum * 90, 44 + lum * 80, 48 + lum * 68);
        } else if (lum > 0.13) {
          buf[i] = pack(118, 22, 30);
        } else {
          buf[i] = pack(66, 16, 22);
        }
      } else {
        // amber-white flash for enforcer
        if (lum > 0.72) {
          buf[i] = pack(255, 250, 228);
        } else if (lum > 0.42) {
          buf[i] = pack(255, 188 + (lum - 0.42) * 180, 88 + (lum - 0.42) * 280);
        } else if (lum > 0.22) {
          buf[i] = pack(208 + lum * 80, 108 + lum * 110, 28 + lum * 52);
        } else if (lum > 0.13) {
          buf[i] = pack(108, 48, 16);
        } else {
          buf[i] = pack(58, 26, 12);
        }
      }
    }
  }

  // Bright starburst muzzle flare (additive-feel layered pixel art)
  function drawStarBurst(buf, cx, cy, outerR, innerR, palette, diagR) {
    const dR = diagR !== undefined ? diagR : outerR * 0.65;
    // Cardinal & diagonal jagged spikes
    const spikes = [
      [1, 0, outerR * 1.15],
      [-1, 0, outerR * 0.85],
      [0, -1, outerR * 1.05],
      [0, 1, outerR * 1.02],
      [0.72, -0.7, dR],
      [0.72, 0.7, dR * 0.95],
      [-0.72, -0.7, dR * 0.8],
      [-0.72, 0.7, dR * 0.75],
    ];
    for (let i = 0; i < spikes.length; i++) {
      const [dx, dy, len] = spikes[i];
      const steps = Math.ceil(len);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const px = Math.round(cx + dx * s);
        const py = Math.round(cy + dy * s);
        const colIdx = t < 0.25 ? 3 : t < 0.55 ? 2 : t < 0.82 ? 1 : 0;
        const col = palette[colIdx];
        setPx(buf, px, py, col);
        if (t < 0.55) {
          setPx(buf, px, py - (Math.abs(dx) > Math.abs(dy) ? 1 : 0), palette[Math.max(0, colIdx - 1)]);
          setPx(buf, px, py + (Math.abs(dx) > Math.abs(dy) ? 1 : 0), palette[Math.max(0, colIdx - 1)]);
          setPx(buf, px - (Math.abs(dy) >= Math.abs(dx) ? 1 : 0), py, palette[Math.max(0, colIdx - 1)]);
          setPx(buf, px + (Math.abs(dy) >= Math.abs(dx) ? 1 : 0), py, palette[Math.max(0, colIdx - 1)]);
        }
      }
    }
    fillEllipse(buf, cx, cy, innerR * 1.35, innerR * 1.25, palette[1]);
    fillEllipse(buf, cx, cy, innerR * 0.95, innerR * 0.9, palette[2]);
    fillEllipse(buf, cx, cy, innerR * 0.55, innerR * 0.55, palette[3]);
  }

  // Darken a ramp by factor (for rear/trailing limbs in walk frames)
  function dimRamp(ramp, factor) {
    return ramp.map((c) => [
      Math.max(8, Math.round(c[0] * factor)),
      Math.max(8, Math.round(c[1] * factor)),
      Math.max(10, Math.round(c[2] * factor)),
    ]);
  }

  // =====================================================================
  // ENEMY 1: TROOPER (walk0, walk1, attack, hurt, dead)
  // Retro DOOM/Wolf3D armored cyber-guard, slate-grey & crimson
  // =====================================================================

  function drawTrooperLeg(buf, cx, topY, footY, stepForward, sideSign) {
    const legRamp = stepForward ? TROOPER_SLATE : dimRamp(TROOPER_SLATE, 0.78);
    const crimRamp = stepForward ? TROOPER_CRIMSON : dimRamp(TROOPER_CRIMSON, 0.78);
    const suitRamp = stepForward ? TROOPER_SUIT : dimRamp(TROOPER_SUIT, 0.8);
    const w = stepForward ? 8 : 7;
    const x0 = cx - Math.floor(w / 2);

    // Thigh armor & dark inner joint
    bevelRect(buf, x0, topY, w, 7, legRamp, false);
    fillRect(buf, x0 + (sideSign < 0 ? w - 2 : 0), topY + 1, 2, 5, suitRamp[1]);
    // Thigh crimson stripe accent
    fillRect(buf, x0 + (sideSign < 0 ? 1 : w - 2), topY + 2, 1, 4, crimRamp[2]);

    // Knee pad (shifted slightly up when trailing)
    const kneeY = topY + (stepForward ? 6 : 5);
    bevelRect(buf, x0 - 1, kneeY, w + 2, 5, legRamp, false);
    fillRect(buf, x0 + 1, kneeY + 1, w - 2, 3, crimRamp[stepForward ? 3 : 2]);
    setPx(buf, x0 + 1, kneeY + 1, crimRamp[4]);

    // Shin greave
    const shinY = kneeY + 5;
    const shinH = Math.max(4, footY - 4 - shinY);
    bevelRect(buf, x0, shinY, w, shinH + 1, legRamp, false);
    // Vertical shin ridge
    drawLine(buf, cx, shinY + 1, cx, shinY + shinH - 1, legRamp[4]);

    // Chunky armored boot sitting solidly at footY
    const bootX = stepForward ? x0 - (sideSign < 0 ? 1 : 0) : x0;
    const bootW = w + (stepForward ? 2 : 1);
    const bootTop = footY - 4;
    bevelRect(buf, bootX, bootTop, bootW, 3, suitRamp, false);
    // Armored toe cap
    fillRect(buf, bootX + 1, bootTop, bootW - 2, 2, legRamp[stepForward ? 3 : 2]);
    setPx(buf, bootX + 1, bootTop, legRamp[4]);
    // Crimson ankle strap
    fillRect(buf, bootX + 1, bootTop - 1, bootW - 2, 1, crimRamp[2]);
    // Heavy flat sole tread
    fillRect(buf, bootX, footY - 1, bootW, 2, TROOPER_SUIT[0]);
    if (stepForward) {
      setPx(buf, bootX + 2, footY - 1, TROOPER_SUIT[2]);
      setPx(buf, bootX + bootW - 3, footY - 1, TROOPER_SUIT[2]);
    }
  }

  function drawTrooperRifle(buf, rx, ry, raised) {
    // Chunky retro steel assault rifle pointing right-forward
    // Stock (left side)
    if (raised) {
      shadedPoly(
        buf,
        [
          [rx - 8, ry + 1],
          [rx - 1, ry],
          [rx - 1, ry + 5],
          [rx - 8, ry + 6],
        ],
        TROOPER_SUIT
      );
      fillRect(buf, rx - 8, ry + 1, 2, 5, STEEL[1]);
    } else {
      shadedPoly(
        buf,
        [
          [rx - 9, ry + 2],
          [rx - 1, ry],
          [rx - 1, ry + 5],
          [rx - 9, ry + 6],
        ],
        TROOPER_SUIT
      );
      fillRect(buf, rx - 9, ry + 2, 2, 4, STEEL[1]);
    }

    // Magazine curving down under receiver
    shadedPoly(
      buf,
      [
        [rx + 7, ry + 4],
        [rx + 11, ry + 4],
        [rx + 12, ry + 10],
        [rx + 8, ry + 10],
      ],
      STEEL
    );
    fillRect(buf, rx + 8, ry + 6, 2, 1, TROOPER_SUIT[0]);
    fillRect(buf, rx + 9, ry + 8, 2, 1, TROOPER_SUIT[0]);

    // Main receiver body
    bevelRect(buf, rx - 1, ry - 1, 15, 6, STEEL, false);
    fillRect(buf, rx + 2, ry + 1, 7, 2, TROOPER_SUIT[1]); // Ejection port / rail groove
    setPx(buf, rx + 1, ry - 1, STEEL[4]);
    setPx(buf, rx + 6, ry - 1, STEEL[4]);
    setPx(buf, rx + 11, ry - 1, STEEL[4]);
    // Top scope / tactical sight rail
    bevelRect(buf, rx + 2, ry - 3, 8, 2, STEEL, false);
    setPx(buf, rx + 9, ry - 2, [255, 72, 44]); // Tiny optic dot

    // Perforated barrel shroud
    bevelRect(buf, rx + 14, ry, 8, 4, STEEL, false);
    setPx(buf, rx + 15, ry + 1, TROOPER_SUIT[0]);
    setPx(buf, rx + 17, ry + 1, TROOPER_SUIT[0]);
    setPx(buf, rx + 19, ry + 1, TROOPER_SUIT[0]);
    // Red laser module underneath barrel
    fillRect(buf, rx + 15, ry + 4, 4, 2, TROOPER_SUIT[1]);
    setPx(buf, rx + 19, ry + 4, [255, 68, 48]);

    // Front heavy barrel & muzzle brake
    fillRect(buf, rx + 22, ry + 1, 5, 2, STEEL[3]);
    fillRect(buf, rx + 22, ry + 2, 5, 1, STEEL[1]);
    fillRect(buf, rx + 25, ry, 2, 4, STEEL[2]);
    setPx(buf, rx + 26, ry, STEEL[4]);
    // Front sight blade
    fillRect(buf, rx + 21, ry - 2, 2, 2, STEEL[2]);
    setPx(buf, rx + 21, ry - 2, STEEL[4]);
  }

  function drawTrooperStanding(pose) {
    const buf = createCanvas();
    const isWalk0 = pose === 'walk0';
    const isWalk1 = pose === 'walk1';
    const isAttack = pose === 'attack';
    const isHurt = pose === 'hurt';

    const bodyDx = isWalk1 ? 1 : isHurt ? -2 : 0;
    const bodyDy = isWalk1 ? 1 : isAttack ? 1 : isHurt ? 0 : 0;

    // 1) Legs anchored cleanly to ground (footY=61 so outline rests at y=62!)
    if (isWalk0) {
      drawTrooperLeg(buf, 39, 41, 60, false, 1);
      drawTrooperLeg(buf, 23, 41, 61, true, -1);
    } else if (isWalk1) {
      drawTrooperLeg(buf, 23, 41, 60, false, -1);
      drawTrooperLeg(buf, 39, 41, 61, true, 1);
    } else if (isAttack) {
      drawTrooperLeg(buf, 21, 42, 61, true, -1);
      drawTrooperLeg(buf, 41, 42, 61, true, 1);
    } else {
      // Hurt wide recoil stance
      drawTrooperLeg(buf, 20, 42, 61, true, -1);
      drawTrooperLeg(buf, 40, 42, 61, false, 1);
    }

    const bx = bodyDx;
    const by = bodyDy;
    const lShY = isWalk0 ? 19 : isWalk1 ? 20 : isHurt ? 18 : 20;
    const rShY = isWalk0 ? 20 : isWalk1 ? 19 : isAttack ? 19 : isHurt ? 21 : 20;

    // 2) Pelvis & armored codpiece
    bevelRect(buf, 21 + bx, 38 + by, 20, 5, TROOPER_SUIT, false);
    shadedPoly(
      buf,
      [
        [27 + bx, 38 + by],
        [35 + bx, 38 + by],
        [33 + bx, 43 + by],
        [29 + bx, 43 + by],
      ],
      TROOPER_SLATE
    );
    fillRect(buf, 30 + bx, 39 + by, 2, 3, TROOPER_CRIMSON[2]);

    // 3) Torso & armored chestplate
    bevelRect(buf, 20 + bx, 21 + by, 22, 15, TROOPER_SLATE, false);
    // Darker under-ribs waist taper
    fillRect(buf, 20 + bx, 31 + by, 2, 5, TROOPER_SUIT[1]);
    fillRect(buf, 40 + bx, 31 + by, 2, 5, TROOPER_SUIT[1]);
    // Pectoral plate bevels
    bevelRect(buf, 21 + bx, 22 + by, 9, 7, TROOPER_SLATE, false);
    bevelRect(buf, 32 + bx, 22 + by, 9, 7, TROOPER_SLATE, false);
    // Crimson chest V-stripe & center sternum channel
    fillRect(buf, 30 + bx, 22 + by, 2, 13, TROOPER_SUIT[0]);
    drawLine(buf, 23 + bx, 23 + by, 29 + bx, 28 + by, TROOPER_CRIMSON[3]);
    drawLine(buf, 23 + bx, 24 + by, 29 + bx, 29 + by, TROOPER_CRIMSON[2]);
    drawLine(buf, 39 + bx, 23 + by, 33 + bx, 28 + by, TROOPER_CRIMSON[3]);
    drawLine(buf, 39 + bx, 24 + by, 33 + bx, 29 + by, TROOPER_CRIMSON[2]);
    // Chest indicator LED & micro vent
    setPx(buf, 24 + bx, 26 + by, [255, 196, 68]);
    fillRect(buf, 35 + bx, 25 + by, 4, 1, TROOPER_SUIT[0]);
    fillRect(buf, 35 + bx, 27 + by, 4, 1, TROOPER_SUIT[0]);
    // Segmented abdominal armor ribs
    bevelRect(buf, 24 + bx, 30 + by, 14, 2, TROOPER_SLATE, false);
    bevelRect(buf, 25 + bx, 33 + by, 12, 2, TROOPER_SLATE, false);

    // Crimson neck gorget collar
    shadedPoly(
      buf,
      [
        [24 + bx, 19 + by],
        [38 + bx, 19 + by],
        [36 + bx, 22 + by],
        [26 + bx, 22 + by],
      ],
      TROOPER_CRIMSON
    );
    fillRect(buf, 28 + bx, 19 + by, 6, 2, TROOPER_SUIT[1]);

    // 4) Utility belt with pouches & brass buckle
    fillRect(buf, 20 + bx, 35 + by, 22, 4, LEATHER[0]);
    fillRect(buf, 20 + bx, 36 + by, 22, 2, LEATHER[1]);
    // Pouches
    const pouchXs = [21, 25, 34, 38];
    for (let i = 0; i < pouchXs.length; i++) {
      bevelRect(buf, pouchXs[i] + bx, 35 + by, 3, 4, LEATHER, false);
      setPx(buf, pouchXs[i] + 1 + bx, 36 + by, BRASS[2]);
    }
    // Brass buckle
    bevelRect(buf, 29 + bx, 35 + by, 4, 4, BRASS, false);
    fillRect(buf, 30 + bx, 36 + by, 2, 2, LEATHER[0]);

    // 5) Shoulder pauldrons (crimson & slate cyber-guard silhouette)
    // Viewer-left pauldron
    shadedPoly(
      buf,
      [
        [14 + bx, lShY + 3 + by],
        [17 + bx, lShY + by],
        [23 + bx, lShY + by],
        [23 + bx, lShY + 8 + by],
        [15 + bx, lShY + 9 + by],
      ],
      TROOPER_CRIMSON
    );
    // Steel rim trim on left pauldron
    fillRect(buf, 15 + bx, lShY + 7 + by, 8, 2, TROOPER_SLATE[2]);
    setPx(buf, 16 + bx, lShY + 2 + by, TROOPER_CRIMSON[4]);
    setPx(buf, 19 + bx, lShY + 1 + by, TROOPER_CRIMSON[4]);
    setPx(buf, 17 + bx, lShY + 8 + by, STEEL[4]);

    // Viewer-right pauldron
    shadedPoly(
      buf,
      [
        [39 + bx, rShY + by],
        [45 + bx, rShY + by],
        [48 + bx, rShY + 3 + by],
        [47 + bx, rShY + 9 + by],
        [39 + bx, rShY + 8 + by],
      ],
      TROOPER_CRIMSON
    );
    fillRect(buf, 39 + bx, rShY + 7 + by, 8, 2, TROOPER_SLATE[2]);
    setPx(buf, 41 + bx, rShY + 1 + by, TROOPER_CRIMSON[4]);
    setPx(buf, 45 + bx, rShY + 2 + by, TROOPER_CRIMSON[4]);
    setPx(buf, 44 + bx, rShY + 8 + by, STEEL[4]);

    // 6) Helmet & glowing crimson/orange horizontal visor
    const hx = bx + (isHurt ? -1 : 0);
    const hy = by + (isHurt ? -1 : 0);
    // Ear-comm pods
    bevelRect(buf, 23 + hx, 12 + hy, 3, 5, TROOPER_SLATE, false);
    bevelRect(buf, 36 + hx, 12 + hy, 3, 5, TROOPER_SLATE, false);
    setPx(buf, 24 + hx, 13 + hy, TROOPER_CRIMSON[4]);
    setPx(buf, 37 + hx, 13 + hy, TROOPER_CRIMSON[4]);

    // Main rounded dome helmet
    shadedEllipse(buf, 31 + hx, 12.5 + hy, 6.2, 6.4, TROOPER_SLATE, 28 + hx, 8 + hy);
    // Crimson tactical helmet crest fin
    fillRect(buf, 30 + hx, 5 + hy, 2, 5, TROOPER_CRIMSON[2]);
    setPx(buf, 30 + hx, 5 + hy, TROOPER_CRIMSON[4]);
    setPx(buf, 31 + hx, 6 + hy, TROOPER_CRIMSON[3]);

    // Dark recessed brow bar & visor frame
    fillRect(buf, 25 + hx, 11 + hy, 12, 1, TROOPER_SUIT[0]);
    fillRect(buf, 25 + hx, 12 + hy, 12, 3, TROOPER_SUIT[0]);

    // Glowing horizontal visor
    if (isAttack) {
      fillRect(buf, 26 + hx, 11 + hy, 10, 1, [204, 68, 22]); // Brow glow bleed
      fillRect(buf, 26 + hx, 12 + hy, 10, 3, [255, 138, 28]);
      fillRect(buf, 27 + hx, 13 + hy, 8, 1, [255, 250, 206]);
      fillRect(buf, 29 + hx, 12 + hy, 4, 1, [255, 230, 128]);
    } else if (isHurt) {
      fillRect(buf, 26 + hx, 12 + hy, 10, 3, [255, 86, 48]);
      fillRect(buf, 28 + hx, 13 + hy, 6, 1, [255, 246, 212]);
    } else {
      fillRect(buf, 26 + hx, 12 + hy, 10, 1, [168, 34, 18]);
      fillRect(buf, 26 + hx, 13 + hy, 10, 1, [255, 124, 28]);
      fillRect(buf, 28 + hx, 13 + hy, 6, 1, [255, 216, 92]);
      fillRect(buf, 30 + hx, 13 + hy, 2, 1, [255, 248, 204]);
      fillRect(buf, 27 + hx, 14 + hy, 8, 1, [122, 22, 18]);
    }

    // Armored jaw / respirator faceplate
    shadedPoly(
      buf,
      [
        [26 + hx, 15 + hy],
        [36 + hx, 15 + hy],
        [34 + hx, 19 + hy],
        [28 + hx, 19 + hy],
      ],
      TROOPER_SLATE
    );
    fillRect(buf, 28 + hx, 16 + hy, 1, 2, TROOPER_SUIT[0]);
    fillRect(buf, 30 + hx, 16 + hy, 2, 2, TROOPER_SUIT[0]);
    fillRect(buf, 33 + hx, 16 + hy, 1, 2, TROOPER_SUIT[0]);
    setPx(buf, 27 + hx, 15 + hy, TROOPER_CRIMSON[2]);
    setPx(buf, 35 + hx, 15 + hy, TROOPER_CRIMSON[2]);

    // 7) Arms & steel rifle
    if (isAttack) {
      // Viewer-left arm reaching across to brace raised rifle
      drawCapsule(buf, 17 + bx, 26 + by, 23 + bx, 28 + by, 2.6, TROOPER_SLATE);
      fillRect(buf, 21 + bx, 26 + by, 4, 4, TROOPER_SUIT[2]); // Gauntlet
      // Viewer-right arm tucked up supporting barrel
      drawCapsule(buf, 44 + bx, 26 + by, 37 + bx, 29 + by, 2.6, TROOPER_SLATE);
      fillRect(buf, 35 + bx, 27 + by, 4, 4, TROOPER_SUIT[2]);
      // Rifle raised horizontally to chest/shoulder height (tucked 2px so flash fits cleanly!)
      drawTrooperRifle(buf, 20 + bx, 26 + by, true);
      // Warm orange-yellow bounce light on right helmet cheek, pauldron & rifle edge
      tintPx(buf, 35 + hx, 12 + hy, 255, 214, 118, 0.55);
      tintPx(buf, 36 + hx, 14 + hy, 255, 194, 92, 0.5);
      tintPx(buf, 45 + bx, 21 + by, 255, 206, 98, 0.45);
      tintPx(buf, 46 + bx, 23 + by, 255, 186, 72, 0.55);
      tintPx(buf, 45 + bx, 26 + by, 255, 236, 150, 0.65);
    } else if (isHurt) {
      // Left arm thrown up defensively with crisp joint separation
      drawCapsule(buf, 16 + bx, 24 + by, 10 + bx, 20 + by, 2.5, TROOPER_SLATE);
      drawLine(buf, 14 + bx, 21 + by, 14 + bx, 26 + by, TROOPER_SUIT[0]);
      fillRect(buf, 8 + bx, 17 + by, 4, 4, TROOPER_SUIT[2]);
      setPx(buf, 9 + bx, 18 + by, STEEL[3]);
      // Right arm recoiling with rifle tilted low
      drawCapsule(buf, 44 + bx, 27 + by, 42 + bx, 35 + by, 2.5, TROOPER_SLATE);
      fillRect(buf, 40 + bx, 33 + by, 4, 4, TROOPER_SUIT[2]);
      drawTrooperRifle(buf, 26 + bx, 34 + by, false);
    } else {
      // Walk0 / Walk1 rifle sway (protruding boldly to viewer-right for unmistakable silhouette)
      const gunY = isWalk0 ? 31 : 32;
      // Left arm holding stock/grip
      drawCapsule(buf, 16 + bx, lShY + 6 + by, 22 + bx, gunY + 2, 2.6, TROOPER_SLATE);
      bevelRect(buf, 20 + bx, gunY, 4, 4, TROOPER_SUIT, false);
      // Right arm supporting foregrip
      drawCapsule(buf, 44 + bx, rShY + 6 + by, 40 + bx, gunY + 3, 2.6, TROOPER_SLATE);
      drawTrooperRifle(buf, 24 + bx, gunY, false);
      // Gauntlet fingers wrapping under fore-end
      bevelRect(buf, 38 + bx, gunY + 2, 4, 4, TROOPER_SUIT, false);
    }

    applySurfaceGrit(buf, 10, 6, 61);

    if (isHurt) {
      applyHurtFlash(buf, 'crimson');
      // Impact starburst spark on chest
      drawStarBurst(buf, 33 + bx, 27 + by, 6, 2.0, [
        [216, 42, 42],
        [255, 112, 82],
        [255, 222, 184],
        [255, 255, 255],
      ], 4);
    }

    // Crisp 1px dark outline pass
    applyOutline(buf, 10, 9, 14);

    // Bright un-outlined outer muzzle flash starburst on attack (fits cleanly inside x<=61)
    if (isAttack) {
      const fx = 48 + bx;
      const fy = 27 + by;
      drawStarBurst(buf, fx, fy, 10.5, 3.6, [
        [218, 52, 24],
        [255, 134, 28],
        [255, 232, 84],
        [255, 255, 242],
      ], 7.8);
      // Tiny glowing outer ember sparks
      setRGB(buf, fx + 9, fy - 7, 255, 200, 74);
      setRGB(buf, fx + 10, fy + 6, 255, 162, 52);
      setRGB(buf, fx + 5, fy - 11, 255, 236, 134);
      setRGB(buf, fx + 3, fy + 10, 255, 118, 36);
      setRGB(buf, fx - 5, fy - 8, 255, 214, 92);
    }

    return buf;
  }

  function drawTrooperDead() {
    const buf = createCanvas();

    // Spreading crimson blood pool on bottom floor (y=55..61)
    fillEllipse(buf, 26, 58.6, 19, 3.0, BLOOD[0]);
    fillEllipse(buf, 24, 58.4, 15, 2.4, BLOOD[1]);
    fillEllipse(buf, 22, 58.0, 10, 1.8, BLOOD[2]);
    fillEllipse(buf, 42, 59.3, 9, 1.9, BLOOD[0]);
    fillEllipse(buf, 41, 59.2, 6, 1.3, BLOOD[1]);
    // Glossy wet highlight specks
    setPx(buf, 17, 58, BLOOD[3]);
    setPx(buf, 18, 58, BLOOD[3]);
    setPx(buf, 27, 57, BLOOD[3]);
    setPx(buf, 12, 59, BLOOD[2]);

    // Dropped armored legs extending viewer-right (x=37..55, y=50..60)
    // Rear leg
    drawCapsule(buf, 37, 53, 50, 56, 3.0, dimRamp(TROOPER_SLATE, 0.78));
    bevelRect(buf, 50, 52, 5, 6, TROOPER_SUIT, false);
    fillRect(buf, 52, 53, 2, 4, TROOPER_SLATE[2]);
    // Front leg slightly bent at knee
    drawCapsule(buf, 36, 56, 44, 51, 3.2, TROOPER_SLATE);
    drawCapsule(buf, 44, 51, 51, 58, 3.1, TROOPER_SLATE);
    // Knee pad protruding up
    bevelRect(buf, 42, 49, 5, 4, TROOPER_CRIMSON, false);
    // Front boot flat on floor
    bevelRect(buf, 49, 56, 7, 5, TROOPER_SUIT, false);
    fillRect(buf, 50, 56, 5, 2, TROOPER_SLATE[3]);
    fillRect(buf, 55, 57, 2, 4, TROOPER_SUIT[0]);

    // Fallen armored torso lying flat (x=19..38, y=48..59)
    shadedPoly(
      buf,
      [
        [20, 49],
        [37, 50],
        [38, 58],
        [19, 58],
      ],
      TROOPER_SLATE
    );
    // Crimson chest accent & scuffed slash
    fillRect(buf, 26, 50, 3, 7, TROOPER_CRIMSON[2]);
    fillRect(buf, 27, 50, 1, 6, TROOPER_CRIMSON[3]);
    // Fallen dark bullet scorch/blood smear on chest
    fillEllipse(buf, 30, 53.5, 2.2, 1.8, BLOOD[0]);
    setPx(buf, 29, 53, BLOOD[3]);
    setPx(buf, 31, 54, BLOOD[2]);

    // Collapsed crimson shoulder pauldron facing up (y=47..53)
    shadedPoly(
      buf,
      [
        [20, 48],
        [27, 47],
        [28, 53],
        [19, 53],
      ],
      TROOPER_CRIMSON
    );
    fillRect(buf, 20, 51, 7, 2, TROOPER_SLATE[2]);
    setPx(buf, 23, 48, TROOPER_CRIMSON[4]);

    // Utility belt across waist (vertical band)
    fillRect(buf, 35, 50, 3, 9, LEATHER[1]);
    fillRect(buf, 35, 53, 3, 3, BRASS[2]);
    setPx(buf, 36, 54, LEATHER[0]);

    // Fallen helmet sideways on viewer-left (x=9..21, y=49..58)
    shadedEllipse(buf, 15, 54, 6.0, 5.2, TROOPER_SLATE, 13, 50);
    // Side crest
    fillRect(buf, 12, 48, 5, 2, TROOPER_CRIMSON[2]);
    // Cracked dark visor with jagged fracture + dying sparks
    fillRect(buf, 11, 53, 5, 4, TROOPER_SUIT[0]);
    setPx(buf, 12, 54, [154, 34, 18]);
    setPx(buf, 13, 55, [255, 118, 28]);
    // Crack slicing diagonally through visor & helmet
    setPx(buf, 12, 53, [14, 12, 16]);
    setPx(buf, 13, 54, [14, 12, 16]);
    setPx(buf, 14, 55, [14, 12, 16]);
    setPx(buf, 14, 56, [14, 12, 16]);
    setPx(buf, 15, 52, [14, 12, 16]);
    // Blood edge pooling under cheek
    fillRect(buf, 11, 57, 6, 2, BLOOD[1]);

    // Dropped steel rifle lying in foreground (x=14..34, y=58..61)
    fillRect(buf, 14, 58, 19, 3, STEEL[1]);
    fillRect(buf, 15, 58, 17, 1, STEEL[3]);
    fillRect(buf, 22, 59, 4, 2, TROOPER_SUIT[0]);
    fillRect(buf, 32, 58, 5, 2, STEEL[2]);
    setPx(buf, 36, 58, STEEL[4]);
    setPx(buf, 16, 58, STEEL[4]);

    applySurfaceGrit(buf, 8, 46, 61);
    applyOutline(buf, 10, 9, 14);
    return buf;
  }

  // =====================================================================
  // ENEMY 2: ENFORCER (walk0, walk1, attack, hurt, dead)
  // Heavy broad gunmetal/bronze-amber brute, hazard plates, plasma cannon
  // =====================================================================

  function drawHazardPlate(buf, x, y, w, h, flip) {
    // Bronze/gunmetal outer rim
    bevelRect(buf, x, y, w, h, GUNMETAL, false);
    for (let py = y + 1; py < y + h - 1; py++) {
      for (let px = x + 1; px < x + w - 1; px++) {
        const stripe = flip ? (px - x) - (py - y) : (px - x) + (py - y);
        const mod = ((stripe % 6) + 6) % 6;
        if (mod < 3) {
          // Bright hazard yellow-amber with top highlight
          setRGB(buf, px, py, py === y + 1 ? 255 : 234, py === y + 1 ? 218 : 178, 36);
        } else {
          setRGB(buf, px, py, 24, 24, 30);
        }
      }
    }
    // Corner bronze rivets
    setPx(buf, x + 1, y + 1, BRONZE[3]);
    setPx(buf, x + w - 2, y + 1, BRONZE[3]);
    setPx(buf, x + 1, y + h - 2, BRONZE[2]);
    setPx(buf, x + w - 2, y + h - 2, BRONZE[2]);
  }

  function drawEnforcerBoot(buf, cx, topY, footY, stepForward, sideSign) {
    const gmRamp = stepForward ? GUNMETAL : dimRamp(GUNMETAL, 0.78);
    const bzRamp = stepForward ? BRONZE : dimRamp(BRONZE, 0.78);
    const w = stepForward ? 11 : 10;
    const x0 = cx - Math.floor(w / 2);

    // Massive armored thigh pillar
    bevelRect(buf, x0, topY, w, 7, gmRamp, false);
    fillRect(buf, x0 + (sideSign < 0 ? 1 : w - 4), topY + 1, 3, 5, bzRamp[2]);
    setPx(buf, x0 + (sideSign < 0 ? 1 : w - 4), topY + 1, bzRamp[4]);

    // Heavy bronze knee shield
    const kneeY = topY + (stepForward ? 6 : 5);
    bevelRect(buf, x0 - 1, kneeY, w + 2, 5, bzRamp, false);
    fillRect(buf, x0 + 2, kneeY + 1, w - 4, 2, gmRamp[1]);
    setPx(buf, cx, kneeY + 2, CYAN_GLOW[2]); // Tiny knee hydraulic indicator

    // Wide hydraulic shin greave
    const shinY = kneeY + 5;
    const shinH = Math.max(4, footY - 5 - shinY);
    bevelRect(buf, x0, shinY, w, shinH + 1, gmRamp, false);
    fillRect(buf, x0 + 2, shinY, w - 4, shinH, gmRamp[3]);
    fillRect(buf, x0 + 4, shinY + 1, w - 8, shinH - 1, bzRamp[2]);

    // Stomping armored boot with bronze toe guard
    const bootX = x0 - 1;
    const bootW = w + 2;
    const bootTop = footY - 5;
    bevelRect(buf, bootX, bootTop, bootW, 4, gmRamp, false);
    bevelRect(buf, bootX + 1, bootTop + 1, bootW - 2, 3, bzRamp, false);
    // Split heavy steel tread sole firmly anchored to footY
    fillRect(buf, bootX, footY - 1, bootW, 2, GUNMETAL[0]);
    setPx(buf, bootX + 2, footY - 1, GUNMETAL[2]);
    setPx(buf, bootX + Math.floor(bootW / 2), footY - 1, GUNMETAL[2]);
    setPx(buf, bootX + bootW - 3, footY - 1, GUNMETAL[2]);
  }

  function drawPlasmaCannon(buf, cx, cy, firing) {
    // Massive arm-mounted heavy plasma cannon extending right (compact length so blast never clips!)
    // Back housing strapped to right forearm
    bevelRect(buf, cx, cy - 5, 8, 10, GUNMETAL, false);
    fillRect(buf, cx + 1, cy - 4, 6, 2, BRONZE[2]);
    setPx(buf, cx + 2, cy - 4, BRONZE[4]);

    // Main barrel shroud
    bevelRect(buf, cx + 6, cy - 4, 10, 8, GUNMETAL, false);
    // Bronze stabilizer bands
    fillRect(buf, cx + 6, cy - 4, 2, 8, BRONZE[2]);
    fillRect(buf, cx + 13, cy - 4, 2, 8, BRONZE[2]);
    setPx(buf, cx + 6, cy - 4, BRONZE[4]);
    setPx(buf, cx + 13, cy - 4, BRONZE[4]);

    // 3 glowing cyan plasma cooling coils
    const coilXs = [cx + 8, cx + 10, cx + 12];
    for (let i = 0; i < coilXs.length; i++) {
      const cTop = firing ? CYAN_GLOW[3] : CYAN_GLOW[2];
      const cMid = firing ? [245, 255, 255] : CYAN_GLOW[1];
      fillRect(buf, coilXs[i], cy - 2, 1, 5, cTop);
      setPx(buf, coilXs[i], cy, cMid);
      setPx(buf, coilXs[i], cy - 3, CYAN_GLOW[0]);
    }

    // Wide plasma muzzle collar
    bevelRect(buf, cx + 15, cy - 3, 3, 6, BRONZE, false);
    fillRect(buf, cx + 17, cy - 2, 1, 4, firing ? [255, 255, 255] : CYAN_GLOW[2]);
    setPx(buf, cx + 17, cy - 1, CYAN_GLOW[3]);
    // Lower cooling vent pipe
    fillRect(buf, cx + 4, cy + 4, 10, 2, GUNMETAL[1]);
    setPx(buf, cx + 6, cy + 4, GUNMETAL[3]);
    setPx(buf, cx + 11, cy + 4, GUNMETAL[3]);
  }

  function drawEnforcerStanding(pose) {
    const buf = createCanvas();
    const isWalk0 = pose === 'walk0';
    const isWalk1 = pose === 'walk1';
    const isAttack = pose === 'attack';
    const isHurt = pose === 'hurt';

    const bx = isWalk1 ? 1 : isHurt ? -2 : 0;
    const by = isWalk1 ? 1 : isAttack ? 1 : 0;

    // 1) Massive stomping legs anchored at y=61 (outline at y=62)
    if (isWalk0) {
      drawEnforcerBoot(buf, 42, 41, 60, false, 1);
      drawEnforcerBoot(buf, 20, 41, 61, true, -1);
    } else if (isWalk1) {
      drawEnforcerBoot(buf, 21, 41, 60, false, -1);
      drawEnforcerBoot(buf, 42, 41, 61, true, 1);
    } else if (isAttack) {
      drawEnforcerBoot(buf, 19, 41, 61, true, -1);
      drawEnforcerBoot(buf, 43, 41, 61, true, 1);
    } else {
      drawEnforcerBoot(buf, 18, 41, 61, true, -1);
      drawEnforcerBoot(buf, 42, 41, 61, false, 1);
    }

    // 2) Hydraulic pelvis & armored belt
    bevelRect(buf, 16 + bx, 36 + by, 30, 6, GUNMETAL, false);
    // Bronze hip armor flanks
    bevelRect(buf, 15 + bx, 37 + by, 8, 5, BRONZE, false);
    bevelRect(buf, 39 + bx, 37 + by, 8, 5, BRONZE, false);
    // Hazard-stripe heavy belt buckle
    drawHazardPlate(buf, 26 + bx, 36 + by, 10, 5, false);
    // Side hydraulic power cables
    drawLine(buf, 16 + bx, 34 + by, 15 + bx, 41 + by, GUNMETAL[0]);
    drawLine(buf, 46 + bx, 34 + by, 47 + bx, 41 + by, GUNMETAL[0]);

    // 3) Massive broad torso chassis (gunmetal + heavy bronze-amber plates)
    bevelRect(buf, 15 + bx, 18 + by, 32, 18, GUNMETAL, false);
    // Huge layered bronze pectoral armor plates
    shadedPoly(
      buf,
      [
        [15 + bx, 19 + by],
        [29 + bx, 19 + by],
        [29 + bx, 29 + by],
        [17 + bx, 31 + by],
        [14 + bx, 25 + by],
      ],
      BRONZE
    );
    shadedPoly(
      buf,
      [
        [33 + bx, 19 + by],
        [47 + bx, 19 + by],
        [48 + bx, 25 + by],
        [45 + bx, 31 + by],
        [33 + bx, 29 + by],
      ],
      BRONZE
    );
    // Rivets on chest slabs
    setPx(buf, 18 + bx, 21 + by, GUNMETAL[4]);
    setPx(buf, 26 + bx, 21 + by, GUNMETAL[4]);
    setPx(buf, 36 + bx, 21 + by, GUNMETAL[4]);
    setPx(buf, 44 + bx, 21 + by, GUNMETAL[4]);

    // Ribbed abdomen piston struts
    fillRect(buf, 20 + bx, 31 + by, 22, 5, GUNMETAL[0]);
    for (let px = 22; px <= 38; px += 4) {
      fillRect(buf, px + bx, 31 + by, 2, 5, GUNMETAL[3]);
      setPx(buf, px + bx, 31 + by, BRONZE[3]);
    }

    // Glowing cyan circular chest reactor core!
    fillEllipse(buf, 31 + bx, 26 + by, 4.2, 4.2, GUNMETAL[0]);
    fillEllipse(buf, 31 + bx, 26 + by, 3.2, 3.2, CYAN_GLOW[1]);
    fillEllipse(buf, 31 + bx, 26 + by, 2.1, 2.1, CYAN_GLOW[2]);
    setPx(buf, 30 + bx, 25 + by, CYAN_GLOW[3]);
    setPx(buf, 31 + bx, 25 + by, CYAN_GLOW[3]);
    // Amber framing ticks
    setPx(buf, 26 + bx, 26 + by, AMBER_GLOW[2]);
    setPx(buf, 36 + bx, 26 + by, AMBER_GLOW[2]);

    // 4) Shoulder-mounted hazard stripe pylons (iconic hulking silhouette!)
    const pylY = isWalk0 ? 9 : isWalk1 ? 10 : isHurt ? 11 : 10;
    drawHazardPlate(buf, 9 + bx, pylY + by, 11, 10, false);
    drawHazardPlate(buf, 42 + bx, pylY + by, 11, 10, true);
    // Heavy steel mounts tying pylons to pauldrons
    fillRect(buf, 11 + bx, pylY + 9 + by, 8, 2, GUNMETAL[2]);
    fillRect(buf, 43 + bx, pylY + 9 + by, 8, 2, GUNMETAL[2]);

    // 5) Massive overhanging shoulder pauldrons
    const shOff = isHurt ? -1 : 0;
    shadedPoly(
      buf,
      [
        [6 + bx, 20 + by + shOff],
        [11 + bx, 17 + by + shOff],
        [20 + bx, 17 + by + shOff],
        [20 + bx, 29 + by + shOff],
        [8 + bx, 30 + by + shOff],
      ],
      BRONZE
    );
    fillRect(buf, 7 + bx, 27 + by + shOff, 12, 3, GUNMETAL[2]);
    setPx(buf, 9 + bx, 28 + by + shOff, GUNMETAL[4]);
    setPx(buf, 15 + bx, 28 + by + shOff, GUNMETAL[4]);

    shadedPoly(
      buf,
      [
        [42 + bx, 17 + by - shOff],
        [51 + bx, 17 + by - shOff],
        [56 + bx, 20 + by - shOff],
        [54 + bx, 30 + by - shOff],
        [42 + bx, 29 + by - shOff],
      ],
      BRONZE
    );
    fillRect(buf, 43 + bx, 27 + by - shOff, 12, 3, GUNMETAL[2]);
    setPx(buf, 46 + bx, 28 + by - shOff, GUNMETAL[4]);
    setPx(buf, 52 + bx, 28 + by - shOff, GUNMETAL[4]);

    // 6) Heavy juggernaut collar gorget & domed helmet
    shadedPoly(
      buf,
      [
        [20 + bx, 15 + by],
        [42 + bx, 15 + by],
        [40 + bx, 20 + by],
        [22 + bx, 20 + by],
      ],
      GUNMETAL
    );
    const hx = bx + (isHurt ? -1 : 0);
    const hy = by + (isHurt ? -1 : 0);
    shadedEllipse(buf, 31 + hx, 11.5 + hy, 7.6, 6.8, GUNMETAL, 28 + hx, 7 + hy);
    // Bronze armored forehead crest plate
    shadedPoly(
      buf,
      [
        [28 + hx, 5 + hy],
        [34 + hx, 5 + hy],
        [35 + hx, 9 + hy],
        [27 + hx, 9 + hy],
      ],
      BRONZE
    );
    setPx(buf, 31 + hx, 6 + hy, BRONZE[4]);

    // Heavy recessed visor slot with glowing CYAN-ORANGE TWIN-EYE VISOR!
    fillRect(buf, 24 + hx, 10 + hy, 14, 4, GUNMETAL[0]);
    // Left eye (blazing cyan ring with amber-orange inner iris core)
    fillRect(buf, 25 + hx, 11 + hy, 5, 2, CYAN_GLOW[isAttack ? 3 : 2]);
    setPx(buf, 26 + hx, 11 + hy, CYAN_GLOW[3]);
    setPx(buf, 28 + hx, 12 + hy, AMBER_GLOW[2]);
    setPx(buf, 27 + hx, 12 + hy, AMBER_GLOW[isAttack ? 3 : 1]);
    // Center glowing orange bridge reticle
    fillRect(buf, 30 + hx, 11 + hy, 2, 2, AMBER_GLOW[1]);
    setPx(buf, 30 + hx, 11 + hy, AMBER_GLOW[3]);
    // Right eye (blazing cyan ring with amber-orange inner iris core)
    fillRect(buf, 32 + hx, 11 + hy, 5, 2, CYAN_GLOW[isAttack ? 3 : 2]);
    setPx(buf, 35 + hx, 11 + hy, CYAN_GLOW[3]);
    setPx(buf, 33 + hx, 12 + hy, AMBER_GLOW[2]);
    setPx(buf, 34 + hx, 12 + hy, AMBER_GLOW[isAttack ? 3 : 1]);

    if (isAttack) {
      // Intense visor flare bleed on attack
      fillRect(buf, 25 + hx, 10 + hy, 5, 1, CYAN_GLOW[1]);
      fillRect(buf, 32 + hx, 10 + hy, 5, 1, CYAN_GLOW[1]);
      setPx(buf, 31 + hx, 10 + hy, AMBER_GLOW[2]);
    }

    // Armored jaw grille
    bevelRect(buf, 25 + hx, 14 + hy, 12, 4, GUNMETAL, false);
    for (let gx = 27; gx <= 35; gx += 2) {
      fillRect(buf, gx + hx, 15 + hy, 1, 2, GUNMETAL[0]);
    }

    // 7) Left armored power-claw fist (viewer-left, padded cleanly inside canvas on hurt)
    const clawY = isWalk0 ? 33 : isWalk1 ? 35 : isHurt ? 27 : 34;
    const clawX = isHurt ? 10 + bx : 10 + bx;
    drawCapsule(buf, 12 + bx, 28 + by, clawX, clawY, 3.6, GUNMETAL);
    bevelRect(buf, clawX - 4, clawY - 1, 9, 7, BRONZE, false);
    fillRect(buf, clawX - 3, clawY + 4, 7, 2, GUNMETAL[0]);
    setPx(buf, clawX - 2, clawY, BRONZE[4]);
    setPx(buf, clawX + 1, clawY, BRONZE[4]);
    setPx(buf, clawX + 3, clawY + 1, CYAN_GLOW[2]); // Wrist dial

    // 8) Heavy plasma cannon (viewer-right, positioned clear of chest reactor!)
    if (isAttack) {
      drawPlasmaCannon(buf, 36 + bx, 26 + by, true);
      // Bright cyan-amber rim light across right pauldron, pylon, and helmet
      tintPx(buf, 52 + bx, 22 + by, 140, 248, 255, 0.55);
      tintPx(buf, 50 + bx, 16 + by, 255, 200, 96, 0.45);
      tintPx(buf, 37 + hx, 12 + hy, 120, 248, 255, 0.55);
      tintPx(buf, 47 + bx, 24 + by, 255, 210, 110, 0.45);
    } else if (isHurt) {
      drawPlasmaCannon(buf, 38 + bx, 35 + by, false);
    } else {
      const canY = isWalk0 ? 32 : 30;
      drawPlasmaCannon(buf, 38 + bx, canY, false);
    }

    applySurfaceGrit(buf, 10, 5, 61);

    if (isHurt) {
      applyHurtFlash(buf, 'amber');
      drawStarBurst(buf, 31 + bx, 26 + by, 7, 2.3, [
        [192, 86, 18],
        [255, 168, 48],
        [255, 232, 148],
        [255, 255, 255],
      ], 4.8);
    }

    // Crisp 1px dark outline
    applyOutline(buf, 10, 10, 16);

    // Un-outlined blazing cyan/amber plasma blast flash on attack (cleanly inside x<=61!)
    if (isAttack) {
      const fx = 52 + bx;
      const fy = 26 + by;
      // Outer amber-gold plasma shock flares
      drawStarBurst(buf, fx, fy, 7.8, 3.9, [
        [168, 72, 16],
        [248, 152, 28],
        [255, 218, 92],
        [255, 252, 216],
      ], 6.8);
      // Inner blazing electric cyan energy burst
      drawStarBurst(buf, fx, fy, 6.2, 2.7, [
        [22, 134, 178],
        [44, 218, 250],
        [168, 250, 255],
        [255, 255, 255],
      ], 5.0);
      // Floating crackling sparks
      setRGB(buf, fx + 8, fy - 7, 148, 248, 255);
      setRGB(buf, fx + 7, fy + 7, 255, 210, 88);
      setRGB(buf, fx - 3, fy - 9, 255, 188, 62);
      setRGB(buf, fx - 2, fy + 8, 96, 240, 255);
      setRGB(buf, fx + 9, fy - 1, 255, 255, 255);
    }

    return buf;
  }

  function drawEnforcerDead() {
    const buf = createCanvas();

    // Heavy collapsed pool: dark hydraulic oil/blood + glowing cyan plasma leak!
    fillEllipse(buf, 25, 58.6, 18, 2.9, BLOOD[0]);
    fillEllipse(buf, 23, 58.5, 13, 2.2, BLOOD[1]);
    fillEllipse(buf, 47, 59.5, 10, 2.1, [16, 56, 72]);
    fillEllipse(buf, 47, 59.3, 6.5, 1.3, CYAN_GLOW[1]);
    setPx(buf, 49, 59, CYAN_GLOW[3]);
    setPx(buf, 44, 60, CYAN_GLOW[2]);
    setPx(buf, 19, 58, BLOOD[2]);

    // Heavy armored legs collapsed right-back
    bevelRect(buf, 35, 51, 13, 6, dimRamp(GUNMETAL, 0.8), false);
    bevelRect(buf, 47, 50, 8, 8, BRONZE, false);
    fillRect(buf, 52, 51, 3, 7, GUNMETAL[0]);
    bevelRect(buf, 34, 54, 14, 5, GUNMETAL, false);
    fillRect(buf, 41, 54, 5, 5, BRONZE[2]);

    // Collapsed bulk chest armor heap (y=46..59)
    shadedPoly(
      buf,
      [
        [15, 48],
        [39, 48],
        [41, 58],
        [14, 58],
      ],
      BRONZE
    );
    fillRect(buf, 16, 55, 24, 3, GUNMETAL[1]);
    // Cracked sputtering cyan reactor core inside collapsed chest
    fillEllipse(buf, 29, 53.5, 4.0, 3.0, GUNMETAL[0]);
    fillEllipse(buf, 29, 53.5, 2.5, 1.9, CYAN_GLOW[1]);
    setPx(buf, 28, 53, CYAN_GLOW[3]);
    setPx(buf, 30, 54, CYAN_GLOW[0]);
    // Fracture crack across bronze plate
    drawLine(buf, 27, 49, 29, 52, [14, 12, 16]);
    drawLine(buf, 31, 55, 34, 58, [14, 12, 16]);

    // Toppled hazard-stripe shoulder pylon jutting up to y=44/45!
    drawHazardPlate(buf, 18, 45, 12, 7, false);
    // Right fallen pauldron cap
    shadedPoly(
      buf,
      [
        [32, 46],
        [41, 47],
        [41, 53],
        [31, 52],
      ],
      BRONZE
    );

    // Rolled juggernaut helmet on viewer-left (x=7..19, y=50..59)
    shadedEllipse(buf, 13, 55, 6.2, 5.2, GUNMETAL, 11, 51);
    fillRect(buf, 10, 50, 5, 2, BRONZE[2]);
    // Fractured flickering twin-eye visor
    fillRect(buf, 9, 54, 8, 3, GUNMETAL[0]);
    setPx(buf, 10, 55, CYAN_GLOW[2]);
    setPx(buf, 11, 55, AMBER_GLOW[1]);
    setPx(buf, 14, 55, [28, 60, 72]); // Dead right eye
    // Crack line
    setPx(buf, 12, 53, [12, 10, 14]);
    setPx(buf, 13, 54, [12, 10, 14]);
    setPx(buf, 13, 55, [12, 10, 14]);
    setPx(buf, 14, 56, [12, 10, 14]);

    // Broken plasma cannon along bottom right foreground (x=37..56, y=55..61)
    bevelRect(buf, 38, 56, 17, 5, GUNMETAL, false);
    fillRect(buf, 40, 56, 2, 5, BRONZE[2]);
    fillRect(buf, 52, 56, 3, 5, BRONZE[2]);
    setPx(buf, 44, 57, CYAN_GLOW[2]);
    setPx(buf, 46, 57, CYAN_GLOW[1]);
    setPx(buf, 48, 58, [22, 68, 82]); // Burnt coil

    applySurfaceGrit(buf, 9, 44, 61);
    applyOutline(buf, 10, 10, 16);
    return buf;
  }

  // =====================================================================
  // PICKUP 1: MEDKIT (compact grounded case ~28x24, bottom y=61/62)
  // =====================================================================

  function drawMedkit() {
    const buf = createCanvas();

    // Brushed steel carry handle arcing top center (y=38..42)
    fillRect(buf, 25, 39, 14, 2, STEEL[3]);
    fillRect(buf, 26, 38, 12, 1, STEEL[4]);
    fillRect(buf, 24, 40, 3, 3, STEEL[1]);
    fillRect(buf, 37, 40, 3, 3, STEEL[1]);
    setPx(buf, 25, 40, STEEL[3]);
    setPx(buf, 38, 40, STEEL[3]);
    // Clear inner hollow inside handle
    for (let x = 27; x <= 36; x++) {
      buf[41 * SIZE + x] = 0;
    }

    // White enamel hardcase body (x=18..45 -> 28px wide, y=42..61 -> 20px tall)
    bevelRect(buf, 18, 42, 28, 20, ENAMEL_WHITE, false);
    // 3/4 top lid highlight slab
    fillRect(buf, 19, 42, 26, 3, ENAMEL_WHITE[4]);
    fillRect(buf, 20, 42, 24, 1, ENAMEL_WHITE[4]);
    // Crisp dark enamel lid seam groove
    fillRect(buf, 18, 45, 28, 1, ENAMEL_WHITE[0]);
    fillRect(buf, 19, 46, 26, 1, ENAMEL_WHITE[1]);

    // Twin industrial snap latches straddling seam
    bevelRect(buf, 21, 44, 4, 4, STEEL, false);
    bevelRect(buf, 39, 44, 4, 4, STEEL, false);
    setPx(buf, 22, 46, STEEL[0]);
    setPx(buf, 40, 46, STEEL[0]);

    // Grounded lower bevel shadow & corner bumper guards
    fillRect(buf, 19, 59, 26, 2, ENAMEL_WHITE[1]);
    fillRect(buf, 18, 61, 28, 1, ENAMEL_WHITE[0]);
    // Steel corner bumpers
    fillRect(buf, 18, 42, 2, 2, STEEL[2]);
    fillRect(buf, 44, 42, 2, 2, STEEL[2]);
    fillRect(buf, 18, 59, 2, 3, STEEL[1]);
    fillRect(buf, 44, 59, 2, 3, STEEL[1]);
    setPx(buf, 18, 42, STEEL[4]);

    // Bright bold red medical cross centered on front face (cx=31.5, cy=53)
    // Vertical bar: x=30..33 (4px), y=48..58 (11px)
    // Horizontal bar: x=26..37 (12px), y=51..54 (4px)
    fillRect(buf, 30, 48, 4, 11, MED_RED[2]);
    fillRect(buf, 26, 51, 12, 4, MED_RED[2]);
    // Deep crimson bottom-right bevel shadow on cross
    fillRect(buf, 33, 49, 1, 10, MED_RED[0]);
    fillRect(buf, 30, 58, 4, 1, MED_RED[0]);
    fillRect(buf, 37, 52, 1, 3, MED_RED[0]);
    fillRect(buf, 26, 54, 4, 1, MED_RED[0]);
    fillRect(buf, 34, 54, 4, 1, MED_RED[0]);
    // Crisp specular highlight on top-left edges of cross
    fillRect(buf, 30, 48, 3, 1, MED_RED[3]);
    fillRect(buf, 26, 51, 4, 1, MED_RED[3]);
    fillRect(buf, 26, 52, 1, 2, MED_RED[3]);
    setPx(buf, 30, 49, MED_RED[3]);

    // Crisp dark enamel outline
    applyOutline(buf, 14, 16, 22);
    return buf;
  }

  // =====================================================================
  // PICKUP 2: AMMO CRATE (~28x22px with brass bullets peeking top, y=61/62)
  // =====================================================================

  function drawAmmo() {
    const buf = createCanvas();

    // Recessed dark cavity shadow behind peeking brass cartridges
    fillRect(buf, 19, 43, 26, 4, OLIVE[0]);

    // 5 upright brass cartridges peeking across top rim!
    const bulletXs = [21, 26, 31, 36, 41];
    for (let i = 0; i < bulletXs.length; i++) {
      const bx = bulletXs[i];
      // Brass shell casing
      fillRect(buf, bx, 42, 3, 3, BRASS[1]);
      fillRect(buf, bx + 1, 42, 1, 3, BRASS[3]);
      fillRect(buf, bx + 2, 42, 1, 3, BRASS[0]);
      // Pointed copper-jacketed bullet tip
      fillRect(buf, bx, 41, 3, 1, COPPER[1]);
      setPx(buf, bx + 1, 40, COPPER[3]);
      setPx(buf, bx + 1, 41, COPPER[2]);
      setPx(buf, bx, 41, COPPER[2]);
      setPx(buf, bx + 2, 41, COPPER[0]);
    }

    // Military olive-steel ammo crate body (x=18..45 -> 28px wide, y=44..61 -> 18px tall)
    bevelRect(buf, 18, 44, 28, 18, OLIVE, false);
    // Heavy steel top lip rim framing bullets
    fillRect(buf, 18, 44, 28, 2, OLIVE[3]);
    fillRect(buf, 19, 44, 26, 1, OLIVE[4]);
    fillRect(buf, 18, 46, 28, 1, OLIVE[0]);

    // Ribbed embossed vertical casing ribs
    const ribXs = [22, 31, 40];
    for (let i = 0; i < ribXs.length; i++) {
      const rx = ribXs[i];
      fillRect(buf, rx, 47, 1, 13, OLIVE[3]);
      fillRect(buf, rx + 1, 47, 1, 13, OLIVE[0]);
      setPx(buf, rx, 47, OLIVE[4]);
    }

    // Side latch clasps & reinforcement handles
    fillRect(buf, 17, 48, 1, 5, STEEL[2]);
    fillRect(buf, 46, 48, 1, 5, STEEL[2]);
    setPx(buf, 17, 48, STEEL[4]);
    setPx(buf, 46, 48, STEEL[4]);

    // Gold military stencil stripe band across front middle (y=52..55)
    fillRect(buf, 19, 52, 26, 4, GOLD[0]);
    fillRect(buf, 19, 52, 26, 3, GOLD[2]);
    fillRect(buf, 19, 52, 26, 1, GOLD[3]);
    // Crisp stenciled military hazard bars & twin bracket dashes (clean non-text look)
    fillRect(buf, 21, 52, 1, 4, OLIVE[0]);
    fillRect(buf, 24, 53, 3, 1, OLIVE[0]);
    fillRect(buf, 29, 52, 1, 4, OLIVE[0]);
    fillRect(buf, 31, 52, 2, 4, GOLD[3]);
    fillRect(buf, 34, 52, 1, 4, OLIVE[0]);
    fillRect(buf, 37, 53, 3, 1, OLIVE[0]);
    fillRect(buf, 42, 52, 1, 4, OLIVE[0]);

    // Bottom steel skid strip & corner rivets
    fillRect(buf, 18, 60, 28, 2, OLIVE[0]);
    setPx(buf, 20, 48, STEEL[3]);
    setPx(buf, 43, 48, STEEL[3]);
    setPx(buf, 20, 58, STEEL[3]);
    setPx(buf, 43, 58, STEEL[3]);

    // Subtle olive steel grit wear
    applySurfaceGrit(buf, 8, 44, 61);
    applyOutline(buf, 12, 16, 12);
    return buf;
  }

  // =====================================================================
  // PICKUP 3: TREASURE (Gold/amber citadel chalice + cyan core, y=34..58)
  // =====================================================================

  function drawTreasure() {
    const buf = createCanvas();

    // Ornate gold stepped pedestal base (y=54..58)
    bevelRect(buf, 24, 56, 16, 3, GOLD, false);
    bevelRect(buf, 26, 54, 12, 2, GOLD, false);
    fillRect(buf, 25, 57, 14, 1, GOLD[1]);
    fillRect(buf, 27, 54, 10, 1, GOLD[4]);

    // Ringed ornate stem (y=49..54)
    bevelRect(buf, 29, 50, 6, 4, GOLD, false);
    fillRect(buf, 28, 51, 8, 2, GOLD[3]);
    fillRect(buf, 31, 51, 2, 2, CYAN_GLOW[2]); // Embedded center aqua jewel
    setPx(buf, 31, 51, CYAN_GLOW[3]);

    // Flared gold citadel cup cradle (y=43..50)
    shadedPoly(
      buf,
      [
        [22, 43],
        [41, 43],
        [37, 50],
        [26, 50],
      ],
      GOLD
    );
    // Decorative dark amber engraving band across cup
    fillRect(buf, 25, 46, 13, 1, GOLD[0]);
    setPx(buf, 27, 46, GOLD[4]);
    setPx(buf, 31, 46, GOLD[4]);
    setPx(buf, 35, 46, GOLD[4]);
    // Deep recessed dark-cyan rim inside chalice bowl
    fillRect(buf, 24, 43, 15, 2, GOLD[0]);
    fillRect(buf, 25, 43, 13, 1, CYAN_GLOW[0]);
    setPx(buf, 23, 43, GOLD[4]);
    setPx(buf, 40, 43, GOLD[4]);

    // Sculpted flanking gold crown prongs reaching around the floating crystal
    shadedPoly(
      buf,
      [
        [21, 39],
        [24, 41],
        [25, 46],
        [22, 45],
      ],
      GOLD
    );
    setPx(buf, 21, 39, GOLD[4]);
    setPx(buf, 22, 40, GOLD[4]);

    shadedPoly(
      buf,
      [
        [42, 39],
        [39, 41],
        [38, 46],
        [41, 45],
      ],
      GOLD
    );
    setPx(buf, 42, 39, GOLD[4]);
    setPx(buf, 41, 40, GOLD[3]);

    // Radiant glowing cyan crystal core hovering at center (x=27..36, y=33..45)
    shadedPoly(
      buf,
      [
        [31.5, 33],
        [36.8, 39],
        [31.5, 45],
        [26.2, 39],
      ],
      CYAN_GLOW
    );
    // Faceted interior diamond planes for jewel-like crispness
    fillPoly(
      buf,
      [
        [31.5, 34],
        [34.5, 39],
        [31.5, 43.5],
        [28.5, 39],
      ],
      CYAN_GLOW[2]
    );
    // Top-left bright aqua/white specular facet
    fillPoly(
      buf,
      [
        [31.5, 34],
        [31.5, 39],
        [28.5, 39],
      ],
      CYAN_GLOW[3]
    );
    // Deep teal lower-right facet shadow
    fillPoly(
      buf,
      [
        [34.5, 39],
        [31.5, 43.5],
        [31.5, 39],
      ],
      CYAN_GLOW[0]
    );
    // Pure white glint core
    fillRect(buf, 30, 37, 2, 2, [255, 255, 255]);
    setPx(buf, 31, 35, [255, 255, 255]);
    // Golden bounce reflections onto inner tips of prongs
    setPx(buf, 24, 41, CYAN_GLOW[2]);
    setPx(buf, 39, 41, CYAN_GLOW[2]);

    // Crisp dark bronze outline around chalice & core silhouette
    applyOutline(buf, 28, 18, 10);

    // Subtle crisp floating halo / twinkle motes (opaque glowing pixels, un-outlined)
    setRGB(buf, 31, 29, 255, 246, 174);
    setRGB(buf, 32, 30, 176, 252, 255);
    setRGB(buf, 20, 33, 255, 232, 118);
    setRGB(buf, 43, 33, 148, 248, 255);
    setRGB(buf, 17, 42, 148, 248, 255);
    setRGB(buf, 46, 42, 255, 224, 102);
    setRGB(buf, 21, 51, 255, 212, 86);
    setRGB(buf, 43, 51, 255, 212, 86);
    // Tiny top diamond cross gleam at (31, 27)
    setRGB(buf, 25, 34, 216, 255, 255);
    setRGB(buf, 38, 34, 216, 255, 255);

    return buf;
  }

  function generateAll() {
    return {
      enemies: {
        trooper: {
          walk0: drawTrooperStanding('walk0'),
          walk1: drawTrooperStanding('walk1'),
          attack: drawTrooperStanding('attack'),
          hurt: drawTrooperStanding('hurt'),
          dead: drawTrooperDead(),
        },
        enforcer: {
          walk0: drawEnforcerStanding('walk0'),
          walk1: drawEnforcerStanding('walk1'),
          attack: drawEnforcerStanding('attack'),
          hurt: drawEnforcerStanding('hurt'),
          dead: drawEnforcerDead(),
        },
      },
      pickups: {
        medkit: drawMedkit(),
        ammo: drawAmmo(),
        treasure: drawTreasure(),
      },
    };
  }

  return { generateAll };
})();
