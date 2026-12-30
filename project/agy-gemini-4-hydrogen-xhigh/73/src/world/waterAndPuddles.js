import * as THREE from 'three';
import {
  LAYOUT,
  PALETTE,
  clamp,
  getSeabedHeight,
  lerp,
  mulberry32,
  smoothstep,
} from '../scene/constants.js';
import { addOutline, createAnimeMaterial, globalToonUniforms } from '../materials/toonMaterials.js';
import { createSeabedTexture } from '../textures/proceduralTextures.js';

export function getWaterWaveHeight(x, z, t, gustStrength = 0, gustFrontX = 18) {
  const base =
    Math.sin(x * 0.85 + t * 1.45) * 0.032 +
    Math.cos(z * 1.05 - t * 1.15) * 0.026 +
    Math.sin((x + z) * 1.5 + t * 2.1) * 0.012;
  const gustRip =
    gustStrength *
    Math.exp(-Math.pow((x - gustFrontX) / 4.2, 2)) *
    Math.sin(x * 3.1 + z * 2.2 - t * 5.2) *
    0.025;
  return base + gustRip;
}

function buildWaterSectionGeometry(x0, x1, z0, z1, segX, segZ) {
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, segX, segZ);
  geo.rotateX(-Math.PI * 0.5);
  geo.translate((x0 + x1) * 0.5, LAYOUT.WATER_Y, (z0 + z1) * 0.5);
  return geo;
}

