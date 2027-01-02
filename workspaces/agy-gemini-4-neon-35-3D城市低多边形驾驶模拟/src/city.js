import * as THREE from 'three';
import {
  CITY_CONFIG,
  PALETTE,
  createRng,
  getBlockCenter,
  getRoadCoord,
  lerp,
  clamp,
} from './config.js';

const _CITY_SIGN_SPECS = [
  { word: 'CAFE', color: '#ffb703', bg: '#1b1420' },
  { word: 'ARCADE', color: '#ff4ecd', bg: '#180f28' },
  { word: 'DRIFT', color: '#00d2ff', bg: '#0c1a2a' },
  { word: 'SYNTH', color: '#7c5cff', bg: '#14102b' },
  { word: 'RAMEN', color: '#ff5a5f', bg: '#221016' },
  { word: 'CLUB', color: '#2ec4b6', bg: '#0d2022' },
  { word: 'TECH', color: '#38d9a9', bg: '#0e1f1c' },
  { word: 'LOUNGE', color: '#ff7b39', bg: '#211412' },
];

// Non-overlapping lot subdivision templates inside [-13.8, +13.8] x [-13.8, +13.8]
// Strictly inside innerHalf = BLOCK_SIZE/2 - SIDEWALK_WIDTH - 0.6 = 14.2m
const _CITY_BLOCK_TEMPLATES = [
  {
    // 0: Twin Downtown Towers + 2 Pocket Courtyards
    lots: [
      { minX: -13.6, maxX: -0.8, minZ: -13.4, maxZ: 4.2, role: 'hero' },
      { minX: 1.4, maxX: 13.6, minZ: -4.0, maxZ: 13.4, role: 'hero' },
    ],
    courtyards: [
      { x: -7.4, z: 9.4 },
      { x: 7.4, z: -9.2 },
    ],
  },
  {
    // 1: Hero Tower + East Mid + South Wing + Corner Courtyard
    lots: [
      { minX: -13.8, maxX: 1.2, minZ: -13.8, maxZ: 1.6, role: 'hero' },
      { minX: 3.4, maxX: 13.8, minZ: -13.4, maxZ: 2.6, role: 'mid' },
      { minX: -12.6, maxX: 6.4, minZ: 4.0, maxZ: 13.8, role: 'retail' },
    ],
    courtyards: [{ x: 10.4, z: 9.2 }],
  },
  {
    // 2: L-Plaza Trio + Open SE Courtyard
    lots: [
      { minX: -13.8, maxX: -1.2, minZ: -13.8, maxZ: -1.2, role: 'hero' },
      { minX: 1.4, maxX: 13.8, minZ: -13.8, maxZ: 0.4, role: 'mid' },
      { minX: -13.8, maxX: 1.8, minZ: 1.8, maxZ: 13.8, role: 'retail' },
    ],
    courtyards: [
      { x: 6.8, z: 6.8 },
      { x: 10.6, z: 10.2 },
    ],
  },
  {
    // 3: Classic 2x2 Quadrant Block
    lots: [
      { minX: -13.8, maxX: -1.2, minZ: -13.8, maxZ: -1.4, role: 'hero' },
      { minX: 1.2, maxX: 13.8, minZ: -13.8, maxZ: -1.0, role: 'mid' },
      { minX: -13.8, maxX: -1.0, minZ: 1.2, maxZ: 13.8, role: 'retail' },
      { minX: 1.4, maxX: 13.8, minZ: 1.4, maxZ: 13.8, role: 'retail' },
    ],
    courtyards: [],
  },
  {
    // 4: Offset Mixed-Use Quartet
    lots: [
      { minX: -13.8, maxX: 2.0, minZ: -13.8, maxZ: -1.6, role: 'hero' },
      { minX: 4.2, maxX: 13.8, minZ: -13.8, maxZ: -1.8, role: 'retail' },
      { minX: -13.8, maxX: -3.6, minZ: 1.4, maxZ: 13.8, role: 'retail' },
      { minX: -1.4, maxX: 13.8, minZ: 1.0, maxZ: 13.8, role: 'mid' },
    ],
    courtyards: [],
  },
  {
    // 5: Grand Avenue Pair + Anchor + SE Pocket Grove
    lots: [
      { minX: -13.8, maxX: 1.8, minZ: -13.8, maxZ: -2.0, role: 'hero' },
      { minX: 3.8, maxX: 13.8, minZ: -13.8, maxZ: 6.0, role: 'mid' },
      { minX: -13.8, maxX: 1.6, minZ: 0.8, maxZ: 13.8, role: 'retail' },
    ],
    courtyards: [{ x: 9.0, z: 10.2 }],
  },
];

function _cityHexToCss(hexNum) {
  return '#' + (hexNum >>> 0).toString(16).padStart(6, '0');
}

