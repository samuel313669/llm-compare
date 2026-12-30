import { TOWER_DEFS, ITEM_DEFS } from './data/defs.js';
import { MAPS, getMapById } from './data/maps.js';
import { getDemoConfig } from './data/demos.js';
import { GameSimulation } from './engine/simulation.js';
import { DemoRunner } from './engine/demoRunner.js';
import { GameRenderer } from './render/renderer.js';
import { AudioEngine } from './audio/audioEngine.js';
import { UIManager } from './ui/uiManager.js';

class CyberRouteTDApp {
  constructor() {
    this.webglCanvas = document.getElementById('webgl-canvas');
    this.overlayCanvas = document.getElementById('hud-overlay-canvas');

    this.renderer = new GameRenderer(this.webglCanvas, this.overlayCanvas);
    this.audio = new AudioEngine();
    this.demoRunner = new DemoRunner(this);
    this.ui = new UIManager(this);

    this.mode = 'title'; // 'title' | 'battle' | 'demo'
    this.currentMap = MAPS[0];
    this.sim = null;
    this.selection = null; // { kind: 'tower'|'enemy'|'tile', id?, x?, z? }
    this.interaction = {
      mode: 'idle', // 'idle' | 'place_tower' | 'choose_dir' | 'use_item'
      towerType: null,
      itemId: null,
      hoverTile: null,
      facingDir: 2,
      isDragging: false,
      lastPreview: null,
    };

    // Camera pointer state (Blender controls: MMB orbit, Shift+MMB pan, Wheel zoom)
    this.camDrag = {
      active: false,
      pan: false,
      lastX: 0,
      lastY: 0,
    };

    // Export mode state (§2.15)
    this.exportMode = false;
    this.exportFps = 30;
    this.exportLastFrame = -1;
    this.exportCurrentTime = 0;

    this._lastWallTime = performance.now();
    this._reportShown = false;

    this._bindInput();
    this._setupVideoExportAPI();
    this._loadTitleBackdrop();

    requestAnimationFrame((now) => this._loop(now));
  }

  // =========================================================================
  // LIFECYCLE: TITLE / BATTLE / DEMO
  // =========================================================================

  _loadTitleBackdrop() {
    this.mode = 'title';
    this.demoRunner.stop();
    this.cancelInteraction();
    this.selection = null;
    this.currentMap = MAPS[0];
    this.sim = new GameSimulation(this.currentMap, { isDemo: true, skipPrep: false });
    this.renderer.loadMap(this.currentMap);
    this.ui.showTitleScreen();
  }

  startMap(mapId) {
    this.demoRunner.stop();
    this.cancelInteraction();
    this.selection = null;
    this._reportShown = false;
    this.mode = 'battle';
    this.currentMap = getMapById(mapId);
    this.sim = new GameSimulation(this.currentMap, { seed: 2026072 + this.currentMap.index * 997 });
    this.renderer.loadMap(this.currentMap);
    this.audio.setMap(this.currentMap.id);
    this.ui.showBattleScreen(this.currentMap, false);
    this.sim.pushLog('info', `守护进程已接入「${this.currentMap.name}」，准备迎接第 1 波威胁`);
  }

  restartCurrentMap() {
    this.startMap(this.currentMap.id);
  }

  returnToLevelSelect() {
    this._loadTitleBackdrop();
  }

  startDemo(runId, forExport = false) {
    const cfg = getDemoConfig(runId);
    this.cancelInteraction();
    this.selection = null;
    this._reportShown = false;
    this.mode = 'demo';
    this.currentMap = getMapById(cfg.mapId);
    this.sim = new GameSimulation(this.currentMap, { seed: cfg.seed, isDemo: true, skipPrep: true });
    this.renderer.loadMap(this.currentMap);
    if (!forExport) {
      this.audio.setMap(this.currentMap.id);
    }
    this.ui.showBattleScreen(this.currentMap, true);
    cfg.setup(this.sim);
    // Clear initial setup logs & events so frame 0 starts visually clean
    this.sim.consumeEvents();
    this.sim.eventLog = [];
    this.sim.activeAlerts = [];
    this.sim.pushLog('info', `实战演练接入：「${cfg.title}」态势监控已就绪`);
    this.demoRunner.start(runId);
    this.ui.updateBattleHUD(this.sim, this.interaction, this.selection, this.demoRunner);
    this.renderer.renderFrame(this.sim, 0, this.interaction, this.selection);
  }

