import { ELEMENTS, RARITIES, WEAPON_TYPES, TRAITS, STAT_META, roman, sigilStats } from './data.js';
import { icon } from './icons.js';

export const q = (sel, root = document) => root.querySelector(sel);
export const qa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

export function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}
export function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
export function clamp(v, a = 0, b = 1) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function invLerp(a, b, v) { return clamp((v - a) / (b - a)); }
export function easeOutCubic(t) { t = clamp(t); return 1 - Math.pow(1 - t, 3); }
export function easeInOutCubic(t) { t = clamp(t); return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
export function easeOutExpo(t) { t = clamp(t); return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); }
export function easeOutBack(t) { t = clamp(t); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }
export function smoothstep(a, b, v) { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }
export function range(t, a, b) { return t >= a && t < b; }
export function blink(t, speed = 2, lo = 0.35, hi = 1) { return lerp(lo, hi, (Math.sin(t * speed * Math.PI * 2) + 1) / 2); }

export function seededRandom(seed = 1) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647, (s - 1) / 2147483646);
}

export function elementStyle(elKey) {
  const e = typeof elKey === 'string' ? ELEMENTS[elKey] : elKey;
  if (!e) return '';
  return `--el:${e.color};--el-soft:${e.soft};--el-line:${e.line};--el-dark:${e.dark}`;
}

export function elChip(elKey, opts = {}) {
  const e = ELEMENTS[elKey] || ELEMENTS.wind;
  const only = opts.only ? ' only' : '';
  const cls = opts.className ? ' ' + opts.className : '';
  const text = opts.only ? '' : `<span>${esc(opts.label || e.name)}</span>`;
  return `<span class="el-chip${only}${cls}" style="${elementStyle(e)}" title="${e.name}属性">${icon(e.icon)}${text}</span>`;
}

export function elMedallion(elKey, cls = '') {
  const e = ELEMENTS[elKey] || ELEMENTS.wind;
  return `<span class="el-medallion ${cls}" style="${elementStyle(e)}">${icon(e.icon)}</span>`;
}

export function rarityTag(rarityKey, text) {
  const r = RARITIES[rarityKey] || RARITIES.bronze;
  return `<span class="rarity-tag rarity-${r.key}"><i class="rarity-gem"></i>${esc(text ?? r.name)}</span>`;
}

export function charEmblem(char, size = 86, extraClass = '') {
  const e = ELEMENTS[char.element];
  const w = WEAPON_TYPES[char.weapon];
  return `<span class="char-emblem ${extraClass}" style="${elementStyle(e)};--em-size:${size}px" aria-hidden="true">
    <span class="char-initial">${esc(char.name[0])}</span>
    <span class="char-el">${icon(e.icon)}</span>
    <span class="char-weapon">${icon(w.icon)}</span>
  </span>`;
}

export function weaponChip(char, label) {
  const w = WEAPON_TYPES[char.weapon];
  return `<span class="weapon-chip">${icon(w.icon)}<span>${esc(label || w.name)}</span></span>`;
}

export function starField(count = 70, seed = 7) {
  const rnd = seededRandom(seed);
  let out = '';
  for (let i = 0; i < count; i++) {
    const sz = 1 + rnd() * 2.2;
    out += `<i style="left:${(rnd() * 100).toFixed(2)}%;top:${(rnd() * 68).toFixed(2)}%;width:${sz.toFixed(1)}px;height:${sz.toFixed(1)}px;opacity:${(0.2 + rnd() * 0.75).toFixed(2)};animation-delay:${(rnd() * 5).toFixed(2)}s"></i>`;
  }
  return `<div class="stars-field" aria-hidden="true">${out}</div>`;
}

