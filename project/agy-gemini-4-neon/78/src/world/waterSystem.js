import * as THREE from 'three';
import { WORLD, WATERFALL_OUTLETS, clockToAngle, clockToVec3 } from '../config/layout.js';
import { createRng } from '../core/prng.js';

/**
 * Builds a flowing water ribbon mesh along any 3D CatmullRomCurve3.
 */
function buildWaterRibbon(curve, width, segments, material) {
  const pts = curve.getPoints(segments);
  const positions = [];
  const uvs = [];
  const indices = [];
  const up = new THREE.Vector3(0, 1, 0);
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();

  let dist = 0;
  for (let i = 0; i <= segments; i++) {
    const p = pts[i];
    if (i > 0) dist += p.distanceTo(pts[i - 1]);
    curve.getTangentAt(i / segments, tangent).normalize();
    side.crossVectors(tangent, up);
    if (side.lengthSq() < 0.001) side.set(1, 0, 0);
    side.normalize();

    const left = p.clone().addScaledVector(side, -width * 0.5);
    const right = p.clone().addScaledVector(side, width * 0.5);
    positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
    uvs.push(0, dist * 0.14, 1, dist * 0.14);

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}

/**
 * Builds a charming small arched stone footbridge crossing the Lower City Canal.
 */
function buildCanalFootbridge(materials, span = 4.2, width = 2.4) {
  const g = new THREE.Group();
  const steps = 9;
  for (let i = 0; i < steps; i++) {
    const f = i / (steps - 1);
    const x = (f - 0.5) * span;
    const y = Math.sin(f * Math.PI) * 0.95;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(span / steps + 0.15, 0.28, width), materials.creamStone);
    deck.position.set(x, y + 0.14, 0);
    deck.receiveShadow = true;
    g.add(deck);

    for (const sz of [-width * 0.45, width * 0.45]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(span / steps + 0.1, 0.65, 0.22), materials.whiteStone);
      rail.position.set(x, y + 0.58, sz);
      g.add(rail);
    }
  }
  return g;
}

