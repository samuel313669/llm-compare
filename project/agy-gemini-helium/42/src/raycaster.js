// Pure DDA Raycasting Engine: floor/ceiling casting, textured walls,
// directional shading, atmospheric distance fog, dynamic flash, and 1D Z-Buffer.
G.Raycaster = (function () {
  const {
    RENDER_W,
    RENDER_H,
    TEX_SIZE,
    TEX_MASK,
    FOG_R,
    FOG_G,
    FOG_B,
    FOG_START,
    FOG_END,
    SIDE_SHADE,
  } = G.CONST;

  const packRGBA = G.packRGBA;
  const unpackR = G.unpackR;
  const unpackG = G.unpackG;
  const unpackB = G.unpackB;

  const FOG_RANGE = FOG_END - FOG_START;

  // Reusable per-frame buffers (zero GC pressure at 60 FPS)
  let offCanvas = null;
  let offCtx = null;
  let imgData = null;
  let pixelBuf = null;
  let zBuffer = new Float32Array(RENDER_W);
  let lastViewH = 0;

  function ensureBuffers(viewH) {
    if (!offCanvas || lastViewH !== viewH) {
      offCanvas = document.createElement('canvas');
      offCanvas.width = RENDER_W;
      offCanvas.height = viewH;
      offCtx = offCanvas.getContext('2d', { alpha: false });
      offCtx.imageSmoothingEnabled = false;
      imgData = offCtx.createImageData(RENDER_W, viewH);
      pixelBuf = new Uint32Array(imgData.data.buffer);
      lastViewH = viewH;
    }
    if (zBuffer.length !== RENDER_W) {
      zBuffer = new Float32Array(RENDER_W);
    }
  }

  // Blend unpacked RGB with distance fog + optional shade & dynamic muzzle/exit lighting.
  function shadePixel(color, dist, shade, flashBoost, greenGlow) {
    let fogT = (dist - FOG_START) / FOG_RANGE;
    if (fogT < 0) fogT = 0;
    else if (fogT > 1) fogT = 1;
    // Quadratic falloff keeps close/mid walls crisp while deepening far halls
    fogT = fogT * fogT * 0.96;
    if (flashBoost > 0) {
      fogT *= Math.max(0.18, 1 - flashBoost * 0.72);
    }

    let r = unpackR(color) * shade;
    let g = unpackG(color) * shade;
    let b = unpackB(color) * shade;

    if (flashBoost > 0) {
      const add = flashBoost * 42;
      r += add * 1.15;
      g += add * 0.85;
      b += add * 0.45;
    }

    if (greenGlow > 0) {
      r += greenGlow * 8;
      g += greenGlow * 55;
      b += greenGlow * 36;
    }

    const inv = 1 - fogT;
    r = r * inv + FOG_R * fogT;
    g = g * inv + FOG_G * fogT;
    b = b * inv + FOG_B * fogT;

    if (r > 255) r = 255;
    else if (r < 0) r = 0;
    if (g > 255) g = 255;
    else if (g < 0) g = 0;
    if (b > 255) b = 255;
    else if (b < 0) b = 0;

    return packRGBA(r | 0, g | 0, b | 0, 255);
  }

  /**
   * Pure DDA grid ray cast.
   * Returns perpendicular wall distance (`perpWallDist`) projected onto the camera plane
   * (zero fisheye distortion when rayDir = dir + plane * cameraX).
   */
  function castWallRay(grid, posX, posY, rayDirX, rayDirY, maxSteps = 64) {
    const h = grid.length;
    const w = grid[0].length;
    let mapX = Math.floor(posX);
    let mapY = Math.floor(posY);

    const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
    const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

    let stepX, stepY, sideDistX, sideDistY;
    if (rayDirX < 0) {
      stepX = -1;
      sideDistX = (posX - mapX) * deltaDistX;
    } else {
      stepX = 1;
      sideDistX = (mapX + 1.0 - posX) * deltaDistX;
    }
    if (rayDirY < 0) {
      stepY = -1;
      sideDistY = (posY - mapY) * deltaDistY;
    } else {
      stepY = 1;
      sideDistY = (mapY + 1.0 - posY) * deltaDistY;
    }

    let hit = false;
    let side = 0; // 0 = hit X-side (vertical grid line, E/W facing? Actually X-boundary -> normal along X)
    let wallType = 0;
    let steps = 0;

    while (!hit && steps < maxSteps) {
      steps++;
      if (sideDistX < sideDistY) {
        sideDistX += deltaDistX;
        mapX += stepX;
        side = 0;
      } else {
        sideDistY += deltaDistY;
        mapY += stepY;
        side = 1;
      }
      if (mapX < 0 || mapY < 0 || mapX >= w || mapY >= h) {
        wallType = 1;
        hit = true;
        break;
      }
      const tile = grid[mapY][mapX];
      if (tile > 0) {
        wallType = tile;
        hit = true;
      }
    }

    // Perpendicular distance along camera direction (NOT Euclidean ray length -> no fisheye!)
    let perpWallDist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
    if (perpWallDist < 0.001) perpWallDist = 0.001;

    let wallX =
      side === 0 ? posY + perpWallDist * rayDirY : posX + perpWallDist * rayDirX;
    wallX -= Math.floor(wallX);

    return { hit, side, mapX, mapY, wallType, perpWallDist, wallX, stepX, stepY, steps };
  }

  /**
   * Line-of-sight check between two world points using DDA ray stepping.
   */
  function hasLineOfSight(grid, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.0001) return true;
    const res = castWallRay(grid, x1, y1, dx / dist, dy / dist, 48);
    return res.perpWallDist >= dist - 0.05;
  }

  /**
   * Renders textured floor & ceiling, textured walls, optional sprite hook,
   * and blits cleanly onto targetCtx.
   */
  function renderScene(targetCtx, viewH, map, cam, textures, options) {
    ensureBuffers(viewH);
    const time = (options && options.time) || 0;
    const flashBoost = (options && options.flashBoost) || 0;
    const bobOffset = (options && options.bobOffset) || 0;
    const horizon = Math.floor(viewH * 0.5 + bobOffset);
    const grid = map.grid;
    const floorTex = textures.floor;
    const ceilTex = textures.ceiling;
    const wallTextures = textures.walls;

    const posX = cam.x;
    const posY = cam.y;
    const dirX = cam.dirX;
    const dirY = cam.dirY;
    const planeX = cam.planeX;
    const planeY = cam.planeY;

    // 1. Floor & Ceiling casting (horizontal scanlines, exact perspective depth)
    const rayDirX0 = dirX - planeX;
    const rayDirY0 = dirY - planeY;
    const rayDirX1 = dirX + planeX;
    const rayDirY1 = dirY + planeY;
    const posZ = 0.5 * viewH;
    const stepBaseX = (rayDirX1 - rayDirX0) / RENDER_W;
    const stepBaseY = (rayDirY1 - rayDirY0) / RENDER_W;

    const exitX = map.exitZone ? map.exitZone.x : -999;
    const exitY = map.exitZone ? map.exitZone.y : -999;
    const exitPulse = 0.65 + 0.35 * Math.sin(time * 4.5);

    for (let y = 0; y < viewH; y++) {
      const isFloor = y >= horizon;
      const p = isFloor ? y - horizon : horizon - y;
      const rowOffset = y * RENDER_W;

      if (p === 0) {
        const fogPixel = packRGBA(FOG_R, FOG_G, FOG_B, 255);
        pixelBuf.fill(fogPixel, rowOffset, rowOffset + RENDER_W);
        continue;
      }

      const rowDist = posZ / p;
      // Early out pure fog band near horizon for speed & silky fade
      if (rowDist > FOG_END * 1.15 && flashBoost <= 0.02) {
        const fogPixel = packRGBA(FOG_R, FOG_G, FOG_B, 255);
        pixelBuf.fill(fogPixel, rowOffset, rowOffset + RENDER_W);
        continue;
      }

      let fogT = (rowDist - FOG_START) / FOG_RANGE;
      if (fogT < 0) fogT = 0;
      else if (fogT > 1) fogT = 1;
      fogT = fogT * fogT * 0.96;
      if (flashBoost > 0) {
        fogT *= Math.max(0.2, 1 - flashBoost * 0.68);
      }
      const invFog = 1 - fogT;
      const fR = FOG_R * fogT;
      const fG = FOG_G * fogT;
      const fB = FOG_B * fogT;
      const baseShade = isFloor ? 0.9 : 0.72;
      const addR = flashBoost > 0 ? flashBoost * 26 : 0;
      const addG = flashBoost > 0 ? flashBoost * 20 : 0;
      const addB = flashBoost > 0 ? flashBoost * 10 : 0;

      const floorStepX = rowDist * stepBaseX;
      const floorStepY = rowDist * stepBaseY;
      let floorX = posX + rowDist * rayDirX0;
      let floorY = posY + rowDist * rayDirY0;
      const tex = isFloor ? floorTex : ceilTex;

      for (let x = 0; x < RENDER_W; x++) {
        const tx = (Math.floor(floorX * TEX_SIZE)) & TEX_MASK;
        const ty = (Math.floor(floorY * TEX_SIZE)) & TEX_MASK;
        const c = tex[(ty << 6) + tx];

        let r = unpackR(c) * baseShade + addR;
        let g = unpackG(c) * baseShade + addG;
        let b = unpackB(c) * baseShade + addB;

        // Subtle emerald reflection on floor tiles right in front of the Exit Gate
        if (isFloor) {
          const edx = floorX - exitX;
          const edy = floorY - exitY;
          const ed2 = edx * edx + edy * edy;
          if (ed2 < 2.1) {
            const glow = (1 - ed2 / 2.1) * 0.95 * exitPulse;
            r += glow * 10;
            g += glow * 72;
            b += glow * 48;
            // Crisp painted floor beacon ring on exit pad
            if (ed2 > 0.22 && ed2 < 0.34) {
              g += 95 * exitPulse;
              b += 58 * exitPulse;
            }
          }
        }

        let outR = (r * invFog + fR) | 0;
        let outG = (g * invFog + fG) | 0;
        let outB = (b * invFog + fB) | 0;
        if (outR > 255) outR = 255;
        if (outG > 255) outG = 255;
        if (outB > 255) outB = 255;

        pixelBuf[rowOffset + x] = packRGBA(outR, outG, outB, 255);
        floorX += floorStepX;
        floorY += floorStepY;
      }
    }

    // 2. Vertical wall columns via DDA + Z-Buffer capture
    for (let x = 0; x < RENDER_W; x++) {
      const cameraX = (2 * x) / RENDER_W - 1;
      const rayDirX = dirX + planeX * cameraX;
      const rayDirY = dirY + planeY * cameraX;

      const hit = castWallRay(grid, posX, posY, rayDirX, rayDirY);
      const dist = hit.perpWallDist;
      zBuffer[x] = dist;

      const lineHeight = Math.floor(viewH / dist);
      let drawStart = Math.floor(-lineHeight / 2 + horizon);
      let drawEnd = Math.floor(lineHeight / 2 + horizon);
      if (drawStart < 0) drawStart = 0;
      if (drawEnd >= viewH) drawEnd = viewH - 1;

      let texX = Math.floor(hit.wallX * TEX_SIZE);
      if (hit.side === 0 && rayDirX < 0) texX = TEX_SIZE - texX - 1;
      if (hit.side === 1 && rayDirY > 0) texX = TEX_SIZE - texX - 1;
      texX &= TEX_MASK;

      const tex = wallTextures[hit.wallType] || wallTextures[1];
      const step = TEX_SIZE / (lineHeight || 1);
      let texPos = (drawStart - horizon + lineHeight / 2) * step;

      // Distinct directional shading: E/W (side===1) vs N/S (side===0)
      let shade = hit.side === 1 ? SIDE_SHADE : 1.0;
      let greenGlow = 0;
      if (hit.wallType === 5) {
        // Pulsing Exit Gate self-illumination (ignores heavy darkening)
        shade = (hit.side === 1 ? 0.92 : 1.08) + 0.22 * exitPulse;
        greenGlow = 0.22 + 0.28 * exitPulse;
      }

      for (let y = drawStart; y <= drawEnd; y++) {
        const texY = Math.floor(texPos) & TEX_MASK;
        texPos += step;
        const c = tex[(texY << 6) + texX];
        pixelBuf[y * RENDER_W + x] = shadePixel(
          c,
          hit.wallType === 5 ? dist * 0.52 : dist,
          shade,
          flashBoost,
          greenGlow
        );
      }
    }

    // 3. Optional billboard sprite rendering pass (Stage 3 hooks here, clipped by zBuffer!)
    if (options && typeof options.renderSprites === 'function') {
      options.renderSprites(pixelBuf, zBuffer, RENDER_W, viewH, horizon, cam, time, flashBoost);
    }

    offCtx.putImageData(imgData, 0, 0);
    targetCtx.drawImage(offCanvas, 0, 0);

    return zBuffer;
  }

  return {
    castWallRay,
    hasLineOfSight,
    renderScene,
    getZBuffer: () => zBuffer,
  };
})();
