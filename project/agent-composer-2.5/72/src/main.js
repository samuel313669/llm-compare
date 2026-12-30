import { GameEngine } from "./engine.js";
import { Scene3D } from "./scene.js";
import { UI } from "./ui.js";
import { initAudio, sfx, startAmbience, setMuted } from "./audio.js";
import { attachVideoExport } from "./demos.js";

const canvas = document.getElementById("game-canvas");
const game = new GameEngine();
const scene = new Scene3D(canvas);
const ui = new UI(document.getElementById("ui-root"));

initAudio();
attachVideoExport(game, ui, scene);

let stopAmb = null;
let pendingTower = null;
let facing = 0;

ui.action(handleAction);

game.on((type, payload) => {
  if (type === "routes") scene.updateRoutes(game.map, payload.routes, game.previewRoutes && { routes: game.previewRoutes });
  if (type === "preview") scene.updateRoutes(game.map, game.routes, payload && { routes: payload.routes });
  if (type === "toast") ui.toast(payload.msg);
  if (type === "towerPlaced") sfx.place();
  if (type === "fire") sfx.fire();
  if (type === "leak") sfx.leak();
  if (type === "isolate") sfx.isolate();
  if (type === "end") {
    payload.won ? sfx.win() : sfx.lose();
    ui.showEnd(payload.won, payload.stats);
  }
  if (type === "tick") ui.updateHud(game);
  scene.updateBlockingVisuals(game);
  scene.syncEntities(game);
});

function handleAction(act) {
  switch (act.type) {
    case "startMap":
      if (stopAmb) stopAmb();
      game.startMap(act.mapId);
      scene.buildMap(game.map, game);
      scene.updateRoutes(game.map, game.routes, null);
      scene.resetCamera();
      ui.showBattle(game);
      stopAmb = startAmbience(act.mapId);
      break;
    case "toMenu":
      game.phase = "menu";
      ui.showMenu();
      scene.clearMap();
      break;
    case "retry":
      handleAction({ type: "startMap", mapId: game.mapId });
      break;
    case "speed":
      game.paused = act.value === 0;
      game.speed = act.value || 1;
      ui.updateHud(game);
      break;
    case "resetCam":
      scene.resetCamera();
      break;
    case "upgrade":
      game.upgradeTower(act.tower);
      ui.showInspect({ tower: act.tower }, game);
      break;
    case "skill":
      game.castSkill(act.tower);
      break;
    case "remove":
      game.removeTower(act.tower);
      ui.showInspect(null, game);
      game.refreshRoutes();
      break;
    case "item":
      if (act.item === "restore") game.useItem("restore", { tower: act.tower });
      else if (act.nodeId) game.useItem("isolator", { nodeId: act.nodeId });
      break;
    case "toggleMute":
      setMuted(true);
      sfx.ui();
      break;
    case "playDemo":
      window.videoExport.begin(act.demo, { fps: 24 }).then(async (r) => {
        for (let i = 0; i < r.frames; i++) await window.videoExport.frame(i);
        window.videoExport.end();
      });
      break;
    default:
      break;
  }
}

canvas.addEventListener("dragover", (e) => e.preventDefault());

canvas.addEventListener("drop", (e) => {
  e.preventDefault();
  const type = e.dataTransfer.getData("text/plain") || ui.dragType;
  if (!type || game.phase !== "battle") return;
  const rect = canvas.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  const hit = scene.pick(game, nx, ny);
  if (!hit) return;
  const target =
    hit.kind === "edge"
      ? { kind: "edge", id: hit.id }
      : { kind: "vertex", id: hit.id };
  const t = game.placeTower(type, target, facing);
  if (t) {
    ui.showInspect({ tower: t }, game);
    scene.syncEntities(game);
    game.refreshRoutes();
  }
});

canvas.addEventListener("click", (e) => {
  if (e.button !== 0 || game.phase !== "battle") return;
  const rect = canvas.getBoundingClientRect();
  const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  const hit = scene.pick(game, nx, ny);
  if (!hit) {
    ui.showInspect(null, game);
    game.setPreviewIsolation(null, false);
    return;
  }
  if (hit.kind === "vertex") {
    const v = hit.v;
    if (v?.kind === "node") {
      game.setPreviewIsolation(v.id, true);
    }
    const tower = game.towers.find((t) => t.slot.vertexId === hit.id);
    if (tower) ui.showInspect({ tower }, game);
    else ui.showInspect({ vertex: v }, game);
  } else {
    const tower = game.towers.find((t) => t.slot.edgeId === hit.id);
    if (tower) ui.showInspect({ tower }, game);
  }
});

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!game.exportMode) {
    game.tick(dt);
    if (game.phase === "battle") scene.syncEntities(game);
    scene.render();
  }
  requestAnimationFrame(loop);
}

ui.showMenu();
requestAnimationFrame(loop);