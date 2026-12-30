import { VoxelGrid, centerOrigin } from './voxel.js';
import { MAT } from './palette.js';
import { clamp, hash31 } from './math.js';

export const FLAGSHIP_LENGTH = 1120;
export const GUARD_LENGTH = 178;
export const VANGUARD_LENGTH = 196;
export const SHUTTLE_LENGTH = 28;

function inEllipse(x, y, cx, cy, rx, ry) {
  const dx = (x + 0.5 - cx) / rx;
  const dy = (y + 0.5 - cy) / ry;
  return dx * dx + dy * dy <= 1;
}

function hullBand(g, z, cx, cy, rx, ry, thick, mat) {
  const x0 = Math.floor(cx - rx - 1);
  const x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1);
  const y1 = Math.ceil(cy + ry + 1);
  const irx = Math.max(2, rx - thick);
  const iry = Math.max(2, ry - thick);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (inEllipse(x, y, cx, cy, rx, ry) && !inEllipse(x, y, cx, cy, irx, iry)) {
        g.set(x, y, z, mat);
      }
    }
  }
}

function fillEllipseSlice(g, z, cx, cy, rx, ry, mat) {
  const x0 = Math.floor(cx - rx - 1);
  const x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1);
  const y1 = Math.ceil(cy + ry + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (inEllipse(x, y, cx, cy, rx, ry)) g.set(x, y, z, mat);
    }
  }
}

function carveEllipseSlice(g, z, cx, cy, rx, ry) {
  const x0 = Math.floor(cx - rx - 1);
  const x1 = Math.ceil(cx + rx + 1);
  const y0 = Math.floor(cy - ry - 1);
  const y1 = Math.ceil(cy + ry + 1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (inEllipse(x, y, cx, cy, rx, ry)) g.set(x, y, z, 0);
    }
  }
}

function addPlateRidges(g, z, cx, cy, rx, ry, mat) {
  const step = 14;
  if (z % step > 2) return;
  hullBand(g, z, cx, cy, rx + 1.6, ry + 1.4, 2, mat);
}

function glowSeam(g, z, cx, cy, rx, ry) {
  if (z % 28 !== 0) return;
  const x0 = Math.floor(cx - rx);
  const x1 = Math.ceil(cx + rx);
  for (let x = x0; x <= x1; x += 1) {
    const yTop = Math.round(cy + ry - 1);
    if (g.get(x, yTop, z) === MAT.HULL || g.get(x, yTop, z) === MAT.HULL2) {
      g.set(x, yTop, z, MAT.GLOW2);
    }
  }
}

export function buildFlagship() {
  const g = new VoxelGrid();
  const L = FLAGSHIP_LENGTH;
  const CX = 200;
  const CY = 150;

  const sockets = {
    length: L,
    origin: null,
    engines: [],
    turrets: [],
    hangarMouth: { x: 0, y: 0, z: 0 },
    beamMuzzle: { x: 0, y: 0, z: 0 },
    shuttleBays: [],
    rooms: {},
  };

  for (let z = 0; z < L; z++) {
    const p = flagProfile(z);
    const thick = z > 980 || z < 90 ? 5 : 6;
    hullBand(g, z, CX, CY, p.rx, p.ry, thick, z % 46 < 34 ? MAT.HULL : MAT.HULL2);
    addPlateRidges(g, z, CX, CY, p.rx, p.ry, MAT.METAL);
    glowSeam(g, z, CX, CY, p.rx, p.ry);

    // dorsal split ridge
    if (z > 80 && z < 1040) {
      const rh = 10 + 8 * Math.sin(z * 0.012);
      const rw = 10 + (z > 860 ? (z - 860) * 0.08 : 0);
      g.fillBox(CX - rw, CY + p.ry - 2, z, CX - 3, CY + p.ry + rh, z, MAT.HULL2);
      g.fillBox(CX + 3, CY + p.ry - 2, z, CX + rw, CY + p.ry + rh, z, MAT.HULL2);
      if (z % 9 === 0) g.fillBox(CX - 1, CY + p.ry + 2, z, CX + 1, CY + p.ry + rh - 1, z, MAT.RECESS);
      if (z % 18 === 0) g.set(CX, CY + p.ry + 3, z, MAT.GLOW);
    }

    // ventral keel
    if (z > 60 && z < 1000) {
      g.fillBox(CX - 8, CY - p.ry - 10, z, CX + 8, CY - p.ry + 2, z, MAT.HULL2);
      if (z % 16 < 2) g.fillBox(CX - 3, CY - p.ry - 12, z, CX + 3, CY - p.ry - 8, z, MAT.RECESS);
    }

    // layered side wings
    if (z > 180 && z < 860) {
      const span = 28 + 36 * Math.sin(((z - 180) / 680) * Math.PI);
      for (let layer = 0; layer < 4; layer++) {
        const y = CY - 18 + layer * 11;
        const inset = layer * 4;
        g.fillBox(CX + p.rx - 2, y, z, CX + p.rx + span - inset, y + 3, z, layer % 2 ? MAT.HULL2 : MAT.HULL);
        g.fillBox(CX - p.rx - span + inset, y, z, CX - p.rx + 2, y + 3, z, layer % 2 ? MAT.HULL2 : MAT.HULL);
        if (z % 22 === 0) {
          g.fillBox(CX + p.rx + span - inset - 2, y, z, CX + p.rx + span - inset, y + 3, z, MAT.METAL);
          g.fillBox(CX - p.rx - span + inset, y, z, CX - p.rx - span + inset + 2, y + 3, z, MAT.METAL);
        }
      }
      if (z % 30 === 0) {
        g.set(CX + p.rx + span - 1, CY + 8, z, MAT.GLOW);
        g.set(CX - p.rx - span + 1, CY + 8, z, MAT.GLOW);
      }
    }
  }

  buildBow(g, CX, CY, L, sockets);
  buildStern(g, CX, CY, sockets);
  carveAndDressInteriors(g, CX, CY, L, sockets);
  placeTurretSockets(CX, CY, sockets);
  dressSurface(g, CX, CY, L);

  const origin = centerOrigin(g);
  sockets.origin = origin;
  sockets.beamMuzzle = localOf(sockets.beamMuzzle, origin);
  sockets.hangarMouth = localOf(sockets.hangarMouth, origin);
  sockets.engines = sockets.engines.map((e) => localOf(e, origin));
  sockets.turrets = sockets.turrets.map((e) => localOf(e, origin));
  sockets.shuttleBays = sockets.shuttleBays.map((e) => localOf(e, origin));
  for (const k of Object.keys(sockets.rooms)) {
    sockets.rooms[k] = localRoom(sockets.rooms[k], origin);
  }
  sockets.gridSize = {
    x: g.maxX - g.minX + 1,
    y: g.maxY - g.minY + 1,
    z: g.maxZ - g.minZ + 1,
  };
  return { grid: g, sockets, origin };
}

