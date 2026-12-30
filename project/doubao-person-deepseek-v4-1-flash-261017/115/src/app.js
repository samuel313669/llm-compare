/* ============================================================
 * MolViewer 3D — application engine (Three.js r169, ES module)
 * Renders 6 built-in real 3D molecular models with CPK colours,
 * 4 visual modes, measurements, hydrogen-bond / aromatic ring
 * highlights, hover tooltips and hi-res PNG export.
 * ============================================================ */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const MOLS = window.MOL_DATA;
if (!Array.isArray(MOLS) || !MOLS.length) throw new Error('MOL_DATA is missing');

/* ------------------------------ element data ------------------------------ */
const ELEM = {
  H: { cn: '氢', color: 0xf4f6fb, vdw: 1.20, hue: '#e9edf5', darkText: true },
  C: { cn: '碳', color: 0x2c2f36, vdw: 1.70, hue: '#2c2f36' },
  N: { cn: '氮', color: 0x3153f2, vdw: 1.55, hue: '#3153f2' },
  O: { cn: '氧', color: 0xff2424, vdw: 1.52, hue: '#ff2424' },
  P: { cn: '磷', color: 0xff8a1c, vdw: 1.80, hue: '#ff8a1c' },
  S: { cn: '硫', color: 0xf3dc2d, vdw: 1.80, hue: '#f3dc2d', darkText: true },
};
const DEFAULT_ELEM = { cn: '原子', color: 0x94a3b8, vdw: 1.60, hue: '#94a3b8' };
const elInfo = (el) => ELEM[el] || DEFAULT_ELEM;
const ELEMENT_ORDER = ['H', 'C', 'N', 'O', 'P', 'S'];

const MODES = ['ball', 'spacefill', 'licorice', 'surface'];
const MODE_RADIUS_FACTOR = 0.27;
const LICORICE_RADIUS = 0.30;
const SOLID_BG = { light: 0xf2f5f9, dark: 0x070d1b };

const MOL_VIEW = {
  caffeine: [0.30, 0.36, 1.0],
  aspirin: [0.26, 0.32, 1.0],
  c60: [0.32, 0.38, 1.0],
  dna: [0.0, 0.14, 1.0],
  'ethanol-water': [0.30, 0.36, 1.0],
  glucose: [0.28, 0.34, 1.0],
};

/* ------------------------------ state ------------------------------ */
const state = {
  molIndex: -1,
  mode: 'ball',
  theme: 'light',
  showH: true,
  showHbonds: true,
  showRings: true,
  autoRotate: true,
  measureMode: null,
  pending: [],
  measurements: [],
  nextId: 1,
};

let currentMol = null;
let neighborMap = [];
let dispRadius = new Float32Array(0);
let fitRadius = 6;
let camAnim = null;
let hoveredAtom = null;
let surfaceKey = '';
let surfaceMesh = null;

/* ------------------------------ DOM refs ------------------------------ */
const $ = (sel) => document.querySelector(sel);
const stageEl = $('#stage');
const canvas = $('#scene');
const tooltipEl = $('#tooltip');
const ttSw = $('#ttSw');
const ttMain = $('#ttMain');
const ttSub = $('#ttSub');
const measureHintEl = $('#measureHint');
const measureHintText = $('#measureHintText');
const measureListEl = $('#measureList');
const clearBtn = $('#btn-clear');

/* ------------------------------ three.js core ------------------------------ */
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();
scene.background = null;

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 3000);
camera.position.set(4, 5, 16);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.075;
controls.rotateSpeed = 0.82;
controls.zoomSpeed = 0.92;
controls.panSpeed = 0.72;
controls.autoRotate = true;
controls.autoRotateSpeed = 0.85;
controls.minDistance = 1.5;
controls.maxDistance = 600;

/* three-point soft studio lighting */
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x6f7c91, 0.85);
scene.add(hemiLight);
const keyLight = new THREE.DirectionalLight(0xfff5e8, 2.35);
keyLight.position.set(6, 9, 8);
scene.add(keyLight);
const fillLight = new THREE.DirectionalLight(0xd6e6ff, 1.25);
fillLight.position.set(-9, 3, 6);
scene.add(fillLight);
const rimLight = new THREE.DirectionalLight(0xb9d7ff, 1.85);
rimLight.position.set(-4, 6, -9);
scene.add(rimLight);
const bounceLight = new THREE.DirectionalLight(0xffffff, 0.45);
bounceLight.position.set(1, -7, 3);
scene.add(bounceLight);

/* molecule scene graph */
const moleculeRoot = new THREE.Group();
scene.add(moleculeRoot);
const atomGroup = new THREE.Group();
const bondGroup = new THREE.Group();
const hbGroup = new THREE.Group();
const ringGroup = new THREE.Group();
const measurementGroup = new THREE.Group();
const pendingGroup = new THREE.Group();
const hoverGroup = new THREE.Group();
moleculeRoot.add(atomGroup, bondGroup, hbGroup, ringGroup, measurementGroup, pendingGroup, hoverGroup);

const sphereGeo = new THREE.SphereGeometry(1, 24, 16);
sphereGeo.userData.shared = true;

/* ------------------------------ textures & sprites ------------------------------ */
function makeRingTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, 'rgba(255,255,255,0)');
  g.addColorStop(0.50, 'rgba(255,255,255,0)');
  g.addColorStop(0.63, 'rgba(255,255,255,0.30)');
  g.addColorStop(0.70, 'rgba(255,255,255,1)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.81, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.90, 'rgba(255,255,255,0.07)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { shared: true };
  return tex;
}
const ringTex = makeRingTexture();

function makeLabelSprite(text, accent = '#ffd75e') {
  const fontPx = 76;
  const padX = 42, padY = 26, h = 140;
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `700 ${fontPx}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  const textW = Math.ceil(probe.measureText(text).width);
  const w = Math.max(120, textW + padX * 2);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const r = 38;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(6, 14, w - 12, h - 28, r);
  else { ctx.rect(6, 14, w - 12, h - 28); }
  ctx.fillStyle = 'rgba(9,15,28,0.90)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.stroke();
  ctx.font = `700 ${fontPx}px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = accent;
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  const aspect = w / h;
  sp.scale.set(aspect, 1, 1);
  sp.renderOrder = 45;
  sp.userData.aspect = aspect;
  sp.userData.isLabel = true;
  return sp;
}

