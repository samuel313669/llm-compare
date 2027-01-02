// Procedural 16x16 pixel-art texture generator, padded atlas packer,
// shared Three.js materials, and isometric hotbar block icons.

function createTextureBundle(THREE) {
  const TILE_SIZE = 16;
  const PAD = 1;
  const CELL = TILE_SIZE + PAD * 2; // 18
  const COLS = 4;
  const ROWS = 4;
  const ATLAS_W = COLS * CELL; // 72
  const ATLAS_H = ROWS * CELL; // 72
  const UV_EPS = 0.05;

  function mulberry32(seed) {
    let t = seed >>> 0;
    return function next() {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), t | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
  }

  function makeCanvas(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  function createTilePainter(seed) {
    const canvas = makeCanvas(TILE_SIZE, TILE_SIZE);
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(TILE_SIZE, TILE_SIZE);
    const data = img.data;
    const rng = mulberry32(seed);

    function set(x, y, r, g, b, a = 255) {
      const ix = ((x % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const iy = ((y % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const idx = (iy * TILE_SIZE + ix) * 4;
      data[idx] = clampByte(r);
      data[idx + 1] = clampByte(g);
      data[idx + 2] = clampByte(b);
      data[idx + 3] = clampByte(a);
    }

    function setRgb(x, y, c, a = 255) {
      set(x, y, c[0], c[1], c[2], a);
    }

    function get(x, y) {
      const ix = ((x % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const iy = ((y % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const idx = (iy * TILE_SIZE + ix) * 4;
      return [data[idx], data[idx + 1], data[idx + 2], data[idx + 3]];
    }

    function pick(arr) {
      return arr[(rng() * arr.length) | 0];
    }

    function commit() {
      ctx.putImageData(img, 0, 0);
      return canvas;
    }

    return { canvas, data, rng, set, setRgb, get, pick, commit };
  }

  function shadeColor(c, mul) {
    return [clampByte(c[0] * mul), clampByte(c[1] * mul), clampByte(c[2] * mul)];
  }

  function lerpColor(a, b, t) {
    return [
      clampByte(a[0] + (b[0] - a[0]) * t),
      clampByte(a[1] + (b[1] - a[1]) * t),
      clampByte(a[2] + (b[2] - a[2]) * t),
    ];
  }

  function toroidDist(x1, y1, x2, y2) {
    let dx = Math.abs(x1 - x2);
    let dy = Math.abs(y1 - y2);
    if (dx > TILE_SIZE * 0.5) dx = TILE_SIZE - dx;
    if (dy > TILE_SIZE * 0.5) dy = TILE_SIZE - dy;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function buildDirtPixels(p) {
    const palette = [
      [134, 96, 67],
      [121, 85, 58],
      [148, 107, 73],
      [111, 77, 52],
      [158, 115, 81],
      [128, 91, 63],
    ];
    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        let c = p.pick(palette);
        const n = p.rng();
        if (n < 0.14) c = [94, 63, 40]; // dark soil clump
        else if (n > 0.91) c = [166, 126, 91]; // lighter grain
        p.setRgb(x, y, c);
      }
    }
    // Tiny scattered clumps & stone pebbles
    for (let i = 0; i < 6; i++) {
      const px = (p.rng() * TILE_SIZE) | 0;
      const py = (p.rng() * TILE_SIZE) | 0;
      p.setRgb(px, py, [88, 59, 38]);
      if (p.rng() < 0.65) p.setRgb(px + 1, py, [98, 67, 44]);
    }
    const pebbles = [
      [2, 5, [132, 126, 118]],
      [11, 9, [145, 138, 127]],
      [6, 13, [118, 112, 105]],
      [13, 14, [152, 145, 134]],
      [9, 4, [126, 120, 112]],
    ];
    for (let i = 0; i < pebbles.length; i++) {
      p.setRgb(pebbles[i][0], pebbles[i][1], pebbles[i][2]);
    }
  }

  function buildGrassTop() {
    const p = createTilePainter(0x101a01);
    const greens = [
      [94, 165, 48],
      [104, 178, 54],
      [86, 152, 43],
      [115, 189, 61],
      [78, 141, 39],
      [100, 171, 51],
    ];
    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        p.setRgb(x, y, p.pick(greens));
      }
    }
    // Subtle multi-pixel meadow tufts & highlights
    for (let i = 0; i < 18; i++) {
      const x = (p.rng() * TILE_SIZE) | 0;
      const y = (p.rng() * TILE_SIZE) | 0;
      p.setRgb(x, y, [130, 204, 72]);
      if (p.rng() < 0.5) p.setRgb(x, y + 1, [66, 124, 32]);
    }
    for (let i = 0; i < 10; i++) {
      const x = (p.rng() * TILE_SIZE) | 0;
      const y = (p.rng() * TILE_SIZE) | 0;
      p.setRgb(x, y, [63, 117, 31]);
      if (p.rng() < 0.45) p.setRgb(x + 1, y, [72, 131, 35]);
    }
    return p.commit();
  }

  function buildGrassSide() {
    const p = createTilePainter(0x202b02);
    buildDirtPixels(p);

    // Organic jagged overhang, strictly 3-5 pixels deep across every column
    const depths = [4, 3, 4, 5, 4, 3, 3, 4, 5, 4, 3, 3, 4, 5, 4, 3];
    const topGreens = [
      [108, 184, 57],
      [96, 169, 49],
      [122, 198, 67],
      [88, 156, 45],
    ];
    const midGreens = [
      [86, 154, 44],
      [95, 167, 48],
      [74, 138, 37],
      [106, 180, 55],
    ];
    const tipGreens = [
      [67, 126, 33],
      [75, 138, 38],
      [58, 112, 28],
    ];

    for (let x = 0; x < TILE_SIZE; x++) {
      const d = depths[x];
      for (let y = 0; y < d; y++) {
        if (y === 0) {
          p.setRgb(x, y, p.pick(topGreens));
        } else if (y === d - 1) {
          p.setRgb(x, y, p.pick(tipGreens));
        } else {
          p.setRgb(x, y, p.pick(midGreens));
        }
      }
      // Subtle grass tuft highlight peeking near top
      if (p.rng() < 0.35) {
        p.setRgb(x, 1, [126, 202, 70]);
      }
      // Contact shadow directly underneath overhang
      const under = p.get(x, d);
      p.setRgb(x, d, shadeColor(under, 0.64));
      if (d + 1 < TILE_SIZE) {
        const under2 = p.get(x, d + 1);
        p.setRgb(x, d + 1, shadeColor(under2, 0.87));
      }
    }
    return p.commit();
  }

  function buildDirt() {
    const p = createTilePainter(0x303c03);
    buildDirtPixels(p);
    return p.commit();
  }

  function buildCobblestone() {
    const p = createTilePainter(0x404d04);
    // 12 staggered seed points for interlocking irregular cobbles wrapping toroidally
    const seeds = [
      [2.0, 1.8, 0.96], [7.5, 1.5, 1.07], [13.2, 2.1, 0.92],
      [4.4, 5.4, 1.04], [10.2, 5.4, 0.94], [15.2, 5.8, 1.02],
      [1.8, 9.0, 0.93], [7.3, 9.1, 1.1], [12.8, 9.4, 0.97],
      [4.4, 13.0, 0.95], [9.9, 13.0, 1.08], [14.9, 13.2, 0.91],
    ];
    // Give each cobble a slightly distinct neutral cool-grey tone
    const cellIds = new Uint8Array(TILE_SIZE * TILE_SIZE);
    const cellShade = seeds.map((s, idx) => 104 + Math.round((s[2] - 0.9) * 165) + ((idx % 3) - 1) * 5);

    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        let best = 0;
        let bestD = 999;
        for (let i = 0; i < seeds.length; i++) {
          const sx = seeds[i][0];
          const sy = seeds[i][1];
          // Slightly elliptical distance creates classic horizontal cobble proportions
          let dx = Math.abs(x + 0.5 - sx);
          let dy = Math.abs(y + 0.5 - sy);
          if (dx > TILE_SIZE * 0.5) dx = TILE_SIZE - dx;
          if (dy > TILE_SIZE * 0.5) dy = TILE_SIZE - dy;
          const d = Math.sqrt(dx * dx * 0.85 + dy * dy * 1.15);
          if (d < bestD) {
            bestD = d;
            best = i;
          }
        }
        cellIds[y * TILE_SIZE + x] = best;
      }
    }

    function cid(x, y) {
      const ix = ((x % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const iy = ((y % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      return cellIds[iy * TILE_SIZE + ix];
    }

    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        const id = cid(x, y);
        const rightDiff = cid(x + 1, y) !== id;
        const downDiff = cid(x, y + 1) !== id;
        const leftDiff = cid(x - 1, y) !== id;
        const upDiff = cid(x, y - 1) !== id;
        const grain = ((p.rng() - 0.5) * 16) | 0;

        if (rightDiff || downDiff) {
          // Dark mortar crevice
          const m = 66 + (p.rng() < 0.35 ? 10 : 0) + (grain >> 2);
          p.set(x, y, m, m + 1, m + 4);
        } else {
          let base = cellShade[id] + grain;
          if (leftDiff || upDiff) {
            // Subtle top-left stone bevel highlight
            base += 24;
          } else if (cid(x + 1, y + 1) !== id) {
            base -= 14;
          }
          p.set(x, y, base, base + 2, base + 5);
        }
      }
    }
    return p.commit();
  }

  function buildLogTop() {
    const p = createTilePainter(0x505e05);
    const barkOuter = [
      [82, 57, 36],
      [68, 46, 28],
      [94, 67, 43],
      [61, 41, 25],
    ];
    const sapwood = [202, 168, 121];
    const ringLight = [184, 146, 98];
    const ringDark = [148, 110, 68];

    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        const borderDist = Math.min(x, y, TILE_SIZE - 1 - x, TILE_SIZE - 1 - y);
        if (borderDist === 0) {
          p.setRgb(x, y, p.pick(barkOuter));
          continue;
        }
        // Corner rounding of inner wood disk
        const isOuterCorner =
          (x === 1 || x === 14) && (y === 1 || y === 14);
        if (isOuterCorner) {
          p.setRgb(x, y, [76, 53, 33]);
          continue;
        }

        // Chebyshev distance creates crisp voxel-friendly concentric rings
        const ringDist = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        const jitter = ((p.rng() - 0.5) * 14) | 0;
        let c;
        if (borderDist === 1) {
          c = [118, 86, 55]; // inner cambium rim
        } else if (ringDist >= 5.0) {
          c = sapwood;
        } else if (ringDist >= 3.9) {
          c = ringDark;
        } else if (ringDist >= 2.8) {
          c = ringLight;
        } else if (ringDist >= 1.8) {
          c = ringDark;
        } else if (ringDist >= 0.9) {
          c = [174, 134, 88];
        } else {
          c = [112, 80, 49]; // heartwood pith
        }
        p.set(x, y, c[0] + jitter, c[1] + jitter, c[2] + jitter);
      }
    }
    // Subtle radial drying check
    p.set(9, 7, 118, 86, 54);
    p.set(6, 9, 126, 92, 58);
    return p.commit();
  }

  function buildLogSide() {
    const p = createTilePainter(0x606f06);
    // Per-column ridge tone for unmistakable vertical furrowed bark
    const ridgeTones = [
      [104, 74, 48],
      [78, 54, 34],
      [60, 41, 25],
      [96, 68, 44],
      [114, 83, 54],
      [70, 48, 30],
      [88, 62, 40],
      [58, 39, 24],
      [102, 73, 47],
      [116, 84, 55],
      [74, 51, 32],
      [62, 43, 27],
      [94, 67, 43],
      [110, 79, 51],
      [76, 53, 33],
      [64, 44, 28],
    ];
    for (let x = 0; x < TILE_SIZE; x++) {
      const base = ridgeTones[x];
      const streakOffset = (p.rng() * 16) | 0;
      for (let y = 0; y < TILE_SIZE; y++) {
        const wave = ((y + streakOffset) % 7 === 0) ? -14 : 0;
        const grain = ((p.rng() - 0.5) * 18) | 0;
        p.set(
          x,
          y,
          base[0] + wave + grain,
          base[1] + wave * 0.8 + grain * 0.8,
          base[2] + wave * 0.6 + grain * 0.6
        );
      }
    }
    // Deep bark furrow breaks & tiny highlight flecks
    for (let i = 0; i < 16; i++) {
      const x = (p.rng() * TILE_SIZE) | 0;
      const y = (p.rng() * TILE_SIZE) | 0;
      const len = 2 + ((p.rng() * 3) | 0);
      const isDark = p.rng() < 0.6;
      for (let k = 0; k < len; k++) {
        if (isDark) p.set(x, y + k, 62, 42, 26);
        else p.set(x, y + k, 126, 94, 62);
      }
    }
    return p.commit();
  }

  function buildLeaves() {
    const p = createTilePainter(0x707107);
    const leafDark = [
      [35, 84, 22],
      [42, 98, 25],
    ];
    const leafMid = [
      [54, 121, 31],
      [66, 140, 38],
      [48, 110, 28],
    ];
    const leafBright = [
      [81, 161, 46],
      [96, 178, 56],
      [72, 148, 41],
    ];

    // Structured airy hole mask (~56 transparent pixels => ~21.9% cutout)
    // Guarantees crisp Minecraft canopy clusters without random speckling.
    const mask = [
      '##.##.###.##.###',
      '####.##.###.##.#',
      '###.##.###.##.##',
      '.####.###.##.###',
      '##.####.###.####',
      '####.#####.##.##',
      '###.##.###.###.#',
      '#.##.###.##.####',
      '###.###.####.###',
      '##.##.####.###.#',
      '####.##.###.##.#',
      '#.####.###.#####',
      '###.####.##.###.',
      '##.##.####.###.#',
      '####.###.##.####',
      '#.##.##.###.##.#',
    ];

    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        if (mask[y][x] === '.') {
          p.set(x, y, 36, 82, 22, 0);
          continue;
        }
        // Shade based on local cluster neighbor density for fluffy voxel depth
        let neighborSolid = 0;
        if (mask[(y + 15) & 15][x] === '#') neighborSolid++;
        if (mask[(y + 1) & 15][x] === '#') neighborSolid++;
        if (mask[y][(x + 15) & 15] === '#') neighborSolid++;
        if (mask[y][(x + 1) & 15] === '#') neighborSolid++;

        const roll = p.rng();
        let c;
        if (neighborSolid <= 2 && roll < 0.55) {
          c = p.pick(leafDark);
        } else if (mask[(y + 15) & 15][x] === '.' && roll < 0.7) {
          // Sunlit leaf pixel right beneath an upper sky gap
          c = p.pick(leafBright);
        } else if (roll < 0.28) {
          c = p.pick(leafDark);
        } else if (roll < 0.76) {
          c = p.pick(leafMid);
        } else {
          c = p.pick(leafBright);
        }
        p.setRgb(x, y, c, 255);
      }
    }
    return p.commit();
  }

  function buildPlanks() {
    const p = createTilePainter(0x808208);
    // 4 horizontal boards (height 4 each) with staggered vertical seams
    const boardSeamX = [7, 14, 3, 10];
    const boardBase = [
      [190, 144, 88],
      [180, 134, 80],
      [196, 150, 93],
      [174, 128, 75],
    ];

    for (let y = 0; y < TILE_SIZE; y++) {
      const board = y >> 2;
      const localY = y & 3;
      const seamX = boardSeamX[board];
      const base = boardBase[board];

      for (let x = 0; x < TILE_SIZE; x++) {
        // Subtle shade difference on the left/right side of the vertical board joint
        const segShift = x > seamX ? 6 : -4;
        const grain = ((p.rng() - 0.5) * 14) | 0;
        let r = base[0] + segShift + grain;
        let g = base[1] + segShift * 0.8 + grain * 0.8;
        let b = base[2] + segShift * 0.6 + grain * 0.6;

        if (localY === 3) {
          // Horizontal dark plank seam
          r = 122 + (grain >> 1);
          g = 86 + (grain >> 1);
          b = 46 + (grain >> 2);
        } else if (localY === 0) {
          // Subtle top bevel highlight
          r += 20;
          g += 16;
          b += 11;
        }

        if (x === seamX && localY !== 3) {
          // Staggered vertical plank joint
          r = 116 + (grain >> 1);
          g = 82 + (grain >> 1);
          b = 44 + (grain >> 2);
        } else if (x === ((seamX + 1) & 15) && localY === 1) {
          r += 10;
          g += 8;
          b += 5;
        }

        // Occasional long horizontal wood-grain streak
        if (localY === 2 && ((x + board * 5) % 6 === 0 || (x + board * 5) % 6 === 1)) {
          r -= 14;
          g -= 11;
          b -= 8;
        }

        p.set(x, y, r, g, b);
      }
    }
    return p.commit();
  }

  function buildBrick() {
    const p = createTilePainter(0x909309);
    const mortarLight = [208, 203, 194];
    const mortarDark = [188, 182, 173];
    const brickTones = [
      [162, 69, 51],
      [176, 78, 57],
      [148, 61, 45],
      [184, 86, 63],
      [155, 65, 48],
    ];

    // Pre-assign tone per brick slot (4 courses x 2 bricks per course)
    const courseTones = [];
    for (let row = 0; row < 4; row++) {
      courseTones.push([p.pick(brickTones), p.pick(brickTones)]);
    }

    for (let y = 0; y < TILE_SIZE; y++) {
      const course = y >> 2;
      const localY = y & 3;
      const offsetX = (course & 1) === 0 ? 0 : 4;

      for (let x = 0; x < TILE_SIZE; x++) {
        const shiftedX = (x + offsetX) & 15;
        const brickIdx = shiftedX >> 3;
        const localX = shiftedX & 7;

        const isHorizMortar = localY === 3;
        const isVertMortar = localX === 7;

        if (isHorizMortar || isVertMortar) {
          const m = p.rng() < 0.6 ? mortarLight : mortarDark;
          const j = ((p.rng() - 0.5) * 10) | 0;
          p.set(x, y, m[0] + j, m[1] + j, m[2] + j);
        } else {
          const tone = courseTones[course][brickIdx];
          const j = ((p.rng() - 0.5) * 18) | 0;
          let r = tone[0] + j;
          let g = tone[1] + (j >> 1);
          let b = tone[2] + (j >> 1);
          if (localY === 0) {
            r += 16;
            g += 10;
            b += 7;
          } else if (localY === 2) {
            r -= 14;
            g -= 8;
            b -= 6;
          }
          p.set(x, y, r, g, b);
        }
      }
    }
    return p.commit();
  }

  function buildGlass() {
    const p = createTilePainter(0xa0a40a);
    // Semi-transparent pale cyan center (~0.24 alpha)
    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        const isOuter = x === 0 || x === 15 || y === 0 || y === 15;
        if (isOuter) {
          // Crisp icy-white 1px outer frame (~0.92 alpha)
          const corner = (x === 0 || x === 15) && (y === 0 || y === 15);
          if (corner) p.set(x, y, 245, 253, 255, 242);
          else p.set(x, y, 224, 245, 255, 235);
        } else {
          const innerRim = x === 1 || x === 14 || y === 1 || y === 14;
          if (innerRim) {
            p.set(x, y, 196, 236, 250, 88);
          } else {
            p.set(x, y, 190, 236, 252, 62);
          }
        }
      }
    }

    // Crisp diagonal specular reflection streaks (~0.75 alpha)
    const streaks = [
      [3, 6], [4, 5], [5, 4], [6, 3],
      [4, 7], [5, 6], [6, 5],
      [10, 12], [11, 11], [12, 10],
      [11, 12],
    ];
    for (let i = 0; i < streaks.length; i++) {
      const [sx, sy] = streaks[i];
      const alpha = i < 4 || i === 7 || i === 8 || i === 9 ? 196 : 165;
      p.set(sx, sy, 246, 253, 255, alpha);
    }
    return p.commit();
  }

  function buildSand() {
    const p = createTilePainter(0xb0b50b);
    const tones = [
      [224, 209, 152],
      [215, 199, 140],
      [234, 220, 166],
      [205, 189, 130],
      [228, 213, 158],
    ];
    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        // Soft diagonal ripple bias + mottled grain
        const wave = Math.sin((x * 0.55 + y * 0.35) * 1.1) * 5;
        let c = p.pick(tones);
        const r = p.rng();
        if (r > 0.92) c = [245, 236, 194]; // bright quartz speck
        else if (r < 0.08) c = [189, 168, 111]; // warm darker grain
        p.set(x, y, c[0] + wave, c[1] + wave, c[2] + wave * 0.8);
      }
    }
    return p.commit();
  }

  function buildGlowstone() {
    const colorP = createTilePainter(0xc0c60c);
    const emitP = createTilePainter(0xc0c60d);

    // 10 crystal nuclei wrapping toroidally for jagged glowing clusters
    const crystals = [
      [2.6, 2.8], [8.8, 2.1], [13.5, 4.2],
      [5.4, 6.9], [10.6, 8.0], [1.8, 10.6],
      [14.2, 11.4], [6.8, 13.1], [11.5, 14.0],
      [3.5, 14.6],
    ];

    const cracks = [
      [114, 68, 22],
      [140, 88, 28],
      [96, 56, 18],
    ];
    const amber = [219, 148, 42];
    const gold = [248, 202, 76];
    const cream = [255, 245, 188];
    const core = [255, 252, 224];

    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        let d1 = 999;
        let d2 = 999;
        for (let i = 0; i < crystals.length; i++) {
          const d = toroidDist(x + 0.5, y + 0.5, crystals[i][0], crystals[i][1]);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }
        const edge = d2 - d1;
        const j = (colorP.rng() - 0.5) * 0.16;
        const v = edge + j;

        let c;
        let e;
        if (v < 0.62) {
          // Warm ochre/brown crystalline crack lines
          c = colorP.pick(cracks);
          e = [38, 22, 6];
        } else if (v < 1.15) {
          c = lerpColor([178, 114, 32], amber, (v - 0.62) / 0.53);
          e = [148, 94, 22];
        } else if (v < 1.85) {
          c = lerpColor(amber, gold, (v - 1.15) / 0.7);
          e = [225, 174, 58];
        } else if (v < 2.6) {
          c = lerpColor(gold, cream, (v - 1.85) / 0.75);
          e = [255, 232, 128];
        } else {
          c = core;
          e = [255, 250, 212];
        }

        // Crisp subtle speckle sparkle
        const sp = colorP.rng();
        if (v >= 0.9 && sp > 0.88) {
          c = [255, 253, 230];
          e = [255, 252, 220];
        } else if (v >= 0.62 && sp < 0.08) {
          c = shadeColor(c, 0.86);
          e = shadeColor(e, 0.78);
        }

        colorP.setRgb(x, y, c);
        emitP.setRgb(x, y, e);
      }
    }

    return {
      canvas: colorP.commit(),
      emissiveCanvas: emitP.commit(),
    };
  }

  function buildWater() {
    const p = createTilePainter(0xd0d70d);
    const waterAlpha = 215; // crisp translucent cerulean (~0.84 * material opacity 0.9)
    const deep = [44, 115, 207];
    const mid = [56, 132, 224];
    const light = [79, 158, 244];
    const foam = [126, 198, 255];

    for (let y = 0; y < TILE_SIZE; y++) {
      for (let x = 0; x < TILE_SIZE; x++) {
        // Toroidal wave phase so ripples tile cleanly across water planes
        const a = (x / TILE_SIZE) * Math.PI * 2;
        const b = (y / TILE_SIZE) * Math.PI * 2;
        const wave =
          Math.sin(a * 1 + b * 2) * 0.55 +
          Math.cos(a * 2 - b * 1) * 0.45;
        const n = (p.rng() - 0.5) * 0.25;
        const v = wave + n;

        let c;
        if (v > 0.72) c = foam;
        else if (v > 0.25) c = light;
        else if (v > -0.35) c = mid;
        else c = deep;

        p.setRgb(x, y, c, waterAlpha);
      }
    }
    return p.commit();
  }

  // 1. Generate all 13 individual 16x16 pixel-art canvases
  const glowResult = buildGlowstone();
  const emissiveGlowCanvas = glowResult.emissiveCanvas;

  const tileCanvases = {
    grass_top: buildGrassTop(),
    grass_side: buildGrassSide(),
    dirt: buildDirt(),
    cobblestone: buildCobblestone(),
    log_top: buildLogTop(),
    log_side: buildLogSide(),
    leaves: buildLeaves(),
    planks: buildPlanks(),
    brick: buildBrick(),
    glass: buildGlass(),
    sand: buildSand(),
    glowstone: glowResult.canvas,
    water: buildWater(),
  };

  // 2. Pack tiles into padded 72x72 atlas with 1px extruded borders
  function blitTileWithPadding(dstCtx, srcCanvas, px, py) {
    // Center tile
    dstCtx.drawImage(srcCanvas, px, py);
    // 4 edge strips
    dstCtx.drawImage(srcCanvas, 0, 0, TILE_SIZE, 1, px, py - 1, TILE_SIZE, 1);
    dstCtx.drawImage(srcCanvas, 0, TILE_SIZE - 1, TILE_SIZE, 1, px, py + TILE_SIZE, TILE_SIZE, 1);
    dstCtx.drawImage(srcCanvas, 0, 0, 1, TILE_SIZE, px - 1, py, 1, TILE_SIZE);
    dstCtx.drawImage(srcCanvas, TILE_SIZE - 1, 0, 1, TILE_SIZE, px + TILE_SIZE, py, 1, TILE_SIZE);
    // 4 corner pixels
    dstCtx.drawImage(srcCanvas, 0, 0, 1, 1, px - 1, py - 1, 1, 1);
    dstCtx.drawImage(srcCanvas, TILE_SIZE - 1, 0, 1, 1, px + TILE_SIZE, py - 1, 1, 1);
    dstCtx.drawImage(srcCanvas, 0, TILE_SIZE - 1, 1, 1, px - 1, py + TILE_SIZE, 1, 1);
    dstCtx.drawImage(srcCanvas, TILE_SIZE - 1, TILE_SIZE - 1, 1, 1, px + TILE_SIZE, py + TILE_SIZE, 1, 1);
  }

  const atlasCanvas = makeCanvas(ATLAS_W, ATLAS_H);
  const atlasCtx = atlasCanvas.getContext('2d');
  atlasCtx.imageSmoothingEnabled = false;
  atlasCtx.clearRect(0, 0, ATLAS_W, ATLAS_H);

  const emissiveAtlasCanvas = makeCanvas(ATLAS_W, ATLAS_H);
  const emissiveAtlasCtx = emissiveAtlasCanvas.getContext('2d');
  emissiveAtlasCtx.imageSmoothingEnabled = false;
  emissiveAtlasCtx.fillStyle = '#000000';
  emissiveAtlasCtx.fillRect(0, 0, ATLAS_W, ATLAS_H);

  const tileUVs = Object.create(null);

  for (let i = 0; i < TEXTURE_KEYS.length; i++) {
    const key = TEXTURE_KEYS[i];
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const px = col * CELL + PAD;
    const py = row * CELL + PAD;

    const src = tileCanvases[key];
    if (src) {
      blitTileWithPadding(atlasCtx, src, px, py);
    }
    if (key === 'glowstone') {
      blitTileWithPadding(emissiveAtlasCtx, emissiveGlowCanvas, px, py);
    }

    // CanvasTexture flipY=true: canvas top (py) maps to higher V (v1),
    // canvas bottom (py+TILE_SIZE) maps to lower V (v0).
    tileUVs[key] = {
      u0: (px + UV_EPS) / ATLAS_W,
      v0: 1 - (py + TILE_SIZE - UV_EPS) / ATLAS_H,
      u1: (px + TILE_SIZE - UV_EPS) / ATLAS_W,
      v1: 1 - (py + UV_EPS) / ATLAS_H,
    };
  }

  function getTileUV(textureKey) {
    return tileUVs[textureKey] || null;
  }

  // 3. Configure crisp nearest-neighbor CanvasTextures
  function makeAtlasTexture(canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  const atlasTexture = makeAtlasTexture(atlasCanvas);
  const emissiveAtlasTexture = makeAtlasTexture(emissiveAtlasCanvas);

  // 4. Shared materials keyed by render group
  const materials = {
    opaque: new THREE.MeshStandardMaterial({
      map: atlasTexture,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
    }),
    cutout: new THREE.MeshStandardMaterial({
      map: atlasTexture,
      vertexColors: true,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
      roughness: 0.95,
      metalness: 0.0,
    }),
    emissive: new THREE.MeshStandardMaterial({
      map: atlasTexture,
      emissiveMap: emissiveAtlasTexture,
      emissive: new THREE.Color(0xffd26a),
      emissiveIntensity: 1.0,
      vertexColors: true,
      roughness: 0.38,
      metalness: 0.0,
    }),
    glass: new THREE.MeshStandardMaterial({
      map: atlasTexture,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      roughness: 0.15,
      metalness: 0.05,
    }),
    water: new THREE.MeshStandardMaterial({
      map: atlasTexture,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
      roughness: 0.22,
      metalness: 0.08,
    }),
  };

  // 5. Crisp 48x48 software-rasterized isometric voxel icons (zero face seams)
  const tileImageCache = Object.create(null);
  function getTilePixels(key) {
    if (!key || !tileCanvases[key]) return null;
    if (!tileImageCache[key]) {
      const c = tileCanvases[key];
      tileImageCache[key] = c.getContext('2d').getImageData(0, 0, TILE_SIZE, TILE_SIZE).data;
    }
    return tileImageCache[key];
  }

  function blendPixel(out, idx, r, g, b, a) {
    if (a <= 0) return;
    const srcA = a / 255;
    const dstA = out[idx + 3] / 255;
    const outA = srcA + dstA * (1 - srcA);
    if (outA <= 0) return;
    out[idx] = clampByte((r * srcA + out[idx] * dstA * (1 - srcA)) / outA);
    out[idx + 1] = clampByte((g * srcA + out[idx + 1] * dstA * (1 - srcA)) / outA);
    out[idx + 2] = clampByte((b * srcA + out[idx + 2] * dstA * (1 - srcA)) / outA);
    out[idx + 3] = clampByte(outA * 255);
  }

  function createBlockIcon(blockId) {
    const size = 48;
    const canvas = makeCanvas(size, size);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const topKey = getBlockTextureKey(blockId, 'py');
    const sideKey = getBlockTextureKey(blockId, 'pz');
    const topPx = getTilePixels(topKey);
    const sidePx = getTilePixels(sideKey);
    if (!topPx || !sidePx) return canvas;

    const def = BLOCK_DEFS[blockId];
    const isGlass = blockId === BLOCK.GLASS;
    const isEmissive = Boolean(def && def.emissive);
    const isCutout = def && def.renderGroup === 'cutout';

    const topShade = 1.0;
    const leftShade = isEmissive ? 0.94 : 0.84;
    const rightShade = isEmissive ? 0.84 : 0.66;

    const img = ctx.createImageData(size, size);
    const out = img.data;

    function sample(pxArr, u, v) {
      let ix = Math.floor(u * TILE_SIZE);
      let iy = Math.floor(v * TILE_SIZE);
      if (ix < 0) ix = 0;
      else if (ix >= TILE_SIZE) ix = TILE_SIZE - 1;
      if (iy < 0) iy = 0;
      else if (iy >= TILE_SIZE) iy = TILE_SIZE - 1;
      const i = (iy * TILE_SIZE + ix) * 4;
      return [pxArr[i], pxArr[i + 1], pxArr[i + 2], pxArr[i + 3]];
    }

    // Back inner faces for translucent/cutout blocks to sell 3D volume
    if (isGlass || isCutout) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const sx = x + 0.5;
          const sy = y + 0.5;
          const idx = (y * size + x) * 4;

          // Back-left wall: (6,13)-(24,4)-(24,25)-(6,34)
          const blU = (sx - 6) / 18;
          const blV = (sy - (13 - 9 * blU)) / 21;
          if (blU >= 0 && blU < 1 && blV >= 0 && blV < 1) {
            const c = sample(sidePx, blU, blV);
            const a = isGlass ? c[3] * 0.45 : (c[3] > 110 ? 255 : 0);
            blendPixel(out, idx, c[0] * 0.52, c[1] * 0.52, c[2] * 0.52, a);
          }

          // Back-right wall: (24,4)-(42,13)-(42,34)-(24,25)
          const brU = (sx - 24) / 18;
          const brV = (sy - (4 + 9 * brU)) / 21;
          if (brU >= 0 && brU < 1 && brV >= 0 && brV < 1) {
            const c = sample(sidePx, brU, brV);
            const a = isGlass ? c[3] * 0.45 : (c[3] > 110 ? 255 : 0);
            blendPixel(out, idx, c[0] * 0.42, c[1] * 0.42, c[2] * 0.42, a);
          }

          // Bottom inner floor diamond: top=(24,25), right=(42,34), left=(6,34), bottom=(24,43)
          const dx = sx - 24;
          const dy = sy - 25;
          const btU = (dx / 18 + dy / 9) * 0.5;
          const btV = (dy / 9 - dx / 18) * 0.5;
          if (btU >= 0 && btU < 1 && btV >= 0 && btV < 1) {
            const c = sample(topPx, btU, btV);
            const a = isGlass ? c[3] * 0.4 : (c[3] > 110 ? 255 : 0);
            blendPixel(out, idx, c[0] * 0.36, c[1] * 0.36, c[2] * 0.36, a);
          }
        }
      }
    }

    // Front 3 visible faces: Top diamond, Left face, Right face
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const sx = x + 0.5;
        const sy = y + 0.5;
        const idx = (y * size + x) * 4;

        // Top face: (24,4)->(42,13)->(24,22)->(6,13)
        const tdx = sx - 24;
        const tdy = sy - 4;
        const tu = (tdx / 18 + tdy / 9) * 0.5;
        const tv = (tdy / 9 - tdx / 18) * 0.5;
        if (tu >= 0 && tu < 1 && tv >= 0 && tv < 1) {
          const c = sample(topPx, tu, tv);
          const a = isCutout ? (c[3] > 110 ? 255 : 0) : c[3];
          blendPixel(out, idx, c[0] * topShade, c[1] * topShade, c[2] * topShade, a);
          continue;
        }

        // Left face: (6,13)->(24,22)->(24,43)->(6,34)
        const lu = (sx - 6) / 18;
        const lv = (sy - (13 + 9 * lu)) / 21;
        if (lu >= 0 && lu < 1 && lv >= 0 && lv < 1) {
          const c = sample(sidePx, lu, lv);
          const a = isCutout ? (c[3] > 110 ? 255 : 0) : c[3];
          blendPixel(out, idx, c[0] * leftShade, c[1] * leftShade, c[2] * leftShade, a);
          continue;
        }

        // Right face: (24,22)->(42,13)->(42,34)->(24,43)
        const ru = (sx - 24) / 18;
        const rv = (sy - (22 - 9 * ru)) / 21;
        if (ru >= 0 && ru < 1 && rv >= 0 && rv < 1) {
          const c = sample(sidePx, ru, rv);
          const a = isCutout ? (c[3] > 110 ? 255 : 0) : c[3];
          blendPixel(out, idx, c[0] * rightShade, c[1] * rightShade, c[2] * rightShade, a);
        }
      }
    }

    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  const blockIcons = Object.create(null);
  for (let i = 0; i < HOTBAR_BLOCKS.length; i++) {
    const id = HOTBAR_BLOCKS[i];
    blockIcons[id] = createBlockIcon(id);
  }

  function dispose() {
    atlasTexture.dispose();
    emissiveAtlasTexture.dispose();
    const matList = Object.values(materials);
    for (let i = 0; i < matList.length; i++) {
      matList[i].dispose();
    }
  }

  return {
    tileCanvases,
    emissiveGlowCanvas,
    atlasCanvas,
    atlasTexture,
    emissiveAtlasTexture,
    getTileUV,
    materials,
    blockIcons,
    createBlockIcon,
    dispose,
  };
}
