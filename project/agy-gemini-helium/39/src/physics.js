(function (global) {
  'use strict';

  var C = global.PoolConstants;

  // Rotate a ball's 3x3 orientation matrix around horizontal roll axis perpendicular to (dx, dy)
  function applyRollRotation(rot, dx, dy, radius) {
    var dist = Math.hypot(dx, dy);
    if (dist < 1e-6 || !rot) return;
    var angle = dist / radius;
    // Axis of rotation for rolling without slipping on z-up plane: (-dy/dist, dx/dist, 0)
    var ux = -dy / dist;
    var uy = dx / dist;
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    var t = 1 - c;

    // Rodrigues rotation matrix R (uz = 0)
    var r00 = t * ux * ux + c;
    var r01 = t * ux * uy;
    var r02 = s * uy;
    var r10 = t * ux * uy;
    var r11 = t * uy * uy + c;
    var r12 = -s * ux;
    var r20 = -s * uy;
    var r21 = s * ux;
    var r22 = c;

    // M' = R * M
    var m00 = rot[0], m01 = rot[1], m02 = rot[2];
    var m10 = rot[3], m11 = rot[4], m12 = rot[5];
    var m20 = rot[6], m21 = rot[7], m22 = rot[8];

    rot[0] = r00 * m00 + r01 * m10 + r02 * m20;
    rot[1] = r00 * m01 + r01 * m11 + r02 * m21;
    rot[2] = r00 * m02 + r01 * m12 + r02 * m22;
    rot[3] = r10 * m00 + r11 * m10 + r12 * m20;
    rot[4] = r10 * m01 + r11 * m11 + r12 * m21;
    rot[5] = r10 * m02 + r11 * m12 + r12 * m22;
    rot[6] = r20 * m00 + r21 * m10 + r22 * m20;
    rot[7] = r20 * m01 + r21 * m11 + r22 * m21;
    rot[8] = r20 * m02 + r21 * m12 + r22 * m22;
  }

  function isActiveBall(b) {
    return !b.pocketed && !b.sinking;
  }

  function closestPointOnSegment(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-12) return { x: x1, y: y1, t: 0 };
    var t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    return { x: x1 + t * dx, y: y1 + t * dy, t: t };
  }

  function isNearAnyPocketMouth(x, y) {
    var pockets = C.POCKETS;
    for (var i = 0; i < pockets.length; i++) {
      var p = pockets[i];
      var dx = x - p.x;
      var dy = y - p.y;
      var limit = p.captureRadius + C.BALL_RADIUS + 24;
      if (dx * dx + dy * dy < limit * limit) return true;
    }
    return false;
  }

  function resolveBallBallCollisions(balls, events, options) {
    var restitution = (options && typeof options.ballRestitution === 'number')
      ? options.ballRestitution
      : C.BALL_RESTITUTION;
    var n = balls.length;

    // Two relaxation iterations for tight rack breaks eliminate cascading overlap/sticking
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < n; i++) {
        var a = balls[i];
        if (!isActiveBall(a)) continue;

        for (var j = i + 1; j < n; j++) {
          var b = balls[j];
          if (!isActiveBall(b)) continue;

          var dx = b.x - a.x;
          var dy = b.y - a.y;
          var minDist = a.r + b.r;
          var distSq = dx * dx + dy * dy;

          if (distSq >= minDist * minDist) continue;

          var dist = Math.sqrt(distSq);
          var nx, ny;
          if (dist < 1e-8) {
            // Degenerate exact overlap: deterministic separation
            nx = 1;
            ny = 0;
            dist = 0;
          } else {
            nx = dx / dist;
            ny = dy / dist;
          }

          // 1) Immediately separate overlap equally (plus tiny epsilon to prevent re-sticking)
          var overlap = minDist - dist;
          if (overlap > 0) {
            var corr = overlap * 0.5 + 0.002;
            a.x -= nx * corr;
            a.y -= ny * corr;
            b.x += nx * corr;
            b.y += ny * corr;
          }

          // 2) Exchange normal velocity component for equal-mass 2D elastic collision
          var rvx = b.vx - a.vx;
          var rvy = b.vy - a.vy;
          var velAlongNormal = rvx * nx + rvy * ny;

          if (velAlongNormal < 0) {
            // Impulse magnitude for equal masses m1 = m2 = 1: j = -(1 + e) * vn / 2
            var impulse = -(1 + restitution) * velAlongNormal * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;

            if (events) {
              var impactSpeed = -velAlongNormal;
              if (impactSpeed > 4) {
                events.push({
                  type: 'ballHit',
                  a: a.id,
                  b: b.id,
                  speed: impactSpeed,
                  x: (a.x + b.x) * 0.5,
                  y: (a.y + b.y) * 0.5
                });
              }
            }
          }
        }
      }
    }
  }

  function resolveRailCollisions(balls, events, options) {
    var railRest = (options && typeof options.railRestitution === 'number')
      ? options.railRestitution
      : C.RAIL_RESTITUTION;
    var jawRest = (options && typeof options.jawRestitution === 'number')
      ? options.jawRestitution
      : C.JAW_RESTITUTION;

    var segments = C.SEGMENTS;
    var jawArcs = C.JAW_ARCS;

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(b)) continue;

      // First check straight cushion rails and beveled jaw walls
      for (var s = 0; s < segments.length; s++) {
        var seg = segments[s];
        var cp = closestPointOnSegment(b.x, b.y, seg.x1, seg.y1, seg.x2, seg.y2);
        var dx = b.x - cp.x;
        var dy = b.y - cp.y;
        var distSq = dx * dx + dy * dy;

        if (distSq >= b.r * b.r) continue;

        // Avoid catching the back of straight cushion rail ends from inside a pocket mouth
        if (seg.kind === 'rail' && (cp.t === 0 || cp.t === 1)) {
          continue;
        }

        var dist = Math.sqrt(distSq);
        var nx, ny;
        if (dist < 1e-8) {
          nx = seg.nx;
          ny = seg.ny;
          dist = 0;
        } else {
          nx = dx / dist;
          ny = dy / dist;
        }

        // For straight rails, keep normal oriented onto the table bed if ball somehow got deep
        if (seg.kind === 'rail') {
          if (nx * seg.nx + ny * seg.ny < 0) {
            nx = seg.nx;
            ny = seg.ny;
            dist = -dist;
          }
        }

        var overlap = b.r - dist;
        if (overlap > 0) {
          b.x += nx * (overlap + 0.002);
          b.y += ny * (overlap + 0.002);
        }

        var vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          var rest = seg.kind === 'jaw' ? jawRest : railRest;
          b.vx -= (1 + rest) * vn * nx;
          b.vy -= (1 + rest) * vn * ny;

          if (events && -vn > 4) {
            events.push({
              type: 'railHit',
              ball: b.id,
              kind: seg.kind,
              railId: seg.id,
              speed: -vn,
              x: cp.x,
              y: cp.y
            });
          }
        }
      }

      // Check rounded jaw tip circles (C1-smooth cushion corner ends)
      for (var j = 0; j < jawArcs.length; j++) {
        var arc = jawArcs[j];
        var adx = b.x - arc.x;
        var ady = b.y - arc.y;
        var minDist = b.r + arc.r;
        var aDistSq = adx * adx + ady * ady;
        if (aDistSq >= minDist * minDist) continue;

        var aDist = Math.sqrt(aDistSq);
        var anx, any;
        if (aDist < 1e-8) {
          anx = 0;
          any = arc.y < C.TABLE_HEIGHT * 0.5 ? 1 : -1;
          aDist = 0;
        } else {
          anx = adx / aDist;
          any = ady / aDist;
        }

        var aOverlap = minDist - aDist;
        if (aOverlap > 0) {
          b.x += anx * (aOverlap + 0.002);
          b.y += any * (aOverlap + 0.002);
        }

        var avn = b.vx * anx + b.vy * any;
        if (avn < 0) {
          b.vx -= (1 + jawRest) * avn * anx;
          b.vy -= (1 + jawRest) * avn * any;

          if (events && -avn > 4) {
            events.push({
              type: 'railHit',
              ball: b.id,
              kind: 'jaw',
              railId: arc.id,
              speed: -avn,
              x: arc.x + anx * arc.r,
              y: arc.y + any * arc.r
            });
          }
        }
      }

      // Hard outer safety clamp so no numerical edge case can ever escape the table frame
      if (!isNearAnyPocketMouth(b.x, b.y)) {
        if (b.x < b.r) {
          b.x = b.r;
          if (b.vx < 0) b.vx = -b.vx * railRest;
        } else if (b.x > C.TABLE_WIDTH - b.r) {
          b.x = C.TABLE_WIDTH - b.r;
          if (b.vx > 0) b.vx = -b.vx * railRest;
        }
        if (b.y < b.r) {
          b.y = b.r;
          if (b.vy < 0) b.vy = -b.vy * railRest;
        } else if (b.y > C.TABLE_HEIGHT - b.r) {
          b.y = C.TABLE_HEIGHT - b.r;
          if (b.vy > 0) b.vy = -b.vy * railRest;
        }
      } else {
        // Safety bound behind pocket well so fast balls always get captured
        var wellLimit = 40;
        if (b.x < -wellLimit) b.x = -wellLimit;
        if (b.x > C.TABLE_WIDTH + wellLimit) b.x = C.TABLE_WIDTH + wellLimit;
        if (b.y < -wellLimit) b.y = -wellLimit;
        if (b.y > C.TABLE_HEIGHT + wellLimit) b.y = C.TABLE_HEIGHT + wellLimit;
      }
    }
  }

  function checkPocketCaptures(balls, events) {
    var pockets = C.POCKETS;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(b)) continue;

      for (var p = 0; p < pockets.length; p++) {
        var pocket = pockets[p];
        var dx = b.x - pocket.x;
        var dy = b.y - pocket.y;
        var dist = Math.hypot(dx, dy);

        // Capture once ball center rolls over pocket throat/capture ring
        // Or if a ball has already crossed out of the playing rectangle inside the pocket zone
        var escapedThroughMouth = (
          dist < pocket.captureRadius + 14 &&
          (b.x < 0 || b.x > C.TABLE_WIDTH || b.y < 0 || b.y > C.TABLE_HEIGHT)
        );

        if (dist <= pocket.captureRadius || escapedThroughMouth) {
          var speed = Math.hypot(b.vx, b.vy);
          b.sinking = true;
          b.sinkProgress = 0;
          b.sinkPocketId = pocket.id;
          b.sinkStartX = b.x;
          b.sinkStartY = b.y;
          b.sinkTargetX = pocket.x;
          b.sinkTargetY = pocket.y;
          b.vx = 0;
          b.vy = 0;

          if (events) {
            events.push({
              type: 'pocketDrop',
              ball: b.id,
              pocketId: pocket.id,
              speed: speed,
              x: pocket.x,
              y: pocket.y
            });
          }
          break;
        }
      }
    }
  }

  function updateSinkingBalls(balls, dt) {
    var sinkRate = 3.2; // ~0.31s smooth spiral drop into deep pocket well
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!b.sinking || b.pocketed) continue;

      b.sinkProgress += dt * sinkRate;
      if (b.sinkProgress >= 1) {
        b.sinkProgress = 1;
        b.sinking = false;
        b.pocketed = true;
        b.x = b.sinkTargetX;
        b.y = b.sinkTargetY;
        b.vx = 0;
        b.vy = 0;
      } else {
        // Ease-in-out curve pulling ball into center of dark pocket chute
        var t = b.sinkProgress;
        var ease = 1 - Math.pow(1 - t, 2.2);
        var prevX = b.x;
        var prevY = b.y;
        b.x = b.sinkStartX + (b.sinkTargetX - b.sinkStartX) * ease;
        b.y = b.sinkStartY + (b.sinkTargetY - b.sinkStartY) * ease;
        applyRollRotation(b.rot, b.x - prevX, b.y - prevY, b.r);
      }
    }
  }

  function applyClothFriction(balls, dt, options) {
    var decel = (options && typeof options.rollingDecel === 'number')
      ? options.rollingDecel
      : C.ROLLING_DECEL;
    var linearDamp = (options && typeof options.linearDamping === 'number')
      ? options.linearDamping
      : C.LINEAR_DAMPING;
    var stopThreshold = (options && typeof options.stopSpeed === 'number')
      ? options.stopSpeed
      : C.STOP_SPEED_THRESHOLD;

    var dampFactor = Math.exp(-linearDamp * dt);

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(b)) continue;

      var speed = Math.hypot(b.vx, b.vy);
      if (speed === 0) continue;

      // Combine Coulomb rolling deceleration + subtle proportional felt drag
      var newSpeed = speed * dampFactor - decel * dt;
      if (newSpeed <= stopThreshold) {
        b.vx = 0;
        b.vy = 0;
      } else {
        var ratio = newSpeed / speed;
        b.vx *= ratio;
        b.vy *= ratio;
      }
    }
  }

  function applyGentlePocketGravity(balls, dt) {
    // Subtle lip roll-in only when ball center is right on the pocket lip edge (inside mouth funnel)
    var pockets = C.POCKETS;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(b)) continue;
      for (var p = 0; p < pockets.length; p++) {
        var pocket = pockets[p];
        var dx = pocket.x - b.x;
        var dy = pocket.y - b.y;
        var dist = Math.hypot(dx, dy);
        var slopeStart = pocket.captureRadius + 7.5;
        if (dist > pocket.captureRadius && dist < slopeStart) {
          var t = (slopeStart - dist) / 7.5;
          var pull = 190 * t * dt / (dist || 1);
          b.vx += dx * pull;
          b.vy += dy * pull;
        }
      }
    }
  }

  // Advance physics by dt seconds using at least C.SUBSTEPS (12) sub-steps
  function step(balls, dt, options) {
    var safeDt = Math.min(Math.max(dt || 0, 0), 0.05);
    var substeps = (options && options.substeps) ? Math.max(8, options.substeps) : C.SUBSTEPS;
    var subDt = safeDt / substeps;
    var events = (options && options.events) ? options.events : [];
    var skipVisualRoll = Boolean(options && options.fastForward);

    if (safeDt <= 0) return events;

    for (var stepIdx = 0; stepIdx < substeps; stepIdx++) {
      // Integrate positions
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!isActiveBall(b)) continue;
        var dx = b.vx * subDt;
        var dy = b.vy * subDt;
        b.x += dx;
        b.y += dy;
        if (!skipVisualRoll && (dx !== 0 || dy !== 0)) {
          applyRollRotation(b.rot, dx, dy, b.r);
        }
      }

      // Resolve collisions & pockets
      resolveBallBallCollisions(balls, events, options);
      resolveRailCollisions(balls, events, options);
      applyGentlePocketGravity(balls, subDt);
      checkPocketCaptures(balls, events);
      applyClothFriction(balls, subDt, options);
    }

    if (options && options.fastForward) {
      // Complete sinking immediately during headless simulation
      for (var k = 0; k < balls.length; k++) {
        if (balls[k].sinking) {
          balls[k].sinking = false;
          balls[k].pocketed = true;
          balls[k].sinkProgress = 1;
        }
      }
    } else {
      updateSinkingBalls(balls, safeDt);
    }

    return events;
  }

  function areBallsStationary(balls, includeSinking) {
    var checkSink = includeSinking !== false;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (b.pocketed) continue;
      if (b.sinking) {
        if (checkSink) return false;
        continue;
      }
      if (b.vx !== 0 || b.vy !== 0) return false;
    }
    return true;
  }

  function getCueBall(balls) {
    for (var i = 0; i < balls.length; i++) {
      if (balls[i].id === 0) return balls[i];
    }
    return null;
  }

  function strikeCueBall(balls, dirX, dirY, speed) {
    var cue = getCueBall(balls);
    if (!cue || cue.pocketed || cue.sinking) return false;
    var len = Math.hypot(dirX, dirY);
    if (len < 1e-8) return false;
    var clamped = Math.min(Math.max(speed, 0), C.MAX_SHOT_SPEED);
    cue.vx = (dirX / len) * clamped;
    cue.vy = (dirY / len) * clamped;
    return true;
  }

  function isValidCuePlacement(balls, x, y, kitchenOnly) {
    var r = C.BALL_RADIUS;
    var minX = r + 1;
    var maxX = kitchenOnly ? C.HEAD_STRING_X - r : C.TABLE_WIDTH - r - 1;
    var minY = r + 1;
    var maxY = C.TABLE_HEIGHT - r - 1;

    if (x < minX || x > maxX || y < minY || y > maxY) return false;

    var minSep = C.BALL_DIAMETER + 1.0;
    var minSepSq = minSep * minSep;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (b.id === 0 || b.pocketed || b.sinking) continue;
      var dx = x - b.x;
      var dy = y - b.y;
      if (dx * dx + dy * dy < minSepSq) return false;
    }
    return true;
  }

  function clampCuePlacement(x, y, kitchenOnly) {
    var r = C.BALL_RADIUS;
    var minX = r + 1;
    var maxX = kitchenOnly ? C.HEAD_STRING_X - r : C.TABLE_WIDTH - r - 1;
    var minY = r + 1;
    var maxY = C.TABLE_HEIGHT - r - 1;
    return {
      x: Math.max(minX, Math.min(maxX, x)),
      y: Math.max(minY, Math.min(maxY, y))
    };
  }

  function simulateShot(balls, dirX, dirY, speed, maxTimeSec, options) {
    var simBalls = C.cloneBalls(balls);
    var allEvents = [];
    var dt = 1 / 60;
    var elapsed = 0;
    var limit = maxTimeSec || 12;

    if (!strikeCueBall(simBalls, dirX, dirY, speed)) {
      return { balls: simBalls, events: allEvents, elapsed: 0, settled: true };
    }

    var opts = Object.assign({}, options || {}, { events: allEvents, fastForward: true });
    while (elapsed < limit) {
      step(simBalls, dt, opts);
      elapsed += dt;
      if (areBallsStationary(simBalls, true)) {
        return { balls: simBalls, events: allEvents, elapsed: elapsed, settled: true };
      }
    }
    return { balls: simBalls, events: allEvents, elapsed: elapsed, settled: areBallsStationary(simBalls, true) };
  }

  function getTotalKineticEnergy(balls) {
    var ke = 0;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(b)) continue;
      ke += 0.5 * (b.vx * b.vx + b.vy * b.vy);
    }
    return ke;
  }

  function getTotalMomentum(balls) {
    var px = 0;
    var py = 0;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(b)) continue;
      px += b.vx;
      py += b.vy;
    }
    return { px: px, py: py };
  }

  global.PoolPhysics = {
    step: step,
    areBallsStationary: areBallsStationary,
    getCueBall: getCueBall,
    strikeCueBall: strikeCueBall,
    isValidCuePlacement: isValidCuePlacement,
    clampCuePlacement: clampCuePlacement,
    simulateShot: simulateShot,
    applyRollRotation: applyRollRotation,
    getTotalKineticEnergy: getTotalKineticEnergy,
    getTotalMomentum: getTotalMomentum,
    isActiveBall: isActiveBall,
    closestPointOnSegment: closestPointOnSegment
  };
})(typeof window !== 'undefined' ? window : globalThis);
