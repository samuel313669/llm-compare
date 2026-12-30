/*
 * CyberPinball — Table Geometry & Constants (single source of truth for physics + renderer).
 * Zero-dependency browser JS module exposing `window.CyberTable` (and `module.exports` when present).
 */
(function (root) {
  'use strict';

  const DEG = Math.PI / 180;

  const CONST = Object.freeze({
    TABLE_W: 520,
    TABLE_H: 880,
    PLAY_CX: 235,
    BALL_R: 11,
    WALL_R: 4,
    SUBSTEPS: 8,
    FIXED_DT: 1 / 60,
    MAX_SPEED: 1480,
    GRAVITY: 720,
    SHOOTER_X: 477,
    SHOOTER_DIVIDER_X: 452,
    OUTER_LEFT: 18,
    OUTER_RIGHT: 502,
    ARCH_CX: 260,
    ARCH_CY: 260,
    ARCH_R_OUTER: 242,
    ARCH_R_INNER: 192,
    PLUNGER_REST_Y: 758,
    PLUNGER_MAX_PULL: 56,
    PLUNGER_FLOOR_Y: 824,
    PLUNGER_MIN_SPEED: 620,
    PLUNGER_MAX_SPEED: 1440,
    DRAIN_Y: 858,
    FLIPPER_LEN: 74,
    FLIPPER_R_ROOT: 10,
    FLIPPER_R_TIP: 6.5,
    FLIPPER_UP_OMEGA: 21,
    FLIPPER_DOWN_OMEGA: 13,
    SLINGSHOT_SPEED: 590,
    BUMPER_SPEED: 640,
  });

  /**
   * Approximate a circular arc with contiguous capsule segments.
   * Screen coordinates (+y down): 0 deg = right, -90 deg / 270 deg = top, 180 deg / -180 deg = left.
   */
  function arcToSegments(cx, cy, r, startDeg, endDeg, steps, radius, material) {
    const mat = material || {};
    const segR = typeof radius === 'number' ? radius : CONST.WALL_R;
    const restitution = typeof mat.restitution === 'number' ? mat.restitution : 0.45;
    const kind = mat.kind || 'arch';
    const color = mat.color || '#00f0ff';
    const hidden = Boolean(mat.hidden);
    const idPrefix = mat.idPrefix || kind;
    const count = Math.max(1, steps | 0);
    const segments = [];

    for (let i = 0; i < count; i++) {
      const a1 = (startDeg + ((endDeg - startDeg) * i) / count) * DEG;
      const a2 = (startDeg + ((endDeg - startDeg) * (i + 1)) / count) * DEG;
      const seg = {
        id: idPrefix + '_' + i,
        x1: cx + r * Math.cos(a1),
        y1: cy + r * Math.sin(a1),
        x2: cx + r * Math.cos(a2),
        y2: cy + r * Math.sin(a2),
        r: segR,
        restitution: restitution,
        kind: kind,
        color: color,
      };
      if (hidden) {
        seg.hidden = true;
      }
      segments.push(seg);
    }

    return segments;
  }

  function makeWall(id, x1, y1, x2, y2, r, restitution, kind, color, hidden) {
    const wall = {
      id: id,
      x1: x1,
      y1: y1,
      x2: x2,
      y2: y2,
      r: typeof r === 'number' ? r : CONST.WALL_R,
      restitution: typeof restitution === 'number' ? restitution : 0.45,
      kind: kind || 'rail',
      color: color || '#00f0ff',
    };
    if (hidden) {
      wall.hidden = true;
    }
    return wall;
  }

  function buildDropTargetBank(bank, xStart, yStart, xEnd, yEnd, color) {
    const dx = xEnd - xStart;
    const dy = yEnd - yStart;
    const len = Math.hypot(dx, dy);
    // Left bank faces right-slightly-up; right bank faces left-slightly-up.
    const nx = bank === 'left' ? dy / len : -dy / len;
    const ny = bank === 'left' ? -dx / len : dx / len;
    const targets = [];

    // 3 even slots along the ~115.7 px bank; each segment leaves capsule-cap clearance (~3.9 px visual gap).
    for (let i = 0; i < 3; i++) {
      const t0 = i / 3 + 0.06;
      const t1 = (i + 1) / 3 - 0.06;
      targets.push({
        id: 'target_' + bank + '_' + i,
        bank: bank,
        index: i,
        x1: xStart + dx * t0,
        y1: yStart + dy * t0,
        x2: xStart + dx * t1,
        y2: yStart + dy * t1,
        nx: nx,
        ny: ny,
        r: 5,
        down: false,
        dropAnim: 0,
        flash: 0,
        score: 500,
        color: color,
      });
    }

    return targets;
  }

  function makeSlingshot(id, side, ax, ay, bx, by, cx, cy, color) {
    const dx = cx - ax;
    const dy = cy - ay;
    const len = Math.hypot(dx, dy);
    // Outward normal on A->C points up-right for left slingshot, up-left for right slingshot.
    const nx = side === 'left' ? dy / len : -dy / len;
    const ny = side === 'left' ? -dx / len : dx / len;

    return {
      id: id,
      side: side,
      x1: ax,
      y1: ay,
      x2: cx,
      y2: cy,
      nx: nx,
      ny: ny,
      r: CONST.WALL_R,
      kickSpeed: CONST.SLINGSHOT_SPEED,
      score: 150,
      color: color,
      flash: 0,
      ax: ax,
      ay: ay,
      bx: bx,
      by: by,
      cx: cx,
      cy: cy,
    };
  }

  function createTable() {
    const {
      PLAY_CX,
      WALL_R,
      OUTER_LEFT,
      OUTER_RIGHT,
      SHOOTER_X,
      SHOOTER_DIVIDER_X,
      ARCH_CX,
      ARCH_CY,
      ARCH_R_OUTER,
      ARCH_R_INNER,
      PLUNGER_REST_Y,
      PLUNGER_MAX_PULL,
      PLUNGER_FLOOR_Y,
      DRAIN_Y,
      FLIPPER_LEN,
      FLIPPER_R_ROOT,
      FLIPPER_R_TIP,
      FLIPPER_UP_OMEGA,
      FLIPPER_DOWN_OMEGA,
      BUMPER_SPEED,
    } = CONST;

    const mirrorX = (x) => PLAY_CX * 2 - x;
    const walls = [];

    /*
     * Geometry clearance audit (BALL_R = 11, diameter = 22 px; WALL_R = 4 px):
     * - Shooter lane (x=452..502): net width = 50 - 8 = 42 px (ball diam 22, +20 px margin).
     * - Shooter arch (r=192..242): net radial width = 50 - 8 = 42 px, centered on SHOOTER_X=477.
     * - Rollover lanes (x=169,213,257,301; r=6): net width = 44 - 12 = 32 px (+10 px margin).
     * - Rollover dividers to outer arch apex: min radial clearance >= 58.3 px (at x=169, y=112).
     * - Top bumper (235,232,r=23) to divider bottoms (213/257,162,r=6): 73.4 - 29 = 44.4 px.
     * - Bumper-to-bumper gaps: top-to-side = 54.7 px, side-to-bottom = 55.9 px, side-to-side = 110 px.
     * - Outer walls (18 / 452) to inlane walls (64 / 406): net width = 46 - 8 = 38 px (+16 px margin).
     * - Inlane walls (64 / 406) to slingshot backs (108 / 362): net width = 44 - 8 = 36 px (+14 px margin).
     * - Inlane ramps vs slingshot bottoms (B(108,684)): net perp clearance = 55.6 - 8 = 47.6 px.
     * - Slingshot corner C(160,718) to resting flipper pivot (146,774,r=10): 57.7 - 14 = 43.7 px.
     *   (To raised active flipper at -30 deg: 41.5 - 8.1 - 4 = 29.4 px, still +7.4 px over ball diam.)
     * - Resting flipper tip gap: (258.7 - 6.5) - (211.3 + 6.5) = 34.3 px (1.56x ball diam).
     * - Drop targets (r=5) sit 7..8 px in front of closed backing walls (r=4): 0 px gap behind.
     */

    // 1. Outer frame & bottom drain funnel (symmetric around PLAY_CX = 235)
    walls.push(makeWall('outer_left', OUTER_LEFT, ARCH_CY, OUTER_LEFT, 764, WALL_R, 0.42, 'outer', '#00f0ff'));
    walls.push(makeWall('drain_funnel_left', OUTER_LEFT, 764, 116, 842, WALL_R, 0.35, 'funnel', '#7c3aed'));
    walls.push(makeWall('outer_right', OUTER_RIGHT, ARCH_CY, OUTER_RIGHT, PLUNGER_FLOOR_Y, WALL_R, 0.42, 'outer', '#00f0ff'));

    // Top outer semi-circular arch: 180 deg (left tangent 18,260) -> 360 deg (right tangent 502,260)
    const outerArch = arcToSegments(ARCH_CX, ARCH_CY, ARCH_R_OUTER, 180, 360, 44, WALL_R, {
      idPrefix: 'arch_outer',
      restitution: 0.35,
      kind: 'arch',
      color: '#00f0ff',
    });
    walls.push(...outerArch);

    // 2. Shooter lane divider (sealed down to DRAIN_Y), floor, inner exit guide arch, and right drain funnel
    walls.push(makeWall('shooter_divider', SHOOTER_DIVIDER_X, ARCH_CY, SHOOTER_DIVIDER_X, DRAIN_Y, WALL_R, 0.42, 'outer', '#00f0ff'));
    walls.push(makeWall('shooter_floor', SHOOTER_DIVIDER_X, PLUNGER_FLOOR_Y, OUTER_RIGHT, PLUNGER_FLOOR_Y, WALL_R, 0.25, 'floor', '#7c3aed'));

    // Inner guide arch: 0 deg (452,260) tangent to divider -> -28 deg (429.53, 169.86)
    const innerArch = arcToSegments(ARCH_CX, ARCH_CY, ARCH_R_INNER, 0, -28, 10, WALL_R, {
      idPrefix: 'arch_inner',
      restitution: 0.38,
      kind: 'arch',
      color: '#a855f7',
    });
    walls.push(...innerArch);

    walls.push(makeWall('drain_funnel_right', SHOOTER_DIVIDER_X, 764, mirrorX(116), 842, WALL_R, 0.35, 'funnel', '#7c3aed'));

    // 3. Backing walls directly behind drop target banks (zero gap for trapped balls)
    walls.push(makeWall('target_back_left_upper', OUTER_LEFT, 344, 42, 488, WALL_R, 0.45, 'rail', '#a855f7'));
    walls.push(makeWall('target_back_left_lower', 42, 488, OUTER_LEFT, 536, WALL_R, 0.45, 'rail', '#a855f7'));
    walls.push(makeWall('target_back_right_upper', SHOOTER_DIVIDER_X, 344, mirrorX(42), 488, WALL_R, 0.45, 'rail', '#a855f7'));
    walls.push(makeWall('target_back_right_lower', mirrorX(42), 488, SHOOTER_DIVIDER_X, 536, WALL_R, 0.45, 'rail', '#a855f7'));

    // 4. Flipper pivots + exact C1-tangent inlane feeder ramps
    const restDeg = 28;
    const activeDeg = -30;
    const restRadL = restDeg * DEG;
    const activeRadL = activeDeg * DEG;
    const restRadR = (180 - restDeg) * DEG;
    const activeRadR = (180 - activeDeg) * DEG;

    const lPivotX = 146;
    const lPivotY = 774;
    const rPivotX = mirrorX(lPivotX); // 324
    const rPivotY = lPivotY;

    // Along flipper rest dir d and upward normal n, offset = (FLIPPER_R_ROOT - WALL_R) * n = +6 * n
    // so the ramp top surface matches the flipper root top surface flush with internal tangency (0 px dip/step).
    const dLx = Math.cos(restRadL);
    const dLy = Math.sin(restRadL);
    const nLx = Math.sin(restRadL);
    const nLy = -Math.cos(restRadL);
    const inlaneOffset = FLIPPER_R_ROOT - WALL_R; // 6 px
    const inlaneXL = 64;
    const tRampStart = (inlaneXL - lPivotX - inlaneOffset * nLx) / dLx;
    const inlaneStartYL = lPivotY + tRampStart * dLy + inlaneOffset * nLy; // ~723.604
    const rampEndXL = lPivotX + inlaneOffset * nLx; // ~148.817
    const rampEndYL = lPivotY + inlaneOffset * nLy; // ~768.702

    const inlaneXR = mirrorX(inlaneXL); // 406
    const rampEndXR = mirrorX(rampEndXL); // ~321.183

    walls.push(makeWall('inlane_left_vert', inlaneXL, 610, inlaneXL, inlaneStartYL, WALL_R, 0.3, 'inlane', '#00f0ff'));
    walls.push(makeWall('inlane_left_ramp', inlaneXL, inlaneStartYL, rampEndXL, rampEndYL, WALL_R, 0.25, 'inlane', '#00f0ff'));
    walls.push(makeWall('inlane_right_vert', inlaneXR, 610, inlaneXR, inlaneStartYL, WALL_R, 0.3, 'inlane', '#00f0ff'));
    walls.push(makeWall('inlane_right_ramp', inlaneXR, inlaneStartYL, rampEndXR, rampEndYL, WALL_R, 0.25, 'inlane', '#00f0ff'));

    // 5. Upper rollover lane dividers (4 short rounded posts creating 3 lanes of 32 px net width)
    const dividerXs = [169, 213, 257, 301];
    for (let i = 0; i < dividerXs.length; i++) {
      walls.push(makeWall('lane_div_' + i, dividerXs[i], 112, dividerXs[i], 162, 6, 0.5, 'guide', '#ff2bd6'));
    }

    // 6. Slingshot solid back & bottom walls (active elastic faces A->C live in `slingshots` only)
    const lSlingA = { x: 108, y: 590 };
    const lSlingB = { x: 108, y: 684 };
    const lSlingC = { x: 160, y: 718 };
    const rSlingA = { x: mirrorX(lSlingA.x), y: lSlingA.y }; // 362, 590
    const rSlingB = { x: mirrorX(lSlingB.x), y: lSlingB.y }; // 362, 684
    const rSlingC = { x: mirrorX(lSlingC.x), y: lSlingC.y }; // 310, 718

    walls.push(makeWall('sling_left_back', lSlingA.x, lSlingA.y, lSlingB.x, lSlingB.y, WALL_R, 0.48, 'slingshot_body', '#a855f7'));
    walls.push(makeWall('sling_left_bottom', lSlingB.x, lSlingB.y, lSlingC.x, lSlingC.y, WALL_R, 0.42, 'slingshot_body', '#a855f7'));
    walls.push(makeWall('sling_right_back', rSlingA.x, rSlingA.y, rSlingB.x, rSlingB.y, WALL_R, 0.48, 'slingshot_body', '#a855f7'));
    walls.push(makeWall('sling_right_bottom', rSlingB.x, rSlingB.y, rSlingC.x, rSlingC.y, WALL_R, 0.42, 'slingshot_body', '#a855f7'));

    // 7. One-way gate at shooter exit (theta = -28 deg, inner arch r=192 to outer arch r=242)
    const gateRad = -28 * DEG;
    const oneWayGate = {
      id: 'shooter_gate',
      x1: ARCH_CX + ARCH_R_INNER * Math.cos(gateRad),
      y1: ARCH_CY + ARCH_R_INNER * Math.sin(gateRad),
      x2: ARCH_CX + ARCH_R_OUTER * Math.cos(gateRad),
      y2: ARCH_CY + ARCH_R_OUTER * Math.sin(gateRad),
      // Counter-clockwise travel unit tangent into main playfield (up-left at theta = -28 deg).
      allowNx: Math.sin(gateRad),
      allowNy: -Math.cos(gateRad),
      open: 0,
    };

    // 8. Four diamond-cluster pop bumpers (symmetric around PLAY_CX = 235)
    const bumpers = [
      { id: 'bumper_top', x: PLAY_CX, y: 232, r: 23, kickSpeed: BUMPER_SPEED, score: 250, color: '#ff2bd6', flash: 0, scale: 1 },
      { id: 'bumper_left', x: 156, y: 296, r: 24, kickSpeed: BUMPER_SPEED, score: 250, color: '#00f0ff', flash: 0, scale: 1 },
      { id: 'bumper_right', x: mirrorX(156), y: 296, r: 24, kickSpeed: BUMPER_SPEED, score: 250, color: '#00f0ff', flash: 0, scale: 1 },
      { id: 'bumper_bottom', x: PLAY_CX, y: 362, r: 23, kickSpeed: BUMPER_SPEED, score: 250, color: '#a855f7', flash: 0, scale: 1 },
    ];

    // 9. Active elastic slingshot faces
    const slingshots = [
      makeSlingshot('sling_left', 'left', lSlingA.x, lSlingA.y, lSlingB.x, lSlingB.y, lSlingC.x, lSlingC.y, '#ff2bd6'),
      makeSlingshot('sling_right', 'right', rSlingA.x, rSlingA.y, rSlingB.x, rSlingB.y, rSlingC.x, rSlingC.y, '#ff2bd6'),
    ];

    // 10. Top rollover lanes (C - Y - B)
    const rollovers = [
      { id: 'rollover_0', label: 'C', x: 191, y: 137, r: 14, lit: false, flash: 0, cooldown: 0, score: 300, color: '#00f0ff' },
      { id: 'rollover_1', label: 'Y', x: PLAY_CX, y: 137, r: 14, lit: false, flash: 0, cooldown: 0, score: 300, color: '#a855f7' },
      { id: 'rollover_2', label: 'B', x: 279, y: 137, r: 14, lit: false, flash: 0, cooldown: 0, score: 300, color: '#ff2bd6' },
    ];

    // 11. Two banks of 3 drop targets mounted tightly in front of the angled backing walls
    const dropTargets = [
      ...buildDropTargetBank('left', 28, 362, 48, 476, '#00f0ff'),
      ...buildDropTargetBank('right', mirrorX(28), 362, mirrorX(48), 476, '#ff2bd6'),
    ];

    const bankResetTimers = { left: 0, right: 0 };

    // 12. Dual tapered rotating flippers
    const flippers = [
      {
        id: 'left',
        side: 'left',
        px: lPivotX,
        py: lPivotY,
        len: FLIPPER_LEN,
        rRoot: FLIPPER_R_ROOT,
        rTip: FLIPPER_R_TIP,
        restAngle: restRadL,
        activeAngle: activeRadL,
        angle: restRadL,
        omega: 0,
        upOmega: FLIPPER_UP_OMEGA,
        downOmega: FLIPPER_DOWN_OMEGA,
      },
      {
        id: 'right',
        side: 'right',
        px: rPivotX,
        py: rPivotY,
        len: FLIPPER_LEN,
        rRoot: FLIPPER_R_ROOT,
        rTip: FLIPPER_R_TIP,
        restAngle: restRadR,
        activeAngle: activeRadR,
        angle: restRadR,
        omega: 0,
        upOmega: FLIPPER_UP_OMEGA,
        downOmega: FLIPPER_DOWN_OMEGA,
      },
    ];

    // 13. Plunger state
    const plunger = {
      x: SHOOTER_X,
      restY: PLUNGER_REST_Y,
      currentY: PLUNGER_REST_Y,
      maxPull: PLUNGER_MAX_PULL,
      floorY: PLUNGER_FLOOR_Y,
      charge: 0,
      charging: false,
    };

    // 14. Playfield apron indicator coordinates (visual lights)
    const lockLights = [
      { id: 'lock_0', x: 195, y: 515, r: 9, lit: false },
      { id: 'lock_1', x: PLAY_CX, y: 505, r: 9, lit: false },
      { id: 'lock_2', x: 275, y: 515, r: 9, lit: false },
    ];

    const multiplierLights = [
      { id: 'mult_1', label: '1X', value: 1, x: 195, y: 466, r: 13, lit: true },
      { id: 'mult_2', label: '2X', value: 2, x: PLAY_CX, y: 456, r: 13, lit: false },
      { id: 'mult_3', label: '3X', value: 3, x: 275, y: 466, r: 13, lit: false },
    ];

    // Purely visual glowing post caps aligned with existing wall vertices (no extra physics colliders).
    const decorPosts = [
      { x: inlaneXL, y: 610, r: 6.5, color: '#00f0ff' },
      { x: inlaneXR, y: 610, r: 6.5, color: '#00f0ff' },
      { x: lSlingA.x, y: lSlingA.y, r: 5.5, color: '#ff2bd6' },
      { x: lSlingB.x, y: lSlingB.y, r: 5.5, color: '#a855f7' },
      { x: lSlingC.x, y: lSlingC.y, r: 5.5, color: '#ff2bd6' },
      { x: rSlingA.x, y: rSlingA.y, r: 5.5, color: '#ff2bd6' },
      { x: rSlingB.x, y: rSlingB.y, r: 5.5, color: '#a855f7' },
      { x: rSlingC.x, y: rSlingC.y, r: 5.5, color: '#ff2bd6' },
      { x: oneWayGate.x1, y: oneWayGate.y1, r: 5, color: '#a855f7' },
      { x: oneWayGate.x2, y: oneWayGate.y2, r: 5, color: '#00f0ff' },
    ];

    return {
      width: CONST.TABLE_W,
      height: CONST.TABLE_H,
      playCx: PLAY_CX,
      walls: walls,
      oneWayGate: oneWayGate,
      bumpers: bumpers,
      slingshots: slingshots,
      rollovers: rollovers,
      dropTargets: dropTargets,
      bankResetTimers: bankResetTimers,
      flippers: flippers,
      decorPosts: decorPosts,
      plunger: plunger,
      lockLights: lockLights,
      multiplierLights: multiplierLights,
    };
  }

  function resetDynamic(table) {
    if (!table) {
      return table;
    }

    for (let i = 0; i < table.bumpers.length; i++) {
      table.bumpers[i].flash = 0;
      table.bumpers[i].scale = 1;
    }

    for (let i = 0; i < table.slingshots.length; i++) {
      table.slingshots[i].flash = 0;
    }

    for (let i = 0; i < table.rollovers.length; i++) {
      table.rollovers[i].lit = false;
      table.rollovers[i].flash = 0;
      table.rollovers[i].cooldown = 0;
    }

    for (let i = 0; i < table.dropTargets.length; i++) {
      table.dropTargets[i].down = false;
      table.dropTargets[i].dropAnim = 0;
      table.dropTargets[i].flash = 0;
    }

    if (table.bankResetTimers) {
      table.bankResetTimers.left = 0;
      table.bankResetTimers.right = 0;
    }

    if (table.oneWayGate) {
      table.oneWayGate.open = 0;
    }

    if (table.plunger) {
      table.plunger.currentY = table.plunger.restY;
      table.plunger.charge = 0;
      table.plunger.charging = false;
    }

    if (table.flippers) {
      for (let i = 0; i < table.flippers.length; i++) {
        table.flippers[i].angle = table.flippers[i].restAngle;
        table.flippers[i].omega = 0;
      }
    }

    if (table.lockLights) {
      for (let i = 0; i < table.lockLights.length; i++) {
        table.lockLights[i].lit = false;
      }
    }

    if (table.multiplierLights) {
      for (let i = 0; i < table.multiplierLights.length; i++) {
        table.multiplierLights[i].lit = i === 0;
      }
    }

    return table;
  }

  const CyberTable = {
    CONST: CONST,
    arcToSegments: arcToSegments,
    createTable: createTable,
    resetDynamic: resetDynamic,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CyberTable;
  }
  if (root) {
    root.CyberTable = CyberTable;
  }
})(typeof window !== 'undefined' ? window : globalThis);