export function buildWaterSystem(materials, textures) {
  const group = new THREE.Group();
  const rng = createRng(7071);
  const mistPuffs = [];

  // 1) Upper Citadel Reservoir behind the Cathedral (主殿后方蓄水池 at (0, 18.8, -23.8))
  // Receives water directly from the Stone Arch Aqueduct!
  const resCenter = WORLD.main.reservoirCenter;
  {
    const resGroup = new THREE.Group();
    resGroup.position.copy(resCenter);

    // Ornate carved stone basin walls & spillway coping
    const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.8, 2.2, 28, 1, true), materials.whiteStone);
    outerRim.position.y = -0.3;
    outerRim.castShadow = true;
    outerRim.receiveShadow = true;
    resGroup.add(outerRim);

    const coping = new THREE.Mesh(new THREE.TorusGeometry(8.2, 0.48, 8, 28), materials.creamStone);
    coping.rotation.x = Math.PI / 2;
    coping.position.y = 0.85;
    resGroup.add(coping);

    const floor = new THREE.Mesh(new THREE.CylinderGeometry(8.0, 8.2, 0.6, 24), materials.darkStone);
    floor.position.y = -1.2;
    resGroup.add(floor);

    // Shimmering animated water surface
    const surface = new THREE.Mesh(new THREE.CircleGeometry(7.9, 28), materials.waterCalm);
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 0.55;
    resGroup.add(surface);

    // Aqueduct receiving sluice fountain arch at back edge of reservoir
    const inletBasin = new THREE.Mesh(new THREE.BoxGeometry(4.2, 3.2, 3.6), materials.whiteStone);
    inletBasin.position.set(-1.5, 1.3, -8.2);
    resGroup.add(inletBasin);

    // Spill cascade pouring from aqueduct mouth into reservoir
    const inletFall = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.4), materials.waterfall);
    inletFall.position.set(-1.5, 1.6, -6.35);
    resGroup.add(inletFall);

    group.add(resGroup);
  }

  // 2) Twin Stepped Cascade Pools descending from Upper Reservoir down both flanks of Cathedral Terrace!
  // Clearly shows water stepping down into turquoise plunge pools & feeding the Lower City Canal
  const cascadeSides = [
    {
      // West / left terrace cascade (toward 9-10 o'clock)
      pools: [
        new THREE.Vector3(-12.5, 16.4, -22.5),
        new THREE.Vector3(-22.5, 12.6, -18.5),
        new THREE.Vector3(-29.2, 8.4, -12.5),
        new THREE.Vector3(-34.2, 5.8, -5.0),
        new THREE.Vector3(-39.5, 2.2, 0.5),
      ],
    },
    {
      // East / right terrace cascade (toward 1-2 o'clock)
      pools: [
        new THREE.Vector3(12.2, 16.4, -22.2),
        new THREE.Vector3(22.2, 12.6, -18.0),
        new THREE.Vector3(29.0, 8.4, -11.8),
        new THREE.Vector3(34.5, 5.6, -4.5),
        new THREE.Vector3(39.5, 2.2, 2.5),
      ],
    },
  ];

  for (const side of cascadeSides) {
    // Feed trough from Reservoir to first pool
    const pStart = resCenter.clone().add(new THREE.Vector3(Math.sign(side.pools[0].x) * 7.5, 0.4, 0.5));
    const fullPts = [pStart, ...side.pools];

    for (let i = 0; i < side.pools.length; i++) {
      const p = side.pools[i];
      const rad = 3.2 + (i % 2) * 0.5;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad + 0.5, 1.5, 18), materials.whiteStone);
      rim.position.set(p.x, p.y - 0.55, p.z);
      rim.castShadow = true;
      rim.receiveShadow = true;
      group.add(rim);

      const poolWater = new THREE.Mesh(new THREE.CircleGeometry(rad - 0.35, 18), materials.waterCalm);
      poolWater.rotation.x = -Math.PI / 2;
      poolWater.position.set(p.x, p.y + 0.25, p.z);
      group.add(poolWater);
    }

    // Continuous water stream & steep stepped cascades linking pool to pool
    for (let i = 0; i < fullPts.length - 1; i++) {
      const a = fullPts[i];
      const b = fullPts[i + 1];
      const mid = new THREE.Vector3().lerpVectors(a, b, 0.5);
      mid.y = Math.max(a.y, b.y) - 0.2;
      const curve = new THREE.CatmullRomCurve3([
        a.clone().add(new THREE.Vector3(0, 0.28, 0)),
        mid,
        b.clone().add(new THREE.Vector3(0, 0.28, 0)),
      ]);
      const stream = buildWaterRibbon(curve, 2.35, 14, materials.waterFast);
      group.add(stream);
    }
  }

  // 3) Lower City Canal (下城水渠 — curving around R = 40.5, Y = 2.05) + 4 Small Stone Arch Footbridges!
  {
    // Left canal arm: from west cascade end (-39.5, 2.1, 0.5) curving around 9h -> 7h -> front-left waterfall (6.85h)
    // Right canal arm: from east cascade end (39.5, 2.1, 2.5) curving around 3h -> 5h -> front-right waterfall (5.25h)
    const buildCanalArm = (hourPoints, bridgeHours) => {
      const pts = hourPoints.map(([h, r]) => clockToVec3(h, r, 2.08));
      const curve = new THREE.CatmullRomCurve3(pts);

      // Stone canal embankments along both sides
      const segs = 36;
      const up = new THREE.Vector3(0, 1, 0);
      const tan = new THREE.Vector3();
      const side = new THREE.Vector3();
      for (let i = 0; i < segs; i++) {
        const t = (i + 0.5) / segs;
        const p = curve.getPointAt(t);
        curve.getTangentAt(t, tan).normalize();
        side.crossVectors(tan, up).normalize();
        const segLen = curve.getLength() / segs + 0.15;

        for (const s of [-1, 1]) {
          const curb = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.55, segLen), materials.whiteStone);
          curb.position.copy(p).addScaledVector(side, s * 1.48);
          curb.position.y = 2.12;
          curb.lookAt(curb.position.clone().add(tan));
          curb.receiveShadow = true;
          group.add(curb);
        }
      }

      const waterMesh = buildWaterRibbon(curve, 2.55, 42, materials.waterFast);
      group.add(waterMesh);

      // Small Stone Arch Footbridges spanning the canal (小石拱桥)
      for (const bh of bridgeHours) {
        const bp = clockToVec3(bh, 40.2, 2.05);
        const br = buildCanalFootbridge(materials, 4.1, 2.3);
        br.position.copy(bp);
        br.lookAt(0, 2.05, 0);
        br.rotation.y += Math.PI / 2;
        group.add(br);
      }
    };

    buildCanalArm(
      [[9.0, 39.8], [8.35, 40.4], [7.65, 40.2], [7.15, 40.8], [6.85, 47.0], [6.85, 56.2]],
      [8.45, 7.55]
    );
    buildCanalArm(
      [[2.9, 39.8], [3.65, 40.4], [4.35, 40.4], [4.9, 41.5], [5.25, 48.0], [5.25, 56.2]],
      [3.55, 4.65]
    );

    // Two direct short spillway channels from the upper cascades to the left (9.0h) & back-right (0.9h) waterfalls
    for (const [h, startR] of [[9.0, 39.5], [0.9, 34.0]]) {
      const cCurve = new THREE.CatmullRomCurve3([
        clockToVec3(h, startR, 2.15),
        clockToVec3(h, 47.5, 2.05),
        clockToVec3(h, 56.3, 1.85),
      ]);
      group.add(buildWaterRibbon(cCurve, 2.8, 16, materials.waterFast));
    }
  }

  // 4) 4 Plunging Cliff Waterfalls into Cloud Sea + Churning Mist + Sunlit Rainbow (瀑布、水雾与彩虹)
  const mistMat = new THREE.SpriteMaterial({
    map: textures.softPuff,
    color: 0xf8f6f2,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });

  WATERFALL_OUTLETS.forEach((wf, idx) => {
    const wfGroup = new THREE.Group();
    wfGroup.position.copy(wf.rimPos);
    wfGroup.lookAt(wf.rimPos.x * 2, wf.rimPos.y, wf.rimPos.z * 2);

    // Carved stone sluice spillway trough projecting from wall rim
    const sluice = new THREE.Mesh(new THREE.BoxGeometry(wf.width + 1.2, 1.2, 3.2), materials.creamStone);
    sluice.position.set(0, -0.5, -0.4);
    wfGroup.add(sluice);

    // Tall curved waterfall curtain dropping 66m down the cliff into the cloud sea
    const fallH = wf.dropDepth;
    const fallGeo = new THREE.PlaneGeometry(wf.width, fallH, 8, 28);
    const fp = fallGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const py = fp.getY(i); // +fallH/2 at top, -fallH/2 at bottom
      const f = (fallH * 0.5 - py) / fallH; // 0 at top, 1 at bottom
      // Parabolic outward arc at crest then widening slightly as water disperses into mist
      const arcOut = Math.sin(Math.min(1, f * 3.5) * Math.PI * 0.5) * 3.8 + f * 2.2;
      const widen = 1.0 + f * 0.72;
      fp.setX(i, fp.getX(i) * widen);
      fp.setZ(i, fp.getZ(i) + arcOut);
    }
    fallGeo.translate(0, -fallH * 0.5, 0.8);
    fallGeo.computeVertexNormals();

    const fallMesh = new THREE.Mesh(fallGeo, materials.waterfall);
    fallMesh.renderOrder = 3;
    wfGroup.add(fallMesh);

    // Churning mist cloud cluster where waterfall hits the cloud sea!
    for (let m = 0; m < 10; m++) {
      const sp = new THREE.Sprite(mistMat.clone());
      const baseScale = 8 + rng() * 9;
      sp.scale.set(baseScale, baseScale * 0.72, 1);
      const localPos = new THREE.Vector3((rng() - 0.5) * 7.5, -fallH + 4.5 + rng() * 9, 5.5 + (rng() - 0.5) * 5.0);
      sp.position.copy(localPos);
      wfGroup.add(sp);
      mistPuffs.push({
        sprite: sp,
        basePos: localPos.clone(),
        baseScale,
        phase: rng() * Math.PI * 2,
        speed: 0.45 + rng() * 0.4,
      });
    }

    // Sunlit Prismatic Rainbow arching through the mist of the front-left & front-right waterfalls!
    if (idx === 0 || idx === 1) {
      const rbGeo = new THREE.RingGeometry(8.5, 11.4, 40, 1, 0, Math.PI * 0.86);
      const rbMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        vertexShader: `
          varying vec2 vPos;
          void main() {
            vPos = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vPos;
          void main() {
            float r = length(vPos);
            float t = clamp((r - 8.5) / 2.9, 0.0, 1.0);
            // Smooth spectral rainbow band (violet -> blue -> cyan -> green -> yellow -> orange -> red)
            vec3 c1 = vec3(0.45, 0.35, 0.95);
            vec3 c2 = vec3(0.25, 0.78, 0.95);
            vec3 c3 = vec3(0.45, 0.95, 0.48);
            vec3 c4 = vec3(1.0, 0.88, 0.32);
            vec3 c5 = vec3(1.0, 0.42, 0.32);
            vec3 col = t < 0.25 ? mix(c1, c2, t * 4.0)
                     : t < 0.50 ? mix(c2, c3, (t - 0.25) * 4.0)
                     : t < 0.75 ? mix(c3, c4, (t - 0.50) * 4.0)
                     : mix(c4, c5, (t - 0.75) * 4.0);
            float radialFade = sin(t * 3.14159);
            float arcFade = smoothstep(0.0, 0.28, vPos.y / r);
            gl_FragColor = vec4(col, radialFade * arcFade * 0.28);
          }
        `,
      });
      const rainbow = new THREE.Mesh(rbGeo, rbMat);
      rainbow.position.set(idx === 0 ? 4.5 : -4.5, -fallH + 14.0, 9.5);
      rainbow.rotation.y = idx === 0 ? -0.35 : 0.35;
      rainbow.renderOrder = 5;
      wfGroup.add(rainbow);
    }

    group.add(wfGroup);
  });

  return {
    group,
    mistPuffs,
  };
}
