import * as THREE from '../vendor/three.module.min.js';
import { MAT, PALETTE } from '../materials.js';
import { VoxelBatchBuilder } from '../voxelEngine.js';

export function buildZonesAndProps(b, transBuilder, terrain, signage, sharedVoxelMat) {
  const propGroup = new THREE.Group();

  const mountTexPlane = (x, y, z, w, h, rotY, tex, frameCol = PALETTE.SKY) => {
    b.box(x, y - h * 0.5 - 0.15, z, w + 0.4, h + 0.4, 0.3, frameCol, MAT.PAINT);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex })
    );
    m.position.set(x + Math.sin(rotY) * 0.2, y, z + Math.cos(rotY) * 0.2);
    m.rotation.y = rotY;
    propGroup.add(m);
    return m;
  };

  // ============================================================================
  // 1. ENTRANCE PLAZA, GRAND GATE, TWIN SERVICE BUILDINGS & MAP BOARD (§4)
  // ============================================================================
  buildEntranceAndPlaza(b, transBuilder, mountTexPlane, signage);

  // ============================================================================
  // 2. SUPER WAVE POOL BACKDROP, BEACH UMBRELLAS, LOUNGERS & CABANAS (§5, §9)
  // ============================================================================
  const { waveBeaconMesh } = buildWavePoolAndBeachProps(b, mountTexPlane, signage, propGroup);

  // ============================================================================
  // 3. KIDS WATER CASTLE, GIANT TIPPING BUCKET & WADING POOL SCULPTURES (§8)
  // ============================================================================
  const { giantBucketPivot, waterwheels, kidsSlideCurves } = buildKidsWaterZone(
    b,
    mountTexPlane,
    signage,
    sharedVoxelMat,
    propGroup
  );

  // ============================================================================
  // 4. ACTIVITY POOL (LILY PADS, CLIMBING WALL, HOOPS) & HOT SPRINGS (§9)
  // ============================================================================
  buildActivityAndHotSprings(b, transBuilder, mountTexPlane, signage);

  // ============================================================================
  // 5. FOOD & SOUVENIR STREET (6 GIANT-PROP SHOPS, TERRACE, ICE CREAM TRUCK) (§10)
  // ============================================================================
  buildFoodStreet(b, transBuilder);

  // ============================================================================
  // 6. TROPICAL PALMS, SHRUBS, PERIMETER & EXTERIOR BAY ENVIRONMENT (§11, §12, §14)
  // ============================================================================
  const { bayVessels, cloudClusters } = buildLandscapingAndExterior(b, terrain, sharedVoxelMat, propGroup);

  return {
    propGroup,
    waveBeaconMesh,
    giantBucketPivot,
    waterwheels,
    kidsSlideCurves,
    bayVessels,
    cloudClusters,
  };
}

function buildEntranceAndPlaza(b, transB, mountTexPlane, signage) {
  const y0 = 2.0;
  // Grand Main Gate Portal Arch spanning X in [-18, +18] at Z = 108 (§4)
  for (const sx of [-1, 1]) {
    b.box(sx * 16.0, y0, 108.0, 4.5, 9.0, 4.0, PALETTE.WHITE, MAT.PAINT);
    b.box(sx * 16.0, y0 + 2.0, 108.0, 4.75, 1.0, 4.25, PALETTE.SKY, MAT.PAINT);
    b.box(sx * 9.0, y0, 108.0, 2.0, 8.5, 2.5, PALETTE.WHITE_SOFT, MAT.PAINT);
  }
  // Sweeping Sky-Blue & White Cantilevered Gate Roof
  b.box(0, y0 + 8.5, 108.0, 40.0, 1.5, 6.0, PALETTE.WHITE, MAT.PAINT);
  b.box(0, y0 + 10.0, 108.0, 42.5, 1.0, 7.5, PALETTE.SKY, MAT.PAINT);
  b.box(0, y0 + 11.0, 108.0, 26.0, 0.75, 4.5, PALETTE.WHITE, MAT.PAINT);

  // Giant Sculpted Sun-Ring Crown Emblem above Gate + 「晴空水上乐园」 Banner
  for (let a = 0; a < 36; a++) {
    const th = (a / 36) * Math.PI * 2;
    b.box(Math.cos(th) * 3.0, y0 + 14.5 + Math.sin(th) * 3.0, 108.0, 0.75, 0.75, 0.75, PALETTE.LEMON, MAT.PAINT);
  }
  // Front & back main gate banners
  mountTexPlane(0, y0 + 9.6, 111.2, 15.0, 3.75, 0, signage.gateTexture, PALETTE.SKY);
  mountTexPlane(0, y0 + 9.6, 104.8, 15.0, 3.75, Math.PI, signage.gateTexture, PALETTE.SKY);

  // Flanking Ticket Booths (售票亭) & 8 Turnstile Gates (闸机)
  for (const sx of [-1, 1]) {
    const tx = sx * 24.5;
    b.box(tx, y0, 108.0, 5.5, 3.75, 4.5, PALETTE.WHITE, MAT.PAINT);
    b.box(tx, y0 + 3.75, 108.0, 6.5, 0.75, 5.5, sx < 0 ? PALETTE.SKY : PALETTE.LEMON, MAT.PAINT);
    transB.box(tx, y0 + 1.25, 110.2, 3.5, 1.75, 0.25, PALETTE.GLASS_TINT, MAT.PAINT);
  }
  for (let g = -3; g <= 3; g++) {
    if (g === 0) continue;
    b.box(g * 2.1, y0, 108.0, 0.375, 1.125, 1.75, PALETTE.WHITE, MAT.MICRO, { micro: true });
    b.box(g * 2.1, y0 + 1.125, 108.0, 0.375, 0.125, 1.75, PALETTE.SKY, MAT.MICRO, { micro: true });
    b.box(g * 2.1 + 0.6, y0 + 0.625, 108.0, 0.75, 0.125, 0.125, PALETTE.CORAL, MAT.MICRO, { micro: true });
  }

  // Central Plaza Fountain Ring Nozzles at (0, 2.0, 82)
  b.steppedCylinder(0, 1.75, 82, 2.5, 0.5, PALETTE.WHITE, MAT.TILE);
  b.steppedCylinder(0, 2.25, 82, 1.25, 0.5, PALETTE.SKY, MAT.TILE);

  // Large Park Directory Map Board (大型乐园地图牌) & Directional Signposts (§4)
  b.box(17.5, y0, 68.0, 0.5, 2.2, 0.5, PALETTE.WHITE, MAT.PAINT);
  b.box(22.5, y0, 68.0, 0.5, 2.2, 0.5, PALETTE.WHITE, MAT.PAINT);
  mountTexPlane(20.0, y0 + 3.6, 68.0, 6.6, 4.4, -0.25, signage.mapTexture, PALETTE.SKY);

  // Plaza Benches & Colorful Micro-Voxel Flowerbeds around Fountain
  for (let a = 0; a < 6; a++) {
    const ang = (a / 6) * Math.PI * 2 + 0.52;
    const fx = Math.cos(ang) * 14.5;
    const fz = 82.0 + Math.sin(ang) * 14.5;
    b.box(fx, y0, fz, 3.5, 0.5, 2.0, PALETTE.WHITE, MAT.TILE);
    b.box(fx, y0 + 0.5, fz, 3.0, 0.25, 1.5, PALETTE.GRASS_SUN, MAT.FOLIAGE);
    const flowerCols = [PALETTE.SAKURA, PALETTE.LEMON, PALETTE.SKY_LIGHT, PALETTE.LAVENDER];
    for (let fl = -3; fl <= 3; fl++) {
      b.box(fx + fl * 0.375, y0 + 0.75, fz + ((fl & 1) ? 0.25 : -0.25), 0.25, 0.25, 0.25, flowerCols[Math.abs(fl) % 4], MAT.MICRO, { micro: true });
    }
    // Bench beside flowerbed
    const bx = Math.cos(ang + 0.26) * 14.5;
    const bz = 82.0 + Math.sin(ang + 0.26) * 14.5;
    b.box(bx, y0 + 0.375, bz, 2.25, 0.125, 0.625, PALETTE.WOOD, MAT.WOOD, { micro: true });
    b.box(bx - 0.85, y0, bz, 0.25, 0.375, 0.5, PALETTE.WHITE, MAT.MICRO, { micro: true });
    b.box(bx + 0.85, y0, bz, 0.25, 0.375, 0.5, PALETTE.WHITE, MAT.MICRO, { micro: true });
  }

  // Twin 2-Story Service Buildings flanking Plaza (§4)
  // West: Locker & Changing Building (-38, 2.0, 84); East: Visitor Center & Tube Rental (+38, 2.0, 84)
  for (const side of [-1, 1]) {
    const bx = side * 38.0;
    const bz = 84.0;
    const accent = side < 0 ? PALETTE.SKY : PALETTE.LEMON;
    // Ground floor & 2nd floor clean white architectural masses
    b.box(bx, y0, bz, 13.0, 4.5, 24.0, PALETTE.WHITE, MAT.PAINT);
    b.box(bx, y0 + 4.5, bz, 13.5, 0.5, 24.5, accent, MAT.PAINT);
    b.box(bx, y0 + 5.0, bz, 12.5, 4.25, 23.0, PALETTE.WHITE_SOFT, MAT.PAINT);
    b.box(bx, y0 + 9.25, bz, 14.0, 0.75, 25.0, PALETTE.SKY, MAT.PAINT);

    // Large Glass Windows & Sun-Shading Horizontal Louvers (大玻璃窗与遮阳百叶) facing the plaza
    const faceX = bx - side * 6.45;
    for (let w = -2; w <= 2; w++) {
      const wz = bz + w * 4.2;
      transB.box(faceX, y0 + 1.0, wz, 0.25, 2.5, 2.8, PALETTE.GLASS_TINT, MAT.PAINT);
      transB.box(bx - side * 6.2, y0 + 5.75, wz, 0.25, 2.4, 2.8, PALETTE.GLASS_TINT, MAT.PAINT);
      // White louvers
      for (let lv = 0; lv < 4; lv++) {
        b.box(faceX - side * 0.35, y0 + 6.0 + lv * 0.55, wz, 0.5, 0.125, 3.0, PALETTE.WHITE, MAT.MICRO, { micro: true });
      }
    }
    // Entry porch canopy
    b.box(bx - side * 7.8, y0 + 3.5, bz, 3.0, 0.35, 8.0, accent, MAT.PAINT);

    // Large Rooftop Identification Sign & Icon
    const rotY = side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    mountTexPlane(
      bx - side * 5.0,
      y0 + 11.4,
      bz,
      5.2,
      2.2,
      rotY,
      side < 0 ? signage.badges.locker : signage.badges.rental,
       PALETTE.SKY
    );

    if (side > 0) {
      // Giant Rooftop Swim-Ring Emblem + stacks of colorful rental tubes outside East Rental Building!
      b.steppedCylinder(bx, y0 + 10.0, bz - 6.0, 2.2, 0.75, PALETTE.LEMON, MAT.SLIDE, { innerRadius: 1.0 });
      const tubeCols = [PALETTE.SKY, PALETTE.SAKURA, PALETTE.LEMON, PALETTE.MINT];
      for (let stack = 0; stack < 4; stack++) {
        for (let k = 0; k < 5; k++) {
          b.steppedCylinder(bx - 8.2, y0 + k * 0.35, bz - 6.0 + stack * 2.2, 0.75, 0.3, tubeCols[(stack + k) % 4], MAT.SLIDE, { innerRadius: 0.35 });
        }
      }
    }
  }
}

