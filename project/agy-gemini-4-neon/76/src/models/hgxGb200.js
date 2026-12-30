/**
 * 模型集 2：HGX B200 八卡互联基板 与 GB200 Grace-Blackwell 1U 液冷计算托盘
 * 采用与模型集 1 严丝合缝的 1:1 物理尺寸对接：
 * - Slot 0 原点 (0, 0, 0) 与开场单颗 B200 封装完全重合，拉远时其余 7 颗 B200 与 4 颗 NVSwitch 沿基板自然生长
 * - 全互联 NVLink 光铜拱桥与“任务分发八芯 → 汇总归流”动态视觉演出
 * - 无缝变形/演化为配备 Grace CPU + 双 B200 Superchip、直触式紫铜液冷板与冷热双循环管路的 GB200 1U 计算托盘
 */
import * as THREE from 'three';
import { createSculpturalMaterial, createFlowLineMaterial } from '../shaders.js';
import { clamp, lerp, smoothstep } from '../config.js';

export function createHgxGb200({ textures, clipUniforms }) {
  const root = new THREE.Group();
  root.name = 'HgxGb200Root';

  // HGX 8-GPU 基板中心坐标，确保 0 号位刚好落在世界原点 (0, 0, 0)
  const CENTER_X = 13.8;
  const CENTER_Z = 5.4;

  const boardMat = createSculpturalMaterial({
    color: 0x0c1413,
    map: textures.substrate,
    roughness: 0.45,
    metalness: 0.42,
    clipUniforms,
  });

  const titaniumMat = createSculpturalMaterial({
    color: 0x9aa6b0,
    map: textures.brushedMetal,
    roughness: 0.28,
    metalness: 0.88,
    clipUniforms,
  });

  const darkChassisMat = createSculpturalMaterial({
    color: 0x161e25,
    roughness: 0.34,
    metalness: 0.8,
    clipUniforms,
  });

  const copperMat = createSculpturalMaterial({
    color: 0xd89352,
    map: textures.brushedMetal,
    roughness: 0.22,
    metalness: 0.94,
    emissive: 0x301606,
    emissiveIntensity: 0.22,
    clipUniforms,
  });

  const siliconMat = createSculpturalMaterial({
    color: 0x142026,
    map: textures.dieFloorplan,
    roughness: 0.2,
    metalness: 0.85,
    emissive: 0x143318,
    emissiveIntensity: 0.45,
    clipUniforms,
  });

  const graceCpuMat = createSculpturalMaterial({
    color: 0x1c2832,
    map: textures.interposer,
    roughness: 0.24,
    metalness: 0.82,
    emissive: 0x183044,
    emissiveIntensity: 0.5,
    clipUniforms,
  });

  // ==================================================================
  // A. HGX B200 8-GPU 互联基板
  // ==================================================================
  const hgxGroup = new THREE.Group();

  // 主基板
  const boardGeo = new THREE.BoxGeometry(39.4, 0.55, 22.8);
  const boardMesh = new THREE.Mesh(boardGeo, boardMat);
  boardMesh.position.set(CENTER_X, -0.45, CENTER_Z);
  hgxGroup.add(boardMesh);

  // 基板周边精密钛金属骨架边框
  const railFront = new THREE.Mesh(new THREE.BoxGeometry(39.8, 0.72, 0.55), titaniumMat);
  railFront.position.set(CENTER_X, -0.38, CENTER_Z + 11.5);
  const railBack = railFront.clone();
  railBack.position.z = CENTER_Z - 11.5;
  const railLeft = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.72, 23.5), titaniumMat);
  railLeft.position.set(CENTER_X - 19.8, -0.38, CENTER_Z);
  const railRight = railLeft.clone();
  railRight.position.x = CENTER_X + 19.8;
  hgxGroup.add(railFront, railBack, railLeft, railRight);

  // 8 枚 B200 GPU 槽位坐标（索引 0 留给主英雄 B200 模型，索引 1–7 为同尺度姊妹 B200 模组）
  const gpuSlots = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      gpuSlots.push(new THREE.Vector3(col * 9.2, 0, row * 10.8));
    }
  }

  const sisterModules = [];
  const sisterGlowMaterials = [];

  for (let i = 1; i < 8; i++) {
    const pos = gpuSlots[i];
    const mod = new THREE.Group();
    mod.position.copy(pos);

    const sub = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 7.2), boardMat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(6.95, 0.2, 6.95), titaniumMat);
    frame.position.y = 0.2;

    const dieGlowMat = new THREE.MeshStandardMaterial({
      color: 0x26383e,
      map: textures.dieFloorplan,
      emissiveMap: textures.dieFloorplan,
      roughness: 0.24,
      metalness: 0.72,
      emissive: 0x76e649,
      emissiveIntensity: 0.32,
    });
    sisterGlowMaterials.push(dieGlowMat);

    const dieL = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 4.18), dieGlowMat);
    dieL.position.set(-1.05, 0.34, 0);
    const dieR = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.22, 4.18), dieGlowMat);
    dieR.position.set(1.05, 0.34, 0);
    const seamStrip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 4.12), copperMat);
    seamStrip.position.set(0, 0.34, 0);

    // 两侧叠层 HBM3e 显存阵列条
    const hbmL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.23, 4.1), titaniumMat);
    hbmL.position.set(-2.5, 0.34, 0);
    const hbmR = hbmL.clone();
    hbmR.position.x = 2.5;

    mod.add(sub, frame, dieL, dieR, seamStrip, hbmL, hbmR);
    hgxGroup.add(mod);
    sisterModules.push(mod);
  }

  // 中央 4 颗 NVSwitch 互联交换芯片
  const switchPositions = [4.6, 10.7, 16.9, 23.0].map((x) => new THREE.Vector3(x, 0.22, CENTER_Z));
  for (const sp of switchPositions) {
    const sw = new THREE.Group();
    sw.position.copy(sp);
    const swSub = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.2, 2.4), darkChassisMat);
    const swDie = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 1.5), copperMat);
    swDie.position.y = 0.16;
    sw.add(swSub, swDie);
    hgxGroup.add(sw);
  }

  // 全互联 NVLink 光铜拱桥（每颗 GPU 连向相邻 NVSwitch，形成八芯一体的呼吸光网）
  const nvlinkMat = createFlowLineMaterial({
    colorA: 0x76e649,
    colorB: 0xd9a25f,
    speed: 1.9,
    density: 2.5,
    opacity: 0.9,
    additive: true,
  });

  const allReduceMat = createFlowLineMaterial({
    colorA: 0xf6d5a3,
    colorB: 0x76e649,
    speed: 2.6,
    density: 2.0,
    opacity: 0.95,
    additive: true,
  });

  for (let g = 0; g < 8; g++) {
    const gp = gpuSlots[g];
    const swIdxA = Math.min(3, Math.floor(g % 4));
    const swIdxB = Math.max(0, swIdxA - 1);
    for (const sIdx of new Set([swIdxA, swIdxB])) {
      const sp = switchPositions[sIdx];
      const mid = gp.clone().lerp(sp, 0.5);
      mid.y = 1.65 + (g % 2) * 0.45;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(gp.x, 0.48, gp.z),
        mid,
        new THREE.Vector3(sp.x, 0.45, sp.z),
      );
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 22, 0.085, 6, false), nvlinkMat);
      hgxGroup.add(mesh);
    }
  }

  // 分布式计算：8 枚算力分片自中心派发到 8 颗 GPU，再沿高速拱桥汇总于中央光冠
  const crownPos = new THREE.Vector3(CENTER_X, 5.2, CENTER_Z);
  const crownMesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.95, 0),
    new THREE.MeshStandardMaterial({
      color: 0xe6f8d8,
      emissive: 0x76e649,
      emissiveIntensity: 1.1,
      roughness: 0.15,
      metalness: 0.7,
      transparent: true,
      opacity: 0.9,
    }),
  );
  crownMesh.position.copy(crownPos);
  hgxGroup.add(crownMesh);

  const reduceArcsGroup = new THREE.Group();
  const taskPackets = [];
  const packetGeo = new THREE.OctahedronGeometry(0.38, 0);
  for (let g = 0; g < 8; g++) {
    const gp = gpuSlots[g];
    const ctrl = gp.clone().lerp(crownPos, 0.52);
    ctrl.y += 2.6;
    const arcCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(gp.x, 0.65, gp.z),
      ctrl,
      crownPos.clone(),
    );
    const arcTube = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 24, 0.055, 6, false), allReduceMat);
    reduceArcsGroup.add(arcTube);

    const pkt = new THREE.Mesh(
      packetGeo,
      new THREE.MeshBasicMaterial({
        color: g % 2 === 0 ? 0xa6ff68 : 0xf6d5a3,
        transparent: true,
        opacity: 0.95,
      }),
    );
    reduceArcsGroup.add(pkt);
    taskPackets.push({ mesh: pkt, curve: arcCurve, index: g });
  }
  hgxGroup.add(reduceArcsGroup);
  root.add(hgxGroup);

  // ==================================================================
  // B. GB200 Grace-Blackwell 1U 双节点液冷计算托盘
  // ==================================================================
  const gb200Group = new THREE.Group();
  gb200Group.position.set(CENTER_X, 0, CENTER_Z);

  // 1U 精密黑钛托盘底壳、拉丝钛侧轨与雕塑感棱边线框
  const trayBase = new THREE.Mesh(new THREE.BoxGeometry(38.0, 0.52, 23.6), boardMat);
  trayBase.position.y = -0.35;
  const trayEdge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(38.4, 0.65, 23.9)),
    new THREE.LineBasicMaterial({ color: 0xd9a25f, transparent: true, opacity: 0.48 }),
  );
  trayEdge.position.y = -0.2;
  const traySideL = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.85, 23.8), titaniumMat);
  traySideL.position.set(-19.1, 0.32, 0);
  const traySideR = traySideL.clone();
  traySideR.position.x = 19.1;
  const trayFrontBezel = new THREE.Mesh(new THREE.BoxGeometry(38.8, 1.75, 0.65), darkChassisMat);
  trayFrontBezel.position.set(0, 0.32, 11.9);
  const bezelSliver = new THREE.Mesh(
    new THREE.BoxGeometry(28.0, 0.16, 0.72),
    new THREE.MeshBasicMaterial({ color: 0x76e649 }),
  );
  bezelSliver.position.set(0, 0.32, 11.94);
  for (const sx of [-1, 1]) {
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.4, 1.35), copperMat);
    latch.position.set(sx * 18.2, 0.32, 12.6);
    gb200Group.add(latch);
  }
  gb200Group.add(trayBase, trayEdge, traySideL, traySideR, trayFrontBezel, bezelSliver);

  // 两套对称 GB200 Superchip 模组（每套：1 颗中央 Grace CPU + 2 颗 B200 Blackwell GPU + NVLink-C2C 金脉）
  const coldPlateGroup = new THREE.Group();
  const c2cMat = createFlowLineMaterial({
    colorA: 0xf6d5a3,
    colorB: 0x76e649,
    speed: 2.0,
    density: 3.0,
    opacity: 0.92,
    additive: true,
  });

  for (const nodeSide of [-1, 1]) {
    const nx = nodeSide * 9.2;
    // Grace CPU 位于节点后端中央
    const grace = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.38, 6.4), graceCpuMat);
    grace.position.set(nx, 0.16, -5.2);
    const graceTrim = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(6.0, 0.42, 6.6)),
      new THREE.LineBasicMaterial({ color: 0x76d6f5, transparent: true, opacity: 0.68 }),
    );
    graceTrim.position.copy(grace.position);
    gb200Group.add(grace, graceTrim);

    // 双 B200 GPU 并列于前端
    for (const gxOff of [-4.0, 4.0]) {
      const gpu = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.38, 6.4), siliconMat);
      gpu.position.set(nx + gxOff, 0.18, 3.8);
      const gpuTrim = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(6.6, 0.42, 6.6)),
        new THREE.LineBasicMaterial({ color: 0x76e649, transparent: true, opacity: 0.62 }),
      );
      gpuTrim.position.copy(gpu.position);
      gb200Group.add(gpu, gpuTrim);

      // NVLink-C2C 高速互连金桥（Grace CPU <-> B200 GPU）
      const c2cCurve = new THREE.LineCurve3(
        new THREE.Vector3(nx + gxOff * 0.45, 0.32, -2.0),
        new THREE.Vector3(nx + gxOff * 0.9, 0.32, 0.7),
      );
      gb200Group.add(new THREE.Mesh(new THREE.TubeGeometry(c2cCurve, 8, 0.12, 6, false), c2cMat));

      // 直触式精雕紫铜微水道液冷板（悬于 GPU 上方，配镀镍顶盖边框）
      const plate = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.44, 6.0), copperMat);
      plate.position.set(nx + gxOff, 0.72, 3.8);
      const plateCap = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.1, 4.8), titaniumMat);
      plateCap.position.set(nx + gxOff, 0.98, 3.8);
      coldPlateGroup.add(plate, plateCap);
    }

    // Grace CPU 顶置紫铜液冷板
    const cpuPlate = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.4, 5.8), copperMat);
    cpuPlate.position.set(nx, 0.7, -5.2);
    const cpuCap = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.1, 4.6), titaniumMat);
    cpuCap.position.set(nx, 0.94, -5.2);
    coldPlateGroup.add(cpuPlate, cpuCap);
  }
  gb200Group.add(coldPlateGroup);

  // 托盘内直触式冷热双循环液冷管路（冰蓝进水 -> 经过冷板吸热 -> 炽琥珀回水）
  const coolantLoopMat = createFlowLineMaterial({
    colorA: 0x48b8d8,
    colorB: 0xe87846,
    speed: 1.5,
    density: 2.2,
    opacity: 0.94,
    additive: false,
    thermalGradient: true,
  });

  for (const nodeSide of [-1, 1]) {
    const nx = nodeSide * 9.2;
    const loopPts = [
      new THREE.Vector3(nx - 6.8, 0.95, -11.4), // 后置冷液快接入口（冰蓝）
      new THREE.Vector3(nx - 5.2, 1.02, -5.2),
      new THREE.Vector3(nx - 4.0, 1.04, 3.8),   // 流经左 B200 冷板
      new THREE.Vector3(nx, 1.04, 5.8),
      new THREE.Vector3(nx + 4.0, 1.04, 3.8),   // 流经右 B200 冷板吸热升温
      new THREE.Vector3(nx + 2.2, 1.02, -5.2),  // 流经 Grace CPU 冷板
      new THREE.Vector3(nx + 5.8, 0.95, -11.4), // 后置热液回流出口（炽琥珀）
    ];
    const loopCurve = new THREE.CatmullRomCurve3(loopPts, false, 'catmullrom', 0.25);
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 44, 0.24, 10, false), coolantLoopMat);
    coldPlateGroup.add(pipe);
  }

  // 后端盲插 NVLink 高速背板金手指连接器组
  for (let c = -3; c <= 3; c++) {
    const conn = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 1.1), copperMat);
    conn.position.set(c * 4.6, 0.22, -12.1);
    gb200Group.add(conn);
  }

  root.add(gb200Group);

  // ------------------------------------------------------------------
  // 帧更新
  // ------------------------------------------------------------------
  function update({
    time,
    hgxReveal = 0,     // 0..1 HGX 8-GPU 基板显现与组装进度
    allReducePhase = 0,// 0..1 分布式算力分流与汇总周期
    gb200Morph = 0,    // 0..1 从 HGX 平滑演化为 GB200 1U 液冷计算托盘
    coldPlateLift = 0, // 0..1 液冷板轻微抬升以显露内部双 B200 + Grace CPU
  }) {
    const anyVis = hgxReveal > 0.005 || gb200Morph > 0.005;
    root.visible = anyVis;
    if (!anyVis) return;

    // A) HGX 8-GPU 阶段
    const hgxAlpha = clamp(hgxReveal * (1.0 - smoothstep(0.18, 0.55, gb200Morph)), 0, 1);
    hgxGroup.visible = hgxAlpha > 0.01;
    if (hgxGroup.visible) {
      hgxGroup.position.y = lerp(-2.4, 0, smoothstep(0, 0.35, hgxReveal));
      const boardScale = lerp(0.88, 1.0, smoothstep(0, 0.4, hgxReveal));
      boardMesh.scale.set(boardScale, 1, boardScale);

      // 7 颗姊妹 B200 依次稳健落位
      sisterModules.forEach((mod, i) => {
        const localDrop = smoothstep(0.08 + i * 0.04, 0.32 + i * 0.04, hgxReveal);
        mod.visible = localDrop > 0.01;
        mod.position.y = lerp(3.4, 0, localDrop);
        mod.scale.setScalar(lerp(0.65, 1.0, localDrop));

        // 算力分流与汇聚时逐颗点亮核心（保持光刻版图细节清晰）
        const workGlow = 0.22 + 0.48 * Math.sin(clamp(allReducePhase * 2.2 - i * 0.08, 0, 1) * Math.PI);
        sisterGlowMaterials[i].emissiveIntensity = workGlow;
      });

      nvlinkMat.uniforms.uTime.value = time;
      nvlinkMat.uniforms.uIntensity.value = smoothstep(0.28, 0.62, hgxReveal) * hgxAlpha * 1.1;

      allReduceMat.uniforms.uTime.value = time;
      allReduceMat.uniforms.uIntensity.value = smoothstep(0.35, 0.65, hgxReveal) * hgxAlpha * 1.25;

      // 8 枚算力分片在 GPU 与中央汇总光冠间往返奔流
      const cycle = (allReducePhase * 1.6 + time * 0.14) % 1.0;
      const goingOut = cycle < 0.5;
      const u = goingOut ? 1.0 - cycle * 2.0 : (cycle - 0.5) * 2.0;
      taskPackets.forEach(({ mesh, curve, index }) => {
        const t = clamp(u + Math.sin(index * 0.7) * 0.05, 0.02, 0.98);
        curve.getPoint(t, mesh.position);
        mesh.rotation.set(time * 2.1 + index, time * 1.7, 0);
        mesh.scale.setScalar(hgxAlpha * (0.75 + 0.35 * Math.sin(t * Math.PI)));
      });
      crownMesh.rotation.set(time * 0.5, time * 0.9, 0);
      crownMesh.scale.setScalar(Math.max(0.001, hgxAlpha * (0.85 + 0.32 * Math.sin(cycle * Math.PI * 2))));
    }

    // B) GB200 1U 液冷计算托盘阶段
    const gbAlpha = smoothstep(0.15, 0.52, gb200Morph);
    gb200Group.visible = gbAlpha > 0.01;
    if (gb200Group.visible) {
      gb200Group.scale.setScalar(lerp(0.86, 1.0, gbAlpha));
      gb200Group.position.y = lerp(2.2, 0, gbAlpha);
      coldPlateGroup.position.y = lerp(2.2, 0.0, smoothstep(0.35, 0.75, gb200Morph)) + coldPlateLift * 1.8;
      coolantLoopMat.uniforms.uTime.value = time;
      coolantLoopMat.uniforms.uIntensity.value = gbAlpha * 1.15;
      c2cMat.uniforms.uTime.value = time;
      c2cMat.uniforms.uIntensity.value = gbAlpha * 1.2;
    }
  }

  function getAnchors() {
    root.updateMatrixWorld(true);
    const toWorld = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(root.matrixWorld);
    return {
      hgxCenter: toWorld(CENTER_X, 0.8, CENTER_Z),
      hgxCrown: toWorld(CENTER_X, 5.2, CENTER_Z),
      gb200Center: toWorld(CENTER_X, 0.6, CENTER_Z),
      trayCorners: [
        toWorld(CENTER_X - 19, 0.5, CENTER_Z - 11.8),
        toWorld(CENTER_X + 19, 0.5, CENTER_Z - 11.8),
        toWorld(CENTER_X + 19, 0.5, CENTER_Z + 11.8),
        toWorld(CENTER_X - 19, 0.5, CENTER_Z + 11.8),
      ],
    };
  }

  return { root, update, getAnchors, CENTER_X, CENTER_Z };
}
