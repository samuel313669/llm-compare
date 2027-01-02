/**
 * Procedural offscreen Canvas texture generators for Atelier No. 7 3D Turntable.
 * Pure browser Canvas2D module (no Three.js dependency) so textures can be unit-tested independently.
 */

function createSeededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

// Lightweight smooth 2D value noise for organic wood grain & paper fibers
function createValueNoise2D(seed, gridSize = 64) {
  const rand = createSeededRandom(seed);
  const grid = new Float32Array(gridSize * gridSize);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  const sample = (x, y) => {
    const gx = ((x % gridSize) + gridSize) % gridSize;
    const gy = ((y % gridSize) + gridSize) % gridSize;
    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = (x0 + 1) % gridSize;
    const y1 = (y0 + 1) % gridSize;
    const fx = gx - x0;
    const fy = gy - y0;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const a = grid[y0 * gridSize + x0];
    const b = grid[y0 * gridSize + x1];
    const c = grid[y1 * gridSize + x0];
    const d = grid[y1 * gridSize + x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };

  return (x, y, octaves = 4) => {
    let val = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;
    for (let o = 0; o < octaves; o++) {
      val += sample(x * freq, y * freq) * amp;
      norm += amp;
      amp *= 0.5;
      freq *= 2;
    }
    return val / norm;
  };
}

/**
 * Rich American black walnut hardwood grain (color + bump + satin roughness).
 */
export function createWalnutTextures(size = 1024, seed = 707) {
  const colorCanvas = makeCanvas(size, size);
  const bumpCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);
  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  const cImg = cCtx.createImageData(size, size);
  const bImg = bCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const fbm = createValueNoise2D(seed, 64);
  const poreRand = createSeededRandom(seed + 19);

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    // Slight warmth shift across planks so front/side edges feel like genuine hardwood
    const plankShift = Math.sin(ny * Math.PI * 3.0) * 0.04;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      // Elongated wood flow along X axis
      const warp = fbm(nx * 2.5, ny * 6.0, 4) * 0.85 + fbm(nx * 6.0 + 11, ny * 18.0, 3) * 0.18;
      // Subtle cathedral figure curves
      const ringArg = (ny * 7.5 + warp * 2.25 + Math.sin(nx * Math.PI * 2.0) * 0.35) * Math.PI * 2.0;
      const ringRaw = 0.5 + 0.5 * Math.sin(ringArg);
      const ring = Math.pow(ringRaw, 1.55);

      // Fine fiber streak + open pores
      const streak = fbm(nx * 24.0, ny * 120.0, 2);
      const pore = fbm(nx * 55.0 + 3.7, ny * 260.0, 1);
      const poreDip = pore < 0.19 ? (0.19 - pore) / 0.19 : 0;

      // Rich walnut palette: deep espresso grain valleys -> warm honey-chocolate peaks
      const tone = 0.25 + ring * 0.52 + (streak - 0.5) * 0.16 + plankShift - poreDip * 0.28;
      const t = Math.max(0, Math.min(1, tone));

      const r = Math.round(52 + t * 92 + (poreRand() - 0.5) * 4);
      const g = Math.round(31 + t * 56 + (poreRand() - 0.5) * 3);
      const b = Math.round(18 + t * 30 + (poreRand() - 0.5) * 2);

      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.max(0, Math.min(255, r));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, g));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, b));
      cImg.data[idx + 3] = 255;

      // Bump: smooth cathedral ridge, recessed open wood pores
      const bump = Math.max(0, Math.min(255, Math.round(150 + (ring - 0.5) * 46 + (streak - 0.5) * 34 - poreDip * 110)));
      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;

      // Roughness: satin oil-rubbed lacquer (0.34 - 0.56), pores matte
      const rough = Math.max(0, Math.min(255, Math.round(92 + (1 - ring) * 36 + poreDip * 80 + (streak - 0.5) * 18)));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  return { color: colorCanvas, bump: bumpCanvas, roughness: roughCanvas };
}

/**
 * Darker smoked-oak studio tabletop texture with subtle wood grain and warm lamp pool shading.
 */