function buildWavePoolAndBeachProps(b, mountTexPlane, signage, propGroup) {
  // 1. Tall Wave Machine Backdrop Building at (0, 0.5, -31.5) (§5)
  b.box(0, 0.5, -31.5, 42.0, 10.5, 5.0, PALETTE.WHITE, MAT.PAINT);
  b.box(0, 9.5, -31.5, 43.0, 1.5, 5.5, PALETTE.SKY, MAT.PAINT);
  b.box(-19.5, 0.5, -30.5, 3.0, 11.5, 4.0, PALETTE.SKY_LIGHT, MAT.PAINT);
  b.box(19.5, 0.5, -30.5, 3.0, 11.5, 4.0, PALETTE.SKY_LIGHT, MAT.PAINT);

  // Huge Sun-Ring Emblem on left side of backdrop & Live Wave Countdown Screen on center-right!
  for (let a = 0; a < 32; a++) {
    const th = (a / 32) * Math.PI * 2;
    b.box(-10.5 + Math.cos(th) * 2.8, 5.8 + Math.sin(th) * 2.8, -28.9, 0.75, 0.75, 0.5, PALETTE.LEMON, MAT.PAINT);
  }
  mountTexPlane(7.5, 5.8, -28.85, 10.5, 4.0, 0, signage.waveScreenTexture, PALETTE.SKY);

  // Wave Launch Beacon Light Bar above Countdown Screen (§17.2: lights up when countdown hits 0!)
  const waveBeaconMesh = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.65, 0.75),
    new THREE.MeshBasicMaterial({ color: 0x26486b })
  );
  waveBeaconMesh.position.set(7.5, 8.6, -28.8);
  propGroup.add(waveBeaconMesh);

  // Festive String of Colorful Triangular Bunting Flags along Wave Machine Roof (§5, §17.1)
  const flagCols = [PALETTE.CORAL, PALETTE.LEMON, PALETTE.MINT, PALETTE.SKY, PALETTE.SAKURA];
  for (let i = 0; i < 24; i++) {
    const fx = -20.0 + i * 1.74;
    const fCol = flagCols[i % flagCols.length];
    b.box(fx, 11.25, -29.0, 0.75, 0.75, 0.25, fCol, MAT.CLOTH);
    b.box(fx, 10.75, -29.0, 0.375, 0.5, 0.25, fCol, MAT.CLOTH, { micro: true });
  }

  // 2. Partition Buoy Lines floating across the Wave Pool (§5)
  for (const bz of [-15.0, -5.0, 5.0]) {
    const t = (bz + 28.0) / 43.5;
    const halfW = 25.0 + t * 25.0;
    for (let bx = -halfW + 1.5; bx <= halfW - 1.5; bx += 2.0) {
      const bCol = (Math.round(bx * 0.5) & 1) === 0 ? PALETTE.CORAL : PALETTE.WHITE;
      b.box(bx, 0.125, bz, 0.375, 0.25, 0.375, bCol, MAT.MICRO, { micro: true });
    }
  }

  // 3. Rhythmic Rows of Beach Umbrellas & Voxel Sun Loungers on the Creamy White Sandy Beach (§5, §13)
  const umbPalette = [PALETTE.SKY, PALETTE.LEMON, PALETTE.SAKURA, PALETTE.MINT];
  let umbIdx = 0;
  for (let row = 0; row < 3; row++) {
    const uz = 22.0 + row * 6.5;
    for (let ux = -42.0; ux <= 42.0; ux += 7.0) {
      // Leave central axial walkway from Grand Bridge to Wave Pool open (§2.4)!
      if (Math.abs(ux) < 6.5) continue;
      const uCol = umbPalette[(umbIdx++) % umbPalette.length];
      buildBeachUmbrella(b, ux, 0.5, uz, uCol);
      buildSunLounger(b, ux - 1.5, 0.5, uz - 0.3, uCol);
      buildSunLounger(b, ux + 1.5, 0.5, uz - 0.3, uCol);
    }
  }

  // 4. Lifeguard High Chairs (救生员高台) flanking the Beach & Pools (§5, §9)
  buildLifeguardStand(b, -49.0, 0.5, 20.0, PALETTE.CORAL);
  buildLifeguardStand(b, 49.0, 0.5, 20.0, PALETTE.SKY);
  buildLifeguardStand(b, -70.0, 0.5, 16.0, PALETTE.MINT);

  // 5. Private Cabanas with Fluttering White Curtains flanking Wave Pool & Beach (§5, §9)
  const cabCols = [PALETTE.SKY, PALETTE.MINT, PALETTE.SAKURA_SOFT, PALETTE.LEMON];
  for (let i = 0; i < 5; i++) {
    const cz = -18.0 + i * 7.8;
    buildPrivateCabana(b, -57.5, 0.5, cz, cabCols[i % 4]);
    buildPrivateCabana(b, 57.5, 0.5, cz, cabCols[(i + 2) % 4]);
  }

  return { waveBeaconMesh };
}

