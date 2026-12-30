import * as THREE from 'three';

/* =====================================================================
 * Geometry primitives, parametric schema & small color helpers
 * 1 world unit = 1 mm, Y axis is up.
 * ===================================================================== */

const PRIMITIVE_ORDER = ['box', 'cylinder', 'sphere', 'cone', 'torus', 'wedge'];

const PRIMITIVE_DEFS = {
  box: {
    label: '立方体', en: 'BOX', defaults: { w: 40, d: 40, h: 30 },
    defaultColor: '#5b9bd5', defaultSurface: 'metal',
    fields: [
      { k: 'w', label: '宽 W (X)', min: 2, max: 400, step: 1, unit: 'mm' },
      { k: 'd', label: '深 D (Z)', min: 2, max: 400, step: 1, unit: 'mm' },
      { k: 'h', label: '高 H (Y)', min: 2, max: 400, step: 1, unit: 'mm' },
    ],
  },
  cylinder: {
    label: '圆柱体', en: 'CYLINDER', defaults: { radius: 16, height: 44, seg: 32 },
    defaultColor: '#93a8c0', defaultSurface: 'metal',
    fields: [
      { k: 'radius', label: '半径 R', min: 1, max: 200, step: 1, unit: 'mm' },
      { k: 'height', label: '高 H', min: 1, max: 400, step: 1, unit: 'mm' },
      { k: 'seg', label: '圆周分段', min: 6, max: 96, step: 1, unit: '边', int: true },
    ],
  },
  sphere: {
    label: '球体', en: 'SPHERE', defaults: { radius: 20, seg: 40, rings: 20 },
    defaultColor: '#e6a04e', defaultSurface: 'metal',
    fields: [
      { k: 'radius', label: '半径 R', min: 1, max: 200, step: 1, unit: 'mm' },
      { k: 'seg', label: '经向分段', min: 8, max: 96, step: 1, unit: '段', int: true },
      { k: 'rings', label: '纬向分段', min: 4, max: 64, step: 1, unit: '段', int: true },
    ],
  },
  cone: {
    label: '圆锥体', en: 'CONE', defaults: { radius: 20, height: 46, seg: 32 },
    defaultColor: '#58b8a6', defaultSurface: 'matte',
    fields: [
      { k: 'radius', label: '底半径 R', min: 1, max: 200, step: 1, unit: 'mm' },
      { k: 'height', label: '高 H', min: 1, max: 400, step: 1, unit: 'mm' },
      { k: 'seg', label: '圆周分段', min: 6, max: 96, step: 1, unit: '边', int: true },
    ],
  },
  torus: {
    label: '圆环', en: 'TORUS', defaults: { radius: 26, tube: 8, seg: 40, tubeSeg: 16 },
    defaultColor: '#b48ead', defaultSurface: 'metal',
    fields: [
      { k: 'radius', label: '主半径 R', min: 4, max: 200, step: 1, unit: 'mm' },
      { k: 'tube', label: '管半径 r', min: 1, max: 90, step: 1, unit: 'mm' },
      { k: 'seg', label: '环向分段', min: 12, max: 96, step: 1, unit: '段', int: true },
      { k: 'tubeSeg', label: '管向分段', min: 6, max: 48, step: 1, unit: '段', int: true },
    ],
  },
  wedge: {
    label: '楔形坡块', en: 'WEDGE', defaults: { w: 46, d: 40, h: 32 },
    defaultColor: '#d97a6c', defaultSurface: 'matte',
    fields: [
      { k: 'w', label: '宽 W (X)', min: 2, max: 400, step: 1, unit: 'mm' },
      { k: 'd', label: '深 D (Z)', min: 2, max: 400, step: 1, unit: 'mm' },
      { k: 'h', label: '高 H (Y)', min: 2, max: 400, step: 1, unit: 'mm' },
    ],
  },
  csg: {
    label: '布尔实体', en: 'CSG MESH', defaults: null,
    defaultColor: '#7f95ad', defaultSurface: 'metal', fields: [],
  },
};

const SURFACE_DEFS = [
  { key: 'metal', label: '金属', en: 'METAL' },
  { key: 'matte', label: '哑光', en: 'MATTE' },
  { key: 'glass', label: '半透明', en: 'GLASS' },
];

const COLOR_SWATCHES = [
  '#93a8c0', '#5b9bd5', '#4fc8ff', '#3ddc97', '#ffb454', '#f28c5a',
  '#ff5d6c', '#e85d9e', '#b388ff', '#e8ecf3', '#4a5568', '#26344a',
];

