// Retro DOOM-style procedural pixel-art Combat Shotgun / Twin-Barrel Blaster.
// Lazily bakes 5 crisp 160x100 offscreen canvas frames with integer rasterization,
// automatic dark silhouette outlines, layered muzzle flash, smoke puffs, and brass shell ejection.
G.Weapon = (function () {
  const W = 160;
  const H = 100;
  const packRGBA = G.packRGBA;
  const unpackR = G.unpackR;
  const unpackG = G.unpackG;
  const unpackB = G.unpackB;
  const unpackA = G.unpackA;
  const clamp = G.clamp;

  // Crisp punchy fire cycle timings (total 0.48s)
  const T_FIRE1 = 0.065;
  const T_FIRE2 = 0.095;
  const T_PUMP1 = 0.175;
  const T_PUMP2 = 0.145;
  const END_FIRE1 = T_FIRE1;
  const END_FIRE2 = END_FIRE1 + T_FIRE2;
  const END_PUMP1 = END_FIRE2 + T_PUMP1;
  const TOTAL_DURATION = END_PUMP1 + T_PUMP2; // 0.48s

  const FRAME_NAMES = ['idle', 'fire1', 'fire2', 'pump1', 'pump2'];
  const EMPTY_COOLDOWN = 0.22;

  let cachedFrames = null;

  // --- Low-level integer pixel buffer helpers ---

  function hash2(x, y, seed) {
    let h =
      Math.imul(x | 0, 374761393) ^
      Math.imul(y | 0, 668265263) ^
      Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967296;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function rgb(r, g, b, a = 255) {
    return packRGBA(clamp(r | 0, 0, 255), clamp(g | 0, 0, 255), clamp(b | 0, 0, 255), clamp(a | 0, 0, 255));
  }

  function mixColor(r1, g1, b1, r2, g2, b2, t) {
    const k = clamp(t, 0, 1);
    return [r1 + (r2 - r1) * k, g1 + (g2 - g1) * k, b1 + (b2 - b1) * k];
  }

  function setPx(buf, x, y, r, g, b, a = 255) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
    buf[iy * W + ix] = rgb(r, g, b, a);
  }

  function blendPx(buf, x, y, r, g, b, alpha) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || ix >= W || iy < 0 || iy >= H || alpha <= 0) return;
    const idx = iy * W + ix;
    const dst = buf[idx];
    const da = unpackA(dst) / 255;
    const sa = clamp(alpha, 0, 1);
    const outA = sa + da * (1 - sa);
    if (outA <= 0) return;
    const dr = unpackR(dst);
    const dg = unpackG(dst);
    const db = unpackB(dst);
    const outR = (r * sa + dr * da * (1 - sa)) / outA;
    const outG = (g * sa + dg * da * (1 - sa)) / outA;
    const outB = (b * sa + db * da * (1 - sa)) / outA;
    buf[idx] = rgb(outR, outG, outB, outA * 255);
  }

  function compositeOver(dst, src) {
    for (let i = 0; i < W * H; i++) {
      const sp = src[i];
      const sa = unpackA(sp);
      if (sa === 0) continue;
      if (sa === 255) {
        dst[i] = sp;
        continue;
      }
      const x = i % W;
      const y = (i / W) | 0;
      blendPx(dst, x, y, unpackR(sp), unpackG(sp), unpackB(sp), sa / 255);
    }
  }

  // Adds a crisp 1px dark silhouette outline around all opaque pixels in buf.
  function applyOutline(buf, r = 10, g = 11, b = 16) {
    const mask = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      if (unpackA(buf[i]) > 180) mask[i] = 1;
    }
    const col = rgb(r, g, b, 255);
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        const i = row + x;
        if (mask[i]) continue;
        if (
          (x > 0 && mask[i - 1]) ||
          (x < W - 1 && mask[i + 1]) ||
          (y > 0 && mask[i - W]) ||
          (y < H - 1 && mask[i + W])
        ) {
          buf[i] = col;
        }
      }
    }
  }

  // --- Geometry / shading helpers ---

  function drawFilledPoly(buf, pts, colorFn) {
    let minY = H;
    let maxY = 0;
    for (let i = 0; i < pts.length; i++) {
      const py = pts[i][1];
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
    }
    minY = Math.max(0, Math.floor(minY));
    maxY = Math.min(H - 1, Math.ceil(maxY));

    const nodes = [];
    for (let y = minY; y <= maxY; y++) {
      nodes.length = 0;
      const yc = y + 0.5;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const yi = pts[i][1];
        const yj = pts[j][1];
        if ((yi <= yc && yj > yc) || (yj <= yc && yi > yc)) {
          const t = (yc - yi) / (yj - yi);
          nodes.push(pts[i][0] + t * (pts[j][0] - pts[i][0]));
        }
      }
      if (nodes.length < 2) continue;
      nodes.sort((a, b) => a - b);
      for (let k = 0; k < nodes.length; k += 2) {
        const x0 = Math.max(0, Math.ceil(nodes[k] - 0.5));
        const x1 = Math.min(W - 1, Math.floor(nodes[k + 1] - 0.5));
        for (let x = x0; x <= x1; x++) {
          const c = colorFn(x, y);
          if (c) setPx(buf, x, y, c[0], c[1], c[2], c[3] === undefined ? 255 : c[3]);
        }
      }
    }
  }

  function drawThickLine(buf, x0, y0, x1, y1, radius, colorFn) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.5));
    const r2 = radius * radius;
    const ri = Math.ceil(radius);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = lerp(x0, x1, t);
      const cy = lerp(y0, y1, t);
      for (let dy = -ri; dy <= ri; dy++) {
        for (let dx = -ri; dx <= ri; dx++) {
          const px = Math.round(cx + dx);
          const py = Math.round(cy + dy);
          if (px < 0 || px >= W || py < 0 || py >= H) continue;
          const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
          if (d2 <= r2) {
            const c = colorFn(px, py, t, Math.sqrt(d2) / Math.max(0.001, radius));
            if (c) {
              if (c[3] !== undefined && c[3] < 255) {
                blendPx(buf, px, py, c[0], c[1], c[2], c[3] / 255);
              } else {
                setPx(buf, px, py, c[0], c[1], c[2], 255);
              }
            }
          }
        }
      }
    }
  }

  function drawEllipse(buf, cx, cy, rx, ry, colorFn) {
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(W - 1, Math.ceil(cx + rx));
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(H - 1, Math.ceil(cy + ry));
    for (let y = y0; y <= y1; y++) {
      const ny = (y - cy) / Math.max(0.001, ry);
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx) / Math.max(0.001, rx);
        const d2 = nx * nx + ny * ny;
        if (d2 <= 1) {
          const c = colorFn(x, y, nx, ny, Math.sqrt(d2));
          if (c) setPx(buf, x, y, c[0], c[1], c[2], c[3] === undefined ? 255 : c[3]);
        }
      }
    }
  }

  function drawSmokePuff(buf, cx, cy, rx, ry, seed, warmFactor) {
    const x0 = Math.max(0, Math.floor(cx - rx - 2));
    const x1 = Math.min(W - 1, Math.ceil(cx + rx + 2));
    const y0 = Math.max(0, Math.floor(cy - ry - 2));
    const y1 = Math.min(H - 1, Math.ceil(cy + ry + 2));
    for (let y = y0; y <= y1; y++) {
      const ny = (y - cy) / Math.max(0.001, ry);
      for (let x = x0; x <= x1; x++) {
        const nx = (x - cx) / Math.max(0.001, rx);
        const wob = (hash2((x / 2) | 0, (y / 2) | 0, seed) - 0.5) * 0.34;
        const d = Math.hypot(nx, ny) + wob;
        if (d > 1.02) continue;

        // Crisp ordered retro stipple near outer edge of each smoke puff
        const dither = ((x + y) & 1) * 0.14 + (hash2(x, y, seed + 17) - 0.5) * 0.12;
        if (d > 0.78 + dither) continue;

        // Top-left cool highlight, darker edge, warm amber under-lighting from muzzle ember
        const shade = clamp(0.68 - ny * 0.38 - nx * 0.18 - d * 0.24, 0, 1);
        let r = lerp(42, 162, shade);
        let g = lerp(45, 166, shade);
        let b = lerp(56, 184, shade);

        if (warmFactor > 0 && ny > 0.05) {
          const wAmt = clamp((ny - 0.05) * warmFactor * (1 - d * 0.35), 0, 0.85);
          r = lerp(r, 232, wAmt);
          g = lerp(g, 138, wAmt);
          b = lerp(b, 64, wAmt);
        }

        const alpha = d < 0.58 ? 0.84 : lerp(0.84, 0.32, (d - 0.58) / 0.44);
        blendPx(buf, x, y, r, g, b, alpha);
      }
    }
  }

  // Cylindrical gunmetal shading ramp with optional warm muzzle-flash bounce light
  function steelColor(norm, yTone, flashLit, grain) {
    // norm in [0, 1]: 0 dark shadow, 1 peak chrome highlight
    const v = clamp(norm + grain, 0, 1);
    let c;
    if (v < 0.18) c = mixColor(26, 30, 40, 42, 49, 64, v / 0.18);
    else if (v < 0.46) c = mixColor(42, 49, 64, 76, 86, 110, (v - 0.18) / 0.28);
    else if (v < 0.74) c = mixColor(76, 86, 110, 118, 131, 162, (v - 0.46) / 0.28);
    else if (v < 0.90) c = mixColor(118, 131, 162, 164, 178, 210, (v - 0.74) / 0.16);
    else c = mixColor(164, 178, 210, 214, 224, 246, (v - 0.90) / 0.10);

    // Slight cool/dark falloff toward the lower rear
    c[0] *= yTone;
    c[1] *= yTone;
    c[2] *= yTone * 1.02;

    if (flashLit > 0) {
      const f = clamp(flashLit * (0.45 + v * 0.65), 0, 0.92);
      c = mixColor(c[0], c[1], c[2], 255, 220, 148, f);
    }
    return c;
  }

  // Dark walnut / oiled hardwood shading ramp
  function walnutColor(u, y, grooveDepth, flashLit, seed) {
    const grainWave = Math.sin(u * 26 + Math.sin(y * 0.22 + seed) * 1.6) * 0.5 + 0.5;
    const fine = (hash2(Math.round(u * 18), y, seed + 5) - 0.5) * 0.14;
    const base = clamp(grooveDepth * 0.72 + grainWave * 0.24 + fine, 0, 1);

    let c;
    if (base < 0.25) c = mixColor(30, 15, 9, 54, 27, 15, base / 0.25);
    else if (base < 0.58) c = mixColor(54, 27, 15, 94, 49, 28, (base - 0.25) / 0.33);
    else if (base < 0.86) c = mixColor(94, 49, 28, 134, 72, 42, (base - 0.58) / 0.28);
    else c = mixColor(134, 72, 42, 166, 98, 59, (base - 0.86) / 0.14);

    if (flashLit > 0) {
      c = mixColor(c[0], c[1], c[2], 246, 178, 92, clamp(flashLit * 0.55, 0, 0.65));
    }
    return c;
  }

  // --- Core Combat Shotgun renderer (pure integer, hole-free per-row transform) ---

  function drawShotgunBody(buf, opts) {
    const offX = opts.offsetX || 0;
    const offY = opts.offsetY || 0;
    const tilt = opts.tilt || 0; // horizontal shear px at top relative to y=99
    const widen = opts.widen || 0; // extra half-width near camera/recoil
    const barrelExpand = opts.barrelExpand || 0;
    const foregripSlide = opts.foregripSlide || 0; // +y racks pump forend back toward camera
    const openPort = opts.openPort || 'closed'; // 'closed' | 'closing' | 'open'
    const flashLit = opts.flashLit || 0; // warm front bounce lighting [0..1]
    const ventGlow = opts.ventGlow || 0; // hot inner barrel glow inside shroud slots [0..1]
    const sightBright = opts.sightBright || 1;
    const baseCenter = 80;

    // Slight classic right-handed FPS perspective anchor: bottom stock shifts subtly right (+2.5px)
    function centerXAt(y) {
      const t = clamp((y - 26) / 73, 0, 1.3);
      return baseCenter + t * 2.5 + offX + tilt * ((99 - y) / 70);
    }

    function halfWidth(y, topW, botW, yTop, yBot) {
      const t = clamp((y - yTop) / Math.max(1, yBot - yTop), 0, 1);
      return lerp(topW, botW, t) + widen * (0.25 + t * 0.9);
    }

    // Helper layout bands (back-to-front painter order so NO element unintentionally hides another!):
    //  1) Lower walnut buttstock flanks & composite grip curves (y=80..99)
    //  2) Heavy gunmetal armored receiver housing + top sight rail + bolts + heat pips + EJECTION PORT (y=68..99)
    //  3) Exposed dark under-barrel magazine tube & gleaming twin chrome action bars (visible in pump1/pump2)
    //  4) Heavy twin cylindrical upper shotgun barrels + front crown lips (y=28..56)
    //  5) Perforated ventilated cooling shroud / heat shield (y=35..54)
    //  6) Ribbed oiled walnut pump foregrip (y=54..69 idle; slides cleanly back in pump1/pump2!)
    //  7) Glowing amber/red front sight bead (y=24..28)

    // 1. Lower Walnut Stock & Composite Checkered Grip Flanks (reaches y=99, solid anchor below HUD)
    const stockTop = Math.max(0, Math.round(79 + offY));
    for (let y = stockTop; y < H; y++) {
      const cx = centerXAt(y);
      const t = clamp((y - (79 + offY)) / 20, 0, 1);
      const hw = lerp(31, 44, Math.pow(t, 0.85)) + widen * (0.65 + t * 0.75);
      const x0 = Math.max(0, Math.round(cx - hw));
      const x1 = Math.min(W - 1, Math.round(cx + hw + 2)); // tiny right-shoulder bias
      for (let x = x0; x <= x1; x++) {
        const u = (x - cx) / Math.max(1, hw); // [-1..1]
        const absU = Math.abs(u);

        // Dark checkered composite grip panels on outer lower flanks
        if (y > 87 + offY && absU > 0.62 && absU < 0.94) {
          const check = ((x + y) & 1) ^ (((x - y) >> 1) & 1);
          const shade = clamp(0.9 - absU * 0.42, 0.28, 0.92);
          const baseV = (check ? 48 : 28) * shade + (flashLit > 0 ? flashLit * 12 : 0);
          setPx(buf, x, y, baseV * 0.95, baseV * 0.92, baseV * 1.06);
          continue;
        }

        // Curved oiled walnut buttstock / grip shoulders
        const curveLit = clamp(1.02 - Math.pow(absU - 0.16, 2) * 1.3, 0.14, 1.0);
        const edgeDark = absU > 0.88 ? 0.45 : 1.0;
        const c = walnutColor(u, y - offY, curveLit * edgeDark, flashLit * (1 - t) * 0.45, 19);
        setPx(buf, x, y, c[0], c[1], c[2]);
      }
    }

    // 2. Main Heavy Gunmetal Receiver Block (clearly visible from y=67..99!)
    const recTop = Math.max(0, Math.round(67 + offY));
    const recBot = H - 1;
    for (let y = recTop; y <= recBot; y++) {
      const cx = centerXAt(y);
      const t = clamp((y - (67 + offY)) / 32, 0, 1);
      const hw = lerp(24, 30.5, Math.pow(t, 0.72)) + widen * (0.55 + t * 0.25);
      const x0 = Math.max(0, Math.round(cx - hw));
      const x1 = Math.min(W - 1, Math.round(cx + hw));
      const yTone = lerp(1.08, 0.74, t);

      for (let x = x0; x <= x1; x++) {
        const u = (x - cx) / Math.max(1, hw); // [-1..1]
        const absU = Math.abs(u);
        let norm;
        if (absU < 0.44) {
          // Broad upper breech flat
          norm = 0.62 - absU * 0.34 + (1 - t) * 0.14;
        } else if (absU < 0.56) {
          // Crisp machined bevel corner catch-light!
          norm = u < 0 ? 0.92 : 0.82;
        } else {
          // Angled dark steel side slab
          norm = lerp(0.48, 0.18, (absU - 0.56) / 0.44);
        }

        // Subtle horizontal receiver machining seam near grip
        if (y === Math.round(84 + offY) || y === Math.round(94 + offY)) {
          norm *= 0.64;
        }

        const grain = (hash2(x, y, 71) - 0.5) * 0.045;
        const topFlash = flashLit * Math.max(0, 1 - t * 2.0) * (absU < 0.62 ? 0.55 : 0.22);
        const c = steelColor(norm, yTone, topFlash, grain);
        setPx(buf, x, y, c[0], c[1], c[2]);
      }

      // Inner dark receiver panel seam lines flanking the central spine
      const seamOff = lerp(7.2, 10.2, t);
      setPx(buf, Math.round(cx - seamOff), y, 16, 19, 27);
      setPx(buf, Math.round(cx + seamOff), y, 16, 19, 27);
    }

    // Receiver top raised sight/loading rail & classic rear sight notch
    for (let y = Math.round(67 + offY); y < H; y++) {
      const cx = centerXAt(y);
      const t = clamp((y - (67 + offY)) / 32, 0, 1);
      const rw = lerp(5.4, 8.2, t);
      for (let x = Math.round(cx - rw); x <= Math.round(cx + rw); x++) {
        const u = (x - cx) / Math.max(1, rw);
        let norm = 0.74 - Math.abs(u) * 0.34;
        // Anti-glare machined horizontal rail serrations
        if (y > 72 + offY && y < 88 + offY && (y - Math.round(offY)) % 3 === 0 && Math.abs(u) < 0.70) {
          norm *= 0.56;
        }
        if (Math.abs(u) > 0.78) norm = u < 0 ? 0.96 : 0.34;
        const topFlash = flashLit * Math.max(0, 1 - t * 1.9) * 0.62;
        const c = steelColor(norm, lerp(1.06, 0.76, t), topFlash, 0);
        setPx(buf, x, y, c[0], c[1], c[2]);
      }
    }

    // Rear tactical charge/heat indicator pips neatly set in the lower receiver plate
    const pipY = Math.round(89 + offY);
    const pipCX = Math.round(centerXAt(pipY));
    const pipColor = flashLit > 0.25 ? [255, 224, 102] : ventGlow > 0.1 ? [255, 118, 52] : [220, 62, 42];
    for (let p = -1; p <= 1; p++) {
      const px = pipCX + p * 4;
      setPx(buf, px - 1, pipY, 14, 15, 22);
      setPx(buf, px, pipY, pipColor[0], pipColor[1], pipColor[2]);
      setPx(buf, px + 1, pipY, 14, 15, 22);
      setPx(buf, px, pipY + 1, pipColor[0] * 0.65, pipColor[1] * 0.55, pipColor[2] * 0.45);
    }

    // Receiver brass pins & steel bolts (left/right armor flats)
    const rivetCoords = [
      [78 + offY, -17, 'steel'],
      [85 + offY, -21, 'brass'],
      [93 + offY, -19, 'steel'],
      [91 + offY, 21, 'steel'],
    ];
    for (const [ryRaw, rxOff, kind] of rivetCoords) {
      const ry = Math.round(ryRaw);
      const rx = Math.round(centerXAt(ry) + rxOff);
      setPx(buf, rx - 1, ry - 1, 14, 16, 22);
      setPx(buf, rx, ry - 1, 14, 16, 22);
      setPx(buf, rx + 1, ry, 16, 18, 26);
      setPx(buf, rx, ry + 1, 16, 18, 26);
      if (kind === 'brass') {
        setPx(buf, rx - 1, ry, 134, 96, 36);
        setPx(buf, rx, ry, 240, 198, 94);
      } else {
        setPx(buf, rx - 1, ry, 108, 120, 148);
        setPx(buf, rx, ry, 206, 218, 240);
      }
    }

    // Right-side Ejection Port — CLEARLY VISIBLE on upper-right flat of receiver (y=75..85)!
    const epTop = Math.round(75 + offY);
    const epBot = Math.round(85 + offY);
    for (let y = epTop; y <= epBot; y++) {
      const cx = centerXAt(y);
      const t = (y - epTop) / (epBot - epTop);
      const px0 = Math.round(cx + lerp(11.5, 13.5, t));
      const px1 = Math.round(cx + lerp(24.5, 28, t));
      for (let x = px0; x <= px1; x++) {
        // Steel port frame lip
        if (y === epTop || y === epBot || x === px0 || x === px1) {
          setPx(buf, x, y, y === epBot ? 148 : 22, y === epBot ? 162 : 26, y === epBot ? 192 : 36);
          continue;
        }
        if (openPort === 'open') {
          // Wide-open dark breech cavity + gleaming silver bolt edge at top-left
          if (y <= epTop + 2) {
            setPx(buf, x, y, 178, 190, 218);
          } else if (x <= px0 + 3) {
            setPx(buf, x, y, 104, 114, 140);
          } else {
            setPx(buf, x, y, 10, 11, 18);
          }
        } else if (openPort === 'closing') {
          // Bolt carrier sliding shut across the breech
          if (x < px0 + 7) {
            const c = steelColor(0.80 - (y - epTop) * 0.04, 1.0, flashLit * 0.25, 0);
            setPx(buf, x, y, c[0], c[1], c[2]);
          } else {
            setPx(buf, x, y, 14, 15, 22);
          }
        } else {
          // Ready/closed ejection port gleaming with loaded crimson shell & brass rim peeking inside!
          if (x < px0 + 3) {
            setPx(buf, x, y, y < epTop + 4 ? 255 : 216, y < epTop + 4 ? 228 : 172, y < epTop + 4 ? 132 : 64);
          } else if (y > epTop + 1 && y < epBot - 1) {
            const hl = y === epTop + 3 || y === epTop + 4 ? 1.25 : 0.92;
            setPx(buf, x, y, Math.min(255, 188 * hl), Math.min(255, 42 * hl), Math.min(255, 36 * hl));
          } else {
            setPx(buf, x, y, 96, 16, 16);
          }
        }
      }
    }

    // 3. Exposed Under-Barrel Magazine Tube & Gleaming Twin Action Bars (revealed when foregrip racks back!)
    const barTop = Math.round(52 + offY);
    const barBot = Math.round(70 + offY + Math.max(0, foregripSlide * 0.6));
    if (foregripSlide > 0.5) {
      const magTop = Math.round(53 + offY);
      const magBot = Math.round(59 + offY + foregripSlide);
      for (let y = magTop; y <= magBot; y++) {
        const cx = centerXAt(y);
        const hw = halfWidth(y, 13.5, 16.5, magTop, magBot);
        for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
          const u = (x - cx) / Math.max(1, hw);
          const norm = 0.58 - Math.abs(u + 0.08) * 0.55;
          const c = steelColor(norm, 0.72, flashLit * 0.25, 0);
          setPx(buf, x, y, c[0], c[1], c[2]);
        }
      }
    }
    for (let y = barTop; y <= barBot; y++) {
      const cx = centerXAt(y);
      const t = clamp((y - (52 + offY)) / 20, 0, 1);
      const barOff = lerp(15.5, 20.5, t);
      for (const side of [-1, 1]) {
        const bx = Math.round(cx + side * barOff);
        setPx(buf, bx - 1, y, 34, 40, 52);
        setPx(buf, bx, y, 198, 212, 238);
        setPx(buf, bx + 1, y, 114, 126, 152);
      }
    }

    // 4. Heavy Twin Upper Shotgun Barrels (distinct dual cylindrical steel specular ridges!)
    const brlTop = Math.max(0, Math.round(28 + offY));
    const brlBot = Math.round(56 + offY);
    for (let y = brlTop; y <= brlBot; y++) {
      const cx = centerXAt(y);
      const t = clamp((y - (28 + offY)) / 28, 0, 1);
      const outerHalf = lerp(13.2, 19.2, t) + barrelExpand * (1 - t * 0.45) + widen * 0.35;
      const gapHalf = lerp(1.0, 1.5, t);
      const yTone = lerp(1.08, 0.88, t);

      for (const side of [-1, 1]) {
        const innerX = cx + side * gapHalf;
        const outerX = cx + side * outerHalf;
        const x0 = Math.max(0, Math.round(Math.min(innerX, outerX)));
        const x1 = Math.min(W - 1, Math.round(Math.max(innerX, outerX)));
        const span = Math.max(1, Math.abs(outerX - innerX));

        for (let x = x0; x <= x1; x++) {
          const u = Math.abs(x - innerX) / span;
          const ridgeDist = Math.abs(u - 0.38);
          let norm = 0.96 - ridgeDist * 1.48;
          if (u < 0.10) norm *= 0.42;
          if (u > 0.88) norm *= 0.48;

          const rowLocal = y - brlTop;
          if (rowLocal === 0) {
            norm = u > 0.15 && u < 0.84 ? 0.92 : 0.32;
          } else if (rowLocal === 1) {
            norm = 0.28 + (1 - Math.abs(u - 0.5) * 1.8) * 0.16;
          } else if (rowLocal === 2) {
            norm = Math.max(norm, 0.86);
          } else if (rowLocal === 3) {
            norm *= 0.62;
          }

          const grain = (hash2(x, y, 31) - 0.5) * 0.04;
          const fAmt = flashLit * Math.pow(clamp(1 - t * 1.05, 0, 1), 0.72) * (rowLocal < 6 ? 1.15 : 0.82);
          const c = steelColor(norm, yTone, fAmt, grain);
          setPx(buf, x, y, c[0], c[1], c[2]);
        }
      }

      // Solid raised center rib / bridge separating the twin barrels
      const ribHW = lerp(2.0, 2.8, t);
      for (let x = Math.round(cx - ribHW); x <= Math.round(cx + ribHW); x++) {
        const u = Math.abs(x - cx) / Math.max(1, ribHW);
        let norm = 0.76 - u * 0.38;
        if ((y - Math.round(offY)) % 2 === 0 && u < 0.65) norm *= 0.72;
        const c = steelColor(norm, yTone, flashLit * (1 - t * 0.7) * 0.95, 0);
        setPx(buf, x, y, c[0], c[1], c[2]);
      }

      // Dark twin bore lips on top crown row
      if (y === brlTop) {
        for (const side of [-1, 1]) {
          const bx = Math.round(cx + side * ((gapHalf + outerHalf) * 0.5));
          for (let dx = -2; dx <= 2; dx++) {
            setPx(buf, bx + dx, y, 14, 15, 22);
          }
          setPx(buf, bx, y + 1, 20, 22, 32);
        }
      }
    }

    // 5. Perforated / Ventilated Cooling Shroud (Heat Shield) wrapped over mid barrels!
    const shrTop = Math.round(35 + offY);
    const shrBot = Math.round(54 + offY);
    for (let y = shrTop; y <= shrBot; y++) {
      const cx = centerXAt(y);
      const t = (y - shrTop) / Math.max(1, shrBot - shrTop);
      const hw = lerp(14.5, 21.2, t) + barrelExpand * 0.55 + widen * 0.40;
      const x0 = Math.max(0, Math.round(cx - hw));
      const x1 = Math.min(W - 1, Math.round(cx + hw));
      const localY = y - shrTop;

      // Front, center, and rear heavy barrel collar bands
      const isBand = localY <= 2 || localY >= shrBot - shrTop - 2 || localY === 9 || localY === 10;

      for (let x = x0; x <= x1; x++) {
        const u = (x - cx) / Math.max(1, hw);
        const absU = Math.abs(u);

        if (isBand) {
          let norm = 0.88 - Math.pow(absU - 0.25, 2) * 0.8;
          if (localY === 1 || localY === 10) norm *= 0.68;
          if (absU > 0.86) norm *= 0.52;
          const c = steelColor(norm, 0.94, flashLit * (1 - t * 0.65) * 0.85, 0);
          setPx(buf, x, y, c[0], c[1], c[2]);
          continue;
        }

        if (absU < 0.14) {
          const c = steelColor(0.76 - absU * 1.4, 0.96, flashLit * (1 - t * 0.55) * 0.8, 0);
          setPx(buf, x, y, c[0], c[1], c[2]);
          continue;
        }

        // Staggered elongated dark vent slots cut symmetrically into left/right heat shield arcs
        const inVentRow = (localY >= 4 && localY <= 7) || (localY >= 12 && localY <= 15);
        const inVentCol = (absU > 0.23 && absU < 0.45) || (absU > 0.56 && absU < 0.80);

        if (inVentRow && inVentCol) {
          const isTopLip = localY === 4 || localY === 12;
          const isBotLip = localY === 7 || localY === 15;
          if (isTopLip) {
            setPx(buf, x, y, 16, 18, 25);
          } else if (isBotLip) {
            const c = steelColor(0.80 - absU * 0.3, 1.0, flashLit * 0.65, 0);
            setPx(buf, x, y, c[0], c[1], c[2]);
          } else {
            const glow = clamp(ventGlow * (1 - t * 0.45) * (1 - absU * 0.35), 0, 1);
            if (glow > 0.05) {
              setPx(buf, x, y, lerp(11, 245, glow), lerp(12, 92, glow), lerp(18, 28, glow));
            } else {
              setPx(buf, x, y, 11, 12, 18);
            }
          }
          continue;
        }

        const norm = 0.66 - Math.pow(absU - 0.38, 2) * 1.1;
        const c = steelColor(norm * 0.85, 0.90, flashLit * (1 - t * 0.65) * 0.68, (hash2(x, y, 53) - 0.5) * 0.05);
        setPx(buf, x, y, c[0], c[1], c[2]);
      }
    }

    // Small hex rivets flanking the cooling shroud collar
    const shRivetY = Math.round(shrBot - 1);
    const shCX = centerXAt(shRivetY);
    for (const s of [-1, 1]) {
      const rx = Math.round(shCX + s * 16);
      setPx(buf, rx, shRivetY, 206, 218, 242);
      setPx(buf, rx + s, shRivetY, 44, 50, 64);
    }

    // 6. Heavy Ribbed Walnut Pump Foregrip (y=54..68 idle; cleanly slides BACK without covering ejection port!)
    const fgTop = Math.round(54 + offY + foregripSlide);
    const fgBot = Math.round(68 + offY + foregripSlide * 0.72);
    for (let y = fgTop; y <= fgBot; y++) {
      const cx = centerXAt(y);
      const t = (y - fgTop) / Math.max(1, fgBot - fgTop);
      const slideGrow = foregripSlide * 0.25;
      const hw = lerp(22.5, 28.5, t) + slideGrow + widen * 0.52;
      const x0 = Math.max(0, Math.round(cx - hw));
      const x1 = Math.min(W - 1, Math.round(cx + hw));
      const localY = y - fgTop;

      const ribMod = localY % 3;
      const groove = ribMod === 0 ? 0.38 : ribMod === 1 ? 1.14 : 0.76;

      for (let x = x0; x <= x1; x++) {
        const u = (x - cx) / Math.max(1, hw);
        const absU = Math.abs(u);

        // Front & rear dark gunmetal forend collar rings
        if (localY === 0 || localY === fgBot - fgTop) {
          const c = steelColor(0.72 - absU * 0.45, 0.86, flashLit * 0.35, 0);
          setPx(buf, x, y, c[0], c[1], c[2]);
          continue;
        }

        // Raised center steel spine groove linking cooling shroud cleanly to receiver rail
        if (absU < 0.20) {
          const c = steelColor(0.72 - absU * 1.2, 0.90, flashLit * 0.32, 0);
          setPx(buf, x, y, c[0], c[1], c[2]);
          continue;
        }

        // Rounded oiled walnut pump ribs hugging both barrels
        const cyl = clamp(1.06 - Math.pow(absU - 0.24, 2) * 1.38, 0.16, 1.0);
        const edgeFade = absU > 0.88 ? 0.45 : 1.0;
        const c = walnutColor(u, y - foregripSlide, cyl * groove * edgeFade, flashLit * (1 - t) * 0.48, 7);
        setPx(buf, x, y, c[0], c[1], c[2]);
      }
    }

    // 7. Iconic Glowing Amber/Red Front Sight Bead (mounted crisp atop the front barrel rib!)
    const sBaseY = Math.round(brlTop);
    const sCX = Math.round(centerXAt(sBaseY));
    setPx(buf, sCX - 2, sBaseY, 24, 28, 38);
    setPx(buf, sCX + 2, sBaseY, 24, 28, 38);
    setPx(buf, sCX - 1, sBaseY - 1, 56, 64, 82);
    setPx(buf, sCX, sBaseY - 1, 88, 98, 122);
    setPx(buf, sCX + 1, sBaseY - 1, 56, 64, 82);
    const glowK = clamp(sightBright, 0.4, 1.35);
    setPx(buf, sCX - 1, sBaseY - 2, 184, 34, 24);
    setPx(buf, sCX, sBaseY - 2, 255, Math.min(255, 86 * glowK), 38);
    setPx(buf, sCX + 1, sBaseY - 2, 184, 34, 24);
    setPx(buf, sCX - 1, sBaseY - 3, 214, 48, 26);
    setPx(buf, sCX, sBaseY - 3, 255, Math.min(255, 188 * glowK), 68);
    setPx(buf, sCX + 1, sBaseY - 3, 214, 48, 26);
    setPx(buf, sCX, sBaseY - 4, 255, Math.min(255, 242 * glowK), Math.min(255, 178 * glowK));
  }

  // --- Layered jagged retro muzzle flash (white core -> yellow -> orange -> red tips) ---

  function drawMuzzleFlash(buf, cx, cy) {
    // Asymmetric dramatic comic/DOOM radial spikes kept bold and crisp inside canvas headroom
    const spikes = [
      [-92, 21, 7.6],
      [-64, 22, 6.8],
      [-118, 22, 6.8],
      [-40, 29, 7.4],
      [-140, 28, 7.2],
      [-15, 38, 6.8],
      [-165, 37, 6.6],
      [9, 30, 5.8],
      [172, 28, 5.6],
      [34, 23, 5.0],
      [148, 22, 4.8],
      [62, 17, 4.0],
      [118, 17, 4.0],
    ];

    function drawSpikeLayer(lenScale, wScale, baseColor, tipColor) {
      for (let i = 0; i < spikes.length; i++) {
        const [deg, len, w] = spikes[i];
        const rad = (deg * Math.PI) / 180;
        const dx = Math.cos(rad);
        const dy = Math.sin(rad);
        const px = -dy;
        const py = dx;
        const L = len * lenScale;
        const halfBase = w * wScale;
        const poly = [
          [cx + px * halfBase, cy + py * halfBase],
          [cx + dx * L, cy + dy * L],
          [cx - px * halfBase, cy - py * halfBase],
        ];
        drawFilledPoly(buf, poly, (x, y) => {
          const dist = Math.hypot(x - cx, y - cy) / Math.max(1, L);
          const jag = (hash2(x, y, 101 + i) - 0.5) * 0.16;
          const t = clamp(dist + jag, 0, 1);
          if (t > 0.94) return null;
          const c = mixColor(baseColor[0], baseColor[1], baseColor[2], tipColor[0], tipColor[1], tipColor[2], t);
          return [c[0], c[1], c[2], 255];
        });
      }
    }

    // 1. Outermost blazing crimson-red razor spikes
    drawSpikeLayer(1.06, 1.05, [224, 42, 18], [138, 12, 10]);

    // 2. Dense hot orange inner starburst
    drawSpikeLayer(0.84, 0.92, [255, 138, 22], [238, 56, 16]);

    // 3. Blazing retro yellow heart burst
    drawSpikeLayer(0.62, 0.78, [255, 240, 96], [255, 168, 24]);

    // 4. Twin overlapping incandescent barrel-mouth ovals + blinding pure white core
    drawEllipse(buf, cx - 10, cy + 2, 13, 10, (x, y, nx, ny, d) => {
      if (d > 0.96) return [255, 122, 20, 255];
      if (d > 0.70) return [255, 232, 84, 255];
      return [255, 255, 244, 255];
    });
    drawEllipse(buf, cx + 10, cy + 2, 13, 10, (x, y, nx, ny, d) => {
      if (d > 0.96) return [255, 122, 20, 255];
      if (d > 0.70) return [255, 232, 84, 255];
      return [255, 255, 244, 255];
    });
    drawEllipse(buf, cx, cy - 1, 14, 12, (x, y, nx, ny, d) => {
      if (d > 0.88) return [255, 238, 92, 255];
      return [255, 255, 255, 255];
    });

    // 5. Crisp stray flying spark pixels tucked tightly off the jagged blast tips
    const sparks = [
      [-43, -9], [-39, -15], [-25, -18], [-10, -19], [8, -18], [26, -17],
      [41, -13], [45, -5], [38, 11], [-40, 10], [-30, 17], [32, 16],
      [-46, -2], [47, -1], [-17, -20], [17, -19],
    ];
    for (let i = 0; i < sparks.length; i++) {
      const sx = Math.round(cx + sparks[i][0]);
      const sy = Math.round(cy + sparks[i][1]);
      if (i % 3 === 0) {
        setPx(buf, sx, sy, 255, 252, 210);
        setPx(buf, sx + 1, sy, 255, 188, 52);
      } else if (i % 3 === 1) {
        setPx(buf, sx, sy, 255, 118, 24);
      } else {
        setPx(buf, sx, sy, 255, 224, 82);
        setPx(buf, sx, sy + 1, 214, 52, 20);
      }
    }
  }

  // --- Gleaming spinning brass & crimson shotgun shell (drawn upright then rotated crisply) ---

  function drawBrassShell(buf, cx, cy, angleRad, length, radius) {
    const c = Math.cos(angleRad);
    const s = Math.sin(angleRad);
    const halfL = length * 0.5;
    const bound = Math.ceil(halfL + radius + 2);

    const shellBuf = new Uint32Array(W * H);

    for (let dy = -bound; dy <= bound; dy++) {
      for (let dx = -bound; dx <= bound; dx++) {
        // Project pixel offset onto shell local axes (u along length, v across width)
        const u = dx * c + dy * s;
        const v = -dx * s + dy * c;
        if (Math.abs(u) > halfL || Math.abs(v) > radius) continue;

        const px = Math.round(cx + dx);
        const py = Math.round(cy + dy);
        if (px < 0 || px >= W || py < 0 || py >= H) continue;

        const nv = v / radius; // [-1..1] cylindrical shading cross-section
        const highlight = clamp(1 - Math.abs(nv + 0.34) * 1.45, 0, 1);

        // u < -halfL*0.30 is gleaming gold-brass head + raised rim; remainder is crimson hull
        if (u < -halfL + 1.8) {
          // Raised bright brass rim flange
          const col = mixColor(156, 108, 24, 255, 248, 190, highlight);
          setPx(shellBuf, px, py, col[0], col[1], col[2]);
        } else if (u < -halfL * 0.25) {
          // Gleaming brass cup
          const col = mixColor(126, 86, 18, 252, 224, 114, highlight);
          setPx(shellBuf, px, py, col[0], col[1], col[2]);
        } else if (u > halfL - 1.5) {
          // Dark crimped spent mouth opening
          setPx(shellBuf, px, py, 28, 12, 12);
        } else {
          // Glossy crimson ribbed hull
          const hullShade = clamp(0.18 + highlight * 0.9, 0, 1);
          const col = mixColor(108, 20, 18, 246, 94, 72, hullShade);
          setPx(shellBuf, px, py, col[0], col[1], col[2]);
        }
      }
    }

    applyOutline(shellBuf, 12, 10, 14);
    compositeOver(buf, shellBuf);

    // Crisp 4-point star glint sparkling off the brass head!
    const gx = Math.round(cx - c * halfL * 0.65 - s * (-radius * 0.35));
    const gy = Math.round(cy - s * halfL * 0.65 + c * (-radius * 0.35));
    setPx(buf, gx, gy, 255, 255, 240);
    setPx(buf, gx - 1, gy, 255, 240, 168);
    setPx(buf, gx + 1, gy, 255, 240, 168);
    setPx(buf, gx, gy - 1, 255, 240, 168);
    setPx(buf, gx, gy + 1, 255, 240, 168);
  }

  // --- Frame synthesis helpers ---

  function bufToCanvas(buf) {
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const cctx = cv.getContext('2d');
    cctx.imageSmoothingEnabled = false;
    const img = cctx.createImageData(W, H);
    const dst32 = new Uint32Array(img.data.buffer);
    dst32.set(buf);
    cctx.putImageData(img, 0, 0);
    return cv;
  }

  function buildFrame(name) {
    const out = new Uint32Array(W * H);

    if (name === 'idle') {
      const gun = new Uint32Array(W * H);
      drawShotgunBody(gun, {
        offsetX: 0,
        offsetY: 0,
        tilt: 0,
        widen: 0,
        barrelExpand: 0,
        foregripSlide: 0,
        openPort: 'closed',
        flashLit: 0,
        ventGlow: 0,
        sightBright: 1.0,
      });
      applyOutline(gun);
      compositeOver(out, gun);
    } else if (name === 'fire1') {
      // Layer massive fiery starburst slightly behind muzzle lip, then bright flash-lit shotgun
      const flashBehind = new Uint32Array(W * H);
      drawMuzzleFlash(flashBehind, 77, 25);
      compositeOver(out, flashBehind);

      const gun = new Uint32Array(W * H);
      drawShotgunBody(gun, {
        offsetX: -1,
        offsetY: -3,
        tilt: -1.5,
        widen: 1.0,
        barrelExpand: 1.5,
        foregripSlide: 0,
        openPort: 'closed',
        flashLit: 0.92,
        ventGlow: 1.0,
        sightBright: 1.35,
      });
      applyOutline(gun);
      compositeOver(out, gun);

      // Over-spill blinding core burst cleanly across the barrel crown!
      const coreFront = new Uint32Array(W * H);
      drawEllipse(coreFront, 77, 24, 18, 12, (x, y, nx, ny, d) => {
        if (d > 0.92) return [255, 134, 24, 175];
        if (d > 0.68) return [255, 232, 86, 225];
        return [255, 255, 248, 255];
      });
      drawEllipse(coreFront, 66, 26, 8, 6, (x, y, nx, ny, d) => (d < 0.7 ? [255, 255, 240, 230] : null));
      drawEllipse(coreFront, 88, 26, 8, 6, (x, y, nx, ny, d) => (d < 0.7 ? [255, 255, 240, 230] : null));
      compositeOver(out, coreFront);
    } else if (name === 'fire2') {
      // Rising billowing pixel smoke puffs behind and above kicked-back barrel
      const smoke = new Uint32Array(W * H);
      drawSmokePuff(smoke, 73, 25, 14, 10, 11, 0.72);
      drawSmokePuff(smoke, 95, 22, 16, 11, 23, 0.65);
      drawSmokePuff(smoke, 83, 13, 18, 10, 37, 0.35);
      drawSmokePuff(smoke, 63, 16, 10, 8, 51, 0.22);
      drawSmokePuff(smoke, 106, 14, 11, 8, 67, 0.18);
      compositeOver(out, smoke);

      // Fading jagged orange ember licking from twin muzzles
      const ember = new Uint32Array(W * H);
      drawEllipse(ember, 75, 36, 11, 8, (x, y, nx, ny, d) => {
        if (d > 0.85) return [184, 34, 16, 210];
        if (d > 0.52) return [255, 118, 24, 240];
        return [255, 224, 102, 255];
      });
      drawEllipse(ember, 93, 36, 11, 8, (x, y, nx, ny, d) => {
        if (d > 0.85) return [184, 34, 16, 210];
        if (d > 0.52) return [255, 118, 24, 240];
        return [255, 224, 102, 255];
      });
      compositeOver(out, ember);

      // Shotgun strongly kicked down-and-back (wider receiver & lower drop)
      const gun = new Uint32Array(W * H);
      drawShotgunBody(gun, {
        offsetX: 2,
        offsetY: 10,
        tilt: 2.0,
        widen: 3.6,
        barrelExpand: 1.8,
        foregripSlide: 2,
        openPort: 'closed',
        flashLit: 0.42,
        ventGlow: 0.68,
        sightBright: 1.15,
      });
      applyOutline(gun);
      compositeOver(out, gun);

      // Foreground wispy smoke curls drifting across the cooling barrel crown
      const frontSmoke = new Uint32Array(W * H);
      drawSmokePuff(frontSmoke, 78, 34, 9, 6, 83, 0.55);
      drawSmokePuff(frontSmoke, 92, 32, 10, 6, 97, 0.48);
      compositeOver(out, frontSmoke);
    } else if (name === 'pump1') {
      // Soft lingering smoke curl from angled cocking muzzle
      const smoke = new Uint32Array(W * H);
      drawSmokePuff(smoke, 64, 17, 11, 8, 131, 0.08);
      drawSmokePuff(smoke, 76, 11, 9, 6, 149, 0.0);
      compositeOver(out, smoke);

      // Tilted cocking shotgun with forend racked sharply BACK & ejection port wide open
      const gun = new Uint32Array(W * H);
      drawShotgunBody(gun, {
        offsetX: 3,
        offsetY: 3,
        tilt: -11.5,
        widen: 1.4,
        barrelExpand: 0.5,
        foregripSlide: 7,
        openPort: 'open',
        flashLit: 0.06,
        ventGlow: 0.25,
        sightBright: 1.0,
      });
      applyOutline(gun);
      compositeOver(out, gun);

      // Sleek curved motion arc trailing out from the open ejection port to the spinning brass shell
      drawThickLine(out, 107, 79, 121, 61, 0.52, (x, y, t) => [255, 224, 132, Math.round(lerp(24, 110, t))]);
      drawThickLine(out, 121, 61, 130, 44, 0.58, (x, y, t) => [255, 236, 158, Math.round(lerp(110, 170, t))]);

      // Faint puff exiting open breech
      const breechSmoke = new Uint32Array(W * H);
      drawSmokePuff(breechSmoke, 106, 75, 7, 5, 163, 0.14);
      compositeOver(out, breechSmoke);

      // Gleaming spinning brass shotgun shell arcing off to the right!
      drawBrassShell(out, 132, 37, -0.62, 15, 4.2);
    } else if (name === 'pump2') {
      // One tiny fading high smoke wisp as weapon snaps forward into ready stance
      const smoke = new Uint32Array(W * H);
      drawSmokePuff(smoke, 73, 14, 7, 5, 191, 0.0);
      compositeOver(out, smoke);

      // Forend racked forward, bolt closing, subtle residual tilt recovering into idle
      const gun = new Uint32Array(W * H);
      drawShotgunBody(gun, {
        offsetX: 1,
        offsetY: 1,
        tilt: -3.5,
        widen: 0.5,
        barrelExpand: 0.2,
        foregripSlide: 2,
        openPort: 'closing',
        flashLit: 0.0,
        ventGlow: 0.08,
        sightBright: 1.0,
      });
      applyOutline(gun);
      compositeOver(out, gun);

      // Departing shell tumbling far off right edge for snappy continuity
      drawThickLine(out, 137, 46, 149, 54, 0.55, (x, y, t) => [248, 210, 110, Math.round(lerp(25, 130, t))]);
      drawBrassShell(out, 150, 56, 0.52, 12, 3.6);
    }

    return bufToCanvas(out);
  }

  function ensureFrames() {
    if (cachedFrames) return cachedFrames;
    cachedFrames = {};
    for (const name of FRAME_NAMES) {
      cachedFrames[name] = buildFrame(name);
    }
    return cachedFrames;
  }

  // --- Weapon state machine & public API ---

  function createWeapon() {
    return {
      anim: 'idle',
      timer: 0,
      cooldown: 0,
      recoilY: 0,
      bobX: 0,
      bobY: 0,
      lastFrame: 'idle',
      ejectSeed: 0,
    };
  }

  function getCurrentFrameName(weapon) {
    if (!weapon || weapon.anim === 'idle') return 'idle';
    const t = weapon.timer;
    if (t < END_FIRE1) return 'fire1';
    if (t < END_FIRE2) return 'fire2';
    if (t < END_PUMP1) return 'pump1';
    if (t < TOTAL_DURATION) return 'pump2';
    return 'idle';
  }

  function canFire(weapon) {
    return Boolean(weapon && weapon.cooldown <= 0);
  }

  function triggerFire(weapon) {
    if (!weapon) return;
    weapon.anim = 'fire1';
    weapon.timer = 0;
    weapon.cooldown = TOTAL_DURATION;
    weapon.recoilY = 0;
    weapon.lastFrame = 'fire1';
    weapon.ejectSeed = (weapon.ejectSeed + 1) | 0;
  }

  function triggerEmpty(weapon) {
    if (!weapon) return;
    weapon.cooldown = Math.max(weapon.cooldown, EMPTY_COOLDOWN);
    weapon.recoilY = 4.5;
    if (weapon.anim === 'idle') weapon.lastFrame = 'idle';
  }

  function update(weapon, dt, player) {
    if (!weapon) return;
    const step = dt > 0 ? dt : 0;

    if (weapon.cooldown > 0) {
      weapon.cooldown = Math.max(0, weapon.cooldown - step);
    }

    const prevFrame = getCurrentFrameName(weapon);
    if (weapon.anim !== 'idle') {
      weapon.timer += step;
      if (weapon.timer >= TOTAL_DURATION) {
        weapon.anim = 'idle';
        weapon.timer = 0;
      } else {
        weapon.anim = getCurrentFrameName(weapon);
      }
    }

    const curFrame = getCurrentFrameName(weapon);
    if (prevFrame === 'fire1' && curFrame === 'fire2') {
      // Extra tactile punch synchronized with recoil kick
      weapon.recoilY = Math.max(weapon.recoilY, 5.5);
    }
    weapon.lastFrame = curFrame;

    // Exponential spring decay on recoil / dry-click dip
    if (weapon.recoilY !== 0) {
      weapon.recoilY *= Math.exp(-15 * step);
      if (Math.abs(weapon.recoilY) < 0.05) weapon.recoilY = 0;
    }

    // Smooth figure-eight weapon sway synchronized with player walk bob
    const brace = weapon.anim === 'idle' ? 1.0 : 0.3;
    const amp = player ? clamp(player.bobAmp || 0, 0, 1) * brace : 0;
    const phase = player ? player.bobPhase || 0 : 0;
    const targetBobX = amp > 0 ? Math.cos(phase * 0.5) * 6.5 * amp : 0;
    const targetBobY = amp > 0 ? (1 - Math.cos(phase)) * 2.5 * amp : 0; // always >= 0 so base never lifts above HUD

    const k = 1 - Math.exp(-12 * step);
    weapon.bobX += (targetBobX - weapon.bobX) * k;
    weapon.bobY += (targetBobY - weapon.bobY) * k;
    if (amp === 0) {
      if (Math.abs(weapon.bobX) < 0.04) weapon.bobX = 0;
      if (Math.abs(weapon.bobY) < 0.04) weapon.bobY = 0;
    }
  }

  function render(ctx, weapon, viewW, viewH, flashBoost) {
    if (!ctx || !weapon) return;
    const frames = ensureFrames();
    const frameName = getCurrentFrameName(weapon);
    const sprite = frames[frameName] || frames.idle;

    // Scale 160x100 crisp to 216x135 at standard 480x236 viewport (clamping down if view is smaller)
    const scale = Math.min(1.35, viewH / 170, viewW / 260);
    const drawW = Math.round(W * scale);
    const drawH = Math.round(H * scale);
    const bottomBleed = Math.round(8 * (scale / 1.35));

    const bobX = weapon.bobX || 0;
    const bobY = Math.max(0, weapon.bobY || 0);
    const recoilY = weapon.recoilY || 0;

    const drawX = Math.round((viewW - drawW) * 0.5 + bobX);
    const drawY = Math.round(viewH + bottomBleed - drawH + bobY + recoilY);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, viewW, viewH);
    ctx.clip();

    // Soft additive muzzle bloom tying the bright flash to the raycasted dungeon walls
    const glow = clamp((flashBoost || 0) * (frameName === 'fire1' ? 1.0 : frameName === 'fire2' ? 0.55 : 0), 0, 1);
    if (glow > 0.05) {
      const gx = drawX + drawW * 0.5;
      const gy = drawY + drawH * (frameName === 'fire1' ? 0.25 : 0.34);
      const gr = Math.round(78 * (scale / 1.35));
      const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, gr);
      grad.addColorStop(0, `rgba(255, 224, 128, ${(0.34 * glow).toFixed(3)})`);
      grad.addColorStop(0.5, `rgba(255, 118, 32, ${(0.18 * glow).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 64, 12, 0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = grad;
      ctx.fillRect(Math.floor(gx - gr), Math.floor(gy - gr), gr * 2, gr * 2);
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sprite, 0, 0, W, H, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  return {
    W,
    H,
    FRAME_NAMES: FRAME_NAMES.slice(),
    TIMINGS: {
      fire1: T_FIRE1,
      fire2: T_FIRE2,
      pump1: T_PUMP1,
      pump2: T_PUMP2,
      total: TOTAL_DURATION,
    },
    createWeapon,
    canFire,
    triggerFire,
    triggerEmpty,
    update,
    render,
    getCurrentFrameName,
  };
})();
