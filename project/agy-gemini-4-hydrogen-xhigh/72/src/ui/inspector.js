import { TOWER_CATALOG, ENEMY_CATALOG, TERRAIN_CATALOG } from '../data/catalog.js';
import { tileKey } from '../sim/pathfinding.js';

export class InspectorController {
  constructor() {
    this.elBody = document.getElementById('inspector-body');
    this.lastRenderKey = '';
  }

  update(sim, interactionState, demoDirector, callbacks) {
    const selTowerId = (demoDirector && demoDirector.active && demoDirector.demoInteraction?.selectedTowerId) || interactionState.selectedTowerId;
    const selTower = selTowerId ? sim.getTowerById(selTowerId) : null;
    const selEnemy = interactionState.selectedEnemyId
      ? sim.enemies.find((e) => e.id === interactionState.selectedEnemyId && e.alive)
      : null;
    const selTile = interactionState.selectedTile;

    if (selTower) {
      const def = TOWER_CATALOG[selTower.type];
      const skillCdStr = selTower.skillMaxCooldown > 0 ? selTower.skillCooldown.toFixed(1) : '-';
      const key = `tower:${selTower.id}:${selTower.level}:${selTower.branch}:${Math.round(selTower.hp)}:${Math.round(selTower.shield)}:${selTower.encryptedTimer > 0 ? selTower.encryptedTimer.toFixed(1) : 0}:${skillCdStr}:${Math.floor(sim.compute)}:${Math.floor(sim.intel)}`;
      if (key === this.lastRenderKey) return;
      this.lastRenderKey = key;

      const statusText = selTower.encryptedTimer > 0
        ? `加密停机 (${selTower.encryptedTimer.toFixed(1)}s)`
        : selTower.shield > 0
          ? `护盾 ${Math.round(selTower.shield)}`
          : '运行正常';

      let specDesc = def.lv1.summary;
      if (selTower.level >= 2) {
        specDesc = def.branches ? def.branches[selTower.branch].summary : def.lv2.summary;
      }

      const dirLabel = { N: '北', E: '东', S: '南', W: '西' }[selTower.dir] || '南';
      const refund = Math.round(selTower.investedCompute * 0.65);

      let actionsHtml = '';
      if (def.skill) {
        const ready = selTower.skillCooldown <= 0.01 && selTower.encryptedTimer <= 0;
        const cdTxt = selTower.encryptedTimer > 0
          ? '被加密锁定'
          : selTower.skillCooldown > 0.01
            ? `冷却 ${selTower.skillCooldown.toFixed(1)}s`
            : '就绪 · 点击释放';
        actionsHtml += `
          <button type="button" id="btn-tower-skill" class="insp-btn-wide btn-primary" ${ready ? '' : 'disabled'}>
            <div class="insp-btn-head">
              <span>主动技：${def.skill.name}</span>
              <span>${cdTxt}</span>
            </div>
            <span class="insp-btn-desc">${def.skill.desc}</span>
          </button>
        `;
      }

      if (selTower.level === 1) {
        if (def.branches) {
          for (const bKey of ['A', 'B']) {
            const br = def.branches[bKey];
            const afford = sim.compute >= br.costCompute && sim.intel >= br.costIntel;
            actionsHtml += `
              <button type="button" class="insp-btn-wide btn-accent btn-upgrade-branch" data-branch="${bKey}" ${afford ? '' : 'disabled'}>
                <div class="insp-btn-head">
                  <span>分支 ${bKey}：${br.name}</span>
                  <span>${br.costCompute}⚡ + ${br.costIntel}◈</span>
                </div>
                <span class="insp-btn-desc">${br.summary}</span>
              </button>
            `;
          }
        } else {
          const lv2 = def.lv2;
          const afford = sim.compute >= lv2.costCompute && sim.intel >= (lv2.costIntel || 0);
          actionsHtml += `
            <button type="button" id="btn-upgrade-lv2" class="insp-btn-wide btn-accent" ${afford ? '' : 'disabled'}>
              <div class="insp-btn-head">
                <span>升级：${lv2.name}</span>
                <span>${lv2.costCompute}⚡</span>
              </div>
              <span class="insp-btn-desc">${lv2.summary}</span>
            </button>
          `;
        }
      }

      actionsHtml += `
        <button type="button" id="btn-tower-withdraw" class="insp-btn-wide btn-danger">
          <div class="insp-btn-head">
            <span>撤下设备${selTower.onNode ? '（解除节点隔离）' : ''}</span>
            <span>+${refund}⚡</span>
          </div>
          <span class="insp-btn-desc">${selTower.onNode ? '撤下后节点恢复直通，并进入 8 秒重同步冷却（不返还情报）。' : '退还 65% 算力投入。'}</span>
        </button>
      `;

      this.elBody.innerHTML = `
        <div class="insp-title">
          <span>${selTower.name}</span>
          <span class="badge-chip">Lv${selTower.level}${selTower.branch ? '·分支' + selTower.branch : ''}</span>
        </div>
        <p class="insp-sub">${specDesc}</p>
        <div class="insp-stats">
          <div class="insp-stat"><span class="insp-stat-k">耐久 / 护盾</span><span class="insp-stat-v">${Math.round(selTower.hp)}/${selTower.maxHp}${selTower.shield > 0 ? ' +' + Math.round(selTower.shield) : ''}</span></div>
          <div class="insp-stat"><span class="insp-stat-k">状态</span><span class="insp-stat-v" style="color:${selTower.encryptedTimer > 0 ? '#e879f9' : '#34d399'}">${statusText}</span></div>
          <div class="insp-stat"><span class="insp-stat-k">${selTower.type === 'repair' ? '治疗量' : '攻击力'}</span><span class="insp-stat-v">${selTower.type === 'repair' ? selTower.heal + '/次' : selTower.atk}</span></div>
          <div class="insp-stat"><span class="insp-stat-k">${def.directional ? '射程 / 朝向' : '阻挡 / 半径'}</span><span class="insp-stat-v">${def.directional ? `${selTower.range} · ${dirLabel}` : `${selTower.block} 阻挡 · ${selTower.range || selTower.tauntRadius || 0}格`}</span></div>
        </div>
        <div class="insp-actions">${actionsHtml}</div>
      `;

      document.getElementById('btn-tower-skill')?.addEventListener('click', () => callbacks.onSkill(selTower.id));
      document.getElementById('btn-upgrade-lv2')?.addEventListener('click', () => callbacks.onUpgrade(selTower.id, null));
      this.elBody.querySelectorAll('.btn-upgrade-branch').forEach((b) => {
        b.addEventListener('click', () => callbacks.onUpgrade(selTower.id, b.dataset.branch));
      });
      document.getElementById('btn-tower-withdraw')?.addEventListener('click', () => callbacks.onWithdraw(selTower.id));
      return;
    }

    if (selEnemy) {
      const def = ENEMY_CATALOG[selEnemy.type];
      const key = `enemy:${selEnemy.id}:${Math.round(selEnemy.hp)}:${Math.round(selEnemy.shield)}:${selEnemy.bossPhase}:${selEnemy.cloaked}:${selEnemy.snaredTimer > 0}`;
      if (key === this.lastRenderKey) return;
      this.lastRenderKey = key;
      this.elBody.innerHTML = `
        <div class="insp-title">
          <span>${selEnemy.name}</span>
          <span class="badge-chip">${def.category}</span>
        </div>
        <p class="insp-sub">${def.desc}</p>
        <div class="insp-stats">
          <div class="insp-stat"><span class="insp-stat-k">生命 / 护盾</span><span class="insp-stat-v">${Math.round(selEnemy.hp)}/${selEnemy.maxHp}${selEnemy.shield > 0 ? ' +' + Math.round(selEnemy.shield) : ''}</span></div>
          <div class="insp-stat"><span class="insp-stat-k">攻塔 / 占阻</span><span class="insp-stat-v">${selEnemy.atk} · 占${selEnemy.blockCost}</span></div>
          <div class="insp-stat"><span class="insp-stat-k">当前状态</span><span class="insp-stat-v">${selEnemy.cloaked ? '伪装潜伏' : selEnemy.snaredTimer > 0 ? '诱捕禁锢' : selEnemy.slowTimer > 0 ? '减速中' : '推进中'}</span></div>
          <div class="insp-stat"><span class="insp-stat-k">目标出口</span><span class="insp-stat-v">${selEnemy.targetExitKey || 'X'}</span></div>
        </div>
      `;
      return;
    }

    if (selTile) {
      const ch = sim.getTileChar(selTile.x, selTile.z);
      const tKey = tileKey(selTile.x, selTile.z);
      const ns = ch === 'N' ? sim.nodeStates.get(tKey) : null;
      const key = `tile:${tKey}:${ns ? ns.isolatedBy + ':' + ns.resyncCooldown.toFixed(1) : ch}:${sim.downgradeSet.has(tKey)}`;
      if (key === this.lastRenderKey) return;
      this.lastRenderKey = key;

      if (ns) {
        const st = ns.isolatedBy === 'tower'
          ? '已隔离（防御塔）'
          : ns.isolatedBy === 'isolator'
            ? `应急隔离 (${Math.ceil(ns.isolatorTimer)}s)`
            : ns.resyncCooldown > 0
              ? `冷却中 (${ns.resyncCooldown.toFixed(1)}s)`
              : '直通状态';
        this.elBody.innerHTML = `
          <div class="insp-title">
            <span>${ns.id} · ${ns.name}</span>
            <span class="badge-chip">${st}</span>
          </div>
          <p class="insp-sub">${ns.desc}</p>
          <div class="insp-stats">
            <div class="insp-stat"><span class="insp-stat-k">坐标</span><span class="insp-stat-v">(${ns.x}, ${ns.z})</span></div>
            <div class="insp-stat"><span class="insp-stat-k">隔离回报</span><span class="insp-stat-v">交战时 +2◈/3s</span></div>
          </div>
          <p class="insp-sub">可部署「防火墙」或「网闸」实现隔离改道，或投放「应急隔离器」。</p>
        `;
        return;
      }

      const terrId = ch === 'P' ? 'platform' : ch === 'G' ? 'legacy' : (ch === '.' || ch === '~') ? 'obstacle' : 'link';
      const terr = TERRAIN_CATALOG.find((x) => x.id === terrId);
      this.elBody.innerHTML = `
        <div class="insp-title">
          <span>${terr.name}</span>
          <span class="badge-chip">(${selTile.x}, ${selTile.z})</span>
        </div>
        <p class="insp-sub">${terr.desc}</p>
      `;
      return;
    }

    // 默认战区战术简报
    const idleKey = `idle:${sim.map.id}:${sim.stats.reroutesTriggered}:${sim.stats.kills}`;
    if (idleKey === this.lastRenderKey) return;
    this.lastRenderKey = idleKey;

    const nodesSummary = Array.from(sim.nodeStates.values())
      .map((ns) => {
        const tag = ns.isolatedBy ? '已隔离' : ns.resyncCooldown > 0 ? `冷却${ns.resyncCooldown.toFixed(0)}s` : '直通';
        return `<div class="insp-stat"><span class="insp-stat-k">${ns.id} ${ns.name}</span><span class="insp-stat-v">${tag}</span></div>`;
      })
      .join('');

    this.elBody.innerHTML = `
      <div class="insp-title">
        <span>${sim.map.name}</span>
        <span class="badge-chip">${sim.map.tag}</span>
      </div>
      <p class="insp-sub">${sim.map.tacticalHint}</p>
      <div class="insp-stats">${nodesSummary}</div>
      <p class="insp-sub">左键点击任意防御塔、交换节点或敌方单位可查看实时参数与执行升级/技能操作。</p>
    `;
  }
}