export function astrolabeSVG(className = '') {
  const ticks = Array.from({ length: 48 }, (_, i) => {
    const a = i * 7.5 * Math.PI / 180;
    const r1 = i % 4 === 0 ? 212 : 224;
    const r2 = 240;
    return `<line x1="${(300 + Math.cos(a) * r1).toFixed(1)}" y1="${(300 + Math.sin(a) * r1).toFixed(1)}" x2="${(300 + Math.cos(a) * r2).toFixed(1)}" y2="${(300 + Math.sin(a) * r2).toFixed(1)}"/>`;
  }).join('');
  const rays = Array.from({ length: 16 }, (_, i) => {
    const a = i * 22.5 * Math.PI / 180;
    const len = i % 2 === 0 ? 168 : 108;
    return `<line x1="300" y1="300" x2="${(300 + Math.cos(a) * len).toFixed(1)}" y2="${(300 + Math.sin(a) * len).toFixed(1)}" opacity="${i % 2 === 0 ? .65 : .32}"/>`;
  }).join('');
  return `<svg class="astrolabe ${className}" viewBox="0 0 600 600" fill="none" stroke="currentColor" aria-hidden="true">
    <circle cx="300" cy="300" r="282" stroke-width="1.2" opacity=".8"/>
    <circle cx="300" cy="300" r="240" stroke-width="1.6"/>
    <circle cx="300" cy="300" r="190" stroke-width=".8" stroke-dasharray="3 7" opacity=".85"/>
    <circle cx="300" cy="300" r="108" stroke-width="1"/>
    <circle cx="300" cy="300" r="56" stroke-width=".8" opacity=".7"/>
    <ellipse cx="300" cy="300" rx="278" ry="112" transform="rotate(-26 300 300)" stroke-width=".9" opacity=".55"/>
    <ellipse cx="300" cy="300" rx="278" ry="112" transform="rotate(34 300 300)" stroke-width=".9" opacity=".4"/>
    ${ticks}${rays}
    <path d="M300 38 318 282 562 300 318 318 300 562 282 318 38 300 282 282Z" fill="currentColor" stroke="none" opacity=".11"/>
    <path d="M300 30 316 284 570 300 316 316 300 570 284 316 30 300 284 284Z" stroke-width="1.1" opacity=".75"/>
  </svg>`;
}

export function showToast(text, ms = 1900) {
  const layer = q('#toast-layer');
  if (!layer) return;
  const node = document.createElement('div');
  node.className = 'toast';
  node.textContent = text;
  layer.appendChild(node);
  window.setTimeout(() => {
    node.classList.add('out');
    window.setTimeout(() => node.remove(), 270);
  }, ms);
}

export function statLabel(key) {
  return STAT_META.find(s => s.key === key) || { name: key, suffix: '', icon: 'spark' };
}

export function traitEffectText(trait, level) {
  const def = TRAITS[trait];
  if (!def) return '';
  return def.template.replace('每级', `Lv.${level} · 每级`);
}

export function sigilCardMeta(sigil) {
  const trait = TRAITS[sigil.trait];
  const stats = sigilStats(sigil);
  return {
    trait, stats,
    statsText: Object.entries(stats).map(([k, v]) => `${statLabel(k).name} +${v}${statLabel(k).suffix}`).join(' · '),
    roman: roman(sigil.level),
  };
}

export function renderSigilChip(sigil, opts = {}) {
  const { trait, statsText, roman: rm } = sigilCardMeta(sigil);
  const r = RARITIES[sigil.rarity];
  const iconName = trait?.icon || 'spark';
  return `<span class="sigil-inline rarity-${r.key}">${icon(iconName)}<b>${esc(sigil.trait)} ${rm}</b><em>${esc(statsText)}</em></span>`;
}

export function formatDelta(key, before, after) {
  const d = after - before;
  if (d === 0) return `<span class="delta flat">—</span>`;
  const meta = statLabel(key);
  return `<span class="delta ${d > 0 ? 'up' : 'down'}">${icon(d > 0 ? 'up' : 'down')}${d > 0 ? '+' : ''}${fmt(d)}${meta.suffix}</span>`;
}

export function pickTextByTime(text, t) {
  // Helper for deterministic typewriter effects (t = seconds, speed = chars/sec)
  return (speed = 28) => text.slice(0, Math.floor(clamp(t * speed, 0, text.length)));
}