function buildBeachUmbrella(b, x, y0, z, canopyCol) {
  b.box(x, y0, z, 0.125, 2.5, 0.125, PALETTE.WHITE, MAT.MICRO, { micro: true });
  b.steppedDome(x, y0 + 2.35, z, 1.85, 0.75, canopyCol, MAT.CLOTH, { stripeColor: PALETTE.WHITE });
}

function buildSunLounger(b, x, y0, z, towelCol) {
  b.box(x, y0, z, 0.875, 0.25, 1.875, PALETTE.WHITE, MAT.PAINT, { micro: true });
  b.box(x, y0 + 0.25, z + 0.65, 0.875, 0.375, 0.5, PALETTE.WHITE, MAT.PAINT, { micro: true });
  b.box(x, y0 + 0.25, z - 0.25, 0.625, 0.125, 1.0, towelCol, MAT.MICRO, { micro: true });
}

function buildLifeguardStand(b, x, y0, z, umbrellaCol) {
  for (const sx of [-0.75, 0.75]) {
    for (const sz of [-0.75, 0.75]) {
      b.box(x + sx, y0, z + sz, 0.25, 2.75, 0.25, PALETTE.WHITE, MAT.PAINT);
    }
  }
  b.box(x, y0 + 2.75, z, 2.0, 0.25, 2.0, PALETTE.WOOD_LIGHT, MAT.WOOD);
  b.box(x, y0 + 3.0, z + 0.5, 1.25, 1.0, 0.25, PALETTE.WHITE, MAT.PAINT);
  b.staircase(x, y0, z + 2.0, x, y0 + 2.75, z + 0.85, 1.0, PALETTE.WHITE, null, MAT.PAINT);
  buildBeachUmbrella(b, x + 0.5, y0 + 2.75, z + 0.5, umbrellaCol);
}

function buildPrivateCabana(b, x, y0, z, roofCol) {
  // Timber floor deck
  b.box(x, y0, z, 4.5, 0.25, 4.5, PALETTE.WOOD, MAT.WOOD);
  // 4 wood corner posts & fluttering white curtains (白色帘幔)
  for (const sx of [-1.85, 1.85]) {
    for (const sz of [-1.85, 1.85]) {
      b.box(x + sx, y0 + 0.25, z + sz, 0.25, 2.75, 0.25, PALETTE.WOOD_DARK, MAT.WOOD);
      b.box(x + sx * 0.88, y0 + 0.5, z + sz * 0.88, 0.5, 2.35, 0.25, PALETTE.WHITE, MAT.CLOTH);
    }
  }
  // Stepped pastel pyramidal roof
  b.box(x, y0 + 3.0, z, 5.0, 0.35, 5.0, roofCol, MAT.PAINT);
  b.box(x, y0 + 3.35, z, 3.5, 0.35, 3.5, PALETTE.WHITE, MAT.PAINT);
  b.box(x, y0 + 3.7, z, 1.75, 0.35, 1.75, roofCol, MAT.PAINT);

  // Two loungers & small table inside
  buildSunLounger(b, x - 1.0, y0 + 0.25, z, roofCol);
  buildSunLounger(b, x + 1.0, y0 + 0.25, z, roofCol);
  b.box(x, y0 + 0.25, z + 0.2, 0.625, 0.5, 0.625, PALETTE.WOOD_LIGHT, MAT.WOOD, { micro: true });
}

