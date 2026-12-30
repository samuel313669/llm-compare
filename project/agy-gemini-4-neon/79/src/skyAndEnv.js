import * as THREE from 'three';
import { PALETTE, SUN_DIR, SKY_HORIZON_COLOR, SKY_ZENITH_COLOR, createRNG } from './palette.js';
import { VoxelBatcher, MAT } from './voxelEngine.js';
import { SharedUniforms, createWaterMaterial } from './materials.js';

/**
 * Builds the Anime Summer Sky Dome, towering sculpted Cumulus Clouds,
 * vast turquoise-to-azure Coastal Bay, Sailboats & Cruise Ship,
 * distant Coastal City Skyline, Western Green Hills, and Southern Palm Boulevard.
 */
export function buildSkyAndEnvironment(scene, voxelMat) {
  const envGroup = new THREE.Group();
  envGroup.name = 'SkyAndEnvironment';
  scene.add(envGroup);

  // 1. Procedural Summer Anime Sky Dome (bright cerulean zenith -> pale cyan-white horizon + cirrus + sun glow)
  const skyGeo = new THREE.SphereGeometry(960, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: SharedUniforms.uTime,
      uSunDir: SharedUniforms.uSunDir,
      uZenith: { value: new THREE.Color(0x1076f0) },
      uMidSky: { value: new THREE.Color(0x3ec2ff) },
      uHorizon: { value: new THREE.Color(0xc2f2ff) },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uMidSky;
      uniform vec3 uHorizon;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }
      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Luminous anime summer sky gradient
        vec3 col = mix(uHorizon, uMidSky, smoothstep(0.0, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.18, 0.78, h));

        // Below horizon blends softly into sunlit ocean mist
        if (d.y < 0.0) {
          col = mix(uHorizon, vec3(0.62, 0.89, 0.98), clamp(-d.y * 4.0, 0.0, 1.0));
        }

        // High-altitude wispy cirrus streaks
        if (d.y > 0.10) {
          vec2 cuv = d.xz / (d.y + 0.16) * 1.45;
          cuv.x += uTime * 0.008;
          float n1 = noise2(vec2(cuv.x * 0.9, cuv.y * 3.8));
          float n2 = noise2(vec2(cuv.x * 2.1 + 4.1, cuv.y * 7.2 - 1.3));
          float cirrus = smoothstep(0.58, 0.86, n1 * 0.65 + n2 * 0.35) * smoothstep(0.10, 0.35, d.y) * (1.0 - smoothstep(0.65, 0.95, d.y));
          col = mix(col, vec3(0.99, 1.0, 1.0), cirrus * 0.34);
        }

        // Warm-white afternoon sun disc & soft dreamy halo
        float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
        float halo = pow(sunCos, 8.0) * 0.26 + pow(sunCos, 48.0) * 0.35;
        float disc = smoothstep(0.9965, 0.9985, sunCos);
        col += vec3(1.0, 0.98, 0.90) * halo + vec3(1.0, 1.0, 0.96) * disc * 0.95;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  envGroup.add(skyMesh);

  // 2. Sculpted Towering Anime Cumulus Clouds (pure white sunlit tops, flat pale blue-grey bases, bright sun rims)
  const cloudMat = new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: SharedUniforms.uSunDir,
      uSkyHorizon: SharedUniforms.uSkyHorizon,
    },
    vertexShader: `
      varying vec3 vWNorm;
      varying vec3 vWPos;
      varying float vLocalY;
      void main() {
        vLocalY = position.y;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWPos = wp.xyz;
        vWNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uSkyHorizon;
      varying vec3 vWNorm;
      varying vec3 vWPos;
      varying float vLocalY;
      void main() {
        vec3 N = normalize(vWNorm);
        vec3 V = normalize(cameraPosition - vWPos);
        float sunDot = dot(N, normalize(uSunDir)) * 0.5 + 0.5;
        float heightFade = smoothstep(-0.35, 0.45, N.y);

        // Flat cool pale blue-grey underside -> dazzling pure white sunlit upper dome
        vec3 baseCol = vec3(0.75, 0.86, 0.96);
        vec3 midCol = vec3(0.95, 0.98, 1.0);
        vec3 topCol = vec3(1.0, 1.0, 1.0);

        vec3 col = mix(baseCol, midCol, smoothstep(0.18, 0.58, heightFade * 0.65 + sunDot * 0.35));
        col = mix(col, topCol, smoothstep(0.55, 0.85, sunDot * 0.55 + heightFade * 0.45));

        // Translucent bright silver-gold sunlight rim around cloud puffs
        float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.4);
        col += vec3(0.14, 0.14, 0.12) * rim * (0.4 + 0.6 * sunDot);

        // Gentle atmospheric blend at far horizon
        float dist = length(cameraPosition - vWPos);
        col = mix(col, uSkyHorizon, smoothstep(460.0, 920.0, dist) * 0.42);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const clouds = [];
  const cloudDefs = [
    // Massive heroic summer cumulonimbus towering right behind Slide Mountain, Sky Tower & Bay!
    { x: -18, y: 68, z: -380, scale: 1.75, puffs: 15, tall: 1.65, speed: 1.2 },
    { x: -245, y: 66, z: -310, scale: 1.45, puffs: 12, tall: 1.4, speed: 1.0 },
    { x: 240, y: 66, z: -300, scale: 1.55, puffs: 13, tall: 1.5, speed: 1.15 },
    { x: 400, y: 64, z: -55, scale: 1.35, puffs: 11, tall: 1.2, speed: 0.95 },
    { x: -390, y: 64, z: -70, scale: 1.3, puffs: 10, tall: 1.25, speed: 1.05 },
    { x: 300, y: 74, z: 230, scale: 1.2, puffs: 9, tall: 1.05, speed: 0.9 },
    { x: -280, y: 74, z: 230, scale: 1.15, puffs: 9, tall: 1.0, speed: 0.85 },
    { x: 40, y: 86, z: 360, scale: 1.25, puffs: 9, tall: 1.1, speed: 1.1 },
    // Mid-high drifting bright cumulus tufts
    { x: -125, y: 108, z: -210, scale: 0.95, puffs: 8, tall: 1.0, speed: 1.4 },
    { x: 160, y: 102, z: -180, scale: 0.95, puffs: 8, tall: 1.05, speed: 1.35 },
  ];

  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  const rng = createRNG(4419);

  for (const cd of cloudDefs) {
    const cg = new THREE.Group();
    cg.position.set(cd.x, cd.y, cd.z);

    for (let i = 0; i < cd.puffs; i++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const ang = (i / cd.puffs) * Math.PI * 2 + rng() * 0.5;
      const rad = (i === 0 ? 0 : (14 + rng() * 28)) * cd.scale;
      const px = Math.cos(ang) * rad * 1.35;
      const pz = Math.sin(ang) * rad * 0.72;
      const isCenter = i < Math.ceil(cd.puffs * 0.45);
      const py = isCenter ? (12 + rng() * 24 * cd.tall) * cd.scale : (rng() * 8) * cd.scale;
      const sx = (16 + rng() * 14) * cd.scale;
      const sy = (isCenter ? (14 + rng() * 16) * cd.tall : (9 + rng() * 6)) * cd.scale;
      const sz = (14 + rng() * 12) * cd.scale;
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      cg.add(m);
    }
    envGroup.add(cg);
    clouds.push({ group: cg, baseX: cd.x, baseZ: cd.z, speed: cd.speed });
  }

  // 3. Surrounding Coastal Ocean Bay (vivid bright tropical turquoise shelf -> vibrant anime azure sea!)
  const oceanGeo = new THREE.PlaneGeometry(1750, 1750, 88, 88);
  oceanGeo.rotateX(-Math.PI / 2);
  const oPos = oceanGeo.attributes.position;
  const oDepth = new Float32Array(oPos.count);
  for (let i = 0; i < oPos.count; i++) {
    oDepth[i] = 0.5;
  }
  oceanGeo.setAttribute('aDepth', new THREE.BufferAttribute(oDepth, 1));
  const oceanMat = createWaterMaterial(3, {
    shallowColor: 0x1bf2ed,
    deepColor: 0x0672dc,
    opacity: 0.98,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(160, -1.5, -140);
  envGroup.add(oceanMesh);

  // 4. Static Distant Landscape Batcher (City Skyline, Western Green Ridge, Entrance Boulevard, Coastal Landmass)
  const envBatch = new VoxelBatcher(0.5);

  // Southern land base & Tree-lined Entrance Boulevard (z = +120..+290, x = -220..+175)
  envBatch.addBox(-220, -2.5, 120, 175, -0.25, 290, PALETTE.grassMid, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });
  // West coastal landmass extending under western hills (x = -460..-170, z = -280..+290)
  envBatch.addBox(-460, -2.5, -280, -170, -0.25, 290, PALETTE.grassLush, { mat: MAT.FOLIAGE, voxelSize: 0.5, skipBottom: true });

  // Tree-lined Entrance Avenue (z = +120..+280, x = -18..+18)
  envBatch.addBox(-16, -0.25, 120, 16, 0.25, 280, PALETTE.roadLight, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  // Sidewalks
  envBatch.addBox(-21, -0.25, 120, -16, 0.5, 280, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  envBatch.addBox(16, -0.25, 120, 21, 0.5, 280, PALETTE.plazaTileLight, { mat: MAT.TILE, voxelSize: 0.5, skipBottom: true });
  // Center white boulevard median & flower strip
  envBatch.addBox(-2.0, 0.25, 128, 2.0, 0.75, 276, PALETTE.whiteWarm, { mat: MAT.TILE, voxelSize: 0.5 });
  envBatch.addBox(-1.25, 0.75, 130, 1.25, 1.25, 274, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 0.5 });
  // Dashed lane lines
  for (let z = 128; z < 274; z += 12) {
    envBatch.addBox(-9.5, 0.25, z, -8.75, 0.4, z + 6, PALETTE.whitePure, { mat: MAT.PAINT, voxelSize: 0.25 });
    envBatch.addBox(8.75, 0.25, z, 9.5, 0.4, z + 6, PALETTE.whitePure, { mat: MAT.PAINT, voxelSize: 0.25 });
  }
  // Avenue palm trees along both sides (simple crisp distant voxel palms)
  for (let z = 132; z <= 262; z += 18) {
    for (const sx of [-19, 19]) {
      envBatch.addBox(sx - 0.5, 0.5, z - 0.5, sx + 0.5, 9.0, z + 0.5, PALETTE.trunkLight, { mat: MAT.WOOD, voxelSize: 0.5 });
      envBatch.addBox(sx - 3.0, 8.5, z - 3.0, sx + 3.0, 10.5, z + 3.0, PALETTE.palmLight, { mat: MAT.FOLIAGE, voxelSize: 0.5 });
      envBatch.addBox(sx - 2.0, 10.5, z - 2.0, sx + 2.0, 12.0, z + 2.0, PALETTE.palmMid, { mat: MAT.FOLIAGE, voxelSize: 0.5 });
    }
  }

  // Western Organic Rounded Voxel Green Mountain Ridge (§12 "左侧远处是一道绿色的低矮山脊")
  const ridgePeaks = [
    { x: -245, z: -165, r: 58, h: 28 },
    { x: -295, z: -85, r: 68, h: 38 },
    { x: -255, z: 15, r: 54, h: 26 },
    { x: -310, z: 105, r: 64, h: 32 },
    { x: -355, z: -195, r: 78, h: 44 },
    { x: -225, z: -235, r: 48, h: 22 },
  ];
  for (const pk of ridgePeaks) {
    const layers = Math.ceil(pk.h / 4);
    for (let l = 0; l < layers; l++) {
      const f = 1 - l / layers;
      const col = l > layers * 0.6 ? PALETTE.grassBright : (l % 2 === 0 ? PALETTE.hillGreen1 : PALETTE.hillGreen2);
      const rad = Math.max(8, pk.r * Math.pow(f, 0.68));
      envBatch.addSteppedCylinder(pk.x, l * 4 - 0.5, (l + 1) * 4, pk.z, rad, col, { mat: MAT.FOLIAGE, voxelSize: 4.0, skipBottom: true });
    }
  }

  // Far North-East Coastal City Skyline (§12 "右后方远处是一座海滨城市的天际线：白色和浅蓝色的高楼")
  envBatch.addBox(45, -2.5, -395, 295, 1.0, -290, PALETTE.sandLight, { mat: MAT.SAND, voxelSize: 2.0, skipBottom: true });
  envBatch.addBox(55, 1.0, -385, 285, 2.5, -298, PALETTE.grassBright, { mat: MAT.FOLIAGE, voxelSize: 2.0, skipBottom: true });

  const cityRng = createRNG(8821);
  for (let i = 0; i < 32; i++) {
    const bx = 65 + i * 6.8 + (cityRng() - 0.5) * 3.5;
    const bz = -312 - cityRng() * 68;
    const bw = 9 + Math.floor(cityRng() * 8);
    const bd = 9 + Math.floor(cityRng() * 8);
    const distCenter = Math.abs(i - 15) / 16;
    const bh = Math.round((26 + (1 - distCenter * 0.55) * 66) * (0.65 + cityRng() * 0.55));
    const col = i % 3 === 0 ? PALETTE.cityBlue : PALETTE.cityWhite;
    envBatch.addBox(bx - bw * 0.5, 2.0, bz - bd * 0.5, bx + bw * 0.5, 2.0 + bh, bz + bd * 0.5, col, { mat: MAT.PAINT, voxelSize: 1.0, skipBottom: true });
    if (bh > 50) {
      envBatch.addBox(bx - bw * 0.32, 2.0 + bh, bz - bd * 0.32, bx + bw * 0.32, 2.0 + bh + 9, bz + bd * 0.32, PALETTE.skyLight, { mat: MAT.PAINT, voxelSize: 1.0, skipBottom: true });
      if (bh > 66) {
        envBatch.addBox(bx - 0.5, 2.0 + bh + 9, bz - 0.5, bx + 0.5, 2.0 + bh + 22, bz + 0.5, PALETTE.whitePure, { mat: MAT.METAL, voxelSize: 0.5 });
      }
    }
  }

  const envStaticMesh = new THREE.Mesh(envBatch.buildGeometry(), voxelMat);
  envStaticMesh.receiveShadow = false;
  envGroup.add(envStaticMesh);

  // 5. Distant Animated Sailboats & White Cruise Ship (§12 & §17.1)
  const boats = [];

  function createVoxelSailboat(sailColor) {
    const b = new VoxelBatcher(0.25);
    // Sleek white voxel hull
    b.addBox(-1.25, 0.0, -3.5, 1.25, 1.0, 3.0, PALETTE.whitePure, { mat: MAT.PAINT });
    b.addBox(-0.75, 0.25, 3.0, 0.75, 1.25, 4.25, PALETTE.whitePure, { mat: MAT.PAINT });
    b.addBox(-1.0, 1.0, -2.5, 1.0, 1.5, 1.5, PALETTE.skyBlue, { mat: MAT.PAINT });
    // Mast
    b.addBox(-0.125, 1.0, 0.0, 0.125, 10.5, 0.25, PALETTE.whiteWarm, { mat: MAT.METAL, voxelSize: 0.25 });
    // Stepped triangular mainsail
    for (let h = 0; h < 26; h++) {
      const frac = 1 - h / 26;
      const len = Math.max(0.25, frac * 4.5);
      b.addBox(-0.125, 2.25 + h * 0.3, -len, 0.125, 2.55 + h * 0.3, 0.0, PALETTE.whitePure, { mat: MAT.PAINT });
    }
    // Colorful jib sail in front
    for (let h = 0; h < 20; h++) {
      const frac = 1 - h / 20;
      const len = Math.max(0.25, frac * 3.0);
      b.addBox(-0.125, 2.0 + h * 0.3, 0.25, 0.125, 2.3 + h * 0.3, 0.25 + len, sailColor, { mat: MAT.PAINT });
    }
    const mesh = new THREE.Mesh(b.buildGeometry(), voxelMat);
    return mesh;
  }

  const sailboatSpecs = [
    { x: 185, z: -185, heading: -0.35, speed: 2.2, col: PALETTE.skyBlue },
    { x: 245, z: -105, heading: -2.4, speed: 1.8, col: PALETTE.lemon },
    { x: 215, z: -20, heading: -1.8, speed: 1.9, col: PALETTE.sakura },
    { x: 55, z: -185, heading: 1.45, speed: 2.0, col: PALETTE.mint },
    { x: -65, z: -195, heading: 1.65, speed: 1.7, col: PALETTE.skyLight },
    { x: 120, z: -225, heading: -1.2, speed: 2.1, col: PALETTE.whiteWarm },
  ];
  for (const sb of sailboatSpecs) {
    const mesh = createVoxelSailboat(sb.col);
    mesh.position.set(sb.x, -1.45, sb.z);
    mesh.rotation.y = sb.heading;
    envGroup.add(mesh);
    boats.push({ mesh, baseX: sb.x, baseZ: sb.z, heading: sb.heading, speed: sb.speed, isCruise: false });
  }

  // Grand White Voxel Cruise Ship gliding prominently in the outer bay!
  const cb = new VoxelBatcher(0.5);
  cb.addBox(-6.5, 0.0, -24.0, 6.5, 4.5, 22.0, PALETTE.whitePure, { mat: MAT.PAINT });
  cb.addBox(-4.5, 0.5, 22.0, 4.5, 5.0, 28.0, PALETTE.whitePure, { mat: MAT.PAINT });
  cb.addBox(-2.0, 1.0, 28.0, 2.0, 5.0, 32.0, PALETTE.whitePure, { mat: MAT.PAINT });
  cb.addBox(-6.75, 2.0, -24.0, 6.75, 3.0, 23.0, PALETTE.skyBlue, { mat: MAT.PAINT });
  cb.addBox(-5.5, 4.5, -21.0, 5.5, 8.5, 19.0, PALETTE.whiteWarm, { mat: MAT.PAINT });
  cb.addBox(-5.75, 5.5, -20.0, 5.75, 7.0, 18.0, PALETTE.skyDeep, { mat: MAT.TILE });
  cb.addBox(-4.5, 8.5, -18.0, 4.5, 12.0, 14.0, PALETTE.whitePure, { mat: MAT.PAINT });
  cb.addBox(-4.75, 9.5, -17.0, 4.75, 10.75, 13.0, PALETTE.skyLight, { mat: MAT.TILE });
  cb.addBox(-3.5, 12.0, -12.0, 3.5, 14.5, 9.0, PALETTE.whitePure, { mat: MAT.PAINT });
  cb.addBox(-1.5, 14.5, -6.0, 1.5, 19.5, -1.0, PALETTE.lemon, { mat: MAT.PAINT });
  cb.addBox(-1.75, 18.5, -6.5, 1.75, 20.0, -0.5, PALETTE.skyBlue, { mat: MAT.PAINT });
  cb.addBox(-6.0, 12.0, 10.0, 6.0, 14.0, 13.5, PALETTE.whitePure, { mat: MAT.PAINT });
  const cruiseMesh = new THREE.Mesh(cb.buildGeometry(), voxelMat);
  cruiseMesh.position.set(105, -1.4, -220);
  cruiseMesh.rotation.y = Math.PI * 0.45;
  envGroup.add(cruiseMesh);
  boats.push({ mesh: cruiseMesh, baseX: 105, baseZ: -220, heading: Math.PI * 0.45, speed: 1.4, isCruise: true });

  // Pure deterministic update function for clouds, sailboats, and cruise ship
  function update(time) {
    for (const c of clouds) {
      // Gentle slow drift across the sky
      const drift = ((time * c.speed + 200) % 700) - 200;
      c.group.position.x = c.baseX + drift * 0.22;
      c.group.position.z = c.baseZ + drift * 0.08;
    }
    for (const b of boats) {
      // Smooth deterministic oscillation/cruising path
      const travel = Math.sin(time * 0.015 * b.speed) * (b.isCruise ? 55 : 26);
      b.mesh.position.x = b.baseX + Math.sin(b.heading) * travel;
      b.mesh.position.z = b.baseZ + Math.cos(b.heading) * travel;
      b.mesh.position.y = -1.42 + Math.sin(time * 1.1 + b.baseX * 0.1) * (b.isCruise ? 0.08 : 0.14);
      b.mesh.rotation.z = Math.sin(time * 1.3 + b.baseZ * 0.1) * (b.isCruise ? 0.012 : 0.045);
    }
  }

  return { group: envGroup, update };
}
