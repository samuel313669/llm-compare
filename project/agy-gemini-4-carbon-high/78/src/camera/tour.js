import * as THREE from 'three';
import { SATELLITE_MAP } from '../world/constants.js';
import { clamp, lerp } from '../utils/math.js';

export const TOUR_DURATION = 54.0;

/**
 * Continuous velocity mapping helpers obeying Section 14.3 cinematography rules:
 * - 'linear': steady constant speed from frame 0 to cut (already moving at start, still moving at cut!)
 * - 'slow_after_gate': enters moving steadily, slows gently in second half while remaining in motion
 * - 'final_settle': enters at steady speed and gently decelerates to rest at final frame (54.0s)
 */
function shapeShotProgress(u, mode = 'linear') {
  const t = clamp(u, 0, 1);
  if (mode === 'slow_after_gate') {
    // Derivative at 0 is 1.35, derivative at 1 is 0.65 (continuous, never stops)
    return t * (1.35 - 0.35 * t);
  }
  if (mode === 'final_settle') {
    // Steady first 70%, smooth cosine deceleration to 0 velocity at t = 1.0
    if (t < 0.65) {
      return (t / 0.65) * 0.785;
    }
    const s = (t - 0.65) / 0.35;
    return 0.785 + 0.215 * (1 - Math.pow(1 - s, 2.2));
  }
  return t;
}

const airIsl = SATELLITE_MAP.airship;
const monIsl = SATELLITE_MAP.monastery;

