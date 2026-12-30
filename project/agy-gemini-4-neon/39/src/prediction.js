// ============================================================================
// Pro 8-Ball Pool — Analytical Circle-Sweep Aiming & Trajectory Prediction
// Pure native JS · Exact ball, pocket & cushion-capsule raycasts · Zero NaNs
// ============================================================================

/**
 * Analytical ray vs. circle intersection for a unit ray (ox, oy) + t * (dx, dy).
 * Only registers approaching contacts (moving toward center) so rays leaving a
 * surface or touching ball never self-collide at t = 0.
 *
 * Returns { t, x, y, nx, ny } or null if no valid forward intersection exists.
 */
function _predIntersectRayCircle(ox, oy, dx, dy, cx, cy, radius) {
  if (!(radius > 0)) return null;
  const mx = ox - cx;
  const my = oy - cy;
  const b = mx * dx + my * dy;

  // Moving away from or strictly tangent to circle center: no approaching hit
  if (b >= -1e-9) return null;

  const c = mx * mx + my * my - radius * radius;
  let t;
  if (c <= 0) {
    // Already touching or micro-overlapping while moving inward -> immediate hit
    t = 0;
  } else {
    const disc = b * b - c;
    if (disc < 0) return null;
    t = -b - Math.sqrt(disc);
    if (t < 0) t = 0;
  }

  const hx = ox + dx * t;
  const hy = oy + dy * t;
  const nxRaw = hx - cx;
  const nyRaw = hy - cy;
  const nLen = Math.hypot(nxRaw, nyRaw);
  const nx = nLen > 1e-7 ? nxRaw / nLen : -dx;
  const ny = nLen > 1e-7 ? nyRaw / nLen : -dy;

  return { t, x: hx, y: hy, nx, ny };
}

/**
 * Analytical swept-circle raycast against:
 *   1) Active balls (radius = sweepRadius + ball.r)
 *   2) Pocket capture circles (TABLE.POCKETS, radius = pocket.captureR)
 *   3) Cushion segments (TABLE.CUSHION_SEGMENTS, exact capsule = 2 offset lines + 2 endpoint circles)
 *
 * @param {number} originX
 * @param {number} originY
 * @param {number} dx - Ray direction X (normalized defensively)
 * @param {number} dy - Ray direction Y (normalized defensively)
 * @param {Array} balls - Array of pool ball objects
 * @param {Set<number>|null} ignoreIdsSet - Optional set of ball IDs to ignore
 * @param {number} sweepRadius - Radius of swept circle (defaults to TABLE.BALL_RADIUS)
 * @returns {{ hitType: 'ball'|'cushion'|'pocket'|'none', t: number, x: number, y: number, ball: object|null, pocket: object|null, nx: number, ny: number }}
 */