function buildKidsWaterZone(b, mountTexPlane, signage, sharedVoxelMat, propGroup) {
  const cx = -98.0;
  const cz = 82.0;
  const poolFloor = 1.5;

  // 5-Level Multi-Platform Kids Splash Fortress / Water Castle (§8)
  const decks = [
    { x: cx - 5.5, z: cz - 3.0, y: 3.75, w: 5.0, c: PALETTE.SKY },
    { x: cx + 5.5, z: cz - 2.5, y: 4.75, w: 5.0, c: PALETTE.MINT },
    { x: cx - 4.0, z: cz + 4.5, y: 6.00, w: 4.5, c: PALETTE.LEMON },
    { x: cx + 4.5, z: cz + 4.0, y: 7.25, w: 4.5, c: PALETTE.SAKURA },
    { x: cx,       z: cz,       y: 9.25, w: 6.0, c: PALETTE.SKY },
  ];

  for (const dk of decks) {
    // Colorful corner columns
    const hw = dk.w * 0.45;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.box(dk.x + sx * hw, poolFloor, dk.z + sz * hw, 0.5, dk.y + 3.25 - poolFloor, 0.5, dk.c, MAT.PAINT);
      }
    }
    // Wood platform & pastel safety railings
    b.box(dk.x, dk.y - 0.25, dk.z, dk.w, 0.25, dk.w, PALETTE.WOOD_LIGHT, MAT.WOOD);
    b.box(dk.x, dk.y, dk.z + hw, dk.w, 0.75, 0.25, dk.c, MAT.PAINT);
    b.box(dk.x, dk.y, dk.z - hw, dk.w, 0.75, 0.25, dk.c, MAT.PAINT);

    // Pitched pastel cottage roof over side towers (central tower supports Giant Bucket!)
    if (dk.y < 9.0) {
      for (let r = 0; r < 5; r++) {
        const rw = dk.w + 1.0 - r * 0.9;
        b.box(dk.x, dk.y + 3.0 + r * 0.35, dk.z, rw, 0.35, rw, r % 2 === 0 ? dk.c : PALETTE.WHITE, MAT.PAINT);
      }
    }
  }

  // Rope-Net Suspension Bridges connecting the castle towers (网桥)
  b.beam3D(cx - 3.0, 4.0, cz - 3.0, cx + 3.0, 4.75, cz - 2.5, 1.5, PALETTE.WOOD, MAT.WOOD);
  b.beam3D(cx - 2.0, 6.25, cz + 4.5, cx + 2.2, 7.25, cz + 4.0, 1.5, PALETTE.WOOD, MAT.WOOD);
  b.beam3D(cx + 4.5, 7.25, cz + 2.0, cx + 2.0, 9.25, cz, 1.5, PALETTE.WOOD, MAT.WOOD);

  // Kids Water Guns mounted on lower platforms
  for (const gx of [cx - 5.5, cx + 5.5]) {
    b.beam3D(gx, 4.5, cz - 0.5, gx, 4.9, cz + 0.8, 0.25, PALETTE.LEMON, MAT.SLIDE);
  }

  // 3 Mini Kids Slides + 1 Short Spiral Kids Slide curving into the shallow pool!
  const kidsSlideCurves = [
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx - 5.5, 3.75, cz - 5.2),
      new THREE.Vector3(cx - 5.5, 2.6,  cz - 8.5),
      new THREE.Vector3(cx - 5.5, 1.95, cz - 11.5),
    ]),
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx + 5.5, 4.75, cz - 4.8),
      new THREE.Vector3(cx + 7.5, 3.1,  cz - 8.5),
      new THREE.Vector3(cx + 8.5, 1.95, cz - 12.0),
    ]),
    // Short Spiral Slide from Level 3
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx - 6.0, 6.0,  cz + 4.5),
      new THREE.Vector3(cx - 9.5, 4.8,  cz + 7.5),
      new THREE.Vector3(cx - 7.5, 3.4,  cz + 10.5),
      new THREE.Vector3(cx - 4.5, 2.0,  cz + 9.5),
    ]),
  ];
  const ksCols = [PALETTE.LEMON, PALETTE.SAKURA, PALETTE.MINT];
  for (let k = 0; k < kidsSlideCurves.length; k++) {
    const kc = kidsSlideCurves[k];
    for (let s = 0; s <= 28; s++) {
      const p = kc.getPoint(s / 28);
      b.box(p.x, p.y - 0.25, p.z, 1.25, 0.5, 1.25, ksCols[k], MAT.SLIDE);
    }
  }

  // 2 Animated Spinning Voxel Waterwheels on Castle Sides (§8, §17.1)
  const waterwheels = [];
  for (const side of [-1, 1]) {
    const wb = new VoxelBatchBuilder();
    wb.steppedCylinder(0, -0.25, 0, 0.4, 0.5, PALETTE.WHITE, MAT.PAINT);
    for (let p = 0; p < 8; p++) {
      const ang = (p / 8) * Math.PI * 2;
      wb.beam3D(0, 0, 0, Math.cos(ang) * 1.4, Math.sin(ang) * 1.4, 0, 0.25, p % 2 === 0 ? PALETTE.SKY : PALETTE.LEMON, MAT.SLIDE);
    }
    const wm = new THREE.Mesh(wb.buildGeometry(), sharedVoxelMat);
    wm.position.set(cx + side * 3.6, 6.8, cz - 0.2);
    propGroup.add(wm);
    waterwheels.push(wm);
  }

  // Giant Tipping Water Bucket A-Frame & Pivoting Voxel Bucket atop Castle (Y = 14.2m) (§8, §17.2)
  b.box(cx - 2.25, 9.25, cz, 0.75, 5.5, 0.75, PALETTE.WHITE, MAT.PAINT);
  b.box(cx + 2.25, 9.25, cz, 0.75, 5.5, 0.75, PALETTE.WHITE, MAT.PAINT);
  b.box(cx, 14.5, cz, 5.25, 0.5, 0.5, PALETTE.CORAL, MAT.PAINT);
  // Overhead water filler pipe pouring into bucket
  b.box(cx + 2.25, 14.75, cz, 0.5, 2.0, 0.5, PALETTE.SKY, MAT.SLIDE);
  b.box(cx + 1.1, 16.5, cz, 2.5, 0.5, 0.5, PALETTE.SKY, MAT.SLIDE);

  const bucketBuilder = new VoxelBatchBuilder();
  // Hollow stepped voxel bucket centered around its pivot axle (0, 0, 0)
  for (let h = -1.75; h <= 1.5; h += 0.25) {
    const r = 1.45 + ((h + 1.75) / 3.25) * 0.55;
    const stripe = (Math.round((h + 1.75) * 2) % 3 === 0) ? PALETTE.LEMON : PALETTE.SKY;
    bucketBuilder.steppedCylinder(0, h, 0, r, 0.25, stripe, MAT.SLIDE, {
      innerRadius: h > -1.5 ? r - 0.3 : 0,
    });
  }
  const giantBucketPivot = new THREE.Mesh(bucketBuilder.buildGeometry(), sharedVoxelMat);
  giantBucketPivot.position.set(cx, 13.8, cz);
  propGroup.add(giantBucketPivot);

  mountTexPlane(cx, 11.2, cz + 3.2, 3.4, 1.35, 0, signage.badges.castle, PALETTE.SAKURA);

  // Mushroom & Flower Spray Umbrellas in Shallow Wading Pool (§8)
  const mushSpots = [
    [cx - 12.5, cz - 7.0, PALETTE.CORAL],
    [cx + 12.5, cz - 6.0, PALETTE.SKY],
    [cx + 11.0, cz + 8.5, PALETTE.LEMON],
    [cx - 12.0, cz + 7.5, PALETTE.SAKURA],
  ];
  for (const [mx, mz, mCol] of mushSpots) {
    b.steppedCylinder(mx, poolFloor, mz, 0.35, 2.6, PALETTE.WHITE, MAT.PAINT);
    b.steppedDome(mx, poolFloor + 2.4, mz, 1.8, 0.9, mCol, MAT.SLIDE, { stripeColor: PALETTE.WHITE });
  }

  // Cute Voxel Animal Water Sculptures: Blue Dolphin, Yellow Duckling, Mint Sea Turtle (§8)
  // Yellow Duckling at (cx, cz + 12.5)
  b.box(cx, 1.85, cz + 12.5, 1.5, 1.0, 2.0, PALETTE.LEMON, MAT.SLIDE);
  b.box(cx, 2.75, cz + 13.2, 1.0, 1.0, 1.0, PALETTE.LEMON, MAT.SLIDE);
  b.box(cx, 3.0, cz + 13.9, 0.75, 0.25, 0.5, PALETTE.APRICOT, MAT.SLIDE);
  // Blue Dolphin at (cx - 6.5, cz + 13.0)
  b.beam3D(cx - 6.5, 1.85, cz + 12.0, cx - 6.5, 3.2, cz + 13.5, 0.9, PALETTE.SKY, MAT.SLIDE);
  b.box(cx - 6.5, 3.1, cz + 14.1, 0.5, 0.35, 0.75, PALETTE.SKY_LIGHT, MAT.SLIDE);
  // Mint Sea Turtle at (cx + 6.5, cz + 12.5)
  b.steppedDome(cx + 6.5, 1.85, cz + 12.5, 1.25, 0.75, PALETTE.MINT, MAT.SLIDE);
  b.box(cx + 6.5, 2.0, cz + 13.9, 0.6, 0.5, 0.6, PALETTE.GRASS_SUN, MAT.SLIDE);

  // Shade Pergolas & Benches along East Edge of Kids Zone bordering Entrance Plaza (§8)
  for (let pz = 70; pz <= 94; pz += 8) {
    b.box(-62.0, 2.0, pz, 4.0, 3.25, 0.25, PALETTE.WHITE, MAT.PAINT);
    b.box(-62.0, 5.25, pz, 4.5, 0.25, 5.5, PALETTE.SKY_LIGHT, MAT.CLOTH);
    b.box(-62.0, 2.0, pz, 1.0, 0.5, 2.5, PALETTE.WOOD, MAT.WOOD);
  }

  return { giantBucketPivot, waterwheels, kidsSlideCurves };
}

