import * as THREE from 'three';
import { PAL } from '../voxel/palette.js';
import { VoxelSpace } from '../voxel/VoxelSpace.js';
import { buildMeshesFromVoxelSpace } from '../voxel/materials.js';
import { addVoxelPalmTree, addVoxelFoliageCluster, detRand } from '../voxel/prefabs.js';
import { sharedShaderUniforms } from '../voxel/materials.js';
import { detHash } from '../park/events.js';

export class SkyAndEnvironment {
  constructor(scene, materialSet) {
    this.scene = scene;
    this.materialSet = materialSet;
    this.group = new THREE.Group();
    this.group.name = 'sky-and-environment';
    scene.add(this.group);

    this.clouds = [];
    this.boats = [];
    this.cruiseShip = null;

    this._buildSkyDome();
    this._buildVoxelClouds();
    this._buildBaySea();
    this._buildParkPerimeterAndBoulevard();
    this._buildCitySkylineAndRidge();
    this._buildShips();
  }

  _buildSkyDome() {
    const geo = new THREE.SphereGeometry(1200, 40, 28);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: sharedShaderUniforms.uTime,
        uSunDir: sharedShaderUniforms.uSunDir,
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldDir;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldDir = position;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        varying vec3 vWorldDir;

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
          vec3 dir = normalize(vWorldDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Summer anime sky gradient: luminous pale cyan-white horizon -> saturated azure zenith
          vec3 horizonCol = vec3(0.84, 0.96, 1.0);
          vec3 midCol = vec3(0.36, 0.76, 0.98);
          vec3 zenithCol = vec3(0.10, 0.54, 0.92);

          vec3 sky = mix(horizonCol, midCol, smoothstep(0.0, 0.34, h));
          sky = mix(sky, zenithCol, smoothstep(0.28, 0.88, h));

          // Soft sun halo glow
          float sunAmt = max(dot(dir, uSunDir), 0.0);
          sky += vec3(1.0, 0.97, 0.86) * pow(sunAmt, 16.0) * 0.25;
          sky += vec3(1.0, 0.99, 0.95) * smoothstep(0.9965, 0.9994, sunAmt) * 0.7;

          // Subtle high-altitude cirrus wisps
          if (dir.y > 0.12) {
            vec2 cUv = dir.xz / (dir.y + 0.18) * 1.4 + vec2(uTime * 0.008, uTime * 0.003);
            float w1 = noise2(cUv * vec2(2.0, 6.5));
            float w2 = noise2(cUv * vec2(4.5, 11.0) + 5.1);
            float cirrus = smoothstep(0.58, 0.84, w1 * 0.65 + w2 * 0.35) * smoothstep(0.12, 0.45, dir.y);
            sky = mix(sky, vec3(0.97, 0.99, 1.0), cirrus * 0.36);
          }

          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
    const dome = new THREE.Mesh(geo, mat);
    dome.name = 'summer-sky-dome';
    this.group.add(dome);
  }

  _buildVoxelClouds() {
    // Custom voxel cloud shader: pure sunlit white tops, crisp pale-blue flat underside, bright rim!
    const cloudMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.0,
      emissive: new THREE.Color(0xdbeafe),
      emissiveIntensity: 0.28,
    });

    const createCloudMesh = (seed, w, h, d) => {
      const vs = new VoxelSpace(2.0); // 2m macro sky-voxel blocks (still crisp voxel silhouettes at y=120m)
      const cx = 0, cy = 0, cz = 0;
      const puffs = 5;
      for (let p = 0; p < puffs; p++) {
        const px = (detHash(seed + p * 7) - 0.5) * w * 0.9;
        const py = detHash(seed + p * 11) * h * 0.55;
        const pz = (detHash(seed + p * 13) - 0.5) * d * 0.7;
        const rx = w * (0.28 + detHash(seed + p * 3) * 0.25);
        const ry = h * (0.35 + detHash(seed + p * 5) * 0.35);
        const rz = d * (0.32 + detHash(seed + p * 9) * 0.25);
        vs.fillEllipsoid(cx + px, cy + py, cz + pz, rx, ry, rz, (ix, iy, iz, ny) => {
          // Flat bottom cumulus cut at iy < 0
          if (iy < 0) return -1;
          if (iy <= 1) return PAL.SKY_PALE; // flat pale-blue cloud belly
          return ny > 0.2 ? PAL.EMIT_WHITE : PAL.WHITE_COOL;
        });
      }
      const grp = buildMeshesFromVoxelSpace(vs, { paint: cloudMat, emissive: cloudMat }, {
        castShadow: false,
        receiveShadow: false,
        name: `cumulus-cloud-${seed}`,
      });
      return grp;
    };