function flagProfile(z) {
  let rx = 92;
  let ry = 68;
  if (z < 70) {
    rx = 58 + z * 0.28;
    ry = 46 + z * 0.18;
  } else if (z < 160) {
    rx = 78 + (z - 70) * 0.16;
    ry = 58 + (z - 70) * 0.1;
  } else if (z < 400) {
    rx = 94 + 4 * Math.sin(z * 0.02);
    ry = 70;
  } else if (z < 760) {
    rx = 108;
    ry = 128;
  } else if (z < 900) {
    rx = 100 - (z - 760) * 0.08;
    ry = 86 - (z - 760) * 0.08;
  } else if (z < 1040) {
    rx = 78 - (z - 900) * 0.18;
    ry = 62 - (z - 900) * 0.12;
  } else {
    rx = 52 - (z - 1040) * 0.28;
    ry = 42 - (z - 1040) * 0.18;
  }
  return { rx: Math.max(18, rx), ry: Math.max(16, ry) };
}

function buildBow(g, CX, CY, L, sockets) {
  // twin split prongs
  for (let z = 900; z < L; z++) {
    const t = (z - 900) / (L - 900);
    const spread = 10 + t * 28;
    const pr = 16 - t * 6;
    const py = 12 - t * 3;
    fillEllipseSlice(g, z, CX - spread, CY + 8, pr, py, MAT.HULL);
    fillEllipseSlice(g, z, CX + spread, CY + 8, pr, py, MAT.HULL);
    if (z % 7 === 0) {
      fillEllipseSlice(g, z, CX - spread, CY + 8, pr + 1, py + 1, MAT.HULL2);
      fillEllipseSlice(g, z, CX + spread, CY + 8, pr + 1, py + 1, MAT.HULL2);
    }
    g.fillBox(CX - 3, CY - 4, z, CX + 3, CY + 6, z, MAT.RECESS);
    if (z % 10 === 0) g.fillBox(CX - 1, CY + 1, z, CX + 1, CY + 3, z, MAT.GLOW2);
  }

  // beam cannon growing from the spine
  for (let z = 860; z < 1108; z++) {
    const t = (z - 860) / 248;
    const r = 16 - t * 7;
    fillEllipseSlice(g, z, CX, CY - 10, r + 4, r * 0.7, MAT.HULL2);
    fillEllipseSlice(g, z, CX, CY - 10, r, r * 0.55, MAT.METAL);
    carveEllipseSlice(g, z, CX, CY - 10, Math.max(2, r - 3), Math.max(2, r * 0.55 - 2));
    if (z % 8 < 2) {
      fillEllipseSlice(g, z, CX, CY - 10, r + 1, r * 0.6, MAT.GLOW);
    }
  }
  for (let z = 1096; z < 1116; z++) {
    fillEllipseSlice(g, z, CX, CY - 10, 8, 6, MAT.METAL);
    carveEllipseSlice(g, z, CX, CY - 10, 4, 3);
    fillEllipseSlice(g, z, CX, CY - 10, 3, 2, MAT.GLOW);
  }
  sockets.beamMuzzle = { x: CX, y: CY - 10, z: 1114 };

  // stepped bow armor
  for (let i = 0; i < 10; i++) {
    const z0 = 980 + i * 12;
    g.fillBox(CX - 40 + i, CY + 28 - i, z0, CX + 40 - i, CY + 32 - i, z0 + 6, MAT.HULL2);
  }
}

