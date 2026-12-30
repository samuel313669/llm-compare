import * as THREE from '../vendor/three.module.min.js';
import { createRng } from '../utils/math.js';

function makeCanvasTexture(width, height, drawFn, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Rain-wet mottled grey-white concrete deck texture with slab joints, water stains, and subtle aggregate.
 */
export function createWetConcreteTexture(repeatX = 4, repeatY = 4) {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(101);
      ctx.fillStyle = '#d7e1e2';
      ctx.fillRect(0, 0, w, h);

      // Soft watercolor damp patches
      for (let i = 0; i < 48; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 35 + rng() * 95;
        const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
        const dark = rng() > 0.45;
        g.addColorStop(0, dark ? 'rgba(154, 178, 184, 0.28)' : 'rgba(236, 245, 246, 0.30)');
        g.addColorStop(1, 'rgba(215, 225, 226, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fine aggregate speckles
      for (let i = 0; i < 2200; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const sz = 1 + rng() * 1.8;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(120, 142, 148, 0.18)' : 'rgba(248, 252, 252, 0.24)';
        ctx.fillRect(x, y, sz, sz);
      }

      // Concrete expansion slab joints (2x2 grid per tile)
      ctx.strokeStyle = 'rgba(116, 138, 145, 0.48)';
      ctx.lineWidth = 2.5;
      for (const p of [0, 256]) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
    },
    { repeatX, repeatY }
  );
}

/**
 * Rough layered concrete block seawall with multi-band tidal lines, marine moss, and rainwater streaks.
 */
export function createSeawallTexture(repeatX = 3, repeatY = 1) {
  return makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(202);
      // Base concrete gradient from lighter top to wet deep-teal bottom
      const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
      baseGrad.addColorStop(0.0, '#cad6d8');
      baseGrad.addColorStop(0.32, '#aebfc2');
      baseGrad.addColorStop(0.46, '#7c9698'); // High-tide band
      baseGrad.addColorStop(0.56, '#587877'); // Mid-tide olive-teal band
      baseGrad.addColorStop(0.72, '#436468'); // Submerged algal zone
      baseGrad.addColorStop(1.0, '#35545b');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, w, h);

      // Masonry block courses
      const rows = 8;
      const rowH = h / rows;
      for (let r = 0; r < rows; r++) {
        const y0 = r * rowH;
        const cols = 4;
        const colW = w / cols;
        const offset = (r % 2) * (colW * 0.5);

        for (let c = -1; c <= cols; c++) {
          const x0 = c * colW + offset;
          const shade = (rng() - 0.5) * 18;
          ctx.fillStyle = shade > 0 ? `rgba(235,245,245,${shade / 160})` : `rgba(38,65,72,${-shade / 130})`;
          ctx.fillRect(x0 + 2, y0 + 2, colW - 4, rowH - 4);
        }

        // Horizontal seam
        ctx.fillStyle = 'rgba(42, 66, 73, 0.52)';
        ctx.fillRect(0, y0, w, 3);

        // Vertical block seams
        for (let c = 0; c <= cols; c++) {
          const vx = (c * colW + offset) % w;
          ctx.fillRect(vx, y0, 3, rowH);
        }
      }

      // Distinct layered tidal waterlines (深浅不一的潮位线)
      const tideBands = [
        { y: h * 0.37, h: 14, col: 'rgba(84, 108, 104, 0.42)' },
        { y: h * 0.46, h: 22, col: 'rgba(62, 92, 82, 0.56)' },
        { y: h * 0.55, h: 28, col: 'rgba(46, 79, 68, 0.62)' },
        { y: h * 0.66, h: 36, col: 'rgba(38, 72, 63, 0.50)' },
      ];
      for (const band of tideBands) {
        ctx.fillStyle = band.col;
        ctx.beginPath();
        ctx.moveTo(0, band.y);
        for (let x = 0; x <= w; x += 16) {
          const wy = band.y + Math.sin(x * 0.05 + band.y) * 3.5 + (rng() - 0.5) * 4;
          ctx.lineTo(x, wy);
        }
        ctx.lineTo(w, band.y + band.h);
        ctx.lineTo(0, band.y + band.h);
        ctx.closePath();
        ctx.fill();
      }

      // Vertical rainwater & rust drips
      for (let i = 0; i < 42; i++) {
        const sx = rng() * w;
        const sy = rng() * h * 0.45;
        const len = 50 + rng() * 160;
        ctx.fillStyle = rng() > 0.78 ? 'rgba(138, 92, 58, 0.24)' : 'rgba(52, 80, 86, 0.22)';
        ctx.fillRect(sx, sy, 2 + rng() * 3, len);
      }
    },
    { repeatX, repeatY }
  );
}

