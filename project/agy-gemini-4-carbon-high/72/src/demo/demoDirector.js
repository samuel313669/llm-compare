// Real-Time Scripted Combat Demo Director & Deterministic `window.videoExport` Controller
// Runs demo-1 (分段取舍), demo-2 (旁路直通), and demo-3 (蛰影现身) directly on live GameState logic.
// Total duration of all 3 demos at 1x speed = 18s + 18s + 18s = 54s (<= 60s).

import { clamp, lerp, smoothstep, projectWorldToScreen } from '../math/vecMat.js';
import { gridToWorld } from '../sim/routing.js';

const DEMO_SPECS = {
  'demo-1': {
    id: 'demo-1',
    title: '实战演示一 · 分段取舍',
    mapId: 'intranet',
    duration: 18.0,
    seed: 0x7201a11ce
  },
  'demo-2': {
    id: 'demo-2',
    title: '实战演示二 · 旁路直通',
    mapId: 'backbone',
    duration: 18.0,
    seed: 0x7202b22df
  },
  'demo-3': {
    id: 'demo-3',
    title: '实战演示三 · 蛰影现身',
    mapId: 'airgap',
    duration: 18.0,
    seed: 0x7203c33ef
  }
};

export class DemoDirector {
  constructor(game, renderer, uiCallbacks) {
    this.game = game;
    this.renderer = renderer;
    this.ui = uiCallbacks; // { syncAll, closeModals, setSubtitle, setDemoHudState }

    this.activeRunId = null;
    this.elapsed = 0;
    this.duration = 18.0;
    this.firedTriggers = new Set();
    this.refs = {};

    this.exportFps = 30;
    this.exportTotalFrames = 0;
  }

  get runs() {
    return ['demo-1', 'demo-2', 'demo-3'];
  }

  get isActive() {
    return Boolean(this.activeRunId);
  }

  startInteractiveDemo(runId) {
    const spec = DEMO_SPECS[runId] || DEMO_SPECS['demo-1'];
    this.ui?.closeModals?.();
    this.game.exportMode = false;
    this.game.sound?.setExportSilent(false);
    this._setupScenario(spec);
    this.ui?.setDemoHudState?.(true, spec.title);
    this.ui?.syncAll?.();
  }

  stopDemo(restoreCleanMap = true) {
    const prevMap = this.game.mapId;
    this.activeRunId = null;
    this.game.demoMode = false;
    this.game.exportMode = false;
    this.game.preview = null;
    this.renderer.virtualCursor = null;
    this.ui?.setSubtitle?.('');
    this.ui?.setDemoHudState?.(false, '');
    this.game.sound?.setExportSilent(false);

    if (restoreCleanMap) {
      this.game.loadMap(prevMap);
      this.renderer.resetCamera();
      this.renderer.snapCameraImmediate();
    }
    this.ui?.syncAll?.();
  }

  // =========================================================================
  // DETERMINISTIC VIDEO EXPORT INTERFACE (Section 2.15)
  // =========================================================================

  async beginExport(runId, { fps = 30 } = {}) {
    const spec = DEMO_SPECS[runId];
    if (!spec) {
      throw new Error(`Unknown demo runId: ${runId}`);
    }
    const cleanFps = Math.max(1, Number(fps) || 30);
    this.exportFps = cleanFps;
    this.exportTotalFrames = Math.max(1, Math.round(spec.duration * cleanFps));

    this.ui?.closeModals?.();
    this.game.sound?.setExportSilent(true);
    this.game.exportMode = true;

    this._setupScenario(spec);
    this.ui?.setDemoHudState?.(true, spec.title);
    this._applyTimelineState(0);
    this.ui?.syncAll?.();
    this.renderer.render(this.game, 0, true);

    return { frames: this.exportTotalFrames };
  }

