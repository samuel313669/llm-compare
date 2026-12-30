/**
 * Bresenham line: integer pixel coordinates from (x0,y0) to (x1,y1).
 * @returns {{x:number,y:number}[]}
 */
export function bresenhamLine(x0, y0, x1, y1) {
  const points = [];
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;

  for (;;) {
    points.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
  return points;
}

/**
 * Cells covered by a square brush (1/2/3 px) centered on (cx, cy), clamped to canvas.
 */
export function brushCells(cx, cy, brushSize, width, height) {
  const cells = [];
  const half = Math.floor(brushSize / 2);
  for (let dy = 0; dy < brushSize; dy++) {
    for (let dx = 0; dx < brushSize; dx++) {
      const x = cx - half + dx;
      const y = cy - half + dy;
      if (x >= 0 && x < width && y >= 0 && y < height) {
        cells.push({ x, y });
      }
    }
  }
  return cells;
}

/**
 * Stroke along Bresenham with brush size.
 */
export function strokeLine(x0, y0, x1, y1, brushSize, width, height) {
  const line = bresenhamLine(x0, y0, x1, y1);
  const seen = new Set();
  const out = [];
  for (const p of line) {
    for (const c of brushCells(p.x, p.y, brushSize, width, height)) {
      const key = `${c.x},${c.y}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push(c);
      }
    }
  }
  return out;
}

export function mirrorPoint(x, y, width, height, mirrorX, mirrorY) {
  const pts = [{ x, y }];
  if (mirrorX) {
    const mx = width - 1 - x;
    if (mx !== x) pts.push({ x: mx, y });
  }
  if (mirrorY) {
    const my = height - 1 - y;
    const extra = [];
    for (const p of pts) {
      if (p.y !== my) extra.push({ x: p.x, y: my });
    }
    pts.push(...extra);
  }
  if (mirrorX && mirrorY) {
    const mx = width - 1 - x;
    const my = height - 1 - y;
    if (!pts.some((p) => p.x === mx && p.y === my)) {
      pts.push({ x: mx, y: my });
    }
  }
  return pts;
}

/**
 * Scanline flood fill on RGBA buffer (length = width*height*4).
 * @param {Uint8ClampedArray} data
 * @param {number} width
 * @param {number} height
 * @param {number} sx start x
 * @param {number} sy start y
 * @param {number[]} fillColor [r,g,b,a]
 * @param {function(number): boolean} match same-color test for index (pixel index * 4)
 * @returns {number} pixels filled
 */
export function floodFillScanline(data, width, height, sx, sy, fillColor, match) {
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return 0;

  const startIdx = (sy * width + sx) * 4;
  if (!match(startIdx)) return 0;

  const fr = fillColor[0];
  const fg = fillColor[1];
  const fb = fillColor[2];
  const fa = fillColor[3];

  if (
    data[startIdx] === fr &&
    data[startIdx + 1] === fg &&
    data[startIdx + 2] === fb &&
    data[startIdx + 3] === fa
  ) {
    return 0;
  }

  const stack = [[sx, sy]];
  let count = 0;

  while (stack.length > 0) {
    const [x, y] = stack.pop();
    let left = x;
    while (left >= 0) {
      const idx = (y * width + left) * 4;
      if (!match(idx)) break;
      left--;
    }
    left++;

    let right = x;
    while (right < width) {
      const idx = (y * width + right) * 4;
      if (!match(idx)) break;
      right++;
    }
    right--;

    for (let px = left; px <= right; px++) {
      const idx = (y * width + px) * 4;
      data[idx] = fr;
      data[idx + 1] = fg;
      data[idx + 2] = fb;
      data[idx + 3] = fa;
      count++;

      if (y > 0) {
        const u = ((y - 1) * width + px) * 4;
        if (match(u)) stack.push([px, y - 1]);
      }
      if (y + 1 < height) {
        const d = ((y + 1) * width + px) * 4;
        if (match(d)) stack.push([px, y + 1]);
      }
    }
  }

  return count;
}

export function colorsMatch(data, idx, r, g, b, a, tolerance = 0) {
  if (tolerance === 0) {
    return (
      data[idx] === r &&
      data[idx + 1] === g &&
      data[idx + 2] === b &&
      data[idx + 3] === a
    );
  }
  return (
    Math.abs(data[idx] - r) <= tolerance &&
    Math.abs(data[idx + 1] - g) <= tolerance &&
    Math.abs(data[idx + 2] - b) <= tolerance &&
    Math.abs(data[idx + 3] - a) <= tolerance
  );
}