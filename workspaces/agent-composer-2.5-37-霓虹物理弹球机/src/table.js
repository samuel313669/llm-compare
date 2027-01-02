import { segment, oneWaySegment, flipper, createBall } from './physics.js';

export const TABLE_W = 480;
export const TABLE_H = 800;

export function buildTableGeometry() {
  const W = TABLE_W;
  const H = TABLE_H;
  const m = 18;
  const segs = [];

  // Outer walls
  segs.push(segment(m, m, W - m, m, 0.55));
  segs.push(segment(W - m, m, W - m, H - m, 0.48));
  segs.push(segment(m, H - m, W - m, H - m, 0.4));
  segs.push(segment(m, m, m, H - 200, 0.48));

  // Launcher lane (right)
  const laneX = W - 52;
  segs.push(segment(laneX, m, laneX, H - 280, 0.45));
  segs.push(segment(laneX, m, W - m, m + 30, 0.5));
  // Curved top rail approximated
  for (let i = 0; i < 6; i++) {
    const a = Math.PI * 0.5 + (i / 6) * (Math.PI * 0.35);
    const b = Math.PI * 0.5 + ((i + 1) / 6) * (Math.PI * 0.35);
    const r = 70;
    const cx = laneX - 20;
    const cy = m + 90;
    segs.push(
      segment(cx + Math.cos(a) * r, cy + Math.sin(a) * r, cx + Math.cos(b) * r, cy + Math.sin(b) * r, 0.5),
    );
  }
  segs.push(segment(laneX - 5, 155, 200, 155, 0.48));

  // One-way gate into playfield (blocks return to lane)
  segs.push(oneWaySegment(198, 155, laneX - 8, 158, -1, 0, 0.3));

  // Drain walls / bottom funnel
  segs.push(segment(m, H - 200, 140, H - 120, 0.4));
  segs.push(segment(W - 140, H - 120, W - m, H - 200, 0.4));

  // Slingshots (triangles as segments)
  segs.push(segment(55, H - 230, 110, H - 170, 0.65));
  segs.push(segment(110, H - 170, 130, H - 240, 0.65));
  segs.push(segment(W - 55, H - 230, W - 110, H - 170, 0.65));
  segs.push(segment(W - 110, H - 170, W - 130, H - 240, 0.65));

  // Inner guides
  segs.push(segment(160, 280, 160, 420, 0.42));
  segs.push(segment(W - 180, 280, W - 180, 400, 0.42));

  return segs;
}

export function createFlippers() {
  const H = TABLE_H;
  const left = flipper(92, H - 118, 76, -0.18, -0.18, -1.08, 22);
  const right = flipper(TABLE_W - 92, H - 118, 76, Math.PI + 0.18, Math.PI + 0.18, Math.PI + 1.08, 22);
  return [left, right];
}

export function createBumpers() {
  return [
    { x: 240, y: 260, r: 26, baseR: 26, pulse: 0, score: 500 },
    { x: 175, y: 330, r: 22, baseR: 22, pulse: 0, score: 300 },
    { x: 305, y: 330, r: 22, baseR: 22, pulse: 0, score: 300 },
    { x: 240, y: 400, r: 24, baseR: 24, pulse: 0, score: 400 },
  ];
}

export function createRollovers() {
  const y = 175;
  const xs = [205, 240, 275];
  return xs.map((x, i) => ({ x, y, w: 22, h: 8, lit: false, id: i }));
}

export function createDropTargets() {
  const xs = [70, 100, 130];
  return xs.map((x, i) => ({ x, y: 340, w: 18, h: 28, down: false, id: i }));
}

export function launcherBallSpawn() {
  return createBall(TABLE_W - 32, TABLE_H - 295);
}

export const LAUNCHER = {
  minY: TABLE_H - 360,
  maxY: TABLE_H - 268,
  maxPower: 3400,
};