  async renderExportFrame(frameIndex) {
    if (!this.activeRunId) {
      throw new Error('videoExport.begin() must be called before frame(i)');
    }
    const spec = DEMO_SPECS[this.activeRunId];
    const targetTime = Math.max(0, frameIndex / this.exportFps);

    // If caller restarts at frame 0 or seeks backward, rebuild cleanly from t = 0
    if (targetTime < this.elapsed - 1e-6 || (frameIndex === 0 && this.elapsed > 1e-6)) {
      this._setupScenario(spec);
      this.game.exportMode = true;
    }

    this._advanceToTime(targetTime);
    this.ui?.syncAll?.();
    this.renderer.render(this.game, 0, true);
  }

  endExport() {
    this.stopDemo(true);
  }

  // =========================================================================
  // REAL-TIME UPDATE HOOK (for interactive playback when not in exportMode)
  // =========================================================================

  updateInteractive(dt) {
    if (!this.activeRunId || this.game.exportMode) return;
    if (this.game.paused) return;

    const scaledDt = dt * (this.game.speed || 1);
    const nextT = this.elapsed + scaledDt;
    this._advanceToTime(nextT);

    if (this.elapsed >= this.duration + 0.4) {
      // Loop back or cleanly conclude interactive demo
      this.stopDemo(true);
    }
  }

  _advanceToTime(targetTime) {
    const stepSize = 1 / 60;
    while (this.elapsed + 1e-6 < targetTime) {
      const h = Math.min(stepSize, targetTime - this.elapsed);
      const midT = this.elapsed + h;
      this._fireScheduledEventsUpTo(midT);
      this.game.step(h);
      this.elapsed = midT;
      this._applyTimelineState(this.elapsed);
    }
    this._fireScheduledEventsUpTo(targetTime);
    this._applyTimelineState(this.elapsed);
  }

  // =========================================================================
  // CURATED STARTING BATTLE SCENARIOS FOR DEMO 1, 2, AND 3
  // =========================================================================

  _setupScenario(spec) {
    this.activeRunId = spec.id;
    this.elapsed = 0;
    this.duration = spec.duration;
    this.firedTriggers.clear();
    this.refs = {};

    this.game.loadMap(spec.mapId, spec.seed);
    this.game.demoMode = true;
    this.game.paused = false;
    this.game.speed = 1;
    this.game.waveState = 'spawning';
    this.renderer.resetCamera();
    this.renderer.snapCameraImmediate();

    if (spec.id === 'demo-1') {
      this._buildDemo1Intranet();
    } else if (spec.id === 'demo-2') {
      this._buildDemo2Backbone();
    } else if (spec.id === 'demo-3') {
      this._buildDemo3Airgap();
    }

    this.game.selected = null;
    this.game.preview = null;
    this._applyTimelineState(0);
  }

  _placePresetTower(type, col, row, opts = {}) {
    const savedC = this.game.compute;
    const savedI = this.game.intel;
    this.game.compute = 9999;
    this.game.intel = 9999;
    const res = this.game.deployTower(type, col, row, opts.dirIndex ?? 2);
    if (res.ok && opts.level === 2) {
      this.game.upgradeTower(res.tower.id, opts.branch || null);
    }
    this.game.compute = savedC;
    this.game.intel = savedI;
    if (res.ok) {
      res.tower.deployAnim = 0;
      if (opts.hpRatio) res.tower.hp = Math.round(res.tower.maxHp * opts.hpRatio);
      if (opts.encryptTimer) res.tower.encryptTimer = opts.encryptTimer;
      if (opts.skillReady) res.tower.skillCooldown = 0;
    }
    return res.tower || null;
  }

