import { COLS, ROWS } from "./constants.js";
import { COLORS, pieceCells, shapeMatrix } from "./shapes.js";
import { featureContributions } from "./ai-evaluator.js";

const CELL = 1;

export function drawCell(ctx, x, y, size, color, opts = {}) {
  const px = x * size;
  const py = y * size;
  const g = ctx.createLinearGradient(px, py, px + size, py + size);
  g.addColorStop(0, color.light);
  g.addColorStop(0.35, color.base);
  g.addColorStop(1, color.dark);
  ctx.fillStyle = g;
  roundRect(ctx, px + 0.5, py + 0.5, size - 1, size - 1, Math.max(2, size * 0.18));
  ctx.fill();
  if (!opts.mini) {
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(px + 2, py + 2, size * 0.55, Math.max(1, size * 0.12));
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawGridBackground(ctx, w, h, cellSize, opts = {}) {
  ctx.fillStyle = opts.bg ?? "#080c14";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(80,120,180,0.12)";
  ctx.lineWidth = 1;
  for (let c = 0; c <= COLS; c++) {
    const x = c * cellSize + 0.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, ROWS * cellSize);
    ctx.stroke();
  }
  for (let r = 0; r <= ROWS; r++) {
    const y = r * cellSize + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(COLS * cellSize, y);
    ctx.stroke();
  }
}

function typeFromCell(v) {
  const types = ["", "I", "J", "L", "O", "S", "T", "Z"];
  return types[v] || null;
}

export function drawBoardState(ctx, board, cellSize, options = {}) {
  const { current, ghost, ghosts, flashRows, alpha = 1 } = options;
  drawGridBackground(ctx, COLS * cellSize, ROWS * cellSize, cellSize, options);

  const flashSet = new Set(flashRows || []);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const v = board[r][c];
      if (!v) continue;
      const t = typeFromCell(v);
      if (!t) continue;
      if (flashSet.has(r)) {
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(performance.now() / 80));
      } else {
        ctx.globalAlpha = alpha;
      }
      drawCell(ctx, c, r, cellSize, COLORS[t], options);
    }
  }
  ctx.globalAlpha = 1;

  if (ghost) {
    ctx.globalAlpha = 0.22;
    for (const cell of pieceCells(ghost.type, ghost.rot, ghost.x, ghost.y)) {
      if (cell.y >= 0 && cell.y < ROWS) drawCell(ctx, cell.x, cell.y, cellSize, COLORS[ghost.type], options);
    }
    ctx.globalAlpha = 1;
  }

  if (ghosts?.length) {
    ghosts.forEach((g, i) => {
      const col = COLORS[g.type];
      ctx.globalAlpha = i === 0 ? 0.55 : 0.28;
      ctx.strokeStyle = i === 0 ? col.light : col.base;
      ctx.lineWidth = i === 0 ? 2 : 1;
      ctx.setLineDash(i === 0 ? [] : [4, 3]);
      for (const cell of pieceCells(g.type, g.rot, g.x, g.y)) {
        if (cell.y < 0 || cell.y >= ROWS) continue;
        const px = cell.x * cellSize;
        const py = cell.y * cellSize;
        ctx.strokeRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
      }
      ctx.setLineDash([]);
      if (g.score != null) {
        ctx.fillStyle = "rgba(200,230,255,0.9)";
        ctx.font = `${Math.max(9, cellSize * 0.32)}px monospace`;
        ctx.fillText(`#${i + 1} ${g.score.toFixed(0)}`, g.x * cellSize, Math.max(10, g.y * cellSize - 2));
      }
    });
    ctx.globalAlpha = 1;
  }

  if (current) {
    for (const cell of pieceCells(current.type, current.rot, current.x, current.y)) {
      if (cell.y >= 0 && cell.y < ROWS) drawCell(ctx, cell.x, cell.y, cellSize, COLORS[current.type], options);
    }
  }
}

