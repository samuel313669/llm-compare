let lastFrame = performance.now();
let fps = 60;
let frames = 0;
let fpsAcc = 0;

function loop(now) {
  const rawDt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  frames += 1;
  fpsAcc += rawDt;
  if (fpsAcc >= 0.5) {
    fps = Math.round(frames / fpsAcc);
    frames = 0;
    fpsAcc = 0;
  }

  tickSimulation(rawDt, now);
  drawFrame(now);
  refreshUI();

  if (window.__RND__) window.__RND__.fps = fps;
  requestAnimationFrame(loop);
}

function boot() {
  initSimulation();
  checkIslands();
  const canvas = document.getElementById('map');
  initRenderer(canvas);
  bindUI(canvas);
  installDebugAPI();
  window.__RND__.ready = true;
  AudioEngine.startRain();
  requestAnimationFrame(loop);
}

boot();