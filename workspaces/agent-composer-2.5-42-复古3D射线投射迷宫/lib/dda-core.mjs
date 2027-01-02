/** Classic grid DDA raycast — shared with unit tests (mirrored in index.html). */

export const MAP_W = 16;
export const MAP_H = 16;

/** 1=brick 2=stone 3=exit door (walkable until win) */
export function createDefaultMap() {
  const m = Array.from({ length: MAP_H }, () => Array(MAP_W).fill(0));
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      if (x === 0 || y === 0 || x === MAP_W - 1 || y === MAP_H - 1) m[y][x] = 1;
    }
  }
  const rooms = [
    [2, 2, 6, 6],
    [9, 2, 13, 5],
    [2, 9, 7, 13],
    [10, 8, 14, 13],
  ];
  for (const [x1, y1, x2, y2] of rooms) {
    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) m[y][x] = 0;
    }
  }
  for (let x = 2; x <= 6; x++) m[7][x] = 2;
  for (let y = 2; y <= 5; y++) m[y][8] = 2;
  m[7][8] = 0;
  m[8][7] = 0;
  m[7][14] = 3;
  return m;
}

export function isWall(cell) {
  return cell === 1 || cell === 2;
}

/**
 * @returns {{ hit: boolean, side: 0|1, mapX: number, mapY: number, perpWallDist: number, wallType: number, wallX: number }}
 */
export function castRay(map, posX, posY, dirX, dirY, planeX, planeY, camX) {
  const mapX = Math.floor(posX);
  const mapY = Math.floor(posY);

  const rayDirX = dirX + planeX * camX;
  const rayDirY = dirY + planeY * camX;

  let sideDistX;
  let sideDistY;
  const deltaDistX = Math.abs(1 / rayDirX) || 1e30;
  const deltaDistY = Math.abs(1 / rayDirY) || 1e30;
  let perpWallDist;
  let stepX;
  let stepY;
  let hit = 0;
  let side = 0;
  let mx = mapX;
  let my = mapY;

  if (rayDirX < 0) {
    stepX = -1;
    sideDistX = (posX - mx) * deltaDistX;
  } else {
    stepX = 1;
    sideDistX = (mx + 1.0 - posX) * deltaDistX;
  }
  if (rayDirY < 0) {
    stepY = -1;
    sideDistY = (posY - my) * deltaDistY;
  } else {
    stepY = 1;
    sideDistY = (my + 1.0 - posY) * deltaDistY;
  }

  while (!hit) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaDistX;
      mx += stepX;
      side = 0;
    } else {
      sideDistY += deltaDistY;
      my += stepY;
      side = 1;
    }
    if (mx < 0 || my < 0 || my >= map.length || mx >= map[0].length) {
      return { hit: false, side: 0, mapX: mx, mapY: my, perpWallDist: 1e6, wallType: 0, wallX: 0 };
    }
    if (isWall(map[my][mx])) hit = 1;
  }

  if (side === 0) perpWallDist = (mx - posX + (1 - stepX) / 2) / rayDirX;
  else perpWallDist = (my - posY + (1 - stepY) / 2) / rayDirY;

  let wallX;
  if (side === 0) wallX = posY + perpWallDist * rayDirY;
  else wallX = posX + perpWallDist * rayDirX;
  wallX -= Math.floor(wallX);

  return {
    hit: true,
    side,
    mapX: mx,
    mapY: my,
    perpWallDist: Math.abs(perpWallDist),
    wallType: map[my][mx],
    wallX,
  };
}

/** Fisheye-correct column distance uses perpendicular wall distance, not ray length. */
export function fisheyeRayLength(map, posX, posY, dirX, dirY, planeX, planeY, camX) {
  const rayDirX = dirX + planeX * camX;
  const rayDirY = dirY + planeY * camX;
  const r = castRay(map, posX, posY, dirX, dirY, planeX, planeY, camX);
  if (!r.hit) return { perp: r.perpWallDist, euclidean: 1e6 };
  const euclidean = Math.hypot(rayDirX, rayDirY) * r.perpWallDist;
  return { perp: r.perpWallDist, euclidean, rayDirX, rayDirY };
}

export function tryMove(map, x, y, nx, ny, radius = 0.2) {
  let tx = nx;
  let ty = y;
  if (!collides(map, tx, ty, radius)) {
    x = tx;
  } else {
    tx = x;
  }
  ty = ny;
  if (!collides(map, tx, ty, radius)) {
    y = ty;
    x = tx;
  } else {
    ty = y;
  }
  return { x, y };
}

function collides(map, x, y, r) {
  const corners = [
    [x - r, y - r],
    [x + r, y - r],
    [x - r, y + r],
    [x + r, y + r],
  ];
  for (const [cx, cy] of corners) {
    const mx = Math.floor(cx);
    const my = Math.floor(cy);
    if (my < 0 || mx < 0 || my >= map.length || mx >= map[0].length) return true;
    if (isWall(map[my][mx])) return true;
  }
  return false;
}

export function depthCompare(perpDist, spriteDist) {
  return spriteDist > perpDist;
}