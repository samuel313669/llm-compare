import * as THREE from 'three';
import { WORLD, WALL_RESERVED_HOURS, clockToAngle } from '../config/layout.js';
import { buildPointedArchMesh, buildFlag, buildLampPost } from '../core/geometryHelpers.js';

function angularDist(a, b) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

export function buildCityWalls(materials) {
  const group = new THREE.Group();
  const R = WORLD.main.wallRadius;
  const wallH = WORLD.main.wallTopY;
  const wallThick = 2.8;

  // Reserved angles where Main Gate, bridges, and waterfalls interrupt the curtain wall
  const gateAngle = clockToAngle(6.0);
  const reservedAngles = WALL_RESERVED_HOURS.map((h) => clockToAngle(h));

  // 1) Encircling White Stone Curtain Wall Segments with Buttresses, Cornice & Crenellations
  const segCount = 64;
  const segArc = (Math.PI * 2) / segCount;
  const segLen = 2 * R * Math.sin(segArc * 0.5) + 0.35;

  const merlonGeo = new THREE.BoxGeometry(1.1, 1.35, 0.82);
  const merlonMatrices = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < segCount; i++) {
    const a = (i + 0.5) * segArc;
    // Leave clean wide opening at Main City Gate (+Z, angle 0)
    if (angularDist(a, gateAngle) < 0.14) continue;

    // Slight notched arch opening where waterfalls pour out
    const nearWaterfall = reservedAngles.slice(6).some((wa) => angularDist(a, wa) < 0.055);
    const localH = nearWaterfall ? wallH * 0.55 : wallH;

    const x = -Math.sin(a) * R;
    const z = Math.cos(a) * R;

    const seg = new THREE.Group();
    seg.position.set(x, 0, z);
    seg.rotation.y = -a;

    // Main wall body
    const body = new THREE.Mesh(new THREE.BoxGeometry(segLen, localH, wallThick), materials.whiteStone);
    body.position.y = localH * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    seg.add(body);

    // Molded upper parapet cornice & wall-walk coping
    const cornice = new THREE.Mesh(
      new THREE.BoxGeometry(segLen + 0.15, 0.62, wallThick + 0.6),
      materials.creamStone
    );
    cornice.position.y = localH + 0.18;
    cornice.castShadow = true;
    cornice.receiveShadow = true;
    seg.add(cornice);

    // Outer sloped buttress pier every 2nd segment
    if (i % 2 === 0 && !nearWaterfall) {
      const butt = new THREE.Mesh(new THREE.BoxGeometry(1.15, localH * 0.92, 1.35), materials.creamStone);
      butt.position.set(0, localH * 0.44, wallThick * 0.5 + 0.45);
      butt.rotation.x = -0.09;
      butt.castShadow = true;
      butt.receiveShadow = true;
      seg.add(butt);
    }

    // Collect merlons (雉堞) for instancing
    if (!nearWaterfall) {
      for (const mx of [-segLen * 0.28, segLen * 0.28]) {
        const worldPos = new THREE.Vector3(mx, localH + 1.05, wallThick * 0.42);
        worldPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), -a);
        worldPos.add(new THREE.Vector3(x, 0, z));
        dummy.position.copy(worldPos);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        merlonMatrices.push(dummy.matrix.clone());
      }
    }

    group.add(seg);
  }

  const merlonInst = new THREE.InstancedMesh(merlonGeo, materials.whiteStone, merlonMatrices.length);
  merlonInst.castShadow = true;
  merlonInst.receiveShadow = true;
  merlonMatrices.forEach((m, i) => merlonInst.setMatrixAt(i, m));
  merlonInst.instanceMatrix.needsUpdate = true;
  group.add(merlonInst);

  // 2) Perimeter Round Watchtowers with Verdigris Conical Roofs & Fluttering Flags
  const towerHours = [7.35, 8.5, 9.55, 10.85, 0.2, 1.4, 2.7, 3.3, 4.55, 5.6];
  const flagPalette = [materials.flagTeal, materials.flagGold, materials.flagCrimson];

  towerHours.forEach((hour, idx) => {
    const a = clockToAngle(hour);
    const x = -Math.sin(a) * (R + 0.8);
    const z = Math.cos(a) * (R + 0.8);
    const tGroup = new THREE.Group();
    tGroup.position.set(x, 0, z);
    tGroup.rotation.y = -a;

    const tr = 3.15;
    const th = 12.6;

    // Battered stone base + shaft
    const base = new THREE.Mesh(new THREE.CylinderGeometry(tr * 1.05, tr * 1.22, 3.2, 16), materials.creamStone);
    base.position.y = 1.6;
    base.castShadow = true;
    base.receiveShadow = true;
    tGroup.add(base);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(tr, tr * 1.04, th - 3.2, 16), materials.whiteStone);
    shaft.position.y = 3.2 + (th - 3.2) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    tGroup.add(shaft);

    // Corbeled machicolation crown ring
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(tr * 1.18, tr * 1.02, 1.3, 16), materials.creamStone);
    crown.position.y = th + 0.5;
    crown.castShadow = true;
    tGroup.add(crown);

    // Arrow-slit warm windows
    for (let w = 0; w < 4; w++) {
      const wa = (w / 4) * Math.PI * 2;
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.65, 0.25), materials.windowWarm);
      slit.position.set(Math.sin(wa) * (tr + 0.04), th * 0.72, Math.cos(wa) * (tr + 0.04));
      slit.rotation.y = wa;
      tGroup.add(slit);
    }

    // Verdigris conical copper roof + gold collar & finial
    const roofH = 6.2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(tr * 1.26, roofH, 16), materials.copperRoof);
    roof.position.y = th + 1.1 + roofH * 0.5;
    roof.castShadow = true;
    tGroup.add(roof);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(tr * 1.18, 0.14, 6, 18), materials.gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = th + 1.25;
    tGroup.add(ring);

    const flag = buildFlag(materials, {
      poleHeight: 4.0,
      flagLength: 2.8,
      flagHeight: 1.0,
      flagMat: flagPalette[idx % flagPalette.length],
    });
    flag.position.y = th + 1.1 + roofH - 0.3;
    flag.rotation.y = 0.35; // Aligned with prevailing breeze
    tGroup.add(flag);

    group.add(tGroup);
  });

  // 3) Monumental Front Main City Gate (主城门 at 6 o'clock, +Z)
  {
    const gate = new THREE.Group();
    gate.position.set(0, 0, R);

    // Twin Flanking Gatehouse Towers
    for (const sx of [-6.8, 6.8]) {
      const gt = new THREE.Group();
      gt.position.set(sx, 0, 0.8);

      const base = new THREE.Mesh(new THREE.BoxGeometry(5.8, 4.0, 6.2), materials.creamStone);
      base.position.y = 2.0;
      base.castShadow = true;
      base.receiveShadow = true;
      gt.add(base);

      const shaft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 13.5, 5.6), materials.whiteStone);
      shaft.position.y = 4.0 + 6.75;
      shaft.castShadow = true;
      shaft.receiveShadow = true;
      gt.add(shaft);

      const cornice = new THREE.Mesh(new THREE.BoxGeometry(6.0, 1.1, 6.4), materials.creamStone);
      cornice.position.y = 17.8;
      gt.add(cornice);

      // Tall steep pyramid verdigris spire roof
      const spire = new THREE.Mesh(new THREE.ConeGeometry(4.2, 8.2, 4), materials.copperRoof);
      spire.rotation.y = Math.PI / 4;
      spire.position.y = 18.3 + 4.1;
      spire.castShadow = true;
      gt.add(spire);

      // Gold trim & banner flag
      const flag = buildFlag(materials, {
        poleHeight: 4.5,
        flagLength: 3.2,
        flagHeight: 1.15,
        flagMat: materials.flagGold,
      });
      flag.position.y = 26.2;
      gt.add(flag);

      // Warm arched tower windows
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.8, 0.3), materials.windowWarm);
      win.position.set(0, 12.2, 2.85);
      gt.add(win);

      gate.add(gt);
    }

    // Deep Vaulted Gate Archway connecting the two gate towers
    const archDepth = 6.0;
    const outerArch = buildPointedArchMesh({
      width: 7.4,
      height: 10.6,
      thickness: 1.8,
      depth: archDepth,
      material: materials.whiteStone,
    });
    outerArch.position.set(0, 0, 0);
    gate.add(outerArch);

    // Carved Bas-Relief Lintel & Crest Plaque above gate arch (门楣浮雕)
    const lintelPanel = new THREE.Mesh(new THREE.BoxGeometry(9.6, 3.2, 1.2), materials.creamStone);
    lintelPanel.position.set(0, 13.4, archDepth * 0.5 + 0.15);
    lintelPanel.castShadow = true;
    gate.add(lintelPanel);

    // Relief golden sun-crest emblem + sculpted flanking pilasters on lintel
    const crestRing = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.18, 8, 20), materials.gold);
    crestRing.position.set(0, 13.5, archDepth * 0.5 + 0.82);
    gate.add(crestRing);
    const crestStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), materials.gold);
    crestStar.position.set(0, 13.5, archDepth * 0.5 + 0.82);
    gate.add(crestStar);
    for (const rx of [-3.4, -2.0, 2.0, 3.4]) {
      const rel = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, 0.35), materials.whiteStone);
      rel.position.set(rx, 13.4, archDepth * 0.5 + 0.78);
      gate.add(rel);
    }

    // Upper bridge parapet linking gate towers
    const bridgeWalk = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.2, archDepth + 0.6), materials.whiteStone);
    bridgeWalk.position.set(0, 15.2, 0);
    gate.add(bridgeWalk);

    // Open heavy timber-and-iron gate doors swung inward
    for (const s of [-1, 1]) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(3.4, 8.6, 0.45), materials.darkWood);
      door.position.set(s * 3.15, 4.3, -1.6);
      door.rotation.y = s * -1.15;
      gate.add(door);
    }

    // External Grand Welcome Platform & Stone Steps projecting before Main City Gate
    const outerPlatform = new THREE.Mesh(new THREE.BoxGeometry(15.5, 1.8, 8.5), materials.whiteStone);
    outerPlatform.position.set(0, -1.2, 7.6);
    outerPlatform.castShadow = true;
    outerPlatform.receiveShadow = true;
    gate.add(outerPlatform);

    // Corbel stone brackets under external platform
    for (const cx of [-5.5, -1.8, 1.8, 5.5]) {
      const corb = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.2, 5.2), materials.creamStone);
      corb.position.set(cx, -3.5, 6.2);
      corb.rotation.x = 0.42;
      gate.add(corb);
    }

    // Wide stone steps descending from gate threshold to external platform
    for (let st = 0; st < 5; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(9.2 + st * 0.4, 0.36, 0.9), materials.creamStone);
      step.position.set(0, 0.95 - st * 0.34, 2.2 + st * 0.75);
      step.receiveShadow = true;
      gate.add(step);
    }

    // Balustrade & lamps around external gate platform
    for (const sx of [-7.4, 7.4]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.15, 8.4), materials.whiteStone);
      rail.position.set(sx, 0.25, 7.6);
      gate.add(rail);
      const lamp = buildLampPost(materials, 3.4);
      lamp.position.set(sx * 0.92, -0.3, 11.2);
      gate.add(lamp);
    }
    const frontRail = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.15, 0.45), materials.whiteStone);
    frontRail.position.set(0, 0.25, 11.65);
    gate.add(frontRail);

    group.add(gate);
  }

  // 4) Two Cantilevered Circular Overlook Terraces jutting outside the City Wall (悬挑圆形观景平台)
  const overlookHours = [6.42, 4.92];
  for (const oh of overlookHours) {
    const a = clockToAngle(oh);
    const ov = new THREE.Group();
    const x = -Math.sin(a) * (R + 2.8);
    const z = Math.cos(a) * (R + 2.8);
    ov.position.set(x, wallH - 0.8, z);
    ov.rotation.y = -a;

    const rOv = 4.5;
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(rOv, rOv * 0.92, 0.95, 20), materials.whiteStone);
    deck.castShadow = true;
    deck.receiveShadow = true;
    ov.add(deck);

    // Sculpted stone corbel fan underneath supporting the cantilever
    const corbelCone = new THREE.Mesh(new THREE.ConeGeometry(rOv * 0.9, 5.2, 12), materials.creamStone);
    corbelCone.rotation.x = Math.PI;
    corbelCone.position.y = -3.0;
    ov.add(corbelCone);

    // Curved balustrade posts & rail around outer rim
    const railRing = new THREE.Mesh(new THREE.TorusGeometry(rOv - 0.35, 0.16, 6, 20, Math.PI * 1.25), materials.whiteStone);
    railRing.rotation.x = Math.PI / 2;
    railRing.rotation.z = -Math.PI * 0.125;
    railRing.position.y = 1.45;
    ov.add(railRing);

    for (let b = 0; b < 9; b++) {
      const ba = -Math.PI * 0.1 + (b / 8) * Math.PI * 1.2;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.05, 6), materials.creamStone);
      post.position.set(Math.cos(ba) * (rOv - 0.35), 0.95, Math.sin(ba) * (rOv - 0.35));
      ov.add(post);
    }

    // Carved stone benches + lamp post on overlook
    for (const bx of [-1.7, 1.7]) {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.55, 0.65), materials.creamStone);
      bench.position.set(bx, 0.72, 1.4);
      bench.rotation.y = bx > 0 ? -0.35 : 0.35;
      ov.add(bench);
    }
    const lamp = buildLampPost(materials, 3.1);
    lamp.position.set(0, 0.45, 3.6);
    ov.add(lamp);

    group.add(ov);
  }

  // 5) Inner Stone Stairs & Ramps along inside of City Wall (登城石阶与马道)
  const innerStairHours = [6.3, 5.7, 8.7, 2.4];
  for (const sh of innerStairHours) {
    const a = clockToAngle(sh);
    const ramp = new THREE.Group();
    const x = -Math.sin(a) * (R - 2.6);
    const z = Math.cos(a) * (R - 2.6);
    ramp.position.set(x, 1.5, z);
    ramp.rotation.y = -a;

    // Sloped stone wall-access ramp & steps hugging inner wall face
    for (let st = 0; st < 11; st++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.55, 2.1), materials.creamStone);
      step.position.set(-5.5 + st * 1.05, st * 0.52, 0);
      step.receiveShadow = true;
      ramp.add(step);
    }
    const supportWall = new THREE.Mesh(new THREE.BoxGeometry(11.2, 3.2, 1.8), materials.whiteStone);
    supportWall.position.set(0, 1.2, 0);
    ramp.add(supportWall);

    group.add(ramp);
  }

  return { group };
}
