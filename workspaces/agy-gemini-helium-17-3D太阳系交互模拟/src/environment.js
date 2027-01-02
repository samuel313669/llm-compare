/**
 * 深空宇宙背景、多色温恒星场与主小行星带模块
 * 仅通过参数接收 Three.js 命名空间，零外部图片/网络依赖，确保单文件打包安全。
 */

const ENV_GALACTIC_TILT_DEG = 28;
const ENV_GALACTIC_AZIMUTH_RAD = 2.05;

const ENV_STAR_SPECTRAL_BANDS = [
  { weight: 0.06, hex: 0xa8caff }, // O/B 热蓝白星
  { weight: 0.09, hex: 0xcad8ff }, // B/A 蓝白星
  { weight: 0.29, hex: 0xf4f7ff }, // A/F 纯白星
  { weight: 0.24, hex: 0xfff2d6 }, // G 太阳型黄白星
  { weight: 0.20, hex: 0xffd1a3 }, // K 暖橙黄星
  { weight: 0.12, hex: 0xffad8a }, // M 柔和冷红矮星
];

const ENV_ASTEROID_COLOR_BANDS = [
  { weight: 0.28, minHex: 0x4c4f57, maxHex: 0x676b74 }, // 碳质灰黑岩石 (C-type)
  { weight: 0.30, minHex: 0x6d5f54, maxHex: 0x8b7968 }, // 尘棕板岩 (C/S transition)
  { weight: 0.26, minHex: 0x8c735a, maxHex: 0xa88a6d }, // 暖铁硅酸盐 (S/M-type)
  { weight: 0.16, minHex: 0xa49e93, maxHex: 0xc2bab0 }, // 浅色球粒陨石碎屑
];

