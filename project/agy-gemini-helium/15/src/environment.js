// Day/night sky cycle, celestial bodies, clouds, underwater fog, and glowstone lighting pool.

function createEnvironment({ THREE, scene, textures, world }) {
  const CENTER_X = WORLD_SIZE_X / 2;
  const CENTER_Y = 8;
  const CENTER_Z = WORLD_SIZE_Z / 2;
  const ORBIT_RADIUS = 66;
  const SUN_Z_TILT = 0.28;
  const STAR_RADIUS = 78;
  const STAR_COUNT = 220;

  const GLOWSTONE_POOL_SIZE = 2;
  const GLOWSTONE_SORT_INTERVAL = 0.2;

  const CLOUD_MIN_X = -18;
  const CLOUD_MAX_X = WORLD_SIZE_X + 18;
  const CLOUD_SPAN_X = CLOUD_MAX_X - CLOUD_MIN_X;

  const NORMAL_FOG_NEAR = 34;
  const NORMAL_FOG_FAR = 92;
  const WATER_FOG_NEAR = 1.0;
  const WATER_FOG_FAR = 14.0;
  const WATER_FOG_HEX = 0x1b5e91;
  const WATER_BG_HEX = 0x164c78;

  const SHADOW_SWITCH_HEIGHT = -0.08;

  // Deterministic PRNG for stars & voxel cloud layouts
  function mulberry32(seed) {
    let t = seed >>> 0;
    return function next() {
      t += 0x6d2b79f5;
      let x = Math.imul(t ^ (t >>> 15), t | 1);
      x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function wrapUnit(t) {
    if (!Number.isFinite(t)) return 0;
    const r = t % 1;
    return r < 0 ? r + 1 : r;
  }

  function makeCanvas(w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  }

  function createPixelTexture(canvas) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // Procedural 16x16 pixel-art glowing square sun
  function buildSunTexture() {
    const size = 16;
    const canvas = makeCanvas(size, size);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const edge = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (edge < 3.6) {
          ctx.fillStyle = '#fffde6';
          ctx.fillRect(x, y, 1, 1);
        } else if (edge < 5.1) {
          ctx.fillStyle = '#ffea85';
          ctx.fillRect(x, y, 1, 1);
        } else if (edge < 5.8) {
          ctx.fillStyle = '#ffc94d';
          ctx.fillRect(x, y, 1, 1);
        } else if (edge < 6.8) {
          const corner = Math.abs(x - 7.5) > 5.6 && Math.abs(y - 7.5) > 5.6;
          ctx.fillStyle = corner ? 'rgba(255, 200, 82, 0.22)' : 'rgba(255, 210, 96, 0.48)';
          ctx.fillRect(x, y, 1, 1);
        } else {
          const corner = Math.abs(x - 7.5) > 6.6 && Math.abs(y - 7.5) > 6.6;
          if (!corner) {
            ctx.fillStyle = 'rgba(255, 214, 112, 0.16)';
            ctx.fillRect(x, y, 1, 1);
          }
        }
      }
    }
    return createPixelTexture(canvas);
  }

  // Procedural 16x16 pixel-art silver-blue moon with subtle craters
  function buildMoonTexture() {
    const size = 16;
    const canvas = makeCanvas(size, size);
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size, size);

    const rng = mulberry32(0x1f0099);
    const craters = [
      [4, 4, 2, 2],
      [10, 5, 2, 1],
      [8, 9, 3, 2],
      [4, 10, 1, 2],
      [11, 10, 2, 2],
      [6, 6, 1, 1],
    ];

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const edge = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (edge > 5.8) {
          const corner = Math.abs(x - 7.5) > 6.6 && Math.abs(y - 7.5) > 6.6;
          if (!corner && edge < 6.8) {
            ctx.fillStyle = 'rgba(182, 208, 250, 0.24)';
            ctx.fillRect(x, y, 1, 1);
          }
          continue;
        }
        const n = rng();
        if (edge > 4.9) {
          ctx.fillStyle = n > 0.45 ? '#c6d6ee' : '#b2c5e3';
        } else {
          ctx.fillStyle = n > 0.72 ? '#f4f8ff' : n > 0.28 ? '#e2ecfb' : '#cfdcf2';
        }
        ctx.fillRect(x, y, 1, 1);
      }
    }

    for (let i = 0; i < craters.length; i++) {
      const [cx, cy, cw, ch] = craters[i];
      for (let dy = 0; dy < ch; dy++) {
        for (let dx = 0; dx < cw; dx++) {
          const shade = (dx === 0 && dy === 0) ? '#98adc9' : '#a9bdd9';
          ctx.fillStyle = shade;
          ctx.fillRect(cx + dx, cy + dy, 1, 1);
        }
      }
    }

    return createPixelTexture(canvas);
  }

  // --- 1. Lighting Rig ---
  const hemiLight = new THREE.HemisphereLight(0xe6f4ff, 0x7b896a, 1.05);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4d6, 1.9);
  sunLight.target.position.set(CENTER_X, CENTER_Y, CENTER_Z);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.left = -34;
  sunLight.shadow.camera.right = 34;
  sunLight.shadow.camera.top = 34;
  sunLight.shadow.camera.bottom = -34;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 120;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.03;
  sunLight.shadow.camera.updateProjectionMatrix();
  scene.add(sunLight);
  scene.add(sunLight.target);

  scene.background = new THREE.Color(0x88c4f7);
  scene.fog = new THREE.Fog(0x9ed0fa, NORMAL_FOG_NEAR, NORMAL_FOG_FAR);

  // Bounded warm golden PointLight pool for nearest glowstone lanterns
  const glowstoneLights = [];
  for (let i = 0; i < GLOWSTONE_POOL_SIZE; i++) {
    const light = new THREE.PointLight(0xffcb66, 0, 15, 1.4);
    light.castShadow = false;
    light.position.set(CENTER_X, CENTER_Y, CENTER_Z);
    scene.add(light);
    glowstoneLights.push(light);
  }

  // --- 2. Celestial Bodies & Atmosphere ---
  const celestialGroup = new THREE.Group();
  celestialGroup.name = 'celestial';
  scene.add(celestialGroup);

  const sunTexture = buildSunTexture();
  const sunGeo = new THREE.PlaneGeometry(14, 14);
  const sunMat = new THREE.MeshBasicMaterial({
    map: sunTexture,
    transparent: true,
    opacity: 1.0,
    fog: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.name = 'sun';
  celestialGroup.add(sunMesh);

  const moonTexture = buildMoonTexture();
  const moonGeo = new THREE.PlaneGeometry(11, 11);
  const moonMat = new THREE.MeshBasicMaterial({
    map: moonTexture,
    transparent: true,
    opacity: 1.0,
    fog: false,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonMesh.name = 'moon';
  celestialGroup.add(moonMesh);

  // Star dome (y > 6 above horizon center, radius 78)
  const starRng = mulberry32(0x57a951);
  const starPositions = new Float32Array(STAR_COUNT * 3);
  const starColors = new Float32Array(STAR_COUNT * 3);
  let starIdx = 0;
  while (starIdx < STAR_COUNT) {
    const u = starRng() * 2 - 1;
    const theta = starRng() * Math.PI * 2;
    const sinPhi = Math.sqrt(Math.max(0, 1 - u * u));
    const lx = sinPhi * Math.cos(theta) * STAR_RADIUS;
    const ly = Math.abs(u) * STAR_RADIUS;
    const lz = sinPhi * Math.sin(theta) * STAR_RADIUS;
    if (ly <= 6) continue;

    starPositions[starIdx * 3] = CENTER_X + lx;
    starPositions[starIdx * 3 + 1] = CENTER_Y + ly;
    starPositions[starIdx * 3 + 2] = CENTER_Z + lz;

    const tint = starRng();
    if (tint < 0.25) {
      starColors[starIdx * 3] = 0.80;
      starColors[starIdx * 3 + 1] = 0.89;
      starColors[starIdx * 3 + 2] = 1.0;
    } else if (tint < 0.45) {
      starColors[starIdx * 3] = 1.0;
      starColors[starIdx * 3 + 1] = 0.96;
      starColors[starIdx * 3 + 2] = 0.86;
    } else {
      const b = 0.88 + starRng() * 0.12;
      starColors[starIdx * 3] = b;
      starColors[starIdx * 3 + 1] = b;
      starColors[starIdx * 3 + 2] = Math.min(1, b + 0.04);
    }
    starIdx++;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 2.2,
    sizeAttenuation: false,
    vertexColors: true,
    transparent: true,
    opacity: 0.0,
    fog: false,
    depthWrite: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.name = 'stars';
  celestialGroup.add(starPoints);

  // Drifting flat puffy voxel cloud clusters hovering at y = 28..30
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'clouds';
  scene.add(cloudGroup);

  const cloudRng = mulberry32(0xc100d5);
  const cloudBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const cloudMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.86,
    depthWrite: true,
  });

  const CLOUD_COUNT = 10;
  const clouds = [];
  for (let i = 0; i < CLOUD_COUNT; i++) {
    const cluster = new THREE.Group();
    const baseX = CLOUD_MIN_X + (i + 0.15 + cloudRng() * 0.7) * (CLOUD_SPAN_X / CLOUD_COUNT);
    const baseY = 28.0 + cloudRng() * 2.0;
    const baseZ = -6 + ((i * 19) % 58) + (cloudRng() - 0.5) * 8;
    cluster.position.set(baseX, baseY, baseZ);

    const puffCount = 3 + ((cloudRng() * 3) | 0);
    for (let p = 0; p < puffCount; p++) {
      const box = new THREE.Mesh(cloudBoxGeo, cloudMat);
      const sx = 3.2 + cloudRng() * 4.4;
      const sy = 1.0 + (p === 0 ? 0.45 : cloudRng() * 0.35);
      const sz = 2.6 + cloudRng() * 3.8;
      box.scale.set(sx, sy, sz);
      if (p > 0) {
        box.position.set(
          (cloudRng() - 0.5) * 5.2,
          (cloudRng() < 0.35 ? 0.45 : 0.0),
          (cloudRng() - 0.5) * 3.8
        );
      }
      box.castShadow = false;
      box.receiveShadow = false;
      cluster.add(box);
    }

    cloudGroup.add(cluster);
    clouds.push({
      group: cluster,
      speed: 0.72 + cloudRng() * 0.55,
    });
  }

  // --- 3. Smooth Day/Night Interpolation Helpers ---
  // Keyframe palette stops indexed by sunHeight in [-1, 1]
  const SKY_STOPS = [
    { h: -1.0, sky: 0x102140, fog: 0x162a4f, dir: 0x9cbcf2, dirInt: 0.92, hemiSky: 0x4c6b9e, hemiGnd: 0x2c3b54, hemiInt: 0.92, cloud: 0x4f6487 },
    { h: -0.35, sky: 0x182d54, fog: 0x213863, dir: 0xa6c2f0, dirInt: 0.86, hemiSky: 0x5271a3, hemiGnd: 0x314059, hemiInt: 0.90, cloud: 0x617699 },
    { h: -0.08, sky: 0x31406b, fog: 0x454c75, dir: 0xb5bfe0, dirInt: 0.42, hemiSky: 0x6c77a6, hemiGnd: 0x3f4357, hemiInt: 0.86, cloud: 0x8f829c },
    { h: 0.02, sky: 0xf2a174, fog: 0xeda57e, dir: 0xffb370, dirInt: 1.28, hemiSky: 0xffd2ab, hemiGnd: 0x7a6856, hemiInt: 0.95, cloud: 0xffd4ad },
    { h: 0.26, sky: 0x9fd0f7, fog: 0xb9d9f0, dir: 0xffdfad, dirInt: 1.68, hemiSky: 0xdfefff, hemiGnd: 0x859071, hemiInt: 1.04, cloud: 0xfff3e0 },
    { h: 0.65, sky: 0x7ec0f8, fog: 0x9cd0fa, dir: 0xfff4d6, dirInt: 1.92, hemiSky: 0xe6f4ff, hemiGnd: 0x839171, hemiInt: 1.12, cloud: 0xffffff },
    { h: 1.0, sky: 0x74b9f7, fog: 0x98cdfa, dir: 0xfff8e8, dirInt: 2.05, hemiSky: 0xecf7ff, hemiGnd: 0x879673, hemiInt: 1.16, cloud: 0xffffff },
  ];

  // Warm sunset tint colors mixed in around horizon when sun is setting (cosA < 0)
  const SUNSET_SKY = new THREE.Color(0xeb7f59);
  const SUNSET_FOG = new THREE.Color(0xe08560);
  const SUNSET_DIR = new THREE.Color(0xff904c);
  const SUNSET_HEMI = new THREE.Color(0xffb180);
  const SUNSET_CLOUD = new THREE.Color(0xffb58d);

  // Scratch colors to avoid per-frame allocations
  const tmpColorA = new THREE.Color();
  const tmpColorB = new THREE.Color();
  const skyColor = new THREE.Color();
  const fogColor = new THREE.Color();
  const dirColor = new THREE.Color();
  const hemiSkyColor = new THREE.Color();
  const hemiGndColor = new THREE.Color();
  const cloudColor = new THREE.Color();

  function sampleStopColor(out, aHex, bHex, t) {
    tmpColorA.setHex(aHex);
    tmpColorB.setHex(bHex);
    out.copy(tmpColorA).lerp(tmpColorB, t);
  }

  function samplePalette(sunHeight, cosA) {
    const h = clamp(sunHeight, -1, 1);
    let idx = 0;
    while (idx < SKY_STOPS.length - 2 && h > SKY_STOPS[idx + 1].h) {
      idx++;
    }
    const s0 = SKY_STOPS[idx];
    const s1 = SKY_STOPS[idx + 1];
    const span = s1.h - s0.h;
    const t = span > 1e-6 ? clamp((h - s0.h) / span, 0, 1) : 0;

    sampleStopColor(skyColor, s0.sky, s1.sky, t);
    sampleStopColor(fogColor, s0.fog, s1.fog, t);
    sampleStopColor(dirColor, s0.dir, s1.dir, t);
    sampleStopColor(hemiSkyColor, s0.hemiSky, s1.hemiSky, t);
    sampleStopColor(hemiGndColor, s0.hemiGnd, s1.hemiGnd, t);
    sampleStopColor(cloudColor, s0.cloud, s1.cloud, t);

    // Richer coral-amber hues on sunset side vs softer rose-peach dawn
    const horizonMask = (1 - smoothstep(0.02, 0.34, Math.abs(h - 0.02)));
    const sunsetWeight = horizonMask * smoothstep(-0.15, 0.35, -cosA) * 0.65;
    if (sunsetWeight > 0.001) {
      skyColor.lerp(SUNSET_SKY, sunsetWeight);
      fogColor.lerp(SUNSET_FOG, sunsetWeight);
      dirColor.lerp(SUNSET_DIR, sunsetWeight * 0.7);
      hemiSkyColor.lerp(SUNSET_HEMI, sunsetWeight * 0.55);
      cloudColor.lerp(SUNSET_CLOUD, sunsetWeight * 0.75);
    }

    return {
      dirInt: lerp(s0.dirInt, s1.dirInt, t),
      hemiInt: lerp(s0.hemiInt, s1.hemiInt, t),
    };
  }

  // --- 4. Simulation State ---
  let timeOfDay = wrapUnit(typeof INITIAL_TIME_OF_DAY === 'number' ? INITIAL_TIME_OF_DAY : 0.27);
  let dayLocked = false;
  let lastSunHeight = 0;
  let lastCosA = 1;
  let lastHeadInWater = false;
  let sortCooldown = 0;
  let lastCamX = CENTER_X;
  let lastCamY = CENTER_Y + 4;
  let lastCamZ = CENTER_Z;
  let cachedSortedGlowstones = [];

  function computeSunAngle(t) {
    // 0.15 sunrise (sin=0), 0.27 bright morning (~43°, sin≈0.68), 0.40 noon (sin=1), 0.65 sunset, 0.90 midnight
    return (t - 0.15) * Math.PI * 2;
  }

  function refreshGlowstoneSelection(force) {
    if (!world || typeof world.getGlowstonePositions !== 'function') {
      cachedSortedGlowstones = [];
      return;
    }
    if (!force && sortCooldown > 0) return;

    sortCooldown = GLOWSTONE_SORT_INTERVAL;
    const positions = world.getGlowstonePositions();
    if (!positions || positions.length === 0) {
      cachedSortedGlowstones = [];
      return;
    }

    const withDist = new Array(positions.length);
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i];
      const cx = p.x + 0.5;
      const cy = p.y + 0.5;
      const cz = p.z + 0.5;
      const dx = cx - lastCamX;
      const dy = cy - lastCamY;
      const dz = cz - lastCamZ;
      withDist[i] = { x: cx, y: cy, z: cz, d2: dx * dx + dy * dy + dz * dz };
    }
    withDist.sort((a, b) => a.d2 - b.d2);
    const take = Math.min(GLOWSTONE_POOL_SIZE, withDist.length);
    cachedSortedGlowstones = withDist.slice(0, take);
  }

  function updateGlowstoneLights(sunHeight, dt, force) {
    if (dt > 0 && sortCooldown > 0) {
      sortCooldown -= dt;
    }
    refreshGlowstoneSelection(force);

    // Gentle warm accent by day (~0.55), rich lantern glow at dusk/night (~5.6)
    const glowBoost = 1 - smoothstep(-0.35, 0.45, sunHeight);
    const pointIntensity = lerp(0.55, 5.6, glowBoost);

    for (let i = 0; i < GLOWSTONE_POOL_SIZE; i++) {
      const light = glowstoneLights[i];
      if (i < cachedSortedGlowstones.length) {
        const g = cachedSortedGlowstones[i];
        light.position.set(g.x, g.y, g.z);
        light.intensity = pointIntensity;
      } else {
        light.intensity = 0;
      }
    }

    // Drive emissive glowstone block material smoothly from 0.78 (noon) to 1.85 (midnight)
    if (textures && textures.materials && textures.materials.emissive) {
      const nightFactor = clamp((1 - sunHeight) * 0.5, 0, 1);
      textures.materials.emissive.emissiveIntensity = lerp(0.78, 1.85, Math.pow(nightFactor, 0.85));
    }
  }

  function applyAtmosphereAndLights(dt, force) {
    const sunAngle = computeSunAngle(timeOfDay);
    const cosA = Math.cos(sunAngle);
    const sinA = Math.sin(sunAngle);
    lastCosA = cosA;
    lastSunHeight = sinA;

    // Tilt sun orbit along Z so voxel shadows fall diagonally across terrain
    const sx = CENTER_X + cosA * ORBIT_RADIUS;
    const sy = CENTER_Y + sinA * ORBIT_RADIUS;
    const sz = CENTER_Z + SUN_Z_TILT * ORBIT_RADIUS;

    sunMesh.position.set(sx, sy, sz);
    sunMesh.lookAt(CENTER_X, CENTER_Y, CENTER_Z);
    sunMat.opacity = smoothstep(-0.18, 0.04, sinA);

    // Moon orbits strictly opposite the sun through world center
    const mx = CENTER_X - (sx - CENTER_X);
    const my = CENTER_Y - (sy - CENTER_Y);
    const mz = CENTER_Z - (sz - CENTER_Z);
    moonMesh.position.set(mx, my, mz);
    moonMesh.lookAt(CENTER_X, CENTER_Y, CENTER_Z);
    moonMat.opacity = smoothstep(-0.18, 0.04, -sinA);

    // Stars fade smoothly from 0 during day to 0.92 at midnight
    const starAlpha = (1 - smoothstep(-0.35, 0.08, sinA)) * 0.92;
    starMat.opacity = starAlpha;
    starPoints.visible = starAlpha > 0.005;

    // Interpolate sky/fog/light colors
    const intensities = samplePalette(sinA, cosA);

    if (lastHeadInWater) {
      scene.background.setHex(WATER_BG_HEX);
      scene.fog.color.setHex(WATER_FOG_HEX);
      scene.fog.near = WATER_FOG_NEAR;
      scene.fog.far = WATER_FOG_FAR;
    } else {
      scene.background.copy(skyColor);
      scene.fog.color.copy(fogColor);
      scene.fog.near = NORMAL_FOG_NEAR;
      scene.fog.far = NORMAL_FOG_FAR;
    }

    sunLight.color.copy(dirColor);
    sunLight.intensity = intensities.dirInt;
    if (sinA < SHADOW_SWITCH_HEIGHT) {
      // Soft cool moonlight casts crisp readable night silhouettes
      sunLight.position.set(mx, my, mz);
    } else {
      sunLight.position.set(sx, sy, sz);
    }
    sunLight.target.position.set(CENTER_X, CENTER_Y, CENTER_Z);
    sunLight.target.updateMatrixWorld();

    hemiLight.color.copy(hemiSkyColor);
    hemiLight.groundColor.copy(hemiGndColor);
    hemiLight.intensity = intensities.hemiInt;

    cloudMat.color.copy(cloudColor);

    updateGlowstoneLights(sinA, dt, force);
  }

  function update(dt, opts) {
    const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
    const options = opts || {};

    if (options.cameraPos) {
      lastCamX = options.cameraPos.x;
      lastCamY = options.cameraPos.y;
      lastCamZ = options.cameraPos.z;
    }
    if (typeof options.headInWater === 'boolean') {
      lastHeadInWater = options.headInWater;
    }

    if (!dayLocked && step > 0) {
      timeOfDay = wrapUnit(timeOfDay + step / DAY_CYCLE_SECONDS);
    }

    if (step > 0) {
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        let nextX = c.group.position.x + c.speed * step;
        if (nextX > CLOUD_MAX_X || nextX < CLOUD_MIN_X) {
          const offset = (nextX - CLOUD_MIN_X) % CLOUD_SPAN_X;
          nextX = CLOUD_MIN_X + (offset < 0 ? offset + CLOUD_SPAN_X : offset);
        }
        c.group.position.x = nextX;
      }
    }

    applyAtmosphereAndLights(step, Boolean(options.force));
  }

  function setDayLocked(locked) {
    dayLocked = Boolean(locked);
  }

  function toggleDayLocked() {
    dayLocked = !dayLocked;
    return dayLocked;
  }

  function isDayLocked() {
    return dayLocked;
  }

  function setTimeOfDay(t) {
    if (!Number.isFinite(t)) return;
    timeOfDay = wrapUnit(t);
    applyAtmosphereAndLights(0, true);
  }

  function getTimeOfDay() {
    return timeOfDay;
  }

  function getSunHeight() {
    return lastSunHeight;
  }

  function getPhaseLabel() {
    if (lastSunHeight > 0.32) return '白天';
    if (lastSunHeight > -0.05) return lastCosA >= 0 ? '黎明' : '黄昏';
    return '夜晚';
  }

  function getSkyColorHex() {
    return scene.background.getHex();
  }

  function getGlowstoneLightCount() {
    let count = 0;
    for (let i = 0; i < glowstoneLights.length; i++) {
      if (glowstoneLights[i].intensity > 0) count++;
    }
    return count;
  }

  function dispose() {
    scene.remove(hemiLight);
    scene.remove(sunLight);
    scene.remove(sunLight.target);
    for (let i = 0; i < glowstoneLights.length; i++) {
      scene.remove(glowstoneLights[i]);
    }
    scene.remove(celestialGroup);
    scene.remove(cloudGroup);

    sunGeo.dispose();
    sunMat.dispose();
    sunTexture.dispose();
    moonGeo.dispose();
    moonMat.dispose();
    moonTexture.dispose();
    starGeo.dispose();
    starMat.dispose();
    cloudBoxGeo.dispose();
    cloudMat.dispose();
  }

  // Apply initial bright sunlit morning frame immediately
  applyAtmosphereAndLights(0, true);

  return {
    update,
    setDayLocked,
    toggleDayLocked,
    isDayLocked,
    setTimeOfDay,
    getTimeOfDay,
    getSunHeight,
    getPhaseLabel,
    getSkyColorHex,
    getGlowstoneLightCount,
    dispose,
  };
}
