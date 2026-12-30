/**
 * 《黑井 · 硅光织境》NVIDIA B200 网页艺术主入口
 * 职责：
 * - 初始化 Three.js WebGL 渲染管线、离屏渲染目标与统一后处理/精度微缩放着色器
 * - 组装三套不同尺度的高精三维模型（B200 封装 / HGX+GB200 平台 / NVL72 机柜与数据中心）
 * - 管理 20 屏滚动叙事、可打断章节跳转、跨篇章持久化交互与键盘无障碍操作
 * - 暴露完全确定性的逐帧视频导出接口 window.videoExport
 */
import * as THREE from 'three';
import {
  CHAPTERS,
  INFERENCE_SEEDS,
  EXPORT_DURATION_SEC,
  mapExportTimeToProgress,
  getChapterForProgress,
  clamp,
  lerp,
  smoothstep,
} from './config.js';
import {
  createDieMaps,
  createInterposerMap,
  createSubstrateMap,
  createBrushedMetalMap,
} from './textures.js';
import { createPostProcessMaterial } from './shaders.js';
import { createB200Package } from './models/b200Package.js';
import { createHgxGb200 } from './models/hgxGb200.js';
import { createNvl72Datacenter } from './models/nvl72Datacenter.js';
import { createDirector } from './director.js';
import { createGraphicLayer } from './graphicLayer.js';
import { createSoundscape } from './audio.js';

// ------------------------------------------------------------------
// 1. DOM 引用获取
// ------------------------------------------------------------------
const canvas = document.getElementById('stage-3d');
const draftingSvg = document.getElementById('drafting-svg');
const progressBar = document.getElementById('scroll-progress-bar');
const railFill = document.getElementById('rail-fill');
const railButtons = Array.from(document.querySelectorAll('.rail-btn'));
const captionEls = Array.from(document.querySelectorAll('.chapter-caption'));
const tactileDock = document.getElementById('tactile-dock');
const liveAnnouncer = document.getElementById('live-announcer');

const btnExplode = document.getElementById('btn-explode');
const labelExplode = document.getElementById('label-explode');
const btnClip = document.getElementById('btn-clip');
const clipSliderWrap = document.getElementById('clip-slider-wrap');
const sliderClip = document.getElementById('slider-clip');
const btnView = document.getElementById('btn-view');
const labelView = document.getElementById('label-view');
const btnBandwidth = document.getElementById('btn-bandwidth');
const labelBandwidth = document.getElementById('label-bandwidth');
const btnPrecision = document.getElementById('btn-precision');
const labelPrecision = document.getElementById('label-precision');
const btnSeed = document.getElementById('btn-seed');
const labelSeed = document.getElementById('label-seed');
const btnAudio = document.getElementById('btn-audio');

function announce(msg) {
  if (!liveAnnouncer) return;
  liveAnnouncer.textContent = '';
  requestAnimationFrame(() => {
    liveAnnouncer.textContent = msg;
  });
}

// ------------------------------------------------------------------
// 2. WebGL 渲染器、离屏 RT、后处理全屏管线与画廊灯光
// ------------------------------------------------------------------
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
});
renderer.setClearColor(0x07090b, 1);
renderer.toneMapping = THREE.NoToneMapping; // 统一由后处理 ACES 着色器完成色调映射
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07090b);
scene.fog = new THREE.FogExp2(0x07090b, 0.0022);

