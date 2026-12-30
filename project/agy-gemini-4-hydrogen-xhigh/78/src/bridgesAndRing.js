import * as THREE from 'three';
import { SATELLITE_ISLANDS, createRng } from './config.js';

export function buildBridgesAndRing(scene, mats) {
  const group = new THREE.Group();
  group.name = 'BridgesAndOuterRing';
  const rng = createRng(78602);

  // Helper: point on island rim toward a target
  function islandRimPoint(island, towardPt, inset = 0.88) {
    const dir = new THREE.Vector3().subVectors(towardPt, island.pos);
    dir.y = 0;
    dir.normalize();
    return new THREE.Vector3(
      island.pos.x + dir.x * island.deckRadius * inset,
      island.y,
      island.pos.z + dir.z * island.deckRadius * inset
    );
  }

  // ===========================================================================
  // 1. Multi-tier White Stone Viaduct (Airship Port -> Main Island)
  // ===========================================================================
  {
    const isl = SATELLITE_ISLANDS.airship;
    const pA = isl.mainLanding.clone();
    const pB = islandRimPoint(isl, pA, 0.86);
    group.add(buildMultiTierViaduct(pA, pB, mats));
  }

  // ===========================================================================
  // 2. Steel-Cable Suspension Bridge (Bell Tower -> Main Island)
  // ===========================================================================
  {
    const isl = SATELLITE_ISLANDS.bellTower;
    const pA = isl.mainLanding.clone();
    const pB = islandRimPoint(isl, pA, 0.84);
    group.add(buildSuspensionBridge(pA, pB, mats));
  }

  // ===========================================================================
  // 3. Single-Span Stone Arch Bridge (Monastery -> Main Island)
  // ===========================================================================
  {
    const isl = SATELLITE_ISLANDS.monastery;
    const pA = isl.mainLanding.clone();
    const pB = islandRimPoint(isl, pA, 0.88);
    group.add(buildSingleSpanArchBridge(pA, pB, mats));
  }

  // ===========================================================================
  // 4. Stone-Arch Aqueduct (Waterwheel Cistern -> Sanctuary Reservoir)
  // ===========================================================================
  {
    const isl = SATELLITE_ISLANDS.waterwheel;
    const pStart = new THREE.Vector3(isl.pos.x + 1.8, isl.y + 1.9, isl.pos.z + 11.2);
    const pEnd = new THREE.Vector3(-1.5, 18.0, -32.7);
    group.add(buildAqueduct(pStart, pEnd, mats));
  }

  // ===========================================================================
  // 5. Broken Old Stone Bridge with Plank & Rope Repair (Ruins -> Main Island)
  // ===========================================================================
  {
    const isl = SATELLITE_ISLANDS.ruins;
    const pA = isl.mainLanding.clone();
    const pB = islandRimPoint(isl, pA, 0.88);
    group.add(buildBrokenStoneBridge(pA, pB, mats));
  }

  // ===========================================================================
  // 6. Unified Outer Ring Road Loop connecting all 6 Satellite Islands
  //    Airship -> Monastery -> Waterwheel -> BellTower -> Ruins -> Lighthouse -> Airship
  // ===========================================================================
  const ringOrder = [
    SATELLITE_ISLANDS.airship,
    SATELLITE_ISLANDS.monastery,
    SATELLITE_ISLANDS.waterwheel,
    SATELLITE_ISLANDS.bellTower,
    SATELLITE_ISLANDS.ruins,
    SATELLITE_ISLANDS.lighthouse,
  ];

  for (let i = 0; i < ringOrder.length; i++) {
    const islA = ringOrder[i];
    const islB = ringOrder[(i + 1) % ringOrder.length];

    // Anchor on lateral rim of each island along outer ring direction
    const segDir = new THREE.Vector3().subVectors(islB.pos, islA.pos);
    segDir.y = 0;
    segDir.normalize();

    const pStart = new THREE.Vector3(
      islA.pos.x + segDir.x * (islA.deckRadius * 0.92),
      islA.y,
      islA.pos.z + segDir.z * (islA.deckRadius * 0.92)
    );
    const pEnd = new THREE.Vector3(
      islB.pos.x - segDir.x * (islB.deckRadius * 0.92),
      islB.y,
      islB.pos.z - segDir.z * (islB.deckRadius * 0.92)
    );

    // Gate Pavilions (门亭) at entry & exit of each island along the ring road
    const yaw = Math.atan2(segDir.x, segDir.z);
    const gateA = buildRingGatePavilion(mats);
    gateA.position.copy(pStart);
    gateA.rotation.y = yaw;
    group.add(gateA);

    const gateB = buildRingGatePavilion(mats);
    gateB.position.copy(pEnd);
    gateB.rotation.y = yaw;
    group.add(gateB);

    // Determine outward bow midpoint (keeps road nicely outside radial bridges & foreground sightline)
    const mid = new THREE.Vector3().lerpVectors(pStart, pEnd, 0.5);
    const radialOut = new THREE.Vector3(mid.x, 0, mid.z).normalize();
    const isFrontClosingSpan = i === ringOrder.length - 1; // Lighthouse -> Airship front arc
    const bowDist = isFrontClosingSpan ? 26.0 : 12.0;
    mid.addScaledVector(radialOut, bowDist);

    const isRuinsSegment = islA.id === 'ruins' || islB.id === 'ruins';
    const hasBigElevation = Math.abs(pEnd.y - pStart.y) > 12;

    group.add(
      buildOuterRingViaduct(pStart, mid, pEnd, mats, rng, {
        damagedNearEnd: islB.id === 'ruins' ? 'end' : islA.id === 'ruins' ? 'start' : null,
        hasViewingAlcove: !isRuinsSegment,
        addSteppedRamp: hasBigElevation,
      })
    );
  }

  scene.add(group);
  return { group };
}

