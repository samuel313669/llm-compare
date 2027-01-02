import {
  ELEMENTS, RARITY, WEAPONS, SKILLS, SIGILS, CHARACTERS, DIFFS, QUESTS, BOSS,
  GLOSSARY, STORY, CHAPTER, RESULT, SCREENS, partyPower, traitSummary, computeStats,
} from './data.js';
import { icon, elemIcon, weaponIcon, skillIcon, questIcon } from './icons.js';
import { drawBg } from './bg.js';

const stage = document.getElementById('stage');
const ui = document.getElementById('ui');
const fx = document.getElementById('fx');
const catalogEl = document.getElementById('catalog');
const cursorEl = document.getElementById('tour-cursor');
const bg = document.getElementById('bg');
const ctx = bg.getContext('2d');

const TOUR_DURATION = 90;
const PARTY0 = ['ailin', 'luoke', 'xiya', 'balduo'];

const clock = { t: 0, last: 0, exportMode: false, fps: 60 };
let hoverId = null;
let pressId = null;
let lastFrame = -1;
let tourOn = false;
let wipe = 0;
let dirty = true;
let rngState = 1;
function rand() {
  rngState = (rngState * 16807) % 2147483647;
  return (rngState - 1) / 2147483646;
}

const chars = structuredClone(CHARACTERS);

const S = {
  screen: 'title',
  stack: [],
  screenT: 0,
  titlePhase: 'logo',
  menuIndex: 0,
  settings: false,
  vol: 0.7,
  story: freshStory(),
  questDiff: 'extreme',
  questId: 'furnace',
  slots: [...PARTY0],
  pickSlot: null,
  detailId: null,
  skillPick: null,
  sigilPick: null,
  preview: null,
  battle: null,
  result: freshResult(),
  glossary: null,
};

function freshStory() {
  return { chapter: true, line: 0, shown: 0, auto: false, fast: false, wait: 0 };
}
function freshResult() {
  return { skip: false, phaseT: 0 };
}
function freshBattle() {
  const partyIds = S.slots.filter(Boolean);
  const ids = partyIds.length === 4 ? partyIds : PARTY0;
  return {
    phase: 'intro',
    phaseT: 0,
    elapsed: 0,
    auto: true,
    idle: 0,
    bossLayer: 8,
    bossHp: 1,
    mode: 8,
    modeState: 'normal',
    link: 18,
    linkTime: false,
    linkLeft: 0,
    party: ids.map((id) => ({
      id, hp: 1, burst: id === 'ailin' ? 0.42 : 0.28,
      cds: [0, 0, 0, 0],
    })),
    dmgs: [],
    banner: null,
    chain: null,
    cut: null,
    victory: false,
  };
}

function fit() {
  const s = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
  stage.style.transform = `translate(-50%, -50%) scale(${s})`;
}
window.addEventListener('resize', fit);
fit();

function now() { return clock.t; }

function go(screen, push = true) {
  dirty = true;
  if (push && S.screen && S.screen !== screen) S.stack.push(S.screen);
  S.screen = screen;
  S.screenT = 0;
  S.glossary = null;
  wipe = 0.45;
  if (screen === 'story') S.story = freshStory();
  if (screen === 'battle' || screen === 'burst') {
    rngState = 1;
    S.battle = freshBattle();
    if (screen === 'burst') {
      S.battle.phase = 'chain';
      S.battle.phaseT = 0;
      S.battle.elapsed = 24;
      S.battle.linkTime = true;
      S.battle.modeState = 'overload';
      S.battle.mode = 70;
      S.battle.bossLayer = 3;
      S.battle.party.forEach((p) => { p.burst = 1; });
      startChain(S.battle);
    }
  }
  if (screen === 'result') S.result = freshResult();
  if (screen === 'title') { S.titlePhase = 'logo'; S.settings = false; S.menuIndex = 0; }
  if (screen === 'quest') { S.questDiff = 'extreme'; S.questId = 'furnace'; }
  if (screen === 'party') { S.pickSlot = null; S.detailId = null; S.skillPick = null; S.sigilPick = null; S.preview = null; }
}

function back() {
  if (S.settings) { S.settings = false; return; }
  if (S.detailId) { S.detailId = null; S.skillPick = null; S.sigilPick = null; S.preview = null; return; }
  if (S.pickSlot != null) { S.pickSlot = null; return; }
  if (S.glossary) { S.glossary = null; return; }
  const prev = S.stack.pop();
  if (prev) go(prev, false);
  else if (S.screen !== 'title') go('title', false);
}

function questsOf(diff) { return QUESTS.filter((q) => q.diff === diff); }
function currentQuest() { return QUESTS.find((q) => q.id === S.questId) || QUESTS.find((q) => q.diff === S.questDiff); }

function hoverClass(id) {
  return `${hoverId === id ? ' is-hover' : ''}${pressId === id ? ' is-press' : ''}`;
}

function markTerms(text) {
  let out = text;
  const keys = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length);
  for (const k of keys) out = out.split(k).join(`<span class="term" data-act="term" data-term="${k}">${k}</span>`);
  return out;
}

function renderCatalog() {
  catalogEl.classList.toggle('hidden', clock.exportMode);
  catalogEl.innerHTML = SCREENS.map((s) =>
    `<button class="cat-btn${S.screen === s.id ? ' is-on' : ''}${hoverClass('cat-' + s.id)}" data-act="catalog" data-id="${s.id}" data-hid="cat-${s.id}">${s.name}</button>`
  ).join('');
}

function renderTitle() {
  const enter = Math.min(1, S.screenT / 1.4);
  const logoY = (1 - enter) * 40;
  const logoOp = enter;
  let html = `<div class="screen-title">`;
  html += `<div class="logo-wrap" style="opacity:${logoOp};transform:translateX(-50%) translateY(${logoY}px)">
    <div class="logo-crest">${icon('ship')}</div>
    <div class="game-logo">浮空群岛传说</div>
    <div class="game-sub">LEGEND OF THE FLOATING ISLES</div>
    <div class="logo-rule"></div>
  </div>`;
  if (S.titlePhase === 'press' || (S.titlePhase === 'logo' && S.screenT > 2.2)) {
    if (S.titlePhase === 'logo' && S.screenT > 2.2) S.titlePhase = 'press';
    const blink = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(S.screenT * 3));
    html += `<div class="press-any" data-act="press-any" style="opacity:${blink}">按任意键开始</div>`;
  }
  if (S.titlePhase === 'menu') {
    const items = [
      { id: 'continue', name: '继续游戏' },
      { id: 'new', name: '新游戏' },
      { id: 'settings', name: '设置' },
    ];
    html += `<div class="title-menu">${items.map((it, i) =>
      `<button class="menu-item${S.menuIndex === i ? ' is-selected' : ''}${hoverClass('menu-' + i)}" data-act="menu" data-i="${i}" data-hid="menu-${i}" data-tour="${it.id}">${it.name}</button>`
    ).join('')}</div>`;
  }
  if (S.settings) {
    html += `<div class="settings-layer" data-act="close-settings">
      <div class="panel settings-box chamfer" data-act="noop">
        <h2>设置</h2>
        <div class="set-row"><span>主音量</span><div class="set-track" data-act="vol"><div class="set-fill" style="width:${S.vol * 100}%"></div><div class="set-knob" style="left:calc(${S.vol * 100}% - 9px)"></div></div></div>
        <div class="set-row"><span>画面震动</span><span>开</span></div>
        <div class="set-row"><span>战斗提示</span><span>开</span></div>
        <div style="margin-top:22px;text-align:center"><button class="btn ghost${hoverClass('set-back')}" data-act="close-settings" data-hid="set-back">返回</button></div>
      </div>
    </div>`;
  }
  html += `</div>`;
  return html;
}

