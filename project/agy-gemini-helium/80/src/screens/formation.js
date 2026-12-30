/* 4.3 编队与角色养成 (Formation Lineup, Roster Swap, Growth Detail, Live Stat Preview & Stacked Sigils) */
import { HEROES, SKILL_POOL, SIGIL_POOL, ELEMENTS, WEAPON_TYPES, RARITIES } from '../data.js';
import { computeHeroStats, computePartyPower, formatNum, getHero, getSelectedQuest, getSigil, getSkill } from '../state.js';
import { compassIcon, elementBadge, elementIcon, heroCrestSvg, rarityPips, skillIcon, weaponIcon } from '../icons.js';
import { audio } from '../audio.js';

export function renderFormationMarkup() {
  return `
    <header class="hub-header">
      <div class="hub-title-group">
        <div class="hub-crest">${compassIcon(24)}</div>
        <div>
          <h2 class="hub-title" id="fmt-title">编队与整备</h2>
          <div class="hub-subtitle" id="fmt-sub">PARTY FORMATION & LOADOUT</div>
        </div>
      </div>
      <div class="hub-header-right">
        <div class="hub-location-tag" id="fmt-quest-tag"></div>
        <button type="button" class="hub-back-btn" id="btn-fmt-back" data-tour-id="fmt-back">← 返回任务</button>
      </div>
    </header>

    <div class="formation-wrap">
      <!-- Party Lineup View -->
      <div class="formation-lineup-view" id="fmt-lineup-view">
        <div class="party-banners" id="party-banners"></div>
        <div class="sky-panel formation-footer" id="formation-footer"></div>
      </div>

      <!-- Character Growth Detail View -->
      <div class="detail-view" id="fmt-detail-view">
        <section class="sky-panel dv-col" id="dv-left"></section>
        <section class="sky-panel dv-col" id="dv-mid"></section>
        <section class="sky-panel dv-col" id="dv-right"></section>
      </div>
    </div>

    <!-- Roster Swap Drawer -->
    <div class="sky-panel roster-drawer" id="roster-drawer" role="dialog" aria-label="选择编队角色">
      <div class="roster-head">
        <h3 id="roster-title">更换编队位成员</h3>
        <button type="button" class="hub-back-btn" id="btn-roster-close">关闭</button>
      </div>
      <div class="roster-grid" id="roster-grid"></div>
    </div>

    <div class="key-strip">
      <span class="key-strip-item"><kbd class="keycap">点击</kbd> 换人 / 养成</span>
      <span class="key-strip-item"><kbd class="keycap">Enter</kbd> 出击进入战斗</span>
      <span class="key-strip-item"><kbd class="keycap">Esc</kbd> 返回上一层</span>
    </div>
  `;
}

