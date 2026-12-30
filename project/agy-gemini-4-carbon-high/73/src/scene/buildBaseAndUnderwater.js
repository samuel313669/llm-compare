import * as THREE from '../vendor/three.module.min.js';
import {
  createRng,
  getSeabedY,
  lerp,
  safeMergeGeometries,
} from '../utils/math.js';
import { createToonMaterial, globalUniforms } from '../materials/toonMaterials.js';
import {
  createWetConcreteTexture,
  createSeawallTexture,
  createHazardCurbTexture,
} from '../textures/proceduralTextures.js';
import {
  createHarborWaterMaterial,
  createWaterCrossSectionMaterial,
  createPuddleMaterial,
} from '../shaders/waterShader.js';

/**
 * Builds an authentic 4-legged concrete Tetrapod (テトラポッド) BufferGeometry.
 */
function createTetrapodGeometry(scale = 0.85) {
  const parts = [];
  const hub = new THREE.SphereGeometry(0.32 * scale, 10, 8);
  parts.push(hub);

  // Tetrahedral unit directions
  const dirs = [
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0.9428, -0.3333, 0),
    new THREE.Vector3(-0.4714, -0.3333, 0.8165),
    new THREE.Vector3(-0.4714, -0.3333, -0.8165),
  ];
  const up = new THREE.Vector3(0, 1, 0);
  for (const dir of dirs) {
    const leg = new THREE.CylinderGeometry(0.17 * scale, 0.27 * scale, 0.78 * scale, 9);
    leg.translate(0, 0.36 * scale, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    leg.applyQuaternion(q);
    parts.push(leg);
  }
  const merged = safeMergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Builds the 36x36 square diorama base, L-shaped concrete quay, slipway, steps, boarding platform,
 * layered tidal seawall, underwater gravel seabed, sunken tires, anchor chain, swaying kelp/seagrass,
 * barnacles/oysters, rusted iron ladders, tetrapods with foam, northwest green hillside + kawara houses,
 * short breakwater, misty distant outer breakwater, harbor water surface, and translucent cutaway walls.
 */
export function buildBaseAndUnderwater(scene) {
  const root = new THREE.Group();
  root.name = 'BaseAndUnderwater';
  const rng = createRng(7301);

  const concreteTex = createWetConcreteTexture(5, 5);
  const seawallTex = createSeawallTexture(4, 1);
  const hazardTex = createHazardCurbTexture(10, 1);

  const matConcreteDeck = createToonMaterial({
    color: 0xe3ecec,
    map: concreteTex,
    wetness: 0.78,
    warmRim: 0.20,
  });
  const matSeawall = createToonMaterial({
    color: 0xd6e1e2,
    map: seawallTex,
    wetness: 0.35,
    warmRim: 0.14,
  });
  const matCrossConcrete = createToonMaterial({
    color: 0x9eb0b4,
    wetness: 0.0,
    warmRim: 0.08,
  });
  const matPlinth = createToonMaterial({
    color: 0x263c47,
    wetness: 0.0,
    warmRim: 0.10,
  });
  const matBrassTrim = createToonMaterial({
    color: 0xd6b574,
    wetness: 0.2,
    warmRim: 0.4,
  });
  const matHazard = createToonMaterial({
    color: 0xffffff,
    map: hazardTex,
    wetness: 0.55,
    warmRim: 0.18,
  });
  const matRustIron = createToonMaterial({
    color: 0x6e4736,
    wetness: 0.3,
    warmRim: 0.14,
  });

  // -------------------------------------------------------------------------
  // 1. Square Collector Plinth Base (36 x 36, y in [-4.55, -4.2])
  // -------------------------------------------------------------------------
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(36.28, 0.36, 36.28), matPlinth);
  plinth.position.set(0, -4.38, 0);
  plinth.receiveShadow = true;
  root.add(plinth);

  const trim = new THREE.Mesh(new THREE.BoxGeometry(36.12, 0.06, 36.12), matBrassTrim);
  trim.position.set(0, -4.18, 0);
  root.add(trim);

  // -------------------------------------------------------------------------
  // 2. L-Shaped Concrete Quay, Slipway, Steps, Platform & Breakwaters
  // -------------------------------------------------------------------------
  const addQuayBlock = (x0, x1, z0, z1, yBottom, yTop, matSide = matSeawall, matTop = matConcreteDeck) => {
    const w = x1 - x0;
    const d = z1 - z0;
    const h = yTop - yBottom;
    // Materials order for BoxGeometry: +x, -x, +y, -y, +z, -z
    const mats = [
      x1 >= 17.99 ? matCrossConcrete : matSide,
      x0 <= -17.99 ? matCrossConcrete : matSide,
      matTop,
      matCrossConcrete,
      z1 >= 17.99 ? matCrossConcrete : matSide,
      z0 <= -17.99 ? matCrossConcrete : matSide,
    ];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
    mesh.position.set((x0 + x1) * 0.5, (yBottom + yTop) * 0.5, (z0 + z1) * 0.5);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  };

  // West Quay Arm split around the concrete slipway (z in [9.6, 14.2])
  addQuayBlock(-18.0, -5.2, -18.0, 9.6, -4.2, 1.35);
  addQuayBlock(-18.0, -10.6, 9.6, 14.2, -4.2, 1.35);
  addQuayBlock(-18.0, -5.2, 14.2, 18.0, -4.2, 1.35);

  // South Foreground Wide Promenade Quay Arm
  addQuayBlock(-5.2, 11.6, 7.2, 18.0, -4.2, 1.35);

  // Concrete Slipway Ramp (斜坡式滑道 スロープ: slopes from x=-10.6, y=1.35 down to x=-2.4, y=-1.1)
  {
    const rampLen = Math.hypot(8.2, 2.45);
    const rampAngle = -Math.atan2(2.45, 8.2);
    const ramp = new THREE.Mesh(new THREE.BoxGeometry(rampLen, 0.9, 4.56), matConcreteDeck);
    ramp.position.set(-6.5, 0.12 - 0.42, 11.9);
    ramp.rotation.z = rampAngle;
    ramp.receiveShadow = true;
    root.add(ramp);

    // Slipway algal green tidal wash patch near waterline
    const algaeMat = createToonMaterial({
      color: 0x5c8572,
      transparent: true,
      opacity: 0.58,
      wetness: 0.85,
    });
    const algaeOverlay = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 4.4), algaeMat);
    algaeOverlay.rotation.x = -Math.PI / 2;
    algaeOverlay.rotation.y = 0;
    const gWrap = new THREE.Group();
    gWrap.position.set(-6.1, 0.04, 11.9);
    gWrap.rotation.z = rampAngle;
    gWrap.add(algaeOverlay);
    root.add(gWrap);
  }

  // Low Concrete Steps (几级矮混凝土台阶) + Slightly Lower Boarding Platform (略低的上下船平台)
  for (let i = 0; i < 4; i++) {
    const stepTop = 1.15 - i * 0.20;
    const z0 = 6.8 - i * 0.36;
    const z1 = 7.2 - i * 0.36;
    addQuayBlock(2.8, 5.2, z0, z1, -2.5, stepTop);
  }
  // Lower Boarding Platform beside steps (x in [5.2, 8.6], z in [5.5, 7.2], top y = 0.55)
  addQuayBlock(5.2, 8.6, 5.5, 7.2, -2.6, 0.55);

  // Short Breakwater at the far end of the quay (短防波堤) + Circular Lighthouse Plinth
  addQuayBlock(-5.2, 4.8, -10.6, -8.8, -3.1, 1.15);
  const lhBase = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.48, 4.45, 18), matSeawall);
  lhBase.position.set(4.8, -1.02, -9.7);
  lhBase.castShadow = true;
  lhBase.receiveShadow = true;
  root.add(lhBase);
  const lhCap = new THREE.Mesh(new THREE.CylinderGeometry(1.34, 1.34, 0.12, 18), matConcreteDeck);
  lhCap.position.set(4.8, 1.24, -9.7);
  lhCap.receiveShadow = true;
  root.add(lhCap);

  // Distant Longer Breakwater in the misty outer sea (远处海面更长的防波堤，仍位于36x36底座内)
  const matDistantBw = createToonMaterial({
    color: 0xb7cdd1,
    wetness: 0.25,
    warmRim: 0.08,
  });
  const outerBw = new THREE.Mesh(new THREE.BoxGeometry(14.2, 3.6, 0.85), matDistantBw);
  outerBw.position.set(9.8, -1.08, -16.0);
  outerBw.castShadow = true;
  outerBw.receiveShadow = true;
  root.add(outerBw);
  // Tiny distant harbor head marker beacon on outer breakwater
  const outerMarker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.20, 0.95, 10),
    createToonMaterial({ color: 0x6ea89e })
  );
  outerMarker.position.set(3.0, 1.15, -16.0);
  root.add(outerMarker);

  // -------------------------------------------------------------------------
  // 3. Diagonal Yellow-Black Hazard Wheel-Stop Curbs (斜纹黄黑警示条护轮坎)
  // -------------------------------------------------------------------------
  const addHazardCurb = (x, z, len, rotY = 0) => {
    const curb = new THREE.Mesh(new THREE.BoxGeometry(len, 0.20, 0.24), matHazard);
    curb.position.set(x, 1.45, z);
    curb.rotation.y = rotY;
    curb.castShadow = true;
    curb.receiveShadow = true;
    root.add(curb);
  };
  addHazardCurb(-5.36, 1.2, 15.8, Math.PI / 2); // Along West Quay inner berth edge
  addHazardCurb(-1.2, 7.36, 7.6, 0); // South Quay left of steps
  addHazardCurb(10.0, 7.36, 2.7, 0); // South Quay right of boarding platform
  addHazardCurb(-5.36, 16.0, 3.2, Math.PI / 2); // Near slipway south edge

  // -------------------------------------------------------------------------
  // 4. Shallow Rain Puddles on Quay Deck (码头低洼处小水洼，倒映船只、灯柱和海鸥)
  // -------------------------------------------------------------------------
  const puddleMat = createPuddleMaterial();
  const puddleSpecs = [
    { x: 0.8, z: 9.6, sx: 3.4, sz: 2.3, rot: 0.2 }, // Right beside instrument cases & umbrella
    { x: 6.8, z: 11.2, sx: 3.8, sz: 2.5, rot: -0.35 },
    { x: -7.2, z: 3.2, sx: 2.8, sz: 3.5, rot: 0.15 }, // Outside warehouse roller door
    { x: -7.6, z: -5.4, sx: 2.4, sz: 2.9, rot: -0.18 }, // Outside waiting room glass
  ];
  for (const ps of puddleSpecs) {
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(ps.sx, ps.sz), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.rotation.z = ps.rot;
    puddle.position.set(ps.x, 1.358, ps.z);
    puddle.renderOrder = 2;
    root.add(puddle);
  }

  // -------------------------------------------------------------------------
  // 5. Seawall Mooring Rings, Rusted Iron Ladders, Barnacles & Oyster Shells
  // -------------------------------------------------------------------------
  // Mooring rings (系船环)
  const ringParts = [];
  const ringLocations = [
    { x: -5.18, y: 0.72, z: 5.2, ry: Math.PI / 2 },
    { x: -5.18, y: 0.72, z: 1.4, ry: Math.PI / 2 },
    { x: -5.18, y: 0.72, z: -2.4, ry: Math.PI / 2 },
    { x: -5.18, y: 0.72, z: -6.2, ry: Math.PI / 2 },
    { x: -1.6, y: 0.72, z: 7.18, ry: 0 },
    { x: 9.6, y: 0.72, z: 7.18, ry: 0 },
  ];
  for (const rl of ringLocations) {
    const plate = new THREE.BoxGeometry(0.22, 0.22, 0.05);
    const torus = new THREE.TorusGeometry(0.11, 0.026, 7, 14);
    torus.translate(0, -0.06, 0.05);
    for (const g of [plate, torus]) {
      g.rotateY(rl.ry);
      g.translate(rl.x, rl.y, rl.z);
      ringParts.push(g);
    }
  }

  // Rusted iron ladders extending down seawall into water (锈蚀铁梯沿岸壁向下延伸)
  const ladderSpecs = [
    { x: -5.12, z: 2.8, ry: Math.PI / 2, topY: 1.38, botY: -1.85 },
    { x: -5.12, z: -4.9, ry: Math.PI / 2, topY: 1.38, botY: -2.05 },
    { x: 1.6, z: 7.12, ry: 0, topY: 1.38, botY: -1.75 },
  ];
  for (const ls of ladderSpecs) {
    const h = ls.topY - ls.botY;
    const midY = (ls.topY + ls.botY) * 0.5;
    for (const side of [-0.20, 0.20]) {
      const rail = new THREE.CylinderGeometry(0.024, 0.024, h, 7);
      rail.translate(side, midY, 0.04);
      rail.rotateY(ls.ry);
      rail.translate(ls.x, 0, ls.z);
      ringParts.push(rail);

      // Curved top hand-grip arch
      const arch = new THREE.TorusGeometry(0.10, 0.022, 6, 10, Math.PI);
      arch.rotateY(Math.PI / 2);
      arch.translate(side, ls.topY, -0.04);
      arch.rotateY(ls.ry);
      arch.translate(ls.x, 0, ls.z);
      ringParts.push(arch);
    }
    for (let y = ls.botY + 0.25; y < ls.topY - 0.1; y += 0.30) {
      const rung = new THREE.CylinderGeometry(0.018, 0.018, 0.40, 6);
      rung.rotateZ(Math.PI / 2);
      rung.translate(0, y, 0.04);
      rung.rotateY(ls.ry);
      rung.translate(ls.x, 0, ls.z);
      ringParts.push(rung);
    }
  }
  const mergedIronGeom = safeMergeGeometries(ringParts);
  ringParts.forEach((g) => g.dispose());
  const ironMesh = new THREE.Mesh(mergedIronGeom, matRustIron);
  ironMesh.castShadow = true;
  root.add(ironMesh);

  // Barnacles & Oyster Shells attached along lower seawalls (岸壁底部附着藤壶、牡蛎壳)
  {
    const shellGeom = new THREE.ConeGeometry(0.065, 0.075, 6);
    shellGeom.rotateX(Math.PI / 2);
    const shellMat = createToonMaterial({ color: 0xd9dfd7, warmRim: 0.1 });
    const count = 240;
    const shells = new THREE.InstancedMesh(shellGeom, shellMat, count);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const wallChoice = rng();
      let x = 0;
      let z = 0;
      let ry = 0;
      if (wallChoice < 0.48) {
        // West inner seawall
        x = -5.19;
        z = lerp(-8.5, 9.2, rng());
        ry = Math.PI / 2;
      } else if (wallChoice < 0.82) {
        // South inner seawall & right cutaway corner seawall
        if (rng() < 0.72) {
          x = lerp(-5.0, 11.4, rng());
          z = 7.19;
          ry = Math.PI;
        } else {
          x = 11.61;
          z = lerp(7.3, 17.8, rng());
          ry = Math.PI / 2;
        }
      } else {
        // Short breakwater seawall
        x = lerp(-4.8, 4.5, rng());
        z = rng() < 0.5 ? -8.79 : -10.61;
        ry = z > -9.5 ? 0 : Math.PI;
      }
      const y = lerp(-1.35, 0.18, Math.pow(rng(), 0.85));
      dummy.position.set(x, y, z);
      dummy.rotation.set((rng() - 0.5) * 0.4, ry + (rng() - 0.5) * 0.3, rng() * Math.PI * 2);
      const isOyster = rng() > 0.55;
      dummy.scale.set(
        isOyster ? 1.3 + rng() * 0.8 : 0.7 + rng() * 0.6,
        isOyster ? 0.8 + rng() * 0.5 : 0.7 + rng() * 0.6,
        0.6 + rng() * 0.7
      );
      dummy.updateMatrix();
      shells.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.16 + rng() * 0.12, 0.10 + rng() * 0.12, isOyster ? 0.82 : 0.68);
      shells.setColorAt(i, col);
    }
    shells.instanceMatrix.needsUpdate = true;
    if (shells.instanceColor) shells.instanceColor.needsUpdate = true;
    root.add(shells);
  }

  // -------------------------------------------------------------------------
  // 6. Sculpted Gravel Seabed, Sub-base Cross-Section, Sunken Tires, Anchor Chain & Kelp
  // -------------------------------------------------------------------------
  {
    const segX = 56;
    const segZ = 56;
    const bedGeom = new THREE.PlaneGeometry(36.0, 36.0, segX, segZ);
    bedGeom.rotateX(-Math.PI / 2);
    const pos = bedGeom.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const vy = getSeabedY(vx, vz);
      pos.setY(i, vy);
      const shade = 0.44 + ((vy + 3.9) / 2.5) * 0.22 + (rng() - 0.5) * 0.05;
      c.setRGB(shade * 0.78, shade * 0.96, shade * 0.94);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    bedGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    bedGeom.computeVertexNormals();
    const bedMat = createToonMaterial({
      color: 0xffffff,
      warmRim: 0.06,
    });
    bedMat.vertexColors = true;
    const seabedMesh = new THREE.Mesh(bedGeom, bedMat);
    seabedMesh.receiveShadow = true;
    root.add(seabedMesh);

    // Solid sub-seabed earth strata skirt along East, North, and South-East diorama outer rims
    // (from y = -4.2 up to getSeabedY so the cutaway cross-section has solid seabed crust underneath)
    const buildSeabedSkirt = (pA, pB, steps) => {
      const geom = new THREE.BufferGeometry();
      const verts = [];
      const uvs = [];
      for (let i = 0; i < steps; i++) {
        const t0 = i / steps;
        const t1 = (i + 1) / steps;
        const x0 = lerp(pA.x, pB.x, t0);
        const z0 = lerp(pA.z, pB.z, t0);
        const x1 = lerp(pA.x, pB.x, t1);
        const z1 = lerp(pA.z, pB.z, t1);
        const y0 = getSeabedY(x0, z0);
        const y1 = getSeabedY(x1, z1);
        const yb = -4.2;

        // Two triangles facing outward
        verts.push(x0, yb, z0, x1, yb, z1, x1, y1, z1);
        verts.push(x0, yb, z0, x1, y1, z1, x0, y0, z0);
        uvs.push(t0, 0, t1, 0, t1, 1, t0, 0, t1, 1, t0, 1);
      }
      geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geom.computeVertexNormals();
      const mat = createToonMaterial({
        color: 0x5c7375,
        side: THREE.DoubleSide,
        warmRim: 0.05,
      });
      root.add(new THREE.Mesh(geom, mat));
    };
    buildSeabedSkirt({ x: 18, z: 18 }, { x: 18, z: -18 }, 36);
    buildSeabedSkirt({ x: 18, z: -18 }, { x: -5.2, z: -18 }, 24);
    buildSeabedSkirt({ x: 11.6, z: 18 }, { x: 18, z: 18 }, 10);
  }

  // Underwater Gravel & Pebbles (碎石海床)
  {
    const pebbleGeom = new THREE.DodecahedronGeometry(0.16, 0);
    const pebbleMat = createToonMaterial({ color: 0x8ea7a6, warmRim: 0.06 });
    const count = 260;
    const pebbles = new THREE.InstancedMesh(pebbleGeom, pebbleMat, count);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let idx = 0;
    while (idx < count) {
      const px = lerp(-4.8, 17.5, rng());
      const pz = lerp(-17.4, 17.4, rng());
      if (px < 11.8 && pz > 7.0) continue; // Under south quay
      const py = getSeabedY(px, pz);
      dummy.position.set(px, py + 0.03, pz);
      dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      dummy.scale.set(0.7 + rng() * 1.6, 0.4 + rng() * 0.7, 0.7 + rng() * 1.5);
      dummy.updateMatrix();
      pebbles.setMatrixAt(idx, dummy.matrix);
      col.setHSL(0.49 + (rng() - 0.5) * 0.08, 0.16, 0.44 + rng() * 0.22);
      pebbles.setColorAt(idx, col);
      idx++;
    }
    pebbles.instanceMatrix.needsUpdate = true;
    if (pebbles.instanceColor) pebbles.instanceColor.needsUpdate = true;
    root.add(pebbles);
  }

  // Sunken Old Tires & Rusted Anchor Chain on Seabed (沉底的旧轮胎与锚链，透过水体剖面清晰可见)
  {
    const matSunkenTire = createToonMaterial({ color: 0x2f3c40, warmRim: 0.06 });
    const tireGeom = new THREE.TorusGeometry(0.46, 0.17, 10, 18);
    const sunkenTires = [
      { x: 14.4, z: 4.8, rx: 1.32, ry: 0.4, rz: 0.25 },
      { x: 14.9, z: 4.2, rx: 0.95, ry: -0.6, rz: 0.4 },
      { x: 10.6, z: -3.2, rx: 1.48, ry: 0.2, rz: -0.15 },
      { x: 2.2, z: 2.4, rx: 1.38, ry: 1.1, rz: 0.2 },
      { x: 15.2, z: 12.6, rx: 1.25, ry: 0.8, rz: -0.3 },
    ];
    for (const st of sunkenTires) {
      const m = new THREE.Mesh(tireGeom, matSunkenTire);
      m.position.set(st.x, getSeabedY(st.x, st.z) + 0.10, st.z);
      m.rotation.set(st.rx, st.ry, st.rz);
      root.add(m);
    }

    // Heavy rusted anchor chain snaking across the gravel seabed near cutaway wall
    const chainParts = [];
    const chainNodes = 26;
    for (let i = 0; i < chainNodes; i++) {
      const t = i / (chainNodes - 1);
      const cx = lerp(6.8, 15.8, t) + Math.sin(t * Math.PI * 2.2) * 0.75;
      const cz = lerp(-3.6, 3.2, t) + Math.cos(t * Math.PI * 1.7) * 0.55;
      const cy = getSeabedY(cx, cz) + 0.08;
      const link = new THREE.TorusGeometry(0.16, 0.045, 7, 12);
      link.scale(1.35, 0.85, 1.0);
      link.rotateX(i % 2 === 0 ? Math.PI / 2 : 0.35);
      link.rotateY(0.62 + Math.cos(t * 5) * 0.3);
      link.translate(cx, cy, cz);
      chainParts.push(link);
    }
    // Sunken anchor at the end of the chain (x ~ 15.8, z ~ 3.2)
    const ay = getSeabedY(15.8, 3.2) + 0.14;
    const shank = new THREE.CylinderGeometry(0.055, 0.065, 1.25, 8);
    shank.rotateZ(Math.PI / 2.2);
    shank.translate(16.0, ay + 0.08, 3.35);
    const fluke = new THREE.TorusGeometry(0.42, 0.06, 7, 12, Math.PI * 0.85);
    fluke.rotateX(1.2);
    fluke.rotateZ(-0.6);
    fluke.translate(16.3, ay + 0.05, 3.45);
    chainParts.push(shank, fluke);

    const mergedChain = safeMergeGeometries(chainParts);
    chainParts.forEach((g) => g.dispose());
    root.add(new THREE.Mesh(mergedChain, matRustIron));
  }

  // Swaying Underwater Seagrass & Seawall Algae (海床上分布几丛海草 + 岸壁海藻随水轻轻摆动)
  const kelpClusters = [];
  {
    const matKelp = createToonMaterial({
      color: 0x3b8572,
      side: THREE.DoubleSide,
      warmRim: 0.10,
    });
    const bladeParts = [];
    for (let b = 0; b < 5; b++) {
      const h = 0.65 + (b % 3) * 0.28;
      const blade = new THREE.PlaneGeometry(0.13, h, 1, 4);
      blade.translate(0, h * 0.5, 0);
      const pos = blade.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const py = pos.getY(k);
        pos.setZ(k, Math.sin(py * 4.0 + b) * 0.06);
      }
      blade.computeVertexNormals();
      blade.rotateY((b / 5) * Math.PI * 2);
      blade.rotateZ((b - 2) * 0.10);
      bladeParts.push(blade);
    }
    const tuftGeom = safeMergeGeometries(bladeParts);
    bladeParts.forEach((g) => g.dispose());

    // Seabed seagrass clusters
    const seabedSpots = [
      [14.2, -1.8], [15.6, 1.4], [13.2, 6.2], [15.4, 9.8], [16.2, 14.4],
      [9.4, -5.8], [11.8, -11.2], [15.8, -7.6], [6.4, 1.8], [3.4, -2.5],
      [0.8, 3.6], [-2.8, -5.2], [8.2, 4.4], [12.5, -1.2], [16.4, -13.2],
    ];
    seabedSpots.forEach(([kx, kz], idx) => {
      const mesh = new THREE.Mesh(tuftGeom, matKelp);
      mesh.position.set(kx, getSeabedY(kx, kz) - 0.02, kz);
      const s = 0.85 + (idx % 4) * 0.25;
      mesh.scale.set(s, s * 1.15, s);
      root.add(mesh);
      kelpClusters.push({ mesh, phase: idx * 0.9, baseRotZ: 0, amp: 0.13 });
    });

    // Lower seawall swaying algae tufts
    for (let i = 0; i < 14; i++) {
      const onWest = i < 8;
      const kx = onWest ? -5.12 : lerp(-4.2, 10.8, (i - 8) / 6);
      const kz = onWest ? lerp(-7.8, 6.2, i / 8) : 7.12;
      const mesh = new THREE.Mesh(tuftGeom, matKelp);
      mesh.position.set(kx, -0.95 - (i % 3) * 0.25, kz);
      mesh.rotation.z = onWest ? -0.45 : 0;
      mesh.rotation.x = onWest ? 0 : 0.45;
      mesh.scale.setScalar(0.72);
      root.add(mesh);
      kelpClusters.push({
        mesh,
        phase: i * 1.3 + 2.0,
        baseRotZ: mesh.rotation.z,
        amp: 0.16,
      });
    }
  }

  // -------------------------------------------------------------------------
  // 7. Tetrapods (消波块 テトラポッド) & Animated Cel-Shaded White Sea Foam (浪花轻轻翻涌)
  // -------------------------------------------------------------------------
  const tetrapodFoamMeshes = [];
  {
    const tetraGeom = createTetrapodGeometry(0.95);
    const matTetra = createToonMaterial({
      color: 0xd9e1e2,
      wetness: 0.48,
      warmRim: 0.18,
    });
    const tetraPlacements = [
      // Cluster A: Around short breakwater & lighthouse tip
      { x: 5.9, y: -0.25, z: -10.7, rx: 0.2, ry: 0.5, rz: 0.1, s: 1.05 },
      { x: 6.7, y: -0.42, z: -9.8, rx: -0.3, ry: 1.4, rz: 0.2, s: 1.0 },
      { x: 6.2, y: -0.32, z: -8.7, rx: 0.4, ry: 2.3, rz: -0.1, s: 0.96 },
      { x: 5.2, y: -0.20, z: -11.2, rx: -0.1, ry: 0.9, rz: 0.3, s: 1.02 },
      { x: 4.1, y: -0.30, z: -11.1, rx: 0.25, ry: 1.9, rz: -0.2, s: 0.94 },
      { x: 6.5, y: 0.22, z: -10.2, rx: 0.5, ry: 0.2, rz: 0.4, s: 0.92 },
      // Cluster B: Front-right quay / water corner (底座边角)
      { x: 12.3, y: -0.24, z: 7.5, rx: 0.2, ry: 0.7, rz: -0.15, s: 1.08 },
      { x: 12.4, y: -0.32, z: 8.8, rx: -0.25, ry: 1.8, rz: 0.25, s: 1.02 },
      { x: 13.3, y: -0.48, z: 8.1, rx: 0.35, ry: 2.5, rz: 0.1, s: 0.98 },
      { x: 12.2, y: -0.28, z: 10.1, rx: -0.15, ry: 0.3, rz: -0.3, s: 1.0 },
      { x: 12.5, y: 0.28, z: 8.2, rx: 0.45, ry: 1.2, rz: 0.35, s: 0.92 },
    ];

    const foamGeom = new THREE.RingGeometry(0.42, 0.76, 18);
    foamGeom.rotateX(-Math.PI / 2);
    const matFoamBase = new THREE.MeshBasicMaterial({
      color: 0xf5fcfc,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    tetraPlacements.forEach((tp, idx) => {
      const m = new THREE.Mesh(tetraGeom, matTetra);
      m.position.set(tp.x, tp.y, tp.z);
      m.rotation.set(tp.rx, tp.ry, tp.rz);
      m.scale.setScalar(tp.s);
      m.castShadow = true;
      m.receiveShadow = true;
      root.add(m);

      // Cel-shaded white foam collar surging around waterline pods
      if (tp.y < 0.05) {
        const matF = matFoamBase.clone();
        const fm = new THREE.Mesh(foamGeom, matF);
        fm.position.set(tp.x, 0.04, tp.z);
        fm.renderOrder = 3;
        root.add(fm);
        tetrapodFoamMeshes.push({ mesh: fm, material: matF, phase: idx * 1.15, x: tp.x, z: tp.z });
      }
    });
  }

  // -------------------------------------------------------------------------
  // 8. Far Northwest Green Hillside & Kawara Tile-Roofed Coastal Houses (山坡绿树与瓦顶民家)
  // -------------------------------------------------------------------------
  const hillsideTrees = [];
  {
    const hillGroup = new THREE.Group();
    hillGroup.name = 'NorthwestHillside';

    const matGrass = createToonMaterial({ color: 0x6ea87a, wetness: 0.25, warmRim: 0.22 });
    const matStoneWall = createToonMaterial({ color: 0x9aaab0, wetness: 0.3 });

    // Layered terraced green hill mounds (strictly inside x in [-18, -5.4], z in [-18, -10.5])
    const terraces = [
      { x: -11.7, y: 2.05, z: -14.3, w: 12.4, h: 1.4, d: 7.2 },
      { x: -12.6, y: 3.35, z: -15.0, w: 10.6, h: 1.5, d: 5.8 },
      { x: -13.8, y: 4.75, z: -15.7, w: 8.2, h: 1.6, d: 4.4 },
    ];
    for (const tr of terraces) {
      const stone = new THREE.Mesh(new THREE.BoxGeometry(tr.w, tr.h * 0.65, tr.d), matStoneWall);
      stone.position.set(tr.x, tr.y - tr.h * 0.18, tr.z);
      stone.castShadow = true;
      stone.receiveShadow = true;
      hillGroup.add(stone);

      const turf = new THREE.Mesh(new THREE.BoxGeometry(tr.w + 0.16, tr.h * 0.42, tr.d + 0.16), matGrass);
      turf.position.set(tr.x, tr.y + tr.h * 0.32, tr.z);
      turf.castShadow = true;
      turf.receiveShadow = true;
      hillGroup.add(turf);
    }

    // 3 Miniature Japanese Kawara Tile-Roofed Coastal Houses (几户瓦顶民家)
    const matWallCream = createToonMaterial({ color: 0xf1efe4, warmRim: 0.2 });
    const matWoodTrim = createToonMaterial({ color: 0x7c5a43, warmRim: 0.14 });
    const matKawaraRoof = createToonMaterial({ color: 0x45606e, wetness: 0.6, warmRim: 0.22 });
    const matWarmWindow = createToonMaterial({
      color: 0xfff0c2,
      emissive: 0xffd782,
      emissiveIntensity: 0.38,
    });

    const addKawaraHouse = (hx, hy, hz, w, h, d, ry = 0) => {
      const hg = new THREE.Group();
      hg.position.set(hx, hy, hz);
      hg.rotation.y = ry;

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), matWallCream);
      body.position.y = h * 0.5;
      body.castShadow = true;
      body.receiveShadow = true;
      hg.add(body);

      // Pitched kawara gabled roof
      const roofSlopeW = w * 0.64;
      const pitch = 0.46;
      for (const s of [-1, 1]) {
        const eaves = new THREE.Mesh(new THREE.BoxGeometry(roofSlopeW, 0.11, d + 0.36), matKawaraRoof);
        eaves.position.set(s * w * 0.26, h + 0.22, 0);
        eaves.rotation.z = -s * pitch;
        eaves.castShadow = true;
        hg.add(eaves);
      }
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, d + 0.40, 8), matKawaraRoof);
      ridge.rotation.x = Math.PI / 2;
      ridge.position.set(0, h + 0.44, 0);
      hg.add(ridge);

      // Wooden balcony band & glowing rainy-afternoon window
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 0.12, d + 0.06), matWoodTrim);
      band.position.y = h * 0.52;
      hg.add(band);

      const win = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.36, h * 0.28), matWarmWindow);
      win.position.set(0.15, h * 0.62, d * 0.5 + 0.02);
      hg.add(win);

      hillGroup.add(hg);
    };

    addKawaraHouse(-9.2, 2.82, -13.2, 2.2, 1.55, 1.85, 0.18);
    addKawaraHouse(-12.6, 4.18, -14.1, 2.45, 1.65, 1.95, 0.08);
    addKawaraHouse(-15.3, 5.62, -15.4, 2.15, 1.50, 1.75, 0.26);

    // Lush cel-shaded coastal green trees that rustle sequentially during sea gusts
    const foliagePalette = [0x4c8e68, 0x5ea373, 0x73b57d, 0x3f7b5d];
    const foliageMats = foliagePalette.map((hex) =>
      createToonMaterial({ color: hex, wetness: 0.3, warmRim: 0.24 })
    );
    const crownGeom = new THREE.IcosahedronGeometry(0.75, 1);
    const trunkGeom = new THREE.CylinderGeometry(0.10, 0.15, 0.85, 7);

    const treeCoords = [
      [-7.2, 2.8, -12.2, 1.05], [-8.0, 2.8, -14.8, 1.2], [-10.8, 2.8, -12.1, 0.95],
      [-10.6, 4.2, -15.4, 1.25], [-14.2, 4.2, -13.6, 1.1], [-16.6, 4.2, -13.4, 1.15],
      [-12.0, 5.6, -16.5, 1.3], [-13.8, 5.6, -16.8, 1.2], [-16.7, 5.6, -16.6, 1.35],
      [-17.0, 5.6, -14.8, 1.1], [-9.4, 4.2, -16.4, 1.15], [-6.4, 2.8, -13.8, 0.9],
    ];
    treeCoords.forEach(([tx, ty, tz, s], idx) => {
      const tg = new THREE.Group();
      tg.position.set(tx, ty, tz);

      const trunk = new THREE.Mesh(trunkGeom, matWoodTrim);
      trunk.position.y = 0.40 * s;
      trunk.scale.setScalar(s);
      tg.add(trunk);

      const crownGroup = new THREE.Group();
      crownGroup.position.y = 0.85 * s;
      const matC = foliageMats[idx % foliageMats.length];
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(crownGeom, matC);
        puff.position.set(
          (p === 1 ? -0.32 : p === 2 ? 0.34 : 0) * s,
          (p === 0 ? 0.28 : 0) * s,
          (p === 1 ? 0.2 : -0.15) * s
        );
        puff.scale.set(
          (p === 0 ? 1.05 : 0.82) * s,
          (p === 0 ? 0.95 : 0.76) * s,
          (p === 0 ? 1.05 : 0.82) * s
        );
        puff.castShadow = true;
        puff.receiveShadow = true;
        crownGroup.add(puff);
      }
      tg.add(crownGroup);
      hillGroup.add(tg);
      hillsideTrees.push({ group: crownGroup, x: tx, z: tz, phase: idx * 0.8 });
    });

    root.add(hillGroup);
  }

  // -------------------------------------------------------------------------
  // 9. Harbor Water Surface & Translucent Cutaway Cross-Section Walls
  // -------------------------------------------------------------------------
  const waterMat = createHarborWaterMaterial();

  // Main harbor & outer sea water surface: x in [-5.2, 18.0], z in [-18.0, 7.2]
  const mainWaterGeom = new THREE.PlaneGeometry(23.2, 25.2, 68, 72);
  mainWaterGeom.rotateX(-Math.PI / 2);
  const mainWater = new THREE.Mesh(mainWaterGeom, waterMat);
  mainWater.position.set(6.4, 0.0, -5.4);
  mainWater.renderOrder = 4;
  root.add(mainWater);

  // Southeast corner water surface: x in [11.6, 18.0], z in [7.2, 18.0]
  const seWaterGeom = new THREE.PlaneGeometry(6.4, 10.8, 22, 32);
  seWaterGeom.rotateX(-Math.PI / 2);
  const seWater = new THREE.Mesh(seWaterGeom, waterMat);
  seWater.position.set(14.8, 0.0, 12.6);
  seWater.renderOrder = 4;
  root.add(seWater);

  // Slipway water pocket: x in [-8.2, -5.2], z in [9.6, 14.2]
  const slipWaterGeom = new THREE.PlaneGeometry(3.0, 4.6, 12, 14);
  slipWaterGeom.rotateX(-Math.PI / 2);
  const slipWater = new THREE.Mesh(slipWaterGeom, waterMat);
  slipWater.position.set(-6.7, 0.0, 11.9);
  slipWater.renderOrder = 4;
  root.add(slipWater);

  // Translucent Teal-Green Water Cross-Section Side Walls (半透明的青绿色水体剖面)
  const crossWaterMat = createWaterCrossSectionMaterial();
  const buildWaterCutawayWall = (pA, pB, steps) => {
    const geom = new THREE.BufferGeometry();
    const verts = [];
    const uvs = [];
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const x0 = lerp(pA.x, pB.x, t0);
      const z0 = lerp(pA.z, pB.z, t0);
      const x1 = lerp(pA.x, pB.x, t1);
      const z1 = lerp(pA.z, pB.z, t1);
      const yb0 = getSeabedY(x0, z0);
      const yb1 = getSeabedY(x1, z1);

      verts.push(x0, yb0, z0, x1, yb1, z1, x1, 0.0, z1);
      verts.push(x0, yb0, z0, x1, 0.0, z1, x0, 0.0, z0);
      uvs.push(t0, 0, t1, 0, t1, 1, t0, 0, t1, 1, t0, 1);
    }
    geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.computeVertexNormals();
    const mesh = new THREE.Mesh(geom, crossWaterMat);
    mesh.renderOrder = 5;
    root.add(mesh);
  };

  buildWaterCutawayWall({ x: 18.0, z: 18.0 }, { x: 18.0, z: -18.0 }, 56); // East full water profile
  buildWaterCutawayWall({ x: 18.0, z: -18.0 }, { x: -5.2, z: -18.0 }, 38); // North water profile
  buildWaterCutawayWall({ x: 11.6, z: 18.0 }, { x: 18.0, z: 18.0 }, 16); // South-East water profile

  scene.add(root);

  return {
    root,
    kelpClusters,
    tetrapodFoamMeshes,
    hillsideTrees,
  };
}
