// Player physics, collision resolution, water buoyancy, auto-step, sneak edge-guard & flight

function createPlayerPhysics({ THREE, controls, world, onFlightToggle }) {
  const EPS = 1e-4;
  const MAX_SUBSTEP = 0.02;
  const r = PLAYER_RADIUS;
  const h = PLAYER_HEIGHT;

  const position = { x: 0, y: 12, z: 0 };
  const velocity = { x: 0, y: 0, z: 0 };

  let grounded = false;
  let flying = false;
  let inWater = false;
  let headInWater = false;
  let visualEyeOffset = 0;
  let lastSpaceTime = 0;
  let hasSpaceTap = false;

  const pressedCodes = new Set();
  const virtualInput = {
    forward: false,
    back: false,
    left: false,
    right: false,
    jump: false,
    sneak: false,
  };

  const HANDLED_CODES = new Set([
    'KeyW',
    'KeyA',
    'KeyS',
    'KeyD',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'Space',
    'ShiftLeft',
    'ShiftRight',
  ]);

  const moveForward = new THREE.Vector3(0, 0, -1);
  const moveRight = new THREE.Vector3(1, 0, 0);

  function clampX(x) {
    if (x < r) return r;
    if (x > WORLD_SIZE_X - r) return WORLD_SIZE_X - r;
    return x;
  }

  function clampZ(z) {
    if (z < r) return r;
    if (z > WORLD_SIZE_Z - r) return WORLD_SIZE_Z - r;
    return z;
  }

  function isForwardPressed() {
    return pressedCodes.has('KeyW') || pressedCodes.has('ArrowUp') || virtualInput.forward;
  }

  function isBackPressed() {
    return pressedCodes.has('KeyS') || pressedCodes.has('ArrowDown') || virtualInput.back;
  }

  function isLeftPressed() {
    return pressedCodes.has('KeyA') || pressedCodes.has('ArrowLeft') || virtualInput.left;
  }

  function isRightPressed() {
    return pressedCodes.has('KeyD') || pressedCodes.has('ArrowRight') || virtualInput.right;
  }

  function isJumpPressed() {
    return pressedCodes.has('Space') || virtualInput.jump;
  }

  function isSneaking() {
    return pressedCodes.has('ShiftLeft') || pressedCodes.has('ShiftRight') || virtualInput.sneak;
  }

  function getAABB() {
    return {
      minX: position.x - r,
      maxX: position.x + r,
      minY: position.y,
      maxY: position.y + h,
      minZ: position.z - r,
      maxZ: position.z + r,
    };
  }

  function isBoxFree(px, py, pz) {
    const minX = Math.floor(px - r + EPS);
    const maxX = Math.floor(px + r - EPS);
    const minY = Math.floor(py + EPS);
    const maxY = Math.floor(py + h - EPS);
    const minZ = Math.floor(pz - r + EPS);
    const maxZ = Math.floor(pz + r - EPS);

    for (let vy = minY; vy <= maxY; vy++) {
      for (let vz = minZ; vz <= maxZ; vz++) {
        for (let vx = minX; vx <= maxX; vx++) {
          if (isSolidBlock(world.getBlock(vx, vy, vz))) {
            return false;
          }
        }
      }
    }
    return true;
  }

  function intersectsBlock(bx, by, bz) {
    const minX = position.x - r + EPS;
    const maxX = position.x + r - EPS;
    const minY = position.y + EPS;
    const maxY = position.y + h - EPS;
    const minZ = position.z - r + EPS;
    const maxZ = position.z + r - EPS;

    return (
      minX < bx + 1 &&
      maxX > bx &&
      minY < by + 1 &&
      maxY > by &&
      minZ < bz + 1 &&
      maxZ > bz
    );
  }

  function updateWaterState() {
    const minX = Math.floor(position.x - r + EPS);
    const maxX = Math.floor(position.x + r - EPS);
    const minY = Math.floor(position.y + EPS);
    const maxY = Math.floor(position.y + h * 0.55);
    const minZ = Math.floor(position.z - r + EPS);
    const maxZ = Math.floor(position.z + r - EPS);

    let bodyWet = false;
    for (let vy = minY; vy <= maxY && !bodyWet; vy++) {
      for (let vz = minZ; vz <= maxZ && !bodyWet; vz++) {
        for (let vx = minX; vx <= maxX; vx++) {
          if (world.getBlock(vx, vy, vz) === BLOCK.WATER) {
            bodyWet = true;
            break;
          }
        }
      }
    }
    inWater = bodyWet;

    const headX = Math.floor(position.x);
    const headY = Math.floor(position.y + PLAYER_EYE_HEIGHT);
    const headZ = Math.floor(position.z);
    headInWater = world.getBlock(headX, headY, headZ) === BLOCK.WATER;
  }

  function hasFloorBelow(px, py, pz) {
    if (py <= EPS) return true;
    const surfaceY = Math.floor(py + EPS);
    if (py - surfaceY > 0.005) return false;
    const vy = surfaceY - 1;
    if (vy < 0) return true;

    const minX = Math.floor(px - r + EPS);
    const maxX = Math.floor(px + r - EPS);
    const minZ = Math.floor(pz - r + EPS);
    const maxZ = Math.floor(pz + r - EPS);
    for (let vz = minZ; vz <= maxZ; vz++) {
      for (let vx = minX; vx <= maxX; vx++) {
        if (isSolidBlock(world.getBlock(vx, vy, vz))) {
          return true;
        }
      }
    }
    return false;
  }

  function hasSupportWithinOneBlock(px, py, pz) {
    const surfaceY = Math.floor(py + EPS);
    if (surfaceY <= 1) return true;

    const minX = Math.floor(px - r + EPS);
    const maxX = Math.floor(px + r - EPS);
    const minZ = Math.floor(pz - r + EPS);
    const maxZ = Math.floor(pz + r - EPS);
    for (let vy = surfaceY - 1; vy >= surfaceY - 2; vy--) {
      for (let vz = minZ; vz <= maxZ; vz++) {
        for (let vx = minX; vx <= maxX; vx++) {
          if (isSolidBlock(world.getBlock(vx, vy, vz))) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function syncCamera() {
    const camera = controls && controls.object;
    if (!camera || !camera.position) return;
    const eyeY = position.y + PLAYER_EYE_HEIGHT + visualEyeOffset;
    if (typeof camera.position.set === 'function') {
      camera.position.set(position.x, eyeY, position.z);
    } else {
      camera.position.x = position.x;
      camera.position.y = eyeY;
      camera.position.z = position.z;
    }
  }

  function updateHorizontalBasis() {
    moveForward.set(0, 0, -1);
    moveRight.set(1, 0, 0);

    const camera = controls && controls.object;
    if (!camera) return;

    if (typeof camera.getWorldDirection === 'function') {
      camera.getWorldDirection(moveForward);
    } else if (camera.quaternion) {
      moveForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    }
    moveForward.y = 0;
    const fwdLenSq = moveForward.lengthSq();

    if (camera.quaternion) {
      moveRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
      moveRight.y = 0;
    } else if (fwdLenSq > 1e-8) {
      moveRight.set(-moveForward.z, 0, moveForward.x);
    }

    const rightLenSq = moveRight.lengthSq();
    if (rightLenSq > 1e-8) {
      moveRight.multiplyScalar(1 / Math.sqrt(rightLenSq));
    } else if (fwdLenSq > 1e-8) {
      const invF = 1 / Math.sqrt(fwdLenSq);
      moveRight.set(-moveForward.z * invF, 0, moveForward.x * invF);
    } else {
      moveRight.set(1, 0, 0);
    }

    if (fwdLenSq > 1e-8) {
      moveForward.multiplyScalar(1 / Math.sqrt(fwdLenSq));
    } else {
      // Looking straight up/down: derive horizontal forward from up x right
      moveForward.set(moveRight.z, 0, -moveRight.x);
    }
  }

  function resolveX(dx) {
    if (dx === 0) return false;
    const oldX = position.x;
    let nextX = oldX + dx;
    let blocked = false;

    if (nextX < r) {
      nextX = r;
      blocked = true;
    } else if (nextX > WORLD_SIZE_X - r) {
      nextX = WORLD_SIZE_X - r;
      blocked = true;
    }

    const minY = Math.floor(position.y + EPS);
    const maxY = Math.floor(position.y + h - EPS);
    const minZ = Math.floor(position.z - r + EPS);
    const maxZ = Math.floor(position.z + r - EPS);

    if (nextX > oldX) {
      const startX = Math.floor(oldX + r - EPS);
      const endX = Math.floor(nextX + r - EPS);
      outerPosX: for (let vx = startX; vx <= endX; vx++) {
        for (let vy = minY; vy <= maxY; vy++) {
          for (let vz = minZ; vz <= maxZ; vz++) {
            if (isSolidBlock(world.getBlock(vx, vy, vz))) {
              if (vx >= oldX + r - EPS) {
                nextX = Math.min(nextX, vx - r);
                blocked = true;
                break outerPosX;
              }
            }
          }
        }
      }
    } else if (nextX < oldX) {
      const startX = Math.floor(oldX - r + EPS);
      const endX = Math.floor(nextX - r + EPS);
      outerNegX: for (let vx = startX; vx >= endX; vx--) {
        for (let vy = minY; vy <= maxY; vy++) {
          for (let vz = minZ; vz <= maxZ; vz++) {
            if (isSolidBlock(world.getBlock(vx, vy, vz))) {
              if (vx + 1 <= oldX - r + EPS) {
                nextX = Math.max(nextX, vx + 1 + r);
                blocked = true;
                break outerNegX;
              }
            }
          }
        }
      }
    }

    position.x = nextX;
    if (blocked) velocity.x = 0;
    return blocked;
  }

  function resolveZ(dz) {
    if (dz === 0) return false;
    const oldZ = position.z;
    let nextZ = oldZ + dz;
    let blocked = false;

    if (nextZ < r) {
      nextZ = r;
      blocked = true;
    } else if (nextZ > WORLD_SIZE_Z - r) {
      nextZ = WORLD_SIZE_Z - r;
      blocked = true;
    }

    const minY = Math.floor(position.y + EPS);
    const maxY = Math.floor(position.y + h - EPS);
    const minX = Math.floor(position.x - r + EPS);
    const maxX = Math.floor(position.x + r - EPS);

    if (nextZ > oldZ) {
      const startZ = Math.floor(oldZ + r - EPS);
      const endZ = Math.floor(nextZ + r - EPS);
      outerPosZ: for (let vz = startZ; vz <= endZ; vz++) {
        for (let vy = minY; vy <= maxY; vy++) {
          for (let vx = minX; vx <= maxX; vx++) {
            if (isSolidBlock(world.getBlock(vx, vy, vz))) {
              if (vz >= oldZ + r - EPS) {
                nextZ = Math.min(nextZ, vz - r);
                blocked = true;
                break outerPosZ;
              }
            }
          }
        }
      }
    } else if (nextZ < oldZ) {
      const startZ = Math.floor(oldZ - r + EPS);
      const endZ = Math.floor(nextZ - r + EPS);
      outerNegZ: for (let vz = startZ; vz >= endZ; vz--) {
        for (let vy = minY; vy <= maxY; vy++) {
          for (let vx = minX; vx <= maxX; vx++) {
            if (isSolidBlock(world.getBlock(vx, vy, vz))) {
              if (vz + 1 <= oldZ - r + EPS) {
                nextZ = Math.max(nextZ, vz + 1 + r);
                blocked = true;
                break outerNegZ;
              }
            }
          }
        }
      }
    }

    position.z = nextZ;
    if (blocked) velocity.z = 0;
    return blocked;
  }

  function resolveY(dy, allowHardFloor) {
    if (dy === 0) return { blocked: false, hitFloor: false, hitCeiling: false };
    const oldY = position.y;
    let nextY = oldY + dy;
    let blocked = false;
    let hitFloor = false;
    let hitCeiling = false;

    const minX = Math.floor(position.x - r + EPS);
    const maxX = Math.floor(position.x + r - EPS);
    const minZ = Math.floor(position.z - r + EPS);
    const maxZ = Math.floor(position.z + r - EPS);

    if (nextY > oldY) {
      const startY = Math.floor(oldY + h - EPS);
      const endY = Math.floor(nextY + h - EPS);
      outerUp: for (let vy = startY; vy <= endY; vy++) {
        for (let vz = minZ; vz <= maxZ; vz++) {
          for (let vx = minX; vx <= maxX; vx++) {
            if (isSolidBlock(world.getBlock(vx, vy, vz))) {
              if (vy >= oldY + h - EPS) {
                nextY = Math.min(nextY, vy - h);
                blocked = true;
                hitCeiling = true;
                break outerUp;
              }
            }
          }
        }
      }
    } else if (nextY < oldY) {
      const startY = Math.floor(oldY + EPS);
      const endY = Math.floor(nextY + EPS);
      outerDown: for (let vy = startY; vy >= endY; vy--) {
        for (let vz = minZ; vz <= maxZ; vz++) {
          for (let vx = minX; vx <= maxX; vx++) {
            if (isSolidBlock(world.getBlock(vx, vy, vz))) {
              if (vy + 1 <= oldY + EPS) {
                nextY = Math.max(nextY, vy + 1);
                blocked = true;
                hitFloor = true;
                break outerDown;
              }
            }
          }
        }
      }
    }

    if (allowHardFloor && nextY < 0) {
      nextY = 0;
      blocked = true;
      hitFloor = true;
    }

    position.y = nextY;
    if (blocked) velocity.y = 0;
    return { blocked, hitFloor, hitCeiling };
  }

  function tryStepUp(candidateX, candidateZ) {
    const oldY = position.y;
    const stepY = Math.floor(oldY + 0.001) + 1;
    const rise = stepY - oldY;
    if (rise <= 0.01 || rise > 1.05) return false;
    if (isBoxFree(candidateX, oldY, candidateZ)) return false;
    if (!isBoxFree(position.x, stepY, position.z)) return false;
    if (!isBoxFree(candidateX, stepY, candidateZ)) return false;
    if (!hasFloorBelow(candidateX, stepY, candidateZ)) return false;

    position.x = candidateX;
    position.z = candidateZ;
    position.y = stepY;
    visualEyeOffset = Math.max(-1.0, Math.min(0, visualEyeOffset + (oldY - stepY)));
    grounded = true;
    return true;
  }

  function substep(stepDt) {
    updateWaterState();
    updateHorizontalBasis();

    const forwardInput = (isForwardPressed() ? 1 : 0) - (isBackPressed() ? 1 : 0);
    const rightInput = (isRightPressed() ? 1 : 0) - (isLeftPressed() ? 1 : 0);
    const jumpHeld = isJumpPressed();
    const sneaking = isSneaking();

    let moveX = moveForward.x * forwardInput + moveRight.x * rightInput;
    let moveZ = moveForward.z * forwardInput + moveRight.z * rightInput;
    const moveLen = Math.hypot(moveX, moveZ);
    if (moveLen > 1e-8) {
      moveX /= moveLen;
      moveZ /= moveLen;
    } else {
      moveX = 0;
      moveZ = 0;
    }

    if (flying) {
      grounded = false;
      const targetVx = moveX * FLY_SPEED;
      const targetVz = moveZ * FLY_SPEED;
      const targetVy = ((jumpHeld ? 1 : 0) - (sneaking ? 1 : 0)) * FLY_VERTICAL_SPEED;
      const damp = 1 - Math.exp(-12 * stepDt);

      velocity.x += (targetVx - velocity.x) * damp;
      velocity.z += (targetVz - velocity.z) * damp;
      velocity.y += (targetVy - velocity.y) * damp;

      if (moveX === 0 && moveZ === 0) {
        if (Math.abs(velocity.x) < 0.005) velocity.x = 0;
        if (Math.abs(velocity.z) < 0.005) velocity.z = 0;
      }
      if (targetVy === 0 && Math.abs(velocity.y) < 0.005) velocity.y = 0;

      resolveX(velocity.x * stepDt);
      resolveZ(velocity.z * stepDt);
      resolveY(velocity.y * stepDt, false);

      position.x = clampX(position.x);
      position.z = clampZ(position.z);
      if (position.y < 0.05) {
        position.y = 0.05;
        if (velocity.y < 0) velocity.y = 0;
      } else if (position.y > WORLD_SIZE_Y + 8) {
        position.y = WORLD_SIZE_Y + 8;
        if (velocity.y > 0) velocity.y = 0;
      }
      grounded = false;
    } else {
      const prevGrounded = grounded;
      const prevInWater = inWater;
      const canAutoStep = prevGrounded && !sneaking && !prevInWater;
      const canEdgeGuard = prevGrounded && sneaking && !prevInWater;

      let speed;
      let horizDampRate;
      if (prevInWater) {
        speed = sneaking ? Math.min(SNEAK_SPEED, WALK_SPEED * 0.72) : WALK_SPEED * 0.72;
        horizDampRate = 8;
      } else if (sneaking) {
        speed = SNEAK_SPEED;
        horizDampRate = prevGrounded ? 18 : 7;
      } else {
        speed = WALK_SPEED;
        horizDampRate = prevGrounded ? 18 : 7;
      }

      const hDamp = 1 - Math.exp(-horizDampRate * stepDt);
      velocity.x += (moveX * speed - velocity.x) * hDamp;
      velocity.z += (moveZ * speed - velocity.z) * hDamp;

      if (moveX === 0 && moveZ === 0) {
        if (Math.abs(velocity.x) < 0.005) velocity.x = 0;
        if (Math.abs(velocity.z) < 0.005) velocity.z = 0;
      }

      if (prevInWater) {
        if (jumpHeld) {
          const swimBlend = 1 - Math.exp(-10 * stepDt);
          velocity.y += (WATER_SWIM_SPEED - velocity.y) * swimBlend;
        } else {
          velocity.y -= WATER_GRAVITY * stepDt;
          if (velocity.y < WATER_MAX_FALL) {
            velocity.y = WATER_MAX_FALL;
          }
        }
      } else {
        if (prevGrounded && jumpHeld) {
          velocity.y = JUMP_VELOCITY;
          grounded = false;
        }
        velocity.y -= GRAVITY * stepDt;
        if (velocity.y < MAX_FALL_SPEED) {
          velocity.y = MAX_FALL_SPEED;
        }
      }

      let steppedThisSubstep = false;

      // X axis movement + sneak edge-guard + 1-block auto-step-up
      const origX = position.x;
      const origVx = velocity.x;
      let dx = velocity.x * stepDt;
      if (canEdgeGuard && dx !== 0) {
        const targetX = clampX(origX + dx);
        if (
          hasSupportWithinOneBlock(origX, position.y, position.z) &&
          !hasSupportWithinOneBlock(targetX, position.y, position.z)
        ) {
          dx = 0;
          velocity.x = 0;
        }
      }
      const blockedX = resolveX(dx);
      if (blockedX && canAutoStep && dx !== 0) {
        const candX = clampX(origX + dx);
        if (Math.abs(candX - origX) > EPS && tryStepUp(candX, position.z)) {
          velocity.x = origVx;
          steppedThisSubstep = true;
        }
      }

      // Z axis movement + sneak edge-guard + 1-block auto-step-up
      const origZ = position.z;
      const origVz = velocity.z;
      let dz = velocity.z * stepDt;
      if (canEdgeGuard && dz !== 0) {
        const targetZ = clampZ(origZ + dz);
        if (
          hasSupportWithinOneBlock(position.x, position.y, origZ) &&
          !hasSupportWithinOneBlock(position.x, position.y, targetZ)
        ) {
          dz = 0;
          velocity.z = 0;
        }
      }
      const blockedZ = resolveZ(dz);
      if (blockedZ && canAutoStep && !steppedThisSubstep && dz !== 0) {
        const candZ = clampZ(origZ + dz);
        if (Math.abs(candZ - origZ) > EPS && tryStepUp(position.x, candZ)) {
          velocity.z = origVz;
          steppedThisSubstep = true;
        }
      }

      if (position.x < r) {
        position.x = r;
        velocity.x = 0;
      } else if (position.x > WORLD_SIZE_X - r) {
        position.x = WORLD_SIZE_X - r;
        velocity.x = 0;
      }
      if (position.z < r) {
        position.z = r;
        velocity.z = 0;
      } else if (position.z > WORLD_SIZE_Z - r) {
        position.z = WORLD_SIZE_Z - r;
        velocity.z = 0;
      }

      // Y axis movement
      const dy = velocity.y * stepDt;
      const yResult = resolveY(dy, true);
      if (dy < 0) {
        grounded = yResult.hitFloor;
      } else if (dy > 0) {
        grounded = false;
      } else {
        grounded = velocity.y <= 0 && hasFloorBelow(position.x, position.y, position.z);
      }

      if (position.y < 0) {
        position.y = 0;
        if (velocity.y < 0) velocity.y = 0;
        grounded = true;
      }
    }

    if (Math.abs(visualEyeOffset) > 1e-4) {
      visualEyeOffset *= Math.exp(-18 * stepDt);
      if (Math.abs(visualEyeOffset) <= 1e-4) {
        visualEyeOffset = 0;
      }
    } else {
      visualEyeOffset = 0;
    }
  }

  function step(dt) {
    const clampedDt = Math.min(Math.max(dt || 0, 0), 0.05);
    if (clampedDt > 0) {
      let remaining = clampedDt;
      while (remaining > 1e-8) {
        const stepDt = Math.min(remaining, MAX_SUBSTEP);
        substep(stepDt);
        remaining -= stepDt;
      }
    }
    updateWaterState();
    syncCamera();
  }

  function setPosition(x, y, z) {
    position.x = x;
    position.y = y;
    position.z = z;
    updateWaterState();
    syncCamera();
  }

  function resetToSpawn(spawn) {
    const s = spawn || {
      x: WORLD_SIZE_X * 0.5,
      y: 12,
      z: WORLD_SIZE_Z * 0.5,
      yaw: 0,
      pitch: 0,
    };
    position.x = s.x;
    position.y = s.y;
    position.z = s.z;
    velocity.x = 0;
    velocity.y = 0;
    velocity.z = 0;
    flying = false;
    visualEyeOffset = 0;
    lastSpaceTime = 0;
    hasSpaceTap = false;
    grounded = hasFloorBelow(position.x, position.y, position.z);
    updateWaterState();

    const camera = controls && controls.object;
    if (camera) {
      if (camera.rotation) {
        camera.rotation.order = 'YXZ';
        if (typeof camera.rotation.set === 'function') {
          camera.rotation.set(s.pitch || 0, s.yaw || 0, 0);
        } else {
          camera.rotation.x = s.pitch || 0;
          camera.rotation.y = s.yaw || 0;
          camera.rotation.z = 0;
        }
      }
      syncCamera();
      if (typeof camera.updateMatrixWorld === 'function') {
        camera.updateMatrixWorld();
      }
    }
  }

  function setFlying(value) {
    const next = Boolean(value);
    if (next === flying) return;
    flying = next;
    velocity.y = 0;
    if (flying) grounded = false;
    if (onFlightToggle) onFlightToggle(flying);
  }

  function handleKeyDown(e, nowMs) {
    if (!e || !e.code) return;
    const code = e.code;
    if (!HANDLED_CODES.has(code)) return;

    if (code === 'Space') {
      if (!e.repeat) {
        const now = typeof nowMs === 'number' ? nowMs : performance.now();
        if (hasSpaceTap && now - lastSpaceTime >= 0 && now - lastSpaceTime <= DOUBLE_SPACE_MS) {
          flying = !flying;
          lastSpaceTime = 0;
          hasSpaceTap = false;
          velocity.y = 0;
          if (flying) grounded = false;
          if (onFlightToggle) onFlightToggle(flying);
        } else {
          lastSpaceTime = now;
          hasSpaceTap = true;
        }
      }
      pressedCodes.add(code);
      return;
    }

    pressedCodes.add(code);
  }

  function handleKeyUp(e) {
    if (!e || !e.code) return;
    pressedCodes.delete(e.code);
  }

  function clearInputs() {
    pressedCodes.clear();
    virtualInput.forward = false;
    virtualInput.back = false;
    virtualInput.left = false;
    virtualInput.right = false;
    virtualInput.jump = false;
    virtualInput.sneak = false;
    lastSpaceTime = 0;
    hasSpaceTap = false;
  }

  function setVirtualInput(partial) {
    if (!partial || typeof partial !== 'object') return;
    if ('forward' in partial) virtualInput.forward = Boolean(partial.forward);
    if ('back' in partial) virtualInput.back = Boolean(partial.back);
    if ('left' in partial) virtualInput.left = Boolean(partial.left);
    if ('right' in partial) virtualInput.right = Boolean(partial.right);
    if ('jump' in partial) virtualInput.jump = Boolean(partial.jump);
    if ('sneak' in partial) virtualInput.sneak = Boolean(partial.sneak);
  }

  function getState() {
    return {
      x: position.x,
      y: position.y,
      z: position.z,
      vx: velocity.x,
      vy: velocity.y,
      vz: velocity.z,
      grounded,
      flying,
      inWater,
      headInWater,
      sneaking: isSneaking(),
    };
  }

  return {
    position,
    velocity,
    setPosition,
    resetToSpawn,
    getAABB,
    intersectsBlock,
    isBoxFree,
    isGrounded: () => grounded,
    isFlying: () => flying,
    setFlying,
    isInWater: () => inWater,
    isHeadInWater: () => headInWater,
    isSneaking,
    handleKeyDown,
    handleKeyUp,
    clearInputs,
    setVirtualInput,
    step,
    getState,
  };
}
