const BADGE_SVG = {
  tft: `<svg viewBox="0 0 36 36" fill="none"><rect x="3" y="3" width="30" height="30" rx="8" fill="#EFF6FF" stroke="#2563EB" stroke-width="2"/><path d="M11 14H25L21 10M25 22H11L15 26" stroke="#2563EB" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  ac: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="14" fill="#ECFDF5" stroke="#059669" stroke-width="2"/><path d="M18 10V26M10 18H26" stroke="#059669" stroke-width="2.4" stroke-linecap="round"/></svg>`,
  ad: `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,4 32,29 4,29" fill="#FEF2F2" stroke="#DC2626" stroke-width="2"/><path d="M18 13V20M18 24.5V25" stroke="#DC2626" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  grim: `<svg viewBox="0 0 36 36" fill="none"><path d="M18 4L30 9V18C30 25 24.5 30 18 32C11.5 30 6 25 6 18V9L18 4Z" fill="#F5F3FF" stroke="#7C3AED" stroke-width="2"/><path d="M19 10L14 18H19L17 26L23 17H18L19 10Z" fill="#7C3AED"/></svg>`,
  tf2t: `<svg viewBox="0 0 36 36" fill="none"><rect x="4" y="6" width="28" height="24" rx="12" fill="#ECFEFF" stroke="#0891B2" stroke-width="2"/><circle cx="13.5" cy="18" r="3.5" fill="#0891B2"/><circle cx="22.5" cy="18" r="3.5" stroke="#0891B2" stroke-width="2" fill="none"/></svg>`,
  pavlov: `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="13.5" fill="#FFFBEB" stroke="#D97706" stroke-width="2"/><path d="M11 16A7 7 0 0 1 24 14M25 20A7 7 0 0 1 12 22" stroke="#D97706" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  random: `<svg viewBox="0 0 36 36" fill="none"><rect x="5" y="5" width="26" height="26" rx="7" fill="#F1F5F9" stroke="#64748B" stroke-width="2"/><circle cx="12" cy="12" r="2.2" fill="#64748B"/><circle cx="24" cy="24" r="2.2" fill="#64748B"/></svg>`,
  prober: `<svg viewBox="0 0 36 36" fill="none"><circle cx="16" cy="16" r="10" fill="#FDF2F8" stroke="#DB2777" stroke-width="2"/><path d="M23.5 23.5L30.5 30.5" stroke="#DB2777" stroke-width="2.8" stroke-linecap="round"/><circle cx="16" cy="16" r="3" fill="#DB2777"/></svg>`,
};

export function strategyBadge(id, size = 28) {
  const inner = BADGE_SVG[id] || BADGE_SVG.tft;
  return inner.replace("<svg", `<svg width="${size}" height="${size}"`);
}