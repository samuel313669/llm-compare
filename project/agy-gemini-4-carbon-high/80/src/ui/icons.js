// Custom SVG Icon & Ornament System for 《浮空群岛传说》(Legend of the Floating Isles)
// Strictly bespoke vector emblems — zero emojis, unified skyfaring astrolabe & JRPG crest aesthetic.

export const ELEMENT_META = {
  wind: {
    id: 'wind',
    name: '风',
    en: 'WIND',
    color: '#19C38A',
    bright: '#6FF7C8',
    deep: '#0B5E43',
    bg: 'rgba(25, 195, 138, 0.16)',
  },
  fire: {
    id: 'fire',
    name: '火',
    en: 'FIRE',
    color: '#EF4444',
    bright: '#FCA5A5',
    deep: '#7F1D1D',
    bg: 'rgba(239, 68, 68, 0.16)',
  },
  water: {
    id: 'water',
    name: '水',
    en: 'WATER',
    color: '#2B8AF7',
    bright: '#93C5FD',
    deep: '#153E75',
    bg: 'rgba(43, 138, 247, 0.16)',
  },
  earth: {
    id: 'earth',
    name: '土',
    en: 'EARTH',
    color: '#D98218',
    bright: '#FCD34D',
    deep: '#6B3B07',
    bg: 'rgba(217, 130, 24, 0.16)',
  },
  light: {
    id: 'light',
    name: '光',
    en: 'LIGHT',
    color: '#EAB308',
    bright: '#FEF08A',
    deep: '#713F12',
    bg: 'rgba(234, 179, 8, 0.18)',
  },
  dark: {
    id: 'dark',
    name: '暗',
    en: 'DARK',
    color: '#9D4EDD',
    bright: '#E0AAFF',
    deep: '#4A1575',
    bg: 'rgba(157, 78, 221, 0.17)',
  },
};

export const RARITY_META = {
  bronze: {
    id: 'bronze',
    name: '铜',
    en: 'BRONZE',
    color: '#C47D46',
    edge: '#E2A370',
    deep: '#5C3315',
    pips: 1,
  },
  silver: {
    id: 'silver',
    name: '银',
    en: 'SILVER',
    color: '#A8B8CC',
    edge: '#EEF4FA',
    deep: '#384759',
    pips: 2,
  },
  gold: {
    id: 'gold',
    name: '金',
    en: 'GOLD',
    color: '#E6AE32',
    edge: '#FFF0A8',
    deep: '#694606',
    pips: 3,
  },
};

