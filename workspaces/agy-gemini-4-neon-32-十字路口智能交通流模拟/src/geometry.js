// ============================================================================
// Module 1: Geometry, Lanes, Bezier Paths & Coordinate System
// Pure deterministic math for a 960x960 top-down 4-way intersection
// Right-hand traffic, 2 incoming + 2 outgoing lanes per arm (bidirectional 4-lane)
// ============================================================================
(function (global) {
  'use strict';

  const WORLD_SIZE = 960;
  const CX = 480;
  const CY = 480;

  const LANE_W = 44;            // Width of each lane (px)
  const MEDIAN_W = 6;           // Double yellow center line total width (px)
  const ROAD_HALF = MEDIAN_W / 2 + LANE_W * 2; // 91 px
  const CURB_R = 34;            // Rounded corner curb fillet radius (px)
  const SIDEWALK_W = 24;        // Sidewalk border width around grass parks (px)

  const CROSSWALK_IN = 122;     // Inner edge of crosswalk from center (clear of curb fillet 91+34=125 tangent)
  const CROSSWALK_OUT = 152;    // Outer edge of crosswalk from center (30px wide zebra stripes)
  const STOP_LINE_DIST = 164;   // Stop line distance from intersection center (px)
  const SPAWN_MARGIN = 70;      // Spawn/despawn distance outside canvas edges (px)

  // Lane centerline offsets from road center CX / CY
  const INNER_OFF = MEDIAN_W / 2 + LANE_W * 0.5; // 25 px (Left-turn / inner outgoing)
  const OUTER_OFF = MEDIAN_W / 2 + LANE_W * 1.5; // 69 px (Straight-Right / outer outgoing)

  // Wait: let's double-check opposing left-turn clearance with INNER_OFF = 25!
  // For W->N: P0=(480 - D, 480 + 25), P1=(480 + 25, 480 + 25), P2=(480 + 25, 480 - D)
  // At t=0.5: x+y-960 = 2*25 - 0.5*(D + 25) = 37.5 - 0.5*D.
  // With D = 152 (starts/ends cleanly at crosswalk outer edge, inside stop line 164):
  // x+y-960 = 37.5 - 76 = -38.5 -> min perpendicular distance between W->N and E->S = 77 / sqrt(2) = 54.45 px!
  // And at intersection entry x = 480 - 91 = 389 (t ~ 0.20):
  // y(0.20) = 480 + 25 - 0.04*(152+25) = 505 - 7.08 = 497.92 -> 14.92px from median edge (483), > 11px half bus width!
  const LEFT_TURN_D = 152;
  // For right turn: starts/ends at R_TURN_D = 126 (right at curb fillet tangent 91+34=125)
  // P0=(480-126, 480+69)=(354, 549), P1=(411, 549), P2=(411, 606)
  // Midpoint M = (396.75, 563.25). Curb arc center = (389-34, 571+34) = (355, 605).
  // Dist(M, arcCenter) = sqrt(41.75^2 + 41.75^2) = 59.04 px. Clearance from curb (R=34) = 25.04 px!
  const RIGHT_TURN_D = 126;

  // Approach directions: where vehicles COME FROM
  // 'W': from West heading East (+x)
  // 'E': from East heading West (-x)
  // 'N': from North heading South (+y)
  // 'S': from South heading North (-y)
  const APPROACHES = ['W', 'E', 'N', 'S'];

  // Phase IDs (strictly conflict-free)
  const PHASES = [
    {
      id: 0,
      key: 'EW_SR',
      name: '东西直行/右转',
      shortName: '东西直右',
      lanes: ['W_SR', 'E_SR'],
      movements: ['W_straight', 'W_right', 'E_straight', 'E_right'],
      defaultGreen: 16
    },
    {
      id: 1,
      key: 'EW_LEFT',
      name: '东西左转',
      shortName: '东西左转',
      lanes: ['W_L', 'E_L'],
      movements: ['W_left', 'E_left'],
      defaultGreen: 10
    },
    {
      id: 2,
      key: 'NS_SR',
      name: '南北直行/右转',
      shortName: '南北直右',
      lanes: ['N_SR', 'S_SR'],
      movements: ['N_straight', 'N_right', 'S_straight', 'S_right'],
      defaultGreen: 16
    },
    {
      id: 3,
      key: 'NS_LEFT',
      name: '南北左转',
      shortName: '南北左转',
      lanes: ['N_L', 'S_L'],
      movements: ['N_left', 'S_left'],
      defaultGreen: 10
    }
  ];

  // Incoming lanes definition
  const INCOMING_LANES = {
    W_SR: { id: 'W_SR', approach: 'W', type: 'SR', phaseId: 0, start: { x: -SPAWN_MARGIN, y: CY + OUTER_OFF }, stop: { x: CX - STOP_LINE_DIST, y: CY + OUTER_OFF }, dir: { x: 1, y: 0 }, angle: 0 },
    W_L:  { id: 'W_L',  approach: 'W', type: 'L',  phaseId: 1, start: { x: -SPAWN_MARGIN, y: CY + INNER_OFF }, stop: { x: CX - STOP_LINE_DIST, y: CY + INNER_OFF }, dir: { x: 1, y: 0 }, angle: 0 },
    E_SR: { id: 'E_SR', approach: 'E', type: 'SR', phaseId: 0, start: { x: WORLD_SIZE + SPAWN_MARGIN, y: CY - OUTER_OFF }, stop: { x: CX + STOP_LINE_DIST, y: CY - OUTER_OFF }, dir: { x: -1, y: 0 }, angle: Math.PI },
    E_L:  { id: 'E_L',  approach: 'E', type: 'L',  phaseId: 1, start: { x: WORLD_SIZE + SPAWN_MARGIN, y: CY - INNER_OFF }, stop: { x: CX + STOP_LINE_DIST, y: CY - INNER_OFF }, dir: { x: -1, y: 0 }, angle: Math.PI },
    N_SR: { id: 'N_SR', approach: 'N', type: 'SR', phaseId: 2, start: { x: CX - OUTER_OFF, y: -SPAWN_MARGIN }, stop: { x: CX - OUTER_OFF, y: CY - STOP_LINE_DIST }, dir: { x: 0, y: 1 }, angle: Math.PI / 2 },
    N_L:  { id: 'N_L',  approach: 'N', type: 'L',  phaseId: 3, start: { x: CX - INNER_OFF, y: -SPAWN_MARGIN }, stop: { x: CX - INNER_OFF, y: CY - STOP_LINE_DIST }, dir: { x: 0, y: 1 }, angle: Math.PI / 2 },
    S_SR: { id: 'S_SR', approach: 'S', type: 'SR', phaseId: 2, start: { x: CX + OUTER_OFF, y: WORLD_SIZE + SPAWN_MARGIN }, stop: { x: CX + OUTER_OFF, y: CY + STOP_LINE_DIST }, dir: { x: 0, y: -1 }, angle: -Math.PI / 2 },
    S_L:  { id: 'S_L',  approach: 'S', type: 'L',  phaseId: 3, start: { x: CX + INNER_OFF, y: WORLD_SIZE + SPAWN_MARGIN }, stop: { x: CX + INNER_OFF, y: CY + STOP_LINE_DIST }, dir: { x: 0, y: -1 }, angle: -Math.PI / 2 }
  };

  // Outgoing lanes definition (used for cross-phase merge car-following)
  const OUTGOING_LANES = {
    E_OUT_OUTER: { id: 'E_OUT_OUTER', start: { x: CX + STOP_LINE_DIST, y: CY + OUTER_OFF }, end: { x: WORLD_SIZE + SPAWN_MARGIN, y: CY + OUTER_OFF }, dir: { x: 1, y: 0 } },
    E_OUT_INNER: { id: 'E_OUT_INNER', start: { x: CX + STOP_LINE_DIST, y: CY + INNER_OFF }, end: { x: WORLD_SIZE + SPAWN_MARGIN, y: CY + INNER_OFF }, dir: { x: 1, y: 0 } },
    W_OUT_OUTER: { id: 'W_OUT_OUTER', start: { x: CX - STOP_LINE_DIST, y: CY - OUTER_OFF }, end: { x: -SPAWN_MARGIN, y: CY - OUTER_OFF }, dir: { x: -1, y: 0 } },
    W_OUT_INNER: { id: 'W_OUT_INNER', start: { x: CX - STOP_LINE_DIST, y: CY - INNER_OFF }, end: { x: -SPAWN_MARGIN, y: CY - INNER_OFF }, dir: { x: -1, y: 0 } },
    S_OUT_OUTER: { id: 'S_OUT_OUTER', start: { x: CX - OUTER_OFF, y: CY + STOP_LINE_DIST }, end: { x: CX - OUTER_OFF, y: WORLD_SIZE + SPAWN_MARGIN }, dir: { x: 0, y: 1 } },
    S_OUT_INNER: { id: 'S_OUT_INNER', start: { x: CX - INNER_OFF, y: CY + STOP_LINE_DIST }, end: { x: CX - INNER_OFF, y: WORLD_SIZE + SPAWN_MARGIN }, dir: { x: 0, y: 1 } },
    N_OUT_OUTER: { id: 'N_OUT_OUTER', start: { x: CX + OUTER_OFF, y: CY - STOP_LINE_DIST }, end: { x: CX + OUTER_OFF, y: -SPAWN_MARGIN }, dir: { x: 0, y: -1 } },
    N_OUT_INNER: { id: 'N_OUT_INNER', start: { x: CX + INNER_OFF, y: CY - STOP_LINE_DIST }, end: { x: CX + INNER_OFF, y: -SPAWN_MARGIN }, dir: { x: 0, y: -1 } }
  };

  // Quadratic Bezier evaluation
  function quadBezier(p0, p1, p2, t) {
    const u = 1 - t;
    const x = u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x;
    const y = u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y;
    const dx = 2 * u * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
    const dy = 2 * u * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
    return { x, y, angle: Math.atan2(dy, dx) };
  }

  // Build an arc-length-parameterized polyline from segments (line or quadBezier)
  function buildPath(meta, segments) {
    const samples = [];
    let cumS = 0;

    function pushPoint(x, y, angle) {
      if (samples.length > 0) {
        const prev = samples[samples.length - 1];
        const ds = Math.hypot(x - prev.x, y - prev.y);
        if (ds < 1e-6) return;
        cumS += ds;
      }
      samples.push({ s: cumS, x, y, angle });
    }

    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      if (seg.type === 'line') {
        const len = Math.hypot(seg.p1.x - seg.p0.x, seg.p1.y - seg.p0.y);
        const angle = Math.atan2(seg.p1.y - seg.p0.y, seg.p1.x - seg.p0.x);
        const steps = Math.max(2, Math.ceil(len / 8));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          pushPoint(
            seg.p0.x + (seg.p1.x - seg.p0.x) * t,
            seg.p0.y + (seg.p1.y - seg.p0.y) * t,
            angle
          );
        }
      } else if (seg.type === 'quad') {
        const steps = 80;
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const pt = quadBezier(seg.p0, seg.p1, seg.p2, t);
          pushPoint(pt.x, pt.y, pt.angle);
        }
      }
      if (seg.tag === 'toStop') meta.sStop = cumS;
      if (seg.tag === 'boxStart') meta.sBoxStart = cumS;
      if (seg.tag === 'boxEnd') meta.sBoxEnd = cumS;
      if (seg.tag === 'exitStart') meta.sExitStart = cumS;
    }

    meta.samples = samples;
    meta.totalLength = cumS;
    return meta;
  }

  // Fast binary search interpolation along arc-length s
  function samplePath(path, s) {
    const samples = path.samples;
    if (s <= 0) {
      const a = samples[0];
      return { x: a.x, y: a.y, angle: a.angle };
    }
    const last = samples[samples.length - 1];
    if (s >= last.s) {
      return { x: last.x, y: last.y, angle: last.angle };
    }
    let lo = 0;
    let hi = samples.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (samples[mid].s <= s) lo = mid;
      else hi = mid;
    }
    const a = samples[lo];
    const b = samples[hi];
    const span = b.s - a.s;
    const t = span > 1e-6 ? (s - a.s) / span : 0;
    // Shortest angular interpolation
    let da = b.angle - a.angle;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: a.angle + da * t
    };
  }

  // Build all 12 movement paths with exact tangent-aligned quadratic Beziers
  function createAllPaths() {
    const paths = {};

    // Helper for straight path
    function makeStraight(key, inLaneId, outLaneId) {
      const inL = INCOMING_LANES[inLaneId];
      const outL = OUTGOING_LANES[outLaneId];
      const meta = {
        key,
        approach: inL.approach,
        turn: 'straight',
        inLaneId,
        outLaneId,
        phaseId: inL.phaseId,
        bezier: null
      };
      return buildPath(meta, [
        { type: 'line', p0: inL.start, p1: inL.stop, tag: 'toStop' },
        { type: 'line', p0: inL.stop, p1: outL.start, tag: 'exitStart' },
        { type: 'line', p0: outL.start, p1: outL.end }
      ]);
    }

    // Helper for turning path (left or right)
    function makeTurn(key, turn, inLaneId, outLaneId, p0, p1, p2) {
      const inL = INCOMING_LANES[inLaneId];
      const outL = OUTGOING_LANES[outLaneId];
      const meta = {
        key,
        approach: inL.approach,
        turn,
        inLaneId,
        outLaneId,
        phaseId: inL.phaseId,
        bezier: { p0, p1, p2 }
      };
      return buildPath(meta, [
        { type: 'line', p0: inL.start, p1: inL.stop, tag: 'toStop' },
        { type: 'line', p0: inL.stop, p1: p0, tag: 'boxStart' },
        { type: 'quad', p0, p1, p2, tag: 'boxEnd' },
        { type: 'line', p0: p2, p1: outL.start, tag: 'exitStart' },
        { type: 'line', p0: outL.start, p1: outL.end }
      ]);
    }

    // --- STRAIGHT ---
    paths.W_straight = makeStraight('W_straight', 'W_SR', 'E_OUT_OUTER');
    paths.E_straight = makeStraight('E_straight', 'E_SR', 'W_OUT_OUTER');
    paths.N_straight = makeStraight('N_straight', 'N_SR', 'S_OUT_OUTER');
    paths.S_straight = makeStraight('S_straight', 'S_SR', 'N_OUT_OUTER');

    // --- RIGHT TURNS (smooth short-radius curve inside outer curb) ---
    paths.W_right = makeTurn(
      'W_right', 'right', 'W_SR', 'S_OUT_OUTER',
      { x: CX - RIGHT_TURN_D, y: CY + OUTER_OFF },
      { x: CX - OUTER_OFF, y: CY + OUTER_OFF },
      { x: CX - OUTER_OFF, y: CY + RIGHT_TURN_D }
    );
    paths.E_right = makeTurn(
      'E_right', 'right', 'E_SR', 'N_OUT_OUTER',
      { x: CX + RIGHT_TURN_D, y: CY - OUTER_OFF },
      { x: CX + OUTER_OFF, y: CY - OUTER_OFF },
      { x: CX + OUTER_OFF, y: CY - RIGHT_TURN_D }
    );
    paths.N_right = makeTurn(
      'N_right', 'right', 'N_SR', 'W_OUT_OUTER',
      { x: CX - OUTER_OFF, y: CY - RIGHT_TURN_D },
      { x: CX - OUTER_OFF, y: CY - OUTER_OFF },
      { x: CX - RIGHT_TURN_D, y: CY - OUTER_OFF }
    );
    paths.S_right = makeTurn(
      'S_right', 'right', 'S_SR', 'E_OUT_OUTER',
      { x: CX + OUTER_OFF, y: CY + RIGHT_TURN_D },
      { x: CX + OUTER_OFF, y: CY + OUTER_OFF },
      { x: CX + RIGHT_TURN_D, y: CY + OUTER_OFF }
    );

    // --- LEFT TURNS (left-to-left non-crossing symmetric Beziers, >54px opposing clearance) ---
    paths.W_left = makeTurn(
      'W_left', 'left', 'W_L', 'N_OUT_INNER',
      { x: CX - LEFT_TURN_D, y: CY + INNER_OFF },
      { x: CX + INNER_OFF, y: CY + INNER_OFF },
      { x: CX + INNER_OFF, y: CY - LEFT_TURN_D }
    );
    paths.E_left = makeTurn(
      'E_left', 'left', 'E_L', 'S_OUT_INNER',
      { x: CX + LEFT_TURN_D, y: CY - INNER_OFF },
      { x: CX - INNER_OFF, y: CY - INNER_OFF },
      { x: CX - INNER_OFF, y: CY + LEFT_TURN_D }
    );
    paths.N_left = makeTurn(
      'N_left', 'left', 'N_L', 'E_OUT_INNER',
      { x: CX - INNER_OFF, y: CY - LEFT_TURN_D },
      { x: CX - INNER_OFF, y: CY + INNER_OFF },
      { x: CX + LEFT_TURN_D, y: CY + INNER_OFF }
    );
    paths.S_left = makeTurn(
      'S_left', 'left', 'S_L', 'W_OUT_INNER',
      { x: CX + INNER_OFF, y: CY + LEFT_TURN_D },
      { x: CX + INNER_OFF, y: CY - INNER_OFF },
      { x: CX - LEFT_TURN_D, y: CY - INNER_OFF }
    );

    return paths;
  }

  const PATHS = createAllPaths();

  // Clickable traffic signal head placements on the 4 corners (1 approach per corner, zero overlap)
  const SIGNAL_HEADS = [
    // West approach (heading East, SW corner)
    { id: 'SIG_W_SR', approach: 'W', type: 'SR', phaseId: 0, x: CX - STOP_LINE_DIST + 10, y: CY + ROAD_HALF + 34, orientation: 'h', label: '西→东 直右' },
    { id: 'SIG_W_L',  approach: 'W', type: 'L',  phaseId: 1, x: CX - STOP_LINE_DIST - 58, y: CY + ROAD_HALF + 34, orientation: 'h', label: '西→北 左转' },

    // East approach (heading West, NE corner)
    { id: 'SIG_E_SR', approach: 'E', type: 'SR', phaseId: 0, x: CX + STOP_LINE_DIST - 10, y: CY - ROAD_HALF - 34, orientation: 'h', label: '东→西 直右' },
    { id: 'SIG_E_L',  approach: 'E', type: 'L',  phaseId: 1, x: CX + STOP_LINE_DIST + 58, y: CY - ROAD_HALF - 34, orientation: 'h', label: '东→南 左转' },

    // North approach (heading South, NW corner)
    { id: 'SIG_N_SR', approach: 'N', type: 'SR', phaseId: 2, x: CX - ROAD_HALF - 34, y: CY - STOP_LINE_DIST + 10, orientation: 'v', label: '北→南 直右' },
    { id: 'SIG_N_L',  approach: 'N', type: 'L',  phaseId: 3, x: CX - ROAD_HALF - 34, y: CY - STOP_LINE_DIST - 58, orientation: 'v', label: '北→东 左转' },

    // South approach (heading North, SE corner)
    { id: 'SIG_S_SR', approach: 'S', type: 'SR', phaseId: 2, x: CX + ROAD_HALF + 34, y: CY + STOP_LINE_DIST - 10, orientation: 'v', label: '南→北 直右' },
    { id: 'SIG_S_L',  approach: 'S', type: 'L',  phaseId: 3, x: CX + ROAD_HALF + 34, y: CY + STOP_LINE_DIST + 58, orientation: 'v', label: '南→西 左转' }
  ];

  // Check if a point (x, y) is inside the intersection conflict box
  function isInIntersectionBox(x, y, margin) {
    const m = margin || 0;
    const limit = STOP_LINE_DIST - 10 + m;
    return Math.abs(x - CX) <= limit && Math.abs(y - CY) <= limit;
  }

  // Hit-test clickable signal heads on canvas
  function hitTestSignalHead(x, y) {
    for (let i = 0; i < SIGNAL_HEADS.length; i++) {
      const h = SIGNAL_HEADS[i];
      const hw = h.orientation === 'h' ? 28 : 22;
      const hh = h.orientation === 'h' ? 22 : 28;
      if (Math.abs(x - h.x) <= hw + 4 && Math.abs(y - h.y) <= hh + 4) {
        return h;
      }
    }
    return null;
  }

  global.TrafficGeo = {
    WORLD_SIZE,
    CX,
    CY,
    LANE_W,
    MEDIAN_W,
    ROAD_HALF,
    CURB_R,
    SIDEWALK_W,
    CROSSWALK_IN,
    CROSSWALK_OUT,
    STOP_LINE_DIST,
    SPAWN_MARGIN,
    INNER_OFF,
    OUTER_OFF,
    LEFT_TURN_D,
    RIGHT_TURN_D,
    APPROACHES,
    PHASES,
    INCOMING_LANES,
    OUTGOING_LANES,
    PATHS,
    SIGNAL_HEADS,
    quadBezier,
    samplePath,
    isInIntersectionBox,
    hitTestSignalHead
  };
})(window);
