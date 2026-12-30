/* ==================== 10-terrain.js · 程序化 3D 地形（丘陵 / 大斜坡 / 石阶 / 石块平台） ==================== */
/* 统一解析高度函数：网格顶点、蜘蛛落脚点、躯干调平与测试射线全部共享同一高度场。 */
const Terrain = {
  half: 28,
  segments: 172,
  baseY: -2.35,
  steepness: 1.0,
  group: null,
  mesh: null,
  skirt: null,
  raycaster: new THREE.Raycaster(),
  stairs: { x0: 5.4, stepW: 1.3, stepH: 0.3, steps: 6, z0: 0.0, halfW: 2.45 },
  blockA: { x: -7.0, z: 5.4, hw: 2.0, hd: 1.8, h: 0.88 },
  blockB: { x: -8.6, z: -5.6, hw: 2.3, hd: 1.9, h: 1.22 },
};

function terrainBaseHeight(x, z) {
  let h = 0;
  // 连绵起伏的丘陵（多频叠加）
  h += 1.18 * Math.sin(x * 0.115 + 0.65) * Math.cos(z * 0.105 - 0.35);
  h += 0.52 * Math.sin(x * 0.235 - 0.3 + z * 0.185);
  h += 0.2 * Math.sin(x * 0.46 + 0.9) * Math.cos(z * 0.41 + 0.25);
  // 贯穿全场的大斜坡（+X 方向持续爬升，-Z 方向缓和抬升）
  h += 0.05 * x - 0.022 * z;
  return h;
}

function stairLon(x) {
  const st = Terrain.stairs;
  // 沿 x 方向：入口平缓起坡 → 顶部 3.0m 缓坡收尾（石阶嵌入山体，不形成断崖侧壁）
  return smoothstep01((x - (st.x0 - 0.5)) / 0.7) * (1 - smoothstep01((x - (st.x0 + st.steps * st.stepW + 1.0)) / 3.0));
}

function stairLateral(x, z) {
  const st = Terrain.stairs;
  const lat = 1 - smoothstep01((Math.abs(z - st.z0) - (st.halfW - 0.6)) / 0.6);
  return clamp(lat * stairLon(x), 0, 1);
}

function stairHeight(x, z) {
  const st = Terrain.stairs;
  const latW = 1 - smoothstep01((Math.abs(z - st.z0) - (st.halfW - 0.6)) / 0.6);
  const lon = stairLon(x);
  if (latW <= 0 || lon <= 0) return 0;
  let h = 0;
  for (let i = 0; i < st.steps; i++) {
    const edge = st.x0 + i * st.stepW;
    h += st.stepH * smoothstep01((x - edge) / 0.2);
  }
  return h * latW * lon;
}

function blockMask(x, z, b, edge = 0.4) {
  const mx = 1 - smoothstep01((Math.abs(x - b.x) - (b.hw - edge)) / edge);
  const mz = 1 - smoothstep01((Math.abs(z - b.z) - (b.hd - edge)) / edge);
  return clamp(mx * mz, 0, 1);
}

function terrainStoneWeight(x, z) {
  let w = stairLateral(x, z);
  w = Math.max(w, blockMask(x, z, Terrain.blockA));
  w = Math.max(w, blockMask(x, z, Terrain.blockB));
  return clamp(w, 0, 1);
}

function terrainRawHeight(x, z) {
  let h = terrainBaseHeight(x, z);
  h += stairHeight(x, z);
  h += Terrain.blockA.h * blockMask(x, z, Terrain.blockA);
  h += Terrain.blockB.h * blockMask(x, z, Terrain.blockB);
  return h;
}

/** 解析高度查询：世界坐标 (x, z) 处的真实地面高度（唯一真值源） */
function terrainHeight(x, z) {
  return terrainRawHeight(x, z) * Terrain.steepness;
}

/** 解析地面法向量：中心差分 */
function terrainNormal(x, z, out = new THREE.Vector3()) {
  const e = 0.13;
  const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return out.set(-hx, 2 * e, -hz).normalize();
}