function makeHaloSprite(atomIndex, colorHex, mul = 1, phase = Math.random() * 6.28) {
  const mat = new THREE.SpriteMaterial({
    map: ringTex,
    color: colorHex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.renderOrder = 30;
  const rec = { sprite: sp, atomIndex, mul, phase, base: 1 };
  haloRecs.push(rec);
  return rec;
}
const haloRecs = [];

function disposeSprite(rec) {
  if (rec.sprite.parent) rec.sprite.parent.remove(rec.sprite);
  rec.sprite.material.dispose();
}
function unregisterHaloRecs(list) {
  for (const rec of list) {
    const i = haloRecs.indexOf(rec);
    if (i >= 0) haloRecs.splice(i, 1);
    disposeSprite(rec);
  }
}

/* hover halo */
const hoverHaloMat = new THREE.SpriteMaterial({
  map: ringTex, color: 0xe8fbff, transparent: true, opacity: 0.72, depthTest: false, depthWrite: false,
});
const hoverHaloSprite = new THREE.Sprite(hoverHaloMat);
hoverHaloSprite.renderOrder = 29;
hoverHaloSprite.visible = false;
hoverGroup.add(hoverHaloSprite);

/* ------------------------------ geometry helpers ------------------------------ */
const vecOf = (a) => new THREE.Vector3(a.x, a.y, a.z);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function formulaHTML(formula) {
  return String(formula).replace(/([A-Z][a-z]?)(\d+)/g, '$1<sub>$2</sub>');
}

function radiusForAtom(el, mode) {
  const info = elInfo(el);
  if (mode === 'spacefill') return info.vdw;
  if (mode === 'licorice') return LICORICE_RADIUS;
  return info.vdw * MODE_RADIUS_FACTOR;
}

function haloBaseFor(atomIndex) {
  const r = dispRadius[atomIndex] || 0.4;
  return Math.max(r * 1.98, 0.52) / 0.68;
}

function updateAllHaloScales() {
  for (const rec of haloRecs) {
    rec.base = haloBaseFor(rec.atomIndex) * rec.mul;
    rec.sprite.scale.set(rec.base, rec.base, 1);
  }
  if (hoveredAtom !== null) {
    const b = haloBaseFor(hoveredAtom) * 1.16;
    hoverHaloSprite.scale.set(b, b, 1);
  }
}

function perpOf(dir) {
  const ref = Math.abs(dir.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  return new THREE.Vector3().crossVectors(dir, ref).normalize();
}

/* append a cylinder (p1 -> p2) with flat vertex colour into a mesh buffer */
function addCylinder(buf, p1, p2, radius, colorHex, segments = 10) {
  const axis = p2.clone().sub(p1);
  const len = axis.length();
  if (len < 1e-6) return;
  const dir = axis.clone().multiplyScalar(1 / len);
  const ref = Math.abs(dir.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const u = new THREE.Vector3().crossVectors(dir, ref).normalize();
  const v = new THREE.Vector3().crossVectors(dir, u).normalize();
  const col = new THREE.Color(colorHex);
  const ring0 = [], ring1 = [];
  for (let i = 0; i < segments; i++) {
    const ang = (i / segments) * Math.PI * 2;
    const nx = Math.cos(ang), ny = Math.sin(ang);
    const off = new THREE.Vector3().addScaledVector(u, nx).addScaledVector(v, ny);
    ring0.push({ p: p1.clone().addScaledVector(off, radius), n: off });
    ring1.push({ p: p2.clone().addScaledVector(off, radius), n: off });
  }
  const pushV = (pt, n) => {
    buf.pos.push(pt.x, pt.y, pt.z);
    buf.nrm.push(n.x, n.y, n.z);
    buf.col.push(col.r, col.g, col.b);
  };
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments;
    const A0 = ring0[i], A1 = ring0[j], B0 = ring1[i], B1 = ring1[j];
    pushV(A0.p, A0.n); pushV(A1.p, A1.n); pushV(B1.p, B1.n);
    pushV(A0.p, A0.n); pushV(B1.p, B1.n); pushV(B0.p, B0.n);
  }
}

function bufferToGeometry(buf) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(buf.nrm, 3));
  if (buf.col && buf.col.length) g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
  return g;
}

function addDashes(buf, pA, pB, radius, colorHex, dashLen = 0.17, gap = 0.13) {
  const total = pA.distanceTo(pB);
  if (total < 1e-4) return;
  const dir = pB.clone().sub(pA).multiplyScalar(1 / total);
  const period = dashLen + gap;
  const count = Math.max(1, Math.floor(total / period));
  const used = count * period - gap;
  const start = Math.max(0, (total - used) / 2);
  for (let i = 0; i < count; i++) {
    const s0 = start + i * period;
    const s1 = Math.min(total, s0 + dashLen);
    if (s1 - s0 < 1e-3) continue;
    addCylinder(buf, pA.clone().addScaledVector(dir, s0), pA.clone().addScaledVector(dir, s1), radius, colorHex, 8);
  }
}

function newellNormal(pts) {
  let nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    nx += (p.y - q.y) * (p.z + q.z);
    ny += (p.z - q.z) * (p.x + q.x);
    nz += (p.x - q.x) * (p.y + q.y);
  }
  const n = new THREE.Vector3(nx, ny, nz);
  if (n.lengthSq() < 1e-10) return new THREE.Vector3(0, 0, 1);
  return n.normalize();
}

function disposeChildren(group) {
  const kids = [...group.children];
  for (const o of kids) {
    group.remove(o);
    o.traverse((c) => {
      if (c.geometry && !c.geometry.userData.shared) c.geometry.dispose();
      if (c.material) {
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        for (const m of mats) {
          if (m.map && !m.map.userData?.shared) m.map.dispose();
          m.dispose();
        }
      }
    });
  }
}

/* ------------------------------ molecule builders ------------------------------ */
let atomMeshes = [];      // InstancedMesh[]
let atomRef = [];         // per-atom {mesh, iid}
let bondMesh = null;
const bondMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.02 });
const licoriceMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.02 });
const hbMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
const dashMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true });
const sectorMaterial = new THREE.MeshBasicMaterial({
  color: 0xffd24a, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
});
const arcMaterial = new THREE.MeshBasicMaterial({ color: 0xffe07a, depthTest: false, depthWrite: false, transparent: true });
const ringFillMaterial = new THREE.MeshBasicMaterial({
  color: 0xffb224, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false,
  polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
});
const ringLineMaterial = new THREE.LineBasicMaterial({ color: 0xffc247, transparent: true, opacity: 0.88, depthWrite: false });
const surfaceMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x5c9df2, roughness: 0.20, metalness: 0.0, clearcoat: 1.0, clearcoatRoughness: 0.18,
  transparent: true, opacity: 0.21, side: THREE.DoubleSide, depthWrite: false,
});

function buildNeighborMap(mol) {
  const map = Array.from({ length: mol.atoms.length }, () => []);
  for (const b of mol.bonds) { map[b.a].push(b.b); map[b.b].push(b.a); }
  return map;
}

function buildAtoms(mol) {
  disposeChildren(atomGroup);
  atomMeshes = [];
  atomRef = new Array(mol.atoms.length);
  const groups = new Map();
  mol.atoms.forEach((a, i) => {
    if (!groups.has(a.el)) groups.set(a.el, []);
    groups.get(a.el).push(i);
  });
  for (const [el, ids] of groups) {
    const info = elInfo(el);
    const mat = new THREE.MeshPhysicalMaterial({
      color: info.color,
      roughness: el === 'H' ? 0.36 : 0.33,
      metalness: 0.02,
      clearcoat: 0.46,
      clearcoatRoughness: 0.32,
      sheen: 0.15,
      sheenColor: new THREE.Color(0xffffff),
      sheenRoughness: 0.6,
    });
    const mesh = new THREE.InstancedMesh(sphereGeo, mat, ids.length);
    mesh.frustumCulled = false;
    mesh.userData = { el, atomIds: ids };
    atomGroup.add(mesh);
    atomMeshes.push(mesh);
    ids.forEach((ai, iid) => { atomRef[ai] = { mesh, iid }; });
  }
}

const _m4 = new THREE.Matrix4();
const _q0 = new THREE.Quaternion();
const _s0 = new THREE.Vector3();

function updateAtomTransforms() {
  if (!currentMol) return;
  dispRadius = new Float32Array(currentMol.atoms.length);
  for (let i = 0; i < currentMol.atoms.length; i++) {
    const a = currentMol.atoms[i];
    const hidden = a.el === 'H' && !state.showH;
    const r = hidden ? 0 : radiusForAtom(a.el, state.mode);
    dispRadius[i] = r;
    _s0.set(r, r, r);
    _m4.compose(vecOf(a), _q0, _s0);
    const ref = atomRef[i];
    ref.mesh.setMatrixAt(ref.iid, _m4);
  }
  for (const mesh of atomMeshes) mesh.instanceMatrix.needsUpdate = true;
}

