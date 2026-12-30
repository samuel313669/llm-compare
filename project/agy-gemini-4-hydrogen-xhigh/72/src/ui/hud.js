import { TOWER_CATALOG, TOWER_ORDER, ITEM_CATALOG, ITEM_ORDER, ENEMY_CATALOG } from '../data/catalog.js';

export class HudController {
  constructor() {
    this.towerCards = new Map();
    this.itemCards = new Map();
    this.lastForecastKey = '';
    this.lastLogHeadId = -1;
    this.toastTimer = 0;

    this.elMapName = document.getElementById('current-map-name');
    this.elWaveCounter = document.getElementById('wave-counter');
    this.elWaveTimer = document.getElementById('wave-timer-text');
    this.elNextWaveBtn = document.getElementById('btn-next-wave');
    this.elIntegrity = document.getElementById('val-integrity');
    this.elCompute = document.getElementById('val-compute');
    this.elIntel = document.getElementById('val-intel');
    this.elWaveBadge = document.getElementById('wave-title-badge');
    this.elForecastList = document.getElementById('forecast-list');
    this.elMiniLog = document.getElementById('mini-log-list');
    this.elPauseBtn = document.getElementById('btn-pause');
    this.elOrientBar = document.getElementById('orient-bar');
    this.elDemoBanner = document.getElementById('demo-banner');
    this.elDemoTag = document.getElementById('demo-tag');
    this.elDemoTimer = document.getElementById('demo-timer');
    this.elDemoSubtitle = document.getElementById('demo-subtitle');
    this.elToast = document.getElementById('toast-banner');

    this.buildCards();
  }

  buildCards() {
    const towerWrap = document.getElementById('tower-cards');
    towerWrap.innerHTML = '';
    for (const id of TOWER_ORDER) {
      const def = TOWER_CATALOG[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `card-tower-${id}`;
      btn.className = 'deploy-card';
      btn.dataset.tool = `tower:${id}`;
      const intelTag = def.costIntelOnNode > 0
        ? (def.placement === 'node' ? ` + ${def.costIntelOnNode}◈` : ` (节点+${def.costIntelOnNode}◈)`)
        : '';
      btn.innerHTML = `
        <div class="card-top">
          <span class="card-name">${def.name}</span>
          <span class="card-dot" style="background:${def.color}"></span>
        </div>
        <span class="card-role">${def.role} · ${def.placement === 'platform' ? '平台' : def.placement === 'node' ? '节点' : def.placement === 'link' ? '链路' : '链/节'}</span>
        <span class="card-cost">${def.costCompute}⚡${intelTag}</span>
      `;
      towerWrap.appendChild(btn);
      this.towerCards.set(id, btn);
    }

    const itemWrap = document.getElementById('item-cards');
    itemWrap.innerHTML = '';
    for (const id of ITEM_ORDER) {
      const item = ITEM_CATALOG[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `card-item-${id}`;
      btn.className = 'deploy-card';
      btn.dataset.tool = `item:${id}`;
      const costUnit = item.costType === 'intel' ? '◈' : '⚡';
      btn.innerHTML = `
        <div class="card-top">
          <span class="card-name">${item.name}</span>
          <span class="card-dot" style="background:${item.color}"></span>
        </div>
        <span class="card-role">${item.targetText}</span>
        <span class="card-cost">${item.cost}${costUnit} · ${item.cooldown}s</span>
        <span class="card-cd" hidden></span>
      `;
      itemWrap.appendChild(btn);
      this.itemCards.set(id, btn);
    }
  }

  showToast(msg, duration = 2.6) {
    this.elToast.textContent = msg;
    this.elToast.hidden = false;
    this.toastTimer = duration;
  }

  tickToast(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.elToast.hidden = true;
      }
    }
  }

  update(sim, interactionState, demoDirector) {
    this.elMapName.textContent = sim.map.name;
    this.elWaveCounter.textContent = `波次 ${sim.waveIndex} / ${sim.totalWaves}`;
    this.elIntegrity.textContent = `${sim.integrity} / ${sim.maxIntegrity}`;
    this.elCompute.textContent = `${Math.floor(sim.compute)} ⚡`;
    this.elIntel.textContent = `${Math.floor(sim.intel)} ◈`;

    if (sim.waveState === 'prep' && sim.waveIndex < sim.totalWaves) {
      this.elWaveTimer.textContent = `${Math.max(0, sim.waveTimer).toFixed(1)}s 后出击`;
      this.elNextWaveBtn.disabled = false;
    } else if (sim.waveState === 'active') {
      this.elWaveTimer.textContent = `交战中 · 敌军 ${sim.enemies.length}`;
      this.elNextWaveBtn.disabled = true;
    } else {
      this.elWaveTimer.textContent = sim.waveState === 'victory' ? '防守成功' : '已失守';
      this.elNextWaveBtn.disabled = true;
    }

    this.elPauseBtn.textContent = sim.paused ? '继续' : '暂停';
    this.elPauseBtn.classList.toggle('paused-on', sim.paused);

    document.querySelectorAll('.speed-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.speed) === sim.speedMultiplier);
    });