  exitDemo() {
    this.demoRunner.stop();
    this.returnToLevelSelect();
  }

  togglePause() {
    if (!this.sim || this.mode === 'title') return;
    this.sim.paused = !this.sim.paused;
  }

  setSpeed(spd) {
    if (!this.sim) return;
    this.sim.speed = spd;
  }

  // =========================================================================
  // INTERACTION STATE MACHINE (Towers, Facing, Items, Selection)
  // =========================================================================

  selectEntity(sel) {
    this.selection = sel;
  }

  cancelInteraction() {
    this.interaction.mode = 'idle';
    this.interaction.towerType = null;
    this.interaction.itemId = null;
    this.interaction.hoverTile = null;
    this.interaction.isDragging = false;
    this.interaction.lastPreview = null;
  }

  beginTowerPlacement(towerType, isDragging = false) {
    this.cancelInteraction();
    this.selection = null;
    this.interaction.mode = 'place_tower';
    this.interaction.towerType = towerType;
    this.interaction.isDragging = isDragging;
    this.interaction.facingDir = 2;
  }

  updatePlacementHover(x, z) {
    if (this.interaction.mode !== 'place_tower' || !this.sim) return;
    this.interaction.hoverTile = { x, z };
    this.interaction.lastPreview = this.sim.previewTowerDeploy(this.interaction.towerType, x, z);
  }

  confirmTowerPlacement(towerType, x, z, dir = 2) {
    if (!this.sim) return;
    const def = TOWER_DEFS[towerType];
    if (def?.directional && this.interaction.mode === 'place_tower') {
      const check = this.sim.previewTowerDeploy(towerType, x, z);
      if (!check.valid) {
        this.sim.deployTower(towerType, x, z, dir); // triggers rejection event & alert
        this.cancelInteraction();
        return;
      }
      // Enter facing selection mode before committing!
      this.interaction.mode = 'choose_dir';
      this.interaction.hoverTile = { x, z };
      this.interaction.lastPreview = check;
      this.interaction.isDragging = false;
      this.interaction.facingDir = dir;
      return;
    }

    const deployed = this.sim.deployTower(towerType, x, z, dir);
    if (deployed) {
      this.audio.playUI('deploy');
      if (!this.demoRunner.active) this.selectEntity({ kind: 'tower', id: deployed.id });
    }
    this.cancelInteraction();
  }

  confirmDirectionalTower(dir) {
    if (this.interaction.mode !== 'choose_dir' || !this.interaction.hoverTile || !this.sim) return;
    const { x, z } = this.interaction.hoverTile;
    const deployed = this.sim.deployTower(this.interaction.towerType, x, z, dir);
    if (deployed) {
      this.audio.playUI('deploy');
      this.selectEntity({ kind: 'tower', id: deployed.id });
    }
    this.cancelInteraction();
  }

  beginItemTargeting(itemId) {
    if (this.interaction.mode === 'use_item' && this.interaction.itemId === itemId) {
      this.cancelInteraction();
      return;
    }
    this.cancelInteraction();
    this.selection = null;
    this.interaction.mode = 'use_item';
    this.interaction.itemId = itemId;
  }

  updateItemHover(itemId, x, z) {
    if (this.interaction.mode !== 'use_item' || !this.sim) return;
    this.interaction.hoverTile = { x, z };
    this.interaction.lastPreview = this.sim.previewItemUse(itemId, x, z);
  }