export function svgElementIcon(elementId, size = 28) {
  const el = ELEMENT_META[elementId] || ELEMENT_META.wind;
  let inner = '';
  switch (elementId) {
    case 'wind':
      // Soaring twin-wing tempest crest inside a diamond seal
      inner = `
        <polygon points="16,2 30,16 16,30 2,16" fill="${el.deep}" stroke="${el.color}" stroke-width="1.8"/>
        <path d="M7 18 C10 10, 17 8, 25 10 C19 12, 15 15, 13 20 Z" fill="${el.bright}"/>
        <path d="M9 22 C13 16, 19 15, 25 17 C20 19, 16 22, 14 26 Z" fill="${el.color}"/>
        <circle cx="16" cy="15" r="2" fill="#FFFFFF"/>
      `;
      break;
    case 'fire':
      // Flame shield & triple crown blaze
      inner = `
        <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="${el.deep}" stroke="${el.color}" stroke-width="1.8"/>
        <path d="M16 5 C19 11, 24 13, 23 19 C23 24, 20 27, 16 27 C12 27, 9 24, 9 19 C9 15, 12 13, 13 10 C13 13, 15 13, 16 5 Z" fill="${el.color}"/>
        <path d="M16 12 C18 16, 20 17, 19 21 C19 24, 17.5 25.5, 16 25.5 C14.5 25.5, 13 24, 13 21 C13 18, 15 16, 16 12 Z" fill="${el.bright}"/>
      `;
      break;
    case 'water':
      // Sapphire crest with tidal crescent & droplet
      inner = `
        <circle cx="16" cy="16" r="13" fill="${el.deep}" stroke="${el.color}" stroke-width="1.8"/>
        <path d="M16 6 C20 12, 22 15.5, 22 19 C22 22.5, 19.3 25, 16 25 C12.7 25, 10 22.5, 10 19 C10 15.5, 12 12, 16 6 Z" fill="${el.color}"/>
        <path d="M13 18 C13 21, 15.5 23, 18.5 22 C16 23.5, 12 22.5, 12 18.5 C12 16, 14 13.5, 16 10.5 C14.5 14, 13 16, 13 18 Z" fill="${el.bright}"/>
      `;
      break;
    case 'earth':
      // Octagonal monolith & crystal peak crest
      inner = `
        <polygon points="10,3 22,3 29,10 29,22 22,29 10,29 3,22 3,10" fill="${el.deep}" stroke="${el.color}" stroke-width="1.8"/>
        <polygon points="16,6 23,19 16,25 9,19" fill="${el.color}"/>
        <polygon points="16,6 16,25 9,19" fill="${el.bright}" opacity="0.85"/>
        <polygon points="8,21 12,15 14,23" fill="${el.color}" opacity="0.9"/>
        <polygon points="24,21 20,15 18,23" fill="${el.bright}" opacity="0.7"/>
      `;
      break;
    case 'light':
      // Radiant 8-point morning star seal
      inner = `
        <polygon points="16,2 20,12 30,16 20,20 16,30 12,20 2,16 12,12" fill="${el.deep}" stroke="${el.color}" stroke-width="1.6"/>
        <polygon points="16,4 19,13 28,16 19,19 16,28 13,19 4,16 13,13" fill="${el.color}"/>
        <polygon points="9,9 16,13 23,9 19,16 23,23 16,19 9,23 13,16" fill="${el.bright}" opacity="0.85"/>
        <circle cx="16" cy="16" r="3" fill="#FFFFFF"/>
      `;
      break;
    case 'dark':
      // Eclipse crescent & void prism
      inner = `
        <polygon points="16,2 28,16 16,30 4,16" fill="${el.deep}" stroke="${el.color}" stroke-width="1.8"/>
        <path d="M19 8 A9 9 0 1 0 23 21 A7 7 0 1 1 19 8 Z" fill="${el.bright}"/>
        <polygon points="19,12 21,15 24,16 21,17 19,20 17,17 14,16 17,15" fill="${el.color}"/>
      `;
      break;
  }
  return `<svg class="svg-icon el-icon el-${el.id}" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${inner}</svg>`;
}

export function svgWeaponIcon(weaponType, size = 24) {
  let path = '';
  switch (weaponType) {
    case '单手剑':
      path = `
        <path d="M24 4 L28 4 L28 8 L14 22 L10 18 Z" fill="currentColor"/>
        <polygon points="8,16 16,24 14,26 6,18" fill="#E5B95C"/>
        <path d="M9 21 L5 25 L7 27 L11 23 Z" fill="currentColor"/>
        <circle cx="5" cy="27" r="2" fill="#E5B95C"/>
      `;
      break;
    case '长枪':
      path = `
        <polygon points="27,3 29,5 21,15 17,11" fill="currentColor"/>
        <polygon points="22,8 26,12 19,14" fill="#E5B95C"/>
        <line x1="19" y1="13" x2="4" y2="28" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      `;
      break;
    case '法杖':
      path = `
        <line x1="19" y1="13" x2="5" y2="27" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="22" cy="10" r="6" fill="none" stroke="#E5B95C" stroke-width="2"/>
        <polygon points="22,6 24,10 22,14 20,10" fill="currentColor"/>
      `;
      break;
    case '大斧':
      path = `
        <line x1="23" y1="9" x2="5" y2="27" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M16 6 C22 4, 28 8, 27 15 L19 13 Z" fill="currentColor"/>
        <path d="M14 10 C10 11, 9 16, 13 19 L18 14 Z" fill="#E5B95C"/>
      `;
      break;
    case '双刀':
      path = `
        <path d="M25 4 L27 6 L14 19 L12 17 Z" fill="currentColor"/>
        <path d="M7 4 L5 6 L18 19 L20 17 Z" fill="#E5B95C"/>
        <line x1="12" y1="18" x2="7" y2="25" stroke="currentColor" stroke-width="2.4"/>
        <line x1="20" y1="18" x2="25" y2="25" stroke="#E5B95C" stroke-width="2.4"/>
      `;
      break;
    case '双枪':
      path = `
        <path d="M5 12 L19 12 L19 16 L11 16 L9 23 L5 23 Z" fill="currentColor"/>
        <path d="M13 18 L27 18 L27 22 L19 22 L17 28 L13 28 Z" fill="#E5B95C"/>
        <rect x="17" y="10" width="4" height="2" fill="#E5B95C"/>
      `;
      break;
    default:
      path = `<polygon points="16,4 28,16 16,28 4,16" fill="currentColor"/>`;
  }
  return `<svg class="svg-icon weapon-icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${path}</svg>`;
}

