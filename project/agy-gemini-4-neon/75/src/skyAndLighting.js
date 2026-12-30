import * as THREE from 'three';
import { DIORAMA, createRNG } from './config.js';
import { TOON_UNIFORMS } from './toonMaterials.js';

/**
 * Builds the clear late-autumn afternoon sky dome, drifting cirrus clouds,
 * slanting warm golden sun + soft shadow map, cool-violet bounce fill,
 * golden sunbeam shafts (through Ginkgo onto courtyard & pond, plus skylight beam),
 * floating sunlit dust motes, and rear cedar/bamboo mist bands.
 */
export function buildSkyAndLighting(scene, textures) {
  const rng = createRNG(101075);

  // 1. Sky Dome
  const skyGeo = new THREE.SphereGeometry(130, 32, 24);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.skyDome,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.name = 'skyDome';
  scene.add(skyDome);

  // Subtle warm sun glow disk high in the rear-left sky
  const sunDir = TOON_UNIFORMS.uSunDir.value.clone().normalize();
  const sunGlowGeo = new THREE.PlaneGeometry(34, 34);
  const sunGlowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uIntensity: { value: 0.72 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uIntensity;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float core = smoothstep(0.28, 0.08, d);
        float halo = smoothstep(1.0, 0.12, d) * 0.45;
        vec3 col = mix(vec3(1.0, 0.78, 0.46), vec3(1.0, 0.96, 0.84), core);
        gl_FragColor = vec4(col, (core * 0.85 + halo) * uIntensity);
      }
    `,
  });
  const sunDisk = new THREE.Mesh(sunGlowGeo, sunGlowMat);
  sunDisk.position.copy(sunDir).multiplyScalar(92);
  sunDisk.lookAt(0, 0, 0);
  scene.add(sunDisk);

  // 2. Drifting high-altitude wispy clouds (including the shadow-casting cloud)
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'skyClouds';
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uOpacity: { value: 0.44 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uOpacity;
      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(vec2(p.x * 0.78, p.y * 1.4));
        float wisp = smoothstep(1.0, 0.25, r + 0.14 * sin(p.x * 5.0 + p.y * 3.0));
        // Anime stepped cloud tone
        float band = smoothstep(0.2, 0.5, wisp) * 0.55 + smoothstep(0.55, 0.85, wisp) * 0.45;
        vec3 col = mix(vec3(0.95, 0.91, 0.88), vec3(1.0, 0.98, 0.94), band);
        gl_FragColor = vec4(col, band * uOpacity);
      }
    `,
  });

  const clouds = [];
  for (let i = 0; i < 6; i++) {
    const w = 14 + rng() * 14;
    const h = 4.5 + rng() * 4.0;
    const cm = new THREE.Mesh(new THREE.PlaneGeometry(w, h), cloudMat);
    cm.rotation.x = Math.PI / 2;
    const basePos = new THREE.Vector3(
      -34 + i * 13 + (rng() - 0.5) * 6,
      24 + rng() * 10,
      -26 + rng() * 34
    );
    cm.position.copy(basePos);
    cloudGroup.add(cm);
    clouds.push({ mesh: cm, basePos, speed: 0.35 + rng() * 0.25 });
  }
  scene.add(cloudGroup);

  // 3. Lights: Late-Autumn Slanting Warm Sun + Cool Sky/Shadow Bounce
  const sunLight = new THREE.DirectionalLight(0xffe1ae, 2.35);
  sunLight.position.copy(sunDir).multiplyScalar(28);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1536, 1536);
  sunLight.shadow.camera.near = 6;
  sunLight.shadow.camera.far = 64;
  sunLight.shadow.camera.left = -16.5;
  sunLight.shadow.camera.right = 16.5;
  sunLight.shadow.camera.top = 16.5;
  sunLight.shadow.camera.bottom = -16.5;
  sunLight.shadow.bias = -0.00055;
  sunLight.shadow.normalBias = 0.032;
  scene.add(sunLight);

  // Cool sky dome + soft warm-lavender ground bounce
  const hemiLight = new THREE.HemisphereLight(0xaad2f6, 0x6f5a7a, 0.92);
  scene.add(hemiLight);

  // Gentle cool-lavender shadow fill from front-right so cutaway & shaded faces stay crisp & legible
  const fillLight = new THREE.DirectionalLight(0x9fb8eb, 0.42);
  fillLight.position.set(16, 9, 18);
  scene.add(fillLight);

  // 4. Stylized Anime Volumetric Sunbeams (光柱)
  // Three golden shafts slanting through the Sacred Ginkgo canopy onto courtyard & pond
  // (Carefully angled so they NEVER block or cross the front of the Atelier!)
  const rayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: TOON_UNIFORMS.uTime,
      uOpacity: { value: 0.22 },
      uColor: { value: new THREE.Color(0xffdfa0) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      void main() {
        // Vertical fade at top and bottom of shaft
        float vFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        // Grazing angle fade so cylinder edges dissolve cleanly
        float edge = pow(abs(dot(vNormalView, vViewDir)), 1.35);
        // Subtle anime stepped light streaks along the beam
        float streak = 0.72 + 0.28 * step(0.35, sin(vUv.x * 18.84 + uTime * 0.22) * 0.5 + 0.5);
        float alpha = vFade * edge * streak * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  const sunbeamGroup = new THREE.Group();
  sunbeamGroup.name = 'sunbeams';

  const makeShaft = (topPos, botPos, topR, botR, mat = rayMat) => {
    const dir = new THREE.Vector3().subVectors(botPos, topPos);
    const len = dir.length();
    const geo = new THREE.CylinderGeometry(topR, botR, len, 18, 1, true);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(topPos).add(botPos).multiplyScalar(0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize());
    sunbeamGroup.add(mesh);
    return mesh;
  };

  // Shaft 1: Through Ginkgo crown onto the mossy courtyard & arched bridge
  makeShaft(new THREE.Vector3(-2.6, 12.2, -7.8), new THREE.Vector3(1.1, 0.1, 1.2), 0.75, 1.85);
  // Shaft 2: Slanting toward the Fruit Tart Pond surface
  makeShaft(new THREE.Vector3(-3.8, 11.4, -4.6), new THREE.Vector3(0.0, 0.05, 7.6), 0.65, 1.95);
  // Shaft 3: Grazing the Ginkgo side toward stone stairs / sando moss
  makeShaft(new THREE.Vector3(-0.2, 12.0, -7.4), new THREE.Vector3(4.8, 0.6, 2.2), 0.62, 1.65);

  // Dedicated circular skylight sunbeam falling directly onto the Orrery inside the Atelier!
  const skylightRayMat = rayMat.clone();
  skylightRayMat.uniforms = {
    uTime: TOON_UNIFORMS.uTime,
    uOpacity: { value: 0.19 },
    uColor: { value: new THREE.Color(0xffe9b8) },
  };
  makeShaft(
    new THREE.Vector3(DIORAMA.ORRERY_POS.x - 0.55, 6.2, DIORAMA.ORRERY_POS.z - 0.55),
    new THREE.Vector3(DIORAMA.ORRERY_POS.x + 0.12, 1.5, DIORAMA.ORRERY_POS.z + 0.15),
    0.58,
    0.96,
    skylightRayMat
  );

  scene.add(sunbeamGroup);

  // 5. Floating Golden Dust Motes inside the sunbeams & atelier skylight
  const dustCount = 130;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustPhases = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    if (i < 95) {
      // Along the 3 outdoor shafts
      const t = rng();
      const shaftIdx = i % 3;
      const starts = [[-2.6, 11.2, -7.8], [-3.8, 10.6, -4.6], [-0.2, 11.2, -7.4]];
      const ends = [[1.1, 0.6, 1.2], [0.0, 0.5, 7.6], [4.8, 1.0, 2.2]];
      const s = starts[shaftIdx], e = ends[shaftIdx];
      dustPositions[i * 3] = THREE.MathUtils.lerp(s[0], e[0], t) + (rng() - 0.5) * 2.4;
      dustPositions[i * 3 + 1] = THREE.MathUtils.lerp(s[1], e[1], t) + (rng() - 0.5) * 1.0;
      dustPositions[i * 3 + 2] = THREE.MathUtils.lerp(s[2], e[2], t) + (rng() - 0.5) * 2.4;
    } else {
      // Inside atelier skylight shaft around Orrery
      dustPositions[i * 3] = DIORAMA.ORRERY_POS.x + (rng() - 0.5) * 2.2;
      dustPositions[i * 3 + 1] = 1.8 + rng() * 3.8;
      dustPositions[i * 3 + 2] = DIORAMA.ORRERY_POS.z + (rng() - 0.5) * 2.2;
    }
    dustPhases[i * 3] = rng() * Math.PI * 2;
    dustPhases[i * 3 + 1] = 0.25 + rng() * 0.55;
    dustPhases[i * 3 + 2] = rng();
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  dustGeo.setAttribute('aPhase', new THREE.BufferAttribute(dustPhases, 3));

  const dustMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: TOON_UNIFORMS.uTime,
      uOpacity: { value: 0.78 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    },
    vertexShader: `
      attribute vec3 aPhase;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vTwinkle;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * aPhase.y + aPhase.x) * 0.22;
        p.y += cos(uTime * (aPhase.y * 0.7) + aPhase.x * 1.4) * 0.16;
        p.z += sin(uTime * (aPhase.y * 0.85) - aPhase.x) * 0.18;
        vTwinkle = 0.5 + 0.5 * sin(uTime * 1.6 + aPhase.x * 3.0);
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (2.2 + aPhase.z * 2.4) * uPixelRatio * (18.0 / max(4.0, -mvPos.z));
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying float vTwinkle;
      uniform float uOpacity;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d > 1.0) discard;
        float core = step(d, 0.55) * 0.65 + smoothstep(1.0, 0.25, d) * 0.35;
        gl_FragColor = vec4(1.0, 0.93, 0.72, core * (0.45 + 0.55 * vTwinkle) * uOpacity);
      }
    `,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.name = 'sunbeamDust';
  scene.add(dustPoints);

  // 6. Soft Painterly Forest Mist Bands behind Cedar & Bamboo groves (Z ≈ -10.8..-11.8)
  const mistGroup = new THREE.Group();
  mistGroup.name = 'forestMist';
  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: TOON_UNIFORMS.uTime,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        float xFade = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float yFade = smoothstep(0.0, 0.38, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
        float wisp = 0.65 + 0.35 * sin(vUv.x * 7.5 + uTime * 0.25);
        float band = smoothstep(0.18, 0.65, xFade * yFade * wisp);
        vec3 col = mix(vec3(0.84, 0.89, 0.96), vec3(1.0, 0.95, 0.88), vUv.y);
        gl_FragColor = vec4(col, band * 0.28);
      }
    `,
  });
  const mistConfigs = [
    { pos: [-7.5, 3.3, -10.7], size: [8.5, 3.2] },
    { pos: [7.2, 5.1, -10.9], size: [9.5, 3.6] },
    { pos: [1.5, 4.8, -11.2], size: [8.0, 3.0] },
  ];
  for (const mc of mistConfigs) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(mc.size[0], mc.size[1]), mistMat);
    m.position.set(mc.pos[0], mc.pos[1], mc.pos[2]);
    mistGroup.add(m);
  }
  scene.add(mistGroup);

  return {
    sunLight,
    hemiLight,
    fillLight,
    rayMat,
    skylightRayMat,
    dustMat,
    sunGlowMat,
    clouds,
    mistGroup,
  };
}
