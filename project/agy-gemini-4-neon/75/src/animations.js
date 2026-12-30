import * as THREE from 'three';
import { DIORAMA, PALETTE, createRNG, getStreamCenterX } from './config.js';
import { TOON_UNIFORMS } from './toonMaterials.js';

/**
 * Deterministic animation engine driven solely by simulation time `t` (seconds)
 * and current `cameraPos` (for gentle camera-proximity creature reactions).
 * Guarantees 100% reproducible output for both live 60fps interaction and
 * `window.videoExport.frame(i)` at 3fps or 60fps.
 */
export function createAnimationEngine(scene, textures, systems) {
  const rng = createRNG(13175);
  const {
    sky,
    atelier,
    interior,
    flowerStall,
    pond,
    shrine,
    courtyard,
    foliage,
    creatures,
  } = systems;

  // =========================================================================
  // 1. AIRBORNE FALLING LEAVES (Spinning Maple + Fluttering Ginkgo + Stream Drift!)
  // =========================================================================
  const fallingCount = 72;
  const leafPlaneGeo = new THREE.PlaneGeometry(0.24, 0.24);
  const mapleAirMat = new THREE.MeshBasicMaterial({
    map: textures.mapleLeaf,
    transparent: true,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
  });
  const ginkgoAirMat = new THREE.MeshBasicMaterial({
    map: textures.ginkgoLeaf,
    transparent: true,
    alphaTest: 0.3,
    side: THREE.DoubleSide,
  });

  const mapleCount = 34;
  const ginkgoCount = fallingCount - mapleCount;
  const mapleAirMesh = new THREE.InstancedMesh(leafPlaneGeo, mapleAirMat, mapleCount);
  const ginkgoAirMesh = new THREE.InstancedMesh(leafPlaneGeo, ginkgoAirMat, ginkgoCount);
  mapleAirMesh.frustumCulled = false;
  ginkgoAirMesh.frustumCulled = false;
  scene.add(mapleAirMesh);
  scene.add(ginkgoAirMesh);

  const leafSeeds = [];
  for (let i = 0; i < fallingCount; i++) {
    const isGinkgo = i >= mapleCount;
    const isStreamLeaf = !isGinkgo && i < 6; // 6 leaves drift right along the courtyard stream into the pond!
    const isPondDropper = i >= 6 && i < 14; // 8 leaves land on the Fruit Tart Pond triggering crisp ripples!
    leafSeeds.push({
      isGinkgo,
      isStreamLeaf,
      isPondDropper,
      x0: isGinkgo
        ? DIORAMA.GINKGO_POS.x + (rng() - 0.5) * 6.8
        : isPondDropper
          ? DIORAMA.POND_CENTER_X + (rng() - 0.5) * 5.2
          : (rng() - 0.5) * 20.5,
      z0: isGinkgo
        ? DIORAMA.GINKGO_POS.z + (rng() - 0.5) * 6.8
        : isPondDropper
          ? DIORAMA.POND_CENTER_Z + (rng() - 0.5) * 4.4
          : (rng() - 0.5) * 19.5,
      yTop: isGinkgo ? 7.8 + rng() * 3.8 : 4.6 + rng() * 2.8,
      duration: 6.5 + rng() * 4.5,
      phase: rng() * 12.0,
      scale: 0.72 + rng() * 0.55,
      spinSpeed: 2.2 + rng() * 2.4,
    });
  }

  // =========================================================================
  // 2. CEL-SHADED STEAM & WOODSMOKE PUFFS (Tea, Iron Kettle & Sweet-Potato Pile)
  // =========================================================================
  const makeSteamPuffs = (anchor, count, colorHex, maxH, baseScale) => {
    const puffs = [];
    const geo = new THREE.SphereGeometry(0.08, 7, 6);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
      });
      const m = new THREE.Mesh(geo, mat);
      scene.add(m);
      puffs.push({ mesh: m, mat, anchor: anchor.clone(), phase: i / count, maxH, baseScale });
    }
    return puffs;
  };

  const steamPuffs = [
    ...makeSteamPuffs(interior.steamAnchors.cup1, 5, 0xfcf8f0, 0.58, 0.72),
    ...makeSteamPuffs(interior.steamAnchors.cup2, 5, 0xfcf8f0, 0.52, 0.65),
    ...makeSteamPuffs(interior.steamAnchors.kettle, 7, 0xf7f4ec, 0.88, 1.05),
  ];
  const smokePuffs = makeSteamPuffs(courtyard.smokeAnchor, 12, 0xdfe6ee, 2.35, 1.65);

  // =========================================================================
  // 3. PERIODIC ATMOSPHERIC CYCLES (Wind Gust Wave & Cloud Shadow Sweep)
  // =========================================================================
  // Wind gust wave sweeps from Torii (+X = +12) across courtyard to Atelier (-X = -12)
  // Peaks around t mod 32 in [7.5, 15.5] (so hits nicely at t=8..14s, t=40..46s, t=72..78s!)
  function getGustAt(t, worldX) {
    const cycle = ((t % 32) + 32) % 32;
    const localT = cycle - 7.0;
    if (localT < -1.0 || localT > 10.5) return 0;
    const waveFrontX = 13.5 - localT * 3.1; // Moves steadily right-to-left across the diorama!
    const dist = worldX - waveFrontX;
    const env = Math.exp(-(dist * dist) / 14.5);
    const fadeIn = THREE.MathUtils.smoothstep(localT, -0.5, 1.2);
    const fadeOut = 1.0 - THREE.MathUtils.smoothstep(localT, 7.5, 10.2);
    return env * fadeIn * fadeOut;
  }

  // Cloud shadow sweeps smoothly across the diorama (period = 44s, covering Atelier around t ≈ 27..35s and t ≈ 71..79s!)
  function getCloudState(t) {
    const cycle = ((t % 44) + 44) % 44;
    if (cycle < 22 || cycle > 41) {
      return { x: -34, z: -34, strength: 0 };
    }
    const u = (cycle - 22) / 19; // 0 -> 1 over 19 seconds
    const cx = THREE.MathUtils.lerp(18, -20, u);
    const cz = THREE.MathUtils.lerp(8, -14, u);
    const strength = Math.sin(u * Math.PI);
    return { x: cx, z: cz, strength: Math.pow(strength, 0.85) };
  }

  // Reusable scratch objects (zero per-frame allocations!)
  const dummy = new THREE.Object3D();
  const tmpV = new THREE.Vector3();
  const tmpTarget = new THREE.Vector3();

  // Cat stroll waypoints (two distinct loops: Loop A visits Pond front-left; Loop B visits Engawa & Bonsai side!)
  const catRouteA = [
    creatures.cat.cushionPos.clone(),
    new THREE.Vector3(-7.4, 1.43, -1.55),  // Through open sliding door
    new THREE.Vector3(-7.6, 1.43, 0.25),   // Across polished engawa
    new THREE.Vector3(-7.75, 0.14, 1.95),  // Down front steps onto stepping stone
    new THREE.Vector3(-4.15, 0.14, 4.95),  // Strolling to Fruit Tart Pond bank
    new THREE.Vector3(-3.35, 0.14, 6.25),  // Watching Koi & pawing at leaves!
    new THREE.Vector3(-5.85, 0.14, 3.35),  // Returning toward studio
    new THREE.Vector3(-7.75, 1.43, 0.15),
    creatures.cat.cushionPos.clone(),
  ];
  const catRouteB = [
    creatures.cat.cushionPos.clone(),
    new THREE.Vector3(-6.8, 1.43, -1.55),
    new THREE.Vector3(-4.2, 1.43, -0.3),   // Past Flower Stall to Brass Telescope corner!
    new THREE.Vector3(-3.7, 1.43, -3.2),   // Along right engawa past moon window
    new THREE.Vector3(-4.3, 1.43, -0.2),
    new THREE.Vector3(-7.2, 1.43, -1.5),
    creatures.cat.cushionPos.clone(),
  ];
  const catCurveA = new THREE.CatmullRomCurve3(catRouteA);
  const catCurveB = new THREE.CatmullRomCurve3(catRouteB);

  function update(t, cameraPos) {
    TOON_UNIFORMS.uTime.value = t;

    // -----------------------------------------------------------------------
    // A. CLOUD SHADOW & LIGHTING RESPONSE (Section 13.4)
    // -----------------------------------------------------------------------
    const cloud = getCloudState(t);
    TOON_UNIFORMS.uCloudCenter.value.set(cloud.x, cloud.z);
    TOON_UNIFORMS.uCloudStrength.value = cloud.strength;

    // Compute local cloud darkening right over the Atelier (-7.6, -4.6) and Pond (-0.35, 8.65)
    const atelierCloudDist = Math.hypot((DIORAMA.ORRERY_POS.x - cloud.x) / 14.3, (DIORAMA.ORRERY_POS.z - cloud.z) / 10.1);
    const atelierShade = (1.0 - THREE.MathUtils.smoothstep(atelierCloudDist, 0.42, 1.08)) * cloud.strength;
    const pondCloudDist = Math.hypot((DIORAMA.POND_CENTER_X - cloud.x) / 14.3, (DIORAMA.POND_CENTER_Z - cloud.z) / 10.1);
    const pondShade = (1.0 - THREE.MathUtils.smoothstep(pondCloudDist, 0.42, 1.08)) * cloud.strength;

    // Sunbeams, skylight beam, dust motes & caustics dim gracefully when cloud passes
    sky.rayMat.uniforms.uOpacity.value = 0.22 * (1.0 - cloud.strength * 0.68);
    sky.skylightRayMat.uniforms.uOpacity.value = 0.19 * (1.0 - atelierShade * 0.78);
    sky.dustMat.uniforms.uOpacity.value = 0.78 * (1.0 - cloud.strength * 0.55);
    TOON_UNIFORMS.uWaterCausticsIntensity.value = 0.45 * (1.0 - pondShade * 0.72);
    sky.sunLight.intensity = 2.35 * (1.0 - cloud.strength * 0.24);

    // Drift sky cirrus clouds gently across the sky
    for (const c of sky.clouds) {
      const dx = ((t * c.speed + 40) % 88) - 44;
      c.mesh.position.x = c.basePos.x + dx * 0.4;
    }

    // -----------------------------------------------------------------------
    // B. CELESTIAL ORRERY & PROJECTED CONSTELLATIONS (Section 13.5)
    // Periodic planar alignment flash every 18 seconds (peaks at t mod 18 = 11.5s -> t=11.5, 29.5, 47.5, 65.5, 71.5? Wait let's peak at t mod 18 = 0.5 or 1.5 -> t=73.5s right in Shot 12!)
    // -----------------------------------------------------------------------
    const alignPeriod = 18.0;
    const alignPhase = (((t - 1.5) % alignPeriod) + alignPeriod) % alignPeriod; // Peaks at t = 1.5, 19.5, 37.5, 55.5, 73.5s!
    const distToPeak = Math.min(alignPhase, alignPeriod - alignPhase);
    const alignPull = Math.exp(-(distToPeak * distToPeak) / 1.8); // Smooth convergence toward planar alignment!
    const flashPulse = Math.exp(-(distToPeak * distToPeak) / 0.38);

    for (let i = 0; i < interior.orreryRings.length; i++) {
      const { group, spec } = interior.orreryRings[i];
      const freeX = spec.baseRot[0] + t * spec.speedX;
      const freeY = spec.baseRot[1] + t * spec.speedY;
      const freeZ = spec.baseRot[2] + t * spec.speedX * 0.35;
      // Smoothly pull all 4 rings cleanly into the same horizontal-tilted plane right at alignment peak!
      group.rotation.x = THREE.MathUtils.lerp(freeX, 0.25, alignPull * 0.92);
      group.rotation.y = freeY;
      group.rotation.z = THREE.MathUtils.lerp(freeZ, 0.0, alignPull * 0.92);
    }

    const orreryPulse = 1.0 + 0.12 * Math.sin(t * 1.4) + flashPulse * 0.85;
    interior.planetMat.uniforms.uFlash.value = flashPulse;
    interior.orreryLight.intensity = (1.85 + atelierShade * 1.15) * orreryPulse;
    TOON_UNIFORMS.uOrreryGlow.value = (1.0 + atelierShade * 0.55) * orreryPulse;
    interior.glowHaloSprite.scale.setScalar(1.62 + flashPulse * 0.72 + Math.sin(t * 1.6) * 0.08);
    interior.glowHaloSprite.material.opacity = 0.32 + flashPulse * 0.35 + atelierShade * 0.16;

    // Expanding starlight burst ring right after alignment flash!
    const burstAge = alignPhase;
    const bPosAttr = interior.alignmentBurst.geometry.attributes.position;
    if (burstAge >= 0 && burstAge < 2.4) {
      const r = 0.25 + burstAge * 0.92;
      for (let i = 0; i < interior.burstDirs.length / 3; i++) {
        bPosAttr.setXYZ(i, interior.burstDirs[i * 3] * r, interior.burstDirs[i * 3 + 1] * r, interior.burstDirs[i * 3 + 2] * r);
      }
      bPosAttr.needsUpdate = true;
      interior.alignmentBurst.material.opacity = Math.sin((burstAge / 2.4) * Math.PI) * 0.95;
    } else {
      interior.alignmentBurst.material.opacity = 0;
    }

    // Orbiting mini-planets & drifting motes
    for (const mp of interior.miniPlanets) {
      const a = mp.phase + t * mp.speed;
      mp.mesh.position.set(
        Math.cos(a) * mp.r,
        Math.sin(a) * Math.sin(mp.tilt) * mp.r,
        Math.sin(a) * Math.cos(mp.tilt) * mp.r
      );
    }
    const moteAttr = interior.orreryMotes.geometry.attributes.position;
    for (let i = 0; i < interior.moteBase.length; i++) {
      const [bx, by, bz, ph] = interior.moteBase[i];
      moteAttr.setXYZ(
        i,
        bx + Math.sin(t * 0.8 + ph) * 0.08,
        by + Math.cos(t * 0.65 + ph * 1.3) * 0.08,
        bz + Math.sin(t * 0.72 - ph) * 0.08
      );
    }
    moteAttr.needsUpdate = true;

    // Projected Ceiling & Wall Constellations rotate slowly with rings & brighten vividly when clouds darken the Atelier!
    atelier.constellationMat.uniforms.uAngle.value = t * 0.12;
    atelier.constellationMat.uniforms.uIntensity.value = 0.44 + atelierShade * 0.68 + flashPulse * 0.42;

    // Indoor Paper Lanterns, Andon & Shrine Lanterns warm up noticeably under cloud shadow!
    const lanternBoost = 0.5 + atelierShade * 0.55;
    for (const lm of interior.studioLanternMats) lm.emissiveIntensity = lanternBoost;
    interior.lanternLight.intensity = 0.75 + atelierShade * 0.9;
    const shrineCloudBoost = 0.42 + cloud.strength * 0.42;
    for (const sm of shrine.shrineLanternMats) sm.emissiveIntensity = shrineCloudBoost;
    pond.lanternGlowMat.emissiveIntensity = 0.42 + pondShade * 0.45;

    // -----------------------------------------------------------------------
    // C. CONTINUOUS INDOOR & COURTYARD MICRO-MOTIONS + SEQUENTIAL WIND GUSTS
    // -----------------------------------------------------------------------
    interior.ceilingFan.rotation.y = t * 0.95;
    interior.pendulumPivot.rotation.z = Math.sin(t * 2.8) * 0.24;
    interior.solarMobile.rotation.y = t * 0.26;
    for (let i = 0; i < interior.studioLanterns.length; i++) {
      const lg = interior.studioLanterns[i];
      const gAtStudio = getGustAt(t, -7.2);
      lg.rotation.z = Math.sin(t * 1.1 + i * 1.8) * (0.03 + gAtStudio * 0.07);
    }

    // Wind gust at Torii -> Ema -> Pinwheels -> Pond -> Flower Stall -> Atelier!
    const gustTorii = getGustAt(t, DIORAMA.SANDO_X);
    const gustEma = getGustAt(t, 5.15);
    const gustPond = getGustAt(t, DIORAMA.POND_CENTER_X);
    const gustStall = getGustAt(t, -5.42);
    const gustStudio = getGustAt(t, -8.2);

    // Paper Chochin lanterns, Shide & Omikuji sway first when gust enters from Torii!
    for (const pl of shrine.swayingPaperLanterns) {
      const g = getGustAt(t, DIORAMA.SANDO_X + (pl.xOrder - 3) * 0.5);
      pl.group.rotation.z = Math.sin(t * 1.7 + pl.phase) * (0.06 + g * 0.34) - g * 0.22;
    }
    for (const sh of shrine.swayingShide) {
      sh.group.rotation.z = Math.sin(t * 2.4 + sh.phase) * (0.08 + gustTorii * 0.36);
    }
    for (const em of shrine.swayingEma) {
      em.group.rotation.x = Math.sin(t * 2.6 + em.phase) * (0.04 + gustEma * 0.38);
      em.group.rotation.z = Math.cos(t * 3.1 + em.phase) * (0.02 + gustEma * 0.16);
    }
    for (const om of shrine.swayingOmikuji) {
      om.mesh.rotation.x = Math.sin(t * 3.0 + om.phase) * (0.06 + gustTorii * 0.32);
    }
    for (const fl of shrine.swayingFlags) {
      fl.mesh.rotation.y = Math.sin(t * 2.8 + fl.phase) * (0.18 + gustTorii * 0.42);
    }

    // Pinwheel rack: intermittent breeze spinning + sequential row-by-row acceleration during wind gusts!
    for (const pw of courtyard.pinwheels) {
      const gLocal = getGustAt(t, 4.55 + (pw.order - 3) * 0.28);
      const intermittent = Math.max(0, Math.sin(t * 0.55 + pw.basePhase) - 0.15);
      const spinPhase = t * (0.7 + intermittent * 2.2) + pw.basePhase + gLocal * 10.5;
      pw.pivot.rotation.z = -spinPhase;
    }

    // Canopies & Backlit Pampas Grass bow gracefully along the gust wave!
    for (const c of foliage.swayingCanopies) {
      c.group.rotation.z = Math.sin(t * 0.9 + c.phase) * c.amp - gustPond * 0.045;
    }
    for (const pm of foliage.swayingPampas) {
      const g = getGustAt(t, pm.xPos);
      pm.pivot.rotation.z = pm.baseRotZ + Math.sin(t * 1.9 + pm.phase) * (0.08 + g * 0.16) + g * 0.52;
      pm.pivot.rotation.x = pm.baseRotX + Math.cos(t * 1.5 + pm.phase) * 0.05;
    }

    // Pond water wind ripples & gently bobbing fruit slices!
    pond.waterSurfaceMat.uniforms.uWindGust.value = gustPond;
    for (const ff of pond.floatingFruits) {
      ff.mesh.position.y = ff.baseY + Math.sin(t * 1.55 + ff.phase) * (ff.amp + gustPond * 0.008);
      if (!ff.isStepping) {
        ff.mesh.rotation.z = Math.sin(t * 1.1 + ff.phase) * 0.04;
      }
    }

    // Flower Stall bouquets, dried flower bundles, hanging persimmons & glass wind chime sway!
    for (const bq of flowerStall.swayBouquets) {
      bq.group.rotation.z = Math.sin(t * 1.8 + bq.phase) * (0.03 + gustStall * 0.18);
    }
    for (const db of flowerStall.driedBundles) {
      db.group.rotation.z = Math.sin(t * 1.6 + db.phase) * (0.04 + gustStall * 0.22);
    }
    for (const item of atelier.hangingEaveItems) {
      const g = getGustAt(t, item.group.position.x);
      const mul = item.kind === 'windChime' ? 1.55 : 0.8;
      item.group.rotation.z = Math.sin(t * 2.2 + item.phase) * (0.04 + g * 0.28) * mul;
    }

    // Studio floor sketches lift a corner & study notebook pages flip during the wind gust!
    for (const sk of interior.flutterSketches) {
      const lift = gustStudio * (0.45 + 0.55 * Math.sin(t * 5.2 + sk.phase));
      sk.mesh.rotation.x = -lift * 0.32;
      sk.mesh.position.y = sk.basePosY + lift * 0.04;
    }
    // Notebook page lifts and flips smoothly when gust hits Atelier!
    const flipVal = THREE.MathUtils.clamp(gustStudio * 1.25, 0, 1);
    interior.flipPagePivot.rotation.z = flipVal * Math.PI * 0.88 + Math.sin(t * 1.4) * 0.03;

    // Shishi-odoshi (竹筒水器): 7.5s realistic cycle — slowly fills -> tips down -> strikes rock -> rebounds!
    const shCycle = ((t % 7.5) + 7.5) % 7.5;
    let shAngle = -0.32; // Resting tilted back against stone
    if (shCycle < 5.0) {
      // Gradually tilting slightly as water fills front end
      shAngle = -0.32 + (shCycle / 5.0) * 0.14;
    } else if (shCycle < 5.7) {
      // Tips sharply forward dumping water into stream!
      const u = (shCycle - 5.0) / 0.7;
      shAngle = THREE.MathUtils.lerp(-0.18, 0.54, u * u);
    } else if (shCycle < 6.45) {
      // Swings back cleanly & strikes wet stone!
      const u = (shCycle - 5.7) / 0.75;
      shAngle = THREE.MathUtils.lerp(0.54, -0.32, u * u);
    } else {
      // Crisp wooden bounce off the rock!
      const u = (shCycle - 6.45) / 1.05;
      shAngle = -0.32 + Math.abs(Math.sin(u * Math.PI * 2)) * 0.09 * (1 - u);
    }
    courtyard.shishiPivot.rotation.z = shAngle;

    // -----------------------------------------------------------------------
    // D. STEAM & SWEET-POTATO WOODSMOKE (bends horizontally in wind gusts!)
    // -----------------------------------------------------------------------
    for (const sp of steamPuffs) {
      const u = (t * 0.34 + sp.phase) % 1;
      sp.mesh.position.set(
        sp.anchor.x + Math.sin(u * 6.28 + sp.phase * 12) * 0.055 - gustStudio * u * 0.18,
        sp.anchor.y + u * sp.maxH,
        sp.anchor.z + Math.cos(u * 5.0 + sp.phase * 9) * 0.045
      );
      const sc = sp.baseScale * (0.45 + u * 1.25);
      sp.mesh.scale.setScalar(sc);
      sp.mat.opacity = Math.sin(u * Math.PI) * 0.42;
    }
    const gustSmoke = getGustAt(t, courtyard.smokeAnchor.x);
    for (const sm of smokePuffs) {
      const u = (t * 0.24 + sm.phase) % 1;
      sm.mesh.position.set(
        sm.anchor.x - u * (0.35 + gustSmoke * 2.1) + Math.sin(u * 5.2 + sm.phase * 10) * 0.12,
        sm.anchor.y + u * sm.maxH * (1.0 - gustSmoke * 0.35),
        sm.anchor.z + Math.cos(u * 4.4 + sm.phase * 8) * 0.12
      );
      sm.mesh.scale.setScalar(sm.baseScale * (0.55 + u * 1.65));
      sm.mat.opacity = Math.sin(u * Math.PI) * 0.34;
    }

    // -----------------------------------------------------------------------
    // E. FALLING MAPLE (SPINNING) & GINKGO (FLUTTERING) LEAVES + POND RIPPLES + STREAM DRIFT
    // -----------------------------------------------------------------------
    const gustGinkgo = getGustAt(t, DIORAMA.GINKGO_POS.x);
    let mIdx = 0, gIdx = 0, rippleSlot = 0;

    for (let i = 0; i < leafSeeds.length; i++) {
      const s = leafSeeds[i];
      const u = ((t + s.phase) % s.duration) / s.duration;
      let lx, ly, lz, rx, ry, rz;

      if (s.isStreamLeaf) {
        // Drifts right down the clear stream under the arched bridge and into the Fruit Tart Pond!
        const sz = THREE.MathUtils.lerp(-3.5, 5.2, u);
        lx = getStreamCenterX(sz) + Math.sin(u * 12 + s.phase) * 0.18;
        ly = -0.06 + u * 0.12;
        lz = sz;
        rx = Math.PI / 2;
        ry = t * 0.8 + s.phase;
        rz = 0;
      } else {
        const yBot = s.isPondDropper ? DIORAMA.POND_WATER_Y + 0.02 : 0.08;
        if (u < 0.88) {
          const fu = u / 0.88;
          ly = THREE.MathUtils.lerp(s.yTop, yBot, fu);
          if (s.isGinkgo) {
            // Ginkgo leaves flutter & rock side-to-side like golden fans!
            lx = s.x0 + Math.sin(fu * 11.0 + s.phase) * 0.85 - fu * (0.6 + gustGinkgo * 2.4);
            lz = s.z0 + Math.cos(fu * 7.5 + s.phase) * 0.55;
            rx = Math.sin(fu * 14.0 + s.phase) * 0.85;
            ry = Math.sin(fu * 6.0 + s.phase) * 0.7;
            rz = Math.cos(fu * 11.0 + s.phase) * 0.95;
          } else {
            // Maple leaves spin steadily in tight helicals!
            lx = s.x0 + Math.cos(fu * 8.0 + s.phase) * 0.45 - fu * (0.55 + gustGinkgo * 1.8);
            lz = s.z0 + Math.sin(fu * 8.0 + s.phase) * 0.45;
            rx = 0.75;
            ry = t * s.spinSpeed + s.phase;
            rz = t * s.spinSpeed * 0.65;
          }
        } else {
          // Briefly settles on water/ground before recycling!
          lx = s.x0 - (s.isGinkgo ? 0.6 : 0.55);
          lz = s.z0;
          ly = yBot;
          rx = Math.PI / 2;
          ry = s.phase;
          rz = 0;
          // Trigger deterministic ripple ring on pond surface right when leaf hits water!
          if (s.isPondDropper && rippleSlot < 8) {
            const impactT = t - (u - 0.88) * s.duration;
            pond.rippleUniforms[rippleSlot++].set(lx - DIORAMA.POND_CENTER_X, lz - DIORAMA.POND_CENTER_Z, impactT, 1);
          }
        }
      }

      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(rx, ry, rz);
      // During gust, Ginkgo leaf shower intensifies visibly!
      const showScale = s.isGinkgo && gIdx >= 22 ? s.scale * THREE.MathUtils.clamp(gustGinkgo * 1.4, 0, 1) : s.scale;
      dummy.scale.setScalar(showScale);
      dummy.updateMatrix();
      if (s.isGinkgo) ginkgoAirMesh.setMatrixAt(gIdx++, dummy.matrix);
      else mapleAirMesh.setMatrixAt(mIdx++, dummy.matrix);
    }
    mapleAirMesh.instanceMatrix.needsUpdate = true;
    ginkgoAirMesh.instanceMatrix.needsUpdate = true;

    // -----------------------------------------------------------------------
    // F. LIVING CREATURES & CAMERA-PROXIMITY REACTIONS (Sections 13.6 & 13.7)
    // -----------------------------------------------------------------------
    // 1) Atelier Cat: sleeps on cushion (0..22s, 44..62s, 72..90s), wakes & strolls on alternating routes!
    const cat = creatures.cat;
    const catCycle = ((t % 68) + 68) % 68;
    let catSleeping = true;
    if (catCycle > 18 && catCycle < 42) {
      catSleeping = false;
      const u = (catCycle - 18) / 24;
      const curve = Math.floor(t / 68) % 2 === 0 ? catCurveA : catCurveB;
      curve.getPointAt(u, tmpV);
      curve.getPointAt(Math.min(1, u + 0.015), tmpTarget);
      cat.root.position.copy(tmpV);
      cat.root.lookAt(tmpTarget.x, tmpV.y, tmpTarget.z);
      // Playful paw bat at falling leaves near middle of route A!
      if (u > 0.48 && u < 0.6) {
        cat.rightPaw.rotation.x = -0.9 - Math.sin(t * 9.0) * 0.55;
      } else {
        cat.rightPaw.rotation.x = Math.sin(t * 7.0) * 0.25;
      }
      cat.leftPaw.rotation.x = -Math.sin(t * 7.0) * 0.25;
      cat.tailPivot.rotation.z = Math.sin(t * 3.4) * 0.28;
    } else {
      cat.root.position.copy(cat.cushionPos);
      cat.root.rotation.set(0, 0.55, 0);
      // Gentle breathing while curled up napping
      cat.root.scale.set(1.0 + Math.sin(t * 1.6) * 0.025, 0.92 + Math.sin(t * 1.6) * 0.03, 1.0);
      cat.tailPivot.rotation.z = Math.sin(t * 0.9) * 0.14;
      cat.rightPaw.rotation.x = 0;
      cat.leftPaw.rotation.x = 0;
    }
    if (!catSleeping) cat.root.scale.setScalar(1);

    // Camera proximity reaction: Cat lifts head & gazes curiously toward viewer when camera moves close!
    const distCatCam = cameraPos.distanceTo(cat.root.position);
    if (distCatCam < 5.2) {
      const lookMix = 1.0 - THREE.MathUtils.smoothstep(distCatCam, 2.2, 5.2);
      cat.headPivot.rotation.x = -0.35 * lookMix;
      const localCam = cat.root.worldToLocal(cameraPos.clone());
      cat.headPivot.rotation.y = THREE.MathUtils.clamp(Math.atan2(localCam.x, localCam.z), -0.95, 0.95) * lookMix;
    } else {
      cat.headPivot.rotation.x = catSleeping ? 0.28 : 0.0;
      cat.headPivot.rotation.y = Math.sin(t * 0.6) * 0.1;
    }

    // 2) Inari White Fox: appears serenely under mini-torii, sits quietly, ducks behind pillar when camera nears!
    const fox = creatures.fox;
    const foxCycle = ((t % 36) + 36) % 36;
    // Present for ~24s of every 36s cycle (so clearly visible during Shot 3 at t=15..21s & interactive exploration!)
    const foxPresent = foxCycle > 4 && foxCycle < 28;
    const foxEnter = THREE.MathUtils.smoothstep(foxCycle, 4, 7.5);
    const foxLeave = 1.0 - THREE.MathUtils.smoothstep(foxCycle, 24.5, 28);
    const foxAlpha = foxPresent ? Math.min(foxEnter, foxLeave) : 0;
    const distFoxCam = cameraPos.distanceTo(fox.homePos);
    const foxShyHide = 1.0 - THREE.MathUtils.smoothstep(distFoxCam, 2.5, 5.2);
    // Smoothly slides behind nearest mini torii pillar when camera zooms right up to it!
    fox.root.position.set(
      fox.homePos.x + (1 - foxAlpha) * 1.15 - foxShyHide * 0.58,
      fox.homePos.y,
      fox.homePos.z - (1 - foxAlpha) * 0.75 - foxShyHide * 0.42
    );
    fox.root.scale.setScalar(Math.max(0.001, foxAlpha));
    fox.tailPivot.rotation.z = Math.sin(t * 2.1) * 0.22;

    // 3) Sparrows & Distant Crow: hop/drink at Chozuya, scatter upward during strong wind gusts OR close camera!
    for (const sp of creatures.sparrows) {
      const distSp = cameraPos.distanceTo(sp.homePos);
      const camScare = 1.0 - THREE.MathUtils.smoothstep(distSp, 2.2, 4.2);
      const scare = Math.max(camScare, THREE.MathUtils.clamp(gustTorii * 1.25, 0, 1));
      if (scare > 0.05) {
        // Flutter up and away in a lively arc!
        const flyAngle = sp.phase + t * 2.2;
        sp.group.position.set(
          sp.homePos.x + Math.cos(flyAngle) * scare * 2.8,
          sp.homePos.y + scare * 2.4 + Math.sin(t * 6 + sp.phase) * 0.25,
          sp.homePos.z + Math.sin(flyAngle) * scare * 2.8
        );
        sp.group.rotation.y = -flyAngle;
        const flap = Math.sin(t * 26 + sp.phase) * 0.85;
        sp.wingL.rotation.z = flap;
        sp.wingR.rotation.z = -flap;
      } else {
        // Peaceful hopping / sipping at Chozuya basin
        const hop = Math.max(0, Math.sin(t * 3.8 + sp.phase) - 0.72) * 0.22;
        sp.group.position.set(sp.homePos.x, sp.homePos.y + hop, sp.homePos.z);
        sp.group.rotation.y = Math.sin(t * 0.7 + sp.phase) * 0.6;
        sp.group.rotation.x = sp.isDrinker ? Math.max(0, Math.sin(t * 1.5)) * 0.45 : 0;
        sp.wingL.rotation.z = 0;
        sp.wingR.rotation.z = 0;
      }
    }
    // Distant gliding Crow
    const crowA = t * 0.14;
    creatures.crow.group.position.set(Math.sin(crowA) * 24, 15.5 + Math.cos(crowA * 2) * 1.4, -15 + Math.cos(crowA) * 11);
    creatures.crow.group.rotation.y = Math.atan2(Math.cos(crowA) * 24, -Math.sin(crowA) * 11);
    const cFlap = Math.sin(t * 4.5) * 0.38;
    creatures.crow.wingL.rotation.z = cFlap;
    creatures.crow.wingR.rotation.z = -cFlap;

    // 4) Koi Fish: swim beneath lime slices & visible in front cutaway; scatter outward slightly when camera zooms right over pond!
    const distPondCam = cameraPos.distanceTo(tmpV.set(DIORAMA.POND_CENTER_X, 0, DIORAMA.POND_CENTER_Z));
    const koiScatter = 1.0 - THREE.MathUtils.smoothstep(distPondCam, 3.0, 5.4);
    for (const k of creatures.koiList) {
      const a = k.phase + t * k.speed;
      // Keep cleanly inside pond crust (max R ~ 3.1) and behind front cutaway Z <= 11.75!
      const rad = THREE.MathUtils.clamp(k.orbitR + koiScatter * 0.65, 0.7, 3.1);
      let kx = DIORAMA.POND_CENTER_X + Math.cos(a) * rad;
      let kz = DIORAMA.POND_CENTER_Z + Math.sin(a) * rad * 0.92;
      if (kz > 11.62) kz = 11.62 - (kz - 11.62) * 0.6;
      // Gentle occasional surface rise as if nudging a fallen autumn leaf!
      const nudgeRise = Math.pow(Math.max(0, Math.sin(t * 0.45 + k.phase * 2.0)), 6) * 0.18;
      k.group.position.set(kx, Math.min(-0.1, k.depthY + nudgeRise), kz);
      const tangentX = -Math.sin(a) * k.speed;
      const tangentZ = Math.cos(a) * k.speed;
      k.group.rotation.y = Math.atan2(tangentX, tangentZ);
      k.tailPivot.rotation.y = Math.sin(t * 7.5 + k.phase) * 0.36;
    }

    // 5) Pond Turtle: sunbathes on a lime pad, periodically dives underwater & swims to another lime pad!
    const turt = creatures.turtle;
    const tSafe = Math.max(0, t);
    const tCycle = tSafe % 28;
    const padIdx = Math.floor(tSafe / 28) % turt.pads.length;
    const nextPadIdx = (padIdx + 1) % turt.pads.length;
    if (tCycle < 20) {
      // Sunbathing peacefully on current lime slice
      turt.group.position.copy(turt.pads[padIdx]);
      turt.group.position.y += Math.sin(t * 1.55 + padIdx) * 0.018;
      turt.group.rotation.y = 0.6 + Math.sin(t * 0.4) * 0.15;
    } else {
      // Slides into turquoise water & swims smoothly to the next lime slice!
      const u = (tCycle - 20) / 8;
      turt.group.position.lerpVectors(turt.pads[padIdx], turt.pads[nextPadIdx], u);
      turt.group.position.y -= Math.sin(u * Math.PI) * 0.38;
      turt.group.lookAt(turt.pads[nextPadIdx]);
    }

    // 6) Ceramic-Jar Goldfish circling smoothly inside 大陶缸
    const jarC = creatures.jarGoldfish.center;
    for (const gf of creatures.jarGoldfish.list) {
      const a = gf.phase + t * gf.speed;
      gf.group.position.set(jarC.x + Math.cos(a) * gf.radius, jarC.y, jarC.z + Math.sin(a) * gf.radius);
      gf.group.rotation.y = -a;
    }

    // 7) Red Dragonflies: dart & hover over pond/pampas, periodically perching cleanly on lime slice & shishi-odoshi tip!
    for (const df of creatures.dragonflies) {
      const dCycle = ((t + df.phase * 2.5) % 11) / 11;
      if (dCycle < 0.48) {
        // Perched neatly with occasional subtle wing twitch
        df.group.position.copy(df.perchPos);
        df.group.position.y += Math.sin(t * 1.5 + df.phase) * 0.015;
        df.group.rotation.y = df.phase;
        for (const w of df.wings) w.mesh.rotation.z = 0;
      } else {
        // Crisp darting hover loop over pond & pampas grass!
        const u = (dCycle - 0.48) / 0.52;
        const arc = Math.sin(u * Math.PI);
        const angle = u * Math.PI * 2 + df.phase;
        df.group.position.set(
          df.perchPos.x + Math.sin(angle) * 1.35 * arc,
          df.perchPos.y + 0.55 * arc + Math.sin(u * 12) * 0.08,
          df.perchPos.z + (1 - Math.cos(angle)) * 0.9 * arc
        );
        df.group.rotation.y = angle + Math.PI / 2;
        const buzz = Math.sin(t * 58 + df.phase) * 0.45;
        for (const w of df.wings) w.mesh.rotation.z = buzz * w.side;
      }
    }
  }

  return { update };
}
