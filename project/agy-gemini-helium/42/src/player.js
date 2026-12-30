// First-person player controller: orthonormal camera, WASD/Arrow/Mouse movement,
// axis-separated + corner-pushed circle-vs-grid sliding wall collision.
G.Player = (function () {
  const {
    FOV_SCALE,
    PLAYER_RADIUS,
    PLAYER_SPEED,
    PLAYER_STRAFE_SPEED,
    PLAYER_TURN_SPEED,
    MAX_HP,
    START_AMMO,
  } = G.CONST;

  function createPlayer(spawn) {
    const angle = Math.atan2(spawn.dirY, spawn.dirX);
    const p = {
      x: spawn.x,
      y: spawn.y,
      angle,
      dirX: spawn.dirX,
      dirY: spawn.dirY,
      planeX: spawn.planeX,
      planeY: spawn.planeY,
      radius: PLAYER_RADIUS,
      hp: MAX_HP,
      ammo: START_AMMO,
      score: 0,
      kills: 0,
      treasures: 0,
      shotsFired: 0,
      shotsHit: 0,
      bobPhase: 0,
      bobAmp: 0,
      bobOffset: 0,
      stepTimer: 0,
      isMoving: false,
      hurtFlash: 0,
      pickupFlash: 0,
      pickupFlashColor: 'gold',
      muzzleFlash: 0,
    };
    setAngle(p, angle);
    return p;
  }

  function setAngle(player, angle) {
    player.angle = angle;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    player.dirX = c;
    player.dirY = s;
    player.planeX = -s * FOV_SCALE;
    player.planeY = c * FOV_SCALE;
  }

  function rotatePlayer(player, deltaAngle) {
    setAngle(player, player.angle + deltaAngle);
  }

  // Checks if a circle at (cx, cy) with radius r overlaps any solid wall tile.
  // Also reports whether any overlapping solid tile is the Exit Gate (type 5).
  function checkCircleWalls(map, cx, cy, r) {
    const minX = Math.floor(cx - r);
    const maxX = Math.floor(cx + r);
    const minY = Math.floor(cy - r);
    const maxY = Math.floor(cy + r);
    let hitWall = false;
    let hitExit = false;

    for (let gy = minY; gy <= maxY; gy++) {
      for (let gx = minX; gx <= maxX; gx++) {
        const tile = map.getTile(gx, gy);
        if (tile <= 0) continue;
        const closestX = cx < gx ? gx : cx > gx + 1 ? gx + 1 : cx;
        const closestY = cy < gy ? gy : cy > gy + 1 ? gy + 1 : cy;
        const dx = cx - closestX;
        const dy = cy - closestY;
        if (dx * dx + dy * dy < r * r) {
          hitWall = true;
          if (tile === 5) hitExit = true;
        }
      }
    }
    return { hitWall, hitExit };
  }

  // Push circle smoothly out of any overlapping tile corners so diagonal sliding never snags.
  function resolveCornerPush(map, cx, cy, r) {
    let x = cx;
    let y = cy;
    let hitWall = false;
    let hitExit = false;
    const minX = Math.floor(x - r) - 1;
    const maxX = Math.floor(x + r) + 1;
    const minY = Math.floor(y - r) - 1;
    const maxY = Math.floor(y + r) + 1;

    for (let gy = minY; gy <= maxY; gy++) {
      for (let gx = minX; gx <= maxX; gx++) {
        const tile = map.getTile(gx, gy);
        if (tile <= 0) continue;
        const closestX = x < gx ? gx : x > gx + 1 ? gx + 1 : x;
        const closestY = y < gy ? gy : y > gy + 1 ? gy + 1 : y;
        const dx = x - closestX;
        const dy = y - closestY;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          hitWall = true;
          if (tile === 5) hitExit = true;
          if (d2 > 1e-8) {
            const d = Math.sqrt(d2);
            const push = r - d;
            x += (dx / d) * push;
            y += (dy / d) * push;
          }
        }
      }
    }
    return { x, y, hitWall, hitExit };
  }

  /**
   * Axis-separated sliding collision solver for a circle moving by (dx, dy).
   * Prevents clipping through walls and slides cleanly along corridors & pillar corners.
   */
  function tryMoveCircle(map, startX, startY, dx, dy, radius) {
    let x = startX;
    let y = startY;
    let hitWall = false;
    let hitExit = false;

    // Sub-step large deltas so fast frames never tunnel through thin corners
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / 0.14));
    const sx = dx / steps;
    const sy = dy / steps;

    for (let i = 0; i < steps; i++) {
      if (sx !== 0) {
        const testX = checkCircleWalls(map, x + sx, y, radius);
        if (!testX.hitWall) {
          x += sx;
        } else {
          hitWall = true;
          if (testX.hitExit) hitExit = true;
        }
      }
      if (sy !== 0) {
        const testY = checkCircleWalls(map, x, y + sy, radius);
        if (!testY.hitWall) {
          y += sy;
        } else {
          hitWall = true;
          if (testY.hitExit) hitExit = true;
        }
      }
      const pushed = resolveCornerPush(map, x, y, radius);
      x = pushed.x;
      y = pushed.y;
      if (pushed.hitWall) hitWall = true;
      if (pushed.hitExit) hitExit = true;
    }

    return {
      x,
      y,
      hitWall,
      hitExit,
      movedDist: Math.hypot(x - startX, y - startY),
    };
  }

  function updatePlayer(player, input, map, dt) {
    // 1. Turning (keyboard arrows + optional Q/E + accumulated mouse delta)
    let turnInput = 0;
    if (input.turnLeft) turnInput -= 1;
    if (input.turnRight) turnInput += 1;
    if (turnInput !== 0) {
      rotatePlayer(player, turnInput * PLAYER_TURN_SPEED * dt);
    }
    if (input.mouseDeltaX) {
      rotatePlayer(player, input.mouseDeltaX * G.CONST.MOUSE_SENSITIVITY);
      input.mouseDeltaX = 0;
    }

    // 2. Movement vector (normalized diagonals so strafe+forward isn't faster)
    let forward = 0;
    let strafe = 0;
    if (input.forward) forward += 1;
    if (input.backward) forward -= 1;
    if (input.strafeRight) strafe += 1;
    if (input.strafeLeft) strafe -= 1;

    // Right vector is perpendicular to dir: (-dirY, dirX)
    const rightX = -player.dirY;
    const rightY = player.dirX;

    let moveX = player.dirX * forward * PLAYER_SPEED + rightX * strafe * PLAYER_STRAFE_SPEED;
    let moveY = player.dirY * forward * PLAYER_SPEED + rightY * strafe * PLAYER_STRAFE_SPEED;
    const mag = Math.hypot(moveX, moveY);
    const maxSpeed = forward !== 0 ? PLAYER_SPEED : PLAYER_STRAFE_SPEED;
    if (mag > maxSpeed) {
      const s = maxSpeed / mag;
      moveX *= s;
      moveY *= s;
    }

    const res = tryMoveCircle(map, player.x, player.y, moveX * dt, moveY * dt, player.radius);
    player.x = res.x;
    player.y = res.y;
    player.isMoving = res.movedDist > 0.002;

    // 3. Head bobbing & footstep pulse
    let stepped = false;
    if (player.isMoving) {
      player.bobAmp = Math.min(1, player.bobAmp + dt * 8);
      player.bobPhase += dt * 10.5;
      player.stepTimer += dt;
      if (player.stepTimer >= 0.42) {
        player.stepTimer = 0;
        stepped = true;
      }
    } else {
      player.bobAmp = Math.max(0, player.bobAmp - dt * 7);
      player.stepTimer = 0.25;
    }
    player.bobOffset = Math.sin(player.bobPhase) * 2.6 * player.bobAmp;

    // Decay transient visual flashes
    if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.8);
    if (player.pickupFlash > 0) player.pickupFlash = Math.max(0, player.pickupFlash - dt * 3.0);
    if (player.muzzleFlash > 0) player.muzzleFlash = Math.max(0, player.muzzleFlash - dt * 9.5);

    return { hitWall: res.hitWall, hitExit: res.hitExit, stepped };
  }

  return {
    createPlayer,
    setAngle,
    rotatePlayer,
    checkCircleWalls,
    tryMoveCircle,
    updatePlayer,
  };
})();