export function drawPreviewPiece(ctx, type, w, h) {
  ctx.clearRect(0, 0, w, h);
  if (!type) return;
  const matrix = shapeMatrix(type, 0);
  const rows = matrix.length;
  const cols = matrix[0].length;
  const cell = Math.min((w - 8) / cols, (h - 8) / rows);
  const ox = (w - cols * cell) / 2;
  const oy = (h - rows * cell) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!matrix[r][c]) continue;
      const px = ox + c * cell;
      const py = oy + r * cell;
      const g = ctx.createLinearGradient(px, py, px + cell, py + cell);
      g.addColorStop(0, COLORS[type].light);
      g.addColorStop(0.5, COLORS[type].base);
      g.addColorStop(1, COLORS[type].dark);
      ctx.fillStyle = g;
      roundRect(ctx, px + 0.5, py + 0.5, cell - 1, cell - 1, 2);
      ctx.fill();
    }
  }
}

export function drawFeatureBars(ctx, w, h, features, weights) {
  ctx.clearRect(0, 0, w, h);
  const parts = featureContributions(features, weights);
  const items = [
    { key: "height", label: "高度", color: "#4fc3f7" },
    { key: "lines", label: "消行", color: "#69f0ae" },
    { key: "holes", label: "空洞", color: "#ff5252" },
    { key: "bumpiness", label: "凹凸", color: "#b388ff" },
  ];
  const pad = 12;
  const barH = (h - pad * 2) / items.length - 8;
  let maxAbs = 1;
  for (const it of items) maxAbs = Math.max(maxAbs, Math.abs(parts[it.key]));
  items.forEach((it, i) => {
    const y = pad + i * (barH + 8);
    const val = parts[it.key];
    const raw = features[it.key];
    ctx.fillStyle = "#8fa8c8";
    ctx.font = "11px monospace";
    ctx.fillText(`${it.label} ${raw.toFixed(0)}`, 4, y + barH * 0.65);
    const mid = w / 2;
    const bw = ((Math.abs(val) / maxAbs) * (w / 2 - 24)) | 0;
    ctx.fillStyle = it.color;
    if (val >= 0) ctx.fillRect(mid, y, bw, barH);
    else ctx.fillRect(mid - bw, y, bw, barH);
    ctx.fillStyle = "#6a7a90";
    ctx.font = "10px monospace";
    ctx.fillText(val.toFixed(1), w - 44, y + barH * 0.65);
  });
}

export function drawGeneBarcode(ctx, w, h, genome) {
  ctx.clearRect(0, 0, w, h);
  const keys = ["height", "lines", "holes", "bumpiness"];
  const seg = w / keys.length;
  keys.forEach((k, i) => {
    const t = (genome[k] + 2) / 4;
    const clamped = Math.max(0, Math.min(1, t));
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, `hsl(${200 + clamped * 80},80%,55%)`);
    g.addColorStop(1, `hsl(${280 - clamped * 40},70%,35%)`);
    ctx.fillStyle = g;
    ctx.fillRect(i * seg + 1, 2, seg - 2, h - 4);
  });
}

export function drawEvolutionChart(ctx, w, h, history) {
  ctx.clearRect(0, 0, w, h);
  if (!history.length) {
    ctx.fillStyle = "#5a6a80";
    ctx.font = "12px monospace";
    ctx.fillText("进化曲线将在此生长…", 12, h / 2);
    return;
  }
  const pad = 28;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const maxLines = Math.max(5, ...history.map((p) => p.bestLines));
  ctx.strokeStyle = "rgba(100,140,200,0.25)";
  ctx.strokeRect(pad, pad, innerW, innerH);
  function plot(key, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    history.forEach((p, i) => {
      const x = pad + (i / Math.max(1, history.length - 1)) * innerW;
      const y = pad + innerH - (p[key] / maxLines) * innerH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  plot("avgLines", "#4fc3f7");
  plot("bestLines", "#69f0ae");
  ctx.fillStyle = "#8fa8c8";
  ctx.font = "10px monospace";
  ctx.fillText("均消行", pad, 14);
  ctx.fillStyle = "#69f0ae";
  ctx.fillText("最高消行", pad + 52, 14);
}

export function boardPixelSize(cellSize) {
  return { width: COLS * cellSize, height: ROWS * cellSize };
}