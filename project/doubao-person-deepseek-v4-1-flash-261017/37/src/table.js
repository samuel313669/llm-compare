/* ============================================================================
 * CyberPinball — table geometry & device layout (single source of truth)
 *
 * Logical canvas: 720 × 1280 (9:16 portrait).
 *   HUD strip      : y   0 ..  88
 *   Playfield      : y 110 .. 1188
 *   Controls strip : y 1188 .. 1280
 *
 * Coordinates use canvas convention (y grows downward).
 * All gameplay numbers live in createTable(); physics colliders are described
 * as plain descriptors so the game can build them with CyberPhysics builders.
 * ========================================================================== */
(function (root) {
  'use strict';

  var DEG = Math.PI / 180;

  function createTable() {
    var W = 720, H = 1280;
    var BALL_R = 11.5;

    // ---- Dome / launch channel geometry -----------------------------------
    var dome = { x: 360, y: 440 };
    var R_OUT = 320;   // outer dome & launch arc outer wall
    var R_IN = 276;    // inner guide arc & launch arc inner wall
    var EXIT_DEG = -150;
    var exitRad = EXIT_DEG * DEG;
    var gateInner = { x: dome.x + R_IN * Math.cos(exitRad), y: dome.y + R_IN * Math.sin(exitRad) };
    var gateOuter = { x: dome.x + R_OUT * Math.cos(exitRad), y: dome.y + R_OUT * Math.sin(exitRad) };
    var exitPoint = { x: (gateInner.x + gateOuter.x) / 2, y: (gateInner.y + gateOuter.y) / 2 };

    // ---- Launch lane ------------------------------------------------------
    var LANE_X1 = 636, LANE_X2 = 680;
    var LANE_CX = (LANE_X1 + LANE_X2) / 2;   // 658
    var LANE_BASE_Y = 1152;
    var REST_Y = 1100;
    var CHARGE_DEPTH = 14;
    var launch = {
      laneX1: LANE_X1, laneX2: LANE_X2, laneCenterX: LANE_CX,
      restY: REST_Y, chargeDepth: CHARGE_DEPTH, baseY: LANE_BASE_Y,
      minSpeed: 2100, maxSpeed: 2950,
      chargeTime: 0.85,
      exitAngle: EXIT_DEG * DEG,
      gateInner: gateInner,
      gateOuter: gateOuter,
      exitPoint: exitPoint
    };

    // ---- Flippers ---------------------------------------------------------
    var flippers = {
      left: {
        side: 'left', px: 196, py: 1074, length: 128, radius: 11,
        restAngle: 28 * DEG, upAngle: -26 * DEG,
        restAngleDeg: 28, upAngleDeg: -26,
        maxOmega: 17.5, accel: 520, releaseMaxOmega: 13.5, releaseAccel: 420,
        restitution: 0.28, friction: 0.62
      },
      right: {
        side: 'right', px: 480, py: 1074, length: 128, radius: 11,
        restAngle: 152 * DEG, upAngle: 206 * DEG,
        restAngleDeg: 152, upAngleDeg: 206,
        maxOmega: 17.5, accel: 520, releaseMaxOmega: 13.5, releaseAccel: 420,
        restitution: 0.28, friction: 0.62
      }
    };

    // ---- Slingshots -------------------------------------------------------
    var slingshots = [
      { id: 0, side: 'left', a: { x: 40, y: 860 }, b: { x: 40, y: 1000 }, c: { x: 164, y: 1000 }, kick: 620 },
      { id: 1, side: 'right', a: { x: 636, y: 860 }, b: { x: 636, y: 1000 }, c: { x: 512, y: 1000 }, kick: 620 }
    ];

    // ---- Pop bumpers (4, diamond cluster) ---------------------------------
    var bumpers = [
      { id: 0, name: 'PULSE', x: 344, y: 326, r: 31, visualR: 35, color: '#22f3ff', color2: '#b5fbff' },
      { id: 1, name: 'HEXA', x: 240, y: 434, r: 31, visualR: 35, color: '#ff2bd6', color2: '#ffb4ef' },
      { id: 2, name: 'NOVA', x: 448, y: 434, r: 31, visualR: 35, color: '#b06bff', color2: '#e3ccff' },
      { id: 3, name: 'VOLT', x: 344, y: 544, r: 31, visualR: 35, color: '#ffd23f', color2: '#fff3b8' }
    ];

    // ---- Rollover lanes (top 3) -------------------------------------------
    var lanes = [
      { id: 0, x1: 215, x2: 324, y: 222, cx: 262, color: '#22f3ff' },
      { id: 1, x1: 344, x2: 376, y: 222, cx: 360, color: '#ff2bd6' },
      { id: 2, x1: 396, x2: 512, y: 222, cx: 458, color: '#b06bff' }
    ];

    // ---- Drop targets (2 banks × 3) ---------------------------------------
    var targetYs = [575, 630, 685];
    var targetHalfH = 19;
    var dropTargets = [];
    for (var ti = 0; ti < 3; ti++) {
      dropTargets.push({
        id: 'L' + ti, bank: 'left', index: ti, side: 'left',
        x1: 40, x2: 55, y1: targetYs[ti] - targetHalfH, y2: targetYs[ti] + targetHalfH,
        cx: 47.5, cy: targetYs[ti], color: '#22f3ff'
      });
      dropTargets.push({
        id: 'R' + ti, bank: 'right', index: ti, side: 'right',
        x1: 621, x2: 636, y1: targetYs[ti] - targetHalfH, y2: targetYs[ti] + targetHalfH,
        cx: 628.5, cy: targetYs[ti], color: '#ff2bd6'
      });
    }
    var banks = {
      left: { side: 'left', cx: 110, cy: 630, targets: ['L0', 'L1', 'L2'] },
      right: { side: 'right', cx: 566, cy: 630, targets: ['R0', 'R1', 'R2'] }
    };

    // ---- Posts ------------------------------------------------------------
    var posts = [
      { id: 0, x: 160, y: 800, r: 9, color: '#22f3ff' },
      { id: 1, x: 516, y: 800, r: 9, color: '#ff2bd6' }
    ];

    // ---- Collider descriptors ---------------------------------------------
    // kind: 'segment' | 'arc' | 'circle' | 'aabb'
    var C = [];
    function seg(id, ax, ay, bx, by, opts) {
      var o = opts || {};
      o.id = id;
      C.push({ kind: 'segment', id: id, ax: ax, ay: ay, bx: bx, by: by, opts: o });
    }
    function arcDef(id, cx, cy, radius, a0, a1, opts) {
      var o = opts || {};
      o.id = id;
      C.push({ kind: 'arc', id: id, cx: cx, cy: cy, radius: radius, a0: a0, a1: a1, opts: o });
    }
    function circ(id, x, y, radius, opts) {
      var o = opts || {};
      o.id = id;
      C.push({ kind: 'circle', id: id, x: x, y: y, radius: radius, opts: o });
    }
    function box(id, x1, y1, x2, y2, opts) {
      var o = opts || {};
      o.id = id;
      C.push({ kind: 'aabb', id: id, x1: x1, y1: y1, x2: x2, y2: y2, opts: o });
    }

    // Dome walls & launch arc channel
    arcDef('outerDome', dome.x, dome.y, R_OUT, -Math.PI, 0, {
      restitution: 0.2, friction: 0.02, tag: 'outerDome', eventMinSpeed: 260, eventCooldown: 0.08
    });
    arcDef('innerGuide', dome.x, dome.y, R_IN, exitRad, 0, {
      restitution: 0.26, friction: 0.02, tag: 'innerGuide', eventMinSpeed: 240, eventCooldown: 0.08
    });

    // Left wall, slingshot, funnel
    seg('wallLeft', 40, 440, 40, 860, { restitution: 0.42, friction: 0.03, tag: 'wall', eventMinSpeed: 240 });
    seg('slingL_side', 40, 860, 40, 1000, { restitution: 0.35, friction: 0.03, tag: 'slingBody', eventMinSpeed: 260 });
    seg('slingL_bottom', 40, 1000, 164, 1000, { restitution: 0.32, friction: 0.04, tag: 'slingBody', eventMinSpeed: 260 });
    seg('slingL_face', 40, 860, 164, 1000, {
      restitution: 0.55, friction: 0.02, kick: 620, jitter: 26,
      tag: 'sling', data: { side: 'left', id: 0 }, eventMinSpeed: 70, eventCooldown: 0.06
    });
    seg('funnelL1', 40, 1000, 196, 1092, { restitution: 0.28, friction: 0.04, tag: 'funnel', eventMinSpeed: 300 });
    seg('funnelL2', 196, 1092, 262, 1158, { restitution: 0.22, friction: 0.05, tag: 'funnel', eventMinSpeed: 300 });

    // Right playfield boundary (lane inner wall), right slingshot, right funnel
    seg('wallRightUpper', 636, 440, 636, 860, { restitution: 0.4, friction: 0.03, tag: 'wall', eventMinSpeed: 240 });
    seg('slingR_side', 636, 860, 636, 1000, { restitution: 0.35, friction: 0.03, tag: 'slingBody', eventMinSpeed: 260 });
    seg('slingR_bottom', 512, 1000, 636, 1000, { restitution: 0.32, friction: 0.04, tag: 'slingBody', eventMinSpeed: 260 });
    seg('slingR_face', 636, 860, 512, 1000, {
      restitution: 0.55, friction: 0.02, kick: 620, jitter: 26,
      tag: 'sling', data: { side: 'right', id: 1 }, eventMinSpeed: 70, eventCooldown: 0.06
    });
    seg('funnelR1', 636, 1000, 480, 1092, { restitution: 0.28, friction: 0.04, tag: 'funnel', eventMinSpeed: 300 });
    seg('funnelR2', 480, 1092, 414, 1158, { restitution: 0.22, friction: 0.05, tag: 'funnel', eventMinSpeed: 300 });

    // Launch lane walls
    seg('laneInner', 636, 1000, 636, LANE_BASE_Y, { restitution: 0.18, friction: 0.02, tag: 'lane', eventMinSpeed: 300 });
    seg('laneOuter', 680, 440, 680, LANE_BASE_Y, { restitution: 0.16, friction: 0.02, tag: 'lane', eventMinSpeed: 300 });
    seg('laneBase', 636, LANE_BASE_Y, 680, LANE_BASE_Y, { restitution: 0.08, friction: 0.12, tag: 'lane', eventMinSpeed: 400 });

    // One-way gate at launch channel exit (starts open/disabled while serving)
    seg('gate', gateInner.x, gateInner.y, gateOuter.x, gateOuter.y, {
      restitution: 0.42, friction: 0.03, tag: 'gate', eventMinSpeed: 120, eventCooldown: 0.09, enabled: false
    });

    // Rollover lane dividers (capsule radius 3 → clear centre channel 48px)
    seg('dividerL', 333, 172, 333, 258, { r: 3, restitution: 0.34, friction: 0.03, tag: 'divider', eventMinSpeed: 260 });
    seg('dividerR', 387, 172, 387, 258, { r: 3, restitution: 0.34, friction: 0.03, tag: 'divider', eventMinSpeed: 260 });

    // Pop bumpers
    for (var bi = 0; bi < bumpers.length; bi++) {
      var bp = bumpers[bi];
      circ('bumper' + bp.id, bp.x, bp.y, bp.r, {
        restitution: 0.5, friction: 0.01, kick: 560, jitter: 55,
        tag: 'bumper', data: { id: bp.id }, eventMinSpeed: 40, eventCooldown: 0.075
      });
    }

    // Drop targets
    for (var di = 0; di < dropTargets.length; di++) {
      var dt = dropTargets[di];
      box('target_' + dt.id, dt.x1, dt.y1, dt.x2, dt.y2, {
        restitution: 0.22, friction: 0.05, tag: 'target', data: { id: dt.id },
        eventMinSpeed: 50, eventCooldown: 0.12
      });
    }

    // Posts
    for (var pi = 0; pi < posts.length; pi++) {
      var po = posts[pi];
      circ('post' + po.id, po.x, po.y, po.r, {
        restitution: 0.72, friction: 0.02, tag: 'post', eventMinSpeed: 90, eventCooldown: 0.08
      });
    }

    return {
      W: W, H: H,
      ballRadius: BALL_R,
      gravityY: 1500,
      maxSpeed: 3000,
      playfield: {
        x1: 40, x2: 680, top: 120, bottom: 1188,
        dome: { x: dome.x, y: dome.y, rOut: R_OUT, rIn: R_IN }
      },
      hud: { height: 88 },
      controlsY: 1188,
      launch: launch,
      flippers: flippers,
      slingshots: slingshots,
      bumpers: bumpers,
      lanes: lanes,
      dropTargets: dropTargets,
      banks: banks,
      posts: posts,
      drain: { y: 1192, x1: 250, x2: 426, centerX: 338 },
      spawn: { x: 360, y: 268 },
      ui: {
        mute: { x: 636, y: 16, w: 60, h: 56 },
        nudge: { x: 544, y: 1222, w: 156, h: 42 }
      },
      colliders: C,
      colors: {
        bg0: '#05030c', bg1: '#0a0620',
        cyan: '#22f3ff', pink: '#ff2bd6', purple: '#b06bff',
        gold: '#ffd23f', orange: '#ff8a3d', white: '#f3fbff', dim: '#1b1640'
      }
    };
  }

  /** Build CyberPhysics colliders from descriptors. Returns {colliders, byId}. */
  function buildColliders(P, table) {
    var list = [], byId = {};
    for (var i = 0; i < table.colliders.length; i++) {
      var d = table.colliders[i];
      var c;
      if (d.kind === 'segment') c = P.segment(d.ax, d.ay, d.bx, d.by, d.opts);
      else if (d.kind === 'arc') c = P.arc(d.cx, d.cy, d.radius, d.a0, d.a1, d.opts);
      else if (d.kind === 'circle') c = P.circle(d.x, d.y, d.radius, d.opts);
      else if (d.kind === 'aabb') c = P.aabb(d.x1, d.y1, d.x2, d.y2, d.opts);
      else throw new Error('unknown collider kind: ' + d.kind);
      c.id = d.id;
      list.push(c);
      byId[d.id] = c;
    }
    return { colliders: list, byId: byId };
  }

  var api = { createTable: createTable, buildColliders: buildColliders, DEG: DEG };
  root.CyberTable = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);