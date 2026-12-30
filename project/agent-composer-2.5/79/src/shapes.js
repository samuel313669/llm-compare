import { C, VS } from './palette.js';

export function vx(m) {
  return Math.round(m / VS);
}

export function fillBoxM(world, x0, y0, z0, x1, y1, z1, color) {
  world.fillBox(vx(x0), vx(y0), vx(z0), vx(x1) - (x1 > x0 ? 1 : 0), vx(y1) - (y1 > y0 ? 1 : 0), vx(z1) - (z1 > z0 ? 1 : 0), color);
}

export function boxM(world, x, y, z, w, h, d, color) {
  fillBoxM(world, x, y, z, x + w, y + h, z + d, color);
}

export function columnM(world, x, z, y0, y1, color, s = 0.5) {
  fillBoxM(world, x, y0, z, x + s, y1, z + s, color);
}

export function stairsM(world, x, y, z, w, steps, rise, run, dir, color) {
  for (let i = 0; i < steps; i++) {
    const yy = y + i * rise;
    if (dir === 'z+') fillBoxM(world, x, yy, z + i * run, x + w, yy + rise, z + (i + 1) * run, color);
    if (dir === 'z-') fillBoxM(world, x, yy, z - (i + 1) * run, x + w, yy + rise, z - i * run, color);
    if (dir === 'x+') fillBoxM(world, z, yy, x + i * run, z + w, yy + rise, x + (i + 1) * run, color);
    if (dir === 'x-') fillBoxM(world, z - (i + 1) * run, yy, x, z - i * run, yy + rise, x + w, color);
  }
}

export function palm(world, x, z, ground, tall = 7) {
  const h = tall;
  for (let i = 0; i < vx(h); i++) {
    const yy = ground + i * VS;
    const lean = Math.sin(i * 0.15) * 0.12;
    fillBoxM(world, x + lean, yy, z, x + lean + 0.5, yy + VS, z + 0.5, C.palm);
  }
  const top = ground + h;
  const cols = [C.leaf, C.leafLite, C.leafDark, C.leaf];
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2;
    for (let k = 1; k <= 7; k++) {
      const px = x + Math.cos(ang) * k * 0.35;
      const pz = z + Math.sin(ang) * k * 0.35;
      const py = top + 0.4 - k * 0.18;
      fillBoxM(world, px, py, pz, px + 0.5, py + 0.25, pz + 0.5, cols[a % 4]);
    }
  }
  fillBoxM(world, x - 0.25, top, z - 0.25, x + 0.75, top + 0.5, z + 0.75, C.leafLite);
}

export function bush(world, x, z, ground, color = C.leaf) {
  fillBoxM(world, x, ground, z, x + 1.25, ground + 0.75, z + 1.25, color);
  fillBoxM(world, x + 0.25, ground + 0.75, z + 0.25, x + 1.0, ground + 1.15, z + 1.0, C.leafLite);
}

export function flowerBed(world, x, z, ground, w, d) {
  fillBoxM(world, x, ground, z, x + w, ground + 0.25, z + d, C.rock);
  const cols = [C.flowerR, C.flowerY, C.flowerP, C.pink, C.mint];
  for (let i = 0; i < w; i += 0.5) {
    for (let j = 0; j < d; j += 0.5) {
      const c = cols[Math.abs(Math.floor(i * 3 + j * 5)) % cols.length];
      fillBoxM(world, x + i, ground + 0.25, z + j, x + i + 0.25, ground + 0.5, z + j + 0.25, c);
    }
  }
}

export function umbrella(world, x, z, ground, color) {
  fillBoxM(world, x + 0.4, ground, z + 0.4, x + 0.65, ground + 2.4, z + 0.65, C.white);
  fillBoxM(world, x - 0.6, ground + 2.2, z - 0.6, x + 1.6, ground + 2.45, z + 1.6, color);
  fillBoxM(world, x - 0.2, ground + 2.45, z - 0.2, x + 1.2, ground + 2.7, z + 1.2, color);
}