// 程序化博物馆摄影棚 PMREM 环境反射贴图（令高金属度钛金边框、紫铜冷板与 NVL72 机柜呈现真实金属光泽）
function createStudioEnvironment(webglRenderer) {
  const pmrem = new THREE.PMREMGenerator(webglRenderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x090d11);

  const makePanel = (color, intensity, w, h, pos, rot) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
    );
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    envScene.add(mesh);
  };

  // 顶部柔光铂金天棚
  makePanel(0xe6eff2, 2.2, 18, 12, [0, 10, 0], [Math.PI * 0.5, 0, 0]);
  // 右前暖象牙主软箱（照亮芯片右侧与机柜正立面）
  makePanel(0xf0e8dc, 1.85, 14, 9, [10, 5, 9], [0, -Math.PI * 0.25, 0]);
  // 左后古铜金雕塑轮廓光带
  makePanel(0xd9a25f, 1.55, 12, 7, [-11, 4, -8], [0, Math.PI * 0.3, 0]);
  // 右后翡翠微光边缘带（克制点缀，避免金属泛绿）
  makePanel(0x6ad654, 1.1, 10, 5, [9, 3, -11], [0, -Math.PI * 0.75, 0]);
  // 左前冷蓝天光补光（呼应液冷与深硅质感）
  makePanel(0x5288a8, 1.25, 12, 8, [-10, 4, 10], [0, Math.PI * 0.72, 0]);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

scene.environment = createStudioEnvironment(renderer);

const camera = new THREE.PerspectiveCamera(38, window.innerWidth / Math.max(1, window.innerHeight), 0.12, 1400);

// 离屏主场景渲染目标 + 全屏后处理管线（含第 4 章实时精度版画与微缩放 MXFP4）
let viewportW = window.innerWidth || 1280;
let viewportH = window.innerHeight || 720;
const renderTarget = new THREE.WebGLRenderTarget(viewportW, viewportH, {
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  format: THREE.RGBAFormat,
  depthBuffer: true,
});

const postScene = new THREE.Scene();
const postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const postMat = createPostProcessMaterial();
postMat.uniforms.tDiffuse.value = renderTarget.texture;
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
postScene.add(postQuad);

// 博物馆雕塑级五点布光（平衡铂金主光、暖铜轮廓光、克制翡翠边光与对侧补光）
const ambient = new THREE.HemisphereLight(0x7c93a2, 0x0d1318, 1.05);
scene.add(ambient);

const keyLight = new THREE.DirectionalLight(0xf3f7f5, 1.85);
keyLight.position.set(10, 18, 12);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xc2d5e4, 1.05);
fillLight.position.set(14, 10, 16);
scene.add(fillLight);

const rimEmerald = new THREE.DirectionalLight(0x6bd852, 1.15);
rimEmerald.position.set(-12, 8, -10);
scene.add(rimEmerald);

const rimGold = new THREE.DirectionalLight(0xe2ad6c, 1.55);
rimGold.position.set(14, 7, -14);
scene.add(rimGold);

const lights = { key: keyLight, fill: fillLight, rimEmerald, rimGold };

// 微细悬浮光刻微尘粒子（增强纵深空间感）
function createAmbientDust() {
  const count = 260;
  const positions = new Float32Array(count * 3);
  let seed = 42076;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (nextRand() - 0.5) * 44;
    positions[i * 3 + 1] = (nextRand() - 0.35) * 24;
    positions[i * 3 + 2] = (nextRand() - 0.5) * 44;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xcfe2d4,
    size: 0.06,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  return pts;
}
const ambientDust = createAmbientDust();

// ------------------------------------------------------------------
// 3. 纹理、共享剖切 Uniform 与三套不同尺度三维模型装配
// ------------------------------------------------------------------
const dieMaps = createDieMaps();
const textures = {
  dieFloorplan: dieMaps.floorplanMap,
  interposer: createInterposerMap(),
  substrate: createSubstrateMap(),
  brushedMetal: createBrushedMetalMap(),
};

const clipUniforms = {
  uClipActive: { value: 0.0 },
  uClipX: { value: 12.0 },
  uViewMode: { value: 0.0 },
};

const b200 = createB200Package({ textures, clipUniforms });
const hgxGb200 = createHgxGb200({ textures, clipUniforms });
const nvl72 = createNvl72Datacenter({
  textures,
  clipUniforms,
  centerX: hgxGb200.CENTER_X,
  centerZ: hgxGb200.CENTER_Z,
});

