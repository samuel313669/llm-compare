/* ==========================================================================
   Hand-Crafted SVG Iconography Set (Zero Emojis!)
   Elements, Weapons, Quest Types, Skills, Items, Boss Emblem, Chests, Crest
   ========================================================================== */

export function elementIcon(el, size = 18) {
  const paths = {
    fire: `<path d="M12 2.2C14.8 6 18.5 8.8 18.5 13.4C18.5 17.4 15.6 20.8 12 21.5C8.4 20.8 5.5 17.4 5.5 13.4C5.5 10.6 7 8.4 8.7 6.8C8.6 9 9.7 10.3 11 10.6C10.1 8.1 10.7 4.9 12 2.2Z" fill="currentColor"/><path d="M12 11.4C13.8 13.2 14.8 14.6 14.8 16.4C14.8 18.2 13.6 19.5 12 19.8C10.4 19.5 9.2 18.2 9.2 16.4C9.2 14.6 10.2 13.2 12 11.4Z" fill="#fff3d2"/>`,
    water: `<path d="M12 2.4C12 2.4 18.5 9.5 18.5 14.2C18.5 18.1 15.6 21.2 12 21.2C8.4 21.2 5.5 18.1 5.5 14.2C5.5 9.5 12 2.4 12 2.4Z" fill="currentColor"/><path d="M9 14.5C9.4 16.7 11.1 18.2 13.5 18.2" fill="none" stroke="#e8fbff" stroke-width="1.8" stroke-linecap="round"/>`,
    earth: `<polygon points="12,2.5 20.5,8.8 17.5,20.5 6.5,20.5 3.5,8.8" fill="currentColor"/><polygon points="12,5.8 17.2,10 15.2,18 8.8,18 6.8,10" fill="#fff2cf" opacity="0.35"/><path d="M12 2.5V20.5M3.5 8.8L12 11.8L20.5 8.8" stroke="#181207" stroke-width="1.2" opacity="0.45"/>`,
    wind: `<path d="M4 9.5H14.8C16.8 9.5 18.2 8.2 18.2 6.5C18.2 4.9 16.9 3.8 15.3 3.8C13.9 3.8 13 4.6 12.7 5.6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M3 13.5H18.4C20.2 13.5 21.4 14.7 21.4 16.4C21.4 18 20.1 19.2 18.4 19.2C17 19.2 16 18.3 15.8 17.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M6.5 17.5H12.2" stroke="#e4fff3" stroke-width="2" stroke-linecap="round"/>`,
    light: `<polygon points="12,1.5 14.5,9 22,12 14.5,15 12,22.5 9.5,15 2,12 9.5,9" fill="currentColor"/><circle cx="12" cy="12" r="2.8" fill="#fffef4"/>`,
    dark: `<path d="M15.8 3.6C11 4.1 7.2 8.1 7.2 13C7.2 17.5 10.6 21 15.2 21.4C10.2 22.3 4.6 18.8 4.2 13.2C3.8 7.5 8.8 2.8 15.8 3.6Z" fill="currentColor"/><polygon points="16.5,8 17.8,11.2 21,12.5 17.8,13.8 16.5,17 15.2,13.8 12,12.5 15.2,11.2" fill="#f3e6ff"/>`,
  };
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${paths[el] || paths.wind}</svg>`;
}

export function weaponIcon(type, size = 34) {
  const paths = {
    sword: `<path d="M19.5 3.5L17.8 9.2L10.4 16.6L7.4 13.6L14.8 6.2L19.5 3.5Z" fill="#f7e3a6" stroke="#c8922f" stroke-width="1.2"/><path d="M5.6 11.8L12.2 18.4L10.6 20L8.2 17.6L4.8 21L3 19.2L6.4 15.8L4 13.4L5.6 11.8Z" fill="#d9a949"/>`,
    spear: `<path d="M20.5 3.5L15.4 5.2L13.5 9.2L14.8 10.5L18.8 8.6L20.5 3.5Z" fill="#fff0be" stroke="#d99a32" stroke-width="1.1"/><path d="M14.2 9.8L3.8 20.2" stroke="#f2cc72" stroke-width="2.4" stroke-linecap="round"/><path d="M11.6 10.2L13.8 12.4" stroke="#ff7a5c" stroke-width="2"/>`,
    staff: `<circle cx="16.8" cy="7.2" r="3.4" fill="none" stroke="#8de4ff" stroke-width="1.8"/><polygon points="16.8,4.6 18.2,7.2 16.8,9.8 15.4,7.2" fill="#e6fbff"/><path d="M14.2 9.8L4.2 19.8" stroke="#f2cc72" stroke-width="2.3" stroke-linecap="round"/><path d="M11.2 6.8C13 4 17 3 20 5.4" fill="none" stroke="#f2cc72" stroke-width="1.5"/>`,
    axe: `<path d="M14.4 5.5C18.2 6.5 20.4 9.8 19.8 14.2L14.4 12.2L12.2 9.8L14.4 5.5Z" fill="#f3d690" stroke="#a66c22" stroke-width="1.2"/><path d="M11.6 6.2C8.8 7.2 7.2 9.4 7.8 12.2L11.8 10.6L11.6 6.2Z" fill="#d8a24a"/><path d="M15.4 8.6L4.2 19.8" stroke="#d9a949" stroke-width="2.6" stroke-linecap="round"/>`,
    dualblades: `<path d="M5 4L14.5 13.5L12.5 15.5L5 8V4Z" fill="#e3d2ff" stroke="#a263ff" stroke-width="1.1"/><path d="M19 4L9.5 13.5L11.5 15.5L19 8V4Z" fill="#f6e6ff" stroke="#a263ff" stroke-width="1.1"/><path d="M13.5 14.5L18.5 19.5M10.5 14.5L5.5 19.5" stroke="#f2cc72" stroke-width="2.3" stroke-linecap="round"/>`,
    guns: `<path d="M3.5 7.5H16.5L18.5 9.5H13L11.5 14.5H8.5L9.6 10.5H3.5V7.5Z" fill="#fff2b5" stroke="#d9a949" stroke-width="1.1"/><path d="M6.5 13.5H19.5L21 15.2H16L14.6 19.8H11.8L12.8 16.2H6.5V13.5Z" fill="#e5eefc" stroke="#99b6d8" stroke-width="1.1"/>`,
  };
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${paths[type] || paths.sword}</svg>`;
}

