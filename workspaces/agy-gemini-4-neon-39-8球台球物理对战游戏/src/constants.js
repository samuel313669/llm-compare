// ============================================================================
// Pro 8-Ball Pool — Constants, Table Geometry & Standard Break Rack
// ============================================================================

const TABLE = (() => {
  const PLAY_W = 1000;
  const PLAY_H = 500;
  const RAIL_W = 72;
  const CHUTE_EXTRA_H = 0; // Ball drop chutes integrated sleekly into rail & HUD tray

  const CANVAS_W = PLAY_W + RAIL_W * 2; // 1144
  const CANVAS_H = PLAY_H + RAIL_W * 2 + CHUTE_EXTRA_H; // 644

  const PLAY_LEFT = RAIL_W;
  const PLAY_RIGHT = RAIL_W + PLAY_W;
  const PLAY_TOP = RAIL_W;
  const PLAY_BOTTOM = RAIL_W + PLAY_H;
  const MID_X = PLAY_LEFT + PLAY_W / 2;
  const MID_Y = PLAY_TOP + PLAY_H / 2;

  const BALL_RADIUS = 14.5;

  // Pocket mouth openings along the cushion nose lines
  const CORNER_GAP = 33; // Corner mouth along each edge (diagonal mouth ~46.7px = 1.61x ball diam)
  const SIDE_GAP = 27.5; // Side pocket half-width (55px = 1.90x ball diam)

  // 6 Pockets: centers slightly recessed into the cushions for realistic throat entry
  const POCKETS = [
    { id: 0, name: 'top-left',     kind: 'corner', x: PLAY_LEFT - 5,  y: PLAY_TOP - 5,    visualR: 26,   captureR: 25.5 },
    { id: 1, name: 'top-mid',      kind: 'side',   x: MID_X,          y: PLAY_TOP - 11,   visualR: 24,   captureR: 23.5 },
    { id: 2, name: 'top-right',    kind: 'corner', x: PLAY_RIGHT + 5, y: PLAY_TOP - 5,    visualR: 26,   captureR: 25.5 },
    { id: 3, name: 'bottom-left',  kind: 'corner', x: PLAY_LEFT - 5,  y: PLAY_BOTTOM + 5, visualR: 26,   captureR: 25.5 },
    { id: 4, name: 'bottom-mid',   kind: 'side',   x: MID_X,          y: PLAY_BOTTOM + 11,visualR: 24,   captureR: 23.5 },
    { id: 5, name: 'bottom-right', kind: 'corner', x: PLAY_RIGHT + 5, y: PLAY_BOTTOM + 5, visualR: 26,   captureR: 25.5 },
  ];

  // Cushion nose line segments (6 main rails) + angled pocket jaw cheeks (12 throat walls)
  // Each segment has endpoints (x1, y1) -> (x2, y2) and inward normal (nx, ny) pointing toward felt.
  const CORNER_BACK = 26;
  const SIDE_BACK = 24;
  const SIDE_THROAT = 19;

  function makeSeg(x1, y1, x2, y2, isJaw) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy) || 1;
    return { x1, y1, x2, y2, dx, dy, len, isJaw: !!isJaw };
  }

  const CUSHION_SEGMENTS = [
    // 6 main cushion rails
    makeSeg(PLAY_LEFT + CORNER_GAP, PLAY_TOP, MID_X - SIDE_GAP, PLAY_TOP, false),         // Top-Left rail
    makeSeg(MID_X + SIDE_GAP, PLAY_TOP, PLAY_RIGHT - CORNER_GAP, PLAY_TOP, false),        // Top-Right rail
    makeSeg(PLAY_LEFT + CORNER_GAP, PLAY_BOTTOM, MID_X - SIDE_GAP, PLAY_BOTTOM, false),   // Bottom-Left rail
    makeSeg(MID_X + SIDE_GAP, PLAY_BOTTOM, PLAY_RIGHT - CORNER_GAP, PLAY_BOTTOM, false),  // Bottom-Right rail
    makeSeg(PLAY_LEFT, PLAY_TOP + CORNER_GAP, PLAY_LEFT, PLAY_BOTTOM - CORNER_GAP, false),// Left rail
    makeSeg(PLAY_RIGHT, PLAY_TOP + CORNER_GAP, PLAY_RIGHT, PLAY_BOTTOM - CORNER_GAP, false), // Right rail

    // 12 pocket jaw cheek segments funneling balls cleanly into pocket capture zones
    // Top-Left corner jaws
    makeSeg(PLAY_LEFT + CORNER_GAP, PLAY_TOP, PLAY_LEFT + 11, PLAY_TOP - CORNER_BACK, true),
    makeSeg(PLAY_LEFT, PLAY_TOP + CORNER_GAP, PLAY_LEFT - CORNER_BACK, PLAY_TOP + 11, true),
    // Top-Right corner jaws
    makeSeg(PLAY_RIGHT - CORNER_GAP, PLAY_TOP, PLAY_RIGHT - 11, PLAY_TOP - CORNER_BACK, true),
    makeSeg(PLAY_RIGHT, PLAY_TOP + CORNER_GAP, PLAY_RIGHT + CORNER_BACK, PLAY_TOP + 11, true),
    // Bottom-Left corner jaws
    makeSeg(PLAY_LEFT + CORNER_GAP, PLAY_BOTTOM, PLAY_LEFT + 11, PLAY_BOTTOM + CORNER_BACK, true),
    makeSeg(PLAY_LEFT, PLAY_BOTTOM - CORNER_GAP, PLAY_LEFT - CORNER_BACK, PLAY_BOTTOM - 11, true),
    // Bottom-Right corner jaws
    makeSeg(PLAY_RIGHT - CORNER_GAP, PLAY_BOTTOM, PLAY_RIGHT - 11, PLAY_BOTTOM + CORNER_BACK, true),
    makeSeg(PLAY_RIGHT, PLAY_BOTTOM - CORNER_GAP, PLAY_RIGHT + CORNER_BACK, PLAY_BOTTOM - 11, true),
    // Top-Mid side pocket jaws
    makeSeg(MID_X - SIDE_GAP, PLAY_TOP, MID_X - SIDE_THROAT, PLAY_TOP - SIDE_BACK, true),
    makeSeg(MID_X + SIDE_GAP, PLAY_TOP, MID_X + SIDE_THROAT, PLAY_TOP - SIDE_BACK, true),
    // Bottom-Mid side pocket jaws
    makeSeg(MID_X - SIDE_GAP, PLAY_BOTTOM, MID_X - SIDE_THROAT, PLAY_BOTTOM + SIDE_BACK, true),
    makeSeg(MID_X + SIDE_GAP, PLAY_BOTTOM, MID_X + SIDE_THROAT, PLAY_BOTTOM + SIDE_BACK, true),
  ];

  // Cushion jaw knuckle points (the 12 transitions between main rail and pocket jaw)
  const JAW_POINTS = [
    { x: PLAY_LEFT + CORNER_GAP, y: PLAY_TOP },
    { x: MID_X - SIDE_GAP, y: PLAY_TOP },
    { x: MID_X + SIDE_GAP, y: PLAY_TOP },
    { x: PLAY_RIGHT - CORNER_GAP, y: PLAY_TOP },
    { x: PLAY_LEFT + CORNER_GAP, y: PLAY_BOTTOM },
    { x: MID_X - SIDE_GAP, y: PLAY_BOTTOM },
    { x: MID_X + SIDE_GAP, y: PLAY_BOTTOM },
    { x: PLAY_RIGHT - CORNER_GAP, y: PLAY_BOTTOM },
    { x: PLAY_LEFT, y: PLAY_TOP + CORNER_GAP },
    { x: PLAY_LEFT, y: PLAY_BOTTOM - CORNER_GAP },
    { x: PLAY_RIGHT, y: PLAY_TOP + CORNER_GAP },
    { x: PLAY_RIGHT, y: PLAY_BOTTOM - CORNER_GAP },
  ];

  const HEAD_STRING_X = PLAY_LEFT + PLAY_W * 0.25;
  const HEAD_SPOT = { x: HEAD_STRING_X, y: MID_Y };
  const FOOT_SPOT = { x: PLAY_LEFT + PLAY_W * 0.74, y: MID_Y };

  // Diamond sight positions along the 4 wooden rails (standard 8-ball 3 per half)
  const DIAMONDS = [];
  for (let i = 1; i <= 7; i++) {
    if (i === 4) continue; // skip middle pocket
    const x = PLAY_LEFT + (PLAY_W * i) / 8;
    DIAMONDS.push({ x, y: PLAY_TOP - RAIL_W * 0.52 });
    DIAMONDS.push({ x, y: PLAY_BOTTOM + RAIL_W * 0.52 });
  }
  for (let j = 1; j <= 3; j++) {
    const y = PLAY_TOP + (PLAY_H * j) / 4;
    DIAMONDS.push({ x: PLAY_LEFT - RAIL_W * 0.52, y });
    DIAMONDS.push({ x: PLAY_RIGHT + RAIL_W * 0.52, y });
  }

  return {
    PLAY_W,
    PLAY_H,
    RAIL_W,
    CANVAS_W,
    CANVAS_H,
    PLAY_LEFT,
    PLAY_RIGHT,
    PLAY_TOP,
    PLAY_BOTTOM,
    MID_X,
    MID_Y,
    BALL_RADIUS,
    CORNER_GAP,
    SIDE_GAP,
    POCKETS,
    CUSHION_SEGMENTS,
    JAW_POINTS,
    HEAD_STRING_X,
    HEAD_SPOT,
    FOOT_SPOT,
    DIAMONDS,
  };
})();

