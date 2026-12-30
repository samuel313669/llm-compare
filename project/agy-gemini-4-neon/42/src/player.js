(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  const TWO_PI = Math.PI * 2;
  const FLUSH_EPS = 0.0005;
  const SPRINT_MULTIPLIER = 1.28;

  const TRACKED_KEYS = {
    KeyW: true,
    KeyS: true,
    KeyA: true,
    KeyD: true,
    ArrowUp: true,
    ArrowDown: true,
    ArrowLeft: true,
    ArrowRight: true,
    KeyQ: true,
    KeyE: true,
    ShiftLeft: true,
    ShiftRight: true
  };

  const PREVENT_DEFAULT_KEYS = {
    ArrowUp: true,
    ArrowDown: true,
    ArrowLeft: true,
    ArrowRight: true,
    Space: true
  };

  function normalizeAngle(angle) {
    let a = (angle + Math.PI) % TWO_PI;
    if (a < 0) a += TWO_PI;
    return a - Math.PI;
  }

  function clamp(v, lo, hi) {
    if (typeof Game.clamp === 'function') {
      return Game.clamp(v, lo, hi);
    }
    return v < lo ? lo : v > hi ? hi : v;
  }

  function createInitialKeys() {
    const keys = {};
    const codes = Object.keys(TRACKED_KEYS);
    for (let i = 0; i < codes.length; i++) {
      keys[codes[i]] = false;
    }
    return keys;
  }

  const Player = {
    // Spatial pose & camera basis
    x: 2.5,
    y: 2.5,
    angle: 0,
    dirX: 1,
    dirY: 0,
    planeX: 0,
    planeY: 0.66,
    radius: 0.22,

    // Gameplay stats
    hp: 100,
    maxHp: 100,
    ammo: 24,
    maxAmmo: 99,
    score: 0,
    kills: 0,
    alive: true,

    // Camera / weapon bobbing
    bobPhase: 0,
    bobOffset: 0,
    walkAmount: 0,

    // Screen feedback flashes
    hurtFlash: 0,
    pickupFlash: 0,
    pickupFlashColor: '#2de68b',

    // Input & physics state
    pointerLocked: false,
    keys: createInitialKeys(),
    lastMoveResult: {
      movedX: 0,
      movedY: 0,
      blockedX: false,
      blockedY: false
    },

    // Internal references
    _canvas: null,
    _listenersBound: false,

    init: function init(canvas) {
      this._canvas = canvas || null;
      this.reset();
      this.pointerLocked = Boolean(
        this._canvas &&
          typeof document !== 'undefined' &&
          document.pointerLockElement === this._canvas
      );

      if (!this._listenersBound && typeof global.addEventListener === 'function') {
        global.addEventListener('keydown', onKeyDown);
        global.addEventListener('keyup', onKeyUp);
        global.addEventListener('blur', onWindowBlur);

        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('pointerlockchange', onPointerLockChange);
          document.addEventListener('mousemove', onMouseMove);
        }

        this._listenersBound = true;
      }
    },

    requestPointerLock: function requestPointerLock() {
      const canvas = this._canvas;
      if (!canvas || typeof canvas.requestPointerLock !== 'function') {
        return;
      }
      if (typeof document !== 'undefined' && document.pointerLockElement === canvas) {
        this.pointerLocked = true;
        return;
      }
      try {
        const result = canvas.requestPointerLock();
        if (result && typeof result.catch === 'function') {
          result.catch(function () {
            // Safely ignore rejected pointer lock promises (e.g. missing user gesture)
          });
        }
      } catch (_err) {
        // Safely ignore synchronous pointer lock errors
      }
    },

    exitPointerLock: function exitPointerLock() {
      if (
        typeof document === 'undefined' ||
        !document.pointerLockElement ||
        typeof document.exitPointerLock !== 'function'
      ) {
        return;
      }
      try {
        const result = document.exitPointerLock();
        if (result && typeof result.catch === 'function') {
          result.catch(function () {
            // Safely ignore rejected exitPointerLock promises
          });
        }
      } catch (_err) {
        // Safely ignore synchronous exitPointerLock errors
      }
    },

    clearKeys: function clearKeys() {
      const keys = this.keys;
      for (const code in keys) {
        if (Object.prototype.hasOwnProperty.call(keys, code)) {
          keys[code] = false;
        }
      }
    },

    reset: function reset() {
      const cfg = Game.Config || {};
      const spawn = (Game.Map && Game.Map.playerSpawn) || { x: 2.5, y: 2.5, angle: 0 };

      this.radius = cfg.PLAYER_RADIUS !== undefined ? cfg.PLAYER_RADIUS : 0.22;
      this.setPose(spawn.x, spawn.y, spawn.angle || 0);

      this.maxHp = cfg.PLAYER_MAX_HP !== undefined ? cfg.PLAYER_MAX_HP : 100;
      this.hp = this.maxHp;
      this.maxAmmo = cfg.MAX_AMMO !== undefined ? cfg.MAX_AMMO : 99;
      this.ammo = cfg.START_AMMO !== undefined ? cfg.START_AMMO : 24;
      this.score = 0;
      this.kills = 0;
      this.alive = true;

      this.clearKeys();
      this.bobPhase = 0;
      this.bobOffset = 0;
      this.walkAmount = 0;
      this.hurtFlash = 0;
      this.pickupFlash = 0;
      this.pickupFlashColor = '#2de68b';
      this.lastMoveResult = {
        movedX: 0,
        movedY: 0,
        blockedX: false,
        blockedY: false
      };
    },

    setPose: function setPose(x, y, angle) {
      const cfg = Game.Config || {};
      const fovPlane = cfg.FOV_PLANE !== undefined ? cfg.FOV_PLANE : 0.66;

      this.x = x;
      this.y = y;
      this.angle = normalizeAngle(Number.isFinite(angle) ? angle : 0);

      // Coordinate convention:
      // dir = (cos(angle), sin(angle))
      // screen right = (-dirY, dirX), plane = screen right * FOV_PLANE
      this.dirX = Math.cos(this.angle);
      this.dirY = Math.sin(this.angle);
      this.planeX = -this.dirY * fovPlane + 0;
      this.planeY = this.dirX * fovPlane + 0;
    },

    rotate: function rotate(deltaAngle) {
      if (!Number.isFinite(deltaAngle) || deltaAngle === 0) {
        return;
      }
      this.setPose(this.x, this.y, this.angle + deltaAngle);
    },

    handleMouseTurn: function handleMouseTurn(movementX) {
      if (!Number.isFinite(movementX) || movementX === 0) {
        return;
      }
      const cfg = Game.Config || {};
      const sens = cfg.MOUSE_SENSITIVITY !== undefined ? cfg.MOUSE_SENSITIVITY : 0.0024;
      this.rotate(movementX * sens);
    },

    tryMove: function tryMove(dx, dy, map) {
      const worldMap = map || Game.Map;
      const dist = Math.hypot(dx, dy);

      if (!Number.isFinite(dist) || dist === 0 || !worldMap) {
        this.lastMoveResult = {
          movedX: 0,
          movedY: 0,
          blockedX: false,
          blockedY: false
        };
        return this.lastMoveResult;
      }

      const r = this.radius;
      const startX = this.x;
      const startY = this.y;
      const maxStep = Math.max(0.01, r * 0.45);
      const steps = Math.max(1, Math.ceil(dist / maxStep));
      const sx = dx / steps;
      const sy = dy / steps;

      let blockedX = false;
      let blockedY = false;

      for (let i = 0; i < steps; i++) {
        const prevX = this.x;
        const prevY = this.y;

        // Axis-separated X step with gentle flush clamping toward wall face
        if (sx !== 0) {
          const nx = this.x + sx;
          if (!worldMap.isCircleBlocked(nx, this.y, r)) {
            this.x = nx;
          } else {
            blockedX = true;
            const clampedX =
              sx > 0
                ? Math.floor(nx + r) - r - FLUSH_EPS
                : Math.ceil(nx - r) + r + FLUSH_EPS;
            const movesIntendedX =
              sx > 0
                ? clampedX > this.x && clampedX <= nx
                : clampedX < this.x && clampedX >= nx;
            if (movesIntendedX && !worldMap.isCircleBlocked(clampedX, this.y, r)) {
              this.x = clampedX;
            }
          }
        }

        // Axis-separated Y step with gentle flush clamping toward wall face
        if (sy !== 0) {
          const ny = this.y + sy;
          if (!worldMap.isCircleBlocked(this.x, ny, r)) {
            this.y = ny;
          } else {
            blockedY = true;
            const clampedY =
              sy > 0
                ? Math.floor(ny + r) - r - FLUSH_EPS
                : Math.ceil(ny - r) + r + FLUSH_EPS;
            const movesIntendedY =
              sy > 0
                ? clampedY > this.y && clampedY <= ny
                : clampedY < this.y && clampedY >= ny;
            if (movesIntendedY && !worldMap.isCircleBlocked(this.x, clampedY, r)) {
              this.y = clampedY;
            }
          }
        }

        // If neither axis could advance this substep, remaining identical substeps cannot either
        if (this.x === prevX && this.y === prevY) {
          break;
        }
      }

      this.lastMoveResult = {
        movedX: this.x - startX,
        movedY: this.y - startY,
        blockedX: blockedX,
        blockedY: blockedY
      };
      return this.lastMoveResult;
    },

    update: function update(dt, map) {
      if (!Number.isFinite(dt) || dt <= 0) {
        return;
      }

      if (!this.alive) {
        this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.6);
        this.pickupFlash = Math.max(0, this.pickupFlash - dt * 2.8);
        return;
      }

      const cfg = Game.Config || {};
      const keys = this.keys;
      const moveSpeed = cfg.MOVE_SPEED !== undefined ? cfg.MOVE_SPEED : 3.4;
      const strafeSpeed = cfg.STRAFE_SPEED !== undefined ? cfg.STRAFE_SPEED : 2.8;
      const turnSpeed = cfg.TURN_SPEED !== undefined ? cfg.TURN_SPEED : 2.35;

      // Keyboard turning (+delta turns right, -delta turns left)
      const turnDir =
        (keys.ArrowRight || keys.KeyE ? 1 : 0) -
        (keys.ArrowLeft || keys.KeyQ ? 1 : 0);
      if (turnDir !== 0) {
        this.rotate(turnDir * turnSpeed * dt);
      }

      // Forward/backward + strafe movement
      const fwd =
        (keys.KeyW || keys.ArrowUp ? 1 : 0) -
        (keys.KeyS || keys.ArrowDown ? 1 : 0);
      const strafe =
        (keys.KeyD ? 1 : 0) -
        (keys.KeyA ? 1 : 0);

      const sprintMul = keys.ShiftLeft || keys.ShiftRight ? SPRINT_MULTIPLIER : 1.0;

      // Right vector is (-dirY, dirX)
      let vx = (this.dirX * fwd * moveSpeed + -this.dirY * strafe * strafeSpeed) * sprintMul;
      let vy = (this.dirY * fwd * moveSpeed + this.dirX * strafe * strafeSpeed) * sprintMul;

      // Prevent diagonal movement from exceeding max forward speed
      const maxSpeed = moveSpeed * sprintMul;
      const speed = Math.hypot(vx, vy);
      if (speed > maxSpeed && speed > 0) {
        const scale = maxSpeed / speed;
        vx *= scale;
        vy *= scale;
      }

      const res = this.tryMove(vx * dt, vy * dt, map || Game.Map);

      // Head & weapon bobbing driven by actual traversed speed
      const actualSpeed = Math.hypot(res.movedX, res.movedY) / Math.max(dt, 0.0001);
      const targetWalk = clamp(actualSpeed / moveSpeed, 0, 1);
      const walkLerp = Math.min(1, dt * 10);
      this.walkAmount += (targetWalk - this.walkAmount) * walkLerp;

      if (this.walkAmount > 0.05) {
        this.bobPhase = (this.bobPhase + dt * (8.5 + this.walkAmount * 3.5)) % TWO_PI;
        this.bobOffset = Math.sin(this.bobPhase) * 3.2 * this.walkAmount;
      } else {
        this.bobOffset += (0 - this.bobOffset) * Math.min(1, dt * 12);
        if (Math.abs(this.bobOffset) < 0.01) {
          this.bobOffset = 0;
        }
      }

      // Decay screen feedback flashes
      this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.6);
      this.pickupFlash = Math.max(0, this.pickupFlash - dt * 2.8);
    },

    takeDamage: function takeDamage(amount) {
      if (!this.alive || !Number.isFinite(amount) || amount <= 0) {
        return this.hp;
      }
      this.hp = Math.max(0, this.hp - amount);
      this.hurtFlash = 1.0;
      if (this.hp <= 0) {
        this.hp = 0;
        this.alive = false;
      }
      return this.hp;
    },

    heal: function heal(amount) {
      if (!this.alive || !Number.isFinite(amount) || amount <= 0 || this.hp >= this.maxHp) {
        return 0;
      }
      const prevHp = this.hp;
      this.hp = Math.min(this.maxHp, this.hp + amount);
      const healed = this.hp - prevHp;
      if (healed > 0) {
        this.pickupFlash = 0.75;
        this.pickupFlashColor = '#2de68b';
      }
      return healed;
    },

    addAmmo: function addAmmo(amount) {
      if (!Number.isFinite(amount) || amount <= 0 || this.ammo >= this.maxAmmo) {
        return 0;
      }
      const prevAmmo = this.ammo;
      this.ammo = Math.min(this.maxAmmo, this.ammo + amount);
      const added = this.ammo - prevAmmo;
      if (added > 0) {
        this.pickupFlash = 0.75;
        this.pickupFlashColor = '#f2c14e';
      }
      return added;
    }
  };

  function onKeyDown(e) {
    if (PREVENT_DEFAULT_KEYS[e.code]) {
      e.preventDefault();
    }
    if (TRACKED_KEYS[e.code]) {
      Player.keys[e.code] = true;
    }
  }

  function onKeyUp(e) {
    if (TRACKED_KEYS[e.code]) {
      Player.keys[e.code] = false;
    }
  }

  function onWindowBlur() {
    Player.clearKeys();
  }

  function onPointerLockChange() {
    Player.pointerLocked = Boolean(
      Player._canvas &&
        typeof document !== 'undefined' &&
        document.pointerLockElement === Player._canvas
    );
  }

  function onMouseMove(e) {
    if (Player.pointerLocked && (!Game.App || Game.App.state === 'playing')) {
      Player.handleMouseTurn(e.movementX || 0);
    }
  }

  // Initialize default pose/stats cleanly at load time
  Player.reset();

  Game.Player = Player;
})(window);