function buildActivityAndHotSprings(b, transB, mountTexPlane, signage) {
  // 1. Activity Pool (-104..-72, +2..+28) (§9)
  // Lotus-Leaf Float Walk (浮板跳跳: chain of 8 green lily-pad floats across pool at Z = 10)
  for (let i = 0; i < 8; i++) {
    const lx = -101.0 + i * 3.7;
    const lz = 10.0 + ((i & 1) ? 0.45 : -0.45);
    b.steppedCylinder(lx, 0.12, lz, 1.25, 0.25, PALETTE.GRASS_SUN, MAT.SLIDE);
    b.steppedCylinder(lx, 0.37, lz, 0.45, 0.125, PALETTE.MINT_SOFT, MAT.MICRO, { micro: true });
  }
  // Overhead Climbing Cargo Rope Net (头顶攀爬绳网) spanning above the Lily Pads
  b.box(-104.8, 0.5, 10.0, 0.75, 4.25, 3.5, PALETTE.WHITE, MAT.PAINT);
  b.box(-71.2, 0.5, 10.0, 0.75, 4.25, 3.5, PALETTE.WHITE, MAT.PAINT);
  b.box(-88.0, 4.5, 8.4, 34.0, 0.25, 0.25, PALETTE.SKY, MAT.PAINT);
  b.box(-88.0, 4.5, 11.6, 34.0, 0.25, 0.25, PALETTE.SKY, MAT.PAINT);
  for (let rx = -103.0; rx <= -73.0; rx += 1.5) {
    b.box(rx, 4.375, 10.0, 0.125, 0.125, 3.25, PALETTE.WHITE_WARM, MAT.MICRO, { micro: true });
  }
  for (const rz of [9.0, 10.0, 11.0]) {
    b.box(-88.0, 4.375, rz, 32.0, 0.125, 0.125, PALETTE.WHITE_WARM, MAT.MICRO, { micro: true });
  }

  // Overhanging Poolside Climbing & Diving Wall (攀岩跳水墙) at West Edge (-104.5, Z = 20)
  for (let h = 0; h < 22; h++) {
    const wy = 0.5 + h * 0.25;
    const leanX = -105.0 + h * 0.08; // leans out over the deep pool water!
    b.box(leanX, wy, 20.0, 0.5, 0.25, 8.5, PALETTE.WHITE_SOFT, MAT.ROCK);
    if (h > 3 && h % 2 === 0) {
      const holdCols = [PALETTE.CORAL, PALETTE.LEMON, PALETTE.SKY, PALETTE.MINT];
      const hz = 16.5 + ((h * 3) % 7);
      b.box(leanX + 0.3, wy, hz, 0.25, 0.25, 0.25, holdCols[h % 4], MAT.MICRO, { micro: true });
    }
  }

  // Two Water Basketball Hoops (两个水中篮球架)
  for (const [hz, dir] of [[1.6, 1], [28.4, -1]]) {
    b.box(-82.0, 0.5, hz, 0.35, 2.5, 0.35, PALETTE.WHITE, MAT.PAINT);
    transB.box(-82.0, 2.35, hz + dir * 0.6, 1.75, 1.25, 0.125, PALETTE.GLASS_TINT, MAT.PAINT, { micro: true });
    b.steppedCylinder(-82.0, 2.5, hz + dir * 1.0, 0.38, 0.125, PALETTE.APRICOT, MAT.MICRO, { micro: true, innerRadius: 0.24 });
  }

  // 2. Hot Springs Semi-Private Oasis & First-Aid / Drinking Station (§9)
  mountTexPlane(-72.0, 2.4, -8.0, 3.2, 1.25, Math.PI * 0.25, signage.badges.spa, PALETTE.MINT);
  for (let i = 0; i < 6; i++) {
    buildSunLounger(b, -104.0 + i * 2.5, 0.5, -29.0, i % 2 === 0 ? PALETTE.MINT : PALETTE.SKY_LIGHT);
  }
  // Timber privacy screen
  b.box(-103.5, 0.5, -18.0, 0.25, 2.25, 14.0, PALETTE.WOOD, MAT.WOOD);

  // First-Aid Kiosk (急救站) & Drinking Fountain (饮水点) at (-68, 0.5, -2)
  b.box(-67.5, 0.5, -2.0, 3.5, 3.0, 3.5, PALETTE.WHITE, MAT.PAINT);
  b.box(-67.5, 3.5, -2.0, 4.0, 0.5, 4.0, PALETTE.SKY, MAT.PAINT);
  // Crisp cross emblem
  b.box(-65.7, 2.0, -2.0, 0.125, 1.0, 0.375, PALETTE.CORAL, MAT.MICRO, { micro: true });
  b.box(-65.7, 2.375, -2.0, 0.125, 0.375, 1.0, PALETTE.CORAL, MAT.MICRO, { micro: true });
  // Drinking water fountain pedestal nearby
  b.steppedCylinder(-65.0, 0.5, 2.0, 0.375, 0.875, PALETTE.WHITE, MAT.MICRO, { micro: true });
  b.steppedCylinder(-65.0, 1.375, 2.0, 0.5, 0.125, PALETTE.SKY_LIGHT, MAT.MICRO, { micro: true });
}

