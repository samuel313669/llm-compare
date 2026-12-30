/**
 * XIYU-OS DOM HUD & Dialog Manager.
 * Manages: Title/Level Select, Top Persistent Bar, Left Traffic Forecast, Bottom Deploy Dock,
 * Right Contextual Inspector, Toasts, Demo Subtitles, Codex Dialog, Event Report Dialog, Audio Dialog.
 */
import {
  BOSS_DEFS,
  BOSS_ORDER,
  ENEMY_DEFS,
  ENEMY_ORDER,
  ENTRY_COLORS,
  ITEM_DEFS,
  ITEM_ORDER,
  STATUS_DEFS,
  TERRAIN_DEFS,
  TOWER_DEFS,
  TOWER_ORDER,
} from '../data.js';
import { DEMO_DEFS, DEMO_ORDER } from '../demos.js';
import { MAP_ORDER, MAPS } from '../maps.js';
import { FACING_VECS, tileKey } from '../pathfinding.js';
import { buildMapPreviewSvg, ICONS } from './icons.js';

export class HudManager {
  constructor(callbacks) {
    this.cb = callbacks; // { startMap, startDemo, stopDemo, restart, toMenu, togglePause, setSpeed, resetCamera, selectTowerCard, selectItemCard, cancelTool, rotateFacing, upgradeTower, withdrawTower, triggerSkill, callNextWave, audioAction }
    this.selectedTowerId = null;
    this.selectedEnemyId = null;
    this.selectedTile = null;
    this.activeTool = null; // { kind: 'tower'|'item', id, facing }
    this.isTitleScreen = true;
    this.codexTab = 'towers';
    this.lastRenderKey = '';

    this.cacheEls();
    this.buildStaticPanels();
    this.wireEvents();
  }

  cacheEls() {
    const $ = (s) => document.querySelector(s);
    this.elTitle = $('#title-screen');
    this.elHud = $('#game-hud');
    this.elTopCompute = $('#hud-compute');
    this.elTopIntel = $('#hud-intel');
    this.elTopCore = $('#hud-core');
    this.elTopWave = $('#hud-wave');
    this.elTopMap = $('#hud-map-name');
    this.elBtnPause = $('#btn-pause');
    this.elBtnMute = $('#btn-mute');
    this.elSpeedBtns = Array.from(document.querySelectorAll('.speed-btn'));
    this.elForecastBody = $('#forecast-body');
    this.elForecastCard = $('#forecast-card');
    this.elWaveCallBtn = $('#btn-call-wave');
    this.elInspector = $('#inspector-card');
    this.elInspectorBody = $('#inspector-body');
    this.elToasts = $('#toast-stack');
    this.elDockHint = $('#dock-hint');
    this.elDemoBar = $('#demo-bar');
    this.elDemoTitle = $('#demo-title');
    this.elDemoSub = $('#demo-subtitle');
    this.elDemoProg = $('#demo-progress-fill');

    // Native <dialog> elements
    this.dlgMenu = $('#dlg-menu');
    this.dlgCodex = $('#dlg-codex');
    this.dlgAudio = $('#dlg-audio');
    this.dlgReport = $('#dlg-report');
  }

