import {
  TILE,
  TOWER_DEFS,
  TOWER_ORDER,
  ITEM_DEFS,
  ITEM_ORDER,
  ENEMY_DEFS,
  ENEMY_ORDER,
  BOSS_ORDER,
  TERRAIN_DOCS,
  STATUS_DOCS,
  ENTRY_COLORS,
  WITHDRAW_REFUND_RATIO,
} from '../data/defs.js';
import { MAPS } from '../data/maps.js';
import { DEMO_CONFIGS } from '../data/demos.js';
import { DIR_VECTORS } from '../engine/simulation.js';
import { SVG_ICONS, renderMapSchematicSVG } from './icons.js';

export class UIManager {
  constructor(app) {
    this.app = app;
    this._lastForecastSig = '';
    this._lastInspectorSig = '';
    this._lastAlertsSig = '';
    this._lastLogSig = '';
    this._codexTab = 'towers';

    this._cacheElements();
    this._initStaticViews();
    this._bindEvents();
    this._initDialogLightDismissFallback();
  }

  _cacheElements() {
    this.elTitleScreen = document.getElementById('title-screen');
    this.elBattleHud = document.getElementById('battle-hud');

    // Top bar
    this.elMapBadge = document.getElementById('hud-map-badge');
    this.elCompute = document.getElementById('hud-compute');
    this.elIntel = document.getElementById('hud-intel');
    this.elCoreText = document.getElementById('hud-core-text');
    this.elCoreBar = document.getElementById('hud-core-bar');
    this.elWaveText = document.getElementById('hud-wave-text');
    this.elWaveSub = document.getElementById('hud-wave-sub');
    this.elBtnCallWave = document.getElementById('btn-call-wave');
    this.elBtnPause = document.getElementById('btn-pause');
    this.elBtnSpeed1 = document.getElementById('btn-speed-1');
    this.elBtnSpeed2 = document.getElementById('btn-speed-2');
    this.elBtnResetCam = document.getElementById('btn-reset-cam');
    this.elBtnMute = document.getElementById('btn-mute');
    this.elBtnCodex = document.getElementById('btn-codex');
    this.elBtnMenu = document.getElementById('btn-menu');

    // Panels
    this.elForecastBody = document.getElementById('forecast-body');
    this.elForecastToggle = document.getElementById('btn-forecast-toggle');
    this.elForecastPanel = document.getElementById('forecast-panel');
    this.elAlertStack = document.getElementById('alert-stack');
    this.elLogList = document.getElementById('syslog-list');
    this.elInspector = document.getElementById('inspector-panel');
    this.elInspectorBody = document.getElementById('inspector-body');
    this.elDirPrompt = document.getElementById('dir-prompt');

    // Dock
    this.elTowerDock = document.getElementById('tower-dock');
    this.elItemDock = document.getElementById('item-dock');

    // Demo UI
    this.elDemoBar = document.getElementById('demo-bar');
    this.elDemoTitle = document.getElementById('demo-title');
    this.elDemoTimer = document.getElementById('demo-timer');
    this.elDemoFill = document.getElementById('demo-progress-fill');
    this.elSubtitleBar = document.getElementById('subtitle-bar');
    this.elVirtualCursor = document.getElementById('virtual-cursor');
    this.elVirtualDragTag = document.getElementById('virtual-drag-tag');

    // Dialogs
    this.dlgCodex = document.getElementById('dialog-codex');
    this.dlgMenu = document.getElementById('dialog-menu');
    this.dlgReport = document.getElementById('dialog-report');
    this.elCodexBody = document.getElementById('codex-body');
    this.elReportBody = document.getElementById('report-body');
  }

