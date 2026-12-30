/**
 * 模型集 3：GB200 NVL72 整机柜巨构与超大规模数据中心圣殿
 * 与模型集 2 (GB200 1U 托盘) 保持 1:1 真实物理空间锚定：
 * - 英雄机柜中心同样位于 (13.8, 0, 5.4)，使第 6 章的 GB200 计算托盘直接滑入机柜槽位
 * - 18 层计算托盘 + 中段 9 层 NVLink 交换托盘 + 标志性背部铜缆背板竖琴脊柱
 * - 顶部/侧壁熔金输电母排（电力送进）与左右冷热液冷总管（冰蓝冷液输入 / 炽琥珀热液携热流出）
 * - 实例化超大规模数据中心机柜列阵、高架输电桥架与地底液冷主干道
 */
import * as THREE from 'three';
import { createSculpturalMaterial, createFlowLineMaterial } from '../shaders.js';
import { clamp, lerp, smoothstep } from '../config.js';

export function createNvl72Datacenter({ textures, clipUniforms, centerX = 13.8, centerZ = 5.4 }) {
  const root = new THREE.Group();
  root.name = 'Nvl72DatacenterRoot';
  root.position.set(centerX, 0, centerZ);

  const rackFrameMat = createSculpturalMaterial({
    color: 0x161d24,
    map: textures.brushedMetal,
    roughness: 0.3,
    metalness: 0.88,
    clipUniforms,
  });

  const titaniumTrimMat = createSculpturalMaterial({
    color: 0x9aa6b0,
    map: textures.brushedMetal,
    roughness: 0.25,
    metalness: 0.9,
    clipUniforms,
  });

  const trayDarkMat = createSculpturalMaterial({
    color: 0x0e1419,
    roughness: 0.38,
    metalness: 0.76,
    clipUniforms,
  });

  const copperMat = createSculpturalMaterial({
    color: 0xd99652,
    map: textures.brushedMetal,
    roughness: 0.22,
    metalness: 0.94,
    emissive: 0x3b1d07,
    emissiveIntensity: 0.25,
    clipUniforms,
  });

  // ==================================================================
  // A. 英雄单体 GB200 NVL72 整机柜（尺寸：41 × 88 × 27）
  // ==================================================================
  const heroRack = new THREE.Group();
  const RACK_W = 41.0;
  const RACK_H = 88.0;
  const RACK_D = 26.8;

  // 四根精密钛金属立柱与顶底基座
  const pillarGeo = new THREE.BoxGeometry(1.5, RACK_H, 1.8);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, rackFrameMat);
      p.position.set(sx * (RACK_W * 0.5 - 0.75), 0, sz * (RACK_D * 0.5 - 0.9));
      heroRack.add(p);
    }
  }
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(RACK_W + 0.8, 2.6, RACK_D + 0.8), rackFrameMat);
  topCap.position.y = RACK_H * 0.5 + 1.3;
  const botCap = new THREE.Mesh(new THREE.BoxGeometry(RACK_W + 0.8, 2.8, RACK_D + 0.8), rackFrameMat);
  botCap.position.y = -RACK_H * 0.5 - 1.4;
  // 顶冠发丝钛金属装饰条与整机柜立体建筑轮廓线
  const topRim = new THREE.Mesh(new THREE.BoxGeometry(RACK_W + 1.1, 0.45, RACK_D + 1.1), titaniumTrimMat);
  topRim.position.y = RACK_H * 0.5 + 2.4;
  const rackOutline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(RACK_W + 0.3, RACK_H + 0.4, RACK_D + 0.3)),
    new THREE.LineBasicMaterial({ color: 0xbac8d2, transparent: true, opacity: 0.35 }),
  );
  heroRack.add(topCap, botCap, topRim, rackOutline);

  // 27 层主体机架布局：上部 10 计算托盘 / 中段 9 NVLink 交换托盘 / 下部 8 计算托盘
  // 英雄 GB200 托盘位于 y = 0 附近，对应中上段交界处
  const TOTAL_SLOTS = 27;
  const slotStep = (RACK_H - 6.0) / TOTAL_SLOTS;
  const computeSliverMat = new THREE.MeshBasicMaterial({ color: 0x76e649 });
  const switchSliverMat = new THREE.MeshBasicMaterial({ color: 0xf6d5a3 });

  const slotYs = [];
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    const sy = -RACK_H * 0.5 + 4.4 + i * slotStep;
    slotYs.push(sy);
    const isSwitch = i >= 8 && i < 17; // 中段 9 层为 NVLink Switch 交换核心
    const isHeroSlot = i === 14;       // 预留微隙方便与英雄托盘无缝契合

    const tray = new THREE.Group();
    tray.position.set(0, sy, 0);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(RACK_W - 3.2, slotStep * 0.78, RACK_D - 2.4),
      trayDarkMat,
    );
    tray.add(body);

    // 前置发光状态缝（计算托盘为翡翠绿，交换核心为古铜金）
    const sliver = new THREE.Mesh(
      new THREE.BoxGeometry(isSwitch ? 22.0 : 28.0, 0.24, 0.3),
      isSwitch ? switchSliverMat : computeSliverMat,
    );
    sliver.position.set(0, 0, RACK_D * 0.5 - 1.1);
    tray.add(sliver);

    // 两侧锁扣
    for (const sx of [-1, 1]) {
      const tab = new THREE.Mesh(
        new THREE.BoxGeometry(0.6, slotStep * 0.55, 0.9),
        isSwitch ? copperMat : titaniumTrimMat,
      );
      tab.position.set(sx * (RACK_W * 0.5 - 2.2), 0, RACK_D * 0.5 - 0.8);
      tray.add(tab);
    }

    if (isHeroSlot) {
      tray.visible = false; // 由模型集 2 的精细 GB200 托盘直接滑入占据
    }
    heroRack.add(tray);
  }

  // ------------------------------------------------------------------
  // 背部标志性 NVLink 铜缆背板竖琴脊柱（连接所有 18 计算托盘至中段 9 交换托盘）
  // ------------------------------------------------------------------
  const backplaneGroup = new THREE.Group();
  const backplaneFlowMat = createFlowLineMaterial({
    colorA: 0xd9a25f,
    colorB: 0x76e649,
    speed: 2.1,
    density: 3.0,
    opacity: 0.94,
    additive: true,
  });

  // 实体紫铜背板垂直卡匣骨架
  for (let col = -2; col <= 2; col++) {
    const spineBar = new THREE.Mesh(new THREE.BoxGeometry(1.4, RACK_H - 6.0, 1.2), copperMat);
    spineBar.position.set(col * 6.4, 0, -RACK_D * 0.5 - 0.8);
    backplaneGroup.add(spineBar);
  }

  // 36 束高密度弧形铜光互联脊线：上下计算托盘向中段 9 层 NVLink 交换核心高速汇聚
  const switchCenterY = slotYs[12];
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    if (i >= 8 && i < 17) continue; // 计算托盘连向交换核心
    const ySrc = slotYs[i];
    const yDst = switchCenterY + ((i % 9) - 4) * (slotStep * 0.85);
    for (const lane of [-1, 1]) {
      const xPos = lane * (5.2 + (i % 3) * 4.4);
      const bulgeZ = -RACK_D * 0.5 - 2.6 - Math.abs(ySrc - yDst) * 0.14;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xPos, ySrc, -RACK_D * 0.5 - 0.4),
        new THREE.Vector3(xPos, lerp(ySrc, yDst, 0.3), bulgeZ),
        new THREE.Vector3(xPos * 0.86, lerp(ySrc, yDst, 0.7), bulgeZ * 1.02),
        new THREE.Vector3(xPos * 0.75, yDst, -RACK_D * 0.5 - 0.4),
      ]);
      const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.24, 6, false), backplaneFlowMat);
      backplaneGroup.add(cable);
    }
  }
  heroRack.add(backplaneGroup);

  // ------------------------------------------------------------------
  // 电力送进（左侧熔金母排）与液冷带走热量（右侧冰蓝供给 + 炽琥珀热回流总管）
  // ------------------------------------------------------------------
  const powerFlowMat = createFlowLineMaterial({
    colorA: 0xf6d5a3,
    colorB: 0xd9a25f,
    speed: 1.85,
    density: 3.5,
    opacity: 0.96,
    additive: true,
  });

  const coldSupplyMat = createFlowLineMaterial({
    colorA: 0x35a8d8,
    colorB: 0x9ef0ff,
    speed: 1.65,
    density: 3.2,
    opacity: 0.94,
    additive: true,
  });

  const hotReturnMat = createFlowLineMaterial({
    colorA: 0xe86e38,
    colorB: 0xffc078,
    speed: -1.75,
    density: 3.2,
    opacity: 0.95,
    additive: true,
  });

  // 电力竖向铜金主母排（自顶部汇流桥架向下送入每一层）
  const powerBusGeo = new THREE.CylinderGeometry(0.65, 0.65, RACK_H + 8, 10);
  const powerBusCore = new THREE.Mesh(powerBusGeo, copperMat);
  powerBusCore.position.set(-RACK_W * 0.5 - 1.6, 2, -2.5);
  heroRack.add(powerBusCore);

  const powerCurve = new THREE.LineCurve3(
    new THREE.Vector3(-RACK_W * 0.5 - 1.6, RACK_H * 0.5 + 8, -2.5),
    new THREE.Vector3(-RACK_W * 0.5 - 1.6, -RACK_H * 0.5, -2.5),
  );
  heroRack.add(new THREE.Mesh(new THREE.TubeGeometry(powerCurve, 32, 0.92, 8, false), powerFlowMat));

  // 右侧双液冷垂直总管：冰蓝冷液下行送入 + 炽琥珀热液上行带出热量
  const coldX = RACK_W * 0.5 + 1.8;
  const hotX = RACK_W * 0.5 + 4.0;

  const coldMain = new THREE.LineCurve3(
    new THREE.Vector3(coldX, -RACK_H * 0.5 - 4, 2.2),
    new THREE.Vector3(coldX, RACK_H * 0.5 + 2, 2.2),
  );
  heroRack.add(new THREE.Mesh(new THREE.TubeGeometry(coldMain, 32, 0.95, 10, false), coldSupplyMat));

  const hotMain = new THREE.LineCurve3(
    new THREE.Vector3(hotX, -RACK_H * 0.5 - 2, -2.2),
    new THREE.Vector3(hotX, RACK_H * 0.5 + 6, -2.2),
  );
  heroRack.add(new THREE.Mesh(new THREE.TubeGeometry(hotMain, 32, 0.95, 10, false), hotReturnMat));

  // 水平支管接入各计算托盘（同时可见电力支线、冷液进水与热液出水）
  for (let i = 0; i < TOTAL_SLOTS; i += 2) {
    const sy = slotYs[i];
    // 电力注入支线
    const pBranch = new THREE.LineCurve3(
      new THREE.Vector3(-RACK_W * 0.5 - 1.6, sy, -2.5),
      new THREE.Vector3(-RACK_W * 0.5 + 1.4, sy, -2.5),
    );
    heroRack.add(new THREE.Mesh(new THREE.TubeGeometry(pBranch, 6, 0.34, 6, false), powerFlowMat));

    // 冰蓝冷液进入托盘
    const cBranch = new THREE.LineCurve3(
      new THREE.Vector3(coldX, sy, 2.2),
      new THREE.Vector3(RACK_W * 0.5 - 1.4, sy, 2.2),
    );
    heroRack.add(new THREE.Mesh(new THREE.TubeGeometry(cBranch, 6, 0.34, 6, false), coldSupplyMat));

    // 炽琥珀热液带出热量
    const hBranch = new THREE.LineCurve3(
      new THREE.Vector3(RACK_W * 0.5 - 1.4, sy, -2.2),
      new THREE.Vector3(hotX, sy, -2.2),
    );
    heroRack.add(new THREE.Mesh(new THREE.TubeGeometry(hBranch, 6, 0.34, 6, false), hotReturnMat));
  }

  root.add(heroRack);

  // ==================================================================
  // B. 超大规模数据中心列阵圣殿（实例化机柜矩阵 + 高架金脉母线 + 地底液冷干道）
  // ==================================================================
  const hallGroup = new THREE.Group();

  // 黑曜石建筑地坪与精细建筑网格线
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x090f14,
    roughness: 0.28,
    metalness: 0.72,
  });
  const floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(820, 960), floorMat);
  floorMesh.rotation.x = -Math.PI * 0.5;
  floorMesh.position.set(0, -RACK_H * 0.5 - 2.9, -110);
  hallGroup.add(floorMesh);

  const floorGrid = new THREE.GridHelper(780, 48, 0x3b4d56, 0x18222a);
  floorGrid.position.set(0, -RACK_H * 0.5 - 2.75, -110);
  hallGroup.add(floorGrid);

  // 为远景伴随 NVL72 机柜程序化生成 27 层托盘正立面纹理（上 10 翠绿 + 中 9 铜金交换 + 下 8 翠绿）
  const rackFaceCanvas = document.createElement('canvas');
  rackFaceCanvas.width = 256;
  rackFaceCanvas.height = 512;
  const rctx = rackFaceCanvas.getContext('2d');
  rctx.fillStyle = '#0e141a';
  rctx.fillRect(0, 0, 256, 512);
  rctx.strokeStyle = 'rgba(180, 198, 210, 0.32)';
  rctx.lineWidth = 4;
  rctx.strokeRect(4, 4, 248, 504);
  for (let i = 0; i < 27; i++) {
    const y = 18 + i * 17.6;
    const isSwitch = i >= 10 && i < 19;
    rctx.fillStyle = '#182129';
    rctx.fillRect(16, y, 224, 12);
    rctx.fillStyle = isSwitch ? '#f5cfa0' : '#76e649';
    rctx.fillRect(isSwitch ? 44 : 28, y + 4.5, isSwitch ? 168 : 200, 2.8);
  }
  const rackFaceTex = new THREE.CanvasTexture(rackFaceCanvas);
  rackFaceTex.needsUpdate = true;

  // 成排机柜实例矩阵（围绕中央大走廊对称排布，形成宏伟建筑列柱透视）
  const rackCoords = [];
  const aisleSpacingX = 60;
  const rowSpacingZ = 52;
  for (let row = -5; row <= 3; row++) {
    for (let col of [-3, -2, -1, 0, 1, 2, 3]) {
      if (col === 0 && row >= 0) continue; // 中央大厅主轴与英雄机柜前方保持开阔礼仪通廊
      if (col === 1 && row === 0) continue; // 为英雄机柜右侧环视预留开阔视野
      const rx = col * aisleSpacingX + (col < 0 ? -16 : col > 0 ? 16 : 0);
      const rz = row * rowSpacingZ;
      rackCoords.push([rx, 0, rz]);
    }
  }

  const companionGeo = new THREE.BoxGeometry(RACK_W, RACK_H + 3.0, RACK_D);
  const companionSideMat = new THREE.MeshStandardMaterial({
    color: 0x161f27,
    map: textures.brushedMetal,
    roughness: 0.34,
    metalness: 0.82,
  });
  const companionFrontMat = new THREE.MeshStandardMaterial({
    color: 0x222d36,
    map: rackFaceTex,
    emissiveMap: rackFaceTex,
    emissive: 0xffffff,
    emissiveIntensity: 0.62,
    roughness: 0.36,
    metalness: 0.55,
  });
  const companionRacks = new THREE.InstancedMesh(
    companionGeo,
    [
      companionSideMat,
      companionSideMat,
      companionSideMat,
      companionSideMat,
      companionFrontMat,
      companionFrontMat,
    ],
    rackCoords.length,
  );

  // 每座机柜侧壁液冷光带（冰蓝）与电力金脉（古铜金）
  const sideCoolGeo = new THREE.BoxGeometry(0.95, RACK_H * 0.94, 0.95);
  const sideCoolMat = new THREE.MeshBasicMaterial({
    color: 0x48b8d8,
    transparent: true,
    opacity: 0.65,
  });
  const companionCool = new THREE.InstancedMesh(sideCoolGeo, sideCoolMat, rackCoords.length);

  const sidePowerMat = new THREE.MeshBasicMaterial({
    color: 0xd9a25f,
    transparent: true,
    opacity: 0.58,
  });
  const companionPower = new THREE.InstancedMesh(sideCoolGeo, sidePowerMat, rackCoords.length);

  const dummy = new THREE.Object3D();
  rackCoords.forEach(([rx, ry, rz], i) => {
    dummy.position.set(rx, ry, rz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    companionRacks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx + RACK_W * 0.5 + 1.2, ry, rz + 2.0);
    dummy.updateMatrix();
    companionCool.setMatrixAt(i, dummy.matrix);

    dummy.position.set(rx - RACK_W * 0.5 - 1.2, ry, rz - 2.0);
    dummy.updateMatrix();
    companionPower.setMatrixAt(i, dummy.matrix);
  });
  companionRacks.instanceMatrix.needsUpdate = true;
  companionCool.instanceMatrix.needsUpdate = true;
  companionPower.instanceMatrix.needsUpdate = true;
  hallGroup.add(companionRacks, companionCool, companionPower);

  // 高架铜金电力廊桥（横贯数据中心天顶）与地底冰蓝/炽琥珀液冷主动脉
  for (let col of [-2, -1, 0, 1, 2]) {
    const xLine = col * aisleSpacingX + (col < 0 ? -16 : col > 0 ? 16 : 0);
    const overheadCurve = new THREE.LineCurve3(
      new THREE.Vector3(xLine - 14, RACK_H * 0.5 + 9.5, -280),
      new THREE.Vector3(xLine - 14, RACK_H * 0.5 + 9.5, 190),
    );
    hallGroup.add(new THREE.Mesh(new THREE.TubeGeometry(overheadCurve, 24, 1.15, 6, false), powerFlowMat));

    const floorColdCurve = new THREE.LineCurve3(
      new THREE.Vector3(xLine + 16, -RACK_H * 0.5 - 2.3, -280),
      new THREE.Vector3(xLine + 16, -RACK_H * 0.5 - 2.3, 190),
    );
    hallGroup.add(new THREE.Mesh(new THREE.TubeGeometry(floorColdCurve, 24, 0.9, 6, false), coldSupplyMat));

    const floorHotCurve = new THREE.LineCurve3(
      new THREE.Vector3(xLine + 20, -RACK_H * 0.5 - 2.3, -280),
      new THREE.Vector3(xLine + 20, -RACK_H * 0.5 - 2.3, 190),
    );
    hallGroup.add(new THREE.Mesh(new THREE.TubeGeometry(floorHotCurve, 24, 0.85, 6, false), hotReturnMat));
  }

  root.add(hallGroup);

  // ------------------------------------------------------------------
  // 帧更新
  // ------------------------------------------------------------------
  function update({
    time,
    rackReveal = 0, // 0..1 英雄 NVL72 机柜建筑显现
    hallReveal = 0, // 0..1 超大规模数据中心列阵显现
  }) {
    const anyVis = rackReveal > 0.005 || hallReveal > 0.005;
    root.visible = anyVis;
    if (!anyVis) return;

    heroRack.visible = rackReveal > 0.005;
    if (heroRack.visible) {
      const rise = smoothstep(0, 0.45, rackReveal);
      heroRack.scale.set(1, lerp(0.84, 1.0, rise), 1);
      backplaneFlowMat.uniforms.uTime.value = time;
      backplaneFlowMat.uniforms.uIntensity.value = rise * 1.25;
      powerFlowMat.uniforms.uTime.value = time;
      powerFlowMat.uniforms.uIntensity.value = rise * 1.2;
      coldSupplyMat.uniforms.uTime.value = time;
      coldSupplyMat.uniforms.uIntensity.value = rise * 1.25;
      hotReturnMat.uniforms.uTime.value = time;
      hotReturnMat.uniforms.uIntensity.value = rise * 1.25;
    }

    hallGroup.visible = hallReveal > 0.01;
    if (hallGroup.visible) {
      const hRise = smoothstep(0, 0.65, hallReveal);
      hallGroup.position.y = lerp(-12, 0, hRise);
      companionFrontMat.emissiveIntensity = hRise * (0.55 + 0.18 * Math.sin(time * 2.1));
      sideCoolMat.opacity = hRise * 0.68;
      sidePowerMat.opacity = hRise * 0.6;
    }
  }

  function getAnchors() {
    root.updateMatrixWorld(true);
    const toWorld = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(root.matrixWorld);
    return {
      rackCenter: toWorld(0, 0, 0),
      rackTopLeft: toWorld(-RACK_W * 0.5, RACK_H * 0.5, RACK_D * 0.5),
      rackTopRight: toWorld(RACK_W * 0.5, RACK_H * 0.5, RACK_D * 0.5),
      rackBotLeft: toWorld(-RACK_W * 0.5, -RACK_H * 0.5, RACK_D * 0.5),
      rackBotRight: toWorld(RACK_W * 0.5, -RACK_H * 0.5, RACK_D * 0.5),
      powerBus: toWorld(-RACK_W * 0.5 - 1.6, 12, -2.5),
      coolantManifold: toWorld(RACK_W * 0.5 + 3.0, 12, 0),
      backplaneCenter: toWorld(0, 0, -RACK_D * 0.5 - 3.0),
    };
  }

  return { root, update, getAnchors };
}