export function svgQuestTypeIcon(questType, size = 24) {
  let inner = '';
  if (questType === '首领讨伐') {
    inner = `
      <polygon points="16,2 29,9 26,25 16,30 6,25 3,9" fill="rgba(220,38,38,0.18)" stroke="#EF4444" stroke-width="1.8"/>
      <path d="M8 9 L14 14 L16 7 L18 14 L24 9 L21 20 L16 25 L11 20 Z" fill="#F87171"/>
      <circle cx="13" cy="18" r="1.4" fill="#1E1B18"/>
      <circle cx="19" cy="18" r="1.4" fill="#1E1B18"/>
    `;
  } else if (questType === '航路护卫') {
    inner = `
      <path d="M16 3 L27 8 L25 21 L16 29 L7 21 L5 8 Z" fill="rgba(43,138,247,0.18)" stroke="#3B82F6" stroke-width="1.8"/>
      <path d="M10 15 L16 10 L22 15 L16 22 Z" fill="#93C5FD"/>
    `;
  } else {
    inner = `
      <circle cx="16" cy="16" r="12" fill="rgba(217,130,24,0.16)" stroke="#E5B95C" stroke-width="1.8"/>
      <polygon points="16,6 19,13 26,16 19,19 16,26 13,19 6,16 13,13" fill="#FCD34D"/>
    `;
  }
  return `<svg class="svg-icon quest-icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${inner}</svg>`;
}

export function svgSkillIcon(kind, color = '#19C38A', size = 34) {
  let art = '';
  switch (kind) {
    case 'slash':
      art = `
        <path d="M6 25 C12 13, 19 8, 27 5 C23 13, 17 20, 9 27 Z" fill="${color}"/>
        <path d="M11 27 C17 19, 22 14, 28 12 C25 18, 20 24, 13 28 Z" fill="#FFFFFF" opacity="0.82"/>
      `;
      break;
    case 'thrust':
      art = `
        <polygon points="28,4 20,18 17,15 4,28 14,15 11,12" fill="${color}"/>
        <polygon points="28,4 23,14 18,9" fill="#FFFFFF" opacity="0.88"/>
      `;
      break;
    case 'vortex':
      art = `
        <circle cx="16" cy="16" r="10" fill="none" stroke="${color}" stroke-width="2.4" stroke-dasharray="14 6"/>
        <path d="M16 6 C22 8, 25 14, 21 20 C17 16, 17 11, 16 6 Z" fill="#FFFFFF" opacity="0.85"/>
        <path d="M16 26 C10 24, 7 18, 11 12 C15 16, 15 21, 16 26 Z" fill="${color}"/>
      `;
      break;
    case 'shield':
      art = `
        <path d="M16 4 L26 9 L24 21 L16 28 L8 21 L6 9 Z" fill="none" stroke="${color}" stroke-width="2.4"/>
        <polygon points="16,8 21,15 16,23 11,15" fill="#FFFFFF" opacity="0.85"/>
      `;
      break;
    case 'wings':
      art = `
        <path d="M15 23 C8 21, 5 14, 6 7 C10 11, 13 14, 15 19 Z" fill="${color}"/>
        <path d="M17 23 C24 21, 27 14, 26 7 C22 11, 19 14, 17 19 Z" fill="#FFFFFF" opacity="0.88"/>
        <polygon points="16,6 18,14 16,26 14,14" fill="${color}"/>
      `;
      break;
    case 'star':
      art = `
        <polygon points="16,3 19,12 29,16 19,20 16,29 13,20 3,16 13,12" fill="${color}"/>
        <circle cx="16" cy="16" r="4" fill="#FFFFFF"/>
      `;
      break;
    case 'meteor':
      art = `
        <circle cx="12" cy="20" r="6" fill="${color}"/>
        <path d="M15 14 L27 5 L22 17 Z" fill="#FFFFFF" opacity="0.85"/>
        <path d="M9 14 L21 4 L17 13 Z" fill="${color}"/>
      `;
      break;
    case 'wave':
      art = `
        <path d="M4 19 C9 12, 15 12, 19 17 C22 20, 25 18, 28 13 L28 24 L4 24 Z" fill="${color}"/>
        <circle cx="16" cy="10" r="3" fill="#FFFFFF" opacity="0.9"/>
      `;
      break;
    default:
      art = `
        <polygon points="16,4 27,16 16,28 5,16" fill="none" stroke="${color}" stroke-width="2.2"/>
        <polygon points="16,9 22,16 16,23 10,16" fill="#FFFFFF"/>
      `;
  }
  return `<svg class="svg-icon skill-svg" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">${art}</svg>`;
}

