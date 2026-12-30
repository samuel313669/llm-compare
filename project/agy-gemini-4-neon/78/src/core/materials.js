import * as THREE from 'three';

/**
 * Shared dynamic shader uniforms updated every frame by sceneAnimator.
 */
export function createSharedUniforms() {
  return {
    uTime: { value: 0 },
    uCloudShadowOffset: { value: new THREE.Vector2(0, 0) },
    uSweepProgress: { value: -2.0 },
    uSweepStrength: { value: 0.0 },
    uWindStrength: { value: 0.28 },
    uWindGustPos: { value: -400.0 },
    uWindGustAmp: { value: 0.0 },
    uCrystalPulse: { value: 1.0 },
  };
}

/**
 * Injects world-space drifting cloud shadows (and synchronized cloud-shadow sweep)
 * into MeshPhongMaterial cleanly for both regular Meshes and InstancedMeshes.
 */
export function applyCloudShadowShader(material, sharedUniforms, strength = 1.0) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCloudShadowOffset = sharedUniforms.uCloudShadowOffset;
    shader.uniforms.uSweepProgress = sharedUniforms.uSweepProgress;
    shader.uniforms.uSweepStrength = sharedUniforms.uSweepStrength;
    shader.uniforms.uCloudStrength = { value: strength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCloudWorldPos;`
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 cwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          cwp = instanceMatrix * cwp;
        #endif
        vCloudWorldPos = (modelMatrix * cwp).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec2 uCloudShadowOffset;
        uniform float uSweepProgress;
        uniform float uSweepStrength;
        uniform float uCloudStrength;
        varying vec3 vCloudWorldPos;

        float cloudHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float cloudNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(cloudHash(i + vec2(0.0, 0.0)), cloudHash(i + vec2(1.0, 0.0)), u.x),
            mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec2 sp = vCloudWorldPos.xz * 0.0085 + uCloudShadowOffset;
          float n = cloudNoise(sp) * 0.65 + cloudNoise(sp * 2.13 + 3.7) * 0.35;
          float ambientShadow = smoothstep(0.46, 0.74, n) * 0.24 * uCloudStrength;

          // Dramatic directional cloud shadow wave sweeping city wall -> lower city -> cathedral
          float axisCoord = dot(vCloudWorldPos.xz, vec2(0.32, -0.94)) / 78.0 + 0.5;
          float bandDist = abs(axisCoord - uSweepProgress);
          float sweepShadow = (1.0 - smoothstep(0.08, 0.38, bandDist)) * 0.44 * uSweepStrength * uCloudStrength;

          float totalShade = clamp(ambientShadow + sweepShadow, 0.0, 0.50);
          vec3 coolTint = vec3(0.54, 0.62, 0.86);
          outgoingLight *= mix(vec3(1.0), coolTint, totalShade);

          // Warm golden sunlit glow trailing right behind the passing cloud shadow
          float sunPop = (1.0 - smoothstep(0.05, 0.26, abs(axisCoord - (uSweepProgress - 0.30)))) * 0.18 * uSweepStrength;
          outgoingLight *= (1.0 + vec3(1.10, 0.96, 0.74) * sunPop);
        }
        #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => 'cloud-shadow-phong';
  return material;
}

/**
 * Custom animated fluttering cloth shader for flags, banners, awnings, and laundry.
 */
export function createFlagMaterial(colorHex, sharedUniforms) {
  const mat = new THREE.MeshPhongMaterial({
    color: colorHex,
    specular: 0x332c22,
    shininess: 14,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uWindStrength = sharedUniforms.uWindStrength;
    shader.uniforms.uWindGustPos = sharedUniforms.uWindGustPos;
    shader.uniforms.uWindGustAmp = sharedUniforms.uWindGustAmp;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;
        uniform float uWindGustPos;
        uniform float uWindGustAmp;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 flagOrigin = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float gustAxis = dot(flagOrigin.xz, vec2(0.75, -0.66));
        float gustBand = exp(-pow((gustAxis - uWindGustPos) * 0.022, 2.0)) * uWindGustAmp;
        float wind = uWindStrength + gustBand * 1.45;
        float pin = clamp(uv.x, 0.0, 1.0);
        float phase = flagOrigin.x * 0.17 + flagOrigin.z * 0.13;
        float wave = sin(uTime * (4.2 + wind * 3.0) - pin * 6.5 + phase) * 0.26 * pin * (0.65 + wind);
        float lift = gustBand * 0.35 * pin;
        transformed.z += wave;
        transformed.y += lift * 0.5 + cos(uTime * 3.1 - pin * 4.0 + phase) * 0.06 * pin;`
      );
  };
  mat.customProgramCacheKey = () => 'flag-wind-phong';
  return mat;
}

