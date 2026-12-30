/* ==========================================================================
   Screen 4: Party Formation & Character Growth (编队与角色养成)
   ========================================================================== */

import { ELEMENTS, RARITIES, SIGIL_POOL, SIGIL_MAP, TRAIT_DEFS } from '../data.js';
import { elementIcon, weaponIcon, skillIcon, itemIcon, airshipCrestSvg } from '../icons.js';
import { computeCharStats, computePartyTotalPower, getSelectedQuest } from '../state.js';
import { audio } from '../audio.js';

function easeOutCubic(x) {
  const c = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - c, 3);
}

export class PartyScreen {
  constructor(app) {
    this.app = app;
    this.root = null;
    this.view = 'formation'; // 'formation' | 'growth'
    this.swapSlotIdx = null;
    this.growthCharId = 'aylin';
    this.selectedSkillSlot = 0;
    this.selectedSigilSlot = 4;
    this.previewSkillId = null;
    this.previewSigilId = null;
    this.viewElapsed = 0;
  }

  mount(container, opts = {}) {
    this.view = opts.growthCharId ? 'growth' : 'formation';
    this.growthCharId = opts.growthCharId || this.app.state.partyIds[0] || 'aylin';
    this.swapSlotIdx = null;
    this.selectedSkillSlot = 3;
    this.selectedSigilSlot = 4;
    this.previewSkillId = null;
    this.previewSigilId = null;
    this.viewElapsed = 0;

    const el = document.createElement('section');
    el.className = 'screen party-screen';
    el.innerHTML = `
      <header class="game-header">
        <div class="header-title-group">
          <div class="header-crest">${airshipCrestSvg(28)}</div>
          <div class="header-title-text">
            <h1 id="party-header-title">出击编队</h1>
            <div class="sub" id="party-header-sub">AIRSHIP DECK // SQUAD FORMATION & GROWTH</div>
          </div>
        </div>
        <div class="header-right-cluster">
          <div class="airship-status-tag">
            <span>当前委托：<strong id="party-quest-mini"></strong></span>
          </div>
          <button class="btn-back" id="party-back-btn"><span class="keycap">ESC</span><span id="party-back-label">返回任务</span></button>
        </div>
      </header>

      <div class="party-body" id="party-body"></div>
      <div id="party-modal-host"></div>

      <div class="key-hints-bar" id="party-key-hints">
        <span class="key-hint"><kbd>CLICK</kbd> 更换队员 / 打开养成</span>
        <span class="key-hint"><kbd>ENTER</kbd> 确认出击</span>
        <span class="key-hint"><kbd>ESC</kbd> 返回上一层</span>
      </div>
    `;

    container.appendChild(el);
    this.root = el;

    el.querySelector('#party-back-btn').addEventListener('click', () => this.goBack());

    this.render();
    this.update(0, 0);
  }

  unmount() {
    this.root = null;
  }

  goBack() {
    audio.playBack();
    if (this.swapSlotIdx !== null) {
      this.swapSlotIdx = null;
      this._renderSwapModal();
      return;
    }
    if (this.view === 'growth') {
      this.view = 'formation';
      this.previewSkillId = null;
      this.previewSigilId = null;
      this.viewElapsed = 0;
      this.render();
      return;
    }
    this.app.navigate('quest');
  }

  openSwapModal(slotIdx) {
    this.swapSlotIdx = slotIdx;
    audio.playClick();
    this._renderSwapModal();
  }

  closeSwapModal() {
    this.swapSlotIdx = null;
    this._renderSwapModal();
  }

  swapCharacter(charId, silent = false) {
    if (this.swapSlotIdx === null) return;
    const ids = this.app.state.partyIds;
    const existingIdx = ids.indexOf(charId);
    if (existingIdx !== -1 && existingIdx !== this.swapSlotIdx) {
      const tmp = ids[this.swapSlotIdx];
      ids[this.swapSlotIdx] = charId;
      ids[existingIdx] = tmp;
    } else {
      ids[this.swapSlotIdx] = charId;
    }
    this.swapSlotIdx = null;
    if (!silent) audio.playEquip();
    this._renderSwapModal();
    this.render();
  }

