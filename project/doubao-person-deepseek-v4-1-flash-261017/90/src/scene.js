import * as THREE from 'three';

/* =====================================================================
 * Scene, renderer, cameras, studio lighting, calibration grid,
 * corner orientation gizmo, selection frames & TransformControls.
 * ===================================================================== */

const SCENE = {
  renderer: null,
  scene: null,
  host: null,
  perspCam: null,
  orthoCam: null,
  camera: null,
  controls: null,
  gizmo: null,
  orthoHalfHeight: 150,
  grid: null,
  sun: null,
  shadowPlane: null,
  selFrames: { A: null, B: null },
  gizmoRenderer: null,
  gizmoScene: null,
  gizmoCam: null,
  gizmoRoot: null,
  gizmoPickables: [],
  raycaster: new THREE.Raycaster(),
  isGizmoDragging: false,
  width: 1,
  height: 1,
  pointerDown: null,
  _tmpSize: new THREE.Vector3(),
  _tmpCenter: new THREE.Vector3(),
  _worldBox: new THREE.Box3(),
  _tmpBox: new THREE.Box3(),
};

const VIEW_DEFS = {
  persp: { label: '透视视角', axisLabel: '透视 · PERSPECTIVE' },
  top: { label: '顶视 Top', axisLabel: '顶视 · TOP' },
  front: { label: '前视 Front', axisLabel: '前视 · FRONT' },
  right: { label: '右视 Right', axisLabel: '右视 · RIGHT' },
};

/* ---------------------------------------------------------------------
 * Text sprite helper (canvas texture → THREE.Sprite)
 * --------------------------------------------------------------------- */
function makeTextSprite(text, { color = '#cfe0f7', height = 10, opacity = 0.85, weight = 600 } = {}) {
  const fontPx = 44;
  const font = `${weight} ${fontPx}px "Bahnschrift","DIN Alternate","Segoe UI",sans-serif`;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const textW = Math.ceil(probe.measureText(text).width);
  const pad = 14;
  const cvs = document.createElement('canvas');
  cvs.width = Math.max(16, Math.ceil((textW + pad * 2) / 4) * 4);
  cvs.height = 64;
  const ctx = cvs.getContext('2d');
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, cvs.width / 2, 34);
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false, toneMapped: false });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(height * (cvs.width / cvs.height), height, 1);
  spr.renderOrder = 5;
  return spr;
}

/* ---------------------------------------------------------------------
 * Floor calibration grid shader: 10mm minor / 100mm major / 1000mm meter
 * lines with anti-aliased screen-space width + X/Z axis tint.
 * --------------------------------------------------------------------- */
