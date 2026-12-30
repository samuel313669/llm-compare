import { createRun, chooseMapPath, onCombatEnd, restHeal, restUpgrade, newRunWithSeed } from '../engine/run.js';
import { getCardDef, CARD_TYPES } from '../engine/cards-data.js';
import { reachableNodes } from '../engine/map.js';
import { pickCardReward, skipCardReward } from '../engine/rewards.js';
import { playCard, endPlayerTurn, canPlayCard } from '../engine/combat.js';
import { STATUS_META } from '../engine/status.js';
import { INTENT_LABELS } from '../engine/enemy.js';
import { Sfx, setMuted, initAudio } from './audio.js';
import { MONSTER_SVG, intentIcon } from './svg-icons.js';

/** @type {ReturnType<typeof createRun>} */
let run;
let muted = false;
let dragUid = null;
let showDeck = false;

const $ = (sel) => document.querySelector(sel);
const app = $('#app');

function intentText(intent) {
  if (!intent) return '…';
  if (intent.type === 'debuff') {
    return INTENT_LABELS.debuff(intent.value, intent.status);
  }
  if (intent.type === 'buff') return INTENT_LABELS.buff(intent.value);
  return INTENT_LABELS[intent.type]?.(intent.value) ?? '';
}

function cardFrameClass(def) {
  if (def.type === CARD_TYPES.ATTACK) return 'card-attack';
  if (def.type === CARD_TYPES.POWER) return 'card-power';
  return 'card-skill';
}

function floatText(el, text, cls) {
  const f = document.createElement('div');
  f.className = `float-text ${cls}`;
  f.textContent = text;
  el.appendChild(f);
  requestAnimationFrame(() => f.classList.add('show'));
  setTimeout(() => f.remove(), 900);
}

function render() {
  if (!run) return;
  app.innerHTML = '';
  app.appendChild(header());
  const body = document.createElement('div');
  body.className = 'body';
  switch (run.screen) {
    case 'map':
      body.appendChild(renderMap());
      break;
    case 'combat':
      body.appendChild(renderCombat());
      break;
    case 'reward':
      body.appendChild(renderReward());
      break;
    case 'rest':
      body.appendChild(renderRest());
      break;
    case 'gameover':
      body.appendChild(renderEnd(false));
      break;
    case 'victory':
      body.appendChild(renderEnd(true));
      break;
    default:
      body.appendChild(renderMap());
  }
  app.appendChild(body);
  if (showDeck) app.appendChild(deckPanel());
  modalLayer();
}

function header() {
  const h = document.createElement('header');
  h.innerHTML = `<h1>Spire of Echoes</h1><div class="hdr-right"><span>种子 ${run.seed}</span><button type="button" id="btn-mute" class="icon-btn">${muted ? '🔇' : '🔊'}</button></div>`;
  h.querySelector('#btn-mute').onclick = () => {
    muted = !muted;
    setMuted(muted);
    render();
  };
  return h;
}

function renderMap() {
  const wrap = document.createElement('div');
  wrap.className = 'map-screen';
  wrap.innerHTML = `<p class="hint">选择下一层节点 — 层数 ${run.floorReached}/${run.map.floors}</p><div class="map-layers"></div>`;
  const layers = wrap.querySelector('.map-layers');
  run.map.layers.forEach((row) => {
    const rowEl = document.createElement('div');
    rowEl.className = 'map-row';
    row.forEach((node) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `map-node type-${node.type} ${run.currentNodeId === node.id ? 'current' : ''}`;
      btn.textContent = nodeLabel(node.type);
      const reach = reachableNodes(run.map, run.currentNodeId);
      const canGo = reach.some((n) => n.id === node.id);
      btn.disabled = !canGo && run.currentNodeId !== node.id;
      if (canGo) {
        btn.onclick = () => {
          initAudio();
          chooseMapPath(run, node.id);
          render();
        };
      }
      rowEl.appendChild(btn);
    });
    layers.appendChild(rowEl);
  });
  const stats = document.createElement('div');
  stats.className = 'run-stats';
  stats.innerHTML = `<span>❤️ ${run.playerHp}/${run.playerMaxHp}</span><span>🃏 ${run.masterDeck.length}</span><span>🏺 ${run.relics.length}</span>`;
  wrap.appendChild(stats);
  return wrap;
}

function nodeLabel(t) {
  return (
    {
      start: '起点',
      combat: '战斗',
      elite: '精英',
      event: '事件',
      rest: '篝火',
      treasure: '宝箱',
      boss: 'Boss',
    }[t] ?? t
  );
}

