(function (global) {
  'use strict';

  var C = global.PoolConstants;

  var MAX_RAY_DIST = 1400;
  var OBJECT_LINE_MIN = 24;
  var OBJECT_LINE_SCALE = 108;
  var TANGENT_LINE_MAX = 128;
  var REFLECT_LINE_MAX = 105;
  var REFLECT_LINE_MIN = 18;
  var SCRATCH_MARGIN = 2;
  var MIN_SCRATCH_TANGENT_FRAC = 0.12;
  var EPS = 1e-9;

  function isActiveBall(b) {
    return b && !b.pocketed && !b.sinking;
  }

  function findCueBall(balls) {
    if (!balls) return null;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (b && b.id === 0) return b;
    }
    return null;
  }

  function isIdIgnored(id, ignoreIds) {
    if (!ignoreIds) return false;
    if (typeof ignoreIds.has === 'function') {
      return ignoreIds.has(id);
    }
    for (var i = 0; i < ignoreIds.length; i++) {
      if (ignoreIds[i] === id) return true;
    }
    return false;
  }

  function isFiniteNumber(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function getBallRadius(b) {
    return (b && isFiniteNumber(b.r) && b.r > 0) ? b.r : C.BALL_RADIUS;
  }

  // Exact ray (origin O, unit direction D) vs circle (center C, radius R).
  // Returns smallest non-negative hit distance t, or null on miss.
  // Handles starting slightly near/touching gracefully: hits at t=0 only when moving inward.
  function rayCircleHit(ox, oy, dx, dy, cx, cy, r) {
    if (!isFiniteNumber(r) || r < 0) return null;
    var mx = ox - cx;
    var my = oy - cy;
    var b = mx * dx + my * dy;
    var c = mx * mx + my * my - r * r;

    if (c <= 0) {
      return b < -EPS ? 0 : null;
    }
    if (b >= 0) return null;

    var disc = b * b - c;
    if (disc < 0) return null;

    var t = -b - Math.sqrt(disc);
    return t < 0 ? 0 : t;
  }

  // Ray vs segment offset by cueR along segment normal.
  // For straight rails (bothSides = false): only tests inward normal face and ignores endcaps
  // to avoid endcap artifacts behind pocket lips (matching physics.js).
  // For beveled jaw walls (bothSides = true): tests both signed normal sides and endpoint caps.
  function raySegmentHit(ox, oy, dx, dy, seg, cueR, bothSides) {
    var sx = seg.x2 - seg.x1;
    var sy = seg.y2 - seg.y1;
    var lenSq = sx * sx + sy * sy;
    if (lenSq < 1e-12) return null;

    var overlapTol = cueR > 0 ? Math.min(0.5, cueR * 0.5) : 1e-6;
    var best = null;
    var sides = bothSides ? 2 : 1;

    for (var sIdx = 0; sIdx < sides; sIdx++) {
      var side = sIdx === 0 ? 1 : -1;
      var nx = seg.nx * side;
      var ny = seg.ny * side;
      var denom = dx * nx + dy * ny;
      if (denom >= -EPS) continue;

      var signedDist = (ox - seg.x1) * nx + (oy - seg.y1) * ny;
      if (signedDist < cueR - overlapTol) continue;

      var t = (cueR - signedDist) / denom;
      if (t < 0) t = 0;
      if (best && t >= best.t) continue;

      var hx = ox + t * dx;
      var hy = oy + t * dy;
      var fx = hx - nx * cueR;
      var fy = hy - ny * cueR;
      var u = ((fx - seg.x1) * sx + (fy - seg.y1) * sy) / lenSq;
      if (u < 0 || u > 1) continue;

      best = {
        t: t,
        nx: nx,
        ny: ny,
        contactX: fx,
        contactY: fy
      };
    }

    if (bothSides && cueR > 0) {
      var endpoints = [
        [seg.x1, seg.y1],
        [seg.x2, seg.y2]
      ];
      for (var e = 0; e < 2; e++) {
        var ex = endpoints[e][0];
        var ey = endpoints[e][1];
        var et = rayCircleHit(ox, oy, dx, dy, ex, ey, cueR);
        if (et === null || (best && et >= best.t)) continue;

        var ehx = ox + et * dx;
        var ehy = oy + et * dy;
        var edx = ehx - ex;
        var edy = ehy - ey;
        var edist = Math.hypot(edx, edy);
        var enx, eny;
        if (edist < 1e-8) {
          enx = -dx;
          eny = -dy;
        } else {
          enx = edx / edist;
          eny = edy / edist;
        }
        best = {
          t: et,
          nx: enx,
          ny: eny,
          contactX: ex,
          contactY: ey
        };
      }
    }

    return best;
  }

  // Finds exact first collision of a circle of radius cueR moving from (ox, oy) along unit (dx, dy).
  function findFirstHit(balls, ox, oy, dx, dy, cueR, ignoreIds, maxDist) {
    var bestT = isFiniteNumber(maxDist) ? maxDist : MAX_RAY_DIST;
    var hitType = 'none';
    var targetBall = null;
    var railNormalX = 0;
    var railNormalY = 0;
    var contactX = ox + dx * bestT;
    var contactY = oy + dy * bestT;

    // 1. Active object balls
    if (balls) {
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!isActiveBall(b) || isIdIgnored(b.id, ignoreIds)) continue;
        var br = getBallRadius(b);
        var bt = rayCircleHit(ox, oy, dx, dy, b.x, b.y, cueR + br);
        if (bt !== null && bt < bestT) {
          bestT = bt;
          hitType = 'ball';
          targetBall = b;
          railNormalX = 0;
          railNormalY = 0;
          var ghx = ox + dx * bt;
          var ghy = oy + dy * bt;
          var bdx = b.x - ghx;
          var bdy = b.y - ghy;
          var bdist = Math.hypot(bdx, bdy);
          if (bdist < 1e-8) {
            contactX = ghx + dx * cueR;
            contactY = ghy + dy * cueR;
          } else {
            contactX = ghx + (bdx / bdist) * cueR;
            contactY = ghy + (bdy / bdist) * cueR;
          }
        }
      }
    }

    // 2. Straight cushion rails and beveled jaw walls
    var segments = C.SEGMENTS;
    for (var s = 0; s < segments.length; s++) {
      var seg = segments[s];
      var isJaw = seg.kind === 'jaw';
      var segHit = raySegmentHit(ox, oy, dx, dy, seg, cueR, isJaw);
      if (segHit && segHit.t < bestT) {
        bestT = segHit.t;
        hitType = isJaw ? 'jaw' : 'rail';
        targetBall = null;
        railNormalX = segHit.nx;
        railNormalY = segHit.ny;
        contactX = segHit.contactX;
        contactY = segHit.contactY;
      }
    }

    // 3. Rounded jaw tip arcs
    var jawArcs = C.JAW_ARCS;
    for (var j = 0; j < jawArcs.length; j++) {
      var arc = jawArcs[j];
      var at = rayCircleHit(ox, oy, dx, dy, arc.x, arc.y, cueR + arc.r);
      if (at !== null && at < bestT) {
        bestT = at;
        hitType = 'jaw';
        targetBall = null;
        var ahx = ox + dx * at;
        var ahy = oy + dy * at;
        var adx = ahx - arc.x;
        var ady = ahy - arc.y;
        var adist = Math.hypot(adx, ady);
        if (adist < 1e-8) {
          railNormalX = 0;
          railNormalY = arc.y < C.TABLE_HEIGHT * 0.5 ? 1 : -1;
        } else {
          railNormalX = adx / adist;
          railNormalY = ady / adist;
        }
        contactX = arc.x + railNormalX * arc.r;
        contactY = arc.y + railNormalY * arc.r;
      }
    }

    return {
      hitType: hitType,
      distance: bestT,
      ghostX: ox + dx * bestT,
      ghostY: oy + dy * bestT,
      targetBall: targetBall,
      railNormalX: railNormalX,
      railNormalY: railNormalY,
      contactX: contactX,
      contactY: contactY
    };
  }

  // Returns distance to the first pocket capture entry along ray [0, maxT], or null.
  function findPocketEntryAlongRay(ox, oy, dx, dy, maxT, margin) {
    var pockets = C.POCKETS;
    var bestT = null;
    for (var i = 0; i < pockets.length; i++) {
      var p = pockets[i];
      var r = Math.max(1, p.captureRadius - (margin || 0));
      var toPx = p.x - ox;
      var toPy = p.y - oy;
      var proj = toPx * dx + toPy * dy;
      if (proj < 0) continue;

      var t = rayCircleHit(ox, oy, dx, dy, p.x, p.y, r);
      if (t !== null && t <= maxT && (bestT === null || t < bestT)) {
        bestT = t;
      }
    }
    return bestT;
  }

  function makeEmptyResult(startX, startY, dirX, dirY) {
    return {
      hitType: 'none',
      distance: 0,
      cueStartX: startX,
      cueStartY: startY,
      dirX: dirX,
      dirY: dirY,
      ghostX: startX,
      ghostY: startY,
      targetBall: null,
      targetBallId: null,
      isLegalTarget: true,
      objectDirX: 0,
      objectDirY: 0,
      objectLineLen: 0,
      tangentDirX: 0,
      tangentDirY: 0,
      tangentLineLen: 0,
      railNormalX: 0,
      railNormalY: 0,
      reflectDirX: 0,
      reflectDirY: 0,
      reflectLineLen: 0,
      contactX: startX,
      contactY: startY,
      willScratchWarning: false
    };
  }

  function predictShot(balls, dirX, dirY, legalCheckerFn) {
    var cue = findCueBall(balls);
    if (!cue || !isActiveBall(cue)) {
      return makeEmptyResult(0, 0, 0, 0);
    }

    var startX = isFiniteNumber(cue.x) ? cue.x : 0;
    var startY = isFiniteNumber(cue.y) ? cue.y : 0;
    if (!isFiniteNumber(dirX) || !isFiniteNumber(dirY)) {
      return makeEmptyResult(startX, startY, 0, 0);
    }

    var dirLen = Math.hypot(dirX, dirY);
    if (dirLen < EPS) {
      return makeEmptyResult(startX, startY, 0, 0);
    }

    var ndx = dirX / dirLen;
    var ndy = dirY / dirLen;
    var cueR = getBallRadius(cue);

    var hit = findFirstHit(balls, startX, startY, ndx, ndy, cueR, [cue.id], MAX_RAY_DIST);

    var targetBall = hit.targetBall;
    var targetBallId = targetBall ? targetBall.id : null;
    var isLegalTarget = true;
    if (targetBall && typeof legalCheckerFn === 'function') {
      isLegalTarget = Boolean(legalCheckerFn(targetBallId));
    }

    var distance = hit.distance;
    var ghostX = hit.ghostX;
    var ghostY = hit.ghostY;
    var contactX = hit.contactX;
    var contactY = hit.contactY;

    var objectDirX = 0;
    var objectDirY = 0;
    var objectLineLen = 0;
    var tangentDirX = 0;
    var tangentDirY = 0;
    var tangentLineLen = 0;
    var railNormalX = hit.railNormalX;
    var railNormalY = hit.railNormalY;
    var reflectDirX = 0;
    var reflectDirY = 0;
    var reflectLineLen = 0;
    var willScratchWarning = false;

    if (hit.hitType === 'ball' && targetBall) {
      var odx = targetBall.x - ghostX;
      var ody = targetBall.y - ghostY;
      var olen = Math.hypot(odx, ody);
      if (olen < 1e-8) {
        objectDirX = ndx;
        objectDirY = ndy;
      } else {
        objectDirX = odx / olen;
        objectDirY = ody / olen;
      }

      var cutCos = ndx * objectDirX + ndy * objectDirY;
      if (cutCos < 0) cutCos = 0;
      else if (cutCos > 1) cutCos = 1;

      objectLineLen = OBJECT_LINE_MIN + OBJECT_LINE_SCALE * Math.pow(cutCos, 0.75);

      // Perpendicular unit tangent oriented so dot(dir, tangent) >= 0
      var tx = -objectDirY;
      var ty = objectDirX;
      var dotT = ndx * tx + ndy * ty;
      if (dotT < 0) {
        tx = -tx;
        ty = -ty;
        dotT = -dotT;
      }
      if (dotT > 1) dotT = 1;

      tangentDirX = tx;
      tangentDirY = ty;
      tangentLineLen = dotT < 1e-4 ? 0 : dotT * TANGENT_LINE_MAX;

      // Scratch check along post-collision cue ball tangent line
      if (dotT >= MIN_SCRATCH_TANGENT_FRAC) {
        var tHit = findFirstHit(balls, ghostX, ghostY, tx, ty, cueR, [cue.id, targetBall.id], MAX_RAY_DIST);
        if (tHit.hitType === 'none') {
          willScratchWarning = true;
        } else if (findPocketEntryAlongRay(ghostX, ghostY, tx, ty, tHit.distance, SCRATCH_MARGIN) !== null) {
          willScratchWarning = true;
        }
      }
    } else if (hit.hitType === 'rail' || hit.hitType === 'jaw') {
      var vn = ndx * railNormalX + ndy * railNormalY;
      var rx = ndx - 2 * vn * railNormalX;
      var ry = ndy - 2 * vn * railNormalY;
      var rlen = Math.hypot(rx, ry);
      if (rlen < 1e-8) {
        reflectDirX = railNormalX;
        reflectDirY = railNormalY;
      } else {
        reflectDirX = rx / rlen;
        reflectDirY = ry / rlen;
      }

      var bounceHit = findFirstHit(balls, ghostX, ghostY, reflectDirX, reflectDirY, cueR, [cue.id], REFLECT_LINE_MAX);
      reflectLineLen = Math.max(REFLECT_LINE_MIN, Math.min(REFLECT_LINE_MAX, bounceHit.distance));

      if (findPocketEntryAlongRay(startX, startY, ndx, ndy, distance, SCRATCH_MARGIN) !== null) {
        willScratchWarning = true;
      }
    } else {
      // Unobstructed ray (typically exiting straight through a pocket mouth)
      var directPocketT = findPocketEntryAlongRay(startX, startY, ndx, ndy, MAX_RAY_DIST, 0);
      if (directPocketT !== null) {
        distance = directPocketT;
        ghostX = startX + ndx * distance;
        ghostY = startY + ndy * distance;
        contactX = ghostX;
        contactY = ghostY;
        willScratchWarning = true;
      }
    }

    return {
      hitType: hit.hitType,
      distance: distance,
      cueStartX: startX,
      cueStartY: startY,
      dirX: ndx,
      dirY: ndy,
      ghostX: ghostX,
      ghostY: ghostY,
      targetBall: targetBall,
      targetBallId: targetBallId,
      isLegalTarget: isLegalTarget,
      objectDirX: objectDirX,
      objectDirY: objectDirY,
      objectLineLen: objectLineLen,
      tangentDirX: tangentDirX,
      tangentDirY: tangentDirY,
      tangentLineLen: tangentLineLen,
      railNormalX: railNormalX,
      railNormalY: railNormalY,
      reflectDirX: reflectDirX,
      reflectDirY: reflectDirY,
      reflectLineLen: reflectLineLen,
      contactX: contactX,
      contactY: contactY,
      willScratchWarning: willScratchWarning
    };
  }

  // Returns true if a circle of given radius can travel straight from (x1, y1) to (x2, y2)
  // without hitting any active ball (excluding ignoreIdsArray), straight rail, jaw wall, or jaw arc.
  function isLineClear(balls, x1, y1, x2, y2, radius, ignoreIdsArray) {
    if (!isFiniteNumber(x1) || !isFiniteNumber(y1) || !isFiniteNumber(x2) || !isFiniteNumber(y2)) {
      return false;
    }

    var dx = x2 - x1;
    var dy = y2 - y1;
    var dist = Math.hypot(dx, dy);
    if (dist < 1e-6) return true;

    var ndx = dx / dist;
    var ndy = dy / dist;
    var r = isFiniteNumber(radius) ? Math.max(0, radius) : C.BALL_RADIUS;
    var limit = dist - 1e-4;

    // 1. Balls
    if (balls) {
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!isActiveBall(b) || isIdIgnored(b.id, ignoreIdsArray)) continue;
        var br = getBallRadius(b);
        var bt = rayCircleHit(x1, y1, ndx, ndy, b.x, b.y, r + br);
        if (bt !== null && bt < limit) return false;
      }
    }

    // 2. Straight cushion rails and beveled jaw walls
    var segments = C.SEGMENTS;
    for (var s = 0; s < segments.length; s++) {
      var seg = segments[s];
      var segHit = raySegmentHit(x1, y1, ndx, ndy, seg, r, seg.kind === 'jaw');
      if (segHit && segHit.t < limit) return false;
    }

    // 3. Rounded jaw tip arcs
    var jawArcs = C.JAW_ARCS;
    for (var j = 0; j < jawArcs.length; j++) {
      var arc = jawArcs[j];
      var at = rayCircleHit(x1, y1, ndx, ndy, arc.x, arc.y, r + arc.r);
      if (at !== null && at < limit) return false;
    }

    return true;
  }

  global.PoolAiming = {
    predictShot: predictShot,
    isLineClear: isLineClear
  };
})(typeof window !== 'undefined' ? window : globalThis);
