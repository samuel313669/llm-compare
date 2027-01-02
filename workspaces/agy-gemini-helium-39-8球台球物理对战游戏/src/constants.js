(function (global) {
  'use strict';

  var TABLE_WIDTH = 960;
  var TABLE_HEIGHT = 480;
  var RAIL_WIDTH = 56;
  var WORLD_PADDING = 44;

  var BALL_RADIUS = 13;
  var BALL_DIAMETER = BALL_RADIUS * 2;

  var CORNER_GAP = 40;
  var SIDE_GAP = 29;
  var JAW_RADIUS = 4;

  var CORNER_OFFSET = 14;
  var SIDE_OFFSET = 19;

  var POCKET_VISUAL_CORNER = 26;
  var POCKET_VISUAL_SIDE = 24;
  var POCKET_CAPTURE_CORNER = 27;
  var POCKET_CAPTURE_SIDE = 25;

  var HEAD_STRING_X = TABLE_WIDTH * 0.25;
  var FOOT_SPOT_X = TABLE_WIDTH * 0.75;
  var FOOT_SPOT_Y = TABLE_HEIGHT * 0.5;
  var CENTER_SPOT_X = TABLE_WIDTH * 0.5;
  var CENTER_SPOT_Y = TABLE_HEIGHT * 0.5;

  var SUBSTEPS = 12;
  var MAX_SHOT_SPEED = 1680;
  var MIN_SHOT_SPEED = 45;
  var MAX_PULL_DISTANCE = 175;
  var CANCEL_PULL_DISTANCE = 14;

  // Cloth sliding/rolling friction (px/s^2) and gentle exponential air/nap damping
  var ROLLING_DECEL = 95;
  var LINEAR_DAMPING = 0.14;
  var STOP_SPEED_THRESHOLD = 4.2;

  var BALL_RESTITUTION = 0.965;
  var RAIL_RESTITUTION = 0.80;
  var JAW_RESTITUTION = 0.76;

  // 6 Pockets: id, center, visualRadius, captureRadius, type, entryDir
  var POCKETS = [
    {
      id: 'tl',
      name: 'Top-Left',
      type: 'corner',
      x: -CORNER_OFFSET,
      y: -CORNER_OFFSET,
      visualRadius: POCKET_VISUAL_CORNER,
      captureRadius: POCKET_CAPTURE_CORNER,
      entryNx: -Math.SQRT1_2,
      entryNy: -Math.SQRT1_2,
      mouthX: 14,
      mouthY: 14
    },
    {
      id: 'tm',
      name: 'Top-Middle',
      type: 'side',
      x: TABLE_WIDTH * 0.5,
      y: -SIDE_OFFSET,
      visualRadius: POCKET_VISUAL_SIDE,
      captureRadius: POCKET_CAPTURE_SIDE,
      entryNx: 0,
      entryNy: -1,
      mouthX: TABLE_WIDTH * 0.5,
      mouthY: 6
    },
    {
      id: 'tr',
      name: 'Top-Right',
      type: 'corner',
      x: TABLE_WIDTH + CORNER_OFFSET,
      y: -CORNER_OFFSET,
      visualRadius: POCKET_VISUAL_CORNER,
      captureRadius: POCKET_CAPTURE_CORNER,
      entryNx: Math.SQRT1_2,
      entryNy: -Math.SQRT1_2,
      mouthX: TABLE_WIDTH - 14,
      mouthY: 14
    },
    {
      id: 'bl',
      name: 'Bottom-Left',
      type: 'corner',
      x: -CORNER_OFFSET,
      y: TABLE_HEIGHT + CORNER_OFFSET,
      visualRadius: POCKET_VISUAL_CORNER,
      captureRadius: POCKET_CAPTURE_CORNER,
      entryNx: -Math.SQRT1_2,
      entryNy: Math.SQRT1_2,
      mouthX: 14,
      mouthY: TABLE_HEIGHT - 14
    },
    {
      id: 'bm',
      name: 'Bottom-Middle',
      type: 'side',
      x: TABLE_WIDTH * 0.5,
      y: TABLE_HEIGHT + SIDE_OFFSET,
      visualRadius: POCKET_VISUAL_SIDE,
      captureRadius: POCKET_CAPTURE_SIDE,
      entryNx: 0,
      entryNy: 1,
      mouthX: TABLE_WIDTH * 0.5,
      mouthY: TABLE_HEIGHT - 6
    },
    {
      id: 'br',
      name: 'Bottom-Right',
      type: 'corner',
      x: TABLE_WIDTH + CORNER_OFFSET,
      y: TABLE_HEIGHT + CORNER_OFFSET,
      visualRadius: POCKET_VISUAL_CORNER,
      captureRadius: POCKET_CAPTURE_CORNER,
      entryNx: Math.SQRT1_2,
      entryNy: Math.SQRT1_2,
      mouthX: TABLE_WIDTH - 14,
      mouthY: TABLE_HEIGHT - 14
    }
  ];

  // Build exact cushion segments and rounded jaw arcs (single source of truth for physics & aiming)
  function buildRailsGeometry() {
    var W = TABLE_WIDTH;
    var H = TABLE_HEIGHT;
    var mid = W * 0.5;
    var cg = CORNER_GAP;
    var sg = SIDE_GAP;
    var jr = JAW_RADIUS;
    var d = 24; // jaw bevel throat depth

    var segments = [
      // 6 straight cushion rails (inward normal points onto playing bed)
      { x1: cg, y1: 0, x2: mid - sg, y2: 0, nx: 0, ny: 1, kind: 'rail', id: 'top-left' },
      { x1: mid + sg, y1: 0, x2: W - cg, y2: 0, nx: 0, ny: 1, kind: 'rail', id: 'top-right' },
      { x1: cg, y1: H, x2: mid - sg, y2: H, nx: 0, ny: -1, kind: 'rail', id: 'bottom-left' },
      { x1: mid + sg, y1: H, x2: W - cg, y2: H, nx: 0, ny: -1, kind: 'rail', id: 'bottom-right' },
      { x1: 0, y1: cg, x2: 0, y2: H - cg, nx: 1, ny: 0, kind: 'rail', id: 'left' },
      { x1: W, y1: cg, x2: W, y2: H - cg, nx: -1, ny: 0, kind: 'rail', id: 'right' }
    ];

    // 12 beveled pocket jaw walls connecting rail tips cleanly into pocket wells
    function addJaw(x1, y1, x2, y2, id) {
      var dx = x2 - x1;
      var dy = y2 - y1;
      var len = Math.hypot(dx, dy) || 1;
      segments.push({
        x1: x1,
        y1: y1,
        x2: x2,
        y2: y2,
        nx: -dy / len,
        ny: dx / len,
        kind: 'jaw',
        id: id
      });
    }

    // Top-left pocket jaws
    addJaw(cg - 2, -1, cg - 2 - d, -1 - d * 0.92, 'jaw-tl-top');
    addJaw(-1, cg - 2, -1 - d * 0.92, cg - 2 - d, 'jaw-tl-left');

    // Top-right pocket jaws
    addJaw(W - cg + 2, -1, W - cg + 2 + d, -1 - d * 0.92, 'jaw-tr-top');
    addJaw(W + 1, cg - 2, W + 1 + d * 0.92, cg - 2 - d, 'jaw-tr-right');

    // Bottom-left pocket jaws
    addJaw(cg - 2, H + 1, cg - 2 - d, H + 1 + d * 0.92, 'jaw-bl-bottom');
    addJaw(-1, H - cg + 2, -1 - d * 0.92, H - cg + 2 + d, 'jaw-bl-left');

    // Bottom-right pocket jaws
    addJaw(W - cg + 2, H + 1, W - cg + 2 + d, H + 1 + d * 0.92, 'jaw-br-bottom');
    addJaw(W + 1, H - cg + 2, W + 1 + d * 0.92, H - cg + 2 + d, 'jaw-br-right');

    // Top-middle side pocket jaws (slight natural funnel)
    addJaw(mid - sg + 1, -1, mid - sg + 6, -26, 'jaw-tm-left');
    addJaw(mid + sg - 1, -1, mid + sg - 6, -26, 'jaw-tm-right');

    // Bottom-middle side pocket jaws
    addJaw(mid - sg + 1, H + 1, mid - sg + 6, H + 26, 'jaw-bm-left');
    addJaw(mid + sg - 1, H + 1, mid + sg - 6, H + 26, 'jaw-bm-right');

    // Ensure every jaw segment normal is stored consistently (collision uses closest-point normal anyway)
    // 12 rounded cushion tip arcs (radius JAW_RADIUS, tangent to cushion face at straight rail endpoints)
    var jawArcs = [
      { x: cg, y: -jr, r: jr, id: 'tip-tl-top' },
      { x: -jr, y: cg, r: jr, id: 'tip-tl-left' },
      { x: mid - sg, y: -jr, r: jr, id: 'tip-tm-left' },
      { x: mid + sg, y: -jr, r: jr, id: 'tip-tm-right' },
      { x: W - cg, y: -jr, r: jr, id: 'tip-tr-top' },
      { x: W + jr, y: cg, r: jr, id: 'tip-tr-right' },
      { x: cg, y: H + jr, r: jr, id: 'tip-bl-bottom' },
      { x: -jr, y: H - cg, r: jr, id: 'tip-bl-left' },
      { x: mid - sg, y: H + jr, r: jr, id: 'tip-bm-left' },
      { x: mid + sg, y: H + jr, r: jr, id: 'tip-bm-right' },
      { x: W - cg, y: H + jr, r: jr, id: 'tip-br-bottom' },
      { x: W + jr, y: H - cg, r: jr, id: 'tip-br-right' }
    ];

    return { segments: segments, jawArcs: jawArcs };
  }

  var RAILS_GEOMETRY = buildRailsGeometry();

  // Official standard pool ball palette (0 = cue ball, 1-7 solids, 8 black, 9-15 stripes)
  var BALL_STYLES = {
    0:  { number: 0,  group: 'cue',     color: '#f8f6ef', stripe: false, label: '母球' },
    1:  { number: 1,  group: 'solids',  color: '#f2c229', stripe: false, label: '1' },
    2:  { number: 2,  group: 'solids',  color: '#1b56b8', stripe: false, label: '2' },
    3:  { number: 3,  group: 'solids',  color: '#cf2a2a', stripe: false, label: '3' },
    4:  { number: 4,  group: 'solids',  color: '#5a2e8a', stripe: false, label: '4' },
    5:  { number: 5,  group: 'solids',  color: '#eb6824', stripe: false, label: '5' },
    6:  { number: 6,  group: 'solids',  color: '#157347', stripe: false, label: '6' },
    7:  { number: 7,  group: 'solids',  color: '#7a2024', stripe: false, label: '7' },
    8:  { number: 8,  group: 'eight',   color: '#141518', stripe: false, label: '8' },
    9:  { number: 9,  group: 'stripes', color: '#f2c229', stripe: true,  label: '9' },
    10: { number: 10, group: 'stripes', color: '#1b56b8', stripe: true,  label: '10' },
    11: { number: 11, group: 'stripes', color: '#cf2a2a', stripe: true,  label: '11' },
    12: { number: 12, group: 'stripes', color: '#5a2e8a', stripe: true,  label: '12' },
    13: { number: 13, group: 'stripes', color: '#eb6824', stripe: true,  label: '13' },
    14: { number: 14, group: 'stripes', color: '#157347', stripe: true,  label: '14' },
    15: { number: 15, group: 'stripes', color: '#7a2024', stripe: true,  label: '15' }
  };

  function getBallGroup(id) {
    if (id === 0) return 'cue';
    if (id === 8) return 'eight';
    if (id >= 1 && id <= 7) return 'solids';
    if (id >= 9 && id <= 15) return 'stripes';
    return 'unknown';
  }

  // Standard 8-ball triangle rack:
  // - Apex at foot spot
  // - 8-ball strictly in center (row 2, col 1 -> 0-indexed)
  // - Opposite rear corners: one solid, one stripe (here 1 solid top-rear, 9 stripe bottom-rear)
  // - Zero overlap (tightly packed with tiny 0.08px float margin to avoid initial penetration)
  function createIdentityMatrix() {
    return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  }

  function createRackBalls(addMicroJitter) {
    var balls = [];
    // Cue ball centered behind head string
    balls.push({
      id: 0,
      x: HEAD_STRING_X,
      y: TABLE_HEIGHT * 0.5,
      vx: 0,
      vy: 0,
      r: BALL_RADIUS,
      pocketed: false,
      sinking: false,
      sinkProgress: 0,
      sinkPocketId: null,
      sinkStartX: 0,
      sinkStartY: 0,
      sinkTargetX: 0,
      sinkTargetY: 0,
      rot: createIdentityMatrix(),
      spinZ: 0
    });

    // Strict balanced pattern: 8 center, corners 1 (solid) & 15 (stripe)
    // Rows 0..4, lengths 1,2,3,4,5
    var rows = [
      [1],
      [9, 2],
      [3, 8, 10],
      [11, 4, 12, 5],
      [6, 13, 7, 14, 15]
    ];

    // Wait: verify opposite corners: rows[4][0] = 6 (solid), rows[4][4] = 15 (stripe)!
    var spacing = BALL_DIAMETER + 0.06;
    var rowStepX = spacing * Math.sqrt(3) * 0.5;

    for (var row = 0; row < rows.length; row++) {
      var cols = rows[row];
      var count = cols.length;
      for (var col = 0; col < count; col++) {
        var id = cols[col];
        var jx = addMicroJitter ? (Math.random() - 0.5) * 0.04 : 0;
        var jy = addMicroJitter ? (Math.random() - 0.5) * 0.04 : 0;
        var bx = FOOT_SPOT_X + row * rowStepX + jx;
        var by = FOOT_SPOT_Y + (col - (count - 1) * 0.5) * spacing + jy;
        balls.push({
          id: id,
          x: bx,
          y: by,
          vx: 0,
          vy: 0,
          r: BALL_RADIUS,
          pocketed: false,
          sinking: false,
          sinkProgress: 0,
          sinkPocketId: null,
          sinkStartX: 0,
          sinkStartY: 0,
          sinkTargetX: 0,
          sinkTargetY: 0,
          rot: createIdentityMatrix(),
          spinZ: 0
        });
      }
    }

    return balls;
  }

  function cloneBalls(balls) {
    var out = new Array(balls.length);
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      out[i] = {
        id: b.id,
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        r: b.r,
        pocketed: b.pocketed,
        sinking: b.sinking,
        sinkProgress: b.sinkProgress,
        sinkPocketId: b.sinkPocketId,
        sinkStartX: b.sinkStartX,
        sinkStartY: b.sinkStartY,
        sinkTargetX: b.sinkTargetX,
        sinkTargetY: b.sinkTargetY,
        rot: b.rot ? b.rot.slice() : createIdentityMatrix(),
        spinZ: b.spinZ || 0
      };
    }
    return out;
  }

  global.PoolConstants = {
    TABLE_WIDTH: TABLE_WIDTH,
    TABLE_HEIGHT: TABLE_HEIGHT,
    RAIL_WIDTH: RAIL_WIDTH,
    WORLD_PADDING: WORLD_PADDING,
    WORLD_WIDTH: TABLE_WIDTH + RAIL_WIDTH * 2 + WORLD_PADDING * 2,
    WORLD_HEIGHT: TABLE_HEIGHT + RAIL_WIDTH * 2 + WORLD_PADDING * 2,
    BALL_RADIUS: BALL_RADIUS,
    BALL_DIAMETER: BALL_DIAMETER,
    CORNER_GAP: CORNER_GAP,
    SIDE_GAP: SIDE_GAP,
    JAW_RADIUS: JAW_RADIUS,
    HEAD_STRING_X: HEAD_STRING_X,
    FOOT_SPOT_X: FOOT_SPOT_X,
    FOOT_SPOT_Y: FOOT_SPOT_Y,
    CENTER_SPOT_X: CENTER_SPOT_X,
    CENTER_SPOT_Y: CENTER_SPOT_Y,
    SUBSTEPS: SUBSTEPS,
    MAX_SHOT_SPEED: MAX_SHOT_SPEED,
    MIN_SHOT_SPEED: MIN_SHOT_SPEED,
    MAX_PULL_DISTANCE: MAX_PULL_DISTANCE,
    CANCEL_PULL_DISTANCE: CANCEL_PULL_DISTANCE,
    ROLLING_DECEL: ROLLING_DECEL,
    LINEAR_DAMPING: LINEAR_DAMPING,
    STOP_SPEED_THRESHOLD: STOP_SPEED_THRESHOLD,
    BALL_RESTITUTION: BALL_RESTITUTION,
    RAIL_RESTITUTION: RAIL_RESTITUTION,
    JAW_RESTITUTION: JAW_RESTITUTION,
    POCKETS: POCKETS,
    SEGMENTS: RAILS_GEOMETRY.segments,
    JAW_ARCS: RAILS_GEOMETRY.jawArcs,
    BALL_STYLES: BALL_STYLES,
    getBallGroup: getBallGroup,
    createIdentityMatrix: createIdentityMatrix,
    createRackBalls: createRackBalls,
    cloneBalls: cloneBalls
  };
})(typeof window !== 'undefined' ? window : globalThis);