/**
 * Diagonal yellow-and-black hazard stripe curb texture with natural chipped paint wear.
 */
export function createHazardCurbTexture(repeatX = 8, repeatY = 1) {
  return makeCanvasTexture(
    256,
    128,
    (ctx, w, h) => {
      const rng = createRng(303);
      ctx.fillStyle = '#e7be3a';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#283035';
      const stripeW = 32;
      for (let x = -h; x < w + h; x += stripeW * 2) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + stripeW, 0);
        ctx.lineTo(x + stripeW - h * 0.85, h);
        ctx.lineTo(x - h * 0.85, h);
        ctx.closePath();
        ctx.fill();
      }

      // Natural concrete scuffs & worn edges exposing grey concrete underneath
      for (let i = 0; i < 160; i++) {
        const cx = rng() * w;
        const cy = rng() < 0.55 ? rng() * 22 : rng() * h;
        const rw = 4 + rng() * 16;
        const rh = 2 + rng() * 7;
        ctx.fillStyle = `rgba(202, 212, 214, ${0.35 + rng() * 0.45})`;
        ctx.fillRect(cx, cy, rw, rh);
      }
    },
    { repeatX, repeatY }
  );
}

/**
 * Clean white boat hull paint with subtle panel seams and localized patchy rust streaks.
 */