function buildStern(g, CX, CY, sockets) {
  const nozzles = [
    [CX, CY, 18],
    [CX - 28, CY + 10, 12],
    [CX + 28, CY + 10, 12],
    [CX - 22, CY - 16, 11],
    [CX + 22, CY - 16, 11],
    [CX, CY + 26, 10],
    [CX, CY - 30, 10],
  ];
  for (let z = 0; z < 78; z++) {
    fillEllipseSlice(g, z, CX, CY, 70 - z * 0.08, 54 - z * 0.05, MAT.HULL2);
  }
  for (const [nx, ny, nr] of nozzles) {
    for (let z = 0; z < 36; z++) {
      const r = nr + (z < 8 ? 2 : 0) - z * 0.04;
      fillEllipseSlice(g, z, nx, ny, r + 3, r + 2, MAT.METAL);
      carveEllipseSlice(g, z, nx, ny, r, r - 1);
      if (z < 10) fillEllipseSlice(g, z, nx, ny, r - 2, r - 3, MAT.GLOW);
    }
    sockets.engines.push({ x: nx, y: ny, z: 2, r: nr });
  }
}

function carveAndDressInteriors(g, CX, CY, L, sockets) {
  // Power core atrium: ~250 wide, ~250 tall
  const core = { x0: CX - 125, x1: CX + 125, y0: CY - 118, y1: CY + 132, z0: 430, z1: 700 };
  g.carveBox(core.x0, core.y0, core.z0, core.x1, core.y1, core.z1);
  dressCore(g, CX, CY, core);
  sockets.rooms.core = { ...core, cx: CX, cy: CY + 8, cz: 565 };

  // Bridge: ~130 x 130 x 60
  const bridge = { x0: CX - 65, x1: CX + 65, y0: CY + 28, y1: CY + 88, z0: 820, z1: 950 };
  g.carveBox(bridge.x0, bridge.y0, bridge.z0, bridge.x1, bridge.y1, bridge.z1);
  dressBridge(g, CX, CY, bridge);
  sockets.rooms.bridge = { ...bridge, cx: CX, cy: CY + 52, cz: 885 };

  // Hangar: ~1/3 of flagship length
  const hangar = { x0: CX + 18, x1: CX + 128, y0: CY - 36, y1: CY + 28, z0: 168, z1: 538 };
  g.carveBox(hangar.x0, hangar.y0, hangar.z0, hangar.x1, hangar.y1, hangar.z1);
  // mouth opening to starboard
  g.carveBox(CX + 90, CY - 28, 500, CX + 150, CY + 22, 548);
  dressHangar(g, CX, CY, hangar, sockets);
  sockets.rooms.hangar = { ...hangar, cx: CX + 72, cy: CY - 4, cz: 350 };
  sockets.hangarMouth = { x: CX + 132, y: CY - 2, z: 524 };

  // Energy corridor: ~360 x 100 x 70
  const hall = { x0: CX - 128, x1: CX - 28, y0: CY - 48, y1: CY + 22, z0: 200, z1: 560 };
  g.carveBox(hall.x0, hall.y0, hall.z0, hall.x1, hall.y1, hall.z1);
  dressCorridor(g, CX, CY, hall);
  sockets.rooms.corridor = { ...hall, cx: CX - 78, cy: CY - 12, cz: 380 };

  // connecting crawl so camera can travel without clipping solid hull
  g.carveBox(CX + 8, CY - 8, 530, CX + 40, CY + 16, 560);
  g.carveBox(CX - 20, CY + 16, 690, CX + 20, CY + 40, 830);
  g.carveBox(CX - 40, CY - 10, 540, CX - 10, CY + 18, 700);
}

