import * as THREE from 'three';
import { PAL, RAMP } from '../core/materials.js';
import {
  group, canvasTexture, mulberry32, rngRange, box, boxB, cylB, sph, plane, ground,
  roundRectPath, addOutline, lerp, clamp,
} from '../core/utils.js';
import { WORLD } from './layout.js';

/* ------------------------------------------------------------------ */
/* Painted cross-section textures                                      */
/* ------------------------------------------------------------------ */
export function soilTexture(seed, width = 1536, height = 236) {
  const rng = mulberry32(seed);
  return canvasTexture(width, height, (ctx, w, h) => {
    // humus layer (top)
    const humusB = h * 0.17 + rngRange(rng, -8, 8);
    const brownB = h * 0.58 + rngRange(rng, -12, 10);

    const wave = (yBase, amp, color, phase = 0) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, yBase);
      for (let x = 0; x <= w; x += 24) {
        const y = yBase + Math.sin(x * 0.012 + phase) * amp + Math.sin(x * 0.031 + phase * 2.3) * amp * 0.5;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };

    // bottom rock layer
    ctx.fillStyle = '#8f8578';
    ctx.fillRect(0, 0, w, h);
    wave(brownB, 9, '#7d5a3c', 1.2);
    // earthy gradient in brown layer
    const g = ctx.createLinearGradient(0, humusB, 0, brownB + 8);
    g.addColorStop(0, 'rgba(110,78,50,0.55)');
    g.addColorStop(1, 'rgba(150,104,66,0.25)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    wave(humusB, 6, '#5a4534', 0.4);

    // rock / gravel layer: stacked stones
    for (let i = 0; i < Math.floor(w / 26); i++) {
      const x = rngRange(rng, 0, w);
      const y = rngRange(rng, brownB + 12, h - 8);
      const rx = rngRange(rng, 8, 26);
      const ry = rngRange(rng, 5, 13);
      const cols = ['#a0988a', '#938a7e', '#b0a697', '#857d72', '#9a9184'];
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rngRange(rng, -0.4, 0.4), 0, Math.PI * 2);
      ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = 'rgba(70,62,52,0.55)';
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x - rx * 0.2, y - ry * 0.3, rx * 0.45, ry * 0.3, 0, Math.PI * 1.05, Math.PI * 1.7);
      ctx.strokeStyle = 'rgba(255,250,238,0.35)';
      ctx.stroke();
      // moss tint occasionally
      if (rng() < 0.25) {
        ctx.beginPath();
        ctx.ellipse(x + rngRange(rng, -rx, rx), y - ry + 2, rx * 0.5, 3, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(110,140,70,0.45)';
        ctx.fill();
      }
    }

    // soil speckles & pebbles in brown layer
    for (let i = 0; i < w * 0.5; i++) {
      const x = rngRange(rng, 0, w);
      const y = rngRange(rng, humusB + 6, brownB - 2);
      ctx.fillStyle = rng() < 0.5 ? 'rgba(60,40,26,0.28)' : 'rgba(205,170,120,0.24)';
      ctx.fillRect(x, y, rngRange(rng, 1.5, 4.5), rngRange(rng, 1.5, 3.2));
    }
    for (let i = 0; i < w / 40; i++) {
      const x = rngRange(rng, 0, w);
      const y = rngRange(rng, humusB + 12, brownB - 8);
      ctx.beginPath();
      ctx.ellipse(x, y, rngRange(rng, 3, 8), rngRange(rng, 2, 5), rng() * 3, 0, Math.PI * 2);
      ctx.fillStyle = rng() < 0.5 ? '#b9ad99' : '#a09482';
      ctx.fill();
    }

    // fallen leaf scraps in the humus layer
    const leafCols = ['#c65a31', '#d98a3a', '#e3b243', '#a83a28'];
    for (let i = 0; i < w / 12; i++) {
      const x = rngRange(rng, 0, w);
      const y = rngRange(rng, 2, humusB - 2);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rngRange(rng, 0, Math.PI));
      ctx.beginPath();
      ctx.ellipse(0, 0, rngRange(rng, 3, 6), rngRange(rng, 1.5, 2.5), 0, 0, Math.PI * 2);
      ctx.fillStyle = leafCols[Math.floor(rng() * leafCols.length)];
      ctx.globalAlpha = 0.75;
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    // buried treasures: pottery shards & old coins
    const shards = 3 + Math.floor(w / 500);
    for (let i = 0; i < shards; i++) {
      const x = rngRange(rng, 60, w - 60);
      const y = rngRange(rng, humusB + 18, brownB - 12);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rngRange(rng, -0.5, 0.5));
      ctx.beginPath();
      ctx.moveTo(-22, -8);
      ctx.lineTo(4, -14);
      ctx.lineTo(24, -2);
      ctx.lineTo(16, 12);
      ctx.lineTo(-12, 10);
      ctx.lineTo(-24, 2);
      ctx.closePath();
      ctx.fillStyle = '#eadcc0';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#8d7a60';
      ctx.stroke();
      ctx.strokeStyle = '#4f7fa8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.quadraticCurveTo(0, -8, 12, 0);
      ctx.quadraticCurveTo(2, 5, -12, 0);
      ctx.stroke();
      ctx.restore();
      // coin nearby
      if (rng() < 0.8) {
        const cx = x + rngRange(rng, 30, 55) * (rng() < 0.5 ? -1 : 1);
        const cy = y + rngRange(rng, -8, 10);
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#d9ad4a';
        ctx.fill();
        ctx.strokeStyle = '#8a6a2a';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#6f5a34';
        ctx.fillRect(cx - 2.5, cy - 2.5, 5, 5);
      }
    }

    // roots reaching through the soil
    const rootCount = 3 + Math.floor(w / 420);
    for (let i = 0; i < rootCount; i++) {
      drawRoot(ctx, rngRange(rng, 50, w - 50), 0, rngRange(rng, 0.45, 0.95) * h, rngRange(rng, 20, 46), rng, 0);
    }

    // top & bottom edge lines
    ctx.fillStyle = 'rgba(40,28,20,0.55)';
    ctx.fillRect(0, 0, w, 3);
    ctx.fillStyle = 'rgba(38,30,24,0.5)';
    ctx.fillRect(0, h - 4, w, 4);
    // subtle side vignette
    const vg = ctx.createLinearGradient(0, 0, 0, h);
    vg.addColorStop(0, 'rgba(255,235,190,0.10)');
    vg.addColorStop(0.6, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(20,14,30,0.18)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });
}

