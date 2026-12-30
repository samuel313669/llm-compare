/* ============================================================
   40-three3d.js · Three.js 3D 精装实时渲染引擎
   坐标映射：平面 (x, y) → Three.js (x, 高度, z = y)
   墙体局部坐标：+x 沿 A→B，+z 为墙体左侧法线（与 2D 一致）
   ============================================================ */

const canvas3d = document.getElementById('canvas3d');
const wrap3d = document.getElementById('wrap3d');
const pane3d = document.getElementById('pane3d');

let threeReady = false;
let renderer = null;
let scene = null;
let camera = null;
let orbit = null;
let interiorGroup = null;
let hemiLight = null;
let ambientLight = null;
let sunLight = null;
let resizeObs3D = null;

let doorPickMeshes = [];
const doorPivots = new Map();
let wallGroups = [];
let lampFixtures = [];
let ceilingFixtures = [];
let floorMeshes = [];
let furnitureGroupCount = 0;

let ownedMaterials = new Set();
let ownedTextures = new Set();

let planCenter = { x: 0, z: 0 };
let planRadius = 5;
let planBounds = { minX: -3, maxX: 3, minZ: -3, maxZ: 3 };

let buildCount = 0;
let lastBuildMs = 0;
let frameCount = 0;
let rebuildScheduled = false;
let rebuildDirty = true;
let needsRender = true;
let lastFrameTime = performance.now();
let doorAnimating = false;

const raycaster3D = new THREE.Raycaster();
const ndc3D = new THREE.Vector2();
const tmpVec3 = new THREE.Vector3();
let pointerDown3D = null;
let lastHoverRay = 0;

const OPEN_DOOR_ANGLE = 1.32; // ≈ 76°

/* 第一人称漫游参数 */
const FPS_EYE = 1.62;          // 视线高度（米）
const FPS_RADIUS = 0.24;       // 人体碰撞半径（米）
const FPS_WALK_SPEED = 2.6;    // 行走速度（米/秒）
const FPS_RUN_MULT = 1.55;     // Shift 加速倍率
const FPS_LOOK_SENS = 0.0042;  // 水平拖拽环视灵敏度（弧度/像素）
const FPS_PITCH_SENS = 0.0034; // 垂直拖拽环视灵敏度
const FPS_ORBIT_FOV = 42;
const FPS_WALK_FOV = 66;

const fps = {
  initialized: false,
  dragging: false,
  lastX: 0,
  lastY: 0,
  pos: new THREE.Vector3(0.95, FPS_EYE, 5.25),
  yaw: -0.52,
  pitch: -0.05,
  bobPhase: 0,
  bob: 0,
};
const orbitSaved = {
  pos: new THREE.Vector3(),
  target: new THREE.Vector3(),
  valid: false,
};
let ceilingMeshCount = 0;

/* ============================================================
   共享材质与调色板
   ============================================================ */
let MATS3D = null;
function makeStd(color, roughness = 0.8, metalness = 0, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.3, ...extra });
  m.userData.shared = true;
  return m;
}
function getMats() {
  if (MATS3D) return MATS3D;
  MATS3D = {
    woodLight: makeStd(0xc99967, 0.72),
    woodMid: makeStd(0xa6784d, 0.78),
    woodDark: makeStd(0x75512f, 0.82),
    frameOak: makeStd(0x9e7248, 0.7),
    doorOak: makeStd(0xc89c6c, 0.62),
    doorPanel: makeStd(0xb78b5d, 0.68),
    fabricCream: makeStd(0xe9e0d0, 0.95),
    fabricWhite: makeStd(0xf3eee5, 0.96),
    fabricGrey: makeStd(0xc8c1b3, 0.94),
    fabricSage: makeStd(0x98a691, 0.95),
    fabricTerracotta: makeStd(0xcc8460, 0.94),
    fabricMustard: makeStd(0xd3a24a, 0.92),
    ceramicWhite: makeStd(0xf4f1ea, 0.24, 0.0, { envMapIntensity: 0.85 }),
    ceramicGloss: makeStd(0xf8f6f0, 0.16, 0.02, { envMapIntensity: 0.9 }),
    black: makeStd(0x1c1f25, 0.5, 0.25),
    screen: makeStd(0x0d1620, 0.3, 0.1, { emissive: 0x2f628c, emissiveIntensity: 0.75 }),
    keyboard: makeStd(0x4f5660, 0.62, 0.15),
    keys: makeStd(0xcdd3da, 0.55, 0.05),
    metalDark: makeStd(0x30343a, 0.42, 0.72, { envMapIntensity: 0.8 }),
    brass: makeStd(0xc9a25e, 0.3, 0.88, { envMapIntensity: 1.1 }),
    chrome: makeStd(0xd2d8de, 0.16, 0.94, { envMapIntensity: 1.15 }),
    greenDark: makeStd(0x4c7848, 0.86),
    greenMid: makeStd(0x67915b, 0.86),
    greenLight: makeStd(0x84a974, 0.86),
    potTerracotta: makeStd(0xc47a54, 0.88),
    soil: makeStd(0x3a2d22, 0.98),
    plinth: makeStd(0x353c48, 0.92, 0.02, { envMapIntensity: 0.2 }),
    tubInner: makeStd(0xe6f0f2, 0.28, 0.02, { envMapIntensity: 0.8 }),
    water: makeStd(0xa9d9e2, 0.08, 0.15, { envMapIntensity: 1.1, transparent: true, opacity: 0.88 }),
  };
  return MATS3D;
}

function trackMat(mat) {
  ownedMaterials.add(mat);
  if (mat.userData.baseOpacity === undefined) mat.userData.baseOpacity = mat.opacity ?? 1;
  if (mat.userData.baseTransparent === undefined) mat.userData.baseTransparent = !!mat.transparent;
  if (mat.userData.baseDepthWrite === undefined) mat.userData.baseDepthWrite = mat.depthWrite;
  return mat;
}
function trackTex(tex) {
  ownedTextures.add(tex);
  return tex;
}

/* ============================================================
   程序化 Canvas 贴图（地板 / 墙面 / 天空渐变）
   ============================================================ */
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

const FLOOR_CANVAS_CACHE = {};
const WALL_CANVAS_CACHE = {};
const SKY_TEX_CACHE = {};

function canvas2dCtx(w, h) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')];
}

function getOakCanvas() {
  if (FLOOR_CANVAS_CACHE.oak) return FLOOR_CANVAS_CACHE.oak;
  const [cv, c] = canvas2dCtx(512, 512);
  const rnd = mulberry32(1107);
  const rows = 10;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const shift = (r * 37) % 100 / 100;
    const baseL = 196 + Math.floor(rnd() * 14) - 7;
    const base = `rgb(${baseL + 24}, ${baseL - 16}, ${baseL - 68})`;
    c.fillStyle = base;
    c.fillRect(0, r * rh, 512, rh + 1);
    // 木纹：沿板长方向（画布 x 轴）
    for (let g = 0; g < 16; g++) {
      const y0 = r * rh + 4 + rnd() * (rh - 8);
      const amp = 0.6 + rnd() * 2.0;
      const freq = 0.008 + rnd() * 0.014;
      const phase = rnd() * Math.PI * 2;
      c.strokeStyle = rnd() > 0.45 ? `rgba(110, 74, 40, ${0.05 + rnd() * 0.11})` : `rgba(255, 236, 204, ${0.05 + rnd() * 0.08})`;
      c.lineWidth = 0.6 + rnd() * 1.2;
      c.beginPath();
      for (let x = -4; x <= 516; x += 8) {
        const y = y0 + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3 + phase) * amp * 0.3;
        if (x === -4) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    // 板缝
    c.strokeStyle = 'rgba(78, 50, 26, 0.36)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(0, r * rh + 0.8);
    c.lineTo(512, r * rh + 0.8);
    c.stroke();
    // 端缝（交错）
    const seams = 2;
    for (let s = 0; s < seams; s++) {
      const x = (((s + shift) / seams) * 512 + r * 53) % 512;
      c.strokeStyle = 'rgba(72, 46, 24, 0.4)';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x, r * rh + 1);
      c.lineTo(x, (r + 1) * rh - 1);
      c.stroke();
      c.fillStyle = 'rgba(255, 240, 214, 0.10)';
      c.fillRect(x + 1.5, r * rh + 2, 1.4, rh - 4);
    }
    // 木节
    if (rnd() > 0.5) {
      const kx = 40 + rnd() * 432;
      const ky = r * rh + rh * (0.3 + rnd() * 0.4);
      const rad = 3 + rnd() * 4.5;
      for (let k = 0; k < 3; k++) {
        c.strokeStyle = `rgba(104, 68, 36, ${0.2 - k * 0.05})`;
        c.lineWidth = 1.1;
        c.beginPath();
        c.ellipse(kx, ky, rad + k * 2.4, (rad + k * 2.4) * 0.52, 0.2, 0, Math.PI * 2);
        c.stroke();
      }
    }
  }
  FLOOR_CANVAS_CACHE.oak = cv;
  return cv;
}

