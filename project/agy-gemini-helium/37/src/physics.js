(function (root) {
  'use strict';

  var DEFAULTS = {
    TABLE_W: 520,
    TABLE_H: 880,
    BALL_R: 11,
    SUBSTEPS: 8,
    GRAVITY: 720,
    MAX_SPEED: 1480,
    SHOOTER_DIVIDER_X: 452,
    DRAIN_Y: 858,
    PLAY_CX: 235,
    PLUNGER_MIN_SPEED: 620,
    PLUNGER_MAX_SPEED: 1440
  };

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function getConst(table) {
    if (table && table.const) return table.const;
    if (root && root.CyberTable && root.CyberTable.CONST) {
      return root.CyberTable.CONST;
    }
    return DEFAULTS;
  }

  function getNum(obj, key, fallback) {
    return obj && typeof obj[key] === 'number' && isFinite(obj[key])
      ? obj[key]
      : fallback;
  }

  function closestPointOnSegment(px, py, x1, y1, x2, y2) {
    var abx = x2 - x1;
    var aby = y2 - y1;
    var abLenSq = abx * abx + aby * aby;
    var t = 0;
    if (abLenSq > 1e-12) {
      t = clamp(((px - x1) * abx + (py - y1) * aby) / abLenSq, 0, 1);
    }
    var cx = x1 + abx * t;
    var cy = y1 + aby * t;
    var dx = px - cx;
    var dy = py - cy;
    var distSq = dx * dx + dy * dy;
    return {
      x: cx,
      y: cy,
      t: t,
      dx: dx,
      dy: dy,
      distSq: distSq,
      dist: Math.sqrt(distSq)
    };
  }

  function getFlipperTip(flipper) {
    var len = flipper.len || 74;
    var angle = flipper.angle || 0;
    return {
      x: flipper.px + Math.cos(angle) * len,
      y: flipper.py + Math.sin(angle) * len
    };
  }

  function clampBallSpeed(ball, maxSpeed) {
    var vx = ball.vx;
    var vy = ball.vy;
    var speedSq = vx * vx + vy * vy;
    if (speedSq > maxSpeed * maxSpeed) {
      var scale = maxSpeed / Math.sqrt(speedSq);
      ball.vx = vx * scale;
      ball.vy = vy * scale;
      return maxSpeed;
    }
    return Math.sqrt(speedSq);
  }

  function ensureFinite(ball, fallbackX, fallbackY) {
    if (
      !isFinite(ball.x) ||
      !isFinite(ball.y) ||
      !isFinite(ball.vx) ||
      !isFinite(ball.vy)
    ) {
      ball.x = isFinite(fallbackX) ? fallbackX : 235;
      ball.y = isFinite(fallbackY) ? fallbackY : 200;
      ball.vx = 0;
      ball.vy = 0;
    }
  }

  function getFlipperUpDir(flipper) {
    if (flipper.activeAngle < flipper.restAngle) return -1;
    if (flipper.activeAngle > flipper.restAngle) return 1;
    return flipper.side === 'left' ? -1 : 1;
  }

  function getGateNormal(gate) {
    if (
      typeof gate.allowNx === 'number' &&
      typeof gate.allowNy === 'number'
    ) {
      var gl = Math.hypot(gate.allowNx, gate.allowNy);
      if (gl > 1e-6) {
        return { x: gate.allowNx / gl, y: gate.allowNy / gl };
      }
    }
    var tx = gate.x2 - gate.x1;
    var ty = gate.y2 - gate.y1;
    var len = Math.hypot(tx, ty) || 1;
    var nx = -ty / len;
    var ny = tx / len;
    // Default pointing into main playfield (left/up-left).
    if (nx > 0) {
      nx = -nx;
      ny = -ny;
    }
    return { x: nx, y: ny };
  }

  function getSlingshotNormal(s) {
    if (typeof s.nx === 'number' && typeof s.ny === 'number') {
      var l = Math.hypot(s.nx, s.ny);
      if (l > 1e-6) {
        return { x: s.nx / l, y: s.ny / l };
      }
    }
    var tx = s.x2 - s.x1;
    var ty = s.y2 - s.y1;
    var len = Math.hypot(tx, ty) || 1;
    var nx = -ty / len;
    var ny = tx / len;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    return { x: nx, y: ny };
  }

  function resolveStaticWall(ball, wall, maxSpeed, events, wallSeen, positionOnly) {
    var wr = wall.r != null ? wall.r : 0;
    var minDist = ball.r + wr;
    var cp = closestPointOnSegment(ball.x, ball.y, wall.x1, wall.y1, wall.x2, wall.y2);
    if (cp.dist >= minDist) return;

    var nx, ny;
    if (cp.dist > 1e-6) {
      nx = cp.dx / cp.dist;
      ny = cp.dy / cp.dist;
    } else {
      var segX = wall.x2 - wall.x1;
      var segY = wall.y2 - wall.y1;
      var segLen = Math.hypot(segX, segY) || 1;
      nx = -segY / segLen;
      ny = segX / segLen;
      if (ball.vx * nx + ball.vy * ny > 0) {
        nx = -nx;
        ny = -ny;
      }
    }

    var pen = minDist - cp.dist + 0.01;
    ball.x += nx * pen;
    ball.y += ny * pen;

    var vn = ball.vx * nx + ball.vy * ny;
    if (vn >= 0) return;

    var impactSpeed = -vn;
    if (positionOnly) {
      ball.vx -= vn * nx;
      ball.vy -= vn * ny;
      clampBallSpeed(ball, maxSpeed);
      return;
    }

    var e = wall.restitution != null ? wall.restitution : 0.45;
    if (impactSpeed < 35) e = 0;

    var j = -(1 + e) * vn;
    ball.vx += j * nx;
    ball.vy += j * ny;

    var friction = wall.friction != null ? wall.friction : 0.008;
    if (friction > 0) {
      var tx = -ny;
      var ty = nx;
      var vt = ball.vx * tx + ball.vy * ty;
      var damp = Math.min(Math.abs(vt), Math.abs(j) * friction);
      if (damp > 0) {
        var s = vt > 0 ? 1 : -1;
        ball.vx -= tx * s * damp;
        ball.vy -= ty * s * damp;
        ball.spin = (ball.spin || 0) + (s * damp * 0.015);
      }
    }

    clampBallSpeed(ball, maxSpeed);

    if (events && impactSpeed > 110) {
      var key = (ball.id != null ? ball.id : 'b') + '|' + (wall.id != null ? wall.id : (wall.x1 + ',' + wall.y1 + ',' + wall.x2 + ',' + wall.y2));
      if (!wallSeen[key]) {
        wallSeen[key] = true;
        events.push({
          type: 'wall',
          wall: wall,
          x: cp.x + nx * wr,
          y: cp.y + ny * wr,
          speed: impactSpeed,
          ball: ball
        });
      }
    }
  }

  function resolveFlipper(ball, flipper, prevAngle, maxSpeed, events, hitPairs, positionOnly) {
    var px = flipper.px;
    var py = flipper.py;
    var len = flipper.len || 74;
    var rRoot = flipper.rRoot != null ? flipper.rRoot : 10;
    var rTip = flipper.rTip != null ? flipper.rTip : 6.5;
    var angle = flipper.angle;
    var omega = flipper.omega || 0;

    var currCos = Math.cos(angle);
    var currSin = Math.sin(angle);
    var tipX = px + currCos * len;
    var tipY = py + currSin * len;

    var prevCos = Math.cos(prevAngle);
    var prevSin = Math.sin(prevAngle);

    var cp = closestPointOnSegment(ball.x, ball.y, px, py, tipX, tipY);
    var t = cp.t;
    var capR = rRoot + (rTip - rRoot) * t;
    var minDist = capR + ball.r;

    // Swept crossing check to eliminate tunneling even on rapid flipper slaps.
    var rxCurr = ball.x - px;
    var ryCurr = ball.y - py;
    var proj = rxCurr * currCos + ryCurr * currSin;
    var currCross = currCos * ryCurr - currSin * rxCurr;

    var prevBallX = ball._prevX != null ? ball._prevX : ball.x;
    var prevBallY = ball._prevY != null ? ball._prevY : ball.y;
    var rxPrev = prevBallX - px;
    var ryPrev = prevBallY - py;
    var prevCross = prevCos * ryPrev - prevSin * rxPrev;

    var moveDir = omega > 0.001 ? 1 : omega < -0.001 ? -1 : 0;
    var sweptHit = false;
    var forceNx = 0;
    var forceNy = 0;
    var forcePen = 0;

    var inFlipperSpan = proj >= 0 && proj <= len + rTip + 2;
    if (inFlipperSpan) {
      var prevLead, currLead;
      if (moveDir !== 0) {
        // Leading-edge normal for instantaneous rotation direction moveDir:
        // (-moveDir * sin(a), moveDir * cos(a)) · (ball - pivot) = moveDir * cross(axis, ball - pivot)
        prevLead = moveDir * prevCross;
        currLead = moveDir * currCross;
        if (prevLead >= -1.5 && currLead <= 0) {
          var sT = clamp(proj / len, 0, 1);
          var sCapR = rRoot + (rTip - rRoot) * sT;
          sweptHit = true;
          t = sT;
          capR = sCapR;
          minDist = capR + ball.r;
          forceNx = -moveDir * currSin;
          forceNy = moveDir * currCos;
          forcePen = minDist - currLead + 0.02;
        }
      } else if (prevCross * currCross < 0 && Math.abs(prevCross) < 64) {
        // Stationary flipper: guard against an ultra-fast ball crossing axis in one substep.
        var sideSign = prevCross >= 0 ? 1 : -1;
        var stT = clamp(proj / len, 0, 1);
        var stCapR = rRoot + (rTip - rRoot) * stT;
        sweptHit = true;
        t = stT;
        capR = stCapR;
        minDist = capR + ball.r;
        forceNx = -sideSign * currSin;
        forceNy = sideSign * currCos;
        forcePen = minDist - sideSign * currCross + 0.02;
      }
    }

    if (!sweptHit && cp.dist >= minDist) {
      return false;
    }

    var nx, ny, pen, cpx, cpy;
    if (sweptHit) {
      nx = forceNx;
      ny = forceNy;
      pen = forcePen;
      cpx = px + currCos * (t * len);
      cpy = py + currSin * (t * len);
    } else {
      cpx = cp.x;
      cpy = cp.y;
      if (cp.dist > 1e-6) {
        nx = cp.dx / cp.dist;
        ny = cp.dy / cp.dist;
      } else {
        var upDirFallback = getFlipperUpDir(flipper);
        nx = -upDirFallback * currSin;
        ny = upDirFallback * currCos;
      }
      pen = minDist - cp.dist + 0.015;
    }

    // 1. Position projection FIRST (strictly outside capR + ball.r).
    ball.x += nx * pen;
    ball.y += ny * pen;

    if (positionOnly) {
      // Remove only inward relative velocity during secondary projection pass.
      var pCx = cpx + nx * capR;
      var pCy = cpy + ny * capR;
      var pRx = pCx - px;
      var pRy = pCy - py;
      var pVfX = -omega * pRy;
      var pVfY = omega * pRx;
      var pVn = (ball.vx - pVfX) * nx + (ball.vy - pVfY) * ny;
      if (pVn < 0) {
        ball.vx -= pVn * nx;
        ball.vy -= pVn * ny;
        clampBallSpeed(ball, maxSpeed);
      }
      return true;
    }

    // 2. Contact point on flipper surface relative to pivot for accurate ω × r.
    var cx = cpx + nx * capR;
    var cy = cpy + ny * capR;
    var rx = cx - px;
    var ry = cy - py;

    // Right-hand cross product in Canvas y-down coordinates: (0,0,ω) × (rx,ry,0) = (-ω*ry, ω*rx, 0)
    var vFlipX = -omega * ry;
    var vFlipY = omega * rx;

    var rvx = ball.vx - vFlipX;
    var rvy = ball.vy - vFlipY;
    var vn = rvx * nx + rvy * ny;

    var upDir = getFlipperUpDir(flipper);
    var movingUp = omega * upDir > 0.01;
    var isStopped = Math.abs(omega) < 0.01;
    var hitUpFace = ny < -0.25;

    if (isStopped && hitUpFace && flipper.pressed) {
      ball._trappedOnFlipper = true;
    }

    if (vn >= 0) {
      return true;
    }

    var impactSpeed = -vn;
    var e;
    var friction;

    if (movingUp) {
      var upNx = -upDir * currSin;
      var upNy = upDir * currCos;
      var align = nx * upNx + ny * upNy;
      if (align > 0.2) {
        // Energetic upward strike: root stays controllable, tip flies hard.
        e = 0.36;
        friction = 0.06;
      } else {
        e = 0.32;
        friction = 0.04;
      }
    } else if (isStopped && hitUpFace) {
      // Held-up or resting flipper upper surface: low restitution for crisp trapping/cradling.
      e = impactSpeed < 58 ? 0 : 0.16;
      friction = flipper.pressed ? 0.22 : 0.12;
    } else if (!movingUp && !isStopped && hitUpFace) {
      // Falling flipper cushions the ball slightly for soft catches.
      e = impactSpeed < 45 ? 0 : 0.18;
      friction = 0.10;
    } else {
      // Underside hit.
      e = 0.35;
      friction = 0.04;
    }

    var j = -(1 + e) * vn;
    ball.vx += j * nx;
    ball.vy += j * ny;

    // Gentle sweet-spot boost on fast rising tip strikes for juicy arcade pop.
    if (movingUp && t > 0.35 && impactSpeed > 180) {
      var upNxBoost = -upDir * currSin;
      var upNyBoost = upDir * currCos;
      if (nx * upNxBoost + ny * upNyBoost > 0.35) {
        var boost = (t - 0.35) * 180;
        ball.vx += nx * boost;
        ball.vy += ny * boost;
      }
    }

    // Tangential friction / spin transfer.
    var tx = -ny;
    var ty = nx;
    var vt = rvx * tx + rvy * ty;
    if (friction > 0 && Math.abs(vt) > 1e-3) {
      var maxF = Math.abs(j) * friction;
      var fImpulse = clamp(vt, -maxF, maxF);
      ball.vx -= tx * fImpulse;
      ball.vy -= ty * fImpulse;
      ball.spin = (ball.spin || 0) + fImpulse * 0.02;
    }

    // Extra gentle tangential settle when cradling a ball on a held-up flipper.
    if (isStopped && hitUpFace && flipper.pressed && impactSpeed < 90) {
      var cradleVt = ball.vx * tx + ball.vy * ty;
      ball.vx -= tx * cradleVt * 0.06;
      ball.vy -= ty * cradleVt * 0.06;
    }

    clampBallSpeed(ball, maxSpeed);

    if (events && impactSpeed > 95) {
      var fKey = (ball.id != null ? ball.id : 'b') + '|' + (flipper.id || flipper.side);
      if (!hitPairs[fKey]) {
        hitPairs[fKey] = true;
        flipper.flash = 1;
        events.push({
          type: 'flipper_hit',
          flipper: flipper,
          x: cx,
          y: cy,
          speed: impactSpeed,
          tipFactor: t,
          ball: ball
        });
      }
    }

    return true;
  }

  function resolveOneWayGate(ball, gate, dividerX, maxSpeed, events, positionOnly) {
    if (!gate) return;
    var normal = getGateNormal(gate);
    var allowNx = normal.x;
    var allowNy = normal.y;
    var midX = (gate.x1 + gate.x2) * 0.5;
    var midY = (gate.y1 + gate.y2) * 0.5;
    var gateR = gate.r != null ? gate.r : 4;
    var d = (ball.x - midX) * allowNx + (ball.y - midY) * allowNy;
    var cp = closestPointOnSegment(ball.x, ball.y, gate.x1, gate.y1, gate.x2, gate.y2);

    if (!ball.escapedShooter) {
      if (positionOnly) return;
      var overlapping = cp.dist <= ball.r + gateR + 4;
      if (overlapping) {
        var forwardSpeed = ball.vx * allowNx + ball.vy * allowNy;
        if (forwardSpeed > 0 && !ball._gateOpenEmitted) {
          ball._gateOpenEmitted = true;
          gate.open = 1;
          if (events) {
            events.push({
              type: 'gate_open',
              x: cp.x,
              y: cp.y,
              ball: ball
            });
          }
        }
      }
      if (d > ball.r + 4 && (ball._gateOpenEmitted || cp.dist < 85 || ball.x < dividerX - ball.r)) {
        ball.escapedShooter = true;
        ball.inShooter = false;
        ball._gateOpenEmitted = false;
      } else if (d < -(ball.r + 14)) {
        ball._gateOpenEmitted = false;
      }
      return;
    }

    // Closed solid gate once the ball has escaped the shooter lane.
    var minDist = ball.r + gateR;
    if (cp.dist >= minDist) return;

    var nx, ny;
    if (cp.dist > 1e-6) {
      nx = cp.dx / cp.dist;
      ny = cp.dy / cp.dist;
    } else {
      nx = allowNx;
      ny = allowNy;
    }

    var pen = minDist - cp.dist + 0.015;
    ball.x += nx * pen;
    ball.y += ny * pen;

    var vn = ball.vx * nx + ball.vy * ny;
    if (vn >= 0) return;

    var impactSpeed = -vn;
    if (positionOnly) {
      ball.vx -= vn * nx;
      ball.vy -= vn * ny;
      clampBallSpeed(ball, maxSpeed);
      return;
    }

    var e = impactSpeed < 30 ? 0 : 0.52;
    var j = -(1 + e) * vn;
    ball.vx += j * nx;
    ball.vy += j * ny;
    clampBallSpeed(ball, maxSpeed);

    if (events && impactSpeed > 45) {
      events.push({
        type: 'gate_block',
        x: cp.x + nx * gateR,
        y: cp.y + ny * gateR,
        speed: impactSpeed,
        ball: ball
      });
    }
  }

  function resolveBumper(ball, bumper, maxSpeed, events, positionOnly) {
    var dx = ball.x - bumper.x;
    var dy = ball.y - bumper.y;
    var minDist = bumper.r + ball.r;
    var distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist) return;

    var dist = Math.sqrt(distSq);
    var nx, ny;
    if (dist > 1e-6) {
      nx = dx / dist;
      ny = dy / dist;
    } else {
      var vLen = Math.hypot(ball.vx, ball.vy);
      if (vLen > 1e-4) {
        nx = -ball.vx / vLen;
        ny = -ball.vy / vLen;
      } else {
        nx = 0;
        ny = -1;
      }
    }

    var pen = minDist - dist + 0.05;
    ball.x += nx * pen;
    ball.y += ny * pen;

    if (positionOnly) {
      var pvn = ball.vx * nx + ball.vy * ny;
      if (pvn < 0) {
        ball.vx -= pvn * nx;
        ball.vy -= pvn * ny;
      }
      clampBallSpeed(ball, maxSpeed);
      return;
    }

    var vn = ball.vx * nx + ball.vy * ny;
    var impactSpeed = vn < 0 ? -vn : 0;
    var kick = bumper.kickSpeed || 620;
    var outSpeed = Math.max(kick, Math.min(maxSpeed * 0.88, impactSpeed * 0.9 + 140));

    var tx = -ny;
    var ty = nx;
    var vt = (ball.vx * tx + ball.vy * ty) * 0.35;

    ball.vx = nx * outSpeed + tx * vt;
    ball.vy = ny * outSpeed + ty * vt;
    clampBallSpeed(ball, maxSpeed);

    bumper.flash = 1;
    bumper.scale = 1.24;

    if (events) {
      events.push({
        type: 'bumper',
        bumper: bumper,
        x: bumper.x + nx * bumper.r,
        y: bumper.y + ny * bumper.r,
        nx: nx,
        ny: ny,
        speed: Math.max(impactSpeed, kick),
        ball: ball
      });
    }
  }

  function resolveSlingshot(ball, s, maxSpeed, events, positionOnly) {
    var sr = s.r != null ? s.r : 4;
    var minDist = ball.r + sr;
    var cp = closestPointOnSegment(ball.x, ball.y, s.x1, s.y1, s.x2, s.y2);
    if (cp.dist >= minDist) return;

    var sn = getSlingshotNormal(s);
    var nx, ny;
    if (cp.dist > 1e-6) {
      nx = cp.dx / cp.dist;
      ny = cp.dy / cp.dist;
    } else {
      nx = sn.x;
      ny = sn.y;
    }

    var pen = minDist - cp.dist + 0.03;
    ball.x += nx * pen;
    ball.y += ny * pen;

    if (positionOnly) {
      var pvn = ball.vx * nx + ball.vy * ny;
      if (pvn < 0) {
        ball.vx -= pvn * nx;
        ball.vy -= pvn * ny;
      }
      clampBallSpeed(ball, maxSpeed);
      return;
    }

    var sideDist = (ball.x - cp.x) * sn.x + (ball.y - cp.y) * sn.y;
    var align = nx * sn.x + ny * sn.y;
    var vnFront = ball.vx * sn.x + ball.vy * sn.y;
    var isActiveFront = sideDist >= -4 && align > 0.35;

    if (isActiveFront && (s._cooldown || 0) <= 0 && vnFront <= 120) {
      var kick = s.kickSpeed || 560;
      var impactSpeed = vnFront < 0 ? -vnFront : 0;
      var outVn = Math.max(kick, Math.min(maxSpeed * 0.85, impactSpeed * 0.85));

      var tx = -sn.y;
      var ty = sn.x;
      var vt = (ball.vx * tx + ball.vy * ty) * 0.42;

      ball.vx = sn.x * outVn + tx * vt;
      ball.vy = sn.y * outVn + ty * vt;
      clampBallSpeed(ball, maxSpeed);

      s.flash = 1;
      s._cooldown = 0.06;

      if (events) {
        events.push({
          type: 'slingshot',
          slingshot: s,
          x: cp.x + sn.x * sr,
          y: cp.y + sn.y * sr,
          nx: sn.x,
          ny: sn.y,
          speed: Math.max(impactSpeed, kick),
          ball: ball
        });
      }
      return;
    }

    // Back side or tip grazing acts as a normal elastic rubber edge.
    var vn = ball.vx * nx + ball.vy * ny;
    if (vn < 0) {
      var e = -vn < 35 ? 0 : 0.44;
      ball.vx -= (1 + e) * vn * nx;
      ball.vy -= (1 + e) * vn * ny;
      clampBallSpeed(ball, maxSpeed);
    }
  }

  function resolveDropTargets(ball, table, maxSpeed, events, positionOnly) {
    var targets = table.dropTargets;
    if (!targets || !targets.length) return;
    if (!table.bankResetTimers) table.bankResetTimers = {};

    for (var i = 0; i < targets.length; i++) {
      var target = targets[i];
      if (target.down) continue;

      var tr = target.r != null ? target.r : 5;
      var minDist = ball.r + tr;
      var cp = closestPointOnSegment(ball.x, ball.y, target.x1, target.y1, target.x2, target.y2);
      if (cp.dist >= minDist) continue;

      var nx, ny;
      if (cp.dist > 1e-6) {
        nx = cp.dx / cp.dist;
        ny = cp.dy / cp.dist;
      } else if (typeof target.nx === 'number' && typeof target.ny === 'number') {
        var tl = Math.hypot(target.nx, target.ny) || 1;
        nx = target.nx / tl;
        ny = target.ny / tl;
      } else {
        nx = 0;
        ny = -1;
      }

      var pen = minDist - cp.dist + 0.05;
      ball.x += nx * pen;
      ball.y += ny * pen;

      var vn = ball.vx * nx + ball.vy * ny;
      if (positionOnly) {
        if (vn < 0) {
          ball.vx -= vn * nx;
          ball.vy -= vn * ny;
          clampBallSpeed(ball, maxSpeed);
        }
        continue;
      }

      if (vn < 0) {
        var e = 0.55;
        ball.vx -= (1 + e) * vn * nx;
        ball.vy -= (1 + e) * vn * ny;
        if (-vn < 180) {
          ball.vx += nx * 90;
          ball.vy += ny * 90;
        }
      } else {
        ball.vx += nx * 100;
        ball.vy += ny * 100;
      }
      clampBallSpeed(ball, maxSpeed);

      target.down = true;
      target.flash = 1;
      target.dropAnim = 1;

      if (events) {
        events.push({
          type: 'drop_target',
          target: target,
          bank: target.bank,
          x: cp.x + nx * tr,
          y: cp.y + ny * tr,
          ball: ball
        });
      }

      var bank = target.bank;
      if (bank != null && !(table.bankResetTimers[bank] > 0)) {
        var allDown = true;
        var sumX = 0;
        var sumY = 0;
        var count = 0;
        for (var j = 0; j < targets.length; j++) {
          var other = targets[j];
          if (other.bank === bank) {
            count++;
            sumX += (other.x1 + other.x2) * 0.5;
            sumY += (other.y1 + other.y2) * 0.5;
            if (!other.down) {
              allDown = false;
            }
          }
        }
        if (allDown && count > 0) {
          table.bankResetTimers[bank] = 1.15;
          if (events) {
            events.push({
              type: 'bank_clear',
              bank: bank,
              x: sumX / count,
              y: sumY / count
            });
          }
        }
      }
    }
  }

  function resolveRollovers(ball, rollovers, events) {
    if (!rollovers || !rollovers.length) return;
    var bid = ball.id != null ? String(ball.id) : '_default';
    for (var i = 0; i < rollovers.length; i++) {
      var ro = rollovers[i];
      if (!ro._inside) ro._inside = {};
      var triggerR = (ro.r || 14) + ball.r * 0.5;
      var dx = ball.x - ro.x;
      var dy = ball.y - ro.y;
      var distSq = dx * dx + dy * dy;

      if (distSq < triggerR * triggerR) {
        if (!ro._inside[bid] && (ro.cooldown || 0) <= 0) {
          ro._inside[bid] = true;
          ro.cooldown = 0.25;
          ro.flash = 1;
          if (events) {
            events.push({
              type: 'rollover',
              rollover: ro,
              x: ro.x,
              y: ro.y,
              ball: ball
            });
          }
        }
      } else if (distSq >= (triggerR + 6) * (triggerR + 6)) {
        if (ro._inside[bid]) {
          delete ro._inside[bid];
        }
      }
    }
  }

  function resolvePlunger(ball, table, dividerX, positionOnly) {
    var plunger = table.plunger;
    if (!plunger) return;
    if (ball.x <= dividerX) return;

    var topY = getNum(plunger, 'currentY', getNum(plunger, 'restY', 758));
    var floorY = getNum(plunger, 'floorY', 824);

    if (ball.y + ball.r >= topY && ball.y - ball.r < floorY + 24) {
      ball.y = topY - ball.r;
      if (ball.vy > 0) {
        ball.vy = 0;
      }
      if (!positionOnly && Math.abs(ball.vy) < 40) {
        ball.vx *= 0.85;
        ball._onPlunger = true;
      }
      ball.inShooter = !ball.escapedShooter;
    } else if (ball.y + ball.r > floorY) {
      ball.y = floorY - ball.r;
      if (ball.vy > 0) ball.vy = 0;
    }
  }

  function resolveBallBall(balls, maxSpeed, events, pairSeen) {
    var n = balls.length;
    for (var i = 0; i < n; i++) {
      var a = balls[i];
      if (!a || !a.active) continue;
      for (var j = i + 1; j < n; j++) {
        var b = balls[j];
        if (!b || !b.active) continue;

        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var minDist = a.r + b.r;
        var distSq = dx * dx + dy * dy;
        if (distSq >= minDist * minDist) continue;

        var dist = Math.sqrt(distSq);
        var nx, ny;
        if (dist > 1e-6) {
          nx = dx / dist;
          ny = dy / dist;
        } else {
          nx = 1;
          ny = 0;
        }

        var halfPen = (minDist - dist) * 0.5 + 0.01;
        a.x -= nx * halfPen;
        a.y -= ny * halfPen;
        b.x += nx * halfPen;
        b.y += ny * halfPen;

        var rvx = b.vx - a.vx;
        var rvy = b.vy - a.vy;
        var vn = rvx * nx + rvy * ny;
        if (vn >= 0) continue;

        var closingSpeed = -vn;
        var e = closingSpeed < 30 ? 0 : 0.88;
        var impulse = -(1 + e) * vn * 0.5;

        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;

        clampBallSpeed(a, maxSpeed);
        clampBallSpeed(b, maxSpeed);

        if (events && closingSpeed > 80) {
          var key = (a.id != null ? a.id : i) + ':' + (b.id != null ? b.id : j);
          if (!pairSeen[key]) {
            pairSeen[key] = true;
            events.push({
              type: 'ball_ball',
              x: (a.x + b.x) * 0.5,
              y: (a.y + b.y) * 0.5,
              speed: closingSpeed
            });
          }
        }
      }
    }
  }

  function updateFlippers(flippers, input, dtSub) {
    if (!flippers || !flippers.length) return;
    var tiltLock = !!(input && input.tiltLock);
    for (var i = 0; i < flippers.length; i++) {
      var f = flippers[i];
      var prev = typeof f.angle === 'number' ? f.angle : f.restAngle;
      f.prevAngle = prev;

      var pressed =
        !tiltLock &&
        (f.side === 'left'
          ? !!(input && input.leftFlipper)
          : !!(input && input.rightFlipper));
      f.pressed = pressed;

      var target = pressed ? f.activeAngle : f.restAngle;
      var maxRate = pressed ? (f.upOmega || 21) : (f.downOmega || 13);
      var diff = target - prev;
      var maxStep = maxRate * dtSub;

      if (Math.abs(diff) <= maxStep) {
        f.angle = target;
        f.omega = 0;
      } else {
        var dir = diff > 0 ? 1 : -1;
        f.angle = prev + dir * maxStep;
        f.omega = dir * maxRate;
      }
    }
  }

  function isBankClearOfBalls(balls, table, bank) {
    var targets = table.dropTargets;
    if (!targets) return true;
    for (var i = 0; i < targets.length; i++) {
      var t = targets[i];
      if (t.bank !== bank) continue;
      var tr = t.r != null ? t.r : 5;
      for (var bIdx = 0; bIdx < balls.length; bIdx++) {
        var ball = balls[bIdx];
        if (!ball || !ball.active) continue;
        var cp = closestPointOnSegment(ball.x, ball.y, t.x1, t.y1, t.x2, t.y2);
        if (cp.dist < ball.r + tr + 4) {
          return false;
        }
      }
    }
    return true;
  }

  function decayVisualsAndTimers(balls, table, dt) {
    var i;
    if (table.bumpers) {
      for (i = 0; i < table.bumpers.length; i++) {
        var bmp = table.bumpers[i];
        bmp.flash = Math.max(0, (bmp.flash || 0) - dt * 5.2);
        var sc = typeof bmp.scale === 'number' ? bmp.scale : 1;
        sc += (1 - sc) * Math.min(1, dt * 16);
        bmp.scale = Math.abs(sc - 1) < 0.002 ? 1 : sc;
      }
    }

    if (table.slingshots) {
      for (i = 0; i < table.slingshots.length; i++) {
        var sl = table.slingshots[i];
        sl.flash = Math.max(0, (sl.flash || 0) - dt * 6);
        sl._cooldown = Math.max(0, (sl._cooldown || 0) - dt);
      }
    }

    if (table.rollovers) {
      for (i = 0; i < table.rollovers.length; i++) {
        var ro = table.rollovers[i];
        ro.flash = Math.max(0, (ro.flash || 0) - dt * 3.5);
        ro.cooldown = Math.max(0, (ro.cooldown || 0) - dt);
      }
    }

    if (table.oneWayGate) {
      table.oneWayGate.open = Math.max(0, (table.oneWayGate.open || 0) - dt * 4.5);
    }

    if (table.dropTargets) {
      for (i = 0; i < table.dropTargets.length; i++) {
        var t = table.dropTargets[i];
        t.flash = Math.max(0, (t.flash || 0) - dt * 4.5);
        if (t.down && (t.dropAnim || 0) > 0) {
          t.dropAnim = Math.max(0, t.dropAnim - dt * 5);
        }
      }
    }

    if (table.flippers) {
      for (i = 0; i < table.flippers.length; i++) {
        var fl = table.flippers[i];
        if (fl.flash) {
          fl.flash = Math.max(0, fl.flash - dt * 7);
        }
      }
    }

    if (table.bankResetTimers && table.dropTargets) {
      var banks = Object.keys(table.bankResetTimers);
      for (i = 0; i < banks.length; i++) {
        var bank = banks[i];
        var rem = table.bankResetTimers[bank];
        if (!(rem > 0)) continue;
        rem -= dt;
        if (rem <= 0) {
          if (isBankClearOfBalls(balls, table, bank)) {
            table.bankResetTimers[bank] = 0;
            for (var k = 0; k < table.dropTargets.length; k++) {
              var dtgt = table.dropTargets[k];
              if (dtgt.bank === bank) {
                dtgt.down = false;
                dtgt.flash = 0.7;
                dtgt.dropAnim = 0;
              }
            }
          } else {
            table.bankResetTimers[bank] = 0.15;
          }
        } else {
          table.bankResetTimers[bank] = rem;
        }
      }
    }
  }

  function step(balls, table, dt, input, events, options) {
    if (!table || !balls) return;
    if (!isFinite(dt) || dt <= 0) return;

    var tc = getConst(table);
    var opts = options || {};
    var frameDt = Math.min(dt, 0.05);
    var substeps = Math.max(
      1,
      Math.round(opts.substeps || tc.SUBSTEPS || DEFAULTS.SUBSTEPS)
    );
    var dtSub = frameDt / substeps;
    var gravity =
      (tc.GRAVITY != null ? tc.GRAVITY : DEFAULTS.GRAVITY) *
      (opts.gravityScale != null ? opts.gravityScale : 1);
    var maxSpeed =
      opts.maxSpeed != null
        ? opts.maxSpeed
        : tc.MAX_SPEED != null
          ? tc.MAX_SPEED
          : DEFAULTS.MAX_SPEED;
    var dividerX =
      tc.SHOOTER_DIVIDER_X != null
        ? tc.SHOOTER_DIVIDER_X
        : DEFAULTS.SHOOTER_DIVIDER_X;
    var drainY = tc.DRAIN_Y != null ? tc.DRAIN_Y : DEFAULTS.DRAIN_Y;
    var playCx = tc.PLAY_CX != null ? tc.PLAY_CX : DEFAULTS.PLAY_CX;
    var enableAntiStuck = opts.enableAntiStuck !== false;

    var walls = table.walls || [];
    var bumpers = table.bumpers || [];
    var slingshots = table.slingshots || [];
    var flippers = table.flippers || [];
    var rollovers = table.rollovers || [];
    var oneWayGate = table.oneWayGate || null;

    var safeInput = input || { leftFlipper: false, rightFlipper: false, tiltLock: false };
    var outEvents = events || null;

    // Deduplicate noisy per-frame events across substeps.
    var wallSeen = Object.create(null);
    var flipperSeen = Object.create(null);
    var pairSeen = Object.create(null);

    // Very light air drag (~1.5% / s) preserves energetic launches while feeling natural.
    var drag = Math.exp(-0.015 * dtSub);

    var bIdx, ball;
    for (bIdx = 0; bIdx < balls.length; bIdx++) {
      ball = balls[bIdx];
      if (!ball || !ball.active) continue;
      ball._trappedOnFlipper = false;
      ball._onPlunger = false;
    }

    for (var s = 0; s < substeps; s++) {
      updateFlippers(flippers, safeInput, dtSub);

      for (bIdx = 0; bIdx < balls.length; bIdx++) {
        ball = balls[bIdx];
        if (!ball || !ball.active) continue;

        ball._prevX = ball.x;
        ball._prevY = ball.y;
        ball._onPlunger = false;

        // Semi-implicit Euler integration.
        ball.vy += gravity * dtSub;
        ball.vx *= drag;
        ball.vy *= drag;
        clampBallSpeed(ball, maxSpeed);

        ball.x += ball.vx * dtSub;
        ball.y += ball.vy * dtSub;

        // Primary collision pass with impulses and events.
        var i;
        for (i = 0; i < flippers.length; i++) {
          resolveFlipper(ball, flippers[i], flippers[i].prevAngle, maxSpeed, outEvents, flipperSeen, false);
        }

        for (i = 0; i < bumpers.length; i++) {
          resolveBumper(ball, bumpers[i], maxSpeed, outEvents, false);
        }

        for (i = 0; i < slingshots.length; i++) {
          resolveSlingshot(ball, slingshots[i], maxSpeed, outEvents, false);
        }

        resolveDropTargets(ball, table, maxSpeed, outEvents, false);
        resolveOneWayGate(ball, oneWayGate, dividerX, maxSpeed, outEvents, false);

        for (i = 0; i < walls.length; i++) {
          resolveStaticWall(ball, walls[i], maxSpeed, outEvents, wallSeen, false);
        }

        resolvePlunger(ball, table, dividerX, false);
        resolveRollovers(ball, rollovers, outEvents);

        // Update shooter lane flag coherently.
        if (ball.escapedShooter) {
          ball.inShooter = false;
        } else {
          ball.inShooter = ball.x >= dividerX - 2 && ball.y > 160;
        }
      }

      // Ball-to-ball equal-mass elastic collisions.
      if (balls.length > 1) {
        resolveBallBall(balls, maxSpeed, outEvents, pairSeen);
      }

      // Secondary static-constraint projection pass so multi-contact corners
      // never squeeze a ball through a wall, bumper, gate, or flipper.
      for (bIdx = 0; bIdx < balls.length; bIdx++) {
        ball = balls[bIdx];
        if (!ball || !ball.active) continue;

        var k;
        for (k = 0; k < flippers.length; k++) {
          resolveFlipper(ball, flippers[k], flippers[k].prevAngle, maxSpeed, null, flipperSeen, true);
        }
        for (k = 0; k < bumpers.length; k++) {
          resolveBumper(ball, bumpers[k], maxSpeed, null, true);
        }
        for (k = 0; k < slingshots.length; k++) {
          resolveSlingshot(ball, slingshots[k], maxSpeed, null, true);
        }
        if (table.dropTargets) {
          for (k = 0; k < table.dropTargets.length; k++) {
            var tgt = table.dropTargets[k];
            if (!tgt.down) {
              resolveStaticWall(
                ball,
                { x1: tgt.x1, y1: tgt.y1, x2: tgt.x2, y2: tgt.y2, r: tgt.r != null ? tgt.r : 5, restitution: 0, friction: 0 },
                maxSpeed,
                null,
                wallSeen,
                true
              );
            }
          }
        }
        if (oneWayGate && ball.escapedShooter) {
          resolveOneWayGate(ball, oneWayGate, dividerX, maxSpeed, null, true);
        }
        for (k = 0; k < walls.length; k++) {
          resolveStaticWall(ball, walls[k], maxSpeed, null, wallSeen, true);
        }
        resolvePlunger(ball, table, dividerX, true);

        clampBallSpeed(ball, maxSpeed);
        ensureFinite(ball, ball._prevX, ball._prevY);
      }
    }

    // Post-substep drain check, anti-stuck rescue, and trail recording.
    for (bIdx = 0; bIdx < balls.length; bIdx++) {
      ball = balls[bIdx];
      if (!ball || !ball.active) continue;

      if (ball.x < dividerX && ball.y - ball.r > drainY) {
        ball.active = false;
        if (outEvents) {
          outEvents.push({
            type: 'drain',
            ball: ball,
            x: ball.x,
            y: ball.y
          });
        }
        continue;
      }

      if (enableAntiStuck && !ball._onPlunger && !ball._trappedOnFlipper) {
        var spd = Math.hypot(ball.vx, ball.vy);
        if (spd < 14) {
          ball.stuckTimer = (ball.stuckTimer || 0) + frameDt;
          if (ball.stuckTimer > 1.8) {
            var nudgeDir = ball.x <= playCx ? 1 : -1;
            ball.vx += nudgeDir * 95;
            ball.vy -= 130;
            clampBallSpeed(ball, maxSpeed);
            ball.stuckTimer = 0;
          }
        } else {
          ball.stuckTimer = Math.max(0, (ball.stuckTimer || 0) - frameDt * 2);
        }
      } else {
        ball.stuckTimer = 0;
      }

      if (typeof ball.glow === 'number' && ball.glow > 0) {
        ball.glow = Math.max(0, ball.glow - frameDt * 2.5);
      }

      if (!Array.isArray(ball.trail)) {
        ball.trail = [];
      }
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 16) {
        ball.trail.shift();
      }
    }

    decayVisualsAndTimers(balls, table, frameDt);
  }

  function launchFromPlunger(balls, table, charge) {
    if (!balls || !table || !table.plunger) return 0;
    var tc = getConst(table);
    var dividerX =
      tc.SHOOTER_DIVIDER_X != null
        ? tc.SHOOTER_DIVIDER_X
        : DEFAULTS.SHOOTER_DIVIDER_X;
    var plunger = table.plunger;
    var topY = getNum(plunger, 'currentY', getNum(plunger, 'restY', 758));
    var floorY = getNum(plunger, 'floorY', 824);
    var c = clamp(typeof charge === 'number' && isFinite(charge) ? charge : 0, 0, 1);

    var minLaunch = getNum(
      plunger,
      'minLaunchSpeed',
      getNum(tc, 'PLUNGER_MIN_SPEED', DEFAULTS.PLUNGER_MIN_SPEED)
    );
    var maxLaunch = getNum(
      plunger,
      'maxLaunchSpeed',
      getNum(tc, 'PLUNGER_MAX_SPEED', DEFAULTS.PLUNGER_MAX_SPEED)
    );
    var launchSpeed = minLaunch + c * (maxLaunch - minLaunch);

    var launched = 0;
    for (var i = 0; i < balls.length; i++) {
      var ball = balls[i];
      if (!ball || !ball.active) continue;
      if (ball.x > dividerX && ball.y + ball.r >= topY - 12 && ball.y <= floorY + 12) {
        ball.y = Math.min(ball.y, topY - ball.r - 0.5);
        ball.vx = 0;
        ball.vy = -launchSpeed;
        ball.escapedShooter = false;
        ball.inShooter = true;
        ball._onPlunger = false;
        ball._gateOpenEmitted = false;
        ball.stuckTimer = 0;
        launched++;
      }
    }
    return launched;
  }

  function applyNudge(balls, table, dirX, dirY) {
    if (!balls) return;
    var tc = getConst(table);
    var maxSpeed = tc.MAX_SPEED != null ? tc.MAX_SPEED : DEFAULTS.MAX_SPEED;
    var dx = typeof dirX === 'number' && isFinite(dirX) ? dirX : 0;
    var dy = typeof dirY === 'number' && isFinite(dirY) ? dirY : -1;
    var mag = Math.hypot(dx, dy);

    var ix, iy;
    if (mag < 1e-6) {
      ix = 0;
      iy = -185;
    } else if (mag <= 2) {
      ix = (dx / mag) * 185;
      iy = (dy / mag) * 185;
    } else {
      var cap = Math.min(mag, 260);
      ix = (dx / mag) * cap;
      iy = (dy / mag) * cap;
    }

    for (var i = 0; i < balls.length; i++) {
      var ball = balls[i];
      if (!ball || !ball.active) continue;
      if (!ball.escapedShooter && ball._onPlunger) continue;
      ball.vx += ix;
      ball.vy += iy;
      ball.stuckTimer = 0;
      clampBallSpeed(ball, maxSpeed);
    }
  }

  var CyberPhysics = {
    step: step,
    launchFromPlunger: launchFromPlunger,
    applyNudge: applyNudge,
    closestPointOnSegment: closestPointOnSegment,
    getFlipperTip: getFlipperTip
  };

  if (typeof root !== 'undefined') {
    root.CyberPhysics = CyberPhysics;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CyberPhysics;
  }
})(typeof window !== 'undefined' ? window : globalThis);
