import * as THREE from 'three';
import { PAL } from '../core/materials.js';
import {
  group, canvasTexture, mulberry32, rngRange, box, boxB, cylB, cyl, sph, cone, torus,
  plane, ground, addOutline,
} from '../core/utils.js';
import { WORLD } from './layout.js';

/* ------------------------------------------------------------------ */
/* Procedural painted textures                                         */
/* ------------------------------------------------------------------ */
function deckTexture() {
  const rng = mulberry32(1201);
  return canvasTexture(512, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#b07a45';
    ctx.fillRect(0, 0, w, h);
    const boards = 9;
    for (let i = 0; i < boards; i++) {
      const x = (i * w) / boards;
      const bw = w / boards;
      const g = ctx.createLinearGradient(x, 0, x + bw, 0);
      const t = rng();
      g.addColorStop(0, t < 0.5 ? '#b8834f' : '#ad7743');
      g.addColorStop(0.5, t < 0.5 ? '#c7935c' : '#bd8952');
      g.addColorStop(1, t < 0.5 ? '#b27d49' : '#b6814b');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, bw, h);
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = `rgba(255,236,200,${rngRange(rng, 0.10, 0.26)})`;
        const sx = x + rngRange(rng, 6, bw - 10);
        ctx.fillRect(sx, rngRange(rng, 0, h * 0.5), 2.5, rngRange(rng, h * 0.2, h * 0.6));
      }
      for (let k = 0; k < 10; k++) {
        ctx.strokeStyle = `rgba(95,58,30,${rngRange(rng, 0.12, 0.3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        const gx = x + rngRange(rng, 4, bw - 4);
        const gy = rngRange(rng, 0, h);
        ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + rngRange(rng, -4, 4), gy + 40, gx + rngRange(rng, -3, 3), gy + 90);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(66,38,22,0.75)';
      ctx.fillRect(x, 0, 2.5, h);
      ctx.fillStyle = 'rgba(255,230,190,0.3)';
      ctx.fillRect(x + 3, 0, 1.5, h);
    }
    for (let i = 0; i < 8; i++) {
      const x = rngRange(rng, 0, w - 52);
      const y = rngRange(rng, 40, h - 40);
      ctx.fillStyle = 'rgba(70,42,24,0.55)';
      ctx.fillRect(x, y, 52, 2.5);
    }
    const vg = ctx.createLinearGradient(0, 0, w, h);
    vg.addColorStop(0, 'rgba(255,224,170,0.15)');
    vg.addColorStop(0.5, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(70,42,60,0.14)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });
}

function woodBoardTexture(seed, base = '#5c4132') {
  const rng = mulberry32(seed);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const rows = 9;
    for (let i = 0; i < rows; i++) {
      const y = (i * h) / rows;
      const rh = h / rows;
      ctx.fillStyle = i % 2 ? 'rgba(255,225,180,0.045)' : 'rgba(0,0,0,0.05)';
      ctx.fillRect(0, y, w, rh);
      for (let k = 0; k < 6; k++) {
        ctx.strokeStyle = `rgba(32,20,14,${rngRange(rng, 0.15, 0.32)})`;
        ctx.lineWidth = 1.4;
        const gy = y + rngRange(rng, 4, rh - 4);
        ctx.beginPath();
        ctx.moveTo(rngRange(rng, 0, w * 0.3), gy);
        ctx.quadraticCurveTo(rngRange(rng, w * 0.4, w * 0.6), gy + rngRange(rng, -3, 3), rngRange(rng, w * 0.7, w), gy);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(28,17,12,0.6)';
      ctx.fillRect(0, y, w, 2.5);
      ctx.fillStyle = 'rgba(255,225,185,0.14)';
      ctx.fillRect(0, y + 3, w, 1.5);
    }
  });
}

function roofTileTexture() {
  const rng = mulberry32(911);
  return canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#3a4250';
    ctx.fillRect(0, 0, w, h);
    const rows = 14;
    for (let r = 0; r < rows; r++) {
      const y = (r * h) / rows;
      const rh = h / rows;
      ctx.fillStyle = 'rgba(16,20,30,0.7)';
      ctx.fillRect(0, y, w, 4);
      const g = ctx.createLinearGradient(0, y, 0, y + rh);
      g.addColorStop(0, '#78849a');
      g.addColorStop(0.22, '#596579');
      g.addColorStop(0.7, '#434d5f');
      g.addColorStop(1, '#2f3644');
      ctx.fillStyle = g;
      ctx.fillRect(0, y + 4, w, rh - 4);
    }
    const cols = 16;
    for (let c = 0; c < cols; c++) {
      const x = (c * w) / cols;
      const cw = w / cols;
      ctx.fillStyle = 'rgba(18,22,34,0.62)';
      ctx.fillRect(x, 0, 4, h);
      ctx.fillStyle = 'rgba(175,192,216,0.26)';
      ctx.fillRect(x + 4, 0, 2.5, h);
      for (let r = 0; r < rows; r++) {
        if ((r + c) % 2 === 0) {
          const y = (r * h) / rows;
          ctx.fillStyle = 'rgba(150,170,200,0.22)';
          ctx.fillRect(x + 6, y + 6, cw - 9, 3);
        }
      }
    }
    for (let i = 0; i < 34; i++) {
      ctx.fillStyle = `rgba(205,225,245,${rngRange(rng, 0.12, 0.26)})`;
      ctx.fillRect(rngRange(rng, 0, w), rngRange(rng, 0, h), rngRange(rng, 8, 30), 2.2);
    }
    const vg = ctx.createLinearGradient(0, 0, 0, h);
    vg.addColorStop(0, 'rgba(255,210,150,0.10)');
    vg.addColorStop(1, 'rgba(34,30,60,0.18)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });
}

function doorTexture() {
  const rng = mulberry32(1307);
  return canvasTexture(320, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, 'rgba(222,242,248,0.52)');
    g.addColorStop(0.55, 'rgba(198,226,236,0.36)');
    g.addColorStop(1, 'rgba(236,246,245,0.24)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const blobs = [
      [w * 0.62, h * 0.42, 90, 130, 'rgba(120,160,80,0.16)'],
      [w * 0.3, h * 0.55, 60, 90, 'rgba(230,120,60,0.13)'],
      [w * 0.72, h * 0.72, 70, 80, 'rgba(110,180,210,0.14)'],
    ];
    blobs.forEach(([cx, cy, rx, ry, c]) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.translate(-cx, -cy);
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(cx, cy, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });
    ctx.save();
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.moveTo(-40, h * 0.6);
    ctx.lineTo(w * 0.7, -30);
    ctx.moveTo(10, h * 0.82);
    ctx.lineTo(w * 0.9, 30);
    ctx.stroke();
    ctx.restore();

    const wood = '#4a3427';
    const woodHi = '#6d503a';
    ctx.fillStyle = wood;
    const B = 18;
    ctx.fillRect(0, 0, w, B);
    ctx.fillRect(0, h - B, w, B);
    ctx.fillRect(0, 0, B, h);
    ctx.fillRect(w - B, 0, B, h);
    const vx = [w * 0.33, w * 0.67];
    const hy = [h * 0.2, h * 0.4, h * 0.6, h * 0.8];
    vx.forEach((x) => ctx.fillRect(x - 5, 0, 10, h));
    hy.forEach((y) => ctx.fillRect(0, y - 5, w, 10));
    ctx.fillStyle = woodHi;
    ctx.fillRect(2, 2, w - 4, 3);
    ctx.fillRect(2, 2, 3, h - 4);
    vx.forEach((x) => ctx.fillRect(x - 4, 0, 2, h));
    ctx.fillStyle = 'rgba(20,14,10,0.45)';
    ctx.fillRect(B, h - B - 26, w - B * 2, 26);
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = 'rgba(255,220,170,0.12)';
      ctx.fillRect(rngRange(rng, 20, w - 30), rngRange(rng, 20, h - 24), rngRange(rng, 12, 40), 2);
    }
  });
}

function transomTexture() {
  return canvasTexture(640, 96, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fff2d2');
    g.addColorStop(0.5, '#ffe9be');
    g.addColorStop(1, '#f8dfae');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = 'rgba(210,170,110,0.2)';
      ctx.fillRect((i * 97) % w, (i * 37) % h, 20, 2);
    }
    for (let x = 0; x <= w; x += 16) {
      ctx.fillStyle = '#4a3427';
      ctx.fillRect(x, 0, 4.5, h);
      ctx.fillStyle = 'rgba(120,88,60,0.6)';
      ctx.fillRect(x + 4.5, 0, 1.5, h);
    }
    ctx.fillStyle = '#3f2d21';
    ctx.fillRect(0, 0, w, 9);
    ctx.fillRect(0, h - 9, w, 9);
    ctx.fillRect(0, h * 0.5 - 3, w, 6);
    ctx.fillStyle = 'rgba(255,222,170,0.25)';
    ctx.fillRect(0, 9, w, 2);
  });
}

function rightWallTexture(wM, hM, zFront, zBack, windowZ, windowY, winR, yBase, yTop) {
  const rng = mulberry32(1502);
  const W = 1024;
  const H = Math.round((W * hM) / wM);
  return canvasTexture(W, H, (ctx, w, h) => {
    ctx.fillStyle = '#f3ead7';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = rngRange(rng, 0, w), y = rngRange(rng, 0, h * 0.68);
      const rr = rngRange(rng, 14, 60);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr);
      g.addColorStop(0, rng() < 0.5 ? 'rgba(214,198,170,0.22)' : 'rgba(255,250,238,0.28)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, rr, 0, Math.PI * 2);
      ctx.fill();
    }
    const woodTopY = h * (1 - (1.86 - yBase) / (yTop - yBase));
    ctx.fillStyle = '#5c4132';
    ctx.fillRect(0, woodTopY, w, h - woodTopY);
    const rows = 7;
    const rowH = (h - woodTopY) / rows;
    for (let i = 0; i < rows; i++) {
      const y = woodTopY + i * rowH;
      ctx.fillStyle = i % 2 ? 'rgba(255,220,175,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, w, rowH);
      ctx.fillStyle = 'rgba(26,16,10,0.6)';
      ctx.fillRect(0, y, w, 2.5);
      for (let k = 0; k < 8; k++) {
        ctx.strokeStyle = `rgba(30,19,13,${rngRange(rng, 0.14, 0.3)})`;
        ctx.lineWidth = 1.4;
        const gy = y + rngRange(rng, 5, rowH - 5);
        ctx.beginPath();
        ctx.moveTo(rngRange(rng, 0, w * 0.4), gy);
        ctx.lineTo(rngRange(rng, w * 0.5, w), gy + rngRange(rng, -2, 2));
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#4a3427';
    ctx.fillRect(0, woodTopY - 12, w, 15);
    ctx.fillStyle = 'rgba(255,224,180,0.25)';
    ctx.fillRect(0, woodTopY - 12, w, 2.5);

    const zToX = (z) => ((zFront - z) / (zFront - zBack)) * w;
    [-0.5, -3.0, -6.62, -9.25].forEach((z) => {
      const x = zToX(z);
      ctx.fillStyle = '#4a3427';
      ctx.fillRect(x - 9, 0, 18, h);
      ctx.fillStyle = 'rgba(255,224,180,0.22)';
      ctx.fillRect(x - 9, 0, 3, h);
      ctx.fillStyle = 'rgba(20,14,20,0.25)';
      ctx.fillRect(x + 6, 0, 3, h);
    });
    ctx.fillStyle = '#433023';
    ctx.fillRect(0, 0, w, 18);
    ctx.fillStyle = 'rgba(255,224,180,0.22)';
    ctx.fillRect(0, 18, w, 3);

    const cx = zToX(windowZ);
    const cy = ((yTop - windowY) / (yTop - yBase)) * h;
    const rr = (winR / (yTop - yBase)) * h;
    ctx.beginPath();
    ctx.arc(cx, cy, rr + 13, 0, Math.PI * 2);
    ctx.fillStyle = '#4a3427';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, rr + 13, Math.PI * 1.05, Math.PI * 1.65);
    ctx.strokeStyle = 'rgba(255,224,180,0.3)';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#4a3427';
    ctx.fillRect(cx - 2.5, cy - rr, 5, rr * 2);
    ctx.fillRect(cx - rr, cy - 2.5, rr * 2, 5);
    ctx.fillStyle = 'rgba(80,60,40,0.15)';
    ctx.fillRect(cx - rr, cy + rr + 12, rr * 2, 6);

    const vg = ctx.createLinearGradient(0, h * 0.65, 0, h);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(30,22,30,0.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });
}

function tatamiTexture() {
  const rng = mulberry32(1604);
  const W = 1024, H = 1024;
  return canvasTexture(W, H, (ctx, w, h) => {
    const cols = 4, rows = 5;
    const cw = w / cols, ch = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw, y = r * ch;
        const tone = Math.round(rngRange(rng, -8, 8));
        ctx.fillStyle = `rgb(${208 + tone},${190 + tone},${126 + tone})`;
        ctx.fillRect(x, y, cw, ch);
        for (let ly = 4; ly < ch - 4; ly += 4) {
          ctx.fillStyle = `rgba(150,132,72,${rngRange(rng, 0.16, 0.3)})`;
          ctx.fillRect(x + 10, y + ly, cw - 20, 1.4);
          ctx.fillStyle = 'rgba(255,244,200,0.14)';
          ctx.fillRect(x + 10, y + ly + 1.5, cw - 20, 1);
        }
        if (rng() < 0.4) {
          const gx = x + rngRange(rng, 20, cw - 20), gy = y + rngRange(rng, 20, ch - 20);
          const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 60);
          g.addColorStop(0, 'rgba(255,240,180,0.18)');
          g.addColorStop(1, 'rgba(255,240,180,0)');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, cw, ch);
        }
        ctx.fillStyle = '#586840';
        ctx.fillRect(x, y, 9, ch);
        ctx.fillRect(x + cw - 9, y, 9, ch);
        ctx.fillStyle = 'rgba(200,220,150,0.25)';
        ctx.fillRect(x + 2, y, 1.5, ch);
        ctx.fillRect(x + cw - 8, y, 1.5, ch);
        ctx.fillStyle = 'rgba(70,56,30,0.55)';
        ctx.fillRect(x, y, cw, 2);
        ctx.fillRect(x, y, 2, ch);
      }
    }
    const vg = ctx.createLinearGradient(0, h, w, 0);
    vg.addColorStop(0, 'rgba(255,214,150,0.18)');
    vg.addColorStop(0.45, 'rgba(255,214,150,0.03)');
    vg.addColorStop(1, 'rgba(60,50,90,0.14)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });
}

function bambooRollTexture() {
  return canvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#c9a45a';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(120,86,36,0.5)' : 'rgba(255,230,170,0.35)';
      ctx.fillRect((i * w) / 32, 0, 2, h);
      ctx.fillStyle = 'rgba(70,46,20,0.4)';
      ctx.fillRect((i * w) / 32 + 5, 0, 1, h);
    }
    ctx.fillStyle = 'rgba(70,44,20,0.6)';
    for (let y = 8; y < h; y += 16) ctx.fillRect(0, y, w, 2);
  });
}

/* ------------------------------------------------------------------ */
/* Build atelier                                                       */
/* ------------------------------------------------------------------ */
export function buildRoom(ctx) {
  const root = group(ctx.scene, 'room');
  const r = WORLD.room;
  const deckY = r.baseY;
  const floorY = r.floorY;
  const wallTop = 3.86;
  const wx0 = r.wallX0;
  const wx1 = r.wallX1;
  const wz0 = r.wallZ0;
  const wz1 = r.wallZ1;
  const cx = (wx0 + wx1) / 2;
  const cz = (wz0 + wz1) / 2;
  const wallW = wx1 - wx0;
  const wallD = wz1 - wz0;
  const M = ctx.M;

  const woodDark = M.toon(PAL.woodDark);
  const woodMid = M.toon(PAL.woodMid);
  const woodWarm = M.toon(PAL.woodWarm);
  const woodLight = M.toon(PAL.woodLight);
  const plaster = M.toon(PAL.plaster);
  const plasterShade = M.toon(PAL.plasterShade);
  const brass = M.toon(PAL.brass);
  const brassLight = M.toon(PAL.brassLight);
  const stoneMat = M.toon(PAL.stone);
  const stoneLight = M.toon(PAL.stoneLight);

  /* ============ 1. Wooden deck platform & steps ============ */
  const deckTex = deckTexture();
  const deckMatTop = M.toon(0xffffff, { map: deckTex });
  const deckMats = [woodDark, woodDark, deckMatTop, woodDark, woodDark, woodDark];
  const deckW = r.x1 - r.x0;
  const deckD = r.z1 - r.z0;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(deckW, 0.14, deckD), deckMats);
  deck.position.set((r.x0 + r.x1) / 2, deckY - 0.07, (r.z0 + r.z1) / 2);
  deck.castShadow = true;
  deck.receiveShadow = true;
  root.add(deck);
  boxB(root, deckW + 0.06, 0.16, 0.12, woodDark, (r.x0 + r.x1) / 2, deckY - 0.18, r.z1 + 0.02, { cast: true });
  boxB(root, 0.12, 0.16, deckD + 0.06, woodDark, r.x1 + 0.02, deckY - 0.18, (r.z0 + r.z1) / 2, { cast: true });
  boxB(root, 0.12, 0.16, deckD + 0.06, woodDark, r.x0 - 0.02, deckY - 0.18, (r.z0 + r.z1) / 2, { cast: true });

  const stepX = r.stairX;
  const stepW = 1.7;
  const stepMat = M.toon(0xffffff, { map: deckTex });
  const stepDefs = [
    { top: 0.45, z0: r.z1, z1: r.z1 + 0.34 },
    { top: 0.31, z0: r.z1 + 0.34, z1: r.z1 + 0.68 },
    { top: 0.17, z0: r.z1 + 0.68, z1: r.z1 + 1.02 },
  ];
  stepDefs.forEach((s) => {
    const d = s.z1 - s.z0;
    const h = s.top - 0.02;
    boxB(root, stepW, h, d, stepMat, stepX, 0.02, (s.z0 + s.z1) / 2, { cast: true });
    boxB(root, stepW + 0.02, 0.06, d + 0.04, woodWarm, stepX, s.top - 0.06, (s.z0 + s.z1) / 2, { cast: true });
  });
  boxB(root, 0.1, 0.42, 1.04, woodMid, stepX - stepW / 2 - 0.02, 0.02, r.z1 + 0.52, { cast: true, rx: 0.26 });
  boxB(root, 0.1, 0.42, 1.04, woodMid, stepX + stepW / 2 + 0.02, 0.02, r.z1 + 0.52, { cast: true, rx: 0.26 });

  // stepping stone + slippers (人刚离开的痕迹)
  cylB(root, 0.62, 0.68, 0.12, stoneMat, stepX, 0, r.z1 + 1.5, { seg: 10, cast: true });
  cylB(root, 0.5, 0.54, 0.07, stoneLight, stepX + 0.08, 0.1, r.z1 + 1.55, { seg: 9, cast: false });
  const slipperMat = M.toon(0xe9dcc2);
  const slipperDark = M.toon(0x56617a);
  const slippers = group(root, 'slippers');
  [
    [-0.12, 0, 0.14], [0.14, 0.03, -0.1],
  ].forEach(([dx, dz, ry]) => {
    boxB(slippers, 0.2, 0.055, 0.42, slipperMat, stepX + dx, 0.17, r.z1 + 1.44 + dz, { ry, cast: false });
    boxB(slippers, 0.17, 0.05, 0.17, slipperDark, stepX + dx + Math.sin(ry) * 0.1, 0.215, r.z1 + 1.44 + dz + Math.cos(ry) * 0.1, { ry, cast: false });
  });

  /* ============ 2. Tatami floor ============ */
  const tatamiMat = M.toon(0xffffff, { map: tatamiTexture() });
  plane(root, wallW - 0.04, wallD - 0.04, tatamiMat, cx, floorY + 0.012, cz, { rx: -Math.PI / 2, cast: false, receive: true });
  boxB(root, wallW, 0.035, 0.12, woodDark, cx, floorY, wz1 - 0.06, { cast: false });
  boxB(root, 0.12, 0.035, wallD, woodDark, wx1 - 0.06, floorY, cz, { cast: false });
  boxB(root, wallW, 0.035, 0.12, woodDark, cx, floorY, wz0 + 0.06, { cast: false });

  /* ============ 3. Front wall: sliding glass doors + transom ============ */
  const doorTex = doorTexture();
  const bayW = 1.63;
  const bayXs = [-10.06, -8.38, -6.70, -5.02];
  const doorMat = new THREE.MeshBasicMaterial({
    map: doorTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
  });
  doorMat.alphaTest = 0.02;
  function addDoor(x, z, flip = false) {
    const m = plane(root, bayW, 2.5, doorMat, x, floorY + 1.27, z, { ry: flip ? Math.PI : 0, cast: false, receive: false, order: 2 });
    m.name = 'shojiDoor';
    return m;
  }
  // bay 3 is open; its door is slid over onto bay 2 (stacked) so the opening matches doorGap
  addDoor(bayXs[0], wz1);
  addDoor(bayXs[1], wz1, true);
  addDoor(bayXs[1] + 0.04, wz1 - 0.055, true);
  addDoor(bayXs[3], wz1);
  box(root, wallW, 0.09, 0.16, woodDark, cx, floorY + 0.045, wz1, { cast: false });
  box(root, wallW, 0.1, 0.16, woodDark, cx, floorY + 2.53, wz1, { cast: false });
  boxB(root, 0.22, wallTop - floorY, 0.18, woodDark, wx1 - 0.11, floorY, wz1, { cast: true });
  const transomMat = M.basic(0xffffff, { map: transomTexture() });
  plane(root, wallW - 0.1, 0.62, transomMat, cx, 3.5, wz1 + 0.02, { cast: false, receive: false });
  box(root, wallW + 0.2, 0.22, 0.24, woodDark, cx, wallTop + 0.06, wz1, { cast: true });

  /* ============ 4. Right wall with round window ============ */
  const rwY0 = deckY, rwY1 = wallTop, rwH = rwY1 - rwY0;
  const rwTex = rightWallTexture(wallD, rwH, wz1, wz0, -5.6, 2.6, 0.64, rwY0, rwY1);
  const rwMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: rwTex, alphaTest: 0.5, side: THREE.DoubleSide });
  rwMat.gradientMap = M.toon(0xffffff).gradientMap;
  plane(root, wallD, rwH, rwMat, wx1, (rwY0 + rwY1) / 2, cz, { ry: Math.PI / 2, cast: false, receive: true });
  torus(root, 0.67, 0.065, woodDark, wx1 + 0.04, 2.6, -5.6, { ry: Math.PI / 2, rs: 8, ts: 28, cast: false });
  torus(root, 0.56, 0.022, brass, wx1 + 0.055, 2.6, -5.6, { ry: Math.PI / 2, rs: 6, ts: 24, cast: false });
  boxB(root, 0.14, 0.06, 1.5, woodWarm, wx1 + 0.07, 1.9, -5.6, { cast: false });
  [-0.55, -3.05, -6.65, -9.2].forEach((z) => {
    boxB(root, 0.16, rwH, 0.16, woodDark, wx1 + 0.03, rwY0, z, { cast: true });
  });

  /* ============ 5. Back wall with alcove (床の間) ============ */
  const wallT = 0.12;
  const bz = wz0 - wallT / 2;
  const aX0 = -8.35, aX1 = -6.95, aTop = 2.95, aBack = wz0 - 0.5;
  const wainH = 1.1;
  function backSeg(x0, x1, y0, y1, mat, z = bz, thick = wallT) {
    return boxB(root, x1 - x0, y1 - y0, thick, mat, (x0 + x1) / 2, y0, z, { cast: true });
  }
  [[wx0, aX0], [aX1, wx1]].forEach(([x0, x1]) => {
    backSeg(x0, x1, floorY, floorY + wainH, woodMid);
    backSeg(x0, x1, floorY + wainH, wallTop, plaster);
  });
  backSeg(aX0, aX1, aTop, wallTop, plaster, bz, wallT);
  backSeg(aX0, aX1, floorY, aTop, plasterShade, aBack, 0.08);
  boxB(root, 0.09, aTop - floorY, 0.52, woodDark, aX0 + 0.045, floorY, (wz0 + aBack) / 2, { cast: false });
  boxB(root, 0.09, aTop - floorY, 0.52, woodDark, aX1 - 0.045, floorY, (wz0 + aBack) / 2, { cast: false });
  boxB(root, aX1 - aX0, 0.12, 0.56, woodDark, (aX0 + aX1) / 2, aTop - 0.12, (wz0 + aBack) / 2, { cast: false });
  boxB(root, aX1 - aX0 - 0.14, 0.15, 0.5, woodWarm, (aX0 + aX1) / 2, floorY, (wz0 + aBack) / 2 + 0.01, { cast: true });
  boxB(root, 0.11, aTop - floorY + 0.08, 0.1, woodDark, aX0 - 0.02, floorY, wz0 + 0.03, { cast: false });
  boxB(root, 0.11, aTop - floorY + 0.08, 0.1, woodDark, aX1 + 0.02, floorY, wz0 + 0.03, { cast: false });
  box(root, aX1 - aX0 + 0.2, 0.1, 0.1, woodDark, (aX0 + aX1) / 2, aTop + 0.04, wz0 + 0.03, { cast: false });
  [wx0, aX0 - 0.06, aX1 + 0.06, wx1].forEach((x) => {
    boxB(root, 0.15, wallTop - floorY + 0.05, 0.15, woodDark, x, floorY, wz0 + 0.02, { cast: true });
  });
  box(root, wallW, 0.12, 0.1, woodDark, cx, floorY + wainH, wz0 + 0.04, { cast: false });
  box(root, wallW + 0.2, 0.22, 0.24, woodDark, cx, wallTop + 0.06, wz0, { cast: true });

  // gable triangle at the back
  {
    const shape = new THREE.Shape();
    shape.moveTo(wx0, wallTop);
    shape.lineTo(wx1, wallTop);
    shape.lineTo(r.ridgeX, r.ridgeY - 0.05);
    shape.closePath();
    const gable = new THREE.Mesh(new THREE.ShapeGeometry(shape), plasterShade);
    gable.position.z = wz0 - wallT - 0.01;
    gable.rotation.y = Math.PI;
    root.add(gable);
    const gl = Math.hypot(r.ridgeX - wx0, r.ridgeY - wallTop);
    const ga = Math.atan2(r.ridgeY - wallTop, r.ridgeX - wx0);
    box(root, gl, 0.1, 0.14, woodDark, (wx0 + r.ridgeX) / 2, (wallTop + r.ridgeY) / 2, wz0 - wallT - 0.08, { rz: ga, cast: false });
    box(root, gl, 0.1, 0.14, woodDark, (wx1 + r.ridgeX) / 2, (wallTop + r.ridgeY) / 2, wz0 - wallT - 0.08, { rz: -ga, cast: false });
    box(root, 0.14, r.ridgeY - wallTop - 0.3, 0.14, woodDark, r.ridgeX, (wallTop + r.ridgeY) / 2 - 0.1, wz0 - wallT - 0.06, { cast: false });
  }

  /* ============ 6. Left wall cutaway stub ============ */
  const stubMat = M.toon(0xffffff, { map: woodBoardTexture(1777) });
  boxB(root, 0.14, 0.68, wallD, stubMat, wx0, floorY, cz, { cast: true });
  box(root, 0.17, 0.05, wallD, woodLight, wx0, floorY + 0.7, cz, { cast: false });
  [-7.1, -4.9, -2.7].forEach((z) => {
    boxB(root, 0.14, 0.68, 0.12, woodDark, wx0, floorY, z, { cast: false });
  });
  [[wx0, wz1], [wx1, wz1], [wx0, wz0], [wx1, wz0]].forEach(([x, z]) => {
    boxB(root, 0.19, wallTop - deckY + 0.08, 0.19, woodDark, x, deckY, z, { cast: true });
  });

  /* ============ 7. Roof (rear half kept, front half cut away) ============ */
  const roof = group(root, 'roof');
  const ridgeX = r.ridgeX, yRidge = r.ridgeY;
  const roofXL = -11.55, roofXR = -3.25, yEave = 4.08;
  const halfW = ridgeX - roofXL;
  const drop = yRidge - yEave;
  const slopeLen = Math.hypot(halfW, drop);
  const angle = Math.atan2(drop, halfW);
  const zBack = -10.02, zCut = -4.32;
  const zLen = zCut - zBack;
  const zMid = (zBack + zCut) / 2;
  const tileTex = roofTileTexture();
  tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping;
  tileTex.repeat.set(1.6, 1.15);
  const tileMat = new THREE.MeshToonMaterial({ color: 0xffffff, map: tileTex });
  tileMat.gradientMap = M.toon(0xffffff).gradientMap;
  const roofEdgeMat = M.toon(PAL.roofDark);
  const roofUnder = M.toon(PAL.woodMid);
  const roofMats = [roofEdgeMat, roofEdgeMat, tileMat, roofUnder, roofEdgeMat, roofEdgeMat];

  const slopeL = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.16, zLen), roofMats);
  slopeL.position.set(ridgeX - halfW / 2, yRidge - drop / 2, zMid);
  slopeL.rotation.z = angle;
  slopeL.castShadow = true; slopeL.receiveShadow = true;
  roof.add(slopeL);
  const slopeR = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.16, zLen), roofMats);
  slopeR.position.set(ridgeX + halfW / 2, yRidge - drop / 2, zMid);
  slopeR.rotation.z = -angle;
  slopeR.castShadow = true; slopeR.receiveShadow = true;
  roof.add(slopeR);
  addOutline(slopeL, 0.035);
  addOutline(slopeR, 0.035);

  box(roof, slopeLen, 0.2, 0.14, woodLight, ridgeX - halfW / 2, yRidge - drop / 2, zCut + 0.04, { rz: angle, cast: false });
  box(roof, slopeLen, 0.2, 0.14, woodLight, ridgeX + halfW / 2, yRidge - drop / 2, zCut + 0.04, { rz: -angle, cast: false });

  box(roof, 0.36, 0.24, zLen + 0.36, roofEdgeMat, ridgeX, yRidge + 0.08, zMid, { cast: true });
  box(roof, 0.26, 0.1, zLen + 0.26, M.toon(PAL.roofLight), ridgeX, yRidge + 0.2, zMid, { cast: false });
  box(roof, 0.5, 0.34, 0.16, roofEdgeMat, ridgeX, yRidge + 0.14, zBack - 0.08, { cast: true });
  box(roof, 0.5, 0.34, 0.16, roofEdgeMat, ridgeX, yRidge + 0.14, zCut + 0.08, { cast: true });

  const tileEndMat = M.toon(PAL.roofLight);
  const eaveX = { L: roofXL + 0.04, R: roofXR - 0.04 };
  for (let z = zBack + 0.2; z < zCut - 0.1; z += 0.36) {
    cyl(roof, 0.09, 0.09, 0.13, tileEndMat, eaveX.R, yEave + 0.11, z, { rz: Math.PI / 2, seg: 10, cast: false });
    cyl(roof, 0.09, 0.09, 0.13, tileEndMat, eaveX.L, yEave + 0.11, z, { rz: Math.PI / 2, seg: 10, cast: false });
  }
  box(roof, 0.14, 0.14, zLen + 0.06, woodWarm, eaveX.L, yEave + 0.02, zMid, { cast: false });
  box(roof, 0.14, 0.14, zLen + 0.06, woodWarm, eaveX.R, yEave + 0.02, zMid, { cast: false });

  [-1, 1].forEach((side) => {
    const rafterGroup = new THREE.Group();
    rafterGroup.position.set(ridgeX + (side * halfW) / 2, yRidge - drop / 2, zMid);
    rafterGroup.rotation.z = -side * angle;
    roof.add(rafterGroup);
    for (let z = -zLen / 2 + 0.25; z < zLen / 2; z += 0.46) {
      box(rafterGroup, slopeLen - 0.25, 0.07, 0.06, woodDark, 0, -0.15, z, { cast: false });
    }
  });

  // skylight on the right slope (圆天窗)
  {
    const t = 1.05 / halfW;
    const px = -6.35, py = yRidge - t * drop, pz = -5.9;
    const nx = Math.sin(angle), ny = Math.cos(angle);
    const sk = new THREE.Group();
    sk.position.set(px + nx * 0.1, py + ny * 0.1, pz);
    sk.rotation.z = -angle;
    sk.name = 'skylight';
    roof.add(sk);
    cyl(sk, 0.56, 0.56, 0.07, M.basic(0xc4e6f4), 0, 0.02, 0, { seg: 28, cast: false, receive: false });
    const skyDisc = new THREE.Mesh(new THREE.CircleGeometry(0.5, 28), M.basic(0xd9eff9));
    skyDisc.rotation.x = -Math.PI / 2;
    skyDisc.position.y = 0.065;
    sk.add(skyDisc);
    torus(sk, 0.6, 0.075, woodDark, 0, 0.08, 0, { rx: Math.PI / 2, rs: 8, ts: 28, cast: false });
    torus(sk, 0.44, 0.028, brass, 0, 0.085, 0, { rx: Math.PI / 2, rs: 6, ts: 24, cast: false });
    for (let i = 0; i < 2; i++) {
      box(sk, 0.035, 0.035, 1.0, woodDark, 0, 0.09, 0, { ry: (i * Math.PI) / 2, cast: false });
    }
    ctx.reg('skylight', sk);
  }

  // exposed timber frame of the cut-away front half
  const frame = group(roof, 'roofFrame');
  const trussZ = [-4.36, -2.45, -0.55];
  trussZ.forEach((z) => {
    box(frame, wallW + 0.25, 0.2, 0.17, woodDark, cx, wallTop + 0.08, z, { cast: true });
    const eLx = roofXL + 0.4, eLy = 3.96;
    const rl = Math.hypot(ridgeX - eLx, yRidge - eLy);
    const ra = Math.atan2(yRidge - eLy, ridgeX - eLx);
    box(frame, rl, 0.15, 0.15, woodMid, (eLx + ridgeX) / 2, (eLy + yRidge) / 2 - 0.08, z, { rz: ra, cast: true });
    box(frame, rl, 0.15, 0.15, woodMid, ridgeX + (ridgeX - eLx) / 2, (eLy + yRidge) / 2 - 0.08, z, { rz: -ra, cast: true });
    box(frame, 0.16, yRidge - wallTop - 0.35, 0.14, woodDark, ridgeX, (wallTop + yRidge) / 2 - 0.02, z, { cast: true });
    box(frame, 2.9, 0.14, 0.13, woodDark, ridgeX, 5.32, z, { cast: true });
    [-1, 1].forEach((s) => {
      const sxPos = ridgeX + s * 1.65;
      const slopeY = yRidge - Math.abs(sxPos - ridgeX) * (drop / halfW) - 0.1;
      const hh = Math.max(0.2, slopeY - (wallTop + 0.2));
      box(frame, 0.12, hh, 0.11, woodMid, sxPos, wallTop + 0.2 + hh / 2, z, { cast: false });
    });
  });
  box(frame, 0.16, 0.2, 9.9, woodDark, ridgeX, 6.52, -4.98, { cast: true });
  [[-10.06, 5.04], [-8.73, 5.95], [-6.07, 5.95], [-4.74, 5.04]].forEach(([x, y]) => {
    box(frame, 0.11, 0.12, 9.9, woodMid, x, y, -4.98, { cast: true });
  });

  /* ============ 8. Interior ceiling beams ============ */
  [-8.35, -6.55, -4.75, -2.95, -1.15].forEach((z) => {
    box(root, wallW + 0.1, 0.16, 0.15, woodDark, cx, 3.72, z, { cast: true });
  });
  [-9.15, -5.6].forEach((x) => {
    box(root, 0.15, 0.16, wallD, woodMid, x, 3.74, cz, { cast: true });
  });

  /* ============ 9. Veranda props ============ */
  // --- brass telescope on tripod ---
  const scopeG = group(root, 'telescope');
  const scopePos = new THREE.Vector3(-3.12, deckY, 0.35);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5;
    const leg = cyl(scopeG, 0.025, 0.032, 0.95, woodMid, scopePos.x + Math.cos(a) * 0.17, scopePos.y + 0.44, scopePos.z + Math.sin(a) * 0.17, { seg: 8, cast: true });
    leg.rotation.z = Math.cos(a) * 0.36;
    leg.rotation.x = -Math.sin(a) * 0.36;
  }
  const head = new THREE.Group();
  head.position.set(scopePos.x, scopePos.y + 0.93, scopePos.z);
  scopeG.add(head);
  sph(head, 0.075, brass, 0, 0, 0, { ws: 10, hs: 8, cast: true });
  const tubeG = new THREE.Group();
  head.add(tubeG);
  const aimDir = new THREE.Vector3(0.55, 0.66, -0.5).normalize();
  tubeG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aimDir);
  tubeG.position.copy(aimDir.clone().multiplyScalar(0.28));
  cyl(tubeG, 0.05, 0.075, 0.78, brass, 0, 0, 0, { seg: 14, cast: true });
  cyl(tubeG, 0.088, 0.058, 0.16, brassLight, 0, 0.45, 0, { seg: 14, cast: true });
  cyl(tubeG, 0.026, 0.032, 0.18, brassLight, 0, -0.46, 0, { seg: 10, cast: false });
  torus(tubeG, 0.076, 0.016, brassLight, 0, 0.12, 0, { rx: Math.PI / 2, rs: 6, ts: 16, cast: false });
  torus(tubeG, 0.078, 0.016, brassLight, 0, -0.16, 0, { rx: Math.PI / 2, rs: 6, ts: 16, cast: false });
  cyl(tubeG, 0.02, 0.024, 0.34, brassLight, 0.09, 0.1, 0.02, { seg: 8, cast: false });

  // --- rolled bamboo blind on the right veranda ---
  const blindMat = M.toon(0xffffff, { map: bambooRollTexture() });
  cyl(root, 0.1, 0.1, 1.45, blindMat, wx1 + 0.25, 3.28, -2.35, { rx: Math.PI / 2, seg: 12, cast: true });
  plane(root, 1.35, 0.55, blindMat, wx1 + 0.25, 2.95, -1.62, { rz: 0.03, cast: false });
  box(root, 0.04, 0.04, 1.5, woodDark, wx1 + 0.25, 3.42, -2.35, { cast: false });

  // --- oil-paper umbrella leaning against the wall ---
  const umbrella = group(root, 'umbrella');
  const umb = new THREE.Group();
  umb.position.set(-3.45, deckY + 0.56, 0.72);
  umb.rotation.z = 0.3;
  umbrella.add(umb);
  cyl(umb, 0.045, 0.075, 1.02, M.toon(0xc94a2f), 0, 0, 0, { seg: 12, cast: true });
  cyl(umb, 0.012, 0.045, 0.2, M.toon(0xc94a2f), 0, 0.6, 0, { seg: 12, cast: true });
  cyl(umb, 0.022, 0.022, 0.16, woodDark, 0, -0.58, 0, { seg: 8, cast: false });
  torus(umb, 0.075, 0.012, M.toon(PAL.paper), 0, 0.42, 0, { rx: Math.PI / 2, rs: 6, ts: 14, cast: false });
  torus(umb, 0.05, 0.01, M.toon(PAL.gold), 0, 0.5, 0, { rx: Math.PI / 2, rs: 6, ts: 14, cast: false });

  // --- bamboo basket with chestnuts & pinecones ---
  const basket = group(root, 'chestnutBasket');
  const bx = -10.35, bz2 = 0.62, by = deckY;
  const basketMat = M.toon(0xc9a25c);
  cyl(basket, 0.25, 0.2, 0.22, basketMat, bx, by + 0.11, bz2, { seg: 14, cast: true });
  torus(basket, 0.25, 0.025, M.toon(0xa67f3e), bx, by + 0.22, bz2, { rx: Math.PI / 2, rs: 6, ts: 18, cast: false });
  const chestMat = M.toon(0x8d4f25);
  const rngB = mulberry32(552);
  for (let i = 0; i < 7; i++) {
    const a = rngB() * Math.PI * 2;
    const rr = rngB() * 0.15;
    sph(basket, 0.055, chestMat, bx + Math.cos(a) * rr, by + 0.24 + rngB() * 0.03, bz2 + Math.sin(a) * rr, { sy: 0.78, ws: 8, hs: 6, cast: false });
  }
  [[bx + 0.1, bz2 - 0.1], [bx - 0.08, bz2 + 0.1]].forEach(([px, pz]) => {
    for (let i = 0; i < 3; i++) {
      cone(basket, 0.07 - i * 0.018, 0.09, M.toon(0x6b4a2e), px, by + 0.24 + i * 0.055, pz, { seg: 8, cast: false });
    }
  });
  torus(basket, 0.21, 0.018, M.toon(0xa67f3e), bx, by + 0.22, bz2, { arc: Math.PI, cast: false });

  // --- persimmon strings hanging from the front plate ---
  const persimmonMat = M.toon(PAL.persimmon);
  const calyxMat = M.toon(0x5f6b3c);
  const persimmonStrings = [];
  [-9.95, -9.3, -8.5].forEach((px, idx) => {
    const g = new THREE.Group();
    g.position.set(px, 3.85, wz1 + 0.05);
    root.add(g);
    cyl(g, 0.012, 0.012, 0.7, M.toon(0xd8c69a), 0, -0.35, 0, { seg: 5, cast: false });
    const n = 4 + (idx % 2);
    for (let i = 0; i < n; i++) {
      const py = -0.22 - i * 0.23;
      sph(g, 0.095, persimmonMat, 0, py, 0, { sy: 0.78, ws: 10, hs: 8, cast: false });
      cyl(g, 0.03, 0.045, 0.025, calyxMat, 0, py + 0.075, 0, { seg: 6, cast: false });
      cyl(g, 0.008, 0.008, 0.08, M.toon(0xd8c69a), 0.04, py + 0.13, 0, { seg: 4, cast: false, rz: 0.8 });
    }
    persimmonStrings.push(g);
  });

  // --- wind chime ---
  const windG = new THREE.Group();
  windG.position.set(-5.15, 3.82, wz1 + 0.06);
  root.add(windG);
  cyl(windG, 0.008, 0.008, 0.2, M.toon(0xd8c69a), 0, -0.1, 0, { seg: 4, cast: false });
  const bellMat = new THREE.MeshBasicMaterial({ color: 0xcfeaf2, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
  const bell = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), bellMat);
  bell.position.y = -0.26;
  bell.scale.y = 1.15;
  windG.add(bell);
  sph(windG, 0.026, M.toon(PAL.gold), 0, -0.27, 0, { ws: 8, hs: 6, cast: false });
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.24), new THREE.MeshBasicMaterial({ color: 0xfff0cf, side: THREE.DoubleSide }));
  strip.position.set(0.01, -0.46, 0);
  windG.add(strip);
  cyl(windG, 0.006, 0.006, 0.12, M.toon(0xd8c69a), 0, -0.35, 0, { seg: 4, cast: false });
  ctx.reg('windChimes', [windG]);

  // --- rain chain + stone basin at the right eave ---
  const chainTop = new THREE.Vector3(roofXR + 0.03, yEave - 0.02, zCut + 0.12);
  const basinPos = new THREE.Vector3(-3.1, deckY, -4.15);
  const rainG = group(root, 'rainChain');
  const chainMat = M.toon(PAL.brassDark);
  const linkMat = M.toon(0x6f5a3e);
  const N_LINK = 11;
  for (let i = 0; i < N_LINK; i++) {
    const k = i / (N_LINK - 1);
    const x = chainTop.x + (basinPos.x + 0.04 - chainTop.x) * k;
    const y = chainTop.y + (basinPos.y + 0.34 - chainTop.y) * k;
    const z = chainTop.z + (basinPos.z - chainTop.z) * k;
    if (i % 2 === 0) {
      cone(rainG, 0.075, 0.1, linkMat, x, y - 0.05, z, { seg: 10, open: true, cast: false });
    } else {
      sph(rainG, 0.04, chainMat, x, y, z, { ws: 8, hs: 6, cast: false });
    }
  }
  cylB(rainG, 0.3, 0.34, 0.3, stoneMat, basinPos.x, basinPos.y, basinPos.z, { seg: 14, cast: true });
  cyl(rainG, 0.235, 0.235, 0.02, new THREE.MeshBasicMaterial({ color: 0x77c4e0, transparent: true, opacity: 0.82 }), basinPos.x, basinPos.y + 0.305, basinPos.z, { seg: 16, cast: false, receive: false });
  torus(rainG, 0.3, 0.035, stoneLight, basinPos.x, basinPos.y + 0.3, basinPos.z, { rx: Math.PI / 2, rs: 7, ts: 20, cast: false });
  [0.09, 0.16].forEach((rr, i) => {
    torus(rainG, rr, 0.006, new THREE.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.5 - i * 0.18 }), basinPos.x, basinPos.y + 0.318, basinPos.z, { rx: Math.PI / 2, rs: 4, ts: 16, cast: false });
  });

  // --- coat hook & scarf on the right wall ---
  const scarfG = group(root, 'scarf');
  boxB(scarfG, 0.06, 0.14, 0.06, woodDark, wx1 + 0.1, 2.45, -2.1, { cast: false });
  cyl(scarfG, 0.018, 0.018, 0.12, brass, wx1 + 0.16, 2.5, -2.1, { rz: Math.PI / 2, seg: 6, cast: false });
  const scarfMat = M.toon(0xc95a3a);
  const scarfMat2 = M.toon(0xf0e2c4);
  boxB(scarfG, 0.08, 0.5, 0.16, scarfMat, wx1 + 0.17, 1.95, -2.1, { cast: false });
  boxB(scarfG, 0.09, 0.42, 0.15, scarfMat2, wx1 + 0.16, 1.98, -1.98, { cast: false });
  boxB(scarfG, 0.085, 0.18, 0.16, scarfMat2, wx1 + 0.17, 2.28, -2.1, { cast: false });
  torus(scarfG, 0.11, 0.035, scarfMat, wx1 + 0.17, 2.46, -2.1, { ry: Math.PI / 2, rs: 6, ts: 14, cast: false });

  ctx.reg('room', root);
  ctx.roomInfo = {
    deckY, floorY, wallTop, wx0, wx1, wz0, wz1, cx, cz, wallW, wallD,
    ridgeX, yRidge, roofXL, roofXR, yEave, zCut, zBack, skylightX: -6.35, skylightZ: -5.9, skylightY: 6.19, skylightAngle: angle,
  };
  ctx.reg('windChimePositions', { wind: windG, persimmons: persimmonStrings });
  return root;
}