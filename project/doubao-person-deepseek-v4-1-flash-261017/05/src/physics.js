/*
 * Heptagon Kinetic Lab — pure JavaScript 2D physics core.
 * No external physics libraries. Coordinate system: x right, y down (screen space),
 * so positive angular velocity / spin appears clockwise.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.HeptagonPhysics = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TAU = Math.PI * 2;
  const EPSILON = 1e-9;

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  function wrapAngle(angle) {
    const wrapped = angle % TAU;
    return wrapped < 0 ? wrapped + TAU : wrapped;
  }

  function createSimulation(options) {
    const opts = options || {};
    const sides = opts.sides || 7;
    return {
      container: {
        cx: opts.cx != null ? opts.cx : 0,
        cy: opts.cy != null ? opts.cy : 0,
        radius: opts.radius != null ? opts.radius : 300,
        sides: sides,
        rotation: opts.rotation != null ? opts.rotation : 0,
        angularVelocity: opts.angularVelocity != null ? opts.angularVelocity : 0,
        gravity: opts.gravity != null ? opts.gravity : 800,
        restitution: opts.restitution != null ? opts.restitution : 0.86,
        wallFriction: opts.wallFriction != null ? opts.wallFriction : 0.42
      },
      balls: [],
      ballRestitution: opts.ballRestitution != null ? opts.ballRestitution : 1,
      ballFriction: opts.ballFriction != null ? opts.ballFriction : 0.16,
      ballPositionCorrection: opts.ballPositionCorrection != null ? opts.ballPositionCorrection : 0.82,
      substeps: opts.substeps != null ? opts.substeps : 8,
      airDrag: opts.airDrag != null ? opts.airDrag : 0.012,
      spinDrag: opts.spinDrag != null ? opts.spinDrag : 0.05,
      wallPositionSlop: opts.wallPositionSlop != null ? opts.wallPositionSlop : 0.002,
      maxSpeed: opts.maxSpeed != null ? opts.maxSpeed : 3200,
      maxSpin: opts.maxSpin != null ? opts.maxSpin : 80,
      time: 0
    };
  }

  function setBallRadius(ball, radius) {
    ball.radius = radius;
    ball.mass = radius * radius;
    ball.inertia = 0.5 * ball.mass * radius * radius;
    ball.invMass = 1 / ball.mass;
    ball.invInertia = 1 / ball.inertia;
    return ball;
  }

  function createBall(options) {
    const opts = options || {};
    const radius = opts.radius != null ? opts.radius : 18;
    const mass = opts.mass != null ? opts.mass : radius * radius;
    const inertia = opts.inertia != null ? opts.inertia : 0.5 * mass * radius * radius;
    const ball = {
      id: opts.id != null ? opts.id : opts.number != null ? opts.number : 0,
      number: opts.number != null ? opts.number : 1,
      x: opts.x != null ? opts.x : 0,
      y: opts.y != null ? opts.y : 0,
      vx: opts.vx != null ? opts.vx : 0,
      vy: opts.vy != null ? opts.vy : 0,
      radius: radius,
      mass: mass,
      inertia: inertia,
      invMass: 1 / mass,
      invInertia: 1 / inertia,
      spin: opts.spin != null ? opts.spin : 0,
      angle: opts.angle != null ? opts.angle : 0,
      color: opts.color || '#7dd3fc',
      pop: 1
    };
    return ball;
  }

  function getContainerMetrics(container) {
    const inradius = container.radius * Math.cos(Math.PI / container.sides);
    return {
      inradius: inradius,
      sideLength: 2 * container.radius * Math.sin(Math.PI / container.sides)
    };
  }

  function getVertices(container) {
    const vertices = [];
    for (let i = 0; i < container.sides; i += 1) {
      const angle = container.rotation + (i * TAU) / container.sides;
      vertices.push({
        x: container.cx + Math.cos(angle) * container.radius,
        y: container.cy + Math.sin(angle) * container.radius
      });
    }
    return vertices;
  }

  function getEdges(container) {
    const vertices = getVertices(container);
    const edges = [];
    for (let i = 0; i < vertices.length; i += 1) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.hypot(dx, dy);
      let nx = -dy / length;
      let ny = dx / length;
      // The inward normal must point from the wall toward the polygon center.
      if (nx * (container.cx - a.x) + ny * (container.cy - a.y) < 0) {
        nx = -nx;
        ny = -ny;
      }
      edges.push({
        index: i,
        a: a,
        b: b,
        length: length,
        normal: { x: nx, y: ny },
        // Right-handed tangent in screen space: t = perp(n) = (-ny, nx).
        tangent: { x: -ny, y: nx }
      });
    }
    return edges;
  }

  function closestPointOnSegment(point, a, b) {
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lengthSq = abx * abx + aby * aby;
    let t = 0;
    if (lengthSq > EPSILON) {
      t = ((point.x - a.x) * abx + (point.y - a.y) * aby) / lengthSq;
      t = clamp(t, 0, 1);
    }
    const x = a.x + abx * t;
    const y = a.y + aby * t;
    return {
      point: { x: x, y: y },
      t: t,
      distance: Math.hypot(point.x - x, point.y - y)
    };
  }

  function signedDistanceToEdge(point, edge) {
    return (
      (point.x - edge.a.x) * edge.normal.x +
      (point.y - edge.a.y) * edge.normal.y
    );
  }

  function getBallWallContact(ball, edge, radius) {
    const r = radius != null ? radius : ball.radius;
    const closest = closestPointOnSegment(ball, edge.a, edge.b);
    const signed = signedDistanceToEdge(ball, edge);
    const closestDistance = closest.distance;

    // The ball center has crossed the wall plane (tunneling, or wall swept into it):
    // always push it back along the inward normal with full penetration depth.
    if (signed < 0) {
      return {
        edgeIndex: edge.index,
        edge: edge,
        point: closest.point,
        normal: { x: edge.normal.x, y: edge.normal.y },
        penetration: r - signed,
        signedDistance: signed,
        closestDistance: closestDistance
      };
    }

    if (closestDistance < r) {
      const dx = ball.x - closest.point.x;
      const dy = ball.y - closest.point.y;
      const invDist = closestDistance > EPSILON ? 1 / closestDistance : 0;
      const nx = closestDistance > EPSILON ? dx * invDist : edge.normal.x;
      const ny = closestDistance > EPSILON ? dy * invDist : edge.normal.y;
      return {
        edgeIndex: edge.index,
        edge: edge,
        point: closest.point,
        normal: { x: nx, y: ny },
        penetration: r - closestDistance,
        signedDistance: signed,
        closestDistance: closestDistance
      };
    }

    // Half-plane containment guard for points inside near a vertex, where the exact
    // segment distance can remain outside r while a wall plane already cuts the circle.
    if (signed < r) {
      return {
        edgeIndex: edge.index,
        edge: edge,
        point: closest.point,
        normal: { x: edge.normal.x, y: edge.normal.y },
        penetration: r - signed,
        signedDistance: signed,
        closestDistance: closestDistance
      };
    }

    return null;
  }

  function getMinSignedDistance(sim, ball) {
    const edges = getEdges(sim.container);
    let min = Infinity;
    for (let i = 0; i < edges.length; i += 1) {
      const distance = signedDistanceToEdge(ball, edges[i]);
      if (distance < min) min = distance;
    }
    return min;
  }

  function isCircleInside(sim, x, y, radius, tolerance) {
    const tol = tolerance != null ? tolerance : 0.05;
    const edges = getEdges(sim.container);
    const point = { x: x, y: y };
    for (let i = 0; i < edges.length; i += 1) {
      if (signedDistanceToEdge(point, edges[i]) < radius - tol) return false;
    }
    return true;
  }

  function clampKinematics(ball, sim) {
    const speedSq = ball.vx * ball.vx + ball.vy * ball.vy;
    const maxSpeedSq = sim.maxSpeed * sim.maxSpeed;
    if (speedSq > maxSpeedSq) {
      const scale = sim.maxSpeed / Math.sqrt(speedSq);
      ball.vx *= scale;
      ball.vy *= scale;
    }
    ball.spin = clamp(ball.spin, -sim.maxSpin, sim.maxSpin);
    if (!Number.isFinite(ball.x) || !Number.isFinite(ball.y)) {
      ball.x = sim.container.cx;
      ball.y = sim.container.cy;
      ball.vx = 0;
      ball.vy = 0;
      ball.spin = 0;
    }
  }

  function resolveWallForBall(sim, ball, substepIndex, events) {
    const container = sim.container;
    const edges = getEdges(container);
    const restitution = container.restitution;
    const friction = container.wallFriction;
    let deepestImpulse = 0;

    // A ball can touch two edges near a corner. Resolve the deepest contact repeatedly
    // so correction along one wall cannot leave the circle stuck inside its neighbour.
    for (let iteration = 0; iteration < 5; iteration += 1) {
      let best = null;
      for (let i = 0; i < edges.length; i += 1) {
        const contact = getBallWallContact(ball, edges[i]);
        if (contact && (!best || contact.penetration > best.penetration)) {
          best = contact;
        }
      }
      if (!best) break;

      const nx = best.normal.x;
      const ny = best.normal.y;
      const tx = -ny;
      const ty = nx;
      const contactX = best.point.x;
      const contactY = best.point.y;

      // Surface velocity of the rotating wall at the contact point: v_wall = omega x r.
      const rx = contactX - container.cx;
      const ry = contactY - container.cy;
      const wallVx = -container.angularVelocity * ry;
      const wallVy = container.angularVelocity * rx;

      // Ball contact point is at center - n * radius. Its velocity includes spin.
      const rcx = -nx * ball.radius;
      const rcy = -ny * ball.radius;
      const ballContactVx = ball.vx + ball.spin * -rcy;
      const ballContactVy = ball.vy + ball.spin * rcx;

      const relVx = ballContactVx - wallVx;
      const relVy = ballContactVy - wallVy;
      const vn = relVx * nx + relVy * ny;

      if (vn < 0) {
        const normalImpulse = -(1 + restitution) * vn * ball.mass;
        ball.vx += normalImpulse * ball.invMass * nx;
        ball.vy += normalImpulse * ball.invMass * ny;

        // Coulomb friction couples tangential wall motion to ball translation and spin.
        const vt = relVx * tx + relVy * ty;
        const tangentialInvMass =
          ball.invMass + ball.radius * ball.radius * ball.invInertia;
        let tangentialImpulse = -vt / tangentialInvMass;
        const maxFrictionImpulse = friction * normalImpulse;
        tangentialImpulse = clamp(
          tangentialImpulse,
          -maxFrictionImpulse,
          maxFrictionImpulse
        );

        ball.vx += tangentialImpulse * ball.invMass * tx;
        ball.vy += tangentialImpulse * ball.invMass * ty;
        ball.spin += -ball.radius * tangentialImpulse * ball.invInertia;
        clampKinematics(ball, sim);

        if (normalImpulse > deepestImpulse) deepestImpulse = normalImpulse;
        events.push({
          type: 'wall',
          ballId: ball.id,
          ballNumber: ball.number,
          edgeIndex: best.edgeIndex,
          x: contactX,
          y: contactY,
          nx: nx,
          ny: ny,
          speed: -vn,
          impulse: normalImpulse,
          tangentialImpulse: tangentialImpulse,
          substep: substepIndex
        });
      }

      const correction = best.penetration + sim.wallPositionSlop;
      ball.x += nx * correction;
      ball.y += ny * correction;
    }

    return deepestImpulse;
  }

  function resolveBallCollisions(sim, substepIndex, events) {
    const balls = sim.balls;
    const restitution = sim.ballRestitution;
    const friction = sim.ballFriction;
    const positionCorrection = sim.ballPositionCorrection;

    for (let i = 0; i < balls.length; i += 1) {
      const a = balls[i];
      for (let j = i + 1; j < balls.length; j += 1) {
        const b = balls[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const sumRadius = a.radius + b.radius;
        const distSq = dx * dx + dy * dy;
        if (distSq >= sumRadius * sumRadius) continue;

        let dist = Math.sqrt(distSq);
        let nx;
        let ny;
        if (dist > EPSILON) {
          nx = dx / dist;
          ny = dy / dist;
        } else {
          // Perfectly coincident centers: choose a deterministic separation axis.
          nx = 1;
          ny = 0;
          dist = 0;
        }

        const overlap = sumRadius - dist;
        const invMassSum = a.invMass + b.invMass;
        const contactX = a.x + nx * (a.radius - overlap * 0.5);
        const contactY = a.y + ny * (a.radius - overlap * 0.5);

        // Split positional correction by inverse mass so overlapping balls separate evenly.
        const correction = (overlap * positionCorrection) / invMassSum;
        a.x -= nx * correction * a.invMass;
        a.y -= ny * correction * a.invMass;
        b.x += nx * correction * b.invMass;
        b.y += ny * correction * b.invMass;

        // Normal impulse: equal and opposite, conserving linear momentum.
        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn >= 0) continue;

        const normalImpulse = (-(1 + restitution) * vn) / invMassSum;
        a.vx -= normalImpulse * a.invMass * nx;
        a.vy -= normalImpulse * a.invMass * ny;
        b.vx += normalImpulse * b.invMass * nx;
        b.vy += normalImpulse * b.invMass * ny;

        // Tangential friction at the contact points transfers spin between balls while
        // keeping total linear and angular momentum conserved.
        const tx = -ny;
        const ty = nx;
        const tangentialRelativeVelocity =
          rvx * tx + rvy * ty - (b.spin * b.radius + a.spin * a.radius);
        const tangentialInvMass =
          invMassSum +
          a.radius * a.radius * a.invInertia +
          b.radius * b.radius * b.invInertia;
        let tangentialImpulse = -tangentialRelativeVelocity / tangentialInvMass;
        const maxFrictionImpulse = friction * normalImpulse;
        tangentialImpulse = clamp(
          tangentialImpulse,
          -maxFrictionImpulse,
          maxFrictionImpulse
        );

        if (tangentialImpulse !== 0) {
          // Impulse on B is +jt * t; the equal/opposite impulse on A is -jt * t.
          b.vx += tangentialImpulse * b.invMass * tx;
          b.vy += tangentialImpulse * b.invMass * ty;
          a.vx -= tangentialImpulse * a.invMass * tx;
          a.vy -= tangentialImpulse * a.invMass * ty;

          // Torque = r_contact x impulse = -radius * jt on both balls.
          a.spin += -tangentialImpulse * a.radius * a.invInertia;
          b.spin += -tangentialImpulse * b.radius * b.invInertia;
          clampKinematics(a, sim);
          clampKinematics(b, sim);
        }

        events.push({
          type: 'ball',
          aId: a.id,
          bId: b.id,
          aNumber: a.number,
          bNumber: b.number,
          x: contactX,
          y: contactY,
          nx: nx,
          ny: ny,
          speed: -vn,
          impulse: normalImpulse,
          tangentialImpulse: tangentialImpulse,
          substep: substepIndex
        });
      }
    }
  }

  /*
   * Advance the simulation by dt seconds. Each frame is split into physical substeps
   * so fast balls cannot tunnel through moving walls; wall position correction is applied
   * after every contact resolution.
   */
  function step(sim, dt) {
    const result = { wallHits: [], ballHits: [] };
    if (!(dt > 0)) return result;

    const frameDt = Math.min(dt, 0.05);
    const substeps = Math.max(1, Math.floor(sim.substeps || 8));
    const h = frameDt / substeps;
    const container = sim.container;

    for (let sub = 0; sub < substeps; sub += 1) {
      // 1. Container rotates at a constant angular velocity.
      container.rotation = wrapAngle(
        container.rotation + container.angularVelocity * h
      );

      // 2. Integrate free motion (gravity + tiny air/spin drag).
      const linearDamping = Math.exp(-sim.airDrag * h);
      const spinDamping = Math.exp(-sim.spinDrag * h);
      for (let i = 0; i < sim.balls.length; i += 1) {
        const ball = sim.balls[i];
        ball.vy += container.gravity * h;
        ball.vx *= linearDamping;
        ball.vy *= linearDamping;
        ball.spin *= spinDamping;
        ball.x += ball.vx * h;
        ball.y += ball.vy * h;
        ball.angle = wrapAngle(ball.angle + ball.spin * h);
        clampKinematics(ball, sim);
      }

      // 3. Sequential impulse solver: ball-ball pairs first, then rotating walls last
      //    (so wall containment always wins). Two passes settle wall/ball corner stacks.
      for (let solverPass = 0; solverPass < 2; solverPass += 1) {
        resolveBallCollisions(sim, sub, result.ballHits);
        for (let i = 0; i < sim.balls.length; i += 1) {
          resolveWallForBall(sim, sim.balls[i], sub, result.wallHits);
        }
      }

      sim.time += h;
    }

    return result;
  }

  return {
    TAU: TAU,
    clamp: clamp,
    wrapAngle: wrapAngle,
    createSimulation: createSimulation,
    createBall: createBall,
    setBallRadius: setBallRadius,
    getContainerMetrics: getContainerMetrics,
    getVertices: getVertices,
    getEdges: getEdges,
    closestPointOnSegment: closestPointOnSegment,
    signedDistanceToEdge: signedDistanceToEdge,
    getBallWallContact: getBallWallContact,
    getMinSignedDistance: getMinSignedDistance,
    isCircleInside: isCircleInside,
    resolveBallCollisions: resolveBallCollisions,
    step: step
  };
});