  confirmItemUse(itemId, x, z) {
    if (!this.sim) return;
    const ok = this.sim.useItem(itemId, x, z);
    if (ok) this.audio.playUI('deploy');
    this.cancelInteraction();
  }

  // =========================================================================
  // INPUT BINDINGS (Blender Camera + Left-Click Selection / Drag-Drop)
  // =========================================================================

  _bindInput() {
    window.addEventListener('resize', () => this.renderer.resize());

    // Unlock Web Audio on first user interaction (§4.3)
    const unlockOnce = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    // Prevent browser middle-click auto-scroll and right-click context menu on canvas
    this.webglCanvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('auxclick', (e) => {
      if (e.button === 1) e.preventDefault();
    });

    // Pointer down on 3D Canvas
    this.webglCanvas.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'battle') return;

      // Middle Mouse Button: Blender Orbit or Shift+MMB Pan (§2.10.1)
      if (e.button === 1) {
        e.preventDefault();
        this.camDrag.active = true;
        this.camDrag.pan = e.shiftKey;
        this.camDrag.lastX = e.clientX;
        this.camDrag.lastY = e.clientY;
        return;
      }

      // Right Mouse Button: Cancel current placement/item/facing
      if (e.button === 2) {
        this.cancelInteraction();
        return;
      }