const PHYSICS_CONFIG = {
  FIXED_DT: 1 / 60,
  BASE_SUBSTEPS: 12,          // >= 8 sub-steps/frame, dynamically boosted for extreme speeds
  MAX_SUBSTEPS: 32,
  MAX_BALL_SPEED: 1580,       // px/s at 100% power break
  MIN_SHOT_SPEED: 85,         // px/s at minimum valid pull
  RESTITUTION_BALL: 0.992,    // near-ideal 2D elastic collision (crisp energy transfer)
  RESTITUTION_CUSHION: 0.79,  // lively rubber rail bounce
  RESTITUTION_JAW: 0.72,      // pocket jaw knuckle bounce
  COULOMB_DECEL: 115,         // constant felt rolling deceleration (px/s^2)
  VISCOUS_DRAG: 0.44,         // gentle speed-proportional sliding/air drag (1/s)
  STOP_SPEED: 7.0,            // crisp static-friction stop threshold (px/s)
  POCKET_DROP_DURATION: 0.28, // seconds to smoothly shrink and spiral into pocket
};

const BALL_SPECS = [
  { id: 0,  type: 'cue',    color: '#f8f5ec', dark: '#d6cfc0', label: ''   },
  { id: 1,  type: 'solid',  color: '#f4c11a', dark: '#b38105', label: '1'  },
  { id: 2,  type: 'solid',  color: '#1b5cc4', dark: '#0d3175', label: '2'  },
  { id: 3,  type: 'solid',  color: '#d92828', dark: '#881111', label: '3'  },
  { id: 4,  type: 'solid',  color: '#5d2b8f', dark: '#341257', label: '4'  },
  { id: 5,  type: 'solid',  color: '#ee6a1b', dark: '#9e3906', label: '5'  },
  { id: 6,  type: 'solid',  color: '#137b4b', dark: '#084629', label: '6'  },
  { id: 7,  type: 'solid',  color: '#821c24', dark: '#4a0b10', label: '7'  },
  { id: 8,  type: 'eight',  color: '#1b1c22', dark: '#050507', label: '8'  },
  { id: 9,  type: 'stripe', color: '#f4c11a', dark: '#b38105', label: '9'  },
  { id: 10, type: 'stripe', color: '#1b5cc4', dark: '#0d3175', label: '10' },
  { id: 11, type: 'stripe', color: '#d92828', dark: '#881111', label: '11' },
  { id: 12, type: 'stripe', color: '#5d2b8f', dark: '#341257', label: '12' },
  { id: 13, type: 'stripe', color: '#ee6a1b', dark: '#9e3906', label: '13' },
  { id: 14, type: 'stripe', color: '#137b4b', dark: '#084629', label: '14' },
  { id: 15, type: 'stripe', color: '#821c24', dark: '#4a0b10', label: '15' },
];