function dressCore(g, CX, CY, core) {
  // outer wall ring already carved; add thick frames
  for (let y = core.y0; y <= core.y1; y += 48) {
    g.shellBox(core.x0, y, core.z0, core.x1, y + 5, core.z1, 3, MAT.WALL);
    g.carveBox(core.x0 + 18, y, core.z0 + 18, core.x1 - 18, y + 5, core.z1 - 18);
  }
  // 5 ring platforms
  for (let i = 0; i < 5; i++) {
    const y = core.y0 + 18 + i * 46;
    for (let a = 0; a < 48; a++) {
      const ang = (a / 48) * Math.PI * 2;
      const rx = 92;
      const rz = 108;
      const x = Math.round(CX + Math.cos(ang) * rx);
      const z = Math.round(565 + Math.sin(ang) * rz);
      g.fillBox(x - 3, y, z - 3, x + 3, y + 3, z + 3, MAT.FLOOR);
      if (a % 6 === 0) g.fillBox(x - 1, y + 3, z - 1, x + 1, y + 8, z + 1, MAT.METAL);
    }
  }
  for (let y = core.y0 + 24; y <= core.y1 - 20; y++) {
    const r = 18 + 3 * Math.sin(y * 0.11);
    for (let z = 565 - 28; z <= 565 + 28; z++) {
      for (let x = CX - 28; x <= CX + 28; x++) {
        const d = Math.hypot(x - CX, z - 565);
        if (d < r + 6 && d > r) g.set(x, y, z, MAT.METAL);
        if (d <= r - 3) g.set(x, y, z, y % 7 < 2 ? MAT.CORE : MAT.GLOW);
      }
    }
  }
  // rotating ring proxies as voxel tori at several heights
  for (const y of [core.y0 + 50, core.y0 + 110, core.y0 + 170]) {
    for (let a = 0; a < 64; a++) {
      const ang = (a / 64) * Math.PI * 2;
      const x = Math.round(CX + Math.cos(ang) * 40);
      const z = Math.round(565 + Math.sin(ang) * 40);
      g.fillBox(x - 2, y, z - 2, x + 2, y + 4, z + 2, a % 8 < 2 ? MAT.GLOW2 : MAT.METAL);
    }
  }
  // radial supports
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    for (let r = 46; r < 118; r++) {
      const x = Math.round(CX + Math.cos(ang) * r);
      const z = Math.round(565 + Math.sin(ang) * r);
      g.fillBox(x - 2, CY - 6, z - 2, x + 2, CY + 8, z + 2, MAT.HULL2);
      if (r % 12 === 0) g.set(x, CY + 9, z, MAT.GLOW);
    }
  }
}

function dressBridge(g, CX, CY, b) {
  g.fillBox(b.x0, b.y0, b.z0, b.x1, b.y0 + 2, b.z1, MAT.FLOOR);
  g.fillBox(b.x0, b.y1 - 2, b.z0, b.x1, b.y1, b.z1, MAT.WALL);
  g.fillBox(b.x0, b.y0, b.z0, b.x0 + 2, b.y1, b.z1, MAT.WALL);
  g.fillBox(b.x1 - 2, b.y0, b.z0, b.x1, b.y1, b.z1, MAT.WALL);
  g.fillBox(b.x0, b.y0, b.z0, b.x1, b.y1, b.z0 + 2, MAT.WALL);
  // forward viewport
  g.carveBox(CX - 48, b.y0 + 10, b.z1 - 2, CX + 48, b.y1 - 8, b.z1 + 8);
  g.fillBox(CX - 50, b.y0 + 8, b.z1 - 1, CX - 48, b.y1 - 6, b.z1 + 1, MAT.METAL);
  g.fillBox(CX + 48, b.y0 + 8, b.z1 - 1, CX + 50, b.y1 - 6, b.z1 + 1, MAT.METAL);
  g.fillBox(CX - 50, b.y1 - 8, b.z1 - 1, CX + 50, b.y1 - 6, b.z1 + 1, MAT.METAL);

  // command dais
  g.fillBox(CX - 16, b.y0 + 2, 868, CX + 16, b.y0 + 8, 900, MAT.HULL2);
  g.fillBox(CX - 10, b.y0 + 8, 874, CX + 10, b.y0 + 12, 894, MAT.METAL);
  g.fillBox(CX - 8, b.y0 + 18, 878, CX + 8, b.y0 + 28, 890, MAT.GLOW2);
  g.fillBox(CX - 14, b.y0 + 14, 882, CX + 14, b.y0 + 16, 886, MAT.GLASS);

  // consoles in rows
  for (let row = 0; row < 4; row++) {
    const z = 838 + row * 18;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = CX + side * (24 + i * 8);
        g.fillBox(x - 3, b.y0 + 2, z, x + 3, b.y0 + 6, z + 6, MAT.DARK);
        g.fillBox(x - 2, b.y0 + 6, z + 1, x + 2, b.y0 + 7, z + 5, MAT.GLOW2);
      }
    }
  }
  // side galleries
  g.fillBox(b.x0 + 3, b.y0 + 22, b.z0 + 8, b.x0 + 16, b.y0 + 24, b.z1 - 10, MAT.FLOOR);
  g.fillBox(b.x1 - 16, b.y0 + 22, b.z0 + 8, b.x1 - 3, b.y0 + 24, b.z1 - 10, MAT.FLOOR);
  // overhead beams
  for (let z = b.z0 + 12; z < b.z1 - 8; z += 18) {
    g.fillBox(b.x0 + 2, b.y1 - 8, z, b.x1 - 2, b.y1 - 5, z + 3, MAT.METAL);
    g.fillBox(CX - 2, b.y1 - 14, z, CX + 2, b.y1 - 5, z + 3, MAT.HULL2);
  }
  // hanging displays
  for (let i = 0; i < 6; i++) {
    const z = 840 + i * 16;
    g.fillBox(CX - 30, b.y0 + 34, z, CX - 22, b.y0 + 44, z + 1, MAT.GLASS);
    g.fillBox(CX + 22, b.y0 + 34, z, CX + 30, b.y0 + 44, z + 1, MAT.GLASS);
  }
}