function renderStory() {
  const st = S.story;
  let html = `<div class="screen-story">`;
  html += `<button class="back-key${hoverClass('back')}" data-act="back" data-hid="back">${icon('back')} 返回</button>`;
  if (st.chapter) {
    const a = Math.min(1, S.screenT / 0.6);
    html += `<div class="chapter-card" style="opacity:${a}">
      <div class="chapter-no">${CHAPTER.no}</div>
      <div class="chapter-name">${CHAPTER.name}</div>
      <div class="chapter-en">${CHAPTER.en}</div>
    </div>`;
  } else {
    const line = STORY[st.line] || STORY[STORY.length - 1];
    const shown = line.text.slice(0, st.shown);
    html += `<div class="panel dialogue chamfer">
      <div class="portrait-mini">${(CHARACTERS[Object.keys(CHARACTERS).find((k) => CHARACTERS[k].name === line.speaker)] || {}).portrait || line.speaker[0]}</div>
      <div class="speaker-plate">${line.speaker}</div>
      <div class="dlg-text" data-act="story-advance">${markTerms(shown)}${st.shown < line.text.length ? '▍' : ''}</div>
      <div class="dlg-tools">
        <button class="tool-btn${st.auto ? ' is-on' : ''}${hoverClass('auto')}" data-act="story-auto" data-hid="auto" data-tour="auto">${icon('auto')} 自动</button>
        <button class="tool-btn${st.fast ? ' is-on' : ''}${hoverClass('fast')}" data-act="story-fast" data-hid="fast" data-tour="fast">${icon('skip')} 快进</button>
      </div>
    </div>`;
  }
  if (S.glossary) {
    html += `<div class="glossary-pop panel" style="left:${S.glossary.x}px;top:${S.glossary.y}px">
      <h4>${S.glossary.term}</h4><p>${GLOSSARY[S.glossary.term]}</p>
    </div>`;
  }
  html += `</div>`;
  return html;
}

function renderQuest() {
  const list = questsOf(S.questDiff);
  const q = currentQuest();
  const rec = q.rec;
  const pow = partyPower(S.slots);
  let html = `<div class="screen-quest">`;
  html += `<button class="back-key${hoverClass('back')}" data-act="back" data-hid="back">${icon('back')} 返回</button>`;
  html += `<div class="page-head"><div class="kicker">QUEST COUNTER</div><h1 class="h-title">任务柜台</h1></div>`;
  html += `<div class="ship-tag">${icon('ship')} 晨星号 · 空行者公会</div>`;
  html += `<div class="diff-col">${DIFFS.map((d) =>
    `<button class="diff-plaque chamfer-sm${S.questDiff === d.id ? ' is-selected' : ''}${hoverClass('diff-' + d.id)}" data-act="diff" data-id="${d.id}" data-hid="diff-${d.id}" data-tour="diff-${d.id}"><span>${d.name}</span><small>${d.en}</small></button>`
  ).join('')}</div>`;
  html += `<div class="quest-list">${list.map((item) =>
    `<button class="quest-banner chamfer-sm${S.questId === item.id ? ' is-selected' : ''}${hoverClass('q-' + item.id)}" data-act="quest" data-id="${item.id}" data-hid="q-${item.id}" data-tour="quest-${item.id}">
      <div>${questIcon(item.typeId)}</div>
      <div><h3>${item.name}</h3><div class="quest-meta"><span>${item.type}</span><span>${item.place}</span><span>推荐 ${item.rec}</span></div></div>
      <div class="quest-reward">${item.reward}</div>
    </button>`
  ).join('')}</div>`;
  html += `<div class="panel quest-detail chamfer">
    <div class="kicker">${DIFFS.find((d) => d.id === q.diff).name} · ${q.type}</div>
    <h2>${q.name}</h2>
    <div class="detail-block"><h4>目标说明</h4><p>${q.goal}</p></div>
    <div class="detail-block"><h4>地点</h4><p>${q.place}</p></div>
    <div class="detail-block"><h4>首领</h4><div class="boss-line">${elemIcon(q.bossElem)} ${q.boss} · ${ELEMENTS[q.bossElem].name}属性</div></div>
    <div class="detail-block"><h4>可能获得的奖励</h4><div class="reward-row">${q.rewards.map((r) =>
      `<div class="reward-chip rarity-${r.rarity}">${icon(r.rarity === 'gold' ? 'crystal' : r.rarity === 'silver' ? 'ore' : 'potion')} ${r.name} · ${RARITY[r.rarity].name}</div>`
    ).join('')}</div></div>
  </div>`;
  html += `<div class="panel power-bar chamfer">
    <div class="power-cmp">
      <div>推荐战力 <b>${rec}</b></div>
      <div>当前队伍 <b class="${pow >= rec ? 'power-ok' : 'power-low'}">${pow}</b></div>
    </div>
    <button class="btn${hoverClass('depart')}" data-act="depart" data-hid="depart" data-tour="depart">出发</button>
  </div></div>`;
  return html;
}

function renderParty() {
  const rec = currentQuest().rec;
  const pow = partyPower(S.slots);
  let html = `<div class="screen-party">`;
  html += `<button class="back-key${hoverClass('back')}" data-act="back" data-hid="back">${icon('back')} 返回</button>`;
  html += `<div class="page-head"><div class="kicker">PARTY & GROWTH</div><h1 class="h-title">编队与养成</h1></div>`;
  html += `<div class="ship-tag">${icon('ship')} 出击任务 · ${currentQuest().name}</div>`;
  html += `<div class="crew-row">${S.slots.map((id, i) => {
    const c = chars[id];
    return `<div class="crew-slot chamfer${i === 0 ? ' pilot' : ''}${S.pickSlot === i ? ' is-selected' : ''}${hoverClass('slot-' + i)}" data-act="slot" data-i="${i}" data-hid="slot-${i}" data-tour="slot-${i}">
      <div class="slot-no">编队 ${i + 1}</div>
      <div class="crew-name">${c.name}</div>
      <div class="crew-tags">${elemIcon(c.elem)} ${ELEMENTS[c.elem].name} ${weaponIcon(c.weapon)} ${WEAPONS[c.weapon].name}</div>
      <div class="crew-stat"><span>Lv.${c.lv}</span><b>${c.power}</b></div>
      <div style="margin-top:16px"><button class="btn ghost${hoverClass('detail-' + id)}" data-act="detail" data-id="${id}" data-hid="detail-${id}" data-tour="detail-${id}">养成</button></div>
    </div>`;
  }).join('')}</div>`;
  html += `<div class="roster">${Object.values(chars).map((c) =>
    `<button class="roster-card chamfer-sm${S.slots.includes(c.id) ? ' is-in' : ''}${hoverClass('ros-' + c.id)}" data-act="roster" data-id="${c.id}" data-hid="ros-${c.id}" data-tour="ros-${c.id}">
      <h3>${c.name}</h3>
      <div class="crew-tags">${elemIcon(c.elem)} ${WEAPONS[c.weapon].name}</div>
      <div class="crew-stat"><span>Lv.${c.lv}</span><b>${c.power}</b></div>
    </button>`
  ).join('')}</div>`;
  html += `<div class="panel party-foot chamfer">
    <div class="power-cmp">
      <div>队伍总战力 <b class="${pow >= rec ? 'power-ok' : 'power-low'}">${pow}</b></div>
      <div>推荐战力 <b>${rec}</b></div>
    </div>
    <button class="btn${hoverClass('sortie')}" data-act="sortie" data-hid="sortie" data-tour="sortie">出击</button>
  </div>`;
  if (S.detailId) html += renderSheet();
  html += `</div>`;
  return html;
}