scene.add(b200.root, hgxGb200.root, nvl72.root);

const director = createDirector({
  camera,
  b200,
  hgxGb200,
  nvl72,
  postMat,
  clipUniforms,
  lights,
});

const graphicLayer = createGraphicLayer(draftingSvg);
const soundscape = createSoundscape();

// ------------------------------------------------------------------
// 4. 交互与跨篇章持久化状态
// ------------------------------------------------------------------
const userState = {
  explodeOverride: null,   // null=自动跟随叙事 | 0=聚合 | 1=完全拆解
  clipEnabled: false,
  clipNormalized: 0.54,
  viewMode: 'solid',       // 'solid' | 'blueprint' | 'thermal'
  bandwidthMode: 'auto',   // 'auto' | 'starved' | 'full'
  precisionMode: 'auto',   // 'auto' | 'fp32' | 'fp8' | 'fp4' | 'mxfp4' | 'compare'
  splitX: 0.52,
  splitTouched: false,
  inferenceSeed: 0,
  orbitYaw: 0,
  orbitPitch: 0,
  targetOrbitYaw: 0,
  targetOrbitPitch: 0,
};

function getDefaultUserSnapshot() {
  return {
    explodeOverride: null,
    clipEnabled: false,
    clipNormalized: 0.54,
    viewMode: 'solid',
    bandwidthMode: 'auto',
    precisionMode: 'auto',
    splitX: 0.52,
    splitTouched: false,
    inferenceSeed: 0,
    orbitYaw: 0,
    orbitPitch: 0,
    targetOrbitYaw: 0,
    targetOrbitPitch: 0,
  };
}

let visualProgress = 0;
let currentChapterIdx = -1;
let animTime = 0;
let lastTimestamp = 0;
let rafId = 0;

// 章节跳转平滑滑行（任意新输入均可立即打断并从当前状态转向新目标）
let navGlide = null;

// 视频导出确定性状态
const exportState = {
  active: false,
  fps: 60,
  frames: EXPORT_DURATION_SEC * 60,
  savedUser: null,
};

// 指针光线投射（用于光标光学探照与第四章分屏分割线拖拽）
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2(0, 0);
const siliconPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.48);
const cursorWorld = new THREE.Vector3(0, 0.48, 0);
let cursorActive = 0;
let targetCursorActive = 0;

let isDraggingOrbit = false;
let isDraggingSplit = false;
let dragStartX = 0;
let dragStartY = 0;
let dragBaseYaw = 0;
let dragBasePitch = 0;

function getMaxScroll() {
  return Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
}

function getRawScrollProgress() {
  return clamp(window.scrollY / getMaxScroll(), 0, 1);
}

function cancelNavGlide() {
  navGlide = null;
}

function glideToChapter(chapterIndex) {
  const ch = CHAPTERS[clamp(chapterIndex, 0, CHAPTERS.length - 1)];
  if (!ch) return;
  const startY = window.scrollY;
  const endY = Math.round(ch.anchor * getMaxScroll());
  const distRatio = Math.abs(endY - startY) / Math.max(1, getMaxScroll());
  navGlide = {
    startY,
    endY,
    startTime: performance.now(),
    duration: clamp(580 + distRatio * 1150, 560, 1550),
  };
  soundscape.triggerPulse(330 + chapterIndex * 38, 0.22);
  announce(`前往第 ${chapterIndex + 1} 章：${ch.title || '归返原初'}`);
}

// ------------------------------------------------------------------
// 5. 同步 UI 按钮状态与章节排版显现
// ------------------------------------------------------------------
const VIEW_LABELS = { solid: '实体', blueprint: '蓝图', thermal: '热场' };
const BW_LABELS = { auto: '潮汐 · 自动', starved: '潮汐 · 空等', full: '潮汐 · 满载' };
const PREC_LABELS = {
  auto: '精度 · 自动',
  fp32: '精度 · 原像',
  fp8: '精度 · 粗阶',
  fp4: '精度 · 版画',
  mxfp4: '精度 · 微缩放',
  compare: '精度 · 对照',
};