export function createWoodTableTextures(size = 1024, seed = 919) {
  const colorCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);
  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');

  const cImg = cCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const fbm = createValueNoise2D(seed, 48);

  const plankCount = 6;
  for (let y = 0; y < size; y++) {
    const ny = y / size;
    const plankF = ny * plankCount;
    const plankIdx = Math.floor(plankF);
    const localY = plankF - plankIdx;
    const seam = Math.min(localY, 1 - localY) < 0.012 ? 0.55 : 1.0;
    const plankTone = ((plankIdx * 37) % 11) / 11 - 0.5;

    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const offsetX = nx + plankIdx * 0.37;
      const warp = fbm(offsetX * 2.2, ny * 8.0, 3) * 0.45;
      const grain = 0.5 + 0.5 * Math.sin((localY * 3.5 + warp) * Math.PI * 2.0);
      const fine = fbm(offsetX * 28.0, ny * 120.0, 2);

      // Soft warm pool vignette centered near turntable
      const dx = nx - 0.48;
      const dy = ny - 0.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const vign = Math.max(0.32, 1.0 - dist * 1.12);

      const t = (0.44 + grain * 0.14 + (fine - 0.5) * 0.16 + plankTone * 0.08) * (0.85 + seam * 0.15) * vign;
      const idx = (y * size + x) * 4;
      cImg.data[idx] = Math.round(Math.min(255, 19 + t * 44));
      cImg.data[idx + 1] = Math.round(Math.min(255, 14 + t * 32));
      cImg.data[idx + 2] = Math.round(Math.min(255, 11 + t * 23));
      cImg.data[idx + 3] = 255;

      const rv = Math.round(Math.max(155, Math.min(246, 198 + (1 - grain) * 26 + (seam < 1 ? 22 : 0))));
      rImg.data[idx] = rv;
      rImg.data[idx + 1] = rv;
      rImg.data[idx + 2] = rv;
      rImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  return { color: colorCanvas, roughness: roughCanvas };
}

/**
 * Radial lathe-brushed aluminum texture for platter rim & metal caps.
 */
export function createRadialBrushedMetalTextures(size = 512, baseRgb = [214, 212, 206], seed = 313) {
  const colorCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);
  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const rand = createSeededRandom(seed);

  const cx = size / 2;
  const cy = size / 2;
  const maxR = size / 2;

  cCtx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
  cCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(76,76,76)';
  rCtx.fillRect(0, 0, size, size);

  // Subtle concentric lathe marks
  for (let r = 4; r < maxR; r += 1) {
    const delta = (rand() - 0.5) * 26 + Math.sin(r * 0.35) * 7;
    const cr = Math.max(0, Math.min(255, Math.round(baseRgb[0] + delta)));
    const cg = Math.max(0, Math.min(255, Math.round(baseRgb[1] + delta)));
    const cb = Math.max(0, Math.min(255, Math.round(baseRgb[2] + delta)));
    cCtx.strokeStyle = `rgba(${cr},${cg},${cb},0.55)`;
    cCtx.lineWidth = 1.1;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r, 0, Math.PI * 2);
    cCtx.stroke();

    const rv = Math.max(38, Math.min(138, Math.round(74 - delta * 1.1)));
    rCtx.strokeStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.lineWidth = 1;
    rCtx.beginPath();
    rCtx.arc(cx, cy, r, 0, Math.PI * 2);
    rCtx.stroke();
  }

  // Soft radial sheen streaks for turned metal realism
  const grad = cCtx.createConicGradient ? cCtx.createConicGradient(0, cx, cy) : null;
  if (grad) {
    grad.addColorStop(0.0, 'rgba(255,252,245,0.14)');
    grad.addColorStop(0.18, 'rgba(0,0,0,0.08)');
    grad.addColorStop(0.35, 'rgba(255,248,236,0.12)');
    grad.addColorStop(0.52, 'rgba(0,0,0,0.11)');
    grad.addColorStop(0.72, 'rgba(255,252,245,0.16)');
    grad.addColorStop(0.88, 'rgba(0,0,0,0.07)');
    grad.addColorStop(1.0, 'rgba(255,252,245,0.14)');
    cCtx.fillStyle = grad;
    cCtx.fillRect(0, 0, size, size);
  }

  return { color: colorCanvas, roughness: roughCanvas };
}

/**
 * Linear brushed anodized metal for control plate & rear panel.
 */
export function createLinearBrushedMetalTextures(w = 512, h = 512, baseRgb = [42, 40, 38], seed = 411) {
  const colorCanvas = makeCanvas(w, h);
  const roughCanvas = makeCanvas(w, h);
  const cCtx = colorCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const rand = createSeededRandom(seed);

  cCtx.fillStyle = `rgb(${baseRgb[0]},${baseRgb[1]},${baseRgb[2]})`;
  cCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = 'rgb(96,96,96)';
  rCtx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y++) {
    const v = (rand() - 0.5) * 18;
    const r = Math.max(0, Math.min(255, Math.round(baseRgb[0] + v)));
    const g = Math.max(0, Math.min(255, Math.round(baseRgb[1] + v)));
    const b = Math.max(0, Math.min(255, Math.round(baseRgb[2] + v)));
    cCtx.fillStyle = `rgb(${r},${g},${b})`;
    cCtx.fillRect(0, y, w, 1);

    const rv = Math.max(58, Math.min(150, Math.round(98 - v * 1.4)));
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(0, y, w, 1);
  }

  return { color: colorCanvas, roughness: roughCanvas };
}

/**
 * Precision turntable strobe dot band wrapped around aluminum platter skirt.
 * 4 classic stroboscope dot rows: large reference row (33 1/3) + pitch rows.
 */
