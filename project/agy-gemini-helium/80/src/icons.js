/* 《浮空群岛传说》 Bespoke Inline SVG Icon & Emblem Library — ZERO Emoji */
import { ELEMENTS, RARITIES } from './data.js';

export function brandCrestSvg(cls = 'title-crest-svg') {
  return `<svg class="${cls}" viewBox="0 0 260 160" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <defs>
      <linearGradient id="bc-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff4c8"/>
        <stop offset="55%" stop-color="#e2b44f"/>
        <stop offset="100%" stop-color="#9e6d1c"/>
      </linearGradient>
      <linearGradient id="bc-sky" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#7fd3ff"/>
        <stop offset="100%" stop-color="#1f6bb8"/>
      </linearGradient>
    </defs>
    <!-- Airship / Skyfarer Wings -->
    <path d="M130 82 L56 46 L22 60 L66 78 L34 86 L84 96 L58 110 L112 104 Z" fill="url(#bc-gold)" opacity="0.92"/>
    <path d="M130 82 L204 46 L238 60 L194 78 L226 86 L176 96 L202 110 L148 104 Z" fill="url(#bc-gold)" opacity="0.92"/>
    <!-- Inner wing filigree -->
    <path d="M126 84 L68 58 L46 64 L82 80" stroke="#10203a" stroke-width="2" fill="none" opacity="0.5"/>
    <path d="M134 84 L192 58 L214 64 L178 80" stroke="#10203a" stroke-width="2" fill="none" opacity="0.5"/>
    <!-- Outer compass ring -->
    <circle cx="130" cy="82" r="46" stroke="url(#bc-gold)" stroke-width="3.5" fill="#0d1d36"/>
    <circle cx="130" cy="82" r="38" stroke="#f5d987" stroke-width="1" stroke-dasharray="4 4" fill="none"/>
    <!-- Floating island silhouette inside emblem -->
    <path d="M104 86 L156 86 L146 101 L136 96 L130 112 L123 98 L113 102 Z" fill="url(#bc-gold)" opacity="0.88"/>
    <path d="M110 86 Q130 72 150 86 Z" fill="url(#bc-sky)" opacity="0.9"/>
    <!-- Morningstar 4-point star -->
    <path d="M130 16 L137 68 L178 82 L137 94 L130 144 L123 94 L82 82 L123 68 Z" fill="url(#bc-gold)"/>
    <path d="M130 34 L134 74 L162 82 L134 88 L130 124 L126 88 L98 82 L126 74 Z" fill="#fff7da"/>
    <circle cx="130" cy="82" r="6" fill="#2b8be0" stroke="#fff7da" stroke-width="2"/>
  </svg>`;
}

export function astrolabeSvg(cls = 'title-astrolabe') {
  const ticks = [];
  for (let i = 0; i < 36; i++) {
    const a = (i * 10 * Math.PI) / 180;
    const r1 = i % 3 === 0 ? 390 : 408;
    const r2 = 424;
    ticks.push(`<line x1="${(450 + Math.cos(a) * r1).toFixed(1)}" y1="${(450 + Math.sin(a) * r1).toFixed(1)}" x2="${(450 + Math.cos(a) * r2).toFixed(1)}" y2="${(450 + Math.sin(a) * r2).toFixed(1)}" stroke="#f2cf78" stroke-width="${i % 3 === 0 ? 2.5 : 1}"/>`);
  }
  return `<svg class="${cls}" viewBox="0 0 900 900" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle cx="450" cy="450" r="428" stroke="#dfb04b" stroke-width="1.5"/>
    <circle cx="450" cy="450" r="384" stroke="#dfb04b" stroke-width="1" stroke-dasharray="10 8"/>
    <circle cx="450" cy="450" r="312" stroke="#f5dc93" stroke-width="1.8" opacity="0.7"/>
    <circle cx="450" cy="450" r="240" stroke="#dfb04b" stroke-width="1" stroke-dasharray="4 10"/>
    <ellipse cx="450" cy="450" rx="384" ry="150" transform="rotate(-24 450 450)" stroke="#8ad6ff" stroke-width="1.4" opacity="0.65"/>
    <ellipse cx="450" cy="450" rx="384" ry="150" transform="rotate(24 450 450)" stroke="#f5dc93" stroke-width="1.2" opacity="0.5"/>
    <path d="M450 32 L462 438 L868 450 L462 462 L450 868 L438 462 L32 450 L438 438 Z" stroke="#f2cf78" stroke-width="1.2" opacity="0.45"/>
    ${ticks.join('')}
    <polygon points="450,126 774,450 450,774 126,450" stroke="#f2cf78" stroke-width="1.2" opacity="0.55"/>
    <polygon points="450,220 680,450 450,680 220,450" stroke="#8ad6ff" stroke-width="1" opacity="0.4"/>
  </svg>`;
}