  openGrowth(charId) {
    this.view = 'growth';
    this.growthCharId = charId;
    this.selectedSkillSlot = 3;
    this.selectedSigilSlot = 4;
    this.previewSkillId = null;
    this.previewSigilId = null;
    this.viewElapsed = 0;
    audio.playClick();
    this.render();
  }

  selectSkillSlot(slotIdx) {
    this.selectedSkillSlot = slotIdx;
    this.previewSkillId = null;
    audio.playHover();
    this.render();
  }

  previewSkill(skillId) {
    if (this.previewSkillId === skillId) return;
    this.previewSkillId = skillId;
    this.previewSigilId = null;
    this._renderGrowthDynamicParts();
  }

  equipSkill(skillId, silent = false) {
    const char = this.app.state.roster[this.growthCharId];
    if (!char) return;
    const existingIdx = char.equippedSkills.indexOf(skillId);
    if (existingIdx !== -1 && existingIdx !== this.selectedSkillSlot) {
      const tmp = char.equippedSkills[this.selectedSkillSlot];
      char.equippedSkills[this.selectedSkillSlot] = skillId;
      char.equippedSkills[existingIdx] = tmp;
    } else {
      char.equippedSkills[this.selectedSkillSlot] = skillId;
    }
    this.previewSkillId = null;
    if (!silent) audio.playEquip();
    this.render();
  }

  selectSigilSlot(slotIdx) {
    this.selectedSigilSlot = slotIdx;
    this.previewSigilId = null;
    audio.playHover();
    this.render();
  }

  previewSigil(sigilId) {
    if (this.previewSigilId === sigilId) return;
    this.previewSigilId = sigilId;
    this.previewSkillId = null;
    this._renderGrowthDynamicParts();
  }

  equipSigil(sigilId, silent = false) {
    const char = this.app.state.roster[this.growthCharId];
    if (!char) return;
    char.equippedSigils[this.selectedSigilSlot] = sigilId;
    this.previewSigilId = null;
    if (!silent) audio.playEquip();
    this.render();
  }

  sortie() {
    audio.playTransition();
    this.app.navigate('battle');
  }

  render() {
    if (!this.root) return;
    const quest = getSelectedQuest(this.app.state);
    this.root.querySelector('#party-quest-mini').textContent = quest.name;

    const titleEl = this.root.querySelector('#party-header-title');
    const subEl = this.root.querySelector('#party-header-sub');
    const backLabel = this.root.querySelector('#party-back-label');

    if (this.view === 'formation') {
      titleEl.textContent = '出击编队';
      subEl.textContent = 'AIRSHIP MORNING STAR // 4-MEMBER TACTICAL FORMATION';
      backLabel.textContent = '返回任务';
      this._renderFormation();
    } else {
      const char = this.app.state.roster[this.growthCharId];
      titleEl.textContent = `角色养成 · ${char.name}`;
      subEl.textContent = `CHARACTER GROWTH // WEAPON, SKILLS & STACKABLE SIGILS`;
      backLabel.textContent = '返回编队';
      this._renderGrowth();
    }
  }