/**
 * Animated clear rushing water shader for aqueduct channel, cascades, canal, and pools.
 */
export function createWaterShaderMaterial(sharedUniforms, { flowSpeed = 1.15, opacity = 0.88, foamBias = 0.0 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uFlowSpeed: { value: flowSpeed },
      uOpacity: { value: opacity },
      uFoamBias: { value: foamBias },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      uniform float uTime;
      uniform float uFlowSpeed;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.y += sin(uv.y * 18.0 - uTime * uFlowSpeed * 4.0 + uv.x * 6.0) * 0.04;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      uniform float uTime;
      uniform float uFlowSpeed;
      uniform float uOpacity;
      uniform float uFoamBias;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec2 uv1 = vec2(vUv.x * 3.0, vUv.y * 7.0 - uTime * uFlowSpeed * 1.45);
        vec2 uv2 = vec2(vUv.x * 5.0 + 1.3, vUv.y * 11.0 - uTime * uFlowSpeed * 2.15);
        float ripple = vnoise(uv1) * 0.6 + vnoise(uv2) * 0.4;

        vec3 deepCol = vec3(0.14, 0.56, 0.68);
        vec3 shallowCol = vec3(0.45, 0.84, 0.90);
        vec3 foamCol = vec3(0.96, 0.98, 1.0);

        vec3 col = mix(deepCol, shallowCol, smoothstep(0.28, 0.78, ripple));
        float edgeFoam = smoothstep(0.36, 0.5, abs(vUv.x - 0.5)) * 0.55;
        float crestFoam = smoothstep(0.68 - uFoamBias, 0.88 - uFoamBias, ripple);
        float foam = clamp(crestFoam + edgeFoam * 0.6 + uFoamBias * 0.35, 0.0, 1.0);
        col = mix(col, foamCol, foam * 0.78);

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 sunDir = normalize(vec3(-0.74, 0.50, 0.45));
        vec3 halfV = normalize(viewDir + sunDir);
        float spec = pow(max(dot(normalize(vWorldNormal), halfV), 0.0), 42.0);
        col += vec3(1.0, 0.92, 0.72) * spec * (0.55 + ripple * 0.55);

        gl_FragColor = vec4(col, clamp(uOpacity + foam * 0.14, 0.0, 0.96));
      }
    `,
  });
}

/**
 * Foaming waterfall curtain shader for cliff plunges into cloud sea.
 */
export function createWaterfallShaderMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: sharedUniforms.uTime,
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float sway = sin(uv.y * 8.0 - uTime * 3.8 + position.x * 0.3) * 0.22 * (1.0 - uv.y);
        pos.z += sway;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      uniform float uTime;

      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        float streak1 = vnoise(vec2(vUv.x * 11.0, vUv.y * 5.0 + uTime * 2.4));
        float streak2 = vnoise(vec2(vUv.x * 22.0 + 4.1, vUv.y * 9.0 + uTime * 3.7));
        float foam = smoothstep(0.32, 0.78, streak1 * 0.55 + streak2 * 0.45);

        vec3 waterBlue = vec3(0.42, 0.80, 0.90);
        vec3 whiteFoam = vec3(0.98, 0.97, 0.94);
        vec3 col = mix(waterBlue, whiteFoam, 0.48 + foam * 0.52);

        float sideFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
        float bottomMist = smoothstep(0.0, 0.24, vUv.y);
        float topEdge = smoothstep(1.0, 0.94, vUv.y);
        float alpha = sideFade * bottomMist * (0.60 + foam * 0.36) * (0.75 + 0.25 * topEdge);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Translucent glowing crystal cluster material (pale cyan-blue inner luminescence).
 */
export function createCrystalMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: sharedUniforms.uTime,
      uCrystalPulse: sharedUniforms.uCrystalPulse,
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uCrystalPulse;
      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(normalize(vNormalW), viewDir), 0.0), 2.1);
        float pulse = 0.86 + 0.14 * sin(uTime * 1.15 + vWorldPos.x * 0.08 + vWorldPos.z * 0.08);
        vec3 core = vec3(0.48, 0.88, 1.0) * (1.12 * pulse * uCrystalPulse);
        vec3 rim = vec3(0.86, 0.98, 1.0) * 1.65;
        vec3 col = mix(core, rim, fresnel * 0.82);
        gl_FragColor = vec4(col, 0.92);
      }
    `,
  });
}

