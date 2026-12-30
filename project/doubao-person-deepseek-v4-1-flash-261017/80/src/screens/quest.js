import {
  DIFFICULTIES, DIFFICULTY_ORDER, MISSIONS, MISSION_BY_ID, MISSION_TYPES,
  ELEMENTS, RARITIES, DEMO_DIFFICULTY, DEMO_MISSION_ID, CHAR_BY_ID, teamPower,
} from '../data.js';
import { icon } from '../icons.js';
import {
  q, qa, esc, fmt, clamp, elChip, elMedallion, rarityTag, elementStyle, starField, astrolabeSVG,
} from '../ui.js';

export const QUEST_TOUR = {
  total: 8.25,
  switchHard: 1.3,
  switchExtreme: 2.8,
  selectDemo: 4.55,
  hoverDepart: 6.55,
  clickDepart: 7.55,
};

const DIFF_ORDER = DIFFICULTY_ORDER;
const missionsOf = diff => MISSIONS.filter(m => m.difficulty === diff);

function questBackdrop() {
  return `
  <div class="quest-bg" aria-hidden="true">
    <div class="qb-wall"></div>
    ${starField(28, 77)}
    <div class="qb-window">
      <div class="qwin-sky"></div>
      <div class="qwin-sun"></div>
      <div class="qwin-cloud qc1"></div>
      <div class="qwin-cloud qc2"></div>
      <div class="qwin-cloud qc3"></div>
      <div class="qwin-mullion v1"></div>
      <div class="qwin-mullion v2"></div>
      <div class="qwin-mullion h1"></div>
      <div class="qwin-arch-glow"></div>
    </div>
    <div class="qb-astro">${astrolabeSVG('')}</div>
    <div class="qb-banner">
      <div class="qb-banner-crest">${icon('compass')}</div>
      <div class="qb-banner-text"><span>浮空群岛</span><span>委托所</span></div>
      <div class="qb-banner-tail"></div>
    </div>
    <div class="qb-lamp lamp-l"><i></i><b></b></div>
    <div class="qb-lamp lamp-r"><i></i><b></b></div>
    <div class="qb-rail"></div>
    <div class="qb-vignette"></div>
  </div>`;
}

function rewardItemMarkup(item) {
  return `<div class="qd-reward rarity-${item.rarity}">
    <div class="qdr-icon"><span class="qdr-gem">${icon(item.icon)}</span></div>
    <div class="qdr-meta">
      ${rarityTag(item.rarity, RARITIES[item.rarity].name)}
      <b>${esc(item.name)}</b>
      <em>预计数量 · ×${item.qty}</em>
    </div>
  </div>`;
}

