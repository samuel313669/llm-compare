/**
 * 连续镜头与八篇章统一场景导演（Director）
 * 严格遵循单路径确定性映射：同一 progress ∈ [0, 1] 与 time 永远产生完全一致的摄像机、三维模型与后期状态
 * - 停止滚动即静止在当前帧，反向滚动严格沿原路平滑回退
 * - 首尾 (p = 0.0 与 p = 1.0) 精准回到同一开场英雄构图，形成完整视觉闭环
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep, rangeProgress, INFERENCE_SEEDS } from './config.js';

// 开场与结尾完全一致的雕塑英雄构图机位
const HERO_CAM_POS = new THREE.Vector3(6.2, 6.6, 8.9);
const HERO_CAM_TARGET = new THREE.Vector3(-0.7, 0.35, 0.15);

/**
 * 全程连续摄像机关键帧路径（严格单调递增的 p 节点）
 * 通过平滑插值保证跨章无缝推进、绝无黑屏硬切
 */
const CAMERA_KEYFRAMES = [
  // Ch 01: B200 封装开场 -> 侧仰拆解 -> 俯瞰夜城 -> 贴近双晶粒接缝
  { p: 0.000, pos: [6.2, 6.6, 8.9], target: [-0.7, 0.35, 0.15], fov: 38 },
  { p: 0.048, pos: [8.8, 4.4, 7.6], target: [-0.4, 0.95, 0.0], fov: 39 },
  { p: 0.095, pos: [1.6, 10.2, 3.9], target: [0.0, 0.35, 0.0], fov: 37 },
  { p: 0.138, pos: [0.3, 4.4, 3.4], target: [0.0, 0.45, -0.25], fov: 36 },

  // Ch 02: 尺度连续坠入左晶粒 GPC -> TPC -> SM -> 千核织群近景
  { p: 0.175, pos: [-0.85, 3.2, 1.15], target: [-1.07, 0.49, -0.82], fov: 35 },
  { p: 0.225, pos: [-0.35, 1.72, 0.62], target: [-1.07, 0.56, -0.82], fov: 34 },
  { p: 0.268, pos: [-1.85, 2.35, 0.95], target: [-1.07, 0.52, -0.82], fov: 36 },

  // Ch 03: 拉回俯视整颗封装与 8 座 HBM3e 显存塔，呈现数据光河与饥渴/满载对比
  { p: 0.305, pos: [-6.8, 6.4, 6.6], target: [0.0, 0.45, 0.0], fov: 38 },
  { p: 0.365, pos: [6.4, 6.2, 6.8], target: [0.0, 0.45, 0.0], fov: 38 },
  { p: 0.400, pos: [0.6, 9.2, 4.2], target: [0.0, 0.38, 0.0], fov: 37 },

  // Ch 04: 精度版画与微缩放肖像构图（稳定正视 B200 硅晶夜城，便于观察位宽降阶与微块清晰化）
  { p: 0.465, pos: [-0.4, 8.9, 3.6], target: [0.0, 0.4, 0.0], fov: 36 },
  { p: 0.535, pos: [0.5, 8.5, 3.8], target: [-0.2, 0.4, 0.2], fov: 36 },

  // Ch 05: 推入张量核心展开经纬织机，随后仰视多层 AI 推理光塔
  { p: 0.578, pos: [-0.15, 2.05, 2.55], target: [-1.07, 0.65, 0.84], fov: 36 },
  { p: 0.638, pos: [1.15, 2.35, 2.95], target: [-1.07, 1.38, 0.84], fov: 38 },
  { p: 0.680, pos: [2.8, 5.4, 6.2], target: [0.6, 0.6, 0.6], fov: 40 },

  // Ch 06: 尺度拉远至 HGX 8-GPU 全互联基板，继而演化为 GB200 1U 液冷计算托盘
  { p: 0.725, pos: [26.0, 22.0, 34.0], target: [13.8, 0.8, 5.4], fov: 42 },
  { p: 0.768, pos: [4.5, 16.5, 33.5], target: [13.8, 1.2, 5.4], fov: 42 },
  { p: 0.800, pos: [35.0, 14.0, 36.0], target: [13.8, 0.8, 5.4], fov: 43 },

  // Ch 07: GB200 托盘滑入 NVL72 整机柜 -> 沿外侧弧线环视冷热液冷总管、背部铜缆背板竖琴脊柱 -> 拉远至数据中心圣殿
  { p: 0.822, pos: [68.0, 22.0, 82.0], target: [13.8, 2.0, 5.4], fov: 44 },
  { p: 0.854, pos: [96.0, 18.0, -34.0], target: [13.8, 2.0, 5.4], fov: 45 },
  { p: 0.882, pos: [52.0, 26.0, -96.0], target: [13.8, 2.0, 5.4], fov: 45 },
  { p: 0.902, pos: [98.0, 32.0, 62.0], target: [13.8, 2.0, -10.0], fov: 46 },
  { p: 0.925, pos: [13.8, 52.0, 225.0], target: [13.8, 4.0, -45.0], fov: 48 },

  // Ch 08: 从数据中心圣殿疾速收回 -> 穿过机柜与托盘 -> 稳稳落回开场原初 B200 封装
  { p: 0.955, pos: [13.8, 18.0, 72.0], target: [7.5, 0.8, 3.0], fov: 44 },
  { p: 0.980, pos: [9.5, 9.2, 16.5], target: [0.2, 0.4, 0.3], fov: 40 },
  { p: 1.000, pos: [6.2, 6.6, 8.9], target: [-0.7, 0.35, 0.15], fov: 38 },
];

