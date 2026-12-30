import * as THREE from 'three';
import { WORLD, SATELLITES, RING_SEGMENTS, clockToVec3 } from '../config/layout.js';
import { createRng } from '../core/prng.js';
import { buildLampPost, buildGatePavilion, buildPointedArchMesh } from '../core/geometryHelpers.js';

/**
 * Helper: builds an arched bridge span between two 3D points with customizable architecture.
 */
function frameBetween(startPt, endPt) {
  const dir = new THREE.Vector3().subVectors(endPt, startPt);
  const len = dir.length();
  const dirXZ = new THREE.Vector3(dir.x, 0, dir.z).normalize();
  const yaw = Math.atan2(dirXZ.x, dirXZ.z);
  const horizLen = Math.hypot(dir.x, dir.z);
  const dy = endPt.y - startPt.y;
  const g = new THREE.Group();
  g.position.copy(startPt);
  g.rotation.y = yaw;
  return { g, len, horizLen, dy };
}

/**
 * 9.1.1 Multi-Tier White Stone Viaduct (白石高架桥 — Airship Port -> Main City Wall)
 * Two stacked tiers of stone arches, piers tapering downward into suspended sharp cones,
 * carved balustrades, lamp posts, and 2 cantilevered semicircular viewing balconies!
 */
function buildViaductBridge(materials) {
  const sat = SATELLITES.airship;
  const startPt = sat.position.clone().addScaledVector(sat.dirToMain, sat.radius - 2.0);
  startPt.y = sat.y + 0.8;
  const endPt = clockToVec3(sat.hour, WORLD.main.wallRadius - 0.5, sat.mainAttachY);

  const { g, horizLen, dy } = frameBetween(startPt, endPt);
  const width = 5.4;
  const bays = 6;
  const bayLen = horizLen / bays;

  // Continuous sloped paved roadway deck & carved stone balustrades
  const pitch = Math.atan2(dy, horizLen);
  const slopeLen = Math.hypot(horizLen, dy);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.9, slopeLen + 1.0), materials.whiteStone);
  deck.position.set(0, dy * 0.5, horizLen * 0.5);
  deck.rotation.x = -pitch;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  for (const sx of [-width * 0.46, width * 0.46]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, slopeLen + 0.6), materials.creamStone);
    rail.position.set(sx, dy * 0.5 + 0.9, horizLen * 0.5);
    rail.rotation.x = -pitch;
    rail.castShadow = true;
    g.add(rail);
  }

  // Two stacked tiers of arches + piers tapering downward into sharp suspended stone cones!
  for (let i = 0; i <= bays; i++) {
    const f = i / bays;
    const z = f * horizLen;
    const yDeck = f * dy;

    if (i > 0 && i < bays) {
      const pierH = 14.5 + Math.sin(f * Math.PI) * 5.0;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, pierH, 2.0), materials.whiteStone);
      pier.position.set(0, yDeck - pierH * 0.5 - 0.4, z);
      pier.castShadow = true;
      pier.receiveShadow = true;
      g.add(pier);

      // Horizontal intermediate arcade stringcourse linking piers
      const band = new THREE.Mesh(new THREE.BoxGeometry(width * 0.82, 0.75, 2.4), materials.creamStone);
      band.position.set(0, yDeck - 6.8, z);
      g.add(band);

      // Sharp inverted suspended cone tip at bottom of each pier (桥墩向下收成尖锥，悬在半空)!
      const coneTip = new THREE.Mesh(new THREE.ConeGeometry(width * 0.42, 7.2, 4), materials.creamStone);
      coneTip.rotation.set(Math.PI, Math.PI / 4, 0);
      coneTip.position.set(0, yDeck - pierH - 4.0, z);
      coneTip.castShadow = true;
      g.add(coneTip);

      // Lamp posts along bridge deck
      for (const sx of [-width * 0.46, width * 0.46]) {
        const lamp = buildLampPost(materials, 3.1);
        lamp.position.set(sx, yDeck + 1.35, z);
        g.add(lamp);
      }

      // Two cantilevered semicircular viewing balconies at piers 2 and 4 (凸出的观景台)
      if (i === 2 || i === 4) {
        const side = i === 2 ? -1 : 1;
        const balc = new THREE.Group();
        balc.position.set(side * (width * 0.5 + 0.6), yDeck, z);
        const bDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.2, 0.8, 14), materials.whiteStone);
        balc.add(bDeck);
        const bCorbel = new THREE.Mesh(new THREE.ConeGeometry(2.1, 3.6, 8), materials.creamStone);
        bCorbel.rotation.x = Math.PI;
        bCorbel.position.y = -2.1;
        balc.add(bCorbel);
        const bRail = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.14, 6, 16), materials.creamStone);
        bRail.rotation.x = Math.PI / 2;
        bRail.position.y = 1.05;
        balc.add(bRail);
        g.add(balc);
      }
    }

    // Upper & lower arch vaults cleanly seated underneath deck & mid-tier beam
    if (i < bays) {
      const zMid = (i + 0.5) * bayLen;
      const yMid = ((i + 0.5) / bays) * dy;
      const aRad = bayLen * 0.44;
      for (const tierOff of [-aRad * 0.82 - 0.55, -aRad * 0.82 - 7.35]) {
        const archRing = new THREE.Mesh(
          new THREE.TorusGeometry(aRad, 0.62, 8, 16, Math.PI),
          materials.creamStone
        );
        archRing.rotation.y = Math.PI / 2;
        archRing.scale.set(1, 0.82, 1);
        archRing.position.set(0, yMid + tierOff, zMid);
        g.add(archRing);
      }
      // Mid-tier stone spandrel beam separating the 2 tiers of arches
      const midBeam = new THREE.Mesh(new THREE.BoxGeometry(width * 0.74, 0.85, bayLen), materials.whiteStone);
      midBeam.position.set(0, yMid - 6.8, zMid);
      g.add(midBeam);
    }
  }

  return g;
}

