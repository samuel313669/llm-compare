import * as THREE from 'three';

/**
 * Attaches gentle world-space drifting cloud shadow modulation to standard PBR materials
 * so cloud shadows sweep organically across the city and islands (Section 14.1 & 14.3).
 */
export function attachCloudShadow(material, sharedUniforms) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uCloudTime = sharedUniforms.uTime;
    shader.uniforms.uCloudSweep = sharedUniforms.uCloudSweep;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vCSWorldPos;'
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 csWp = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          csWp = instanceMatrix * csWp;
        #endif
        csWp = modelMatrix * csWp;
        vCSWorldPos = csWp.xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vCSWorldPos;
        uniform float uCloudTime;
        uniform float uCloudSweep;
        float csNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453);
          float b = fract(sin(dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7))) * 43758.5453);
          float c = fract(sin(dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
          float d = fract(sin(dot(i + vec2(1.0, 1.0), vec2(127.1, 311.7))) * 43758.5453);
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }`
      )
      .replace(
        '#include <opaque_fragment>',
        `vec2 cUv = vCSWorldPos.xz * 0.0055 + vec2(uCloudTime * 0.022, -uCloudTime * 0.014);
        float cN = csNoise(cUv) * 0.65 + csNoise(cUv * 2.1 + 3.7) * 0.35;
        float cloudShade = mix(0.76, 1.05, smoothstep(0.32, 0.68, cN));
        // Dramatic sunlight sweep band during atmospheric window
        float sweepCoord = (vCSWorldPos.z * 0.72 - vCSWorldPos.x * 0.35) * 0.006 - uCloudSweep;
        float sweepBand = 1.0 - 0.24 * exp(-sweepCoord * sweepCoord * 8.5);
        outgoingLight *= (cloudShade * sweepBand);
        #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => 'cloud-shadow-v1';
  return material;
}

