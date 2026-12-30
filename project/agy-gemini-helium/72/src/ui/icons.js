/**
 * Crisp unified inline SVG icon library for XIYU-OS (zero external assets).
 */

export const ICONS = {
  firewall: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l7 3v5c0 5-3.2 8.7-7 10-3.8-1.3-7-5-7-10V6l7-3z"/><path d="M7.5 11h9M12 6.5v11"/></svg>`,
  honeypot: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 3 19 7 19 15 12 19 5 15 5 7"/><circle cx="12" cy="11" r="2.6"/><path d="M12 3v4M12 15v4M5 7l4 2.5M19 7l-4 2.5"/></svg>`,
  gate: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="6" height="16" rx="1"/><rect x="15" y="4" width="6" height="16" rx="1"/><path d="M9 12h6M12 7v10" stroke-dasharray="2 2"/></svg>`,
  interceptor: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="12" r="5"/><path d="M14 12h7M18 9l3 3-3 3M5 12h2M10 7v2M10 15v2"/></svg>`,
  sandbox: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none"/></svg>`,
  repair: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>`,
  isolator: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v5M7 5l2.5 3M17 5l-2.5 3"/><rect x="5" y="9" width="14" height="11" rx="2"/><path d="M9 14.5h6"/></svg>`,
  downgrade: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 17l5-5 4 4 7-8"/><path d="M15 8h5v5"/><path d="M4 20h16" opacity="0.5"/></svg>`,
  restore: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5"/><path d="M12 9v6M9 12h6"/></svg>`,
  compute: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>`,
  intel: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.8"/></svg>`,
  core: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 21 7 21 17 12 22 3 17 3 7"/><circle cx="12" cy="12" r="3"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`,
  play: `<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="7,5 19,12 7,19"/></svg>`,
  camera: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M3 12h3M18 12h3M12 3v3M12 18v3"/></svg>`,
  volume: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 9 9 9 14 5 14 19 9 15 5 15"/><path d="M17.5 8.5a5 5 0 0 1 0 7M20 6a9 9 0 0 1 0 12"/></svg>`,
  mute: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 9 9 9 14 5 14 19 9 15 5 15"/><path d="M17 9l5 6M22 9l-5 6"/></svg>`,
  menu: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2V5z"/><path d="M4 19a2 2 0 0 1 2-2h13"/></svg>`,
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>`,
  rotate: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.6-6.3L21 8"/><path d="M21 3v5h-5"/></svg>`,
};

/**
 * Generates crisp mini-SVG network topology preview for Level Select cards.
 */
export function buildMapPreviewSvg(map) {
  const w = map.width;
  const h = map.height;
  const cell = 14;
  const pad = 6;
  const svgW = w * cell + pad * 2;
  const svgH = h * cell + pad * 2;
  let rects = '';
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const tile = map.tiles[z][x];
      const px = pad + x * cell;
      const py = pad + z * cell;
      let fill = '#131d28';
      let extra = '';
      if (tile.type === 'link') fill = '#214460';
      else if (tile.type === 'legacy') fill = '#8a622a';
      else if (tile.type === 'platform') fill = '#2c3d4f';
      else if (tile.type === 'node') {
        fill = '#e5a33a';
        extra = `<rect x="${px + 3}" y="${py + 3}" width="${cell - 6}" height="${cell - 6}" rx="2" fill="#172433"/>`;
      } else if (tile.type === 'entry') fill = '#4cb8ff';
      else if (tile.type === 'exit') fill = '#3ee09b';
      rects += `<rect x="${px + 1}" y="${py + 1}" width="${cell - 2}" height="${cell - 2}" rx="2" fill="${fill}"/>${extra}`;
    }
  }
  return `<svg viewBox="0 0 ${svgW} ${svgH}" class="map-preview-svg" aria-hidden="true">${rects}</svg>`;
}