/**
 * 9.1.2 Steel-Cable Suspension Bridge (钢索悬索桥 — Bell Tower Island -> Main City Wall)
 * Twin stone bridge towers at both ends, sweeping parabolic main steel cables, vertical suspender rods,
 * weathered wooden plank deck, and rope-net side guardrails!
 */
function buildSuspensionBridge(materials) {
  const sat = SATELLITES.belltower;
  const startPt = sat.position.clone().addScaledVector(sat.dirToMain, sat.radius - 2.0);
  startPt.y = sat.y + 0.8;
  const endPt = clockToVec3(sat.hour, WORLD.main.wallRadius - 0.5, sat.mainAttachY);

  const { g, horizLen, dy } = frameBetween(startPt, endPt);
  const width = 4.2;

  // Twin Monumental Stone Bridge Towers at both ends (石砌桥塔)
  const towerH = 14.2;
  const towerZPositions = [2.2, horizLen - 2.2];
  const towerTopYs = [towerH, dy + towerH];

  towerZPositions.forEach((tz, idx) => {
    const baseY = idx === 0 ? 0 : dy;
    const tower = new THREE.Group();
    tower.position.set(0, baseY, tz);

    for (const sx of [-width * 0.58, width * 0.58]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.35, towerH, 1.65), materials.whiteStone);
      col.position.set(sx, towerH * 0.5 - 1.5, 0);
      col.castShadow = true;
      tower.add(col);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.2, 4), materials.copperRoof);
      cap.rotation.y = Math.PI / 4;
      cap.position.set(sx, towerH - 0.4, 0);
      tower.add(cap);
    }
    const crossBar1 = new THREE.Mesh(new THREE.BoxGeometry(width * 1.32, 1.1, 1.4), materials.creamStone);
    crossBar1.position.y = towerH * 0.52;
    const crossBar2 = new THREE.Mesh(new THREE.BoxGeometry(width * 1.32, 1.0, 1.4), materials.creamStone);
    crossBar2.position.y = towerH - 2.2;
    tower.add(crossBar1, crossBar2);
    g.add(tower);
  });

  // Gently arched wooden plank bridge deck (木板桥面)
  const plankCount = 34;
  for (let i = 0; i < plankCount; i++) {
    const f = (i + 0.5) / plankCount;
    const z = f * horizLen;
    const camber = Math.sin(f * Math.PI) * 1.1;
    const y = f * dy + camber;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.34, horizLen / plankCount - 0.14), materials.wood);
    plank.position.set(0, y, z);
    plank.castShadow = true;
    plank.receiveShadow = true;
    g.add(plank);
  }

  // Sweeping Parabolic Main Steel Cables + Vertical Suspender Rods + Rope-Net Guardrails!
  for (const sx of [-width * 0.56, width * 0.56]) {
    const cablePts = [];
    const segs = 24;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const z = THREE.MathUtils.lerp(towerZPositions[0], towerZPositions[1], f);
      const topLine = THREE.MathUtils.lerp(towerTopYs[0] - 1.8, towerTopYs[1] - 1.8, f);
      const sag = Math.sin(f * Math.PI) * 9.8;
      cablePts.push(new THREE.Vector3(sx, topLine - sag, z));
    }
    const mainCurve = new THREE.CatmullRomCurve3(cablePts);
    const mainCable = new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 28, 0.16, 6, false), materials.darkIron);
    mainCable.castShadow = true;
    g.add(mainCable);

    // Vertical steel suspender rods hanging from main cable down to wooden deck
    const hangers = 16;
    for (let h = 1; h < hangers; h++) {
      const f = h / hangers;
      const pCable = mainCurve.getPointAt(f);
      const deckY = f * dy + Math.sin(f * Math.PI) * 1.1;
      const rodLen = Math.max(0.5, pCable.y - deckY);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, rodLen, 5), materials.darkIron);
      rod.position.set(sx, deckY + rodLen * 0.5, pCable.z);
      g.add(rod);
    }

    // Side rope handrail & woven diagonal rope-net guardrails (护栏绳网)
    const railPts = [];
    for (let i = 0; i <= 14; i++) {
      const f = i / 14;
      railPts.push(new THREE.Vector3(sx * 0.94, f * dy + Math.sin(f * Math.PI) * 1.1 + 1.15, f * horizLen));
    }
    const railCurve = new THREE.CatmullRomCurve3(railPts);
    const topRope = new THREE.Mesh(new THREE.TubeGeometry(railCurve, 20, 0.06, 5, false), materials.rope);
    g.add(topRope);

    const midRopeCurve = new THREE.CatmullRomCurve3(railPts.map((p) => p.clone().add(new THREE.Vector3(0, -0.5, 0))));
    const midRope = new THREE.Mesh(new THREE.TubeGeometry(midRopeCurve, 20, 0.04, 4, false), materials.rope);
    g.add(midRope);
  }

  return g;
}

