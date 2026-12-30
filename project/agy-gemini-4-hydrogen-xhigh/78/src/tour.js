import * as THREE from 'three';

/**
 * 56-second (<= 60s), 14-shot deterministic camera tour covering every required zone:
 * - Opening starts already in motion (rising through clouds)
 * - Steady primary motion inside each shot, varied scale/direction across cuts
 * - Ends smoothly resting on the full Sanctuary & Outer Ring Panorama
 */
export const TOUR_DURATION = 56.0;

function smoothstep(a, b, x) {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

const SHOTS = [
  // 1. 远景·穿云初现 (0.0 -> 5.5s): starts moving upward out of cloud sea
  {
    start: 0.0,
    end: 5.5,
    p0: [42, -32, 305],
    p1: [26, 46, 285],
    t0: [0, -12, 0],
    t1: [0, 8, 0],
    mode: 'linear',
  },
  // 2. 中景·岛底晶簇、锚链与守护神像 (5.5 -> 9.5s): smooth upward glide along front cliff
  {
    start: 5.5,
    end: 9.5,
    p0: [28, -56, 96],
    p1: [11, -9, 86],
    t0: [0, -48, 8],
    t1: [0, -11, 34],
    mode: 'easeOutEnd',
  },
  // 3. 中景·主城门与下城集市 (9.5 -> 13.5s): push straight through Main Gate arch toward colorful market
  {
    start: 9.5,
    end: 13.5,
    p0: [0, 5.2, 68],
    p1: [-11, 9.5, 36],
    t0: [-2, 4.0, 40],
    t1: [-18.5, 2.5, 33.5],
    mode: 'linear',
  },
  // 4. 中景·学院庭院、钟楼与吹风旗帜 (13.5 -> 17.0s): lateral truck past Academy cloister & Lower Bell Tower during wind gust
  {
    start: 13.5,
    end: 17.0,
    p0: [-26, 15.5, 30],
    p1: [8, 17.5, 34],
    t0: [-26, 8.5, 2],
    t1: [-20, 12.0, 10],
    mode: 'linear',
  },
  // 5. 中景·大台阶与主殿玫瑰窗门廊 (17.0 -> 21.0s): ascending flight up Grand Staircase past flanking statues
  {
    start: 17.0,
    end: 21.0,
    p0: [0, 8.5, 37],
    p1: [0, 24.5, 16],
    t0: [0, 16.0, 6],
    t1: [0, 26.5, -2],
    mode: 'linear',
  },
  // 6. 特写·金肋穹顶、尖塔与交错金环水晶球 (21.0 -> 25.0s): unobstructed close climb framing golden dome ribs & orbiting chain rings
  {
    start: 21.0,
    end: 25.0,
    p0: [28, 38, 10],
    p1: [16, 70, 6],
    t0: [0, 46, -10],
    t1: [0, 68, -10],
    mode: 'linear',
  },
  // 7. 中景·水车岛与石拱渡槽 (25.0 -> 29.0s): follow water from turning waterwheel along aqueduct toward Sanctuary reservoir
  {
    start: 25.0,
    end: 29.0,
    p0: [-34, 34, -126],
    p1: [-20, 28, -62],
    t0: [-15, 24, -108],
    t1: [-4, 19, -36],
    mode: 'linear',
  },
  // 8. 中景·层层瀑布泻入云海彩虹 (29.0 -> 32.5s): follow terrace cascade & cliff waterfall down into mist & rainbow
  {
    start: 29.0,
    end: 32.5,
    p0: [44, 14, 24],
    p1: [52, -22, 66],
    t0: [22, 2, 24],
    t1: [24, -42, 46],
    mode: 'linear',
  },
  // 9. 中景·飞艇港岛与吊臂装卸 (32.5 -> 36.5s): lateral glide framing full swaying airship, mooring tower & hoisting crane
  {
    start: 32.5,
    end: 36.5,
    p0: [-156, 22, 104],
    p1: [-102, 19, 96],
    t0: [-116, 7, 62],
    t1: [-106, 7, 54],
    mode: 'linear',
  },
  // 10. 中景·修道院与单跨石拱桥 (36.5 -> 40.0s): glide over terraced vineyards & cloister well toward arch bridge
  {
    start: 36.5,
    end: 40.0,
    p0: [-64, 12, -94],
    p1: [-74, 11, -54],
    t0: [-90, -4, -56],
    t1: [-64, -3, -38],
    mode: 'linear',
  },
  // 11. 中景·悬索桥与钟塔鸣响惊鸟 (40.0 -> 44.0s): sweep along catenary suspension bridge framing full Bell Tower & startled birds
  {
    start: 40.0,
    end: 44.0,
    p0: [62, 14, -8],
    p1: [118, 21, -14],
    t0: [80, 10, -40],
    t1: [96, 15, -50],
    mode: 'linear',
  },
  // 12. 中景·废墟神殿与临时木板断桥 (44.0 -> 47.5s): skim past collapsed stone bridge plank repair to ruined temple & scaffolding
  {
    start: 44.0,
    end: 47.5,
    p0: [64, 0, 32],
    p1: [114, 6, 76],
    t0: [82, -8, 48],
    t1: [92, -6, 53],
    mode: 'linear',
  },
  // 13. 远景·灯塔光束与外环白石拱桥 (47.5 -> 51.5s): wide sweeping arc outside Lighthouse & Outer Ring Road
  {
    start: 47.5,
    end: 51.5,
    p0: [104, 8, 178],
    p1: [16, 38, 205],
    t0: [64, -6, 134],
    t1: [0, -8, 80],
    mode: 'linear',
  },
  // 14. 远景·云影掠城终章全景 (51.5 -> 56.0s): grand pull-back watching cloud shadow clear off Sanctuary into full golden panorama
  {
    start: 51.5,
    end: 56.0,
    p0: [20, 82, 265],
    p1: [34, 132, 345],
    t0: [0, 8, 4],
    t1: [0, -8, 12],
    mode: 'settleEnd',
  },
];

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _t0 = new THREE.Vector3();
const _t1 = new THREE.Vector3();

export function applyTourCamera(t, camera) {
  const clamped = THREE.MathUtils.clamp(t, 0, TOUR_DURATION);
  let shot = SHOTS[SHOTS.length - 1];
  for (let i = 0; i < SHOTS.length; i++) {
    if (clamped <= SHOTS[i].end || i === SHOTS.length - 1) {
      shot = SHOTS[i];
      break;
    }
  }

  let u = (clamped - shot.start) / (shot.end - shot.start);
  u = THREE.MathUtils.clamp(u, 0, 1);

  if (shot.mode === 'easeOutEnd') {
    u = u < 0.72 ? u : 0.72 + (1 - Math.pow(1 - (u - 0.72) / 0.28, 2.2)) * 0.28;
  } else if (shot.mode === 'settleEnd') {
    u = 1 - Math.pow(1 - u, 2.4);
  }

  _p0.set(...shot.p0);
  _p1.set(...shot.p1);
  _t0.set(...shot.t0);
  _t1.set(...shot.t1);

  camera.position.lerpVectors(_p0, _p1, u);
  camera.lookAt(_t0.lerp(_t1, u));

  // Keep camera level & crisp
  camera.up.set(0, 1, 0);
}
