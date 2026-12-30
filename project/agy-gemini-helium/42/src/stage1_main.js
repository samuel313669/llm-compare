// Stage 1 bootstrap: verifies core DDA raycaster, procedural textures, and map rendering.
(function () {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = false;

  const banner = document.getElementById('stage-banner');
  banner.textContent = 'STAGE 1 · DDA RAYCASTER & PROCEDURAL TEXTURES';
  banner.classList.remove('hidden');

  const textures = G.Textures.generateAll();
  const map = G.Map;
  const cam = {
    x: map.spawn.x,
    y: map.spawn.y,
    dirX: map.spawn.dirX,
    dirY: map.spawn.dirY,
    planeX: map.spawn.planeX,
    planeY: map.spawn.planeY,
  };

  function setAngle(rad) {
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    cam.dirX = c;
    cam.dirY = s;
    cam.planeX = -s * G.CONST.FOV_SCALE;
    cam.planeY = c * G.CONST.FOV_SCALE;
  }

  let running = true;
  let autoPan = false;
  let baseAngle = Math.atan2(cam.dirY, cam.dirX);
  let lastT = performance.now();
  let frameCount = 0;

  function tick(now) {
    if (!running) return;
    const t = now * 0.001;
    if (autoPan) {
      setAngle(baseAngle + Math.sin(t * 0.5) * 0.55);
    }
    G.Raycaster.renderScene(ctx, G.CONST.RENDER_H, map, cam, textures, {
      time: t,
      flashBoost: 0,
      bobOffset: 0,
    });
    frameCount++;
    lastT = now;
    requestAnimationFrame(tick);
  }

  // Minimal read-only + camera-probe debug hook for automated Stage 1 verification
  window.__RAYCASTER_TEST__ = {
    stage: 1,
    getState: () => ({
      cam: { ...cam },
      frameCount,
      mapValid: map.validateConnectivity(),
      zBuffer: Array.from(G.Raycaster.getZBuffer()),
    }),
    setCamera: (x, y, angle) => {
      autoPan = false;
      cam.x = x;
      cam.y = y;
      setAngle(angle);
      G.Raycaster.renderScene(ctx, G.CONST.RENDER_H, map, cam, textures, { time: 0 });
    },
    setAutoPan: (on) => {
      autoPan = Boolean(on);
    },
    castWallRay: G.Raycaster.castWallRay,
    getMap: () => map,
    getTextures: () => ({
      wallKeys: Object.keys(textures.walls).map(Number),
      size: G.CONST.TEX_SIZE,
      uniqueCounts: Object.fromEntries(
        Object.entries(textures.walls).map(([k, arr]) => [k, new Set(arr).size])
      ),
      floorUnique: new Set(textures.floor).size,
      ceilingUnique: new Set(textures.ceiling).size,
    }),
    renderNow: () => {
      G.Raycaster.renderScene(ctx, G.CONST.RENDER_H, map, cam, textures, { time: 0 });
    },
  };

  requestAnimationFrame(tick);
})();
