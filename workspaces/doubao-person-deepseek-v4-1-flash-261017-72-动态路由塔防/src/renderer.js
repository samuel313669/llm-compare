// WebGL2 场景渲染器：静态地图/陈设、塔/敌人/Boss 实例、阴影、泛光后处理、3D 特效
import {
  Camera, mat4Identity, mat4Mul, mat4Translate as T, mat4RotX as RX, mat4RotY as RY, mat4RotZ as RZ,
  mat4Scale as S, mat4LookAt, mat4Ortho, hexToRgb, clamp, lerp, approachAngle, shortAngle, DEG,
} from './math.js';
import {
  createProgram, makeVAO, deleteVAO, PostFX,
  MESH_VS, MESH_FS, DEPTH_VS, DEPTH_FS, SURFACE_VS, SURFACE_FS, FX_VS, FX_FS, SKY_VS, SKY_FS,
} from './gl.js';
import { TILE, buildBoardSurface, buildLayerPlane, shade } from './meshbuild.js';
import {
  buildTowerModel, buildEnemyModel, buildNodeModel, buildPortalModel, buildExitModel,
  buildPropModel, buildDistantModel,
} from './models.js';
import { ENEMY_DEFS, TOWER_DEFS } from './content.js';
import { Overlay } from './overlay.js';

const MESH_ATTRS = [{ loc: 0, size: 3 }, { loc: 1, size: 3 }, { loc: 2, size: 4 }, { loc: 3, size: 1 }];
const SURFACE_ATTRS = [{ loc: 0, size: 3 }, { loc: 1, size: 3 }, { loc: 2, size: 3 }, { loc: 3, size: 1 }, { loc: 4, size: 2 }, { loc: 5, size: 1 }];
const FX_ATTRS = [{ loc: 0, size: 3 }, { loc: 1, size: 4 }, { loc: 2, size: 2 }, { loc: 3, size: 1 }];

export const PALETTES = {
  'map-1': {
    bgTop: [0.015, 0.04, 0.085], bgBottom: [0.03, 0.095, 0.14], horizon: [0.1, 0.48, 0.58], accent: [0.22, 0.86, 1.0],
    fog: [0.028, 0.07, 0.11], fogDensity: 0.0092,
    sky: [0.2, 0.4, 0.56], ground: [0.035, 0.07, 0.1], light: [0.95, 0.98, 1.0], rim: [0.2, 0.65, 0.85],
    lightDir: [0.38, 0.86, 0.34],
    link: '#1f6f86', old: '#a5762c', platform: '#2a435e', node: '#2a5a7c', entrance: '#256b8a',
    exit: '#2c86a8', obstacle: '#152c42', side: '#0f2236', base: '#0a1726',
    layers: ['#2bd4ff', '#2a86ff', '#7f6bff'], exitColor: '#3fd9ff',
    entranceColors: { A: '#45d7ff', B: '#ffb347', C: '#ff6bd6' }, seed: 1,
  },
  'map-2': {
    bgTop: [0.035, 0.022, 0.085], bgBottom: [0.09, 0.05, 0.16], horizon: [0.42, 0.2, 0.72], accent: [1.0, 0.56, 0.24],
    fog: [0.065, 0.04, 0.125], fogDensity: 0.0088,
    sky: [0.22, 0.17, 0.42], ground: [0.055, 0.03, 0.09], light: [1.0, 0.92, 0.86], rim: [0.72, 0.4, 1.0],
    lightDir: [-0.3, 0.85, 0.42],
    link: '#5a3aa8', old: '#a86a2a', platform: '#38285e', node: '#5a3b8c', entrance: '#7e4ad6',
    exit: '#c96d25', obstacle: '#241a3f', side: '#181030', base: '#110a22',
    layers: ['#b06bff', '#ff9d4d', '#5ad1ff'], exitColor: '#ff9d4d',
    entranceColors: { A: '#b06bff', B: '#ff9d4d', C: '#ff6bd6' }, seed: 2,
  },
  'map-3': {
    bgTop: [0.05, 0.032, 0.015], bgBottom: [0.1, 0.06, 0.02], horizon: [0.58, 0.32, 0.09], accent: [1.0, 0.7, 0.28],
    fog: [0.08, 0.048, 0.02], fogDensity: 0.0096,
    sky: [0.32, 0.26, 0.17], ground: [0.085, 0.052, 0.025], light: [1.0, 0.9, 0.72], rim: [1.0, 0.55, 0.2],
    lightDir: [0.34, 0.84, -0.42],
    link: '#a06c1e', old: '#8a3f24', platform: '#49351f', node: '#6e4a1f', entrance: '#b66f22',
    exit: '#e0a030', obstacle: '#2d2010', side: '#1d1409', base: '#140c06',
    layers: ['#ffb347', '#ff6b3d', '#ffe08a'], exitColor: '#ffc95a',
    entranceColors: { A: '#ffb347', B: '#ff7a45', C: '#ff6bd6' }, seed: 3,
  },
};

const TOWER_SCALE = { firewall: 0.86, honeypot: 0.86, gatekeeper: 0.85, interceptor: 0.88, sandbox: 0.88, repair: 0.86 };
const ENEMY_SCALE = {
  worm: 0.74, flood: 0.9, trojan: 0.84, ransomware: 0.88, packer: 0.9, hotspot: 0.92,
  wanKui: 0.98, mirage: 1.02, zheYing: 0.84,
};
const ENEMY_RGB = {};
const lcCache = new Map();
/** sRGB hex → 线性空间 rgb（缓存在案，避免每帧重复换算） */
function LC(hex) {
  let c = lcCache.get(hex);
  if (!c) {
    const s = hexToRgb(hex);
    c = [Math.pow(s[0], 2.2), Math.pow(s[1], 2.2), Math.pow(s[2], 2.2)];
    lcCache.set(hex, c);
  }
  return c;
}
function LV(arr) { return arr.map((v) => Math.pow(clamp(v, 0, 1), 2.2)); }
export function enemyRgb(type) {
  if (!ENEMY_RGB[type]) ENEMY_RGB[type] = LC(ENEMY_DEFS[type]?.color || '#ffffff');
  return ENEMY_RGB[type];
}
const TOWER_RGB = {};
export function towerRgb(type) {
  if (!TOWER_RGB[type]) TOWER_RGB[type] = LC(TOWER_DEFS[type]?.color || '#ffffff');
  return TOWER_RGB[type];
}
export function alphaRgb(rgb, a) { return [rgb[0], rgb[1], rgb[2], a]; }
const ENTRANCE_ORDER = ['A', 'B', 'C', 'D'];

