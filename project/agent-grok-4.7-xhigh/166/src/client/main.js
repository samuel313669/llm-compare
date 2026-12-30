import { GEN_MODE } from "../../lib/tiles.mjs";
import { normalizeSeed } from "../../lib/rng.mjs";
import {
  newGame,
  bootstrapState,
  tryPlayerMove,
  tryPlayerWait,
  clickTile,
  useHotbar,
  cycleWeapon,
  inspectTile,
  restartGame,
  modeLabel,
} from "../../lib/game-engine.mjs";
import { generateDungeon } from "../../lib/dungeon-gen.mjs";
import { FOG } from "../../lib/fov.mjs";
import { createAudioBus } from "./audio.js";
import { createRenderer } from "./render.js";
import { CONSUMABLES, WEAPONS, weaponById } from "../../lib/items.mjs";

const canvas = document.getElementById("main");
const minimap = document.getElementById("minimap");
const renderer = createRenderer(canvas, minimap);
const audio = createAudioBus();

const ui = {
  seed: document.getElementById("seed-input"),
  mode: document.getElementById("mode-select"),
  hp: document.getElementById("st-hp"),
  floor: document.getElementById("st-floor"),
  seedLabel: document.getElementById("st-seed"),
  turn: document.getElementById("st-turn"),
  xp: document.getElementById("st-xp"),
  lv: document.getElementById("st-lv"),
  gold: document.getElementById("st-gold"),
  kills: document.getElementById("st-kills"),
  hpFill: document.getElementById("hp-fill"),
  xpFill: document.getElementById("xp-fill"),
  log: document.getElementById("log"),
  hotbar: document.getElementById("hotbar"),
  weapons: document.getElementById("weapons"),
  inspect: document.getElementById("inspect"),
  overlay: document.getElementById("overlay"),
  overlayTitle: document.getElementById("overlay-title"),
  overlayBody: document.getElementById("overlay-body"),
  vizBanner: document.getElementById("viz-banner"),
  mute: document.getElementById("btn-mute"),
};

let game = bootstrapState(newGame({ seed: ui.seed.value, mode: ui.mode.value }));
let hover = null;
let viz = {
  active: false,
  playing: false,
  dungeon: null,
  timer: 0,
};

function currentSeed() {
  return normalizeSeed(ui.seed.value);
}

function startGame(sameSeed) {
  const seed = sameSeed ? game.seed : currentSeed();
  ui.seed.value = String(seed);
  game = restartGame({ seed, mode: ui.mode.value, floor: 1 });
  viz.active = false;
  viz.playing = false;
  ui.overlay.classList.remove("show");
  ui.vizBanner.classList.remove("show");
  audio.play("ui");
  syncUi();
}

