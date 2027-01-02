/** Ball numbering 1-15 + cue 0 */

export const SOLID = 'solid';
export const STRIPE = 'stripe';

export function ballType(id) {
  if (id >= 1 && id <= 7) return SOLID;
  if (id === 8) return 'eight';
  if (id >= 9 && id <= 15) return STRIPE;
  return 'cue';
}

/** Canonical colors (retro club palette). */
export const BALL_COLORS = {
  0: { fill: '#f7f4ee', stroke: '#ccc' },
  1: { fill: '#f4d03f', stroke: '#1a1a1a' },
  2: { fill: '#2e6bb8', stroke: '#1a1a1a' },
  3: { fill: '#c0392b', stroke: '#1a1a1a' },
  4: { fill: '#6c3483', stroke: '#1a1a1a' },
  5: { fill: '#e67e22', stroke: '#1a1a1a' },
  6: { fill: '#1e8449', stroke: '#1a1a1a' },
  7: { fill: '#8b0000', stroke: '#1a1a1a' },
  8: { fill: '#111111', stroke: '#333' },
  9: { fill: '#f4d03f', stripe: '#f7f4ee' },
  10: { fill: '#2e6bb8', stripe: '#f7f4ee' },
  11: { fill: '#c0392b', stripe: '#f7f4ee' },
  12: { fill: '#6c3483', stripe: '#f7f4ee' },
  13: { fill: '#e67e22', stripe: '#f7f4ee' },
  14: { fill: '#1e8449', stripe: '#f7f4ee' },
  15: { fill: '#8b0000', stripe: '#f7f4ee' },
};

export function remainingForGroup(group, pocketedIds) {
  const set = new Set(pocketedIds);
  const ids =
    group === SOLID
      ? [1, 2, 3, 4, 5, 6, 7]
      : group === STRIPE
        ? [9, 10, 11, 12, 13, 14, 15]
        : [];
  return ids.filter((id) => !set.has(id));
}