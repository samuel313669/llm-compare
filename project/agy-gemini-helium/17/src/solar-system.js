/**
 * 3D 太阳系天体系统、多层光环、大气散射光晕、公转轨道线与动力学引擎
 * 注意：遵循 build.py 单文件合并规范，无顶层 import、无 export default，内部符号以 sys/SYS_ 为前缀。
 */

const SYS_ORBIT_SEGMENTS = 256;
const SYS_DEFAULT_DAYS_PER_SEC = 18;

function sysDegToRad(deg) {
  return (deg * Math.PI) / 180;
}

function sysRemapRingRadialUVs(geometry, innerRadius, outerRadius) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (!pos || !uv) return geometry;
  const span = Math.max(0.0001, outerRadius - innerRadius);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r = Math.hypot(x, y);
    const u = Math.min(1, Math.max(0, (r - innerRadius) / span));
    const v = (Math.atan2(y, x) + Math.PI) / (2 * Math.PI);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geometry;
}

function sysCreateAtmosphereGlowMaterial(THREE, colorHex, intensity, power) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uPower: { value: power },
      uSunPos: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: `
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform float uPower;
      uniform vec3 uSunPos;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 normal = normalize(vNormalWorld);
        // BackSide 外球体：轮廓外缘 dot(-normal, viewDir) 平滑归零，彻底消除硬边光环圈
        float rim = clamp(dot(-normal, viewDir), 0.0, 1.0);
        float fresnel = pow(rim, uPower) * smoothstep(0.0, 0.28, rim);
        vec3 sunDir = normalize(uSunPos - vWorldPos);
        float sunSide = smoothstep(-0.25, 0.72, dot(-normal, sunDir));
        float lighting = mix(0.28, 1.05, sunSide);
        float alpha = clamp(fresnel * uIntensity * lighting * 1.45, 0.0, 0.88);
        gl_FragColor = vec4(uColor * (1.0 + fresnel * 0.35), alpha);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

function sysCreateSunRimMaterial(THREE) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uInnerColor: { value: new THREE.Color('#ffd36b') },
      uOuterColor: { value: new THREE.Color('#ff5e0e') },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uInnerColor;
      uniform vec3 uOuterColor;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        // BackSide 日冕外缘平滑羽化至 0，无生硬黄环边缘
        float edge = clamp(dot(-normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float pulse = 0.93 + 0.07 * sin(uTime * 1.8 + vNormal.y * 5.0);
        float glow = pow(edge, 2.9) * smoothstep(0.0, 0.25, edge) * 1.85 * pulse;
        vec3 col = mix(uOuterColor, uInnerColor, smoothstep(0.15, 0.85, edge));
        gl_FragColor = vec4(col * 1.25, clamp(glow, 0.0, 0.92));
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
}

function sysCreateOrbitLine(THREE, body, orbitPointFn) {
  const pts = [];
  for (let i = 0; i < SYS_ORBIT_SEGMENTS; i++) {
    const theta = (i / SYS_ORBIT_SEGMENTS) * Math.PI * 2;
    const p = orbitPointFn(body, theta, { x: 0, y: 0, z: 0 });
    pts.push(new THREE.Vector3(p.x, p.y, p.z));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(pts);
  const baseOpacity = body.parentId === 'earth' ? 0.3 : 0.27;
  const material = new THREE.LineBasicMaterial({
    color: new THREE.Color(body.color),
    transparent: true,
    opacity: baseOpacity,
    depthWrite: false,
  });
  const line = new THREE.LineLoop(geometry, material);
  line.name = `orbit-${body.id}`;
  line.userData = { bodyId: body.id, baseOpacity };
  return line;
}

function sysCreatePlanetMaterial(THREE, body, textures) {
  const id = body.id;
  if (id === 'earth') {
    return new THREE.MeshPhongMaterial({
      map: textures.earth || null,
      bumpMap: textures.earthBump || null,
      bumpScale: 0.08,
      specularMap: textures.earthSpecular || null,
      specular: new THREE.Color('#6cb8f5'),
      shininess: 30,
    });
  }
  if (id === 'mercury') {
    return new THREE.MeshStandardMaterial({
      map: textures.mercury || null,
      bumpMap: textures.mercuryBump || null,
      bumpScale: 0.09,
      roughness: 0.94,
      metalness: 0.05,
    });
  }
  if (id === 'venus') {
    return new THREE.MeshStandardMaterial({
      map: textures.venus || null,
      roughness: 0.72,
      metalness: 0.02,
    });
  }
  if (id === 'moon') {
    return new THREE.MeshStandardMaterial({
      map: textures.moon || null,
      bumpMap: textures.moonBump || null,
      bumpScale: 0.055,
      roughness: 0.96,
      metalness: 0.02,
    });
  }
  if (id === 'mars') {
    return new THREE.MeshStandardMaterial({
      map: textures.mars || null,
      bumpMap: textures.marsBump || null,
      bumpScale: 0.095,
      roughness: 0.88,
      metalness: 0.04,
    });
  }
  if (id === 'jupiter') {
    return new THREE.MeshStandardMaterial({
      map: textures.jupiter || null,
      roughness: 0.68,
      metalness: 0.02,
    });
  }
  if (id === 'saturn') {
    return new THREE.MeshStandardMaterial({
      map: textures.saturn || null,
      roughness: 0.72,
      metalness: 0.02,
    });
  }
  if (id === 'uranus') {
    return new THREE.MeshStandardMaterial({
      map: textures.uranus || null,
      roughness: 0.66,
      metalness: 0.02,
    });
  }
  if (id === 'neptune') {
    return new THREE.MeshStandardMaterial({
      map: textures.neptune || null,
      roughness: 0.62,
      metalness: 0.04,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(body.color),
    roughness: 0.8,
  });
}

function sysFormatSimDate(startYear, simDays) {
  const baseMs = Date.UTC(startYear || 2026, 11, 19);
  const current = new Date(baseMs + simDays * 86400000);
  const y = current.getUTCFullYear();
  const m = String(current.getUTCMonth() + 1).padStart(2, '0');
  const d = String(current.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createSolarSystem(THREE, options) {
  const bodies = options.bodies || [];
  const config = options.config || {};
  const textures = options.textures || {};
  const orbitPointFn = options.orbitPointFn;
  const daysPerSec = config.daysPerSecondAt1x || SYS_DEFAULT_DAYS_PER_SEC;
  const startYear = config.startYear || 2026;

  const rootGroup = new THREE.Group();
  rootGroup.name = 'solar-system-root';

  const orbitsGroup = new THREE.Group();
  orbitsGroup.name = 'planet-orbits-group';
  rootGroup.add(orbitsGroup);

  // 核心光源：中心太阳点光源（decay=0 确保外行星依然受光清晰且保留明暗晨昏线）
  const lightsGroup = new THREE.Group();
  lightsGroup.name = 'solar-lights';

  const sunLight = new THREE.PointLight(0xfff2d8, 3.35, 0, 0);
  sunLight.position.set(0, 0, 0);
  lightsGroup.add(sunLight);

  // 柔和深空环境补光，避免背光面完全死黑
  const ambientLight = new THREE.AmbientLight(0x36507a, 0.42);
  lightsGroup.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0x7aa2e8, 0x1a223b, 0.28);
  lightsGroup.add(hemiLight);

  rootGroup.add(lightsGroup);

  const entries = new Map();
  const pickableMeshes = [];
  const orbitLines = [];
  const disposables = [];
  let sunGroup = null;
  let sunRimMat = null;
  let sunFlareSprite = null;
  let sunCoronaInner = null;
  let sunCoronaOuter = null;
  let orbitsVisible = true;
  let highlightedId = null;
  let simDays = 0;

  const tempOrbitPos = { x: 0, y: 0, z: 0 };

  function trackDisposable(obj) {
    if (obj && typeof obj.dispose === 'function') {
      disposables.push(obj);
    }
    return obj;
  }

  // 第一轮：创建所有天体节点与网格
  for (const body of bodies) {
    const v = body.visual;
    const orbitGroup = new THREE.Group();
    orbitGroup.name = `orbit-node-${body.id}`;

    const tiltGroup = new THREE.Group();
    tiltGroup.name = `tilt-${body.id}`;
    tiltGroup.rotation.z = sysDegToRad(v.axialTiltDeg || 0);
    orbitGroup.add(tiltGroup);

    const segments = body.id === 'moon' || body.id === 'mercury' || body.id === 'mars' ? 48 : 64;
    const sphereGeo = trackDisposable(new THREE.SphereGeometry(v.radius, segments, Math.round(segments * 0.75)));

    let mainMesh;
    let cloudMesh = null;
    let ringMesh = null;
    let atmosphereMesh = null;

    if (body.id === 'sun') {
      sunGroup = orbitGroup;
      const sunMat = trackDisposable(
        new THREE.MeshBasicMaterial({
          map: textures.sun || null,
          color: new THREE.Color('#fff5e0'),
        })
      );
      mainMesh = new THREE.Mesh(sphereGeo, sunMat);
      mainMesh.name = 'body-sun';

      // 炽热色球层边缘光晕
      sunRimMat = trackDisposable(sysCreateSunRimMaterial(THREE));
      const rimGeo = trackDisposable(new THREE.SphereGeometry(v.radius * 1.22, 48, 36));
      const rimMesh = new THREE.Mesh(rimGeo, sunRimMat);
      rimMesh.name = 'sun-chromosphere-rim';
      orbitGroup.add(rimMesh);

      // 外层多层柔和径向日冕光晕 Sprite
      if (textures.sunCorona) {
        const innerMat = trackDisposable(
          new THREE.SpriteMaterial({
            map: textures.sunCorona,
            color: new THREE.Color('#ffd37a'),
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sunCoronaInner = new THREE.Sprite(innerMat);
        sunCoronaInner.scale.set(v.radius * 3.85, v.radius * 3.85, 1);
        sunCoronaInner.name = 'sun-corona-inner';
        orbitGroup.add(sunCoronaInner);

        const outerMat = trackDisposable(
          new THREE.SpriteMaterial({
            map: textures.sunCorona,
            color: new THREE.Color('#ff8424'),
            transparent: true,
            opacity: 0.48,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sunCoronaOuter = new THREE.Sprite(outerMat);
        sunCoronaOuter.scale.set(v.radius * 6.9, v.radius * 6.9, 1);
        sunCoronaOuter.name = 'sun-corona-outer';
        orbitGroup.add(sunCoronaOuter);
      }

      // 轻柔星芒光晕
      if (textures.sunFlare) {
        const flareMat = trackDisposable(
          new THREE.SpriteMaterial({
            map: textures.sunFlare,
            color: new THREE.Color('#ffdf9e'),
            transparent: true,
            opacity: 0.34,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sunFlareSprite = new THREE.Sprite(flareMat);
        sunFlareSprite.scale.set(v.radius * 5.6, v.radius * 5.6, 1);
        sunFlareSprite.name = 'sun-flare-sprite';
        orbitGroup.add(sunFlareSprite);
      }
    } else {
      const planetMat = trackDisposable(sysCreatePlanetMaterial(THREE, body, textures));
      mainMesh = new THREE.Mesh(sphereGeo, planetMat);
      mainMesh.name = `body-${body.id}`;

      // 让木星大红斑朝向初始视野与向阳面更明显的一侧
      if (body.id === 'jupiter') {
        mainMesh.rotation.y = Math.PI * 1.12;
      }

      // 地球半透明旋转云层
      if (v.hasClouds && textures.earthClouds) {
        const cloudGeo = trackDisposable(new THREE.SphereGeometry(v.radius * 1.022, 56, 42));
        const cloudMat = trackDisposable(
          new THREE.MeshLambertMaterial({
            map: textures.earthClouds,
            transparent: true,
            opacity: 0.86,
            depthWrite: false,
          })
        );
        cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
        cloudMesh.name = `${body.id}-clouds`;
        tiltGroup.add(cloudMesh);
      }

      // 大气蓝边/金边 Fresnel 光晕（适度放大外壳以便平滑羽化至零）
      if (v.atmosphereGlow) {
        const glowScale = body.id === 'earth' ? 1.19 : 1.14;
        const glowGeo = trackDisposable(new THREE.SphereGeometry(v.radius * glowScale, 48, 36));
        const glowMat = trackDisposable(
          sysCreateAtmosphereGlowMaterial(
            THREE,
            v.atmosphereGlow.color,
            v.atmosphereGlow.intensity,
            v.atmosphereGlow.power
          )
        );
        atmosphereMesh = new THREE.Mesh(glowGeo, glowMat);
        atmosphereMesh.name = `${body.id}-atmosphere`;
        tiltGroup.add(atmosphereMesh);
      }

      // 行星光环（土星、天王星、海王星）— 显式径向 UV 映射 + 双面渲染
      if (v.ring) {
        const ringGeo = trackDisposable(
          new THREE.RingGeometry(v.ring.innerRadius, v.ring.outerRadius, 160, 4)
        );
        sysRemapRingRadialUVs(ringGeo, v.ring.innerRadius, v.ring.outerRadius);
        ringGeo.rotateX(-Math.PI / 2);

        const ringTexKey = `${body.id}Ring`;
        const ringTex = textures[ringTexKey] || null;
        const ringMat = trackDisposable(
          new THREE.MeshStandardMaterial({
            map: ringTex,
            emissive: new THREE.Color('#ffffff'),
            emissiveMap: ringTex,
            emissiveIntensity: body.id === 'saturn' ? 0.52 : 0.35,
            transparent: true,
            opacity: v.ring.opacity,
            side: THREE.DoubleSide,
            roughness: 0.86,
            metalness: 0.02,
            depthWrite: false,
          })
        );
        ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.name = `${body.id}-ring`;
        ringMesh.userData = {
          bodyId: body.id,
          isRing: true,
          innerRadius: v.ring.innerRadius,
          outerRadius: v.ring.outerRadius,
          radialUVRemapped: true,
        };
        tiltGroup.add(ringMesh);
      }
    }

    mainMesh.userData = { bodyId: body.id };
    tiltGroup.add(mainMesh);

    // 透明拾取球（放大点击热区，确保水星与月球也能轻松点击）
    const hitRadius = v.radius * (v.hitRadiusMultiplier || 1.3);
    const hitGeo = trackDisposable(new THREE.SphereGeometry(hitRadius, 16, 12));
    const hitMat = trackDisposable(
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false,
      })
    );
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.name = `hit-${body.id}`;
    hitMesh.userData = { bodyId: body.id, isHitTarget: true };
    orbitGroup.add(hitMesh);
    pickableMeshes.push(hitMesh);

    // 计算初始轨道坐标
    const initialAngle = v.initialAngle || 0;
    if (v.orbitRadius > 0 && typeof orbitPointFn === 'function') {
      orbitPointFn(body, initialAngle, tempOrbitPos);
      orbitGroup.position.set(tempOrbitPos.x, tempOrbitPos.y, tempOrbitPos.z);
    }

    entries.set(body.id, {
      body,
      angle: initialAngle,
      orbitGroup,
      tiltGroup,
      mesh: mainMesh,
      cloudMesh,
      ringMesh,
      atmosphereMesh,
      hitMesh,
      orbitLine: null,
    });
  }

  // 第二轮：建立父子层级并生成公转轨道线（保证月球绕地球运行）
  for (const entry of entries.values()) {
    const { body, orbitGroup } = entry;
    if (body.parentId === 'earth') {
      const earthEntry = entries.get('earth');
      if (earthEntry) {
        earthEntry.orbitGroup.add(orbitGroup);
        if (body.visual.orbitRadius > 0 && typeof orbitPointFn === 'function') {
          const lunarOrbit = sysCreateOrbitLine(THREE, body, orbitPointFn);
          trackDisposable(lunarOrbit.geometry);
          trackDisposable(lunarOrbit.material);
          earthEntry.orbitGroup.add(lunarOrbit);
          entry.orbitLine = lunarOrbit;
          orbitLines.push(lunarOrbit);
        }
        continue;
      }
    }

    rootGroup.add(orbitGroup);
    if (body.visual.orbitRadius > 0 && typeof orbitPointFn === 'function') {
      const orbitLine = sysCreateOrbitLine(THREE, body, orbitPointFn);
      trackDisposable(orbitLine.geometry);
      trackDisposable(orbitLine.material);
      orbitsGroup.add(orbitLine);
      entry.orbitLine = orbitLine;
      orbitLines.push(orbitLine);
    }
  }

  function updateOrbitHighlights() {
    for (const line of orbitLines) {
      const { bodyId, baseOpacity } = line.userData;
      if (bodyId === highlightedId) {
        line.material.opacity = 0.85;
      } else {
        line.material.opacity = baseOpacity;
      }
    }
  }

  function setOrbitsVisible(visible) {
    orbitsVisible = Boolean(visible);
    orbitsGroup.visible = orbitsVisible;
    const moonEntry = entries.get('moon');
    if (moonEntry && moonEntry.orbitLine) {
      moonEntry.orbitLine.visible = orbitsVisible;
    }
  }

  function setHighlightedBody(id) {
    highlightedId = id || null;
    updateOrbitHighlights();
  }

  function update(dt, timeSpeed, isPaused, elapsedTime = 0) {
    const clampedDt = Math.min(Math.max(dt || 0, 0), 0.1);

    // 太阳色球层与光晕极轻微呼吸
    if (sunRimMat && sunRimMat.uniforms && sunRimMat.uniforms.uTime) {
      sunRimMat.uniforms.uTime.value = elapsedTime;
    }
    if (sunCoronaInner && sunCoronaOuter) {
      const breathe = 1 + 0.025 * Math.sin(elapsedTime * 1.4);
      const sunR = entries.get('sun')?.body.visual.radius || 8.6;
      sunCoronaInner.scale.set(sunR * 3.85 * breathe, sunR * 3.85 * breathe, 1);
      sunCoronaOuter.scale.set(sunR * 6.9 * (2 - breathe), sunR * 6.9 * (2 - breathe), 1);
    }
    if (sunFlareSprite && sunFlareSprite.material) {
      sunFlareSprite.material.rotation = elapsedTime * 0.03;
    }

    if (!isPaused && timeSpeed !== 0) {
      const step = clampedDt * timeSpeed;
      simDays += step * daysPerSec;

      for (const entry of entries.values()) {
        const { body, orbitGroup, mesh, cloudMesh } = entry;
        const v = body.visual;

        if (v.orbitRadius > 0 && typeof orbitPointFn === 'function') {
          entry.angle += (v.orbitSpeed || 0) * step;
          orbitPointFn(body, entry.angle, tempOrbitPos);
          orbitGroup.position.set(tempOrbitPos.x, tempOrbitPos.y, tempOrbitPos.z);
        }

        mesh.rotation.y += (v.rotationSpeed || 0) * step;

        if (cloudMesh) {
          cloudMesh.rotation.y += (v.rotationSpeed || 0) * 1.24 * step;
        }
      }
    }

    // 更新矩阵世界坐标供后续相机追踪与标签投影读取
    rootGroup.updateMatrixWorld(true);

    return {
      simDays,
      simDate: sysFormatSimDate(startYear, simDays),
    };
  }

  function getBodyWorldPosition(id, outVec) {
    const entry = entries.get(id);
    if (!entry) return null;
    const target = outVec || new THREE.Vector3();
    entry.orbitGroup.getWorldPosition(target);
    return target;
  }

  function getLabelWorldPosition(id, outVec) {
    const entry = entries.get(id);
    if (!entry) return null;
    const target = outVec || new THREE.Vector3();
    entry.orbitGroup.getWorldPosition(target);
    target.y += entry.body.visual.labelOffsetY || entry.body.visual.radius * 1.6;
    return target;
  }

  function getBodyRadius(id) {
    const entry = entries.get(id);
    return entry ? entry.body.visual.radius : 1;
  }

  function getBodyAngle(id) {
    const entry = entries.get(id);
    return entry ? entry.angle : 0;
  }

  function dispose() {
    for (const item of disposables) {
      try {
        item.dispose();
      } catch (_err) {
        // Ignore already-disposed resources
      }
    }
    disposables.length = 0;
  }

  // 初始化时刷新一次世界矩阵
  rootGroup.updateMatrixWorld(true);

  return {
    rootGroup,
    orbitsGroup,
    sunGroup,
    entries,
    pickableMeshes,
    orbitLines,
    update,
    getBodyWorldPosition,
    getLabelWorldPosition,
    getBodyRadius,
    getBodyAngle,
    getSimDays: () => simDays,
    getFormattedDate: () => sysFormatSimDate(startYear, simDays),
    setOrbitsVisible,
    isOrbitsVisible: () => orbitsVisible,
    setHighlightedBody,
    dispose,
  };
}
