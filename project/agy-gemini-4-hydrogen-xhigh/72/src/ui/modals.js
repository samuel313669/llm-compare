import { MAPS } from '../data/maps.js';
import {
  TOWER_CATALOG,
  TOWER_ORDER,
  ENEMY_CATALOG,
  ITEM_CATALOG,
  ITEM_ORDER,
  STATUS_CATALOG,
  TERRAIN_CATALOG,
} from '../data/catalog.js';
import { DEMO_CONFIGS } from '../sim/demos.js';

export class ModalsController {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.dlgLevels = document.getElementById('dialog-levels');
    this.dlgDemos = document.getElementById('dialog-demos');
    this.dlgManual = document.getElementById('dialog-manual');
    this.dlgThreats = document.getElementById('dialog-threats');
    this.dlgReport = document.getElementById('dialog-report');

    this.populateManual();
    this.populateThreats();
    this.populateDemos();
  }

  renderMiniMapSvg(map) {
    const w = 272;
    const h = 176;
    const cw = w / map.cols;
    const ch = h / map.rows;
    let rects = '';
    for (let z = 0; z < map.rows; z++) {
      for (let x = 0; x < map.cols; x++) {
        const c = map.grid[z][x];
        let fill = '#0b1220';
        if (c === 'L') fill = '#1e3a5f';
        else if (c === 'G') fill = '#78350f';
        else if (c === 'P') fill = '#334155';
        else if (c === 'N') fill = '#10b981';
        else if (c === '~') fill = '#0891b2';
        else if (c === 'A' || c === 'B' || c === 'C') fill = '#22d3ee';
        else if (c === 'X' || c === 'Y') fill = '#f59e0b';
        rects += `<rect x="${(x * cw).toFixed(1)}" y="${(z * ch).toFixed(1)}" width="${(cw - 0.8).toFixed(1)}" height="${(ch - 0.8).toFixed(1)}" rx="2" fill="${fill}" />`;
      }
    }
    return `<svg class="mini-map-svg" viewBox="0 0 ${w} ${h}" aria-hidden="true">${rects}</svg>`;
  }

  openLevels(currentMapId) {
    const body = document.getElementById('levels-content');
    body.innerHTML = MAPS.map(
      (m) => `
      <article class="level-card ${m.id === currentMapId ? 'active-map' : ''}">
        <div class="level-head">
          <span class="level-name">${m.index}. ${m.name}</span>
          <span class="badge-chip">${m.tag}</span>
        </div>
        ${this.renderMiniMapSvg(m)}
        <p class="level-desc">${m.description}</p>
        <p class="level-desc" style="color:#38bdf8">${m.tacticalHint}</p>
        <button type="button" class="btn-primary btn-enter-map" data-map="${m.id}">
          ${m.id === currentMapId ? '重新进入该防区' : '部署至该防区'}
        </button>
      </article>
    `
    ).join('');

    body.querySelectorAll('.btn-enter-map').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dlgLevels.close();
        this.callbacks.onSelectMap(btn.dataset.map);
      });
    });

    this.dlgLevels.showModal();
  }

  populateDemos() {
    const body = document.getElementById('demos-content');
    const cards = DEMO_CONFIGS.map(
      (d, idx) => `
      <article class="codex-card">
        <div class="codex-card-title">
          <span>演练 0${idx + 1} · ${d.title}</span>
          <span class="codex-meta">${d.duration} 秒 · ${d.id}</span>
        </div>
        <p class="codex-text">${d.summary}</p>
        <button type="button" class="btn-accent btn-start-demo" data-run="${d.id}">立即播放该段实战演示</button>
      </article>
    `
    ).join('');

    body.innerHTML = `
      <p class="codex-text">三段实时实战演练（正常 1x 速度合计 58 秒 ≤ 60 秒）均运行于真实游戏逻辑之上，包含虚拟鼠标拖放、改道预览、镜头追踪与中文解说字幕，可随时退出。</p>
      <div class="codex-grid">${cards}</div>
      <div class="report-actions">
        <button type="button" id="btn-play-all-demos" class="btn-primary">连续播放三段完整演示 (58s)</button>
      </div>
    `;

    body.querySelectorAll('.btn-start-demo').forEach((b) => {
      b.addEventListener('click', () => {
        this.dlgDemos.close();
        this.callbacks.onStartDemo(b.dataset.run, false);
      });
    });
    document.getElementById('btn-play-all-demos')?.addEventListener('click', () => {
      this.dlgDemos.close();
      this.callbacks.onStartDemo('demo-1', true);
    });
  }

  openDemos() {
    this.dlgDemos.showModal();
  }

  populateManual() {
    const body = document.getElementById('manual-content');
    const towersHtml = TOWER_ORDER.map((id) => {
      const t = TOWER_CATALOG[id];
      let lv2Html = '';
      if (t.branches) {
        lv2Html = `<p class="codex-text"><strong>二阶分支 A（${t.branches.A.name}，${t.branches.A.costCompute}⚡+${t.branches.A.costIntel}◈）：</strong>${t.branches.A.summary}</p>
                   <p class="codex-text"><strong>二阶分支 B（${t.branches.B.name}，${t.branches.B.costCompute}⚡+${t.branches.B.costIntel}◈）：</strong>${t.branches.B.summary}</p>`;
      } else {
        lv2Html = `<p class="codex-text"><strong>二阶升级（${t.lv2.name}，${t.lv2.costCompute}⚡）：</strong>${t.lv2.summary}</p>`;
      }
      const skillHtml = t.skill
        ? `<p class="codex-text" style="color:#34d399"><strong>主动技能「${t.skill.name}」（冷却 ${t.skill.cooldown}s）：</strong>${t.skill.desc}</p>`
        : '';
      return `
        <article class="codex-card">
          <div class="codex-card-title">
            <span style="color:${t.color}">${t.name} · ${t.role}</span>
            <span class="codex-meta">${t.costCompute}⚡${t.costIntelOnNode ? ` +${t.costIntelOnNode}◈(节点)` : ''}</span>
          </div>
          <p class="codex-text"><strong>部署位置：</strong>${t.placementText} ｜ <strong>一阶：</strong>${t.lv1.summary}</p>
          ${lv2Html}
          ${skillHtml}
        </article>
      `;
    }).join('');

    const itemsHtml = ITEM_ORDER.map((id) => {
      const it = ITEM_CATALOG[id];
      return `
        <article class="codex-card">
          <div class="codex-card-title">
            <span style="color:${it.color}">${it.name}</span>
            <span class="codex-meta">${it.cost}${it.costType === 'intel' ? '◈' : '⚡'} · 冷却 ${it.cooldown}s</span>
          </div>
          <p class="codex-text"><strong>目标：</strong>${it.targetText} ｜ ${it.desc}</p>
        </article>
      `;
    }).join('');

    const terrainHtml = TERRAIN_CATALOG.map(
      (tr) => `
      <article class="codex-card">
        <div class="codex-card-title"><span style="color:${tr.color}">${tr.name}</span></div>
        <p class="codex-text">${tr.desc}</p>
      </article>
    `
    ).join('');

    body.innerHTML = `
      <h2 class="codex-section-title">防御设备（6 类 · 含二阶进化与互斥分支）</h2>
      <div class="codex-grid">${towersHtml}</div>
      <h2 class="codex-section-title">战术道具（3 类）</h2>
      <div class="codex-grid">${itemsHtml}</div>
      <h2 class="codex-section-title">网络地形与路由规则</h2>
      <div class="codex-grid">${terrainHtml}</div>
    `;
  }

  openManual() {
    this.dlgManual.showModal();
  }

  populateThreats() {
    const body = document.getElementById('threats-content');
    const regulars = ['worm', 'flood', 'trojan', 'ransom', 'hotspot', 'packer']
      .map((id) => {
        const e = ENEMY_CATALOG[id];
        return `
          <article class="codex-card">
            <div class="codex-card-title">
              <span style="color:${e.color}">${e.name} · ${e.category}</span>
              <span class="codex-meta">HP ${e.hp} · 移速 ${e.speed} · 占阻 ${e.blockCost}</span>
            </div>
            <p class="codex-text">${e.desc}</p>
          </article>
        `;
      })
      .join('');

    const bosses = ['boss_puppet', 'boss_mirage', 'boss_lurk']
      .map((id) => {
        const b = ENEMY_CATALOG[id];
        return `
          <article class="codex-card">
            <div class="codex-card-title">
              <span style="color:${b.color}">${b.name} · ${b.mapName}</span>
              <span class="codex-meta">HP ${b.hp} · 完整度威胁 -${b.integrityLoss}</span>
            </div>
            <p class="codex-text">${b.desc}</p>
          </article>
        `;
      })
      .join('');

    const statuses = STATUS_CATALOG.map(
      (s) => `
      <article class="codex-card">
        <div class="codex-card-title"><span style="color:${s.color}">${s.name}</span></div>
        <p class="codex-text">${s.desc}</p>
      </article>
    `
    ).join('');

    body.innerHTML = `
      <h2 class="codex-section-title">蛰影常规入侵程序（6 类）</h2>
      <div class="codex-grid">${regulars}</div>
      <h2 class="codex-section-title">战区终极首领（3 位）</h2>
      <div class="codex-grid">${bosses}</div>
      <h2 class="codex-section-title">战斗状态与反制机制</h2>
      <div class="codex-grid">${statuses}</div>
    `;
  }

  openThreats() {
    this.dlgThreats.showModal();
  }

  openReport(sim) {
    if (this.dlgReport.open) return;
    const isWin = sim.waveState === 'victory';
    const body = document.getElementById('report-content');
    body.innerHTML = `
      <div class="codex-card" style="border-color:${isWin ? '#34d399' : '#fb7185'}">
        <div class="codex-card-title">
          <span style="color:${isWin ? '#34d399' : '#fb7185'};font-size:18px;">
            ${isWin ? '✔ 防御成功 · 汐域核心网络完整保全' : '✖ 防线失守 · 中枢完整度归零'}
          </span>
          <span class="codex-meta">战区：${sim.map.name} · 第 ${sim.waveIndex}/${sim.totalWaves} 波</span>
        </div>
        <p class="codex-text">
          ${isWin
            ? `守护进程成功抵御「蛰影」全部 ${sim.totalWaves} 波攻势，中枢完整度保留 ${sim.integrity}/${sim.maxIntegrity}。`
            : `恶意流量突破第 ${sim.waveIndex} 波防线并导致中枢宕机，请调整节点隔离策略与防空/净化配比后重试。`}
        </p>
      </div>
      <div class="report-summary">
        <div class="report-box"><span class="insp-stat-k">歼灭威胁</span><span class="insp-stat-v">${sim.stats.kills} 个</span></div>
        <div class="report-box"><span class="insp-stat-k">累计输出</span><span class="insp-stat-v">${sim.stats.damageDealt}</span></div>
        <div class="report-box"><span class="insp-stat-k">动态改道次数</span><span class="insp-stat-v">${sim.stats.reroutesTriggered} 次</span></div>
        <div class="report-box"><span class="insp-stat-k">部署 / 损毁</span><span class="insp-stat-v">${sim.stats.towersBuilt} / ${sim.stats.towersLost}</span></div>
      </div>
      <div class="report-actions">
        <button type="button" id="btn-report-levels" class="btn-accent">返回关卡选择</button>
        <button type="button" id="btn-report-restart" class="btn-primary">重开本图</button>
      </div>
    `;

    document.getElementById('btn-report-levels')?.addEventListener('click', () => {
      this.dlgReport.close();
      this.openLevels(sim.map.id);
    });
    document.getElementById('btn-report-restart')?.addEventListener('click', () => {
      this.dlgReport.close();
      this.callbacks.onRestart();
    });

    this.dlgReport.showModal();
  }
}