function clampSeg(v, lo, hi) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

/** Height of a parametric primitive (used to rest new objects on the ground plane). */
function primitiveHeight(type, params) {
  switch (type) {
    case 'box':
    case 'wedge':
      return params.h;
    case 'cylinder':
    case 'cone':
      return params.height;
    case 'sphere':
      return params.radius * 2;
    case 'torus':
      return params.tube * 2;
    default:
      return 0;
  }
}

/** Build a right-angle wedge (triangular prism): slope rises along +X, vertical back at +X. */
function buildWedgeGeometry(w, d, h) {
  const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2, z0 = -d / 2, z1 = d / 2;
  const A = [x0, y0, z0], B = [x1, y0, z0], C = [x1, y1, z0];
  const D = [x0, y0, z1], E = [x1, y0, z1], F = [x1, y1, z1];
  const tris = [
    // bottom (y = -h/2), normal -Y
    A, E, B, A, D, E,
    // back (x = +w/2), normal +X
    B, C, F, B, F, E,
    // slope (from A up to C along Z), normal (-h, w, 0)
    A, D, F, A, F, C,
    // side z = -d/2, normal -Z
    A, C, B,
    // side z = +d/2, normal +Z
    D, E, F,
  ];
  const positions = new Float32Array(tris.length * 3);
  for (let i = 0; i < tris.length; i++) positions.set(tris[i], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Build an indexed/non-indexed BufferGeometry for a parametric primitive. */
function buildParametricGeometry(type, params) {
  const p = params || {};
  let geo;
  switch (type) {
    case 'box':
      geo = new THREE.BoxGeometry(Math.max(0.1, p.w), Math.max(0.1, p.h), Math.max(0.1, p.d));
      break;
    case 'cylinder': {
      const seg = clampSeg(p.seg, 6, 128);
      geo = new THREE.CylinderGeometry(Math.max(0.1, p.radius), Math.max(0.1, p.radius), Math.max(0.1, p.height), seg, 1, false);
      break;
    }
    case 'sphere': {
      const seg = clampSeg(p.seg, 6, 128);
      const rings = clampSeg(p.rings, 3, 96);
      geo = new THREE.SphereGeometry(Math.max(0.1, p.radius), seg, rings);
      break;
    }
    case 'cone': {
      const seg = clampSeg(p.seg, 6, 128);
      geo = new THREE.ConeGeometry(Math.max(0.1, p.radius), Math.max(0.1, p.height), seg, 1, false);
      break;
    }
    case 'torus': {
      const seg = clampSeg(p.seg, 8, 128);
      const tubeSeg = clampSeg(p.tubeSeg, 4, 64);
      const tube = Math.min(Math.max(0.1, p.tube), Math.max(0.1, p.radius) * 0.92);
      geo = new THREE.TorusGeometry(Math.max(0.1, p.radius), tube, tubeSeg, seg);
      geo.rotateX(Math.PI / 2); // ring lies flat on the XZ plane, axis along +Y
      break;
    }
    case 'wedge':
      geo = buildWedgeGeometry(Math.max(0.1, p.w), Math.max(0.1, p.d), Math.max(0.1, p.h));
      break;
    default:
      geo = new THREE.BoxGeometry(20, 20, 20);
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** Clamp + normalize a single parameter value according to its field definition. */
function clampFieldValue(field, raw) {
  let v = Number(raw);
  if (!Number.isFinite(v)) return null;
  if (field.int) v = Math.round(v);
  v = Math.min(field.max, Math.max(field.min, v));
  // Keep a sane precision for sub-mm edits
  v = Math.round(v * 100) / 100;
  return v;
}

/* ---------------- color helpers ---------------- */
function normalizeHex(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(s)) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return '#' + s.toLowerCase();
}

function lightenHex(hex, t) {
  const c = new THREE.Color(normalizeHex(hex) || '#888888');
  c.lerp(new THREE.Color(0xffffff), t);
  return '#' + c.getHexString();
}

function srgbColor(hex) {
  // ShaderMaterial writes directly to the sRGB framebuffer → pre-convert linear colors back to sRGB.
  return new THREE.Color(hex).convertLinearToSRGB();
}

function formatNumber(n, digits = 2) {
  if (!Number.isFinite(n)) return '0';
  const r = Math.round(n * 10 ** digits) / 10 ** digits;
  return String(r);
}

function formatInt(n) {
  return Math.round(n).toLocaleString('en-US');
}

function formatBytes(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(2)} MB`;
}