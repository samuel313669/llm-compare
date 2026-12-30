// Xiyu-Daemon OS HUD, Blender Viewport Input, Drag-and-Drop Deployment,
// Interceptor Orientation Selector, Traffic Forecast, Selection Inspector, Codex & Incident Report.

import {
  TERRAIN_CATALOG,
  STATUS_CATALOG,
  TOWER_CATALOG,
  ITEM_CATALOG,
  ENEMY_CATALOG,
  BOSS_CATALOG,
  TOWER_ORDER,
  ITEM_ORDER,
  ENEMY_ORDER,
  BOSS_ORDER
} from '../data/catalog.js';
import { MAPS, MAP_ORDER } from '../data/maps.js';
import { CARDINAL_DIRS } from '../sim/gameState.js';
import { gridToWorld } from '../sim/routing.js';
import { projectWorldToScreen } from '../math/vecMat.js';

const SVG_ICONS = {
  firewall: `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,3 31,10 31,26 18,33 5,26 5,10" stroke="#2ad4ff" stroke-width="2.2" fill="rgba(42,212,255,0.16)"/><rect x="10" y="13" width="16" height="10" rx="2" fill="#2ad4ff"/><circle cx="18" cy="18" r="3" fill="#071525"/></svg>`,
  honeypot: `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,5 29,18 18,31 7,18" stroke="#ffc83b" stroke-width="2.2" fill="rgba(255,200,59,0.2)"/><path d="M9,11 L13,15 M27,11 L23,15 M9,25 L13,21 M27,25 L23,21" stroke="#ff7b29" stroke-width="2.4" stroke-linecap="round"/><circle cx="18" cy="18" r="3.5" fill="#ffc83b"/></svg>`,
  airgap: `<svg viewBox="0 0 36 36" fill="none"><rect x="6" y="6" width="24" height="24" rx="4" stroke="#ff8d3a" stroke-width="2.2" fill="rgba(255,141,58,0.16)"/><path d="M18,5 V14 M18,22 V31 M5,18 H14 M22,18 H31" stroke="#ff8d3a" stroke-width="3"/><circle cx="18" cy="18" r="3.2" fill="#ffd29d"/></svg>`,
  interceptor: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="22" r="9" stroke="#46a8ff" stroke-width="2" fill="rgba(70,168,255,0.16)"/><rect x="14" y="5" width="3" height="17" rx="1.2" fill="#82f0ff"/><rect x="19" y="5" width="3" height="17" rx="1.2" fill="#82f0ff"/><polygon points="18,2 13,8 23,8" fill="#46a8ff"/></svg>`,
  sandbox: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="12" stroke="#b46bff" stroke-width="2" stroke-dasharray="5 3" fill="rgba(180,107,255,0.15)"/><circle cx="18" cy="18" r="6.5" stroke="#44f2ff" stroke-width="2"/><circle cx="18" cy="18" r="2.8" fill="#b46bff"/></svg>`,
  repair: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="12" stroke="#3dff9e" stroke-width="2" fill="rgba(61,255,158,0.15)"/><path d="M18,10 V26 M10,18 H26" stroke="#3dff9e" stroke-width="3.6" stroke-linecap="round"/></svg>`,
  isolator: `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,4 32,18 18,32 4,18" stroke="#ff9d2e" stroke-width="2.2" fill="rgba(255,157,46,0.18)"/><path d="M13,13 L23,23 M23,13 L13,23" stroke="#ff9d2e" stroke-width="2.8" stroke-linecap="round"/></svg>`,
  downgrade: `<svg viewBox="0 0 36 36" fill="none"><rect x="6" y="7" width="24" height="22" rx="4" stroke="#ffd23f" stroke-width="2" fill="rgba(255,210,63,0.16)"/><path d="M18,11 V23 M12,18 L18,24 L24,18" stroke="#ffd23f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  restore: `<svg viewBox="0 0 36 36" fill="none"><path d="M18,5 L29,10 V18 C29,25 24,30 18,32 C12,30 7,25 7,18 V10 Z" stroke="#34f5c5" stroke-width="2.1" fill="rgba(52,245,197,0.16)"/><path d="M13,18 L17,22 L24,14" stroke="#34f5c5" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};

export class HudController {
  constructor(game, renderer, sound, demoDirector) {
    this.game = game;
    this.renderer = renderer;
    this.sound = sound;
    this.demo = demoDirector;

    // Input & Deployment states
    this.camDrag = null; // { mode: 'orbit' | 'pan', lastX, lastY }
    this.activeTool = null; // { kind: 'tower' | 'item', id, viaDrag: boolean }
    this.orienting = null;  // { towerType: 'interceptor', col, row, dirIndex: 2 }
    this.lastPhaseReported = 'playing';
    this.codexTab = 'towers';
    this._inspectorSig = '';
    this._forecastSig = '';

    this._cacheDom();
    this._buildDockCards();
    this._buildMissionDialog();
    this._buildCodexDialog();
    this._bindEvents();
    this.syncAll(true);
  }

  _cacheDom() {
    this.els = {
      mapTitle: document.getElementById('hud-map-title'),
      compute: document.getElementById('hud-compute'),
      intel: document.getElementById('hud-intel'),
      integrity: document.getElementById('hud-integrity'),
      wave: document.getElementById('hud-wave'),
      btnPause: document.getElementById('btn-pause'),
      btnSpeed: document.getElementById('btn-speed'),
      btnResetCam: document.getElementById('btn-reset-cam'),
      btnMute: document.getElementById('btn-mute'),
      volSlider: document.getElementById('slider-volume'),
      btnDemos: document.getElementById('btn-open-demos'),
      btnCodex: document.getElementById('btn-open-codex'),
      btnMissions: document.getElementById('btn-open-missions'),
      btnRestart: document.getElementById('btn-restart'),

      forecastBody: document.getElementById('forecast-body'),
      btnNextWave: document.getElementById('btn-next-wave'),
      syslogList: document.getElementById('syslog-list'),

      inspectorBody: document.getElementById('inspector-body'),
      towerDock: document.getElementById('dock-towers'),
      itemDock: document.getElementById('dock-items'),
      dragGhost: document.getElementById('drag-ghost'),
      orientWidget: document.getElementById('orient-widget'),
      bannerBox: document.getElementById('alert-banner'),

      demoBar: document.getElementById('demo-bar'),
      demoTitle: document.getElementById('demo-bar-title'),
      btnExitDemo: document.getElementById('btn-exit-demo'),
      subtitleBox: document.getElementById('demo-subtitle'),

      missionDialog: document.getElementById('mission-dialog'),
      missionMapsGrid: document.getElementById('mission-maps-grid'),
      missionDemosGrid: document.getElementById('mission-demos-grid'),

      codexDialog: document.getElementById('codex-dialog'),
      codexContent: document.getElementById('codex-content'),

      reportDialog: document.getElementById('report-dialog'),
      reportTitle: document.getElementById('report-title'),
      reportBadge: document.getElementById('report-badge'),
      reportSummary: document.getElementById('report-summary'),
      reportStats: document.getElementById('report-stats'),
      btnReportRestart: document.getElementById('btn-report-restart'),
      btnReportLevels: document.getElementById('btn-report-levels')
    };
  }