/**
 * 9.1.3 Single-Span Stone Arch Bridge (单跨石拱桥 — Monastery Island -> Main City Wall)
 * One graceful sweeping single stone arch with alternating sculpted voussoir arch-stones,
 * narrow paved deck, and low carved stone parapets!
 */
function buildSingleSpanArchBridge(materials) {
  const sat = SATELLITES.monastery;
  const startPt = sat.position.clone().addScaledVector(sat.dirToMain, sat.radius - 1.8);
  startPt.y = sat.y + 0.5;
  const endPt = clockToVec3(sat.hour, WORLD.main.wallRadius - 0.5, sat.mainAttachY);

  const { g, horizLen, dy } = frameBetween(startPt, endPt);
  const width = 3.5; // Narrow picturesque monastery bridge
  const archRise = 10.5;

  // Sweeping single arch rib & alternating sculpted voussoir stone blocks (拱石分缝)!
  const archSegs = 28;
  for (let i = 0; i < archSegs; i++) {
    const f0 = i / archSegs;
    const f1 = (i + 1) / archSegs;
    const fm = (f0 + f1) * 0.5;

    const z0 = f0 * horizLen;
    const z1 = f1 * horizLen;
    const yArch0 = f0 * dy + Math.sin(f0 * Math.PI) * archRise - 4.2 * (1 - Math.sin(f0 * Math.PI));
    const yArch1 = f1 * dy + Math.sin(f1 * Math.PI) * archRise - 4.2 * (1 - Math.sin(f1 * Math.PI));
    const yArchM = (yArch0 + yArch1) * 0.5;

    const segLen = Math.hypot(z1 - z0, yArch1 - yArch0) + 0.12;
    const segPitch = Math.atan2(yArch1 - yArch0, z1 - z0);

    // Alternating light/cream voussoirs for crisp architectural masonry rhythm!
    const vMat = i % 2 === 0 ? materials.whiteStone : materials.creamStone;
    const voussoir = new THREE.Mesh(
      new THREE.BoxGeometry(width + (i % 2 === 0 ? 0.22 : 0.0), 1.45, segLen),
      vMat
    );
    voussoir.position.set(0, yArchM - 0.65, (z0 + z1) * 0.5);
    voussoir.rotation.x = -segPitch;
    voussoir.castShadow = true;
    voussoir.receiveShadow = true;
    g.add(voussoir);

    // Narrow arched cobbled walkway + low stone parapets directly following the graceful curve!
    const yDeckM = fm * dy + Math.sin(fm * Math.PI) * (archRise * 0.72) + 0.55;
    const spandrelH = Math.max(0.5, yDeckM - yArchM);
    const spandrel = new THREE.Mesh(new THREE.BoxGeometry(width - 0.25, spandrelH, horizLen / archSegs + 0.12), materials.whiteStone);
    spandrel.position.set(0, yArchM + spandrelH * 0.5, (z0 + z1) * 0.5);
    spandrel.castShadow = true;
    spandrel.receiveShadow = true;
    g.add(spandrel);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.35, horizLen / archSegs + 0.14), materials.cobble);
    deck.position.set(0, yDeckM, (z0 + z1) * 0.5);
    deck.receiveShadow = true;
    g.add(deck);

    for (const sx of [-width * 0.45, width * 0.45]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.82, horizLen / archSegs + 0.1), materials.creamStone);
      parapet.position.set(sx, yDeckM + 0.5, (z0 + z1) * 0.5);
      g.add(parapet);
    }
  }

  return g;
}