function getMarbleCanvas() {
  if (FLOOR_CANVAS_CACHE.marble) return FLOOR_CANVAS_CACHE.marble;
  const [cv, c] = canvas2dCtx(512, 512);
  const rnd = mulberry32(8802);
  const g = c.createLinearGradient(0, 0, 512, 512);
  g.addColorStop(0, '#f4f3f0');
  g.addColorStop(0.5, '#e9ebec');
  g.addColorStop(1, '#f5f4f1');
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  // 大块云雾
  for (let i = 0; i < 12; i++) {
    const x = rnd() * 512, y = rnd() * 512, r = 60 + rnd() * 120;
    const rg = c.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, `rgba(176, 184, 192, ${0.05 + rnd() * 0.07})`);
    rg.addColorStop(1, 'rgba(176, 184, 192, 0)');
    c.fillStyle = rg;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // 大理石脉络
  for (let v = 0; v < 9; v++) {
    let x = -40 + rnd() * 360;
    let y = rnd() * 560 - 20;
    const steps = 7 + Math.floor(rnd() * 5);
    const angle = 0.55 + rnd() * 0.55;
    c.beginPath();
    c.moveTo(x, y);
    const pts = [[x, y]];
    for (let s = 0; s < steps; s++) {
      const len = 40 + rnd() * 70;
      x += Math.cos(angle) * len + (rnd() - 0.5) * 45;
      y += Math.sin(angle) * len + (rnd() - 0.5) * 45;
      const cx = (pts[pts.length - 1][0] + x) / 2 + (rnd() - 0.5) * 50;
      const cy = (pts[pts.length - 1][1] + y) / 2 + (rnd() - 0.5) * 50;
      c.quadraticCurveTo(cx, cy, x, y);
      pts.push([x, y]);
    }
    const lw = 0.8 + rnd() * 2.6;
    c.strokeStyle = `rgba(128, 138, 148, ${0.14 + rnd() * 0.2})`;
    c.lineWidth = lw;
    c.lineCap = 'round';
    c.stroke();
    c.strokeStyle = `rgba(255, 255, 255, ${0.35 + rnd() * 0.3})`;
    c.lineWidth = lw * 0.45;
    c.stroke();
    if (rnd() > 0.4) {
      c.strokeStyle = `rgba(189, 166, 130, ${0.08 + rnd() * 0.1})`;
      c.lineWidth = 0.8 + rnd() * 1.2;
      c.beginPath();
      const [px, py] = pts[Math.floor(rnd() * pts.length)];
      c.moveTo(px, py);
      c.quadraticCurveTo(px + 30 + rnd() * 30, py + (rnd() - 0.5) * 50, px + 50 + rnd() * 50, py + (rnd() - 0.5) * 70);
      c.stroke();
    }
  }
  // 细微颗粒
  for (let i = 0; i < 1600; i++) {
    c.fillStyle = rnd() > 0.5 ? 'rgba(120,130,140,0.05)' : 'rgba(255,255,255,0.08)';
    c.fillRect(rnd() * 512, rnd() * 512, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  FLOOR_CANVAS_CACHE.marble = cv;
  return cv;
}

function getHerringboneCanvas() {
  if (FLOOR_CANVAS_CACHE.herringbone) return FLOOR_CANVAS_CACHE.herringbone;
  const [cv, c] = canvas2dCtx(512, 512);
  const rnd = mulberry32(4219);
  const cols = 4;
  const colW = 512 / cols;
  c.fillStyle = '#9c6438';
  c.fillRect(0, 0, 512, 512);
  for (let col = 0; col < cols; col++) {
    c.save();
    c.beginPath();
    c.rect(col * colW, 0, colW, 512);
    c.clip();
    c.translate(col * colW + colW / 2, 256);
    c.rotate((col % 2 === 0 ? 1 : -1) * Math.PI / 4);
    const plankH = 26;
    const plankW = 820;
    for (let row = -44; row <= 44; row++) {
      const y = row * plankH;
      const l = 150 + Math.floor(rnd() * 26) - 13;
      c.fillStyle = `rgb(${l + 32}, ${l - 14}, ${l - 66})`;
      c.fillRect(-plankW / 2, y, plankW, plankH + 0.5);
      // 木纹
      for (let g = 0; g < 4; g++) {
        const gy = y + 4 + rnd() * (plankH - 8);
        c.strokeStyle = rnd() > 0.5 ? `rgba(92, 56, 26, ${0.08 + rnd() * 0.11})` : `rgba(255, 226, 184, ${0.05 + rnd() * 0.07})`;
        c.lineWidth = 0.7 + rnd() * 1.0;
        c.beginPath();
        c.moveTo(-plankW / 2, gy);
        c.bezierCurveTo(-plankW / 5, gy + (rnd() - 0.5) * 5, plankW / 5, gy + (rnd() - 0.5) * 5, plankW / 2, gy);
        c.stroke();
      }
      c.strokeStyle = 'rgba(58, 34, 16, 0.4)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(-plankW / 2, y + 0.6);
      c.lineTo(plankW / 2, y + 0.6);
      c.stroke();
    }
    c.restore();
    // 人字拼中缝
    c.strokeStyle = 'rgba(56, 34, 18, 0.38)';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(col * colW, 0);
    c.lineTo(col * colW, 512);
    c.stroke();
    c.strokeStyle = 'rgba(255, 232, 202, 0.08)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(col * colW + 1.6, 0);
    c.lineTo(col * colW + 1.6, 512);
    c.stroke();
  }
  FLOOR_CANVAS_CACHE.herringbone = cv;
  return cv;
}

function getWallCanvas(key) {
  if (WALL_CANVAS_CACHE[key]) return WALL_CANVAS_CACHE[key];
  const [cv, c] = canvas2dCtx(256, 256);
  const rnd = mulberry32(key === 'cream' ? 301 : key === 'microcement' ? 517 : 733);
  if (key === 'cream') {
    c.fillStyle = '#f2ebdb';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 50 + rnd() * 70;
      const rg = c.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, `rgba(255, 252, 244, ${0.18 + rnd() * 0.12})`);
      rg.addColorStop(1, 'rgba(255, 252, 244, 0)');
      c.fillStyle = rg;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 2400; i++) {
      c.fillStyle = rnd() > 0.5 ? 'rgba(196, 180, 152, 0.09)' : 'rgba(255, 255, 255, 0.12)';
      c.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 1.4, 1 + rnd() * 1.4);
    }
  } else if (key === 'microcement') {
    c.fillStyle = '#b7b1a6';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 26; i++) {
      const x = rnd() * 256, y = rnd() * 256, rx = 24 + rnd() * 70, ry = 16 + rnd() * 48;
      const light = rnd() > 0.45;
      const rg = c.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
      rg.addColorStop(0, light ? `rgba(214, 208, 197, ${0.10 + rnd() * 0.13})` : `rgba(128, 122, 112, ${0.08 + rnd() * 0.12})`);
      rg.addColorStop(1, 'rgba(160, 154, 144, 0)');
      c.save();
      c.translate(x, y);
      c.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      c.fillStyle = rg;
      c.fillRect(-Math.max(rx, ry), -Math.max(rx, ry), Math.max(rx, ry) * 2, Math.max(rx, ry) * 2);
      c.restore();
    }
    // 批刀弧痕
    for (let i = 0; i < 22; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 30 + rnd() * 80;
      const a0 = rnd() * Math.PI * 2;
      c.strokeStyle = rnd() > 0.5 ? `rgba(226, 220, 210, ${0.10 + rnd() * 0.1})` : `rgba(120, 114, 104, ${0.08 + rnd() * 0.1})`;
      c.lineWidth = 1 + rnd() * 2.5;
      c.beginPath();
      c.arc(x, y, r, a0, a0 + 0.5 + rnd() * 0.9);
      c.stroke();
    }
    for (let i = 0; i < 2600; i++) {
      c.fillStyle = rnd() > 0.5 ? 'rgba(92, 88, 80, 0.07)' : 'rgba(235, 230, 220, 0.08)';
      c.fillRect(rnd() * 256, rnd() * 256, 1 + rnd(), 1 + rnd());
    }
  } else {
    // sage 莫兰迪灰绿
    c.fillStyle = '#9dac98';
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 10; i++) {
      const x = rnd() * 256, y = rnd() * 256, r = 40 + rnd() * 70;
      const rg = c.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, rnd() > 0.5 ? `rgba(190, 202, 184, ${0.12 + rnd() * 0.1})` : `rgba(118, 134, 114, ${0.1 + rnd() * 0.1})`);
      rg.addColorStop(1, 'rgba(150, 164, 146, 0)');
      c.fillStyle = rg;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < 2400; i++) {
      c.fillStyle = rnd() > 0.5 ? 'rgba(70, 86, 68, 0.07)' : 'rgba(226, 234, 220, 0.1)';
      c.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 1.4, 1 + rnd() * 1.4);
    }
  }
  WALL_CANVAS_CACHE[key] = cv;
  return cv;
}

function getSkyTexture(night) {
  const key = night ? 'night' : 'day';
  if (SKY_TEX_CACHE[key]) return SKY_TEX_CACHE[key];
  const [cv, c] = canvas2dCtx(64, 512);
  const g = c.createLinearGradient(0, 0, 0, 512);
  if (!night) {
    g.addColorStop(0, '#b5d1ed');
    g.addColorStop(0.48, '#d7e7f5');
    g.addColorStop(0.78, '#eef2f2');
    g.addColorStop(1, '#f4efe6');
  } else {
    g.addColorStop(0, '#050b1b');
    g.addColorStop(0.45, '#0c1a38');
    g.addColorStop(0.8, '#172a4b');
    g.addColorStop(1, '#233658');
  }
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  SKY_TEX_CACHE[key] = tex;
  return tex;
}

/* ============================================================
   地板与墙面材质
   ============================================================ */
const FLOOR_META = {
  oak: { canvas: getOakCanvas, tile: 1.6, roughness: 0.62, metalness: 0.02 },
  marble: { canvas: getMarbleCanvas, tile: 2.4, roughness: 0.22, metalness: 0.04 },
  herringbone: { canvas: getHerringboneCanvas, tile: 1.6, roughness: 0.58, metalness: 0.02 },
};

function createFloorMaterial(key) {
  const meta = FLOOR_META[key] || FLOOR_META.oak;
  const tex = trackTex(new THREE.CanvasTexture(meta.canvas()));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1 / meta.tile, 1 / meta.tile);
  tex.anisotropy = Math.min(8, renderer ? renderer.capabilities.getMaxAnisotropy() : 4);
  const mat = trackMat(new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xffffff,
    roughness: meta.roughness,
    metalness: meta.metalness,
    envMapIntensity: key === 'marble' ? 0.75 : 0.24,
  }));
  mat.userData.floorKey = key;
  mat.userData.texture = tex;
  return mat;
}

function createWallSurfaceMaterial(key, repeatX, repeatY) {
  const tex = trackTex(new THREE.CanvasTexture(getWallCanvas(key)));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(1, repeatX), Math.max(1, repeatY));
  tex.anisotropy = Math.min(4, renderer ? renderer.capabilities.getMaxAnisotropy() : 2);
  const mat = trackMat(new THREE.MeshStandardMaterial({
    map: tex,
    color: 0xffffff,
    roughness: key === 'cream' ? 0.88 : key === 'microcement' ? 0.8 : 0.9,
    metalness: 0,
    envMapIntensity: 0.12,
  }));
  mat.userData.wallKey = key;
  mat.userData.texture = tex;
  return mat;
}

/* ============================================================
   几何构造小工具
   ============================================================ */
function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, opts = {}) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  mesh.castShadow = opts.castShadow !== false;
  mesh.receiveShadow = opts.receiveShadow !== false;
  if (opts.renderOrder !== undefined) mesh.renderOrder = opts.renderOrder;
  parent.add(mesh);
  return mesh;
}
function boxGeo(w, h, d, opts = {}) {
  if (opts.round) {
    const radius = Math.min(opts.radius ?? 0.04, Math.min(w, h, d) * 0.46);
    return new RoundedBoxGeometry(w, h, d, opts.seg ?? 3, radius);
  }
  return new THREE.BoxGeometry(w, h, d);
}
function fBox(parent, w, h, d, mat, x, y, z, opts = {}) {
  return addMesh(parent, boxGeo(w, h, d, opts), mat, x, y, z, opts);
}
function fCyl(parent, rt, rb, h, mat, x, y, z, opts = {}) {
  const geo = new THREE.CylinderGeometry(rt, rb, h, opts.seg ?? 20, 1, opts.open ?? false);
  return addMesh(parent, geo, mat, x, y, z, opts);
}
function fSphere(parent, r, mat, x, y, z, opts = {}) {
  const geo = new THREE.SphereGeometry(r, opts.seg ?? 18, opts.segH ?? 12);
  return addMesh(parent, geo, mat, x, y, z, opts);
}

/* ============================================================
   程序化北欧风 3D 家具
   ============================================================ */