function buildMultiTierViaduct(pA, pB, mats) {
  const g = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = dir.length();
  const yaw = Math.atan2(dir.x, dir.z);
  const mid = new THREE.Vector3().lerpVectors(pA, pB, 0.5);

  const local = new THREE.Group();
  local.position.copy(mid);
  local.rotation.y = yaw;

  // Road deck with gentle crown
  const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.75, len + 1.5), mats.whiteStone);
  deck.position.y = -0.35;
  deck.castShadow = true;
  deck.receiveShadow = true;
  local.add(deck);

  // Balustrade & lamps
  for (const sx of [-1.95, 1.95]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.95, len), mats.whiteStone);
    rail.position.set(sx, 0.5, 0);
    local.add(rail);
  }

  // Two tiers of masonry arches + tapered suspended piers beneath
  const bays = 4;
  const bayLen = len / bays;
  for (let i = 0; i <= bays; i++) {
    const z = -len * 0.5 + i * bayLen;
    // Tall pier tapering downward into suspended stone cone
    if (i > 0 && i < bays) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.6, 9.5, 1.6), mats.warmStone);
      pier.position.set(0, -5.2, z);
      pier.castShadow = true;
      local.add(pier);

      const coneTip = new THREE.Mesh(new THREE.ConeGeometry(1.15, 5.2, 4), mats.weatheredStone);
      coneTip.rotation.y = Math.PI * 0.25;
      coneTip.rotation.x = Math.PI;
      coneTip.position.set(0, -12.5, z);
      local.add(coneTip);
    }

    // Lamp posts on deck
    if (i > 0 && i < bays) {
      for (const sx of [-1.95, 1.95]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.0, 6), mats.iron);
        pole.position.set(sx, 1.6, z);
        local.add(pole);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mats.lampGlow);
        bulb.position.set(sx, 2.7, z);
        local.add(bulb);
      }
    }

    if (i < bays) {
      const archCenterZ = z + bayLen * 0.5;
      // Upper tier arch
      const uArch = new THREE.Mesh(
        new THREE.TorusGeometry(bayLen * 0.44, 0.45, 7, 14, Math.PI),
        mats.whiteStone
      );
      uArch.rotation.y = Math.PI / 2;
      uArch.position.set(0, -4.6, archCenterZ);
      uArch.scale.set(1, 0.85, 3.6);
      local.add(uArch);

      // Lower tier arch
      const lArch = new THREE.Mesh(
        new THREE.TorusGeometry(bayLen * 0.42, 0.42, 7, 14, Math.PI),
        mats.weatheredStone
      );
      lArch.rotation.y = Math.PI / 2;
      lArch.position.set(0, -8.8, archCenterZ);
      lArch.scale.set(1, 0.82, 3.1);
      local.add(lArch);
    }
  }

  // Two projecting semicircular viewing balconies on opposite sides
  for (const [side, bz] of [[-1, -len * 0.22], [1, len * 0.22]]) {
    const alc = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 1.8, 0.75, 12), mats.whiteStone);
    alc.position.set(side * 2.4, -0.35, bz);
    local.add(alc);
    const alcRail = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.16, 6, 14, Math.PI), mats.whiteStone);
    alcRail.rotation.x = Math.PI / 2;
    alcRail.rotation.z = side > 0 ? 0 : Math.PI;
    alcRail.position.set(side * 2.4, 0.55, bz);
    local.add(alcRail);
  }

  g.add(local);
  return g;
}