function ringBondOffsetDir(mol, bond, dir) {
  // prefer the plane of an aromatic ring this bond belongs to
  if (bond.aromatic) {
    for (const ri of mol.aromaticRings) {
      const ring = mol.rings[ri];
      const ia = ring.indexOf(bond.a), ib = ring.indexOf(bond.b);
      if (ia >= 0 && ib >= 0) {
        const pts = ring.map((ai) => vecOf(mol.atoms[ai]));
        const n = newellNormal(pts);
        const nextFromA = ring[(ia + 1) % ring.length] === bond.b;
        // edge direction as traversed by the ring loop (a->b or b->a) keeps cross(n, dir) pointing consistently inward
        const ringDir = nextFromA ? pts[ib].clone().sub(pts[ia]) : pts[ia].clone().sub(pts[ib]);
        const d = new THREE.Vector3().crossVectors(n, ringDir.normalize());
        if (d.lengthSq() > 1e-6) return d.normalize();
      }
    }
  }
  // neighbour geometry (keeps double bonds in the local plane / tangent plane)
  for (const end of [bond.a, bond.b]) {
    const other = end === bond.a ? bond.b : bond.a;
    const nb = neighborMap[end].find((x) => x !== other && !(mol.atoms[x].el === 'H' && !state.showH));
    if (nb !== undefined) {
      const w = vecOf(mol.atoms[nb]).sub(vecOf(mol.atoms[end]));
      const d = w.addScaledVector(dir, -w.dot(dir));
      if (d.lengthSq() > 0.03) return d.normalize();
    }
  }
  return perpOf(dir);
}

function buildBonds(mol) {
  if (bondMesh) {
    bondGroup.remove(bondMesh);
    bondMesh.geometry.dispose();
    bondMesh = null;
  }
  if (!mol || state.mode === 'spacefill') return;
  const buf = { pos: [], nrm: [], col: [] };
  const licorice = state.mode === 'licorice';
  for (const b of mol.bonds) {
    const A = mol.atoms[b.a], B = mol.atoms[b.b];
    if (!state.showH && (A.el === 'H' || B.el === 'H')) continue;
    const pA = vecOf(A), pB = vecOf(B);
    const axis = pB.clone().sub(pA);
    const len = axis.length();
    if (len < 1e-5) continue;
    const dir = axis.multiplyScalar(1 / len);
    const cA = elInfo(A.el).color, cB = elInfo(B.el).color;
    const pushSplit = (a, bb, r) => {
      const m = a.clone().add(bb).multiplyScalar(0.5);
      addCylinder(buf, a, m, r, cA);
      addCylinder(buf, m, bb, r, cB);
    };
    if (licorice) {
      pushSplit(pA, pB, LICORICE_RADIUS);
    } else if (b.aromatic) {
      const n = ringBondOffsetDir(mol, b, dir);
      pushSplit(pA.clone().addScaledVector(n, 0.142), pB.clone().addScaledVector(n, 0.142), 0.060);
      pushSplit(pA, pB, 0.126);
    } else if (b.order === 2) {
      const n = ringBondOffsetDir(mol, b, dir);
      for (const s of [-1, 1]) {
        pushSplit(pA.clone().addScaledVector(n, s * 0.108), pB.clone().addScaledVector(n, s * 0.108), 0.084);
      }
    } else if (b.order === 3) {
      const n = ringBondOffsetDir(mol, b, dir);
      for (const s of [-1, 0, 1]) {
        pushSplit(pA.clone().addScaledVector(n, s * 0.146), pB.clone().addScaledVector(n, s * 0.146), 0.070);
      }
    } else {
      pushSplit(pA, pB, 0.134);
    }
  }
  if (!buf.pos.length) return;
  const geo = bufferToGeometry(buf);
  bondMesh = new THREE.Mesh(geo, licorice ? licoriceMaterial : bondMaterial);
  bondGroup.add(bondMesh);
}

function thickScale() {
  return clamp(fitRadius / 5.8, 0.85, 2.25);
}

function buildHbonds(mol) {
  disposeChildren(hbGroup);
  if (!mol || !mol.hbonds || !mol.hbonds.length) return;
  const buf = { pos: [], nrm: [], col: [] };
  const radius = 0.042 * thickScale();
  for (const h of mol.hbonds) {
    const pA = vecOf(mol.atoms[h.a]), pB = vecOf(mol.atoms[h.b]);
    addDashes(buf, pA, pB, radius, 0xff4d6d, 0.17, 0.13);
  }
  if (!buf.pos.length) return;
  const mesh = new THREE.Mesh(bufferToGeometry(buf), hbMaterial);
  mesh.renderOrder = 3;
  hbGroup.add(mesh);
}

function buildRings(mol) {
  disposeChildren(ringGroup);
  if (!mol || !mol.aromaticRings || !mol.aromaticRings.length) return;
  // dense fullerene cage: 32 fused rings would stack into a heavy tint, keep the wash faint
  const dense = mol.aromaticRings.length > 20;
  ringFillMaterial.opacity = dense ? 0.055 : 0.15;
  ringLineMaterial.opacity = dense ? 0.62 : 0.88;
  const fillBuf = { pos: [], nrm: [], col: [] };
  const linePos = [];
  for (const ri of mol.aromaticRings) {
    const ring = mol.rings[ri];
    if (!ring || ring.length < 3) continue;
    const pts = ring.map((ai) => vecOf(mol.atoms[ai]));
    const centroid = new THREE.Vector3();
    for (const p of pts) centroid.add(p);
    centroid.multiplyScalar(1 / pts.length);
    const nrm = newellNormal(pts);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      for (const v of [centroid, p, q]) {
        fillBuf.pos.push(v.x, v.y, v.z);
        fillBuf.nrm.push(nrm.x, nrm.y, nrm.z);
        fillBuf.col.push(1, 1, 1);
      }
      linePos.push(p.x, p.y, p.z, q.x, q.y, q.z);
    }
  }
  const fillGeo = bufferToGeometry(fillBuf);
  const fillMesh = new THREE.Mesh(fillGeo, ringFillMaterial);
  fillMesh.renderOrder = 4;
  ringGroup.add(fillMesh);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  const lines = new THREE.LineSegments(lineGeo, ringLineMaterial);
  lines.renderOrder = 5;
  ringGroup.add(lines);
}

