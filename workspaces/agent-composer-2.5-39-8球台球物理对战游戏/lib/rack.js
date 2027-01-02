import { BALL_DIAMETER, footSpot, headSpot } from './table.js';
import { createBall } from './physics.js';

/**
 * Standard 8-ball triangle: 8 on row-2 center, bottom corners one solid one stripe.
 * Rows: 1,2,3,4,5 balls (15 total). Apex toward foot (bottom).
 */
const RACK_LAYOUT = [
  [1],
  [9, 2],
  [3, 8, 4],
  [5, 10, 11, 6],
  [7, 12, 13, 14, 15],
];

export function rackBallIds() {
  const ids = [];
  for (const row of RACK_LAYOUT) ids.push(...row);
  return ids;
}

export function createRackedBalls() {
  const spot = footSpot();
  const balls = [];
  const rowGapY = BALL_DIAMETER * 0.8660254;
  let rowIndex = 0;
  for (const row of RACK_LAYOUT) {
    const rowY = spot.y + rowIndex * rowGapY;
    const rowWidth = (row.length - 1) * BALL_DIAMETER;
    const startX = spot.x - rowWidth / 2;
    row.forEach((id, col) => {
      const x = startX + col * BALL_DIAMETER;
      balls.push(createBall(id, x, rowY));
    });
    rowIndex++;
  }
  return balls;
}

export function createCueBall() {
  const s = headSpot();
  return createBall(0, s.x, s.y);
}

export function createFullSet() {
  return [createCueBall(), ...createRackedBalls()];
}

/** Bottom row corner ids (foot of triangle). */
export function rackCornerIds() {
  const last = RACK_LAYOUT[RACK_LAYOUT.length - 1];
  return { left: last[0], right: last[last.length - 1] };
}