function syncControlUI(chapterIndex) {
  // 拆解按钮
  if (userState.explodeOverride === null) {
    btnExplode.setAttribute('aria-pressed', 'false');
    labelExplode.textContent = '拆解';
  } else if (userState.explodeOverride > 0.5) {
    btnExplode.setAttribute('aria-pressed', 'true');
    labelExplode.textContent = '聚合';
  } else {
    btnExplode.setAttribute('aria-pressed', 'true');
    labelExplode.textContent = '复原自动';
  }

  // 剖切面按钮与微滑杆
  btnClip.setAttribute('aria-pressed', String(userState.clipEnabled));
  clipSliderWrap.hidden = !userState.clipEnabled;
  sliderClip.value = String(Math.round(userState.clipNormalized * 100));

  // 显影模式
  labelView.textContent = VIEW_LABELS[userState.viewMode] || '实体';
  btnView.classList.toggle('is-active', userState.viewMode !== 'solid');

  // 数据供给闸门
  labelBandwidth.textContent = BW_LABELS[userState.bandwidthMode] || '潮汐 · 自动';
  btnBandwidth.classList.toggle('is-active', userState.bandwidthMode !== 'auto');
  btnBandwidth.classList.toggle('is-highlighted', chapterIndex === 2);

  // 精度模式
  labelPrecision.textContent = PREC_LABELS[userState.precisionMode] || '精度 · 自动';
  btnPrecision.classList.toggle('is-active', userState.precisionMode !== 'auto');
  btnPrecision.classList.toggle('is-highlighted', chapterIndex === 3);

  // 推理词种
  const seed = INFERENCE_SEEDS[userState.inferenceSeed % INFERENCE_SEEDS.length];
  labelSeed.textContent = `词种 · ${seed.label}`;
  btnSeed.classList.toggle('is-highlighted', chapterIndex === 4);

  // 声场状态
  btnAudio.setAttribute('aria-pressed', String(soundscape.isEnabled()));
}

