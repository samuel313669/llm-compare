(function (global) {
  'use strict';

  var C = global.PoolConstants;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function resolveDeps(options) {
    var opts = options || {};
    return {
      difficulty: opts.difficulty === 'club' ? 'club' : 'pro',
      rules: opts.rules || global.PoolRules || null,
      physics: opts.physics || global.PoolPhysics || null,
      aiming: opts.aiming || global.PoolAiming || null,
      rng: typeof opts.rng === 'function' ? opts.rng : Math.random
    };
  }

  function isActiveBall(physics, b) {
    if (!b) return false;
    if (physics && typeof physics.isActiveBall === 'function') {
      return physics.isActiveBall(b);
    }
    return !b.pocketed && !b.sinking;
  }

  function getCueBall(physics, balls) {
    if (physics && typeof physics.getCueBall === 'function') {
      return physics.getCueBall(balls);
    }
    for (var i = 0; i < balls.length; i++) {
      if (balls[i] && balls[i].id === 0) return balls[i];
    }
    return null;
  }

  function isValidCuePlacement(physics, balls, x, y, kitchenOnly) {
    if (physics && typeof physics.isValidCuePlacement === 'function') {
      return physics.isValidCuePlacement(balls, x, y, kitchenOnly);
    }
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
      if (!b || b.id === 0 || b.pocketed || b.sinking) continue;
      var dx = x - b.x;
      var dy = y - b.y;
      if (dx * dx + dy * dy < minSepSq) return false;
    }
    return true;
  }

  function getCurrentPlayer(state) {
    if (state && typeof state.currentPlayer !== 'undefined') {
      return state.currentPlayer;
    }
    return 0;
  }

  function isLegalTarget(rules, physics, state, balls, ballId, player) {
    if (ballId === 0) return false;
    if (rules && typeof rules.isLegalTargetBall === 'function') {
      return Boolean(rules.isLegalTargetBall(state, balls, ballId, player));
    }
    // Fallback if rules module is omitted
    var assignedGroup = null;
    if (state) {
      if (state.players && state.players[player] && typeof state.players[player].group === 'string') {
        assignedGroup = state.players[player].group;
      } else {
        var map = state.playerGroups || state.groups || state.assignments || null;
        if (map && typeof map[player] === 'string') {
          assignedGroup = map[player];
        }
      }
    }
    if (assignedGroup === 'solids' || assignedGroup === 'stripes') {
      var remaining = 0;
      for (var i = 0; i < balls.length; i++) {
        var b = balls[i];
        if (!isActiveBall(physics, b)) continue;
        if (C.getBallGroup(b.id) === assignedGroup) remaining++;
      }
      return remaining > 0 ? C.getBallGroup(ballId) === assignedGroup : ballId === 8;
    }
    var nonEight = 0;
    for (var j = 0; j < balls.length; j++) {
      var nb = balls[j];
      if (!isActiveBall(physics, nb)) continue;
      if (nb.id !== 0 && nb.id !== 8) nonEight++;
    }
    return nonEight > 0 ? ballId !== 8 : ballId === 8;
  }

  function getLegalTargetBalls(rules, physics, state, balls, player) {
    var out = [];
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(physics, b) || b.id === 0) continue;
      if (isLegalTarget(rules, physics, state, balls, b.id, player)) {
        out.push(b);
      }
    }
    return out;
  }

  function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1;
    var dy = y2 - y1;
    var lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-12) {
      var ox = px - x1;
      var oy = py - y1;
      return ox * ox + oy * oy;
    }
    var t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    var cx = x1 + t * dx;
    var cy = y1 + t * dy;
    var ex = px - cx;
    var ey = py - cy;
    return ex * ex + ey * ey;
  }

  function isIgnored(id, ignoreIds) {
    if (!ignoreIds) return false;
    for (var i = 0; i < ignoreIds.length; i++) {
      if (ignoreIds[i] === id) return true;
    }
    return false;
  }

  // Exact inline circle-segment clearance check (minDist = required center-to-center distance)
  function isSegmentClearInline(physics, balls, x1, y1, x2, y2, minDist, ignoreIds) {
    var minDistSq = minDist * minDist;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(physics, b)) continue;
      if (isIgnored(b.id, ignoreIds)) continue;
      if (pointToSegmentDistSq(b.x, b.y, x1, y1, x2, y2) < minDistSq) {
        return false;
      }
    }
    return true;
  }

  function checkLineClear(aiming, physics, balls, x1, y1, x2, y2, minDist, ignoreIds) {
    if (!isSegmentClearInline(physics, balls, x1, y1, x2, y2, minDist, ignoreIds)) {
      return false;
    }
    if (aiming && typeof aiming.isLineClear === 'function') {
      try {
        // Pass BALL_RADIUS safely so aiming implementations that add b.r internally check 2*R,
        // while implementations treating it as minDist remain covered by the inline 2*R check above.
        var res = aiming.isLineClear(balls, x1, y1, x2, y2, C.BALL_RADIUS, ignoreIds);
        if (typeof res === 'boolean') return res;
      } catch (_err) {
        // Fallback to inline geometric clearance result
      }
    }
    return true;
  }

  function isPathClearOfJawArcs(x1, y1, x2, y2, tolerance) {
    var arcs = C.JAW_ARCS;
    var tol = typeof tolerance === 'number' ? tolerance : 1.2;
    for (var i = 0; i < arcs.length; i++) {
      var arc = arcs[i];
      var minDist = C.BALL_RADIUS + arc.r - tol;
      if (pointToSegmentDistSq(arc.x, arc.y, x1, y1, x2, y2) < minDist * minDist) {
        return false;
      }
    }
    return true;
  }

  // Exact analytic raycast of cue ball (radius R) against active balls and straight cushions / jaw arcs
  function castFirstBallHit(physics, balls, startX, startY, dirX, dirY) {
    var bestT = Infinity;
    var bestBallId = null;
    var bestType = 'none';
    var R = C.BALL_RADIUS;
    var hitSum = C.BALL_DIAMETER;
    var hitSumSq = hitSum * hitSum;

    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(physics, b) || b.id === 0) continue;
      var ox = b.x - startX;
      var oy = b.y - startY;
      var proj = ox * dirX + oy * dirY;
      if (proj < 0) continue;
      var perpSq = ox * ox + oy * oy - proj * proj;
      if (perpSq >= hitSumSq) continue;
      var thc = Math.sqrt(hitSumSq - perpSq);
      var t = proj - thc;
      if (t < 0 && proj >= 0) t = 0;
      if (t >= 0 && t < bestT) {
        bestT = t;
        bestBallId = b.id;
        bestType = 'ball';
      }
    }

    // Check straight cushion faces shifted inward by R
    var minX = R;
    var maxX = C.TABLE_WIDTH - R;
    var minY = R;
    var maxY = C.TABLE_HEIGHT - R;
    var mid = C.TABLE_WIDTH * 0.5;
    var cg = C.CORNER_GAP;
    var sg = C.SIDE_GAP;

    function testRailX(rx, nxCheck) {
      if (dirX * nxCheck >= -1e-7) return;
      var t = (rx - startX) / dirX;
      if (t < 0 || t >= bestT) return;
      var hy = startY + t * dirY;
      if (hy > cg && hy < C.TABLE_HEIGHT - cg) {
        bestT = t;
        bestBallId = null;
        bestType = 'rail';
      }
    }

    function testRailY(ry, nyCheck) {
      if (dirY * nyCheck >= -1e-7) return;
      var t = (ry - startY) / dirY;
      if (t < 0 || t >= bestT) return;
      var hx = startX + t * dirX;
      if ((hx > cg && hx < mid - sg) || (hx > mid + sg && hx < C.TABLE_WIDTH - cg)) {
        bestT = t;
        bestBallId = null;
        bestType = 'rail';
      }
    }

    testRailX(minX, 1);
    testRailX(maxX, -1);
    testRailY(minY, 1);
    testRailY(maxY, -1);

    // Check rounded jaw tip circles
    var arcs = C.JAW_ARCS;
    for (var j = 0; j < arcs.length; j++) {
      var arc = arcs[j];
      var aSum = R + arc.r;
      var aox = arc.x - startX;
      var aoy = arc.y - startY;
      var aproj = aox * dirX + aoy * dirY;
      if (aproj < 0) continue;
      var aPerpSq = aox * aox + aoy * aoy - aproj * aproj;
      if (aPerpSq >= aSum * aSum) continue;
      var at = aproj - Math.sqrt(aSum * aSum - aPerpSq);
      if (at >= 0 && at < bestT) {
        bestT = at;
        bestBallId = null;
        bestType = 'rail';
      }
    }

    return {
      hitType: bestType,
      ballId: bestBallId,
      distance: bestT
    };
  }

  function extractPredictedBallId(pred) {
    if (!pred || typeof pred !== 'object') return undefined;
    if (typeof pred.hitBallId === 'number') return pred.hitBallId;
    if (typeof pred.ballId === 'number') return pred.ballId;
    if (typeof pred.targetBallId === 'number') return pred.targetBallId;
    if (pred.hitBall && typeof pred.hitBall.id === 'number') return pred.hitBall.id;
    return undefined;
  }

  function verifyFirstBallHit(aiming, physics, balls, cue, dirX, dirY, targetId) {
    var inlineHit = castFirstBallHit(physics, balls, cue.x, cue.y, dirX, dirY);
    if (inlineHit.hitType !== 'ball' || inlineHit.ballId !== targetId) {
      return false;
    }
    if (aiming && typeof aiming.predictShot === 'function') {
      try {
        var pred = aiming.predictShot(balls, dirX, dirY);
        if (pred && typeof pred === 'object') {
          var predBallId = extractPredictedBallId(pred);
          if (typeof pred.hitType === 'string') {
            if (pred.hitType === 'ball') {
              if (typeof predBallId === 'number') return predBallId === targetId;
            } else if (pred.hitType === 'rail' || pred.hitType === 'jaw' || pred.hitType === 'pocket') {
              return false;
            }
          } else if (typeof predBallId === 'number') {
            return predBallId === targetId;
          }
        }
      } catch (_err) {
        // Fallback to exact inline raycast
      }
    }
    return true;
  }

  // Exact inverse of PoolPhysics cloth friction: dv/dt = -a - k*v
  function speedForTravel(dist, endSpeed) {
    var d = Math.max(0, dist);
    var vEnd = Math.max(0, endSpeed);
    var a = C.ROLLING_DECEL;
    var k = C.LINEAR_DAMPING;
    if (k < 1e-6) {
      return Math.sqrt(vEnd * vEnd + 2 * a * d);
    }
    var ak = a / k;
    var v = Math.sqrt(vEnd * vEnd + 2 * a * d) * 1.04 + 12;
    for (var i = 0; i < 4; i++) {
      var ratio = (v + ak) / (vEnd + ak);
      if (ratio <= 0) break;
      var f = (v - vEnd) / k - (ak / k) * Math.log(ratio) - d;
      var df = (1 / k) - (ak / k) / (v + ak);
      if (Math.abs(df) < 1e-7) break;
      v -= f / df;
      if (v < vEnd) v = vEnd;
    }
    return v;
  }

  function estimateShotSpeed(distCueGhost, distTargetPocket, cosCut, pocketType) {
    // Firm enough to drop cleanly past felt drag & lip slope, gentle enough to avoid rattling out
    var desiredPocketSpeed = pocketType === 'side' ? 175 : 155;
    if (distTargetPocket > 420) desiredPocketSpeed += 35;
    else if (distTargetPocket < 95) desiredPocketSpeed -= 30;

    var objSpeedNeeded = speedForTravel(distTargetPocket, desiredPocketSpeed);
    var transfer = (1 + C.BALL_RESTITUTION) * 0.5; // 0.9825
    var cueImpactSpeed = objSpeedNeeded / (transfer * Math.max(cosCut, 0.22));
    var cueStartSpeed = speedForTravel(distCueGhost, cueImpactSpeed);

    var minNice = Math.max(C.MIN_SHOT_SPEED * 3.0, 150);
    var maxNice = C.MAX_SHOT_SPEED * 0.90;
    return clamp(cueStartSpeed, minNice, maxNice);
  }

  // Heuristic measure of how likely the post-impact cue tangent aims into a pocket
  function estimateScratchRisk(ghostX, ghostY, dirX, dirY, targetDirX, targetDirY, cosCut) {
    // Tangent direction after equal-mass collision (component perpendicular to targetDir)
    var tx = dirX - cosCut * targetDirX;
    var ty = dirY - cosCut * targetDirY;
    var tLen = Math.hypot(tx, ty);
    if (tLen < 0.08) return 0; // dead straight: stop/stun-like minimal tangent travel
    tx /= tLen;
    ty /= tLen;

    var maxRisk = 0;
    var pockets = C.POCKETS;
    for (var i = 0; i < pockets.length; i++) {
      var p = pockets[i];
      var px = p.x - ghostX;
      var py = p.y - ghostY;
      var dist = Math.hypot(px, py);
      if (dist < 1) continue;
      var align = (tx * px + ty * py) / dist;
      if (align > 0.90) {
        var r = ((align - 0.90) / 0.10) * clamp(1 - dist / 900, 0.2, 1.0) * tLen;
        if (r > maxRisk) maxRisk = r;
      }
    }
    return maxRisk;
  }

  function makeShotResult(dirX, dirY, speed, targetBallId, pocketId, isBankOrSafety, ghostX, ghostY, confidence) {
    var len = Math.hypot(dirX, dirY);
    var ux = len > 1e-8 ? dirX / len : 1;
    var uy = len > 1e-8 ? dirY / len : 0;
    var spd = clamp(isFinite(speed) ? speed : C.MIN_SHOT_SPEED, C.MIN_SHOT_SPEED, C.MAX_SHOT_SPEED);
    return {
      dirX: ux,
      dirY: uy,
      speed: spd,
      power01: clamp(spd / C.MAX_SHOT_SPEED, 0, 1),
      targetBallId: targetBallId !== undefined ? targetBallId : null,
      pocketId: pocketId !== undefined ? pocketId : null,
      isBankOrSafety: Boolean(isBankOrSafety),
      ghostX: (typeof ghostX === 'number' && isFinite(ghostX)) ? ghostX : null,
      ghostY: (typeof ghostY === 'number' && isFinite(ghostY)) ? ghostY : null,
      confidence: clamp(isFinite(confidence) ? confidence : 0, 0, 1)
    };
  }

  function analyzeSimResult(sim, rules, physics, state, originalBalls, player, isEightBallLegal) {
    var events = sim.events || [];
    var firstBallHit = null;
    var firstBallHitIndex = -1;
    var railOrPotAfterContact = false;
    var pocketedIds = [];
    var pocketedSet = {};
    var scratched = false;
    var pottedEight = false;

    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (!ev) continue;
      if (ev.type === 'ballHit' && firstBallHit === null) {
        if (ev.a === 0) {
          firstBallHit = ev.b;
          firstBallHitIndex = i;
        } else if (ev.b === 0) {
          firstBallHit = ev.a;
          firstBallHitIndex = i;
        }
      } else if (ev.type === 'pocketDrop') {
        if (!pocketedSet[ev.ball]) {
          pocketedSet[ev.ball] = true;
          pocketedIds.push(ev.ball);
          if (ev.ball === 0) scratched = true;
          else if (ev.ball === 8) pottedEight = true;
        }
        if (firstBallHitIndex >= 0 && i > firstBallHitIndex) {
          railOrPotAfterContact = true;
        }
      } else if (ev.type === 'railHit' && firstBallHitIndex >= 0 && i > firstBallHitIndex) {
        railOrPotAfterContact = true;
      }
    }

    // Fallback check against final ball states in case sinking ended via state
    if (sim.balls) {
      for (var k = 0; k < sim.balls.length; k++) {
        var sb = sim.balls[k];
        if (!sb || !(sb.pocketed || sb.sinking)) continue;
        if (!pocketedSet[sb.id]) {
          var ob = originalBalls[k];
          if (ob && ob.id === sb.id && !ob.pocketed && !ob.sinking) {
            pocketedSet[sb.id] = true;
            pocketedIds.push(sb.id);
            if (sb.id === 0) scratched = true;
            else if (sb.id === 8) pottedEight = true;
          }
        }
      }
    }

    var hitLegalFirst = firstBallHit !== null &&
      isLegalTarget(rules, physics, state, originalBalls, firstBallHit, player);

    var pottedLegalIds = [];
    var pottedOpponentIds = [];
    for (var p = 0; p < pocketedIds.length; p++) {
      var pid = pocketedIds[p];
      if (pid === 0 || pid === 8) continue;
      if (isLegalTarget(rules, physics, state, originalBalls, pid, player)) {
        pottedLegalIds.push(pid);
      } else {
        pottedOpponentIds.push(pid);
      }
    }

    var wonEight = pottedEight && isEightBallLegal && hitLegalFirst && !scratched;
    var lostEight = pottedEight && !isEightBallLegal;
    var foul = scratched || !hitLegalFirst;

    return {
      firstBallHit: firstBallHit,
      hitLegalFirst: hitLegalFirst,
      railOrPotAfterContact: railOrPotAfterContact,
      scratched: scratched,
      pottedEight: pottedEight,
      wonEight: wonEight,
      lostEight: lostEight,
      pottedLegalIds: pottedLegalIds,
      pottedOpponentIds: pottedOpponentIds,
      pocketedIds: pocketedIds,
      foul: foul
    };
  }

  function evaluateCueLeave(simBalls, rules, physics, state, originalBalls, player, pottedIds) {
    var cue = getCueBall(physics, simBalls);
    if (!cue || cue.pocketed || cue.sinking) return -100;

    var score = 0;
    var W = C.TABLE_WIDTH;
    var H = C.TABLE_HEIGHT;

    // Slight preference away from cushions
    var wallDist = Math.min(cue.x, W - cue.x, cue.y, H - cue.y);
    if (wallDist < 22) score -= 28;
    else if (wallDist < 42) score -= 10;
    else score += 6;

    // Avoid stopping right in front of a pocket mouth
    for (var p = 0; p < C.POCKETS.length; p++) {
      var pk = C.POCKETS[p];
      var pd = Math.hypot(cue.x - pk.mouthX, cue.y - pk.mouthY);
      if (pd < 46) {
        score -= 22;
        break;
      }
    }

    // Mild preference toward center table when position is open
    var centerDist = Math.hypot(cue.x - W * 0.5, cue.y - H * 0.5);
    score += clamp(14 - centerDist * 0.025, 0, 14);

    // Check clear sightline to remaining legal balls (or 8-ball if player cleared group!)
    var pottedMap = {};
    for (var m = 0; m < pottedIds.length; m++) pottedMap[pottedIds[m]] = true;

    var nextTargets = [];
    var nonEightLegalLeft = 0;
    for (var i = 0; i < simBalls.length; i++) {
      var b = simBalls[i];
      if (!isActiveBall(physics, b) || b.id === 0) continue;
      if (b.id !== 8 && isLegalTarget(rules, physics, state, originalBalls, b.id, player)) {
        nonEightLegalLeft++;
        nextTargets.push(b);
      }
    }

    if (nonEightLegalLeft === 0) {
      // Next shot is 8-ball
      for (var j = 0; j < simBalls.length; j++) {
        if (simBalls[j].id === 8 && isActiveBall(physics, simBalls[j])) {
          nextTargets.push(simBalls[j]);
          break;
        }
      }
    }

    var bestLeave = 0;
    for (var t = 0; t < nextTargets.length; t++) {
      var tb = nextTargets[t];
      var dist = Math.hypot(tb.x - cue.x, tb.y - cue.y);
      if (dist < 40 || dist > 780) continue;
      if (isSegmentClearInline(physics, simBalls, cue.x, cue.y, tb.x, tb.y, C.BALL_DIAMETER - 0.5, [0, tb.id])) {
        var val = dist < 340 ? 22 : (dist < 520 ? 15 : 8);
        if (val > bestLeave) bestLeave = val;
      }
    }
    score += bestLeave;

    return score;
  }

  function scoreSimulation(candidate, analysis, simBalls, rules, physics, state, originalBalls, player, isEightBallLegal, difficulty) {
    if (analysis.lostEight) return -120000;
    if (analysis.wonEight) {
      return 30000 + candidate.heuristic * 0.5;
    }
    if (analysis.scratched) {
      return -55000 + (analysis.pottedLegalIds.length * 100);
    }
    if (!analysis.hitLegalFirst) {
      return -22000;
    }

    var leaveWeight = difficulty === 'pro' ? 1.35 : 0.45;
    var leaveScore = evaluateCueLeave(simBalls, rules, physics, state, originalBalls, player, analysis.pocketedIds);

    if (analysis.pottedLegalIds.length > 0 && !isEightBallLegal) {
      var potScore = 10000 + analysis.pottedLegalIds.length * 1200;
      if (analysis.pottedOpponentIds.length === 0) potScore += 240;
      else potScore -= analysis.pottedOpponentIds.length * 140;
      // On open table, slightly prefer claiming a single group cleanly
      if (state && state.openTable && analysis.pottedLegalIds.length > 1) {
        var hasSolidPot = false;
        var hasStripePot = false;
        for (var pg = 0; pg < analysis.pottedLegalIds.length; pg++) {
          var grp = C.getBallGroup(analysis.pottedLegalIds[pg]);
          if (grp === 'solids') hasSolidPot = true;
          else if (grp === 'stripes') hasStripePot = true;
        }
        if (!(hasSolidPot && hasStripePot)) potScore += 120;
      }
      potScore += candidate.heuristic * 0.9;
      potScore += leaveScore * leaveWeight;
      return potScore;
    }

    if (analysis.pottedLegalIds.length > 0 && isEightBallLegal) {
      // Shouldn't happen when only 8 is legal; treat as legal non-win
      return 2000 + leaveScore * leaveWeight;
    }

    // No legal pot dropped (PoolRules requires hitting legal ball first and no scratch)
    var missScore = 0;
    if (analysis.railOrPotAfterContact) missScore += 450;
    if (analysis.pottedOpponentIds.length > 0) missScore -= 300 * analysis.pottedOpponentIds.length;
    missScore += candidate.heuristic * 0.25 + leaveScore * leaveWeight;
    return missScore;
  }

  function chooseBreakShot(balls, state, deps) {
    var cue = getCueBall(deps.physics, balls);
    if (!cue || !isActiveBall(deps.physics, cue)) {
      return makeShotResult(1, 0, C.MAX_SHOT_SPEED * 0.94, 1, null, false, null, null, 0.5);
    }

    // Locate apex ball (id 1 preferred, else closest active ball to foot spot)
    var apex = null;
    for (var i = 0; i < balls.length; i++) {
      var b = balls[i];
      if (!isActiveBall(deps.physics, b) || b.id === 0) continue;
      if (b.id === 1) {
        apex = b;
        break;
      }
      if (!apex) apex = b;
      else {
        var dCur = Math.hypot(b.x - C.FOOT_SPOT_X, b.y - C.FOOT_SPOT_Y);
        var dBest = Math.hypot(apex.x - C.FOOT_SPOT_X, apex.y - C.FOOT_SPOT_Y);
        if (dCur < dBest) apex = b;
      }
    }

    if (!apex) {
      return makeShotResult(1, 0, C.MAX_SHOT_SPEED * 0.94, null, null, false, null, null, 0.5);
    }

    var isPro = deps.difficulty === 'pro';
    var powerFrac = isPro ? 0.955 : 0.92;
    var speed = C.MAX_SHOT_SPEED * powerFrac;
    var offsets = isPro
      ? [0.18 * C.BALL_RADIUS, -0.18 * C.BALL_RADIUS, 0.08 * C.BALL_RADIUS]
      : [0.14 * C.BALL_RADIUS, -0.22 * C.BALL_RADIUS];

    var player = getCurrentPlayer(state);
    var bestShot = null;
    var bestScore = -Infinity;

    for (var k = 0; k < offsets.length; k++) {
      var tx = apex.x;
      var ty = apex.y + offsets[k];
      var dx = tx - cue.x;
      var dy = ty - cue.y;
      var len = Math.hypot(dx, dy) || 1;
      var ux = dx / len;
      var uy = dy / len;

      var simScore = 0;
      if (deps.physics && typeof deps.physics.simulateShot === 'function') {
        var sim = deps.physics.simulateShot(balls, ux, uy, speed, 4.5);
        var analysis = analyzeSimResult(sim, deps.rules, deps.physics, state, balls, player, false);

        if (analysis.scratched) simScore -= 50000;
        if (analysis.pottedEight) simScore -= 100000; // PoolRules treats break 8-ball drop as immediate loss
        if (analysis.firstBallHit === apex.id) simScore += 1000;
        simScore += analysis.pottedLegalIds.length * 1400;
        if (analysis.railOrPotAfterContact) simScore += 500;

        // Reward wider scatter of rack balls
        var spread = 0;
        for (var bi = 0; bi < sim.balls.length; bi++) {
          var sb = sim.balls[bi];
          if (sb.id === 0 || sb.pocketed || sb.sinking) continue;
          spread += Math.hypot(sb.x - C.FOOT_SPOT_X, sb.y - C.FOOT_SPOT_Y);
        }
        simScore += spread * 0.15;
      }

      if (simScore > bestScore) {
        bestScore = simScore;
        bestShot = makeShotResult(ux, uy, speed, apex.id, null, false, tx, ty, 0.85);
      }
    }

    return bestShot || makeShotResult(apex.x - cue.x, apex.y - cue.y, speed, apex.id, null, false, apex.x, apex.y, 0.75);
  }

  function generateDirectCandidates(balls, cue, legalTargets, deps) {
    var R = C.BALL_RADIUS;
    var minX = R + 1;
    var maxX = C.TABLE_WIDTH - R - 1;
    var minY = R + 1;
    var maxY = C.TABLE_HEIGHT - R - 1;
    var candidates = [];
    var seenPair = {};

    for (var i = 0; i < legalTargets.length; i++) {
      var target = legalTargets[i];
      for (var p = 0; p < C.POCKETS.length; p++) {
        var pocket = C.POCKETS[p];
        var aimVariants = [
          { x: pocket.x, y: pocket.y, blend: 'center' },
          { x: pocket.mouthX * 0.35 + pocket.x * 0.65, y: pocket.mouthY * 0.35 + pocket.y * 0.65, blend: 'mouth' }
        ];

        for (var v = 0; v < aimVariants.length; v++) {
          var aim = aimVariants[v];
          var pdx = aim.x - target.x;
          var pdy = aim.y - target.y;
          var distTP = Math.hypot(pdx, pdy);
          if (distTP < 1e-3) continue;

          var ux = pdx / distTP;
          var uy = pdy / distTP;

          // Check entry angle into pocket mouth so impossible shallow side-pocket shots are skipped
          var approachDot = ux * pocket.entryNx + uy * pocket.entryNy;
          var minApproach = pocket.type === 'side' ? 0.48 : 0.30;
          if (approachDot < minApproach) continue;

          // Ghost ball center directly behind target ball along target->pocket line
          var gx = target.x - ux * C.BALL_DIAMETER;
          var gy = target.y - uy * C.BALL_DIAMETER;

          // Reject ghost balls outside playable bed
          if (gx < minX || gx > maxX || gy < minY || gy > maxY) continue;

          var cdx = gx - cue.x;
          var cdy = gy - cue.y;
          var distCG = Math.hypot(cdx, cdy);
          if (distCG < 1e-3) continue;

          var cxDir = cdx / distCG;
          var cyDir = cdy / distCG;

          var cosCut = cxDir * ux + cyDir * uy;
          if (cosCut < 0.22) continue;

          // Line-of-sight: cue -> ghost ball (ignoring [0, target.id])
          var clearCue = checkLineClear(
            deps.aiming, deps.physics, balls,
            cue.x, cue.y, gx, gy,
            C.BALL_DIAMETER - 0.2,
            [0, target.id]
          );
          if (!clearCue) continue;

          // Line-of-sight: target -> pocket entry mouth (ignoring [target.id, 0])
          var clearTarget = checkLineClear(
            deps.aiming, deps.physics, balls,
            target.x, target.y, pocket.mouthX, pocket.mouthY,
            C.BALL_DIAMETER - 0.2,
            [target.id, 0]
          );
          if (!clearTarget) continue;

          // Ensure target path clears rounded pocket jaw tips
          if (!isPathClearOfJawArcs(target.x, target.y, aim.x, aim.y, 1.4)) continue;

          // Verify cue ball actually strikes target.id FIRST
          if (!verifyFirstBallHit(deps.aiming, deps.physics, balls, cue, cxDir, cyDir, target.id)) continue;

          var key = target.id + ':' + pocket.id;
          if (seenPair[key]) continue;
          seenPair[key] = true;

          var speed = estimateShotSpeed(distCG, distTP, cosCut, pocket.type);
          var scratchRisk = estimateScratchRisk(gx, gy, cxDir, cyDir, ux, uy, cosCut);

          var heuristic = 0;
          heuristic += cosCut * 135;
          heuristic += Math.pow(cosCut, 2.2) * 45; // bonus for near-straight high-percentage pots
          heuristic -= distTP * 0.145;
          heuristic -= distCG * 0.068;
          heuristic += approachDot * 38;
          heuristic += pocket.type === 'corner' ? 18 : 4;
          if (distTP < 120) heuristic += (120 - distTP) * 0.28; // easy hangers
          if (distCG < 180) heuristic += (180 - distCG) * 0.10;
          heuristic -= scratchRisk * 95;

          candidates.push({
            dirX: cxDir,
            dirY: cyDir,
            speed: speed,
            targetBallId: target.id,
            pocketId: pocket.id,
            ghostX: gx,
            ghostY: gy,
            cosCut: cosCut,
            distCG: distCG,
            distTP: distTP,
            approachDot: approachDot,
            heuristic: heuristic,
            isBankOrSafety: false
          });
          break; // pocket center passed; no need to duplicate with mouth-blended variant
        }
      }
    }

    candidates.sort(function (a, b) { return b.heuristic - a.heuristic; });
    return candidates;
  }

  function applyClubJitter(shot, balls, state, deps, candidate, isEightBallLegal) {
    // Only add subtle natural inaccuracy on 'club' difficulty, never intentionally spoiling hangers
    var dist = candidate ? (candidate.distCG + candidate.distTP * 0.8) : 300;
    var cutFactor = candidate ? (1 - candidate.cosCut) : 0.3;
    var angleSpread = clamp(0.004 + cutFactor * 0.014 + Math.max(0, dist - 140) * 0.000018, 0.002, 0.022);
    if (candidate && candidate.distTP < 95 && candidate.cosCut > 0.82) {
      angleSpread *= 0.25; // easy hangers stay reliable
    }

    var angleErr = (deps.rng() * 2 - 1) * angleSpread;
    var c = Math.cos(angleErr);
    var s = Math.sin(angleErr);
    var jx = shot.dirX * c - shot.dirY * s;
    var jy = shot.dirX * s + shot.dirY * c;
    var speedErr = 1 + (deps.rng() * 2 - 1) * 0.06;
    var jSpeed = clamp(shot.speed * speedErr, C.MIN_SHOT_SPEED * 2.5, C.MAX_SHOT_SPEED * 0.94);

    if (deps.physics && typeof deps.physics.simulateShot === 'function') {
      var player = getCurrentPlayer(state);
      var sim = deps.physics.simulateShot(balls, jx, jy, jSpeed, 4.2);
      var analysis = analyzeSimResult(sim, deps.rules, deps.physics, state, balls, player, isEightBallLegal);
      if (analysis.lostEight || analysis.scratched || !analysis.hitLegalFirst) {
        // Keep the clean verified shot if random jitter caused an unfair freak foul
        return shot;
      }
    }

    return makeShotResult(
      jx, jy, jSpeed,
      shot.targetBallId, shot.pocketId, shot.isBankOrSafety,
      shot.ghostX, shot.ghostY, shot.confidence * 0.92
    );
  }

  function buildDirectSafetyCandidates(balls, cue, legalTargets, deps) {
    var candidates = [];
    var offsets = [
      0,
      -0.35 * C.BALL_RADIUS,
      0.35 * C.BALL_RADIUS,
      -0.85 * C.BALL_RADIUS,
      0.85 * C.BALL_RADIUS,
      -1.55 * C.BALL_RADIUS,
      1.55 * C.BALL_RADIUS
    ];

    for (var i = 0; i < legalTargets.length; i++) {
      var target = legalTargets[i];
      var baseDx = target.x - cue.x;
      var baseDy = target.y - cue.y;
      var baseDist = Math.hypot(baseDx, baseDy);
      if (baseDist < 1e-3) continue;
      var px = -baseDy / baseDist;
      var py = baseDx / baseDist;

      for (var o = 0; o < offsets.length; o++) {
        var off = offsets[o];
        var tx = target.x + px * off;
        var ty = target.y + py * off;
        var dx = tx - cue.x;
        var dy = ty - cue.y;
        var dLen = Math.hypot(dx, dy);
        if (dLen < 1e-3) continue;
        var ux = dx / dLen;
        var uy = dy / dLen;

        if (!verifyFirstBallHit(deps.aiming, deps.physics, balls, cue, ux, uy, target.id)) {
          continue;
        }

        // Moderate speed sufficient to drive ball or cue to a rail (avoiding no-rail foul)
        var speed = clamp(speedForTravel(baseDist + 240, 120), 260, 560);
        candidates.push({
          dirX: ux,
          dirY: uy,
          speed: speed,
          targetBallId: target.id,
          pocketId: null,
          ghostX: tx,
          ghostY: ty,
          heuristic: 100 - baseDist * 0.08 - (o === 0 ? 0 : 12),
          isBankOrSafety: true
        });
        break; // one clean hit vector per target is usually enough
      }
    }

    candidates.sort(function (a, b) { return b.heuristic - a.heuristic; });
    return candidates;
  }

  function isBounceOnStraightRail(axis, pos) {
    var mid = C.TABLE_WIDTH * 0.5;
    var cg = C.CORNER_GAP + 8;
    var sg = C.SIDE_GAP + 8;
    if (axis === 'x') {
      return (pos > cg && pos < mid - sg) || (pos > mid + sg && pos < C.TABLE_WIDTH - cg);
    }
    return pos > cg && pos < C.TABLE_HEIGHT - cg;
  }

  // Exact inelastic 1-rail kick vectors toward legal target balls + 24 radial rays when snookered
  function buildEscapeCandidates(balls, cue, legalTargets, deps) {
    var R = C.BALL_RADIUS;
    var W = C.TABLE_WIDTH;
    var H = C.TABLE_HEIGHT;
    var e = C.RAIL_RESTITUTION;
    var kickCandidates = [];
    var seenAngles = [];

    function isDuplicateAngle(ux, uy) {
      for (var i = 0; i < seenAngles.length; i++) {
        if (ux * seenAngles[i].x + uy * seenAngles[i].y > 0.996) return true;
      }
      seenAngles.push({ x: ux, y: uy });
      return false;
    }

    var rails = [
      { kind: 'top', plane: R, axis: 'y' },
      { kind: 'bottom', plane: H - R, axis: 'y' },
      { kind: 'left', plane: R, axis: 'x' },
      { kind: 'right', plane: W - R, axis: 'x' }
    ];

    for (var t = 0; t < legalTargets.length; t++) {
      var target = legalTargets[t];
      for (var r = 0; r < rails.length; r++) {
        var rail = rails[r];
        var dn1, dn2, bx, by, leg1, leg2;

        if (rail.axis === 'y') {
          dn1 = Math.abs(cue.y - rail.plane);
          dn2 = Math.abs(target.y - rail.plane);
          if (dn1 < 1 || dn2 < 1) continue;
          var fracY = dn1 / (dn1 + dn2 / e);
          bx = cue.x + (target.x - cue.x) * fracY;
          by = rail.plane;
          if (!isBounceOnStraightRail('x', bx)) continue;
        } else {
          dn1 = Math.abs(cue.x - rail.plane);
          dn2 = Math.abs(target.x - rail.plane);
          if (dn1 < 1 || dn2 < 1) continue;
          var fracX = dn1 / (dn1 + dn2 / e);
          bx = rail.plane;
          by = cue.y + (target.y - cue.y) * fracX;
          if (!isBounceOnStraightRail('y', by)) continue;
        }

        if (!isSegmentClearInline(deps.physics, balls, cue.x, cue.y, bx, by, C.BALL_DIAMETER - 0.5, [0])) {
          continue;
        }
        if (!isSegmentClearInline(deps.physics, balls, bx, by, target.x, target.y, C.BALL_DIAMETER - 0.5, [0, target.id])) {
          continue;
        }

        leg1 = Math.hypot(bx - cue.x, by - cue.y);
        leg2 = Math.hypot(target.x - bx, target.y - by);
        var ux = (bx - cue.x) / (leg1 || 1);
        var uy = (by - cue.y) / (leg1 || 1);
        if (isDuplicateAngle(ux, uy)) continue;

        var totalDist = leg1 + leg2;
        var speed = clamp(speedForTravel(totalDist + 160, 140), 460, 920);
        kickCandidates.push({
          dirX: ux,
          dirY: uy,
          speed: speed,
          targetBallId: target.id,
          pocketId: null,
          ghostX: bx,
          ghostY: by,
          heuristic: 120 - totalDist * 0.08,
          isBankOrSafety: true
        });
      }
    }

    // Also add 24 radial directions (pre-filtered by first hit when possible)
    var numRays = 24;
    for (var ri = 0; ri < numRays; ri++) {
      var ang = (ri / numRays) * Math.PI * 2;
      var rx = Math.cos(ang);
      var ry = Math.sin(ang);
      if (isDuplicateAngle(rx, ry)) continue;
      var hit = castFirstBallHit(deps.physics, balls, cue.x, cue.y, rx, ry);
      var isDirectLegal = false;
      if (hit.hitType === 'ball') {
        for (var li = 0; li < legalTargets.length; li++) {
          if (legalTargets[li].id === hit.ballId) {
            isDirectLegal = true;
            break;
          }
        }
        if (!isDirectLegal) continue; // skip radial rays guaranteed to foul first
      }
      kickCandidates.push({
        dirX: rx,
        dirY: ry,
        speed: isDirectLegal ? 420 : 620,
        targetBallId: isDirectLegal ? hit.ballId : null,
        pocketId: null,
        ghostX: null,
        ghostY: null,
        heuristic: isDirectLegal ? 90 : 10,
        isBankOrSafety: true
      });
    }

    kickCandidates.sort(function (a, b) { return b.heuristic - a.heuristic; });
    return kickCandidates;
  }

  function chooseShot(balls, state, options) {
    var deps = resolveDeps(options);
    var cue = getCueBall(deps.physics, balls);
    if (!cue || !isActiveBall(deps.physics, cue)) {
      return makeShotResult(1, 0, C.MIN_SHOT_SPEED, null, null, true, null, null, 0);
    }

    if (state && state.isBreakShot) {
      return chooseBreakShot(balls, state, deps);
    }

    var player = getCurrentPlayer(state);
    var legalTargets = getLegalTargetBalls(deps.rules, deps.physics, state, balls, player);
    if (legalTargets.length === 0) {
      return makeShotResult(1, 0, C.MIN_SHOT_SPEED * 2, null, null, true, null, null, 0);
    }

    var isEightBallLegal = isLegalTarget(deps.rules, deps.physics, state, balls, 8, player);
    var canSim = Boolean(deps.physics && typeof deps.physics.simulateShot === 'function');
    var isPro = deps.difficulty === 'pro';

    // 1) Direct pocket candidates
    var directCandidates = generateDirectCandidates(balls, cue, legalTargets, deps);
    var maxSimDirect = isPro ? 8 : 6;
    var bestCandidate = null;
    var bestAnalysis = null;
    var bestScore = -Infinity;
    var verifiedPotFound = false;

    if (!canSim && directCandidates.length > 0) {
      var top = directCandidates[0];
      return makeShotResult(
        top.dirX, top.dirY, top.speed,
        top.targetBallId, top.pocketId, false,
        top.ghostX, top.ghostY, clamp(top.cosCut * 0.8, 0.25, 0.9)
      );
    }

    var simCount = Math.min(directCandidates.length, maxSimDirect);
    for (var i = 0; i < simCount; i++) {
      var cand = directCandidates[i];
      var sim = deps.physics.simulateShot(balls, cand.dirX, cand.dirY, cand.speed, 4.5);
      var analysis = analyzeSimResult(sim, deps.rules, deps.physics, state, balls, player, isEightBallLegal);
      var sc = scoreSimulation(cand, analysis, sim.balls, deps.rules, deps.physics, state, balls, player, isEightBallLegal, deps.difficulty);

      if (sc > bestScore) {
        bestScore = sc;
        bestCandidate = cand;
        bestAnalysis = analysis;
      }

      if (analysis.wonEight) {
        verifiedPotFound = true;
        break;
      }
      if (analysis.pottedLegalIds.length > 0 && !analysis.scratched && !analysis.lostEight && analysis.hitLegalFirst) {
        verifiedPotFound = true;
        // Early out if we already checked several high-ranked options and found a great clean pot
        if (i >= 4 && sc >= 10350 && analysis.pottedOpponentIds.length === 0) break;
      }
    }

    // 1b) If top direct pots rattled out or fell slightly short, try one firmer speed on top 3
    if (!verifiedPotFound && canSim && directCandidates.length > 0) {
      var retries = Math.min(directCandidates.length, 3);
      for (var r = 0; r < retries; r++) {
        var rc = directCandidates[r];
        var firmer = clamp(rc.speed * 1.26, 220, C.MAX_SHOT_SPEED * 0.92);
        if (Math.abs(firmer - rc.speed) < 35) continue;
        var simR = deps.physics.simulateShot(balls, rc.dirX, rc.dirY, firmer, 4.2);
        var anaR = analyzeSimResult(simR, deps.rules, deps.physics, state, balls, player, isEightBallLegal);
        var scR = scoreSimulation(rc, anaR, simR.balls, deps.rules, deps.physics, state, balls, player, isEightBallLegal, deps.difficulty);
        if (scR > bestScore) {
          bestScore = scR;
          bestCandidate = {
            dirX: rc.dirX,
            dirY: rc.dirY,
            speed: firmer,
            targetBallId: rc.targetBallId,
            pocketId: rc.pocketId,
            ghostX: rc.ghostX,
            ghostY: rc.ghostY,
            cosCut: rc.cosCut,
            distCG: rc.distCG,
            distTP: rc.distTP,
            isBankOrSafety: false
          };
          bestAnalysis = anaR;
          if (anaR.wonEight || (anaR.pottedLegalIds.length > 0 && !anaR.scratched && !anaR.lostEight && anaR.hitLegalFirst)) {
            verifiedPotFound = true;
            break;
          }
        }
      }
    }

    if (verifiedPotFound && bestCandidate) {
      var conf = bestAnalysis && bestAnalysis.wonEight
        ? 0.99
        : clamp(0.68 + bestCandidate.cosCut * 0.25 - (bestCandidate.distTP / 2400), 0.55, 0.97);
      var winningShot = makeShotResult(
        bestCandidate.dirX, bestCandidate.dirY, bestCandidate.speed,
        bestCandidate.targetBallId, bestCandidate.pocketId, false,
        bestCandidate.ghostX, bestCandidate.ghostY, conf
      );
      if (!isPro) {
        winningShot = applyClubJitter(winningShot, balls, state, deps, bestCandidate, isEightBallLegal);
      }
      return winningShot;
    }

    // 2) Fallback: Direct clean contact / safety shot hitting a legal ball first
    var safetyCandidates = buildDirectSafetyCandidates(balls, cue, legalTargets, deps);
    var safetyLimit = Math.min(safetyCandidates.length, 6);
    for (var s = 0; s < safetyLimit; s++) {
      var scand = safetyCandidates[s];
      var simS = deps.physics.simulateShot(balls, scand.dirX, scand.dirY, scand.speed, 3.6);
      var anaS = analyzeSimResult(simS, deps.rules, deps.physics, state, balls, player, isEightBallLegal);
      var scoreS = scoreSimulation(scand, anaS, simS.balls, deps.rules, deps.physics, state, balls, player, isEightBallLegal, deps.difficulty);
      if (scoreS > bestScore) {
        bestScore = scoreS;
        bestCandidate = scand;
        bestAnalysis = anaS;
      }
      if (anaS.wonEight || (anaS.pottedLegalIds.length > 0 && !anaS.scratched && !anaS.lostEight && anaS.hitLegalFirst)) {
        break;
      }
    }

    // 3) If still blocked (no legal non-foul hit found), try inelastic 1-rail kicks & 24 radial rays
    var hasCleanLegalHit = bestAnalysis && bestAnalysis.hitLegalFirst && !bestAnalysis.scratched && !bestAnalysis.lostEight;
    if (!hasCleanLegalHit || bestScore < 0) {
      var escapeCandidates = buildEscapeCandidates(balls, cue, legalTargets, deps);
      var escapeLimit = Math.min(escapeCandidates.length, 12);
      for (var e = 0; e < escapeLimit; e++) {
        var ec = escapeCandidates[e];
        var simE = deps.physics.simulateShot(balls, ec.dirX, ec.dirY, ec.speed, 3.5);
        var anaE = analyzeSimResult(simE, deps.rules, deps.physics, state, balls, player, isEightBallLegal);
        var scoreE = scoreSimulation(ec, anaE, simE.balls, deps.rules, deps.physics, state, balls, player, isEightBallLegal, deps.difficulty);
        if (scoreE > bestScore) {
          bestScore = scoreE;
          bestCandidate = ec;
          bestAnalysis = anaE;
        }
        if (anaE.wonEight || (anaE.pottedLegalIds.length > 0 && !anaE.scratched && !anaE.lostEight && anaE.hitLegalFirst)) {
          break;
        }
      }
    }

    // 4) Last resort if every candidate somehow fouled: pick first radial ray that avoids scratch & early 8
    if (!bestCandidate) {
      var fallbackTarget = legalTargets[0];
      var fdx = fallbackTarget.x - cue.x;
      var fdy = fallbackTarget.y - cue.y;
      var bestSafeAng = Math.atan2(fdy, fdx);
      if (canSim) {
        for (var a = 0; a < 16; a++) {
          var ang = (a / 16) * Math.PI * 2;
          var rx = Math.cos(ang);
          var ry = Math.sin(ang);
          var fsim = deps.physics.simulateShot(balls, rx, ry, 280, 2.5);
          var fana = analyzeSimResult(fsim, deps.rules, deps.physics, state, balls, player, isEightBallLegal);
          if (!fana.scratched && !fana.lostEight) {
            bestSafeAng = ang;
            break;
          }
        }
      }
      return makeShotResult(Math.cos(bestSafeAng), Math.sin(bestSafeAng), 280, fallbackTarget.id, null, true, null, null, 0.12);
    }

    var finalConf = 0.25;
    if (bestAnalysis) {
      if (bestAnalysis.wonEight) finalConf = 0.96;
      else if (bestAnalysis.pottedLegalIds.length > 0 && !bestAnalysis.foul) finalConf = 0.72;
      else if (bestAnalysis.hitLegalFirst && !bestAnalysis.scratched && !bestAnalysis.lostEight) finalConf = 0.38;
      else finalConf = 0.10;
    }

    return makeShotResult(
      bestCandidate.dirX, bestCandidate.dirY, bestCandidate.speed,
      bestCandidate.targetBallId, bestCandidate.pocketId, bestCandidate.isBankOrSafety,
      bestCandidate.ghostX, bestCandidate.ghostY, finalConf
    );
  }

  function chooseBallInHandPosition(balls, state, deps) {
    var resolved = resolveDeps(deps);
    var kitchenOnly = Boolean(state && state.kitchenOnly);
    var player = getCurrentPlayer(state);
    var legalTargets = getLegalTargetBalls(resolved.rules, resolved.physics, state, balls, player);

    var R = C.BALL_RADIUS;
    var minX = R + 1;
    var maxX = kitchenOnly ? C.HEAD_STRING_X - R : C.TABLE_WIDTH - R - 1;
    var minY = R + 1;
    var maxY = C.TABLE_HEIGHT - R - 1;

    var standoffs = [138, 165, 118, 188];
    var bestPos = null;
    var bestScore = -Infinity;

    // 1) Try straight-in placements cleanly aligned behind target -> pocket lines
    for (var i = 0; i < legalTargets.length; i++) {
      var target = legalTargets[i];
      for (var p = 0; p < C.POCKETS.length; p++) {
        var pocket = C.POCKETS[p];
        var pdx = pocket.x - target.x;
        var pdy = pocket.y - target.y;
        var distTP = Math.hypot(pdx, pdy);
        if (distTP < 1e-3) continue;

        var ux = pdx / distTP;
        var uy = pdy / distTP;

        var approachDot = ux * pocket.entryNx + uy * pocket.entryNy;
        var minApproach = pocket.type === 'side' ? 0.48 : 0.30;
        if (approachDot < minApproach) continue;

        var gx = target.x - ux * C.BALL_DIAMETER;
        var gy = target.y - uy * C.BALL_DIAMETER;
        if (gx < minX || gx > C.TABLE_WIDTH - R - 1 || gy < minY || gy > maxY) continue;

        // Target -> pocket path must be clear
        if (!checkLineClear(
          resolved.aiming, resolved.physics, balls,
          target.x, target.y, pocket.mouthX, pocket.mouthY,
          C.BALL_DIAMETER - 0.2, [target.id, 0]
        )) continue;
        if (!isPathClearOfJawArcs(target.x, target.y, pocket.x, pocket.y, 1.4)) continue;

        for (var d = 0; d < standoffs.length; d++) {
          var distBehind = standoffs[d];
          var px = gx - ux * distBehind;
          var py = gy - uy * distBehind;

          if (!isValidCuePlacement(resolved.physics, balls, px, py, kitchenOnly)) continue;
          if (!checkLineClear(
            resolved.aiming, resolved.physics, balls,
            px, py, gx, gy,
            C.BALL_DIAMETER - 0.2, [0, target.id]
          )) continue;

          // Score placement for easy, safe straight-in execution
          var sc = 200;
          sc += approachDot * 45;
          sc += pocket.type === 'corner' ? 18 : 6;
          sc -= distTP * 0.14;
          if (distTP < 150) sc += (150 - distTP) * 0.25;
          sc -= Math.abs(distBehind - 142) * 0.18;

          var wallDist = Math.min(px, C.TABLE_WIDTH - px, py, C.TABLE_HEIGHT - py);
          if (wallDist < 22) sc -= 18;
          else if (wallDist > 40) sc += 8;

          // Ensure no accidental pocket directly behind target on follow-through when avoidable
          var scratchRisk = estimateScratchRisk(gx, gy, ux, uy, ux, uy, 1.0);
          sc -= scratchRisk * 40;

          if (sc > bestScore) {
            bestScore = sc;
            bestPos = { x: px, y: py };
          }
        }
      }
    }

    if (bestPos) return bestPos;

    // 2) Try angled placements behind target -> pocket lines (useful when kitchenOnly or obstructed)
    var cutAngles = [0.28, -0.28, 0.52, -0.52];
    var angledDists = [135, 165];
    for (var ti = 0; ti < legalTargets.length; ti++) {
      var tg = legalTargets[ti];
      for (var pi = 0; pi < C.POCKETS.length; pi++) {
        var pk = C.POCKETS[pi];
        var adx = pk.x - tg.x;
        var ady = pk.y - tg.y;
        var aDist = Math.hypot(adx, ady);
        if (aDist < 1e-3) continue;
        var aux = adx / aDist;
        var auy = ady / aDist;
        var aDot = aux * pk.entryNx + auy * pk.entryNy;
        if (aDot < (pk.type === 'side' ? 0.48 : 0.30)) continue;

        var agx = tg.x - aux * C.BALL_DIAMETER;
        var agy = tg.y - auy * C.BALL_DIAMETER;
        if (!checkLineClear(
          resolved.aiming, resolved.physics, balls,
          tg.x, tg.y, pk.mouthX, pk.mouthY,
          C.BALL_DIAMETER - 0.2, [tg.id, 0]
        )) continue;

        for (var ai = 0; ai < cutAngles.length; ai++) {
          var ang = cutAngles[ai];
          var cs = Math.cos(ang);
          var sn = Math.sin(ang);
          var vx = aux * cs - auy * sn;
          var vy = aux * sn + auy * cs;

          for (var di = 0; di < angledDists.length; di++) {
            var qx = agx - vx * angledDists[di];
            var qy = agy - vy * angledDists[di];
            if (!isValidCuePlacement(resolved.physics, balls, qx, qy, kitchenOnly)) continue;
            if (!checkLineClear(
              resolved.aiming, resolved.physics, balls,
              qx, qy, agx, agy,
              C.BALL_DIAMETER - 0.2, [0, tg.id]
            )) continue;

            var asc = 120 + cs * 40 - aDist * 0.12 - Math.abs(ang) * 20;
            if (asc > bestScore) {
              bestScore = asc;
              bestPos = { x: qx, y: qy };
            }
          }
        }
      }
    }

    if (bestPos) return bestPos;

    // 3) Deterministic fallback grid scan (coarse then fine), preferring center-ish region
    var centerX = kitchenOnly ? (minX + maxX) * 0.55 : C.TABLE_WIDTH * 0.5;
    var centerY = C.TABLE_HEIGHT * 0.5;
    var steps = [22, 8];

    for (var si = 0; si < steps.length; si++) {
      var stepSize = steps[si];
      var bestFallback = null;
      var bestFallbackScore = -Infinity;

      for (var gx2 = minX + 1; gx2 <= maxX - 1; gx2 += stepSize) {
        for (var gy2 = minY + 1; gy2 <= maxY - 1; gy2 += stepSize) {
          if (!isValidCuePlacement(resolved.physics, balls, gx2, gy2, kitchenOnly)) continue;

          var fScore = -Math.hypot(gx2 - centerX, gy2 - centerY) * 0.15;
          // Prefer a grid spot with clear sightline to at least one legal target ball
          for (var li = 0; li < legalTargets.length; li++) {
            var lt = legalTargets[li];
            if (isSegmentClearInline(resolved.physics, balls, gx2, gy2, lt.x, lt.y, C.BALL_DIAMETER - 0.4, [0, lt.id])) {
              fScore += 60 - Math.hypot(gx2 - lt.x, gy2 - lt.y) * 0.04;
              break;
            }
          }

          if (fScore > bestFallbackScore) {
            bestFallbackScore = fScore;
            bestFallback = { x: gx2, y: gy2 };
          }
        }
      }

      if (bestFallback) return bestFallback;
    }

    // Ultimate deterministic safety spot inside bounds (only reached if table is completely jammed)
    return { x: clamp(centerX, minX, maxX), y: clamp(centerY, minY, maxY) };
  }

  global.PoolAI = {
    chooseShot: chooseShot,
    chooseBallInHandPosition: chooseBallInHandPosition
  };
})(typeof window !== 'undefined' ? window : globalThis);
