import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WORLD } from './constants.js';
import {
  GeometryCollector,
  addRibbedDome,
  addLampPost,
  addStatueOnPedestal,
  normalizeGeometry,
  composeMatrix,
} from '../utils/geometry.js';
import { lerp } from '../utils/math.js';

export function createSanctuary(scene, materials, flagAnchors) {
  const group = new THREE.Group();
  group.name = 'sanctuary';

  const col = new GeometryCollector();
  const Y0 = WORLD.UPPER_TERRACE_Y; // 30.0
  const CZ = WORLD.CATHEDRAL_CENTER.z; // -10.0

  // 1. Upper Sanctuary Plateau & Retaining Wall rising from Inner Terrace (Y=17 -> Y=30)
  {
    const segs = 56;
    const rx = WORLD.UPPER_TERRACE_R;
    const rz = WORLD.UPPER_TERRACE_R / 0.92;
    const zOff = WORLD.UPPER_TERRACE_Z_OFFSET;

    // Top stone terrace deck
    const cyl = normalizeGeometry(new THREE.CylinderGeometry(rx, rx + 0.8, 13.4, segs, 1));
    cyl.scale(1, 1, 1 / 0.92);
    col.add('whiteStone', cyl, composeMatrix(0, 23.3, zOff));

    // Articulated blind-arch pilasters & upper balustrade around terrace rim
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2 - Math.PI;
      const px = Math.sin(a) * (rx + 0.55);
      const pz = zOff + Math.cos(a) * (rz + 0.55);
      // Leave front Grand Staircase (|a| < 0.24) and rear Reservoir spillway (|a| > 2.92) open at balustrade
      col.addBox('creamStone', px, 23.5, pz, 1.35, 12.8, 0.95, 0, a, 0);
      if (Math.abs(a) >= 0.24 && Math.abs(a) <= 2.92) {
        const segW = ((2 * Math.PI * rx) / segs) * 1.05;
        col.addBox('whiteStone', Math.sin(a) * (rx - 0.35), Y0 + 0.58, zOff + Math.cos(a) * (rz - 0.35), segW, 1.05, 0.45, 0, a, 0);
      }
    }
  }

  // 2. Grand Staircase with Two Rest Landings, Balustrades & Lamp Posts (6.1: 大台阶、两段休息平台、栏杆和灯柱)
  {
    const stairW = 15.6;
    // Three stair flights + two flat rest platforms between z = 67.5 (Y=11.4) and z = 36.2 (Y=30.0)
    const flights = [
      { z0: 67.5, y0: 11.4, z1: 59.0, y1: 17.6, isLanding: false },
      { z0: 59.0, y0: 17.6, z1: 55.2, y1: 17.6, isLanding: true },
      { z0: 55.2, y0: 17.6, z1: 47.2, y1: 23.8, isLanding: false },
      { z0: 47.2, y0: 23.8, z1: 43.4, y1: 23.8, isLanding: true },
      { z0: 43.4, y0: 23.8, z1: 35.8, y1: Y0, isLanding: false },
    ];

    for (const fl of flights) {
      if (fl.isLanding) {
        const zm = (fl.z0 + fl.z1) * 0.5;
        const d = Math.abs(fl.z0 - fl.z1) + 0.3;
        col.addBox('creamStone', 0, fl.y0 * 0.5, zm, stairW + 2.4, fl.y0, d);
        col.addBox('whiteStone', 0, fl.y0 - 0.15, zm, stairW + 2.8, 0.35, d + 0.2);
        addLampPost(col, -(stairW * 0.5 + 0.75), fl.y0, zm, 0.95);
        addLampPost(col, stairW * 0.5 + 0.75, fl.y0, zm, 0.95);
      } else {
        const steps = 14;
        for (let s = 0; s < steps; s++) {
          const u = (s + 0.5) / steps;
          const sz = lerp(fl.z0, fl.z1, u);
          const sy = lerp(fl.y0, fl.y1, (s + 1) / steps);
          const stepD = Math.abs(fl.z0 - fl.z1) / steps + 0.16;
          col.addBox('whiteStone', 0, sy * 0.5, sz, stairW, sy, stepD);
        }
        // Sloped side balustrades
        for (const side of [-1, 1]) {
          const bx = side * (stairW * 0.5 + 0.65);
          col.addBoxBetween(
            'creamStone',
            new THREE.Vector3(bx, fl.y0 + 0.65, fl.z0),
            new THREE.Vector3(bx, fl.y1 + 0.65, fl.z1),
            0.95,
            1.25
          );
        }
      }
    }
    // Top & bottom staircase portal lamps
    addLampPost(col, -8.6, 11.4, 67.6, 1.0);
    addLampPost(col, 8.6, 11.4, 67.6, 1.0);
    addLampPost(col, -8.6, Y0, 35.6, 1.05);
    addLampPost(col, 8.6, Y0, 35.6, 1.05);
  }

  // 3. Ceremonial Plaza with Radial Pavement, Star Medallion & Flanking Rows of Distinct Statues (6.1: 礼仪广场与两侧雕像)
  {
    const pz = 23.6;
    const plazaDisc = new THREE.CylinderGeometry(13.2, 13.2, 0.16, 40);
    const plazaMesh = new THREE.Mesh(plazaDisc, materials.plazaPaving);
    plazaMesh.position.set(0, Y0 + 0.08, pz);
    plazaMesh.receiveShadow = true;
    group.add(plazaMesh);

    // 3D Raised Golden 8-Pointed Star Medallion Relief at Center of Ceremonial Plaza
    col.addCylinder('goldTrim', 0, Y0 + 0.18, pz, 2.2, 2.3, 0.12, 16);
    col.addBox('goldTrim', 0, Y0 + 0.22, pz, 3.3, 0.12, 3.3, 0, 0, 0);
    col.addBox('goldTrim', 0, Y0 + 0.22, pz, 3.3, 0.12, 3.3, 0, Math.PI * 0.25, 0);
    col.addCylinder('crystalBlue', 0, Y0 + 0.27, pz, 0.65, 0.65, 0.12, 12);

    // Two Flanking Rows of Heroic Statues on High Pedestals (形态各不相同: poses 0..5)
    const statueZList = [16.8, 23.6, 30.4];
    statueZList.forEach((sz, idx) => {
      addStatueOnPedestal(col, -13.6, Y0, sz, Math.PI * 0.5, idx, 1.05);
      addStatueOnPedestal(col, 13.6, Y0, sz, -Math.PI * 0.5, idx + 3, 1.05);
    });
  }

  // 4. The Grand Cathedral (6.2: 主殿 — 主穹顶、四个小穹顶、尖拱门廊、大玫瑰窗、半开大门、双钟楼、飞扶壁、尖塔)
  {
    // Stepped Cathedral Stylobate Plinth
    col.addBox('whiteStone', 0, Y0 + 0.7, CZ + 0.5, 39.0, 1.4, 46.0);
    col.addBox('creamStone', 0, Y0 + 1.65, CZ + 0.5, 37.2, 0.5, 44.2);

    const baseY = Y0 + 1.9; // 31.9

    // Central Nave (along Z) & Transept (along X) + Side Aisles + Rear Semicircular Apse
    col.addBox('whiteStone', 0, baseY + 9.2, CZ, 19.6, 18.4, 41.5); // High Clerestory Nave
    col.addBox('whiteStone', 0, baseY + 8.8, CZ, 34.0, 17.6, 18.2); // Transept arms
    col.addBox('creamStone', -13.2, baseY + 5.6, CZ, 7.2, 11.2, 37.0); // West side aisle
    col.addBox('creamStone', 13.2, baseY + 5.6, CZ, 7.2, 11.2, 37.0); // East side aisle
    // Copper-green pitched nave & transept roofs
    col.addBox('copperRoof', 0, baseY + 19.3, CZ, 20.4, 1.8, 42.0);
    col.addBox('copperRoof', 0, baseY + 18.4, CZ, 34.6, 1.6, 18.6);
    col.addBox('copperRoof', -13.4, baseY + 11.7, CZ, 7.6, 1.2, 37.4, 0, 0, 0.16);
    col.addBox('copperRoof', 13.4, baseY + 11.7, CZ, 7.6, 1.2, 37.4, 0, 0, -0.16);

    // Rear Semicircular Apse overlooking the Upper Reservoir (-Z)
    col.addCylinder('whiteStone', 0, baseY + 7.2, CZ - 21.0, 8.8, 9.2, 14.4, 18);
    const apseDome = new THREE.SphereGeometry(8.9, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
    col.add('copperRoof', apseDome, composeMatrix(0, baseY + 14.4, CZ - 21.0, 0, 0, 0, 1, 0.78, 1));

    // Clerestory Gothic Windows along Nave sides
    for (let bz = -16; bz <= 12; bz += 7) {
      for (const side of [-1, 1]) {
        col.addBox('warmWindow', side * 9.88, baseY + 14.2, CZ + bz, 0.25, 4.4, 2.1);
      }
    }

    // Flying Buttresses along both sides of the Cathedral with Pinnacle Spirelets (殿身两侧一排飞扶壁，扶壁顶端有小尖塔)
    const buttressZ = [-17.5, -10.5, -3.5, 3.5, 10.5];
    for (const bz of buttressZ) {
      for (const side of [-1, 1]) {
        const px = side * 21.2;
        const pz = CZ + bz;
        // Tall outer pier buttress
        col.addBox('whiteStone', px, baseY + 7.4, pz, 2.3, 14.8, 2.5);
        // Carved pinnacle spirelet atop pier (扶壁顶端有小尖塔)
        col.addBox('creamStone', px, baseY + 15.6, pz, 1.7, 1.8, 1.7);
        col.addCone('whiteStone', px, baseY + 18.6, pz, 1.15, 4.2, 4, 0, Math.PI * 0.25, 0);
        col.addSphere('goldTrim', px, baseY + 20.9, pz, 0.24);

        // Two-tier flying arch struts springing inward to clerestory wall
        col.addBoxBetween(
          'creamStone',
          new THREE.Vector3(px - side * 0.8, baseY + 12.8, pz),
          new THREE.Vector3(side * 9.8, baseY + 17.2, pz),
          1.1,
          0.95
        );
        col.addBoxBetween(
          'whiteStone',
          new THREE.Vector3(px - side * 0.8, baseY + 8.8, pz),
          new THREE.Vector3(side * 9.8, baseY + 13.0, pz),
          1.1,
          0.85
        );
      }
    }

    // Grand Front Portal (+Z Facade at z = CZ + 21.0 = +11.0):
    // Concentric Recessed Pointed-Arch Portal + Rose Window + Portal Statues + Half-Open Glowing Doors
    const fz = CZ + 21.0; // +11.0
    // High Front Gable Pediment
    col.addBox('whiteStone', 0, baseY + 12.5, fz + 0.5, 19.8, 25.0, 2.4);
    col.addCone('copperRoof', 0, baseY + 27.6, fz + 0.5, 10.2, 5.4, 4, 0, Math.PI * 0.25, 0);
    col.addCylinder('goldTrim', 0, baseY + 31.4, fz + 0.5, 0.12, 0.18, 2.8, 8);

    // 5 Concentric Recessed Gothic Pointed-Arch Rings (一圈圈层层收进的尖拱门洞)
    for (let ring = 0; ring < 5; ring++) {
      const halfW = 5.6 - ring * 0.55;
      const archBaseH = 7.2 - ring * 0.22;
      const peakH = 12.4 - ring * 0.58;
      const rz = fz + 3.4 - ring * 0.52;
      const mat = ring % 2 === 0 ? 'whiteStone' : 'creamStone';

      // Left & right jamb colonnettes
      col.addBox(mat, -halfW, baseY + archBaseH * 0.5, rz, 0.65, archBaseH, 0.65);
      col.addBox(mat, halfW, baseY + archBaseH * 0.5, rz, 0.65, archBaseH, 0.65);

      // Left & right pointed-arch ribs meeting at Gothic apex
      const segs = 4;
      for (const side of [-1, 1]) {
        for (let s = 0; s < segs; s++) {
          const u0 = s / segs;
          const u1 = (s + 1) / segs;
          const p0 = new THREE.Vector3(
            side * halfW * Math.cos(u0 * Math.PI * 0.5),
            baseY + archBaseH + Math.sin(u0 * Math.PI * 0.5) * (peakH - archBaseH),
            rz
          );
          const p1 = new THREE.Vector3(
            side * halfW * Math.cos(u1 * Math.PI * 0.5),
            baseY + archBaseH + Math.sin(u1 * Math.PI * 0.5) * (peakH - archBaseH),
            rz
          );
          col.addBoxBetween(ring === 2 ? 'goldTrim' : mat, p0, p1, 0.62, 0.62);
        }
      }
    }

    // Half-Open Grand Doors revealing Warm Sanctuary Interior Light (大门半开，透过门洞能看到殿内的光)
    col.addBox('sanctuaryGlow', 0, baseY + 4.3, fz - 0.3, 5.6, 8.6, 0.5);
    // Left & right bronze door leaves swung half-open inward!
    col.addBox('bronzeBell', -2.15, baseY + 4.1, fz + 0.45, 2.3, 8.2, 0.28, 0, 0.62, 0);
    col.addBox('bronzeBell', 2.15, baseY + 4.1, fz + 0.45, 2.3, 8.2, 0.28, 0, -0.62, 0);
    // Golden door knockers / bands
    col.addBox('goldTrim', -1.85, baseY + 4.1, fz + 0.62, 1.8, 0.22, 0.32, 0, 0.62, 0);
    col.addBox('goldTrim', 1.85, baseY + 4.1, fz + 0.62, 1.8, 0.22, 0.32, 0, -0.62, 0);

    // Portal Flanking Statues (门廊两侧立着雕像)
    addStatueOnPedestal(col, -7.8, baseY, fz + 2.8, 0, 0, 0.86);
    addStatueOnPedestal(col, 7.8, baseY, fz + 2.8, 0, 5, 0.86);

    // Great Stained-Glass Rose Window above Portal (门洞上方嵌着一扇大玫瑰窗)
    const roseY = baseY + 18.2;
    const roseZ = fz + 1.85;
    const roseMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(4.3, 4.3, 0.32, 32),
      materials.roseWindow
    );
    roseMesh.rotation.x = Math.PI * 0.5;
    roseMesh.position.set(0, roseY, roseZ);
    group.add(roseMesh);
    // Carved stone & gold tracery rim around Rose Window
    const roseRim = new THREE.TorusGeometry(4.4, 0.42, 10, 28);
    col.add('creamStone', roseRim, composeMatrix(0, roseY, roseZ + 0.12));
    roseRim.dispose();
    for (let sp = 0; sp < 12; sp++) {
      const sa = (sp / 12) * Math.PI * 2;
      col.addBox(
        'goldTrim',
        Math.cos(sa) * 2.2,
        roseY + Math.sin(sa) * 2.2,
        roseZ + 0.18,
        4.3,
        0.14,
        0.18,
        0,
        0,
        sa
      );
    }

    // Twin Stepped Front Bell Towers with Hanging Great Bells & Spires (门廊两侧各一座钟楼，分层收分，钟室挂着大钟)
    for (const side of [-1, 1]) {
      const tx = side * 15.8;
      const tz = fz - 1.2;
      // Tier 1 (lower shaft)
      col.addBox('whiteStone', tx, baseY + 6.5, tz, 7.4, 13.0, 7.4);
      col.addBox('creamStone', tx, baseY + 13.3, tz, 7.9, 0.65, 7.9);
      // Tier 2 (setback mid shaft with lancet windows)
      col.addBox('whiteStone', tx, baseY + 18.2, tz, 6.4, 9.2, 6.4);
      col.addBox('warmWindow', tx, baseY + 18.4, tz + 3.25, 1.5, 4.6, 0.2);
      col.addBox('creamStone', tx, baseY + 23.1, tz, 6.9, 0.65, 6.9);
      // Tier 3 (open Belfry Chamber with corner piers & visible hanging Bronze Great Bell!)
      const belfY = baseY + 23.4;
      for (const px of [-2.2, 2.2]) {
        for (const pz of [-2.2, 2.2]) {
          col.addBox('whiteStone', tx + px, belfY + 3.1, tz + pz, 1.1, 6.2, 1.1);
        }
      }
      col.addBox('creamStone', tx, belfY + 6.5, tz, 6.3, 0.75, 6.3);
      // Visible Great Bronze Bell inside belfry
      col.addCylinder('bronzeBell', tx, belfY + 3.8, tz, 0.65, 1.42, 2.3, 16);
      col.addSphere('goldTrim', tx, belfY + 2.55, tz, 0.34);

      // Steep Copper-Green Spire & Finial
      col.addCone('copperRoof', tx, belfY + 6.9 + 5.1, tz, 4.3, 10.2, 8);
      col.addCylinder('goldTrim', tx, belfY + 17.1 + 1.5, tz, 0.08, 0.14, 3.0, 6);
      flagAnchors.push({
        x: tx,
        y: belfY + 19.3,
        z: tz,
        width: 3.3,
        height: 1.35,
        color: 0xe0a93e,
      });
    }

    // Four Minor Domes with Drums & Lantern Cupolas around the Crossing (主穹顶四周簇拥四个小穹顶，各有鼓座和小灯笼顶)
    const minorOffsets = [
      [-12.6, -11.8],
      [12.6, -11.8],
      [-12.6, 11.8],
      [12.6, 11.8],
    ];
    for (const [mx, mz] of minorOffsets) {
      addRibbedDome(col, {
        x: mx,
        y: baseY + 15.8,
        z: CZ + mz,
        radius: 5.4,
        drumHeight: 5.2,
        domeHeight: 6.2,
        ribCount: 10,
        windowCount: 8,
        hasLantern: true,
      });
    }

    // Central Ribbed Great Dome (中央带肋大穹顶：铜绿色穹面 + 金色肋 + 开窗鼓座)
    const mainDomeApexY = addRibbedDome(col, {
      x: 0,
      y: baseY + 18.2,
      z: CZ,
      radius: 13.4,
      drumHeight: 9.2,
      domeHeight: 13.8,
      ribCount: 16,
      windowCount: 16,
      hasLantern: false, // Slender multi-tier spire rises directly from apex!
    });

    // Slender Multi-Tier Pavilion Spire rising from Great Dome to Crystal Orb Cradle (主穹顶上方纤细尖塔，几层开窗楼阁)
    let sy = mainDomeApexY - 0.3; // ~73.5
    const pavilionTiers = [
      { r: 4.1, h: 6.6 },
      { r: 3.0, h: 6.2 },
      { r: 2.1, h: 5.6 },
    ];
    for (const tier of pavilionTiers) {
      // Base stone gallery & copper eave collar
      col.addCylinder('creamStone', 0, sy + 0.45, CZ, tier.r * 1.15, tier.r * 1.2, 0.9, 12);
      // Open windowed pavilion core (warm glowing tall lancet core + 8 outer slender stone colonnettes)
      col.addCylinder('warmWindow', 0, sy + 0.9 + tier.h * 0.48, CZ, tier.r * 0.58, tier.r * 0.64, tier.h * 0.86, 8);
      for (let c = 0; c < 8; c++) {
        const ca = (c / 8) * Math.PI * 2;
        col.addCylinder(
          'whiteStone',
          Math.sin(ca) * (tier.r * 0.86),
          sy + 0.9 + tier.h * 0.48,
          CZ + Math.cos(ca) * (tier.r * 0.86),
          0.18,
          0.22,
          tier.h * 0.92,
          6
        );
      }
      // Flared copper-green pavilion roof skirt + golden trim ring
      col.addCone('copperRoof', 0, sy + 0.9 + tier.h + 0.75, CZ, tier.r * 1.25, 1.8, 12);
      col.addCylinder('goldTrim', 0, sy + 0.9 + tier.h, CZ, tier.r * 1.26, tier.r * 1.26, 0.22, 12);
      sy += tier.h + 1.9;
    }

    // Slender upper needle shaft & 4-prong Golden Crown Cradle holding the Floating Crystal Orb (Y ~ 98..101.5)
    col.addCylinder('whiteStone', 0, sy + 1.8, CZ, 0.85, 1.55, 3.6, 8);
    col.addCylinder('goldTrim', 0, sy + 3.9, CZ, 1.3, 0.85, 0.8, 8);
    const cradleBaseY = sy + 4.2;
    for (let p = 0; p < 4; p++) {
      const pa = (p / 4) * Math.PI * 2 + Math.PI * 0.25;
      const p0 = new THREE.Vector3(Math.sin(pa) * 1.1, cradleBaseY, CZ + Math.cos(pa) * 1.1);
      const p1 = new THREE.Vector3(Math.sin(pa) * 3.8, cradleBaseY + 2.9, CZ + Math.cos(pa) * 3.8);
      col.addBoxBetween('goldTrim', p0, p1, 0.34, 0.34);
    }
  }

  group.add(col.buildGroup(materials));

  // Warm sanctuary interior light streaming out of half-open portal doors
  const doorLight = new THREE.PointLight(0xffbe5c, 2.4, 32, 1.6);
  doorLight.position.set(0, Y0 + 6.0, CZ + 20.2);
  group.add(doorLight);

  // 5. Floating Great Crystal Orb & 4 Interlocking Chain-Link Golden Rings (6.2 & 14.1: 悬浮大水晶球 + 四道交错旋转金色链环)
  const orbGroup = new THREE.Group();
  orbGroup.position.copy(WORLD.ORB_CENTER);

  const orbCore = new THREE.Mesh(new THREE.SphereGeometry(1.65, 20, 16), materials.crystalOrbCore);
  orbGroup.add(orbCore);

  const orbShell = new THREE.Mesh(new THREE.SphereGeometry(3.45, 28, 22), materials.crystalOrbOuter);
  orbGroup.add(orbShell);

  const orbLight = new THREE.PointLight(0x9ee6ff, 3.6, 85, 1.5);
  orbGroup.add(orbLight);

  // Build 4 concentric golden rings where EACH ring is composed of interlocking golden chain links!
  const chainRings = [];
  const ringConfigs = [
    { radius: 5.1, links: 28, tiltX: 0.42, tiltZ: 0.18, speed: 0.32 },
    { radius: 6.3, links: 34, tiltX: -0.58, tiltZ: 0.46, speed: -0.25 },
    { radius: 7.5, links: 40, tiltX: 0.22, tiltZ: -0.76, speed: 0.19 },
    { radius: 8.8, links: 46, tiltX: 1.05, tiltZ: 0.32, speed: -0.15 },
  ];

  const linkTorus = normalizeGeometry(new THREE.TorusGeometry(0.42, 0.12, 7, 12));
  for (const cfg of ringConfigs) {
    const linkParts = [];
    for (let i = 0; i < cfg.links; i++) {
      const a = (i / cfg.links) * Math.PI * 2;
      const lx = Math.cos(a) * cfg.radius;
      const lz = Math.sin(a) * cfg.radius;
      // Tangent along ring circle + alternating 90-degree twist so consecutive links interlock!
      const tangentYaw = -a;
      const twist = (i % 2) * (Math.PI * 0.5);
      const g = linkTorus.clone();
      // Elongate link slightly along tangent so adjacent links clasp each other
      g.scale(1.38, 0.92, 1.0);
      g.rotateX(twist);
      g.rotateY(tangentYaw);
      g.translate(lx, 0, lz);
      linkParts.push(g);
    }
    const mergedRingGeo = mergeGeometries(linkParts, false);
    for (const lp of linkParts) lp.dispose();

    const ringPivot = new THREE.Group();
    ringPivot.rotation.set(cfg.tiltX, 0, cfg.tiltZ);
    const ringMesh = new THREE.Mesh(mergedRingGeo, materials.goldTrim);
    ringMesh.castShadow = true;
    ringPivot.add(ringMesh);
    orbGroup.add(ringPivot);

    chainRings.push({
      pivot: ringPivot,
      mesh: ringMesh,
      speed: cfg.speed,
      tiltX: cfg.tiltX,
      tiltZ: cfg.tiltZ,
    });
  }
  linkTorus.dispose();

  group.add(orbGroup);
  scene.add(group);

  return {
    group,
    orbGroup,
    orbCore,
    orbShell,
    orbLight,
    chainRings,
  };
}