function updateEditorialAndNav(p) {
  const { index } = getChapterForProgress(p);

  if (index !== currentChapterIdx) {
    currentChapterIdx = index;
    railButtons.forEach((btn, i) => {
      if (i === index) {
        btn.setAttribute('aria-current', 'location');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
    syncControlUI(index);
  }

  // 右侧垂直进度细线与顶部滚动进度丝同步
  railFill.style.transform = `scaleY(${clamp(p, 0, 1).toFixed(4)})`;
  if (exportState.active || !CSS.supports('animation-timeline', 'scroll()')) {
    progressBar.style.transform = `scaleX(${clamp(p, 0, 1).toFixed(4)})`;
  }

  // 逐章诗性文案显现与离场（完全由 p 决定：停滚即停、倒滚即退、绝不重叠、结尾回归纯粹画面）
  captionEls.forEach((sec) => {
    const idx = Number(sec.dataset.chapter);
    const ch = CHAPTERS[idx];
    if (!ch) return;

    let alpha = 0;
    let shiftY = 0;
    if (idx === 0) {
      // 首屏开场即完整可读，随滚动渐退，为拆解与夜城让出画幅
      const fadeOut = smoothstep(0.032, 0.085, p);
      alpha = 1.0 - fadeOut;
      shiftY = -fadeOut * 22;
    } else {
      const span = ch.end - ch.start;
      const enterA = ch.start + span * 0.04;
      const enterB = ch.start + span * 0.22;
      const exitA = ch.end - span * 0.22;
      const exitB = ch.end - span * 0.03;
      const fadeIn = smoothstep(enterA, enterB, p);
      const fadeOut = smoothstep(exitA, exitB, p);
      alpha = fadeIn * (1.0 - fadeOut);
      shiftY = (1.0 - fadeIn) * 20 - fadeOut * 16;
    }

    sec.style.opacity = alpha.toFixed(3);
    sec.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
    sec.style.visibility = alpha > 0.005 ? 'visible' : 'hidden';
  });

  // 结尾段（第 8 章）令底部控件栏温和淡入沉静，突出首尾呼应的纯净芯片画幅
  const endQuiet = smoothstep(0.925, 0.975, p);
  tactileDock.style.opacity = String(lerp(1.0, 0.24, endQuiet).toFixed(3));
}

// ------------------------------------------------------------------
// 6. 尺寸自适应（最高支持 3840 × 2160 4K 渲染导出）
// ------------------------------------------------------------------
function resizeIfNeeded(force = false) {
  const w = Math.max(320, window.innerWidth || 1280);
  const h = Math.max(240, window.innerHeight || 720);
  const dpr = w >= 2560 ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  const rw = Math.round(w * dpr);
  const rh = Math.round(h * dpr);

  if (!force && w === viewportW && h === viewportH && renderTarget.width === rw && renderTarget.height === rh) {
    return;
  }
  viewportW = w;
  viewportH = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  renderTarget.setSize(rw, rh);
  postMat.uniforms.uResolution.value.set(rw, rh);
  graphicLayer.setSize(w, h);
}

// ------------------------------------------------------------------
// 7. 确定性单帧渲染核心（正常交互与 videoExport 共用同一条渲染管线）
// ------------------------------------------------------------------
function renderFrame(p, t) {
  resizeIfNeeded(false);

  // 悬浮微尘缓动与尺度随动
  ambientDust.rotation.y = t * 0.025;
  const macroFog = smoothstep(0.72, 0.9, p) * (1.0 - smoothstep(0.94, 0.99, p));
  scene.fog.density = lerp(0.0042, 0.0019, macroFog);

  const report = director.update({
    progress: p,
    time: t,
    user: userState,
    cursorWorld,
    cursorActive,
  });

  // Pass 1：主三维场景渲染至离屏纹理
  renderer.setRenderTarget(renderTarget);
  renderer.clear();
  renderer.render(scene, camera);

  // Pass 2：统一后处理（选择性亮部辉光 + 第 4 章实时精度降阶与块级微缩放 MXFP4 + 色调映射）
  renderer.setRenderTarget(null);
  renderer.render(postScene, postCamera);

  // 3D-2D 严格共投 SVG 测绘与动态推理字形层
  graphicLayer.update({
    width: viewportW,
    height: viewportH,
    camera,
    progress: p,
    time: t,
    report,
    user: userState,
    anchors: {
      b200: b200.getAnchors(),
      hgxGb200: hgxGb200.getAnchors(),
      nvl72: nvl72.getAnchors(),
    },
  });

  updateEditorialAndNav(p);

  if (!exportState.active) {
    soundscape.update({
      scaleLevel: report.scaleLevel,
      saturation: report.saturation,
      quantAmount: report.quantAmount,
    });
  }

  return report;
}

// ------------------------------------------------------------------
// 8. 交互事件绑定（鼠标拖拽环视、分屏滑移、快捷键、无障碍按钮）
// ------------------------------------------------------------------
function toggleExplode() {
  cancelNavGlide();
  if (userState.explodeOverride === null) {
    userState.explodeOverride = 1.0;
    announce('芯片封装五层已垂直拆解');
  } else if (userState.explodeOverride > 0.5) {
    userState.explodeOverride = 0.0;
    announce('芯片封装已聚合闭合');
  } else {
    userState.explodeOverride = null;
    announce('封装拆解恢复随滚动自动编排');
  }
  soundscape.triggerPulse(440, 0.2);
  syncControlUI(currentChapterIdx);
}

function toggleClip() {
  cancelNavGlide();
  userState.clipEnabled = !userState.clipEnabled;
  soundscape.triggerPulse(userState.clipEnabled ? 520 : 340, 0.18);
  announce(userState.clipEnabled ? '已开启三维建筑剖切面' : '已关闭三维建筑剖切面');
  syncControlUI(currentChapterIdx);
}

function cycleViewMode() {
  const order = ['solid', 'blueprint', 'thermal'];
  const next = order[(order.indexOf(userState.viewMode) + 1) % order.length];
  userState.viewMode = next;
  soundscape.triggerPulse(next === 'thermal' ? 290 : next === 'blueprint' ? 620 : 410, 0.2);
  announce(`显影模式已切换为：${VIEW_LABELS[next]}`);
  syncControlUI(currentChapterIdx);
}

function cycleBandwidth() {
  const order = ['auto', 'starved', 'full'];
  const next = order[(order.indexOf(userState.bandwidthMode) + 1) % order.length];
  userState.bandwidthMode = next;
  soundscape.triggerPulse(next === 'full' ? 587 : next === 'starved' ? 220 : 392, 0.2);
  announce(`数据供给已切换为：${BW_LABELS[next]}`);
  syncControlUI(currentChapterIdx);
}

function cyclePrecision() {
  const order = ['auto', 'fp32', 'fp8', 'fp4', 'mxfp4', 'compare'];
  const next = order[(order.indexOf(userState.precisionMode) + 1) % order.length];
  userState.precisionMode = next;
  if (next === 'compare') userState.splitTouched = true;
  soundscape.triggerPulse(460, 0.18);
  announce(`精度模式已切换为：${PREC_LABELS[next]}`);
  syncControlUI(currentChapterIdx);
}

function cycleInferenceSeed() {
  userState.inferenceSeed = (userState.inferenceSeed + 1) % INFERENCE_SEEDS.length;
  const seed = INFERENCE_SEEDS[userState.inferenceSeed];
  soundscape.triggerPulse(554 + userState.inferenceSeed * 70, 0.26);
  announce(`推理词种已切换为「${seed.input}」`);
  syncControlUI(currentChapterIdx);
}

btnExplode.addEventListener('click', toggleExplode);
btnClip.addEventListener('click', toggleClip);
sliderClip.addEventListener('input', () => {
  userState.clipEnabled = true;
  userState.clipNormalized = clamp(Number(sliderClip.value) / 100, 0, 1);
  syncControlUI(currentChapterIdx);
});
btnView.addEventListener('click', cycleViewMode);
btnBandwidth.addEventListener('click', cycleBandwidth);
btnPrecision.addEventListener('click', cyclePrecision);
btnSeed.addEventListener('click', cycleInferenceSeed);
btnAudio.addEventListener('click', () => {
  const on = soundscape.toggle();
  announce(on ? '硅声共鸣声场已开启' : '声场已静音');
  syncControlUI(currentChapterIdx);
});

railButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetIdx = Number(btn.dataset.targetChapter);
    glideToChapter(targetIdx);
  });
});