// 14 Cinematic Shots covering every required scene group (total = 54.0s <= 60s):
// Panorama (2x), Under-Island, Airship Port (crane hoisting!), Gate & Market, Academy & Bell Tower,
// Monastery & Vineyard, Atmospheric Wind Gust & Cloud-Sun Sweep, Water System (Waterwheel->Aqueduct->Reservoir->Cascades),
// Ruins & Broken Bridge, Outer Ring Road & Lighthouse Beam, Suspension Bridge & Bell Tower Toll + Birds,
// Grand Staircase & Cathedral Portal, Cathedral Golden-Ribbed Dome to Spire Crystal Orb!
export const TOUR_SHOTS = [
  // Shot 1 (0.0 – 5.2s): 全景 1 — 远景从云海上方稳步升起，主岛与六座卫星岛全貌展开 (starts moving immediately!)
  {
    id: 'panorama_rise',
    t0: 0.0,
    t1: 5.2,
    fov: 45,
    mode: 'linear',
    posA: [-88, -28, 398],
    posB: [-72, 108, 392],
    lookA: [0, -18, -8],
    lookB: [0, 12, -10],
  },
  // Shot 2 (5.2 – 9.0s): 岛底 — 中景沿岩体继续向上（接上一镜上升方向），经晶簇、缠根锚链，映出守护神像
  {
    id: 'under_island_ascent',
    t0: 5.2,
    t1: 9.0,
    fov: 47,
    mode: 'linear',
    posA: [-18, -116, 108],
    posB: [-12, -46, 114],
    lookA: [0, -106, 8],
    lookB: [0, -44, 56],
  },
  // Shot 3 (9.0 – 12.8s): 飞艇港岛 — 中景横移，起重吊臂正吊起货箱 (t in [7.5..14.5])，系泊飞艇随风摇摆
  {
    id: 'airship_port_crane',
    t0: 9.0,
    t1: 12.8,
    fov: 45,
    mode: 'linear',
    posA: [airIsl.center.x - 48, airIsl.yTop + 18, airIsl.center.z + 46],
    posB: [airIsl.center.x - 18, airIsl.yTop + 23, airIsl.center.z + 58],
    lookA: [airIsl.center.x - 8, airIsl.yTop + 12, airIsl.center.z + 10],
    lookB: [airIsl.center.x + 8, airIsl.yTop + 15, airIsl.center.z + 2],
  },
  // Shot 4 (12.8 – 16.4s): 城门与下城 1 — 中景穿过主城门洞放缓，盘旋街巷、集市彩色布篷与喷泉展开
  {
    id: 'gate_to_market',
    t0: 12.8,
    t1: 16.4,
    fov: 48,
    mode: 'slow_after_gate',
    posA: [0, 6.2, 116],
    posB: [-8, 15.5, 88],
    lookA: [-4, 6.8, 92],
    lookB: [-21, 7.8, 76],
  },
  // Shot 5 (16.4 – 19.8s): 城门与下城 2 — 中景横移掠过空中花园、学院回廊庭院（日晷与大树）与下城钟楼
  {
    id: 'academy_and_bell',
    t0: 16.4,
    t1: 19.8,
    fov: 45,
    mode: 'linear',
    posA: [12, 31, 58],
    posB: [32, 34, 46],
    lookA: [31, 20, 26],
    lookB: [42, 26, 12],
  },
  // Shot 6 (19.8 – 23.0s): 修道院岛 — 中景掠过单跨石拱桥，俯看阶梯式葡萄园与回廊古井
  {
    id: 'monastery_vineyard',
    t0: 19.8,
    t1: 23.0,
    fov: 45,
    mode: 'linear',
    posA: [monIsl.center.x + 48, monIsl.yTop + 21, monIsl.center.z + 36],
    posB: [monIsl.center.x + 24, monIsl.yTop + 24, monIsl.center.z + 48],
    lookA: [monIsl.center.x + 8, monIsl.yTop + 3, monIsl.center.z + 4],
    lookB: [monIsl.center.x - 4, monIsl.yTop + 6, monIsl.center.z - 4],
  },
  // Shot 7 (23.0 – 26.8s): 氛围时刻 — 阵风拂过全城旗帜先后同向扬起，云影移过照亮城墙、下城与主殿
  {
    id: 'wind_and_sun_sweep',
    t0: 23.0,
    t1: 26.8,
    fov: 44,
    mode: 'linear',
    posA: [-114, 44, 126],
    posB: [-66, 52, 138],
    lookA: [-18, 22, 42],
    lookB: [4, 34, 8],
  },
  // Shot 8 (26.8 – 31.0s): 水系 — 跟随水从水车岛斗板洒落、沿石拱渡槽流入后方蓄水池、再沿东侧层层瀑布跌入云海
  {
    id: 'water_journey',
    t0: 26.8,
    t1: 31.0,
    fov: 46,
    mode: 'linear',
    posA: [54, 58, -186],
    posB: [84, 38, 36],
    lookA: [0, 46, -218],
    lookB: [38, 18, 14],
  },
  // Shot 9 (31.0 – 34.2s): 废墟岛与断桥 — 中景横移看木板绳索临时接起的断桥、悬吊断石、倾倒石柱与修复脚手架
  {
    id: 'ruins_broken_bridge',
    t0: 31.0,
    t1: 34.2,
    fov: 46,
    mode: 'linear',
    posA: [138, 4, 108],
    posB: [172, 1, 138],
    lookA: [152, -7, 86],
    lookB: [204, -10, 118],
  },
  // Shot 10 (34.2 – 37.2s): 外环道路与灯塔岛 — 远景沿统一白石拱桥与小穹顶门亭推进，灯塔金光扫过云海
  {
    id: 'ring_road_lighthouse',
    t0: 34.2,
    t1: 37.2,
    fov: 45,
    mode: 'linear',
    posA: [208, -6, 222],
    posB: [174, -4, 268],
    lookA: [148, -16, 262],
    lookB: [126, -8, 282],
  },
  // Shot 11 (37.2 – 41.0s): 钟塔岛与悬索桥 — 中景沿钢索悬索桥走向钟塔，大钟敲响、钟锤摆动、惊鸟飞起 (t=37.2s!)
  {
    id: 'suspension_bell_birds',
    t0: 37.2,
    t1: 41.0,
    fov: 46,
    mode: 'linear',
    posA: [124, 15, -72],
    posB: [166, 17, -96],
    lookA: [192, 18, -111],
    lookB: [209, 27, -121],
  },
  // Shot 12 (41.0 – 45.6s): 主殿 1（中后部重头镜）— 沿大台阶缓缓上升，星形广场与两侧雕像掠过，尖拱门廊与玫瑰窗迎面矗立
  {
    id: 'grand_stairs_cathedral',
    t0: 41.0,
    t1: 45.6,
    fov: 46,
    mode: 'slow_after_gate',
    posA: [0, 18.0, 66],
    posB: [-5, 37.0, 29],
    lookA: [0, 38.0, 14],
    lookB: [0, 49.0, -2],
  },
  // Shot 13 (45.6 – 49.0s): 主殿 2（特写上升）— 从铜绿主穹顶的金肋沿开窗尖塔直上塔顶，发光水晶球与四道金色链环充满画面
  {
    id: 'dome_ribs_to_crystal_orb',
    t0: 45.6,
    t1: 49.0,
    fov: 42,
    mode: 'linear',
    posA: [-21, 66, 8],
    posB: [-13, 107, 6],
    lookA: [0, 68, -10],
    lookB: [0, 105.5, -10],
  },
  // Shot 14 (49.0 – 54.0s): 全景 2（史诗环绕收尾）— 绕圣城优雅掠过，桥梁、瀑布彩虹与光柱层层错开，结尾平缓停在完整画面上
  {
    id: 'panorama_finale',
    t0: 49.0,
    t1: 54.0,
    fov: 45,
    mode: 'final_settle',
    orbit: true,
    angA: 0.34,
    angB: -0.17,
    radA: 396,
    radB: 418,
    yA: 118,
    yB: 128,
    lookA: [6, 10, -8],
    lookB: [0, 8, -12],
  },
];

