/* ============================================================
   00-utils.js — 常量、数学与颜色工具
   ============================================================ */

/* 内部渲染分辨率（16:9，CSS 像素化放大到舞台） */
const W = 480;
const H = 270;
const TEX_SIZE = 64;
/* 相机平面长度：W / (2H) 使墙面像素在水平与垂直方向等比例（方格不变形），水平 FOV ≈ 83.4° */
const FOV_PLANE = W / (2 * H);
const EYE_HEIGHT = 0.5;
const TAU = Math.PI * 2;

/* 距离雾：雾色为深紫黑，与天花板/地板远端融为一片 */
const FOG_R = 9;
const FOG_G = 8;
const FOG_B = 20;
const FOG_START = 1.6;
const FOG_END = 11.5;
const FLOOR_SHADE = 0.94;
const CEIL_SHADE = 0.66;

/* 四种墙面朝向的明暗系数：+X / -X / +Y / -Y 面向玩家的墙面 */
const FACE_SHADES = [1.0, 0.76, 0.88, 0.64];
const FACE_NAMES = ['+X', '-X', '+Y', '-Y'];

const IS_LE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
function clamp255(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function smoothstep(t) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return t * t * (3 - 2 * t);
}

/* 以 RGBA 字节序打包成 Uint32（供 ImageData 的 Uint32 视图直接写入） */
function packRGBA(r, g, b, a) {
  r = clamp255(r); g = clamp255(g); b = clamp255(b);
  a = a === undefined ? 255 : clamp255(a);
  return IS_LE
    ? (((a << 24) | (b << 16) | (g << 8) | r) >>> 0)
    : (((r << 24) | (g << 16) | (b << 8) | a) >>> 0);
}
function cR(c) { return IS_LE ? (c & 255) : ((c >>> 24) & 255); }
function cG(c) { return IS_LE ? ((c >>> 8) & 255) : ((c >>> 16) & 255); }
function cB(c) { return IS_LE ? ((c >>> 16) & 255) : ((c >>> 8) & 255); }
function cA(c) { return IS_LE ? ((c >>> 24) & 255) : (c & 255); }

/* 确定性伪随机数生成器（mulberry32）——保证纹理每次生成完全一致 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 距离亮度系数：1 = 完全清晰，0 = 完全融入雾色 */
function fogBrightness(d) {
  const t = (d - FOG_START) / (FOG_END - FOG_START);
  if (t <= 0) return 1;
  if (t >= 1) return 0;
  return 1 - smoothstep(t);
}

function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}
function angleDiff(a, b) {
  return wrapAngle(a - b);
}

function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function padScore(n) {
  const s = String(Math.max(0, Math.floor(n)));
  return s.length >= 6 ? s : '000000'.slice(s.length) + s;
}

function $(id) {
  return document.getElementById(id);
}