function hash01(a, b, salt = 0) {
  let h = (a * 374761393 + b * 668265263 + salt * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------------------
// 动态特效顶点批处理（加色混合）：pos3 + rgba + uv2 + mode1
// ---------------------------------------------------------------------------
class FxBatch {
  constructor(capVerts = 90000) {
    this.cap = capVerts;
    this.data = new Float32Array(capVerts * 10);
    this.n = 0;
  }
  reset() { this.n = 0; }
  vert(x, y, z, r, g, b, a, u, v, mode) {
    if (this.n >= this.cap) return;
    const o = this.n * 10;
    const d = this.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z;
    d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = a;
    d[o + 7] = u; d[o + 8] = v; d[o + 9] = mode;
    this.n++;
  }
  quad(p0, p1, p2, p3, rgb, a, mode = 0, uvs = null) {
    const uv = uvs || [[0, 0], [1, 0], [1, 1], [0, 1]];
    this.vert(p0[0], p0[1], p0[2], rgb[0], rgb[1], rgb[2], a, uv[0][0], uv[0][1], mode);
    this.vert(p1[0], p1[1], p1[2], rgb[0], rgb[1], rgb[2], a, uv[1][0], uv[1][1], mode);
    this.vert(p2[0], p2[1], p2[2], rgb[0], rgb[1], rgb[2], a, uv[2][0], uv[2][1], mode);
    this.vert(p0[0], p0[1], p0[2], rgb[0], rgb[1], rgb[2], a, uv[0][0], uv[0][1], mode);
    this.vert(p2[0], p2[1], p2[2], rgb[0], rgb[1], rgb[2], a, uv[2][0], uv[2][1], mode);
    this.vert(p3[0], p3[1], p3[2], rgb[0], rgb[1], rgb[2], a, uv[3][0], uv[3][1], mode);
  }
  tri(p0, p1, p2, rgb, a, mode = 0) {
    this.vert(p0[0], p0[1], p0[2], rgb[0], rgb[1], rgb[2], a, 0.5, 0.5, mode);
    this.vert(p1[0], p1[1], p1[2], rgb[0], rgb[1], rgb[2], a, 0.5, 0.5, mode);
    this.vert(p2[0], p2[1], p2[2], rgb[0], rgb[1], rgb[2], a, 0.5, 0.5, mode);
  }
}

const ENEMY_NAMES = { worm: '蠕虫', flood: '洪泛团', trojan: '木马', ransomware: '勒索者', packer: '加壳器', hotspot: '伪热点', wanKui: '万傀', mirage: '蜃楼', zheYing: '蛰影' };

export class Renderer {
  constructor(canvas, overlayCanvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl2', {
      antialias: false, alpha: false, depth: true, stencil: false,
      preserveDrawingBuffer: true, powerPreference: 'high-performance',
    });
    if (!this.gl) throw new Error('当前浏览器不支持 WebGL2，无法渲染 3D 战场');
    const gl = this.gl;
    gl.getExtension('OES_standard_derivatives');
    this.camera = new Camera();
    this.post = new PostFX(gl);
    this.progs = {
      mesh: createProgram(gl, MESH_VS, MESH_FS, 'mesh'),
      depth: createProgram(gl, DEPTH_VS, DEPTH_FS, 'depth'),
      surface: createProgram(gl, SURFACE_VS, SURFACE_FS, 'surface'),
      fx: createProgram(gl, FX_VS, FX_FS, 'fx'),
      sky: createProgram(gl, SKY_VS, SKY_FS, 'sky'),
    };
    this.emptyVao = gl.createVertexArray();
    this.models = new Map();
    this.scene = null;
    this.fxBatch = new FxBatch(100000);
    this.fxVAO = gl.createVertexArray();
    this.fxBuf = gl.createBuffer();
    gl.bindVertexArray(this.fxVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.fxBatch.data.byteLength, gl.DYNAMIC_DRAW);
    let off = 0;
    for (const a of FX_ATTRS) {
      gl.enableVertexAttribArray(a.loc);
      gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, 40, off * 4);
      off += a.size;
    }
    gl.bindVertexArray(null);
    this.initShadow();
    this.overlay = new Overlay(overlayCanvas);
    this.time = 0;
    this.vp = mat4Identity();
    this.views = { enemies: new Map(), towers: new Map(), nodes: new Map() };
    this.particles = [];
    this.floaters = [];
    this.hurtFlash = 0;
    this.shake = 0;
    this.width = 1280; this.height = 720; this.dpr = 1;
    this.bossIntro = null;
    // 粒子特效使用可复位的伪随机序列：同一局/同一导出帧序列重放时画面完全一致
    this._fxSeed = 20261228;
    this._fxRng = this._fxSeed;
  }

  _fxRand() {
    let x = this._fxRng | 0;
    if (!x) x = 20261228;
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    this._fxRng = x | 0;
    return ((x >>> 0) % 1000003) / 1000003;
  }

  initShadow() {
    const gl = this.gl;
    const size = 2048;
    this.shadow = { size };
    this.shadow.tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadow.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadow.fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadow.tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize(cssW, cssH, dpr) {
    this.width = cssW; this.height = cssH; this.dpr = Math.min(dpr || 1, 2);
    const pw = Math.max(2, Math.floor(cssW * this.dpr)), ph = Math.max(2, Math.floor(cssH * this.dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw; this.canvas.height = ph;
    }
    this.overlay.resize(cssW, cssH, this.dpr);
    this.post.resize(pw, ph);
    const margins = { top: Math.min(82, cssH * 0.095), bottom: Math.min(116, cssH * 0.14), side: Math.min(26, cssW * 0.025) };
    this.camera.resize(cssW, cssH, margins);
  }

  getModel(key, builder) {
    let m = this.models.get(key);
    if (!m) {
      const built = builder();
      const vao = makeVAO(this.gl, built.data, MESH_ATTRS);
      m = { key, vao: vao.vao, buf: vao.buf, count: vao.count, pivots: built.pivots };
      this.models.set(key, m);
    }
    return m;
  }

  towerModelKey(type, level, branch) {
    return `tower:${type}:${level >= 2 ? 2 : 1}:${level >= 2 && branch ? branch : 'base'}`;
  }

  getTowerModel(type, level, branch) {
    const key = this.towerModelKey(type, level, branch);
    return this.getModel(key, () => buildTowerModel(type, level, branch));
  }

  getEnemyModel(type) {
    const key = `enemy:${type}`;
    return this.getModel(key, () => buildEnemyModel(type));
  }

  world(gx, gy, y = 0) {
    const cols = this.scene ? this.scene.cols : 15, rows = this.scene ? this.scene.rows : 9;
    return [(gx - (cols - 1) / 2) * TILE, y, (gy - (rows - 1) / 2) * TILE];
  }

  project(p) {
    return this.camera.project(this.vp, p);
  }

  projectGrid(gx, gy, y = 0) {
    return this.project(this.world(gx, gy, y));
  }

  pickCell(sx, sy) {
    const hit = this.camera.screenToWorld(sx, sy, 0.2);
    if (!hit || !this.scene) return null;
    const cols = this.scene.cols, rows = this.scene.rows;
    const gx = Math.round(hit[0] / TILE + (cols - 1) / 2);
    const gy = Math.round(hit[2] / TILE + (rows - 1) / 2);
    if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) return null;
    return gy * cols + gx;
  }

  // -------------------------------------------------------------------------
  // 场景装载
  // -------------------------------------------------------------------------
  setScene(game) {
    const gl = this.gl;
    const old = this.scene;
    if (old) {
      deleteVAO(gl, old.board);
      for (const l of old.layers) deleteVAO(gl, l.vao);
      deleteVAO(gl, old.ground);
      deleteVAO(gl, old.distant);
    }
    const map = game.map;
    const cols = game.cols, rows = game.rows;
    const mapId = game.mapId;
    const palette = PALETTES[mapId] || PALETTES['map-1'];
    // 着色器在线性空间运算：把 sRGB 调色板转换为线性光
    const pal = {
      ...palette,
      bgTop: LV(palette.bgTop), bgBottom: LV(palette.bgBottom), horizon: LV(palette.horizon),
      accent: LV(palette.accent), fog: LV(palette.fog), sky: LV(palette.sky), ground: LV(palette.ground),
      light: palette.light, rim: LV(palette.rim),
    };
    const boardData = buildBoardSurface(map, palette, cols, rows).data;
    const boardVAO = makeVAO(gl, boardData, SURFACE_ATTRS);
    const board = { vao: boardVAO.vao, buf: boardVAO.buf, count: boardVAO.count };
    const layerDefs = [
      { y: -1.55, w: cols * TILE + 3.0, d: rows * TILE + 3.0, color: palette.layers[0], alpha: 0.24 },
      { y: -3.0, w: cols * TILE + 5.6, d: rows * TILE + 5.6, color: palette.layers[1], alpha: 0.15 },
      { y: -4.4, w: cols * TILE + 8.4, d: rows * TILE + 8.4, color: palette.layers[2], alpha: 0.09 },
    ];
    const layers = layerDefs.map((d) => {
      const lin = LC(d.color);
      const v = makeVAO(gl, buildLayerPlane(d.w, d.d, d.y, lin, 0.55, 3.4, 2.1).data, SURFACE_ATTRS);
      return { ...d, vao: v.vao, buf: v.buf, count: v.count, rgb: lin };
    });
    const ground = makeVAO(gl, buildLayerPlane(100, 100, -6.2, LC(palette.base), 0.2, 16, 10).data, SURFACE_ATTRS);
    const distantBuilt = buildDistantModel(palette, palette.seed);
    const distantVAO = makeVAO(gl, distantBuilt.data, MESH_ATTRS);
    const distant = { vao: distantVAO.vao, buf: distantVAO.buf, count: distantVAO.count, pivots: distantBuilt.pivots };

    const W = (gx, gy) => this.world(gx, gy, 0);
    // 静态陈设
    const props = [];
    const propSpin = { 'map-1': [['y', 1.8], ['y', 2.6], ['y', 0.5], ['y', 0.7], null], 'map-2': [['y', 1.1], ['y', 0.6], ['x', 1.3], ['y', 0.4], null], 'map-3': [['y', 0.8], null, ['x', 2.4], ['y', 0.6], ['x', 1.6]] };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = map.tiles[r * cols + c];
        if (t.type !== 'obstacle') continue;
        const h = hash01(c, r, palette.seed);
        if (h < 0.16) continue;
        const variant = Math.floor(hash01(c, r, palette.seed + 7) * 5);
        const w = W(c, r);
        const spin = propSpin[mapId] ? propSpin[mapId][variant] : null;
        props.push({
          mesh: `prop:${mapId}:${variant}`, mapId, variant,
          x: w[0], y: 0.56, z: w[2],
          yaw: Math.floor(hash01(c, r, palette.seed + 13) * 4) * (Math.PI / 2) + (hash01(c, r, 5) - 0.5) * 0.25,
          scale: 0.8 + hash01(c, r, palette.seed + 23) * 0.16,
          spinAxis: spin ? spin[0] : null, spinSpeed: spin ? spin[1] : 0,
          phase: hash01(c, r, palette.seed + 31) * 6.28,
        });
      }
    }
    // 入口 / 出口
    const entrances = map.entrances.map((e, i) => {
      const colorKey = e.entranceId || ENTRANCE_ORDER[i];
      const color = palette.entranceColors[colorKey] || palette.entranceColors[ENTRANCE_ORDER[i % 3]];
      let dx = 0, dy = 0;
      if (e.x === 0) dx = 1; else if (e.x === cols - 1) dx = -1; else if (e.y === 0) dy = 1; else if (e.y === rows - 1) dy = -1;
      if (!dx && !dy) dx = 1;
      return {
        id: colorKey, color: LC(color), colorHex: color,
        cell: e.idx, gx: e.x, gy: e.y, dirx: dx, diry: dy,
        yaw: Math.atan2(-dy, dx), phase: i * 1.7,
      };
    });
    const exits = map.exits.map((e, i) => ({
      id: e.exitId || 'X', cell: e.idx, gx: e.x, gy: e.y,
      colorHex: palette.exitColor, color: LC(palette.exitColor), phase: i * 2.1,
      yaw: Math.atan2(-(e.y - (rows - 1) / 2), -(e.x - (cols - 1) / 2)) + Math.PI,
    }));
    // 点光源：出口 + 入口 + 中心
    const lights = [];
    for (const ex of exits) {
      const w = W(ex.gx, ex.gy);
      lights.push({ pos: [w[0], 1.7, w[2]], color: [ex.color[0] * 0.95, ex.color[1] * 0.95, ex.color[2] * 0.95], range: 9.5 });
    }
    for (const en of entrances) {
      const w = W(en.gx, en.gy);
      lights.push({ pos: [w[0], 1.9, w[2]], color: [en.color[0] * 0.9, en.color[1] * 0.9, en.color[2] * 0.9], range: 7.2 });
    }
    lights.push({ pos: [0, 3.6, 0], color: [palette.accent[0] * 0.55, palette.accent[1] * 0.55, palette.accent[2] * 0.55], range: 16 });
    while (lights.length < 6) {
      const a = lights.length * 1.9;
      lights.push({ pos: [Math.cos(a) * 11, 2.2, Math.sin(a) * 7], color: [palette.accent[0] * 0.35, palette.accent[1] * 0.35, palette.accent[2] * 0.35], range: 9 });
    }
    const lightDir = palette.lightDir;
    const ll = Math.hypot(...lightDir);
    const ld = [lightDir[0] / ll, lightDir[1] / ll, lightDir[2] / ll];
    const lightPos = [ld[0] * 34, ld[1] * 34, ld[2] * 34];
    const lightVP = mat4Mul(mat4Ortho(-18, 18, -14, 14, 1, 70), mat4LookAt(lightPos, [0, 0, 0], [0, 1, 0]));

    this.scene = {
      mapId, map, cols, rows, palette, pal, board, layers, ground: { vao: ground.vao, buf: ground.buf, count: ground.count }, distant,
      props, entrances, exits, lights, lightDir: ld, lightVP,
      entranceColor: (id) => LC(palette.entranceColors[id] || '#45d7ff'),
    };
    this.time = 0;
    this._fxRng = this._fxSeed;
    this.views = { enemies: new Map(), towers: new Map(), nodes: new Map() };
    this.particles = [];
    this.floaters = [];
    this.hurtFlash = 0;
    this.shake = 0;
    this.bossIntro = null;
    this.camera.resetView(cols, rows, true, 0.55);
  }

  // -------------------------------------------------------------------------
  // 事件 → 粒子 / 浮动文字 / 震屏
  // -------------------------------------------------------------------------
  spawnBurst(gx, gy, rgb, count = 10, power = 1, y = 0.5) {
    const rnd = () => this._fxRand();
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const sp = (0.5 + rnd() * 1.6) * power;
      this.particles.push({
        gx, gy, y: y + rnd() * 0.4,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (0.4 + rnd() * 1.6) * power,
        grav: 3.2, life: 0.45 + rnd() * 0.55, max: 1, size: (0.07 + rnd() * 0.1) * (0.8 + power * 0.3),
        rgb, delay: 0,
      });
      const p = this.particles[this.particles.length - 1];
      p.max = p.life;
    }
  }

  addFloater(gx, gy, text, rgb, opts = {}) {
    this.floaters.push({
      gx, gy, text, rgb, born: this.time, life: opts.life || 1.15,
      y: opts.y ?? 1.7, size: opts.size || 14, wy: opts.worldY ?? null, rise: opts.rise ?? 55,
    });
  }

  onEvents(events, game) {
    const cols = this.scene ? this.scene.cols : 15;
    for (const ev of events) {
      switch (ev.type) {
        case 'towerPlaced': {
          const c = ev.cell % cols, r = Math.floor(ev.cell / cols);
          this.spawnBurst(c, r, towerRgb(ev.towerType), 10, 0.8, 0.6);
          break;
        }
        case 'towerUpgraded': {
          const t = game.towerById(ev.towerId);
          if (t) this.spawnBurst(t.cell % cols, Math.floor(t.cell / cols), towerRgb(ev.towerType), 16, 1.1, 0.7);
          this.addFloater(t ? t.cell % cols : 0, t ? Math.floor(t.cell / cols) : 0, '升级完成', [0.7, 1.0, 1.0], { size: 15 });
          break;
        }
        case 'towerDestroyed': {
          const c = ev.cell % cols, r = Math.floor(ev.cell / cols);
          this.spawnBurst(c, r, [1.0, 0.62, 0.33], 26, 1.6, 0.6);
          this.addFloater(c, r, '防线被摧毁', [1.0, 0.45, 0.35], { size: 15 });
          this.shake = Math.max(this.shake, 0.45);
          break;
        }
        case 'towerSold': {
          const c = ev.cell % cols, r = Math.floor(ev.cell / cols);
          this.spawnBurst(c, r, [0.55, 0.85, 1.0], 8, 0.6, 0.5);
          break;
        }
        case 'itemUsed': {
          const c = ev.center ? ev.center.x : (ev.cell != null ? ev.cell % cols : 0);
          const r = ev.center ? ev.center.y : (ev.cell != null ? Math.floor(ev.cell / cols) : 0);
          const col = ev.itemId === 'isolator' ? [0.35, 0.85, 1.0] : ev.itemId === 'downgrade' ? [1.0, 0.72, 0.3] : [0.45, 0.95, 0.55];
          this.spawnBurst(c, r, col, 14, 1.0, 0.4);
          break;
        }
        case 'enemyKilled': {
          const col = enemyRgb(ev.enemyType);
          this.spawnBurst(ev.x, ev.y, col, ev.boss ? 46 : 10, ev.boss ? 2.4 : 1.0, ev.boss ? 1.0 : 0.45);
          if (ev.boss) {
            this.addFloater(ev.x, ev.y, `${ENEMY_NAMES[ev.enemyType] || 'Boss'} 已击破`, [1, 0.9, 0.55], { size: 20, life: 1.8 });
            this.shake = Math.max(this.shake, 0.6);
          }
          if (ev.reward && ev.reward.compute) this.addFloater(ev.x, ev.y, `+${ev.reward.compute} 算力`, [0.45, 0.9, 1.0], { size: 13 });
          if (ev.reward && ev.reward.intel) this.addFloater(ev.x, ev.y, `+${ev.reward.intel} 情报`, [1.0, 0.8, 0.4], { size: 13, y: 1.95 });
          break;
        }
        case 'enemyLeaked': {
          this.hurtFlash = Math.min(1, this.hurtFlash + (ev.boss ? 0.85 : 0.42));
          this.addFloater(ev.x, ev.y, `核心完整度 -${ev.leak}`, [1.0, 0.35, 0.35], { size: 16, life: 1.3 });
          this.spawnBurst(ev.x, ev.y, [1.0, 0.3, 0.3], ev.boss ? 30 : 8, 1.1, 0.8);
          this.shake = Math.max(this.shake, ev.boss ? 0.7 : 0.22);
          break;
        }
        case 'bossSpawn': {
          this.addFloater(ev.x ?? game.state.exitPos?.x ?? 7, ev.y ?? 4, `${ENEMY_NAMES[ev.bossType] || 'Boss'} 降临`, enemyRgb(ev.bossType), { size: 24, life: 2.0, y: 2.6 });
          this.shake = Math.max(this.shake, 0.45);
          this.bossIntro = { type: ev.bossType, until: this.time + 2.6 };
          break;
        }
        case 'bossWarning': {
          this.addFloater(ev.x ?? 7, ev.y ?? 4, ev.kind === 'surge' ? '⚠ 洪峰预警' : ev.kind === 'blackhole' ? '⚠ 伪路由黑洞' : '⚠ 链路封锁', [1.0, 0.4, 0.4], { size: 18, life: 1.5, y: 2.4 });
          this.shake = Math.max(this.shake, 0.25);
          break;
        }
        case 'bossPhase': {
          this.shake = Math.max(this.shake, 0.55);
          break;
        }
        case 'bossStorm': {
          this.shake = Math.max(this.shake, 0.8);
          this.hurtFlash = Math.min(1, this.hurtFlash + 0.35);
          break;
        }
        case 'bossSurge': {
          this.shake = Math.max(this.shake, 0.8);
          break;
        }
        case 'payloadTriggered': {
          this.shake = Math.max(this.shake, 0.4);
          this.addFloater(ev.x, ev.y, '木马载荷爆发', [0.85, 0.55, 1.0], { size: 15 });
          break;
        }
        case 'shieldBroken': {
          this.spawnBurst(ev.x ?? 0, ev.y ?? 0, [0.9, 0.85, 0.4], 8, 1.0, 0.5);
          break;
        }
        case 'nodeAttacked': {
          const c = ev.cell % cols, r = Math.floor(ev.cell / cols);
          this.spawnBurst(c, r, [1.0, 0.55, 0.25], 3, 0.7, 0.35);
          this.shake = Math.max(this.shake, 0.08);
          break;
        }
        case 'gameOver': {
          this.shake = Math.max(this.shake, ev.result === 'win' ? 0.3 : 0.9);
          break;
        }
        default: break;
      }
    }
  }

  // -------------------------------------------------------------------------
  // 每帧绘制
  // -------------------------------------------------------------------------
  draw(game, dt, view = {}) {
    const gl = this.gl;
    const scene = this.scene;
    if (!scene) return;
    dt = clamp(dt, 0, 0.1);
    this.time += dt;
    this.view = view;
    this.camera.update(dt);
    this.vp = this.camera.viewProj();
    const cam = this.camera;
    const camPos = cam.eye;
    const pal = scene.pal;

    // 屏幕震动
    let vp = this.vp;
    if (this.shake > 0.002) {
      const s = this.shake * 0.08;
      const jx = Math.sin(this.time * 71.3) * s, jy = Math.sin(this.time * 63.7 + 1.3) * s * 0.6;
      vp = mat4Mul(mat4Mul(T(0, 0, 0), this.vp), mat4Identity());
      // 直接对投影矩阵做平移微扰
      vp = [...this.vp];
      vp[12] += jx; vp[13] += jy;
      this.shake = Math.max(0, this.shake - dt * 2.6);
    }
    this.vpDraw = vp;
    this.fxBatch.reset();
    this.collectFx(game, view, dt);
    const draws = this.collectDraws(game, view, dt, cam);

    // ---------------- 阴影通道 ----------------
    const depth = this.progs.depth;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fbo);
    gl.viewport(0, 0, this.shadow.size, this.shadow.size);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(depth.program);
    gl.uniformMatrix4fv(depth.u.uLightVP, false, scene.lightVP);
    for (const d of draws) {
      if (!d.shadow || d.alpha < 0.98) continue;
      gl.uniformMatrix4fv(depth.u.uModel, false, d.model);
      gl.uniformMatrix4fv(depth.u.uPart, false, d.parts);
      gl.bindVertexArray(d.mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, d.mesh.count);
    }

    // ---------------- 主场景（离屏 FBO） ----------------
    this.post.bindScene();
    gl.clearColor(pal.fog[0], pal.fog[1], pal.fog[2], 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // 天空
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    const sky = this.progs.sky;
    gl.useProgram(sky.program);
    gl.uniform3fv(sky.u.uTop, pal.bgTop);
    gl.uniform3fv(sky.u.uBottom, pal.bgBottom);
    gl.uniform3fv(sky.u.uAccent, pal.accent);
    gl.uniform3fv(sky.u.uHorizon, pal.horizon);
    gl.uniform1f(sky.u.uTime, this.time);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);

    // 协议层（半透明，先画，不写深度）
    const surf = this.progs.surface;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(surf.program);
    this.setSurfaceUniforms(surf, scene, camPos);
    gl.uniformMatrix4fv(surf.u.uModel, false, mat4Identity());
    const drawSurf = (obj, alpha, yOff = 0) => {
      if (yOff) gl.uniformMatrix4fv(surf.u.uModel, false, T(0, yOff, 0));
      gl.uniform1f(surf.u.uAlpha, alpha);
      gl.bindVertexArray(obj.vao);
      gl.drawArrays(gl.TRIANGLES, 0, obj.count);
      if (yOff) gl.uniformMatrix4fv(surf.u.uModel, false, mat4Identity());
    };
    drawSurf(scene.ground, 0.3);
    for (const l of scene.layers) {
      gl.uniform3fv(surf.u.uAccent, l.rgb);
      drawSurf(l, l.alpha);
    }
    gl.uniform3fv(surf.u.uAccent, pal.accent);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    drawSurf(scene.board, 1.0);

    // 通用网格通道
    const mesh = this.progs.mesh;
    gl.useProgram(mesh.program);
    this.setMeshUniforms(mesh, scene, camPos);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadow.tex);
    gl.uniform1i(mesh.u.uShadowMap, 0);
    gl.uniform2f(mesh.u.uShadowTexel, 1 / this.shadow.size, 1 / this.shadow.size);

    // 远景
    gl.uniformMatrix4fv(mesh.u.uModel, false, mat4Identity());
    gl.uniformMatrix4fv(mesh.u.uPart, false, new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1,1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1,1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1,1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1,1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1,1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1,1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]));
    gl.uniform4f(mesh.u.uTint, 0.5, 0.58, 0.74, 1);
    gl.uniform1f(mesh.u.uEmissive, 0.14);
    gl.uniform1f(mesh.u.uFlash, 0);
    gl.uniform1f(mesh.u.uAlpha, 1);
    gl.uniform1f(mesh.u.uSpec, 0.06);
    gl.uniform1f(mesh.u.uHighlight, 0);
    gl.bindVertexArray(scene.distant.vao);
    gl.drawArrays(gl.TRIANGLES, 0, scene.distant.count);

    // 实例化绘制
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const d of draws) {
      gl.uniformMatrix4fv(mesh.u.uModel, false, d.model);
      gl.uniformMatrix4fv(mesh.u.uPart, false, d.parts);
      const tn = d.tint || [1, 1, 1, 1];
      gl.uniform4f(mesh.u.uTint, tn[0], tn[1], tn[2], tn[3]);
      gl.uniform1f(mesh.u.uEmissive, d.emissive ?? 0);
      gl.uniform1f(mesh.u.uFlash, d.flash ?? 0);
      gl.uniform1f(mesh.u.uAlpha, d.alpha ?? 1);
      gl.uniform1f(mesh.u.uSpec, d.spec ?? 0.35);
      gl.uniform1f(mesh.u.uHighlight, d.highlight ?? 0);
      if (d.alpha < 0.999) gl.depthMask(false);
      gl.bindVertexArray(d.mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, d.mesh.count);
      if (d.alpha < 0.999) gl.depthMask(true);
    }

    // 加色特效
    gl.depthMask(false);
    gl.blendFunc(gl.ONE, gl.ONE);
    const fx = this.progs.fx;
    gl.useProgram(fx.program);
    gl.uniformMatrix4fv(fx.u.uViewProj, false, vp);
    if (this.fxBatch.n > 0) {
      gl.bindVertexArray(this.fxVAO);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.fxBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.fxBatch.data.subarray(0, this.fxBatch.n * 10));
      gl.drawArrays(gl.TRIANGLES, 0, this.fxBatch.n);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);

    // 后处理合成
    this.post.render(this.time, 1.12, 1.0, 0.52);

    // 2D 叠加层
    this.overlay.draw(game, view, this);
  }

  setMeshUniforms(mesh, scene, camPos) {
    const gl = this.gl, pal = scene.pal, u = mesh.u;
    gl.uniformMatrix4fv(u.uViewProj, false, this.vpDraw || this.vp);
    gl.uniformMatrix4fv(u.uLightVP, false, scene.lightVP);
    gl.uniform3fv(u.uCamPos, camPos);
    gl.uniform3fv(u.uFogColor, pal.fog);
    gl.uniform1f(u.uFogDensity, pal.fogDensity);
    gl.uniform3fv(u.uLightDir, scene.lightDir);
    gl.uniform3fv(u.uLightColor, pal.light);
    gl.uniform3fv(u.uSkyColor, pal.sky);
    gl.uniform3fv(u.uGroundColor, pal.ground);
    gl.uniform3fv(u.uRimColor, pal.rim);
    const pp = new Float32Array(18), pc = new Float32Array(18), pr = new Float32Array(6);
    for (let i = 0; i < 6; i++) {
      const L = scene.lights[i] || { pos: [0, -50, 0], color: [0, 0, 0], range: 0.01 };
      pp.set(L.pos, i * 3); pc.set(L.color, i * 3); pr[i] = L.range;
    }
    gl.uniform3fv(u.uPointPos, pp);
    gl.uniform3fv(u.uPointColor, pc);
    gl.uniform1fv(u.uPointRange, pr);
    gl.uniform1f(u.uTime, this.time);
  }

  setSurfaceUniforms(surf, scene, camPos) {
    const gl = this.gl, pal = scene.pal, u = surf.u;
    gl.uniformMatrix4fv(u.uViewProj, false, this.vpDraw || this.vp);
    gl.uniform3fv(u.uCamPos, camPos);
    gl.uniform3fv(u.uLightDir, scene.lightDir);
    gl.uniform3fv(u.uLightColor, pal.light);
    gl.uniform3fv(u.uSkyColor, pal.sky);
    gl.uniform3fv(u.uGroundColor, pal.ground);
    gl.uniform3fv(u.uAccent, pal.accent);
    gl.uniform3fv(u.uFogColor, pal.fog);
    gl.uniform1f(u.uFogDensity, pal.fogDensity);
    gl.uniform1f(u.uTime, this.time);
  }

  // -------------------------------------------------------------------------
  // 构建实例列表（静态陈设 + 节点/入口/出口 + 塔 + 敌人）
  // -------------------------------------------------------------------------
  collectDraws(game, view, dt, cam) {
    const scene = this.scene;
    const draws = [];
    const time = this.time;
    const cols = scene.cols;
    const enemyViews = this.views.enemies, towerViews = this.views.towers;
    const enemyById = new Map();
    for (const e of game.state.enemies) if (!e.dead) enemyById.set(e.id, e);
    const towerById = new Map();
    for (const t of game.state.towers) if (!t.removed) towerById.set(t.id, t);
    const activeEnemy = new Set(), activeTower = new Set();

    // ---- 静态陈设 ----
    for (const p of scene.props) {
      const mesh = this.getModel(p.mesh, () => buildPropModel(p.mapId, p.variant));
      const model = mat4Mul(T(p.x, p.y, p.z), mat4Mul(RY(p.yaw), S(p.scale)));
      const ang = time * p.spinSpeed + p.phase;
      const parts = this.partMats(mesh.pivots, (k) => {
        if (k === 1 && p.spinAxis === 'y') return RY(ang);
        if (k === 1 && p.spinAxis === 'x') return RX(ang);
        return null;
      });
      draws.push({ mesh, model, parts, tint: [1, 1, 1, 1], emissive: 0.2, spec: 0.4, shadow: true });
    }

    // ---- 节点 ----
    for (const n of scene.map.nodes) {
      const bx = n.x, by = n.y;
      const ns = game.nodeStateAt(n.idx) || { hp: 0, isoType: null, cooldown: 0 };
      let prev = this.views.nodes.get(n.idx);
      if (!prev) { prev = { hp: ns.hp, iso: ns.isoType }; this.views.nodes.set(n.idx, prev); }
      const damped = prev.hp - (ns.hp || 0);
      let flash = 0;
      if (damped > 0.5) flash = Math.min(1, 0.6 + damped / 80);
      prev.hp = ns.hp || 0; prev.iso = ns.isoType;
      const w = this.world(bx, by, 0.12);
      const mesh = this.getModel('node', () => buildNodeModel());
      const model = mat4Mul(T(w[0], 0.12, w[2]), S(0.82));
      let tint = [1, 1, 1, 1], emissive = 0.25 + 0.25 * Math.sin(time * 2.2 + bx);
      if (ns.isoType === 'tower') { tint = [1.18, 0.88, 0.62, 1]; emissive = 0.45; }
      else if (ns.isoType === 'isolator') { tint = [0.72, 1.05, 1.25, 1]; emissive = 0.55; }
      else if (ns.cooldown > 0) { tint = [0.62, 0.66, 0.72, 1]; emissive = 0.05; }
      const parts = this.partMats(mesh.pivots, (k) => {
        if (k === 1) return RY(time * 0.9 + bx);
        if (k === 2) return mat4Mul(T(0, 0.03 * Math.sin(time * 2.4 + by), 0), S(1 + 0.06 * Math.sin(time * 3 + bx)));
        return null;
      });
      draws.push({ mesh, model, parts, tint, emissive, flash, spec: 0.5, shadow: true });
    }

    // ---- 入口 ----
    for (const en of scene.entrances) {
      const mesh = this.getModel(`portal:${en.id}`, () => buildPortalModel(en.colorHex));
      const w = this.world(en.gx, en.gy, 0);
      const model = mat4Mul(T(w[0], 0.02, w[2]), mat4Mul(RY(en.yaw), S(0.8)));
      const parts = this.partMats(mesh.pivots, (k) => {
        if (k === 1) return RX(time * 1.3 + en.phase);
        if (k === 2) return mat4Mul(T(0, 0.04 * Math.sin(time * 2.6 + en.phase), 0), S(1 + 0.07 * Math.sin(time * 3.4 + en.phase)));
        return null;
      });
      draws.push({ mesh, model, parts, tint: [1.1, 1.05, 1.05, 1], emissive: 0.45, spec: 0.4, shadow: true });
    }

    // ---- 出口 ----
    for (const ex of scene.exits) {
      const mesh = this.getModel(`exit:${ex.colorHex}`, () => buildExitModel(ex.colorHex));
      const w = this.world(ex.gx, ex.gy, 0);
      const model = mat4Mul(T(w[0], 0.02, w[2]), mat4Mul(RY(ex.yaw), S(0.8)));
      const parts = this.partMats(mesh.pivots, (k) => {
        if (k === 1) return RY(time * 0.85 + ex.phase);
        if (k === 2) return RY(-time * 1.25 + ex.phase);
        if (k === 3) return S(1 + 0.07 * Math.sin(time * 3.2 + ex.phase));
        if (k === 4) return RY(time * 0.7);
        return null;
      });
      draws.push({ mesh, model, parts, tint: [1.08, 1.05, 1.0, 1], emissive: 0.55, spec: 0.5, shadow: true });
    }

    // ---- 塔 ----
    for (const t of game.state.towers) {
      if (t.removed) continue;
      activeTower.add(t.id);
      const v = towerViews.get(t.id) || { yaw: 0, vx: 0, vz: 0, flash: 0, prevHp: t.hp, prevShield: 0, attackT: -1, seeded: false };
      towerViews.set(t.id, v);
      if (t.hp < v.prevHp - 0.5) v.flash = Math.min(1, 0.55 + (v.prevHp - t.hp) / 40);
      v.prevHp = t.hp;
      v.flash = Math.max(0, v.flash - dt * 5.5);
      const tile = scene.map.tiles[t.cell];
      const gx = t.cell % cols, gy = Math.floor(t.cell / cols);
      const baseY = tile.type === 'platform' ? 0.62 : tile.type === 'node' ? 0.12 : 0.0;
      const w = this.world(gx, gy, 0);
      const mesh = this.getTowerModel(t.type, t.level, t.branch);
      const sc = TOWER_SCALE[t.type] || 0.86;
      const interval = t.stats.interval || 1;
      const kick = Math.max(0, (t.cooldown - interval * 0.72) / (interval * 0.28));
      // 朝向：找到目标
      let target = null;
      if (t.targetId || t.targetingEnemyId) target = enemyById.get(t.targetId) || enemyById.get(t.targetingEnemyId) || null;
      if (t.healTargetId) target = towerById.get(t.healTargetId) || null;
      let tx = null, tz = null;
      if (target) {
        const rel = target.cell != null ? [target.cell % cols, Math.floor(target.cell / cols)] : [target.pos.x, target.pos.y];
        const tw = this.world(rel[0], rel[1], 0);
        tx = tw[0]; tz = tw[2];
      } else if (t.type === 'honeypot' || t.type === 'firewall') {
        // 当前正在诱捕/阻挡的敌人
        for (const e of game.state.enemies) {
          if (!e.dead && (e.blockTowerId === t.id || e.tauntingId === t.id)) {
            const tw = this.world(e.pos.x, e.pos.y, 0);
            tx = tw[0]; tz = tw[2];
            break;
          }
        }
      }
      let bodyYaw;
      if (t.type === 'interceptor') bodyYaw = -t.angle;
      else {
        let want = t.type === 'firewall' ? -Math.PI / 2 : t.type === 'gatekeeper' ? -0.55 : t.type === 'repair' ? 0.5 : (t.cell % 7) * 0.21 - 0.6;
        if (tx != null) want = Math.atan2(-(tz - w[2]), tx - w[0]);
        if (!v.seeded) { v.yaw = want; v.seeded = true; }
        v.yaw = approachAngle(v.yaw, want, dt * 5.5);
        bodyYaw = v.yaw;
      }
      const model = mat4Mul(T(w[0], baseY, w[2]), mat4Mul(RY(bodyYaw), S(sc)));
      let relAim = 0;
      if (tx != null) {
        const wantAim = Math.atan2(-(tz - w[2]), tx - w[0]);
        relAim = shortAngle(wantAim - bodyYaw);
      }
      const enc = game.state.time < t.encryptedUntil - 1e-6;
      const jam = game.state.time < t.jammedUntil - 1e-6;
      let tint = [1, 1, 1, 1], emissive = t.level >= 2 ? 0.34 : 0.22, alpha = 1;
      if (enc) { tint = [0.58, 0.48, 1.12, 1]; emissive = 0.14; }
      if (jam) { tint = [0.72, 0.7, 0.62, 1]; emissive = 0.08; }
      const sel = view.selectedTowerId === t.id;
      const hovering = view.hoverTowerId === t.id;
      const flash = v.flash;
      const parts = this.partMats(mesh.pivots, (k) => {
        const bob = 0.035 * Math.sin(time * 2.3 + t.id * 1.7);
        switch (t.type) {
          case 'firewall': {
            if (k === 1) return RY(relAim * 0.75 + (enc ? Math.sin(time * 28) * 0.05 : 0));
            if (k === 2) return T(-0.12 * kick, 0, 0);
            if (k === 4) return S(1 + 0.16 * Math.sin(time * 5 + t.id) + 0.5 * kick);
            break;
          }
          case 'honeypot': {
            if (k === 1) return mat4Mul(RY(Math.sin(time * 0.9 + t.id) * 0.35 + relAim * 0.4), T(0, 0.05 * Math.sin(time * 3 + t.id), 0));
            if (k === 3) return mat4Mul(RY(time * (1.5 + kick * 3.2) + t.id), RX(0.2 * Math.sin(time * 1.4 + t.id)));
            if (4 === k) return S(1 + 0.22 * Math.sin(time * 6 + t.id) + 0.4 * kick);
            break;
          }
          case 'gatekeeper': {
            if (k === 1) return T(0, 0.025 * Math.sin(time * 2.2 + t.id), 0);
            if (k === 3) return RX(time * (1.9 + kick * 4));
            if (k === 4) return S(1 + 0.14 * Math.sin(time * 4.5 + t.id) + 0.3 * kick);
            break;
          }
          case 'interceptor': {
            if (k === 1) return T(-0.045 * kick, 0.02 * Math.sin(time * 2.5 + t.id), 0);
            if (k === 2) return T(-0.13 * kick, 0, 0);
            if (k === 3) return RY(time * 2.2 + t.id);
            if (k === 4) return S(1 + 0.2 * Math.sin(time * 6 + t.id) + 0.75 * kick);
            break;
          }
          case 'sandbox': {
            if (k === 1) return mat4Mul(T(0, bob, 0), RY(time * 1.1 + t.id));
            if (k === 3) return mat4Mul(RY(time * 1.35 + t.id), RX(0.25 * Math.sin(time * 1.6 + t.id)));
            if (k === 4) return S(1 + 0.16 * Math.sin(time * 5.2 + t.id) + 0.5 * kick);
            break;
          }
          case 'repair': {
            if (k === 1) return RY(relAim);
            if (k === 2) return S(1 + 0.22 * Math.sin(time * 8) * (t.healing ? 1 : 0.25));
            if (k === 3) return RY(time * 1.4 + t.id);
            if (k === 4) return S(1 + 0.15 * Math.sin(time * (t.healing ? 7 : 3) + t.id));
            break;
          }
          default: break;
        }
        return null;
      });
      draws.push({
        mesh, model, parts, tint, emissive, flash, alpha, spec: 0.55, shadow: true,
        highlight: sel ? 0.55 : hovering ? 0.22 : 0,
      });
    }
    for (const id of [...towerViews.keys()]) if (!activeTower.has(id)) towerViews.delete(id);

    // ---- 敌人 ----
    const flyScale = { hotspot: 2.45, mirage: 1.05 };
    for (const e of game.state.enemies) {
      if (e.dead) continue;
      activeEnemy.add(e.id);
      let v = enemyViews.get(e.id);
      if (!v) {
        v = { x: e.pos.x, y: e.pos.y, yaw: 0, seeded: false, spawn: 0, flash: 0, prevHp: e.hp, prevShield: e.shield || 0, showShield: 0 };
        enemyViews.set(e.id, v);
      }
      const px = v.x, py = v.y;
      v.x += (e.pos.x - v.x) * Math.min(1, dt * 16);
      v.y += (e.pos.y - v.y) * Math.min(1, dt * 16);
      const mvx = v.x - px, mvy = v.y - py;
      const mvLen = Math.hypot(mvx, mvy);
      if (e.shield > 0) v.showShield = 0.25; else v.showShield = Math.max(0, v.showShield - dt);
      if (e.hp < v.prevHp - 0.4) v.flash = Math.min(1, 0.5 + (v.prevHp - e.hp) / Math.max(8, e.maxHp) * 2.4);
      if (e.shield < v.prevShield - 0.4) v.flash = Math.max(v.flash, 0.45);
      v.prevHp = e.hp; v.prevShield = e.shield || 0;
      v.flash = Math.max(0, v.flash - dt * 6.5);
      v.spawn = Math.min(1, v.spawn + dt * 4.2);
      const w = this.world(v.x, v.y, 0);
      let wantYaw = null;
      if (e.state === 'blocked' && e.blockTowerId) {
        const bt = towerById.get(e.blockTowerId);
        if (bt) { const bw = this.world(bt.cell % cols, Math.floor(bt.cell / cols), 0); wantYaw = Math.atan2(-(bw[2] - w[2]), bw[0] - w[0]); }
      } else if (e.tauntingId) {
        const ht = towerById.get(e.tauntingId);
        if (ht) { const hw = this.world(ht.cell % cols, Math.floor(ht.cell / cols), 0); wantYaw = Math.atan2(-(hw[2] - w[2]), hw[0] - w[0]); }
      } else if (e.state === 'siege' || e.state === 'siege-attack') {
        const n = e.siegeNodeCell != null ? scene.map.nodes.find((nn) => nn.cell === e.siegeNodeCell) : null;
        if (n) { const nwv = this.world(n.x, n.y, 0); wantYaw = Math.atan2(-(nwv[2] - w[2]), nwv[0] - w[0]); }
      } else if (mvLen > 0.0015) {
        wantYaw = Math.atan2(-(mvy * TILE), mvx * TILE);
      } else if (e.def.flags.flying) {
        const target = e.exitId && game.map.exitById ? game.map.exitById.get(e.exitId) : null;
        if (target) { const ew = this.world(target.x, target.y, 0); wantYaw = Math.atan2(-(ew[2] - w[2]), ew[0] - w[0]); }
      }
      if (wantYaw != null) {
        if (!v.seeded) { v.yaw = wantYaw; v.seeded = true; }
        v.yaw = approachAngle(v.yaw, wantYaw, dt * 10);
      }
      const mesh = this.getEnemyModel(e.type);
      const scBase = ENEMY_SCALE[e.type] || 0.85;
      const sp = v.spawn;
      const sc = scBase * (sp < 1 ? (1 - Math.pow(1 - sp, 3)) + Math.sin(sp * Math.PI) * 0.1 : 1);
      let baseY = 0.02;
      let hover = 0;
      if (e.def.flags.flying) { hover = (flyScale[e.type] || 2.4) + Math.sin(time * 2.3 + e.id * 1.3) * 0.14; }
      if (e.type === 'mirage') { hover += 0.95 + Math.sin(time * 1.6 + e.id) * 0.12; }
      if (e.type === 'ransomware' || e.type === 'packer') hover = 0.08 + Math.sin(time * 2.6 + e.id) * 0.05;
      if (e.type === 'trojan' && e.state === 'blocked') hover = 0.02;
      const stealthed = game._isStealthed(e);
      const interval = e.def.attackInterval || 1;
      const kick = Math.max(0, ((e.attackCooldown || 0) - interval * 0.78) / (interval * 0.22));
      let tint = [1, 1, 1, 1], emissive = 0.25, alpha = 1, spec = 0.35;
      if (e.type === 'zheYing') {
        if (stealthed) { alpha = 0.55; tint = [0.55, 0.6, 0.95, 1]; emissive = 0.12; }
        if (e.phase === 2) { emissive += 0.4; tint = [1.15, 1.02, 0.92, 1]; }
        if (e.phase === 1) { tint = [0.92, 0.92, 1.0, 1]; }
      } else if (e.type === 'mirage' && e.phase >= 1) {
        tint = [1.25, 0.9, 0.75, 1]; emissive += 0.35;
      } else if (e.type === 'wanKui' && e.phase >= 1) {
        tint = [1.25, 0.95, 0.9, 1]; emissive += 0.4;
      } else if (e.type === 'trojan' && stealthed) {
        tint = [0.86, 0.8, 1.05, 1]; emissive = 0.32;
      }
      const revealed = e.revealed || !e.def.flags.payload || e.type !== 'trojan';
      const model = mat4Mul(T(w[0], baseY + hover, w[2]), mat4Mul(RY(v.yaw), S(sc)));
      let roll = 0;
      if (e.def.flags.flying) roll = clamp(-mvx * 0.5, -0.25, 0.25);
      const parts = this.partMats(mesh.pivots, (k) => {
        switch (e.type) {
          case 'worm': {
            if (k === 1) return RY(Math.sin(time * 12 + e.id) * 0.14 + 0.25 * kick);
            if (k >= 2 && k <= 5) return RY(Math.sin(time * 11 - (k - 2) * 1.05 + e.id * 0.7) * 0.3);
            if (k === 6) return RY(Math.sin(time * 11 - 4.4 + e.id) * 0.35);
            break;
          }
          case 'flood': {
            if (k === 1) return T(0, 0.03 * Math.sin(time * 4 + e.id), 0);
            if (k === 2) return RZ(Math.sin(time * 4.2 + e.id) * 0.28 - kick * 0.9);
            if (k === 3) return RZ(Math.sin(time * 4.2 + e.id + Math.PI) * 0.28 - kick * 0.9);
            if (k === 4) return mat4Mul(RY(time * 1.6), S(1 + 0.1 * Math.sin(time * 6) + 0.4 * kick));
            if (k === 5) return RY(time * 1.4 + e.id);
            if (k === 6) return RY(-time * 1.7 + e.id);
            if (k === 7) return T(0, 0.04 * Math.sin(time * 5 + e.id), 0);
            break;
          }
          case 'trojan': {
            if (!revealed) {
              if (k === 1 || k === 2) return null;
              if (k === 5 || k === 6) return null;
              if (k === 7) return S(0.001);
              if (k === 3) return mat4Mul(RY(time * 1.5 + e.id), T(0, 0.05 * Math.sin(time * 3 + e.id), 0));
              if (k === 4) return RY(-time * 1.8 + e.id);
            } else {
              if (k === 1 || k === 2) return S(0.001);
              if (k === 5) return mat4Mul(RY(1.1 + 0.12 * Math.sin(time * 5)), T(0, 0, 0.08));
              if (k === 6) return mat4Mul(RY(-1.1 - 0.12 * Math.sin(time * 5)), T(0, 0, -0.08));
              if (k === 7) return mat4Mul(RY(time * 1.8 + e.id), S(1 + 0.12 * Math.sin(time * 6 + e.id)));
              if (k === 3) return mat4Mul(RY(time * 2.4 + e.id), S(0.6));
              if (k === 4) return mat4Mul(RY(-time * 2.4 + e.id), S(0.6));
            }
            break;
          }
          case 'ransomware': {
            if (k === 1) return RY(Math.sin(time * 1.4 + e.id) * 0.1);
            if (k === 2) return T(0, 0.03 * Math.sin(time * 2.8 + e.id), 0);
            if (k === 3) return mat4Mul(RY(time * 1.25 + e.id), RX(0.2 * Math.sin(time * 1.2 + e.id)));
            if (k === 4) return S(1 + 0.25 * Math.sin(time * 7 + e.id) + 0.6 * kick);
            if (k === 5) return mat4Mul(RZ(-0.22 * kick - 0.06 * Math.sin(time * 2 + e.id)), T(-0.06 * kick, 0, 0));
            if (k === 6) return mat4Mul(RY(time * 1.1 + e.id), T(0, 0.05 * Math.sin(time * 3 + e.id), 0));
            if (k === 7) return RY(-time * 1.1 + e.id);
            break;
          }
          case 'packer': {
            if (k === 1) return mat4Mul(T(0, 0.03 * Math.sin(time * 3 + e.id), 0), RY(time * 0.4));
            if (k === 2) return RY(time * 0.85 + e.id);
            if (k === 3) return RY(-time * 0.85 + e.id);
            if (k === 4) return mat4Mul(RY(-time * 1.2), RX(0.15 * Math.sin(time * 2 + e.id)));
            if (k === 6) return RY(time * 1.5 + e.id);
            if (k === 7) return S(1 + 0.07 * Math.sin(time * 3 + e.id) + 0.05 * kick);
            break;
          }
          case 'hotspot': {
            if (k === 1) return RZ(-0.1 - 0.05 * Math.sin(time * 4 + e.id));
            if (k >= 2 && k <= 5) return RY(time * 30 + (k - 2) * 1.57 + e.id);
            if (k === 6 || k === 7) return null;
            break;
          }
          case 'wanKui': {
            if (k === 1) return mat4Mul(T(0, 0.03 * Math.sin(time * 2.1 + e.id), 0), RY(0.06 * Math.sin(time * 1.3)));
            if (k === 2) return RZ(Math.sin(time * 2.8 + e.id) * 0.22 - kick * 0.8);
            if (k === 3) return RZ(-Math.sin(time * 2.8 + e.id) * 0.22 - kick * 0.8);
            if (k === 4) return mat4Mul(T(0, 0.08 * Math.sin(time * 3.1), 0), S((e.phase >= 1 ? 1.25 : 1) + 0.1 * Math.sin(time * 5 + e.id)));
            if (k === 5) return RY(time * (e.phase >= 1 ? 1.7 : 1.0) + e.id);
            if (k === 6) return mat4Mul(RY(time * 1.5 + e.id), T(0, 0.1 * Math.sin(time * 3 + e.id), 0));
            if (k === 7) return RY(-time * 1.5 + e.id);
            break;
          }
          case 'mirage': {
            if (k === 1) return mat4Mul(RY(time * 0.28 + e.id), T(0, 0.05 * Math.sin(time * 1.8), 0));
            if (k === 2) return mat4Mul(RY(time * 1.05 + e.id), T(0, 0.08 * Math.sin(time * 2.2), 0));
            if (k === 3) return RY(-time * 0.85 + e.id);
            if (k === 5) return mat4Mul(RY(time * 1.3 + e.id), T(0, -0.08 * Math.sin(time * 2.2), 0));
            if (k === 4) return RY(time * 0.7);
            if (k === 6) return S((e.phase >= 1 ? 1.22 : 1) + 0.08 * Math.sin(time * 5 + e.id) + 0.4 * kick);
            if (k === 7) return RY(-time * 0.55);
            break;
          }
          case 'zheYing': {
            if (k === 1) return mat4Mul(T(0, 0.04 * Math.sin(time * 1.9 + e.id), 0), RY(0.05 * Math.sin(time * 1.1)));
            if (k === 2) return mat4Mul(RZ(Math.sin(time * 2.2 + e.id) * 0.24 - kick * 0.9), RY(Math.sin(time * 1.6 + e.id) * 0.12));
            if (k === 3) return mat4Mul(RZ(-Math.sin(time * 2.2 + e.id) * 0.24 - kick * 0.9), RY(-Math.sin(time * 1.6 + e.id) * 0.12));
            if (k === 4) return S((e.phase === 2 ? 1.35 : 1) + 0.12 * Math.sin(time * 5 + e.id));
            if (k === 5) return RY(time * 1.05 + e.id);
            if (k === 6) return T(0, 0.03 * Math.sin(time * 2.6 + e.id), 0);
            if (k === 7) return mat4Mul(RY(time * 0.5), RX(0.2 * Math.sin(time * 1.4)));
            break;
          }
          default: break;
        }
        return null;
      });
      const rec = {
        mesh, model, parts, tint, emissive, flash: v.flash, alpha, spec, shadow: alpha > 0.9,
        highlight: view.selectedEnemyId === e.id ? 0.5 : view.hoverEnemyId === e.id ? 0.22 : 0,
      };
      // 飞行体侧倾
      if (roll) rec.model = mat4Mul(rec.model, RX(roll));
      draws.push(rec);
    }
    for (const id of [...enemyViews.keys()]) if (!activeEnemy.has(id)) enemyViews.delete(id);

    return draws;
  }

  partMats(pivots, anim) {
    const out = new Float32Array(128);
    for (let k = 0; k < 8; k++) {
      const p = pivots[k] || [0, 0, 0];
      let m = T(p[0], p[1], p[2]);
      if (anim) {
        const d = anim(k);
        if (d) m = mat4Mul(m, d);
      }
      out.set(m, k * 16);
    }
    return out;
  }

  // -------------------------------------------------------------------------
  // 3D 加色特效收集（路线流动、塔/敌人状态、技能/攻击、预警、范围预览）
  // -------------------------------------------------------------------------
  collectFx(game, view, dt) {
    const scene = this.scene;
    const fx = this.fxBatch;
    const time = this.time;
    const cols = scene.cols, rows = scene.rows;
    const pal = scene.pal;
    const cam = this.camera;
    const viewM = cam.view();
    const right = [viewM[0], viewM[4], viewM[8]];
    const up = [viewM[1], viewM[5], viewM[9]];
    const W = (gx, gy, y = 0) => this.world(gx, gy, y);

    const gquad = (gx, gy, half, y, rgb, a, mode = 5) => {
      const w = W(gx, gy, y);
      fx.quad([w[0] - half, y, w[2] + half], [w[0] + half, y, w[2] + half], [w[0] + half, y, w[2] - half], [w[0] - half, y, w[2] - half], rgb, a, mode);
    };
    const gbeam = (x1, y1, x2, y2, y, width, rgb, a, mode = 3) => {
      const p1 = W(x1, y1, y), p2 = W(x2, y2, y);
      const dx = p2[0] - p1[0], dz = p2[2] - p1[2];
      const len = Math.hypot(dx, dz);
      if (len < 0.01) return;
      const px = (-dz / len) * width * 0.5, pz = (dx / len) * width * 0.5;
      fx.quad([p1[0] + px, y, p1[2] + pz], [p2[0] + px, y, p2[2] + pz], [p2[0] - px, y, p2[2] - pz], [p1[0] - px, y, p1[2] - pz], rgb, a, mode);
    };
    const gglow = (gx, gy, size, y, rgb, a, mode = 1) => {
      const w = W(gx, gy, y);
      fx.quad([w[0] - size, y, w[2] + size], [w[0] + size, y, w[2] + size], [w[0] + size, y, w[2] - size], [w[0] - size, y, w[2] - size], rgb, a, mode);
    };
    const gring = (gx, gy, radius, y, rgb, a, thickness = 0.07, seg = 44, arc0 = 0, arc1 = Math.PI * 2) => {
      const c = W(gx, gy, y);
      const ri = Math.max(0.001, radius - thickness / 2), ro = radius + thickness / 2;
      const full = Math.abs(arc1 - arc0) >= Math.PI * 2 - 1e-4;
      const n = Math.max(4, Math.ceil(seg * Math.abs(arc1 - arc0) / (Math.PI * 2)));
      for (let i = 0; i < n; i++) {
        const a0 = arc0 + (arc1 - arc0) * (i / n), a1 = arc0 + (arc1 - arc0) * ((i + 1) / n);
        const p0i = [c[0] + Math.cos(a0) * ri, y, c[2] + Math.sin(a0) * ri];
        const p0o = [c[0] + Math.cos(a0) * ro, y, c[2] + Math.sin(a0) * ro];
        const p1i = [c[0] + Math.cos(a1) * ri, y, c[2] + Math.sin(a1) * ri];
        const p1o = [c[0] + Math.cos(a1) * ro, y, c[2] + Math.sin(a1) * ro];
        fx.quad(p0i, p0o, p1o, p1i, rgb, a, 0);
      }
      if (full) void 0;
    };
    const gdisc = (gx, gy, radius, y, rgb, a, seg = 36) => {
      const c = W(gx, gy, y);
      for (let i = 0; i < seg; i++) {
        const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
        fx.tri([c[0], y, c[2]], [c[0] + Math.cos(a0) * radius, y, c[2] + Math.sin(a0) * radius], [c[0] + Math.cos(a1) * radius, y, c[2] + Math.sin(a1) * radius], rgb, a, 0);
      }
    };
    const gsector = (gx, gy, radius, angle, halfCone, y, rgb, a, fillA) => {
      const c = W(gx, gy, y);
      if (fillA > 0) {
        const n = 18;
        for (let i = 0; i < n; i++) {
          const a0 = angle - halfCone + (2 * halfCone) * (i / n), a1 = angle - halfCone + (2 * halfCone) * ((i + 1) / n);
          fx.tri([c[0], y, c[2]], [c[0] + Math.cos(a0) * radius, y, c[2] + Math.sin(a0) * radius], [c[0] + Math.cos(a1) * radius, y, c[2] + Math.sin(a1) * radius], rgb, fillA, 0);
        }
      }
      gring(gx, gy, radius, y, rgb, a, 0.06, 40, angle - halfCone, angle + halfCone);
      for (const aa of [angle - halfCone, angle + halfCone]) {
        const p = [c[0] + Math.cos(aa) * radius, y, c[2] + Math.sin(aa) * radius];
        const wpx = 0.05;
        const px = -Math.sin(aa) * wpx, pz = Math.cos(aa) * wpx;
        fx.quad([c[0] + px, y, c[2] + pz], [p[0] + px, y, p[2] + pz], [p[0] - px, y, p[2] - pz], [c[0] - px, y, c[2] - pz], rgb, a, 0);
      }
    };
    const vbeam = (gx, gy, y0, y1, width, rgb, a) => {
      const c = W(gx, gy, 0);
      const w = width * 0.5;
      for (const axis of [0, 1]) {
        const ax = axis === 0 ? w : 0, az = axis === 0 ? 0 : w;
        fx.quad([c[0] - ax, y0, c[2] - az], [c[0] + ax, y0, c[2] + az], [c[0] + ax, y1, c[2] + az], [c[0] - ax, y1, c[2] - az], rgb, a, 3);
      }
    };
    const billboard = (wx, wy, wz, size, rgb, a, mode = 1) => {
      const px = wx + right[0] * size, py = wy + right[1] * size, pz = wz + right[2] * size;
      // 用正对相机的四边形（right / up）
      fx.quad(
        [wx - right[0] * size - up[0] * size, wy - right[1] * size - up[1] * size, wz - right[2] * size - up[2] * size],
        [wx + right[0] * size - up[0] * size, wy + right[1] * size - up[1] * size, wz + right[2] * size - up[2] * size],
        [wx + right[0] * size + up[0] * size, wy + right[1] * size + up[1] * size, wz + right[2] * size + up[2] * size],
        [wx - right[0] * size + up[0] * size, wy - right[1] * size + up[1] * size, wz - right[2] * size + up[2] * size],
        rgb, a, mode
      );
      void px; void py; void pz;
    };
    const gbeam3 = (x1, y1, x2, y2, h, width, rgb, a, mode = 3) => {
      // 3D 高度上的水平光束（修复光束等）
      const p1 = [W(x1, y1)[0], h, W(x1, y1)[2]], p2 = [W(x2, y2)[0], h, W(x2, y2)[2]];
      const dx = p2[0] - p1[0], dz = p2[2] - p1[2];
      const len = Math.hypot(dx, dz) || 1;
      const px = (-dz / len) * width * 0.5, pz = (dx / len) * width * 0.5;
      fx.quad([p1[0] + px, h, p1[2] + pz], [p2[0] + px, h, p2[2] + pz], [p2[0] - px, h, p2[2] - pz], [p1[0] - px, h, p1[2] - pz], rgb, a, mode);
    };

    // ---------- 1. 协议层装饰：底部光柱、环境浮尘 ----------
    const nodeBeamCol = pal.accent;
    for (const n of scene.map.nodes) vbeam(n.x, n.y, -6.0, -0.15, 0.42, nodeBeamCol, 0.09 + 0.035 * Math.sin(time * 1.8 + n.x));
    for (const en of scene.entrances) vbeam(en.gx, en.gy, -6.0, -0.15, 0.62, en.color, 0.12 + 0.04 * Math.sin(time * 2.1 + en.gx));
    for (const ex of scene.exits) vbeam(ex.gx, ex.gy, -6.0, -0.15, 0.72, ex.color, 0.15 + 0.04 * Math.sin(time * 2.4));
    const accentRgb = pal.accent;
    const exitLin = LC(pal.exitColor || '#ffffff');
    for (let i = 0; i < 18; i++) {
      const ang = i * 2.399 + time * 0.045 * (1 + (i % 3) * 0.4);
      const rad = 8.8 + (i % 6) * 0.9;
      const gx = (cols - 1) / 2 + Math.cos(ang) * rad / TILE;
      const gy = (rows - 1) / 2 + Math.sin(ang) * rad * 0.7 / TILE;
      const yy = -5.6 + ((i * 0.37 + time * 0.24 * (0.6 + (i % 4) * 0.25)) % 1) * 4.9;
      const w = W(gx, gy, yy);
      billboard(w[0], yy, w[2], 0.045 + (i % 4) * 0.012, i % 5 === 0 ? exitLin : accentRgb, 0.17);
    }

    // ---------- 2. 当前路线与预览路线 ----------
    const drawRoute = (entId, path, alpha, width, flowSpeed, arrowGlow) => {
      if (!path || path.length < 2) return;
      const rgb = scene.entranceColor(entId);
      let totalLen = 0;
      const pts = path.map((cell) => [cell % cols, Math.floor(cell / cols)]);
      for (let i = 0; i < pts.length - 1; i++) totalLen += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      for (let i = 0; i < pts.length - 1; i++) gbeam(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 0.035, width, rgb, alpha, 3);
      // 流动光点
      const dots = Math.max(1, Math.round(totalLen / 5));
      for (let k = 0; k < dots; k++) {
        let d = ((time * flowSpeed + k / dots + (entId.charCodeAt(0) * 0.17)) % 1) * totalLen;
        for (let i = 0; i < pts.length - 1; i++) {
          const segL = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
          if (d <= segL + 1e-6) {
            const t = clamp(d / Math.max(segL, 1e-6), 0, 1);
            const gx = lerp(pts[i][0], pts[i + 1][0], t), gy = lerp(pts[i][1], pts[i + 1][1], t);
            gglow(gx, gy, arrowGlow, 0.07, rgb, 0.85, 1);
            break;
          }
          d -= segL;
        }
      }
    };
    const routesToDraw = view.preview && view.preview.routes ? view.preview.routes : game.state.routes;
    for (const entId of ENTRANCE_ORDER) {
      const ent = scene.entrances.find((e) => e.id === entId);
      if (!ent) continue;
      const r = routesToDraw[entId];
      if (!r || !r.reachable || !r.path) continue;
      const cur = game.state.routes[entId];
      const changed = !!(view.preview && view.preview.routes) && r.path.join() !== (cur?.path?.join() || '');
      drawRoute(entId, r.path, changed ? 0.7 : 0.3, changed ? 0.46 : 0.34, changed ? 0.32 : 0.17, changed ? 0.55 : 0.4);
    }
    // 入口/出口地面辉光
    for (const en of scene.entrances) {
      gglow(en.gx, en.gy, 1.15, 0.03, en.color, 0.36 + 0.08 * Math.sin(time * 2.5 + en.phase), 1);
    }
    for (const ex of scene.exits) {
      gglow(ex.gx, ex.gy, 1.35, 0.03, ex.color, 0.4 + 0.08 * Math.sin(time * 2.1 + ex.phase), 1);
    }

    // ---------- 3. 节点状态环 ----------
    for (const n of scene.map.nodes) {
      const ns = game.nodeStateAt(n.idx) || { hp: 0, maxHp: 1, isoType: null, cooldown: 0 };
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.2 + n.x + n.y);
      if (ns.isoType === 'tower') {
        gring(n.x, n.y, 0.72, 0.2, [1.0, 0.62, 0.25], 0.65 + 0.2 * pulse, 0.09);
        gring(n.x, n.y, 0.9, 0.19, [1.0, 0.42, 0.2], 0.32, 0.05, 44);
        // 屏障穹顶
        gring(n.x, n.y, 0.74, 1.25, [1.0, 0.6, 0.25], 0.22 + 0.1 * pulse, 0.05);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3 + time * 0.25;
          vbeam(n.x + Math.cos(a) * 0.72 / TILE, n.y + Math.sin(a) * 0.72 / TILE, 0.2, 1.25, 0.05, [1.0, 0.6, 0.28], 0.26);
        }
      } else if (ns.isoType === 'isolator') {
        const k = ns.hp / (ns.maxHp || 260);
        const col = k < 0.35 ? [1.0, 0.45, 0.3] : [0.32, 0.85, 1.0];
        gring(n.x, n.y, 0.72, 0.2, col, 0.75 + 0.15 * pulse, 0.08);
        gring(n.x, n.y, 0.92, 0.19, col, 0.35, 0.05, 44);
        gring(n.x, n.y, 0.74, 1.25, col, 0.3, 0.055);
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4 - time * 0.4;
          vbeam(n.x + Math.cos(a) * 0.72 / TILE, n.y + Math.sin(a) * 0.72 / TILE, 0.2, 1.25, 0.055, col, 0.38);
        }
        gglow(n.x, n.y, 1.2, 0.06, col, 0.25, 1);
      } else if (ns.cooldown > 0) {
        gring(n.x, n.y, 0.68, 0.19, [0.55, 0.62, 0.7], 0.35, 0.055, 40);
      } else {
        gring(n.x, n.y, 0.66, 0.18, [0.3, 0.92, 0.78], 0.28 + 0.14 * pulse, 0.055, 40);
      }
    }

    // ---------- 4. 引擎效果 state.fx ----------
    const st = game.state;
    const tNow = st.time;
    for (const f of st.fx) {
      if (f.until != null && f.until <= tNow) continue;
      const life = f.until != null ? Math.max(0.0001, f.until - f.born) : 0.3;
      const p = clamp((tNow - f.born) / life, 0, 1); // 0 → 1
      switch (f.type) {
        case 'shot': {
          const col = LC(f.color || '#45d7ff');
          const a = Math.pow(1 - p, 0.7);
          const tx = f.targetX ?? f.tx, ty = f.targetY ?? f.ty;
          gbeam(f.x, f.y, tx, ty, 0.95, 0.18, col, 0.95 * a, 3);
          gbeam(f.x, f.y, tx, ty, 0.95, 0.55, col, 0.35 * a, 3);
          const w = W(f.x, f.y, 0.95);
          billboard(w[0], 0.95, w[2], 0.5 * a + 0.12, col, 0.7 * a);
          const tw = W(tx, ty, 0.6);
          billboard(tw[0], 0.6, tw[2], 0.36 * a + 0.08, col, 0.8 * a);
          gglow(tx, ty, 0.55, 0.05, col, 0.5 * a, 1);
          break;
        }
        case 'pierceBeam': {
          const col = LC(f.color || '#45d7ff');
          const a = Math.pow(1 - p, 0.6);
          gbeam(f.x, f.y, f.tx, f.ty, 0.95, 0.3, col, 0.95 * a, 3);
          gbeam(f.x, f.y, f.tx, f.ty, 0.95, 0.9, col, 0.4 * a, 3);
          gbeam(f.x, f.y, f.tx, f.ty, 0.93, 0.08, [1, 1, 1], 0.85 * a, 3);
          for (let i = 1; i <= 3; i++) {
            const k = Math.min(p * 3.2, 1) * i / 3;
            const gx = lerp(f.x, f.tx, k), gy = lerp(f.y, f.ty, k);
            gglow(gx, gy, 0.42, 0.07, col, 0.7 * a, 1);
          }
          break;
        }
        case 'bolt': {
          const col = LC(f.color || '#ff7b54');
          const a = 1 - p * 0.6;
          const mx = (f.x + f.tx) / 2 + Math.sin(p * 18 + f.x) * 0.08, my = (f.y + f.ty) / 2 + Math.cos(p * 15) * 0.08;
          gbeam(f.x, f.y, mx, my, 0.9, 0.24, col, a, 3);
          gbeam(mx, my, f.tx, f.ty, 0.9, 0.24, col, a, 3);
          gbeam(f.x, f.y, mx, my, 0.9, 0.6, col, 0.35 * a, 3);
          gbeam(mx, my, f.tx, f.ty, 0.9, 0.6, col, 0.35 * a, 3);
          gglow(f.tx, f.ty, 0.45, 0.06, col, 0.55 * a, 1);
          break;
        }
        case 'enemyAttack': {
          const col = LC(f.color || '#ff6b6b');
          const a = Math.pow(1 - p, 0.6);
          gbeam(f.x, f.y, f.tx, f.ty, 0.6, 0.16, col, 0.8 * a, 3);
          gglow(f.tx, f.ty, 0.55, 0.06, col, 0.6 * a, 1);
          break;
        }
        case 'enemyShot': {
          const col = LC(f.color || '#ff3d6e');
          const a = Math.pow(1 - p, 0.6);
          gbeam(f.x, f.y, f.tx, f.ty, 0.9, 0.22, col, 0.85 * a, 3);
          const ggx = lerp(f.x, f.tx, p), ggy = lerp(f.y, f.ty, p);
          gglow(ggx, ggy, 0.4, 0.9, col, 0.75 * a, 1);
          gglow(f.tx, f.ty, 0.5, 0.06, col, 0.5 * a, 1);
          break;
        }
        case 'pulse': {
          const col = LC(f.color || '#4dffc3');
          const a = Math.pow(1 - p, 0.9);
          const R = f.radius * TILE, DR = (f.detectRadius ?? f.radius) * TILE;
          gring(f.x, f.y, R * (0.35 + 0.65 * p), 0.07, col, 0.9 * a, 0.1);
          gring(f.x, f.y, DR, 0.065, col, 0.4 * a, 0.05);
          gdisc(f.x, f.y, R * (0.3 + 0.6 * p), 0.045, col, 0.14 * a);
          break;
        }
        case 'trapRing': {
          const col = [1.0, 0.35, 0.66];
          const a = Math.pow(1 - p, 0.8);
          const R = f.radius * TILE;
          gring(f.x, f.y, R * (0.5 + 0.5 * p), 0.08, col, 0.9 * a, 0.12);
          gdisc(f.x, f.y, R * p, 0.05, col, 0.14 * a);
          for (let i = 0; i < 10; i++) {
            const a2 = i * Math.PI / 5;
            vbeam(f.x + Math.cos(a2) * R * 0.8 / TILE, f.y + Math.sin(a2) * R * 0.8 / TILE, 0.05, 0.75 * (1 - p * 0.4), 0.06, col, 0.55 * a);
          }
          break;
        }
        case 'shieldRing': {
          const col = [0.45, 1.0, 0.6];
          const a = Math.pow(1 - p, 0.8);
          const R = f.radius * TILE;
          gring(f.x, f.y, R * (0.5 + 0.5 * p), 0.08, col, 0.85 * a, 0.1);
          gdisc(f.x, f.y, R * p, 0.05, col, 0.12 * a);
          break;
        }
        case 'isolatorDrop':
        case 'restoreSpark':
        case 'detectPing':
        case 'copyPing': {
          const colMap = { isolatorDrop: [0.35, 0.85, 1.0], restoreSpark: [0.5, 1.0, 0.6], detectPing: [0.4, 0.95, 1.0], copyPing: [1.0, 0.45, 0.75] };
          const col = colMap[f.type];
          const a = 1 - p;
          gring(f.x, f.y, 0.35 + p * 0.85, 0.1, col, 0.85 * a, 0.08);
          vbeam(f.x, f.y, 0.05, 1.6 * (1 - p * 0.3), 0.3, col, 0.45 * a);
          break;
        }
        case 'downgradeWave': {
          const col = [1.0, 0.7, 0.28];
          const elapsed = Math.max(0, tNow - f.born);
          const R = f.radius * TILE;
          const wr = clamp(elapsed / 0.75, 0, 1);
          if (wr < 1) {
            gring(f.x, f.y, R * (0.08 + 0.92 * wr), 0.09, col, 0.85 * (1 - wr * 0.6), 0.16);
            gdisc(f.x, f.y, R * wr, 0.045, col, 0.1 * (1 - wr * 0.5));
          } else {
            gring(f.x, f.y, R, 0.07, col, 0.22 + 0.1 * Math.sin(time * 3), 0.07, 56);
          }
          break;
        }
        case 'surgeHit': {
          const col = [1.0, 0.45, 0.25];
          const a = 1 - p;
          gring(f.x, f.y, 0.45 + p * 1.3, 0.2, col, 0.9 * a, 0.16);
          gdisc(f.x, f.y, 0.9 * p, 0.1, col, 0.2 * a);
          vbeam(f.x, f.y, 0.1, 2.4 * (1 - p * 0.5), 0.8, col, 0.5 * a);
          break;
        }
        case 'burst': {
          const col = LC(f.color || '#ffffff');
          const a = Math.pow(1 - p, 0.7);
          const size = 0.5 + (f.size || 0.5) * 2.2 * p;
          gglow(f.x, f.y, size, 0.12, col, 0.75 * a, 1);
          billboard(W(f.x, f.y)[0], 0.45, W(f.x, f.y)[2], size * 0.9, col, 0.7 * a, 1);
          gring(f.x, f.y, 0.25 + p * 1.0 * (0.6 + (f.size || 0.5)), 0.07, col, 0.55 * a, 0.07);
          break;
        }
        case 'payload': {
          const col = [0.85, 0.45, 1.0];
          const a = 1 - p;
          const R = f.radius * TILE;
          gring(f.x, f.y, R * (0.25 + 0.85 * p), 0.08, col, 0.9 * a, 0.18);
          gdisc(f.x, f.y, R * p, 0.055, col, 0.22 * a);
          billboard(W(f.x, f.y)[0], 0.6, W(f.x, f.y)[2], 1.4 * (0.5 + 0.6 * p), col, 0.72 * a, 1);
          break;
        }
        case 'shieldBreak': {
          const col = [1.0, 0.85, 0.4];
          const a = 1 - p;
          gring(f.x, f.y, 0.3 + p * 0.8, 0.08, col, 0.75 * a, 0.06);
          break;
        }
        case 'shieldLink': {
          const col = [1.0, 0.84, 0.3];
          const a = 1 - p * 0.5;
          gbeam3(f.tx, f.ty, f.x, f.y, 0.72, 0.16, col, 0.55 * a, 3);
          break;
        }
        case 'bossPhase': {
          const col = LC(f.color || '#ff4d6d');
          const a = 1 - p;
          const R = (f.radius || 2.2) * TILE;
          gglow(f.x, f.y, 2.2 * p + 0.6, 0.08, col, 0.65 * a, 1);
          gring(f.x, f.y, R * (0.2 + 0.8 * p), 0.09, col, 0.9 * a, 0.16, 56);
          gring(f.x, f.y, R * 1.25 * (0.1 + 0.6 * p), 0.07, [1, 1, 1], 0.5 * a, 0.07, 56);
          vbeam(f.x, f.y, 0.05, 3.2, 1.6, col, 0.36 * a);
          break;
        }
        case 'lockOpen':
        case 'blackholeOpen': {
          const col = f.type === 'lockOpen' ? [1.0, 0.5, 0.25] : [0.72, 0.4, 1.0];
          const a = 1 - p;
          for (const cell of f.tiles || []) {
            const gx = cell % cols, gy = Math.floor(cell / cols);
            gquad(gx, gy, 0.76, 0.1 + 0.25 * (1 - p), col, 0.75 * a, 6);
            vbeam(gx, gy, 0.05, 1.8 * (1 - p * 0.4), 0.85, col, 0.45 * a);
          }
          break;
        }
        default: break;
      }
    }
    // 已生效的黑洞/封锁地块标记
    for (const cell of st.terrain.extraBlocked) {
      const gx = cell % cols, gy = Math.floor(cell / cols);
      gquad(gx, gy, 0.74, 0.06, [1.0, 0.35, 0.4], 0.35 + 0.15 * Math.sin(time * 4 + cell), 6);
      gring(gx, gy, 0.62 + 0.06 * Math.sin(time * 5 + cell), 0.08, [1.0, 0.3, 0.35], 0.7, 0.07, 30);
    }
    // 临时旧链路（协议降级）地块
    for (const cell of st.terrain.tempOld) {
      const gx = cell % cols, gy = Math.floor(cell / cols);
      gquad(gx, gy, 0.72, 0.03, [1.0, 0.72, 0.3], 0.22 + 0.1 * Math.sin(time * 3 + cell), 0);
      if (!scene.map.tiles[cell] || scene.map.tiles[cell].type !== 'old') gring(gx, gy, 0.6, 0.05, [1.0, 0.72, 0.3], 0.35, 0.045, 28);
    }
    // Boss 待生效预警
    for (const a of st.bossActions) {
      if (a.applied) continue;
      const left = Math.max(0, a.applyAt - tNow);
      const pulse = 0.55 + 0.45 * Math.sin(time * 16);
      const col = a.kind === 'surge' ? (a.nodes || []).map((c) => ({ cell: c, color: [1.0, 0.4, 0.25] })) : (a.tiles || []).map((c) => ({ cell: c, color: a.kind === 'lock' ? [1.0, 0.55, 0.25] : [0.72, 0.4, 1.0] }));
      for (const item of col) {
        const gx = item.cell % cols, gy = Math.floor(item.cell / cols);
        gquad(gx, gy, 0.78, 0.11, item.color, 0.35 + 0.35 * pulse, 6);
        gring(gx, gy, 0.62 + 0.08 * pulse, 0.13, item.color, 0.85, 0.08, 32);
        vbeam(gx, gy, 0.05, 2.2, 0.7, item.color, 0.32 + 0.2 * pulse);
        // 倒计时环（扇形）
        const frac = clamp(left / (a.delay || 2), 0, 1);
        gsector(gx, gy, 0.52, -Math.PI / 2, Math.PI, 0.15, item.color, 0.0, 0.0);
        gring(gx, gy, 0.46, 0.14, [1, 1, 1], 0.75, 0.06, 28, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      }
    }

    // ---------- 5. 塔状态：护盾、加密、修复光束 ----------
    for (const t of st.towers) {
      if (t.removed) continue;
      const gx = t.cell % cols, gy = Math.floor(t.cell / cols);
      const tile = scene.map.tiles[t.cell];
      const baseY = tile.type === 'platform' ? 0.62 : tile.type === 'node' ? 0.12 : 0.0;
      const enc = st.time < t.encryptedUntil - 1e-6;
      const jam = st.time < t.jammedUntil - 1e-6;
      const sh = t.shieldHp > 0 && t.shieldUntil > st.time + 1e-6;
      if (sh) {
        const col = [0.45, 0.95, 1.0];
        gring(gx, gy, 0.72, baseY + 0.05, col, 0.55, 0.06, 36);
        gring(gx, gy, 0.74, baseY + 1.05, col, 0.35, 0.045, 36);
        vbeam(gx, gy, baseY + 0.05, baseY + 1.15, 0.42, col, 0.18);
      }
      if (enc) {
        const col = [0.7, 0.4, 1.0];
        gring(gx, gy, 0.62, baseY + 0.08, col, 0.55 + 0.25 * Math.sin(time * 9), 0.055, 30);
        gring(gx, gy, 0.5, baseY + 1.1 + 0.05 * Math.sin(time * 7), col, 0.55, 0.05, 26);
        // 锁链斜纹
        gbeam3(gx - 0.45, gy - 0.45, gx + 0.45, gy + 0.45, baseY + 0.9, 0.075, col, 0.55, 3);
        gbeam3(gx - 0.45, gy + 0.45, gx + 0.45, gy - 0.45, baseY + 0.9, 0.075, col, 0.55, 3);
      }
      if (jam) {
        gring(gx, gy, 0.6, baseY + 0.1, [1.0, 0.82, 0.35], 0.35 + 0.25 * Math.sin(time * 12), 0.045, 26);
      }
      if (t.type === 'repair' && t.healing && t.healTargetId) {
        const ht = game.towerById(t.healTargetId);
        if (ht) {
          const hx = ht.cell % cols, hy = Math.floor(ht.cell / cols);
          gbeam3(gx, gy, hx, hy, 1.55, 0.2, [0.45, 1.0, 0.55], 0.65, 3);
          gbeam3(gx, gy, hx, hy, 1.55, 0.06, [1, 1, 1], 0.55, 3);
          const k = (time * 1.4) % 1;
          gglow(lerp(gx, hx, k), lerp(gy, hy, k), 0.35, 1.33, [0.55, 1.0, 0.62], 0.8, 1);
          gring(hx, hy, 0.58 + 0.05 * Math.sin(time * 6), 0.06 + (scene.map.tiles[ht.cell].type === 'platform' ? 0.62 : 0), [0.45, 1.0, 0.55], 0.55, 0.055, 28);
        }
      }
    }

    // ---------- 6. 敌人状态：护盾、光环、诱敌/阻挡/围攻连线 ----------
    for (const e of st.enemies) {
      if (e.dead) continue;
      const v = this.views.enemies.get(e.id);
      const gx = e.pos.x, gy = e.pos.y;
      const col = enemyRgb(e.type);
      const isBoss = e.def.flags.boss;
      if (e.shield > 0) {
        const w = W(gx, gy, 0);
        gring(gx, gy, 0.62, 0.06, [1.0, 0.84, 0.3], 0.68, 0.075, 30);
        billboard(w[0], 0.62, w[2], 0.78 + 0.05 * Math.sin(time * 6 + e.id), [1.0, 0.84, 0.3], 0.14, 2);
      }
      if (e.type === 'packer') {
        const w = W(gx, gy, 0);
        gring(gx, gy, 2.5 * TILE, 0.05, col, 0.2 + 0.07 * Math.sin(time * 3), 0.075, 56);
        billboard(w[0], 0.7, w[2], 0.95, col, 0.18, 2);
      }
      if (isBoss) {
        gring(gx, gy, 1.65, 0.055, col, 0.45 + 0.15 * Math.sin(time * 3), 0.12, 48);
        gring(gx, gy, 2.1, 0.045, col, 0.22, 0.07, 48);
      }
      if (e.state === 'blocked' && e.blockTowerId) {
        const bt = game.towerById(e.blockTowerId);
        if (bt) gbeam(gx, gy, bt.cell % cols, Math.floor(bt.cell / cols), 0.5, 0.12, [1.0, 0.5, 0.3], 0.55 + 0.25 * Math.sin(time * 12), 3);
      }
      if (e.tauntingId) {
        const ht = game.towerById(e.tauntingId);
        if (ht) gbeam(gx, gy, ht.cell % cols, Math.floor(ht.cell / cols), 0.5, 0.12, [1.0, 0.4, 0.72], 0.5 + 0.2 * Math.sin(time * 8 + e.id), 3);
      }
      if (e.state === 'siege' || e.state === 'siege-attack') {
        const n = e.siegeNodeCell != null ? scene.map.nodes.find((nn) => nn.cell === e.siegeNodeCell) : null;
        if (n) gbeam(gx, gy, n.x, n.y, 0.45, 0.18, [1.0, 0.55, 0.25], 0.6 + 0.25 * Math.sin(time * 10), 3);
      }
      if (e.trappedUntil > st.time + 1e-6) {
        gring(gx, gy, 0.58, 0.1, [1.0, 0.4, 0.7], 0.8, 0.08, 28);
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI / 2 + 0.4;
          vbeam(gx + Math.cos(a) * 0.55 / TILE, gy + Math.sin(a) * 0.55 / TILE, 0.05, 0.95, 0.06, [1.0, 0.45, 0.75], 0.6);
        }
      }
      if (e.trapVulnUntil > st.time + 1e-6) {
        gring(gx, gy, 0.66, 0.09, [1.0, 0.25, 0.25], 0.7, 0.06, 28);
      }
      if (e.slowUntil > st.time + 1e-6) {
        gring(gx, gy, 0.52, 0.08, [0.5, 0.85, 1.0], 0.55, 0.05, 24);
      }
      if (e.revealUntil > st.time + 1e-6 && (e.type === 'trojan' || e.type === 'zheYing')) {
        gring(gx, gy, 0.6, 0.075, [0.5, 0.95, 1.0], 0.65, 0.055, 28);
      }
      if (e.copied && e.type === 'worm' && v && v.spawn < 0.9) {
        gring(gx, gy, 0.4 + v.spawn * 0.5, 0.06, [1.0, 0.45, 0.75], 0.5 * (1 - v.spawn), 0.06, 24);
      }
    }

    // ---------- 7. 鼠标悬停/选中/预览范围 ----------
    const hv = view.hoverCell;
    if (hv != null && hv >= 0) {
      const gx = hv % cols, gy = Math.floor(hv / cols);
      const ok = view.preview ? view.preview.ok : true;
      const col = view.preview && view.preview.warn ? [1.0, 0.35, 0.35] : ok ? [0.45, 1.0, 0.82] : [1.0, 0.36, 0.36];
      gquad(gx, gy, 0.78, 0.14, col, 0.42 + 0.1 * Math.sin(time * 6), 5);
      gring(gx, gy, 0.66, 0.16, col, 0.9, 0.06, 4, Math.PI / 4, Math.PI / 4 + Math.PI * 2);
    }
    const preview = view.preview;
    if (preview) {
      const gi = preview.guide;
      if (gi) {
        const col = preview.ok ? LC(gi.color || '#45d7ff') : [0.9, 0.1, 0.1];
        const gx = gi.gx ?? (preview.cell != null ? preview.cell % cols : 0);
        const gy = gi.gy ?? (preview.cell != null ? Math.floor(preview.cell / cols) : 0);
        const y = gi.baseY ?? 0.06;
        if (gi.kind === 'cone') {
          gsector(gx, gy, gi.radius, gi.angle, gi.halfCone, y, col, 0.85, 0.13);
          const ex = gx + Math.cos(gi.angle) * gi.radius, ey = gy + Math.sin(gi.angle) * gi.radius;
          gbeam(gx, gy, ex, ey, y + 0.01, 0.07, col, 0.8, 0);
        } else if (gi.kind === 'circle') {
          gring(gx, gy, gi.radius, y, col, 0.85, 0.07, 56);
          if (gi.radius2) gring(gx, gy, gi.radius2, y + 0.01, col, 0.65, 0.055, 56);
          gdisc(gx, gy, gi.radius, y - 0.01, col, 0.07, 44);
        } else if (gi.kind === 'line-range') {
          // 节点/链路上的塔：相邻链路范围提示
          gring(gx, gy, gi.radius || 1.4, y, col, 0.75, 0.06, 40);
        } else if (gi.kind === 'node') {
          gring(gx, gy, 0.7, 0.18, col, 0.85, 0.07, 40);
        }
      }
      if (preview.tiles && preview.tiles.length) {
        const col = preview.ok ? [1.0, 0.74, 0.32] : [1.0, 0.36, 0.36];
        for (const cell of preview.tiles) {
          const gx = cell % cols, gy = Math.floor(cell / cols);
          gquad(gx, gy, 0.77, 0.09, col, 0.4 + 0.12 * Math.sin(time * 5 + cell), 5);
          gring(gx, gy, 0.64, 0.11, col, 0.8, 0.05, 28);
        }
      }
      if (preview.badCells && preview.badCells.length) {
        for (const cell of preview.badCells) {
          const gx = cell % cols, gy = Math.floor(cell / cols);
          gquad(gx, gy, 0.78, 0.1, [1.0, 0.3, 0.3], 0.45, 6);
          gbeam(gx - 0.5, gy - 0.5, gx + 0.5, gy + 0.5, 0.12, 0.12, [1.0, 0.35, 0.35], 0.8, 0);
          gbeam(gx - 0.5, gy + 0.5, gx + 0.5, gy - 0.5, 0.12, 0.12, [1.0, 0.35, 0.35], 0.8, 0);
        }
      }
    }
    const selT = view.selectedTowerId != null ? game.towerById(view.selectedTowerId) : null;
    if (selT) {
      const gx = selT.cell % cols, gy = Math.floor(selT.cell / cols);
      gring(gx, gy, 0.74 + 0.04 * Math.sin(time * 4), 0.15, [0.85, 1.0, 1.0], 0.8, 0.065, 40);
      gring(gx, gy, 0.95, 0.13, [0.55, 0.9, 1.0], 0.32, 0.05, 44);
    }
    const selE = view.selectedEnemyId != null ? game.state.enemies.find((e) => e.id === view.selectedEnemyId && !e.dead) : null;
    if (selE) {
      const col = enemyRgb(selE.type);
      gring(selE.pos.x, selE.pos.y, (selE.def.size || 0.4) * 2.4 + 0.15, 0.08, col, 0.7, 0.06, 32);
    }

    // ---------- 8. 粒子 ----------
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.particles.splice(i, 1); continue; }
      p.gx += p.vx * dt; p.gy += p.vy * dt; p.y += p.vz * dt;
      p.vz -= p.grav * dt;
      if (p.y < 0.03) { p.y = 0.03; p.vz *= -0.42; }
      const k = clamp(p.life / p.max, 0, 1);
      const w = W(p.gx, p.gy, p.y);
      billboard(w[0], p.y, w[2], p.size * (0.6 + 0.4 * k), p.rgb, 0.9 * k, 1);
    }
  }
}