  _buildDemo1Intranet() {
    const g = this.game;
    g.currentWaveIndex = 7; // Wave 8/14
    g.compute = 115;
    g.intel = 24;
    g.integrity = 17;

    // Battered West Office defense south of N1 (4,6) under heavy threat!
    const westFw = this._placePresetTower('firewall', 4, 7, { hpRatio: 0.34, encryptTimer: 5.2 });
    this._placePresetTower('interceptor', 3, 1, { dirIndex: 1 }); // East-facing DMZ cover

    // Strong East DMZ / Business Subnet kill-zone waiting to receive rerouted traffic!
    this._placePresetTower('sandbox', 9, 1, { level: 2 });
    this._placePresetTower('interceptor', 11, 3, { dirIndex: 3, level: 2, branch: '2A' });
    this._placePresetTower('firewall', 10, 7, { level: 2, hpRatio: 0.86 });
    this._placePresetTower('repair', 9, 8, { level: 1 });

    // South-west pressure actively fighting battered westFw so stakes are palpable
    const southWorm = g.spawnEnemy('worm', 'A', gridToWorld(g.mapDef, 4, 6.75, 0), { col: 4, row: 7, nextCol: 5, nextRow: 7 });
    if (southWorm && westFw) {
      southWorm.blockedByTowerId = westFw.id;
      westFw.blockedEnemyIds.push(southWorm.id);
    }

    // Three enemies currently marching SOUTH inside the Office Subnet (4,3 .. 4,5) — they will U-turn 180° north when N1 (4,6) is isolated!
    g.spawnEnemy('worm', 'A', gridToWorld(g.mapDef, 4, 4.85, 0), { col: 4, row: 5, nextCol: 4, nextRow: 6 });
    g.spawnEnemy('trojan', 'A', gridToWorld(g.mapDef, 4, 3.95, 0), { col: 4, row: 4, nextCol: 4, nextRow: 5 });
    g.spawnEnemy('ransom', 'A', gridToWorld(g.mapDef, 4, 3.15, 0), { col: 4, row: 3, nextCol: 4, nextRow: 4 });
    g.spawnEnemy('worm', 'A', gridToWorld(g.mapDef, 4, 1.3, 0), { col: 4, row: 1, nextCol: 4, nextRow: 2 });

    // Active East lane clash so East defense is simultaneously trading blows
    g.spawnEnemy('flood', 'B', gridToWorld(g.mapDef, 10, 4.6, 0), { col: 10, row: 5, nextCol: 10, nextRow: 6 });
    g.spawnEnemy('worm', 'B', gridToWorld(g.mapDef, 10, 3.4, 0), { col: 10, row: 3, nextCol: 10, nextRow: 4 });
    g.spawnEnemy('ransom', 'B', gridToWorld(g.mapDef, 10, 2.2, 0), { col: 10, row: 2, nextCol: 10, nextRow: 3 });
  }

  _buildDemo2Backbone() {
    const g = this.game;
    g.currentWaveIndex = 9; // Wave 10/15 【洪峰】
    g.compute = 140;
    g.intel = 32;
    g.integrity = 18;

    // Convergence Node N3 (10,6) isolated by a low-HP Air-Gap Gate being battered by a Flood Swarm!
    const doomedGate = this._placePresetTower('airgap', 10, 6, { hpRatio: 0.16 });
    this.refs.doomedGate = doomedGate;

    // Central Tunnel -> DC X defense handling currently diverted C & B waves
    this._placePresetTower('firewall', 5, 7, { level: 2, hpRatio: 0.72 });
    this._placePresetTower('interceptor', 7, 6, { dirIndex: 3, level: 2, branch: '2B' });
    this._placePresetTower('repair', 4, 8, { level: 1 });

    // DC Y reserve defense ready when N3 breaks open and C,B flip back to DC Y!
    this._placePresetTower('firewall', 10, 8, { level: 2, hpRatio: 0.9 });
    this._placePresetTower('sandbox', 11, 6, { level: 1 });
    this._placePresetTower('repair', 9, 9, { level: 1 });

    // West Tunnel (Entrance A) defense: Interceptor + Firewall facing incoming disguised Trojans!
    this._placePresetTower('interceptor', 4, 4, { dirIndex: 3, level: 1 });
    this._placePresetTower('firewall', 3, 7, { level: 1, hpRatio: 0.78 });

    // Flood Swarm + Worms pounding N3 (10,6) from (10,5)
    g.spawnEnemy('flood', 'B', gridToWorld(g.mapDef, 10, 5.05, 0), { col: 10, row: 5, nextCol: 10, nextRow: 5 });
    g.spawnEnemy('flood', 'C', gridToWorld(g.mapDef, 10, 4.1, 0), { col: 10, row: 4, nextCol: 10, nextRow: 5 });
    g.spawnEnemy('worm', 'B', gridToWorld(g.mapDef, 11, 3.0, 0), { col: 11, row: 3, nextCol: 10, nextRow: 3 });
    g.spawnEnemy('ransom', 'C', gridToWorld(g.mapDef, 8, 2.2, 0), { col: 8, row: 2, nextCol: 7, nextRow: 2 });
    g.spawnEnemy('worm', 'C', gridToWorld(g.mapDef, 6, 5.4, 0), { col: 6, row: 5, nextCol: 6, nextRow: 6 });

    // Entrance A disguised Trojans + Worms approaching (3,3..4) where Protocol Downgrade will be dropped!
    g.spawnEnemy('trojan', 'A', gridToWorld(g.mapDef, 3, 2.3, 0), { col: 3, row: 2, nextCol: 3, nextRow: 3 });
    g.spawnEnemy('trojan', 'A', gridToWorld(g.mapDef, 2.5, 2.0, 0), { col: 2, row: 2, nextCol: 3, nextRow: 2 });
    g.spawnEnemy('worm', 'A', gridToWorld(g.mapDef, 2, 1.0, 0), { col: 2, row: 1, nextCol: 2, nextRow: 2 });
  }