/**
 * 9.1.4 Stone Arch Aqueduct (石拱渡槽 — Waterwheel Island Reservoir -> Upper Citadel Reservoir)
 * Continuous series of tall stone arches carrying an elevated stone water trough with
 * shimmering animated flowing water + 2 side inspection platforms!
 */
function buildAqueductBridge(materials) {
  const sat = SATELLITES.waterwheel;
  // Start right at Waterwheel Island's Circular Reservoir rim (Y = 25.8)
  const startPt = sat.position.clone().addScaledVector(sat.dirToMain, 9.5);
  startPt.y = sat.y + 2.6;
  // End right at the Upper Citadel Reservoir inlet mouth behind Cathedral (Y = 20.6)!
  const endPt = WORLD.main.reservoirCenter.clone().add(new THREE.Vector3(-1.5, 2.0, -8.0));

  const { g, horizLen, dy } = frameBetween(startPt, endPt);
  const width = 3.4;
  const pitch = Math.atan2(dy, horizLen);
  const slopeLen = Math.hypot(horizLen, dy);

  // Elevated U-shaped Stone Water Channel (水槽)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.8, slopeLen + 1.2), materials.whiteStone);
  floor.position.set(0, dy * 0.5, horizLen * 0.5);
  floor.rotation.x = -pitch;
  floor.castShadow = true;
  floor.receiveShadow = true;
  g.add(floor);

  for (const sx of [-width * 0.42, width * 0.42]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, slopeLen + 1.0), materials.creamStone);
    wall.position.set(sx, dy * 0.5 + 0.95, horizLen * 0.5);
    wall.rotation.x = -pitch;
    wall.castShadow = true;
    g.add(wall);
  }

  // Shimmering animated water flowing continuously down the aqueduct trough!
  const waterGeo = new THREE.PlaneGeometry(width - 1.05, slopeLen + 0.8, 4, 28);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMesh = new THREE.Mesh(waterGeo, materials.waterFast);
  waterMesh.position.set(0, dy * 0.5 + 1.15, horizLen * 0.5);
  waterMesh.rotation.x = -pitch;
  g.add(waterMesh);

  // Continuous tall slender Roman/Byzantine stone aqueduct arches underneath
  const bays = 8;
  const bayLen = horizLen / bays;
  for (let i = 0; i < bays; i++) {
    const f = (i + 0.5) / bays;
    const z = f * horizLen;
    const y = f * dy;

    const aqArchR = bayLen * 0.45;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(aqArchR, 0.52, 8, 16, Math.PI), materials.whiteStone);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(0, y - aqArchR - 0.5, z);
    g.add(arch);

    if (i > 0) {
      const pz = i * bayLen;
      const py = (i / bays) * dy;
      const pierH = 11.5 + Math.sin((i / bays) * Math.PI) * 5.5;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, pierH, 1.45), materials.whiteStone);
      pier.position.set(0, py - pierH * 0.5 - 0.3, pz);
      pier.castShadow = true;
      g.add(pier);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(width * 0.38, 4.5, 4), materials.creamStone);
      tip.rotation.set(Math.PI, Math.PI / 4, 0);
      tip.position.set(0, py - pierH - 2.4, pz);
      g.add(tip);

      // Two side inspection platforms along the aqueduct (检修小平台)
      if (i === 3 || i === 5) {
        const side = i === 3 ? -1 : 1;
        const plat = new THREE.Group();
        plat.position.set(side * (width * 0.5 + 1.1), py + 0.4, pz);
        const pFloor = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.35, 3.2), materials.wood);
        plat.add(pFloor);
        const pRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 3.2), materials.darkWood);
        pRail.position.set(side * 1.0, 0.55, 0);
        plat.add(pRail);
        const pLamp = buildLampPost(materials, 2.4);
        pLamp.position.set(side * 0.85, 0.2, 1.3);
        plat.add(pLamp);
        g.add(plat);
      }
    }
  }

  return g;
}