function buildSuspensionBridge(pA, pB, mats) {
  const g = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = dir.length();
  const yaw = Math.atan2(dir.x, dir.z);
  const mid = new THREE.Vector3().lerpVectors(pA, pB, 0.5);

  const local = new THREE.Group();
  local.position.copy(mid);
  local.rotation.y = yaw;

  const halfL = len * 0.5;
  const towerZ = [-(halfL - 2.0), halfL - 2.0];
  const towerTopY = 9.5;

  // Stone Suspension Pylons at both bridge ends
  for (const tz of towerZ) {
    for (const sx of [-2.1, 2.1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.3, 10.6, 1.4), mats.whiteStone);
      col.position.set(sx, 4.5, tz);
      col.castShadow = true;
      local.add(col);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.8, 4), mats.copper);
      cap.rotation.y = Math.PI * 0.25;
      cap.position.set(sx, 10.7, tz);
      local.add(cap);
    }
    const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.3, 1.4), mats.warmStone);
    crossBeam.position.set(0, 8.2, tz);
    local.add(crossBeam);
  }

  // Gently arched wooden plank deck + steel deck edge beams
  const deckSegs = 22;
  for (let i = 0; i < deckSegs; i++) {
    const f = (i + 0.5) / deckSegs;
    const z = THREE.MathUtils.lerp(-halfL, halfL, f);
    const camber = Math.sin(f * Math.PI) * 1.1;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.26, (len / deckSegs) * 0.92), mats.wood);
    plank.position.set(0, camber - 0.15, z);
    plank.castShadow = true;
    plank.receiveShadow = true;
    local.add(plank);
  }

  // Twin Catenary Main Steel Cables + Vertical Suspenders + Side Guardrail Rope Nets
  for (const sx of [-1.85, 1.85]) {
    const cablePts = [];
    const railPts = [];
    const samples = 20;
    for (let i = 0; i <= samples; i++) {
      const f = i / samples;
      const z = THREE.MathUtils.lerp(towerZ[0], towerZ[1], f);
      const sag = Math.sin(f * Math.PI) * 6.8;
      const cy = towerTopY - sag;
      cablePts.push(new THREE.Vector3(sx, cy, z));

      const camber = Math.sin(f * Math.PI) * 1.1;
      railPts.push(new THREE.Vector3(sx * 0.9, camber + 1.05, z));

      // Vertical steel suspender rod every other sample
      if (i > 0 && i < samples) {
        const rodLen = cy - camber;
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, rodLen, 5), mats.iron);
        rod.position.set(sx * 0.96, camber + rodLen * 0.5, z);
        local.add(rod);
      }

      // Guardrail post
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.15, 5), mats.woodDark);
      post.position.set(sx * 0.9, camber + 0.5, z);
      local.add(post);
    }
    const cableGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePts), 28, 0.13, 6, false);
    const cableMesh = new THREE.Mesh(cableGeo, mats.iron);
    cableMesh.castShadow = true;
    local.add(cableMesh);

    // Top & mid rope-mesh guardrail strands
    for (const hOff of [0, -0.45]) {
      const shifted = railPts.map((p) => new THREE.Vector3(p.x, p.y + hOff, p.z));
      const rGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(shifted), 24, 0.045, 5, false);
      local.add(new THREE.Mesh(rGeo, mats.wood));
    }
  }

  g.add(local);
  return g;
}