export function svgSigilIcon(category, rarity = 'gold', size = 28) {
  const r = RARITY_META[rarity] || RARITY_META.gold;
  let glyph = '';
  switch (category) {
    case 'atk':
      glyph = `<polygon points="16,6 22,17 18,17 18,25 14,25 14,17 10,17" fill="${r.edge}"/>`;
      break;
    case 'crit':
      glyph = `<polygon points="16,5 19,13 27,16 19,19 16,27 13,19 5,16 13,13" fill="${r.edge}"/>`;
      break;
    case 'hp':
      glyph = `<path d="M14 8 H18 V14 H24 V18 H18 V24 H14 V18 H8 V14 H14 Z" fill="${r.edge}"/>`;
      break;
    case 'cdr':
      glyph = `<circle cx="16" cy="16" r="7" fill="none" stroke="${r.edge}" stroke-width="2.2"/><path d="M16 11 V16 L20 18" stroke="${r.edge}" stroke-width="2.2" fill="none"/>`;
      break;
    case 'ougi':
      glyph = `<polygon points="16,5 24,13 19,13 22,26 11,16 16,16 12,5" fill="${r.edge}"/>`;
      break;
    default:
      glyph = `<polygon points="16,7 24,16 16,25 8,16" fill="${r.edge}"/>`;
  }
  return `
    <svg class="svg-icon sigil-svg rarity-${r.id}" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">
      <polygon points="16,2 28,9 28,23 16,30 4,23 4,9" fill="${r.deep}" stroke="${r.color}" stroke-width="2"/>
      ${glyph}
    </svg>
  `;
}

export function svgRarityBadge(rarityId) {
  const r = RARITY_META[rarityId] || RARITY_META.bronze;
  const pips = Array.from({ length: r.pips })
    .map((_, idx) => `<polygon points="${7 + idx * 7},6 ${10 + idx * 7},3 ${13 + idx * 7},6 ${10 + idx * 7},9" fill="${r.edge}"/>`)
    .join('');
  const w = 14 + r.pips * 7;
  return `
    <span class="rarity-pill rarity-pill-${r.id}">
      <svg width="${w}" height="12" viewBox="0 0 ${w} 12" aria-hidden="true">${pips}</svg>
      <span>${r.name}</span>
    </span>
  `;
}

