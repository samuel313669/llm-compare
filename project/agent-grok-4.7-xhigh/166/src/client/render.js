import { MAP_W, MAP_H, TILE, isWalkable } from "../../lib/tiles.mjs";
import { FOG, fogState } from "../../lib/fov.mjs";
import { flickerNoise, sampleLights, torchLightsFromDungeon } from "../../lib/lighting.mjs";
import { CELL_FLAG, poisonAt } from "../../lib/elements.mjs";
import { weaponById, CONSUMABLES } from "../../lib/items.mjs";

const TILE_PX = 28;

function hash2(x, y) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return (n ^ (n >>> 16)) >>> 0;
}

function floorPalette(floor) {
  const palettes = [
    { wall: [42, 48, 58], floor: [78, 74, 68], grout: [28, 32, 40], accent: [90, 110, 120] },
    { wall: [38, 52, 46], floor: [70, 82, 64], grout: [24, 34, 30], accent: [80, 120, 90] },
    { wall: [58, 42, 38], floor: [92, 70, 58], grout: [36, 24, 22], accent: [140, 90, 60] },
    { wall: [48, 36, 52], floor: [78, 62, 80], grout: [28, 20, 32], accent: [120, 80, 130] },
    { wall: [36, 28, 28], floor: [72, 48, 44], grout: [20, 14, 14], accent: [150, 60, 50] },
  ];
  return palettes[Math.min(palettes.length - 1, Math.max(0, floor - 1))];
}

function rgb(c, a = 1) {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}

function shade(c, k) {
  return [c[0] * k, c[1] * k, c[2] * k];
}