export function evaluateTourCamera(t, camera) {
  const clampedT = clamp(t, 0, TOUR_DURATION);
  let shot = TOUR_SHOTS[TOUR_SHOTS.length - 1];
  for (let i = 0; i < TOUR_SHOTS.length; i++) {
    if (clampedT < TOUR_SHOTS[i].t1 || i === TOUR_SHOTS.length - 1) {
      shot = TOUR_SHOTS[i];
      break;
    }
  }

  const rawU = clamp((clampedT - shot.t0) / Math.max(1e-5, shot.t1 - shot.t0), 0, 1);
  const u = shapeShotProgress(rawU, shot.mode);

  if (camera.fov !== shot.fov) {
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
  }

  if (shot.orbit) {
    const ang = lerp(shot.angA, shot.angB, u);
    const rad = lerp(shot.radA, shot.radB, u);
    const cy = lerp(shot.yA, shot.yB, u);
    camera.position.set(Math.sin(ang) * rad, cy, Math.cos(ang) * rad);
  } else {
    camera.position.set(
      lerp(shot.posA[0], shot.posB[0], u),
      lerp(shot.posA[1], shot.posB[1], u),
      lerp(shot.posA[2], shot.posB[2], u)
    );
  }

  camera.up.set(0, 1, 0);
  camera.lookAt(
    lerp(shot.lookA[0], shot.lookB[0], u),
    lerp(shot.lookA[1], shot.lookB[1], u),
    lerp(shot.lookA[2], shot.lookB[2], u)
  );
  camera.updateMatrixWorld();
}

/**
 * Installs the deterministic `window.videoExport` interface specified in Section 14.3.
 */
export function installVideoExport({
  camera,
  renderer,
  viewpointCtrl,
  setExportModeUI,
  renderAtTime,
  onEndExport,
}) {
  let activeFps = 60;
  let totalFrames = Math.round(TOUR_DURATION * activeFps);
  let exporting = false;

  const api = {
    runs: ['tour'],

    async begin(runId = 'tour', options = {}) {
      if (runId !== 'tour') {
        throw new Error(`Unknown videoExport run "${runId}". Expected "tour".`);
      }
      const fps = Number(options?.fps) > 0 ? Number(options.fps) : 60;
      activeFps = fps;
      totalFrames = Math.max(1, Math.round(TOUR_DURATION * fps));
      exporting = true;

      viewpointCtrl.cancelFlight();
      viewpointCtrl.controls.enabled = false;
      setExportModeUI(true);

      // Position & render initial state at t = 0
      evaluateTourCamera(0, camera);
      renderAtTime(0);
      const gl = renderer.getContext();
      if (gl && typeof gl.finish === 'function') {
        gl.finish();
      }

      return { frames: totalFrames };
    },

    async frame(i) {
      if (!exporting) {
        await api.begin('tour', { fps: activeFps });
      }
      const frameIndex = Math.max(0, Number(i) || 0);
      const t = frameIndex / activeFps;

      evaluateTourCamera(t, camera);
      renderAtTime(t);

      const gl = renderer.getContext();
      if (gl && typeof gl.finish === 'function') {
        gl.finish();
      }
    },

    end() {
      exporting = false;
      setExportModeUI(false);
      viewpointCtrl.controls.enabled = true;
      viewpointCtrl.selectViewpoint(viewpointCtrl.getCurrentIndex(), { immediate: true });
      if (onEndExport) {
        onEndExport();
      }
    },
  };

  window.videoExport = api;
  return {
    api,
    isExporting: () => exporting,
  };
}
