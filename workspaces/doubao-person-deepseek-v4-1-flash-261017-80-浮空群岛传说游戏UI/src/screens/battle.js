function stub(ctx, name) {
  return {
    name,
    mount(root) {
      root.innerHTML = `<section class="screen placeholder-screen" style="display:grid;place-items:center;background:#0a1c30;color:#f5e9ce"><h2 style="font-family:var(--font-serif);font-size:48px;letter-spacing:.2em">${name} · 建设中</h2></section>`;
    },
    destroy() {},
    onKey(e) { if (e.key === 'Escape') ctx.back(); },
    tick() {},
  };
}
export function createBattleScreen(ctx) { return stub(ctx, 'battle'); }
export function createUltimateShowcaseScreen(ctx) { return stub(ctx, 'ultimate'); }