/** 垂直向下 Raycaster 高度查询（用于校验解析高度场与渲染网格一致） */
Terrain.raycastGround = function raycastGround(x, z) {
  if (!Terrain.mesh) return null;
  Terrain.raycaster.set(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
  Terrain.raycaster.near = 0;
  Terrain.raycaster.far = 120;
  const hits = Terrain.raycaster.intersectObject(Terrain.mesh, false);
  return hits.length ? hits[0].point.y : null;
};

/* ---------- 顶点着色：苔藓/土坡/岩壁/石板 ---------- */
const _tcA = new THREE.Color();
const _tcB = new THREE.Color();
function terrainVertexColor(x, z, h, ny, out) {
  const noise = 0.5 + 0.5 * Math.sin(x * 1.35 + z * 0.75 + Math.sin(z * 0.9) * 1.3) * Math.cos(z * 1.15 - x * 0.55);
  const noise2 = 0.5 + 0.5 * Math.sin(x * 0.42 + 1.9) * Math.sin(z * 0.38 - 0.7);
  const slope = clamp((1 - ny) * 2.4, 0, 1);
  // 低处深苔藓 → 干土草坡（反照率整体压低，避免日光下洗白）
  _tcA.setRGB(0.026, 0.056, 0.038);
  _tcB.setRGB(0.082, 0.096, 0.058);
  const t = clamp(0.25 + noise2 * 0.4 + (h + 1.2) * 0.06, 0, 1);
  out.copy(_tcA).lerp(_tcB, t);
  // 干土斑块
  _tcA.setRGB(0.118, 0.088, 0.052);
  out.lerp(_tcA, clamp((noise - 0.64) * 1.6, 0, 0.42));
  // 陡坡与高处露岩
  _tcA.setRGB(0.1, 0.108, 0.122);
  out.lerp(_tcA, clamp(slope * 1.15 + clamp((h - 2.2) * 0.14, 0, 0.3), 0, 0.92));

  // 石阶 / 石块平台：冷青灰石板，带砌缝与踏面明暗
  const sw = terrainStoneWeight(x, z);
  if (sw > 0.001) {
    const st = Terrain.stairs;
    let seam = 0;
    // 石阶：靠近每级踏步边缘处压暗成缝
    if (stairLateral(x, z) > 0.12) {
      const fx = (x - st.x0) / st.stepW;
      if (fx > -0.35 && fx < st.steps + 1.2) {
        const u = ((fx % 1) + 1) % 1;
        const dEdge = Math.min(u, 1 - u);
        seam = Math.max(seam, 1 - smoothstep01(dEdge / 0.085));
      }
    }
    // 石块平台：0.72m 方砖铺装缝
    for (const b of [Terrain.blockA, Terrain.blockB]) {
      if (blockMask(x, z, b) > 0.15) {
        const gx = Math.abs(((((x - b.x) / 0.72 + 0.5) % 1) + 1) % 1 - 0.5);
        const gz = Math.abs(((((z - b.z) / 0.72 + 0.5) % 1) + 1) % 1 - 0.5);
        seam = Math.max(seam, smoothstep01((Math.max(gx, gz) - 0.39) / 0.09));
      }
    }
    const v = 0.88 + noise * 0.22;
    _tcA.setRGB(0.128 * v, 0.142 * v, 0.168 * v);
    _tcB.setRGB(0.188 * v, 0.202 * v, 0.226 * v);
    _tcA.lerp(_tcB, noise2 * 0.6);
    // 立面受光弱一些，石板更有体积感
    _tcA.multiplyScalar(0.62 + 0.38 * clamp(ny, 0, 1));
    _tcB.setRGB(0.038, 0.045, 0.06);
    _tcA.lerp(_tcB, seam * 0.8);
    out.lerp(_tcA, sw * 0.95);
  }
  const shade = 0.84 + noise * 0.3;
  out.multiplyScalar(shade);
  return out;
}

function buildTerrainGeometry() {
  const n = Terrain.segments;
  const half = Terrain.half;
  const size = half * 2;
  const cell = size / n;
  const count = (n + 1) * (n + 1);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  let p = 0;
  for (let j = 0; j <= n; j++) {
    const z = -half + j * cell;
    for (let i = 0; i <= n; i++) {
      const x = -half + i * cell;
      positions[p * 3] = x;
      positions[p * 3 + 1] = terrainHeight(x, z);
      positions[p * 3 + 2] = z;
      p += 1;
    }
  }
  const indices = new Uint32Array(n * n * 6);
  let q = 0;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * (n + 1) + i;
      const b = a + 1;
      const c = a + (n + 1);
      const d = c + 1;
      indices[q++] = a;
      indices[q++] = c;
      indices[q++] = b;
      indices[q++] = b;
      indices[q++] = c;
      indices[q++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal.array;
  const cOut = new THREE.Color();
  for (let k = 0; k < count; k++) {
    terrainVertexColor(positions[k * 3], positions[k * 3 + 2], positions[k * 3 + 1], nrm[k * 3 + 1], cOut);
    colors[k * 3] = cOut.r;
    colors[k * 3 + 1] = cOut.g;
    colors[k * 3 + 2] = cOut.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

function buildTerrainSkirtGeometry() {
  const n = Terrain.segments;
  const half = Terrain.half;
  const cell = (half * 2) / n;
  const y0 = Terrain.baseY;
  const pos = [];
  const idx = [];
  let base = 0;
  const addWall = (pts) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const i0 = base + i * 2;
      pos.push(a[0], a[1], a[2], a[0], y0, a[2], b[0], b[1], b[2], b[0], y0, b[2]);
      idx.push(i0, i0 + 1, i0 + 2, i0 + 2, i0 + 1, i0 + 3);
    }
    base += pts.length * 2;
  };
  const top = [];
  const right = [];
  const bottom = [];
  const left = [];
  for (let i = 0; i <= n; i++) {
    const t = -half + i * cell;
    top.push([t, terrainHeight(t, -half), -half]);
    right.push([half, terrainHeight(half, t), t]);
    bottom.push([t, terrainHeight(t, half), half]);
    left.push([-half, terrainHeight(-half, t), t]);
  }
  addWall(top);
  addWall(right);
  addWall(bottom);
  addWall(left);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

Terrain.init = function init() {
  const g = new THREE.Group();
  g.name = 'terrainRoot';
  this.group = g;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.03 });
  this.mesh = new THREE.Mesh(buildTerrainGeometry(), mat);
  this.mesh.name = 'terrainMesh';
  this.mesh.receiveShadow = true;
  this.mesh.castShadow = true;
  g.add(this.mesh);

  const skirtMat = new THREE.MeshStandardMaterial({ color: 0x0f1a26, roughness: 0.9, metalness: 0.22, side: THREE.DoubleSide });
  this.skirt = new THREE.Mesh(buildTerrainSkirtGeometry(), skirtMat);
  this.skirt.name = 'terrainSkirt';
  this.skirt.receiveShadow = true;
  g.add(this.skirt);

  // 全息网格地面（地形漂浮于抽象数字甲板之上）
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(90, 64),
    new THREE.MeshStandardMaterial({ color: 0x050a12, roughness: 0.92, metalness: 0.18 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = this.baseY - 0.05;
  floor.receiveShadow = true;
  g.add(floor);

  const grid = new THREE.GridHelper(180, 90, 0x4a94c8, 0x204a68);
  grid.position.y = this.baseY - 0.015;
  grid.material.transparent = true;
  grid.material.opacity = 0.55;
  grid.material.depthWrite = false;
  g.add(grid);

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(29.6, 29.78, 96),
    new THREE.MeshBasicMaterial({ color: 0x3fdcff, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = this.baseY - 0.01;
  g.add(ring);
  return g;
};

Terrain.rebuild = function rebuild() {
  if (!this.mesh) return;
  const oldGeo = this.mesh.geometry;
  this.mesh.geometry = buildTerrainGeometry();
  oldGeo.dispose();
  const oldSkirt = this.skirt.geometry;
  this.skirt.geometry = buildTerrainSkirtGeometry();
  oldSkirt.dispose();
};

Terrain.onRebuild = null;

Terrain.setSteepness = function setSteepness(v) {
  if (Math.abs(v - this.steepness) < 1e-4) return;
  this.steepness = v;
  this.rebuild();
  if (typeof this.onRebuild === 'function') this.onRebuild();
};