/* ------------------------------ translucent molecular envelope (surface nets) ------------------------------ */
function buildSurfaceGeometry(mol) {
  const atoms = mol.atoms.filter((a) => state.showH || a.el !== 'H');
  const pad = 1.0;
  const lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9);
  for (const a of atoms) {
    const r = elInfo(a.el).vdw * 1.04 + pad;
    lo.x = Math.min(lo.x, a.x - r); lo.y = Math.min(lo.y, a.y - r); lo.z = Math.min(lo.z, a.z - r);
    hi.x = Math.max(hi.x, a.x + r); hi.y = Math.max(hi.y, a.y + r); hi.z = Math.max(hi.z, a.z + r);
  }
  const maxSpan = Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z);
  const h = clamp(maxSpan / 54, 0.26, 0.62);
  const border = 2;
  const ox = lo.x - border * h, oy = lo.y - border * h, oz = lo.z - border * h;
  const nx = Math.ceil((hi.x - ox) / h) + 1 + border;
  const ny = Math.ceil((hi.y - oy) / h) + 1 + border;
  const nz = Math.ceil((hi.z - oz) / h) + 1 + border;
  const idx = (i, j, k) => (k * ny + j) * nx + i;
  const field = new Float32Array(nx * ny * nz).fill(1e6);
  const K = 0.55;

  for (const a of atoms) {
    const r = elInfo(a.el).vdw * 1.04;
    const infl = r + 2.3 * K;
    const i0 = Math.max(0, Math.floor((a.x - infl - ox) / h));
    const i1 = Math.min(nx - 1, Math.ceil((a.x + infl - ox) / h));
    const j0 = Math.max(0, Math.floor((a.y - infl - oy) / h));
    const j1 = Math.min(ny - 1, Math.ceil((a.y + infl - oy) / h));
    const k0 = Math.max(0, Math.floor((a.z - infl - oz) / h));
    const k1 = Math.min(nz - 1, Math.ceil((a.z + infl - oz) / h));
    for (let k = k0; k <= k1; k++) {
      const dz = oz + k * h - a.z;
      for (let j = j0; j <= j1; j++) {
        const dy = oy + j * h - a.y;
        const dyz = dy * dy + dz * dz;
        if (dyz > infl * infl) continue;
        for (let i = i0; i <= i1; i++) {
          const dx = ox + i * h - a.x;
          const d2 = dx * dx + dyz;
          if (d2 > infl * infl) continue;
          const d = Math.sqrt(d2) - r;
          const id = idx(i, j, k);
          const cur = field[id];
          if (cur > 1e5) { field[id] = d; continue; }
          const hh = clamp(0.5 + 0.5 * (d - cur) / K, 0, 1);
          field[id] = d * (1 - hh) + cur * hh - K * hh * (1 - hh);
        }
      }
    }
  }

  function sample(x, y, z) {
    let fx = (x - ox) / h, fy = (y - oy) / h, fz = (z - oz) / h;
    fx = clamp(fx, 0, nx - 1.0001); fy = clamp(fy, 0, ny - 1.0001); fz = clamp(fz, 0, nz - 1.0001);
    const i = Math.floor(fx), j = Math.floor(fy), k = Math.floor(fz);
    const tx = fx - i, ty = fy - j, tz = fz - k;
    const c000 = field[idx(i, j, k)], c100 = field[idx(i + 1, j, k)];
    const c010 = field[idx(i, j + 1, k)], c110 = field[idx(i + 1, j + 1, k)];
    const c001 = field[idx(i, j, k + 1)], c101 = field[idx(i + 1, j, k + 1)];
    const c011 = field[idx(i, j + 1, k + 1)], c111 = field[idx(i + 1, j + 1, k + 1)];
    const x00 = c000 + (c100 - c000) * tx, x10 = c010 + (c110 - c010) * tx;
    const x01 = c001 + (c101 - c001) * tx, x11 = c011 + (c111 - c011) * tx;
    const y0 = x00 + (x10 - x00) * ty, y1 = x01 + (x11 - x01) * ty;
    return y0 + (y1 - y0) * tz;
  }

  const cx = nx - 1, cy = ny - 1, cz = nz - 1;
  const cellVert = new Int32Array(cx * cy * cz).fill(-1);
  const cidx = (i, j, k) => (k * cy + j) * cx + i;
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const positions = [];
  for (let k = 0; k < cz; k++) {
    for (let j = 0; j < cy; j++) {
      for (let i = 0; i < cx; i++) {
        let neg = 0;
        const v = new Float32Array(8);
        for (let c = 0; c < 8; c++) {
          const val = field[idx(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))];
          v[c] = val;
          if (val < 0) neg++;
        }
        if (neg === 0 || neg === 8) continue;
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        for (const [a, b] of edges) {
          if ((v[a] < 0) === (v[b] < 0)) continue;
          const t = v[a] / (v[a] - v[b]);
          const ax = a & 1, ay = (a >> 1) & 1, az = (a >> 2) & 1;
          const bx = b & 1, by = (b >> 1) & 1, bz = (b >> 2) & 1;
          sx += i + ax + t * (bx - ax);
          sy += j + ay + t * (by - ay);
          sz += k + az + t * (bz - az);
          cnt++;
        }
        if (!cnt) continue;
        const X = ox + (sx / cnt) * h, Y = oy + (sy / cnt) * h, Z = oz + (sz / cnt) * h;
        const vid = positions.length / 3;
        positions.push(X, Y, Z);
        cellVert[cidx(i, j, k)] = vid;
      }
    }
  }
  const indices = [];
  const quad = (v0, v1, v2, v3) => {
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
    indices.push(v0, v1, v2, v0, v2, v3);
  };
  // x-directed edges
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = field[idx(i, j, k)], b = field[idx(i + 1, j, k)];
    if ((a < 0) === (b < 0)) continue;
    quad(cellVert[cidx(i, j - 1, k - 1)], cellVert[cidx(i, j, k - 1)], cellVert[cidx(i, j, k)], cellVert[cidx(i, j - 1, k)]);
  }
  // y-directed edges
  for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = field[idx(i, j, k)], b = field[idx(i, j + 1, k)];
    if ((a < 0) === (b < 0)) continue;
    quad(cellVert[cidx(i - 1, j, k - 1)], cellVert[cidx(i - 1, j, k)], cellVert[cidx(i, j, k)], cellVert[cidx(i, j, k - 1)]);
  }
  // z-directed edges
  for (let k = 0; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = field[idx(i, j, k)], b = field[idx(i, j, k + 1)];
    if ((a < 0) === (b < 0)) continue;
    quad(cellVert[cidx(i - 1, j - 1, k)], cellVert[cidx(i, j - 1, k)], cellVert[cidx(i, j, k)], cellVert[cidx(i - 1, j, k)]);
  }
  // Orient every triangle so its normal points outward (field f > 0 outside), then smooth normals across shared vertices
  const ge = h * 0.55;
  const gradAt = (x, y, z) => [
    sample(x + ge, y, z) - sample(x - ge, y, z),
    sample(x, y + ge, z) - sample(x, y - ge, z),
    sample(x, y, z + ge) - sample(x, y, z - ge),
  ];
  const _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _pc = new THREE.Vector3();
  const _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _fn = new THREE.Vector3(), _ctr = new THREE.Vector3();
  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t], i1 = indices[t + 1], i2 = indices[t + 2];
    _pa.fromArray(positions, i0 * 3); _pb.fromArray(positions, i1 * 3); _pc.fromArray(positions, i2 * 3);
    _ab.subVectors(_pb, _pa); _ac.subVectors(_pc, _pa); _fn.crossVectors(_ab, _ac);
    _ctr.copy(_pa).add(_pb).add(_pc).multiplyScalar(1 / 3);
    const gr = gradAt(_ctr.x, _ctr.y, _ctr.z);
    if (_fn.x * gr[0] + _fn.y * gr[1] + _fn.z * gr[2] < 0) {
      indices[t + 1] = i2; indices[t + 2] = i1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.userData.stats = { verts: positions.length / 3, tris: indices.length / 3, nx, ny, nz, h };
  return geo;
}

function ensureSurface() {
  if (!currentMol) return;
  const key = `${currentMol.id}|${state.showH}`;
  if (surfaceMesh && surfaceKey === key) { surfaceMesh.visible = true; return; }
  hideSurface(true);
  const geo = buildSurfaceGeometry(currentMol);
  surfaceMesh = new THREE.Mesh(geo, surfaceMaterial);
  surfaceMesh.renderOrder = 1;
  surfaceKey = key;
  moleculeRoot.add(surfaceMesh);
}

function hideSurface(dispose = false) {
  if (!surfaceMesh) return;
  surfaceMesh.visible = false;
  if (dispose) {
    moleculeRoot.remove(surfaceMesh);
    surfaceMesh.geometry.dispose();
    surfaceMesh = null;
    surfaceKey = '';
  }
}

/* ------------------------------ UI: sidebar / info card ------------------------------ */
function buildSidebar() {
  const el = $('#molList');
  el.innerHTML = MOLS.map((m, i) => `
    <button type="button" class="mol-item" data-mol-id="${m.id}" title="${m.name} · ${m.nameEn}">
      <span class="mol-idx">${String(i + 1).padStart(2, '0')}</span>
      <span class="mol-meta">
        <span class="mol-name-row"><span class="mol-name">${m.name}</span><span class="mol-en">${m.nameEn}</span></span>
        <span class="mol-sub">
          <span class="mol-formula">${formulaHTML(m.formula)}</span>
          <span class="mol-mass">${m.molarMass.toFixed(2)} g/mol</span>
        </span>
      </span>
    </button>`).join('');
  el.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-mol-id]');
    if (!btn) return;
    const idx = MOLS.findIndex((m) => m.id === btn.dataset.molId);
    if (idx >= 0 && idx !== state.molIndex) loadMolecule(idx);
  });
}