// 画布指针交互：惯性环视 + 光标光学照亮 + 第 4 章分屏分割线拖拽
function isNearSplitLine(clientX) {
  if (director.frameReport.splitEnabled < 0.5) return false;
  const u = clientX / Math.max(1, viewportW);
  return Math.abs(u - userState.splitX) < 0.035;
}

canvas.addEventListener('pointerdown', (e) => {
  if (exportState.active) return;
  cancelNavGlide();
  if (isNearSplitLine(e.clientX)) {
    isDraggingSplit = true;
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  isDraggingOrbit = true;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  dragBaseYaw = userState.targetOrbitYaw;
  dragBasePitch = userState.targetOrbitPitch;
  canvas.classList.add('is-dragging');
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (exportState.active) return;
  const rect = canvas.getBoundingClientRect();
  const u = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
  const v = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);

  pointerNdc.set(u * 2 - 1, -(v * 2 - 1));
  raycaster.setFromCamera(pointerNdc, camera);
  raycaster.ray.intersectPlane(siliconPlane, cursorWorld);
  targetCursorActive = 1.0;

  if (isDraggingSplit) {
    userState.splitX = clamp(u, 0.12, 0.88);
    userState.splitTouched = true;
    return;
  }

  if (isDraggingOrbit) {
    const dx = (e.clientX - dragStartX) / Math.max(1, rect.width);
    const dy = (e.clientY - dragStartY) / Math.max(1, rect.height);
    userState.targetOrbitYaw = clamp(dragBaseYaw - dx * 2.6, -1.55, 1.55);
    userState.targetOrbitPitch = clamp(dragBasePitch - dy * 1.15, -0.58, 0.58);
    return;
  }

  canvas.classList.toggle('is-split-cursor', isNearSplitLine(e.clientX));
});