function dressHangar(g, CX, CY, h, sockets) {
  g.fillBox(h.x0, h.y0, h.z0, h.x1, h.y0 + 2, h.z1, MAT.FLOOR);
  g.fillBox(h.x0, h.y1 - 2, h.z0, h.x1, h.y1, h.z1, MAT.WALL);
  g.fillBox(h.x0, h.y0, h.z0, h.x0 + 2, h.y1, h.z1, MAT.WALL);
  // far inner door
  g.fillBox(h.x0, h.y0, h.z0, h.x1, h.y1, h.z0 + 3, MAT.HULL2);
  g.carveBox(h.x0 + 16, h.y0 + 6, h.z0, h.x1 - 10, h.y1 - 8, h.z0 + 3);
  g.fillBox(CX + 70, h.y0 + 8, h.z0 + 1, CX + 74, h.y1 - 10, h.z0 + 2, MAT.GLOW2);

  // parking recesses
  for (let i = 0; i < 8; i++) {
    const z = h.z0 + 24 + i * 42;
    g.carveBox(h.x0 + 2, h.y0 + 3, z, h.x0 + 22, h.y0 + 16, z + 22);
    g.fillBox(h.x0 + 4, h.y0 + 2, z + 2, h.x0 + 20, h.y0 + 3, z + 20, MAT.GLOW);
    sockets.shuttleBays.push({ x: h.x0 + 14, y: h.y0 + 8, z: z + 11 });
    g.carveBox(h.x1 - 22, h.y0 + 3, z + 10, h.x1 - 2, h.y0 + 16, z + 32);
    g.fillBox(h.x1 - 20, h.y0 + 2, z + 12, h.x1 - 4, h.y0 + 3, z + 30, MAT.GLOW);
  }
  // overhead bridges
  for (const z of [230, 310, 390, 470]) {
    g.fillBox(h.x0 + 4, h.y0 + 28, z, h.x1 - 4, h.y0 + 31, z + 5, MAT.METAL);
    g.fillBox(h.x0 + 4, h.y0 + 24, z + 1, h.x0 + 7, h.y0 + 31, z + 4, MAT.HULL2);
    g.fillBox(h.x1 - 7, h.y0 + 24, z + 1, h.x1 - 4, h.y0 + 31, z + 4, MAT.HULL2);
  }
  // maintenance arms
  for (let i = 0; i < 6; i++) {
    const z = 210 + i * 50;
    g.fillBox(h.x0 + 2, h.y0 + 18, z, h.x0 + 18, h.y0 + 21, z + 3, MAT.METAL);
    g.fillBox(h.x0 + 16, h.y0 + 10, z, h.x0 + 19, h.y0 + 21, z + 3, MAT.DARK);
  }
  // guide lights
  for (let z = h.z0 + 8; z < h.z1; z += 8) {
    g.set(CX + 72, h.y0 + 2, z, MAT.GLOW2);
  }
}