function buildFoodStreet(b, transB) {
  const y0 = 2.0;
  // 6 Charming Voxel Shops with Striped Awnings & Giant Exaggerated Rooftop Props (§10)
  const shops = [
    { x: 74,  z: 98, face: 1,  col: PALETTE.SAKURA,  type: 'icecream' },
    { x: 90,  z: 98, face: 1,  col: PALETTE.SKY,     type: 'shavedice' },
    { x: 106, z: 98, face: 1,  col: PALETTE.LEMON,   type: 'juice' },
    { x: 122, z: 98, face: 1,  col: PALETTE.APRICOT, type: 'burger' },
    { x: 104, z: 76, face: -1, col: PALETTE.CORAL,   type: 'bbq' },
    { x: 120, z: 76, face: -1, col: PALETTE.MINT,    type: 'souvenir' },
  ];

  for (const sh of shops) {
    // Clean white shop box + pastel cornice + striped awning + counter
    b.box(sh.x, y0, sh.z, 11.0, 4.75, 8.5, PALETTE.WHITE, MAT.PAINT);
    b.box(sh.x, y0 + 4.75, sh.z, 11.5, 0.75, 9.0, sh.col, MAT.PAINT);
    const frontZ = sh.z - sh.face * 4.3;
    // Serving counter & window
    b.box(sh.x, y0, frontZ - sh.face * 0.6, 7.5, 1.1, 1.0, sh.col, MAT.PAINT);
    transB.box(sh.x, y0 + 1.25, frontZ, 7.0, 2.0, 0.25, PALETTE.GLASS_TINT, MAT.PAINT);
    // Striped pastel awning
    for (let st = -4; st <= 4; st++) {
      const aCol = (st & 1) === 0 ? sh.col : PALETTE.WHITE;
      b.box(sh.x + st * 1.0, y0 + 3.5, frontZ - sh.face * 1.2, 1.0, 0.35, 2.4, aCol, MAT.CLOTH);
    }

    const ry = y0 + 5.5;
    if (sh.type === 'icecream') {
      // Giant Rooftop Voxel Soft-Serve Ice Cream Cone!
      for (let i = 0; i < 8; i++) {
        b.steppedCylinder(sh.x, ry + i * 0.35, sh.z, 0.35 + i * 0.16, 0.35, PALETTE.WOOD, MAT.WOOD);
      }
      b.steppedDome(sh.x, ry + 2.8, sh.z, 1.85, 1.5, PALETTE.SAKURA_SOFT, MAT.PAINT);
      b.steppedDome(sh.x, ry + 3.9, sh.z, 1.15, 1.2, PALETTE.WHITE, MAT.PAINT);
    } else if (sh.type === 'shavedice') {
      // Giant Rainbow Shaved-Ice Bowl & Spoon!
      b.steppedCylinder(sh.x, ry, sh.z, 2.1, 1.0, PALETTE.SKY, MAT.PAINT);
      b.steppedDome(sh.x, ry + 1.0, sh.z, 1.9, 1.75, PALETTE.CYAN_ICE, MAT.PAINT, { stripeColor: PALETTE.SAKURA });
      b.steppedDome(sh.x, ry + 2.6, sh.z, 0.45, 0.45, PALETTE.CORAL, MAT.SLIDE);
      b.beam3D(sh.x + 1.0, ry + 1.5, sh.z, sh.x + 2.4, ry + 3.3, sh.z, 0.35, PALETTE.LEMON, MAT.PAINT);
    } else if (sh.type === 'juice') {
      // Giant Juice Cup with Striped Straw & Lemon Slice!
      b.steppedCylinder(sh.x, ry, sh.z, 1.6, 3.25, PALETTE.LEMON, MAT.SLIDE);
      b.steppedCylinder(sh.x, ry + 3.25, sh.z, 1.8, 0.35, PALETTE.WHITE, MAT.PAINT);
      b.beam3D(sh.x + 0.3, ry + 3.5, sh.z, sh.x + 1.3, ry + 5.3, sh.z, 0.35, PALETTE.CORAL, MAT.SLIDE);
      b.steppedCylinder(sh.x - 1.5, ry + 3.1, sh.z + 0.5, 0.85, 0.25, PALETTE.APRICOT, MAT.SLIDE);
    } else if (sh.type === 'burger') {
      // Giant Voxel Cheeseburger!
      b.steppedCylinder(sh.x, ry, sh.z, 2.1, 0.65, PALETTE.WOOD, MAT.WOOD);
      b.steppedCylinder(sh.x, ry + 0.65, sh.z, 2.2, 0.6, PALETTE.WOOD_DARK, MAT.ROCK);
      b.box(sh.x, ry + 1.25, sh.z, 3.8, 0.25, 3.8, PALETTE.LEMON, MAT.PAINT);
      b.steppedCylinder(sh.x, ry + 1.5, sh.z, 2.15, 0.35, PALETTE.GRASS_SUN, MAT.FOLIAGE);
      b.steppedDome(sh.x, ry + 1.85, sh.z, 2.1, 1.15, PALETTE.WOOD, MAT.WOOD);
    } else if (sh.type === 'bbq') {
      // Giant BBQ Grill & Skewers!
      b.box(sh.x, ry, sh.z, 3.8, 1.0, 2.2, PALETTE.NAVY_DARK, MAT.PAINT);
      for (let sk = -1; sk <= 1; sk++) {
        b.beam3D(sh.x - 2.2, ry + 1.3, sh.z + sk * 0.65, sh.x + 2.2, ry + 1.3, sh.z + sk * 0.65, 0.125, PALETTE.WOOD_LIGHT, MAT.MICRO, { micro: true });
        b.box(sh.x - 0.8, ry + 1.05, sh.z + sk * 0.65, 0.75, 0.65, 0.5, PALETTE.CORAL, MAT.PAINT);
        b.box(sh.x + 0.2, ry + 1.05, sh.z + sk * 0.65, 0.65, 0.65, 0.5, PALETTE.LEMON, MAT.PAINT);
        b.box(sh.x + 1.1, ry + 1.05, sh.z + sk * 0.65, 0.75, 0.65, 0.5, PALETTE.GRASS_SUN, MAT.PAINT);
      }
    } else {
      // Souvenir Shop: Giant Stacked Swim Rings & Sun Hat!
      b.steppedCylinder(sh.x, ry, sh.z, 2.1, 0.65, PALETTE.SKY, MAT.SLIDE, { innerRadius: 0.9 });
      b.steppedCylinder(sh.x, ry + 0.65, sh.z, 1.85, 0.65, PALETTE.SAKURA, MAT.SLIDE, { innerRadius: 0.8 });
      b.steppedCylinder(sh.x, ry + 1.3, sh.z, 2.2, 0.25, PALETTE.SAND_WARM, MAT.WOOD);
      b.steppedDome(sh.x, ry + 1.55, sh.z, 1.2, 0.95, PALETTE.LEMON_SOFT, MAT.WOOD);
    }
  }

  // Pool-View Umbrella Dining Terrace overlooking the Wave Pool (X in [64..92], Z in [61..71]) (§10)
  const terraceCols = [PALETTE.LEMON, PALETTE.SKY, PALETTE.SAKURA, PALETTE.MINT];
  let tc = 0;
  for (let tx = 66; tx <= 90; tx += 8) {
    for (let tz = 63; tz <= 69; tz += 6) {
      const col = terraceCols[(tc++) % 4];
      b.steppedCylinder(tx, y0, tz, 1.1, 0.75, PALETTE.WHITE, MAT.PAINT);
      buildBeachUmbrella(b, tx, y0 + 0.75, tz, col);
      for (const [ox, oz] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.5]]) {
        b.box(tx + ox, y0, tz + oz, 0.5, 0.5, 0.5, PALETTE.WHITE_SOFT, MAT.PAINT);
      }
    }
  }

  // Parked Pastel Ice Cream Truck (停在路边的冰淇淋车) at (63.5, 2.0, 86.0) (§10)
  const vx = 63.5;
  const vz = 86.0;
  b.box(vx, y0 + 0.5, vz, 3.0, 2.75, 6.25, PALETTE.MINT_SOFT, MAT.PAINT);
  b.box(vx, y0 + 1.75, vz, 3.1, 1.5, 6.3, PALETTE.WHITE, MAT.PAINT);
  b.box(vx, y0 + 3.25, vz, 2.8, 0.35, 5.8, PALETTE.SAKURA, MAT.PAINT);
  transB.box(vx, y0 + 1.85, vz - 3.15, 2.5, 1.1, 0.25, PALETTE.GLASS_TINT, MAT.PAINT);
  // 4 wheels
  for (const wx of [-1.45, 1.45]) {
    for (const wz of [-1.9, 1.9]) {
      b.box(vx + wx, y0, vz + wz, 0.35, 0.85, 0.85, PALETTE.NAVY_DARK, MAT.PAINT);
    }
  }
  // Serving awning & mini roof cone
  b.box(vx + 1.85, y0 + 2.75, vz + 0.4, 1.0, 0.25, 3.2, PALETTE.SAKURA, MAT.CLOTH);
  b.steppedDome(vx, y0 + 3.6, vz, 0.75, 0.95, PALETTE.LEMON, MAT.PAINT);
}