  _renderFormation() {
    const body = this.root.querySelector('#party-body');
    const quest = getSelectedQuest(this.app.state);
    const totalPower = computePartyTotalPower(this.app.state);
    const delta = totalPower - quest.recommendedPower;
    const hasWeakElement = this.app.state.partyIds.some(
      (id) => this.app.state.roster[id]?.element === quest.boss.weakness
    );
    const weakEl = ELEMENTS[quest.boss.weakness];

    const slotsHtml = this.app.state.partyIds
      .map((charId, idx) => {
        const c = this.app.state.roster[charId];
        const stats = computeCharStats(c);
        const elDef = ELEMENTS[c.element];
        const isLeader = idx === 0;
        const skillPips = c.equippedSkills
          .map((sid) => {
            const sk = c.allSkills.find((item) => item.id === sid);
            return `<div class="slot-skill-pip">${skillIcon(sk.icon, 18, elDef.light)}<span>${sk.name}</span></div>`;
          })
          .join('');

        return `
        <div class="party-slot-plate ${isLeader ? 'is-leader' : ''}" data-slot-idx="${idx}">
          <div>
            <div class="slot-top-strip">
              <span class="slot-num-tag">SLOT 0${idx + 1}</span>
              ${isLeader ? '<span class="leader-crown-badge">★ 操作角色 LEADER</span>' : '<span class="ai-ally-badge">队友 AI 协同</span>'}
            </div>

            <div class="slot-emblem-hero">
              <div class="slot-weapon-circle" style="border-color:${elDef.color}; box-shadow:0 0 22px ${elDef.color}44;">
                ${weaponIcon(c.weaponIcon, 44)}
              </div>
              <div class="slot-char-name">${c.name}</div>
              <div class="slot-char-title">${c.title}</div>
              <div class="slot-tags-row">
                <span class="el-badge el-${c.element}">${elementIcon(c.element, 14)}${elDef.cn}</span>
                <span class="weapon-type-pill">${c.weaponType}</span>
                <span class="weapon-type-pill">Lv.${c.lv}</span>
              </div>
            </div>

            <div class="slot-stats-grid">
              <div class="slot-stat-cell"><span>综合战力</span><strong>${stats.power.toLocaleString()}</strong></div>
              <div class="slot-stat-cell"><span>攻击力 ATK</span><strong style="color:#fff4d4;">${stats.atk.toLocaleString()}</strong></div>
            </div>

            <div class="slot-weapon-mini rar-${c.weapon.rarity}">
              <span style="font-weight:700;color:var(--gold-100);">${c.weapon.name}</span>
              <span class="rarity-tag ${c.weapon.rarity}">${RARITIES[c.weapon.rarity].cn} Lv.${c.weapon.lv}</span>
            </div>

            <div class="slot-skill-mini-row">${skillPips}</div>
          </div>

          <div class="slot-actions">
            <button class="btn-brass" data-action="swap" data-slot="${idx}">更换成员</button>
            <button class="btn-brass btn-growth-accent" data-action="growth" data-char="${c.id}">角色养成</button>
          </div>
        </div>`;
      })
      .join('');

    body.innerHTML = `
      <div class="formation-echelon" id="formation-echelon">${slotsHtml}</div>
      <div class="formation-command-bar">
        <div class="cmd-quest-info">
          <span class="cmd-quest-label">TARGET BOSS · ${quest.location}</span>
          <span class="cmd-quest-name">${quest.boss.name} <span style="font-size:15px;color:var(--gold-400);margin-left:8px;">推荐战力 ${quest.recommendedPower.toLocaleString()}</span></span>
        </div>

        <div class="cmd-power-meter">
          <div class="cmd-power-row">
            <span style="font-size:13px;color:var(--sky-mist);">队伍总战力 TOTAL POWER</span>
            <span class="big-num">${totalPower.toLocaleString()}</span>
            <span class="power-delta-badge ${delta >= 0 ? 'ok' : 'warn'}" style="background:${delta >= 0 ? 'rgba(38,199,136,0.22)' : 'rgba(233,72,56,0.28)'}; color:${delta >= 0 ? '#79ffd0' : '#ff988a'};">
              ${delta >= 0 ? `+${delta.toLocaleString()} 达标` : `${delta.toLocaleString()} 不足`}
            </span>
          </div>
          <div class="cmd-synergy-chip" style="${hasWeakElement ? '' : 'border-color:#ff8470;color:#ffb4a8;background:rgba(233,72,56,0.2);'}">
            ${elementIcon(quest.boss.weakness, 16)}
            <span>${hasWeakElement ? `已编入首领弱点「${weakEl.cn}属性」成员 · 破防与爆发占优` : `提示：尚未编入首领弱点「${weakEl.cn}属性」成员`}</span>
          </div>
        </div>

        <button class="btn-hero" id="party-sortie-btn">
          <span>出击</span>
          <span class="btn-en">SORTIE ▶</span>
        </button>
      </div>
    `;

    body.querySelectorAll('[data-action="swap"]').forEach((btn) => {
      btn.addEventListener('click', () => this.openSwapModal(Number(btn.dataset.slot)));
    });
    body.querySelectorAll('[data-action="growth"]').forEach((btn) => {
      btn.addEventListener('click', () => this.openGrowth(btn.dataset.char));
    });
    body.querySelector('#party-sortie-btn').addEventListener('click', () => this.sortie());
  }