function dressCorridor(g, CX, CY, h) {
  g.fillBox(h.x0, h.y0, h.z0, h.x1, h.y0 + 2, h.z1, MAT.FLOOR);
  g.fillBox(h.x0, h.y1 - 2, h.z0, h.x1, h.y1, h.z1, MAT.WALL);
  g.fillBox(h.x0, h.y0, h.z0, h.x0 + 2, h.y1, h.z1, MAT.WALL);
  g.fillBox(h.x1 - 2, h.y0, h.z0, h.x1, h.y1, h.z1, MAT.WALL);

  // repeating frames
  for (let z = h.z0 + 10; z < h.z1 - 8; z += 28) {
    g.shellBox(h.x0 + 2, h.y0 + 2, z, h.x1 - 2, h.y1 - 2, z + 5, 3, MAT.METAL);
    g.carveBox(h.x0 + 10, h.y0 + 8, z, h.x1 - 10, h.y1 - 8, z + 5);
  }
  // loader columns
  for (let z = h.z0 + 18; z < h.z1 - 20; z += 22) {
    for (const x of [h.x0 + 10, h.x0 + 28, h.x1 - 28, h.x1 - 10]) {
      g.fillBox(x - 5, h.y0 + 2, z, x + 5, h.y1 - 8, z + 10, MAT.HULL2);
      g.fillBox(x - 3, h.y0 + 8, z + 2, x + 3, h.y1 - 14, z + 8, MAT.DARK);
      g.fillBox(x - 2, h.y0 + 12, z + 3, x + 2, h.y0 + 28, z + 7, MAT.GLOW);
    }
  }
  // ceiling conduits
  for (let z = h.z0 + 6; z < h.z1; z += 4) {
    g.fillBox(CX - 82, h.y1 - 6, z, CX - 74, h.y1 - 4, z + 2, z % 12 < 4 ? MAT.GLOW : MAT.METAL);
  }
  // end chamber
  g.carveBox(h.x0 + 8, h.y0 + 4, h.z1 - 4, h.x1 - 8, h.y1 - 4, h.z1 + 18);
  g.fillBox(h.x0 + 10, h.y0 + 6, h.z1 + 14, h.x1 - 10, h.y1 - 6, h.z1 + 18, MAT.CORE);
}

function placeTurretSockets(CX, CY, sockets) {
  const zs = [240, 320, 400, 500, 620, 740, 860];
  for (const z of zs) {
    sockets.turrets.push({ x: CX + 70, y: CY + 62, z, side: 1 });
    sockets.turrets.push({ x: CX - 70, y: CY + 62, z, side: -1 });
  }
  sockets.turrets.push({ x: CX + 40, y: CY + 78, z: 560, side: 1 });
  sockets.turrets.push({ x: CX - 40, y: CY + 78, z: 560, side: -1 });
}

function dressSurface(g, CX, CY, L) {
  for (let z = 140; z < 980; z += 36) {
    const p = flagProfile(z);
    g.fillBox(CX + p.rx - 1, CY - 6, z, CX + p.rx + 2, CY + 10, z + 10, MAT.RECESS);
    g.fillBox(CX - p.rx - 2, CY - 6, z, CX - p.rx + 1, CY + 10, z + 10, MAT.RECESS);
    g.fillBox(CX + p.rx, CY + 2, z + 3, CX + p.rx + 1, CY + 6, z + 7, MAT.GLOW2);
    g.fillBox(CX - p.rx - 1, CY + 2, z + 3, CX - p.rx, CY + 6, z + 7, MAT.GLOW2);
  }
  // belly ribs
  for (let z = 180; z < 900; z += 20) {
    const p = flagProfile(z);
    g.fillBox(CX - 40, CY - p.ry - 4, z, CX + 40, CY - p.ry, z + 3, MAT.HULL2);
  }
}

function localOf(p, origin) {
  return { ...p, x: p.x - origin.x, y: p.y - origin.y, z: p.z - origin.z };
}

function localRoom(r, origin) {
  return {
    ...r,
    x0: r.x0 - origin.x,
    x1: r.x1 - origin.x,
    y0: r.y0 - origin.y,
    y1: r.y1 - origin.y,
    z0: r.z0 - origin.z,
    z1: r.z1 - origin.z,
    cx: r.cx - origin.x,
    cy: r.cy - origin.y,
    cz: r.cz - origin.z,
  };
}

