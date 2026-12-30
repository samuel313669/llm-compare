/** Table geometry in table-space (inner playfield). */

export const BALL_RADIUS = 11;
export const BALL_DIAMETER = BALL_RADIUS * 2;

/** Standard 8-ball rack positions (foot spot triangle). */
export const TABLE = {
  innerLeft: 40,
  innerTop: 40,
  innerWidth: 720,
  innerHeight: 360,
  pocketRadius: 18,
  /** Cushion restitution */
  cushionRestitution: 0.85,
  /** Pocket capture: center past this inset from pocket center along entry */
  pocketCaptureDist: 10,
};

export function innerBounds() {
  const { innerLeft, innerTop, innerWidth, innerHeight } = TABLE;
  return {
    left: innerLeft,
    top: innerTop,
    right: innerLeft + innerWidth,
    bottom: innerTop + innerHeight,
  };
}

/** Six pocket centers (corners + mid sides). */
export function pocketCenters() {
  const b = innerBounds();
  const mx = (b.left + b.right) / 2;
  const my = (b.top + b.bottom) / 2;
  return [
    { x: b.left, y: b.top },
    { x: mx, y: b.top },
    { x: b.right, y: b.top },
    { x: b.left, y: b.bottom },
    { x: mx, y: b.bottom },
    { x: b.right, y: b.bottom },
  ];
}

/** Foot spot (rack apex away from breaker — bottom center area). */
export function footSpot() {
  const b = innerBounds();
  return { x: (b.left + b.right) / 2, y: b.bottom - 80 };
}

/** Head spot for cue ball */
export function headSpot() {
  const b = innerBounds();
  return { x: (b.left + b.right) / 2, y: b.top + 80 };
}