function syncUi() {
  const p = game.player;
  ui.hp.textContent = `${Math.max(0, p.hp)}/${p.maxHp}`;
  ui.floor.textContent = String(game.floor);
  ui.seedLabel.textContent = String(game.seed);
  ui.turn.textContent = String(game.turn);
  ui.xp.textContent = String(p.xp);
  ui.lv.textContent = String(p.level);
  ui.gold.textContent = String(p.gold);
  ui.kills.textContent = String(p.kills);
  ui.hpFill.style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
  ui.xpFill.style.width = `${Math.min(100, (p.xp / (p.level * 20)) * 100)}%`;
  ui.mute.textContent = audio.isMuted() ? "取消静音" : "静音";

  ui.weapons.innerHTML = "";
  for (const id of p.weapons) {
    const w = weaponById(id);
    const el = document.createElement("button");
    el.className = "slot" + (p.weapon === id ? " armed" : "");
    el.type = "button";
    el.innerHTML = `<strong>${w.name}</strong>${w.desc}`;
    el.addEventListener("click", () => {
      p.weapon = id;
      game.logPush(`装备 ${w.name}`);
      audio.play("ui");
      syncUi();
    });
    ui.weapons.appendChild(el);
  }

  ui.hotbar.innerHTML = "";
  p.hotbar.forEach((item, i) => {
    const el = document.createElement("button");
    el.className = "slot" + (item ? "" : " empty");
    el.type = "button";
    const meta = item ? CONSUMABLES[item] : null;
    el.innerHTML = meta
      ? `<strong>${i + 1}. ${meta.name}</strong>${meta.desc}`
      : `<strong>${i + 1}.</strong>空`;
    el.addEventListener("click", () => {
      audio.unlock();
      const before = game.turn;
      useHotbar(game, i);
      if (item === "potion") audio.play("potion");
      else if (item === "firebomb") audio.play("ignite");
      else if (item === "poison") audio.play("poison");
      else audio.play("ui");
      if (game.over) onDeath();
      syncUi();
      void before;
    });
    ui.hotbar.appendChild(el);
  });

  ui.log.innerHTML = game.logs
    .slice(0, 18)
    .map((l) => `<div>[${l.turn}] ${l.text}</div>`)
    .join("");

  if (hover) {
    const info = inspectTile(game, hover.x, hover.y);
    if (!info) ui.inspect.textContent = "超出地图。";
    else if (info.fog === FOG.HIDDEN) ui.inspect.innerHTML = `<b>(${info.x}, ${info.y})</b> 未探索的黑暗。`;
    else {
      const enemy = info.enemy
        ? `<br/>敌人：<b>${info.enemy.name}</b> HP ${info.enemy.hp}/${info.enemy.maxHp} · 意图 ${info.enemy.intent?.label || "-"}`
        : "";
      const extra = `${info.burning ? "<br/>地面正在燃烧" : ""}${info.poison ? `<br/>毒雾浓度 ${info.poison}` : ""}`;
      ui.inspect.innerHTML = `<b>(${info.x}, ${info.y})</b> ${renderer.fogName(info.fog)}<br/>地形：${renderer.tileName(info.tile)}${enemy}${extra}`;
    }
  }

  if (game.over) onDeath();
}

function onDeath() {
  ui.overlay.classList.add("show");
  ui.overlayTitle.textContent = "你倒在了黑暗中";
  ui.overlayBody.textContent = `层数 ${game.stats.deepest} · 击杀 ${game.player.kills} · 金币 ${game.player.gold} · 回合 ${game.turn} · 种子 ${game.seed}`;
}

function afterAction(kind) {
  if (kind === "move") audio.play("footstep");
  if (kind === "attack") audio.play("slash");
  if (kind === "chest") audio.play("chest");
  if (game.player.hp < game.player.maxHp && kind === "hurt") audio.play("hurt");
  const onStairs = game.dungeon && game.grid[game.player.y] && game.grid[game.player.y][game.player.x];
  void onStairs;
  if (game.over) {
    audio.play("death");
    onDeath();
  }
  syncUi();
}

function handleMove(dx, dy) {
  if (viz.active || game.over) return;
  audio.unlock();
  const hp0 = game.player.hp;
  const floor0 = game.floor;
  const foe = game.enemies.find((e) => e.hp > 0 && e.x === game.player.x + dx && e.y === game.player.y + dy);
  const chest = game.grid[game.player.y + dy]?.[game.player.x + dx] === 5;
  tryPlayerMove(game, dx, dy);
  if (game.floor > floor0) audio.play("stairs");
  else if (foe) audio.play(game.player.weapon === "hammer" ? "knockback" : "slash");
  else if (chest) audio.play("chest");
  else audio.play("footstep");
  if (game.player.hp < hp0) audio.play("hurt");
  afterAction();
}

function beginViz(play) {
  viz.dungeon = generateDungeon(ui.mode.value, currentSeed(), { floor: 1, recordSteps: true });
  viz.dungeon.stepper.reset();
  viz.active = true;
  viz.playing = play;
  ui.vizBanner.classList.add("show");
  ui.vizBanner.textContent = viz.dungeon.stepper.current().label;
  document.getElementById("btn-replay").classList.toggle("active", play);
  document.getElementById("btn-step").classList.toggle("active", !play);
}

function stepViz() {
  if (!viz.active) beginViz(false);
  const step = viz.dungeon.stepper.next();
  ui.vizBanner.textContent = `${step.label}  (${viz.dungeon.stepper.index() + 1}/${viz.dungeon.stepper.length})`;
  if (viz.dungeon.stepper.atEnd()) viz.playing = false;
}

