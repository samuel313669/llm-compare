import { GameSimulation, FIXED_DT } from './sim/simulation.js';
import { DemoDirector, DEMO_CONFIGS } from './sim/demos.js';
import { WebGL2Renderer } from './render/webgl2Renderer.js';
import { AudioEngine } from './audio/audioEngine.js';
import { HudController } from './ui/hud.js';
import { InspectorController } from './ui/inspector.js';
import { ModalsController } from './ui/modals.js';
import { TOWER_CATALOG } from './data/catalog.js';

class App {
  constructor() {
    this.glCanvas = document.getElementById('gl-canvas');
    this.overlayCanvas = document.getElementById('overlay-canvas');

    this.sim = new GameSimulation('intranet');
    this.demoDirector = new DemoDirector();
    this.renderer = new WebGL2Renderer(this.glCanvas, this.overlayCanvas);
    this.audio = new AudioEngine();
    this.hud = new HudController();
    this.inspector = new InspectorController();

    this.modals = new ModalsController({
      onSelectMap: (mapId) => this.switchMap(mapId),
      onStartDemo: (runId, playAll) => this.startInteractiveDemo(runId, playAll),
      onRestart: () => this.restartCurrentMap(),
    });

    this.interaction = {
      activeTool: null, // 'tower:<id>' | 'item:<id>' | null
      draggingTool: false,
      hoverX: null,
      hoverZ: null,
      hoverPreview: null,
      previewDir: 'S',
      pendingOrient: null, // { x, z, dir }
      selectedTowerId: null,
      selectedEnemyId: null,
      selectedTile: null,
    };

    this.cameraDrag = {
      mode: null, // 'orbit' | 'pan'
      lastX: 0,
      lastY: 0,
    };

    this.demoPlaylist = [];
    this.reportShownForOutcome = false;

    this.exportState = {
      active: false,
      runId: 'demo-1',
      fps: 60,
      currentTick: 0,
    };

    this.handleResize();
    this.renderer.camera.reset(this.renderer.width / this.renderer.height);
    this.bindEvents();
    this.setupVideoExport();

    this.lastFrameTime = performance.now();
    this.accumulator = 0;
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  handleResize() {
    const stage = document.getElementById('viewport-stage');
    const r = stage.getBoundingClientRect();
    this.renderer.resize(r.width, r.height, window.devicePixelRatio || 1);
  }

  switchMap(mapId) {
    this.stopDemoIfActive();
    this.clearInteraction();
    this.reportShownForOutcome = false;
    this.sim.loadMap(mapId);
    this.audio.startAmbient(this.sim.map.theme.ambientKey);
    this.renderer.camera.reset(this.renderer.width / this.renderer.height);
    this.hud.lastForecastKey = '';
    this.inspector.lastRenderKey = '';
    this.renderFrame();
  }

  restartCurrentMap() {
    this.switchMap(this.sim.map.id);
  }

  clearInteraction() {
    this.interaction.activeTool = null;
    this.interaction.draggingTool = false;
    this.interaction.hoverPreview = null;
    this.interaction.pendingOrient = null;
  }

  startInteractiveDemo(runId, playAll = false) {
    this.clearInteraction();
    this.interaction.selectedTowerId = null;
    this.interaction.selectedEnemyId = null;
    this.interaction.selectedTile = null;
    this.reportShownForOutcome = false;
    this.demoPlaylist = playAll ? DEMO_CONFIGS.map((d) => d.id) : [runId];
    this.beginDemoRun(this.demoPlaylist.shift());
  }

  beginDemoRun(runId) {
    this.demoDirector.begin(this.sim, runId);
    this.audio.startAmbient(this.sim.map.theme.ambientKey);
    if (this.demoDirector.cameraCue) {
      this.renderer.camera.setCue(this.demoDirector.cameraCue);
    }
    this.hud.lastForecastKey = '';
    this.inspector.lastRenderKey = '';
  }

  stopDemoIfActive() {
    if (!this.demoDirector.active) return;
    this.demoPlaylist = [];
    this.demoDirector.end(this.sim);
    this.renderer.camera.reset(this.renderer.width / this.renderer.height);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.handleResize());

    const unlockAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });

    // 顶部按钮
    document.getElementById('btn-open-levels').addEventListener('click', () => {
      this.audio.playEvent('ui_click');
      this.modals.openLevels(this.sim.map.id);
    });
    document.getElementById('btn-open-demos').addEventListener('click', () => {
      this.audio.playEvent('ui_click');
      this.modals.openDemos();
    });
    document.getElementById('btn-open-manual').addEventListener('click', () => {
      this.audio.playEvent('ui_click');
      this.modals.openManual();
    });
    document.getElementById('btn-open-threats').addEventListener('click', () => {
      this.audio.playEvent('ui_click');
      this.modals.openThreats();
    });
    document.getElementById('btn-restart').addEventListener('click', () => {
      this.audio.playEvent('ui_click');
      this.restartCurrentMap();
    });
    document.getElementById('btn-next-wave').addEventListener('click', () => {
      if (this.demoDirector.active) return;
      this.audio.playEvent('ui_click');
      this.sim.callNextWaveEarly();
    });
    document.getElementById('btn-pause').addEventListener('click', () => {
      this.sim.paused = !this.sim.paused;
      this.audio.playEvent('ui_click');
    });
    document.querySelectorAll('.speed-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sim.speedMultiplier = Number(btn.dataset.speed) || 1;
        this.audio.playEvent('ui_click');
      });
    });
    document.getElementById('btn-cam-reset').addEventListener('click', () => {
      this.renderer.camera.reset(this.renderer.width / this.renderer.height);
      this.audio.playEvent('ui_click');
    });
    document.getElementById('btn-mute').addEventListener('click', (e) => {
      this.audio.setMuted(!this.audio.muted);
      e.currentTarget.textContent = this.audio.muted ? '已静音' : '声音开';
    });
    document.getElementById('vol-slider').addEventListener('input', (e) => {
      this.audio.setVolume(Number(e.target.value) / 100);
    });
    document.getElementById('btn-demo-exit').addEventListener('click', () => {
      this.stopDemoIfActive();
      this.restartCurrentMap();
    });

    // 拦截器朝向控制条按钮
    document.querySelectorAll('.dir-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.interaction.pendingOrient) {
          this.interaction.pendingOrient.dir = btn.dataset.dir;
        }
      });
    });
    document.getElementById('btn-orient-confirm').addEventListener('click', () => this.confirmPendingOrient());
    document.getElementById('btn-orient-cancel').addEventListener('click', () => {
      this.interaction.pendingOrient = null;
      this.interaction.activeTool = null;
    });

    // 底部塔/道具卡片：同时支持「拖放部署」与「点击选中后点选地图」
    document.querySelectorAll('.deploy-card').forEach((card) => {
      card.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || this.demoDirector.active || this.exportState.active) return;
        const tool = card.dataset.tool;
        this.audio.playEvent('ui_click');
        if (this.interaction.activeTool === tool && !this.interaction.draggingTool) {
          this.clearInteraction();
          return;
        }
        this.interaction.pendingOrient = null;
        this.interaction.activeTool = tool;
        this.interaction.draggingTool = true;
      });
    });

    // 3D 画布：Blender 式视角操作（中键环绕、Shift+中键平移、滚轮缩放、左键点选/拖放）
    this.glCanvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.interaction.pendingOrient || this.interaction.activeTool) {
        this.clearInteraction();
      }
    });

    this.glCanvas.addEventListener('pointerdown', (e) => {
      if (this.exportState.active) return;
      if (e.button === 1) {
        e.preventDefault();
        this.cameraDrag.mode = e.shiftKey ? 'pan' : 'orbit';
        this.cameraDrag.lastX = e.clientX;
        this.cameraDrag.lastY = e.clientY;
        this.glCanvas.setPointerCapture(e.pointerId);
        return;
      }
      if (e.button === 2) {
        this.clearInteraction();
        return;
      }
      if (e.button === 0 && !this.demoDirector.active) {
        this.handleCanvasLeftDown(e);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.exportState.active) return;
      if (this.cameraDrag.mode) {
        const dx = e.clientX - this.cameraDrag.lastX;
        const dy = e.clientY - this.cameraDrag.lastY;
        this.cameraDrag.lastX = e.clientX;
        this.cameraDrag.lastY = e.clientY;
        if (this.cameraDrag.mode === 'orbit') this.renderer.camera.orbit(dx, dy);
        else this.renderer.camera.pan(dx, dy);
        return;
      }
      if (!this.demoDirector.active) {
        this.updateHoverFromPointer(e.clientX, e.clientY);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 1 && this.cameraDrag.mode) {
        this.cameraDrag.mode = null;
        return;
      }
      if (e.button === 0 && this.interaction.draggingTool && !this.demoDirector.active) {
        this.interaction.draggingTool = false;
        const rect = this.glCanvas.getBoundingClientRect();
        if (
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom
        ) {
          this.updateHoverFromPointer(e.clientX, e.clientY);
          if (this.interaction.hoverX != null) {
            this.tryApplyToolAt(this.interaction.hoverX, this.interaction.hoverZ);
          }
        }
      }
    });

    this.glCanvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (this.demoDirector.active || this.exportState.active) return;
        this.renderer.camera.zoom(e.deltaY);
      },
      { passive: false }
    );

    // 键盘快捷键
    window.addEventListener('keydown', (e) => {
      if (this.exportState.active) return;
      if (e.key === ' ') {
        const activeTag = document.activeElement?.tagName;
        if (activeTag !== 'BUTTON' && activeTag !== 'INPUT') {
          e.preventDefault();
          this.sim.paused = !this.sim.paused;
        }
      } else if (e.key === 'Home' || e.key === '0') {
        this.renderer.camera.reset(this.renderer.width / this.renderer.height);
      } else if (e.key === 'r' || e.key === 'R') {
        const dirs = ['N', 'E', 'S', 'W'];
        if (this.interaction.pendingOrient) {
          const idx = dirs.indexOf(this.interaction.pendingOrient.dir);
          this.interaction.pendingOrient.dir = dirs[(idx + 1) % 4];
        } else if (this.interaction.activeTool === 'tower:interceptor') {
          const idx = dirs.indexOf(this.interaction.previewDir);
          this.interaction.previewDir = dirs[(idx + 1) % 4];
        }
      } else if (e.key === 'Enter' && this.interaction.pendingOrient) {
        this.confirmPendingOrient();
      } else if (e.key === 'Escape') {
        if (this.demoDirector.active) {
          this.stopDemoIfActive();
          this.restartCurrentMap();
        } else {
          this.clearInteraction();
        }
      }
    });
  }

  updateHoverFromPointer(clientX, clientY) {
    const rect = this.glCanvas.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      this.interaction.hoverX = null;
      this.interaction.hoverZ = null;
      this.interaction.hoverPreview = null;
      return;
    }

    // 在朝向设定模式中，根据鼠标相对塔中心的方向自动对齐 N/E/S/W
    if (this.interaction.pendingOrient) {
      const po = this.interaction.pendingOrient;
      const hit = this.renderer.camera.screenRayToPlane(clientX, clientY, rect, 0.30);
      if (hit) {
        const dx = hit.x - po.x;
        const dz = hit.z - po.z;
        if (Math.hypot(dx, dz) > 0.35) {
          if (Math.abs(dx) > Math.abs(dz)) po.dir = dx >= 0 ? 'E' : 'W';
          else po.dir = dz >= 0 ? 'S' : 'N';
        }
      }
      return;
    }

    // 先按平台高度试探，若非平台则按地面高度拾取
    let hit = this.renderer.camera.screenRayToPlane(clientX, clientY, rect, 0.28);
    let gx = hit ? Math.round(hit.x) : -1;
    let gz = hit ? Math.round(hit.z) : -1;
    if (this.sim.getTileChar(gx, gz) !== 'P') {
      hit = this.renderer.camera.screenRayToPlane(clientX, clientY, rect, 0.05);
      gx = hit ? Math.round(hit.x) : -1;
      gz = hit ? Math.round(hit.z) : -1;
    }

    if (gx >= 0 && gz >= 0 && gx < this.sim.map.cols && gz < this.sim.map.rows) {
      this.interaction.hoverX = gx;
      this.interaction.hoverZ = gz;
      if (this.interaction.activeTool) {
        const [kind, id] = this.interaction.activeTool.split(':');
        this.interaction.hoverPreview =
          kind === 'tower'
            ? this.sim.previewTowerPlacement(id, gx, gz)
            : this.sim.previewItemTarget(id, gx, gz);
      } else {
        this.interaction.hoverPreview = null;
      }
    } else {
      this.interaction.hoverX = null;
      this.interaction.hoverZ = null;
      this.interaction.hoverPreview = null;
    }
  }

  handleCanvasLeftDown(e) {
    this.updateHoverFromPointer(e.clientX, e.clientY);

    if (this.interaction.pendingOrient) {
      this.confirmPendingOrient();
      return;
    }

    if (this.interaction.activeTool) {
      if (this.interaction.hoverX != null) {
        this.tryApplyToolAt(this.interaction.hoverX, this.interaction.hoverZ);
      }
      return;
    }

    // 选择塔、敌人或地形格
    const rect = this.glCanvas.getBoundingClientRect();
    const hit = this.renderer.camera.screenRayToPlane(e.clientX, e.clientY, rect, 0.20);
    if (hit) {
      // 优先拾取附近敌方单位（点击半径 0.6）
      let bestEnemy = null;
      let bestDist = 0.65;
      for (const en of this.sim.enemies) {
        if (!en.alive) continue;
        const d = Math.hypot(en.x - hit.x, en.z - hit.z);
        if (d < bestDist) {
          bestDist = d;
          bestEnemy = en;
        }
      }
      const gx = this.interaction.hoverX;
      const gz = this.interaction.hoverZ;
      const tower = gx != null ? this.sim.getTowerAt(gx, gz) : null;

      if (tower) {
        this.interaction.selectedTowerId = tower.id;
        this.interaction.selectedEnemyId = null;
        this.interaction.selectedTile = null;
      } else if (bestEnemy) {
        this.interaction.selectedTowerId = null;
        this.interaction.selectedEnemyId = bestEnemy.id;
        this.interaction.selectedTile = null;
      } else if (gx != null) {
        this.interaction.selectedTowerId = null;
        this.interaction.selectedEnemyId = null;
        this.interaction.selectedTile = { x: gx, z: gz };
      } else {
        this.interaction.selectedTowerId = null;
        this.interaction.selectedEnemyId = null;
        this.interaction.selectedTile = null;
      }
      this.audio.playEvent('ui_click');
    }
  }

  tryApplyToolAt(gx, gz) {
    if (!this.interaction.activeTool) return;
    const [kind, id] = this.interaction.activeTool.split(':');

    if (kind === 'tower') {
      const check = this.sim.previewTowerPlacement(id, gx, gz);
      if (!check.ok) {
        this.hud.showToast(check.reason);
        this.audio.playEvent('error');
        return;
      }
      if (TOWER_CATALOG[id].directional) {
        // 拦截器：进入朝向设定与确认阶段（确认前可取消）
        this.interaction.pendingOrient = { x: gx, z: gz, dir: this.interaction.previewDir };
        this.interaction.activeTool = null;
        return;
      }
      const res = this.sim.placeTower(id, gx, gz, 'S');
      if (res.ok) {
        this.interaction.selectedTowerId = res.tower.id;
        this.interaction.selectedEnemyId = null;
        this.interaction.selectedTile = null;
        this.clearInteraction();
      } else {
        this.hud.showToast(res.reason);
      }
    } else if (kind === 'item') {
      const res = this.sim.useItem(id, gx, gz);
      if (res.ok) {
        this.clearInteraction();
      } else {
        this.hud.showToast(res.reason);
      }
    }
  }

  confirmPendingOrient() {
    const po = this.interaction.pendingOrient;
    if (!po) return;
    const res = this.sim.placeTower('interceptor', po.x, po.z, po.dir);
    this.interaction.pendingOrient = null;
    if (res.ok) {
      this.interaction.selectedTowerId = res.tower.id;
      this.interaction.selectedEnemyId = null;
      this.interaction.selectedTile = null;
    } else {
      this.hud.showToast(res.reason);
    }
  }

  renderFrame() {
    const effInteraction = this.demoDirector.active && this.demoDirector.demoInteraction
      ? this.demoDirector.demoInteraction
      : this.interaction;

    this.hud.update(this.sim, this.interaction, this.demoDirector);
    this.inspector.update(this.sim, this.interaction, this.demoDirector, {
      onUpgrade: (tid, br) => {
        const r = this.sim.upgradeTower(tid, br);
        if (!r.ok) this.hud.showToast(r.reason);
      },
      onSkill: (tid) => {
        const r = this.sim.activateTowerSkill(tid);
        if (!r.ok) this.hud.showToast(r.reason);
      },
      onWithdraw: (tid) => {
        const r = this.sim.withdrawTower(tid);
        if (r.ok && this.interaction.selectedTowerId === tid) {
          this.interaction.selectedTowerId = null;
        }
      },
    });
    this.renderer.render(this.sim, effInteraction, this.demoDirector);
  }

  loop(now) {
    const t0 = performance.now();
    const dtReal = Math.min(0.08, Math.max(0, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (this.exportState.active) {
      requestAnimationFrame(this.loop);
      return;
    }

    this.hud.tickToast(dtReal);

    if (!this.sim.paused) {
      const mult = this.demoDirector.active ? 1 : this.sim.speedMultiplier;
      this.accumulator += dtReal * mult;
      let substeps = 0;
      while (this.accumulator >= FIXED_DT && substeps < 12) {
        this.sim.step(FIXED_DT);
        if (this.demoDirector.active) {
          this.demoDirector.update(this.sim, FIXED_DT);
          if (this.demoDirector.cameraCue) {
            this.renderer.camera.setCue(this.demoDirector.cameraCue);
          }
          if (this.demoDirector.time >= this.demoDirector.config.duration) {
            if (this.demoPlaylist.length > 0) {
              this.beginDemoRun(this.demoPlaylist.shift());
            } else {
              this.stopDemoIfActive();
              this.restartCurrentMap();
              break;
            }
          }
        }
        this.accumulator -= FIXED_DT;
        substeps++;
      }
      if (substeps >= 12) this.accumulator = 0;
    }

    this.audio.tickMusic(dtReal, this.sim.waveState === 'active');
    this.audio.drainSimulationEvents(this.sim);

    if (
      !this.demoDirector.active &&
      !this.reportShownForOutcome &&
      (this.sim.waveState === 'victory' || this.sim.waveState === 'defeat')
    ) {
      this.reportShownForOutcome = true;
      this.modals.openReport(this.sim);
    }

    this.renderFrame();

    const frameMs = performance.now() - t0;
    if (frameMs > 12) {
      setTimeout(() => requestAnimationFrame(this.loop), 6);
    } else {
      requestAnimationFrame(this.loop);
    }
  }

  setupVideoExport() {
    window.videoExport = {
      runs: DEMO_CONFIGS.map((d) => d.id),
      begin: async (runId = 'demo-1', opts = {}) => {
        const fps = Math.max(1, Number(opts.fps) || 60);
        const cfg = DEMO_CONFIGS.find((d) => d.id === runId) || DEMO_CONFIGS[0];
        this.exportState.active = true;
        this.exportState.runId = cfg.id;
        this.exportState.fps = fps;
        this.exportState.currentTick = 0;

        // 关闭任何打开的对话框并重置状态
        for (const dlg of document.querySelectorAll('dialog[open]')) dlg.close();
        this.clearInteraction();
        this.demoDirector.begin(this.sim, cfg.id);
        this.sim.soundEvents.length = 0;
        if (this.demoDirector.cameraCue) {
          this.renderer.camera.setCue(this.demoDirector.cameraCue);
        }
        this.handleResize();
        this.renderFrame();

        return { frames: Math.round(cfg.duration * fps) };
      },
      frame: async (i) => {
        if (!this.exportState.active) {
          throw new Error('Must call window.videoExport.begin() before frame()');
        }
        const targetTime = i / this.exportState.fps;
        const targetTick = Math.round(targetTime * 60);

        if (targetTick < this.exportState.currentTick) {
          this.demoDirector.begin(this.sim, this.exportState.runId);
          this.exportState.currentTick = 0;
        }

        while (this.exportState.currentTick < targetTick) {
          this.sim.step(FIXED_DT);
          this.demoDirector.update(this.sim, FIXED_DT);
          this.exportState.currentTick++;
        }
        this.sim.soundEvents.length = 0;

        if (this.demoDirector.cameraCue) {
          this.renderer.camera.setCue(this.demoDirector.cameraCue);
        }
        this.renderFrame();
        // 确保 DOM 文本与 WebGL 2 帧已提交至屏幕合成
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
      audio: async () => {
        const cfg = DEMO_CONFIGS.find((d) => d.id === this.exportState.runId) || DEMO_CONFIGS[0];
        return this.audio.generateDemoWavBlob(cfg.id, cfg.duration);
      },
      end: () => {
        this.exportState.active = false;
        this.demoDirector.end(this.sim);
        this.switchMap('intranet');
        this.renderFrame();
      },
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__gameApp = new App();
});
