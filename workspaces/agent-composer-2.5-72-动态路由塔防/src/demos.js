/** Scripted demos for video export — deterministic frame drivers */

export const DEMO_META = {
  "demo-1": { mapId: "segment", title: "分段取舍", fps: 24, duration: 20 },
  "demo-2": { mapId: "backbone", title: "旁路直通", fps: 24, duration: 22 },
  "demo-3": { mapId: "airgap", title: "蛰影现身", fps: 24, duration: 18 },
};

export function framesForDemo(runId) {
  const m = DEMO_META[runId];
  return Math.ceil(m.duration * m.fps);
}

export function setupDemoState(game, runId) {
  const meta = DEMO_META[runId];
  game.startMap(meta.mapId);
  game.paused = false;
  game.speed = 1;
  game.phase = "battle";
  game.waveIndex = meta.mapId === "airgap" ? 15 : meta.mapId === "backbone" ? 10 : 6;
  game.waveTimer = 999;
  game.spawnQueue = [];
  game.enemies = [];
  game.compute = 200;
  game.intel = 8;

  if (runId === "demo-1") {
    game.placeTower("interceptor", { kind: "vertex", id: "plat_b1" }, 0);
    game.placeTower("sandbox", { kind: "vertex", id: "plat_c1" }, 0);
    for (let i = 0; i < 6; i++) {
      game.spawnEnemy("A", "worm");
      game.spawnEnemy("B", "worm");
    }
  }
  if (runId === "demo-2") {
    game.placeTower("gate", { kind: "vertex", id: "n_agg" }, 0);
    for (let i = 0; i < 4; i++) game.spawnEnemy("C", "flood");
    game.spawnEnemy("B", "worm");
  }
  if (runId === "demo-3") {
    game.placeTower("repair", { kind: "vertex", id: "plat2" }, 0);
    game.spawnEnemy("A", "boss_zheyin");
    for (let i = 0; i < 5; i++) game.spawnEnemy("B", "ransom");
    game.lockedEdges.add("e_n_s");
    game.refreshRoutes();
  }

  game._exportClock = 0;
  game.demoDriver = makeDriver(runId);
  return meta;
}

function makeDriver(runId) {
  const actions = [];
  if (runId === "demo-1") {
    actions.push({ f: 12, fn: (g, ui, sc) => ui.setSubtitle("将网闸拖至西边界节点…", true) });
    actions.push({
      f: 36,
      fn: (g, ui, sc) => {
        g.placeTower("gate", { kind: "vertex", id: "n_west_bound" }, 0);
        g.setPreviewIsolation("n_west_bound", false);
        sc.focusOn(-4, 0.5, 10);
        ui.setSubtitle("预览：门户流量折向 DMZ 互联", true);
      },
    });
    actions.push({ f: 90, fn: (g, ui) => ui.setSubtitle("确认改道，办公网段威胁转向", true) });
    actions.push({ f: 160, fn: (_, ui) => ui.setSubtitle("", false) });
  }
  if (runId === "demo-2") {
    actions.push({ f: 10, fn: (g, ui, sc) => {
      ui.setSubtitle("洪峰：洪泛团冲击汇聚节点", true);
      sc.focusOn(2, 1, 11);
    }});
    actions.push({
      f: 48,
      fn: (g, ui) => {
        const gate = g.towers.find((t) => t.typeId === "gate");
        if (gate) {
          gate.hp = 0;
          g.onTowerDestroyed(gate);
        }
        ui.setSubtitle("网闸被冲垮，C/B 路线旁路直通", true);
      },
    });
    actions.push({
      f: 72,
      fn: (g, ui) => {
        g.degradedEdges.add("e_aa");
        g.refreshRoutes();
        ui.setSubtitle("互联网侧投放协议降级", true);
      },
    });
    actions.push({ f: 140, fn: (_, ui) => ui.setSubtitle("", false) });
  }
  if (runId === "demo-3") {
    actions.push({ f: 8, fn: (g, ui, sc) => {
      ui.setSubtitle("蛰影锁死运维环南段", true);
      sc.focusOn(-2, -2, 10);
    }});
    actions.push({ f: 40, fn: (g, ui) => {
      g.lockedEdges.add("e_n_s");
      g.refreshRoutes();
      ui.setSubtitle("各入口路线重新收敛", true);
    }});
    actions.push({
      f: 70,
      fn: (g, ui) => {
        const rep = g.towers.find((t) => t.typeId === "repair");
        if (rep) g.castSkill(rep);
        ui.setSubtitle("修复进程释放冗余切换", true);
      },
    });
    actions.push({ f: 120, fn: (_, ui) => ui.setSubtitle("", false) });
  }

  let idx = 0;
  return (frame, _fps, game, ui, scene) => {
    while (idx < actions.length && frame >= actions[idx].f) {
      actions[idx].fn(game, ui, scene);
      idx++;
    }
  };
}

export function attachVideoExport(game, ui, scene) {
  const api = {
    runs: ["demo-1", "demo-2", "demo-3"],
    _active: null,
    _fps: 24,
    async begin(runId, opts = {}) {
      const fps = opts.fps ?? 24;
      api._fps = fps;
      api._active = runId;
      game.exportMode = true;
      game.paused = true;
      const meta = setupDemoState(game, runId);
      scene.buildMap(game.map, game);
      scene.updateRoutes(game.map, game.routes, null);
      ui.showBattle(game);
      const frames = Math.ceil(meta.duration * fps);
      api._frames = frames;
      game._exportClock = 0;
      return { frames };
    },
    async frame(i) {
      if (!api._active) return;
      const driver = game.demoDriver;
      const dt = 1 / api._fps;
      for (let step = 0; step < 1; step++) {
        if (driver) driver(i, api._fps, game, ui, scene);
        game.tick(dt);
      }
      scene.updateBlockingVisuals(game);
      scene.updateRoutes(game.map, game.routes, game.previewRoutes && { routes: game.previewRoutes });
      scene.syncEntities(game);
      ui.updateHud(game);
      scene.render();
    },
    end() {
      api._active = null;
      game.exportMode = false;
      game.demoDriver = null;
      game.paused = false;
      ui.showMenu();
    },
  };
  window.videoExport = api;
  return api;
}