export function bindFormationEvents(root, app) {
  root.querySelector('#btn-fmt-back').addEventListener('click', () => {
    audio.back();
    if (app.state.detailHeroId) {
      app.state.detailHeroId = null;
      app.state.detailHoverCandidateId = null;
      updateFormationVisuals(root, app.state);
    } else if (app.state.swapSlotIdx !== null) {
      app.state.swapSlotIdx = null;
      updateFormationVisuals(root, app.state);
    } else {
      app.goTo('quest');
    }
  });

  root.querySelector('#btn-roster-close').addEventListener('click', () => {
    app.state.swapSlotIdx = null;
    audio.back();
    updateFormationVisuals(root, app.state);
  });

  root.querySelector('#party-banners').addEventListener('click', (e) => {
    const swapBtn = e.target.closest('[data-action="swap"]');
    const detailBtn = e.target.closest('[data-action="detail"]');
    const slotCard = e.target.closest('.party-slot');
    if (detailBtn) {
      const hid = detailBtn.dataset.heroId;
      app.state.detailHeroId = hid;
      app.state.detailPickMode = 'skill';
      app.state.detailSlotIdx = 0;
      app.state.detailHoverCandidateId = null;
      app.state.swapSlotIdx = null;
      audio.confirm();
      updateFormationVisuals(root, app.state);
      return;
    }
    if (swapBtn || slotCard) {
      const idx = Number((swapBtn || slotCard).dataset.slotIdx);
      app.state.swapSlotIdx = idx;
      audio.click();
      updateFormationVisuals(root, app.state);
    }
  });

  root.querySelector('#roster-grid').addEventListener('click', (e) => {
    const card = e.target.closest('.roster-card');
    if (!card || app.state.swapSlotIdx === null) return;
    const newId = card.dataset.heroId;
    const slotIdx = app.state.swapSlotIdx;
    const existing = app.state.party.indexOf(newId);
    if (existing !== -1 && existing !== slotIdx) {
      const prev = app.state.party[slotIdx];
      app.state.party[slotIdx] = newId;
      app.state.party[existing] = prev;
    } else {
      app.state.party[slotIdx] = newId;
    }
    app.state.swapSlotIdx = null;
    audio.confirm();
    updateFormationVisuals(root, app.state);
  });

  root.querySelector('#formation-footer').addEventListener('click', (e) => {
    if (e.target.closest('#btn-sortie')) {
      audio.confirm();
      app.startBattle('auto');
    }
  });

  // Detail middle column: pick skill slot or sigil slot
  root.querySelector('#dv-mid').addEventListener('click', (e) => {
    const skSlot = e.target.closest('.dv-skill-slot');
    if (skSlot) {
      app.state.detailPickMode = 'skill';
      app.state.detailSlotIdx = Number(skSlot.dataset.slotIdx);
      app.state.detailHoverCandidateId = null;
      audio.click();
      updateFormationVisuals(root, app.state);
      return;
    }
    const sgSlot = e.target.closest('.dv-sigil-slot');
    if (sgSlot) {
      app.state.detailPickMode = 'sigil';
      app.state.detailSlotIdx = Number(sgSlot.dataset.slotIdx);
      app.state.detailHoverCandidateId = null;
      audio.click();
      updateFormationVisuals(root, app.state);
    }
  });

  // Detail right column: hover previews live stat diff, click equips!
  const rightCol = root.querySelector('#dv-right');
  rightCol.addEventListener('pointerover', (e) => {
    if (app.state.exportMode) return;
    const item = e.target.closest('.picker-item');
    const cid = item ? item.dataset.cid : null;
    if (cid !== app.state.detailHoverCandidateId) {
      app.state.detailHoverCandidateId = cid;
      updateFormationVisuals(root, app.state);
    }
  });
  rightCol.addEventListener('pointerleave', () => {
    if (app.state.exportMode) return;
    if (app.state.detailHoverCandidateId !== null) {
      app.state.detailHoverCandidateId = null;
      updateFormationVisuals(root, app.state);
    }
  });
  rightCol.addEventListener('click', (e) => {
    const item = e.target.closest('.picker-item');
    if (!item || !app.state.detailHeroId) return;
    const cid = item.dataset.cid;
    const lo = app.state.loadouts[app.state.detailHeroId];
    if (app.state.detailPickMode === 'skill') {
      const existing = lo.skills.indexOf(cid);
      const target = app.state.detailSlotIdx;
      if (existing !== -1 && existing !== target) {
        const tmp = lo.skills[target];
        lo.skills[target] = cid;
        lo.skills[existing] = tmp;
      } else {
        lo.skills[target] = cid;
      }
    } else {
      const existing = lo.sigils.indexOf(cid);
      const target = app.state.detailSlotIdx;
      if (existing !== -1 && existing !== target) {
        const tmp = lo.sigils[target];
        lo.sigils[target] = cid;
        lo.sigils[existing] = tmp;
      } else {
        lo.sigils[target] = cid;
      }
    }
    app.state.detailHoverCandidateId = null;
    audio.confirm();
    updateFormationVisuals(root, app.state);
  });
}

