// Entities, Enemy AI, Hitscan Combat, Pickups, Particles,
// and Column-Clipped Z-Buffer Billboard Sprite Renderer.
G.Entities = (function () {
  const {
    TEX_SIZE,
    FOG_R,
    FOG_G,
    FOG_B,
    FOG_START,
    FOG_END,
    MAX_HP,
    MAX_AMMO,
  } = G.CONST;

  const packRGBA = G.packRGBA;
  const unpackR = G.unpackR;
  const unpackG = G.unpackG;
  const unpackB = G.unpackB;
  const unpackA = G.unpackA;
  const FOG_RANGE = FOG_END - FOG_START;

  const ENEMY_SPECS = {
    trooper: {
      hp: 45,
      speed: 1.45,
      radius: 0.28,
      scale: 0.92,
      hitWidth: 0.34,
      attackRange: 6.2,
      meleeRange: 1.15,
      attackCooldown: 1.55,
      damage: 8,
      score: 150,
    },
    enforcer: {
      hp: 95,
      speed: 1.15,
      radius: 0.34,
      scale: 1.06,
      hitWidth: 0.42,
      attackRange: 7.0,
      meleeRange: 1.25,
      attackCooldown: 1.85,
      damage: 13,
      score: 300,
    },
  };

  function initEnemies(map) {
    return map.cloneEnemies().map((raw) => {
      const spec = ENEMY_SPECS[raw.type] || ENEMY_SPECS.trooper;
      return {
        id: raw.id,
        type: raw.type,
        x: raw.x,
        y: raw.y,
        hp: spec.hp,
        maxHp: spec.hp,
        speed: spec.speed,
        radius: spec.radius,
        scale: spec.scale,
        hitWidth: spec.hitWidth,
        attackRange: spec.attackRange,
        meleeRange: spec.meleeRange,
        attackCooldown: 0.65 + (raw.id % 3) * 0.2,
        damage: spec.damage,
        score: spec.score,
        state: 'idle', // idle | chase | attack | hurt | dead
        alerted: false,
        animTime: raw.id * 0.37,
        stateTimer: 0,
        deathTimer: 0,
        strafeSign: raw.id % 2 === 0 ? 1 : -1,
      };
    });
  }

  function initPickups(map) {
    return map.clonePickups().map((raw, idx) => ({
      id: raw.id !== undefined ? raw.id : idx + 1,
      type: raw.type,
      x: raw.x,
      y: raw.y,
      collected: false,
      phase: idx * 0.9,
    }));
  }

  // Spawn crisp pixel spark/blood particles in 3D world coordinates
  function spawnParticles(particles, x, y, z, count, colorRGB, speedScale) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.4 + Math.random() * 1.1) * (speedScale || 1.0);
      particles.push({
        x,
        y,
        z,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: (Math.random() - 0.15) * 1.4,
        life: 0.22 + Math.random() * 0.24,
        maxLife: 0.45,
        r: colorRGB[0],
        g: colorRGB[1],
        b: colorRGB[2],
      });
    }
  }

  function updateParticles(particles, dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vz -= 3.2 * dt; // gravity
      if (pt.z < 0.04) pt.z = 0.04;
      pt.life -= dt;
      if (pt.life <= 0) {
        particles.splice(i, 1);
      }
    }
  }

  /**
   * Updates all enemies: LOS wake-up, wall-sliding chase, enemy-enemy separation,
   * ranged/melee attacks with telegraph windup, pain stagger, and death collapse.
   */
  function updateEnemies(enemies, player, map, particles, dt, callbacks) {
    const aliveCount = enemies.length;
    for (let i = 0; i < aliveCount; i++) {
      const e = enemies[i];
      e.animTime += dt;

      if (e.state === 'dead') {
        e.deathTimer += dt;
        continue;
      }

      if (e.stateTimer > 0) e.stateTimer -= dt;
      if (e.attackCooldown > 0) e.attackCooldown -= dt;

      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const hasLOS = dist < 11.5 && G.Raycaster.hasLineOfSight(map.grid, e.x, e.y, player.x, player.y);

      if (!e.alerted && hasLOS && dist < 9.5) {
        e.alerted = true;
        e.state = 'chase';
        e.attackCooldown = Math.max(e.attackCooldown, 0.55);
        if (callbacks && callbacks.onEnemyAlert) callbacks.onEnemyAlert(e);
      }

      if (!e.alerted) continue;

      if (e.state === 'hurt') {
        if (e.stateTimer <= 0) e.state = 'chase';
        continue;
      }

      if (e.state === 'attack') {
        if (e.stateTimer <= 0) {
          // Deliver damage if still roughly in range and in line of sight
          if (hasLOS && dist <= e.attackRange + 0.8) {
            // Slight fair dodge chance at longer distances if player is strafing fast
            const hitChance = dist <= e.meleeRange + 0.4 ? 1.0 : player.isMoving ? 0.65 : 0.82;
            if (Math.random() <= hitChance) {
              const dmg = dist <= e.meleeRange + 0.4 ? e.damage + 2 : e.damage;
              if (callbacks && callbacks.onPlayerHurt) callbacks.onPlayerHurt(dmg, e);
            }
            if (callbacks && callbacks.onEnemyAttack) callbacks.onEnemyAttack(e);
          }
          e.state = 'chase';
          e.attackCooldown = (ENEMY_SPECS[e.type].attackCooldown || 1.4) + Math.random() * 0.35;
        }
        continue;
      }

      // Trigger attack windup when clearly seeing player within attackRange
      if (hasLOS && dist <= e.attackRange && e.attackCooldown <= 0) {
        e.state = 'attack';
        e.stateTimer = 0.28; // crisp telegraph flash before shot lands!
        continue;
      }

      // Chase steering + gentle lateral weave + enemy-enemy soft separation
      let vx = dx / dist;
      let vy = dy / dist;

      // Keep comfortable melee cushion so enemy sprite doesn't clip straight into camera
      if (dist < 0.85) {
        vx *= -0.3;
        vy *= -0.3;
      } else if (hasLOS && dist < 3.4) {
        // Subtle lateral strafe so firefights feel dynamic
        vx += (-dy / dist) * 0.28 * e.strafeSign;
        vy += (dx / dist) * 0.28 * e.strafeSign;
      }

      // Soft separation between living enemies
      for (let j = 0; j < aliveCount; j++) {
        if (i === j) continue;
        const other = enemies[j];
        if (other.state === 'dead') continue;
        const sdx = e.x - other.x;
        const sdy = e.y - other.y;
        const sd = Math.hypot(sdx, sdy);
        const minSep = 0.72;
        if (sd > 0.001 && sd < minSep) {
          const push = ((minSep - sd) / minSep) * 1.4;
          vx += (sdx / sd) * push;
          vy += (sdy / sd) * push;
        }
      }

      const vmag = Math.hypot(vx, vy) || 1;
      const move = G.Player.tryMoveCircle(
        map,
        e.x,
        e.y,
        (vx / vmag) * e.speed * dt,
        (vy / vmag) * e.speed * dt,
        e.radius
      );
      e.x = move.x;
      e.y = move.y;

      // Simple obstacle wall-slide detour when blocked straight ahead
      if (move.hitWall && move.movedDist < e.speed * dt * 0.35) {
        const perpX = (-dy / dist) * e.strafeSign;
        const perpY = (dx / dist) * e.strafeSign;
        const alt = G.Player.tryMoveCircle(
          map,
          e.x,
          e.y,
          perpX * e.speed * dt,
          perpY * e.speed * dt,
          e.radius
        );
        e.x = alt.x;
        e.y = alt.y;
        if (alt.hitWall && alt.movedDist < 0.002) {
          e.strafeSign *= -1;
        }
      }
    }
  }

  /**
   * Checks pickup collection against player position.
   */
  function updatePickups(pickups, player, callbacks) {
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (pk.collected) continue;
      const d = Math.hypot(pk.x - player.x, pk.y - player.y);
      if (d > 0.62) continue;

      if (pk.type === 'medkit') {
        if (player.hp >= MAX_HP) continue;
        player.hp = Math.min(MAX_HP, player.hp + 28);
        player.pickupFlash = 0.55;
        player.pickupFlashColor = 'emerald';
        pk.collected = true;
        if (callbacks && callbacks.onPickup) callbacks.onPickup('medkit', pk);
      } else if (pk.type === 'ammo') {
        if (player.ammo >= MAX_AMMO) continue;
        player.ammo = Math.min(MAX_AMMO, player.ammo + 10);
        player.pickupFlash = 0.45;
        player.pickupFlashColor = 'amber';
        pk.collected = true;
        if (callbacks && callbacks.onPickup) callbacks.onPickup('ammo', pk);
      } else if (pk.type === 'treasure') {
        player.score += 250;
        player.treasures += 1;
        player.pickupFlash = 0.55;
        player.pickupFlashColor = 'cyan';
        pk.collected = true;
        if (callbacks && callbacks.onPickup) callbacks.onPickup('treasure', pk);
      }
    }
  }

  /**
   * Hitscan shot along camera center ray.
   * Respects exact DDA wall distance so walls ALWAYS block shots!
   */
  function fireHitscan(player, enemies, map, particles) {
    player.shotsFired += 1;
    player.muzzleFlash = 1.0;

    // Alert nearby enemies on gunshot sound!
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.state !== 'dead' && !e.alerted) {
        if (Math.hypot(e.x - player.x, e.y - player.y) < 7.2) {
          e.alerted = true;
          e.state = 'chase';
        }
      }
    }

    const wallHit = G.Raycaster.castWallRay(map.grid, player.x, player.y, player.dirX, player.dirY);
    const maxShotDist = wallHit.perpWallDist;

    // Test alive enemies along center ray (closest first)
    let bestEnemy = null;
    let bestDist = maxShotDist;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.state === 'dead') continue;
      const dx = e.x - player.x;
      const dy = e.y - player.y;
      const proj = dx * player.dirX + dy * player.dirY;
      if (proj <= 0.15 || proj >= bestDist) continue;
      const perp = Math.abs(dx * -player.dirY + dy * player.dirX);
      // Generous fair DOOM-style horizontal aim cylinder
      const aimRadius = e.hitWidth + Math.min(0.14, proj * 0.015);
      if (perp <= aimRadius) {
        bestDist = proj;
        bestEnemy = e;
      }
    }

    if (bestEnemy) {
      player.shotsHit += 1;
      // Shotgun-like crisp falloff: heavy punch up close, solid punch mid-range
      const dmg = bestDist < 2.6 ? 50 : bestDist < 5.2 ? 36 : 26;
      bestEnemy.hp -= dmg;
      bestEnemy.alerted = true;

      // Tiny knockback away from shot
      const k = G.Player.tryMoveCircle(
        map,
        bestEnemy.x,
        bestEnemy.y,
        player.dirX * 0.14,
        player.dirY * 0.14,
        bestEnemy.radius
      );
      bestEnemy.x = k.x;
      bestEnemy.y = k.y;

      spawnParticles(particles, bestEnemy.x, bestEnemy.y, 0.56, 10, [235, 58, 52], 1.15);
      spawnParticles(particles, bestEnemy.x, bestEnemy.y, 0.62, 5, [255, 214, 96], 1.35);

      if (bestEnemy.hp <= 0) {
        bestEnemy.hp = 0;
        bestEnemy.state = 'dead';
        bestEnemy.deathTimer = 0;
        player.kills += 1;
        player.score += bestEnemy.score;
        spawnParticles(particles, bestEnemy.x, bestEnemy.y, 0.48, 14, [215, 42, 38], 1.4);
        return { hit: true, killed: true, enemy: bestEnemy, dist: bestDist, damage: dmg };
      } else {
        bestEnemy.state = 'hurt';
        bestEnemy.stateTimer = 0.18;
        return { hit: true, killed: false, enemy: bestEnemy, dist: bestDist, damage: dmg };
      }
    }

    // Wall spark impact puff right at hit point
    const wx = player.x + player.dirX * Math.max(0.1, maxShotDist - 0.08);
    const wy = player.y + player.dirY * Math.max(0.1, maxShotDist - 0.08);
    spawnParticles(particles, wx, wy, 0.52, 7, [255, 200, 96], 0.9);
    return { hit: false, killed: false, wallDist: maxShotDist };
  }

  function getEnemySpriteFrame(e, spritePack) {
    const bank = spritePack.enemies[e.type] || spritePack.enemies.trooper;
    if (e.state === 'dead') return bank.dead;
    if (e.state === 'hurt') return bank.hurt;
    if (e.state === 'attack') return bank.attack;
    return Math.floor(e.animTime * 5.2) % 2 === 0 ? bank.walk0 : bank.walk1;
  }

  /**
   * Column-by-column Z-Buffer occluded billboard sprite & particle renderer.
   * Sorted far-to-near so overlapping sprites layer accurately and NEVER bleed through walls!
   */
  function renderSprites(
    pixelBuf,
    zBuffer,
    viewW,
    viewH,
    horizon,
    cam,
    time,
    flashBoost,
    enemies,
    pickups,
    particles,
    spritePack
  ) {
    const drawList = [];

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      const dx = e.x - cam.x;
      const dy = e.y - cam.y;
      drawList.push({
        dist2: dx * dx + dy * dy,
        dx,
        dy,
        tex: getEnemySpriteFrame(e, spritePack),
        scale: e.scale,
        vShift: 0,
        selfLit: e.state === 'attack' || e.state === 'hurt',
      });
    }

    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (pk.collected) continue;
      const dx = pk.x - cam.x;
      const dy = pk.y - cam.y;
      const isTreasure = pk.type === 'treasure';
      drawList.push({
        dist2: dx * dx + dy * dy,
        dx,
        dy,
        tex: spritePack.pickups[pk.type],
        scale: isTreasure ? 0.62 : 0.56,
        // Gentle hover bob for treasure core only; medkit/ammo stay grounded
        vShift: isTreasure ? Math.sin(time * 4.2 + pk.phase) * 0.045 : 0,
        selfLit: isTreasure,
      });
    }

    // Far-to-near painter order
    drawList.sort((a, b) => b.dist2 - a.dist2);

    // Inverse camera matrix determinant
    const invDet = 1.0 / (cam.planeX * cam.dirY - cam.dirX * cam.planeY);

    for (let i = 0; i < drawList.length; i++) {
      const sp = drawList[i];
      if (!sp.tex) continue;

      const transformX = invDet * (cam.dirY * sp.dx - cam.dirX * sp.dy);
      const transformY = invDet * (-cam.planeY * sp.dx + cam.planeX * sp.dy);
      if (transformY <= 0.14) continue; // Behind camera or clipping lens

      const spriteScreenX = Math.floor((viewW / 2) * (1 + transformX / transformY));
      const spriteSize = Math.abs(Math.floor((viewH / transformY) * sp.scale));
      if (spriteSize <= 0 || spriteSize > viewH * 4) continue;

      // Anchor feet firmly onto floor plane (same vertical scale as walls: viewH / transformY)
      const floorY = horizon + Math.floor((viewH * 0.5) / transformY);
      const vOffsetPx = Math.floor((sp.vShift * viewH) / transformY);
      const drawEndY = floorY - vOffsetPx;
      const drawStartY = drawEndY - spriteSize;
      const drawStartX = Math.floor(spriteScreenX - spriteSize / 2);
      const drawEndX = drawStartX + spriteSize;

      const clipStartX = drawStartX < 0 ? 0 : drawStartX;
      const clipEndX = drawEndX > viewW ? viewW : drawEndX;
      const clipStartY = drawStartY < 0 ? 0 : drawStartY;
      const clipEndY = drawEndY > viewH ? viewH : drawEndY;
      if (clipStartX >= clipEndX || clipStartY >= clipEndY) continue;

      // Fog factor computed once per sprite
      let fogT = (transformY - FOG_START) / FOG_RANGE;
      if (fogT < 0) fogT = 0;
      else if (fogT > 1) fogT = 1;
      fogT = fogT * fogT * 0.94;
      if (sp.selfLit) fogT *= 0.35;
      if (flashBoost > 0) fogT *= Math.max(0.18, 1 - flashBoost * 0.72);
      const invFog = 1 - fogT;
      const fR = FOG_R * fogT;
      const fG = FOG_G * fogT;
      const fB = FOG_B * fogT;
      const addLight = flashBoost > 0 ? flashBoost * 36 : 0;

      const tex = sp.tex;
      for (let stripe = clipStartX; stripe < clipEndX; stripe++) {
        // STRICT Z-BUFFER OCCLUSION: skip column if wall is closer than sprite!
        if (transformY >= zBuffer[stripe]) continue;

        const texX = Math.floor(((stripe - drawStartX) * TEX_SIZE) / spriteSize);
        if (texX < 0 || texX >= TEX_SIZE) continue;

        for (let y = clipStartY; y < clipEndY; y++) {
          const texY = Math.floor(((y - drawStartY) * TEX_SIZE) / spriteSize);
          if (texY < 0 || texY >= TEX_SIZE) continue;
          const col = tex[(texY << 6) + texX];
          if (unpackA(col) < 128) continue; // Transparent pixel

          let r = unpackR(col) + addLight;
          let g = unpackG(col) + addLight * 0.85;
          let b = unpackB(col) + addLight * 0.45;
          if (r > 255) r = 255;
          if (g > 255) g = 255;
          if (b > 255) b = 255;

          const outR = (r * invFog + fR) | 0;
          const outG = (g * invFog + fG) | 0;
          const outB = (b * invFog + fB) | 0;
          pixelBuf[y * viewW + stripe] = packRGBA(outR, outG, outB, 255);
        }
      }
    }

    // Crisp Z-buffer clipped pixel particles (blood sparks / wall ricochets)
    if (particles && particles.length > 0) {
      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        const dx = pt.x - cam.x;
        const dy = pt.y - cam.y;
        const tx = invDet * (cam.dirY * dx - cam.dirX * dy);
        const ty = invDet * (-cam.planeY * dx + cam.planeX * dy);
        if (ty <= 0.15) continue;

        const sx = Math.floor((viewW / 2) * (1 + tx / ty));
        if (sx < 0 || sx >= viewW || ty >= zBuffer[sx]) continue;

        const floorY = horizon + (viewH * 0.5) / ty;
        const sy = Math.floor(floorY - (pt.z * viewH) / ty);
        const sz = Math.max(1, Math.min(4, Math.floor(2.8 / ty)));
        const col = packRGBA(pt.r, pt.g, pt.b, 255);

        for (let py = sy; py < sy + sz; py++) {
          if (py < 0 || py >= viewH) continue;
          for (let px = sx; px < sx + sz; px++) {
            if (px < 0 || px >= viewW || ty >= zBuffer[px]) continue;
            pixelBuf[py * viewW + px] = col;
          }
        }
      }
    }
  }

  return {
    initEnemies,
    initPickups,
    spawnParticles,
    updateParticles,
    updateEnemies,
    updatePickups,
    fireHitscan,
    renderSprites,
    ENEMY_SPECS,
  };
})();