function previewStats(c) {
  const cur = computeStats(c);
  if (!S.preview) return { cur, next: cur };
  const clone = structuredClone(c);
  if (S.preview.kind === 'skill') clone.skills[S.preview.slot] = S.preview.id;
  if (S.preview.kind === 'sigil') clone.sigils[S.preview.slot] = S.preview.id;
  return { cur, next: computeStats(clone) };
}

function statDelta(label, a, b) {
  const d = b - a;
  const cls = d > 0 ? 'stat-up' : d < 0 ? 'stat-down' : '';
  const extra = d === 0 ? '' : ` <span class="${cls}">${d > 0 ? '+' : ''}${d}</span>`;
  return `<div class="stat-line"><span>${label}</span><b>${b}${extra}</b></div>`;
}

function renderSheet() {
  const c = chars[S.detailId];
  const { cur, next } = previewStats(c);
  const traits = traitSummary(S.preview?.kind === 'sigil'
    ? c.sigils.map((id, i) => (i === S.preview.slot ? S.preview.id : id))
    : c.sigils);
  let html = `<div class="panel char-sheet chamfer">`;
  html += `<div class="sheet-id">
    <div class="kicker">CHARACTER</div>
    <h2>${c.name}</h2>
    <div class="crew-tags">${elemIcon(c.elem)} ${ELEMENTS[c.elem].name} · ${WEAPONS[c.weapon].name}</div>
    <div class="stat-line"><span>等级</span><b>Lv.${c.lv}</b></div>
    <div class="bar hp" style="height:10px;margin:8px 0 16px"><i style="width:${c.exp * 100}%"></i></div>
    ${statDelta('生命', cur.hp, next.hp)}
    ${statDelta('攻击', cur.atk, next.atk)}
    ${statDelta('暴击', cur.crit, next.crit)}
    ${statDelta('防御', cur.def, next.def)}
    ${statDelta('冷却缩减', cur.cdr, next.cdr)}
    ${statDelta('奥义充能', cur.burst, next.burst)}
    <div class="detail-block"><h4>武器</h4><p>${c.weaponName}<br>Lv.${c.weaponLv} · ${ELEMENTS[c.weaponElem].name}属性</p></div>
    <button class="btn ghost${hoverClass('sheet-close')}" data-act="sheet-close" data-hid="sheet-close">关闭</button>
  </div>`;
  html += `<div>
    <div class="kicker">SKILLS</div>
    <div class="skill-slots">${c.skills.map((sid, i) => {
      const sk = SKILLS[sid];
      return `<button class="skill-slot${S.skillPick === i ? ' is-selected' : ''}${hoverClass('sk-' + i)}" data-act="skill-slot" data-i="${i}" data-hid="sk-${i}" data-tour="skill-${i}">
        ${skillIcon(sid)}<div><b>${sk.name}</b><p>${sk.desc}</p></div><span>CD ${sk.cd}s</span>
      </button>`;
    }).join('')}</div>
    ${S.skillPick != null ? `<div class="pick-list" style="margin-top:12px">${c.skillPool.map((sid) => {
      const sk = SKILLS[sid];
      return `<button class="pick-item${hoverClass('spk-' + sid)}" data-act="skill-pick" data-id="${sid}" data-hid="spk-${sid}" data-tour="skillpick-${sid}"><b>${sk.name}</b> · CD ${sk.cd}s<p>${sk.desc}</p></button>`;
    }).join('')}</div>` : ''}
  </div>`;
  html += `<div>
    <div class="kicker">SIGILS</div>
    <div class="sigil-slots">${c.sigils.map((gid, i) => {
      const g = SIGILS[gid];
      return `<button class="sigil-slot${S.sigilPick === i ? ' is-selected' : ''}${hoverClass('sg-' + i)}" data-act="sigil-slot" data-i="${i}" data-hid="sg-${i}" data-tour="sigil-${i}">
        ${icon('sigil')}<div><b>${g.trait}</b><p>等级 ${g.lv}</p></div><span>+${g.val}</span>
      </button>`;
    }).join('')}</div>
    ${S.sigilPick != null ? `<div class="pick-list" style="margin-top:12px">${c.sigilPool.map((gid) => {
      const g = SIGILS[gid];
      return `<button class="pick-item${hoverClass('gpk-' + gid)}" data-act="sigil-pick" data-id="${gid}" data-hid="gpk-${gid}" data-tour="sigilpick-${gid}"><b>${g.trait}</b> Lv.${g.lv}</button>`;
    }).join('')}</div>` : ''}
    <div class="trait-sum"><div class="kicker" style="margin:12px 0 6px">特性汇总</div>
      ${traits.map((t) => `<div><span>${t.trait}</span><b>总等级 ${t.lv}</b></div>`).join('')}
    </div>
  </div></div>`;
  return html;
}

