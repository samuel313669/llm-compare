import * as THREE from 'three';
import { WORLD, clockToAngle, clockToVec3 } from '../config/layout.js';
import { createRng } from '../core/prng.js';
import {
  buildCypressTree,
  buildOliveTree,
  buildLampPost,
  buildFlag,
  buildPointedArchMesh,
} from '../core/geometryHelpers.js';

/**
 * Builds a richly detailed 2-3 story Mediterranean/Gothic townhome with
 * pitched copper or terracotta roof, dormers, chimney, balconies, and warm windows.
 */
function buildHouse(materials, { w = 4.6, h = 6.2, d = 4.4, roofType = 'copper', plasterMat, rng }) {
  const g = new THREE.Group();
  const wallMat = plasterMat || materials.warmPlaster;

  // Stone plinth foundation
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.25, 1.1, d + 0.25), materials.creamStone);
  plinth.position.y = 0.55;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Main plaster wall body
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = 1.1 + h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Molded floor stringcourse + roof cornice
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.32, d + 0.4), materials.whiteStone);
  cornice.position.y = 1.1 + h;
  g.add(cornice);

  // Pitched gable roof (triangular prism via 4-sided rotated cylinder or extruded gable)
  const roofH = 2.4 + rng() * 0.9;
  const roofMat = roofType === 'copper' ? materials.copperRoof : materials.terracottaRoof;
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-w * 0.56, 0);
  roofShape.lineTo(w * 0.56, 0);
  roofShape.lineTo(0, roofH);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: d + 0.5, bevelEnabled: false });
  roofGeo.translate(0, 0, -(d + 0.5) * 0.5);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 1.1 + h + 0.1;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Roof ridge beam
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, d + 0.55), materials.creamStone);
  ridge.position.set(0, 1.1 + h + roofH + 0.06, 0);
  g.add(ridge);

  // Dormer window (老虎窗) on roof slope
  if (rng() > 0.25) {
    const dorm = new THREE.Group();
    const dBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.2), materials.whiteStone);
    const dRoof = new THREE.Mesh(new THREE.ConeGeometry(0.92, 0.85, 4), roofMat);
    dRoof.rotation.y = Math.PI / 4;
    dRoof.position.y = 0.95;
    const dWin = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.72, 0.15), materials.windowWarm);
    dWin.position.z = 0.58;
    dorm.add(dBox, dRoof, dWin);
    dorm.position.set(w * 0.26, 1.1 + h + roofH * 0.42, (rng() - 0.5) * d * 0.35);
    dorm.rotation.y = Math.PI / 2;
    g.add(dorm);
  }

  // Chimney (烟囱)
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.2, 0.62), materials.creamStone);
  chim.position.set(-w * 0.28, 1.1 + h + roofH * 0.72, -d * 0.25);
  chim.castShadow = true;
  g.add(chim);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.2, 0.82), materials.darkStone);
  chimCap.position.set(-w * 0.28, 1.1 + h + roofH * 0.72 + 1.15, -d * 0.25);
  g.add(chimCap);

  // Multi-story framed warm windows + small stone balcony on front (+Z)
  const floors = h > 6.4 ? 3 : 2;
  for (let f = 0; f < floors; f++) {
    const wy = 2.4 + f * ((h - 1.2) / floors);
    for (const wx of [-w * 0.26, w * 0.26]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.25, 0.14), materials.whiteStone);
      frame.position.set(wx, wy, d * 0.5 + 0.04);
      g.add(frame);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.98, 0.16), materials.windowWarm);
      pane.position.set(wx, wy, d * 0.5 + 0.06);
      g.add(pane);
    }
  }

  // Projecting balcony on upper floor
  if (rng() > 0.35) {
    const balcY = 1.1 + h * 0.55;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.22, 1.05), materials.whiteStone);
    slab.position.set(0, balcY, d * 0.5 + 0.5);
    g.add(slab);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w * 0.56, 0.65, 0.14), materials.darkIron);
    rail.position.set(0, balcY + 0.42, d * 0.5 + 0.98);
    g.add(rail);
  }

  // Timber door on ground level
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.0, 0.18), materials.darkWood);
  door.position.set(0, 1.1, d * 0.5 + 0.06);
  g.add(door);

  return g;
}

