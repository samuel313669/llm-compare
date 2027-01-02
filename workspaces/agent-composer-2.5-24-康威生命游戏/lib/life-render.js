/**
 * Age heat / neon trail colors for canvas rendering.
 */

export function ageColor(age, maxAge = 120) {
  const t = Math.min(1, age / maxAge);
  const r = Math.round(lerp(0, 180, t));
  const g = Math.round(lerp(255, 60, t ** 0.8));
  const b = Math.round(lerp(220, 255, t ** 1.2));
  return `rgb(${r},${g},${b})`;
}

export function deadTrailColor(deadAge, maxDead = 48) {
  if (deadAge <= 0) return null;
  const t = deadAge / maxDead;
  const a = t * 0.35;
  return `rgba(80,100,140,${a.toFixed(3)})`;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function drawGrid(ctx, grid, options) {
  const {
    cellSize,
    offsetX,
    offsetY,
    ageHeatEnabled,
    showGrid,
  } = options;
  const { width, height, alive, age, deadAge } = grid;
  const w = width * cellSize;
  const h = height * cellSize;

  ctx.save();
  ctx.translate(offsetX, offsetY);

  if (showGrid && cellSize >= 6) {
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= width; x++) {
      const px = x * cellSize + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
    }
    for (let y = 0; y <= height; y++) {
      const py = y * cellSize + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
    }
    ctx.stroke();
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const px = x * cellSize;
      const py = y * cellSize;
      if (!alive[i] && deadAge[i] > 0 && ageHeatEnabled) {
        const fill = deadTrailColor(deadAge[i]);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fillRect(px, py, cellSize, cellSize);
        }
      }
    }
  }

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!alive[i]) continue;
      const px = x * cellSize;
      const py = y * cellSize;
      if (ageHeatEnabled) {
        ctx.fillStyle = ageColor(age[i]);
        ctx.shadowColor = age[i] <= 2 ? "rgba(0,255,230,0.6)" : "transparent";
        ctx.shadowBlur = age[i] <= 2 ? 6 : 0;
      } else {
        ctx.fillStyle = "#3ee9d6";
        ctx.shadowBlur = 0;
      }
      ctx.fillRect(px + 0.5, py + 0.5, cellSize - 1, cellSize - 1);
    }
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}