  _buildDemo3Airgap() {
    const g = this.game;
    g.currentWaveIndex = 15; // Final Wave 16/16 BOSS 蛰影
    g.compute = 155;
    g.intel = 36;
    g.integrity = 16;

    // West channel forward Sandbox & Firewall trading blows with Boss Zheying
    this._placePresetTower('sandbox', 3, 4, { level: 1, hpRatio: 0.58 });
    this._placePresetTower('firewall', 4, 7, { level: 1, hpRatio: 0.65 });

    // East / South defense cluster around Repair Daemon (8,8) — currently damaged & Encrypted!
    const heroRepair = this._placePresetTower('repair', 8, 8, { level: 2, skillReady: true });
    this.refs.heroRepair = heroRepair;
    this._placePresetTower('firewall', 10, 7, { level: 2, hpRatio: 0.48, encryptTimer: 12.0 });
    this._placePresetTower('interceptor', 11, 6, { dirIndex: 3, level: 2, branch: '2A', hpRatio: 0.52, encryptTimer: 12.0 });
    this._placePresetTower('sandbox', 11, 4, { level: 2, hpRatio: 0.76 });
    this._placePresetTower('honeypot', 7, 7, { level: 2, branch: '2B', hpRatio: 0.68 });

    // Boss Zheying on West Maintenance Ring at ~40% HP poised to enter Stage 3 Sabotage!
    const boss = g.spawnEnemy('zheying', 'B', gridToWorld(g.mapDef, 4, 3.8, 0), {
      col: 4,
      row: 4,
      nextCol: 4,
      nextRow: 5,
      hp: 2150
    });
    if (boss) {
      boss.stage = 2;
      boss.revealed = true;
      boss.disguised = false;
      boss.armor = 24;
    }
    this.refs.zheying = boss;

    // Supporting threats across entrances A, B, C so route reconvergence shifts live packs!
    g.spawnEnemy('worm', 'A', gridToWorld(g.mapDef, 4, 1.4, 0), { col: 4, row: 1, nextCol: 4, nextRow: 2 });
    g.spawnEnemy('packer', 'B', gridToWorld(g.mapDef, 6, 1.6, 0), { col: 6, row: 2, nextCol: 5, nextRow: 2 });
    g.spawnEnemy('trojan', 'B', gridToWorld(g.mapDef, 5, 2.0, 0), { col: 5, row: 2, nextCol: 4, nextRow: 2 });
    g.spawnEnemy('ransom', 'C', gridToWorld(g.mapDef, 10, 4.4, 0), { col: 10, row: 4, nextCol: 10, nextRow: 5 });
    g.spawnEnemy('flood', 'C', gridToWorld(g.mapDef, 10, 5.5, 0), { col: 10, row: 6, nextCol: 10, nextRow: 7 });
    g.spawnEnemy('worm', 'C', gridToWorld(g.mapDef, 10, 3.2, 0), { col: 10, row: 3, nextCol: 10, nextRow: 4 });
  }