function renderCombat() {
  const c = run.combat;
  const wrap = document.createElement('div');
  wrap.className = 'combat-screen';
  const enemy = c.enemy;
  const intent = enemy.intent;
  wrap.innerHTML = `
    <div class="arena">
      <div id="enemy-zone" class="actor enemy">
        <div class="intent-pill">${intentIcon(intent)} <span>${intentText(intent)}</span></div>
        <div class="sprite-wrap" id="enemy-sprite">${MONSTER_SVG[enemy.id] ?? MONSTER_SVG.slime}</div>
        <div class="hpbar"><motion class="fill enemy-hp" style="width:${(enemy.hp / enemy.maxHp) * 100}%"></div>
        <span class="hp-label">${enemy.hp}/${enemy.maxHp}</span>
        ${statusRow(enemy.statuses)}
      </div>
      <div id="player-zone" class="actor player">
        <div class="sprite-wrap player-sprite">${playerSvg()}</div>
        <div class="hpbar"><div class="fill player-hp" style="width:${(c.player.hp / c.player.maxHp) * 100}%"></div></div>
        <span class="hp-label">${c.player.hp}/${c.player.maxHp}</span>
        <span class="block-pill">🛡 ${c.player.block}</span>
        ${statusRow(c.player.statuses)}
      </div>
    </div>
    <div class="combat-bar">
      <button type="button" class="pile-btn" data-pile="draw">抽牌堆 ${c.piles.draw.length}</button>
      <button type="button" class="pile-btn" data-pile="discard">弃牌 ${c.piles.discard.length}</button>
      <button type="button" class="pile-btn" data-pile="exhaust">消耗 ${c.piles.exhaust.length}</button>
      <span class="energy">⚡ ${c.player.energy}</span>
      <button type="button" id="btn-deck" class="ghost">卡组</button>
      <button type="button" id="btn-end" class="primary">结束回合</button>
    </div>
    <div id="hand" class="hand"></div>`;

  const hand = wrap.querySelector('#hand');
  c.piles.hand.forEach((card, i) => {
    const def = getCardDef(card);
    const el = document.createElement('div');
    el.className = `card ${cardFrameClass(def)}`;
    el.draggable = true;
    el.dataset.uid = card.uid;
    el.style.setProperty('--fan', i - (c.piles.hand.length - 1) / 2);
    el.innerHTML = `<div class="cost">${def.cost}</div><div class="name">${def.name}</div><p>${def.description}</p>`;
    el.onmouseenter = () => el.classList.add('hover');
    el.onmouseleave = () => el.classList.remove('hover');
    el.ondragstart = (e) => {
      dragUid = card.uid;
      e.dataTransfer.setData('text/plain', card.uid);
    };
    el.onclick = () => tryPlay(card.uid, 'enemy');
    hand.appendChild(el);
  });

  const ez = wrap.querySelector('#enemy-zone');
  const pz = wrap.querySelector('#player-zone');
  ez.ondragover = (e) => e.preventDefault();
  pz.ondragover = (e) => e.preventDefault();
  ez.ondrop = (e) => {
    e.preventDefault();
    tryPlay(e.dataTransfer.getData('text/plain') || dragUid, 'enemy');
  };
  pz.ondrop = (e) => {
    e.preventDefault();
    tryPlay(e.dataTransfer.getData('text/plain') || dragUid, 'player');
  };

  wrap.querySelector('#btn-end').onclick = () => {
    endPlayerTurn(c);
    if (c.phase === 'won') {
      Sfx.win();
      onCombatEnd(run);
    } else if (c.phase === 'lost') {
      onCombatEnd(run);
    }
    render();
  };

  wrap.querySelectorAll('.pile-btn').forEach((b) => {
    b.onclick = () => openPileModal(b.dataset.pile);
  });
  wrap.querySelector('#btn-deck').onclick = () => {
    showDeck = !showDeck;
    render();
  };

  return wrap;
}

function playerSvg() {
  return `<svg viewBox="0 0 100 120" class="player-svg"><path d="M50 15 L65 45 L90 50 L70 70 L75 100 L50 88 L25 100 L30 70 L10 50 L35 45 Z" fill="#5c4d7a" stroke="#c9a227" stroke-width="2"/></svg>`;
}

function statusRow(statuses) {
  const keys = Object.keys(statuses || {});
  if (!keys.length) return '<div class="statuses"></div>';
  return `<div class="statuses">${keys
    .map((k) => {
      const m = STATUS_META[k];
      return `<span class="status" title="${m?.desc ?? k}">${m?.name ?? k} ${statuses[k]}</span>`;
    })
    .join('')}</div>`;
}

