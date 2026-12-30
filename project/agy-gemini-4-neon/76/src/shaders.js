/**
 * 自定义 GLSL 着色器系统：
 * 1. Blackwell 薄膜干涉硅晶材质（支持夜城版图点亮、饥渴/满载对比、剖面切刀、蓝图/热场显影、光标光学照亮）
 * 2. 统一流光与冷热液冷管路着色器（数据潮汐、NVLink 拓扑、电力金脉、冰蓝→炽琥珀液冷热循环）
 * 3. 全屏后处理与第四章实时精度降阶 / 微缩放（MXFP4）版画着色器
 */
import * as THREE from 'three';

export function createSiliconDieMaterial(floorplanMap, isRightDie = false) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: floorplanMap },
      uTime: { value: 0 },
      uIsRight: { value: isRightDie ? 1.0 : 0.0 },
      uNightCity: { value: 0.0 },
      uSaturation: { value: 0.85 },
      uSeamPulse: { value: 0.55 },
      uSwarmEnergy: { value: 0.0 },
      uViewMode: { value: 0.0 }, // 0=实体雕塑, 1=蓝图线稿, 2=热场显影
      uClipActive: { value: 0.0 },
      uClipX: { value: 12.0 },
      uCursorWorld: { value: new THREE.Vector3(0, 0, 0) },
      uCursorActive: { value: 0.0 },
      uLightDir: { value: new THREE.Vector3(0.55, 0.82, 0.45).normalize() },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uTime;
      uniform float uIsRight;
      uniform float uNightCity;
      uniform float uSaturation;
      uniform float uSeamPulse;
      uniform float uSwarmEnergy;
      uniform float uViewMode;
      uniform float uClipActive;
      uniform float uClipX;
      uniform vec3 uCursorWorld;
      uniform float uCursorActive;
      uniform vec3 uLightDir;
      uniform float uOpacity;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      // 薄膜干涉色调函数（黑曜石硅面在掠射角下的翡翠-孔雀蓝-古铜干涉色）
      vec3 thinFilmIridescence(float ndotv, float microPhase) {
        float phase = (1.0 - clamp(ndotv, 0.0, 1.0)) * 4.2 + microPhase * 1.1;
        vec3 c1 = vec3(0.06, 0.16, 0.18);
        vec3 c2 = vec3(0.32, 0.72, 0.34);
        vec3 c3 = vec3(0.76, 0.56, 0.30);
        float w1 = 0.5 + 0.5 * sin(phase);
        float w2 = 0.5 + 0.5 * cos(phase * 1.35 + 1.1);
        return mix(c1, mix(c2, c3, w2 * 0.55), w1 * 0.65);
      }

      void main() {
        // 实时三维建筑剖切平面
        if (uClipActive > 0.5 && vWorldPos.x > uClipX) {
          discard;
        }

        // 右晶粒镜像 UV，使两枚晶粒的 NV-HBI 接缝面对面紧贴
        vec2 uv = vec2(uIsRight > 0.5 ? (1.0 - vUv.x) : vUv.x, vUv.y);
        vec3 fp = texture2D(uMap, uv).rgb;

        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uLightDir);
        vec3 H = normalize(L + V);

        float ndotl = max(dot(N, L), 0.0);
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.2);
        float spec = pow(max(dot(N, H), 0.0), 42.0 + fp.r * 64.0);

        // 基底暗硅 + 精细光刻浮雕对比 + 薄膜干涉
        vec3 baseSilicon = vec3(0.035, 0.048, 0.058) + vec3(0.05, 0.075, 0.07) * fp.r;
        vec3 irid = thinFilmIridescence(ndotv, fp.r * 2.2 + uv.x * 0.8 + uv.y * 0.6);
        vec3 color = baseSilicon * (0.45 + 0.85 * ndotl) + irid * (0.22 + 0.68 * fresnel);
        color += vec3(0.82, 0.92, 0.86) * spec * (0.26 + 0.45 * fp.r);

        // 光标光学探照：划过晶粒时唤起衍射反光与局域微光
        float cursorDist = length(vWorldPos.xz - uCursorWorld.xz);
        float cursorSpot = uCursorActive * exp(-cursorDist * cursorDist * 0.28);
        color += vec3(0.58, 0.92, 0.56) * cursorSpot * (0.22 + 0.45 * fp.g);

        // 数据从外缘 HBM (uv.x=0) 流向内侧计算区与接缝 (uv.x=1) 的脉冲波
        float waveCoord = uv.x * 10.0 - uTime * 2.8;
        float supplyWave = 0.5 + 0.5 * sin(waveCoord + sin(uv.y * 14.0) * 0.6);
        float coreClusterNoise = 0.5 + 0.5 * sin(floor(uv.x * 24.0) * 3.1 + floor(uv.y * 24.0) * 4.7 + uTime * 1.4);

        // 饥渴（空等暗态）vs 满载（成片亮起）对比
        // 当 uSaturation 低时，只有最靠外缘的少量单元断续闪烁，大面积核心沉入暗影
        float starvedMask = smoothstep(0.32, 0.04, uv.x) * smoothstep(0.58, 0.95, supplyWave) * 0.35;
        float fullLoadMask = (0.38 + 0.62 * supplyWave) * (0.55 + 0.45 * coreClusterNoise);
        float activeCore = mix(starvedMask, fullLoadMask, clamp(uSaturation, 0.0, 1.0));

        // 夜间城市版图发光（第 1 章末至第 3 章）
        float cityGlow = clamp(uNightCity + uSwarmEnergy * 0.75 + cursorSpot * 0.45, 0.0, 1.35);
        vec3 emeraldCore = vec3(0.42, 0.96, 0.34);
        vec3 warmGoldBus = vec3(0.92, 0.68, 0.34);
        vec3 ivoryWindow = vec3(0.94, 0.97, 0.88);

        // SM 核心灯火（G 通道）
        float smLit = smoothstep(0.28, 0.82, fp.g) * activeCore;
        color += mix(emeraldCore, ivoryWindow, smLit * 0.42) * smLit * (0.18 + 1.12 * cityGlow);

        // L2 缓存干道与 HBM 接口金脉（B 通道）
        float busLit = smoothstep(0.48, 0.92, fp.b);
        float busPulse = 0.55 + 0.45 * sin(uv.y * 22.0 - uTime * 3.4 + uv.x * 8.0);
        color += warmGoldBus * busLit * (0.16 + 0.82 * busPulse * (0.35 + 0.65 * uSaturation));

        // 双晶粒接缝 NV-HBI 跨越流光（uv.x 靠近 1.0 的内缘）
        float seamZone = smoothstep(0.84, 0.995, uv.x);
        float seamStream = 0.5 + 0.5 * sin(uv.y * 46.0 + uTime * 5.5 * (uIsRight > 0.5 ? -1.0 : 1.0));
        color += mix(warmGoldBus, emeraldCore, seamStream) * seamZone * uSeamPulse * (0.75 + 0.9 * seamStream);

        // 显影模式 1：精密蓝图线稿（建筑测绘风格）
        if (uViewMode > 0.5 && uViewMode < 1.5) {
          float gx = abs(fract(uv.x * 32.0) - 0.5);
          float gy = abs(fract(uv.y * 32.0) - 0.5);
          float line = 1.0 - smoothstep(0.43, 0.49, max(gx, gy));
          float edge = smoothstep(0.22, 0.65, abs(fp.r - fp.g) + fp.b * 0.45);
          vec3 inkBg = vec3(0.035, 0.055, 0.068);
          vec3 inkLine = mix(vec3(0.76, 0.86, 0.82), emeraldCore, 0.35 + 0.45 * smLit);
          color = mix(inkBg, inkLine, clamp(edge * 0.72 + (1.0 - line) * 0.25 + fresnel * 0.5, 0.0, 1.0));
        }

        // 显影模式 2：热场显影（冷蓝基板 -> 炽琥珀/金红满载核心）
        if (uViewMode >= 1.5) {
          float heat = clamp(smLit * 0.85 + busLit * 0.32 + seamZone * 0.45, 0.0, 1.0);
          vec3 cold = vec3(0.05, 0.16, 0.26);
          vec3 mid = vec3(0.22, 0.64, 0.58);
          vec3 hot = vec3(0.95, 0.48, 0.22);
          vec3 whiteHot = vec3(1.0, 0.92, 0.72);
          vec3 therm = mix(cold, mid, smoothstep(0.0, 0.38, heat));
          therm = mix(therm, hot, smoothstep(0.32, 0.76, heat));
          therm = mix(therm, whiteHot, smoothstep(0.74, 1.0, heat));
          color = therm * (0.72 + 0.38 * fresnel);
        }

        // 剖切面边缘的熔金高亮切线
        if (uClipActive > 0.5) {
          float edgeDist = abs(vWorldPos.x - uClipX);
          float cutLine = 1.0 - smoothstep(0.0, 0.09, edgeDist);
          color += vec3(1.0, 0.78, 0.42) * cutLine * 1.8;
        }

        gl_FragColor = vec4(color, uOpacity);
      }
    `,
    transparent: true,
    depthWrite: true,
  });
}

/**
 * 通用物理材质增强：给标准 PBR 金属/基板/机柜材质注入实时剖切面发光边缘与显影模式支持
 */
export function createSculpturalMaterial(options = {}) {
  const {
    color = 0x1a2228,
    accentColor = 0xd9a25f,
    map = null,
    roughness = 0.36,
    metalness = 0.78,
    opacity = 1.0,
    emissive = 0x000000,
    emissiveIntensity = 0.0,
    clipUniforms = null,
  } = options;

  const mat = new THREE.MeshStandardMaterial({
    color,
    map,
    roughness,
    metalness,
    emissive,
    emissiveIntensity,
    transparent: opacity < 1.0,
    opacity,
  });

  if (clipUniforms) {
    mat.userData.clipUniforms = clipUniforms;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uClipActive = clipUniforms.uClipActive;
      shader.uniforms.uClipX = clipUniforms.uClipX;
      shader.uniforms.uViewMode = clipUniforms.uViewMode;
      shader.uniforms.uAccentColor = { value: new THREE.Color(accentColor) };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           varying vec3 vCustomWorldPos;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vCustomWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uClipActive;
           uniform float uClipX;
           uniform float uViewMode;
           uniform vec3 uAccentColor;
           varying vec3 vCustomWorldPos;`,
        )
        .replace(
          '#include <dithering_fragment>',
          `if (uClipActive > 0.5 && vCustomWorldPos.x > uClipX) {
             discard;
           }
           if (uViewMode > 0.5 && uViewMode < 1.5) {
             float grid = smoothstep(0.92, 0.99, max(abs(sin(vCustomWorldPos.x * 16.0)), abs(sin(vCustomWorldPos.z * 16.0))));
             float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
             gl_FragColor.rgb = mix(vec3(0.03, 0.05, 0.065), vec3(0.76, 0.88, 0.82), clamp(luma * 1.15 + grid * 0.25, 0.0, 1.0));
           } else if (uViewMode >= 1.5) {
             float luma = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
             vec3 cold = vec3(0.04, 0.14, 0.24);
             vec3 warm = vec3(0.86, 0.44, 0.22);
             gl_FragColor.rgb = mix(cold, warm, clamp(luma * 1.35, 0.0, 1.0));
           }
           if (uClipActive > 0.5) {
             float d = abs(vCustomWorldPos.x - uClipX);
             float edge = 1.0 - smoothstep(0.0, 0.12, d);
             gl_FragColor.rgb += uAccentColor * edge * 2.1;
           }
           #include <dithering_fragment>`,
        );
    };
  }
  return mat;
}