function buildDoubleBed() {
  const g = new THREE.Group();
  const m = getMats();
  fBox(g, 1.8, 0.2, 2.0, m.woodMid, 0, 0.21, 0, { round: true, seg: 2, radius: 0.03 });
  for (const [x, z] of [[-0.8, -0.88], [0.8, -0.88], [-0.8, 0.88], [0.8, 0.88]]) {
    fCyl(g, 0.036, 0.028, 0.13, m.woodDark, x, 0.065, z, { seg: 10 });
  }
  fBox(g, 1.88, 0.95, 0.12, m.fabricGrey, 0, 0.62, 0.94, { round: true, seg: 4, radius: 0.055 });
  // 床头软包竖向分缝
  for (const x of [-0.47, 0, 0.47]) {
    fBox(g, 0.02, 0.78, 0.02, m.fabricCream, x, 0.64, 0.875, { round: false, castShadow: false });
  }
  fBox(g, 1.7, 0.2, 1.9, m.fabricWhite, 0, 0.43, -0.02, { round: true, seg: 3, radius: 0.06 });
  fBox(g, 1.72, 0.14, 1.3, m.fabricCream, 0, 0.555, -0.3, { round: true, seg: 3, radius: 0.055 });
  fBox(g, 1.74, 0.08, 0.44, m.fabricSage, 0, 0.625, -0.7, { round: true, seg: 2, radius: 0.032 });
  const p1 = fBox(g, 0.66, 0.15, 0.4, m.fabricWhite, -0.43, 0.59, 0.66, { round: true, seg: 3, radius: 0.07 });
  p1.rotation.x = -0.14;
  const p2 = fBox(g, 0.66, 0.15, 0.4, m.fabricWhite, 0.43, 0.59, 0.66, { round: true, seg: 3, radius: 0.07 });
  p2.rotation.x = -0.14;
  const th = fBox(g, 0.38, 0.14, 0.34, m.fabricTerracotta, 0.02, 0.69, 0.52, { round: true, seg: 3, radius: 0.06 });
  th.rotation.z = 0.1;
  th.rotation.x = -0.24;
  return g;
}

function buildLSofa() {
  const g = new THREE.Group();
  const m = getMats();
  for (const [x, z] of [[-1.18, 0.82], [1.18, 0.82], [-1.18, 0.08], [1.18, 0.08], [-0.9, -0.82]]) {
    fCyl(g, 0.03, 0.025, 0.11, m.woodDark, x, 0.055, z, { seg: 10 });
  }
  fBox(g, 2.6, 0.3, 0.9, m.fabricGrey, 0, 0.25, 0.455, { round: true, seg: 3, radius: 0.07 });
  fBox(g, 0.84, 0.3, 0.92, m.fabricGrey, -0.88, 0.25, -0.455, { round: true, seg: 3, radius: 0.07 });
  fBox(g, 2.6, 0.78, 0.24, m.fabricGrey, 0, 0.68, 0.78, { round: true, seg: 4, radius: 0.09 });
  fBox(g, 0.22, 0.58, 1.0, m.fabricGrey, 1.19, 0.55, 0.42, { round: true, seg: 3, radius: 0.08 });
  fBox(g, 0.22, 0.58, 0.62, m.fabricGrey, -1.19, 0.55, 0.6, { round: true, seg: 3, radius: 0.08 });
  // 坐垫
  fBox(g, 1.24, 0.17, 0.72, m.fabricCream, -0.6, 0.475, 0.44, { round: true, seg: 4, radius: 0.075 });
  fBox(g, 1.24, 0.17, 0.72, m.fabricCream, 0.62, 0.475, 0.44, { round: true, seg: 4, radius: 0.075 });
  fBox(g, 0.8, 0.17, 0.94, m.fabricCream, -0.88, 0.475, -0.43, { round: true, seg: 4, radius: 0.075 });
  // 靠背软垫
  for (const x of [-0.84, 0.02, 0.86]) {
    const bc = fBox(g, 0.8, 0.44, 0.16, m.fabricWhite, x, 0.82, 0.58, { round: true, seg: 3, radius: 0.07 });
    bc.rotation.x = -0.13;
  }
  const tp = fBox(g, 0.42, 0.42, 0.13, m.fabricTerracotta, 0.82, 0.7, 0.44, { round: true, seg: 3, radius: 0.06 });
  tp.rotation.z = -0.14;
  tp.rotation.x = -0.26;
  const gp = fBox(g, 0.37, 0.37, 0.12, m.fabricSage, 0.44, 0.67, 0.48, { round: true, seg: 3, radius: 0.055 });
  gp.rotation.z = 0.2;
  gp.rotation.x = -0.22;
  fBox(g, 0.82, 0.045, 0.52, m.fabricMustard, -0.88, 0.585, -0.64, { round: true, seg: 2, radius: 0.02 });
  return g;
}

function buildCoffeeTable() {
  const g = new THREE.Group();
  const m = getMats();
  fBox(g, 1.2, 0.06, 0.6, m.woodLight, 0, 0.41, 0, { round: true, seg: 3, radius: 0.045 });
  fBox(g, 0.95, 0.035, 0.42, m.woodMid, 0, 0.17, 0, { round: true, seg: 2, radius: 0.02 });
  for (const [x, z] of [[-0.5, -0.21], [0.5, -0.21], [-0.5, 0.21], [0.5, 0.21]]) {
    fCyl(g, 0.028, 0.022, 0.39, m.woodDark, x, 0.2, z, { seg: 10 });
  }
  // 书本
  const b1 = fBox(g, 0.3, 0.04, 0.22, m.fabricTerracotta, -0.3, 0.462, 0.02, { round: false });
  b1.rotation.y = 0.18;
  const b2 = fBox(g, 0.25, 0.032, 0.19, m.fabricSage, -0.3, 0.498, 0.015, { round: false });
  b2.rotation.y = -0.1;
  // 陶瓶与绿枝
  fCyl(g, 0.065, 0.048, 0.19, m.ceramicWhite, 0.25, 0.535, -0.03, { seg: 20 });
  fCyl(g, 0.03, 0.045, 0.05, m.ceramicWhite, 0.25, 0.645, -0.03, { seg: 16 });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7;
    const stem = fCyl(g, 0.006, 0.006, 0.26, m.greenDark, 0.25 + Math.cos(a) * 0.04, 0.78, -0.03 + Math.sin(a) * 0.04, { seg: 6, castShadow: false });
    stem.rotation.z = Math.cos(a) * 0.35;
    stem.rotation.x = Math.sin(a) * 0.35;
    fSphere(g, 0.045, i % 2 ? m.greenMid : m.greenLight, 0.25 + Math.cos(a) * 0.09, 0.9 + (i % 2) * 0.03, -0.03 + Math.sin(a) * 0.09, { seg: 12, segH: 8, castShadow: false }).scale.set(1, 0.6, 1);
  }
  // 香薰蜡烛
  fCyl(g, 0.045, 0.045, 0.07, m.fabricCream, 0.02, 0.48, 0.13, { seg: 16 });
  return g;
}

function buildDiningChair() {
  const g = new THREE.Group();
  const m = getMats();
  fBox(g, 0.42, 0.065, 0.42, m.woodLight, 0, 0.445, 0, { round: true, seg: 2, radius: 0.025 });
  fBox(g, 0.36, 0.045, 0.34, m.fabricCream, 0, 0.492, 0, { round: true, seg: 2, radius: 0.03 });
  for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) {
    fCyl(g, 0.018, 0.015, 0.43, m.woodMid, x, 0.215, z, { seg: 8 });
  }
  fBox(g, 0.05, 0.46, 0.05, m.woodMid, -0.17, 0.685, 0.2);
  fBox(g, 0.05, 0.46, 0.05, m.woodMid, 0.17, 0.685, 0.2);
  fBox(g, 0.42, 0.19, 0.055, m.woodLight, 0, 0.815, 0.2, { round: true, seg: 2, radius: 0.025 });
  return g;
}

function buildDiningSet() {
  const g = new THREE.Group();
  const m = getMats();
  fBox(g, 1.4, 0.06, 0.82, m.woodLight, 0, 0.75, 0, { round: true, seg: 3, radius: 0.03 });
  for (const [x, z] of [[-0.58, -0.28], [0.58, -0.28], [-0.58, 0.28], [0.58, 0.28]]) {
    fCyl(g, 0.03, 0.024, 0.72, m.woodDark, x, 0.36, z, { seg: 10 });
  }
  const chairPos = [[-0.34, 0.58, 0], [0.34, 0.58, 0], [-0.34, -0.58, Math.PI], [0.34, -0.58, Math.PI]];
  for (const [x, z, ry] of chairPos) {
    const ch = buildDiningChair();
    ch.position.set(x, 0, z);
    ch.rotation.y = ry;
    g.add(ch);
  }
  // 桌面果盘与烛台
  fCyl(g, 0.16, 0.1, 0.075, m.ceramicWhite, 0, 0.817, 0, { seg: 24 });
  for (const [x, z, mat, r] of [[-0.05, 0.02, m.fabricMustard, 0.05], [0.055, -0.02, m.fabricTerracotta, 0.045], [0.01, 0.06, m.fabricSage, 0.042]]) {
    fSphere(g, r, mat, x, 0.872, z, { seg: 12, segH: 8 });
  }
  fCyl(g, 0.035, 0.04, 0.12, m.brass, 0.42, 0.84, 0.06, { seg: 16 });
  fCyl(g, 0.016, 0.016, 0.1, m.fabricCream, 0.42, 0.95, 0.06, { seg: 12 });
  return g;
}

function buildDeskComputer() {
  const g = new THREE.Group();
  const m = getMats();
  // 桌面与支撑
  fBox(g, 1.4, 0.05, 0.64, m.woodLight, 0, 0.74, 0.14, { round: true, seg: 3, radius: 0.025 });
  fBox(g, 0.045, 0.72, 0.58, m.woodMid, -0.655, 0.36, 0.14);
  fBox(g, 0.045, 0.72, 0.58, m.woodMid, 0.655, 0.36, 0.14);
  // 右侧抽屉柜
  fBox(g, 0.34, 0.44, 0.5, m.woodLight, 0.44, 0.5, 0.14, { round: true, seg: 2, radius: 0.02 });
  for (const dy of [0.39, 0.59]) {
    fBox(g, 0.3, 0.15, 0.022, m.fabricWhite, 0.44, dy, 0.4, { round: true, seg: 2, radius: 0.012 });
    fSphere(g, 0.018, m.brass, 0.44, dy, 0.42, { seg: 10, segH: 8 });
  }
  // 显示器
  fBox(g, 0.24, 0.022, 0.16, m.metalDark, 0, 0.776, -0.03, { round: true, seg: 2, radius: 0.012 });
  fBox(g, 0.05, 0.28, 0.04, m.metalDark, 0, 0.9, -0.07);
  fBox(g, 0.64, 0.4, 0.035, m.black, 0, 1.13, -0.08, { round: true, seg: 2, radius: 0.025 });
  fBox(g, 0.58, 0.34, 0.006, m.screen, 0, 1.13, -0.1, { round: false, castShadow: false, receiveShadow: false });
  // 键盘与鼠标
  fBox(g, 0.42, 0.022, 0.14, m.keyboard, -0.06, 0.777, 0.14, { round: true, seg: 2, radius: 0.012 });
  fBox(g, 0.38, 0.006, 0.11, m.keys, -0.06, 0.791, 0.14, { round: false, castShadow: false });
  fBox(g, 0.062, 0.026, 0.1, m.fabricWhite, 0.27, 0.779, 0.16, { round: true, seg: 2, radius: 0.02 });
  // 台灯（黄铜）
  fCyl(g, 0.07, 0.08, 0.02, m.brass, -0.52, 0.775, -0.03, { seg: 18 });
  fCyl(g, 0.012, 0.012, 0.28, m.brass, -0.52, 0.92, -0.03, { seg: 8 });
  fCyl(g, 0.04, 0.08, 0.11, m.brass, -0.47, 1.06, -0.03, { seg: 18, open: true });
  // 座椅（面向书桌 -z）
  fCyl(g, 0.035, 0.04, 0.3, m.metalDark, 0, 0.2, 0.58, { seg: 12 });
  fBox(g, 0.52, 0.035, 0.06, m.metalDark, 0, 0.055, 0.58);
  fBox(g, 0.06, 0.035, 0.52, m.metalDark, 0, 0.055, 0.58);
  for (const [x, z] of [[-0.25, 0.58], [0.25, 0.58], [0, 0.33], [0, 0.83]]) {
    fCyl(g, 0.028, 0.028, 0.035, m.black, x, 0.035, z, { seg: 8 }).rotation.z = Math.PI / 2;
  }
  fBox(g, 0.46, 0.085, 0.44, m.fabricSage, 0, 0.46, 0.58, { round: true, seg: 3, radius: 0.045 });
  const back = fBox(g, 0.44, 0.48, 0.07, m.fabricSage, 0, 0.79, 0.82, { round: true, seg: 3, radius: 0.04 });
  back.rotation.x = -0.08;
  return g;
}

