// 15 秒默认示例「锻字」：写成 → 成块 → 锻打 → 冷却
// 全部内容由工程数据生成：图层、关键帧、曲线、节点图、材质、顶点变形、场、粒子（几何发射 / 点爆发 / 碰撞 / 拖尾）、灯光、摄像机景深、运动模糊与音色图层。
// 节点图中「文字 → 挤出 → 世界定位 → 顶点变形（冲击场）」的输出同时扇出到 显示 / 发射 / 碰撞 三个下游，
// 因此改掉源文字（opts.char 或节点内容）后，显示网格、粒子发射面与碰撞面会一起更新。

import {
  createProject, addComp, addLayer, createShapeItem, createShapeOp, makeEffect, createPin,
  createEmitter,
} from '../core/project.js';
import { createKeyframe, makeProp } from '../core/property.js';
import { addNode, connectNodes, ensureNodeGraph } from '../core/nodes.js';
import { updateToneParams } from '../core/audio.js';
import { createColliderTarget } from '../core/particles.js';
import { mat4LookAt, mat4Perspective, mat4Multiply } from '../core/util.js';

// ---------- 缓动与关键帧工具 ----------
const EASE = {
  lin: null,
  io: [0.42, 0, 0.58, 1],        // 缓入缓出
  out: [0.0, 0, 0.35, 1],        // 快起慢停
  outStrong: [0.05, 0.72, 0.12, 1],
  in: [0.55, 0, 0.9, 0.48],      // 蓄势加速
  inStrong: [0.72, 0, 0.95, 0.3],
  soft: [0.25, 0.46, 0.45, 1],
};

function setKeys(prop, arr) {
  const list = arr
    .map(([t, value, seg]) => ({ t: Math.max(0, Math.round(t * 1000) / 1000), value, seg: seg || 'lin' }))
    .sort((a, b) => a.t - b.t);
  // 同一毫秒内只保留后写入的关键帧
  const merged = [];
  for (const it of list) {
    if (merged.length && Math.abs(merged[merged.length - 1].t - it.t) < 1e-6) merged[merged.length - 1] = it;
    else merged.push(it);
  }
  prop.keyframes = merged.map(it => createKeyframe(it.t, it.value, prop.type));
  for (let i = 0; i < merged.length - 1; i++) {
    const seg = merged[i].seg;
    if (seg === 'hold') { prop.keyframes[i].interpOut = 'hold'; continue; }
    const p = typeof seg === 'string' ? EASE[seg] : seg;
    if (!p) continue;
    prop.keyframes[i].interpOut = 'bezier';
    prop.keyframes[i].easeOut = [p[0], p[1]];
    prop.keyframes[i + 1].interpIn = 'bezier';
    prop.keyframes[i + 1].easeIn = [p[2], p[3]];
  }
  if (merged.length) prop.value = JSON.parse(JSON.stringify(prop.keyframes[merged.length - 1].value));
  return prop;
}

const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

function polyPath(points, closed = false) {
  return { closed, vertices: points.map(p => ({ v: [p[0], p[1]], in: [0, 0], out: [0, 0] })) };
}

// 世界点 → 合成屏幕像素（与 host.evalCamera 同一套矩阵约定：up = [0,-1,0]）
function projectPoint(eye, tgt, fovDeg, P, W, H) {
  const view = mat4LookAt(eye, tgt, [0, -1, 0]);
  const proj = mat4Perspective(fovDeg * Math.PI / 180, W / H, 10, 60000);
  const m = mat4Multiply(proj, view);
  const x = P[0], y = P[1], z = P[2];
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  const nx = cx / cw, ny = cy / cw;
  return [(nx * 0.5 + 0.5) * W, (0.5 - ny * 0.5) * H];
}

