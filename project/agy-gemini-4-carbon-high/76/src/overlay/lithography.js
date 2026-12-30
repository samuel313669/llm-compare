/**
 * High-DPI 2D Photolithography & Architectural Vector Registration Layer.
 * Shares the exact 3D viewProj matrix with WebGL2 so 2D linework, die city blueprints,
 * dynamic glyph disassembly/crystallization, microscaling loupe optics, and isometric
 * architectural drafting extensions lock 1:1 onto the 3D hardware sculptures.
 */

import { projectWorldToScreen, clamp, lerp, smoothstep } from '../core/math.js';
import { HBM_POSITIONS } from '../gl/models.js';

// Normalized [-1,1]^2 vector stroke definitions for the 3 switchable Chapter VI Inference Motifs
const MOTIF_STROKES = [
  // 0: 星璇晶格 (Octagonal Star Lattice)
  [
    [[-0.75, 0.0], [0.0, -0.75], [0.75, 0.0], [0.0, 0.75], [-0.75, 0.0]],
    [[-0.53, -0.53], [0.53, -0.53], [0.53, 0.53], [-0.53, 0.53], [-0.53, -0.53]],
    [[-0.75, 0.0], [0.75, 0.0]],
    [[0.0, -0.75], [0.0, 0.75]]
  ],
  // 1: 汉字「光」 (Calligraphic Glyph 'Light' — splits into strokes & reassembles!)
  [
    [[0.00, -0.82], [0.00, -0.24]],
    [[-0.52, -0.66], [-0.26, -0.40]],
    [[0.54, -0.68], [0.25, -0.40]],
    [[-0.78, -0.22], [0.78, -0.22]],
    [[-0.18, -0.20], [-0.36, 0.36], [-0.74, 0.78]],
    [[0.16, -0.20], [0.18, 0.62], [0.46, 0.74], [0.76, 0.72], [0.76, 0.46]]
  ],
  // 2: 飞羽棱镜 (Soaring Wing Prism)
  [
    [[0.0, 0.42], [-0.35, -0.18], [-0.92, -0.56], [-0.48, 0.14], [0.0, 0.42]],
    [[0.0, 0.42], [0.35, -0.18], [0.92, -0.56], [0.48, 0.14], [0.0, 0.42]],
    [[0.0, -0.68], [-0.18, 0.05], [0.0, 0.68], [0.18, 0.05], [0.0, -0.68]]
  ]
];

