// 远端山坡、绿树、瓦顶民家、远景防波堤
import * as THREE from 'three';
import { LAYOUT, PAL } from './config.js';
import { toon, phong } from './materials.js';
import { texRoofTiles, texWood, texSection, repTex, texConcreteTop } from './textures.js';
import { mesh, boxM, cylM, sphM, shadow, mergeGeos, mulberry32, fbm2, smoothstep, clamp, lerp, canvasTex, mat4 } from './utils.js';
import { extrudeAlongX } from './pier.js';

// 山坡高度函数（世界坐标）
export function hillHeight(x, z) {
  const shoreW = 5.15 + 0.24 * Math.sin(z * 1.15 + 0.3);
  const shoreS = -4.95 - 0.2 * Math.sin((x - 5.2) * 1.35 + 0.4) - 0.3 * smoothstep(8.6, 10, x);
  const dw = x - shoreW;
  const ds = z - shoreS; // z 越往 -10 越大（负负得正）: z=-10, shoreS=-5 → -5 → 需取 -(z-shoreS)=shoreS-z
  const dS = shoreS - z;
  const d = Math.min(dw, dS);
  if (d <= 0) return -0.55;
  const bump = 1 - Math.exp(-Math.pow(d / 2.55, 1.55));
  let h = 2.95 * bump;
  const n = (fbm2(x * 0.62 + 3.1, z * 0.62 - 1.7, 3) - 0.5) * 0.6;
  h += n * smoothstep(0.15, 1.2, d);
  return h - 0.55 * (1 - smoothstep(0, 0.6, d));
}