export function createBoatHullTexture() {
  return makeCanvasTexture(512, 256, (ctx, w, h) => {
    const rng = createRng(404);
    ctx.fillStyle = '#f3f8f8';
    ctx.fillRect(0, 0, w, h);

    // Lower teal-blue antifouling band along bottom edge
    ctx.fillStyle = '#336c7c';
    ctx.fillRect(0, h * 0.8, w, h * 0.2);
    ctx.fillStyle = '#d96941';
    ctx.fillRect(0, h * 0.77, w, h * 0.035);

    // Subtle strake lines
    ctx.strokeStyle = 'rgba(155, 180, 188, 0.35)';
    ctx.lineWidth = 1.5;
    for (let y = 38; y < h * 0.75; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Localized patchy rust streaks around scuppers and rub-rail bolts
    const rustSpots = [
      [74, 42],
      [168, 56],
      [285, 38],
      [392, 64],
      [458, 48],
      [125, 130],
      [340, 122],
    ];
    for (const [rx, ry] of rustSpots) {
      const g = ctx.createLinearGradient(rx, ry, rx, ry + 58);
      g.addColorStop(0, 'rgba(176, 94, 48, 0.72)');
      g.addColorStop(0.4, 'rgba(186, 112, 62, 0.36)');
      g.addColorStop(1, 'rgba(186, 112, 62, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(rx - 5, ry, 10 + rng() * 6, 52 + rng() * 20);

      ctx.fillStyle = 'rgba(132, 66, 34, 0.78)';
      ctx.beginPath();
      ctx.arc(rx, ry + 2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/**
 * Faded coastal harbor signboard with port name "汐見漁港" and "注意落水".
 */
export function createHarborSignTexture() {
  return makeCanvasTexture(512, 320, (ctx, w, h) => {
    const rng = createRng(505);
    ctx.fillStyle = '#e7ece8';
    ctx.fillRect(0, 0, w, h);

    // Faded blue top header
    ctx.fillStyle = '#3d7487';
    ctx.fillRect(14, 14, w - 28, 86);

    // Border frame
    ctx.strokeStyle = '#4a6b75';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    // Port Name
    ctx.fillStyle = '#f5faf9';
    ctx.font = 'bold 44px "Noto Sans CJK JP", "Hiragino Sans", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('汐 見 漁 港', w / 2, 72);

    // Warning stripe box
    ctx.fillStyle = '#e6bd42';
    ctx.fillRect(34, 118, w - 68, 108);
    ctx.strokeStyle = '#2d3336';
    ctx.lineWidth = 4;
    ctx.strokeRect(34, 118, w - 68, 108);

    ctx.fillStyle = '#b93c2b';
    ctx.font = 'bold 54px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
    ctx.fillText('注意落水', w / 2, 191);

    ctx.fillStyle = '#384c52';
    ctx.font = 'bold 24px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
    ctx.fillText('足元滑りやすい・関係者以外立入注意', w / 2, 274);

    // Sun-bleached weather patches & corner bolt rust
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = `rgba(235, 242, 240, ${0.15 + rng() * 0.25})`;
      ctx.fillRect(rng() * w, rng() * h, 8 + rng() * 26, 4 + rng() * 12);
    }
    for (const [bx, by] of [
      [26, 26],
      [w - 26, 26],
      [26, h - 26],
      [w - 26, h - 26],
    ]) {
      ctx.fillStyle = 'rgba(155, 84, 42, 0.65)';
      ctx.beginPath();
      ctx.arc(bx, by, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(bx - 3, by, 6, 34);
    }
  });
}

/**
 * Warehouse chalkboard showing today's fish auction prices (黑板上写着拍卖价格).
 */
export function createAuctionBlackboardTexture() {
  return makeCanvasTexture(512, 320, (ctx, w, h) => {
    ctx.fillStyle = '#214037';
    ctx.fillRect(0, 0, w, h);

    // Chalk dust smear
    const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, 230);
    g.addColorStop(0, 'rgba(225, 240, 232, 0.12)');
    g.addColorStop(1, 'rgba(33, 64, 55, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Grid lines
    ctx.strokeStyle = 'rgba(225, 238, 230, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.beginPath();
    ctx.moveTo(18, 72);
    ctx.lineTo(w - 18, 72);
    ctx.stroke();

    ctx.fillStyle = '#f2f7f2';
    ctx.font = 'bold 28px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('本日の水揚げ・競り値 (kg単価)', 34, 54);

    const items = [
      ['真アジ (鯵)', '¥ 980', '#f7e58e'],
      ['本サバ (鯖)', '¥ 860', '#f2f7f2'],
      ['天然真鯛', '¥ 2,450', '#f7b2a6'],
      ['アオリイカ', '¥ 2,180', '#f7e58e'],
      ['太刀魚 (特)', '¥ 1,640', '#f2f7f2'],
    ];
    ctx.font = '24px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
    items.forEach(([name, price, col], idx) => {
      const y = 112 + idx * 40;
      ctx.fillStyle = '#eaf3ec';
      ctx.fillText(name, 38, y);
      ctx.fillStyle = col;
      ctx.fillText(price, 290, y);
    });
  });
}

/**
 * Faded ferry timetable poster for the waiting room wall (褪色的航班时刻表).
 */
export function createTimetableTexture() {
  return makeCanvasTexture(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#edf0e6';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#4e8091';
    ctx.fillRect(20, 20, w - 40, 68);
    ctx.fillStyle = '#f8fbfa';
    ctx.font = 'bold 28px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('定期船 時刻表', w / 2, 64);

    ctx.fillStyle = '#3f5a63';
    ctx.font = 'bold 18px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
    ctx.fillText('汐見港 ⇄ 沖ノ島・青浜', w / 2, 118);

    const rows = [
      ['第1便', '07:15 発', '07:50 着'],
      ['第2便', '09:40 発', '10:15 着'],
      ['第3便', '12:30 発', '13:05 着'],
      ['第4便', '15:45 発', '16:20 着'],
      ['最終便', '17:20 発', '17:55 着'],
    ];

    ctx.strokeStyle = 'rgba(82, 115, 126, 0.38)';
    ctx.lineWidth = 1.5;
    rows.forEach((r, idx) => {
      const y = 152 + idx * 54;
      ctx.fillStyle = idx % 2 === 0 ? 'rgba(130, 174, 186, 0.14)' : 'rgba(255,255,255,0.3)';
      ctx.fillRect(26, y - 28, w - 52, 46);
      ctx.strokeRect(26, y - 28, w - 52, 46);

      ctx.fillStyle = idx === 3 ? '#c45b45' : '#3a555e';
      ctx.font = 'bold 19px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(r[0], 38, y + 2);
      ctx.fillText(r[1], 124, y + 2);
      ctx.fillText(r[2], 244, y + 2);
    });

    // Sun-faded wash overlay
    const wash = ctx.createLinearGradient(0, 0, w, h);
    wash.addColorStop(0, 'rgba(255, 250, 235, 0.08)');
    wash.addColorStop(1, 'rgba(244, 238, 212, 0.34)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, w, h);
  });
}

/**
 * Waiting room round clock dial texture (hands are 3D or drawn cleanly at 16:12 after-school hour).
 */
export function createClockTexture() {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#f6f7f1';
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#38515c';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Hour ticks
    for (let i = 0; i < 60; i++) {
      const ang = (i / 60) * Math.PI * 2;
      const major = i % 5 === 0;
      const r0 = major ? 92 : 101;
      const r1 = 108;
      ctx.strokeStyle = '#2d414a';
      ctx.lineWidth = major ? 4 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }

    // Numerals 12, 3, 6, 9
    ctx.fillStyle = '#293c45';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('12', cx, cy - 72);
    ctx.fillText('3', cx + 72, cy);
    ctx.fillText('6', cx, cy + 72);
    ctx.fillText('9', cx - 72, cy);
  });
}

/**
 * Glowing radar & colorful sonar fishfinder screen textures for boat wheelhouses.
 */
export function createWheelhouseScreenTextures() {
  const radar = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#072226';
    ctx.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;

    // Radar sweep glow
    const sweep = ctx.createRadialGradient(cx, cy, 6, cx, cy, 114);
    sweep.addColorStop(0, 'rgba(66, 245, 206, 0.36)');
    sweep.addColorStop(1, 'rgba(20, 145, 130, 0.06)');
    ctx.fillStyle = sweep;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 112, -0.8, 0.15);
    ctx.closePath();
    ctx.fill();

    // Concentric range rings & crosshairs
    ctx.strokeStyle = 'rgba(72, 238, 198, 0.55)';
    ctx.lineWidth = 1.6;
    for (const r of [34, 68, 104]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx - 110, cy);
    ctx.lineTo(cx + 110, cy);
    ctx.moveTo(cx, cy - 110);
    ctx.lineTo(cx, cy + 110);
    ctx.stroke();

    // Harbor coastline & breakwater echo blobs
    ctx.fillStyle = '#7affd4';
    ctx.fillRect(cx - 72, cy - 60, 16, 115);
    ctx.fillRect(cx - 72, cy + 42, 95, 15);
    ctx.fillRect(cx - 48, cy - 58, 68, 10);

    // Sweep line
    ctx.strokeStyle = '#b9ffea';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(0.12) * 108, cy + Math.sin(0.12) * 108);
    ctx.stroke();
  });

  const fishfinder = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const waterGrad = ctx.createLinearGradient(0, 0, 0, h);
    waterGrad.addColorStop(0, '#0f3959');
    waterGrad.addColorStop(0.7, '#165e82');
    waterGrad.addColorStop(1, '#0c2b40');
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, 0, w, h);

    // Seabed return (red-orange-yellow sonar band)
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const sy = 166 + Math.sin(x * 0.032) * 20 + Math.cos(x * 0.08) * 7;
      ctx.lineTo(x, sy);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = '#d94c2f';
    ctx.fill();

    ctx.strokeStyle = '#ffe55c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const sy = 166 + Math.sin(x * 0.032) * 20 + Math.cos(x * 0.08) * 7;
      if (x === 0) ctx.moveTo(x, sy);
      else ctx.lineTo(x, sy);
    }
    ctx.stroke();

    // Fish arch echoes
    ctx.strokeStyle = '#7dffb3';
    ctx.lineWidth = 3.5;
    for (const [fx, fy] of [
      [58, 92],
      [82, 104],
      [142, 78],
      [166, 86],
      [195, 114],
    ]) {
      ctx.beginPath();
      ctx.arc(fx, fy, 10, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    ctx.fillStyle = '#eafff8';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('14.8m', 14, 30);
  });

  return { radar, fishfinder };
}

