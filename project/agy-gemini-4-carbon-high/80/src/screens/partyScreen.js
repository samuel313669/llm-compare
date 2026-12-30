// 4.3 编队与角色养成 (Party Formation & Character Growth):
// - 4 Party Slots (Slot 1 = 1P 操作角色), character swap drawer from 6-character roster, Squad vs Quest Power, Sortie button.
// - Character Growth Detail: Lv & EXP, Weapon (name/lv/element), Stats with Real-time Up/Down Preview,
//   4 Skill Slots + Skill Replacement Pool, 5 Sigil Slots + Sigil Pool + Stacked Total Trait Summary.

import { SKILL_LIBRARY, SIGIL_POOL, QUESTS, computeCharacterStats } from '../data/gameData.js';
import {
  svgElementIcon,
  svgWeaponIcon,
  svgSkillIcon,
  svgSigilIcon,
  svgRarityBadge,
  ELEMENT_META,
} from '../ui/icons.js';
import { sfx } from '../audio/soundEngine.js';

export class PartyScreen {
  constructor(rootEl, app) {
    this.root = rootEl;
    this.app = app;
    this.mountedKey = '';
  }

  render(state, _sceneTime) {
    const partySig = state.partyIds.join(',');
    const detailChar = state.growthCharId
      ? state.characters.find((c) => c.id === state.growthCharId)
      : null;
    const equipSig = detailChar
      ? `${detailChar.equippedSkills.join(',')}|${detailChar.equippedSigils.join(',')}`
      : '';
    const key = `${partySig}|${state.swapSlotIdx}|${state.growthCharId || ''}|${state.growthMode}|${state.selectedSkillSlot}|${state.selectedSigilSlot}|${state.previewItemId || ''}|${equipSig}|${state.selectedQuestId}`;

    if (this.mountedKey !== key) {
      this.mountedKey = key;
      if (detailChar) {
        this.buildGrowthDom(state, detailChar);
      } else {
        this.buildFormationDom(state);
      }
    }
  }

