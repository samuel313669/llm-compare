/**
 * Handcrafted Vector SVG Icon System — Zero Emojis, Pure Crisp Game Silhouettes
 */

export function elementIcon(element, size = 20) {
  const paths = {
    fire: `<path d="M12 2c2.2 3.4 6 6.1 6 10.6A6 6 0 1 1 6 12.6c0-2.5 1.3-4.6 2.8-6.4.4 2 1.6 3.1 2.7 3.1-.3-2.5-.2-5.1.5-7.3z" fill="currentColor"/><path d="M12 10.5c1.5 1.6 2.6 2.9 2.6 4.7a2.6 2.6 0 1 1-5.2 0c0-1.1.5-2.1 1.4-3.1.2.9.7 1.4 1.2 1.4-.2-1-.1-2 0-3z" fill="#081120" opacity="0.72"/>`,
    water: `<path d="M12 2.2C8.8 7.1 5.5 10.6 5.5 14.7a6.5 6.5 0 0 0 13 0c0-4.1-3.3-7.6-6.5-12.5z" fill="currentColor"/><path d="M8.8 14.8c0 1.9 1.4 3.4 3.2 3.4 1.2 0 2.3-.7 2.8-1.7-1.2.6-2.8.5-4-.5-.8-.6-1.4-1.5-1.6-2.5-.3.4-.4.9-.4 1.3z" fill="#081120" opacity="0.7"/>`,
    earth: `<polygon points="12,2.4 20.4,7.2 20.4,16.8 12,21.6 3.6,16.8 3.6,7.2" fill="currentColor"/><polygon points="12,5.6 17.5,8.8 17.5,15.2 12,18.4 6.5,15.2 6.5,8.8" fill="none" stroke="#081120" stroke-width="1.6"/>`,
    wind: `<path d="M3.5 9.2h11.2a3.3 3.3 0 1 0-3.1-4.4M3.5 13.5h14.3a2.7 2.7 0 1 1-2.5 3.6M5.2 17.5h6.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="square"/><polygon points="19.5,6.5 22,9.2 19.5,11.9 17.2,9.2" fill="currentColor"/>`,
    light: `<polygon points="12,1.5 14.4,8.6 21.8,9 15.8,13.6 18,21 12,16.7 6,21 8.2,13.6 2.2,9 9.6,8.6" fill="currentColor"/><circle cx="12" cy="12" r="2.3" fill="#081120"/>`,
    dark: `<path d="M15.4 3.2A8.8 8.8 0 1 0 20.8 16a7.2 7.2 0 0 1-9.4-9.4c.9-1.4 2.3-2.6 4-3.4z" fill="currentColor"/><polygon points="17.5,5.2 18.6,8.1 21.5,9.2 18.6,10.3 17.5,13.2 16.4,10.3 13.5,9.2 16.4,8.1" fill="currentColor"/>`,
  };
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">${paths[element] || paths.wind}</svg>`;
}

export function weaponIcon(weaponId, size = 22) {
  const paths = {
    sword: `<path d="M18.8 3.2l2 2-9.8 9.8 2 2-1.8 1.8-2.6-2.6-3.1 3.1-1.8-1.8 3.1-3.1-2.6-2.6 1.8-1.8 2 2z" fill="currentColor"/>`,
    spear: `<path d="M20.5 3.5l-5.6 1.8 1.2 1.2L4.2 18.4l1.4 1.4L17.5 7.9l1.2 1.2z" fill="currentColor"/><polygon points="16.2,3.4 20.6,3.4 20.6,7.8 18.2,5.8" fill="currentColor"/>`,
    staff: `<path d="M5 19L15.6 8.4l1.4 1.4L6.4 20.4z" fill="currentColor"/><circle cx="17.6" cy="6.4" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="17.6,4.2 19.6,6.4 17.6,8.6 15.6,6.4" fill="currentColor"/>`,
    axe: `<path d="M5 19L16 8l1.6 1.6-11 11z" fill="currentColor"/><path d="M12.5 4.2c3.8-.5 6.8 1.6 7.8 5.2l-5 1.8-3.8-3.8z" fill="currentColor"/>`,
    twin_daggers: `<path d="M19.5 4.5l-8.5 6.2 2.3 2.3zM4.5 19.5l8.5-6.2-2.3-2.3zM6 5l5.2 6.8-1.8 1.8z" fill="currentColor"/>`,
    dual_pistols: `<path d="M3 6h12l2 3h-5l-1 4H7l.8-4H3zM9 13h12l-1 4h-4l-1 4h-3l.8-4H9z" fill="currentColor"/>`,
  };
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">${paths[weaponId] || paths.sword}</svg>`;
}

