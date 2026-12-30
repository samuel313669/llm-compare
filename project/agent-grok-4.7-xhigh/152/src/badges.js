const SHAPES = {
  tft: (c) =>
    `<circle cx="20" cy="20" r="15" fill="${c}" opacity=".18"/><path d="M11 20a9 9 0 0 1 15-6" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><path d="M29 20a9 9 0 0 1-15 6" fill="none" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/><circle cx="14" cy="14" r="2.2" fill="${c}"/><circle cx="26" cy="26" r="2.2" fill="${c}"/>`,
  ac: (c) =>
    `<circle cx="20" cy="20" r="14" fill="none" stroke="${c}" stroke-width="2.4"/><circle cx="20" cy="20" r="7" fill="${c}" opacity=".85"/>`,
  ad: (c) =>
    `<polygon points="20,6 34,20 20,34 6,20" fill="${c}" opacity=".9"/><polygon points="20,13 27,20 20,27 13,20" fill="#fff7ed"/>`,
  grim: (c) =>
    `<rect x="8" y="8" width="24" height="24" rx="3" fill="${c}"/><path d="M13 27 L27 13" stroke="#fff7ed" stroke-width="2.6" stroke-linecap="round"/>`,
  tf2t: (c) =>
    `<path d="M8 24 L16 12 L20 18 L24 12 L32 24" fill="none" stroke="${c}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="20" cy="28" r="2.4" fill="${c}"/>`,
  pavlov: (c) =>
    `<path d="M7 22 C12 10, 16 30, 20 20 S28 10, 33 22" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/><circle cx="20" cy="20" r="2.2" fill="${c}"/>`,
  random: (c) =>
    `<circle cx="12" cy="14" r="3" fill="${c}"/><circle cx="26" cy="12" r="2.2" fill="${c}"/><circle cx="20" cy="22" r="3.4" fill="${c}"/><circle cx="29" cy="27" r="2.4" fill="${c}"/><circle cx="12" cy="28" r="2" fill="${c}"/>`,
  prober: (c) =>
    `<circle cx="17" cy="17" r="8" fill="none" stroke="${c}" stroke-width="2.4"/><path d="M23 23 L31 31" stroke="${c}" stroke-width="2.8" stroke-linecap="round"/><circle cx="17" cy="17" r="2.2" fill="${c}"/>`,
  human: (c) =>
    `<circle cx="20" cy="14" r="5" fill="${c}"/><path d="M10 30c2-7 18-7 20 0" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`,
};

export function strategyBadge(strategy, size = 40) {
  const draw = SHAPES[strategy.id] || SHAPES.random;
  return `<svg class="badge-svg" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">${draw(
    strategy.color
  )}</svg>`;
}