  _renderSwapModal() {
    const host = this.root?.querySelector('#party-modal-host');
    if (!host) return;
    if (this.swapSlotIdx === null) {
      host.innerHTML = '';
      return;
    }
    const currentId = this.app.state.partyIds[this.swapSlotIdx];
    const allChars = Object.values(this.app.state.roster);

    host.innerHTML = `
      <div class="roster-overlay" id="roster-overlay">
        <div class="roster-sheet">
          <div class="roster-header">
            <h2>选择编队成员 · SLOT 0${this.swapSlotIdx + 1} ${this.swapSlotIdx === 0 ? '（操作角色）' : ''}</h2>
            <button class="btn-back" id="roster-close-btn"><span class="keycap">ESC</span>取消</button>
          </div>
          <div class="roster-grid">
            ${allChars
              .map((c) => {
                const stats = computeCharStats(c);
                const elDef = ELEMENTS[c.element];
                const inIdx = this.app.state.partyIds.indexOf(c.id);
                const isCur = c.id === currentId;
                return `
                <div class="roster-item ${inIdx !== -1 ? 'in-party' : ''} ${isCur ? 'current-slot' : ''}" data-pick-char="${c.id}">
                  <div class="roster-item-top">
                    <div style="display:flex;align-items:center;gap:10px;">
                      ${weaponIcon(c.weaponIcon, 28)}
                      <div>
                        <div class="roster-item-name">${c.name}</div>
                        <div style="font-size:12px;color:var(--azure-300);">${c.title}</div>
                      </div>
                    </div>
                    <span class="el-badge el-${c.element}">${elementIcon(c.element, 14)}${elDef.cn}</span>
                  </div>
                  <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--sky-mist);">
                    <span>${c.weaponType} · Lv.${c.lv}</span>
                    <strong style="font-family:var(--font-num);color:var(--gold-300);">战力 ${stats.power.toLocaleString()}</strong>
                  </div>
                  <div style="font-size:11px;color:${isCur ? '#ffe388' : inIdx !== -1 ? '#79d0ff' : '#8ef0c0'};">
                    ${isCur ? '● 当前所在位' : inIdx !== -1 ? `↔ 已在 0${inIdx + 1} 号位（点击互换位置）` : '＋ 待命成员（点击编入小队）'}
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;

