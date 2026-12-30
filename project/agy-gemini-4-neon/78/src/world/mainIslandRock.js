import * as THREE from 'three';
import { WORLD, WATERFALL_OUTLETS, clockToAngle } from '../config/layout.js';
import { createRng } from '../core/prng.js';
import {
  buildInvertedRockGeometry,
  buildCrystalCluster,
  buildChainAlongCurve,
  buildPointedArchMesh,
  buildStatue,
  buildLampPost,
} from '../core/geometryHelpers.js';

/**
 * Analytical approximate radius of the main island rock body at elevation y (0..-57),
 * matching buildInvertedRockGeometry so cliff features embed cleanly.
 */
export function getMainRockRadiusAtY(y) {
  const { topRadius, rockBottomY } = WORLD.main;
  const depth = -rockBottomY;
  const t = Math.max(0, Math.min(1, -y / depth));
  if (t < 0.18) {
    return topRadius * (1.0 - Math.pow(Math.max(0, t / 0.18), 2.0) * 0.05);
  }
  return topRadius * 0.95 * Math.pow(Math.max(0, 1.0 - (t - 0.18) / 0.82), 0.78);
}

export function buildMainIslandRock(materials, textures) {
  const group = new THREE.Group();
  const rng = createRng(3031);

  // 1) Monumental Inverted Conical Rock Base (Y = 0 down to -57)
  const wfAngles = WATERFALL_OUTLETS.map((w) => Math.atan2(w.rimPos.z, w.rimPos.x));
  const rockGeo = buildInvertedRockGeometry({
    topRadius: WORLD.main.topRadius,
    depth: -WORLD.main.rockBottomY,
    radialSegments: 80,
    heightSegments: 34,
    seedOffset: 4.2,
    flatTopRim: true,
    waterfallAngles: wfAngles,
  });
  const rockMesh = new THREE.Mesh(rockGeo, materials.rock);
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  group.add(rockMesh);

  // Additional jutting basalt crag buttresses around lower-mid rock for richer silhouette
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    // Keep front Guardian Statue & Ancient Archway sightline completely unobstructed!
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.68) continue;
    const y = -12 - rng() * 24;
    const r = getMainRockRadiusAtY(y) - 3.2;
    const crag = new THREE.Mesh(
      new THREE.DodecahedronGeometry(3.8 + rng() * 3.5, 0),
      materials.rockPlain
    );
    crag.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    crag.scale.set(0.85, 1.7 + rng() * 0.7, 0.8);
    crag.rotation.set((rng() - 0.5) * 0.3, a, (rng() - 0.5) * 0.3);
    crag.castShadow = true;
    crag.receiveShadow = true;
    group.add(crag);
  }

  // 2) Glowing Pale-Blue Bottom Crystal Cluster + 6 Crevice Clusters
  const bottomCrystal = buildCrystalCluster(materials, {
    count: 15,
    maxLen: 18.5,
    radius: 2.15,
    seed: 108,
  });
  bottomCrystal.position.set(0, WORLD.main.rockBottomY + 2.8, 0);
  bottomCrystal.rotation.x = Math.PI; // pointing downward from tip
  group.add(bottomCrystal);

  const crystalHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: textures.softPuff,
      color: 0x76dcff,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  crystalHalo.position.set(0, WORLD.main.rockBottomY - 6.8, 0);
  crystalHalo.scale.set(34, 34, 1);
  group.add(crystalHalo);

  const creviceSpecs = [
    { angle: Math.PI * 0.38, y: -33, len: 6.2 },
    { angle: Math.PI * 0.64, y: -36, len: 5.8 },
    { angle: Math.PI * 0.16, y: -28, len: 5.2 },
    { angle: Math.PI * 0.88, y: -30, len: 5.5 },
    { angle: -Math.PI * 0.25, y: -35, len: 6.0 },
    { angle: -Math.PI * 0.72, y: -32, len: 5.6 },
  ];
  creviceSpecs.forEach((cs, idx) => {
    const r = getMainRockRadiusAtY(cs.y) - 1.5;
    const cl = buildCrystalCluster(materials, {
      count: 6,
      maxLen: cs.len,
      radius: 0.78,
      seed: 300 + idx * 19,
    });
    cl.position.set(Math.cos(cs.angle) * r, cs.y, Math.sin(cs.angle) * r);
    // Point outward & slightly downward from cliff crevice
    const outDir = new THREE.Vector3(Math.cos(cs.angle), -0.58, Math.sin(cs.angle)).normalize();
    cl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), outDir);
    group.add(cl);
  });

  // 3) Two Giant Ancient Anchor Chains hanging from mid-cliff into cloud sea + Gnarled Tree Roots
  const chainSpecs = [
    { angle: Math.PI * 0.59, yStart: -22, swayX: -2.5 }, // Front-left
    { angle: Math.PI * 0.39, yStart: -24, swayX: 2.2 },  // Front-right
  ];
  chainSpecs.forEach((ch, idx) => {
    const rStart = getMainRockRadiusAtY(ch.yStart) - 0.5;
    const sx = Math.cos(ch.angle) * rStart;
    const sz = Math.sin(ch.angle) * rStart;

    // Massive forged iron anchor ring & masonry bracket bolted into cliff
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.8, 3.0), materials.darkStone);
    bracket.position.set(sx, ch.yStart, sz);
    bracket.lookAt(0, ch.yStart, 0);
    group.add(bracket);

    const anchorRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.28, 8, 16), materials.darkIron);
    anchorRing.position.set(Math.cos(ch.angle) * (rStart + 1.1), ch.yStart - 0.5, Math.sin(ch.angle) * (rStart + 1.1));
    anchorRing.lookAt(0, ch.yStart - 0.5, 0);
    group.add(anchorRing);

    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ch.angle) * (rStart + 1.2), ch.yStart - 1.0, Math.sin(ch.angle) * (rStart + 1.2)),
      new THREE.Vector3(sx + ch.swayX * 0.5, ch.yStart - 22, sz + 1.8),
      new THREE.Vector3(sx + ch.swayX, ch.yStart - 45, sz + 0.6),
      new THREE.Vector3(sx + ch.swayX * 1.2, -82, sz - 0.8),
    ]);
    const chainMesh = buildChainAlongCurve({
      curve: chainCurve,
      linkCount: 34,
      linkRadius: 0.92,
      tubeRadius: 0.26,
      material: materials.darkIron,
      closed: false,
    });
    group.add(chainMesh);

    // Gnarled ancient tree roots emerging from upper cliff cracks and coiling tightly around the anchor chain!
    for (let rt = 0; rt < 3; rt++) {
      const rootPts = [];
      const topA = ch.angle + (rt - 1) * 0.08;
      const topY = ch.yStart + 9 + rt * 2.5;
      const topR = getMainRockRadiusAtY(topY) - 1.5;
      rootPts.push(new THREE.Vector3(Math.cos(topA) * topR, topY, Math.sin(topA) * topR));
      rootPts.push(new THREE.Vector3(Math.cos(topA) * (topR + 1.8), ch.yStart + 3.5, Math.sin(topA) * (topR + 1.8)));

      // Spiral around the upper chain links
      for (let k = 0; k <= 8; k++) {
        const f = k / 8;
        const cp = chainCurve.getPointAt(f * 0.42);
        const coilA = f * Math.PI * 3.8 + rt * 2.1 + idx;
        const coilR = 1.15 - f * 0.35;
        rootPts.push(new THREE.Vector3(
          cp.x + Math.cos(coilA) * coilR,
          cp.y,
          cp.z + Math.sin(coilA) * coilR
        ));
      }
      const rootCurve = new THREE.CatmullRomCurve3(rootPts);
      const rootTube = new THREE.Mesh(
        new THREE.TubeGeometry(rootCurve, 28, 0.36 - rt * 0.06, 7, false),
        materials.darkWood
      );
      rootTube.castShadow = true;
      group.add(rootTube);
    }
  });

  // 4) Monumental Guardian Statue Alcove (神像龛) cleanly projecting on the front cliff face (+Z, 6 o'clock)
  {
    const alcoveY = -17.5;
    const alcoveR = getMainRockRadiusAtY(alcoveY) + 3.2;
    const alcoveGroup = new THREE.Group();
    alcoveGroup.position.set(0, alcoveY, alcoveR);

    // Deep recessed dark vaulted chamber backed cleanly into the rock cliff
    const recessBack = new THREE.Mesh(new THREE.BoxGeometry(10.8, 17.5, 7.5), materials.darkStone);
    recessBack.position.set(0, 8.0, -4.4);
    alcoveGroup.add(recessBack);

    // Sculpted flanking Gothic niche piers & pointed canopy arch framing the Guardian Statue
    const frameArch = buildPointedArchMesh({
      width: 9.2,
      height: 15.8,
      thickness: 1.55,
      depth: 3.4,
      material: materials.weatheredStatue,
    });
    frameArch.position.set(0, 0, 0.3);
    alcoveGroup.add(frameArch);

    // Pedestal projecting outward from the cliff
    const ped = new THREE.Mesh(new THREE.BoxGeometry(9.0, 3.2, 6.5), materials.weatheredStatue);
    ped.position.set(0, -1.4, 0.4);
    ped.castShadow = true;
    ped.receiveShadow = true;
    alcoveGroup.add(ped);

    const corbel = new THREE.Mesh(new THREE.ConeGeometry(4.5, 5.4, 4), materials.darkStone);
    corbel.rotation.set(Math.PI, Math.PI / 4, 0);
    corbel.position.set(0, -5.3, 0.2);
    alcoveGroup.add(corbel);

    // Monumental Guardian Statue (variant 0: cloaked sentinel clasping tall staff with both hands!)
    const guardian = buildStatue(materials, { scale: 3.45, variant: 0, weathered: true });
    guardian.position.set(0, 0.2, 1.35);
    alcoveGroup.add(guardian);

    // Moss streaks draped over the alcove cornice & shoulders
    for (let m = 0; m < 6; m++) {
      const mossPatch = new THREE.Mesh(
        new THREE.BoxGeometry(1.1 + (m % 2) * 0.6, 2.2 + (m % 3) * 0.9, 0.4),
        materials.moss
      );
      mossPatch.position.set(-4.2 + m * 1.65, 14.5 - (m % 2) * 1.8, 1.9);
      alcoveGroup.add(mossPatch);
    }

    group.add(alcoveGroup);
  }

  // 5) Ancient Recessed Cliff Archway with Interior Ruined Colonnade (古拱门与残存柱廊)
  {
    const archAngle = Math.PI * 0.70; // Front-left-side cliff face
    const archY = -17.0;
    const archR = getMainRockRadiusAtY(archY) - 1.2;
    const archGroup = new THREE.Group();
    archGroup.position.set(Math.cos(archAngle) * archR, archY, Math.sin(archAngle) * archR);
    archGroup.lookAt(Math.cos(archAngle) * (archR + 20), archY, Math.sin(archAngle) * (archR + 20));

    // Deep dark vaulted tunnel interior
    const caveFloor = new THREE.Mesh(new THREE.BoxGeometry(10, 1.2, 12), materials.darkStone);
    caveFloor.position.set(0, -0.6, -4.0);
    archGroup.add(caveFloor);

    const caveBack = new THREE.Mesh(new THREE.BoxGeometry(10, 11, 1.4), materials.darkIron);
    caveBack.position.set(0, 5.0, -9.8);
    archGroup.add(caveBack);

    const caveRoof = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.6, 12), materials.darkStone);
    caveRoof.position.set(0, 10.2, -4.0);
    archGroup.add(caveRoof);

    // Outer ancient weathered portal arch
    const portal = buildPointedArchMesh({
      width: 7.4,
      height: 9.6,
      thickness: 1.4,
      depth: 2.6,
      material: materials.weatheredStatue,
    });
    archGroup.add(portal);

    // Receding broken ancient colonnade inside the shadowed portal!
    for (let row = 0; row < 3; row++) {
      for (const side of [-2.4, 2.4]) {
        const brokenH = row === 2 && side > 0 ? 4.2 : 8.2;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, brokenH, 10), materials.weatheredStatue);
        col.position.set(side, brokenH * 0.5, -2.5 - row * 2.6);
        archGroup.add(col);
      }
    }

    // Subtle warm ancient brazier glow deep inside the colonnade
    const innerGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textures.softPuff,
        color: 0xffb866,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    innerGlow.position.set(0, 3.2, -6.5);
    innerGlow.scale.set(9, 9, 1);
    archGroup.add(innerGlow);

    group.add(archGroup);
  }

  // 6) Zigzag Carved Stone Cliff Stairs + Suspended Timber Walkways & Platforms (石阶与木栈道)
  {
    const stairGroup = new THREE.Group();
    const waypoints = [
      { angle: Math.PI * 0.65, y: -17.0, type: 'platform' }, // Starts near Ancient Archway
      { angle: Math.PI * 0.58, y: -13.5, type: 'wood' },
      { angle: Math.PI * 0.62, y: -9.5, type: 'platform' },
      { angle: Math.PI * 0.55, y: -5.8, type: 'stone' },
      { angle: Math.PI * 0.59, y: -2.2, type: 'platform' },
    ];

    const toCliffPt = (w) => {
      const r = getMainRockRadiusAtY(w.y) + 1.2;
      return new THREE.Vector3(Math.cos(w.angle) * r, w.y, Math.sin(w.angle) * r);
    };

    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      const pt = toCliffPt(wp);

      if (wp.type === 'platform') {
        const plat = new THREE.Group();
        plat.position.copy(pt);
        plat.lookAt(pt.x * 2, pt.y, pt.z * 2);

        const deck = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.45, 3.4), materials.wood);
        deck.castShadow = true;
        deck.receiveShadow = true;
        plat.add(deck);

        // Timber diagonal support struts braced into the cliff face
        for (const sx of [-1.6, 1.6]) {
          const strut = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.6, 0.28), materials.darkWood);
          strut.position.set(sx, -1.5, -0.5);
          strut.rotation.x = 0.62;
          plat.add(strut);
        }

        // Front wooden railing + warm cliffside lantern
        const rail = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 0.16), materials.darkWood);
        rail.position.set(0, 1.05, 1.55);
        plat.add(rail);
        for (const px of [-1.9, 0, 1.9]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 0.18), materials.darkWood);
          post.position.set(px, 0.55, 1.55);
          plat.add(post);
        }
        const lamp = buildLampPost(materials, 2.2);
        lamp.position.set(1.8, 0.2, 1.3);
        plat.add(lamp);

        stairGroup.add(plat);
      }

      if (i < waypoints.length - 1) {
        const p0 = pt;
        const p1 = toCliffPt(waypoints[i + 1]);
        const steps = 14;
        const useWood = i % 2 === 0;
        const stepMat = useWood ? materials.wood : materials.creamStone;

        for (let s = 0; s < steps; s++) {
          const f = (s + 0.5) / steps;
          const sp = new THREE.Vector3().lerpVectors(p0, p1, f);
          // Hug cliff face outward slightly
          const ang = Math.atan2(sp.z, sp.x);
          const rad = getMainRockRadiusAtY(sp.y) + (useWood ? 1.55 : 0.95);
          sp.x = Math.cos(ang) * rad;
          sp.z = Math.sin(ang) * rad;

          const tread = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.35, 1.5), stepMat);
          tread.position.copy(sp);
          tread.lookAt(p1.x, sp.y, p1.z);
          tread.castShadow = true;
          tread.receiveShadow = true;
          stairGroup.add(tread);

          if (useWood && s % 3 === 0) {
            const brace = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.6, 0.22), materials.darkWood);
            brace.position.set(sp.x * 0.985, sp.y - 1.2, sp.z * 0.985);
            stairGroup.add(brace);
          }
        }
      }
    }
    group.add(stairGroup);
  }

  // 7) Hanging Vine Curtains draping down from upper rock cliff ledges
  const vines = [];
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + (rng() - 0.5) * 0.08;
    const len = 5.5 + rng() * 11.0;
    const r = WORLD.main.topRadius - 0.3;
    const vineGeo = new THREE.PlaneGeometry(0.95 + rng() * 0.8, len, 2, 6);
    vineGeo.translate(0, -len * 0.5, 0);
    const vine = new THREE.Mesh(vineGeo, materials.vineLeaf);
    vine.position.set(Math.cos(a) * r, -0.4, Math.sin(a) * r);
    vine.lookAt(Math.cos(a) * (r + 10), -0.4, Math.sin(a) * (r + 10));
    group.add(vine);
    vines.push({ mesh: vine, phase: rng() * Math.PI * 2, baseRotX: vine.rotation.x });
  }

  // 8) 34 Sharp Angular Faceted Floating Debris Rock Chunks slowly orbiting & bobbing around the rock mass
  const debrisList = [];
  const debrisGeo = new THREE.DodecahedronGeometry(1.0, 0);
  for (let i = 0; i < 34; i++) {
    let a = rng() * Math.PI * 2;
    // Keep front Guardian Statue view corridor clean!
    if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.45) {
      a += 0.95;
    }
    const y = -18 - rng() * 38;
    const rBase = getMainRockRadiusAtY(y) + 10 + rng() * 20;
    const scale = 0.8 + rng() * 2.0;

    const chunk = new THREE.Mesh(debrisGeo, materials.rockPlain);
    chunk.scale.set(scale * (0.7 + rng() * 0.7), scale * (0.55 + rng() * 0.75), scale * (0.7 + rng() * 0.6));
    chunk.castShadow = true;
    chunk.receiveShadow = true;
    group.add(chunk);

    debrisList.push({
      mesh: chunk,
      angle: a,
      orbitSpeed: (rng() > 0.5 ? 1 : -1) * (0.015 + rng() * 0.025),
      radius: rBase,
      baseY: y,
      bobAmp: 0.6 + rng() * 1.2,
      bobFreq: 0.35 + rng() * 0.4,
      rotSpeedX: (rng() - 0.5) * 0.16,
      rotSpeedY: (rng() - 0.5) * 0.22,
      phase: rng() * Math.PI * 2,
    });
  }

  return {
    group,
    crystalHalo,
    debrisList,
    vines,
  };
}