function buildSingleSpanArchBridge(pA, pB, mats) {
  const g = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const horizLen = Math.hypot(dir.x, dir.z);
  const yaw = Math.atan2(dir.x, dir.z);

  const local = new THREE.Group();
  local.position.copy(pA);
  local.rotation.y = yaw;

  const spanSegs = 22;
  const dy = pB.y - pA.y;

  // Gentle hump-backed stone deck from Z=0 to Z=horizLen
  for (let i = 0; i < spanSegs; i++) {
    const f0 = i / spanSegs;
    const f1 = (i + 1) / spanSegs;
    const fm = (f0 + f1) * 0.5;
    const z = fm * horizLen;
    const y = fm * dy + Math.sin(fm * Math.PI) * 2.4;
    const segLen = horizLen / spanSegs + 0.2;

    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, segLen), mats.warmStone);
    slab.position.set(0, y - 0.25, z);
    slab.castShadow = true;
    slab.receiveShadow = true;
    local.add(slab);

    // Low stone parapet walls
    for (const sx of [-1.45, 1.45]) {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, segLen), mats.whiteStone);
      parapet.position.set(sx, y + 0.36, z);
      local.add(parapet);
    }

    // Voussoir arch stones underneath forming a graceful single arch
    const archY = fm * dy - 4.8 + Math.sin(fm * Math.PI) * 6.8;
    const voussoir = new THREE.Mesh(
      new THREE.BoxGeometry(2.95, 0.9, segLen * 0.86),
      i % 2 === 0 ? mats.whiteStone : mats.weatheredStone
    );
    voussoir.position.set(0, archY, z);
    voussoir.rotation.x = -Math.cos(fm * Math.PI) * 0.42;
    voussoir.castShadow = true;
    local.add(voussoir);

    // Spandrel stone masonry filling between arch rib and road deck
    const fillH = Math.max(0.2, y - archY - 0.4);
    if (fillH > 0.25) {
      const spandrel = new THREE.Mesh(new THREE.BoxGeometry(2.6, fillH, segLen * 0.9), mats.warmStone);
      spandrel.position.set(0, archY + fillH * 0.5, z);
      local.add(spandrel);
    }
  }

  g.add(local);
  return g;
}

function buildAqueduct(pStart, pEnd, mats) {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    pStart.clone(),
    new THREE.Vector3().lerpVectors(pStart, pEnd, 0.5).add(new THREE.Vector3(1.5, 0.2, 0)),
    pEnd.clone(),
  ]);

  const segs = 28;
  const pts = curve.getPoints(segs);
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < segs; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const mid = new THREE.Vector3().lerpVectors(p0, p1, 0.5);
    const tangent = new THREE.Vector3().subVectors(p1, p0);
    const stepLen = tangent.length() + 0.15;
    const yaw = Math.atan2(tangent.x, tangent.z);

    // U-shaped masonry water trough (base + twin trough walls)
    const troughGroup = new THREE.Group();
    troughGroup.position.copy(mid);
    troughGroup.rotation.y = yaw;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, stepLen), mats.whiteStone);
    floor.position.y = -0.3;
    floor.castShadow = true;
    troughGroup.add(floor);

    for (const sx of [-0.85, 0.85]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.85, stepLen), mats.whiteStone);
      sideWall.position.set(sx, 0.35, 0);
      troughGroup.add(sideWall);
    }

    // Continuous stone arch supports & tapered hanging piers every 4 steps
    if (i % 4 === 2 && i > 1 && i < segs - 1) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.6, 1.5), mats.warmStone);
      pier.position.set(0, -4.3, 0);
      pier.castShadow = true;
      troughGroup.add(pier);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(1.05, 4.2, 4), mats.weatheredStone);
      tip.rotation.y = Math.PI * 0.25;
      tip.rotation.x = Math.PI;
      tip.position.set(0, -10.2, 0);
      troughGroup.add(tip);

      // Maintenance inspection balcony platforms on 2 piers
      if (i === 10 || i === 18) {
        const plat = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 2.2), mats.wood);
        plat.position.set(1.55, -0.35, 0);
        troughGroup.add(plat);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.85, 2.2), mats.woodDark);
        rail.position.set(2.35, 0.15, 0);
        troughGroup.add(rail);
      }
    }

    if (i % 4 === 0 && i < segs - 2) {
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(3.5, 0.42, 7, 14, Math.PI),
        mats.warmStone
      );
      arch.rotation.y = Math.PI / 2;
      arch.position.set(0, -4.2, stepLen * 1.5);
      arch.scale.set(1, 0.95, 1.8);
      troughGroup.add(arch);
    }

    g.add(troughGroup);
  }
  return g;
}