function raycastCircleSweep(originX, originY, dx, dy, balls, ignoreIdsSet, sweepRadius) {
  const noneResult = {
    hitType: 'none',
    t: Infinity,
    x: originX,
    y: originY,
    ball: null,
    pocket: null,
    nx: 0,
    ny: 0,
  };

  if (
    !Number.isFinite(originX) ||
    !Number.isFinite(originY) ||
    !Number.isFinite(dx) ||
    !Number.isFinite(dy)
  ) {
    return noneResult;
  }

  const dirLen = Math.hypot(dx, dy);
  if (dirLen <= 1e-9) return noneResult;
  const rdx = dx / dirLen;
  const rdy = dy / dirLen;

  const R = Number.isFinite(sweepRadius) && sweepRadius >= 0 ? sweepRadius : TABLE.BALL_RADIUS;
  const hasIgnore = !!(ignoreIdsSet && typeof ignoreIdsSet.has === 'function');

  let bestType = 'none';
  let bestT = Infinity;
  let bestX = originX;
  let bestY = originY;
  let bestBall = null;
  let bestPocket = null;
  let bestNx = 0;
  let bestNy = 0;

  // --------------------------------------------------------------------------
  // 1. Active object balls: swept circle vs. ball circle = ray vs. (R + b.r)
  // --------------------------------------------------------------------------
  if (balls && balls.length) {
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b || b.state !== 'active') continue;
      if (hasIgnore && ignoreIdsSet.has(b.id)) continue;

      const br = Number.isFinite(b.r) ? b.r : TABLE.BALL_RADIUS;
      const hit = _predIntersectRayCircle(originX, originY, rdx, rdy, b.x, b.y, R + br);
      if (hit && hit.t < bestT) {
        bestType = 'ball';
        bestT = hit.t;
        bestX = hit.x;
        bestY = hit.y;
        bestBall = b;
        bestPocket = null;
        bestNx = hit.nx;
        bestNy = hit.ny;
      }
    }
  }

  // --------------------------------------------------------------------------
  // 2. Pocket capture circles: ball center crossing captureR enters the pocket
  // --------------------------------------------------------------------------
  const pockets = TABLE.POCKETS;
  for (let p = 0; p < pockets.length; p++) {
    const pk = pockets[p];
    const hit = _predIntersectRayCircle(originX, originY, rdx, rdy, pk.x, pk.y, pk.captureR);
    if (hit && hit.t < bestT) {
      bestType = 'pocket';
      bestT = hit.t;
      bestX = hit.x;
      bestY = hit.y;
      bestBall = null;
      bestPocket = pk;
      bestNx = hit.nx;
      bestNy = hit.ny;
    }
  }

  // --------------------------------------------------------------------------
  // 3. Cushion & pocket jaw segments: exact capsule intersection
  //    (2 parallel offset faces + 2 rounded endpoint knuckle circles)
  // --------------------------------------------------------------------------
  const segs = TABLE.CUSHION_SEGMENTS;
  for (let s = 0; s < segs.length; s++) {
    const seg = segs[s];
    if (!seg || seg.len <= 1e-8) continue;

    const ux = seg.dx / seg.len;
    const uy = seg.dy / seg.len;
    const ox = originX - seg.x1;
    const oy = originY - seg.y1;

    // Test both offset segment faces: n = (-uy, ux) and n = (uy, -ux)
    for (let side = 0; side < 2; side++) {
      const nx = (side === 0 ? -uy : uy) || 0;
      const ny = (side === 0 ? ux : -ux) || 0;

      // Require ray to approach this face from its +normal exterior side
      const vn = rdx * nx + rdy * ny;
      if (vn >= -1e-9) continue;

      const s0 = ox * nx + oy * ny;
      if (s0 < 0) continue;

      const t = s0 >= R ? (R - s0) / vn : 0;
      if (t < 0 || t >= bestT) continue;

      const hx = originX + rdx * t;
      const hy = originY + rdy * t;
      const q = (hx - seg.x1) * ux + (hy - seg.y1) * uy;

      if (q >= 0 && q <= seg.len) {
        bestType = 'cushion';
        bestT = t;
        bestX = hx;
        bestY = hy;
        bestBall = null;
        bestPocket = null;
        bestNx = nx;
        bestNy = ny;
      }
    }

    // Test both rounded capsule endpoint circles (radius = R)
    const end1 = _predIntersectRayCircle(originX, originY, rdx, rdy, seg.x1, seg.y1, R);
    if (end1 && end1.t < bestT) {
      bestType = 'cushion';
      bestT = end1.t;
      bestX = end1.x;
      bestY = end1.y;
      bestBall = null;
      bestPocket = null;
      bestNx = end1.nx;
      bestNy = end1.ny;
    }

    const end2 = _predIntersectRayCircle(originX, originY, rdx, rdy, seg.x2, seg.y2, R);
    if (end2 && end2.t < bestT) {
      bestType = 'cushion';
      bestT = end2.t;
      bestX = end2.x;
      bestY = end2.y;
      bestBall = null;
      bestPocket = null;
      bestNx = end2.nx;
      bestNy = end2.ny;
    }
  }

  return {
    hitType: bestType,
    t: bestT,
    x: bestX,
    y: bestY,
    ball: bestBall,
    pocket: bestPocket,
    nx: bestNx,
    ny: bestNy,
  };
}

/**
 * Computes full aiming trajectory prediction for the cue ball at `angle`:
 *   - Ghost cue ball contact position
 *   - Target ball forced travel vector (with pocket-entry extension up to 420px)
 *   - Cue ball post-collision 90° tangent separation vector
 *   - Cushion rebound reflection vector
 *
 * Matches the exact contract expected by PoolRenderer.drawAimPrediction.
 *
 * @param {Array} balls - Array of pool balls (balls[0] is cue ball)
 * @param {number} angle - Aim angle in radians
 * @param {Set<number>|null|undefined} legalTargetIds - Set of legal object ball IDs
 * @returns {object|null}
 */
