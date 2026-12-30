import * as THREE from 'three';
import { VINYL_EDITIONS } from './config.js';

const _TEX_TAU = Math.PI * 2;
const _TEX_SIN_SIZE = 4096;
const _TEX_SIN_MASK = _TEX_SIN_SIZE - 1;
const _TEX_SIN_SCALE = _TEX_SIN_SIZE / _TEX_TAU;
let _texSinLut = null;

function _texEnsureSinLut() {
  if (_texSinLut) return _texSinLut;
  _texSinLut = new Float32Array(_TEX_SIN_SIZE);
  for (let i = 0; i < _TEX_SIN_SIZE; i++) {
    _texSinLut[i] = Math.sin((i / _TEX_SIN_SIZE) * _TEX_TAU);
  }
  return _texSinLut;
}

function _texFastSin(rad) {
  const lut = _texSinLut || _texEnsureSinLut();
  return lut[((rad * _TEX_SIN_SCALE) | 0) & _TEX_SIN_MASK];
}

function _texCreateRng(seed) {
  let state = seed >>> 0;
  return function _texRand() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function _texClamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function _texClampByte(v) {
  if (v <= 0) return 0;
  if (v >= 255) return 255;
  return (v + 0.5) | 0;
}

function _texSmoothstep(edge0, edge1, x) {
  const t = _texClamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function _texLerp(a, b, t) {
  return a + (b - a) * t;
}

function _texMakePeriodicGrid(sizeX, sizeY, rng) {
  const grid = new Float32Array(sizeX * sizeY);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rng();
  }
  return grid;
}

function _texPrepareAxis(pixelCount, freq) {
  const idx0 = new Int32Array(pixelCount);
  const idx1 = new Int32Array(pixelCount);
  const frac = new Float32Array(pixelCount);
  const mask = freq - 1;
  const step = freq / pixelCount;
  for (let i = 0; i < pixelCount; i++) {
    const pos = i * step;
    const i0 = pos | 0;
    const f = pos - i0;
    idx0[i] = i0 & mask;
    idx1[i] = (i0 + 1) & mask;
    frac[i] = f * f * (3 - 2 * f);
  }
  return { idx0, idx1, frac };
}

function _texCreateCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  return { canvas, ctx };
}

function _texDrawArcText(ctx, text, cx, cy, radius, centerAngle, maxArcSpan, isBottom) {
  const chars = Array.from(text);
  if (chars.length === 0) return;

  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const tracking = radius * 0.011;
  const totalWidth = widths.reduce((sum, w) => sum + w, 0) + tracking * Math.max(0, chars.length - 1);
  const naturalSpan = totalWidth / radius;
  const scale = naturalSpan > maxArcSpan ? maxArcSpan / naturalSpan : 1.0;
  const usedSpan = naturalSpan * scale;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  let cursor = -usedSpan * 0.5;
  for (let i = 0; i < chars.length; i++) {
    const chAngle = (widths[i] * scale) / radius;
    const mid = cursor + chAngle * 0.5;
    const theta = isBottom ? centerAngle - mid : centerAngle + mid;

    ctx.save();
    ctx.translate(cx + Math.cos(theta) * radius, cy + Math.sin(theta) * radius);
    ctx.rotate(isBottom ? theta - Math.PI * 0.5 : theta + Math.PI * 0.5);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();

    cursor += chAngle + (tracking * scale) / radius;
  }
  ctx.restore();
}

function _texDrawFittedText(ctx, text, x, y, maxWidth, fontWeight, baseSize, minSize, fontFamily) {
  let size = baseSize;
  ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  while (size > minSize && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
  }
  let output = text;
  if (ctx.measureText(output).width > maxWidth) {
    while (output.length > 3 && ctx.measureText(`${output}…`).width > maxWidth) {
      output = output.slice(0, -1);
    }
    output = `${output}…`;
  }
  ctx.fillText(output, x, y);
  return size;
}

function _texResolveEdition(editionOrConfig, customOverride) {
  let edition = VINYL_EDITIONS[0];
  let baseTheme = null;

  if (typeof editionOrConfig === 'string') {
    edition = VINYL_EDITIONS.find((e) => e.id === editionOrConfig) || VINYL_EDITIONS[0];
  } else if (editionOrConfig && typeof editionOrConfig === 'object') {
    if (editionOrConfig.labelTheme) {
      edition = editionOrConfig;
    } else if (editionOrConfig.bg && editionOrConfig.primary) {
      baseTheme = editionOrConfig;
    }
  }

  const theme = Object.assign({}, baseTheme || edition.labelTheme);
  if (customOverride && typeof customOverride === 'object') {
    const keys = ['albumTitle', 'artist', 'subtitle', 'catalog', 'bpmText', 'side'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (customOverride[k] !== undefined && customOverride[k] !== null && customOverride[k] !== '') {
        theme[k] = String(customOverride[k]);
      }
    }
  }

  return {
    editionId: edition.id || 'classic-black',
    theme,
  };
}

/**
 * Procedural offscreen <canvas> PBR texture generator for the 3D Vinyl Record Player.
 * Deterministic, fast (<250ms total), and zero external assets.
 */
export class TextureFactory {
  constructor(maxAnisotropy = 8) {
    this.maxAnisotropy = Math.max(1, Number(maxAnisotropy) || 8);
    this._textures = new Set();
    _texEnsureSinLut();
  }