function buildPalmTree(b, x, y0, z, height = 8.5, leanX = 0.6, leanZ = 0.4) {
  // Curved stepped 0.25m voxel trunk
  const topX = x + leanX;
  const topY = y0 + height;
  const topZ = z + leanZ;
  const segs = Math.ceil(height / 0.5);
  for (let i = 0; i <= segs; i++) {
    const f = i / segs;
    const curve = Math.sin(f * Math.PI * 0.5);
    const tx = x + leanX * curve * curve;
    const tz = z + leanZ * curve * curve;
    const ty = y0 + height * f;
    const w = 0.75 - f * 0.25;
    b.box(tx, ty, tz, w, 0.6, w, (i & 1) ? PALETTE.TRUNK : PALETTE.TRUNK_DARK, MAT.WOOD);
  }
  // Coconuts under crown
  b.box(topX, topY - 0.35, topZ, 0.75, 0.5, 0.75, PALETTE.WOOD_DARK, MAT.WOOD);

  // Layered voxel palm frond clusters (yellow-green sunlit tops -> emerald lower fronds, MAT.FOLIAGE wind sway!)
  const frondDirs = 7;
  for (let d = 0; d < frondDirs; d++) {
    const ang = (d / frondDirs) * Math.PI * 2 + (x * 0.37);
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    for (let step = 1; step <= 5; step++) {
      const dist = step * 0.72;
      const drop = (step <= 2) ? (step * 0.22) : (0.44 - (step - 2) * 0.45);
      const col = step <= 2 ? PALETTE.LEAF_BRIGHT : (step <= 4 ? PALETTE.LEAF_MID : PALETTE.LEAF_DEEP);
      b.box(topX + dx * dist, topY + drop, topZ + dz * dist, 1.0, 0.35, 1.0, col, MAT.FOLIAGE);
    }
  }
  b.box(topX, topY + 0.5, topZ, 1.5, 0.6, 1.5, PALETTE.LEAF_BRIGHT, MAT.FOLIAGE);
}