/**
 * 9.1.5 Broken Ancient Stone Bridge (断开的旧石桥 — Ruins Island -> Main City Wall)
 * Old weathered stone bridge collapsed across its center span, bridged temporarily with
 * sagging wooden planks & lashed ropes, with fractured masonry chunks hanging underneath!
 */
function buildBrokenStoneBridge(materials, rng) {
  const sat = SATELLITES.ruins;
  const startPt = sat.position.clone().addScaledVector(sat.dirToMain, sat.radius - 1.8);
  startPt.y = sat.y + 0.5;
  const endPt = clockToVec3(sat.hour, WORLD.main.wallRadius - 0.5, sat.mainAttachY);

  const { g, horizLen, dy } = frameBetween(startPt, endPt);
  const width = 4.4;
  const pitch = Math.atan2(dy, horizLen);

  // Two surviving weathered stone bridge stubs on left & right (collapsed between 36% and 64%!)
  const stubs = [
    { f0: 0.0, f1: 0.36 },
    { f0: 0.64, f1: 1.0 },
  ];
  for (const st of stubs) {
    const z0 = st.f0 * horizLen;
    const z1 = st.f1 * horizLen;
    const len = z1 - z0;
    const fm = (st.f0 + st.f1) * 0.5;
    const ym = fm * dy;

    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 1.3, len), materials.weatheredStatue);
    slab.position.set(0, ym, (z0 + z1) * 0.5);
    slab.rotation.x = -pitch;
    slab.castShadow = true;
    slab.receiveShadow = true;
    g.add(slab);

    // Partial stone arches & broken piers cleanly seated under stubs
    const brArchR = len * 0.40;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(brArchR, 0.62, 6, 12, Math.PI), materials.weatheredStatue);
    arch.rotation.y = Math.PI / 2;
    arch.position.set(0, ym - brArchR - 0.85, (z0 + z1) * 0.5);
    g.add(arch);

    // Partially crumbled low stone parapets
    for (const sx of [-width * 0.44, width * 0.44]) {
      for (let k = 0; k < 4; k++) {
        if ((k === 3 && st.f0 === 0) || (k === 0 && st.f0 > 0)) continue; // Missing at break edge!
        const kf = st.f0 + (k + 0.5) / 4 * (st.f1 - st.f0);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, len * 0.21), materials.weatheredStatue);
        rail.position.set(sx, kf * dy + 0.9, kf * horizLen);
        g.add(rail);
      }
    }
  }

  // Collapsed middle chasm (0.36 -> 0.64): sagging temporary wooden plank & rope bridge!
  const gapStartZ = 0.35 * horizLen;
  const gapEndZ = 0.65 * horizLen;
  const gapStartY = 0.35 * dy + 0.55;
  const gapEndY = 0.65 * dy + 0.55;
  const gapPlanks = 14;

  for (let i = 0; i < gapPlanks; i++) {
    const f = (i + 0.5) / gapPlanks;
    const z = THREE.MathUtils.lerp(gapStartZ, gapEndZ, f);
    const sag = Math.sin(f * Math.PI) * 1.45;
    const y = THREE.MathUtils.lerp(gapStartY, gapEndY, f) - sag;

    const plank = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.22, (gapEndZ - gapStartZ) / gapPlanks - 0.18), materials.wood);
    plank.position.set((rng() - 0.5) * 0.16, y, z);
    plank.rotation.z = (rng() - 0.5) * 0.08;
    plank.castShadow = true;
    g.add(plank);
  }

  // Thick lashed support ropes & rope handrails spanning the collapsed gap
  for (const sx of [-width * 0.34, width * 0.34]) {
    for (const yOff of [-0.12, 1.05]) {
      const ropeCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(sx, gapStartY + yOff, gapStartZ - 0.8),
        new THREE.Vector3(sx, (gapStartY + gapEndY) * 0.5 - 1.55 + yOff, (gapStartZ + gapEndZ) * 0.5),
        new THREE.Vector3(sx, gapEndY + yOff, gapEndZ + 0.8)
      );
      const rope = new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 14, 0.09, 5, false), materials.rope);
      g.add(rope);
    }
  }

  // Broken masonry chunks dangling on vines & chains beneath the collapsed gap (桥下挂着断落石块)!
  for (let d = 0; d < 5; d++) {
    const f = 0.37 + (d / 4) * 0.26;
    const z = f * horizLen;
    const yTop = f * dy - 0.4;
    const dropLen = 2.4 + rng() * 4.5;

    const vineRope = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, dropLen, 5), materials.vineLeaf);
    vineRope.position.set((rng() - 0.5) * 2.4, yTop - dropLen * 0.5, z);
    g.add(vineRope);

    const chunk = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.65 + rng() * 0.55, 0),
      materials.weatheredStatue
    );
    chunk.position.set(vineRope.position.x, yTop - dropLen, z);
    chunk.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    chunk.castShadow = true;
    g.add(chunk);
  }

  return g;
}

