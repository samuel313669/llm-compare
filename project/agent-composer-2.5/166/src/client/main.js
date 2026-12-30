import { MAP_W, MAP_H, TILE, GEN_MODE, baseTerrain, isWalkable } from "../../lib/tiles.mjs";
import { generateDungeon, stringSeed } from "../../lib/dungeon-gen.mjs";
import { FOG, fogState } from "../../lib/fov.mjs";
import { gatherLights, sampleLights, flickerNoise } from "../../lib/lighting.mjs";
import { CELL_FLAG } from "../../lib/elements.mjs";
import {
  newGame,
  bootstrapState,
  tryPlayerMove,
  tryPlayerPath,
  playerWait,
  useHotbar,
  planAllIntents,
  refreshVision,
  ITEM,
} from "../../lib/game-engine.mjs";
import { createAudio } from "./audio.js";

const TILE_PX = 14;
const ITEM_LABELS = {
  [ITEM.POTION]: "治疗",
  [ITEM.FIRE_BOMB]: "燃烧",
  [ITEM.OIL_FLASK]: "油壶",
  [ITEM.POISON_FLASK]: "毒气",
  [ITEM.REVEAL]: "显形",
  [ITEM.BLINK]: "闪烁",
};

const canvas = document.getElementById("main");
const ctx = canvas.getContext("2d");
const mm = document.getElementById("minimap");
const mmCtx = mm.getContext("2d");
const statsEl = document.getElementById("stats");
const logEl = document.getElementById("log");
const toolbar = document.getElementById("toolbar");
const hotbarEl = document.getElementById("hotbar");
const hoverCard = document.getElementById("hover-card");
const deathOverlay = document.getElementById("death-overlay");
const deathStats = document.getElementById("death-stats");

const audio = createAudio();
let state = bootstrapState(newGame({ seed: stringSeed("shadowcrawl") }));
let genPreview = null;
let animReplay = false;
let time = 0;

function floorPalette(floor) {
  const t = Math.min(1, (floor - 1) * 0.12);
  return {
    wall: `rgb(${40 + t * 8},${44 + t * 6},${54 + t * 10})`,
    floor: `rgb(${28 + t * 12},${32 + t * 8},${38 + t * 6})`,
    mem: `rgb(${18 + t * 6},${32 + t * 8},${36 + t * 4})`,
  };
}

function restartGame(sameSeed = false) {
  const seed = sameSeed ? state.seed : ((Math.random() * 1e9) | 0);
  state = bootstrapState(newGame({ seed, mode: state.mode, floor: 1 }));
  genPreview = null;
  deathOverlay.classList.remove("active");
  syncUI();
}

function regenWithOptions() {
  const seedIn = document.getElementById("seed-input");
  const seed = seedIn.value.trim() ? stringSeed(seedIn.value.trim()) : ((Math.random() * 1e9) | 0);
  const mode = document.getElementById("mode-select").value;
  const d = generateDungeon(mode, seed, { recordSteps: true });
  state = bootstrapState(newGame({ seed, mode, floor: 1 }));
  state.dungeon = d;
  state.grid = d.grid;
  state.player.x = d.playerStart.x;
  state.player.y = d.playerStart.y;
  genPreview = d.stepper;
  syncUI();
}

function buildToolbar() {
  toolbar.innerHTML = "";
  const mode = document.createElement("select");
  mode.id = "mode-select";
  mode.innerHTML = `
    <option value="${GEN_MODE.BSP}">BSP 厅堂</option>
    <option value="${GEN_MODE.CA}">溶洞 CA</option>
    <option value="${GEN_MODE.HYBRID}" selected>混合遗迹</option>`;
  mode.value = state.mode;
  const seedIn = document.createElement("input");
  seedIn.id = "seed-input";
  seedIn.placeholder = "种子文本";
  seedIn.value = "shadowcrawl";
  const btnSeed = document.createElement("button");
  btnSeed.textContent = "生成/换种";
  btnSeed.onclick = () => {
    audio.wake();
    regenWithOptions();
  };
  const btnStep = document.createElement("button");
  btnStep.textContent = "单步步进";
  btnStep.onclick = () => {
    if (!genPreview) genPreview = state.dungeon.stepper;
    genPreview.next();
    animReplay = false;
  };
  const btnPlay = document.createElement("button");
  btnPlay.textContent = "生成回放";
  btnPlay.onclick = () => {
    if (!genPreview) genPreview = state.dungeon.stepper;
    genPreview.reset();
    animReplay = true;
  };
  const btnMute = document.createElement("button");
  btnMute.textContent = "音效";
  btnMute.onclick = () => {
    audio.muted = !audio.muted;
    btnMute.textContent = audio.muted ? "静音" : "音效";
  };
  const btnWait = document.createElement("button");
  btnWait.textContent = "待机";
  btnWait.onclick = () => {
    audio.wake();
    playerWait(state);
    syncUI();
  };
  toolbar.append(mode, seedIn, btnSeed, btnStep, btnPlay, btnMute, btnWait);
}

