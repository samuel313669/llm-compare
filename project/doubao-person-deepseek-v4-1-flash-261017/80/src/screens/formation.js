export function createFormationScreen(ctx) {
  return {
    name: 'formation',
    mount(root) {
      root.innerHTML = `<section class="screen placeholder-screen" style="display:grid;place-items:center;background:#0a1c30;color:#f5e9ce"><h2 style="font-family:var(--font-serif);font-size:48px;letter-spacing:.2em">编队养成 · 建设中</h2></section>`;
    },
    destroy() {},
    onKey(e) { if (e.key === 'Escape') ctx.back(); },
    tick() {},
  };
}