export function createStrobeBandTexture(w = 2048, h = 160) {
  const colorCanvas = makeCanvas(w, h);
  const bumpCanvas = makeCanvas(w, h);
  const roughCanvas = makeCanvas(w, h);
  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const rand = createSeededRandom(521);

  // Dark gunmetal recessed strobe skirt background
  const bg = cCtx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#c8c4bc');
  bg.addColorStop(0.11, '#8f8b84');
  bg.addColorStop(0.15, '#252321');
  bg.addColorStop(0.85, '#1e1c1a');
  bg.addColorStop(0.89, '#96928a');
  bg.addColorStop(1.0, '#d2cec6');
  cCtx.fillStyle = bg;
  cCtx.fillRect(0, 0, w, h);

  // Fine horizontal machining streaks across top/bottom aluminum rims
  for (let y = 0; y < h; y++) {
    if (y > 24 && y < h - 24) continue;
    cCtx.fillStyle = `rgba(255,255,255,${(rand() * 0.08).toFixed(3)})`;
    cCtx.fillRect(0, y, w, 1);
  }

  // Neutral bump & matte background roughness
  bCtx.fillStyle = 'rgb(110,110,110)';
  bCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = 'rgb(155,155,155)';
  rCtx.fillRect(0, 0, w, h);

  // Top/bottom rim glossy metal
  rCtx.fillStyle = 'rgb(58,58,58)';
  rCtx.fillRect(0, 0, w, 22);
  rCtx.fillRect(0, h - 22, w, 22);

  // Strobe dot rows (Technics SL-1200 inspired: large primary 33⅓ + fine harmonic rows)
  const rows = [
    { y: h * 0.30, count: 144, rx: 3.1, ry: 4.5, alpha: 0.92 },
    { y: h * 0.49, count: 108, rx: 5.2, ry: 8.8, alpha: 1.0 },
    { y: h * 0.67, count: 144, rx: 3.1, ry: 4.5, alpha: 0.9 },
    { y: h * 0.79, count: 180, rx: 2.3, ry: 3.2, alpha: 0.85 },
  ];

  for (const row of rows) {
    const step = w / row.count;
    for (let i = 0; i < row.count; i++) {
      const cx = (i + 0.5) * step;

      // Slight metallic vertical bevel on each machined aluminum dot
      const dg = cCtx.createRadialGradient(cx - row.rx * 0.25, row.y - row.ry * 0.25, 0.5, cx, row.y, Math.max(row.rx, row.ry));
      dg.addColorStop(0.0, `rgba(255,251,242,${row.alpha})`);
      dg.addColorStop(0.55, `rgba(218,212,200,${row.alpha})`);
      dg.addColorStop(1.0, `rgba(110,104,96,${row.alpha})`);
      cCtx.fillStyle = dg;
      cCtx.beginPath();
      cCtx.ellipse(cx, row.y, row.rx, row.ry, 0, 0, Math.PI * 2);
      cCtx.fill();

      bCtx.fillStyle = 'rgb(240,240,240)';
      bCtx.beginPath();
      bCtx.ellipse(cx, row.y, row.rx, row.ry, 0, 0, Math.PI * 2);
      bCtx.fill();

      rCtx.fillStyle = 'rgb(42,42,42)';
      rCtx.beginPath();
      rCtx.ellipse(cx, row.y, row.rx, row.ry, 0, 0, Math.PI * 2);
      rCtx.fill();
    }
  }

  return { color: colorCanvas, bump: bumpCanvas, roughness: roughCanvas };
}

/**
 * Ribbed matte black anti-static rubber turntable mat.
 */
export function createRubberMatTextures(size = 512) {
  const colorCanvas = makeCanvas(size, size);
  const bumpCanvas = makeCanvas(size, size);
  const cCtx = colorCanvas.getContext('2d');
  const bCtx = bumpCanvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  cCtx.fillStyle = '#181716';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = 'rgb(120,120,120)';
  bCtx.fillRect(0, 0, size, size);

  // Subtle concentric anti-static ribs
  for (let r = 30; r < size * 0.49; r += 3) {
    const isMajor = (r % 36) < 3;
    const shade = isMajor ? 14 : (r % 6 === 0 ? 32 : 21);
    cCtx.strokeStyle = `rgb(${shade},${shade},${shade - 1})`;
    cCtx.lineWidth = isMajor ? 2.4 : 1.3;
    cCtx.beginPath();
    cCtx.arc(cx, cy, r, 0, Math.PI * 2);
    cCtx.stroke();

    const bv = isMajor ? 45 : (r % 6 === 0 ? 205 : 100);
    bCtx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.lineWidth = isMajor ? 2.4 : 1.4;
    bCtx.beginPath();
    bCtx.arc(cx, cy, r, 0, Math.PI * 2);
    bCtx.stroke();
  }

  // Slight recessed center label well
  cCtx.fillStyle = '#111010';
  cCtx.beginPath();
  cCtx.arc(cx, cy, size * 0.16, 0, Math.PI * 2);
  cCtx.fill();

  return { color: colorCanvas, bump: bumpCanvas };
}

