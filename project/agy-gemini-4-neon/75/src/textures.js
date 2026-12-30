import * as THREE from 'three';
import { createRNG } from './config.js';

/**
 * Procedural Canvas2D anime textures for all in-world details:
 * scrolls, easel painting, sketches, star charts, lunar chart, notebooks,
 * shrine plaques, ema, sake barrels, flower shop sign, tatami, tart crust,
 * citrus/starfruit slices, karesansui sand, soil cutaway strata, sky dome, etc.
 */

const SERIF_JP = '"Noto Serif CJK JP", "Noto Serif CJK SC", "IPAPMincho", Georgia, serif';
const SANS_JP = '"Noto Sans CJK JP", "Noto Sans CJK SC", "IPAPGothic", sans-serif';

function makeCanvasTex(w, h, drawFn, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  if (opts.anisotropy) tex.anisotropy = opts.anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createTextures() {
  const rng = createRNG(40475);
  const textures = {};

  // 1. Tatami straw weave with dark brocade borders
  textures.tatami = makeCanvasTex(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c8bd84';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? 'rgba(154,142,88,0.28)' : 'rgba(235,226,176,0.22)';
      ctx.fillRect(0, y, w, 2);
    }
    for (let x = 0; x < w; x += 6) {
      ctx.fillStyle = 'rgba(130,118,74,0.12)';
      ctx.fillRect(x, 0, 1, h);
    }
    // Dark indigo-slate brocade trim along long sides
    ctx.fillStyle = '#364156';
    ctx.fillRect(0, 0, w, 16);
    ctx.fillRect(0, h - 16, w, 16);
    ctx.strokeStyle = '#d4b86a';
    ctx.lineWidth = 1.5;
    for (let x = 8; x < w; x += 24) {
      ctx.strokeRect(x, 4, 8, 8);
      ctx.strokeRect(x, h - 12, 8, 8);
    }
  }, { anisotropy: 4 });

  // 2. Wood planks (for polished engawa and walls)
  textures.woodPlank = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#8b5c3d';
    ctx.fillRect(0, 0, w, h);
    const plankCount = 8;
    const ph = h / plankCount;
    for (let i = 0; i < plankCount; i++) {
      const shade = (rng() - 0.5) * 18;
      ctx.fillStyle = `rgb(${138 + shade}, ${91 + shade * 0.7}, ${60 + shade * 0.5})`;
      ctx.fillRect(0, i * ph, w, ph - 2);
      // Wood grain streaks
      ctx.strokeStyle = 'rgba(65, 38, 22, 0.22)';
      ctx.lineWidth = 1.5;
      for (let g = 0; g < 6; g++) {
        const gy = i * ph + 6 + g * ((ph - 12) / 6);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(w * 0.33, gy + (rng() - 0.5) * 6, w * 0.66, gy + (rng() - 0.5) * 6, w, gy);
        ctx.stroke();
      }
      // Plank seam
      ctx.fillStyle = '#472c1d';
      ctx.fillRect(0, (i + 1) * ph - 2, w, 2);
    }
  }, { repeat: [2, 2], anisotropy: 4 });

  // 3. Stratified Soil Cutaway Wall (humus, brown earth, gravel, rock chunks)
  textures.soilStrata = makeCanvasTex(1024, 256, (ctx, w, h) => {
    // Layer 1: Leaf litter & humus (top 16%)
    ctx.fillStyle = '#4d3527';
    ctx.fillRect(0, 0, w, h * 0.17);
    // Layer 2: Warm brown loam (17% - 48%)
    ctx.fillStyle = '#795439';
    ctx.fillRect(0, h * 0.17, w, h * 0.31);
    // Layer 3: Gravelly earth (48% - 75%)
    ctx.fillStyle = '#685447';
    ctx.fillRect(0, h * 0.48, w, h * 0.27);
    // Layer 4: Bedrock & stones (75% - 100%)
    ctx.fillStyle = '#4d484d';
    ctx.fillRect(0, h * 0.75, w, h * 0.25);

    // Organic wavy boundaries between strata
    const drawWave = (baseY, amp, col) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= w; x += 24) {
        const y = baseY + Math.sin(x * 0.022 + baseY) * amp + Math.cos(x * 0.055) * (amp * 0.4);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, baseY + amp * 2.5);
      ctx.lineTo(0, baseY + amp * 2.5);
      ctx.closePath();
      ctx.fill();
    };
    drawWave(h * 0.16, 7, '#644430');
    drawWave(h * 0.47, 10, '#6a5343');
    drawWave(h * 0.74, 12, '#534c51');

    // Fallen leaves & fine roots near top
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = rng() > 0.5 ? '#c9532b' : '#dca330';
      ctx.beginPath();
      ctx.ellipse(rng() * w, 4 + rng() * 24, 5 + rng() * 5, 2.5, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    // Pebbles and rock chunks in lower layers
    for (let i = 0; i < 160; i++) {
      const y = h * 0.45 + rng() * (h * 0.52);
      const r = y > h * 0.72 ? 8 + rng() * 16 : 3 + rng() * 7;
      ctx.fillStyle = rng() > 0.5 ? '#7c7672' : '#5e5a5c';
      ctx.beginPath();
      ctx.ellipse(rng() * w, y, r * 1.25, r * 0.78, (rng() - 0.5) * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(35,28,36,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Fine root tendrils descending through loam
    ctx.strokeStyle = '#9c7848';
    ctx.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      let rx = rng() * w;
      let ry = 18 + rng() * 22;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      for (let s = 0; s < 5; s++) {
        rx += (rng() - 0.5) * 26;
        ry += 16 + rng() * 14;
        ctx.lineTo(rx, ry);
      }
      ctx.stroke();
    }
  }, { anisotropy: 4 });

  // 4. Karesansui Raked White Sand (concentric rings + parallel wave grooves)
  textures.karesansui = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#efe9dd';
    ctx.fillRect(0, 0, w, h);
    // Parallel wave lines along Y
    for (let y = 8; y < h; y += 12) {
      ctx.strokeStyle = '#d3cab9';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const wy = y + Math.sin(x * 0.025) * 4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
      ctx.strokeStyle = '#faf6ee';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 16) {
        const wy = y - 2.2 + Math.sin(x * 0.025) * 4;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    // Two concentric stone ripple centers
    const centers = [
      [w * 0.36, h * 0.34, 118],
      [w * 0.68, h * 0.66, 98],
    ];
    for (const [cx, cy, maxR] of centers) {
      ctx.fillStyle = '#efe9dd';
      ctx.beginPath();
      ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
      ctx.fill();
      for (let r = 18; r <= maxR; r += 11) {
        ctx.strokeStyle = '#cfc5b4';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#fbf7ef';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(cx, cy, r - 2.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }, { anisotropy: 4 });

  // 5. Baked Tart Crust texture (toasted golden crumbly biscuit)
  textures.tartCrust = makeCanvasTex(512, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#c77f34');
    grad.addColorStop(0.28, '#dfa04e');
    grad.addColorStop(0.75, '#cf8b3c');
    grad.addColorStop(1, '#a96827');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = rng() > 0.45 ? 'rgba(255,226,162,0.38)' : 'rgba(130,72,22,0.34)';
      const r = 1.5 + rng() * 4.5;
      ctx.beginPath();
      ctx.arc(rng() * w, rng() * h, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, { repeat: [3, 1], anisotropy: 4 });

  // 6. Lime Slice texture (vibrant translucent citrus wheel)
  textures.limeSlice = makeCanvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2, r = w * 0.47;
    ctx.clearRect(0, 0, w, h);
    // Outer green rind
    ctx.fillStyle = '#3d8225';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    // Pith ring
    ctx.fillStyle = '#e8f5b8';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.89, 0, Math.PI * 2);
    ctx.fill();
    // 10 juicy lime segments
    const segs = 10;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + 0.05;
      const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.05;
      ctx.fillStyle = i % 2 === 0 ? '#9be03a' : '#89d432';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos((a0 + a1) / 2) * 8, cy + Math.sin((a0 + a1) / 2) * 8);
      ctx.arc(cx, cy, r * 0.81, a0, a1);
      ctx.closePath();
      ctx.fill();
      // Juicy highlight glint
      ctx.fillStyle = 'rgba(246, 255, 198, 0.45)';
      ctx.beginPath();
      ctx.arc(cx + Math.cos((a0 + a1) / 2) * (r * 0.5), cy + Math.sin((a0 + a1) / 2) * (r * 0.5), r * 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Center pith
    ctx.fillStyle = '#eff9cc';
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
  });

  // 7. Tokonoma Hanging Scroll (壁龛挂轴 - autumn moon & calligraphy)
  textures.scroll = makeCanvasTex(256, 512, (ctx, w, h) => {
    // Silk brocade border
    ctx.fillStyle = '#735f4a';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#b49b72';
    ctx.fillRect(16, 48, w - 32, h - 96);
    // Washi inner paper
    ctx.fillStyle = '#f6eed9';
    ctx.fillRect(26, 66, w - 52, h - 132);
    // Soft pale gold autumn moon
    ctx.fillStyle = 'rgba(240, 206, 118, 0.55)';
    ctx.beginPath();
    ctx.arc(w * 0.62, h * 0.28, 34, 0, Math.PI * 2);
    ctx.fill();
    // Sumi-e mountain silhouette & red maple twig
    ctx.fillStyle = 'rgba(62, 58, 74, 0.35)';
    ctx.beginPath();
    ctx.moveTo(26, h * 0.65);
    ctx.quadraticCurveTo(w * 0.42, h * 0.45, w * 0.68, h * 0.58);
    ctx.quadraticCurveTo(w * 0.85, h * 0.52, w - 26, h * 0.64);
    ctx.lineTo(w - 26, h - 66);
    ctx.lineTo(26, h - 66);
    ctx.closePath();
    ctx.fill();
    // Vertical brush calligraphy
    ctx.fillStyle = '#292228';
    ctx.font = `bold 38px ${SERIF_JP}`;
    ctx.textAlign = 'center';
    ['星', '秋', '静', '観'].forEach((ch, idx) => {
      ctx.fillText(ch, w * 0.38, 130 + idx * 54);
    });
    // Vermilion seal stamp
    ctx.fillStyle = '#c83528';
    ctx.fillRect(w * 0.32, 338, 22, 22);
    ctx.fillStyle = '#f6eed9';
    ctx.font = `bold 14px ${SERIF_JP}`;
    ctx.fillText('星', w * 0.32 + 11, 354);
  });

  // 8. Unfinished Painting on Easel (courtyard, red torii, autumn maple, tart pond)
  textures.easelPainting = makeCanvasTex(512, 384, (ctx, w, h) => {
    // Raw canvas base
    ctx.fillStyle = '#f7f1e3';
    ctx.fillRect(0, 0, w, h);
    // Sky wash (unfinished on right edge!)
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.55);
    sky.addColorStop(0, '#8cc2e8');
    sky.addColorStop(1, '#f8dfc2');
    ctx.fillStyle = sky;
    ctx.fillRect(14, 14, w * 0.78, h * 0.52);
    // Ginkgo gold wash
    ctx.fillStyle = '#f2be35';
    ctx.beginPath();
    ctx.arc(w * 0.44, h * 0.32, 74, 0, Math.PI * 2);
    ctx.fill();
    // Maple splash left
    ctx.fillStyle = '#dc4727';
    ctx.beginPath();
    ctx.arc(w * 0.14, h * 0.36, 56, 0, Math.PI * 2);
    ctx.fill();
    // Moss lawn wash
    ctx.fillStyle = '#6c984c';
    ctx.fillRect(14, h * 0.52, w * 0.82, h * 0.44);
    // Tart pond ellipse
    ctx.fillStyle = '#d99848';
    ctx.beginPath();
    ctx.ellipse(w * 0.36, h * 0.76, 86, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#50c4e8';
    ctx.beginPath();
    ctx.ellipse(w * 0.36, h * 0.76, 72, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    // Vermilion Torii on right
    ctx.fillStyle = '#d33b25';
    ctx.fillRect(w * 0.64, h * 0.36, 13, 128);
    ctx.fillRect(w * 0.78, h * 0.36, 13, 128);
    ctx.fillRect(w * 0.59, h * 0.34, 126, 15);
    ctx.fillRect(w * 0.62, h * 0.42, 102, 10);
    // Pencil grid & unfinished sketch lines on far right
    ctx.strokeStyle = 'rgba(72, 64, 78, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(w * 0.74, h * 0.52, 85, 110);
    ctx.beginPath();
    ctx.moveTo(w * 0.68, h * 0.74);
    ctx.lineTo(w * 0.94, h * 0.82);
    ctx.moveTo(w * 0.79, h * 0.25);
    ctx.lineTo(w * 0.92, h * 0.52);
    ctx.stroke();
  });

  // 9. Sketches (maple, torii, constellation doodles)
  textures.sketchMaple = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#fbf5e6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3d333c';
    ctx.lineWidth = 3;
    ctx.translate(w / 2, h / 2 + 12);
    ctx.fillStyle = 'rgba(218, 72, 36, 0.75)';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const ang = -Math.PI + (i / 6) * Math.PI * 1.45 - 0.22;
      const len = i === 3 ? 82 : (i === 2 || i === 4 ? 68 : 48);
      ctx.lineTo(Math.cos(ang) * len, Math.sin(ang) * len);
      ctx.lineTo(Math.cos(ang + 0.16) * 24, Math.sin(ang + 0.16) * 24);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(8, 86);
    ctx.stroke();
  });

  textures.sketchTorii = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#faf3e2';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#38303b';
    ctx.lineWidth = 4;
    ctx.strokeRect(68, 74, 18, 140);
    ctx.strokeRect(170, 74, 18, 140);
    ctx.fillStyle = 'rgba(210, 62, 42, 0.65)';
    ctx.fillRect(36, 56, 184, 18);
    ctx.strokeRect(36, 56, 184, 18);
    ctx.fillRect(54, 92, 148, 13);
    ctx.strokeRect(54, 92, 148, 13);
  });

  textures.sketchStars = makeCanvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f8f2e4';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#2d477a';
    ctx.lineWidth = 2.5;
    const pts = [[46, 62], [110, 44], [148, 92], [202, 74], [182, 152], [116, 180], [66, 146]];
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    ctx.fillStyle = '#d49424';
    for (const [x, y] of pts) {
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(45,71,122,0.35)';
    ctx.beginPath();
    ctx.arc(128, 128, 96, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 10. Indigo-Gold Star Chart & Lunar Phase Chart
  textures.starChart = makeCanvasTex(512, 384, (ctx, w, h) => {
    ctx.fillStyle = '#1d2744';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e8c468';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    const cx = w * 0.5, cy = h * 0.52;
    for (const r of [145, 110, 68]) {
      ctx.strokeStyle = 'rgba(232, 196, 104, 0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Star rays & constellations
    ctx.strokeStyle = 'rgba(130, 210, 255, 0.65)';
    ctx.lineWidth = 1.8;
    const starPts = [];
    for (let i = 0; i < 36; i++) {
      const a = rng() * Math.PI * 2;
      const r = 18 + rng() * 124;
      starPts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo(starPts[i][0], starPts[i][1]);
      ctx.lineTo(starPts[(i + 1) % 16][0], starPts[(i + 1) % 16][1]);
      ctx.stroke();
    }
    for (const [sx, sy] of starPts) {
      ctx.fillStyle = '#fff1b8';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.5 + rng() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f2d488';
    ctx.font = `bold 24px ${SERIF_JP}`;
    ctx.textAlign = 'center';
    ctx.fillText('秋 季 星 座 図', cx, 46);
  });

  textures.lunarChart = makeCanvasTex(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#202945';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d9b562';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#f2d98c';
    ctx.font = `bold 20px ${SERIF_JP}`;
    ctx.textAlign = 'center';
    ctx.fillText('月 相 暦', w / 2, 38);
    for (let i = 0; i < 7; i++) {
      const mx = 46 + i * 48;
      const my = 112;
      ctx.fillStyle = '#f5dc82';
      ctx.beginPath();
      ctx.arc(mx, my, 17, 0, Math.PI * 2);
      ctx.fill();
      // Phase shadow cutout
      const phase = (i - 3) / 3;
      if (Math.abs(phase) > 0.05) {
        ctx.fillStyle = '#202945';
        ctx.beginPath();
        ctx.arc(mx + phase * 14, my, 15.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });

  // 11. Open Observation Notebook
  textures.notebook = makeCanvasTex(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#fbf4e1';
    ctx.fillRect(0, 0, w, h);
    // Center crease
    ctx.fillStyle = '#d4c8ae';
    ctx.fillRect(w / 2 - 2, 0, 4, h);
    // Ruled lines & writing on left page
    ctx.strokeStyle = 'rgba(92, 114, 148, 0.35)';
    ctx.lineWidth = 1;
    for (let y = 26; y < h - 16; y += 16) {
      ctx.beginPath();
      ctx.moveTo(14, y);
      ctx.lineTo(w / 2 - 12, y);
      ctx.stroke();
    }
    ctx.fillStyle = '#2d354c';
    ctx.font = `12px ${SERIF_JP}`;
    ctx.fillText('十月廿四日 晴', 18, 24);
    ctx.fillText('白鳥座・天の川', 18, 42);
    ctx.fillText('高度 42.5°', 18, 60);
    ctx.fillText('秋分観測記録', 18, 92);
    // Planetary orbit sketch on right page
    const rx = w * 0.75, ry = h * 0.5;
    ctx.strokeStyle = '#334872';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(rx, ry, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(rx, ry, 52, 20, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#d49025';
    ctx.beginPath();
    ctx.arc(rx, ry, 10, 0, Math.PI * 2);
    ctx.fill();
  });

  // 12. Shrine Plaque (鸟居匾额) & Shrine Stone Pillar (社名石柱)
  textures.toriiPlaque = makeCanvasTex(256, 384, (ctx, w, h) => {
    ctx.fillStyle = '#1e1b22';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#dca945';
    ctx.lineWidth = 12;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f2cc68';
    ctx.font = `bold 84px ${SERIF_JP}`;
    ctx.textAlign = 'center';
    ctx.fillText('星', w / 2, 118);
    ctx.fillText('秋', w / 2, 218);
    ctx.fillText('宮', w / 2, 318);
  });

  textures.shrinePillar = makeCanvasTex(128, 512, (ctx, w, h) => {
    ctx.fillStyle = '#a9a399';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 200; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(90,85,80,0.2)' : 'rgba(220,216,205,0.2)';
      ctx.fillRect(rng() * w, rng() * h, 6, 6);
    }
    ctx.fillStyle = '#3a3638';
    ctx.font = `bold 64px ${SERIF_JP}`;
    ctx.textAlign = 'center';
    ['星', '秋', '神', '社'].forEach((ch, idx) => {
      ctx.fillText(ch, w / 2, 110 + idx * 96);
    });
  });

  // 13. Ema Plaques (star, moon, maple, fox wishes)
  textures.ema = makeCanvasTex(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#e5c58e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#996a38';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    // Golden star emblem
    ctx.fillStyle = '#d8452a';
    ctx.beginPath();
    const cx = 82, cy = 98;
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const r = i % 2 === 0 ? 38 : 16;
      if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#382a24';
    ctx.font = `bold 30px ${SERIF_JP}`;
    ctx.textAlign = 'center';
    ctx.fillText('星願', 184, 88);
    ctx.fillText('成就', 184, 134);
  });

  // 14. Painted Sake Barrels (奉纳酒樽)
  textures.sakeBarrel = makeCanvasTex(512, 256, (ctx, w, h) => {
    // Straw wrap background
    ctx.fillStyle = '#e7d7ad';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) {
      ctx.fillStyle = 'rgba(170,145,95,0.28)';
      ctx.fillRect(x, 0, 2, h);
    }
    // Red & indigo decorative bands
    ctx.fillStyle = '#c83428';
    ctx.fillRect(0, 20, w, 24);
    ctx.fillStyle = '#253961';
    ctx.fillRect(0, h - 44, w, 24);
    // Central round gold/white crest
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c83428';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#221c24';
    ctx.font = `bold 44px ${SERIF_JP}`;
    ctx.textAlign = 'center';
    ctx.fillText('星月', w * 0.5, h * 0.5 + 16);
  });

  // 15. Flower Stall Wooden Sign (手写小木牌)
  textures.flowerSign = makeCanvasTex(256, 320, (ctx, w, h) => {
    ctx.fillStyle = '#53392b';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2b332f';
    ctx.fillRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = '#e8d5b0';
    ctx.lineWidth = 3;
    ctx.strokeRect(20, 20, w - 40, h - 40);
    ctx.fillStyle = '#fff5df';
    ctx.font = `bold 32px ${SERIF_JP}`;
    ctx.textAlign = 'center';
    ctx.fillText('秋の花', w / 2, 76);
    ctx.font = `20px ${SANS_JP}`;
    ctx.fillStyle = '#f6cb78';
    ctx.fillText('・バラ / ダリア', w / 2, 128);
    ctx.fillText('・コスモス / 菊', w / 2, 166);
    ctx.fillText('・ラベンダー', w / 2, 204);
    // Cute chalk flower doodle
    ctx.fillStyle = '#f06c58';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(a) * 16, 256 + Math.sin(a) * 16, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath();
    ctx.arc(w / 2, 256, 9, 0, Math.PI * 2);
    ctx.fill();
  });

  // 16. Gold-inlaid Lacquer Sideboard (描金边柜)
  textures.lacquerGold = makeCanvasTex(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2c1d22';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d9ae52';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    // Maki-e gold waves & autumn leaves
    ctx.strokeStyle = 'rgba(232, 192, 92, 0.72)';
    ctx.lineWidth = 2;
    for (let x = 24; x < w; x += 48) {
      ctx.beginPath();
      ctx.arc(x, h - 24, 24, Math.PI, 0);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8bf5c';
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.ellipse(24 + rng() * (w - 48), 22 + rng() * (h - 54), 7, 3.5, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 17. Koi pattern textures (Kohaku Red-White & Yamabuki Gold)
  textures.koiKohaku = makeCanvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#fff9f0';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e03b24';
    ctx.beginPath();
    ctx.ellipse(w * 0.28, h * 0.5, 22, 19, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(w * 0.66, h * 0.48, 24, 16, -0.15, 0, Math.PI * 2);
    ctx.fill();
  });

  textures.koiGold = makeCanvasTex(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#f5be35';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffe585';
    ctx.beginPath();
    ctx.ellipse(w * 0.45, h * 0.5, 36, 18, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // 18. Vintage Clock Face
  textures.clockFace = makeCanvasTex(256, 256, (ctx, w, h) => {
    const cx = w / 2, cy = h / 2;
    ctx.fillStyle = '#f8efd8';
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#473024';
    ctx.lineWidth = 8;
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.strokeStyle = '#33231d';
      ctx.lineWidth = i % 3 === 0 ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 86, cy + Math.sin(a) * 86);
      ctx.lineTo(cx + Math.cos(a) * 106, cy + Math.sin(a) * 106);
      ctx.stroke();
    }
    // Hands showing late afternoon (~3:40)
    ctx.strokeStyle = '#241a18';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 52, cy + 26);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx - 64, cy + 48);
    ctx.stroke();
  });

  // 19. Leaf alpha/painted sprites (distinct Maple 7-lobe vs Ginkgo fan!)
  textures.mapleLeaf = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2 + 6);
    const grad = ctx.createRadialGradient(0, -6, 4, 0, -6, 52);
    grad.addColorStop(0, '#ff8e36');
    grad.addColorStop(0.65, '#dc3d22');
    grad.addColorStop(1, '#9d1e1d');
    ctx.fillStyle = grad;
    ctx.beginPath();
    const lobes = [-2.2, -1.55, -0.78, 0, 0.78, 1.55, 2.2];
    const lens = [30, 44, 52, 58, 52, 44, 30];
    ctx.moveTo(0, 14);
    for (let i = 0; i < lobes.length; i++) {
      const a = lobes[i] - Math.PI / 2;
      ctx.lineTo(Math.cos(a - 0.22) * 28, Math.sin(a - 0.22) * 28);
      ctx.lineTo(Math.cos(a) * lens[i], Math.sin(a) * lens[i]);
      ctx.lineTo(Math.cos(a + 0.22) * 28, Math.sin(a + 0.22) * 28);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5a1414';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  });

  textures.ginkgoLeaf = makeCanvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2 + 24);
    const grad = ctx.createLinearGradient(0, 16, 0, -68);
    grad.addColorStop(0, '#d8951b');
    grad.addColorStop(0.55, '#f6c834');
    grad.addColorStop(1, '#ffe570');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(-50, -28, -42, -58);
    ctx.quadraticCurveTo(-18, -74, -4, -56);
    ctx.lineTo(0, -40);
    ctx.lineTo(4, -56);
    ctx.quadraticCurveTo(18, -74, 42, -58);
    ctx.quadraticCurveTo(50, -28, 0, 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8b5e14';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Stem
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, 32);
    ctx.stroke();
  });

  // 20. Clear Autumn Afternoon Anime Sky Dome texture
  textures.skyDome = makeCanvasTex(1024, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#3a7cc8');  // Deep clear autumn zenith cerulean
    grad.addColorStop(0.26, '#6caae4'); // Bright anime sky blue
    grad.addColorStop(0.46, '#a4d0f2'); // Crisp luminous sky behind Ginkgo & Shrine
    grad.addColorStop(0.58, '#d4e8f7'); // Pale clear blue around midground horizon
    grad.addColorStop(0.67, '#f7e5c8'); // Warm golden afternoon low horizon glow
    grad.addColorStop(0.78, '#ecd5bd'); // Soft warm mist below diorama
    grad.addColorStop(1.0, '#c6c5d8');  // Cool violet-slate nadir
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Wispy high-altitude painterly anime cirrus clouds (卷云) clearly visible behind the diorama!
    for (let c = 0; c < 22; c++) {
      const cx = rng() * w;
      const cy = h * (0.28 + rng() * 0.30);
      const len = 120 + rng() * 210;
      const thick = 7 + rng() * 14;
      const cg = ctx.createLinearGradient(cx - len / 2, cy, cx + len / 2, cy);
      cg.addColorStop(0, 'rgba(255,252,246,0)');
      cg.addColorStop(0.3, 'rgba(255,252,246,0.62)');
      cg.addColorStop(0.7, 'rgba(255,248,236,0.52)');
      cg.addColorStop(1, 'rgba(255,252,246,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(cx, cy, len / 2, thick, (rng() - 0.5) * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  return textures;
}