export function buildGuard() {
  const g = new VoxelGrid();
  const L = GUARD_LENGTH;
  const CX = 40;
  const CY = 28;
  for (let z = 0; z < L; z++) {
    const t = z / (L - 1);
    let rx = 16;
    let ry = 12;
    if (z < 18) { rx = 10 + z * 0.3; ry = 8 + z * 0.18; }
    else if (z > L - 28) { rx = 16 - (z - (L - 28)) * 0.28; ry = 12 - (z - (L - 28)) * 0.18; }
    else { rx = 17 + 2 * Math.sin(z * 0.08); ry = 13; }
    hullBand(g, z, CX, CY, rx, ry, 3, z % 16 < 12 ? MAT.HULL : MAT.HULL2);
    if (z > 30 && z < L - 36) {
      const span = 8 + 6 * Math.sin(((z - 30) / (L - 66)) * Math.PI);
      g.fillBox(CX + rx - 1, CY - 3, z, CX + rx + span, CY + 1, z, MAT.HULL2);
      g.fillBox(CX - rx - span, CY - 3, z, CX - rx + 1, CY + 1, z, MAT.HULL2);
      g.fillBox(CX + rx - 1, CY + 5, z, CX + rx + span * 0.7, CY + 8, z, MAT.HULL);
      g.fillBox(CX - rx - span * 0.7, CY + 5, z, CX - rx + 1, CY + 8, z, MAT.HULL);
    }
    if (z % 12 === 0) {
      g.fillBox(CX - 4, CY + ry, z, CX + 4, CY + ry + 4, z, MAT.HULL2);
    }
    if (z % 20 === 0) g.set(CX, CY + ry + 1, z, MAT.GLOW2);
  }
  // compact bow
  g.fillBox(CX - 6, CY - 4, L - 16, CX + 6, CY + 5, L - 1, MAT.METAL);
  g.fillBox(CX - 2, CY, L - 4, CX + 2, CY + 2, L + 2, MAT.GLOW);
  // engines
  for (const nx of [CX - 8, CX + 8, CX]) {
    for (let z = 0; z < 12; z++) {
      fillEllipseSlice(g, z, nx, CY, 5, 4, MAT.METAL);
      carveEllipseSlice(g, z, nx, CY, 3, 2.4);
      if (z < 4) fillEllipseSlice(g, z, nx, CY, 2, 1.6, MAT.GLOW);
    }
  }
  // PD mounts
  const guns = [];
  for (const z of [48, 78, 108, 138]) {
    g.fillBox(CX + 14, CY + 8, z, CX + 20, CY + 13, z + 6, MAT.DARK);
    g.fillBox(CX - 20, CY + 8, z, CX - 14, CY + 13, z + 6, MAT.DARK);
    guns.push({ x: CX + 20, y: CY + 11, z: z + 6 });
    guns.push({ x: CX - 20, y: CY + 11, z: z + 6 });
  }
  const origin = centerOrigin(g);
  return {
    grid: g,
    origin,
    sockets: {
      engines: [
        { x: CX - 8 - origin.x, y: CY - origin.y, z: 1 - origin.z },
        { x: CX + 8 - origin.x, y: CY - origin.y, z: 1 - origin.z },
        { x: CX - origin.x, y: CY - origin.y, z: 1 - origin.z },
      ],
      guns: guns.map((p) => localOf(p, origin)),
      length: L,
    },
  };
}

export function buildVanguard() {
  const g = new VoxelGrid();
  const L = VANGUARD_LENGTH;
  const CX = 36;
  const CY = 22;
  for (let z = 0; z < L; z++) {
    let rx = 12;
    let ry = 9;
    if (z < 22) { rx = 8 + z * 0.18; ry = 6 + z * 0.12; }
    else if (z > L - 36) { rx = 12 - (z - (L - 36)) * 0.16; ry = 9 - (z - (L - 36)) * 0.1; }
    else { rx = 13; ry = 9 + Math.sin(z * 0.05); }
    hullBand(g, z, CX, CY, rx, ry, 3, z % 18 < 13 ? MAT.HULL : MAT.HULL2);
    if (z > 24 && z < L - 30) {
      const span = 14 + 8 * Math.sin(((z - 24) / (L - 54)) * Math.PI);
      g.fillBox(CX + rx, CY - 2, z, CX + rx + span, CY + 2, z, MAT.HULL);
      g.fillBox(CX - rx - span, CY - 2, z, CX - rx, CY + 2, z, MAT.HULL);
      // missile slots
      if (z % 6 < 3) {
        g.fillBox(CX + rx + 3, CY - 1, z, CX + rx + span - 1, CY + 1, z, MAT.RECESS);
        g.fillBox(CX - rx - span + 1, CY - 1, z, CX - rx - 3, CY + 1, z, MAT.RECESS);
        g.set(CX + rx + span - 2, CY, z, MAT.MISSILE);
        g.set(CX - rx - span + 2, CY, z, MAT.MISSILE);
      }
    }
    if (z % 14 === 0) g.fillBox(CX - 2, CY + ry, z, CX + 2, CY + ry + 3, z + 2, MAT.METAL);
    if (z % 22 === 0) g.set(CX, CY - ry, z, MAT.GLOW2);
  }
  g.fillBox(CX - 4, CY - 3, L - 20, CX + 4, CY + 4, L + 1, MAT.HULL2);
  g.fillBox(CX - 1, CY, L, CX + 1, CY + 2, L + 4, MAT.GLOW2);
  for (const nx of [CX - 6, CX + 6]) {
    for (let z = 0; z < 14; z++) {
      fillEllipseSlice(g, z, nx, CY, 4.2, 3.4, MAT.METAL);
      carveEllipseSlice(g, z, nx, CY, 2.4, 2);
      if (z < 5) fillEllipseSlice(g, z, nx, CY, 1.6, 1.3, MAT.GLOW);
    }
  }
  const tubes = [];
  for (let i = 0; i < 8; i++) {
    const z = 50 + i * 14;
    tubes.push({ x: CX + 24, y: CY, z });
    tubes.push({ x: CX - 24, y: CY, z });
  }
  const origin = centerOrigin(g);
  return {
    grid: g,
    origin,
    sockets: {
      engines: [
        { x: CX - 6 - origin.x, y: CY - origin.y, z: 1 - origin.z },
        { x: CX + 6 - origin.x, y: CY - origin.y, z: 1 - origin.z },
      ],
      tubes: tubes.map((p) => localOf(p, origin)),
      length: L,
    },
  };
}

