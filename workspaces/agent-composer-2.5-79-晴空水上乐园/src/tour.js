function lerp(a, b, t) {
  return a + (b - a) * t;
}
function lerp3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
function smooth(t) {
  return t;
}

export const TOUR_SHOTS = [
  { dur: 5.0, from: [40, 36, -210], to: [70, 52, 150], t0: [0, 8, -40], t1: [0, 10, -10] },
  { dur: 4.5, from: [130, 70, 90], to: [40, 78, -150], t0: [0, 12, -10], t1: [0, 14, -20] },
  { dur: 4.0, from: [0, 8, 132], to: [0, 7, 96], t0: [0, 6, 100], t1: [0, 4, 20] },
  { dur: 4.0, from: [-8, 2.2, 40], to: [6, 2.4, 8], t0: [0, 1.5, 10], t1: [0, 2, -8] },
  { dur: 4.2, from: [-100, 4, 20], to: [-40, 3.5, -36], t0: [-108, 1, 12], t1: [-20, 2, -34] },
  { dur: 3.6, from: [-18, 36, -70], to: [-4, 28, -78], t0: [-6, 30, -74], t1: [0, 24, -86] },
  { dur: 3.4, from: [14, 50, -72], to: [10, 18, -58], t0: [3, 44, -84], t1: [4, 10, -60] },
  { dur: 3.4, from: [-16, 34, -58], to: [-6, 32, -78], t0: [-8, 30, -68], t1: [-8, 30, -68] },
  { dur: 3.6, from: [-120, 12, -48], to: [-100, 10, -52], t0: [-108, 6, -58], t1: [-108, 5, -58] },
  { dur: 3.8, from: [10, 20, -20], to: [-8, 8, -28], t0: [0, 14, -50], t1: [0, 2, -30] },
  { dur: 3.6, from: [150, 12, -40], to: [120, 8, 10], t0: [132, 10, -50], t1: [110, 3, 20] },
  { dur: 3.6, from: [-100, 10, 118], to: [-128, 12, 96], t0: [-118, 6, 88], t1: [-120, 8, 88] },
  { dur: 3.4, from: [-150, 8, 20], to: [120, 8, 16], t0: [-114, 2, 16], t1: [98, 2, 10] },
  { dur: 4.4, from: [6, 52, -80], to: [10, 50, -84], t0: [0, 10, -10], t1: [0, 6, 0] },
];

export const TOUR_DURATION = TOUR_SHOTS.reduce((s, x) => s + x.dur, 0);

export function tourPose(time) {
  let t = Math.max(0, Math.min(TOUR_DURATION - 1e-4, time));
  for (const shot of TOUR_SHOTS) {
    if (t <= shot.dur) {
      const u = shot.dur <= 0 ? 1 : t / shot.dur;
      const k = smooth(u);
      return {
        pos: lerp3(shot.from, shot.to, k),
        target: lerp3(shot.t0, shot.t1, k),
      };
    }
    t -= shot.dur;
  }
  const last = TOUR_SHOTS[TOUR_SHOTS.length - 1];
  return { pos: last.to, target: last.t1 };
}
