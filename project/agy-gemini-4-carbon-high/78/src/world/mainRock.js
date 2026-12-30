import * as THREE from 'three';
import { WORLD, RIM_WATERFALLS } from './constants.js';
import { mulberry32, lerp } from '../utils/math.js';
import {
  GeometryCollector,
  createInvertedRockGeometry,
  createCrystalClusterMesh,
  composeMatrix,
} from '../utils/geometry.js';

export function createMainRock(scene, materials) {
  const group = new THREE.Group();
  group.name = 'mainRock';

  // 1. Giant Inverted-Cone Stratified Main Rock
  const wfAngles = RIM_WATERFALLS.map((w) => Math.atan2(w.x, w.z));
  const rockGeo = createInvertedRockGeometry({
    rTop: WORLD.ROCK_TOP_RADIUS,
    depth: WORLD.ROCK_DEPTH,
    radialSegs: 76,
    heightSegs: 38,
    seed: 78,
    waterfallAngles: wfAngles,
    carveFrontNiche: true,
  });
  const rockMesh = new THREE.Mesh(rockGeo, materials.cliffRock);
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  group.add(rockMesh);

  // Architectural & cliff features collector
  const col = new GeometryCollector();
  const rng = mulberry32(3301);

  // Estimate rock surface radius at elevation y (< 0)
  const rockRadiusAtY = (y) => {
    const tDown = Math.min(1, Math.max(0, -y / WORLD.ROCK_DEPTH));
    const profile = (1 - Math.pow(tDown, 1.32)) * 0.82 + (1 - tDown) * 0.18 + 0.015;
    return WORLD.ROCK_TOP_RADIUS * profile;
  };

  // 2. Guardian Statue Niche & Colossal Guardian Statue on Front Cliff (+Z axis, Y = -64..-26)
  {
    const ny = -63.5;
    const nz = 57.5;
    // Framed rock-cut niche arch & stepped plinth
    col.addBox('weatheredStone', 0, ny + 1.4, nz, 15.0, 2.8, 10.5);
    col.addBox('creamStone', 0, ny + 3.4, nz + 0.4, 11.5, 1.6, 8.8);

    // Side rock-cut pilasters & pointed arch hood framing the niche
    col.addBox('weatheredStone', -8.4, ny + 17.0, nz + 1.2, 3.2, 31.0, 4.8);
    col.addBox('weatheredStone', 8.4, ny + 17.0, nz + 1.2, 3.2, 31.0, 4.8);
    col.addBoxBetween(
      'weatheredStone',
      new THREE.Vector3(-8.4, ny + 32.0, nz + 1.4),
      new THREE.Vector3(0, ny + 38.5, nz + 1.6),
      3.0,
      2.8
    );
    col.addBoxBetween(
      'weatheredStone',
      new THREE.Vector3(8.4, ny + 32.0, nz + 1.4),
      new THREE.Vector3(0, ny + 38.5, nz + 1.6),
      3.0,
      2.8
    );

    // Colossal Guardian Statue (22m tall, weathered stone with mossy traces, both hands clasping long staff)
    const sy = ny + 4.2;
    // Lower fluted robes
    col.addCylinder('weatheredStone', 0, sy + 5.8, nz + 0.8, 2.4, 3.9, 11.6, 14);
    // Robe vertical folds
    for (let f = -3; f <= 3; f++) {
      col.addBox('creamStone', f * 0.72, sy + 5.5, nz + 3.1, 0.38, 10.8, 0.7);
    }
    // Upper armored torso & mantle
    col.addBox('weatheredStone', 0, sy + 13.8, nz + 0.9, 6.8, 5.4, 3.9);
    col.addSphere('weatheredStone', -3.6, sy + 15.6, nz + 1.0, 1.7, 1.4, 1.7, 10);
    col.addSphere('weatheredStone', 3.6, sy + 15.6, nz + 1.0, 1.7, 1.4, 1.7, 10);
    // Moss traces on shoulders & plinth (神像表面有风化和苔痕)
    col.addSphere('cypressGreen', -3.5, sy + 16.7, nz + 1.2, 1.35, 0.38, 1.25, 8);
    col.addSphere('cypressGreen', 3.4, sy + 16.7, nz + 1.1, 1.25, 0.36, 1.2, 8);
    col.addBox('cypressGreen', -3.8, ny + 2.85, nz + 3.2, 3.4, 0.28, 1.8);

    // Head, beard & ancient crown
    col.addCylinder('weatheredStone', 0, sy + 18.4, nz + 1.2, 1.45, 1.55, 2.9, 12);
    col.addCone('weatheredStone', 0, sy + 16.9, nz + 2.35, 1.05, 2.4, 8, Math.PI, 0, 0); // Beard
    col.addCylinder('creamStone', 0, sy + 20.2, nz + 1.2, 1.75, 1.5, 1.1, 10); // Crown

    // Both sculpted arms & hands clasping central Long Staff (双手拄着长杖)
    const staffZ = nz + 4.3;
    col.addBoxBetween(
      'weatheredStone',
      new THREE.Vector3(-3.5, sy + 15.2, nz + 1.2),
      new THREE.Vector3(-0.55, sy + 12.6, staffZ),
      1.35,
      1.35
    );
    col.addBoxBetween(
      'weatheredStone',
      new THREE.Vector3(3.5, sy + 15.2, nz + 1.2),
      new THREE.Vector3(0.55, sy + 11.2, staffZ),
      1.35,
      1.35
    );
    // Clasped hands on staff
    col.addBox('creamStone', 0, sy + 12.6, staffZ, 1.25, 0.95, 1.25);
    col.addBox('creamStone', 0, sy + 11.2, staffZ, 1.25, 0.95, 1.25);

    // The Long Staff (25m tall) + crystal finial
    col.addCylinder('weatheredStone', 0, sy + 12.2, staffZ, 0.36, 0.42, 24.4, 10);
    col.addCylinder('goldTrim', 0, sy + 24.6, staffZ, 0.68, 0.38, 1.1, 8);
    col.addSphere('crystalBlue', 0, sy + 25.8, staffZ, 0.85, 1.25, 0.85, 8);
  }

  // 3. Ancient Rock Archway with Remnant Colonnade Inside (古拱门：门洞深处有残存的柱廊)
  {
    const ang = -0.36; // Front-left cliff face, reachable from the cliff plank walk
    const ay = -37.0;
    const ar = rockRadiusAtY(ay) - 1.5;
    const ax = Math.sin(ang) * ar;
    const az = Math.cos(ang) * ar;
    const inX = -Math.sin(ang);
    const inZ = -Math.cos(ang);
    const rtX = Math.cos(ang);
    const rtZ = -Math.sin(ang);

    // Dark deep chamber cut into cliff
    col.addBox('darkOpening', ax + inX * 5.2, ay + 4.8, az + inZ * 5.2, 8.6, 10.2, 10.5, 0, ang, 0);
    // Weathered archway jambs & semicircular voussoirs
    col.addBox('weatheredStone', ax - rtX * 4.4, ay + 4.2, az - rtZ * 4.4, 1.9, 8.4, 3.2, 0, ang, 0);
    col.addBox('weatheredStone', ax + rtX * 4.4, ay + 4.2, az + rtZ * 4.4, 1.9, 8.4, 3.2, 0, ang, 0);
    for (let v = 0; v < 7; v++) {
      const va = Math.PI * ((v + 0.5) / 7);
      const vx = ax - rtX * Math.cos(va) * 4.4;
      const vz = az - rtZ * Math.cos(va) * 4.4;
      const vy = ay + 8.2 + Math.sin(va) * 3.8;
      col.addBox('creamStone', vx, vy, vz, 1.6, 1.5, 3.3, 0, ang, va - Math.PI * 0.5);
    }

    // Remnant interior colonnade visible inside the dark portal
    for (let row = 0; row < 3; row++) {
      const depthOff = 2.4 + row * 2.8;
      for (const side of [-1, 1]) {
        const cx = ax + inX * depthOff + rtX * side * 2.4;
        const cz = az + inZ * depthOff + rtZ * side * 2.4;
        const broken = row === 1 && side === 1;
        const ch = broken ? 3.4 : 6.8;
        col.addCylinder('creamStone', cx, ay + ch * 0.5, cz, 0.42, 0.48, ch, 10);
        if (!broken) {
          col.addBox('whiteStone', cx, ay + ch + 0.3, cz, 1.25, 0.6, 1.25, 0, ang, 0);
        }
      }
    }
    // Faint warm ancient brazier glow deep inside colonnade
    col.addSphere('warmWindow', ax + inX * 8.5, ay + 2.2, az + inZ * 8.5, 0.7);
  }

  // 4. Zigzag Carved Stone Steps & Cantilevered Wooden Plank Walk (之字形石阶与悬空木栈道)
  {
    // Switchback stone stairs from Y = -3 down to Y = -34 along front-left cliff (ang -0.82 -> -0.52 -> -0.74 -> -0.44)
    const stairRuns = [
      { a0: -0.82, y0: -3.5, a1: -0.56, y1: -14.0 },
      { a0: -0.56, y0: -14.0, a1: -0.76, y1: -24.5 },
      { a0: -0.76, y0: -24.5, a1: -0.50, y1: -35.5 },
    ];
    for (const run of stairRuns) {
      const steps = 14;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const a = lerp(run.a0, run.a1, t);
        const y = lerp(run.y0, run.y1, t);
        const rad = rockRadiusAtY(y) + 1.4;
        col.addBox(
          'weatheredStone',
          Math.sin(a) * rad,
          y,
          Math.cos(a) * rad,
          2.6,
          0.9,
          2.2,
          0,
          a,
          0
        );
      }
      // Stone switchback landing platform
      const lr = rockRadiusAtY(run.y1) + 1.8;
      col.addBox(
        'creamStone',
        Math.sin(run.a1) * lr,
        run.y1 - 0.3,
        Math.cos(run.a1) * lr,
        4.2,
        1.2,
        4.2,
        0,
        run.a1,
        0
      );
    }

    // Suspended wooden plank walkway (悬空木栈道) connecting landing at (-0.50, Y=-35.5) across to Ancient Archway (-0.36) and onward to (-0.18)
    const plankSegs = 16;
    for (let i = 0; i < plankSegs; i++) {
      const t0 = i / plankSegs;
      const t1 = (i + 1) / plankSegs;
      const a0 = lerp(-0.50, -0.17, t0);
      const a1 = lerp(-0.50, -0.17, t1);
      const y0 = -35.8 - Math.sin(t0 * Math.PI) * 1.4;
      const y1 = -35.8 - Math.sin(t1 * Math.PI) * 1.4;
      const r0 = rockRadiusAtY(y0) + 2.4;
      const r1 = rockRadiusAtY(y1) + 2.4;
      const p0 = new THREE.Vector3(Math.sin(a0) * r0, y0, Math.cos(a0) * r0);
      const p1 = new THREE.Vector3(Math.sin(a1) * r1, y1, Math.cos(a1) * r1);
      col.addBoxBetween('oldWood', p0, p1, 2.3, 0.32);

      // Outer wooden handrail & diagonal timber support bracket into cliff
      const am = (a0 + a1) * 0.5;
      const ym = (y0 + y1) * 0.5;
      const rm = (r0 + r1) * 0.5;
      const ox = Math.sin(am) * (rm + 1.0);
      const oz = Math.cos(am) * (rm + 1.0);
      col.addCylinder('oldWood', ox, ym + 0.65, oz, 0.08, 0.08, 1.25, 6);
      if (i % 2 === 0) {
        col.addBoxBetween(
          'oldWood',
          new THREE.Vector3(Math.sin(am) * (rm - 2.6), ym - 3.2, Math.cos(am) * (rm - 2.6)),
          new THREE.Vector3(ox, ym - 0.1, oz),
          0.26,
          0.26
        );
      }
      // Small cantilevered wooden viewing platform along plank walk
      if (i === 5 || i === 12) {
        const px = Math.sin(am) * (rm + 1.8);
        const pz = Math.cos(am) * (rm + 1.8);
        col.addBox('oldWood', px, ym, pz, 4.0, 0.36, 3.6, 0, am, 0);
        addCliffLantern(col, px + Math.sin(am) * 1.4, ym + 0.2, pz + Math.cos(am) * 1.4);
      }
    }
  }

  // 5. Two Massive Ancient Anchor Chains & Coiling Ancient Tree Roots (锚链与缠住锚链的古树根)
  const chainSpecs = [
    { ang: -0.62, yStart: -42, driftX: -12, driftZ: 9 },
    { ang: 0.58, yStart: -45, driftX: 14, driftZ: 8 },
  ];
  const torusGeo = new THREE.TorusGeometry(1.55, 0.44, 8, 14);
  for (let cIdx = 0; cIdx < chainSpecs.length; cIdx++) {
    const ch = chainSpecs[cIdx];
    const rStart = rockRadiusAtY(ch.yStart) - 0.8;
    const pStart = new THREE.Vector3(
      Math.sin(ch.ang) * rStart,
      ch.yStart,
      Math.cos(ch.ang) * rStart
    );
    const pEnd = new THREE.Vector3(
      pStart.x + ch.driftX,
      WORLD.CLOUD_SEA_Y - 18, // Plunges deep into the cloud sea!
      pStart.z + ch.driftZ
    );

    // Massive iron anchor ring embedded in rock
    col.add(
      'darkIron',
      torusGeo,
      composeMatrix(pStart.x, pStart.y, pStart.z, 0, ch.ang, 0, 1.45, 1.45, 1.45)
    );

    const curve = new THREE.CatmullRomCurve3([
      pStart,
      new THREE.Vector3(
        lerp(pStart.x, pEnd.x, 0.35),
        lerp(pStart.y, pEnd.y, 0.32),
        lerp(pStart.z, pEnd.z, 0.35)
      ),
      new THREE.Vector3(
        lerp(pStart.x, pEnd.x, 0.72),
        lerp(pStart.y, pEnd.y, 0.68),
        lerp(pStart.z, pEnd.z, 0.72)
      ),
      pEnd,
    ]);

    const linkCount = 46;
    for (let k = 0; k < linkCount; k++) {
      const u = k / (linkCount - 1);
      const pt = curve.getPoint(u);
      const tan = curve.getTangent(u);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
      const rotLink = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        (k % 2) * (Math.PI * 0.5)
      );
      q.multiply(rotLink);
      // Elongated heavy stadium link
      const m = new THREE.Matrix4().compose(
        pt,
        q,
        new THREE.Vector3(0.95, 1.42, 0.95)
      );
      col.add('darkIron', torusGeo, m);
    }

    // Gnarled ancient tree roots emerging from rock crevices and coiling around upper anchor chain!
    for (let r = 0; r < 3; r++) {
      const rootPts = [];
      const offAng = ch.ang + (r - 1) * 0.08;
      const yRoot0 = ch.yStart + 9 - r * 3.5;
      const rr0 = rockRadiusAtY(yRoot0) - 2.0;
      rootPts.push(new THREE.Vector3(Math.sin(offAng) * rr0, yRoot0, Math.cos(offAng) * rr0));
      for (let s = 1; s <= 7; s++) {
        const u = (s / 7) * 0.34;
        const cPt = curve.getPoint(u);
        const coilAngle = s * 1.45 + r * 2.1;
        const coilR = 1.9 + (1 - s / 7) * 0.8;
        rootPts.push(
          new THREE.Vector3(
            cPt.x + Math.cos(coilAngle) * coilR,
            cPt.y + 1.5 - s * 0.3,
            cPt.z + Math.sin(coilAngle) * coilR
          )
        );
      }
      const rootCurve = new THREE.CatmullRomCurve3(rootPts);
      const rootTube = new THREE.TubeGeometry(rootCurve, 20, 0.42 - r * 0.06, 6, false);
      col.add('oldWood', rootTube);
      rootTube.dispose();
    }
  }
  torusGeo.dispose();

  const builtFeatures = col.buildGroup(materials);
  group.add(builtFeatures);

  // 6. Glowing Pale-Blue Crystal Clusters (岛底尖端大晶簇 + 岩壁裂缝小晶簇)
  const crystalGroup = new THREE.Group();
  const mainCrystal = createCrystalClusterMesh(materials.crystalBlue, {
    count: 22,
    spread: 4.8,
    minLen: 6.5,
    maxLen: 20.5,
    pointDown: true,
    seed: 780,
  });
  mainCrystal.position.set(0, -WORLD.ROCK_DEPTH + 3.0, 0);
  crystalGroup.add(mainCrystal);

  const crystalLight = new THREE.PointLight(0x55c4ff, 3.2, 72, 1.6);
  crystalLight.position.set(0, -WORLD.ROCK_DEPTH - 10, 4);
  crystalGroup.add(crystalLight);

  // Fissure crystal clusters erupting from rock crevices
  const fissureSpots = [
    { ang: -0.25, y: -82, tilt: 0.9, scale: 0.48 },
    { ang: 0.38, y: -76, tilt: 0.85, scale: 0.52 },
    { ang: -1.15, y: -68, tilt: 0.95, scale: 0.45 },
    { ang: 1.45, y: -74, tilt: 0.9, scale: 0.5 },
    { ang: 2.65, y: -80, tilt: 0.88, scale: 0.46 },
    { ang: -2.3, y: -64, tilt: 0.92, scale: 0.42 },
  ];
  fissureSpots.forEach((sp, idx) => {
    const cr = createCrystalClusterMesh(materials.crystalBlue, {
      count: 9,
      spread: 2.2,
      minLen: 4,
      maxLen: 10.5,
      pointDown: false,
      seed: 810 + idx * 17,
    });
    const r = rockRadiusAtY(sp.y) - 0.8;
    cr.position.set(Math.sin(sp.ang) * r, sp.y, Math.cos(sp.ang) * r);
    cr.rotation.set(Math.cos(sp.ang) * sp.tilt, 0, -Math.sin(sp.ang) * sp.tilt);
    cr.scale.setScalar(sp.scale);
    crystalGroup.add(cr);
  });
  group.add(crystalGroup);

  // 7. Hanging Vines along Upper Rock Rim (上部岩面垂下的藤蔓, animated gently in dynamics)
  const vineCount = 68;
  const vineGeo = new THREE.CylinderGeometry(0.12, 0.32, 1, 5, 1);
  vineGeo.translate(0, -0.5, 0);
  const hangingVines = new THREE.InstancedMesh(vineGeo, materials.vineLeaf, vineCount);
  const vineData = [];
  for (let i = 0; i < vineCount; i++) {
    const ang = (i / vineCount) * Math.PI * 2 + (rng() - 0.5) * 0.06;
    const y = -1.5 - rng() * 14.0;
    const r = rockRadiusAtY(y) + 0.35;
    const len = 5.5 + rng() * 11.0;
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    const phase = rng() * Math.PI * 2;
    vineData.push({ x, y, z, ang, len, phase });
    hangingVines.setMatrixAt(i, composeMatrix(x, y, z, 0, ang, 0, 1, len, 1));
  }
  hangingVines.instanceMatrix.needsUpdate = true;
  group.add(hangingVines);

  // 8. Floating Debris Rocks orbiting Main Island Rock (漂浮碎石：缓慢转动、上下浮动)
  const debrisCount = 52;
  const debrisGeo = new THREE.DodecahedronGeometry(1, 0);
  // Add neutral rock vertex color so cliffRock material shades cleanly
  const dPos = debrisGeo.attributes.position;
  const dCols = new Float32Array(dPos.count * 3);
  for (let i = 0; i < dPos.count; i++) {
    dCols[i * 3] = 0.46;
    dCols[i * 3 + 1] = 0.42;
    dCols[i * 3 + 2] = 0.39;
  }
  debrisGeo.setAttribute('color', new THREE.BufferAttribute(dCols, 3));
  const floatingDebris = new THREE.InstancedMesh(debrisGeo, materials.cliffRock, debrisCount);
  floatingDebris.castShadow = true;
  floatingDebris.receiveShadow = true;
  const debrisData = [];
  for (let i = 0; i < debrisCount; i++) {
    const y = lerp(-12, -106, rng());
    const rCliff = rockRadiusAtY(y);
    const dist = rCliff + lerp(11, 46, rng());
    const ang = rng() * Math.PI * 2;
    const sx = lerp(1.1, 3.8, rng());
    const sy = sx * lerp(0.65, 1.45, rng());
    const sz = sx * lerp(0.7, 1.3, rng());
    const phase = rng() * Math.PI * 2;
    const rotSpeed = (rng() - 0.5) * 0.45;
    debrisData.push({ dist, y, ang, sx, sy, sz, phase, rotSpeed });
    floatingDebris.setMatrixAt(
      i,
      composeMatrix(Math.sin(ang) * dist, y, Math.cos(ang) * dist, phase, phase * 0.7, 0, sx, sy, sz)
    );
  }
  floatingDebris.instanceMatrix.needsUpdate = true;
  group.add(floatingDebris);

  scene.add(group);
  return {
    group,
    crystalGroup,
    crystalLight,
    hangingVines,
    vineData,
    floatingDebris,
    debrisData,
  };
}

function addCliffLantern(col, x, y, z) {
  col.addCylinder('oldWood', x, y + 1.1, z, 0.08, 0.1, 2.2, 6);
  col.addBox('warmWindow', x, y + 2.3, z, 0.32, 0.42, 0.32);
}