  // =========================================================================
  // DETERMINISTIC TIMELINE TRIGGERS, CAMERA, CURSOR & SUBTITLES
  // =========================================================================

  _once(key, cond, fn) {
    if (cond && !this.firedTriggers.has(key)) {
      this.firedTriggers.add(key);
      fn();
    }
  }

  _fireScheduledEventsUpTo(t) {
    const g = this.game;

    if (this.activeRunId === 'demo-1') {
      // Reinforce stream slightly so mid/late fight stays vibrant and balanced
      this._once('d1_spawn1', t >= 2.6, () => {
        g.spawnEnemy('worm', 'A', null);
        g.spawnEnemy('trojan', 'B', null);
      });
      this._once('d1_preview_start', t >= 3.5, () => {
        g.setPreview({ kind: 'tower', towerType: 'airgap', col: 4, row: 6 });
      });
      this._once('d1_deploy_airgap', t >= 5.9, () => {
        g.deployTower('airgap', 4, 6);
      });
      this._once('d1_spawn2', t >= 8.5, () => {
        g.spawnEnemy('worm', 'A', null);
        g.spawnEnemy('hotspot', 'B', null);
      });
    } else if (this.activeRunId === 'demo-2') {
      this._once('d2_breach_gate', t >= 3.55, () => {
        // Ensure deterministic smash of N3's battered Air-Gap Gate at 3.55s if Flood hasn't finished the last sliver yet
        const gate = g.getTowerAt(10, 6);
        if (gate) {
          g._damageTower(gate, 999, g.enemies.find((e) => e.type === 'flood') || null);
        }
        // Spawn fresh C & B packets to visibly stream down the newly reopened DC Y road!
        g.spawnEnemy('worm', 'C', gridToWorld(g.mapDef, 10, 4.2, 0), { col: 10, row: 4, nextCol: 10, nextRow: 5 });
        g.spawnEnemy('trojan', 'A', gridToWorld(g.mapDef, 3, 2.8, 0), { col: 3, row: 3, nextCol: 3, nextRow: 4 });
      });
      this._once('d2_preview_downgrade', t >= 7.7, () => {
        g.setPreview({ kind: 'item', itemId: 'downgrade', col: 3, row: 4 });
      });
      this._once('d2_cast_downgrade', t >= 9.8, () => {
        g.useItem('downgrade', 3, 4);
      });
      this._once('d2_spawn_late', t >= 11.2, () => {
        g.spawnEnemy('trojan', 'A', gridToWorld(g.mapDef, 3, 2.1, 0), { col: 3, row: 2, nextCol: 3, nextRow: 3 });
        g.spawnEnemy('worm', 'B', null);
      });
    } else if (this.activeRunId === 'demo-3') {
      this._once('d3_trigger_sabotage', t >= 1.75, () => {
        const boss = this.refs.zheying;
        if (boss && !boss.dead && !boss.sabotageDone) {
          // Lock (4,6) on West Maintenance Narrow Channel -> forces A & B to reconverge!
          g.triggerZheyingSabotage(boss, { col: 4, row: 6 });
        }
      });
      this._once('d3_reapply_encrypt', t >= 6.4, () => {
        // Ensure at least two East towers are clearly Encrypted right before Redundant Failover showcase!
        const fw = g.getTowerAt(10, 7);
        const ic = g.getTowerAt(11, 6);
        if (fw) fw.encryptTimer = Math.max(fw.encryptTimer, 7.0);
        if (ic) ic.encryptTimer = Math.max(ic.encryptTimer, 7.0);
      });
      this._once('d3_select_repair', t >= 7.35, () => {
        if (this.refs.heroRepair) {
          g.selected = { kind: 'tower', id: this.refs.heroRepair.id };
          this.ui?.syncAll?.();
        }
      });
      this._once('d3_cast_failover', t >= 9.2, () => {
        if (this.refs.heroRepair) {
          g.castTowerSkill(this.refs.heroRepair.id);
        }
      });
    }
  }