function buildBrokenStoneBridge(pA, pB, mats) {
  const g = new THREE.Group();
  const dir = new THREE.Vector3().subVectors(pB, pA);
  const len = dir.length();
  const yaw = Math.atan2(dir.x, dir.z);

  const local = new THREE.Group();
  local.position.copy(pA);
  local.rotation.y = yaw;

  const dy = pB.y - pA.y;

  // Surviving weathered stone bridge stubs at both ends (0..0.34 and 0.66..1.0)
  const stubs = [
    [0.0, 0.34],
    [0.66, 1.0],
  ];
  for (const [f0, f1] of stubs) {
    const segs = 6;
    for (let i = 0; i < segs; i++) {
      const fm = THREE.MathUtils.lerp(f0, f1, (i + 0.5) / segs);
      const segL = ((f1 - f0) * len) / segs + 0.12;
      const y = fm * dy;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.9, segL), mats.weatheredStone);
      slab.position.set(0, y - 0.45, fm * len);
      slab.castShadow = true;
      slab.receiveShadow = true;
      local.add(slab);

      // Broken uneven parapets
      for (const sx of [-1.48, 1.48]) {
        if ((i + (sx > 0 ? 1 : 0)) % 3 !== 2) {
          const par = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.68, segL * 0.8), mats.weatheredStone);
          par.position.set(sx, y + 0.34, fm * len);
          local.add(par);
        }
      }
    }
  }

  // Collapsed arch blocks & hanging masonry debris dangling beneath the broken gap
  for (const [fz, dropY, tilt] of [[0.35, -2.6, 0.45], [0.64, -3.0, -0.52], [0.42, -4.4, 0.8]]) {
    const debris = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 1.3), mats.weatheredStone);
    debris.position.set((fz - 0.5) * 2.5, fz * dy + dropY, fz * len);
    debris.rotation.set(tilt, tilt * 0.7, tilt * 0.4);
    local.add(debris);
    const hangChain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, Math.abs(dropY), 5), mats.iron);
    hangChain.position.set((fz - 0.5) * 2.5, fz * dy + dropY * 0.5, fz * len);
    local.add(hangChain);
  }

  // Temporary wooden plank footbridge + sagging rope handrails bridging the collapsed center gap (0.32..0.68)
  const plankCount = 14;
  for (let i = 0; i < plankCount; i++) {
    const fm = THREE.MathUtils.lerp(0.32, 0.68, (i + 0.5) / plankCount);
    const sag = Math.sin(((fm - 0.32) / 0.36) * Math.PI) * -0.55;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 0.65), mats.wood);
    plank.position.set(0, fm * dy + sag + 0.08, fm * len);
    plank.rotation.y = Math.sin(i * 1.9) * 0.06;
    plank.castShadow = true;
    local.add(plank);
  }
  for (const sx of [-1.1, 1.1]) {
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const fm = THREE.MathUtils.lerp(0.32, 0.68, k / 8);
      const sag = Math.sin((k / 8) * Math.PI) * -0.6;
      pts.push(new THREE.Vector3(sx, fm * dy + sag + 0.95, fm * len));
    }
    const ropeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.05, 5, false);
    local.add(new THREE.Mesh(ropeGeo, mats.wood));

    for (const endF of [0.33, 0.67]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.1, 5), mats.woodDark);
      post.position.set(sx, endF * dy + 0.55, endF * len);
      local.add(post);
    }
  }

  g.add(local);
  return g;
}

function buildRingGatePavilion(mats) {
  const g = new THREE.Group();

  // Four corner stone piers leaving clear archway for the road through Z
  for (const sx of [-2.3, 2.3]) {
    for (const sz of [-1.4, 1.4]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.8, 0.85), mats.whiteStone);
      pier.position.set(sx, 1.9, sz);
      pier.castShadow = true;
      g.add(pier);
    }
  }

  const entablature = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.75, 3.8), mats.warmStone);
  entablature.position.y = 4.1;
  entablature.castShadow = true;
  g.add(entablature);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(2.3, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
    mats.copper
  );
  dome.position.y = 4.45;
  dome.castShadow = true;
  g.add(dome);

  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.22, 1.1, 6), mats.gold);
  fin.position.y = 7.1;
  g.add(fin);

  return g;
}