function drawRoot(ctx, x, y, length, thickness, rng, depth) {
  ctx.save();
  ctx.lineCap = 'round';
  const segs = 7;
  const pts = [[x, y]];
  let cx = x, cy = y;
  for (let i = 0; i < segs; i++) {
    cx += rngRange(rng, -24, 24);
    cy += length / segs;
    pts.push([cx, cy]);
  }
  const draw = (w, color) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const [px, py] = pts[i - 1];
      const [qx, qy] = pts[i];
      ctx.quadraticCurveTo(px + (qx - px) * 0.2 + rngRange(rng, -6, 6), (py + qy) / 2, qx, qy);
    }
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  draw(thickness, '#3d2c20');
  draw(thickness * 0.45, '#6d4c33');
  // branches
  if (depth < 2 && length > 24) {
    const count = 1 + Math.floor(rng() * 2);
    for (let k = 0; k < count; k++) {
      const p = pts[2 + Math.floor(rng() * (pts.length - 3))];
      drawRoot(ctx, p[0], p[1], length * rngRange(rng, 0.3, 0.55), thickness * 0.55, rng, depth + 1);
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* Stone retaining wall texture                                        */
/* ------------------------------------------------------------------ */
export function stoneWallTexture(seed, wMeters = 16, hMeters = 2.6) {
  const rng = mulberry32(seed);
  const W = Math.round(wMeters * 96);
  const H = Math.round(hMeters * 96);
  return canvasTexture(W, H, (ctx, w, h) => {
    ctx.fillStyle = '#4c4943';
    ctx.fillRect(0, 0, w, h);
    const rows = Math.max(5, Math.round(hMeters / 0.34));
    const rowH = h / rows;
    const stoneCols = ['#9a9588', '#a8a091', '#8e897d', '#b3a996', '#979388', '#a39a87', '#8a8478'];
    for (let r = 0; r < rows; r++) {
      let x = -rngRange(rng, 0, 60);
      const y0 = r * rowH;
      while (x < w) {
        const bw = rngRange(rng, 42, 92);
        const pad = 3.5;
        const col = stoneCols[Math.floor(rng() * stoneCols.length)];
        const g = ctx.createLinearGradient(0, y0, 0, y0 + rowH);
        g.addColorStop(0, col);
        g.addColorStop(0.75, shade(col, -14));
        g.addColorStop(1, shade(col, -36));
        ctx.fillStyle = g;
        roundRectPath(ctx, x + pad, y0 + pad, bw - pad * 2, rowH - pad * 2, rngRange(rng, 5, 10));
        ctx.fill();
        // top-left highlight
        ctx.strokeStyle = 'rgba(255,248,230,0.35)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + pad + 5, y0 + pad + 3);
        ctx.lineTo(x + bw - pad - 8, y0 + pad + 3);
        ctx.stroke();
        // cracks
        if (rng() < 0.22) {
          ctx.strokeStyle = 'rgba(60,52,42,0.45)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          let cx = x + rngRange(rng, 12, bw - 12);
          let cy = y0 + pad + 2;
          ctx.moveTo(cx, cy);
          for (let k = 0; k < 3; k++) {
            cx += rngRange(rng, -7, 7);
            cy += rowH / 4;
            ctx.lineTo(cx, cy);
          }
          ctx.stroke();
        }
        x += bw;
      }
    }
    // mortar shading overlay + moss along joints and bottom
    const mossBlobs = Math.round(wMeters * 7);
    for (let i = 0; i < mossBlobs; i++) {
      const x = rngRange(rng, 0, w);
      const y = rng() < 0.55 ? rngRange(rng, h * 0.55, h) : rngRange(rng, 0, h);
      const rx = rngRange(rng, 10, 34);
      const ry = rngRange(rng, 4, 11);
      const gg = ctx.createRadialGradient(x, y, 0, x, y, rx);
      gg.addColorStop(0, 'rgba(104,136,64,0.62)');
      gg.addColorStop(0.6, 'rgba(88,120,56,0.32)');
      gg.addColorStop(1, 'rgba(88,120,56,0)');
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      ctx.translate(-x, -y);
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(x, y, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // dark bottom & top lip
    const vg = ctx.createLinearGradient(0, 0, 0, h);
    vg.addColorStop(0, 'rgba(255,244,214,0.10)');
    vg.addColorStop(0.75, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(25,24,34,0.4)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });
}

function shade(hex, amt) {
  const c = parseInt(hex.slice(1), 16);
  let r = clamp((c >> 16) + amt, 0, 255);
  let g = clamp(((c >> 8) & 255) + amt, 0, 255);
  let b = clamp((c & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

/* top of the shrine terrace: stone slabs with moss patches */
export function terraceTopTexture() {
  const rng = mulberry32(4411);
  return canvasTexture(1024, 512, (ctx, w, h) => {
    ctx.fillStyle = '#7b9a50';
    ctx.fillRect(0, 0, w, h);
    // mottled moss
    for (let i = 0; i < 260; i++) {
      ctx.beginPath();
      ctx.ellipse(rngRange(rng, 0, w), rngRange(rng, 0, h), rngRange(rng, 12, 60), rngRange(rng, 8, 30), rng() * 3, 0, Math.PI * 2);
      ctx.fillStyle = rng() < 0.5 ? 'rgba(88,122,58,0.3)' : 'rgba(150,176,88,0.25)';
      ctx.fill();
    }
    // stone slabs grouped along the axis and around shrine
    const slabs = [
      [480, 40, 300, 180], [500, 235, 270, 150], [470, 390, 320, 120],
      [780, 100, 180, 260], [210, 150, 140, 240], [760, 370, 200, 120],
    ];
    slabs.forEach(([x, y, sw, sh]) => {
      ctx.fillStyle = '#aaa698';
      roundRectPath(ctx, x, y, sw, sh, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,64,56,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,248,230,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 6);
      ctx.lineTo(x + sw - 10, y + 6);
      ctx.stroke();
      // moss creeping over slab edges
      for (let k = 0; k < 8; k++) {
        ctx.beginPath();
        ctx.ellipse(x + rngRange(rng, 0, sw), y + (rng() < 0.5 ? 0 : sh), rngRange(rng, 8, 26), rngRange(rng, 4, 10), 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(104,138,64,0.55)';
        ctx.fill();
      }
    });
    // scattered pebbles & fallen leaves
    for (let i = 0; i < 90; i++) {
      const x = rngRange(rng, 0, w), y = rngRange(rng, 0, h);
      ctx.fillStyle = rng() < 0.4 ? 'rgba(225,170,60,0.65)' : 'rgba(180,175,160,0.5)';
      ctx.beginPath();
      ctx.ellipse(x, y, rngRange(rng, 2, 5), rngRange(rng, 1.5, 3), rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function mossTexture() {
  const rng = mulberry32(777);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#6e9346';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 240; i++) {
      ctx.beginPath();
      ctx.ellipse(rngRange(rng, 0, w), rngRange(rng, 0, h), rngRange(rng, 10, 48), rngRange(rng, 6, 26), rng() * 3, 0, Math.PI * 2);
      const t = rng();
      ctx.fillStyle = t < 0.4 ? 'rgba(88,124,58,0.32)' : t < 0.75 ? 'rgba(146,176,86,0.28)' : 'rgba(170,182,82,0.2)';
      ctx.fill();
    }
    for (let i = 0; i < 360; i++) {
      const x = rngRange(rng, 0, w), y = rngRange(rng, 0, h);
      ctx.strokeStyle = rng() < 0.5 ? 'rgba(70,104,50,0.45)' : 'rgba(168,190,104,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + rngRange(rng, -2, 2), y - rngRange(rng, 3, 7));
      ctx.stroke();
    }
    // tiny fallen leaves
    for (let i = 0; i < 26; i++) {
      ctx.save();
      ctx.translate(rngRange(rng, 0, w), rngRange(rng, 0, h));
      ctx.rotate(rng() * 3);
      ctx.fillStyle = rng() < 0.5 ? 'rgba(224,120,46,0.75)' : 'rgba(240,196,70,0.75)';
      ctx.beginPath();
      ctx.ellipse(0, 0, rngRange(rng, 3, 6), rngRange(rng, 1.5, 2.5), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, { repeat: [4, 4] });
}

/* ------------------------------------------------------------------ */
/* Build base                                                          */
/* ------------------------------------------------------------------ */
export function buildBase(ctx) {
  const root = group(ctx.scene, 'base');
  const { HALF, SOIL_DEPTH, stage, pond } = WORLD;

  /* ---------- Side walls ---------- */
  const wallMats = {};
  const frontTex = soilTexture(101, 1536, 236);
  const backTex = soilTexture(202, 1536, 236);
  const leftTex = soilTexture(303, 1536, 236);
  const rightTex = soilTexture(404, 1536, 236);
  const mkWallMat = (tex) => new THREE.MeshBasicMaterial({ map: tex, fog: false });

  // helper for a plane piece with UVs mapped to the whole 24 x 3.2 face
  const soilPiece = (parent, x0, x1, y0, y1, z, faceNormal, tex) => {
    const w = x1 - x0, h = y1 - y0;
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const px = x0 + uv.getX(i) * w + HALF; // 0..24
      const py = y0 + uv.getY(i) * h;        // y
      uv.setXY(i, px / 24, (py + SOIL_DEPTH) / SOIL_DEPTH);
    }
    uv.needsUpdate = true;
    const m = new THREE.Mesh(geo, mkWallMat(tex));
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
    if (faceNormal === 'left') { m.rotation.y = -Math.PI / 2; m.position.x = x1; } // x = -12 plane, extents along z
    if (faceNormal === 'right') { m.rotation.y = Math.PI / 2; m.position.x = x0; }
    if (faceNormal === 'back') { m.rotation.y = Math.PI; }
    m.receiveShadow = false;
    parent.add(m);
    return m;
  };

  /* Front wall with a cut-out for the pond cross-section.
     The piece x-range logic assumes we are looking at the +z face. */
  const sinT = Math.sin(1.18);
  const holeL = pond.x - pond.r * sinT;
  const holeR = pond.x + pond.r * sinT;
  const holeTop = 0.0;
  const holeBottom = -1.2;
  // left piece
  soilPiece(root, -HALF, holeL, -SOIL_DEPTH, holeTop, HALF, 'front', frontTex);
  // right piece
  soilPiece(root, holeR, HALF, -SOIL_DEPTH, holeTop, HALF, 'front', frontTex);
  // piece below hole
  soilPiece(root, holeL, holeR, -SOIL_DEPTH, holeBottom, HALF, 'front', frontTex);

  // back wall: full
  {
    const geo = new THREE.PlaneGeometry(24, SOIL_DEPTH);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i));
    const m = new THREE.Mesh(geo, mkWallMat(backTex));
    m.position.set(0, -SOIL_DEPTH / 2, -HALF);
    m.rotation.y = Math.PI;
    root.add(m);
  }
  // left wall (x=-12), local x maps to world z
  {
    const geo = new THREE.PlaneGeometry(24, SOIL_DEPTH);
    const m = new THREE.Mesh(geo, mkWallMat(leftTex));
    m.position.set(-HALF, -SOIL_DEPTH / 2, 0);
    m.rotation.y = -Math.PI / 2;
    root.add(m);
  }
  // right wall (x=12)
  {
    const geo = new THREE.PlaneGeometry(24, SOIL_DEPTH);
    const m = new THREE.Mesh(geo, mkWallMat(rightTex));
    m.position.set(HALF, -SOIL_DEPTH / 2, 0);
    m.rotation.y = Math.PI / 2;
    root.add(m);
  }

  // thin plinth lines top and bottom
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x3d322a, fog: false });
  const edgeBottom = 0x2a2420;
  // top rim of the soil section
  box(root, 24.06, 0.06, 0.04, edgeMat, 0, 0.01, HALF, { cast: false, receive: false });
  box(root, 24.06, 0.06, 0.04, new THREE.MeshBasicMaterial({ color: edgeBottom, fog: false }), 0, -SOIL_DEPTH, HALF, { cast: false, receive: false });
  box(root, 0.04, 0.06, 24.06, edgeMat, -HALF, 0.01, 0, { cast: false, receive: false });
  box(root, 0.04, 0.06, 24.06, edgeMat, HALF, 0.01, 0, { cast: false, receive: false });
  box(root, 24.06, 0.06, 0.04, edgeMat, 0, 0.01, -HALF, { cast: false, receive: false });

  /* ---------- Ground: moss lawn ---------- */
  const mossMap = mossTexture();
  const mossMat = ctx.M.toon(0xffffff, { map: mossMap });
  // front & middle lawn (z -4 .. 12)
  ground(root, 24, 16, mossMat, 0, 0, 4);
  // left back strip behind the atelier (z -12 .. -4)
  const mossMatBack = ctx.M.toon(0xe6dcc0, { map: mossMap });
  ground(root, 8, 8, mossMatBack, -8, 0, -8);

  // soft moss mounds around the lawn for relief
  const moundMat = ctx.M.toon(PAL.mossDark);
  const moundMat2 = ctx.M.toon(PAL.mossLight);
  const rng = mulberry32(3131);
  const moundSpots = [
    [-3.4, -3.0, 0.75, 0.22], [-1.4, 5.4, 0.9, 0.24], [3.4, 3.4, 0.6, 0.18],
    [-10.9, -2.6, 0.65, 0.22], [5.0, 11.1, 0.55, 0.2], [-1.6, 8.2, 0.5, 0.16],
    [10.7, 0.4, 0.55, 0.17], [-5.6, -3.1, 0.6, 0.2], [2.2, -3.2, 0.5, 0.14],
  ];
  moundSpots.forEach(([x, z, r, hh], i) => {
    sph(root, 1, i % 2 ? moundMat : moundMat2, x, 0, z, {
      sx: r, sy: hh, sz: r * 0.75, ry: rng() * 3, seg: 14, ws: 18, hs: 8,
      cast: false, receive: true, thetaLength: Math.PI / 2, order: 0,
    });
  });

  /* ---------- High terrace (stone retaining wall) ---------- */
  const sw = stage.x1 - stage.x0; // 16
  const sd = stage.z1 - stage.z0; // 8
  const frontStoneTex = stoneWallTexture(501, sw, stage.top);
  const leftStoneTex = stoneWallTexture(502, sd, stage.top);
  const backStoneTex = stoneWallTexture(503, sw, stage.top);
  const rightStoneTex = stoneWallTexture(504, sd, stage.top);
  const topTex = terraceTopTexture();
  const stoneSideMat = (t) => ctx.M.toon(0xffffff, { map: t });
  const stoneMats = [
    stoneSideMat(rightStoneTex),  // +x
    stoneSideMat(leftStoneTex),   // -x
    ctx.M.toon(0xffffff, { map: topTex }), // +y
    ctx.M.toon(PAL.stoneDark),    // -y
    stoneSideMat(frontStoneTex),  // +z
    stoneSideMat(backStoneTex),   // -z
  ];
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(sw, stage.top, sd), stoneMats);
  terrace.position.set((stage.x0 + stage.x1) / 2, stage.top / 2, (stage.z0 + stage.z1) / 2);
  terrace.castShadow = true;
  terrace.receiveShadow = true;
  terrace.name = 'shrineTerrace';
  root.add(terrace);

  // corner cap stones for a hand-built feel
  const capMat = ctx.M.toon(PAL.stoneLight);
  const capMat2 = ctx.M.toon(PAL.stone);
  box(root, 0.55, 0.32, 0.55, capMat, stage.x0 + 0.2, stage.top - 0.14, stage.z1 - 0.2, { cast: true });
  box(root, 0.75, 0.28, 0.4, capMat2, stage.x0 + 0.36, 0.34, stage.z1 + 0.01, { cast: true });
  box(root, 0.5, 0.3, 0.55, capMat2, stage.x0 - 0.01, 0.62, stage.z1 - 0.36, { cast: true });
  addOutline(terrace, 0.02);

  // a stone border base where the terrace meets the lawn
  box(root, sw + 0.16, 0.18, 0.14, ctx.M.toon(PAL.stoneDark), (stage.x0 + stage.x1) / 2, 0.09, stage.z1 + 0.06, { cast: false });
  box(root, 0.14, 0.18, sd + 0.16, ctx.M.toon(PAL.stoneDark), stage.x0 - 0.06, 0.09, (stage.z0 + stage.z1) / 2, { cast: false });

  /* ---------- Under-deck storage & foundation stones ---------- */
  const r = WORLD.room;
  const rng2 = mulberry32(888);
  // foundation stones (礎石)
  const baseStoneMat = ctx.M.toon(PAL.stone);
  const postMat = ctx.M.toon(PAL.woodDark);
  const postX = [r.x0 + 0.35, r.x0 + 2.3, r.x0 + 4.3, r.x0 + 6.2, r.x1 - 0.5];
  const postZ = [r.z0 + 0.35, r.z0 + 2.3, r.z0 + 4.3, r.z0 + 6.2, r.z1 - 0.35];
  const postPositions = [];
  postX.forEach((x) => { postPositions.push([x, r.z0 + 0.35], [x, r.z1 - 0.35]); });
  postZ.slice(1, -1).forEach((z) => { postPositions.push([r.x0 + 0.35, z], [r.x1 - 0.5, z]); });
  postPositions.forEach(([x, z]) => {
    cylB(root, 0.2, 0.26, 0.12, baseStoneMat, x, 0, z, { seg: 8, cast: true });
    boxB(root, 0.16, 0.46, 0.16, postMat, x, 0.12, z, { cast: true });
  });

  // under-deck props: ceramic jars, crates, old pots
  const jarMat = ctx.M.toon(0x8a6a55);
  const jarMat2 = ctx.M.toon(0x5c6b78);
  const crateMat = ctx.M.toon(PAL.woodMid);
  const crateMat2 = ctx.M.toon(PAL.woodWarm);
  const potMat = ctx.M.toon(0xb37a58);
  const ud = group(root, 'underDeck');
  const jar1 = cylB(ud, 0.13, 0.19, 0.34, jarMat, -5.15, 0.02, -0.2, { seg: 12 });
  sph(ud, 0.13, jarMat, -5.15, 0.37, -0.2, { sy: 0.5, cast: false });
  cinch(ud, jar1, 0.36, 0.19, ctx.M.toon(PAL.paper));
  cylB(ud, 0.1, 0.15, 0.28, jarMat2, -4.35, 0.02, 0.28, { seg: 12 });
  sph(ud, 0.1, jarMat2, -4.35, 0.31, 0.28, { sy: 0.5, cast: false });
  boxB(ud, 0.5, 0.32, 0.38, crateMat, -5.85, 0.02, 0.45, { ry: 0.15 });
  boxB(ud, 0.42, 0.26, 0.32, crateMat2, -5.8, 0.34, 0.42, { ry: -0.1 });
  // crate slat lines
  boxB(ud, 0.06, 0.32, 0.4, ctx.M.toon(PAL.woodDark), -5.85, 0.02, 0.45, { cast: false });
  // old flower pots
  cylB(ud, 0.16, 0.11, 0.22, potMat, -10.35, 0.02, 0.6, { seg: 10 });
  cylB(ud, 0.13, 0.095, 0.18, potMat, -9.85, 0.02, 0.72, { seg: 10, rz: 0.1 });
  // side under-deck (right veranda): more jars
  cylB(ud, 0.11, 0.16, 0.3, jarMat, -3.75, 0.02, -3.0, { seg: 12 });
  sph(ud, 0.11, jarMat, -3.75, 0.33, -3.0, { sy: 0.5, cast: false });
  boxB(ud, 0.42, 0.28, 0.3, crateMat2, -3.72, 0.02, -4.0, { ry: 0.3 });

  ctx.reg('base', root);

  /* placeholder pond section until the pond module takes over (stage 2) */
  const ph = new THREE.Mesh(
    new THREE.PlaneGeometry(holeR - holeL, holeTop - holeBottom),
    new THREE.MeshBasicMaterial({ color: 0x66bfe0, fog: false })
  );
  ph.position.set((holeL + holeR) / 2, (holeTop + holeBottom) / 2, HALF + 0.01);
  ph.name = 'pondSectionPlaceholder';
  root.add(ph);
  ctx.pondPlaceholder = ph;
  ctx.pondHole = { left: holeL, right: holeR, top: holeTop, bottom: holeBottom };

  return root;
}

/* small band around a jar neck */
function cinch(parent, jar, y, radius, mat) {
  const t = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 6, 16), mat);
  t.rotation.x = Math.PI / 2;
  t.position.set(jar.position.x, y, jar.position.z);
  parent.add(t);
}