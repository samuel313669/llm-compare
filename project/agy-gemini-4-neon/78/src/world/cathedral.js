import * as THREE from 'three';
import { WORLD } from '../config/layout.js';
import {
  buildRibbedDome,
  buildPointedArchMesh,
  buildStatue,
  buildLampPost,
  buildFlag,
  buildChainAlongCurve,
} from '../core/geometryHelpers.js';

export function buildCathedralAndTerrace(materials, textures) {
  const group = new THREE.Group();
  const ty = WORLD.main.terraceY; // 17.0
  const tc = WORLD.main.terraceCenter; // (0, 17, -3.5)
  const tr = WORLD.main.terraceRadius; // 27.5

  // 1) Monumental Cathedral Terrace Citadel Drum (Y = 5.5 -> 17.0)
  {
    const drumH = ty - 5.2;
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(tr, tr + 1.8, drumH, 48),
      materials.whiteStone
    );
    drum.position.set(tc.x, 5.2 + drumH * 0.5, tc.z);
    drum.castShadow = true;
    drum.receiveShadow = true;
    group.add(drum);

    const upperLip = new THREE.Mesh(
      new THREE.CylinderGeometry(tr + 0.65, tr + 0.25, 0.85, 48),
      materials.creamStone
    );
    upperLip.position.set(tc.x, ty - 0.35, tc.z);
    upperLip.receiveShadow = true;
    group.add(upperLip);

    // Tall blind buttress pilasters around the terrace drum
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.28) continue;
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.3, drumH, 1.5), materials.creamStone);
      pil.position.set(tc.x + Math.cos(a) * (tr + 0.8), 5.2 + drumH * 0.5, tc.z + Math.sin(a) * (tr + 0.8));
      pil.lookAt(tc.x, 5.2 + drumH * 0.5, tc.z);
      pil.castShadow = true;
      group.add(pil);

      // Perimeter terrace balustrade post & rail
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.25, 0.45), materials.whiteStone);
      post.position.set(tc.x + Math.cos(a) * (tr - 0.3), ty + 0.62, tc.z + Math.sin(a) * (tr - 0.3));
      group.add(post);
    }
  }

  // 2) Grand Staircase with Two Resting Landings, Balustrades & Lamps (大台阶)
  // Ascends cleanly along +Z from z = 39.0 (Y = 2.0) to Ceremonial Plaza edge z = 21.5 (Y = 17.0)
  {
    const stairGroup = new THREE.Group();
    const zStart = 38.5;
    const zEnd = 20.5;
    const yStart = 2.0;
    const yEnd = ty;
    const width = 9.2;

    // Solid supporting stone ramp beneath stairs
    const rampLen = zStart - zEnd;
    const rampShape = new THREE.Shape();
    rampShape.moveTo(0, 0);
    rampShape.lineTo(rampLen, 0);
    rampShape.lineTo(rampLen, yEnd - yStart);
    rampShape.lineTo(0, 0.6);
    rampShape.closePath();
    const rampGeo = new THREE.ExtrudeGeometry(rampShape, { depth: width + 1.4, bevelEnabled: false });
    rampGeo.rotateY(Math.PI / 2);
    rampGeo.translate(-(width + 1.4) * 0.5, yStart, zStart);
    const rampMesh = new THREE.Mesh(rampGeo, materials.whiteStone);
    rampMesh.castShadow = true;
    rampMesh.receiveShadow = true;
    stairGroup.add(rampMesh);

    // Three flights separated by TWO resting landing platforms!
    const flights = [
      { z0: 38.5, z1: 33.8, y0: 2.0, y1: 6.5, steps: 9 },
      { z0: 31.6, z1: 27.0, y0: 6.5, y1: 11.7, steps: 9 },
      { z0: 24.8, z1: 20.6, y0: 11.7, y1: 17.0, steps: 10 },
    ];
    for (const fl of flights) {
      for (let s = 0; s < fl.steps; s++) {
        const f = s / fl.steps;
        const sy = THREE.MathUtils.lerp(fl.y0, fl.y1, f);
        const sz = THREE.MathUtils.lerp(fl.z0, fl.z1, f);
        const tread = new THREE.Mesh(
          new THREE.BoxGeometry(width, 0.55, (fl.z0 - fl.z1) / fl.steps + 0.12),
          materials.creamStone
        );
        tread.position.set(0, sy + 0.25, sz);
        tread.receiveShadow = true;
        stairGroup.add(tread);
      }
    }

    // Two Broad Resting Landings (两段休息平台) with Lamp Posts
    const landings = [
      { z: 32.7, y: 6.5, depth: 2.6 },
      { z: 25.9, y: 11.7, depth: 2.6 },
    ];
    for (const ld of landings) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(width + 2.4, 0.7, ld.depth), materials.whiteStone);
      slab.position.set(0, ld.y, ld.z);
      slab.castShadow = true;
      slab.receiveShadow = true;
      stairGroup.add(slab);

      for (const sx of [-(width * 0.5 + 0.75), width * 0.5 + 0.75]) {
        const ped = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 1.1), materials.creamStone);
        ped.position.set(sx, ld.y + 0.9, ld.z);
        stairGroup.add(ped);
        const lamp = buildLampPost(materials, 3.2);
        lamp.position.set(sx, ld.y + 1.6, ld.z);
        stairGroup.add(lamp);
      }
    }

    // Sloped side balustrades along full staircase
    const slopeLen = Math.hypot(zStart - zEnd, yEnd - yStart);
    const slopePitch = Math.atan2(yEnd - yStart, zStart - zEnd);
    for (const sx of [-(width * 0.5 + 0.45), width * 0.5 + 0.45]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.35, slopeLen), materials.whiteStone);
      rail.position.set(sx, (yStart + yEnd) * 0.5 + 0.75, (zStart + zEnd) * 0.5);
      rail.rotation.x = slopePitch;
      rail.castShadow = true;
      stairGroup.add(rail);
    }

    // Grand entrance lamps at bottom & top of Grand Staircase
    for (const [lz, ly] of [[38.6, 2.2], [20.4, ty]]) {
      for (const sx of [-(width * 0.5 + 0.65), width * 0.5 + 0.65]) {
        const lamp = buildLampPost(materials, 3.5);
        lamp.position.set(sx, ly, lz);
        stairGroup.add(lamp);
      }
    }

    group.add(stairGroup);
  }

  // 3) Ceremonial Plaza (礼仪广场 — radial mosaic pavement, golden star inlay & 8 unique statues)
  {
    const plazaCenterZ = 14.5;
    const mosaicDisk = new THREE.Mesh(
      new THREE.CylinderGeometry(10.6, 10.6, 0.16, 48),
      materials.plazaMosaic
    );
    mosaicDisk.position.set(0, ty + 0.08, plazaCenterZ);
    mosaicDisk.receiveShadow = true;
    group.add(mosaicDisk);

    // Raised gilded 8-point relief star emblem at exact plaza center
    const starCore = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.25, 0.14, 8), materials.gold);
    starCore.position.set(0, ty + 0.17, plazaCenterZ);
    group.add(starCore);

    // Two flanking rows of 4 unique sculpted statues on tall pedestals (8 total!)
    const statueZPositions = [19.0, 15.8, 12.6, 9.4];
    for (let i = 0; i < 4; i++) {
      for (let side = 0; side < 2; side++) {
        const sx = side === 0 ? -7.8 : 7.8;
        const sz = statueZPositions[i];

        const ped = new THREE.Group();
        ped.position.set(sx, ty, sz);

        const pBase = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.45, 1.75), materials.creamStone);
        pBase.position.y = 0.22;
        const pShaft = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.2, 1.25), materials.whiteStone);
        pShaft.position.y = 1.5;
        pShaft.castShadow = true;
        const pCap = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.35, 1.65), materials.creamStone);
        pCap.position.y = 2.75;
        ped.add(pBase, pShaft, pCap);

        const statue = buildStatue(materials, { scale: 0.92, variant: i + side * 2 });
        statue.position.y = 2.95;
        statue.rotation.y = side === 0 ? Math.PI * 0.42 : -Math.PI * 0.42;
        ped.add(statue);

        group.add(ped);
      }
    }
  }

  // 4) GRAND CATHEDRAL (主殿 — centered at (0, 17.0, -5.0))
  const cath = new THREE.Group();
  cath.position.copy(WORLD.main.cathedralCenter);

  // Raised stepped podium stylobate
  const podium = new THREE.Mesh(new THREE.BoxGeometry(25.0, 1.6, 28.0), materials.creamStone);
  podium.position.y = 0.8;
  podium.castShadow = true;
  podium.receiveShadow = true;
  cath.add(podium);

  // Cruciform Nave + Transepts
  const nave = new THREE.Mesh(new THREE.BoxGeometry(15.6, 15.8, 25.5), materials.whiteStone);
  nave.position.set(0, 1.6 + 7.9, 0);
  nave.castShadow = true;
  nave.receiveShadow = true;
  cath.add(nave);

  const transept = new THREE.Mesh(new THREE.BoxGeometry(24.5, 14.2, 11.4), materials.whiteStone);
  transept.position.set(0, 1.6 + 7.1, -0.5);
  transept.castShadow = true;
  transept.receiveShadow = true;
  cath.add(transept);

  // Copper pitched roof ridges over nave & transept arms (trimmed cleanly behind front gable)
  const naveRoof = new THREE.Mesh(new THREE.BoxGeometry(11.6, 2.8, 20.5), materials.copperRoof);
  naveRoof.position.set(0, 18.2, -1.2);
  cath.add(naveRoof);

  // Semicircular apse at back (-Z)
  const apse = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 7.6, 14.0, 20), materials.whiteStone);
  apse.position.set(0, 8.6, -12.6);
  apse.castShadow = true;
  cath.add(apse);
  const apseRoof = new THREE.Mesh(
    new THREE.SphereGeometry(7.4, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    materials.copperRoof
  );
  apseRoof.position.set(0, 15.6, -12.6);
  cath.add(apseRoof);

  // Tall Gothic Clerestory Windows along nave & transept flanks
  for (let side of [-1, 1]) {
    for (const wz of [-8.8, -5.0, 4.6, 8.2]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.28, 5.2, 1.55), materials.windowWarm);
      win.position.set(side * 7.88, 10.6, wz);
      cath.add(win);
    }
    // Transept end rose windows
    const tRose = new THREE.Mesh(new THREE.CircleGeometry(2.8, 24), materials.roseWindow);
    tRose.position.set(side * 12.35, 11.2, -0.5);
    tRose.rotation.y = side * Math.PI / 2;
    cath.add(tRose);
  }

  // 5) Grand Front Portal Facade: Nested Pointed Archways, Large Rose Window, Statues & Half-Open Glowing Doors
  {
    const fz = 12.8;
    const facade = new THREE.Group();
    facade.position.set(0, 1.6, fz);

    // Split front portico wall around the open vaulted portal so sanctuary interior & half-open doors are clearly visible!
    const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(4.8, 17.8, 2.2), materials.whiteStone);
    wallLeft.position.set(-5.0, 8.9, -0.8);
    wallLeft.castShadow = true;
    const wallRight = new THREE.Mesh(new THREE.BoxGeometry(4.8, 17.8, 2.2), materials.whiteStone);
    wallRight.position.set(5.0, 8.9, -0.8);
    wallRight.castShadow = true;
    const wallUpper = new THREE.Mesh(new THREE.BoxGeometry(5.8, 9.6, 2.2), materials.whiteStone);
    wallUpper.position.set(0, 13.0, -0.8);
    wallUpper.castShadow = true;
    facade.add(wallLeft, wallRight, wallUpper);

    // Gable pediment triangle above Rose Window
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-7.6, 0);
    gableShape.lineTo(7.6, 0);
    gableShape.lineTo(0, 5.8);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 1.8, bevelEnabled: false });
    gableGeo.translate(0, 0, -0.9);
    const gable = new THREE.Mesh(gableGeo, materials.whiteStone);
    gable.position.set(0, 17.6, -0.8);
    facade.add(gable);

    const gableGold = new THREE.Mesh(new THREE.ConeGeometry(0.32, 2.8, 6), materials.gold);
    gableGold.position.set(0, 24.4, -0.6);
    facade.add(gableGold);

    // 4 Nested Receding Gothic Pointed Arch Portals (层层收进的尖拱门洞)!
    for (let layer = 0; layer < 4; layer++) {
      const arch = buildPointedArchMesh({
        width: 7.8 - layer * 1.05,
        height: 9.8 - layer * 0.95,
        thickness: 0.72,
        depth: 0.65,
        material: layer % 2 === 0 ? materials.whiteStone : materials.creamStone,
      });
      arch.position.set(0, 0, 1.6 - layer * 0.58);
      facade.add(arch);
    }

    // Warm Golden Sanctuary Glow & Interior Silhouette visible straight through the half-open portal!
    const sanctuaryBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 8.4), materials.sanctuaryGlow);
    sanctuaryBackdrop.position.set(0, 4.1, -0.35);
    facade.add(sanctuaryBackdrop);

    // Warm darkened interior frame & altar silhouette depth inside sanctuary
    const altarArch = buildPointedArchMesh({
      width: 3.0,
      height: 5.2,
      thickness: 0.42,
      depth: 0.35,
      material: materials.gold,
    });
    altarArch.position.set(0, 0.2, -0.18);
    facade.add(altarArch);

    const sanctuaryHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.softPuff,
        color: 0xffd27a,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sanctuaryHalo.position.set(0, 3.8, 0.5);
    sanctuaryHalo.scale.set(10.5, 11.5, 1);
    facade.add(sanctuaryHalo);

    // Massive Bronze-Trimmed Cathedral Double Doors standing HALF-OPEN in full view!
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(s * 2.15, 0, 0.25);
      pivot.rotation.y = s * -0.68; // Half-open angled invitingly inward
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.05, 6.8, 0.36), materials.darkWood);
      door.position.set(-s * 1.0, 3.4, 0);
      const trim1 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.26, 0.44), materials.gold);
      trim1.position.set(-s * 1.0, 4.8, 0);
      const trim2 = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.26, 0.44), materials.gold);
      trim2.position.set(-s * 1.0, 2.2, 0);
      pivot.add(door, trim1, trim2);
      facade.add(pivot);
    }

    // Sculpted Niche Statues flanking the Grand Portal seated cleanly on stone pedestals!
    for (const [sx, variant] of [[-5.6, 1], [-4.25, 3], [4.25, 4], [5.6, 5]]) {
      const stPed = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.8, 1.05), materials.creamStone);
      stPed.position.set(sx, 0.9, 1.05);
      facade.add(stPed);
      const st = buildStatue(materials, { scale: 0.78, variant });
      st.position.set(sx, 1.8, 1.05);
      facade.add(st);
    }

    // Large Glowing Stained-Glass Rose Window (大玫瑰窗) centered directly above portal!
    const roseRim = new THREE.Mesh(new THREE.TorusGeometry(3.45, 0.48, 10, 32), materials.creamStone);
    roseRim.position.set(0, 14.3, 0.55);
    facade.add(roseRim);

    const roseGoldRim = new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.14, 8, 32), materials.gold);
    roseGoldRim.position.set(0, 14.3, 0.75);
    facade.add(roseGoldRim);

    const roseDisc = new THREE.Mesh(new THREE.CircleGeometry(3.15, 32), materials.roseWindow);
    roseDisc.position.set(0, 14.3, 0.65);
    facade.add(roseDisc);

    // Wide marble front steps up to cathedral podium
    for (let st = 0; st < 4; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(11.5 + st * 0.7, 0.4, 0.85), materials.creamStone);
      step.position.set(0, -0.2 - st * 0.38, 1.9 + st * 0.72);
      step.receiveShadow = true;
      facade.add(step);
    }

    cath.add(facade);
  }

  // 6) Twin Front Bell Towers flanking the Grand Portal (分层收分 + 钟室大钟 + 尖顶)
  for (const sx of [-9.4, 9.4]) {
    const bt = new THREE.Group();
    bt.position.set(sx, 1.6, 11.4);

    // Tier 1 (base)
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 11.5, 5.6), materials.whiteStone);
    t1.position.y = 5.75;
    t1.castShadow = true;
    t1.receiveShadow = true;
    bt.add(t1);

    // Tier 2 (receding stepped mid-section)
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.75, 6.1), materials.creamStone);
    c1.position.y = 11.7;
    bt.add(c1);

    const t2 = new THREE.Mesh(new THREE.BoxGeometry(4.6, 7.6, 4.6), materials.whiteStone);
    t2.position.y = 12.0 + 3.8;
    t2.castShadow = true;
    bt.add(t2);

    // Tier 3 (open arched belfry with visible bronze bell!)
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.65, 5.1), materials.creamStone);
    c2.position.y = 19.7;
    bt.add(c2);

    for (const px of [-1.55, 1.55]) {
      for (const pz of [-1.55, 1.55]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.65, 4.8, 0.65), materials.whiteStone);
        pier.position.set(px, 22.3, pz);
        pier.castShadow = true;
        bt.add(pier);
      }
    }
    const bCap = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.65, 4.5), materials.creamStone);
    bCap.position.y = 24.9;
    bt.add(bCap);

    // Hanging bronze cathedral bell inside belfry
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 1.05, 1.7, 12), materials.bronze);
    bell.position.y = 22.4;
    bt.add(bell);

    // Slender verdigris copper spire + gold finial & banner
    const spire = new THREE.Mesh(new THREE.ConeGeometry(2.75, 9.2, 8), materials.copperRoof);
    spire.position.y = 25.2 + 4.6;
    spire.castShadow = true;
    bt.add(spire);

    const spireGold = new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.2, 6), materials.gold);
    spireGold.position.y = 35.4;
    bt.add(spireGold);

    // Corner decorative pinnacles around spire base
    for (const px of [-1.8, 1.8]) {
      for (const pz of [-1.8, 1.8]) {
        const pin = new THREE.Mesh(new THREE.ConeGeometry(0.38, 2.2, 4), materials.creamStone);
        pin.position.set(px, 26.2, pz);
        bt.add(pin);
      }
    }

    cath.add(bt);
  }

  // 7) Rows of Gothic Flying Buttresses with Pinnacle Spires along both Cathedral flanks (飞扶壁与小尖塔)
  for (const side of [-1, 1]) {
    for (const bz of [-8.8, -5.2, 4.4, 7.8]) {
      const fb = new THREE.Group();
      fb.position.set(0, 1.6, bz);

      // Outer vertical buttress pier
      const pierX = side * 12.2;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.45, 12.8, 1.55), materials.whiteStone);
      pier.position.set(pierX, 6.4, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      fb.add(pier);

      // Carved pinnacle spire atop buttress pier (小尖塔)
      const pinBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 1.7), materials.creamStone);
      pinBase.position.set(pierX, 13.0, 0);
      fb.add(pinBase);
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.6, 4), materials.whiteStone);
      pin.rotation.y = Math.PI / 4;
      pin.position.set(pierX, 15.0, 0);
      pin.castShadow = true;
      fb.add(pin);
      const pinTip = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 6), materials.gold);
      pinTip.position.set(pierX, 16.9, 0);
      fb.add(pinTip);

      // Double-tiered arched stone flyers curving from outer pier to high nave wall!
      for (const tierY of [7.8, 11.8]) {
        const arcCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(pierX - side * 0.4, tierY, 0),
          new THREE.Vector3(side * 10.0, tierY + 2.4, 0),
          new THREE.Vector3(side * 7.6, tierY + 2.7, 0)
        );
        const flyer = new THREE.Mesh(new THREE.TubeGeometry(arcCurve, 10, 0.44, 6, false), materials.creamStone);
        flyer.castShadow = true;
        fb.add(flyer);
      }

      cath.add(fb);
    }
  }

  // 8) Central Main Ribbed Dome (主穹顶 — verdigris patina, 16 golden ribs, windowed drum)
  const mainDome = buildRibbedDome({
    radius: 8.6,
    domeHeight: 10.6,
    drumHeight: 5.8,
    ribCount: 16,
    hasLantern: false, // Crowned directly by the monumental Central Spire!
    materials,
  });
  mainDome.position.set(0, 17.2, 0);
  cath.add(mainDome);

  // 9) Four Minor Domes clustering around the Main Dome (四个小穹顶，各有鼓座与小灯笼顶)
  const minorCoords = [
    [-7.8, -7.8],
    [7.8, -7.8],
    [-7.8, 6.2],
    [7.8, 6.2],
  ];
  for (const [mx, mz] of minorCoords) {
    const md = buildRibbedDome({
      radius: 3.35,
      domeHeight: 4.1,
      drumHeight: 2.8,
      ribCount: 8,
      hasLantern: true,
      materials,
    });
    md.position.set(mx, 16.8, mz);
    cath.add(md);
  }

  // 10) Slender Multi-Tiered Open-Windowed Central Spire (主穹顶上方纤细尖塔)
  // Main dome apex is at local Y = 17.2 + 5.8 + 1.05 + 10.6 = 34.65 -> world Y = 51.65
  const spireBaseY = 34.3;
  const spireGroup = new THREE.Group();
  spireGroup.position.set(0, spireBaseY, 0);

  const spireTiers = [
    { r: 2.85, h: 4.6, y: 0 },
    { r: 2.15, h: 4.2, y: 4.6 },
    { r: 1.48, h: 3.8, y: 8.8 },
  ];
  for (const st of spireTiers) {
    const floorRing = new THREE.Mesh(new THREE.CylinderGeometry(st.r * 1.15, st.r * 1.22, 0.55, 12), materials.creamStone);
    floorRing.position.y = st.y + 0.25;
    spireGroup.add(floorRing);

    // Open Gothic pavilion columns around windowed core (几层开窗的楼阁)
    const cols = 8;
    for (let c = 0; c < cols; c++) {
      const a = (c / cols) * Math.PI * 2;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, st.h - 0.5, 6), materials.whiteStone);
      col.position.set(Math.cos(a) * (st.r * 0.92), st.y + st.h * 0.5, Math.sin(a) * (st.r * 0.92));
      col.castShadow = true;
      spireGroup.add(col);
    }

    // Inner glowing lantern window shaft
    const innerCore = new THREE.Mesh(
      new THREE.CylinderGeometry(st.r * 0.55, st.r * 0.62, st.h - 0.6, 8),
      materials.windowWarm
    );
    innerCore.position.y = st.y + st.h * 0.5;
    spireGroup.add(innerCore);

    // Gilded filigree collar
    const goldBand = new THREE.Mesh(new THREE.TorusGeometry(st.r * 1.04, 0.12, 6, 16), materials.gold);
    goldBand.rotation.x = Math.PI / 2;
    goldBand.position.y = st.y + st.h;
    spireGroup.add(goldBand);
  }

  // Sculpted Golden Cradle Crown holding the Floating Crystal Orb above!
  const crownY = 12.8;
  const cradleRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.22, 8, 24), materials.gold);
  cradleRing.rotation.x = Math.PI / 2;
  cradleRing.position.y = crownY;
  spireGroup.add(cradleRing);

  for (let p = 0; p < 6; p++) {
    const a = (p / 6) * Math.PI * 2;
    const prongCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(Math.cos(a) * 1.5, crownY - 0.3, Math.sin(a) * 1.5),
      new THREE.Vector3(Math.cos(a) * 2.9, crownY + 1.8, Math.sin(a) * 2.9),
      new THREE.Vector3(Math.cos(a) * 2.4, crownY + 3.8, Math.sin(a) * 2.4)
    );
    const prong = new THREE.Mesh(new THREE.TubeGeometry(prongCurve, 10, 0.16, 6, false), materials.gold);
    spireGroup.add(prong);
  }

  cath.add(spireGroup);
  group.add(cath);

  // 11) FLOATING CRYSTAL ORB + 4 INTERLOCKING GOLDEN CHAIN-LINK RINGS (塔顶最高点!)
  // World center = WORLD.main.crystalOrbCenter = (0, 70.0, -5.0)
  const orbAssembly = new THREE.Group();
  orbAssembly.position.copy(WORLD.main.crystalOrbCenter);

  const orbCore = new THREE.Mesh(new THREE.SphereGeometry(2.15, 28, 22), materials.lampGlow);
  orbAssembly.add(orbCore);

  const orbShell = new THREE.Mesh(new THREE.SphereGeometry(3.05, 36, 28), materials.crystalOrb);
  orbAssembly.add(orbShell);

  const orbHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softPuff,
      color: 0xffe8b2,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  orbHalo.scale.set(17, 17, 1);
  orbAssembly.add(orbHalo);

  // 4 Interlocking Golden Chain-Link Gyroscopic Rings at distinct inclinations!
  // Each ring is genuinely built from interlocking oval golden chain links!
  const ringSpecs = [
    { radius: 4.45, links: 32, tiltX: 0.42, tiltZ: 0.25, speedY: 0.34, speedX: 0.14 },
    { radius: 5.35, links: 38, tiltX: -0.68, tiltZ: 0.48, speedY: -0.26, speedX: 0.19 },
    { radius: 6.25, links: 44, tiltX: 1.05, tiltZ: -0.52, speedY: 0.21, speedX: -0.15 },
    { radius: 7.15, links: 50, tiltX: -1.18, tiltZ: -0.35, speedY: -0.17, speedX: 0.12 },
  ];

  const chainRings = ringSpecs.map((rs) => {
    const pivot = new THREE.Group();
    pivot.rotation.set(rs.tiltX, 0, rs.tiltZ);

    // Closed circular curve of interlocking golden chain links!
    const pts = [];
    const segs = 32;
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * rs.radius, 0, Math.sin(a) * rs.radius));
    }
    const circleCurve = new THREE.CatmullRomCurve3(pts, true);

    const ringChain = buildChainAlongCurve({
      curve: circleCurve,
      linkCount: rs.links,
      linkRadius: 0.44,
      tubeRadius: 0.12,
      material: materials.gold,
      closed: true,
    });
    pivot.add(ringChain);
    orbAssembly.add(pivot);

    return {
      pivot,
      ringMesh: ringChain,
      baseTiltX: rs.tiltX,
      baseTiltZ: rs.tiltZ,
      speedY: rs.speedY,
      speedX: rs.speedX,
    };
  });

  group.add(orbAssembly);

  // Ceremonial gold-and-teal pennants flanking the upper cathedral terrace
  for (const [fx, fz] of [[-12.5, 19.5], [12.5, 19.5], [-16.0, 9.0], [16.0, 9.0]]) {
    const fl = buildFlag(materials, {
      poleHeight: 5.2,
      flagLength: 3.0,
      flagHeight: 1.05,
      flagMat: materials.flagGold,
    });
    fl.position.set(fx, ty, fz);
    group.add(fl);
  }

  return {
    group,
    orbAssembly,
    orbHalo,
    chainRings,
  };
}