function createBall(spec, x, y, stripeAngle) {
  return {
    id: spec.id,
    type: spec.type,
    color: spec.color,
    dark: spec.dark,
    label: spec.label,
    x,
    y,
    vx: 0,
    vy: 0,
    r: TABLE.BALL_RADIUS,
    state: 'active', // 'active' | 'pocketing' | 'pocketed'
    pocketId: null,
    pocketProgress: 0,
    pocketStartX: 0,
    pocketStartY: 0,
    scale: 1,
    // Visual roll state for crisp readable numbers + smooth stripe rotation
    stripeAngle: stripeAngle !== undefined ? stripeAngle : ((spec.id * 0.73) % (Math.PI * 2)),
    rollOffsetX: 0,
    rollOffsetY: 0,
  };
}

function shuffleArray(arr, rng) {
  const rand = rng || Math.random;
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Creates a regulation 8-ball break rack:
 * - Cue ball (0) at head spot
 * - 15 object balls in tight 5-row equilateral triangle at foot spot
 * - 8-ball strictly in center (col 2, row 1 -> index 4)
 * - Base corners (col 4, row 0 -> index 10; col 4, row 4 -> index 14) strictly one Solid and one Stripe
 * - Apex (col 0, row 0 -> index 0) is ball 1 (or a solid)
 */
function createRackBalls(rng) {
  const rand = rng || Math.random;
  const solids = shuffleArray([2, 3, 4, 5, 6, 7], rand);
  const stripes = shuffleArray([9, 10, 11, 12, 13, 14, 15], rand);

  // Pick one solid and one stripe for the two base corners
  const cornerSolid = solids.pop();
  const cornerStripe = stripes.pop();
  const swapCorners = rand() < 0.5;
  const topCornerId = swapCorners ? cornerStripe : cornerSolid;
  const bottomCornerId = swapCorners ? cornerSolid : cornerStripe;

  // Remaining 11 balls (5 solids + 6 stripes) shuffled for interior spots
  const remaining = shuffleArray([...solids, ...stripes], rand);

  // 15 triangle slots indexed col-by-col:
  // col 0: [0]
  // col 1: [1, 2]
  // col 2: [3, 4(8-BALL), 5]
  // col 3: [6, 7, 8, 9]
  // col 4: [10(CORNER A), 11, 12, 13, 14(CORNER B)]
  const slotIds = new Array(15);
  slotIds[0] = 1; // Classic 1-ball at apex
  slotIds[4] = 8; // Black 8 strictly in triangle center
  slotIds[10] = topCornerId;
  slotIds[14] = bottomCornerId;

  let remIdx = 0;
  for (let i = 0; i < 15; i++) {
    if (slotIds[i] === undefined) {
      slotIds[i] = remaining[remIdx++];
    }
  }

  const balls = [];
  // Cue ball
  balls.push(createBall(BALL_SPECS[0], TABLE.HEAD_SPOT.x, TABLE.HEAD_SPOT.y, 0));

  // Tight equilateral triangle spacing with tiny 0.25px clearance to prevent float overlap
  const R = TABLE.BALL_RADIUS;
  const spacing = R * 2 + 0.25;
  const colDx = spacing * Math.sqrt(3) / 2;
  const rowDy = spacing;

  let slot = 0;
  for (let col = 0; col < 5; col++) {
    const count = col + 1;
    const x = TABLE.FOOT_SPOT.x + col * colDx;
    const startY = TABLE.FOOT_SPOT.y - ((count - 1) * rowDy) / 2;
    for (let row = 0; row < count; row++) {
      const y = startY + row * rowDy;
      const id = slotIds[slot++];
      const spec = BALL_SPECS[id];
      const angle = ((col * 0.8 + row * 1.15 + id * 0.4) % (Math.PI * 2));
      balls.push(createBall(spec, x, y, angle));
    }
  }

  // Sort by ball id (0..15) so balls[id] always maps cleanly to ball with that id
  balls.sort((a, b) => a.id - b.id);
  return balls;
}
