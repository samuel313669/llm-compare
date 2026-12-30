import * as THREE from 'three';
import { MAIN_ISLAND, SATELLITE_ISLANDS, createRng } from './config.js';
import { getMainRockRadius } from './mainIsland.js';

export function buildWaterSystem(scene, mats) {
  const group = new THREE.Group();
  group.name = 'WaterSystem';
  const rng = createRng(78401);

  // 1. Sanctuary Rear Reservoir (主殿后方蓄水池, receiving water from Waterwheel Aqueduct)
  const resPos = MAIN_ISLAND.reservoirPos; // (-1.5, 17.5, -28.5)
  const resGroup = new THREE.Group();
  resGroup.position.set(resPos.x, 14.0, resPos.z);

  const resBase = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 4.2, 16), mats.whiteStone);
  resBase.position.y = 2.1;
  resBase.castShadow = true;
  resBase.receiveShadow = true;
  resGroup.add(resBase);

  const resRim = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.45, 8, 24), mats.warmStone);
  resRim.rotation.x = Math.PI / 2;
  resRim.position.y = 4.2;
  resGroup.add(resRim);

  const resWater = new THREE.Mesh(new THREE.CylinderGeometry(5.05, 5.05, 0.3, 20), mats.water);
  resWater.position.y = 3.9;
  resGroup.add(resWater);
  group.add(resGroup);

  // 2. Aqueduct Water Stream Ribbon seated strictly INSIDE the stone aqueduct trough
  const ww = SATELLITE_ISLANDS.waterwheel.pos;
  const aqStart = new THREE.Vector3(ww.x + 1.8, ww.y + 2.05, ww.z + 11.2);
  const aqEnd = new THREE.Vector3(resPos.x, 18.15, resPos.z - 4.2);
  const aqStream = buildWaterRibbon(
    [
      aqStart,
      new THREE.Vector3().lerpVectors(aqStart, aqEnd, 0.5).add(new THREE.Vector3(1.5, 0.2, 0)),
      aqEnd,
    ],
    1.15,
    mats.water
  );
  group.add(aqStream);

  // 3. Terrace Cascades & Stone Spillway Chute from Reservoir -> Lower City Canal
  const terraceStreamPts = [
    new THREE.Vector3(resPos.x + 4.5, 17.6, resPos.z + 1.5),
    new THREE.Vector3(14.5, 14.3, -18.0),
    new THREE.Vector3(20.6, 14.2, -10.5),
    new THREE.Vector3(21.4, 8.0, -4.0),
    new THREE.Vector3(24.2, 0.35, 3.0),
  ];
  group.add(buildWaterRibbon(terraceStreamPts, 1.4, mats.water));

  // Stone cascade spillway chute backing the water falling down the Sanctuary retaining wall
  const chute = new THREE.Mesh(new THREE.BoxGeometry(2.4, 14.4, 3.2), mats.warmStone);
  chute.position.set(21.6, 7.0, -4.2);
  chute.rotation.x = 0.35;
  chute.castShadow = true;
  chute.receiveShadow = true;
  group.add(chute);

  // Stepped stone catch pool at base of Sanctuary Terrace cascade (+24.5, 0, +3.0)
  const catchPool = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.5, 0.55, 14), mats.whiteStone);
  catchPool.position.set(24.5, 0.25, 3.0);
  catchPool.receiveShadow = true;
  group.add(catchPool);
  const catchWater = new THREE.Mesh(new THREE.CylinderGeometry(2.85, 2.85, 0.15, 14), mats.water);
  catchWater.position.set(24.5, 0.48, 3.0);
  group.add(catchWater);

  // Lower City Canal curving through the Lower City to Front-Right Wall Culvert
  const canalPts = [
    new THREE.Vector3(24.5, 0.22, 4.5),
    new THREE.Vector3(25.2, 0.2, 13.0),
    new THREE.Vector3(22.2, 0.18, 22.8),
    new THREE.Vector3(19.2, 0.16, 32.0),
    new THREE.Vector3(21.2, 0.12, 41.5),
    new THREE.Vector3(22.6, -0.1, 52.2), // Culvert spillway over cliff rim (az ≈ 0.41)
  ];
  const canalCurve = new THREE.CatmullRomCurve3(canalPts);
  group.add(buildWaterRibbonFromCurve(canalCurve, 1.85, mats.water));

  // Stone canal curb walls along both sides of the canal
  for (const side of [-1.15, 1.15]) {
    const wallPts = canalCurve.getPoints(26).map((p, idx, arr) => {
      const next = arr[Math.min(idx + 1, arr.length - 1)];
      const prev = arr[Math.max(idx - 1, 0)];
      const dir = new THREE.Vector3().subVectors(next, prev).normalize();
      const perp = new THREE.Vector3(-dir.z, 0, dir.x);
      return p.clone().addScaledVector(perp, side).setY(0.32);
    });
    const wallGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wallPts), 30, 0.24, 5, false);
    const curb = new THREE.Mesh(wallGeo, mats.warmStone);
    curb.castShadow = true;
    curb.receiveShadow = true;
    group.add(curb);
  }

  // Branch B: Rear-Left Stream from Reservoir -> Left-Back Wall Culvert (az ≈ -2.35)
  const leftStreamPts = [
    new THREE.Vector3(resPos.x - 4.5, 17.6, resPos.z + 1.0),
    new THREE.Vector3(-19.5, 14.3, -24.5),
    new THREE.Vector3(-25.5, 4.3, -28.0),
    new THREE.Vector3(-33.5, 0.22, -33.5),
    new THREE.Vector3(-37.2, -0.15, -37.2),
  ];
  group.add(buildWaterRibbon(leftStreamPts, 1.25, mats.water));

  // 4. Three Cliffside Waterfalls plunging into the Cloud Sea
  const waterfallSpecs = [
    { az: Math.atan2(22.6, 52.2), width: 3.1, primary: true }, // Front-right grand cascade
    { az: -Math.PI * 0.75, width: 2.3, primary: false },        // Rear-left cascade
    { az: Math.PI * 0.68, width: 2.0, primary: false },         // Rear-right cascade
  ];

  const mistPuffs = [];
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xf4fbff,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });

  for (const wf of waterfallSpecs) {
    const spoutR = getMainRockRadius(0, wf.az) + 0.3;
    const spout = new THREE.Mesh(new THREE.BoxGeometry(wf.width + 0.9, 1.2, 2.2), mats.whiteStone);
    spout.position.set(Math.sin(wf.az) * spoutR, -0.45, Math.cos(wf.az) * spoutR);
    spout.rotation.y = wf.az;
    group.add(spout);

    // Waterfall curved curtain hugging upper cliff ledge (Y=-0.2..-24), then free-falling plumb into clouds (Y=-24..-76)
    const pts = [];
    const ledgeR = getMainRockRadius(-22, wf.az) + 1.25;
    for (let s = 0; s <= 16; s++) {
      const f = s / 16;
      const y = THREE.MathUtils.lerp(-0.2, -76.0, f);
      const r = y > -22
        ? getMainRockRadius(y, wf.az) + 1.25
        : ledgeR + (-22 - y) * 0.08; // Slight outward cascade off the cliff ledge!
      pts.push(new THREE.Vector3(Math.sin(wf.az) * r, y, Math.cos(wf.az) * r));
    }
    const wfMesh = buildWaterRibbon(pts, wf.width, mats.water, 0.28);
    group.add(wfMesh);

    // White foam core strip down waterfall center
    const foamMesh = buildWaterRibbon(pts, wf.width * 0.55, foamMat, 0.35);
    group.add(foamMesh);

    // Animated billowing spray mist puffs at cloud-sea impact zone (Y ≈ -70)
    const impactPt = pts[pts.length - 1];
    const puffCount = wf.primary ? 12 : 7;
    for (let p = 0; p < puffCount; p++) {
      const mMat = new THREE.MeshBasicMaterial({
        map: mats.textures.cloudTex,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
        color: 0xf7fbff,
      });
      const puff = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mMat);
      const sc = (wf.primary ? 8.5 : 6.0) + rng() * 5.0;
      puff.scale.set(sc, sc * 0.72, 1);
      puff.userData = {
        dynamic: true,
        baseX: impactPt.x + (rng() - 0.5) * 7.5,
        baseY: MAIN_ISLAND.cloudSeaY + 3.5 + rng() * 4.5,
        baseZ: impactPt.z + (rng() - 0.5) * 7.5,
        phase: rng() * Math.PI * 2,
        speed: 0.65 + rng() * 0.55,
      };
      group.add(puff);
      mistPuffs.push(puff);
    }

    // Subtle translucent prism Rainbow Arc in sunlight mist at the Front-Right Waterfall
    if (wf.primary) {
      const rainbowMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            float band = abs(vUv.y - 0.5) * 2.0;
            float endFade = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
            vec3 c1 = vec3(0.95, 0.42, 0.38);
            vec3 c2 = vec3(0.96, 0.78, 0.36);
            vec3 c3 = vec3(0.42, 0.86, 0.58);
            vec3 c4 = vec3(0.42, 0.62, 0.96);
            vec3 col = mix(c1, c2, smoothstep(0.0, 0.34, vUv.y));
            col = mix(col, c3, smoothstep(0.34, 0.68, vUv.y));
            col = mix(col, c4, smoothstep(0.68, 1.0, vUv.y));
            float alpha = (1.0 - band * band) * endFade * (0.42 + 0.05 * sin(uTime * 1.4));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const rainbowArc = new THREE.Mesh(
        new THREE.TorusGeometry(8.8, 1.1, 6, 28, Math.PI * 0.8),
        rainbowMat
      );
      rainbowArc.userData.dynamic = true;
      rainbowArc.position.set(impactPt.x + 2.5, MAIN_ISLAND.cloudSeaY + 5.0, impactPt.z + 4.5);
      rainbowArc.rotation.y = wf.az - 0.35;
      rainbowArc.rotation.z = 0.08;
      group.add(rainbowArc);
      group.userData.rainbowMat = rainbowMat;
    }
  }

  scene.add(group);

  function update(t, camera) {
    // Scroll water flow texture smoothly along channels & waterfalls
    mats.textures.waterTex.offset.y = -(t * 0.85) % 1.0;

    if (group.userData.rainbowMat) {
      group.userData.rainbowMat.uniforms.uTime.value = t;
    }

    for (const p of mistPuffs) {
      const cycle = ((t * p.userData.speed + p.userData.phase) % 1.0);
      p.position.set(
        p.userData.baseX + Math.sin(t * 0.9 + p.userData.phase) * 1.2,
        p.userData.baseY + cycle * 4.5,
        p.userData.baseZ + Math.cos(t * 0.8 + p.userData.phase) * 1.2
      );
      p.material.opacity = Math.sin(cycle * Math.PI) * 0.55;
      if (camera) p.quaternion.copy(camera.quaternion);
    }
  }

  return { group, update };
}

function buildWaterRibbon(points, width, material, offset = 0) {
  const curve = new THREE.CatmullRomCurve3(points);
  return buildWaterRibbonFromCurve(curve, width, material, offset);
}

function buildWaterRibbonFromCurve(curve, width, material, offset = 0) {
  const segs = 36;
  const positions = [];
  const uvs = [];
  const indices = [];

  const frames = curve.computeFrenetFrames(segs, false);
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const pt = curve.getPointAt(u);
    const tangent = frames.tangents[i];
    let side = new THREE.Vector3().crossVectors(tangent, up);
    if (side.lengthSq() < 0.001) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    const normal = new THREE.Vector3().crossVectors(side, tangent).normalize();
    const pCenter = pt.clone().addScaledVector(normal, offset);

    const left = pCenter.clone().addScaledVector(side, -width * 0.5);
    const right = pCenter.clone().addScaledVector(side, width * 0.5);

    positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
    uvs.push(0, u * 4, 1, u * 4);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}