function renderBattle() {
  const b = S.battle;
  if (!b) return '';
  const weak = ELEMENTS[BOSS.weak];
  let html = `<div class="screen-battle">`;
  html += `<div class="boss-hud">
    <div class="boss-name">${BOSS.name}</div>
    <div class="boss-sub"><span>Lv.${BOSS.lv}</span><span>${elemIcon(BOSS.elem)} ${ELEMENTS[BOSS.elem].name}</span><span>弱点 ${elemIcon(BOSS.weak)} ${weak.name}</span></div>
    <div class="hp-layers">${Array.from({ length: BOSS.layers }, (_, i) => {
      const idx = BOSS.layers - 1 - i;
      let fill = 0;
      if (idx < b.bossLayer - 1) fill = 1;
      else if (idx === b.bossLayer - 1) fill = b.bossHp;
      return `<div class="hp-layer"><i style="width:${fill * 100}%"></i></div>`;
    }).join('')}</div>
    <div class="layer-count">剩余层数 ${b.bossLayer} / ${BOSS.layers}</div>
    <div class="mode-wrap">
      <div class="mode-label"><span>${b.modeState === 'break' ? '破防' : b.modeState === 'overload' ? '超载' : '模式槽'}</span><span>${Math.round(b.mode)}%</span></div>
      <div class="mode-bar${b.modeState === 'break' ? ' break' : ''}"><i style="width:${b.mode}%"></i></div>
    </div>
  </div>`;
  html += `<div class="lock-reticle" title="锁定"></div>`;
  if (b.linkTime) {
    html += `<div class="buff-row"><div class="buff-chip">连携时刻 · 全队强化</div><div class="buff-chip">敌方动作减缓</div></div>`;
  }
  html += `<div class="party-hud">${b.party.map((p, i) => {
    const c = chars[p.id];
    return `<div class="mate${i === 0 ? ' pilot' : ''}">
      <div>
        <div class="mate-top">${elemIcon(c.elem)}<span class="mate-name">${c.name}</span><span>Lv.${c.lv}</span></div>
        <div class="bar hp"><i style="width:${p.hp * 100}%"></i></div>
        <div class="bar burst${p.burst >= 1 ? ' full' : ''}"><i style="width:${Math.min(1, p.burst) * 100}%"></i></div>
        ${p.burst >= 1 ? '<div class="burst-ready">奥义就绪</div>' : ''}
      </div>
      <div style="text-align:right;color:var(--ink-dim);font-size:13px">HP ${Math.round(p.hp * c.hp)}<br>奥义 ${Math.round(p.burst * 100)}%</div>
    </div>`;
  }).join('')}</div>`;
  html += `<div class="link-hud${b.linkTime ? ' on' : ''}">
    <div class="kicker">CHAIN LINK</div>
    <div class="pct">${b.linkTime ? '连携时刻' : '连携值'} ${Math.round(b.link)}%</div>
    <div class="link-bar"><i style="width:${b.link}%"></i></div>
  </div>`;
  const pilot = chars[b.party[0].id];
  html += `<div class="skill-bar">${pilot.skills.map((sid, i) => {
    const sk = SKILLS[sid];
    const cd = b.party[0].cds[i];
    return `<button class="skill-btn chamfer-sm${cd <= 0 ? ' ready' : ''}${hoverClass('skl-' + i)}" data-act="skill" data-i="${i}" data-hid="skl-${i}" data-tour="battle-skill-${i}">
      <span class="key">${i + 1}</span>${skillIcon(sid)}<span>${sk.name}</span>
      ${cd > 0 ? `<div class="cdmask">${cd.toFixed(1)}</div>` : ''}
    </button>`;
  }).join('')}
    <button class="skill-btn burst-btn chamfer-sm${b.party[0].burst >= 1 ? ' full' : ''}${hoverClass('burst')}" data-act="burst" data-hid="burst" data-tour="battle-burst">
      <span class="key">R</span>${icon('burst')}<span>奥义</span>
    </button>
  </div>`;
  if (b.phase === 'intro') {
    html += `<div class="intro-boss"><div class="title">${BOSS.title}</div><h2>${BOSS.name}</h2><p>Lv.${BOSS.lv} · 火属性天渊兽</p></div>`;
  }
  if (b.banner) {
    html += `<div class="banner-fx ${b.banner.kind}"><h2>${b.banner.title}</h2><p>${b.banner.sub || ''}</p></div>`;
  }
  if (b.cut) html += renderBurstCut(b);
  html += `</div>`;
  return html;
}

function renderBurstCut(b) {
  const cut = b.cut;
  if (!cut) return '';
  if (cut.kind === 'single' || cut.kind === 'chain') {
    const c = chars[cut.id];
    return `<div class="burst-cut">
      <div class="who">${c.name} 释放奥义</div>
      <div class="elem-line">${elemIcon(c.elem)} ${ELEMENTS[c.elem].name}属性</div>
      <h2>${c.burstName}</h2>
      ${cut.chainN ? `<div class="chain-num">CHAIN ${cut.chainN}</div>` : ''}
    </div>`;
  }
  if (cut.kind === 'full') {
    return `<div class="burst-cut">
      <div class="full-chain">全员连锁</div>
      <div class="elem-line">${elemIcon('wind')} 风属性终结技</div>
      <h2>天穹终焉·翠岚</h2>
    </div>`;
  }
  if (cut.kind === 'total') {
    return `<div class="burst-cut"><div class="full-chain">连锁奥义</div><div class="chain-total">总伤害 ${cut.total.toLocaleString()}</div></div>`;
  }
  return '';
}

function renderResult() {
  const r = S.result;
  const t = r.skip ? 99 : r.phaseT;
  const showRank = t > 0.8;
  const showContrib = t > 1.8;
  const showExp = t > 3.2;
  const chestN = t > 8.5 ? 3 : t > 6.6 ? 2 : t > 4.8 ? 1 : 0;
  let html = `<div class="screen-result">`;
  html += `<div class="result-hero"><div class="kicker">QUEST CLEAR</div><h1>任务完成</h1><div class="time">通关时间 ${RESULT.time}</div></div>`;
  if (showRank) html += `<div class="rank-seal">${RESULT.rank}</div>`;
  if (showContrib) {
    html += `<div class="contrib">${RESULT.contrib.map((row) => {
      const c = chars[row.id];
      return `<div class="contrib-row">
        <div>${c.name} ${row.id === RESULT.mvp ? '<span class="mvp-tag">MVP</span>' : ''}</div>
        <div class="bar hp"><i style="width:${(row.dmg / 428600) * 100}%"></i></div>
        <div>${row.dmg.toLocaleString()}</div>
        <div>连携 ${row.link}</div>
      </div>`;
    }).join('')}</div>`;
  }
  if (showExp) {
    html += `<div class="exp-col"><div class="kicker">EXPERIENCE</div>${RESULT.exp.map((e) => {
      const p = Math.min(1, (t - 3.2) / 1.6);
      return `<div class="exp-row"><div>${chars[e.id].name}　Lv.${e.from} → Lv.${e.to}　+${e.gain}</div><div class="bar"><i style="width:${p * 100}%"></i></div></div>`;
    }).join('')}</div>`;
  }
  html += `<div class="chest-row">${RESULT.chests.map((ch, i) => {
    const open = chestN > i;
    return `<div class="chest rarity-${ch.rarity}">
      <div class="chest-box">${icon('chest')}</div>
      <div>${RARITY[ch.rarity].name}宝箱</div>
      <div class="loot">${open ? ch.items.map((it) => `<div class="rarity-${it.rarity}">${it.name} · ${RARITY[it.rarity].name}</div>`).join('') : '未开启'}</div>
    </div>`;
  }).join('')}</div>`;
  html += `<div class="result-foot">
    <button class="btn${hoverClass('retry')}" data-act="retry" data-hid="retry" data-tour="retry">再来一次</button>
    <button class="btn ghost${hoverClass('res-back')}" data-act="res-back" data-hid="res-back" data-tour="res-back">返回</button>
  </div>`;
  html += `<div class="skip-hint">按任意键跳过演出</div></div>`;
  return html;
}

function renderFx() {
  const b = S.battle;
  if (!b || (S.screen !== 'battle' && S.screen !== 'burst') || b.cut) { fx.innerHTML = ''; return; }
  fx.innerHTML = b.dmgs.map((d) => {
    const age = clock.t - d.born;
    const y = d.y - age * 50;
    const op = Math.max(0, 1 - age / 1.1);
    return `<div class="dmg ${d.kind}" style="left:${d.x}px;top:${y}px;opacity:${op}">${d.tag ? `<span class="tag">${d.tag}</span>` : ''}${d.val}</div>`;
  }).join('');
}

function render() {
  drawBg(ctx, clock.t, S.screen);
  let html = '';
  if (S.screen === 'title') html = renderTitle();
  else if (S.screen === 'story') html = renderStory();
  else if (S.screen === 'quest') html = renderQuest();
  else if (S.screen === 'party') html = renderParty();
  else if (S.screen === 'battle' || S.screen === 'burst') html = renderBattle();
  else if (S.screen === 'result') html = renderResult();
  if (wipe > 0) html += `<div class="wipe" style="opacity:${wipe / 0.45}"></div>`;
  ui.innerHTML = html;
  renderFx();
  renderCatalog();
  dirty = false;
}

