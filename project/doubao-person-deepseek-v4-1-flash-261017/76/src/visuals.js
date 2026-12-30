import * as THREE from "../vendor/three.module.min.js";
import { mulberry32, TAU } from "./util.js";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function stroke(ctx, x1, y1, x2, y2, color, width = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function rect(ctx, x, y, w, h, fill, border, lw = 1) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);
  }
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = lw;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }
}

export function roundedRectShape(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  const rr = Math.min(r, w / 2, d / 2);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.absarc(x + w - rr, y + rr, rr, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - rr);
  s.absarc(x + w - rr, y + d - rr, rr, 0, Math.PI / 2, false);
  s.lineTo(x + rr, y + d);
  s.absarc(x + rr, y + d - rr, rr, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + rr);
  s.absarc(x + rr, y + rr, rr, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Flat rounded plate lying on the XZ plane, top face at y=0, +Y up. */
export function roundedPlateGeometry(w, d, r, segments = 8) {
  const shape = roundedRectShape(w, d, r);
  const geo = new THREE.ShapeGeometry(shape, segments);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / d + 0.5);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Extruded rounded slab, centered around y=0. */
export function roundedSlabGeometry(w, d, thickness, r, bevel = 0.02, segments = 6) {
  const shape = roundedRectShape(w, d, r);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: bevel > 0,
    bevelSegments: 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: segments,
    steps: 1,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/** Rounded frame ring (stiffener) centered around y=0. */
export function roundedRingGeometry(wOuter, dOuter, rOuter, wInner, dInner, rInner, thickness) {
  const outer = roundedRectShape(wOuter, dOuter, rOuter);
  const inner = roundedRectShape(wInner, dInner, rInner);
  outer.holes.push(new THREE.Path(inner.getPoints(10).reverse()));
  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: thickness,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.012,
    bevelThickness: 0.012,
    curveSegments: 8,
    steps: 1,
  });
  geo.translate(0, 0, -thickness / 2);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function canvasToTexture(canvas, { srgb = true, anisotropy = 8 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Build a soft studio environment from an equirectangular canvas. */
export function createEnvironment(renderer) {
  const c = makeCanvas(1024, 512);
  const ctx = c.getContext("2d");
  const base = ctx.createLinearGradient(0, 0, 0, 512);
  base.addColorStop(0, "#071512");
  base.addColorStop(0.48, "#050b0a");
  base.addColorStop(0.55, "#14231d");
  base.addColorStop(1, "#020403");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 512);

  const glow = (x, y, rx, ry, colorStops) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    colorStops.forEach(([p, col]) => g.addColorStop(p, col));
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  };

  // warm key softbox upper-left
  glow(220, 170, 230, 150, [
    [0, "rgba(255, 240, 210, 1)"],
    [0.22, "rgba(255, 205, 140, 0.85)"],
    [0.6, "rgba(255, 160, 90, 0.2)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  // jade strip right-back
  glow(780, 196, 190, 260, [
    [0, "rgba(180,255,244,0.95)"],
    [0.2, "rgba(70,235,205,0.75)"],
    [0.62, "rgba(20,130,115,0.25)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  // copper horizon
  glow(560, 310, 360, 46, [
    [0, "rgba(255, 225, 180, 0.65)"],
    [0.4, "rgba(201, 140, 82, 0.22)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  // thin overhead bar
  ctx.fillStyle = "rgba(240, 246, 240, 0.72)";
  ctx.fillRect(310, 70, 280, 12);
  ctx.fillStyle = "rgba(255, 214, 160, 0.42)";
  ctx.fillRect(80, 350, 140, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return rt.texture;
}

/** Detailed lithography map for one compute die. */
export function createDieTextures(anisotropy = 8, seed = 11) {
  const W = 640;
  const H = 832;
  const color = makeCanvas(W, H);
  const emit = makeCanvas(W, H);
  const c = color.getContext("2d");
  const e = emit.getContext("2d");
  const rand = mulberry32(seed);

  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#0a1e1a");
  g.addColorStop(0.45, "#07130f");
  g.addColorStop(1, "#0c211d");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  e.fillStyle = "#000";
  e.fillRect(0, 0, W, H);

  // brushed horizontal striations
  for (let i = 0; i < 90; i++) {
    const y = rand() * H;
    stroke(c, 0, y, W, y, `rgba(130, 220, 200, ${0.015 + rand() * 0.03})`, 1);
  }

  // outer seal ring
  rect(c, 10, 10, W - 20, H - 20, null, "rgba(201, 150, 91, 0.55)", 2);
  rect(c, 18, 18, W - 36, H - 36, null, "rgba(87, 227, 195, 0.25)", 1);

  // IO pad columns
  for (let side = 0; side < 2; side++) {
    const x0 = side === 0 ? 26 : W - 52;
    for (let y = 34; y < H - 34; y += 9) {
      const bright = rand() > 0.42;
      c.fillStyle = bright ? "rgba(233, 196, 126, 0.8)" : "rgba(120, 138, 122, 0.38)";
      c.fillRect(x0, y, 22, 4);
      if (bright && rand() > 0.35) {
        e.fillStyle = "rgba(244, 205, 132, 0.58)";
        e.fillRect(x0, y, 22, 4);
      }
    }
  }

  // 2 x 4 macro compute clusters
  const cols = 2;
  const rows = 4;
  const mx = 72;
  const my = 58;
  const gapX = 20;
  const gapY = 16;
  const bw = (W - mx * 2 - gapX) / cols;
  const bh = (H - my * 2 - gapY * (rows - 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const bx = mx + k * (bw + gapX);
      const by = my + r * (bh + gapY);
      rect(c, bx, by, bw, bh, "rgba(12, 38, 34, 0.65)", "rgba(87, 227, 195, 0.42)", 1.5);
      rect(e, bx, by, bw, bh, null, "rgba(52, 168, 148, 0.22)", 1);

      // sub-array cells
      const cc = 6;
      const cr = 9;
      const cw = (bw - 14) / cc;
      const ch = (bh - 14) / cr;
      for (let j = 0; j < cr; j++) {
        for (let i = 0; i < cc; i++) {
          const px = bx + 7 + i * cw;
          const py = by + 7 + j * ch;
          const hot = rand();
          const tone = hot > 0.82 ? "rgba(244, 215, 156, 0.32)" : hot > 0.45 ? "rgba(87, 227, 195, 0.22)" : "rgba(34, 86, 77, 0.34)";
          c.fillStyle = tone;
          c.fillRect(px + 1, py + 1, cw - 2, ch - 2);
          c.strokeStyle = "rgba(150, 230, 210, 0.13)";
          c.lineWidth = 0.6;
          c.strokeRect(px + 0.5, py + 0.5, cw - 1, ch - 1);
          if (hot > 0.84) {
            e.fillStyle = hot > 0.95 ? "rgba(244, 215, 156, 0.5)" : "rgba(87, 227, 195, 0.44)";
            e.fillRect(px + 1.5, py + 1.5, cw - 3, ch - 3);
          }
        }
      }
    }
  }

  // central cache / spine
  rect(c, W / 2 - 12, 46, 24, H - 92, "rgba(7, 24, 21, 0.85)", "rgba(201, 150, 91, 0.52)", 1);
  rect(e, W / 2 - 12, 46, 24, H - 92, null, "rgba(201, 150, 91, 0.22)", 1);
  for (let y = 56; y < H - 56; y += 11) {
    stroke(c, W / 2 - 8, y, W / 2 + 8, y, "rgba(244, 215, 156, 0.4)", 1);
    if (rand() > 0.4) stroke(e, W / 2 - 8, y, W / 2 + 8, y, "rgba(244, 215, 156, 0.34)", 1);
  }

  // Manhattan routing in margins and between clusters
  for (let i = 0; i < 90; i++) {
    let x = 20 + rand() * (W - 40);
    let y = 20 + rand() * (H - 40);
    const pts = [[x, y]];
    for (let s = 0; s < 3; s++) {
      if (rand() > 0.5) x = Math.min(W - 20, Math.max(20, x + (rand() - 0.5) * 150));
      else y = Math.min(H - 20, Math.max(20, y + (rand() - 0.5) * 120));
      pts.push([x, y]);
    }
    const teal = rand() > 0.45;
    const col = teal ? `rgba(87, 227, 195, ${0.12 + rand() * 0.22})` : `rgba(201, 150, 91, ${0.12 + rand() * 0.2})`;
    const ecol = teal ? `rgba(70, 210, 186, ${0.08 + rand() * 0.2})` : `rgba(220, 170, 100, ${0.08 + rand() * 0.18})`;
    c.lineWidth = rand() > 0.85 ? 1.5 : 1;
    e.lineWidth = 1;
    c.beginPath();
    e.beginPath();
    pts.forEach(([px, py], idx) => {
      if (idx === 0) {
        c.moveTo(px, py);
        e.moveTo(px, py);
      } else {
        c.lineTo(px, py);
        e.lineTo(px, py);
      }
    });
    c.strokeStyle = col;
    c.stroke();
    e.strokeStyle = ecol;
    e.stroke();
  }

  // row / column mux lines
  for (let r = 0; r <= rows; r++) {
    const y = my + r * (bh + gapY) - gapY / 2;
    if (y < 30 || y > H - 30) continue;
    stroke(c, 30, y, W - 30, y, "rgba(201, 150, 91, 0.4)", 1);
    stroke(e, 30, y, W - 30, y, "rgba(201, 150, 91, 0.25)", 1);
  }

  // corner fiducials
  for (const [fx, fy] of [
    [36, 36],
    [W - 36, 36],
    [36, H - 36],
    [W - 36, H - 36],
  ]) {
    c.strokeStyle = "rgba(244, 215, 156, 0.85)";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(fx, fy, 8, 0, TAU);
    c.moveTo(fx - 12, fy);
    c.lineTo(fx + 12, fy);
    c.moveTo(fx, fy - 12);
    c.lineTo(fx, fy + 12);
    c.stroke();
  }

  return {
    map: canvasToTexture(color, { srgb: true, anisotropy }),
    emissiveMap: canvasToTexture(emit, { srgb: true, anisotropy }),
  };
}

/** Interposer / silicon bridge floor with dense fan-out traces. */
export function createInterposerTextures(anisotropy = 8) {
  const W = 1024;
  const H = 768;
  const color = makeCanvas(W, H);
  const emit = makeCanvas(W, H);
  const c = color.getContext("2d");
  const e = emit.getContext("2d");
  const rand = mulberry32(73);

  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#0a1d1a");
  g.addColorStop(0.5, "#08201c");
  g.addColorStop(1, "#071613");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  e.fillStyle = "#000";
  e.fillRect(0, 0, W, H);

  for (let i = 0; i < 160; i++) {
    const y = rand() * H;
    stroke(c, 0, y, W, y, `rgba(90, 200, 178, ${0.02 + rand() * 0.04})`, 1);
  }

  // edge guard rings and alignment marks
  rect(c, 12, 12, W - 24, H - 24, null, "rgba(201, 150, 91, 0.45)", 2);
  rect(c, 24, 24, W - 48, H - 48, null, "rgba(87, 227, 195, 0.22)", 1);

  // die footprints
  const dieRects = [
    [168, 124, 318, 520],
    [538, 124, 318, 520],
  ];
  dieRects.forEach(([x, y, w, h]) => {
    rect(c, x, y, w, h, "rgba(5, 15, 13, 0.82)", "rgba(201, 150, 91, 0.5)", 1.5);
    for (let i = 0; i < 6; i++) {
      rect(c, x + 12 + i * 12, y + 8, 5, 5, "rgba(244, 215, 156, 0.5)");
      rect(c, x + 12 + i * 12, y + h - 13, 5, 5, "rgba(244, 215, 156, 0.5)");
    }
  });

  // 8 HBM footprints (4 top, 4 bottom)
  const hbmCentersX = [180, 401, 623, 844];
  const hbmTopY = 52;
  const hbmBottomY = 716;

  const addTrace = (pts, gold = false, bright = 0.5) => {
    const col = gold
      ? `rgba(201, 150, 91, ${0.38 + bright * 0.4})`
      : `rgba(87, 227, 195, ${0.25 + bright * 0.35})`;
    const ecol = gold
      ? `rgba(232, 184, 112, ${0.22 + bright * 0.45})`
      : `rgba(72, 212, 186, ${0.18 + bright * 0.4})`;
    c.beginPath();
    e.beginPath();
    pts.forEach(([x, y], i) => {
      if (i === 0) {
        c.moveTo(x, y);
        e.moveTo(x, y);
      } else {
        c.lineTo(x, y);
        e.lineTo(x, y);
      }
    });
    c.strokeStyle = col;
    c.lineWidth = 1.25;
    c.stroke();
    e.strokeStyle = ecol;
    e.lineWidth = 1.3;
    e.stroke();
  };

  for (let idx = 0; idx < 4; idx++) {
    const cx = hbmCentersX[idx];
    const hw = 102;
    const hh = 68;
    // top HBM footprint
    rect(c, cx - hw / 2, hbmTopY, hw, hh, "rgba(12, 31, 28, 0.9)", "rgba(201, 150, 91, 0.55)", 1.5);
    // bottom
    rect(c, cx - hw / 2, hbmBottomY, hw, hh, "rgba(12, 31, 28, 0.9)", "rgba(201, 150, 91, 0.55)", 1.5);
    e.strokeStyle = "rgba(201, 150, 91, 0.3)";
    e.lineWidth = 1;
    e.strokeRect(cx - hw / 2, hbmTopY, hw, hh);
    e.strokeRect(cx - hw / 2, hbmBottomY, hw, hh);

    // pads on die-facing edge of each stack
    for (let p = 0; p < 12; p++) {
      const px = cx - hw / 2 + 6 + p * 8;
      c.fillStyle = "rgba(244, 215, 156, 0.68)";
      c.fillRect(px, hbmTopY + hh - 8, 4, 5);
      c.fillRect(px, hbmBottomY + 3, 4, 5);
      e.fillStyle = "rgba(244, 215, 156, 0.3)";
      e.fillRect(px, hbmTopY + hh - 8, 4, 5);
      e.fillRect(px, hbmBottomY + 3, 4, 5);
    }

    // fan-out from top HBM to die top edge
    for (let t = 0; t < 9; t++) {
      const sx = cx - 40 + t * 10;
      const targetCol = sx < W / 2 ? 0 : 1;
      const dieX = dieRects[targetCol][0];
      const tx = Math.min(
        dieX + dieRects[targetCol][2] - 16,
        Math.max(dieX + 16, sx + (rand() - 0.5) * 140)
      );
      const laneY = 92 + (t % 3) * 5 + rand() * 6;
      const intoY = 132 + (t % 4) * 7;
      addTrace(
        [
          [sx, hbmTopY + hh],
          [sx, laneY],
          [tx, laneY],
          [tx, intoY],
        ],
        t % 3 === 0,
        0.25 + rand() * 0.45
      );
    }
    // bottom HBM to die bottom edge
    for (let t = 0; t < 9; t++) {
      const sx = cx - 40 + t * 10;
      const targetCol = sx < W / 2 ? 0 : 1;
      const dieX = dieRects[targetCol][0];
      const tx = Math.min(
        dieX + dieRects[targetCol][2] - 16,
        Math.max(dieX + 16, sx + (rand() - 0.5) * 140)
      );
      const laneY = 676 - (t % 3) * 5 - rand() * 6;
      const intoY = 636 - (t % 4) * 7;
      addTrace(
        [
          [sx, hbmBottomY],
          [sx, laneY],
          [tx, laneY],
          [tx, intoY],
        ],
        t % 3 === 1,
        0.25 + rand() * 0.45
      );
    }
  }

  // dense diagonal / Manhattan routing between dies and HBM rows
  for (let i = 0; i < 130; i++) {
    const horizontal = rand() > 0.42;
    let x, y;
    if (horizontal) {
      x = 40 + rand() * 120;
      y = 40 + rand() * (H - 80);
    } else {
      x = 40 + rand() * (W - 80);
      y = 30 + rand() * 100;
    }
    const len = 40 + rand() * 170;
    const x2 = horizontal
      ? Math.min(W - 30, x + len)
      : Math.min(W - 30, Math.max(30, x + (rand() - 0.5) * 70));
    const y2 = horizontal
      ? Math.min(H - 30, Math.max(30, y + (rand() - 0.5) * 70))
      : Math.min(H - 30, y + len);
    addTrace(
      [
        [x, y],
        [x2, y],
        [x2, y2],
      ],
      rand() > 0.62,
      0.15 + rand() * 0.35
    );
  }

  // vias
  for (let i = 0; i < 190; i++) {
    const x = 34 + rand() * (W - 68);
    const y = 34 + rand() * (H - 68);
    c.fillStyle = "rgba(244, 215, 156, 0.4)";
    c.beginPath();
    c.arc(x, y, 1.6, 0, TAU);
    c.fill();
    if (rand() > 0.55) {
      e.fillStyle = "rgba(244, 215, 156, 0.28)";
      e.beginPath();
      e.arc(x, y, 1.8, 0, TAU);
      e.fill();
    }
  }

  return {
    map: canvasToTexture(color, { srgb: true, anisotropy }),
    emissiveMap: canvasToTexture(emit, { srgb: true, anisotropy }),
  };
}

/** PCB substrate map with pads, fiducials, and copper routing. */
export function createSubstrateTextures(anisotropy = 8) {
  const W = 1024;
  const H = 836;
  const color = makeCanvas(W, H);
  const emit = makeCanvas(W, H);
  const c = color.getContext("2d");
  const e = emit.getContext("2d");
  const rand = mulberry32(109);

  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#071711");
  g.addColorStop(0.48, "#04100c");
  g.addColorStop(1, "#081a14");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  e.fillStyle = "#000";
  e.fillRect(0, 0, W, H);

  // fiberglass weave
  for (let i = 0; i < 160; i++) {
    const y = rand() * H;
    stroke(c, 0, y, W, y, `rgba(60, 130, 104, ${0.025 + rand() * 0.035})`, 1);
  }
  for (let i = 0; i < 70; i++) {
    const x = rand() * W;
    stroke(c, x, 0, x, H, `rgba(40, 100, 82, ${0.02 + rand() * 0.03})`, 1);
  }

  // perimeter gold pads
  for (let x = 46; x < W - 40; x += 13) {
    const bright = rand() > 0.35;
    c.fillStyle = bright ? "rgba(232, 192, 122, 0.85)" : "rgba(120, 106, 72, 0.55)";
    c.fillRect(x, 26, 7, 14);
    c.fillRect(x, H - 40, 7, 14);
    if (bright && rand() > 0.55) {
      e.fillStyle = "rgba(232, 192, 122, 0.26)";
      e.fillRect(x, 26, 7, 14);
    }
  }
  for (let y = 54; y < H - 50; y += 13) {
    const bright = rand() > 0.35;
    c.fillStyle = bright ? "rgba(232, 192, 122, 0.85)" : "rgba(120, 106, 72, 0.55)";
    c.fillRect(26, y, 14, 7);
    c.fillRect(W - 40, y, 14, 7);
  }

  // copper traces around interposer footprint
  for (let i = 0; i < 180; i++) {
    let x = 42 + rand() * (W - 84);
    let y = 42 + rand() * (H - 84);
    const pts = [[x, y]];
    const steps = 2 + Math.floor(rand() * 2);
    for (let s = 0; s < steps; s++) {
      if (rand() > 0.5) x = Math.min(W - 42, Math.max(42, x + (rand() - 0.5) * 220));
      else y = Math.min(H - 42, Math.max(42, y + (rand() - 0.5) * 140));
      pts.push([x, y]);
    }
    const gold = rand() > 0.74;
    c.strokeStyle = gold
      ? `rgba(201, 150, 91, ${0.16 + rand() * 0.2})`
      : `rgba(48, 126, 101, ${0.22 + rand() * 0.24})`;
    c.lineWidth = rand() > 0.86 ? 2 : 1;
    c.beginPath();
    pts.forEach(([px, py], idx) => (idx === 0 ? c.moveTo(px, py) : c.lineTo(px, py)));
    c.stroke();
  }

  // SMD pads scattered around the interposer keep-out
  const keepX0 = 178;
  const keepY0 = 136;
  const keepX1 = W - 178;
  const keepY1 = H - 136;
  for (let i = 0; i < 105; i++) {
    const side = rand();
    let x, y;
    if (side < 0.25) {
      x = 60 + rand() * 90;
      y = 70 + rand() * (H - 140);
    } else if (side < 0.5) {
      x = W - 150 + rand() * 90;
      y = 70 + rand() * (H - 140);
    } else if (side < 0.75) {
      x = 120 + rand() * (W - 240);
      y = 54 + rand() * 56;
    } else {
      x = 120 + rand() * (W - 240);
      y = H - 110 + rand() * 52;
    }
    c.fillStyle = "rgba(8, 16, 13, 0.9)";
    c.fillRect(x, y, 10, 5);
    c.fillStyle = "rgba(201, 150, 91, 0.65)";
    c.fillRect(x - 3, y, 2, 5);
    c.fillRect(x + 11, y, 2, 5);
  }

  // corner fiducials and mounting rings
  const corners = [
    [76, 74],
    [W - 76, 74],
    [76, H - 74],
    [W - 76, H - 74],
  ];
  corners.forEach(([x, y]) => {
    c.strokeStyle = "rgba(244, 215, 156, 0.86)";
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(x, y, 16, 0, TAU);
    c.stroke();
    c.fillStyle = "rgba(201, 150, 91, 0.75)";
    c.beginPath();
    c.arc(x, y, 6, 0, TAU);
    c.fill();
    c.strokeStyle = "rgba(87, 227, 195, 0.3)";
    c.beginPath();
    c.arc(x, y, 24, 0, TAU);
    c.stroke();
  });

  // subtle silkscreen frame
  c.setLineDash([5, 7]);
  c.strokeStyle = "rgba(230, 224, 206, 0.2)";
  c.lineWidth = 1;
  c.strokeRect(keepX0 - 32, keepY0 - 26, keepX1 - keepX0 + 64, keepY1 - keepY0 + 52);
  c.setLineDash([]);

  return {
    map: canvasToTexture(color, { srgb: true, anisotropy }),
    emissiveMap: canvasToTexture(emit, { srgb: true, anisotropy }),
  };
}

/** Top surface of an HBM3e stack: a dark DRAM die grid with faint glow. */
export function createHbmTextures(anisotropy = 8, seed = 5) {
  const W = 256;
  const H = 256;
  const color = makeCanvas(W, H);
  const emit = makeCanvas(W, H);
  const c = color.getContext("2d");
  const e = emit.getContext("2d");
  const rand = mulberry32(seed);

  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#12211d");
  g.addColorStop(0.5, "#09120f");
  g.addColorStop(1, "#101d19");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  e.fillStyle = "#000";
  e.fillRect(0, 0, W, H);

  rect(c, 8, 8, W - 16, H - 16, null, "rgba(201, 150, 91, 0.65)", 2);
  rect(c, 18, 18, W - 36, H - 36, null, "rgba(87, 227, 195, 0.24)", 1);

  const cols = 8;
  const rows = 8;
  const cw = (W - 56) / cols;
  const ch = (H - 56) / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const x = 28 + k * cw;
      const y = 28 + r * ch;
      c.fillStyle = rand() > 0.78 ? "rgba(87, 227, 195, 0.2)" : "rgba(21, 45, 40, 0.7)";
      c.fillRect(x + 1, y + 1, cw - 2, ch - 2);
      c.strokeStyle = "rgba(140, 210, 190, 0.16)";
      c.strokeRect(x + 0.5, y + 0.5, cw - 1, ch - 1);
      if (rand() > 0.83) {
        e.fillStyle = "rgba(87, 227, 195, 0.34)";
        e.fillRect(x + 2, y + 2, cw - 4, ch - 4);
      }
    }
  }
  // tiny gold bond pads along two edges
  for (let i = 0; i < 12; i++) {
    c.fillStyle = "rgba(244, 215, 156, 0.72)";
    c.fillRect(32 + i * 16, 12, 5, 6);
    c.fillRect(32 + i * 16, H - 18, 5, 6);
  }
  return {
    map: canvasToTexture(color, { srgb: true, anisotropy }),
    emissiveMap: canvasToTexture(emit, { srgb: true, anisotropy }),
  };
}

/** Noise texture used by soft dust particles. */
export function createParticleTexture(size = 64) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.22, "rgba(255,255,255,0.75)");
  g.addColorStop(0.55, "rgba(255,255,255,0.16)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}