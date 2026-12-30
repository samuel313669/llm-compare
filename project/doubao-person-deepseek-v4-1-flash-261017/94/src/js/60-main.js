/* ==================== 60-main.js · 渲染器 / 场景光影 / 模式管理 / 相机跟拍 / 测试接口 ==================== */
const canvasEl = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas: canvasEl,
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x05080e, 1);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x08111c, 0.0105);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.08, 500);
camera.position.set(7.8, 5.4, 9.0);

/* ---------- 渐变天空穹顶（着色器程序化，无外部贴图） ---------- */
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: {
    topColor: { value: new THREE.Color(0x040810) },
    midColor: { value: new THREE.Color(0x0c1d31) },
    horizonColor: { value: new THREE.Color(0x1f3f5c) },
    sunColor: { value: new THREE.Color(0xff9a3c) },
    sunDir: { value: new THREE.Vector3(0.5, 0.46, 0.42).normalize() },
  },
  vertexShader: `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec3 vDir;
    uniform vec3 topColor;
    uniform vec3 midColor;
    uniform vec3 horizonColor;
    uniform vec3 sunColor;
    uniform vec3 sunDir;
    void main() {
      vec3 d = normalize(vDir);
      float h = clamp(d.y, -0.25, 1.0);
      vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.24, h));
      col = mix(col, topColor, smoothstep(0.2, 0.78, h));
      float sunAmount = pow(max(dot(d, sunDir), 0.0), 10.0);
      col += sunColor * sunAmount * 0.32;
      float horizonBand = exp(-abs(d.y - 0.015) * 26.0);
      col += vec3(0.12, 0.25, 0.36) * horizonBand * 0.35;
      col = mix(col, vec3(0.016, 0.028, 0.045), smoothstep(0.0, -0.25, d.y));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 18), skyMat);
sky.frustumCulled = false;
sky.renderOrder = -10;
scene.add(sky);

/* ---------- 日光 / 天空光 / 冷色轮廓补光 ---------- */
const hemi = new THREE.HemisphereLight(0x9dc4ff, 0x241a12, 0.55);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffe6c4, 2.35);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -11.5;
sun.shadow.camera.right = 11.5;
sun.shadow.camera.top = 11.5;
sun.shadow.camera.bottom = -11.5;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 80;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun);
scene.add(sun.target);

const rim = new THREE.DirectionalLight(0x4fb6ff, 0.55);
rim.position.set(-10, 7, -9);
scene.add(rim);

/* ---------- OrbitControls ---------- */
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.085;
controls.minDistance = 2.2;
controls.maxDistance = 40;
controls.maxPolarAngle = Math.PI * 0.492;
controls.rotateSpeed = 0.82;
controls.panSpeed = 0.75;
controls.zoomSpeed = 0.85;
controls.target.set(0, 1.05, 0.35);

/* ---------- 模式注册 ---------- */
const MODES = [
  ModeSpider,
  typeof ModeArm !== 'undefined' ? ModeArm : null,
  typeof ModeRagdoll !== 'undefined' ? ModeRagdoll : null,
];

const state = {
  mode: 0,
  debug: false,
  follow: true,
  panelCollapsed: false,
  fps: 0,
  ready: false,
  initialized: false,
};
let activeMode = null;

/* ---------- 相机过渡（模式切换 / 重置视角） ---------- */
const camTween = {
  active: false,
  t: 0,
  dur: 0.95,
  fromPos: new THREE.Vector3(),
  fromTarget: new THREE.Vector3(),
  toPos: new THREE.Vector3(),
  toTarget: new THREE.Vector3(),
};
function startCamTween(home) {
  camTween.fromPos.copy(camera.position);
  camTween.fromTarget.copy(controls.target);
  camTween.toPos.set(home.position[0], home.position[1], home.position[2]);
  camTween.toTarget.set(home.target[0], home.target[1], home.target[2]);
  camTween.t = 0;
  camTween.active = true;
}
function updateCamTween(dt) {
  if (!camTween.active) return;
  camTween.t = Math.min(1, camTween.t + dt / camTween.dur);
  const s = smoothstep01(camTween.t);
  camera.position.lerpVectors(camTween.fromPos, camTween.toPos, s);
  controls.target.lerpVectors(camTween.fromTarget, camTween.toTarget, s);
  if (camTween.t >= 1) camTween.active = false;
}

/* ---------- 平滑跟拍：把焦点位移同步加到相机与目标点，保留用户环绕角度 ---------- */
const _focus = new THREE.Vector3();
const _delta = new THREE.Vector3();
function updateFollow(dt) {
  if (!state.follow || camTween.active || !activeMode || !activeMode.getFocus) return;
  activeMode.getFocus(_focus);
  const k = dampFactor(4.6, dt);
  _delta.copy(_focus).sub(controls.target).multiplyScalar(k);
  controls.target.add(_delta);
  camera.position.add(_delta);
}

function updateSun() {
  if (activeMode && activeMode.getFocus) activeMode.getFocus(_focus);
  else _focus.set(0, 1, 0);
  sun.target.position.set(_focus.x, 0.2, _focus.z);
  sun.position.set(_focus.x + 11.5, _focus.y + 17.5, _focus.z + 9.0);
  sun.target.updateMatrixWorld();
}

/* ---------- 模式切换 ---------- */
function activateMode(index, instant = false) {
  const mode = MODES[index];
  if (!mode) return false;
  if (activeMode === mode && state.initialized) return true;
  if (activeMode) {
    activeMode.root.visible = false;
    if (activeMode.setDebug) activeMode.setDebug(false);
    if (activeMode.onExit) activeMode.onExit();
  }
  activeMode = mode;
  activeMode.root.visible = true;
  if (activeMode.onEnter) activeMode.onEnter();
  if (activeMode.setDebug) activeMode.setDebug(state.debug);
  state.mode = index;
  UI.applyMode(index);
  Input.clear();
  controls.enabled = true;
  const home = activeMode.camera;
  if (instant || !state.initialized) {
    camTween.active = false;
    camera.position.set(home.position[0], home.position[1], home.position[2]);
    controls.target.set(home.target[0], home.target[1], home.target[2]);
  } else {
    startCamTween(home);
  }
  updateSun();
  controls.update();
  refreshHUD();
  return true;
}

function switchMode(index) {
  if (index === state.mode && state.initialized) return;
  activateMode(index, false);
}

function setDebug(v) {
  state.debug = !!v;
  UI.setDebugChecked(state.debug);
  if (activeMode && activeMode.setDebug) activeMode.setDebug(state.debug);
}

function setFollow(v) {
  state.follow = !!v;
  UI.setFollowUI(state.follow);
}

function resetView() {
  if (!activeMode) return;
  startCamTween(activeMode.camera);
  controls.enabled = true;
}

/* ---------- 初始化 ---------- */
Input.init();
MODES.forEach((mode) => {
  if (!mode) return;
  mode.init(scene);
  mode.root.visible = false;
  scene.add(mode.root);
});
UI.init({
  switchMode,
  setDebug,
  setFollow,
  resetView,
  onPanelToggle: (collapsed) => {
    state.panelCollapsed = collapsed;
  },
});
activateMode(0, true);
state.initialized = true;
UI.setFollowUI(state.follow);
UI.setDebugChecked(state.debug);
UI.setAutoCruiseUI(ModeSpider.getState().autoCruise);

/* ---------- HUD 刷新 ---------- */
function refreshHUD() {
  if (!activeMode) return;
  const stats = activeMode.getStats ? activeMode.getStats() : null;
  UI.updateStats(stats, state.fps, state.mode);
  if (stats && state.mode === 0) UI.setAutoCruiseUI(!!stats.autoCruise);
}

/* ---------- 渲染主循环 ---------- */
let lastT = performance.now();
let fpsAcc = 0;
let fpsFrames = 0;
let hudAcc = 0;

function stepFrame(dt) {
  updateCamTween(dt);
  if (activeMode) activeMode.update(dt);
  updateFollow(dt);
  updateSun();
  controls.update();
}

function tick(now) {
  requestAnimationFrame(tick);
  const rawDt = Math.max(0.0001, (now - lastT) / 1000);
  lastT = now;
  const dt = Math.min(0.05, rawDt);
  stepFrame(dt);
  renderer.render(scene, camera);
  fpsAcc += rawDt;
  fpsFrames += 1;
  if (fpsAcc >= 0.4) {
    state.fps = fpsFrames / fpsAcc;
    fpsAcc = 0;
    fpsFrames = 0;
  }
  hudAcc += rawDt;
  if (hudAcc >= 0.14) {
    hudAcc = 0;
    refreshHUD();
  }
}
requestAnimationFrame(tick);

/* ---------- 指针交互转发（模式二拖拽目标球 / 模式三点击冲击身体部位） ---------- */
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!activeMode || !activeMode.onPointerDown) return;
  if (activeMode.onPointerDown(e, camera)) controls.enabled = false;
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!activeMode || !activeMode.onPointerMove) return;
  activeMode.onPointerMove(e, camera);
});
const endPointerInteraction = (e) => {
  if (!activeMode || !activeMode.onPointerUp) return;
  if (activeMode.onPointerUp(e, camera)) controls.enabled = true;
};
window.addEventListener('pointerup', endPointerInteraction);
window.addEventListener('pointercancel', endPointerInteraction);

/* ---------- 键盘快捷键（模式 / 跟拍 / 重置视角） ---------- */
window.addEventListener('keydown', (e) => {
  const t = e.target;
  const tag = t && t.tagName ? t.tagName : '';
  const type = t && t.type ? String(t.type).toLowerCase() : '';
  // 仅文本输入类控件吞掉快捷键；滑块 / 复选框 / 按钮聚焦时快捷键照常生效
  if ((tag === 'INPUT' && /^(text|number|search|email|password|tel|url)$/.test(type)) || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.repeat) return;
  if (e.code === 'Digit1') switchMode(0);
  else if (e.code === 'Digit2') switchMode(1);
  else if (e.code === 'Digit3') switchMode(2);
  else if (e.code === 'KeyF') setFollow(!state.follow);
  else if (e.code === 'KeyR') resetView();
});

/* ---------- 视口自适应 ---------- */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight, false);
});

/* ---------- 画布采样（供自动化测试校验画面非空） ---------- */
function sampleCanvasStats() {
  renderer.render(scene, camera);
  const src = renderer.domElement;
  const w = 96;
  const h = Math.max(1, Math.round((96 * src.height) / src.width));
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const ctx2 = tmp.getContext('2d', { willReadFrequently: true });
  ctx2.drawImage(src, 0, 0, w, h);
  const data = ctx2.getImageData(0, 0, w, h).data;
  let sum = 0;
  let bright = 0;
  let maxL = 0;
  const n = w * h;
  const colors = new Set();
  for (let i = 0; i < data.length; i += 4) {
    const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    sum += l;
    if (l > 22) bright += 1;
    if (l > maxL) maxL = l;
    if ((i / 4) % 7 === 0) colors.add(((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4));
  }
  return {
    width: src.width,
    height: src.height,
    meanLum: +(sum / n).toFixed(2),
    brightRatio: +(bright / n).toFixed(3),
    maxLum: +maxL.toFixed(1),
    distinctColors: colors.size,
  };
}

/* ---------- 对外测试 / 调试 API ---------- */
function getModeState(name) {
  if (name === 'ModeArm') return typeof ModeArm !== 'undefined' ? ModeArm.getState() : null;
  if (name === 'ModeRagdoll') return typeof ModeRagdoll !== 'undefined' ? ModeRagdoll.getState() : null;
  return null;
}

window.__LAB__ = {
  ready: false,
  getState() {
    return {
      mode: state.mode,
      debug: state.debug,
      follow: state.follow,
      panelCollapsed: state.panelCollapsed,
      fps: +state.fps.toFixed(2),
      threeRevision: THREE.REVISION,
      ready: state.ready,
      canvas: [renderer.domElement.width, renderer.domElement.height],
    };
  },
  stepOnce(dt = 1 / 60) {
    updateCamTween(dt);
    if (activeMode) activeMode.update(dt);
    updateFollow(dt);
    updateSun();
  },
  // 纯逻辑步进（不触发 WebGL 渲染，供长时间自动巡航 / 物理回归测试快速推进）
  advanceLogic(seconds) {
    const n = Math.max(1, Math.round(seconds * 60));
    for (let i = 0; i < n; i++) {
      updateCamTween(1 / 60);
      if (activeMode) activeMode.update(1 / 60);
      updateFollow(1 / 60);
      updateSun();
    }
    return n / 60;
  },
  advance(seconds) {
    this.advanceLogic(seconds);
    renderer.render(scene, camera);
    refreshHUD();
    return Math.max(1, Math.round(seconds * 60)) / 60;
  },
  render() {
    updateSun();
    refreshHUD();
    renderer.render(scene, camera);
  },
  setMode(i, instant = true) {
    return activateMode(i, instant !== false);
  },
  switchMode(i) {
    switchMode(i);
  },
  setDebug,
  setFollow,
  resetView,
  setAutoCruise(v) {
    ModeSpider.setAutoCruise(v, false);
  },
  getMode1() {
    return ModeSpider.getState();
  },
  getMode2() {
    return getModeState('ModeArm');
  },
  setArmTarget(x, y, z) {
    if (typeof ModeArm === 'undefined') return false;
    ModeArm.setTarget(x, y, z);
    return true;
  },
  getMode3() {
    return getModeState('ModeRagdoll');
  },
  canvasStats: sampleCanvasStats,
  key(code, down) {
    if (down) Input.keys.add(code);
    else Input.keys.delete(code);
  },
  clearKeys() {
    Input.clear();
  },
  cameraInfo() {
    return {
      pos: camera.position.toArray(),
      target: controls.target.toArray(),
      follow: state.follow,
      tweening: camTween.active,
    };
  },
  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return [(v.x * 0.5 + 0.5) * window.innerWidth, (-v.y * 0.5 + 0.5) * window.innerHeight, v.z];
  },
  terrainProbe(x, z) {
    const n = terrainNormal(x, z, new THREE.Vector3());
    const m = Terrain.mesh;
    let sample = null;
    if (m) {
      m.updateMatrixWorld(true);
      const N = Terrain.segments;
      const k = (N / 2) * (N + 1) + N / 2;
      const pos = m.geometry.attributes.position;
      sample = { vx: pos.getX(k), vy: pos.getY(k), vz: pos.getZ(k), mw: m.matrixWorld.elements.slice(12, 15), sw: m.matrixWorld.getMaxScaleOnAxis() };
    }
    return { analytic: terrainHeight(x, z), raycast: Terrain.raycastGround(x, z), normal: n.toArray(), sample };
  },
  setCamera(pos, target) {
    camTween.active = false;
    camera.position.set(pos[0], pos[1], pos[2]);
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
  },
  rootProbe() {
    ModeSpider.root.updateMatrixWorld(true);
    const tip = ModeSpider.root.getObjectByName('footTip_LF');
    const wp = new THREE.Vector3();
    if (tip) tip.getWorldPosition(wp);
    return {
      rootPos: ModeSpider.root.position.toArray(),
      rootScale: ModeSpider.root.scale.toArray(),
      rootQuat: ModeSpider.root.quaternion.toArray(),
      footTipLF: wp.toArray(),
      worldScaleLF: tip ? tip.getWorldScale(new THREE.Vector3()).toArray() : null,
    };
  },
};

/* ---------- 首帧渲染并进入就绪状态 ---------- */
window.__DBG = { scene, camera, controls, renderer, MODES };
refreshHUD();
renderer.render(scene, camera);
document.getElementById('boot').classList.add('hidden');
state.ready = true;
window.__LAB__.ready = true;