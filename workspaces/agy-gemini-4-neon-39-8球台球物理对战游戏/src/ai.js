// ============================================================================
// Pro 8-Ball Pool — Intelligent Geometric Pool AI Opponent
// Pure native JS · Pocket-seeking ghost-ball solver · Scratch avoidance
// Ball-in-Hand placement optimizer · Smart safety & 1-rail cushion-kick fallbacks
// ============================================================================

class PoolAI {
  constructor() {
    this.defaultJitterRad = 0.0055;
  }

  /**
   * Clamps value v to [min, max].
   */
  _clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  /**
   * Normalizes legalTargetIds into a Set<number>.
   * If omitted/null, falls back to all active non-cue balls.
   */
  _normalizeTargetSet(balls, legalTargetIds) {
    if (legalTargetIds instanceof Set) return legalTargetIds;
    if (Array.isArray(legalTargetIds)) return new Set(legalTargetIds);
    const fallback = new Set();
    if (balls && balls.length) {
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b && b.id !== 0 && b.state === 'active') fallback.add(b.id);
      }
    }
    return fallback;
  }

  /**
   * Locates the cue ball (id === 0) without assuming strict array ordering.
   */
  _findCueBall(balls) {
    if (!balls || !balls.length) return null;
    if (balls[0] && balls[0].id === 0) return balls[0];
    for (let i = 0; i < balls.length; i++) {
      if (balls[i] && balls[i].id === 0) return balls[i];
    }
    return null;
  }

  /**
   * Collects all active legal object balls on the table.
   */
  _getActiveLegalTargets(balls, legalSet) {
    const list = [];
    if (!balls || !balls.length) return list;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (b && b.id !== 0 && b.state === 'active' && legalSet.has(b.id)) {
        list.push(b);
      }
    }
    return list;
  }

  /**
   * Checks whether a ghost cue-ball center lies within the playable felt interior.
   */
  _isGhostInsideFelt(gx, gy, R) {
    return (
      gx >= TABLE.PLAY_LEFT + R - 2 &&
      gx <= TABLE.PLAY_RIGHT - R + 2 &&
      gy >= TABLE.PLAY_TOP + R - 2 &&
      gy <= TABLE.PLAY_BOTTOM - R + 2
    );
  }

  /**
   * Validates cue ball placement via physics.isValidCuePosition (with inline safeguard).
   */
  _isValidCuePos(balls, x, y, physics) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    if (physics && typeof physics.isValidCuePosition === 'function') {
      return physics.isValidCuePosition(balls, x, y);
    }
    const R = TABLE.BALL_RADIUS;
    if (
      x < TABLE.PLAY_LEFT + R + 1 ||
      x > TABLE.PLAY_RIGHT - R - 1 ||
      y < TABLE.PLAY_TOP + R + 1 ||
      y > TABLE.PLAY_BOTTOM - R - 1
    ) {
      return false;
    }
    const minDist = R * 2 + 1.2;
    const minDistSq = minDist * minDist;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b || b.id === 0 || b.state !== 'active') continue;
      const dx = b.x - x;
      const dy = b.y - y;
      if (dx * dx + dy * dy < minDistSq) return false;
    }
    return true;
  }

  /**
   * Resolves a clean target -> pocket aim direction.
   * 1) First tests direct aim at pocket center (accepting clean pocket hit or jaw funnel <= 28px).
   * 2) If clipped by a cushion knuckle on an off-axis angle, tests the pocket mouth-entry
   *    midpoint (compensating for recessed pocket centers) requiring a strict direct pocket hit.
   *
   * Returns { toPkX, toPkY, distToPk, isDirectPocket } or null if obstructed.
   */
  _resolvePocketAim(target, pocket, balls, R) {
    const pkDx = pocket.x - target.x;
    const pkDy = pocket.y - target.y;
    const distToPk = Math.hypot(pkDx, pkDy);
    if (distToPk < 1e-4) return null;

    const ignore = new Set([0, target.id]);

    // Attempt 1: direct aim at pocket center
    const cX = pkDx / distToPk;
    const cY = pkDy / distToPk;
    const cHit = raycastCircleSweep(target.x, target.y, cX, cY, balls, ignore, R);
    if (cHit.hitType === 'pocket' && cHit.pocket && cHit.pocket.id === pocket.id) {
      return { toPkX: cX, toPkY: cY, distToPk, isDirectPocket: true };
    }
    if (cHit.hitType === 'cushion' && Math.hypot(cHit.x - pocket.x, cHit.y - pocket.y) <= 28) {
      return { toPkX: cX, toPkY: cY, distToPk, isDirectPocket: false };
    }

    // Attempt 2: pocket mouth-entry compensation for angled shots into recessed pockets
    let mouthX = pocket.x;
    let mouthY = pocket.y;
    if (pocket.kind === 'corner') {
      mouthX += pocket.x < TABLE.MID_X ? 13 : -13;
      mouthY += pocket.y < TABLE.MID_Y ? 13 : -13;
    } else {
      mouthY += pocket.y < TABLE.MID_Y ? 9 : -9;
    }

    const mDx = mouthX - target.x;
    const mDy = mouthY - target.y;
    const mDist = Math.hypot(mDx, mDy);
    if (mDist < 1e-4) return null;

    const mX = mDx / mDist;
    const mY = mDy / mDist;
    const mHit = raycastCircleSweep(target.x, target.y, mX, mY, balls, ignore, R);
    if (mHit.hitType === 'pocket' && mHit.pocket && mHit.pocket.id === pocket.id) {
      return { toPkX: mX, toPkY: mY, distToPk, isDirectPocket: true };
    }

    return null;
  }

  /**
   * Checks whether a post-collision cue-ball tangent trajectory runs into a pocket within 320px.
   * Returns penalty (0, 85, or 160 for fatal 8-ball scratch).
   */
  _evaluateTangentScratchPenalty(ghostX, ghostY, inDirX, inDirY, target, balls, R) {
    const toTgtX = target.x - ghostX;
    const toTgtY = target.y - ghostY;
    const toTgtLen = Math.hypot(toTgtX, toTgtY);
    if (toTgtLen <= 1e-6) return 0;

    const targetDirX = toTgtX / toTgtLen;
    const targetDirY = toTgtY / toTgtLen;
    const cutFactor = this._clamp(inDirX * targetDirX + inDirY * targetDirY, 0, 1);

    const tx = inDirX - cutFactor * targetDirX;
    const ty = inDirY - cutFactor * targetDirY;
    const tangentFactor = Math.hypot(tx, ty);
    if (tangentFactor < 0.04) return 0;

    const cueTangentX = tx / tangentFactor;
    const cueTangentY = ty / tangentFactor;

    const tanHit = raycastCircleSweep(
      ghostX,
      ghostY,
      cueTangentX,
      cueTangentY,
      balls,
      new Set([0, target.id]),
      R
    );
    if (tanHit.hitType === 'pocket' && tanHit.t <= 320) {
      return target.id === 8 ? 160 : 85;
    }
    return 0;
  }

  /**
   * Scans the felt grid as an absolute last-resort guarantee to find a valid Ball-in-Hand spot.
   */
  _scanTableForValidCuePos(balls, physics) {
    const R = TABLE.BALL_RADIUS;
    const minX = TABLE.PLAY_LEFT + R + 4;
    const maxX = TABLE.PLAY_RIGHT - R - 4;
    const minY = TABLE.PLAY_TOP + R + 4;
    const maxY = TABLE.PLAY_BOTTOM - R - 4;
    const step = 18;

    for (let x = minX; x <= maxX; x += step) {
      for (let y = minY; y <= maxY; y += step) {
        if (this._isValidCuePos(balls, x, y, physics)) {
          return { x, y };
        }
      }
    }
    return { x: TABLE.HEAD_SPOT.x, y: TABLE.HEAD_SPOT.y };
  }

  /**
   * Finds the optimal valid, non-overlapping cue-ball placement on Ball-in-Hand.
   * Aligns behind the cleanest unobstructed (target -> pocket) line with no scratch risk.
   *
   * @param {Array} balls
   * @param {Set<number>|Array<number>} legalTargetIds
   * @param {PoolPhysics} physics
   * @returns {{ x: number, y: number }}
   */
  chooseBallInHandPosition(balls, legalTargetIds, physics) {
    const R = TABLE.BALL_RADIUS;
    const legalSet = this._normalizeTargetSet(balls, legalTargetIds);
    const legalTargets = this._getActiveLegalTargets(balls, legalSet);
    const cueIgnore = new Set([0]);
    const deg10 = (10 * Math.PI) / 180;

    const evaluatePlacementPass = (distances, extraOffsets) => {
      let best = null;

      for (let i = 0; i < legalTargets.length; i++) {
        const target = legalTargets[i];
        const contactDist = R + (Number.isFinite(target.r) ? target.r : R);

        for (let p = 0; p < TABLE.POCKETS.length; p++) {
          const pocket = TABLE.POCKETS[p];
          const pkAim = this._resolvePocketAim(target, pocket, balls, R);
          if (!pkAim) continue;

          const { toPkX, toPkY, distToPk, isDirectPocket } = pkAim;
          const gx = target.x - toPkX * contactDist;
          const gy = target.y - toPkY * contactDist;
          if (!this._isGhostInsideFelt(gx, gy, R)) continue;

          const backAngle = Math.atan2(-toPkY, -toPkX);

          for (let dIdx = 0; dIdx < distances.length; dIdx++) {
            const dist = distances[dIdx];
            let straightSucceeded = false;

            const tryOffset = (angleOffset) => {
              const placeAngle = backAngle + angleOffset;
              const cx = gx + Math.cos(placeAngle) * dist;
              const cy = gy + Math.sin(placeAngle) * dist;

              if (!this._isValidCuePos(balls, cx, cy, physics)) return false;

              const toGx = gx - cx;
              const toGy = gy - cy;
              const distToGhost = Math.hypot(toGx, toGy);
              if (distToGhost < 1e-4) return false;

              const toGhostX = toGx / distToGhost;
              const toGhostY = toGy / distToGhost;
              const cosCut = toGhostX * toPkX + toGhostY * toPkY;
              if (cosCut < 0.25) return false;

              const cueHit = raycastCircleSweep(cx, cy, toGhostX, toGhostY, balls, cueIgnore, R);
              if (
                cueHit.hitType !== 'ball' ||
                !cueHit.ball ||
                cueHit.ball.id !== target.id ||
                Math.hypot(cueHit.x - gx, cueHit.y - gy) > 5
              ) {
                return false;
              }

              const scratchPenalty = this._evaluateTangentScratchPenalty(
                cueHit.x,
                cueHit.y,
                toGhostX,
                toGhostY,
                target,
                balls,
                R
              );

              // Score favors straight, clean, short-to-pocket, scratch-free setups
              const straightBonus = angleOffset === 0 ? 14 : 0;
              const cleanEntryBonus = isDirectPocket ? 10 : 0;
              const cornerBonus = pocket.kind === 'corner' ? 6 : 0;
              const score =
                cosCut * 140 +
                straightBonus +
                cleanEntryBonus +
                cornerBonus -
                distToPk * 0.068 -
                distToGhost * 0.045 -
                Math.abs(dist - 120) * 0.03 -
                scratchPenalty;

              if (!best || score > best.score) {
                best = { x: cx, y: cy, score };
              }
              return true;
            };

            // Try straight behind ghost point first; if blocked, try slight ±10° angles
            straightSucceeded = tryOffset(0);
            if (!straightSucceeded) {
              for (let aIdx = 0; aIdx < extraOffsets.length; aIdx++) {
                tryOffset(extraOffsets[aIdx]);
              }
            }
          }
        }
      }

      return best;
    };

    // Primary strategy: distances [95, 145, 200] straight behind G, plus ±10° if blocked
    let bestCandidate = evaluatePlacementPass([95, 145, 200], [deg10, -deg10]);

    // Secondary cramped-table pass if every primary spot was blocked by rails/clusters
    if (!bestCandidate && legalTargets.length > 0) {
      const deg22 = (22 * Math.PI) / 180;
      const deg35 = (35 * Math.PI) / 180;
      bestCandidate = evaluatePlacementPass([65, 245], [deg10, -deg10, deg22, -deg22, deg35, -deg35]);
    }

    if (bestCandidate && this._isValidCuePos(balls, bestCandidate.x, bestCandidate.y, physics)) {
      return { x: bestCandidate.x, y: bestCandidate.y };
    }

    // Graceful fallback via physics.findNearestValidCuePosition at HEAD_SPOT
    if (physics && typeof physics.findNearestValidCuePosition === 'function') {
      const nearest = physics.findNearestValidCuePosition(balls, TABLE.HEAD_SPOT.x, TABLE.HEAD_SPOT.y);
      if (nearest && this._isValidCuePos(balls, nearest.x, nearest.y, physics)) {
        return { x: nearest.x, y: nearest.y };
      }
    }

    return this._scanTableForValidCuePos(balls, physics);
  }

  /**
   * Computes a smart fallback legal-contact / safety shot when no clean pocket shot exists.
   * Tries center, +0.45R, and -0.45R aim offsets on every active legal target ball.
   */
  _findDirectContactFallback(balls, cue, legalTargets, legalSet, R) {
    const cueIgnore = new Set([0]);
    const offsets = [0, 0.45, -0.45];
    let best = null;

    for (let i = 0; i < legalTargets.length; i++) {
      const target = legalTargets[i];
      const dx = target.x - cue.x;
      const dy = target.y - cue.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1e-4) continue;

      const ux = dx / dist;
      const uy = dy / dist;
      const perpX = -uy;
      const perpY = ux;

      for (let k = 0; k < offsets.length; k++) {
        const off = offsets[k];
        const aimX = target.x + perpX * (off * R);
        const aimY = target.y + perpY * (off * R);
        const aimAngle = Math.atan2(aimY - cue.y, aimX - cue.x);
        const adx = Math.cos(aimAngle);
        const ady = Math.sin(aimAngle);

        const hit = raycastCircleSweep(cue.x, cue.y, adx, ady, balls, cueIgnore, R);
        if (hit.hitType !== 'ball' || !hit.ball || !legalSet.has(hit.ball.id)) {
          continue;
        }

        const struck = hit.ball;
        const pred = computeShotPrediction(balls, aimAngle, legalSet);
        let scratchPenalty = 0;
        let cutFactor = 0.7;

        if (pred && pred.hitType === 'ball') {
          cutFactor = pred.cutFactor;
          if (pred.tangentFactor >= 0.04) {
            const tanHit = raycastCircleSweep(
              pred.ghostX,
              pred.ghostY,
              pred.cueTangentX,
              pred.cueTangentY,
              balls,
              new Set([0, struck.id]),
              R
            );
            if (tanHit.hitType === 'pocket' && tanHit.t <= 320) {
              scratchPenalty = struck.id === 8 ? 160 : 85;
            }
          }
        } else {
          scratchPenalty = this._evaluateTangentScratchPenalty(
            hit.x,
            hit.y,
            adx,
            ady,
            struck,
            balls,
            R
          );
        }

        // Bonus if target ball happens to head cleanly toward any pocket
        let pocketProgressBonus = 0;
        if (pred && pred.hitType === 'ball') {
          const tgtRay = raycastCircleSweep(
            struck.x,
            struck.y,
            pred.targetDirX,
            pred.targetDirY,
            balls,
            new Set([0, struck.id]),
            R
          );
          if (tgtRay.hitType === 'pocket' && tgtRay.t <= 420) {
            pocketProgressBonus = 24;
          }
        }

        const centerBonus = off === 0 ? 10 : 0;
        const score =
          cutFactor * 36 +
          centerBonus +
          pocketProgressBonus -
          hit.t * 0.045 -
          scratchPenalty;

        if (!best || score > best.score) {
          best = {
            angle: aimAngle,
            power: 0.52,
            targetBallId: struck.id,
            pocketId: null,
            score,
            scratchPenalty,
          };
        }
      }
    }

    return best;
  }

  /**
   * Ultimate snookered fallback: searches 36 uniform cushion-kick angles (0..2π)
   * plus analytical rail-mirror kicks via computeShotPrediction reflection rays
   * to locate a legal 1-rail kick contact.
   */
  _findCushionKickFallback(balls, cue, legalTargets, legalSet, R) {
    const cueIgnore = new Set([0]);
    const candidateAngles = [];

    // 36 uniform cushion-kick angles covering 0..2π
    for (let i = 0; i < 36; i++) {
      candidateAngles.push((i / 36) * Math.PI * 2);
    }

    // Supplement with analytical single-rail mirror angles toward each legal target
    const topMirrorY = 2 * (TABLE.PLAY_TOP + R);
    const botMirrorY = 2 * (TABLE.PLAY_BOTTOM - R);
    const leftMirrorX = 2 * (TABLE.PLAY_LEFT + R);
    const rightMirrorX = 2 * (TABLE.PLAY_RIGHT - R);

    for (let i = 0; i < legalTargets.length; i++) {
      const t = legalTargets[i];
      candidateAngles.push(Math.atan2(topMirrorY - t.y - cue.y, t.x - cue.x));
      candidateAngles.push(Math.atan2(botMirrorY - t.y - cue.y, t.x - cue.x));
      candidateAngles.push(Math.atan2(t.y - cue.y, leftMirrorX - t.x - cue.x));
      candidateAngles.push(Math.atan2(t.y - cue.y, rightMirrorX - t.x - cue.x));
    }

    let bestKick = null;

    for (let i = 0; i < candidateAngles.length; i++) {
      const ang = candidateAngles[i];
      if (!Number.isFinite(ang)) continue;

      const pred = computeShotPrediction(balls, ang, legalSet);
      if (!pred || pred.hitType !== 'cushion') continue;

      // Avoid kicking directly off a pocket jaw corner that risks scratching
      let nearPocketJaw = false;
      for (let p = 0; p < TABLE.POCKETS.length; p++) {
        const pk = TABLE.POCKETS[p];
        if (Math.hypot(pred.ghostX - pk.x, pred.ghostY - pk.y) <= 32) {
          nearPocketJaw = true;
          break;
        }
      }
      if (nearPocketJaw) continue;

      const kickHit = raycastCircleSweep(
        pred.ghostX,
        pred.ghostY,
        pred.reflectDirX,
        pred.reflectDirY,
        balls,
        cueIgnore,
        R
      );

      if (kickHit.hitType !== 'ball' || !kickHit.ball || !legalSet.has(kickHit.ball.id)) {
        continue;
      }

      const struck = kickHit.ball;
      const toTgtX = struck.x - kickHit.x;
      const toTgtY = struck.y - kickHit.y;
      const toTgtLen = Math.hypot(toTgtX, toTgtY) || 1;
      const kickCut = this._clamp(
        (pred.reflectDirX * toTgtX + pred.reflectDirY * toTgtY) / toTgtLen,
        0,
        1
      );

      const cosIncidence = Math.abs(
        Math.cos(ang) * pred.normalX + Math.sin(ang) * pred.normalY
      );
      const totalDist = pred.dist + kickHit.t;
      const scratchPenalty = this._evaluateTangentScratchPenalty(
        kickHit.x,
        kickHit.y,
        pred.reflectDirX,
        pred.reflectDirY,
        struck,
        balls,
        R
      );

      const score =
        kickCut * 40 +
        cosIncidence * 22 -
        totalDist * 0.045 -
        scratchPenalty;

      if (!bestKick || score > bestKick.score) {
        bestKick = {
          angle: ang,
          power: this._clamp(0.46 + totalDist * 0.00035, 0.48, 0.78),
          targetBallId: struck.id,
          pocketId: null,
          score,
        };
      }
    }

    return bestKick;
  }

  /**
   * Computes the optimal shot for the AI opponent.
   *
   * @param {Array} balls - All pool balls (balls[0] is cue ball)
   * @param {Set<number>|Array<number>} legalTargetIds - Legal target ball IDs for this turn
   * @param {boolean} isBreakShot - True when breaking a fresh rack
   * @param {{ deterministic?: boolean }} [options] - Optional execution settings
   * @returns {{ angle: number, power: number, targetBallId: number|null, pocketId: number|null, score: number, isBreak: boolean, isFallback: boolean }}
   */
  computeShot(balls, legalTargetIds, isBreakShot, options) {
    const deterministic = !!(options && options.deterministic);
    const cue = this._findCueBall(balls);

    if (!cue || cue.state !== 'active') {
      return {
        angle: 0,
        power: 0.5,
        targetBallId: null,
        pocketId: null,
        score: 0,
        isBreak: false,
        isFallback: true,
      };
    }

    const R = TABLE.BALL_RADIUS;
    const cueIgnore = new Set([0]);
    const legalSet = this._normalizeTargetSet(balls, legalTargetIds);

    // ------------------------------------------------------------------------
    // 1. Break Shot: high-power strike into the foot-spot rack apex
    // ------------------------------------------------------------------------
    if (isBreakShot) {
      const yOffset = deterministic ? 0 : (Math.random() * 2 - 1) * 4;
      const aimX = TABLE.FOOT_SPOT.x;
      const aimY = TABLE.FOOT_SPOT.y + yOffset;
      const breakAngle = Math.atan2(aimY - cue.y, aimX - cue.x);

      const breakHit = raycastCircleSweep(
        cue.x,
        cue.y,
        Math.cos(breakAngle),
        Math.sin(breakAngle),
        balls,
        cueIgnore,
        R
      );
      const hitTargetId = breakHit.hitType === 'ball' && breakHit.ball ? breakHit.ball.id : null;

      return {
        angle: breakAngle,
        power: 0.94,
        targetBallId: hitTargetId,
        pocketId: null,
        score: 100,
        isBreak: true,
        isFallback: false,
      };
    }

    const legalTargets = this._getActiveLegalTargets(balls, legalSet);

    // ------------------------------------------------------------------------
    // 2. Pocket-Seeking Geometric Ghost-Ball Solver
    // ------------------------------------------------------------------------
    let bestPocketShot = null;

    for (let i = 0; i < legalTargets.length; i++) {
      const target = legalTargets[i];
      const contactDist = R + (Number.isFinite(target.r) ? target.r : R);

      for (let p = 0; p < TABLE.POCKETS.length; p++) {
        const pocket = TABLE.POCKETS[p];
        const pkAim = this._resolvePocketAim(target, pocket, balls, R);
        if (!pkAim) continue;

        const { toPkX, toPkY, distToPk } = pkAim;

        // Ghost cue-ball center at contact
        const gx = target.x - toPkX * contactDist;
        const gy = target.y - toPkY * contactDist;

        // Reject if ghost center lies outside the playable felt interior
        if (!this._isGhostInsideFelt(gx, gy, R)) continue;

        const toGx = gx - cue.x;
        const toGy = gy - cue.y;
        const distToGhost = Math.hypot(toGx, toGy);
        const toGhostX = distToGhost > 1e-4 ? toGx / distToGhost : toPkX;
        const toGhostY = distToGhost > 1e-4 ? toGy / distToGhost : toPkY;

        // Cut angle cosine: reject impossible / overly thin cuts
        const cosCut = toGhostX * toPkX + toGhostY * toPkY;
        if (cosCut < 0.25) continue;

        // Cue -> Ghost clearance: must strike target ball cleanly within 5px of ghost center
        const cueHit = raycastCircleSweep(cue.x, cue.y, toGhostX, toGhostY, balls, cueIgnore, R);
        if (
          cueHit.hitType !== 'ball' ||
          !cueHit.ball ||
          cueHit.ball.id !== target.id ||
          Math.hypot(cueHit.x - gx, cueHit.y - gy) > 5
        ) {
          continue;
        }

        const aimAngle = Math.atan2(toGhostY, toGhostX);

        // Scratch-risk check via computeShotPrediction & secondary cue-tangent raycast
        const pred = computeShotPrediction(balls, aimAngle, legalSet);
        let scratchPenalty = 0;
        if (pred && pred.hitType === 'ball' && pred.tangentFactor >= 0.04) {
          const tanHit = raycastCircleSweep(
            pred.ghostX,
            pred.ghostY,
            pred.cueTangentX,
            pred.cueTangentY,
            balls,
            new Set([0, target.id]),
            R
          );
          if (tanHit.hitType === 'pocket' && tanHit.t <= 320) {
            scratchPenalty = target.id === 8 ? 160 : 85;
          }
        } else if (pred && pred.hitType === 'pocket') {
          scratchPenalty = target.id === 8 ? 160 : 85;
        }

        const score =
          cosCut * 135 -
          distToPk * 0.065 -
          distToGhost * 0.055 +
          (pocket.kind === 'corner' ? 6 : 0) -
          scratchPenalty;

        const power = this._clamp(
          0.30 + (distToGhost * 0.00038 + distToPk * 0.00048) / Math.max(0.42, cosCut),
          0.30,
          0.86
        );

        if (!bestPocketShot || score > bestPocketShot.score) {
          bestPocketShot = {
            angle: aimAngle,
            power,
            targetBallId: target.id,
            pocketId: pocket.id,
            score,
            scratchPenalty,
          };
        }
      }
    }

    const jitter = deterministic ? 0 : (Math.random() * 2 - 1) * this.defaultJitterRad;

    // If a direct pocket shot exists — avoid fatal 8-ball scratch suicide if a safe contact exists
    if (bestPocketShot) {
      if (bestPocketShot.targetBallId === 8 && bestPocketShot.scratchPenalty > 0) {
        const safeFallback = this._findDirectContactFallback(balls, cue, legalTargets, legalSet, R);
        if (safeFallback && safeFallback.scratchPenalty === 0) {
          return {
            angle: safeFallback.angle + jitter,
            power: safeFallback.power,
            targetBallId: safeFallback.targetBallId,
            pocketId: null,
            score: safeFallback.score,
            isBreak: false,
            isFallback: true,
          };
        }
      }

      return {
        angle: bestPocketShot.angle + jitter,
        power: bestPocketShot.power,
        targetBallId: bestPocketShot.targetBallId,
        pocketId: bestPocketShot.pocketId,
        score: bestPocketShot.score,
        isBreak: false,
        isFallback: false,
      };
    }

    // ------------------------------------------------------------------------
    // 3. Smart Fallback Contact / Safety Shot
    // ------------------------------------------------------------------------
    const contactFallback = this._findDirectContactFallback(balls, cue, legalTargets, legalSet, R);
    if (contactFallback) {
      return {
        angle: contactFallback.angle + jitter,
        power: contactFallback.power,
        targetBallId: contactFallback.targetBallId,
        pocketId: null,
        score: contactFallback.score,
        isBreak: false,
        isFallback: true,
      };
    }

    // ------------------------------------------------------------------------
    // 4. Ultimate Snookered Fallback: 1-Rail Cushion Kick
    // ------------------------------------------------------------------------
    const kickFallback = this._findCushionKickFallback(balls, cue, legalTargets, legalSet, R);
    if (kickFallback) {
      return {
        angle: kickFallback.angle + jitter,
        power: kickFallback.power,
        targetBallId: kickFallback.targetBallId,
        pocketId: null,
        score: kickFallback.score,
        isBreak: false,
        isFallback: true,
      };
    }

    // Final last-resort fallback: gentle shot toward nearest legal target ball
    let nearest = null;
    let nearestDist = Infinity;
    for (let i = 0; i < legalTargets.length; i++) {
      const t = legalTargets[i];
      const d = Math.hypot(t.x - cue.x, t.y - cue.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = t;
      }
    }

    if (nearest) {
      return {
        angle: Math.atan2(nearest.y - cue.y, nearest.x - cue.x) + jitter,
        power: 0.38,
        targetBallId: nearest.id,
        pocketId: null,
        score: -100,
        isBreak: false,
        isFallback: true,
      };
    }

    return {
      angle: 0,
      power: 0.35,
      targetBallId: null,
      pocketId: null,
      score: -200,
      isBreak: false,
      isFallback: true,
    };
  }
}