function buildWaterWallGeometry(ptsXZ, flipWinding = false) {
  const segs = ptsXZ.length - 1;
  const positions = new Float32Array(segs * 6 * 3);
  const uvs = new Float32Array(segs * 6 * 2);
  const topFlags = new Float32Array(segs * 6);
  let p = 0;
  let u = 0;
  let tf = 0;

  for (let i = 0; i < segs; i++) {
    const [x0, z0] = ptsXZ[i];
    const [x1, z1] = ptsXZ[i + 1];
    const y0B = getSeabedHeight(x0, z0) - 0.02;
    const y1B = getSeabedHeight(x1, z1) - 0.02;
    const yT = LAYOUT.WATER_Y;

    const u0 = i / segs;
    const u1 = (i + 1) / segs;

    const verts = flipWinding
      ? [
          [x0, y0B, z0, u0, 0, 0],
          [x1, yT, z1, u1, 1, 1],
          [x1, y1B, z1, u1, 0, 0],
          [x0, y0B, z0, u0, 0, 0],
          [x0, yT, z0, u0, 1, 1],
          [x1, yT, z1, u1, 1, 1],
        ]
      : [
          [x0, y0B, z0, u0, 0, 0],
          [x1, y1B, z1, u1, 0, 0],
          [x1, yT, z1, u1, 1, 1],
          [x0, y0B, z0, u0, 0, 0],
          [x1, yT, z1, u1, 1, 1],
          [x0, yT, z0, u0, 1, 1],
        ];

    for (const [vx, vy, vz, uu, vv, isTop] of verts) {
      positions[p++] = vx;
      positions[p++] = vy;
      positions[p++] = vz;
      uvs[u++] = uu;
      uvs[u++] = vv;
      topFlags[tf++] = isTop;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('aIsTop', new THREE.BufferAttribute(topFlags, 1));
  return geo;
}

function createFishMesh(colorHex, accentHex) {
  const g = new THREE.Group();
  const bodyMat = createAnimeMaterial({ color: colorHex, wetness: 0.35, rimStrength: 0.25 });
  const finMat = createAnimeMaterial({ color: accentHex, wetness: 0.2, side: THREE.DoubleSide });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bodyMat);
  body.scale.set(0.55, 0.72, 1.55);
  g.add(body);

  const tailPivot = new THREE.Group();
  tailPivot.position.z = -0.15;
  const tailGeo = new THREE.ConeGeometry(0.075, 0.14, 3);
  tailGeo.rotateX(Math.PI * 0.5);
  tailGeo.scale(0.35, 1.0, 1.0);
  const tail = new THREE.Mesh(tailGeo, finMat);
  tail.position.z = -0.05;
  tailPivot.add(tail);
  g.add(tailPivot);

  return { group: g, tailPivot };
}

function createOrganicPuddleGeometry(rx, rz, seed) {
  const rng = mulberry32(seed);
  const shape = new THREE.Shape();
  const pts = 28;
  const radii = [];
  for (let i = 0; i < pts; i++) {
    const a = (i / pts) * Math.PI * 2;
    const mod =
      1.0 +
      0.18 * Math.sin(a * 2 + seed) +
      0.12 * Math.cos(a * 3 - seed * 0.7) +
      (rng() - 0.5) * 0.08;
    radii.push([Math.cos(a) * rx * mod, Math.sin(a) * rz * mod]);
  }
  shape.moveTo(radii[0][0], radii[0][1]);
  for (let i = 1; i <= pts; i++) {
    const p0 = radii[i % pts];
    const p1 = radii[(i + 1) % pts];
    shape.quadraticCurveTo(p0[0], p0[1], (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5);
  }
  const geo = new THREE.ShapeGeometry(shape, 12);
  geo.rotateX(-Math.PI * 0.5);
  return geo;
}

export function createWaterAndPuddles(scene, options = {}) {
  const { reflSize = 256, reflExtraHide = [] } = options;
  const root = new THREE.Group();
  root.name = 'WaterAndPuddles';
  scene.add(root);

  const underwaterGroup = new THREE.Group();
  underwaterGroup.name = 'UnderwaterWorld';
  root.add(underwaterGroup);

  // 1. Contoured Gravel Seabed Mesh
  const seabedTex = createSeabedTexture();
  const seabedMat = createAnimeMaterial({
    color: 0xffffff,
    map: seabedTex,
    wetness: 0.1,
    rimStrength: 0.06,
    shadowCyan: 0.35,
  });

  const buildSeabedPatch = (x0, x1, z0, z1, sx, sz) => {
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, sx, sz);
    geo.rotateX(-Math.PI * 0.5);
    geo.translate((x0 + x1) * 0.5, 0, (z0 + z1) * 0.5);
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      pos.setY(i, getSeabedHeight(vx, vz));
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, seabedMat);
    mesh.receiveShadow = true;
    underwaterGroup.add(mesh);
  };
  buildSeabedPatch(-2.25, 16.0, -4.55, 16.0, 22, 24);
  buildSeabedPatch(8.15, 16.0, -16.0, -4.55, 12, 14);

  // 2. Underwater Gravel Pebbles (InstancedMesh)
  const rng = mulberry32(991);
  const pebbleGeo = new THREE.DodecahedronGeometry(0.16, 0);
  const pebbleMat = createAnimeMaterial({ color: 0xffffff, wetness: 0.15 });
  const pebbleInst = new THREE.InstancedMesh(pebbleGeo, pebbleMat, 260);
  const pebblePalette = [
    new THREE.Color(0x9fb4b0),
    new THREE.Color(0x738e91),
    new THREE.Color(0xc2ccc5),
    new THREE.Color(0x5b767c),
  ];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 260; i++) {
    const px = -1.7 + rng() * 17.1;
    const pz = -3.8 + rng() * 19.2;
    const py = getSeabedHeight(px, pz) + 0.04;
    dummy.position.set(px, py, pz);
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    dummy.scale.set(0.6 + rng() * 1.4, 0.35 + rng() * 0.5, 0.6 + rng() * 1.3);
    dummy.updateMatrix();
    pebbleInst.setMatrixAt(i, dummy.matrix);
    pebbleInst.setColorAt(i, pebblePalette[i % pebblePalette.length]);
  }
  pebbleInst.instanceMatrix.needsUpdate = true;
  if (pebbleInst.instanceColor) pebbleInst.instanceColor.needsUpdate = true;
  underwaterGroup.add(pebbleInst);

  // 3. Submerged Old Tires (3.2) visible through cutaway walls & top water
  const tireMat = createAnimeMaterial({ color: 0x2c363b, wetness: 0.25, shadowCyan: 0.3 });
  const tireGeo = new THREE.TorusGeometry(0.42, 0.16, 10, 20);
  const tireSpecs = [
    [4.4, 11.8, 0.22, 0.4, 1.32],
    [9.2, 12.6, -0.35, 0.1, 1.48],
    [1.6, 13.4, 0.18, -0.5, 1.25],
  ];
  for (const [tx, tz, rx, rz, tyRot] of tireSpecs) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    const ty = getSeabedHeight(tx, tz) + 0.14;
    tire.position.set(tx, ty, tz);
    tire.rotation.set(Math.PI * 0.5 + rx, tyRot, rz);
    tire.castShadow = true;
    tire.receiveShadow = true;
    addOutline(tire, 0.015, PALETTE.OUTLINE_INK, 0.55);
    underwaterGroup.add(tire);
  }

  // 4. Submerged Iron Anchor & Chain Links on Seabed (3.2)
  const anchorMat = createAnimeMaterial({ color: 0x6c4d41, wetness: 0.22 });
  const anchorGroup = new THREE.Group();
  const ax = 6.2;
  const az = 10.6;
  anchorGroup.position.set(ax, getSeabedHeight(ax, az) + 0.14, az);
  anchorGroup.rotation.set(1.25, 0.65, 0.3);

  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.15, 8), anchorMat);
  anchorGroup.add(shank);
  const stock = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), anchorMat);
  stock.rotation.z = Math.PI * 0.5;
  stock.position.y = 0.45;
  anchorGroup.add(stock);
  const crown = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.05, 8, 14, Math.PI * 0.95),
    anchorMat
  );
  crown.position.y = -0.32;
  crown.rotation.z = Math.PI * 1.02;
  anchorGroup.add(crown);
  underwaterGroup.add(anchorGroup);

  // Heavy anchor chain snaking across seabed toward seawall
  const linkGeo = new THREE.TorusGeometry(0.085, 0.025, 6, 12);
  for (let i = 0; i < 24; i++) {
    const f = i / 23;
    const cx = lerp(ax - 0.1, -0.6, f) + Math.sin(f * Math.PI * 2) * 0.45;
    const cz = lerp(az + 0.2, 8.2, f) + Math.cos(f * Math.PI * 1.5) * 0.35;
    const cy = getSeabedHeight(cx, cz) + 0.05;
    const link = new THREE.Mesh(linkGeo, anchorMat);
    link.position.set(cx, cy, cz);
    link.rotation.set(i % 2 === 0 ? Math.PI * 0.5 : 0.25, f * 1.2, 0.15);
    underwaterGroup.add(link);
  }

  // 5. Swaying Seagrass Clumps on Seabed (3.2)
  const grassBladeGeo = new THREE.PlaneGeometry(0.11, 0.72, 1, 5);
  grassBladeGeo.translate(0, 0.36, 0);
  const grassBladeMat = createAnimeMaterial({
    color: 0x4ea37b,
    side: THREE.DoubleSide,
    wetness: 0.2,
  });
  const seagrassBlades = [];
  const clusterCenters = [
    [3.2, 10.2],
    [7.4, 13.5],
    [11.6, 10.8],
    [2.1, 7.4],
    [10.8, 6.2],
    [5.8, 4.4],
    [13.4, 13.2],
  ];
  for (const [cx, cz] of clusterCenters) {
    for (let k = 0; k < 6; k++) {
      const bx = cx + (rng() - 0.5) * 0.7;
      const bz = cz + (rng() - 0.5) * 0.7;
      const by = getSeabedHeight(bx, bz) - 0.02;
      const blade = new THREE.Mesh(grassBladeGeo, grassBladeMat);
      blade.position.set(bx, by, bz);
      blade.rotation.y = rng() * Math.PI;
      const sc = 0.7 + rng() * 0.8;
      blade.scale.set(sc, sc, sc);
      underwaterGroup.add(blade);
      seagrassBlades.push({ mesh: blade, phase: rng() * Math.PI * 2 });
    }
  }

  // 6. Swimming Small Fish School (26 articulated anime fish, 3.2 & 10.6)
  const fishList = [];
  const fishColors = [
    [0xa8dce8, 0x70b8cc],
    [0x8fc9d8, 0x549db4],
    [0xd2eef2, 0x7bc2d1],
    [0xf4c48e, 0xd88856],
  ];
  const fishSchoolCenter = new THREE.Vector3(6.8, -1.65, 11.4);
  for (let i = 0; i < 26; i++) {
    const [col, acc] = fishColors[i % fishColors.length];
    const { group, tailPivot } = createFishMesh(col, acc);
    const sc = 0.72 + rng() * 0.55;
    group.scale.setScalar(sc);
    underwaterGroup.add(group);
    fishList.push({
      group,
      tailPivot,
      orbitRadiusX: 1.6 + rng() * 4.4,
      orbitRadiusZ: 1.4 + rng() * 3.6,
      centerOffsetX: (rng() - 0.5) * 3.2,
      centerOffsetZ: (rng() - 0.5) * 2.6,
      baseY: -2.25 + rng() * 1.15,
      speed: 0.34 + rng() * 0.28,
      phase: rng() * Math.PI * 2,
      scatterAngle: rng() * Math.PI * 2,
      scatterDist: 2.0 + rng() * 2.4,
    });
  }

  // 7. Planar Reflection RenderTargets (Harbor Water + Quay Puddles)
  const waterReflRT = new THREE.WebGLRenderTarget(reflSize, reflSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  });
  const puddleReflRT = new THREE.WebGLRenderTarget(reflSize, reflSize, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  });
  const mirrorCam = new THREE.PerspectiveCamera(45, 1, 0.1, 300);

  const waterReflMatrix = new THREE.Matrix4();
  const puddleReflMatrix = new THREE.Matrix4();

  // 8. Custom Posterized Harbor Water Surface Shader (9.4)
  const waterUniforms = {
    uTime: globalToonUniforms.uTime,
    uReflectionTex: { value: waterReflRT.texture },
    uReflMatrix: { value: waterReflMatrix },
    uSunDir: globalToonUniforms.uSunDir,
    uSunStrength: globalToonUniforms.uSunStrength,
    uCloudCenter: globalToonUniforms.uCloudCenter,
    uCloudDim: globalToonUniforms.uCloudDim,
    uGustFrontX: globalToonUniforms.uGustFrontX,
    uGustStrength: globalToonUniforms.uGustStrength,
    uRainIntensity: globalToonUniforms.uRainIntensity,
    uWakePos: { value: new THREE.Vector2(9.85, -2.95) },
    uWakeStrength: { value: 0.0 },
  };

  const waterSurfaceMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      uniform float uGustFrontX;
      uniform float uGustStrength;
      uniform vec2 uWakePos;
      uniform float uWakeStrength;
      uniform mat4 uReflMatrix;
      varying vec3 vWorldPos;
      varying vec4 vReflClip;

      float waveHeight(vec2 xz) {
        float w = sin(xz.x * 0.85 + uTime * 1.45) * 0.032
                + cos(xz.y * 1.05 - uTime * 1.15) * 0.026
                + sin((xz.x + xz.y) * 1.5 + uTime * 2.1) * 0.012;
        float gustHit = uGustStrength * exp(-pow((xz.x - uGustFrontX) / 4.2, 2.0));
        w += gustHit * sin(xz.x * 3.1 + xz.y * 2.2 - uTime * 5.2) * 0.025;
        float dWake = length(xz - uWakePos);
        w += uWakeStrength * exp(-dWake * 0.28) * sin(dWake * 3.4 - uTime * 6.5) * 0.045;
        return w;
      }

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += waveHeight(wp.xz);
        vWorldPos = wp.xyz;
        vReflClip = uReflMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uReflectionTex;
      uniform vec3 uSunDir;
      uniform float uSunStrength;
      uniform vec2 uCloudCenter;
      uniform float uCloudDim;
      uniform float uGustFrontX;
      uniform float uGustStrength;
      uniform float uRainIntensity;
      uniform vec2 uWakePos;
      uniform float uWakeStrength;

      varying vec3 vWorldPos;
      varying vec4 vReflClip;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float rainRingPattern(vec2 xz, float t) {
        vec2 p = xz * 1.15;
        vec2 id = floor(p);
        vec2 f = fract(p);
        float rnd = hash21(id);
        float period = 1.6 + rnd * 1.1;
        float phase = fract(t / period + rnd * 3.7);
        vec2 center = 0.25 + vec2(hash21(id + 1.3), hash21(id + 7.1)) * 0.5;
        float d = length(f - center);
        float radius = phase * 0.44;
        float ring = smoothstep(0.045, 0.0, abs(d - radius)) * (1.0 - phase);
        return clamp(ring * (0.45 + 0.55 * uRainIntensity), 0.0, 1.0);
      }

      void main() {
        vec2 baseUV = (vReflClip.xy / max(0.001, vReflClip.w)) * 0.5 + 0.5;
        vec2 xz = vWorldPos.xz;

        // Multi-scale organic anime water distortion (multi-octave to prevent parallel striping)
        float w1 = sin(xz.x * 2.7 + uTime * 1.9 + cos(xz.y * 2.1 - uTime * 1.3)) * 0.55
                 + sin(xz.x * 5.3 - xz.y * 3.7 + uTime * 2.4) * 0.45;
        float w2 = cos(xz.y * 3.3 - uTime * 2.1 + sin(xz.x * 2.9 + uTime * 1.5)) * 0.55
                 + cos(xz.x * 4.7 + xz.y * 5.9 - uTime * 2.6) * 0.45;
        float w3 = sin((xz.x - xz.y) * 5.6 + uTime * 2.8);
        float gustWave = uGustStrength * exp(-pow((xz.x - uGustFrontX) / 4.0, 2.0));
        float ripples = rainRingPattern(xz, uTime);

        vec2 distort = vec2(w1 * 0.007, w2 * 0.010 + ripples * 0.010);
        distort += vec2(w2 * 0.5, w1) * gustWave * 0.012;

        vec2 reflUV = clamp(baseUV + distort, 0.01, 0.99);
        vec3 rawLin = texture2D(uReflectionTex, reflUV).rgb;
        vec3 srgbRefl = pow(max(rawLin, vec3(0.0)), vec3(1.0 / 2.2));

        // Posterize (cel-block) reflected boats/seawalls/lighthouse into crisp cyan/blue/white shards,
        // while keeping bright open sky reflections smoothly luminous without wave-crest striping (9.4)
        float lum = dot(srgbRefl, vec3(0.299, 0.587, 0.114));
        float sat = max(max(srgbRefl.r, srgbRefl.g), srgbRefl.b) - min(min(srgbRefl.r, srgbRefl.g), srgbRefl.b);

        vec3 shardDeep = vec3(0.16, 0.44, 0.54);
        vec3 shardTeal = vec3(0.34, 0.74, 0.76);
        vec3 shardSky  = vec3(0.76, 0.93, 0.95);
        vec3 shardWhite = vec3(0.94, 0.99, 1.0);

        float t1 = smoothstep(0.36, 0.44, lum);
        float t2 = smoothstep(0.55, 0.65, lum);
        vec3 posterRefl = mix(shardDeep, shardTeal, t1);
        posterRefl = mix(posterRefl, shardSky, t2);
        // Smooth transition into soft sunlit white sky/boat highlights without harsh bands
        posterRefl = mix(posterRefl, shardWhite, smoothstep(0.72, 0.92, lum) * 0.65);
        if (sat > 0.14) {
          vec3 accent = floor(srgbRefl * 4.5 + 0.5) / 4.5;
          posterRefl = mix(posterRefl, accent, smoothstep(0.14, 0.26, sat));
        }

        // Shallow turquoise & shoreline foam near actual concrete walls (LeftQuay & UpperQuay)
        float distLeftQuay = max(0.0, xz.x - ${LAYOUT.QUAY_X_EDGE.toFixed(2)});
        vec2 duUpper = max(vec2(xz.x - ${LAYOUT.UPPER_QUAY_X_END.toFixed(2)}, xz.y - ${LAYOUT.UPPER_QUAY_Z_EDGE.toFixed(2)}), vec2(0.0));
        float distUpperQuay = length(duUpper);
        float shoreDist = min(distLeftQuay, distUpperQuay);
        float shoreProx = 1.0 - smoothstep(0.0, 2.2, shoreDist);

        vec3 baseWater = mix(vec3(0.24, 0.69, 0.72), vec3(0.48, 0.84, 0.81), shoreProx * 0.7);
        vec3 color = mix(baseWater, posterRefl, 0.66);

        // Cloud shadow attenuation across harbor surface
        float cloudDist = length((xz - uCloudCenter) * vec2(0.85, 1.15));
        float cloudAtten = 1.0 - uCloudDim * (1.0 - smoothstep(4.5, 13.5, cloudDist)) * 0.38;
        color *= mix(0.85, 1.0, cloudAtten);

        // Crisp cel-shaded shoreline foam border & raindrop rings
        float wallFoam = smoothstep(0.32, 0.02, shoreDist) * (0.5 + 0.5 * step(0.1, sin(xz.x * 4.0 + xz.y * 4.0 + uTime * 2.2)));
        float bwDist = length(vec2(clamp(xz.x, ${LAYOUT.BREAKWATER_X_START.toFixed(2)}, ${LAYOUT.BREAKWATER_X_END.toFixed(2)}) - xz.x, xz.y - ${LAYOUT.BREAKWATER_Z.toFixed(2)}));
        float bwFoam = smoothstep(1.45, 1.02, bwDist) * step(0.15, sin(xz.x * 5.0 - uTime * 2.5) + cos(xz.y * 5.0 + uTime * 2.0));

        // Sunlit intermittent sparkles (细碎粼光)
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 waveN = normalize(vec3((w1 + w3) * 0.14, 1.0, (w2 - w3) * 0.14));
        float glint = pow(max(0.0, dot(reflect(-uSunDir, waveN), viewDir)), 28.0);
        float sparkle = step(0.62, glint + 0.28 * sin(xz.x * 9.0 + uTime * 4.2) * cos(xz.y * 9.0 - uTime * 3.8)) * cloudAtten * uSunStrength;

        color = mix(color, vec3(0.95, 0.99, 1.0), clamp(wallFoam * 0.6 + bwFoam * 0.55 + ripples * 0.42, 0.0, 0.85));
        color += vec3(1.0, 0.95, 0.80) * sparkle * 0.55;

        // Clear transparency so underwater seabed/tires/anchor/fish stay crisp!
        float fresnel = pow(1.0 - max(0.0, dot(viewDir, vec3(0.0, 1.0, 0.0))), 2.2);
        float alpha = clamp(0.42 + fresnel * 0.34 + wallFoam * 0.28 + bwFoam * 0.25 + ripples * 0.16, 0.40, 0.88);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
  });

  const waterSurfaceGroup = new THREE.Group();
  waterSurfaceGroup.name = 'WaterSurface';
  root.add(waterSurfaceGroup);

  const wsMain = new THREE.Mesh(
    buildWaterSectionGeometry(LAYOUT.QUAY_X_EDGE, 16.0, LAYOUT.UPPER_QUAY_Z_EDGE, 16.0, 24, 26),
    waterSurfaceMat
  );
  const wsChannel = new THREE.Mesh(
    buildWaterSectionGeometry(LAYOUT.BREAKWATER_X_END, 16.0, -6.55, LAYOUT.UPPER_QUAY_Z_EDGE, 6, 6),
    waterSurfaceMat
  );
  const wsOuter = new THREE.Mesh(
    buildWaterSectionGeometry(LAYOUT.UPPER_QUAY_X_END, 16.0, -16.0, -6.55, 12, 14),
    waterSurfaceMat
  );
  wsMain.renderOrder = 3;
  wsChannel.renderOrder = 3;
  wsOuter.renderOrder = 3;
  waterSurfaceGroup.add(wsMain, wsChannel, wsOuter);

  // 9. Translucent Cutaway Water Side Walls (Z=+16, X=+16, Z=-16) (3.2)
  const waterWallMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: globalToonUniforms.uTime,
      uGustFrontX: globalToonUniforms.uGustFrontX,
      uGustStrength: globalToonUniforms.uGustStrength,
    },
    vertexShader: `
      uniform float uTime;
      uniform float uGustFrontX;
      uniform float uGustStrength;
      attribute float aIsTop;
      varying float vUvY;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        if (aIsTop > 0.5) {
          float w = sin(wp.x * 0.85 + uTime * 1.45) * 0.032
                  + cos(wp.z * 1.05 - uTime * 1.15) * 0.026
                  + sin((wp.x + wp.z) * 1.5 + uTime * 2.1) * 0.012;
          float gustHit = uGustStrength * exp(-pow((wp.x - uGustFrontX) / 4.2, 2.0));
          w += gustHit * sin(wp.x * 3.1 + wp.z * 2.2 - uTime * 5.2) * 0.025;
          wp.y += w;
        }
        vUvY = uv.y;
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying float vUvY;
      varying vec3 vWorldPos;
      void main() {
        // Depth-graded translucent cyan-green resin/water slice
        vec3 deepCol = vec3(0.18, 0.54, 0.58);
        vec3 topCol  = vec3(0.46, 0.84, 0.82);
        vec3 col = mix(deepCol, topCol, smoothstep(0.0, 0.9, vUvY));

        // Crisp bright meniscus rim right at the top water surface edge
        float meniscus = smoothstep(0.955, 0.995, vUvY);
        col = mix(col, vec3(0.90, 0.99, 1.0), meniscus * 0.85);

        float alpha = mix(0.48, 0.34, vUvY) + meniscus * 0.36;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sampleWallPts = (x0, z0, x1, z1, segs) => {
    const arr = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      arr.push([lerp(x0, x1, f), lerp(z0, z1, f)]);
    }
    return arr;
  };
  const wallFront = new THREE.Mesh(
    buildWaterWallGeometry(sampleWallPts(-2.2, 15.995, 15.995, 15.995, 48), false),
    waterWallMat
  );
  const wallRight = new THREE.Mesh(
    buildWaterWallGeometry(sampleWallPts(15.995, 15.995, 15.995, -15.995, 64), false),
    waterWallMat
  );
  const wallBack = new THREE.Mesh(
    buildWaterWallGeometry(sampleWallPts(15.995, -15.995, 8.2, -15.995, 24), false),
    waterWallMat
  );
  wallFront.renderOrder = 4;
  wallRight.renderOrder = 4;
  wallBack.renderOrder = 4;
  waterSurfaceGroup.add(wallFront, wallRight, wallBack);

  // 10. Quay Puddles with Live Planar Reflection & Concentric Raindrop Ripples (4.1)
  const puddleMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: globalToonUniforms.uTime,
      uPuddleReflTex: { value: puddleReflRT.texture },
      uReflMatrix: { value: puddleReflMatrix },
      uRainIntensity: globalToonUniforms.uRainIntensity,
      uSunStrength: globalToonUniforms.uSunStrength,
    },
    vertexShader: `
      uniform mat4 uReflMatrix;
      varying vec3 vWorldPos;
      varying vec4 vReflClip;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vReflClip = uReflMatrix * wp;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uPuddleReflTex;
      uniform float uRainIntensity;
      uniform float uSunStrength;
      varying vec3 vWorldPos;
      varying vec4 vReflClip;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 41.2);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 baseUV = (vReflClip.xy / max(0.001, vReflClip.w)) * 0.5 + 0.5;
        vec2 xz = vWorldPos.xz;

        // Concentric raindrop ripples inside puddles
        vec2 p = xz * 2.3;
        vec2 id = floor(p);
        vec2 f = fract(p);
        float rnd = hash21(id);
        float phase = fract(uTime / (1.3 + rnd * 0.9) + rnd * 5.0);
        vec2 center = 0.25 + vec2(hash21(id + 2.1), hash21(id + 9.4)) * 0.5;
        vec2 diff = f - center;
        float d = length(diff);
        float ringSum = smoothstep(0.05, 0.0, abs(d - phase * 0.40)) * (1.0 - phase);
        vec2 rippleOffset = normalize(diff + 0.0001) * ringSum * 0.014;

        vec2 reflUV = clamp(baseUV + rippleOffset, 0.01, 0.99);
        vec3 rawLin = texture2D(uPuddleReflTex, reflUV).rgb;
        vec3 srgbRefl = pow(max(rawLin, vec3(0.0)), vec3(1.0 / 2.2));
        vec3 poster = floor(srgbRefl * 5.5 + 0.5) / 5.5;
        vec3 tint = mix(vec3(0.58, 0.75, 0.82), poster, 0.82);
        tint += vec3(0.95, 0.99, 1.0) * ringSum * (0.30 + 0.35 * uRainIntensity);
        gl_FragColor = vec4(tint, 0.86);
      }
    `,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const puddlesGroup = new THREE.Group();
  puddlesGroup.name = 'QuayPuddles';
  root.add(puddlesGroup);

  const puddleSpecs = [
    { x: -3.75, z: 6.45, rx: 1.15, rz: 1.45, seed: 11 }, // Hero puddle beside cases, umbrella, steps & boats!
    { x: -5.45, z: 1.35, rx: 1.05, rz: 1.3, seed: 22 },  // Outside Co-op Warehouse shutter
    { x: -4.9, z: 14.35, rx: 0.95, rz: 0.85, seed: 33 }, // Foreground quay puddle
    { x: 1.55, z: -6.05, rx: 1.15, rz: 0.75, seed: 44 }, // Upper quay puddle
  ];
  for (const ps of puddleSpecs) {
    const pMesh = new THREE.Mesh(
      createOrganicPuddleGeometry(ps.rx, ps.rz, ps.seed),
      puddleMat
    );
    pMesh.position.set(ps.x, LAYOUT.QUAY_Y + 0.012, ps.z);
    pMesh.renderOrder = 2;
    puddlesGroup.add(pMesh);
  }

  // 11. Cel-Shaded Surf Foam around Tetrapods & Seawall (3.3 & 10.1)
  const foamMat = createAnimeMaterial({
    color: 0xf4fbfd,
    emissive: 0xdff5f8,
    emissiveIntensity: 0.18,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
    wetness: 0.05,
    rimStrength: 0.05,
  });
  const foamGeo = new THREE.SphereGeometry(0.28, 8, 6);
  foamGeo.scale(1.4, 0.28, 1.4);
  const surfBlobs = [];
  const foamSpots = [
    [13.4, -6.5],
    [14.3, -5.6],
    [13.8, -4.4],
    [12.7, -7.15],
    [11.6, -7.05],
    [10.4, -6.95],
    [12.5, -3.9],
    [14.7, -5.9],
    [14.5, -4.8],
    [11.8, -4.0],
    [-2.0, -2.5],
    [-2.0, 2.5],
    [2.5, -4.3],
    [6.5, -4.3],
  ];
  foamSpots.forEach(([fx, fz], idx) => {
    const m = new THREE.Mesh(foamGeo, foamMat);
    m.position.set(fx, LAYOUT.WATER_Y + 0.03, fz);
    m.rotation.y = idx * 0.9;
    m.renderOrder = 5;
    root.add(m);
    surfBlobs.push({ mesh: m, baseX: fx, baseZ: fz, phase: idx * 0.72, baseScale: 0.75 + (idx % 3) * 0.35 });
  });

  // 12. Boat 4 Wake Foam Trail (updated dynamically from boat state)
  const wakeGroup = new THREE.Group();
  root.add(wakeGroup);
  const wakeFoamMat = createAnimeMaterial({
    color: 0xf6fcfe,
    emissive: 0xe6f8fa,
    emissiveIntensity: 0.2,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
  });
  const wakePuffs = [];
  for (let i = 0; i < 18; i++) {
    const wm = new THREE.Mesh(foamGeo, wakeFoamMat);
    wm.visible = false;
    wm.renderOrder = 5;
    wakeGroup.add(wm);
    wakePuffs.push(wm);
  }

  let freeScatterStart = -999;
  let wasCloseFree = false;

  function renderPlanarReflections(renderer, mainCamera, renderTarget, reflMatrix, planeY, hideGroups) {
    mirrorCam.fov = mainCamera.fov;
    mirrorCam.aspect = mainCamera.aspect;
    mirrorCam.near = mainCamera.near;
    mirrorCam.far = mainCamera.far;
    mirrorCam.updateProjectionMatrix();

    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(mainCamera.quaternion);
    const lookTarget = mainCamera.position.clone().add(forward.multiplyScalar(10));

    mirrorCam.position.set(mainCamera.position.x, 2 * planeY - mainCamera.position.y, mainCamera.position.z);
    mirrorCam.up.set(0, 1, 0);
    mirrorCam.lookAt(lookTarget.x, 2 * planeY - lookTarget.y, lookTarget.z);
    mirrorCam.updateMatrixWorld();
    mirrorCam.matrixWorldInverse.copy(mirrorCam.matrixWorld).invert();
    reflMatrix.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse);

    const prevTarget = renderer.getRenderTarget();
    const prevClip = renderer.clippingPlanes;

    for (const g of hideGroups) if (g) g.visible = false;
    renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY + 0.02)];
    renderer.setRenderTarget(renderTarget);
    renderer.clear();
    renderer.render(scene, mirrorCam);

    renderer.setRenderTarget(prevTarget);
    renderer.clippingPlanes = prevClip;
    for (const g of hideGroups) if (g) g.visible = true;
  }

  function updateReflections(renderer, mainCamera) {
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    // 1. Harbor water reflection
    renderPlanarReflections(
      renderer,
      mainCamera,
      waterReflRT,
      waterReflMatrix,
      LAYOUT.WATER_Y,
      [waterSurfaceGroup, puddlesGroup, underwaterGroup, wakeGroup, ...reflExtraHide]
    );
    // 2. Quay puddles reflection
    renderPlanarReflections(
      renderer,
      mainCamera,
      puddleReflRT,
      puddleReflMatrix,
      LAYOUT.QUAY_Y + 0.012,
      [puddlesGroup, underwaterGroup, ...reflExtraHide]
    );
    renderer.shadowMap.autoUpdate = prevShadowAuto;
  }

  function update(t, env, cameraPos, isExportMode, boatWakeInfo) {
    waterUniforms.uWakePos.value.set(
      boatWakeInfo ? boatWakeInfo.x : 9.7,
      boatWakeInfo ? boatWakeInfo.z : -3.0
    );
    waterUniforms.uWakeStrength.value = boatWakeInfo ? boatWakeInfo.strength : 0;

    // Seagrass underwater sway
    for (const blade of seagrassBlades) {
      blade.mesh.rotation.z = Math.sin(t * 1.25 + blade.phase) * 0.28;
      blade.mesh.rotation.x = Math.cos(t * 0.95 + blade.phase) * 0.16;
    }

    // Fish school motion + camera-proximity scatter & regroup (10.6)
    let scatterAmt = 0;
    if (isExportMode) {
      // Deterministic scatter during Tour Shot 10 (t ~ 47.2..51.8s)
      const cyc = env.cycleTime;
      scatterAmt = Math.exp(-Math.pow((cyc - 49.0) / 1.15, 2));
    } else if (cameraPos) {
      const dist = cameraPos.distanceTo(fishSchoolCenter);
      const isClose = dist < 10.5;
      if (isClose && !wasCloseFree) {
        freeScatterStart = t;
      }
      wasCloseFree = isClose;
      const dt = t - freeScatterStart;
      if (dt >= 0 && dt < 5.5) {
        scatterAmt = Math.sin((dt / 5.5) * Math.PI) * Math.exp(-dt * 0.28);
      }
    }

    for (const f of fishList) {
      const ang = t * f.speed + f.phase;
      let fx =
        fishSchoolCenter.x +
        f.centerOffsetX +
        Math.cos(ang) * f.orbitRadiusX;
      let fz =
        fishSchoolCenter.z +
        f.centerOffsetZ +
        Math.sin(ang * 1.15) * f.orbitRadiusZ;
      const fy = f.baseY + Math.sin(t * 1.4 + f.phase) * 0.14;

      // Tangent direction for fish heading
      const dx = -Math.sin(ang) * f.orbitRadiusX * f.speed;
      const dz = Math.cos(ang * 1.15) * f.orbitRadiusZ * f.speed * 1.15;

      // Add scatter push outward from school center
      fx += Math.cos(f.scatterAngle) * f.scatterDist * scatterAmt;
      fz += Math.sin(f.scatterAngle) * f.scatterDist * scatterAmt;

      // Keep fish strictly inside water volume bounds
      fx = clamp(fx, -1.2, 15.1);
      fz = clamp(fz, -3.5, 15.1);
      const minBed = getSeabedHeight(fx, fz) + 0.26;
      const finalY = clamp(fy, minBed, LAYOUT.WATER_Y - 0.25);

      f.group.position.set(fx, finalY, fz);
      const headingX = dx + Math.cos(f.scatterAngle) * scatterAmt * 1.8;
      const headingZ = dz + Math.sin(f.scatterAngle) * scatterAmt * 1.8;
      f.group.rotation.y = Math.atan2(headingX, headingZ);
      f.tailPivot.rotation.y = Math.sin(t * (9.5 + scatterAmt * 8.0) + f.phase) * (0.35 + scatterAmt * 0.25);
    }

    // Surf foam surge between tetrapods & along seawall
    for (const sb of surfBlobs) {
      const surge = 0.5 + 0.5 * Math.sin(t * 1.8 + sb.phase);
      const wy = getWaterWaveHeight(sb.baseX, sb.baseZ, t, env.gustStrength, env.gustFrontX);
      sb.mesh.position.set(
        sb.baseX + Math.sin(t * 0.9 + sb.phase) * 0.08,
        LAYOUT.WATER_Y + wy + 0.025,
        sb.baseZ + Math.cos(t * 0.9 + sb.phase) * 0.08
      );
      const s = sb.baseScale * (0.78 + surge * 0.48);
      sb.mesh.scale.set(s, 1.0, s);
    }

    // Boat 4 wake foam puffs
    if (boatWakeInfo && boatWakeInfo.strength > 0.02 && boatWakeInfo.trail) {
      wakePuffs.forEach((wp, idx) => {
        const pt = boatWakeInfo.trail[idx];
        if (!pt) {
          wp.visible = false;
          return;
        }
        wp.visible = true;
        const wy = getWaterWaveHeight(pt.x, pt.z, t, env.gustStrength, env.gustFrontX);
        wp.position.set(pt.x, LAYOUT.WATER_Y + wy + 0.03, pt.z);
        const taper = Math.sin(pt.age * Math.PI);
        const s = (0.45 + taper * 1.15) * boatWakeInfo.strength;
        wp.scale.set(s, 0.85, s);
      });
    } else {
      for (const wp of wakePuffs) wp.visible = false;
    }
  }

  return {
    group: root,
    updateReflections,
    update,
  };
}