export function lounge(world, x, z, ground, rot = 0) {
  if (rot === 0) {
    fillBoxM(world, x, ground + 0.25, z, x + 0.7, ground + 0.4, z + 1.8, C.white);
    fillBoxM(world, x, ground + 0.4, z, x + 0.7, ground + 0.9, z + 0.35, C.sky);
  } else {
    fillBoxM(world, x, ground + 0.25, z, x + 1.8, ground + 0.4, z + 0.7, C.white);
    fillBoxM(world, x, ground + 0.4, z, x + 0.35, ground + 0.9, z + 0.7, C.sky);
  }
}

export function railing(detail, x0, z0, x1, z1, y) {
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  const n = Math.max(1, Math.round(len / 0.5));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = x0 + dx * t, z = z0 + dz * t;
    detail.fillBox(Math.round(x / 0.125), Math.round(y / 0.125), Math.round(z / 0.125), Math.round(x / 0.125), Math.round((y + 1.0) / 0.125), Math.round(z / 0.125), C.white);
  }
  const yb = Math.round((y + 0.9) / 0.125);
  const steps = Math.max(1, Math.round(len / 0.125));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = x0 + dx * t, z = z0 + dz * t;
    detail.set(Math.round(x / 0.125), yb, Math.round(z / 0.125), C.sky);
  }
}

export function lifeguard(world, x, z, ground) {
  fillBoxM(world, x, ground, z, x + 0.4, ground + 3.2, z + 0.4, C.white);
  fillBoxM(world, x + 1.4, ground, z, x + 1.8, ground + 3.2, z + 0.4, C.white);
  fillBoxM(world, x, ground, z + 1.4, x + 0.4, ground + 3.2, z + 1.8, C.white);
  fillBoxM(world, x + 1.4, ground, z + 1.4, x + 1.8, ground + 3.2, z + 1.8, C.white);
  fillBoxM(world, x - 0.2, ground + 3.2, z - 0.2, x + 2.0, ground + 3.5, z + 2.0, C.yellow);
  fillBoxM(world, x - 0.4, ground + 4.4, z - 0.4, x + 2.2, ground + 4.7, z + 2.2, C.sky);
}

export function cabana(world, x, z, ground, roof) {
  fillBoxM(world, x, ground, z, x + 4.5, ground + 0.25, z + 4.0, C.wood);
  fillBoxM(world, x, ground + 0.25, z, x + 0.25, ground + 2.6, z + 0.25, C.white);
  fillBoxM(world, x + 4.25, ground + 0.25, z, x + 4.5, ground + 2.6, z + 0.25, C.white);
  fillBoxM(world, x, ground + 0.25, z + 3.75, x + 0.25, ground + 2.6, z + 4.0, C.white);
  fillBoxM(world, x + 4.25, ground + 0.25, z + 3.75, x + 4.5, ground + 2.6, z + 4.0, C.white);
  fillBoxM(world, x - 0.2, ground + 2.6, z - 0.2, x + 4.7, ground + 2.95, z + 4.2, roof);
  fillBoxM(world, x + 0.3, ground + 0.4, z + 1.2, x + 1.1, ground + 0.7, z + 3.0, C.white);
  fillBoxM(world, x + 3.2, ground + 0.5, z + 1.6, x + 4.0, ground + 1.0, z + 2.4, C.wood);
}

export function lamp(world, x, z, ground) {
  fillBoxM(world, x, ground, z, x + 0.25, ground + 3.2, z + 0.25, C.white);
  fillBoxM(world, x - 0.2, ground + 3.2, z - 0.2, x + 0.45, ground + 3.5, z + 0.45, C.yellow);
}

