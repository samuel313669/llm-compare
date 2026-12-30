import {
  CHARACTERS,
  computeCharacterStats,
  computePartyPower,
  ELEMENT_META,
  getCharacterById,
  getSigilById,
  QUESTS,
  RARITY_META,
  SIGIL_INVENTORY,
  WEAPON_META,
} from '../data.js';
import { elementIcon, itemIcon, rarityChevronSvg, skillIcon, weaponIcon } from '../icons.js';

function deltaHtml(diff, suffix = '') {
  if (!diff) return '';
  const sign = diff > 0 ? '+' : '';
  const cls = diff > 0 ? 'is-up' : 'is-down';
  const arrow = diff > 0 ? '▲' : '▼';
  return `<span class="stat-delta ${cls}">${arrow} ${sign}${diff}${suffix}</span>`;
}

function renderPartyOverview(root, state, actions, quest) {
  const partyIds = state.partyIds || ['erin', 'rock', 'shea', 'bardo'];
  const customs = state.charCustomizations || {};
  const swapSlot = state.swapSlot ?? null;
  const totalPower = computePartyPower(partyIds, customs);
  const delta = totalPower - quest.recPower;

  root.innerHTML = `
    <section class="screen-view screen-party" aria-label="编队与角色养成">
      <header class="hud-topbar">
        <div class="hud-title-block">
          <h1>编队与角色养成</h1>
          <span class="hud-title-sub">PARTY FORMATION &amp; BUILD // 晨星号出击小队</span>
        </div>
        <div style="display: flex; align-items: center; gap: 16px; margin-right: 145px;">
          <span style="font-size: 15px; color: var(--text-silver);">目标委托：<strong style="color: var(--gold-bright);">${quest.name}</strong></span>
          <span class="elem-badge" data-element="${quest.weakness}">
            ${elementIcon(quest.weakness, 15)}
            <span>推荐弱点：${ELEMENT_META[quest.weakness].cn}</span>
          </span>
        </div>
      </header>

      <div class="party-main-grid">
        <div class="party-slots-grid" aria-label="四人出击编队">
          ${partyIds
            .map((cid, idx) => {
              const ch = getCharacterById(cid);
              const stats = computeCharacterStats(ch, customs[cid]);
              const el = ELEMENT_META[ch.element];
              const wp = WEAPON_META[ch.weapon];
              const isLeader = idx === 0;
              const isSwapping = swapSlot === idx;
              return `
                <article class="party-slot-card ${isLeader ? 'is-leader' : ''} ${isSwapping ? 'is-selected' : ''}">
                  <div class="slot-head">
                    <span class="slot-role-tag">${isLeader ? '1号位 · 操作角色' : `${idx + 1}号位 · 伙伴 AI`}</span>
                    <span class="elem-badge" data-element="${ch.element}">
                      ${elementIcon(ch.element, 15)}
                      <span>${el.cn}属性</span>
                    </span>
                  </div>

                  <div class="slot-char-row">
                    <div class="char-crest-badge" data-element="${ch.element}" style="color: var(--el-color);">
                      ${weaponIcon(ch.weapon, 34)}
                    </div>
                    <div style="flex: 1;">
                      <div class="slot-char-name">${ch.name}</div>
                      <div style="font-size: 15px; color: var(--text-silver); display: flex; align-items: center; gap: 12px;">
                        <span>${wp.cn}</span>
                        <span>·</span>
                        <span class="tabular" style="color: var(--gold-bright);">Lv.${ch.level}</span>
                      </div>
                    </div>
                    <div style="text-align: right;">
                      <div style="font-size: 12px; color: var(--text-muted); letter-spacing: 0.1em;">POWER</div>
                      <div class="tabular" style="font-size: 28px; font-weight: 700; color: var(--gold-bright);">${stats.power.toLocaleString()}</div>
                    </div>
                  </div>

                  <div class="slot-stats-strip tabular">
                    <span>生命 ${stats.hp}</span>
                    <span>攻击 ${stats.atk}</span>
                    <span>暴击 ${stats.crit}%</span>
                    <span>破防 ${stats.brk}%</span>
                  </div>

                  <div class="slot-actions-row">
                    <button type="button" class="slot-mini-btn" data-action="open-detail" data-char-id="${ch.id}" data-tour-target="slot-detail-${idx}">
                      角色详情 / 技能与徽印
                    </button>
                    <button type="button" class="slot-mini-btn" data-action="open-swap" data-slot-idx="${idx}" data-tour-target="slot-swap-${idx}">
                      ${isSwapping ? '正在换人…' : '更换队员'}
                    </button>
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>

        <aside class="game-plate game-plate--gold party-side-panel" aria-label="角色名册与战力对比">
          <div>
            <div style="display: flex; align-items: center; justify-content: space-between; padding-bottom: 12px; border-bottom: 1px solid var(--gold-line); margin-bottom: 12px;">
              <h2 style="margin: 0; font-family: var(--font-display); font-size: 22px; color: var(--gold-bright);">
                ${swapSlot !== null ? `为 ${swapSlot + 1} 号位选择队员` : '空行者全员名册'}
              </h2>
              <span class="hud-title-sub" style="font-size: 11px;">ROSTER (6)</span>
            </div>

            <div class="roster-list">
              ${CHARACTERS.map((ch) => {
                const slotPos = partyIds.indexOf(ch.id);
                const stats = computeCharacterStats(ch, customs[ch.id]);
                const wp = WEAPON_META[ch.weapon];
                return `
                  <button
                    type="button"
                    class="roster-item-btn ${slotPos >= 0 ? 'is-in-party' : ''}"
                    data-action="roster-pick"
                    data-char-id="${ch.id}"
                    data-tour-target="roster-${ch.id}"
                  >
                    <span style="width: 38px; height: 38px; display: grid; place-items: center; color: var(--el-color); border: 1px solid var(--el-color); background: rgba(6,12,24,0.85);" data-element="${ch.element}">
                      ${elementIcon(ch.element, 20)}
                    </span>
                    <div>
                      <div style="font-size: 18px; font-weight: 700; color: var(--text-ivory);">
                        ${ch.name}
                        <span style="font-size: 13px; color: var(--text-muted); font-weight: 400; margin-left: 6px;">${wp.cn} · Lv.${ch.level}</span>
                      </div>
                      <div style="font-size: 12px; color: ${slotPos >= 0 ? 'var(--sky-accent)' : 'var(--text-muted)'};">
                        ${slotPos >= 0 ? `当前位于 ${slotPos + 1} 号位` : '待命中 · 点击换入'}
                      </div>
                    </div>
                    <span class="tabular" style="font-size: 16px; font-weight: 700; color: var(--gold-bright);">${stats.power.toLocaleString()}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <div class="power-compare-box">
            <div style="display: flex; justify-content: space-between; font-size: 15px; margin-bottom: 6px;">
              <span style="color: var(--text-muted);">队伍总战力</span>
              <span class="tabular" style="font-size: 24px; font-weight: 700; color: ${delta >= 0 ? 'var(--text-up)' : 'var(--text-down)'};">
                ${totalPower.toLocaleString()}
              </span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 10px;">
              <span style="color: var(--text-muted);">任务推荐战力</span>
              <span class="tabular" style="color: var(--text-ivory);">${quest.recPower.toLocaleString()} (${delta >= 0 ? '+' : ''}${delta.toLocaleString()})</span>
            </div>
            <div class="power-bar-track">
              <div class="power-bar-fill ${delta < 0 ? 'is-deficit' : ''}" style="width: ${Math.min(100, Math.round((totalPower / Math.max(1, quest.recPower)) * 75))}%;"></div>
            </div>
          </div>
        </aside>
      </div>

      <footer class="hud-footer-prompts">
        <button type="button" class="game-btn game-btn--ghost" data-action="party-back" data-tour-target="party-back-btn">
          <kbd class="game-keycap">Esc</kbd> 返回任务柜台
        </button>
        <div class="prompt-legend">
          <span class="prompt-legend-item">点击「角色详情」调整技能与徽印特性叠加</span>
        </div>
        <button type="button" class="game-btn game-btn--primary" data-action="party-sortie" data-tour-target="party-sortie-btn">
          <span>出击 · 突入熔岩竞技场</span>
          <span aria-hidden="true">▶</span>
        </button>
      </footer>
    </section>
  `;

  if (actions) {
    root.querySelectorAll('[data-action="open-detail"]').forEach((btn) => {
      btn.addEventListener('click', () => actions.openDetail(btn.getAttribute('data-char-id')));
    });
    root.querySelectorAll('[data-action="open-swap"]').forEach((btn) => {
      btn.addEventListener('click', () => actions.selectSwapSlot(Number(btn.getAttribute('data-slot-idx'))));
    });
    root.querySelectorAll('[data-action="roster-pick"]').forEach((btn) => {
      btn.addEventListener('click', () => actions.pickRosterChar(btn.getAttribute('data-char-id')));
    });
    root.querySelector('[data-action="party-back"]')?.addEventListener('click', actions.backToQuest);
    root.querySelector('[data-action="party-sortie"]')?.addEventListener('click', actions.sortieBattle);
  }
}

function renderCharacterDetail(root, state, actions) {
  const char = getCharacterById(state.detailCharId);
  const customs = (state.charCustomizations && state.charCustomizations[char.id]) || {};
  const equippedSkills = customs.equippedSkills || char.equippedSkills;
  const equippedSigils = customs.equippedSigils || char.equippedSigils;

  const currentStats = computeCharacterStats(char, { equippedSkills, equippedSigils });

  // Compute preview stats if hovering or previewing a replacement skill/sigil
  const activePicker = state.activePicker || { kind: 'skill', slotIdx: 0 };
  let previewStats = currentStats;
  if (state.previewSkillId && activePicker.kind === 'skill') {
    const nextSkills = [...equippedSkills];
    const existingIdx = nextSkills.indexOf(state.previewSkillId);
    if (existingIdx >= 0 && existingIdx !== activePicker.slotIdx) {
      nextSkills[existingIdx] = nextSkills[activePicker.slotIdx];
    }
    nextSkills[activePicker.slotIdx] = state.previewSkillId;
    previewStats = computeCharacterStats(char, { equippedSkills: nextSkills, equippedSigils });
  } else if (state.previewSigilId && activePicker.kind === 'sigil') {
    const nextSigils = [...equippedSigils];
    nextSigils[activePicker.slotIdx] = state.previewSigilId;
    previewStats = computeCharacterStats(char, { equippedSkills, equippedSigils: nextSigils });
  }

  const diffs = {
    hp: previewStats.hp - currentStats.hp,
    atk: previewStats.atk - currentStats.atk,
    crit: previewStats.crit - currentStats.crit,
    brk: previewStats.brk - currentStats.brk,
    power: previewStats.power - currentStats.power,
  };
  const hasPreview = Boolean(state.previewSkillId || state.previewSigilId);

  const el = ELEMENT_META[char.element];
  const wp = WEAPON_META[char.weapon];

  root.innerHTML = `
    <section class="screen-view screen-party" aria-label="角色养成详情">
      <header class="hud-topbar">
        <div class="hud-title-block">
          <h1>${char.name} · 战备与养成</h1>
          <span class="hud-title-sub">${char.title} // ${wp.cn} · ${el.cn}属性</span>
        </div>
        <span class="elem-badge" data-element="${char.element}" style="margin-right: 145px;">
          ${elementIcon(char.element, 18)}
          <span>奥义：${char.ultimateName}</span>
        </span>
      </header>

      <div class="char-detail-layout">
        <!-- Left Panel: Stats & Weapon -->
        <aside class="game-plate game-plate--gold char-panel">
          <div style="display: flex; align-items: center; gap: 16px;">
            <div class="char-crest-badge" data-element="${char.element}" style="color: var(--el-color);">
              ${weaponIcon(char.weapon, 32)}
            </div>
            <div style="flex: 1;">
              <div style="font-family: var(--font-display); font-size: 30px; font-weight: 700;">${char.name}</div>
              <div class="tabular" style="font-size: 14px; color: var(--gold-bright);">Lv.${char.level} · EXP ${char.expPct}%</div>
              <div class="power-bar-track" style="height: 7px; margin-top: 6px;">
                <div class="power-bar-fill" style="width: ${char.expPct}%;"></div>
              </div>
            </div>
          </div>

          <div class="weapon-plate">
            <span style="color: var(--el-color); display: inline-flex;" data-element="${char.element}">${weaponIcon(char.weapon, 26)}</span>
            <div style="flex: 1;">
              <div style="font-size: 12px; color: var(--text-muted);">装备武器 // WEAPON</div>
              <div style="font-size: 17px; font-weight: 700; color: var(--text-ivory);">${char.weaponGear.name}</div>
            </div>
            <span class="tabular" style="color: var(--gold-bright); font-weight: 700;">Lv.${char.weaponGear.level}</span>
          </div>

          <div style="font-size: 13px; letter-spacing: 0.14em; color: var(--sky-accent);">
            角色属性 ${hasPreview ? '· 预览变动中' : ''}
          </div>
          <div class="stat-diff-table">
            <div class="stat-row">
              <span>综合战力 PWR</span>
              <span class="stat-val-group">
                <strong style="font-size: 21px; color: var(--gold-bright);">${previewStats.power.toLocaleString()}</strong>
                ${deltaHtml(diffs.power)}
              </span>
            </div>
            <div class="stat-row">
              <span>生命值 HP</span>
              <span class="stat-val-group">
                <strong>${previewStats.hp.toLocaleString()}</strong>
                ${deltaHtml(diffs.hp)}
              </span>
            </div>
            <div class="stat-row">
              <span>攻击力 ATK</span>
              <span class="stat-val-group">
                <strong>${previewStats.atk.toLocaleString()}</strong>
                ${deltaHtml(diffs.atk)}
              </span>
            </div>
            <div class="stat-row">
              <span>暴击率 CRIT</span>
              <span class="stat-val-group">
                <strong>${previewStats.crit}%</strong>
                ${deltaHtml(diffs.crit, '%')}
              </span>
            </div>
            <div class="stat-row">
              <span>破防系数 BREAK</span>
              <span class="stat-val-group">
                <strong>${previewStats.brk}%</strong>
                ${deltaHtml(diffs.brk, '%')}
              </span>
            </div>
          </div>
        </aside>

        <!-- Center Panel: 4 Skills + Sigil Slots + Stacked Trait Summary -->
        <div class="game-plate char-panel" style="justify-content: space-between;">
          <div>
            <div style="font-size: 14px; letter-spacing: 0.14em; color: var(--gold-bright); margin-bottom: 10px;">
              装备技能 (4 槽位 · 点击槽位进行替换)
            </div>
            <div style="display: grid; gap: 8px; margin-bottom: 16px;">
              ${equippedSkills
                .map((sid, idx) => {
                  const sk = char.skills.find((s) => s.id === sid) || char.skills[0];
                  const isActive = activePicker.kind === 'skill' && activePicker.slotIdx === idx;
                  return `
                    <button
                      type="button"
                      class="loadout-slot-btn"
                      aria-pressed="${isActive}"
                      data-action="select-skill-slot"
                      data-slot-idx="${idx}"
                      data-tour-target="erin-skill-slot-${idx}"
                    >
                      <div style="display: flex; align-items: center; gap: 12px;">
                        <span class="game-keycap">${idx + 1}</span>
                        <span style="color: var(--el-color); display: inline-flex;" data-element="${char.element}">${skillIcon(sk.icon, 22)}</span>
                        <div>
                          <div style="font-size: 17px; font-weight: 700; color: var(--text-ivory);">${sk.name}</div>
                          <div style="font-size: 13px; color: var(--text-silver);">${sk.desc}</div>
                        </div>
                      </div>
                      <span class="tabular" style="font-size: 14px; color: var(--sky-accent); white-space: nowrap;">CD ${sk.cd}s</span>
                    </button>
                  `;
                })
                .join('')}
            </div>

            <div style="font-size: 14px; letter-spacing: 0.14em; color: var(--gold-bright); margin-bottom: 10px;">
              镶嵌徽印 (点击槽位替换，同类特性自动叠加)
            </div>
            <div class="sigil-slots-row">
              ${equippedSigils
                .map((sgId, idx) => {
                  const sg = getSigilById(sgId);
                  const isActive = activePicker.kind === 'sigil' && activePicker.slotIdx === idx;
                  return `
                    <button
                      type="button"
                      class="loadout-slot-btn"
                      data-rarity="${sg.rarity}"
                      aria-pressed="${isActive}"
                      data-action="select-sigil-slot"
                      data-slot-idx="${idx}"
                      data-tour-target="erin-sigil-slot-${idx}"
                    >
                      <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="color: var(--rar-color); display: inline-flex;">${itemIcon(sg.icon, 20)}</span>
                        <div>
                          <div style="font-size: 15px; font-weight: 700; color: var(--rar-color);">${sg.trait} Lv.${sg.level}</div>
                          <div style="font-size: 12px; color: var(--text-muted);">${sg.name}</div>
                        </div>
                      </div>
                      <span style="color: var(--rar-color);">${rarityChevronSvg(sg.rarity, 14)}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>

          <div style="padding-top: 10px; border-top: 1px solid var(--gold-line);">
            <div style="font-size: 13px; letter-spacing: 0.12em; color: var(--sky-accent); margin-bottom: 8px;">
              全身徽印特性汇总 // STACKED TRAITS ${hasPreview ? '(含预览叠加)' : ''}
            </div>
            <div class="trait-summary-list">
              ${previewStats.traits
                .map((tr) => {
                  const stacked = tr.levels.length > 1;
                  return `
                    <span class="trait-chip ${stacked ? 'is-stacked' : ''}">
                      <strong style="color: ${stacked ? 'var(--sky-accent)' : 'var(--gold-bright)'};">${tr.trait}</strong>
                      <span class="tabular" style="font-weight: 700;">Lv.${tr.totalLevel}</span>
                      ${stacked ? `<span class="tabular" style="font-size: 12px; color: var(--text-muted);">(${tr.levels.join('+')})</span>` : ''}
                    </span>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>

        <!-- Right Panel: Replacement Picker -->
        <aside class="game-plate char-panel" aria-label="技能与徽印替换列表">
          <div style="font-size: 15px; font-weight: 700; color: var(--gold-bright); padding-bottom: 10px; border-bottom: 1px solid var(--gold-line);">
            ${activePicker.kind === 'skill' ? `替换技能槽 [${activePicker.slotIdx + 1}]` : `替换徽印槽 [${activePicker.slotIdx + 1}]`}
          </div>

          <div class="picker-list">
            ${
              activePicker.kind === 'skill'
                ? char.skills
                    .map((sk) => {
                      const isEquipped = equippedSkills[activePicker.slotIdx] === sk.id;
                      const isPrev = state.previewSkillId === sk.id;
                      return `
                        <button
                          type="button"
                          class="loadout-slot-btn"
                          aria-pressed="${isEquipped || isPrev}"
                          data-action="equip-skill"
                          data-skill-id="${sk.id}"
                          data-tour-target="picker-skill-${sk.id}"
                        >
                          <div style="display: flex; align-items: center; gap: 10px;">
                            <span style="color: var(--el-color); display: inline-flex;" data-element="${char.element}">${skillIcon(sk.icon, 20)}</span>
                            <div>
                              <div style="font-size: 16px; font-weight: 700;">${sk.name} ${isEquipped ? '· 已装备' : ''}</div>
                              <div style="font-size: 12px; color: var(--text-silver);">${sk.desc}</div>
                            </div>
                          </div>
                          <span class="tabular" style="font-size: 13px; color: var(--sky-accent);">CD ${sk.cd}s</span>
                        </button>
                      `;
                    })
                    .join('')
                : SIGIL_INVENTORY.slice(0, 7)
                    .map((sg) => {
                      const isEquipped = equippedSigils[activePicker.slotIdx] === sg.id;
                      const isPrev = state.previewSigilId === sg.id;
                      return `
                        <button
                          type="button"
                          class="loadout-slot-btn"
                          data-rarity="${sg.rarity}"
                          aria-pressed="${isEquipped || isPrev}"
                          data-action="equip-sigil"
                          data-sigil-id="${sg.id}"
                          data-tour-target="picker-sigil-${sg.id}"
                        >
                          <div style="display: flex; align-items: center; gap: 10px;">
                            <span style="color: var(--rar-color); display: inline-flex;">${itemIcon(sg.icon, 18)}</span>
                            <div>
                              <div style="font-size: 15px; font-weight: 700; color: var(--rar-color);">
                                ${sg.name} (${sg.trait} Lv.${sg.level})
                              </div>
                              <div class="tabular" style="font-size: 12px; color: var(--text-silver);">
                                ATK +${sg.atk} · CRIT +${sg.crit}% · BREAK +${sg.brk}%
                              </div>
                            </div>
                          </div>
                          <span class="rarity-badge" data-rarity="${sg.rarity}">${RARITY_META[sg.rarity].cn}</span>
                        </button>
                      `;
                    })
                    .join('')
            }
          </div>
        </aside>
      </div>

      <footer class="hud-footer-prompts">
        <button type="button" class="game-btn game-btn--ghost" data-action="detail-back" data-tour-target="char-detail-back">
          <kbd class="game-keycap">Esc</kbd> 返回编队总览
        </button>
        <span class="prompt-legend">悬停任意候选技能或徽印即可实时预览属性与特性叠加</span>
        <button type="button" class="game-btn game-btn--primary" data-action="party-sortie" data-tour-target="party-sortie-btn">
          <span>直接出击 ▶</span>
        </button>
      </footer>
    </section>
  `;

  if (actions) {
    root.querySelectorAll('[data-action="select-skill-slot"]').forEach((btn) => {
      btn.addEventListener('click', () => actions.selectPicker('skill', Number(btn.getAttribute('data-slot-idx'))));
    });
    root.querySelectorAll('[data-action="select-sigil-slot"]').forEach((btn) => {
      btn.addEventListener('click', () => actions.selectPicker('sigil', Number(btn.getAttribute('data-slot-idx'))));
    });
    root.querySelectorAll('[data-action="equip-skill"]').forEach((btn) => {
      const sid = btn.getAttribute('data-skill-id');
      btn.addEventListener('mouseenter', () => actions.previewSkill(sid));
      btn.addEventListener('mouseleave', () => actions.previewSkill(null));
      btn.addEventListener('click', () => actions.equipSkill(sid));
    });
    root.querySelectorAll('[data-action="equip-sigil"]').forEach((btn) => {
      const sgId = btn.getAttribute('data-sigil-id');
      btn.addEventListener('mouseenter', () => actions.previewSigil(sgId));
      btn.addEventListener('mouseleave', () => actions.previewSigil(null));
      btn.addEventListener('click', () => actions.equipSigil(sgId));
    });
    root.querySelector('[data-action="detail-back"]')?.addEventListener('click', actions.closeDetail);
    root.querySelector('[data-action="party-sortie"]')?.addEventListener('click', actions.sortieBattle);
  }
}

export function renderPartyScreen(root, state, actions) {
  const quest = QUESTS.find((q) => q.id === (state.selectedQuestId || 'q-ext-1')) || QUESTS[4];
  if (state.detailCharId) {
    renderCharacterDetail(root, state, actions);
  } else {
    renderPartyOverview(root, state, actions, quest);
  }
}