function buildBathtub() {
  const g = new THREE.Group();
  const m = getMats();
  fBox(g, 1.7, 0.56, 0.8, m.ceramicGloss, 0, 0.3, 0, { round: true, seg: 6, radius: 0.25 });
  fBox(g, 1.5, 0.05, 0.62, m.tubInner, 0, 0.592, 0, { round: true, seg: 4, radius: 0.12 });
  fBox(g, 1.32, 0.014, 0.46, m.water, 0, 0.626, 0, { round: true, seg: 4, radius: 0.06, castShadow: false, receiveShadow: false });
  // 浴缸龙头
  fCyl(g, 0.024, 0.03, 0.86, m.chrome, -0.78, 0.45, 0.25, { seg: 14 });
  const spout = fCyl(g, 0.02, 0.02, 0.24, m.chrome, -0.68, 1.17, 0.25, { seg: 12 });
  spout.rotation.z = Math.PI / 2;
  fCyl(g, 0.018, 0.018, 0.1, m.chrome, -0.78, 0.96, 0.3, { seg: 10 }).rotation.x = Math.PI / 2;
  fSphere(g, 0.035, m.chrome, -0.78, 1.17, 0.25, { seg: 12, segH: 8 });
  // 搭在缸沿的浴巾
  fBox(g, 0.44, 0.045, 0.74, m.fabricCream, 0.44, 0.625, 0, { round: true, seg: 2, radius: 0.022 });
  fBox(g, 0.3, 0.032, 0.6, m.fabricTerracotta, 0.44, 0.66, 0, { round: true, seg: 2, radius: 0.016 });
  return g;
}

function buildToilet() {
  const g = new THREE.Group();
  const m = getMats();
  fBox(g, 0.27, 0.32, 0.46, m.ceramicWhite, 0, 0.16, 0.0, { round: true, seg: 3, radius: 0.08 });
  fBox(g, 0.4, 0.22, 0.52, m.ceramicWhite, 0, 0.35, -0.02, { round: true, seg: 4, radius: 0.14 });
  fBox(g, 0.41, 0.055, 0.53, m.ceramicGloss, 0, 0.475, -0.02, { round: true, seg: 3, radius: 0.11 });
  fBox(g, 0.36, 0.03, 0.45, m.fabricWhite, 0, 0.512, -0.04, { round: true, seg: 3, radius: 0.07 });
  fBox(g, 0.4, 0.4, 0.17, m.ceramicWhite, 0, 0.64, 0.25, { round: true, seg: 3, radius: 0.055 });
  fBox(g, 0.42, 0.04, 0.19, m.ceramicGloss, 0, 0.855, 0.25, { round: true, seg: 2, radius: 0.02 });
  fCyl(g, 0.034, 0.034, 0.014, m.brass, 0, 0.881, 0.25, { seg: 16 });
  return g;
}

function buildPlant() {
  const g = new THREE.Group();
  const m = getMats();
  fCyl(g, 0.17, 0.12, 0.32, m.potTerracotta, 0, 0.16, 0, { seg: 24 });
  fCyl(g, 0.185, 0.175, 0.05, m.potTerracotta, 0, 0.305, 0, { seg: 24 });
  fCyl(g, 0.155, 0.155, 0.02, m.soil, 0, 0.332, 0, { seg: 20 });
  const trunk = fCyl(g, 0.018, 0.025, 0.68, m.woodDark, 0.01, 0.67, 0.01, { seg: 8 });
  trunk.rotation.z = 0.04;
  const leafMats = [m.greenDark, m.greenMid, m.greenLight];
  for (let i = 0; i < 12; i++) {
    const a = i * 2.399 + 0.4;
    const rad = 0.1 + (i % 3) * 0.055 + (i > 7 ? 0.04 : 0);
    const y = 0.62 + i * 0.052;
    const leaf = fSphere(g, 0.165, leafMats[i % 3], Math.cos(a) * rad, y, Math.sin(a) * rad, { seg: 14, segH: 8 });
    leaf.scale.set(0.62, 0.2, 1.05);
    leaf.rotation.y = Math.PI / 2 - a;
    leaf.rotation.x = (i % 2 ? 1 : -1) * 0.35 - 0.25;
    leaf.rotation.z = (i % 3 - 1) * 0.2;
    // 叶柄
    const st = fCyl(g, 0.008, 0.01, rad + 0.1, m.greenDark, Math.cos(a) * rad * 0.45, y - 0.06, Math.sin(a) * rad * 0.45, { seg: 6, castShadow: false });
    st.rotation.z = Math.cos(a) * 0.8;
    st.rotation.x = -Math.sin(a) * 0.8;
  }
  return g;
}

function buildFloorLamp() {
  const g = new THREE.Group();
  const m = getMats();
  fCyl(g, 0.17, 0.185, 0.03, m.metalDark, 0, 0.015, 0, { seg: 28 });
  fCyl(g, 0.014, 0.014, 1.5, m.brass, 0, 0.78, 0, { seg: 12 });
  fSphere(g, 0.032, m.brass, 0, 1.53, 0, { seg: 14, segH: 10 });
  const shadeMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xf1e2c8,
    roughness: 0.92,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: 0xffb45c,
    emissiveIntensity: 0.05,
    envMapIntensity: 0.2,
  }));
  const bulbMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xfff2da,
    roughness: 0.4,
    emissive: 0xffc27a,
    emissiveIntensity: 0.2,
  }));
  const shade = addMesh(g, new THREE.CylinderGeometry(0.16, 0.24, 0.3, 28, 1, true), shadeMat, 0, 1.64, 0, { castShadow: false, receiveShadow: false });
  addMesh(g, new THREE.CylinderGeometry(0.158, 0.158, 0.012, 28), m.brass, 0, 1.792, 0, { castShadow: false });
  addMesh(g, new THREE.SphereGeometry(0.052, 16, 12), bulbMat, 0, 1.57, 0, { castShadow: false, receiveShadow: false });
  void shade;
  const light = new THREE.PointLight(0xffb866, 0, 7, 2);
  light.position.set(0, 1.5, 0);
  g.add(light);
  lampFixtures.push({ light, shadeMat, bulbMat });
  return g;
}

const FURNITURE_3D_BUILDERS = {
  doubleBed: buildDoubleBed,
  lSofa: buildLSofa,
  coffeeTable: buildCoffeeTable,
  diningSet: buildDiningSet,
  deskComputer: buildDeskComputer,
  bathtub: buildBathtub,
  toilet: buildToilet,
  plant: buildPlant,
  floorLamp: buildFloorLamp,
};

/* ============================================================
   Three.js 初始化
   ============================================================ */
function initThree3D() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas3d, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (err) {
    const title = document.getElementById('emptyTitle');
    const sub = document.getElementById('emptySub');
    const empty = document.getElementById('empty3d');
    if (title) title.textContent = '当前环境无法启动 WebGL';
    if (sub) sub.textContent = '请启用硬件加速或更换支持 WebGL2 的浏览器后重试';
    if (empty) empty.classList.remove('hidden');
    threeReady = false;
    return;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene = new THREE.Scene();
  scene.background = getSkyTexture(false);

  camera = new THREE.PerspectiveCamera(42, 1, 0.05, 220);
  camera.position.set(8.5, 10.5, 12.5);

  // IBL 环境反射（失败时静默降级为纯灯光）
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment(renderer);
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    pmrem.dispose();
    envScene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach((mm) => mm.dispose());
      }
    });
  } catch (err) {
    console.warn('[3D] RoomEnvironment 环境贴图降级：', err);
  }

  hemiLight = new THREE.HemisphereLight(0xdcebff, 0xb9a48a, 0.85);
  scene.add(hemiLight);
  ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
  scene.add(ambientLight);
  sunLight = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.022;
  sunLight.shadow.camera.near = 0.5;
  sunLight.shadow.camera.far = 60;
  scene.add(sunLight);
  scene.add(sunLight.target);

  orbit = new OrbitControls(camera, renderer.domElement);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.09;
  orbit.minDistance = 2.2;
  orbit.maxDistance = 40;
  orbit.maxPolarAngle = Math.PI * 0.492;
  orbit.target.set(0, 1.0, 0);
  orbit.addEventListener('change', requestRender);
  orbit.update();

  resizeObs3D = new ResizeObserver(() => resize3D());
  resizeObs3D.observe(wrap3d);
  resize3D();

  canvas3d.addEventListener('pointerdown', on3DPointerDown);
  canvas3d.addEventListener('pointerup', on3DPointerUp);
  canvas3d.addEventListener('pointermove', on3DPointerMove);

  threeReady = true;
  fitOrbitToBounds();
  rebuild3DNow();
  requestAnimationFrame(animate3D);
}

function resize3D() {
  if (!renderer || !wrap3d) return;
  const w = wrap3d.clientWidth;
  const h = wrap3d.clientHeight;
  if (w < 10 || h < 10) return;
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  if (renderer.getPixelRatio() !== pr) renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  if (camera) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  requestRender();
}

function requestRender() {
  needsRender = true;
}

/* ============================================================
   3D 状态与边界
   ============================================================ */
function computePlanBounds() {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const eat = (x, y, pad = 0) => {
    if (x - pad < minX) minX = x - pad;
    if (y - pad < minY) minY = y - pad;
    if (x + pad > maxX) maxX = x + pad;
    if (y + pad > maxY) maxY = y + pad;
  };
  for (const w of state.walls) {
    eat(w.ax, w.ay, w.thickness / 2);
    eat(w.bx, w.by, w.thickness / 2);
  }
  for (const f of state.furniture) {
    const t = FURNITURE_TYPES[f.type];
    if (t) eat(f.x, f.y, Math.max(t.w, t.d) / 2 + 0.05);
  }
  if (!isFinite(minX)) return { minX: -2.5, maxX: 2.5, minZ: -2.5, maxZ: 2.5, empty: true };
  return { minX, maxX, minZ: minY, maxZ: maxY, empty: false };
}

function fitOrbitToBounds() {
  if (!orbit || !camera) return;
  const b = computePlanBounds();
  const cx = b.empty ? 0 : (b.minX + b.maxX) / 2;
  const cz = b.empty ? 0 : (b.minZ + b.maxZ) / 2;
  const spanX = b.empty ? 5 : b.maxX - b.minX;
  const spanZ = b.empty ? 5 : b.maxZ - b.minZ;
  const radius = Math.max(spanX, spanZ, 4) / 2;
  const dist = radius * 2.55 + 4.2;
  const dir = new THREE.Vector3(0.48, 1.0, 0.74).normalize();
  // 先关闭阻尼执行一次 update，把闭包内的旋转/平移惯性彻底清零
  const prevDamping = orbit.enableDamping;
  orbit.enableDamping = false;
  orbit.update();
  orbit.target.set(cx, 1.0, cz);
  camera.position.set(cx + dir.x * dist, 1.0 + dir.y * dist, cz + dir.z * dist);
  orbit.minDistance = 2.2;
  orbit.maxDistance = radius * 6 + 12;
  orbit.update();
  orbit.enableDamping = prevDamping;
  planCenter = { x: b.empty ? 0 : cx, z: b.empty ? 0 : cz };
  planRadius = radius;
  requestRender();
}