/**
 * High-precision vinyl record micro-groove textures:
 * - normal: concentric V-groove slope normals for crisp close-up ridges & track separators
 * - roughness: slightly rougher inside modulated grooves, glossy mirror on track gaps & deadwax
 * - anisotropy: encodes RADIAL unit direction (R, G) + groove modulation strength (B)
 *   so Three.js MeshPhysicalMaterial casts authentic dual-wing butterfly specular sheen!
 * - sheenShade: subtle concentric tonal band variation across the 5 LP tracks
 */
export function createVinylGrooveTextures(size = 1024, seed = 888) {
  const normalCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);
  const anisoCanvas = makeCanvas(size, size);
  const shadeCanvas = makeCanvas(size, size);

  const nCtx = normalCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const aCtx = anisoCanvas.getContext('2d');
  const sCtx = shadeCanvas.getContext('2d');

  const nImg = nCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const aImg = aCtx.createImageData(size, size);
  const sImg = sCtx.createImageData(size, size);

  const rand = createSeededRandom(seed);
  // 5 track intervals in normalized radius [0..1] (label ends ~0.335, deadwax 0.335..0.395, grooves 0.395..0.962)
  const trackBands = [
    [0.395, 0.495],
    [0.509, 0.618],
    [0.633, 0.728],
    [0.742, 0.858],
    [0.872, 0.962],
  ];

  // Precompute subtle per-radius groove modulation so tracks visibly shimmer like real pressed vinyl
  const LUT_LEN = 1024;
  const modLut = new Float32Array(LUT_LEN);
  let phase = 0;
  for (let i = 0; i < LUT_LEN; i++) {
    const rn = i / (LUT_LEN - 1);
    phase += 0.5 + 0.5 * Math.sin(i * 0.08) + rand() * 0.45;
    modLut[i] = 0.55 + 0.25 * Math.sin(rn * 95.0) + 0.20 * Math.sin(phase * 0.7);
  }

  const half = size * 0.5;
  for (let py = 0; py < size; py++) {
    // Standard right-handed disc UV convention: v = 1 at top (py=0) -> +Y_uv corresponds to -Z_world
    const dy = (half - (py + 0.5)) / half;
    for (let px = 0; px < size; px++) {
      const dx = ((px + 0.5) - half) / half;
      const r = Math.sqrt(dx * dx + dy * dy);
      const idx = (py * size + px) * 4;

      if (r < 0.001) {
        nImg.data[idx] = 128; nImg.data[idx + 1] = 128; nImg.data[idx + 2] = 255; nImg.data[idx + 3] = 255;
        rImg.data[idx] = 40; rImg.data[idx + 1] = 40; rImg.data[idx + 2] = 40; rImg.data[idx + 3] = 255;
        aImg.data[idx] = 128; aImg.data[idx + 1] = 128; aImg.data[idx + 2] = 0; aImg.data[idx + 3] = 255;
        sImg.data[idx] = 200; sImg.data[idx + 1] = 200; sImg.data[idx + 2] = 200; sImg.data[idx + 3] = 255;
        continue;
      }

      const ux = dx / r;
      const uy = dy / r;

      let inTrack = false;
      let isLeadEdge = r >= 0.962 && r <= 0.985;
      let isDeadwax = r >= 0.335 && r < 0.395;
      let bandShade = 0.0;
      for (let t = 0; t < trackBands.length; t++) {
        const [a, b] = trackBands[t];
        if (r >= a && r <= b) {
          inTrack = true;
          bandShade = (t % 2 === 0 ? 0.04 : -0.02);
          break;
        }
      }

      let radialSlope = 0;
      let rough = 42;
      let anisoStrength = 0.08;
      let shadeVal = 206;

      if (inTrack) {
        const lutIdx = Math.min(LUT_LEN - 1, Math.floor(r * (LUT_LEN - 1)));
        const mod = modLut[lutIdx];
        // Ultra-fine concentric groove frequency (visually crisp both wide and close-up without moire overload)
        const angle = Math.atan2(dy, dx);
        const wobbledR = r + Math.sin(angle * 3.0 + r * 40.0) * 0.00018;
        const g1 = Math.sin(wobbledR * 1380.0);
        const g2 = Math.sin(wobbledR * 690.0 + 0.7) * 0.38;
        const groove = (g1 * 0.72 + g2) * mod;
        radialSlope = groove * 0.62;

        // Track bands are subtly brighter/satin from dense micro-cuts catching light (softened roughness widens butterfly wings!)
        const microBand = Math.sin(r * 210.0) * 0.055;
        rough = Math.round(108 + (1 - Math.abs(g1)) * 22 + (mod - 0.5) * 30);
        anisoStrength = Math.max(0.68, Math.min(0.92, 0.78 + mod * 0.14));
        shadeVal = Math.round(218 + (bandShade + microBand + groove * 0.055) * 255);
      } else if (isDeadwax || isLeadEdge) {
        // Mirror-smooth deadwax & lead-in rim with very faint spiral groove
        const spiralAngle = Math.atan2(dy, dx);
        const spiral = Math.sin((r + spiralAngle * 0.0038) * 140.0);
        radialSlope = Math.abs(spiral) > 0.96 ? Math.sign(spiral) * 0.25 : 0;
        rough = 34;
        anisoStrength = 0.24;
        shadeVal = 180;
      } else if (r > 0.395 && r < 0.962) {
        // Mirror-glossy inter-track spacer rings
        rough = 30;
        anisoStrength = 0.18;
        shadeVal = 166;
      } else if (r >= 0.985) {
        // Outer rounded bead edge
        rough = 48;
        anisoStrength = 0.12;
        shadeVal = 195;
      }

      // Tangent-space normal along radial direction
      const nx = -ux * radialSlope;
      const ny = -uy * radialSlope;
      const nz = Math.sqrt(Math.max(0.05, 1.0 - nx * nx - ny * ny));
      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      rough = Math.max(20, Math.min(255, rough));
      rImg.data[idx] = rough;
      rImg.data[idx + 1] = rough;
      rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;

      // Radial direction encoded into (R, G), strength in B (Three.js anisotropyMap standard)
      aImg.data[idx] = Math.round((ux * 0.5 + 0.5) * 255);
      aImg.data[idx + 1] = Math.round((uy * 0.5 + 0.5) * 255);
      aImg.data[idx + 2] = Math.round(anisoStrength * 255);
      aImg.data[idx + 3] = 255;

      const sv = Math.max(120, Math.min(255, shadeVal));
      sImg.data[idx] = sv;
      sImg.data[idx + 1] = sv;
      sImg.data[idx + 2] = sv;
      sImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  aCtx.putImageData(aImg, 0, 0);
  sCtx.putImageData(sImg, 0, 0);

  return {
    normal: normalCanvas,
    roughness: roughCanvas,
    anisotropy: anisoCanvas,
    shade: shadeCanvas,
  };
}

export const VINYL_EDITIONS = {
  classic: {
    id: 'classic',
    nameZh: '经典黑胶',
    title: 'Midnight Velvet',
    artist: 'Quartette',
    catalog: 'AN7-001',
    year: '1964',
    side: 'SIDE A',
    bpmLabel: '72 BPM · F MIN',
    tracks: ['1. Velvet Rain', '2. Blue Lantern', '3. Late Ferry', '4. Quiet Espresso'],
    labelBg: '#1c1816',
    labelInner: '#f1e4cc',
    labelAccent: '#d9a152',
    labelSecondary: '#a97135',
    labelText: '#1c1612',
    labelLightText: '#f4ead8',
    vinylBase: '#0d0d10',
    vinylSheen: '#2a2830',
    transparent: false,
    opacity: 1.0,
    roughness: 0.40,
    metalness: 0.06,
    clearcoat: 0.78,
    clearcoatRoughness: 0.24,
    anisotropy: 0.72,
  },
  amber: {
    id: 'amber',
    nameZh: '琥珀透明彩胶',
    title: 'Amber Rain',
    artist: 'Kyoto Lounge',
    catalog: 'AN7-002',
    year: '1971',
    side: 'SIDE A',
    bpmLabel: '66 BPM · D MIN',
    tracks: ['1. Cedar Smoke', '2. Glass Tram', '3. Warm Window', '4. Dusk Tea'],
    labelBg: '#b84f26',
    labelInner: '#f7ebd4',
    labelAccent: '#e2a34b',
    labelSecondary: '#7e3015',
    labelText: '#2c180f',
    labelLightText: '#fdf4e4',
    vinylBase: '#b95912',
    vinylSheen: '#ffbe63',
    transparent: true,
    opacity: 0.80,
    roughness: 0.34,
    metalness: 0.04,
    clearcoat: 0.84,
    clearcoatRoughness: 0.21,
    anisotropy: 0.68,
  },
  cream: {
    id: 'cream',
    nameZh: '奶油白胶',
    title: 'Sunday Breeze',
    artist: 'Café Trio',
    catalog: 'AN7-003',
    year: '1968',
    side: 'SIDE A',
    bpmLabel: '76 BPM · G MAJ',
    tracks: ['1. Linen Morning', '2. Apricot Jam', '3. Balcony Waltz', '4. Soft Tide'],
    labelBg: '#5e7059',
    labelInner: '#f9f3e6',
    labelAccent: '#d97c46',
    labelSecondary: '#3f4f3c',
    labelText: '#20261e',
    labelLightText: '#faf4e7',
    vinylBase: '#ebe2cf',
    vinylSheen: '#fffaf0',
    transparent: false,
    opacity: 1.0,
    roughness: 0.44,
    metalness: 0.03,
    clearcoat: 0.56,
    clearcoatRoughness: 0.28,
    anisotropy: 0.62,
  },
};

function drawCurvedText(ctx, text, cx, cy, radius, startAngle, stepRad, clockwise = true) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const dir = clockwise ? 1 : -1;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const angle = startAngle + i * stepRad * dir;
    ctx.save();
    ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
    ctx.rotate(angle + (clockwise ? Math.PI / 2 : -Math.PI / 2));
    ctx.fillText(ch, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Vintage mid-century paper record label generator (supports custom local track titles).
 */
export function createRecordLabelTexture(editionId = 'classic', customInfo = null, size = 512) {
  const ed = VINYL_EDITIONS[editionId] || VINYL_EDITIONS.classic;
  const canvas = makeCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.5;
  const rand = createSeededRandom(editionId.charCodeAt(0) * 131 + (customInfo ? 41 : 7));

  // Base outer ring
  ctx.fillStyle = ed.labelBg;
  ctx.fillRect(0, 0, size, size);

  // Mid-century editorial design split for each edition
  if (editionId === 'classic') {
    // Classic warm cream lower arc + obsidian arch top with gold sunburst band
    ctx.fillStyle = ed.labelInner;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = ed.labelBg;
    ctx.beginPath();
    ctx.arc(cx, cy, R, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();

    // Gold decorative mid-band
    ctx.fillStyle = ed.labelAccent;
    ctx.fillRect(0, cy - 16, size, 32);

    ctx.strokeStyle = ed.labelSecondary;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.89, 0, Math.PI * 2);
    ctx.stroke();

    // Geometric jazz sun rays in top half
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.85, Math.PI, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(217,161,82,0.28)';
    ctx.lineWidth = 2;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 16);
      ctx.lineTo(cx + i * 52, cy - R);
      ctx.stroke();
    }
    ctx.restore();
  } else if (editionId === 'amber') {
    // Warm Kyoto terracotta concentric vinyl label
    ctx.fillStyle = ed.labelInner;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = ed.labelBg;
    ctx.lineWidth = 54;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.84, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ed.labelAccent;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.69, 0, Math.PI * 2);
    ctx.stroke();

    // Offset warm amber accent disc
    ctx.fillStyle = 'rgba(226,163,75,0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy - 66, 86, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Cream edition: Sage-olive & burnt-orange geometric mid-century split
    ctx.fillStyle = ed.labelInner;
    ctx.fillRect(0, 0, size, size);

    ctx.fillStyle = ed.labelBg;
    ctx.fillRect(0, 0, size, cy - 8);

    ctx.fillStyle = ed.labelAccent;
    ctx.beginPath();
    ctx.arc(cx - 105, cy - 8, 52, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = ed.labelBg;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.94, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = ed.labelAccent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.85, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle vintage paper fiber grain
  for (let i = 0; i < 1900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const a = rand() * 0.055;
    ctx.fillStyle = rand() > 0.5 ? `rgba(60,40,20,${a})` : `rgba(255,248,232,${a})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Rim curved lettering
  ctx.font = '600 13px "Segoe UI", sans-serif';
  ctx.fillStyle = editionId === 'classic' ? ed.labelAccent : ed.labelLightText;
  drawCurvedText(
    ctx,
    'ATELIER NO. 7  ·  HIGH FIDELITY STEREO  ·  LONG PLAYING',
    cx,
    cy,
    R * 0.915,
    Math.PI * 1.12,
    0.044,
    true,
  );

  // Title & Artist
  const titleText = customInfo ? customInfo.title : ed.title;
  const artistText = customInfo ? (customInfo.subtitle || 'LOCAL PRESSING') : ed.artist;
  const shortTitle = titleText.length > 20 ? titleText.slice(0, 19) + '…' : titleText;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Brand emblem on top half
  ctx.fillStyle = editionId === 'amber' ? ed.labelBg : ed.labelLightText;
  ctx.font = '700 16px "Georgia", serif';
  ctx.fillText('ATELIER', cx, cy - 118);

  ctx.font = '600 11px "Segoe UI", sans-serif';
  ctx.fillStyle = editionId === 'amber' ? ed.labelSecondary : ed.labelAccent;
  ctx.fillText(customInfo ? 'CUSTOM RECORD · LOCAL' : `${ed.catalog}  ·  ${ed.year}`, cx, cy - 95);

  // Main album title
  ctx.font = shortTitle.length > 14 ? '700 24px "Georgia", "Songti SC", serif' : '700 29px "Georgia", "Songti SC", serif';
  ctx.fillStyle = editionId === 'amber' ? ed.labelText : ed.labelLightText;
  ctx.fillText(shortTitle, cx, cy - 58);

  // Side & RPM markers flanking spindle
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.fillStyle = editionId === 'classic' ? '#1c150f' : ed.labelText;
  ctx.fillText(customInfo ? 'USER' : ed.side, cx - 102, cy + 1);
  ctx.fillText('33⅓ RPM', cx + 104, cy + 1);

  // Lower artist & tracklist lines
  ctx.font = '600 19px "Georgia", serif';
  ctx.fillStyle = ed.labelText;
  ctx.fillText(artistText, cx, cy + 62);

  ctx.strokeStyle = 'rgba(40,30,20,0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 95, cy + 82);
  ctx.lineTo(cx + 95, cy + 82);
  ctx.stroke();

  ctx.font = '500 12px "Segoe UI", sans-serif';
  ctx.fillStyle = editionId === 'classic' ? '#4b3b2a' : ed.labelText;
  const lines = customInfo
    ? ['Imported Digital Master', 'Direct-Drive Playback', 'Real-Time RPM Coupling']
    : ed.tracks.slice(0, 3);
  lines.forEach((line, idx) => {
    ctx.fillText(line, cx, cy + 102 + idx * 18);
  });

  // Concentric pressing indentation ring near spindle hole
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.24, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.225, 0, Math.PI * 2);
  ctx.stroke();

  // Dark center hole border
  ctx.fillStyle = '#0d0c0b';
  ctx.beginPath();
  ctx.arc(cx, cy, R * 0.088, 0, Math.PI * 2);
  ctx.fill();

  return canvas;
}

/**
 * Brushed dark anodized aluminum control faceplate with silkscreened vintage legends
 * calibrated to match exact 3D control positions on the plinth strip.
 */
export function createControlPlateTexture(w = 512, h = 1024) {
  const base = createLinearBrushedMetalTextures(w, h, [36, 33, 31], 612);
  const ctx = base.color.getContext('2d');
  const sx = w / 512;
  const sy = h / 1024;
  const s = Math.min(sx, sy);

  // Subtle chamfered brass border line
  ctx.strokeStyle = 'rgba(218, 178, 114, 0.44)';
  ctx.lineWidth = Math.max(1.5, 3 * s);
  ctx.strokeRect(18 * sx, 18 * sy, w - 36 * sx, h - 36 * sy);

  // Corner mounting screw shadows
  const screws = [[36 * sx, 36 * sy], [w - 36 * sx, 36 * sy], [36 * sx, h - 36 * sy], [w - 36 * sx, h - 36 * sy]];
  for (const [cx, cy] of screws) {
    ctx.fillStyle = '#191716';
    ctx.beginPath();
    ctx.arc(cx, cy, 8 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Section 1: POWER / PLAY toggle zone (centered at y = 0.20)
  const yPlay = h * 0.20;
  ctx.fillStyle = '#e8c488';
  ctx.font = `700 ${Math.round(22 * s)}px "Segoe UI", sans-serif`;
  ctx.fillText('POWER / PLAY', w * 0.5, yPlay - 104 * sy);

  ctx.fillStyle = 'rgba(242,232,216,0.82)';
  ctx.font = `600 ${Math.round(17 * s)}px "Segoe UI", sans-serif`;
  ctx.fillText('START', w * 0.5, yPlay - 58 * sy);
  ctx.fillText('STOP', w * 0.5, yPlay + 62 * sy);

  // Section divider
  ctx.strokeStyle = 'rgba(218, 178, 114, 0.24)';
  ctx.lineWidth = Math.max(1, 1.5 * s);
  ctx.beginPath();
  ctx.moveTo(64 * sx, h * 0.34);
  ctx.lineTo(w - 64 * sx, h * 0.34);
  ctx.stroke();

  // Section 2: RPM Speed Selector (centered at y = 0.47)
  const yRpm = h * 0.47;
  ctx.fillStyle = '#e8c488';
  ctx.font = `700 ${Math.round(22 * s)}px "Segoe UI", sans-serif`;
  ctx.fillText('SPEED · RPM', w * 0.5, yRpm - 84 * sy);

  ctx.fillStyle = 'rgba(242,232,216,0.9)';
  ctx.font = `700 ${Math.round(21 * s)}px "Segoe UI", sans-serif`;
  ctx.fillText('33⅓', w * 0.22, yRpm);
  ctx.fillText('45', w * 0.78, yRpm);

  // Section divider
  ctx.strokeStyle = 'rgba(218, 178, 114, 0.24)';
  ctx.beginPath();
  ctx.moveTo(64 * sx, h * 0.60);
  ctx.lineTo(w - 64 * sx, h * 0.60);
  ctx.stroke();

  // Section 3: Rotary Volume Potentiometer calibrated scale arc (centered at y = 0.78)
  const yVol = h * 0.78;
  ctx.fillStyle = '#e8c488';
  ctx.font = `700 ${Math.round(22 * s)}px "Segoe UI", sans-serif`;
  ctx.fillText('VOLUME', w * 0.5, yVol - 146 * sy);

  const arcR = 110 * s;
  const startA = Math.PI * 0.75; // 135 deg (7:30 clock)
  const endA = Math.PI * 2.25;   // 405 deg (4:30 clock)
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = startA + t * (endA - startA);
    const isMajor = i % 2 === 0;
    const r0 = arcR - (isMajor ? 14 : 8) * s;
    const r1 = arcR;
    ctx.strokeStyle = isMajor ? 'rgba(244,226,192,0.88)' : 'rgba(244,226,192,0.42)';
    ctx.lineWidth = (isMajor ? 3 : 1.8) * s;
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + Math.cos(ang) * r0, yVol + Math.sin(ang) * r0);
    ctx.lineTo(w * 0.5 + Math.cos(ang) * r1, yVol + Math.sin(ang) * r1);
    ctx.stroke();

    if (isMajor) {
      const lr = arcR + 25 * s;
      ctx.fillStyle = 'rgba(242,232,216,0.78)';
      ctx.font = `600 ${Math.round(17 * s)}px "Segoe UI", sans-serif`;
      ctx.fillText(String(i), w * 0.5 + Math.cos(ang) * lr, yVol + Math.sin(ang) * lr);
    }
  }

  ctx.fillStyle = 'rgba(232,216,194,0.62)';
  ctx.font = `600 ${Math.round(14 * s)}px "Segoe UI", sans-serif`;
  ctx.fillText('MIN', w * 0.25, yVol + 126 * sy);
  ctx.fillText('MAX', w * 0.75, yVol + 126 * sy);

  return base;
}

/**
 * Etched antique brass front nameplate badge.
 */
export function createNameplateTexture(w = 640, h = 140) {
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#c79b52');
  g.addColorStop(0.35, '#e8c67e');
  g.addColorStop(0.65, '#b68940');
  g.addColorStop(1, '#dfc076');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(42,28,12,0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = '#26180a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 42px "Georgia", serif';
  ctx.fillText('ATELIER NO. 7', w / 2, h * 0.44);

  ctx.font = '600 17px "Segoe UI", sans-serif';
  ctx.fillText('DIRECT DRIVE  ·  STEREO TURNTABLE  ·  EST. 1964', w / 2, h * 0.76);

  return canvas;
}

/**
 * Warm studio environment softbox texture for PMREM metallic & vinyl reflections.
 */
export function createStudioEnvCanvas(w = 512, h = 256) {
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');

  // Warm dark ambient base
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#3a2d22');
  bg.addColorStop(0.42, '#221a14');
  bg.addColorStop(1.0, '#0c0907');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft warm tungsten key softbox (left-front)
  const key = ctx.createRadialGradient(w * 0.28, h * 0.26, 8, w * 0.28, h * 0.26, w * 0.22);
  key.addColorStop(0, 'rgba(255, 224, 174, 1.0)');
  key.addColorStop(0.45, 'rgba(244, 188, 118, 0.45)');
  key.addColorStop(1, 'rgba(244, 188, 118, 0.0)');
  ctx.fillStyle = key;
  ctx.fillRect(0, 0, w, h);

  // Overhead warm-cream strip light (makes gorgeous butterfly reflection across vinyl!)
  const strip = ctx.createLinearGradient(w * 0.2, h * 0.06, w * 0.8, h * 0.16);
  strip.addColorStop(0, 'rgba(255,244,224,0.0)');
  strip.addColorStop(0.28, 'rgba(255,240,214,0.92)');
  strip.addColorStop(0.5, 'rgba(255,248,236,1.0)');
  strip.addColorStop(0.72, 'rgba(255,232,198,0.85)');
  strip.addColorStop(1, 'rgba(255,244,224,0.0)');
  ctx.fillStyle = strip;
  ctx.fillRect(w * 0.14, h * 0.05, w * 0.72, h * 0.12);

  // Subtle cool-slate rim fill on right side for metallic chrome separation
  const fill = ctx.createRadialGradient(w * 0.8, h * 0.34, 6, w * 0.8, h * 0.34, w * 0.18);
  fill.addColorStop(0, 'rgba(182, 202, 224, 0.78)');
  fill.addColorStop(0.5, 'rgba(130, 152, 178, 0.25)');
  fill.addColorStop(1, 'rgba(130, 152, 178, 0.0)');
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, w, h);

  // Opposite secondary warm lamp bounce so butterfly reflection forms balanced dual wings!
  const bounce = ctx.createRadialGradient(w * 0.74, h * 0.22, 6, w * 0.74, h * 0.22, w * 0.14);
  bounce.addColorStop(0, 'rgba(255, 214, 152, 0.72)');
  bounce.addColorStop(1, 'rgba(255, 214, 152, 0.0)');
  ctx.fillStyle = bounce;
  ctx.fillRect(0, 0, w, h);

  return canvas;
}
