import * as THREE from 'three';
import { MAIN_ISLAND, PALETTE, createRng, fbm2D } from './config.js';

/**
 * Deterministic radial surface function of the inverted-cone Main Island rock mass.
 * angle = Math.atan2(x, z): 0 is +Z (6 o'clock front), -PI/2 is -X, +PI/2 is +X.
 */
export function getMainRockRadius(y, az) {
  if (y > 0) return 52.5;
  const depth = Math.min(Math.max(-y / 62.0, 0), 1);
  // Wide upper cliff shoulder tapering smoothly into a craggy inverted spire tip
  let r = 52.5 * Math.pow(Math.max(1.0 - depth * 0.96, 0.001), 0.72);

  // Horizontal sedimentary rock strata & ledges
  const strata =
    Math.sin(y * 0.45) * 1.15 +
    Math.sin(y * 1.15 + 0.8) * 0.55 +
    (Math.floor((-y) / 6.5) % 2 === 0 ? 0.8 : -0.4);
  const nx = Math.sin(az) * 1.7 + 3.1;
  const nz = Math.cos(az) * 1.7 + 5.7;
  const crag = (fbm2D(nx + depth * 2.2, nz + y * 0.11, 4) - 0.5) * 8.2;

  const dampNearTop = Math.min(1, (-y) / 4.0);
  const dampNearTip = Math.max(0.15, 1.0 - depth * 0.82);
  r += (strata + crag) * dampNearTop * dampNearTip;

  // Carve real recessed niche for the Front Guardian Statue (az near 0, y in [-23, -2])
  const dGuardianAz = Math.abs(Math.atan2(Math.sin(az), Math.cos(az)));
  if (dGuardianAz < 0.24 && y < -1.5 && y > -23.5) {
    const azMask = Math.cos((dGuardianAz / 0.24) * Math.PI * 0.5);
    const yMask = Math.sin(((-y - 1.5) / 22.0) * Math.PI);
    r -= 5.8 * azMask * yMask;
  }

  // Carve real recessed cave arch on the front-left cliff (az near -0.68, y in [-35, -20])
  const dArchAz = Math.abs(Math.atan2(Math.sin(az + 0.68), Math.cos(az + 0.68)));
  if (dArchAz < 0.22 && y < -20.0 && y > -35.5) {
    const azMask = Math.cos((dArchAz / 0.22) * Math.PI * 0.5);
    const yMask = Math.sin(((-y - 20.0) / 15.5) * Math.PI);
    r -= 5.4 * azMask * yMask;
  }

  return Math.max(r, 0.8);
}