    const cloudSpecs = [
      { x: -180, y: 88, z: -460, w: 72, h: 32, d: 44, seed: 11 },
      { x: -35, y: 92, z: -510, w: 88, h: 38, d: 50, seed: 22 },
      { x: 115, y: 86, z: -440, w: 74, h: 32, d: 46, seed: 33 },
      { x: -290, y: 84, z: -320, w: 66, h: 28, d: 42, seed: 44 },
      { x: -105, y: 96, z: -360, w: 62, h: 28, d: 40, seed: 55 },
      { x: 45, y: 94, z: -370, w: 70, h: 32, d: 44, seed: 66 },
    ];

    for (const sp of cloudSpecs) {
      const m = createCloudMesh(sp.seed, sp.w, sp.h, sp.d);
      m.position.set(sp.x, sp.y, sp.z);
      this.group.add(m);
      this.clouds.push({ mesh: m, baseX: sp.x, baseY: sp.y, baseZ: sp.z });
    }
  }

  _buildBaySea() {
    // Broad bay sea surrounding Back (-Z) and Right (+X) fading seamlessly into horizon sky
    const geo = new THREE.PlaneGeometry(2600, 2600, 80, 80);
    geo.rotateX(-Math.PI / 2);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: sharedShaderUniforms.uTime,
        uSunDir: sharedShaderUniforms.uSunDir,
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          wp.y += sin(wp.x * 0.08 + uTime * 1.4) * 0.14 + cos(wp.z * 0.09 - uTime * 1.1) * 0.14;
          vWPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uSunDir;
        varying vec3 vWPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 41.3);
          return fract(p.x * p.y);
        }

        void main() {
          if (vWPos.x > -172.0 && vWPos.x < 171.0 && vWPos.z > -121.0 && vWPos.z < 122.0) {
            discard;
          }
          if (vWPos.x < -172.0 && vWPos.z > -245.0) discard;
          if (vWPos.z > 121.0 && vWPos.x < 172.0) discard;

          float distToPark = max(
            max(-120.0 - vWPos.z, 0.0),
            max(vWPos.x - 170.0, 0.0)
          );

          vec3 shallowSea = vec3(0.24, 0.85, 0.88);
          vec3 deepSea = vec3(0.06, 0.58, 0.84);
          vec3 col = mix(shallowSea, deepSea, smoothstep(0.0, 110.0, distToPark));

          // Soft organic sun wave glints near shore fading cleanly with distance
          float waveBand = sin(vWPos.z * 0.25 + vWPos.x * 0.08 - uTime * 1.6) * 0.5 + 0.5;
          float shoreFoam = (1.0 - smoothstep(0.0, 6.0, distToPark)) * step(0.45, waveBand);
          col = mix(col, vec3(0.95, 0.99, 1.0), shoreFoam * 0.65);

          float distCam = length(vWPos.xz);
          float nearFade = 1.0 - smoothstep(140.0, 420.0, distCam);
          vec2 rotUv = vec2(vWPos.x * 0.7 - vWPos.z * 0.7, vWPos.x * 0.7 + vWPos.z * 0.7);
          float sp = hash21(floor(rotUv * 0.35) + floor(uTime * 3.0) * 0.13);
          col += vec3(0.95) * step(0.986, sp) * 0.42 * nearFade;

          // Seamless aerial perspective fade into sky horizon color (no hard square edge!)
          float fogFactor = smoothstep(260.0, 920.0, distCam);
          vec3 horizonSky = vec3(0.84, 0.96, 1.0);
          col = mix(col, horizonSky, fogFactor);
          float alpha = mix(0.94, 0.0, smoothstep(680.0, 1180.0, distCam));

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const sea = new THREE.Mesh(geo, mat);
    sea.position.set(160, -1.25, -160);
    sea.name = 'bay-sea';
    sea.renderOrder = 1;
    this.group.add(sea);
  }

  _buildParkPerimeterAndBoulevard() {
    // 1. Coarse 2.0m voxels for distant mainland grass skirt & western green mountain ridge
    const vsMacro = new VoxelSpace(2.0);
    vsMacro.fillBox(-520, -1.5, -245, -170, 0.5, 320, PAL.GRASS_MID);
    vsMacro.fillBox(-170, -1.5, 120, 172, 1.0, 320, PAL.GRASS_SUN);

    for (let z = -230; z <= 220; z += 18) {
      const h = 15 + Math.sin(z * 0.024) * 6 + detRand(z) * 4;
      const cx = -275 - Math.cos(z * 0.02) * 24;
      vsMacro.fillEllipsoid(cx, 0, z, 52, h, 36, (ix, iy, iz, ny) => {
        if (iy < 0) return -1;
        return ny > 0.35 ? PAL.GRASS_MID : PAL.GRASS_SHADE;
      });
    }
    this.group.add(buildMeshesFromVoxelSpace(vsMacro, this.materialSet, {
      castShadow: false,
      receiveShadow: true,
      skipBottomFaces: true,
      computeAO: false,
      name: 'outer-macro-landscape',
    }));

    // 2. Crisp 0.5m voxels for park seawall, white perimeter fence, boulevard, palms (WITH crowns!) & flowers
    const vs = new VoxelSpace(0.5);
    vs.fillBox(-172, -3, -122, 172, 0.5, -119, PAL.ROCK_MID);
    vs.fillBox(169, -3, -122, 172, 0.5, 122, PAL.ROCK_MID);
    for (let x = -168; x <= 168; x += 2) {
      if (Math.abs(x) > 22) {
        vs.fillBox(x, 1.5, 118.5, x + 1.5, 2.5, 119.5, PAL.WHITE_WARM);
      }
      vs.fillBox(x, 0.0, -119.5, x + 1.5, 1.0, -118.5, PAL.WHITE_WARM);
    }
    for (let z = -118; z <= 118; z += 2) {
      vs.fillBox(-169.5, 0.5, z, -168.5, 1.5, z + 1.5, PAL.WHITE_WARM);
      vs.fillBox(168.5, 0.0, z, 169.5, 1.0, z + 1.5, PAL.WHITE_WARM);
    }

    // Southern Tree-Lined Boulevard leading to Main Gate (x in [-18, +18], z in [120, 260])
    vs.fillBox(-16, 1.0, 120, 16, 1.5, 260, PAL.TILE_CREAM);
    vs.fillBox(-2, 1.0, 134, 2, 1.65, 255, PAL.GRASS_SUN);
    for (let z = 140; z <= 252; z += 16) {
      const tipL = addVoxelPalmTree(vs, -19, 1.5, z, 8.5, -0.5, 0.2, z);
      const tipR = addVoxelPalmTree(vs, 19, 1.5, z, 8.5, 0.5, -0.2, z + 3);
      for (const tip of [tipL, tipR]) {
        for (let f = 0; f < 6; f++) {
          const ang = (f / 6) * Math.PI * 2 + z * 0.2;
          for (let s = 1; s <= 6; s++) {
            const u = s / 6;
            const d = s * 0.5;
            const ay = Math.sin(u * Math.PI * 0.85) * 0.9 - u * u * 1.1;
            vs.setWorld(tip.topX + Math.cos(ang) * d, tip.topY + ay, tip.topZ + Math.sin(ang) * d, u > 0.5 ? PAL.PALM_SUN : PAL.PALM_MID);
          }
        }
      }
      addVoxelFoliageCluster(vs, 0, 1.65, z, 1.6, 1.0, 1.8, z, true);
    }

    const envMesh = buildMeshesFromVoxelSpace(vs, this.materialSet, {
      castShadow: false,
      receiveShadow: true,
      skipBottomFaces: true,
      computeAO: false,
      name: 'outer-landscape-boulevard',
    });
    this.group.add(envMesh);
  }

  _buildCitySkylineAndRidge() {
    // Distant Coastal City Skyline clustered cleanly along the right-rear bay horizon
    const vs = new VoxelSpace(2.0);
    const buildings = [
      { x: 64, z: -420, w: 18, d: 18, h: 42, pal: PAL.WHITE_COOL, top: PAL.SKY_PALE },
      { x: 88, z: -445, w: 22, d: 20, h: 64, pal: PAL.SKY_ICE, top: PAL.SKY_BRIGHT },
      { x: 114, z: -415, w: 18, d: 18, h: 48, pal: PAL.WHITE_WARM, top: PAL.SKY_PALE },
      { x: 138, z: -455, w: 24, d: 22, h: 78, pal: PAL.SKY_PALE, top: PAL.WHITE_WARM },
      { x: 168, z: -430, w: 20, d: 20, h: 56, pal: PAL.WHITE_COOL, top: PAL.SKY_BRIGHT },
      { x: 196, z: -460, w: 24, d: 22, h: 68, pal: PAL.SKY_ICE, top: PAL.SKY_PALE },
      { x: 224, z: -420, w: 20, d: 18, h: 44, pal: PAL.WHITE_WARM, top: PAL.SKY_PALE },
    ];
    for (const b of buildings) {
      vs.fillBox(b.x - b.w * 0.5, -2, b.z - b.d * 0.5, b.x + b.w * 0.5, b.h, b.z + b.d * 0.5, b.pal);
      vs.fillBox(b.x - b.w * 0.35, b.h, b.z - b.d * 0.35, b.x + b.w * 0.35, b.h + 8, b.z + b.d * 0.35, b.top);
    }

    // Soft aerial-perspective material for distant city skyline
    const cityMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      color: 0xdbeeff,
      emissive: 0xbae6fd,
      emissiveIntensity: 0.32,
    });
    const cityMesh = buildMeshesFromVoxelSpace(vs, { paint: cityMat }, {
      castShadow: false,
      receiveShadow: false,
      name: 'coastal-city-skyline',
    });
    this.group.add(cityMesh);
  }

  _buildShips() {
    // 4 White Voxel Sailboats + 1 White & Sky-Blue Voxel Cruise Ship gliding on the bay
    const makeSailboat = (accentPal, seed) => {
      const vs = new VoxelSpace(0.25);
      vs.fillBox(-1.25, 0, -3.5, 1.25, 1.0, 3.5, PAL.WHITE_WARM);
      vs.fillBox(-0.75, 0.25, 3.5, 0.75, 1.0, 5.0, PAL.WHITE_WARM);
      vs.fillBox(-1.25, 1.0, -3.5, 1.25, 1.25, 3.5, accentPal);
      // Mast & stepped triangular voxel sail
      vs.fillBox(-0.125, 1.25, -0.125, 0.125, 9.5, 0.125, PAL.WHITE_TRIM);
      for (let iy = 0; iy < 28; iy++) {
        const len = Math.max(0.25, (1 - iy / 28) * 4.5);
        vs.fillBox(-0.125, 2.25 + iy * 0.25, -len, 0.125, 2.5 + iy * 0.25, 0.0, PAL.WHITE_WARM);
      }
      const mesh = buildMeshesFromVoxelSpace(vs, this.materialSet, { name: `sailboat-${seed}` });
      this.group.add(mesh);
      return mesh;
    };

    const boatConfigs = [
      { cx: -65, cz: -215, rx: 38, rz: 16, speed: 0.06, phase: 0.1, pal: PAL.SKY_BRIGHT },
      { cx: 95, cz: -245, rx: 45, rz: 20, speed: 0.05, phase: 1.7, pal: PAL.YELLOW_LEMON },
      { cx: 255, cz: -95, rx: 22, rz: 48, speed: 0.055, phase: 3.1, pal: PAL.PINK_SAKURA },
      { cx: 270, cz: 75, rx: 20, rz: 42, speed: 0.048, phase: 4.4, pal: PAL.MINT_BRIGHT },
    ];
    for (let i = 0; i < boatConfigs.length; i++) {
      const cfg = boatConfigs[i];
      this.boats.push({ mesh: makeSailboat(cfg.pal, i), ...cfg });
    }

    // Large Voxel Cruise Ship gliding across back-right bay
    const cvs = new VoxelSpace(0.5);
    cvs.fillBox(-4.5, 0, -18, 4.5, 3.0, 18, PAL.WHITE_WARM);
    cvs.fillBox(-3.5, 0.5, 18, 3.5, 3.0, 23, PAL.WHITE_WARM); // bow
    cvs.fillBox(-4.5, 2.5, -18, 4.5, 3.5, 18, PAL.SKY_BRIGHT); // hull stripe
    cvs.fillBox(-3.5, 3.5, -15, 3.5, 7.5, 14, PAL.WHITE_COOL); // cabin decks
    cvs.fillBox(-3.5, 5.0, -15.2, 3.5, 6.0, 14.2, PAL.GLASS_WINDOW); // deck windows
    cvs.fillBox(-2.5, 7.5, -11, 2.5, 10.5, 10, PAL.WHITE_WARM); // upper bridge deck
    cvs.fillBox(-1.5, 10.5, -8, 1.5, 13.5, -4, PAL.SKY_BRIGHT); // funnel
    cvs.fillBox(-1.5, 13.5, -8, 1.5, 14.5, -4, PAL.YELLOW_LEMON); // funnel cap
    this.cruiseShip = buildMeshesFromVoxelSpace(cvs, this.materialSet, { name: 'bay-cruise-ship' });
    this.group.add(this.cruiseShip);
  }

  update(t) {
    // Sync drifting clouds with cloudShadowFactor drift (2.8, 1.1) m/s
    for (const c of this.clouds) {
      const wrapX = ((((c.baseX + t * 2.8) + 420) % 840) + 840) % 840 - 420;
      const wrapZ = ((((c.baseZ + t * 1.1) + 420) % 840) + 840) % 840 - 420;
      c.mesh.position.set(wrapX, c.baseY + Math.sin(t * 0.25 + c.baseX) * 0.8, wrapZ);
    }

    // Sailboats gliding smoothly on bay
    for (const b of this.boats) {
      const a = t * b.speed + b.phase;
      const x = b.cx + Math.cos(a) * b.rx;
      const z = b.cz + Math.sin(a) * b.rz;
      const vx = -Math.sin(a) * b.rx;
      const vz = Math.cos(a) * b.rz;
      b.mesh.position.set(x, -1.25 + Math.sin(t * 1.6 + b.phase) * 0.14, z);
      b.mesh.rotation.y = Math.atan2(vx, vz);
      b.mesh.rotation.z = Math.sin(t * 1.3 + b.phase) * 0.04;
    }

    // Cruise ship cruising slowly across back-right bay
    if (this.cruiseShip) {
      const ct = (t * 0.015) % 1;
      const sx = THREE.MathUtils.lerp(-140, 320, Math.sin(ct * Math.PI * 2) * 0.5 + 0.5);
      const sz = -275 + Math.cos(ct * Math.PI * 2) * 18;
      const dir = Math.cos(ct * Math.PI * 2) >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      this.cruiseShip.position.set(sx, -1.3, sz);
      this.cruiseShip.rotation.y = dir;
    }
  }
}
