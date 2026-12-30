(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  const MIN_STANDOFF_DIST = 0.85;
  const MIN_PLAYER_CLEARANCE = 0.65;
  const MIN_PLAYER_CLEARANCE_SQ = MIN_PLAYER_CLEARANCE * MIN_PLAYER_CLEARANCE;
  const SEPARATION_RANGE = 0.75;
  const SEPARATION_WEIGHT = 1.15;

  function canOccupy(x, y, radius, player, map) {
    if (map.isCircleBlocked(x, y, radius)) {
      return false;
    }
    const pdx = x - player.x;
    const pdy = y - player.y;
    return pdx * pdx + pdy * pdy >= MIN_PLAYER_CLEARANCE_SQ;
  }

  const Entities = {
    enemies: [],
    pickups: [],
    totalEnemies: 0,
    totalPickups: 0,
    collectedPickups: 0,
    enemyRadius: 0.28,
    pickupRadius: 0.62,

    reset: function reset(map) {
      const worldMap = map || Game.Map;
      const srcEnemies = (worldMap && worldMap.initialEnemies) || [];
      const srcPickups = (worldMap && worldMap.initialPickups) || [];

      this.enemies = new Array(srcEnemies.length);
      for (let i = 0; i < srcEnemies.length; i++) {
        const src = srcEnemies[i];
        this.enemies[i] = {
          id: src.id,
          type: src.type,
          x: src.x,
          y: src.y,
          hp: src.hp,
          maxHp: src.maxHp !== undefined ? src.maxHp : src.hp,
          speed: src.speed,
          damage: src.damage,
          attackRange: src.attackRange,
          attackCooldown: src.attackCooldown,
          detectRange: src.detectRange,
          score: src.score,
          radius: src.type === 'demon' ? 0.34 : 0.28,
          alive: true,
          state: 'idle',
          stateTimer: 0,
          animTimer: i * 0.37,
          attackTimer: 0.55,
          alert: false,
          strafeSign: i % 2 === 0 ? 1 : -1
        };
      }

      this.pickups = new Array(srcPickups.length);
      for (let i = 0; i < srcPickups.length; i++) {
        const src = srcPickups[i];
        this.pickups[i] = {
          id: src.id,
          type: src.type,
          x: src.x,
          y: src.y,
          amount: src.amount,
          collected: false,
          bobPhase: i * 1.1
        };
      }

      this.totalEnemies = this.enemies.length;
      this.totalPickups = this.pickups.length;
      this.collectedPickups = 0;
    },

    getAliveEnemyCount: function getAliveEnemyCount() {
      let count = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        if (this.enemies[i].alive) {
          count++;
        }
      }
      return count;
    },

    update: function update(dt, player, map) {
      const worldMap = map || Game.Map;
      if (!Number.isFinite(dt) || dt <= 0 || !player || !worldMap) {
        return;
      }

      // 1. Pickup collection
      if (player.alive) {
        const pickupRadius = this.pickupRadius;
        for (let i = 0; i < this.pickups.length; i++) {
          const p = this.pickups[i];
          if (p.collected) continue;

          if (Math.hypot(player.x - p.x, player.y - p.y) <= pickupRadius) {
            if (p.type === 'medkit') {
              const gained = player.heal(p.amount);
              if (gained > 0) {
                p.collected = true;
                this.collectedPickups++;
                if (Game.Audio && typeof Game.Audio.playPickupHealth === 'function') {
                  Game.Audio.playPickupHealth();
                }
                if (Game.HUD && typeof Game.HUD.pushMessage === 'function') {
                  Game.HUD.pushMessage('+ ' + gained + ' HP 医疗包', '#3ef08e');
                }
              }
            } else if (p.type === 'ammo') {
              const gained = player.addAmmo(p.amount);
              if (gained > 0) {
                p.collected = true;
                this.collectedPickups++;
                if (Game.Audio && typeof Game.Audio.playPickupAmmo === 'function') {
                  Game.Audio.playPickupAmmo();
                }
                if (Game.HUD && typeof Game.HUD.pushMessage === 'function') {
                  Game.HUD.pushMessage('+ ' + gained + ' 发弹药', '#f5c94c');
                }
              }
            }
          }
        }
      }

      // 2. Enemy AI update
      const enemies = this.enemies;
      const raycaster = Game.Raycaster;

      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (!e.alive) continue;

        e.animTimer += dt;
        e.attackTimer = Math.max(0, e.attackTimer - dt);

        if (e.state === 'hurt') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.stateTimer = 0;
            e.state = 'chase';
          }
          continue;
        }

        if (e.state === 'attack') {
          e.stateTimer -= dt;
          if (e.stateTimer <= 0) {
            e.stateTimer = 0;
            e.state = 'chase';
          }
        }

        const dx = player.x - e.x;
        const dy = player.y - e.y;
        const dist = Math.hypot(dx, dy);

        const hasLOS =
          dist <= e.detectRange &&
          Boolean(
            raycaster &&
              typeof raycaster.hasLineOfSight === 'function' &&
              raycaster.hasLineOfSight(e.x, e.y, player.x, player.y, worldMap)
          );

        if (hasLOS || dist <= 2.4) {
          e.alert = true;
        }

        if (!e.alert) {
          e.state = 'idle';
          continue;
        }

        // Attack logic
        if (player.alive && hasLOS && dist <= e.attackRange && e.attackTimer <= 0) {
          e.state = 'attack';
          e.stateTimer = 0.28;
          e.attackTimer = e.attackCooldown;
          player.takeDamage(e.damage);

          if (Game.Audio && typeof Game.Audio.playEnemyAttack === 'function') {
            Game.Audio.playEnemyAttack();
          }
          if (Game.Audio && typeof Game.Audio.playPlayerHurt === 'function') {
            Game.Audio.playPlayerHurt();
          }
          if (
            player.hp > 0 &&
            player.hp <= 25 &&
            Game.HUD &&
            typeof Game.HUD.pushMessage === 'function'
          ) {
            Game.HUD.pushMessage('生命危急！寻找医疗包！', '#ff4d5e');
          }
          continue;
        }

        // Movement toward player (wall sliding + obstacle avoidance + soft separation)
        if (e.state !== 'attack' && dist > MIN_STANDOFF_DIST) {
          e.state = 'chase';

          const ux = dx / dist;
          const uy = dy / dist;
          let mx = ux;
          let my = uy;

          // Soft separation from other alive enemies so they spread instead of stacking
          for (let j = 0; j < enemies.length; j++) {
            if (j === i) continue;
            const other = enemies[j];
            if (!other.alive) continue;

            const sx = e.x - other.x;
            const sy = e.y - other.y;
            const sDist = Math.hypot(sx, sy);

            if (sDist > 0.0001 && sDist < SEPARATION_RANGE) {
              const push = ((SEPARATION_RANGE - sDist) / SEPARATION_RANGE) * SEPARATION_WEIGHT;
              mx += (sx / sDist) * push;
              my += (sy / sDist) * push;
            } else if (sDist <= 0.0001) {
              mx += e.strafeSign * 0.5;
              my += -e.strafeSign * 0.5;
            }
          }

          const mLen = Math.hypot(mx, my);
          if (mLen > 0.0001) {
            mx /= mLen;
            my /= mLen;
          } else {
            mx = ux;
            my = uy;
          }

          const moveDist = e.speed * dt;
          const maxSubStep = Math.max(0.05, e.radius * 0.5);
          const steps = Math.max(1, Math.ceil(moveDist / maxSubStep));
          const subDist = moveDist / steps;
          const stepX = mx * subDist;
          const stepY = my * subDist;

          for (let s = 0; s < steps; s++) {
            let movedX = false;
            let movedY = false;

            const nx = e.x + stepX;
            if (Math.abs(stepX) > 1e-7 && canOccupy(nx, e.y, e.radius, player, worldMap)) {
              e.x = nx;
              movedX = true;
            }

            const ny = e.y + stepY;
            if (Math.abs(stepY) > 1e-7 && canOccupy(e.x, ny, e.radius, player, worldMap)) {
              e.y = ny;
              movedY = true;
            }

            // Corner detour: slide perpendicularly when blocked on both axes
            if (!movedX && !movedY) {
              const detourX = -uy * e.strafeSign * subDist;
              const detourY = ux * e.strafeSign * subDist;
              const dnx = e.x + detourX;
              const dny = e.y + detourY;
              let detoured = false;

              if (Math.abs(detourX) > 1e-7 && canOccupy(dnx, e.y, e.radius, player, worldMap)) {
                e.x = dnx;
                detoured = true;
              }
              if (Math.abs(detourY) > 1e-7 && canOccupy(e.x, dny, e.radius, player, worldMap)) {
                e.y = dny;
                detoured = true;
              }

              if (!detoured) {
                e.strafeSign = -e.strafeSign;
                break;
              }
            }
          }
        }
      }
    },

    getSpriteKey: function getSpriteKey(enemy) {
      const prefix = enemy && enemy.type === 'demon' ? 'demon' : 'guard';
      if (!enemy || !enemy.alive || enemy.state === 'dead') {
        return prefix + '_dead';
      }
      if (enemy.state === 'hurt') {
        return prefix + '_hurt';
      }
      if (enemy.state === 'attack') {
        return prefix + '_attack';
      }
      if (enemy.state === 'chase') {
        return prefix + (Math.floor((enemy.animTimer || 0) * 5.2) % 2 === 0 ? '_walk1' : '_walk2');
      }
      return prefix + '_walk1';
    },

    damageEnemy: function damageEnemy(enemy, amount, player) {
      if (!enemy || !enemy.alive || !Number.isFinite(amount) || amount <= 0) {
        return { hit: false, killed: false, scoreAwarded: 0 };
      }

      enemy.hp -= amount;
      enemy.alert = true;

      if (enemy.hp <= 0) {
        enemy.hp = 0;
        enemy.alive = false;
        enemy.state = 'dead';
        enemy.stateTimer = 0;

        if (player) {
          player.kills += 1;
          player.score += enemy.score;
        }
        if (Game.Audio && typeof Game.Audio.playEnemyDeath === 'function') {
          Game.Audio.playEnemyDeath();
        }
        const label = enemy.type === 'demon' ? '重装恶魔' : '地牢卫兵';
        if (Game.HUD && typeof Game.HUD.pushMessage === 'function') {
          Game.HUD.pushMessage('击杀 ' + label + ' +' + enemy.score, '#ff9f43');
        }
        return { hit: true, killed: true, scoreAwarded: enemy.score };
      }

      enemy.state = 'hurt';
      enemy.stateTimer = 0.16;

      const bonus = (Game.Config && Game.Config.HIT_SCORE_BONUS) || 10;
      if (player) {
        player.score += bonus;
      }
      if (Game.Audio && typeof Game.Audio.playEnemyHit === 'function') {
        Game.Audio.playEnemyHit();
      }
      return { hit: true, killed: false, scoreAwarded: bonus };
    },

    findShotTarget: function findShotTarget(player, map, spreadRad) {
      const worldMap = map || Game.Map;
      const raycaster = Game.Raycaster;
      if (!player || !worldMap || !raycaster) {
        return null;
      }

      const spread =
        typeof spreadRad === 'number' && spreadRad > 0
          ? spreadRad
          : (Game.Config && Game.Config.WEAPON_SPREAD_RAD) || 0.065;

      let best = null;
      let bestDist = Infinity;

      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.alive) continue;

        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.05 || dist >= bestDist) continue;

        // Project onto player's forward (dirX, dirY) and right (-dirY, dirX) axes
        const fwd = dx * player.dirX + dy * player.dirY;
        if (fwd <= 0.1) continue;

        const right = dx * -player.dirY + dy * player.dirX;
        const angleErr = Math.abs(Math.atan2(right, fwd));
        if (angleErr > spread && Math.abs(right) > e.radius * 0.92) {
          continue;
        }

        // Critical wall occlusion check: cannot shoot enemies behind walls
        const wallHit = raycaster.castRay(player.x, player.y, dx / dist, dy / dist, worldMap, 64);
        if (wallHit && wallHit.hit && wallHit.dist < dist - 0.08) {
          continue;
        }

        bestDist = dist;
        best = { enemy: e, dist: dist };
      }

      return best;
    },

    getRenderList: function getRenderList(map, time) {
      const worldMap = map || Game.Map;
      const t = Number.isFinite(time) ? time : 0;
      const list = [];

      // Enemies (both alive and dead corpses)
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        list.push({
          id: e.id,
          kind: 'enemy',
          x: e.x,
          y: e.y,
          spriteKey: this.getSpriteKey(e),
          scale: e.type === 'demon' ? 1.08 : 0.96,
          vShift: 0,
          alive: e.alive,
          glow: false
        });
      }

      // Active uncollected pickups
      for (let i = 0; i < this.pickups.length; i++) {
        const p = this.pickups[i];
        if (p.collected) continue;
        list.push({
          id: p.id,
          kind: 'pickup',
          x: p.x,
          y: p.y,
          spriteKey: p.type,
          scale: 0.62,
          vShift: Math.sin(t * 3.4 + p.bobPhase) * 6,
          alive: true,
          glow: false
        });
      }

      // Floating Exit Beacon
      if (worldMap && worldMap.exitPos) {
        list.push({
          id: 'exit_beacon',
          kind: 'beacon',
          x: worldMap.exitPos.x - 0.15,
          y: worldMap.exitPos.y,
          spriteKey: 'exit_beacon',
          scale: 0.72,
          vShift: -24 + Math.sin(t * 4.2) * 10,
          alive: true,
          glow: true
        });
      }

      return list;
    }
  };

  Game.Entities = Entities;
})(window);
