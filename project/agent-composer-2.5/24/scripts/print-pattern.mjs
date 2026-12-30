import { PATTERNS } from "../lib/patterns.js";

function print(pat) {
  const g = Array.from({ length: pat.height }, () =>
    Array(pat.width).fill(".")
  );
  for (const [x, y] of pat.cells) if (g[y]) g[y][x] = "#";
  console.log(pat.name, pat.cells.length);
  g.forEach((r) => console.log(r.join("")));
}

print(PATTERNS.gosperGun);
print(PATTERNS.lwss);