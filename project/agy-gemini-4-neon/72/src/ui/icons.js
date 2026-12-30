// Crisp bespoke SVG icons for all towers, enemies, bosses, items, resources, and map schematics.

export const SVG_ICONS = {
  // --- Towers ---
  firewall: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
    <path d="M18 4 L30 9 V18 C30 25 24.5 30 18 32 C11.5 30 6 25 6 18 V9 Z" fill="currentColor" fill-opacity="0.16"/>
    <path d="M11 14 H25 M10 19 H26 M12 24 H24" stroke-width="2.2"/>
  </svg>`,

  honeypot: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2">
    <polygon points="18,4 29,11 29,25 18,32 7,25 7,11" fill="currentColor" fill-opacity="0.15"/>
    <polygon points="18,10 24,18 18,26 12,18" fill="currentColor" fill-opacity="0.45"/>
    <circle cx="18" cy="18" r="2.6" fill="currentColor"/>
  </svg>`,

  airgap: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2">
    <rect x="5" y="7" width="10" height="22" rx="2" fill="currentColor" fill-opacity="0.22"/>
    <rect x="21" y="7" width="10" height="22" rx="2" fill="currentColor" fill-opacity="0.22"/>
    <line x1="18" y1="4" x2="18" y2="32" stroke="#ef4444" stroke-width="2.6" stroke-dasharray="4 3"/>
    <circle cx="18" cy="18" r="3" fill="#ef4444" stroke="none"/>
  </svg>`,

  interceptor: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round">
    <polygon points="18,4 28,28 18,23 8,28" fill="currentColor" fill-opacity="0.2"/>
    <line x1="18" y1="4" x2="18" y2="23" stroke-width="2.4"/>
    <circle cx="18" cy="17" r="3.5" fill="currentColor" fill-opacity="0.5"/>
  </svg>`,

  sandbox: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="18" cy="18" r="13" stroke-dasharray="5 3" stroke-opacity="0.65"/>
    <circle cx="18" cy="18" r="7" fill="currentColor" fill-opacity="0.18"/>
    <line x1="18" y1="18" x2="28" y2="9" stroke-width="2.2"/>
    <circle cx="18" cy="18" r="2.6" fill="currentColor"/>
  </svg>`,

  repair: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="18" cy="18" r="13" fill="currentColor" fill-opacity="0.14"/>
    <path d="M15 9 H21 V15 H27 V21 H21 V27 H15 V21 H9 V15 H15 Z" fill="currentColor" fill-opacity="0.48"/>
  </svg>`,

  // --- Items ---
  isolator: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2">
    <polygon points="18,4 27,13 27,26 18,32 9,26 9,13" fill="currentColor" fill-opacity="0.2"/>
    <line x1="18" y1="9" x2="18" y2="27" stroke-width="2.6"/>
    <circle cx="18" cy="18" r="5" stroke-dasharray="3 2"/>
  </svg>`,

  downgrade: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <rect x="5" y="7" width="26" height="22" rx="4" fill="currentColor" fill-opacity="0.14"/>
    <polyline points="8,18 13,18 16,12 20,24 23,18 28,18" stroke-width="2.2"/>
  </svg>`,

  backup: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
    <path d="M9 17 A9.5 9.5 0 1 1 11.5 24.5"/>
    <polyline points="5,15 9,18 13,14"/>
    <path d="M18 13 V23 M13 18 H23" stroke-width="2"/>
  </svg>`,

  // --- Enemies & Bosses ---
  worm: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="9" cy="20" r="4" fill="currentColor" fill-opacity="0.25"/>
    <circle cx="16" cy="15" r="4.5" fill="currentColor" fill-opacity="0.35"/>
    <circle cx="23" cy="11" r="5" fill="currentColor" fill-opacity="0.5"/>
    <path d="M26 7 L30 5 M27 12 L31 13" stroke-width="2"/>
  </svg>`,

  flood: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2">
    <polygon points="16,3 21,10 29,11 23,18 25,27 16,23 7,27 9,18 3,11 11,10" fill="currentColor" fill-opacity="0.28"/>
    <circle cx="16" cy="16" r="4" fill="currentColor"/>
  </svg>`,

  trojan: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2">
    <rect x="8" y="8" width="16" height="16" rx="2" fill="currentColor" fill-opacity="0.18"/>
    <path d="M4 12 L8 14 M4 20 L8 18 M28 12 L24 14 M28 20 L24 18"/>
    <circle cx="16" cy="16" r="3.2" fill="currentColor"/>
  </svg>`,

  ransom: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2">
    <rect x="8" y="14" width="16" height="13" rx="2" fill="currentColor" fill-opacity="0.25"/>
    <path d="M11 14 V10 A5 5 0 0 1 21 10 V14"/>
    <circle cx="16" cy="20" r="2.3" fill="currentColor"/>
  </svg>`,

  rogueap: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2">
    <polygon points="16,8 26,16 16,20 6,16" fill="currentColor" fill-opacity="0.28"/>
    <path d="M10 23 A8 8 0 0 1 22 23 M13 26 A4.5 4.5 0 0 1 19 26"/>
    <line x1="4" y1="10" x2="11" y2="10"/><line x1="21" y1="10" x2="28" y2="10"/>
  </svg>`,

  packer: `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2">
    <polygon points="16,4 27,10 27,22 16,28 5,22 5,10" fill="currentColor" fill-opacity="0.2"/>
    <polygon points="16,9 22,12.5 22,19.5 16,23 10,19.5 10,12.5" fill="currentColor" fill-opacity="0.45"/>
  </svg>`,

  boss_wankui: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2">
    <polygon points="18,6 27,13 25,25 18,29 11,25 9,13" fill="currentColor" fill-opacity="0.32"/>
    <path d="M9 13 L3 9 M9 19 L2 19 M11 25 L4 29 M27 13 L33 9 M27 19 L34 19 M25 25 L32 29"/>
    <circle cx="18" cy="17" r="4" fill="currentColor"/>
  </svg>`,

  boss_mirage: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2">
    <polygon points="18,3 25,18 18,33 11,18" fill="currentColor" fill-opacity="0.32"/>
    <ellipse cx="18" cy="18" rx="14" ry="5" stroke-dasharray="4 2"/>
    <circle cx="18" cy="18" r="3" fill="currentColor"/>
  </svg>`,

  boss_shadow: `<svg viewBox="0 0 36 36" fill="none" stroke="currentColor" stroke-width="2">
    <path d="M18 7 L33 12 L25 22 L18 31 L11 22 L3 12 Z" fill="currentColor" fill-opacity="0.32"/>
    <path d="M13 15 H23" stroke="#fff" stroke-width="2.4"/>
    <circle cx="18" cy="21" r="2.6" fill="currentColor"/>
  </svg>`,
};

/**
 * Render an accurate mini tactical schematic SVG directly from the map's actual grid tiles!
 */
export function renderMapSchematicSVG(map) {
  const cell = 12;
  const w = map.cols * cell;
  const h = map.rows * cell;
  let rects = '';
  for (let z = 0; z < map.rows; z++) {
    for (let x = 0; x < map.cols; x++) {
      const t = map.tiles[z][x];
      if (t === 0) continue;
      let fill = '#1e3a5f';
      let r = 1.5;
      if (t === 1) fill = '#2c5b88';
      else if (t === 2) fill = '#d97706';
      else if (t === 3) fill = '#a855f7';
      else if (t === 4) fill = '#164e63';
      else if (t === 5) fill = map.id === 'airgap' ? '#7f1d1d' : map.id === 'backbone' ? '#0891b2' : '#334155';
      else if (t === 6) fill = '#38e8ff';
      else if (t === 7) fill = '#34d399';
      rects += `<rect x="${x * cell + 1}" y="${z * cell + 1}" width="${cell - 2}" height="${cell - 2}" rx="${r}" fill="${fill}"/>`;
    }
  }
  return `<svg class="map-schematic-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet">${rects}</svg>`;
}
