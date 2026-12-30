export const MONSTER_SVG = {
  jaw_worm: `<svg viewBox="0 0 120 140" class="monster-svg"><path d="M20 90 Q60 50 100 90 L90 110 Q60 95 30 110 Z" fill="#6b4a32"/><circle cx="40" cy="85" r="5" fill="#ff9f43"/><circle cx="80" cy="85" r="5" fill="#ff9f43"/><path d="M35 95 L25 115 M85 95 L95 115" stroke="#4a3525" stroke-width="4"/></svg>`,
  hex_ghost: `<svg viewBox="0 0 120 140" class="monster-svg"><path d="M60 25 L95 50 L95 90 L60 115 L25 90 L25 50 Z" fill="#4a3d6b" opacity=".85"/><circle cx="48" cy="62" r="5" fill="#e056fd"/><circle cx="72" cy="62" r="5" fill="#e056fd"/><path d="M45 85 Q60 75 75 85" stroke="#9b59b6" fill="none" stroke-width="2"/></svg>`,
  slime: `<svg viewBox="0 0 120 140" class="monster-svg"><ellipse cx="60" cy="90" rx="48" ry="38" fill="#3d6b4f"/><ellipse cx="60" cy="70" rx="42" ry="50" fill="#5fa67a" opacity=".9"/><circle cx="42" cy="62" r="6" fill="#e8f5e9"/><circle cx="78" cy="62" r="6" fill="#e8f5e9"/><circle cx="44" cy="64" r="2.5" fill="#1b1b1b"/><circle cx="80" cy="64" r="2.5" fill="#1b1b1b"/></svg>`,
  cultist: `<svg viewBox="0 0 120 140" class="monster-svg"><path d="M60 20 L95 120 L25 120 Z" fill="#2a2038"/><circle cx="60" cy="48" r="16" fill="#1a1520"/><circle cx="54" cy="46" r="3" fill="#c9a227"/><circle cx="66" cy="46" r="3" fill="#c9a227"/><path d="M48 70 Q60 85 72 70" stroke="#8b5cf6" fill="none" stroke-width="2"/></svg>`,
  poison_mite: `<svg viewBox="0 0 120 140" class="monster-svg"><ellipse cx="60" cy="75" rx="40" ry="28" fill="#4a3b2a"/><path d="M25 75 Q60 40 95 75" fill="#6b5340"/><circle cx="45" cy="70" r="5" fill="#9ae65c"/><circle cx="75" cy="70" r="5" fill="#9ae65c"/><path d="M35 95 L30 115 M50 98 L48 118 M70 98 L72 118 M85 95 L90 115" stroke="#3d2f22" stroke-width="3"/></svg>`,
  boss_sentinel: `<svg viewBox="0 0 120 140" class="monster-svg"><rect x="35" y="25" width="50" height="70" rx="6" fill="#3d3458"/><rect x="28" y="95" width="64" height="30" rx="4" fill="#2a2438"/><circle cx="48" cy="50" r="8" fill="#d4af37"/><circle cx="72" cy="50" r="8" fill="#d4af37"/><path d="M15 55 L35 55 M85 55 L105 55" stroke="#8b7ec8" stroke-width="4"/><path d="M60 15 L60 25" stroke="#c9a227" stroke-width="3"/></svg>`,
};

export function intentIcon(intent) {
  if (!intent) return '❔';
  switch (intent.type) {
    case 'attack':
      return '⚔️';
    case 'block':
      return '🛡️';
    case 'debuff':
      return intent.status === 'poison' ? '☠️' : '☠️';
    case 'buff':
      return '⚡';
    default:
      return '❔';
  }
}