/**
 * Refractive luminous Crystal Orb shader for the Cathedral Spire apex.
 */
export function createCrystalOrbMaterial(sharedUniforms) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: sharedUniforms.uTime,
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalW;
      varying vec3 vWorldPos;
      uniform float uTime;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndv, 2.3);

        float breath = 0.92 + 0.14 * sin(uTime * 1.35);
        float bands = sin(N.y * 10.0 + uTime * 0.9) * 0.5 + 0.5;
        vec3 innerGlow = mix(vec3(0.84, 0.96, 1.0), vec3(1.0, 0.93, 0.72), 0.45 + 0.25 * bands) * 1.48 * breath;
        vec3 rimGlow = vec3(0.96, 0.99, 1.0) * 1.92;
        vec3 col = mix(innerGlow, rimGlow, fresnel);

        vec3 sunDir = normalize(vec3(-0.74, 0.50, 0.45));
        float spec = pow(max(dot(reflect(-sunDir, N), V), 0.0), 48.0);
        col += vec3(1.0, 0.95, 0.82) * spec * 1.35;

        gl_FragColor = vec4(col, 0.88 + fresnel * 0.12);
      }
    `,
  });
}

export function createMaterialLibrary(textures, sharedUniforms) {
  const phong = (opts, cloudStrength = 1.0) => {
    const mat = new THREE.MeshPhongMaterial({
      specular: 0x3b352c,
      shininess: 18,
      ...opts,
    });
    if (cloudStrength > 0) applyCloudShadowShader(mat, sharedUniforms, cloudStrength);
    return mat;
  };

  return {
    whiteStone: phong({
      color: 0xf7f1e5,
      map: textures.stoneMap,
      specular: 0x544b3e,
      shininess: 16,
    }),
    creamStone: phong({
      color: 0xe9dbc4,
      map: textures.stoneMap,
      specular: 0x4d4336,
      shininess: 14,
    }),
    warmPlaster: phong({
      color: 0xf2e4cc,
      specular: 0x3d352a,
      shininess: 10,
    }),
    softTerracottaPlaster: phong({
      color: 0xe6ccb1,
      specular: 0x3d3228,
      shininess: 10,
    }),
    darkStone: phong({
      color: 0x9c9286,
      map: textures.stoneMap,
      specular: 0x33302c,
      shininess: 10,
    }),
    weatheredStatue: phong({
      color: 0xd3cab9,
      map: textures.stoneMap,
      specular: 0x443e35,
      shininess: 14,
    }),
    cobble: phong({
      color: 0xe0d7c7,
      map: textures.cobbleMap,
      specular: 0x3a342c,
      shininess: 12,
    }),
    plazaMosaic: phong({
      color: 0xffffff,
      map: textures.plazaMosaic,
      specular: 0x6b5f48,
      shininess: 30,
    }),
    copperRoof: phong({
      color: 0x6cc2b4,
      map: textures.copperMap,
      specular: 0xd8bd82,
      shininess: 54,
    }),
    terracottaRoof: phong({
      color: 0xd97957,
      map: textures.terracottaMap,
      specular: 0x523426,
      shininess: 16,
    }),
    gold: phong({
      color: 0xf5c856,
      specular: 0xfff3c2,
      shininess: 110,
      emissive: 0x543506,
      emissiveIntensity: 0.42,
    }, 0.55),
    bronze: phong({
      color: 0xa87c3e,
      specular: 0xebd19b,
      shininess: 68,
      emissive: 0x241604,
      emissiveIntensity: 0.25,
    }, 0.7),
    darkIron: phong({
      color: 0x3f434a,
      specular: 0x7b8290,
      shininess: 48,
    }, 0.7),
    rock: phong({
      color: 0xffffff,
      map: textures.rockMap,
      specular: 0x2b2724,
      shininess: 8,
      vertexColors: true,
    }),
    rockPlain: phong({
      color: 0x827569,
      map: textures.rockMap,
      specular: 0x2b2724,
      shininess: 8,
    }),
    wood: phong({
      color: 0xa17c59,
      map: textures.woodMap,
      specular: 0x35291e,
      shininess: 10,
    }),
    darkWood: phong({
      color: 0x674c36,
      map: textures.woodMap,
      specular: 0x2a1f16,
      shininess: 10,
    }),
    rope: phong({
      color: 0xc6a978,
      specular: 0x2e261c,
      shininess: 6,
    }),
    grass: phong({
      color: 0x6c9a52,
      specular: 0x26381c,
      shininess: 8,
    }),
    moss: phong({
      color: 0x598246,
      specular: 0x24341c,
      shininess: 8,
    }),
    cypressLeaf: phong({
      color: 0x31643f,
      specular: 0x223d28,
      shininess: 10,
    }),
    oliveLeaf: phong({
      color: 0x72965c,
      specular: 0x34462a,
      shininess: 10,
    }),
    vineLeaf: phong({
      color: 0x4b8045,
      specular: 0x283e22,
      shininess: 10,
      side: THREE.DoubleSide,
    }),
    flowerCoral: phong({ color: 0xea7165, shininess: 14 }),
    flowerGold: phong({ color: 0xf6c94c, shininess: 14 }),
    flowerLavender: phong({ color: 0x9f82d8, shininess: 14 }),
    windowWarm: new THREE.MeshBasicMaterial({
      color: 0xffdf96,
    }),
    sanctuaryGlow: new THREE.MeshBasicMaterial({
      color: 0xffe6a8,
    }),
    lampGlow: new THREE.MeshBasicMaterial({
      color: 0xffeba8,
    }),
    roseWindow: new THREE.MeshBasicMaterial({
      map: textures.roseWindow,
      color: 0xffefd6,
    }),
    clockFace: phong({
      map: textures.clockFace,
      specular: 0x7a6845,
      shininess: 28,
    }, 0.5),
    lighthouseStripe: phong({
      map: textures.lighthouseStripe,
      specular: 0x463c32,
      shininess: 16,
    }),
    airshipCanvas: phong({
      map: textures.airshipCanvas,
      specular: 0x453b2e,
      shininess: 14,
    }),
    glassClear: new THREE.MeshPhongMaterial({
      color: 0xdff5ff,
      specular: 0xffffff,
      shininess: 120,
      transparent: true,
      opacity: 0.42,
      emissive: 0xffe49c,
      emissiveIntensity: 0.35,
    }),
    crystal: createCrystalMaterial(sharedUniforms),
    crystalOrb: createCrystalOrbMaterial(sharedUniforms),
    waterFast: createWaterShaderMaterial(sharedUniforms, { flowSpeed: 1.35, opacity: 0.88, foamBias: 0.08 }),
    waterCalm: createWaterShaderMaterial(sharedUniforms, { flowSpeed: 0.45, opacity: 0.84, foamBias: -0.08 }),
    waterfall: createWaterfallShaderMaterial(sharedUniforms),
    flagTeal: createFlagMaterial(0x286f6a, sharedUniforms),
    flagCrimson: createFlagMaterial(0xb43c38, sharedUniforms),
    flagGold: createFlagMaterial(0xdca73e, sharedUniforms),
    flagCream: createFlagMaterial(0xefe6d4, sharedUniforms),
    flagBlue: createFlagMaterial(0x3a649a, sharedUniforms),
  };
}
