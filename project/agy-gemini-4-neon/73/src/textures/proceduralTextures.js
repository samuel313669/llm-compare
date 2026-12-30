import * as THREE from 'three';
import { createRng } from '../config.js';

const JP_SANS = '"Noto Sans CJK JP", "Noto Sans CJK SC", "WenQuanYi Zen Hei", sans-serif';
const JP_SERIF = '"Noto Serif CJK JP", "Noto Serif CJK SC", serif';

function makeCanvasTexture(width, height, drawFn, { repeat = [1, 1], srgb = true, nearest = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  drawFn(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  if (nearest) {
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
  } else {
    tex.anisotropy = 4;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates all procedural anime-illustrated CanvasTextures once at startup.
 */
export function createHarborTextures() {
  const textures = {};

  // 1. Rain-wet rough concrete quay deck (subtle slabs, damp patches, soft stains, watercolor grain)
  textures.concreteDeck = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(101);
      ctx.fillStyle = '#d7e2e4';
      ctx.fillRect(0, 0, w, h);

      // Watercolor damp blotches
      for (let i = 0; i < 42; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 24 + rng() * 88;
        const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
        const darker = rng() > 0.35;
        grad.addColorStop(0, darker ? 'rgba(138, 166, 174, 0.22)' : 'rgba(244, 250, 251, 0.25)');
        grad.addColorStop(1, 'rgba(138, 166, 174, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fine rough aggregate speckles
      for (let i = 0; i < 1600; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const sz = 1 + rng() * 2.2;
        ctx.fillStyle = rng() > 0.5 ? 'rgba(92,118,128,0.14)' : 'rgba(255,255,255,0.18)';
        ctx.fillRect(x, y, sz, sz);
      }

      // Concrete expansion slab joints
      ctx.strokeStyle = 'rgba(72, 102, 114, 0.34)';
      ctx.lineWidth = 2;
      const step = 128;
      for (let g = 0; g <= w; g += step) {
        ctx.beginPath();
        ctx.moveTo(g, 0);
        ctx.lineTo(g, h);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, g);
        ctx.lineTo(w, g);
        ctx.stroke();
      }

      // Subtle hairline weather cracks
      ctx.strokeStyle = 'rgba(84, 110, 120, 0.22)';
      ctx.lineWidth = 1.2;
      for (let c = 0; c < 6; c++) {
        let cx = rng() * w;
        let cy = rng() * h;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        for (let s = 0; s < 6; s++) {
          cx += (rng() - 0.5) * 30;
          cy += (rng() - 0.5) * 30;
          ctx.lineTo(cx, cy);
        }
        ctx.stroke();
      }
    },
    { repeat: [4, 4] }
  );

  // 2. Layered masonry seawall concrete with distinct tidal stain bands (top=dry/damp, mid=algae tide, bottom=submerged teal)
  textures.seawallMasonry = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(202);
      // Vertical gradient matching wall height from Y=+1.35 (v=1, y=0) down to Y=-2.75 (v=0, y=h)
      // Waterline Y=0 is at fraction (1.35 / 4.10) = 0.33 from top!
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#d2dde0');
      grad.addColorStop(0.20, '#bac8cc');
      grad.addColorStop(0.29, '#8ea7ae'); // splash wet zone
      grad.addColorStop(0.35, '#597d76'); // algae / tidal dark line
      grad.addColorStop(0.46, '#487478'); // high-tide barnacle zone
      grad.addColorStop(0.70, '#366574'); // submerged masonry
      grad.addColorStop(1.0, '#274f60');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Layered masonry concrete courses (7 courses tall)
      const rows = 8;
      const rowH = h / rows;
      for (let r = 0; r < rows; r++) {
        const y0 = r * rowH;
        const cols = 4;
        const colW = w / cols;
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c++) {
          const x0 = c * colW + offset;
          const tint = (rng() - 0.5) * 18;
          ctx.fillStyle = tint > 0 ? `rgba(255,255,255,${tint / 280})` : `rgba(30,65,78,${-tint / 240})`;
          ctx.fillRect(x0 + 2, y0 + 2, colW - 4, rowH - 4);
          // Bevel highlight on top edge of each concrete block
          ctx.fillStyle = 'rgba(240,250,252,0.16)';
          ctx.fillRect(x0 + 2, y0 + 2, colW - 4, 3);
          // Recessed mortar joints
          ctx.strokeStyle = 'rgba(34, 64, 76, 0.52)';
          ctx.lineWidth = 3;
          ctx.strokeRect(x0, y0, colW, rowH);
        }
      }

      // Organic wavy tidal mineral & algae lines around y = 0.27..0.44
      const bands = [
        { y: h * 0.27, amp: 5, col: 'rgba(90, 124, 130, 0.35)', width: 12 },
        { y: h * 0.34, amp: 7, col: 'rgba(64, 108, 92, 0.50)', width: 18 },
        { y: h * 0.40, amp: 6, col: 'rgba(46, 92, 86, 0.42)', width: 14 },
      ];
      for (const b of bands) {
        ctx.strokeStyle = b.col;
        ctx.lineWidth = b.width;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const yy = b.y + Math.sin(x * 0.045 + b.y) * b.amp + Math.cos(x * 0.11) * 2.5;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }

      // Vertical rainwater drainage streaks from top coping
      for (let i = 0; i < 24; i++) {
        const sx = rng() * w;
        const sh = 60 + rng() * 140;
        const sg = ctx.createLinearGradient(sx, 0, sx, sh);
        sg.addColorStop(0, 'rgba(64, 92, 104, 0.28)');
        sg.addColorStop(1, 'rgba(64, 92, 104, 0)');
        ctx.fillStyle = sg;
        ctx.fillRect(sx, 0, 3 + rng() * 7, sh);
      }

      // Rough pores
      for (let i = 0; i < 900; i++) {
        ctx.fillStyle = rng() > 0.5 ? 'rgba(28,55,68,0.16)' : 'rgba(245,252,255,0.12)';
        ctx.fillRect(rng() * w, rng() * h, 2, 2);
      }
    },
    { repeat: [1, 1] }
  );

  // 3. Weathered yellow-black diagonal hazard curb stripe
  textures.hazardCurb = makeCanvasTexture(
    512,
    128,
    (ctx, w, h) => {
      const rng = createRng(303);
      ctx.fillStyle = '#f2c844';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#2d3940';
      const stripeW = 42;
      for (let x = -h; x < w + h; x += stripeW * 2) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + stripeW, h);
        ctx.lineTo(x + stripeW + h * 0.72, 0);
        ctx.lineTo(x + h * 0.72, 0);
        ctx.closePath();
        ctx.fill();
      }

      // Natural chipped concrete wear along top edge and scattered scuffs
      for (let i = 0; i < 180; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const rx = 2 + rng() * 14;
        const ry = 2 + rng() * 7;
        ctx.fillStyle = rng() > 0.3 ? 'rgba(196, 208, 212, 0.52)' : 'rgba(140, 155, 160, 0.42)';
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      // Wet lower stain
      const wg = ctx.createLinearGradient(0, h * 0.65, 0, h);
      wg.addColorStop(0, 'rgba(65,92,102,0)');
      wg.addColorStop(1, 'rgba(65,92,102,0.38)');
      ctx.fillStyle = wg;
      ctx.fillRect(0, h * 0.65, w, h * 0.35);
    },
    { repeat: [4, 1] }
  );

  // 4. Clean white boat hull paint with subtle panel seams & localized rust streaks
  textures.boatHullWhite = makeCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      const rng = createRng(404);
      ctx.fillStyle = '#f5fafb';
      ctx.fillRect(0, 0, w, h);

      // Subtle cool anime shading toward waterline
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.0, 'rgba(255,255,255,0.18)');
      g.addColorStop(0.7, 'rgba(220,236,240,0.15)');
      g.addColorStop(1.0, 'rgba(120,162,175,0.32)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Subtle turquoise accent stripe along sheer line
      ctx.fillStyle = '#4c99aa';
      ctx.fillRect(0, 24, w, 10);

      // Localized rust streaks dripping from scuppers & bolts
      const streakXs = [48, 132, 224, 345, 430, 475];
      for (const sx of streakXs) {
        const len = 34 + rng() * 82;
        const rg = ctx.createLinearGradient(sx, 26, sx, 26 + len);
        rg.addColorStop(0, 'rgba(164, 88, 56, 0.72)');
        rg.addColorStop(0.35, 'rgba(182, 108, 66, 0.44)');
        rg.addColorStop(1, 'rgba(182, 108, 66, 0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.moveTo(sx - 3, 26);
        ctx.lineTo(sx + 4, 26);
        ctx.lineTo(sx + 2 + rng() * 5, 26 + len);
        ctx.lineTo(sx - 2, 26 + len * 0.85);
        ctx.closePath();
        ctx.fill();
      }

      // Small tire fender scuff marks along mid-hull
      for (let i = 0; i < 16; i++) {
        ctx.fillStyle = 'rgba(72, 86, 94, 0.16)';
        ctx.beginPath();
        ctx.ellipse(60 + rng() * 390, 85 + rng() * 70, 8 + rng() * 14, 3 + rng() * 5, (rng() - 0.5) * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeat: [1, 1] }
  );

  // Boat name plate factory
  textures.makeBoatNamePlate = (name, code) =>
    makeCanvasTexture(256, 64, (ctx, w, h) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(245, 250, 252, 0.92)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#3c6e80';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#244b5e';
      ctx.font = `700 28px ${JP_SERIF}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, w * 0.44, h * 0.52);
      ctx.fillStyle = '#537b8c';
      ctx.font = `600 14px ${JP_SANS}`;
      ctx.fillText(code, w * 0.83, h * 0.55);
    });

  // 5. Corrugated galvanized metal siding / warehouse roller shutter
  textures.corrugatedShutter = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(505);
      ctx.fillStyle = '#bcced4';
      ctx.fillRect(0, 0, w, h);

      const slats = 26;
      const sh = h / slats;
      for (let i = 0; i < slats; i++) {
        const y = i * sh;
        const g = ctx.createLinearGradient(0, y, 0, y + sh);
        g.addColorStop(0, '#dae6ea');
        g.addColorStop(0.45, '#bfcfd6');
        g.addColorStop(0.85, '#99b0ba');
        g.addColorStop(1, '#6f8994');
        ctx.fillStyle = g;
        ctx.fillRect(0, y, w, sh);
      }

      // Rust along bottom lip & damp rain streaks
      const rustG = ctx.createLinearGradient(0, h * 0.78, 0, h);
      rustG.addColorStop(0, 'rgba(162, 92, 58, 0)');
      rustG.addColorStop(1, 'rgba(150, 82, 48, 0.52)');
      ctx.fillStyle = rustG;
      ctx.fillRect(0, h * 0.78, w, h * 0.22);

      for (let i = 0; i < 18; i++) {
        const rx = rng() * w;
        ctx.fillStyle = 'rgba(148, 86, 54, 0.22)';
        ctx.fillRect(rx, h * 0.6 + rng() * h * 0.3, 6 + rng() * 14, 18 + rng() * 48);
      }
    },
    { repeat: [1, 1] }
  );

  // 6. Co-op Warehouse Auction Blackboard (黒板・本日の競り値)
  textures.auctionBlackboard = makeCanvasTexture(512, 320, (ctx, w, h) => {
    // Dark green slate board
    ctx.fillStyle = '#25433c';
    ctx.fillRect(0, 0, w, h);
    // Subtle chalk dust smear
    const dust = ctx.createRadialGradient(w * 0.52, h * 0.5, 20, w * 0.5, h * 0.5, 230);
    dust.addColorStop(0, 'rgba(225, 240, 234, 0.11)');
    dust.addColorStop(1, 'rgba(225, 240, 234, 0)');
    ctx.fillStyle = dust;
    ctx.fillRect(0, 0, w, h);

    // Wood frame border
    ctx.strokeStyle = '#8b6542';
    ctx.lineWidth = 14;
    ctx.strokeRect(7, 7, w - 14, h - 14);

    // Chalk title
    ctx.fillStyle = '#f6f5e8';
    ctx.font = `700 26px ${JP_SANS}`;
    ctx.fillText('潮見漁協 本日ノ競リ値', 28, 52);

    ctx.strokeStyle = 'rgba(246, 245, 232, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(26, 66);
    ctx.lineTo(w - 26, 66);
    ctx.stroke();

    const rows = [
      ['真鯛 (マダイ)', '¥ 1,850 / kg', '#ffe38e'],
      ['真鯵 (マアジ)', '¥   680 / kg', '#f4f7ee'],
      ['スルメイカ', '¥   920 / kg', '#f4f7ee'],
      ['鰹 (カツオ)', '¥ 1,420 / kg', '#b9f0e4'],
      ['サバ・小魚', '¥   540 / kg', '#f4f7ee'],
    ];
    rows.forEach(([fish, price, col], idx) => {
      const y = 108 + idx * 38;
      ctx.fillStyle = col;
      ctx.font = `600 22px ${JP_SANS}`;
      ctx.fillText(fish, 32, y);
      ctx.textAlign = 'right';
      ctx.fillText(price, w - 34, y);
      ctx.textAlign = 'left';
    });

    ctx.fillStyle = '#ffd685';
    ctx.font = `500 16px ${JP_SANS}`;
    ctx.fillText('※ 午前便 5:30 〆  氷自由', 32, h - 26);
  });

  // 7. Waiting Room Faded Ferry Timetable (褪色的航班时刻表)
  textures.ferryTimetable = makeCanvasTexture(384, 512, (ctx, w, h) => {
    ctx.fillStyle = '#efe9d8';
    ctx.fillRect(0, 0, w, h);
    // Sun-faded yellowing at bottom & top
    const fade = ctx.createLinearGradient(0, 0, w, h);
    fade.addColorStop(0, 'rgba(255, 246, 218, 0.35)');
    fade.addColorStop(1, 'rgba(182, 168, 138, 0.25)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, w, h);

    // Masking tape corners
    ctx.fillStyle = 'rgba(214, 206, 174, 0.85)';
    ctx.fillRect(10, 8, 52, 16);
    ctx.fillRect(w - 62, 8, 52, 16);
    ctx.fillRect(10, h - 24, 52, 16);
    ctx.fillRect(w - 62, h - 24, 52, 16);

    // Header band (faded coastal blue)
    ctx.fillStyle = '#538294';
    ctx.fillRect(22, 34, w - 44, 56);
    ctx.fillStyle = '#f5f6f0';
    ctx.font = `700 24px ${JP_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('潮見港 定期船時刻表', w / 2, 70);

    // Table grid
    ctx.strokeStyle = '#6c848c';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 108, w - 48, 330);
    ctx.textAlign = 'left';

    const times = [
      ['1便', '07:15 発', '大島・本港行'],
      ['2便', '09:40 発', '大島行'],
      ['3便', '12:20 発', '大島・本港行'],
      ['4便', '15:05 発', '大島行'],
      ['5便', '17:30 発', '最終便 (本港)'],
    ];
    times.forEach(([num, tm, dest], idx) => {
      const y = 152 + idx * 60;
      if (idx > 0) {
        ctx.beginPath();
        ctx.moveTo(24, y - 34);
        ctx.lineTo(w - 24, y - 34);
        ctx.stroke();
      }
      ctx.fillStyle = '#3f5a66';
      ctx.font = `700 20px ${JP_SANS}`;
      ctx.fillText(num, 38, y);
      ctx.fillStyle = '#264454';
      ctx.font = `700 24px ${JP_SANS}`;
      ctx.fillText(tm, 96, y);
      ctx.fillStyle = '#5a737d';
      ctx.font = `500 18px ${JP_SANS}`;
      ctx.fillText(dest, 212, y);
    });

    ctx.fillStyle = '#a85a4a';
    ctx.font = `600 16px ${JP_SANS}`;
    ctx.fillText('※ 荒天時は欠航する場合があります', 32, h - 42);
  });

  // 8. Waiting Room Wall Clock Face
  textures.wallClock = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#f8f5ea';
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#385766';
    ctx.lineWidth = 6;
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const r0 = i % 3 === 0 ? 92 : 100;
      ctx.strokeStyle = '#2b4754';
      ctx.lineWidth = i % 3 === 0 ? 5 : 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
      ctx.stroke();

      const num = i === 0 ? 12 : i;
      ctx.fillStyle = '#2d4a58';
      ctx.font = `700 20px ${JP_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(num), cx + Math.cos(a) * 74, cy + Math.sin(a) * 74);
    }
  });

  // 9. Faded Port Notice Signboard ("潮見漁港 / 注意落水")
  textures.noticeSign = makeCanvasTexture(512, 340, (ctx, w, h) => {
    const rng = createRng(909);
    ctx.fillStyle = '#eef3ef';
    ctx.fillRect(0, 0, w, h);

    // Faded blue header bar with port name
    ctx.fillStyle = '#3f768c';
    ctx.fillRect(14, 14, w - 28, 76);
    ctx.fillStyle = '#f8fbf9';
    ctx.font = `700 38px ${JP_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('潮 見 漁 港', w / 2, 66);

    // Yellow-red warning block ("注意落水 / 落水注意")
    ctx.fillStyle = '#f2cc4d';
    ctx.fillRect(24, 106, w - 48, 128);
    ctx.strokeStyle = '#c84f3a';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 106, w - 48, 128);

    // Warning triangle icon on left
    ctx.fillStyle = '#c84f3a';
    ctx.beginPath();
    ctx.moveTo(88, 130);
    ctx.lineTo(132, 210);
    ctx.lineTo(44, 210);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff9df';
    ctx.font = `900 46px ${JP_SANS}`;
    ctx.fillText('!', 88, 200);

    // Main warning text
    ctx.fillStyle = '#c23f2c';
    ctx.font = `900 54px ${JP_SANS}`;
    ctx.fillText('注意落水', w * 0.60, 174);
    ctx.fillStyle = '#2d4550';
    ctx.font = `700 22px ${JP_SANS}`;
    ctx.fillText('落水注意 ・ 足元滑りやすし', w * 0.60, 214);

    // Footer regulation note
    ctx.fillStyle = '#4c6570';
    ctx.font = `600 18px ${JP_SANS}`;
    ctx.fillText('潮見漁業協同組合  ／  雨天時岸壁立入注意', w / 2, 286);

    // Natural salt-air rust spots around edges & screw bolts
    ctx.strokeStyle = '#536e78';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    const bolts = [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]];
    for (const [bx, by] of bolts) {
      const rg = ctx.createRadialGradient(bx, by, 2, bx, by, 34);
      rg.addColorStop(0, 'rgba(156, 78, 42, 0.72)');
      rg.addColorStop(1, 'rgba(156, 78, 42, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(bx, by, 34, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(220, 232, 232, 0.25)';
      ctx.fillRect(rng() * w, rng() * h, 8 + rng() * 24, 2 + rng() * 5);
    }
  });

  // 10. Japanese Beverage Vending Machine Backlit Display Panel
  textures.vendingDisplay = makeCanvasTexture(384, 512, (ctx, w, h) => {
    // Soft glowing warm-white lightbox interior
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#fffdf5');
    bg.addColorStop(0.55, '#eef9fb');
    bg.addColorStop(1, '#dceff2');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const canColors = [
      ['#56b870', '#3d9957'], // green tea
      ['#61c2dc', '#3899b8'], // sports drink
      ['#ef7a5c', '#cf5638'], // orange soda
      ['#f2d05c', '#d1a832'], // lemon tea
      ['#7d5a46', '#563c2d'], // canned coffee
      ['#e88ca5', '#c9627e'], // peach water
      ['#f4f7f8', '#9ec5d6'], // calpis
      ['#4684b4', '#2c5f8a'], // soda
    ];

    for (let row = 0; row < 3; row++) {
      const shelfY = 128 + row * 126;
      // Shelf rail
      ctx.fillStyle = '#c2d6dc';
      ctx.fillRect(16, shelfY, w - 32, 10);
      // Price & cold/hot button strip
      ctx.fillStyle = '#e7f2f4';
      ctx.fillRect(16, shelfY + 10, w - 32, 24);

      for (let col = 0; col < 6; col++) {
        const cx = 36 + col * 56;
        const [cTop, cBot] = canColors[(row * 3 + col) % canColors.length];
        // Miniature can/bottle silhouette
        const canH = row === 0 ? 74 : 58;
        const canY = shelfY - canH;
        const cg = ctx.createLinearGradient(cx, canY, cx + 34, canY);
        cg.addColorStop(0, cTop);
        cg.addColorStop(0.45, '#ffffff');
        cg.addColorStop(0.65, cTop);
        cg.addColorStop(1, cBot);
        ctx.fillStyle = cg;
        ctx.fillRect(cx, canY, 34, canH);
        ctx.strokeStyle = '#365866';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx, canY, 34, canH);
        // Label stripe
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(cx + 3, canY + canH * 0.35, 28, 12);

        // Cold (blue) or Hot (red) pill & price button
        ctx.fillStyle = row === 2 && col >= 4 ? '#df5d4a' : '#43a5cc';
        ctx.fillRect(cx + 2, shelfY + 13, 30, 8);
        ctx.fillStyle = '#324e5a';
        ctx.font = `700 10px ${JP_SANS}`;
        ctx.textAlign = 'center';
        ctx.fillText('¥130', cx + 17, shelfY + 31);
      }
    }

    // Bottom warm glow signage bar
    ctx.fillStyle = '#4ba1b5';
    ctx.fillRect(18, h - 68, w - 36, 48);
    ctx.fillStyle = '#fffdf4';
    ctx.font = `700 22px ${JP_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('つめたい ・ あたたかい', w / 2, h - 36);
  });

  // 11. Cockpit Radar Screen (glowing marine radar)
  textures.radarScreen = makeCanvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#072429';
    ctx.fillRect(0, 0, w, h);

    // Range rings & crosshairs
    ctx.strokeStyle = 'rgba(72, 240, 185, 0.45)';
    ctx.lineWidth = 2;
    for (const r of [34, 68, 102]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, 16);
    ctx.lineTo(cx, h - 16);
    ctx.moveTo(16, cy);
    ctx.lineTo(w - 16, cy);
    ctx.stroke();

    // Glowing green sweep wedge
    const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 104);
    grad.addColorStop(0, 'rgba(130, 255, 210, 0.72)');
    grad.addColorStop(1, 'rgba(42, 224, 164, 0.12)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 104, -1.1, -0.32);
    ctx.closePath();
    ctx.fill();

    // Harbor coastline echo blobs
    ctx.fillStyle = '#7dffcf';
    const blips = [[80, 92, 12], [65, 118, 10], [164, 78, 6], [176, 152, 5], [140, 178, 7]];
    for (const [bx, by, br] of blips) {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#b4ffe4';
    ctx.font = '700 14px monospace';
    ctx.fillText('RNG 1.5NM', 12, 22);
    ctx.fillText('HDG 084°', 12, h - 12);
  });

  // 12. Cockpit Fishfinder Sonar Display (鱼探仪)
  textures.fishfinderScreen = makeCanvasTexture(256, 192, (ctx, w, h) => {
    ctx.fillStyle = '#092640';
    ctx.fillRect(0, 0, w, h);

    // Depth grid lines
    ctx.strokeStyle = 'rgba(102, 210, 255, 0.32)';
    ctx.lineWidth = 1.5;
    for (let y = 32; y < h; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Glowing yellow-orange seabed profile
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 8) {
      const sy = 132 + Math.sin(x * 0.04) * 14 + Math.cos(x * 0.09) * 6;
      ctx.lineTo(x, sy);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    const sg = ctx.createLinearGradient(0, 118, 0, h);
    sg.addColorStop(0, '#ff8e47');
    sg.addColorStop(0.35, '#e84c3d');
    sg.addColorStop(1, '#5c2640');
    ctx.fillStyle = sg;
    ctx.fill();

    // Fish school arches (cyan/lime/yellow echoes!)
    const schools = [[72, 74], [92, 82], [116, 68], [148, 90], [166, 78], [184, 86]];
    for (const [fx, fy] of schools) {
      ctx.strokeStyle = '#7affb8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(fx, fy, 11, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.strokeStyle = '#ffe566';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(fx, fy + 2, 7, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
    }
    ctx.fillStyle = '#9beaff';
    ctx.font = '700 18px monospace';
    ctx.fillText('18.4m', 10, 24);
    ctx.fillStyle = '#ffe48a';
    ctx.font = '700 14px monospace';
    ctx.fillText('21.6°C', w - 66, 22);
  });

  // 13. Cockpit Clipped Nautical Chart & Tide Table (海图与潮汐表)
  textures.nauticalChart = makeCanvasTexture(384, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f7f3e4';
    ctx.fillRect(0, 0, w, h);

    // Left: Coastal nautical chart
    ctx.fillStyle = '#cbe9ee';
    ctx.fillRect(14, 14, 214, h - 28);
    // Landmass contour
    ctx.fillStyle = '#e7dec1';
    ctx.beginPath();
    ctx.moveTo(14, 14);
    ctx.lineTo(135, 14);
    ctx.quadraticCurveTo(108, 86, 86, 130);
    ctx.quadraticCurveTo(116, 180, 62, h - 14);
    ctx.lineTo(14, h - 14);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4e7885';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Depth contours & red pencil route
    ctx.strokeStyle = 'rgba(65, 128, 145, 0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(152, 130, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#d45842';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(96, 126);
    ctx.lineTo(165, 108);
    ctx.lineTo(208, 166);
    ctx.stroke();
    ctx.setLineDash([]);

    // Right: Tide Table (潮汐表)
    ctx.fillStyle = '#fbfaf2';
    ctx.fillRect(240, 16, 130, h - 32);
    ctx.strokeStyle = '#5f7e8a';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(240, 16, 130, h - 32);
    ctx.fillStyle = '#294c5c';
    ctx.font = `700 15px ${JP_SANS}`;
    ctx.fillText('潮汐表 (中潮)', 252, 40);
    // Sinusoidal tide graph
    ctx.strokeStyle = '#2c8fa8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= 106; x += 4) {
      const y = 104 - Math.sin((x / 106) * Math.PI * 2.2) * 32;
      if (x === 0) ctx.moveTo(252 + x, y);
      else ctx.lineTo(252 + x, y);
    }
    ctx.stroke();
    ctx.fillStyle = '#3d5c68';
    ctx.font = `600 13px ${JP_SANS}`;
    ctx.fillText('満潮 06:18', 252, 168);
    ctx.fillText('干潮 12:42', 252, 192);
    ctx.fillText('満潮 18:55', 252, 216);
  });

  // 14. Cockpit Omamori Charm & Fish Catch Polaroids
  textures.omamoriCharm = makeCanvasTexture(128, 192, (ctx, w, h) => {
    ctx.fillStyle = '#d45242';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f4d36e';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#fbf6e6';
    ctx.fillRect(36, 28, w - 72, h - 56);
    ctx.fillStyle = '#2b3e47';
    ctx.font = `700 24px ${JP_SERIF}`;
    ctx.textAlign = 'center';
    ['海', '上', '安', '全'].forEach((ch, idx) => {
      ctx.fillText(ch, w / 2, 58 + idx * 28);
    });
  });

  textures.catchPhoto = makeCanvasTexture(192, 224, (ctx, w, h) => {
    // Polaroid white border
    ctx.fillStyle = '#faf8f2';
    ctx.fillRect(0, 0, w, h);
    // Photo area: bright cyan sea + boat deck + big pink sea bream
    const sky = ctx.createLinearGradient(0, 14, 0, 164);
    sky.addColorStop(0, '#9be0ec');
    sky.addColorStop(0.55, '#59b5c4');
    sky.addColorStop(1, '#398699');
    ctx.fillStyle = sky;
    ctx.fillRect(14, 14, w - 28, 152);
    // Stylized fish silhouette held up
    ctx.fillStyle = '#eb7c6c';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, 96, 44, 24, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(w * 0.5 + 36, 88);
    ctx.lineTo(w * 0.5 + 60, 72);
    ctx.lineTo(w * 0.5 + 56, 104);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(w * 0.5 - 24, 92, 4, 0, Math.PI * 2);
    ctx.fill();
    // Caption
    ctx.fillStyle = '#48606a';
    ctx.font = `600 15px ${JP_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('真鯛 62cm!!', w / 2, 198);
  });

  // 15. Numbered Mooring Buoy texture factory
  textures.makeBuoyTexture = (numStr, accent = '#e87446') =>
    makeCanvasTexture(256, 128, (ctx, w, h) => {
      ctx.fillStyle = accent;
      ctx.fillRect(0, 0, w, h);
      // Faded white equatorial band
      ctx.fillStyle = '#f2f4ef';
      ctx.fillRect(0, 34, w, 60);
      // Algae stain at bottom
      ctx.fillStyle = 'rgba(54, 106, 94, 0.52)';
      ctx.fillRect(0, h - 24, w, 24);
      // Stenciled faded number twice around circumference
      ctx.fillStyle = 'rgba(42, 68, 80, 0.82)';
      ctx.font = `900 42px ${JP_SANS}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(numStr, w * 0.25, h * 0.52);
      ctx.fillText(numStr, w * 0.75, h * 0.52);
    });

  // 16. Weathered Wood Planks (overturned skiff & waiting room benches)
  textures.woodPlank = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      const rng = createRng(606);
      ctx.fillStyle = '#b98d62';
      ctx.fillRect(0, 0, w, h);
      const planks = 6;
      const ph = h / planks;
      for (let i = 0; i < planks; i++) {
        const y = i * ph;
        const delta = (rng() - 0.5) * 20;
        ctx.fillStyle = delta > 0 ? `rgba(255,244,220,${delta / 180})` : `rgba(74,48,28,${-delta / 160})`;
        ctx.fillRect(0, y, w, ph);
        ctx.strokeStyle = 'rgba(70, 48, 30, 0.42)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
        // Subtle grain lines
        ctx.strokeStyle = 'rgba(92, 62, 38, 0.18)';
        ctx.lineWidth = 1;
        for (let g = 0; g < 5; g++) {
          ctx.beginPath();
          ctx.moveTo(0, y + 6 + g * 7);
          ctx.bezierCurveTo(w * 0.3, y + 4 + g * 7, w * 0.7, y + 9 + g * 7, w, y + 6 + g * 7);
          ctx.stroke();
        }
      }
    },
    { repeat: [2, 2] }
  );

  // 17. Pebbled seabed gravel texture
  textures.seabedGravel = makeCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const rng = createRng(707);
      ctx.fillStyle = '#4e7c82';
      ctx.fillRect(0, 0, w, h);
      // Soft sandy patches
      for (let i = 0; i < 28; i++) {
        const x = rng() * w;
        const y = rng() * h;
        const r = 24 + rng() * 64;
        const g = ctx.createRadialGradient(x, y, 4, x, y, r);
        g.addColorStop(0, rng() > 0.5 ? 'rgba(130, 174, 170, 0.34)' : 'rgba(42, 86, 98, 0.34)');
        g.addColorStop(1, 'rgba(78, 124, 130, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Crisp anime pebbles
      const pebbleCols = ['#7fa3a4', '#63888e', '#99b8b4', '#4a6f78', '#b0c5be'];
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = pebbleCols[Math.floor(rng() * pebbleCols.length)];
        ctx.beginPath();
        ctx.ellipse(rng() * w, rng() * h, 2 + rng() * 8, 1.5 + rng() * 5, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { repeat: [3, 3] }
  );

  // 18. Japanese Kawara Roof Tiles
  textures.kawaraTiles = makeCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#4e697a';
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const cols = 8;
      const rw = w / cols;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = c * rw;
          const y = r * rh;
          const g = ctx.createLinearGradient(x, y, x + rw, y + rh);
          g.addColorStop(0, '#6a8799');
          g.addColorStop(0.5, '#4b6677');
          g.addColorStop(1, '#364d5c');
          ctx.fillStyle = g;
          ctx.fillRect(x, y, rw, rh);
          ctx.strokeStyle = 'rgba(28, 46, 58, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x, y, rw, rh);
        }
      }
    },
    { repeat: [2, 2] }
  );

  // 19. Coarse braided fishing rope texture (orange-red dry top transitioning to darker wet lower!)
  textures.mooringRope = makeCanvasTexture(
    128,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#d9693d';
      ctx.fillRect(0, 0, w, h);
      // Diagonal rope braid strands
      ctx.strokeStyle = 'rgba(116, 48, 22, 0.45)';
      ctx.lineWidth = 4;
      for (let y = -w; y < h + w; y += 14) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + w * 0.55);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255, 198, 152, 0.25)';
      ctx.lineWidth = 2;
      for (let y = -w + 4; y < h + w; y += 14) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y + w * 0.55);
        ctx.stroke();
      }
    },
    { repeat: [1, 6] }
  );

  // 20. Semi-transparent hanging fishing net texture
  textures.fishingNet = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(72, 128, 124, 0.85)';
    ctx.lineWidth = 3;
    const step = 18;
    for (let i = -h; i < w + h; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(i + h, 0);
      ctx.lineTo(i, h);
      ctx.stroke();
    }
    // Rope border top/bottom
    ctx.fillStyle = '#8b6f52';
    ctx.fillRect(0, 0, w, 8);
    ctx.fillRect(0, h - 8, w, 8);
  });

  // 21. Co-op Warehouse Exterior Signboard
  textures.coopSign = makeCanvasTexture(512, 96, (ctx, w, h) => {
    ctx.fillStyle = '#4c7c8e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e8f3f4';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#f6faf9';
    ctx.font = `700 40px ${JP_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('潮見漁業協同組合 荷捌所', w / 2, h / 2 + 2);
  });

  // 22. Waiting Room Exterior Signboard
  textures.waitingSign = makeCanvasTexture(384, 80, (ctx, w, h) => {
    ctx.fillStyle = '#52939c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f4f9f7';
    ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#fafdf9';
    ctx.font = `700 32px ${JP_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('潮見港 乗船待合所', w / 2, h / 2 + 2);
  });

  return textures;
}