function envCreateRng(seed) {
  let state = (seed >>> 0) || 1;
  return function envNextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function envClamp(value, min, max) {
  return value < min ? min : (value > max ? max : value);
}

function envGaussianRandom(rng) {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(Math.PI * 2.0 * u2);
}

function envGetGalacticBasis(THREE) {
  const tiltRad = (ENV_GALACTIC_TILT_DEG * Math.PI) / 180;
  const sinTilt = Math.sin(tiltRad);
  const cosTilt = Math.cos(tiltRad);

  // 银河系银盘法向量相对黄道面倾斜约 28°，斜贯默认全景视角后方
  const normal = new THREE.Vector3(
    sinTilt * Math.sin(ENV_GALACTIC_AZIMUTH_RAD),
    cosTilt,
    sinTilt * Math.cos(ENV_GALACTIC_AZIMUTH_RAD)
  ).normalize();

  const refAxis = new THREE.Vector3(0, 0, -1);
  const right = new THREE.Vector3().crossVectors(refAxis, normal);
  if (right.lengthSq() < 1e-4) {
    right.set(1, 0, 0);
  } else {
    right.normalize();
  }
  const forward = new THREE.Vector3().crossVectors(normal, right).normalize();

  // 银心微暖光晕方向：落在全景右后方银盘内，构图克制而有纵深
  const coreDir = new THREE.Vector3(0.38, -0.06, -0.92);
  coreDir.addScaledVector(normal, -coreDir.dot(normal)).normalize();

  return { normal, right, forward, coreDir };
}

function envPickStarColor(THREE, rng, outColor) {
  const roll = rng();
  let acc = 0;
  let chosenHex = 0xf4f7ff;
  for (let i = 0; i < ENV_STAR_SPECTRAL_BANDS.length; i += 1) {
    acc += ENV_STAR_SPECTRAL_BANDS[i].weight;
    if (roll <= acc) {
      chosenHex = ENV_STAR_SPECTRAL_BANDS[i].hex;
      break;
    }
  }
  outColor.setHex(chosenHex);
  const tintJitter = 0.9 + rng() * 0.14;
  outColor.r = envClamp(outColor.r * (0.96 + rng() * 0.08) * tintJitter, 0.0, 1.0);
  outColor.g = envClamp(outColor.g * (0.96 + rng() * 0.08) * tintJitter, 0.0, 1.0);
  outColor.b = envClamp(outColor.b * (0.96 + rng() * 0.08) * tintJitter, 0.0, 1.0);
  return outColor;
}

function envPickAsteroidColor(THREE, rng, outColor, tempColor) {
  const roll = rng();
  let acc = 0;
  let band = ENV_ASTEROID_COLOR_BANDS[0];
  for (let i = 0; i < ENV_ASTEROID_COLOR_BANDS.length; i += 1) {
    acc += ENV_ASTEROID_COLOR_BANDS[i].weight;
    if (roll <= acc) {
      band = ENV_ASTEROID_COLOR_BANDS[i];
      break;
    }
  }
  outColor.setHex(band.minHex);
  tempColor.setHex(band.maxHex);
  outColor.lerp(tempColor, rng());
  // 细微表面亮度起伏，避免岩石群呈现单调同色
  const shade = 0.86 + rng() * 0.28;
  outColor.multiplyScalar(shade);
  outColor.r = envClamp(outColor.r, 0.0, 1.0);
  outColor.g = envClamp(outColor.g, 0.0, 1.0);
  outColor.b = envClamp(outColor.b, 0.0, 1.0);
  return outColor;
}

function envDisplaceRockGeometry(THREE, seed) {
  const rng = envCreateRng(seed);
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const posAttr = geometry.attributes.position;
  const scaleMap = new Map();

  // 对非索引几何体的重合顶点使用量化坐标共享位移比例，确保多面体表面水密无裂隙
  const axisX = 0.82 + rng() * 0.36;
  const axisY = 0.68 + rng() * 0.36;
  const axisZ = 0.78 + rng() * 0.38;

  for (let i = 0; i < posAttr.count; i += 1) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const z = posAttr.getZ(i);
    const key =
      Math.round(x * 1000) +
      ',' +
      Math.round(y * 1000) +
      ',' +
      Math.round(z * 1000);

    let displacement = scaleMap.get(key);
    if (displacement === undefined) {
      const ridge =
        Math.sin(x * 3.1 + seed * 0.01) *
        Math.cos(y * 2.7 - z * 2.3) *
        0.09;
      displacement = envClamp(0.76 + rng() * 0.42 + ridge, 0.66, 1.24);
      scaleMap.set(key, displacement);
    }

    posAttr.setXYZ(
      i,
      x * axisX * displacement,
      y * axisY * displacement,
      z * axisZ * displacement
    );
  }

  posAttr.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function envSampleAsteroidRadius(rng, innerRadius, outerRadius, bandMinT, bandMaxT) {
  // 温和中部聚集分布 + 类似柯克伍德空隙 (Kirkwood-like) 的有机稀疏带
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const bell = (rng() + rng()) * 0.5;
    const t = bandMinT + (bandMaxT - bandMinT) * bell;
    const gap1 = Math.exp(-Math.pow((t - 0.36) / 0.038, 2));
    const gap2 = Math.exp(-Math.pow((t - 0.68) / 0.032, 2));
    const keepProb = 1.0 - Math.max(gap1 * 0.62, gap2 * 0.55);
    if (rng() <= keepProb) {
      return innerRadius + (outerRadius - innerRadius) * t;
    }
  }
  const fallbackT = bandMinT + (bandMaxT - bandMinT) * ((rng() + rng()) * 0.5);
  return innerRadius + (outerRadius - innerRadius) * fallbackT;
}