const _tmpPos = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _offsetVec = new THREE.Vector3();
const _spherical = new THREE.Spherical();

function sampleCameraTrack(p) {
  const x = clamp(p, 0, 1);
  let seg = 0;
  for (let i = 0; i < CAMERA_KEYFRAMES.length - 1; i++) {
    if (x <= CAMERA_KEYFRAMES[i + 1].p) {
      seg = i;
      break;
    }
  }
  const k0 = CAMERA_KEYFRAMES[Math.max(0, seg - 1)];
  const k1 = CAMERA_KEYFRAMES[seg];
  const k2 = CAMERA_KEYFRAMES[Math.min(CAMERA_KEYFRAMES.length - 1, seg + 1)];
  const k3 = CAMERA_KEYFRAMES[Math.min(CAMERA_KEYFRAMES.length - 1, seg + 2)];

  const span = Math.max(1e-6, k2.p - k1.p);
  const rawT = clamp((x - k1.p) / span, 0, 1);
  const t = smoothstep(0, 1, rawT);

  // Catmull-Rom 平滑样条插值，消除段落转折顿挫
  const catmull = (v0, v1, v2, v3, u) => {
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      0.5 *
      (2 * v1 +
        (-v0 + v2) * u +
        (2 * v0 - 5 * v1 + 4 * v2 - v3) * u2 +
        (-v0 + 3 * v1 - 3 * v2 + v3) * u3)
    );
  };

  _tmpPos.set(
    catmull(k0.pos[0], k1.pos[0], k2.pos[0], k3.pos[0], t),
    catmull(k0.pos[1], k1.pos[1], k2.pos[1], k3.pos[1], t),
    catmull(k0.pos[2], k1.pos[2], k2.pos[2], k3.pos[2], t),
  );
  _tmpTarget.set(
    catmull(k0.target[0], k1.target[0], k2.target[0], k3.target[0], t),
    catmull(k0.target[1], k1.target[1], k2.target[1], k3.target[1], t),
    catmull(k0.target[2], k1.target[2], k2.target[2], k3.target[2], t),
  );
  const fov = lerp(k1.fov, k2.fov, t);

  // 首尾端点精准锁定到 HERO 构图
  if (x <= 0.002) {
    _tmpPos.copy(HERO_CAM_POS);
    _tmpTarget.copy(HERO_CAM_TARGET);
  } else if (x >= 0.998) {
    _tmpPos.copy(HERO_CAM_POS);
    _tmpTarget.copy(HERO_CAM_TARGET);
  }

  return { pos: _tmpPos, target: _tmpTarget, fov };
}