export function questTypeIcon(type, size = 32) {
  const paths = {
    boss: `<path d="M4.5 6.5L8.2 10.5L12 4.5L15.8 10.5L19.5 6.5L18 17.5L12 20.5L6 17.5Z" fill="#ff795e" stroke="#ffe599" stroke-width="1.4"/><polygon points="9.2,13 11,14.5 9,15.2" fill="#180c0d"/><polygon points="14.8,13 13,14.5 15,15.2" fill="#180c0d"/>`,
    escort: `<path d="M12 3L19.5 6.5V13C19.5 17.2 16.2 20.2 12 21.5C7.8 20.2 4.5 17.2 4.5 13V6.5L12 3Z" fill="#3d84d6" stroke="#f2cc72" stroke-width="1.5"/><path d="M8.5 12.2L11 14.8L15.8 9.6" fill="none" stroke="#fff8de" stroke-width="2" stroke-linecap="round"/>`,
    explore: `<circle cx="12" cy="12" r="8.2" fill="none" stroke="#f2cc72" stroke-width="1.6"/><polygon points="12,5.5 14.2,11.2 18.5,12 14.2,12.8 12,18.5 9.8,12.8 5.5,12 9.8,11.2" fill="#78f4c1"/>`,
    intercept: `<path d="M5 5L19 19M19 5L5 19" stroke="#ff9668" stroke-width="2.4" stroke-linecap="round"/><polygon points="12,2.5 14.5,7 9.5,7" fill="#ffe17c"/><polygon points="12,21.5 14.5,17 9.5,17" fill="#ffe17c"/>`,
  };
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${paths[type] || paths.boss}</svg>`;
}

export function skillIcon(kind, size = 34, color = '#f5d47a') {
  const map = {
    slash: `<path d="M4 18C6 10 12 5 20 4C15.5 9.5 13 13.5 11.5 20C9.5 16.8 7 16.2 4 18Z" fill="${color}"/><path d="M7 19C11 15 15 11 20 7" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>`,
    dash: `<path d="M3 15L14 5L12.5 10.5L21 9L10 19L11.5 13.5L3 15Z" fill="${color}" stroke="#fff8dc" stroke-width="1"/>`,
    shield: `<path d="M12 3L19 6.5V12.5C19 16.6 15.9 19.6 12 21C8.1 19.6 5 16.6 5 12.5V6.5L12 3Z" fill="${color}" fill-opacity="0.28" stroke="${color}" stroke-width="2"/><polygon points="12,7 15,12 12,17 9,12" fill="#fff8de"/>`,
    vortex: `<circle cx="12" cy="12" r="8" fill="none" stroke="${color}" stroke-width="2" stroke-dasharray="9 4"/><circle cx="12" cy="12" r="4.5" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-dasharray="6 3"/><circle cx="12" cy="12" r="2" fill="${color}"/>`,
    wing: `<path d="M3 16C7 15.5 13 12 20.5 5C18.5 11.5 15.2 15.8 9.2 18.8L12.5 19.2C7.8 20.2 5 18.6 3 16Z" fill="${color}"/>`,
    blade: `<path d="M19.5 3.5L13 15L9 11L19.5 3.5Z" fill="#ffffff"/><path d="M19.5 3.5L14.5 17.5L7.5 10.5L19.5 3.5Z" fill="${color}" fill-opacity="0.65"/><path d="M9 14L4 19" stroke="#f2cc72" stroke-width="2.5" stroke-linecap="round"/>`,
    wave: `<path d="M3 15C6 9 10 8 13.5 11.5C16.5 14.5 19 13 21 9C20.5 15 16.8 19.5 11.2 19.5C7 19.5 4.2 17.5 3 15Z" fill="${color}"/><path d="M6 12C9 9.5 12 10 15 12.5" fill="none" stroke="#e9fbff" stroke-width="1.6"/>`,
    heal: `<path d="M10 4H14V10H20V14H14V20H10V14H4V10H10V4Z" fill="${color}" stroke="#fffef2" stroke-width="1.2"/>`,
    flame: `<path d="M12 2.5C15.8 7 19 10 19 14.5C19 18.2 15.9 21 12 21C8.1 21 5 18.2 5 14.5C5 10.8 7.5 8 9.2 6.2C9.3 8.8 10.5 10 11.8 10.5C10.9 7.5 11.2 4.8 12 2.5Z" fill="${color}"/>`,
    star: `<polygon points="12,2 14.8,9.2 22,12 14.8,14.8 12,22 9.2,14.8 2,12 9.2,9.2" fill="${color}" stroke="#fffef2" stroke-width="1"/>`,
    spear: weaponIcon('spear', size),
    axe: weaponIcon('axe', size),
  };
  if (kind === 'spear' || kind === 'axe') return map[kind];
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${map[kind] || map.slash}</svg>`;
}