  _initDialogLightDismissFallback() {
    // Progressive enhancement fallback for browsers without native dialog `closedby="any"`
    if (!('closedBy' in HTMLDialogElement.prototype)) {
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

  _initStaticViews() {
    // 1. Title Screen Map Cards
    const mapGrid = document.getElementById('level-select-grid');
    mapGrid.innerHTML = MAPS.map((m) => {
      const boss = ENEMY_DEFS[m.bossId];
      return `
        <article class="map-card map-theme-${m.id}" data-map-id="${m.id}">
          <div class="map-card-head">
            <div>
              <span class="map-code">${m.code}</span>
              <h2 class="map-title">${m.name}</h2>
              <p class="map-sub">${m.subtitle}</p>
            </div>
            <span class="map-badge">${m.waves.length} 波 · ${m.difficulty}</span>
          </div>
          <div class="map-schematic-wrap">
            ${renderMapSchematicSVG(m)}
            <div class="map-legend-mini">
              <span><i style="background:#38e8ff"></i>入口×${Object.keys(m.entries).length}</span>
              <span><i style="background:#a855f7"></i>节点×${m.nodes.length}</span>
              <span><i style="background:#34d399"></i>核心×${Object.keys(m.exits).length}</span>
            </div>
          </div>
          <p class="map-desc">${m.description}</p>
          <div class="map-card-foot">
            <span class="map-boss-pill">终局主脑：<strong>${boss.name}</strong></span>
            <button type="button" class="btn-primary btn-start-map" data-start-map="${m.id}">接入布防</button>
          </div>
        </article>
      `;
    }).join('');

    // 2. Title Screen & Menu Demo Buttons
    const demoHtml = DEMO_CONFIGS.map((d, i) => `
      <button type="button" class="demo-launch-card" data-run-demo="${d.id}">
        <span class="demo-num">DEMO 0${i + 1} · ${d.duration.toFixed(0)}s</span>
        <strong class="demo-name">${d.title}</strong>
        <span class="demo-desc">${d.description}</span>
      </button>
    `).join('');
    document.getElementById('title-demo-strip').innerHTML = demoHtml;
    document.getElementById('menu-demo-list').innerHTML = DEMO_CONFIGS.map((d, i) => `
      <button type="button" class="btn-ghost menu-demo-btn" data-run-demo="${d.id}">
        <span>0${i + 1}. ${d.title}</span>
        <small>${d.duration.toFixed(0)}s · 实时演出</small>
      </button>
    `).join('');

    // 3. Bottom Dock — 6 Tower Cards (grouped visually by Link/Node vs Platform)
    const linkTowers = ['firewall', 'honeypot', 'airgap'];
    const platTowers = ['interceptor', 'sandbox', 'repair'];
    const renderTowerCard = (tid) => {
      const def = TOWER_DEFS[tid];
      const intelTag = def.costIntelOnNode > 0
        ? `<span class="cost-intel" title="部署于交换节点需消耗情报">◆${def.costIntelOnNode}</span>`
        : '';
      return `
        <button type="button" class="deploy-card" data-tower-card="${tid}" style="--card-accent:${def.color}">
          <div class="deploy-card-top">
            <span class="deploy-icon" style="color:${def.color}">${SVG_ICONS[tid]}</span>
            <span class="deploy-role">${def.roleTag}</span>
          </div>
          <div class="deploy-name">${def.name}</div>
          <div class="deploy-place">${def.placementText}</div>
          <div class="deploy-costs">
            <span class="cost-compute">⚡${def.costCompute}</span>
            ${intelTag}
          </div>
        </button>
      `;
    };
    this.elTowerDock.innerHTML = `
      <div class="dock-group">
        <div class="dock-group-label">链路 / 节点防线</div>
        <div class="dock-cards">${linkTowers.map(renderTowerCard).join('')}</div>
      </div>
      <div class="dock-divider"></div>
      <div class="dock-group">
        <div class="dock-group-label">设备平台火力与支援</div>
        <div class="dock-cards">${platTowers.map(renderTowerCard).join('')}</div>
      </div>
    `;

    // 4. Bottom Dock — 3 Dedicated Item Cards
    this.elItemDock.innerHTML = `
      <div class="dock-group">
        <div class="dock-group-label">应急战术道具</div>
        <div class="dock-cards">
          ${ITEM_ORDER.map((iid) => {
            const def = ITEM_DEFS[iid];
            const costClass = def.resource === 'intel' ? 'cost-intel' : 'cost-compute';
            const costSym = def.resource === 'intel' ? '◆' : '⚡';
            return `
              <button type="button" class="item-card" data-item-card="${iid}" style="--card-accent:${def.color}">
                <div class="item-cd-mask" data-item-cd-mask="${iid}"></div>
                <div class="deploy-card-top">
                  <span class="deploy-icon" style="color:${def.color}">${SVG_ICONS[iid]}</span>
                  <span class="item-cd-text" data-item-cd-text="${iid}">就绪</span>
                </div>
                <div class="deploy-name">${def.name}</div>
                <div class="deploy-place">${def.targetText}</div>
                <div class="deploy-costs">
                  <span class="${costClass}">${costSym}${def.cost}</span>
                  <span class="item-cd-base">${def.cooldown}s</span>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>
    `;

    this._renderCodexContent();
  }

  _bindEvents() {
    // Title screen map start
    document.addEventListener('click', (e) => {
      const startBtn = e.target.closest('[data-start-map]');
      if (startBtn) {
        this.app.audio.unlock();
        this.app.audio.playUI('click');
        this.app.startMap(startBtn.dataset.startMap);
        return;
      }
      const demoBtn = e.target.closest('[data-run-demo]');
      if (demoBtn) {
        this.app.audio.unlock();
        this.app.audio.playUI('click');
        if (this.dlgMenu.open) this.dlgMenu.close();
        this.app.startDemo(demoBtn.dataset.runDemo);
        return;
      }
    });

    // Title screen extra buttons
    document.getElementById('btn-title-codex').addEventListener('click', () => {
      this.app.audio.unlock();
      this.app.audio.playUI('click');
      this.openCodex('towers');
    });
    document.getElementById('btn-title-mute').addEventListener('click', () => {
      this.app.audio.unlock();
      this.app.audio.toggleMute();
      this.syncAudioControls();
    });

    // Battle top bar buttons
    this.elBtnCallWave.addEventListener('click', () => {
      this.app.audio.playUI('click');
      this.app.sim?.callNextWaveEarly();
    });
    this.elBtnPause.addEventListener('click', () => {
      this.app.audio.playUI('click');
      this.app.togglePause();
    });
    this.elBtnSpeed1.addEventListener('click', () => {
      this.app.audio.playUI('click');
      this.app.setSpeed(1);
    });
    this.elBtnSpeed2.addEventListener('click', () => {
      this.app.audio.playUI('click');
      this.app.setSpeed(2);
    });
    this.elBtnResetCam.addEventListener('click', () => {
      this.app.audio.playUI('click');
      this.app.renderer.resetCamera();
    });
    this.elBtnMute.addEventListener('click', () => {
      this.app.audio.unlock();
      this.app.audio.toggleMute();
      this.syncAudioControls();
    });
    this.elBtnCodex.addEventListener('click', () => {
      this.app.audio.playUI('click');
      this.openCodex('towers');
    });
    this.elBtnMenu.addEventListener('click', () => {
      this.app.audio.playUI('click');
      this.openMenu();
    });

    this.elForecastToggle.addEventListener('click', () => {
      this.elForecastPanel.classList.toggle('collapsed');
    });

    // Demo exit button
    document.getElementById('btn-exit-demo').addEventListener('click', () => {
      this.app.audio.playUI('click');
      this.app.exitDemo();
    });

    // Tower Dock: pointerdown starts drag-and-drop (and also supports click-select!)
    this.elTowerDock.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || this.app.demoRunner.active) return;
      const card = e.target.closest('[data-tower-card]');
      if (!card) return;
      this.app.audio.unlock();
      this.app.audio.playUI('click');
      this.app.beginTowerPlacement(card.dataset.towerCard, true);
    });

    // Item Dock: click activates targeting
    this.elItemDock.addEventListener('click', (e) => {
      if (this.app.demoRunner.active) return;
      const card = e.target.closest('[data-item-card]');
      if (!card) return;
      this.app.audio.unlock();
      this.app.audio.playUI('click');
      this.app.beginItemTargeting(card.dataset.itemCard);
    });

    // Direction prompt buttons for Interceptor
    this.elDirPrompt.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-dir-choice]');
      if (btn) {
        this.app.audio.playUI('click');
        const dir = Number(btn.dataset.dirChoice);
        this.app.confirmDirectionalTower(dir);
        return;
      }
      if (e.target.closest('[data-dir-cancel]')) {
        this.app.cancelInteraction();
      }
    });

    // Inspector dynamic actions (Upgrade / Branch / Skill / Withdraw / Close)
    this.elInspector.addEventListener('click', (e) => {
      if (e.target.closest('[data-inspector-close]')) {
        this.app.selectEntity(null);
        return;
      }
      const upgBtn = e.target.closest('[data-upgrade-branch]');
      if (upgBtn && this.app.selection?.kind === 'tower') {
        if (this.app.sim.upgradeTower(this.app.selection.id, upgBtn.dataset.upgradeBranch)) {
          this.app.audio.playUI('upgrade');
          this._lastInspectorSig = '';
        }
        return;
      }
      const skillBtn = e.target.closest('[data-skill-btn]');
      if (skillBtn && this.app.selection?.kind === 'tower') {
        this.app.sim.triggerTowerSkill(this.app.selection.id);
        this._lastInspectorSig = '';
        return;
      }
      if (e.target.closest('[data-withdraw-tower]') && this.app.selection?.kind === 'tower') {
        this.app.audio.playUI('click');
        this.app.sim.withdrawTower(this.app.selection.id);
        this.app.selectEntity(null);
      }
    });

    // Codex Tabs
    document.getElementById('codex-tabs').addEventListener('click', (e) => {
      const tab = e.target.closest('[data-codex-tab]');
      if (!tab) return;
      this._codexTab = tab.dataset.codexTab;
      document.querySelectorAll('[data-codex-tab]').forEach((b) => b.classList.toggle('active', b === tab));
      this._renderCodexContent();
    });
    document.getElementById('btn-codex-close').addEventListener('click', () => this.dlgCodex.close());

    // Menu buttons & volume sliders
    document.getElementById('btn-menu-resume').addEventListener('click', () => this.dlgMenu.close());
    document.getElementById('btn-menu-restart').addEventListener('click', () => {
      this.dlgMenu.close();
      this.app.restartCurrentMap();
    });
    document.getElementById('btn-menu-levels').addEventListener('click', () => {
      this.dlgMenu.close();
      this.app.returnToLevelSelect();
    });

    const bindSlider = (id, key) => {
      const el = document.getElementById(id);
      el.addEventListener('input', () => {
        this.app.audio.unlock();
        this.app.audio.setVolumes({ [key]: Number(el.value) / 100 });
      });
    };
    bindSlider('vol-master', 'master');
    bindSlider('vol-music', 'music');
    bindSlider('vol-sfx', 'sfx');

    // Report buttons
    document.getElementById('btn-report-restart').addEventListener('click', () => {
      this.dlgReport.close();
      this.app.restartCurrentMap();
    });
    document.getElementById('btn-report-levels').addEventListener('click', () => {
      this.dlgReport.close();
      this.app.returnToLevelSelect();
    });
  }

  // =========================================================================
  // SCREEN & MODAL MANAGEMENT
  // =========================================================================

  showTitleScreen() {
    this.elTitleScreen.classList.remove('hidden');
    this.elBattleHud.classList.add('hidden');
    this.elDemoBar.classList.add('hidden');
    this.elSubtitleBar.classList.add('hidden');
    this.elVirtualCursor.classList.add('hidden');
    if (this.dlgReport.open) this.dlgReport.close();
    if (this.dlgMenu.open) this.dlgMenu.close();
  }

  showBattleScreen(map, isDemo = false) {
    this.elTitleScreen.classList.add('hidden');
    this.elBattleHud.classList.remove('hidden');
    this.elMapBadge.innerHTML = `<span class="map-code-pill">${map.code}</span><strong>${map.name}</strong>`;
    this.elDemoBar.classList.toggle('hidden', !isDemo);
    this._lastForecastSig = '';
    this._lastInspectorSig = '';
    this._lastAlertsSig = '';
    this._lastLogSig = '';
    if (this.dlgReport.open) this.dlgReport.close();
    this.syncAudioControls();
  }

  openCodex(tab = 'towers') {
    this._codexTab = tab;
    document.querySelectorAll('[data-codex-tab]').forEach((b) => b.classList.toggle('active', b.dataset.codexTab === tab));
    this._renderCodexContent();
    if (!this.dlgCodex.open) this.dlgCodex.showModal();
  }

  openMenu() {
    this.syncAudioControls();
    if (!this.dlgMenu.open) this.dlgMenu.showModal();
  }

  showIncidentReport(sim) {
    const won = sim.status === 'victory';
    const s = sim.stats;
    const boss = ENEMY_DEFS[sim.map.bossId];
    this.elReportBody.innerHTML = `
      <div class="report-status ${won ? 'status-win' : 'status-loss'}">
        <span class="report-stamp">${won ? 'INCIDENT RESOLVED // 安全肃清' : 'CORE BREACHED // 中枢失守'}</span>
        <h1 id="report-title">${won ? `${sim.map.name} 防线守卫成功` : `${sim.map.name} 防线已被击穿`}</h1>
        <p>${won
          ? `自治域守护进程成功瓦解“蛰影”在「${sim.map.name}」的入侵行动，终局威胁「${boss.name}」已彻底清除，核心业务保持连通。`
          : `核心数据区完整度归零，恶意进程夺取了「${sim.map.name}」的控制权限。建议调整节点隔离策略与修复支援配比后重新部署。`}</p>
      </div>
      <div class="report-grid">
        <div class="report-metric"><span>中枢完整度</span><strong>${sim.coreHp} / ${sim.maxCoreHp}</strong></div>
        <div class="report-metric"><span>抵御波次</span><strong>${Math.min(sim.waveIndex + 1, sim.totalWaves)} / ${sim.totalWaves}</strong></div>
        <div class="report-metric"><span>清除威胁总数</span><strong>${s.kills}</strong></div>
        <div class="report-metric"><span>触发路由改道</span><strong>${s.reroutesTriggered} 次</strong></div>
        <div class="report-metric"><span>累计采集情报</span><strong>${Math.round(s.intelEarned)}</strong></div>
        <div class="report-metric"><span>部署 / 损毁设备</span><strong>${s.towersBuilt} / ${s.towersLost}</strong></div>
        <div class="report-metric"><span>累计修复生命</span><strong>${Math.round(s.healsDone)}</strong></div>
        <div class="report-metric"><span>解除勒索加密</span><strong>${s.encryptionsCleared} 次</strong></div>
      </div>
    `;
    if (!this.dlgReport.open) this.dlgReport.showModal();
  }

  syncAudioControls() {
    const muted = this.app.audio.muted;
    const icon = muted ? '🔇 静音' : '🔊 音效';
    this.elBtnMute.textContent = icon;
    const tBtn = document.getElementById('btn-title-mute');
    if (tBtn) tBtn.textContent = icon;
    document.getElementById('vol-master').value = Math.round(this.app.audio.masterVol * 100);
    document.getElementById('vol-music').value = Math.round(this.app.audio.musicVol * 100);
    document.getElementById('vol-sfx').value = Math.round(this.app.audio.sfxVol * 100);
  }

  // =========================================================================
  // PER-FRAME HUD SYNC
  // =========================================================================

  updateBattleHUD(sim, interaction, selection, demoRunner) {
    // 1. Resources & Core Integrity
    this.elCompute.textContent = Math.floor(sim.compute);
    this.elIntel.textContent = Math.floor(sim.intel);
    this.elCoreText.textContent = `${sim.coreHp}/${sim.maxCoreHp}`;
    const corePct = Math.max(0, Math.min(100, (sim.coreHp / sim.maxCoreHp) * 100));
    this.elCoreBar.style.width = `${corePct}%`;
    this.elCoreBar.classList.toggle('danger', corePct <= 35);

    // 2. Wave Status
    const curWave = Math.max(1, sim.waveIndex + 1);
    this.elWaveText.textContent = `第 ${curWave} / ${sim.totalWaves} 波`;
    if (sim.isDemo) {
      this.elWaveSub.textContent = sim.map.waves[sim.waveIndex]?.title || '实战演练';
      this.elBtnCallWave.classList.add('hidden');
    } else if (sim.waveActive) {
      this.elWaveSub.textContent = `${sim.map.waves[sim.waveIndex]?.title || ''} · 剩余 ${sim.enemies.length + sim.spawnQueue.length}`;
      this.elBtnCallWave.classList.add('hidden');
    } else if (sim.waveIndex + 1 < sim.totalWaves) {
      this.elWaveSub.textContent = `下波倒计时 ${sim.prepTimer.toFixed(1)}s`;
      this.elBtnCallWave.classList.remove('hidden');
    } else {
      this.elWaveSub.textContent = '全波次完结';
      this.elBtnCallWave.classList.add('hidden');
    }

    // 3. Speed & Pause state
    this.elBtnPause.textContent = sim.paused ? '▶ 继续' : '⏸ 暂停';
    this.elBtnPause.classList.toggle('active', sim.paused);
    this.elBtnSpeed1.classList.toggle('active', sim.speed === 1);
    this.elBtnSpeed2.classList.toggle('active', sim.speed === 2);

    // 4. Dock affordability & active selection highlights
    for (const tid of TOWER_ORDER) {
      const card = this.elTowerDock.querySelector(`[data-tower-card="${tid}"]`);
      if (!card) continue;
      const def = TOWER_DEFS[tid];
      const canAfford = sim.compute >= def.costCompute && (tid !== 'airgap' || sim.intel >= def.costIntelOnNode);
      card.classList.toggle('insufficient', !canAfford);
      card.classList.toggle('active', interaction.mode === 'place_tower' && interaction.towerType === tid);
    }

    for (const iid of ITEM_ORDER) {
      const card = this.elItemDock.querySelector(`[data-item-card="${iid}"]`);
      const mask = this.elItemDock.querySelector(`[data-item-cd-mask="${iid}"]`);
      const txt = this.elItemDock.querySelector(`[data-item-cd-text="${iid}"]`);
      if (!card) continue;
      const def = ITEM_DEFS[iid];
      const cd = sim.itemCooldowns[iid] || 0;
      const canAfford = def.resource === 'intel' ? sim.intel >= def.cost : sim.compute >= def.cost;
      card.classList.toggle('insufficient', !canAfford || cd > 0.05);
      card.classList.toggle('active', interaction.mode === 'use_item' && interaction.itemId === iid);
      if (mask) mask.style.height = `${Math.min(100, (cd / def.cooldown) * 100)}%`;
      if (txt) txt.textContent = cd > 0.05 ? `${cd.toFixed(1)}s` : '就绪';
    }

    // 5. Interceptor direction prompt
    this.elDirPrompt.classList.toggle('hidden', interaction.mode !== 'choose_dir');

    // 6. Traffic Forecast Panel
    this._syncForecast(sim);

    // 7. Alerts & Syslog
    this._syncAlertsAndLogs(sim);

    // 8. Inspector Drawer
    this._syncInspector(sim, selection);

    // 9. Demo Progress, Subtitles, and Virtual Cursor
    if (demoRunner && demoRunner.active && demoRunner.config) {
      this.elDemoBar.classList.remove('hidden');
      this.elDemoTitle.textContent = `实战演示 · ${demoRunner.config.title}`;
      this.elDemoTimer.textContent = `${Math.min(demoRunner.elapsed, demoRunner.config.duration).toFixed(1)}s / ${demoRunner.config.duration.toFixed(1)}s`;
      this.elDemoFill.style.width = `${Math.min(100, (demoRunner.elapsed / demoRunner.config.duration) * 100)}%`;

      if (demoRunner.subtitle) {
        this.elSubtitleBar.classList.remove('hidden');
        this.elSubtitleBar.textContent = demoRunner.subtitle;
      } else {
        this.elSubtitleBar.classList.add('hidden');
      }

      if (demoRunner.cursor.visible) {
        this.elVirtualCursor.classList.remove('hidden');
        this.elVirtualCursor.style.left = `${(demoRunner.cursor.x * 100).toFixed(2)}%`;
        this.elVirtualCursor.style.top = `${(demoRunner.cursor.y * 100).toFixed(2)}%`;
        this.elVirtualCursor.classList.toggle('clicking', demoRunner.cursor.clicking);
        if (demoRunner.cursor.draggingLabel) {
          this.elVirtualDragTag.classList.remove('hidden');
          this.elVirtualDragTag.textContent = `拖放：${demoRunner.cursor.draggingLabel}`;
        } else {
          this.elVirtualDragTag.classList.add('hidden');
        }
      } else {
        this.elVirtualCursor.classList.add('hidden');
      }
    } else {
      this.elDemoBar.classList.add('hidden');
      this.elSubtitleBar.classList.add('hidden');
      this.elVirtualCursor.classList.add('hidden');
    }
  }

  _syncForecast(sim) {
    const forecast = sim.getNextWaveForecast();
    const sig = forecast ? `${forecast.waveNum}:${sim.waveActive}` : 'END';
    if (sig === this._lastForecastSig) return;
    this._lastForecastSig = sig;

    if (!forecast) {
      this.elForecastBody.innerHTML = `<div class="forecast-empty">当前为最终波次，肃清全部威胁即可获胜。</div>`;
      return;
    }

    const badge = forecast.isBoss
      ? `<span class="fc-badge fc-boss">BOSS 终局</span>`
      : forecast.isSurge
        ? `<span class="fc-badge fc-surge">三线洪峰</span>`
        : `<span class="fc-badge">第 ${forecast.waveNum} 波</span>`;

    const entriesHtml = Object.keys(forecast.byEntry).sort().map((eid) => {
      const info = forecast.byEntry[eid];
      const counts = Object.entries(info.counts);
      const col = ENTRY_COLORS[eid] || '#38e8ff';
      const unitsHtml = counts.length === 0
        ? `<span class="fc-quiet">静默</span>`
        : counts.map(([type, cnt]) => {
            const def = ENEMY_DEFS[type];
            return `
              <span class="fc-unit" title="${def.name}：${def.role}" style="--u-col:${def.color}">
                <i class="fc-unit-ico">${SVG_ICONS[type] || ''}</i>
                <span>${def.name}</span>
                <b>×${cnt}</b>
              </span>
            `;
          }).join('');
      return `
        <div class="fc-entry-row">
          <div class="fc-entry-head">
            <i class="fc-dot" style="background:${col}"></i>
            <strong>${eid} · ${info.entry.name}</strong>
          </div>
          <div class="fc-unit-list">${unitsHtml}</div>
        </div>
      `;
    }).join('');

    this.elForecastBody.innerHTML = `
      <div class="fc-wave-head">${badge}<strong>${forecast.title}</strong></div>
      ${entriesHtml}
    `;
  }

  _syncAlertsAndLogs(sim) {
    const aSig = sim.activeAlerts.map((a) => a.id).join(',');
    if (aSig !== this._lastAlertsSig) {
      this._lastAlertsSig = aSig;
      this.elAlertStack.innerHTML = sim.activeAlerts.map((a) => `
        <div class="alert-toast level-${a.level}">
          <span class="alert-tag">${a.level === 'boss' ? 'BOSS' : a.level === 'alert' ? 'ALERT' : 'WARN'}</span>
          <span>${a.text}</span>
        </div>
      `).join('');
    }

    const lSig = sim.eventLog.slice(0, 5).map((l) => l.id).join(',');
    if (lSig !== this._lastLogSig) {
      this._lastLogSig = lSig;
      this.elLogList.innerHTML = sim.eventLog.slice(0, 5).map((l) => {
        const mm = String(Math.floor(l.time / 60)).padStart(2, '0');
        const ss = String(Math.floor(l.time % 60)).padStart(2, '0');
        return `<li class="log-${l.level}"><time>${mm}:${ss}</time><span>${l.text}</span></li>`;
      }).join('');
    }
  }

  _syncInspector(sim, selection) {
    if (!selection) {
      if (!this.elInspector.classList.contains('hidden')) {
        this.elInspector.classList.add('hidden');
        this._lastInspectorSig = '';
      }
      return;
    }

    let html = '';
    let sig = '';

    if (selection.kind === 'tower') {
      const t = sim.towers.find((tw) => tw.id === selection.id && !tw.dead);
      if (!t) {
        this.app.selectEntity(null);
        return;
      }
      const def = TOWER_DEFS[t.type];
      const br = t.branch ? def.branches[t.branch] : null;
      const lv2 = t.level >= 2 && def.lv2 ? def.lv2 : null;
      const upgOpts = sim.getUpgradeOptions(t);
      const refund = Math.round(t.investedCompute * WITHDRAW_REFUND_RATIO);

      sig = `T:${t.id}:${t.level}:${t.branch}:${Math.round(t.hp)}:${Math.round(t.shield)}:${t.encryptTimer > 0 ? Math.ceil(t.encryptTimer) : 0}:${Math.ceil(t.skillCooldown)}:${Math.floor(sim.compute)}:${Math.floor(sim.intel)}`;
      if (sig === this._lastInspectorSig) return;
      this._lastInspectorSig = sig;

      const curDesc = br?.summary || lv2?.summary || def.summary;
      const statusPills = [
        t.level >= 2 ? `<span class="st-pill st-lv2">Lv.2 ${t.branch ? `分支 ${t.branch}` : '进阶'}</span>` : `<span class="st-pill">Lv.1 基础</span>`,
        t.onNode ? `<span class="st-pill st-node">节点隔离中</span>` : '',
        t.type === 'interceptor' ? `<span class="st-pill">朝向：${DIR_VECTORS[t.dir].label}</span>` : '',
        t.shield > 0.5 ? `<span class="st-pill st-shield">护盾 ${Math.round(t.shield)}</span>` : '',
        t.encryptTimer > 0 ? `<span class="st-pill st-enc">🔒 加密 ${t.encryptTimer.toFixed(1)}s</span>` : '',
      ].join('');

      const dmgVal = br?.damage ?? lv2?.damage ?? def.damage;
      const blkVal = br?.blockCap ?? lv2?.blockCap ?? def.blockCap;
      const healVal = lv2?.healAmount ?? def.healAmount;

      const skillHtml = def.skill ? (() => {
        const ready = t.skillCooldown <= 0.05 && t.encryptTimer <= 0;
        const label = t.encryptTimer > 0
          ? `🔒 加密锁定中`
          : t.skillCooldown > 0.05
            ? `${def.skill.name} (${t.skillCooldown.toFixed(1)}s)`
            : `释放技能：${def.skill.name}`;
        return `
          <div class="insp-section">
            <button type="button" class="btn-skill ${ready ? 'ready' : ''}" data-skill-btn="${def.skill.id}" ${ready ? '' : 'disabled'}>
              ${label}
            </button>
            <p class="insp-hint">${def.skill.summary}</p>
          </div>
        `;
      })() : '';

      const upgradeHtml = upgOpts.length > 0 ? `
        <div class="insp-section">
          <div class="insp-sec-title">${def.branches ? 'Lv.2 互斥分支（二选一）' : '设备升级至 Lv.2'}</div>
          ${upgOpts.map((opt) => {
            const ok = sim.compute >= (opt.costCompute || 0) && sim.intel >= (opt.costIntel || 0);
            const costStr = `⚡${opt.costCompute || 0}${opt.costIntel ? ` · ◆${opt.costIntel}` : ''}`;
            return `
              <button type="button" class="upg-card ${ok ? '' : 'disabled'}" data-upgrade-branch="${opt.id}">
                <div class="upg-head">
                  <strong>${opt.name}</strong>
                  <span class="upg-cost">${costStr}</span>
                </div>
                <p>${opt.summary}</p>
              </button>
            `;
          }).join('')}
        </div>
      ` : `<div class="insp-maxed">✦ 已升级至最终形态</div>`;

      html = `
        <div class="insp-header">
          <span class="insp-icon" style="color:${def.color}">${SVG_ICONS[t.type]}</span>
          <div>
            <h3>${t.name}</h3>
            <div class="insp-sub">${def.code} · ${def.role}</div>
          </div>
          <button type="button" class="insp-close" data-inspector-close aria-label="关闭面板">✕</button>
        </div>
        <div class="insp-pills">${statusPills}</div>
        <div class="insp-hp-wrap">
          <div class="insp-hp-row"><span>设备耐久</span><strong>${Math.ceil(t.hp)} / ${t.maxHp}</strong></div>
          <div class="insp-bar"><i style="width:${Math.max(0, (t.hp / t.maxHp) * 100)}%"></i></div>
        </div>
        <div class="insp-stats">
          ${dmgVal > 0 ? `<div><span>单次输出</span><b>${dmgVal}</b></div>` : ''}
          ${healVal > 0 ? `<div><span>单次修复</span><b>${healVal}</b></div>` : ''}
          ${!t.onNode && blkVal > 0 ? `<div><span>阻挡容量</span><b>${blkVal}</b></div>` : ''}
          <div><span>护甲减伤</span><b>${t.armor}</b></div>
          <div><span>击杀 / 伤害</span><b>${t.kills} / ${Math.round(t.damageDealt)}</b></div>
        </div>
        <p class="insp-desc">${curDesc}</p>
        ${skillHtml}
        ${upgradeHtml}
        <button type="button" class="btn-danger-ghost" data-withdraw-tower>撤下设备（返还 ⚡${refund} 算力）</button>
      `;
    } else if (selection.kind === 'enemy') {
      const en = sim.enemies.find((e) => e.id === selection.id && !e.dead);
      if (!en) {
        this.app.selectEntity(null);
        return;
      }
      const def = ENEMY_DEFS[en.type];
      sig = `E:${en.id}:${Math.round(en.hp)}:${Math.round(en.shield)}:${en.phase}:${en.disguised}:${en.trappedTimer > 0}`;
      if (sig === this._lastInspectorSig) return;
      this._lastInspectorSig = sig;

      html = `
        <div class="insp-header">
          <span class="insp-icon" style="color:${def.color}">${SVG_ICONS[en.type]}</span>
          <div>
            <h3>${en.disguised ? '可疑封装数据包' : def.name}</h3>
            <div class="insp-sub">${def.code} · ${def.role}</div>
          </div>
          <button type="button" class="insp-close" data-inspector-close aria-label="关闭面板">✕</button>
        </div>
        <div class="insp-pills">
          ${en.isBoss ? `<span class="st-pill st-enc">BOSS 阶段 ${en.phase}</span>` : ''}
          ${en.flying ? `<span class="st-pill">无线飞行层</span>` : `<span class="st-pill">阻挡需求 ${en.blockWeight}</span>`}
          ${en.shield > 0.5 ? `<span class="st-pill st-shield">护盾 ${Math.round(en.shield)}</span>` : ''}
          ${en.disguised ? `<span class="st-pill st-node">伪装中</span>` : ''}
          ${en.trappedTimer > 0 ? `<span class="st-pill st-lv2">诱捕禁锢</span>` : ''}
        </div>
        <div class="insp-hp-wrap">
          <div class="insp-hp-row"><span>威胁完整度</span><strong>${Math.ceil(en.hp)} / ${en.maxHp}</strong></div>
          <div class="insp-bar bar-enemy"><i style="width:${Math.max(0, (en.hp / en.maxHp) * 100)}%"></i></div>
        </div>
        <div class="insp-stats">
          <div><span>移速</span><b>${en.speed.toFixed(2)}</b></div>
          <div><span>护甲</span><b>${en.armor}</b></div>
          <div><span>中枢威胁</span><b>-${def.coreDamage}</b></div>
          <div><span>击杀赏金</span><b>⚡${def.bountyCompute}${def.bountyIntel ? ` ◆${def.bountyIntel}` : ''}</b></div>
        </div>
        <p class="insp-desc">${def.summary}</p>
      `;
    } else if (selection.kind === 'tile') {
      const { x, z } = selection;
      const tt = sim.getTile(x, z);
      const node = sim.getNodeMeta(x, z);
      const iso = sim.isNodeIsolated(x, z);
      const cd = sim.nodeCooldowns.get(`${x},${z}`) || 0;
      const dg = sim.downgrades.get(`${x},${z}`);
      sig = `G:${x},${z}:${iso}:${Math.ceil(cd)}:${dg ? Math.ceil(dg.remaining) : 0}`;
      if (sig === this._lastInspectorSig) return;
      this._lastInspectorSig = sig;

      const tDoc =
        tt === TILE.NODE ? TERRAIN_DOCS[2] :
        tt === TILE.OLD_LINK || dg ? TERRAIN_DOCS[1] :
        tt === TILE.PLATFORM ? TERRAIN_DOCS[3] :
        tt === TILE.OBSTACLE ? TERRAIN_DOCS[4] : TERRAIN_DOCS[0];

      const passingEntries = Object.entries(sim.entryRoutes)
        .filter(([, r]) => r && r.path.some((p) => p.x === x && p.z === z))
        .map(([eid, r]) => `${eid}→${r.exitId}`);

      html = `
        <div class="insp-header">
          <div>
            <h3>${node ? `${node.id} · ${node.name}` : tDoc.name}</h3>
            <div class="insp-sub">坐标 (${x}, ${z}) · ${tDoc.code}</div>
          </div>
          <button type="button" class="insp-close" data-inspector-close aria-label="关闭面板">✕</button>
        </div>
        <div class="insp-pills">
          ${node ? `<span class="st-pill ${iso ? 'st-enc' : cd > 0 ? 'st-lv2' : 'st-node'}">${iso ? '已隔离截断' : cd > 0 ? `冷却 ${cd.toFixed(1)}s` : '旁路直通'}</span>` : ''}
          ${dg ? `<span class="st-pill st-lv2">协议降级中 ${dg.remaining.toFixed(1)}s</span>` : ''}
          ${passingEntries.length ? `<span class="st-pill">途经流量：${passingEntries.join(' / ')}</span>` : ''}
        </div>
        <p class="insp-desc">${tDoc.summary}</p>
      `;
    }

    this.elInspectorBody.innerHTML = html;
    this.elInspector.classList.remove('hidden');
  }

  // =========================================================================
  // CODEX CONTENT (Generated strictly from defs.js — §3.7 single source of truth)
  // =========================================================================

  _renderCodexContent() {
    if (this._codexTab === 'towers') {
      this.elCodexBody.innerHTML = `
        <div class="codex-grid">
          ${TOWER_ORDER.map((tid) => {
            const d = TOWER_DEFS[tid];
            const upgBlock = d.branches
              ? `<div class="codex-branches">
                  <div><strong>分支 A · ${d.branches.A.name}</strong> (⚡${d.branches.A.costCompute} ◆${d.branches.A.costIntel})：${d.branches.A.summary}</div>
                  <div><strong>分支 B · ${d.branches.B.name}</strong> (⚡${d.branches.B.costCompute} ◆${d.branches.B.costIntel})：${d.branches.B.summary}</div>
                </div>`
              : `<div class="codex-branches"><div><strong>Lv.2 · ${d.lv2.name}</strong> (⚡${d.lv2.costCompute})：${d.lv2.summary}</div></div>`;
            const skillLine = d.skill ? `<div class="codex-skill"><strong>主动技能「${d.skill.name}」</strong>（冷却 ${d.skill.cooldown}s）：${d.skill.summary}</div>` : '';
            return `
              <article class="codex-card">
                <div class="codex-card-head">
                  <span class="codex-ico" style="color:${d.color}">${SVG_ICONS[tid]}</span>
                  <div>
                    <h4>${d.name} <small>${d.code}</small></h4>
                    <span class="codex-meta">${d.role} · 部署：${d.placementText} · ⚡${d.costCompute}${d.costIntelOnNode ? ` / 节点 ◆${d.costIntelOnNode}` : ''}</span>
                  </div>
                </div>
                <p>${d.summary}</p>
                ${skillLine}
                ${upgBlock}
              </article>
            `;
          }).join('')}
        </div>
      `;
    } else if (this._codexTab === 'enemies') {
      const renderEnemy = (eid) => {
        const d = ENEMY_DEFS[eid];
        return `
          <article class="codex-card ${d.isBoss ? 'codex-boss' : ''}">
            <div class="codex-card-head">
              <span class="codex-ico" style="color:${d.color}">${SVG_ICONS[eid]}</span>
              <div>
                <h4>${d.name} <small>${d.code}</small></h4>
                <span class="codex-meta">${d.role} · 生命 ${d.maxHp} · 护甲 ${d.armor} · 移速 ${d.speed} · 中枢威胁 -${d.coreDamage}</span>
              </div>
            </div>
            <p>${d.summary}</p>
          </article>
        `;
      };
      this.elCodexBody.innerHTML = `
        <h3 class="codex-sec-heading">常规恶意进程</h3>
        <div class="codex-grid">${ENEMY_ORDER.map(renderEnemy).join('')}</div>
        <h3 class="codex-sec-heading">终局主脑（BOSS）</h3>
        <div class="codex-grid">${BOSS_ORDER.map(renderEnemy).join('')}</div>
      `;
    } else if (this._codexTab === 'items') {
      this.elCodexBody.innerHTML = `
        <h3 class="codex-sec-heading">应急战术道具</h3>
        <div class="codex-grid">
          ${ITEM_ORDER.map((iid) => {
            const d = ITEM_DEFS[iid];
            const costSym = d.resource === 'intel' ? '◆情报' : '⚡算力';
            return `
              <article class="codex-card">
                <div class="codex-card-head">
                  <span class="codex-ico" style="color:${d.color}">${SVG_ICONS[iid]}</span>
                  <div>
                    <h4>${d.name} <small>${d.code}</small></h4>
                    <span class="codex-meta">消耗 ${costSym} ${d.cost} · 冷却 ${d.cooldown}s · 目标：${d.targetText}</span>
                  </div>
                </div>
                <p>${d.summary}</p>
              </article>
            `;
          }).join('')}
        </div>
        <h3 class="codex-sec-heading">战斗状态与解除机制</h3>
        <div class="codex-grid">
          ${STATUS_DOCS.map((st) => `
            <article class="codex-card">
              <h4 style="color:${st.color}">${st.name}</h4>
              <p>${st.summary}</p>
            </article>
          `).join('')}
        </div>
      `;
    } else {
      this.elCodexBody.innerHTML = `
        <h3 class="codex-sec-heading">网络拓扑与地形规则</h3>
        <div class="codex-grid">
          ${TERRAIN_DOCS.map((td) => `
            <article class="codex-card">
              <h4 style="color:${td.color}">${td.name} <small>${td.code}</small></h4>
              <p>${td.summary}</p>
            </article>
          `).join('')}
        </div>
        <h3 class="codex-sec-heading">经济与路由操作指南</h3>
        <div class="codex-grid">
          <article class="codex-card">
            <h4>双资源机制（算力 / 情报）</h4>
            <p><strong>算力（⚡）</strong>随时间自动增长并通过清除敌军回收，用于部署/常规升级与备份还原，主动撤下塔返还 60% 算力（被击毁不退款）。<strong>情报（◆）</strong>通过过波、击杀高危威胁及交战期间守住隔离节点获得，用于隔离节点、解锁 Lv.2 互斥分支与使用情报道具。两种资源不可互换。</p>
          </article>
          <article class="codex-card">
            <h4>视图与布防操作（Blender 键位）</h4>
            <p><strong>中键拖动</strong>：环绕观察战场 · <strong>Shift + 中键拖动</strong>：平移视角 · <strong>鼠标滚轮</strong>：缩放镜头 · <strong>R 键</strong>：重置默认全景视角。<br><strong>左键</strong>专用于点选单位与拖放部署；部署拦截器后转动鼠标或按 W/A/S/D 选择朝向，左键确认、右键或 ESC 取消；<strong>空格</strong>暂停/继续。</p>
          </article>
        </div>
      `;
    }
  }
}