  buildFormationDom(state) {
    const squad = state.partyIds.map((id) => state.characters.find((c) => c.id === id)).filter(Boolean);
    const squadStats = squad.map((c) => computeCharacterStats(c));
    const totalPower = squadStats.reduce((acc, s) => acc + s.power, 0);
    const quest = QUESTS.find((q) => q.id === state.selectedQuestId) || QUESTS[4];
    const powerDelta = totalPower - quest.recPower;
    const isGood = powerDelta >= 0;

    this.root.innerHTML = `
      <div class="screen-inner party-screen">
        <!-- Header -->
        <header class="screen-header">
          <div class="header-left">
            <button type="button" class="nav-back-btn" data-action="back" data-tour-id="party-back">
              <span class="key-cap">Esc</span><span>返回任务柜台</span>
            </button>
            <div class="screen-title-block">
              <span class="screen-kicker">MORNING STAR DECK · SQUAD FORMATION</span>
              <h1 class="screen-title">小队编队与出击整备</h1>
            </div>
          </div>

          <div class="quest-target-mini">
            <span>当前出击目标：<strong>${quest.name}</strong></span>
            <span class="weak-hint">首领弱点：${svgElementIcon(quest.boss.weakness, 18)} 水属性</span>
          </div>
        </header>

        <!-- 4 Character Formation Pillars -->
        <div class="formation-pillars-grid">
          ${squad
            .map((ch, idx) => {
              const st = squadStats[idx];
              const el = ELEMENT_META[ch.element] || ELEMENT_META.wind;
              const isSwapping = state.swapSlotIdx === idx;
              return `
                <div class="formation-pillar el-pillar-${ch.element} ${idx === 0 ? 'is-leader' : ''} ${isSwapping ? 'is-swapping' : ''}">
                  <div class="pillar-top-ribbon">
                    <span class="slot-num-tag">${idx === 0 ? '1P 操作角色 · LEADER' : `编队位 0${idx + 1} · ALLY`}</span>
                    <span class="char-lv-tag">Lv.${ch.level}</span>
                  </div>

                  <div class="pillar-emblem-zone" data-action="open-growth" data-char-id="${ch.id}" data-tour-id="pillar-growth-${ch.id}">
                    <div class="pillar-crest-halo">${svgElementIcon(ch.element, 66)}</div>
                    <div class="pillar-char-title">${ch.title}</div>
                    <h2 class="pillar-char-name">${ch.name}</h2>
                    <div class="pillar-char-en">${ch.en}</div>
                  </div>

                  <div class="pillar-meta-rows">
                    <div class="p-meta-row">
                      <span>属性</span>
                      <strong style="color:${el.bright}">${svgElementIcon(ch.element, 18)} ${el.name}属性</strong>
                    </div>
                    <div class="p-meta-row">
                      <span>武器类型</span>
                      <strong>${svgWeaponIcon(ch.weaponType, 18)} ${ch.weaponType}</strong>
                    </div>
                    <div class="p-meta-row">
                      <span>装备武器</span>
                      <strong class="weapon-mini-txt">${ch.weapon.name}</strong>
                    </div>
                    <div class="p-meta-row power-highlight">
                      <span>角色战力</span>
                      <strong class="mono-num">${st.power.toLocaleString()}</strong>
                    </div>
                  </div>

                  <div class="pillar-actions">
                    <button
                      type="button"
                      class="pillar-btn swap-trigger ${isSwapping ? 'is-active' : ''}"
                      data-action="open-swap"
                      data-slot-idx="${idx}"
                      data-tour-id="swap-slot-${idx}"
                    >
                      <span>更换队员</span>
                    </button>
                    <button
                      type="button"
                      class="pillar-btn growth-trigger"
                      data-action="open-growth"
                      data-char-id="${ch.id}"
                      data-tour-id="open-growth-${ch.id}"
                    >
                      <span>养成详情 ▸</span>
                    </button>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>

        <!-- Character Roster Swap Drawer (Visible when a slot is selected for swap) -->
        ${
          state.swapSlotIdx !== null
            ? this.renderSwapDrawer(state)
            : `
              <div class="formation-hint-strip">
                <span>◆ 点击任意编队位的「更换队员」可从空行者名册调配出战人选；点击「养成详情」可调整技能与镶嵌徽印。</span>
              </div>
            `
        }

        <!-- Bottom Power Comparison & Sortie Bar -->
        <footer class="formation-footer-bar">
          <div class="formation-power-panel">
            <div class="fp-block">
              <span class="fp-label">队伍总战力 · SQUAD POWER</span>
              <strong class="fp-total ${isGood ? 'is-good' : 'is-warn'}">${totalPower.toLocaleString()}</strong>
            </div>
            <div class="fp-divider">/</div>
            <div class="fp-block">
              <span class="fp-label">任务推荐战力 · RECOMMENDED</span>
              <strong class="fp-rec">${quest.recPower.toLocaleString()}</strong>
            </div>
            <div class="fp-delta-chip ${isGood ? 'is-good' : 'is-warn'}">
              ${isGood ? `▲ 超出推荐 +${powerDelta.toLocaleString()}` : `▼ 低于推荐 ${powerDelta.toLocaleString()}`}
            </div>
          </div>

          <button type="button" class="ceremonial-btn sortie-btn" data-action="sortie" data-tour-id="party-sortie-btn">
            <span class="btn-cn">出击</span>
            <span class="btn-en">LAUNCH SORTIE ▸</span>
          </button>
        </footer>
      </div>
    `;

    // Bind events
    this.root.querySelector('[data-action="back"]')?.addEventListener('click', () => {
      sfx.back();
      this.app.goBack();
    });

    this.root.querySelectorAll('[data-action="open-swap"]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => sfx.hover());
      btn.addEventListener('click', () => {
        const slotIdx = Number(btn.dataset.slotIdx);
        sfx.select();
        this.app.toggleSwapSlot(slotIdx);
      });
    });

    this.root.querySelectorAll('[data-action="open-growth"]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => sfx.hover());
      btn.addEventListener('click', () => {
        const charId = btn.dataset.charId;
        sfx.confirm();
        this.app.openCharacterGrowth(charId);
      });
    });

    this.root.querySelectorAll('[data-swap-char]').forEach((btn) => {
      btn.addEventListener('mouseenter', () => sfx.hover());
      btn.addEventListener('click', () => {
        const charId = btn.dataset.swapChar;
        sfx.confirm();
        this.app.assignPartySlot(state.swapSlotIdx, charId);
      });
    });

    this.root.querySelector('[data-action="close-swap"]')?.addEventListener('click', () => {
      sfx.back();
      this.app.toggleSwapSlot(null);
    });

    this.root.querySelector('[data-action="sortie"]')?.addEventListener('click', () => {
      sfx.confirm();
      this.app.startBattleSortie();
    });
  }

  renderSwapDrawer(state) {
    const slotIdx = state.swapSlotIdx;
    return `
      <div class="roster-swap-drawer">
        <div class="drawer-head">
          <span>◆ 选择编入【${slotIdx === 0 ? '1P 操作角色位' : `编队位 0${slotIdx + 1}`}】的空行者队员</span>
          <button type="button" class="drawer-close-btn" data-action="close-swap">收起名册 ×</button>
        </div>
        <div class="roster-candidates-row">
          ${state.characters
            .map((ch) => {
              const st = computeCharacterStats(ch);
              const existingIdx = state.partyIds.indexOf(ch.id);
              const isCurrentSlot = existingIdx === slotIdx;
              const inOtherSlot = existingIdx !== -1 && existingIdx !== slotIdx;
              return `
                <button
                  type="button"
                  class="roster-cand-plate ${isCurrentSlot ? 'is-current' : ''} ${inOtherSlot ? 'in-party' : ''}"
                  data-swap-char="${ch.id}"
                  data-tour-id="roster-pick-${ch.id}"
                >
                  <div class="rc-top">
                    ${svgElementIcon(ch.element, 24)}
                    <strong>${ch.name}</strong>
                    <span class="rc-lv">Lv.${ch.level}</span>
                  </div>
                  <div class="rc-mid">
                    <span>${svgWeaponIcon(ch.weaponType, 16)} ${ch.weaponType}</span>
                    <span class="mono-num">战力 ${st.power.toLocaleString()}</span>
                  </div>
                  <div class="rc-status">
                    ${
                      isCurrentSlot
                        ? '当前在位'
                        : inOtherSlot
                        ? `编队位 0${existingIdx + 1}（点击互换）`
                        : '待命候补（点击编入）'
                    }
                  </div>
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  buildGrowthDom(state, char) {
    const curStats = computeCharacterStats(char);
    const el = ELEMENT_META[char.element] || ELEMENT_META.wind;
    const isSkillsMode = state.growthMode === 'skills';

    // Compute real-time preview stats if hovering/selecting a candidate skill or sigil
    let previewStats = curStats;
    let isPreviewing = false;

    if (state.previewItemId) {
      if (isSkillsMode) {
        const nextSkills = [...char.equippedSkills];
        nextSkills[state.selectedSkillSlot] = state.previewItemId;
        previewStats = computeCharacterStats(char, nextSkills, null);
        isPreviewing = state.previewItemId !== char.equippedSkills[state.selectedSkillSlot];
      } else {
        const nextSigils = [...char.equippedSigils];
        nextSigils[state.selectedSigilSlot] = state.previewItemId;
        previewStats = computeCharacterStats(char, null, nextSigils);
        isPreviewing = state.previewItemId !== char.equippedSigils[state.selectedSigilSlot];
      }
    }

    const expPct = Math.round((char.exp / char.expMax) * 100);
    const skillPool = SKILL_LIBRARY[char.name] || [];

    const statRows = [
      { label: '综合战力', cur: curStats.power, nxt: previewStats.power, suffix: '', digits: 0 },
      { label: '攻击力', cur: curStats.atk, nxt: previewStats.atk, suffix: '', digits: 0 },
      { label: '最大生命', cur: curStats.hp, nxt: previewStats.hp, suffix: '', digits: 0 },
      { label: '暴击率', cur: curStats.crit, nxt: previewStats.crit, suffix: '%', digits: 1 },
      { label: '暴击伤害', cur: curStats.critDmg, nxt: previewStats.critDmg, suffix: '%', digits: 0 },
      { label: '技能急速', cur: curStats.cdr, nxt: previewStats.cdr, suffix: '%', digits: 1 },
      { label: '奥义充能', cur: curStats.ougiGain, nxt: previewStats.ougiGain, suffix: '%', digits: 0 },
    ];

    this.root.innerHTML = `
      <div class="screen-inner growth-screen">
        <!-- Header -->
        <header class="screen-header">
          <div class="header-left">
            <button type="button" class="nav-back-btn" data-action="close-growth" data-tour-id="growth-back-btn">
              <span class="key-cap">Esc</span><span>返回编队</span>
            </button>
            <div class="screen-title-block">
              <span class="screen-kicker">CHARACTER GROWTH &amp; SIGIL ASTROLABE</span>
              <h1 class="screen-title">${char.name} · 角色养成与徽印镶嵌</h1>
            </div>
          </div>

          <!-- Quick Character Switcher among Squad -->
          <div class="growth-char-switcher">
            ${state.partyIds
              .map((pid) => {
                const pc = state.characters.find((c) => c.id === pid);
                if (!pc) return '';
                return `
                  <button
                    type="button"
                    class="char-switch-pill ${pc.id === char.id ? 'is-active' : ''}"
                    data-switch-char="${pc.id}"
                  >
                    ${svgElementIcon(pc.element, 20)}
                    <span>${pc.name}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        </header>

        <!-- 3-Column Tactical Growth Layout -->
        <div class="growth-main-grid">
          <!-- Column 1: Character Profile, Level/EXP, Weapon, and Live Preview Stats -->
          <section class="growth-left-stats">
            <div class="char-identity-plate">
              <div class="ci-emblem">${svgElementIcon(char.element, 52)}</div>
              <div class="ci-text">
                <div class="ci-role">${char.title} · <span style="color:${el.bright}">${el.name}属性</span></div>
                <div class="ci-name-row">
                  <h2>${char.name}</h2>
                  <span class="ci-lv">Lv.${char.level}</span>
                </div>
                <div class="ci-exp-bar-wrap">
                  <div class="ci-exp-label">
                    <span>EXP 经验进度</span>
                    <span class="mono-num">${char.exp.toLocaleString()} / ${char.expMax.toLocaleString()}</span>
                  </div>
                  <div class="ci-exp-track">
                    <div class="ci-exp-fill" style="width:${expPct}%"></div>
                  </div>
                </div>
              </div>
            </div>

            <!-- Weapon Plate -->
            <div class="weapon-equip-plate rarity-frame-${char.weapon.rarity}">
              <div class="wp-header">
                <span>◆ 装备武器 · WEAPON</span>
                ${svgRarityBadge(char.weapon.rarity)}
              </div>
              <div class="wp-body">
                <div class="wp-icon-box">${svgWeaponIcon(char.weaponType, 32)}</div>
                <div class="wp-details">
                  <div class="wp-name">${char.weapon.name}</div>
                  <div class="wp-sub">
                    <span>Lv.${char.weapon.level}</span>
                    <span>· ${svgElementIcon(char.weapon.element, 15)} ${el.name}属性</span>
                    <span>· 攻击 +${char.weapon.atk}</span>
                  </div>
                  <div class="wp-trait">固有特性：${char.weapon.trait}</div>
                </div>
              </div>
            </div>

            <!-- Real-time Attribute Preview Table -->
            <div class="stats-preview-panel ${isPreviewing ? 'has-preview' : ''}">
              <div class="section-mini-title">
                <span>◆ 角色属性数值</span>
                <span class="preview-hint-tag">${isPreviewing ? '实时预览对比中' : '悬停候选技能/徽印预览变化'}</span>
              </div>
              <div class="stat-rows-list">
                ${statRows
                  .map((r) => {
                    const diff = Number((r.nxt - r.cur).toFixed(r.digits));
                    const fmtCur = r.digits > 0 ? r.cur.toFixed(r.digits) : r.cur.toLocaleString();
                    const fmtNxt = r.digits > 0 ? r.nxt.toFixed(r.digits) : r.nxt.toLocaleString();
                    const fmtDiff =
                      r.digits > 0 ? Math.abs(diff).toFixed(r.digits) : Math.abs(diff).toLocaleString();
                    let deltaHtml = '';
                    if (isPreviewing && diff > 0) {
                      deltaHtml = `<span class="stat-delta is-up">▲ +${fmtDiff}${r.suffix}</span>`;
                    } else if (isPreviewing && diff < 0) {
                      deltaHtml = `<span class="stat-delta is-down">▼ -${fmtDiff}${r.suffix}</span>`;
                    }
                    return `
                      <div class="stat-line ${diff > 0 ? 'row-up' : diff < 0 ? 'row-down' : ''}">
                        <span class="st-lbl">${r.label}</span>
                        <div class="st-vals mono-num">
                          <span class="st-cur">${fmtCur}${r.suffix}</span>
                          ${
                            isPreviewing && diff !== 0
                              ? `<span class="st-arrow">→</span><strong class="st-nxt ${diff > 0 ? 'is-up' : 'is-down'}">${fmtNxt}${r.suffix}</strong>`
                              : ''
                          }
                          ${deltaHtml}
                        </div>
                      </div>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          </section>

          <!-- Column 2: Equipped 4 Skills + Equipped 5 Sigils & Stacked Trait Summary -->
          <section class="growth-center-loadout">
            <!-- 4 Equipped Skill Slots -->
            <div class="loadout-block ${isSkillsMode ? 'is-focused' : ''}">
              <div class="loadout-head">
                <span>◆ 战斗技能槽（4 槽 · 点击槽位替换技能）</span>
                <span class="loadout-sub">ACTIVE SKILLS</span>
              </div>
              <div class="equipped-skills-grid">
                ${char.equippedSkills
                  .map((sid, idx) => {
                    const sk = skillPool.find((s) => s.id === sid);
                    if (!sk) return '';
                    const activeSlot = isSkillsMode && state.selectedSkillSlot === idx;
                    return `
                      <button
                        type="button"
                        class="eq-skill-slot ${activeSlot ? 'is-selected' : ''}"
                        data-skill-slot="${idx}"
                        data-tour-id="eq-skill-slot-${idx}"
                      >
                        <div class="eq-sk-icon">${svgSkillIcon(sk.icon, el.color, 30)}</div>
                        <div class="eq-sk-info">
                          <div class="eq-sk-top">
                            <strong>${sk.name}</strong>
                            <span class="cd-badge mono-num">CD ${sk.cd.toFixed(1)}s</span>
                          </div>
                          <div class="eq-sk-desc">${sk.desc}</div>
                        </div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>

            <!-- 5 Equipped Sigil Slots + Total Stacked Traits Summary -->
            <div class="loadout-block ${!isSkillsMode ? 'is-focused' : ''}">
              <div class="loadout-head">
                <span>◆ 徽印镶嵌槽（5 槽 · 同类特性等级自动叠加）</span>
                <span class="loadout-sub">SIGIL SOCKETS</span>
              </div>
              <div class="equipped-sigils-rail">
                ${char.equippedSigils
                  .map((gid, idx) => {
                    const sg = SIGIL_POOL.find((g) => g.id === gid);
                    if (!sg) return '';
                    const activeSlot = !isSkillsMode && state.selectedSigilSlot === idx;
                    return `
                      <button
                        type="button"
                        class="eq-sigil-slot rarity-frame-${sg.rarity} ${activeSlot ? 'is-selected' : ''}"
                        data-sigil-slot="${idx}"
                        data-tour-id="eq-sigil-slot-${idx}"
                      >
                        <div class="sig-slot-top">
                          ${svgSigilIcon('crit', sg.rarity, 26)}
                          ${svgRarityBadge(sg.rarity)}
                        </div>
                        <div class="sig-trait-name">${sg.trait}</div>
                        <div class="sig-trait-lv mono-num">Lv.${sg.level}</div>
                      </button>
                    `;
                  })
                  .join('')}
              </div>

              <!-- Stacked Trait Summary -->
              <div class="stacked-traits-box">
                <div class="section-mini-title">
                  <span>◆ 全身特性叠加汇总 · TOTAL ACTIVE TRAITS</span>
                  <span>同类特性叠加总等级</span>
                </div>
                <div class="trait-summary-list">
                  ${previewStats.traitSummary
                    .map((tr) => {
                      const curTr = curStats.traitSummary.find((c) => c.trait === tr.trait);
                      const curLv = curTr ? curTr.totalLevel : 0;
                      const lvDiff = tr.totalLevel - curLv;
                      return `
                        <div class="trait-sum-row ${tr.count > 1 ? 'is-stacked' : ''} ${lvDiff > 0 ? 'trait-up' : ''}">
                          <div class="tr-left">
                            <strong>${tr.trait}</strong>
                            ${tr.count > 1 ? `<span class="stack-tag">${tr.count}枚叠加</span>` : ''}
                          </div>
                          <div class="tr-effect">${tr.effectText}</div>
                          <div class="tr-lv mono-num">
                            总计 Lv.${tr.totalLevel}
                            ${isPreviewing && lvDiff > 0 ? `<span class="stat-delta is-up">▲ +${lvDiff}</span>` : ''}
                            ${isPreviewing && lvDiff < 0 ? `<span class="stat-delta is-down">▼ ${lvDiff}</span>` : ''}
                          </div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>
              </div>
            </div>
          </section>

          <!-- Column 3: Replacement Pool (Skills Pool OR Sigil Inventory) -->
          <section class="growth-right-pool">
            <div class="pool-mode-tabs">
              <button
                type="button"
                class="pool-tab ${isSkillsMode ? 'is-active' : ''}"
                data-pool-mode="skills"
                data-tour-id="pool-tab-skills"
              >
                技能列表（槽位 ${state.selectedSkillSlot + 1}）
              </button>
              <button
                type="button"
                class="pool-tab ${!isSkillsMode ? 'is-active' : ''}"
                data-pool-mode="sigils"
                data-tour-id="pool-tab-sigils"
              >
                徽印仓库（槽位 ${state.selectedSigilSlot + 1}）
              </button>
            </div>

            <div class="pool-items-list">
              ${
                isSkillsMode
                  ? skillPool
                      .map((sk) => {
                        const eqIdx = char.equippedSkills.indexOf(sk.id);
                        const isCurrentSlot = eqIdx === state.selectedSkillSlot;
                        const isPreview = state.previewItemId === sk.id;
                        return `
                          <button
                            type="button"
                            class="pool-item-btn ${isCurrentSlot ? 'is-equipped-here' : ''} ${isPreview ? 'is-previewed' : ''}"
                            data-pick-skill="${sk.id}"
                            data-tour-id="pick-skill-${sk.id}"
                          >
                            <div class="pi-icon">${svgSkillIcon(sk.icon, el.color, 28)}</div>
                            <div class="pi-body">
                              <div class="pi-top">
                                <strong>${sk.name}</strong>
                                <span class="mono-num cd-txt">冷却 ${sk.cd.toFixed(1)}s</span>
                              </div>
                              <div class="pi-desc">${sk.desc}</div>
                              <div class="pi-mods">
                                攻击 ${sk.mods.atk >= 0 ? `+${sk.mods.atk}` : sk.mods.atk} · 生命 ${sk.mods.hp >= 0 ? `+${sk.mods.hp}` : sk.mods.hp} · 暴击 +${sk.mods.crit}%
                              </div>
                            </div>
                            <div class="pi-tag">
                              ${isCurrentSlot ? '当前装备' : eqIdx !== -1 ? `槽位${eqIdx + 1}` : '替换'}
                            </div>
                          </button>
                        `;
                      })
                      .join('')
                  : SIGIL_POOL.map((sg) => {
                      const eqIdx = char.equippedSigils.indexOf(sg.id);
                      const isCurrentSlot = eqIdx === state.selectedSigilSlot;
                      const isPreview = state.previewItemId === sg.id;
                      return `
                        <button
                          type="button"
                          class="pool-item-btn rarity-frame-${sg.rarity} ${isCurrentSlot ? 'is-equipped-here' : ''} ${isPreview ? 'is-previewed' : ''}"
                          data-pick-sigil="${sg.id}"
                          data-tour-id="pick-sigil-${sg.id}"
                        >
                          <div class="pi-icon">${svgSigilIcon('crit', sg.rarity, 28)}</div>
                          <div class="pi-body">
                            <div class="pi-top">
                              <strong>${sg.name}</strong>
                              ${svgRarityBadge(sg.rarity)}
                            </div>
                            <div class="pi-mods">
                              特性：<strong>${sg.trait} Lv.${sg.level}</strong>
                            </div>
                          </div>
                          <div class="pi-tag">
                            ${isCurrentSlot ? '当前镶嵌' : eqIdx !== -1 ? `槽位${eqIdx + 1}` : '镶嵌'}
                          </div>
                        </button>
                      `;
                    }).join('')
              }
            </div>
          </section>
        </div>
      </div>
    `;

    // Bind Growth Handlers
    this.root.querySelector('[data-action="close-growth"]')?.addEventListener('click', () => {
      sfx.back();
      this.app.closeCharacterGrowth();
    });

    this.root.querySelectorAll('[data-switch-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.select();
        this.app.openCharacterGrowth(btn.dataset.switchChar);
      });
    });

    this.root.querySelectorAll('[data-skill-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.select();
        this.app.selectGrowthSlot('skills', Number(btn.dataset.skillSlot));
      });
    });

    this.root.querySelectorAll('[data-sigil-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.select();
        this.app.selectGrowthSlot('sigils', Number(btn.dataset.sigilSlot));
      });
    });

    this.root.querySelectorAll('[data-pool-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        sfx.select();
        this.app.selectGrowthSlot(btn.dataset.poolMode, 0);
      });
    });

    this.root.querySelectorAll('[data-pick-skill]').forEach((btn) => {
      const sid = btn.dataset.pickSkill;
      btn.addEventListener('mouseenter', () => {
        if (!this.app.exportMode) {
          sfx.hover();
          this.app.setPreviewItem(sid);
        }
      });
      btn.addEventListener('mouseleave', () => {
        if (!this.app.exportMode && this.app.state.previewItemId === sid) {
          this.app.setPreviewItem(null);
        }
      });
      btn.addEventListener('click', () => {
        sfx.confirm();
        this.app.equipSkillToSlot(char.id, state.selectedSkillSlot, sid);
      });
    });

    this.root.querySelectorAll('[data-pick-sigil]').forEach((btn) => {
      const gid = btn.dataset.pickSigil;
      btn.addEventListener('mouseenter', () => {
        if (!this.app.exportMode) {
          sfx.hover();
          this.app.setPreviewItem(gid);
        }
      });
      btn.addEventListener('mouseleave', () => {
        if (!this.app.exportMode && this.app.state.previewItemId === gid) {
          this.app.setPreviewItem(null);
        }
      });
      btn.addEventListener('click', () => {
        sfx.confirm();
        this.app.equipSigilToSlot(char.id, state.selectedSigilSlot, gid);
      });
    });
  }
}