export function buildLowerCity(materials) {
  const group = new THREE.Group();
  const rng = createRng(5051);
  const swayTrees = [];
  const smokePuffs = [];
  const fountainDrops = [];

  // 1) Stepped Lower City Terraces (Outer Ring R=54.5 at Y=1.8, Inner Ring R=38.5 at Y=5.8)
  const outerDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(54.8, 55.2, 2.2, 64),
    materials.cobble
  );
  outerDeck.position.y = 0.7;
  outerDeck.receiveShadow = true;
  group.add(outerDeck);

  // Inner terraced ring (slightly offset back with cathedral)
  const innerDeck = new THREE.Mesh(
    new THREE.CylinderGeometry(37.2, 38.2, 4.4, 52),
    materials.whiteStone
  );
  innerDeck.position.set(0, 3.6, -2.0);
  innerDeck.castShadow = true;
  innerDeck.receiveShadow = true;
  group.add(innerDeck);

  const innerTop = new THREE.Mesh(
    new THREE.CylinderGeometry(37.0, 37.0, 0.25, 52),
    materials.cobble
  );
  innerTop.position.set(0, 5.85, -2.0);
  innerTop.receiveShadow = true;
  group.add(innerTop);

  // Decorative stone retaining arches & hanging gardens (空中花园) along inner terrace wall
  const flowerMats = [materials.flowerCoral, materials.flowerGold, materials.flowerLavender];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    // Skip Grand Staircase front opening (+Z)
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.28) continue;

    const rx = Math.cos(a) * 37.5;
    const rz = -2.0 + Math.sin(a) * 37.5;

    // Buttress pilaster
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.95, 4.4, 1.1), materials.creamStone);
    pil.position.set(rx, 3.6, rz);
    pil.lookAt(0, 3.6, -2.0);
    group.add(pil);

    // Hanging garden planter & cascading flower vines draped over retaining wall!
    const planter = new THREE.Group();
    planter.position.set(Math.cos(a) * 37.8, 5.9, -2.0 + Math.sin(a) * 37.8);
    planter.lookAt(Math.cos(a) * 50, 5.9, -2.0 + Math.sin(a) * 50);

    const box = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 0.95), materials.creamStone);
    planter.add(box);

    const shrub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 0), materials.oliveLeaf);
    shrub.scale.set(1.8, 0.7, 0.8);
    shrub.position.set(0, 0.55, 0);
    planter.add(shrub);

    // Hanging vines & colorful blossoms spilling down wall
    for (let v = 0; v < 3; v++) {
      const vLen = 1.6 + rng() * 1.9;
      const vine = new THREE.Mesh(new THREE.BoxGeometry(0.45, vLen, 0.2), materials.vineLeaf);
      vine.position.set((v - 1) * 0.9, -vLen * 0.5 + 0.1, 0.48);
      planter.add(vine);

      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 5), flowerMats[(i + v) % flowerMats.length]);
      bloom.position.set((v - 1) * 0.9, -vLen * 0.45 + 0.15, 0.62);
      planter.add(bloom);
    }

    group.add(planter);
  }

  // 2) Market Square (集市广场 — front-left lower terrace ~7:15 o'clock, R = 44.5)
  {
    const marketHour = 7.18;
    const marketCenter = clockToVec3(marketHour, 44.5, 1.85);
    const mGroup = new THREE.Group();
    mGroup.position.copy(marketCenter);

    // Warm sunlit market cobblestone paving pad
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(8.8, 9.0, 0.25, 24), materials.creamStone);
    pad.receiveShadow = true;
    mGroup.add(pad);

    // Central carved stone fountain with sparkling basin & water spray
    const fBase = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.7, 0.75, 16), materials.whiteStone);
    fBase.position.y = 0.42;
    fBase.castShadow = true;
    fBase.receiveShadow = true;
    mGroup.add(fBase);

    const fWater = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.05, 0.2, 16), materials.waterCalm);
    fWater.position.y = 0.74;
    mGroup.add(fWater);

    const fPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.48, 2.3, 10), materials.whiteStone);
    fPillar.position.y = 1.55;
    mGroup.add(fPillar);

    const fBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.45, 0.45, 14), materials.whiteStone);
    fBowl.position.y = 2.45;
    mGroup.add(fBowl);

    const fTop = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), materials.gold);
    fTop.position.y = 2.95;
    mGroup.add(fTop);

    // Animated fountain droplets arcing out of upper bowl
    const dropGeo = new THREE.SphereGeometry(0.11, 5, 5);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xeaf9ff, transparent: true, opacity: 0.8 });
    for (let d = 0; d < 16; d++) {
      const drop = new THREE.Mesh(dropGeo, dropMat);
      mGroup.add(drop);
      fountainDrops.push({
        mesh: drop,
        angle: (d / 16) * Math.PI * 2,
        phase: (d % 4) * 0.25,
        radius: 1.55,
      });
    }

    // 8 Colorful Canopy Market Stalls with Fruits, Cloth Bolts, and Terracotta Jars
    const canopyMats = [materials.flagCrimson, materials.flagTeal, materials.flagGold, materials.flagBlue];
    const fruitMats = [0xd94538, 0xf2a634, 0x79429c, 0x62a844].map(
      (c) => new THREE.MeshPhongMaterial({ color: c, shininess: 22 })
    );
    for (let s = 0; s < 8; s++) {
      const sa = (s / 8) * Math.PI * 2 + 0.2;
      const stall = new THREE.Group();
      stall.position.set(Math.cos(sa) * 6.0, 0.12, Math.sin(sa) * 6.0);
      stall.lookAt(0, 0.12, 0);

      // Wooden counter table & 4 posts
      const table = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.95, 1.2), materials.wood);
      table.position.y = 0.48;
      table.castShadow = true;
      stall.add(table);

      for (const px of [-1.2, 1.2]) {
        for (const pz of [-0.52, 0.52]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.35, 6), materials.darkWood);
          post.position.set(px, 1.18, pz);
          stall.add(post);
        }
      }

      // Sloped colorful fabric canopy awning
      const awning = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.12, 1.75), canopyMats[s % canopyMats.length]);
      awning.position.set(0, 2.35, 0.1);
      awning.rotation.x = 0.22;
      awning.castShadow = true;
      stall.add(awning);

      // Goods on stall: fruits, cloth rolls, or terracotta amphorae
      const kind = s % 3;
      if (kind === 0) {
        // Crates of colorful fruits
        for (let f = 0; f < 3; f++) {
          const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.24, 0.55), materials.darkWood);
          crate.position.set((f - 1) * 0.78, 1.06, 0);
          stall.add(crate);
          const fruitMat = fruitMats[(s + f) % fruitMats.length];
          for (let b = 0; b < 4; b++) {
            const ball = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), fruitMat);
            ball.position.set((f - 1) * 0.78 + (b % 2 - 0.5) * 0.24, 1.24, (Math.floor(b / 2) - 0.5) * 0.22);
            stall.add(ball);
          }
        }
      } else if (kind === 1) {
        // Rolled colorful bolts of fabric (布匹)
        for (let r = 0; r < 4; r++) {
          const roll = new THREE.Mesh(
            new THREE.CylinderGeometry(0.16, 0.16, 0.95, 8),
            canopyMats[(s + r) % canopyMats.length]
          );
          roll.rotation.z = Math.PI / 2;
          roll.position.set(-0.55 + (r % 2) * 1.1, 1.12 + Math.floor(r / 2) * 0.28, 0);
          stall.add(roll);
        }
      } else {
        // Terracotta pots & amphorae (陶罐)
        for (let p = 0; p < 5; p++) {
          const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.55, 8), materials.terracottaRoof);
          jar.position.set(-0.85 + p * 0.42, 1.22, (p % 2 - 0.5) * 0.25);
          stall.add(jar);
        }
      }
      mGroup.add(stall);
    }

    group.add(mGroup);
  }

  // 3) Blacksmith Forge (铁匠铺 — smoking chimney & glowing hearth, ~6.55 o'clock)
  {
    const bsPos = clockToVec3(6.52, 46.2, 1.8);
    const bs = new THREE.Group();
    bs.position.copy(bsPos);
    bs.lookAt(0, 1.8, 0);

    const house = buildHouse(materials, {
      w: 5.4, h: 5.2, d: 4.8,
      roofType: 'terracotta',
      plasterMat: materials.creamStone,
      rng,
    });
    bs.add(house);

    // Wide forge double doorway with glowing orange anvil hearth inside
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.3, 0.4), new THREE.MeshBasicMaterial({ color: 0xff7b28 }));
    hearth.position.set(0, 1.4, 2.35);
    bs.add(hearth);

    // Hanging wrought-iron blacksmith signboard
    const signBracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.2), materials.darkIron);
    signBracket.position.set(2.2, 3.6, 2.9);
    bs.add(signBracket);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.95), materials.darkIron);
    signBoard.position.set(2.2, 3.1, 3.2);
    bs.add(signBoard);

    // Tall stone forge chimney emitting animated rising smoke puffs!
    const forgeChim = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.6, 1.15), materials.darkStone);
    forgeChim.position.set(-1.8, 8.8, -1.2);
    forgeChim.castShadow = true;
    bs.add(forgeChim);

    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xe2dcd4,
      transparent: true,
      opacity: 0.42,
    });
    const smokeOrigin = new THREE.Vector3(-1.8, 11.4, -1.2);
    bs.updateMatrixWorld(true);
    for (let k = 0; k < 9; k++) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), smokeMat);
      bs.add(puff);
      smokePuffs.push({
        mesh: puff,
        origin: smokeOrigin.clone(),
        phase: k / 9,
      });
    }

    group.add(bs);
  }

  // 4) Bakery (面包坊 — signboard & wicker baskets with golden loaves outside, ~5.52 o'clock)
  {
    const bkPos = clockToVec3(5.48, 45.8, 1.8);
    const bk = new THREE.Group();
    bk.position.copy(bkPos);
    bk.lookAt(0, 1.8, 0);

    const house = buildHouse(materials, {
      w: 5.0, h: 5.8, d: 4.5,
      roofType: 'terracotta',
      plasterMat: materials.warmPlaster,
      rng,
    });
    bk.add(house);

    // Hanging wooden bakery sign
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 1.0), materials.gold);
    sign.position.set(-2.0, 3.3, 2.95);
    bk.add(sign);

    // Wicker baskets brimming with golden bread loaves outside doorway!
    const breadMat = new THREE.MeshPhongMaterial({ color: 0xdca04c, shininess: 14 });
    for (const bx of [-1.35, -0.75, 1.15, 1.75]) {
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 0.52, 8), materials.rope);
      basket.position.set(bx, 0.28, 2.75);
      bk.add(basket);
      for (let l = 0; l < 3; l++) {
        const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.17, 6, 5), breadMat);
        loaf.scale.set(1.4, 0.8, 0.9);
        loaf.position.set(bx + (l - 1) * 0.14, 0.6, 2.75 + (l % 2 - 0.5) * 0.1);
        bk.add(loaf);
      }
    }

    group.add(bk);
  }

  // 5) Outer Ring Residences + Street Archways & Over-Street Bridge Houses (民居与过街楼)
  const houseSlots = [
    // Left-front to left-back
    { hour: 7.75, r: 46.2 }, { hour: 8.22, r: 46.8 }, { hour: 8.65, r: 45.5 },
    { hour: 9.35, r: 46.2 }, { hour: 9.75, r: 46.6 }, { hour: 10.45, r: 46.2 },
    { hour: 10.85, r: 45.8 }, { hour: 11.25, r: 46.4 },
    // Back-right to right-front
    { hour: 0.35, r: 46.2 }, { hour: 1.35, r: 46.5 }, { hour: 1.72, r: 45.8 },
    { hour: 2.32, r: 46.2 }, { hour: 2.72, r: 46.4 }, { hour: 3.15, r: 46.0 },
    { hour: 3.55, r: 46.5 }, { hour: 4.25, r: 46.2 }, { hour: 4.65, r: 46.0 },
    { hour: 5.05, r: 46.5 },
    // Secondary staggered row along upper-outer ring (leaving street gap at R=41..42!)
    { hour: 8.45, r: 34.0, inner: true }, { hour: 9.25, r: 33.8, inner: true },
    { hour: 10.05, r: 33.5, inner: true }, { hour: 10.75, r: 33.8, inner: true },
    { hour: 0.55, r: 33.5, inner: true }, { hour: 1.25, r: 33.8, inner: true },
    { hour: 5.15, r: 34.0, inner: true }, { hour: 6.75, r: 34.2, inner: true },
    { hour: 7.55, r: 34.0, inner: true },
  ];

  const plasters = [materials.warmPlaster, materials.whiteStone, materials.softTerracottaPlaster];
  houseSlots.forEach((slot, idx) => {
    const baseY = slot.inner ? 5.85 : 1.8;
    const pos = clockToVec3(slot.hour, slot.r, baseY);
    if (slot.inner) pos.z -= 1.8;
    const house = buildHouse(materials, {
      w: 3.8 + rng() * 1.9,
      h: (slot.inner ? 5.4 : 4.8) + rng() * 2.6,
      d: 3.6 + rng() * 1.4,
      roofType: idx % 3 === 0 ? 'terracotta' : 'copper',
      plasterMat: plasters[idx % plasters.length],
      rng,
    });
    house.position.copy(pos);
    house.lookAt(0, baseY, 0);
    house.rotation.y += (rng() - 0.5) * 0.22;
    group.add(house);
  });

  // 3 Over-Street Archway Bridge Houses (过街楼) spanning the winding outer avenue!
  for (const ah of [6.85, 8.85, 4.85]) {
    const p = clockToVec3(ah, 42.5, 1.8);
    const over = new THREE.Group();
    over.position.copy(p);
    over.lookAt(0, 1.8, 0);

    const arch = buildPointedArchMesh({
      width: 4.4,
      height: 4.6,
      thickness: 0.75,
      depth: 3.2,
      material: materials.whiteStone,
    });
    arch.rotation.y = Math.PI / 2;
    over.add(arch);

    const upperRoom = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.8, 5.8), materials.warmPlaster);
    upperRoom.position.y = 6.2;
    upperRoom.castShadow = true;
    over.add(upperRoom);

    const uRoof = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.4, 4), materials.copperRoof);
    uRoof.rotation.y = Math.PI / 4;
    uRoof.position.y = 8.8;
    uRoof.scale.set(0.75, 1, 1.25);
    over.add(uRoof);

    group.add(over);
  }

  // 6) Inner Ring: Academy with Cloister Courtyard, Lawn, Sundial & Great Tree (学院回廊庭院)
  {
    const acPos = clockToVec3(3.95, 31.8, 5.95);
    acPos.z -= 1.2;
    const ac = new THREE.Group();
    ac.position.copy(acPos);
    ac.lookAt(0, 5.95, -2.0);

    // Courtyard lush grass lawn & stone walkway surround
    const stoneFloor = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.35, 13.6), materials.creamStone);
    stoneFloor.receiveShadow = true;
    ac.add(stoneFloor);

    const lawn = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.42, 7.6), materials.grass);
    lawn.receiveShadow = true;
    ac.add(lawn);

    // 4-sided vaulted cloister arcade surrounding courtyard!
    const buildArcadeWing = (len, zPos, rotY, twoStory = false) => {
      const wing = new THREE.Group();
      wing.position.set(0, 0.2, zPos);
      wing.rotation.y = rotY;
      const bays = Math.max(3, Math.round(len / 2.6));
      const bayW = len / bays;

      for (let b = 0; b <= bays; b++) {
        const px = -len * 0.5 + b * bayW;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.5, 8), materials.whiteStone);
        col.position.set(px, 1.75, 1.1);
        col.castShadow = true;
        wing.add(col);
      }
      // Solid cloister back wall + arcade upper entablature
      const backW = new THREE.Mesh(new THREE.BoxGeometry(len, twoStory ? 7.6 : 4.2, 0.65), materials.whiteStone);
      backW.position.set(0, twoStory ? 3.8 : 2.1, -1.1);
      backW.castShadow = true;
      backW.receiveShadow = true;
      wing.add(backW);

      const lintel = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.75, 2.6), materials.creamStone);
      lintel.position.set(0, 3.85, 0);
      lintel.castShadow = true;
      wing.add(lintel);

      if (twoStory) {
        const upperFront = new THREE.Mesh(new THREE.BoxGeometry(len, 3.6, 2.5), materials.whiteStone);
        upperFront.position.set(0, 5.9, 0);
        upperFront.castShadow = true;
        wing.add(upperFront);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 0.6, 1.2, 3.0), materials.copperRoof);
        roof.position.set(0, 8.2, 0);
        wing.add(roof);
        for (let w = 0; w < bays; w++) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.4, 0.16), materials.windowWarm);
          win.position.set(-len * 0.5 + (w + 0.5) * bayW, 5.8, 1.28);
          wing.add(win);
        }
      } else {
        const roof = new THREE.Mesh(new THREE.BoxGeometry(len + 0.4, 0.75, 2.8), materials.copperRoof);
        roof.position.set(0, 4.5, 0);
        roof.rotation.x = 0.16;
        wing.add(roof);
      }
      return wing;
    };

    ac.add(buildArcadeWing(13.4, 5.6, Math.PI, true));      // Main 2-story Hall tucked inward near Cathedral drum
    ac.add(buildArcadeWing(13.4, -5.6, 0, false));          // Low open viewing cloister on outer side!
    const leftW = buildArcadeWing(11.4, 0, Math.PI / 2, false);
    leftW.position.x = -6.5;
    ac.add(leftW);
    const rightW = buildArcadeWing(11.4, 0, -Math.PI / 2, false);
    rightW.position.x = 6.5;
    ac.add(rightW);

    // Central carved stone Sundial (日晷) in courtyard!
    const sdBase = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.35, 8), materials.whiteStone);
    sdBase.position.set(-1.2, 0.35, 0.2);
    ac.add(sdBase);
    const sdPed = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 1.25, 10), materials.whiteStone);
    sdPed.position.set(-1.2, 1.1, 0.2);
    ac.add(sdPed);
    const sdPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.56, 0.12, 16), materials.gold);
    sdPlate.position.set(-1.2, 1.76, 0.2);
    ac.add(sdPlate);
    const gnomon = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.65, 3), materials.bronze);
    gnomon.position.set(-1.2, 2.08, 0.2);
    gnomon.rotation.x = 0.42;
    ac.add(gnomon);

    // Grand Ancient Courtyard Tree (庭院大树)
    const bigTree = buildOliveTree(materials, 2.05, rng);
    bigTree.position.set(2.3, 0.25, -0.4);
    ac.add(bigTree);
    swayTrees.push({ group: bigTree.userData.swayCrown, phase: rng() * 6.28, amp: 0.035 });

    group.add(ac);
  }

  // 7) Lower City Clock/Bell Tower (下城钟楼 — tallest landmark of the Lower City!)
  {
    const ctPos = clockToVec3(2.85, 32.5, 5.9);
    ctPos.z -= 1.2;
    const ct = new THREE.Group();
    ct.position.copy(ctPos);

    const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 4.2, 5.6), materials.creamStone);
    base.position.y = 2.1;
    base.castShadow = true;
    base.receiveShadow = true;
    ct.add(base);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.6, 13.5, 4.6), materials.whiteStone);
    shaft.position.y = 4.2 + 6.75;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    ct.add(shaft);

    // Corner pilasters
    for (const px of [-2.25, 2.25]) {
      for (const pz of [-2.25, 2.25]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.55, 13.8, 0.55), materials.creamStone);
        pil.position.set(px, 11.0, pz);
        ct.add(pil);
      }
    }

    // 4 Illuminated Clock Faces (钟面)
    const clockGeo = new THREE.CircleGeometry(1.55, 24);
    const clockSpecs = [
      { pos: [0, 14.8, 2.36], rotY: 0 },
      { pos: [0, 14.8, -2.36], rotY: Math.PI },
      { pos: [2.36, 14.8, 0], rotY: Math.PI / 2 },
      { pos: [-2.36, 14.8, 0], rotY: -Math.PI / 2 },
    ];
    for (const cs of clockSpecs) {
      const face = new THREE.Mesh(clockGeo, materials.clockFace);
      face.position.set(...cs.pos);
      face.rotation.y = cs.rotY;
      ct.add(face);
    }

    // Open Arched Belfry Chamber (钟室) with visible suspended bronze bell!
    const belfryY = 17.8;
    const bCornice = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.65, 5.3), materials.creamStone);
    bCornice.position.y = belfryY;
    ct.add(bCornice);

    for (const bx of [-1.85, 1.85]) {
      for (const bz of [-1.85, 1.85]) {
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.72, 4.6, 0.72), materials.whiteStone);
        pier.position.set(bx, belfryY + 2.5, bz);
        pier.castShadow = true;
        ct.add(pier);
      }
    }
    const bTop = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.7, 5.2), materials.creamStone);
    bTop.position.y = belfryY + 4.95;
    ct.add(bTop);

    // Visible large bronze bell hanging inside belfry
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 1.15, 1.85, 14), materials.bronze);
    bell.position.y = belfryY + 2.55;
    ct.add(bell);

    // Copper Verdigris Spire + Gold Finial
    const spire = new THREE.Mesh(new THREE.ConeGeometry(3.5, 7.6, 4), materials.copperRoof);
    spire.rotation.y = Math.PI / 4;
    spire.position.y = belfryY + 5.3 + 3.8;
    spire.castShadow = true;
    ct.add(spire);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.8, 6), materials.gold);
    finial.position.y = belfryY + 5.3 + 7.6 + 0.8;
    ct.add(finial);

    group.add(ct);
  }

  // 8) Rows of Slender Cypress Trees along terrace edges & Olive Trees in corners/courtyards
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    // Leave front main avenue & waterfall exits open
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.24) continue;
    const isOuter = i % 2 === 0;
    const r = isOuter ? 52.2 : 36.2;
    const y = isOuter ? 1.85 : 5.9;
    const tx = Math.cos(a) * r;
    const tz = (isOuter ? 0 : -2.0) + Math.sin(a) * r;

    const cyp = buildCypressTree(materials, 4.8 + rng() * 2.2, rng);
    cyp.position.set(tx, y, tz);
    group.add(cyp);
    swayTrees.push({ group: cyp.userData.swayCrown, phase: rng() * 6.28, amp: 0.055 });
  }

  // Olive trees dotting street corners and green pockets
  const oliveHours = [6.35, 5.68, 7.55, 8.95, 10.25, 11.4, 1.0, 2.15, 4.45];
  oliveHours.forEach((oh) => {
    const p = clockToVec3(oh, 49.0, 1.85);
    const ol = buildOliveTree(materials, 0.95 + rng() * 0.35, rng);
    ol.position.copy(p);
    group.add(ol);
    swayTrees.push({ group: ol.userData.swayCrown, phase: rng() * 6.28, amp: 0.04 });
  });

  // Warm street lamp posts lining the Main Gate -> Grand Staircase avenue
  for (let z = 39; z <= 50; z += 3.6) {
    for (const sx of [-4.6, 4.6]) {
      const lamp = buildLampPost(materials, 3.0);
      lamp.position.set(sx, 1.85, z);
      group.add(lamp);
    }
  }

  return {
    group,
    swayTrees,
    smokePuffs,
    fountainDrops,
  };
}