/**
 * Clipped nautical chart (海图) & tide table (潮汐表) textures for boat wheelhouses.
 */
export function createChartAndTideTextures() {
  const chart = makeCanvasTexture(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#f2efe1';
    ctx.fillRect(0, 0, w, h);

    // Sea depth contour tint
    ctx.fillStyle = '#cbe7ec';
    ctx.beginPath();
    ctx.moveTo(75, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(110, h);
    ctx.lineTo(75, 115);
    ctx.closePath();
    ctx.fill();

    // Depth contour lines
    ctx.strokeStyle = '#5f99aa';
    ctx.lineWidth = 1.5;
    for (const off of [24, 58, 92]) {
      ctx.beginPath();
      ctx.moveTo(85 + off, 0);
      ctx.quadraticCurveTo(68 + off, 95, 115 + off, h);
      ctx.stroke();
    }

    // Compass rose
    ctx.strokeStyle = '#a84d3e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(196, 52, 22, 0, Math.PI * 2);
    ctx.moveTo(196, 22);
    ctx.lineTo(196, 82);
    ctx.moveTo(166, 52);
    ctx.lineTo(226, 52);
    ctx.stroke();

    ctx.fillStyle = '#3a535c';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('海図 No.107 汐見湾', 14, 24);
  });

  const tide = makeCanvasTexture(192, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f6f6ef';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#36687a';
    ctx.fillRect(10, 10, w - 20, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('潮 汐 表', w / 2, 33);

    // Sinusoidal tide curve
    ctx.strokeStyle = '#2d8299';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 18; x <= w - 18; x += 4) {
      const t = (x - 18) / (w - 36);
      const y = 112 + Math.sin(t * Math.PI * 2.2 - 0.5) * 32;
      if (x === 18) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Table lines below
    ctx.strokeStyle = 'rgba(70,95,105,0.35)';
    ctx.lineWidth = 1.5;
    for (let y = 166; y < 236; y += 18) {
      ctx.beginPath();
      ctx.moveTo(18, y);
      ctx.lineTo(w - 18, y);
      ctx.stroke();
    }
  });

  return { chart, tide };
}