export function elementIcon(elId, size = 18) {
  const c = ELEMENTS[elId]?.color || '#fff';
  const paths = {
    fire:  `<path d="M12 2.2C14.8 6.4 19 8.9 19 14a7 7 0 1 1-14 0c0-3.1 1.7-5.6 3.5-7.4-.2 2.1.7 3.5 2.1 4.2C10.5 7.9 11.2 4.9 12 2.2Z" fill="${c}"/><path d="M12 10.6c1.5 2 2.6 3.2 2.6 5.2a2.6 2.6 0 1 1-5.2 0c0-1.6 1.2-3 2.6-5.2Z" fill="#fff3c4"/>`,
    water: `<path d="M12 2.5C15.8 7.8 19 11.1 19 14.5a7 7 0 1 1-14 0c0-3.4 3.2-6.7 7-12Z" fill="${c}"/><path d="M8.5 14.5a3.5 3.5 0 0 0 5.5 2.9" stroke="#d9f5ff" stroke-width="2" stroke-linecap="round" fill="none"/>`,
    earth: `<polygon points="12,2.5 20.5,7.4 20.5,16.6 12,21.5 3.5,16.6 3.5,7.4" fill="${c}"/><polygon points="12,6.2 17,14.8 7,14.8" fill="#ffe7bd"/>`,
    wind:  `<path d="M4 9.5h11a3 3 0 1 0-3-3" stroke="${c}" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M3 13.5h14.5a2.8 2.8 0 1 1-2.8 2.8" stroke="${c}" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M6.5 17.5h5" stroke="#c8ffe8" stroke-width="2" stroke-linecap="round"/>`,
    light: `<path d="M12 2 L14.4 9.2 L22 12 L14.4 14.8 L12 22 L9.6 14.8 L2 12 L9.6 9.2 Z" fill="${c}"/><circle cx="12" cy="12" r="2.6" fill="#fffbe0"/>`,
    dark:  `<path d="M16.5 3.5A8.8 8.8 0 1 0 20.5 16a7 7 0 1 1-4-12.5Z" fill="${c}"/><polygon points="16.5,7 17.6,9.5 20,10.2 17.6,11.2 16.5,13.6 15.4,11.2 13,10.2 15.4,9.5" fill="#f0d9ff"/>`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${paths[elId] || paths.wind}</svg>`;
}

export function elementBadge(elId, extraText = '') {
  const el = ELEMENTS[elId] || ELEMENTS.wind;
  return `<span class="el-badge el-${el.id}">${elementIcon(el.id, 15)}<span>${extraText || el.name}</span></span>`;
}

export function weaponIcon(wpId, size = 20, color = '#f5d987') {
  const p = {
    sword:      `<path d="M19.5 4.5 L9.5 14.5 M16 4 L20 4 L20 8 M6.5 11.5 L12.5 17.5 M8 16 L4.5 19.5 M4 16.5 L7.5 20" stroke="${color}" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,
    spear:      `<path d="M4.5 19.5 L16 8 M13 5.5 L20 4 L18.5 11 L15.5 8.5 Z" fill="${color}" stroke="${color}" stroke-width="1.6" stroke-linejoin="round"/><path d="M9.5 11.5 L12.5 14.5" stroke="#fff3c4" stroke-width="1.8"/>`,
    staff:      `<path d="M5 19.5 L15.5 9" stroke="${color}" stroke-width="2.3" stroke-linecap="round"/><circle cx="17.2" cy="6.8" r="3.8" stroke="${color}" stroke-width="2"/><polygon points="17.2,4.4 19,6.8 17.2,9.2 15.4,6.8" fill="#8ad6ff"/>`,
    axe:        `<path d="M5 19.5 L17.5 7" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/><path d="M12.5 4.5 C16.5 4 20 7.2 19.5 12 C16.8 11.5 14.5 10 13.5 8 C12.5 7 12.2 5.8 12.5 4.5Z" fill="${color}"/>`,
    twinblades: `<path d="M19 4 L9 15 M5 4 L15 15 M7 16 L4 19.5 M17 16 L20 19.5 M6.5 12.5 L11 16.5 M17.5 12.5 L13 16.5" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`,
    dualgun:    `<path d="M4 9h10l1.5 2.5h-4l-1.5 5H7.5L9 11.5H4Z M11 13h9l1 2.2h-3.5l-1 4.3h-2.3l1-4.3H11Z" fill="${color}"/>`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p[wpId] || p.sword}</svg>`;
}

export function questTypeIcon(typeId, size = 34, color = '#f5d987') {
  const p = {
    boss:    `<path d="M12 2.5 L15.5 7 L20.5 6 L18 11.5 L21 15 L15.5 16.5 L12 21.5 L8.5 16.5 L3 15 L6 11.5 L3.5 6 L8.5 7 Z" stroke="${color}" stroke-width="2" fill="rgba(239,87,59,0.28)"/><path d="M9 11.5 L12 8.5 L15 11.5 L12 15 Z" fill="${color}"/>`,
    escort:  `<path d="M3 14 L10 9 L19 9 L22 12 L18 15 L6 15 Z" fill="rgba(92,180,242,0.25)" stroke="${color}" stroke-width="1.8"/><path d="M9 9 L11 4 L15 9" stroke="${color}" stroke-width="1.8" fill="none"/><path d="M4 18.5 Q12 16 20 18.5" stroke="${color}" stroke-width="1.5" stroke-dasharray="3 2" fill="none"/>`,
    explore: `<circle cx="12" cy="12" r="8.5" stroke="${color}" stroke-width="1.8" fill="rgba(223,176,75,0.14)"/><polygon points="12,5.5 14.2,12 12,18.5 9.8,12" fill="${color}"/><circle cx="12" cy="12" r="1.8" fill="#0d1d36"/>`,
    swarm:   `<path d="M6 6 L18 18 M18 6 L6 18 M12 3 L12 21" stroke="${color}" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="3.5" fill="#0d1d36" stroke="${color}" stroke-width="2"/>`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p[typeId] || p.boss}</svg>`;
}