function reset3DForPreset(cleared) {
  if (!threeReady) return;
  if (cleared) {
    planCenter = { x: 0, z: 0 };
    planRadius = 4;
  }
  if (typeof resetFpsForPreset === 'function') resetFpsForPreset(Boolean(cleared));
  fitOrbitToBounds();
  if (ui.cameraMode === 'fps') {
    camera.fov = FPS_WALK_FOV;
    camera.updateProjectionMatrix();
    applyDefaultFpsPose();
  }
  requestRender();
}

function reset3DView() {
  if (!threeReady) return;
  if (ui.cameraMode === 'fps') {
    orbitSaved.valid = false;
    resetFpsLook();
    update3DHud();
  } else {
    fitOrbitToBounds();
    snapWallFadeAll();
    update3DHud();
  }
  requestRender();
}

/* ============================================================
   3D 重建
   ============================================================ */
function disposeInterior() {
  if (interiorGroup) {
    interiorGroup.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
    });
    if (interiorGroup.parent) interiorGroup.parent.remove(interiorGroup);
  }
  ownedMaterials.forEach((m) => m.dispose());
  ownedTextures.forEach((t) => t.dispose());
  ownedMaterials = new Set();
  ownedTextures = new Set();
  doorPickMeshes = [];
  doorPivots.clear();
  wallGroups = [];
  lampFixtures = [];
  ceilingFixtures = [];
  floorMeshes = [];
  furnitureGroupCount = 0;
  ceilingMeshCount = 0;
  doorAnimating = false;
  fps.dragging = false;
}

function schedule3DRebuild() {
  if (!threeReady) return;
  rebuildDirty = true;
  if (rebuildScheduled) return;
  rebuildScheduled = true;
  requestAnimationFrame(() => {
    rebuildScheduled = false;
    if (rebuildDirty) rebuild3DNow();
  });
}

function rebuild3DNow() {
  if (!threeReady || !scene) return;
  const t0 = performance.now();
  rebuildDirty = false;
  disposeInterior();
  const m = getMats();

  interiorGroup = new THREE.Group();
  interiorGroup.name = 'interior';
  scene.add(interiorGroup);

  const bounds = computePlanBounds();
  planBounds = bounds;
  const empty = bounds.empty;
  const cx = empty ? 0 : (bounds.minX + bounds.maxX) / 2;
  const cz = empty ? 0 : (bounds.minZ + bounds.maxZ) / 2;
  const spanX = empty ? 4 : bounds.maxX - bounds.minX;
  const spanZ = empty ? 4 : bounds.maxZ - bounds.minZ;
  planCenter = { x: cx, z: cz };
  planRadius = Math.max(spanX, spanZ, 3) / 2;

  if (!empty) {
    // 户型底座
    const plinth = addMesh(
      interiorGroup,
      new RoundedBoxGeometry(spanX + 0.5, 0.14, spanZ + 0.5, 3, 0.07),
      m.plinth,
      cx, -0.095, cz,
      { castShadow: true, receiveShadow: true }
    );
    plinth.userData.role = 'plinth';
  }

  // 1) 地板（由识别到的房间多边形生成，UV 即世界米坐标）
  if (rooms.length) {
    const floorMat = createFloorMaterial(settings.floorMat);
    for (const room of rooms) {
      if (room.polygon.length < 3) continue;
      const shape = new THREE.Shape();
      room.polygon.forEach((p, i) => {
        if (i === 0) shape.moveTo(p.x, -p.y);
        else shape.lineTo(p.x, -p.y);
      });
      shape.closePath();
      const geo = new THREE.ShapeGeometry(shape);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, floorMat);
      mesh.position.y = 0.006;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.userData.role = 'floor';
      mesh.userData.roomName = room.name;
      interiorGroup.add(mesh);
      floorMeshes.push(mesh);
    }
  }

  // 2) 墙体（真门窗洞口立体切分）+ 门窗构件
  buildWalls3D();

  // 3) 天花板灯具与暖黄点光源
  for (const room of rooms) addCeilingFixture(room);

  // 4) 家具
  for (const f of state.furniture) {
    const builder = FURNITURE_3D_BUILDERS[f.type];
    if (!builder) continue;
    const g = builder();
    g.position.set(f.x, 0, f.y);
    g.rotation.y = -f.rotation * DEG;
    g.userData.role = 'furniture';
    g.userData.furnitureId = f.id;
    g.userData.furnitureType = f.type;
    interiorGroup.add(g);
    furnitureGroupCount++;
  }

  // 5) 屋盖：第一人称模式生成真实平顶天花板；鸟瞰模式改用不可见“投影屋顶”，
  //    让午后斜阳只从门窗洞口进入室内形成窗格光影，同时保持无顶盖俯瞰视野
  const hasCeilingNow = typeof hasVisibleCeiling === 'function' && hasVisibleCeiling();
  const roofBaseH = state.walls.reduce((mx, w) => Math.max(mx, w.height || WALL_H), WALL_H);
  if (!empty && rooms.length && hasCeilingNow) {
    const ceilMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0xf8f4ea,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.22,
      side: THREE.DoubleSide,
    }));
    ceilMat.shadowSide = THREE.DoubleSide;
    for (const room of rooms) {
      if (room.polygon.length < 3) continue;
      const cShape = new THREE.Shape();
      room.polygon.forEach((p, i) => {
        if (i === 0) cShape.moveTo(p.x, -p.y);
        else cShape.lineTo(p.x, -p.y);
      });
      cShape.closePath();
      const cGeo = new THREE.ShapeGeometry(cShape);
      cGeo.rotateX(-Math.PI / 2);
      const cMesh = new THREE.Mesh(cGeo, ceilMat);
      cMesh.position.y = roofBaseH;
      cMesh.castShadow = true;
      cMesh.receiveShadow = false;
      cMesh.userData.role = 'ceiling';
      cMesh.userData.roomName = room.name;
      interiorGroup.add(cMesh);
      ceilingMeshCount++;
    }
  } else if (!empty && state.walls.length > 0 && !hasCeilingNow) {
    const roofMat = trackMat(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(spanX + 0.24, spanZ + 0.24), roofMat);
    roof.rotation.x = -Math.PI / 2;
    roof.position.set(cx, roofBaseH + 0.02, cz);
    roof.castShadow = true;
    roof.receiveShadow = false;
    roof.userData.role = 'shadow-roof';
    interiorGroup.add(roof);
  }

  applyLighting();
  initWallFadeForBuild();
  if (ui.cameraMode === 'fps' && fps.initialized) applyFpsCamera();
  update3DHud(empty);
  buildCount++;
  lastBuildMs = performance.now() - t0;
  needsRender = true;
  const badge = document.getElementById('threeBadge');
  if (badge) badge.textContent = 'WebGL';
}

function buildWalls3D() {
  const base = getMats();
  for (const w of state.walls) {
    const L = wallLength(w);
    if (L < 0.08) continue;
    const T = w.thickness || WALL_T;
    const H = w.height || WALL_H;
    const fr = wallFrame(w);
    const wallMats = new Set();
    const group = new THREE.Group();
    group.position.set(w.ax, 0, w.ay);
    group.rotation.y = -Math.atan2(w.by - w.ay, w.bx - w.ax);
    group.userData = { role: 'wall', wallId: w.id, mats: wallMats };

    // 墙面材质（每面墙独立克隆，便于后续按视角淡出）
    const matWall = trackMat(createWallSurfaceMaterial(settings.wallMat, L / 2.2, H / 2.2));
    wallMats.add(matWall);

    const addWallPiece = (s0, s1, y0, y1) => {
      if (s1 - s0 < 0.012 || y1 - y0 < 0.012) return null;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(s1 - s0, y1 - y0, T), matWall);
      mesh.position.set((s0 + s1) / 2, (y0 + y1) / 2, 0);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.role = 'wall-piece';
      group.add(mesh);
      return mesh;
    };

    // 实心墙段
    for (const [s0, s1] of wallSolidIntervals(w)) addWallPiece(s0, s1, 0, H);

    // 洞口切出的窗台墙 / 过梁墙
    const ops = openingsOfWall(w.id).slice().sort((a, b) => getOpeningRange(a)[0] - getOpeningRange(b)[0]);
    for (const op of ops) {
      const [ra, rb] = getOpeningRange(op);
      const a = clamp(ra, 0, L);
      const b = clamp(rb, 0, L);
      if (b - a < 0.05) continue;
      if (op.kind === 'door') {
        const top = Math.min(op.height ?? 2.1, H);
        if (H - top > 0.02) addWallPiece(a, b, top, H);
        addDoor3D(group, w, op, a, b, T, H, wallMats, base);
      } else {
        const sill = clamp(op.sill ?? 0.9, 0, H - 0.2);
        const top = Math.min(sill + (op.height ?? 1.3), H);
        if (sill > 0.02) addWallPiece(a, b, 0, sill);
        if (H - top > 0.02) addWallPiece(a, b, top, H);
        addWindow3D(group, w, op, a, b, sill, top, T, wallMats, base);
      }
    }

    interiorGroup.add(group);
    const entry = { group, wall: w, mats: wallMats, fade: 1, fadeEligible: false, outward: null, midX: 0, midZ: 0, fadeApplied: -1 };
    classifyWallFade(entry);
    wallGroups.push(entry);
  }
}

