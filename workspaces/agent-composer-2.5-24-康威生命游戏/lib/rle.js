/**
 * Minimal RLE decoder for Life patterns (rule B3/S23).
 * Run lengths apply only to the single tag letter that immediately follows the digits.
 */
export function rleToCells(rle, skipHeader = true) {
  let body = rle.trim();
  if (skipHeader) {
    const bang = body.indexOf("!");
    if (bang >= 0) body = body.slice(0, bang);
    const lines = body.split("\n").filter((l) => !l.startsWith("#") && !l.startsWith("x "));
    body = lines.join("");
  }
  const cells = [];
  let x = 0;
  let y = 0;
  let i = 0;
  while (i < body.length) {
    let n = 0;
    while (i < body.length && body[i] >= "0" && body[i] <= "9") {
      n = n * 10 + (body.charCodeAt(i) - 48);
      i++;
    }
    const run = n || 1;
    const c = body[i++];
    if (!c) break;
    if (c === "b" || c === ".") x += run;
    else if (c === "o" || c === "A") {
      for (let k = 0; k < run; k++) {
        cells.push([x, y]);
        x++;
      }
    } else if (c === "$") {
      y += run;
      x = 0;
    } else if (c === "\n") {
      y += run;
      x = 0;
    }
  }
  return dedupeCells(cells);
}

function dedupeCells(cells) {
  const seen = new Set();
  const out = [];
  for (const [x, y] of cells) {
    const k = `${x},${y}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push([x, y]);
  }
  return out;
}

export function bbox(cells) {
  let maxX = 0;
  let maxY = 0;
  for (const [x, y] of cells) {
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { width: maxX + 1, height: maxY + 1 };
}