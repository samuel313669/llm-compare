(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});
  const TEX_SIZE = (Game.Config && Game.Config.TEX_SIZE) || 64;

  const clamp = Game.clamp || function (v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  };

  // =========================================================================
  // Pixel Buffer & Deterministic Retro Drawing Primitives
  // =========================================================================

  function createBuffer(width, height) {
    return {
      width: width,
      height: height,
      rgba: new Uint8ClampedArray(width * height * 4)
    };
  }

  function setPx(buf, x, y, r, g, b, a) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= buf.width || iy >= buf.height) return;
    const idx = (iy * buf.width + ix) << 2;
    const d = buf.rgba;
    d[idx] = clamp(r | 0, 0, 255);
    d[idx + 1] = clamp(g | 0, 0, 255);
    d[idx + 2] = clamp(b | 0, 0, 255);
    d[idx + 3] = a === undefined ? 255 : clamp(a | 0, 0, 255);
  }

  function getAlpha(buf, x, y) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= buf.width || iy >= buf.height) return 0;
    return buf.rgba[((iy * buf.width + ix) << 2) + 3];
  }

  // Blend color onto existing opaque pixel (preserves alpha=0 transparency)
  function blendPx(buf, x, y, r, g, b, weight) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= buf.width || iy >= buf.height) return;
    const idx = (iy * buf.width + ix) << 2;
    const d = buf.rgba;
    if (d[idx + 3] === 0) return;
    const inv = 1 - weight;
    d[idx] = clamp(Math.round(d[idx] * inv + r * weight), 0, 255);
    d[idx + 1] = clamp(Math.round(d[idx + 1] * inv + g * weight), 0, 255);
    d[idx + 2] = clamp(Math.round(d[idx + 2] * inv + b * weight), 0, 255);
  }

  function fillRect(buf, x, y, w, h, r, g, b, a) {
    const x0 = Math.max(0, x | 0);
    const y0 = Math.max(0, y | 0);
    const x1 = Math.min(buf.width, (x + w) | 0);
    const y1 = Math.min(buf.height, (y + h) | 0);
    const alpha = a === undefined ? 255 : clamp(a | 0, 0, 255);
    const cr = clamp(r | 0, 0, 255);
    const cg = clamp(g | 0, 0, 255);
    const cb = clamp(b | 0, 0, 255);
    const d = buf.rgba;
    for (let py = y0; py < y1; py++) {
      let idx = (py * buf.width + x0) << 2;
      for (let px = x0; px < x1; px++) {
        d[idx] = cr;
        d[idx + 1] = cg;
        d[idx + 2] = cb;
        d[idx + 3] = alpha;
        idx += 4;
      }
    }
  }

  function strokeRect(buf, x, y, w, h, r, g, b, a) {
    if (w <= 0 || h <= 0) return;
    fillRect(buf, x, y, w, 1, r, g, b, a);
    fillRect(buf, x, y + h - 1, w, 1, r, g, b, a);
    fillRect(buf, x, y, 1, h, r, g, b, a);
    fillRect(buf, x + w - 1, y, 1, h, r, g, b, a);
  }

  function fillCircle(buf, cx, cy, radius, r, g, b, a) {
    const r2 = radius * radius;
    const x0 = Math.floor(cx - radius);
    const x1 = Math.ceil(cx + radius);
    const y0 = Math.floor(cy - radius);
    const y1 = Math.ceil(cy + radius);
    for (let py = y0; py <= y1; py++) {
      const dy = py - cy;
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx;
        if (dx * dx + dy * dy <= r2) {
          setPx(buf, px, py, r, g, b, a);
        }
      }
    }
  }

  function fillEllipse(buf, cx, cy, rx, ry, r, g, b, a) {
    if (rx <= 0 || ry <= 0) return;
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    const invRx2 = 1 / (rx * rx);
    const invRy2 = 1 / (ry * ry);
    for (let py = y0; py <= y1; py++) {
      const dy = py - cy;
      const ny = dy * dy * invRy2;
      for (let px = x0; px <= x1; px++) {
        const dx = px - cx;
        if (dx * dx * invRx2 + ny <= 1.0) {
          setPx(buf, px, py, r, g, b, a);
        }
      }
    }
  }

  function drawLine(buf, x0, y0, x1, y1, r, g, b, a) {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      setPx(buf, ix0, iy0, r, g, b, a);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err << 1;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  function drawThickLine(buf, x0, y0, x1, y1, thickness, r, g, b, a) {
    const rad = Math.max(0, (thickness - 1) * 0.5);
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    while (true) {
      if (thickness <= 1) {
        setPx(buf, ix0, iy0, r, g, b, a);
      } else if (thickness === 2) {
        fillRect(buf, ix0, iy0, 2, 2, r, g, b, a);
      } else {
        fillCircle(buf, ix0, iy0, rad, r, g, b, a);
      }
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err << 1;
      if (e2 > -dy) {
        err -= dy;
        ix0 += sx;
      }
      if (e2 < dx) {
        err += dx;
        iy0 += sy;
      }
    }
  }

  // Crisp retro 5x7 (variable-width for 'I') pixel font bitmap
  const PIXEL_FONT = {
    E: [
      '11111',
      '10000',
      '10000',
      '11110',
      '10000',
      '10000',
      '11111'
    ],
    X: [
      '10001',
      '10001',
      '01010',
      '00100',
      '01010',
      '10001',
      '10001'
    ],
    I: [
      '111',
      '010',
      '010',
      '010',
      '010',
      '010',
      '111'
    ],
    T: [
      '11111',
      '00100',
      '00100',
      '00100',
      '00100',
      '00100',
      '00100'
    ]
  };

  function drawPixelText(buf, text, startX, startY, scale, r, g, b, a, gapPx) {
    const s = scale || 1;
    const gap = gapPx === undefined ? s : gapPx;
    let cursorX = startX;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i].toUpperCase();
      const glyph = PIXEL_FONT[ch];
      if (!glyph) {
        cursorX += 3 * s + gap;
        continue;
      }
      const cols = glyph[0].length;
      for (let gy = 0; gy < glyph.length; gy++) {
        const row = glyph[gy];
        for (let gx = 0; gx < cols; gx++) {
          if (row[gx] === '1') {
            fillRect(buf, cursorX + gx * s, startY + gy * s, s, s, r, g, b, a);
          }
        }
      }
      cursorX += cols * s + gap;
    }
  }

  // Add crisp 1px dark silhouette outline around opaque sprite regions
  function addOutline(buf, r, g, b) {
    const w = buf.width;
    const h = buf.height;
    const marks = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (getAlpha(buf, x, y) !== 0) continue;
        if (
          getAlpha(buf, x - 1, y) > 0 ||
          getAlpha(buf, x + 1, y) > 0 ||
          getAlpha(buf, x, y - 1) > 0 ||
          getAlpha(buf, x, y + 1) > 0
        ) {
          marks[y * w + x] = 1;
        }
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (marks[y * w + x]) {
          setPx(buf, x, y, r, g, b, 255);
        }
      }
    }
  }

  // Apply bright white/crimson hit flash to a sprite buffer (for _hurt frames)
  function applyHitFlash(buf) {
    const w = buf.width;
    const h = buf.height;
    const d = buf.rgba;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) << 2;
        if (d[idx + 3] === 0) continue;
        // Detect silhouette edge for fiery crimson rim vs blazing white core
        const isEdge =
          getAlpha(buf, x - 1, y) === 0 ||
          getAlpha(buf, x + 1, y) === 0 ||
          getAlpha(buf, x, y - 1) === 0 ||
          getAlpha(buf, x, y + 1) === 0;
        if (isEdge) {
          d[idx] = 255;
          d[idx + 1] = 74;
          d[idx + 2] = 64;
        } else {
          const lum = (d[idx] * 0.3 + d[idx + 1] * 0.59 + d[idx + 2] * 0.11) / 255;
          // Bright white-red flash preserving slight silhouette contrast
          d[idx] = clamp(Math.round(235 + lum * 20), 0, 255);
          d[idx + 1] = clamp(Math.round(118 + lum * 134), 0, 255);
          d[idx + 2] = clamp(Math.round(110 + lum * 138), 0, 255);
        }
      }
    }
  }

  // Guarantee strict binary alpha (0 or 255) for sprite buffers
  function finalizeSprite(buf) {
    const d = buf.rgba;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) {
        d[i] = 0;
        d[i + 1] = 0;
        d[i + 2] = 0;
        d[i + 3] = 0;
      } else {
        d[i + 3] = 255;
      }
    }
    return {
      width: buf.width,
      height: buf.height,
      rgba: buf.rgba,
      pixels: Game.rgbaToUint32(buf.rgba)
    };
  }

  function finalizeWall(id, name, miniColor, buf) {
    return {
      id: id,
      name: name,
      miniColor: miniColor,
      rgba: buf.rgba,
      pixels: Game.rgbaToUint32(buf.rgba)
    };
  }

  // =========================================================================
  // WALL TEXTURES (64x64, seamlessly tileable, high-contrast retro pixel art)
  // =========================================================================

  // Wall 1: Red Brick Dungeon Wall
  function buildRedBrickWall() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);
    const rng = Game.createRng(10101);
    const rowH = 16;
    const brickW = 32;

    // Pre-generate brick base tints for 4 rows x 2 bricks per row
    const brickPalette = [];
    for (let r = 0; r < 4; r++) {
      brickPalette[r] = [];
      for (let c = 0; c < 2; c++) {
        const shift = (rng() - 0.5) * 34;
        const warm = (rng() - 0.5) * 14;
        brickPalette[r][c] = [
          clamp(Math.round(154 + shift + warm), 112, 186),
          clamp(Math.round(54 + shift * 0.45), 36, 78),
          clamp(Math.round(42 + shift * 0.35), 28, 62)
        ];
      }
    }

    for (let y = 0; y < TEX_SIZE; y++) {
      const row = (y / rowH) | 0;
      const ly = y - row * rowH;
      const stagger = (row & 1) ? 16 : 0;

      for (let x = 0; x < TEX_SIZE; x++) {
        const sx = (x + stagger) & 63;
        const col = (sx / brickW) | 0;
        const lx = sx - col * brickW;
        const n = (rng() - 0.5) * 18;

        // 2px dark recessed mortar joints
        const isHJoint = ly < 2;
        const isVJoint = lx < 2;
        if (isHJoint || isVJoint) {
          const depth = (ly === 0 || lx === 0) ? -6 : 6;
          const mr = 38 + depth + n * 0.5;
          const mg = 31 + depth + n * 0.45;
          const mb = 29 + depth + n * 0.45;
          setPx(buf, x, y, mr, mg, mb, 255);
          continue;
        }

        const base = brickPalette[row][col];
        let br = base[0] + n;
        let bg = base[1] + n * 0.55;
        let bb = base[2] + n * 0.5;

        // Subtle horizontal striated clay grain
        const grain = Math.sin(ly * 1.15 + col * 2.1 + row * 1.7) * 5;
        br += grain;
        bg += grain * 0.4;

        // Beveled 3D top-left highlight & bottom-right shadow
        if (ly === 2) {
          br += 30; bg += 18; bb += 14;
        } else if (ly === 3) {
          br += 12; bg += 7; bb += 5;
        }
        if (lx === 2) {
          br += 22; bg += 13; bb += 10;
        }
        if (ly === rowH - 1) {
          br -= 38; bg -= 20; bb -= 16;
        } else if (ly === rowH - 2) {
          br -= 14; bg -= 8; bb -= 6;
        }
        if (lx === brickW - 1) {
          br -= 30; bg -= 16; bb -= 14;
        }

        // Occasional chipped stone pits
        if (rng() < 0.035) {
          br -= 26; bg -= 14; bb -= 12;
        } else if (rng() < 0.02) {
          br += 20; bg += 12; bb += 10;
        }

        // Floor & ceiling ambient dungeon grime
        if (y < 4) {
          const f = (4 - y) * 6;
          br -= f; bg -= f * 0.6; bb -= f * 0.5;
        } else if (y > 58) {
          const f = (y - 58) * 7;
          br -= f; bg -= f * 0.6; bb -= f * 0.5;
        }

        setPx(buf, x, y, br, bg, bb, 255);
      }
    }

    // Subtle weathering hairline cracks across a few bricks
    const cracks = [
      [10, 4, 14, 9], [14, 9, 13, 14],
      [42, 20, 46, 25], [46, 25, 50, 29],
      [22, 36, 25, 42], [25, 42, 23, 46],
      [54, 52, 51, 58]
    ];
    for (let i = 0; i < cracks.length; i++) {
      const c = cracks[i];
      drawLine(buf, c[0], c[1], c[2], c[3], 42, 22, 20, 255);
      drawLine(buf, c[0] + 1, c[1], c[2] + 1, c[3], 178, 86, 68, 255);
    }

    return finalizeWall(1, 'Red Brick', '#a64438', buf);
  }

  // Wall 2: Mossy Dungeon Cobblestone Wall
  function buildMossyStoneWall() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);
    const rng = Game.createRng(20202);

    // 4 ashlar rows with varied block widths summing cleanly to 64
    const rows = [
      { y0: 0, h: 15, widths: [24, 18, 22] },
      { y0: 15, h: 17, widths: [14, 28, 22] },
      { y0: 32, h: 16, widths: [26, 20, 18] },
      { y0: 48, h: 16, widths: [18, 24, 22] }
    ];

    // Precompute block colors and edges
    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      let curX = 0;
      for (let b = 0; b < row.widths.length; b++) {
        const bw = row.widths[b];
        const shade = (rng() - 0.5) * 28;
        const cool = (rng() - 0.5) * 10;
        const baseR = 96 + shade - cool * 0.4;
        const baseG = 108 + shade;
        const baseB = 114 + shade + cool * 0.6;

        for (let ly = 0; ly < row.h; ly++) {
          const y = row.y0 + ly;
          for (let lx = 0; lx < bw; lx++) {
            const x = curX + lx;
            const n = (rng() - 0.5) * 16;

            // Deep dark crevices (2px mortar + slight chipped corners)
            const cornerChip =
              (lx <= 2 && ly <= 2) ||
              (lx >= bw - 2 && ly <= 2) ||
              (lx <= 2 && ly >= row.h - 2) ||
              (lx >= bw - 2 && ly >= row.h - 2);
            const isCrevice = ly < 2 || lx < 2 || (cornerChip && rng() < 0.45);

            if (isCrevice) {
              setPx(buf, x, y, 24 + n * 0.4, 30 + n * 0.4, 32 + n * 0.4, 255);
              continue;
            }

            let sr = baseR + n;
            let sg = baseG + n;
            let sb = baseB + n;

            // Chiseled stone bevel highlights and deep undersides
            if (ly === 2 || ly === 3) {
              const boost = ly === 2 ? 32 : 14;
              sr += boost; sg += boost; sb += boost + 2;
            }
            if (lx === 2) {
              sr += 24; sg += 24; sb += 26;
            }
            if (ly === row.h - 1) {
              sr -= 36; sg -= 36; sb -= 34;
            } else if (ly === row.h - 2) {
              sr -= 16; sg -= 16; sb -= 15;
            }
            if (lx === bw - 1) {
              sr -= 30; sg -= 30; sb -= 28;
            }

            // Chisel marks & pitting
            if (rng() < 0.045) {
              sr -= 22; sg -= 22; sb -= 20;
            } else if (rng() < 0.025) {
              sr += 18; sg += 18; sb += 20;
            }

            setPx(buf, x, y, sr, sg, sb, 255);
          }
        }
        curX += bw;
      }
    }

    // Add organic pixel-art dungeon moss creeping along crevices and bottom edge
    function drawMossCluster(cx, cy, rx, ry, density) {
      for (let py = Math.floor(cy - ry); py <= Math.ceil(cy + ry); py++) {
        for (let px = Math.floor(cx - rx); px <= Math.ceil(cx + rx); px++) {
          const dx = (px - cx) / rx;
          const dy = (py - cy) / ry;
          const dist = dx * dx + dy * dy;
          if (dist > 1.0) continue;
          const prob = (1.0 - dist * 0.72) * density;
          if (rng() > prob) continue;
          const wx = ((px % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
          const wy = clamp(py, 0, TEX_SIZE - 1);
          const tone = rng();
          if (tone < 0.34) {
            setPx(buf, wx, wy, 42, 76, 38, 255);
          } else if (tone < 0.72) {
            setPx(buf, wx, wy, 63, 109, 59, 255);
          } else if (tone < 0.92) {
            setPx(buf, wx, wy, 85, 140, 68, 255);
          } else {
            setPx(buf, wx, wy, 108, 162, 82, 255);
          }
        }
      }
    }

    // Crevice moss patches hanging from mortar seams
    drawMossCluster(14, 16, 7, 4, 0.9);
    drawMossCluster(42, 16, 8, 5, 0.85);
    drawMossCluster(26, 33, 9, 4, 0.85);
    drawMossCluster(56, 33, 6, 5, 0.85);
    drawMossCluster(18, 49, 7, 4, 0.9);
    drawMossCluster(44, 49, 8, 5, 0.9);

    // Damp moss creeping up along the bottom edge
    for (let x = 0; x < TEX_SIZE; x += 5) {
      const h = 4 + Math.floor(rng() * 7);
      drawMossCluster(x, 62, 4.5, h, 0.92);
    }

    return finalizeWall(2, 'Mossy Stone', '#6b7770', buf);
  }

  // Wall 3: Riveted Steel Bunker Wall
  function buildSteelBunkerWall() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);
    const rng = Game.createRng(30303);

    // Base dark metallic plate background with subtle sheen gradient
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const diag = Math.sin(((x + y * 0.7) / TEX_SIZE) * Math.PI * 2) * 11;
        const brush = (rng() - 0.5) * 9;
        const r = 82 + diag + brush;
        const g = 94 + diag + brush;
        const b = 108 + diag + brush;
        setPx(buf, x, y, r, g, b, 255);
      }
    }

    // Draw 4 riveted steel armor plates (2 columns x 2 rows in upper 46px)
    const plates = [
      { x: 1, y: 2, w: 30, h: 20 },
      { x: 33, y: 2, w: 30, h: 20 },
      { x: 1, y: 24, w: 30, h: 21 },
      { x: 33, y: 24, w: 30, h: 21 }
    ];

    // Deep recessed plate seam grid
    fillRect(buf, 0, 0, 64, 2, 28, 34, 42, 255);
    fillRect(buf, 0, 22, 64, 2, 26, 32, 40, 255);
    fillRect(buf, 0, 45, 64, 3, 24, 28, 36, 255);
    fillRect(buf, 0, 0, 1, 46, 26, 32, 40, 255);
    fillRect(buf, 31, 0, 2, 46, 26, 32, 40, 255);
    fillRect(buf, 63, 0, 1, 46, 26, 32, 40, 255);

    function drawRivet(cx, cy) {
      fillRect(buf, cx - 1, cy - 1, 3, 3, 44, 52, 62, 255);
      setPx(buf, cx - 1, cy - 1, 174, 190, 208, 255);
      setPx(buf, cx, cy - 1, 136, 150, 166, 255);
      setPx(buf, cx - 1, cy, 130, 144, 160, 255);
      setPx(buf, cx, cy, 98, 112, 128, 255);
      setPx(buf, cx + 1, cy + 1, 22, 26, 34, 255);
    }

    for (let i = 0; i < plates.length; i++) {
      const p = plates[i];
      // Metallic top-left specular bevel & bottom-right deep shadow
      fillRect(buf, p.x, p.y, p.w, 1, 144, 160, 178, 255);
      fillRect(buf, p.x, p.y, 1, p.h, 132, 148, 166, 255);
      fillRect(buf, p.x, p.y + p.h - 1, p.w, 1, 38, 46, 56, 255);
      fillRect(buf, p.x + p.w - 1, p.y, 1, p.h, 42, 50, 60, 255);

      // Corner bolts/rivets
      drawRivet(p.x + 3, p.y + 3);
      drawRivet(p.x + p.w - 4, p.y + 3);
      drawRivet(p.x + 3, p.y + p.h - 4);
      drawRivet(p.x + p.w - 4, p.y + p.h - 4);
    }

    // Recessed armored vent slits in upper plates for unmistakable silhouette
    for (let col = 0; col < 2; col++) {
      const vx = col === 0 ? 9 : 41;
      fillRect(buf, vx, 7, 14, 10, 34, 40, 48, 255);
      strokeRect(buf, vx, 7, 14, 10, 120, 134, 150, 255);
      for (let sy = 9; sy <= 15; sy += 2) {
        fillRect(buf, vx + 2, sy, 10, 1, 18, 22, 28, 255);
      }
      // Armored reinforcement rib in lower plates
      fillRect(buf, vx - 1, 32, 16, 4, 54, 64, 76, 255);
      fillRect(buf, vx - 1, 32, 16, 1, 134, 148, 164, 255);
      fillRect(buf, vx - 1, 36, 16, 1, 28, 34, 42, 255);
    }

    // Crisp yellow-and-black diagonal hazard warning stripe band (y = 48..59)
    // 16px period divides 64px evenly -> 100% seamless horizontal tiling
    for (let y = 48; y <= 59; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const stripe = ((x + y) & 15) < 8;
        const grit = (rng() - 0.5) * 14;
        const topEdge = y === 48 ? 16 : 0;
        const botEdge = y === 59 ? -22 : 0;
        if (stripe) {
          setPx(buf, x, y, 236 + grit + topEdge + botEdge, 186 + grit + topEdge + botEdge, 34 + grit * 0.4, 255);
        } else {
          setPx(buf, x, y, 26 + grit * 0.5, 28 + grit * 0.5, 32 + grit * 0.5, 255);
        }
      }
    }

    // Bottom dark steel baseboard trim (y = 60..63)
    fillRect(buf, 0, 60, 64, 1, 128, 142, 158, 255);
    fillRect(buf, 0, 61, 64, 2, 48, 56, 66, 255);
    fillRect(buf, 0, 63, 64, 1, 22, 26, 32, 255);

    return finalizeWall(3, 'Steel Bunker', '#5c6b7c', buf);
  }

  // Wall 4: Ornate Crimson Banner Stone Wall
  function buildBannerStoneWall() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);
    const rng = Game.createRng(40404);

    // Chiseled dark dungeon stone backdrop
    const rowH = 16;
    for (let y = 0; y < TEX_SIZE; y++) {
      const row = (y / rowH) | 0;
      const ly = y - row * rowH;
      const stagger = (row & 1) ? 16 : 0;
      for (let x = 0; x < TEX_SIZE; x++) {
        const sx = (x + stagger) & 63;
        const lx = sx & 31;
        const n = (rng() - 0.5) * 14;
        if (ly < 2 || lx < 2) {
          setPx(buf, x, y, 24 + n * 0.4, 22 + n * 0.4, 26 + n * 0.4, 255);
          continue;
        }
        let r = 68 + n;
        let g = 64 + n;
        let b = 68 + n;
        if (ly === 2 || lx === 2) { r += 18; g += 18; b += 20; }
        if (ly === rowH - 1 || lx === 31) { r -= 20; g -= 20; b -= 20; }
        setPx(buf, x, y, r, g, b, 255);
      }
    }

    // Top stone cornice & bottom dark plinth molding
    fillRect(buf, 0, 0, 64, 5, 50, 48, 52, 255);
    fillRect(buf, 0, 4, 64, 1, 98, 94, 98, 255);
    fillRect(buf, 0, 5, 64, 1, 20, 18, 22, 255);
    fillRect(buf, 0, 59, 64, 5, 42, 40, 44, 255);
    fillRect(buf, 0, 59, 64, 1, 86, 82, 86, 255);

    // Helper for banner horizontal bounds (straight rectangle down to y=45, then pointed tip y=46..56)
    function bannerBounds(y) {
      if (y < 10 || y > 56) return null;
      if (y <= 45) return [15, 48];
      const shrink = Math.floor((y - 45) * 1.45);
      const x0 = 15 + shrink;
      const x1 = 48 - shrink;
      return x0 <= x1 ? [x0, x1] : null;
    }

    // Drop shadow behind hanging banner on the stone wall
    for (let y = 10; y <= 56; y++) {
      const bounds = bannerBounds(y);
      if (!bounds) continue;
      for (let x = bounds[0] + 2; x <= bounds[1] + 2; x++) {
        blendPx(buf, x, y + 2, 12, 10, 14, 0.55);
      }
    }

    // Hanging royal crimson velvet tapestry with vertical fold shading & gold border
    for (let y = 10; y <= 56; y++) {
      const bounds = bannerBounds(y);
      if (!bounds) continue;
      const x0 = bounds[0];
      const x1 = bounds[1];

      for (let x = x0; x <= x1; x++) {
        const distEdge = Math.min(x - x0, x1 - x);
        const isTopTrim = y === 10 || y === 11 || y === 13;
        const isSideTrim = distEdge === 0 || distEdge === 1 || distEdge === 3;
        const isBotTrim = y >= 45 && distEdge <= 2;

        if (isTopTrim || isSideTrim || isBotTrim) {
          // Gold trim border
          const gleam = ((x + y) & 3) === 0 ? 22 : 0;
          const isInnerLine = (distEdge === 3 && y < 45) || y === 13;
          if (isInnerLine) {
            setPx(buf, x, y, 210 + gleam, 162 + gleam, 44, 255);
          } else if (distEdge === 0 || y === 10) {
            setPx(buf, x, y, 134, 92, 22, 255);
          } else {
            setPx(buf, x, y, 238 + gleam * 0.5, 194 + gleam * 0.5, 62, 255);
          }
          continue;
        }

        // Rich crimson cloth with subtle vertical fabric drapery folds
        const fold = Math.sin((x - 15) * 0.58) * 18;
        const weave = (rng() - 0.5) * 10;
        const topShadow = y < 14 ? -(14 - y) * 10 : 0;
        setPx(
          buf,
          x,
          y,
          154 + fold + weave + topShadow,
          26 + fold * 0.25 + weave * 0.3,
          34 + fold * 0.28 + weave * 0.3,
          255
        );
      }
    }

    // Gold tassel at pointed pennant bottom
    fillRect(buf, 31, 56, 2, 3, 238, 194, 62, 255);
    setPx(buf, 30, 57, 178, 128, 32, 255);
    setPx(buf, 33, 57, 178, 128, 32, 255);

    // Ornate horizontal brass/iron rod & golden finials at top of banner
    fillRect(buf, 11, 8, 42, 3, 98, 86, 68, 255);
    fillRect(buf, 11, 8, 42, 1, 184, 164, 120, 255);
    fillRect(buf, 11, 10, 42, 1, 36, 30, 24, 255);
    // Gold spherical rod finials
    fillCircle(buf, 10, 9, 2.3, 226, 178, 52, 255);
    setPx(buf, 9, 8, 255, 238, 152, 255);
    fillCircle(buf, 53, 9, 2.3, 226, 178, 52, 255);
    setPx(buf, 52, 8, 255, 238, 152, 255);

    // Central Heraldic Gold Shield & Pixel Skull Emblem (x=23..40, y=19..41)
    for (let y = 19; y <= 41; y++) {
      let halfW = 8;
      if (y > 32) {
        halfW = Math.max(1, 8 - Math.floor((y - 32) * 0.9));
      }
      const sx0 = 31 - halfW;
      const sx1 = 32 + halfW;
      for (let x = sx0; x <= sx1; x++) {
        const border = y === 19 || x === sx0 || x === sx1 || (y > 32 && (x === sx0 + 1 || x === sx1 - 1));
        if (border) {
          setPx(buf, x, y, 242, 200, 68, 255);
        } else if (y === 20 || x === sx0 + 1 || x === sx1 - 1) {
          setPx(buf, x, y, 148, 104, 24, 255);
        } else {
          // Dark royal obsidian shield interior
          setPx(buf, x, y, 32, 24, 34, 255);
        }
      }
    }

    // Crisp ivory-white & gold pixel skull centered inside shield (y=22..36)
    fillRect(buf, 28, 22, 8, 2, 244, 236, 214, 255);
    fillRect(buf, 27, 24, 10, 6, 232, 222, 198, 255);
    fillRect(buf, 28, 30, 8, 3, 210, 198, 174, 255);
    fillRect(buf, 29, 33, 6, 3, 224, 212, 188, 255);
    // Highlight forehead
    fillRect(buf, 29, 23, 4, 2, 255, 250, 236, 255);
    // Dark skull eye sockets + glowing crimson pinpoints
    fillRect(buf, 28, 26, 3, 3, 24, 16, 22, 255);
    fillRect(buf, 33, 26, 3, 3, 24, 16, 22, 255);
    setPx(buf, 29, 27, 230, 48, 48, 255);
    setPx(buf, 34, 27, 230, 48, 48, 255);
    // Nasal cavity
    fillRect(buf, 31, 29, 2, 2, 28, 20, 24, 255);
    // Teeth slits
    setPx(buf, 30, 34, 32, 24, 28, 255);
    setPx(buf, 30, 35, 32, 24, 28, 255);
    setPx(buf, 32, 34, 32, 24, 28, 255);
    setPx(buf, 32, 35, 32, 24, 28, 255);
    setPx(buf, 34, 34, 32, 24, 28, 255);
    setPx(buf, 34, 35, 32, 24, 28, 255);

    return finalizeWall(4, 'Banner Stone', '#8d5d38', buf);
  }

  // Wall 5: EXIT Portal / Blast Door
  function buildExitDoorWall() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);
    const rng = Game.createRng(50505);

    // Outer heavy reinforced dark metal blast door frame
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const n = (rng() - 0.5) * 10;
        setPx(buf, x, y, 42 + n, 50 + n, 60 + n, 255);
      }
    }

    // Outer armored steel bevels & corner heavy bolts
    strokeRect(buf, 0, 0, 64, 64, 22, 28, 34, 255);
    strokeRect(buf, 1, 1, 62, 62, 92, 108, 122, 255);
    strokeRect(buf, 4, 4, 56, 56, 18, 24, 30, 255);

    const cornerBolts = [[2, 2], [61, 2], [2, 61], [61, 61]];
    for (let i = 0; i < cornerBolts.length; i++) {
      const b = cornerBolts[i];
      setPx(buf, b[0], b[1], 164, 182, 198, 255);
    }

    // Glowing cyan/emerald neon inner border frame
    strokeRect(buf, 5, 5, 54, 54, 38, 232, 152, 255);
    strokeRect(buf, 6, 6, 52, 52, 138, 255, 218, 255);
    strokeRect(buf, 7, 7, 50, 50, 22, 146, 102, 255);

    // Illuminated dark emerald-obsidian display panel (x=8..55, y=8..55)
    for (let y = 8; y <= 55; y++) {
      for (let x = 8; x <= 55; x++) {
        const distCenter = Math.hypot((x - 31.5) / 26, (y - 31.5) / 26);
        const radial = Math.max(0, 1 - distCenter);
        const scanline = (y & 1) === 0 ? 5 : -3;
        const grid = (x % 8 === 0 || y % 8 === 0) ? 7 : 0;
        setPx(
          buf,
          x,
          y,
          10 + radial * 14 + grid * 0.4,
          24 + radial * 36 + scanline + grid,
          24 + radial * 28 + scanline + grid * 0.8,
          255
        );
      }
    }

    // Top & bottom glowing emerald status light arrays
    function drawStatusBar(yBase) {
      // Recessed dark bezel
      fillRect(buf, 13, yBase - 1, 38, 6, 16, 30, 32, 255);
      strokeRect(buf, 13, yBase - 1, 38, 6, 40, 88, 78, 255);
      // 3 glowing status lamps
      const xs = [16, 28, 40];
      for (let i = 0; i < xs.length; i++) {
        const lx = xs[i];
        fillRect(buf, lx - 1, yBase, 10, 4, 24, 140, 92, 255);
        fillRect(buf, lx, yBase, 8, 4, 54, 248, 156, 255);
        fillRect(buf, lx + 1, yBase + 1, 6, 2, 198, 255, 230, 255);
      }
    }
    drawStatusBar(12);
    drawStatusBar(48);

    // Subtle glowing decorative horizontal divider bars framing the EXIT lettering
    fillRect(buf, 11, 21, 42, 1, 34, 186, 128, 255);
    fillRect(buf, 11, 42, 42, 1, 34, 186, 128, 255);

    // Crystal-clear bold 2x scaled pixel bitmap lettering spelling "EXIT"
    // x = 11..52 (42px wide, centered in 64px), y = 25..38 (14px tall, centered in 64px)
    // Soft emerald neon outer bloom around glyphs
    const glowOffsets = [
      [-1, 0], [1, 0], [0, -1], [0, 1],
      [-1, -1], [1, -1], [-1, 1], [1, 1]
    ];
    for (let i = 0; i < glowOffsets.length; i++) {
      drawPixelText(
        buf,
        'EXIT',
        11 + glowOffsets[i][0],
        25 + glowOffsets[i][1],
        2,
        22,
        142,
        96,
        255,
        2
      );
    }

    // Sharp dark drop shadow below letters for maximum contrast
    drawPixelText(buf, 'EXIT', 11, 26, 2, 8, 48, 34, 255, 2);

    // Foreground luminous mint-emerald EXIT letters
    drawPixelText(buf, 'EXIT', 11, 25, 2, 72, 255, 178, 255, 2);

    // Bright phosphor top sheen gradient across upper rows of "EXIT"
    for (let y = 25; y <= 31; y++) {
      for (let x = 11; x <= 52; x++) {
        const idx = (y * TEX_SIZE + x) << 2;
        if (buf.rgba[idx + 1] > 230) {
          const t = 1 - (y - 25) / 7;
          buf.rgba[idx] = clamp(Math.round(72 + t * 145), 0, 255);
          buf.rgba[idx + 1] = 255;
          buf.rgba[idx + 2] = clamp(Math.round(178 + t * 68), 0, 255);
        }
      }
    }

    return finalizeWall(5, 'EXIT Door', '#2de68b', buf);
  }

  // =========================================================================
  // ENEMY 1 SPRITES: DUNGEON GUARD (crimson/steel trooper)
  // =========================================================================

  function buildGuardSprite(pose) {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);
    const bob = pose === 'walk2' || pose === 'hurt' ? -1 : 0;
    const shiftX = pose === 'hurt' ? 2 : 0;

    // Helper for drawing a leg & armored boot
    function drawLeg(lx, footY, dim) {
      const f = dim ? 0.78 : 1.0;
      // Thigh & knee pad
      fillRect(buf, lx, 41 + bob, 7, 10, 48 * f, 54 * f, 66 * f, 255);
      fillRect(buf, lx + 1, 41 + bob, 2, 9, 72 * f, 80 * f, 96 * f, 255);
      // Steel knee plate
      fillRect(buf, lx + 1, 46 + bob, 5, 3, 114 * f, 126 * f, 142 * f, 255);
      fillRect(buf, lx + 1, 46 + bob, 4, 1, 160 * f, 174 * f, 190 * f, 255);
      // Shin & heavy combat boot down to footY
      const shinH = Math.max(4, footY - (50 + bob));
      fillRect(buf, lx, 50 + bob, 7, shinH, 42 * f, 40 * f, 44 * f, 255);
      // Boot toe cap & sole
      fillRect(buf, lx - 1, footY - 4, 9, 4, 38 * f, 36 * f, 42 * f, 255);
      fillRect(buf, lx, footY - 3, 4, 2, 108 * f, 118 * f, 132 * f, 255);
      fillRect(buf, lx - 1, footY - 1, 9, 1, 22, 20, 24, 255);
    }

    // 1. Legs & boots (grounded around y=60)
    if (pose === 'walk1') {
      drawLeg(35, 57, true);  // right leg back
      drawLeg(22, 60, false); // left leg forward
    } else if (pose === 'walk2') {
      drawLeg(23, 57, true);  // left leg back
      drawLeg(34, 60, false); // right leg forward
    } else if (pose === 'attack') {
      drawLeg(20, 60, false);
      drawLeg(36, 60, false);
    } else {
      // hurt stagger
      drawLeg(22, 59, false);
      drawLeg(36, 60, true);
    }

    // 2. Pelvis & tactical utility belt with gold buckle
    fillRect(buf, 22 + shiftX, 37 + bob, 20, 5, 48, 36, 30, 255);
    fillRect(buf, 22 + shiftX, 38 + bob, 20, 3, 62, 46, 36, 255);
    // Belt pouches
    fillRect(buf, 23 + shiftX, 38 + bob, 4, 4, 78, 56, 40, 255);
    fillRect(buf, 37 + shiftX, 38 + bob, 4, 4, 78, 56, 40, 255);
    // Bright gold belt buckle
    fillRect(buf, 29 + shiftX, 38 + bob, 6, 3, 232, 186, 52, 255);
    fillRect(buf, 30 + shiftX, 39 + bob, 4, 1, 255, 238, 146, 255);

    // 3. Crimson armored chestplate & torso
    fillRect(buf, 21 + shiftX, 22 + bob, 22, 16, 152, 30, 34, 255);
    // Upper pectoral armor highlights
    fillRect(buf, 22 + shiftX, 23 + bob, 9, 7, 198, 48, 46, 255);
    fillRect(buf, 33 + shiftX, 23 + bob, 9, 7, 182, 40, 42, 255);
    fillRect(buf, 23 + shiftX, 24 + bob, 7, 2, 228, 76, 68, 255);
    fillRect(buf, 34 + shiftX, 24 + bob, 7, 2, 214, 62, 58, 255);
    // Center breastplate seam & lower abdominal segmented ribs
    fillRect(buf, 31 + shiftX, 23 + bob, 2, 14, 96, 18, 24, 255);
    fillRect(buf, 24 + shiftX, 31 + bob, 16, 2, 120, 24, 28, 255);
    fillRect(buf, 24 + shiftX, 34 + bob, 16, 2, 112, 20, 26, 255);
    // Steel neck gorget collar
    fillRect(buf, 25 + shiftX, 20 + bob, 14, 3, 98, 110, 126, 255);
    fillRect(buf, 26 + shiftX, 20 + bob, 12, 1, 158, 172, 188, 255);

    // 4. Steel shoulder pads (pauldrons)
    function drawShoulder(sx, sy) {
      fillEllipse(buf, sx, sy, 5, 4.5, 110, 122, 138, 255);
      fillEllipse(buf, sx - 1, sy - 1, 3.2, 2.2, 168, 182, 198, 255);
      fillRect(buf, sx - 4, sy + 2, 9, 2, 156, 32, 36, 255);
      setPx(buf, sx, sy - 2, 218, 230, 242, 255);
    }
    drawShoulder(19 + shiftX, 24 + bob);
    drawShoulder(44 + shiftX, 24 + bob);

    // 5. Helmeted trooper head with glowing golden-yellow visor
    const hy = 9 + bob + (pose === 'hurt' ? -1 : 0);
    // Steel dome helmet
    fillEllipse(buf, 31.5 + shiftX, hy + 5, 8.2, 6.2, 108, 120, 136, 255);
    fillEllipse(buf, 30 + shiftX, hy + 3, 5.2, 3.2, 166, 180, 198, 255);
    // Helmet central crest ridge
    fillRect(buf, 30 + shiftX, hy - 1, 4, 6, 138, 152, 170, 255);
    fillRect(buf, 31 + shiftX, hy - 1, 2, 4, 206, 220, 234, 255);
    // Helmet flared rim
    fillRect(buf, 23 + shiftX, hy + 5, 18, 2, 68, 76, 88, 255);
    // Armored lower face mask / respirator chin
    fillRect(buf, 25 + shiftX, hy + 7, 14, 6, 56, 62, 74, 255);
    fillRect(buf, 28 + shiftX, hy + 10, 8, 3, 86, 96, 110, 255);
    setPx(buf, 30 + shiftX, hy + 11, 36, 40, 48, 255);
    setPx(buf, 33 + shiftX, hy + 11, 36, 40, 48, 255);
    // Glowing golden-yellow visor!
    fillRect(buf, 25 + shiftX, hy + 6, 14, 3, 218, 138, 24, 255);
    fillRect(buf, 26 + shiftX, hy + 6, 12, 2, 255, 228, 64, 255);
    fillRect(buf, 28 + shiftX, hy + 6, 5, 1, 255, 252, 204, 255);

    // 6. Arms & Retro Rifle
    if (pose === 'attack') {
      // Both arms raised aiming rifle straight forward at player
      fillRect(buf, 16, 26 + bob, 7, 9, 132, 28, 32, 255);
      fillRect(buf, 41, 26 + bob, 7, 9, 132, 28, 32, 255);
      // Forearms angled inward toward center rifle
      drawThickLine(buf, 18, 33, 27, 30, 4, 96, 106, 120, 255);
      drawThickLine(buf, 45, 33, 36, 30, 4, 96, 106, 120, 255);
      // Rifle receiver & stock centered aiming straight forward
      fillRect(buf, 27, 27, 10, 6, 48, 54, 64, 255);
      fillRect(buf, 28, 28, 8, 2, 98, 110, 124, 255);
      // Gloved hands gripping rifle
      fillRect(buf, 25, 29, 4, 4, 44, 38, 36, 255);
      fillRect(buf, 35, 29, 4, 4, 44, 38, 36, 255);
      // Front gun barrel opening
      fillCircle(buf, 32, 29, 2.5, 30, 34, 40, 255);
      setPx(buf, 32, 29, 12, 12, 16, 255);
    } else if (pose === 'hurt') {
      // Arms flung outward in recoil
      drawThickLine(buf, 18 + shiftX, 27, 11 + shiftX, 34, 4, 136, 30, 34, 255);
      drawThickLine(buf, 45 + shiftX, 27, 52 + shiftX, 33, 4, 136, 30, 34, 255);
      // Rifle tilted upward in right hand
      drawThickLine(buf, 48 + shiftX, 34, 55 + shiftX, 20, 3, 56, 62, 72, 255);
    } else {
      // walk1 / walk2: arms holding retro rifle across torso with walk swing
      const armShift = pose === 'walk1' ? 0 : 2;
      // Left arm (supporting foregrip)
      fillRect(buf, 16, 27 + bob, 6, 8, 128, 28, 32, 255);
      drawThickLine(buf, 18, 34 + bob, 27, 33 + bob + (armShift >> 1), 4, 88, 98, 112, 255);
      // Right arm (trigger hand)
      fillRect(buf, 42, 27 + bob, 6, 9, 128, 28, 32, 255);
      drawThickLine(buf, 44, 35 + bob, 37, 35 + bob - (armShift >> 1), 4, 88, 98, 112, 255);

      // Retro assault rifle held across front
      const ry = 32 + bob;
      // Wooden stock on right
      drawThickLine(buf, 39, ry + 3 - (armShift >> 1), 46, ry + 5 - (armShift >> 1), 4, 124, 74, 42, 255);
      // Steel receiver & magazine
      drawThickLine(buf, 22, ry + (armShift >> 1), 40, ry + 3 - (armShift >> 1), 4, 52, 58, 68, 255);
      drawLine(buf, 22, ry - 1 + (armShift >> 1), 39, ry + 2 - (armShift >> 1), 124, 136, 152, 255);
      fillRect(buf, 31, ry + 3, 3, 5, 42, 46, 54, 255);
      // Extended barrel pointing left-forward
      drawThickLine(buf, 13, ry - 2 + (armShift >> 1), 22, ry + (armShift >> 1), 2, 62, 70, 82, 255);
      setPx(buf, 13, ry - 2 + (armShift >> 1), 146, 160, 176, 255);
      // Gloved hands
      fillRect(buf, 25, ry, 4, 4, 44, 38, 36, 255);
      fillRect(buf, 36, ry + 2, 4, 4, 44, 38, 36, 255);
    }

    // Crisp dark 1px silhouette outline around guard body
    addOutline(buf, 12, 10, 14);

    // Bright yellow-orange-white starburst muzzle flash drawn ON TOP for attack frame
    if (pose === 'attack') {
      const fx = 32;
      const fy = 29;
      // Outer blazing orange-red spikes
      const rays = [
        [0, -11], [8, -8], [11, 0], [8, 8],
        [0, 11], [-8, 8], [-11, 0], [-8, -8],
        [4, -10], [10, -4], [10, 4], [4, 10],
        [-4, 10], [-10, 4], [-10, -4], [-4, -10]
      ];
      for (let i = 0; i < rays.length; i++) {
        const lenScale = (i & 1) === 0 ? 1.0 : 0.72;
        drawThickLine(
          buf,
          fx,
          fy,
          fx + rays[i][0] * lenScale,
          fy + rays[i][1] * lenScale,
          2,
          255,
          96,
          18,
          255
        );
      }
      // Mid bright golden-yellow flare
      for (let i = 0; i < 8; i++) {
        drawThickLine(
          buf,
          fx,
          fy,
          fx + rays[i][0] * 0.68,
          fy + rays[i][1] * 0.68,
          2,
          255,
          224,
          44,
          255
        );
      }
      fillCircle(buf, fx, fy, 4.5, 255, 224, 52, 255);
      // Blazing white-hot muzzle core
      fillCircle(buf, fx, fy, 2.6, 255, 255, 236, 255);
    }

    if (pose === 'hurt') {
      applyHitFlash(buf);
    }

    return finalizeSprite(buf);
  }

  function buildGuardDeadSprite() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);

    // Crimson blood pool flat on the dungeon floor (y = 54..61, outline to 62)
    fillEllipse(buf, 31, 57.5, 22, 3.8, 104, 14, 22, 255);
    fillEllipse(buf, 28, 57.5, 14, 2.8, 142, 20, 28, 255);
    fillEllipse(buf, 42, 58.5, 8, 2.0, 128, 18, 26, 255);

    // Fallen crimson armored torso lying flat (x = 20..44, y = 48..57)
    fillEllipse(buf, 32, 53, 12, 4.5, 148, 28, 34, 255);
    fillRect(buf, 24, 50, 14, 4, 188, 44, 44, 255);
    fillRect(buf, 25, 50, 10, 1, 218, 66, 60, 255);
    // Fallen belt & buckle
    fillRect(buf, 38, 50, 4, 6, 54, 40, 32, 255);
    fillRect(buf, 39, 52, 2, 2, 226, 180, 48, 255);

    // Steel shoulder pad protruding on top of torso
    fillEllipse(buf, 24, 49, 4.2, 3.2, 114, 126, 142, 255);
    fillEllipse(buf, 23, 48, 2.2, 1.4, 174, 188, 204, 255);

    // Sprawled legs & heavy boots on right (x = 41..55, y = 51..59)
    fillRect(buf, 41, 51, 9, 5, 48, 54, 66, 255);
    fillRect(buf, 48, 50, 6, 5, 38, 36, 42, 255);
    fillRect(buf, 49, 51, 3, 2, 104, 114, 128, 255);
    fillRect(buf, 46, 55, 8, 4, 34, 32, 38, 255);

    // Knocked-off steel helmet lying left of body (x = 10..20, y = 49..57)
    fillEllipse(buf, 15, 53, 5.2, 4.0, 102, 114, 130, 255);
    fillEllipse(buf, 14, 51, 3.0, 1.8, 162, 176, 194, 255);
    // Dim cracked visor slit
    fillRect(buf, 12, 54, 6, 2, 196, 134, 34, 255);
    setPx(buf, 14, 54, 255, 222, 82, 255);

    // Dropped rifle lying in foreground (x = 18..40, y = 56..59)
    drawThickLine(buf, 18, 58, 38, 57, 2, 54, 60, 70, 255);
    fillRect(buf, 36, 56, 6, 3, 114, 68, 38, 255);

    addOutline(buf, 12, 10, 14);
    return finalizeSprite(buf);
  }

  // =========================================================================
  // ENEMY 2 SPRITES: CYBER DEMON / HEAVY TROOPER (horned brute)
  // =========================================================================

  function buildDemonSprite(pose) {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);
    const bob = pose === 'walk2' || pose === 'hurt' ? -1 : 0;
    const shiftX = pose === 'hurt' ? 2 : 0;

    function drawHeavyLeg(lx, footY, dim) {
      const f = dim ? 0.76 : 1.0;
      // Bulky armored thigh
      fillRect(buf, lx, 39 + bob, 10, 10, 48 * f, 74 * f, 58 * f, 255);
      fillRect(buf, lx + 1, 40 + bob, 3, 8, 78 * f, 114 * f, 90 * f, 255);
      // Heavy steel knee actuator
      fillRect(buf, lx + 1, 45 + bob, 8, 4, 88 * f, 98 * f, 112 * f, 255);
      fillRect(buf, lx + 2, 46 + bob, 5, 1, 148 * f, 162 * f, 178 * f, 255);
      // Lower cyber-piston leg & stomper foot
      const lowerH = Math.max(5, footY - (49 + bob));
      fillRect(buf, lx + 1, 49 + bob, 8, lowerH, 44 * f, 48 * f, 58 * f, 255);
      // Armored claws / heavy boot base
      fillRect(buf, lx - 1, footY - 5, 12, 5, 46 * f, 52 * f, 62 * f, 255);
      fillRect(buf, lx, footY - 4, 10, 2, 92 * f, 102 * f, 116 * f, 255);
      // Cyber hoof toes
      fillRect(buf, lx, footY - 2, 3, 2, 152 * f, 146 * f, 126 * f, 255);
      fillRect(buf, lx + 4, footY - 2, 3, 2, 152 * f, 146 * f, 126 * f, 255);
      fillRect(buf, lx + 8, footY - 2, 2, 2, 132 * f, 126 * f, 108 * f, 255);
    }

    // 1. Massive cybernetic legs (grounded at y=61)
    if (pose === 'walk1') {
      drawHeavyLeg(35, 57, true);
      drawHeavyLeg(18, 61, false);
    } else if (pose === 'walk2') {
      drawHeavyLeg(19, 57, true);
      drawHeavyLeg(34, 61, false);
    } else if (pose === 'attack') {
      drawHeavyLeg(16, 61, false);
      drawHeavyLeg(37, 61, false);
    } else {
      drawHeavyLeg(19, 60, false);
      drawHeavyLeg(36, 61, true);
    }

    // 2. Massive armored waist & torso (broader bulky silhouette)
    fillRect(buf, 17 + shiftX, 19 + bob, 30, 21, 44, 68, 56, 255);
    // Dark purple demonic musculature showing under armor gaps
    fillRect(buf, 19 + shiftX, 34 + bob, 26, 6, 74, 38, 86, 255);
    // Armored olive-slate chest plates & bevels
    fillRect(buf, 18 + shiftX, 20 + bob, 28, 14, 52, 82, 66, 255);
    fillRect(buf, 19 + shiftX, 20 + bob, 26, 2, 96, 134, 108, 255);
    // Heavy steel chest harness framing plasma core
    fillRect(buf, 22 + shiftX, 21 + bob, 20, 14, 54, 60, 74, 255);
    strokeRect(buf, 22 + shiftX, 21 + bob, 20, 14, 112, 124, 140, 255);
    // Armored groin guard
    fillRect(buf, 25 + shiftX, 36 + bob, 14, 6, 56, 62, 76, 255);
    fillRect(buf, 27 + shiftX, 37 + bob, 10, 2, 102, 114, 130, 255);

    // 3. Chest Plasma Core (purple/red idle, blazing orange-magenta in attack)
    const coreX = 31.5 + shiftX;
    const coreY = 28 + bob;
    if (pose === 'attack') {
      fillCircle(buf, coreX, coreY, 5.5, 246, 58, 152, 255);
      fillCircle(buf, coreX, coreY, 4.0, 255, 148, 42, 255);
      fillCircle(buf, coreX, coreY, 2.3, 255, 252, 214, 255);
    } else {
      fillCircle(buf, coreX, coreY, 5.0, 132, 24, 96, 255);
      fillCircle(buf, coreX, coreY, 3.6, 218, 46, 138, 255);
      fillCircle(buf, coreX, coreY, 1.8, 255, 158, 224, 255);
    }

    // 4. Huge spiked shoulder armor (pauldrons)
    function drawHeavyPauldron(px, py, dir) {
      fillEllipse(buf, px, py, 6.8, 5.6, 54, 84, 68, 255);
      fillEllipse(buf, px - dir, py - 1.5, 4.5, 3.0, 92, 130, 104, 255);
      // Steel trim & shoulder horn spike
      fillRect(buf, px - 5, py + 3, 11, 2, 112, 124, 138, 255);
      drawThickLine(buf, px + dir * 2, py - 3, px + dir * 6, py - 7, 2, 162, 174, 188, 255);
      setPx(buf, px + dir * 6, py - 7, 228, 236, 246, 255);
    }
    drawHeavyPauldron(14 + shiftX, 23 + bob, -1);
    drawHeavyPauldron(49 + shiftX, 23 + bob, 1);

    // 5. Heavy arms & wrist plasma cannons
    if (pose === 'attack') {
      // Arms raised outward & forward firing stance!
      drawThickLine(buf, 13, 24 + bob, 9, 16 + bob, 6, 86, 44, 98, 255);
      drawThickLine(buf, 50, 24 + bob, 54, 16 + bob, 6, 86, 44, 98, 255);
      // Raised cyber gauntlets
      fillRect(buf, 6, 13 + bob, 7, 7, 68, 76, 92, 255);
      fillRect(buf, 50, 13 + bob, 7, 7, 68, 76, 92, 255);
      // Glowing plasma emitters on raised gauntlets
      fillCircle(buf, 9, 14 + bob, 3.0, 255, 92, 178, 255);
      fillCircle(buf, 9, 14 + bob, 1.6, 255, 246, 182, 255);
      fillCircle(buf, 54, 14 + bob, 3.0, 255, 92, 178, 255);
      fillCircle(buf, 54, 14 + bob, 1.6, 255, 246, 182, 255);
    } else {
      const lArmY = pose === 'walk1' ? 39 : 42;
      const rArmY = pose === 'walk1' ? 42 : 39;
      // Left muscular dark-purple arm + cyber gauntlet
      drawThickLine(buf, 13 + shiftX, 27 + bob, 11 + shiftX, lArmY + bob, 6, 84, 42, 96, 255);
      drawThickLine(buf, 12 + shiftX, 27 + bob, 10 + shiftX, lArmY - 3 + bob, 2, 118, 66, 132, 255);
      fillRect(buf, 7 + shiftX, lArmY - 2 + bob, 8, 7, 62, 68, 82, 255);
      fillRect(buf, 8 + shiftX, lArmY + 3 + bob, 6, 2, 206, 44, 126, 255);
      // Right muscular dark-purple arm + heavy plasma cannon gauntlet
      drawThickLine(buf, 50 + shiftX, 27 + bob, 52 + shiftX, rArmY + bob, 6, 84, 42, 96, 255);
      drawThickLine(buf, 51 + shiftX, 27 + bob, 53 + shiftX, rArmY - 3 + bob, 2, 118, 66, 132, 255);
      fillRect(buf, 48 + shiftX, rArmY - 2 + bob, 8, 8, 62, 68, 82, 255);
      fillRect(buf, 50 + shiftX, rArmY + 4 + bob, 4, 3, 218, 52, 132, 255);
    }

    // 6. Horned Demonic Head & Piercing Bright Red Eyes
    const hy = 9 + bob + (pose === 'hurt' ? -1 : 0);
    // Curved bone horns sweeping out and up from skull!
    // Left horn
    drawThickLine(buf, 23 + shiftX, hy + 4, 16 + shiftX, hy + 2, 4, 188, 172, 136, 255);
    drawThickLine(buf, 16 + shiftX, hy + 2, 13 + shiftX, hy - 4, 3, 224, 212, 178, 255);
    drawLine(buf, 16 + shiftX, hy + 1, 13 + shiftX, hy - 5, 248, 240, 214, 255);
    // Right horn
    drawThickLine(buf, 40 + shiftX, hy + 4, 47 + shiftX, hy + 2, 4, 188, 172, 136, 255);
    drawThickLine(buf, 47 + shiftX, hy + 2, 50 + shiftX, hy - 4, 3, 224, 212, 178, 255);
    drawLine(buf, 47 + shiftX, hy + 1, 50 + shiftX, hy - 5, 248, 240, 214, 255);

    // Demonic plum-purple skull & heavy cyber jaw
    fillEllipse(buf, 31.5 + shiftX, hy + 6, 8.8, 6.6, 84, 42, 94, 255);
    fillEllipse(buf, 31.5 + shiftX, hy + 4, 6.2, 3.2, 118, 66, 132, 255);
    // Scowling dark brow ridge
    fillRect(buf, 23 + shiftX, hy + 4, 17, 2, 46, 22, 56, 255);
    // Glowing bright red eyes!
    fillRect(buf, 25 + shiftX, hy + 6, 4, 2, 255, 42, 32, 255);
    setPx(buf, 27 + shiftX, hy + 6, 255, 236, 148, 255);
    fillRect(buf, 34 + shiftX, hy + 6, 4, 2, 255, 42, 32, 255);
    setPx(buf, 35 + shiftX, hy + 6, 255, 236, 148, 255);
    // Snarling steel-plated jaw & fangs
    fillRect(buf, 25 + shiftX, hy + 9, 13, 4, 58, 62, 74, 255);
    fillRect(buf, 27 + shiftX, hy + 10, 9, 2, 26, 14, 24, 255);
    setPx(buf, 27 + shiftX, hy + 10, 242, 232, 206, 255);
    setPx(buf, 30 + shiftX, hy + 10, 242, 232, 206, 255);
    setPx(buf, 33 + shiftX, hy + 10, 242, 232, 206, 255);
    setPx(buf, 35 + shiftX, hy + 10, 242, 232, 206, 255);

    // Crisp 1px dark silhouette outline
    addOutline(buf, 10, 8, 14);

    // Blazing orange-magenta plasma burst rays radiating from chest core in attack frame
    if (pose === 'attack') {
      const bx = 31.5;
      const by = 28 + bob;
      const rays = [
        [0, -13], [9, -9], [13, 0], [9, 9],
        [0, 13], [-9, 9], [-13, 0], [-9, -9]
      ];
      for (let i = 0; i < rays.length; i++) {
        drawThickLine(buf, bx, by, bx + rays[i][0], by + rays[i][1], 2, 246, 52, 168, 255);
        drawLine(buf, bx, by, bx + rays[i][0] * 0.72, by + rays[i][1] * 0.72, 255, 164, 42, 255);
      }
      fillCircle(buf, bx, by, 5.2, 255, 132, 38, 255);
      fillCircle(buf, bx, by, 3.0, 255, 252, 224, 255);
    }

    if (pose === 'hurt') {
      applyHitFlash(buf);
    }

    return finalizeSprite(buf);
  }

  function buildDemonDeadSprite() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);

    // Dark purple-crimson ichor pool flat on floor (y = 54..61, outline to 62)
    fillEllipse(buf, 32, 57.5, 24, 3.8, 74, 18, 56, 255);
    fillEllipse(buf, 28, 57.5, 16, 2.6, 118, 24, 62, 255);

    // Bulky collapsed olive-emerald & slate torso (x = 16..48, y = 46..58)
    fillEllipse(buf, 32, 52, 15, 5.5, 48, 76, 60, 255);
    fillRect(buf, 22, 48, 18, 5, 68, 102, 80, 255);
    // Cracked dying plasma core in chest
    fillCircle(buf, 31, 51, 3.6, 58, 62, 74, 255);
    fillCircle(buf, 31, 51, 2.2, 118, 28, 78, 255);
    setPx(buf, 31, 51, 220, 74, 132, 255);

    // Heavy collapsed shoulder pauldron
    fillEllipse(buf, 22, 48, 5.2, 3.6, 62, 94, 74, 255);
    fillEllipse(buf, 21, 47, 2.6, 1.5, 102, 140, 114, 255);

    // Sprawled heavy cyber legs on right (x = 42..57, y = 50..60)
    fillRect(buf, 42, 50, 10, 6, 46, 52, 64, 255);
    fillRect(buf, 50, 49, 6, 6, 72, 80, 94, 255);
    fillRect(buf, 47, 55, 9, 4, 42, 48, 58, 255);

    // Fallen horned demon head tilted sideways on left (x = 8..21, y = 47..56)
    fillEllipse(buf, 14, 52, 6.2, 4.6, 82, 42, 92, 255);
    // Extinguished dark eye sockets
    fillRect(buf, 11, 51, 2, 2, 24, 12, 26, 255);
    fillRect(buf, 15, 51, 2, 2, 24, 12, 26, 255);
    // Curved intact horn pointing up-left & broken horn shard on floor
    drawThickLine(buf, 10, 49, 6, 44, 2, 216, 204, 170, 255);
    drawThickLine(buf, 18, 57, 24, 59, 2, 204, 190, 156, 255);

    addOutline(buf, 10, 8, 14);
    return finalizeSprite(buf);
  }

  // =========================================================================
  // PICKUP SPRITES: MEDKIT, AMMO CRATE, EXIT BEACON
  // =========================================================================

  // Medkit: chunky white/light-gray metal first-aid case (x=18..46, y=34..58)
  function buildMedkitSprite() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);

    // Top metallic carrying handle (y = 34..37)
    fillRect(buf, 25, 34, 14, 2, 134, 146, 162, 255);
    fillRect(buf, 26, 34, 12, 1, 212, 222, 234, 255);
    fillRect(buf, 25, 35, 3, 3, 98, 108, 122, 255);
    fillRect(buf, 36, 35, 3, 3, 98, 108, 122, 255);

    // Main chunky white metal case (x = 18..46, y = 37..58)
    fillRect(buf, 18, 37, 29, 22, 224, 232, 240, 255);
    // Top bright specular lid edge & lower shading gradient
    fillRect(buf, 18, 37, 29, 3, 248, 252, 255, 255);
    fillRect(buf, 18, 40, 29, 1, 178, 188, 202, 255);
    fillRect(buf, 18, 53, 29, 4, 184, 194, 208, 255);
    fillRect(buf, 18, 57, 29, 2, 136, 146, 162, 255);
    // Left highlight & right depth shade
    fillRect(buf, 18, 37, 2, 22, 240, 246, 252, 255);
    fillRect(buf, 45, 37, 2, 22, 154, 164, 180, 255);

    // Corner metallic latches / bumpers
    fillRect(buf, 18, 37, 4, 4, 118, 128, 142, 255);
    setPx(buf, 19, 38, 208, 218, 230, 255);
    fillRect(buf, 43, 37, 4, 4, 118, 128, 142, 255);
    setPx(buf, 44, 38, 208, 218, 230, 255);
    fillRect(buf, 18, 55, 4, 4, 104, 114, 128, 255);
    fillRect(buf, 43, 55, 4, 4, 104, 114, 128, 255);

    // Bold high-contrast red cross centered on front (x = 25..39, y = 41..55)
    fillRect(buf, 30, 41, 5, 15, 214, 26, 32, 255);
    fillRect(buf, 25, 46, 15, 5, 214, 26, 32, 255);
    // Cross inner highlight & crisp bottom shadow
    fillRect(buf, 31, 42, 3, 13, 242, 52, 52, 255);
    fillRect(buf, 26, 47, 13, 3, 242, 52, 52, 255);
    fillRect(buf, 30, 55, 5, 1, 146, 14, 20, 255);
    fillRect(buf, 25, 50, 5, 1, 146, 14, 20, 255);
    fillRect(buf, 35, 50, 5, 1, 146, 14, 20, 255);

    addOutline(buf, 14, 14, 18);
    return finalizeSprite(buf);
  }

  // Ammo Crate: olive-drab military ammo box with brass cartridges (x=16..48, y=36..58)
  function buildAmmoSprite() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);

    // Top crate lid with beveled perspective (x = 16..48, y = 36..41)
    fillRect(buf, 17, 36, 31, 5, 118, 136, 74, 255);
    fillRect(buf, 17, 36, 31, 2, 150, 170, 98, 255);
    fillRect(buf, 16, 40, 33, 2, 58, 70, 38, 255);

    // Main olive-drab steel crate front (x = 16..48, y = 42..58)
    fillRect(buf, 16, 42, 33, 17, 82, 98, 52, 255);
    fillRect(buf, 16, 54, 33, 5, 58, 72, 38, 255);
    // Subtle front recessed panel bevel
    strokeRect(buf, 17, 43, 31, 15, 62, 76, 40, 255);
    fillRect(buf, 18, 43, 29, 1, 108, 126, 68, 255);

    // Dark steel reinforcement straps & corner rivets
    fillRect(buf, 19, 36, 3, 23, 46, 52, 58, 255);
    fillRect(buf, 20, 36, 1, 22, 82, 92, 100, 255);
    fillRect(buf, 43, 36, 3, 23, 46, 52, 58, 255);
    fillRect(buf, 44, 36, 1, 22, 82, 92, 100, 255);

    // Top central metallic lid latch clasp
    fillRect(buf, 29, 39, 7, 5, 76, 86, 98, 255);
    fillRect(buf, 30, 39, 5, 2, 162, 176, 192, 255);
    fillRect(buf, 31, 42, 3, 1, 32, 36, 42, 255);

    // 3 bold gleaming brass/gold cartridge icons stamped across front
    const bulletXs = [25, 31, 37];
    for (let i = 0; i < bulletXs.length; i++) {
      const bx = bulletXs[i];
      // Dark recess behind bullet icon
      fillRect(buf, bx - 1, 46, 5, 10, 44, 54, 28, 255);
      // Pointed copper-gold warhead tip
      setPx(buf, bx + 1, 45, 255, 228, 122, 255);
      fillRect(buf, bx, 46, 3, 3, 236, 168, 48, 255);
      setPx(buf, bx + 1, 46, 255, 238, 146, 255);
      // Gleaming brass casing body
      fillRect(buf, bx, 49, 3, 6, 218, 166, 42, 255);
      fillRect(buf, bx, 49, 1, 5, 255, 236, 138, 255);
      // Bottom rim
      fillRect(buf, bx, 55, 3, 1, 152, 108, 24, 255);
    }

    addOutline(buf, 12, 14, 12);
    return finalizeSprite(buf);
  }

  // Exit Beacon: glowing emerald/cyan floating retro energy diamond/chevron (y=16..52)
  function buildExitBeaconSprite() {
    const buf = createBuffer(TEX_SIZE, TEX_SIZE);
    const cx = 31.5;
    const cy = 34;

    // Faceted central emerald/cyan energy diamond (y = 21..47)
    const halfH = 13;
    const halfW = 11;
    for (let y = cy - halfH; y <= cy + halfH; y++) {
      const dy = Math.abs(y - cy);
      const span = Math.round(halfW * (1 - dy / halfH));
      for (let x = Math.floor(cx - span); x <= Math.ceil(cx + span); x++) {
        const dx = x - cx;
        const norm = Math.abs(dx) / halfW + dy / halfH;
        if (norm > 0.86) {
          // Luminous emerald rim
          setPx(buf, x, y, 24, 174, 118, 255);
        } else if (norm < 0.36) {
          // Blazing white-mint inner core
          setPx(buf, x, y, 232, 255, 248, 255);
        } else if (dx <= 0 && y <= cy) {
          // Top-left bright cyan-mint facet
          setPx(buf, x, y, 134, 255, 224, 255);
        } else if (dx > 0 && y <= cy) {
          // Top-right vivid emerald facet
          setPx(buf, x, y, 48, 238, 152, 255);
        } else if (dx <= 0 && y > cy) {
          // Bottom-left teal facet
          setPx(buf, x, y, 34, 198, 142, 255);
        } else {
          // Bottom-right deep emerald facet
          setPx(buf, x, y, 20, 142, 102, 255);
        }
      }
    }

    // Floating glowing upward chevron crown above diamond (y = 16..20)
    drawThickLine(buf, 24, 19, 31, 16, 2, 76, 255, 212, 255);
    drawThickLine(buf, 31, 16, 38, 19, 2, 46, 236, 156, 255);
    fillRect(buf, 30, 16, 4, 2, 224, 255, 246, 255);

    // Floating mirrored downward chevron base below diamond (y = 48..52)
    drawThickLine(buf, 24, 48, 31, 51, 2, 76, 255, 212, 255);
    drawThickLine(buf, 31, 51, 38, 48, 2, 46, 236, 156, 255);
    fillRect(buf, 30, 51, 4, 2, 186, 255, 232, 255);

    // Orbiting side retro energy diamond shards
    fillRect(buf, 15, 33, 3, 3, 98, 255, 218, 255);
    setPx(buf, 16, 34, 236, 255, 250, 255);
    fillRect(buf, 46, 33, 3, 3, 98, 255, 218, 255);
    setPx(buf, 47, 34, 236, 255, 250, 255);

    // Deep dark emerald-black 1px outline so beacon pops even against bright walls
    addOutline(buf, 8, 24, 20);
    return finalizeSprite(buf);
  }

  // =========================================================================
  // Public Module: Game.Textures
  // =========================================================================

  let initialized = false;

  const Textures = {
    TEX_SIZE: TEX_SIZE,
    walls: {},
    sprites: {},

    init: function init(force) {
      if (initialized && !force) return Textures;

      Textures.walls = {
        1: buildRedBrickWall(),
        2: buildMossyStoneWall(),
        3: buildSteelBunkerWall(),
        4: buildBannerStoneWall(),
        5: buildExitDoorWall()
      };

      Textures.sprites = {
        guard_walk1: buildGuardSprite('walk1'),
        guard_walk2: buildGuardSprite('walk2'),
        guard_attack: buildGuardSprite('attack'),
        guard_hurt: buildGuardSprite('hurt'),
        guard_dead: buildGuardDeadSprite(),

        demon_walk1: buildDemonSprite('walk1'),
        demon_walk2: buildDemonSprite('walk2'),
        demon_attack: buildDemonSprite('attack'),
        demon_hurt: buildDemonSprite('hurt'),
        demon_dead: buildDemonDeadSprite(),

        medkit: buildMedkitSprite(),
        ammo: buildAmmoSprite(),
        exit_beacon: buildExitBeaconSprite()
      };

      initialized = true;
      return Textures;
    }
  };

  Game.Textures = Textures;
  // Auto-initialize on load (safe to call Game.Textures.init() again idempotently)
  Textures.init();
})(window);
