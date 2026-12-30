/**
 * Main entry point wiring GameEngine, SceneRenderer, AudioSystem, HudManager, DemoController,
 * Blender-style camera input, drag-and-drop deployment, and deterministic window.videoExport.
 */
import { AudioSystem } from './audio.js';
import { TOWER_DEFS } from './data.js';
import { DEMO_DEFS, DEMO_ORDER, DemoController } from './demos.js';
import { GameEngine } from './engine.js';
import { projectPoint } from './gl/math.js';
import { SceneRenderer } from './gl/renderer.js';
import { MAP_ORDER } from './maps.js';
import { HudManager } from './ui/hud.js';

const FIXED_DT = 1 / 60;

class App {
  constructor() {
    this.audio = new AudioSystem();
    this.demos = new DemoController();
    this.engine = new GameEngine('enterprise', {
      onEvent: (ev) => this.audio.handleEvent(ev),
    });

    const glCanvas = document.querySelector('#gl-canvas');
    const ovCanvas = document.querySelector('#overlay-canvas');
    this.renderer = new SceneRenderer(glCanvas, ovCanvas);
    this.renderer.resetCamera(this.engine.map);

    this.hud = new HudManager({
      startMap: (id) => this.startMap(id),
      startDemo: (id) => this.startDemo(id),
      stopDemo: () => this.stopDemo(),
      restart: () => this.restart(),
      toMenu: () => this.toMenu(),
      nextMap: () => this.nextMap(),
      togglePause: () => this.togglePause(),
      setSpeed: (s) => this.setSpeed(s),
      resetCamera: () => {
        this.renderer.camOverride = null;
        this.renderer.resetCamera(this.engine.map);
      },
      selectTowerCard: (id) => this.selectTool('tower', id),
      selectItemCard: (id) => this.selectTool('item', id),
      startDragTool: (kind, id, ev) => this.beginDragTool(kind, id, ev),
      upgradeTower: (id, br) => {
        this.engine.upgradeTower(id, br);
        this.hud.lastRenderKey = '';
      },
      withdrawTower: (id) => {
        if (this.engine.withdrawTower(id)) this.hud.clearSelection();
      },
      triggerSkill: (id) => this.engine.triggerTowerSkill(id),
      callNextWave: () => this.engine.startNextWave(),
      audioAction: (act, ch, val) => this.handleAudioAction(act, ch, val),
    });

    this.mode = 'title'; // 'title' | 'play' | 'demo' | 'export'
    this.exporting = false;
    this.exportTime = 0;
    this.exportFps = 30;
    this.exportDemoId = null;

    this.activeTool = null; // { kind, id, facing }
    this.draggingFromDock = false;
    this.dragStarted = false;
    this.dragOrigin = { x: 0, y: 0 };
    this.pointer = { x: -1, y: -1 };
    this.hoverTile = null;
    this.camDrag = null; // { mode: 'orbit'|'pan', lastX, lastY }
    this.visualClock = 0;
    this.lastFrameTs = performance.now();
    this.simAccum = 0;
    this.reportShown = false;

    this.bindInput(ovCanvas);
    this.exposeVideoExport();
    this.exposeDebugState();

    window.addEventListener('resize', () => {
      this.renderer.resize();
      if (this.mode === 'title') this.renderer.resetCamera(this.engine.map);
    });

    // Unlock Web Audio on first user gesture
    const unlockOnce = () => {
      this.audio.unlock();
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });

    // Start title ambient scene loop
    this.populateTitleShowcase();
    this.hud.showTitleScreen();
    this.loop(performance.now());
  }

  populateTitleShowcase() {
    this.engine.loadMap('enterprise', 0x7712abcd);
    this.engine.placeTower('firewall', 5, 4, 0, { free: true, silent: true });
    this.engine.placeTower('interceptor', 5, 3, 1, { free: true, silent: true });
    this.engine.placeTower('sandbox', 6, 5, 0, { free: true, silent: true });
    this.engine.placeTower('repair', 6, 3, 0, { free: true, silent: true });
    this.engine.placeTower('gate', 4, 2, 0, { free: true, silent: true });
    this.engine.waveState = 'clearing';
    this.engine.waveIndex = 2;
    this.engine.toasts = [];
  }

  handleAudioAction(act, ch, val) {
    if (act === 'unlock') this.audio.unlock();
    else if (act === 'toggleMute') {
      this.audio.unlock();
      this.audio.toggleMute();
    } else if (act === 'setVolume') {
      this.audio.unlock();
      this.audio.setVolume(ch, val);
    }
  }

  startMap(mapId) {
    this.demos.stop(this.renderer);
    this.mode = 'play';
    this.reportShown = false;
    this.clearTool();
    this.hud.clearSelection();
    this.engine.loadMap(mapId, 0x42c0de19 + MAP_ORDER.indexOf(mapId) * 997);
    this.engine.toasts = [];
    this.renderer.resetCamera(this.engine.map);
    this.hud.showGameHud();
    this.hud.setDemoState(null);
    this.audio.startAmbience(mapId);
    this.hud.sync(this.engine, this.audio);
  }

  startDemo(demoId) {
    this.mode = 'demo';
    this.reportShown = false;
    this.clearTool();
    this.hud.showGameHud();
    this.demos.start(demoId, this.engine, this.renderer, this.hud);
    this.audio.startAmbience(DEMO_DEFS[demoId].mapId);
    this.hud.sync(this.engine, this.audio);
  }

  stopDemo() {
    this.demos.stop(this.renderer);
    this.toMenu();
  }

  restart() {
    if (this.mode === 'demo' && this.demos.activeId) {
      this.startDemo(this.demos.activeId);
    } else {
      this.startMap(this.engine.mapId);
    }
  }

  nextMap() {
    const idx = MAP_ORDER.indexOf(this.engine.mapId);
    if (idx >= 0 && idx < MAP_ORDER.length - 1) {
      this.startMap(MAP_ORDER[idx + 1]);
    } else {
      this.toMenu();
    }
  }

  toMenu() {
    this.demos.stop(this.renderer);
    this.clearTool();
    this.mode = 'title';
    this.reportShown = false;
    this.populateTitleShowcase();
    this.renderer.resetCamera(this.engine.map);
    this.hud.showTitleScreen();
  }

  togglePause() {
    if (this.mode === 'title') return;
    this.engine.paused = !this.engine.paused;
    this.hud.sync(this.engine, this.audio);
  }

  setSpeed(s) {
    this.engine.speed = s;
    this.hud.sync(this.engine, this.audio);
  }

  selectTool(kind, id) {
    if (this.activeTool && this.activeTool.kind === kind && this.activeTool.id === id) {
      this.clearTool();
      return;
    }
    this.activeTool = { kind, id, facing: 0 };
    this.hud.setActiveTool(this.activeTool);
  }

  beginDragTool(kind, id, ev) {
    if (this.mode !== 'play') return;
    this.draggingFromDock = true;
    this.dragStarted = false;
    this.dragOrigin = { x: ev.clientX, y: ev.clientY };
    this.activeTool = { kind, id, facing: this.activeTool?.kind === kind && this.activeTool?.id === id ? this.activeTool.facing : 0 };
    this.hud.setActiveTool(this.activeTool);
    this.pointer = { x: ev.clientX, y: ev.clientY };
    this.hoverTile = this.renderer.pickTile(ev.clientX, ev.clientY, this.engine);
  }

  clearTool() {
    this.activeTool = null;
    this.draggingFromDock = false;
    this.dragStarted = false;
    this.hud.setActiveTool(null);
  }

  computeCurrentPreview() {
    if (!this.activeTool || !this.hoverTile) return null;
    if (this.activeTool.kind === 'tower') {
      return this.engine.previewPlacement(this.activeTool.id, this.hoverTile.x, this.hoverTile.z, this.activeTool.facing);
    }
    return this.engine.previewItem(this.activeTool.id, this.hoverTile.x, this.hoverTile.z);
  }

  applyToolAt(tile) {
    if (!this.activeTool || !tile) return false;
    if (this.activeTool.kind === 'tower') {
      const tw = this.engine.placeTower(this.activeTool.id, tile.x, tile.z, this.activeTool.facing);
      if (tw) {
        this.clearTool();
        this.hud.selectTower(tw.id);
        return true;
      }
      return false;
    }
    const ok = this.engine.useItem(this.activeTool.id, tile.x, tile.z);
    if (ok) {
      this.clearTool();
      return true;
    }
    return false;
  }

  bindInput(surface) {
    surface.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.activeTool) this.clearTool();
    });

    surface.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'play') return;
      // Middle-button Blender-style orbit / Shift+middle pan
      if (e.button === 1) {
        e.preventDefault();
        this.camDrag = { mode: e.shiftKey ? 'pan' : 'orbit', lastX: e.clientX, lastY: e.clientY };
        surface.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button === 2) {
        this.clearTool();
        return;
      }
      if (e.button === 0) {
        this.pointer = { x: e.clientX, y: e.clientY };
        const picked = this.renderer.pickTile(e.clientX, e.clientY, this.engine);
        if (this.activeTool) {
          this.applyToolAt(picked);
          return;
        }
        // Try picking an enemy first (projected screen proximity), then tower, then tile
        let pickedEnemy = null;
        let bestED = 26;
        for (const en of this.engine.enemies) {
          if (en.dead || en.reached) continue;
          const p = projectPoint(en.x, en.y + 0.4, en.z, this.renderer.viewProj, this.renderer.width, this.renderer.height);
          if (!p) continue;
          const d = Math.hypot(p.x - e.clientX, p.y - e.clientY);
          if (d < bestED) { bestED = d; pickedEnemy = en; }
        }
        if (picked) {
          const tw = this.engine.getTowerAt(picked.x, picked.z);
          if (tw) {
            this.hud.selectTower(tw.id);
          } else if (pickedEnemy) {
            this.hud.selectEnemy(pickedEnemy.id);
          } else {
            this.hud.selectTile(picked.tile);
          }
        } else if (pickedEnemy) {
          this.hud.selectEnemy(pickedEnemy.id);
        } else {
          this.hud.clearSelection();
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      this.pointer = { x: e.clientX, y: e.clientY };
      if (this.camDrag) {
        const dx = e.clientX - this.camDrag.lastX;
        const dy = e.clientY - this.camDrag.lastY;
        this.camDrag.lastX = e.clientX;
        this.camDrag.lastY = e.clientY;
        const cam = this.renderer.cam;
        if (this.camDrag.mode === 'orbit') {
          cam.yaw -= dx * 0.0065;
          cam.pitch = Math.max(0.40, Math.min(1.38, cam.pitch + dy * 0.006));
        } else {
          const panSpeed = cam.dist * 0.0014;
          const cy = Math.cos(cam.yaw);
          const sy = Math.sin(cam.yaw);
          cam.target[0] -= (dx * cy + dy * sy) * panSpeed;
          cam.target[2] -= (-dx * sy + dy * cy) * panSpeed;
          cam.target[0] = Math.max(0, Math.min(this.engine.map.width - 1, cam.target[0]));
          cam.target[2] = Math.max(0, Math.min(this.engine.map.height - 1, cam.target[2]));
        }
        return;
      }

      if (this.mode === 'play') {
        if (this.draggingFromDock && Math.hypot(e.clientX - this.dragOrigin.x, e.clientY - this.dragOrigin.y) > 12) {
          this.dragStarted = true;
        }
        this.hoverTile = this.renderer.pickTile(e.clientX, e.clientY, this.engine);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (this.camDrag && e.button === 1) {
        this.camDrag = null;
        return;
      }
      if (this.draggingFromDock && e.button === 0) {
        if (this.dragStarted) {
          const picked = this.renderer.pickTile(e.clientX, e.clientY, this.engine);
          if (picked && e.clientY < window.innerHeight - 108) {
            this.applyToolAt(picked);
          }
        }
        this.draggingFromDock = false;
        this.dragStarted = false;
      }
    });

    surface.addEventListener('wheel', (e) => {
      if (this.mode !== 'play') return;
      e.preventDefault();
      this.renderer.cam.dist = Math.max(7.2, Math.min(25.5, this.renderer.cam.dist + e.deltaY * 0.012));
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (this.mode === 'title') return;
      const k = e.key.toLowerCase();
      if (k === 'escape') {
        if (this.activeTool) this.clearTool();
        else if (this.mode === 'demo') this.stopDemo();
      } else if (k === ' ') {
        e.preventDefault();
        this.togglePause();
      } else if (k === 'r' && this.activeTool?.kind === 'tower' && TOWER_DEFS[this.activeTool.id].directional) {
        this.activeTool.facing = (this.activeTool.facing + 1) % 4;
        this.hud.setActiveTool(this.activeTool);
      } else if (k === 'c' || k === 'home') {
        this.renderer.resetCamera(this.engine.map);
      } else if (['1', '2', '3', '4', '5', '6'].includes(k) && this.mode === 'play') {
        const order = ['firewall', 'honeypot', 'gate', 'interceptor', 'sandbox', 'repair'];
        this.selectTool('tower', order[Number(k) - 1]);
      } else if (k === 'q' && this.mode === 'play') {
        this.setSpeed(1);
      } else if (k === 'w' && this.mode === 'play') {
        this.setSpeed(2);
      } else if (k === 'e' && this.mode === 'play') {
        this.setSpeed(3);
      }
    });
  }

  /**
   * Required deterministic videoExport API (§2.15).
   */
  exposeVideoExport() {
    const app = this;
    window.videoExport = {
      runs: [...DEMO_ORDER],
      async begin(runId, { fps = 30 } = {}) {
        const def = DEMO_DEFS[runId];
        if (!def) throw new Error(`Unknown runId: ${runId}`);
        app.exporting = true;
        app.mode = 'export';
        app.exportDemoId = runId;
        app.exportFps = fps;
        app.exportTime = 0;
        app.renderer.resize();
        app.hud.showGameHud();
        app.demos.start(runId, app.engine, app.renderer, app.hud);
        app.simAccum = 0;
        return { frames: Math.ceil(def.duration * fps) };
      },
      async frame(i) {
        if (!app.exporting) return;
        const targetTime = i / app.exportFps;
        if (i === 0 || targetTime < app.exportTime - 1e-6) {
          app.demos.start(app.exportDemoId, app.engine, app.renderer, app.hud);
          app.exportTime = 0;
          app.simAccum = 0;
        }
        // Advance deterministically with fixed dt sub-steps
        while (app.exportTime + FIXED_DT <= targetTime + 1e-7) {
          app.demos.updateFrame(app.exportTime, app.engine, app.renderer, app.hud);
          app.engine.step(FIXED_DT);
          app.exportTime += FIXED_DT;
        }
        const rem = Math.max(0, targetTime - app.exportTime);
        if (rem > 1e-5) {
          app.engine.step(rem);
          app.exportTime = targetTime;
        }
        const demoState = app.demos.updateFrame(targetTime, app.engine, app.renderer, app.hud);
        app.hud.sync(app.engine, app.audio);
        app.renderer.render(app.engine, {
          isTitleScreen: false,
          visualClock: 0,
          selectedTowerId: app.hud.selectedTowerId,
          preview: demoState.preview,
          demoCursor: demoState.demoCursor,
        });
        app.renderer.gl.finish();
      },
      end() {
        app.exporting = false;
        app.demos.stop(app.renderer);
        app.toMenu();
      },
    };
  }

  /**
   * Read-only diagnostic state accessor (helpful for testing/debugging).
   */
  exposeDebugState() {
    window.__xiyuState = () => ({
      mode: this.mode,
      mapId: this.engine.mapId,
      time: Number(this.engine.time.toFixed(2)),
      phase: this.engine.phase,
      compute: Math.floor(this.engine.compute),
      intel: Math.floor(this.engine.intel),
      coreHp: this.engine.coreHp,
      waveIndex: this.engine.waveIndex,
      waveState: this.engine.waveState,
      towers: this.engine.towers.length,
      enemies: this.engine.enemies.length,
      isolated: Array.from(this.engine.isolatedKeys),
      reroutes: this.engine.stats.reroutes,
      demoId: this.demos.activeId,
      routes: Object.fromEntries(Object.entries(this.engine.routes).map(([k, v]) => [k, v ? { exitId: v.exitId, len: v.path.length, cost: Number(v.cost.toFixed(2)) } : null])),
    });
  }

  loop(ts) {
    requestAnimationFrame((next) => this.loop(next));
    const realDt = Math.min(0.05, Math.max(0, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;

    if (this.exporting) return;

    this.visualClock += realDt;
    if (this.mode === 'title') {
      // Slow cinematic orbit on Title screen
      this.renderer.cam.yaw = Math.sin(this.visualClock * 0.14) * 0.28 - 0.04;
      this.renderer.cam.pitch = 0.86 + Math.sin(this.visualClock * 0.09) * 0.05;
      this.renderer.cam.dist = 15.6;
      this.renderer.render(this.engine, { isTitleScreen: true, visualClock: this.visualClock });
      return;
    }

    let demoState = null;
    if (!this.engine.paused) {
      const scaledDt = realDt * (this.mode === 'demo' ? 1 : this.engine.speed);
      this.simAccum += scaledDt;
      while (this.simAccum >= FIXED_DT) {
        if (this.mode === 'demo') {
          this.demos.updateFrame(this.engine.time, this.engine, this.renderer, this.hud);
        }
        this.engine.step(FIXED_DT);
        this.simAccum -= FIXED_DT;
      }
    }

    if (this.mode === 'demo') {
      demoState = this.demos.updateFrame(this.engine.time, this.engine, this.renderer, this.hud);
      const dur = DEMO_DEFS[this.demos.activeId]?.duration ?? 19;
      if (this.engine.time >= dur) {
        // Loop seamlessly or hold? Return cleanly to menu after ending pause.
        this.stopDemo();
        return;
      }
    } else if (this.mode === 'play' && (this.engine.phase === 'victory' || this.engine.phase === 'defeat') && !this.reportShown) {
      this.reportShown = true;
      this.hud.showReport(this.engine);
    }

    this.hud.sync(this.engine, this.audio);
    this.renderer.render(this.engine, {
      isTitleScreen: false,
      visualClock: 0,
      selectedTowerId: this.hud.selectedTowerId,
      preview: demoState ? demoState.preview : (this.mode === 'play' ? this.computeCurrentPreview() : null),
      demoCursor: demoState ? demoState.demoCursor : null,
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__xiyuApp = new App();
});
