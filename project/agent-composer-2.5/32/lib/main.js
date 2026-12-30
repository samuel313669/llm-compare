var TrafficLab = globalThis.TrafficLab;

function boot() {
  const canvas = document.getElementById('sim');
  const sim = new TrafficLab.Simulation();
  const ui = new TrafficLab.UI(sim, canvas);

  function resize() {
    const wrap = document.getElementById('sim-wrap');
    canvas.width = wrap.clientWidth * devicePixelRatio;
    canvas.height = Math.max(520, wrap.clientHeight) * devicePixelRatio;
    ui.resizeSparkline();
  }
  window.addEventListener('resize', resize);
  resize();

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    sim.tick(dt);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(devicePixelRatio, devicePixelRatio);
    sim.render(ctx, canvas.width / devicePixelRatio, canvas.height / devicePixelRatio, now / 1000);
    ui.update();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
}

TrafficLab.__test = {
  runHeadlessTicks(n = 120, dt = 1 / 30) {
    const sim = new TrafficLab.Simulation();
    for (let i = 0; i < n; i++) sim.tick(dt);
    return sim;
  },
};