export function questTypeIcon(type, size = 28) {
  const paths = {
    boss: `<polygon points="12,2 21,7 19,17 12,22 5,17 3,7" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7.5 8.5L10.5 12l-2 2.5M16.5 8.5L13.5 12l2 2.5M12 6.5v11" stroke="currentColor" stroke-width="2" fill="none"/>`,
    sweep: `<circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4.5 12h15M12 3.5v17" stroke="currentColor" stroke-width="1.5"/><polygon points="12,7 15.5,12 12,17 8.5,12" fill="currentColor"/>`,
    defense: `<path d="M12 2.6L19.6 6v6.2c0 4.8-3.2 8.2-7.6 9.6-4.4-1.4-7.6-4.8-7.6-9.6V6z" fill="none" stroke="currentColor" stroke-width="2"/><polygon points="12,7 15.5,12 12,17 8.5,12" fill="currentColor"/>`,
  };
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">${paths[type] || paths.boss}</svg>`;
}

export function skillIcon(kind, size = 24) {
  const paths = {
    slash: `<path d="M4 19C9 14 14 9 20 4c-1.5 6-5.5 11.5-12 16l-4-1z" fill="currentColor"/><path d="M6 7l11 11" stroke="currentColor" stroke-width="1.8"/>`,
    whirlwind: `<path d="M12 3a9 9 0 1 1-6.5 2.8M12 7a5 5 0 1 1-3.8 1.7" fill="none" stroke="currentColor" stroke-width="2.2"/><polygon points="12,10 15,12 12,14 9,12" fill="currentColor"/>`,
    buff: `<polygon points="12,3 17,9 14,9 14,20 10,20 10,9 7,9" fill="currentColor"/><path d="M5 19h14" stroke="currentColor" stroke-width="2"/>`,
    burst: `<polygon points="12,2 14.8,8.5 21.8,9 16.5,13.6 18.2,21 12,17 5.8,21 7.5,13.6 2.2,9 9.2,8.5" fill="currentColor"/>`,
    pierce: `<path d="M3 12h15" stroke="currentColor" stroke-width="2.4"/><polygon points="21,12 14,7 16,12 14,17" fill="currentColor"/>`,
    shield: `<path d="M12 3l7 3v5.5c0 4.5-3 7.8-7 9.5-4-1.7-7-5-7-9.5V6z" fill="currentColor"/>`,
  };
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">${paths[kind] || paths.slash}</svg>`;
}

export function itemIcon(kind, size = 22) {
  const paths = {
    core: `<polygon points="12,2 19,7.5 19,16.5 12,22 5,16.5 5,7.5" fill="none" stroke="currentColor" stroke-width="1.8"/><polygon points="12,6 16,12 12,18 8,12" fill="currentColor"/>`,
    sigil: `<polygon points="12,2 21,12 12,22 3,12" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3.4" fill="currentColor"/>`,
    scale: `<path d="M12 3l6.5 6.5c1.5 5-2 9.5-6.5 11.5-4.5-2-8-6.5-6.5-11.5z" fill="currentColor"/>`,
    crystal: `<polygon points="12,2 17,9 15,21 9,21 7,9" fill="currentColor"/>`,
  };
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">${paths[kind] || paths.sigil}</svg>`;
}

export function rarityChevronSvg(rarity, size = 16) {
  const count = rarity === 'gold' ? 3 : rarity === 'silver' ? 2 : 1;
  let bars = '';
  for (let i = 0; i < count; i++) {
    const x = 4 + i * 6;
    bars += `<polygon points="${x},4 ${x + 4},12 ${x},20 ${x - 2},20 ${x + 2},12 ${x - 2},4" fill="currentColor"/>`;
  }
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">${bars}</svg>`;
}

