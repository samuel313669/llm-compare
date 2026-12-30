(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  const App = (Game.App = {
    canvas: null,
    ctx: null,
    offCanvas: null,
    offCtx: null,
    frameImageData: null,
    frameBuf32: null,
    state: 'title', // 'title' | 'playing' | 'paused' | 'victory' | 'gameover'
    camera: { x: 2.5, y: 2.5, angle: 0, dirX: 1, dirY: 0, planeX: 0, planeY: 0.66 },
    time: 0,
    runTime: 0,
    fps: 60,
    lastFrameMs: 0,
    avgRenderMs: 0,
    frameCount: 0,
    _lastTs: 0,
    _rafId: 0,
    _mouseDown: false,

    init() {
      this.canvas = document.getElementById('game-canvas');
      this.ctx = this.canvas.getContext('2d', { alpha: false });
      this.ctx.imageSmoothingEnabled = false;

      const rw = Game.Config.RENDER_W;
      const rh = Game.Config.RENDER_H;

      this.offCanvas = document.createElement('canvas');
      this.offCanvas.width = rw;
      this.offCanvas.height = rh;
      this.offCtx = this.offCanvas.getContext('2d', { alpha: false });
      this.frameImageData = this.offCtx.createImageData(rw, rh);
      this.frameBuf32 = new Uint32Array(this.frameImageData.data.buffer);

      if (Game.Textures && typeof Game.Textures.init === 'function') {
        Game.Textures.init();
      }
      Game.Raycaster.init(rw, rh);

      if (Game.Player && typeof Game.Player.init === 'function') {
        Game.Player.init(this.canvas);
      }

      // If Stage 3 HUD is loaded, boot on title screen; otherwise start directly in playing mode
      this.state = Game.HUD ? 'title' : 'playing';
      this.resetGameState();
      this._bindControls();

      // Expose clean runtime handle for debugging and automated testing
      global.__GAME__ = this;

      this.renderFrame();
      this._lastTs = performance.now();
      this._loop = this._loop.bind(this);
      this._rafId = requestAnimationFrame(this._loop);
    },

    resetGameState() {
      this.runTime = 0;
      if (Game.Player && typeof Game.Player.reset === 'function') {
        Game.Player.reset();
        this._syncCameraFromPlayer();
      } else {
        this.resetCameraToSpawn();
      }
      if (Game.Entities && typeof Game.Entities.reset === 'function') {
        Game.Entities.reset(Game.Map);
      }
      if (Game.Weapon && typeof Game.Weapon.reset === 'function') {
        Game.Weapon.reset();
      }
      if (Game.HUD && typeof Game.HUD.reset === 'function') {
        Game.HUD.reset();
        Game.HUD.pushMessage('任务目标：消灭敌人并寻找绿色 EXIT 出口！', '#7be495');
      }
    },

    startGame(requestLock) {
      if (Game.Audio) Game.Audio.unlock();
      if (this.state === 'victory' || this.state === 'gameover' || this.state === 'title') {
        this.resetGameState();
      }
      this.state = 'playing';
      if (requestLock && Game.Player) {
        Game.Player.requestPointerLock();
      }
    },

    restartGame(requestLock) {
      if (Game.Audio) Game.Audio.unlock();
      this.resetGameState();
      this.state = 'playing';
      if (requestLock && Game.Player) {
        Game.Player.requestPointerLock();
      }
    },

    togglePause() {
      if (this.state === 'playing') {
        this.state = 'paused';
        if (Game.Player) {
          Game.Player.keys = {};
          Game.Player.exitPointerLock();
        }
      } else if (this.state === 'paused') {
        this.state = 'playing';
      }
    },

    fireWeapon() {
      if (this.state !== 'playing') return { fired: false, reason: 'not_playing' };
      if (!Game.Weapon || !Game.Player) return { fired: false, reason: 'missing_module' };
      if (Game.Audio) Game.Audio.unlock();
      return Game.Weapon.tryFire(Game.Player, Game.Map, Game.Entities);
    },

    _bindControls() {
      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyM' && !e.repeat && Game.Minimap) {
          Game.Minimap.toggle();
          return;
        }
        if (e.code === 'KeyN' && !e.repeat && Game.Audio) {
          const muted = Game.Audio.toggleMute();
          if (Game.HUD) {
            Game.HUD.pushMessage(muted ? '音效已静音' : '音效已开启', '#74c0fc');
          }
          return;
        }
        if (e.code === 'KeyP' && !e.repeat) {
          if (this.state === 'playing' || this.state === 'paused') {
            this.togglePause();
          }
          return;
        }
        if (e.code === 'Escape' && !e.repeat) {
          if (this.state === 'playing' && !(Game.Player && Game.Player.pointerLocked)) {
            this.togglePause();
          } else if (this.state === 'paused') {
            this.togglePause();
          }
          return;
        }
        if (e.code === 'KeyR' && !e.repeat) {
          if (this.state === 'paused' || this.state === 'victory' || this.state === 'gameover') {
            this.restartGame(false);
          }
          return;
        }
        if (e.code === 'Enter' && !e.repeat) {
          if (this.state === 'title') {
            this.startGame(false);
          } else if (this.state === 'victory' || this.state === 'gameover') {
            this.restartGame(false);
          } else if (this.state === 'paused') {
            this.togglePause();
          }
          return;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          if (this.state === 'playing') {
            this.fireWeapon();
          } else if (this.state === 'title') {
            this.startGame(false);
          }
        }
      });

      this.canvas.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        if (Game.Audio) Game.Audio.unlock();

        if (this.state === 'title') {
          this.startGame(true);
          return;
        }
        if (this.state === 'paused') {
          this.state = 'playing';
          if (Game.Player) Game.Player.requestPointerLock();
          return;
        }
        if (this.state === 'victory' || this.state === 'gameover') {
          this.restartGame(true);
          return;
        }
        if (this.state === 'playing') {
          this._mouseDown = true;
          if (Game.Player && !Game.Player.pointerLocked) {
            Game.Player.requestPointerLock();
          }
          this.fireWeapon();
        }
      });

      window.addEventListener('mouseup', (e) => {
        if (e.button === 0) this._mouseDown = false;
      });
    },

    resetCameraToSpawn() {
      const spawn = Game.Map.playerSpawn;
      this.setCamera(spawn.x, spawn.y, spawn.angle || 0);
    },

    setCamera(x, y, angle) {
      if (Game.Player && typeof Game.Player.setPose === 'function') {
        Game.Player.setPose(x, y, angle);
        this._syncCameraFromPlayer();
        return;
      }
      const fov = Game.Config.FOV_PLANE;
      const dirX = Math.cos(angle);
      const dirY = Math.sin(angle);
      const planeX = -dirY * fov;
      const planeY = dirX * fov;
      this.camera.x = x;
      this.camera.y = y;
      this.camera.angle = angle;
      this.camera.dirX = dirX;
      this.camera.dirY = dirY;
      this.camera.planeX = planeX;
      this.camera.planeY = planeY;
    },

    _syncCameraFromPlayer() {
      const p = Game.Player;
      if (!p) return;
      this.camera.x = p.x;
      this.camera.y = p.y;
      this.camera.angle = p.angle;
      this.camera.dirX = p.dirX;
      this.camera.dirY = p.dirY;
      this.camera.planeX = p.planeX;
      this.camera.planeY = p.planeY;
    },

    step(dt) {
      const clampedDt = Math.min(Math.max(dt, 0), 0.05);
      this.time += clampedDt;

      if (this.state === 'playing') {
        this.runTime += clampedDt;

        if (Game.Player) {
          Game.Player.update(clampedDt, Game.Map);
          this._syncCameraFromPlayer();
        }

        if (Game.Weapon) {
          Game.Weapon.update(clampedDt);
          if (this._mouseDown && Game.Weapon.cooldown <= 0 && Game.Player && Game.Player.ammo > 0) {
            this.fireWeapon();
          }
        }

        if (Game.Entities && Game.Player) {
          Game.Entities.update(clampedDt, Game.Player, Game.Map);
        }

        if (Game.HUD) {
          Game.HUD.update(clampedDt);
        }

        // Check player defeat
        if (Game.Player && !Game.Player.alive) {
          this.state = 'gameover';
          this._mouseDown = false;
          Game.Player.exitPointerLock();
          if (Game.Audio) Game.Audio.playGameOver();
          return;
        }

        // Check EXIT door victory trigger
        if (Game.Player && Game.Map.isExitZone(Game.Player.x, Game.Player.y)) {
          this.state = 'victory';
          this._mouseDown = false;
          Game.Player.exitPointerLock();
          if (Game.Audio) Game.Audio.playVictory();
        }
      } else if (this.state === 'title') {
        // Gentle idle camera sway on title backdrop without moving player spawn
        if (Game.HUD) Game.HUD.update(clampedDt);
      }
    },

    renderFrame() {
      const t0 = performance.now();
      const cfg = Game.Config;

      if (Game.Player) {
        this._syncCameraFromPlayer();
      }

      const bobOffset = Game.Player ? Game.Player.bobOffset : 0;
      const muzzleFlash = Game.Weapon ? Game.Weapon.muzzleFlash : 0;

      // 1. Raycast ceiling, floor, and textured walls into 480x300 framebuffer + populate Z-Buffer
      Game.Raycaster.renderScene(
        this.frameBuf32,
        this.camera,
        Game.Map,
        Game.Textures,
        { time: this.time, muzzleFlash: muzzleFlash, bobOffset: bobOffset }
      );

      // 2. Render Z-Buffer depth-occluded 2D billboard sprites (enemies, pickups, exit beacon)
      if (Game.Sprites && Game.Entities) {
        const spriteList = Game.Entities.getRenderList(Game.Map, this.time);
        Game.Sprites.render(
          this.frameBuf32,
          Game.Raycaster.zBuffer,
          this.camera,
          spriteList,
          Game.Textures,
          { muzzleFlash: muzzleFlash, bobOffset: bobOffset }
        );
      }

      // 3. Blit crisp 480x300 pixel buffer onto display canvas viewport above HUD bar
      const hudH = Game.HUD ? Game.HUD.BAR_HEIGHT : 0;
      const viewH = cfg.DISPLAY_H - hudH;
      this.offCtx.putImageData(this.frameImageData, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.drawImage(this.offCanvas, 0, 0, cfg.DISPLAY_W, viewH);

      // 4. Draw bottom-center retro pixel weapon + muzzle flash + impact sparks
      if (Game.Weapon && Game.Player) {
        Game.Weapon.render(this.ctx, Game.Player, cfg.DISPLAY_W, cfg.DISPLAY_H, hudH);
      }

      // 5. Draw real-time transparent minimap in top-right corner
      if (Game.Minimap && Game.Player) {
        const enemies = Game.Entities ? Game.Entities.enemies : null;
        const pickups = Game.Entities ? Game.Entities.pickups : null;
        Game.Minimap.render(this.ctx, Game.Map, Game.Player, enemies, pickups, this.time);
      }

      // 6. Draw HUD status bar, crosshair, damage vignette, and state screens (title/pause/victory/gameover)
      if (Game.HUD && Game.Player) {
        Game.HUD.renderPlayingOverlay(this.ctx, Game.Player, Game.Weapon, Game.Entities, this);
        Game.HUD.renderScreenOverlay(this.ctx, this.state, Game.Player, Game.Entities, this);
      }

      const elapsed = performance.now() - t0;
      this.lastFrameMs = elapsed;
      this.frameCount++;
      this.avgRenderMs =
        this.frameCount === 1 ? elapsed : this.avgRenderMs * 0.9 + elapsed * 0.1;
    },

    _loop(ts) {
      const dt = (ts - this._lastTs) / 1000;
      this._lastTs = ts;
      if (dt > 0 && dt < 0.5) {
        this.fps = this.fps * 0.9 + (1 / dt) * 0.1;
      }
      this.step(dt);
      this.renderFrame();
      this._rafId = requestAnimationFrame(this._loop);
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => App.init());
  } else {
    App.init();
  }
})(window);