function buildHotbar() {
  hotbarEl.innerHTML = "";
  state.player.hotbar.forEach((item, i) => {
    const b = document.createElement("button");
    b.textContent = item ? `${i + 1}:${ITEM_LABELS[item] || item}` : `${i + 1}:空`;
    b.onclick = () => {
      audio.wake();
      if (useHotbar(state, i)) {
        if (item === ITEM.POTION) audio.potion();
        else if (item === ITEM.FIRE_BOMB) audio.fire();
        syncUI();
      }
    };
    hotbarEl.appendChild(b);
  });
}

function syncUI() {
  const p = state.player;
  statsEl.innerHTML = `
    <div><span>层数</span> ${state.floor}</div>
    <div><span>种子</span> ${state.seed}</div>
    <div><span>生命</span> ${p.hp}/${p.maxHp}</div>
    <div><span>回合</span> ${state.turn}</div>
    <div><span>经验</span> ${p.xp}</div>
    <div><span>金币</span> ${p.gold}</div>`;
  logEl.innerHTML = state.logs.slice(-12).map((l) => `<div>${l}</div>`).join("");
  logEl.scrollTop = logEl.scrollHeight;
  buildHotbar();
  if (state.gameOver) {
    deathStats.textContent = `抵达 ${state.floor} 层 · ${state.turn} 回合 · ${p.xp} 经验 · ${p.gold} 金币`;
    deathOverlay.classList.add("active");
  }
}

function drawArrow(x, y, dx, dy, color) {
  const cx = x * TILE_PX + TILE_PX / 2;
  const cy = y * TILE_PX + TILE_PX / 2;
  const tx = cx + dx * (TILE_PX * 0.35);
  const ty = cy + dy * (TILE_PX * 0.35);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(tx, ty, 3, 0, Math.PI * 2);
  ctx.fill();
}

function render() {
  time += 16;
  const pal = floorPalette(state.floor);
  const grid =
    animReplay && genPreview?.current()
      ? genPreview.current().grid
      : genPreview && !animReplay && genPreview.current()
        ? genPreview.current().grid
        : state.grid;

  if (animReplay && genPreview) {
    if (time % 180 < 16) genPreview.next();
    if (genPreview.index >= genPreview.length - 1) animReplay = false;
  }

  if (!animReplay && !genPreview?.current()) refreshVision(state);
  const lights = gatherLights(grid, state.player, state.floor);

  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const id = y * MAP_W + x;
      let fog = FOG.VISIBLE;
      if (!animReplay && !genPreview?.current()) {
        fog = fogState(state.explored, state.visible, x, y);
        if (fog === FOG.HIDDEN) continue;
      }
      const terr = grid[y][x];
      const bt = baseTerrain(terr);
      let col = bt === TILE.WALL ? pal.wall : pal.floor;
      if (fog === FOG.MEMORY) col = pal.mem;
      if (terr === TILE.OIL) col = fog === FOG.MEMORY ? "#3a3528" : "#4a4028";
      if (terr === TILE.SPIKES) col = fog === FOG.MEMORY ? "#404045" : "#606068";
      if (terr === TILE.STAIRS) col = "#6a8a9a";
      if (state.cellFlags[id] & CELL_FLAG.BURNING_GROUND) col = "#8a4020";
      const px = x * TILE_PX;
      const py = y * TILE_PX;
      ctx.fillStyle = col;
      ctx.fillRect(px, py, TILE_PX - 1, TILE_PX - 1);
      if (!animReplay && fog === FOG.VISIBLE) {
        const warm = sampleLights(lights, x, y, time);
        if (warm > 0.05) {
          ctx.fillStyle = `rgba(255,140,60,${warm * 0.45})`;
          ctx.fillRect(px, py, TILE_PX - 1, TILE_PX - 1);
        }
      }
    }
  }

  if (!animReplay && !genPreview?.current()) {
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      const vis = state.visible[e.y * MAP_W + e.x];
      if (!vis) continue;
      const colors = {
        skeleton: "#d8d4c8",
        goblin: "#6ac850",
        mage: "#a96ae8",
        guard: "#8898b0",
      };
      ctx.fillStyle = colors[e.kind] || "#ccc";
      ctx.fillRect(e.x * TILE_PX + 3, e.y * TILE_PX + 3, TILE_PX - 6, TILE_PX - 6);
      if (e.intent?.arrow) {
        const danger = e.intent.type === "melee" || e.intent.type === "charge";
        drawArrow(
          e.x,
          e.y,
          e.intent.arrow.dx,
          e.intent.arrow.dy,
          danger ? "#ff5544" : "#e8c040",
        );
        if (e.intent.tx !== e.x || e.intent.ty !== e.y) {
          ctx.strokeStyle = "rgba(255,80,70,.35)";
          ctx.strokeRect(e.intent.tx * TILE_PX, e.intent.ty * TILE_PX, TILE_PX - 1, TILE_PX - 1);
        }
      }
    }
    const flick = flickerNoise(time, state.player.x, state.player.y);
    ctx.fillStyle = `rgba(255,180,90,${0.15 * flick})`;
    ctx.beginPath();
    ctx.arc(
      state.player.x * TILE_PX + TILE_PX / 2,
      state.player.y * TILE_PX + TILE_PX / 2,
      TILE_PX * 1.2,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.fillStyle = "#5ec4ff";
    ctx.fillRect(
      state.player.x * TILE_PX + 4,
      state.player.y * TILE_PX + 4,
      TILE_PX - 8,
      TILE_PX - 8,
    );
  }

  renderMinimap(grid);
  requestAnimationFrame(render);
}