const endDrag = () => {
  isDraggingOrbit = false;
  isDraggingSplit = false;
  canvas.classList.remove('is-dragging');
};
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);
canvas.addEventListener('pointerleave', () => {
  targetCursorActive = 0;
});
canvas.addEventListener('dblclick', () => {
  if (exportState.active) return;
  userState.targetOrbitYaw = 0;
  userState.targetOrbitPitch = 0;
  announce('镜头视角已复位');
});

// 任意滚动输入立刻打断正在进行的章节滑行动画
window.addEventListener('wheel', cancelNavGlide, { passive: true });
window.addEventListener('touchstart', cancelNavGlide, { passive: true });

// 完整键盘快捷键支持
window.addEventListener('keydown', (e) => {
  if (exportState.active) return;
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;

  const key = e.key.toLowerCase();
  if (key >= '1' && key <= '8') {
    e.preventDefault();
    glideToChapter(Number(key) - 1);
  } else if (key === 'e') {
    toggleExplode();
  } else if (key === 'x') {
    toggleClip();
  } else if (key === '[') {
    userState.clipEnabled = true;
    userState.clipNormalized = clamp(userState.clipNormalized - 0.05, 0, 1);
    syncControlUI(currentChapterIdx);
  } else if (key === ']') {
    userState.clipEnabled = true;
    userState.clipNormalized = clamp(userState.clipNormalized + 0.05, 0, 1);
    syncControlUI(currentChapterIdx);
  } else if (key === 'v') {
    cycleViewMode();
  } else if (key === 'f') {
    cycleBandwidth();
  } else if (key === 'p') {
    cyclePrecision();
  } else if (key === 't') {
    cycleInferenceSeed();
  } else if (key === 'm') {
    const on = soundscape.toggle();
    announce(on ? '硅声共鸣声场已开启' : '声场已静音');
    syncControlUI(currentChapterIdx);
  } else if (key === 'r') {
    userState.targetOrbitYaw = 0;
    userState.targetOrbitPitch = 0;
    announce('镜头视角已复位');
  } else if (key === 'arrowleft' && director.frameReport.splitEnabled > 0.5) {
    userState.splitX = clamp(userState.splitX - 0.04, 0.12, 0.88);
    userState.splitTouched = true;
  } else if (key === 'arrowright' && director.frameReport.splitEnabled > 0.5) {
    userState.splitX = clamp(userState.splitX + 0.04, 0.12, 0.88);
    userState.splitTouched = true;
  }
});

window.addEventListener('resize', () => {
  if (!exportState.active) {
    resizeIfNeeded(true);
  }
});

