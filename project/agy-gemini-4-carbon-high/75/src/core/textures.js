import * as THREE from '../vendor/three.module.min.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, { repeatX = 1, repeatY = 1, wrap = false, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random generator for textures
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createProceduralTextures() {
  const rng = mulberry32(752026);
  const textures = {};

  // 1. Tatami woven rush mat with dark indigo brocade border
  {
    const c = makeCanvas(256, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#c4be84';
    ctx.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 2) {
      const shade = 182 + Math.floor((rng() - 0.5) * 18 + Math.sin(y * 0.08) * 5);
      ctx.fillStyle = `rgb(${shade + 8}, ${shade + 2}, ${shade - 52})`;
      ctx.fillRect(0, y, 256, 1.5);
    }
    // Subtle vertical warp threads
    ctx.fillStyle = 'rgba(130, 122, 72, 0.14)';
    for (let x = 8; x < 248; x += 6) {
      ctx.fillRect(x, 0, 1, 512);
    }
    // Indigo-gold brocade edges (long sides)
    const drawBorder = (bx, bw) => {
      ctx.fillStyle = '#25324c';
      ctx.fillRect(bx, 0, bw, 512);
      ctx.fillStyle = '#b99953';
      for (let y = 6; y < 512; y += 16) {
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.5, y);
        ctx.lineTo(bx + bw - 3, y + 6);
        ctx.lineTo(bx + bw * 0.5, y + 12);
        ctx.lineTo(bx + 3, y + 6);
        ctx.closePath();
        ctx.fill();
      }
    };
    drawBorder(0, 16);
    drawBorder(240, 16);
    ctx.strokeStyle = 'rgba(60, 52, 34, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 254, 510);
    textures.tatami = toTexture(c);
  }

  // 2. Warm dark polished timber planks (Engawa & beams)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#6c4731';
    ctx.fillRect(0, 0, 512, 512);
    const planks = 8;
    const pw = 512 / planks;
    for (let i = 0; i < planks; i++) {
      const x0 = i * pw;
      const baseR = 104 + Math.floor((rng() - 0.5) * 18);
      const baseG = 68 + Math.floor((rng() - 0.5) * 12);
      const baseB = 46 + Math.floor((rng() - 0.5) * 10);
      ctx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      ctx.fillRect(x0, 0, pw, 512);
      // Wood grain streaks
      for (let g = 0; g < 22; g++) {
        const gx = x0 + rng() * pw;
        ctx.strokeStyle = rng() > 0.5 ? 'rgba(48,28,16,0.18)' : 'rgba(156,108,74,0.14)';
        ctx.lineWidth = 1 + rng() * 2;
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.bezierCurveTo(gx + (rng() - 0.5) * 12, 170, gx + (rng() - 0.5) * 12, 340, gx, 512);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(34, 19, 11, 0.55)';
      ctx.fillRect(x0, 0, 2, 512);
    }
    textures.woodPlank = toTexture(c, { wrap: true, repeatX: 2, repeatY: 2 });
  }

  // 3. Weathered Vermilion Lacquer (Torii, Arched Bridge)
  {
    const c = makeCanvas(256, 512);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#d6452b');
    grad.addColorStop(0.65, '#c93e25');
    grad.addColorStop(0.92, '#a93826');
    grad.addColorStop(1, '#4c342b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);
    // Subtle faded lacquer patches & wood grain wear
    for (let i = 0; i < 65; i++) {
      const x = rng() * 256;
      const y = rng() * 512;
      const w = 6 + rng() * 26;
      const h = 18 + rng() * 80;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(235, 118, 76, 0.14)' : 'rgba(88, 44, 32, 0.16)';
      ctx.fillRect(x, y, w, h);
    }
    textures.vermilionLacquer = toTexture(c, { wrap: true, repeatX: 1, repeatY: 1 });
  }

  // 4. Battered Ishigaki Stone Retaining Wall with Moss & Damp Streaks
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#474952';
    ctx.fillRect(0, 0, 512, 512);
    const rows = 7;
    const rh = 512 / rows;
    for (let r = 0; r < rows; r++) {
      let x = (r % 2) * -32;
      while (x < 512) {
        const sw = 58 + rng() * 44;
        const y = r * rh;
        const tone = 112 + Math.floor((rng() - 0.5) * 32);
        ctx.fillStyle = `rgb(${tone}, ${tone + 2}, ${tone + 10})`;
        ctx.beginPath();
        ctx.roundRect(x + 3, y + 3, sw - 6, rh - 6, 9);
        ctx.fill();
        // Top highlight, bottom shadow
        ctx.fillStyle = 'rgba(220, 224, 235, 0.16)';
        ctx.fillRect(x + 7, y + 4, sw - 14, 5);
        ctx.fillStyle = 'rgba(38, 40, 54, 0.25)';
        ctx.fillRect(x + 7, y + rh - 10, sw - 14, 5);
        // Moss patches in crevices
        if (rng() > 0.35) {
          ctx.fillStyle = 'rgba(94, 134, 68, 0.65)';
          ctx.beginPath();
          ctx.ellipse(x + sw * rng(), y + rh - 3, 8 + rng() * 14, 4 + rng() * 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        x += sw;
      }
    }
    textures.stoneWall = toTexture(c, { wrap: true, repeatX: 3, repeatY: 1.4 });
  }

  // 5. Underground Geological Soil Cross-Section Strata
  {
    const c = makeCanvas(1024, 256);
    const ctx = c.getContext('2d');
    // Bedrock bottom
    ctx.fillStyle = '#585258';
    ctx.fillRect(0, 0, 1024, 256);

    const drawLayer = (yTopFn, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(1024, 0);
      for (let x = 1024; x >= 0; x -= 16) {
        ctx.lineTo(x, yTopFn(x));
      }
      ctx.closePath();
      ctx.fill();
    };
    // Ochre gravel clay above bedrock
    drawLayer((x) => 185 + Math.sin(x * 0.018) * 10 + Math.cos(x * 0.045) * 6, '#7a5a43');
    // Warm brown loam
    drawLayer((x) => 112 + Math.sin(x * 0.015 + 1.2) * 9 + Math.cos(x * 0.05) * 5, '#634330');
    // Rich dark humus & leaf litter top
    drawLayer((x) => 34 + Math.sin(x * 0.025 + 0.5) * 5, '#3e2a20');

    // Embedded pebbles & stones across strata
    for (let i = 0; i < 160; i++) {
      const px = rng() * 1024;
      const py = 28 + rng() * 220;
      const rx = 3 + rng() * 11 * (py / 180);
      const ry = 2 + rng() * 7 * (py / 180);
      ctx.fillStyle = py > 180 ? '#747078' : py > 110 ? '#937760' : '#523828';
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    textures.soilStrata = toTexture(c, { wrap: true, repeatX: 2, repeatY: 1 });
  }

  // 6. Karesansui Raked White Sand (Concentric rings + parallel waves)
  {
    const c = makeCanvas(512, 512);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ebe6dc';
    ctx.fillRect(0, 0, 512, 512);
    // Parallel wave furrows
    for (let y = 0; y < 512; y += 12) {
      ctx.strokeStyle = '#cfc8bc';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wy = y + Math.sin(x * 0.035) * 3;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
      ctx.strokeStyle = '#f8f5ee';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const wy = y - 2.5 + Math.sin(x * 0.035) * 3;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.stroke();
    }
    // Two concentric stone ripple centers
    const centers = [
      [185, 210, 115],
      [340, 325, 95]
    ];
    for (const [cx, cy, maxR] of centers) {
      ctx.fillStyle = '#ebe6dc';
      ctx.beginPath();
      ctx.arc(cx, cy, maxR, 0, Math.PI * 2);
      ctx.fill();
      for (let r = 18; r < maxR; r += 12) {
        ctx.strokeStyle = '#cbc3b6';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#faf7f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, r - 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    textures.karesansui = toTexture(c);
  }

  // 7. Baked Golden Tart Crust Pastry Texture
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 135);
    g.addColorStop(0, '#edc172');
    g.addColorStop(0.72, '#dea24c');
    g.addColorStop(1, '#bd792e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 450; i++) {
      const x = rng() * 256;
      const y = rng() * 256;
      const r = 1 + rng() * 3;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(255, 232, 178, 0.25)' : 'rgba(155, 90, 28, 0.22)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    textures.tartCrust = toTexture(c, { wrap: true, repeatX: 2, repeatY: 2 });
  }

  // 8. Lime Slice Wheel Texture (Rind, Pith, 10 Radial Juicy Segments)
  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const cx = 128;
    const cy = 128;
    // Outer green rind
    ctx.fillStyle = '#4f9c3a';
    ctx.beginPath();
    ctx.arc(cx, cy, 124, 0, Math.PI * 2);
    ctx.fill();
    // Cream-lime pith
    ctx.fillStyle = '#eef5c8';
    ctx.beginPath();
    ctx.arc(cx, cy, 111, 0, Math.PI * 2);
    ctx.fill();
    // 10 radial segments
    const segs = 10;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2 + 0.045;
      const a1 = ((i + 1) / segs) * Math.PI * 2 - 0.045;
      const sg = ctx.createRadialGradient(cx, cy, 12, cx, cy, 104);
      sg.addColorStop(0, '#d8ee6c');
      sg.addColorStop(0.65, '#b6df48');
      sg.addColorStop(1, '#98ca36');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos((a0 + a1) * 0.5) * 14, cy + Math.sin((a0 + a1) * 0.5) * 14);
      ctx.arc(cx, cy, 102, a0, a1);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#eef5c8';
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    textures.limeSlice = toTexture(c);
  }

  // 9. Half-Finished Easel Painting of Courtyard Pond & Torii
  {
    const c = makeCanvas(384, 288);
    const ctx = c.getContext('2d');
    // Raw warm linen canvas base
    ctx.fillStyle = '#f5ecd8';
    ctx.fillRect(0, 0, 384, 288);

    // Painted upper-left 72% (Anime gouache sky, golden ginkgo, pond, vermilion torii)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(384, 0);
    ctx.lineTo(384, 155);
    ctx.lineTo(245, 288);
    ctx.lineTo(0, 288);
    ctx.closePath();
    ctx.clip();

    const skyG = ctx.createLinearGradient(0, 0, 0, 140);
    skyG.addColorStop(0, '#7eb8e6');
    skyG.addColorStop(1, '#f7dfb9');
    ctx.fillStyle = skyG;
    ctx.fillRect(0, 0, 384, 145);

    // Moss ground
    ctx.fillStyle = '#7fa65a';
    ctx.fillRect(0, 130, 384, 158);

    // Golden ginkgo crown on left-center
    ctx.fillStyle = '#f2be38';
    ctx.beginPath();
    ctx.arc(118, 86, 54, 0, Math.PI * 2);
    ctx.arc(155, 95, 38, 0, Math.PI * 2);
    ctx.fill();

    // Blue dessert tart pond in foreground
    ctx.fillStyle = '#dda04b';
    ctx.beginPath();
    ctx.ellipse(155, 224, 96, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5fc2dc';
    ctx.beginPath();
    ctx.ellipse(155, 222, 84, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    // Lime wheels in painting
    ctx.fillStyle = '#b9e354';
    ctx.beginPath();
    ctx.ellipse(130, 218, 16, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(174, 228, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vermilion Torii on right
    ctx.fillStyle = '#d9452c';
    ctx.fillRect(268, 92, 10, 82);
    ctx.fillRect(322, 92, 10, 82);
    ctx.fillRect(254, 86, 92, 9);
    ctx.fillRect(262, 104, 76, 6);

    // Red maple accents
    ctx.fillStyle = '#db5331';
    ctx.beginPath();
    ctx.arc(36, 112, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Unfinished pencil sketch lines in bottom-right corner
    ctx.strokeStyle = '#7e6d5d';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(268, 92, 10, 82);
    ctx.strokeRect(322, 92, 10, 82);
    ctx.beginPath();
    ctx.ellipse(295, 232, 52, 24, -0.1, 0, Math.PI * 2);
    ctx.moveTo(250, 200);
    ctx.lineTo(356, 178);
    ctx.moveTo(265, 255);
    ctx.lineTo(362, 235);
    ctx.stroke();

    textures.easelPainting = toTexture(c);
  }

  // 10. Sketches (Maple Leaf, Torii Draft, Constellation Doodle)
  const makeSketch = (drawFn) => {
    const c = makeCanvas(256, 192);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8f1e1';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#5c4c43';
    ctx.lineWidth = 2;
    drawFn(ctx);
    return toTexture(c);
  };

  textures.sketchMaple = makeSketch((ctx) => {
    ctx.fillStyle = 'rgba(218, 78, 44, 0.35)';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.5 + (i - 3) * 0.42;
      const r = i === 3 ? 68 : i === 2 || i === 4 ? 58 : 42;
      ctx.lineTo(128 + Math.cos(a) * r, 112 + Math.sin(a) * r);
      ctx.lineTo(128 + Math.cos(a + 0.2) * 20, 112 + Math.sin(a + 0.2) * 20);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  textures.sketchTorii = makeSketch((ctx) => {
    ctx.strokeStyle = '#8b3e2f';
    ctx.strokeRect(76, 56, 12, 98);
    ctx.strokeRect(168, 56, 12, 98);
    ctx.strokeRect(58, 46, 140, 10);
    ctx.strokeRect(68, 70, 120, 7);
    ctx.beginPath();
    ctx.moveTo(40, 155);
    ctx.lineTo(216, 155);
    ctx.stroke();
  });

  textures.sketchStars = makeSketch((ctx) => {
    ctx.fillStyle = '#283655';
    ctx.fillRect(18, 18, 220, 156);
    ctx.strokeStyle = '#e7cf8b';
    ctx.fillStyle = '#fff5cf';
    const pts = [
      [52, 62],
      [92, 48],
      [130, 82],
      [174, 64],
      [204, 108],
      [148, 134],
      [84, 122]
    ];
    ctx.beginPath();
    pts.forEach(([x, y], idx) => {
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    pts.forEach(([x, y]) => {
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  });

  // 11. Star Chart, Moon Phases, Tokonoma Scroll & Open Astronomy Notebook
  {
    const c = makeCanvas(256, 384);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1d2945';
    ctx.fillRect(0, 0, 256, 384);
    ctx.strokeStyle = '#d7b76e';
    ctx.lineWidth = 2;
    ctx.strokeRect(14, 14, 228, 356);
    ctx.beginPath();
    ctx.arc(128, 166, 94, 0, Math.PI * 2);
    ctx.arc(128, 166, 62, 0, Math.PI * 2);
    ctx.moveTo(34, 166);
    ctx.lineTo(222, 166);
    ctx.moveTo(128, 72);
    ctx.lineTo(128, 260);
    ctx.stroke();
    ctx.fillStyle = '#fff1c2';
    for (let i = 0; i < 45; i++) {
      const a = rng() * Math.PI * 2;
      const r = rng() * 88;
      ctx.beginPath();
      ctx.arc(128 + Math.cos(a) * r, 166 + Math.sin(a) * r, 1.2 + rng() * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#e6ca86';
    ctx.font = 'bold 20px serif';
    ctx.textAlign = 'center';
    ctx.fillText('秋夜星象圖', 128, 326);
    textures.starChart = toTexture(c);
  }

  {
    const c = makeCanvas(320, 160);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#222d46';
    ctx.fillRect(0, 0, 320, 160);
    ctx.strokeStyle = '#d2b473';
    ctx.strokeRect(8, 8, 304, 144);
    for (let i = 0; i < 5; i++) {
      const cx = 46 + i * 57;
      ctx.fillStyle = '#f5e2a8';
      ctx.beginPath();
      ctx.arc(cx, 80, 18, 0, Math.PI * 2);
      ctx.fill();
      if (i !== 2) {
        ctx.fillStyle = '#222d46';
        ctx.beginPath();
        ctx.arc(cx + (i < 2 ? 10 - i * 4 : -6 - (i - 3) * 5), 80, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    textures.moonPhase = toTexture(c);
  }

  {
    const c = makeCanvas(192, 420);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#cfc3a6';
    ctx.fillRect(0, 0, 192, 420);
    ctx.fillStyle = '#f6efe0';
    ctx.fillRect(18, 42, 156, 336);
    // Ink wash autumn mountain & calligraphic characters
    ctx.fillStyle = 'rgba(65, 62, 68, 0.25)';
    ctx.beginPath();
    ctx.moveTo(18, 310);
    ctx.quadraticCurveTo(86, 185, 174, 295);
    ctx.lineTo(174, 378);
    ctx.lineTo(18, 378);
    ctx.fill();
    ctx.fillStyle = '#362f2d';
    ctx.font = '34px serif';
    ctx.textAlign = 'center';
    ['秋', '庭', '觀', '星'].forEach((ch, i) => {
      ctx.fillText(ch, 96, 108 + i * 48);
    });
    ctx.fillStyle = '#c4452d';
    ctx.fillRect(88, 312, 16, 16);
    textures.tokonomaScroll = toTexture(c);
  }

  {
    const c = makeCanvas(256, 192);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#f8f0dc';
    ctx.fillRect(0, 0, 256, 192);
    ctx.strokeStyle = '#c4b59b';
    ctx.beginPath();
    ctx.moveTo(128, 8);
    ctx.lineTo(128, 184);
    ctx.stroke();
    ctx.strokeStyle = '#534a45';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(66, 78, 34, 0, Math.PI * 2);
    ctx.ellipse(66, 78, 34, 13, 0.4, 0, Math.PI * 2);
    ctx.stroke();
    for (let y = 34; y < 164; y += 16) {
      ctx.fillStyle = 'rgba(72, 60, 52, 0.55)';
      ctx.fillRect(144, y, 82 - (y % 24), 2);
      if (y > 120) ctx.fillRect(26, y, 76, 2);
    }
    textures.openNotebook = toTexture(c);
  }

  // 12. Signage, Ema, Sake Barrel & Engraved Armillary Brass
  {
    const c = makeCanvas(160, 240);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1f2533';
    ctx.fillRect(0, 0, 160, 240);
    ctx.strokeStyle = '#d4af5a';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, 144, 224);
    ctx.fillStyle = '#eed17e';
    ctx.font = 'bold 44px serif';
    ctx.textAlign = 'center';
    ['秋', '星', '社'].forEach((ch, i) => ctx.fillText(ch, 80, 74 + i * 62));
    textures.toriiPlaque = toTexture(c);
  }

  {
    const c = makeCanvas(192, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#5c412e';
    ctx.fillRect(0, 0, 192, 256);
    ctx.fillStyle = '#2d312c';
    ctx.fillRect(14, 16, 164, 224);
    ctx.fillStyle = '#f5ead3';
    ctx.font = 'bold 28px serif';
    ctx.textAlign = 'center';
    ctx.fillText('秋の花束', 96, 74);
    ctx.font = '18px serif';
    ctx.fillStyle = '#f1b97a';
    ctx.fillText('薔薇・秋桜', 96, 128);
    ctx.fillText('菊・薫衣草', 96, 164);
    textures.flowerSign = toTexture(c);
  }

  {
    const c = makeCanvas(192, 144);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#e5c48c';
    ctx.fillRect(0, 0, 192, 144);
    // Painted golden star & crimson maple motif on Ema plaque
    ctx.fillStyle = '#d64c2f';
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const b = a + Math.PI / 5;
      ctx.lineTo(96 + Math.cos(a) * 38, 78 + Math.sin(a) * 38);
      ctx.lineTo(96 + Math.cos(b) * 16, 78 + Math.sin(b) * 16);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3b588c';
    ctx.beginPath();
    ctx.arc(46, 52, 7, 0, Math.PI * 2);
    ctx.arc(146, 94, 6, 0, Math.PI * 2);
    ctx.fill();
    textures.emaStar = toTexture(c);
  }

  {
    const c = makeCanvas(256, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#dcc48e';
    ctx.fillRect(0, 0, 256, 256);
    // Straw matting lines
    ctx.strokeStyle = 'rgba(138, 108, 56, 0.35)';
    for (let y = 0; y < 256; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    // Festive label panel
    ctx.fillStyle = '#f8f2e2';
    ctx.fillRect(36, 48, 184, 160);
    ctx.strokeStyle = '#c8422b';
    ctx.lineWidth = 6;
    ctx.strokeRect(42, 54, 172, 148);
    ctx.fillStyle = '#c8422b';
    ctx.beginPath();
    ctx.arc(128, 112, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#202636';
    ctx.font = 'bold 34px serif';
    ctx.textAlign = 'center';
    ctx.fillText('星乃露', 128, 184);
    textures.sakeBarrel = toTexture(c);
  }

  {
    const c = makeCanvas(512, 64);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#d7ac54';
    ctx.fillRect(0, 0, 512, 64);
    ctx.strokeStyle = '#6c4d18';
    ctx.lineWidth = 2;
    for (let x = 0; x < 512; x += 8) {
      const h = x % 32 === 0 ? 22 : 11;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.moveTo(x, 64);
      ctx.lineTo(x, 64 - h);
      ctx.stroke();
    }
    // Engraved constellation dots & lines along brass ring
    ctx.fillStyle = '#5c3f10';
    for (let x = 24; x < 512; x += 64) {
      ctx.beginPath();
      ctx.arc(x, 32, 3, 0, Math.PI * 2);
      ctx.arc(x + 18, 26, 2.5, 0, Math.PI * 2);
      ctx.arc(x + 34, 38, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x, 32);
      ctx.lineTo(x + 18, 26);
      ctx.lineTo(x + 34, 38);
      ctx.stroke();
    }
    textures.armillaryBrass = toTexture(c, { wrap: true, repeatX: 3, repeatY: 1 });
  }

  return textures;
}