function tickVisuals() {
  drawBg(ctx, clock.t, S.screen);
  const wipeEl = ui.querySelector('.wipe');
  if (wipeEl) {
    if (wipe <= 0) wipeEl.remove();
    else wipeEl.style.opacity = String(wipe / 0.45);
  }
  if (S.screen === 'title') {
    const wrap = ui.querySelector('.logo-wrap');
    if (wrap) {
      const enter = Math.min(1, S.screenT / 1.4);
      wrap.style.opacity = String(enter);
      wrap.style.transform = `translateX(-50%) translateY(${(1 - enter) * 40}px)`;
    }
    const press = ui.querySelector('.press-any');
    if (press) press.style.opacity = String(0.45 + 0.55 * (0.5 + 0.5 * Math.sin(S.screenT * 3)));
  }
  if (S.screen === 'story' && !S.story.chapter) {
    const line = STORY[S.story.line];
    const dlg = ui.querySelector('.dlg-text');
    if (line && dlg && dlg.dataset.shown !== String(S.story.shown)) {
      const shown = line.text.slice(0, S.story.shown);
      dlg.innerHTML = markTerms(shown) + (S.story.shown < line.text.length ? '▍' : '');
      dlg.dataset.shown = String(S.story.shown);
    }
  }
  if (S.screen === 'story' && S.story.chapter) {
    const card = ui.querySelector('.chapter-card');
    if (card) card.style.opacity = String(Math.min(1, S.screenT / 0.6));
  }
  if ((S.screen === 'battle' || S.screen === 'burst') && S.battle) {
    const b = S.battle;
    ui.querySelectorAll('.hp-layer i').forEach((el, i) => {
      const idx = BOSS.layers - 1 - i;
      let fill = 0;
      if (idx < b.bossLayer - 1) fill = 1;
      else if (idx === b.bossLayer - 1) fill = b.bossHp;
      el.style.width = `${fill * 100}%`;
    });
    const layerCount = ui.querySelector('.layer-count');
    if (layerCount) layerCount.textContent = `剩余层数 ${b.bossLayer} / ${BOSS.layers}`;
    const modeFill = ui.querySelector('.mode-bar i');
    if (modeFill) modeFill.style.width = `${b.mode}%`;
    const modeLab = ui.querySelector('.mode-label span:last-child');
    if (modeLab) modeLab.textContent = `${Math.round(b.mode)}%`;
    ui.querySelectorAll('.mate').forEach((el, i) => {
      const p = b.party[i];
      if (!p) return;
      const hp = el.querySelector('.bar.hp i');
      const bu = el.querySelector('.bar.burst i');
      if (hp) hp.style.width = `${p.hp * 100}%`;
      if (bu) bu.style.width = `${Math.min(1, p.burst) * 100}%`;
    });
    const linkPct = ui.querySelector('.link-hud .pct');
    const linkFill = ui.querySelector('.link-bar i');
    if (linkPct) linkPct.textContent = `${b.linkTime ? '连携时刻' : '连携值'} ${Math.round(b.link)}%`;
    if (linkFill) linkFill.style.width = `${b.link}%`;
    ui.querySelectorAll('.skill-btn[data-act="skill"]').forEach((btn, i) => {
      const cd = b.party[0].cds[i];
      let mask = btn.querySelector('.cdmask');
      if (cd > 0) {
        btn.classList.remove('ready');
        if (!mask) {
          mask = document.createElement('div');
          mask.className = 'cdmask';
          btn.appendChild(mask);
        }
        mask.textContent = cd.toFixed(1);
      } else {
        btn.classList.add('ready');
        if (mask) mask.remove();
      }
    });
    const burstBtn = ui.querySelector('.burst-btn');
    if (burstBtn) burstBtn.classList.toggle('full', b.party[0].burst >= 1);
  }
  if (S.screen === 'result') {
    const t = S.result.skip ? 99 : S.result.phaseT;
    ui.querySelectorAll('.exp-row .bar i').forEach((el) => {
      el.style.width = `${Math.min(1, Math.max(0, (t - 3.2) / 1.6)) * 100}%`;
    });
  }
  renderFx();
}

function spawnDmg(b, kind, val, tag) {
  b.dmgs.push({
    kind, val, tag,
    x: 860 + rand() * 200,
    y: 430 + rand() * 80,
    born: clock.t,
  });
}

function hurtBoss(b, amount, weak) {
  let left = amount;
  while (left > 0 && b.bossLayer > 0) {
    if (b.bossHp > left) { b.bossHp -= left; left = 0; }
    else { left -= b.bossHp; b.bossLayer -= 1; b.bossHp = 1; }
  }
  if (b.bossLayer <= 0) { b.bossLayer = 0; b.bossHp = 0; }
  if (b.modeState === 'normal') b.mode = Math.min(100, b.mode + amount * 80);
  else if (b.modeState === 'overload') b.mode = Math.max(0, b.mode - amount * 90);
}

function startChain(b) {
  b.phase = 'chain';
  b.phaseT = 0;
  b.chain = { step: 0, total: 0 };
  b.cut = { kind: 'chain', id: b.party[0].id, chainN: 1 };
  b.party[0].burst = 0;
}

function updateBattle(dt) {
  const b = S.battle;
  if (!b) return;
  if (b.victory) {
    b.phaseT += dt;
    if (b.phaseT > 1.8) go('result');
    return;
  }
  b.elapsed += dt;
  b.phaseT += dt;
  b.idle += dt;
  b.dmgs = b.dmgs.filter((d) => clock.t - d.born < 1.15);
  b.party.forEach((p) => { p.cds = p.cds.map((c) => Math.max(0, c - dt)); });

  if (b.phase === 'intro' && b.phaseT > 2.4) {
    b.phase = 'combat'; b.phaseT = 0;
  }

  if (b.phase === 'combat' || b.phase === 'link' || b.phase === 'overload' || b.phase === 'break') {
    if (b.auto && Math.floor(b.phaseT * 2.2) !== Math.floor((b.phaseT - dt) * 2.2)) {
      const crit = rand() > 0.72;
      const weak = rand() > 0.78;
      const val = 1800 + Math.floor(rand() * 2200) + (crit ? 1600 : 0) + (weak ? 900 : 0);
      spawnDmg(b, weak ? 'weak' : crit ? 'crit' : 'normal', val, weak ? '弱点' : crit ? '暴击' : '');
      hurtBoss(b, 0.045 + (crit ? 0.02 : 0));
      b.link = Math.min(100, b.link + 5.4);
      b.party.forEach((p) => { p.burst = Math.min(1, p.burst + 0.035); p.hp = Math.max(0.35, p.hp - 0.008); });
    }
  }

  if (b.phase === 'combat' && b.link >= 100) {
    b.phase = 'link'; b.phaseT = 0; b.linkTime = true; b.linkLeft = 8;
    b.banner = { kind: 'link', title: '连携时刻', sub: '全队强化 · 敌人动作减缓' };
  }
  if (b.phase === 'link') {
    b.link = Math.max(0, b.link - dt * 12);
    if (b.phaseT > 1.6) b.banner = null;
    if (b.phaseT > 4.4) {
      b.phase = 'overload'; b.phaseT = 0; b.modeState = 'overload'; b.mode = 100;
      b.banner = { kind: 'overload', title: '超载', sub: '焰冠龙变得更加凶猛' };
    }
  }
  if (b.phase === 'overload') {
    if (b.phaseT > 1.8) b.banner = null;
    if (b.auto && b.phaseT > 3.4) {
      b.party.forEach((p) => { p.burst = 1; });
      startChain(b);
    }
  }
  if (b.phase === 'chain') updateChain(b, dt);
  if (b.phase === 'break') {
    b.mode = Math.max(0, 100 - b.phaseT * 40);
    if (b.phaseT > 1.6) b.banner = null;
    if (b.phaseT > 2.6) {
      b.bossLayer = 0; b.bossHp = 0;
      b.phase = 'victory'; b.victory = true; b.phaseT = 0;
      b.banner = { kind: 'link', title: '讨伐成功', sub: BOSS.name };
    }
  }
}