function updateActiveMolItem() {
  document.querySelectorAll('[data-mol-id]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.molId === currentMol?.id);
  });
}

function updateInfoCard(mol) {
  const idx = state.molIndex;
  $('#badgeEyebrow').textContent = `MOLECULE ${String(idx + 1).padStart(2, '0')} / ${String(MOLS.length).padStart(2, '0')}`;
  $('#badgeName').textContent = mol.name;
  $('#badgeEn').textContent = mol.nameEn;
  $('#badgeFormula').innerHTML = formulaHTML(mol.formula);

  $('#infoName').textContent = mol.name;
  $('#infoEn').textContent = mol.nameEn;
  $('#infoFormula').innerHTML = formulaHTML(mol.formula);
  $('#infoMass').textContent = mol.molarMass.toFixed(2);
  $('#infoAtoms').textContent = String(mol.atoms.length);
  $('#infoBonds').textContent = String(mol.bonds.length);
  $('#infoHbRings').textContent = `${mol.hbonds.length} / ${mol.rings.length}`;

  // composition bar + legend
  const counts = {};
  for (const a of mol.atoms) counts[a.el] = (counts[a.el] || 0) + 1;
  const present = ELEMENT_ORDER.filter((e) => counts[e]);
  const compBar = $('#compBar');
  compBar.innerHTML = present.map((e) => {
    const pct = (counts[e] / mol.atoms.length) * 100;
    return `<span class="comp-seg" style="flex:${pct.toFixed(2)} 0 0;background:${elInfo(e).hue}" title="${e} × ${counts[e]}"></span>`;
  }).join('');
  $('#compLegend').innerHTML = present.map((e) => {
    const c = elInfo(e).color.toString(16).padStart(6, '0');
    return `<span><i style="background:#${c}"></i>${e} × ${counts[e]}</span>`;
  }).join('');

  const facts = Object.values(mol.facts || {}).filter(Boolean);
  $('#infoFacts').innerHTML = facts.map((f) => `<span class="fact-chip">${f}</span>`).join('');
  $('#infoDesc').textContent = mol.description;

  const seqBox = $('#dnaSeq');
  if (mol.id === 'dna' && mol.seq) {
    const compMap = { A: 'T', T: 'A', G: 'C', C: 'G' };
    const comp = mol.seq.split('').map((ch) => compMap[ch] || '·').join('');
    seqBox.hidden = false;
    seqBox.innerHTML = `<b>链 1</b>&nbsp; 5′-${mol.seq}-3′<br><b>链 2</b>&nbsp; 3′-${comp}-5′<br><span>${mol.bp} bp · 每对碱基旋转 ${mol.twist}° · 上升 ${mol.rise} Å</span>`;
  } else {
    seqBox.hidden = true;
    seqBox.innerHTML = '';
  }

  $('#legendItems').innerHTML = present.map((e) => {
    const c = elInfo(e).color.toString(16).padStart(6, '0');
    const dark = elInfo(e).darkText ? 'color:#1b2436;text-shadow:none' : '';
    return `<span class="legend-item" title="范德华半径 ${elInfo(e).vdw.toFixed(2)} Å"><span class="legend-dot" style="background:#${c};${dark}">${e}</span>${elInfo(e).cn}<small>r=${elInfo(e).vdw.toFixed(2)}Å</small></span>`;
  }).join('');
}

/* ------------------------------ camera fitting ------------------------------ */
function computeFitRadius(mol, mode) {
  let r = 0;
  for (const a of mol.atoms) {
    const rad = mode === 'surface' ? elInfo(a.el).vdw + 0.55 : radiusForAtom(a.el, mode);
    r = Math.max(r, Math.hypot(a.x, a.y, a.z) + rad);
  }
  return r * 1.015;
}

function distForRadius(R) {
  const fovV = THREE.MathUtils.degToRad(camera.fov);
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * camera.aspect);
  return (R / Math.sin(Math.min(fovV, fovH) / 2)) * 1.58;
}

function startCamAnim(toPos, toTarget, dur = 0.72) {
  camAnim = {
    fromPos: camera.position.clone(),
    fromTarget: controls.target.clone(),
    toPos: toPos.clone(),
    toTarget: toTarget.clone(),
    t: 0,
    dur,
  };
}

function fitCamera(dirVec = null, animate = true) {
  if (!currentMol) return;
  fitRadius = computeFitRadius(currentMol, state.mode);
  const dist = distForRadius(fitRadius);
  let dir;
  if (dirVec) dir = new THREE.Vector3(...dirVec);
  else {
    dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-6) dir = new THREE.Vector3(0.3, 0.32, 1);
  }
  dir.normalize();
  const target = dirVec ? new THREE.Vector3(0, 0, 0) : controls.target.clone();
  const toPos = target.clone().addScaledVector(dir, dist);
  controls.minDistance = dist * 0.2;
  controls.maxDistance = dist * 3.6;
  if (animate) startCamAnim(toPos, target);
  else {
    camera.position.copy(toPos);
    controls.target.copy(target);
    controls.update();
  }
}

/* ------------------------------ molecule loading ------------------------------ */
function loadMolecule(index) {
  const mol = MOLS[index];
  if (!mol) return;
  camAnim = null;
  hoveredAtom = null;
  setHover(null);
  cancelPending();
  clearAllMeasurements();
  hideSurface(true);
  disposeChildren(atomGroup);
  disposeChildren(bondGroup);
  disposeChildren(hbGroup);
  disposeChildren(ringGroup);
  atomMeshes = [];
  atomRef = [];
  bondMesh = null;

  currentMol = mol;
  state.molIndex = index;
  neighborMap = buildNeighborMap(mol);
  moleculeRoot.rotation.set(0, 0, 0);
  if (mol.id === 'dna') moleculeRoot.rotation.x = -Math.PI / 2;

  buildAtoms(mol);
  updateAtomTransforms();
  buildBonds(mol);
  buildHbonds(mol);
  buildRings(mol);
  if (state.mode === 'surface') ensureSurface();
  applyLayerVisibility();
  fitCamera(MOL_VIEW[mol.id] || [0.3, 0.34, 1], true);
  updateInfoCard(mol);
  updateActiveMolItem();
  updateMeasureHint();
  updateMeasureList();
}

function applyLayerVisibility() {
  hbGroup.visible = !!(currentMol && currentMol.hbonds.length && state.showHbonds);
  ringGroup.visible = !!(currentMol && currentMol.aromaticRings.length && state.showRings);
  bondGroup.visible = state.mode !== 'spacefill';
  if (surfaceMesh) surfaceMesh.visible = state.mode === 'surface';
}

/* ------------------------------ interaction: modes / toggles ------------------------------ */
function setMode(mode) {
  if (!MODES.includes(mode) || mode === state.mode) return;
  state.mode = mode;
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === mode));
  if (!currentMol) return;
  updateAtomTransforms();
  buildBonds(currentMol);
  if (mode === 'surface') ensureSurface(); else hideSurface(false);
  applyLayerVisibility();
  updateAllHaloScales();
  fitCamera(null, true);
}

function setTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = state.theme;
  document.querySelectorAll('[data-theme-btn]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.themeBtn === state.theme);
  });
  if (state.theme === 'dark') {
    surfaceMaterial.color.setHex(0x66acff);
    surfaceMaterial.opacity = 0.27;
    hemiLight.intensity = 0.72;
  } else {
    surfaceMaterial.color.setHex(0x5c9df2);
    surfaceMaterial.opacity = 0.21;
    hemiLight.intensity = 0.90;
  }
}