export function createNebulaBackdrop(THREE) {
  const basis = envGetGalacticBasis(THREE);
  const geometry = new THREE.SphereGeometry(560, 48, 32);

  const uniforms = {
    uTime: { value: 0 },
    uGalNormal: { value: basis.normal },
    uGalRight: { value: basis.right },
    uGalForward: { value: basis.forward },
    uCoreDir: { value: basis.coreDir },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;

      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uGalNormal;
      uniform vec3 uGalRight;
      uniform vec3 uGalForward;
      uniform vec3 uCoreDir;

      varying vec3 vWorldDir;

      float envHash(vec3 p) {
        p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.23));
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float envNoise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);

        float n000 = envHash(i + vec3(0.0, 0.0, 0.0));
        float n100 = envHash(i + vec3(1.0, 0.0, 0.0));
        float n010 = envHash(i + vec3(0.0, 1.0, 0.0));
        float n110 = envHash(i + vec3(1.0, 1.0, 0.0));
        float n001 = envHash(i + vec3(0.0, 0.0, 1.0));
        float n101 = envHash(i + vec3(1.0, 0.0, 1.0));
        float n011 = envHash(i + vec3(0.0, 1.0, 1.0));
        float n111 = envHash(i + vec3(1.0, 1.0, 1.0));

        float nx00 = mix(n000, n100, f.x);
        float nx10 = mix(n010, n110, f.x);
        float nx01 = mix(n001, n101, f.x);
        float nx11 = mix(n011, n111, f.x);

        float nxy0 = mix(nx00, nx10, f.y);
        float nxy1 = mix(nx01, nx11, f.y);
        return mix(nxy0, nxy1, f.z);
      }

      float envFbm(vec3 p) {
        float value = 0.0;
        float amplitude = 0.5;
        for (int i = 0; i < 4; i++) {
          value += amplitude * envNoise(p);
          p = p * 2.03 + vec3(13.7, -9.2, 6.4);
          amplitude *= 0.5;
        }
        return value;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);

        // 极深靛黑宇宙底色 (#010309 左右)，两极略微沉暗
        vec3 baseVoid = mix(
          vec3(0.002, 0.005, 0.015),
          vec3(0.005, 0.013, 0.036),
          1.0 - abs(dir.y) * 0.62
        );

        // 倾斜银河系平面坐标
        float galLat = dot(dir, uGalNormal);
        float galX = dot(dir, uGalRight);
        float galZ = dot(dir, uGalForward);

        float drift = uTime * 0.0025;
        vec3 warpSample = vec3(galX * 2.8 + drift, galLat * 3.4, galZ * 2.8 - drift * 0.6);
        float warp = envFbm(warpSample + vec3(1.7, 3.1, -2.2));
        float cloud = envFbm(dir * 3.2 + vec3(warp * 0.9, -warp * 0.4, drift));
        float fineDust = envFbm(dir * 7.8 + vec3(2.4, warp * 1.1, -1.9));

        // 柔和银河光带包络与大裂谷暗尘遮挡
        float bandBroad = exp(-galLat * galLat * 8.5);
        float bandCore = exp(-galLat * galLat * 26.0);
        float dustRift = smoothstep(0.42, 0.78, fineDust * 0.72 + cloud * 0.38) * exp(-galLat * galLat * 54.0);

        vec3 sapphireTint = vec3(0.022, 0.044, 0.105);
        vec3 violetTint = vec3(0.040, 0.024, 0.082);
        vec3 color = baseVoid;

        // 主银盘星雾：宝石蓝与微弱紫罗兰交错，保持极低亮度绝不抢夺行星风采
        vec3 bandColor = mix(sapphireTint, violetTint, smoothstep(0.32, 0.72, warp));
        float bandIntensity = bandBroad * (0.34 + 0.78 * cloud) + bandCore * (0.18 + 0.35 * warp);
        color += bandColor * bandIntensity * (1.0 - dustRift * 0.68);

        // 克制的银心暖琥珀微晕
        float coreAlign = max(0.0, dot(dir, uCoreDir));
        float coreSq = coreAlign * coreAlign;
        float coreGlow = (coreSq * coreSq * coreSq * coreAlign) * bandBroad * (0.55 + 0.65 * cloud);
        vec3 amberCore = vec3(0.115, 0.068, 0.036);
        color += amberCore * coreGlow * (1.0 - dustRift * 0.55);

        // 银盘外极淡的深空冷蓝/紫罗兰星云薄纱
        float wisp = smoothstep(0.56, 0.86, envFbm(dir * 2.15 + vec3(-4.2, 1.3, 2.7)));
        color += mix(vec3(0.008, 0.016, 0.042), vec3(0.020, 0.011, 0.036), fineDust) * wisp * 0.62;

        // 微弱像素抖动消除暗部 8-bit 渐变色带
        float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        color = max(vec3(0.0), color + dither);

        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'nebula-backdrop';
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;

  return {
    mesh,
    update(elapsedTime) {
      if (typeof elapsedTime === 'number' && Number.isFinite(elapsedTime)) {
        uniforms.uTime.value = elapsedTime;
      }
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createStarfield(THREE, config, starSprite) {
  const count = config && typeof config.count === 'number' ? Math.max(1, Math.floor(config.count)) : 4800;
  const minRadius = config && typeof config.minRadius === 'number' ? config.minRadius : 230;
  const maxRadius = config && typeof config.maxRadius === 'number' ? config.maxRadius : 520;

  const rng = envCreateRng(20261219);
  const basis = envGetGalacticBasis(THREE);

  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const twinkleWeights = new Float32Array(count);

  const tempDir = new THREE.Vector3();
  const tempColor = new THREE.Color();

  const galacticCount = Math.floor(count * 0.35);

  for (let i = 0; i < count; i += 1) {
    const isGalactic = i >= count - galacticCount;

    if (isGalactic) {
      // ~35% 恒星柔和富集在倾斜约 28° 的银河银盘带附近
      const lon = rng() * Math.PI * 2.0;
      const lat = envClamp(envGaussianRandom(rng) * 0.16, -0.82, 0.82);
      const cosLat = Math.cos(lat);
      tempDir
        .set(0, 0, 0)
        .addScaledVector(basis.right, Math.cos(lon) * cosLat)
        .addScaledVector(basis.forward, Math.sin(lon) * cosLat)
        .addScaledVector(basis.normal, Math.sin(lat))
        .normalize();
    } else {
      // ~65% 恒星各向同性均匀分布于深空球壳
      const u = rng() * 2.0 - 1.0;
      const phi = rng() * Math.PI * 2.0;
      const sinTheta = Math.sqrt(Math.max(0.0, 1.0 - u * u));
      tempDir.set(
        sinTheta * Math.cos(phi),
        u,
        sinTheta * Math.sin(phi)
      );
    }

    const rT = Math.pow(rng(), 0.65);
    const radius = minRadius + (maxRadius - minRadius) * rT;

    const i3 = i * 3;
    positions[i3] = tempDir.x * radius;
    positions[i3 + 1] = tempDir.y * radius;
    positions[i3 + 2] = tempDir.z * radius;

    envPickStarColor(THREE, rng, tempColor);
    const magRoll = rng();
    let starSize;
    let lumBoost;
    if (magRoll > 0.985) {
      starSize = 4.6 + rng() * 2.1;
      lumBoost = 1.0;
    } else if (magRoll > 0.91) {
      starSize = 3.8 + rng() * 2.0;
      lumBoost = 0.92 + rng() * 0.14;
    } else if (magRoll > 0.55) {
      starSize = 2.4 + rng() * 1.3;
      lumBoost = 0.72 + rng() * 0.25;
    } else {
      starSize = 1.6 + rng() * 0.9;
      lumBoost = 0.48 + rng() * 0.28;
    }

    // 银盘星群中掺杂少量微亮远星提升层次
    if (isGalactic && magRoll <= 0.55) {
      lumBoost *= 1.08;
    }

    colors[i3] = tempColor.r * lumBoost;
    colors[i3 + 1] = tempColor.g * lumBoost;
    colors[i3 + 2] = tempColor.b * lumBoost;

    sizes[i] = starSize;
    phases[i] = rng() * Math.PI * 2.0;
    twinkleWeights[i] = 0.1 + rng() * 0.26;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
  geometry.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkleWeights, 1));

  const hasSprite = Boolean(starSprite);
  const pixelRatio =
    typeof window !== 'undefined' && window.devicePixelRatio
      ? Math.min(window.devicePixelRatio, 2)
      : 1;

  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: pixelRatio },
  };
  if (hasSprite) {
    uniforms.uSprite = { value: starSprite };
  }

  const material = new THREE.ShaderMaterial({
    uniforms,
    defines: hasSprite ? { USE_STAR_SPRITE: 1 } : {},
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aPhase;
      attribute float aTwinkle;

      uniform float uTime;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vCoreBoost;

      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        float distScale = 340.0 / max(160.0, -mvPosition.z);

        float speed = 0.7 + fract(aPhase * 1.37) * 1.05;
        float twinkleWave = 0.5 + 0.5 * sin(uTime * speed + aPhase);
        float shimmer = 1.0 - aTwinkle * twinkleWave;

        vColor = aColor * shimmer;
        vCoreBoost = clamp((aSize - 2.6) * 0.18, 0.0, 0.48);

        float rawSize = aSize * uPixelRatio * distScale * (0.94 + 0.08 * shimmer);
        gl_PointSize = clamp(rawSize, 1.15 * uPixelRatio, 13.0 * uPixelRatio);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      #ifdef USE_STAR_SPRITE
        uniform sampler2D uSprite;
      #endif

      varying vec3 vColor;
      varying float vCoreBoost;

      void main() {
        vec2 uv = gl_PointCoord - 0.5;
        float dist = length(uv) * 2.0;
        if (dist > 1.0) discard;

        float core = exp(-dist * dist * 7.2);
        float haloBase = max(0.0, 1.0 - dist);
        float halo = haloBase * haloBase * haloBase * 0.55;
        float alpha = clamp(core + halo, 0.0, 1.0);

        #ifdef USE_STAR_SPRITE
          vec4 spriteTex = texture2D(uSprite, gl_PointCoord);
          float spriteMask = spriteTex.a * max(spriteTex.r, max(spriteTex.g, spriteTex.b));
          alpha *= mix(1.0, spriteMask, 0.25);
        #endif

        vec3 finalColor = mix(vColor, vec3(1.0, 0.99, 0.97), core * (0.28 + vCoreBoost));
        gl_FragColor = vec4(finalColor * alpha, alpha);
      }
    `,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'starfield-points';
  points.frustumCulled = false;

  const group = new THREE.Group();
  group.name = 'starfield-group';
  group.add(points);

  let twinkleTime = 0;

  return {
    group,
    points,
    count,
    update(dt, elapsedTime, isPaused) {
      if (!isPaused) {
        if (typeof dt === 'number' && Number.isFinite(dt)) {
          twinkleTime += dt;
        } else if (typeof elapsedTime === 'number' && Number.isFinite(elapsedTime)) {
          twinkleTime = elapsedTime;
        }
      }
      uniforms.uTime.value = twinkleTime;
      if (typeof window !== 'undefined' && window.devicePixelRatio) {
        uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);
      }
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createAsteroidBelt(THREE, config) {
  const innerRadius = config && typeof config.innerRadius === 'number' ? config.innerRadius : 31.5;
  const outerRadius = config && typeof config.outerRadius === 'number' ? config.outerRadius : 37.8;
  const count = config && typeof config.count === 'number' ? Math.max(1, Math.floor(config.count)) : 1900;
  const verticalSpread = config && typeof config.verticalSpread === 'number' ? config.verticalSpread : 2.3;
  const angularSpeed = config && typeof config.angularSpeed === 'number' ? config.angularSpeed : 0.055;

  const innerCount = Math.max(1, Math.round(count * 0.6));
  const outerCount = Math.max(0, count - innerCount);
  const meanRadius = (innerRadius + outerRadius) * 0.5;

  const rng = envCreateRng(40961231);
  const innerGeometry = envDisplaceRockGeometry(THREE, 7101);
  const outerGeometry = envDisplaceRockGeometry(THREE, 9203);

  // 注意：使用 instanceColor 时保持 vertexColors: false，且材质 base color 为纯白避免双重压暗
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
    metalness: 0.12,
    flatShading: true,
    vertexColors: false,
  });

  const radii = new Float32Array(count);
  const thetas = new Float32Array(count);
  const heights = new Float32Array(count);
  const angularSpeeds = new Float32Array(count);
  const scalesX = new Float32Array(count);
  const scalesY = new Float32Array(count);
  const scalesZ = new Float32Array(count);
  const rotX = new Float32Array(count);
  const rotY = new Float32Array(count);
  const rotZ = new Float32Array(count);
  const tumbleSpeeds = new Float32Array(count);

  const dummyMatrix = new THREE.Matrix4();
  const dummyPos = new THREE.Vector3();
  const dummyEuler = new THREE.Euler();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3();
  const rockColor = new THREE.Color();
  const tempColor = new THREE.Color();

  function populateShell(mesh, offset, shellCount, bandMinT, bandMaxT) {
    for (let i = 0; i < shellCount; i += 1) {
      const idx = offset + i;
      const r = envSampleAsteroidRadius(rng, innerRadius, outerRadius, bandMinT, bandMaxT);
      let theta = rng() * Math.PI * 2.0;
      // 轻微角向密度波纹，避免过度均匀的几何环带感
      theta += Math.sin(theta * 3.0) * 0.055 + Math.cos(theta * 5.0 + 1.1) * 0.03;
      const y = envClamp(
        envGaussianRandom(rng) * (verticalSpread * 0.42),
        -verticalSpread,
        verticalSpread
      );

      const keplerFactor = Math.pow(meanRadius / Math.max(0.1, r), 1.5);
      const sizeRoll = rng();
      let baseScale;
      if (sizeRoll > 0.975) {
        baseScale = 0.28 + rng() * 0.14; // 少数较大矮行星碎块 (最高 0.42)
      } else {
        baseScale = 0.06 + Math.pow(rng(), 1.45) * 0.22;
      }

      const sx = baseScale * (0.78 + rng() * 0.48);
      const sy = baseScale * (0.58 + rng() * 0.46);
      const sz = baseScale * (0.74 + rng() * 0.50);

      const rx = rng() * Math.PI * 2.0;
      const ry = rng() * Math.PI * 2.0;
      const rz = rng() * Math.PI * 2.0;

      radii[idx] = r;
      thetas[idx] = theta;
      heights[idx] = y;
      angularSpeeds[idx] = angularSpeed * keplerFactor;
      scalesX[idx] = sx;
      scalesY[idx] = sy;
      scalesZ[idx] = sz;
      rotX[idx] = rx;
      rotY[idx] = ry;
      rotZ[idx] = rz;
      tumbleSpeeds[idx] = (rng() - 0.5) * 0.45;

      dummyPos.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
      dummyEuler.set(rx, ry, rz);
      dummyQuat.setFromEuler(dummyEuler);
      dummyScale.set(sx, sy, sz);
      dummyMatrix.compose(dummyPos, dummyQuat, dummyScale);
      mesh.setMatrixAt(i, dummyMatrix);

      envPickAsteroidColor(THREE, rng, rockColor, tempColor);
      mesh.setColorAt(i, rockColor);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
  }

  const innerMesh = new THREE.InstancedMesh(innerGeometry, material, innerCount);
  innerMesh.name = 'asteroid-belt-inner';
  populateShell(innerMesh, 0, innerCount, 0.0, 0.62);

  const group = new THREE.Group();
  group.name = 'asteroid-belt-group';
  group.add(innerMesh);

  const meshes = [innerMesh];
  let outerMesh = null;

  if (outerCount > 0) {
    outerMesh = new THREE.InstancedMesh(outerGeometry, material, outerCount);
    outerMesh.name = 'asteroid-belt-outer';
    populateShell(outerMesh, innerCount, outerCount, 0.44, 1.0);
    group.add(outerMesh);
    meshes.push(outerMesh);
  }

  let beltAngle = 0;

  return {
    group,
    mesh: innerMesh,
    meshes,
    count,
    getAngle() {
      return beltAngle;
    },
    update(dt, timeSpeed, isPaused) {
      if (isPaused) {
        return;
      }
      const safeDt = typeof dt === 'number' && Number.isFinite(dt) ? dt : 0;
      const safeSpeed = typeof timeSpeed === 'number' && Number.isFinite(timeSpeed) ? timeSpeed : 1;
      beltAngle += angularSpeed * safeDt * safeSpeed;

      // 内外层双壳差速旋转，呈现真实感开普勒剪切动态且支持双向倒流
      innerMesh.rotation.y = beltAngle * 1.12;
      if (outerMesh) {
        outerMesh.rotation.y = beltAngle * 0.86;
      }
    },
    dispose() {
      innerGeometry.dispose();
      outerGeometry.dispose();
      material.dispose();
    },
  };
}