export class LithographyOverlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1440;
    this.height = 900;
    this.dpr = 1;
  }

  resize(cssWidth, cssHeight, dpr = 1) {
    this.width = Math.max(1, cssWidth);
    this.height = Math.max(1, cssHeight);
    this.dpr = clamp(dpr, 1, 2);
    const pw = Math.min(3840, Math.round(this.width * this.dpr));
    const ph = Math.min(2160, Math.round(this.height * this.dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  render(sceneFrame, state, vpMat) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const scaleX = this.canvas.width / w;
    const scaleY = this.canvas.height / h;

    ctx.save();
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // 1. Subtle Wafer Photomask Margin Corner Fiducials (unifies whole artwork as one lithographic plate)
    this.drawPlateCornerMarks(ctx, w, h, sceneFrame);

    // 2. Chapter I & VIII: Monumental Poster Contour Watermark & 3D Package Fiducial Registration
    const bookendWeight = clamp(
      (1 - smoothstep(0.08, 0.14, sceneFrame.progress)) +
      smoothstep(0.93, 0.985, sceneFrame.progress),
      0,
      1
    );
    if (bookendWeight > 0.01) {
      this.drawHeroPosterContours(ctx, w, h, sceneFrame, vpMat, bookendWeight);
    }

    // 3. Live 3D Solid Cross-Section Plane Vector Guide (when active)
    if (sceneFrame.clipPlaneX < 4.2) {
      this.drawSectionPlaneGuide(ctx, w, h, sceneFrame, vpMat);
    }

    // 4. Chapter II: 3D-Registered Die Floorplan Blueprint & Nocturnal Metropolis Streets (§2.1)
    if (sceneFrame.cityMorph > 0.01) {
      this.drawNocturnalDieBlueprint(ctx, w, h, sceneFrame, vpMat, sceneFrame.cityMorph);
    }

    // 5. Chapter III: Scale-Dive Optical Reticle & Parallel Swarm Radial Mandala (§2.2)
    if (sceneFrame.coreDive > 0.01) {
      this.drawSwarmMandala(ctx, w, h, sceneFrame, vpMat, sceneFrame.coreDive);
    }

    // 6. Chapter IV: Sweeping Bandwidth Tide Contour Across Twin Dies (§2.3)
    if (sceneFrame.riverChapterWeight > 0.02) {
      this.drawBandwidthTideContour(ctx, w, h, sceneFrame, vpMat, sceneFrame.riverChapterWeight);
    }

    // 7. Chapter V: Microscaling Sweep Line & Optical Loupe Brass Reticle (§2.4)
    if (sceneFrame.precisionWeight > 0.01 || (state && state.loupeBoostSpring.value > 0.02)) {
      this.drawPrecisionReticle(ctx, w, h, sceneFrame, state);
    }

    // 8. Chapter VI: Dynamic Vector Glyph Fracture & Crystallization on 3D Loom Planes (§2.5)
    if (sceneFrame.loomUnfold > 0.02) {
      this.drawInferenceGlyphPaths(ctx, w, h, sceneFrame, state, vpMat);
    }

    // 9. Chapter VII: Architectural Isometric Drafting Extensions on GB200 & NVL72 Monolith (§2.6)
    if (sceneFrame.trayReveal > 0.02 || sceneFrame.rackReveal > 0.02) {
      this.drawArchitecturalElevations(ctx, w, h, sceneFrame, vpMat);
    }

    ctx.restore();
  }

  drawFiducialCross(ctx, x, y, size, color, lineWidth = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.lineTo(x + size, y);
    ctx.moveTo(x, y - size);
    ctx.lineTo(x, y + size);
    ctx.stroke();
  }

  drawPlateCornerMarks(ctx, w, h, sceneFrame) {
    const pad = 26;
    const arm = 12;
    ctx.strokeStyle = 'rgba(226, 192, 128, 0.24)';
    ctx.lineWidth = 1;
    const corners = [
      [pad, pad, 1, 1],
      [w - pad, pad, -1, 1],
      [pad, h - pad, 1, -1],
      [w - pad, h - pad, -1, -1]
    ];
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of corners) {
      ctx.moveTo(cx + dx * arm, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * arm);
    }
    ctx.stroke();

    // Subtle wafer reticle circle pulsing very faintly behind scene
    const r = Math.min(w, h) * 0.43;
    ctx.strokeStyle = `rgba(223, 180, 104, ${0.045 + 0.025 * Math.sin(sceneFrame.time * 0.6)})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(w * 0.54, h * 0.5, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawHeroPosterContours(ctx, w, h, sceneFrame, vpMat, alpha) {
    const exp = sceneFrame.packageExplode;
    const dieY = 0.13 + exp * 0.32;

    // Monumental engraved hairline 'B200' typographic sculpture in deep background space
    // (§3.1: "数字最多作为排版里的图形元素偶尔出现", §4: "海报式的构图：巨大的字形与大面积留白")
    const openingOnly = clamp(1 - smoothstep(0.05, 0.11, sceneFrame.progress), 0, 1);
    if (openingOnly > 0.01) {
      ctx.save();
      const fontSize = Math.round(Math.min(w * 0.21, h * 0.34));
      ctx.font = `300 ${fontSize}px "Liberation Serif", "Noto Serif CJK SC", Georgia, serif`;
      ctx.strokeStyle = `rgba(228, 192, 124, ${0.095 * openingOnly})`;
      ctx.lineWidth = 1.0;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.strokeText('B200', w * 0.94, h * 0.86);
      ctx.restore();
    }

    // 3D-projected registration fiducials locked onto the 4 interposer corners & NV-HBI seam
    const interposerCorners = [
      [-1.84, 0.02, -1.38],
      [ 1.84, 0.02, -1.38],
      [ 1.84, 0.02,  1.38],
      [-1.84, 0.02,  1.38]
    ];
    const projected = interposerCorners.map((pt) => projectWorldToScreen(pt, vpMat, w, h));

    ctx.strokeStyle = `rgba(236, 198, 126, ${0.28 * alpha})`;
    ctx.lineWidth = 0.85;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    projected.forEach((p, idx) => {
      if (!p.visible) return;
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    if (projected[0].visible) ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    for (const p of projected) {
      if (p.visible) {
        this.drawFiducialCross(ctx, p.x, p.y, 6, `rgba(242, 208, 142, ${0.55 * alpha})`, 1);
      }
    }

    // Central NV-HBI seam registration endpoints
    const seamTop = projectWorldToScreen([0, dieY, -1.14], vpMat, w, h);
    const seamBot = projectWorldToScreen([0, dieY,  1.14], vpMat, w, h);
    if (seamTop.visible && seamBot.visible) {
      ctx.strokeStyle = `rgba(246, 214, 148, ${0.42 * alpha})`;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(seamTop.x, seamTop.y);
      ctx.lineTo(seamBot.x, seamBot.y);
      ctx.stroke();
      this.drawFiducialCross(ctx, seamTop.x, seamTop.y, 5, `rgba(250, 222, 160, ${0.7 * alpha})`);
      this.drawFiducialCross(ctx, seamBot.x, seamBot.y, 5, `rgba(250, 222, 160, ${0.7 * alpha})`);
    }
  }

  drawSectionPlaneGuide(ctx, w, h, sceneFrame, vpMat) {
    const cx = sceneFrame.clipPlaneX;
    const p0 = projectWorldToScreen([cx, -0.35, -1.85], vpMat, w, h);
    const p1 = projectWorldToScreen([cx,  0.45, -1.85], vpMat, w, h);
    const p2 = projectWorldToScreen([cx,  0.45,  1.85], vpMat, w, h);
    const p3 = projectWorldToScreen([cx, -0.35,  1.85], vpMat, w, h);
    if (!p0.visible || !p2.visible) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(245, 205, 125, 0.62)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    this.drawFiducialCross(ctx, p1.x, p1.y, 6, 'rgba(250, 220, 150, 0.85)', 1.2);
    this.drawFiducialCross(ctx, p2.x, p2.y, 6, 'rgba(250, 220, 150, 0.85)', 1.2);
    ctx.restore();
  }

  drawNocturnalDieBlueprint(ctx, w, h, sceneFrame, vpMat, weight) {
    const y = 0.138 + sceneFrame.packageExplode * 0.32;
    ctx.save();

    // Draw crisp architectural outlines and GPC urban street blocks for West & East Twin Dies
    for (const side of [-1, 1]) {
      const xInner = side * 0.045;
      const xOuter = side * 1.315;
      const zMin = -1.11;
      const zMax = 1.11;

      const c0 = projectWorldToScreen([xInner, y, zMin], vpMat, w, h);
      const c1 = projectWorldToScreen([xOuter, y, zMin], vpMat, w, h);
      const c2 = projectWorldToScreen([xOuter, y, zMax], vpMat, w, h);
      const c3 = projectWorldToScreen([xInner, y, zMax], vpMat, w, h);
      if (!c0.visible || !c2.visible) continue;

      ctx.strokeStyle = `rgba(238, 200, 128, ${0.58 * weight})`;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(c0.x, c0.y);
      ctx.lineTo(c1.x, c1.y);
      ctx.lineTo(c2.x, c2.y);
      ctx.lineTo(c3.x, c3.y);
      ctx.closePath();
      ctx.stroke();

      // 8 GPC Urban Districts per die (2 cols x 4 rows) with glowing street grid & nocturnal avenues
      for (let gx = 0; gx < 2; gx++) {
        for (let gz = 0; gz < 4; gz++) {
          const bx0 = lerp(xInner, xOuter, (gx + 0.06) / 2);
          const bx1 = lerp(xInner, xOuter, (gx + 0.94) / 2);
          const bz0 = lerp(zMin, zMax, (gz + 0.06) / 4);
          const bz1 = lerp(zMin, zMax, (gz + 0.94) / 4);

          const q0 = projectWorldToScreen([bx0, y, bz0], vpMat, w, h);
          const q1 = projectWorldToScreen([bx1, y, bz0], vpMat, w, h);
          const q2 = projectWorldToScreen([bx1, y, bz1], vpMat, w, h);
          const q3 = projectWorldToScreen([bx0, y, bz1], vpMat, w, h);

          ctx.strokeStyle = `rgba(232, 194, 122, ${0.32 * weight})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(q0.x, q0.y);
          ctx.lineTo(q1.x, q1.y);
          ctx.lineTo(q2.x, q2.y);
          ctx.lineTo(q3.x, q3.y);
          ctx.closePath();
          ctx.stroke();

          // Internal architectural courtyard motifs (circuit-to-architecture pattern §2.1, §4)
          for (let sub = 1; sub <= 3; sub++) {
            const frac = sub / 4;
            const sxA = projectWorldToScreen([lerp(bx0, bx1, frac), y, bz0], vpMat, w, h);
            const sxB = projectWorldToScreen([lerp(bx0, bx1, frac), y, bz1], vpMat, w, h);
            const szA = projectWorldToScreen([bx0, y, lerp(bz0, bz1, frac)], vpMat, w, h);
            const szB = projectWorldToScreen([bx1, y, lerp(bz0, bz1, frac)], vpMat, w, h);

            ctx.strokeStyle = `rgba(110, 196, 172, ${0.18 * weight})`;
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.moveTo(sxA.x, sxA.y);
            ctx.lineTo(sxB.x, sxB.y);
            ctx.moveTo(szA.x, szA.y);
            ctx.lineTo(szB.x, szB.y);
            ctx.stroke();
          }
        }
      }
    }

    // Nocturnal golden light-trains crossing the central NV-HBI river-seam bridges
    for (let b = 0; b < 14; b++) {
      const z = lerp(-0.98, 0.98, b / 13);
      const dir = b % 2 === 0 ? 1 : -1;
      const phase = ((sceneFrame.time * 0.55 * dir + b * 0.17) % 1 + 1) % 1;
      const xHead = lerp(-0.95, 0.95, phase);
      const xTail = xHead - dir * 0.24;

      const pHead = projectWorldToScreen([xHead, y, z], vpMat, w, h);
      const pTail = projectWorldToScreen([xTail, y, z], vpMat, w, h);
      if (pHead.visible && pTail.visible) {
        ctx.strokeStyle = `rgba(255, 224, 152, ${0.72 * weight})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(pTail.x, pTail.y);
        ctx.lineTo(pHead.x, pHead.y);
        ctx.stroke();
      }
    }

    // 8 HBM3e Harbor Pier frames linked to the twin dies
    for (const [hx, hz] of HBM_POSITIONS) {
      const pHbm = projectWorldToScreen([hx, y, hz], vpMat, w, h);
      const pEdge = projectWorldToScreen([Math.sign(hx) * 1.315, y, hz], vpMat, w, h);
      if (pHbm.visible && pEdge.visible) {
        ctx.strokeStyle = `rgba(116, 206, 182, ${0.42 * weight})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(pHbm.x, pHbm.y);
        ctx.lineTo(pEdge.x, pEdge.y);
        ctx.stroke();
        this.drawFiducialCross(ctx, pHbm.x, pHbm.y, 4.5, `rgba(242, 208, 140, ${0.55 * weight})`, 0.9);
      }
    }

    ctx.restore();
  }

  drawSwarmMandala(ctx, w, h, sceneFrame, vpMat, weight) {
    const crystalScreen = projectWorldToScreen([0.58, 0.92, 0.14], vpMat, w, h);
    const groundScreen = projectWorldToScreen([0.58, 0.15, 0.14], vpMat, w, h);
    if (!crystalScreen.visible) return;

    ctx.save();
    const r = Math.min(w, h) * (0.08 + 0.14 * sceneFrame.swarmCycle);
    ctx.strokeStyle = `rgba(240, 204, 134, ${0.34 * weight})`;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(crystalScreen.x, crystalScreen.y, r, 0, Math.PI * 2);
    ctx.stroke();

    // 12 radial distributor ticks pulsing outward as task fractures
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + sceneFrame.time * 0.25;
      const r0 = r * 0.82;
      const r1 = r * 1.12;
      ctx.beginPath();
      ctx.moveTo(crystalScreen.x + Math.cos(ang) * r0, crystalScreen.y + Math.sin(ang) * r0);
      ctx.lineTo(crystalScreen.x + Math.cos(ang) * r1, crystalScreen.y + Math.sin(ang) * r1);
      ctx.stroke();
    }

    if (groundScreen.visible) {
      ctx.setLineDash([3, 5]);
      ctx.strokeStyle = `rgba(116, 208, 184, ${0.32 * weight})`;
      ctx.beginPath();
      ctx.moveTo(crystalScreen.x, crystalScreen.y);
      ctx.lineTo(groundScreen.x, groundScreen.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  drawBandwidthTideContour(ctx, w, h, sceneFrame, vpMat, weight) {
    const tx = sceneFrame.tideFrontX;
    if (tx < -1.9 || tx > 1.9) return;
    const pTop = projectWorldToScreen([tx, 0.15, -1.25], vpMat, w, h);
    const pBot = projectWorldToScreen([tx, 0.15,  1.25], vpMat, w, h);
    if (!pTop.visible || !pBot.visible) return;

    ctx.save();
    ctx.strokeStyle = `rgba(248, 212, 138, ${0.62 * weight})`;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([8, 4]);
    ctx.beginPath();
    ctx.moveTo(pTop.x, pTop.y);
    ctx.lineTo(pBot.x, pBot.y);
    ctx.stroke();
    ctx.setLineDash([]);
    this.drawFiducialCross(ctx, pTop.x, pTop.y, 5, `rgba(250, 222, 155, ${0.8 * weight})`);
    this.drawFiducialCross(ctx, pBot.x, pBot.y, 5, `rgba(250, 222, 155, ${0.8 * weight})`);
    ctx.restore();
  }

  drawPrecisionReticle(ctx, w, h, sceneFrame, state) {
    ctx.save();
    // 1. Vertical Microscaling Sweep Hairline dividing coarse posterization from block-scaled clarity
    if (sceneFrame.microscaleAmount > 0.02 && sceneFrame.microscaleSweepX > 0.02 && sceneFrame.microscaleSweepX < 0.98) {
      const sx = sceneFrame.microscaleSweepX * w;
      ctx.strokeStyle = `rgba(244, 206, 132, ${0.55 * sceneFrame.precisionWeight})`;
      ctx.lineWidth = 1.0;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(sx, h * 0.12);
      ctx.lineTo(sx, h * 0.88);
      ctx.stroke();
      ctx.setLineDash([]);
      this.drawFiducialCross(ctx, sx, h * 0.12, 6, 'rgba(248, 216, 150, 0.75)');
      this.drawFiducialCross(ctx, sx, h * 0.88, 6, 'rgba(248, 216, 150, 0.75)');
    }

    // 2. Interactive Optical Microscaling Loupe Reticle (pure optical lens ticks, zero charts/numbers!)
    if (state && !state.exportMode) {
      const inCh5 = sceneFrame.precisionWeight * (state.pointerActive ? 0.95 : 0.0);
      const loupeAlpha = clamp(Math.max(inCh5, state.loupeBoostSpring.value), 0, 1);
      if (loupeAlpha > 0.02) {
        const lx = clamp(state.loupeNormX.value, 0.08, 0.92) * w;
        const ly = clamp(state.loupeNormY.value, 0.08, 0.92) * h;
        const r = Math.min(w, h) * 0.17;

        ctx.strokeStyle = `rgba(246, 212, 142, ${0.65 * loupeAlpha})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(lx, ly, r + 6, 0, Math.PI * 2);
        ctx.stroke();

        // 4 cardinal optical vernier hairlines
        for (let i = 0; i < 4; i++) {
          const ang = (i * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(lx + Math.cos(ang) * (r - 8), ly + Math.sin(ang) * (r - 8));
          ctx.lineTo(lx + Math.cos(ang) * (r + 14), ly + Math.sin(ang) * (r + 14));
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  drawInferenceGlyphPaths(ctx, w, h, sceneFrame, state, vpMat) {
    const motifIdx = state ? state.motifIndex : 1;
    const strokes = MOTIF_STROKES[motifIdx] || MOTIF_STROKES[1];
    const phase = sceneFrame.inferencePhase;
    const alpha = sceneFrame.loomUnfold;

    ctx.save();

    // A. Input Plane (y = 0.32): Glyph visibly splits apart outward into fragments as inference begins!
    const fractureSpread = smoothstep(0.05, 0.55, phase);
    const inputFade = (1 - smoothstep(0.45, 0.85, phase)) * alpha;
    if (inputFade > 0.02) {
      ctx.strokeStyle = `rgba(118, 210, 186, ${0.65 * inputFade})`;
      ctx.lineWidth = 1.6;
      strokes.forEach((poly, sIdx) => {
        const dirAngle = (sIdx / strokes.length) * Math.PI * 2 + 0.5;
        const dx = Math.cos(dirAngle) * fractureSpread * 0.42;
        const dz = Math.sin(dirAngle) * fractureSpread * 0.42;

        ctx.beginPath();
        poly.forEach(([px, pz], idx) => {
          const sp = projectWorldToScreen([px * 0.85 + dx, 0.32, pz * 0.85 + dz], vpMat, w, h);
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
      });
    }

    // B. Output Plane (y = 2.08): Crisp golden calligraphic/geometric vector strokes crystallize progressively!
    const crystalBuild = smoothstep(0.32, 0.92, phase);
    if (crystalBuild > 0.02) {
      ctx.strokeStyle = `rgba(252, 224, 156, ${0.88 * alpha * crystalBuild})`;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      strokes.forEach((poly, sIdx) => {
        const strokeProgress = clamp(crystalBuild * 1.3 - (sIdx / strokes.length) * 0.3, 0, 1);
        if (strokeProgress <= 0.01) return;

        const screenPts = poly.map(([px, pz]) =>
          projectWorldToScreen([px * 0.95, 2.08, pz * 0.95], vpMat, w, h)
        );
        let len = 0;
        for (let i = 1; i < screenPts.length; i++) {
          len += Math.hypot(screenPts[i].x - screenPts[i - 1].x, screenPts[i].y - screenPts[i - 1].y);
        }
        ctx.setLineDash([len * strokeProgress, len + 10]);
        ctx.beginPath();
        screenPts.forEach((sp, idx) => {
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
      });
      ctx.setLineDash([]);
    }

    ctx.restore();
  }

  drawArchitecturalElevations(ctx, w, h, sceneFrame, vpMat) {
    ctx.save();

    // Architectural drafting extension lines locked onto the 3D NVL72 Monolith corners
    if (sceneFrame.rackReveal > 0.04) {
      const rw = clamp(sceneFrame.rackReveal * (1 - sceneFrame.datacenterReveal * 0.65), 0, 1);
      if (rw > 0.03) {
        const corners = [
          [-8.0, -17.0, -6.6], [6.8, -17.0, -6.6], [6.8, 17.0, -6.6], [-8.0, 17.0, -6.6],
          [-8.0, -17.0,  4.8], [6.8, -17.0,  4.8], [6.8, 17.0,  4.8], [-8.0, 17.0,  4.8]
        ];
        const proj = corners.map((c) => projectWorldToScreen(c, vpMat, w, h));
        const edges = [
          [0, 1], [1, 2], [2, 3], [3, 0],
          [4, 5], [5, 6], [6, 7], [7, 4],
          [0, 4], [1, 5], [2, 6], [3, 7]
        ];

        ctx.strokeStyle = `rgba(236, 198, 128, ${0.24 * rw})`;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        for (const [a, b] of edges) {
          if (proj[a].visible && proj[b].visible) {
            // Extend 6px past vertices like an architectural isometric plate (§2.6, §4)
            const dx = proj[b].x - proj[a].x;
            const dy = proj[b].y - proj[a].y;
            const l = Math.hypot(dx, dy) || 1;
            const ex = (dx / l) * 7;
            const ey = (dy / l) * 7;
            ctx.moveTo(proj[a].x - ex, proj[a].y - ey);
            ctx.lineTo(proj[b].x + ex, proj[b].y + ey);
          }
        }
        ctx.stroke();

        for (const p of proj) {
          if (p.visible) {
            this.drawFiducialCross(ctx, p.x, p.y, 4, `rgba(244, 210, 142, ${0.42 * rw})`, 0.8);
          }
        }
      }
    }

    ctx.restore();
  }
}