function setShowH(v) {
  state.showH = !!v;
  $('#btn-h').classList.toggle('is-active', state.showH);
  $('#btn-h').setAttribute('aria-pressed', String(state.showH));
  if (!currentMol) return;
  if (!state.showH) {
    // drop measurements that reference a hydrogen
    for (const m of [...state.measurements]) {
      if (m.atoms.some((i) => currentMol.atoms[i].el === 'H')) removeMeasurement(m.id);
    }
    if (state.pending.some((i) => currentMol.atoms[i].el === 'H')) cancelPending();
  }
  updateAtomTransforms();
  buildBonds(currentMol);
  if (state.mode === 'surface') ensureSurface(); else hideSurface(true);
  updateAllHaloScales();
}

function setShowHbonds(v) {
  state.showHbonds = !!v;
  $('#btn-hb').classList.toggle('is-active', state.showHbonds);
  $('#btn-hb').setAttribute('aria-pressed', String(state.showHbonds));
  applyLayerVisibility();
}

function setShowRings(v) {
  state.showRings = !!v;
  $('#btn-ring').classList.toggle('is-active', state.showRings);
  $('#btn-ring').setAttribute('aria-pressed', String(state.showRings));
  applyLayerVisibility();
}

function setAutoRotate(v) {
  const was = state.autoRotate;
  state.autoRotate = !!v;
  controls.autoRotate = state.autoRotate;
  if (was && !state.autoRotate) {
    // flush residual OrbitControls damping momentum so auto-rotation stops right away
    controls.enableDamping = false;
    controls.update(0);
    controls.enableDamping = true;
  }
  $('#btn-auto').classList.toggle('is-active', state.autoRotate);
  $('#btn-auto').setAttribute('aria-pressed', String(state.autoRotate));
}

/* ------------------------------ measurements ------------------------------ */
const MEASURE_ICONS = {
  distance: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="17" r="2.4" fill="currentColor" stroke="none"/><circle cx="19" cy="7" r="2.4" fill="currentColor" stroke="none"/><path d="M8 15 16 9" stroke-dasharray="1.5 3"/></svg>',
  angle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4.5 18.5 12 7l7.5 11.5"/><circle cx="12" cy="7" r="2.2" fill="currentColor" stroke="none"/></svg>',
};

function atomTag(i) {
  const a = currentMol.atoms[i];
  if (a.res && a.name) return `${a.res}·${a.name}`;
  return `${a.el}${i + 1}`;
}

function labelHeight() {
  return clamp(0.115 * fitRadius, 0.46, 2.85);
}

function addPendingHalo(atomIndex) {
  const rec = makeHaloSprite(atomIndex, 0x53ecff, 1);
  pendingGroup.add(rec.sprite);
  rec.base = haloBaseFor(atomIndex);
  rec.sprite.scale.set(rec.base, rec.base, 1);
  return rec;
}

let pendingRecs = [];
function updateClearBtn() {
  clearBtn.disabled = !(state.measurements.length > 0 || state.pending.length > 0);
}
function cancelPending() {
  if (pendingRecs.length) unregisterHaloRecs(pendingRecs);
  pendingRecs = [];
  state.pending = [];
  updateMeasureHint();
  updateClearBtn();
}

function clearAllMeasurements() {
  for (const rec of state.measurements) {
    measurementGroup.remove(rec.group);
    disposeChildren(rec.group);
    measurementGroup.remove(rec.group);
    if (rec.halos && rec.halos.length) unregisterHaloRecs(rec.halos);
  }
  state.measurements = [];
  updateMeasureList();
  updateMeasureHint();
}

function removeMeasurement(id) {
  const i = state.measurements.findIndex((m) => m.id === id);
  if (i < 0) return;
  const rec = state.measurements[i];
  measurementGroup.remove(rec.group);
  disposeChildren(rec.group);
  if (rec.halos && rec.halos.length) unregisterHaloRecs(rec.halos);
  state.measurements.splice(i, 1);
  updateMeasureList();
  updateMeasureHint();
}

function updateMeasureHint() {
  const mm = state.measureMode;
  if (!mm) { measureHintEl.hidden = true; return; }
  measureHintEl.hidden = false;
  if (mm === 'distance') {
    measureHintText.textContent = `距离测量 · 依次点击 2 个原子（已选 ${state.pending.length}/2）`;
  } else {
    measureHintText.textContent = `键角测量 · 依次点击 A、B、C 三个原子，B 为顶点（已选 ${state.pending.length}/3）`;
  }
}

function updateMeasureList() {
  const hasAny = state.measurements.length > 0;
  updateClearBtn();
  if (!hasAny) {
    measureListEl.innerHTML = `<div class="measure-empty">尚未测量 —— 选择「距离测量」或「键角测量」，然后在三维模型中依次点击原子。</div>`;
    return;
  }
  measureListEl.innerHTML = state.measurements.map((m) => {
    const val = m.type === 'distance' ? m.value.toFixed(3) : m.value.toFixed(1);
    const unit = m.type === 'distance' ? 'Å' : '°';
    return `<div class="measure-item" data-mid="${m.id}">
      <span class="measure-type">${MEASURE_ICONS[m.type]}</span>
      <div class="measure-body">
        <div class="measure-atoms">${m.label}</div>
        <div class="measure-val">${val}<em>${unit}</em></div>
      </div>
      <button type="button" class="measure-del" data-del="${m.id}" title="删除此测量" aria-label="删除此测量">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </div>`;
  }).join('');
}

function buildDistanceVisualInto(group, ia, ib, value) {
  const pA = vecOf(currentMol.atoms[ia]);
  const pB = vecOf(currentMol.atoms[ib]);
  const buf = { pos: [], nrm: [], col: [] };
  addDashes(buf, pA, pB, 0.062 * thickScale(), 0xffd24a, 0.19, 0.13);
  const dashes = new THREE.Mesh(bufferToGeometry(buf), dashMaterial);
  dashes.renderOrder = 10;
  group.add(dashes);

  const labelH = labelHeight();
  const label = makeLabelSprite(`${value.toFixed(3)} Å`, '#ffd75e');
  label.scale.set(labelH * label.userData.aspect, labelH, 1);
  const mid = pA.clone().add(pB).multiplyScalar(0.5);
  const dir = pB.clone().sub(pA).normalize();
  let perp = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 0, 1));
  if (perp.lengthSq() < 0.08) perp.crossVectors(dir, new THREE.Vector3(0, 1, 0));
  if (perp.lengthSq() < 0.08) perp.crossVectors(dir, new THREE.Vector3(1, 0, 0));
  perp.normalize().multiplyScalar(labelH * 0.52);
  label.position.copy(mid).add(perp);
  group.add(label);
}