export function updateFormationVisuals(root, state) {
  const q = getSelectedQuest(state);
  const partyPow = computePartyPower(state);
  const isDetail = Boolean(state.detailHeroId);

  root.querySelector('#fmt-title').textContent = isDetail ? `${getHero(state.detailHeroId).name} · 角色养成` : '编队与整备';
  root.querySelector('#fmt-sub').textContent = isDetail ? 'CHARACTER GROWTH, SKILLS & SIGILS' : 'PARTY FORMATION & LOADOUT';
  root.querySelector('#btn-fmt-back').textContent = isDetail ? '← 返回编队' : '← 返回任务';
  root.querySelector('#fmt-quest-tag').innerHTML = `${elementIcon(q.boss.weakness, 16)}<span>目标：${q.name}（弱点 ${ELEMENTS[q.boss.weakness].name}）</span>`;

  const lineupView = root.querySelector('#fmt-lineup-view');
  const detailView = root.querySelector('#fmt-detail-view');
  lineupView.style.display = isDetail ? 'none' : 'flex';
  detailView.classList.toggle('is-open', isDetail);

  // Render 4 Party Slots
  const banners = root.querySelector('#party-banners');
  const bannersKey = `${state.party.join(',')}|${JSON.stringify(state.loadouts)}`;
  if (!isDetail && banners.dataset.key !== bannersKey) {
    banners.innerHTML = state.party.map((hid, idx) => {
      const h = getHero(hid);
      const el = ELEMENTS[h.element];
      const st = computeHeroStats(hid, state.loadouts[hid]);
      const wp = WEAPON_TYPES[h.weapon];
      const topTrait = st.traits[0];
      return `
        <article class="party-slot${idx === 0 ? ' is-leader' : ''}" data-slot-idx="${idx}" data-tour-id="party-slot-${idx}" style="--slot-el:${el.color};">
          <div class="slot-head">
            <span class="slot-index">SLOT 0${idx + 1}</span>
            ${idx === 0 ? '<span class="leader-badge">★ 操作角色</span>' : '<span class="ai-badge">AI 队友</span>'}
          </div>
          <div class="slot-crest-stage">${heroCrestSvg(h, 'hero-crest-lg')}</div>
          <div class="slot-name-row">
            <span class="slot-name">${h.name}</span>
            <span class="slot-lv">Lv.${h.level}</span>
          </div>
          <div class="slot-role">${h.role} · ${h.en}</div>
          <div class="slot-meta-tags">
            ${elementBadge(h.element, `${el.name}属性`)}
            <span class="weapon-chip">${weaponIcon(h.weapon, 16, '#ffe599')}<span>${wp.name}</span></span>
          </div>
          <div class="slot-power-bar">
            <span style="font-size:13px;letter-spacing:0.14em;color:var(--ink-muted);">角色战力</span>
            <span class="slot-power-num">${formatNum(st.power)}</span>
          </div>
          <div class="slot-skill-mini">
            ${st.skills.map((sid) => {
              const sk = getSkill(hid, sid);
              return `<div class="mini-skill-cell" title="${sk.name}">${skillIcon(sk.icon, 22, el.soft)}</div>`;
            }).join('')}
          </div>
          <div class="slot-sigil-summary">
            <span>徽印 ${st.sigils.length} / 5 槽</span>
            <span style="color:var(--gold-bright);font-weight:700;">${topTrait ? `${topTrait.trait} Lv.${topTrait.level}` : ''}</span>
          </div>
          <div class="slot-actions">
            <button type="button" class="slot-btn" data-action="swap" data-slot-idx="${idx}" data-tour-id="slot-swap-${idx}">更换角色</button>
            <button type="button" class="slot-btn primary" data-action="detail" data-hero-id="${hid}" data-slot-idx="${idx}" data-tour-id="slot-detail-${idx}">角色养成</button>
          </div>
        </article>
      `;
    }).join('');
    banners.dataset.key = bannersKey;
  }

  // Footer comparison
  const foot = root.querySelector('#formation-footer');
  const diff = partyPow - q.recPower;
  const isGood = diff >= 0;
  const pct = Math.min(100, Math.max(18, (partyPow / (q.recPower * 1.3)) * 100));
  const markPct = (1 / 1.3) * 100;
  const hasWeak = state.party.some((hid) => getHero(hid).element === q.boss.weakness);
  const footKey = `${partyPow}|${q.id}|${hasWeak}`;
  if (!isDetail && foot.dataset.key !== footKey) {
    foot.innerHTML = `
      <div class="ff-quest-info">
        <div class="lbl">即将出击的任务</div>
        <div class="qname">${q.name}</div>
        <div class="ff-weak-line">
          <span>首领弱点：</span>${elementBadge(q.boss.weakness)}
          <span style="color:${hasWeak ? 'var(--emerald-bright)' : 'var(--crimson-bright)'};font-weight:700;">${hasWeak ? '✓ 已编入弱点克制' : '▲ 未编入弱点属性'}</span>
        </div>
      </div>
      <div class="ff-power-meter">
        <div class="ff-meter-top">
          <div>
            <span style="font-size:14px;color:var(--ink-muted);letter-spacing:0.14em;">队伍总战力 </span>
            <span class="ff-total-num">${formatNum(partyPow)}</span>
          </div>
          <div class="ff-rec-text">
            推荐 <span class="num">${formatNum(q.recPower)}</span>
            <span class="pc-delta ${isGood ? 'is-good' : 'is-warn'}" style="margin-left:10px;">${isGood ? `+${formatNum(diff)} 优势` : `${formatNum(diff)} 警戒`}</span>
          </div>
        </div>
        <div class="ff-bar">
          <div class="ff-bar-fill ${isGood ? '' : 'is-warn'}" style="width:${pct.toFixed(1)}%;"></div>
          <i class="ff-bar-mark" style="left:${markPct.toFixed(1)}%;"></i>
        </div>
      </div>
      <div>
        <button type="button" class="g-btn g-btn-crimson" id="btn-sortie" data-tour-id="fmt-sortie">出击!</button>
      </div>
    `;
    foot.dataset.key = footKey;
  }

  // Roster Swap Drawer
  const drawer = root.querySelector('#roster-drawer');
  drawer.classList.toggle('is-open', state.swapSlotIdx !== null && !isDetail);
  if (state.swapSlotIdx !== null && !isDetail) {
    root.querySelector('#roster-title').textContent = `选择编队位 0${state.swapSlotIdx + 1} 成员（共 6 名空行者）`;
    const curId = state.party[state.swapSlotIdx];
    const rGrid = root.querySelector('#roster-grid');
    const rKey = `${state.swapSlotIdx}|${state.party.join(',')}|${JSON.stringify(state.loadouts)}`;
    if (rGrid.dataset.key !== rKey) {
      rGrid.innerHTML = HEROES.map((h) => {
        const st = computeHeroStats(h.id, state.loadouts[h.id]);
        const isCur = h.id === curId;
        const inParty = state.party.includes(h.id);
        return `
          <button type="button" class="roster-card${isCur ? ' is-current' : inParty ? ' is-in-party' : ''}" data-hero-id="${h.id}" data-tour-id="roster-${h.id}">
            ${heroCrestSvg(h, 'hero-crest-sm')}
            <div style="font-family:var(--font-display);font-size:24px;font-weight:700;color:var(--vellum);">${h.name}</div>
            <div style="display:flex;gap:6px;align-items:center;">${elementBadge(h.element)}<span style="font-size:13px;color:var(--ink-muted);">${WEAPON_TYPES[h.weapon].name}</span></div>
            <div class="num" style="font-size:20px;font-weight:700;color:var(--gold-bright);">Lv.${h.level} · ${formatNum(st.power)}</div>
            <span class="roster-flag${isCur ? ' is-cur' : ''}">${isCur ? '当前位置' : inParty ? '已在小队（互换）' : '待命 · 换入'}</span>
          </button>
        `;
      }).join('');
      rGrid.dataset.key = rKey;
    }
  }

  // Character Detail View
  if (isDetail) {
    const hid = state.detailHeroId;
    const h = getHero(hid);
    const lo = state.loadouts[hid];
    const baseSt = computeHeroStats(hid, lo);
    const override = state.detailHoverCandidateId
      ? { type: state.detailPickMode, slotIdx: state.detailSlotIdx, candidateId: state.detailHoverCandidateId }
      : null;
    const prevSt = override ? computeHeroStats(hid, lo, override) : baseSt;

    const deltaHtml = (key, suffix = '') => {
      const d = Number((prevSt[key] - baseSt[key]).toFixed(1));
      if (!d) return '';
      const cls = d > 0 ? 'up' : 'down';
      const arrow = d > 0 ? '▲+' : '▼';
      return `<span class="stat-delta ${cls}">${arrow}${d}${suffix}</span>`;
    };

    const wp = h.weaponInfo;
    const r = RARITIES[wp.rarity] || RARITIES.gold;

    const leftEl = root.querySelector('#dv-left');
    const leftKey = `${hid}|${lo.skills.join(',')}|${lo.sigils.join(',')}|${state.detailPickMode}|${state.detailSlotIdx}|${state.detailHoverCandidateId || ''}`;
    if (leftEl.dataset.key !== leftKey) {
      leftEl.innerHTML = `
      <div class="dv-hero-top">
        ${heroCrestSvg(h, 'hero-crest-sm')}
        <div>
          <div class="dv-name">${h.name}</div>
          <div style="font-size:15px;color:var(--ink-muted);">${h.role} · ${h.en}</div>
          <div class="dv-tags">${elementBadge(h.element)}<span class="weapon-chip">${weaponIcon(h.weapon, 15, '#ffe599')}${WEAPON_TYPES[h.weapon].name}</span></div>
        </div>
      </div>

      <div class="xp-block">
        <div class="row"><span><strong>Lv.${h.level}</strong></span><span class="num">经验 ${h.xp}%</span></div>
        <div class="xp-track"><div class="xp-fill" style="width:${h.xp}%;"></div></div>
      </div>

      <div class="stat-table">
        <div class="stat-row"><span class="stat-lbl">综合战力</span><span class="stat-vals">${formatNum(prevSt.power)} ${deltaHtml('power')}</span></div>
        <div class="stat-row"><span class="stat-lbl">攻击力</span><span class="stat-vals">${formatNum(prevSt.atk)} ${deltaHtml('atk')}</span></div>
        <div class="stat-row"><span class="stat-lbl">最大生命</span><span class="stat-vals">${formatNum(prevSt.hp)} ${deltaHtml('hp')}</span></div>
        <div class="stat-row"><span class="stat-lbl">防御力</span><span class="stat-vals">${formatNum(prevSt.def)}</span></div>
        <div class="stat-row"><span class="stat-lbl">暴击率</span><span class="stat-vals">${prevSt.crit}% ${deltaHtml('crit', '%')}</span></div>
        <div class="stat-row"><span class="stat-lbl">暴击伤害</span><span class="stat-vals">${prevSt.critDmg}% ${deltaHtml('critDmg', '%')}</span></div>
        <div class="stat-row"><span class="stat-lbl">破防力</span><span class="stat-vals">${prevSt.brk} ${deltaHtml('brk')}</span></div>
        <div class="stat-row"><span class="stat-lbl">奥义充能</span><span class="stat-vals">${prevSt.ultRate}% ${deltaHtml('ultRate', '%')}</span></div>
      </div>

      <div class="weapon-panel rar-${r.id}">
        <div class="wp-top">
          <span class="wp-name">${wp.name}</span>
          ${rarityPips(r.id)}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:14px;color:var(--ink-muted);">
          <span>武器等级 <strong class="num" style="color:var(--vellum);">Lv.${wp.level}</strong></span>
          ${elementBadge(wp.element)}
        </div>
        <div class="wp-passive">✦ ${wp.passive}</div>
      </div>
    `;
      leftEl.dataset.key = leftKey;
    }

    // Middle: 4 skills + 5 sigils + stacked traits summary
    const midKey = leftKey;
    const midEl = root.querySelector('#dv-mid');
    if (midEl.dataset.key !== midKey) {
      midEl.innerHTML = `
        <div class="sec-title"><span>装备技能（点击槽位替换）</span><span class="num" style="font-size:14px;color:var(--ink-muted);">奥义：${h.ultName}</span></div>
        <div class="dv-skills-grid">
          ${lo.skills.map((sid, idx) => {
            const sk = getSkill(hid, sid);
            const active = state.detailPickMode === 'skill' && state.detailSlotIdx === idx;
            return `
              <button type="button" class="dv-skill-slot${active ? ' is-selected' : ''}" data-slot-idx="${idx}" data-tour-id="dv-skill-${idx}">
                <div class="sk-icon-box">${skillIcon(sk.icon, 26, ELEMENTS[sk.element].soft)}</div>
                <div>
                  <div class="sk-name">${sk.name}<span class="sk-cd">${sk.cd}s</span></div>
                  <div class="sk-desc">${sk.desc}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div class="sec-title" style="margin-top:4px;"><span>徽印镶嵌（5 槽 · 同类叠加）</span><span style="font-size:13px;color:var(--ink-muted);">点击更换</span></div>
        <div class="dv-sigils-row">
          ${lo.sigils.map((gid, idx) => {
            const sg = getSigil(gid);
            const active = state.detailPickMode === 'sigil' && state.detailSlotIdx === idx;
            return `
              <button type="button" class="dv-sigil-slot rar-${sg.rarity}${active ? ' is-selected' : ''}" data-slot-idx="${idx}" data-tour-id="dv-sigil-${idx}">
                ${rarityPips(sg.rarity)}
                <span class="sg-trait">${sg.trait}</span>
                <span class="sg-lv">Lv.${sg.level}</span>
              </button>
            `;
          }).join('')}
        </div>

        <div class="sec-title" style="margin-top:2px;"><span>全身特性汇总（预览状态）</span><span style="font-size:13px;color:var(--emerald-bright);">同类自动叠加</span></div>
        <div class="trait-summary-grid">
          ${prevSt.traits.slice(0, 6).map((tr) => `
            <div class="trait-pill">
              <div class="trait-pill-top">
                <span class="trait-pill-name">${tr.trait}${tr.count > 1 ? ` ×${tr.count}` : ''}</span>
                <span class="trait-pill-lv${tr.count > 1 ? ' is-stacked' : ''}">Lv.${Math.min(tr.max, tr.level)} / ${tr.max}</span>
              </div>
              <div class="trait-bar"><i style="width:${Math.min(100, (tr.level / tr.max) * 100).toFixed(0)}%;"></i></div>
            </div>
          `).join('')}
        </div>
      `;
      midEl.dataset.key = midKey;
    }

    // Right: candidate picker list
    const rightEl = root.querySelector('#dv-right');
    if (rightEl.dataset.key !== leftKey) {
      if (state.detailPickMode === 'skill') {
        const pool = SKILL_POOL[hid] || [];
        const curSid = lo.skills[state.detailSlotIdx];
        rightEl.innerHTML = `
          <div class="sec-title"><span>技能列表 · 槽位 ${state.detailSlotIdx + 1}</span><span style="font-size:13px;color:var(--gold-bright);">悬停预览</span></div>
          <div class="picker-list">
            ${pool.map((sk) => {
              const isCur = sk.id === curSid;
              const isEq = lo.skills.includes(sk.id);
              const isHov = state.detailHoverCandidateId === sk.id;
              return `
                <button type="button" class="picker-item${isEq ? ' is-equipped' : ''}${isHov ? ' is-hover' : ''}" data-cid="${sk.id}" data-tour-id="pick-skill-${sk.id}" style="--rar-c:${ELEMENTS[sk.element].color};">
                  <div class="sk-icon-box" style="width:44px;height:44px;">${skillIcon(sk.icon, 22, ELEMENTS[sk.element].soft)}</div>
                  <div class="picker-item-main">
                    <div class="picker-name">${sk.name} <span class="num" style="font-size:13px;color:var(--gold-bright);">${sk.cd}s</span></div>
                    <div class="picker-sub">攻+${sk.atkBonus || 0} / 暴+${sk.critBonus || 0}% · 破防 ${sk.breakPow}</div>
                  </div>
                  <span class="picker-tag${isEq ? ' eq' : ''}">${isCur ? '当前' : isEq ? '已装备' : '替换'}</span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="picker-hint">◆ 替换后的技能将直接同步到战斗界面的 1–4 号技能栏。</div>
        `;
      } else {
        const curGid = lo.sigils[state.detailSlotIdx];
        rightEl.innerHTML = `
          <div class="sec-title"><span>徽印仓库 · 槽位 ${state.detailSlotIdx + 1}</span><span style="font-size:13px;color:var(--gold-bright);">悬停预览</span></div>
          <div class="picker-list">
            ${SIGIL_POOL.slice(0, 8).map((sg) => {
              const isCur = sg.id === curGid;
              const isEq = lo.sigils.includes(sg.id);
              const isHov = state.detailHoverCandidateId === sg.id;
              return `
                <button type="button" class="picker-item rar-${sg.rarity}${isEq ? ' is-equipped' : ''}${isHov ? ' is-hover' : ''}" data-cid="${sg.id}" data-tour-id="pick-sigil-${sg.id}">
                  <div class="picker-item-main">
                    <div class="picker-name">${rarityPips(sg.rarity)}<span>${sg.trait}</span><span class="num" style="color:var(--rar-hi);">Lv.${sg.level}</span></div>
                    <div class="picker-sub">攻+${sg.atk} / 暴伤+${sg.critDmg}% / 破+${sg.brk} / 奥义+${sg.ultRate}%</div>
                  </div>
                  <span class="picker-tag${isEq ? ' eq' : ''}">${isCur ? '当前' : isEq ? '已镶嵌' : '镶嵌'}</span>
                </button>
              `;
            }).join('')}
          </div>
          <div class="picker-hint">◆ 相同特性的徽印可自由叠加，在左侧「全身特性汇总」实时查看总等级。</div>
        `;
      }
      rightEl.dataset.key = leftKey;
    }
  }
}