  _domNormPos(selector, fallbackNorm) {
    const el = typeof document !== 'undefined' ? document.querySelector(selector) : null;
    if (!el) return fallbackNorm;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return fallbackNorm;
    const vw = window.innerWidth || this.renderer.width || 1440;
    const vh = window.innerHeight || this.renderer.height || 900;
    return [clamp((r.left + r.width * 0.5) / vw, 0.03, 0.97), clamp((r.top + r.height * 0.5) / vh, 0.03, 0.97)];
  }

  _worldNormPos(col, row, y = 0.2) {
    const w = gridToWorld(this.game.mapDef, col, row, y);
    const sp = projectWorldToScreen(w, this.renderer.camera.viewProj, this.renderer.width, this.renderer.height);
    if (!sp) return [0.5, 0.5];
    return [clamp(sp.x / (this.renderer.width || 1), 0.05, 0.95), clamp(sp.y / (this.renderer.height || 1), 0.05, 0.95)];
  }

  _interpPos(p0, p1, u) {
    const s = smoothstep(0, 1, u);
    return [lerp(p0[0], p1[0], s), lerp(p0[1], p1[1], s)];
  }

  _setCameraPose(target, yaw, pitch, distance) {
    this.renderer.camera.target = [...target];
    this.renderer.camera.yaw = yaw;
    this.renderer.camera.pitch = pitch;
    this.renderer.camera.distance = distance;
    this.renderer.updateCameraMatrices(0, true);
  }

  _blendCameraKeyframes(keyframes, t) {
    if (t <= keyframes[0].t) {
      const k = keyframes[0];
      this._setCameraPose(k.target, k.yaw, k.pitch, k.dist);
      return;
    }
    for (let i = 0; i < keyframes.length - 1; i++) {
      const a = keyframes[i];
      const b = keyframes[i + 1];
      if (t <= b.t) {
        const s = smoothstep(a.t, b.t, t);
        this._setCameraPose(
          [lerp(a.target[0], b.target[0], s), lerp(a.target[1], b.target[1], s), lerp(a.target[2], b.target[2], s)],
          lerp(a.yaw, b.yaw, s),
          lerp(a.pitch, b.pitch, s),
          lerp(a.dist, b.dist, s)
        );
        return;
      }
    }
    const last = keyframes[keyframes.length - 1];
    this._setCameraPose(last.target, last.yaw, last.pitch, last.dist);
  }