export function createDirector({ camera, b200, hgxGb200, nvl72, postMat, clipUniforms, lights }) {
  const frameReport = {
    explode: 0,
    nightCity: 0,
    saturation: 0.85,
    quantAmount: 0,
    microScaleRevive: 0,
    splitEnabled: 0,
    splitX: 0.52,
    loomUnfold: 0,
    inferProgress: 0,
    hgxReveal: 0,
    gb200Morph: 0,
    rackReveal: 0,
    hallReveal: 0,
    scaleLevel: 0, // 0=微米晶粒, 0.3=芯片封装, 0.65=服务器托盘, 1.0=数据中心圣殿
  };

  function update({ progress, time, user, cursorWorld, cursorActive }) {
    const p = clamp(progress, 0, 1);

    // ----------------------------------------------------------------
    // 1. 摄像机路径 + 交互拖拽球面环视偏移 + 极微呼吸感
    // ----------------------------------------------------------------
    const { pos, target, fov } = sampleCameraTrack(p);
    _offsetVec.copy(pos).sub(target);
    _spherical.setFromVector3(_offsetVec);

    // 叠加用户惯性拖拽偏移（交互式环视），在结尾归零前保持完全可控
    const orbitWeight = 1.0 - smoothstep(0.97, 1.0, p);
    _spherical.theta += (user.orbitYaw || 0) * orbitWeight + Math.sin(time * 0.28) * 0.018 * orbitWeight;
    _spherical.phi = clamp(_spherical.phi + (user.orbitPitch || 0) * orbitWeight, 0.16, Math.PI * 0.48);

    _offsetVec.setFromSpherical(_spherical);
    camera.position.copy(target).add(_offsetVec);
    camera.lookAt(target);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    // ----------------------------------------------------------------
    // 2. 全局显影模式与三维建筑剖切平面（跨篇章持久化保留）
    // ----------------------------------------------------------------
    const viewModeNum = user.viewMode === 'blueprint' ? 1.0 : user.viewMode === 'thermal' ? 2.0 : 0.0;
    const clipActive = user.clipEnabled ? 1.0 : 0.0;
    // 根据当前场景尺度自适应剖切范围（单芯 [-4.2, 4.2]，整板/机柜 [-10, 42]）
    const macroBlend = smoothstep(0.69, 0.74, p) * (1.0 - smoothstep(0.94, 0.98, p));
    const clipSpanMin = lerp(-4.2, -12.0, macroBlend);
    const clipSpanMax = lerp(4.2, 40.0, macroBlend);
    const clipX = lerp(clipSpanMin, clipSpanMax, clamp(user.clipNormalized, 0, 1));

    clipUniforms.uViewMode.value = viewModeNum;
    clipUniforms.uClipActive.value = clipActive;
    clipUniforms.uClipX.value = clipX;

    // ----------------------------------------------------------------
    // 3. 计算各篇章实体状态（完全连续，无跳变）
    // ----------------------------------------------------------------
    // 拆解程度：第 1 章自动展开展示封装层次，第 3 章微抬露出中介层，亦可由用户手动覆盖/叠加
    const autoExplodeCh1 = smoothstep(0.015, 0.052, p) * (1.0 - smoothstep(0.068, 0.105, p)) * 0.88;
    const autoExplodeCh3 = smoothstep(0.28, 0.31, p) * (1.0 - smoothstep(0.39, 0.42, p)) * 0.24;
    const autoExplode = Math.max(autoExplodeCh1, autoExplodeCh3);
    const explode = user.explodeOverride !== null ? user.explodeOverride : autoExplode;

    // 夜间城市版图发光强度（第 1 章后半亮起，贯穿第 2–4 章，在结尾温和收束）
    const nightCity =
      smoothstep(0.055, 0.11, p) * (1.0 - smoothstep(0.68, 0.73, p)) +
      smoothstep(0.96, 1.0, p) * 0.28;

    // 双晶粒 NV-HBI 接缝流光强度
    const seamPulse =
      0.55 +
      smoothstep(0.095, 0.132, p) * (1.0 - smoothstep(0.15, 0.185, p)) * 1.1 +
      smoothstep(0.33, 0.39, p) * (1.0 - smoothstep(0.41, 0.44, p)) * 0.55;

    // 第 2 章：千核织群
    const swarmVisible = smoothstep(0.145, 0.175, p) * (1.0 - smoothstep(0.258, 0.282, p));
    const swarmProgress = rangeProgress(p, 0.155, 0.268);

    // 第 3 章：数据光河与饥渴(空等) -> 满载(成片亮起) 对比
    const dataFlowVisible = smoothstep(0.272, 0.302, p) * (1.0 - smoothstep(0.392, 0.418, p));
    const autoSaturation =
      p >= 0.27 && p <= 0.41
        ? lerp(0.06, 1.0, smoothstep(0.328, 0.362, p))
        : 0.86;
    const saturation =
      user.bandwidthMode === 'starved'
        ? 0.06
        : user.bandwidthMode === 'full'
          ? 1.0
          : autoSaturation;

    // 第 4 章：实时精度降阶 -> 块级微缩放 (MXFP4) 重获清晰
    const inCh4 = smoothstep(0.402, 0.422, p) * (1.0 - smoothstep(0.532, 0.552, p));
    let quantAmount = 0;
    let microScaleRevive = 0;
    let splitEnabled = 0;
    let gridFlash = 0;

    if (user.precisionMode !== 'auto') {
      // 用户显式选择的精度模式在跨章/回退后保持生效（进入第 4 章时自动启用，或在任意芯片视角均可体验）
      const activeMask = 1.0 - smoothstep(0.68, 0.72, p) * (1.0 - smoothstep(0.95, 0.98, p));
      if (user.precisionMode === 'fp32') {
        quantAmount = 0;
        microScaleRevive = 0;
      } else if (user.precisionMode === 'fp8') {
        quantAmount = 0.48 * activeMask;
        microScaleRevive = 0;
      } else if (user.precisionMode === 'fp4') {
        quantAmount = 1.0 * activeMask;
        microScaleRevive = 0;
      } else if (user.precisionMode === 'mxfp4') {
        quantAmount = 1.0 * activeMask;
        microScaleRevive = 1.0;
        gridFlash = 0.85 * activeMask;
      } else if (user.precisionMode === 'compare') {
        quantAmount = 1.0 * activeMask;
        microScaleRevive = 1.0;
        splitEnabled = activeMask > 0.5 ? 1.0 : 0.0;
        gridFlash = 0.9 * activeMask;
      }
    } else if (inCh4 > 0.001) {
      // 自动滚动叙事：0.415–0.478 逐级降阶为极低位宽粗版画 -> 0.482–0.532 块级微缩放(MXFP4)重获清晰
      const dropCurve = smoothstep(0.412, 0.476, p);
      quantAmount = dropCurve * inCh4;
      microScaleRevive = smoothstep(0.482, 0.514, p);
      // 在微缩放刚启动的一刻，微块网格闪现校准
      gridFlash = Math.sin(rangeProgress(p, 0.478, 0.535) * Math.PI) * 1.1;
      // 如果用户在第四章主动拖过对比滑杆，则开启左右分屏对照
      if (user.splitTouched) {
        splitEnabled = inCh4 > 0.35 ? 1.0 : 0.0;
      }
    }

    postMat.uniforms.uTime.value = time;
    postMat.uniforms.uQuantAmount.value = quantAmount;
    postMat.uniforms.uMicroScaleRevive.value = microScaleRevive;
    postMat.uniforms.uSplitEnabled.value = splitEnabled;
    postMat.uniforms.uSplitX.value = clamp(user.splitX, 0.12, 0.88);
    postMat.uniforms.uGridFlash.value = gridFlash;

    // 第 5 章：张量经纬织机与 AI 推理光塔
    const loomUnfold = rangeProgress(p, 0.542, 0.682);
    const inferProgress = rangeProgress(p, 0.562, 0.668);
    const seed = INFERENCE_SEEDS[user.inferenceSeed % INFERENCE_SEEDS.length] || INFERENCE_SEEDS[0];

    // 第 6 章：HGX 8-GPU 基板与 GB200 1U 液冷托盘
    const hgxReveal =
      smoothstep(0.682, 0.722, p) * (1.0 - smoothstep(0.955, 0.985, p));
    const allReducePhase = rangeProgress(p, 0.70, 0.77);
    const gb200Morph =
      smoothstep(0.752, 0.796, p) * (1.0 - smoothstep(0.945, 0.978, p));
    const coldPlateLift =
      smoothstep(0.76, 0.785, p) * (1.0 - smoothstep(0.805, 0.828, p)) +
      smoothstep(0.948, 0.968, p) * (1.0 - smoothstep(0.978, 0.992, p));

    // 第 7 章：NVL72 整机柜与超大规模数据中心圣殿（第 8 章迅速收回隐去，重新露出开场单芯）
    const rackReveal =
      smoothstep(0.798, 0.832, p) * (1.0 - smoothstep(0.948, 0.972, p));
    const hallReveal =
      smoothstep(0.885, 0.920, p) * (1.0 - smoothstep(0.935, 0.958, p));

    // 单颗 B200 英雄模型在 GB200 托盘/机柜闭合时低调隐入，在回归段再次华丽现身
    const b200Opacity = 1.0 - smoothstep(0.775, 0.805, p) * (1.0 - smoothstep(0.952, 0.974, p));

    // ----------------------------------------------------------------
    // 4. 驱动三套高精三维模型更新
    // ----------------------------------------------------------------
    b200.update({
      time,
      explode,
      nightCity,
      saturation,
      seamPulse,
      swarmProgress,
      swarmVisible,
      dataFlowVisible,
      loomUnfold: p >= 0.538 && p <= 0.688 ? loomUnfold : 0,
      inferProgress: p >= 0.558 && p <= 0.688 ? inferProgress : 0,
      inferSeedHue: seed.hueShift,
      viewMode: viewModeNum,
      clipActive,
      clipX,
      cursorWorld,
      cursorActive,
      opacity: b200Opacity,
    });

    hgxGb200.update({
      time,
      hgxReveal,
      allReducePhase,
      gb200Morph,
      coldPlateLift,
    });

    nvl72.update({
      time,
      rackReveal,
      hallReveal,
    });

    // 动态调整主灯光位置与覆盖半径，使微尺度芯片与百米数据中心始终保持博物馆级光影质感
    if (lights) {
      const lightScale = lerp(1.0, 12.0, macroBlend);
      lights.key.position.set(10 * lightScale + macroBlend * 14, 18 * lightScale, 12 * lightScale);
      if (lights.fill) {
        lights.fill.position.set(14 * lightScale + macroBlend * 14, 10 * lightScale, 16 * lightScale);
      }
      lights.rimEmerald.position.set(-12 * lightScale, 8 * lightScale, -10 * lightScale);
      lights.rimGold.position.set(14 * lightScale + macroBlend * 14, 7 * lightScale, -14 * lightScale);
      lights.rimEmerald.intensity = lerp(1.05, 1.75, nightCity * 0.5 + saturation * 0.3);
    }

    // 汇总状态供 2D SVG 平面测绘层与声音合成器消费
    frameReport.explode = explode;
    frameReport.nightCity = nightCity;
    frameReport.saturation = saturation;
    frameReport.quantAmount = quantAmount;
    frameReport.microScaleRevive = microScaleRevive;
    frameReport.splitEnabled = splitEnabled;
    frameReport.splitX = postMat.uniforms.uSplitX.value;
    frameReport.loomUnfold = p >= 0.538 && p <= 0.688 ? loomUnfold : 0;
    frameReport.inferProgress = p >= 0.575 && p <= 0.688 ? inferProgress : 0;
    frameReport.hgxReveal = hgxReveal;
    frameReport.gb200Morph = gb200Morph;
    frameReport.rackReveal = rackReveal;
    frameReport.hallReveal = hallReveal;
    frameReport.scaleLevel =
      p < 0.28
        ? lerp(0.32, 0.05, smoothstep(0.14, 0.24, p))
        : p < 0.68
          ? lerp(0.28, 0.14, smoothstep(0.54, 0.62, p))
          : p < 0.94
            ? lerp(0.35, 1.0, smoothstep(0.68, 0.91, p))
            : lerp(1.0, 0.32, smoothstep(0.94, 1.0, p));

    return frameReport;
  }

  return { update, frameReport };
}