function _cityMergeGeometries(geos) {
  if (!geos || geos.length === 0) return null;
  let totalVerts = 0;
  let totalIndices = 0;

  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    const pos = g.getAttribute('position');
    if (!pos) continue;
    totalVerts += pos.count;
    totalIndices += g.index ? g.index.count : pos.count;
  }

  if (totalVerts === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (let i = 0; i < geos.length; i++) {
    const g = geos[i];
    const pos = g.getAttribute('position');
    if (!pos) continue;
    const norm = g.getAttribute('normal');
    const uv = g.getAttribute('uv');
    const count = pos.count;

    positions.set(pos.array, vOffset * 3);
    if (norm) {
      normals.set(norm.array, vOffset * 3);
    }
    if (uv) {
      uvs.set(uv.array, vOffset * 2);
    }

    if (g.index) {
      const idxArr = g.index.array;
      for (let j = 0; j < idxArr.length; j++) {
        indices[iOffset + j] = idxArr[j] + vOffset;
      }
      iOffset += idxArr.length;
    } else {
      for (let j = 0; j < count; j++) {
        indices[iOffset + j] = vOffset + j;
      }
      iOffset += count;
    }

    vOffset += count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * 4 vertical exterior walls of a building volume with exact whole-bay / whole-floor UV snapping
 * so windows stay crisp and never get cut mid-pane at corners or rooflines.
 */
function _cityCreateWallGeo(w, h, d, cx, baseY, cz) {
  const hw = w * 0.5;
  const hd = d * 0.5;
  const y0 = baseY;
  const y1 = baseY + h;

  const colsX = Math.max(2, Math.round(w / 2.75));
  const colsZ = Math.max(2, Math.round(d / 2.75));
  const floors = Math.max(2, Math.round(h / 3.1));

  // Facade texture has 4 columns horizontally and 8 floors vertically
  const uX = colsX / 4;
  const uZ = colsZ / 4;
  const vY = floors / 8;

  const x0 = cx - hw;
  const x1 = cx + hw;
  const z0 = cz - hd;
  const z1 = cz + hd;

  const positions = new Float32Array([
    // +Z (South face)
    x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1,
    // -Z (North face)
    x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0,
    // +X (East face)
    x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1,
    // -X (West face)
    x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0,
  ]);

  const normals = new Float32Array([
    0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1,
    0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1,
    1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0,
    -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0,
  ]);

  const uvs = new Float32Array([
    0, 0, uX, 0, uX, vY, 0, vY,
    0, 0, uX, 0, uX, vY, 0, vY,
    0, 0, uZ, 0, uZ, vY, 0, vY,
    0, 0, uZ, 0, uZ, vY, 0, vY,
  ]);

  const indices = new Uint16Array([
    0, 1, 2, 0, 2, 3,
    4, 5, 6, 4, 6, 7,
    8, 9, 10, 8, 10, 11,
    12, 13, 14, 12, 14, 15,
  ]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

function _cityCreateTranslatedBox(w, h, d, cx, cy, cz) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(cx, cy, cz);
  return g;
}

function _cityCreateSlopedAwningGeo(width, depth, drop, rotY, px, py, pz) {
  const hw = width * 0.5;
  // Wedge canopy extending from z=0 (wall) to z=+depth (outward), sloping down by drop
  const topLen = Math.hypot(depth, drop);
  const ny = depth / topLen;
  const nz = drop / topLen;

  const positions = new Float32Array([
    // Sloped top surface
    -hw, 0, 0,  hw, 0, 0,  hw, -drop, depth,  -hw, -drop, depth,
    // Front valance lip
    -hw, -drop, depth,  hw, -drop, depth,  hw, -drop - 0.22, depth,  -hw, -drop - 0.22, depth,
    // Underside
    -hw, -drop, depth,  hw, -drop, depth,  hw, 0, 0,  -hw, 0, 0,
  ]);

  const normals = new Float32Array([
    0, ny, nz,  0, ny, nz,  0, ny, nz,  0, ny, nz,
    0, 0, 1,  0, 0, 1,  0, 0, 1,  0, 0, 1,
    0, -ny, -nz,  0, -ny, -nz,  0, -ny, -nz,  0, -ny, -nz,
  ]);

  const uRep = Math.max(2, Math.round(width / 1.1));
  const uvs = new Float32Array([
    0, 1,  uRep, 1,  uRep, 0,  0, 0,
    0, 1,  uRep, 1,  uRep, 0,  0, 0,
    0, 0,  uRep, 0,  uRep, 1,  0, 1,
  ]);

  const indices = new Uint16Array([
    0, 2, 1, 0, 3, 2,
    4, 6, 5, 4, 7, 6,
    8, 10, 9, 8, 11, 10,
  ]);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  if (rotY !== 0) g.rotateY(rotY);
  g.translate(px, py, pz);
  return g;
}

function _cityCreateAsphaltTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2d333f';
  ctx.fillRect(0, 0, size, size);

  const rng = createRng(CITY_CONFIG.SEED + 101);
  // Subtle multi-scale aggregate speckle for crisp low-poly asphalt texture
  for (let i = 0; i < 3600; i++) {
    const x = Math.floor(rng() * size);
    const y = Math.floor(rng() * size);
    const bright = rng() > 0.5;
    const v = bright ? 54 + Math.floor(rng() * 18) : 34 + Math.floor(rng() * 12);
    ctx.fillStyle = `rgb(${v},${v + 4},${v + 12})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates 8 distinct procedural facade window textures (albedo map + matching emissiveMap).
 * Layout: 4 window columns (64px each) x 8 floors (64px each) on a 256x512 canvas.
 */
function _cityCreateFacadeTextureSet(styleIndex, rng) {
  const W = 256;
  const H = 512;
  const cols = 4;
  const rows = 8;
  const cellW = W / cols;
  const cellH = H / rows;

  const mapCanvas = document.createElement('canvas');
  mapCanvas.width = W;
  mapCanvas.height = H;
  const mctx = mapCanvas.getContext('2d');

  const emCanvas = document.createElement('canvas');
  emCanvas.width = W;
  emCanvas.height = H;
  const ectx = emCanvas.getContext('2d');

  // Neutral near-white plaster/concrete base so material.color cleanly tints wall palettes
  mctx.fillStyle = styleIndex === 0 || styleIndex === 2 ? '#e3eaf2' : '#f2f4f8';
  mctx.fillRect(0, 0, W, H);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, W, H);

  // Subtle architectural spandrel bands & vertical pilaster shading
  for (let r = 0; r < rows; r++) {
    const y = r * cellH;
    mctx.fillStyle = 'rgba(130, 148, 172, 0.16)';
    mctx.fillRect(0, y, W, 6);
    mctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    mctx.fillRect(0, y + 6, W, 3);
  }

  // Per-style window geometry and color palette affinities
  const styleConfigs = [
    // 0: Downtown glass curtain wall (ribbon windows, cyan + amber office glow)
    { padX: 4, padTop: 12, padBot: 12, litProb: 0.72, colors: [3, 4, 0, 2, 3], glass: '#4c7ea8', ribbon: true },
    // 1: Modern high-rise paired vertical windows (warm gold + tungsten + cyan)
    { padX: 10, padTop: 10, padBot: 10, litProb: 0.68, colors: [0, 1, 2, 3, 0], glass: '#5889b2', split: true },
    // 2: Cyber corporate tower (sleek wide panoramas, aqua/cyan + neon pink studios)
    { padX: 5, padTop: 14, padBot: 10, litProb: 0.76, colors: [3, 4, 4, 5, 0], glass: '#3f6e99', ribbon: true },
    // 3: Contemporary apartments (balcony sill + warm homey golden rooms)
    { padX: 8, padTop: 12, padBot: 16, litProb: 0.66, colors: [0, 1, 2, 0, 1], glass: '#5f91b8', balcony: true },
    // 4: Art-deco vertical bays (tall slender panes, warm tungsten + gold)
    { padX: 13, padTop: 8, padBot: 10, litProb: 0.64, colors: [1, 2, 0, 2, 3], glass: '#507ea3', mullion: true },
    // 5: Creative studio lofts (large grid panes, eclectic warm + cyan + neon pink)
    { padX: 7, padTop: 10, padBot: 12, litProb: 0.70, colors: [0, 5, 3, 4, 1], glass: '#5b8fb5', grid: true },
    // 6: Tech campus slab (horizontal strips, crisp cool cyan + soft white)
    { padX: 6, padTop: 16, padBot: 14, litProb: 0.74, colors: [3, 2, 4, 3, 0], glass: '#4b82ad', ribbon: true },
    // 7: Boutique retail & residences (warm cozy upper + bright storefront lower)
    { padX: 9, padTop: 12, padBot: 12, litProb: 0.72, colors: [0, 1, 2, 5, 4], glass: '#6096bd', retailBottom: true },
  ];

  const cfg = styleConfigs[styleIndex % styleConfigs.length];

  for (let r = 0; r < rows; r++) {
    const isBottomRow = r === rows - 1;
    // Slight floor-by-floor occupancy grouping for realism
    const floorLitBias = rng() < 0.25 ? 0.16 : rng() < 0.2 ? -0.15 : 0;

    for (let c = 0; c < cols; c++) {
      const x = c * cellW;
      const y = r * cellH;

      let wx = x + cfg.padX;
      let wy = y + cfg.padTop;
      let ww = cellW - cfg.padX * 2;
      let wh = cellH - cfg.padTop - cfg.padBot;

      if (cfg.retailBottom && isBottomRow) {
        wx = x + 4;
        wy = y + 8;
        ww = cellW - 8;
        wh = cellH - 12;
      }

      // Window recessed dark frame
      mctx.fillStyle = '#334155';
      mctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

      // Daytime sky-reflective glass gradient
      const grad = mctx.createLinearGradient(wx, wy, wx + ww, wy + wh);
      grad.addColorStop(0, '#85b8de');
      grad.addColorStop(0.45, cfg.glass);
      grad.addColorStop(1, '#3b6285');
      mctx.fillStyle = grad;
      mctx.fillRect(wx, wy, ww, wh);

      // Crisp diagonal sky reflection highlight
      mctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      mctx.beginPath();
      mctx.moveTo(wx, wy);
      mctx.lineTo(wx + ww * 0.55, wy);
      mctx.lineTo(wx, wy + wh * 0.6);
      mctx.closePath();
      mctx.fill();

      // Decide if window is lit at night
      const litChance = clamp(cfg.litProb + floorLitBias + (isBottomRow ? 0.18 : 0), 0.2, 0.95);
      const isLit = rng() < litChance;

      if (isLit) {
        const colIdx = cfg.colors[Math.floor(rng() * cfg.colors.length)];
        const winColor = PALETTE.windowColors[colIdx];
        const intensity = 0.68 + rng() * 0.32;

        // Subtle warm hint even in daytime map
        mctx.save();
        mctx.globalAlpha = 0.24;
        mctx.fillStyle = winColor;
        mctx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
        mctx.restore();

        // Rich emissive window glow with subtle interior vertical shade/blinds
        const emGrad = ectx.createLinearGradient(wx, wy, wx, wy + wh);
        emGrad.addColorStop(0, winColor);
        emGrad.addColorStop(1, winColor);
        ectx.save();
        ectx.globalAlpha = intensity;
        ectx.fillStyle = emGrad;
        ectx.fillRect(wx, wy, ww, wh);

        // Occasional upper Venetian blind shadow for interior depth
        if (rng() < 0.34) {
          const blindH = Math.floor(wh * (0.2 + rng() * 0.25));
          ectx.fillStyle = 'rgba(12, 16, 28, 0.55)';
          ectx.fillRect(wx, wy, ww, blindH);
        }
        ectx.restore();
      } else {
        // Subtle moonlit dark glass sheen
        ectx.fillStyle = '#09111f';
        ectx.fillRect(wx, wy, ww, wh);
      }

      // Architectural mullions / window dividers
      if (cfg.split) {
        const midX = Math.floor(wx + ww * 0.5) - 1;
        mctx.fillStyle = '#334155';
        mctx.fillRect(midX, wy, 3, wh);
        ectx.fillStyle = '#000000';
        ectx.fillRect(midX, wy, 3, wh);
      }
      if (cfg.grid) {
        const midX = Math.floor(wx + ww * 0.5) - 1;
        const midY = Math.floor(wy + wh * 0.5) - 1;
        mctx.fillStyle = '#334155';
        mctx.fillRect(midX, wy, 2, wh);
        mctx.fillRect(wx, midY, ww, 2);
        ectx.fillStyle = '#000000';
        ectx.fillRect(midX, wy, 2, wh);
        ectx.fillRect(wx, midY, ww, 2);
      }
      if (cfg.balcony) {
        mctx.fillStyle = '#cbd5e1';
        mctx.fillRect(wx - 3, wy + wh + 2, ww + 6, 5);
      }
    }
  }

  const map = new THREE.CanvasTexture(mapCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.anisotropy = 4;

  return { map, emissiveMap };
}

function _cityCreateNeonSignTexture(word, neonColor, bgColor) {
  const W = 256;
  const H = 96;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  // Dark signboard backing
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, W, H);

  // Subtle horizontal scanline glow texture
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < H; y += 6) {
    ctx.fillRect(0, y, W, 2);
  }

  // Glowing outer neon border
  ctx.save();
  ctx.strokeStyle = neonColor;
  ctx.lineWidth = 5;
  ctx.shadowColor = neonColor;
  ctx.shadowBlur = 16;
  ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.restore();

  // Crisp glowing neon typography
  ctx.save();
  ctx.font = '900 42px "Segoe UI", "Arial Black", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = neonColor;
  ctx.shadowBlur = 20;
  ctx.fillStyle = neonColor;
  ctx.fillText(word, W * 0.5, H * 0.53);
  ctx.shadowBlur = 6;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(word, W * 0.5, H * 0.53);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function _cityCreateAwningTexture(stripeHex) {
  const W = 128;
  const H = 64;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#fff9f2';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = stripeHex;
  ctx.fillRect(0, 0, W * 0.5, H);

  // Subtle fabric stitch line along valance edge
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(0, H - 8, W, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function _cityCreateHelipadTexture() {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3c4554';
  ctx.fillRect(0, 0, S, S);

  // Outer safety ring
  ctx.strokeStyle = '#ffcb3d';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(S * 0.5, S * 0.5, S * 0.41, 0, Math.PI * 2);
  ctx.stroke();

  // Crisp white H
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(S * 0.30, S * 0.24, S * 0.11, S * 0.52);
  ctx.fillRect(S * 0.59, S * 0.24, S * 0.11, S * 0.52);
  ctx.fillRect(S * 0.30, S * 0.44, S * 0.40, S * 0.12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function _cityCreateGlowDiscTexture(innerColor, midColor) {
  const S = 128;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');

  const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 2, S * 0.5, S * 0.5, S * 0.5);
  g.addColorStop(0.0, innerColor);
  g.addColorStop(0.4, midColor);
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function _cityCreateLeafyCanopyGeo() {
  const parts = [];
  const main = new THREE.IcosahedronGeometry(1.42, 0);
  main.scale(1.05, 0.92, 1.05);
  main.translate(0, 3.05, 0);
  parts.push(main);

  const puffA = new THREE.IcosahedronGeometry(0.92, 0);
  puffA.translate(0.75, 2.75, 0.42);
  parts.push(puffA);

  const puffB = new THREE.IcosahedronGeometry(0.86, 0);
  puffB.translate(-0.68, 2.85, -0.45);
  parts.push(puffB);

  return _cityMergeGeometries(parts);
}

function _cityCreatePineCanopyGeo() {
  const parts = [];
  const c1 = new THREE.ConeGeometry(1.45, 2.2, 7);
  c1.translate(0, 2.25, 0);
  parts.push(c1);

  const c2 = new THREE.ConeGeometry(1.12, 1.95, 7);
  c2.translate(0, 3.45, 0);
  parts.push(c2);

  const c3 = new THREE.ConeGeometry(0.74, 1.55, 7);
  c3.translate(0, 4.5, 0);
  parts.push(c3);

  return _cityMergeGeometries(parts);
}

function _cityCreateLamppostArmGeo() {
  const parts = [];
  // Sleek base collar
  const base = new THREE.CylinderGeometry(0.2, 0.28, 0.55, 6);
  base.translate(0, 0.275, 0);
  parts.push(base);

  // Main slender pole
  const pole = new THREE.CylinderGeometry(0.085, 0.13, 5.9, 6);
  pole.translate(0, 3.2, 0);
  parts.push(pole);

  // Angled modern arm reaching toward +Z (length ~1.65m)
  const arm = new THREE.BoxGeometry(0.11, 0.11, 1.75);
  arm.rotateX(-0.18);
  arm.translate(0, 6.18, 0.82);
  parts.push(arm);

  // Sleek luminaire cap housing at end of arm
  const head = new THREE.BoxGeometry(0.46, 0.14, 0.68);
  head.translate(0, 6.32, 1.62);
  parts.push(head);

  return _cityMergeGeometries(parts);
}

function _cityCreateBenchGeo() {
  const woodParts = [];
  const metalParts = [];

  // Seat slats
  woodParts.push(_cityCreateTranslatedBox(2.1, 0.09, 0.24, 0, 0.5, 0.14));
  woodParts.push(_cityCreateTranslatedBox(2.1, 0.09, 0.24, 0, 0.5, -0.14));
  // Backrest slats
  const b1 = new THREE.BoxGeometry(2.1, 0.22, 0.08);
  b1.rotateX(-0.18);
  b1.translate(0, 0.84, -0.3);
  woodParts.push(b1);
  const b2 = new THREE.BoxGeometry(2.1, 0.18, 0.08);
  b2.rotateX(-0.18);
  b2.translate(0, 1.07, -0.34);
  woodParts.push(b2);

  // Cast-iron legs & armrests
  for (const sx of [-0.88, 0.88]) {
    metalParts.push(_cityCreateTranslatedBox(0.09, 0.5, 0.56, sx, 0.25, 0));
    metalParts.push(_cityCreateTranslatedBox(0.08, 0.64, 0.09, sx, 0.82, -0.28));
    metalParts.push(_cityCreateTranslatedBox(0.08, 0.07, 0.52, sx, 0.7, 0));
  }

  return {
    wood: _cityMergeGeometries(woodParts),
    metal: _cityMergeGeometries(metalParts),
  };
}

/**
 * Builds the complete procedural 7x7 PolyDrive City with roads, markings,
 * 48 architectural blocks, Central Park + animated fountain, lampposts, trees,
 * exact AABB colliders, minimap metadata, and day/night lighting control.
 */
export function createCity(scene) {
  const rng = createRng(CITY_CONFIG.SEED);
  const group = new THREE.Group();
  group.name = 'PolyDriveCity';

  const GRID = CITY_CONFIG.GRID_SIZE;
  const BLOCK_SIZE = CITY_CONFIG.BLOCK_SIZE;
  const SIDEWALK_W = CITY_CONFIG.SIDEWALK_WIDTH;
  const SIDEWALK_H = CITY_CONFIG.SIDEWALK_HEIGHT;
  const ROAD_W = CITY_CONFIG.ROAD_WIDTH;
  const PITCH = CITY_CONFIG.CELL_PITCH;
  const HALF_CITY = CITY_CONFIG.HALF_CITY;
  const CITY_SIZE = HALF_CITY * 2;
  const INNER_HALF = BLOCK_SIZE * 0.5 - SIDEWALK_W - 0.6; // 14.2m strictly enforced

  const colliders = [];
  const roadCoords = [];
  for (let i = 0; i <= GRID; i++) {
    roadCoords.push(getRoadCoord(i));
  }

  const minimapBlocks = [];

  // Counters for stats contract
  const blockCount = GRID * GRID;
  let buildingCount = 0;
  let shopCount = 0;
  let lampCount = 0;
  let treeCount = 0;
  let crosswalkCount = 0;
  let dashedLineCount = 0;
  const fountainDropletCount = 48;

  // Dynamic materials / state for setNightFactor & update
  let nightFactor = 0;
  let internalElapsed = 0;
  const windowMaterials = [];
  const neonSignEntries = []; // { mat, phase }
  const cyberStripEntries = []; // { mat, phase }
  const beaconEntries = []; // { mat, phase }

  // =========================================================================
  // 1. GROUND BASE, ASPHALT ROAD NETWORK & OUTER PERIMETER CURB
  // =========================================================================
  const outerGroundMat = new THREE.MeshStandardMaterial({
    color: 0x5c9b64,
    roughness: 0.95,
    metalness: 0.0,
    flatShading: true,
  });
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(920, 920), outerGroundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -0.08;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  const asphaltTex = _cityCreateAsphaltTexture();
  const asphaltMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.88,
    metalness: 0.05,
  });
  const asphaltMesh = new THREE.Mesh(new THREE.PlaneGeometry(CITY_SIZE, CITY_SIZE), asphaltMat);
  asphaltMesh.rotation.x = -Math.PI / 2;
  asphaltMesh.position.y = 0;
  asphaltMesh.receiveShadow = true;
  group.add(asphaltMesh);

  // Perimeter outer sidewalk border right outside +/- HALF_CITY so outer roads feel finished
  const borderGeos = [];
  const borderW = 6.0;
  const borderSpan = CITY_SIZE + borderW * 2;
  borderGeos.push(_cityCreateTranslatedBox(borderSpan, 0.24, borderW, 0, 0.12, -HALF_CITY - borderW * 0.5));
  borderGeos.push(_cityCreateTranslatedBox(borderSpan, 0.24, borderW, 0, 0.12, HALF_CITY + borderW * 0.5));
  borderGeos.push(_cityCreateTranslatedBox(borderW, 0.24, CITY_SIZE, -HALF_CITY - borderW * 0.5, 0.12, 0));
  borderGeos.push(_cityCreateTranslatedBox(borderW, 0.24, CITY_SIZE, HALF_CITY + borderW * 0.5, 0.12, 0));
  const perimeterCurbMesh = new THREE.Mesh(
    _cityMergeGeometries(borderGeos),
    new THREE.MeshStandardMaterial({ color: 0xbfc8d4, roughness: 0.88, flatShading: true })
  );
  perimeterCurbMesh.receiveShadow = true;
  group.add(perimeterCurbMesh);

  // =========================================================================
  // 2. ROAD MARKINGS (InstancedMesh at y = 0.018 to prevent z-fighting)
  // =========================================================================
  const markingY = 0.018;
  const unitQuad = new THREE.PlaneGeometry(1, 1);
  unitQuad.rotateX(-Math.PI / 2);

  const whiteMarkMat = new THREE.MeshStandardMaterial({
    color: 0xf4f7fb,
    roughness: 0.72,
    metalness: 0.02,
  });
  const subtleEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xd0d8e4,
    roughness: 0.78,
    metalness: 0.02,
  });

  const dashMatrices = [];
  const crosswalkStripeMatrices = [];
  const stopBarMatrices = [];
  const edgeLineMatrices = [];

  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();

  const pushMarking = (arr, x, z, sx, sz) => {
    tmpPos.set(x, markingY, z);
    tmpQuat.identity();
    tmpScale.set(sx, 1, sz);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    arr.push(tmpMat.clone());
  };

  const stripeOffsets = [-5.1, -3.4, -1.7, 0, 1.7, 3.4, 5.1];
  const dashOffsets = [-10.8, -5.4, 0, 5.4, 10.8];

  for (let r = 0; r <= GRID; r++) {
    const rCoord = roadCoords[r];

    for (let s = 0; s < GRID; s++) {
      const segMid = -HALF_CITY + ROAD_W + BLOCK_SIZE * 0.5 + s * PITCH;
      const segStart = segMid - BLOCK_SIZE * 0.5;
      const segEnd = segMid + BLOCK_SIZE * 0.5;

      // --- N-S Road Segment (along Z at x = rCoord) ---
      for (let d = 0; d < dashOffsets.length; d++) {
        pushMarking(dashMatrices, rCoord, segMid + dashOffsets[d], 0.24, 3.15);
        dashedLineCount++;
      }
      // Zebra crosswalks at both ends of segment
      const cwStartZ = segStart + 1.85;
      const cwEndZ = segEnd - 1.85;
      for (let k = 0; k < stripeOffsets.length; k++) {
        pushMarking(crosswalkStripeMatrices, rCoord + stripeOffsets[k], cwStartZ, 0.62, 2.55);
        pushMarking(crosswalkStripeMatrices, rCoord + stripeOffsets[k], cwEndZ, 0.62, 2.55);
      }
      crosswalkCount += 2;
      // Stop bars on incoming right-hand lanes
      pushMarking(stopBarMatrices, rCoord - 3.25, segStart + 3.65, 5.1, 0.42);
      pushMarking(stopBarMatrices, rCoord + 3.25, segEnd - 3.65, 5.1, 0.42);
      // Subtle road edge lines
      pushMarking(edgeLineMatrices, rCoord - 6.32, segMid, 0.16, 28.0);
      pushMarking(edgeLineMatrices, rCoord + 6.32, segMid, 0.16, 28.0);

      // --- E-W Road Segment (along X at z = rCoord) ---
      for (let d = 0; d < dashOffsets.length; d++) {
        pushMarking(dashMatrices, segMid + dashOffsets[d], rCoord, 3.15, 0.24);
        dashedLineCount++;
      }
      const cwStartX = segStart + 1.85;
      const cwEndX = segEnd - 1.85;
      for (let k = 0; k < stripeOffsets.length; k++) {
        pushMarking(crosswalkStripeMatrices, cwStartX, rCoord + stripeOffsets[k], 2.55, 0.62);
        pushMarking(crosswalkStripeMatrices, cwEndX, rCoord + stripeOffsets[k], 2.55, 0.62);
      }
      crosswalkCount += 2;
      // Stop bars on incoming right-hand lanes
      pushMarking(stopBarMatrices, segStart + 3.65, rCoord + 3.25, 0.42, 5.1);
      pushMarking(stopBarMatrices, segEnd - 3.65, rCoord - 3.25, 0.42, 5.1);
      // Subtle road edge lines
      pushMarking(edgeLineMatrices, segMid, rCoord - 6.32, 28.0, 0.16);
      pushMarking(edgeLineMatrices, segMid, rCoord + 6.32, 28.0, 0.16);
    }
  }

  const buildInstancedMarkings = (matrices, mat) => {
    const im = new THREE.InstancedMesh(unitQuad, mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      im.setMatrixAt(i, matrices[i]);
    }
    im.instanceMatrix.needsUpdate = true;
    im.receiveShadow = true;
    im.castShadow = false;
    group.add(im);
    return im;
  };

  buildInstancedMarkings(dashMatrices, whiteMarkMat);
  buildInstancedMarkings(crosswalkStripeMatrices, whiteMarkMat);
  buildInstancedMarkings(stopBarMatrices, whiteMarkMat);
  buildInstancedMarkings(edgeLineMatrices, subtleEdgeMat);

  // =========================================================================
  // 3. SHARED PROCEDURAL BUILDING MATERIALS (Low Draw Calls)
  // =========================================================================
  const facadeTextureSets = [];
  for (let i = 0; i < 8; i++) {
    facadeTextureSets.push(_cityCreateFacadeTextureSet(i, rng));
  }

  // 16 distinct wall materials pairing the 8 facade styles with PALETTE.buildings tints
  const wallBuckets = [];
  for (let i = 0; i < 16; i++) {
    const texSet = facadeTextureSets[i % 8];
    const tintHex = PALETTE.buildings[i % PALETTE.buildings.length];
    const mat = new THREE.MeshStandardMaterial({
      color: tintHex,
      map: texSet.map,
      emissive: 0xffffff,
      emissiveMap: texSet.emissiveMap,
      emissiveIntensity: 0.08,
      roughness: i % 3 === 0 ? 0.42 : 0.68,
      metalness: i % 3 === 0 ? 0.22 : 0.06,
    });
    windowMaterials.push(mat);
    wallBuckets.push({ mat, tintHex, geos: [] });
  }

  // Roof, parapet, penthouse & metallic detail geometry buckets
  const roofDeckMat = new THREE.MeshStandardMaterial({ color: 0x707b8a, roughness: 0.86, flatShading: true });
  const parapetMat = new THREE.MeshStandardMaterial({ color: 0xd6dde8, roughness: 0.78, flatShading: true });
  const mechMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b5, roughness: 0.65, metalness: 0.25, flatShading: true });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x333c4a, roughness: 0.55, metalness: 0.45, flatShading: true });

  const roofDeckGeos = [];
  const parapetGeos = [];
  const mechGeos = [];
  const darkMetalGeos = [];

  // Glowing rooftop cyber accent strip buckets (one per accent color)
  const cyberStripBuckets = PALETTE.accents.map((accentHex, idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.1,
      roughness: 0.35,
      metalness: 0.1,
    });
    cyberStripEntries.push({ mat, phase: idx * 0.85 });
    return { mat, geos: [] };
  });

  // Striped awning buckets (6 vibrant boutique awning styles)
  const awningColors = ['#ff5a5f', '#2ec4b6', '#ffb703', '#7c5cff', '#38d9a9', '#ff7b39'];
  const awningBuckets = awningColors.map((hex) => ({
    mat: new THREE.MeshStandardMaterial({
      map: _cityCreateAwningTexture(hex),
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.FrontSide,
    }),
    geos: [],
  }));

  // Neon shop sign buckets (one per word in _CITY_SIGN_SPECS)
  const neonSignBuckets = _CITY_SIGN_SPECS.map((spec, idx) => {
    const tex = _cityCreateNeonSignTexture(spec.word, spec.color, spec.bg);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: 0xffffff,
      emissiveMap: tex,
      emissiveIntensity: 0.18,
      roughness: 0.35,
      metalness: 0.1,
    });
    neonSignEntries.push({ mat, phase: idx * 1.13 });
    return { spec, mat, geos: [] };
  });

  // Aviation beacon buckets (2 alternating blink phases)
  const beaconBuckets = [0, 1].map((idx) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff3b4e,
      emissive: 0xff2233,
      emissiveIntensity: 0.5,
      roughness: 0.25,
    });
    beaconEntries.push({ mat, phase: idx * Math.PI });
    return { mat, geos: [] };
  });

  // Helipad material + geometries
  const helipadMat = new THREE.MeshStandardMaterial({
    map: _cityCreateHelipadTexture(),
    roughness: 0.8,
    metalness: 0.05,
  });
  const helipadGeos = [];

  // =========================================================================
  // 4. SIDEWALK SLABS, 48 BUILDING BLOCKS, LAMPS & TREES COLLECTION
  // =========================================================================
  const sidewalkBaseMatrices = [];
  const sidewalkTopMatrices = [];
  const courtyardPadMatrices = [];

  const lampPlacements = []; // { x, z, rotY, isPark }
  const treePlacements = []; // { x, z, scale, rotY, kind: 'leafy'|'pine', colorHex, needsPlanter }

  // Helipad target blocks (4 iconic Ring-1 downtown blocks framing Central Park)
  const helipadBlocks = new Set(['2,2', '2,4', '4,2', '4,4']);

  const addRoofAndParapet = (w, d, roofY, cx, cz) => {
    roofDeckGeos.push(_cityCreateTranslatedBox(w - 0.12, 0.24, d - 0.12, cx, roofY - 0.12, cz));
    const pH = 0.42;
    const pT = 0.32;
    parapetGeos.push(_cityCreateTranslatedBox(w + 0.08, pH, pT, cx, roofY + pH * 0.5, cz - d * 0.5 + pT * 0.5));
    parapetGeos.push(_cityCreateTranslatedBox(w + 0.08, pH, pT, cx, roofY + pH * 0.5, cz + d * 0.5 - pT * 0.5));
    parapetGeos.push(_cityCreateTranslatedBox(pT, pH, d - pT * 2, cx - w * 0.5 + pT * 0.5, roofY + pH * 0.5, cz));
    parapetGeos.push(_cityCreateTranslatedBox(pT, pH, d - pT * 2, cx + w * 0.5 - pT * 0.5, roofY + pH * 0.5, cz));
  };

  const addCyberCrownStrip = (w, d, y, cx, cz, bucketIdx) => {
    const stripH = 0.36;
    const t = 0.12;
    const bucket = cyberStripBuckets[bucketIdx % cyberStripBuckets.length].geos;
    bucket.push(_cityCreateTranslatedBox(w + 0.24, stripH, t, cx, y, cz - d * 0.5 - t * 0.4));
    bucket.push(_cityCreateTranslatedBox(w + 0.24, stripH, t, cx, y, cz + d * 0.5 + t * 0.4));
    bucket.push(_cityCreateTranslatedBox(t, stripH, d + 0.24, cx - w * 0.5 - t * 0.4, y, cz));
    bucket.push(_cityCreateTranslatedBox(t, stripH, d + 0.24, cx + w * 0.5 + t * 0.4, y, cz));
  };

  const addNeonSign = (signIdx, faceDir, bxMin, bxMax, bzMin, bzMax, yPos) => {
    const bucket = neonSignBuckets[signIdx % neonSignBuckets.length];
    const signW = faceDir === 'E' || faceDir === 'W'
      ? clamp((bzMax - bzMin) * 0.52, 3.2, 5.8)
      : clamp((bxMax - bxMin) * 0.52, 3.2, 5.8);
    const signH = signW * 0.36;
    const cx = (bxMin + bxMax) * 0.5;
    const cz = (bzMin + bzMax) * 0.5;

    const plane = new THREE.PlaneGeometry(signW, signH);
    let backBox;

    if (faceDir === 'E') {
      plane.rotateY(Math.PI * 0.5);
      plane.translate(bxMax + 0.25, yPos, cz);
      backBox = _cityCreateTranslatedBox(0.22, signH + 0.14, signW + 0.16, bxMax + 0.12, yPos, cz);
    } else if (faceDir === 'W') {
      plane.rotateY(-Math.PI * 0.5);
      plane.translate(bxMin - 0.25, yPos, cz);
      backBox = _cityCreateTranslatedBox(0.22, signH + 0.14, signW + 0.16, bxMin - 0.12, yPos, cz);
    } else if (faceDir === 'S') {
      plane.translate(cx, yPos, bzMax + 0.25);
      backBox = _cityCreateTranslatedBox(signW + 0.16, signH + 0.14, 0.22, cx, yPos, bzMax + 0.12);
    } else {
      plane.rotateY(Math.PI);
      plane.translate(cx, yPos, bzMin - 0.25);
      backBox = _cityCreateTranslatedBox(signW + 0.16, signH + 0.14, 0.22, cx, yPos, bzMin - 0.12);
    }

    bucket.geos.push(plane);
    darkMetalGeos.push(backBox);
    return bucket.spec.word;
  };

  const addShopAwning = (awningIdx, faceDir, bxMin, bxMax, bzMin, bzMax, yPos) => {
    const cx = (bxMin + bxMax) * 0.5;
    const cz = (bzMin + bzMax) * 0.5;
    const span = faceDir === 'E' || faceDir === 'W' ? bzMax - bzMin : bxMax - bxMin;
    const awW = clamp(span - 1.1, 3.4, 8.2);
    const awDepth = 0.88;
    const awDrop = 0.36;

    let geo;
    if (faceDir === 'S') {
      geo = _cityCreateSlopedAwningGeo(awW, awDepth, awDrop, 0, cx, yPos, bzMax + 0.02);
    } else if (faceDir === 'N') {
      geo = _cityCreateSlopedAwningGeo(awW, awDepth, awDrop, Math.PI, cx, yPos, bzMin - 0.02);
    } else if (faceDir === 'E') {
      geo = _cityCreateSlopedAwningGeo(awW, awDepth, awDrop, Math.PI * 0.5, bxMax + 0.02, yPos, cz);
    } else {
      geo = _cityCreateSlopedAwningGeo(awW, awDepth, awDrop, -Math.PI * 0.5, bxMin - 0.02, yPos, cz);
    }
    awningBuckets[awningIdx % awningBuckets.length].geos.push(geo);
  };

  const rotateLotPoint = (x, z, rotSteps) => {
    if (rotSteps === 1) return { x: -z, z: x };
    if (rotSteps === 2) return { x: -x, z: -z };
    if (rotSteps === 3) return { x: z, z: -x };
    return { x, z };
  };

  const leafyGreens = [0x3eb468, 0x4ec473, 0x2fa058, 0x5ccf7a, 0x67c95e];
  const pineGreens = [0x268252, 0x2f945d, 0x1f7348, 0x36a366];

  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      const center = getBlockCenter(row, col);
      const isPark = row === CITY_CONFIG.PARK_ROW && col === CITY_CONFIG.PARK_COL;

      if (isPark) {
        minimapBlocks.push({
          row,
          col,
          x: center.x,
          z: center.z,
          size: BLOCK_SIZE,
          isPark: true,
          buildings: [],
        });
        continue;
      }

      // Raised sidewalk & recessed inner lot pad matrices
      tmpPos.set(center.x, 0.07, center.z);
      tmpQuat.identity();
      tmpScale.set(BLOCK_SIZE, 0.14, BLOCK_SIZE);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      sidewalkBaseMatrices.push(tmpMat.clone());

      tmpPos.set(center.x, 0.18, center.z);
      tmpScale.set(BLOCK_SIZE - 0.42, SIDEWALK_H - 0.14, BLOCK_SIZE - 0.42);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      sidewalkTopMatrices.push(tmpMat.clone());

      tmpPos.set(center.x, SIDEWALK_H + 0.015, center.z);
      tmpScale.set(BLOCK_SIZE - SIDEWALK_W * 2, 0.03, BLOCK_SIZE - SIDEWALK_W * 2);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      courtyardPadMatrices.push(tmpMat.clone());

      // Zoning distance from Central Park (3, 3)
      const chebDist = Math.max(Math.abs(row - CITY_CONFIG.PARK_ROW), Math.abs(col - CITY_CONFIG.PARK_COL));

      // Pick template suited to urban ring
      let templateIdx;
      if (chebDist === 1) {
        const dtChoices = [0, 1, 2, 5];
        templateIdx = dtChoices[Math.floor(rng() * dtChoices.length)];
      } else if (chebDist === 2) {
        const midChoices = [1, 2, 3, 4, 5];
        templateIdx = midChoices[Math.floor(rng() * midChoices.length)];
      } else {
        const outChoices = [2, 3, 4, 5];
        templateIdx = outChoices[Math.floor(rng() * outChoices.length)];
      }

      const tpl = _CITY_BLOCK_TEMPLATES[templateIdx];
      const rotSteps = Math.floor(rng() * 4);
      const blockBuildingsMini = [];
      const blockColliders = [];
      let blockUsedHelipad = false;
      const wantsHelipad = helipadBlocks.has(`${row},${col}`);
      const isSpawnCorridor = (col === 3 || col === 4) && row >= 2 && row <= 5;

      for (let li = 0; li < tpl.lots.length; li++) {
        const lot = tpl.lots[li];

        // Rotate lot corners around block center
        const p1 = rotateLotPoint(lot.minX, lot.minZ, rotSteps);
        const p2 = rotateLotPoint(lot.maxX, lot.maxZ, rotSteps);
        let lMinX = Math.min(p1.x, p2.x);
        let lMaxX = Math.max(p1.x, p2.x);
        let lMinZ = Math.min(p1.z, p2.z);
        let lMaxZ = Math.max(p1.z, p2.z);

        // Subtle organic inward inset while preserving generous building proportions
        const shrinkX = rng() * 0.7;
        const shrinkZ = rng() * 0.7;
        if (lMaxX - lMinX - shrinkX * 2 >= 7.2) {
          lMinX += shrinkX;
          lMaxX -= shrinkX;
        }
        if (lMaxZ - lMinZ - shrinkZ * 2 >= 7.2) {
          lMinZ += shrinkZ;
          lMaxZ -= shrinkZ;
        }

        // Strict safety clamp inside INNER_HALF (14.2m)
        lMinX = clamp(lMinX, -INNER_HALF, INNER_HALF);
        lMaxX = clamp(lMaxX, -INNER_HALF, INNER_HALF);
        lMinZ = clamp(lMinZ, -INNER_HALF, INNER_HALF);
        lMaxZ = clamp(lMaxZ, -INNER_HALF, INNER_HALF);

        const w = lMaxX - lMinX;
        const d = lMaxZ - lMinZ;
        const localCx = (lMinX + lMaxX) * 0.5;
        const localCz = (lMinZ + lMaxZ) * 0.5;
        const wx = center.x + localCx;
        const wz = center.z + localCz;
        const minX = wx - w * 0.5;
        const maxX = wx + w * 0.5;
        const minZ = wz - d * 0.5;
        const maxZ = wz + d * 0.5;

        // Height & building archetype by urban ring + lot role
        let height;
        let isShop = false;
        let stylePool;

        if (chebDist === 1) {
          // Downtown Skyscrapers (22m - 46m)
          if (lot.role === 'hero') {
            height = 31 + rng() * 15; // 31..46m
          } else if (lot.role === 'mid') {
            height = 24 + rng() * 13; // 24..37m
          } else {
            height = 22 + rng() * 9; // 22..31m
          }
          stylePool = [0, 1, 2, 4, 6, 8, 9, 10, 12, 14];
        } else if (chebDist === 2) {
          // Mid-Rise Apartments (12m - 26m) + Corner Retail Shops (7.5m - 13m)
          if (lot.role === 'retail' && rng() < 0.72) {
            height = 7.5 + rng() * 5.2;
            isShop = true;
            stylePool = [7, 15, 5, 13, 3];
          } else {
            height = 13 + rng() * 13;
            stylePool = [1, 3, 4, 5, 6, 9, 11, 12, 13, 14];
          }
        } else {
          // Outer Blocks: Mix of vibrant Retail Shops (6.5m - 12.8m) & Mid-Rise (12m - 22m)
          if (lot.role === 'retail' || (lot.role === 'mid' && rng() < 0.42)) {
            height = 6.5 + rng() * 6.2;
            isShop = true;
            stylePool = [7, 15, 3, 5, 11, 13];
          } else {
            height = 12 + rng() * 10;
            stylePool = [3, 4, 5, 6, 11, 12, 13, 14];
          }
        }

        // Round height cleanly to whole-ish architectural metric
        height = Math.round(height * 10) / 10;
        const wallBucketIdx = stylePool[Math.floor(rng() * stylePool.length)];
        const wallBucket = wallBuckets[wallBucketIdx];

        // Determine stepped setback geometry for tall / mid buildings
        const hasSetback = !isShop && height >= 16.5 && (chebDist === 1 || rng() < 0.55);
        const hasThirdTier = hasSetback && height >= 34 && rng() < 0.55;

        let topW = w;
        let topD = d;
        let topCx = wx;
        let topCz = wz;
        let topY = SIDEWALK_H + height;

        if (hasSetback) {
          const baseRatio = hasThirdTier ? 0.52 + rng() * 0.1 : 0.62 + rng() * 0.14;
          const baseH = height * baseRatio;
          const baseTopY = SIDEWALK_H + baseH;

          // Base tower volume
          wallBucket.geos.push(_cityCreateWallGeo(w, baseH, d, wx, SIDEWALK_H, wz));
          addRoofAndParapet(w, d, baseTopY, wx, wz);

          // Upper setback shaft
          const insetRatio = 0.72 + rng() * 0.08;
          const midW = w * insetRatio;
          const midD = d * insetRatio;
          const offX = (rng() - 0.5) * (w - midW) * 0.35;
          const offZ = (rng() - 0.5) * (d - midD) * 0.35;
          const midCx = wx + offX;
          const midCz = wz + offZ;

          if (hasThirdTier) {
            const midH = (height - baseH) * 0.64;
            const midTopY = baseTopY + midH;
            wallBucket.geos.push(_cityCreateWallGeo(midW, midH, midD, midCx, baseTopY, midCz));
            addRoofAndParapet(midW, midD, midTopY, midCx, midCz);

            const crownW = midW * 0.68;
            const crownD = midD * 0.68;
            const crownH = height - baseH - midH;
            wallBucket.geos.push(_cityCreateWallGeo(crownW, crownH, crownD, midCx, midTopY, midCz));
            addRoofAndParapet(crownW, crownD, topY, midCx, midCz);
            topW = crownW;
            topD = crownD;
            topCx = midCx;
            topCz = midCz;
          } else {
            const upperH = height - baseH;
            wallBucket.geos.push(_cityCreateWallGeo(midW, upperH, midD, midCx, baseTopY, midCz));
            addRoofAndParapet(midW, midD, topY, midCx, midCz);
            topW = midW;
            topD = midD;
            topCx = midCx;
            topCz = midCz;
          }
        } else {
          // Clean single-volume modern building
          wallBucket.geos.push(_cityCreateWallGeo(w, height, d, wx, SIDEWALK_H, wz));
          addRoofAndParapet(w, d, topY, wx, wz);
        }

        // Rooftop charm: Helipad, Penthouses, HVAC units, Antennas + Blinking Beacons, Cyber Strips
        if (wantsHelipad && !blockUsedHelipad && topW >= 6.8 && topD >= 6.8) {
          blockUsedHelipad = true;
          const padSize = Math.min(topW, topD) - 1.4;
          const padGeo = new THREE.PlaneGeometry(padSize, padSize);
          padGeo.rotateX(-Math.PI / 2);
          padGeo.translate(topCx, topY + 0.08, topCz);
          helipadGeos.push(padGeo);
          // Corner pad rim lights
          const accentIdx = Math.floor(rng() * cyberStripBuckets.length);
          addCyberCrownStrip(topW, topD, topY + 0.35, topCx, topCz, accentIdx);
        } else {
          // Rooftop penthouse / mechanical shed on taller buildings
          if (height >= 14 && topW >= 5.5 && topD >= 5.5) {
            const pW = clamp(topW * (0.34 + rng() * 0.14), 2.2, 5.4);
            const pD = clamp(topD * (0.34 + rng() * 0.14), 2.2, 5.4);
            const pH = 1.4 + rng() * 1.6;
            const px = topCx + (rng() - 0.5) * (topW - pW - 1.2) * 0.5;
            const pz = topCz + (rng() - 0.5) * (topD - pD - 1.2) * 0.5;
            mechGeos.push(_cityCreateTranslatedBox(pW, pH, pD, px, topY + pH * 0.5, pz));

            // Antenna spire + blinking aviation beacon on downtown skyscrapers
            if (height >= 26) {
              const spireH = 4.2 + rng() * 5.2;
              const spire = new THREE.CylinderGeometry(0.06, 0.14, spireH, 6);
              spire.translate(px, topY + pH + spireH * 0.5, pz);
              darkMetalGeos.push(spire);

              const beacon = new THREE.SphereGeometry(0.24, 6, 6);
              beacon.translate(px, topY + pH + spireH + 0.15, pz);
              beaconBuckets[(row + col + li) % 2].geos.push(beacon);
            }
          }

          // Compact rooftop HVAC / AC boxes
          const acCount = height >= 12 ? 2 : 1;
          for (let ac = 0; ac < acCount; ac++) {
            const acW = 1.1 + rng() * 0.7;
            const acD = 0.9 + rng() * 0.6;
            const acH = 0.65 + rng() * 0.35;
            const ax = topCx + (ac === 0 ? -1 : 1) * Math.min(topW * 0.24, 2.2);
            const az = topCz + (rng() - 0.5) * Math.min(topD * 0.4, 2.4);
            mechGeos.push(_cityCreateTranslatedBox(acW, acH, acD, ax, topY + acH * 0.5, az));
            darkMetalGeos.push(_cityCreateTranslatedBox(acW * 0.72, 0.08, acD * 0.72, ax, topY + acH + 0.04, az));
          }

          // Glowing cyber rooftop accent strip on downtown towers and select mid-rises
          if (chebDist === 1 || (height >= 16 && rng() < 0.48)) {
            const stripIdx = (row * 3 + col * 5 + li) % cyberStripBuckets.length;
            addCyberCrownStrip(topW, topD, topY + 0.32, topCx, topCz, stripIdx);
          }
        }

        // Identify street-facing facades of this building for awnings & neon shop signs
        const streetFaces = [];
        if (lMaxX > 7.5) streetFaces.push('E');
        if (lMinX < -7.5) streetFaces.push('W');
        if (lMaxZ > 7.5) streetFaces.push('S');
        if (lMinZ < -7.5) streetFaces.push('N');

        let signWord = '';
        if (isShop) {
          shopCount++;
          if (streetFaces.length > 0) {
            const awningIdx = (row * 5 + col * 3 + li) % awningBuckets.length;
            // Striped awning on street-facing side(s)
            for (let fi = 0; fi < Math.min(streetFaces.length, 2); fi++) {
              addShopAwning(awningIdx, streetFaces[fi], minX, maxX, minZ, maxZ, SIDEWALK_H + 3.15);
            }
            // Vivid neon sign above storefront awning
            if (rng() < 0.78 || isSpawnCorridor) {
              const primaryFace = streetFaces[Math.floor(rng() * streetFaces.length)];
              const signIdx = (row * 7 + col * 3 + li * 2) % neonSignBuckets.length;
              signWord = addNeonSign(signIdx, primaryFace, minX, maxX, minZ, maxZ, SIDEWALK_H + 4.9);
            }
          }
        } else if (streetFaces.length > 0 && (chebDist === 1 || isSpawnCorridor || rng() < 0.24)) {
          // Downtown podium / boulevard neon signs (especially vibrant along Road 4 near spawn!)
          let chosenFace = streetFaces[Math.floor(rng() * streetFaces.length)];
          if (col === 3 && streetFaces.includes('E')) chosenFace = 'E';
          else if (col === 4 && streetFaces.includes('W')) chosenFace = 'W';

          const signIdx = (row * 3 + col * 7 + li) % neonSignBuckets.length;
          const signY = SIDEWALK_H + (chebDist === 1 ? 5.6 + rng() * 2.2 : 4.6 + rng() * 1.4);
          signWord = addNeonSign(signIdx, chosenFace, minX, maxX, minZ, maxZ, signY);
        }

        const label = isShop
          ? (signWord ? `${signWord} Shop` : 'Retail Shop')
          : height >= 24
            ? (signWord ? `${signWord} Tower` : 'Downtown Tower')
            : 'Mid-Rise Building';

        const collider = {
          minX,
          maxX,
          minZ,
          maxZ,
          height: SIDEWALK_H + height,
          kind: 'building',
          label,
        };
        colliders.push(collider);
        blockColliders.push(collider);
        buildingCount++;

        blockBuildingsMini.push({
          x: wx,
          z: wz,
          w,
          d,
          color: _cityHexToCss(wallBucket.tintHex),
        });
      }

      minimapBlocks.push({
        row,
        col,
        x: center.x,
        z: center.z,
        size: BLOCK_SIZE,
        isPark: false,
        buildings: blockBuildingsMini,
      });

      // Street Corner Lampposts: diagonal corners (NW & SE) on every block ensure
      // every interior intersection has illuminated opposing corner lamps!
      // Plus extra corners on Ring 1 downtown blocks facing Central Park.
      const cornerSpecs = [
        { dx: -16.3, dz: -16.3, rotY: -Math.PI * 0.75 }, // NW facing NW intersection
        { dx: 16.3, dz: 16.3, rotY: Math.PI * 0.25 },    // SE facing SE intersection
      ];
      if (chebDist === 1 && (row + col) % 2 === 0) {
        cornerSpecs.push({ dx: 16.3, dz: -16.3, rotY: Math.PI * 0.75 });
      }
      for (let ci = 0; ci < cornerSpecs.length; ci++) {
        const cSpec = cornerSpecs[ci];
        lampPlacements.push({
          x: center.x + cSpec.dx,
          z: center.z + cSpec.dz,
          rotY: cSpec.rotY,
          isPark: false,
        });
      }

      // Sidewalk Trees: safely inset at +/- 16.2 on sidewalk mid-edges (1.8m from road, 2.0m from building lot)
      const edgeCandidates = [
        { x: center.x - 16.2, z: center.z + (rng() - 0.5) * 10 },
        { x: center.x + 16.2, z: center.z + (rng() - 0.5) * 10 },
        { x: center.x + (rng() - 0.5) * 10, z: center.z - 16.2 },
        { x: center.x + (rng() - 0.5) * 10, z: center.z + 16.2 },
      ];
      const sidewalkTreesToAdd = chebDist === 1 ? 2 : 3;
      const startEdge = Math.floor(rng() * 4);
      for (let ti = 0; ti < sidewalkTreesToAdd; ti++) {
        const cand = edgeCandidates[(startEdge + ti) % 4];
        const isPine = rng() < 0.34;
        treePlacements.push({
          x: cand.x,
          z: cand.z,
          scale: 0.78 + rng() * 0.24,
          rotY: rng() * Math.PI * 2,
          kind: isPine ? 'pine' : 'leafy',
          colorHex: isPine
            ? pineGreens[Math.floor(rng() * pineGreens.length)]
            : leafyGreens[Math.floor(rng() * leafyGreens.length)],
          needsPlanter: true,
        });
      }

      // Courtyard Trees in open pocket plazas (strictly cleared against block building colliders)
      for (let cy = 0; cy < tpl.courtyards.length; cy++) {
        const pt = rotateLotPoint(tpl.courtyards[cy].x, tpl.courtyards[cy].z, rotSteps);
        const tx = center.x + pt.x;
        const tz = center.z + pt.z;
        let clear = true;
        for (let bi = 0; bi < blockColliders.length; bi++) {
          const bc = blockColliders[bi];
          if (tx > bc.minX - 2.1 && tx < bc.maxX + 2.1 && tz > bc.minZ - 2.1 && tz < bc.maxZ + 2.1) {
            clear = false;
            break;
          }
        }
        if (clear) {
          const isPine = rng() < 0.45;
          treePlacements.push({
            x: tx,
            z: tz,
            scale: 0.92 + rng() * 0.32,
            rotY: rng() * Math.PI * 2,
            kind: isPine ? 'pine' : 'leafy',
            colorHex: isPine
              ? pineGreens[Math.floor(rng() * pineGreens.length)]
              : leafyGreens[Math.floor(rng() * leafyGreens.length)],
            needsPlanter: false,
          });
        }
      }
    }
  }

  // Instantiate Sidewalks (48 building blocks)
  const boxUnit = new THREE.BoxGeometry(1, 1, 1);
  const addInstancedBoxes = (matrices, mat, castShadow, receiveShadow) => {
    const im = new THREE.InstancedMesh(boxUnit, mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      im.setMatrixAt(i, matrices[i]);
    }
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = castShadow;
    im.receiveShadow = receiveShadow;
    group.add(im);
    return im;
  };

  addInstancedBoxes(
    sidewalkBaseMatrices,
    new THREE.MeshStandardMaterial({ color: 0x9aa5b5, roughness: 0.9, flatShading: true }),
    false,
    true
  );
  addInstancedBoxes(
    sidewalkTopMatrices,
    new THREE.MeshStandardMaterial({ color: 0xd6dee8, roughness: 0.85, flatShading: true }),
    false,
    true
  );
  addInstancedBoxes(
    courtyardPadMatrices,
    new THREE.MeshStandardMaterial({ color: 0xbac4d2, roughness: 0.88, flatShading: true }),
    false,
    true
  );

  // Merge and Add All Static Building Buckets
  for (let i = 0; i < wallBuckets.length; i++) {
    const merged = _cityMergeGeometries(wallBuckets[i].geos);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, wallBuckets[i].mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const addMergedStatic = (geos, mat, castShadow, receiveShadow) => {
    const merged = _cityMergeGeometries(geos);
    if (!merged) return null;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    group.add(mesh);
    return mesh;
  };

  addMergedStatic(roofDeckGeos, roofDeckMat, true, true);
  addMergedStatic(parapetGeos, parapetMat, true, true);
  addMergedStatic(mechGeos, mechMat, true, true);
  addMergedStatic(darkMetalGeos, darkMetalMat, false, true);
  addMergedStatic(helipadGeos, helipadMat, false, true);

  for (let i = 0; i < cyberStripBuckets.length; i++) {
    addMergedStatic(cyberStripBuckets[i].geos, cyberStripBuckets[i].mat, false, false);
  }
  for (let i = 0; i < awningBuckets.length; i++) {
    addMergedStatic(awningBuckets[i].geos, awningBuckets[i].mat, false, true);
  }
  for (let i = 0; i < neonSignBuckets.length; i++) {
    addMergedStatic(neonSignBuckets[i].geos, neonSignBuckets[i].mat, false, false);
  }
  for (let i = 0; i < beaconBuckets.length; i++) {
    addMergedStatic(beaconBuckets[i].geos, beaconBuckets[i].mat, false, false);
  }

  // =========================================================================
  // 5. CENTRAL PARK AT (3, 3) -> x in [-18, 18], z in [-18, 18]
  // =========================================================================
  const parkGroup = new THREE.Group();
  parkGroup.name = 'CentralPark';
  group.add(parkGroup);

  // Stone perimeter border slab
  const parkBorder = new THREE.Mesh(
    new THREE.BoxGeometry(BLOCK_SIZE, SIDEWALK_H, BLOCK_SIZE),
    new THREE.MeshStandardMaterial({ color: 0xd4d2ca, roughness: 0.86, flatShading: true })
  );
  parkBorder.position.set(0, SIDEWALK_H * 0.5, 0);
  parkBorder.receiveShadow = true;
  parkGroup.add(parkBorder);

  // Lush low-poly base green lawn
  const lawnBaseMat = new THREE.MeshStandardMaterial({
    color: 0x48b563,
    roughness: 0.92,
    flatShading: true,
  });
  const lawnBase = new THREE.Mesh(new THREE.BoxGeometry(31.8, 0.14, 31.8), lawnBaseMat);
  lawnBase.position.set(0, SIDEWALK_H + 0.04, 0);
  lawnBase.receiveShadow = true;
  parkGroup.add(lawnBase);

  // 4 Terraced elevated grass pads in park corners for stylized low-poly relief
  const terraceGeos = [];
  const terraceMat = new THREE.MeshStandardMaterial({
    color: 0x57c76e,
    roughness: 0.9,
    flatShading: true,
  });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      terraceGeos.push(_cityCreateTranslatedBox(8.2, 0.16, 8.2, sx * 11.3, SIDEWALK_H + 0.16, sz * 11.3));
    }
  }
  const terraceMesh = new THREE.Mesh(_cityMergeGeometries(terraceGeos), terraceMat);
  terraceMesh.receiveShadow = true;
  parkGroup.add(terraceMesh);

  // Cross walkways (6.6m wide N/S/E/W entrances) + Circular Central Stone Plaza
  const walkwayMat = new THREE.MeshStandardMaterial({
    color: 0xe2ddd2,
    roughness: 0.84,
    flatShading: true,
  });
  const pathGeos = [
    _cityCreateTranslatedBox(6.6, 0.08, BLOCK_SIZE - 0.1, 0, SIDEWALK_H + 0.11, 0),
    _cityCreateTranslatedBox(BLOCK_SIZE - 0.1, 0.08, 6.6, 0, SIDEWALK_H + 0.11, 0),
  ];
  const centralPlaza = new THREE.CylinderGeometry(8.5, 8.85, 0.1, 24);
  centralPlaza.translate(0, SIDEWALK_H + 0.12, 0);
  pathGeos.push(centralPlaza);

  const walkwayMesh = new THREE.Mesh(_cityMergeGeometries(pathGeos), walkwayMat);
  walkwayMesh.receiveShadow = true;
  parkGroup.add(walkwayMesh);

  // Decorative mosaic accent ring on the circular plaza
  const plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(5.6, 6.45, 24),
    new THREE.MeshStandardMaterial({ color: 0xc5bfb0, roughness: 0.86, flatShading: true })
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.y = SIDEWALK_H + 0.176;
  plazaRing.receiveShadow = true;
  parkGroup.add(plazaRing);

  // --- Multi-Tier Stone Water Fountain at (0, 0) ---
  const fountainStoneMat = new THREE.MeshStandardMaterial({
    color: 0xddd8ce,
    roughness: 0.78,
    flatShading: true,
  });
  const fountainTrimMat = new THREE.MeshStandardMaterial({
    color: 0xc9c3b6,
    roughness: 0.8,
    flatShading: true,
  });

  const fountainStoneGeos = [];
  const fountainTrimGeos = [];
  const fBaseY = SIDEWALK_H + 0.17; // 0.39

  // Stepped octagonal base plinth
  const plinth = new THREE.CylinderGeometry(4.0, 4.18, 0.28, 8);
  plinth.translate(0, fBaseY + 0.14, 0);
  fountainTrimGeos.push(plinth);

  // Main octagonal basin outer stone wall (radius ~3.68, height 0.92)
  const basinOuter = new THREE.CylinderGeometry(3.68, 3.82, 0.92, 8);
  basinOuter.translate(0, fBaseY + 0.28 + 0.46, 0);
  fountainStoneGeos.push(basinOuter);

  // Sculpted 8-sided stone coping rim on top of the basin
  for (let s = 0; s < 8; s++) {
    const ang = (s + 0.5) * (Math.PI / 4);
    const rimBar = new THREE.BoxGeometry(2.92, 0.2, 0.46);
    rimBar.rotateY(-ang + Math.PI * 0.5);
    rimBar.translate(Math.cos(ang) * 3.42, fBaseY + 1.24, Math.sin(ang) * 3.42);
    fountainTrimGeos.push(rimBar);
  }

  // Tier 1 central pedestal & mid bowl
  const ped1 = new THREE.CylinderGeometry(1.18, 1.52, 0.82, 8);
  ped1.translate(0, fBaseY + 1.32, 0);
  fountainStoneGeos.push(ped1);

  const bowl1 = new THREE.CylinderGeometry(1.88, 1.15, 0.42, 8);
  bowl1.translate(0, fBaseY + 1.92, 0);
  fountainStoneGeos.push(bowl1);

  // Tier 2 upper pedestal & top bowl
  const ped2 = new THREE.CylinderGeometry(0.62, 0.84, 0.82, 8);
  ped2.translate(0, fBaseY + 2.48, 0);
  fountainStoneGeos.push(ped2);

  const bowl2 = new THREE.CylinderGeometry(1.02, 0.58, 0.34, 8);
  bowl2.translate(0, fBaseY + 3.04, 0);
  fountainStoneGeos.push(bowl2);

  // Finial stone nozzle
  const nozzle = new THREE.CylinderGeometry(0.22, 0.36, 0.5, 8);
  nozzle.translate(0, fBaseY + 3.44, 0);
  fountainTrimGeos.push(nozzle);

  const fountainStoneMesh = new THREE.Mesh(_cityMergeGeometries(fountainStoneGeos), fountainStoneMat);
  fountainStoneMesh.castShadow = true;
  fountainStoneMesh.receiveShadow = true;
  parkGroup.add(fountainStoneMesh);

  const fountainTrimMesh = new THREE.Mesh(_cityMergeGeometries(fountainTrimGeos), fountainTrimMat);
  fountainTrimMesh.castShadow = true;
  fountainTrimMesh.receiveShadow = true;
  parkGroup.add(fountainTrimMesh);

  // Shimmering Turquoise Water Discs (main basin + tier bowls)
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2fd8ec,
    emissive: 0x16a5c7,
    emissiveIntensity: 0.16,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });
  const waterGeos = [];
  const mainWater = new THREE.CylinderGeometry(3.26, 3.26, 0.08, 16);
  mainWater.translate(0, fBaseY + 1.18, 0);
  waterGeos.push(mainWater);

  const midWater = new THREE.CylinderGeometry(1.62, 1.62, 0.06, 12);
  midWater.translate(0, fBaseY + 2.13, 0);
  waterGeos.push(midWater);

  const topWater = new THREE.CylinderGeometry(0.84, 0.84, 0.05, 10);
  topWater.translate(0, fBaseY + 3.21, 0);
  waterGeos.push(topWater);

  const waterMesh = new THREE.Mesh(_cityMergeGeometries(waterGeos), waterMat);
  parkGroup.add(waterMesh);

  // Expanding shimmer ripple ring on main water surface
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xc9fbff,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const rippleRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 24), rippleMat);
  rippleRing.rotation.x = -Math.PI / 2;
  rippleRing.position.y = fBaseY + 1.24;
  parkGroup.add(rippleRing);

  // Animated Rising Water Spire at nozzle apex
  const spireMat = new THREE.MeshStandardMaterial({
    color: 0xbef8ff,
    emissive: 0x4be8ff,
    emissiveIntensity: 0.22,
    roughness: 0.15,
    transparent: true,
    opacity: 0.82,
    flatShading: true,
  });
  const waterSpire = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.38, 8), spireMat);
  waterSpire.position.set(0, fBaseY + 4.22, 0);
  parkGroup.add(waterSpire);

  // 48 Animated Sparkling Water Droplet Particles (InstancedMesh)
  const dropletGeo = new THREE.OctahedronGeometry(0.115, 0);
  const dropletMat = new THREE.MeshStandardMaterial({
    color: 0xdffcff,
    emissive: 0x52ebff,
    emissiveIntensity: 0.25,
    roughness: 0.1,
    flatShading: true,
  });
  const dropletMesh = new THREE.InstancedMesh(dropletGeo, dropletMat, fountainDropletCount);
  dropletMesh.castShadow = false;
  dropletMesh.receiveShadow = false;
  parkGroup.add(dropletMesh);

  const dropletStates = [];
  const mainWaterSurfaceY = fBaseY + 1.22;
  for (let i = 0; i < fountainDropletCount; i++) {
    const isTopJet = i < 32;
    const angle = isTopJet
      ? (i / 32) * Math.PI * 2 + rng() * 0.15
      : ((i - 32) / 16) * Math.PI * 2 + 0.12;
    dropletStates.push({
      angle,
      phase: rng(),
      speed: isTopJet ? 0.55 + rng() * 0.22 : 0.72 + rng() * 0.24,
      r0: isTopJet ? 0.14 : 1.56,
      r1: isTopJet ? 1.85 + rng() * 1.15 : 2.65 + rng() * 0.45,
      y0: isTopJet ? fBaseY + 3.72 : fBaseY + 2.15,
      yPeak: isTopJet ? fBaseY + 5.05 + rng() * 0.65 : fBaseY + 2.62 + rng() * 0.25,
      yEnd: mainWaterSurfaceY,
      baseScale: isTopJet ? 0.85 + rng() * 0.5 : 0.75 + rng() * 0.4,
    });
  }

  // Exact Central Park Fountain Collider
  colliders.push({
    minX: -4.1,
    maxX: 4.1,
    minZ: -4.1,
    maxZ: 4.1,
    height: 4.5,
    kind: 'fountain',
    label: 'Central Park Fountain',
  });

  // --- Wooden Park Benches around the circular plaza ---
  const benchGeos = _cityCreateBenchGeo();
  const benchWoodMat = new THREE.MeshStandardMaterial({ color: 0xb97442, roughness: 0.82, flatShading: true });
  const benchMetalMat = new THREE.MeshStandardMaterial({ color: 0x2b3340, roughness: 0.55, metalness: 0.4, flatShading: true });

  const benchAngles = [
    Math.PI * 0.2,
    Math.PI * 0.3,
    Math.PI * 0.7,
    Math.PI * 0.8,
    Math.PI * 1.2,
    Math.PI * 1.3,
    Math.PI * 1.7,
    Math.PI * 1.8,
  ];
  const benchWoodInst = new THREE.InstancedMesh(benchGeos.wood, benchWoodMat, benchAngles.length);
  const benchMetalInst = new THREE.InstancedMesh(benchGeos.metal, benchMetalMat, benchAngles.length);
  for (let i = 0; i < benchAngles.length; i++) {
    const a = benchAngles[i];
    const r = 7.45;
    tmpPos.set(Math.cos(a) * r, SIDEWALK_H + 0.16, Math.sin(a) * r);
    // Face inward toward the fountain at (0, 0)
    tmpEuler.set(0, -a - Math.PI * 0.5, 0);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(1, 1, 1);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    benchWoodInst.setMatrixAt(i, tmpMat);
    benchMetalInst.setMatrixAt(i, tmpMat);
  }
  benchWoodInst.instanceMatrix.needsUpdate = true;
  benchMetalInst.instanceMatrix.needsUpdate = true;
  benchWoodInst.castShadow = true;
  benchWoodInst.receiveShadow = true;
  benchMetalInst.castShadow = true;
  parkGroup.add(benchWoodInst);
  parkGroup.add(benchMetalInst);

  // --- Colorful Low-Poly Park Flower Beds ---
  const flowerBedSoilGeos = [];
  const flowerColors = [0xff5d8f, 0xffd166, 0xb388ff, 0xff8c42, 0xffffff];
  const flowerColorBuckets = flowerColors.map((hex) => ({
    mat: new THREE.MeshStandardMaterial({ color: hex, roughness: 0.7, flatShading: true }),
    geos: [],
  }));

  const bedSpecs = [
    { x: -5.2, z: -12.8, w: 3.0, d: 1.5 },
    { x: 5.2, z: -12.8, w: 3.0, d: 1.5 },
    { x: -5.2, z: 12.8, w: 3.0, d: 1.5 },
    { x: 5.2, z: 12.8, w: 3.0, d: 1.5 },
    { x: -12.8, z: -5.2, w: 1.5, d: 3.0 },
    { x: 12.8, z: -5.2, w: 1.5, d: 3.0 },
    { x: -12.8, z: 5.2, w: 1.5, d: 3.0 },
    { x: 12.8, z: 5.2, w: 1.5, d: 3.0 },
  ];

  for (let bi = 0; bi < bedSpecs.length; bi++) {
    const b = bedSpecs[bi];
    flowerBedSoilGeos.push(_cityCreateTranslatedBox(b.w, 0.22, b.d, b.x, SIDEWALK_H + 0.16, b.z));
    for (let f = 0; f < 9; f++) {
      const fx = b.x + (rng() - 0.5) * (b.w - 0.45);
      const fz = b.z + (rng() - 0.5) * (b.d - 0.45);
      const bloom = new THREE.IcosahedronGeometry(0.18 + rng() * 0.1, 0);
      bloom.translate(fx, SIDEWALK_H + 0.36 + rng() * 0.08, fz);
      flowerColorBuckets[(bi + f) % flowerColorBuckets.length].geos.push(bloom);
    }
  }
  addMergedStatic(
    flowerBedSoilGeos,
    new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.95, flatShading: true }),
    false,
    true
  );
  for (let i = 0; i < flowerColorBuckets.length; i++) {
    addMergedStatic(flowerColorBuckets[i].geos, flowerColorBuckets[i].mat, false, true);
  }

  // --- Decorative Park Lamps (4 park outer corners + 4 inner plaza diagonal lamps) ---
  const parkOuterCorners = [
    { x: -16.3, z: -16.3, rotY: -Math.PI * 0.75 },
    { x: 16.3, z: -16.3, rotY: Math.PI * 0.75 },
    { x: -16.3, z: 16.3, rotY: -Math.PI * 0.25 },
    { x: 16.3, z: 16.3, rotY: Math.PI * 0.25 },
  ];
  for (const pc of parkOuterCorners) {
    lampPlacements.push({ x: pc.x, z: pc.z, rotY: pc.rotY, isPark: false });
  }
  const parkPlazaLamps = [
    { x: -6.4, z: -6.4, rotY: Math.PI * 0.25 },
    { x: 6.4, z: -6.4, rotY: -Math.PI * 0.25 },
    { x: -6.4, z: 6.4, rotY: Math.PI * 0.75 },
    { x: 6.4, z: 6.4, rotY: -Math.PI * 0.75 },
  ];
  for (const pl of parkPlazaLamps) {
    lampPlacements.push({ x: pl.x, z: pl.z, rotY: pl.rotY, isPark: true });
  }

  // --- Scenic Central Park Perimeter Grove (strictly leaving N/S/E/W entrances & plaza clear!) ---
  const parkTreeOffsets = [
    { x: -13.2, z: -13.2, kind: 'leafy', scale: 1.18, color: 0x4ec473 },
    { x: -8.6, z: -13.8, kind: 'pine', scale: 1.05, color: 0x2f945d },
    { x: -13.8, z: -8.6, kind: 'leafy', scale: 1.02, color: 0xf497b6 }, // Cherry blossom accent
    { x: -9.6, z: -9.4, kind: 'leafy', scale: 1.12, color: 0x3eb468 },
    { x: 13.2, z: -13.2, kind: 'pine', scale: 1.15, color: 0x268252 },
    { x: 8.6, z: -13.8, kind: 'leafy', scale: 1.08, color: 0x5ccf7a },
    { x: 13.8, z: -8.6, kind: 'leafy', scale: 1.04, color: 0x3eb468 },
    { x: 9.6, z: -9.4, kind: 'leafy', scale: 1.1, color: 0xf497b6 },
    { x: -13.2, z: 13.2, kind: 'pine', scale: 1.12, color: 0x1f7348 },
    { x: -8.6, z: 13.8, kind: 'leafy', scale: 1.14, color: 0x4ec473 },
    { x: -13.8, z: 8.6, kind: 'leafy', scale: 1.0, color: 0x5ccf7a },
    { x: -9.6, z: 9.4, kind: 'leafy', scale: 1.08, color: 0xf497b6 },
    { x: 13.2, z: 13.2, kind: 'leafy', scale: 1.16, color: 0x3eb468 },
    { x: 8.6, z: 13.8, kind: 'pine', scale: 1.04, color: 0x36a366 },
    { x: 13.8, z: 8.6, kind: 'leafy', scale: 1.06, color: 0xf497b6 },
    { x: 9.6, z: 9.4, kind: 'pine', scale: 1.08, color: 0x2f945d },
    // Extra outer lush perimeter park trees
    { x: -14.4, z: -11.2, kind: 'leafy', scale: 0.9, color: 0x67c95e },
    { x: 14.4, z: -11.2, kind: 'leafy', scale: 0.92, color: 0x4ec473 },
    { x: -14.4, z: 11.2, kind: 'leafy', scale: 0.92, color: 0x3eb468 },
    { x: 14.4, z: 11.2, kind: 'leafy', scale: 0.9, color: 0x5ccf7a },
  ];
  for (const pt of parkTreeOffsets) {
    treePlacements.push({
      x: pt.x,
      z: pt.z,
      scale: pt.scale,
      rotY: rng() * Math.PI * 2,
      kind: pt.kind,
      colorHex: pt.color,
      needsPlanter: false,
    });
  }

  // Outer perimeter scenic woodland trees well beyond +/- 182 road boundaries (at +/- 192..210)
  for (let i = -180; i <= 180; i += 24) {
    const jitter = (rng() - 0.5) * 6;
    const dist = 191 + rng() * 14;
    const sides = [
      { x: i + jitter, z: -dist },
      { x: i + jitter, z: dist },
      { x: -dist, z: i + jitter },
      { x: dist, z: i + jitter },
    ];
    for (let si = 0; si < sides.length; si++) {
      if (rng() < 0.62) {
        const isPine = rng() < 0.55;
        treePlacements.push({
          x: sides[si].x,
          z: sides[si].z,
          scale: 1.15 + rng() * 0.55,
          rotY: rng() * Math.PI * 2,
          kind: isPine ? 'pine' : 'leafy',
          colorHex: isPine
            ? pineGreens[Math.floor(rng() * pineGreens.length)]
            : leafyGreens[Math.floor(rng() * leafyGreens.length)],
          needsPlanter: false,
          isOuter: true,
        });
      }
    }
  }

  // =========================================================================
  // 6. INSTANCED LAMPPOSTS (Poles, Bulbs, Additive Halos, Ground Light Pools)
  // =========================================================================
  lampCount = lampPlacements.length;

  const poleGeo = _cityCreateLamppostArmGeo();
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x2c3442,
    roughness: 0.5,
    metalness: 0.45,
    flatShading: true,
  });
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
  poleInst.castShadow = true;
  poleInst.receiveShadow = true;

  const bulbGeo = new THREE.BoxGeometry(0.36, 0.09, 0.52);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c4,
    emissive: 0xffc864,
    emissiveIntensity: 0.15,
    roughness: 0.2,
  });
  const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCount);

  // Additive crossed-plane glow halo around each lamp bulb
  const haloTex = _cityCreateGlowDiscTexture('rgba(255, 232, 165, 0.95)', 'rgba(255, 188, 72, 0.36)');
  const haloPlaneA = new THREE.PlaneGeometry(2.5, 2.5);
  const haloPlaneB = new THREE.PlaneGeometry(2.5, 2.5);
  haloPlaneB.rotateY(Math.PI * 0.5);
  const haloGeo = _cityMergeGeometries([haloPlaneA, haloPlaneB]);
  const haloMat = new THREE.MeshBasicMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const haloInst = new THREE.InstancedMesh(haloGeo, haloMat, lampCount);
  haloInst.visible = false;

  // Warm translucent ground light pool disc on the asphalt/plaza beneath each lamp
  const poolTex = _cityCreateGlowDiscTexture('rgba(255, 206, 118, 0.85)', 'rgba(255, 168, 66, 0.28)');
  const poolGeo = new THREE.PlaneGeometry(11.4, 11.4);
  poolGeo.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({
    map: poolTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, lampCount);
  poolInst.visible = false;

  for (let i = 0; i < lampCount; i++) {
    const lp = lampPlacements[i];
    const baseY = lp.isPark ? SIDEWALK_H + 0.14 : SIDEWALK_H;

    tmpPos.set(lp.x, baseY, lp.z);
    tmpEuler.set(0, lp.rotY, 0);
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(1, 1, 1);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    poleInst.setMatrixAt(i, tmpMat);

    // Bulb position at end of arm (local (0, 6.23, 1.62) rotated by rotY)
    const armSin = Math.sin(lp.rotY);
    const armCos = Math.cos(lp.rotY);
    const bx = lp.x + armSin * 1.62;
    const bz = lp.z + armCos * 1.62;
    const by = baseY + 6.23;

    tmpPos.set(bx, by, bz);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    bulbInst.setMatrixAt(i, tmpMat);

    tmpPos.set(bx, by - 0.1, bz);
    tmpQuat.identity();
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    haloInst.setMatrixAt(i, tmpMat);

    // Light pool projected onto road surface (y = 0.025) or park plaza (y = SIDEWALK_H + 0.18)
    const poolX = lp.x + armSin * (lp.isPark ? 1.8 : 2.9);
    const poolZ = lp.z + armCos * (lp.isPark ? 1.8 : 2.9);
    const poolY = lp.isPark ? SIDEWALK_H + 0.185 : 0.025;
    const poolScale = lp.isPark ? 0.72 : 1.0;
    tmpPos.set(poolX, poolY, poolZ);
    tmpScale.set(poolScale, 1, poolScale);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    poolInst.setMatrixAt(i, tmpMat);
  }

  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  haloInst.instanceMatrix.needsUpdate = true;
  poolInst.instanceMatrix.needsUpdate = true;
  group.add(poleInst, bulbInst, haloInst, poolInst);

  // =========================================================================
  // 7. INSTANCED LOW-POLY TREES (Leafy Icosahedron + Tiered Conical Pines)
  // =========================================================================
  const leafyTrees = [];
  const pineTrees = [];
  const planterTrees = [];

  for (let i = 0; i < treePlacements.length; i++) {
    const t = treePlacements[i];
    if (t.kind === 'pine') pineTrees.push(t);
    else leafyTrees.push(t);
    if (t.needsPlanter) planterTrees.push(t);
  }
  treeCount = treePlacements.length;

  const trunkMat = new THREE.MeshStandardMaterial({
    color: 0x7c5438,
    roughness: 0.92,
    flatShading: true,
  });
  const foliageMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, // Tinted per instance via setColorAt
    roughness: 0.85,
    flatShading: true,
  });

  const leafyTrunkGeo = new THREE.CylinderGeometry(0.16, 0.27, 2.2, 6);
  leafyTrunkGeo.translate(0, 1.1, 0);
  const leafyCanopyGeo = _cityCreateLeafyCanopyGeo();

  const pineTrunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1.6, 6);
  pineTrunkGeo.translate(0, 0.8, 0);
  const pineCanopyGeo = _cityCreatePineCanopyGeo();

  const tmpColor = new THREE.Color();

  if (leafyTrees.length > 0) {
    const ltInst = new THREE.InstancedMesh(leafyTrunkGeo, trunkMat, leafyTrees.length);
    const lcInst = new THREE.InstancedMesh(leafyCanopyGeo, foliageMat, leafyTrees.length);
    for (let i = 0; i < leafyTrees.length; i++) {
      const t = leafyTrees[i];
      const baseY = t.isOuter ? -0.08 : SIDEWALK_H;
      tmpPos.set(t.x, baseY, t.z);
      tmpEuler.set(0, t.rotY, 0);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.set(t.scale, t.scale, t.scale);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      ltInst.setMatrixAt(i, tmpMat);
      lcInst.setMatrixAt(i, tmpMat);
      tmpColor.setHex(t.colorHex);
      lcInst.setColorAt(i, tmpColor);
    }
    ltInst.instanceMatrix.needsUpdate = true;
    lcInst.instanceMatrix.needsUpdate = true;
    if (lcInst.instanceColor) lcInst.instanceColor.needsUpdate = true;
    ltInst.castShadow = true;
    lcInst.castShadow = true;
    lcInst.receiveShadow = true;
    group.add(ltInst, lcInst);
  }

  if (pineTrees.length > 0) {
    const ptInst = new THREE.InstancedMesh(pineTrunkGeo, trunkMat, pineTrees.length);
    const pcInst = new THREE.InstancedMesh(pineCanopyGeo, foliageMat, pineTrees.length);
    for (let i = 0; i < pineTrees.length; i++) {
      const t = pineTrees[i];
      const baseY = t.isOuter ? -0.08 : SIDEWALK_H;
      tmpPos.set(t.x, baseY, t.z);
      tmpEuler.set(0, t.rotY, 0);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.set(t.scale, t.scale, t.scale);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      ptInst.setMatrixAt(i, tmpMat);
      pcInst.setMatrixAt(i, tmpMat);
      tmpColor.setHex(t.colorHex);
      pcInst.setColorAt(i, tmpColor);
    }
    ptInst.instanceMatrix.needsUpdate = true;
    pcInst.instanceMatrix.needsUpdate = true;
    if (pcInst.instanceColor) pcInst.instanceColor.needsUpdate = true;
    ptInst.castShadow = true;
    pcInst.castShadow = true;
    pcInst.receiveShadow = true;
    group.add(ptInst, pcInst);
  }

  // Sidewalk tree planter rings
  if (planterTrees.length > 0) {
    const planterGeo = new THREE.BoxGeometry(1.55, 0.14, 1.55);
    const planterMat = new THREE.MeshStandardMaterial({
      color: 0x624d3b,
      roughness: 0.95,
      flatShading: true,
    });
    const plInst = new THREE.InstancedMesh(planterGeo, planterMat, planterTrees.length);
    for (let i = 0; i < planterTrees.length; i++) {
      const t = planterTrees[i];
      tmpPos.set(t.x, SIDEWALK_H + 0.05, t.z);
      tmpQuat.identity();
      tmpScale.set(1, 1, 1);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      plInst.setMatrixAt(i, tmpMat);
    }
    plInst.instanceMatrix.needsUpdate = true;
    plInst.receiveShadow = true;
    group.add(plInst);
  }

  // =========================================================================
  // 8. DAY / NIGHT CONTROL & REAL-TIME ANIMATION LOOP
  // =========================================================================
  let baseNeonIntensity = 0.18;
  let baseStripIntensity = 0.1;

  function setNightFactor(t) {
    nightFactor = clamp(Number.isFinite(t) ? t : 0, 0, 1);

    // Building windows: bright tasteful daytime -> vividly glowing skyline at night
    const winEmissive = lerp(0.08, 1.45, nightFactor);
    for (let i = 0; i < windowMaterials.length; i++) {
      windowMaterials[i].emissiveIntensity = winEmissive;
    }

    // Neon shop signs
    baseNeonIntensity = lerp(0.16, 1.78, nightFactor);
    for (let i = 0; i < neonSignEntries.length; i++) {
      neonSignEntries[i].mat.emissiveIntensity = baseNeonIntensity;
    }

    // Rooftop cyber accent strips
    baseStripIntensity = lerp(0.08, 1.55, nightFactor);
    for (let i = 0; i < cyberStripEntries.length; i++) {
      cyberStripEntries[i].mat.emissiveIntensity = baseStripIntensity;
    }

    // Streetlamps & warm light pools
    bulbMat.emissiveIntensity = lerp(0.15, 2.35, nightFactor);
    const glowVisible = nightFactor > 0.015;
    haloInst.visible = glowVisible;
    poolInst.visible = glowVisible;
    haloMat.opacity = lerp(0, 0.72, nightFactor);
    poolMat.opacity = lerp(0, 0.48, nightFactor);

    // Central Park fountain illumination
    waterMat.emissiveIntensity = lerp(0.14, 1.15, nightFactor);
    spireMat.emissiveIntensity = lerp(0.18, 1.25, nightFactor);
    dropletMat.emissiveIntensity = lerp(0.22, 1.4, nightFactor);
  }

  function getNightFactor() {
    return nightFactor;
  }

  // Pre-allocated scratch objects for zero-GC update(dt, elapsed)
  const _uMat = new THREE.Matrix4();
  const _uPos = new THREE.Vector3();
  const _uQuat = new THREE.Quaternion();
  const _uScale = new THREE.Vector3();
  const _uEuler = new THREE.Euler();

  function update(dt, elapsed) {
    const safeDt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0.016;
    internalElapsed += safeDt;
    const time = Number.isFinite(elapsed) ? elapsed : internalElapsed;

    // 1. Animate 48 Central Park fountain water droplets along parabolic arcs
    for (let i = 0; i < fountainDropletCount; i++) {
      const d = dropletStates[i];
      const u = (d.phase + time * d.speed) % 1;
      const r = lerp(d.r0, d.r1, u);
      // Smooth parabolic arc from y0 through yPeak to yEnd
      const linearY = lerp(d.y0, d.yEnd, u);
      const peakBoost = 4 * u * (1 - u) * (d.yPeak - 0.5 * (d.y0 + d.yEnd));
      const y = linearY + peakBoost;

      const s = d.baseScale * (0.45 + 0.75 * Math.sin(u * Math.PI));
      _uPos.set(Math.cos(d.angle) * r, y, Math.sin(d.angle) * r);
      _uEuler.set(time * 3.2 + i, d.angle, time * 2.1);
      _uQuat.setFromEuler(_uEuler);
      _uScale.set(s, s * 1.25, s);
      _uMat.compose(_uPos, _uQuat, _uScale);
      dropletMesh.setMatrixAt(i, _uMat);
    }
    dropletMesh.instanceMatrix.needsUpdate = true;

    // 2. Animate fountain rising spire & shimmering water ripple ring
    const spirePulse = 1 + 0.14 * Math.sin(time * 6.5) + 0.06 * Math.sin(time * 11.3);
    waterSpire.scale.set(1 + 0.06 * Math.cos(time * 5.2), spirePulse, 1 + 0.06 * Math.cos(time * 5.2));
    waterSpire.rotation.y = time * 1.4;

    const rippleCycle = (time * 0.65) % 1;
    const rippleScale = lerp(0.55, 3.05, rippleCycle);
    rippleRing.scale.set(rippleScale, rippleScale, 1);
    rippleMat.opacity = (1 - rippleCycle) * lerp(0.32, 0.58, nightFactor);

    // 3. Subtle neon sign pulse & cyber rooftop strip breath
    const pulseAmp = 0.03 + 0.13 * nightFactor;
    for (let i = 0; i < neonSignEntries.length; i++) {
      const entry = neonSignEntries[i];
      entry.mat.emissiveIntensity = baseNeonIntensity + Math.sin(time * 2.4 + entry.phase) * pulseAmp;
    }

    const stripAmp = 0.02 + 0.14 * nightFactor;
    for (let i = 0; i < cyberStripEntries.length; i++) {
      const entry = cyberStripEntries[i];
      entry.mat.emissiveIntensity = baseStripIntensity + Math.sin(time * 1.7 + entry.phase) * stripAmp;
    }

    // 4. Rooftop aviation beacon blink
    for (let i = 0; i < beaconEntries.length; i++) {
      const entry = beaconEntries[i];
      const blink = Math.sin(time * 3.6 + entry.phase) > 0.35 ? 1 : 0.12;
      entry.mat.emissiveIntensity = blink * lerp(0.65, 2.5, nightFactor);
    }
  }

  // Initialize daytime state and first droplet frame immediately
  setNightFactor(0);
  update(0, 0);

  if (scene) {
    scene.add(group);
  }

  const minimapData = {
    gridSize: CITY_CONFIG.GRID_SIZE,
    blockSize: CITY_CONFIG.BLOCK_SIZE,
    roadWidth: CITY_CONFIG.ROAD_WIDTH,
    cellPitch: CITY_CONFIG.CELL_PITCH,
    halfCity: CITY_CONFIG.HALF_CITY,
    roads: roadCoords,
    blocks: minimapBlocks,
  };

  return {
    group,
    colliders,
    minimapData,
    stats: {
      gridSize: CITY_CONFIG.GRID_SIZE,
      blockCount,
      buildingCount,
      shopCount,
      lampCount,
      treeCount,
      crosswalkCount,
      dashedLineCount,
      fountainDropletCount,
      hasCentralPark: true,
      hasFountain: true,
    },
    setNightFactor,
    getNightFactor,
    update,
  };
}