function buildAngleVisualInto(group, ia, ib, ic, angleDeg) {
  const B = vecOf(currentMol.atoms[ib]);
  const A = vecOf(currentMol.atoms[ia]);
  const C = vecOf(currentMol.atoms[ic]);
  const e1 = A.clone().sub(B), e2 = C.clone().sub(B);
  const d1 = e1.length(), d2 = e2.length();
  e1.normalize(); e2.normalize();
  const n = new THREE.Vector3().crossVectors(e1, e2);
  if (n.lengthSq() < 1e-8) {
    n.copy(perpOf(e1));
  }
  n.normalize();
  const theta = (angleDeg * Math.PI) / 180;
  const thick = thickScale();
  const arcR = clamp(0.60 * Math.min(d1, d2), 0.42, 2.7);
  const tubeR = 0.05 * thick;
  const segs = 40;
  const arcDirs = [], arcPts = [];
  for (let i = 0; i <= segs; i++) {
    const d = e1.clone().applyAxisAngle(n, theta * (i / segs));
    arcDirs.push(d);
    arcPts.push(B.clone().addScaledVector(d, arcR));
  }

  // sector fan (vertex B)
  const fan = [];
  for (let i = 0; i < segs; i++) {
    const p1 = B.clone().addScaledVector(arcDirs[i], arcR);
    const p2 = B.clone().addScaledVector(arcDirs[i + 1], arcR);
    fan.push(B.x, B.y, B.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
  }
  const fanGeo = new THREE.BufferGeometry();
  fanGeo.setAttribute('position', new THREE.Float32BufferAttribute(fan, 3));
  fanGeo.computeVertexNormals();
  const fanMesh = new THREE.Mesh(fanGeo, sectorMaterial);
  fanMesh.renderOrder = 9;
  group.add(fanMesh);

  // arc tube
  const curve = new THREE.CatmullRomCurve3(arcPts);
  const arcGeo = new THREE.TubeGeometry(curve, 48, tubeR, 6, false);
  const arcMesh = new THREE.Mesh(arcGeo, arcMaterial);
  arcMesh.renderOrder = 11;
  group.add(arcMesh);

  // two radius arms B -> arc ends
  const rayBuf = { pos: [], nrm: [], col: [] };
  addCylinder(rayBuf, B.clone(), arcPts[0], tubeR * 0.85, 0xffd24a, 8);
  addCylinder(rayBuf, B.clone(), arcPts[arcPts.length - 1], tubeR * 0.85, 0xffd24a, 8);
  const rays = new THREE.Mesh(bufferToGeometry(rayBuf), arcMaterial);
  rays.renderOrder = 10;
  group.add(rays);

  // label along bisector
  const labelH = labelHeight() * 0.94;
  const label = makeLabelSprite(`${angleDeg.toFixed(1)}°`, '#ffe07a');
  label.scale.set(labelH * label.userData.aspect, labelH, 1);
  let bis = e1.clone().add(e2);
  if (bis.lengthSq() < 0.04) bis.copy(n).cross(e1);
  bis.normalize();
  label.position.copy(B).addScaledVector(bis, arcR * 1.58);
  group.add(label);
}

function addMeasurement(type, atoms) {
  const P = atoms.map((i) => vecOf(currentMol.atoms[i]));
  let value;
  if (type === 'distance') {
    value = P[0].distanceTo(P[1]);
  } else {
    const v1 = P[0].clone().sub(P[1]);
    const v2 = P[2].clone().sub(P[1]);
    const cosA = clamp(v1.dot(v2) / (v1.length() * v2.length() + 1e-12), -1, 1);
    value = (Math.acos(cosA) * 180) / Math.PI;
  }
  const group = new THREE.Group();
  const halos = [];
  atoms.forEach((ai, k) => {
    const isVertex = type === 'angle' && k === 1;
    const rec = makeHaloSprite(ai, isVertex ? 0xffc94a : 0x53ecff, isVertex ? 1.16 : 1);
    group.add(rec.sprite);
    rec.base = haloBaseFor(ai) * rec.mul;
    rec.sprite.scale.set(rec.base, rec.base, 1);
    halos.push(rec);
  });
  if (type === 'distance') buildDistanceVisualInto(group, atoms[0], atoms[1], value);
  else buildAngleVisualInto(group, atoms[0], atoms[1], atoms[2], value);
  measurementGroup.add(group);

  const tagStr = atoms.map(atomTag);
  const label = type === 'distance' ? `${tagStr[0]} – ${tagStr[1]}` : `${tagStr[0]}–${tagStr[1]}–${tagStr[2]}`;
  const rec = { id: state.nextId++, type, atoms: [...atoms], value, group, halos, label };
  state.measurements.push(rec);
  updateMeasureList();
  updateMeasureHint();
  return rec;
}

function selectAtom(i) {
  if (!state.measureMode || !currentMol) return;
  if (i == null || i < 0 || i >= currentMol.atoms.length) return;
  if (state.pending.includes(i)) return;
  const need = state.measureMode === 'distance' ? 2 : 3;
  state.pending.push(i);
  pendingRecs.push(addPendingHalo(i));
  if (state.pending.length >= need) {
    const atoms = state.pending.slice(0, need);
    unregisterHaloRecs(pendingRecs);
    pendingRecs = [];
    state.pending = [];
    addMeasurement(state.measureMode, atoms);
  }
  updateMeasureHint();
  updateClearBtn();
}

function setMeasureMode(mode) {
  const next = mode === 'distance' || mode === 'angle' ? mode : null;
  if (state.measureMode === next) {
    // clicking active tool toggles it off
    if (next) state.measureMode = null;
  } else {
    state.measureMode = next;
  }
  if (state.pending.length) cancelPending();
  document.querySelectorAll('[data-measure]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.measure === state.measureMode);
  });
  canvas.style.cursor = state.measureMode ? 'crosshair' : '';
  updateMeasureHint();
}

/* ------------------------------ pointer picking / hover tooltip ------------------------------ */
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let pointerInside = false;
let pointerClient = { x: 0, y: 0 };
let dragStart = null;

function setPointerFromEvent(e) {
  const r = canvas.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  pointerClient = { x: e.clientX, y: e.clientY };
}

function pickAtNdc() {
  if (!currentMol) return null;
  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(atomMeshes, false);
  for (const hit of hits) {
    const { atomIds } = hit.object.userData;
    const ai = atomIds[hit.instanceId];
    if (ai === undefined) continue;
    if (currentMol.atoms[ai].el === 'H' && !state.showH) continue;
    return ai;
  }
  return null;
}

function setHover(ai) {
  if (ai === hoveredAtom) {
    if (ai !== null) positionTooltip();
    return;
  }
  hoveredAtom = ai;
  if (ai === null || !currentMol) {
    hoverHaloSprite.visible = false;
    tooltipEl.classList.remove('is-visible');
    tooltipEl.hidden = true;
    return;
  }
  const a = currentMol.atoms[ai];
  const info = elInfo(a.el);
  hoverHaloSprite.visible = true;
  const p = vecOf(a);
  hoverHaloSprite.position.copy(p);
  const b = haloBaseFor(ai) * 1.16;
  hoverHaloSprite.scale.set(b, b, 1);

  ttSw.textContent = a.el;
  ttSw.style.background = info.hue;
  ttSw.style.color = info.darkText ? '#162033' : '#ffffff';
  ttMain.textContent = `${info.cn} · ${a.el}`;
  let sub = '';
  if (a.res) {
    const strandPart = a.strand == null ? '' : ` · 链 ${a.strand}`;
    if (a.res.startsWith('P')) sub = `${a.res} 磷酸基团${strandPart}`;
    else sub = `${a.res}${strandPart}${a.name ? ' · ' + a.name : ''}`;
  }
  ttSub.textContent = sub ? `· ${sub}` : '';
  tooltipEl.hidden = false;
  tooltipEl.classList.add('is-visible');
  positionTooltip();
}

function positionTooltip() {
  const sr = stageEl.getBoundingClientRect();
  let x = pointerClient.x - sr.left;
  let y = pointerClient.y - sr.top;
  const tw = tooltipEl.offsetWidth || 150, th = tooltipEl.offsetHeight || 32;
  if (x + tw + 26 > sr.width) x = x - tw - 28;
  y = clamp(y, th / 2 + 10, sr.height - th / 2 - 80);
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
}

function hideTooltip() {
  hoveredAtom = null;
  hoverHaloSprite.visible = false;
  tooltipEl.classList.remove('is-visible');
  tooltipEl.hidden = true;
}

canvas.addEventListener('pointerdown', (e) => {
  dragStart = { x: e.clientX, y: e.clientY, moved: false, button: e.button };
  camAnim = null;
});
canvas.addEventListener('pointermove', (e) => {
  setPointerFromEvent(e);
  pointerInside = true;
  if (dragStart && !dragStart.moved && Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 4) {
    dragStart.moved = true;
    hideTooltip();
  }
});
canvas.addEventListener('pointerup', (e) => {
  const ds = dragStart;
  dragStart = null;
  if (!ds) return;
  if (!ds.moved && ds.button === 0 && state.measureMode) {
    setPointerFromEvent(e);
    const ai = pickAtNdc();
    if (ai !== null) selectAtom(ai);
  }
});
canvas.addEventListener('pointerleave', () => {
  pointerInside = false;
  dragStart = null;
  hideTooltip();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (state.pending.length) cancelPending();
    else if (state.measureMode) setMeasureMode(state.measureMode); // toggles off
  }
});