// ------------------------------------------------------------------
// 9. 正常交互动画主循环
// ------------------------------------------------------------------
function tick(now) {
  if (exportState.active) return;
  rafId = requestAnimationFrame(tick);

  const dt = lastTimestamp ? Math.min(0.05, (now - lastTimestamp) / 1000) : 0.016;
  lastTimestamp = now;
  animTime += dt;

  // 若正在执行章节跳转滑行，按三次缓动平滑推进原生 scrollY
  if (navGlide) {
    const u = clamp((now - navGlide.startTime) / navGlide.duration, 0, 1);
    const eased = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const nextY = Math.round(lerp(navGlide.startY, navGlide.endY, eased));
    window.scrollTo({ top: nextY, behavior: 'instant' });
    if (u >= 1) navGlide = null;
  }

  // 弹簧阻尼跟随原生滚动位置：停止滚动迅速定格，回滚严格沿原路返回
  const targetP = getRawScrollProgress();
  const damp = 1.0 - Math.exp(-dt * 14.0);
  visualProgress = Math.abs(targetP - visualProgress) < 0.00015
    ? targetP
    : lerp(visualProgress, targetP, damp);

  // 弹簧惯性环视与光标柔和衰减
  const orbitDamp = 1.0 - Math.exp(-dt * 10.0);
  userState.orbitYaw = lerp(userState.orbitYaw, userState.targetOrbitYaw, orbitDamp);
  userState.orbitPitch = lerp(userState.orbitPitch, userState.targetOrbitPitch, orbitDamp);
  cursorActive = lerp(cursorActive, targetCursorActive, 1.0 - Math.exp(-dt * 8.0));

  renderFrame(visualProgress, animTime);
}

// ------------------------------------------------------------------
// 10. 题面第 5 节：确定性逐帧视频导出接口 window.videoExport
// ------------------------------------------------------------------
window.videoExport = {
  runs: ['page'],

  async begin(run = 'page', options = {}) {
    if (run !== 'page') {
      throw new Error(`Unsupported videoExport run: ${run}`);
    }
    const fps = Number(options.fps) > 0 ? Number(options.fps) : 60;

    cancelNavGlide();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }

    exportState.savedUser = { ...userState };
    Object.assign(userState, getDefaultUserSnapshot());
    cursorActive = 0;
    targetCursorActive = 0;

    exportState.active = true;
    exportState.fps = fps;
    exportState.frames = Math.round(EXPORT_DURATION_SEC * fps);
    document.body.classList.add('export-mode');

    window.scrollTo({ top: 0, behavior: 'instant' });
    visualProgress = 0;
    syncControlUI(0);
    resizeIfNeeded(true);

    await this.frame(0);
    return { frames: exportState.frames };
  },

  async frame(i) {
    if (!exportState.active) {
      throw new Error('videoExport.begin() must be called before frame()');
    }
    const idx = clamp(Math.floor(i), 0, Math.max(0, exportState.frames - 1));
    const t = idx / exportState.fps;
    const u = exportState.frames > 1 ? idx / (exportState.frames - 1) : 0;
    const p = mapExportTimeToProgress(u);

    visualProgress = p;
    const targetScrollY = Math.round(p * getMaxScroll());
    window.scrollTo({ top: targetScrollY, behavior: 'instant' });

    renderFrame(p, t);

    // 刷新 WebGL 指令流并等待一次浏览器合成刷新，保证帧像素与 DOM/SVG 完全落屏
    const gl = renderer.getContext();
    if (gl && typeof gl.flush === 'function') {
      gl.flush();
    }
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  },

  end() {
    if (!exportState.active) return;
    exportState.active = false;
    document.body.classList.remove('export-mode');
    if (exportState.savedUser) {
      Object.assign(userState, exportState.savedUser);
      exportState.savedUser = null;
    }
    syncControlUI(currentChapterIdx);
    lastTimestamp = 0;
    rafId = requestAnimationFrame(tick);
  },
};

// ------------------------------------------------------------------
// 11. 首次启动渲染
// ------------------------------------------------------------------
resizeIfNeeded(true);
visualProgress = getRawScrollProgress();
renderFrame(visualProgress, 0);
syncControlUI(getChapterForProgress(visualProgress).index);
rafId = requestAnimationFrame(tick);