function updateChain(b, dt) {
  const seq = [
    { t: 0.0, kind: 'chain', id: b.party[0].id, n: 1 },
    { t: 1.6, kind: 'chain', id: b.party[1].id, n: 2 },
    { t: 3.2, kind: 'chain', id: b.party[2].id, n: 3 },
    { t: 4.8, kind: 'chain', id: b.party[3].id, n: 4 },
    { t: 6.4, kind: 'full' },
    { t: 8.4, kind: 'total' },
    { t: 10.2, kind: 'end' },
  ];
  const step = seq.filter((s) => b.phaseT >= s.t).pop();
  if (!step) return;
  if (step.kind === 'chain') {
    b.cut = { kind: 'chain', id: step.id, chainN: step.n };
    b.party.forEach((p) => { if (p.id === step.id) p.burst = 0; });
    if (b.chain.step !== step.n) {
      b.chain.step = step.n;
      const dmg = 28000 + step.n * 9000;
      b.chain.total += dmg;
      spawnDmg(b, 'crit', dmg, '奥义');
      hurtBoss(b, 0.12);
    }
  } else if (step.kind === 'full') {
    b.cut = { kind: 'full' };
    if (b.chain.step !== 5) {
      b.chain.step = 5;
      b.chain.total += 126000;
      spawnDmg(b, 'weak', 126000, '终结技');
      hurtBoss(b, 0.35);
    }
  } else if (step.kind === 'total') {
    b.cut = { kind: 'total', total: b.chain.total };
  } else if (step.kind === 'end') {
    b.cut = null;
    b.phase = 'break'; b.phaseT = 0;
    b.modeState = 'break'; b.mode = 100;
    b.banner = { kind: 'break', title: '破防', sub: '焰冠龙无法行动' };
    b.linkTime = false;
  }
}

function updateStory(dt) {
  const st = S.story;
  if (st.chapter) {
    if (S.screenT > 2.6) st.chapter = false;
    return;
  }
  const line = STORY[st.line];
  if (!line) { go('quest'); return; }
  const spd = st.fast ? 80 : 28;
  if (st.shown < line.text.length) st.shown = Math.min(line.text.length, st.shown + spd * dt);
  else if (st.auto || st.fast) {
    st.wait += dt;
    if (st.wait > (st.fast ? 0.25 : 1.1)) {
      st.wait = 0; st.shown = 0; st.line += 1;
      if (st.line >= STORY.length) go('quest');
    }
  }
}

function update(dt) {
  const prevPhase = S.battle && S.battle.phase;
  const prevCut = S.battle && S.battle.cut && `${S.battle.cut.kind}:${S.battle.cut.chainN || ''}:${S.battle.cut.id || ''}`;
  const prevBanner = S.battle && S.battle.banner && S.battle.banner.title;
  const prevReady = S.battle && S.battle.party.map((p) => p.burst >= 1).join('');
  const prevChapter = S.story.chapter;
  const prevLine = S.story.line;
  const prevTitle = S.titlePhase;
  const prevResultT = S.result.phaseT;
  S.screenT += dt;
  if (wipe > 0) wipe = Math.max(0, wipe - dt);
  if (S.screen === 'title' && S.titlePhase === 'logo' && S.screenT > 2.2) S.titlePhase = 'press';
  if (S.screen === 'story') updateStory(dt);
  if (S.screen === 'battle' || S.screen === 'burst') updateBattle(dt);
  if (S.screen === 'result') S.result.phaseT += dt;
  if (S.titlePhase !== prevTitle) dirty = true;
  if (S.story.chapter !== prevChapter || S.story.line !== prevLine) dirty = true;
  if (S.battle) {
    const cut = S.battle.cut && `${S.battle.cut.kind}:${S.battle.cut.chainN || ''}:${S.battle.cut.id || ''}`;
    const banner = S.battle.banner && S.battle.banner.title;
    if (S.battle.phase !== prevPhase || cut !== prevCut || banner !== prevBanner) dirty = true;
    if (S.battle.party.map((p) => p.burst >= 1).join('') !== prevReady) dirty = true;
  }
  if (S.screen === 'result') {
    const marks = [0.8, 1.8, 3.2, 4.8, 6.6, 8.5];
    if (marks.some((m) => prevResultT < m && S.result.phaseT >= m) || S.result.skip) dirty = true;
  }
}

function useSkill(i) {
  const b = S.battle;
  if (!b || b.phase === 'intro' || b.cut) return;
  const p = b.party[0];
  if (p.cds[i] > 0) return;
  const sk = SKILLS[chars[p.id].skills[i]];
  p.cds[i] = sk.cd;
  const weak = sk.elem === BOSS.weak;
  spawnDmg(b, weak ? 'weak' : 'normal', 4200 + i * 600, weak ? '弱点' : '');
  hurtBoss(b, 0.06);
  p.burst = Math.min(1, p.burst + 0.12);
  b.link = Math.min(100, b.link + 8);
  b.idle = 0;
}

function useBurst() {
  const b = S.battle;
  if (!b || b.party[0].burst < 1 || b.cut) return;
  b.party.forEach((p) => { p.burst = 1; });
  startChain(b);
}