  _registerTexture(canvas, options = {}) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = options.colorSpace !== undefined ? options.colorSpace : THREE.SRGBColorSpace;
    tex.wrapS = options.wrapS !== undefined ? options.wrapS : THREE.ClampToEdgeWrapping;
    tex.wrapT = options.wrapT !== undefined ? options.wrapT : THREE.ClampToEdgeWrapping;
    if (options.minFilter !== undefined) tex.minFilter = options.minFilter;
    if (options.magFilter !== undefined) tex.magFilter = options.magFilter;
    if (options.generateMipmaps !== undefined) tex.generateMipmaps = options.generateMipmaps;
    if (options.mapping !== undefined) tex.mapping = options.mapping;
    if (options.anisotropy !== false) {
      tex.anisotropy = this.maxAnisotropy;
    }
    tex.needsUpdate = true;
    this._textures.add(tex);
    return tex;
  }

  /**
   * 1. Rich warm dark walnut cabinet grain with cathedral arches, fine fibers,
   *    open pores, matching fiber bumpMap and satin lacquer roughnessMap (0.32-0.52).
   */
  createWalnutWoodMaps() {
    const size = 1024;
    const rng = _texCreateRng(197401);
    const { canvas: mapC, ctx: mapCtx } = _texCreateCanvas(size, size);
    const { canvas: bumpC, ctx: bumpCtx } = _texCreateCanvas(size, size);
    const { canvas: roughC, ctx: roughCtx } = _texCreateCanvas(size, size);

    const mapImg = mapCtx.createImageData(size, size);
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const mData = mapImg.data;
    const bData = bumpImg.data;
    const rData = roughImg.data;

    // Exact-period seamless value-noise grids (100% tileable in both U and V)
    const lowGrid = _texMakePeriodicGrid(4, 8, rng);
    const midGrid = _texMakePeriodicGrid(8, 32, rng);
    const fineGrid = _texMakePeriodicGrid(16, 128, rng);
    const poreGrid = _texMakePeriodicGrid(32, 128, rng);

    const lowX = _texPrepareAxis(size, 4);
    const lowY = _texPrepareAxis(size, 8);
    const midX = _texPrepareAxis(size, 8);
    const midY = _texPrepareAxis(size, 32);
    const fineX = _texPrepareAxis(size, 16);
    const fineY = _texPrepareAxis(size, 128);
    const poreX = _texPrepareAxis(size, 32);
    const poreY = _texPrepareAxis(size, 128);

    // Precompute horizontal u-terms for seamless cathedral arches
    const invSize = 1 / size;
    const du1Sq = new Float32Array(size);
    const du2Sq = new Float32Array(size);
    const archU = new Float32Array(size);
    const sinLut = _texSinLut;
    for (let x = 0; x < size; x++) {
      const u = x * invSize;
      const s1 = Math.sin(Math.PI * (u - 0.34));
      const s2 = Math.sin(Math.PI * (u - 0.82));
      du1Sq[x] = s1 * s1 * 0.20;
      du2Sq[x] = s2 * s2 * 0.24;
      archU[x] =
        0.08 * sinLut[(((u * _TEX_TAU + 0.5) * _TEX_SIN_SCALE) | 0) & _TEX_SIN_MASK] +
        0.035 * sinLut[(((u * 2 * _TEX_TAU + 2.1) * _TEX_SIN_SCALE) | 0) & _TEX_SIN_MASK];
    }

    // Color stops: espresso vein #281409 (40,20,9), mid walnut #4d2b16 (77,43,22), warm amber #7c4926 (124,73,38)
    for (let y = 0; y < size; y++) {
      const v = y * invSize;
      const sv1 = Math.sin(Math.PI * (v - 0.46));
      const sv2 = Math.sin(Math.PI * (v - 0.94));
      const dv1Sq = sv1 * sv1 * 2.15 + 0.004;
      const dv2Sq = sv2 * sv2 * 1.95 + 0.004;
      const rowOffset = y * size * 4;

      const ly0 = lowY.idx0[y] << 2;
      const ly1 = lowY.idx1[y] << 2;
      const lyf = lowY.frac[y];

      const my0 = midY.idx0[y] << 3;
      const my1 = midY.idx1[y] << 3;
      const myf = midY.frac[y];

      const fy0 = fineY.idx0[y] << 4;
      const fy1 = fineY.idx1[y] << 4;
      const fyf = fineY.frac[y];

      const py0 = poreY.idx0[y] << 5;
      const py1 = poreY.idx1[y] << 5;
      const pyf = poreY.frac[y];

      for (let x = 0; x < size; x++) {
        // Inline bilinear lookups on precomputed seamless axes
        const lx0 = lowX.idx0[x];
        const lx1 = lowX.idx1[x];
        const lxf = lowX.frac[x];
        const la = lowGrid[ly0 + lx0];
        const lb = lowGrid[ly0 + lx1];
        const lc = lowGrid[ly1 + lx0];
        const ld = lowGrid[ly1 + lx1];
        const nLow = la + (lb - la) * lxf + (lc - la + (la - lb - lc + ld) * lxf) * lyf;

        const mx0 = midX.idx0[x];
        const mx1 = midX.idx1[x];
        const mxf = midX.frac[x];
        const ma = midGrid[my0 + mx0];
        const mb = midGrid[my0 + mx1];
        const mc = midGrid[my1 + mx0];
        const md = midGrid[my1 + mx1];
        const nMid = ma + (mb - ma) * mxf + (mc - ma + (ma - mb - mc + md) * mxf) * myf;

        const fx0 = fineX.idx0[x];
        const fx1 = fineX.idx1[x];
        const fxf = fineX.frac[x];
        const fa = fineGrid[fy0 + fx0];
        const fb = fineGrid[fy0 + fx1];
        const fc = fineGrid[fy1 + fx0];
        const fd = fineGrid[fy1 + fx1];
        const nFine = fa + (fb - fa) * fxf + (fc - fa + (fa - fb - fc + fd) * fxf) * fyf;

        const px0 = poreX.idx0[x];
        const px1 = poreX.idx1[x];
        const pxf = poreX.frac[x];
        const pa = poreGrid[py0 + px0];
        const pb = poreGrid[py0 + px1];
        const pc = poreGrid[py1 + px0];
        const pd = poreGrid[py1 + px1];
        const nPore = pa + (pb - pa) * pxf + (pc - pa + (pa - pb - pc + pd) * pxf) * pyf;

        // Dual seamless cathedral loop fields
        const d1 = Math.sqrt(du1Sq[x] + dv1Sq);
        const d2 = Math.sqrt(du2Sq[x] + dv2Sq) * 1.06 + 0.08;
        const cathedral = d1 < d2 ? d1 : d2;
        const warp = (nLow - 0.5) * 0.28 + (nMid - 0.5) * 0.085 + archU[x];

        const ringPhase = (cathedral * 22.0 + warp * 14.0) * _TEX_SIN_SIZE;
        const rawRing = 0.5 + 0.5 * sinLut[(ringPhase | 0) & _TEX_SIN_MASK];
        const harmonic = 0.5 + 0.5 * sinLut[((ringPhase * 2.0 + 750) | 0) & _TEX_SIN_MASK];
        const ringTone = rawRing * 0.72 + harmonic * 0.28;

        // Sharp espresso dark grain veins (fast cubic instead of Math.pow)
        const invRing = 1.0 - rawRing;
        const veinStrength = invRing * invRing * invRing;

        // Macro heartwood tonal warmth variation
        const hwPhase = ((v + (nLow - 0.5) * 0.35) * 2.0 * _TEX_SIN_SIZE + 520) | 0;
        const heartwood = 0.5 + 0.5 * sinLut[hwPhase & _TEX_SIN_MASK];
        let tone = ringTone * 0.68 + heartwood * 0.24 + (nFine - 0.5) * 0.16;
        if (tone < 0) tone = 0;
        else if (tone > 1) tone = 1;

        // Interpolate #4d2b16 -> #7c4926 (warm amber walnut)
        let r = 77 + 52 * tone;
        let g = 43 + 33 * tone;
        let b = 22 + 18 * tone;

        // Blend dark espresso veins (#281409)
        const vMix = veinStrength * 0.78;
        r += (40 - r) * vMix;
        g += (20 - g) * vMix;
        b += (9 - b) * vMix;

        // Subtle fine longitudinal fiber striations
        const fiberDelta = (nFine - 0.5) * 16;
        r += fiberDelta;
        g += fiberDelta * 0.62;
        b += fiberDelta * 0.35;

        // Characteristic open walnut vessel pores (short dark streaks along grain)
        let poreDepth = 0;
        if (nPore > 0.76) {
          poreDepth = (nPore - 0.76) * 4.16;
          const pMix = poreDepth * 0.58;
          r += (30 - r) * pMix;
          g += (15 - g) * pMix;
          b += (7 - b) * pMix;
        }

        const idx = rowOffset + (x << 2);
        mData[idx] = r <= 0 ? 0 : r >= 255 ? 255 : (r + 0.5) | 0;
        mData[idx + 1] = g <= 0 ? 0 : g >= 255 ? 255 : (g + 0.5) | 0;
        mData[idx + 2] = b <= 0 ? 0 : b >= 255 ? 255 : (b + 0.5) | 0;
        mData[idx + 3] = 255;

        // Subtle fiber depth bump map
        const bv = 132 + (nFine - 0.5) * 34 - veinStrength * 24 - poreDepth * 58;
        const bumpVal = bv <= 0 ? 0 : bv >= 255 ? 255 : (bv + 0.5) | 0;
        bData[idx] = bumpVal;
        bData[idx + 1] = bumpVal;
        bData[idx + 2] = bumpVal;
        bData[idx + 3] = 255;

        // Satin hand-rubbed lacquer finish roughness (0.32 .. 0.52)
        let rough = 0.335 + veinStrength * 0.095 + (1 - tone) * 0.045 + poreDepth * 0.075 - (nFine - 0.5) * 0.025;
        if (rough < 0.32) rough = 0.32;
        else if (rough > 0.52) rough = 0.52;
        const roughByte = (rough * 255 + 0.5) | 0;
        rData[idx] = roughByte;
        rData[idx + 1] = roughByte;
        rData[idx + 2] = roughByte;
        rData[idx + 3] = 255;
      }
    }

    mapCtx.putImageData(mapImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);

    const commonWrap = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping };
    return {
      map: this._registerTexture(mapC, { ...commonWrap, colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(bumpC, { ...commonWrap, colorSpace: THREE.NoColorSpace }),
      roughnessMap: this._registerTexture(roughC, { ...commonWrap, colorSpace: THREE.NoColorSpace }),
    };
  }

  /**
   * 2. Warm dark espresso/walnut studio tabletop surface with subtle organic grain
   *    and soft warm center vignette.
   */
  createTabletopMaps() {
    const size = 1024;
    const rng = _texCreateRng(197402);
    const { canvas: mapC, ctx: mapCtx } = _texCreateCanvas(size, size);
    const { canvas: roughC, ctx: roughCtx } = _texCreateCanvas(size, size);

    const mapImg = mapCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const mData = mapImg.data;
    const rData = roughImg.data;

    const lowGrid = _texMakePeriodicGrid(4, 8, rng);
    const fineGrid = _texMakePeriodicGrid(16, 128, rng);
    const lowX = _texPrepareAxis(size, 4);
    const lowY = _texPrepareAxis(size, 8);
    const fineX = _texPrepareAxis(size, 16);
    const fineY = _texPrepareAxis(size, 128);
    const invSize = 1 / size;
    const sinLut = _texSinLut;

    for (let y = 0; y < size; y++) {
      const v = (y + 0.5) * invSize;
      const dv = v - 0.5;
      const dvSq = dv * dv;
      const rowOffset = y * size * 4;

      const ly0 = lowY.idx0[y] << 2;
      const ly1 = lowY.idx1[y] << 2;
      const lyf = lowY.frac[y];
      const fy0 = fineY.idx0[y] << 4;
      const fy1 = fineY.idx1[y] << 4;
      const fyf = fineY.frac[y];

      for (let x = 0; x < size; x++) {
        const du = (x + 0.5) * invSize - 0.5;
        const dist = Math.sqrt(du * du + dvSq);

        // Soft warm desk-lamp center vignette
        let vt = (dist - 0.14) * 2.5;
        if (vt < 0) vt = 0;
        else if (vt > 1) vt = 1;
        const vignette = 1.0 - vt * vt * (3 - 2 * vt) * 0.56;

        const lx0 = lowX.idx0[x];
        const lx1 = lowX.idx1[x];
        const lxf = lowX.frac[x];
        const la = lowGrid[ly0 + lx0];
        const lb = lowGrid[ly0 + lx1];
        const lc = lowGrid[ly1 + lx0];
        const ld = lowGrid[ly1 + lx1];
        const nLow = la + (lb - la) * lxf + (lc - la + (la - lb - lc + ld) * lxf) * lyf;

        const fx0 = fineX.idx0[x];
        const fx1 = fineX.idx1[x];
        const fxf = fineX.frac[x];
        const fa = fineGrid[fy0 + fx0];
        const fb = fineGrid[fy0 + fx1];
        const fc = fineGrid[fy1 + fx0];
        const fd = fineGrid[fy1 + fx1];
        const nFine = fa + (fb - fa) * fxf + (fc - fa + (fa - fb - fc + fd) * fxf) * fyf;

        // Calm, subtle dark espresso wood planks/grain
        const wPhase = ((v * 14.0 + (nLow - 0.5) * 1.45) * _TEX_SIN_SIZE) | 0;
        const wave = 0.5 + 0.5 * sinLut[wPhase & _TEX_SIN_MASK];
        const grain = wave * 0.55 + nFine * 0.3 + nLow * 0.15;

        // Warm dark espresso studio tones (#19100a edges -> #442b1c warm center)
        const baseR = (34 + 32 * grain) * vignette;
        const baseG = (22 + 21 * grain) * vignette;
        const baseB = (15 + 13 * grain) * vignette;

        const idx = rowOffset + (x << 2);
        mData[idx] = baseR <= 0 ? 0 : baseR >= 255 ? 255 : (baseR + 0.5) | 0;
        mData[idx + 1] = baseG <= 0 ? 0 : baseG >= 255 ? 255 : (baseG + 0.5) | 0;
        mData[idx + 2] = baseB <= 0 ? 0 : baseB >= 255 ? 255 : (baseB + 0.5) | 0;
        mData[idx + 3] = 255;

        // Satin-matte studio tabletop roughness (smoother warm center ~0.56 -> matte outer ~0.78)
        let rough = 0.76 - vignette * 0.16 + (1 - grain) * 0.08 + (nFine - 0.5) * 0.04;
        if (rough < 0.50) rough = 0.50;
        else if (rough > 0.84) rough = 0.84;
        const rb = (rough * 255 + 0.5) | 0;
        rData[idx] = rb;
        rData[idx + 1] = rb;
        rData[idx + 2] = rb;
        rData[idx + 3] = 255;
      }
    }

    mapCtx.putImageData(mapImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);

    return {
      map: this._registerTexture(mapC, { colorSpace: THREE.SRGBColorSpace }),
      roughnessMap: this._registerTexture(roughC, { colorSpace: THREE.NoColorSpace }),
    };
  }

  /**
   * 3. 1024x1024 radial lathe-brushed aluminum texture centered at (0.5, 0.5).
   */
  createBrushedAluminumMaps() {
    const size = 1024;
    const rng = _texCreateRng(197403);
    const { canvas: mapC, ctx: mapCtx } = _texCreateCanvas(size, size);
    const { canvas: bumpC, ctx: bumpCtx } = _texCreateCanvas(size, size);
    const { canvas: roughC, ctx: roughCtx } = _texCreateCanvas(size, size);

    const mapImg = mapCtx.createImageData(size, size);
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const mData = mapImg.data;
    const bData = bumpImg.data;
    const rData = roughImg.data;

    // Precompute high-res 1D radial lathe-turning profile (r in 0..0.75)
    const lutLen = 1536;
    const radialTone = new Float32Array(lutLen);
    const radialBump = new Float32Array(lutLen);
    const radialRough = new Float32Array(lutLen);

    let smoothWalk = 0;
    for (let i = 0; i < lutLen; i++) {
      const r = (i / lutLen) * 0.75;
      const fineScratch = (rng() - 0.5) * 0.65;
      smoothWalk = smoothWalk * 0.82 + (rng() - 0.5) * 0.36;
      const microLine = 0.5 * _texFastSin(r * 1180) + 0.3 * _texFastSin(r * 2140 + 1.3);
      const broadBand = 0.5 + 0.5 * _texFastSin(r * 42 + 0.7);
      const combined = fineScratch * 0.45 + microLine * 0.32 + smoothWalk * 0.45;

      radialTone[i] = _texClamp(0.81 + combined * 0.085 + (broadBand - 0.5) * 0.055, 0.66, 0.94);
      radialBump[i] = _texClamp(128 + combined * 52, 74, 182);
      radialRough[i] = _texClamp(0.28 - combined * 0.055 + (1 - broadBand) * 0.035, 0.20, 0.38);
    }

    const invSize = 1 / size;
    const rScale = (lutLen - 2) / 0.75;

    for (let y = 0; y < size; y++) {
      const dv = 0.5 - (y + 0.5) * invSize;
      const dvSq = dv * dv;
      const rowOffset = y * size * 4;

      for (let x = 0; x < size; x++) {
        const du = (x + 0.5) * invSize - 0.5;
        const r = Math.sqrt(du * du + dvSq);
        const fi = r * rScale;
        const i0 = fi | 0;
        const f = fi - i0;

        // Subtle machined directional sheen around circumference
        const sheen = r > 1e-4 ? ((du * du - dvSq) / (r * r)) * 0.028 : 0;

        const tone = _texLerp(radialTone[i0], radialTone[i0 + 1], f) + sheen;
        const bump = _texLerp(radialBump[i0], radialBump[i0 + 1], f);
        const rough = _texLerp(radialRough[i0], radialRough[i0 + 1], f);

        // Warm champagne-silver machined aluminum
        const idx = rowOffset + (x << 2);
        mData[idx] = _texClampByte(tone * 244);
        mData[idx + 1] = _texClampByte(tone * 240);
        mData[idx + 2] = _texClampByte(tone * 233);
        mData[idx + 3] = 255;

        const bb = _texClampByte(bump);
        bData[idx] = bb;
        bData[idx + 1] = bb;
        bData[idx + 2] = bb;
        bData[idx + 3] = 255;

        const rb = _texClampByte(rough * 255);
        rData[idx] = rb;
        rData[idx + 1] = rb;
        rData[idx + 2] = rb;
        rData[idx + 3] = 255;
      }
    }

    mapCtx.putImageData(mapImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);

    return {
      map: this._registerTexture(mapC, { colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(bumpC, { colorSpace: THREE.NoColorSpace }),
      roughnessMap: this._registerTexture(roughC, { colorSpace: THREE.NoColorSpace }),
    };
  }

  /**
   * 4. 1024x1024 matte dark charcoal audiophile platter mat (#1c1b1c)
   *    with crisp concentric anti-static resonance rings.
   */
  createRubberMatMaps() {
    const size = 1024;
    const rng = _texCreateRng(197404);
    const { canvas: mapC, ctx: mapCtx } = _texCreateCanvas(size, size);
    const { canvas: bumpC, ctx: bumpCtx } = _texCreateCanvas(size, size);

    const mapImg = mapCtx.createImageData(size, size);
    const bumpImg = bumpCtx.createImageData(size, size);
    const mData = mapImg.data;
    const bData = bumpImg.data;

    // Precompute crisp concentric anti-static rib profile
    const lutLen = 1024;
    const ribHeight = new Float32Array(lutLen);
    const ribShade = new Float32Array(lutLen);
    const ribCenters = [0.088, 0.168, 0.238, 0.312, 0.386, 0.456];
    const ribWidths = [0.009, 0.008, 0.0085, 0.0085, 0.0085, 0.010];

    for (let i = 0; i < lutLen; i++) {
      const r = (i / lutLen) * 0.72;
      let h = 0.0;
      let shade = 0.0;

      // Label recessed inner well (r < 0.165)
      if (r < 0.165) {
        h -= 0.18;
        shade -= 0.05;
      }

      // Outer molded anti-static lip
      if (r > 0.482 && r < 0.498) {
        const t = (r - 0.482) / 0.016;
        const lip = Math.sin(t * Math.PI);
        h += lip * 0.45;
        shade += lip * 0.14;
      }

      // Concentric raised resonance rings flanked by crisp micro-channels
      for (let k = 0; k < ribCenters.length; k++) {
        const d = Math.abs(r - ribCenters[k]);
        const w = ribWidths[k];
        if (d < w * 2.2) {
          if (d < w) {
            const crest = Math.cos((d / w) * Math.PI * 0.5);
            const raised = crest * crest;
            h += raised * 0.75;
            shade += raised * 0.16;
          } else {
            const groove = 1.0 - (d - w) / (w * 1.2);
            const recess = Math.sin(groove * Math.PI);
            h -= recess * 0.32;
            shade -= recess * 0.14;
          }
        }
      }

      ribHeight[i] = h;
      ribShade[i] = shade;
    }

    // Fine rubber stipple grid
    const stipple = _texMakePeriodicGrid(128, 128, rng);
    const invSize = 1 / size;
    const rScale = (lutLen - 2) / 0.72;

    for (let y = 0; y < size; y++) {
      const dv = 0.5 - (y + 0.5) * invSize;
      const dvSq = dv * dv;
      const rowOffset = y * size * 4;
      const sy = (y * 0.75) & 127;

      for (let x = 0; x < size; x++) {
        const du = (x + 0.5) * invSize - 0.5;
        const r = Math.sqrt(du * du + dvSq);
        const fi = r * rScale;
        const i0 = fi | 0;
        const f = fi - i0;

        const h = _texLerp(ribHeight[i0], ribHeight[i0 + 1], f);
        const shade = _texLerp(ribShade[i0], ribShade[i0 + 1], f);

        const sx = (x * 0.75) & 127;
        const grain = (stipple[(sy << 7) + sx] - 0.5) * 6.5;

        // Matte charcoal #1c1b1c (28, 27, 28)
        const base = 28 + shade * 38 + grain;
        const idx = rowOffset + (x << 2);
        mData[idx] = _texClampByte(base);
        mData[idx + 1] = _texClampByte(base - 1);
        mData[idx + 2] = _texClampByte(base);
        mData[idx + 3] = 255;

        const bumpVal = _texClampByte(126 + h * 76 + grain * 2.2);
        bData[idx] = bumpVal;
        bData[idx + 1] = bumpVal;
        bData[idx + 2] = bumpVal;
        bData[idx + 3] = 255;
      }
    }

    mapCtx.putImageData(mapImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);

    return {
      map: this._registerTexture(mapC, { colorSpace: THREE.SRGBColorSpace }),
      bumpMap: this._registerTexture(bumpC, { colorSpace: THREE.NoColorSpace }),
    };
  }

  /**
   * 5. 2048x128 seamless horizontal strobe dot rim strip (Technics SL-1200 inspired).
   */
  createStrobeStripMap() {
    const w = 2048;
    const h = 128;
    const { canvas, ctx } = _texCreateCanvas(w, h);

    // Base dark machined charcoal-silver recessed trough
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0.0, '#c8c3ba');
    bgGrad.addColorStop(0.075, '#7e7a74');
    bgGrad.addColorStop(0.095, '#19191c');
    bgGrad.addColorStop(0.28, '#26262a');
    bgGrad.addColorStop(0.55, '#2d2d32');
    bgGrad.addColorStop(0.84, '#1b1b1f');
    bgGrad.addColorStop(0.91, '#7a7670');
    bgGrad.addColorStop(1.0, '#bdb8af');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal lathe lines along the recessed strip
    ctx.fillStyle = 'rgba(255, 250, 240, 0.035)';
    for (let y = 14; y < h - 14; y += 3) {
      ctx.fillRect(0, y, w, 1);
    }

    // Crisp recessed edge bevel lines
    ctx.fillStyle = 'rgba(255, 248, 235, 0.35)';
    ctx.fillRect(0, 9, w, 1.5);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 11, w, 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, h - 13, w, 2);
    ctx.fillStyle = 'rgba(255, 248, 235, 0.30)';
    ctx.fillRect(0, h - 10, w, 1.5);

    // 4 precision rows of circular raised metallic strobe speed dots (integer counts for seamless wrap)
    const rows = [
      { y: 27, count: 64, radius: 5.8 },   // 45 RPM / +6% sparse larger dots
      { y: 54, count: 80, radius: 8.4 },   // 33⅓ RPM nominal bold primary strobe row
      { y: 82, count: 104, radius: 4.9 },  // +3.3% pitch fine reference row
      { y: 103, count: 128, radius: 4.0 }, // -3.3% pitch fine reference row
    ];

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const step = w / row.count;
      const rad = row.radius;

      // Pre-render one metallic beveled dot onto a tiny stamp canvas for blazing speed & identical crispness
      const pad = Math.ceil(rad + 4);
      const stampSize = pad * 2;
      const { canvas: stamp, ctx: sCtx } = _texCreateCanvas(stampSize, stampSize);

      // Dark machined recess ring under dot
      sCtx.beginPath();
      sCtx.arc(pad, pad + 0.7, rad + 1.4, 0, _TEX_TAU);
      sCtx.fillStyle = 'rgba(6, 6, 8, 0.78)';
      sCtx.fill();

      // Metallic beveled dome body (catches warm orange strobe lamp)
      const dotGrad = sCtx.createRadialGradient(
        pad - rad * 0.28,
        pad - rad * 0.32,
        rad * 0.08,
        pad,
        pad,
        rad
      );
      dotGrad.addColorStop(0.0, '#ffffff');
      dotGrad.addColorStop(0.32, '#f0ece4');
      dotGrad.addColorStop(0.68, '#bbb5aa');
      dotGrad.addColorStop(0.92, '#7d7870');
      dotGrad.addColorStop(1.0, '#4f4c47');

      sCtx.beginPath();
      sCtx.arc(pad, pad, rad, 0, _TEX_TAU);
      sCtx.fillStyle = dotGrad;
      sCtx.fill();

      // Specular bright upper bevel rim
      sCtx.beginPath();
      sCtx.arc(pad, pad, rad - 0.6, Math.PI * 1.05, Math.PI * 1.95);
      sCtx.strokeStyle = 'rgba(255, 253, 245, 0.75)';
      sCtx.lineWidth = 1.1;
      sCtx.stroke();

      for (let i = 0; i < row.count; i++) {
        const cx = (i + 0.5) * step;
        ctx.drawImage(stamp, cx - pad, row.y - pad);
      }
    }

    return this._registerTexture(canvas, {
      colorSpace: THREE.SRGBColorSpace,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
    });
  }

  /**
   * 6. 1024x1024 vinyl micro-groove PBR textures:
   *    normalMap, bumpMap, roughnessMap, and circular tangent anisotropyMap
   *    for the iconic butterfly/bowtie anisotropic reflection.
   */
  createVinylGrooveMaps() {
    const size = 1024;
    const { canvas: normC, ctx: normCtx } = _texCreateCanvas(size, size);
    const { canvas: bumpC, ctx: bumpCtx } = _texCreateCanvas(size, size);
    const { canvas: roughC, ctx: roughCtx } = _texCreateCanvas(size, size);
    const { canvas: anisoC, ctx: anisoCtx } = _texCreateCanvas(size, size);

    const normImg = normCtx.createImageData(size, size);
    const bumpImg = bumpCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const anisoImg = anisoCtx.createImageData(size, size);

    const nData = normImg.data;
    const bData = bumpImg.data;
    const rData = roughImg.data;
    const aData = anisoImg.data;

    // Precompute high-precision 1D radial tables (r in 0..0.72)
    const lutLen = 2048;
    const rMax = 0.72;
    const lutHeight = new Float32Array(lutLen);
    const lutSlope = new Float32Array(lutLen);
    const lutRough = new Float32Array(lutLen);
    const lutAniso = new Float32Array(lutLen);

    // 3 crisp silent track-gap rings dividing the playable area (0.205..0.482) into 4 distinct LP tracks
    const trackGaps = [0.275, 0.348, 0.415];
    const gapHalfWidth = 0.0040;
    const gapEdge = 0.0014;

    for (let i = 0; i < lutLen; i++) {
      const r = (i / (lutLen - 1)) * rMax;

      if (r < 0.168) {
        // Inner label region (smooth)
        lutHeight[i] = 0.0;
        lutSlope[i] = 0.0;
        lutRough[i] = 0.42;
        lutAniso[i] = 0.0;
        continue;
      }

      if (r < 0.205) {
        // Glossy dead-wax run-out area with subtle lock groove near r=0.175
        const lockDist = Math.abs(r - 0.176);
        let h = 0.0;
        let dh = 0.0;
        if (lockDist < 0.003) {
          const ph = (r - 0.176) * 1050;
          const env = Math.cos((lockDist / 0.003) * Math.PI * 0.5);
          h = Math.sin(ph) * 0.18 * env;
          dh = Math.cos(ph) * 0.08 * env;
        } else {
          // Very faint sparse run-out shimmer
          h = Math.sin(r * 520) * 0.04;
          dh = Math.cos(r * 520) * 0.015;
        }
        lutHeight[i] = h;
        lutSlope[i] = dh;
        lutRough[i] = 0.14;
        lutAniso[i] = 0.22;
        continue;
      }

      if (r > 0.482) {
        // Smooth glossy outer lead-in rim with subtle lip bevel
        const leadFade = 1.0 - _texSmoothstep(0.482, 0.489, r);
        const h = Math.sin(r * 1650) * 0.12 * leadFade;
        const dh = Math.cos(r * 1650) * 0.045 * leadFade;
        lutHeight[i] = h;
        lutSlope[i] = dh;
        lutRough[i] = _texLerp(0.15, 0.18, _texSmoothstep(0.482, 0.498, r));
        lutAniso[i] = 0.30;
        continue;
      }

      // Playable 4-track music zone (0.205 .. 0.482)
      const innerEntry = _texSmoothstep(0.205, 0.209, r);
      const outerEntry = 1.0 - _texSmoothstep(0.478, 0.482, r);
      let grooveMask = innerEntry * outerEntry;

      // Carve 3 crisp silent track-gap bands
      let gapFactor = 0.0;
      for (let g = 0; g < trackGaps.length; g++) {
        const d = Math.abs(r - trackGaps[g]);
        const inGap = 1.0 - _texSmoothstep(gapHalfWidth - gapEdge, gapHalfWidth + gapEdge, d);
        if (inGap > gapFactor) gapFactor = inGap;
      }
      grooveMask *= 1.0 - gapFactor * 0.94;

      // Distinct musical dynamic profile across each of the 4 tracks (quiet intros / full choruses)
      let trackIdx = 0;
      if (r > 0.415) trackIdx = 3;
      else if (r > 0.348) trackIdx = 2;
      else if (r > 0.275) trackIdx = 1;

      const trackPhase = r * (85 + trackIdx * 19) + trackIdx * 1.7;
      const musicDyn = 0.5 + 0.32 * Math.sin(trackPhase) + 0.18 * Math.sin(r * 240 + trackIdx * 2.3);
      const densityMod = 0.74 + 0.26 * musicDyn;

      // High-frequency concentric micro-grooves + subtle harmonic groove modulation
      // Primary 1650 rad/unit (~3.9px/cycle) + harmonic 2460 rad/unit (~2.6px/cycle) stay crisp and alias-free
      const f1 = 1650;
      const f2 = 2460;
      const f3 = 860;
      const hRaw =
        0.60 * Math.sin(r * f1) +
        0.28 * Math.sin(r * f2 + 0.85 + 0.35 * Math.sin(r * 95)) +
        0.14 * Math.sin(r * f3 + 1.9);

      // Analytical radial derivative normalized to tasteful tangent-space normal tilt (~0.30 max)
      const dhRaw =
        0.60 * f1 * Math.cos(r * f1) +
        0.28 * f2 * Math.cos(r * f2 + 0.85 + 0.35 * Math.sin(r * 95)) +
        0.14 * f3 * Math.cos(r * f3 + 1.9);

      const amp = grooveMask * densityMod;
      lutHeight[i] = hRaw * amp;
      lutSlope[i] = dhRaw * 0.000185 * amp;

      // Roughness: smooth glossy (~0.14) in track gaps, micro-textured (0.26..0.34) in music bands
      const trackRough = 0.26 + 0.08 * musicDyn;
      lutRough[i] = _texLerp(0.14, trackRough, grooveMask);

      // Anisotropy strength: ~0.96 with organic radial modulation in tracks, 0.28 in silent gaps
      const trackAniso = _texClamp(0.92 + 0.065 * musicDyn, 0.88, 0.99);
      lutAniso[i] = _texLerp(0.28, trackAniso, grooveMask);
    }

    const invSize = 1 / size;
    const rScale = (lutLen - 2) / rMax;

    for (let y = 0; y < size; y++) {
      // Canvas y=0 is top; with default flipY=true, UV v = 1 - y/size -> dv = 0.5 - y/size
      const dv = 0.5 - (y + 0.5) * invSize;
      const dvSq = dv * dv;
      const rowOffset = y * size * 4;

      for (let x = 0; x < size; x++) {
        const du = (x + 0.5) * invSize - 0.5;
        const r = Math.sqrt(du * du + dvSq);
        const fi = r * rScale;
        const i0 = fi | 0;
        const f = fi - i0;

        const height = _texLerp(lutHeight[i0], lutHeight[i0 + 1], f);
        const slope = _texLerp(lutSlope[i0], lutSlope[i0 + 1], f);
        const rough = _texLerp(lutRough[i0], lutRough[i0 + 1], f);
        const strength = _texLerp(lutAniso[i0], lutAniso[i0 + 1], f);

        let rx = 1;
        let ry = 0;
        if (r > 1e-6) {
          const invR = 1 / r;
          rx = du * invR;
          ry = dv * invR;
        }

        // Tangent-space normal along radial slope (-dh/du, -dh/dv, 1)
        let nx = -slope * rx;
        let ny = -slope * ry;
        let nz = 1.0;
        const invNLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        nx *= invNLen;
        ny *= invNLen;
        nz *= invNLen;

        // Unit circular groove tangent vector: tx = -dv/r = -ry, ty = du/r = rx
        const tx = -ry;
        const ty = rx;

        const idx = rowOffset + (x << 2);

        nData[idx] = _texClampByte((nx * 0.5 + 0.5) * 255);
        nData[idx + 1] = _texClampByte((ny * 0.5 + 0.5) * 255);
        nData[idx + 2] = _texClampByte((nz * 0.5 + 0.5) * 255);
        nData[idx + 3] = 255;

        const bVal = _texClampByte(128 + height * 92);
        bData[idx] = bVal;
        bData[idx + 1] = bVal;
        bData[idx + 2] = bVal;
        bData[idx + 3] = 255;

        const rVal = _texClampByte(rough * 255);
        rData[idx] = rVal;
        rData[idx + 1] = rVal;
        rData[idx + 2] = rVal;
        rData[idx + 3] = 255;

        aData[idx] = _texClampByte((tx * 0.5 + 0.5) * 255);
        aData[idx + 1] = _texClampByte((ty * 0.5 + 0.5) * 255);
        aData[idx + 2] = _texClampByte(strength * 255);
        aData[idx + 3] = 255;
      }
    }

    normCtx.putImageData(normImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    anisoCtx.putImageData(anisoImg, 0, 0);

    return {
      normalMap: this._registerTexture(normC, { colorSpace: THREE.NoColorSpace }),
      bumpMap: this._registerTexture(bumpC, { colorSpace: THREE.NoColorSpace }),
      roughnessMap: this._registerTexture(roughC, { colorSpace: THREE.NoColorSpace }),
      anisotropyMap: this._registerTexture(anisoC, {
        colorSpace: THREE.NoColorSpace,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        generateMipmaps: false,
      }),
    };
  }

  /**
   * 7. 1024x1024 vintage uncoated-paper vinyl record label with distinct mid-century
   *    art direction per edition and optional customOverride for local audio files.
   */
  createRecordLabelTexture(editionOrConfig, customOverride = null) {
    const size = 1024;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const radius = size * 0.496;
    const { editionId, theme } = _texResolveEdition(editionOrConfig, customOverride);
    const rng = _texCreateRng(
      editionId === 'translucent-amber' ? 197408 : editionId === 'cream-ivory' ? 197409 : 197407
    );

    const { canvas, ctx } = _texCreateCanvas(size, size);
    const serifFont = 'Georgia, "Times New Roman", serif';
    const sansFont = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
    const monoFont = 'Consolas, "Courier New", monospace';

    // Circular clip
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, _TEX_TAU);
    ctx.clip();

    // Base fill
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, size, size);

    // Distinct mid-century artistic layout per edition
    if (editionId === 'translucent-amber') {
      this._drawAmberLabelArt(ctx, cx, cy, radius, theme, serifFont, sansFont);
    } else if (editionId === 'cream-ivory') {
      this._drawCreamLabelArt(ctx, cx, cy, radius, theme, serifFont, sansFont);
    } else {
      this._drawClassicLabelArt(ctx, cx, cy, radius, theme, serifFont, sansFont);
    }

    // Subtle uncoated paper fiber & speckle tactile texture overlay
    for (let i = 0; i < 1600; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const alpha = 0.025 + rng() * 0.04;
      ctx.fillStyle = rng() > 0.5 ? `rgba(255, 246, 226, ${alpha})` : `rgba(28, 18, 10, ${alpha})`;
      ctx.fillRect(px, py, 1 + rng() * 1.8, 1 + rng() * 1.8);
    }
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 220; i++) {
      const px = rng() * size;
      const py = rng() * size;
      const ang = rng() * _TEX_TAU;
      const len = 4 + rng() * 10;
      ctx.strokeStyle = rng() > 0.45 ? 'rgba(255, 244, 222, 0.04)' : 'rgba(24, 15, 8, 0.045)';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len);
      ctx.stroke();
    }

    // Typography palette depending on dark vs light edition
    const isDarkBg = editionId === 'translucent-amber';
    const isSageBg = editionId === 'cream-ivory';
    const rimInk = isDarkBg ? theme.primary : isSageBg ? theme.primary : theme.secondary;
    const mainTitleInk = isDarkBg ? theme.secondary : isSageBg ? theme.primary : theme.secondary;
    const subInk = isDarkBg ? theme.primary : isSageBg ? theme.accent : theme.primary;
    const sideInk = isDarkBg ? theme.secondary : isSageBg ? theme.primary : theme.secondary;

    // Fine outer framing rules
    ctx.strokeStyle = rimInk;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.945, 0, _TEX_TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.845, 0, _TEX_TAU);
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    // Curved arc rim typography
    ctx.fillStyle = isDarkBg ? theme.primary : isSageBg ? theme.primary : '#f6ead3';
    ctx.font = `700 20px ${sansFont}`;
    _texDrawArcText(
      ctx,
      'AURELIA HIGH FIDELITY · LONG PLAYING MICROGROOVE',
      cx,
      cy,
      radius * 0.892,
      -Math.PI * 0.5,
      Math.PI * 0.84,
      false
    );

    ctx.fillStyle = rimInk;
    ctx.font = `600 17px ${sansFont}`;
    _texDrawArcText(
      ctx,
      'ALL RIGHTS RESERVED · ANALOG MASTERING',
      cx,
      cy,
      radius * 0.895,
      Math.PI * 0.5,
      Math.PI * 0.72,
      true
    );

    // Side & Catalog badges flanking the central spindle
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Left badge: SIDE A + RPM
    ctx.fillStyle = sideInk;
    ctx.font = `700 26px ${sansFont}`;
    ctx.fillText(theme.side || 'SIDE A', cx - 238, cy - 12);
    ctx.fillStyle = subInk;
    ctx.font = `600 18px ${monoFont}`;
    _texDrawFittedText(ctx, theme.bpmText || '33⅓ RPM · HI-FI', cx - 238, cy + 20, 178, '600', 18, 12, monoFont);

    // Right badge: Catalog number
    ctx.fillStyle = sideInk;
    ctx.font = `700 20px ${monoFont}`;
    _texDrawFittedText(ctx, theme.catalog || 'AUR-001 · STEREO', cx + 238, cy - 10, 185, '700', 20, 13, monoFont);
    ctx.fillStyle = subInk;
    ctx.font = `700 16px ${sansFont}`;
    ctx.fillText('180G AUDIOPHILE', cx + 238, cy + 20);

    // Lower hemisphere: Album Title, Artist, optional Subtitle
    ctx.fillStyle = mainTitleInk;
    const titleText = String(theme.albumTitle || 'MIDNIGHT WALNUT').toUpperCase();
    _texDrawFittedText(ctx, titleText, cx, cy + 165, 620, '700', 48, 26, serifFont);

    // Decorative short rule under album title
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 110, cy + 205);
    ctx.lineTo(cx + 110, cy + 205);
    ctx.stroke();

    ctx.fillStyle = subInk;
    const artistText = String(theme.artist || 'AURELIA QUARTET').toUpperCase();
    _texDrawFittedText(ctx, artistText, cx, cy + 244, 540, '700', 29, 18, sansFont);

    if (theme.subtitle) {
      ctx.fillStyle = mainTitleInk;
      ctx.globalAlpha = 0.78;
      _texDrawFittedText(ctx, String(theme.subtitle), cx, cy + 286, 460, '500', 20, 14, sansFont);
      ctx.globalAlpha = 1.0;
    }

    // Authentic vintage pressing plant "deep groove" embossed ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.305, 0, _TEX_TAU);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.305 + 3, 0, _TEX_TAU);
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Soft outer paper vignette
    const vig = ctx.createRadialGradient(cx, cy, radius * 0.65, cx, cy, radius);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(18,10,5,0.22)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, size, size);

    // Central spindle hole press ring & dark aperture
    const holeR = radius * 0.072;
    ctx.beginPath();
    ctx.arc(cx, cy, holeR + 9, 0, _TEX_TAU);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.lineWidth = 5;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, holeR, 0, _TEX_TAU);
    ctx.fillStyle = '#141110';
    ctx.fill();

    ctx.restore();

    return this._registerTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
  }

  _drawClassicLabelArt(ctx, cx, cy, radius, theme, serifFont, sansFont) {
    // Upper bold crimson split hemisphere (Blue Note / Verve inspired)
    ctx.fillStyle = theme.primary;
    ctx.fillRect(0, 0, cx * 2, cy - 58);

    // Subtle warm radial glow in crimson upper field
    const topGlow = ctx.createRadialGradient(cx, cy - 220, 30, cx, cy - 220, 340);
    topGlow.addColorStop(0, 'rgba(240, 160, 100, 0.16)');
    topGlow.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, cx * 2, cy - 58);

    // Bold obsidian & brushed-gold equatorial divider belt
    ctx.fillStyle = theme.secondary;
    ctx.fillRect(0, cy - 66, cx * 2, 16);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(0, cy - 50, cx * 2, 7);

    // Golden crescent & mid-century concentric hi-fi crest in upper field
    const crestY = cy - 248;
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, crestY, 68, 0, _TEX_TAU);
    ctx.stroke();

    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(cx - 4, crestY, 42, 0, _TEX_TAU);
    ctx.fill();
    ctx.fillStyle = theme.primary;
    ctx.beginPath();
    ctx.arc(cx + 15, crestY - 9, 34, 0, _TEX_TAU);
    ctx.fill();

    // Small 4-point vintage star beside crescent
    ctx.fillStyle = '#f5e7cb';
    ctx.beginPath();
    const sx = cx + 21;
    const sy = crestY - 11;
    ctx.moveTo(sx, sy - 11);
    ctx.quadraticCurveTo(sx, sy, sx + 11, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy + 11);
    ctx.quadraticCurveTo(sx, sy, sx - 11, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy - 11);
    ctx.fill();
    ctx.restore();

    // Imprint brand banner in upper crimson hemisphere
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f6ead3';
    ctx.font = `700 52px ${serifFont}`;
    ctx.fillText('A U R E L I A', cx, cy - 130);
    ctx.fillStyle = theme.accent;
    ctx.font = `700 17px ${sansFont}`;
    ctx.fillText('ANALOG ATELIER · STEREO', cx, cy - 92);

    // Crisp horizontal rules flanking the spindle hole
    ctx.strokeStyle = theme.secondary;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 380, cy + 56);
    ctx.lineTo(cx - 105, cy + 56);
    ctx.moveTo(cx + 105, cy + 56);
    ctx.lineTo(cx + 380, cy + 56);
    ctx.stroke();
    ctx.globalAlpha = 1.0;
  }

  _drawAmberLabelArt(ctx, cx, cy, radius, theme, serifFont, sansFont) {
    // Rich espresso-black radial gradient
    const bgGrad = ctx.createRadialGradient(cx, cy - 80, 40, cx, cy, radius);
    bgGrad.addColorStop(0, '#322018');
    bgGrad.addColorStop(0.6, theme.bg);
    bgGrad.addColorStop(1, '#160d09');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cx * 2, cy * 2);

    // Warm copper-amber recessed lower radial halo (smoothly blends to bottom rim)
    ctx.save();
    const lowerGlow = ctx.createRadialGradient(cx, cy + 250, 20, cx, cy + 250, 340);
    lowerGlow.addColorStop(0, 'rgba(180, 94, 42, 0.34)');
    lowerGlow.addColorStop(0.55, 'rgba(156, 78, 36, 0.16)');
    lowerGlow.addColorStop(1, 'rgba(156, 78, 36, 0.0)');
    ctx.fillStyle = lowerGlow;
    ctx.fillRect(0, 0, cx * 2, cy * 2);
    ctx.restore();

    // Gold-foil orbital Kyoto jazz moon rings
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 2.2;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.72, -Math.PI * 0.85, -Math.PI * 0.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.67, Math.PI * 0.18, Math.PI * 0.82);
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    // Minimalist golden botanical arches & full harvest moon in upper field
    const moonY = cy - 236;
    const moonGrad = ctx.createRadialGradient(cx - 10, moonY - 10, 6, cx, moonY, 54);
    moonGrad.addColorStop(0, '#fce4a6');
    moonGrad.addColorStop(0.65, theme.primary);
    moonGrad.addColorStop(1, '#b57622');
    ctx.fillStyle = moonGrad;
    ctx.beginPath();
    ctx.arc(cx, moonY, 50, 0, _TEX_TAU);
    ctx.fill();

    // Delicate gold-foil botanical leaf arcs flanking moon
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 2;
    for (let dir = -1; dir <= 1; dir += 2) {
      ctx.beginPath();
      ctx.moveTo(cx + dir * 70, moonY + 26);
      ctx.quadraticCurveTo(cx + dir * 135, moonY - 12, cx + dir * 185, moonY + 14);
      ctx.stroke();

      for (let k = 0; k < 3; k++) {
        const lx = cx + dir * (95 + k * 32);
        const ly = moonY + 8 - k * 4;
        ctx.beginPath();
        ctx.ellipse(lx, ly - 10, 12, 5, dir * (-0.45 + k * 0.12), 0, _TEX_TAU);
        ctx.stroke();
      }
    }

    // Gold-foil brand lettering
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.primary;
    ctx.font = `700 46px ${serifFont}`;
    ctx.fillText('A U R E L I A', cx, cy - 128);
    ctx.fillStyle = theme.secondary;
    ctx.globalAlpha = 0.78;
    ctx.font = `600 16px ${sansFont}`;
    ctx.fillText('KYOTO AMBER PRESSING · GOLD FOIL', cx, cy - 90);
    ctx.globalAlpha = 1.0;

    // Fine gold diamonds flanking spindle
    ctx.fillStyle = theme.primary;
    for (let dir = -1; dir <= 1; dir += 2) {
      const dx = cx + dir * 135;
      ctx.beginPath();
      ctx.moveTo(dx, cy - 7);
      ctx.lineTo(dx + 7, cy);
      ctx.lineTo(dx, cy + 7);
      ctx.lineTo(dx - 7, cy);
      ctx.closePath();
      ctx.fill();
    }
  }

  _drawCreamLabelArt(ctx, cx, cy, radius, theme, serifFont, sansFont) {
    // Warm sage-green background with soft organic gradient
    const sageGrad = ctx.createRadialGradient(cx, cy - 120, 40, cx, cy, radius);
    sageGrad.addColorStop(0, '#5d7a61');
    sageGrad.addColorStop(0.75, theme.bg);
    sageGrad.addColorStop(1, '#3b503e');
    ctx.fillStyle = sageGrad;
    ctx.fillRect(0, 0, cx * 2, cy * 2);

    // Layered minimalist geometric cream & terracotta Bauhaus arches (framed cleanly above lettering)
    ctx.save();
    ctx.strokeStyle = theme.primary;
    ctx.lineWidth = 20;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.arc(cx, cy - 45, 296, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();

    ctx.strokeStyle = theme.secondary;
    ctx.lineWidth = 17;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.arc(cx, cy - 58, 224, Math.PI * 1.13, Math.PI * 1.87);
    ctx.stroke();

    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 7;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(cx, cy - 58, 195, Math.PI * 1.16, Math.PI * 1.84);
    ctx.stroke();

    // Warm cream-terracotta lower pill backdrop behind title
    ctx.fillStyle = theme.secondary;
    ctx.globalAlpha = 0.22;
    const rx = cx - 280;
    const ry = cy + 112;
    const rw = 560;
    const rh = 190;
    const rr = 95;
    ctx.beginPath();
    ctx.moveTo(rx + rr, ry);
    ctx.lineTo(rx + rw - rr, ry);
    ctx.arc(rx + rw - rr, ry + rr, rr, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.lineTo(rx + rr, ry + rh);
    ctx.arc(rx + rr, ry + rr, rr, Math.PI * 0.5, Math.PI * 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Minimalist terracotta & sand-gold sun emblem at top
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(cx, cy - 216, 35, 0, _TEX_TAU);
    ctx.fill();
    ctx.fillStyle = theme.secondary;
    ctx.beginPath();
    ctx.arc(cx, cy - 216, 19, 0, _TEX_TAU);
    ctx.fill();

    // Editorial imprint lettering
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.primary;
    ctx.font = `700 46px ${serifFont}`;
    ctx.fillText('A U R E L I A', cx, cy - 118);
    ctx.fillStyle = theme.accent;
    ctx.font = `700 16px ${sansFont}`;
    ctx.fillText('WARM ANALOG EDITIONS · SERIES III', cx, cy - 82);
  }

  /**
   * 8. Hardware deck engraved plates & legends:
   *    'brand' | 'volumeScale' | 'powerPlate' | 'rpmPlate'
   */
  createDeckLegendTexture(kind) {
    const serifFont = 'Georgia, "Times New Roman", serif';
    const sansFont = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

    if (kind === 'volumeScale') {
      const size = 512;
      const cx = size * 0.5;
      const cy = size * 0.5;
      const { canvas, ctx } = _texCreateCanvas(size, size);
      ctx.clearRect(0, 0, size, size);

      // Subtle engraved brushed-gold guide arc (-135° to +135° from 12 o'clock)
      const startDeg = -135;
      const endDeg = 135;
      const toRad = (deg) => ((deg - 90) * Math.PI) / 180;

      ctx.save();
      ctx.shadowColor = 'rgba(10, 6, 3, 0.72)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1.5;

      // Fine inner brushed-gold guide arc
      ctx.strokeStyle = 'rgba(218, 182, 108, 0.52)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 152, toRad(startDeg), toRad(endDeg));
      ctx.stroke();

      // 21 precision radial ticks spanning -135° to +135°
      const totalTicks = 21;
      for (let i = 0; i < totalTicks; i++) {
        const deg = startDeg + (i / (totalTicks - 1)) * (endDeg - startDeg);
        const rad = toRad(deg);
        const isMajor = i % 5 === 0;
        const isMid = i === 10;

        const rInner = isMajor ? 156 : 162;
        const rOuter = isMid ? 198 : isMajor ? 192 : 181;

        ctx.strokeStyle = isMajor ? '#ecd090' : '#c9a65d';
        ctx.lineWidth = isMid ? 4.8 : isMajor ? 3.8 : 2.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
        ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
        ctx.stroke();
      }

      // Crisp MIN, VOLUME, MAX labels
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ecd194';

      ctx.font = `700 26px ${sansFont}`;
      const minRad = toRad(-136);
      ctx.fillText('MIN', cx + Math.cos(minRad) * 224, cy + Math.sin(minRad) * 224 + 8);

      const maxRad = toRad(136);
      ctx.fillText('MAX', cx + Math.cos(maxRad) * 224, cy + Math.sin(maxRad) * 224 + 8);

      ctx.fillStyle = '#dfc07c';
      ctx.font = `700 28px ${sansFont}`;
      ctx.fillText('VOLUME', cx, cy + 206);

      ctx.restore();
      return this._registerTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
    }

    if (kind === 'powerPlate' || kind === 'rpmPlate') {
      const size = 256;
      const { canvas, ctx } = _texCreateCanvas(size, size);
      const rng = _texCreateRng(kind === 'powerPlate' ? 197411 : 197412);

      // Brushed dark-bronze switch bezel plate
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, '#3d2f23');
      grad.addColorStop(0.45, '#2b2017');
      grad.addColorStop(1, '#1e1610');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Horizontal metallic micro-brush streaks
      for (let i = 0; i < 180; i++) {
        const y = rng() * size;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(245, 215, 155, 0.035)' : 'rgba(0, 0, 0, 0.07)';
        ctx.fillRect(0, y, size, 1.2);
      }

      // Outer brass chamfer border
      ctx.strokeStyle = '#c8a35c';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, size - 20, size - 20);
      ctx.strokeStyle = 'rgba(255, 232, 180, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(16, 16, size - 32, size - 32);

      // Tiny corner rivets
      const corners = [
        [24, 24],
        [size - 24, 24],
        [24, size - 24],
        [size - 24, size - 24],
      ];
      for (let i = 0; i < corners.length; i++) {
        this._drawBrassRivet(ctx, corners[i][0], corners[i][1], 5.5);
      }

      // Recessed center switch aperture marker
      ctx.fillStyle = '#120d09';
      ctx.beginPath();
      ctx.arc(size * 0.5, size * 0.54, 26, 0, _TEX_TAU);
      ctx.fill();
      ctx.strokeStyle = '#9e7e44';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Engraved gold typography
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 2;
      ctx.shadowOffsetY = 1;

      if (kind === 'powerPlate') {
        ctx.fillStyle = '#ebd095';
        ctx.font = `700 22px ${sansFont}`;
        ctx.fillText('POWER / PLAY', size * 0.5, 44);

        ctx.fillStyle = '#f2d99f';
        ctx.font = `700 22px ${sansFont}`;
        ctx.fillText('ON', size * 0.5, 86);

        // Tiny amber indicator dot beside ON
        ctx.fillStyle = '#f29a3e';
        ctx.beginPath();
        ctx.arc(size * 0.5 + 34, 86, 4.2, 0, _TEX_TAU);
        ctx.fill();

        ctx.fillStyle = '#bca16a';
        ctx.font = `700 21px ${sansFont}`;
        ctx.fillText('OFF', size * 0.5, 210);
      } else {
        ctx.fillStyle = '#ebd095';
        ctx.font = `700 23px ${sansFont}`;
        ctx.fillText('SPEED', size * 0.5, 44);

        ctx.fillStyle = '#f2d99f';
        ctx.font = `700 25px ${sansFont}`;
        ctx.fillText('33⅓', size * 0.5, 86);

        ctx.fillStyle = '#dfc180';
        ctx.font = `700 25px ${sansFont}`;
        ctx.fillText('45', size * 0.5, 210);
      }

      return this._registerTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
    }

    // Default: 'brand' (512x160 brushed brass vintage hi-fi nameplate)
    const w = 512;
    const h = 160;
    const { canvas, ctx } = _texCreateCanvas(w, h);
    const rng = _texCreateRng(197410);

    // Horizontal brushed champagne-brass plate base
    const plateGrad = ctx.createLinearGradient(0, 0, w, h);
    plateGrad.addColorStop(0.0, '#b58d43');
    plateGrad.addColorStop(0.32, '#e3c57b');
    plateGrad.addColorStop(0.58, '#c7a054');
    plateGrad.addColorStop(0.84, '#e0c074');
    plateGrad.addColorStop(1.0, '#9e7835');
    ctx.fillStyle = plateGrad;
    ctx.fillRect(0, 0, w, h);

    // Fine horizontal brushed brass lines
    for (let i = 0; i < 240; i++) {
      const y = rng() * h;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 248, 220, 0.09)' : 'rgba(62, 40, 12, 0.08)';
      ctx.fillRect(0, y, w, 1);
    }

    // Beveled dark bronze outer & inner frame
    ctx.strokeStyle = '#3b260d';
    ctx.lineWidth = 6;
    ctx.strokeRect(5, 5, w - 10, h - 10);

    ctx.strokeStyle = 'rgba(255, 245, 210, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 10, w - 20, h - 20);

    ctx.strokeStyle = '#3a240c';
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, w - 32, h - 32);

    // Tiny metallic corner rivets
    this._drawBrassRivet(ctx, 28, 28, 6);
    this._drawBrassRivet(ctx, w - 28, 28, 6);
    this._drawBrassRivet(ctx, 28, h - 28, 6);
    this._drawBrassRivet(ctx, w - 28, h - 28, 6);

    // Engraved dark espresso typography with subtle embossed highlight
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(255, 244, 210, 0.48)';
    ctx.font = `700 42px ${serifFont}`;
    ctx.fillText('AURELIA · AP-74', w * 0.5, 64.5);

    ctx.fillStyle = '#241508';
    ctx.fillText('AURELIA · AP-74', w * 0.5, 63);

    // Hairline engraved divider
    ctx.fillStyle = '#3d250d';
    ctx.fillRect(88, 92, w - 176, 1.8);

    ctx.fillStyle = 'rgba(255, 244, 210, 0.42)';
    ctx.font = `700 17px ${sansFont}`;
    ctx.fillText('DIRECT DRIVE STEREO TURNTABLE', w * 0.5, 117.2);

    ctx.fillStyle = '#2d1b0a';
    ctx.fillText('DIRECT DRIVE STEREO TURNTABLE', w * 0.5, 116);

    return this._registerTexture(canvas, { colorSpace: THREE.SRGBColorSpace });
  }

  _drawBrassRivet(ctx, x, y, r) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y + 0.8, r + 1.2, 0, _TEX_TAU);
    ctx.fillStyle = 'rgba(20, 12, 4, 0.65)';
    ctx.fill();

    const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
    g.addColorStop(0, '#fff3cc');
    g.addColorStop(0.55, '#c9a050');
    g.addColorStop(1, '#59401a');
    ctx.beginPath();
    ctx.arc(x, y, r, 0, _TEX_TAU);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }

  /**
   * 9. 1024x512 equirectangular warm cozy tungsten studio environment map
   *    designed for PMREMGenerator.fromEquirectangular(tex).
   */
  createWarmEnvEquirectTexture() {
    const w = 1024;
    const h = 512;
    const { canvas, ctx } = _texCreateCanvas(w, h);

    // Base warm dark walnut/charcoal studio room vertical gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0.0, '#17100b');   // Dark ceiling zenith
    skyGrad.addColorStop(0.28, '#23160e');  // Upper warm wall
    skyGrad.addColorStop(0.49, '#2e1c11');  // Warm horizon
    skyGrad.addColorStop(0.53, '#3c2314');  // Cozy mahogany tabletop bounce
    skyGrad.addColorStop(0.74, '#24140b');  // Lower studio shadow
    skyGrad.addColorStop(1.0, '#120a06');   // Nadir
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    const drawWrappedGlow = (cx, cy, rx, ry, stops) => {
      for (let shift = -w; shift <= w; shift += w) {
        const px = cx + shift;
        if (px + rx < 0 || px - rx > w) continue;
        ctx.save();
        ctx.translate(px, cy);
        ctx.scale(1, ry / rx);
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        for (let i = 0; i < stops.length; i++) {
          grad.addColorStop(stops[i][0], stops[i][1]);
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, _TEX_TAU);
        ctx.fill();
        ctx.restore();
      }
    };

    ctx.globalCompositeOperation = 'lighter';

    // Primary warm tungsten desk-lamp softbox (overhead-front-left, matching key spotlight)
    drawWrappedGlow(235, 114, 195, 110, [
      [0.0, 'rgba(255, 245, 222, 0.96)'],
      [0.22, 'rgba(255, 226, 172, 0.78)'],
      [0.52, 'rgba(255, 186, 104, 0.36)'],
      [1.0, 'rgba(255, 150, 60, 0.0)'],
    ]);
    // Crisp hot tungsten filament softbox core for dazzling tonearm & butterfly vinyl specular
    drawWrappedGlow(235, 108, 72, 44, [
      [0.0, 'rgba(255, 250, 236, 1.0)'],
      [0.45, 'rgba(255, 236, 192, 0.85)'],
      [1.0, 'rgba(255, 194, 112, 0.0)'],
    ]);

    // Opposite-right warm amber studio window fill glow (#d98b4c)
    drawWrappedGlow(735, 178, 220, 125, [
      [0.0, 'rgba(240, 172, 108, 0.68)'],
      [0.35, 'rgba(217, 139, 76, 0.42)'],
      [0.72, 'rgba(155, 86, 38, 0.16)'],
      [1.0, 'rgba(120, 60, 20, 0.0)'],
    ]);

    // Secondary high warm back-rim reflector (completes symmetrical dual-wing butterfly shimmer)
    drawWrappedGlow(748, 104, 125, 62, [
      [0.0, 'rgba(255, 234, 194, 0.72)'],
      [0.42, 'rgba(232, 162, 92, 0.32)'],
      [1.0, 'rgba(180, 105, 45, 0.0)'],
    ]);

    // Subtle warm vertical rim strips for crisp metallic reflections on S-tonearm & aluminum rim
    const strips = [
      { x: 468, y: 185, rw: 26, rh: 150, alpha: 0.24 },
      { x: 965, y: 195, rw: 30, rh: 135, alpha: 0.22 },
      { x: 75, y: 205, rw: 22, rh: 120, alpha: 0.18 },
    ];
    for (let i = 0; i < strips.length; i++) {
      const s = strips[i];
      drawWrappedGlow(s.x, s.y, s.rw * 2.2, s.rh * 0.65, [
        [0.0, `rgba(255, 212, 152, ${s.alpha})`],
        [0.5, `rgba(218, 140, 74, ${s.alpha * 0.45})`],
        [1.0, 'rgba(180, 96, 36, 0.0)'],
      ]);
    }

    // Cozy warm mahogany tabletop lower bounce pool
    drawWrappedGlow(300, 355, 340, 120, [
      [0.0, 'rgba(148, 78, 36, 0.24)'],
      [0.6, 'rgba(92, 46, 20, 0.10)'],
      [1.0, 'rgba(40, 20, 8, 0.0)'],
    ]);

    ctx.globalCompositeOperation = 'source-over';

    return this._registerTexture(canvas, {
      colorSpace: THREE.SRGBColorSpace,
      mapping: THREE.EquirectangularReflectionMapping,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.ClampToEdgeWrapping,
      anisotropy: false,
    });
  }

  /**
   * 10. Cleanly dispose all textures generated by this TextureFactory instance.
   */
  dispose() {
    for (const tex of this._textures) {
      if (tex && typeof tex.dispose === 'function') {
        tex.dispose();
      }
    }
    this._textures.clear();
  }
}