canvas.addEventListener("mousemove", (ev) => {
  const rect = canvas.getBoundingClientRect();
  hover = renderer.screenToTile(ev.clientX - rect.left, ev.clientY - rect.top);
  syncUi();
});

canvas.addEventListener("click", (ev) => {
  if (viz.active || game.over) return;
  audio.unlock();
  const rect = canvas.getBoundingClientRect();
  const tile = renderer.screenToTile(ev.clientX - rect.left, ev.clientY - rect.top);
  const hp0 = game.player.hp;
  const floor0 = game.floor;
  clickTile(game, tile.x, tile.y);
  if (game.floor > floor0) audio.play("stairs");
  else audio.play("footstep");
  if (game.player.hp < hp0) audio.play("hurt");
  afterAction();
});

window.addEventListener("keydown", (ev) => {
  const k = ev.key.toLowerCase();
  const map = {
    arrowup: [0, -1],
    arrowdown: [0, 1],
    arrowleft: [-1, 0],
    arrowright: [1, 0],
    w: [0, -1],
    s: [0, 1],
    a: [-1, 0],
    d: [1, 0],
    k: [0, -1],
    j: [0, 1],
    h: [-1, 0],
    l: [1, 0],
  };
  if (map[k]) {
    ev.preventDefault();
    handleMove(map[k][0], map[k][1]);
    return;
  }
  if (k === " " || k === ".") {
    ev.preventDefault();
    if (!viz.active && !game.over) {
      audio.unlock();
      tryPlayerWait(game);
      audio.play("ui");
      afterAction();
    }
    return;
  }
  if (k >= "1" && k <= "6") {
    audio.unlock();
    useHotbar(game, Number(k) - 1);
    syncUi();
    return;
  }
  if (k === "q") {
    cycleWeapon(game);
    audio.play("ui");
    syncUi();
  }
});

document.getElementById("btn-new").addEventListener("click", () => startGame(false));
document.getElementById("btn-same").addEventListener("click", () => startGame(true));
document.getElementById("btn-retry").addEventListener("click", () => startGame(false));
document.getElementById("btn-retry-seed").addEventListener("click", () => startGame(true));
document.getElementById("btn-random-seed").addEventListener("click", () => {
  ui.seed.value = String((Math.random() * 0xffffffff) >>> 0);
  audio.play("ui");
});
document.getElementById("btn-replay").addEventListener("click", () => {
  audio.unlock();
  beginViz(true);
  audio.play("ui");
});
document.getElementById("btn-step").addEventListener("click", () => {
  audio.unlock();
  if (!viz.active) beginViz(false);
  else stepViz();
  audio.play("ui");
});
document.getElementById("btn-skip-viz").addEventListener("click", () => {
  viz.active = false;
  viz.playing = false;
  ui.vizBanner.classList.remove("show");
  document.getElementById("btn-replay").classList.remove("active");
  document.getElementById("btn-step").classList.remove("active");
});
document.getElementById("btn-mute").addEventListener("click", () => {
  audio.unlock();
  audio.toggleMute();
  syncUi();
});
document.getElementById("btn-weapon").addEventListener("click", () => {
  cycleWeapon(game);
  audio.play("ui");
  syncUi();
});
ui.mode.addEventListener("change", () => startGame(true));
ui.seed.addEventListener("change", () => startGame(true));

window.addEventListener("resize", () => renderer.resize());
renderer.resize();
syncUi();

let lastViz = 0;
function frame(t) {
  if (viz.active) {
    if (viz.playing && t - lastViz > 420) {
      lastViz = t;
      if (!viz.dungeon.stepper.atEnd()) stepViz();
      else viz.playing = false;
    }
    renderer.renderViz(viz.dungeon.stepper.current(), t);
  } else {
    renderer.renderGame(game, t, hover);
    renderer.renderMinimap(game);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.ShadowCrawl = {
  get game() {
    return game;
  },
  startGame,
  GEN_MODE,
  modeLabel,
  WEAPONS,
};