/**
 * 流动光脉材质（用于 HBM 数据河、NV-HBI 跨缝流、NVLink 拓扑弧、电力金脉、液冷循环管）
 */
export function createFlowLineMaterial({
  colorA = 0x76e649,
  colorB = 0xd9a25f,
  speed = 1.4,
  density = 4.0,
  opacity = 0.92,
  additive = true,
  thermalGradient = false,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uSpeed: { value: speed },
      uDensity: { value: density },
      uIntensity: { value: 1.0 },
      uOpacity: { value: opacity },
      uThermalGradient: { value: thermalGradient ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uSpeed;
      uniform float uDensity;
      uniform float uIntensity;
      uniform float uOpacity;
      uniform float uThermalGradient;
      varying vec2 vUv;

      void main() {
        float phase = fract(vUv.x * uDensity - uTime * uSpeed);
        float head = smoothstep(0.0, 0.14, phase) * smoothstep(0.72, 0.12, phase);
        float pulse = 0.24 + 1.25 * head;
        vec3 col = uThermalGradient > 0.5
          ? mix(uColorA, uColorB, smoothstep(0.1, 0.9, vUv.x))
          : mix(uColorA, uColorB, 0.25 + 0.55 * sin(vUv.x * 6.2831 - uTime * 1.2) * 0.5 + 0.25);
        col *= pulse * uIntensity;
        float edgeFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.94, vUv.x);
        gl_FragColor = vec4(col, uOpacity * edgeFade * clamp(uIntensity, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

/**
 * 统一全屏后处理着色器：
 * - 选择性高光辉光（仅作用于亮部）
 * - 第 4 章实时精度降阶（位宽降低 → 色阶断层 → 版画网点与 Bayer 抖动）
 * - 第 4 章真实块级微缩放（MXFP4 局部共享缩放因子，在每块内重算动态范围使粗砺画面重获清晰！）
 * - 交互式对比分割线（左：粗量化 / 右：微缩放清晰）
 * - 微细电影胶片颗粒、优雅暗角与色调映射
 */
export function createPostProcessMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1280, 720) },
      uTime: { value: 0 },
      uBloomStrength: { value: 0.42 },
      // 第四章精度参数
      uQuantAmount: { value: 0.0 },      // 0 = 全精度(FP32), 0.35 = FP16/FP8, 1.0 = 极低位粗版画(FP4)
      uMicroScaleRevive: { value: 0.0 }, // 0 = 全局粗量化, 1.0 = 块级共享缩放因子(MXFP4)恢复清晰细节
      uSplitEnabled: { value: 0.0 },     // 1.0 时在 uSplitX 处左右对照
      uSplitX: { value: 0.52 },
      uGridFlash: { value: 0.0 },        // 微缩放分块网格显现强度
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform vec2 uResolution;
      uniform float uTime;
      uniform float uBloomStrength;
      uniform float uQuantAmount;
      uniform float uMicroScaleRevive;
      uniform float uSplitEnabled;
      uniform float uSplitX;
      uniform float uGridFlash;

      varying vec2 vUv;

      float luma(vec3 c) {
        return dot(c, vec3(0.2126, 0.7152, 0.0722));
      }

      // 4x4 Bayer 有序抖动矩阵（版画与网点语言）
      float bayer4(vec2 p) {
        vec2 m = mod(floor(p), 4.0);
        int x = int(m.x);
        int y = int(m.y);
        int idx = y * 4 + x;
        float val = 0.0;
        if (idx == 0) val = 0.0;
        else if (idx == 1) val = 8.0;
        else if (idx == 2) val = 2.0;
        else if (idx == 3) val = 10.0;
        else if (idx == 4) val = 12.0;
        else if (idx == 5) val = 4.0;
        else if (idx == 6) val = 14.0;
        else if (idx == 7) val = 6.0;
        else if (idx == 8) val = 3.0;
        else if (idx == 9) val = 11.0;
        else if (idx == 10) val = 1.0;
        else if (idx == 11) val = 9.0;
        else if (idx == 12) val = 15.0;
        else if (idx == 13) val = 7.0;
        else if (idx == 14) val = 13.0;
        else val = 5.0;
        return (val + 0.5) / 16.0 - 0.5;
      }

      // 选择性亮部提取
      vec3 brightOnly(vec3 c) {
        float b = max(max(c.r, c.g), c.b);
        float w = smoothstep(0.58, 1.15, b);
        return c * w;
      }

      // 粗砺版画四色印版映射（黑曜石、翠青、古铜金、象牙白），保证极低位宽仍辨得出 B200 造型
      vec3 lithoPalette(vec3 c, float dith) {
        float y = clamp(luma(c) + dith * 0.14, 0.0, 1.0);
        float greenBias = clamp((c.g - max(c.r, c.b)) * 2.2, 0.0, 1.0);
        float goldBias = clamp((c.r - c.b) * 1.8, 0.0, 1.0);

        vec3 ink0 = vec3(0.032, 0.044, 0.054); // 黑曜石深底
        vec3 ink1 = vec3(0.11, 0.18, 0.19);    // 硅青暗部
        vec3 ink2 = mix(vec3(0.42, 0.78, 0.34), vec3(0.84, 0.62, 0.34), smoothstep(0.15, 0.6, goldBias - greenBias * 0.5));
        vec3 ink3 = vec3(0.92, 0.96, 0.88);    // 象牙亮部

        if (y < 0.16) return ink0;
        if (y < 0.38) return ink1;
        if (y < 0.68) return ink2;
        return ink3;
      }

      // 真实块级微缩放（MXFP4）：每个微块独立测量局部最小/最大色阶（共享缩放因子），在极少阶数内保住细腻轮廓
      vec3 microScaleBlockQuant(vec2 uv, vec2 blockSizeUv, float levels) {
        vec2 blockOrigin = (floor(uv / blockSizeUv) + 0.5) * blockSizeUv;
        vec3 bMin = vec3(1.0);
        vec3 bMax = vec3(0.0);

        // 采样块内 3x3 局部动态范围，计算本块共享缩放因子
        for (int ix = -1; ix <= 1; ix++) {
          for (int iy = -1; iy <= 1; iy++) {
            vec2 off = vec2(float(ix), float(iy)) * blockSizeUv * 0.36;
            vec3 s = texture2D(tDiffuse, clamp(blockOrigin + off, 0.001, 0.999)).rgb;
            bMin = min(bMin, s);
            bMax = max(bMax, s);
          }
        }
        vec3 scale = max(bMax - bMin, vec3(0.035));
        vec3 raw = texture2D(tDiffuse, uv).rgb;
        vec3 norm = clamp((raw - bMin) / scale, 0.0, 1.0);
        // 仅用极少量离散阶数（4级）在局部缩放因子内量化并还原
        vec3 qNorm = floor(norm * levels + 0.5) / levels;
        return bMin + qNorm * scale;
      }

      void main() {
        vec2 texel = 1.0 / max(uResolution, vec2(1.0));
        vec2 center = vUv - 0.5;
        float r2 = dot(center, center);

        // 极克制的边缘光学色散
        vec2 caOffset = center * r2 * 0.0055;
        vec3 baseCol = vec3(
          texture2D(tDiffuse, clamp(vUv + caOffset, 0.0, 1.0)).r,
          texture2D(tDiffuse, vUv).g,
          texture2D(tDiffuse, clamp(vUv - caOffset, 0.0, 1.0)).b
        );

        // 选择性亮部辉光（多半径柔和扩散）
        vec3 bloom = vec3(0.0);
        float rad1 = 3.2;
        float rad2 = 7.5;
        bloom += brightOnly(texture2D(tDiffuse, vUv + vec2( rad1,  0.0) * texel).rgb);
        bloom += brightOnly(texture2D(tDiffuse, vUv + vec2(-rad1,  0.0) * texel).rgb);
        bloom += brightOnly(texture2D(tDiffuse, vUv + vec2( 0.0,  rad1) * texel).rgb);
        bloom += brightOnly(texture2D(tDiffuse, vUv + vec2( 0.0, -rad1) * texel).rgb);
        bloom += brightOnly(texture2D(tDiffuse, vUv + vec2( rad2,  rad2) * texel).rgb) * 0.7;
        bloom += brightOnly(texture2D(tDiffuse, vUv + vec2(-rad2,  rad2) * texel).rgb) * 0.7;
        bloom += brightOnly(texture2D(tDiffuse, vUv + vec2( rad2, -rad2) * texel).rgb) * 0.7;
        bloom += brightOnly(texture2D(tDiffuse, vUv + vec2(-rad2, -rad2) * texel).rgb) * 0.7;
        bloom *= 0.145;

        vec3 col = baseCol + bloom * uBloomStrength;

        // ===== 第四章：精度降阶与块级微缩放实时变身 =====
        if (uQuantAmount > 0.001) {
          float q = clamp(uQuantAmount, 0.0, 1.0);
          // 像素颗粒随位宽降低而逐级变粗（同时自适应高分屏）
          float refScale = uResolution.y / 900.0;
          float pixelStep = mix(1.0, 7.5 * refScale, smoothstep(0.2, 1.0, q));
          vec2 qUv = (floor(vUv * uResolution / pixelStep) + 0.5) * pixelStep / uResolution;
          vec3 coarseSample = texture2D(tDiffuse, clamp(qUv, 0.001, 0.999)).rgb + bloom * (uBloomStrength * 0.65);

          float dith = bayer4(gl_FragCoord.xy / max(1.0, pixelStep * 0.75));
          // 中段色阶断层（FP8 -> 色调分离）
          float steps = mix(14.0, 3.0, q);
          vec3 posterized = floor(clamp(coarseSample, 0.0, 1.0) * steps + dith * 0.72 + 0.5) / steps;
          // 极低位宽转为版画四色网点
          float halftoneDot = smoothstep(0.18, 0.82, sin(gl_FragCoord.x * 0.85) * sin(gl_FragCoord.y * 0.85) * 0.5 + 0.5);
          vec3 woodcut = lithoPalette(coarseSample, dith + (halftoneDot - 0.5) * 0.35);
          vec3 globalQuantCol = mix(posterized, woodcut, smoothstep(0.48, 0.95, q));

          // 计算微缩放（MXFP4）恢复清晰后的画面
          float blockPx = 26.0 * refScale;
          vec2 blockSizeUv = vec2(blockPx) / uResolution;
          vec3 microCol = microScaleBlockQuant(vUv, blockSizeUv, 4.0) + bloom * (uBloomStrength * 0.88);
          // 叠加微块边界的极细建筑刻度网线（按画面结构亮度调制，贴合芯片雕塑而不在虚空中喧宾夺主）
          vec2 bCell = fract(vUv / blockSizeUv);
          float bEdge = 1.0 - smoothstep(0.0, 0.048, min(min(bCell.x, 1.0 - bCell.x), min(bCell.y, 1.0 - bCell.y)));
          vec2 bIdx = floor(vUv / blockSizeUv);
          float blockWave = 0.5 + 0.5 * sin(bIdx.x * 0.55 + bIdx.y * 0.4 - uTime * 3.2);
          float chipMask = 0.14 + 0.86 * smoothstep(0.02, 0.22, luma(microCol));
          microCol += mix(vec3(0.42, 0.88, 0.42), vec3(0.86, 0.68, 0.38), blockWave * 0.45) * bEdge * chipMask * (0.24 * uGridFlash + 0.12 * blockWave * uMicroScaleRevive);

          // 决定当前像素是“粗量化”还是“微缩放恢复”
          float reviveMask = uMicroScaleRevive;
          if (uSplitEnabled > 0.5) {
            reviveMask = step(uSplitX, vUv.x);
          }

          vec3 precCol = mix(globalQuantCol, microCol, reviveMask);
          col = mix(col, precCol, smoothstep(0.0, 0.14, q));

          // 分割线高亮
          if (uSplitEnabled > 0.5) {
            float lineD = abs(vUv.x - uSplitX) * uResolution.x;
            float splitLine = 1.0 - smoothstep(0.0, 1.8, lineD);
            col = mix(col, vec3(0.88, 0.96, 0.82), splitLine * 0.92);
          }
        }

        // 优雅的 ACES 电影感色调映射
        col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);

        // 建筑画廊暗角
        float vig = 1.0 - smoothstep(0.28, 0.92, r2 * 1.45);
        col *= (0.72 + 0.28 * vig);

        // 极细光刻胶片颗粒
        float grain = fract(sin(dot(gl_FragCoord.xy + vec2(uTime * 19.3, uTime * 7.1), vec2(12.9898, 78.233))) * 43758.5453);
        col += (grain - 0.5) * 0.016;

        gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}