const GRID_VERT = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const GRID_FRAG = /* glsl */ `
precision highp float;
varying vec3 vWorld;
uniform float uMinor;
uniform float uMajor;
uniform float uMeter;
uniform vec3 uMinorColor;
uniform vec3 uMajorColor;
uniform vec3 uMeterColor;
uniform vec3 uXColor;
uniform vec3 uZColor;

float gridLine(float coord, float step, float width) {
  float d = abs(fract(coord / step - 0.5) - 0.5) * step;
  float fw = max(fwidth(coord), 1e-6);
  float line = 1.0 - smoothstep(fw * width * 0.25, fw * (width * 0.25 + 0.75), d);
  float lod = 1.0 - smoothstep(0.16, 0.5, fw / step);
  return line * lod;
}

void main() {
  vec2 p = vWorld.xz;
  float fwx = max(fwidth(p.x), 1e-6);
  float fwz = max(fwidth(p.y), 1e-6);
  float mMinor = max(gridLine(p.x, uMinor, 0.9), gridLine(p.y, uMinor, 0.9));
  float mMajor = max(gridLine(p.x, uMajor, 1.15), gridLine(p.y, uMajor, 1.15));
  float mMeter = max(gridLine(p.x, uMeter, 1.9), gridLine(p.y, uMeter, 1.9));

  float r = length(p);
  float fade = 1.0 - smoothstep(520.0, 1380.0, r);

  float axX = (1.0 - smoothstep(fwx * 0.35, fwx * 1.5, abs(p.y))) * (1.0 - smoothstep(760.0, 860.0, abs(p.x)));
  float axZ = (1.0 - smoothstep(fwz * 0.35, fwz * 1.5, abs(p.x))) * (1.0 - smoothstep(760.0, 860.0, abs(p.y)));

  vec3 col = uMinorColor;
  float alpha = mMinor * 0.62;
  if (mMajor * 0.92 > alpha) { col = uMajorColor; alpha = mMajor * 0.88; }
  if (mMeter > 0.3) { col = uMeterColor; alpha = max(alpha, mMeter * 0.96); }
  col = mix(col, uXColor, axX);
  alpha = max(alpha, axX * 0.95);
  col = mix(col, uZColor, axZ);
  alpha = max(alpha, axZ * 0.95);

  alpha *= fade;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

function makeSelectionFrame(color) {
  const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, toneMapped: false });
  const frame = new THREE.LineSegments(geo, mat);
  frame.visible = false;
  frame.renderOrder = 999;
  frame.frustumCulled = false;
  return frame;
}

function makeOriginAxis(dir, len, colorHex, labelText) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(colorHex), toneMapped: false });
  const shaftLen = len - 12;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, shaftLen, 10), mat);
  shaft.position.y = shaftLen / 2;
  group.add(shaft);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(3.6, 11, 16), mat);
  tip.position.y = shaftLen + 5.5;
  group.add(tip);
  const spr = makeTextSprite(labelText, { color: colorHex, height: 11, opacity: 1, weight: 700 });
  spr.position.y = len + 11;
  group.add(spr);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  return group;
}

function buildFloorGizmos(scene) {
  // --- ruler labels along X / Z axes (mm and 1 m marks) ---
  const ruler = new THREE.Group();
  ruler.name = 'ruler-labels';
  const tickLabel = (v, axis) => {
    if (v === 1000) return '1 m';
    if (v === -1000) return '−1 m';
    return `${v} mm`;
  };
  for (const v of [-1000, -500, -200, -100, 100, 200, 500, 1000]) {
    const sx = makeTextSprite(tickLabel(v, 'x'), { color: '#7fa4d4', height: 8.5, opacity: 0.78, weight: 500 });
    sx.position.set(v, 0.8, 17);
    ruler.add(sx);
    const sz = makeTextSprite(tickLabel(v, 'z'), { color: '#7fa4d4', height: 8.5, opacity: 0.78, weight: 500 });
    sz.position.set(17, 0.8, v);
    ruler.add(sz);
  }
  scene.add(ruler);

  // --- XYZ axis arrows at the origin ---
  const axes = new THREE.Group();
  axes.name = 'origin-axes';
  axes.add(makeOriginAxis(new THREE.Vector3(1, 0, 0), 88, '#ff6b6b', 'X'));
  axes.add(makeOriginAxis(new THREE.Vector3(0, 1, 0), 96, '#59dd8e', 'Y'));
  axes.add(makeOriginAxis(new THREE.Vector3(0, 0, 1), 88, '#5aa7ff', 'Z'));
  const originDot = new THREE.Mesh(
    new THREE.SphereGeometry(2.8, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xdfeaff, toneMapped: false })
  );
  axes.add(originDot);
  scene.add(axes);
}

/* ---------------------------------------------------------------------
 * Corner orientation gizmo (separate tiny WebGL scene, clickable)
 * --------------------------------------------------------------------- */
function initAxisGizmoOverlay() {
  const canvas = document.getElementById('gizmo-canvas');
  if (!canvas) return;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(132, 132, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  cam.position.set(0, 0, 4.7);
  cam.lookAt(0, 0, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 1.7));
  const dl = new THREE.DirectionalLight(0xffffff, 1.8);
  dl.position.set(2.5, 3.5, 4.5);
  scene.add(dl);

  const root = new THREE.Group();
  scene.add(root);
  const defs = [
    { key: 'x', dir: new THREE.Vector3(1, 0, 0), color: '#ff5d6c', label: 'X' },
    { key: 'y', dir: new THREE.Vector3(0, 1, 0), color: '#57e389', label: 'Y' },
    { key: 'z', dir: new THREE.Vector3(0, 0, 1), color: '#4da6ff', label: 'Z' },
  ];
  const pickables = [];
  for (const d of defs) {
    const col = new THREE.Color(d.color);
    const mat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.1, toneMapped: false });
    const arm = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.98, 12), mat);
    shaft.position.y = 0.49;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.46, 18), mat);
    tip.position.y = 0.98 + 0.23;
    arm.add(shaft, tip);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.dir);
    arm.userData.axis = d.key;
    shaft.userData.axis = d.key;
    tip.userData.axis = d.key;
    root.add(arm);
    pickables.push(shaft, tip);

    const spr = makeTextSprite(d.label, { color: d.color, height: 0.5, opacity: 1, weight: 700 });
    spr.position.copy(d.dir).multiplyScalar(1.86);
    spr.renderOrder = 10;
    root.add(spr);

    const neg = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 10, 8),
      new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(0.4), toneMapped: false })
    );
    neg.position.copy(d.dir).multiplyScalar(-1.05);
    root.add(neg);
    neg.userData.axis = d.key;
    pickables.push(neg);
  }
  const hub = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 20, 14),
    new THREE.MeshStandardMaterial({ color: 0xd9e5f6, roughness: 0.32, metalness: 0.45, toneMapped: false })
  );
  hub.userData.axis = 'hub';
  root.add(hub);
  pickables.push(hub);

  SCENE.gizmoRenderer = renderer;
  SCENE.gizmoScene = scene;
  SCENE.gizmoCam = cam;
  SCENE.gizmoRoot = root;
  SCENE.gizmoPickables = pickables;

  const ray = new THREE.Raycaster();
  canvas.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    root.updateMatrixWorld(true);
    cam.updateMatrixWorld(true);
    ray.setFromCamera(new THREE.Vector2(nx, ny), cam);
    const hits = ray.intersectObjects(pickables, false);
    if (!hits.length) return;
    const axis = hits[0].object.userData.axis;
    if (axis === 'x') setView('right');
    else if (axis === 'y') setView('top');
    else if (axis === 'z') setView('front');
    else setView('persp');
  });
}

function renderAxisGizmo() {
  if (!SCENE.gizmoRenderer) return;
  SCENE.gizmoRoot.quaternion.copy(SCENE.camera.quaternion).invert();
  SCENE.gizmoRenderer.render(SCENE.gizmoScene, SCENE.gizmoCam);
}

/* ---------------------------------------------------------------------
 * Scene initialisation
 * --------------------------------------------------------------------- */
function initScene(hostEl) {
  const host = hostEl;
  SCENE.host = host;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.id = 'viewport-canvas';
  renderer.domElement.tabIndex = 0;
  host.appendChild(renderer.domElement);
  SCENE.renderer = renderer;

  const scene = new THREE.Scene();
  SCENE.scene = scene;

  // Studio soft-light environment (procedural, no external assets)
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = pmrem.fromScene(room, 0.035).texture;
    if (typeof room.dispose === 'function') room.dispose();
    pmrem.dispose();
  } catch (err) {
    console.warn('[MiniCAD] environment map unavailable, using lights only:', err);
  }

  /* ---------------- cameras ---------------- */
  const perspCam = new THREE.PerspectiveCamera(38, 1, 1, 16000);
  perspCam.position.set(198, 176, 292);
  perspCam.lookAt(-2, 22, 0);
  const orthoCam = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 20000);
  orthoCam.position.set(0, 400, 0);
  SCENE.perspCam = perspCam;
  SCENE.orthoCam = orthoCam;
  SCENE.camera = perspCam;

  const controls = new OrbitControls(perspCam, renderer.domElement);
  controls.target.set(-2, 22, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.95;
  controls.panSpeed = 0.85;
  controls.screenSpacePanning = true;
  controls.minDistance = 30;
  controls.maxDistance = 3600;
  controls.minZoom = 0.12;
  controls.maxZoom = 14;
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.update();
  SCENE.controls = controls;

  /* ---------------- studio lights ---------------- */
  const hemi = new THREE.HemisphereLight(0xc2d8ff, 0x1b2436, 0.62);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff0dc, 2.35);
  sun.position.set(250, 380, 220);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 40;
  sun.shadow.camera.far = 1100;
  sun.shadow.camera.left = -380;
  sun.shadow.camera.right = 380;
  sun.shadow.camera.top = 380;
  sun.shadow.camera.bottom = -380;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.9;
  sun.shadow.radius = 3.2;
  scene.add(sun);
  scene.add(sun.target);
  SCENE.sun = sun;

  const fill = new THREE.DirectionalLight(0x8fbaff, 0.6);
  fill.position.set(-300, 210, -170);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffc48a, 0.55);
  rim.position.set(-150, 150, 330);
  scene.add(rim);

  /* ---------------- shadow catcher floor ---------------- */
  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.44, color: 0x000000, transparent: true });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(4200, 4200), shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.25;
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);
  SCENE.shadowPlane = shadowPlane;

  /* ---------------- calibration grid ---------------- */
  const gridGeo = new THREE.PlaneGeometry(3600, 3600, 1, 1);
  const gridMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uMinor: { value: 10 },
      uMajor: { value: 100 },
      uMeter: { value: 1000 },
      uMinorColor: { value: srgbColor('#33507a') },
      uMajorColor: { value: srgbColor('#557fb8') },
      uMeterColor: { value: srgbColor('#9cc9ff') },
      uXColor: { value: srgbColor('#e05d5b') },
      uZColor: { value: srgbColor('#4f93f2') },
    },
    vertexShader: GRID_VERT,
    fragmentShader: GRID_FRAG,
  });
  const grid = new THREE.Mesh(gridGeo, gridMat);
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = 0;
  grid.renderOrder = -1;
  grid.name = 'calibration-grid';
  scene.add(grid);
  SCENE.grid = grid;

  buildFloorGizmos(scene);

  /* ---------------- selection frames ---------------- */
  SCENE.selFrames.A = makeSelectionFrame(0xffb454);
  SCENE.selFrames.B = makeSelectionFrame(0x4fd2ff);
  scene.add(SCENE.selFrames.A, SCENE.selFrames.B);

  /* ---------------- transform gizmo ---------------- */
  const gizmo = new TransformControls(perspCam, renderer.domElement);
  gizmo.setSize(0.86);
  gizmo.setSpace('world');
  gizmo.addEventListener('dragging-changed', (e) => {
    controls.enabled = !e.value;
    SCENE.isGizmoDragging = !!e.value;
    document.body.classList.toggle('gizmo-dragging', !!e.value);
  });
  gizmo.addEventListener('mouseDown', () => { if (typeof onGizmoDragStart === 'function') onGizmoDragStart(); });
  gizmo.addEventListener('objectChange', () => { if (typeof onGizmoObjectChange === 'function') onGizmoObjectChange(); });
  gizmo.addEventListener('mouseUp', () => { if (typeof onGizmoDragEnd === 'function') onGizmoDragEnd(); });
  scene.add(gizmo);
  SCENE.gizmo = gizmo;

  /* ---------------- corner orientation gizmo ---------------- */
  initAxisGizmoOverlay();

  /* ---------------- viewport picking events ---------------- */
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    SCENE.pointerDown = {
      x: e.clientX,
      y: e.clientY,
      onGizmo: !!(gizmo && gizmo.dragging),
      shift: e.shiftKey || e.ctrlKey || e.metaKey,
    };
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (e.button !== 0) return;
    const pd = SCENE.pointerDown;
    SCENE.pointerDown = null;
    if (!pd || pd.onGizmo) return;
    if (Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 5) return;
    if (SCENE.isGizmoDragging || gizmo.dragging) return;
    handleViewportPick(e.clientX, e.clientY, e.shiftKey || e.ctrlKey || e.metaKey);
  });

  /* ---------------- resize handling ---------------- */
  const doResize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    SCENE.width = w;
    SCENE.height = h;
    renderer.setSize(w, h, false);
    perspCam.aspect = w / h;
    perspCam.updateProjectionMatrix();
    updateOrthoFrustum();
    if (SCENE.gizmoRenderer) SCENE.gizmoRenderer.render(SCENE.gizmoScene, SCENE.gizmoCam);
  };
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(doResize);
    ro.observe(host);
  }
  window.addEventListener('resize', doResize);
  doResize();
}

function updateOrthoFrustum() {
  const o = SCENE.orthoCam;
  if (!o) return;
  const aspect = Math.max(0.01, SCENE.width / SCENE.height);
  const hh = SCENE.orthoHalfHeight;
  o.left = -hh * aspect;
  o.right = hh * aspect;
  o.top = hh;
  o.bottom = -hh;
  o.updateProjectionMatrix();
}

/* ---------------------------------------------------------------------
 * View switching: perspective / top / front / right
 * --------------------------------------------------------------------- */
function setView(name) {
  if (!VIEW_DEFS[name] || !SCENE.renderer) return;
  const S = SCENE;
  const target = S.controls.target.clone();

  let viewHalfH;
  if (S.camera === S.perspCam) {
    const d = S.perspCam.position.distanceTo(target);
    viewHalfH = d * Math.tan(THREE.MathUtils.degToRad(S.perspCam.fov / 2));
  } else {
    viewHalfH = S.orthoHalfHeight / Math.max(S.orthoCam.zoom, 1e-4);
  }

  if (name === 'persp') {
    const fov = THREE.MathUtils.degToRad(S.perspCam.fov);
    const dist = THREE.MathUtils.clamp(viewHalfH / Math.tan(fov / 2), 80, 3600);
    S.camera = S.perspCam;
    S.perspCam.up.set(0, 1, 0);
    const dir = new THREE.Vector3(0.56, 0.5, 0.86).normalize();
    S.perspCam.position.copy(target).addScaledVector(dir, dist);
    S.perspCam.lookAt(target);
    S.controls.object = S.perspCam;
  } else {
    S.camera = S.orthoCam;
    S.orthoHalfHeight = THREE.MathUtils.clamp(viewHalfH, 25, 1500);
    S.orthoCam.zoom = 1;
    S.orthoCam.up.set(0, 1, 0);
    updateOrthoFrustum();
    const D = 1000;
    if (name === 'top') {
      // tiny +Z offset avoids a gimbal-degenerate lookAt while keeping exact top-down framing
      S.orthoCam.position.set(target.x, target.y + D, target.z + 0.02);
    } else if (name === 'front') {
      S.orthoCam.position.set(target.x, target.y, target.z + D);
    } else {
      S.orthoCam.position.set(target.x + D, target.y, target.z);
    }
    S.orthoCam.lookAt(target);
    S.controls.object = S.orthoCam;
  }
  S.controls.update();
  S.gizmo.camera = S.camera;
  S.perspCam.updateMatrixWorld(true);
  S.orthoCam.updateMatrixWorld(true);
  state.view = name;
  if (typeof syncViewUI === 'function') syncViewUI();
}

/** Frame a world-space Box3 with the active camera (keeps viewing direction in perspective). */
function frameBox(box3) {
  if (!box3 || box3.isEmpty()) return;
  const S = SCENE;
  const center = box3.getCenter(new THREE.Vector3());
  const sphere = box3.getBoundingSphere(new THREE.Sphere());
  const radius = Math.max(sphere.radius, 10);
  S.controls.target.copy(center);
  if (S.camera === S.perspCam) {
    const dir = S.perspCam.position.clone().sub(center);
    if (dir.lengthSq() < 1e-6) dir.set(0.56, 0.5, 0.86);
    dir.normalize();
    const fov = THREE.MathUtils.degToRad(S.perspCam.fov);
    const dist = Math.max(90, (radius / Math.sin(fov / 2)) * 1.18);
    S.perspCam.position.copy(center).addScaledVector(dir, dist);
    S.perspCam.lookAt(center);
  } else {
    S.orthoHalfHeight = THREE.MathUtils.clamp(radius * 1.28, 25, 1500);
    S.orthoCam.zoom = 1;
    updateOrthoFrustum();
    // keep the ortho camera's direction aligned with the active view axis
    const rel = S.orthoCam.position.clone().sub(center).normalize().multiplyScalar(1000);
    S.orthoCam.position.copy(center).add(rel);
    if (state.view === 'top') S.orthoCam.position.z += 0.02;
    S.orthoCam.lookAt(center);
  }
  S.controls.update();
}

/** Keep the two selection frame boxes glued to the selected meshes. */
function updateSelectionFrames() {
  const S = SCENE;
  if (!S.scene) return;
  for (let i = 0; i < 2; i++) {
    const key = i === 0 ? 'A' : 'B';
    const frame = S.selFrames[key];
    const id = state.selection[i];
    const obj = id ? getObject(id) : null;
    if (!frame) continue;
    if (!obj || !obj.visible || !obj.mesh) {
      frame.visible = false;
      continue;
    }
    obj.mesh.updateMatrixWorld(true);
    S._worldBox.setFromObject(obj.mesh);
    if (S._worldBox.isEmpty()) {
      frame.visible = false;
      continue;
    }
    S._worldBox.getSize(S._tmpSize);
    S._worldBox.getCenter(S._tmpCenter);
    frame.visible = true;
    frame.position.copy(S._tmpCenter);
    frame.scale.set(Math.max(S._tmpSize.x, 0.05) + 3.2, Math.max(S._tmpSize.y, 0.05) + 3.2, Math.max(S._tmpSize.z, 0.05) + 3.2);
    frame.updateMatrixWorld(true);
  }
}