// 底座、L 形码头、台阶/平台/滑道、防波堤、灯塔基座、消波块、系船柱、岸壁附件
import * as THREE from 'three';
import { BASE, LAYOUT, PAL } from './config.js';
import { toon, phong } from './materials.js';
import { texConcreteWall, texConcreteTop, texSection, texHazard, texSlipway, repTex } from './textures.js';
import { mesh, boxM, cylM, sphM, shadow, tubeMesh, mergeGeos, mat4, mulberry32, canvasTex, srgbVec } from './utils.js';

const T = BASE.pierTop, W = BASE.waterY, B = BASE.bottomY;

function faceMat(tex, rx, ry, tint = 0xffffff) {
  return toon(tint, { map: repTex(tex, rx, ry) });
}

function slabBox(x0, x1, z0, z1, y0, y1, mats) {
  const w = x1 - x0, h = y1 - y0, d = z1 - z0;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  shadow(m);
  return m;
}

// 沿 X 方向拉伸 (z,y) 轮廓
export function extrudeAlongX(profileZY, x0, x1, matCaps, matSides) {
  const shape = new THREE.Shape();
  profileZY.forEach(([z, y], i) => {
    const u = -z, v = y;
    if (i === 0) shape.moveTo(u, v); else shape.lineTo(u, v);
  });
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: x1 - x0, bevelEnabled: false, curveSegments: 1 });
  geo.rotateY(Math.PI / 2);
  geo.translate(x0, 0, 0);
  const m = new THREE.Mesh(geo, [matCaps, matSides]);
  shadow(m);
  return m;
}

// 四脚消波块几何体（size=1 时腿长约 1）
export function tetrapodGeometry(size = 1) {
  const dirs = [[1, 1, 1], [-1, -1, 1], [-1, 1, -1], [1, -1, -1]];
  const parts = [];
  for (const d of dirs) {
    const v = new THREE.Vector3(...d).normalize();
    const leg = new THREE.CylinderGeometry(0.27, 0.43, 0.98, 9, 2);
    // 端部略收圆
    leg.translate(0, 0.49, 0);
    const p = leg.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      if (y > 0.86) {
        const k = (y - 0.86) / 0.12;
        p.setX(i, p.getX(i) * (1 - 0.32 * k));
        p.setZ(i, p.getZ(i) * (1 - 0.32 * k));
      }
    }
    leg.computeVertexNormals();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
    leg.applyQuaternion(q);
    parts.push(leg);
  }
  const g = mergeGeos(parts);
  g.scale(size, size, size);
  return g;
}