export function createMaterials(textures, sharedUniforms) {
  const whiteStone = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0xf4ecdc,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.25,
      roughness: 0.78,
      metalness: 0.04,
    }),
    sharedUniforms
  );

  const creamStone = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0xe6d7be,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.28,
      roughness: 0.82,
      metalness: 0.03,
    }),
    sharedUniforms
  );

  const weatheredStone = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0xc8bca8,
      map: textures.stone,
      bumpMap: textures.stoneBump,
      bumpScale: 0.38,
      roughness: 0.88,
      metalness: 0.03,
    }),
    sharedUniforms
  );

  const copperRoof = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0x529b8c,
      map: textures.copper,
      roughness: 0.46,
      metalness: 0.36,
    }),
    sharedUniforms
  );

  const terracottaRoof = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0xc4674a,
      map: textures.terracotta,
      roughness: 0.72,
      metalness: 0.06,
    }),
    sharedUniforms
  );

  const goldTrim = new THREE.MeshStandardMaterial({
    color: 0xf0c259,
    emissive: 0x452d07,
    emissiveIntensity: 0.28,
    roughness: 0.24,
    metalness: 0.88,
  });

  const bronzeBell = new THREE.MeshStandardMaterial({
    color: 0x9c783c,
    roughness: 0.35,
    metalness: 0.82,
  });

  const darkIron = new THREE.MeshStandardMaterial({
    color: 0x3b3f46,
    roughness: 0.54,
    metalness: 0.76,
  });

  const cliffRock = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rock,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.04,
    }),
    sharedUniforms
  );

  const oldWood = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0x9b7c5e,
      map: textures.wood,
      roughness: 0.85,
      metalness: 0.04,
    }),
    sharedUniforms
  );

  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xb5986e,
    roughness: 0.92,
    metalness: 0.02,
  });

  const plazaPaving = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.plaza,
      roughness: 0.68,
      metalness: 0.08,
    }),
    sharedUniforms
  );

  const roseWindow = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.roseWindow,
    emissiveMap: textures.roseWindow,
    emissive: 0xffd796,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.1,
  });

  const sanctuaryGlow = new THREE.MeshBasicMaterial({
    color: 0xffcf7c,
  });

  const warmWindow = new THREE.MeshStandardMaterial({
    color: 0xffe0a3,
    emissive: 0xffb347,
    emissiveIntensity: 0.75,
    roughness: 0.3,
  });

  const darkOpening = new THREE.MeshStandardMaterial({
    color: 0x262129,
    roughness: 0.95,
  });

  const clockFace = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.clockDial,
    emissive: 0x3b2f18,
    emissiveIntensity: 0.25,
    roughness: 0.5,
  });

  const lighthouseWall = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.lighthouseBand,
      roughness: 0.76,
      metalness: 0.04,
    }),
    sharedUniforms
  );

  const lighthouseGlass = new THREE.MeshStandardMaterial({
    color: 0xfff3c4,
    emissive: 0xffd36b,
    emissiveIntensity: 2.2,
    roughness: 0.15,
    transparent: true,
    opacity: 0.88,
  });

  const airshipEnvelope = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0xf4ead8,
      map: textures.airshipSkin,
      roughness: 0.74,
      metalness: 0.05,
    }),
    sharedUniforms
  );

  const crystalBlue = new THREE.MeshPhysicalMaterial({
    color: 0x7fd8ff,
    emissive: 0x36a9f5,
    emissiveIntensity: 1.35,
    roughness: 0.14,
    metalness: 0.08,
    transmission: 0.42,
    transparent: true,
    opacity: 0.88,
    ior: 1.52,
  });

  const crystalOrbOuter = new THREE.MeshPhysicalMaterial({
    color: 0xd8f4ff,
    emissive: 0x62c3ff,
    emissiveIntensity: 0.65,
    roughness: 0.06,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    transparent: true,
    opacity: 0.62,
  });

  const crystalOrbCore = new THREE.MeshBasicMaterial({
    color: 0xfff3cf,
  });

  const cypressGreen = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0x2f5a3c,
      roughness: 0.86,
    }),
    sharedUniforms
  );

  const oliveGreen = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0x688556,
      roughness: 0.84,
    }),
    sharedUniforms
  );

  const grassLawn = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0x628c4c,
      roughness: 0.9,
    }),
    sharedUniforms
  );

  const vineLeaf = attachCloudShadow(
    new THREE.MeshStandardMaterial({
      color: 0x4b7d42,
      roughness: 0.84,
      side: THREE.DoubleSide,
    }),
    sharedUniforms
  );

  const flowerCluster = new THREE.MeshStandardMaterial({
    color: 0xe67f94,
    emissive: 0x331118,
    emissiveIntensity: 0.2,
    roughness: 0.78,
  });

  // Market canopy fabrics
  const canopies = [
    new THREE.MeshStandardMaterial({ color: 0xc94a38, roughness: 0.8, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x356ba3, roughness: 0.8, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0xdfa035, roughness: 0.8, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x3e886b, roughness: 0.8, side: THREE.DoubleSide }),
  ];

  const waterSurface = new THREE.MeshStandardMaterial({
    color: 0x56c5de,
    map: textures.waterFlow,
    emissive: 0x16536b,
    emissiveIntensity: 0.35,
    roughness: 0.18,
    metalness: 0.12,
    transparent: true,
    opacity: 0.88,
  });

  return {
    whiteStone,
    creamStone,
    weatheredStone,
    copperRoof,
    terracottaRoof,
    goldTrim,
    bronzeBell,
    darkIron,
    cliffRock,
    oldWood,
    ropeMat,
    plazaPaving,
    roseWindow,
    sanctuaryGlow,
    warmWindow,
    darkOpening,
    clockFace,
    lighthouseWall,
    lighthouseGlass,
    airshipEnvelope,
    crystalBlue,
    crystalOrbOuter,
    crystalOrbCore,
    cypressGreen,
    oliveGreen,
    grassLawn,
    vineLeaf,
    flowerCluster,
    canopies,
    waterSurface,
  };
}
