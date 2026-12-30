import * as THREE from 'three';
import {
  DIORAMA,
  SUN_DIR,
  SHARED_UNIFORMS,
  createRng,
  evalGustEvent,
  evalRainIntensity,
  evalRainbowOpacity,
} from '../config.js';

/**
 * Builds the complete Sunshower Weather & Atmosphere system:
 * 1. High-key anime pale cyan-white sky dome with warm golden sun glow & thin drifting clouds
 * 2. 1,800 slanted golden-lit sunshower rain streaks (responding to wind gusts & variable rain density)
 * 3. Atmospheric pale-golden sunbeam light shafts slanting across the harbor
 * 4. Animated periodic water droplets dripping from umbrella rim, lamp shades & boat gunwales
 * 5. Drifting thin cel-shaded sea-mist ribbons over the distant horizon
 * 6. Delicate translucent anime watercolor rainbow appearing briefly when rain eases!
 */
export function buildSunshowerWeather(scene, lampDripPoints = []) {
  const rng = createRng(73600);
  const root = new THREE.Group();
  root.name = 'sunshower_weather';
  scene.add(root);

  // =========================================================================
  // 1. HIGH-KEY ANIME SKY DOME WITH SUN GLOW & THIN WATERCOLOR CLOUDS
  // =========================================================================
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: SHARED_UNIFORMS.uTime,
      uSunDir: SHARED_UNIFORMS.uSunDir,
      uCloudDimGlobal: SHARED_UNIFORMS.uCloudDimGlobal,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uCloudDimGlobal;
      varying vec3 vDir;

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
        float v = 0.0;
        float a = 0.52;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.06;
          a *= 0.48;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float up = clamp(d.y, -0.35, 1.0);

        // Luminous high-key pale cyan-white Japanese anime sunshower sky!
        vec3 zenith  = vec3(0.71, 0.90, 0.94);
        vec3 midSky  = vec3(0.89, 0.96, 0.97);
        vec3 horizon = vec3(0.98, 0.98, 0.95);
        vec3 lowMist = vec3(0.86, 0.94, 0.95);

        vec3 col = mix(horizon, midSky, smoothstep(0.0, 0.34, max(0.0, up)));
        col = mix(col, zenith, smoothstep(0.28, 0.88, max(0.0, up)));
        if (up < 0.0) {
          col = mix(horizon, lowMist, 1.0 - smoothstep(-0.35, 0.0, up));
        }

        // Fast painterly drifting Japanese anime watercolor clouds (smooth & SwiftShader-friendly!)
        if (up > 0.01) {
          vec2 cUv = d.xz / (up + 0.28) * 1.1 + vec2(-uTime * 0.022, uTime * 0.010);
          float w1 = sin(cUv.x * 1.7 + sin(cUv.y * 1.3)) * 0.5 + 0.5;
          float w2 = cos(cUv.y * 2.6 - sin(cUv.x * 2.1 + 0.8)) * 0.5 + 0.5;
          float n = w1 * 0.62 + w2 * 0.38;
          float cloudBand = smoothstep(0.46, 0.72, n) * smoothstep(0.02, 0.18, up);
          vec3 cloudCol = mix(vec3(0.92, 0.97, 0.98), vec3(1.0, 0.99, 0.95), smoothstep(0.55, 0.80, n));
          col = mix(col, cloudCol, cloudBand * 0.62);
        }

        // Warm golden afternoon sun bloom streaming through the thin clouds
        float sunDot = max(0.0, dot(d, normalize(uSunDir)));
        float sunHalo = pow(sunDot, 10.0) * 0.36 + pow(sunDot, 64.0) * 0.44;
        float sunDisc = smoothstep(0.997, 0.9992, sunDot) * 0.78;
        col += vec3(1.0, 0.93, 0.74) * (sunHalo + sunDisc) * (1.0 - uCloudDimGlobal * 0.55);

        // Slight overall sky dimming during the rare passing cloud shadow
        col = mix(col, vec3(0.75, 0.86, 0.90), uCloudDimGlobal * 0.35);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(165, 24, 18), skyMat);
  skyDome.name = 'anime_sky_dome';
  root.add(skyDome);

  // =========================================================================
  // 2. 950 SLANTED GOLDEN-LIT SUNSHOWER RAIN STREAKS (GPU Instanced!)
  // =========================================================================
  const RAIN_COUNT = 950;
  const streakGeom = new THREE.PlaneGeometry(0.024, 0.96);
  const rainSeeds = new Float32Array(RAIN_COUNT * 4); // x0, y0, z0, phase/speed
  for (let i = 0; i < RAIN_COUNT; i++) {
    rainSeeds[i * 4 + 0] = (rng() - 0.5) * 30.0;
    rainSeeds[i * 4 + 1] = rng() * 19.0;
    rainSeeds[i * 4 + 2] = (rng() - 0.5) * 30.0;
    rainSeeds[i * 4 + 3] = rng();
  }
  const instRainGeom = new THREE.InstancedBufferGeometry();
  instRainGeom.index = streakGeom.index;
  instRainGeom.attributes.position = streakGeom.attributes.position;
  instRainGeom.attributes.uv = streakGeom.attributes.uv;
  instRainGeom.setAttribute('aSeed', new THREE.InstancedBufferAttribute(rainSeeds, 4));
  instRainGeom.instanceCount = RAIN_COUNT;

  const rainMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SHARED_UNIFORMS.uTime,
      uRainIntensity: SHARED_UNIFORMS.uRainIntensity,
      uGustStrength: SHARED_UNIFORMS.uGustStrength,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uRainIntensity;
      uniform float uGustStrength;
      varying vec2 vUv;
      varying float vVisible;
      varying float vWarmth;

      void main() {
        vUv = uv;
        float h = aSeed.w;
        vVisible = step(h, clamp(uRainIntensity * 1.15, 0.18, 1.0));
        vWarmth = fract(h * 19.37);

        float fallSpeed = 12.2 + h * 4.8;
        float slantX = -1.75 - uGustStrength * 3.25;
        float slantZ = 0.58 + uGustStrength * 0.95;

        float ySpan = 19.5;
        float y = mod(aSeed.y - uTime * fallSpeed, ySpan) - 0.2;
        float travel = (ySpan - y) / fallSpeed;
        float x = mod(aSeed.x + slantX * travel + 15.0, 30.0) - 15.0;
        float z = mod(aSeed.z + slantZ * travel + 15.0, 30.0) - 15.0;

        vec3 center = vec3(x, y, z);
        vec3 velDir = normalize(vec3(slantX, -fallSpeed, slantZ));
        vec3 toCam = normalize(cameraPosition - center);
        vec3 right = normalize(cross(velDir, toCam));
        vec3 up = velDir;

        float lenScale = 0.76 + h * 0.52;
        vec3 worldPos = center + right * position.x + up * (position.y * lenScale);
        gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying float vVisible;
      varying float vWarmth;
      void main() {
        if (vVisible < 0.5) discard;
        float across = 1.0 - abs(vUv.x - 0.5) * 2.0;
        float along = sin(vUv.y * 3.14159265);
        vec3 col = mix(vec3(0.95, 0.98, 1.0), vec3(1.0, 0.92, 0.66), 0.52 + 0.48 * vWarmth);
        float alpha = across * along * along * (0.34 + 0.28 * vWarmth);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const rainMesh = new THREE.Mesh(instRainGeom, rainMat);
  rainMesh.frustumCulled = false;
  rainMesh.renderOrder = 8;
  root.add(rainMesh);

  // =========================================================================
  // 3. BROAD ATMOSPHERIC PALE-GOLDEN SUNBEAM SHAFTS (室外阳光光柱)
  // =========================================================================
  const sunRayMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: SHARED_UNIFORMS.uTime,
      uColor: { value: new THREE.Color(0xfff1c4) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWp;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vWp;
      float animeCloudShadow(vec2 xz, float t) {
        float cx = xz.x * 0.085 - t * 0.26;
        float cz = xz.y * 0.075 + t * 0.14;
        float softDrift = 0.5 + 0.5 * sin(cx + sin(cz * 1.3) * 0.7);
        float ambientCloud = smoothstep(0.68, 0.96, softDrift) * 0.22;
        float cycleT = mod(t, 64.0);
        float passShadow = 0.0;
        if (cycleT >= 48.2 && cycleT <= 54.6) {
          float u = (cycleT - 48.2) / 6.4;
          float front = mix(16.0, -16.0, u);
          float diag = xz.x * 0.75 - xz.y * 0.66;
          float d = diag - front;
          passShadow = exp(-(d * d) / 78.0) * sin(u * 3.14159265) * 0.78;
        }
        return clamp(ambientCloud + passShadow, 0.0, 0.88);
      }
      void main() {
        float cloud = animeCloudShadow(vWp.xz, uTime);
        float sunClear = 1.0 - cloud * 0.85;
        float edgeX = pow(sin(vUv.x * 3.14159265), 1.8);
        float edgeY = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.15, 1.0, vUv.y));
        // Subtle glinting diagonal rain streaks inside the golden light shaft!
        float rainSpark = smoothstep(0.84, 0.97, sin(vUv.x * 38.0 - vUv.y * 42.0 - uTime * 7.5));
        float alpha = edgeX * edgeY * (0.11 + rainSpark * 0.06) * sunClear;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  // Gentle slanted sunshafts over boat berths, foreground umbrella/cases, and breakwater
  const raySpots = [
    [1.8, 6.2, 2.2, 4.2, 13.5],
    [-2.5, 6.5, 5.2, 3.8, 12.8],
    [4.4, 6.4, -3.5, 4.5, 13.8],
  ];
  for (const [rx, ry, rz, rw, rh] of raySpots) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(rw, rh), sunRayMat);
    plane.position.set(rx, ry, rz);
    // Align shaft slant along SUN_DIR (-0.62, 0.72, 0.31)
    plane.rotation.set(0.28, 0.42, 0.66);
    plane.renderOrder = 7;
    root.add(plane);
  }

  // =========================================================================
  // 4. PERIODIC ANIMATED WATER DRIPS (Umbrella rim, Lamp shades & Boat gunwales!)
  // =========================================================================
  const dripSources = [
    // Umbrella lowest rim dripping right into the foreground quay puddle!
    { pos: new THREE.Vector3(2.08, DIORAMA.QUAY_Y + 0.56, 6.54), floorY: DIORAMA.QUAY_Y + 0.015, period: 2.35, phase: 0.2 },
    { pos: new THREE.Vector3(1.94, DIORAMA.QUAY_Y + 0.48, 6.62), floorY: DIORAMA.QUAY_Y + 0.015, period: 3.10, phase: 1.4 },
    // Boat gunwale drips into harbor water
    { pos: new THREE.Vector3(3.6, 0.48, 3.62), floorY: 0.02, period: 2.75, phase: 0.8 },
    { pos: new THREE.Vector3(-0.82, 0.44, 2.95), floorY: 0.02, period: 2.95, phase: 1.9 },
    // Harbor lamp shade circular rims dripping down to quay deck
    ...lampDripPoints.map((p, i) => ({
      pos: p.clone(),
      floorY: DIORAMA.QUAY_Y + 0.02,
      period: 2.6 + i * 0.45,
      phase: i * 0.9,
    })),
  ];

  const dripMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, transparent: true, opacity: 0.92 });
  const dripGeom = new THREE.SphereGeometry(0.022, 6, 5);
  dripGeom.scale(0.85, 1.85, 0.85);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xf4fbfc, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false });
  const ringGeom = new THREE.RingGeometry(0.03, 0.055, 14);
  ringGeom.rotateX(-Math.PI / 2);

  const drips = dripSources.map((src) => {
    const drop = new THREE.Mesh(dripGeom, dripMat);
    const splash = new THREE.Mesh(ringGeom, ringMat.clone());
    splash.position.set(src.pos.x, src.floorY, src.pos.z);
    root.add(drop, splash);
    return { src, drop, splash };
  });

  // =========================================================================
  // 5. DRIFTING THIN CEL-SHADED SEA-MIST RIBBONS OVER FAR HORIZON
  // =========================================================================
  const mistMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: SHARED_UNIFORMS.uTime },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float w = sin(vUv.x * 3.14159265);
        float h = sin(vUv.y * 3.14159265);
        float band = smoothstep(0.32, 0.68, sin(vUv.x * 7.0 - uTime * 0.18) * 0.5 + 0.5);
        float alpha = w * h * h * (0.14 + 0.12 * band);
        gl_FragColor = vec4(0.95, 0.98, 0.98, alpha);
      }
    `,
  });
  const mistRibbons = [];
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(54, 4.2), mistMat);
    m.position.set(6 + (i - 1) * 14, 1.6 + i * 0.85, -39 - i * 8);
    m.rotation.y = 0.08 * (i - 1);
    root.add(m);
    mistRibbons.push(m);
  }

  // =========================================================================
  // 6. FAINT ANIME WATERCOLOR RAINBOW OVER THE DISTANT SEA (雨势短暂转弱时浮现)
  // =========================================================================
  const rainbowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        if (uOpacity < 0.005) discard;
        // vUv.y runs across radial thickness (0 inner violet -> 1 outer red); vUv.x runs along arc
        float r = vUv.y;
        float arcFade = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        float radialFade = sin(r * 3.14159265);

        // Soft cel-watercolor pastel rainbow bands!
        vec3 col = vec3(0.68, 0.72, 0.96); // violet-blue
        col = mix(col, vec3(0.64, 0.90, 0.95), smoothstep(0.15, 0.30, r)); // cyan
        col = mix(col, vec3(0.76, 0.94, 0.76), smoothstep(0.36, 0.50, r)); // pastel green
        col = mix(col, vec3(0.99, 0.94, 0.70), smoothstep(0.54, 0.68, r)); // warm yellow
        col = mix(col, vec3(0.98, 0.76, 0.68), smoothstep(0.72, 0.88, r)); // soft coral red

        float alpha = arcFade * radialFade * radialFade * uOpacity * 0.48;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  // Curved rainbow ribbon arch spanning over the far harbor sea
  const rbSegs = 48;
  const rbPos = [];
  const rbUv = [];
  const rbIdx = [];
  const rInner = 20.5;
  const rOuter = 24.4;
  for (let i = 0; i <= rbSegs; i++) {
    const u = i / rbSegs;
    const a = u * Math.PI;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    rbPos.push(ca * rInner, sa * rInner, 0);
    rbUv.push(u, 0);
    rbPos.push(ca * rOuter, sa * rOuter, 0);
    rbUv.push(u, 1);
  }
  for (let i = 0; i < rbSegs; i++) {
    const a = i * 2;
    rbIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const rbGeom = new THREE.BufferGeometry();
  rbGeom.setAttribute('position', new THREE.Float32BufferAttribute(rbPos, 3));
  rbGeom.setAttribute('uv', new THREE.Float32BufferAttribute(rbUv, 2));
  rbGeom.setIndex(rbIdx);
  const rainbowMesh = new THREE.Mesh(rbGeom, rainbowMat);
  rainbowMesh.position.set(4.5, -3.5, -34.0);
  rainbowMesh.rotation.y = -0.22;
  rainbowMesh.renderOrder = 6;
  root.add(rainbowMesh);

  // =========================================================================
  // DETERMINISTIC UPDATE FUNCTION
  // =========================================================================
  function update(t) {
    // 1. Update shared weather & gust uniforms
    const rain = evalRainIntensity(t);
    const gust = evalGustEvent(t);
    SHARED_UNIFORMS.uRainIntensity.value = rain;
    SHARED_UNIFORMS.uGustFrontX.value = gust.frontX;
    SHARED_UNIFORMS.uGustStrength.value = gust.strength;

    // 2. Update faint anime rainbow visibility during calm rain dip
    rainbowMat.uniforms.uOpacity.value = evalRainbowOpacity(t);

    // 3. Animate periodic water drips from umbrella rim, lamp shades & boat gunwales!
    for (const d of drips) {
      const cycle = ((t + d.src.phase) % d.src.period) / d.src.period;
      // 0.00..0.48: bead swells slowly on rim; 0.48..0.68: free-falls cleanly; 0.68..1.00: splash ring expands!
      if (cycle < 0.48) {
        const swell = 0.55 + (cycle / 0.48) * 0.55;
        d.drop.visible = true;
        d.drop.position.copy(d.src.pos);
        d.drop.scale.setScalar(swell);
        d.splash.visible = false;
      } else if (cycle < 0.68) {
        const fallU = (cycle - 0.48) / 0.20;
        const fallY = d.src.pos.y - fallU * fallU * (d.src.pos.y - d.src.floorY);
        d.drop.visible = true;
        d.drop.position.set(d.src.pos.x, fallY, d.src.pos.z);
        d.drop.scale.set(0.85, 1.35, 0.85);
        d.splash.visible = false;
      } else {
        const ripU = (cycle - 0.68) / 0.32;
        d.drop.visible = false;
        d.splash.visible = true;
        const sc = 0.6 + ripU * 4.4;
        d.splash.scale.set(sc, sc, 1);
        d.splash.material.opacity = (1.0 - ripU) * 0.65;
      }
    }

    // 4. Slow calm drift on far horizon sea-mist ribbons
    for (let i = 0; i < mistRibbons.length; i++) {
      mistRibbons[i].position.x = 6 + (i - 1) * 14 + Math.sin(t * 0.09 + i * 2.0) * 3.5;
    }
  }

  return {
    root,
    skyDome,
    rainMesh,
    rainbowMesh,
    update,
  };
}