  buildStaticPanels() {
    // 1. Level select cards on Title Screen
    const mapGrid = document.querySelector('#level-grid');
    mapGrid.innerHTML = MAP_ORDER.map((id) => {
      const m = MAPS[id];
      return `
        <article class="level-card" data-map="${id}">
          <div class="level-preview">${buildMapPreviewSvg(m)}</div>
          <div class="level-meta">
            <div class="level-head">
              <h3>${m.name}</h3>
              <span class="badge diff-${m.difficulty}">${m.difficulty} · ${m.waves.length}波</span>
            </div>
            <p class="level-sub">${m.subtitle}</p>
            <p class="level-desc">${m.description}</p>
            <div class="level-foot">
              <span class="chip">${m.badge}</span>
              <button type="button" class="btn primary btn-start-map" data-map="${id}">接入部署</button>
            </div>
          </div>
        </article>`;
    }).join('');

    // 2. Demo launcher buttons on Title Screen & Menu
    const demoHtml = DEMO_ORDER.map((id, i) => {
      const d = DEMO_DEFS[id];
      return `<button type="button" class="btn ghost btn-start-demo" data-demo="${id}">
        <span class="demo-idx">0${i + 1}</span>
        <span class="demo-txt"><strong>${d.title}</strong><small>${d.duration.toFixed(0)}秒</small></span>
      </button>`;
    }).join('');
    document.querySelector('#title-demos').innerHTML = demoHtml;
    document.querySelector('#menu-demos').innerHTML = demoHtml;

    // 3. Bottom deploy dock — 6 towers (split by role) + 3 items
    const towerHtml = TOWER_ORDER.map((id) => {
      const d = TOWER_DEFS[id];
      return `
        <button type="button" class="dock-card tower-card role-${d.roleGroup}" data-tower="${id}" title="${d.shortDesc}">
          <span class="hotkey">${d.hotkey}</span>
          <span class="card-icon" style="color:${d.accent}">${ICONS[id]}</span>
          <span class="card-name">${d.name}</span>
          <span class="card-meta">${d.placementText.split('（')[0]}</span>
          <span class="card-cost">
            <span class="cost-c">${d.costCompute}算力</span>
            ${d.costIntelNode ? `<span class="cost-i">+${d.costIntelNode}情</span>` : ''}
          </span>
        </button>`;
    }).join('');
    document.querySelector('#tower-dock').innerHTML = towerHtml;

    const itemHtml = ITEM_ORDER.map((id) => {
      const d = ITEM_DEFS[id];
      const cls = d.costType === 'intel' ? 'cost-i' : 'cost-c';
      const unit = d.costType === 'intel' ? '情报' : '算力';
      return `
        <button type="button" class="dock-card item-card" data-item="${id}" title="${d.shortDesc}">
          <span class="card-icon" style="color:${d.accent}">${ICONS[id]}</span>
          <span class="card-name">${d.name}</span>
          <span class="card-meta">${d.targetText}</span>
          <span class="card-cost"><span class="${cls}">${d.cost}${unit}</span></span>
          <span class="cd-overlay" aria-hidden="true"></span>
        </button>`;
    }).join('');
    document.querySelector('#item-dock').innerHTML = itemHtml;

    // Populate icons inside top buttons
    document.querySelector('#icon-compute').innerHTML = ICONS.compute;
    document.querySelector('#icon-intel').innerHTML = ICONS.intel;
    document.querySelector('#icon-core').innerHTML = ICONS.core;
    document.querySelector('#btn-cam-reset').innerHTML = ICONS.camera;
    document.querySelector('#btn-codex-top').innerHTML = ICONS.book;
    this.elBtnMute.innerHTML = ICONS.volume;
    document.querySelector('#btn-menu').innerHTML = ICONS.menu;

    // Build Codex body for initial tab
    this.renderCodexTab('towers');

    // Dialog light-dismiss fallback (when closedby not supported)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dlg) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dlg of document.querySelectorAll('dialog[closedby="any"]')) {
        let downOut = false;
        dlg.addEventListener('pointerdown', (e) => { downOut = outside(e, dlg); });
        dlg.addEventListener('pointerup', (e) => { if (downOut && outside(e, dlg)) dlg.close(); });
      }
    }
  }

  wireEvents() {
    document.querySelectorAll('.btn-start-map').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.audioAction('unlock');
        this.cb.startMap(btn.dataset.map);
      });
    });

    document.querySelectorAll('.btn-start-demo').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.audioAction('unlock');
        this.dlgMenu.open && this.dlgMenu.close();
        this.cb.startDemo(btn.dataset.demo);
      });
    });

    document.querySelector('#btn-open-codex-title').addEventListener('click', () => this.openCodex());
    document.querySelector('#btn-open-audio-title').addEventListener('click', () => this.openAudio());
    document.querySelector('#btn-codex-top').addEventListener('click', () => this.openCodex());

    this.elBtnPause.addEventListener('click', () => this.cb.togglePause());
    this.elSpeedBtns.forEach((b) => {
      b.addEventListener('click', () => this.cb.setSpeed(Number(b.dataset.speed)));
    });
    document.querySelector('#btn-cam-reset').addEventListener('click', () => this.cb.resetCamera());
    this.elBtnMute.addEventListener('click', () => this.cb.audioAction('toggleMute'));
    document.querySelector('#btn-menu').addEventListener('click', () => this.dlgMenu.showModal());

    this.elWaveCallBtn.addEventListener('click', () => this.cb.callNextWave());
    document.querySelector('#btn-exit-demo').addEventListener('click', () => this.cb.stopDemo());
    document.querySelector('#btn-forecast-toggle').addEventListener('click', () => {
      this.elForecastCard.classList.toggle('collapsed');
    });

    // Menu actions
    document.querySelector('#btn-menu-resume').addEventListener('click', () => this.dlgMenu.close());
    document.querySelector('#btn-menu-restart').addEventListener('click', () => {
      this.dlgMenu.close();
      this.cb.restart();
    });
    document.querySelector('#btn-menu-codex').addEventListener('click', () => {
      this.dlgMenu.close();
      this.openCodex();
    });
    document.querySelector('#btn-menu-audio').addEventListener('click', () => {
      this.dlgMenu.close();
      this.openAudio();
    });
    document.querySelector('#btn-menu-levels').addEventListener('click', () => {
      this.dlgMenu.close();
      this.cb.toMenu();
    });

    // Codex tabs
    document.querySelectorAll('.codex-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.codex-tab').forEach((x) => x.classList.remove('active'));
        tab.classList.add('active');
        this.renderCodexTab(tab.dataset.tab);
      });
    });

    // Audio sliders
    for (const ch of ['master', 'music', 'sfx']) {
      const inp = document.querySelector(`#vol-${ch}`);
      const lbl = document.querySelector(`#vol-${ch}-val`);
      inp.addEventListener('input', () => {
        const v = Number(inp.value);
        lbl.textContent = `${v}%`;
        this.cb.audioAction('setVolume', ch, v / 100);
      });
    }
    document.querySelector('#btn-audio-mute').addEventListener('click', () => this.cb.audioAction('toggleMute'));

    // Report actions
    document.querySelector('#btn-report-restart').addEventListener('click', () => {
      this.dlgReport.close();
      this.cb.restart();
    });
    document.querySelector('#btn-report-menu').addEventListener('click', () => {
      this.dlgReport.close();
      this.cb.toMenu();
    });
    document.querySelector('#btn-report-next').addEventListener('click', () => {
      this.dlgReport.close();
      this.cb.nextMap();
    });

    // Dock click & pointerdown drag support
    document.querySelectorAll('.tower-card').forEach((card) => {
      card.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        this.cb.audioAction('unlock');
        this.cb.startDragTool('tower', card.dataset.tower, e);
      });
      card.addEventListener('click', (e) => {
        if (e.detail === 0) {
          // Keyboard activation
          this.cb.selectTowerCard(card.dataset.tower);
        }
      });
    });

    document.querySelectorAll('.item-card').forEach((card) => {
      card.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        this.cb.audioAction('unlock');
        this.cb.startDragTool('item', card.dataset.item, e);
      });
    });

    // Inspector delegated buttons
    this.elInspectorBody.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.action === 'close') {
        this.clearSelection();
      } else if (btn.dataset.action === 'upgrade') {
        this.cb.upgradeTower(Number(btn.dataset.id), btn.dataset.branch || null);
      } else if (btn.dataset.action === 'withdraw') {
        this.cb.withdrawTower(Number(btn.dataset.id));
      } else if (btn.dataset.action === 'skill') {
        this.cb.triggerSkill(Number(btn.dataset.id));
      }
    });
  }

  showTitleScreen() {
    this.isTitleScreen = true;
    this.elTitle.hidden = false;
    this.elHud.hidden = true;
    this.elDemoBar.hidden = true;
    this.clearSelection();
  }

  showGameHud() {
    this.isTitleScreen = false;
    this.elTitle.hidden = true;
    this.elHud.hidden = false;
  }

  setDemoState(demoId, subtitle, elapsed, duration) {
    if (!demoId) {
      this.elDemoBar.hidden = true;
      this.elHud.classList.remove('demo-active');
      return;
    }
    this.elDemoBar.hidden = false;
    this.elHud.classList.add('demo-active');
    this.elDemoTitle.textContent = `实战演示 · ${DEMO_DEFS[demoId].title}`;
    this.elDemoSub.textContent = subtitle || '';
    const pct = Math.max(0, Math.min(100, (elapsed / Math.max(0.1, duration)) * 100));
    this.elDemoProg.style.width = `${pct.toFixed(1)}%`;
  }

  selectTower(id) {
    this.selectedTowerId = id;
    this.selectedEnemyId = null;
    this.selectedTile = null;
    this.lastRenderKey = '';
  }

  selectEnemy(id) {
    this.selectedEnemyId = id;
    this.selectedTowerId = null;
    this.selectedTile = null;
    this.lastRenderKey = '';
  }

  selectTile(tile) {
    this.selectedTile = tile;
    this.selectedTowerId = null;
    this.selectedEnemyId = null;
    this.lastRenderKey = '';
  }

  clearSelection() {
    this.selectedTowerId = null;
    this.selectedEnemyId = null;
    this.selectedTile = null;
    this.elInspector.hidden = true;
    this.lastRenderKey = '';
  }

  setActiveTool(tool) {
    this.activeTool = tool;
    document.querySelectorAll('.dock-card').forEach((el) => {
      const match = tool && (
        (tool.kind === 'tower' && el.dataset.tower === tool.id) ||
        (tool.kind === 'item' && el.dataset.item === tool.id)
      );
      el.classList.toggle('active', Boolean(match));
    });
    if (!tool) {
      this.elDockHint.textContent = '中键环绕 · Shift+中键平移 · 滚轮缩放 · 拖动卡片到战场部署';
    } else if (tool.kind === 'tower') {
      const def = TOWER_DEFS[tool.id];
      const extra = def.directional ? ` · 朝向：${FACING_VECS[tool.facing].label}（按 R 旋转）` : '';
      this.elDockHint.textContent = `正在部署【${def.name}】（${def.placementText}）${extra} · 右键/Esc 取消`;
    } else {
      const def = ITEM_DEFS[tool.id];
      this.elDockHint.textContent = `正在使用【${def.name}】（${def.targetText}） · 右键/Esc 取消`;
    }
  }

  openCodex() {
    this.dlgCodex.showModal();
  }

  openAudio() {
    this.dlgAudio.showModal();
  }

  renderCodexTab(tab) {
    this.codexTab = tab;
    const body = document.querySelector('#codex-body');
    if (tab === 'towers') {
      body.innerHTML = `<div class="codex-grid">${TOWER_ORDER.map((id) => {
        const d = TOWER_DEFS[id];
        const lv1 = d.levels[1];
        const lv2 = d.levels[2];
        const brHtml = lv2.branchChoice
          ? Object.values(lv2.branches).map((b) => `<div class="codex-branch"><strong>分支「${b.name}」</strong> (${b.costCompute}算力/${b.costIntel}情报)：${b.desc}</div>`).join('')
          : `<div class="codex-branch"><strong>2 级强化</strong> (${lv1.upgradeCompute}算力)：${lv2.desc}</div>`;
        const skillHtml = d.skill ? `<div class="codex-skill"><strong>主动技能「${d.skill.name}」</strong>（冷却 ${d.skill.cooldown}s）：${d.skill.desc}</div>` : '';
        return `
          <div class="codex-item">
            <div class="codex-item-head">
              <span class="codex-icon" style="color:${d.accent}">${ICONS[id]}</span>
              <div><h4>${d.name}</h4><small>${d.role} · ${d.placementText} · ${d.costCompute}算力${d.costIntelNode ? ` / 节点+${d.costIntelNode}情报` : ''}</small></div>
            </div>
            <p>${d.summary}</p>
            <div class="codex-stats">HP ${lv1.hp}${lv1.block ? ` · 阻挡 ${lv1.block}` : ''}${d.immuneEncryption ? ' · 免疫加密' : ''}</div>
            ${skillHtml}${brHtml}
          </div>`;
      }).join('')}</div>`;
    } else if (tab === 'enemies') {
      const eHtml = ENEMY_ORDER.map((id) => {
        const e = ENEMY_DEFS[id];
        return `<div class="codex-item">
          <div class="codex-item-head"><span class="dot-badge" style="background:${e.color}"></span><div><h4>${e.name}</h4><small>${e.category}</small></div></div>
          <p>${e.summary}</p>
          <div class="codex-stats">基础 HP ${e.hp} · 速度 ${e.speed} · 赏金 ${e.rewardCompute}算力${e.rewardIntel ? ` / +${e.rewardIntel}情报` : ''} · 核心伤害 ${e.coreDamage}</div>
        </div>`;
      }).join('');
      const bHtml = BOSS_ORDER.map((id) => {
        const b = BOSS_DEFS[id];
        return `<div class="codex-item boss-entry">
          <div class="codex-item-head"><span class="dot-badge boss" style="background:${b.color}"></span><div><h4>Boss：${b.name} · ${b.title}</h4><small>${b.mapName} 第 ${b.wave} 波</small></div></div>
          <p>${b.summary}</p>
          ${b.phases.map((p) => `<div class="codex-branch"><strong>${p.label}</strong>：${p.desc}</div>`).join('')}
        </div>`;
      }).join('');
      body.innerHTML = `<div class="codex-grid">${eHtml}${bHtml}</div>`;
    } else if (tab === 'items') {
      body.innerHTML = `<div class="codex-grid">${ITEM_ORDER.map((id) => {
        const d = ITEM_DEFS[id];
        return `<div class="codex-item">
          <div class="codex-item-head"><span class="codex-icon" style="color:${d.accent}">${ICONS[id]}</span><div><h4>${d.name}</h4><small>${d.targetText} · ${d.cost}${d.costType === 'intel' ? '情报' : '算力'} · 冷却 ${d.cooldown}s</small></div></div>
          <p>${d.summary}</p>
        </div>`;
      }).join('')}</div>`;
    } else if (tab === 'rules') {
      const tHtml = Object.values(TERRAIN_DEFS).map((t) => `<div class="codex-item compact">
        <div class="codex-item-head"><span class="swatch" style="background:${t.color}"></span><h4>${t.name}</h4></div>
        <p>${t.summary}</p>
      </div>`).join('');
      const sHtml = Object.values(STATUS_DEFS).map((s) => `<div class="codex-item compact">
        <div class="codex-item-head"><span class="swatch" style="background:${s.color}"></span><h4>${s.name}</h4></div>
        <p>${s.summary}</p>
      </div>`).join('');
      body.innerHTML = `<h4 class="codex-section-title">地形与节点规则</h4><div class="codex-grid two">${tHtml}</div>
        <h4 class="codex-section-title">状态与效果</h4><div class="codex-grid two">${sHtml}</div>`;
    }
  }

  showReport(engine) {
    const victory = engine.phase === 'victory';
    document.querySelector('#report-badge').textContent = victory ? '防线守稳 · 事件闭环' : '中枢失守 · 应急报告';
    document.querySelector('#report-badge').className = `report-badge ${victory ? 'win' : 'lose'}`;
    document.querySelector('#report-title').textContent = victory
      ? `【${engine.map.name}】入侵拦截成功`
      : `【${engine.map.name}】防线被突破`;
    document.querySelector('#report-sub').textContent = `自治域汐域守护日志 · 总用时 ${engine.time.toFixed(1)} 秒 · 波次 ${Math.min(engine.waveIndex + 1, engine.map.waves.length)}/${engine.map.waves.length}`;

    // Find MVP tower
    let mvp = '暂无';
    let bestScore = -1;
    for (const row of Object.values(engine.stats.damageByTower)) {
      const sc = row.dmg + row.heals * 1.6;
      if (sc > bestScore && sc > 0) { bestScore = sc; mvp = `${row.name}（${row.dmg} 伤害 / ${row.heals} 治疗）`; }
    }

    document.querySelector('#report-stats').innerHTML = `
      <div class="stat-box"><span>中枢完整度</span><strong>${engine.coreHp}/${engine.maxCoreHp}</strong></div>
      <div class="stat-box"><span>清除威胁</span><strong>${engine.stats.kills}</strong></div>
      <div class="stat-box"><span>路由改道次数</span><strong>${engine.stats.reroutes}</strong></div>
      <div class="stat-box"><span>累计情报</span><strong>${engine.stats.intelEarned}</strong></div>
      <div class="stat-box"><span>设备损毁</span><strong>${engine.stats.towersLost}</strong></div>
      <div class="stat-box"><span>技能/道具调用</span><strong>${engine.stats.skillsUsed}/${engine.stats.itemsUsed}</strong></div>
      <div class="stat-box wide"><span>核心贡献设备</span><strong>${mvp}</strong></div>
    `;

    document.querySelector('#report-logs').innerHTML = engine.logs.slice(0, 8).map((l) =>
      `<li class="log-${l.level}"><span>[${l.time.toFixed(1)}s]</span> ${l.text}</li>`
    ).join('');

    const idx = MAP_ORDER.indexOf(engine.mapId);
    document.querySelector('#btn-report-next').hidden = !(victory && idx >= 0 && idx < MAP_ORDER.length - 1);
    if (!this.dlgReport.open) this.dlgReport.showModal();
  }

  sync(engine, audio) {
    if (this.isTitleScreen) return;
    this.elTopMap.textContent = engine.map.name;
    this.elTopCompute.textContent = Math.floor(engine.compute);
    this.elTopIntel.textContent = Math.floor(engine.intel);
    this.elTopCore.textContent = `${engine.coreHp}/${engine.maxCoreHp}`;
    this.elTopCore.parentElement.classList.toggle('danger', engine.coreHp / engine.maxCoreHp < 0.35);

    const wCur = Math.max(1, Math.min(engine.map.waves.length, engine.waveIndex + 1 + (engine.waveState === 'prep' && engine.waveIndex < 0 ? 0 : 0)));
    this.elTopWave.textContent = `${engine.waveIndex < 0 ? 0 : wCur}/${engine.map.waves.length}`;

    this.elBtnPause.innerHTML = engine.paused ? `${ICONS.play}<span>继续</span>` : `${ICONS.pause}<span>暂停</span>`;
    this.elBtnPause.classList.toggle('paused', engine.paused);
    this.elSpeedBtns.forEach((b) => b.classList.toggle('active', Number(b.dataset.speed) === engine.speed));
    this.elBtnMute.innerHTML = audio.muted ? ICONS.mute : ICONS.volume;
    document.querySelector('#btn-audio-mute').textContent = audio.muted ? '取消静音' : '立即静音';

    // Forecast panel
    const fc = engine.getUpcomingForecast();
    if (fc) {
      const tag = fc.bossWave ? ' · Boss' : (fc.floodPeak ? ' · 洪峰' : '');
      this.elWaveCallBtn.hidden = !fc.isPrep || this.elHud.classList.contains('demo-active');
      this.elWaveCallBtn.textContent = `立即引流 (${Math.max(0, fc.timer).toFixed(0)}s)`;
      const entryRows = Object.entries(fc.byEntry).map(([eid, list]) => {
        if (!list.length) return '';
        const col = ENTRY_COLORS[eid]?.hex || '#4cb8ff';
        const items = list.map((g) => {
          const isB = g.type.startsWith('boss-');
          const name = isB ? BOSS_DEFS[g.type.replace('boss-', '')].name : ENEMY_DEFS[g.type].name;
          const dc = isB ? BOSS_DEFS[g.type.replace('boss-', '')].color : ENEMY_DEFS[g.type].color;
          return `<span class="fc-pill" style="--c:${dc}">${name} ×${g.count}</span>`;
        }).join('');
        return `<div class="fc-row"><span class="fc-entry" style="color:${col}">${eid} · ${engine.map.entries[eid].label}</span><div class="fc-pills">${items}</div></div>`;
      }).join('');
      const fcKey = `${fc.waveNumber}-${fc.isPrep}-${Math.floor(fc.timer)}-${entryRows}`;
      if (fcKey !== this._lastFcKey) {
        this._lastFcKey = fcKey;
        this.elForecastBody.innerHTML = `<div class="fc-head"><strong>第 ${fc.waveNumber}/${fc.totalWaves} 波${tag}</strong><span>${fc.label}</span></div>${entryRows}`;
      }
    }

    // Update dock affordability & cooldown overlays
    document.querySelectorAll('.tower-card').forEach((card) => {
      const def = TOWER_DEFS[card.dataset.tower];
      const afford = engine.compute >= def.costCompute;
      card.classList.toggle('unaffordable', !afford);
    });
    document.querySelectorAll('.item-card').forEach((card) => {
      const id = card.dataset.item;
      const def = ITEM_DEFS[id];
      const cd = engine.itemCooldowns[id] || 0;
      const afford = def.costType === 'intel' ? engine.intel >= def.cost : engine.compute >= def.cost;
      card.classList.toggle('unaffordable', !afford);
      card.classList.toggle('cooling', cd > 0);
      const ov = card.querySelector('.cd-overlay');
      if (cd > 0) {
        ov.textContent = `${cd.toFixed(0)}s`;
        ov.style.height = `${Math.min(100, (cd / def.cooldown) * 100)}%`;
      } else {
        ov.textContent = '';
        ov.style.height = '0%';
      }
    });

    // Toasts
    const toastHtml = engine.toasts.map((t) => `<div class="toast ${t.level}">${t.text}</div>`).join('');
    if (toastHtml !== this._lastToastHtml) {
      this._lastToastHtml = toastHtml;
      this.elToasts.innerHTML = toastHtml;
    }

    // Contextual Inspector
    this.syncInspector(engine);
  }

  syncInspector(engine) {
    if (this.selectedTowerId) {
      const tw = engine.towers.find((x) => x.id === this.selectedTowerId && !x.dead);
      if (!tw) { this.clearSelection(); return; }
      const def = TOWER_DEFS[tw.type];
      const st = engine.getTowerStats(tw);
      const key = `T-${tw.id}-${tw.level}-${tw.branch}-${Math.floor(tw.hp)}-${Math.floor(tw.shield)}-${Math.floor(tw.encryptedTimer * 2)}-${Math.floor(tw.skillCooldown * 2)}-${Math.floor(engine.compute)}-${Math.floor(engine.intel)}-${tw.blockedCount}`;
      if (key === this.lastRenderKey) return;
      this.lastRenderKey = key;
      this.elInspector.hidden = false;

      let upgradeHtml = '';
      if (tw.level === 1) {
        const lv2 = def.levels[2];
        if (lv2.branchChoice) {
          upgradeHtml = `<div class="ins-branches">${Object.values(lv2.branches).map((br) => {
            const ok = engine.compute >= br.costCompute && engine.intel >= br.costIntel;
            return `<button type="button" class="btn branch ${ok ? '' : 'disabled'}" data-action="upgrade" data-id="${tw.id}" data-branch="${br.id}">
              <strong>分支：${br.name}</strong>
              <small>${br.costCompute}算力 / ${br.costIntel}情报</small>
              <span>${br.desc}</span>
            </button>`;
          }).join('')}</div>`;
        } else {
          const c = def.levels[1].upgradeCompute;
          const ok = engine.compute >= c;
          upgradeHtml = `<button type="button" class="btn primary full ${ok ? '' : 'disabled'}" data-action="upgrade" data-id="${tw.id}">
            升级至 Lv2（${c} 算力）
          </button><p class="ins-note">${lv2.desc}</p>`;
        }
      } else {
        upgradeHtml = `<div class="ins-max">已达最高等级：${st.branchName ? `Lv2 · ${st.branchName}` : 'Lv2 强化态'}</div>`;
      }

      let skillHtml = '';
      if (st.skill) {
        const ready = tw.skillCooldown <= 0 && tw.encryptedTimer <= 0;
        skillHtml = `<button type="button" id="btn-tower-skill" class="btn skill full ${ready ? '' : 'disabled'}" data-action="skill" data-id="${tw.id}">
          ${tw.encryptedTimer > 0 ? '已加密（无法释放）' : (tw.skillCooldown > 0 ? `${st.skill.name} (${tw.skillCooldown.toFixed(1)}s)` : `释放「${st.skill.name}」`)}
        </button><p class="ins-note">${st.skill.desc}</p>`;
      }

      const refund = Math.floor(tw.investedCompute * 0.65);
      this.elInspectorBody.innerHTML = `
        <div class="ins-head">
          <span class="ins-icon" style="color:${def.accent}">${ICONS[tw.type]}</span>
          <div><h4>${def.name}${st.branchName ? ` · ${st.branchName}` : ` Lv${tw.level}`}</h4><small>${def.role} · (${tw.x},${tw.z})</small></div>
          <button type="button" class="icon-close" data-action="close" aria-label="关闭">×</button>
        </div>
        <div class="ins-badges">
          ${tw.encryptedTimer > 0 ? `<span class="tag bad">已加密 ${tw.encryptedTimer.toFixed(1)}s</span>` : ''}
          ${tw.shield > 0 ? `<span class="tag ok">护盾 +${Math.round(tw.shield)}</span>` : ''}
          ${tw.isNodeIsolator ? `<span class="tag warn">隔离节点</span>` : ''}
          ${def.immuneEncryption ? `<span class="tag ok">免疫加密</span>` : ''}
        </div>
        <div class="ins-kv">
          <span>生命值</span><strong>${Math.ceil(tw.hp)} / ${tw.maxHp}</strong>
          ${st.block ? `<span>阻挡</span><strong>${tw.blockedCount} / ${st.block}</strong>` : ''}
          ${st.damage ? `<span>攻击力</span><strong>${st.damage}</strong>` : ''}
          ${st.healAmount ? `<span>治疗量</span><strong>${st.healAmount} ×${st.healTargets}</strong>` : ''}
          ${def.directional ? `<span>朝向</span><strong>${FACING_VECS[tw.facing].label}</strong>` : ''}
          <span>累计输出/治疗</span><strong>${tw.totalDamage} / ${tw.totalHeals}</strong>
        </div>
        <p class="ins-desc">${st.desc}</p>
        ${skillHtml}
        ${upgradeHtml}
        <button type="button" class="btn danger-outline full" data-action="withdraw" data-id="${tw.id}">
          ${ICONS.trash} 撤下设备（退还 ${refund} 算力）
        </button>`;
      return;
    }

    if (this.selectedEnemyId) {
      const e = engine.enemies.find((x) => x.id === this.selectedEnemyId && !x.dead);
      if (!e) { this.clearSelection(); return; }
      const def = e.isBoss ? BOSS_DEFS[e.bossId] : ENEMY_DEFS[e.type];
      const key = `E-${e.id}-${Math.floor(e.hp)}-${Math.floor(e.shield)}-${e.revealed}-${e.bossPhase}`;
      if (key === this.lastRenderKey) return;
      this.lastRenderKey = key;
      this.elInspector.hidden = false;
      this.elInspectorBody.innerHTML = `
        <div class="ins-head">
          <span class="dot-badge" style="background:${def.color}"></span>
          <div><h4>${def.name}</h4><small>${e.isBoss ? def.title : def.category}</small></div>
          <button type="button" class="icon-close" data-action="close" aria-label="关闭">×</button>
        </div>
        <div class="ins-kv">
          <span>生命值</span><strong>${Math.ceil(e.hp)} / ${e.maxHp}</strong>
          ${e.shield > 0 ? `<span>护盾</span><strong>${Math.ceil(e.shield)}</strong>` : ''}
          <span>速度</span><strong>${(e.speed * e.slowFactor).toFixed(2)}</strong>
          <span>显形状态</span><strong>${e.revealed ? '已显形' : '伪装/潜伏'}</strong>
          <span>核心伤害</span><strong>-${e.coreDamage}</strong>
        </div>
        <p class="ins-desc">${def.summary}</p>`;
      return;
    }

    if (this.selectedTile) {
      const tile = this.selectedTile;
      const tdef = TERRAIN_DEFS[tile.type];
      const k = tileKey(tile.x, tile.z);
      const cd = engine.nodeCooldowns[k] || 0;
      const iso = engine.isolatedKeys.has(k);
      const key = `T-${k}-${iso}-${Math.floor(cd * 2)}`;
      if (key === this.lastRenderKey) return;
      this.lastRenderKey = key;
      this.elInspector.hidden = false;
      this.elInspectorBody.innerHTML = `
        <div class="ins-head">
          <span class="swatch" style="background:${tdef.color}"></span>
          <div><h4>${tile.label || tdef.name}</h4><small>${tdef.name} · (${tile.x},${tile.z})</small></div>
          <button type="button" class="icon-close" data-action="close" aria-label="关闭">×</button>
        </div>
        <div class="ins-badges">
          ${iso ? `<span class="tag warn">已隔离</span>` : (tile.type === 'node' ? `<span class="tag ok">直通</span>` : '')}
          ${cd > 0 ? `<span class="tag">冷却 ${cd.toFixed(1)}s</span>` : ''}
        </div>
        <p class="ins-desc">${tdef.summary}</p>`;
      return;
    }

    this.elInspector.hidden = true;
  }
}