function tryPlay(uid, target) {
  if (!uid || !run.combat) return;
  const check = canPlayCard(run.combat, uid);
  if (!check.ok) {
    Sfx.error();
    const handEl = document.querySelector(`[data-uid="${uid}"]`);
    handEl?.classList.add('shake');
    setTimeout(() => handEl?.classList.remove('shake'), 400);
    return;
  }
  const def = check.def;
  const enemyHp = run.combat.enemy.hp;
  playCard(run.combat, uid, target);
  if (def.type === CARD_TYPES.ATTACK) Sfx.attack();
  else if (def.effectKey === 'block') Sfx.block();
  else Sfx.draw();
  const ez = document.querySelector('#enemy-zone');
  if (def.type === CARD_TYPES.ATTACK && ez) {
    floatText(ez, `-${enemyHp - run.combat.enemy.hp}`, 'dmg');
    ez.classList.add('hit');
    setTimeout(() => ez.classList.remove('hit'), 300);
  }
  if (run.combat.phase === 'won') {
    Sfx.win();
    onCombatEnd(run);
  }
  render();
}

function openPileModal(which) {
  const c = run.combat;
  const piles = c.piles;
  const list = which === 'draw' ? piles.draw : which === 'discard' ? piles.discard : piles.exhaust;
  const modal = $('#modal');
  modal.classList.remove('hidden');
  modal.innerHTML = `<div class="modal-card"><h3>${{ draw: '抽牌堆', discard: '弃牌堆', exhaust: '消耗堆' }[which]}</h3><ul>${list
    .map((card) => `<li>${getCardDef(card).name}</li>`)
    .join('')}</ul><button type="button" id="close-modal">关闭</button></div>`;
  modal.querySelector('#close-modal').onclick = () => modal.classList.add('hidden');
}

function renderReward() {
  const wrap = document.createElement('div');
  wrap.className = 'reward-screen';
  wrap.innerHTML = `<h2>选择一张卡牌</h2><div class="reward-cards"></div><button type="button" id="skip" class="ghost">跳过</button>`;
  const row = wrap.querySelector('.reward-cards');
  run.pendingReward.forEach((card) => {
    const def = getCardDef(card);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `card reward ${cardFrameClass(def)}`;
    btn.innerHTML = `<div class="cost">${def.cost}</div><div class="name">${def.name}</div><p>${def.description}</p>`;
    btn.onclick = () => {
      pickCardReward(run, card);
      run.screen = 'map';
      render();
    };
    row.appendChild(btn);
  });
  wrap.querySelector('#skip').onclick = () => {
    skipCardReward(run);
    run.screen = 'map';
    render();
  };
  return wrap;
}

function renderRest() {
  const wrap = document.createElement('div');
  wrap.className = 'rest-screen';
  wrap.innerHTML = `<h2>篝火营地</h2><p>恢复 30% 生命，或升级一张牌</p>
    <button type="button" id="heal" class="primary">休整回血</button><div class="upgrade-list"></div>`;
  const list = wrap.querySelector('.upgrade-list');
  run.masterDeck.forEach((card) => {
    const def = getCardDef(card);
    if (card.upgraded) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ghost';
    b.textContent = `升级：${def.name}`;
    b.onclick = () => {
      restUpgrade(run, card.uid);
      render();
    };
    list.appendChild(b);
  });
  wrap.querySelector('#heal').onclick = () => {
    restHeal(run);
    render();
  };
  return wrap;
}

function renderEnd(won) {
  const wrap = document.createElement('div');
  wrap.className = 'end-screen';
  wrap.innerHTML = `<h2>${won ? '登塔成功！' : '旅途终结'}</h2>
    <p>到达层数：${run.floorReached}</p>
    <p>总出牌数：${run.stats.cardsPlayedTotal}</p>
    <p>战斗胜利：${run.stats.combatsWon}</p>
    <button type="button" id="new-run" class="primary">新种子挑战</button>`;
  wrap.querySelector('#new-run').onclick = () => {
    const seed = Date.now();
    run = newRunWithSeed(seed);
    showDeck = false;
    render();
  };
  return wrap;
}

function deckPanel() {
  const panel = document.createElement('aside');
  panel.className = 'deck-panel';
  panel.innerHTML = `<h3>完整卡组</h3><ul>${run.masterDeck
    .map((c) => {
      const d = getCardDef(c);
      return `<li>${d.name}${c.upgraded ? ' (升级)' : ''}</li>`;
    })
    .join('')}</ul><button type="button" id="close-deck">关闭</button>`;
  panel.querySelector('#close-deck').onclick = () => {
    showDeck = false;
    render();
  };
  return panel;
}

function modalLayer() {
  let modal = $('#modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modal';
    modal.className = 'hidden';
    document.body.appendChild(modal);
  }
}

function boot() {
  run = createRun(Date.now());
  render();
}

document.addEventListener('DOMContentLoaded', boot);