export function buildMainIsland(scene, mats) {
  const group = new THREE.Group();
  group.name = 'MainIsland';
  const rng = createRng(78102);

  // 1. Stratified Inverted-Cone Rock Body with Vertex-Colored Moss, Weathering & Cracks
  const radialSegs = 84;
  const heightSegs = 48;
  const rockGeo = new THREE.CylinderGeometry(52.5, 0.8, 62.0, radialSegs, heightSegs, false);
  rockGeo.translate(0, -31.0, 0);

  const pos = rockGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cTop = new THREE.Color(PALETTE.rockTop);
  const cMid = new THREE.Color(PALETTE.rockMid);
  const cBase = new THREE.Color(PALETTE.rockBase);
  const cMoss = new THREE.Color(PALETTE.moss);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const curR = Math.hypot(vx, vz);
    if (curR > 0.05) {
      const az = Math.atan2(vx, vz);
      const targetR = getMainRockRadius(vy, az);
      const scale = vy > -0.1 ? 52.5 / curR : targetR / curR;
      pos.setX(i, vx * scale);
      pos.setZ(i, vz * scale);
    }

    // Vertex tint: mossy green on upper shelves, layered grey-umber below
    const depth = Math.min(Math.max(-vy / 62.0, 0), 1);
    const band = Math.sin(vy * 0.72 + hashShift(vx, vz)) * 0.5 + 0.5;
    tmpColor.copy(depth < 0.45 ? cTop : cMid).lerp(cBase, depth * 0.85);
    tmpColor.offsetHSL(0, 0, (band - 0.5) * 0.06);

    const mossFactor = Math.max(0, 1.0 - depth * 2.3) * (0.45 + 0.55 * fbm2D(vx * 0.09, vz * 0.09, 2));
    tmpColor.lerp(cMoss, mossFactor * 0.55);

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }
  rockGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  rockGeo.computeVertexNormals();

  const rockMesh = new THREE.Mesh(rockGeo, mats.rock);
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  group.add(rockMesh);

  // Upper cliff mossy ledges & hanging vine garlands
  const vineGroup = new THREE.Group();
  vineGroup.userData.dynamic = true;
  for (let i = 0; i < 36; i++) {
    const az = (i / 36) * Math.PI * 2 + (rng() - 0.5) * 0.1;
    // Skip right in front of Main Gate/Guardian Niche
    if (Math.abs(az) < 0.28) continue;
    const yStart = -0.8 - rng() * 6.0;
    const r = getMainRockRadius(yStart, az) + 0.25;
    const len = 4.5 + rng() * 9.5;
    const vineGeo = new THREE.CylinderGeometry(0.18, 0.05, len, 5);
    const vine = new THREE.Mesh(vineGeo, mats.olive);
    vine.position.set(Math.sin(az) * r, yStart - len * 0.5, Math.cos(az) * r);
    vine.userData = { baseRotZ: (rng() - 0.5) * 0.08, phase: rng() * Math.PI * 2 };
    vineGroup.add(vine);
  }
  group.add(vineGroup);

  // 2. Luminous Pale-Blue Crystal Cluster at Bottom Tip + Crevice Clusters
  const crystalGroup = new THREE.Group();
  const crystalShards = [];

  function addCrystalCluster(origin, dirVec, count, scaleMult) {
    const cluster = new THREE.Group();
    cluster.position.copy(origin);
    const baseQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirVec.clone().normalize());
    cluster.quaternion.copy(baseQuat);

    for (let i = 0; i < count; i++) {
      const h = (2.6 + rng() * 4.8) * scaleMult;
      const rad = (0.45 + rng() * 0.65) * scaleMult;
      const shardGeo = new THREE.CylinderGeometry(rad * 0.15, rad, h, 6);
      // Tapered crystal tip cap
      const tipGeo = new THREE.ConeGeometry(rad * 0.15, h * 0.25, 6);
      const shard = new THREE.Group();
      const body = new THREE.Mesh(shardGeo, mats.crystal);
      body.position.y = h * 0.5;
      const tip = new THREE.Mesh(tipGeo, mats.crystal);
      tip.position.y = h + h * 0.12;
      shard.add(body, tip);

      const spread = i === 0 ? 0 : 0.22 + rng() * 0.45;
      const rotY = (i / count) * Math.PI * 2 + rng() * 0.5;
      shard.rotation.set(Math.cos(rotY) * spread, rotY, Math.sin(rotY) * spread);
      shard.position.set((rng() - 0.5) * 1.4 * scaleMult, -0.3 * scaleMult, (rng() - 0.5) * 1.4 * scaleMult);
      cluster.add(shard);
      crystalShards.push(shard);
    }
    crystalGroup.add(cluster);
  }

  // Grand tip cluster pointing downward (-Y)
  addCrystalCluster(new THREE.Vector3(0, -60.5, 0), new THREE.Vector3(0, -1, 0), 11, 1.65);

  // Smaller crystal clusters sprouting from cliff crevices
  const creviceAngles = [-0.45, 0.55, 1.6, -1.8, 2.75];
  for (let i = 0; i < creviceAngles.length; i++) {
    const az = creviceAngles[i];
    const cy = -41 - i * 2.5;
    const cr = getMainRockRadius(cy, az) - 0.5;
    const dir = new THREE.Vector3(Math.sin(az) * 0.75, -0.65, Math.cos(az) * 0.75);
    addCrystalCluster(new THREE.Vector3(Math.sin(az) * cr, cy, Math.cos(az) * cr), dir, 5, 0.68);
  }

  const crystalLight = new THREE.PointLight(0x6fd8ff, 34, 48, 1.6);
  crystalLight.position.set(0, -65, 2);
  crystalGroup.add(crystalLight);

  const crystalHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: mats.textures.glowTex,
      color: 0x6fd8ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  crystalHalo.position.set(0, -64.5, 0);
  crystalHalo.scale.set(19, 19, 1);
  crystalGroup.add(crystalHalo);
  group.add(crystalGroup);

  // 3. Guardian Statue Niche on Front Cliff Face (az ≈ 0, y ∈ [-22, -2])
  const nicheGroup = new THREE.Group();
  const nicheAz = 0;
  const nicheR = getMainRockRadius(-12, nicheAz);
  nicheGroup.position.set(0, -12, nicheR + 0.6);

  // Carved stone frame & plinth embedded deeply inside the recessed rock pocket
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.8, 3.2, 8.2), mats.weatheredStone);
  plinth.position.set(0, -9.0, -0.4);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  nicheGroup.add(plinth);

  const pilasterGeo = new THREE.BoxGeometry(1.5, 17.5, 3.2);
  for (const sx of [-4.4, 4.4]) {
    const pil = new THREE.Mesh(pilasterGeo, mats.weatheredStone);
    pil.position.set(sx, -0.2, 1.4);
    pil.castShadow = true;
    nicheGroup.add(pil);
  }
  const nicheArch = new THREE.Mesh(
    new THREE.TorusGeometry(4.4, 0.95, 8, 18, Math.PI),
    mats.weatheredStone
  );
  nicheArch.position.set(0, 8.4, 1.6);
  nicheArch.castShadow = true;
  nicheGroup.add(nicheArch);

  const archCanopy = new THREE.Mesh(new THREE.BoxGeometry(10.6, 1.4, 4.2), mats.weatheredStone);
  archCanopy.position.set(0, 11.4, 0.6);
  nicheGroup.add(archCanopy);

  // Weathered Monumental Guardian Statue leaning both hands on a tall staff
  const guardian = new THREE.Group();
  guardian.position.set(0, -7.4, 1.2);

  const robe = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.35, 7.6, 10), mats.weatheredStone);
  robe.position.y = 3.8;
  robe.castShadow = true;
  guardian.add(robe);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.45, 4.0, 10), mats.weatheredStone);
  torso.position.y = 9.4;
  torso.castShadow = true;
  guardian.add(torso);

  const cloak = new THREE.Mesh(new THREE.BoxGeometry(4.3, 8.5, 1.1), mats.darkStone);
  cloak.position.set(0, 7.2, -1.0);
  guardian.add(cloak);

  for (const sx of [-1.95, 1.95]) {
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.95, 8, 8), mats.weatheredStone);
    pauldron.position.set(sx, 11.0, 0.1);
    guardian.add(pauldron);
  }

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(1.08, 1), mats.weatheredStone);
  head.position.set(0, 12.6, 0.15);
  guardian.add(head);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.15, 0.65, 8), mats.gold);
  crown.position.set(0, 13.5, 0.15);
  guardian.add(crown);

  // Upper arms descending at sides + forearms bent gracefully inward onto staff grip
  for (const sx of [-1, 1]) {
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 2.4, 7), mats.weatheredStone);
    upperArm.position.set(sx * 1.85, 9.6, 0.35);
    upperArm.rotation.set(-0.35, 0, sx * 0.15);
    guardian.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.34, 2.0, 7), mats.weatheredStone);
    forearm.position.set(sx * 0.95, 8.3, 1.25);
    forearm.rotation.set(-0.95, 0, sx * -0.78);
    guardian.add(forearm);
  }

  // Long Guardian Staff held straight in front of chest
  const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 13.2, 8), mats.darkStone);
  staff.position.set(0, 6.6, 2.05);
  staff.castShadow = true;
  guardian.add(staff);

  const staffFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), mats.gold);
  staffFinial.position.set(0, 13.5, 2.05);
  guardian.add(staffFinial);

  nicheGroup.add(guardian);
  group.add(nicheGroup);

  // 4. Ancient Recessed Arch & Surviving Colonnade on Front-Left Cliff (az ≈ -0.68, y ≈ -27)
  const archAz = -0.68;
  const archY = -27.5;
  const archR = getMainRockRadius(archY, archAz);
  const archGroup = new THREE.Group();
  archGroup.position.set(Math.sin(archAz) * (archR + 0.5), archY, Math.cos(archAz) * (archR + 0.5));
  archGroup.rotation.y = archAz;

  // Deep dark recessed cave interior
  const caveBack = new THREE.Mesh(
    new THREE.BoxGeometry(8.2, 10.5, 6.0),
    new THREE.MeshStandardMaterial({ color: 0x1e202c, roughness: 0.98 })
  );
  caveBack.position.set(0, 0, -2.8);
  archGroup.add(caveBack);

  const archRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.2, 0.85, 8, 18, Math.PI),
    mats.darkStone
  );
  archRing.position.set(0, 1.5, 0.6);
  archGroup.add(archRing);

  for (const sx of [-4.2, 4.2]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.2, 2.2), mats.darkStone);
    jamb.position.set(sx, -2.0, 0.6);
    archGroup.add(jamb);
  }
  // Surviving ruined colonnade columns inside the arch depth
  for (const [cx, cz, ch] of [[-2.0, -1.2, 6.5], [2.0, -1.5, 4.2], [-0.4, -3.2, 5.8]]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, ch, 8), mats.weatheredStone);
    col.position.set(cx, -5.2 + ch * 0.5, cz);
    archGroup.add(col);
  }
  group.add(archGroup);

  // 5. Zigzag Carved Cliff Stairs & Suspended Wooden Walkway (safely right of waterfall: az ∈ [0.68, 1.04])
  const cliffPathGroup = new THREE.Group();
  const pathPoints = [
    { az: 0.68, y: -3.5 },
    { az: 0.98, y: -11.5 },
    { az: 0.70, y: -19.5 },
    { az: 1.02, y: -27.5 },
    { az: 0.78, y: -34.0 },
  ];
  for (let s = 0; s < pathPoints.length - 1; s++) {
    const p0 = pathPoints[s];
    const p1 = pathPoints[s + 1];
    const r0 = getMainRockRadius(p0.y, p0.az) + 1.1;
    const r1 = getMainRockRadius(p1.y, p1.az) + 1.1;
    const v0 = new THREE.Vector3(Math.sin(p0.az) * r0, p0.y, Math.cos(p0.az) * r0);
    const v1 = new THREE.Vector3(Math.sin(p1.az) * r1, p1.y, Math.cos(p1.az) * r1);

    // Rock landing platform at each turn
    const plat = new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.2, 3.6), mats.darkStone);
    plat.position.copy(v0);
    plat.rotation.y = p0.az;
    plat.castShadow = true;
    cliffPathGroup.add(plat);

    const isWoodSpan = s === 1 || s === 2;
    const steps = 14;
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      const pt = new THREE.Vector3().lerpVectors(v0, v1, t);
      const stepMat = isWoodSpan ? mats.wood : mats.weatheredStone;
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.35, 1.3), stepMat);
      step.position.copy(pt);
      step.rotation.y = Math.atan2(v1.x - v0.x, v1.z - v0.z);
      step.castShadow = true;
      cliffPathGroup.add(step);

      if (isWoodSpan && k % 3 === 0) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.4, 6), mats.woodDark);
        post.position.copy(pt).add(new THREE.Vector3(Math.sin(p0.az) * 0.9, 0.7, Math.cos(p0.az) * 0.9));
        cliffPathGroup.add(post);
      }
    }
  }
  group.add(cliffPathGroup);

  // 6. Two Massive Ancient Anchor Chains + Gnarled Tree Roots Plunging into Cloud Sea
  const chainAnchors = [
    { az: -0.52, y: -24.5, swayAz: -0.56 },
    { az: 0.48, y: -26.0, swayAz: 0.52 },
  ];
  const linkGeo = new THREE.TorusGeometry(0.75, 0.24, 8, 16);
  for (const ca of chainAnchors) {
    const anchorR = getMainRockRadius(ca.y, ca.az) + 0.2;
    const startPt = new THREE.Vector3(
      Math.sin(ca.az) * anchorR,
      ca.y,
      Math.cos(ca.az) * anchorR
    );

    // Heavy iron anchor ring collar embedded in rock
    const collar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 2.6), mats.iron);
    collar.position.copy(startPt);
    collar.rotation.y = ca.az;
    group.add(collar);

    const endPt = new THREE.Vector3(
      Math.sin(ca.swayAz) * (anchorR + 4.5),
      MAIN_ISLAND.cloudSeaY - 12,
      Math.cos(ca.swayAz) * (anchorR + 4.5)
    );

    const linkCount = 44;
    for (let i = 0; i < linkCount; i++) {
      const f = i / (linkCount - 1);
      const p = new THREE.Vector3().lerpVectors(startPt, endPt, f);
      // Slight heavy catenary bow outward
      p.x += Math.sin(f * Math.PI) * Math.sin(ca.az) * 1.4;
      p.z += Math.sin(f * Math.PI) * Math.cos(ca.az) * 1.4;

      const link = new THREE.Mesh(linkGeo, mats.iron);
      link.position.copy(p);
      link.scale.set(0.85, 1.35, 0.85);
      link.rotation.y = ca.az + (i % 2 === 0 ? 0 : Math.PI * 0.5);
      link.castShadow = true;
      group.add(link);
    }

    // Gnarled ancient tree roots emerging from cliff crevices and spiraling around upper chain links
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const pts = [];
      for (let s = 0; s <= 10; s++) {
        const u = s / 10;
        const spiralA = ca.az + rIdx * 2.1 + u * 5.2;
        const rad = u < 0.25 ? 2.2 - u * 5.0 : 1.05;
        const baseP = new THREE.Vector3().lerpVectors(
          startPt.clone().add(new THREE.Vector3((rIdx - 1) * 1.8, 3.5, 0)),
          new THREE.Vector3().lerpVectors(startPt, endPt, 0.36),
          u
        );
        pts.push(
          new THREE.Vector3(
            baseP.x + Math.cos(spiralA) * rad,
            baseP.y,
            baseP.z + Math.sin(spiralA) * rad
          )
        );
      }
      const rootCurve = new THREE.CatmullRomCurve3(pts);
      const rootGeo = new THREE.TubeGeometry(rootCurve, 24, 0.34, 6, false);
      const rootMesh = new THREE.Mesh(rootGeo, mats.woodDark);
      rootMesh.castShadow = true;
      group.add(rootMesh);
    }
  }

  scene.add(group);

  function update(t) {
    // Gentle crystal luminescence pulse
    const pulse = 1.15 + Math.sin(t * 1.35) * 0.32;
    mats.crystal.emissiveIntensity = pulse;
    crystalLight.intensity = 28 + Math.sin(t * 1.35) * 10;

    // Gentle vine sway
    for (const v of vineGroup.children) {
      v.rotation.z = v.userData.baseRotZ + Math.sin(t * 1.1 + v.userData.phase) * 0.05;
    }
  }

  return { group, update };
}

function hashShift(x, z) {
  return Math.sin(x * 0.17 + z * 0.13) * 1.2;
}