function buildLandscapingAndExterior(b, terrain, sharedVoxelMat, propGroup) {
  // 1. Avenues of Tropical Palms inside the Park (§11)
  const palmCoords = [];
  // Entrance Plaza & Front Promenade palms
  for (const px of [-48, -28, -16, 16, 28, 48]) {
    palmCoords.push([px, 102], [px, 64]);
  }
  // Beach flank & cabana palms
  for (let pz = -22; pz <= 38; pz += 12) {
    palmCoords.push([-62, pz], [62, pz]);
  }
  // Tropical Shade Lazy River Stretch (East curve:两岸热带植物绿荫河道 §6)
  for (let a = -26; a <= 34; a += 6.5) {
    palmCoords.push([115, a], [129, a]);
  }
  // West Lagoon & Hot Springs oasis palms
  for (let a = -28; a <= 32; a += 10) {
    palmCoords.push([-115, a], [-129, a]);
  }
  // Outer Perimeter Coconut Grove framing the 340x240m park (§11)
  for (let px = -160; px <= 160; px += 18) {
    palmCoords.push([px, -110], [px, 114]);
  }
  for (let pz = -96; pz <= 98; pz += 18) {
    palmCoords.push([-160, pz], [156, pz]);
  }

  for (let i = 0; i < palmCoords.length; i++) {
    const [px, pz] = palmCoords[i];
    const gy = terrain.getHeightAtWorld(px, pz);
    if (gy < 0.2) continue;
    const h = 7.5 + ((i * 17) % 5) * 0.85;
    const lx = Math.cos(i * 1.9) * 0.9;
    const lz = Math.sin(i * 2.3) * 0.9;
    buildPalmTree(b, px, gy, pz, h, lx, lz);
  }

  // Slide Mountain Shrubs, Ferns & Blooming Tropical Clusters (§11)
  for (let i = 0; i < 120; i++) {
    const mx = -142 + ((i * 53) % 284);
    const mz = -104 + ((i * 29) % 48);
    // Avoid tower pads
    if (Math.hypot(mx, mz + 88) < 14 || Math.hypot(mx + 88, mz + 82) < 12 || Math.hypot(mx - 88, mz + 80) < 12) continue;
    const my = terrain.getHeightAtWorld(mx, mz);
    if (my < 1.5) continue;
    const sCol = (i % 3 === 0) ? PALETTE.LEAF_BRIGHT : ((i % 3 === 1) ? PALETTE.LEAF_MID : PALETTE.LEAF_DEEP);
    b.steppedDome(mx, my, mz, 1.25 + (i % 3) * 0.35, 1.0 + (i % 2) * 0.35, sCol, MAT.FOLIAGE);
    if (i % 4 === 0) {
      const fCol = (i % 8 === 0) ? PALETTE.SAKURA : PALETTE.LEMON;
      b.box(mx, my + 1.0, mz, 0.375, 0.375, 0.375, fCol, MAT.MICRO, { micro: true });
    }
  }

  // Low White Perimeter Voxel Fence around Park Boundary (§11)
  for (let x = -166; x <= 166; x += 4) {
    if (Math.abs(x) < 22) continue; // Gate opening!
    b.box(x, 2.0, 117.5, 4.0, 0.25, 0.25, PALETTE.WHITE, MAT.PAINT);
    b.box(x, 2.6, 117.5, 4.0, 0.25, 0.25, PALETTE.WHITE, MAT.PAINT);
    b.box(x, 2.0, 117.5, 0.35, 1.0, 0.35, PALETTE.SKY_LIGHT, MAT.PAINT);
  }

  // 2. Front Tree-Lined Approach Boulevard outside Main Gate (Z = 120..270) (§12)
  b.box(0, -1.0, 195.0, 340.0, 1.5, 150.0, PALETTE.GRASS, MAT.FOLIAGE);
  b.box(0, 0.5, 195.0, 28.0, 0.25, 150.0, PALETTE.TILE_CREAM, MAT.TILE);
  b.box(0, 0.75, 195.0, 2.0, 0.25, 146.0, PALETTE.GRASS_SUN, MAT.FOLIAGE);
  for (let bz = 128; bz <= 252; bz += 16) {
    buildPalmTree(b, -17.5, 0.5, bz, 8.5, -0.6, 0.3);
    buildPalmTree(b, 17.5, 0.5, bz, 8.5, 0.6, 0.3);
  }

  // 3. Distant Green Mountain Ridge on Far Left (X in [-430, -175], Z in [-250, +240]) (§12)
  b.box(-305, -2.0, -10, 265, 2.5, 520, PALETTE.GRASS, MAT.FOLIAGE);
  const hills = [
    [-255, -120, 72, 28],
    [-275, -35,  84, 34],
    [-245,  55,  68, 25],
    [-295,  130, 78, 30],
    [-335, -75,  96, 42],
  ];
  for (const [hx, hz, hr, hh] of hills) {
    for (let layer = 0; layer < 8; layer++) {
      const f = layer / 8;
      const lr = hr * (1.0 - f * 0.78);
      b.box(hx, 0.5 + layer * (hh / 8), hz, lr * 1.4, hh / 8 + 0.25, lr * 1.8, layer > 4 ? PALETTE.LEAF_BRIGHT : PALETTE.LEAF_DEEP, MAT.FOLIAGE);
    }
  }

  // 4. Distant Coastal City Skyline on Back-Right Horizon (X in [250..560], Z in [-480..-190]) (§12)
  b.box(410, -1.5, -340, 340, 2.5, 310, PALETTE.SAND_WARM, MAT.SAND);
  for (let t = 0; t < 24; t++) {
    const tx = 265 + ((t * 47) % 270);
    const tz = -455 + ((t * 61) % 235);
    const tw = 12 + (t % 4) * 4;
    const th = 22 + ((t * 19) % 52);
    const tCol = (t % 3 === 0) ? PALETTE.WHITE : ((t % 3 === 1) ? PALETTE.WHITE_SOFT : PALETTE.CYAN_ICE);
    b.box(tx, 1.0, tz, tw, th, tw, tCol, MAT.PAINT);
    b.box(tx, 1.0 + th, tz, tw * 0.7, 3.0, tw * 0.7, PALETTE.SKY_LIGHT, MAT.PAINT);
  }

  // 5. Animated Sailboats & Grand Cruise Ship gliding on the Ocean Bay (§12, §17.1)
  const bayVessels = [];
  for (let s = 0; s < 4; s++) {
    const sb = new VoxelBatchBuilder();
    sb.box(0, 0, 0, 2.5, 1.0, 6.5, PALETTE.WHITE, MAT.PAINT);
    sb.box(0, 1.0, 0, 0.25, 7.5, 0.25, PALETTE.WHITE, MAT.PAINT);
    // Triangular stepped voxel sail
    for (let h = 0; h < 10; h++) {
      const sl = 4.0 * (1.0 - h / 11);
      sb.box(0, 1.5 + h * 0.65, -sl * 0.3, 0.25, 0.65, sl, h === 1 ? PALETTE.SKY : PALETTE.WHITE, MAT.CLOTH);
    }
    const sm = new THREE.Mesh(sb.buildGeometry(), sharedVoxelMat);
    const basePos = new THREE.Vector3(
      s < 2 ? (-40 + s * 130) : (235 + (s - 2) * 55),
      -0.25,
      s < 2 ? (-195 - s * 45) : (-85 + (s - 2) * 110)
    );
    sm.position.copy(basePos);
    propGroup.add(sm);
    bayVessels.push({ mesh: sm, basePos, speed: 1.4 + s * 0.35, dir: s < 2 ? new THREE.Vector3(1, 0, 0.15) : new THREE.Vector3(0.1, 0, -1), span: 120 });
  }

  // 1 Grand Multi-Deck White & Sky-Blue Cruise Ship offshore!
  const cb = new VoxelBatchBuilder();
  cb.box(0, 0, 0, 11.0, 5.0, 44.0, PALETTE.WHITE, MAT.PAINT);
  cb.box(0, 2.5, 0, 11.2, 1.0, 44.5, PALETTE.SKY, MAT.PAINT);
  cb.box(0, 5.0, -2.0, 9.5, 4.0, 34.0, PALETTE.WHITE_SOFT, MAT.PAINT);
  cb.box(0, 9.0, -3.0, 7.5, 3.0, 24.0, PALETTE.WHITE, MAT.PAINT);
  cb.box(0, 12.0, -4.0, 3.0, 4.5, 5.0, PALETTE.SKY, MAT.PAINT);
  cb.box(0, 15.5, -4.0, 3.2, 1.0, 5.2, PALETTE.LEMON, MAT.PAINT);
  const cruiseMesh = new THREE.Mesh(cb.buildGeometry(), sharedVoxelMat);
  const cruiseBase = new THREE.Vector3(240, -0.3, -245);
  cruiseMesh.position.copy(cruiseBase);
  cruiseMesh.rotation.y = Math.PI * 0.38;
  propGroup.add(cruiseMesh);
  bayVessels.push({ mesh: cruiseMesh, basePos: cruiseBase, speed: 1.1, dir: new THREE.Vector3(-0.85, 0, -0.35), span: 180 });

  // 6. Towering Summer Anime 3D Cumulus Cloud Clusters around the Horizon (§14, §17.1)
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: sharedVoxelMat.uniforms.uSunDir,
    },
    vertexShader: `
      varying vec3 vN;
      varying float vLocalY;
      void main() {
        vN = normalize(mat3(modelMatrix) * normal);
        vLocalY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      varying vec3 vN;
      varying float vLocalY;
      void main() {
        float sunLit = smoothstep(-0.25, 0.65, dot(normalize(vN), normalize(uSunDir)));
        float flatBase = smoothstep(-2.0, 8.0, vLocalY);
        // Pure white sunlit tops, soft pale sky-grey flat bases, golden-white sunlit rim!
        vec3 baseShadow = vec3(0.76, 0.87, 0.98);
        vec3 topBright  = vec3(1.00, 1.00, 1.00);
        vec3 col = mix(baseShadow, topBright, clamp(sunLit * 0.65 + flatBase * 0.45, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.96);
      }
    `,
    transparent: true,
    depthWrite: true,
  });

  const cloudClusters = [];
  const cloudAngles = [-2.6, -2.05, -1.45, -0.85, -0.25, 0.35, 1.15, 2.1, 2.85];
  for (let c = 0; c < cloudAngles.length; c++) {
    const ang = cloudAngles[c];
    const dist = 580 + (c % 3) * 75;
    const cbld = new VoxelBatchBuilder();
    // Flat bottom cumulus base + towering billowing voxel domes
    const puffs = [
      [0, 0, 0, 38, 18],
      [-26, 0, 6, 26, 14],
      [28, 0, -4, 28, 15],
      [-10, 12, 2, 28, 24],
      [14, 14, -2, 24, 22],
      [2, 26, 0, 20, 20],
    ];
    for (const [px, py, pz, pr, ph] of puffs) {
      // Coarse 4m cloud voxel blocks for crisp anime cumulus silhouette at 600m distance
      for (let layer = 0; layer < 5; layer++) {
        const f = layer / 5;
        const w = pr * Math.sqrt(Math.max(0.15, 1 - f * f)) * 1.65;
        cbld.box(px, py + layer * (ph / 5), pz, w, ph / 5 + 0.5, w * 0.72, PALETTE.WHITE, MAT.PAINT);
      }
    }
    const cm = new THREE.Mesh(cbld.buildGeometry(), cloudMat);
    const cx = Math.sin(ang) * dist;
    const cz = -Math.cos(ang) * dist;
    const cy = 95 + (c % 3) * 22;
    cm.position.set(cx, cy, cz);
    cm.lookAt(0, cy, 0);
    propGroup.add(cm);
    cloudClusters.push({ mesh: cm, baseAngle: ang, dist, y: cy, speed: 0.0022 + (c % 3) * 0.0006 });
  }

  return { bayVessels, cloudClusters };
}
