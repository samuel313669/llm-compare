import * as THREE from 'three';
import {
  MAIN_ISLAND,
  DISTANT_SILHOUETTES,
  createRng,
  fbm2D,
} from './config.js';

export const SUN_DIRECTION = new THREE.Vector3(-195, 118, 138).normalize();

export function buildEnvironment(scene, mats) {
  const group = new THREE.Group();
  group.name = 'Environment';
  group.userData.dynamic = true;

  // Exponential aerial perspective fog keeping foreground sharp and distant islands softly veiled
  scene.fog = new THREE.FogExp2(0xdad1de, 0.00072);

  // 1. Custom Atmospheric Sky Dome (late-afternoon golden-peach west -> cerulean zenith)
  const skyGeo = new THREE.SphereGeometry(980, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: SUN_DIRECTION.clone() },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform float uTime;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.35, 1.0);
        float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);

        // Rich azure-cerulean sky transitioning to warm peach-gold horizon
        vec3 zenith = vec3(0.15, 0.33, 0.64);
        vec3 midSky = vec3(0.42, 0.61, 0.86);
        vec3 horizon = vec3(0.95, 0.77, 0.56);
        vec3 lowerMist = vec3(0.64, 0.67, 0.82);

        vec3 col = mix(horizon, midSky, smoothstep(-0.04, 0.16, h));
        col = mix(col, zenith, smoothstep(0.14, 0.68, h));
        if (h < -0.02) {
          col = mix(horizon, lowerMist, smoothstep(-0.02, -0.3, h));
        }

        // Warm western afternoon solar glow & disc
        col += vec3(1.0, 0.62, 0.28) * pow(sunAmt, 5.0) * 0.45;
        col += vec3(1.0, 0.88, 0.62) * pow(sunAmt, 36.0) * 0.6;
        col += vec3(1.0, 0.96, 0.86) * smoothstep(0.9965, 0.9992, sunAmt) * 1.2;

        // Subtle high cirrus wisps (fast analytic waves)
        if (dir.y > 0.0) {
          vec2 uv = dir.xz / (dir.y + 0.25) * 1.9 + vec2(uTime * 0.008, uTime * 0.004);
          float c1 = 0.5 + 0.28 * sin(uv.x * 1.7 + sin(uv.y * 1.3)) + 0.22 * cos(uv.y * 2.3 - uv.x * 0.9);
          float band = smoothstep(0.56, 0.88, c1) * smoothstep(0.0, 0.22, dir.y) * (1.0 - smoothstep(0.5, 0.88, dir.y));
          vec3 cloudTint = mix(vec3(0.94, 0.91, 0.96), vec3(1.0, 0.84, 0.64), pow(sunAmt, 2.0));
          col = mix(col, cloudTint, band * 0.32);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'SkyDome';
  group.add(skyDome);

  // 2. Three-point Stylized Fantasy Lighting + Bright Cloud-Sea Bounce Light from Below
  const hemiLight = new THREE.HemisphereLight(0x9bc4ff, 0x7e94ce, 1.08);
  group.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffcf82, 2.85);
  sunLight.position.copy(SUN_DIRECTION).multiplyScalar(260);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 40;
  sunLight.shadow.camera.far = 560;
  const sBounds = 172;
  sunLight.shadow.camera.left = -sBounds;
  sunLight.shadow.camera.right = sBounds;
  sunLight.shadow.camera.top = sBounds;
  sunLight.shadow.camera.bottom = -sBounds;
  sunLight.shadow.bias = -0.00055;
  sunLight.shadow.normalBias = 0.045;
  group.add(sunLight);

  const coolFill = new THREE.DirectionalLight(0x7aa0f5, 0.62);
  coolFill.position.set(170, 50, -155);
  group.add(coolFill);

  // Upward luminous cloud bounce lighting up inverted rock strata, Guardian Niche & chains
  const cloudBounce = new THREE.DirectionalLight(0xa3b9ef, 0.72);
  cloudBounce.position.set(18, -145, 92);
  group.add(cloudBounce);

  // 3. Moving High-Altitude Cloud Shadow Casters (real soft drifting shadows across the city!)
  const shadowCasterMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const shadowCasters = [];
  const shadowSpecs = [
    { rx: 32, rz: 22, phase: 0.0, latOffset: -18, yOff: 95 },
    { rx: 46, rz: 28, phase: 0.48, latOffset: 10, yOff: 102 },
    { rx: 28, rz: 20, phase: 0.78, latOffset: 38, yOff: 92 },
  ];
  const casterGeo = new THREE.CircleGeometry(1, 16);
  casterGeo.rotateX(-Math.PI / 2);
  for (const spec of shadowSpecs) {
    const m = new THREE.Mesh(casterGeo, shadowCasterMat);
    m.scale.set(spec.rx, 1, spec.rz);
    m.castShadow = true;
    m.receiveShadow = false;
    group.add(m);
    shadowCasters.push({ mesh: m, spec });
  }

  // 4. Volumetric Sunbeam God-Ray Shafts slanting down from cloud gaps
  const beamGroup = new THREE.Group();
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xffdca0) },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalV);
        vec3 v = normalize(vViewPos);
        float edge = pow(abs(dot(n, v)), 1.9);
        float vFade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.65, 1.0, vUv.y));
        float shimmer = 0.85 + 0.15 * sin(uTime * 0.45 + vUv.x * 12.0);
        float alpha = edge * vFade * 0.085 * shimmer;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const beamTargets = [
    { pos: new THREE.Vector3(-42, 48, 32), topR: 9, botR: 22, len: 185 },
    { pos: new THREE.Vector3(24, 52, -18), topR: 11, botR: 26, len: 195 },
    { pos: new THREE.Vector3(-92, 32, 48), topR: 8, botR: 19, len: 170 },
    { pos: new THREE.Vector3(82, 24, 88), topR: 9, botR: 22, len: 175 },
  ];
  const beamQuat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    SUN_DIRECTION
  );
  for (const b of beamTargets) {
    const geo = new THREE.CylinderGeometry(b.topR, b.botR, b.len, 14, 1, true);
    const mesh = new THREE.Mesh(geo, beamMat);
    mesh.position.copy(b.pos).addScaledVector(SUN_DIRECTION, b.len * 0.12);
    mesh.quaternion.copy(beamQuat);
    beamGroup.add(mesh);
  }
  group.add(beamGroup);

  // 5. Billowing Animated Sea of Clouds (Vertex-animated Base Deck + Smooth Opaque Cumulus Domes)
  const seaSize = 1600;
  const seaGeo = new THREE.PlaneGeometry(seaSize, seaSize, 56, 56);
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: SUN_DIRECTION.clone() },
    },
    vertexShader: `
      uniform float uTime;
      varying float vWave;
      varying float vDist;
      varying vec3 vNormalW;
      void main() {
        vec3 p = position;
        float dist = length(p.xz);
        float w1 = sin(p.x * 0.025 + uTime * 0.22) * cos(p.z * 0.022 - uTime * 0.16);
        float w2 = sin((p.x + p.z) * 0.048 + uTime * 0.31) * 0.55;
        float disp = (w1 + w2) * 4.5;
        p.y += disp;
        vWave = disp;
        vDist = dist;
        vNormalW = normalize(vec3(
          -cos(p.x * 0.025 + uTime * 0.22) * 0.14,
          1.0,
          sin(p.z * 0.022 - uTime * 0.16) * 0.14
        ));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      varying float vWave;
      varying float vDist;
      varying vec3 vNormalW;
      void main() {
        float light = clamp(dot(normalize(vNormalW), normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);
        float crest = smoothstep(-4.5, 4.5, vWave);
        vec3 valleyCol = vec3(0.45, 0.51, 0.72);
        vec3 midCol = vec3(0.78, 0.80, 0.90);
        vec3 crestCol = vec3(0.99, 0.91, 0.80);

        vec3 col = mix(valleyCol, midCol, crest);
        col = mix(col, crestCol, smoothstep(0.40, 0.95, crest * 0.65 + light * 0.45));

        float horizonFade = smoothstep(320.0, 740.0, vDist);
        col = mix(col, vec3(0.88, 0.80, 0.78), horizonFade);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.y = MAIN_ISLAND.cloudSeaY - 4;
  seaMesh.receiveShadow = true;
  group.add(seaMesh);

  // Smooth opaque cumulus cloud pillows emerging naturally out of the sea of clouds (zero overdraw!)
  const rng = createRng(4117);
  const puffCount = 105;
  const puffGeo = new THREE.SphereGeometry(1, 10, 7);
  const puffMat = new THREE.MeshLambertMaterial({
    color: 0xfbf6ee,
    emissive: 0x525d8a,
    emissiveIntensity: 0.36,
  });
  const puffMesh = new THREE.InstancedMesh(puffGeo, puffMat, puffCount);
  puffMesh.receiveShadow = true;
  puffMesh.castShadow = false;

  const puffData = [];
  const dummy = new THREE.Object3D();
  const cColor = new THREE.Color();
  for (let i = 0; i < puffCount; i++) {
    const ringBias = i < 90 ? 38 + rng() * 195 : 190 + rng() * 240;
    const angle = rng() * Math.PI * 2;
    const x = Math.cos(angle) * ringBias;
    const z = Math.sin(angle) * ringBias;
    const y = MAIN_ISLAND.cloudSeaY - 5.5 + (rng() - 0.5) * 6.5;
    const sx = 18 + rng() * 32;
    const sy = 4.2 + rng() * 5.2;
    const sz = 16 + rng() * 30;
    const speed = 1.6 + rng() * 2.2;
    const phase = rng() * Math.PI * 2;

    puffData.push({ x, y, z, sx, sy, sz, speed, phase, rotY: rng() * Math.PI * 2 });
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(0, puffData[i].rotY, 0);
    dummy.updateMatrix();
    puffMesh.setMatrixAt(i, dummy.matrix);

    const sunFacing = (-x * 0.6 + z * 0.4) / 280;
    cColor.setRGB(
      THREE.MathUtils.clamp(0.97 + sunFacing * 0.03, 0.86, 1.0),
      THREE.MathUtils.clamp(0.93 + sunFacing * 0.03, 0.82, 0.99),
      THREE.MathUtils.clamp(0.95 - sunFacing * 0.03, 0.86, 0.99)
    );
    puffMesh.setColorAt(i, cColor);
  }
  puffMesh.instanceMatrix.needsUpdate = true;
  if (puffMesh.instanceColor) puffMesh.instanceColor.needsUpdate = true;
  group.add(puffMesh);

  // Localized soft translucent mist wisps right around Main Island base & waterfalls
  const wispGeo = new THREE.PlaneGeometry(1, 1);
  const wispMat = new THREE.MeshBasicMaterial({
    map: mats.textures.cloudTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    color: 0xf7f2fa,
  });
  const wispCount = 16;
  const wispData = [];
  const wispGroup = new THREE.Group();
  for (let i = 0; i < wispCount; i++) {
    const a = (i / wispCount) * Math.PI * 2 + rng() * 0.2;
    const r = 16 + rng() * 44;
    const sp = new THREE.Mesh(wispGeo, wispMat);
    const scale = 18 + rng() * 20;
    sp.scale.set(scale * 1.4, scale * 0.72, 1);
    const base = {
      x: Math.cos(a) * r,
      y: MAIN_ISLAND.cloudSeaY + 1.5 + (rng() - 0.5) * 4,
      z: Math.sin(a) * r,
      phase: rng() * Math.PI * 2,
      speed: 0.9 + rng() * 1.2,
    };
    sp.position.set(base.x, base.y, base.z);
    wispGroup.add(sp);
    wispData.push({ mesh: sp, base });
  }
  group.add(wispGroup);

  // 6. Distant Floating Island Silhouettes veiled gently in horizon aerial perspective
  const distRockMat = new THREE.MeshStandardMaterial({
    color: 0xb6b5c8,
    roughness: 0.95,
    flatShading: true,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const distRoofMat = new THREE.MeshStandardMaterial({
    color: 0xaab4c8,
    roughness: 0.85,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  for (const sil of DISTANT_SILHOUETTES) {
    const silGroup = new THREE.Group();
    silGroup.position.copy(sil.pos);
    silGroup.scale.setScalar(sil.scale);

    const coneGeo = new THREE.CylinderGeometry(28, 3.0, 50, 9, 4);
    const pos = coneGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = fbm2D(vx * 0.08 + sil.pos.x * 0.01, vz * 0.08 + vy * 0.05, 3);
      pos.setXYZ(i, vx * (0.75 + n * 0.5), vy, vz * (0.75 + n * 0.5));
    }
    coneGeo.computeVertexNormals();
    const cone = new THREE.Mesh(coneGeo, distRockMat);
    cone.position.y = -25;
    silGroup.add(cone);

    if (sil.hasTower) {
      const keep = new THREE.Mesh(new THREE.CylinderGeometry(11, 13, 8, 9), distRoofMat);
      keep.position.y = 4;
      silGroup.add(keep);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(8, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5), distRoofMat);
      dome.position.y = 8;
      silGroup.add(dome);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.6, 15, 6), distRoofMat);
      spire.position.y = 18;
      silGroup.add(spire);
    } else {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(9, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.52), distRoofMat);
      dome.position.y = 0;
      silGroup.add(dome);
    }
    group.add(silGroup);
  }

  // 7. Drifting Floating Debris Rocks around Main Island and Satellite Islands
  const debrisCount = 38;
  const debrisGeo = new THREE.DodecahedronGeometry(1, 0);
  const debrisMat = new THREE.MeshStandardMaterial({
    color: 0x6b6461,
    roughness: 0.92,
    flatShading: true,
  });
  const debrisMesh = new THREE.InstancedMesh(debrisGeo, debrisMat, debrisCount);
  debrisMesh.castShadow = true;
  debrisMesh.receiveShadow = true;

  const debrisData = [];
  for (let i = 0; i < debrisCount; i++) {
    const angle = (i / debrisCount) * Math.PI * 2 + rng() * 0.4;
    const rad = i < 24 ? 46 + rng() * 34 : 84 + rng() * 56;
    const baseY = i < 24 ? -48 + rng() * 42 : -32 + rng() * 36;
    const s = 0.8 + rng() * 2.5;
    debrisData.push({
      x: Math.cos(angle) * rad,
      y: baseY,
      z: Math.sin(angle) * rad,
      sx: s * (0.8 + rng() * 0.6),
      sy: s * (0.6 + rng() * 0.55),
      sz: s * (0.8 + rng() * 0.6),
      phase: rng() * Math.PI * 2,
      bobAmp: 0.9 + rng() * 1.6,
      bobFreq: 0.35 + rng() * 0.4,
      rotSpeed: (rng() - 0.5) * 0.25,
    });
  }
  group.add(debrisMesh);

  // 8. Flocks of Soaring Birds (circling Sanctuary, Lower Bell Tower, and Bell Tower Island)
  const birdCount = 42;
  const birdGeo = buildBirdWingGeometry();
  const birdMat = new THREE.MeshBasicMaterial({
    color: 0xfff8ef,
    side: THREE.DoubleSide,
  });
  const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, birdCount);
  const birdFlocks = [];
  for (let i = 0; i < birdCount; i++) {
    const flockIdx = i < 16 ? 0 : i < 28 ? 1 : 2;
    const center =
      flockIdx === 0
        ? new THREE.Vector3(0, 56, -10) // Main Sanctuary spire
        : flockIdx === 1
        ? new THREE.Vector3(-20, 26, 13) // Lower City Bell Tower
        : new THREE.Vector3(96, 18, -50); // Bell Tower Island (startled on chime!)
    const orbitR = flockIdx === 0 ? 14 + rng() * 14 : 9 + rng() * 10;
    birdFlocks.push({
      flockIdx,
      center,
      orbitR,
      baseY: center.y + (rng() - 0.5) * 6,
      speed: (flockIdx === 2 ? 0.55 : 0.42) + rng() * 0.22,
      phase: rng() * Math.PI * 2,
      flapPhase: rng() * Math.PI * 2,
      scale: 0.32 + rng() * 0.18,
    });
  }
  group.add(birdMesh);

  scene.add(group);

  /**
   * Deterministic environment update purely from simulation time t (seconds) and active camera.
   */
  function update(t, camera, bellStartle = 0) {
    skyMat.uniforms.uTime.value = t;
    beamMat.uniforms.uTime.value = t;
    seaMat.uniforms.uTime.value = t;

    // Update drifting cloud shadow casters along a sweeping track across the city
    // Notice around t in [50..56] (Shot 14) one big shadow sweeps cleanly off the Sanctuary!
    for (const sc of shadowCasters) {
      const cycle = ((t * 0.042 + sc.spec.phase) % 1.0) - 0.5; // -0.5 to +0.5
      const sweepAlongX = cycle * 280;
      const baseTarget = new THREE.Vector3(sweepAlongX, 12, sc.spec.latOffset);
      sc.mesh.position.copy(baseTarget).addScaledVector(SUN_DIRECTION, sc.spec.yOff);
    }

    // Drifting instanced cloud puffs (wrapping continuously over [-440, +440])
    for (let i = 0; i < puffCount; i++) {
      const d = puffData[i];
      const wrappedX = ((((d.x + t * d.speed) + 440) % 880) + 880) % 880 - 440;
      const bob = Math.sin(t * 0.38 + d.phase) * 0.9;
      dummy.position.set(wrappedX, d.y + bob, d.z);
      dummy.scale.set(d.sx, d.sy, d.sz);
      dummy.rotation.set(0, d.rotY + Math.sin(t * 0.06 + d.phase) * 0.08, 0);
      dummy.updateMatrix();
      puffMesh.setMatrixAt(i, dummy.matrix);
    }
    puffMesh.instanceMatrix.needsUpdate = true;

    // Billboard wisps facing camera horizontally
    for (const w of wispData) {
      const wx = ((((w.base.x + t * w.base.speed) + 220) % 440) + 440) % 440 - 220;
      w.mesh.position.set(wx, w.base.y + Math.sin(t * 0.4 + w.base.phase) * 0.8, w.base.z);
      if (camera) {
        w.mesh.quaternion.copy(camera.quaternion);
      }
    }

    // Floating debris rocks
    for (let i = 0; i < debrisCount; i++) {
      const d = debrisData[i];
      dummy.position.set(
        d.x,
        d.y + Math.sin(t * d.bobFreq + d.phase) * d.bobAmp,
        d.z
      );
      dummy.rotation.set(t * d.rotSpeed, t * d.rotSpeed * 1.3 + d.phase, t * d.rotSpeed * 0.7);
      dummy.scale.set(d.sx, d.sy, d.sz);
      dummy.updateMatrix();
      debrisMesh.setMatrixAt(i, dummy.matrix);
    }
    debrisMesh.instanceMatrix.needsUpdate = true;

    // Soaring birds (with vertical scatter & rapid wingbeat when Bell Tower chimes)
    for (let i = 0; i < birdCount; i++) {
      const b = birdFlocks[i];
      const scatter = b.flockIdx === 2 ? bellStartle : 0;
      const a = b.phase + t * (b.speed + scatter * 0.65);
      const r = b.orbitR + scatter * 8.5;
      const bx = b.center.x + Math.cos(a) * r;
      const bz = b.center.z + Math.sin(a) * r;
      const by = b.baseY + Math.sin(a * 2.0 + t) * 1.1 + scatter * 11.5;

      const tangentAngle = -a;
      const flap = Math.sin(t * (7.5 + scatter * 8.0) + b.flapPhase) * 0.35;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(flap, tangentAngle, Math.sin(a) * 0.16);
      dummy.scale.set(
        b.scale,
        b.scale * (0.4 + Math.abs(Math.sin(t * 7.5 + b.flapPhase)) * 0.7),
        b.scale
      );
      dummy.updateMatrix();
      birdMesh.setMatrixAt(i, dummy.matrix);
    }
    birdMesh.instanceMatrix.needsUpdate = true;
  }

  return { group, update };
}

function buildBirdWingGeometry() {
  const geo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    0, 0, 0.45,
    -1.1, 0.25, -0.15,
    0, 0.05, -0.35,

    0, 0, 0.45,
    0, 0.05, -0.35,
    1.1, 0.25, -0.15,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}
