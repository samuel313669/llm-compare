import * as THREE from 'three';
import { LAYOUT, PALETTE, clamp, lerp, mulberry32 } from '../scene/constants.js';
import { globalToonUniforms } from '../materials/toonMaterials.js';

export function createSunshowerWeather(scene) {
  const root = new THREE.Group();
  root.name = 'SunshowerWeather';
  scene.add(root);

  // 1. High-Key Bright Pale Cyan-White Anime Sky Dome (8.1 & 8.2)
  const skyUniforms = {
    uTime: globalToonUniforms.uTime,
    uSunDir: globalToonUniforms.uSunDir,
    uSunStrength: globalToonUniforms.uSunStrength,
    uCloudDim: globalToonUniforms.uCloudDim,
  };
  const skyDomeMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uSunStrength;
      uniform float uCloudDim;
      varying vec3 vWorldDir;

      void main() {
        float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 zenithCol  = vec3(0.75, 0.91, 0.96);
        vec3 horizonCol = vec3(0.95, 0.99, 1.00);
        vec3 belowCol   = vec3(0.86, 0.94, 0.96);

        vec3 col = vWorldDir.y >= 0.0
          ? mix(horizonCol, zenithCol, pow(clamp(vWorldDir.y, 0.0, 1.0), 0.55))
          : mix(horizonCol, belowCol, clamp(-vWorldDir.y * 2.2, 0.0, 1.0));

        // Soft glowing sun disc & warm golden sky halo
        float sunDot = max(0.0, dot(normalize(vWorldDir), uSunDir));
        float halo = pow(sunDot, 7.0) * 0.34 * uSunStrength;
        float disc = smoothstep(0.994, 0.9985, sunDot) * 0.72 * uSunStrength;
        col += vec3(1.0, 0.94, 0.78) * (halo + disc);

        // Thin airy anime watercolor cloud wisps drifting slowly across the sky
        vec2 skyUv = vWorldDir.xz / max(0.22, abs(vWorldDir.y) + 0.25);
        float c1 = sin(skyUv.x * 1.15 + uTime * 0.045) * cos(skyUv.y * 0.95 - uTime * 0.03);
        float c2 = sin((skyUv.x + skyUv.y) * 2.1 - uTime * 0.06);
        float cloud = smoothstep(0.18, 0.62, 0.5 + 0.35 * c1 + 0.2 * c2) * smoothstep(0.02, 0.35, vWorldDir.y);
        col = mix(col, vec3(0.99, 1.0, 1.0), cloud * 0.42);
        col *= mix(1.0, 0.88, uCloudDim * 0.5);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(140, 32, 20), skyDomeMat);
  root.add(skyDome);

  // 2. Thin Drifting 3D Watercolor Clouds (casting visual presence overhead)
  const cloudGroup = new THREE.Group();
  root.add(cloudGroup);
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xfbfefe,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const cloudPuffs = [];
  const cRng = mulberry32(314);
  for (let i = 0; i < 6; i++) {
    const cg = new THREE.Group();
    const baseX = -32 + i * 13;
    const baseZ = -34 + (i % 3) * 14;
    const baseY = 23 + (i % 2) * 3.5;
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(2.8 + cRng() * 1.8, 12, 8), cloudMat);
      m.scale.set(1.9, 0.45, 1.2);
      m.position.set((k - 1.5) * 2.3, (k % 2) * 0.5, (cRng() - 0.5) * 1.5);
      cg.add(m);
    }
    cg.position.set(baseX, baseY, baseZ);
    cloudGroup.add(cg);
    cloudPuffs.push({ group: cg, baseX, baseY, baseZ, speed: 0.35 + i * 0.04 });
  }

  // 3. Deterministic Slanted Golden-Glinting Sunshower Rain Streaks (8.1 & 10.4)
  // Using InstancedBufferAttribute seeds so rain positions are 100% deterministic at any t = i / fps!
  const RAIN_COUNT = 950;
  const rainGeoBase = new THREE.PlaneGeometry(0.025, 0.82);
  const rainInstGeo = new THREE.InstancedBufferGeometry();
  rainInstGeo.index = rainGeoBase.index;
  rainInstGeo.attributes.position = rainGeoBase.attributes.position;
  rainInstGeo.attributes.uv = rainGeoBase.attributes.uv;

  const aSeed = new Float32Array(RAIN_COUNT * 4);
  const rRng = mulberry32(773);
  for (let i = 0; i < RAIN_COUNT; i++) {
    aSeed[i * 4 + 0] = (rRng() - 0.5) * 36.0; // base X
    aSeed[i * 4 + 1] = (rRng() - 0.5) * 36.0; // base Z
    aSeed[i * 4 + 2] = rRng();                 // phase offset 0..1
    aSeed[i * 4 + 3] = 0.65 + rRng() * 0.7;    // speed / length scale
  }
  rainInstGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(aSeed, 4));
  rainInstGeo.instanceCount = RAIN_COUNT;

  const rainMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: globalToonUniforms.uTime,
      uRainIntensity: globalToonUniforms.uRainIntensity,
      uGustStrength: globalToonUniforms.uGustStrength,
      uSunStrength: globalToonUniforms.uSunStrength,
      uCloudDim: globalToonUniforms.uCloudDim,
    },
    vertexShader: `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uRainIntensity;
      uniform float uGustStrength;
      varying vec2 vUv;
      varying float vVisible;
      varying float vGlint;

      void main() {
        vUv = uv;
        float idNorm = fract(aSeed.z * 7.31);
        vVisible = step(idNorm, 0.25 + 0.75 * uRainIntensity);

        float fallCycle = fract(aSeed.z + uTime * (1.28 * aSeed.w));
        float heightSpan = 21.0;
        float y = 20.5 - fallCycle * heightSpan;

        // Slanted angle increases during sea gusts (10.2)
        float slant = 0.16 + uGustStrength * 0.22;
        vec3 center = vec3(
          aSeed.x - (20.5 - y) * slant,
          y,
          aSeed.y + (20.5 - y) * 0.04
        );

        // Billboard horizontally toward camera while preserving rain slant tilt
        vec3 toCam = normalize(vec3(cameraPosition.x - center.x, 0.0, cameraPosition.z - center.z));
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
        vec3 up = normalize(vec3(-slant, 1.0, 0.04));

        vec3 local = right * position.x + up * (position.y * aSeed.w);
        vec3 worldPos = center + local;

        // Warm golden glint variation along rain streaks
        vGlint = 0.45 + 0.55 * sin(aSeed.x * 1.7 + aSeed.y * 2.3 + uTime * 3.0);

        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uSunStrength;
      uniform float uCloudDim;
      varying vec2 vUv;
      varying float vVisible;
      varying float vGlint;

      void main() {
        if (vVisible < 0.5) discard;
        float alphaV = sin(vUv.y * 3.14159);
        float alphaH = sin(vUv.x * 3.14159);
        float alpha = alphaV * alphaH * 0.48;
        vec3 coolDrop = vec3(0.84, 0.96, 1.0);
        vec3 warmGold = vec3(1.0, 0.92, 0.68);
        vec3 col = mix(coolDrop, warmGold, vGlint * 0.72 * uSunStrength * (1.0 - uCloudDim * 0.5));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  const rainMesh = new THREE.Mesh(rainInstGeo, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 7;
  root.add(rainMesh);

  // 4. Distant Sea Mist slowly drifting (10.1)
  const mistMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: globalToonUniforms.uTime,
    },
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
        float edge = sin(vUv.x * 3.14159) * sin(vUv.y * 3.14159);
        float wave = 0.5 + 0.5 * sin(vUv.x * 6.0 - uTime * 0.18 + cos(vUv.y * 4.0));
        float alpha = edge * wave * 0.24;
        gl_FragColor = vec4(0.92, 0.98, 1.0, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistRibbon = new THREE.Mesh(new THREE.PlaneGeometry(58, 7), mistMat);
  mistRibbon.position.set(14, 1.6, -29);
  mistRibbon.rotation.y = 0.2;
  mistRibbon.renderOrder = 6;
  root.add(mistRibbon);

  // 5. Faint Cel-Shaded Sunshower Rainbow Arc when Rain Briefly Eases (10.4)
  const rainbowMat = new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 0.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        if (uOpacity < 0.005) discard;
        // Soft pastel anime rainbow bands across radial UV.y
        float r = vUv.y;
        vec3 col = mix(vec3(0.55, 0.78, 0.96), vec3(0.58, 0.90, 0.76), smoothstep(0.15, 0.42, r));
        col = mix(col, vec3(0.99, 0.93, 0.62), smoothstep(0.42, 0.68, r));
        col = mix(col, vec3(0.98, 0.66, 0.64), smoothstep(0.68, 0.92, r));
        float radialFade = sin(r * 3.14159);
        float arcFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        gl_FragColor = vec4(col, radialFade * arcFade * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const rainbowGeo = new THREE.RingGeometry(24.0, 27.6, 48, 2, 0.15, Math.PI - 0.3);
  const rainbowMesh = new THREE.Mesh(rainbowGeo, rainbowMat);
  rainbowMesh.position.set(8, 0.5, -36);
  rainbowMesh.rotation.y = -0.18;
  rainbowMesh.renderOrder = 5;
  root.add(rainbowMesh);

  function update(t, env) {
    rainbowMat.uniforms.uOpacity.value = env.rainbowOpacity;

    // Clouds drift steadily across sun direction
    for (const cp of cloudPuffs) {
      const span = 76;
      const wrappedX = ((((cp.baseX - t * cp.speed) + span * 0.5) % span) + span) % span - span * 0.5;
      cp.group.position.set(wrappedX, cp.baseY, cp.baseZ);
    }
  }

  return {
    group: root,
    rainMesh,
    mistRibbon,
    cloudGroup,
    update,
  };
}