export function buildShuttle() {
  const g = new VoxelGrid();
  const L = SHUTTLE_LENGTH;
  const CX = 8;
  const CY = 5;
  for (let z = 0; z < L; z++) {
    const t = z / (L - 1);
    const rx = 3.2 + 1.6 * Math.sin(t * Math.PI);
    const ry = 2.2 + 0.8 * Math.sin(t * Math.PI);
    hullBand(g, z, CX, CY, rx, ry, 1.4, MAT.HULL);
    if (z > 6 && z < 18) {
      g.fillBox(CX + rx, CY, z, CX + rx + 3, CY + 1, z, MAT.HULL2);
      g.fillBox(CX - rx - 3, CY, z, CX - rx, CY + 1, z, MAT.HULL2);
    }
  }
  g.fillBox(CX - 1, CY, L - 3, CX + 1, CY + 1, L, MAT.GLOW2);
  fillEllipseSlice(g, 0, CX, CY, 2.4, 1.8, MAT.METAL);
  g.set(CX, CY, 0, MAT.GLOW);
  const origin = centerOrigin(g);
  return { grid: g, origin, sockets: { length: L, engine: { x: CX - origin.x, y: CY - origin.y, z: -origin.z } } };
}

export function buildTurret() {
  const g = new VoxelGrid();
  g.fillBox(0, 0, 0, 10, 3, 10, MAT.HULL2);
  g.fillBox(2, 3, 2, 8, 7, 8, MAT.DARK);
  g.fillBox(4, 5, 8, 6, 7, 18, MAT.METAL);
  g.fillBox(3, 4, 7, 7, 8, 10, MAT.HULL);
  g.fillBox(4, 5, 18, 6, 7, 20, MAT.GLOW);
  g.fillBox(1, 1, 1, 9, 2, 9, MAT.METAL);
  const origin = centerOrigin(g);
  return { grid: g, origin, muzzle: { x: 5 - origin.x, y: 6 - origin.y, z: 20 - origin.z } };
}

export function buildPDGun() {
  const g = new VoxelGrid();
  g.fillBox(0, 0, 0, 5, 2, 5, MAT.DARK);
  g.fillBox(1, 2, 1, 4, 4, 4, MAT.HULL2);
  g.fillBox(2, 3, 4, 3, 4, 10, MAT.METAL);
  g.set(2, 3, 10, MAT.GLOW);
  const origin = centerOrigin(g);
  return { grid: g, origin };
}

export function buildMissile() {
  const g = new VoxelGrid();
  g.fillBox(1, 1, 0, 3, 3, 8, MAT.MISSILE);
  g.fillBox(1, 1, 8, 3, 3, 10, MAT.GLOW);
  g.fillBox(0, 2, 1, 4, 2, 3, MAT.METAL);
  g.fillBox(2, 0, 1, 2, 4, 3, MAT.METAL);
  const origin = centerOrigin(g);
  return { grid: g, origin };
}

export function buildAsteroid(seed, radius) {
  const g = new VoxelGrid();
  const rnd = (x, y, z) => hash31(x + seed * 13, y - seed * 7, z + seed * 3);
  const R = radius;
  for (let z = -R - 2; z <= R + 2; z++) {
    for (let y = -R - 2; y <= R + 2; y++) {
      for (let x = -R - 2; x <= R + 2; x++) {
        const n = rnd(x, y, z);
        const warp = 0.62 + n * 0.78;
        const d = Math.hypot(x * 1.08, y * 0.86, z * 1.18) / (R * warp);
        if (d < 1) {
          let m = MAT.ROCK;
          if (n > 0.72) m = MAT.ROCK3;
          else if (n < 0.28) m = MAT.ROCK2;
          g.set(x + R + 4, y + R + 4, z + R + 4, m);
        }
      }
    }
  }
  // cracks and holes
  for (let i = 0; i < 7; i++) {
    const a = rnd(i, 2, 9) * Math.PI * 2;
    const b = rnd(i, 5, 1) * Math.PI;
    for (let t = -R; t <= R; t++) {
      const x = Math.round(R + 4 + Math.cos(a) * t * 0.7);
      const y = Math.round(R + 4 + Math.sin(b) * t * 0.5);
      const z = Math.round(R + 4 + Math.sin(a) * t * 0.7);
      g.carveBox(x, y, z, x + 1, y + 1, z);
    }
  }
  if (radius > 18) {
    g.carveBox(R, R + 2, R, R + 6, R + 8, R + 10);
  }
  const origin = centerOrigin(g);
  return { grid: g, origin, radius };
}

export function buildRockChunk(seed, radius) {
  return buildAsteroid(seed + 90, radius);
}