function computeShotPrediction(balls, angle, legalTargetIds) {
  if (!balls || !balls[0] || !Number.isFinite(angle)) return null;
  const cue = balls[0];
  if (cue.state !== 'active') return null;

  const R = TABLE.BALL_RADIUS;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const cueIgnore = new Set([0]);

  const hit = raycastCircleSweep(cue.x, cue.y, dx, dy, balls, cueIgnore, R);
  if (!hit || hit.hitType === 'none' || !Number.isFinite(hit.t)) {
    return null;
  }

  const ghostX = hit.x;
  const ghostY = hit.y;
  const dist = hit.t;

  // --------------------------------------------------------------------------
  // Case 1: Primary contact with an object ball
  // --------------------------------------------------------------------------
  if (hit.hitType === 'ball' && hit.ball) {
    const target = hit.ball;
    const toTargetX = target.x - ghostX;
    const toTargetY = target.y - ghostY;
    const toTargetLen = Math.hypot(toTargetX, toTargetY);

    const targetDirX = toTargetLen > 1e-6 ? toTargetX / toTargetLen : dx;
    const targetDirY = toTargetLen > 1e-6 ? toTargetY / toTargetLen : dy;

    const rawDot = dx * targetDirX + dy * targetDirY;
    const cutFactor = Math.max(0, Math.min(1, rawDot));

    const secondaryIgnore = new Set([0, target.id]);
    const targetRadius = Number.isFinite(target.r) ? target.r : R;

    // Secondary raycast along target ball travel direction
    const secondaryHit = raycastCircleSweep(
      target.x,
      target.y,
      targetDirX,
      targetDirY,
      balls,
      secondaryIgnore,
      targetRadius
    );

    const maxTargetLen = 150 + 210 * cutFactor;
    let targetLen;
    if (secondaryHit.hitType === 'pocket' && secondaryHit.t <= 420) {
      targetLen = secondaryHit.t;
    } else {
      targetLen = Math.min(Number.isFinite(secondaryHit.t) ? secondaryHit.t : maxTargetLen, maxTargetLen);
    }
    if (!Number.isFinite(targetLen) || targetLen < 0) targetLen = 0;

    const targetEndX = target.x + targetDirX * targetLen;
    const targetEndY = target.y + targetDirY * targetLen;

    // Cue ball tangent separation vector perpendicular to targetDir in incoming hemisphere
    const tx = dx - cutFactor * targetDirX;
    const ty = dy - cutFactor * targetDirY;
    const tangentFactor = Math.hypot(tx, ty);

    let cueTangentX;
    let cueTangentY;
    let tangentLength = 0;

    if (tangentFactor < 0.04) {
      // Nearly dead-straight hit: cue stops cleanly with no significant tangent deflection
      if (tangentFactor > 1e-6) {
        cueTangentX = tx / tangentFactor;
        cueTangentY = ty / tangentFactor;
      } else {
        cueTangentX = -targetDirY;
        cueTangentY = targetDirX;
      }
      tangentLength = 0;
    } else {
      cueTangentX = tx / tangentFactor;
      cueTangentY = ty / tangentFactor;

      const tanHit = raycastCircleSweep(
        ghostX,
        ghostY,
        cueTangentX,
        cueTangentY,
        balls,
        secondaryIgnore,
        R
      );
      const maxTanLen = 40 + 140 * tangentFactor;
      tangentLength = Math.min(Number.isFinite(tanHit.t) ? tanHit.t : maxTanLen, maxTanLen);
      if (!Number.isFinite(tangentLength) || tangentLength < 0) tangentLength = 0;
    }

    const isLegalTarget = legalTargetIds && typeof legalTargetIds.has === 'function'
      ? legalTargetIds.has(target.id)
      : true;

    return {
      hitType: 'ball',
      ghostX,
      ghostY,
      dist,
      targetBallId: target.id,
      targetX: target.x,
      targetY: target.y,
      targetDirX,
      targetDirY,
      cutFactor,
      targetEndX,
      targetEndY,
      cueTangentX,
      cueTangentY,
      tangentFactor,
      tangentLength,
      isLegalTarget,
    };
  }

  // --------------------------------------------------------------------------
  // Case 2: Primary contact with a cushion rail or pocket jaw knuckle
  // --------------------------------------------------------------------------
  if (hit.hitType === 'cushion') {
    const normalX = hit.nx;
    const normalY = hit.ny;
    const vn = dx * normalX + dy * normalY;

    let reflectDirX = dx - 2 * vn * normalX;
    let reflectDirY = dy - 2 * vn * normalY;
    const rLen = Math.hypot(reflectDirX, reflectDirY);
    if (rLen > 1e-7) {
      reflectDirX /= rLen;
      reflectDirY /= rLen;
    } else {
      reflectDirX = normalX;
      reflectDirY = normalY;
    }

    const reflHit = raycastCircleSweep(
      ghostX,
      ghostY,
      reflectDirX,
      reflectDirY,
      balls,
      cueIgnore,
      R
    );
    let reflLen = Math.min(Number.isFinite(reflHit.t) ? reflHit.t : 145, 145);
    if (!Number.isFinite(reflLen) || reflLen < 0) reflLen = 0;

    return {
      hitType: 'cushion',
      ghostX,
      ghostY,
      dist,
      normalX,
      normalY,
      reflectDirX,
      reflectDirY,
      reflectEndX: ghostX + reflectDirX * reflLen,
      reflectEndY: ghostY + reflectDirY * reflLen,
    };
  }

  // --------------------------------------------------------------------------
  // Case 3: Direct aim into a pocket capture zone
  // --------------------------------------------------------------------------
  return {
    hitType: 'pocket',
    ghostX,
    ghostY,
    dist,
    pocketId: hit.pocket ? hit.pocket.id : null,
  };
}