export function createHill(scene) {
  const group = new THREE.Group();
  group.name = 'hill';
  const X0 = 4.72, X1 = 10.0, Z0 = -10.0, Z1 = -4.62;
  const NX = 44, NZ = 46;

  // ---------- 地形高度场 ----------
  {
    const geo = new THREE.PlaneGeometry(X1 - X0, Z1 - Z0, NX, NZ);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cSand = new THREE.Color('#d8cdaa'), cWet = new THREE.Color('#9db8a4');
    const cGrass = new THREE.Color('#8acb7c'), cGrassD = new THREE.Color('#5cae74'), cGrassL = new THREE.Color('#a9d98b');
    const cRock = new THREE.Color('#9b9a8c');
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + (X0 + X1) / 2;
      const z = pos.getZ(i) + (Z0 + Z1) / 2;
      let h = hillHeight(x, z);
      // 在底座边界处保持地形高度（不下降），形成连续的切面
      h = Math.max(h, -0.55);
      pos.setXYZ(i, x, h, z);
      const v = 0.5 + 0.5 * fbm2(x * 1.7, z * 1.7, 2);
      if (h < 0.06) tmp.copy(cWet).lerp(cSand, clamp((h + 0.55) / 0.6, 0, 1));
      else if (h < 0.36) tmp.copy(cSand).lerp(cGrass, smoothstep(0.1, 0.4, h));
      else if (h > 2.25) tmp.copy(cGrass).lerp(cGrassL, 0.35 + 0.3 * v);
      else tmp.copy(cGrass).lerp(v > 0.5 ? cGrassL : cGrassD, Math.abs(v - 0.5) * 1.6);
      if (h > 0.3 && h < 0.9 && v < 0.3) tmp.lerp(cRock, 0.35);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, toon(0xffffff, { vertexColors: true }));
    terrain.castShadow = true; terrain.receiveShadow = true;
    group.add(terrain);
  }

  // ---------- 底座侧面的山坡土石剖面（切面） ----------
  const texHillCut = canvasTex(512, 256, (g, w, h) => {
    const rnd = mulberry32(137);
    // 垂直方向：顶=草地/表土，向下=黏土、岩层
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#7f6a4b'); gr.addColorStop(0.16, '#8b7452');
    gr.addColorStop(0.35, '#b59a78'); gr.addColorStop(0.55, '#a89484');
    gr.addColorStop(0.75, '#8d8a84'); gr.addColorStop(1, '#66787a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // 层理波动
    for (let k = 0; k < 7; k++) {
      const y0 = 20 + k * 34 + rnd() * 10;
      g.strokeStyle = `rgba(${rnd() > 0.5 ? '60,45,30' : '240,230,210'},${0.12 + rnd() * 0.16})`;
      g.lineWidth = 2 + rnd() * 3;
      g.beginPath();
      for (let x = 0; x <= w; x += 12) g.lineTo(x, y0 + Math.sin(x * 0.025 + k * 1.7) * 7 + Math.sin(x * 0.06 + k) * 3);
      g.stroke();
    }
    // 石块 / 树根
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(${rnd() > 0.5 ? '90,86,78' : '215,200,170'},${0.15 + rnd() * 0.3})`;
      const r = 2 + rnd() * 9;
      g.beginPath(); g.ellipse(rnd() * w, 40 + rnd() * (h - 60), r * 1.5, r * 0.9, rnd() * 3, 0, 7); g.fill();
    }
    // 顶部草皮
    g.fillStyle = '#6fae6f'; g.fillRect(0, 0, w, 12);
    g.fillStyle = 'rgba(70,120,80,0.55)'; g.fillRect(0, 10, w, 6);
  });
  function skirtX(x, z0, z1, sign) {
    const n = 30;
    const geo = new THREE.BufferGeometry();
    const verts = [], uvs = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const z = lerp(z0, z1, i / n);
      const top = Math.max(hillHeight(x, z), 0.15);
      verts.push(x, top, z, x, -3.0, z);
      uvs.push(i / n * 1.6, 1, i / n * 1.6, 0);
      if (i < n) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        if (sign > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, toon(0xffffff, { map: texHillCut, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    return m;
  }
  function skirtZ(z, x0, x1, sign) {
    const n = 30;
    const geo = new THREE.BufferGeometry();
    const verts = [], uvs = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const x = lerp(x0, x1, i / n);
      const top = Math.max(hillHeight(x, z), 0.15);
      verts.push(x, top, z, x, -3.0, z);
      uvs.push(i / n * 1.2, 1, i / n * 1.2, 0);
      if (i < n) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        if (sign > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
      }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, toon(0xffffff, { map: texHillCut, side: THREE.DoubleSide }));
    m.receiveShadow = true;
    return m;
  }
  group.add(skirtX(10.0, -10.0, -4.7, 1));
  group.add(skirtZ(-10.0, 4.75, 10.0, -1));

  // ---------- 岸边礁石 ----------
  {
    const rnd = mulberry32(88);
    const rockMat = toon(0xa9b3ab, { flatShading: true });
    const rockMat2 = toon(0x8e9c98, { flatShading: true });
    const spots = [
      [5.25, -0.18, -5.35, 0.34], [4.92, -0.28, -6.15, 0.26], [6.35, -0.1, -5.12, 0.28],
      [9.55, -0.05, -5.25, 0.36], [5.12, -0.12, -7.35, 0.24], [4.78, -0.32, -8.3, 0.3],
      [7.6, -0.22, -4.95, 0.22], [5.6, 0.18, -6.9, 0.2],
    ];
    for (let i = 0; i < spots.length; i++) {
      const [x, y, z, r] = spots[i];
      const g = new THREE.IcosahedronGeometry(r, 1);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        p.setXYZ(k, p.getX(k) * (0.8 + rnd() * 0.5), p.getY(k) * (0.55 + rnd() * 0.4), p.getZ(k) * (0.8 + rnd() * 0.5));
      }
      g.computeVertexNormals();
      const m = mesh(g, i % 2 ? rockMat : rockMat2, x, y, z);
      m.rotation.y = rnd() * 6;
      group.add(m);
    }
  }

  // ---------- 石阶小径 ----------
  {
    const stone = toon(0xd2d5c6, { flatShading: true });
    const path = [[5.95, -5.55], [6.25, -5.95], [6.5, -6.35], [6.8, -6.72], [7.12, -7.08]];
    for (let i = 0; i < path.length; i++) {
      const [x, z] = path[i];
      const y = hillHeight(x, z);
      const step = boxM(0.58, 0.09, 0.4, stone, x, y + 0.02, z);
      step.rotation.y = 0.5 + i * 0.08;
      group.add(step);
    }
  }

  // ---------- 树 ----------
  const trees = [];
  const leafMats = [toon(0x58b077, { flatShading: true }), toon(0x42976d, { flatShading: true }), toon(0x7fc985, { flatShading: true }), toon(0x3a8763, { flatShading: true })];
  const trunkMat = toon(0x7c5a40);
  function addTree(x, z, s = 1, kind = 0) {
    const y = hillHeight(x, z);
    const rnd = mulberry32(Math.floor(x * 131 + z * 977 + 1000));
    const g = new THREE.Group();
    g.position.set(x, y - 0.05, z);
    const th = (0.95 + rnd() * 0.4) * s;
    // 树干（略弯）
    const trunkPts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05 * s, th * 0.5, 0.02 * s), new THREE.Vector3(-0.03 * s, th, 0.04 * s)];
    const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
    const trunk = mesh(new THREE.TubeGeometry(trunkCurve, 6, 0.075 * s, 6), trunkMat, 0, 0, 0);
    trunk.geometry.scale(1, 1, 1);
    g.add(trunk);
    // 树冠（由几个扁球体合并）
    const canopy = new THREE.Group();
    canopy.position.set(0, th * 0.95, 0);
    const blobs = [];
    const n = kind === 1 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.8;
      const rr = i === 0 ? 0 : (0.3 + rnd() * 0.16) * s;
      const r = (i === 0 ? 0.55 : 0.36 + rnd() * 0.12) * s;
      const geo = new THREE.IcosahedronGeometry(r, 1);
      const p = geo.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const j = 0.86 + 0.28 * Math.sin(p.getX(k) * 9.1 + p.getY(k) * 7.3 + p.getZ(k) * 5.7 + i);
        p.setXYZ(k, p.getX(k) * j, p.getY(k) * j * 0.78, p.getZ(k) * j);
      }
      geo.computeVertexNormals();
      geo.applyMatrix4(mat4(Math.cos(a) * rr, 0.05 * s + (i === 0 ? 0.18 * s : 0), Math.sin(a) * rr, 0, 0, 0, 1, 1, 1));
      blobs.push(geo);
    }
    const mat = leafMats[(kind + Math.floor(rnd() * 3)) % leafMats.length];
    const cMesh = mesh(mergeGeos(blobs), mat, 0, 0, 0);
    canopy.add(cMesh);
    g.add(canopy);
    group.add(g);
    trees.push({ group: g, canopy, phase: rnd() * 6.28, amp: 0.5 + rnd() * 0.5, x, z });
  }
  // 布置树：屋后、坡顶、坡边
  addTree(5.85, -7.95, 0.95, 0);
  addTree(6.45, -9.35, 1.1, 1);
  addTree(8.05, -9.35, 1.15, 0);
  addTree(9.45, -8.6, 0.95, 1);
  addTree(9.55, -7.6, 0.8, 0);
  addTree(6.1, -8.9, 0.72, 0);
  addTree(8.35, -6.25, 0.85, 0);
  addTree(9.55, -5.75, 0.9, 1);
  addTree(7.1, -6.55, 0.62, 0);
  addTree(5.55, -6.45, 0.55, 0);

  // ---------- 瓦顶民家 ----------
  const roofTex = texRoofTiles(53);
  const woodTex = texWood(61);
  const creamMat = toon(0xf3ecd8);
  const plasterMat = toon(0xe9e2cd);
  const woodMat = toon(0xffffff, { map: repTex(woodTex, 1.5, 1) });
  const darkWood = toon(0x6b4e37);
  const stoneBase = toon(0xb9bdb0);
  const roofDark = toon(0x3c5565);
  const warmGlow = new THREE.MeshBasicMaterial({ color: 0xffe9a8 });
  const coolGlass = toon(0x5d8794);

  function addHouse(x, z, ry, o = {}) {
    const s = o.scale || 1;
    const wallW = (o.w || 1.85) * s, wallD = (o.d || 1.3) * s, wallH = (o.wallH || 0.82) * s, roofH = (o.roofH || 0.62) * s;
    const y = hillHeight(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = ry;
    // 石基（沉入坡地）
    const base = boxM(wallW + 0.18, 1.1, wallD + 0.18, stoneBase, 0, -0.42, 0);
    g.add(base);
    // 墙体
    const wallMaterial = o.wood ? woodMat : (o.plaster ? plasterMat : creamMat);
    const walls = boxM(wallW, wallH, wallD, wallMaterial, 0, 0.13 + wallH / 2, 0);
    g.add(walls);
    // 屋顶（人字坡，屋脊沿 x）
    const overhang = 0.2 * s;
    const roofGeo = extrudeAlongX(
      [[-(wallD / 2 + overhang), 0], [wallD / 2 + overhang, 0], [0, roofH]],
      -(wallW / 2 + overhang), wallW / 2 + overhang, wallMaterial, null
    );
    const tiles = toon(0xffffff, { map: repTex(roofTex, 1, 2.2) });
    const roof = new THREE.Mesh(roofGeo.geometry || roofGeo, [wallMaterial, tiles]);
    roof.position.copy(roofGeo.position);
    roof.castShadow = true; roof.receiveShadow = true;
    roof.position.y = 0.13 + wallH - 0.02;
    g.add(roof);
    // 屋脊盖
    const ridge = cylM(0.075 * s, 0.075 * s, wallW + overhang * 2 + 0.12, 8, roofDark, 0, 0.13 + wallH - 0.02 + roofH + 0.01, 0).rotateZ(Math.PI / 2);
    g.add(ridge);
    // 窗户（正面 + 侧面）
    const addWin = (px, py, pz, ryw, w = 0.42 * s, h = 0.34 * s, lit = false) => {
      const wg = new THREE.Group();
      wg.position.set(px, py, pz); wg.rotation.y = ryw;
      wg.add(boxM(w + 0.08, h + 0.08, 0.04, darkWood, 0, 0, 0));
      wg.add(boxM(w, h, 0.05, lit ? warmGlow : coolGlass, 0, 0, 0.008, { cast: false }));
      // 窗棂
      wg.add(boxM(0.03, h, 0.06, darkWood, 0, 0, 0.012));
      wg.add(boxM(w, 0.03, 0.06, darkWood, 0, 0, 0.012));
      g.add(wg);
    };
    const wy = 0.13 + wallH * 0.52;
    addWin(-wallW * 0.24, wy, wallD / 2 + 0.03, 0, 0.44 * s, 0.36 * s, o.lit1 !== false);
    addWin(wallW * 0.26, wy, wallD / 2 + 0.03, 0, 0.44 * s, 0.36 * s, false);
    addWin(wallW / 2 + 0.03, wy, 0, Math.PI / 2, 0.36 * s, 0.3 * s, o.lit2 === true);
    addWin(-wallW / 2 - 0.03, wy, 0, -Math.PI / 2, 0.36 * s, 0.3 * s, false);
    // 门（正面一侧）
    const door = boxM(0.4 * s, 0.68 * s, 0.05, darkWood, wallW * 0.02, 0.13 + 0.34 * s, wallD / 2 + 0.02);
    g.add(door);
    // 门前小雨棚
    const canopy = boxM(0.66 * s, 0.05, 0.3 * s, roofDark, wallW * 0.02, 0.13 + 0.74 * s, wallD / 2 + 0.13);
    g.add(canopy);
    group.add(g);
    return { group: g, x, z, y };
  }
  const houses = [];
  houses.push(addHouse(7.35, -7.55, 0.32, { scale: 1.0, w: 1.9, d: 1.32, lit1: true }));
  houses.push(addHouse(8.95, -8.95, -0.26, { scale: 1.06, w: 2.0, d: 1.4, plaster: true, lit1: false, lit2: true }));
  houses.push(addHouse(6.95, -9.25, 0.62, { scale: 0.92, w: 1.72, d: 1.22, wood: true, lit1: true }));
  houses.push(addHouse(9.25, -6.85, -0.62, { scale: 0.8, w: 1.55, d: 1.1, plaster: true, lit1: false }));

  // 灌木
  {
    const rnd = mulberry32(303);
    const shrubMats = [toon(0x63b57c, { flatShading: true }), toon(0x4a9d72, { flatShading: true })];
    const spots = [[6.35, -7.1], [7.95, -8.05], [8.15, -6.85], [6.05, -8.45], [9.4, -9.25], [8.2, -9.85], [9.75, -6.05], [7.0, -5.75]];
    for (let i = 0; i < spots.length; i++) {
      const [x, z] = spots[i];
      const r = 0.18 + rnd() * 0.14;
      const m = mesh(new THREE.IcosahedronGeometry(r, 1), shrubMats[i % 2], x, hillHeight(x, z) + r * 0.55, z);
      m.scale.y = 0.8;
      group.add(m);
    }
  }

  // ---------- 远处更长的防波堤（淡雾中的背景层） ----------
  {
    const db = LAYOUT.distantBreakwater;
    const pale = toon(0xc6d9d8);
    const paleDark = toon(0xa9c4c6);
    const len = db.x1 - db.x0;
    const cx = (db.x0 + db.x1) / 2;
    const main = boxM(len, 0.9, 0.34, pale, cx, db.top - 0.45, db.z);
    group.add(main);
    // 堤上矮墙
    group.add(boxM(len - 0.2, 0.16, 0.1, paleDark, cx, db.top + 0.08, db.z - 0.08));
    // 堤头小灯桩
    const beacon = new THREE.Group();
    beacon.position.set(db.x1 - 0.25, db.top, db.z);
    beacon.add(cylM(0.075, 0.1, 0.8, 10, toon(0xf1f5f0), 0, 0.4, 0));
    beacon.add(cylM(0.02, 0.09, 0.22, 10, toon(0xd8584a), 0, 0.9, 0));
    beacon.add(boxM(0.2, 0.1, 0.2, paleDark, 0, 0.03, 0));
    group.add(beacon);
    // 另一端的低矮方块
    group.add(boxM(0.5, 0.5, 0.5, paleDark, db.x0 + 0.35, db.top - 0.2, db.z));
  }

  scene.add(group);
  return { group, trees, houses, hillHeight };
}