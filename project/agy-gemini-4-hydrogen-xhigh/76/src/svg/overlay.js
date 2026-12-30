/**
 * Synchronized 2D Architectural SVG Graphic & Kinetic Vector Layer.
 * Pre-allocates SVG DOM nodes and updates geometry deterministically every frame
 * in exact screen alignment with 3D projected anchors from B200Scene.
 */

import { CHAPTER_RANGES, clamp01, mix } from '../chapters.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

export class SvgArtOverlay {
  constructor(svgRoot) {
    this.svg = svgRoot;
    this.svg.innerHTML = '';
    this.W = 0;
    this.H = 0;

    // 1. Swiss Architectural Frame & Continuous Scale Ruler
    this.gFrame = el('g', { stroke: 'rgba(239,242,236,0.16)', 'stroke-width': '1', fill: 'none' }, this.svg);
    this.frameRect = el('rect', { x: 28, y: 24, width: 1384, height: 852, 'stroke-opacity': '0.32' }, this.gFrame);
    this.cornerCrosses = [];
    for (let i = 0; i < 4; i++) {
      const h = el('line', { stroke: '#9ef05a', 'stroke-opacity': '0.55' }, this.gFrame);
      const v = el('line', { stroke: '#9ef05a', 'stroke-opacity': '0.55' }, this.gFrame);
      this.cornerCrosses.push({ h, v });
    }

    // Continuous Scale Ruler (top-right margin, cleanly inside frame)
    this.gScale = el('g', { transform: 'translate(1100, 44)' }, this.svg);
    this.scaleTicks = [];
    for (let i = 0; i <= 16; i++) {
      const h = i % 4 === 0 ? 11 : 6;
      const line = el('line', {
        x1: i * 16, y1: 0, x2: i * 16, y2: h,
        stroke: i % 4 === 0 ? '#9ef05a' : 'rgba(239,242,236,0.35)',
        'stroke-width': i % 4 === 0 ? '1.4' : '1',
      }, this.gScale);
      this.scaleTicks.push(line);
    }
    this.scaleLabel = el('text', {
      x: 256, y: 26,
      'text-anchor': 'end',
      fill: '#a8b3aa',
      'font-family': '"Noto Sans Mono CJK SC", monospace',
      'font-size': '12',
      'letter-spacing': '2',
    }, this.gScale);

    // 2. Projected Dual-Die Seam, City Floorplan & HBM Trace Overlay (Ch 1-3, Ch 8)
    this.gSilicon = el('g', { fill: 'none', opacity: '0' }, this.svg);
    this.seamAxis = el('line', {
      stroke: '#9ef05a',
      'stroke-width': '1.6',
      'stroke-dasharray': '8 6',
      'stroke-opacity': '0.85',
    }, this.gSilicon);
    this.seamWaves = [];
    for (let i = 0; i < 6; i++) {
      const path = el('path', {
        stroke: i % 2 === 0 ? '#9ef05a' : '#d89d58',
        'stroke-width': '1.5',
        'stroke-dasharray': '18 22',
        'stroke-opacity': '0.78',
      }, this.gSilicon);
      this.seamWaves.push(path);
    }
    this.hbmTracePaths = [];
    for (let i = 0; i < 8; i++) {
      const path = el('path', {
        stroke: i < 4 ? '#5cc8e6' : '#d89d58',
        'stroke-width': '1.3',
        'stroke-dasharray': '12 16',
        'stroke-opacity': '0.68',
      }, this.gSilicon);
      this.hbmTracePaths.push(path);
    }
    this.dieReticleL = el('rect', { stroke: 'rgba(216,157,88,0.45)', 'stroke-width': '1', rx: 2 }, this.gSilicon);
    this.dieReticleR = el('rect', { stroke: 'rgba(158,240,90,0.45)', 'stroke-width': '1', rx: 2 }, this.gSilicon);

    // 3. Chapter 4 Micro-Scaling Block Matrix & Optical Loupe
    this.gQuant = el('g', { fill: 'none', opacity: '0' }, this.svg);
    this.quantCells = [];
    const cols = 8, rows = 5;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const rect = el('rect', {
          stroke: 'rgba(158,240,90,0.32)',
          'stroke-width': '1',
        }, this.gQuant);
        const tick = el('line', {
          stroke: '#d89d58',
          'stroke-width': '2',
        }, this.gQuant);
        this.quantCells.push({ rect, tick, r, c, idx: r * cols + c });
      }
    }

    this.gLoupe = el('g', { fill: 'none', opacity: '0' }, this.svg);
    this.loupeOuter = el('circle', { r: 150, stroke: '#9ef05a', 'stroke-width': '1.5', 'stroke-dasharray': '6 6' }, this.gLoupe);
    this.loupeInner = el('circle', { r: 132, stroke: 'rgba(216,157,88,0.65)', 'stroke-width': '1' }, this.gLoupe);
    this.loupeCross = el('path', { stroke: '#9ef05a', 'stroke-width': '1', 'stroke-opacity': '0.7' }, this.gLoupe);

    // 4. Chapter 5 Kinetic Tensor Loom Lattice & Decomposed AI Inference Glyph Paths
    this.gLoom = el('g', { fill: 'none', opacity: '0' }, this.svg);
    this.loomLines = [];
    for (let i = 0; i < 16; i++) {
      const l = el('line', {
        stroke: i < 8 ? 'rgba(216,157,88,0.55)' : 'rgba(158,240,90,0.55)',
        'stroke-width': '1.1',
      }, this.gLoom);
      this.loomLines.push(l);
    }
    this.loomRing = el('circle', { r: 120, stroke: 'rgba(239,242,236,0.28)', 'stroke-dasharray': '4 8' }, this.gLoom);
    this.inferencePaths = [];
    for (let i = 0; i < 6; i++) {
      const p = el('path', {
        stroke: i % 2 === 0 ? '#9ef05a' : '#f2c88c',
        'stroke-width': '1.8',
        'stroke-dasharray': '40 18',
      }, this.gLoom);
      this.inferencePaths.push(p);
    }
    this.inferenceGlyph = el('text', {
      fill: '#f2c88c',
      'font-family': '"Noto Serif CJK SC", serif',
      'font-size': '32',
      'text-anchor': 'middle',
      'letter-spacing': '6',
    }, this.gLoom);
    this.inferenceGlyph.textContent = '思 · 维';

    this.outputStar = el('polygon', {
      stroke: '#9ef05a',
      'stroke-width': '1.8',
      fill: 'rgba(158,240,90,0.08)',
    }, this.gLoom);

    // 5. Chapter 6 & 7 Isometric Rack Architectural Elevation & Thermal Lines
    this.gRack = el('g', { fill: 'none', opacity: '0' }, this.svg);
    this.rackAxis = el('line', { stroke: 'rgba(239,242,236,0.24)', 'stroke-dasharray': '5 5' }, this.gRack);
    this.rackBracket = el('path', { stroke: '#d89d58', 'stroke-width': '1.4' }, this.gRack);
    this.thermalVecCold = el('path', { stroke: '#5cc8e6', 'stroke-width': '1.8', 'stroke-dasharray': '14 10' }, this.gRack);
    this.thermalVecWarm = el('path', { stroke: '#ef7c52', 'stroke-width': '1.8', 'stroke-dasharray': '14 10' }, this.gRack);

    // 6. Section Cutaway Beam Reticle
    this.gCut = el('g', { fill: 'none', opacity: '0' }, this.svg);
    this.cutLine = el('line', { stroke: '#9ef05a', 'stroke-width': '1.8', 'stroke-dasharray': '10 6' }, this.gCut);
    this.cutTag = el('text', {
      fill: '#9ef05a',
      'font-family': '"Noto Sans Mono CJK SC", monospace',
      'font-size': '13',
      'letter-spacing': '2',
    }, this.gCut);
    this.cutTag.textContent = 'SECTION X-X′';

    // 7. Pointer Magnetic Crosshair
    this.gPtr = el('g', { fill: 'none', opacity: '0.5' }, this.svg);
    this.ptrCircle = el('circle', { r: 18, stroke: 'rgba(158,240,90,0.45)', 'stroke-width': '1' }, this.gPtr);
    this.ptrDot = el('circle', { r: 2.2, fill: '#9ef05a' }, this.gPtr);

    this.resize(1440, 900);
  }

  resize(vw, vh) {
    const w = Math.max(320, Math.round(vw));
    const h = Math.max(240, Math.round(vh));
    if (this.W === w && this.H === h && this.svg.getAttribute('viewBox')) return;
    this.W = w;
    this.H = h;
    this.svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

    const padX = Math.round(w * 0.022);
    const padY = Math.round(h * 0.026);
    this.frameRect.setAttribute('x', padX);
    this.frameRect.setAttribute('y', padY);
    this.frameRect.setAttribute('width', w - padX * 2);
    this.frameRect.setAttribute('height', h - padY * 2);

    const pts = [[padX, padY], [w - padX, padY], [padX, h - padY], [w - padX, h - padY]];
    pts.forEach(([cx, cy], idx) => {
      const c = this.cornerCrosses[idx];
      c.h.setAttribute('x1', cx - 10); c.h.setAttribute('y1', cy);
      c.h.setAttribute('x2', cx + 10); c.h.setAttribute('y2', cy);
      c.v.setAttribute('x1', cx); c.v.setAttribute('y1', cy - 10);
      c.v.setAttribute('x2', cx); c.v.setAttribute('y2', cy + 10);
    });

    this.gScale.setAttribute('transform', `translate(${w - padX - 270}, ${padY + 18})`);

    // Reposition micro-scaling grid cells relative to viewport
    const cellW = (w / 32) * 2;
    const cellH = (h / 18) * 2;
    const offX = (w / 32) * 10;
    const offY = (h / 18) * 4;
    for (const cell of this.quantCells) {
      cell.bx = offX + cell.c * cellW;
      cell.by = offY + cell.r * cellH;
      cell.cellW = cellW;
      cell.cellH = cellH;
      cell.rect.setAttribute('x', cell.bx.toFixed(1));
      cell.rect.setAttribute('y', cell.by.toFixed(1));
      cell.rect.setAttribute('width', cellW.toFixed(1));
      cell.rect.setAttribute('height', cellH.toFixed(1));
      cell.tick.setAttribute('x1', (cell.bx + 6).toFixed(1));
      cell.tick.setAttribute('y1', (cell.by + cellH - 8).toFixed(1));
      cell.tick.setAttribute('y2', (cell.by + cellH - 8).toFixed(1));
    }

    const lr = Math.round(h * 0.165);
    this.loupeOuter.setAttribute('r', lr + 14);
    this.loupeInner.setAttribute('r', lr);
  }

  update(state, anchors) {
    const { u, animTime, weights, pointer, cutaway, lensActive } = state;
    const toX = (nx) => nx * this.W;
    const toY = (ny) => ny * this.H;

    // 1. Scale Ruler & Chapter Label
    const activeIdx = state.activeChapter;
    const ch = CHAPTER_RANGES[activeIdx];
    this.scaleLabel.textContent = `${ch.code} // ${ch.scaleText}`;
    const tickShift = (u * 260) % 16;
    for (let i = 0; i < this.scaleTicks.length; i++) {
      const tx = i * 16 - tickShift;
      this.scaleTicks[i].setAttribute('x1', tx.toFixed(1));
      this.scaleTicks[i].setAttribute('x2', tx.toFixed(1));
    }

    // 2. Dual-Die Seam, City Reticles & HBM Data Traces
    const siliconVis = clamp01((weights.seamGlow + weights.dataFlow + weights.city * 0.6) * weights.chipFocus);
    this.gSilicon.setAttribute('opacity', (siliconVis * 0.92).toFixed(3));
    if (siliconVis > 0.01 && anchors.seamTop.visible && anchors.seamBottom.visible) {
      const sx0 = toX(anchors.seamTop.x), sy0 = toY(anchors.seamTop.y);
      const sx1 = toX(anchors.seamBottom.x), sy1 = toY(anchors.seamBottom.y);
      this.seamAxis.setAttribute('x1', sx0.toFixed(1));
      this.seamAxis.setAttribute('y1', sy0.toFixed(1));
      this.seamAxis.setAttribute('x2', sx1.toFixed(1));
      this.seamAxis.setAttribute('y2', sy1.toFixed(1));

      const lx = toX(anchors.dieLeft.x), ly = toY(anchors.dieLeft.y);
      const rx = toX(anchors.dieRight.x), ry = toY(anchors.dieRight.y);
      const halfSpan = Math.max(40, Math.abs(rx - lx) * 0.44);
      const halfH = Math.max(60, Math.abs(sy1 - sy0) * 0.46);

      this.dieReticleL.setAttribute('x', (lx - halfSpan).toFixed(1));
      this.dieReticleL.setAttribute('y', (ly - halfH).toFixed(1));
      this.dieReticleL.setAttribute('width', (halfSpan * 2).toFixed(1));
      this.dieReticleL.setAttribute('height', (halfH * 2).toFixed(1));

      this.dieReticleR.setAttribute('x', (rx - halfSpan).toFixed(1));
      this.dieReticleR.setAttribute('y', (ry - halfH).toFixed(1));
      this.dieReticleR.setAttribute('width', (halfSpan * 2).toFixed(1));
      this.dieReticleR.setAttribute('height', (halfH * 2).toFixed(1));

      // Waveguide arcs crossing NV-HBI seam
      for (let i = 0; i < this.seamWaves.length; i++) {
        const frac = (i + 1) / (this.seamWaves.length + 1);
        const mx = mix(sx0, sx1, frac);
        const my = mix(sy0, sy1, frac);
        const span = Math.max(36, Math.abs(rx - lx) * 0.55);
        const arch = (i % 2 === 0 ? -1 : 1) * (16 + i * 4);
        this.seamWaves[i].setAttribute('d', `M ${(mx - span).toFixed(1)} ${my.toFixed(1)} Q ${mx.toFixed(1)} ${(my + arch).toFixed(1)} ${(mx + span).toFixed(1)} ${my.toFixed(1)}`);
        this.seamWaves[i].setAttribute('stroke-dashoffset', (-animTime * (65 + i * 12)).toFixed(1));
      }

      // HBM -> Die trace guides (Ch 3 focus)
      const hlx = toX(anchors.hbmLeft.x), hly = toY(anchors.hbmLeft.y);
      const hrx = toX(anchors.hbmRight.x), hry = toY(anchors.hbmRight.y);
      for (let i = 0; i < 8; i++) {
        const isRight = i >= 4;
        const lane = ((i % 4) - 1.5) * 44;
        const xStart = isRight ? hrx : hlx;
        const yStart = (isRight ? hry : hly) + lane;
        const xEnd = isRight ? rx : lx;
        const yEnd = (isRight ? ry : ly) + lane * 0.72;
        const midX = (xStart + xEnd) * 0.5;
        this.hbmTracePaths[i].setAttribute('d', `M ${xStart.toFixed(1)} ${yStart.toFixed(1)} C ${midX.toFixed(1)} ${yStart.toFixed(1)}, ${midX.toFixed(1)} ${yEnd.toFixed(1)}, ${xEnd.toFixed(1)} ${yEnd.toFixed(1)}`);
        this.hbmTracePaths[i].setAttribute('stroke-dashoffset', (-animTime * 95 * (isRight ? 1 : -1)).toFixed(1));
        this.hbmTracePaths[i].setAttribute('stroke-opacity', (0.15 + weights.dataFlow * 0.78).toFixed(3));
      }
    }

    // 3. Chapter 4 Micro-Scaling Grid & Optical Loupe
    const qOp = clamp01(weights.microReveal * 0.95);
    this.gQuant.setAttribute('opacity', qOp.toFixed(3));
    if (qOp > 0.01) {
      for (const cell of this.quantCells) {
        const amp = 0.25 + 0.75 * Math.abs(Math.sin(animTime * 1.4 + cell.idx * 0.7));
        const barW = (cell.cellW - 14) * mix(0.2, amp, weights.microReveal);
        cell.tick.setAttribute('x2', (cell.bx + 6 + barW).toFixed(1));
      }
    }

    const sc = this.H / 1080;

    this.gLoupe.setAttribute('opacity', lensActive ? '0.92' : '0');
    if (lensActive) {
      const px = toX(pointer.x), py = toY(pointer.y);
      const rIn = Math.round(this.H * 0.165);
      const rOut = rIn + 24 * sc;
      this.gLoupe.setAttribute('transform', `translate(${px.toFixed(1)}, ${py.toFixed(1)})`);
      this.loupeOuter.setAttribute('stroke-dashoffset', (animTime * 22).toFixed(1));
      this.loupeCross.setAttribute('d', `M ${(-rOut).toFixed(0)} 0 L ${(-rIn).toFixed(0)} 0 M ${rIn.toFixed(0)} 0 L ${rOut.toFixed(0)} 0 M 0 ${(-rOut).toFixed(0)} L 0 ${(-rIn).toFixed(0)} M 0 ${rIn.toFixed(0)} L 0 ${rOut.toFixed(0)}`);
    }

    // 4. Chapter 5 Kinetic Tensor Loom Moire & AI Inference SVG Paths
    const loomOp = clamp01(weights.loom);
    this.gLoom.setAttribute('opacity', (loomOp * 0.9).toFixed(3));
    if (loomOp > 0.01 && anchors.loomCenter.visible) {
      const cx = toX(anchors.loomCenter.x);
      const cy = toY(anchors.loomCenter.y);
      const span = 210 * sc * loomOp;
      for (let i = 0; i < 8; i++) {
        const off = ((i + 0.5) / 8 - 0.5) * span * 2;
        const rot = Math.sin(animTime * 1.2 + i * 0.4) * 14 * sc * loomOp;
        this.loomLines[i].setAttribute('x1', (cx - span).toFixed(1));
        this.loomLines[i].setAttribute('y1', (cy + off + rot).toFixed(1));
        this.loomLines[i].setAttribute('x2', (cx + span).toFixed(1));
        this.loomLines[i].setAttribute('y2', (cy + off - rot).toFixed(1));
        this.loomLines[i + 8].setAttribute('x1', (cx + off - rot).toFixed(1));
        this.loomLines[i + 8].setAttribute('y1', (cy - span).toFixed(1));
        this.loomLines[i + 8].setAttribute('x2', (cx + off + rot).toFixed(1));
        this.loomLines[i + 8].setAttribute('y2', (cy + span).toFixed(1));
      }
      this.loomRing.setAttribute('cx', cx.toFixed(1));
      this.loomRing.setAttribute('cy', cy.toFixed(1));
      this.loomRing.setAttribute('r', (span * 0.95).toFixed(1));

      const infOp = clamp01(weights.inference);
      this.inferenceGlyph.setAttribute('x', (cx - 320 * sc).toFixed(1));
      this.inferenceGlyph.setAttribute('y', (cy - 10 * sc).toFixed(1));
      this.inferenceGlyph.setAttribute('font-size', (32 * sc).toFixed(1));
      this.inferenceGlyph.setAttribute('opacity', infOp.toFixed(3));

      for (let i = 0; i < this.inferencePaths.length; i++) {
        const dy = (i - 2.5) * 40 * sc;
        const x0 = cx - 270 * sc;
        const x1 = cx + 270 * sc;
        const y0 = cy + dy * 0.45;
        const y1 = cy + dy * 0.3;
        const waveY = cy + Math.sin(animTime * 2.2 + i) * 70 * sc * infOp;
        this.inferencePaths[i].setAttribute('d', `M ${x0.toFixed(1)} ${y0.toFixed(1)} Q ${cx.toFixed(1)} ${waveY.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`);
        this.inferencePaths[i].setAttribute('stroke-dashoffset', (-animTime * 110).toFixed(1));
        this.inferencePaths[i].setAttribute('opacity', infOp.toFixed(3));
      }

      const starPts = [];
      const rOuter = 42 * sc * infOp;
      const rInner = 17 * sc * infOp;
      const sx = cx + 310 * sc, sy = cy;
      for (let p = 0; p < 12; p++) {
        const a = (p / 12) * Math.PI * 2 + animTime * 0.6;
        const rad = p % 2 === 0 ? rOuter : rInner;
        starPts.push(`${(sx + Math.cos(a) * rad).toFixed(1)},${(sy + Math.sin(a) * rad).toFixed(1)}`);
      }
      this.outputStar.setAttribute('points', starPts.join(' '));
      this.outputStar.setAttribute('opacity', infOp.toFixed(3));
    }

    // 5. Rack Scale Architectural Elevation & Thermal Lines (Ch 6-7)
    const rackOp = clamp01(weights.rack);
    this.gRack.setAttribute('opacity', (rackOp * 0.85).toFixed(3));
    if (rackOp > 0.01 && anchors.rackTop.visible && anchors.rackCenter.visible) {
      const tx = toX(anchors.rackTop.x), ty = toY(anchors.rackTop.y);
      const cx = toX(anchors.rackCenter.x), cy = toY(anchors.rackCenter.y);
      const spanH = Math.max(120 * sc, (cy - ty) * 1.9);
      const bx = cx - 260 * sc;
      this.rackAxis.setAttribute('x1', tx.toFixed(1));
      this.rackAxis.setAttribute('y1', (ty - 20 * sc).toFixed(1));
      this.rackAxis.setAttribute('x2', cx.toFixed(1));
      this.rackAxis.setAttribute('y2', (ty + spanH).toFixed(1));

      this.rackBracket.setAttribute('d', `M ${(bx + 20 * sc).toFixed(1)} ${ty.toFixed(1)} L ${bx.toFixed(1)} ${ty.toFixed(1)} L ${bx.toFixed(1)} ${(ty + spanH).toFixed(1)} L ${(bx + 20 * sc).toFixed(1)} ${(ty + spanH).toFixed(1)}`);

      const thOp = clamp01(weights.thermal);
      this.thermalVecCold.setAttribute('opacity', thOp.toFixed(3));
      this.thermalVecWarm.setAttribute('opacity', thOp.toFixed(3));
      this.thermalVecCold.setAttribute('d', `M ${(cx - 175 * sc).toFixed(1)} ${(ty + spanH).toFixed(1)} L ${(cx - 175 * sc).toFixed(1)} ${ty.toFixed(1)}`);
      this.thermalVecCold.setAttribute('stroke-dashoffset', (animTime * 80).toFixed(1));
      this.thermalVecWarm.setAttribute('d', `M ${(cx + 175 * sc).toFixed(1)} ${ty.toFixed(1)} L ${(cx + 175 * sc).toFixed(1)} ${(ty + spanH).toFixed(1)}`);
      this.thermalVecWarm.setAttribute('stroke-dashoffset', (-animTime * 80).toFixed(1));
    }

    // 6. Section Cutaway Plane Indicator
    this.gCut.setAttribute('opacity', cutaway ? '0.9' : '0');
    if (cutaway && anchors.cutLineTop.visible && anchors.cutLineBot.visible) {
      const x0 = toX(anchors.cutLineTop.x), y0 = toY(anchors.cutLineTop.y);
      const x1 = toX(anchors.cutLineBot.x), y1 = toY(anchors.cutLineBot.y);
      this.cutLine.setAttribute('x1', x0.toFixed(1));
      this.cutLine.setAttribute('y1', y0.toFixed(1));
      this.cutLine.setAttribute('x2', x1.toFixed(1));
      this.cutLine.setAttribute('y2', y1.toFixed(1));
      this.cutTag.setAttribute('x', (x0 + 10 * sc).toFixed(1));
      this.cutTag.setAttribute('y', (Math.max(90 * sc, y0 + 16 * sc)).toFixed(1));
    }

    // 7. Pointer Magnetic Reticle
    this.gPtr.setAttribute('opacity', pointer.active && !lensActive ? '0.68' : '0');
    if (pointer.active && !lensActive) {
      const px = toX(pointer.x), py = toY(pointer.y);
      this.gPtr.setAttribute('transform', `translate(${px.toFixed(1)}, ${py.toFixed(1)})`);
    }
  }
}