    const activeTool = (demoDirector && demoDirector.active && demoDirector.demoInteraction?.activeTool) || interactionState.activeTool;

    for (const [id, btn] of this.towerCards.entries()) {
      const def = TOWER_CATALOG[id];
      const needIntel = def.placement === 'node' ? def.costIntelOnNode : 0;
      const canAfford = sim.compute >= def.costCompute && sim.intel >= needIntel;
      btn.classList.toggle('disabled-res', !canAfford);
      btn.classList.toggle('selected', activeTool === `tower:${id}`);
    }

    for (const [id, btn] of this.itemCards.entries()) {
      const item = ITEM_CATALOG[id];
      const cd = sim.itemCooldowns[id] || 0;
      const canAfford = item.costType === 'intel' ? sim.intel >= item.cost : sim.compute >= item.cost;
      btn.classList.toggle('disabled-res', !canAfford || cd > 0.01);
      btn.classList.toggle('selected', activeTool === `item:${id}`);
      const cdSpan = btn.querySelector('.card-cd');
      if (cd > 0.01) {
        cdSpan.hidden = false;
        cdSpan.textContent = `${cd.toFixed(1)}s`;
      } else {
        cdSpan.hidden = true;
      }
    }

    // 朝向确认浮条
    if (interactionState.pendingOrient && (!demoDirector || !demoDirector.active)) {
      this.elOrientBar.hidden = false;
      this.elOrientBar.querySelectorAll('.dir-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.dir === interactionState.pendingOrient.dir);
      });
    } else {
      this.elOrientBar.hidden = true;
    }

    // 实战演示字幕条
    if (demoDirector && demoDirector.active) {
      this.elDemoBanner.hidden = false;
      this.elDemoTag.textContent = `实战演示 · ${demoDirector.config.title}`;
      const curSec = Math.min(demoDirector.config.duration, Math.floor(demoDirector.time));
      const totSec = demoDirector.config.duration;
      this.elDemoTimer.textContent = `${String(Math.floor(curSec / 60)).padStart(2, '0')}:${String(curSec % 60).padStart(2, '0')} / ${String(Math.floor(totSec / 60)).padStart(2, '0')}:${String(totSec % 60).padStart(2, '0')}`;
      this.elDemoSubtitle.textContent = demoDirector.subtitle;
    } else {
      this.elDemoBanner.hidden = true;
    }

    // 更新流量预报（当前波或下一波）
    const forecastWaveIdx = sim.waveState === 'active'
      ? Math.max(0, sim.waveIndex - 1)
      : Math.min(sim.totalWaves - 1, sim.waveIndex);
    const forecastKey = `${sim.map.id}:${forecastWaveIdx}:${sim.waveState}`;
    if (forecastKey !== this.lastForecastKey) {
      this.lastForecastKey = forecastKey;
      const w = sim.map.waves[forecastWaveIdx];
      if (w) {
        this.elWaveBadge.textContent = `第 ${w.id} 波 · ${w.title}`;
        const byEntry = new Map();
        for (const ek of Object.keys(sim.map.entries)) byEntry.set(ek, new Map());
        for (const sp of w.spawns) {
          const m = byEntry.get(sp.entry);
          if (m) m.set(sp.type, (m.get(sp.type) || 0) + sp.count);
        }
        let html = '';
        for (const [ek, en] of Object.entries(sim.map.entries)) {
          const mapCounts = byEntry.get(ek);
          const parts = [];
          if (mapCounts) {
            for (const [et, cnt] of mapCounts.entries()) {
              parts.push(`${ENEMY_CATALOG[et].name}×${cnt}`);
            }
          }
          html += `
            <div class="forecast-row" style="border-left-color:${en.color}">
              <span class="forecast-entry" style="color:${en.color}">${ek} ${en.label.split('·')[1] || ''}</span>
              <span class="forecast-threats">${parts.length ? parts.join(' ') : '无来袭'}</span>
            </div>
          `;
        }
        this.elForecastList.innerHTML = html;
      }
    }

    // 更新迷你系统日志
    const headId = sim.logs[0]?.id ?? -1;
    if (headId !== this.lastLogHeadId) {
      this.lastLogHeadId = headId;
      this.elMiniLog.innerHTML = sim.logs
        .slice(0, 7)
        .map(
          (l) => `<div class="log-item"><span class="log-stamp">[${l.stamp}]</span><span class="log-tag">${l.tag}</span>${l.message}</div>`
        )
        .join('');
    }
  }
}