      // Left Mouse Button: Selection or Placement Confirm
      if (e.button === 0) {
        const hit = this.renderer.pickTileFromClient(e.clientX, e.clientY, this.currentMap);
        if (this.interaction.mode === 'choose_dir') {
          this.confirmDirectionalTower(this.interaction.facingDir);
          return;
        }
        if (this.interaction.mode === 'place_tower' && hit) {
          this.confirmTowerPlacement(this.interaction.towerType, hit.x, hit.z, this.interaction.facingDir);
          return;
        }
        if (this.interaction.mode === 'use_item' && hit) {
          this.confirmItemUse(this.interaction.itemId, hit.x, hit.z);
          return;
        }

        // Idle left-click: pick Enemy -> Tower -> Tile/Node
        const worldPt = this.renderer.pickWorldPoint(e.clientX, e.clientY);
        if (worldPt && this.sim) {
          let bestEnemy = null;
          let bestD = 0.72;
          for (const en of this.sim.enemies) {
            if (en.dead) continue;
            const d = Math.hypot(en.x - worldPt.x, en.z - worldPt.z);
            if (d < bestD) {
              bestD = d;
              bestEnemy = en;
            }
          }
          if (bestEnemy) {
            this.audio.playUI('click');
            this.selectEntity({ kind: 'enemy', id: bestEnemy.id });
            return;
          }
        }

        if (hit && this.sim) {
          const tower = this.sim.getTowerAt(hit.x, hit.z);
          if (tower) {
            this.audio.playUI('click');
            this.selectEntity({ kind: 'tower', id: tower.id });
          } else {
            this.audio.playUI('click');
            this.selectEntity({ kind: 'tile', x: hit.x, z: hit.z });
          }
        } else {
          this.selectEntity(null);
        }
      }
    });

    // Global Pointer Move (Camera Drag + Tower Drag-Drop Preview + Facing Angle)
    window.addEventListener('pointermove', (e) => {
      if (this.camDrag.active) {
        const dx = e.clientX - this.camDrag.lastX;
        const dy = e.clientY - this.camDrag.lastY;
        this.camDrag.lastX = e.clientX;
        this.camDrag.lastY = e.clientY;
        if (this.camDrag.pan || e.shiftKey) {
          this.renderer.panCamera(dx, dy);
        } else {
          this.renderer.orbitCamera(dx * 0.0065, dy * 0.0065);
        }
        return;
      }

      if (this.mode !== 'battle' || !this.sim) return;

      if (this.interaction.mode === 'place_tower') {
        const hit = this.renderer.pickTileFromClient(e.clientX, e.clientY, this.currentMap);
        if (hit) this.updatePlacementHover(hit.x, hit.z);
        else {
          this.interaction.hoverTile = null;
          this.interaction.lastPreview = null;
        }
      } else if (this.interaction.mode === 'use_item') {
        const hit = this.renderer.pickTileFromClient(e.clientX, e.clientY, this.currentMap);
        if (hit) this.updateItemHover(this.interaction.itemId, hit.x, hit.z);
        else {
          this.interaction.hoverTile = null;
          this.interaction.lastPreview = null;
        }
      } else if (this.interaction.mode === 'choose_dir' && this.interaction.hoverTile) {
        const pt = this.renderer.pickWorldPoint(e.clientX, e.clientY);
        if (pt) {
          const dx = pt.x - this.interaction.hoverTile.x;
          const dz = pt.z - this.interaction.hoverTile.z;
          if (Math.hypot(dx, dz) > 0.28) {
            if (Math.abs(dx) > Math.abs(dz)) {
              this.interaction.facingDir = dx > 0 ? 1 : 3; // E : W
            } else {
              this.interaction.facingDir = dz > 0 ? 2 : 0; // S : N
            }
          }
        }
      }
    });

    // Global Pointer Up (Completes Camera Drag OR Tower Drag-and-Drop!)
    window.addEventListener('pointerup', (e) => {
      if (e.button === 1 && this.camDrag.active) {
        this.camDrag.active = false;
        return;
      }
      if (e.button === 0 && this.interaction.mode === 'place_tower' && this.interaction.isDragging) {
        this.interaction.isDragging = false;
        // If user dragged onto a valid map tile (outside the dock), drop & confirm!
        if (!e.target.closest('#bottom-dock')) {
          const hit = this.renderer.pickTileFromClient(e.clientX, e.clientY, this.currentMap);
          if (hit) {
            this.confirmTowerPlacement(this.interaction.towerType, hit.x, hit.z, this.interaction.facingDir);
          } else {
            this.cancelInteraction();
          }
        }
        // If released back on the card itself, keep place_tower mode active as click-to-place!
      }
    });

    // Wheel Zoom (Blender style)
    this.webglCanvas.addEventListener('wheel', (e) => {
      if (this.mode !== 'battle') return;
      e.preventDefault();
      this.renderer.zoomCamera(e.deltaY);
    }, { passive: false });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (this.mode !== 'battle' && this.mode !== 'demo') return;
      if (e.key === 'Escape') {
        if (this.interaction.mode !== 'idle') {
          this.cancelInteraction();
        } else if (this.selection) {
          this.selectEntity(null);
        }
        return;
      }
      if (this.mode === 'demo') return;

      if (e.key === ' ') {
        e.preventDefault();
        this.togglePause();
      } else if (e.key === 'r' || e.key === 'R') {
        this.renderer.resetCamera();
      } else if (this.interaction.mode === 'choose_dir') {
        if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') this.interaction.facingDir = 0;
        else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') this.interaction.facingDir = 1;
        else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') this.interaction.facingDir = 2;
        else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') this.interaction.facingDir = 3;
        else if (e.key === 'Enter') this.confirmDirectionalTower(this.interaction.facingDir);
      }
    });
  }

  // =========================================================================
  // FIXED VIDEO EXPORT API (§2.15)
  // =========================================================================

  _setupVideoExportAPI() {
    const app = this;
    window.videoExport = {
      runs: ['demo-1', 'demo-2', 'demo-3'],

      async begin(runId, { fps = 30 } = {}) {
        const cfg = getDemoConfig(runId);
        app.exportMode = true;
        app.exportFps = Math.max(1, Number(fps) || 30);
        app.exportLastFrame = -1;
        app.exportCurrentTime = 0;
        app.audio.setExportSilent(true);
        app.renderer.resize();
        app.startDemo(runId, true);
        const frames = Math.max(1, Math.round(cfg.duration * app.exportFps));
        return { frames };
      },

      async frame(i) {
        if (!app.exportMode || !app.sim || !app.demoRunner.active) return;
        const targetT = i / app.exportFps;
        const dtTotal = Math.max(0, targetT - app.exportCurrentTime);

        // Deterministic sub-stepping (<= 1/60s) so output is 100% independent of fps or machine speed!
        if (dtTotal > 0) {
          const maxStep = 1 / 60;
          let rem = dtTotal;
          while (rem > 1e-7) {
            const sub = Math.min(rem, maxStep);
            app.demoRunner.step(sub);
            app.sim.step(sub);
            const evs = app.sim.consumeEvents();
            app.renderer.processEvents(evs);
            app.renderer.vfx?.step(sub);
            app.renderer.stepFloatingTexts(sub);
            rem -= sub;
          }
        }
        app.exportCurrentTime = targetT;
        app.exportLastFrame = i;

        // Synchronous DOM HUD + WebGL + 2D overlay render for exact frame i
        app.ui.updateBattleHUD(app.sim, app.interaction, app.selection, app.demoRunner);
        app.renderer.renderFrame(app.sim, 0, app.interaction, app.selection);

        // Ensure layout/paint commit without blocking in headless Chromium
        void document.body.offsetHeight;
        await new Promise((resolve) => {
          let done = false;
          const finish = () => {
            if (!done) {
              done = true;
              resolve();
            }
          };
          requestAnimationFrame(finish);
          setTimeout(finish, 32);
        });
      },

      end() {
        app.exportMode = false;
        app.exportLastFrame = -1;
        app.audio.setExportSilent(false);
        app.exitDemo();
      },
    };
  }

  // =========================================================================
  // REAL-TIME RENDER & SIMULATION LOOP
  // =========================================================================

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    if (this.exportMode) return; // Export mode exclusively drives stepping via videoExport.frame(i)

    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastWallTime) / 1000));
    this._lastWallTime = now;

    if (!this.sim) return;

    if (this.mode === 'title') {
      // Gentle living 3D camera showcase on Title screen
      this.sim.simTime += dt;
      this.renderer.setCameraState({
        target: [7.0, 0, 5.2],
        azimuth: Math.sin(this.sim.simTime * 0.14) * 0.42,
        polar: 0.72 + Math.sin(this.sim.simTime * 0.2) * 0.04,
        distance: 17.5,
      });
      this.renderer.renderFrame(this.sim, dt, this.interaction, null, true);
      return;
    }

    if (this.mode === 'demo') {
      if (!this.sim.paused) {
        const effDt = dt * this.sim.speed;
        this.demoRunner.step(effDt);
        this.sim.step(dt);
        const evs = this.sim.consumeEvents();
        this.renderer.processEvents(evs);
        this.audio.processEvents(evs);
        if (this.demoRunner.isFinished()) {
          // Hold final frame gently paused at end so player can admire or exit
          this.sim.paused = true;
        }
      }
      this.ui.updateBattleHUD(this.sim, this.interaction, this.selection, this.demoRunner);
      this.renderer.renderFrame(this.sim, this.sim.paused ? 0 : dt * this.sim.speed, this.interaction, this.selection);
      return;
    }

    // Normal Battle Mode
    if (!this.sim.paused && this.sim.status === 'playing') {
      this.sim.step(dt);
    }
    const evs = this.sim.consumeEvents();
    this.renderer.processEvents(evs);
    this.audio.processEvents(evs);

    this.ui.updateBattleHUD(this.sim, this.interaction, this.selection, null);
    this.renderer.renderFrame(this.sim, this.sim.paused ? 0 : dt * this.sim.speed, this.interaction, this.selection);

    if ((this.sim.status === 'victory' || this.sim.status === 'defeat') && !this._reportShown) {
      this._reportShown = true;
      this.ui.showIncidentReport(this.sim);
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__cyberTD = new CyberRouteTDApp();
});
