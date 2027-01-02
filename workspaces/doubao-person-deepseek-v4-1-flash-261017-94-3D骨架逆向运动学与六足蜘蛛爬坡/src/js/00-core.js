/* ==================== 00-core.js · 数学工具 / 输入 / 共享材质与贴图 ==================== */
const TAU = Math.PI * 2;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep01 = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
const dampFactor = (lambda, dt) => 1 - Math.exp(-lambda * dt);
const damp = (cur, target, lambda, dt) => lerp(cur, target, dampFactor(lambda, dt));
const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '--');

function wrapAngle(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}
function angleDelta(from, to) {
  return wrapAngle(to - from);
}
function dampAngle(cur, target, lambda, dt) {
  return cur + angleDelta(cur, target) * dampFactor(lambda, dt);
}

/* ---------- 键盘输入 ---------- */
const Input = {
  keys: new Set(),
  init() {
    window.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName ? e.target.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        // 仅当焦点在滑块上且方向键用于调整数值时让行；WASD 与数字键仍交给仿真
        if (e.target.type === 'range' && e.code.startsWith('Arrow')) return;
      }
      this.keys.add(e.code);
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  },
  down(...codes) {
    for (const c of codes) if (this.keys.has(c)) return true;
    return false;
  },
  clear() {
    this.keys.clear();
  },
};

/* ---------- 径向发光贴图（Canvas 程序化生成） ---------- */
function makeGlowTexture(rgb = '255,180,80', inner = 1, mid = 0.28) {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, `rgba(${rgb},${inner})`);
  g.addColorStop(mid, `rgba(${rgb},0.58)`);
  g.addColorStop(0.62, `rgba(${rgb},0.14)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGlowSprite(rgb, size, opacity = 1) {
  const mat = new THREE.SpriteMaterial({
    map: makeGlowTexture(rgb),
    color: 0xffffff,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.setScalar(size);
  return s;
}

/* ---------- 共享材质库 ---------- */
const MAT = {
  // 六足蜘蛛：暗钛灰 + 琥珀橙
  titanium: new THREE.MeshStandardMaterial({ color: 0x2b323c, metalness: 0.82, roughness: 0.34 }),
  titaniumDark: new THREE.MeshStandardMaterial({ color: 0x151a21, metalness: 0.85, roughness: 0.42 }),
  armor: new THREE.MeshStandardMaterial({ color: 0x3c4653, metalness: 0.72, roughness: 0.4 }),
  armorLight: new THREE.MeshStandardMaterial({ color: 0x5b6979, metalness: 0.66, roughness: 0.4 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xff8a1f, metalness: 0.42, roughness: 0.32, emissive: 0xff5200, emissiveIntensity: 0.6 }),
  orangePlate: new THREE.MeshStandardMaterial({ color: 0xd96510, metalness: 0.5, roughness: 0.42, emissive: 0x6e2600, emissiveIntensity: 0.22 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x0c0e12, metalness: 0.08, roughness: 0.94 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x9eacba, metalness: 0.95, roughness: 0.24 }),
  eye: new THREE.MeshStandardMaterial({ color: 0x2a1300, emissive: 0xffa726, emissiveIntensity: 3.4, roughness: 0.22, metalness: 0.2 }),
  eyeCore: new THREE.MeshBasicMaterial({ color: 0xfff1cc }),
  // 工业机械臂：明黄 + 工业灰
  robotYellow: new THREE.MeshStandardMaterial({ color: 0xf7b418, metalness: 0.14, roughness: 0.4 }),
  robotYellowDark: new THREE.MeshStandardMaterial({ color: 0xc48507, metalness: 0.2, roughness: 0.44 }),
  robotGray: new THREE.MeshStandardMaterial({ color: 0x4f5d6c, metalness: 0.34, roughness: 0.42 }),
  robotGrayLight: new THREE.MeshStandardMaterial({ color: 0xa9bccd, metalness: 0.42, roughness: 0.3 }),
  cyanGlow: new THREE.MeshStandardMaterial({ color: 0x0a2a33, emissive: 0x38e2ff, emissiveIntensity: 3.0, roughness: 0.25 }),
  // 布娃娃人偶
  dummyWhite: new THREE.MeshStandardMaterial({ color: 0xd8d4cb, metalness: 0.16, roughness: 0.56 }),
  dummyLight: new THREE.MeshStandardMaterial({ color: 0xf0ede6, metalness: 0.1, roughness: 0.5 }),
  dummyDark: new THREE.MeshStandardMaterial({ color: 0x262e38, metalness: 0.58, roughness: 0.42 }),
  dummyAmber: new THREE.MeshStandardMaterial({ color: 0xff9a2a, metalness: 0.35, roughness: 0.4, emissive: 0x6b2b00, emissiveIntensity: 0.4 }),
  dummyGlow: new THREE.MeshStandardMaterial({ color: 0x0c2d36, emissive: 0x3fdcff, emissiveIntensity: 2.4, roughness: 0.3 }),
  // 场景
  stone: new THREE.MeshStandardMaterial({ color: 0x48525f, metalness: 0.12, roughness: 0.88 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: 0x28313c, metalness: 0.2, roughness: 0.82 }),
  stageDark: new THREE.MeshStandardMaterial({ color: 0x0d151f, metalness: 0.45, roughness: 0.62 }),
  gridCyan: new THREE.LineBasicMaterial({ color: 0x3fdcff, transparent: true, opacity: 0.55 }),
};

/* ---------- 网格构造辅助 ---------- */
function rbox(w, h, d, radius = 0.04, seg = 3) {
  return new RoundedBoxGeometry(w, h, d, seg, Math.min(radius, Math.min(w, h, d) * 0.48));
}

function addMesh(parent, geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (opts.pos) m.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
  if (opts.name) m.name = opts.name;
  m.castShadow = opts.cast !== false;
  m.receiveShadow = opts.receive === true;
  parent.add(m);
  return m;
}

/* ---------- 朝向辅助 ---------- */
const _UP = new THREE.Vector3(0, 1, 0);
function alignYToDir(obj, dir, fallback = _UP) {
  const d = dir.lengthSq() > 1e-10 ? dir.clone().normalize() : fallback.clone();
  obj.quaternion.setFromUnitVectors(_UP, d);
}
function makeLine(pointsCount, color, width = 1, dashed = false) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pointsCount * 3), 3));
  const mat = new THREE.LineBasicMaterial({
    color,
    transparent: true,
    opacity: 0.95,
    depthTest: false,
    depthWrite: false,
    linewidth: width,
  });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  line.renderOrder = 20;
  return line;
}
function setLinePoint(line, index, v) {
  const arr = line.geometry.attributes.position.array;
  arr[index * 3] = v.x;
  arr[index * 3 + 1] = v.y;
  arr[index * 3 + 2] = v.z;
}
function commitLine(line) {
  line.geometry.attributes.position.needsUpdate = true;
}

/* ---------- 共享面板刷新（由 UI 模块实现具体 DOM 写入） ---------- */
const HUD = {
  onStats: null,
};