/**
 * 9.2 Outer Ring Road (外环道路 — Unified Closed-Loop Arched White Stone Viaduct connecting all 6 Satellite Islands)
 * Includes:
 * - Uniform arched masonry piers, balustrades, evenly spaced warm lamp posts, scenic overlooks
 * - Stepped stair-and-landing transitions on steep elevation climbs
 * - Domed white-stone Gate Pavilions (小门亭) at every satellite island entry & exit
 * - Deteriorated ruins segment (missing balusters, tilted paving slabs, creeping vines) approaching Ruins Island!
 */
function buildOuterRingRoad(materials, rng) {
  const group = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const width = 4.2;

  for (const seg of RING_SEGMENTS) {
    const segGroup = new THREE.Group();
    const { curve, length, isRuined, startPt, endPt } = seg;

    // 1) Domed Gate Pavilions (小门亭) at both entry & exit landings on the satellite islands!
    for (const [pt, tTan] of [[startPt, 0.02], [endPt, 0.98]]) {
      const pav = buildGatePavilion(materials, 4.4, 5.2);
      pav.position.copy(pt);
      curve.getTangentAt(tTan, tangent);
      const flatTan = new THREE.Vector3(tangent.x, 0, tangent.z).normalize();
      pav.rotation.y = Math.atan2(flatTan.x, flatTan.z);
      segGroup.add(pav);
    }

    // 2) Continuous Curved White-Stone Arched Roadway Deck, Stepped Transitions, Balustrades & Lamp Posts
    const stepCount = Math.max(18, Math.round(length / 4.2));
    const slopeRatio = Math.abs(endPt.y - startPt.y) / length;
    const isSteep = slopeRatio > 0.14;

    for (let i = 0; i < stepCount; i++) {
      const t0 = i / stepCount;
      const t1 = (i + 1) / stepCount;
      const tm = (t0 + t1) * 0.5;
      const p0 = curve.getPointAt(t0);
      const p1 = curve.getPointAt(t1);
      const pm = curve.getPointAt(tm);
      const span = p0.distanceTo(p1);

      curve.getTangentAt(tm, tangent).normalize();
      side.crossVectors(tangent, up).normalize();
      const yaw = Math.atan2(tangent.x, tangent.z);
      const pitch = Math.asin(THREE.MathUtils.clamp(tangent.y, -0.7, 0.7));

      const elem = new THREE.Group();
      elem.position.copy(pm);
      elem.rotation.y = yaw;

      // Roadway stone slab (slightly tilted/cracked on ruined segment; stepped stairs + landings on steep slopes!)
      const slabMat = isRuined ? materials.weatheredStatue : materials.whiteStone;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.85, span + 0.35), slabMat);
      slab.rotation.x = isSteep && i % 4 === 0 ? 0 : -pitch; // flat resting landing every 4th segment on steep grades
      if (isRuined && i % 3 === 0) {
        slab.rotation.z = (rng() - 0.5) * 0.09;
      }
      slab.castShadow = true;
      slab.receiveShadow = true;
      elem.add(slab);

      // Visible stone stair treads on steep segments
      if (isSteep && i % 4 !== 0) {
        for (let st = -1; st <= 1; st++) {
          const tread = new THREE.Mesh(new THREE.BoxGeometry(width - 0.8, 0.25, span * 0.28), materials.creamStone);
          tread.position.set(0, 0.45 + st * (p1.y - p0.y) * 0.33, st * span * 0.3);
          elem.add(tread);
        }
      }

      // Balustrades along both sides (with authentic missing gaps on the Ruins Island segments!)
      for (const s of [-1, 1]) {
        const missingRail = isRuined && (i % 3 === 1 || (i % 5 === 2 && s > 0));
        if (!missingRail) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.92, span + 0.16), isRuined ? materials.weatheredStatue : materials.creamStone);
          rail.position.set(s * (width * 0.45), 0.82, 0);
          rail.rotation.x = -pitch;
          elem.add(rail);
        }
      }

      // Unified continuous supporting stone arches & tapered piers strictly underneath roadway!
      if (i % 3 === 1 && i > 0 && i < stepCount - 1) {
        const ringArchR = span * 1.28;
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(ringArchR, 0.46, 7, 14, Math.PI),
          slabMat
        );
        arch.rotation.y = Math.PI / 2;
        arch.scale.set(1, 0.72, 1);
        arch.position.set(0, -ringArchR * 0.72 - 0.52, 0);
        elem.add(arch);
      }
      if (i % 3 === 0 && i > 1 && i < stepCount - 1) {
        const pierH = 7.8;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(width * 0.7, pierH, 1.3), slabMat);
        pier.position.set(0, -pierH * 0.5 - 0.35, 0);
        pier.castShadow = true;
        elem.add(pier);

        const tip = new THREE.Mesh(new THREE.ConeGeometry(width * 0.36, 3.8, 4), materials.creamStone);
        tip.rotation.set(Math.PI, Math.PI / 4, 0);
        tip.position.set(0, -pierH - 2.1, 0);
        elem.add(tip);

        // Evenly spaced warm glowing lamp posts (skipped occasionally on ruined segment)
        if (!isRuined || i % 6 === 0) {
          const lamp = buildLampPost(materials, 2.8);
          lamp.position.set(width * 0.44, 1.15, 0);
          elem.add(lamp);
        }

        // Creeping vines on ruined outer-ring bridge piers
        if (isRuined) {
          const vine = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 5.2), materials.vineLeaf);
          vine.position.set(width * 0.48, -2.5, 0);
          vine.rotation.y = Math.PI / 2;
          elem.add(vine);
        }
      }

      // Cantilevered small scenic viewing balcony at midpoint of each outer ring arc!
      if (i === Math.floor(stepCount / 2)) {
        const balc = new THREE.Group();
        balc.position.set(width * 0.52 + 0.5, 0.05, 0);
        const bDeck = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.7, 0.7, 12), slabMat);
        balc.add(bDeck);
        const bCorbel = new THREE.Mesh(new THREE.ConeGeometry(1.65, 2.8, 8), materials.creamStone);
        bCorbel.rotation.x = Math.PI;
        bCorbel.position.y = -1.7;
        balc.add(bCorbel);
        const bRail = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.12, 6, 14), materials.creamStone);
        bRail.rotation.x = Math.PI / 2;
        bRail.position.y = 0.92;
        balc.add(bRail);
        elem.add(balc);
      }

      segGroup.add(elem);
    }

    group.add(segGroup);
  }

  return group;
}

export function buildBridgesAndRingRoad(materials) {
  const group = new THREE.Group();
  const rng = createRng(9091);

  group.add(
    buildViaductBridge(materials),
    buildSuspensionBridge(materials),
    buildSingleSpanArchBridge(materials),
    buildAqueductBridge(materials),
    buildBrokenStoneBridge(materials, rng),
    buildOuterRingRoad(materials, rng)
  );

  return { group };
}