export function createRenderer(canvas, minimap) {
  const ctx = canvas.getContext("2d");
  const mini = minimap.getContext("2d");
  const particles = [];
  let camX = 0;
  let camY = 0;

  function resize() {
    const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(rect.width * dpr));
    canvas.height = Math.max(240, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function viewSize() {
    const rect = canvas.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  }

  function worldToScreen(x, y) {
    return { x: x * TILE_PX - camX, y: y * TILE_PX - camY };
  }

  function screenToTile(sx, sy) {
    return {
      x: Math.floor((sx + camX) / TILE_PX),
      y: Math.floor((sy + camY) / TILE_PX),
    };
  }

  function follow(px, py) {
    const { w, h } = viewSize();
    camX = px * TILE_PX + TILE_PX / 2 - w / 2;
    camY = py * TILE_PX + TILE_PX / 2 - h / 2;
    const maxX = MAP_W * TILE_PX - w;
    const maxY = MAP_H * TILE_PX - h;
    camX = Math.max(0, Math.min(Math.max(0, maxX), camX));
    camY = Math.max(0, Math.min(Math.max(0, maxY), camY));
  }

  function spawnEmber(x, y) {
    particles.push({
      x: x * TILE_PX + 8 + Math.random() * 12,
      y: y * TILE_PX + 10,
      vx: (Math.random() - 0.5) * 0.4,
      vy: -0.4 - Math.random() * 0.6,
      life: 30 + Math.random() * 24,
      color: Math.random() > 0.5 ? "#ffb15a" : "#ff6a2a",
      size: 1.2 + Math.random() * 1.6,
    });
  }

  function spawnSmoke(x, y) {
    particles.push({
      x: x * TILE_PX + 10 + Math.random() * 8,
      y: y * TILE_PX + 8,
      vx: (Math.random() - 0.5) * 0.2,
      vy: -0.2 - Math.random() * 0.3,
      life: 40,
      color: "rgba(80,90,100,0.5)",
      size: 3 + Math.random() * 3,
    });
  }

  function tickParticles() {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 1;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  function drawWall(px, py, pal, n, light) {
    const k = 0.48 + light * 0.7;
    ctx.fillStyle = rgb(shade(pal.wall, k));
    ctx.fillRect(px, py, TILE_PX, TILE_PX);
    ctx.fillStyle = rgb(shade(pal.grout, k * 0.8));
    ctx.fillRect(px, py + TILE_PX - 4, TILE_PX, 4);
    ctx.strokeStyle = rgb(shade(pal.accent, 0.35 + light * 0.3), 0.35);
    ctx.strokeRect(px + 0.5, py + 0.5, TILE_PX - 1, TILE_PX - 1);
    if ((n & 7) === 0) {
      ctx.fillStyle = rgb(shade(pal.wall, k * 1.15), 0.5);
      ctx.fillRect(px + 4, py + 5, 8, 3);
    }
  }

  function drawFloor(px, py, pal, n, light, memory) {
    const k = memory ? 0.34 : 0.58 + light * 0.62;
    const tint = memory ? [78, 108, 114] : pal.floor;
    ctx.fillStyle = rgb(shade(tint, Math.min(1.15, k + ((n & 15) - 7) * 0.008)));
    ctx.fillRect(px, py, TILE_PX, TILE_PX);
    ctx.strokeStyle = rgb(shade(pal.grout, k), 0.35);
    ctx.beginPath();
    ctx.moveTo(px, py + TILE_PX - 0.5);
    ctx.lineTo(px + TILE_PX, py + TILE_PX - 0.5);
    ctx.stroke();
    if ((n & 31) === 3) {
      ctx.fillStyle = rgb(shade(tint, k * 0.7), 0.5);
      ctx.fillRect(px + 6, py + 11, 10, 1);
    }
  }

  function drawOil(px, py, light, t) {
    ctx.fillStyle = `rgba(18, 16, 28, ${0.55 + light * 0.2})`;
    ctx.beginPath();
    ctx.ellipse(px + 14, py + 16, 11, 8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(120, 90, 180, ${0.25 + 0.15 * Math.sin(t / 300)})`;
    ctx.stroke();
  }

  function drawSpikes(px, py, light) {
    ctx.fillStyle = `rgba(170, 180, 190, ${0.45 + light * 0.4})`;
    for (let i = 0; i < 3; i++) {
      const x = px + 6 + i * 7;
      ctx.beginPath();
      ctx.moveTo(x, py + 20);
      ctx.lineTo(x + 3, py + 8);
      ctx.lineTo(x + 6, py + 20);
      ctx.fill();
    }
  }

  function drawChest(px, py, light) {
    ctx.fillStyle = `rgba(120, 78, 36, ${0.6 + light * 0.4})`;
    ctx.fillRect(px + 6, py + 10, 16, 12);
    ctx.fillStyle = `rgba(212, 170, 70, ${0.7 + light * 0.3})`;
    ctx.fillRect(px + 6, py + 14, 16, 2);
    ctx.fillRect(px + 13, py + 13, 3, 4);
  }

  function drawBarrel(px, py, light) {
    ctx.fillStyle = `rgba(110, 70, 36, ${0.6 + light * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(px + 14, py + 16, 8, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(40,24,12,0.7)";
    ctx.stroke();
  }

  function drawGold(px, py, t) {
    const bob = Math.sin(t / 240) * 1.5;
    ctx.fillStyle = "#e6c15a";
    ctx.beginPath();
    ctx.arc(px + 14, py + 15 + bob, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff1b0";
    ctx.fillRect(px + 12, py + 13 + bob, 2, 2);
  }

  function drawStairs(px, py, light) {
    ctx.fillStyle = `rgba(30, 34, 42, ${0.7 + light * 0.2})`;
    ctx.fillRect(px + 5, py + 6, 18, 16);
    ctx.fillStyle = `rgba(160, 170, 180, ${0.4 + light * 0.4})`;
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 7, py + 8 + i * 3, 14 - i, 2);
  }

  function drawTorch(px, py, time, seed) {
    const flick = flickerNoise(time, seed, 2);
    ctx.fillStyle = "#3a2a1c";
    ctx.fillRect(px + 12, py + 12, 4, 10);
    const grd = ctx.createRadialGradient(px + 14, py + 10, 1, px + 14, py + 10, 12 * flick);
    grd.addColorStop(0, "rgba(255, 220, 140, 0.95)");
    grd.addColorStop(0.4, "rgba(255, 140, 50, 0.55)");
    grd.addColorStop(1, "rgba(255, 80, 20, 0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(px + 14, py + 10, 12 * flick, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawActor(px, py, kind, time) {
    ctx.save();
    ctx.translate(px + 14, py + 17);
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 6;
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "rgba(8,10,14,0.9)";
    if (kind === "player") {
      ctx.fillStyle = "#f0d7a8";
      ctx.beginPath();
      ctx.arc(0, -9, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#2c3d55";
      ctx.beginPath();
      ctx.moveTo(-7, -4);
      ctx.lineTo(7, -4);
      ctx.lineTo(8, 10);
      ctx.lineTo(-8, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#c9a36a";
      ctx.fillRect(-3, -3, 6, 8);
      const flick = 0.85 + 0.2 * Math.sin(time / 90);
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#5a3a1c";
      ctx.fillRect(7, -12, 2.4, 14);
      const grd = ctx.createRadialGradient(8.2, -13, 1, 8.2, -13, 9 * flick);
      grd.addColorStop(0, "rgba(255,236,170,1)");
      grd.addColorStop(0.45, "rgba(255,150,50,0.85)");
      grd.addColorStop(1, "rgba(255,80,20,0)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(8.2, -13, 9 * flick, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === "skeleton") {
      ctx.fillStyle = "#f3eee2";
      ctx.beginPath();
      ctx.arc(0, -9, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#1a1a1a";
      ctx.fillRect(-3, -10, 2, 2);
      ctx.fillRect(1, -10, 2, 2);
      ctx.fillStyle = "#e7e0d0";
      ctx.fillRect(-5, -3, 10, 11);
      ctx.strokeRect(-5, -3, 10, 11);
      ctx.strokeStyle = "#d8cbb0";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(8, -14);
      ctx.lineTo(8, 10);
      ctx.stroke();
      ctx.fillStyle = "#cfc3aa";
      ctx.beginPath();
      ctx.moveTo(8, -16);
      ctx.lineTo(11, -11);
      ctx.lineTo(5, -11);
      ctx.fill();
    } else if (kind === "goblin") {
      ctx.fillStyle = "#ef8a3c";
      ctx.beginPath();
      ctx.arc(0, -7, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#c45a22";
      ctx.fillRect(-6, -1, 12, 11);
      ctx.strokeRect(-6, -1, 12, 11);
      ctx.fillStyle = "#ffe08a";
      ctx.fillRect(-3.5, -8, 2, 2);
      ctx.fillRect(1.5, -8, 2, 2);
      ctx.fillStyle = "#ffb15a";
      ctx.fillRect(7, -10, 3, 8);
    } else if (kind === "spore") {
      ctx.fillStyle = "#7ad56c";
      ctx.beginPath();
      ctx.ellipse(0, -9, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e7f6d8";
      ctx.fillRect(-3.5, -4, 7, 13);
      ctx.strokeRect(-3.5, -4, 7, 13);
      ctx.fillStyle = "#d9ff9a";
      ctx.beginPath();
      ctx.arc(-3, -10, 1.4, 0, Math.PI * 2);
      ctx.arc(3, -8, 1.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === "guard") {
      ctx.fillStyle = "#9bb0c6";
      ctx.fillRect(-8, -8, 16, 17);
      ctx.strokeRect(-8, -8, 16, 17);
      ctx.fillStyle = "#e4edf5";
      ctx.fillRect(-6, -15, 12, 8);
      ctx.strokeRect(-6, -15, 12, 8);
      ctx.fillStyle = "#314050";
      ctx.fillRect(-3, -12, 6, 2);
      ctx.fillStyle = "#6d7f93";
      ctx.fillRect(8, -10, 4, 16);
    }
    ctx.restore();
  }

  function drawIntent(intent, visible) {
    if (!intent || !intent.arrow) return;
    const a = worldToScreen(intent.arrow.x0, intent.arrow.y0);
    const b = worldToScreen(intent.arrow.x1, intent.arrow.y1);
    if (!visible) return;
    ctx.strokeStyle = "rgba(255, 120, 80, 0.95)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(a.x + 14, a.y + 14);
    ctx.lineTo(b.x + 14, b.y + 14);
    ctx.stroke();
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.beginPath();
    ctx.moveTo(b.x + 14, b.y + 14);
    ctx.lineTo(b.x + 14 - Math.cos(ang - 0.45) * 10, b.y + 14 - Math.sin(ang - 0.45) * 10);
    ctx.lineTo(b.x + 14 - Math.cos(ang + 0.45) * 10, b.y + 14 - Math.sin(ang + 0.45) * 10);
    ctx.closePath();
    ctx.fillStyle = "rgba(255, 110, 70, 0.95)";
    ctx.fill();
    for (const t of intent.targets || []) {
      const p = worldToScreen(t.x, t.y);
      ctx.fillStyle = "rgba(220, 50, 40, 0.22)";
      ctx.fillRect(p.x + 2, p.y + 2, TILE_PX - 4, TILE_PX - 4);
      ctx.strokeStyle = "rgba(255, 90, 70, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x + 2.5, p.y + 2.5, TILE_PX - 5, TILE_PX - 5);
    }
    if (intent.label) {
      ctx.fillStyle = "rgba(255, 210, 170, 0.95)";
      ctx.font = "10px sans-serif";
      ctx.fillText(intent.label, a.x + 2, a.y - 2);
    }
  }

  function drawHpBar(px, py, hp, maxHp) {
    ctx.fillStyle = "#1a1010";
    ctx.fillRect(px + 4, py + 2, 20, 3);
    ctx.fillStyle = "#d4543c";
    ctx.fillRect(px + 4, py + 2, 20 * Math.max(0, hp / maxHp), 3);
  }

  function renderGame(game, time, hover) {
    const { w, h } = viewSize();
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#05070a";
    ctx.fillRect(0, 0, w, h);
    follow(game.player.x, game.player.y);

    const pal = floorPalette(game.floor);
    const lights = torchLightsFromDungeon(game.dungeon, game.player, time);
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const i = y * MAP_W + x;
        if (game.flags[i] & CELL_FLAG.BURNING_GROUND) {
          lights.push({ x, y, radius: 4.2, intensity: 0.8, seed: x * 9 + y, flicker: true });
        }
      }
    }

    const startX = Math.max(0, Math.floor(camX / TILE_PX) - 1);
    const startY = Math.max(0, Math.floor(camY / TILE_PX) - 1);
    const endX = Math.min(MAP_W - 1, Math.ceil((camX + w) / TILE_PX) + 1);
    const endY = Math.min(MAP_H - 1, Math.ceil((camY + h) / TILE_PX) + 1);

    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        const fog = fogState(game.explored, game.visible, x, y);
        const scr = worldToScreen(x, y);
        if (fog === FOG.HIDDEN) {
          ctx.fillStyle = "#030406";
          ctx.fillRect(scr.x, scr.y, TILE_PX, TILE_PX);
          continue;
        }
        const memory = fog === FOG.MEMORY;
        const light = memory ? 0.16 : Math.max(0.22, sampleLights(lights, x, y, time));
        const tile = game.grid[y][x];
        const n = hash2(x, y);
        if (tile === TILE.WALL) drawWall(scr.x, scr.y, pal, n, light);
        else drawFloor(scr.x, scr.y, pal, n, light, memory);

        if (!memory) {
          if (tile === TILE.OIL) drawOil(scr.x, scr.y, light, time);
          if (tile === TILE.SPIKES) drawSpikes(scr.x, scr.y, light);
          if (tile === TILE.CHEST) drawChest(scr.x, scr.y, light);
          if (tile === TILE.BARREL) drawBarrel(scr.x, scr.y, light);
          if (tile === TILE.GOLD) drawGold(scr.x, scr.y, time);
          if (tile === TILE.STAIRS) drawStairs(scr.x, scr.y, light);
          if (game.flags[y * MAP_W + x] & CELL_FLAG.BURNING_GROUND) {
            ctx.fillStyle = `rgba(255, 110, 40, ${0.25 + 0.15 * flickerNoise(time, x, y)})`;
            ctx.fillRect(scr.x, scr.y, TILE_PX, TILE_PX);
            if (Math.random() < 0.08) spawnEmber(x, y);
          }
          const pz = poisonAt(game.clouds, x, y);
          if (pz > 0) {
            ctx.fillStyle = `rgba(90, 190, 80, ${0.12 + pz * 0.08})`;
            ctx.fillRect(scr.x, scr.y, TILE_PX, TILE_PX);
            if (Math.random() < 0.04) spawnSmoke(x, y);
          }
        } else {
          if (tile === TILE.STAIRS) drawStairs(scr.x, scr.y, 0.15);
          ctx.fillStyle = "rgba(20, 40, 48, 0.35)";
          ctx.fillRect(scr.x, scr.y, TILE_PX, TILE_PX);
        }
      }
    }

    for (const torch of game.dungeon.torches) {
      const fog = fogState(game.explored, game.visible, torch.x, torch.y);
      if (fog === FOG.HIDDEN) continue;
      const scr = worldToScreen(torch.x, torch.y);
      drawTorch(scr.x, scr.y, time, torch.x * 13 + torch.y);
      if (fog === FOG.VISIBLE && Math.random() < 0.2) spawnEmber(torch.x, torch.y);
    }

    for (const e of game.enemies) {
      if (e.hp <= 0) continue;
      if (!game.visible[e.y * MAP_W + e.x]) continue;
      drawIntent(e.intent, true);
    }

    for (const e of game.enemies) {
      if (e.hp <= 0) continue;
      if (!game.visible[e.y * MAP_W + e.x]) continue;
      const scr = worldToScreen(e.x, e.y);
      drawActor(scr.x, scr.y, e.kind, time);
      drawHpBar(scr.x, scr.y, e.hp, e.maxHp);
    }

    const ps = worldToScreen(game.player.x, game.player.y);
    ctx.strokeStyle = "rgba(255, 214, 140, 0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(ps.x + 14, ps.y + 24, 9, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    const glow = ctx.createRadialGradient(ps.x + 14, ps.y + 14, 4, ps.x + 14, ps.y + 14, 70);
    const flick = flickerNoise(time, 3, 1);
    glow.addColorStop(0, `rgba(255, 170, 80, ${0.22 * flick})`);
    glow.addColorStop(1, "rgba(255, 120, 40, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(ps.x + 14, ps.y + 14, 70, 0, Math.PI * 2);
    ctx.fill();
    drawActor(ps.x, ps.y, "player", time);

    if (hover && hover.x >= 0) {
      const hs = worldToScreen(hover.x, hover.y);
      ctx.strokeStyle = "rgba(255, 220, 150, 0.8)";
      ctx.strokeRect(hs.x + 1, hs.y + 1, TILE_PX - 2, TILE_PX - 2);
    }

    tickParticles();
    for (const p of particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life / 40);
      ctx.beginPath();
      ctx.arc(p.x - camX, p.y - camY, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, h * 0.78);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.32)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = "rgba(8,10,14,0.55)";
    ctx.fillRect(10, h - 28, 460, 18);
    ctx.fillStyle = "#d9c7a4";
    ctx.font = "12px sans-serif";
    ctx.fillText("WASD / 方向键 / HJKL 移动    空格待机    点击寻路或攻击    1-6 道具    Q 换武器", 16, h - 15);
  }

  function renderViz(step, time) {
    const { w, h } = viewSize();
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#07090d";
    ctx.fillRect(0, 0, w, h);
    const scale = Math.min(w / (MAP_W * 10), h / (MAP_H * 10));
    const tw = 10 * scale;
    const ox = (w - MAP_W * tw) / 2;
    const oy = (h - MAP_H * tw) / 2;
    const pal = floorPalette(1);
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const tile = step.grid[y][x];
        const px = ox + x * tw;
        const py = oy + y * tw;
        if (tile === TILE.WALL) ctx.fillStyle = rgb(pal.wall);
        else if (tile === TILE.OIL) ctx.fillStyle = "#2a2438";
        else if (tile === TILE.SPIKES) ctx.fillStyle = "#8a9098";
        else if (tile === TILE.CHEST) ctx.fillStyle = "#b8863a";
        else if (tile === TILE.STAIRS) ctx.fillStyle = "#6aa8b8";
        else if (tile === TILE.BARREL) ctx.fillStyle = "#8a5a30";
        else if (tile === TILE.GOLD) ctx.fillStyle = "#e6c15a";
        else ctx.fillStyle = rgb(pal.floor);
        ctx.fillRect(px, py, tw + 0.4, tw + 0.4);
      }
    }
    ctx.strokeStyle = "rgba(232, 161, 74, 0.85)";
    ctx.lineWidth = 1;
    for (const line of step.bspLines || []) {
      ctx.beginPath();
      ctx.moveTo(ox + line.x1 * tw, oy + line.y1 * tw);
      ctx.lineTo(ox + line.x2 * tw, oy + line.y2 * tw);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(120, 200, 220, 0.7)";
    for (const r of step.rooms || []) {
      ctx.strokeRect(ox + r.x * tw, oy + r.y * tw, r.w * tw, r.h * tw);
    }
    for (const m of step.markers || []) {
      ctx.fillStyle = m.kind === "player" ? "#ffe0a0" : m.kind === "enemy" ? "#e25a3c" : "#ffd089";
      ctx.fillRect(ox + m.x * tw, oy + m.y * tw, tw, tw);
    }
    void time;
  }

  function renderMinimap(game) {
    const mw = minimap.width;
    const mh = minimap.height;
    mini.fillStyle = "#05070a";
    mini.fillRect(0, 0, mw, mh);
    const scale = Math.min(mw / MAP_W, mh / MAP_H);
    const ox = (mw - MAP_W * scale) / 2;
    const oy = (mh - MAP_H * scale) / 2;
    for (let y = 0; y < MAP_H; y++) {
      for (let x = 0; x < MAP_W; x++) {
        const fog = fogState(game.explored, game.visible, x, y);
        if (fog === FOG.HIDDEN) continue;
        const tile = game.grid[y][x];
        if (fog === FOG.MEMORY) mini.fillStyle = tile === TILE.WALL ? "#243038" : "#3a5158";
        else if (tile === TILE.WALL) mini.fillStyle = "#4a5562";
        else if (tile === TILE.STAIRS) mini.fillStyle = "#6aa8b8";
        else if (tile === TILE.OIL) mini.fillStyle = "#4a3a68";
        else mini.fillStyle = "#8a8070";
        mini.fillRect(ox + x * scale, oy + y * scale, scale + 0.4, scale + 0.4);
      }
    }
    for (const e of game.enemies) {
      if (e.hp <= 0) continue;
      if (!game.visible[e.y * MAP_W + e.x]) continue;
      mini.fillStyle = "#e25a3c";
      mini.fillRect(ox + e.x * scale, oy + e.y * scale, Math.max(2, scale), Math.max(2, scale));
    }
    mini.fillStyle = "#ffe0a0";
    mini.fillRect(ox + game.player.x * scale, oy + game.player.y * scale, Math.max(3, scale + 1), Math.max(3, scale + 1));
  }

  function tileName(tile) {
    return (
      {
        [TILE.WALL]: "岩壁",
        [TILE.FLOOR]: "石板地面",
        [TILE.STAIRS]: "下行阶梯",
        [TILE.OIL]: "油污池",
        [TILE.SPIKES]: "尖刺陷阱",
        [TILE.CHEST]: "宝箱",
        [TILE.TORCH]: "火把",
        [TILE.BARREL]: "油桶",
        [TILE.GOLD]: "金币",
      }[tile] || "未知"
    );
  }

  function fogName(fog) {
    if (fog === FOG.VISIBLE) return "当前可见";
    if (fog === FOG.MEMORY) return "记忆轮廓";
    return "未探索";
  }

  return {
    resize,
    renderGame,
    renderViz,
    renderMinimap,
    screenToTile,
    tileName,
    fogName,
    TILE_PX,
    weaponById,
    CONSUMABLES,
    isWalkable,
  };
}