function addDoor3D(wallGroup, w, op, a, b, T, H, wallMats, base) {
  const width = b - a;
  const frameH = Math.min(op.height ?? 2.1, H - 0.01);
  const center = (a + b) / 2;
  const frameMat = trackMat(base.frameOak.clone());
  const leafMat = trackMat(base.doorOak.clone());
  const panelMat = trackMat(base.doorPanel.clone());
  const brassMat = trackMat(base.brass.clone());
  const sillMat = trackMat(base.woodDark.clone());
  wallMats.add(frameMat);
  wallMats.add(leafMat);
  wallMats.add(panelMat);
  wallMats.add(brassMat);
  wallMats.add(sillMat);

  const fd = T + 0.07;
  const jambW = 0.06;
  // 门框：两侧立框 + 上框 + 门槛
  addMesh(wallGroup, new THREE.BoxGeometry(jambW, frameH, fd), frameMat, a + jambW / 2, frameH / 2, 0);
  addMesh(wallGroup, new THREE.BoxGeometry(jambW, frameH, fd), frameMat, b - jambW / 2, frameH / 2, 0);
  addMesh(wallGroup, new THREE.BoxGeometry(width, 0.065, fd), frameMat, center, frameH - 0.0325, 0);
  addMesh(wallGroup, new THREE.BoxGeometry(width, 0.02, T + 0.03), sillMat, center, 0.01, 0, { castShadow: false });

  // 木门扇（铰链位于洞口起点内侧，+x 沿墙，+z 为左法线）
  const hingeX = a + jambW;
  const leafW = width - jambW * 2;
  const leafH = frameH - 0.075;
  if (leafW < 0.15 || leafH < 0.4) return;
  const pivot = new THREE.Group();
  pivot.position.set(hingeX, 0, 0);
  pivot.userData.openingId = op.id;
  wallGroup.add(pivot);

  const leafBaseY = 0.024;
  const leafT = 0.046;
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, leafH, leafT), leafMat);
  leaf.position.set(leafW / 2, leafBaseY + leafH / 2, 0);
  leaf.castShadow = true;
  leaf.receiveShadow = true;
  pivot.add(leaf);
  doorPickMeshes.push(leaf);

  // 双面门芯板
  for (const side of [-1, 1]) {
    for (const [py, ph] of [[0.27, 0.34], [0.69, 0.4]]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(leafW * 0.64, leafH * ph, 0.012), panelMat);
      panel.position.set(leafW / 2, leafBaseY + leafH * py, side * (leafT / 2 + 0.0055));
      panel.castShadow = true;
      panel.receiveShadow = true;
      pivot.add(panel);
      doorPickMeshes.push(panel);
    }
  }
  // 黄铜门把手（双面）
  for (const side of [-1, 1]) {
    const rosette = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.014, 18), brassMat);
    rosette.rotation.x = Math.PI / 2;
    rosette.position.set(leafW - 0.085, 1.02, side * (leafT / 2 + 0.012));
    rosette.castShadow = true;
    pivot.add(rosette);
    doorPickMeshes.push(rosette);
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.022), brassMat);
    lever.position.set(leafW - 0.085 - 0.055, 1.02, side * (leafT / 2 + 0.036));
    lever.castShadow = true;
    pivot.add(lever);
    doorPickMeshes.push(lever);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.04, 12), brassMat);
    stem.rotation.x = Math.PI / 2;
    stem.position.set(leafW - 0.085, 1.02, side * (leafT / 2 + 0.022));
    stem.castShadow = true;
    pivot.add(stem);
    doorPickMeshes.push(stem);
  }

  const swing = (op.swing ?? 1) >= 0 ? 1 : -1;
  const openAngle = -swing * OPEN_DOOR_ANGLE;
  const target = op.open ? openAngle : 0;
  pivot.rotation.y = target;
  doorPivots.set(op.id, { pivot, swing, openAngle, current: target, startAngle: target, target, animStart: 0, animating: false, leafW, leafH });
}

function addWindow3D(wallGroup, w, op, a, b, sill, top, T, wallMats, base) {
  const width = b - a;
  const height = top - sill;
  if (width < 0.15 || height < 0.15) return;
  const center = (a + b) / 2;
  const midY = (sill + top) / 2;
  const frameMat = trackMat(base.frameOak.clone());
  const glassMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xbfe3f3,
    transparent: true,
    opacity: 0.28,
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    reflectivity: 0.8,
    envMapIntensity: 1.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
  wallMats.add(frameMat);
  wallMats.add(glassMat);
  const fd = T + 0.07;
  const rail = 0.07;
  const mullion = 0.042;
  // 外框
  addMesh(wallGroup, new THREE.BoxGeometry(width, rail, fd), frameMat, center, sill + rail / 2, 0);
  addMesh(wallGroup, new THREE.BoxGeometry(width, rail, fd), frameMat, center, top - rail / 2, 0);
  addMesh(wallGroup, new THREE.BoxGeometry(rail, height - rail * 2, fd), frameMat, a + rail / 2, midY, 0);
  addMesh(wallGroup, new THREE.BoxGeometry(rail, height - rail * 2, fd), frameMat, b - rail / 2, midY, 0);
  // 窗棂：竖向中挺 + 横向分格
  addMesh(wallGroup, new THREE.BoxGeometry(mullion, height - rail * 2, 0.085), frameMat, center, midY, 0);
  addMesh(wallGroup, new THREE.BoxGeometry(width - rail * 2, mullion, 0.085), frameMat, center, sill + height * 0.64, 0);
  // 窗台板
  addMesh(wallGroup, new THREE.BoxGeometry(width + 0.13, 0.04, T + 0.2), frameMat, center, sill - 0.022, 0, { castShadow: false });
  // 半透明反光玻璃（不投影）
  const glass = new THREE.Mesh(new THREE.BoxGeometry(width - rail * 2, height - rail * 2, 0.016), glassMat);
  glass.position.set(center, midY, 0);
  glass.castShadow = false;
  glass.receiveShadow = false;
  glass.renderOrder = 2;
  glass.userData.role = 'window-glass';
  wallGroup.add(glass);
}

function addCeilingFixture(room) {
  const pos = room.labelPos;
  const base = getMats();
  const mat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xf3ebdc,
    roughness: 0.5,
    metalness: 0.04,
    emissive: 0xffb45c,
    emissiveIntensity: 0.18,
    envMapIntensity: 0.3,
  }));
  const topY = 2.78;
  const disk = addMesh(interiorGroup, new THREE.CylinderGeometry(0.2, 0.235, 0.05, 28), mat, pos.x, topY, pos.y, { castShadow: false, receiveShadow: false });
  disk.userData.role = 'ceiling-lamp';
  addMesh(interiorGroup, new THREE.CylinderGeometry(0.15, 0.165, 0.022, 24), mat, pos.x, topY - 0.036, pos.y, { castShadow: false, receiveShadow: false });
  addMesh(interiorGroup, new THREE.CylinderGeometry(0.244, 0.244, 0.016, 28, 1, true), base.brass, pos.x, topY + 0.008, pos.y, { castShadow: false, receiveShadow: false });
  const light = new THREE.PointLight(0xffc07a, 0, 8, 2);
  light.position.set(pos.x, 2.42, pos.y);
  interiorGroup.add(light);
  ceilingFixtures.push({ light, mat, room: room.name });
}

/* ============================================================
   灯光与昼夜
   ============================================================ */
function applyLighting() {
  if (!threeReady || !scene) return;
  const night = settings.lighting === 'night';
  const base = getMats();
  scene.background = getSkyTexture(night);
  renderer.toneMappingExposure = night ? 1.06 : 1.05;

  hemiLight.color.set(night ? 0x3c507c : 0xdcebff);
  hemiLight.groundColor.set(night ? 0x19130f : 0xb9a48a);
  hemiLight.intensity = night ? 0.33 : 0.56;
  ambientLight.color.set(night ? 0x2a3556 : 0xffffff);
  ambientLight.intensity = night ? 0.15 : 0.30;

  const dir = night ? new THREE.Vector3(0.42, 0.95, -0.3).normalize() : new THREE.Vector3(-0.5, 0.84, 0.66).normalize();
  const dist = planRadius * 3.2 + 11;
  sunLight.color.set(night ? 0x86a2e6 : 0xfff0d8);
  sunLight.intensity = night ? 0.24 : 3.45;
  sunLight.position.set(planCenter.x + dir.x * dist, dir.y * dist, planCenter.z + dir.z * dist);
  sunLight.target.position.set(planCenter.x, 0, planCenter.z);
  sunLight.target.updateMatrixWorld();
  const ext = planRadius * 1.14 + 1.6;
  const sc = sunLight.shadow.camera;
  sc.left = -ext;
  sc.right = ext;
  sc.top = ext;
  sc.bottom = -ext;
  sc.near = 0.5;
  sc.far = dist * 2.1;
  sc.updateProjectionMatrix();
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.022;

  for (const fx of ceilingFixtures) {
    fx.light.intensity = night ? 14 : 0;
    fx.mat.emissiveIntensity = night ? 2.7 : 0.18;
  }
  for (const lamp of lampFixtures) {
    lamp.light.intensity = night ? 7.5 : 0;
    lamp.shadeMat.emissiveIntensity = night ? 2.0 : 0.05;
    lamp.bulbMat.emissiveIntensity = night ? 3.2 : 0.2;
  }
  void base;
  needsRender = true;
}

function onLightingChange() {
  if (!threeReady) return;
  applyLighting();
  update3DHud(state.walls.length === 0 && state.furniture.length === 0);
}

function onFloorMatChange() {
  if (!threeReady) return;
  rebuild3DNow();
  showToast(`地板已切换 · ${{ oak: '浅橡木拼花', marble: '爵士白大理石', herringbone: '温暖人字拼' }[settings.floorMat] || settings.floorMat}`, 'info');
}

function onWallMatChange() {
  if (!threeReady) return;
  rebuild3DNow();
  showToast(`墙面已切换 · ${{ cream: '奶油乳胶漆', microcement: '高级微水泥', sage: '莫兰迪灰绿' }[settings.wallMat] || settings.wallMat}`, 'info');
}

/* ============================================================
   3D HUD / 空状态
   ============================================================ */
function update3DHud(forceEmpty) {
  const empty = state.walls.length === 0 && state.furniture.length === 0;
  const overlay = document.getElementById('empty3d');
  const title = document.getElementById('emptyTitle');
  const sub = document.getElementById('emptySub');
  const status = document.getElementById('status3dText');
  const hint = document.getElementById('hint3d');
  if (overlay) overlay.classList.toggle('hidden', !empty);
  if (empty && title && sub) {
    title.textContent = '3D 场景空白 · 等待落笔';
    sub.textContent = '在左侧绘制闭合墙体或拖入家具，右侧将实时生成精装空间';
  }
  const total = rooms.reduce((s, r) => s + r.area, 0);
  if (status) {
    if (empty) {
      status.textContent = '空白蓝图 · 等待绘制';
    } else {
      const modeLabel = settings.lighting === 'night' ? '温馨夜景' : '晴朗午后';
      status.textContent = `${modeLabel} · ${state.walls.length} 墙 · ${rooms.length} 空间 / ${total.toFixed(1)} m² · ${state.furniture.length} 件家具`;
    }
  }
  if (hint) {
    hint.textContent = ui.cameraMode === 'fps'
      ? 'WASD 行走 · 按住左键拖拽环视 · 准星对准木门点击可开关 · Shift 加速'
      : '左键旋转 · 右键平移 · 滚轮缩放 · 点击木质门扇可开关';
  }
  void forceEmpty;
}

/* ============================================================
   门扇交互与动画
   ============================================================ */
function toggleDoorById(id) {
  const op = openingById(id);
  if (!op || op.kind !== 'door') return false;
  const pivotData = doorPivots.get(id);
  if (!pivotData) return false;
  op.open = !op.open;
  pivotData.startAngle = pivotData.current;
  pivotData.target = op.open ? pivotData.openAngle : 0;
  pivotData.animStart = performance.now();
  pivotData.animating = true;
  doorAnimating = true;
  needsRender = true;
  showToast(op.open ? '门扇已打开' : '门扇已关闭', 'info');
  return true;
}

function updateDoorAnimations(now) {
  let any = false;
  let stillAnimating = false;
  for (const [, data] of doorPivots) {
    if (!data.animating) continue;
    const k = clamp((now - data.animStart) / 420, 0, 1);
    const ease = 1 - Math.pow(1 - k, 3);
    data.current = data.startAngle + (data.target - data.startAngle) * ease;
    data.pivot.rotation.y = data.current;
    any = true;
    if (k >= 1) {
      data.current = data.target;
      data.pivot.rotation.y = data.target;
      data.animating = false;
    } else {
      stillAnimating = true;
    }
  }
  doorAnimating = stillAnimating;
  return any;
}

function pickDoorAt(clientX, clientY) {
  if (!doorPickMeshes.length || !camera) return null;
  const rect = renderer.domElement.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return null;
  ndc3D.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc3D.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster3D.setFromCamera(ndc3D, camera);
  const hits = raycaster3D.intersectObjects(doorPickMeshes, false);
  if (!hits.length) return null;
  let obj = hits[0].object;
  while (obj) {
    if (obj.userData && obj.userData.openingId) return obj.userData.openingId;
    obj = obj.parent;
  }
  return null;
}