function onAct(act, el, ev) {
  dirty = true;
  if (clock.exportMode) return;
  if (act === 'noop') return;
  if (act === 'catalog') { S.stack = []; go(el.dataset.id, false); return; }
  if (act === 'back') { back(); return; }
  if (act === 'press-any') { S.titlePhase = 'menu'; return; }
  if (act === 'menu') {
    S.menuIndex = +el.dataset.i;
    if (S.menuIndex === 0 || S.menuIndex === 1) go('story');
    if (S.menuIndex === 2) S.settings = true;
    return;
  }
  if (act === 'close-settings') { S.settings = false; return; }
  if (act === 'vol') {
    const r = el.getBoundingClientRect();
    S.vol = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
    return;
  }
  if (act === 'story-advance') {
    const st = S.story;
    if (st.chapter) { st.chapter = false; return; }
    const line = STORY[st.line];
    if (st.shown < line.text.length) st.shown = line.text.length;
    else { st.line += 1; st.shown = 0; if (st.line >= STORY.length) go('quest'); }
    return;
  }
  if (act === 'story-auto') { S.story.auto = !S.story.auto; return; }
  if (act === 'story-fast') { S.story.fast = !S.story.fast; return; }
  if (act === 'term') {
    const term = el.dataset.term;
    const sr = stage.getBoundingClientRect();
    const scale = sr.width / 1920;
    const r = el.getBoundingClientRect();
    S.glossary = { term, x: Math.min(1480, (r.left - sr.left) / scale), y: Math.max(80, (r.top - sr.top) / scale - 150) };
    return;
  }
  if (act === 'diff') {
    S.questDiff = el.dataset.id;
    const list = questsOf(S.questDiff);
    if (!list.find((q) => q.id === S.questId)) S.questId = list[0].id;
    return;
  }
  if (act === 'quest') { S.questId = el.dataset.id; return; }
  if (act === 'depart') { go('party'); return; }
  if (act === 'slot') { S.pickSlot = +el.dataset.i; return; }
  if (act === 'detail') { S.detailId = el.dataset.id; S.skillPick = null; S.sigilPick = null; S.preview = null; return; }
  if (act === 'roster') {
    const id = el.dataset.id;
    if (S.pickSlot == null) { S.detailId = id; return; }
    const exist = S.slots.indexOf(id);
    if (exist >= 0) {
      const tmp = S.slots[S.pickSlot];
      S.slots[S.pickSlot] = id;
      S.slots[exist] = tmp;
    } else S.slots[S.pickSlot] = id;
    S.pickSlot = null;
    return;
  }
  if (act === 'sortie') { go('battle'); return; }
  if (act === 'sheet-close') { S.detailId = null; S.preview = null; return; }
  if (act === 'skill-slot') { S.skillPick = +el.dataset.i; S.sigilPick = null; S.preview = null; return; }
  if (act === 'sigil-slot') { S.sigilPick = +el.dataset.i; S.skillPick = null; S.preview = null; return; }
  if (act === 'skill-pick') {
    const c = chars[S.detailId];
    if (S.preview && S.preview.kind === 'skill' && S.preview.id === el.dataset.id) {
      c.skills[S.skillPick] = el.dataset.id;
      S.preview = null;
      S.skillPick = null;
    } else {
      S.preview = { kind: 'skill', slot: S.skillPick, id: el.dataset.id };
    }
    return;
  }
  if (act === 'sigil-pick') {
    const c = chars[S.detailId];
    if (S.preview && S.preview.kind === 'sigil' && S.preview.id === el.dataset.id) {
      c.sigils[S.sigilPick] = el.dataset.id;
      S.preview = null;
      S.sigilPick = null;
    } else {
      S.preview = { kind: 'sigil', slot: S.sigilPick, id: el.dataset.id };
    }
    return;
  }
  if (act === 'skill') { useSkill(+el.dataset.i); return; }
  if (act === 'burst') { useBurst(); return; }
  if (act === 'retry') { go('battle'); return; }
  if (act === 'res-back') { go('quest'); return; }
}

function hit(ev) {
  const el = ev.target.closest('[data-act]');
  return el;
}

stage.addEventListener('mousemove', (ev) => {
  const el = ev.target.closest('[data-hid], [data-act]');
  const next = el ? (el.dataset.hid || el.dataset.act) : null;
  if (next !== hoverId) dirty = true;
  hoverId = next;
  const pick = ev.target.closest('[data-act="skill-pick"], [data-act="sigil-pick"]');
  if (pick && S.detailId) {
    const kind = pick.dataset.act === 'skill-pick' ? 'skill' : 'sigil';
    const slot = kind === 'skill' ? S.skillPick : S.sigilPick;
    if (slot != null && (!S.preview || S.preview.id !== pick.dataset.id || S.preview.kind !== kind)) {
      S.preview = { kind, slot, id: pick.dataset.id };
      dirty = true;
    }
  }
});
stage.addEventListener('mousedown', (ev) => {
  const el = hit(ev);
  pressId = el ? (el.dataset.hid || el.dataset.act) : null;
});
stage.addEventListener('mouseup', () => { pressId = null; });
stage.addEventListener('click', (ev) => {
  const el = hit(ev);
  if (!el) {
    if (S.screen === 'title' && S.titlePhase === 'press') { S.titlePhase = 'menu'; dirty = true; }
    if (S.screen === 'result') { S.result.skip = true; dirty = true; }
    return;
  }
  ev.stopPropagation();
  onAct(el.dataset.act, el, ev);
});

window.addEventListener('keydown', (ev) => {
  if (clock.exportMode) return;
  dirty = true;
  if (S.screen === 'title' && (S.titlePhase === 'press' || S.titlePhase === 'logo')) {
    S.titlePhase = 'menu'; ev.preventDefault(); return;
  }
  if (S.screen === 'title' && S.titlePhase === 'menu' && !S.settings) {
    if (ev.key === 'ArrowDown') S.menuIndex = (S.menuIndex + 1) % 3;
    if (ev.key === 'ArrowUp') S.menuIndex = (S.menuIndex + 2) % 3;
    if (ev.key === 'Enter') onAct('menu', { dataset: { i: String(S.menuIndex) } }, ev);
  }
  if (ev.key === 'Escape' || ev.key === 'Backspace') { back(); ev.preventDefault(); }
  if (S.screen === 'result') S.result.skip = true;
  if (S.screen === 'story' && (ev.key === 'Enter' || ev.key === ' ')) {
    onAct('story-advance', {}, ev); ev.preventDefault();
  }
  if ((S.screen === 'battle' || S.screen === 'burst') && S.battle) {
    if (ev.key >= '1' && ev.key <= '4') useSkill(+ev.key - 1);
    if (ev.key === 'r' || ev.key === 'R') useBurst();
  }
});

/* ===== TOUR ===== */
const TOUR = [
  { t: 0.0, cursor: null },
  { t: 3.4, act: 'press-any' },
  { t: 5.2, target: '[data-tour="continue"]' },
  { t: 6.4, act: 'menu', i: 0 },
  { t: 9.2, target: '[data-term="天渊兽"]' },
  { t: 10.0, act: 'term-tour', term: '天渊兽' },
  { t: 12.2, act: 'close-glossary' },
  { t: 12.6, act: 'story-fast' },
  { t: 20.5, target: '[data-tour="diff-hard"]' },
  { t: 21.2, act: 'diff', id: 'hard' },
  { t: 22.2, target: '[data-tour="diff-extreme"]' },
  { t: 22.8, act: 'diff', id: 'extreme' },
  { t: 23.8, target: '[data-tour="quest-furnace"]' },
  { t: 24.4, act: 'quest', id: 'furnace' },
  { t: 27.2, target: '[data-tour="depart"]' },
  { t: 28.0, act: 'depart' },
  { t: 30.0, target: '[data-tour="slot-3"]' },
  { t: 30.6, act: 'slot', i: 3 },
  { t: 31.6, target: '[data-tour="ros-lin"]' },
  { t: 32.2, act: 'roster', id: 'lin' },
  { t: 33.2, target: '[data-tour="slot-3"]' },
  { t: 33.7, act: 'slot', i: 3 },
  { t: 34.5, target: '[data-tour="ros-balduo"]' },
  { t: 35.0, act: 'roster', id: 'balduo' },
  { t: 36.0, target: '[data-tour="detail-ailin"]' },
  { t: 36.6, act: 'detail', id: 'ailin' },
  { t: 38.0, target: '[data-tour="skill-3"]' },
  { t: 38.5, act: 'skill-slot', i: 3 },
  { t: 39.6, target: '[data-tour="skillpick-riftFlash"]' },
  { t: 40.2, act: 'skill-pick-preview', id: 'riftFlash' },
  { t: 41.4, act: 'skill-pick', id: 'riftFlash' },
  { t: 42.4, target: '[data-tour="sigil-4"]' },
  { t: 42.9, act: 'sigil-slot', i: 4 },
  { t: 43.8, target: '[data-tour="sigilpick-cdr2"]' },
  { t: 44.3, act: 'sigil-pick-preview', id: 'cdr2' },
  { t: 45.4, act: 'sigil-pick', id: 'cdr2' },
  { t: 46.4, act: 'sheet-close' },
  { t: 47.2, target: '[data-tour="sortie"]' },
  { t: 47.8, act: 'sortie' },
  { t: 52.0, target: '[data-tour="battle-skill-0"]' },
  { t: 52.5, act: 'skill', i: 0 },
  { t: 54.0, target: '[data-tour="battle-skill-1"]' },
  { t: 54.5, act: 'skill', i: 1 },
];

