import * as THREE from 'three';
import { WORLD, RIM_WATERFALLS, getMainIslandGroundY } from './constants.js';
import { AQUEDUCT_PATH } from './bridges.js';
import { CANAL_ARC } from './lowerCity.js';
import { GeometryCollector, composeMatrix } from '../utils/geometry.js';
import { lerp, mulberry32 } from '../utils/math.js';

/**
 * Builds an oriented ribbon BufferGeometry along a list of 3D path points with continuous V coordinates
 * so UV scrolling produces smooth, unbroken water motion from source to destination.
 */
function createWaterRibbonGeometry(points, halfWidth = 1.4) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const up = new THREE.Vector3(0, 1, 0);
  let distAcc = 0;

  const leftPts = [];
  const rightPts = [];
  const nList = [];
  const vList = [];

  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (i > 0) {
      distAcc += p.distanceTo(points[i - 1]);
    }
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const tangent = new THREE.Vector3().subVectors(next, prev);
    if (tangent.lengthSq() < 1e-6) tangent.set(0, -1, 0.1);
    tangent.normalize();

    // Keep ribbon width horizontal even on vertical drops
    let side = new THREE.Vector3(tangent.z, 0, -tangent.x);
    if (side.lengthSq() < 1e-5) {
      side.set(1, 0, 0);
    } else {
      side.normalize();
    }
    // Note: cross(tangent, side) gives outward/upward normal
    const norm = new THREE.Vector3().crossVectors(side, tangent).normalize();
    if (norm.y < 0 && Math.abs(tangent.y) < 0.8) norm.negate();

    leftPts.push(p.clone().addScaledVector(side, -halfWidth));
    rightPts.push(p.clone().addScaledVector(side, halfWidth));
    nList.push(norm.lengthSq() > 0.1 ? norm : up);
    vList.push(distAcc * 0.085);
  }

  for (let i = 0; i < points.length - 1; i++) {
    const l0 = leftPts[i];
    const r0 = rightPts[i];
    const l1 = leftPts[i + 1];
    const r1 = rightPts[i + 1];
    const n0 = nList[i];
    const n1 = nList[i + 1];
    const v0 = vList[i];
    const v1 = vList[i + 1];

    // Triangle 1: l0, l1, r0
    positions.push(l0.x, l0.y, l0.z, l1.x, l1.y, l1.z, r0.x, r0.y, r0.z);
    normals.push(n0.x, n0.y, n0.z, n1.x, n1.y, n1.z, n0.x, n0.y, n0.z);
    uvs.push(0, v0, 0, v1, 1, v0);

    // Triangle 2: r0, l1, r1
    positions.push(r0.x, r0.y, r0.z, l1.x, l1.y, l1.z, r1.x, r1.y, r1.z);
    normals.push(n0.x, n0.y, n0.z, n1.x, n1.y, n1.z, n1.x, n1.y, n1.z);
    uvs.push(1, v0, 0, v1, 1, v1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

export function createWaterSystem(scene, materials, textures, sharedUniforms) {
  const group = new THREE.Group();
  group.name = 'waterSystem';

  const col = new GeometryCollector();
  const rng = mulberry32(7703);

  // Custom Animated Flowing Water ShaderMaterial (crisp turquoise water + scrolling white foam streaks)
  const flowingWaterMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFoamTex: { value: textures.waterFlow },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      void main() {
        vUv = uv;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uFoamTex;
      varying vec2 vUv;
      varying vec3 vNormalW;

      void main() {
        // Vertical waterfalls (small |vNormalW.y|) scroll faster and show brighter white spray!
        float steepness = 1.0 - clamp(abs(vNormalW.y), 0.0, 1.0);
        float speed = mix(0.65, 1.65, steepness);

        vec2 uv1 = vec2(vUv.x, vUv.y - uTime * speed);
        vec2 uv2 = vec2(vUv.x * 1.7 + 0.31, vUv.y * 1.35 - uTime * speed * 1.28);

        vec3 t1 = texture2D(uFoamTex, uv1).rgb;
        vec3 t2 = texture2D(uFoamTex, uv2).rgb;
        float foam = clamp((t1.r * 0.55 + t2.r * 0.55 - 0.38) * 2.2, 0.0, 1.0);

        float edgeFoam = smoothstep(0.34, 0.5, abs(vUv.x - 0.5)) * 0.45;
        float totalFoam = clamp(foam + steepness * 0.42 + edgeFoam, 0.0, 1.0);

        vec3 deepWater = vec3(0.18, 0.62, 0.78);
        vec3 foamWhite = vec3(0.95, 0.99, 1.00);
        vec3 col = mix(deepWater, foamWhite, totalFoam);
        float alpha = mix(0.84, 0.95, totalFoam);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const addWaterStream = (pts, halfWidth = 1.25, addStoneCurbs = false) => {
    const wGeo = createWaterRibbonGeometry(pts, halfWidth);
    const wMesh = new THREE.Mesh(wGeo, flowingWaterMat);
    wMesh.renderOrder = 2;
    group.add(wMesh);

    if (addStoneCurbs) {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const d = new THREE.Vector3().subVectors(b, a);
        // Only curb near-horizontal flume sections (skip sheer waterfall drops)
        if (Math.abs(d.y) / (d.length() || 1) > 0.62) continue;
        let side = new THREE.Vector3(d.z, 0, -d.x);
        if (side.lengthSq() < 1e-5) continue;
        side.normalize();
        for (const s of [-1, 1]) {
          const off = side.clone().multiplyScalar(s * (halfWidth + 0.32));
          off.y += 0.12;
          col.addBoxBetween('whiteStone', a.clone().add(off), b.clone().add(off), 0.58, 0.75);
        }
        col.addBoxBetween(
          'weatheredStone',
          a.clone().add(new THREE.Vector3(0, -0.18, 0)),
          b.clone().add(new THREE.Vector3(0, -0.18, 0)),
          halfWidth * 2 + 0.8,
          0.32
        );
      }
    }
  };

  // 1. Stone Arch Aqueduct Flowing Water Channel (from Waterwheel Island z=-214 to Rear Reservoir z=-42.5)
  {
    const aqPts = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      const p = new THREE.Vector3().lerpVectors(AQUEDUCT_PATH.start, AQUEDUCT_PATH.end, u);
      p.y += 0.42;
      aqPts.push(p);
    }
    // Final waterfall spout pouring from Aqueduct terminus down into the Rear Reservoir basin!
    aqPts.push(new THREE.Vector3(0, 32.9, -42.0), new THREE.Vector3(0, 31.3, -40.8));
    addWaterStream(aqPts, 1.35, false);
  }

  // 2. Main Cathedral Rear Reservoir Basin (主殿后方的蓄水池, centered at (0, 30.0, -38.5))
  const resCenter = new THREE.Vector3(0, WORLD.UPPER_TERRACE_Y, -38.5);
  {
    col.addCylinder('whiteStone', resCenter.x, resCenter.y + 0.75, resCenter.z, 10.6, 11.2, 1.5, 24);
    col.addCylinder('waterSurface', resCenter.x, resCenter.y + 1.32, resCenter.z, 9.5, 9.5, 0.25, 24);
    // Ornamental spout arch at north edge of reservoir
    col.addBox('creamStone', 0, resCenter.y + 2.1, -42.6, 4.4, 2.8, 1.5);
  }

  // Helper to build a circular turquoise Plunge Pool basin (小水潭)
  const addPlungePool = (x, y, z, radius = 4.2, pedestalDepth = 3.5) => {
    col.addCylinder('whiteStone', x, y - pedestalDepth * 0.5 + 0.6, z, radius, radius * 0.86, pedestalDepth + 1.2, 18);
    col.addCylinder('waterSurface', x, y + 0.95, z, radius * 0.86, radius * 0.86, 0.28, 16);
  };

  // 3. ROUTE A: East Stepped Terrace Cascades & Plunge Pools -> Grand Front-Right Cliff Waterfall (RIM_WATERFALLS[0])
  {
    const poolsEast = [
      { x: 25.5, y: 24.2, z: -18.0, r: 4.5 },
      { x: 42.0, y: 17.2, z: 16.5, r: 4.8 },
      { x: 53.5, y: 9.2, z: 50.0, r: 4.4 },
      { x: 61.5, y: 2.0, z: 77.5, r: 4.2 },
    ];
    for (const pl of poolsEast) {
      addPlungePool(pl.x, pl.y, pl.z, pl.r, 4.5);
    }

    const wf0 = RIM_WATERFALLS[0]; // (63, 81)
    const eastPath = [
      new THREE.Vector3(8.8, 31.2, -37.2),
      new THREE.Vector3(18.5, 30.5, -27.5),
      new THREE.Vector3(24.0, 25.2, -19.5), // Drop 1 into Pool 1
      new THREE.Vector3(27.2, 24.8, -16.0),
      new THREE.Vector3(38.0, 23.6, 5.0),
      new THREE.Vector3(41.2, 18.1, 14.8),  // Drop 2 into Pool 2 (Inner Terrace)
      new THREE.Vector3(43.2, 17.8, 19.2),
      new THREE.Vector3(49.5, 16.8, 38.0),
      new THREE.Vector3(52.8, 10.1, 48.2),  // Drop 3 into Pool 3
      new THREE.Vector3(54.2, 9.8, 52.0),
      new THREE.Vector3(59.2, 7.6, 68.5),
      new THREE.Vector3(61.2, 2.9, 76.2),   // Drop 4 into Rim Pool 4
      new THREE.Vector3(wf0.x, 1.4, wf0.z),
    ];
    addWaterStream(eastPath, 1.45, true);
  }

  // 4. ROUTE B: West Stepped Cascade -> Lower City Canal -> South-West Rim Waterfall (RIM_WATERFALLS[1]) & Back-Right Spillway
  {
    const poolsWest = [
      { x: -27.5, y: 23.6, z: -33.5, r: 4.2 },
      { x: -46.5, y: 17.2, z: -35.5, r: 4.6 },
    ];
    for (const pl of poolsWest) {
      addPlungePool(pl.x, pl.y, pl.z, pl.r, 4.2);
    }

    // Head of Lower City Canal at CANAL_ARC.angStart
    const canalStartX = Math.sin(CANAL_ARC.angStart) * CANAL_ARC.radius;
    const canalStartZ = Math.cos(CANAL_ARC.angStart) * CANAL_ARC.radius;
    const canalStartY = getMainIslandGroundY(canalStartX, canalStartZ) + 0.52;

    const westDropPath = [
      new THREE.Vector3(-8.8, 31.2, -37.2),
      new THREE.Vector3(-19.5, 30.4, -35.0),
      new THREE.Vector3(-26.2, 24.6, -33.8), // Drop 1
      new THREE.Vector3(-29.2, 24.2, -33.6),
      new THREE.Vector3(-40.5, 23.4, -34.8),
      new THREE.Vector3(-45.5, 18.1, -35.4), // Drop 2 onto Inner Terrace
      new THREE.Vector3(-48.5, 17.7, -35.5),
      new THREE.Vector3(-56.8, 16.9, -34.4),
      new THREE.Vector3(canalStartX, canalStartY, canalStartZ), // Drop 3 directly into Lower City Canal!
    ];
    addWaterStream(westDropPath, 1.35, true);

    // Continuous Animated Water Strip along the Lower City Canal + Outlet Flume to RIM_WATERFALLS[1] (-73, 71)
    const canalPts = [];
    const cSegs = 34;
    for (let i = 0; i <= cSegs; i++) {
      const a = lerp(CANAL_ARC.angStart, CANAL_ARC.angEnd, i / cSegs);
      const cx = Math.sin(a) * CANAL_ARC.radius;
      const cz = Math.cos(a) * CANAL_ARC.radius;
      canalPts.push(new THREE.Vector3(cx, getMainIslandGroundY(cx, cz) + 0.55, cz));
    }
    const wf1 = RIM_WATERFALLS[1]; // (-73, 71)
    const lastCanal = canalPts[canalPts.length - 1];
    canalPts.push(
      new THREE.Vector3(lerp(lastCanal.x, wf1.x, 0.35), 5.6, lerp(lastCanal.z, wf1.z, 0.35)),
      new THREE.Vector3(lerp(lastCanal.x, wf1.x, 0.72), 3.1, lerp(lastCanal.z, wf1.z, 0.72)),
      new THREE.Vector3(wf1.x, 1.2, wf1.z)
    );
    addWaterStream(canalPts, 1.25, false);

    // Secondary North-East Spillway Channel feeding RIM_WATERFALLS[2] (56, -86)
    const wf2 = RIM_WATERFALLS[2];
    const nePath = [
      new THREE.Vector3(7.5, 31.1, -41.5),
      new THREE.Vector3(24.0, 29.8, -50.0),
      new THREE.Vector3(31.5, 17.8, -54.0),
      new THREE.Vector3(41.5, 16.8, -64.0),
      new THREE.Vector3(49.5, 7.2, -75.5),
      new THREE.Vector3(wf2.x, 1.2, wf2.z),
    ];
    addWaterStream(nePath, 1.15, true);
  }

  // 5. Three Monumental Cliff-Edge Waterfalls plunging from Main Island Rim into the Cloud Sea + Mist Plumes + Rainbow!
  const mistInstances = [];
  for (const wf of RIM_WATERFALLS) {
    const outAng = Math.atan2(wf.x, wf.z);
    const outX = Math.sin(outAng);
    const outZ = Math.cos(outAng);

    // Stone spillway lip cantilevered over the cliff edge
    col.addBox('whiteStone', wf.x + outX * 1.5, 0.5, wf.z + outZ * 1.5, wf.width + 2.2, 1.4, 5.2, 0, outAng, 0);

    // Parabolic free-falling waterfall trajectory down to Cloud Sea (Y = 1.4 -> Y = -139)
    const wfPts = [];
    const fallSegs = 14;
    for (let s = 0; s <= fallSegs; s++) {
      const u = s / fallSegs;
      const pushOut = 3.2 + Math.pow(u, 0.72) * 14.5;
      const y = lerp(1.35, WORLD.CLOUD_SEA_Y - 3.0, u * u * 0.35 + u * 0.65);
      wfPts.push(new THREE.Vector3(wf.x + outX * pushOut, y, wf.z + outZ * pushOut));
    }
    addWaterStream(wfPts, wf.width * 0.5, false);

    // Impact zone mist cloud puffs (瀑布落进云海处的水雾轻轻翻腾)
    const impact = wfPts[wfPts.length - 1];
    for (let m = 0; m < 14; m++) {
      const ma = rng() * Math.PI * 2;
      const mr = rng() * 14.5;
      mistInstances.push({
        x: impact.x + Math.cos(ma) * mr,
        y: WORLD.CLOUD_SEA_Y + 3.5 + rng() * 11.5,
        z: impact.z + Math.sin(ma) * mr,
        r: 5.5 + rng() * 8.5,
        phase: rng() * Math.PI * 2,
      });
    }

    // Translucent Sunlit Rainbow Arc in Waterfall Spray (阳光下映出彩虹 — Section 3)
    if (wf.hasRainbow) {
      const rbGeo = new THREE.RingGeometry(16, 23.5, 40, 1, 0.12, Math.PI - 0.24);
      const rbMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: sharedUniforms.uTime,
        },
        vertexShader: /* glsl */ `
          varying vec2 vPos;
          void main() {
            vPos = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vPos;
          uniform float uTime;
          vec3 spectral(float t) {
            vec3 c1 = vec3(1.0, 0.25, 0.22);
            vec3 c2 = vec3(1.0, 0.82, 0.22);
            vec3 c3 = vec3(0.25, 0.92, 0.52);
            vec3 c4 = vec3(0.28, 0.62, 1.00);
            vec3 c5 = vec3(0.68, 0.36, 0.98);
            if (t < 0.25) return mix(c5, c4, t * 4.0);
            if (t < 0.50) return mix(c4, c3, (t - 0.25) * 4.0);
            if (t < 0.75) return mix(c3, c2, (t - 0.50) * 4.0);
            return mix(c2, c1, (t - 0.75) * 4.0);
          }
          void main() {
            float r = length(vPos);
            float t = clamp((r - 16.0) / 7.5, 0.0, 1.0);
            float bandFade = sin(t * 3.14159265);
            float endFade = smoothstep(0.0, 9.0, vPos.y);
            float shimmer = 0.82 + 0.18 * sin(uTime * 0.7 + vPos.x * 0.12);
            vec3 col = spectral(t);
            gl_FragColor = vec4(col, bandFade * endFade * 0.32 * shimmer);
          }
        `,
      });
      const rainbow = new THREE.Mesh(rbGeo, rbMat);
      rainbow.position.set(impact.x + 2.0, WORLD.CLOUD_SEA_Y + 12.0, impact.z + 5.0);
      rainbow.rotation.y = outAng * 0.55;
      rainbow.renderOrder = 5;
      group.add(rainbow);
    }
  }

  // Mist Plumes InstancedMesh
  const mistGeo = new THREE.IcosahedronGeometry(1, 2);
  const mistMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    emissive: 0x8ea4c8,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const mistMesh = new THREE.InstancedMesh(mistGeo, mistMat, mistInstances.length);
  mistInstances.forEach((m, idx) => {
    mistMesh.setMatrixAt(idx, composeMatrix(m.x, m.y, m.z, 0, m.phase, 0, m.r, m.r * 0.68, m.r));
  });
  mistMesh.instanceMatrix.needsUpdate = true;
  mistMesh.renderOrder = 3;
  group.add(mistMesh);

  // Market Square Fountain Water Jets (5.1: 广场中央小喷泉水柱)
  const fx = -21.5;
  const fz = 77.5;
  const fy = getMainIslandGroundY(fx, fz) + 3.2;
  const fountainJet = new THREE.Mesh(
    new THREE.ConeGeometry(1.15, 2.2, 12, 1, true),
    flowingWaterMat
  );
  fountainJet.position.set(fx, fy - 0.5, fz);
  group.add(fountainJet);

  group.add(col.buildGroup(materials));
  scene.add(group);

  return {
    group,
    flowingWaterMat,
    mistMesh,
    mistData: mistInstances,
    fountainJet,
  };
}