function buildOuterRingViaduct(pStart, pMid, pEnd, mats, rng, opts) {
  const g = new THREE.Group();
  // Smooth elevated curve with slightly flatter start/end tangent transition at gates
  const pMidElevated = pMid.clone();
  const curve = new THREE.CatmullRomCurve3([pStart, pMidElevated, pEnd]);
  const totalLen = curve.getLength();
  const segCount = Math.max(20, Math.round(totalLen / 3.8));
  const pts = curve.getPoints(segCount);

  for (let i = 0; i < segCount; i++) {
    const u = (i + 0.5) / segCount;
    const a = pts[i];
    const b = pts[i + 1];
    const segMid = new THREE.Vector3().lerpVectors(a, b, 0.5);
    const tangent = new THREE.Vector3().subVectors(b, a);
    const fullSegLen = tangent.length();
    const horizLen = Math.hypot(tangent.x, tangent.z);
    const yaw = Math.atan2(tangent.x, tangent.z);
    const pitch = -Math.atan2(tangent.y, Math.max(horizLen, 0.001));

    // Check if this segment is in the weathered/damaged Ruins section
    const isDamagedZone =
      (opts.damagedNearEnd === 'start' && u < 0.38) ||
      (opts.damagedNearEnd === 'end' && u > 0.62);

    const seg = new THREE.Group();
    seg.position.copy(segMid);
    seg.rotation.y = yaw;

    // Pitched sub-group for continuous sloping road surface + parapet railings (zero jagged stair steps!)
    const pitchedDeck = new THREE.Group();
    pitchedDeck.rotation.x = pitch;

    const deckMat = isDamagedZone ? mats.weatheredStone : mats.whiteStone;
    const deckLen = fullSegLen + 0.32;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.68, deckLen), deckMat);
    slab.position.y = -0.34;
    if (isDamagedZone && i % 3 === 1) {
      slab.rotation.z = (rng() - 0.5) * 0.08;
      slab.position.y -= 0.05;
    }
    slab.castShadow = true;
    slab.receiveShadow = true;
    pitchedDeck.add(slab);

    // Subtle stone tread ribs along sloped deck for traction / stepped transition feel
    if (opts.addSteppedRamp && i % 2 === 0) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.14, 0.55), mats.warmStone);
      tread.position.set(0, 0.04, 0);
      pitchedDeck.add(tread);
    }

    // Balustrade railings (gap-toothed where damaged near Ruins!)
    for (const sx of [-1.72, 1.72]) {
      const skipRail = isDamagedZone && ((i + (sx > 0 ? 1 : 0)) % 3 !== 0);
      if (!skipRail) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.85, deckLen * 0.96), deckMat);
        rail.position.set(sx, 0.42, 0);
        pitchedDeck.add(rail);
      }
    }
    seg.add(pitchedDeck);

    // Plumb vertical masonry arch + hanging tapered pier beneath
    if (i % 2 === 0) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.3, 4.4, 1.2), mats.warmStone);
      pier.position.set(0, -2.8, 0);
      seg.add(pier);

      const pierTip = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.0, 4), mats.weatheredStone);
      pierTip.rotation.y = Math.PI * 0.25;
      pierTip.rotation.x = Math.PI;
      pierTip.position.set(0, -6.4, 0);
      seg.add(pierTip);
    }

    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(horizLen * 0.48 + 0.12, 0.32, 6, 12, Math.PI),
      deckMat
    );
    arch.rotation.y = Math.PI / 2;
    arch.position.set(0, -2.6, 0);
    arch.scale.set(1, 0.85, 2.7);
    seg.add(arch);

    // Evenly spaced vertical lamp posts along outer ring
    if (i % 4 === 2 && !isDamagedZone) {
      for (const sx of [-1.72, 1.72]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.9, 6), mats.iron);
        pole.position.set(sx, 1.4, 0);
        seg.add(pole);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 7), mats.lampGlow);
        bulb.position.set(sx, 2.42, 0);
        seg.add(bulb);
      }
    }

    // Projecting outer viewing balcony at midpoint
    if (opts.hasViewingAlcove && i === Math.floor(segCount / 2)) {
      const alc = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.7, 0.65, 12), mats.whiteStone);
      alc.position.set(2.1, -0.32, 0);
      seg.add(alc);
      const aRail = new THREE.Mesh(new THREE.TorusGeometry(1.98, 0.14, 6, 12, Math.PI), mats.whiteStone);
      aRail.rotation.x = Math.PI / 2;
      aRail.position.set(2.1, 0.45, 0);
      seg.add(aRail);
    }

    g.add(seg);
  }

  return g;
}
