const P = {
  fire: '<path d="M16 3c2 5-1 7 1 10 3-2 6 1 6 6a7 7 0 1 1-14 0c0-5 4-7 5-11 1 2 1 4 2 5z" fill="currentColor"/>',
  water: '<path d="M16 4c6 8 9 11 9 16a9 9 0 1 1-18 0c0-5 3-8 9-16z" fill="currentColor"/>',
  earth: '<path d="M6 22 16 6l10 16H6zm4 4h12l-2 3H12l-2-3z" fill="currentColor"/>',
  wind: '<path d="M4 12h16a4 4 0 1 0-3-6M4 18h20a3 3 0 1 1-2 5M4 24h12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  light: '<circle cx="16" cy="16" r="5" fill="currentColor"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4M6.5 6.5l2.8 2.8M22.7 22.7l2.8 2.8M25.5 6.5l-2.8 2.8M9.3 22.7l-2.8 2.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  dark: '<path d="M20 5a11 11 0 1 0 7 18A9 9 0 0 1 20 5z" fill="currentColor"/>',
  sword: '<path d="M18 4 28 14l-3 3-4-4-9 9-3-1 1-3 9-9-4-4 3-3zM8 24l-3 5 5-3" fill="currentColor"/>',
  spear: '<path d="M26 4 18 12l2 2 8-8-2-2zM16 14 6 28l3 1 9-13-2-2z" fill="currentColor"/>',
  staff: '<path d="M16 3c3 0 5 2 5 5 0 2-1 3-3 4v16h-4V12c-2-1-3-2-3-4 0-3 2-5 5-5z" fill="currentColor"/>',
  axe: '<path d="M8 8c6-4 14-3 16 2-4 1-7 3-8 6L8 28 5 25 14 14C12 12 9 11 8 8z" fill="currentColor"/>',
  dualblade: '<path d="M7 5 14 18l-3 2L4 8l3-3zm18 0 3 3-7 12-3-2L25 5zM10 22l6 6-2 2-6-6 2-2zm12 0 2 2-6 6-2-2 6-6z" fill="currentColor"/>',
  dualgun: '<path d="M5 12h12v4H9l-2 6H4l2-6H5v-4zm14 0h8v4h-4l1 6h-3l-1-6h-1v-4z" fill="currentColor"/>',
  hunt: '<circle cx="16" cy="16" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="16" r="3" fill="currentColor"/><path d="M16 4v4M16 24v4M4 16h4M24 16h4" stroke="currentColor" stroke-width="2"/>',
  escort: '<path d="M16 4 26 9v8c0 6-4 10-10 12C10 27 6 23 6 17V9l10-5z" fill="currentColor"/>',
  explore: '<circle cx="14" cy="14" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="m19 19 8 8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  boss: '<path d="M6 20c2-8 6-12 10-14 4 2 8 6 10 14-3 2-6 3-10 3s-7-1-10-3z" fill="currentColor"/><circle cx="12" cy="16" r="1.6" fill="#0b1220"/><circle cx="20" cy="16" r="1.6" fill="#0b1220"/>',
  lock: '<circle cx="16" cy="16" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 6v4M16 22v4M6 16h4M22 16h4" stroke="currentColor" stroke-width="2"/>',
  burst: '<path d="M16 2 19 12h10l-8 6 3 10-8-6-8 6 3-10-8-6h10z" fill="currentColor"/>',
  link: '<path d="M10 16a6 6 0 0 1 6-6h2M22 16a6 6 0 0 1-6 6h-2" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="10" cy="16" r="3" fill="currentColor"/><circle cx="22" cy="16" r="3" fill="currentColor"/>',
  chain: '<path d="M8 12h6v8H8a4 4 0 0 1 0-8zm10 0h6a4 4 0 0 1 0 8h-6v-8z" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  back: '<path d="M18 6 8 16l10 10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  auto: '<path d="M8 10h16v12H8z" fill="none" stroke="currentColor" stroke-width="2"/><path d="m13 13 7 3-7 3z" fill="currentColor"/>',
  skip: '<path d="M6 8v16l10-8L6 8zm12 0v16l10-8-10-8z" fill="currentColor"/>',
  chest: '<path d="M5 14h22v12H5zM5 14c0-5 5-8 11-8s11 3 11 8" fill="currentColor"/>',
  potion: '<path d="M13 4h6v5l4 7v10H9V16l4-7V4z" fill="currentColor"/>',
  ore: '<path d="M8 20 12 8h8l4 12-8 6-8-6z" fill="currentColor"/>',
  crystal: '<path d="M16 3 26 12 16 29 6 12 16 3z" fill="currentColor"/>',
  sigil: '<path d="M16 3 28 10v12L16 29 4 22V10L16 3z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16" cy="16" r="4" fill="currentColor"/>',
  ship: '<path d="M4 20h24l-3 6H7l-3-6zm4-2 3-8h10l3 8H8z" fill="currentColor"/>',
  star: '<path d="M16 3 19 12h10l-8 6 3 10-8-6-8 6 3-10-8-6h10z" fill="currentColor"/>',
  slash: '<path d="M6 24 24 6M10 26 26 10" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  dash: '<path d="M4 16h16l-4-6m4 6-4 6M22 10h6M22 22h6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  cyclone: '<path d="M16 6a10 10 0 1 1-8 16" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M16 11a5 5 0 1 0 4 8" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  guard: '<path d="M16 4 26 8v8c0 6-4 10-10 12C10 26 6 22 6 16V8l10-4z" fill="currentColor"/>',
  heal: '<path d="M14 6h4v8h8v4h-8v8h-4v-8H6v-4h8z" fill="currentColor"/>',
  bolt: '<path d="M18 3 8 18h7l-1 11 12-17h-8l0-9z" fill="currentColor"/>',
};

const SKILL_ICON = {
  galeSlash: 'slash', skyFang: 'dash', emeraldSpin: 'cyclone', windWard: 'guard',
  riftFlash: 'slash', flameLance: 'spear', blazeSweep: 'fire', tideBolt: 'water',
  mistVeil: 'heal', quakeAxe: 'axe', stoneWall: 'guard', nightCut: 'dualblade',
  lumenShot: 'light',
};

export function icon(name, extra = '') {
  const body = P[name] || P.star;
  return `<svg class="ico ${extra}" viewBox="0 0 32 32" aria-hidden="true">${body}</svg>`;
}

export function elemIcon(elem) {
  return icon(elem, `elem elem-${elem}`);
}

export function weaponIcon(w) {
  return icon(w, 'wpn');
}

export function skillIcon(id) {
  return icon(SKILL_ICON[id] || 'burst', 'sk');
}

export function questIcon(typeId) {
  return icon(typeId || 'hunt', 'qt');
}