export function chestSvg(rarity, opened = false, size = 86) {
  const palette = {
    copper: { main: '#b96e3c', trim: '#e2a36f', glow: 'rgba(205,127,74,0.35)' },
    silver: { main: '#7a8da8', trim: '#dce8f8', glow: 'rgba(206,220,240,0.45)' },
    gold: { main: '#d49a24', trim: '#fff1a8', glow: 'rgba(255,212,94,0.72)' },
  }[rarity];

  if (opened) {
    const goldRays =
      rarity === 'gold'
        ? `<polygon points="22,42 36,4 60,4 74,42" fill="rgba(255, 232, 132, 0.34)"/>
           <line x1="12" y1="22" x2="22" y2="30" stroke="#fff3b8" stroke-width="2"/>
           <line x1="84" y1="22" x2="74" y2="30" stroke="#fff3b8" stroke-width="2"/>
           <polygon points="48,6 51,14 59,17 51,20 48,28 45,20 37,17 45,14" fill="#fff6ca"/>`
        : '';
    return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 96 96">
      ${goldRays}
      <ellipse cx="48" cy="40" rx="34" ry="22" fill="${palette.glow}"/>
      <polygon points="16,38 30,20 66,20 80,38" fill="${palette.main}" stroke="${palette.trim}" stroke-width="2.5"/>
      <polygon points="18,46 78,46 74,78 22,78" fill="${palette.main}" stroke="${palette.trim}" stroke-width="2.5"/>
      <rect x="24" y="48" width="48" height="7" fill="#070d19"/>
      <polygon points="48,30 54,44 68,46 56,54 58,68 48,60 38,68 40,54 28,46 42,44" fill="${palette.trim}"/>
    </svg>`;
  }

  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 96 96">
    <polygon points="18,36 28,24 68,24 78,36 74,78 22,78" fill="${palette.main}" stroke="${palette.trim}" stroke-width="2.5"/>
    <line x1="18" y1="45" x2="78" y2="45" stroke="${palette.trim}" stroke-width="3"/>
    <rect x="42" y="39" width="12" height="14" fill="${palette.trim}"/>
    <circle cx="48" cy="46" r="2.5" fill="#091120"/>
    <line x1="30" y1="24" x2="30" y2="78" stroke="${palette.trim}" stroke-width="2" opacity="0.6"/>
    <line x1="66" y1="24" x2="66" y2="78" stroke="${palette.trim}" stroke-width="2" opacity="0.6"/>
  </svg>`;
}

export function titleCrestSvg() {
  return `<svg class="title-emblem-svg" aria-hidden="true" viewBox="0 0 260 190">
    <defs>
      <linearGradient id="crestGold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fff6cf"/>
        <stop offset="55%" stop-color="#e5b95b"/>
        <stop offset="100%" stop-color="#8b621c"/>
      </linearGradient>
    </defs>
    <circle cx="130" cy="95" r="72" fill="none" stroke="url(#crestGold)" stroke-width="1.6" stroke-dasharray="6 6" opacity="0.72"/>
    <circle cx="130" cy="95" r="54" fill="none" stroke="#58c8ff" stroke-width="1.4" opacity="0.6"/>
    <path d="M22 92 L92 78 L112 95 L90 108 Z" fill="url(#crestGold)" opacity="0.88"/>
    <path d="M238 92 L168 78 L148 95 L170 108 Z" fill="url(#crestGold)" opacity="0.88"/>
    <path d="M44 64 L102 74 L94 84 Z" fill="#58c8ff" opacity="0.7"/>
    <path d="M216 64 L158 74 L166 84 Z" fill="#58c8ff" opacity="0.7"/>
    <polygon points="130,18 148,80 212,95 148,110 130,172 112,110 48,95 112,80" fill="url(#crestGold)"/>
    <polygon points="130,44 140,84 180,95 140,106 130,146 120,106 80,95 120,84" fill="#091325"/>
    <polygon points="130,66 146,95 130,124 114,95" fill="#58c8ff"/>
  </svg>`;
}

export function lockReticleSvg(locked = true) {
  return `<svg aria-hidden="true" width="196" height="196" viewBox="0 0 196 196">
    <circle cx="98" cy="98" r="76" fill="none" stroke="${locked ? '#f9e3a0' : '#58c8ff'}" stroke-width="1.5" stroke-dasharray="14 8" opacity="0.85"/>
    <circle cx="98" cy="98" r="54" fill="none" stroke="#ff6c3d" stroke-width="2" stroke-dasharray="4 10" opacity="0.82"/>
    <polygon points="98,8 104,26 92,26" fill="#f9e3a0"/>
    <polygon points="98,188 104,170 92,170" fill="#f9e3a0"/>
    <polygon points="8,98 26,92 26,104" fill="#f9e3a0"/>
    <polygon points="188,98 170,92 170,104" fill="#f9e3a0"/>
    <polygon points="98,82 114,98 98,114 82,98" fill="none" stroke="#ff6c3d" stroke-width="2.2"/>
    <circle cx="98" cy="98" r="4" fill="#fff2c4"/>
  </svg>`;
}

export function compassIcon(size = 16) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <polygon points="15.5,8.5 13.4,13.4 8.5,15.5 10.6,10.6" fill="currentColor"/>
  </svg>`;
}

export function cursorPointerSvg() {
  return `<svg aria-hidden="true" width="38" height="38" viewBox="0 0 38 38">
    <polygon points="4,3 31,17 18,20 13,33" fill="#fff8de" stroke="#181104" stroke-width="2.4" stroke-linejoin="miter"/>
    <polygon points="8,7 25,16 17,18 14,27" fill="#f2c45a"/>
  </svg>`;
}