function on3DPointerDown(e) {
  if (e.button !== 0) return;
  pointerDown3D = { x: e.clientX, y: e.clientY, t: performance.now() };
  if (ui.cameraMode === 'fps' && fps.initialized) {
    fps.dragging = true;
    fps.lastX = e.clientX;
    fps.lastY = e.clientY;
    try { canvas3d.setPointerCapture(e.pointerId); } catch (_err) { /* 忽略 */ }
    canvas3d.style.cursor = 'grabbing';
  }
}

function on3DPointerUp(e) {
  if (e.button !== 0) return;
  if (ui.cameraMode === 'fps') {
    if (fps.dragging) {
      fps.dragging = false;
      try { canvas3d.releasePointerCapture(e.pointerId); } catch (_err) { /* 忽略 */ }
      if (canvas3d.style.cursor !== 'pointer') canvas3d.style.cursor = 'grab';
    }
  }
  if (!pointerDown3D) return;
  const d = pointerDown3D;
  pointerDown3D = null;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
  if (ui.cameraMode === 'fps') {
    if (!fps.initialized) return;
    const rect = renderer.domElement.getBoundingClientRect();
    const id = pickDoorAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    if (id) toggleDoorById(id);
  } else {
    const id = pickDoorAt(e.clientX, e.clientY);
    if (id) toggleDoorById(id);
  }
}

function on3DPointerMove(e) {
  if (!renderer) return;
  if (ui.cameraMode === 'fps') {
    if (fps.dragging && fps.initialized) {
      const dx = e.clientX - fps.lastX;
      const dy = e.clientY - fps.lastY;
      fps.lastX = e.clientX;
      fps.lastY = e.clientY;
      if (dx !== 0 || dy !== 0) {
        fps.yaw -= dx * FPS_LOOK_SENS;
        fps.pitch = clamp(fps.pitch - dy * FPS_PITCH_SENS, -1.25, 1.25);
        applyFpsCamera();
        needsRender = true;
      }
    } else {
      canvas3d.style.cursor = 'grab';
    }
    return;
  }
  if (ui.cameraMode !== 'orbit') return;
  const now = performance.now();
  if (now - lastHoverRay < 80) return;
  lastHoverRay = now;
  if (e.buttons) {
    canvas3d.style.cursor = 'grabbing';
    return;
  }
  const id = pickDoorAt(e.clientX, e.clientY);
  canvas3d.style.cursor = id ? 'pointer' : 'grab';
}

/* ============================================================
   阶段三 · 鸟瞰近侧墙智能淡出
   ============================================================ */
function smoothStep01(t) {
  const k = clamp(t, 0, 1);
  return k * k * (3 - 2 * k);
}

function pointInPolygon2D(px, py, poly) {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x, yi = poly[i].y;
    const xj = poly[j].x, yj = poly[j].y;
    if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

// 判定一面墙是否为“可淡出的外墙”：墙体两侧采样点恰有一侧落在某个房间内
function classifyWallFade(entry) {
  const w = entry.wall;
  const L = wallLength(w);
  if (L < 0.08 || !rooms.length) return;
  const mx = (w.ax + w.bx) / 2;
  const my = (w.ay + w.by) / 2;
  const ux = (w.bx - w.ax) / L;
  const uy = (w.by - w.ay) / L;
  const nx = -uy;
  const ny = ux;
  const off = (w.thickness || WALL_T) / 2 + 0.14;
  const plusIn = rooms.some((r) => pointInPolygon2D(mx + nx * off, my + ny * off, r.polygon));
  const minusIn = rooms.some((r) => pointInPolygon2D(mx - nx * off, my - ny * off, r.polygon));
  entry.midX = mx;
  entry.midZ = my;
  if (plusIn !== minusIn) {
    entry.fadeEligible = true;
    entry.outward = plusIn ? { x: -nx, z: -ny } : { x: nx, z: ny };
  }
}

function computeWallFadeTarget(wg) {
  if (!wg.fadeEligible || !wg.outward || !camera || ui.cameraMode !== 'orbit') return 1;
  // 以相机相对户型中心的水平方位角判断“近侧外墙”（长墙不会因中点偏移被误判）
  const dx = camera.position.x - planCenter.x;
  const dz = camera.position.z - planCenter.z;
  const dl = Math.hypot(dx, dz) || 1;
  const facing = (wg.outward.x * dx + wg.outward.z * dz) / dl;
  const t = smoothStep01((facing - 0.12) / 0.30);
  return 1 - t * 0.93;
}

function setMaterialFade(mat, f) {
  const baseOp = mat.userData.baseOpacity ?? 1;
  const baseTr = !!mat.userData.baseTransparent;
  const baseDW = mat.userData.baseDepthWrite !== undefined ? mat.userData.baseDepthWrite : mat.depthWrite;
  let op = baseOp;
  let tr = baseTr;
  let dw = baseDW;
  if (f < 0.995) {
    tr = true;
    dw = false;
    op = baseTr ? baseOp * (0.22 + 0.78 * f) : baseOp * Math.max(0.04, f);
  }
  const key = tr ? (dw ? 't1' : 't0') : (dw ? 'o1' : 'o0');
  if (mat.userData.fadeKey !== key) {
    mat.userData.fadeKey = key;
    mat.transparent = tr;
    mat.depthWrite = dw;
    mat.needsUpdate = true;
  }
  if (Math.abs(mat.opacity - op) > 0.0005) mat.opacity = op;
}

function applyWallFade(wg, f, force = false) {
  if (!force && Math.abs(wg.fadeApplied - f) < 0.002) return;
  wg.fadeApplied = f;
  wg.fade = f;
  for (const mat of wg.mats) setMaterialFade(mat, f);
}

function initWallFadeForBuild() {
  for (const wg of wallGroups) {
    const target = computeWallFadeTarget(wg);
    applyWallFade(wg, target, true);
  }
}

function snapWallFadeAll() {
  for (const wg of wallGroups) {
    const target = computeWallFadeTarget(wg);
    applyWallFade(wg, target, true);
  }
}

function updateOrbitWallFade(dt) {
  if (!wallGroups.length) return false;
  let changed = false;
  for (const wg of wallGroups) {
    const target = computeWallFadeTarget(wg);
    const cur = wg.fadeApplied < 0 ? 1 : wg.fadeApplied;
    let nf = cur + (target - cur) * Math.min(1, dt * 9.5);
    if (Math.abs(nf - target) < 0.003) nf = target;
    if (Math.abs(nf - wg.fadeApplied) > 0.0015) {
      applyWallFade(wg, nf);
      changed = true;
    }
  }
  return changed;
}

/* ============================================================
   阶段三 · 第一人称室内漫游（WASD + 拖拽环视 + 碰撞）
   ============================================================ */
function hasVisibleCeiling() {
  return ui.cameraMode === 'fps';
}

function wallBlockedIntervalsForWalk(w) {
  const L = wallLength(w);
  const pad = FPS_RADIUS * 0.6;
  const gaps = openingsOfWall(w.id)
    .filter((o) => o.kind === 'door' && o.open)
    .map((o) => getOpeningRange(o))
    .map(([a, b]) => [clamp(a + pad, 0, L), clamp(b - pad, 0, L)])
    .filter(([a, b]) => b - a > 0.02)
    .sort((p, q) => p[0] - q[0]);
  if (!gaps.length) return [[0, L]];
  const out = [];
  let s = 0;
  for (const [a, b] of gaps) {
    if (a > s) out.push([s, a]);
    s = Math.max(s, b);
  }
  if (s < L) out.push([s, L]);
  return out;
}

// 圆形人体与墙体（含开启门洞）/ 家具旋转 AABB 的碰撞检测
function collidesAt(x, z, extraR = 0) {
  const R = FPS_RADIUS + extraR;
  for (const w of state.walls) {
    const L = wallLength(w);
    if (L < 0.08) continue;
    const T = w.thickness || WALL_T;
    const ux = (w.bx - w.ax) / L;
    const uy = (w.by - w.ay) / L;
    const rx = x - w.ax;
    const rz = z - w.ay;
    const s = rx * ux + rz * uy;
    const t = -rx * uy + rz * ux;
    if (Math.abs(t) > T / 2 + R) continue;
    if (s < 0 || s > L) continue;
    const blocked = wallBlockedIntervalsForWalk(w);
    for (const [a, b] of blocked) {
      if (s >= a && s <= b) return true;
    }
  }
  for (const f of state.furniture) {
    const tp = FURNITURE_TYPES[f.type];
    if (!tp) continue;
    const rot = (f.rotation || 0) * DEG;
    const ca = Math.abs(Math.cos(rot));
    const sa = Math.abs(Math.sin(rot));
    const hx = (ca * tp.w) / 2 + (sa * tp.d) / 2;
    const hz = (sa * tp.w) / 2 + (ca * tp.d) / 2;
    const dx = Math.max(Math.abs(x - f.x) - hx, 0);
    const dz = Math.max(Math.abs(z - f.y) - hz, 0);
    if (dx * dx + dz * dz < R * R) return true;
  }
  return false;
}

function findFpsSpawn() {
  // 示范户型使用手工调校的客厅西南角机位：正对沙发、茶几、餐桌与两扇采光窗
  if (ui.presetId === 'nordic' && state.walls.length > 0 && !collidesAt(0.95, 5.25, 0.12)) {
    return { x: 0.95, z: 5.25, yaw: -0.52, pitch: -0.05 };
  }
  if (!rooms.length) return { x: 0, z: 0, yaw: 0, pitch: 0 };
  const room = rooms.slice().sort((a, b) => b.area - a.area)[0];
  const poly = room.polygon;
  if (!poly || poly.length < 3) return { x: 0, z: 0, yaw: 0, pitch: 0 };
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let ax = 0, ay = 0;
  for (const p of poly) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    ax += p.x; ay += p.y;
  }
  ax /= poly.length;
  ay /= poly.length;
  const cxr = room.labelPos ? room.labelPos.x : ax;
  const cyr = room.labelPos ? room.labelPos.y : ay;
  const cands = [];
  if (room.labelPos) cands.push([room.labelPos.x, room.labelPos.y]);
  cands.push([ax, ay]);
  const step = 0.4;
  for (let gz = minY + step * 0.6; gz < maxY; gz += step) {
    for (let gx = minX + step * 0.6; gx < maxX; gx += step) {
      if (pointInPolygon2D(gx, gz, poly)) cands.push([gx, gz]);
    }
  }
  cands.sort((a, b) => Math.hypot(a[0] - cxr, a[1] - cyr) - Math.hypot(b[0] - cxr, b[1] - cyr));
  for (const [x, z] of cands) {
    if (!collidesAt(x, z, 0.22)) {
      const yaw = Math.atan2(-(cxr - x), -(cyr - z));
      return { x, z, yaw, pitch: -0.04 };
    }
  }
  return { x: ax, z: ay, yaw: 0, pitch: -0.04 };
}

