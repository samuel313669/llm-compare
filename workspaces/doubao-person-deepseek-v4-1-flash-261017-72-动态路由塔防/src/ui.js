// 界面系统：主菜单 / 关卡选择 / 图鉴 / 战斗 HUD / 部署栏 / 选择面板 / 流量预报 / 弹窗 / 提示
import {
  TOWER_DEFS, TOWER_LIST, ENEMY_DEFS, BOSS_IDS, ITEM_DEFS, ITEM_LIST, STATUS_LIST,
  BRANCH_INTEL_COST, WAVES, waveEnemyCount, HELP_TEXT,
} from './content.js';
import { MAP_DEFS, TERRAIN_DEFS, ROUTE_COLORS, PALETTES } from './data.js';
import { DEMOS } from './demos.js';
import { getTowerStats } from './sim.js';

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ SVG 图标库
const ICONS = {
  compute: '<rect x="7" y="7" width="10" height="10" rx="2"/><rect x="10.2" y="10.2" width="3.6" height="3.6" rx="0.6"/><path d="M9 3v4M15 3v4M9 17v4M15 17v4M3 9h4M3 15h4M17 9h4M17 15h4"/>',
  intel: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 12l5.6-5.6"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
  integrity: '<path d="M12 3l7.5 3v5.5c0 4.4-3 7.5-7.5 9.5-4.5-2-7.5-5.1-7.5-9.5V6z"/><path d="M8.6 12.2l2.5 2.5 4.4-5"/>',
  play: '<path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none"/>',
  pause: '<rect x="6.5" y="5" width="3.8" height="14" rx="1.2" fill="currentColor" stroke="none"/><rect x="13.7" y="5" width="3.8" height="14" rx="1.2" fill="currentColor" stroke="none"/>',
  forecast: '<path d="M4 20V4M4 20h16"/><rect x="7.5" y="12" width="3" height="5" rx="0.8"/><rect x="12.5" y="8" width="3" height="9" rx="0.8"/><rect x="17.5" y="5.5" width="3" height="11.5" rx="0.8"/>',
  book: '<path d="M12 6.5C10.2 5 7.6 4.6 4.5 5v13c3.1-.4 5.7 0 7.5 1.5 1.8-1.5 4.4-1.9 7.5-1.5V5c-3.1-.4-5.7 0-7.5 1.5z"/><path d="M12 6.5v13"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  sound: '<path d="M4 9.5h3l4.5-4v13L7 14.5H4z"/><path d="M15 8.5a5 5 0 0 1 0 7M17.8 6a8.6 8.6 0 0 1 0 12"/>',
  mute: '<path d="M4 9.5h3l4.5-4v13L7 14.5H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5"/>',
  settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  warn: '<path d="M12 3.5L21.5 20H2.5z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  help: '<circle cx="12" cy="12" r="8.8"/><path d="M9.3 9.3a2.8 2.8 0 1 1 4.1 2.5c-.9.5-1.4 1-1.4 2"/><circle cx="12" cy="17.2" r="0.9" fill="currentColor" stroke="none"/>',
  restart: '<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4"/><path d="M4 4.2v4.6h4.6"/>',
  info: '<circle cx="12" cy="12" r="8.8"/><path d="M12 10.5v6"/><circle cx="12" cy="7.6" r="0.9" fill="currentColor" stroke="none"/>',
  firewall: '<path d="M12 3l7.5 3v5.5c0 4.4-3 7.5-7.5 9.5-4.5-2-7.5-5.1-7.5-9.5V6z"/><path d="M8 10.6h8M8 13.8h8M12 10.6v3.2M9.5 13.8v2.8M14.5 13.8v2.8"/>',
  honeypot: '<path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z"/><circle cx="12" cy="12" r="2.6"/><path d="M12 6.2v3.2M12 14.6v3.2M6.8 9v0M17.2 15v0"/>',
  gatekeeper: '<path d="M5 20V8l7-4.5L19 8v12"/><path d="M3 20h18M5 12.5h14M9 20v-3M15 20v-3M12 8.2v2.6"/>',
  interceptor: '<circle cx="12" cy="12" r="6.8"/><path d="M12 2.2v4.4M12 17.4v4.4M2.2 12h4.4M17.4 12h4.4"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/>',
  sandbox: '<path d="M12 2.8l8 4.6v9.2l-8 4.6-8-4.6V7.4z"/><path d="M4.3 7.6L12 12l7.7-4.4M12 12v9"/>',
  repair: '<circle cx="12" cy="12" r="8.6" stroke-dasharray="3.4 2.6"/><path d="M12 7.8v8.4M7.8 12h8.4"/>',
  trap: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.4"/><path d="M12 4v5.6M12 14.4V20M4 12h5.6M14.4 12H20"/>',
  counter: '<path d="M12 3l7 2.8v5.4c0 4.2-2.8 7.2-7 9.3-4.2-2.1-7-5.1-7-9.3V5.8z"/><path d="M12 16V8.5M8.8 11.5L12 8.2l3.2 3.3"/>',
  pierce: '<path d="M3.5 12h16M15.5 7.6l4.4 4.4-4.4 4.4"/><circle cx="8.5" cy="12" r="2"/>',
  suppress: '<path d="M12 3.5v13M7.6 12.2L12 16.6l4.4-4.4M5 20.2h14"/>',
  worm: '<path d="M3 16.5c2.8-6.5 5.6-6.5 8.2-2.2s5.4 4 8.3-1.6"/><circle cx="19.2" cy="10.4" r="2.1"/><circle cx="19.8" cy="9.9" r="0.6" fill="currentColor" stroke="none"/>',
  flood: '<path d="M3 7.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 12.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0M3 17.5c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/>',
  trojan: '<path d="M4 10.5l8-4.5 8 4.5v8L12 20.5 4 18.5z"/><path d="M4 10.5h16M9.2 14.4v1.4M14.8 14.4v1.4"/>',
  ransomware: '<rect x="5" y="10.6" width="14" height="9.6" rx="2.4"/><path d="M8.2 10.6V8a3.8 3.8 0 0 1 7.6 0v2.6"/><circle cx="12" cy="14.8" r="1.5"/><path d="M12 16.2v1.8"/>',
  hotspot: '<path d="M4.5 11.5a10.6 10.6 0 0 1 15 0M7.8 14.8a6.2 6.2 0 0 1 8.4 0"/><circle cx="12" cy="18.4" r="1.5" fill="currentColor" stroke="none"/>',
  packer: '<path d="M12 2.8l8 4.2-8 4.2-8-4.2z"/><path d="M4 11.8l8 4.2 8-4.2M4 16l8 4.2 8-4.2"/>',
  wanKui: '<path d="M3.5 8l4 3.8L12 5l4.5 6.8 4-3.8-1.6 11H5.1z"/><circle cx="9.4" cy="15" r="0.9" fill="currentColor" stroke="none"/><circle cx="14.6" cy="15" r="0.9" fill="currentColor" stroke="none"/>',
  mirage: '<path d="M2.5 11.5s3.7-6 9.5-6 9.5 6 9.5 6-3.7 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="11.5" r="2.8"/><path d="M4 19.5c2.5-1.6 4.5-1.6 7 0s4.5 1.6 7 0"/>',
  zheYing: '<path d="M12 3a7 7 0 0 0-7 7c0 2.5 1.2 4.2 3 5.4V19h8v-3.6c1.8-1.2 3-2.9 3-5.4a7 7 0 0 0-7-7z"/><circle cx="9.3" cy="11.4" r="1.4" fill="currentColor" stroke="none"/><circle cx="14.7" cy="11.4" r="1.4" fill="currentColor" stroke="none"/><path d="M10 19v-2.2M14 19v-2.2"/>',
  isolator: '<circle cx="12" cy="12" r="2.6"/><path d="M6.2 6.2l3 3M17.8 6.2l-3 3M6.2 17.8l3-3M17.8 17.8l-3-3"/><path d="M12 3.2v6.2M12 14.6v6.2M3.2 12h6.2M14.6 12h6.2" stroke-dasharray="2.4 2.2"/>',
  downgrade: '<path d="M5.5 6.5l6.5 5.2 6.5-5.2M5.5 13.2l6.5 5.2 6.5-5.2"/>',
  restore: '<path d="M4.5 12a7.5 7.5 0 1 0 2.3-5.4"/><path d="M4 4.2v4.6h4.6"/><path d="M9.2 12.2l2.2 2.2 3.6-4.2"/>',
  detect: '<path d="M2.5 12s3.7-6.2 9.5-6.2S21.5 12 21.5 12s-3.7 6.2-9.5 6.2S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.4-3 7.5-7.5 9.5-4.5-2-7.5-5.1-7.5-9.5V6z"/>',
  lock: '<rect x="5" y="10.6" width="14" height="9.6" rx="2.4"/><path d="M8.2 10.6V8a3.8 3.8 0 0 1 7.6 0v2.6"/><circle cx="12" cy="15" r="1.4"/>',
  slow: '<path d="M6 4h12M6 20h12M7.2 4c0 4.4 4.8 4.6 4.8 8s-4.8 3.6-4.8 8M16.8 4c0 4.4-4.8 4.6-4.8 8s4.8 3.6 4.8 8"/>',
  charm: '<path d="M12 20s-7.2-4.6-7.2-9.6A4.1 4.1 0 0 1 12 7.6a4.1 4.1 0 0 1 7.2 2.8C19.2 15.4 12 20 12 20z"/>',
  jam: '<circle cx="12" cy="12" r="8.2"/><path d="M6.2 6.2l11.6 11.6"/>',
  vuln: '<path d="M12 3l7.5 3v5.5c0 4.4-3 7.5-7.5 9.5-4.5-2-7.5-5.1-7.5-9.5V6z" stroke-dasharray="3.2 2.4"/><path d="M12 8v5M12 15.6v.4"/>',
  block: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 8l8 8M16 8l-8 8"/>',
  link: '<path d="M3 12h18M6 9v6M18 9v6M12 10v4"/>',
  platform: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><rect x="8" y="9" width="8" height="6" rx="1.2"/>',
  obstacle: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 12.5h8M8 16h5" stroke-dasharray="2.6 2"/>',
  node: '<circle cx="12" cy="12" r="5.5"/><path d="M12 2.6v3.6M12 17.8v3.6M2.6 12h3.6M17.8 12h3.6"/>',
  old: '<path d="M5 12a7 7 0 1 1 2 4.9"/><path d="M5 12H3.2M5 12l1.8 0M5 16.9l-1.4 1.5"/><path d="M12 8.2v4l2.8 1.8"/>',
  entrance: '<path d="M14 4H6v16h8M10 12h11M17.5 8.5L21 12l-3.5 3.5"/>',
  exit: '<path d="M12 3l2.6 5.4 6 .9-4.3 4.2 1 6-5.3-2.8L6.7 19.5l1-6L3.4 9.3l6-.9z"/>',
  crown: '<path d="M3.5 8l4 3.8L12 5l4.5 6.8 4-3.8-1.6 11H5.1z"/>',
  skull: '<path d="M12 3a7 7 0 0 0-7 7c0 2.5 1.2 4.2 3 5.4V19h8v-3.6c1.8-1.2 3-2.9 3-5.4a7 7 0 0 0-7-7z"/><circle cx="9.3" cy="11.4" r="1.4"/><circle cx="14.7" cy="11.4" r="1.4"/>',
  target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.5l9 5 9-5M3 16.5l9 5 9-5"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3.2 2"/>',
  box: '<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9"/>',
  eye: '<path d="M2.5 12s3.7-6.2 9.5-6.2S21.5 12 21.5 12s-3.7 6.2-9.5 6.2S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
};
export function icon(name, cls = '') {
  const body = ICONS[name] || '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/>';
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

const TOWER_KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y'];
const ITEM_KEYS = ['Z', 'X', 'C'];
const BOSS_PHASE_NAMES = {
  wanKui: ['聚合', '狂潮'],
  mirage: ['潜行', '路由风暴'],
  zheYing: ['潜伏', '提权', '破坏'],
};
const THREAT_NAMES = ['', '低', '中', '高', '极高', '灾难'];
const STAT_LABELS = [
  ['hp', '耐久', ''], ['damage', '伤害', ''], ['interval', '攻击间隔', 's'], ['range', '射程', ' 格'],
  ['coneDeg', '扇区', '°'], ['blockCap', '阻挡容量', ' 名'], ['tauntRadius', '诱敌半径', ' 格'],
  ['attackRadius', '脉冲半径', ' 格'], ['detectRadius', '检测半径', ' 格'], ['healRate', '治疗速率', '/s'],
  ['shield', '护盾量', ''], ['shieldDuration', '护盾持续', 's'], ['cooldownReduction', '再隔离冷却', 's'],
  ['skillRadiusBonus', '技能范围', ' 格'], ['pierce', '贯穿目标', ' 个'], ['reflect', '反伤比例', '%'],
  ['slowFactor', '减速至', '%'], ['slowDuration', '减速持续', 's'],
];

const num = (v) => {
  const r1 = Math.round(v * 10) / 10;
  return Math.abs(v - r1) < 1e-9 ? String(r1) : String(Math.round(v * 100) / 100);
};
const fmtStatVal = (k, v) => {
  if (k === 'reflect') return `${Math.round(v * 100)}%`;
  if (k === 'slowFactor') return `${Math.round(v * 65)}%`;
  if (k === 'cooldownReduction') return `${Math.max(0, 12 - v)}s（再隔离冷却）`;
  if (k === 'skillRadiusBonus') return `+${v} 格`;
  if (k === 'interval' || k === 'slowDuration' || k === 'shieldDuration') return `${num(v)}s`;
  if (k === 'range' || k === 'tauntRadius' || k === 'attackRadius' || k === 'detectRadius') return `${num(v)} 格`;
  if (k === 'coneDeg') return `${Math.round(v)}°`;
  if (k === 'pierce') return `${v} 个`;
  return num(v);
};

function towerStatPairs(stats) {
  const out = [];
  for (const [k, label] of STAT_LABELS) {
    if (stats[k] == null) continue;
    if (k === 'slowFactor' && !stats.slowDuration) continue;
    out.push([label, fmtStatVal(k, stats[k])]);
  }
  return out;
}

function mergedBranchStats(def, branch) {
  return { ...getTowerStats(def.id, 1), ...getTowerStats(def.id, 2, branch ? branch.id : null) };
}

function branchStatsLine(def, branch) {
  const s = mergedBranchStats(def, branch);
  if (def.id === 'interceptor') {
    let line = `耐久 ${s.hp} · 伤害 ${s.damage} · 间隔 ${s.interval}s · 射程 ${s.range} 格 · 扇区 ${s.coneDeg}°`;
    if (s.pierce) line += ` · 贯穿 ${s.pierce}`;
    if (s.slowFactor && s.slowDuration) line += ` · 减速 ${Math.round((1 - s.slowFactor) * 100)}% / ${s.slowDuration}s`;
    return line;
  }
  if (def.id === 'honeypot') {
    let line = `耐久 ${s.hp} · 诱敌 ${s.tauntRadius} 格`;
    if (s.reflect) line += ` · 反伤 ${Math.round(s.reflect * 100)}%`;
    const sk = s.skill || {};
    line += ` · 定身 ${sk.duration}s / 半径 ${sk.radius} 格 · 冷却 ${sk.cooldown}s`;
    return line;
  }
  return towerStatPairs(s).map(([a, b]) => `${a} ${b}`).join(' · ');
}

function waveComposition(waveDef) {
  const m = new Map();
  for (const gr of waveDef.groups) m.set(gr.type, (m.get(gr.type) || 0) + gr.count);
  return [...m.entries()].map(([type, count]) => ({ def: ENEMY_DEFS[type], count }));
}

function waveByEntrance(waveDef) {
  const out = {};
  for (const gr of waveDef.groups) {
    if (!out[gr.entrance]) out[gr.entrance] = new Map();
    out[gr.entrance].set(gr.type, (out[gr.entrance].get(gr.type) || 0) + gr.count);
  }
  return out;
}

const BEST_KEY = 'xiyu_td_best_v1';

export class UI {
  constructor(app) {
    this.app = app;
    this.appEl = $('app');
    this.stage = $('stage');
    this.battleUi = $('battle-ui');
    this.demoUi = $('demo-ui');
    this.towerCardsEl = $('tower-cards');
    this.itemCardsEl = $('item-cards');
    this.selPanel = $('selection-panel');
    this.forecastPanel = $('forecast-panel');
    this.waveBar = $('wave-bar');
    this.aimBar = $('aim-bar');
    this.modalRoot = $('modal-root');
    this.toastRoot = $('toast-root');
    this.cardTooltip = $('card-tooltip');
    this.subtitle = $('subtitle');
    this.waveBanner = $('hud-wave-banner');
    this.bossAlert = $('boss-alert');
    this.screenMenu = $('screen-menu');
    this.screenLevels = $('screen-levels');
    this.screenCodex = $('screen-codex');

    this.cards = new Map();
    this.sel = null; // {type:'tower'|'enemy'|'tile', id|cell}
    this.forecastOpen = false;
    this._selSig = '';
    this._hudCache = {};
    this._cardCache = {};
    this._bannerTimer = null;
    this._modalKind = null;
    this._hoverUiEl = null;
    this._bestCache = null;

    // 注入静态图标
    for (const el of this.appEl.querySelectorAll('[data-ic]')) {
      el.innerHTML = icon(el.dataset.ic);
    }
    this.buildCards();
    this.buildDemoList();
    this.bind();
    this.setMuteState(!!app.audio?.muted);
    this.drawMiniMap = this.drawMiniMap.bind(this);
  }

  // ------------------------------------------------------------------ 初始化构建
  buildCards() {
    const towerHTML = TOWER_LIST.map((def, i) => {
      const cost = def.cost;
      const costHTML = this.costHTML(cost.compute, cost.intel, def.id === 'firewall');
      return `<button class="card" data-kind="tower" data-id="${def.id}" style="--card-color:${def.color}" title="${def.name}">
        <div class="card-top"><span class="card-ic">${icon(def.icon)}</span><span class="card-key">${TOWER_KEYS[i] || ''}</span></div>
        <div class="card-name">${def.name}</div>
        <div class="card-cost">${costHTML}</div>
        <div class="card-role">${def.role.split('·')[0].trim()}</div>
        <div class="card-cd hidden"><b>0</b><span>冷却</span><div class="card-cd-bar"><i></i></div></div>
      </button>`;
    }).join('');
    const itemHTML = ITEM_LIST.map((def, i) => {
      const costHTML = this.costHTML(def.resource === 'compute' ? def.cost : 0, def.resource === 'intel' ? def.cost : 0);
      return `<button class="card" data-kind="item" data-id="${def.id}" style="--card-color:${def.color}" title="${def.name}">
        <div class="card-top"><span class="card-ic">${icon(def.icon)}</span><span class="card-key">${ITEM_KEYS[i] || ''}</span></div>
        <div class="card-name">${def.name}</div>
        <div class="card-cost">${costHTML}</div>
        <div class="card-role">${def.placementLabel.split('：')[0]}</div>
        <div class="card-cd hidden"><b>0</b><span>冷却</span><div class="card-cd-bar"><i></i></div></div>
      </button>`;
    }).join('');
    this.towerCardsEl.innerHTML = towerHTML;
    this.itemCardsEl.innerHTML = itemHTML;
    this.cards.clear();
    for (const el of [...this.towerCardsEl.querySelectorAll('.card'), ...this.itemCardsEl.querySelectorAll('.card')]) {
      this.cards.set(`${el.dataset.kind}:${el.dataset.id}`, el);
    }
  }

  costHTML(compute, intel, nodeHint = false) {
    const parts = [];
    if (compute) parts.push(`${icon('compute')}<span class="c-compute">${compute}</span>`);
    if (intel) parts.push(`${icon('intel')}<span class="c-intel">${intel}</span>`);
    if (nodeHint) parts.push(`<span class="c-sep">·</span><span style="font-size:10px;color:var(--dim)">节点+18${icon('intel')}</span>`);
    return parts.join('');
  }

  buildDemoList() {
    const el = $('demo-list');
    if (!el) return;
    el.innerHTML = DEMOS.map((d, i) => `
      <button class="demo-card" data-demo="${d.id}">
        <span class="demo-num">0${i + 1}</span>
        <span class="demo-info">
          <span class="demo-name">${d.title}<span class="demo-map">${d.mapName}</span></span>
          <span class="demo-desc">${d.desc}</span>
        </span>
        <span class="demo-meta">
          <span class="demo-dur">${Math.round(d.duration)}s</span>
          <span class="demo-play">${icon('play')} 播放</span>
        </span>
      </button>`).join('');
  }

  bind() {
    // 主菜单
    $('btn-start')?.addEventListener('click', () => this.app.openLevels());
    $('btn-codex-menu')?.addEventListener('click', () => this.app.openCodex('towers', 'menu'));
    $('btn-help-menu')?.addEventListener('click', () => this.app.openCodex('terrain', 'menu'));
    $('btn-settings-menu')?.addEventListener('click', () => this.app.openSettings('menu'));
    $('btn-mute-menu')?.addEventListener('click', () => this.app.toggleMute());
    $('demo-list')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-demo]');
      if (b) this.app.playDemo(b.dataset.demo);
    });
    // HUD
    $('btn-forecast')?.addEventListener('click', () => this.app.toggleForecast());
    $('btn-hud-codex')?.addEventListener('click', () => this.app.openCodex('towers', 'battle'));
    $('speed-group')?.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-speed]');
      if (b) this.app.setSpeed(Number(b.dataset.speed));
    });
    $('btn-pause')?.addEventListener('click', () => this.app.togglePause());
    $('btn-mute')?.addEventListener('click', () => this.app.toggleMute());
    $('btn-menu')?.addEventListener('click', () => this.app.openPauseMenu());
    $('btn-wave')?.addEventListener('click', () => this.app.onWaveButton());
    $('btn-aim-confirm')?.addEventListener('click', () => this.app.confirmAim());
    $('btn-aim-cancel')?.addEventListener('click', () => this.app.cancelDnd());
    $('btn-demo-exit')?.addEventListener('click', () => this.app.exitDemo());
    // 卡牌：拖拽 / 点击 / 悬停提示
    for (const container of [this.towerCardsEl, this.itemCardsEl]) {
      container.addEventListener('pointerdown', (e) => {
        const el = e.target.closest('.card');
        if (!el) return;
        if (e.button !== 0) return;
        e.preventDefault();
        this.app.onCardPointerDown(el.dataset.kind, el.dataset.id, e);
      });
      container.addEventListener('pointerover', (e) => {
        const el = e.target.closest('.card');
        if (!el || el === this._hoverCard) return;
        this._hoverCard = el;
        this.showCardTooltip(el.dataset.kind, el.dataset.id, el);
      });
      container.addEventListener('pointerout', (e) => {
        const el = e.target.closest('.card');
        if (!el) return;
        if (el.contains(e.relatedTarget)) return;
        this._hoverCard = null;
        this.hideCardTooltip();
      });
    }
    // 选择面板操作（事件委托）
    this.selPanel.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      this.app.onPanelAction(b.dataset.act, b.dataset);
    });
    // 弹窗操作
    this.modalRoot.addEventListener('click', (e) => {
      if (e.target.classList.contains('modal-backdrop')) {
        if (this._modalKind === 'pause' || this._modalKind === 'settings' || this._modalKind === 'report') {
          const act = this._modalKind === 'settings' ? 'close-settings' : this._modalKind === 'pause' ? 'resume' : null;
          if (act) this.app.modalAction(act, {});
        }
        return;
      }
      const b = e.target.closest('[data-act]');
      if (b) this.app.modalAction(b.dataset.act, b.dataset);
    });
    this.modalRoot.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-vol]');
      if (inp) {
        const v = Number(inp.value) / 100;
        this.app.setVolume(inp.dataset.vol, v);
        const valEl = this.modalRoot.querySelector(`[data-volval="${inp.dataset.vol}"]`);
        if (valEl) valEl.textContent = `${Math.round(v * 100)}%`;
      }
    });
    // 关卡选择
    this.screenLevels.addEventListener('click', (e) => {
      if (e.target.closest('#btn-levels-back')) { this.app.exitToMenu(); return; }
      const card = e.target.closest('.level-card');
      if (card) this.app.startBattle(card.dataset.map);
    });
    this.screenLevels.addEventListener('pointerover', (e) => {
      const card = e.target.closest('.level-card');
      if (!card) return;
      if (this._hoverLevel === card.dataset.map) return;
      this._hoverLevel = card.dataset.map;
      this.app.onLevelHover(card.dataset.map);
    });
    // 图鉴
    this.screenCodex.addEventListener('click', (e) => {
      if (e.target.closest('#btn-codex-close')) { this.app.closeCodex(); return; }
      const tab = e.target.closest('[data-tab]');
      if (tab) this.setCodexTab(tab.dataset.tab);
    });
    // 通用按钮音效（悬停/点击）
    document.addEventListener('pointerover', (e) => {
      const el = e.target.closest?.('button, .card, .level-card, .codex-tab');
      if (!el || el === this._hoverUiEl) return;
      this._hoverUiEl = el;
      this.app.playUiSfx?.('hover');
    });
    document.addEventListener('click', (e) => {
      const el = e.target.closest?.('button');
      if (el && !el.disabled) this.app.playUiSfx?.('click');
    });
  }

  // ------------------------------------------------------------------ 卡牌提示
  showCardTooltip(kind, id, anchorEl) {
    if (this.app.mode === 'demo' || this.app.mode === 'export') return;
    const def = kind === 'tower' ? TOWER_DEFS[id] : ITEM_DEFS[id];
    if (!def) return;
    const rect = anchorEl.getBoundingClientRect();
    let html = '';
    if (kind === 'tower') {
      const costParts = [];
      if (def.cost.compute) costParts.push(`${def.cost.compute} 算力`);
      if (def.cost.intel) costParts.push(`${def.cost.intel} 情报`);
      if (def.nodeIntelCost) costParts.push(`节点上额外 +${def.nodeIntelCost} 情报`);
      const up = def.branches
        ? `升至 Lv2 解锁分支：${def.branches.map((b) => b.name).join(' / ')}（${def.upgradeCost} 算力 + ${BRANCH_INTEL_COST} 情报）`
        : `升级 Lv2：${def.upgradeCost} 算力`;
      html = `<div class="tt-head"><div class="tt-ic">${icon(def.icon)}</div><div><div class="tt-name">${def.name}</div><div class="tt-role">${def.role}</div></div></div>
        <div class="tt-cost">${costParts.join(' + ')}</div>
        <div class="tt-desc">${def.summary}</div>
        <div class="tt-foot">可部署：${def.placementLabel} · ${up}</div>`;
    } else {
      const res = def.resource === 'compute' ? '算力' : '情报';
      html = `<div class="tt-head"><div class="tt-ic">${icon(def.icon)}</div><div><div class="tt-name">${def.name}</div><div class="tt-role">${def.placementLabel}</div></div></div>
        <div class="tt-cost">${def.cost} ${res} · 冷却 ${def.cooldown} 秒${def.duration ? ` · 持续 ${def.duration} 秒` : ''}</div>
        <div class="tt-desc">${def.summary}</div>
        <div class="tt-foot">拖到战场或点击卡片后选择目标投放</div>`;
    }
    const tip = this.cardTooltip;
    tip.style.setProperty('--ttc', def.color);
    tip.innerHTML = html;
    tip.classList.remove('hidden');
    const k = this.app.uiZoom || 1;
    const tw = 286 * k;
    const th = (tip.offsetHeight || 180) * k;
    let left = rect.left + rect.width / 2 - tw / 2;
    left = Math.max(8, Math.min(window.innerWidth - tw - 8, left));
    let top = rect.top - th - 10;
    if (top < 70 * k) top = Math.max(8, Math.min(window.innerHeight - th - 8, rect.bottom + 8 * k));
    tip.style.left = `${Math.round(left)}px`;
    tip.style.top = `${Math.round(top)}px`;
  }

  hideCardTooltip() {
    this.cardTooltip.classList.add('hidden');
    this._hoverCard = null;
  }

  // ------------------------------------------------------------------ 屏幕切换
  setBattleVisible(visible, demoLocked = false) {
    this.battleUi.classList.toggle('hidden', !visible);
    this.battleUi.classList.toggle('demo-locked', demoLocked);
    this.demoUi.classList.toggle('hidden', !(visible && demoLocked));
  }

  showMenu() {
    this.screenMenu.classList.remove('hidden');
    this.screenLevels.classList.add('hidden');
    this.screenCodex.classList.add('hidden');
    this.setBattleVisible(false);
    this.appEl.dataset.mode = 'menu';
    this.closeModal();
    this.hideCardTooltip();
  }

  showLevels() {
    this.screenMenu.classList.add('hidden');
    this.screenLevels.classList.remove('hidden');
    this.screenCodex.classList.add('hidden');
    this.setBattleVisible(false);
    this.appEl.dataset.mode = 'levels';
    this.closeModal();
    this._hoverLevel = null;
    this.renderLevels();
  }

  showCodexScreen(tab) {
    this.screenMenu.classList.add('hidden');
    this.screenLevels.classList.add('hidden');
    this.screenCodex.classList.remove('hidden');
    this.setBattleVisible(false);
    this.appEl.dataset.mode = 'codex';
    this.closeModal();
    this.renderCodexShell();
    this.setCodexTab(tab || 'towers');
  }

  showBattle(game) {
    this.screenMenu.classList.add('hidden');
    this.screenLevels.classList.add('hidden');
    this.screenCodex.classList.add('hidden');
    this.setBattleVisible(true, false);
    this.appEl.dataset.mode = 'battle';
    this.closeModal();
    this.hideCardTooltip();
    this.closeSelection();
    this.closeForecast();
    this.setBossAlert(null);
    this.setSubtitle(null);
    this.hideWaveBanner();
    this.toastRoot.innerHTML = '';
    this._hudCache = {};
    this._cardCache = {};
    this._selSig = '';
    const def = game.state.mapDef;
    $('hud-level-name').textContent = `${def.name} · ${def.network}`;
    $('val-total-waves').textContent = String(game.state.totalWaves).padStart(2, '0');
    this.updateHUD(game, this.app);
    this.updateCards(game, null);
  }

  enterDemo(info) {
    this.battleUi.classList.add('demo-locked');
    this.demoUi.classList.remove('hidden');
    this.appEl.dataset.mode = 'demo';
    $('demo-title').textContent = info.title || '—';
    $('demo-index').textContent = `${info.index} / ${info.total}`;
    $('demo-progress-fill').style.width = '0%';
    this.closeForecast();
    this.hideWaveBanner();
    this.setBossAlert(null);
  }

  exitDemo() {
    this.battleUi.classList.remove('demo-locked');
    this.demoUi.classList.add('hidden');
    this.setSubtitle(null);
    if (this.appEl.dataset.mode === 'demo') this.appEl.dataset.mode = 'battle';
  }

  setDemoProgress(k) {
    $('demo-progress-fill').style.width = `${Math.max(0, Math.min(100, k * 100)).toFixed(1)}%`;
  }

  setSubtitle(text, tag = '解说') {
    if (!text) {
      this.subtitle.classList.add('hidden');
      this._subText = null;
      return;
    }
    if (this._subText === text) return;
    this._subText = text;
    this.subtitle.innerHTML = `<span class="sub-tag">${tag}</span>${text}`;
    this.subtitle.classList.remove('hidden');
  }

  // ------------------------------------------------------------------ 关卡选择
  renderLevels() {
    const cards = MAP_DEFS.map((m) => {
      const boss = ENEMY_DEFS[m.boss];
      const best = this.getBest(m.id);
      const bestTxt = best ? `完整度 ${Math.round(best.integrity)}%` : '尚无记录';
      return `<div class="level-card" data-map="${m.id}">
        <div class="level-preview">
          <canvas width="480" height="252" data-map-preview="${m.id}"></canvas>
          <span class="level-index">战区 0${m.index}</span>
          <span class="level-diff">难度 · ${m.difficulty}</span>
        </div>
        <div class="level-body">
          <div class="level-name-row"><span class="level-name">${m.name}</span><span class="level-network">${m.network}</span></div>
          <div class="level-tagline">${m.tagline}</div>
          <div class="level-desc">${m.description}</div>
          <div class="level-briefing"><b>作战简报</b>${m.briefing}</div>
          <div class="level-meta">
            <div class="lm"><span>波次</span><b>${m.waves} 波</b></div>
            <div class="lm boss"><span>Boss</span><b>${boss.name}</b></div>
            <div class="lm"><span>初始资源</span><b>${m.startCompute} 算力 / ${m.startIntel} 情报</b></div>
            <div class="lm best"><span>最佳记录</span><b>${bestTxt}</b></div>
          </div>
          <div class="level-foot">
            <button class="btn btn-primary" data-map="${m.id}">${icon('play')} 进入战场</button>
            <button class="btn btn-ghost" data-map-codex="${m.id}" title="在战场封面预览">${icon('eye')} 预览</button>
          </div>
        </div>
      </div>`;
    }).join('');
    this.screenLevels.innerHTML = `<div class="screen-inner">
      <div class="screen-head">
        <button class="btn btn-ghost" id="btn-levels-back">${icon('back')} 返回主菜单</button>
        <div class="screen-titles">
          <div class="screen-title">选择战场 <span class="mono">SELECT SECTOR</span></div>
          <div class="screen-sub">三处战区，三种流量格局。悬停卡片可在背景中实时预览战场；点击卡片或「进入战场」开始防守。</div>
        </div>
      </div>
      <div class="levels-grid">${cards}</div>
      <div class="levels-hint">所有操作都在真实模拟上运行：<kbd>中键拖动</kbd> 环绕 · <kbd>Shift</kbd>+<kbd>中键</kbd> 平移 · <kbd>滚轮</kbd> 缩放 · <kbd>Home</kbd> 复位视角</div>
    </div>`;
    for (const cvs of this.screenLevels.querySelectorAll('canvas[data-map-preview]')) {
      const def = MAP_DEFS.find((m) => m.id === cvs.dataset.mapPreview);
      if (def) this.drawMiniMap(cvs, def);
    }
    // 关卡卡片的“预览”按钮不触发进入战斗
    for (const btn of this.screenLevels.querySelectorAll('[data-map-codex]')) {
      btn.addEventListener('click', (e) => { e.stopPropagation(); });
    }
  }

  drawMiniMap(canvas, def) {
    const c = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const pal = PALETTES[def.theme] || PALETTES[1];
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, pal.bgTop); g.addColorStop(1, pal.bgBottom);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // 网格底纹
    c.strokeStyle = 'rgba(140,200,255,0.05)'; c.lineWidth = 1;
    for (let x = 0; x < W; x += 24) { c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, H); c.stroke(); }
    for (let y = 0; y < H; y += 24) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(W, y + 0.5); c.stroke(); }
    const cols = def.layout[0].length, rows = def.layout.length;
    const cs = Math.min((W - 44) / cols, (H - 26) / rows);
    const ox = (W - cols * cs) / 2, oy = (H - rows * cs) / 2;
    const entColors = pal.entranceColors || ROUTE_COLORS;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const ch = def.layout[y][x];
        const px = ox + x * cs + 1.2, py = oy + y * cs + 1.2, sz = cs - 2.4;
        c.beginPath();
        c.roundRect(px, py, sz, sz, Math.max(2, cs * 0.15));
        if (ch === '#') {
          c.fillStyle = 'rgba(10,17,28,0.85)'; c.fill();
          c.strokeStyle = 'rgba(100,140,180,0.16)'; c.lineWidth = 1; c.stroke();
        } else if (ch === '.') {
          c.fillStyle = pal.platform; c.fill();
          c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = 1; c.stroke();
        } else if (ch === '-') {
          c.fillStyle = pal.link; c.fill();
          c.strokeStyle = pal.linkGlow + '55'; c.lineWidth = 1; c.stroke();
        } else if (ch === 'o') {
          c.fillStyle = pal.oldLink; c.fill();
          c.strokeStyle = pal.oldGlow + '66'; c.lineWidth = 1; c.stroke();
        } else if (ch === 'A' || ch === 'B' || ch === 'C') {
          c.fillStyle = entColors[ch] || '#45d7ff'; c.fill();
          c.fillStyle = '#04121c'; c.font = `800 ${Math.round(cs * 0.6)}px Consolas, monospace`;
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, px + sz / 2, py + sz / 2 + 1);
        } else if (ch === 'X' || ch === 'Y') {
          c.fillStyle = pal.exitColor || '#3fd9ff'; c.fill();
          c.fillStyle = '#0a1420'; c.font = `800 ${Math.round(cs * 0.6)}px Consolas, monospace`;
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, px + sz / 2, py + sz / 2 + 1);
        } else if (ch >= '1' && ch <= '9') {
          c.fillStyle = pal.node || '#35e7d1'; c.fill();
          c.fillStyle = '#04121c'; c.font = `800 ${Math.round(cs * 0.58)}px Consolas, monospace`;
          c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, px + sz / 2, py + sz / 2 + 1);
        } else {
          c.fillStyle = 'rgba(30,40,55,0.8)'; c.fill();
        }
      }
    }
    // 暗角
    const vg = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
  }

  // ------------------------------------------------------------------ 图鉴
  renderCodexShell() {
    if (this._codexBuilt) return;
    this._codexBuilt = true;
    this.screenCodex.innerHTML = `<div class="screen-inner">
      <div class="screen-head">
        <button class="btn btn-ghost" id="btn-codex-close">${icon('back')} 返回</button>
        <div class="screen-titles">
          <div class="screen-title">图鉴 <span class="mono">CODEX · DEVICE MANUAL & THREAT ARCHIVE</span></div>
          <div class="screen-sub">六种防线塔与升级分支、六类威胁单位与三位 Boss、应急道具、状态效果、地形与操作规则。</div>
        </div>
      </div>
      <div class="codex-tabs" id="codex-tabs">
        <button class="codex-tab" data-tab="towers">${icon('layers')} 设备手册 <span class="ct-n">6</span></button>
        <button class="codex-tab" data-tab="enemies">${icon('skull')} 威胁档案 <span class="ct-n">6 + 3</span></button>
        <button class="codex-tab" data-tab="items">${icon('box')} 道具与状态 <span class="ct-n">3 + 9</span></button>
        <button class="codex-tab" data-tab="terrain">${icon('help')} 地形与操作</button>
      </div>
      <div id="codex-content"></div>
    </div>`;
  }

  setCodexTab(tab) {
    this.codexTab = tab;
    for (const b of this.screenCodex.querySelectorAll('.codex-tab')) b.classList.toggle('active', b.dataset.tab === tab);
    const content = $('codex-content');
    if (!content) return;
    if (tab === 'towers') content.innerHTML = this.codexTowersHTML();
    else if (tab === 'enemies') content.innerHTML = this.codexEnemiesHTML();
    else if (tab === 'items') content.innerHTML = this.codexItemsHTML();
    else content.innerHTML = this.codexTerrainHTML();
    this.screenCodex.scrollTop = 0;
  }

  codexTowersHTML() {
    const cards = TOWER_LIST.map((def) => {
      const l1 = getTowerStats(def.id, 1);
      const l2 = getTowerStats(def.id, 2, def.branches ? def.branches[0].id : null);
      const costParts = [];
      if (def.cost.compute) costParts.push(`<span class="codex-badge cyan">${def.cost.compute} 算力</span>`);
      if (def.cost.intel) costParts.push(`<span class="codex-badge purple">${def.cost.intel} 情报</span>`);
      if (def.nodeIntelCost) costParts.push(`<span class="codex-badge">节点部署 +${def.nodeIntelCost} 情报</span>`);
      costParts.push(`<span class="codex-badge green">${def.placementLabel}</span>`);
      const stats1 = towerStatPairs(l1).slice(0, 6).map(([k, v]) => `<div class="codex-stat"><span>${k}</span><b>${v}</b></div>`).join('');
      const branchHTML = def.branches
        ? `<div class="codex-branches">${def.branches.map((b) => `
            <div class="codex-branch">
              <h5>${icon(b.icon)} ${b.name}</h5>
              <p>${b.desc}</p>
              <div class="cb-stats">${branchStatsLine(def, b)}</div>
            </div>`).join('')}</div>
            <div class="codex-text" style="margin-top:6px">升级消耗：<b>${def.upgradeCost} 算力 + ${BRANCH_INTEL_COST} 情报</b>，在两条分支中二选一。</div>`
        : `<div class="codex-text" style="margin-top:8px"><b>Lv2 升级（${def.upgradeCost} 算力）：</b>${def.upgradeText}</div>
           <div class="codex-stats">${towerStatPairs(l2).slice(0, 6).map(([k, v]) => `<div class="codex-stat"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
      const skillHTML = def.skill
        ? `<div class="codex-skill"><b>主动技能「${def.skill.name}」</b> · 冷却 ${def.skill.cooldown} 秒${def.skill.radius ? ` · 半径 ${def.skill.radius} 格` : ''}${def.skill.duration ? ` · 持续 ${def.skill.duration} 秒` : ''}<br>${def.id === 'honeypot' ? '定身范围内地面敌人，使其暂时无法移动与攻击；反制蜜罐分支附加 30% 易伤。' : '为范围内所有友塔（含自身）提供护盾并立即解除加密，护盾持续 8 秒。'}</div>`
        : '';
      return `<div class="codex-card" style="--cc:${def.color}">
        <div class="codex-card-head">
          <div class="codex-ic">${icon(def.icon)}</div>
          <div style="flex:1;min-width:0">
            <div class="codex-name">${def.name}</div>
            <div class="codex-en">${def.en} · ${def.role}</div>
          </div>
        </div>
        <div class="codex-cost-row">${costParts.join('')}</div>
        <div class="codex-stats">${stats1}</div>
        <div class="codex-text"><b>${def.summary}</b></div>
        <div class="codex-text">${def.detail}</div>
        ${branchHTML}
        ${skillHTML}
      </div>`;
    }).join('');
    return `<div class="codex-section-title">防线塔 · 6 种（含 2 级分支）</div><div class="codex-grid">${cards}</div>`;
  }

  codexEnemiesHTML() {
    const card = (def, isBoss) => {
      const reward = [];
      reward.push(`<span class="codex-badge red">泄漏 −${def.leak}% 完整度</span>`);
      reward.push(`<span class="codex-badge cyan">击退 +${def.reward.compute} 算力${def.reward.intel ? ` / +${def.reward.intel} 情报` : ''}</span>`);
      reward.push(`<span class="codex-badge">威胁 ${THREAT_NAMES[def.threat] || def.threat}</span>`);
      const flags = [];
      if (def.flags.ground) flags.push('地面');
      if (def.flags.flying) flags.push('飞行 · 无视地形与阻挡');
      if (def.flags.stealth) flags.push('潜行');
      if (def.flags.siege) flags.push('攻城 · 专打隔离节点');
      if (def.flags.ranged) flags.push('远程');
      if (def.flags.encrypts) flags.push(`加密 ${def.encryptDuration}s`);
      if (def.flags.payload) flags.push(`载荷 ${def.payload.radius} 格 / ${def.payload.damage} 伤害`);
      if (def.flags.shieldAura) flags.push(`护盾光环 ${def.shieldAura.radius} 格`);
      if (def.flags.copies) flags.push('经过节点会复制');
      if (def.flags.boss) flags.push('Boss · 占据 5 点阻挡容量');
      const phases = def.phaseThresholds
        ? def.phaseThresholds.map((t, i) => `<${Math.round(t * 100)}%：${BOSS_PHASE_NAMES[def.id][i + 1]}`).join('；')
        : def.phaseThreshold ? `<${Math.round(def.phaseThreshold * 100)}%：${BOSS_PHASE_NAMES[def.id][1]}` : '';
      const stats = [
        ['生命', def.hp], ['速度', def.speed.toFixed(2)], ['伤害', def.damage || '—'],
        ['攻击间隔', def.attackInterval ? `${def.attackInterval}s` : '—'], ['攻击距离', def.attackRange ? `${def.attackRange} 格` : '—'],
        ['阻挡容量', def.capacity || '—'],
      ].map(([k, v]) => `<div class="codex-stat"><span>${k}</span><b>${v}</b></div>`).join('');
      return `<div class="codex-card ${isBoss ? 'boss-card' : ''}" style="--cc:${def.color}">
        <div class="codex-card-head">
          <div class="codex-ic">${icon(def.icon)}</div>
          <div style="flex:1;min-width:0">
            <div class="codex-name">${def.name}${isBoss ? '<span class="codex-badge red">BOSS</span>' : ''}</div>
            <div class="codex-en">${def.en}</div>
          </div>
        </div>
        <div class="codex-cost-row">${reward.join('')}</div>
        <div class="codex-stats">${stats}</div>
        <dl class="codex-kv">
          <dt>特性</dt><dd>${flags.join(' · ')}${phases ? `<br>阶段：${phases}` : ''}</dd>
          <dt>行为</dt><dd>${def.behavior}</dd>
          <dt>对策</dt><dd><b>${def.counter}</b></dd>
        </dl>
        <div class="codex-lore">「${def.lore}」</div>
      </div>`;
    };
    const normal = ['worm', 'flood', 'trojan', 'ransomware', 'hotspot', 'packer'].map((id) => card(ENEMY_DEFS[id], false)).join('');
    const bosses = BOSS_IDS.map((id) => card(ENEMY_DEFS[id], true)).join('');
    return `<div class="codex-section-title">威胁单位 · 6 种</div><div class="codex-grid">${normal}</div>
      <div class="codex-section-title">Boss · 3 位（各自镇守一张战场）</div><div class="codex-grid">${bosses}</div>`;
  }

  codexItemsHTML() {
    const items = ITEM_LIST.map((def) => {
      const stats = [
        ['消耗', `${def.cost} ${def.resource === 'compute' ? '算力' : '情报'}`], ['冷却', `${def.cooldown} 秒`],
        ['持续', def.duration ? `${def.duration} 秒` : '—'], ['目标', def.placementLabel.replace('投放：', '')],
        ['半径', def.radius ? `${def.radius} 格` : '—'], ['耐久', def.hp || '—'],
      ].map(([k, v]) => `<div class="codex-stat"><span>${k}</span><b>${v}</b></div>`).join('');
      return `<div class="codex-card" style="--cc:${def.color}">
        <div class="codex-card-head">
          <div class="codex-ic">${icon(def.icon)}</div>
          <div style="flex:1;min-width:0"><div class="codex-name">${def.name}</div><div class="codex-en">${def.en}</div><div class="codex-role">${def.placementLabel}</div></div>
        </div>
        <div class="codex-stats">${stats}</div>
        <div class="codex-text"><b>${def.summary}</b></div>
        <div class="codex-text">${def.detail}</div>
      </div>`;
    }).join('');
    const statuses = STATUS_LIST.map((s) => `
      <div class="codex-card" style="--cc:var(--purple)">
        <div class="codex-card-head">
          <div class="codex-ic">${icon(s.icon)}</div>
          <div style="flex:1;min-width:0"><div class="codex-name">${s.name}</div><div class="codex-en">${s.icon.toUpperCase()}</div></div>
        </div>
        <div class="codex-text">${s.description}</div>
        <dl class="codex-kv"><dt>解除</dt><dd>${s.clear}</dd></dl>
      </div>`).join('');
    return `<div class="codex-section-title">应急道具 · 3 种</div><div class="codex-grid three">${items}</div>
      <div class="codex-section-title">状态效果 · ${STATUS_LIST.length} 种</div><div class="codex-grid three">${statuses}</div>`;
  }

  codexTerrainHTML() {
    const terrain = ['link', 'platform', 'obstacle', 'node', 'old', 'entrance', 'exit'].map((id) => {
      const t = TERRAIN_DEFS[id];
      return `<div class="codex-card" style="--cc:var(--amber)">
        <div class="codex-card-head">
          <div class="codex-ic">${icon(t.icon)}</div>
          <div style="flex:1;min-width:0"><div class="codex-name">${t.name}</div><div class="codex-en">${id.toUpperCase()}</div></div>
        </div>
        <div class="codex-cost-row"><span class="codex-badge green">${t.deploy}</span></div>
        <div class="codex-text">${t.description}</div>
      </div>`;
    }).join('');
    const camera = HELpCamera();
    const controls = HELP_TEXT.controls;
    const rules = HELP_TEXT.rules;
    const list = (arr) => arr.map(([k, v]) => `<li><b>${k}</b>：${v}</li>`).join('');
    return `<div class="codex-section-title">地形与节点 · 7 种</div><div class="codex-grid three">${terrain}</div>
      <div class="codex-section-title">操作说明</div>
      <div class="help-grid">
        <div class="help-card"><h4>${icon('target')} 视角操作</h4><ul>${list(camera)}</ul></div>
        <div class="help-card"><h4>${icon('layers')} 部署与快捷键</h4><ul>${list(controls)}</ul></div>
        <div class="help-card"><h4>${icon('shield')} 核心规则</h4><ul>${list(rules)}</ul></div>
      </div>`;
  }

  // ------------------------------------------------------------------ 战斗 HUD
  showWaveBanner(title, sub, cls = '') {
    this.waveBanner.className = cls;
    this.waveBanner.innerHTML = `<div class="wb-title">${title}</div>${sub ? `<div class="wb-sub">${sub}</div>` : ''}`;
    this.waveBanner.classList.remove('hidden');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => this.hideWaveBanner(), 2900);
  }

  hideWaveBanner() {
    this.waveBanner.classList.add('hidden');
  }

  setBossAlert(text) {
    if (!text) { this.bossAlert.classList.add('hidden'); this.bossAlert.innerHTML = ''; return; }
    const html = `${icon('warn')}<span>${text}</span>`;
    if (this._bossAlertText === text) return;
    this._bossAlertText = text;
    this.bossAlert.innerHTML = html;
    this.bossAlert.classList.remove('hidden');
  }

  showToast(text, type = 'info', ms = 2600) {
    if (this.app.mode === 'export') return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const ic = type === 'error' ? 'warn' : type === 'warn' ? 'warn' : type === 'success' ? 'check' : 'info';
    el.innerHTML = `${icon(ic)}<span>${text}</span>`;
    while (this.toastRoot.children.length >= 4) this.toastRoot.removeChild(this.toastRoot.firstChild);
    this.toastRoot.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, ms);
  }

  // 导出模式：只同步确定性的 Boss 状态条（纯文本状态，无计时器）；横幅/浮层提示属于实时播放反馈，
  // 导出逐帧画面里由字幕承担，避免 real-time setTimeout 打乱逐帧一致性
  _onEventsExport(events, game) {
    const st = game.state;
    for (const ev of events) {
      switch (ev.type) {
        case 'waveStart': {
          if (ev.boss) {
            const b = ENEMY_DEFS[ev.boss];
            this.setBossAlert(`Boss「${b.name}」已进入战场`);
          }
          break;
        }
        case 'waveCleared': {
          const def = WAVES[st.mapId][ev.waveIndex];
          if (def && !def.boss) this.setBossAlert(null);
          break;
        }
        case 'enemyLeaked':
        case 'enemyKilled':
          if (ev.boss) this.setBossAlert(null);
          break;
        case 'bossWarning': {
          const d = ev.bossType ? ENEMY_DEFS[ev.bossType] : null;
          const msg = ev.kind === 'floodSurge' ? '万傀正在蓄力「洪峰」'
            : ev.kind === 'falseRoute' ? '蜃楼正在编织「伪路由」'
              : ev.kind === 'triPhase' ? '蛰影正在锁定前方运维环'
                : `${d ? d.name : 'Boss'} 正在准备技能`;
          this.setBossAlert(`${msg} · ${ev.delay ? Math.ceil(ev.delay) + ' 秒后生效' : '注意预警区域'}`);
          break;
        }
        case 'bossPhase': {
          const d = ENEMY_DEFS[ev.bossType];
          const names = BOSS_PHASE_NAMES[ev.bossType] || [];
          this.setBossAlert(`${d ? d.name : 'Boss'} · ${names[ev.phase] || '新阶段'}阶段`);
          break;
        }
        case 'ringLocked': {
          const db = ev.bossType ? ENEMY_DEFS[ev.bossType] : null;
          this.setBossAlert(`${db ? db.name : 'Boss'} 已锁死 ${ev.tiles?.length ?? 3} 格链路 · 路线已改写`);
          break;
        }
        case 'blackholeOpened': {
          const db = ev.bossType ? ENEMY_DEFS[ev.bossType] : null;
          this.setBossAlert(`${db ? db.name : 'Boss'} 展开黑洞 · 区域链路中断`);
          break;
        }
        case 'ringUnlocked': this.setBossAlert('链路封锁解除 · 运维环恢复通行'); break;
        case 'blackholeClosed': this.setBossAlert('黑洞消散 · 链路恢复通行'); break;
        case 'bossActionCancelled': this.setBossAlert('Boss 技能被打断 · 链路未受影响'); break;
        default: break;
      }
    }
  }

  onEvents(events, game) {
    if (this.app.mode === 'export') { this._onEventsExport(events, game); return; }
    const st = game.state;
    const mapDef = st.mapDef;
    let leakedToastAt = 0;
    for (const ev of events) {
      switch (ev.type) {
        case 'waveStart': {
          const def = WAVES[st.mapId][ev.waveIndex];
          const count = waveEnemyCount(def);
          if (ev.boss) {
            const b = ENEMY_DEFS[ev.boss];
            this.showWaveBanner(`第 ${ev.waveNumber} 波 · Boss「${b.name}」降临`, def.note || b.lore, 'boss');
            this.setBossAlert(`Boss「${b.name}」已进入战场`);
          } else if (ev.floodPeak) {
            this.showWaveBanner(`第 ${ev.waveNumber} 波 · 洪峰来袭`, def.note || '洪泛团将猛攻隔离节点，注意路线变化', 'flood');
          } else {
            this.showWaveBanner(`第 ${ev.waveNumber} 波`, def.note ? `${count} 个威胁单位 · ${def.note}` : `${count} 个威胁单位正在接近`, '');
          }
          break;
        }
        case 'waveCleared': {
          const def = WAVES[st.mapId][ev.waveIndex];
          this.showToast(`第 ${ev.waveIndex + 1} 波已清除 · 奖励 +${ev.bonus?.compute ?? 40} 算力 +${ev.bonus?.intel ?? 8} 情报`, 'success');
          if (def && !def.boss) this.setBossAlert(null);
          break;
        }
        case 'enemyLeaked': {
          const d = ENEMY_DEFS[ev.enemyType];
          const now = performance.now();
          if (now - leakedToastAt > 250) {
            leakedToastAt = now;
            this.showToast(`${d ? d.name : '威胁'}突破防线 · 中枢完整度 −${d ? d.leak : '?'}%`, 'error');
          }
          if (ev.boss) this.setBossAlert(null);
          break;
        }
        case 'enemyKilled': {
          if (ev.boss) {
            const d = ENEMY_DEFS[ev.enemyType];
            this.showToast(`Boss「${d ? d.name : ''}」已被击溃！`, 'success', 3200);
            this.setBossAlert(null);
          }
          break;
        }
        case 'towerDestroyed': {
          const d = TOWER_DEFS[ev.towerType];
          this.showToast(`${d ? d.name : '防线塔'}被摧毁`, 'warn');
          break;
        }
        case 'payloadTriggered': this.showToast('未显形木马被击杀，释放载荷！', 'warn'); break;
        case 'bossWarning': {
          const d = ev.bossType ? ENEMY_DEFS[ev.bossType] : null;
          const msg = ev.kind === 'floodSurge' ? '万傀正在蓄力「洪峰」'
            : ev.kind === 'falseRoute' ? '蜃楼正在编织「伪路由」'
              : ev.kind === 'triPhase' ? '蛰影正在锁定前方运维环'
                : `${d ? d.name : 'Boss'} 正在准备技能`;
          this.setBossAlert(`${msg} · ${ev.delay ? Math.ceil(ev.delay) + ' 秒后生效' : '注意预警区域'}`);
          break;
        }
        case 'bossPhase': {
          const d = ENEMY_DEFS[ev.bossType];
          const names = BOSS_PHASE_NAMES[ev.bossType] || [];
          this.showWaveBanner(`${d ? d.name : 'Boss'} · 进入「${names[ev.phase] || '新阶段'}」`, ev.bossType === 'wanKui' ? '速度提升并持续放出成群蠕虫' : ev.bossType === 'mirage' ? '移除友塔护盾，输出与治疗降低 30%' : '强化护甲并开始锁死运维环链路', 'boss');
          this.setBossAlert(`${d ? d.name : 'Boss'} · ${names[ev.phase] || '新阶段'}阶段`);
          break;
        }
        case 'bossStorm':
          this.showWaveBanner('路由风暴', '周围友塔失去护盾，8 秒内无法获得护盾且输出与治疗降低 30%', 'boss');
          break;
        case 'bossSurge':
          this.showWaveBanner('洪峰冲击', '隔离节点被洪峰正面冲击，节点设备受损', 'flood');
          break;
        case 'ringLocked': {
          const db = ev.bossType ? ENEMY_DEFS[ev.bossType] : null;
          this.setBossAlert(`${db ? db.name : 'Boss'} 已锁死 ${ev.tiles?.length ?? 3} 格链路 · 路线已改写`);
          break;
        }
        case 'blackholeOpened': {
          const db = ev.bossType ? ENEMY_DEFS[ev.bossType] : null;
          this.setBossAlert(`${db ? db.name : 'Boss'} 展开黑洞 · 区域链路中断`);
          break;
        }
        case 'ringUnlocked': this.setBossAlert('链路封锁解除 · 运维环恢复通行'); break;
        case 'blackholeClosed': this.setBossAlert('黑洞消散 · 链路恢复通行'); break;
        case 'bossActionCancelled': this.setBossAlert('Boss 技能被打断 · 链路未受影响'); break;
        case 'itemUsed': {
          const d = ITEM_DEFS[ev.itemId];
          if (d) this.showToast(`${d.name} 已投放`, 'success');
          break;
        }
        case 'skillUsed': {
          const d = TOWER_DEFS[ev.towerType];
          if (ev.skill === '诱捕') this.showToast(`蜜罐「诱捕」发动 · 定身 ${ev.affected ?? 0} 个目标`, 'info');
          else if (d) this.showToast(`${d.name}「${ev.skill || '冗余切换'}」发动 · 护盾覆盖 ${ev.shielded ?? 0} 座友塔`, 'info');
          break;
        }
        case 'terrainChanged': {
          if (ev.changed && ev.changed.length) {
            const names = ev.changed.map((id) => `${id} · ${mapDef.entranceNames?.[id] || ''}`).join('，');
            this.showToast(`路由改写：${names} 路线已重新收敛`, 'info');
          }
          break;
        }
        case 'isolationEnded': {
          const why = ev.reason === 'surge' ? '被洪峰冲毁' : ev.reason === 'destroyed' ? '隔离设备被摧毁' : '隔离到期';
          this.showToast(`节点恢复直通（${why}），进入再隔离冷却`, 'warn');
          break;
        }
        default: break;
      }
    }
  }

  updateHUD(game, app) {
    const st = game.state;
    if (!st) return;
    const set = (key, el, text) => {
      if (!el) return;
      if (this._hudCache[key] === text) return;
      this._hudCache[key] = text;
      el.textContent = text;
    };
    // 资源
    set('compute', $('val-compute'), String(Math.floor(st.resources.compute)));
    set('intel', $('val-intel'), String(Math.floor(st.resources.intel)));
    const integ = Math.max(0, Math.ceil(st.integrity));
    set('integrity', $('val-integrity'), String(integ));
    const barKey = String(integ);
    if (this._hudCache.integrityBar !== barKey) {
      this._hudCache.integrityBar = barKey;
      const bar = $('bar-integrity');
      bar.style.width = `${Math.max(0, Math.min(100, st.integrity))}%`;
      $('res-integrity').classList.toggle('low', st.integrity <= 35);
    }
    // 波次
    let waveNo = st.waveIndex + 1;
    if (st.waveState === 'ready') waveNo = st.nextWave + 1;
    if (st.waveState === 'won') waveNo = st.totalWaves;
    waveNo = Math.min(st.totalWaves, Math.max(1, waveNo));
    set('wave', $('val-wave'), String(waveNo).padStart(2, '0'));
    const stateLabel = { ready: '战备', intermission: '休整', wave: '交战中', won: '胜利', lost: '失败' }[st.waveState] || '战备';
    const wsEl = $('val-wave-state');
    if (this._hudCache.waveState !== stateLabel) {
      this._hudCache.waveState = stateLabel;
      wsEl.textContent = stateLabel;
      wsEl.className = `wave-state ${st.waveState === 'wave' ? 'wave' : st.waveState}`;
    }
    // 速度 / 暂停 / 静音
    if (this._hudCache.speed !== app.speed) {
      this._hudCache.speed = app.speed;
      for (const b of $('speed-group').querySelectorAll('button')) b.classList.toggle('active', Number(b.dataset.speed) === app.speed);
    }
    if (this._hudCache.paused !== app.paused) {
      this._hudCache.paused = app.paused;
      $('pause-label').textContent = app.paused ? '继续' : '暂停';
      const icEl = $('btn-pause').querySelector('[data-ic]');
      if (icEl) icEl.innerHTML = icon(app.paused ? 'play' : 'pause');
      $('btn-pause').classList.toggle('active', app.paused);
    }
    // 波次控制条
    const btnWave = $('btn-wave');
    const labelEl = $('btn-wave-label');
    const infoEl = $('wave-info');
    const miniEl = $('wave-mini');
    const nextIdx = st.nextWave;
    const waves = WAVES[st.mapId] || [];
    let btnLabel = '', btnClass = '', btnDisabled = true, infoHTML = '', miniHTML = '';
    const waveChips = (idx, max = 7) => {
      const def = waves[idx];
      if (!def) return '';
      const comp = waveComposition(def).sort((a, b) => b.def.threat - a.def.threat);
      const chips = comp.slice(0, max).map((c) => `<span class="mini-chip ${c.def.flags.boss ? 'boss' : ''}" title="${c.def.name} ×${c.count}">${icon(c.def.icon)}${c.def.name} ×${c.count}</span>`);
      if (def.boss) chips.unshift('<span class="mini-chip boss">' + icon('skull') + 'Boss</span>');
      if (def.floodPeak) chips.unshift('<span class="mini-chip" style="border-color:rgba(255,179,71,.5);color:#ffd08a">' + icon('flood') + '洪峰</span>');
      return chips.join('');
    };
    if (st.waveState === 'ready') {
      btnLabel = `开始第 ${st.nextWave + 1} 波`;
      btnClass = ''; btnDisabled = false;
      infoHTML = `战备阶段 · 可先部署防线，或直接开始第 <b class="num">${st.nextWave + 1}</b> 波`;
      miniHTML = `<span class="mini-chip next-label">来袭预报</span>${waveChips(nextIdx)}`;
    } else if (st.waveState === 'intermission') {
      const sec = Math.max(0, Math.ceil(st.intermission));
      btnLabel = `提前开始 (${sec}s)`;
      btnClass = 'intermission'; btnDisabled = false;
      infoHTML = `休整中 · 下一波将在 <b class="num">${sec}</b> 秒后到来`;
      miniHTML = `<span class="mini-chip next-label">下一波</span>${waveChips(nextIdx)}`;
    } else if (st.waveState === 'wave') {
      const alive = st.enemies.filter((e) => !e.dead && !e.leaked).length;
      btnLabel = `第 ${st.waveIndex + 1} 波进行中`;
      btnClass = 'running'; btnDisabled = true;
      const def = waves[st.waveIndex];
      const bossTxt = def && def.boss ? ` · <span class="warn-txt">Boss「${ENEMY_DEFS[def.boss].name}」</span>` : '';
      infoHTML = `已出怪 <b class="num">${st.spawnCursor}/${st.spawnPlan.length}</b> · 存活 <b class="num">${alive}</b>${bossTxt}`;
      if (nextIdx < waves.length) miniHTML = `<span class="mini-chip next-label">下一波</span>${waveChips(nextIdx, 4)}`;
      else miniHTML = `<span class="mini-chip next-label">最终波</span>`;
    } else if (st.waveState === 'won') {
      btnLabel = '防线守住了'; btnClass = 'running'; btnDisabled = true;
      infoHTML = `全部 ${st.totalWaves} 波威胁已清除`; miniHTML = '';
    } else {
      btnLabel = '防线失守'; btnClass = 'running'; btnDisabled = true;
      infoHTML = '中枢完整度归零'; miniHTML = '';
    }
    if (this._hudCache.waveBtn !== btnLabel + btnClass + btnDisabled) {
      this._hudCache.waveBtn = btnLabel + btnClass + btnDisabled;
      labelEl.textContent = btnLabel;
      btnWave.classList.remove('intermission', 'running');
      if (btnClass) btnWave.classList.add(btnClass);
      btnWave.disabled = btnDisabled;
    }
    if (this._hudCache.waveInfo !== infoHTML) {
      this._hudCache.waveInfo = infoHTML;
      infoEl.innerHTML = infoHTML;
    }
    if (this._hudCache.waveMini !== miniHTML) {
      this._hudCache.waveMini = miniHTML;
      miniEl.innerHTML = miniHTML;
    }
    // 瞄准条
    const aiming = !!(app.dnd && app.dnd.phase === 'aim');
    if (this._hudCache.aiming !== aiming) {
      this._hudCache.aiming = aiming;
      this.aimBar.classList.toggle('hidden', !aiming);
      document.body.classList.toggle('aiming', aiming);
    }
    // 预报面板若打开，低频率刷新（波次切换时）
    const fcKey = `${st.waveState}|${st.waveIndex}|${st.nextWave}`;
    if (this.forecastOpen && this._forecastKey !== fcKey) {
      this._forecastKey = fcKey;
      this.renderForecast(game);
    }
  }

  updateCards(game, dnd) {
    const st = game.state;
    for (const [key, el] of this.cards) {
      const [kind, id] = key.split(':');
      const cdEl = el.querySelector('.card-cd');
      let cant = false, armed = false, cooling = false;
      if (kind === 'tower') {
        const def = TOWER_DEFS[id];
        cant = st.resources.compute < def.cost.compute || st.resources.intel < def.cost.intel;
        armed = !!(dnd && dnd.kind === 'tower' && dnd.id === id);
        if (cdEl) cdEl.classList.add('hidden');
      } else {
        const def = ITEM_DEFS[id];
        const cd = game.getItemCooldown(id);
        cant = st.resources[def.resource] < def.cost;
        armed = !!(dnd && dnd.kind === 'item' && dnd.id === id);
        cooling = cd > 0.01;
        const cdKey = `${key}:${cooling ? Math.ceil(cd) : 0}`;
        if (this._cardCache[cdKey] !== (cooling ? Math.ceil(cd) : 0)) {
          // 占位：下方按值缓存
        }
        if (cdEl) {
          cdEl.classList.toggle('hidden', !cooling);
          if (cooling) {
            const secEl = cdEl.querySelector('b'), barEl = cdEl.querySelector('.card-cd-bar i');
            const secTxt = String(Math.ceil(cd));
            if (secEl.textContent !== secTxt) secEl.textContent = secTxt;
            barEl.style.width = `${Math.min(100, (cd / def.cooldown) * 100)}%`;
          }
        }
      }
      const sig = `${cant}|${armed}|${cooling}`;
      if (this._cardCache[key] !== sig) {
        this._cardCache[key] = sig;
        el.classList.toggle('cant', cant && !cooling);
        el.classList.toggle('armed', armed);
        el.classList.toggle('cooling', cooling);
      }
    }
  }

  // ------------------------------------------------------------------ 流量预报
  toggleForecast(game) {
    if (this.forecastOpen) this.closeForecast();
    else this.showForecast(game);
  }

  showForecast(game) {
    this.forecastOpen = true;
    this._forecastKey = '';
    $('btn-forecast')?.classList.add('active');
    this.renderForecast(game);
    this.forecastPanel.classList.remove('hidden');
  }

  closeForecast() {
    this.forecastOpen = false;
    this.forecastPanel.classList.add('hidden');
    $('btn-forecast')?.classList.remove('active');
  }

  renderForecast(game) {
    const st = game.state;
    const mapDef = st.mapDef;
    const waves = WAVES[st.mapId] || [];
    const pal = PALETTES[mapDef.theme] || PALETTES[1];
    const entColors = pal.entranceColors || ROUTE_COLORS;
    const isNow = st.waveState === 'wave';
    let idx;
    if (isNow) idx = st.waveIndex;
    else if (st.waveState === 'ready' || st.waveState === 'intermission') idx = st.nextWave;
    else idx = -1;
    let html = `<div class="fc-head"><div class="panel-title">${icon('forecast')} 流量预报</div><button class="sel-close" data-fc-close>${icon('close')}</button></div>`;
    if (idx < 0 || !waves[idx]) {
      html += `<div class="fc-note">全部波次已结束。</div>`;
      this.forecastPanel.innerHTML = html;
      this._bindForecastClose();
      return;
    }
    const def = waves[idx];
    const byEnt = waveByEntrance(def);
    const total = waveEnemyCount(def);
    html += `<div class="fc-head" style="margin-top:2px">
        <div class="fc-wave">${isNow ? '当前' : '下一波'} · 第 <span class="num">${String(idx + 1).padStart(2, '0')}</span> 波</div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end">
          ${def.boss ? `<span class="fc-tag boss">Boss · ${ENEMY_DEFS[def.boss].name}</span>` : ''}
          ${def.floodPeak ? '<span class="fc-tag">洪峰波</span>' : ''}
          ${isNow ? '<span class="fc-tag now">进行中</span>' : ''}
        </div>
      </div>`;
    if (def.note) html += `<div class="fc-note">${def.note} · 共 <b>${total}</b> 个威胁单位</div>`;
    for (const en of Object.keys(byEnt)) {
      const col = entColors[en] || ROUTE_COLORS[en] || '#45d7ff';
      const m = byEnt[en];
      let sum = 0;
      for (const v of m.values()) sum += v;
      const chips = [...m.entries()].sort((a, b) => ENEMY_DEFS[b[0]].threat - ENEMY_DEFS[a[0]].threat).map(([type, count]) => {
        const d = ENEMY_DEFS[type];
        return `<span class="fc-chip ${d.flags.boss ? 'boss' : ''}" style="border-color:${d.color}55"><span style="color:${d.color}">${icon(d.icon)}</span>${d.name}<span class="fc-x">×${count}</span></span>`;
      }).join('');
      html += `<div class="fc-entrance">
        <div class="fc-ent-head"><span class="fc-dot" style="background:${col};color:${col}"></span>${en} · ${mapDef.entranceNames?.[en] || `入口 ${en}`}<span class="fc-ent-count">${sum} 个威胁</span></div>
        <div class="fc-chips">${chips}</div>
      </div>`;
    }
    const nextIdx = isNow ? st.waveIndex + 1 : idx + 1;
    html += `<div class="fc-foot"><span>清除奖励：<b>+${40} 算力 / +${8} 情报</b></span><span>${nextIdx < waves.length ? `之后还有 ${waves.length - nextIdx} 波` : '这是最后一波'}</span></div>`;
    if (nextIdx < waves.length) {
      const nd = waves[nextIdx];
      const nc = waveComposition(nd).sort((a, b) => b.def.threat - a.def.threat).slice(0, 4).map((c) => `<span class="mini-chip ${c.def.flags.boss ? 'boss' : ''}">${icon(c.def.icon)}${c.def.name} ×${c.count}</span>`).join('');
      html += `<div class="fc-foot" style="margin-top:6px;align-items:flex-start"><span style="flex:none">再下一波</span><span style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end">${nd.boss ? '<span class="mini-chip boss">' + icon('skull') + 'Boss</span>' : ''}${nd.floodPeak ? '<span class="mini-chip">洪峰</span>' : ''}${nc}</span></div>`;
    }
    html += `<div class="fc-legend"><span>${icon('skull')} 威胁越高越危险</span><span>${icon('integrity')} 漏过将削减中枢完整度</span><span>${icon('forecast')} 波次前可随时查看</span></div>`;
    this.forecastPanel.innerHTML = html;
    this._bindForecastClose();
  }

  _bindForecastClose() {
    const b = this.forecastPanel.querySelector('[data-fc-close]');
    if (b) b.addEventListener('click', () => this.closeForecast());
  }

  // ------------------------------------------------------------------ 选择面板
  selectTower(tower, game) {
    this.sel = { type: 'tower', id: tower.id };
    this._selSig = '';
    this.renderSelection(game, true);
  }

  selectEnemy(enemy, game) {
    this.sel = { type: 'enemy', id: enemy.id };
    this._selSig = '';
    this.renderSelection(game, true);
  }

  selectTile(cell, game) {
    this.sel = { type: 'tile', cell };
    this._selSig = '';
    this.renderSelection(game, true);
  }

  closeSelection() {
    this.sel = null;
    this._selSig = '';
    this.selPanel.classList.add('hidden');
    this.selPanel.innerHTML = '';
  }

  refreshSelection(game) {
    if (!this.sel) return;
    if (this.app.mode !== 'battle' && this.app.mode !== 'demo') return;
    this.renderSelection(game, false);
  }

  renderSelection(game, force) {
    const st = game.state;
    const time = st.time;
    let sig = '', html = '';
    if (this.sel.type === 'tower') {
      const tower = game.towerById(this.sel.id);
      if (!tower || tower.removed) { this.closeSelection(); return; }
      const def = tower.def;
      const encLeft = Math.max(0, tower.encryptedUntil - time);
      const jamLeft = Math.max(0, tower.jammedUntil - time);
      const shieldLeft = Math.max(0, tower.shieldUntil - time);
      const skillCd = tower.skillCooldown || 0;
      const upPre = tower.level < 2 ? game.previewUpgrade(tower.id, def.branches ? def.branches[0].id : null) : null;
      const restoreCd = game.getItemCooldown('restore');
      const canRestore = tower.hp < tower.maxHp - 0.5 || encLeft > 0;
      const restoreAfford = st.resources.compute >= ITEM_DEFS.restore.cost;
      sig = ['t', tower.id, tower.level, tower.branch, encLeft > 0, jamLeft > 0, shieldLeft > 0, Math.ceil(skillCd), upPre ? upPre.ok : null, Math.ceil(restoreCd), canRestore && restoreAfford, tower.healing].join('|');
      if (force || sig !== this._selSig) {
        this._selSig = sig;
        html = this.towerPanelHTML(tower, game, { upPre, encLeft, jamLeft, skillCd, restoreCd, canRestore, restoreAfford });
        this.selPanel.innerHTML = html;
        this.selPanel.classList.remove('hidden');
      }
      // 动态数值
      this._updateBar('hp', tower.hp / Math.max(1, tower.maxHp), `${Math.ceil(tower.hp)}/${tower.maxHp}`, tower.hp / tower.maxHp);
      const shRow = this.selPanel.querySelector('[data-shield-row]');
      if (shRow && tower.shieldHp > 0) {
        const r = tower.shieldHp / Math.max(1, tower.shieldMax);
        const bar = shRow.querySelector('[data-bar="shield"] i');
        if (bar) bar.style.width = `${Math.max(0, Math.min(100, r * 100))}%`;
        const nm = shRow.querySelector('[data-num="shield"]');
        if (nm) nm.textContent = `${Math.ceil(tower.shieldHp)} · ${Math.ceil(shieldLeft)}s`;
      }
      if (encLeft > 0) {
        const bar = this.selPanel.querySelector('[data-bar="enc"] i');
        if (bar) bar.style.width = `${Math.max(0, Math.min(100, (encLeft / 5) * 100))}%`;
        const nm = this.selPanel.querySelector('[data-num="enc"]');
        if (nm) nm.textContent = `${Math.ceil(encLeft)}s`;
      }
    } else if (this.sel.type === 'enemy') {
      const e = st.enemies.find((x) => x.id === this.sel.id && !x.dead && !x.leaked);
      if (!e || game._isStealthed(e)) { this.closeSelection(); return; }
      const phaseTxt = e.isBoss ? (BOSS_PHASE_NAMES[e.type]?.[e.phase] || '') : '';
      sig = ['e', e.id, e.phase, e.blockTowerId != null, e.tauntingId != null, e.siegeNodeCell != null, e.slowUntil > time + 1e-6, e.trappedUntil > time + 1e-6, e.shield > 0, e.trapVulnUntil > time + 1e-6, e.armor > 0].join('|');
      if (force || sig !== this._selSig) {
        this._selSig = sig;
        html = this.enemyPanelHTML(e, game, phaseTxt);
        this.selPanel.innerHTML = html;
        this.selPanel.classList.remove('hidden');
      }
      this._updateBar('e_hp', e.hp / Math.max(1, e.maxHp), `${Math.ceil(e.hp)}/${e.maxHp}`, e.hp / e.maxHp);
      const shRow = this.selPanel.querySelector('[data-es]');
      if (shRow && e.shield > 0) {
        const bar = shRow.querySelector('[data-bar="e_shield"] i');
        if (bar) bar.style.width = `${Math.max(0, Math.min(100, (e.shield / Math.max(1, e.maxShield || e.shield)) * 100))}%`;
        const nm = shRow.querySelector('[data-num="e_shield"]');
        if (nm) nm.textContent = `${Math.ceil(e.shield)}`;
      }
      const dist = this.selPanel.querySelector('[data-dist]');
      if (dist) dist.textContent = `${Math.max(0, e.remainingToExit ?? 0).toFixed(1)} 格`;
    } else if (this.sel.type === 'tile') {
      const cell = this.sel.cell;
      sig = ['tile', cell, st.routeVersion, st.time < 0 ? 1 : 0, st.tempOlds.length, [...st.nodeStates.values()].map((n) => `${n.cell}:${n.isoType}:${Math.ceil(n.cooldown)}:${n.isoType === 'isolator' ? Math.ceil((n.expiresAt ?? 0) - time) : 0}`).join(',')].join('|');
      if (force || sig !== this._selSig) {
        this._selSig = sig;
        html = this.tilePanelHTML(cell, game);
        this.selPanel.innerHTML = html;
        this.selPanel.classList.remove('hidden');
      }
    }
  }

  _updateBar(kind, ratio, text, ratioForClass) {
    const track = this.selPanel.querySelector(`[data-bar="${kind}"]`);
    if (!track) return;
    const bar = track.querySelector('i');
    if (bar) bar.style.width = `${Math.max(0, Math.min(100, ratio * 100)).toFixed(1)}%`;
    const nm = this.selPanel.querySelector(`[data-num="${kind}"]`);
    if (nm && nm.textContent !== text) nm.textContent = text;
    if (kind === 'hp' || kind === 'e_hp') {
      track.classList.toggle('low', ratioForClass <= 0.3);
      track.classList.toggle('mid', ratioForClass > 0.3 && ratioForClass <= 0.6);
    }
  }

  towerPanelHTML(tower, game, ctx) {
    const def = tower.def;
    const st = game.state;
    const time = st.time;
    const branch = tower.branch ? def.branches?.find((b) => b.id === tower.branch) : null;
    const lvBadge = tower.level >= 2
      ? `<span class="lv branch">Lv2${branch ? ' · ' + branch.name : ''}</span>`
      : '<span class="lv">Lv1</span>';
    const bars = [];
    bars.push(`<div class="bar-row"><span class="bar-label">耐久</span><div class="bar-track hp" data-bar="hp"><i></i></div><span class="bar-num" data-num="hp"></span></div>`);
    if (tower.shieldHp > 0 && tower.shieldUntil > time) {
      bars.push(`<div class="bar-row" data-shield-row><span class="bar-label">护盾</span><div class="bar-track shield" data-bar="shield"><i></i></div><span class="bar-num" data-num="shield"></span></div>`);
    }
    if (ctx.encLeft > 0) {
      bars.push(`<div class="bar-row"><span class="bar-label" style="color:#dcbaff">加密</span><div class="bar-track enc" data-bar="enc"><i style="width:${(ctx.encLeft / 5) * 100}%"></i></div><span class="bar-num" data-num="enc">${Math.ceil(ctx.encLeft)}s</span></div>`);
    }
    const chips = [];
    if (ctx.encLeft > 0) chips.push(`<span class="chip purple">${icon('lock')} 加密 · 停止攻击/治疗/技能</span>`);
    if (tower.shieldHp > 0 && tower.shieldUntil > time) chips.push(`<span class="chip">${icon('shield')} 护盾生效中</span>`);
    if (ctx.jamLeft > 0) chips.push(`<span class="chip red">${icon('jam')} 压制 · 输出/治疗 −30%</span>`);
    if (tower.healing) chips.push(`<span class="chip green">${icon('repair')} 正在治疗友塔</span>`);
    const tile = game.map.tiles[tower.cell];
    if (tower.type === 'gatekeeper' || (tower.type === 'firewall' && tile?.baseType === 'node')) {
      chips.push(`<span class="chip amber">${icon('node')} 节点 ${tile?.nodeId ?? ''} 已隔离</span>`);
    }
    let statsHTML = '';
    if (def.id === 'firewall' || def.id === 'interceptor' || def.id === 'sandbox' || def.id === 'repair') {
      const pairs = towerStatPairs(tower.stats);
      statsHTML = `<div class="stat-grid">${pairs.map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
    } else if (def.id === 'honeypot') {
      const sk = tower.stats.skill || {};
      const pairs = [['耐久', tower.stats.hp], ['诱敌半径', `${tower.stats.tauntRadius} 格`], ['诱捕半径', `${sk.radius ?? '-'} 格`], ['定身时间', `${sk.duration ?? '-'}s`], ['冷却', `${sk.cooldown ?? '-'}s`]];
      if (tower.stats.reflect) pairs.push(['反伤', `${Math.round(tower.stats.reflect * 100)}%`]);
      if (sk.vulnBonus) pairs.push(['诱捕易伤', `+${Math.round(sk.vulnBonus * 100)}%`]);
      statsHTML = `<div class="stat-grid">${pairs.map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
    } else {
      const pairs = [['耐久', tower.stats.hp], ['再隔离冷却', `${Math.max(0, 12 - (tower.stats.cooldownReduction || 0))}s`]];
      statsHTML = `<div class="stat-grid">${pairs.map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
    }
    let skillHTML = '';
    if (def.skill) {
      const skill = tower.stats.skill || def.skill;
      const cooling = ctx.skillCd > 0.01;
      const blocked = ctx.encLeft > 0;
      const skillRadius = def.id === 'repair'
        ? +(tower.stats.range + (skill.radiusBonus ?? skill.skillRadiusBonus ?? 0)).toFixed(1)
        : (skill.radius ?? '—');
      const shieldAmt = skill.shield ?? tower.stats.shield ?? (tower.level >= 2 ? 260 : 180);
      const skillDesc = def.id === 'honeypot'
        ? `定身诱敌范围附近（${skill.radius} 格）的地面敌人 ${skill.duration} 秒${skill.vulnBonus ? '，并使其额外承受 30% 伤害' : ''}`
        : `为范围内（${skillRadius} 格）友塔提供 ${shieldAmt} 点护盾并解除加密`;
      skillHTML = `<div class="panel-section">
        <div class="section-label">主动技能 <span class="tag">冷却 ${skill.cooldown} 秒</span></div>
        <button class="skill-btn ${cooling || blocked ? 'cooling' : ''}" data-act="skill" ${cooling || blocked ? 'disabled' : ''}>
          ${cooling ? `冷却中 · ${Math.ceil(ctx.skillCd)} 秒` : blocked ? '加密中 · 无法释放' : `${icon(def.id === 'honeypot' ? 'trap' : 'shield')} 释放技能：${def.skill.name}`}
        </button>
        <div class="desc-text" style="margin-top:5px;font-size:11.5px">${skillDesc}。</div>
      </div>`;
    }
    let upgradeHTML = '';
    if (tower.level < 2) {
      if (def.branches) {
        const cards = def.branches.map((b) => {
          const pre = game.previewUpgrade(tower.id, b.id);
          const cost = pre.cost || { compute: def.upgradeCost, intel: BRANCH_INTEL_COST };
          return `<button class="branch-card ${pre.ok ? '' : 'cant'}" data-act="upgrade" data-branch="${b.id}" title="${pre.ok ? '点击升级' : pre.reason}">
            <span class="bc-icon">${icon(b.icon)}</span>
            <span class="bc-name">${b.name}</span>
            <span class="bc-desc">${b.desc}</span>
            <span class="bc-stats">${branchStatsLine(def, b)}</span>
            <span class="bc-cost">${pre.ok ? '升级' : '需'} ${cost.compute} 算力 + ${cost.intel} 情报 · 点击选择</span>
          </button>`;
        }).join('');
        upgradeHTML = `<div class="panel-section">
          <div class="section-label">升级至 Lv2 · 选择分支 <span class="tag">${def.upgradeCost} 算力 + ${BRANCH_INTEL_COST} 情报</span></div>
          <div class="branch-grid">${cards}</div>
        </div>`;
      } else {
        const pre = ctx.upPre || game.previewUpgrade(tower.id);
        const cost = def.upgradeCost;
        upgradeHTML = `<div class="panel-section">
          <div class="section-label">升级 <span class="tag">Lv1 → Lv2</span></div>
          <button class="upgrade-btn ${pre.ok ? '' : 'cant'}" data-act="upgrade" title="${pre.ok ? '' : pre.reason}">
            ${icon('arrowUp')} 升级 Lv2 · ${cost} 算力
          </button>
          <div class="desc-text" style="margin-top:5px;font-size:11.5px">${def.upgradeText}</div>
        </div>`;
      }
    } else {
      const note = branch ? `${branch.name}：${branch.desc}` : def.upgradeText;
      upgradeHTML = `<div class="panel-section"><div class="branch-note"><b>已升至 Lv2</b> · ${note}</div></div>`;
    }
    let restoreHTML = '';
    if (ctx.canRestore) {
      const cooling = ctx.restoreCd > 0.01;
      const cant = !ctx.restoreAfford;
      restoreHTML = `<button class="sell-btn" style="color:#9cf7c9;background:rgba(92,242,168,.08);border-color:rgba(92,242,168,.35)" data-act="restore" data-tower="${tower.id}" ${cooling || cant ? 'disabled' : ''}>
        ${icon('restore')} ${cooling ? `备份还原冷却中 ${Math.ceil(ctx.restoreCd)}s` : `备份还原 · 恢复 45% 并解除加密（${ITEM_DEFS.restore.cost} 算力）`}
      </button>`;
    }
    const refund = game.previewSellTower(tower.id).refund ?? 0;
    const desc = tower.level >= 2 && branch ? branch.detail : def.detail;
    return `<div class="sel-head">
        <div class="sel-icon" style="--accent:${def.color}">${icon(def.icon)}</div>
        <div class="sel-titles">
          <div class="sel-title">${def.name}${lvBadge}</div>
          <div class="sel-sub">${def.en} · ${def.role}</div>
        </div>
        <button class="sel-close" data-act="close" title="关闭">${icon('close')}</button>
      </div>
      ${bars.join('')}
      ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
      <div class="panel-section" style="margin-top:6px;padding-top:8px">
        <div class="section-label">当前属性 <span class="tag">${def.placementLabel}</span></div>
        ${statsHTML}
      </div>
      <div class="panel-section"><div class="desc-text">${desc}</div></div>
      ${skillHTML}
      ${upgradeHTML}
      <div class="panel-section">
        ${restoreHTML}
        <button class="sell-btn" data-act="sell" data-tower="${tower.id}">${icon('close')} 撤下 · 返还 ${refund} 算力</button>
      </div>`;
  }

  enemyPanelHTML(e, game, phaseTxt) {
    const def = e.def;
    const st = game.state;
    const time = st.time;
    const badge = e.isBoss ? `<span class="lv boss-tag">BOSS · ${phaseTxt}</span>` : '';
    const threatDots = '◆'.repeat(def.threat) + '◇'.repeat(Math.max(0, 5 - def.threat));
    const chips = [];
    if (def.flags.flying) chips.push(`<span class="chip cyan">${icon('hotspot')} 飞行</span>`);
    if (e.blockTowerId != null) chips.push('<span class="chip amber">被阻挡</span>');
    if (e.tauntingId != null) chips.push('<span class="chip pink">被诱敌</span>');
    if (e.trappedUntil > time + 1e-6) chips.push(`<span class="chip pink">定身 ${Math.ceil(e.trappedUntil - time)}s</span>`);
    if (e.slowUntil > time + 1e-6) chips.push('<span class="chip">减速中</span>');
    if (e.trapVulnUntil > time + 1e-6) chips.push('<span class="chip pink">易伤 +30%</span>');
    if (e.siegeNodeCell != null) chips.push('<span class="chip red">攻击隔离节点</span>');
    if (e.armor > 0) chips.push(`<span class="chip amber">强化护甲 减伤 ${Math.round(e.armor * 100)}%</span>`);
    if (def.flags.stealth) chips.push(`<span class="chip purple">${icon('detect')} ${def.id === 'trojan' ? '已显形' : '已现形'}</span>`);
    const stats = [
      ['生命', e.maxHp], ['速度', def.speed.toFixed(2)], ['伤害', def.damage || '—'],
      ['攻击间隔', def.attackInterval ? `${def.attackInterval}s` : '—'], ['攻击距离', def.attackRange ? `${def.attackRange} 格` : '—'],
      ['阻挡容量', def.capacity || '—'],
      ['漏过代价', `−${def.leak}%`], ['击退奖励', `+${def.reward.compute} 算力${def.reward.intel ? ' / +' + def.reward.intel + ' 情报' : ''}`],
    ].map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('');
    return `<div class="sel-head">
        <div class="sel-icon" style="--accent:${def.color}">${icon(def.icon)}</div>
        <div class="sel-titles">
          <div class="sel-title">${def.name}${badge}</div>
          <div class="sel-sub">${def.en} · 威胁 ${threatDots}</div>
        </div>
        <button class="sel-close" data-act="close" title="关闭">${icon('close')}</button>
      </div>
      <div class="bar-row"><span class="bar-label">生命</span><div class="bar-track hp" data-bar="e_hp"><i></i></div><span class="bar-num" data-num="e_hp"></span></div>
      ${e.shield > 0 ? `<div class="bar-row" data-es><span class="bar-label">护盾</span><div class="bar-track shield" data-bar="e_shield"><i></i></div><span class="bar-num" data-num="e_shield"></span></div>` : ''}
      ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
      <div class="panel-section" style="margin-top:6px;padding-top:8px">
        <div class="section-label">威胁数据 <span class="tag">距出口 <b data-dist style="font-family:var(--mono);color:var(--cyan-2)">—</b></span></div>
        <div class="stat-grid">${stats}</div>
      </div>
      <div class="panel-section"><div class="section-label">行为特征</div><div class="desc-text">${def.behavior}</div></div>
      <div class="panel-section"><div class="section-label">应对建议</div><div class="desc-text"><b>${def.counter}</b></div></div>
      <div class="lore-box" style="--accent:${def.color}"><span class="lb-label">档案摘录</span>${def.lore}</div>`;
  }

  tilePanelHTML(cell, game) {
    const map = game.map;
    const st = game.state;
    const tile = map.tiles[cell];
    if (!tile) return '';
    const tdef = TERRAIN_DEFS[tile.baseType] || TERRAIN_DEFS.link;
    const time = st.time;
    const chips = [];
    let nodeHTML = '';
    if (tile.baseType === 'node') {
      const ns = st.nodeStates.get(cell);
      const node = map.nodes.find((n) => n.idx === cell);
      if (ns) {
        let stateTxt = '直通 · 可通行';
        let cls = 'green';
        if (ns.isoType === 'tower') {
          const tw = game.towerById(ns.isoId);
          stateTxt = `已隔离 · ${tw ? tw.def.name : '塔'}`; cls = 'amber';
        } else if (ns.isoType === 'isolator') {
          stateTxt = `已隔离 · 应急隔离器`; cls = 'amber';
        } else if (ns.cooldown > 0) {
          stateTxt = `再隔离冷却中 · ${Math.ceil(ns.cooldown)}s`; cls = 'dim';
        }
        chips.push(`<span class="chip ${cls}">${icon('node')} ${stateTxt}</span>`);
        let hpRow = '';
        if (ns.isoType) {
          let remain = '';
          if (ns.isoType === 'isolator' && ns.expiresAt != null) remain = ` · 剩余 ${Math.max(0, Math.ceil(ns.expiresAt - time))}s`;
          hpRow = `<div class="bar-row"><span class="bar-label">隔离耐久</span><div class="bar-track hp ${ns.hp / Math.max(1, ns.maxHp) <= 0.4 ? 'mid' : ''}"><i style="width:${Math.max(0, Math.min(100, (ns.hp / Math.max(1, ns.maxHp)) * 100))}%"></i></div><span class="bar-num">${Math.ceil(ns.hp)}/${ns.maxHp}${remain}</span></div>`;
        }
        nodeHTML = `<div class="panel-section">
          <div class="section-label">交换节点 #${node?.nodeId ?? ''} <span class="tag">${node?.name || ''}</span></div>
          ${hpRow}
          <div class="desc-text" style="margin-top:4px">节点被隔离时不可通行，所有入口与场上敌人会立即重新寻路；恢复直通后进入 12 秒再隔离冷却（Lv2 网闸可缩短至 8 秒）。</div>
        </div>`;
      }
    }
    // 哪些入口路线经过此格
    const routeRows = [];
    for (const en of map.entrances) {
      const rt = st.routes[en.entranceId];
      if (!rt || !rt.reachable) continue;
      const k = rt.path.indexOf(cell);
      if (k >= 0) {
        const col = (PALETTES[map.def.theme]?.entranceColors || ROUTE_COLORS)[en.entranceId] || ROUTE_COLORS[en.entranceId];
        routeRows.push(`<div class="stat" style="margin-top:4px"><span><span class="fc-dot" style="display:inline-block;background:${col};color:${col};margin-right:5px;width:7px;height:7px"></span>${en.entranceId} · ${en.name}</span><b>第 ${k + 1} 格 → ${rt.exitId || '?'}</b></div>`);
      }
    }
    for (const ex of map.exits) {
      if (ex.idx === cell) {
        const tcol = PALETTES[map.def.theme]?.exitColor || '#45d3ff';
        routeRows.push(`<div class="stat" style="margin-top:4px"><span><span class="fc-dot" style="display:inline-block;background:${tcol};color:${tcol};margin-right:5px;width:7px;height:7px"></span>出口 ${ex.exitId} · ${ex.name}</span><b>核心</b></div>`);
      }
    }
    const canDeploy = tdef.deploy && tdef.deploy !== '不可部署';
    const tempOld = st.terrain.tempOld?.has?.(cell);
    return `<div class="sel-head">
        <div class="sel-icon" style="--accent:var(--amber)">${icon(tdef.icon)}</div>
        <div class="sel-titles">
          <div class="sel-title">${tile.name || tdef.name}${tile.baseType === 'node' ? ` <span class="lv">节点 #${tile.nodeId}</span>` : ''}</div>
          <div class="sel-sub">${tdef.name} · 坐标 (${tile.x}, ${tile.y})${tempOld ? ' · 临时旧协议生效中' : ''}</div>
        </div>
        <button class="sel-close" data-act="close" title="关闭">${icon('close')}</button>
      </div>
      <div class="chips">${chips.join('')}</div>
      <div class="panel-section" style="margin-top:4px;padding-top:8px">
        <div class="section-label">地形说明 <span class="tag">${canDeploy ? '可部署' : '不可部署'}</span></div>
        <div class="desc-text">${tdef.description}</div>
        <div class="chips" style="margin-bottom:0">${canDeploy ? `<span class="chip green">${icon('check')} ${tdef.deploy}</span>` : '<span class="chip dim">不可部署</span>'}</div>
      </div>
      ${nodeHTML}
      <div class="panel-section">
        <div class="section-label">经过此格的路线 <span class="tag">动态路由</span></div>
        ${routeRows.length ? routeRows.join('') : '<div class="desc-text">当前没有入口路线经过此格。</div>'}
      </div>`;
  }

  // ------------------------------------------------------------------ 弹窗
  openModal(html, kind = 'generic', opts = {}) {
    this._modalKind = kind;
    this.modalRoot.innerHTML = `<div class="modal-backdrop"></div><div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
    this.modalRoot.classList.add('open');
  }

  closeModal() {
    this.modalRoot.classList.remove('open');
    this.modalRoot.innerHTML = '';
    this._modalKind = null;
  }

  get modalOpen() { return this.modalRoot.classList.contains('open'); }
  get modalKind() { return this._modalKind; }

  openPauseHTML(game, app) {
    const st = game.state;
    const def = st.mapDef;
    return `<button class="modal-close" data-act="resume" title="继续">${icon('close')}</button>
      <div class="modal-head"><div class="mh-icon">${icon('pause')}</div><div><div class="modal-title">已暂停</div><div class="modal-sub">${def.name} · ${def.network} · 第 ${Math.min(st.totalWaves, Math.max(1, st.waveIndex + 1))} / ${st.totalWaves} 波</div></div></div>
      <div class="modal-body">
        <div class="report-grid">
          <div class="report-stat"><span>中枢完整度</span><b class="good">${Math.ceil(st.integrity)}%</b></div>
          <div class="report-stat"><span>已击退威胁</span><b>${st.stats.kills}</b></div>
        </div>
        <div class="settings-hint" style="margin-top:10px">暂停期间战斗模拟完全停止。可以查看图鉴或调整声音；按 <kbd>空格</kbd> 或 <kbd>Esc</kbd> 继续。</div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" data-act="resume">继续战斗</button>
        <button class="btn btn-ghost" data-act="restart">${icon('restart')} 重新开始本图</button>
        <button class="btn btn-ghost" data-act="open-codex">${icon('book')} 图鉴</button>
        <button class="btn btn-ghost" data-act="open-settings">${icon('settings')} 声音设置</button>
        <button class="btn btn-ghost" data-act="levels">返回关卡选择</button>
        <button class="btn btn-danger" data-act="menu">返回主菜单</button>
      </div>`;
  }

  settingsHTML(audio, from = 'menu') {
    const pct = (v) => Math.round(v * 100);
    const slider = (key, label) => `<div class="setting-row"><label>${label}</label><input type="range" min="0" max="100" value="${pct(audio.vol[key])}" data-vol="${key}"><span class="setting-val" data-volval="${key}">${pct(audio.vol[key])}%</span></div>`;
    return `<button class="modal-close" data-act="close-settings" title="关闭">${icon('close')}</button>
      <div class="modal-head"><div class="mh-icon">${icon('settings')}</div><div><div class="modal-title">声音设置</div><div class="modal-sub">全部音乐与音效由浏览器实时合成，无任何外部音频文件</div></div></div>
      <div class="modal-body">
        ${slider('master', '主音量')}
        ${slider('music', '音乐音量')}
        ${slider('sfx', '音效音量')}
        <div class="setting-row"><label>静音</label><button class="toggle-btn ${audio.muted ? 'on' : ''}" data-act="toggle-mute" data-from="${from}">${audio.muted ? '已静音 · 点击取消' : '未静音 · 点击静音'}</button><span style="flex:1"></span></div>
        <div class="settings-hint" style="margin-top:8px">菜单播放主题音乐与三张战场的环境氛围；战斗中切换为对应战场的程序化配乐。设置会自动保存到本机。</div>
      </div>
      <div class="modal-actions"><button class="btn btn-primary" data-act="close-settings">完成</button></div>`;
  }

  reportHTML(game) {
    const st = game.state;
    const s = st.stats;
    const win = st.phase === 'won';
    const integ = Math.max(0, Math.round(st.integrity));
    const def = st.mapDef;
    const grade = !win ? '—' : integ >= 90 ? 'S' : integ >= 75 ? 'A' : integ >= 55 ? 'B' : 'C';
    const stat = (label, val, cls = '') => `<div class="report-stat"><span>${label}</span><b class="${cls}">${val}</b></div>`;
    return `<div class="modal-head ${win ? 'win' : 'lose'}">
        <div class="mh-icon">${icon(win ? 'shield' : 'skull')}</div>
        <div><div class="modal-title">${win ? '防线守住了' : '防线失守'}</div><div class="modal-sub">${def.name} · ${def.network} · 事件报告</div></div>
      </div>
      <div class="modal-body">
        <div class="report-banner ${win ? 'win' : 'lose'}">
          <div><div class="rb-label">${win ? `中枢完整度 · 评级 ${grade}` : '中枢完整度'}</div><div class="rb-score">${integ}<span style="font-size:16px">%</span></div></div>
          <div class="rb-text">${win
            ? `全部 <b>${st.totalWaves}</b> 波威胁已被清除，汐域中枢保持安全。<br>击退 <b>${s.kills}</b> 个威胁，改写路由 <b>${s.routeChanges}</b> 次。`
            : `第 <b>${Math.min(st.totalWaves, st.waveIndex + 1)}</b> 波失守，中枢完整度归零。<br>已清除 <b>${s.wavesCleared}</b> / ${st.totalWaves} 波，击退 <b>${s.kills}</b> 个威胁。`}</div>
        </div>
        <div class="report-sub">战斗统计</div>
        <div class="report-grid">
          ${stat('击退威胁', s.kills, 'good')}
          ${stat('漏过威胁', s.leaks, s.leaks > 0 ? 'bad' : '')}
          ${stat('漏过损失完整度', `−${Math.round(s.leakedDamage)}%`, s.leakedDamage > 0 ? 'bad' : '')}
          ${stat('清除波次', `${s.wavesCleared} / ${st.totalWaves}`, 'good')}
          ${stat('部署防线塔', s.towersBuilt)}
          ${stat('失去防线塔', s.towersLost, s.towersLost > 0 ? 'warn' : '')}
          ${stat('改写路由', s.routeChanges)}
          ${stat('节点隔离次数', s.isolations)}
          ${stat('释放技能', s.skillsUsed)}
          ${stat('使用道具', s.itemsUsed)}
          ${stat('载荷命中', s.payloadHits, s.payloadHits > 0 ? 'warn' : '')}
          ${stat('击溃 Boss', s.bossesKilled, s.bossesKilled > 0 ? 'good' : '')}
          ${stat('累计获得算力', `+${Math.round(s.computeEarned)}`)}
          ${stat('累计获得情报', `+${Math.round(s.intelEarned)}`)}
        </div>
      </div>
      <div class="modal-actions">
        <button class="btn btn-primary" data-act="retry">${icon('restart')} 再战一次</button>
        <button class="btn btn-ghost" data-act="levels">返回关卡选择</button>
        <button class="btn btn-ghost" data-act="menu">主菜单</button>
      </div>`;
  }

  // ------------------------------------------------------------------ 记录
  _loadBest() {
    if (this._bestCache) return this._bestCache;
    let data = {};
    try { data = JSON.parse(localStorage.getItem(BEST_KEY) || '{}') || {}; } catch (e) { data = {}; }
    this._bestCache = data;
    return data;
  }

  getBest(mapId) {
    return this._loadBest()[mapId] || null;
  }

  recordBest(mapId, integrity, wavesCleared) {
    const data = this._loadBest();
    const prev = data[mapId];
    if (!prev || integrity > prev.integrity) {
      data[mapId] = { integrity: Math.round(integrity), wavesCleared, date: Date.now() };
      try { localStorage.setItem(BEST_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
    }
  }

  // ------------------------------------------------------------------ 静音 / 设置同步
  setMuteState(muted) {
    for (const id of ['btn-mute', 'btn-mute-menu']) {
      const el = $(id);
      if (!el) continue;
      el.classList.toggle('muted', muted);
      const icEl = el.querySelector('[data-ic]');
      if (icEl) icEl.innerHTML = icon(muted ? 'mute' : 'sound');
    }
    const lab = $('mute-menu-label');
    if (lab) lab.textContent = muted ? '已静音' : '静音';
  }

  syncSettingsModal(audio) {
    if (this._modalKind !== 'settings') return;
    for (const key of ['master', 'music', 'sfx']) {
      const inp = this.modalRoot.querySelector(`[data-vol="${key}"]`);
      const val = this.modalRoot.querySelector(`[data-volval="${key}"]`);
      if (inp) inp.value = String(Math.round(audio.vol[key] * 100));
      if (val) val.textContent = `${Math.round(audio.vol[key] * 100)}%`;
    }
    const btn = this.modalRoot.querySelector('[data-act="toggle-mute"]');
    if (btn) {
      btn.classList.toggle('on', audio.muted);
      btn.textContent = audio.muted ? '已静音 · 点击取消' : '未静音 · 点击静音';
    }
    this.setMuteState(audio.muted);
  }

  updateMenuTicker(game) {
    const el = $('menu-ticker');
    if (!el || !game) return;
    const def = game.state.mapDef;
    const boss = ENEMY_DEFS[def.boss];
    const html = `实时演示 · <b>${def.name}</b> / ${def.network} · Boss「<b>${boss.name}</b>」 · 波次 ${def.waves} · 环境声「${def.ambient}」`;
    if (this._tickerHTML !== html) { this._tickerHTML = html; el.innerHTML = html; }
  }
}

function HELpCamera() {
  return HELP_TEXT.camera.map(([k, v]) => [k.replace('Home / 重置视角按钮', 'Home'), v.replace('回到默认全景视角', '立即回到默认全景视角')]);
}