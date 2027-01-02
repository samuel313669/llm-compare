/**
 * CyberPinball — Playfield Table Blueprint & Element Descriptors
 * Pure vanilla JS IIFE module exposing `window.CyberTable`.
 * Populates a CyberPhysics.PhysicsWorld with symmetric arcade pinball geometry,
 * plunger mechanics, one-way shooter gate, rollover lanes, pop bumpers,
 * drop target bank, power standup target, slingshots, flippers, and sensors.
 */
(function (root) {
  'use strict';

  const WIDTH = 480;
  const HEIGHT = 820;
  const MID_X = 223;
  const BALL_RADIUS = 10.5;

  const PLUNGER_X = 445;
  const PLUNGER_REST_Y = 740;
  const PLUNGER_MAX_PULL = 48;
  const BALL_SPAWN_X = 445;
  const BALL_SPAWN_Y = 720;

  const MULTIBALL_PORTS = [
    { x: 388, y: 245, vx: -340, vy: -240 },
    { x: 58, y: 245, vx: 340, vy: -240 },
  ];

  function getPhysics() {
    const physics = root.CyberPhysics;
    if (!physics) {
      throw new Error('CyberTable requires CyberPhysics to be loaded first.');
    }
    return physics;
  }

  /**
   * Build the full CyberPinball table inside `world` and return a structured
   * descriptor for the rules engine and Canvas renderer.
   */
  function buildTable(world) {
    const P = getPhysics();
    world.setBounds(WIDTH, HEIGHT);

    const outerWalls = [];
    const inlaneGuides = [];
    const rolloverDividers = [];
    const dividerPosts = [];

    function addOuterSegment(opts) {
      const seg = P.createSegment(opts);
      world.addSegment(seg);
      outerWalls.push(seg);
      return seg;
    }

    function addPost(opts) {
      const post = P.createCircleCollider({
        id: opts.id,
        type: 'post',
        x: opts.x,
        y: opts.y,
        radius: opts.radius != null ? opts.radius : 4,
        restitution: opts.restitution != null ? opts.restitution : 0.65,
        kickSpeed: 0,
        color: opts.color || '#00f0ff',
        meta: opts.meta || null,
      });
      world.addCircle(post);
      dividerPosts.push(post);
      return post;
    }

    // -------------------------------------------------------------------------
    // 1. Outer Walls & Smooth Top Elliptical Arch
    // -------------------------------------------------------------------------
    const archConfig = {
      cx: 240,
      cy: 200,
      rx: 222,
      ry: 182,
    };

    const archSegments = P.createArcSegments({
      cx: archConfig.cx,
      cy: archConfig.cy,
      rx: archConfig.rx,
      ry: archConfig.ry,
      startAngle: Math.PI,
      endAngle: Math.PI * 2,
      segments: 32,
      thickness: 3,
      restitution: 0.48,
      color: '#a855f7',
      idPrefix: 'top_arch',
    });
    world.addSegments(archSegments);

    // Seamless left outer wall polyline (starts at exact left end of top arch (18, 200))
    const leftWallVertices = [
      { x: 18, y: 200 },
      { x: 18, y: 326 },
      { x: 24, y: 332 },
      { x: 41, y: 482 },
      { x: 18, y: 515 },
      { x: 18, y: 712 },
      { x: 142, y: 795 },
    ];
    for (let i = 0; i < leftWallVertices.length - 1; i++) {
      const a = leftWallVertices[i];
      const b = leftWallVertices[i + 1];
      addOuterSegment({
        id: 'left_wall_' + i,
        type: 'wall',
        x1: a.x,
        y1: a.y,
        x2: b.x,
        y2: b.y,
        thickness: 3,
        restitution: 0.52,
        color: '#a855f7',
      });
    }

    // Right outer wall (outer edge of plunger lane, starts at exact right end of top arch (462, 200))
    addOuterSegment({
      id: 'right_outer_wall',
      type: 'wall',
      x1: 462,
      y1: 200,
      x2: 462,
      y2: 795,
      thickness: 3,
      restitution: 0.48,
      color: '#a855f7',
    });

    // Plunger lane bottom floor
    addOuterSegment({
      id: 'plunger_floor',
      type: 'wall',
      x1: 428,
      y1: 795,
      x2: 462,
      y2: 795,
      thickness: 3,
      restitution: 0.25,
      color: '#a855f7',
    });

    // Plunger inner divider wall (separates playfield from plunger lane)
    addOuterSegment({
      id: 'plunger_divider_upper',
      type: 'wall',
      x1: 428,
      y1: 196,
      x2: 428,
      y2: 712,
      thickness: 3,
      restitution: 0.52,
      color: '#a855f7',
    });

    // Right outer drain funnel (symmetric mirror of left drain funnel around MID_X = 223)
    addOuterSegment({
      id: 'right_drain_funnel',
      type: 'wall',
      x1: 428,
      y1: 712,
      x2: 304,
      y2: 795,
      thickness: 3,
      restitution: 0.52,
      color: '#a855f7',
    });

    // Lower continuation sealing plunger lane completely from the drain
    addOuterSegment({
      id: 'plunger_divider_lower',
      type: 'wall',
      x1: 428,
      y1: 712,
      x2: 428,
      y2: 795,
      thickness: 3,
      restitution: 0.45,
      color: '#a855f7',
    });

    // Smooth rounded post at top tip of plunger inner divider
    addPost({
      id: 'plunger_divider_post',
      x: 428,
      y: 196,
      radius: 4,
      restitution: 0.6,
      color: '#00f0ff',
    });

    // -------------------------------------------------------------------------
    // 2. Plunger & One-Way Shooter Exit Gate
    // -------------------------------------------------------------------------
    const plungerSegment = P.createSegment({
      id: 'plunger_top',
      type: 'plungerTop',
      x1: 428,
      y1: PLUNGER_REST_Y,
      x2: 462,
      y2: PLUNGER_REST_Y,
      thickness: 2.5,
      restitution: 0.15,
      color: '#00f0ff',
    });
    world.addSegment(plungerSegment);

    const oneWayGate = P.createSegment({
      id: 'shooter_gate',
      type: 'oneWayGate',
      x1: 428,
      y1: 196,
      x2: 462,
      y2: 174,
      thickness: 2.5,
      restitution: 0.55,
      oneWay: true,
      allowDirX: -0.543,
      allowDirY: -0.840,
      color: '#00f0ff',
      meta: { openAmount: 0 },
    });
    world.addSegment(oneWayGate);

    const plunger = {
      charge: 0,
      charging: false,
      restY: PLUNGER_REST_Y,
      maxPull: PLUNGER_MAX_PULL,
      currentY: PLUNGER_REST_Y,
      releaseFlash: 0,
      x: PLUNGER_X,
      segment: plungerSegment,
    };

    // -------------------------------------------------------------------------
    // 3. Top 3 Rollover Lanes (C, Y, B) centered around MID_X = 223
    // -------------------------------------------------------------------------
    const rolloverDividerXs = [169, 205, 241, 277];
    for (let i = 0; i < rolloverDividerXs.length; i++) {
      const rx = rolloverDividerXs[i];
      const divSeg = P.createSegment({
        id: 'rollover_divider_' + i,
        type: 'guide',
        x1: rx,
        y1: 76,
        x2: rx,
        y2: 130,
        thickness: 3.5,
        restitution: 0.5,
        color: '#00f0ff',
      });
      world.addSegment(divSeg);
      rolloverDividers.push(divSeg);

      addPost({
        id: 'rollover_post_top_' + i,
        x: rx,
        y: 76,
        radius: 4,
        restitution: 0.55,
        color: '#00f0ff',
      });
      addPost({
        id: 'rollover_post_bottom_' + i,
        x: rx,
        y: 130,
        radius: 4,
        restitution: 0.55,
        color: '#00f0ff',
      });
    }

    const rolloverSpecs = [
      { id: 'rollover_0', index: 0, label: 'C', cx: 187, cy: 103, sx: 173, color: '#00f0ff' },
      { id: 'rollover_1', index: 1, label: 'Y', cx: 223, cy: 103, sx: 209, color: '#a855f7' },
      { id: 'rollover_2', index: 2, label: 'B', cx: 259, cy: 103, sx: 245, color: '#ff00aa' },
    ];

    const rollovers = [];
    const rolloverSensors = [];
    for (let i = 0; i < rolloverSpecs.length; i++) {
      const spec = rolloverSpecs[i];
      const sensor = world.addSensor({
        id: spec.id,
        type: 'rollover',
        x: spec.sx,
        y: 82,
        width: 28,
        height: 42,
        meta: { index: spec.index },
      });
      rolloverSensors.push(sensor);
      rollovers.push({
        id: spec.id,
        index: spec.index,
        label: spec.label,
        cx: spec.cx,
        cy: spec.cy,
        sensor: sensor,
        lit: false,
        flash: 0,
        color: spec.color,
      });
    }

    // -------------------------------------------------------------------------
    // 4. 4 High-Energy Pop Bumpers (Symmetric Cyber Diamond around MID_X = 223)
    // -------------------------------------------------------------------------
    const bumperSpecs = [
      { id: 'bumper_0', x: 223, y: 188, radius: 20, kickSpeed: 670, color: '#00f0ff', points: 150, label: '150' },
      { id: 'bumper_1', x: 156, y: 258, radius: 21, kickSpeed: 680, color: '#ff00aa', points: 200, label: '200' },
      { id: 'bumper_2', x: 290, y: 258, radius: 21, kickSpeed: 680, color: '#a855f7', points: 200, label: '200' },
      { id: 'bumper_3', x: 223, y: 328, radius: 20, kickSpeed: 700, color: '#ffd700', points: 250, label: '250' },
    ];

    const bumpers = [];
    for (let i = 0; i < bumperSpecs.length; i++) {
      const bs = bumperSpecs[i];
      const bumper = P.createCircleCollider({
        id: bs.id,
        type: 'bumper',
        x: bs.x,
        y: bs.y,
        radius: bs.radius,
        restitution: 0.9,
        kickSpeed: bs.kickSpeed,
        color: bs.color,
        meta: {
          points: bs.points,
          label: bs.label,
          index: i,
        },
      });
      bumper.points = bs.points;
      bumper.label = bs.label;
      world.addCircle(bumper);
      bumpers.push(bumper);
    }

    // -------------------------------------------------------------------------
    // 5. Left Side Drop Target Bank (4 Targets in front of Left Backing Wall)
    // -------------------------------------------------------------------------
    const dropSpecs = [
      { id: 'drop_0', x1: 29, y1: 338, x2: 32.5, y2: 368, color: '#00ffaa' },
      { id: 'drop_1', x1: 33.5, y1: 375, x2: 37, y2: 405, color: '#00f0ff' },
      { id: 'drop_2', x1: 38, y1: 412, x2: 41.5, y2: 442, color: '#a855f7' },
      { id: 'drop_3', x1: 42.5, y1: 449, x2: 46, y2: 479, color: '#ff00aa' },
    ];

    const dropTargets = [];
    for (let i = 0; i < dropSpecs.length; i++) {
      const ds = dropSpecs[i];
      const seg = P.createSegment({
        id: ds.id,
        type: 'dropTarget',
        x1: ds.x1,
        y1: ds.y1,
        x2: ds.x2,
        y2: ds.y2,
        thickness: 3.5,
        restitution: 0.72,
        color: ds.color,
        active: true,
        meta: {
          index: i,
          points: 300,
        },
      });
      world.addSegment(seg);
      dropTargets.push({
        id: ds.id,
        index: i,
        segment: seg,
        dropped: false,
        flash: 0,
        dropAnim: 0,
        points: 300,
        color: ds.color,
      });
    }

    // -------------------------------------------------------------------------
    // 6. Right Side Cyber Power Target (Standup Neon Target)
    // -------------------------------------------------------------------------
    const powerTarget = P.createSegment({
      id: 'power_target',
      type: 'powerTarget',
      x1: 421,
      y1: 355,
      x2: 413,
      y2: 415,
      thickness: 4,
      restitution: 0.95,
      color: '#ffd700',
      meta: {
        flash: 0,
        points: 350,
      },
    });
    world.addSegment(powerTarget);

    // -------------------------------------------------------------------------
    // 7. Left & Right Inlane Guides & Triangular Slingshots
    // -------------------------------------------------------------------------
    const inlaneSpecs = [
      { id: 'inlane_left_vert', x1: 58, y1: 575, x2: 58, y2: 696, color: '#00f0ff' },
      // Tangent to top surface of left flipper base (pivot 133,738, baseRadius 11) so ball glides smoothly with zero pivot pocket
      { id: 'inlane_left_feed', x1: 58, y1: 696, x2: 136.8, y2: 730.4, color: '#00f0ff' },
      { id: 'inlane_right_vert', x1: 388, y1: 575, x2: 388, y2: 696, color: '#ff00aa' },
      // Symmetric mirror tangent to top surface of right flipper base (pivot 313,738, baseRadius 11)
      { id: 'inlane_right_feed', x1: 388, y1: 696, x2: 309.2, y2: 730.4, color: '#ff00aa' },
    ];
    for (let i = 0; i < inlaneSpecs.length; i++) {
      const is = inlaneSpecs[i];
      const seg = P.createSegment({
        id: is.id,
        type: 'guide',
        x1: is.x1,
        y1: is.y1,
        x2: is.x2,
        y2: is.y2,
        thickness: 2.5,
        restitution: 0.35,
        color: is.color,
      });
      world.addSegment(seg);
      inlaneGuides.push(seg);
    }

    addPost({
      id: 'inlane_left_post',
      x: 58,
      y: 575,
      radius: 4,
      restitution: 0.65,
      color: '#00f0ff',
    });
    addPost({
      id: 'inlane_right_post',
      x: 388,
      y: 575,
      radius: 4,
      restitution: 0.65,
      color: '#ff00aa',
    });

    function buildSlingshot(spec) {
      const A = spec.A;
      const B = spec.B;
      const C = spec.C;

      const activeSegment = P.createSegment({
        id: spec.id,
        type: 'slingshot',
        x1: A.x,
        y1: A.y,
        x2: C.x,
        y2: C.y,
        thickness: 3,
        restitution: 0.85,
        kickImpulse: 640,
        kickDirX: spec.kickDirX,
        kickDirY: spec.kickDirY,
        color: spec.color,
        meta: {
          side: spec.side,
          slingshotId: spec.id,
        },
      });
      world.addSegment(activeSegment);

      const passiveAB = P.createSegment({
        id: spec.id + '_back',
        type: 'wall',
        x1: A.x,
        y1: A.y,
        x2: B.x,
        y2: B.y,
        thickness: 2.5,
        restitution: 0.72,
        color: '#a855f7',
      });
      const passiveBC = P.createSegment({
        id: spec.id + '_bottom',
        type: 'wall',
        x1: B.x,
        y1: B.y,
        x2: C.x,
        y2: C.y,
        thickness: 2.5,
        restitution: 0.72,
        color: '#a855f7',
      });
      world.addSegment(passiveAB);
      world.addSegment(passiveBC);

      const pA = addPost({
        id: spec.id + '_post_a',
        x: A.x,
        y: A.y,
        radius: 4,
        restitution: 0.75,
        color: spec.color,
      });
      const pB = addPost({
        id: spec.id + '_post_b',
        x: B.x,
        y: B.y,
        radius: 4,
        restitution: 0.72,
        color: '#a855f7',
      });
      const pC = addPost({
        id: spec.id + '_post_c',
        x: C.x,
        y: C.y,
        radius: 4,
        restitution: 0.75,
        color: spec.color,
      });

      return {
        id: spec.id,
        side: spec.side,
        vertices: [A, B, C],
        activeSegment: activeSegment,
        passiveSegments: [passiveAB, passiveBC],
        posts: [pA, pB, pC],
        flash: 0,
        color: spec.color,
      };
    }

    const slingshots = [
      buildSlingshot({
        id: 'sling_left',
        side: 'left',
        A: { x: 90, y: 560 },
        B: { x: 90, y: 646 },
        C: { x: 144, y: 678 },
        kickDirX: 0.909,
        kickDirY: -0.416,
        color: '#ff00aa',
      }),
      buildSlingshot({
        id: 'sling_right',
        side: 'right',
        A: { x: 356, y: 560 },
        B: { x: 356, y: 646 },
        C: { x: 302, y: 678 },
        kickDirX: -0.909,
        kickDirY: -0.416,
        color: '#00f0ff',
      }),
    ];

    // -------------------------------------------------------------------------
    // 8. Left & Right Flippers
    // -------------------------------------------------------------------------
    const leftFlipper = P.createFlipper({
      id: 'flipper_left',
      side: 'left',
      pivotX: 133,
      pivotY: 738,
      length: 74,
      baseRadius: 11,
      tipRadius: 6.5,
      restAngle: 0.46,
      upAngle: -0.54,
      color: '#00f0ff',
    });

    const rightFlipper = P.createFlipper({
      id: 'flipper_right',
      side: 'right',
      pivotX: 313,
      pivotY: 738,
      length: 74,
      baseRadius: 11,
      tipRadius: 6.5,
      restAngle: Math.PI - 0.46,
      upAngle: Math.PI + 0.54,
      color: '#ff00aa',
    });

    world.addFlipper(leftFlipper);
    world.addFlipper(rightFlipper);

    // -------------------------------------------------------------------------
    // 9. Playfield Sensors (Drain & Shooter Exit)
    // -------------------------------------------------------------------------
    const drainSensor = world.addSensor({
      id: 'drain',
      type: 'drain',
      x: 100,
      y: 804,
      width: 250,
      height: 40,
    });

    const shooterExitSensor = world.addSensor({
      id: 'shooter_exit',
      type: 'shooterExit',
      x: 370,
      y: 40,
      width: 65,
      height: 145,
    });

    // -------------------------------------------------------------------------
    // 10. Structured Table Descriptor
    // -------------------------------------------------------------------------
    return {
      width: WIDTH,
      height: HEIGHT,
      midX: MID_X,
      ballRadius: BALL_RADIUS,
      world: world,
      plunger: plunger,
      plungerSegment: plungerSegment,
      oneWayGate: oneWayGate,
      gate: oneWayGate,
      rollovers: rollovers,
      bumpers: bumpers,
      dropTargets: dropTargets,
      powerTarget: powerTarget,
      slingshots: slingshots,
      flippers: {
        left: leftFlipper,
        right: rightFlipper,
      },
      sensors: {
        drain: drainSensor,
        shooterExit: shooterExitSensor,
        rollovers: rolloverSensors,
      },
      posts: dividerPosts,
      archSegments: archSegments,
      decor: {
        archCenter: archConfig,
        plungerLane: {
          x1: 428,
          x2: 462,
          topY: 196,
          bottomY: 795,
        },
        inlaneGuides: inlaneGuides,
        outerWalls: outerWalls,
        dividerPosts: dividerPosts,
        rolloverDividers: rolloverDividers,
        multiballPorts: MULTIBALL_PORTS.map(function (p) {
          return { x: p.x, y: p.y, vx: p.vx, vy: p.vy };
        }),
      },
    };
  }

  /**
   * Update spring plunger charging, release impulse, and flash decay.
   */
  function updatePlunger(table, world, dt, isHolding) {
    if (!table || !table.plunger) {
      return { launched: false, charge: 0 };
    }

    const plunger = table.plunger;
    const seg = table.plungerSegment || plunger.segment;
    const safeDt = dt > 0 ? dt : 0;

    if (isHolding) {
      plunger.charging = true;
      plunger.charge = Math.min(1, plunger.charge + safeDt * 1.15);
      plunger.currentY = plunger.restY + plunger.charge * plunger.maxPull;
      if (seg) {
        seg.y1 = plunger.currentY;
        seg.y2 = plunger.currentY;
      }
      if (plunger.releaseFlash > 0) {
        plunger.releaseFlash = Math.max(0, plunger.releaseFlash - safeDt * 2.8);
      }
      return { launched: false, charge: plunger.charge };
    }

    if (plunger.charging && plunger.charge > 0.04) {
      const launchedCharge = plunger.charge;
      const speed = 760 + launchedCharge * 700;

      if (world && world.balls) {
        for (let i = 0; i < world.balls.length; i++) {
          const ball = world.balls[i];
          if (!ball.active) continue;
          if (ball.x > 425 && ball.y > 600) {
            ball.vy = -speed;
            ball.vx = 0;
            ball.y = Math.min(ball.y, plunger.restY - ball.radius - 3);
          }
        }
      }

      plunger.charge = 0;
      plunger.charging = false;
      plunger.currentY = plunger.restY;
      if (seg) {
        seg.y1 = plunger.restY;
        seg.y2 = plunger.restY;
      }
      plunger.releaseFlash = 1.0;

      return {
        launched: true,
        power: launchedCharge,
        speed: speed,
      };
    }

    // Release below launch threshold or idle state
    if (plunger.charging || plunger.charge > 0 || plunger.currentY !== plunger.restY) {
      plunger.charge = 0;
      plunger.charging = false;
      plunger.currentY = plunger.restY;
      if (seg) {
        seg.y1 = plunger.restY;
        seg.y2 = plunger.restY;
      }
    }

    if (plunger.releaseFlash > 0) {
      plunger.releaseFlash = Math.max(0, plunger.releaseFlash - safeDt * 2.8);
    }

    return { launched: false, charge: plunger.charge };
  }

  /**
   * Immediately restore the plunger to its uncharged resting position.
   */
  function resetPlunger(table) {
    if (!table || !table.plunger) return;
    const plunger = table.plunger;
    const seg = table.plungerSegment || plunger.segment;
    plunger.charge = 0;
    plunger.charging = false;
    plunger.currentY = plunger.restY;
    plunger.releaseFlash = 0;
    if (seg) {
      seg.y1 = plunger.restY;
      seg.y2 = plunger.restY;
    }
  }

  /**
   * Smoothly decay transient hit/flash/animation visual states on all table elements.
   */
  function decayVisuals(table, dt) {
    if (!table || !dt || dt <= 0) return;

    // Pop bumpers pulse
    if (table.bumpers) {
      for (let i = 0; i < table.bumpers.length; i++) {
        const b = table.bumpers[i];
        if (b.pulse > 0) {
          b.pulse = Math.max(0, b.pulse - dt * 5.0);
        }
      }
    }

    // Slingshots flash
    if (table.slingshots) {
      for (let i = 0; i < table.slingshots.length; i++) {
        const s = table.slingshots[i];
        if (s.flash > 0) {
          s.flash = Math.max(0, s.flash - dt * 3.2);
        }
      }
    }

    // Rollover lanes flash
    if (table.rollovers) {
      for (let i = 0; i < table.rollovers.length; i++) {
        const r = table.rollovers[i];
        if (r.flash > 0) {
          r.flash = Math.max(0, r.flash - dt * 3.5);
        }
      }
    }

    // Drop targets flash & smooth drop/raise animation
    if (table.dropTargets) {
      const easeFactor = Math.min(1, dt * 10);
      for (let i = 0; i < table.dropTargets.length; i++) {
        const t = table.dropTargets[i];
        if (t.flash > 0) {
          t.flash = Math.max(0, t.flash - dt * 4.5);
        }
        const targetAnim = t.dropped ? 1 : 0;
        const diff = targetAnim - t.dropAnim;
        if (Math.abs(diff) < 0.002) {
          t.dropAnim = targetAnim;
        } else {
          t.dropAnim += diff * easeFactor;
        }
      }
    }

    // One-way shooter gate swing animation
    const gate = table.oneWayGate || table.gate;
    if (gate && gate.meta && gate.meta.openAmount > 0) {
      gate.meta.openAmount = Math.max(0, gate.meta.openAmount - dt * 3.8);
    }

    // Right standup power target flash
    if (table.powerTarget && table.powerTarget.meta && table.powerTarget.meta.flash > 0) {
      table.powerTarget.meta.flash = Math.max(0, table.powerTarget.meta.flash - dt * 4.2);
    }

    // Plunger release flash
    if (table.plunger && table.plunger.releaseFlash > 0) {
      table.plunger.releaseFlash = Math.max(0, table.plunger.releaseFlash - dt * 2.2);
    }
  }

  root.CyberTable = {
    WIDTH: WIDTH,
    HEIGHT: HEIGHT,
    MID_X: MID_X,
    BALL_RADIUS: BALL_RADIUS,
    PLUNGER_X: PLUNGER_X,
    PLUNGER_REST_Y: PLUNGER_REST_Y,
    PLUNGER_MAX_PULL: PLUNGER_MAX_PULL,
    BALL_SPAWN_X: BALL_SPAWN_X,
    BALL_SPAWN_Y: BALL_SPAWN_Y,
    MULTIBALL_PORTS: MULTIBALL_PORTS,
    buildTable: buildTable,
    updatePlunger: updatePlunger,
    resetPlunger: resetPlunger,
    decayVisuals: decayVisuals,
  };
})(typeof window !== 'undefined' ? window : globalThis);