export function createQuestScreen(ctx) {
  let root = null;
  let el = {};
  let screen = null;
  let leaving = false;
  let tourKey = '';

  function currentQuest() {
    const qs = ctx.state.quest;
    const list = missionsOf(qs.difficulty);
    let m = MISSION_BY_ID[qs.selectedId];
    if (!m || m.difficulty !== qs.difficulty) {
      m = list[0];
      qs.selectedId = m.id;
    }
    return m;
  }

  function teamPowerNow() {
    return teamPower(ctx.state.team, ctx.state.loadouts);
  }

  function renderTabs() {
    const cur = ctx.state.quest.difficulty;
    el.tabs.innerHTML = DIFF_ORDER.map((key, i) => {
      const d = DIFFICULTIES[key];
      const active = key === cur;
      return `<button class="diff-tab${active ? ' active' : ''}" type="button" data-diff="${key}" style="--diff:${d.color};--diff-deep:${d.deep};--i:${i}" aria-pressed="${active}">
        <span class="dt-num">${['I', 'II', 'III', 'IV'][i]}</span>
        <span class="dt-main">
          <strong>${d.name}</strong>
          <em>${d.en}</em>
        </span>
        <span class="dt-pips">${'<i></i>'.repeat(d.mark)}${'<i class="off"></i>'.repeat(4 - d.mark)}</span>
      </button>`;
    }).join('');
  }

  function renderList() {
    const qs = ctx.state.quest;
    const list = missionsOf(qs.difficulty);
    const diff = DIFFICULTIES[qs.difficulty];
    const cur = currentQuest();
    el.list.innerHTML = list.map((m, i) => {
      const active = m.id === cur.id;
      const typeDef = MISSION_TYPES[m.type];
      const reward = m.mainReward;
      return `<button class="mission-row${active ? ' selected' : ''}" type="button" data-mission="${m.id}" style="--diff:${diff.color};--type-color:${typeDef.color};--row-i:${i}" aria-pressed="${active}">
        <span class="mr-index">0${i + 1}</span>
        <span class="mr-emblem">${icon(m.typeIcon)}</span>
        <span class="mr-main">
          <span class="mr-tags">
            <span class="mr-type">${icon(m.typeIcon)}${esc(m.type)}</span>
            <span class="mr-loc">${icon('compass')}${esc(m.location)}</span>
          </span>
          <strong class="mr-name">${esc(m.name)}</strong>
          <span class="mr-sub">推荐战力 <b>${fmt(m.recommend)}</b><i></i><span>${diff.name}委托</span></span>
        </span>
        <span class="mr-reward">
          <em>主要奖励</em>
          <span class="mr-reward-item rarity-${reward.rarity}">
            <span class="mri-icon">${icon(reward.icon)}</span>
            <span class="mri-text"><b>${esc(reward.name)}</b><small>×${reward.qty}</small></span>
          </span>
        </span>
        <span class="mr-go">${icon('chevronRight')}</span>
      </button>`;
    }).join('');
  }

  function powerCompare(team, rec) {
    const enough = team >= rec;
    const delta = team - rec;
    const ratio = clamp(team / rec, 0, 1);
    const markerPos = clamp(rec / Math.max(team, rec), 0, 1);
    return { enough, delta, ratio, markerPos };
  }

  function renderDossier() {
    const m = currentQuest();
    const diff = DIFFICULTIES[m.difficulty];
    const team = teamPowerNow();
    const cmp = powerCompare(team, m.recommend);
    const bossEl = ELEMENTS[m.boss.element];
    const weakEl = ELEMENTS[m.boss.weakness];
    const names = ctx.state.team.map(id => CHAR_BY_ID[id]?.name || id).join(' / ');
    el.dossier.innerHTML = `
      <div class="dossier-inner" style="--diff:${diff.color};--diff-deep:${diff.deep};${elementStyle(bossEl)}">
        <div class="qd-top">
          <div class="qd-top-title">
            <span class="qd-kicker">GUILD CONTRACT · 空行者委托书</span>
            <h2>${esc(m.type)}委托书</h2>
          </div>
          <div class="qd-top-right">
            <span class="qd-no">NO. ${String(MISSIONS.findIndex(x => x.id === m.id) + 1).padStart(2, '0')}</span>
            <span class="qd-top-loc">${icon('compass')}${esc(m.location)}</span>
          </div>
        </div>
        <div class="qd-seal" aria-label="难度 ${diff.name}">
          <span class="qds-mark">${'<i></i>'.repeat(diff.mark)}</span>
          <b>${diff.name}</b>
          <em>${diff.en}</em>
        </div>

        <div class="qd-body">
          <div class="qd-boss">
            <div class="qd-boss-emblem">
              <span class="qbe-ring r1"></span><span class="qbe-ring r2"></span>
              ${elMedallion(m.boss.element, 'qbe-medal')}
            </div>
            <div class="qd-boss-info">
              <span class="qd-boss-kicker"><i></i>${esc(m.boss.title)} · 讨伐目标</span>
              <h3>${esc(m.boss.name)}</h3>
              <div class="qd-boss-tags">
                ${elChip(m.boss.element, { label: `${bossEl.name}属性` })}
                ${elChip(m.boss.weakness, { label: `弱点 · ${weakEl.name}` })}
                <span class="qd-boss-lv">Lv.${m.boss.level}</span>
                <span class="qd-boss-type">${icon(m.typeIcon)}${esc(m.type)}</span>
              </div>
            </div>
          </div>

          <div class="qd-rule"><i></i><span>${icon('windrose')}</span><i></i></div>

          <section class="qd-block qd-objective">
            <h4><span>委托目标</span><em>OBJECTIVE</em></h4>
            <p>${esc(m.objective)}</p>
          </section>

          <section class="qd-block qd-rewards-block">
            <h4><span>可能获得的奖励</span><em>REWARDS</em><small>${m.rewards.length} ITEMS</small></h4>
            <div class="qd-rewards">${m.rewards.map(rewardItemMarkup).join('')}</div>
          </section>

          <section class="qd-block qd-power-block">
            <h4><span>战力评定</span><em>POWER CHECK</em></h4>
            <div class="qd-power-heads">
              <div class="qph current"><span>当前小队战力</span><b>${fmt(team)}</b></div>
              <div class="qph-vs">VS</div>
              <div class="qph rec"><span>推荐战力</span><b>${fmt(m.recommend)}</b></div>
            </div>
            <div class="qd-power-track">
              <div class="qpt-fill" style="width:${(cmp.ratio * 100).toFixed(1)}%"></div>
              <div class="qpt-marker" style="left:${(cmp.markerPos * 100).toFixed(1)}%"><i></i><span>推荐线</span></div>
            </div>
            <div class="qd-power-foot ${cmp.enough ? 'ok' : 'short'}">
              <span class="qpf-status">${icon(cmp.enough ? 'check' : 'warning')}${cmp.enough ? '战力充足' : '战力不足 · 建议强化'}</span>
              <span class="qpf-delta">${cmp.delta >= 0 ? '+' : '−'}${fmt(Math.abs(cmp.delta))}</span>
              <span class="qpf-note">${cmp.enough ? '可放心接取本次委托' : '仍可出发，但战斗将更加艰难'}</span>
            </div>
          </section>
        </div>

        <div class="qd-foot">
          <div class="qd-foot-note">
            <span class="qfn-line"></span>
            <span>确认委托后前往编队 · <b>${esc(names)}</b></span>
          </div>
          <button class="gbtn qd-depart" type="button" data-action="depart">
            <span>出 发</span>${icon('arrowRight')}
          </button>
        </div>
      </div>`;
  }

  function syncScreenState() {
    const m = currentQuest();
    if (screen) {
      screen.dataset.diff = ctx.state.quest.difficulty;
      screen.dataset.mission = m.id;
    }
  }

  function renderAll() {
    renderTabs();
    renderList();
    renderDossier();
    syncScreenState();
  }

  function applyState(diff, missionId) {
    ctx.state.quest.difficulty = diff;
    let m = MISSION_BY_ID[missionId];
    if (!m || m.difficulty !== diff) m = missionsOf(diff)[0];
    ctx.state.quest.selectedId = m.id;
    ctx.state.missionId = m.id;
    renderAll();
  }

  function setDifficulty(diff) {
    if (!DIFFICULTIES[diff]) return;
    const list = missionsOf(diff);
    applyState(diff, list[0].id);
  }

  function setMission(id) {
    const m = MISSION_BY_ID[id];
    if (!m) return;
    if (m.difficulty !== ctx.state.quest.difficulty) {
      applyState(m.difficulty, m.id);
    } else {
      ctx.state.quest.selectedId = m.id;
      ctx.state.missionId = m.id;
      renderAll();
    }
  }

  async function depart() {
    if (leaving || ctx.state.tour.playing) return;
    const m = currentQuest();
    leaving = true;
    ctx.state.missionId = m.id;
    await ctx.navigate('formation', { push: true });
  }

  function bind() {
    el.screen = q('.screen-quest', root);
    screen = el.screen;
    el.tabs = q('.diff-tabs', root);
    el.list = q('.mission-list', root);
    el.dossier = q('.quest-dossier', root);

    el.tabs.addEventListener('click', e => {
      const b = e.target.closest('.diff-tab');
      if (!b || ctx.state.tour.playing) return;
      setDifficulty(b.dataset.diff);
    });
    el.list.addEventListener('click', e => {
      const b = e.target.closest('.mission-row');
      if (!b || ctx.state.tour.playing) return;
      setMission(b.dataset.mission);
    });
    el.dossier.addEventListener('click', e => {
      if (e.target.closest('.qd-depart')) depart();
    });
    q('.back-btn', root)?.addEventListener('click', e => { e.preventDefault(); ctx.back(); });
  }

  function onKey(e) {
    if (e.repeat) return;
    if (ctx.state.tour.playing) return;
    if (e.key === 'Escape') { e.preventDefault(); ctx.back(); return; }
    const tag = (e.target?.tagName || '').toLowerCase();
    const onButton = tag === 'button' || e.target?.closest?.('button');
    if ((e.key === 'Enter' || e.key === ' ') && onButton) return; // let native click handle
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const idx = DIFF_ORDER.indexOf(ctx.state.quest.difficulty);
      const next = DIFF_ORDER[(idx + (e.key === 'ArrowRight' ? 1 : -1) + DIFF_ORDER.length) % DIFF_ORDER.length];
      setDifficulty(next);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const list = missionsOf(ctx.state.quest.difficulty);
      const idx = Math.max(0, list.findIndex(m => m.id === ctx.state.quest.selectedId));
      const next = list[(idx + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length];
      setMission(next.id);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      depart();
    }
  }

  function mount(rootEl) {
    root = rootEl;
    leaving = false; tourKey = '';
    if (!DIFFICULTIES[ctx.state.quest.difficulty]) ctx.state.quest.difficulty = DEMO_DIFFICULTY;
    const list = missionsOf(ctx.state.quest.difficulty);
    if (!list.some(m => m.id === ctx.state.quest.selectedId)) ctx.state.quest.selectedId = list[0].id;
    const team = teamPowerNow();
    root.innerHTML = `
      <section class="screen screen-quest">
        ${questBackdrop()}
        <header class="quest-header">
          <div class="qh-title">
            <div class="kicker">ASTRAL GUILD · QUEST COUNTER</div>
            <h1>委托柜台</h1>
            <p>在出发之前，挑选一份值得晨星号扬帆的委托。</p>
          </div>
          <div class="quest-team-badge">
            <div class="qtb-crest">${icon('windrose')}</div>
            <div class="qtb-meta">
              <span>当前小队战力</span>
              <b class="qtb-value">${fmt(team)}</b>
            </div>
            <div class="qtb-members"><em>${ctx.state.team.length}/4</em><span>晨星小队</span></div>
          </div>
        </header>
        <button class="back-btn quest-back" type="button">${icon('arrowLeft')}<span>返回剧情</span></button>

        <div class="quest-main">
          <section class="quest-board">
            <div class="diff-tabs" role="tablist" aria-label="任务难度"></div>
            <div class="mission-list-head">
              <span class="mlh-index">NO.</span>
              <span class="mlh-task">委托任务 / 类型 / 地点</span>
              <span class="mlh-power">推荐战力</span>
              <span class="mlh-reward">主要奖励</span>
            </div>
            <div class="mission-list"></div>
            <div class="mission-list-foot">
              <span><span class="keycap">←</span><span class="keycap">→</span> 切换难度</span>
              <i></i>
              <span><span class="keycap">↑</span><span class="keycap">↓</span> 选择委托</span>
              <i></i>
              <span><span class="keycap">Enter</span> 出发</span>
              <em>${icon('info')} 切换难度将自动展示该档位的委托</em>
            </div>
          </section>
          <aside class="quest-dossier" aria-live="polite"></aside>
        </div>
      </section>`;
    bind();
    renderAll();
  }

  function applyTour(t) {
    if (!screen) return;
    let diff, sel;
    if (t < QUEST_TOUR.switchHard) {
      diff = 'normal'; sel = missionsOf('normal')[0].id;
    } else if (t < QUEST_TOUR.switchExtreme) {
      diff = 'hard'; sel = missionsOf('hard')[0].id;
    } else if (t < QUEST_TOUR.selectDemo) {
      diff = 'extreme'; sel = missionsOf('extreme')[0].id;
    } else {
      diff = 'extreme'; sel = DEMO_MISSION_ID;
    }
    const key = diff + ':' + sel;
    if (key !== tourKey) {
      tourKey = key;
      applyState(diff, sel);
      const inner = q('.dossier-inner', el.dossier);
      if (inner) {
        inner.classList.remove('swap-in');
        void inner.offsetWidth;
        inner.classList.add('swap-in');
      }
    }
    const dep = q('.qd-depart', el.dossier);
    dep?.classList.toggle('hovered', t >= QUEST_TOUR.hoverDepart);
    screen.dataset.tourPhase = t < QUEST_TOUR.switchHard ? 'normal' : t < QUEST_TOUR.switchExtreme ? 'hard' : t < QUEST_TOUR.selectDemo ? 'extreme-list' : 'demo-selected';
  }

  function destroy() { root = null; el = {}; screen = null; }

  return { name: 'quest', mount, destroy, onKey, tick() {}, applyTour, setDifficulty, setMission, depart };
}