export function itemIcon(kind, rarity = 'gold', size = 34) {
  const stroke = rarity === 'gold' ? '#ffe07c' : rarity === 'silver' ? '#d4e6f8' : '#e39b66';
  const fill = rarity === 'gold' ? '#d89620' : rarity === 'silver' ? '#7ea2c6' : '#a65d30';
  const map = {
    fang: `<path d="M17.5 3.5C16.8 11.5 12.5 17.8 5.5 20.5C7.6 14.6 10.2 9.4 13.2 4.2L17.5 3.5Z" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/><path d="M14.5 6.5C13.6 10.6 11.2 14.6 8.2 17.5" stroke="#fff8de" stroke-width="1.2" fill="none"/>`,
    crystal: `<polygon points="12,2 18.5,8.5 16,21.5 8,21.5 5.5,8.5" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/><polygon points="12,4.5 15.8,9.2 12,19 8.2,9.2" fill="#fff8e0" opacity="0.48"/>`,
    sigil: `<polygon points="12,2.5 20.5,7.2 20.5,16.8 12,21.5 3.5,16.8 3.5,7.2" fill="${fill}" fill-opacity="0.32" stroke="${stroke}" stroke-width="1.8"/><polygon points="12,6.2 16.5,12 12,17.8 7.5,12" fill="${stroke}"/>`,
    ingot: `<polygon points="5,15 8.5,8.5 19.5,8.5 16,15" fill="${stroke}"/><polygon points="3.5,18.5 5,15 16,15 19.5,8.5 21,12.5 17.5,18.5" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`,
    gear: `<circle cx="12" cy="12" r="6.2" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-dasharray="3.2 2.2"/><circle cx="12" cy="12" r="2.6" fill="#0f203d" stroke="${stroke}" stroke-width="1.4"/>`,
    scroll: `<rect x="6" y="4" width="12" height="16" rx="1.5" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/><path d="M8.5 8.5H15.5M8.5 12H15.5M8.5 15.5H13" stroke="#fff8de" stroke-width="1.4" stroke-linecap="round"/>`,
  };
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${map[kind] || map.crystal}</svg>`;
}

export function airshipCrestSvg(size = 28) {
  return `<svg viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
    <circle cx="18" cy="18" r="15" fill="none" stroke="#f2cc72" stroke-width="1.3" stroke-dasharray="4 3"/>
    <path d="M5 19L18 7L31 19L18 15.5Z" fill="#fff2c2"/>
    <path d="M11 22.5L18 17.5L25 22.5L18 29Z" fill="#d9a949"/>
  </svg>`;
}

export function titleEmblemSvg() {
  return `<svg class="title-crest-svg" viewBox="0 0 460 156" aria-hidden="true">
    <defs>
      <linearGradient id="crestGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff8de"/>
        <stop offset="50%" stop-color="#f2cc72"/>
        <stop offset="100%" stop-color="#b87e28"/>
      </linearGradient>
    </defs>
    <!-- Celestial Astrolabe Rings -->
    <circle cx="230" cy="84" r="62" fill="none" stroke="url(#crestGold)" stroke-width="1.5" opacity="0.72"/>
    <circle cx="230" cy="84" r="48" fill="none" stroke="#a8d9ff" stroke-width="1" stroke-dasharray="5 5" opacity="0.65"/>
    <!-- Sweeping Skyfaring Wings -->
    <path d="M230 82 L152 46 L68 58 L128 84 L88 106 L166 96 Z" fill="url(#crestGold)" opacity="0.92"/>
    <path d="M230 82 L308 46 L392 58 L332 84 L372 106 L294 96 Z" fill="url(#crestGold)" opacity="0.92"/>
    <path d="M230 86 L156 66 L108 74 L164 88 Z" fill="#fffdf2" opacity="0.55"/>
    <path d="M230 86 L304 66 L352 74 L296 88 Z" fill="#fffdf2" opacity="0.55"/>
    <!-- Floating Island Diamond Core -->
    <polygon points="230,16 244,64 282,84 244,98 230,144 216,98 178,84 216,64" fill="#10223e" stroke="url(#crestGold)" stroke-width="2.5"/>
    <polygon points="230,30 239,70 264,84 239,93 230,128 221,93 196,84 221,70" fill="url(#crestGold)"/>
    <circle cx="230" cy="84" r="8" fill="#ffffff"/>
  </svg>`;
}

export function lockOnReticleSvg(mode = 'normal', angleDeg = 0) {
  const accent = mode === 'overdrive' ? '#ff5d3d' : mode === 'break' ? '#5af0b4' : '#f4cf72';
  return `<svg viewBox="0 0 180 180" width="170" height="170" aria-hidden="true">
    <g transform="rotate(${angleDeg.toFixed(1)} 90 90)">
      <circle cx="90" cy="90" r="66" fill="none" stroke="${accent}" stroke-width="2" stroke-dasharray="24 14 8 14" opacity="0.88"/>
      <polygon points="90,10 96,24 84,24" fill="${accent}"/>
      <polygon points="90,170 96,156 84,156" fill="${accent}"/>
      <polygon points="10,90 24,96 24,84" fill="${accent}"/>
      <polygon points="170,90 156,96 156,84" fill="${accent}"/>
    </g>
    <g transform="rotate(${(-angleDeg * 1.4).toFixed(1)} 90 90)">
      <circle cx="90" cy="90" r="42" fill="none" stroke="#ffffff" stroke-width="1.3" stroke-dasharray="10 12" opacity="0.7"/>
      <polygon points="90,54 126,90 90,126 54,90" fill="none" stroke="${accent}" stroke-width="1.8" opacity="0.72"/>
    </g>
    <circle cx="90" cy="90" r="5" fill="${accent}"/>
    <circle cx="90" cy="90" r="11" fill="none" stroke="#fff8de" stroke-width="1.5"/>
  </svg>`;
}

export function treasureChestSvg(rarity, openProgress = 0) {
  const palettes = {
    bronze: { body: '#7c4322', dark: '#4d2712', trim: '#e09963', glow: '#f3b380' },
    silver: { body: '#496688', dark: '#273b54', trim: '#dcebff', glow: '#a9d8ff' },
    gold:   { body: '#b37416', dark: '#6d4108', trim: '#fff0a4', glow: '#ffe066' },
  };
  const p = palettes[rarity] || palettes.gold;
  const lidLift = Math.min(1, Math.max(0, openProgress)) * 24;
  const beamOpacity = Math.min(1, Math.max(0, openProgress));
  return `<svg viewBox="0 0 120 104" width="112" height="98" aria-hidden="true">
    <!-- Glow beam when opened -->
    <polygon points="22,52 98,52 114,4 6,4" fill="${p.glow}" opacity="${(beamOpacity * (rarity === 'gold' ? 0.55 : 0.34)).toFixed(2)}"/>
    <!-- Chest Base -->
    <polygon points="18,52 102,52 96,92 24,92" fill="${p.body}" stroke="${p.trim}" stroke-width="2.5"/>
    <rect x="26" y="54" width="68" height="34" fill="${p.dark}" opacity="0.5"/>
    <!-- Metal Straps -->
    <rect x="34" y="52" width="10" height="40" fill="${p.trim}"/>
    <rect x="76" y="52" width="10" height="40" fill="${p.trim}"/>
    <!-- Lid (lifts smoothly as openProgress goes 0 -> 1) -->
    <g transform="translate(0, ${(-lidLift).toFixed(1)})">
      <polygon points="14,52 24,28 96,28 106,52" fill="${p.body}" stroke="${p.trim}" stroke-width="2.5"/>
      <polygon points="34,52 38,28 48,28 44,52" fill="${p.trim}"/>
      <polygon points="76,52 72,28 82,28 86,52" fill="${p.trim}"/>
    </g>
    <!-- Center Clasp Lock -->
    <polygon points="60,44 68,52 60,62 52,52" fill="${p.trim}" stroke="#14223a" stroke-width="1.6"/>
    <circle cx="60" cy="52" r="2.6" fill="#14223a"/>
  </svg>`;
}
