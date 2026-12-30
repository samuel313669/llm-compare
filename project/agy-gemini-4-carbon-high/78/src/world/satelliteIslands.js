import * as THREE from 'three';
import { SATELLITE_ISLANDS, SATELLITE_MAP, SMALL_ISLETS } from './constants.js';
import { mulberry32, lerp } from '../utils/math.js';
import {
  GeometryCollector,
  createInvertedRockGeometry,
  createCrystalClusterMesh,
  composeMatrix,
} from '../utils/geometry.js';

export function createSatelliteIslands(scene, materials, flagAnchors) {
  const group = new THREE.Group();
  group.name = 'satelliteIslands';

  const matRegistry = {
    ...materials,
    canopy0: materials.canopies[0],
    canopy1: materials.canopies[1],
    canopy2: materials.canopies[2],
    canopy3: materials.canopies[3],
  };

  const col = new GeometryCollector();
  const rng = mulberry32(8801);

  // Dynamic handles returned for deterministic animation in dynamics.js
  const animHandles = {
    airshipGroup: null,
    airshipBasePos: new THREE.Vector3(),
    mooringRingWorld: new THREE.Vector3(),
    mooringLine: null,
    propellers: [],
    craneBoomPivot: null,
    craneHookCable: null,
    craneCrate: null,
    waterwheelPivot: null,
    waterwheelDrops: null,
    waterwheelDropData: [],
    waterwheelWorldCenter: new THREE.Vector3(),
    bellPivot: null,
    bellHammerPivot: null,
    bellIslandWorldPos: new THREE.Vector3(),
    lighthouseBeamPivot: null,
    vineyardFoliage: null,
    vineyardBaseData: [],
    laundryItems: [],
    isletGroups: [],
  };

  // 0. Base Floating Inverted-Cone Rock, Top Cap, Vines & Bottom Crystals/Roots for all 6 Satellite Islands
  SATELLITE_ISLANDS.forEach((isl, idx) => {
    const islGroup = new THREE.Group();
    islGroup.position.copy(isl.center);

    const rockGeo = createInvertedRockGeometry({
      rTop: isl.rTop,
      depth: isl.rockDepth,
      radialSegs: 40,
      heightSegs: 20,
      seed: 200 + idx * 37,
    });
    const rockMesh = new THREE.Mesh(rockGeo, materials.cliffRock);
    rockMesh.castShadow = true;
    rockMesh.receiveShadow = true;
    islGroup.add(rockMesh);

    // Top island stone/turf cap
    const capMat = isl.id === 'ruins' || isl.id === 'monastery' ? 'grassLawn' : 'creamStone';
    col.addCylinder(
      capMat,
      isl.center.x,
      isl.yTop - 0.35,
      isl.center.z,
      isl.rTop * 0.96,
      isl.rTop * 0.98,
      0.8,
      32
    );

    // Hanging rim vines on each satellite island
    for (let v = 0; v < 14; v++) {
      const va = (v / 14) * Math.PI * 2 + rng() * 0.2;
      const vx = isl.center.x + Math.sin(va) * (isl.rTop * 0.95);
      const vz = isl.center.z + Math.cos(va) * (isl.rTop * 0.95);
      const vLen = 3.5 + rng() * 5.5;
      col.addCone('vineLeaf', vx, isl.yTop - 1.2 - vLen * 0.5, vz, 0.35, vLen, 5, Math.PI, 0, 0);
    }

    // Bottom small crystal cluster or ancient roots
    if (idx % 2 === 0) {
      const cr = createCrystalClusterMesh(materials.crystalBlue, {
        count: 9,
        spread: 1.8,
        minLen: 3.2,
        maxLen: 8.5,
        pointDown: true,
        seed: 910 + idx * 19,
      });
      cr.position.set(0, -isl.rockDepth + 1.5, 0);
      islGroup.add(cr);
    } else {
      for (let r = 0; r < 4; r++) {
        const ra = (r / 4) * Math.PI * 2 + 0.4;
        col.addCone(
          'oldWood',
          isl.center.x + Math.cos(ra) * 1.2,
          isl.yTop - isl.rockDepth - 1.5,
          isl.center.z + Math.sin(ra) * 1.2,
          0.55,
          7.5,
          6,
          Math.PI + Math.sin(ra) * 0.2,
          0,
          Math.cos(ra) * 0.2
        );
      }
    }

    group.add(islGroup);
  });

  // =========================================================================
  // 8.1 飞艇港岛 (Airship Port Island)
  // =========================================================================
  {
    const isl = SATELLITE_MAP.airship;
    const cx = isl.center.x;
    const cy = isl.yTop;
    const cz = isl.center.z;
    // Outward direction toward cloud sea
    const outYaw = Math.atan2(isl.ux, isl.uz);
    const fx = Math.sin(outYaw);
    const fz = Math.cos(outYaw);
    const rx = Math.cos(outYaw);
    const rz = -Math.sin(outYaw);

    // Stone dock apron
    col.addCylinder('whiteStone', cx, cy + 0.2, cz, 25, 25.5, 0.5, 24);

    // Wooden Trestle Pier extending 26m out over the cloud sea (木栈桥码头伸向云海)
    const pierStart = 18;
    const pierLen = 26;
    const pierCenterDist = pierStart + pierLen * 0.5;
    const px = cx + fx * pierCenterDist;
    const pz = cz + fz * pierCenterDist;
    col.addBox('oldWood', px, cy + 0.65, pz, 8.4, 0.55, pierLen, 0, outYaw, 0);
    // Timber trestle bents & diagonal braces beneath pier
    for (let b = 0; b < 5; b++) {
      const dist = pierStart + 3 + b * 5.4;
      const bx = cx + fx * dist;
      const bz = cz + fz * dist;
      const legH = 7.5 + b * 2.2;
      for (const side of [-3.4, 3.4]) {
        col.addCylinder('oldWood', bx + rx * side, cy + 0.4 - legH * 0.5, bz + rz * side, 0.28, 0.24, legH, 6);
      }
      col.addBoxBetween(
        'oldWood',
        new THREE.Vector3(bx - rx * 3.4, cy - 1.2, bz - rz * 3.4),
        new THREE.Vector3(bx + rx * 3.4, cy - 5.2, bz + rz * 3.4),
        0.22,
        0.22
      );
    }

    // Bollards (缆桩), Rope Coils (绳卷), Cargo Crates (货箱) & Wooden Barrels (木桶) on pier
    for (let k = 0; k < 5; k++) {
      const dist = pierStart + 3 + k * 5.2;
      for (const side of [-3.7, 3.7]) {
        const kx = cx + fx * dist + rx * side;
        const kz = cz + fz * dist + rz * side;
        col.addCylinder('darkIron', kx, cy + 1.35, kz, 0.26, 0.32, 0.9, 8);
        if (k % 2 === 0) {
          // Coiled rope next to bollard
          col.addCylinder('ropeMat', kx - rx * Math.sign(side) * 0.75, cy + 1.05, kz - rz * Math.sign(side) * 0.75, 0.52, 0.56, 0.28, 10);
        }
      }
    }
    // Crates & Barrels cluster
    const cargoBaseX = cx + fx * (pierStart + 8) - rx * 2.0;
    const cargoBaseZ = cz + fz * (pierStart + 8) - rz * 2.0;
    col.addBox('oldWood', cargoBaseX, cy + 1.55, cargoBaseZ, 1.5, 1.3, 1.5, 0, outYaw + 0.1, 0);
    col.addBox('oldWood', cargoBaseX + fx * 1.6, cy + 1.45, cargoBaseZ + fz * 1.6, 1.3, 1.1, 1.3, 0, outYaw - 0.2, 0);
    col.addBox('oldWood', cargoBaseX + fx * 0.7, cy + 2.6, cargoBaseZ + fz * 0.7, 1.2, 1.0, 1.2, 0, outYaw + 0.3, 0);
    for (let br = 0; br < 4; br++) {
      col.addCylinder(
        'oldWood',
        cargoBaseX + rx * (3.6 + (br % 2) * 0.95),
        cy + 1.45,
        cargoBaseZ + rz * (3.6 + (br % 2) * 0.95) + fx * ((br >> 1) * 0.95),
        0.42,
        0.38,
        1.1,
        10
      );
    }

    // Port Warehouse (一间仓库) & Overhead Line of Colorful Signal Flags (码头上方挂着一排信号旗)
    const whX = cx - fx * 7.5 - rx * 10.5;
    const whZ = cz - fz * 7.5 - rz * 10.5;
    col.addBox('creamStone', whX, cy + 4.0, whZ, 14.5, 7.6, 9.6, 0, outYaw, 0);
    col.addCone('copperRoof', whX, cy + 9.8, whZ, 9.6, 4.0, 4, 0, outYaw + Math.PI * 0.25, 0);
    col.addBox('oldWood', whX + rx * 4.85, cy + 2.4, whZ + rz * 4.85, 0.3, 4.2, 3.8, 0, outYaw, 0);

    // Overhead signal flag mast & pennant line between Warehouse roof and Mooring Tower!
    const mastA = new THREE.Vector3(whX + fx * 5.0, cy + 10.8, whZ + fz * 5.0);
    const towerX = cx + fx * 7.5 + rx * 8.5;
    const towerZ = cz + fz * 7.5 + rz * 8.5;
    const mastB = new THREE.Vector3(towerX, cy + 16.5, towerZ);
    col.addBoxBetween('ropeMat', mastA, mastB, 0.08, 0.08);
    const sigCount = 9;
    for (let sf = 1; sf < sigCount; sf++) {
      const u = sf / sigCount;
      const fp = new THREE.Vector3().lerpVectors(mastA, mastB, u);
      fp.y -= Math.sin(u * Math.PI) * 1.2;
      col.addCone(`canopy${sf % 4}`, fp.x, fp.y - 0.65, fp.z, 0.52, 1.3, 3, Math.PI, outYaw, 0);
    }

    // Tall Mooring Tower with Top Golden Mooring Ring (系泊塔，塔顶有系泊环)
    const mtH = 23.0;
    col.addCylinder('whiteStone', towerX, cy + mtH * 0.35, towerZ, 2.4, 3.4, mtH * 0.7, 12);
    col.addCylinder('darkIron', towerX, cy + mtH * 0.85, towerZ, 1.1, 2.1, mtH * 0.3, 8);
    col.addCylinder('copperRoof', towerX, cy + mtH + 0.6, towerZ, 2.1, 2.2, 0.6, 12);
    const ringPos = new THREE.Vector3(towerX, cy + mtH + 1.8, towerZ);
    const mRingGeo = new THREE.TorusGeometry(0.95, 0.18, 8, 16);
    col.add('goldTrim', mRingGeo, composeMatrix(ringPos.x, ringPos.y, ringPos.z, 0, outYaw, 0));
    mRingGeo.dispose();
    animHandles.mooringRingWorld.copy(ringPos);

    // Moored Airship swaying gently beside Mooring Tower (飞艇：骨架肋和补丁气囊、舷窗和螺旋桨吊舱、船尾尾舵)
    const airshipGroup = new THREE.Group();
    const blimpBase = new THREE.Vector3(
      towerX + fx * 19.5 + rx * 5.0,
      cy + mtH + 2.5,
      towerZ + fz * 19.5 + rz * 5.0
    );
    airshipGroup.position.copy(blimpBase);
    airshipGroup.rotation.y = outYaw - 0.35; // Nose (-Z local) pointed toward mooring tower!
    animHandles.airshipGroup = airshipGroup;
    animHandles.airshipBasePos.copy(blimpBase);

    const aCol = new GeometryCollector();
    // Hull envelope (elongated along local Z, nose at -Z = -15.5)
    const hullGeo = new THREE.SphereGeometry(1, 24, 16);
    aCol.add('airshipEnvelope', hullGeo, composeMatrix(0, 0, 0, Math.PI * 0.5, 0, 0, 5.4, 15.5, 5.2));
    hullGeo.dispose();
    // Raised external structural rib hoops & longitudinal keel ribs (气囊骨架肋)
    for (let rb = -4; rb <= 4; rb++) {
      const zz = rb * 2.8;
      const frac = 1 - (zz / 15.8) * (zz / 15.8);
      const rad = Math.sqrt(Math.max(0.1, frac)) * 5.38;
      const hoop = new THREE.TorusGeometry(rad, 0.11, 6, 20);
      aCol.add('oldWood', hoop, composeMatrix(0, 0, zz));
      hoop.dispose();
    }
    aCol.addCylinder('goldTrim', 0, 0, -15.6, 0.15, 0.75, 1.4, 8, -Math.PI * 0.5, 0, 0); // Nose cone mooring cap

    // Underslung Gondola with Glowing Portholes (吊舱与舷窗)
    aCol.addBox('oldWood', 0, -6.5, -0.5, 2.8, 2.3, 10.6);
    aCol.addBox('copperRoof', 0, -5.25, -0.5, 3.0, 0.35, 11.0);
    // Struts suspending gondola from hull
    for (const sz of [-3.8, 0, 3.2]) {
      for (const sx of [-1.2, 1.2]) {
        aCol.addCylinder('darkIron', sx, -4.4, sz, 0.06, 0.06, 2.4, 5);
      }
    }
    // Glowing Portholes along both sides of gondola
    for (let p = -3; p <= 2; p++) {
      for (const side of [-1.44, 1.44]) {
        aCol.addCylinder('warmWindow', side, -6.4, p * 1.55, 0.36, 0.36, 0.14, 10, 0, 0, Math.PI * 0.5);
      }
    }

    // Tail Fins & Rudders at Stern (+Z = +12.8) (船尾有尾舵)
    aCol.addBox('canopy0', 0, 3.2, 12.2, 0.22, 4.6, 4.8); // Upper vertical rudder
    aCol.addBox('canopy0', 0, -2.8, 12.2, 0.22, 3.6, 4.2); // Lower vertical fin
    aCol.addBox('creamStone', -3.4, 0, 12.0, 4.8, 0.22, 4.4); // Port elevator
    aCol.addBox('creamStone', 3.4, 0, 12.0, 4.8, 0.22, 4.4); // Starboard elevator

    airshipGroup.add(aCol.buildGroup(matRegistry));

    // Twin Spinning Propellers mounted on Gondola Outriggers (螺旋桨)
    for (const side of [-2.4, 2.4]) {
      const propPivot = new THREE.Group();
      propPivot.position.set(side, -6.4, 1.5);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 8), materials.darkIron);
      hub.rotation.x = Math.PI * 0.5;
      propPivot.add(hub);
      for (let bl = 0; bl < 3; bl++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.85, 0.08), materials.goldTrim);
        blade.rotation.z = (bl / 3) * Math.PI * 2;
        blade.position.set(
          -Math.sin(blade.rotation.z) * 0.85,
          Math.cos(blade.rotation.z) * 0.85,
          0.25
        );
        propPivot.add(blade);
      }
      airshipGroup.add(propPivot);
      animHandles.propellers.push(propPivot);
    }
    group.add(airshipGroup);

    // Dynamic Mooring Cable connecting Mooring Tower Ring to Airship Nose (系泊缆随之绷紧和放松)
    const cablePts = Array.from({ length: 12 }, () => new THREE.Vector3());
    const cableGeo = new THREE.BufferGeometry().setFromPoints(cablePts);
    const cableLine = new THREE.Line(
      cableGeo,
      new THREE.LineBasicMaterial({ color: 0x3f362c, linewidth: 2 })
    );
    cableLine.frustumCulled = false;
    group.add(cableLine);
    animHandles.mooringLine = cableLine;

    // Animated Derrick Crane on Pier Hoisting a Cargo Crate (8.1 & 14.2: 起重吊臂正吊着一只货箱，吊上放下)
    const craneBase = new THREE.Vector3(
      cx + fx * (pierStart + 3.5) + rx * 2.6,
      cy + 0.9,
      cz + fz * (pierStart + 3.5) + rz * 2.6
    );
    col.addBox('whiteStone', craneBase.x, craneBase.y + 0.6, craneBase.z, 2.6, 1.2, 2.6, 0, outYaw, 0);
    col.addCylinder('darkIron', craneBase.x, craneBase.y + 4.8, craneBase.z, 0.35, 0.45, 7.6, 8);

    const cranePivot = new THREE.Group();
    cranePivot.position.set(craneBase.x, craneBase.y + 1.4, craneBase.z);
    cranePivot.rotation.y = outYaw + 0.35;
    // Angled timber jib boom reaching out to (0, 9.2, 7.6) in local cranePivot space
    const boomMesh = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 11.8), materials.oldWood);
    boomMesh.position.set(0, 4.7, 3.8);
    boomMesh.rotation.x = -0.86;
    boomMesh.castShadow = true;
    cranePivot.add(boomMesh);
    const tieRod = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 8.2, 6), materials.darkIron);
    tieRod.position.set(0, 7.8, 3.8);
    tieRod.rotation.x = Math.PI * 0.44;
    cranePivot.add(tieRod);

    const hookCable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), materials.ropeMat);
    hookCable.position.set(0, 7.2, 7.5);
    cranePivot.add(hookCable);

    const suspendedCrate = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.45, 1.65), materials.oldWood);
    suspendedCrate.position.set(0, 4.6, 7.5);
    suspendedCrate.castShadow = true;
    cranePivot.add(suspendedCrate);

    group.add(cranePivot);
    animHandles.craneBoomPivot = cranePivot;
    animHandles.craneHookCable = hookCable;
    animHandles.craneCrate = suspendedCrate;
  }

  // =========================================================================
  // 8.2 钟塔岛 (Bell Tower Island)
  // =========================================================================
  {
    const isl = SATELLITE_MAP.belltower;
    const cx = isl.center.x;
    const cy = isl.yTop;
    const cz = isl.center.z;
    animHandles.bellIslandWorldPos.set(cx, cy + 22, cz);

    // Direction pointing back toward Main Island (where suspension bridge departs!)
    const inYaw = Math.atan2(-isl.ux, -isl.uz);
    const fx = Math.sin(inYaw);
    const fz = Math.cos(inYaw);

    // High Freestanding Square Bell Tower (方形塔身、四面大钟面、尖拱窗钟室、可见大钟、铜绿尖顶与风向标)
    col.addBox('whiteStone', cx, cy + 1.0, cz, 10.6, 2.0, 10.6);
    col.addBox('whiteStone', cx, cy + 10.2, cz, 8.2, 16.4, 8.2);
    // Corner buttresses
    for (const bx of [-4.2, 4.2]) {
      for (const bz of [-4.2, 4.2]) {
        col.addBox('creamStone', cx + bx, cy + 9.5, cz + bz, 1.2, 15.0, 1.2);
      }
    }
    col.addBox('creamStone', cx, cy + 18.8, cz, 9.0, 0.9, 9.0);

    // Four Large Clock Dials (四面大钟面)
    for (let d = 0; d < 4; d++) {
      const da = d * (Math.PI * 0.5);
      col.addCylinder(
        'clockFace',
        cx + Math.sin(da) * 4.18,
        cy + 14.8,
        cz + Math.cos(da) * 4.18,
        2.05,
        2.05,
        0.18,
        20,
        Math.PI * 0.5,
        da,
        0
      );
    }

    // Open Pointed-Arch Belfry Chamber (钟室开着尖拱窗)
    const belfY = cy + 19.2;
    const belfH = 7.2;
    for (const px of [-3.1, 3.1]) {
      for (const pz of [-3.1, 3.1]) {
        col.addBox('whiteStone', cx + px, belfY + belfH * 0.5, cz + pz, 1.6, belfH, 1.6);
      }
    }
    // Pointed arch tops on all 4 belfry faces
    for (let face = 0; face < 4; face++) {
      const fa = face * (Math.PI * 0.5);
      const rtx = Math.cos(fa);
      const rtz = -Math.sin(fa);
      const ffx = Math.sin(fa) * 3.1;
      const ffz = Math.cos(fa) * 3.1;
      col.addBoxBetween(
        'creamStone',
        new THREE.Vector3(cx + ffx - rtx * 2.5, belfY + 4.8, cz + ffz - rtz * 2.5),
        new THREE.Vector3(cx + ffx, belfY + 6.9, cz + ffz),
        0.85,
        1.2
      );
      col.addBoxBetween(
        'creamStone',
        new THREE.Vector3(cx + ffx + rtx * 2.5, belfY + 4.8, cz + ffz + rtz * 2.5),
        new THREE.Vector3(cx + ffx, belfY + 6.9, cz + ffz),
        0.85,
        1.2
      );
    }
    col.addBox('creamStone', cx, belfY + belfH + 0.45, cz, 8.8, 0.9, 8.8);

    // Steep Copper-Green Spire & Golden Weathervane (铜绿尖顶和风向标)
    const spireBaseY = belfY + belfH + 0.9;
    col.addCone('copperRoof', cx, spireBaseY + 5.6, cz, 5.8, 11.2, 4, 0, Math.PI * 0.25, 0);
    const vaneY = spireBaseY + 11.2;
    col.addCylinder('goldTrim', cx, vaneY + 1.4, cz, 0.08, 0.14, 2.8, 6);
    col.addBox('goldTrim', cx + 0.45, vaneY + 2.35, cz, 2.2, 0.35, 0.08);
    col.addCone('goldTrim', cx + 1.65, vaneY + 2.35, cz, 0.35, 0.7, 4, 0, 0, -Math.PI * 0.5);

    // Animated Swinging Bronze Great Bell & Clapper Hammer inside Belfry (14.2: 钟敲响，钟锤摆动)
    const bellPivot = new THREE.Group();
    bellPivot.position.set(cx, belfY + 5.8, cz);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.45, 0.65), materials.oldWood);
    bellPivot.add(yoke);
    const bellBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.9, 2.05, 3.1, 18),
      materials.bronzeBell
    );
    bellBody.position.y = -1.75;
    bellBody.castShadow = true;
    bellPivot.add(bellBody);
    const bellLip = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.2, 8, 18), materials.bronzeBell);
    bellLip.rotation.x = Math.PI * 0.5;
    bellLip.position.y = -3.25;
    bellPivot.add(bellLip);

    const hammerPivot = new THREE.Group();
    hammerPivot.position.set(0, -0.4, 0);
    const hammerRod = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.1, 6), materials.darkIron);
    hammerRod.position.y = -1.55;
    hammerPivot.add(hammerRod);
    const hammerBall = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), materials.goldTrim);
    hammerBall.position.y = -3.15;
    hammerPivot.add(hammerBall);
    bellPivot.add(hammerPivot);

    group.add(bellPivot);
    animHandles.bellPivot = bellPivot;
    animHandles.bellHammerPivot = hammerPivot;

    // Small Gatehouse at Tower Foot where Suspension Bridge Departs (塔脚有一座小门楼，悬索桥从这里出发)
    const ghX = cx + fx * 17.5;
    const ghZ = cz + fz * 17.5;
    const rtx = Math.cos(inYaw);
    const rtz = -Math.sin(inYaw);
    for (const side of [-1, 1]) {
      col.addBox('whiteStone', ghX + rtx * side * 2.9, cy + 2.8, ghZ + rtz * side * 2.9, 1.8, 5.6, 3.4, 0, inYaw, 0);
    }
    col.addBox('creamStone', ghX, cy + 6.3, ghZ, 7.8, 1.6, 3.6, 0, inYaw, 0);
    col.addCone('copperRoof', ghX, cy + 8.3, ghZ, 5.4, 2.4, 4, 0, inYaw + Math.PI * 0.25, 0);
    // Paved walkway from tower base to gatehouse
    col.addBoxBetween('whiteStone', new THREE.Vector3(cx + fx * 5, cy + 0.15, cz + fz * 5), new THREE.Vector3(ghX, cy + 0.15, ghZ), 4.6, 0.4);
  }

  // =========================================================================
  // 8.3 修道院岛 (Monastery Island)
  // =========================================================================
  {
    const isl = SATELLITE_MAP.monastery;
    const cx = isl.center.x;
    const cy = isl.yTop;
    const cz = isl.center.z;

    // Upper Monastery Platform (+3.8m above island rim so terraced vineyards step down around the sunny south/west slope!)
    const mY = cy + 3.8;
    const mX = cx - 3.5;
    const mZ = cz - 3.5;
    col.addCylinder('whiteStone', mX, cy + 1.9, mZ, 16.5, 18.2, 3.8, 24);
    col.addCylinder('grassLawn', mX, mY + 0.08, mZ, 16.0, 16.0, 0.16, 20);

    // Small Cloistered Monastery: Chapel + Slim Bell Turret + Enclosed Cloister Courtyard + Stone Well
    // Chapel on north side of cloister
    col.addBox('whiteStone', mX, mY + 4.1, mZ - 7.5, 13.4, 8.2, 6.2);
    col.addCone('copperRoof', mX, mY + 9.8, mZ - 7.5, 8.6, 3.4, 4, 0, Math.PI * 0.25, 0);
    col.addBox('warmWindow', mX, mY + 4.6, mZ - 10.65, 1.8, 3.4, 0.2);
    // Monastery slim bell turret
    col.addBox('whiteStone', mX - 6.2, mY + 7.2, mZ - 7.5, 3.2, 14.4, 3.2);
    col.addCone('copperRoof', mX - 6.2, mY + 16.2, mZ - 7.5, 2.5, 3.8, 4, 0, Math.PI * 0.25, 0);

    // Three enclosing Cloister Arcade Wings forming quiet quadrangle courtyard
    col.addBox('creamStone', mX - 6.4, mY + 2.3, mZ + 0.5, 2.6, 4.6, 11.2);
    col.addBox('copperRoof', mX - 6.4, mY + 5.1, mZ + 0.5, 3.0, 1.1, 11.6);
    col.addBox('creamStone', mX + 6.4, mY + 2.3, mZ + 0.5, 2.6, 4.6, 11.2);
    col.addBox('copperRoof', mX + 6.4, mY + 5.1, mZ + 0.5, 3.0, 1.1, 11.6);
    col.addBox('creamStone', mX, mY + 2.3, mZ + 6.4, 15.4, 4.6, 2.6);
    col.addBox('copperRoof', mX, mY + 5.1, mZ + 6.4, 15.8, 1.1, 3.0);

    // Stone Well in center of Cloister Courtyard (院中一口井)
    col.addCylinder('whiteStone', mX, mY + 0.55, mZ, 1.15, 1.25, 1.1, 12);
    col.addCylinder('darkOpening', mX, mY + 1.05, mZ, 0.85, 0.85, 0.15, 10);
    col.addCylinder('oldWood', mX - 0.95, mY + 1.65, mZ, 0.08, 0.08, 2.2, 6);
    col.addCylinder('oldWood', mX + 0.95, mY + 1.65, mZ, 0.08, 0.08, 2.2, 6);
    col.addCone('copperRoof', mX, mY + 3.0, mZ, 1.45, 0.9, 4, 0, Math.PI * 0.25, 0);

    // Stepped Contour Terraced Vineyards & Swaying Grapevines (阶梯式葡萄园，一排排葡萄架顺着等高线排列)
    const vineInstances = [];
    const terraceTiers = [
      { r: 19.5, y: cy + 2.5, aStart: -0.9, aEnd: 1.9, count: 14 },
      { r: 24.2, y: cy + 1.2, aStart: -1.0, aEnd: 2.0, count: 17 },
      { r: 28.8, y: cy + 0.0, aStart: -0.85, aEnd: 1.85, count: 19 },
    ];
    for (const tier of terraceTiers) {
      for (let i = 0; i < tier.count; i++) {
        const u = i / (tier.count - 1);
        const a = lerp(tier.aStart, tier.aEnd, u);
        const vx = mX + Math.sin(a) * tier.r;
        const vz = mZ + Math.cos(a) * tier.r;
        // Contour stone terrace curb & wooden trellis post + rail
        col.addBox('weatheredStone', vx, tier.y - 0.55, vz, 3.2, 1.3, 1.2, 0, a, 0);
        col.addCylinder('oldWood', vx, tier.y + 0.85, vz, 0.09, 0.09, 1.7, 5);
        if (i < tier.count - 1) {
          const aNext = lerp(tier.aStart, tier.aEnd, (i + 1) / (tier.count - 1));
          col.addBoxBetween(
            'oldWood',
            new THREE.Vector3(vx, tier.y + 1.45, vz),
            new THREE.Vector3(mX + Math.sin(aNext) * tier.r, tier.y + 1.45, mZ + Math.cos(aNext) * tier.r),
            0.12,
            0.12
          );
        }
        vineInstances.push({ x: vx, y: tier.y + 1.35, z: vz, a, phase: rng() * Math.PI * 2 });
      }
    }

    const vineLeafGeo = new THREE.SphereGeometry(0.95, 7, 6);
    const vineyardMesh = new THREE.InstancedMesh(vineLeafGeo, materials.vineLeaf, vineInstances.length);
    vineyardMesh.castShadow = true;
    vineInstances.forEach((v, idx) => {
      vineyardMesh.setMatrixAt(idx, composeMatrix(v.x, v.y, v.z, 0, v.a, 0, 1.45, 0.75, 0.65));
    });
    vineyardMesh.instanceMatrix.needsUpdate = true;
    group.add(vineyardMesh);
    animHandles.vineyardFoliage = vineyardMesh;
    animHandles.vineyardBaseData = vineInstances;

    // Wine Press House at base of vineyard slope (坡下有一间压榨房)
    const phX = cx + 16.5;
    const phZ = cz + 14.0;
    col.addBox('creamStone', phX, cy + 2.3, phZ, 7.2, 4.6, 5.8, 0, 0.6, 0);
    col.addCone('terracottaRoof', phX, cy + 5.9, phZ, 5.3, 2.6, 4, 0, 0.6 + Math.PI * 0.25, 0);
    // Exterior timber wine press vat & barrels
    col.addCylinder('oldWood', phX - 4.4, cy + 1.1, phZ + 1.8, 1.35, 1.25, 1.8, 12);
    col.addCylinder('darkIron', phX - 4.4, cy + 2.5, phZ + 1.8, 0.14, 0.14, 2.2, 8);
    col.addBox('oldWood', phX - 4.4, cy + 3.4, phZ + 1.8, 2.2, 0.22, 0.35, 0, 0.4, 0);
  }

  // =========================================================================
  // 8.4 水车岛 (Waterwheel Island — Highest Satellite Island, Aqueduct Source)
  // =========================================================================
  {
    const isl = SATELLITE_MAP.waterwheel;
    const cx = isl.center.x; // 0
    const cy = isl.yTop;     // 42.0
    const cz = isl.center.z; // -240.0

    // Circular Stone Masonry Reservoir feeding the Aqueduct at south edge (z = -220) (圆形石砌蓄水池)
    const resZ = cz + 16.5; // -223.5
    col.addCylinder('whiteStone', cx, cy + 1.4, resZ, 9.6, 10.2, 2.8, 24);
    col.addCylinder('waterSurface', cx, cy + 2.65, resZ, 8.6, 8.6, 0.35, 22);

    // Small Stone & Copper Pump House beside reservoir (一座小泵房)
    const pumpX = cx + 12.8;
    const pumpZ = cz + 6.0;
    col.addBox('whiteStone', pumpX, cy + 3.2, pumpZ, 7.4, 6.4, 6.4);
    col.addCone('copperRoof', pumpX, cy + 8.0, pumpZ, 5.6, 3.2, 4, 0, Math.PI * 0.25, 0);
    col.addBox('warmWindow', pumpX - 3.75, cy + 3.5, pumpZ, 0.2, 2.0, 1.5);
    // Iron intake pipe connecting pump house to reservoir
    col.addBoxBetween(
      'darkIron',
      new THREE.Vector3(pumpX - 3.2, cy + 2.1, pumpZ),
      new THREE.Vector3(cx + 8.2, cy + 2.1, resZ),
      0.75,
      0.75
    );

    // Stone Support Piers & Elevated Wooden Flume Trough from Giant Waterwheel to Reservoir
    const wheelX = cx - 4.5;
    const wheelY = cy + 11.5;
    const wheelZ = cz - 4.5;
    animHandles.waterwheelWorldCenter.set(wheelX, wheelY, wheelZ);

    col.addBox('whiteStone', wheelX - 2.6, cy + 6.0, wheelZ, 2.0, 12.0, 4.4);
    col.addBox('whiteStone', wheelX + 2.6, cy + 6.0, wheelZ, 2.0, 12.0, 4.4);
    // Elevated stone & wood flume catching water from top of wheel (Y = cy + 20) down to reservoir (cy + 2.8)
    col.addBoxBetween(
      'oldWood',
      new THREE.Vector3(wheelX + 0.5, cy + 19.5, wheelZ + 4.5),
      new THREE.Vector3(cx, cy + 3.0, resZ - 6.5),
      2.2,
      1.1
    );

    // Giant Turning Wooden Waterwheel (24m diameter: 木制轮辐，斗板上带着水，转动时水从斗板洒落)
    const wheelPivot = new THREE.Group();
    wheelPivot.position.set(wheelX, wheelY, wheelZ);
    const wCol = new GeometryCollector();
    const wheelR = 11.8;
    const wheelW = 3.2;

    // Axle hub
    wCol.addCylinder('darkIron', 0, 0, 0, 0.65, 0.65, wheelW + 3.2, 10, 0, 0, Math.PI * 0.5);

    // Dual wooden outer rims (24 segments) + 12 radial spokes + 24 water-carrying buckets!
    const bucketCount = 24;
    for (let b = 0; b < bucketCount; b++) {
      const a0 = (b / bucketCount) * Math.PI * 2;
      const a1 = ((b + 1) / bucketCount) * Math.PI * 2;
      for (const sideX of [-wheelW * 0.5, wheelW * 0.5]) {
        const p0 = new THREE.Vector3(sideX, Math.sin(a0) * wheelR, Math.cos(a0) * wheelR);
        const p1 = new THREE.Vector3(sideX, Math.sin(a1) * wheelR, Math.cos(a1) * wheelR);
        wCol.addBoxBetween('oldWood', p0, p1, 0.42, 0.55);
        if (b % 2 === 0) {
          wCol.addBoxBetween('oldWood', new THREE.Vector3(sideX, 0, 0), p0, 0.34, 0.38);
        }
      }
      // Bucket paddle + gleaming water inside bucket
      const bmY = Math.sin(a0) * (wheelR - 0.35);
      const bmZ = Math.cos(a0) * (wheelR - 0.35);
      wCol.addBox('oldWood', 0, bmY, bmZ, wheelW - 0.2, 0.32, 1.35, -a0, 0, 0);
      wCol.addBox('waterSurface', 0, bmY + 0.18, bmZ, wheelW - 0.5, 0.26, 0.95, -a0, 0, 0);
    }
    wheelPivot.add(wCol.buildGroup(matRegistry));
    group.add(wheelPivot);
    animHandles.waterwheelPivot = wheelPivot;

    // Animated Water Droplets/Streams spilling from rising/turning Waterwheel Buckets!
    const dropCount = 36;
    const dropGeo = new THREE.SphereGeometry(0.32, 6, 6);
    const dropMesh = new THREE.InstancedMesh(dropGeo, materials.waterSurface, dropCount);
    const dropData = [];
    for (let i = 0; i < dropCount; i++) {
      dropData.push({
        seedPhase: i / dropCount,
        xOff: (rng() - 0.5) * 2.4,
        angSpawn: lerp(-0.35, 1.35, rng()),
      });
      dropMesh.setMatrixAt(i, composeMatrix(wheelX, wheelY, wheelZ, 0, 0, 0, 0.8, 1.8, 0.8));
    }
    dropMesh.instanceMatrix.needsUpdate = true;
    group.add(dropMesh);
    animHandles.waterwheelDrops = dropMesh;
    animHandles.waterwheelDropData = dropData;
  }

  // =========================================================================
  // 8.5 灯塔岛 (Lighthouse Island — Lowest & Farthest Outer Island)
  // =========================================================================
  {
    const isl = SATELLITE_MAP.lighthouse;
    const cx = isl.center.x;
    const cy = isl.yTop; // -26.0
    const cz = isl.center.z;

    // Slender Tall Banded Lighthouse (塔身条带纹样、玻璃灯室、铜顶、光束照向云海)
    const lhX = cx + 3.0;
    const lhZ = cz + 5.0;
    const shaftH = 27.5;
    col.addCylinder('whiteStone', lhX, cy + 1.2, lhZ, 4.8, 5.4, 2.4, 20);
    col.addCylinder('lighthouseWall', lhX, cy + 2.4 + shaftH * 0.5, lhZ, 2.55, 4.35, shaftH, 20);
    // Gallery balcony & railing
    const galY = cy + 2.4 + shaftH;
    col.addCylinder('whiteStone', lhX, galY + 0.45, lhZ, 3.6, 2.7, 0.9, 20);
    col.addCylinder('darkIron', lhX, galY + 1.3, lhZ, 3.45, 3.45, 0.85, 18);
    // Glowing Glass Lantern Room + Copper Dome Roof
    col.addCylinder('lighthouseGlass', lhX, galY + 3.1, lhZ, 2.2, 2.2, 3.8, 16);
    const cupGeo = new THREE.SphereGeometry(2.45, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    col.add('copperRoof', cupGeo, composeMatrix(lhX, galY + 4.9, lhZ));
    cupGeo.dispose();
    col.addCylinder('goldTrim', lhX, galY + 8.1, lhZ, 0.08, 0.16, 1.8, 6);

    const lanternLight = new THREE.PointLight(0xffd269, 3.2, 95, 1.4);
    lanternLight.position.set(lhX, galY + 3.1, lhZ);
    group.add(lanternLight);

    // Sweeping Volumetric Lighthouse Beam over the Cloud Sea (灯塔的光束缓缓扫过云海)
    const beamPivot = new THREE.Group();
    beamPivot.position.set(lhX, galY + 3.1, lhZ);
    const coneLen = 195;
    const beamConeGeo = new THREE.ConeGeometry(28, coneLen, 20, 1, true);
    // Tip of cone at origin, opening outward along +Z tilted slightly downward toward cloud sea
    beamConeGeo.translate(0, -coneLen * 0.5, 0);
    beamConeGeo.rotateX(-Math.PI * 0.5 - 0.24);
    const beamConeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xffe08a) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalView;
        void main() {
          vUv = uv;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying vec3 vNormalView;
        uniform vec3 uColor;
        void main() {
          // vUv.y = 1 at tip (lantern), 0 at far open mouth
          float longitudinal = pow(vUv.y, 1.45) * smoothstep(0.0, 0.25, vUv.y);
          float rim = pow(abs(vNormalView.z), 1.35);
          float alpha = longitudinal * (0.35 + 0.65 * rim) * 0.24;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const beamMesh = new THREE.Mesh(beamConeGeo, beamConeMat);
    beamMesh.renderOrder = 5;
    beamPivot.add(beamMesh);
    group.add(beamPivot);
    animHandles.lighthouseBeamPivot = beamPivot;

    // Keeper's Cottage, Leaning Wooden Ladder & Clothesline with Laundry (守塔人小屋，门前晾着衣物，墙边靠着梯子)
    const cotX = cx - 8.5;
    const cotZ = cz - 3.5;
    col.addBox('whiteStone', cotX, cy + 2.4, cotZ, 7.6, 4.8, 5.8, 0, 0.3, 0);
    col.addCone('terracottaRoof', cotX, cy + 6.1, cotZ, 5.5, 2.6, 4, 0, 0.3 + Math.PI * 0.25, 0);
    col.addBox('creamStone', cotX - 2.2, cy + 5.8, cotZ - 1.2, 1.0, 4.2, 1.0); // Chimney
    col.addBox('warmWindow', cotX + 1.4, cy + 2.5, cotZ + 2.95, 1.3, 1.3, 0.2, 0, 0.3, 0);
    col.addBox('oldWood', cotX - 1.2, cy + 1.8, cotZ + 2.95, 1.3, 2.4, 0.2, 0, 0.3, 0);

    // Wooden Ladder leaning against cottage side wall (墙边靠着梯子)
    const ladBase = new THREE.Vector3(cotX + 4.4, cy, cotZ - 0.5);
    const ladTop = new THREE.Vector3(cotX + 3.5, cy + 4.7, cotZ - 0.5);
    for (const zOff of [-0.32, 0.32]) {
      col.addBoxBetween(
        'oldWood',
        new THREE.Vector3(ladBase.x, ladBase.y, ladBase.z + zOff),
        new THREE.Vector3(ladTop.x, ladTop.y, ladTop.z + zOff),
        0.12,
        0.12
      );
    }
    for (let rung = 1; rung <= 8; rung++) {
      const u = rung / 9;
      col.addBox(
        'oldWood',
        lerp(ladBase.x, ladTop.x, u),
        lerp(ladBase.y, ladTop.y, u),
        ladBase.z,
        0.1,
        0.08,
        0.72
      );
    }

    // Clothesline in front of cottage with colorful swaying laundry (门前晾着衣物)
    const postA = new THREE.Vector3(cotX - 4.2, cy, cotZ + 6.4);
    const postB = new THREE.Vector3(cotX + 3.2, cy, cotZ + 7.6);
    col.addCylinder('oldWood', postA.x, cy + 1.45, postA.z, 0.09, 0.1, 2.9, 6);
    col.addCylinder('oldWood', postB.x, cy + 1.45, postB.z, 0.09, 0.1, 2.9, 6);
    col.addBoxBetween(
      'ropeMat',
      new THREE.Vector3(postA.x, cy + 2.7, postA.z),
      new THREE.Vector3(postB.x, cy + 2.7, postB.z),
      0.05,
      0.05
    );
    for (let cl = 1; cl <= 4; cl++) {
      const u = cl / 5;
      const gx = lerp(postA.x, postB.x, u);
      const gz = lerp(postA.z, postB.z, u);
      const clothGeo = new THREE.BoxGeometry(0.95, 1.15, 0.08);
      clothGeo.translate(0, -0.57, 0);
      const cloth = new THREE.Mesh(clothGeo, materials.canopies[cl % 4]);
      cloth.position.set(gx, cy + 2.68, gz);
      cloth.rotation.y = 0.16;
      cloth.castShadow = true;
      group.add(cloth);
      animHandles.laundryItems.push({ mesh: cloth, phase: cl * 1.1 });
    }
  }

  // =========================================================================
  // 8.6 废墟岛 (Ruins Island — Half-Collapsed Temple, Toppled Columns & Scaffolding)
  // =========================================================================
  {
    const isl = SATELLITE_MAP.ruins;
    const cx = isl.center.x;
    const cy = isl.yTop; // -14.0
    const cz = isl.center.z;

    // Stepped Weathered Temple Stylobate
    col.addBox('weatheredStone', cx, cy + 0.55, cz, 21.0, 1.1, 15.0, 0, 0.4, 0);
    col.addBox('creamStone', cx - 1.5, cy + 1.35, cz - 0.8, 17.5, 0.55, 12.6, 0, 0.4, 0);

    const rot = 0.4;
    const cosR = Math.cos(rot);
    const sinR = Math.sin(rot);
    const toW = (lx, lz) => ({
      x: cx + lx * cosR + lz * sinR,
      z: cz - lx * sinR + lz * cosR,
    });

    // Intact Standing Half of Colonnade + Architrave + Partial Pediment (一部分柱廊还立着)
    const standingCols = [
      [-7.2, -5.0, 7.6],
      [-7.2, -1.6, 7.6],
      [-7.2, 1.8, 7.6],
      [-7.2, 5.0, 7.6],
      [-3.4, -5.0, 7.6],
      [0.4, -5.0, 7.6],
      [-3.4, 5.0, 5.2], // Broken half-height shaft
      [4.2, -5.0, 3.4],  // Broken stump
    ];
    for (const [lx, lz, ch] of standingCols) {
      const wp = toW(lx, lz);
      col.addCylinder('weatheredStone', wp.x, cy + 1.6 + ch * 0.5, wp.z, 0.55, 0.65, ch, 12);
      if (ch > 7.0) {
        // Carved capital
        col.addBox('whiteStone', wp.x, cy + 1.6 + ch + 0.35, wp.z, 1.55, 0.7, 1.55, 0, rot, 0);
      }
    }
    // Standing entablature & half-fractured triangular pediment over west colonnade
    const entP = toW(-7.2, 0);
    col.addBox('weatheredStone', entP.x, cy + 10.3, entP.z, 1.8, 1.4, 11.4, 0, rot, 0);
    const entN = toW(-3.4, -5.0);
    col.addBox('creamStone', entN.x, cy + 10.3, entN.z, 9.2, 1.4, 1.8, 0, rot, 0);
    // Half-pediment triangle
    col.addBoxBetween(
      'weatheredStone',
      new THREE.Vector3(toW(-7.2, -5.4).x, cy + 11.0, toW(-7.2, -5.4).z),
      new THREE.Vector3(toW(-7.2, -0.4).x, cy + 13.4, toW(-7.2, -0.4).z),
      1.5,
      1.3
    );

    // Toppled Stone Columns, Fractured Pediment & Capitals Scattered in Grass (石柱倾倒在地，断裂山花和柱头散落草丛)
    const fallen1 = toW(4.8, 2.2);
    col.addCylinder('weatheredStone', fallen1.x, cy + 2.1, fallen1.z, 0.58, 0.62, 5.4, 12, Math.PI * 0.5, 0.3, 0.85);
    const fallen2 = toW(9.6, 5.6);
    col.addCylinder('creamStone', fallen2.x, cy + 0.75, fallen2.z, 0.56, 0.58, 3.8, 12, Math.PI * 0.5, -0.4, 0.25);
    // Fallen carved capitals & fractured pediment wedge
    const capFall = toW(6.5, -1.8);
    col.addBox('whiteStone', capFall.x, cy + 2.0, capFall.z, 1.6, 0.8, 1.6, 0.35, 0.8, 0.2);
    const pedFall = toW(8.2, 8.8);
    col.addCone('weatheredStone', pedFall.x, cy + 0.9, pedFall.z, 2.6, 1.8, 3, 0.2, 1.1, 0.3);

    // Vines & Sapling Trees growing out of ruin cracks (藤蔓和小树从石缝里长出)
    const sap1 = toW(2.0, 1.5);
    col.addCylinder('oldWood', sap1.x, cy + 2.6, sap1.z, 0.16, 0.24, 2.2, 6);
    col.addSphere('oliveGreen', sap1.x, cy + 4.1, sap1.z, 1.7, 1.3, 1.7, 8);
    const sap2 = toW(-2.2, -1.8);
    col.addSphere('vineLeaf', sap2.x, cy + 2.0, sap2.z, 1.9, 0.6, 1.4, 7);

    // Wooden Restoration Scaffolding with Tools & Hoisted Stone Block (木脚手架、工具和吊起的石块)
    const scafCenter = toW(-3.2, 6.6);
    const sYaw = rot;
    // 6 vertical scaffold poles + 2 plank decks + cross braces
    for (let ix = -1; ix <= 1; ix++) {
      for (let iz = -0.5; iz <= 0.5; iz++) {
        const pp = toW(-3.2 + ix * 3.0, 6.6 + iz * 2.2);
        col.addCylinder('oldWood', pp.x, cy + 1.6 + 4.4, pp.z, 0.12, 0.14, 8.8, 6);
      }
    }
    col.addBox('oldWood', scafCenter.x, cy + 5.2, scafCenter.z, 6.8, 0.24, 2.6, 0, sYaw, 0);
    col.addBox('oldWood', scafCenter.x, cy + 8.4, scafCenter.z, 6.8, 0.24, 2.6, 0, sYaw, 0);
    // Tool chest & workbench tools on scaffold platform
    col.addBox('darkIron', scafCenter.x - 1.2, cy + 8.8, scafCenter.z, 0.95, 0.55, 0.65, 0, sYaw, 0);
    col.addBox('goldTrim', scafCenter.x + 0.6, cy + 8.65, scafCenter.z + 0.2, 0.8, 0.15, 0.35, 0, sYaw + 0.4, 0);

    // Jib pulley beam extending from top of scaffolding & suspended stone block mid-air (吊起的石块)
    const jibTip = toW(1.2, 6.8);
    col.addBoxBetween(
      'oldWood',
      new THREE.Vector3(scafCenter.x, cy + 10.2, scafCenter.z),
      new THREE.Vector3(jibTip.x, cy + 10.5, jibTip.z),
      0.28,
      0.28
    );
    col.addCylinder('ropeMat', jibTip.x, cy + 8.4, jibTip.z, 0.06, 0.06, 4.2, 6);
    col.addBox('whiteStone', jibTip.x, cy + 6.0, jibTip.z, 1.5, 1.1, 1.3, 0.05, sYaw + 0.2, -0.04);
  }

  // =========================================================================
  // 2.3 Four Scattered Small Rocky Islets (每块只有一棵树或一座小亭，缓慢转动浮动)
  // =========================================================================
  SMALL_ISLETS.forEach((isl, idx) => {
    const g = new THREE.Group();
    g.position.copy(isl.center);
    const rGeo = createInvertedRockGeometry({
      rTop: isl.rTop,
      depth: isl.depth,
      radialSegs: 20,
      heightSegs: 10,
      seed: 640 + idx * 29,
    });
    const rMesh = new THREE.Mesh(rGeo, materials.cliffRock);
    rMesh.castShadow = true;
    g.add(rMesh);

    const iCol = new GeometryCollector();
    iCol.addCylinder('grassLawn', 0, -0.15, 0, isl.rTop * 0.92, isl.rTop * 0.95, 0.45, 16);

    if (isl.feature === 'tree') {
      // Lone wind-sculpted tree
      iCol.addCylinder('oldWood', 0, 2.2, 0, 0.35, 0.58, 4.4, 8, 0.12, 0, -0.08);
      iCol.addSphere('oliveGreen', 0.4, 5.2, -0.2, 3.4, 2.3, 3.2, 10);
      iCol.addSphere('cypressGreen', -1.2, 4.5, 0.8, 2.2, 1.7, 2.2, 8);
    } else {
      // Lone small copper-domed stone gazebo (一座小亭)
      iCol.addCylinder('whiteStone', 0, 0.35, 0, 2.8, 3.1, 0.7, 12);
      for (let c = 0; c < 6; c++) {
        const ca = (c / 6) * Math.PI * 2;
        iCol.addCylinder('creamStone', Math.cos(ca) * 2.1, 2.2, Math.sin(ca) * 2.1, 0.18, 0.2, 3.1, 8);
      }
      const pDome = new THREE.SphereGeometry(2.5, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5);
      iCol.add('copperRoof', pDome, composeMatrix(0, 3.75, 0));
      pDome.dispose();
      iCol.addSphere('goldTrim', 0, 6.4, 0, 0.28);
    }

    g.add(iCol.buildGroup(matRegistry));
    group.add(g);
    animHandles.isletGroups.push({
      group: g,
      baseY: isl.yTop,
      phase: idx * 1.6,
    });
  });

  group.add(col.buildGroup(matRegistry));
  scene.add(group);
  return { group, ...animHandles };
}