export function buildForgeDemo(opts = {}) {
  const CHAR = opts.char || '锻';
  const W = 1920, H = 1080, FPS = 30, DUR = 15;
  const CX = W / 2, CY = H / 2;
  const Z_PIVOT = 44;          // 字块中心深度：前表面 z = 44 - 48 = -4，后表面 z = 92
  const HIT_Z = 2;             // 打击 / 发射点略在字面之前
  const GY = 521;              // 「锻」视觉中心 y（字体包围盒中心比 translate 偏下 21px，向上抬 19px 使字块正好落在砧面上）

  const project = createProject();
  project.name = '锻字 · 十五秒';
  const comp = addComp(project, {
    name: '锻字 · 主合成', width: W, height: H, fps: FPS, duration: DUR,
    workArea: { start: 0, end: DUR }, bgColor: [0.028, 0.026, 0.032, 1],
  });
  comp.motionBlur = { enabled: true, shutterAngle: 180, shutterPhase: -90, samples: 5 };
  project.activeCompId = comp.id;
  ensureNodeGraph(comp);

  // ---------- 四段节奏与四次锻打 ----------
  const PHASE = {
    write: [0, 3.3],      // 一 · 写成：描红运笔 → 墨稿显形
    form: [3.3, 6.0],     // 二 · 成块：字块旋入、获得厚度、炉火燃起
    strike: [6.0, 10.8],  // 三 · 锻打：蓄势 → 四次锤击 → 收势
    cool: [10.8, 15.0],   // 四 · 冷却：赤热退去，露出金属本色
  };
  const HITS = [
    { t: 7.25, lx: -52, ly: -76, power: 0.9, burst: 120, dir: [-0.5, -0.62, -0.6] },
    { t: 8.02, lx: 56, ly: 52, power: 0.78, burst: 92, dir: [0.55, -0.5, -0.67] },
    { t: 8.74, lx: -50, ly: 66, power: 0.86, burst: 104, dir: [-0.58, -0.42, -0.7] },
    { t: 9.44, lx: 30, ly: -74, power: 1.0, burst: 200, dir: [0.02, -0.8, -0.6] },
  ].map(h => ({ ...h, x: CX + h.lx, y: GY + h.ly, dir: norm3(h.dir) }));

  // ---------- 摄像机曲线（先算曲线，供打击点投影与镜头参数使用）----------
  const CAM_BASE = [
    { t: 0.0, eye: [986, 552, -1460], tgt: [960, 540, 0], fov: 40, ap: 0 },
    { t: 2.9, eye: [962, 538, -1232], tgt: [960, 540, 0], fov: 40, ap: 0 },
    { t: 4.55, eye: [940, 528, -1078], tgt: [960, 542, 20], fov: 40, ap: 10 },
    { t: 5.95, eye: [912, 514, -1044], tgt: [960, 542, 30], fov: 40, ap: 16 },
    { t: 6.82, eye: [872, 504, -974], tgt: [960, 541, 30], fov: 40, ap: 20 },
    { t: 10.75, eye: [856, 510, -938], tgt: [960, 541, 30], fov: 40, ap: 20 },
    { t: 13.4, eye: [962, 521, -1238], tgt: [960, 540, 0], fov: 40, ap: 2 },
    { t: 15.0, eye: [962, 521, -1238], tgt: [960, 540, 0], fov: 40, ap: 2 },
  ];
  const smoothU = (u) => u * u * (3 - 2 * u);
  function camBaseAt(t) {
    const n = CAM_BASE.length;
    if (t <= CAM_BASE[0].t) return CAM_BASE[0];
    if (t >= CAM_BASE[n - 1].t) return CAM_BASE[n - 1];
    let i = 0;
    while (i < n - 2 && CAM_BASE[i + 1].t <= t) i++;
    const a = CAM_BASE[i], b = CAM_BASE[i + 1];
    const u = smoothU((t - a.t) / (b.t - a.t));
    const L = (p, q) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u];
    return { t, eye: L(a.eye, b.eye), tgt: L(a.tgt, b.tgt), fov: a.fov + (b.fov - a.fov) * u, ap: a.ap + (b.ap - a.ap) * u };
  }
  // 打击瞬间字面世界点在世界中的屏幕投影（锤头接触点、冲击闪光与冲击波环都对齐到这里）
  const SCREEN_HITS = HITS.map(h => {
    const st = camBaseAt(h.t);
    const p = projectPoint(st.eye, st.tgt, st.fov, [h.x, h.y, 0], W, H);
    return { x: Math.round(p[0] * 10) / 10, y: Math.round(p[1] * 10) / 10 };
  });

  // =====================================================================
  // 一、底层 2D 布景（在图层顺序里位于 3D 组之下）
  // =====================================================================

  // 炉光 · 背光晕：大椭圆 + 高斯模糊，随炉温明暗
  const bgGlow = addLayer(project, comp, 'shape', { name: '炉光 · 背光晕' });
  bgGlow.transform.position.value = [CX, CY + 6, 0];
  {
    const it = createShapeItem(project, 'ellipse', '光晕');
    it.size.value = [1180, 720];
    bgGlow.shape.items = [it];
    bgGlow.shape.style.fill.color.value = [0.6, 0.23, 0.07, 1];
    bgGlow.shape.style.stroke.enabled = false;
    const fx = makeEffect(project, 'blur');
    fx.params.radius.value = 168;
    bgGlow.effects.push(fx);
  }
  setKeys(bgGlow.transform.opacity, [
    [0, 20, 'io'], [2.8, 28, 'io'], [4.35, 58, 'io'], [5.9, 60, 'io'], [6.78, 66, 'hold'],
    [HITS[0].t - 0.02, 64, 'hold'], [HITS[0].t + 0.04, 76, 'out'], [HITS[0].t + 0.4, 66, 'hold'],
    [HITS[1].t - 0.02, 65, 'hold'], [HITS[1].t + 0.04, 75, 'out'], [HITS[1].t + 0.4, 67, 'hold'],
    [HITS[2].t - 0.02, 66, 'hold'], [HITS[2].t + 0.04, 77, 'out'], [HITS[2].t + 0.4, 68, 'hold'],
    [HITS[3].t - 0.02, 67, 'hold'], [HITS[3].t + 0.04, 82, 'out'], [HITS[3].t + 0.55, 70, 'io'],
    [10.8, 62, 'io'], [13.6, 22, 'io'], [15, 22],
  ]);

  // 铁砧：右侧带角砧的剪影
  const anvil = addLayer(project, comp, 'shape', { name: '锻台 · 铁砧' });
  anvil.transform.position.value = [CX, CY, 0];
  {
    const it = createShapeItem(project, 'path', '铁砧');
    it.path.value = polyPath([
      [-206, 256], [176, 256], [356, 280], [182, 298], [112, 304], [122, 338], [168, 354], [168, 376],
      [-168, 376], [-168, 354], [-122, 338], [-112, 304], [-206, 298],
    ], true);
    anvil.shape.items = [it];
    anvil.shape.style.fill.color.value = [0.078, 0.08, 0.098, 1];
    anvil.shape.style.stroke.enabled = true;
    anvil.shape.style.stroke.width.value = 5;
    anvil.shape.style.stroke.color.value = [0.62, 0.34, 0.16, 0.7];
  }

  // 锻台 · 炽光：砧面反射的炉火，随字块温度明暗
  const anvilHot = addLayer(project, comp, 'shape', { name: '锻台 · 炽光' });
  anvilHot.transform.position.value = [CX, CY + 259, 0];
  anvilHot.blendMode = 'add';
  {
    const it = createShapeItem(project, 'ellipse', '砧面炽光');
    it.size.value = [640, 28];
    anvilHot.shape.items = [it];
    anvilHot.shape.style.fill.color.value = [1, 0.44, 0.12, 1];
    anvilHot.shape.style.stroke.enabled = false;
    const fx = makeEffect(project, 'glow');
    fx.params.threshold.value = 0.05;
    fx.params.radius.value = 30;
    fx.params.intensity.value = 1.5;
    fx.params.color.value = [1, 0.42, 0.12, 1];
    anvilHot.effects.push(fx);
  }
  setKeys(anvilHot.transform.opacity, [
    [0, 26, 'io'], [3.2, 30, 'io'], [4.5, 82, 'io'], [5.9, 80, 'io'], [6.78, 86, 'hold'],
    [HITS[0].t - 0.02, 84, 'hold'], [HITS[0].t + 0.04, 100, 'out'], [HITS[0].t + 0.4, 86, 'hold'],
    [HITS[1].t - 0.02, 85, 'hold'], [HITS[1].t + 0.04, 98, 'out'], [HITS[1].t + 0.4, 87, 'hold'],
    [HITS[2].t - 0.02, 86, 'hold'], [HITS[2].t + 0.04, 100, 'out'], [HITS[2].t + 0.4, 88, 'hold'],
    [HITS[3].t - 0.02, 87, 'hold'], [HITS[3].t + 0.04, 106, 'out'], [HITS[3].t + 0.55, 90, 'io'],
    [10.8, 84, 'io'], [13.4, 7, 'io'], [15, 7],
  ]);

  // =====================================================================
  // 二、场 / 支点 / 摄像机 / 灯光 / 粒子 / 三维字块
  // =====================================================================

  // 冲击场 · 锻打：每次锤击在落点脉冲一次，同时驱动几何顶点（经节点变形）与粒子
  const field = addLayer(project, comp, 'field', { name: '冲击场 · 锻打', inPoint: 6.86, outPoint: 10.4 });
  field.field.fieldType = 'falloff';
  field.field.falloff = 'smooth';
  field.field.directionMode = 'radial';
  field.field.blendMode = 'add';
  field.field.affectsGeometry = true;
  field.field.affectsParticles = true;
  field.field.radius.value = 232;
  field.field.weight.value = 1;
  field.field.strength.value = 0;
  field.transform.position.value = [HITS[0].x, HITS[0].y, HIT_Z];
  setKeys(field.transform.position, [
    [6.86, [HITS[0].x, HITS[0].y, HIT_Z], 'hold'],
    [HITS[1].t - 0.02, [HITS[1].x, HITS[1].y, HIT_Z], 'hold'],
    [HITS[2].t - 0.02, [HITS[2].x, HITS[2].y, HIT_Z], 'hold'],
    [HITS[3].t - 0.02, [HITS[3].x, HITS[3].y, HIT_Z], 'hold'],
  ]);
  setKeys(field.field.strength, [
    [6.86, 0, 'hold'],
    ...HITS.flatMap(h => [
      [h.t - 0.03, 0, 'hold'],
      [h.t + 0.02, 560 * h.power, 'out'],
      [h.t + 0.2, 350 * h.power, 'io'],
      [h.t + 0.52, 0, 'hold'],
    ]),
    [10.45, 0],
  ]);

  // 字块支点（null 父级）：字块以它为中心旋转 / 缩放，冲击时回弹抖动
  const pivot = addLayer(project, comp, 'null', { name: '字块支点 · 父级' });
  pivot.transform.position.value = [CX, CY, Z_PIVOT];
  pivot.transform.anchor.value = [0, 0, 0];

  // 摄像机 · 叙事（基键 + 每次锤击的轻推镜头 + 景深）
  const camera = addLayer(project, comp, 'camera', { name: '摄像机 · 叙事', position: CAM_BASE[0].eye, fov: 40, target: CAM_BASE[0].tgt });
  camera.camera.zoom.value = 40;
  {
    const keys = [];
    const push = (t, eye, ap, seg) => keys.push({ t, eye, ap, seg });
    push(CAM_BASE[0].t, CAM_BASE[0].eye, CAM_BASE[0].ap, 'io');
    for (let i = 1; i < CAM_BASE.length; i++) push(CAM_BASE[i].t, CAM_BASE[i].eye, CAM_BASE[i].ap, i === CAM_BASE.length - 1 ? 'lin' : 'io');
    for (const h of HITS) {
      const st0 = camBaseAt(h.t - 0.07);
      const st1 = camBaseAt(h.t + 0.035);
      const st2 = camBaseAt(h.t + 0.36);
      push(h.t - 0.07, st0.eye, st0.ap, 'out');
      push(h.t + 0.035, [st1.eye[0], st1.eye[1], st1.eye[2] + 15], st1.ap + 3.5, 'io');
      push(h.t + 0.36, st2.eye, st2.ap, 'io');
    }
    keys.sort((a, b) => a.t - b.t);
    const kPos = [], kTgt = [], kFoc = [], kAp = [];
    for (const k of keys) {
      const base = camBaseAt(k.t);
      kPos.push([k.t, k.eye, k.seg]);
      kTgt.push([k.t, base.tgt, k.seg]);
      const ref = [base.tgt[0], base.tgt[1], 20];
      kFoc.push([k.t, Math.hypot(k.eye[0] - ref[0], k.eye[1] - ref[1], k.eye[2] - ref[2]), k.seg]);
      kAp.push([k.t, k.ap, k.seg]);
    }
    setKeys(camera.transform.position, kPos);
    setKeys(camera.camera.target, kTgt);
    setKeys(camera.camera.focusDistance, kFoc);
    setKeys(camera.camera.aperture, kAp);
  }
  comp.activeCameraId = camera.id;

  // 主光 · 炉火（暖橙点光，唯一投射阴影的灯）
  const keyLight = addLayer(project, comp, 'light', {
    name: '主光 · 炉火', lightType: 'point', color: [1, 0.6, 0.32, 1], intensity: 80, castShadow: true,
    position: [640, 240, -560],
  });
  keyLight.light.shadowSoftness.value = 4;
  setKeys(keyLight.light.intensity, [
    [0, 68, 'io'], [3.2, 84, 'io'], [4.55, 158, 'io'], [5.9, 146, 'io'], [6.78, 168, 'hold'],
    ...HITS.flatMap(h => [
      [h.t - 0.01, 168, 'hold'],
      [h.t + 0.035, 168 + 58 * h.power, 'out'],
      [h.t + 0.42, 160, 'io'],
    ]),
    [10.8, 156, 'io'], [13.6, 128, 'io'], [15, 128],
  ]);
  // 轮廓光 · 冷月（蓝白点光；冷却段增强，照出金属冷光与倒角高光）
  const rimLight = addLayer(project, comp, 'light', {
    name: '轮廓光 · 冷月', lightType: 'point', color: [0.58, 0.72, 1.0, 1], intensity: 56, castShadow: false,
    position: [1392, 352, -520],
  });
  setKeys(rimLight.light.intensity, [
    [0, 52, 'io'], [4.55, 68, 'io'], [6.78, 76, 'hold'],
    [10.8, 88, 'io'], [13.6, 264, 'io'], [15, 264],
  ]);
  // 底光 · 反射（从砧面往上打的暗红反光）
  const underLight = addLayer(project, comp, 'light', {
    name: '底光 · 砧面反光', lightType: 'point', color: [1, 0.42, 0.16, 1], intensity: 14, castShadow: false,
    position: [960, 902, -300],
  });
  setKeys(underLight.light.intensity, [
    [0, 12, 'io'], [3.2, 16, 'io'], [4.55, 64, 'io'], [6.78, 72, 'hold'],
    ...HITS.flatMap(h => [
      [h.t - 0.01, 72, 'hold'],
      [h.t + 0.04, 72 + 24 * h.power, 'out'],
      [h.t + 0.42, 70, 'io'],
    ]),
    [10.8, 66, 'io'], [13.4, 8, 'io'], [15, 8],
  ]);
  // 补光 · 冷面（正面偏左的冷白柔光，冷却段渐亮托出钢面正面）
  const fillLight = addLayer(project, comp, 'light', {
    name: '补光 · 冷面', lightType: 'point', color: [0.78, 0.85, 1.0, 1], intensity: 10, castShadow: false,
    position: [680, 610, -780],
  });
  setKeys(fillLight.light.intensity, [
    [0, 10, 'io'], [10.8, 14, 'io'], [13.6, 102, 'io'], [15, 102],
  ]);

  // ---------- 粒子一：余烬 · 炉火（曲线发射器，自砧面缓缓上浮）----------
  const embers = addLayer(project, comp, 'particles', {
    name: '余烬 · 炉火', particles: { seed: 5, maxParticles: 420, gravity: [0, -34, 0], emitter: { name: '炉床余烬', sourceType: 'curve' } },
  });
  embers.transform.position.value = [0, 0, 0];
  embers.transform.anchor.value = [0, 0, 0];
  {
    const cfg = embers.particles;
    const em = cfg.emitters[0];
    em.curve.value = polyPath([[1430, 802], [1240, 806], [1040, 798], [840, 804], [650, 798], [498, 804]], false);
    em.rate.value = 30;
    em.emitStart.value = 0;
    em.emitEnd.value = 11.6;
    setKeys(embers.transform.opacity, [[0, 88, 'io'], [3.2, 94, 'io'], [4.55, 100, 'hold'], [10.8, 94, 'io'], [13.4, 0, 'io'], [15, 0]]);
    em.burst.value = 0;
    em.speed.value = 30;
    em.speedVar.value = 0.55;
    em.spread.value = 52;
    em.lifetime.value = 3.4;
    em.lifetimeVar.value = 0.5;
    em.size.value = 6.5;
    em.sizeEnd.value = 1.4;
    em.colorStart.value = [1, 0.6, 0.26, 1];
    em.colorEnd.value = [1, 0.2, 0.05, 1];
    em.opacityStart.value = 0.92;
    em.opacityEnd.value = 0;
    cfg.forces.drag.value = 0.3;
    cfg.forces.wind.value = [14, 0, 0];
    cfg.trails.enabled = true;
    cfg.trails.length.value = 4;
    cfg.trails.width.value = 2.2;
    cfg.trails.color.value = [1, 0.56, 0.22, 1];
    cfg.trails.fade.value = 0.9;
  }

  // ---------- 粒子二：火星 · 锻打（点爆发 ×4 + 字面几何发射 + 场 + 节点碰撞 + 次级火星 + 拖尾）----------
  const sparks = addLayer(project, comp, 'particles', {
    name: '火星 · 锻打', inPoint: 3.85, outPoint: 11.95,
    particles: { seed: 11, maxParticles: 2200, gravity: [0, 760, 0], emitter: { name: '爆发 1 · 第一锤', sourceType: 'point' } },
  });
  sparks.transform.position.value = [0, 0, 0];
  sparks.transform.anchor.value = [0, 0, 0];

  // ---------- 字块 · 锻（节点几何 → 三维实体）----------
  const hero = addLayer(project, comp, 'solid3d', {
    name: '字块 · 锻（节点几何）', sourceKind: 'node', nodeId: null,
  });
  hero.parentId = pivot.id;
  // 节点几何已在「世界定位」节点里落到 (960, 540, 44)；父级支点又位于同一点，
  // 所以子层局部偏移取 -P，使「世界矩阵 = T(P) · R · S · T(-P)」= 绕字块中心旋转/缩放。
  hero.transform.position.value = [-CX, -CY, -Z_PIVOT];
  hero.transform.anchor.value = [0, 0, 0];
  hero.motionBlur = true;
  hero.castShadow = true;
  hero.receiveShadow = true;

  // =====================================================================
  // 三、节点图：文字 → 挤出 → 世界定位 → 顶点变形（冲击场）→ 显示 / 发射 / 碰撞
  // =====================================================================
  const nText = addNode(project, comp, 'text', { x: 24, y: 36, name: '字 · 轮廓', params: { content: CHAR, fontSize: 420, tracking: 0, lineHeight: 1.15 } });
  const nExtrude = addNode(project, comp, 'extrude', { x: 250, y: 36, name: '挤出 · 字块', params: { depth: 96, bevel: 12, bevelSize: 7 } });
  const nPlace = addNode(project, comp, 'transform', { x: 476, y: 36, name: '世界定位', params: { translate: [CX, GY, Z_PIVOT], rotate: [0, 0, 0], scale: 100 } });
  const nDeform = addNode(project, comp, 'deform', { x: 702, y: 36, name: '顶点变形 · 冲击场', params: { bend: 0, twist: 0, fieldId: field.id, fieldStrength: 16 } });
  const nDisplay = addNode(project, comp, 'outDisplay', { x: 960, y: 0, name: '显示输出 · 字块', params: { label: '字块显示' } });
  const nEmitter = addNode(project, comp, 'outEmitter', { x: 960, y: 126, name: '发射输出 · 火星', params: { particleLayerId: sparks.id, emitterIndex: 4 } });
  const nCollider = addNode(project, comp, 'outCollider', { x: 960, y: 252, name: '碰撞输出 · 字面', params: { particleLayerId: sparks.id } });
  connectNodes(comp, nText.id, 'out', nExtrude.id, 'in');
  connectNodes(comp, nExtrude.id, 'out', nPlace.id, 'in');
  connectNodes(comp, nPlace.id, 'out', nDeform.id, 'in');
  connectNodes(comp, nDeform.id, 'out', nDisplay.id, 'in');
  connectNodes(comp, nDeform.id, 'out', nEmitter.id, 'in');
  connectNodes(comp, nDeform.id, 'out', nCollider.id, 'in');
  comp.nodeGraph.links.forEach((l, i) => { l.id = 'k' + (101 + i); });
  hero.source.nodeId = nDisplay.id;

  // =====================================================================
  // 四、配置火星粒子（引用 outEmitter / outCollider 节点）
  // =====================================================================
  {
    const cfg = sparks.particles;
    cfg.forces.gravity.value = [0, 760, 0];
    cfg.forces.drag.value = 0.42;
    const pointNames = ['爆发 1 · 第一锤', '爆发 2 · 第二锤', '爆发 3 · 第三锤', '爆发 4 · 终结一锤'];
    for (let i = 0; i < HITS.length; i++) {
      const h = HITS[i];
      const em = i === 0 ? cfg.emitters[0] : createEmitter(project, { name: pointNames[i], sourceType: 'point' });
      if (i > 0) cfg.emitters.push(em);
      em.name = pointNames[i];
      em.sourceType = 'point';
      em.position.value = [h.x, h.y, HIT_Z];
      em.direction.value = h.dir;
      em.rate.value = i === 3 ? 90 : 0;
      em.burst.value = h.burst;
      em.emitStart.value = h.t;
      em.emitEnd.value = h.t + (i === 3 ? 0.24 : 0.03);
      em.speed.value = 780 + 130 * h.power;
      em.speedVar.value = 0.55;
      em.spread.value = i === 3 ? 86 : 76;
      em.inheritVelocity.value = 0;
      em.lifetime.value = 1.0 + 0.46 * h.power;
      em.lifetimeVar.value = 0.48;
      em.size.value = i === 3 ? 17 : 15;
      em.sizeEnd.value = 1.8;
      em.colorStart.value = [1, 0.86, 0.52, 1];
      em.colorEnd.value = [1, 0.2, 0.03, 1];
      em.opacityStart.value = 1;
      em.opacityEnd.value = 0;
    }
    // 第五个发射器：沿字面几何持续溢出细小余烬（节点发射输出）
    const emGeo = createEmitter(project, { name: '字面余烬 · 几何发射', sourceType: 'geometry' });
    emGeo.nodeId = nEmitter.id;
    emGeo.layerId = null;
    emGeo.position.value = [0, 0, 0];
    emGeo.speed.value = 150;
    emGeo.speedVar.value = 0.6;
    emGeo.spread.value = 58;
    emGeo.inheritVelocity.value = 0;
    emGeo.lifetime.value = 1.05;
    emGeo.lifetimeVar.value = 0.5;
    emGeo.size.value = 7;
    emGeo.sizeEnd.value = 1.2;
    emGeo.colorStart.value = [1, 0.72, 0.34, 1];
    emGeo.colorEnd.value = [1, 0.22, 0.04, 1];
    emGeo.opacityStart.value = 1;
    emGeo.opacityEnd.value = 0;
    emGeo.burst.value = 0;
    emGeo.emitStart.value = 3.8;
    emGeo.emitEnd.value = DUR;
    emGeo.rate.value = 0;
    cfg.emitters.push(emGeo);
    setKeys(emGeo.rate, [
      [3.8, 0, 'io'], [4.85, 38, 'io'], [6.78, 46, 'io'], [10.3, 36, 'io'], [10.9, 7, 'io'], [11.35, 0, 'hold'], [15, 0],
    ]);
    // 场耦合：冲击场同时推动火星（与顶点变形共用同一个场）
    cfg.fields = [{ fieldLayerId: field.id, strength: makeProp('number', 40, { key: 'fieldBind', label: '场强度', min: -5000, max: 5000 }) }];
    // 碰撞：火星撞回字面（节点几何输出）时反弹、降温变色、损失寿命并溅出次级火星
    cfg.collide.enabled = true;
    const ct = createColliderTarget(project);
    ct.type = 'node';
    ct.nodeId = nCollider.id;
    ct.friction.value = 0.14;
    ct.restitution.value = 0.55;
    cfg.collide.targets = [ct];
    cfg.collide.events.recolor = true;
    cfg.collide.events.collideColor.value = [1, 0.4, 0.1, 1];
    cfg.collide.events.lifeDelta.value = -0.26;
    cfg.collide.events.secondary.enabled = true;
    cfg.collide.events.secondary.count.value = 3;
    cfg.collide.events.secondary.speed.value = 210;
    cfg.collide.events.secondary.lifetime.value = 0.32;
    cfg.trails.enabled = true;
    cfg.trails.length.value = 10;
    cfg.trails.width.value = 3.6;
    cfg.trails.color.value = [1, 0.72, 0.4, 1];
    cfg.trails.fade.value = 0.85;
  }

  // =====================================================================
  // 五、字块：材质演化（赤热 → 金属本色）+ 支点动画 + 图层变形（图钉 / 弯曲 / 扭转回弹）
  // =====================================================================
  {
    const mat = hero.material;
    setKeys(mat.baseColor, [
      [0, [0.4, 0.2, 0.1, 1], 'hold'], [3.22, [0.4, 0.2, 0.1, 1], 'io'], [4.55, [0.72, 0.34, 0.16, 1], 'hold'],
      [10.8, [0.72, 0.34, 0.16, 1], 'io'], [13.15, [0.74, 0.78, 0.86, 1], 'hold'], [15, [0.74, 0.78, 0.86, 1]],
    ]);
    setKeys(mat.emission, [
      [0, [1, 0.3, 0.06, 1], 'hold'], [10.8, [1, 0.3, 0.06, 1], 'io'], [13.1, [1, 0.24, 0.05, 1], 'hold'], [15, [1, 0.24, 0.05, 1]],
    ]);
    setKeys(mat.emissionStrength, [
      [0, 0.22, 'hold'], [3.2, 0.22, 'out'], [3.9, 0.95, 'io'], [4.65, 1.32, 'io'], [5.6, 1.08, 'io'], [6.78, 1.36, 'hold'],
      [HITS[0].t - 0.01, 1.36, 'hold'], [HITS[0].t + 0.035, 1.36 + 0.72 * HITS[0].power, 'out'], [HITS[0].t + 0.42, 1.28, 'io'],
      [HITS[1].t - 0.01, 1.28, 'hold'], [HITS[1].t + 0.035, 1.28 + 0.72 * HITS[1].power, 'out'], [HITS[1].t + 0.42, 1.22, 'io'],
      [HITS[2].t - 0.01, 1.22, 'hold'], [HITS[2].t + 0.035, 1.22 + 0.72 * HITS[2].power, 'out'], [HITS[2].t + 0.42, 1.18, 'io'],
      [HITS[3].t - 0.01, 1.18, 'hold'], [HITS[3].t + 0.035, 1.18 + 0.78 * HITS[3].power, 'out'], [HITS[3].t + 0.42, 1.24, 'io'],
      [10.8, 1.3, 'hold'], [11.5, 0.64, 'io'], [12.3, 0.22, 'io'], [13.05, 0.0, 'io'], [15, 0.0],
    ]);
    setKeys(mat.metalness, [[0, 0.8, 'hold'], [10.8, 0.82, 'io'], [13.15, 0.86, 'hold'], [15, 0.86]]);
    setKeys(mat.roughness, [[0, 0.48, 'io'], [4.5, 0.42, 'io'], [10.8, 0.42, 'io'], [13.15, 0.24, 'hold'], [15, 0.24]]);
    setKeys(hero.transform.opacity, [[0, 0, 'hold'], [3.22, 0, 'out'], [3.66, 100, 'hold'], [15, 100]]);

    // 支点：成块时从几乎侧立旋转到正面（露出 96 的厚度），锻打时承击回弹，冷却时定姿
    const HB = [13, 12.3, 11.6, 10.9]; // 四次锤击时的 rotationY 基准
    setKeys(pivot.transform.rotationY, [
      [0, -84, 'hold'], [3.22, -84, 'outStrong'], [4.5, 0, 'io'], [5.9, 11, 'io'],
      [6.78, 13, 'hold'],
      ...HITS.flatMap((h, i) => [
        [h.t - 0.01, HB[i], 'hold'],
        [h.t + 0.065, HB[i] - 2.8 * h.power, 'out'],
        [h.t + 0.34, HB[i] + 0.9, 'io'],
        [i < 3 ? HITS[i + 1].t - 0.01 : 10.2, i < 3 ? HB[i + 1] : 10.4, 'io'],
      ]),
      [10.85, 10.2, 'io'], [12.75, -5.5, 'io'], [13.45, -5.5, 'hold'], [15, -5.5],
    ]);
    setKeys(pivot.transform.rotationX, [
      [0, 15, 'hold'], [3.22, 15, 'io'], [4.65, -2, 'io'], [5.9, 3, 'io'], [6.78, 5.5, 'hold'],
      ...HITS.flatMap(h => [
        [h.t - 0.01, 5.5, 'hold'], [h.t + 0.06, 5.5 - 1.5 * h.power, 'out'], [h.t + 0.36, 5.5 + 0.4, 'io'],
      ]),
      [10.8, 5.2, 'io'], [13.0, 1.4, 'io'], [13.8, 1.4, 'hold'], [15, 1.4],
    ]);
    setKeys(pivot.transform.rotation, [
      [0, -8, 'hold'], [3.22, -8, 'io'], [4.6, 0, 'io'], [5.9, -1.5, 'io'], [6.78, -3, 'hold'],
      ...HITS.flatMap(h => [
        [h.t - 0.01, -3, 'hold'], [h.t + 0.055, -3 + 1.8 * h.power, 'out'], [h.t + 0.32, -3 - 0.8, 'io'], [h.t + 0.55, -3, 'hold'],
      ]),
      [10.8, -2.6, 'io'], [13.1, 0, 'io'], [15, 0],
    ]);
    setKeys(pivot.transform.scale, [
      [0, [86, 86, 86], 'hold'], [3.22, [88, 88, 88], 'outStrong'], [4.55, [105, 105, 105], 'io'], [5.85, [100, 100, 100], 'io'],
      [15, [100, 100, 100]],
    ]);

    // 图层变形：弯曲 / 扭转随锤击震荡回弹
    setKeys(hero.deform.bend, [
      [0, 0, 'hold'],
      ...HITS.flatMap(h => [
        [h.t - 0.01, 0, 'hold'], [h.t + 0.055, 5.6 * h.power, 'out'], [h.t + 0.3, -2.6 * h.power, 'io'], [h.t + 0.55, 0, 'io'],
      ]),
      [10.0, 0.7, 'io'], [10.5, 0, 'io'], [15, 0],
    ]);
    setKeys(hero.deform.twist, [
      [0, 0, 'hold'],
      ...HITS.flatMap(h => [
        [h.t - 0.01, 0, 'hold'], [h.t + 0.06, 2.6 * h.power, 'out'], [h.t + 0.32, -1.1 * h.power, 'io'], [h.t + 0.56, 0, 'io'],
      ]),
      [15, 0],
    ]);

    // 图钉：上左 / 下右各一枚，锤击时局部压扁一下
    const pinA = createPin('图钉 A · 上左');
    pinA.position.value = [HITS[0].x, HITS[0].y];
    pinA.radius.value = 200;
    setKeys(pinA.scale, [[0, 100, 'hold'], [HITS[0].t - 0.01, 100, 'hold'], [HITS[0].t + 0.05, 86, 'out'], [HITS[0].t + 0.46, 100, 'hold'], [HITS[2].t - 0.01, 100, 'hold'], [HITS[2].t + 0.05, 92, 'out'], [HITS[2].t + 0.46, 100, 'hold'], [15, 100]]);
    setKeys(pinA.rotation, [[0, 0, 'hold'], [HITS[0].t - 0.01, 0, 'hold'], [HITS[0].t + 0.05, 6, 'out'], [HITS[0].t + 0.5, 0, 'hold'], [HITS[2].t - 0.01, 0, 'hold'], [HITS[2].t + 0.05, -4, 'out'], [HITS[2].t + 0.5, 0, 'hold'], [15, 0]]);
    const pinB = createPin('图钉 B · 下右');
    pinB.position.value = [HITS[1].x, HITS[1].y];
    pinB.radius.value = 200;
    setKeys(pinB.scale, [[0, 100, 'hold'], [HITS[1].t - 0.01, 100, 'hold'], [HITS[1].t + 0.05, 85, 'out'], [HITS[1].t + 0.46, 100, 'hold'], [HITS[3].t - 0.01, 100, 'hold'], [HITS[3].t + 0.05, 90, 'out'], [HITS[3].t + 0.46, 100, 'hold'], [15, 100]]);
    setKeys(pinB.rotation, [[0, 0, 'hold'], [HITS[1].t - 0.01, 0, 'hold'], [HITS[1].t + 0.05, -6, 'out'], [HITS[1].t + 0.5, 0, 'hold'], [HITS[3].t - 0.01, 0, 'hold'], [HITS[3].t + 0.05, 5, 'out'], [HITS[3].t + 0.5, 0, 'hold'], [15, 0]]);
    hero.deform.pins = [pinA, pinB];
  }

  // =====================================================================
  // 六、2D 前景：描红 → 墨稿 → 锻锤 → 冲击闪光 / 冲击波环 → 分段题记
  // =====================================================================

  // 墨稿 · 锻（实际字形，用于描红取样与显形）
  const inkText = addLayer(project, comp, 'text', {
    name: '墨稿 · 锻', outPoint: 3.98,
    text: { content: CHAR, fontSize: 420, align: 'center', fill: [1, 0.62, 0.28, 1], tracking: 0, lineHeight: 1.15 },
  });
  inkText.transform.position.value = [CX, CY, 0];
  {
    const eg = makeEffect(project, 'glow');
    eg.params.threshold.value = 0.32;
    eg.params.radius.value = 34;
    eg.params.intensity.value = 1.15;
    eg.params.color.value = [1, 0.52, 0.2, 1];
    inkText.effects.push(eg);
  }
  setKeys(inkText.transform.position, [[0, [CX, CY + 5, 0], 'hold'], [2.4, [CX, CY + 5, 0], 'io'], [3.9, [CX, CY - 2, 0], 'io']]);
  setKeys(inkText.transform.scale, [[0, [96, 96, 96], 'hold'], [2.4, [96, 96, 96], 'out'], [3.9, [103, 103, 103], 'io']]);
  setKeys(inkText.transform.opacity, [[0, 0, 'hold'], [2.4, 0, 'out'], [3.02, 100, 'hold'], [3.52, 100, 'io'], [3.93, 0, 'hold']]);

  // 描红 · 轮廓显影：直接取墨稿字形轮廓，用修剪路径沿轮廓逐段写出
  const trace = addLayer(project, comp, 'shape', { name: '描红 · 轮廓显影', outPoint: 3.06 });
  trace.shape.source.layerId = inkText.id;
  trace.shape.items = [];
  {
    const trim = createShapeOp(project, 'trim', { name: '运笔 · 修剪路径' });
    trim.start.value = 0;
    trim.end.value = 6;
    trim.offset.value = 0;
    trace.shape.ops = [trim];
    setKeys(trim.end, [[0, 16, 'io'], [0.5, 32, 'io'], [1.05, 52, 'io'], [1.6, 72, 'io'], [2.05, 88, 'io'], [2.48, 100, 'hold'], [15, 100]]);
    trace.shape.style.fill.enabled = false;
    trace.shape.style.stroke.enabled = true;
    trace.shape.style.stroke.width.value = 9;
    trace.shape.style.stroke.color.value = [1, 0.76, 0.4, 1];
    const tg = makeEffect(project, 'glow');
    tg.params.threshold.value = 0.25;
    tg.params.radius.value = 18;
    tg.params.intensity.value = 0.85;
    tg.params.color.value = [1, 0.55, 0.2, 1];
    trace.effects.push(tg);
  }
  trace.transform.position.value = [CX, CY, 0];
  setKeys(trace.transform.opacity, [[0, 90, 'hold'], [2.45, 90, 'io'], [3.02, 0, 'hold']]);

  // 锻锤 · 锤影（锚点在锤面底部中心，接触点即图层位置）
  const hammer = addLayer(project, comp, 'shape', { name: '锻锤 · 锤影', inPoint: 5.72, outPoint: 10.86 });
  hammer.motionBlur = true;
  {
    const handle = createShapeItem(project, 'rect', '锤柄');
    handle.size.value = [56, 470];
    handle.roundness.value = 27;
    handle.position.value = [236, -222];
    handle.rotation.value = 130;
    const head = createShapeItem(project, 'rect', '锤头');
    head.size.value = [238, 128];
    head.roundness.value = 20;
    head.position.value = [0, -64];
    head.rotation.value = 0;
    hammer.shape.items = [handle, head];
    hammer.shape.style.fill.enabled = true;
    hammer.shape.style.fill.color.value = [0.115, 0.12, 0.145, 1];
    hammer.shape.style.stroke.enabled = true;
    hammer.shape.style.stroke.width.value = 5;
    hammer.shape.style.stroke.color.value = [1, 0.6, 0.28, 0.8];
    const hg = makeEffect(project, 'glow');
    hg.params.threshold.value = 0.55;
    hg.params.radius.value = 20;
    hg.params.intensity.value = 0.5;
    hg.params.color.value = [1, 0.5, 0.2, 1];
    hammer.effects.push(hg);
  }
  {
    const READY = { dx: 150, dy: -245, rot: -34 };
    const WIND = { dx: 134, dy: -294, rot: -40 };
    const BOUNCE = { dx: 78, dy: -128, rot: -20 };
    const EXIT = { dx: 330, dy: -470, rot: -58 };
    const kPos = [], kRot = [];
    const first = HITS[0];
    kPos.push([5.72, [first.x + 486, first.y - 540, 0], 'out']);
    kRot.push([5.72, -66, 'out']);
    kPos.push([6.38, [first.x + READY.dx, first.y + READY.dy, 0], 'io']);
    kRot.push([6.38, READY.rot, 'io']);
    for (const h of HITS) {
      kPos.push([h.t - 0.3, [h.x + WIND.dx, h.y + WIND.dy, 0], 'io']);
      kRot.push([h.t - 0.3, WIND.rot, 'io']);
      kPos.push([h.t - 0.13, [h.x + WIND.dx * 0.96, h.y + WIND.dy * 0.96, 0], 'in']);
      kRot.push([h.t - 0.13, WIND.rot + 3, 'in']);
      kPos.push([h.t, [h.x - 2, h.y - 2, 0], 'out']);
      kRot.push([h.t, 3, 'out']);
      kPos.push([h.t + 0.05, [h.x - 1, h.y + 3, 0], 'out']);
      kRot.push([h.t + 0.05, -1, 'out']);
      kPos.push([h.t + 0.26, [h.x + BOUNCE.dx, h.y + BOUNCE.dy, 0], 'io']);
      kRot.push([h.t + 0.26, BOUNCE.rot, 'io']);
    }
    const last = HITS[3];
    kPos.push([last.t + 0.68, [last.x + 250, last.y - 360, 0], 'io']);
    kRot.push([last.t + 0.68, -46, 'io']);
    kPos.push([10.82, [last.x + EXIT.dx, last.y + EXIT.dy, 0], 'io']);
    kRot.push([10.82, EXIT.rot, 'io']);
    setKeys(hammer.transform.position, kPos);
    setKeys(hammer.transform.rotation, kRot);
    setKeys(hammer.transform.opacity, [[5.72, 0, 'out'], [6.1, 100, 'hold'], [10.24, 100, 'io'], [10.83, 0, 'hold']]);
  }

  // 冲击闪光（叠加混合光核，落点处爆闪）
  const flash = addLayer(project, comp, 'shape', { name: '冲击闪光', inPoint: 6.95, outPoint: 10.72 });
  flash.blendMode = 'screen';
  flash.transform.position.value = [SCREEN_HITS[0].x, SCREEN_HITS[0].y, 0];
  {
    // 十字星芒：横 / 竖 / 两条斜芒，叠加辉光读作撞击闪光
    const spikes = [
      ['横芒', [310, 24], 0], ['竖芒', [24, 310], 0], ['斜芒 A', [200, 16], 45], ['斜芒 B', [200, 16], -45],
    ].map(([nm, sz, rot]) => {
      const it = createShapeItem(project, 'rect', nm);
      it.size.value = sz; it.roundness.value = 8; it.position.value = [0, 0]; it.rotation.value = rot;
      return it;
    });
    flash.shape.items = spikes;
    flash.shape.style.fill.color.value = [1, 0.7, 0.3, 1];
    flash.shape.style.stroke.enabled = false;
    const fg = makeEffect(project, 'glow');
    fg.params.threshold.value = 0.05;
    fg.params.radius.value = 60;
    fg.params.intensity.value = 1.25;
    fg.params.color.value = [1, 0.36, 0.08, 1];
    flash.effects.push(fg);
  }
  setKeys(flash.transform.position, SCREEN_HITS.map((s, i) => [i === 0 ? 6.95 : HITS[i].t - 0.012, [s.x, s.y, 0], 'hold']));
  setKeys(flash.transform.scale, [
    [6.9, [44, 44, 100], 'hold'],
    ...HITS.flatMap(h => [[h.t - 0.02, [44, 44, 100], 'hold'], [h.t + 0.03, [106 + 14 * h.power, 106 + 14 * h.power, 100], 'out'], [h.t + 0.26, [262, 262, 100], 'io']]),
    [15, [262, 262, 100]],
  ]);
  setKeys(flash.transform.opacity, [
    [6.9, 0, 'hold'],
    ...HITS.flatMap(h => [[h.t - 0.02, 0, 'hold'], [h.t + 0.016, 96 + 6 * h.power, 'out'], [h.t + 0.11, 44, 'io'], [h.t + 0.26, 0, 'hold']]),
    [15, 0],
  ]);

  // 冲击波环（细环扩散淡出）
  const ring = addLayer(project, comp, 'shape', { name: '冲击波环', inPoint: 6.95, outPoint: 10.72 });
  ring.blendMode = 'screen';
  ring.transform.position.value = [SCREEN_HITS[0].x, SCREEN_HITS[0].y, 0];
  {
    const it = createShapeItem(project, 'ellipse', '冲击环');
    it.size.value = [260, 260];
    ring.shape.items = [it];
    ring.shape.style.fill.enabled = false;
    ring.shape.style.stroke.enabled = true;
    ring.shape.style.stroke.width.value = 8;
    ring.shape.style.stroke.color.value = [1, 0.66, 0.34, 1];
  }
  setKeys(ring.transform.position, SCREEN_HITS.map((s, i) => [i === 0 ? 6.95 : HITS[i].t - 0.012, [s.x, s.y, 0], 'hold']));
  setKeys(ring.transform.scale, [
    [6.9, [34, 34, 100], 'hold'],
    ...HITS.flatMap(h => [[h.t - 0.02, [30, 30, 100], 'out'], [h.t + 0.32, [236, 236, 100], 'hold']]),
    [15, [236, 236, 100]],
  ]);
  setKeys(ring.transform.opacity, [
    [6.9, 0, 'hold'],
    ...HITS.flatMap(h => [[h.t - 0.02, 0, 'out'], [h.t + 0.03, 78 + 8 * h.power, 'io'], [h.t + 0.34, 0, 'hold']]),
    [15, 0],
  ]);

  // 分段题记（左下角小字，跨段交叉淡入淡出）
  function makeCaption(name, text, tIn, tOut, holdIn, fadeOut) {
    const cap = addLayer(project, comp, 'text', {
      name: '题记 · ' + name, inPoint: tIn, outPoint: tOut,
      text: { content: text, fontSize: 46, align: 'left', fill: [1, 0.82, 0.6, 1], tracking: 230, lineHeight: 1.1 },
    });
    cap.transform.position.value = [170, 926, 0];
    const fadeIn = tIn <= 0 ? null : tIn + 0.42;
    const keys = [];
    if (fadeIn == null) keys.push([0, 86, 'hold']);
    else { keys.push([tIn, 0, 'out']); keys.push([fadeIn, 86, 'hold']); }
    keys.push([tOut - 0.5, 86, 'io']);
    keys.push([tOut, 0, 'hold']);
    setKeys(cap.transform.opacity, keys);
    if (fadeIn == null) {
      setKeys(cap.transform.position, [[0, [170, 926, 0], 'hold']]);
    } else {
      setKeys(cap.transform.position, [[tIn, [152, 926, 0], 'out'], [fadeIn + 0.1, [170, 926, 0], 'io'], [tOut, [170, 926, 0], 'lin']]);
    }
    return cap;
  }
  const cap1 = makeCaption('一 写成', '一 · 写成', 0, 3.3);
  const cap2 = makeCaption('二 成块', '二 · 成块', 3.36, 6.14);
  const cap3 = makeCaption('三 锻打', '三 · 锻打', 6.12, 10.84);
  const cap4 = makeCaption('四 冷却', '四 · 冷却', 10.86, 13.6);

  // =====================================================================
  // 七、音色图层（WebAudio 实时合成；播放时与画面同一时钟对齐）
  // =====================================================================
  function makeTone(name, preset, { volume = 60, pan = 0, events = [], params = {}, inPoint = 0, outPoint = DUR } = {}) {
    const layer = addLayer(project, comp, 'tone', { name, inPoint, outPoint, tone: { preset, volume, pan, events } });
    updateToneParams(project, layer, preset);
    layer.tone.volume.value = volume;
    layer.tone.pan.value = pan;
    for (const [k, v] of Object.entries(params)) if (layer.tone.params[k]) layer.tone.params[k].value = v;
    return layer;
  }
  // 写成：拨弦如运笔
  const tPluck = makeTone('拨弦 · 运笔', 'pluck', {
    volume: 40, params: { freq: 330, decay: 1.3, brightness: 0.55 },
    events: [
      { t: 0.35, dur: 1.0, vel: 0.5, freq: 293.66 }, { t: 1.15, dur: 1.0, vel: 0.45, freq: 392.0 },
      { t: 1.95, dur: 1.0, vel: 0.5, freq: 440.0 }, { t: 2.55, dur: 1.2, vel: 0.55, freq: 587.33 },
    ],
  });
  // 铺底：炉火低鸣（全程）
  const tPadLow = makeTone('配乐 · 炉火铺底', 'pad', {
    volume: 46, params: { freq: 55, brightness: 560, attack: 1.6, detune: 10 },
    events: [{ t: 0, dur: DUR, vel: 0.62 }],
  });
  // 成块和声
  const tPadForm = makeTone('配乐 · 成块和声', 'pad', {
    volume: 40, params: { freq: 82.4, brightness: 900, attack: 1.2, detune: 14 }, inPoint: 3.2, outPoint: 11.05,
    events: [{ t: 3.25, dur: 3.6, vel: 0.55 }, { t: 6.75, dur: 4.2, vel: 0.36, freq: 65.4 }],
  });
  // 冷却和声
  const tPadCool = makeTone('配乐 · 冷却和声', 'pad', {
    volume: 38, params: { freq: 61.7, brightness: 480, attack: 1.4, detune: 9 }, inPoint: 10.75, outPoint: DUR,
    events: [{ t: 10.8, dur: 4.2, vel: 0.5 }, { t: 12.9, dur: 2.1, vel: 0.4, freq: 92.5 }],
  });
  // 钟磬：字块成形与冷却定音
  const tBell = makeTone('音色 · 清鸣钟磬', 'bell', {
    volume: 44, params: { freq: 523.25, decay: 2.6, brightness: 0.5 },
    events: [
      { t: 3.3, dur: 3.2, vel: 0.5, freq: 392.0 }, { t: 4.45, dur: 2.8, vel: 0.42, freq: 587.33 },
      { t: 10.95, dur: 3.8, vel: 0.55, freq: 261.63 }, { t: 13.1, dur: 1.8, vel: 0.4, freq: 392.0 },
    ],
  });
  // 蓄势上升
  const tRiser = makeTone('音效 · 蓄势上升', 'riser', {
    volume: 44, params: { freq: 95, brightness: 2800 },
    events: [{ t: 5.82, dur: 1.36, vel: 0.85 }],
  });
  // 锻锤重击（与锤头落点同刻）
  const tHammer = makeTone('音效 · 锻锤重击', 'hammer', {
    volume: 86, params: { freq: 150, decay: 0.95, brightness: 0.72 },
    events: [
      { t: HITS[0].t, dur: 0.9, vel: 0.85, freq: 155 }, { t: HITS[1].t, dur: 0.9, vel: 0.78, freq: 168 },
      { t: HITS[2].t, dur: 0.9, vel: 0.85, freq: 150 }, { t: HITS[3].t, dur: 1.1, vel: 1.0, freq: 124 },
    ],
  });
  // 火星迸溅（随每一锤）
  const tSpark = makeTone('音效 · 火星迸溅', 'spark', {
    volume: 60, params: { decay: 0.55, brightness: 5200, density: 0.7 },
    events: [
      { t: HITS[0].t + 0.03, dur: 0.75, vel: 0.8 }, { t: HITS[1].t + 0.03, dur: 0.7, vel: 0.72 },
      { t: HITS[2].t + 0.03, dur: 0.75, vel: 0.8 }, { t: HITS[3].t + 0.03, dur: 0.9, vel: 1.0 },
      { t: 9.68, dur: 0.7, vel: 0.62 },
    ],
  });
  // 冷却嘶鸣
  const tSizzle = makeTone('音效 · 冷却嘶鸣', 'spark', {
    volume: 30, params: { decay: 1.5, brightness: 6800, density: 0.35 },
    events: [{ t: 10.85, dur: 1.7, vel: 0.55 }, { t: 11.55, dur: 1.3, vel: 0.32 }],
  });
  // 低音冲击（块成形 + 四次锤击）
  const tBass = makeTone('低音 · 冲击', 'bass', {
    volume: 72, params: { freq: 54, decay: 0.55 },
    events: [
      { t: 3.34, dur: 1.0, vel: 0.72, freq: 50 }, { t: HITS[0].t, dur: 0.9, vel: 0.9, freq: 56 },
      { t: HITS[1].t, dur: 0.9, vel: 0.8, freq: 60 }, { t: HITS[2].t, dur: 0.9, vel: 0.86, freq: 56 },
      { t: HITS[3].t, dur: 1.1, vel: 1.0, freq: 46 },
    ],
  });

  // =====================================================================
  // 七、表达式（在关键帧之上叠加：确定性 wiggle / 函数曲线 / 跨图层引用）
  // =====================================================================
  // 1) 支点呼吸：成块后至冷却前叠加极轻微的手持晃动；首尾时段系数为 0，保证首帧与末帧静止
  pivot.transform.rotation.exprEnabled = true;
  pivot.transform.rotation.expr = 'value + (wiggle(0.7, 0.38) - value) * ease(time, 3.2, 4.6, 0, 1) * ease(time, 12.6, 13.6, 1, 0)';
  // 2) 冲击场半径随炉火脉动（正弦叠加在数值上；仅场存续期间 6.86s–10.4s 生效，场外保持基准值）
  field.field.radius.exprEnabled = true;
  field.field.radius.expr = 'value + 11 * Math.sin(time * 2.4) * ease(time, 6.86, 7.02, 0, 1) * ease(time, 10.24, 10.4, 1, 0)';
  // 3) 主光闪烁：仅锻打段（6.0s–10.95s）叠加不规则抖动，其余时间严格等于关键帧值
  keyLight.light.intensity.exprEnabled = true;
  keyLight.light.intensity.expr = 'value + (wiggle(6, 15) - value) * ease(time, 6.0, 6.8, 0, 1) * ease(time, 10.6, 10.95, 1, 0)';
  // 4) 背光晕与摄像机做反向视差（跨图层引用摄像机位置）
  bgGlow.transform.position.exprEnabled = true;
  bgGlow.transform.position.expr = '[960 - (thisComp.layer("摄像机 · 叙事").transform.position[0] - 960) * 0.35, 546 - (thisComp.layer("摄像机 · 叙事").transform.position[1] - 540) * 0.35, 0]';

  // =====================================================================
  // 八、图层堆叠顺序（下标 0 最上层）
  // =====================================================================
  comp.layers = [
    cap1, cap2, cap3, cap4,
    flash, ring, hammer, trace, inkText,
    hero, embers, sparks, pivot, field, camera,
    keyLight, rimLight, underLight, fillLight,
    anvilHot, anvil, bgGlow,
    tPluck, tPadLow, tPadForm, tPadCool, tBell, tRiser, tHammer, tSpark, tSizzle, tBass,
  ];
  // 清掉 addLayer 过程中留下的、不在最终顺序里的空引用（无）
  return project;
}

export default buildForgeDemo;