  _applyTimelineState(t) {
    if (this.activeRunId === 'demo-1') {
      // Camera: Panoramic -> Focus West Office & DMZ -> Track U-turning enemies into East DMZ kill-zone!
      this._blendCameraKeyframes(
        [
          { t: 0.0, target: [0.0, 0.05, 0.3], yaw: 0.0, pitch: 0.96, dist: 15.2 },
          { t: 2.6, target: [-1.8, 0.05, -0.3], yaw: -0.14, pitch: 0.88, dist: 11.4 },
          { t: 6.4, target: [-1.4, 0.05, -1.1], yaw: -0.1, pitch: 0.86, dist: 11.0 },
          { t: 11.5, target: [1.6, 0.05, -1.0], yaw: 0.16, pitch: 0.84, dist: 10.6 },
          { t: 17.5, target: [0.6, 0.05, 0.2], yaw: 0.06, pitch: 0.92, dist: 13.4 }
        ],
        t
      );

      // Virtual Cursor: Move to Air-Gap Gate card -> Drag to N1 (4,6) -> Hold for Route Preview -> Drop!
      const cardPos = this._domNormPos('#card-tower-airgap', [0.34, 0.91]);
      const nodePos = this._worldNormPos(4, 6, 0.15);
      let curPos = [0.52, 0.55];
      let draggingLabel = null;
      let clickPulse = 0;

      if (t < 1.8) {
        curPos = this._interpPos([0.55, 0.52], cardPos, t / 1.8);
      } else if (t < 2.2) {
        curPos = cardPos;
        clickPulse = 1.0 - (t - 1.8) / 0.4;
        draggingLabel = '网闸 (隔离节点)';
      } else if (t < 3.5) {
        curPos = this._interpPos(cardPos, nodePos, (t - 2.2) / 1.3);
        draggingLabel = '网闸 (隔离节点)';
      } else if (t < 5.9) {
        curPos = nodePos;
        draggingLabel = '网闸 · 预览改道';
      } else if (t < 6.45) {
        curPos = nodePos;
        clickPulse = 1.0 - (t - 5.9) / 0.55;
      } else {
        curPos = this._interpPos(nodePos, [0.66, 0.44], clamp((t - 6.45) / 2.2, 0, 1));
      }

      this.renderer.virtualCursor = {
        visible: t < 15.8,
        xNorm: curPos[0],
        yNorm: curPos[1],
        clickPulse,
        draggingLabel,
        draggingColor: '#ff8d3a'
      };

      // Subtitles
      if (t < 3.3) {
        this.ui?.setSubtitle?.('【分段取舍】办公网段南侧防火墙遭勒索加密濒危，北路敌群正压向西边界节点。');
      } else if (t < 5.9) {
        this.ui?.setSubtitle?.('将【网闸】拖至西边界节点：预览显示入口 A 折向 DMZ 互联，与入口 B 汇流。');
      } else if (t < 11.4) {
        this.ui?.setSubtitle?.('确认隔离！办公网段内的敌群立即掉头北返，沿 DMZ 互联转向东路。');
      } else {
        this.ui?.setSubtitle?.('东侧沙箱与穿甲拦截器集中火力接敌，成功化解西侧防线危机。');
      }
    } else if (this.activeRunId === 'demo-2') {
      // Camera: Panoramic Surge -> Zoom Convergence Node N3 (10,6) -> Pan West to Entrance A (3,4) -> Overview
      this._blendCameraKeyframes(
        [
          { t: 0.0, target: [0.0, 0.05, 0.3], yaw: 0.0, pitch: 0.96, dist: 15.4 },
          { t: 2.2, target: [2.4, 0.05, 0.8], yaw: 0.18, pitch: 0.84, dist: 10.6 },
          { t: 5.4, target: [2.2, 0.05, 1.3], yaw: 0.14, pitch: 0.86, dist: 11.2 },
          { t: 7.5, target: [-3.4, 0.05, -0.8], yaw: -0.18, pitch: 0.84, dist: 10.5 },
          { t: 13.5, target: [-2.8, 0.05, -0.2], yaw: -0.12, pitch: 0.87, dist: 11.4 },
          { t: 17.5, target: [0.0, 0.05, 0.4], yaw: 0.0, pitch: 0.93, dist: 14.2 }
        ],
        t
      );

      const itemPos = this._domNormPos('#card-item-downgrade', [0.74, 0.91]);
      const linkPos = this._worldNormPos(3, 4, 0.12);
      let curPos = [0.62, 0.5];
      let draggingLabel = null;
      let clickPulse = 0;

      if (t < 5.6) {
        curPos = [0.62, 0.48];
      } else if (t < 6.8) {
        curPos = this._interpPos([0.62, 0.48], itemPos, (t - 5.6) / 1.2);
      } else if (t < 7.2) {
        curPos = itemPos;
        clickPulse = 1.0 - (t - 6.8) / 0.4;
        draggingLabel = '协议降级';
      } else if (t < 7.7) {
        curPos = this._interpPos(itemPos, linkPos, (t - 7.2) / 0.5);
        draggingLabel = '协议降级';
      } else if (t < 9.8) {
        curPos = linkPos;
        draggingLabel = '协议降级 · 范围预览';
      } else if (t < 10.35) {
        curPos = linkPos;
        clickPulse = 1.0 - (t - 9.8) / 0.55;
      } else {
        curPos = this._interpPos(linkPos, [0.46, 0.44], clamp((t - 10.35) / 2.2, 0, 1));
      }

      this.renderer.virtualCursor = {
        visible: t > 5.3 && t < 16.0,
        xNorm: curPos[0],
        yNorm: curPos[1],
        clickPulse,
        draggingLabel,
        draggingColor: '#ffd23f'
      };

      if (t < 3.55) {
        this.ui?.setSubtitle?.('【旁路直通】骨干流域三路洪峰来袭，洪泛团正重锤冲击汇聚节点上的受损网闸！');
      } else if (t < 6.9) {
        this.ui?.setSubtitle?.('网闸被洪泛团冲垮！节点恢复旁路直通，C、B 两路路线立即改回原数据中心 Y！');
      } else if (t < 9.8) {
        this.ui?.setSubtitle?.('西路伪装木马逼近隧道：玩家将道具【协议降级】拖向入口 A 的链路并预览范围。');
      } else {
        this.ui?.setSubtitle?.('协议降级生效！伪装木马强制显形并减速，西路拦截器与东路防线同步稳住战局。');
      }
    } else if (this.activeRunId === 'demo-3') {
      // Camera: Panoramic ICS -> Focus Boss Zheying locking West Maintenance Ring -> Pan to East Repair Daemon cluster!
      this._blendCameraKeyframes(
        [
          { t: 0.0, target: [0.0, 0.05, 0.3], yaw: 0.0, pitch: 0.96, dist: 15.2 },
          { t: 1.8, target: [-2.6, 0.05, -0.2], yaw: -0.18, pitch: 0.84, dist: 10.5 },
          { t: 4.8, target: [-1.8, 0.05, 0.2], yaw: -0.1, pitch: 0.88, dist: 11.8 },
          { t: 7.1, target: [1.8, 0.05, 1.8], yaw: 0.16, pitch: 0.83, dist: 10.4 },
          { t: 13.5, target: [1.2, 0.05, 1.1], yaw: 0.1, pitch: 0.87, dist: 11.8 },
          { t: 17.5, target: [0.0, 0.05, 0.4], yaw: 0.0, pitch: 0.93, dist: 14.0 }
        ],
        t
      );

      const repairPos = this._worldNormPos(8, 8, 0.55);
      const skillBtnPos = this._domNormPos('#btn-cast-skill', [0.88, 0.62]);
      let curPos = [0.45, 0.48];
      let clickPulse = 0;

      if (t < 5.6) {
        curPos = [0.45, 0.48];
      } else if (t < 7.3) {
        curPos = this._interpPos([0.45, 0.48], repairPos, (t - 5.6) / 1.7);
      } else if (t < 7.8) {
        curPos = repairPos;
        clickPulse = 1.0 - (t - 7.3) / 0.5;
      } else if (t < 9.15) {
        curPos = this._interpPos(repairPos, skillBtnPos, (t - 7.8) / 1.35);
      } else if (t < 9.7) {
        curPos = skillBtnPos;
        clickPulse = 1.0 - (t - 9.15) / 0.55;
      } else {
        curPos = this._interpPos(skillBtnPos, [0.58, 0.52], clamp((t - 9.7) / 2.0, 0, 1));
      }

      this.renderer.virtualCursor = {
        visible: t > 5.4 && t < 16.0,
        xNorm: curPos[0],
        yNorm: curPos[1],
        clickPulse,
        draggingLabel: null,
        draggingColor: '#3dff9e'
      };

      if (t < 3.85) {
        this.ui?.setSubtitle?.('【蛰影现身】气隙深层第 16 波，核心威胁【蛰影】发出预警，即将锁死西侧运维环！');
      } else if (t < 7.2) {
        this.ui?.setSubtitle?.('运维环路段被锁死！各入口路线重新收敛转向东路，而东侧守塔正遭勒索加密瘫痪。');
      } else if (t < 9.2) {
        this.ui?.setSubtitle?.('选中平台上的【修复进程】，点击右侧控制面板释放主动技能【冗余切换】！');
      } else {
        this.ui?.setSubtitle?.('冗余切换瞬间解除友塔勒索加密并赋予群体护盾，防线火力全开迎击合流敌军！');
      }
    }
  }
}