export function bench(world, x, z, ground) {
  fillBoxM(world, x, ground + 0.35, z, x + 2.0, ground + 0.5, z + 0.6, C.wood);
  fillBoxM(world, x, ground + 0.5, z, x + 2.0, ground + 0.95, z + 0.15, C.woodDark);
}

export function signPost(world, detail, x, z, ground, color) {
  fillBoxM(world, x, ground, z, x + 0.25, ground + 2.2, z + 0.25, C.white);
  fillBoxM(world, x - 0.6, ground + 1.6, z - 0.1, x + 0.9, ground + 2.5, z + 0.2, C.white);
  fillBoxM(world, x - 0.45, ground + 1.75, z - 0.12, x + 0.75, ground + 2.35, z + 0.05, color);
}

export function bridgeFlat(world, x0, z0, x1, z1, y, color = C.white) {
  fillBoxM(world, x0, y, z0, x1, y + 0.4, z1, color);
  fillBoxM(world, x0, y + 0.4, z0, x1, y + 1.3, z0 + 0.25, C.sky);
  fillBoxM(world, x0, y + 0.4, z1 - 0.25, x1, y + 1.3, z1, C.sky);
}

export function bridgeArch(world, cx, cz, span, y, alongX = true) {
  const steps = 16;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const arch = Math.sin(t * Math.PI) * 1.6;
    if (alongX) {
      const x = cx - span / 2 + t * span;
      fillBoxM(world, x, y + arch, cz - 2.2, x + span / steps + 0.1, y + arch + 0.4, cz + 2.2, C.wood);
    } else {
      const z = cz - span / 2 + t * span;
      fillBoxM(world, cx - 2.2, y + arch, z, cx + 2.2, y + arch + 0.4, z + span / steps + 0.1, C.white);
    }
  }
}

export function building(world, x, z, ground, w, d, floors, wall, roof) {
  const h = floors * 3.2;
  fillBoxM(world, x, ground, z, x + w, ground + h, z + d, wall);
  fillBoxM(world, x - 0.3, ground + h, z - 0.3, x + w + 0.3, ground + h + 0.4, z + d + 0.3, roof);
  for (let f = 0; f < floors; f++) {
    const y = ground + 0.8 + f * 3.2;
    for (let i = 1; i < w - 1; i += 2) {
      fillBoxM(world, x + i, y, z - 0.05, x + i + 1.2, y + 1.6, z + 0.1, C.glass);
      fillBoxM(world, x + i, y, z + d - 0.1, x + i + 1.2, y + 1.6, z + d + 0.05, C.glass);
    }
  }
}

export function towerFrame(world, x, z, ground, h, colorA = C.white, colorB = C.sky) {
  const s = 7;
  for (let y = 0; y < h; y += 0.5) {
    const c = Math.floor(y / 2) % 2 === 0 ? colorA : colorB;
    fillBoxM(world, x, ground + y, z, x + 0.5, ground + y + 0.5, z + 0.5, c);
    fillBoxM(world, x + s, ground + y, z, x + s + 0.5, ground + y + 0.5, z + 0.5, c);
    fillBoxM(world, x, ground + y, z + s, x + 0.5, ground + y + 0.5, z + s + 0.5, c);
    fillBoxM(world, x + s, ground + y, z + s, x + s + 0.5, ground + y + 0.5, z + s + 0.5, c);
  }
  for (let y = 3; y < h; y += 4) {
    fillBoxM(world, x, ground + y, z, x + s + 0.5, ground + y + 0.3, z + s + 0.5, C.white);
  }
  const steps = Math.floor(h / 0.35);
  for (let i = 0; i < steps; i++) {
    const a = i * 0.45;
    const px = x + 3 + Math.cos(a) * 1.8;
    const pz = z + 3 + Math.sin(a) * 1.8;
    fillBoxM(world, px, ground + i * 0.35, pz, px + 0.7, ground + i * 0.35 + 0.2, pz + 0.7, C.yellow);
  }
}

export function voxelRingMesh() {
  return null;
}