    host.querySelector('#roster-close-btn').addEventListener('click', () => {
      audio.playBack();
      this.closeSwapModal();
    });
    host.querySelector('#roster-overlay').addEventListener('click', (e) => {
      if (e.target.id === 'roster-overlay') {
        audio.playBack();
        this.closeSwapModal();
      }
    });
    host.querySelectorAll('.roster-item').forEach((item) => {
      item.addEventListener('click', () => this.swapCharacter(item.dataset.pickChar));
      item.addEventListener('mouseenter', () => audio.playHover());
    });
  }

  _renderGrowth() {
    const body = this.root.querySelector('#party-body');
    const char = this.app.state.roster[this.growthCharId];
    const elDef = ELEMENTS[char.element];

    const tabsHtml = this.app.state.partyIds
      .map((id, i) => {
        const c = this.app.state.roster[id];
        return `
        <button class="growth-char-tab ${id === this.growthCharId ? 'active' : ''}" data-gchar="${id}">
          <span>0${i + 1}</span>
          ${elementIcon(c.element, 16)}
          <span>${c.name}</span>
        </button>`;
      })
      .join('');

    body.innerHTML = `
      <div class="growth-shell">
        <div class="growth-char-strip">
          <div class="growth-switcher">${tabsHtml}</div>
          <div style="display:flex;gap:14px;align-items:center;">
            <button class="btn-brass" id="growth-back-formation">返回编队总览</button>
            <button class="btn-hero" id="growth-sortie-btn" style="padding:11px 34px;font-size:18px;">
              <span>出击</span><span class="btn-en">SORTIE ▶</span>
            </button>
          </div>
        </div>

        <div class="growth-columns">
          <!-- Left: Identity, EXP, Live Stat Diff & Weapon -->
          <div class="growth-panel">
            <div class="growth-panel-title">
              <h2>能力与武器</h2>
              <span>STATUS & WEAPON</span>
            </div>
            <div class="growth-identity-card">
              <div class="slot-weapon-circle" style="width:74px;height:74px;border-color:${elDef.color};">
                ${weaponIcon(char.weaponIcon, 38)}
              </div>
              <div style="flex:1;">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span style="font-family:var(--font-display);font-size:28px;font-weight:900;">${char.name}</span>
                  <span class="el-badge el-${char.element}">${elementIcon(char.element, 13)}${elDef.cn}</span>
                  <span class="weapon-type-pill">${char.weaponType}</span>
                </div>
                <div style="font-size:12px;color:var(--azure-300);margin-top:3px;">${char.title}</div>
                <div class="growth-exp-bar-wrap">
                  <div class="growth-exp-head">
                    <strong>Lv.${char.lv}</strong>
                    <span>EXP ${char.exp.toLocaleString()} / ${char.expMax.toLocaleString()}</span>
                  </div>
                  <div class="growth-exp-track">
                    <div class="growth-exp-fill" style="width:${((char.exp / char.expMax) * 100).toFixed(1)}%;"></div>
                  </div>
                </div>
              </div>
            </div>

            <div class="stat-diff-table" id="growth-stat-diff"></div>

            <div class="weapon-plate rar-${char.weapon.rarity}">
              <div class="weapon-plate-icon">${weaponIcon(char.weaponIcon, 32)}</div>
              <div style="flex:1;">
                <div style="display:flex;align-items:center;justify-content:space-between;">
                  <span class="weapon-plate-name">${char.weapon.name}</span>
                  <span class="rarity-tag ${char.weapon.rarity}">${RARITIES[char.weapon.rarity].cn}</span>
                </div>
                <div class="weapon-plate-meta">
                  <span>Lv.${char.weapon.lv}/${char.weapon.maxLv}</span>
                  <span>·</span>
                  <span>${ELEMENTS[char.weapon.element].cn}属性</span>
                  <span>·</span>
                  <strong style="color:var(--gold-300);">ATK +${char.weapon.atk}</strong>
                </div>
                <div style="font-size:11px;color:rgba(218,234,255,0.78);margin-top:4px;">${char.weapon.passive}</div>
              </div>
            </div>
          </div>

          <!-- Center: 4 Skill Slots & Swappable Skill List -->
          <div class="growth-panel">
            <div class="growth-panel-title">
              <h2>技能搭配（4 槽位）</h2>
              <span>SKILLS · SELECT TO REPLACE</span>
            </div>
            <div class="skill-slots-list" id="growth-skill-slots"></div>
            <div class="picker-section-box">
              <div class="picker-title" id="skill-picker-title">替换技能列表（悬停实时预览数值变化，点击装备）</div>
              <div class="picker-list" id="growth-skill-picker"></div>
            </div>
          </div>

          <!-- Right: Sigil Slots + Stacked Trait Summary + Sigil Picker -->
          <div class="growth-panel">
            <div class="growth-panel-title">
              <h2>徽印镶嵌与特性汇总</h2>
              <span>SIGILS & STACKED TRAITS</span>
            </div>
            <div class="sigil-row-slots" id="growth-sigil-slots"></div>
            <div class="traits-summary-box" id="growth-traits-summary"></div>
            <div class="picker-section-box">
              <div class="picker-title" id="sigil-picker-title">可选徽印库（同类特性自动叠加，悬停预览增减）</div>
              <div class="picker-list" id="growth-sigil-picker"></div>
            </div>
          </div>
        </div>
      </div>
    `;

    body.querySelectorAll('.growth-char-tab').forEach((btn) => {
      btn.addEventListener('click', () => this.openGrowth(btn.dataset.gchar));
    });
    body.querySelector('#growth-back-formation').addEventListener('click', () => {
      audio.playBack();
      this.view = 'formation';
      this.previewSkillId = null;
      this.previewSigilId = null;
      this.render();
    });
    body.querySelector('#growth-sortie-btn').addEventListener('click', () => this.sortie());

    this._renderGrowthSkillSlots();
    this._renderGrowthSigilSlots();
    this._renderGrowthDynamicParts();
  }

  _getPreviewOverride(char) {
    if (this.previewSkillId) {
      const nextSkills = [...char.equippedSkills];
      const existing = nextSkills.indexOf(this.previewSkillId);
      if (existing !== -1 && existing !== this.selectedSkillSlot) {
        const tmp = nextSkills[this.selectedSkillSlot];
        nextSkills[this.selectedSkillSlot] = this.previewSkillId;
        nextSkills[existing] = tmp;
      } else {
        nextSkills[this.selectedSkillSlot] = this.previewSkillId;
      }
      return { equippedSkills: nextSkills };
    }
    if (this.previewSigilId) {
      const nextSigils = [...char.equippedSigils];
      nextSigils[this.selectedSigilSlot] = this.previewSigilId;
      return { equippedSigils: nextSigils };
    }
    return null;
  }

  _renderGrowthSkillSlots() {
    const char = this.app.state.roster[this.growthCharId];
    const elDef = ELEMENTS[char.element];
    const slotHost = this.root.querySelector('#growth-skill-slots');
    slotHost.innerHTML = char.equippedSkills
      .map((sid, idx) => {
        const sk = char.allSkills.find((item) => item.id === sid);
        return `
        <div class="skill-slot-card ${idx === this.selectedSkillSlot ? 'active' : ''}" data-skill-slot="${idx}">
          <div class="skill-slot-head">
            <span class="skill-key-badge">${idx + 1}</span>
            ${skillIcon(sk.icon, 24, elDef.light)}
            <span class="skill-name-txt">${sk.name}</span>
            <span class="skill-cd-pill">CD ${sk.cd}s</span>
          </div>
          <div class="skill-desc-txt">${sk.desc}</div>
        </div>`;
      })
      .join('');

    slotHost.querySelectorAll('.skill-slot-card').forEach((card) => {
      card.addEventListener('click', () => this.selectSkillSlot(Number(card.dataset.skillSlot)));
    });

    const picker = this.root.querySelector('#growth-skill-picker');
    picker.innerHTML = char.allSkills
      .map((sk) => {
        const eqIdx = char.equippedSkills.indexOf(sk.id);
        const bonusParts = [];
        if (sk.statBonus.atk) bonusParts.push(`攻击+${sk.statBonus.atk}`);
        if (sk.statBonus.hp) bonusParts.push(`生命+${sk.statBonus.hp}`);
        if (sk.statBonus.def) bonusParts.push(`防御+${sk.statBonus.def}`);
        if (sk.statBonus.crit) bonusParts.push(`暴击+${sk.statBonus.crit}%`);
        if (sk.statBonus.cdr) bonusParts.push(`冷却+${sk.statBonus.cdr}%`);
        if (sk.statBonus.ougiRate) bonusParts.push(`奥义+${sk.statBonus.ougiRate}%`);
        return `
        <div class="picker-option ${eqIdx !== -1 ? 'equipped' : ''}" data-skill-opt="${sk.id}">
          <div style="display:flex;align-items:center;gap:10px;">
            ${skillIcon(sk.icon, 24, elDef.light)}
            <div>
              <div style="font-weight:800;font-size:14px;color:var(--gold-100);">${sk.name} <span style="font-size:11px;color:var(--azure-300);margin-left:6px;">CD ${sk.cd}s · ${bonusParts.join(' / ')}</span></div>
              <div style="font-size:11px;color:rgba(206,225,250,0.75);margin-top:2px;">${sk.desc}</div>
            </div>
          </div>
          <span style="font-size:11px;font-weight:800;white-space:nowrap;color:${eqIdx !== -1 ? '#6ef0ba' : 'var(--gold-300)'};">
            ${eqIdx !== -1 ? `槽位 ${eqIdx + 1}` : '点击替换'}
          </span>
        </div>`;
      })
      .join('');

    picker.querySelectorAll('.picker-option').forEach((opt) => {
      const skId = opt.dataset.skillOpt;
      opt.addEventListener('mouseenter', () => {
        audio.playHover();
        this.previewSkill(skId);
      });
      opt.addEventListener('mouseleave', () => {
        if (!this.app.isTourPlaying()) {
          this.previewSkillId = null;
          this._renderGrowthDynamicParts();
        }
      });
      opt.addEventListener('click', () => this.equipSkill(skId));
    });
  }

  _renderGrowthSigilSlots() {
    const char = this.app.state.roster[this.growthCharId];
    const slotHost = this.root.querySelector('#growth-sigil-slots');
    slotHost.innerHTML = char.equippedSigils
      .map((sid, idx) => {
        const s = SIGIL_MAP[sid];
        const tDef = TRAIT_DEFS[s.trait];
        return `
        <button class="sigil-slot-btn rar-${s.rarity} ${idx === this.selectedSigilSlot ? 'active' : ''}" data-sigil-slot="${idx}">
          ${itemIcon('sigil', s.rarity, 26)}
          <span class="sigil-slot-trait">${tDef.cn}</span>
          <span class="sigil-slot-lv">Lv.${s.lv}</span>
          <span class="rarity-tag ${s.rarity}" style="font-size:9px;padding:1px 5px;">${RARITIES[s.rarity].cn}</span>
        </button>`;
      })
      .join('');

    slotHost.querySelectorAll('.sigil-slot-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.selectSigilSlot(Number(btn.dataset.sigilSlot)));
    });

    const picker = this.root.querySelector('#growth-sigil-picker');
    const curId = char.equippedSigils[this.selectedSigilSlot];
    picker.innerHTML = SIGIL_POOL.map((s) => {
      const tDef = TRAIT_DEFS[s.trait];
      const isCur = s.id === curId;
      return `
      <div class="picker-option rar-${s.rarity} ${isCur ? 'equipped' : ''}" data-sigil-opt="${s.id}" style="border-left:4px solid var(--rar-color);">
        <div style="display:flex;align-items:center;gap:10px;">
          ${itemIcon('sigil', s.rarity, 24)}
          <div>
            <div style="font-weight:800;font-size:14px;color:var(--gold-100);">
              ${s.name}
              <span class="rarity-tag ${s.rarity}" style="margin-left:6px;">${RARITIES[s.rarity].cn}</span>
            </div>
            <div style="font-size:11px;color:var(--azure-300);">特性：${tDef.cn} Lv.${s.lv} · ${s.desc}</div>
          </div>
        </div>
        <span style="font-size:11px;font-weight:800;white-space:nowrap;color:${isCur ? '#6ef0ba' : 'var(--gold-300)'};">
          ${isCur ? '当前镶嵌' : '替换'}
        </span>
      </div>`;
    }).join('');

    picker.querySelectorAll('.picker-option').forEach((opt) => {
      const sid = opt.dataset.sigilOpt;
      opt.addEventListener('mouseenter', () => {
        audio.playHover();
        this.previewSigil(sid);
      });
      opt.addEventListener('mouseleave', () => {
        if (!this.app.isTourPlaying()) {
          this.previewSigilId = null;
          this._renderGrowthDynamicParts();
        }
      });
      opt.addEventListener('click', () => this.equipSigil(sid));
    });
  }

  _renderGrowthDynamicParts() {
    if (!this.root || this.view !== 'growth') return;
    const char = this.app.state.roster[this.growthCharId];
    const base = computeCharStats(char);
    const override = this._getPreviewOverride(char);
    const next = override ? computeCharStats(char, override) : base;

    // Highlight previewing picker option
    this.root.querySelectorAll('[data-skill-opt]').forEach((el) => {
      el.classList.toggle('previewing', el.dataset.skillOpt === this.previewSkillId);
    });
    this.root.querySelectorAll('[data-sigil-opt]').forEach((el) => {
      el.classList.toggle('previewing', el.dataset.sigilOpt === this.previewSigilId);
    });

    // Live Stat Diff Table
    const rows = [
      { label: '综合战力', cur: base.power, nxt: next.power, fmt: (v) => v.toLocaleString() },
      { label: '攻击 ATK', cur: base.atk,   nxt: next.atk,   fmt: (v) => v.toLocaleString() },
      { label: '生命 HP',  cur: base.hp,    nxt: next.hp,    fmt: (v) => v.toLocaleString() },
      { label: '防御 DEF', cur: base.def,   nxt: next.def,   fmt: (v) => v.toLocaleString() },
      { label: '暴击 CRIT',cur: base.crit,  nxt: next.crit,  fmt: (v) => `${v}%` },
      { label: '冷却缩减', cur: base.cdr,   nxt: next.cdr,   fmt: (v) => `${v}%` },
      { label: '奥义充能', cur: base.ougiRate, nxt: next.ougiRate, fmt: (v) => `${v}%` },
    ];

    const statHost = this.root.querySelector('#growth-stat-diff');
    statHost.innerHTML = rows
      .map((r) => {
        const diff = +(r.nxt - r.cur).toFixed(1);
        let deltaHtml = '<span class="stat-diff-delta same">—</span>';
        if (diff > 0) {
          deltaHtml = `<span class="stat-diff-delta up">→ ${r.fmt(r.nxt)} (+${diff} ▲)</span>`;
        } else if (diff < 0) {
          deltaHtml = `<span class="stat-diff-delta down">→ ${r.fmt(r.nxt)} (${diff} ▼)</span>`;
        }
        return `
        <div class="stat-diff-row">
          <span class="s-label">${r.label}</span>
          <span class="s-val">${r.fmt(r.cur)}</span>
          ${deltaHtml}
        </div>`;
      })
      .join('');

    // Stacked Traits Summary with live preview diff!
    const allTraitIds = new Set([
      ...base.traits.map((t) => t.traitId),
      ...next.traits.map((t) => t.traitId),
    ]);
    const traitEntries = Array.from(allTraitIds)
      .map((tid) => {
        const curT = base.traits.find((t) => t.traitId === tid);
        const nxtT = next.traits.find((t) => t.traitId === tid);
        return {
          tid,
          def: TRAIT_DEFS[tid],
          curLv: curT ? curT.totalLv : 0,
          nxtLv: nxtT ? nxtT.totalLv : 0,
          count: nxtT ? nxtT.count : curT ? curT.count : 0,
        };
      })
      .sort((a, b) => Math.max(b.curLv, b.nxtLv) - Math.max(a.curLv, a.nxtLv));

    const summaryHost = this.root.querySelector('#growth-traits-summary');
    summaryHost.innerHTML = `
      <div class="picker-title">全身特性汇总（同类徽印自动叠加）</div>
      ${traitEntries
        .map((t) => {
          const diff = t.nxtLv - t.curLv;
          const pct = Math.min(100, (t.nxtLv / t.def.maxLv) * 100);
          const barClass = diff > 0 ? 'preview-up' : diff < 0 ? 'preview-down' : '';
          let lvText = `Lv.${t.curLv}`;
          if (diff > 0) lvText = `Lv.${t.curLv} <span class="up">→ Lv.${t.nxtLv} ▲</span>`;
          else if (diff < 0) lvText = `Lv.${t.curLv} <span class="down">→ Lv.${t.nxtLv} ▼</span>`;
          return `
          <div>
            <div class="trait-agg-row">
              <span class="trait-agg-name">
                ${t.def.cn}
                ${t.count > 1 ? `<span class="trait-stack-badge">×${t.count}叠加</span>` : ''}
              </span>
              <div class="trait-bar-track"><div class="trait-bar-fill ${barClass}" style="width:${pct.toFixed(1)}%;"></div></div>
              <span class="trait-agg-lv">${lvText}</span>
            </div>
            <div class="trait-effect-sub">${t.def.effect(t.nxtLv > 0 ? t.nxtLv : t.curLv)}</div>
          </div>`;
        })
        .join('')}
    `;
  }

  onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      this.goBack();
    } else if (e.key === 'Enter' && this.swapSlotIdx === null) {
      e.preventDefault();
      this.sortie();
    }
  }

  update(dt, _simTime) {
    this.viewElapsed += dt;
    if (!this.root) return;
    if (this.view === 'formation') {
      this.root.querySelectorAll('.party-slot-plate').forEach((card, i) => {
        const p = easeOutCubic((this.viewElapsed - i * 0.06) / 0.35);
        card.style.opacity = p.toFixed(3);
        card.style.transform = `translateY(${((1 - p) * 20).toFixed(1)}px)`;
      });
    } else {
      this.root.querySelectorAll('.growth-panel').forEach((panel, i) => {
        const p = easeOutCubic((this.viewElapsed - i * 0.06) / 0.34);
        panel.style.opacity = p.toFixed(3);
        panel.style.transform = `translateY(${((1 - p) * 16).toFixed(1)}px)`;
      });
    }
  }
}
