// Deterministic procedural 64x64 pixel-art texture generator (pure vanilla JS).
// Produces packed Uint32Array RGBA textures indexed by (y * TEX_SIZE + x).
G.Textures = (function () {
  const SIZE = G.CONST.TEX_SIZE;
  const MASK = SIZE - 1;
  const packRGBA = G.packRGBA;
  const clamp = G.clamp;

  // raycaster.js pairs plane = (-dirY, dirX) (Y-down screen space) with LodeV's
  // flip condition, which maps texX = 63 -> screen left and texX = 0 -> screen right.
  // Pre-mirroring glyph X keeps "EXIT" readable left-to-right on all wall facings.
  // Set to false if raycaster.js texX orientation is ever inverted.
  const MIRROR_EXIT_TEXT = false;

  // --- Deterministic PRNG & seamless 2D noise helpers ---

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Fast deterministic 2D integer hash returning [0, 1).
  function hash2D(x, y, seed) {
    let h =
      Math.imul(x | 0, 374761393) ^
      Math.imul(y | 0, 668265263) ^
      Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  // Seamless tileable smooth value noise on a [0, period) torus returning [0, 1).
  function tileNoise(x, y, cellSize, seed) {
    const period = Math.max(1, Math.round(SIZE / cellSize));
    const fx = x / cellSize;
    const fy = y / cellSize;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const tx = fx - ix;
    const ty = fy - iy;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);

    const x0 = ((ix % period) + period) % period;
    const y0 = ((iy % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;

    const n00 = hash2D(x0, y0, seed);
    const n10 = hash2D(x1, y0, seed);
    const n01 = hash2D(x0, y1, seed);
    const n11 = hash2D(x1, y1, seed);

    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  }

  function packClamped(r, g, b) {
    return packRGBA(clamp(r | 0, 0, 255), clamp(g | 0, 0, 255), clamp(b | 0, 0, 255), 255);
  }

  function setPx(tex, x, y, r, g, b) {
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return;
    tex[y * SIZE + x] = packClamped(r, g, b);
  }

  function blendPx(tex, x, y, r, g, b, alpha) {
    if (x < 0 || x >= SIZE || y < 0 || y >= SIZE) return;
    const idx = y * SIZE + x;
    const c = tex[idx];
    const br = G.unpackR(c);
    const bg = G.unpackG(c);
    const bb = G.unpackB(c);
    const inv = 1 - alpha;
    tex[idx] = packClamped(br * inv + r * alpha, bg * inv + g * alpha, bb * inv + b * alpha);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // --- Shared carved stone backdrop helper (reused by walls[2] and walls[4]) ---

  function drawAshlarBase(tex, seed, withMoss) {
    const rowH = 16;
    const blockW = 32;
    const rowOffsets = [0, 16, 8, 24];

    for (let y = 0; y < SIZE; y++) {
      const row = (y / rowH) | 0;
      const ly = y - row * rowH;
      const off = rowOffsets[row & 3];

      for (let x = 0; x < SIZE; x++) {
        const sx = (x + off) & MASK;
        const col = (sx / blockW) | 0;
        const lx = sx - col * blockW;

        const blockHash = hash2D(col, row, seed);
        const blockWarm = hash2D(col + 17, row + 31, seed + 5) - 0.5;
        const grit = (hash2D(x, y, seed + 13) - 0.5) * 13;
        const macro = (tileNoise(x, y, 8, seed + 29) - 0.5) * 18;
        const micro = (tileNoise(x, y, 4, seed + 41) - 0.5) * 10;

        const isMortar = ly === 0 || lx === 0;
        let r, g, b;

        if (isMortar) {
          const mg = (hash2D(x, y, seed + 71) - 0.5) * 9;
          r = 35 + mg;
          g = 40 + mg;
          b = 50 + mg;
        } else {
          // Cool grey-blue dressed fortress stone
          const tone = 104 + (blockHash - 0.5) * 28 + macro + micro + grit;
          r = tone - 8 + blockWarm * 10;
          g = tone + 2 + blockWarm * 3;
          b = tone + 19 - blockWarm * 8;

          // Crisp chiseled 2px bevel edges
          if (ly === 1 || lx === 1) {
            r += 26;
            g += 28;
            b += 30;
          } else if (ly === 2 || lx === 2) {
            r += 11;
            g += 12;
            b += 13;
          }
          if (ly === rowH - 1 || lx === blockW - 1) {
            r -= 32;
            g -= 32;
            b -= 28;
          } else if (ly === rowH - 2 || lx === blockW - 2) {
            r -= 14;
            g -= 14;
            b -= 12;
          }

          // Subtle chipped corner bevel darkening
          if ((ly === 1 || ly === rowH - 1) && (lx === 1 || lx === blockW - 1)) {
            r -= 14;
            g -= 14;
            b -= 12;
          }

          // Faint damp darkening toward the floor edge
          if (y >= 46) {
            const d = (y - 46) / 18;
            const mult = 1 - d * 0.2;
            r *= mult;
            g *= mult;
            b *= mult;
          }
          // Mild age darkening near ceiling edge
          if (y < 8) {
            const d = (8 - y) / 8;
            const mult = 1 - d * 0.16;
            r *= mult;
            g *= mult;
            b *= mult;
          }
        }

        setPx(tex, x, y, r, g, b);
      }
    }

    // Carved hairline cracks with adjacent light ridge for relief
    const cracks = [
      [
        [9, 4], [10, 5], [10, 6], [11, 7], [12, 8], [12, 9], [11, 10], [10, 11],
      ],
      [
        [44, 19], [45, 20], [46, 21], [45, 22], [44, 23], [44, 24], [45, 25],
        [46, 21], [47, 21], [48, 22],
      ],
      [
        [20, 35], [21, 36], [22, 37], [22, 38], [23, 39], [24, 40], [23, 41],
      ],
      [
        [52, 51], [53, 52], [53, 53], [54, 54], [55, 55], [56, 56],
      ],
    ];
    for (let i = 0; i < cracks.length; i++) {
      const pts = cracks[i];
      for (let j = 0; j < pts.length; j++) {
        const cx = pts[j][0];
        const cy = pts[j][1];
        blendPx(tex, cx + 1, cy, 152, 168, 188, 0.35);
        blendPx(tex, cx, cy, 24, 28, 36, 0.85);
      }
    }

    // Subtle moss tufts creeping up the bottom two rows of mortar
    if (withMoss) {
      const rng = mulberry32(seed + 505);
      for (let x = 0; x < SIZE; x++) {
        const bottomReach = 2 + Math.floor(tileNoise(x, 60, 6, seed + 88) * 6);
        for (let y = SIZE - bottomReach; y < SIZE; y++) {
          const n = hash2D(x, y, seed + 93);
          const fade = (y - (SIZE - bottomReach)) / Math.max(1, bottomReach);
          if (n < 0.38 + fade * 0.48) {
            const mr = 46 + (n * 30) | 0;
            const mg = 84 + (n * 42) | 0;
            const mb = 40 + (n * 22) | 0;
            blendPx(tex, x, y, mr, mg, mb, 0.58 + fade * 0.3);
          }
        }
      }

      // Row 2-3 horizontal mortar seam at y = 32 & y = 48
      const seamYs = [32, 48];
      for (let s = 0; s < seamYs.length; s++) {
        const sy = seamYs[s];
        const intensity = s === 0 ? 0.35 : 0.78;
        for (let x = 0; x < SIZE; x++) {
          const clump = tileNoise(x, sy, 8, seed + 120 + s * 19);
          if (clump > 0.48) {
            const reach = 1 + Math.floor((clump - 0.48) * 8 * intensity);
            for (let dy = -reach; dy <= Math.max(1, reach >> 1); dy++) {
              const py = sy + dy;
              if (py < 31 || py >= SIZE) continue;
              const n = rng();
              if (n < 0.65 * intensity + 0.15) {
                const bright = dy < 0 ? 10 : -8;
                blendPx(tex, x, py, 50 + bright, 96 + bright, 44 + bright * 0.5, 0.65 * intensity);
              }
            }
          }
        }
      }

      // Small moss creepers up vertical mortar lines in lower two rows
      const vertSeams = [
        { x: 8, y0: 32, y1: 48 },
        { x: 40, y0: 32, y1: 48 },
        { x: 24, y0: 48, y1: 63 },
        { x: 56, y0: 48, y1: 63 },
      ];
      for (let v = 0; v < vertSeams.length; v++) {
        const vs = vertSeams[v];
        for (let y = vs.y0; y <= vs.y1; y++) {
          const f = (y - vs.y0) / Math.max(1, vs.y1 - vs.y0);
          for (let dx = -2; dx <= 2; dx++) {
            if (Math.abs(dx) === 2 && rng() > f * 0.45) continue;
            if (rng() < 0.25 + f * 0.55 - Math.abs(dx) * 0.18) {
              const px = (vs.x + dx + SIZE) & MASK;
              blendPx(tex, px, y, 48 + rng() * 20, 88 + rng() * 32, 42 + rng() * 14, 0.68);
            }
          }
        }
      }
    }
  }

  // --- 1. Weathered Red/Terracotta Brick Wall ---

  function generateBrickWall() {
    const tex = new Uint32Array(SIZE * SIZE);
    const seed = 1001;
    const brickH = 8;
    const brickW = 16;

    // Warm, vibrant Wolf3D / DOOM terracotta & crimson brick palette
    const palette = [
      [172, 68, 44],
      [152, 52, 38],
      [182, 82, 48],
      [142, 54, 42],
      [164, 62, 40],
      [126, 48, 38],
      [176, 74, 42],
      [158, 60, 46],
    ];

    for (let y = 0; y < SIZE; y++) {
      const row = (y / brickH) | 0;
      const ly = y - row * brickH;
      const rowOff = (row & 1) ? 8 : 0;

      for (let x = 0; x < SIZE; x++) {
        const sx = (x + rowOff) & MASK;
        const col = (sx / brickW) | 0;
        const lx = sx - col * brickW;
        const isMortar = ly === 0 || lx === 0;

        const grit = (hash2D(x, y, seed + 17) - 0.5) * 18;
        const macro = (tileNoise(x, y, 8, seed + 31) - 0.5) * 16;
        let r, g, b;

        if (isMortar) {
          // Recessed dark warm mortar with subtle grit
          const m = (hash2D(x, y, seed + 43) - 0.5) * 10;
          r = 44 + m;
          g = 32 + m * 0.8;
          b = 29 + m * 0.8;
          if (ly === 0) {
            // Horizontal bed joint slightly deeper
            r -= 7;
            g -= 5;
            b -= 5;
          }
        } else {
          const pIdx = Math.floor(hash2D(col, row, seed) * palette.length);
          const base = palette[pIdx];
          const shade = (hash2D(col + 13, row + 7, seed + 9) - 0.5) * 20;

          r = base[0] + shade + macro + grit;
          g = base[1] + shade * 0.65 + macro * 0.55 + grit * 0.6;
          b = base[2] + shade * 0.5 + macro * 0.45 + grit * 0.5;

          // Subtle bevel highlight on top/left, crisp shadow on bottom/right
          if (ly === 1) {
            r += 28;
            g += 19;
            b += 12;
          } else if (lx === 1) {
            r += 16;
            g += 11;
            b += 7;
          }
          if (ly === brickH - 1) {
            r -= 32;
            g -= 22;
            b -= 16;
          } else if (lx === brickW - 1) {
            r -= 22;
            g -= 15;
            b -= 12;
          }

          // Subtle brick face pitting / weathered grain
          const pit = hash2D(x, y, seed + 89);
          if (pit < 0.045) {
            r -= 26;
            g -= 18;
            b -= 14;
          } else if (pit > 0.965) {
            r += 18;
            g += 13;
            b += 9;
          }

          // Slight edge rounding on brick corners
          if ((ly === 1 || ly === brickH - 1) && (lx === 1 || lx === brickW - 1)) {
            r -= 16;
            g -= 12;
            b -= 10;
          }
        }

        // Light soot near top edge with soft vertical streaks
        if (y < 14) {
          const streak = tileNoise(x, 4, 4, seed + 123);
          const sootT = ((14 - y) / 14) * (0.45 + streak * 0.55);
          const k = 1 - sootT * 0.36;
          r *= k;
          g *= k;
          b *= k * 1.03;
        }

        // Damp darkening near bottom edge + very subtle moss flecks
        if (y >= 48) {
          const dampNoise = tileNoise(x, y, 6, seed + 167);
          const dampT = ((y - 48) / 16) * (0.55 + dampNoise * 0.45);
          const k = 1 - dampT * 0.42;
          r *= k;
          g *= k * (1 + dampT * 0.09);
          b *= k * 1.02;
          if (isMortar && y >= 56 && dampNoise > 0.58) {
            r = lerp(r, 44, 0.5);
            g = lerp(g, 64, 0.5);
            b = lerp(b, 34, 0.5);
          }
        }

        setPx(tex, x, y, r, g, b);
      }
    }

    return tex;
  }

  // --- 2. Carved Grey-Blue Fortress Ashlar Stone ---

  function generateAshlarStone() {
    const tex = new Uint32Array(SIZE * SIZE);
    drawAshlarBase(tex, 2002, true);
    return tex;
  }

  // --- 3. Industrial Steel Tech / Iron Panel ---

  function generateSteelPanel() {
    const tex = new Uint32Array(SIZE * SIZE);
    const seed = 3003;

    // Brushed dark slate-blue steel plating base
    for (let y = 0; y < SIZE; y++) {
      const brushRow = (hash2D(0, y, seed + 3) - 0.5) * 9;
      for (let x = 0; x < SIZE; x++) {
        const brushFine = (tileNoise(x * 0.25, y, 2, seed + 11) - 0.5) * 8;
        const grit = (hash2D(x, y, seed + 23) - 0.5) * 6;
        const macro = (tileNoise(x, y, 16, seed + 37) - 0.5) * 14;

        let r = 64 + brushRow + brushFine + grit + macro * 0.8;
        let g = 75 + brushRow + brushFine + grit + macro * 0.9;
        let b = 94 + brushRow + brushFine + grit + macro;

        // Subtle panel bevel & structural framing seams
        if (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1) {
          r -= 34;
          g -= 36;
          b -= 38;
        } else if (x === 1 || y === 1) {
          r += 24;
          g += 26;
          b += 30;
        } else if (x === SIZE - 2 || y === SIZE - 2) {
          r -= 20;
          g -= 22;
          b -= 24;
        }

        // Outer vertical side ribs (x = 7 and x = 56)
        if (x === 7 || x === 56) {
          r -= 30;
          g -= 32;
          b -= 34;
        } else if (x === 8) {
          r += 20;
          g += 22;
          b += 25;
        } else if (x === 55) {
          r -= 16;
          g -= 18;
          b -= 20;
        }

        // Upper horizontal cross-seam (y = 9)
        if (y === 9) {
          r -= 30;
          g -= 32;
          b -= 34;
        } else if (y === 10) {
          r += 18;
          g += 20;
          b += 24;
        } else if (y === 8) {
          r -= 14;
          g -= 16;
          b -= 18;
        }

        // Side plate darker backing
        if (x < 7 || x > 56 || y < 9) {
          r -= 6;
          g -= 6;
          b -= 5;
        }

        // Diagonal yellow-black hazard stripe band along lower edge (y = 52..60)
        if (y === 50 || y === 61) {
          r = 22;
          g = 24;
          b = 30;
        } else if (y === 51) {
          r = 104;
          g = 114;
          b = 130;
        } else if (y >= 52 && y <= 60) {
          const stripe = ((x + y) & 15) < 8;
          const wear = (hash2D(x, y, seed + 61) - 0.5) * 18;
          const oil = (tileNoise(x, y, 8, seed + 79) - 0.5) * 26;
          if (stripe) {
            r = 224 + wear + oil * 0.5;
            g = 174 + wear * 0.8 + oil * 0.4;
            b = 32 + wear * 0.3;
          } else {
            r = 22 + wear * 0.35;
            g = 23 + wear * 0.35;
            b = 28 + wear * 0.35;
          }
          // Inner top/bottom shading on hazard band
          if (y === 52) {
            r *= 0.82;
            g *= 0.82;
            b *= 0.82;
          } else if (y === 60) {
            r *= 0.72;
            g *= 0.72;
            b *= 0.72;
          }
        } else if (y === 62) {
          r = 44;
          g = 50;
          b = 62;
        }

        setPx(tex, x, y, r, g, b);
      }
    }

    // Recessed central louver / vent panel (x = 13..50, y = 15..44)
    const lx0 = 13;
    const lx1 = 50;
    const ly0 = 15;
    const ly1 = 44;

    for (let y = ly0 - 1; y <= ly1 + 1; y++) {
      for (let x = lx0 - 1; x <= lx1 + 1; x++) {
        if (y === ly0 - 1 || x === lx0 - 1) {
          setPx(tex, x, y, 30, 34, 44);
        } else if (y === ly1 + 1 || x === lx1 + 1) {
          setPx(tex, x, y, 106, 118, 138);
        } else if (y === ly0 || y === ly1 || x === lx0 || x === lx1) {
          setPx(tex, x, y, 42, 48, 60);
        } else {
          // Dark vent interior cavity
          const gNoise = (hash2D(x, y, seed + 111) - 0.5) * 6;
          setPx(tex, x, y, 22 + gNoise, 26 + gNoise, 34 + gNoise);
        }
      }
    }

    // Horizontal angled metal louver slats inside the cavity
    for (let slat = 0; slat < 6; slat++) {
      const sy = ly0 + 2 + slat * 4;
      for (let x = lx0 + 2; x <= lx1 - 2; x++) {
        const brushed = (tileNoise(x, sy, 4, seed + 131 + slat) - 0.5) * 14;
        // Bright angled top edge of slat
        setPx(tex, x, sy, 98 + brushed, 110 + brushed, 128 + brushed);
        // Mid slat face
        setPx(tex, x, sy + 1, 60 + brushed * 0.7, 68 + brushed * 0.7, 82 + brushed * 0.7);
        // Deep underside shadow gap
        setPx(tex, x, sy + 2, 16, 18, 25);
        // Dark interior gap below
        setPx(tex, x, sy + 3, 24, 28, 36);
      }
    }

    // Side status indicator strip on the upper bezel above the louver (y = 11..13)
    // and flanking right/left panel edge for amber & cyan glowing LEDs
    function drawLED(cx, cy, cr, cg, cb) {
      // Soft ambient glow halo on surrounding steel
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (d > 3) continue;
          const a = d === 0 ? 0.9 : d === 1 ? 0.5 : d === 2 ? 0.24 : 0.1;
          blendPx(tex, cx + dx, cy + dy, cr, cg, cb, a);
        }
      }
      // Subtle dark recess shadow above-left
      setPx(tex, cx - 1, cy - 1, 18, 22, 28);
      // Glowing 2x2 diode core with bright specular top-left pixel
      setPx(tex, cx, cy, Math.min(255, cr + 90), Math.min(255, cg + 90), Math.min(255, cb + 90));
      setPx(tex, cx + 1, cy, cr, cg, cb);
      setPx(tex, cx, cy + 1, cr * 0.9, cg * 0.9, cb * 0.9);
      setPx(tex, cx + 1, cy + 1, cr * 0.72, cg * 0.72, cb * 0.72);
    }

    // Compact dark indicator housing strip centered below louver (y = 46..49)
    for (let y = 46; y <= 49; y++) {
      for (let x = 20; x <= 43; x++) {
        setPx(tex, x, y, 28, 32, 40);
      }
    }
    // Glowing amber & cyan LEDs (high-contrast industrial telemetry, evenly spaced)
    drawLED(22, 47, 255, 168, 32); // Amber 1
    drawLED(28, 47, 255, 146, 26); // Amber 2
    drawLED(34, 47, 40, 232, 255); // Cyan 1
    drawLED(40, 47, 48, 224, 248); // Cyan 2

    // Also mirror a pair of tiny vertical accent pips on upper side rails
    drawLED(4, 20, 255, 168, 36);
    drawLED(59, 20, 44, 228, 255);

    // Corner rivets / hex bolts
    function drawRivet(rx, ry) {
      setPx(tex, rx, ry, 134, 146, 166);
      setPx(tex, rx + 1, ry, 86, 96, 114);
      setPx(tex, rx, ry + 1, 78, 88, 106);
      setPx(tex, rx + 1, ry + 1, 24, 28, 36);
    }

    const rivets = [
      [3, 3], [59, 3],
      [11, 4], [24, 4], [38, 4], [51, 4],
      [3, 12], [59, 12],
      [3, 30], [59, 30],
      [3, 46], [59, 46],
      [10, 46], [52, 46],
      [3, 55], [59, 55],
    ];
    for (let i = 0; i < rivets.length; i++) {
      drawRivet(rivets[i][0], rivets[i][1]);
    }

    return tex;
  }

  // --- 4. Ornate Citadel Banner Stone ---

  function generateBannerStone() {
    const tex = new Uint32Array(SIZE * SIZE);
    const seed = 4004;

    // Dressed fortress stone backdrop (matches walls[2] architectural family)
    drawAshlarBase(tex, 2002, true);

    // Banner bounds (symmetric horizontally around x = 31.5)
    const bx0 = 17;
    const bx1 = 46;
    const byTop = 9;
    const byRectEnd = 44;
    const byTip = 56;
    const halfW = (bx1 - bx0) * 0.5;
    const cx = (bx0 + bx1) * 0.5;

    // Helper: banner vertical bottom y at a given x (classic pointed pennant)
    function bannerBottomY(x) {
      const dist = Math.abs(x - cx) / halfW; // 0 center .. 1 edge
      return Math.round(byTip - dist * (byTip - byRectEnd));
    }

    // Drop shadow behind rod and banner for layered 3D relief
    for (let x = 9; x <= 55; x++) {
      blendPx(tex, x, 9, 12, 14, 20, 0.55);
      blendPx(tex, x, 10, 14, 16, 22, 0.35);
    }
    for (let x = bx0 - 1; x <= bx1 + 2; x++) {
      const bot = bannerBottomY(clamp(x, bx0, bx1));
      for (let y = byTop; y <= bot + 2; y++) {
        if (x < bx0 || x > bx1 || y > bot) {
          blendPx(tex, x, y, 12, 12, 18, 0.48);
        }
      }
    }

    // Rich crimson hanging banner with fabric folds & gold trim border
    for (let x = bx0; x <= bx1; x++) {
      const bot = bannerBottomY(x);
      // Soft cloth pleat wave (symmetric across cx)
      const rel = (x - cx) / halfW;
      const fold = Math.sin(Math.abs(rel) * Math.PI * 3.0) * 0.16;
      const edgeDistX = Math.min(x - bx0, bx1 - x);

      for (let y = byTop; y <= bot; y++) {
        const edgeDistYTop = y - byTop;
        const edgeDistYBot = bot - y;
        const edgeDist = Math.min(edgeDistX, edgeDistYTop, edgeDistYBot);
        const weave = (hash2D(x, y, seed + 19) - 0.5) * 14;

        // Vertical light falloff (warmer near top, slightly richer/darker toward tip)
        const vShade = 1.06 - ((y - byTop) / (byTip - byTop)) * 0.24 + fold;

        // Gold trim band (outer 1px dark bronze shadow + 2px luminous gold border)
        const isOuterEdge = edgeDistX === 0 || edgeDistYTop === 0 || edgeDistYBot === 0;
        const isGoldTrim = edgeDist === 1 || edgeDist === 2;
        const isInnerSeam = edgeDist === 3;

        if (isOuterEdge) {
          setPx(tex, x, y, 92, 62, 18);
        } else if (isGoldTrim) {
          const gHi = edgeDist === 1 ? 22 : -10;
          const gr = (218 + gHi + weave * 0.5) * (0.94 + fold * 0.7);
          const gg = (172 + gHi * 0.8 + weave * 0.4) * (0.94 + fold * 0.7);
          const gb = (58 + gHi * 0.3) * (0.94 + fold * 0.7);
          setPx(tex, x, y, gr, gg, gb);
        } else if (isInnerSeam) {
          setPx(tex, x, y, 102, 18, 24);
        } else {
          // Royal crimson velvet/cloth
          let r = (164 + weave) * vShade;
          let g = (28 + weave * 0.25) * vShade;
          let b = (36 + weave * 0.3) * vShade;
          // Subtle inner horizontal weave threads
          if ((y & 3) === 0) {
            r -= 7;
            g -= 2;
            b -= 2;
          }
          setPx(tex, x, y, r, g, b);
        }
      }
    }

    // Centered geometric gold diamond + chevron crest emblem (symmetric around cx=31.5)
    const emblemCY = 27.5;
    for (let y = 14; y <= 46; y++) {
      for (let x = bx0 + 3; x <= bx1 - 3; x++) {
        const dx = Math.abs(x - cx);
        const dy = Math.abs(y - emblemCY);
        const manhattan = dx * 1.15 + dy * 0.88;

        // Outer gold diamond frame
        if (manhattan >= 7.6 && manhattan <= 9.6) {
          const hi = y < emblemCY ? 28 : -16;
          setPx(tex, x, y, 228 + hi, 184 + hi * 0.8, 62 + hi * 0.3);
        } else if (manhattan > 5.0 && manhattan < 7.6) {
          // Deep wine inner band inside the crest
          setPx(tex, x, y, 92, 16, 22);
        } else if (manhattan <= 5.0) {
          // Radiant inner gold diamond core
          const innerHi = (5 - manhattan) * 9 + (y < emblemCY ? 14 : -8);
          setPx(tex, x, y, 218 + innerHi, 174 + innerHi * 0.8, 56 + innerHi * 0.4);
        }

        // Crisp dark outline around the outer diamond
        if (manhattan > 9.6 && manhattan <= 10.6) {
          blendPx(tex, x, y, 56, 12, 16, 0.72);
        }

        // Lower matching gold chevron flourish (pointing down toward banner tip)
        if (y >= 36 && y <= 46 && dx <= 8.5) {
          const chevCenterY = 44 - dx * 0.72;
          const chevDist = Math.abs(y - chevCenterY);
          if (chevDist <= 0.85) {
            setPx(tex, x, y, 238, 194, 74);
          } else if (chevDist > 0.85 && chevDist <= 1.7) {
            blendPx(tex, x, y, 76, 14, 18, 0.72);
          }
        }
      }
    }

    // Center dark pin dot inside the diamond for razor crispness
    setPx(tex, 31, 27, 130, 26, 30);
    setPx(tex, 32, 27, 130, 26, 30);
    setPx(tex, 31, 28, 108, 18, 22);
    setPx(tex, 32, 28, 108, 18, 22);

    // Subtle crisp upper crown diamond pip + flanking accent dots above crest
    setPx(tex, 31, 15, 246, 206, 86);
    setPx(tex, 32, 15, 246, 206, 86);
    setPx(tex, 31, 16, 212, 166, 52);
    setPx(tex, 32, 16, 212, 166, 52);
    setPx(tex, 25, 16, 226, 180, 62);
    setPx(tex, 38, 16, 226, 180, 62);

    // Decorative forged iron mounting rod near the top (y = 5..8)
    for (let x = 11; x <= 52; x++) {
      setPx(tex, x, 5, 36, 40, 50);
      setPx(tex, x, 6, 114, 124, 142); // bright metallic highlight ridge
      setPx(tex, x, 7, 68, 74, 88);
      setPx(tex, x, 8, 28, 32, 42);
    }
    // Iron mounting brackets into stone wall
    const brackets = [13, 49];
    for (let i = 0; i < brackets.length; i++) {
      const bx = brackets[i];
      for (let y = 3; y <= 9; y++) {
        setPx(tex, bx, y, 48, 52, 64);
        setPx(tex, bx + 1, y, 92, 100, 116);
      }
      setPx(tex, bx, 4, 148, 158, 178); // bolt specular
    }
    // Ornate brass/gold ball finials on both ends of the iron rod
    const finials = [9, 54];
    for (let i = 0; i < finials.length; i++) {
      const fx = finials[i];
      for (let y = 4; y <= 9; y++) {
        for (let x = fx - 1; x <= fx + 1; x++) {
          const isCorner = (x === fx - 1 || x === fx + 1) && (y === 4 || y === 9);
          if (isCorner) continue;
          const dist = Math.hypot(x - fx, y - 6.3);
          const tone = clamp(1 - dist * 0.25, 0.35, 1.1);
          setPx(tex, x, y, 224 * tone, 176 * tone, 56 * tone);
        }
      }
      setPx(tex, fx, 5, 255, 232, 136);
    }
    // Iron suspension rings connecting banner top to rod
    const rings = [20, 27, 36, 43];
    for (let i = 0; i < rings.length; i++) {
      const rx = rings[i];
      setPx(tex, rx, 7, 174, 136, 48);
      setPx(tex, rx, 8, 226, 182, 64);
      setPx(tex, rx, 9, 138, 98, 28);
    }

    return tex;
  }

  // --- 5. Glowing EXIT Gate Bulkhead ---

  function generateExitGate() {
    const tex = new Uint32Array(SIZE * SIZE);
    const seed = 5005;

    const px0 = 9;
    const px1 = 54;
    const py0 = 8;
    const py1 = 56;

    // Heavy dark steel bulkhead doorframe + glowing emerald-cyan energy portal
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const inPortal = x >= px0 && x <= px1 && y >= py0 && y <= py1;

        if (!inPortal) {
          // Dark riveted gunmetal steel doorframe
          const brush = (hash2D(0, y, seed + 5) - 0.5) * 6;
          const grit = (hash2D(x, y, seed + 13) - 0.5) * 7;
          const macro = (tileNoise(x, y, 8, seed + 29) - 0.5) * 10;

          let r = 34 + brush + grit + macro * 0.7;
          let g = 40 + brush + grit + macro * 0.8;
          let b = 49 + brush + grit + macro;

          // Outer edge bevel
          if (x === 0 || y === 0 || x === SIZE - 1 || y === SIZE - 1) {
            r -= 16;
            g -= 18;
            b -= 20;
          } else if (x === 1 || y === 1) {
            r += 20;
            g += 22;
            b += 26;
          } else if (x === SIZE - 2 || y === SIZE - 2) {
            r -= 12;
            g -= 14;
            b -= 16;
          }

          // Vertical recessed steel seam channels on side pillars
          if ((x === 4 || x === 59) && y >= 8 && y <= 55) {
            r -= 12;
            g -= 14;
            b -= 16;
          }

          // Subtle threshold hazard bar ticks along bottom steel sill
          if (y >= 59 && y <= 61 && x >= 10 && x <= 53) {
            const on = ((x + y) & 7) < 4;
            if (on) {
              r = 26;
              g = 112;
              b = 84;
            } else {
              r = 18;
              g = 22;
              b = 26;
            }
          }

          // Inner chamfered portal rim with crisp emerald light bounce
          const nearLeft = x === px0 - 1 && y >= py0 - 1 && y <= py1 + 1;
          const nearRight = x === px1 + 1 && y >= py0 - 1 && y <= py1 + 1;
          const nearTop = y === py0 - 1 && x >= px0 - 1 && x <= px1 + 1;
          const nearBot = y === py1 + 1 && x >= px0 - 1 && x <= px1 + 1;
          if (nearLeft || nearRight || nearTop || nearBot) {
            r = 46;
            g = 212;
            b = 152;
          } else if (
            x >= px0 - 2 && x <= px1 + 2 &&
            y >= py0 - 2 && y <= py1 + 2
          ) {
            r = lerp(r, 22, 0.55);
            g = lerp(g, 118, 0.55);
            b = lerp(b, 86, 0.55);
          }

          setPx(tex, x, y, r, g, b);
        } else {
          // Glowing emerald-cyan energy portal interior
          const nx = (x - (px0 + px1) * 0.5) / ((px1 - px0) * 0.5); // -1..1
          const ny = (y - 36) / 24; // centered slightly lower for luminous core
          const rad = Math.hypot(nx * 0.92, ny * 0.85);
          const core = clamp(1 - rad * 0.72, 0, 1);

          // Horizontal scan ripples & shimmering energy bars
          const wave = Math.sin(y * 0.62) * 0.5 + 0.5;
          const fineScan = (y & 3) === 0 ? 1 : (y & 3) === 2 ? -0.45 : 0.1;
          const swirl = (tileNoise(x, y, 8, seed + 61) - 0.5) * 0.22;
          const energy = clamp(core * 0.85 + wave * 0.14 + swirl + fineScan * 0.08, 0, 1);

          let r = lerp(6, 74, energy * energy);
          let g = lerp(68, 246, energy);
          let b = lerp(58, 212, Math.pow(energy, 0.88));

          // Bright thin vertical energy edge seams
          if (x === px0 || x === px1) {
            r = 8;
            g = 112;
            b = 88;
          } else if (x === px0 + 1 || x === px1 - 1) {
            g += 32;
            b += 26;
          }

          // Top/bottom inner shadow for recessed portal depth
          if (y === py0 || y === py1) {
            r *= 0.45;
            g *= 0.55;
            b *= 0.55;
          }

          setPx(tex, x, y, r, g, b);
        }
      }
    }

    // Steel bulkhead rivets & corner emerald beacon pips
    const rivets = [
      [3, 12], [59, 12],
      [3, 24], [59, 24],
      [3, 38], [59, 38],
      [3, 50], [59, 50],
      [14, 3], [26, 3], [36, 3], [48, 3],
    ];
    for (let i = 0; i < rivets.length; i++) {
      const rx = rivets[i][0];
      const ry = rivets[i][1];
      setPx(tex, rx, ry, 92, 106, 122);
      setPx(tex, rx + 1, ry, 58, 66, 78);
      setPx(tex, rx, ry + 1, 52, 60, 72);
      setPx(tex, rx + 1, ry + 1, 16, 20, 26);
    }

    // Corner emerald portal beacons on the lintel
    const beacons = [
      [4, 4], [59, 4],
      [4, 59], [59, 59],
    ];
    for (let i = 0; i < beacons.length; i++) {
      const bx = beacons[i][0];
      const by = beacons[i][1];
      blendPx(tex, bx - 1, by, 40, 224, 154, 0.45);
      blendPx(tex, bx + 1, by, 40, 224, 154, 0.45);
      blendPx(tex, bx, by - 1, 40, 224, 154, 0.45);
      blendPx(tex, bx, by + 1, 40, 224, 154, 0.45);
      setPx(tex, bx, by, 198, 255, 228);
    }

    // Double upward glowing chevrons inside lower portal (symmetric around x=31.5)
    const chevY = [40, 49];
    for (let c = 0; c < chevY.length; c++) {
      const apexY = chevY[c] - 6;
      for (let dx = -12; dx <= 12; dx++) {
        const ax = 31.5 + dx;
        const baseY = apexY + Math.abs(dx) * 0.58;
        const xi = Math.floor(ax);
        const yi = Math.round(baseY);
        // Dark emerald shadow halo for strong separation
        blendPx(tex, xi, yi + 3, 2, 42, 36, 0.85);
        blendPx(tex, xi, yi - 1, 6, 62, 52, 0.65);
        // Crisp luminous chevron band (3px tall)
        setPx(tex, xi, yi, 220, 255, 240);
        setPx(tex, xi, yi + 1, 148, 255, 218);
        setPx(tex, xi, yi + 2, 54, 218, 172);
      }
    }

    // High-contrast recessed placard behind "EXIT" so letters stay razor sharp
    for (let y = 12; y <= 26; y++) {
      for (let x = 12; x <= 51; x++) {
        const isBorder = y === 12 || y === 26 || x === 12 || x === 51;
        if (isBorder) {
          setPx(tex, x, y, 78, 246, 198);
        } else {
          blendPx(tex, x, y, 4, 28, 26, 0.84);
        }
      }
    }

    // Bold pixel bitmap glyphs for "EXIT" (total width: 7+2+7+2+5+2+7 = 32 px, height = 9 px)
    const GLYPHS = {
      E: [
        '1111111',
        '1111111',
        '1100000',
        '1100000',
        '1111110',
        '1100000',
        '1100000',
        '1111111',
        '1111111',
      ],
      X: [
        '1100011',
        '1100011',
        '0110110',
        '0011100',
        '0011100',
        '0011100',
        '0110110',
        '1100011',
        '1100011',
      ],
      I: [
        '11111',
        '11111',
        '01110',
        '01110',
        '01110',
        '01110',
        '01110',
        '11111',
        '11111',
      ],
      T: [
        '1111111',
        '1111111',
        '0011100',
        '0011100',
        '0011100',
        '0011100',
        '0011100',
        '0011100',
        '0011100',
      ],
    };

    const word = 'EXIT';
    const startX = 16; // (64 - 32) / 2
    const startY = 15; // centered inside y = 12..26 placard

    // Helper mapping logical left->right X into texture X
    const mapTextX = (lx) => (MIRROR_EXIT_TEXT ? SIZE - 1 - lx : lx);

    // Drop shadow pass first
    let penX = startX;
    for (let i = 0; i < word.length; i++) {
      const g = GLYPHS[word[i]];
      for (let gy = 0; gy < g.length; gy++) {
        const row = g[gy];
        for (let gx = 0; gx < row.length; gx++) {
          if (row[gx] === '1') {
            setPx(tex, mapTextX(penX + gx + 1), startY + gy + 1, 2, 18, 16);
          }
        }
      }
      penX += g[0].length + 2;
    }

    // Bright luminous white-emerald glyph pass
    penX = startX;
    for (let i = 0; i < word.length; i++) {
      const g = GLYPHS[word[i]];
      for (let gy = 0; gy < g.length; gy++) {
        const row = g[gy];
        for (let gx = 0; gx < row.length; gx++) {
          if (row[gx] === '1') {
            const topShade = gy < 3 ? 255 : gy < 6 ? 228 : 178;
            setPx(tex, mapTextX(penX + gx), startY + gy, topShade, 255, gy < 4 ? 242 : 216);
          }
        }
      }
      penX += g[0].length + 2;
    }

    return tex;
  }

  // --- 6. Floor: Worn Dungeon Flagstones (anti-moire low-frequency design) ---

  function generateFloor() {
    const tex = new Uint32Array(SIZE * SIZE);
    const seed = 6006;

    // Large 32x32 staggered dark warm-slate tiles with soft 2px seams
    // Keeps distant perspective smooth with zero harsh moire shimmer.
    const tileH = 32;
    const tileW = 32;
    const tileTones = [
      [82, 75, 68], // warm taupe-slate
      [69, 71, 76], // dusty cool-slate
      [75, 70, 65], // mid warm flagstone
      [66, 65, 68], // darker neutral stone
    ];

    for (let y = 0; y < SIZE; y++) {
      const row = (y / tileH) | 0;
      const ly = y - row * tileH;
      const rowOff = (row & 1) ? 16 : 0;

      for (let x = 0; x < SIZE; x++) {
        const sx = (x + rowOff) & MASK;
        const col = (sx / tileW) | 0;
        const lx = sx - col * tileW;

        const base = tileTones[((row * 2 + col) & 3)];
        const jitter = (hash2D(col + 3, row + 7, seed) - 0.5) * 10;
        const wornMacro = (tileNoise(x, y, 16, seed + 17) - 0.5) * 14;
        const wornMid = (tileNoise(x, y, 8, seed + 31) - 0.5) * 9;
        const grit = (hash2D(x, y, seed + 47) - 0.5) * 9;

        const isMortar = ly === 0 || lx === 0;
        const isEdgeBevel = ly === 1 || lx === 1;
        const isShadowBevel = ly === tileH - 1 || lx === tileW - 1;

        let r, g, b;
        if (isMortar) {
          // Soft dark warm-grey seam (never pure black, prevents horizon flickering)
          const mg = (hash2D(x, y, seed + 61) - 0.5) * 6;
          r = 40 + mg;
          g = 38 + mg;
          b = 38 + mg;
        } else {
          r = base[0] + jitter + wornMacro + wornMid + grit;
          g = base[1] + jitter + wornMacro * 0.95 + wornMid * 0.9 + grit;
          b = base[2] + jitter + wornMacro * 0.9 + wornMid * 0.9 + grit;

          if (isEdgeBevel) {
            r += 9;
            g += 8;
            b += 7;
          } else if (isShadowBevel) {
            r -= 11;
            g -= 10;
            b -= 9;
          }
        }

        setPx(tex, x, y, r, g, b);
      }
    }

    // One subtle shallow worn hairline crack across a corner flagstone
    const crack = [
      [12, 11], [13, 12], [14, 12], [15, 13], [16, 14], [16, 15], [17, 16],
    ];
    for (let i = 0; i < crack.length; i++) {
      blendPx(tex, crack[i][0], crack[i][1], 42, 39, 38, 0.52);
    }

    return tex;
  }

  // --- 7. Ceiling: Dark Riveted Industrial Coffer Panels ---

  function generateCeiling() {
    const tex = new Uint32Array(SIZE * SIZE);
    const seed = 7007;

    // Deliberately darker & cooler than the floor (even before raycaster baseShade)
    // so floor/ceiling separation reads immediately at every angle and distance.
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        // 2x2 grid of recessed metal coffer panels separated by thick iron crossbeams
        const px = x & 31;
        const py = y & 31;
        const onBeam = px < 3 || px > 28 || py < 3 || py > 28;
        const onInnerBevel = !onBeam && (px === 3 || px === 28 || py === 3 || py === 28);
        const onSeam = px === 0 || py === 0;

        const grit = (hash2D(x, y, seed + 13) - 0.5) * 4;
        const brush = (tileNoise(x, y, 8, seed + 29) - 0.5) * 6;
        let r, g, b;

        if (onSeam) {
          r = 18;
          g = 21;
          b = 29;
        } else if (onBeam) {
          // Crossbeam girder face (slightly brighter than recessed panel)
          r = 45 + brush + grit;
          g = 51 + brush + grit;
          b = 65 + brush + grit;
          if (px === 1 || py === 1) {
            r += 9;
            g += 10;
            b += 12;
          } else if (px === 29 || py === 29) {
            r -= 10;
            g -= 11;
            b -= 12;
          }
        } else if (onInnerBevel) {
          // Recessed coffer edge shadow / catch light
          const lit = px === 28 || py === 28;
          r = lit ? 38 : 20;
          g = lit ? 44 : 23;
          b = lit ? 56 : 31;
        } else {
          // Deep blue-charcoal recessed panel interior
          r = 28 + brush * 0.7 + grit;
          g = 33 + brush * 0.8 + grit;
          b = 44 + brush + grit;

          // Subtle concentric stamped inner plate border
          if (px === 7 || px === 24 || py === 7 || py === 24) {
            if (px >= 7 && px <= 24 && py >= 7 && py <= 24) {
              r -= 5;
              g -= 6;
              b -= 7;
            }
          }
          // Subtle diagonal corner gusset shading
          const cdx = Math.min(px - 3, 28 - px);
          const cdy = Math.min(py - 3, 28 - py);
          if (cdx + cdy <= 3) {
            r += 6;
            g += 7;
            b += 9;
          }
        }

        setPx(tex, x, y, r, g, b);
      }
    }

    // Subtle corner bolts on each crossbeam intersection
    const offsets = [0, 32];
    for (let oy = 0; oy < offsets.length; oy++) {
      for (let ox = 0; ox < offsets.length; ox++) {
        const bx = offsets[ox];
        const by = offsets[oy];
        const bolts = [
          [bx + 2, by + 2],
          [bx + 29, by + 2],
          [bx + 2, by + 29],
          [bx + 29, by + 29],
        ];
        for (let i = 0; i < bolts.length; i++) {
          setPx(tex, bolts[i][0], bolts[i][1], 68, 76, 94);
        }
      }
    }

    return tex;
  }

  // --- Public API ---

  function generateAll() {
    const walls = {
      1: generateBrickWall(),
      2: generateAshlarStone(),
      3: generateSteelPanel(),
      4: generateBannerStone(),
      5: generateExitGate(),
    };
    const floor = generateFloor();
    const ceiling = generateCeiling();
    return { walls, floor, ceiling };
  }

  return {
    generateAll,
  };
})();