/* ------------------------------ PNG export ------------------------------ */
function exportPNG({ transparent = true, scale = 2, download = true } = {}) {
  if (!currentMol) return null;
  hideTooltip();
  const cssW = Math.max(1, Math.round(canvas.clientWidth));
  const cssH = Math.max(1, Math.round(canvas.clientHeight));
  // cap output size (longest side <= 3600px)
  let s = scale;
  const maxSide = Math.max(cssW, cssH) * s;
  if (maxSide > 3600) s = 3600 / Math.max(cssW, cssH);
  const outW = Math.round(cssW * s), outH = Math.round(cssH * s);
  const oldPR = renderer.getPixelRatio();
  const oldAspect = camera.aspect;
  const oldBg = scene.background;
  const prevVis = hoverHaloSprite.visible;
  hoverHaloSprite.visible = false;

  renderer.setPixelRatio(1);
  renderer.setSize(outW, outH, false);
  camera.aspect = cssW / cssH;
  camera.updateProjectionMatrix();
  scene.background = transparent ? null : new THREE.Color(SOLID_BG[state.theme]);
  renderer.render(scene, camera);
  let dataUrl = null;
  try { dataUrl = canvas.toDataURL('image/png'); } catch (err) { dataUrl = null; }

  scene.background = oldBg;
  hoverHaloSprite.visible = prevVis;
  renderer.setPixelRatio(oldPR);
  renderer.setSize(cssW, cssH, false);
  camera.aspect = oldAspect;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);

  if (dataUrl && download) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `MolViewer3D_${currentMol.id}_${state.theme}_${transparent ? 'transparent' : 'solid'}_${outW}x${outH}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  return dataUrl;
}

/* ------------------------------ render loop & resize ------------------------------ */
function resize() {
  const w = stageEl.clientWidth, h = stageEl.clientHeight;
  if (!w || !h) return;
  const pr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (currentMol) fitRadius = computeFitRadius(currentMol, state.mode);
}
new ResizeObserver(resize).observe(stageEl);

const clock = new THREE.Clock();
let elapsed = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  if (camAnim) {
    camAnim.t += dt / camAnim.dur;
    const k = clamp(camAnim.t, 0, 1);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(camAnim.fromPos, camAnim.toPos, e);
    controls.target.lerpVectors(camAnim.fromTarget, camAnim.toTarget, e);
    camera.lookAt(controls.target);
    if (k >= 1) camAnim = null;
  } else {
    controls.update(dt);
  }

  for (const rec of haloRecs) {
    const p = 1 + 0.045 * Math.sin(elapsed * 3.1 + rec.phase);
    rec.sprite.scale.set(rec.base * p, rec.base * p, 1);
  }
  if (hoverHaloSprite.visible) {
    const p = 1 + 0.05 * Math.sin(elapsed * 3.6);
    const base = haloBaseFor(hoveredAtom) * 1.16;
    hoverHaloSprite.scale.set(base * p, base * p, 1);
  }

  if (pointerInside && currentMol && !(dragStart && dragStart.moved) && !camAnim) {
    const ai = pickAtNdc();
    setHover(ai);
  }

  renderer.render(scene, camera);
}

/* ------------------------------ wire up UI ------------------------------ */
function init() {
  buildSidebar();
  document.querySelectorAll('[data-theme-btn]').forEach((b) => b.addEventListener('click', () => setTheme(b.dataset.themeBtn)));
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  $('#btn-h').addEventListener('click', () => setShowH(!state.showH));
  $('#btn-hb').addEventListener('click', () => setShowHbonds(!state.showHbonds));
  $('#btn-ring').addEventListener('click', () => setShowRings(!state.showRings));
  $('#btn-auto').addEventListener('click', () => setAutoRotate(!state.autoRotate));
  $('#btn-distance').addEventListener('click', () => setMeasureMode('distance'));
  $('#btn-angle').addEventListener('click', () => setMeasureMode('angle'));
  clearBtn.addEventListener('click', () => { cancelPending(); clearAllMeasurements(); });
  measureListEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-del]');
    if (btn) removeMeasurement(Number(btn.dataset.del));
  });
  const onExport = (transparent) => (e) => {
    const btn = e.currentTarget;
    btn.classList.add('is-busy');
    setTimeout(() => {
      exportPNG({ transparent, scale: 2, download: true });
      btn.classList.remove('is-busy');
    }, 30);
  };
  $('#btn-export-transparent').addEventListener('click', onExport(true));
  $('#btn-export-solid').addEventListener('click', onExport(false));

  resize();
  setTheme('light');
  setAutoRotate(true);
  loadMolecule(0);
  updateMeasureList();

  // public test / automation API
  window.MolViewer = {
    ready: true,
    THREE, scene, camera, renderer, controls,
    get molecules() { return MOLS.map((m) => ({ id: m.id, name: m.name, formula: m.formula, atoms: m.atoms.length, bonds: m.bonds.length })); },
    getState() {
      return {
        molId: currentMol?.id || null,
        mode: state.mode,
        theme: state.theme,
        showH: state.showH,
        showHbonds: state.showHbonds,
        showRings: state.showRings,
        autoRotate: state.autoRotate,
        measureMode: state.measureMode,
        pending: [...state.pending],
        measurements: state.measurements.map((m) => ({ id: m.id, type: m.type, atoms: [...m.atoms], value: m.value, label: m.label })),
        fitRadius,
      };
    },
    selectMolecule(idOrIndex) {
      const idx = typeof idOrIndex === 'number' ? idOrIndex : MOLS.findIndex((m) => m.id === idOrIndex);
      if (idx >= 0 && idx !== state.molIndex) loadMolecule(idx);
    },
    isAnimating() { return !!camAnim; },
    setMode, setTheme, setShowH, setShowHbonds, setShowRings, setAutoRotate,
    setMeasureMode, clearMeasurements() { cancelPending(); clearAllMeasurements(); },
    removeMeasurement, pickAtom(i) { selectAtom(i); },
    projectAtom(i) {
      if (!currentMol) return null;
      moleculeRoot.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      const p = vecOf(currentMol.atoms[i]).applyMatrix4(moleculeRoot.matrixWorld).project(camera);
      const r = canvas.getBoundingClientRect();
      return { x: r.left + (p.x * 0.5 + 0.5) * r.width, y: r.top + (-p.y * 0.5 + 0.5) * r.height, z: p.z };
    },
    pickAtomAtClient(x, y) {
      if (!currentMol) return null;
      const r = canvas.getBoundingClientRect();
      pointerNdc.x = ((x - r.left) / r.width) * 2 - 1;
      pointerNdc.y = -((y - r.top) / r.height) * 2 + 1;
      return pickAtNdc();
    },
    exportPNG(opts) { return exportPNG(opts); },
    getRenderStats() {
      const r = canvas.getBoundingClientRect();
      return {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        pixelRatio: renderer.getPixelRatio(),
        canvasW: canvas.width, canvasH: canvas.height,
        cssW: Math.round(r.width), cssH: Math.round(r.height),
        surfaceStats: surfaceMesh ? surfaceMesh.geometry.userData.stats || null : null,
        layers: { hb: hbGroup.visible, rings: ringGroup.visible, bonds: bondGroup.visible, surface: !!(surfaceMesh && surfaceMesh.visible) },
        measurementObjects: measurementGroup.children.length,
        haloCount: haloRecs.length,
      };
    },
    samplePixels() {
      // returns fraction of non-transparent pixels in the current WebGL canvas
      const w = 160, h = 100;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(canvas, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data;
      let n = 0, lumSum = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 8) { n++; lumSum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; }
      }
      return { coverage: n / (w * h), meanLum: n ? lumSum / n : 0 };
    },
  };
  document.documentElement.dataset.ready = '1';
  frame();
}

init();