export function skillIcon(iconId, size = 28, color = '#ffe599') {
  const p = {
    slash:  `<path d="M4 19 C9 15 15 9 20 4 M7 20 C12 16 17 11 21 6" stroke="${color}" stroke-width="2.4" stroke-linecap="round"/><path d="M16 4 L20 4 L20 8" stroke="${color}" stroke-width="2"/>`,
    vortex: `<path d="M12 4a8 8 0 1 1-7.2 11.4 M12 7.5a4.5 4.5 0 1 1-4.1 6.4" stroke="${color}" stroke-width="2.2" stroke-linecap="round" fill="none"/><circle cx="12" cy="12" r="2" fill="${color}"/>`,
    gale:   `<path d="M3 10h12a3 3 0 1 0-3-3 M4 14.5h15a2.5 2.5 0 1 1-2.5 2.5 M7 19h8" stroke="${color}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`,
    shield: `<path d="M12 3 L20 6.5 V12.5 C20 17 16.2 20 12 21.5 C7.8 20 4 17 4 12.5 V6.5 Z" stroke="${color}" stroke-width="2" fill="rgba(255,229,153,0.16)"/><path d="M12 7 V16.5 M8 11.5 H16" stroke="${color}" stroke-width="1.8"/>`,
    flurry: `<path d="M4 14 L15 4 M7 18 L18 7 M11 20 L20 11" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>`,
    nova:   `<path d="M12 2 L14.5 9.5 L22 12 L14.5 14.5 L12 22 L9.5 14.5 L2 12 L9.5 9.5 Z" fill="${color}"/>`,
    thrust: `<path d="M3 20 L18 6 M13 5 L20 4 L19 11" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10 L14 16" stroke="${color}" stroke-width="1.8"/>`,
    meteor: `<circle cx="16.5" cy="15.5" r="4.5" fill="${color}"/><path d="M4 4 L13 12 M8 3 L15 10 M3 9 L11 16" stroke="${color}" stroke-width="2" stroke-linecap="round"/>`,
    buff:   `<path d="M12 4 L19 12 H14.5 V20 H9.5 V12 H5 Z" fill="${color}"/>`,
    water:  `<path d="M12 3 C16 8.5 19 12 19 15 a7 7 0 1 1-14 0 c0-3 3-6.5 7-12Z" fill="${color}"/>`,
    heal:   `<path d="M9.5 4 H14.5 V9.5 H20 V14.5 H14.5 V20 H9.5 V14.5 H4 V9.5 H9.5 Z" fill="${color}"/>`,
    tidal:  `<circle cx="12" cy="12" r="8" stroke="${color}" stroke-width="2" stroke-dasharray="4 3" fill="none"/><path d="M6 12 Q9 7 12 12 T18 12" stroke="${color}" stroke-width="2.2" fill="none"/>`,
    heavy:  `<path d="M5 19 L14 10 M11 5 C16 4 20 8 19 13 L11 11 Z" stroke="${color}" stroke-width="2" fill="rgba(255,229,153,0.35)"/>`,
    quake:  `<path d="M3 16 L8 9 L12 14 L16 6 L21 16 Z" stroke="${color}" stroke-width="2.2" fill="none"/><path d="M3 19 H21" stroke="${color}" stroke-width="2"/>`,
    shot:   `<circle cx="12" cy="12" r="7" stroke="${color}" stroke-width="2" fill="none"/><path d="M12 2 V6 M12 18 V22 M2 12 H6 M18 12 H22" stroke="${color}" stroke-width="2"/><circle cx="12" cy="12" r="2.2" fill="${color}"/>`,
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">${p[iconId] || p.slash}</svg>`;
}

export function rarityPips(rarityId) {
  const r = RARITIES[rarityId] || RARITIES.bronze;
  return `<span class="rar-pips rar-${r.id}">${'<i class="rar-pip"></i>'.repeat(r.pips)}</span>`;
}

/** Distinct heraldic crest medallion for each of the 6 skyfarers */
export function heroCrestSvg(hero, cls = 'hero-crest-lg') {
  const el = ELEMENTS[hero.element] || ELEMENTS.wind;
  const motifs = {
    'compass-wing': `<path d="M60 22 L70 50 L98 60 L70 70 L60 98 L50 70 L22 60 L50 50 Z" fill="${el.color}" opacity="0.28"/><path d="M32 62 Q46 38 60 54 Q74 38 88 62 Q74 68 60 88 Q46 68 32 62Z" stroke="${el.soft}" stroke-width="2.5" fill="none"/><path d="M60 24 L60 96" stroke="#fff4c8" stroke-width="3.2" stroke-linecap="round"/><polygon points="60,18 67,38 53,38" fill="#fff4c8"/>`,
    'flare-lance': `<path d="M60 18 L74 62 L60 100 L46 62 Z" fill="${el.color}" opacity="0.32"/><path d="M38 84 L82 32" stroke="#fff4c8" stroke-width="3.5" stroke-linecap="round"/><polygon points="88,24 72,30 82,42" fill="#ff9c87"/><path d="M60 28 C72 44 82 58 76 74 C70 64 60 66 56 54 C52 66 44 68 42 74 C38 56 48 44 60 28Z" fill="${el.color}" opacity="0.88"/>`,
    'tidal-astrolabe': `<circle cx="60" cy="60" r="30" stroke="${el.soft}" stroke-width="2" stroke-dasharray="6 4" fill="none"/><path d="M60 22 C74 44 84 56 84 70 A24 24 0 1 1 36 70 C36 56 46 44 60 22Z" fill="${el.color}" opacity="0.45"/><path d="M40 68 Q50 54 60 68 T80 68" stroke="#e4f7ff" stroke-width="2.8" fill="none"/><circle cx="60" cy="48" r="5" fill="#fff4c8"/>`,
    'mountain-crest': `<polygon points="60,24 94,86 26,86" fill="${el.color}" opacity="0.38" stroke="${el.soft}" stroke-width="2.5"/><polygon points="60,42 80,86 40,86" fill="#0d1d36" opacity="0.6"/><path d="M46 36 L74 36 L68 58 L60 68 L52 58 Z" stroke="#fff4c8" stroke-width="2.5" fill="rgba(210,150,66,0.45)"/><path d="M60 26 V94" stroke="#fff4c8" stroke-width="3"/>`,
    'eclipse-crescent': `<path d="M72 24 A38 38 0 1 0 84 86 A30 30 0 1 1 72 24Z" fill="${el.color}" opacity="0.72"/><path d="M36 32 L84 88 M84 32 L36 88" stroke="#fff4c8" stroke-width="2.6" stroke-linecap="round"/><polygon points="60,36 66,54 84,60 66,66 60,84 54,66 36,60 54,54" fill="${el.soft}" opacity="0.5"/>`,
    'solar-crosshair': `<circle cx="60" cy="60" r="28" stroke="${el.color}" stroke-width="2.6" fill="rgba(247,214,89,0.16)"/><path d="M60 16 L67 48 L104 60 L67 72 L60 104 L53 72 L16 60 L53 48 Z" fill="${el.soft}" opacity="0.78"/><circle cx="60" cy="60" r="8" fill="#fffdf0" stroke="${el.color}" stroke-width="2.5"/>`,
  };
  return `<svg class="${cls}" viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <polygon points="60,4 108,32 108,88 60,116 12,88 12,32" fill="#0d1b33" stroke="${el.color}" stroke-width="3"/>
    <polygon points="60,11 101,35 101,85 60,109 19,85 19,35" fill="none" stroke="#f2cf78" stroke-width="1.2" opacity="0.72"/>
    ${motifs[hero.motif] || motifs['compass-wing']}
    <text x="60" y="101" text-anchor="middle" fill="#fff4d6" font-family="Liberation Serif, serif" font-size="11" letter-spacing="2" opacity="0.9">${hero.en}</text>
  </svg>`;
}

export function bossSigilSvg(elId = 'fire', size = 78) {
  const el = ELEMENTS[elId] || ELEMENTS.fire;
  return `<svg width="${size}" height="${size}" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <polygon points="50,3 92,26 92,74 50,97 8,74 8,26" fill="#231012" stroke="${el.color}" stroke-width="3"/>
    <polygon points="50,10 85,30 85,70 50,90 15,70 15,30" fill="none" stroke="#f5c96a" stroke-width="1.2" opacity="0.7"/>
    <!-- Dragon Crown Horns & Maw Motif -->
    <path d="M50 18 L60 36 L78 24 L70 48 L82 60 L62 62 L50 82 L38 62 L18 60 L30 48 L22 24 L40 36 Z" fill="${el.color}" opacity="0.88"/>
    <path d="M50 28 L57 44 L68 42 L59 54 L66 64 L50 58 L34 64 L41 54 L32 42 L43 44 Z" fill="#fff2b8"/>
    <circle cx="42" cy="48" r="3" fill="#240b0b"/>
    <circle cx="58" cy="48" r="3" fill="#240b0b"/>
  </svg>`;
}

export function lockReticleSvg() {
  return `<svg width="248" height="248" viewBox="0 0 248 248" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <circle class="lr-ring-outer" cx="124" cy="124" r="96" stroke="#f7da84" stroke-width="1.8" stroke-dasharray="28 16" opacity="0.78"/>
    <circle class="lr-ring-inner" cx="124" cy="124" r="62" stroke="#8be0ff" stroke-width="1.5" stroke-dasharray="10 10" opacity="0.72"/>
    <path d="M124 8 V38 M124 210 V240 M8 124 H38 M210 124 H240" stroke="#ffe599" stroke-width="2.8"/>
    <polygon points="124,26 130,42 118,42" fill="#ffe599"/>
    <polygon points="124,222 130,206 118,206" fill="#ffe599"/>
    <polygon points="26,124 42,118 42,130" fill="#ffe599"/>
    <polygon points="222,124 206,118 206,130" fill="#ffe599"/>
    <polygon points="124,114 134,124 124,134 114,124" stroke="#8be0ff" stroke-width="2" fill="rgba(53,178,240,0.2)"/>
  </svg>`;
}

export function linkDialSvg() {
  return `<svg width="146" height="146" viewBox="0 0 146 146" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;inset:0;">
    <circle cx="73" cy="73" r="64" stroke="rgba(255,255,255,0.12)" stroke-width="8"/>
    <circle cx="73" cy="73" r="54" stroke="rgba(223,176,75,0.28)" stroke-width="1" stroke-dasharray="4 4"/>
    <circle id="link-arc-circle" cx="73" cy="73" r="64" stroke="#35b2f0" stroke-width="8"
      stroke-dasharray="402.12" stroke-dashoffset="402.12" stroke-linecap="butt"
      transform="rotate(-90 73 73)"/>
  </svg>`;
}

export function chestSvg(rarityId, openAmount = 0) {
  const r = RARITIES[rarityId] || RARITIES.bronze;
  const trim = rarityId === 'gold' ? '#fff0a8' : rarityId === 'silver' ? '#e8f1fb' : '#f0be96';
  const body = rarityId === 'gold' ? '#7b490c' : rarityId === 'silver' ? '#2c415c' : '#52301b';
  const body2 = rarityId === 'gold' ? '#c98a1e' : rarityId === 'silver' ? '#587294' : '#85502e';
  const lidShift = -openAmount * 22;
  const lidTilt = -openAmount * 18;
  const glowOp = Math.min(1, openAmount * 1.4).toFixed(2);
  return `<svg width="146" height="112" viewBox="0 0 146 112" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <!-- Glow inside chest when opening -->
    <ellipse cx="73" cy="54" rx="48" ry="20" fill="${trim}" opacity="${glowOp}"/>
    <!-- Chest Base -->
    <path d="M22 52 H124 V98 H22 Z" fill="${body}" stroke="${trim}" stroke-width="3"/>
    <path d="M22 68 H124 M46 52 V98 M100 52 V98" stroke="${r.color}" stroke-width="6"/>
    <path d="M22 52 H124 V98 H22 Z" fill="none" stroke="${trim}" stroke-width="2"/>
    <rect x="64" y="60" width="18" height="22" fill="${trim}" stroke="#1b1815" stroke-width="2"/>
    <circle cx="73" cy="70" r="3.5" fill="#1b1815"/>
    <!-- Lid (animates open) -->
    <g transform="translate(73 ${52 + lidShift}) rotate(${lidTilt}) translate(-73 -52)">
      <path d="M18 52 L28 24 H118 L128 52 Z" fill="${body2}" stroke="${trim}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M46 24 L42 52 M100 24 L104 52" stroke="${r.color}" stroke-width="6"/>
      ${rarityId === 'gold' ? `<polygon points="73,14 81,28 73,42 65,28" fill="#fff7cc" stroke="#9b6612" stroke-width="2"/>` : `<polygon points="73,28 79,38 73,48 67,38" fill="${trim}"/>`}
    </g>
    <!-- Shadow -->
    <ellipse cx="73" cy="103" rx="58" ry="5" fill="rgba(0,0,0,0.45)"/>
  </svg>`;
}

export function itemMiniIcon(iconType, rarityId) {
  const c = RARITIES[rarityId]?.hi || '#ffe599';
  const map = {
    ore:   `<polygon points="12,3 20,9 17,20 7,20 4,9" fill="${c}"/>`,
    scale: `<path d="M12 3 C18 7 19 15 12 21 C5 15 6 7 12 3Z" fill="${c}"/>`,
    sigil: `<polygon points="12,2 21,7 21,17 12,22 3,17 3,7" stroke="${c}" stroke-width="2" fill="rgba(255,255,255,0.12)"/><circle cx="12" cy="12" r="3" fill="${c}"/>`,
    core:  `<polygon points="12,2 15,9 22,12 15,15 12,22 9,15 2,12 9,9" fill="${c}"/><circle cx="12" cy="12" r="3" fill="#fff"/>`,
  };
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">${map[iconType] || map.sigil}</svg>`;
}

export function cursorSvg() {
  return `<svg id="tour-cursor-pointer" width="38" height="38" viewBox="0 0 38 38" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path d="M4 3 L32 14 L18 19 L13 33 Z" fill="#fff6da" stroke="#13223b" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M9 8 L24 14 L16 17 L13 24 Z" fill="#e2b046"/>
  </svg>`;
}

export function compassIcon(size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" stroke="#f5d987" stroke-width="1.8"/>
    <polygon points="12,4 14.8,12 12,20 9.2,12" fill="#f5d987"/>
    <circle cx="12" cy="12" r="2" fill="#0c192e"/>
  </svg>`;
}