function renderMinimap(grid) {
  const w = mm.width;
  const h = mm.height;
  const sx = w / MAP_W;
  const sy = h / MAP_H;
  mmCtx.fillStyle = "#000";
  mmCtx.fillRect(0, 0, w, h);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const fog = fogState(state.explored, state.visible, x, y);
      if (fog === FOG.HIDDEN) continue;
      const t = grid[y][x];
      mmCtx.fillStyle =
        t === TILE.WALL
          ? fog === FOG.VISIBLE
            ? "#556"
            : "#334"
          : fog === FOG.VISIBLE
            ? "#8a9"
            : "#456";
      mmCtx.fillRect(x * sx, y * sy, sx + 0.2, sy + 0.2);
    }
  }
  mmCtx.fillStyle = "#5ec4ff";
  mmCtx.fillRect(state.player.x * sx, state.player.y * sy, sx * 2, sy * 2);
}

function tileFromEvent(ev) {
  const rect = canvas.getBoundingClientRect();
  const sx = canvas.width / rect.width;
  const sy = canvas.height / rect.height;
  const x = ((ev.clientX - rect.left) * sx / TILE_PX) | 0;
  const y = ((ev.clientY - rect.top) * sy / TILE_PX) | 0;
  return { x, y };
}

canvas.addEventListener("mousemove", (ev) => {
  const { x, y } = tileFromEvent(ev);
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) {
    hoverCard.style.display = "none";
    return;
  }
  const fog = fogState(state.explored, state.visible, x, y);
  if (fog === FOG.HIDDEN) {
    hoverCard.style.display = "none";
    return;
  }
  const t = state.grid[y][x];
  const names = ["墙", "地板", "楼梯", "油污", "尖刺", "宝箱", "火盆", "油桶"];
  hoverCard.style.display = "block";
  hoverCard.style.left = `${ev.clientX - canvas.getBoundingClientRect().left + 12}px`;
  hoverCard.style.top = `${ev.clientY - canvas.getBoundingClientRect().top + 12}px`;
  hoverCard.textContent = `(${x},${y}) ${names[t] || "?"}`;
});

canvas.addEventListener("click", (ev) => {
  audio.wake();
  genPreview = null;
  animReplay = false;
  const { x, y } = tileFromEvent(ev);
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
  if (x === state.player.x && y === state.player.y) {
    playerWait(state);
  } else if (tryPlayerPath(state, x, y)) {
    audio.footstep();
  }
  syncUI();
});

const keyMap = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  w: [0, -1],
  s: [0, 1],
  a: [-1, 0],
  d: [1, 0],
  h: [-1, 0],
  j: [0, 1],
  k: [0, -1],
  l: [1, 0],
};

window.addEventListener("keydown", (ev) => {
  if (ev.target.matches("input")) return;
  audio.wake();
  genPreview = null;
  if (ev.key === " ") {
    ev.preventDefault();
    playerWait(state);
    syncUI();
    return;
  }
  if (ev.key >= "1" && ev.key <= "6") {
    useHotbar(state, Number(ev.key) - 1);
    syncUI();
    return;
  }
  const d = keyMap[ev.key];
  if (!d) return;
  ev.preventDefault();
  const foeBefore = state.enemies.find(
    (e) => e.hp > 0 && e.x === state.player.x + d[0] && e.y === state.player.y + d[1],
  );
  if (tryPlayerMove(state, d[0], d[1])) {
    if (foeBefore) audio.slash();
    else if (state.grid[state.player.y][state.player.x] === TILE.STAIRS) audio.stairs();
    else audio.footstep();
    syncUI();
  }
});

document.getElementById("btn-restart").onclick = () => restartGame(true);

buildToolbar();
syncUI();
requestAnimationFrame(render);