  _buildDockCards() {
    this.els.towerDock.innerHTML = '';
    for (const id of TOWER_ORDER) {
      const t = TOWER_CATALOG[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `card-tower-${id}`;
      btn.className = 'deploy-card';
      btn.dataset.kind = 'tower';
      btn.dataset.id = id;
      const nodeHint = t.nodeIntelCost > 0 ? `<span class="card-subcost">节点+${t.nodeIntelCost}情报</span>` : '';
      btn.innerHTML = `
        <div class="card-top">
          <span class="card-icon">${SVG_ICONS[id]}</span>
          <div class="card-cost-col">
            <span class="cost-compute">⚡${t.costCompute}</span>
            ${nodeHint}
          </div>
        </div>
        <div class="card-name">${t.name}</div>
        <div class="card-role">${t.placeLabel}</div>
      `;
      this._attachCardDeployHandlers(btn, 'tower', id, t.name, t.color);
      this.els.towerDock.appendChild(btn);
    }

    this.els.itemDock.innerHTML = '';
    for (const id of ITEM_ORDER) {
      const it = ITEM_CATALOG[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `card-item-${id}`;
      btn.className = 'deploy-card item-card';
      btn.dataset.kind = 'item';
      btn.dataset.id = id;
      const costBadge =
        it.costType === 'intel'
          ? `<span class="cost-intel">◈${it.cost} 情报</span>`
          : `<span class="cost-compute">⚡${it.cost} 算力</span>`;
      btn.innerHTML = `
        <div class="card-top">
          <span class="card-icon">${SVG_ICONS[id]}</span>
          <div class="card-cost-col">${costBadge}</div>
        </div>
        <div class="card-name">${it.name}</div>
        <div class="card-role">${it.targetLabel} · CD ${it.cooldown}s</div>
        <div class="cooldown-mask" data-cd-for="${id}" hidden></div>
      `;
      this._attachCardDeployHandlers(btn, 'item', id, it.name, it.color);
      this.els.itemDock.appendChild(btn);
    }
  }

  _attachCardDeployHandlers(btn, kind, id, label, color) {
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.demo.isActive) return;
      this.sound?.unlock();
      e.preventDefault();
      this.orienting = null;
      this._hideOrientWidget();

      if (this.activeTool && this.activeTool.kind === kind && this.activeTool.id === id && !this.activeTool.viaDrag) {
        this._cancelActiveTool();
        return;
      }

      this.activeTool = { kind, id, label, color, viaDrag: true, startX: e.clientX, startY: e.clientY };
      this._showDragGhost(label, color, e.clientX, e.clientY);
      this.sound?.play('uiClick');
      this._syncCardHighlights();
    });
  }

  _buildMissionDialog() {
    this.els.missionMapsGrid.innerHTML = MAP_ORDER.map((mapId) => {
      const m = MAPS[mapId];
      const boss = BOSS_CATALOG[m.bossId];
      return `
        <article class="mission-card">
          <div class="mission-header">
            <span class="mission-idx">SECTOR 0${m.index}</span>
            <span class="mission-waves">${m.waveCount} 波 · 统领：${boss.name}</span>
          </div>
          <h2 class="mission-name">${m.name}</h2>
          <div class="mission-sub">${m.subtitle}</div>
          <p class="mission-desc">${m.briefing}</p>
          <div class="mission-meta">
            <span>入口：${m.entrances.map((e) => `${e.id}(${e.name})`).join(' / ')}</span>
            <span>核心：${m.exits.map((x) => x.name).join(' & ')}</span>
          </div>
          <button type="button" class="os-btn primary full-btn" data-enter-map="${m.id}">
            进入【${m.name}】部署防线
          </button>
        </article>
      `;
    }).join('');

    const demos = [
      {
        id: 'demo-1',
        title: '演示一 · 分段取舍',
        sector: '分段内网',
        desc: '将网闸拖至西边界节点：预览中入口 A 折向 DMZ 互联与 B 汇流，确认后办公网段的敌人当场掉头北返。'
      },
      {
        id: 'demo-2',
        title: '演示二 · 旁路直通',
        sector: '骨干流域 · 洪峰',
        desc: '洪泛团冲垮汇聚节点上的网闸，C、B 路线改回原数据中心 Y；同时在入口 A 链路投下协议降级显形伪装木马。'
      },
      {
        id: 'demo-3',
        title: '演示三 · 蛰影现身',
        sector: '气隙深层 · 第16波',
        desc: '统领蛰影锁死西侧运维环迫使全线路由收敛；选中平台上的修复进程释放“冗余切换”群体解加密并赋予护盾。'
      }
    ];

    this.els.missionDemosGrid.innerHTML = demos
      .map(
        (d) => `
        <article class="demo-card">
          <div class="demo-tag">${d.sector}</div>
          <h3 class="demo-card-title">${d.title}</h3>
          <p class="demo-card-desc">${d.desc}</p>
          <button type="button" class="os-btn accent full-btn" data-run-demo="${d.id}">
            ▶ 播放实时实战演示
          </button>
        </article>
      `
      )
      .join('');
  }

  _buildCodexDialog() {
    this._renderCodexTab(this.codexTab);
  }

  _renderCodexTab(tab) {
    this.codexTab = tab;
    for (const btn of document.querySelectorAll('[data-codex-tab]')) {
      btn.classList.toggle('active', btn.dataset.codexTab === tab);
    }

    if (tab === 'towers') {
      this.els.codexContent.innerHTML = `<div class="codex-grid">${TOWER_ORDER.map((id) => {
        const t = TOWER_CATALOG[id];
        const lv1 = t.levels[1];
        let lv2Html = '';
        if (lv1.upgradeBranches) {
          const bA = t.levels['2A'];
          const bB = t.levels['2B'];
          lv2Html = `
            <div class="codex-branch"><strong>分支一 [${bA.label}]（⚡${bA.upgradeCompute} + ◈${bA.upgradeIntel}）：</strong>${bA.desc}</div>
            <div class="codex-branch"><strong>分支二 [${bB.label}]（⚡${bB.upgradeCompute} + ◈${bB.upgradeIntel}）：</strong>${bB.desc}</div>
          `;
        } else {
          const lv2 = t.levels[2];
          lv2Html = `<div class="codex-branch"><strong>2级升级 [${lv2.label}]（⚡${lv1.upgradeCompute}）：</strong>${lv2.desc}</div>`;
        }
        const skillHtml = t.skill
          ? `<div class="codex-skill"><strong>主动技能【${t.skill.name}】（冷却 ${t.skill.cooldown}s）：</strong>${t.skill.desc}</div>`
          : '';
        return `
          <section class="codex-card">
            <div class="codex-head">
              <span class="card-icon">${SVG_ICONS[id]}</span>
              <div>
                <h3>${t.name} <small>${t.codeName}</small></h3>
                <div class="codex-meta">${t.role} · 部署：${t.placeLabel} · 算力 ${t.costCompute}${t.nodeIntelCost ? ` (+${t.nodeIntelCost}情报隔离)` : ''}</div>
              </div>
            </div>
            <p>${t.summary}</p>
            <div class="codex-branch"><strong>1级 [${lv1.label}]：</strong>${lv1.desc}</div>
            ${lv2Html}
            ${skillHtml}
          </section>
        `;
      }).join('')}</div>`;
    } else if (tab === 'threats') {
      const enemiesHtml = ENEMY_ORDER.map((id) => {
        const e = ENEMY_CATALOG[id];
        return `
          <section class="codex-card">
            <div class="codex-head">
              <span class="threat-dot" style="background:${e.color}"></span>
              <div>
                <h3>${e.name} <small>${e.codeName}</small></h3>
                <div class="codex-meta">${e.role} · HP ${e.maxHp} · 护甲 ${e.armor} · 阻挡占用 ${e.flying ? '飞行无视' : e.blockCost}</div>
              </div>
            </div>
            <p>${e.summary}</p>
          </section>
        `;
      }).join('');

      const bossesHtml = BOSS_ORDER.map((id) => {
        const b = BOSS_CATALOG[id];
        return `
          <section class="codex-card boss-codex">
            <div class="codex-head">
              <span class="threat-dot boss" style="background:${b.color}"></span>
              <div>
                <h3>${b.title}</h3>
                <div class="codex-meta">HP ${b.maxHp} · 护甲 ${b.armor} · 中枢威胁 -${b.coreDamage}</div>
              </div>
            </div>
            <p>${b.summary}</p>
            ${b.stages.map((s) => `<div class="codex-branch"><strong>${s.name}：</strong>${s.desc}</div>`).join('')}
          </section>
        `;
      }).join('');

      this.els.codexContent.innerHTML = `<div class="codex-grid">${enemiesHtml}${bossesHtml}</div>`;
    } else {
      const itemsHtml = ITEM_ORDER.map((id) => {
        const it = ITEM_CATALOG[id];
        return `
          <section class="codex-card">
            <div class="codex-head">
              <span class="card-icon">${SVG_ICONS[id]}</span>
              <div>
                <h3>道具 · ${it.name}</h3>
                <div class="codex-meta">投放：${it.targetLabel} · 消耗：${it.cost}${it.costType === 'intel' ? '情报' : '算力'} · 冷却 ${it.cooldown}s</div>
              </div>
            </div>
            <p>${it.summary}</p>
          </section>
        `;
      }).join('');

      const terrainsHtml = ['L', 'O', 'P', 'N', '#', '~', '='].map((k) => {
        const tr = TERRAIN_CATALOG[k];
        return `
          <section class="codex-card">
            <h3>地形 · ${tr.name} <small>${tr.tag}</small></h3>
            <p>${tr.summary}</p>
          </section>
        `;
      }).join('');

      const statusHtml = STATUS_CATALOG.map(
        (s) => `
          <section class="codex-card">
            <h3 style="color:${s.color}">状态 · ${s.name} <small>${s.target}</small></h3>
            <p>${s.desc}</p>
          </section>
        `
      ).join('');

      this.els.codexContent.innerHTML = `<div class="codex-grid">${itemsHtml}${statusHtml}${terrainsHtml}</div>`;
    }
  }

  // =========================================================================
  // EVENT BINDINGS (BLENDER VIEWPORT, DRAG-AND-DROP, DIALOGS & CONTROLS)
  // =========================================================================

  _bindEvents() {
    const unlockAudio = () => this.sound?.unlock();
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });

    const canvas = this.renderer.glCanvas;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Blender Camera & Left-Click Scene Picking / Placement
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 1) {
        // Middle mouse: Orbit (or Shift + MMB Pan!)
        e.preventDefault();
        this.camDrag = {
          mode: e.shiftKey ? 'pan' : 'orbit',
          lastX: e.clientX,
          lastY: e.clientY
        };
        canvas.setPointerCapture?.(e.pointerId);
        return;
      }

      if (e.button === 2) {
        // Right click cancels pending placement or orientation
        e.preventDefault();
        this._cancelActiveTool();
        this._cancelOrientation();
        return;
      }

      if (e.button === 0 && !this.demo.isActive) {
        if (this.orienting) {
          this._confirmOrientation();
          return;
        }
        if (this.activeTool && !this.activeTool.viaDrag) {
          this._tryExecuteToolAtScreen(e.clientX, e.clientY);
          return;
        }

        const picked = this.renderer.pickSceneObject(e.clientX, e.clientY, this.game);
        if (!picked) {
          this.game.selected = null;
        } else if (picked.kind === 'tower') {
          this.game.selected = { kind: 'tower', id: picked.tower.id };
          this.sound?.play('uiClick');
        } else if (picked.kind === 'enemy') {
          this.game.selected = { kind: 'enemy', id: picked.enemy.id };
          this.sound?.play('uiClick');
        } else if (picked.kind === 'tile') {
          const tw = this.game.getTowerAt(picked.col, picked.row);
          if (tw) {
            this.game.selected = { kind: 'tower', id: tw.id };
          } else {
            this.game.selected = { kind: 'tile', col: picked.col, row: picked.row };
          }
          this.sound?.play('uiClick');
        }
        this.syncInspector(true);
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (this.camDrag) {
        const dx = e.clientX - this.camDrag.lastX;
        const dy = e.clientY - this.camDrag.lastY;
        this.camDrag.lastX = e.clientX;
        this.camDrag.lastY = e.clientY;
        if (this.camDrag.mode === 'pan' || e.shiftKey) {
          this.renderer.panCamera(dx, dy);
        } else {
          this.renderer.orbitCamera(dx, dy);
        }
        if (this.orienting) this._positionOrientWidget();
        return;
      }

      if (this.demo.isActive) return;

      // Live mouse-aiming while setting Interceptor orientation!
      if (this.orienting) {
        const hit = this.renderer.pickWorldAtScreen(e.clientX, e.clientY, 0.42);
        if (hit) {
          const tw = gridToWorld(this.game.mapDef, this.orienting.col, this.orienting.row, 0.42);
          const dx = hit[0] - tw[0];
          const dz = hit[2] - tw[2];
          if (Math.hypot(dx, dz) > 0.25) {
            let dirIdx = 2;
            if (Math.abs(dx) > Math.abs(dz)) dirIdx = dx > 0 ? 1 : 3;
            else dirIdx = dz > 0 ? 2 : 0;
            this.orienting.dirIndex = dirIdx;
            this.game.setPreview({
              kind: 'tower',
              towerType: this.orienting.towerType,
              col: this.orienting.col,
              row: this.orienting.row,
              dirIndex: dirIdx
            });
            this._syncOrientButtons();
          }
        }
        return;
      }

      if (this.activeTool) {
        this._moveDragGhost(e.clientX, e.clientY);
        this._updatePreviewAtScreen(e.clientX, e.clientY);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (e.button === 1 && this.camDrag) {
        this.camDrag = null;
        return;
      }
      if (e.button === 0 && this.activeTool && this.activeTool.viaDrag) {
        const moved = Math.hypot(e.clientX - this.activeTool.startX, e.clientY - this.activeTool.startY);
        const onCanvas = this._isPointOverCanvas(e.clientX, e.clientY);
        if (moved < 10 && !onCanvas) {
          // Clicked card in dock -> stay armed in click-to-place mode!
          this.activeTool.viaDrag = false;
          this._hideDragGhost();
        } else if (onCanvas) {
          this._tryExecuteToolAtScreen(e.clientX, e.clientY);
        } else {
          this._cancelActiveTool();
        }
      }
    });

    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.renderer.zoomCamera(e.deltaY);
        if (this.orienting) this._positionOrientWidget();
      },
      { passive: false }
    );

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.orienting || this.activeTool) {
          this._cancelActiveTool();
          this._cancelOrientation();
        }
      } else if (e.key === ' ' && !this._anyModalOpen()) {
        e.preventDefault();
        this._togglePause();
      } else if ((e.key === 'r' || e.key === 'R') && !this._anyModalOpen()) {
        this.renderer.resetCamera();
      }
    });

    // Top Bar Controls
    this.els.btnPause.addEventListener('click', () => this._togglePause());
    this.els.btnSpeed.addEventListener('click', () => {
      this.game.speed = this.game.speed === 1 ? 2 : 1;
      this.sound?.play('uiClick');
      this.syncTopBar();
    });
    this.els.btnResetCam.addEventListener('click', () => {
      this.renderer.resetCamera();
      this.sound?.play('uiClick');
    });
    this.els.btnMute.addEventListener('click', () => {
      this.sound.toggleMute();
      this.syncTopBar();
    });
    this.els.volSlider.addEventListener('input', (e) => {
      this.sound.setVolume(Number(e.target.value) / 100);
      if (this.sound.muted && Number(e.target.value) > 0) {
        this.sound.setMuted(false);
      }
      this.syncTopBar();
    });

    this.els.btnRestart.addEventListener('click', () => {
      if (this.demo.isActive) {
        this.demo.stopDemo(true);
      } else {
        this.game.loadMap(this.game.mapId);
        this.renderer.resetCamera();
      }
      this.lastPhaseReported = 'playing';
      this.sound?.play('uiClick');
      this.syncAll(true);
    });

    this.els.btnNextWave.addEventListener('click', () => {
      if (!this.demo.isActive && this.game.startNextWaveEarly()) {
        this.sound?.play('uiClick');
        this.syncAll(true);
      }
    });

    this.els.btnExitDemo.addEventListener('click', () => {
      this.demo.stopDemo(true);
      this.sound?.play('uiClick');
    });

    // Orientation Widget buttons
    this.els.orientWidget.addEventListener('click', (e) => {
      const dirBtn = e.target.closest('[data-orient-dir]');
      if (dirBtn && this.orienting) {
        this.orienting.dirIndex = Number(dirBtn.dataset.orientDir);
        this.game.setPreview({
          kind: 'tower',
          towerType: this.orienting.towerType,
          col: this.orienting.col,
          row: this.orienting.row,
          dirIndex: this.orienting.dirIndex
        });
        this._syncOrientButtons();
        this._confirmOrientation();
        return;
      }
      if (e.target.closest('[data-orient-cancel]')) {
        this._cancelOrientation();
      }
    });

    // Modals (using native <dialog>.showModal() per modern-web-guidance!)
    this.els.btnMissions.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this.openDialog(this.els.missionDialog);
    });
    this.els.btnDemos.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this.openDialog(this.els.missionDialog);
      document.getElementById('demos-section-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    this.els.btnCodex.addEventListener('click', () => {
      this.sound?.play('uiClick');
      this._renderCodexTab(this.codexTab);
      this.openDialog(this.els.codexDialog);
    });

    this.els.missionDialog.addEventListener('click', (e) => {
      const mapBtn = e.target.closest('[data-enter-map]');
      if (mapBtn) {
        const mapId = mapBtn.dataset.enterMap;
        this.els.missionDialog.close();
        if (this.demo.isActive) this.demo.stopDemo(false);
        this.game.loadMap(mapId);
        this.lastPhaseReported = 'playing';
        this.renderer.resetCamera();
        this.sound?.play('deploy');
        this.syncAll(true);
        return;
      }
      const demoBtn = e.target.closest('[data-run-demo]');
      if (demoBtn) {
        const runId = demoBtn.dataset.runDemo;
        this.els.missionDialog.close();
        this.demo.startInteractiveDemo(runId);
        this.sound?.play('uiClick');
      }
    });

    this.els.codexDialog.addEventListener('click', (e) => {
      const tabBtn = e.target.closest('[data-codex-tab]');
      if (tabBtn) {
        this.sound?.play('uiClick');
        this._renderCodexTab(tabBtn.dataset.codexTab);
      }
    });

    this.els.btnReportRestart.addEventListener('click', () => {
      this.els.reportDialog.close();
      this.game.loadMap(this.game.mapId);
      this.lastPhaseReported = 'playing';
      this.renderer.resetCamera();
      this.sound?.play('deploy');
      this.syncAll(true);
    });

    this.els.btnReportLevels.addEventListener('click', () => {
      this.els.reportDialog.close();
      this.openDialog(this.els.missionDialog);
    });

    // Inspector Dynamic Action Delegation
    this.els.inspectorBody.addEventListener('click', (e) => {
      if (this.demo.isActive) return;
      const upgBtn = e.target.closest('[data-upgrade-tower]');
      if (upgBtn) {
        const tid = Number(upgBtn.dataset.upgradeTower);
        const branch = upgBtn.dataset.branch || null;
        const res = this.game.upgradeTower(tid, branch);
        if (!res.ok && res.reason) this.game.showBanner(res.reason, 'warn', 2.2);
        this.syncAll(true);
        return;
      }
      const skillBtn = e.target.closest('[data-cast-skill]');
      if (skillBtn) {
        const tid = Number(skillBtn.dataset.castSkill);
        const res = this.game.castTowerSkill(tid);
        if (!res.ok && res.reason) this.game.showBanner(res.reason, 'warn', 2.2);
        this.syncAll(true);
        return;
      }
      const retBtn = e.target.closest('[data-retire-tower]');
      if (retBtn) {
        const tid = Number(retBtn.dataset.retireTower);
        this.game.retireTower(tid);
        this.syncAll(true);
      }
    });

    // Fallback light-dismiss for dialog[closedby="any"] on browsers without native closedBy
    if (typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => {
          pressedOutside = outside(e, dialog);
        });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e, dialog)) dialog.close();
        });
      }
    }
  }

  openDialog(dlg) {
    if (!dlg || dlg.open) return;
    dlg.showModal();
  }

  closeModals() {
    for (const d of [this.els.missionDialog, this.els.codexDialog, this.els.reportDialog]) {
      if (d && d.open) d.close();
    }
    this._cancelActiveTool();
    this._cancelOrientation();
  }

  _anyModalOpen() {
    return Boolean(this.els.missionDialog?.open || this.els.codexDialog?.open || this.els.reportDialog?.open);
  }

  _togglePause() {
    this.game.paused = !this.game.paused;
    this.sound?.play('uiClick');
    this.syncTopBar();
  }

  // =========================================================================
  // TOOL DEPLOYMENT & INTERCEPTOR ORIENTATION FLOW
  // =========================================================================

  _isPointOverCanvas(x, y) {
    const el = document.elementFromPoint(x, y);
    return el === this.renderer.glCanvas || el === this.renderer.overlayCanvas;
  }

  _pickGridTileForTool(clientX, clientY, tool) {
    // Platform towers pick cleanly on the elevated y = 0.42 plane first
    if (tool.kind === 'tower') {
      const def = TOWER_CATALOG[tool.id];
      if (def?.placeOn.includes('P')) {
        const wp = this.renderer.pickWorldAtScreen(clientX, clientY, 0.42);
        if (wp) {
          const col = Math.round(wp[0] + (this.game.mapDef.cols - 1) * 0.5);
          const row = Math.round(wp[2] + (this.game.mapDef.rows - 1) * 0.5);
          const t = this.game.getTile(col, row);
          if (t && t.type === 'P') return t;
        }
      }
    }
    const wg = this.renderer.pickWorldAtScreen(clientX, clientY, 0.05);
    if (!wg) return null;
    const col = Math.round(wg[0] + (this.game.mapDef.cols - 1) * 0.5);
    const row = Math.round(wg[2] + (this.game.mapDef.rows - 1) * 0.5);
    return this.game.getTile(col, row);
  }

  _updatePreviewAtScreen(clientX, clientY) {
    if (!this.activeTool) return;
    if (!this._isPointOverCanvas(clientX, clientY)) {
      this.game.setPreview(null);
      return;
    }
    const tile = this._pickGridTileForTool(clientX, clientY, this.activeTool);
    if (!tile) {
      this.game.setPreview(null);
      return;
    }
    if (this.activeTool.kind === 'tower') {
      this.game.setPreview({
        kind: 'tower',
        towerType: this.activeTool.id,
        col: tile.col,
        row: tile.row,
        dirIndex: 2
      });
    } else {
      this.game.setPreview({
        kind: 'item',
        itemId: this.activeTool.id,
        col: tile.col,
        row: tile.row
      });
    }
  }

  _tryExecuteToolAtScreen(clientX, clientY) {
    if (!this.activeTool) return;
    const tool = this.activeTool;
    const tile = this._pickGridTileForTool(clientX, clientY, tool);
    this._hideDragGhost();

    if (!tile) {
      this._cancelActiveTool();
      return;
    }

    if (tool.kind === 'tower') {
      const def = TOWER_CATALOG[tool.id];
      if (def.directional) {
        const check = this.game.evaluateAction({
          kind: 'tower',
          towerType: tool.id,
          col: tile.col,
          row: tile.row,
          dirIndex: 2
        });
        if (!check.valid) {
          this.game._handleRejectedAction(tile.col, tile.row, check);
          this._cancelActiveTool();
          return;
        }
        // Enter Interceptor Orientation Selection!
        this.activeTool = null;
        this._syncCardHighlights();
        this.orienting = { towerType: tool.id, col: tile.col, row: tile.row, dirIndex: 2 };
        this.game.setPreview({
          kind: 'tower',
          towerType: tool.id,
          col: tile.col,
          row: tile.row,
          dirIndex: 2
        });
        this._showOrientWidget();
        return;
      }

      this.game.deployTower(tool.id, tile.col, tile.row, 2);
      this._cancelActiveTool();
      this.syncAll(true);
      return;
    }

    if (tool.kind === 'item') {
      this.game.useItem(tool.id, tile.col, tile.row);
      this._cancelActiveTool();
      this.syncAll(true);
    }
  }

  _showOrientWidget() {
    this.els.orientWidget.hidden = false;
    this._syncOrientButtons();
    this._positionOrientWidget();
  }

  _positionOrientWidget() {
    if (!this.orienting || this.els.orientWidget.hidden) return;
    const w = gridToWorld(this.game.mapDef, this.orienting.col, this.orienting.row, 0.55);
    const sp = projectWorldToScreen(w, this.renderer.camera.viewProj, this.renderer.width, this.renderer.height);
    if (!sp) return;
    this.els.orientWidget.style.left = `${Math.round(sp.x)}px`;
    this.els.orientWidget.style.top = `${Math.round(sp.y)}px`;
  }

  _syncOrientButtons() {
    if (!this.orienting) return;
    for (const b of this.els.orientWidget.querySelectorAll('[data-orient-dir]')) {
      b.classList.toggle('active', Number(b.dataset.orientDir) === this.orienting.dirIndex);
    }
  }

  _confirmOrientation() {
    if (!this.orienting) return;
    const { towerType, col, row, dirIndex } = this.orienting;
    this.orienting = null;
    this._hideOrientWidget();
    this.game.deployTower(towerType, col, row, dirIndex);
    this.syncAll(true);
  }

  _cancelOrientation() {
    this.orienting = null;
    this._hideOrientWidget();
    this.game.setPreview(null);
  }

  _hideOrientWidget() {
    if (this.els.orientWidget) this.els.orientWidget.hidden = true;
  }

  _cancelActiveTool() {
    this.activeTool = null;
    this._hideDragGhost();
    this.game.setPreview(null);
    this._syncCardHighlights();
  }

  _showDragGhost(label, color, x, y) {
    const g = this.els.dragGhost;
    g.textContent = `部署 · ${label}`;
    g.style.borderColor = color;
    g.style.color = color;
    g.hidden = false;
    this._moveDragGhost(x, y);
  }

  _moveDragGhost(x, y) {
    const g = this.els.dragGhost;
    if (g.hidden) return;
    g.style.left = `${x + 16}px`;
    g.style.top = `${y + 16}px`;
  }

  _hideDragGhost() {
    this.els.dragGhost.hidden = true;
  }

  _syncCardHighlights() {
    for (const btn of document.querySelectorAll('.deploy-card')) {
      const match =
        this.activeTool && btn.dataset.kind === this.activeTool.kind && btn.dataset.id === this.activeTool.id;
      btn.classList.toggle('armed', Boolean(match));
    }
  }

  // =========================================================================
  // REACTIVE HUD SYNCHRONIZATION
  // =========================================================================

  setSubtitle(text) {
    if (!text) {
      this.els.subtitleBox.hidden = true;
      this.els.subtitleBox.textContent = '';
    } else {
      this.els.subtitleBox.hidden = false;
      this.els.subtitleBox.textContent = text;
    }
  }

  setDemoHudState(active, title = '') {
    this.els.demoBar.hidden = !active;
    this.els.demoTitle.textContent = title;
  }

  syncAll(force = false) {
    this.syncTopBar();
    this.syncDockAffordability();
    this.syncForecastAndLogs(force);
    this.syncInspector(force);
    this.syncBannerAndPhase();
  }

  syncTopBar() {
    const g = this.game;
    this.els.mapTitle.textContent = `0${g.mapDef.index} · ${g.mapDef.name}`;
    this.els.compute.textContent = Math.floor(g.compute);
    this.els.intel.textContent = Math.floor(g.intel);
    this.els.integrity.textContent = `${g.integrity} / ${g.maxIntegrity}`;
    this.els.integrity.parentElement.classList.toggle('low-hp', g.integrity <= 6);

    const wNum = Math.min(g.mapDef.waveCount, g.currentWaveIndex + 1);
    this.els.wave.textContent = `第 ${wNum} / ${g.mapDef.waveCount} 波`;

    this.els.btnPause.textContent = g.paused ? '▶ 继续' : '⏸ 暂停';
    this.els.btnPause.classList.toggle('active', g.paused);
    this.els.btnSpeed.textContent = `${g.speed}× 速度`;
    this.els.btnSpeed.classList.toggle('active', g.speed > 1);
    this.els.btnMute.textContent = this.sound.muted ? '🔇 静音' : '🔊 音效';
  }

  syncDockAffordability() {
    const g = this.game;
    for (const id of TOWER_ORDER) {
      const def = TOWER_CATALOG[id];
      const btn = document.getElementById(`card-tower-${id}`);
      if (!btn) continue;
      const needIntel = id === 'airgap' ? def.nodeIntelCost : 0;
      const ok = g.compute >= def.costCompute && g.intel >= needIntel;
      btn.classList.toggle('unaffordable', !ok);
    }

    for (const id of ITEM_ORDER) {
      const it = ITEM_CATALOG[id];
      const btn = document.getElementById(`card-item-${id}`);
      if (!btn) continue;
      const cd = g.itemCooldowns[id] || 0;
      const afford = it.costType === 'intel' ? g.intel >= it.cost : g.compute >= it.cost;
      btn.classList.toggle('unaffordable', !afford || cd > 0.05);
      const mask = btn.querySelector('[data-cd-for]');
      if (mask) {
        if (cd > 0.05) {
          mask.hidden = false;
          mask.textContent = `${cd.toFixed(1)}s`;
        } else {
          mask.hidden = true;
        }
      }
    }
  }

  syncForecastAndLogs(force = false) {
    const g = this.game;
    const waveDef = g.mapDef.waves[g.currentWaveIndex];

    // Next-wave button state
    if (g.waveState === 'prep' && !g.demoMode) {
      this.els.btnNextWave.hidden = false;
      this.els.btnNextWave.textContent = `立即迎击第 ${waveDef.wave} 波 (${Math.ceil(g.prepTimer)}s)`;
    } else {
      this.els.btnNextWave.hidden = true;
    }

    const routeSig = g.mapDef.entrances.map((e) => `${e.id}:${g.routes[e.id]?.exitId || '-'}`).join('|');
    const sig = `${g.mapId}:${g.currentWaveIndex}:${g.waveState}:${routeSig}:${g.logs[0]?.id || 0}`;
    if (!force && sig === this._forecastSig) return;
    this._forecastSig = sig;

    if (waveDef) {
      const byEnt = {};
      for (const ent of g.mapDef.entrances) byEnt[ent.id] = [];
      for (const grp of waveDef.groups) {
        const spec = grp.isBoss ? BOSS_CATALOG[grp.type] : ENEMY_CATALOG[grp.type];
        if (!byEnt[grp.entrance]) byEnt[grp.entrance] = [];
        byEnt[grp.entrance].push({
          name: spec.name,
          count: grp.count,
          color: spec.color,
          isBoss: Boolean(grp.isBoss)
        });
      }

      this.els.forecastBody.innerHTML = `
        <div class="forecast-wave-title">
          <span>第 ${waveDef.wave} 波 · ${waveDef.title}</span>
          <span class="wave-badge ${waveDef.isBossWave ? 'danger' : ''}">${
            g.waveState === 'prep' ? '流量汇聚中' : '交战进行中'
          }</span>
        </div>
        ${g.mapDef.entrances
          .map((ent) => {
            const list = byEnt[ent.id] || [];
            const dst = g.routes[ent.id]?.exitId || '阻断';
            const chips =
              list.length > 0
                ? list
                    .map(
                      (th) =>
                        `<span class="threat-chip ${th.isBoss ? 'boss-chip' : ''}" style="border-color:${th.color}">${th.name} ×${th.count}</span>`
                    )
                    .join('')
                : `<span class="threat-none">正常业务流</span>`;
            return `
              <div class="forecast-ent-row">
                <div class="ent-head">
                  <span class="ent-dot" style="background:${ent.color}"></span>
                  <strong>入口 ${ent.id} · ${ent.name}</strong>
                  <span class="ent-dst">路由 → ${dst}</span>
                </div>
                <div class="ent-chips">${chips}</div>
              </div>
            `;
          })
          .join('')}
      `;
    }

    this.els.syslogList.innerHTML = g.logs
      .slice(0, 8)
      .map(
        (lg) => `
        <div class="log-line log-${lg.level.toLowerCase()}">
          <span class="log-time">${lg.stamp}</span>
          <span>${lg.text}</span>
        </div>
      `
      )
      .join('');
  }

  syncInspector(force = false) {
    const g = this.game;
    const sel = g.selected;

    if (!sel) {
      const sig = 'empty';
      if (!force && this._inspectorSig === sig) return;
      this._inspectorSig = sig;
      this.els.inspectorBody.innerHTML = `
        <div class="insp-empty">
          <div class="insp-title">战术检视终端</div>
          <p>左键点选场上的<strong>己方设备</strong>、<strong>入侵威胁</strong>或<strong>网络节点</strong>查看实时状态与操作。</p>
          <ul class="insp-tips">
            <li><strong>中键拖动</strong>：环绕旋转三维视角</li>
            <li><strong>Shift + 中键</strong>：平移战场中心</li>
            <li><strong>滚轮缩放</strong>：推近检视细节 / 拉远统筹全局</li>
            <li><strong>拖拽卡片</strong>：部署前实时预览各入口改道路线</li>
          </ul>
        </div>
      `;
      return;
    }

    if (sel.kind === 'tower') {
      const tw = g.towers.find((t) => t.id === sel.id);
      if (!tw) {
        g.selected = null;
        this.syncInspector(true);
        return;
      }
      const def = TOWER_CATALOG[tw.type];
      const st = g.getTowerStats(tw);
      const refund = Math.round(tw.spentCompute * 0.6);
      const sig = `tw:${tw.id}:${tw.level}:${tw.branch}:${Math.round(tw.hp)}:${Math.round(tw.shield)}:${tw.encryptTimer > 0 ? Math.ceil(tw.encryptTimer) : 0}:${Math.ceil(tw.skillCooldown)}:${Math.floor(g.compute)}:${Math.floor(g.intel)}:${tw.blockedEnemyIds.length}`;
      if (!force && this._inspectorSig === sig) return;
      this._inspectorSig = sig;

      let upgradeHtml = '';
      if (tw.level === 1) {
        const lv1 = def.levels[1];
        if (lv1.upgradeBranches) {
          const bA = def.levels['2A'];
          const bB = def.levels['2B'];
          upgradeHtml = `
            <div class="branch-choice-box">
              <div class="branch-title">二选一专精分支升级：</div>
              <button type="button" class="os-btn branch-btn" data-upgrade-tower="${tw.id}" data-branch="2A">
                <div><strong>${bA.branchName}</strong> <span>⚡${bA.upgradeCompute} + ◈${bA.upgradeIntel}</span></div>
                <small>${bA.desc}</small>
              </button>
              <button type="button" class="os-btn branch-btn" data-upgrade-tower="${tw.id}" data-branch="2B">
                <div><strong>${bB.branchName}</strong> <span>⚡${bB.upgradeCompute} + ◈${bB.upgradeIntel}</span></div>
                <small>${bB.desc}</small>
              </button>
            </div>
          `;
        } else {
          const lv2 = def.levels[2];
          upgradeHtml = `
            <button type="button" class="os-btn primary full-btn" data-upgrade-tower="${tw.id}">
              ▲ 升至 2 级【${lv2.label}】（⚡${lv1.upgradeCompute} 算力）
            </button>
          `;
        }
      }

      let skillHtml = '';
      if (def.skill) {
        const cd = tw.skillCooldown;
        const enc = tw.encryptTimer > 0;
        const disabled = cd > 0.05 || enc;
        const label = enc
          ? `🔒 已加密无法释放【${def.skill.name}】`
          : cd > 0.05
            ? `主动技能【${def.skill.name}】冷却 ${cd.toFixed(1)}s`
            : `✦ 释放【${def.skill.name}】`;
        skillHtml = `
          <button type="button" id="btn-cast-skill" class="os-btn accent full-btn" data-cast-skill="${tw.id}" ${disabled ? 'disabled' : ''}>
            ${label}
          </button>
        `;
      }

      this.els.inspectorBody.innerHTML = `
        <div class="insp-card">
          <div class="insp-head">
            <span class="card-icon">${SVG_ICONS[tw.type]}</span>
            <div>
              <div class="insp-name">${def.name} · ${st.label}</div>
              <div class="insp-sub">${def.role}${tw.onNode ? ' · 已隔离节点' : ''}</div>
            </div>
          </div>
          <div class="insp-bars">
            <div class="bar-row"><span>耐久</span><strong>${Math.ceil(tw.hp)} / ${tw.maxHp}${tw.shield > 0 ? ` (+🛡${Math.ceil(tw.shield)})` : ''}</strong></div>
            <div class="mini-bar"><i style="width:${Math.round((tw.hp / tw.maxHp) * 100)}%;background:${def.color}"></i></div>
          </div>
          ${tw.encryptTimer > 0 ? `<div class="status-warn">🔒 勒索加密锁定中（剩余 ${tw.encryptTimer.toFixed(1)}s）：暂停攻击/治疗/技能，阻挡与节点隔离仍有效。</div>` : ''}
          <p class="insp-desc">${st.desc}</p>
          <div class="insp-kv">
            <span>护甲：${st.armor}</span>
            ${st.blockCap > 0 ? `<span>阻挡：${tw.blockedEnemyIds.length} / ${st.blockCap}</span>` : ''}
            ${def.directional ? `<span>朝向：${CARDINAL_DIRS[tw.dirIndex % 4].label}侧扇区</span>` : ''}
            <span>战果：${tw.type === 'repair' ? `累计修复 ${Math.round(tw.totalHealed)}` : `歼灭 ${tw.kills}`}</span>
          </div>
          <div class="insp-actions">
            ${skillHtml}
            ${upgradeHtml}
            <button type="button" class="os-btn danger-ghost full-btn" data-retire-tower="${tw.id}">
              撤下设备（退还 +${refund} 算力）
            </button>
          </div>
        </div>
      `;
      return;
    }

    if (sel.kind === 'enemy') {
      const e = g.enemies.find((en) => en.id === sel.id && !en.dead);
      if (!e) {
        g.selected = null;
        this.syncInspector(true);
        return;
      }
      const spec = e.isBoss ? BOSS_CATALOG[e.type] : ENEMY_CATALOG[e.type];
      const sig = `en:${e.id}:${Math.round(e.hp)}:${Math.round(e.shield)}:${e.revealed}:${e.stage}:${e.snareTimer > 0}:${e.slowTimer > 0}`;
      if (!force && this._inspectorSig === sig) return;
      this._inspectorSig = sig;

      const stageInfo = e.isBoss ? spec.stages.find((s) => s.id === e.stage) : null;
      this.els.inspectorBody.innerHTML = `
        <div class="insp-card">
          <div class="insp-head">
            <span class="threat-dot ${e.isBoss ? 'boss' : ''}" style="background:${spec.color}"></span>
            <div>
              <div class="insp-name">${e.isBoss ? spec.title : spec.name}</div>
              <div class="insp-sub">${e.isBoss ? stageInfo?.name || '统领威胁' : spec.role}</div>
            </div>
          </div>
          <div class="insp-bars">
            <div class="bar-row"><span>生命</span><strong>${Math.ceil(e.hp)} / ${e.maxHp}${e.shield > 0 ? ` (+护盾 ${Math.ceil(e.shield)})` : ''}</strong></div>
            <div class="mini-bar"><i style="width:${Math.round((e.hp / e.maxHp) * 100)}%;background:${spec.color}"></i></div>
          </div>
          <div class="insp-kv">
            <span>护甲：${e.armor}</span>
            <span>移速：${e.speed}</span>
            <span>状态：${!e.revealed ? '伪装潜伏中' : '已显形可锁定'}${e.snareTimer > 0 ? ' · 诱捕定身' : e.slowTimer > 0 ? ' · 减速中' : ''}</span>
          </div>
          <p class="insp-desc">${stageInfo ? stageInfo.desc : spec.summary}</p>
        </div>
      `;
      return;
    }

    if (sel.kind === 'tile') {
      const tile = g.getTile(sel.col, sel.row);
      if (!tile) return;
      const tr = TERRAIN_CATALOG[tile.type] || TERRAIN_CATALOG['#'];
      const sig = `tl:${tile.key}:${tile.isolated}:${Math.ceil(tile.bypassCooldown)}:${Math.ceil(tile.downgradeTimer)}:${Math.ceil(tile.bossLockTimer)}`;
      if (!force && this._inspectorSig === sig) return;
      this._inspectorSig = sig;

      let extra = '';
      if (tile.type === 'N') {
        const stTxt = tile.isolatorItem
          ? `应急隔离中（耐久 ${Math.ceil(tile.isolatorItem.hp)} / 剩余 ${tile.isolatorItem.timer.toFixed(1)}s）`
          : tile.isolated
            ? '已隔离（截断通行 · 交战驻守产出情报）'
            : tile.bypassCooldown > 0
              ? `旁路直通 · 再次隔离冷却 ${tile.bypassCooldown.toFixed(1)}s`
              : '直通（可部署防火墙 / 网闸 / 应急隔离器）';
        extra = `
          <div class="status-note"><strong>${tile.nodeName || '交换节点'}：</strong>${stTxt}</div>
          <p class="insp-desc">${tile.nodeDesc || ''}</p>
        `;
      }
      if (tile.downgradeTimer > 0) {
        extra += `<div class="status-warn">协议降级生效中（剩余 ${tile.downgradeTimer.toFixed(1)}s）：移速 52% 并强制揭露伪装。</div>`;
      }
      if (tile.bossLockTimer > 0) {
        extra += `<div class="status-warn">敌方链路封锁中（剩余 ${tile.bossLockTimer.toFixed(1)}s）：此路段暂时无法通行。</div>`;
      }

      this.els.inspectorBody.innerHTML = `
        <div class="insp-card">
          <div class="insp-name">${tr.name} <small>(${tile.col}, ${tile.row})</small></div>
          <div class="insp-sub">${tr.tag}</div>
          ${extra}
          <p class="insp-desc">${tr.summary}</p>
        </div>
      `;
    }
  }

  syncBannerAndPhase() {
    const g = this.game;
    if (g.bannerAlert) {
      this.els.bannerBox.hidden = false;
      this.els.bannerBox.className = `alert-banner ${g.bannerAlert.level}`;
      this.els.bannerBox.textContent = g.bannerAlert.text;
    } else {
      this.els.bannerBox.hidden = true;
    }

    if (g.phase !== this.lastPhaseReported && (g.phase === 'victory' || g.phase === 'defeat') && !g.demoMode) {
      this.lastPhaseReported = g.phase;
      this._showIncidentReport(g.phase === 'victory');
    }
  }

  _showIncidentReport(isVictory) {
    const g = this.game;
    this.els.reportBadge.textContent = isVictory ? 'RESOLVED // 入侵阻断成功' : 'CRITICAL // 中枢防线失守';
    this.els.reportBadge.className = `report-badge ${isVictory ? 'win' : 'lose'}`;
    this.els.reportTitle.textContent = `汐域安全事件报告 — ${g.mapDef.name}`;
    this.els.reportSummary.textContent = isVictory
      ? `守护进程已在维持全入口正常业务连通的前提下，完整抵御攻击组织“蛰影”共 ${g.mapDef.waveCount} 波入侵流量，核心数据完整度保持在 ${g.integrity} / ${g.maxIntegrity}。`
      : `恶意载荷突破最后节点涌入中枢，导致全域核心数据完整度归零。建议复盘节点隔离时机、沙箱显形覆盖与修复进程“冗余切换”释放节奏。`;

    this.els.reportStats.innerHTML = `
      <div class="stat-box"><span>歼灭恶意程序</span><strong>${g.stats.enemiesKilled}</strong></div>
      <div class="stat-box"><span>动态路由收敛</span><strong>${g.stats.routesChanged} 次</strong></div>
      <div class="stat-box"><span>节点驻守情报</span><strong>+${g.stats.intelEarnedNodes}</strong></div>
      <div class="stat-box"><span>部署 / 损毁设备</span><strong>${g.stats.towersDeployed} / ${g.stats.towersLost}</strong></div>
      <div class="stat-box"><span>剩余中枢完整度</span><strong>${g.integrity} / ${g.maxIntegrity}</strong></div>
      <div class="stat-box"><span>抵达波次</span><strong>${Math.min(g.mapDef.waveCount, g.currentWaveIndex + 1)} / ${g.mapDef.waveCount}</strong></div>
    `;
    this.openDialog(this.els.reportDialog);
  }
}