function stagePos(sel) {
  const el = document.querySelector(sel);
  if (!el) return null;
  const sr = stage.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const scale = sr.width / 1920 || 1;
  return { x: (r.left + r.width / 2 - sr.left) / scale, y: (r.top + r.height / 2 - sr.top) / scale };
}

function applyTourAct(step) {
  dirty = true;
  if (step.act === 'press-any') S.titlePhase = 'menu';
  if (step.act === 'menu') { S.menuIndex = step.i; go('story'); }
  if (step.act === 'term-tour') S.glossary = { term: step.term, x: 720, y: 620 };
  if (step.act === 'close-glossary') S.glossary = null;
  if (step.act === 'story-auto') { S.story.auto = true; S.story.chapter = false; }
  if (step.act === 'story-fast') { S.story.fast = true; S.story.auto = true; S.story.chapter = false; }
  if (step.act === 'diff') {
    S.questDiff = step.id;
    const list = questsOf(S.questDiff);
    if (!list.find((q) => q.id === S.questId)) S.questId = list[0].id;
  }
  if (step.act === 'quest') S.questId = step.id;
  if (step.act === 'depart') go('party');
  if (step.act === 'slot') S.pickSlot = step.i;
  if (step.act === 'roster') {
    const id = step.id;
    const exist = S.slots.indexOf(id);
    if (exist >= 0) {
      const tmp = S.slots[S.pickSlot];
      S.slots[S.pickSlot] = id;
      S.slots[exist] = tmp;
    } else if (S.pickSlot != null) S.slots[S.pickSlot] = id;
    S.pickSlot = null;
  }
  if (step.act === 'detail') { S.detailId = step.id; S.skillPick = null; S.sigilPick = null; }
  if (step.act === 'skill-slot') { S.skillPick = step.i; S.sigilPick = null; }
  if (step.act === 'skill-pick-preview') S.preview = { kind: 'skill', slot: S.skillPick ?? 3, id: step.id };
  if (step.act === 'skill-pick') { chars[S.detailId].skills[S.skillPick ?? 3] = step.id; S.preview = null; S.skillPick = null; }
  if (step.act === 'sigil-slot') { S.sigilPick = step.i; S.skillPick = null; }
  if (step.act === 'sigil-pick-preview') S.preview = { kind: 'sigil', slot: S.sigilPick ?? 4, id: step.id };
  if (step.act === 'sigil-pick') { chars[S.detailId].sigils[S.sigilPick ?? 4] = step.id; S.preview = null; S.sigilPick = null; }
  if (step.act === 'sheet-close') { S.detailId = null; S.preview = null; }
  if (step.act === 'sortie') go('battle');
  if (step.act === 'skill') useSkill(step.i);
  if (step.act === 'skip-result') S.result.skip = true;
}

let tourApplied = 0;
let cursorPos = { x: 960, y: 540 };
let cursorTarget = null;
let cursorClick = 0;

function resetTourWorld() {
  Object.assign(chars, structuredClone(CHARACTERS));
  S.slots = [...PARTY0];
  S.stack = [];
  S.questDiff = 'extreme';
  S.questId = 'furnace';
  go('title', false);
  S.titlePhase = 'logo';
  tourApplied = 0;
  cursorPos = { x: 960, y: 820 };
  cursorTarget = null;
  cursorClick = 0;
}

function seekTour(t) {
  if (t + 1e-6 < clock.t) {
    rngState = 1;
    resetTourWorld();
    clock.t = 0;
  }
  const dtCap = 1 / 60;
  while (clock.t < t - 1e-6) {
    const step = Math.min(dtCap, t - clock.t);
    clock.t += step;
    while (tourApplied < TOUR.length && TOUR[tourApplied].t <= clock.t) {
      const ev = TOUR[tourApplied++];
      if (ev.target) cursorTarget = ev.target;
      if (ev.act) { applyTourAct(ev); cursorClick = 0.18; }
    }
    update(step);
    if (cursorClick > 0) cursorClick -= step;
  }
  clock.t = t;
  render();
  if (cursorTarget) {
    const p = stagePos(cursorTarget);
    if (p) {
      cursorPos.x += (p.x - cursorPos.x) * 0.45;
      cursorPos.y += (p.y - cursorPos.y) * 0.45;
    }
  }
  updateCursor();
}

function updateCursor() {
  if (!tourOn && !clock.exportMode) { cursorEl.classList.remove('on'); return; }
  cursorEl.classList.add('on');
  cursorEl.style.left = cursorPos.x + 'px';
  cursorEl.style.top = cursorPos.y + 'px';
  cursorEl.classList.toggle('click', cursorClick > 0);
}

function loop(ts) {
  if (!clock.exportMode) {
    if (!clock.last) clock.last = ts;
    const dt = Math.min(0.05, (ts - clock.last) / 1000);
    clock.last = ts;
    clock.t += dt;
    if (tourOn) {
      while (tourApplied < TOUR.length && TOUR[tourApplied].t <= clock.t) {
        const ev = TOUR[tourApplied++];
        if (ev.target) cursorTarget = ev.target;
        if (ev.act) { applyTourAct(ev); cursorClick = 0.18; dirty = true; }
      }
      if (cursorTarget) {
        const p = stagePos(cursorTarget);
        if (p) {
          cursorPos.x += (p.x - cursorPos.x) * 0.15;
          cursorPos.y += (p.y - cursorPos.y) * 0.15;
        }
      }
      if (cursorClick > 0) cursorClick -= dt;
      if (clock.t > TOUR_DURATION) { tourOn = false; cursorEl.classList.remove('on'); }
    }
    update(dt);
    if (dirty) render();
    else tickVisuals();
    updateCursor();
  }
  requestAnimationFrame(loop);
}

function paint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

window.videoExport = {
  runs: ['tour'],
  async begin(name, { fps } = { fps: 60 }) {
    if (name !== 'tour') throw new Error('unknown run');
    clock.exportMode = true;
    clock.fps = fps || 60;
    tourOn = true;
    document.body.classList.add('exporting');
    catalogEl.classList.add('hidden');
    rngState = 1;
    resetTourWorld();
    clock.t = 0;
    lastFrame = -1;
    render();
    updateCursor();
    await paint();
    return { frames: Math.round(TOUR_DURATION * clock.fps) };
  },
  async frame(i) {
    const t = i / clock.fps;
    seekTour(t);
    await paint();
  },
  end() {
    clock.exportMode = false;
    tourOn = false;
    document.body.classList.remove('exporting');
    catalogEl.classList.remove('hidden');
    cursorEl.classList.remove('on');
    clock.last = 0;
    Object.assign(chars, structuredClone(CHARACTERS));
    S.slots = [...PARTY0];
    go('title', false);
    render();
  },
};

render();
requestAnimationFrame(loop);
