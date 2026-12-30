import * as THREE from 'three';
import { PAL } from '../voxel/palette.js';

// Unified rounded anime graphic design system for all park signs, boards, countdowns, and icons.
// White card base, rounded edges, sky-blue or lemon-yellow header strip, bold numbers & vector icons.

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function createSignTexture({
  code = 'S1',
  title = '晴空滑道',
  subtitle = 'SKY SLIDE',
  accent = '#22b8cf',
  icon = 'wave',
  width = 512,
  height = 256,
}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // Outer clean transparent/white border
  ctx.clearRect(0, 0, width, height);

  // Main rounded white card
  drawRoundedRect(ctx, 10, 10, width - 20, height - 20, 28);
  ctx.fillStyle = '#fafbfd';
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = accent;
  ctx.stroke();

  // Left color badge pill
  drawRoundedRect(ctx, 26, 26, height - 52, height - 52, 22);
  ctx.fillStyle = accent;
  ctx.fill();

  // Code badge text
  ctx.fillStyle = accent === '#facc15' || accent === '#fde047' ? '#0f3954' : '#ffffff';
  ctx.font = `900 ${Math.round(height * 0.24)}px "Noto Sans CJK SC", "WenQuanYi Zen Hei", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 26 + (height - 52) * 0.5, height * 0.43);

  // Minimal geometric icon under code
  ctx.strokeStyle = ctx.fillStyle;
  ctx.lineWidth = 6;
  ctx.beginPath();
  const ix = 26 + (height - 52) * 0.5;
  const iy = height * 0.68;
  if (icon === 'wave') {
    ctx.moveTo(ix - 30, iy);
    ctx.quadraticCurveTo(ix - 15, iy - 14, ix, iy);
    ctx.quadraticCurveTo(ix + 15, iy + 14, ix + 30, iy);
  } else if (icon === 'ring') {
    ctx.arc(ix, iy - 2, 16, 0, Math.PI * 2);
  } else {
    ctx.moveTo(ix - 24, iy + 10);
    ctx.lineTo(ix, iy - 14);
    ctx.lineTo(ix + 24, iy + 10);
  }
  ctx.stroke();

  // Title & Subtitle
  const textX = height + 10;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0c3556';
  ctx.font = `900 ${Math.round(height * 0.22)}px "Noto Sans CJK SC", "WenQuanYi Zen Hei", system-ui, sans-serif`;
  ctx.fillText(title, textX, height * 0.40);

  ctx.fillStyle = '#0284c7';
  ctx.font = `700 ${Math.round(height * 0.125)}px system-ui, sans-serif`;
  ctx.fillText(subtitle, textX, height * 0.67);

  // Bottom decorative cyan dots
  for (let d = 0; d < 4; d++) {
    ctx.beginPath();
    ctx.arc(width - 42 - d * 20, height - 38, 6, 0, Math.PI * 2);
    ctx.fillStyle = d === 0 ? '#facc15' : '#38bdf8';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createParkMapTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');

  // Card background
  drawRoundedRect(ctx, 12, 12, 1000, 744, 36);
  ctx.fillStyle = '#f8fcff';
  ctx.fill();
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#22b8cf';
  ctx.stroke();

  // Top Header Bar
  drawRoundedRect(ctx, 36, 30, 952, 84, 22);
  ctx.fillStyle = '#0ea5e9';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px "Noto Sans CJK SC", "WenQuanYi Zen Hei", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('晴空水上乐园 · 全园导览图 PARK MAP', 512, 72);

  // Stylized color-coded park zone blocks (Back, Mid, Front)
  const zones = [
    { x: 64, y: 140, w: 270, h: 170, c: '#c4b5fd', label: 'A1 极限滑道区' },
    { x: 356, y: 134, w: 312, h: 176, c: '#38bdf8', label: 'S1 晴空塔 & 滑道山' },
    { x: 690, y: 140, w: 270, h: 170, c: '#6ee7b7', label: 'F1 家庭滑道 & 过山车' },

    { x: 64, y: 334, w: 230, h: 185, c: '#34d399', label: 'B1 活动池 & 温泉' },
    { x: 316, y: 334, w: 392, h: 185, c: '#22b8cf', label: 'W1 超级造浪池 & 沙滩' },
    { x: 730, y: 334, w: 230, h: 185, c: '#fb923c', label: 'C1 冲浪模拟器' },

    { x: 64, y: 544, w: 260, h: 170, c: '#f9a8d4', label: 'K1 儿童戏水城堡' },
    { x: 346, y: 544, w: 332, h: 170, c: '#fde047', label: 'E1 入口广场 & 喷泉' },
    { x: 700, y: 544, w: 260, h: 170, c: '#fca5a5', label: 'D1 餐饮街 & 露台' },
  ];

  // Lazy River ring indicator behind mid zones
  drawRoundedRect(ctx, 48, 318, 928, 218, 44);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#67e8f9';
  ctx.stroke();

  for (const z of zones) {
    drawRoundedRect(ctx, z.x, z.y, z.w, z.h, 20);
    ctx.fillStyle = z.c;
    ctx.fill();
    ctx.fillStyle = '#0c3556';
    ctx.font = '800 24px "Noto Sans CJK SC", "WenQuanYi Zen Hei", system-ui, sans-serif';
    ctx.fillText(z.label, z.x + z.w * 0.5, z.y + z.h * 0.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Create a physical voxel-mounted signboard mesh (white voxel backing + front crisp Graphic Sign!)
export function createSignboardMesh(vs, x, y, z, width, height, options, rotY = 0) {
  // Stamp voxel posts & backing frame into VoxelSpace if aligned (or return independent group)
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotY;

  // Voxel stepped frame built directly out of 0.25m boxes
  const frameGeo = new THREE.BoxGeometry(width + 0.5, height + 0.5, 0.25);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xfafbfd, roughness: 0.4 });
  const frame = new THREE.Mesh(frameGeo, frameMat);
  frame.castShadow = true;
  frame.receiveShadow = true;
  group.add(frame);

  // Two clean posts down to y=0 local
  const postGeo = new THREE.BoxGeometry(0.25, y > 0 ? 2.5 : 2.5, 0.25);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 });
  const pL = new THREE.Mesh(postGeo, postMat);
  pL.position.set(-width * 0.35, -height * 0.5 - 1.1, 0);
  const pR = new THREE.Mesh(postGeo, postMat);
  pR.position.set(width * 0.35, -height * 0.5 - 1.1, 0);
  group.add(pL, pR);

  const tex = createSignTexture(options);
  const faceGeo = new THREE.PlaneGeometry(width, height);
  const faceMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
  const frontFace = new THREE.Mesh(faceGeo, faceMat);
  frontFace.position.z = 0.14;
  group.add(frontFace);

  const backFace = new THREE.Mesh(faceGeo, faceMat);
  backFace.position.z = -0.14;
  backFace.rotation.y = Math.PI;
  group.add(backFace);

  return group;
}

// Dynamic Wave Machine Countdown Display + Lamps
export function createWaveCountdownDisplay() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  let lastText = '';
  const update = (countdownSec, waveOn) => {
    const label = waveOn ? 'WAVE!' : `T-${String(Math.max(0, countdownSec)).padStart(2, '0')}s`;
    const key = `${label}_${waveOn ? 1 : 0}`;
    if (key === lastText) return;
    lastText = key;

    ctx.fillStyle = '#0c2d48';
    ctx.fillRect(0, 0, 512, 256);
    drawRoundedRect(ctx, 14, 14, 484, 228, 22);
    ctx.lineWidth = 8;
    ctx.strokeStyle = waveOn ? '#facc15' : '#38bdf8';
    ctx.stroke();

    ctx.fillStyle = waveOn ? '#fde047' : '#7dd3fc';
    ctx.font = '800 34px "Noto Sans CJK SC", "WenQuanYi Zen Hei", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(waveOn ? '造浪启动 · SURGE ACTIVE' : '下次造浪倒计时 · NEXT WAVE', 256, 72);

    ctx.fillStyle = waveOn ? '#ffffff' : '#fde047';
    ctx.font = '900 96px system-ui, monospace';
    ctx.fillText(label, 256, 166);
    tex.needsUpdate = true;
  };

  update(10, false);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(11.0, 5.5),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  return { mesh, update };
}

// Also export helper to stamp a 0.25m voxel circular Skyline Emblem directly into a VoxelSpace!
export function stampSkylineRingEmblem(vs, cx, cy, cz, radius = 3.5, axis = 'z') {
  const s = vs.voxelSize;
  const steps = Math.ceil(radius / s);
  for (let a = -steps; a <= steps; a++) {
    for (let b = -steps; b <= steps; b++) {
      const u = a * s;
      const v = b * s;
      const d = Math.sqrt(u * u + v * v);
      let pal = 0;
      if (d <= radius && d >= radius * 0.65) {
        pal = v > 0 ? PAL.SKY_BRIGHT : PAL.YELLOW_LEMON;
      } else if (d < radius * 0.65 && d >= radius * 0.45 && Math.abs(v) < 0.75) {
        pal = PAL.WHITE_WARM;
      }
      if (pal > 0) {
        if (axis === 'z') {
          vs.setWorld(cx + u, cy + v, cz, pal);
          vs.setWorld(cx + u, cy + v, cz + s, pal);
        } else {
          vs.setWorld(cx, cy + v, cz + u, pal);
        }
      }
    }
  }
}