export function createPier(scene) {
  const group = new THREE.Group();
  group.name = 'pier';
  const wallTex = texConcreteWall(11);
  const topTex = texConcreteTop(37);
  const sectTex = texSection(23);
  const hazardTex = texHazard();
  const slipTex = texSlipway(41);

  const plainConcrete = toon(0xccd8d4);
  const wetTopMat = toon(0xffffff, { map: topTex });

  // ================= 底座展示台（暗青木质/漆面底板 + 黄铜铭牌） =================
  {
    const plinth = boxM(20.66, 0.34, 20.66, toon(0x2b4a58), 0, B - 0.17, 0);
    group.add(plinth);
    const trim = boxM(20.9, 0.08, 20.9, toon(0x3d6272), 0, B - 0.37, 0);
    group.add(trim);
    // 铭牌
    const plateTex = canvasTex(512, 64, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#e3c27c'); gr.addColorStop(0.5, '#c79b53'); gr.addColorStop(1, '#a87d3d');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(60,40,15,0.7)'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
      g.fillStyle = '#4a3315';
      g.font = 'bold 27px "Microsoft YaHei", "SimHei", "Noto Sans SC", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('太阳雨中的小渔港堤岸 · SHIOMI HARBOR', w / 2, h / 2 + 1);
    });
    const plate = mesh(new THREE.PlaneGeometry(4.9, 0.28), phong(0xffffff, { map: plateTex, shininess: 80, specular: 0xfff0c0 }), 0, B - 0.17, 10.34, { cast: false });
    group.add(plate);
    const plateBack = boxM(5.0, 0.34, 0.04, toon(0xa9803f), 0, B - 0.17, 10.315, { cast: false });
    group.add(plateBack);
  }

  // ================= 码头主体两块板（L 形） =================
  const fp = LAYOUT.frontPier, ap = LAYOUT.armPier;
  {
    // 前部宽堤岸 x∈[-10,10], z∈[5,10]
    const mats = [
      faceMat(sectTex, 1, 1),                 // +x 东侧剖面
      faceMat(sectTex, 1, 1),                 // -x 西侧剖面
      faceMat(topTex, 5, 1.25),               // +y 顶面
      plainConcrete,                          // -y
      faceMat(sectTex, 4, 1),                 // +z 正面剖面
      faceMat(wallTex, 2.2, 1),               // -z 面向水域的岸壁
    ];
    group.add(slabBox(fp.x0, fp.x1, fp.z0, fp.z1, B, T, mats));
  }
  {
    // 左侧码头臂 x∈[-10,-5], z∈[-4.2,5]
    const mats = [
      faceMat(wallTex, 1.1, 1),               // +x 面向泊位水域的岸壁
      faceMat(sectTex, 1.9, 1),               // -x 西侧剖面
      faceMat(topTex, 1.25, 2.3),             // +y 顶面
      plainConcrete,
      plainConcrete,                          // +z 与前堤相接
      faceMat(wallTex, 0.75, 1),              // -z 面向防波堤内侧水面
    ];
    group.add(slabBox(ap.x0, ap.x1, ap.z0, ap.z1, B, T, mats));
  }
  // 防波堤
  const bw = LAYOUT.breakwater;
  {
    const mats = [
      faceMat(wallTex, 0.7, 1.05),
      faceMat(wallTex, 0.7, 1.05),
      faceMat(topTex, 0.55, 1.25),
      plainConcrete,
      plainConcrete,
      faceMat(wallTex, 0.55, 1.05),
    ];
    group.add(slabBox(bw.x0, bw.x1, bw.z0, bw.z1, B, bw.top, mats));
    // 防波堤外侧矮护墙（西侧 + 堤头）
    const parMat = faceMat(sectTex, 0.5, 0.45);
    const topMat = toon(0xdde4df);
    const parMats = [parMat, parMat, topMat, plainConcrete, parMat, parMat];
    group.add(slabBox(bw.x0, bw.x0 + 0.26, bw.z0, bw.z1, bw.top, bw.top + 0.34, parMats));
    group.add(slabBox(bw.x0, bw.x1, bw.z0, bw.z0 + 0.26, bw.top, bw.top + 0.34, parMats));
  }

  // ================= 护轮坎（黄黑警示条） =================
  function hazardKerb(x0, x1, z, depth = 0.24, h = 0.17, yBase = T, zFacing = -1) {
    const len = x1 - x0;
    const hz = faceMat(hazardTex, len / 1.05, 1);
    const hzTop = faceMat(hazardTex, len / 1.05, 1);
    const endMat = toon(0xc9a02c);
    const mats = [endMat, endMat, hzTop, endMat, hz, hz];
    const m = slabBox(x0, x1, z - depth / 2, z + depth / 2, yBase, yBase + h, mats);
    group.add(m);
  }
  // 前堤北缘（泊位一侧），在台阶处断开
  hazardKerb(-4.95, 5.02, 5.14);
  hazardKerb(6.64, 8.32, 5.12, 0.2, 0.12, T); // 平台内侧小坎
  // 平台临水边缘
  {
    const hz = faceMat(hazardTex, 1.35, 1);
    const endMat = toon(0xc9a02c);
    const m = slabBox(6.84, 8.27, 3.92, 4.1, LAYOUT.platform.top, LAYOUT.platform.top + 0.1, [endMat, endMat, hz, endMat, hz, hz]);
    group.add(m);
  }
  // 码头臂东缘靠近转角处的警示坎（沿 z 方向的短段）
  {
    const m = boxM(0.22, 0.17, 1.5, faceMat(hazardTex, 1.5, 1), -5.12, T + 0.085, 3.9);
    group.add(m);
  }

  // ================= 矮台阶（4 级） =================
  const st = LAYOUT.steps;
  {
    const stepH = (T - st.yBot) / st.n;
    const stepD = (st.zTop - st.zBot) / st.n;
    for (let k = 0; k < st.n; k++) {
      const topY = T - stepH * (k + 1);
      const z1 = st.zTop - stepD * k;
      const z0 = z1 - stepD;
      const topM = faceMat(topTex, 0.36, 0.1);
      const wallM = faceMat(wallTex, 0.36, 0.42);
      const m = slabBox(st.x0, st.x1, z0, z1, -1.3, topY, [plainConcrete, plainConcrete, topM, plainConcrete, plainConcrete, wallM]);
      group.add(m);
      // 台阶前沿高光条（湿润边）
      const lip = boxM(st.x1 - st.x0, 0.035, 0.07, toon(0xf3f7f2), (st.x0 + st.x1) / 2, topY + 0.012, z0 + 0.035, { cast: false });
      group.add(lip);
    }
    // 两侧矮颊墙（混凝土）
    const cheekMat = toon(0xc5d3cf);
    const cheekTop = faceMat(topTex, 0.05, 0.3);
    const cm = [cheekMat, cheekMat, cheekTop, plainConcrete, cheekMat, cheekMat];
    group.add(slabBox(st.x0 - 0.14, st.x0, st.zBot, st.zTop + 0.02, -1.3, T + 0.16, cm));
    group.add(slabBox(st.x1, st.x1 + 0.14, st.zBot, st.zTop + 0.02, -1.3, T + 0.16, cm));
  }

  // ================= 上下船平台 =================
  const pf = LAYOUT.platform;
  {
    const mats = [
      faceMat(sectTex, 0.3, 0.85),
      faceMat(wallTex, 0.3, 0.85),
      faceMat(topTex, 0.38, 0.3),
      plainConcrete,
      plainConcrete,
      faceMat(wallTex, 0.42, 0.85),
    ];
    group.add(slabBox(pf.x0, pf.x1, pf.z0, pf.z1, B, pf.top, mats));
  }

  // ================= 斜坡式滑道（z=5.0,y=1.7 → z=3.0,y=0.02） =================
  const sw = LAYOUT.slipway;
  {
    const caps = faceMat(sectTex, 1.2, 1.2);
    const sideM = faceMat(topTex, 0.6, 0.8);
    const wedge = extrudeAlongX(
      [[sw.zBot, B], [sw.zTop, B], [sw.zTop, T], [sw.zBot, sw.yBot]],
      sw.x0, sw.x1, caps, sideM
    );
    group.add(wedge);

    // 坡面贴图（湿润、末端青苔）
    const slopeLen = Math.hypot(T - sw.yBot, sw.zTop - sw.zBot);
    const slopeAng = Math.atan2(T - sw.yBot, sw.zTop - sw.zBot);
    const rampMap = slipTex.clone();
    rampMap.wrapS = rampMap.wrapT = THREE.RepeatWrapping;
    rampMap.flipY = false;
    rampMap.needsUpdate = true;
    const ramp = mesh(new THREE.PlaneGeometry(sw.x1 - sw.x0 - 0.04, slopeLen), toon(0xffffff, { map: rampMap }), (sw.x0 + sw.x1) / 2, (T + sw.yBot) / 2 + 0.015, (sw.zTop + sw.zBot) / 2, { cast: false });
    ramp.rotation.x = -Math.PI / 2 - slopeAng;
    group.add(ramp);

    // 滑道两侧低缘
    const curbM = toon(0xc6d2ce);
    for (const x of [sw.x0 + 0.07, sw.x1 - 0.07]) {
      const curb = boxM(0.14, 0.14, slopeLen, curbM, x, (T + sw.yBot) / 2 + 0.07, (sw.zTop + sw.zBot) / 2);
      curb.rotation.x = slopeAng;
      group.add(curb);
    }
  }

  // ================= 系船柱（黑色铸铁）+ 缆绳 =================
  const iron = toon(0x2a3035);
  const ironHi = toon(0x3a4248);
  const ropeMain = toon(0xd27f4f);
  const ropeDark = toon(0x6f5948);
  const bollardTops = [];
  for (const b of LAYOUT.bollards) {
    const onPier = b.x > -5.0 && b.z > 5.0;
    const baseY = (b.x < -5.0) ? T : T; // 均在码头面 y=1.7（平台除外）
    const g = new THREE.Group();
    g.position.set(b.x, baseY, b.z);
    // 底座法兰
    g.add(cylM(0.19, 0.22, 0.07, 16, iron, 0, 0.035, 0));
    g.add(cylM(0.15, 0.16, 0.045, 16, ironHi, 0, 0.09, 0));
    // 柱身
    g.add(cylM(0.105, 0.12, 0.34, 14, iron, 0, 0.27, 0));
    // 蘑菇帽
    g.add(cylM(0.18, 0.15, 0.085, 16, iron, 0, 0.465, 0));
    const cap = sphM(0.15, ironHi, 0, 0.51, 0, { cast: false }, 14, 8);
    cap.scale.set(1, 0.45, 1);
    g.add(cap);
    // 侧面小系缆耳
    g.add(cylM(0.035, 0.035, 0.16, 8, iron, 0.14, 0.36, 0).rotateZ(Math.PI / 2));
    group.add(g);
    const top = baseY + 0.55;
    bollardTops.push({ x: b.x, y: top, z: b.z });
    group.updateMatrixWorld(true);
  }

  // 缆绳缠绕 + 垂入水中（指定几根）
  function addBollardRope(b, opts = {}) {
    const baseY = T;
    // 绕柱身 2-3 圈
    for (let i = 0; i < 3; i++) {
      const ring = mesh(new THREE.TorusGeometry(0.145 + i * 0.012, 0.036, 7, 18), ropeMain, b.x, baseY + 0.22 + i * 0.068, b.z, { cast: true });
      ring.rotation.x = Math.PI / 2 + (i - 1) * 0.09;
      ring.rotation.z = i * 0.5;
      group.add(ring);
    }
    if (opts.hang) {
      // 缆绳从柱身翻过护轮坎垂入水中
      const dirZ = -1; // 朝水面(-z)
      const edgeZ = 5.03;
      const dropX = b.x + (opts.dx || 0);
      const pts = [
        new THREE.Vector3(b.x, baseY + 0.26, b.z - 0.1),
        new THREE.Vector3(b.x + 0.02, baseY + 0.19, b.z - 0.4),
        new THREE.Vector3(dropX, baseY + 0.07, edgeZ + 0.18),
        new THREE.Vector3(dropX, baseY - 0.1, edgeZ - 0.05),
        new THREE.Vector3(dropX + 0.03, 0.62, edgeZ - 0.18),
        new THREE.Vector3(dropX + 0.05, 0.16, edgeZ - 0.24),
      ];
      group.add(tubeMesh(pts, 0.052, ropeMain, 26, 7));
      const pts2 = [
        new THREE.Vector3(dropX + 0.05, 0.18, edgeZ - 0.24),
        new THREE.Vector3(dropX + 0.07, -0.15, edgeZ - 0.3),
        new THREE.Vector3(dropX + 0.05, -0.62, edgeZ - 0.26),
      ];
      group.add(tubeMesh(pts2, 0.052, ropeDark, 14, 7));
    }
  }
  addBollardRope(LAYOUT.bollards[1], { hang: true, dx: 0.08 });
  addBollardRope(LAYOUT.bollards[3], { hang: true, dx: -0.1 });
  addBollardRope(LAYOUT.bollards[4]); // 海鸥主角柱
  addBollardRope(LAYOUT.bollards[0], {});
  addBollardRope(LAYOUT.bollards[5], {});
  addBollardRope(LAYOUT.bollards[7], {});

  // ================= 防波堤上的矮系缆桩（简单柱体） =================
  for (const [x, z] of [[-6.55, -6.2], [-6.55, -8.2], [-7.5, -5.2]]) {
    const g = new THREE.Group(); g.position.set(x, bw.top, z);
    g.add(cylM(0.09, 0.11, 0.26, 10, iron, 0, 0.13, 0));
    g.add(cylM(0.14, 0.12, 0.06, 12, ironHi, 0, 0.28, 0));
    group.add(g);
  }

  // ================= 锈蚀铁梯（码头臂东岸壁） =================
  {
    const rust = toon(0x9a5b3c);
    const rustDark = toon(0x7a4630);
    const wallX = -4.985, zc = 3.55;
    const topY = T + 0.55, botY = -0.75;
    for (const dz of [-0.24, 0.24]) {
      const rail = cylM(0.032, 0.032, topY - botY, 8, rust, wallX, (topY + botY) / 2, zc + dz);
      group.add(rail);
      // 弯头顶部（抓手）
      const hook = mesh(new THREE.TorusGeometry(0.2, 0.032, 7, 12, Math.PI), rust, wallX, topY, zc + dz);
      hook.rotation.set(0, Math.PI / 2, 0);
      group.add(hook);
    }
    const nRungs = 8;
    for (let i = 0; i < nRungs; i++) {
      const y = topY - 0.45 - i * 0.33;
      if (y < botY) break;
      group.add(cylM(0.026, 0.026, 0.48, 7, i > 4 ? rustDark : rust, wallX, y, zc).rotateX(Math.PI / 2));
    }
    // 墙面固定支架
    for (const y of [T - 0.1, 0.4, -0.4]) {
      for (const dz of [-0.24, 0.24]) group.add(boxM(0.12, 0.05, 0.08, rustDark, wallX + 0.04, y, zc + dz));
    }
  }

  // ================= 系船环（岸壁） =================
  const ringSpots = [
    { x: 4.35, z: 4.99, y: 1.05, face: 'north' },   // 前堤北岸壁
    { x: -4.985, z: 1.0, y: 1.05, face: 'east' },   // 码头臂东岸壁
    { x: -4.985, z: -2.2, y: 1.05, face: 'east' },
    { x: -6.38, z: -6.0, y: 0.62, face: 'east' },   // 防波堤
  ];
  for (const r of ringSpots) {
    const g = new THREE.Group();
    g.position.set(r.x, r.y, r.z);
    if (r.face === 'north') g.rotation.y = 0; else g.rotation.y = Math.PI / 2;
    const plate = boxM(0.28, 0.28, 0.04, toon(0x6e7a7c), 0, 0, 0.01);
    const ringMesh = mesh(new THREE.TorusGeometry(0.11, 0.032, 7, 16), toon(0x5b4a43), 0, -0.04, 0.055);
    ringMesh.rotation.x = 0.35 + (r.y % 0.2);
    g.add(plate, ringMesh);
    group.add(g);
  }

  // ================= 消波块（テトラポッド） =================
  const tetraMat = toon(0xdfe5e1, { flatShading: true });
  const tetraMat2 = toon(0xc9d6d2, { flatShading: true });
  const geoA = tetrapodGeometry(0.62);
  const geoB = tetrapodGeometry(0.52);
  const tetrapods = [
    // 防波堤堤头与东侧（主要，半浸水中）
    { x: -6.02, y: 0.06, z: -8.42, rx: 0.5, ry: 0.4, rz: 0.2 },
    { x: -5.42, y: -0.12, z: -9.0, rx: 1.1, ry: 0.2, rz: 0.6, b: true },
    { x: -6.72, y: -0.14, z: -9.4, rx: 0.2, ry: 1.0, rz: 0.9 },
    { x: -5.95, y: 0.14, z: -7.5, rx: 0.9, ry: 0.7, rz: 0.1, b: true },
    { x: -5.02, y: -0.24, z: -8.2, rx: 0.4, ry: 0.9, rz: 1.2 },
    { x: -6.3, y: -0.34, z: -9.82, rx: 1.3, ry: 0.3, rz: 0.5, b: true },
    // 防波堤西侧
    { x: -9.05, y: -0.05, z: -8.7, rx: 0.6, ry: 0.1, rz: 0.8 },
    { x: -9.28, y: -0.28, z: -7.7, rx: 1.4, ry: 0.6, rz: 0.3, b: true },
    // 山坡岸角
    { x: 5.15, y: -0.04, z: -8.6, rx: 0.7, ry: 0.3, rz: 0.4 },
    { x: 4.72, y: -0.28, z: -9.28, rx: 0.2, ry: 0.9, rz: 0.9, b: true },
    // 滑道外侧水面
    { x: 9.45, y: -0.1, z: 2.45, rx: 0.5, ry: 0.8, rz: 0.6 },
    { x: 8.78, y: -0.26, z: 2.05, rx: 0.9, ry: 0.2, rz: 0.5, b: true },
  ];
  for (const tt of tetrapods) {
    const m = mesh(tt.b ? geoB : geoA, tt.b ? tetraMat2 : tetraMat, tt.x, tt.y, tt.z);
    m.rotation.set(tt.rx, tt.ry, tt.rz);
    group.add(m);
  }

  scene.add(group);
  return { group, bollards: bollardTops, tetrapods };
}