function applyFpsCamera() {
  if (!camera) return;
  camera.position.set(fps.pos.x, FPS_EYE + fps.bob, fps.pos.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(fps.pitch, fps.yaw, 0);
  camera.updateMatrixWorld();
}

function applyDefaultFpsPose() {
  const sp = findFpsSpawn();
  fps.pos.set(sp.x, FPS_EYE, sp.z);
  fps.yaw = sp.yaw;
  fps.pitch = sp.pitch || 0;
  fps.bob = 0;
  fps.bobPhase = 0;
  fps.dragging = false;
  fps.initialized = true;
  applyFpsCamera();
}

function fpsIsActive() {
  return threeReady && ui.cameraMode === 'fps' && fps.initialized;
}

function updateFpsController(dt) {
  if (!fpsIsActive()) return false;
  if (ui.viewMode === '2d') return false;
  if (!state.walls.length && !state.furniture.length) return false;
  let mf = 0, mr = 0;
  if (pressedKeys.has('KeyW')) mf += 1;
  if (pressedKeys.has('KeyS')) mf -= 1;
  if (pressedKeys.has('KeyD')) mr += 1;
  if (pressedKeys.has('KeyA')) mr -= 1;
  if (mf !== 0 || mr !== 0) {
    const mag = Math.hypot(mf, mr);
    mf /= mag;
    mr /= mag;
    const running = pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight');
    const speed = FPS_WALK_SPEED * (running ? FPS_RUN_MULT : 1);
    const sy = Math.sin(fps.yaw);
    const cy = Math.cos(fps.yaw);
    const fx = -sy, fz = -cy;
    const rx = cy, rz = -sy;
    const vx = fx * mf + rx * mr;
    const vz = fz * mf + rz * mr;
    const steps = Math.max(1, Math.ceil(dt / 0.045));
    const sdt = dt / steps;
    let moved = false;
    for (let i = 0; i < steps; i++) {
      const nx = fps.pos.x + vx * speed * sdt;
      const nz = fps.pos.z + vz * speed * sdt;
      if (!collidesAt(nx, fps.pos.z)) { fps.pos.x = nx; moved = true; }
      if (!collidesAt(fps.pos.x, nz)) { fps.pos.z = nz; moved = true; }
    }
    if (moved) {
      fps.bobPhase += dt * (running ? 12.5 : 9.5);
      fps.bob = Math.sin(fps.bobPhase) * 0.016;
    } else {
      fps.bob *= Math.max(0, 1 - dt * 12);
    }
    applyFpsCamera();
    return true;
  }
  if (Math.abs(fps.bob) > 0.0006) {
    fps.bob *= Math.max(0, 1 - dt * 12);
    applyFpsCamera();
    return true;
  }
  if (fps.bob !== 0) {
    fps.bob = 0;
    applyFpsCamera();
  }
  return false;
}

function resetFpsForPreset(cleared) {
  fps.initialized = false;
  fps.dragging = false;
  fps.bob = 0;
  fps.bobPhase = 0;
  orbitSaved.valid = false;
  if (cleared) {
    fps.pos.set(0, FPS_EYE, 0);
    fps.yaw = 0;
    fps.pitch = 0;
  }
}

function resetFpsLook() {
  if (!threeReady) return;
  applyDefaultFpsPose();
  needsRender = true;
}

function setFpsPoseDebug(x, z, yaw, pitch = 0) {
  if (!threeReady) return false;
  const px = Number(x);
  const pz = Number(z);
  if (!isFinite(px) || !isFinite(pz)) return false;
  fps.pos.set(px, FPS_EYE, pz);
  fps.yaw = Number(yaw) || 0;
  fps.pitch = clamp(Number(pitch) || 0, -1.25, 1.25);
  fps.bob = 0;
  fps.bobPhase = 0;
  fps.initialized = true;
  if (ui.cameraMode === 'fps') applyFpsCamera();
  needsRender = true;
  return true;
}

/* ============================================================
   视角 / 视图切换
   ============================================================ */
function onCameraModeChange(mode) {
  if (!threeReady) return;
  if (mode === 'fps') {
    if (orbit && orbit.enabled) {
      orbitSaved.pos.copy(camera.position);
      orbitSaved.target.copy(orbit.target);
      orbitSaved.valid = true;
    }
    if (orbit) orbit.enabled = false;
    camera.fov = FPS_WALK_FOV;
    camera.updateProjectionMatrix();
    pane3d.classList.add('is-fps');
    canvas3d.style.cursor = 'grab';
    if (!fps.initialized) applyDefaultFpsPose();
    else applyFpsCamera();
    rebuild3DNow();       // 切换为真实天花板并重建整屋（保持当前漫游机位）
    snapWallFadeAll();    // 漫游模式下四面墙体均不透明
    update3DHud();
    needsRender = true;
    showToast('第一人称漫游已开启 · WASD 行走 · 按住左键拖拽环视', 'info');
  } else {
    fps.dragging = false;
    pane3d.classList.remove('is-fps');
    canvas3d.style.cursor = 'grab';
    if (orbit) orbit.enabled = true;
    camera.fov = FPS_ORBIT_FOV;
    camera.updateProjectionMatrix();
    if (orbitSaved.valid) {
      camera.position.copy(orbitSaved.pos);
      if (orbit) {
        const prevDamping = orbit.enableDamping;
        orbit.enableDamping = false;
        orbit.update(); // 清掉可能残留的惯性
        orbit.target.copy(orbitSaved.target);
        orbit.update();
        orbit.enableDamping = prevDamping;
      }
    } else {
      fitOrbitToBounds();
    }
    rebuild3DNow();       // 移除天花板，恢复无顶盖鸟瞰与投影屋顶
    snapWallFadeAll();
    update3DHud();
    needsRender = true;
    showToast('已切回上帝鸟瞰视角', 'info');
  }
}

function onViewModeChange() {
  if (!threeReady) return;
  resize3D();
  if (ui.cameraMode === 'fps' && fps.initialized) applyFpsCamera();
  needsRender = true;
}

/* ============================================================
   调试 / 投影接口
   ============================================================ */
function projectWorldToClient(x, y, z) {
  if (!threeReady || !camera || !renderer) return null;
  tmpVec3.set(x, y, z).project(camera);
  const rect = renderer.domElement.getBoundingClientRect();
  return {
    x: rect.left + (tmpVec3.x * 0.5 + 0.5) * rect.width,
    y: rect.top + (-tmpVec3.y * 0.5 + 0.5) * rect.height,
    ndcZ: tmpVec3.z,
    visible: tmpVec3.z > -1 && tmpVec3.z < 1 && Math.abs(tmpVec3.x) <= 1 && Math.abs(tmpVec3.y) <= 1,
  };
}

function getDoorScreenPos3D(id) {
  if (!threeReady) return null;
  const data = doorPivots.get(id);
  if (!data) return null;
  data.pivot.updateMatrixWorld(true);
  const worldPos = data.pivot.localToWorld(new THREE.Vector3(data.leafW * 0.5, 1.02, 0));
  const p = projectWorldToClient(worldPos.x, worldPos.y, worldPos.z);
  if (!p) return null;
  return { x: p.x, y: p.y, visible: p.visible, ndcZ: p.ndcZ };
}

function get3DDiagnostics() {
  if (!threeReady) return { ready: false };
  return {
    ready: true,
    webgl2: !!(renderer && renderer.capabilities && renderer.capabilities.isWebGL2),
    frames: frameCount,
    buildCount,
    lastBuildMs,
    calls: renderer ? renderer.info.render.calls : 0,
    triangles: renderer ? renderer.info.render.triangles : 0,
    wallGroups: wallGroups.length,
    floorMeshes: floorMeshes.length,
    furnitureGroups: furnitureGroupCount,
    doorCount: state.openings.filter((o) => o.kind === 'door').length,
    windowCount: state.openings.filter((o) => o.kind === 'window').length,
    doorPivots: doorPivots.size,
    lampLights: lampFixtures.length,
    ceilingLights: ceilingFixtures.length,
    lighting: settings.lighting,
    floorMat: settings.floorMat,
    wallMat: settings.wallMat,
    cameraMode: ui.cameraMode,
    orbitEnabled: !!(orbit && orbit.enabled),
    fpsActive: ui.cameraMode === 'fps' && fps.initialized,
    fov: camera ? Number(camera.fov.toFixed(1)) : 0,
    cameraPos: camera ? camera.position.toArray().map((v) => Number(v.toFixed(3))) : null,
    cameraRot: camera ? [Number(camera.rotation.x.toFixed(3)), Number(camera.rotation.y.toFixed(3))] : null,
    target: orbit ? orbit.target.toArray().map((v) => Number(v.toFixed(3))) : null,
    fpsPose: {
      x: Number(fps.pos.x.toFixed(3)),
      z: Number(fps.pos.z.toFixed(3)),
      yaw: Number(fps.yaw.toFixed(3)),
      pitch: Number(fps.pitch.toFixed(3)),
    },
    ceilingMeshes: ceilingMeshCount,
    hasVisibleCeiling: typeof hasVisibleCeiling === 'function' ? !!hasVisibleCeiling() : false,
    lightParams: {
      sun: sunLight ? Number(sunLight.intensity.toFixed(2)) : 0,
      hemi: hemiLight ? Number(hemiLight.intensity.toFixed(2)) : 0,
      ambient: ambientLight ? Number(ambientLight.intensity.toFixed(2)) : 0,
      ceiling: ceilingFixtures[0] ? Number(ceilingFixtures[0].light.intensity.toFixed(2)) : 0,
      lamp: lampFixtures[0] ? Number(lampFixtures[0].light.intensity.toFixed(2)) : 0,
      ceilingColor: ceilingFixtures[0] ? '#' + ceilingFixtures[0].light.color.getHexString() : null,
      lampColor: lampFixtures[0] ? '#' + lampFixtures[0].light.color.getHexString() : null,
    },
    planRadius,
    floorKeyOnMesh: floorMeshes[0] && floorMeshes[0].material ? floorMeshes[0].material.userData.floorKey : null,
    floorRepeat: floorMeshes[0] && floorMeshes[0].material && floorMeshes[0].material.map ? Number(floorMeshes[0].material.map.repeat.x.toFixed(4)) : null,
    wallKeyOnMesh: wallGroups[0] ? (() => { for (const mm of wallGroups[0].mats) if (mm.userData.wallKey) return mm.userData.wallKey; return null; })() : null,
    doorsOpen: state.openings.filter((o) => o.kind === 'door' && o.open).length,
    shadowMapSize: sunLight && sunLight.shadow ? sunLight.shadow.mapSize.x : 0,
    shadowAllocated: !!(sunLight && sunLight.shadow && sunLight.shadow.map),
    wallState: wallGroups.map((wg) => {
      const arr = Array.from(wg.mats);
      const wmat = arr.find((mm) => mm.userData && mm.userData.wallKey);
      return {
        id: wg.wall.id,
        fade: Number((wg.fadeApplied < 0 ? 1 : wg.fadeApplied).toFixed(3)),
        fadeEligible: !!wg.fadeEligible,
        opacity: Number((arr.reduce((s, mm) => s + mm.opacity, 0) / Math.max(1, arr.length)).toFixed(3)),
        wallOpacity: wmat ? Number(wmat.opacity.toFixed(3)) : null,
        transparentCount: arr.filter((mm) => mm.transparent).length,
      };
    }),
  };
}

/* ============================================================
   渲染循环
   ============================================================ */
function animate3D(now) {
  requestAnimationFrame(animate3D);
  if (!threeReady) return;
  const dt = Math.min(0.25, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  let need = false;
  if (doorAnimating) {
    if (updateDoorAnimations(now)) need = true;
  }
  if (typeof updateFpsController === 'function') {
    if (updateFpsController(dt)) need = true;
  }
  if (orbit && orbit.enabled) {
    if (orbit.update()) need = true;
  }
  if (typeof updateOrbitWallFade === 'function') {
    if (updateOrbitWallFade(dt)) need = true;
  }
  if (needsRender || need) {
    needsRender = false;
    renderer.render(scene, camera);
    frameCount++;
  }
}