/**
 * Sea-safety talisman (护身符) & framed catch photograph (渔获照片) for cabin window corners.
 */
export function createTalismanAndPhotoTextures() {
  const talisman = makeCanvasTexture(128, 220, (ctx, w, h) => {
    ctx.fillStyle = '#c93a2b';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f2cc68';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 12, w - 20, h - 24);

    ctx.fillStyle = '#f9f3df';
    ctx.fillRect(34, 34, w - 68, h - 68);
    ctx.fillStyle = '#9e2318';
    ctx.font = 'bold 26px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ['海', '上', '安', '全'].forEach((ch, idx) => {
      ctx.fillText(ch, w / 2, 68 + idx * 34);
    });
  });

  const photo = makeCanvasTexture(192, 160, (ctx, w, h) => {
    // Polaroid white border
    ctx.fillStyle = '#f7f6ee';
    ctx.fillRect(0, 0, w, h);
    // Sky & sea backdrop
    ctx.fillStyle = '#bfe7ee';
    ctx.fillRect(14, 14, w - 28, 62);
    ctx.fillStyle = '#4e9ba8';
    ctx.fillRect(14, 76, w - 28, 52);

    // Gleaming red sea bream (真鯛) silhouette in center
    ctx.fillStyle = '#e57b6c';
    ctx.beginPath();
    ctx.ellipse(96, 76, 48, 22, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(140, 72);
    ctx.lineTo(162, 54);
    ctx.lineTo(158, 92);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(64, 71, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f2b30';
    ctx.beginPath();
    ctx.arc(64, 71, 2, 0, Math.PI * 2);
    ctx.fill();
  });

  return { talisman, photo };
}

/**
 * Retro coastal drink vending machine texture with glowing lightbox display.
 */
export function createVendingMachineTexture() {
  return makeCanvasTexture(256, 512, (ctx, w, h) => {
    // Blue-white coastal vending body
    ctx.fillStyle = '#eef5f6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#337996';
    ctx.fillRect(0, 290, w, h - 290);

    // Top illuminated display window
    ctx.fillStyle = '#fff9e6';
    ctx.fillRect(18, 26, w - 36, 225);
    ctx.strokeStyle = '#6c8891';
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 26, w - 36, 225);

    // Glowing header ribbon
    ctx.fillStyle = '#4396b3';
    ctx.fillRect(22, 30, w - 44, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('つめた〜い / あったか〜い', w / 2, 53);

    // 3 shelves of colorful drink cans
    const canColors = ['#e05344', '#4197c7', '#63b567', '#e8a838', '#8c69b5', '#3eb3a8'];
    for (let shelf = 0; shelf < 3; shelf++) {
      const sy = 76 + shelf * 56;
      ctx.fillStyle = '#cbd6d8';
      ctx.fillRect(24, sy + 36, w - 48, 8);
      for (let c = 0; c < 6; c++) {
        const cx = 32 + c * 33;
        ctx.fillStyle = canColors[(c + shelf * 2) % canColors.length];
        ctx.fillRect(cx, sy + 4, 22, 31);
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(cx + 3, sy + 9, 16, 8);
        // Price button
        ctx.fillStyle = shelf === 2 ? '#d9563e' : '#357994';
        ctx.fillRect(cx, sy + 37, 22, 6);
      }
    }

    // Coin slot & glowing indicator
    ctx.fillStyle = '#253942';
    ctx.fillRect(172, 266, 56, 74);
    ctx.fillStyle = '#82f5c5';
    ctx.fillRect(180, 276, 40, 14);

    // Lower dispenser flap
    ctx.fillStyle = '#1d323b';
    ctx.fillRect(34, 392, w - 68, 72);
    ctx.fillStyle = 'rgba(210, 232, 238, 0.25)';
    ctx.fillRect(40, 398, w - 80, 26);
  });
}

/**
 * Faded numbered mooring buoy texture (涂有褪色编号的系船浮标).
 */
export function createBuoyTexture(label = '03', baseHex = '#e5774b') {
  return makeCanvasTexture(256, 128, (ctx, w, h) => {
    const rng = createRng(label.charCodeAt(0) * 97 + 13);
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, w, h);

    // Faded cream center stripe
    ctx.fillStyle = '#eff3ee';
    ctx.fillRect(0, 34, w, 58);

    ctx.fillStyle = '#2c414a';
    ctx.font = 'bold 42px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`漁-${label}`, w * 0.28, 64);
    ctx.fillText(`漁-${label}`, w * 0.78, 64);

    // Salt-bleached paint chips
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(225, 236, 236, ${0.2 + rng() * 0.35})`;
      ctx.fillRect(rng() * w, rng() * h, 4 + rng() * 12, 3 + rng() * 8);
    }
  });
}

/**
 * Faded Fishermen's Cooperative Warehouse signboard texture.
 */
export function createWarehouseSignTexture() {
  return makeCanvasTexture(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#476e7d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d3e1e3';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#f2f8f7';
    ctx.font = 'bold 38px "Noto Sans CJK JP", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('汐見漁業協同組合 荷捌所', w / 2, h / 2 + 2);
  });
}
