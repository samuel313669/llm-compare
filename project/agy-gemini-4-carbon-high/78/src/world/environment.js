import * as THREE from 'three';
import { WORLD, DISTANT_SILHOUETTES } from './constants.js';
import { mulberry32, lerp } from '../utils/math.js';
import { createInvertedRockGeometry, composeMatrix } from '../utils/geometry.js';

export function createEnvironment(scene, sharedUniforms, { isSoftwareRenderer = false } = {}) {
  const group = new THREE.Group();
  group.name = 'environment';

  // Atmospheric exponential fog (soft golden-lavender aerial perspective)
  scene.fog = new THREE.FogExp2(0xc4bed8, 0.00058);

  // 1. Sky Dome Shader (late afternoon golden hour)
  const skyGeo = new THREE.SphereGeometry(2200, 40, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: WORLD.SUN_DIR.clone() },
      uTime: sharedUniforms.uTime,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uSunDir;
      uniform float uTime;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        float sunAmt = max(dot(d, normalize(uSunDir)), 0.0);

        vec3 zenith = vec3(0.20, 0.39, 0.68);
        vec3 midSky = vec3(0.47, 0.66, 0.86);
        vec3 horizonCool = vec3(0.75, 0.73, 0.86);
        vec3 horizonWarm = vec3(0.98, 0.76, 0.52);
        vec3 lowerHaze = vec3(0.58, 0.55, 0.74);

        float upT = clamp(h, 0.0, 1.0);
        vec3 horizon = mix(horizonCool, horizonWarm, pow(sunAmt, 1.6) * 0.88 + 0.12);
        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.28, upT));
        col = mix(col, zenith, smoothstep(0.24, 0.85, upT));

        if (h < 0.0) {
          col = mix(horizon, lowerHaze, smoothstep(0.0, -0.28, h));
        }

        // High altitude wispy cloud veil with gaps for sunbeams
        if (h > 0.03) {
          vec2 skyUv = d.xz / (h + 0.18) * 1.4 + vec2(uTime * 0.008, -uTime * 0.005);
          float cl = vnoise(skyUv * 2.2) * 0.6 + vnoise(skyUv * 4.8 + 5.1) * 0.4;
          float veil = smoothstep(0.48, 0.82, cl) * smoothstep(0.03, 0.25, h) * 0.38;
          vec3 veilCol = mix(vec3(0.92, 0.90, 0.96), vec3(1.0, 0.86, 0.66), pow(sunAmt, 2.0));
          col = mix(col, veilCol, veil);
        }

        // Warm late-afternoon sun corona & disc
        col += vec3(1.0, 0.74, 0.42) * pow(sunAmt, 7.0) * 0.42;
        col += vec3(1.0, 0.93, 0.78) * smoothstep(0.9975, 0.9994, sunAmt) * 1.6;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  group.add(skyMesh);

  // 2. Late Afternoon Golden Sunlight & Blue-Violet Shadow Fill
  const sunLight = new THREE.DirectionalLight(0xffcf86, 2.85);
  sunLight.position.copy(WORLD.SUN_DIR).multiplyScalar(480);
  sunLight.castShadow = true;
  const shadowRes = isSoftwareRenderer ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 90;
  sunLight.shadow.camera.far = 960;
  const dCam = 255;
  sunLight.shadow.camera.left = -dCam;
  sunLight.shadow.camera.right = dCam;
  sunLight.shadow.camera.top = dCam;
  sunLight.shadow.camera.bottom = -dCam;
  sunLight.shadow.bias = -0.00045;
  sunLight.shadow.normalBias = 0.035;
  group.add(sunLight);
  group.add(sunLight.target);

  const hemiLight = new THREE.HemisphereLight(0x9bc0ff, 0x77639a, 1.05);
  group.add(hemiLight);

  const coolFill = new THREE.DirectionalLight(0x7c8ce3, 0.58);
  coolFill.position.set(240, 95, -220);
  group.add(coolFill);

  const underCloudBounce = new THREE.DirectionalLight(0xd9a88f, 0.35);
  underCloudBounce.position.set(-80, -240, 120);
  group.add(underCloudBounce);

  // 3. Animated Volumetric Cloud Sea Deck (翻涌的云海)
  const cloudSegs = isSoftwareRenderer ? 96 : 144;
  const cloudDeckGeo = new THREE.PlaneGeometry(2800, 2800, cloudSegs, cloudSegs);
  cloudDeckGeo.rotateX(-Math.PI / 2);

  const cloudDeckMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uSunDir: { value: WORLD.SUN_DIR.clone() },
      uFogColor: { value: new THREE.Color(0xc4bed8) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vHeight;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      float fbm(vec2 p) {
        float s = 0.0;
        float a = 0.55;
        for (int i = 0; i < 4; i++) {
          s += a * noise(p);
          p = p * 2.07 + vec2(13.1, 7.7);
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vUv = uv;
        vec3 pos = position;
        vec2 flow1 = pos.xz * 0.0045 + vec2(uTime * 0.025, -uTime * 0.016);
        vec2 flow2 = pos.xz * 0.011 - vec2(uTime * 0.018, uTime * 0.022);
        float billow = fbm(flow1) * 18.0 + sin(fbm(flow2) * 3.14159) * 7.5 - 11.0;
        pos.y += billow;
        vHeight = billow;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      varying vec3 vWorldPos;
      varying float vHeight;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 p = vWorldPos.xz * 0.009 + vec2(uTime * 0.03, -uTime * 0.02);
        float n1 = noise(p);
        float n2 = noise(p * 2.4 + 4.3);
        float detail = n1 * 0.65 + n2 * 0.35;

        // Approximate cloud surface gradient toward sun
        float eps = 0.25;
        float nx = noise(p + vec2(eps, 0.0)) - noise(p - vec2(eps, 0.0));
        float nz = noise(p + vec2(0.0, eps)) - noise(p - vec2(0.0, eps));
        vec3 cloudNormal = normalize(vec3(-nx * 1.9, 1.0, -nz * 1.9));

        float sunLit = clamp(dot(cloudNormal, normalize(uSunDir)) * 0.65 + 0.45, 0.0, 1.0);
        float crest = clamp((vHeight + 10.0) / 22.0, 0.0, 1.0) * 0.65 + detail * 0.35;

        vec3 shadowValley = vec3(0.47, 0.46, 0.67); // Blue-violet cloud troughs
        vec3 midCloud = vec3(0.79, 0.76, 0.88);
        vec3 sunCrest = vec3(1.00, 0.91, 0.77);     // Warm golden-cream cloud tops

        vec3 col = mix(shadowValley, midCloud, smoothstep(0.15, 0.62, crest));
        col = mix(col, sunCrest, smoothstep(0.38, 0.92, sunLit * 0.65 + crest * 0.45));

        // Distance aerial haze blend
        float dist = length(vWorldPos.xz);
        float fogT = clamp(1.0 - exp(-dist * 0.00075), 0.0, 1.0);
        col = mix(col, uFogColor, fogT);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const cloudDeck = new THREE.Mesh(cloudDeckGeo, cloudDeckMat);
  cloudDeck.position.y = WORLD.CLOUD_SEA_Y;
  group.add(cloudDeck);

  // 4. 3D Sculpted Cloud Banks around and beneath the islands (体积感云团)
  const puffCount = isSoftwareRenderer ? 130 : 210;
  const puffGeo = new THREE.IcosahedronGeometry(1, 2);
  const puffMat = new THREE.MeshLambertMaterial({
    color: 0xf7ebd9,
    emissive: 0x514c70,
    emissiveIntensity: 0.38,
    transparent: true,
    opacity: 0.86,
  });
  const cloudPuffs = new THREE.InstancedMesh(puffGeo, puffMat, puffCount);
  cloudPuffs.castShadow = false;
  cloudPuffs.receiveShadow = false;
  const rng = mulberry32(9182);
  const puffData = [];
  for (let i = 0; i < puffCount; i++) {
    const ringBand = i < 45 ? lerp(25, 135, rng()) : lerp(130, 560, rng());
    const ang = rng() * Math.PI * 2;
    const x = Math.cos(ang) * ringBand + (rng() - 0.5) * 28;
    const z = Math.sin(ang) * ringBand + (rng() - 0.5) * 28;
    const y = WORLD.CLOUD_SEA_Y + lerp(-8, 12, rng());
    const sx = lerp(24, 62, rng());
    const sy = sx * lerp(0.36, 0.56, rng());
    const sz = sx * lerp(0.78, 1.22, rng());
    const phase = rng() * Math.PI * 2;
    const speed = lerp(0.18, 0.45, rng());
    puffData.push({ x, y, z, sx, sy, sz, phase, speed });
    cloudPuffs.setMatrixAt(i, composeMatrix(x, y, z, 0, phase, 0, sx, sy, sz));
  }
  cloudPuffs.instanceMatrix.needsUpdate = true;
  group.add(cloudPuffs);

  // 5. Slanted Sunbeams / God-Rays (阳光从云层缝隙穿出，形成几道清晰的光柱)
  const beamGroup = new THREE.Group();
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uColor: { value: new THREE.Color(0xffd58e) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      uniform vec3 uColor;
      void main() {
        float edgeX = sin(vUv.x * 3.14159265);
        edgeX = pow(max(edgeX, 0.0), 1.85);
        float fadeY = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
        float pulse = 0.82 + 0.18 * sin(uTime * 0.45 + vUv.x * 4.0);
        float alpha = edgeX * fadeY * 0.115 * pulse;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const beamTargets = [
    { x: -15, y: 20, z: -5, w: 68, len: 520 },
    { x: 55, y: -15, z: 45, w: 54, len: 500 },
    { x: -145, y: -25, z: 75, w: 60, len: 520 },
    { x: 115, y: -10, z: -95, w: 58, len: 520 },
    { x: -75, y: -35, z: -145, w: 64, len: 510 },
    { x: 165, y: -40, z: 165, w: 72, len: 520 },
  ];
  const upVec = new THREE.Vector3(0, 1, 0);
  const beamQuat = new THREE.Quaternion().setFromUnitVectors(upVec, WORLD.SUN_DIR);
  const planeGeo = new THREE.PlaneGeometry(1, 1);

  for (const b of beamTargets) {
    // Crossed planes so god-ray has full volume from every camera angle
    for (const rotOffset of [0, Math.PI * 0.5]) {
      const m = new THREE.Mesh(planeGeo, beamMat);
      m.position.set(
        b.x + WORLD.SUN_DIR.x * 80,
        b.y + WORLD.SUN_DIR.y * 80,
        b.z + WORLD.SUN_DIR.z * 80
      );
      m.quaternion.copy(beamQuat);
      m.rotateY(rotOffset);
      m.scale.set(b.w, b.len, 1);
      m.renderOrder = 4;
      beamGroup.add(m);
    }
  }
  group.add(beamGroup);

  // 6. Distant Floating Island Silhouettes (远处两三座若隐若现的浮岛剪影)
  const silMat = new THREE.MeshBasicMaterial({
    color: 0xa7a3c4,
    transparent: true,
    opacity: 0.42,
    fog: true,
  });
  for (let i = 0; i < DISTANT_SILHOUETTES.length; i++) {
    const d = DISTANT_SILHOUETTES[i];
    const silGroup = new THREE.Group();
    silGroup.position.copy(d.center);
    const rGeo = createInvertedRockGeometry({
      rTop: d.rTop,
      depth: d.depth,
      radialSegs: 20,
      heightSegs: 10,
      seed: 500 + i * 31,
    });
    const rMesh = new THREE.Mesh(rGeo, silMat);
    silGroup.add(rMesh);

    if (d.hasSpire) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(d.rTop * 0.42, d.rTop * 0.5, 28, 12), silMat);
      base.position.y = 14;
      silGroup.add(base);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(d.rTop * 0.28, 12, 8), silMat);
      dome.position.y = 28;
      silGroup.add(dome);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(d.rTop * 0.1, 46, 8), silMat);
      spire.position.y = 54;
      silGroup.add(spire);
    }
    group.add(silGroup);
  }

  scene.add(group);

  return {
    group,
    sunLight,
    cloudPuffs,
    puffData,
    beamMat,
  };
}