export function svgTreasureChest(rarity = 'bronze', isOpen = false, size = 112) {
  const r = RARITY_META[rarity] || RARITY_META.bronze;
  const lidY = isOpen ? -12 : 0;
  const glow = isOpen
    ? `<ellipse cx="60" cy="48" rx="${rarity === 'gold' ? 46 : 34}" ry="${rarity === 'gold' ? 24 : 16}" fill="${r.edge}" opacity="${rarity === 'gold' ? 0.65 : 0.35}"/>`
    : '';
  const crown =
    rarity === 'gold'
      ? `<polygon points="44,24 52,13 60,21 68,13 76,24" fill="${r.edge}" stroke="${r.color}" stroke-width="1.6"/>`
      : rarity === 'silver'
      ? `<polygon points="50,24 60,15 70,24" fill="${r.edge}" stroke="${r.color}" stroke-width="1.5"/>`
      : '';
  return `
    <svg class="chest-svg chest-${r.id} ${isOpen ? 'is-open' : 'is-closed'}" width="${size}" height="${size}" viewBox="0 0 120 108" aria-hidden="true">
      ${glow}
      <g transform="translate(0, ${lidY})">
        ${crown}
        <path d="M22 48 C22 28, 98 28, 98 48 Z" fill="${r.deep}" stroke="${r.color}" stroke-width="3"/>
        <path d="M36 48 C36 33, 84 33, 84 48" fill="none" stroke="${r.edge}" stroke-width="2" opacity="0.8"/>
        <rect x="55" y="39" width="10" height="13" rx="2" fill="${r.edge}" stroke="${r.deep}" stroke-width="1.5"/>
      </g>
      ${isOpen ? `<polygon points="26,48 94,48 86,58 34,58" fill="${r.edge}" opacity="0.9"/>` : ''}
      <polygon points="20,50 100,50 94,88 26,88" fill="${r.deep}" stroke="${r.color}" stroke-width="3"/>
      <line x1="38" y1="50" x2="40" y2="88" stroke="${r.color}" stroke-width="3"/>
      <line x1="82" y1="50" x2="80" y2="88" stroke="${r.color}" stroke-width="3"/>
      <polygon points="60,57 68,67 60,77 52,67" fill="${r.color}" stroke="${r.edge}" stroke-width="1.6"/>
    </svg>
  `;
}

export function svgLogoCrest(size = 150) {
  return `
    <svg class="title-crest-svg" width="${size}" height="${size}" viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="86" fill="none" stroke="#E5B95C" stroke-width="1.4" stroke-dasharray="10 6" opacity="0.85"/>
      <circle cx="100" cy="100" r="70" fill="none" stroke="#7CE7FF" stroke-width="1.2" opacity="0.7"/>
      <polygon points="100,8 112,38 144,28 128,58 162,64 134,86 164,108 130,116 146,148 114,138 100,174 86,138 54,148 70,116 36,108 66,86 38,64 72,58 56,28 88,38" fill="rgba(229,185,92,0.12)" stroke="#E5B95C" stroke-width="1.4"/>
      <path d="M24 106 C52 84, 74 84, 92 98 C68 96, 48 104, 32 120 Z" fill="#7CE7FF" opacity="0.9"/>
      <path d="M176 106 C148 84, 126 84, 108 98 C132 96, 152 104, 168 120 Z" fill="#7CE7FF" opacity="0.9"/>
      <path d="M38 122 C60 106, 78 106, 94 114 C74 116, 56 122, 44 134 Z" fill="#E5B95C"/>
      <path d="M162 122 C140 106, 122 106, 106 114 C126 116, 144 122, 156 134 Z" fill="#E5B95C"/>
      <polygon points="100,18 108,118 100,184 92,118" fill="#FFF7DF" stroke="#C99A3E" stroke-width="2"/>
      <polygon points="72,114 128,114 116,124 84,124" fill="#E5B95C"/>
      <polygon points="100,104 109,118 100,132 91,118" fill="#2FB6E8"/>
    </svg>
  `;
}

export function svgLockReticle(state = 'normal') {
  const color = state === 'overdrive' ? '#FF4D4D' : state === 'break' ? '#67E8F9' : '#FDE68A';
  return `
    <svg class="reticle-svg reticle-${state}" width="136" height="136" viewBox="0 0 136 136" aria-hidden="true">
      <circle cx="68" cy="68" r="52" fill="none" stroke="${color}" stroke-width="1.6" stroke-dasharray="18 10"/>
      <circle cx="68" cy="68" r="36" fill="none" stroke="${color}" stroke-width="1.4" opacity="0.8"/>
      <polygon points="68,6 73,20 63,20" fill="${color}"/>
      <polygon points="68,130 73,116 63,116" fill="${color}"/>
      <polygon points="6,68 20,73 20,63" fill="${color}"/>
      <polygon points="130,68 116,73 116,63" fill="${color}"/>
      <polygon points="68,58 78,68 68,78 58,68" fill="none" stroke="#FFFFFF" stroke-width="1.8"/>
      <circle cx="68" cy="68" r="3" fill="${color}"/>
    </svg>
  `;
}
