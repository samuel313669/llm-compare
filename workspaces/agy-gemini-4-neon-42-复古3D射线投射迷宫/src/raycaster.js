(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  const Raycaster = (Game.Raycaster = {
    width: 480,
    height: 300,
    zBuffer: null,
    lastColumns: null,
    ceilingLut: null,
    floorLut: null,

    init(width, height) {
      this.width = width || Game.Config.RENDER_W;
      this.height = height || Game.Config.RENDER_H;
      this.zBuffer = new Float32Array(this.width);
      this.lastColumns = new Array(this.width);
      for (let x = 0; x < this.width; x++) {
        this.lastColumns[x] = { perpDist: 0, lineHeight: 0, side: 0, tile: 0, shade: 1 };
      }
      this._buildBackgroundLuts();
    },

    _buildBackgroundLuts() {
      const h = this.height;
      const halfH = h >> 1;
      const cfg = Game.Config;
      this.ceilingLut = new Uint32Array(halfH + 1);
      this.floorLut = new Uint32Array(halfH + 1);

      for (let dy = 0; dy <= halfH; dy++) {
        // t = 0 at horizon, 1 at top/bottom screen edge
        const t = halfH > 0 ? dy / halfH : 1;
        // Perspective-like curve: darker near horizon (distance fog), brighter near viewer
        const shade = Math.pow(t, 1.35);

        const cr = (cfg.CEILING_FAR[0] + (cfg.CEILING_NEAR[0] - cfg.CEILING_FAR[0]) * shade) | 0;
        const cg = (cfg.CEILING_FAR[1] + (cfg.CEILING_NEAR[1] - cfg.CEILING_FAR[1]) * shade) | 0;
        const cb = (cfg.CEILING_FAR[2] + (cfg.CEILING_NEAR[2] - cfg.CEILING_FAR[2]) * shade) | 0;
        this.ceilingLut[dy] = Game.packColor(cr, cg, cb, 255);

        const fr = (cfg.FLOOR_FAR[0] + (cfg.FLOOR_NEAR[0] - cfg.FLOOR_FAR[0]) * shade) | 0;
        const fg = (cfg.FLOOR_FAR[1] + (cfg.FLOOR_NEAR[1] - cfg.FLOOR_FAR[1]) * shade) | 0;
        const fb = (cfg.FLOOR_FAR[2] + (cfg.FLOOR_NEAR[2] - cfg.FLOOR_FAR[2]) * shade) | 0;
        this.floorLut[dy] = Game.packColor(fr, fg, fb, 255);
      }
    },

    /**
     * Cast a single DDA ray from (px, py) along direction (rayDirX, rayDirY).
     * Useful for minimap FOV cone, line-of-sight checks, and hitscan weapon wall blocking.
     * Note: rayDir does not need to be unit length, but if normalized then `dist` is exact Euclidean distance.
     */
    castRay(px, py, rayDirX, rayDirY, map, maxSteps) {
      const limit = maxSteps || 64;
      let mapX = Math.floor(px);
      let mapY = Math.floor(py);

      const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
      const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

      let stepX = 0;
      let stepY = 0;
      let sideDistX = 0;
      let sideDistY = 0;

      if (rayDirX < 0) {
        stepX = -1;
        sideDistX = (px - mapX) * deltaDistX;
      } else {
        stepX = 1;
        sideDistX = (mapX + 1.0 - px) * deltaDistX;
      }

      if (rayDirY < 0) {
        stepY = -1;
        sideDistY = (py - mapY) * deltaDistY;
      } else {
        stepY = 1;
        sideDistY = (mapY + 1.0 - py) * deltaDistY;
      }

      let hit = false;
      let side = 0;
      let tile = 0;
      let steps = 0;

      while (!hit && steps < limit) {
        if (sideDistX < sideDistY) {
          sideDistX += deltaDistX;
          mapX += stepX;
          side = 0;
        } else {
          sideDistY += deltaDistY;
          mapY += stepY;
          side = 1;
        }
        steps++;
        tile = map.getTile(mapX, mapY);
        if (tile > 0) {
          hit = true;
        }
      }

      const dist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
      const clampedDist = dist < 0.0001 ? 0.0001 : dist;
      return {
        hit,
        side,
        tile,
        mapX,
        mapY,
        dist: clampedDist,
        hitX: px + rayDirX * clampedDist,
        hitY: py + rayDirY * clampedDist
      };
    },

    /**
     * Check whether there is unobstructed line of sight between (x0, y0) and (x1, y1).
     */
    hasLineOfSight(x0, y0, x1, y1, map) {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const targetDist = Math.hypot(dx, dy);
      if (targetDist < 0.001) return true;
      const res = this.castRay(x0, y0, dx / targetDist, dy / targetDist, map, 64);
      return res.dist >= targetDist - 0.05;
    },

    /**
     * Render ceiling, floor, and textured DDA walls with perpendicular distance projection
     * (no fish-eye distortion), directional lighting, distance fog, and Z-Buffer output.
     */
    renderScene(buf32, camera, map, textures, options) {
      const w = this.width;
      const h = this.height;
      const halfH = h >> 1;
      const cfg = Game.Config;
      const texSize = textures.TEX_SIZE || cfg.TEX_SIZE;
      const texMask = texSize - 1;
      const zBuffer = this.zBuffer;
      const cols = this.lastColumns;

      const opts = options || {};
      const muzzleFlash = opts.muzzleFlash || 0;
      const bobPx = (opts.bobOffset || 0) | 0;
      const horizonY = Game.clamp(halfH + bobPx, 40, h - 40);

      const fogR = cfg.FOG_COLOR[0];
      const fogG = cfg.FOG_COLOR[1];
      const fogB = cfg.FOG_COLOR[2];
      const fogMaxDist = cfg.FOG_MAX_DIST;
      const isLE = Game.IS_LITTLE_ENDIAN;

      // 1. Render distinct ceiling & floor horizontal rows with perspective depth gradient
      const ceilLut = this.ceilingLut;
      const floorLut = this.floorLut;
      for (let y = 0; y < horizonY; y++) {
        const dy = horizonY - y;
        const lutIdx = dy > halfH ? halfH : dy;
        let col32 = ceilLut[lutIdx];
        if (muzzleFlash > 0.01 && dy > 24) {
          const boost = (muzzleFlash * 22 * (dy / halfH)) | 0;
          col32 = this._addLight(col32, boost, boost, (boost * 0.6) | 0, isLE);
        }
        const rowOffset = y * w;
        buf32.fill(col32, rowOffset, rowOffset + w);
      }

      for (let y = horizonY; y < h; y++) {
        const dy = y - horizonY;
        const lutIdx = dy > halfH ? halfH : dy;
        let col32 = floorLut[lutIdx];
        // Subtle horizontal floor tile bands for extra motion sensation
        const band = ((dy >> 3) & 1) === 0 ? 4 : 0;
        if (band || muzzleFlash > 0.01) {
          const boost = band + (muzzleFlash > 0.01 ? ((muzzleFlash * 32 * (dy / halfH)) | 0) : 0);
          col32 = this._addLight(col32, boost, (boost * 0.9) | 0, (boost * 0.65) | 0, isLE);
        }
        const rowOffset = y * w;
        buf32.fill(col32, rowOffset, rowOffset + w);
      }

      // 2. Classic DDA Raycasting per vertical screen column
      const posX = camera.x;
      const posY = camera.y;
      const dirX = camera.dirX;
      const dirY = camera.dirY;
      const planeX = camera.planeX;
      const planeY = camera.planeY;
      const walls = textures.walls;
      const fallbackWall = walls[1];

      for (let x = 0; x < w; x++) {
        // Camera-space x coordinate in [-1, 1]
        const cameraX = (2 * x) / w - 1;
        const rayDirX = dirX + planeX * cameraX;
        const rayDirY = dirY + planeY * cameraX;

        let mapX = Math.floor(posX);
        let mapY = Math.floor(posY);

        const deltaDistX = rayDirX === 0 ? 1e30 : Math.abs(1 / rayDirX);
        const deltaDistY = rayDirY === 0 ? 1e30 : Math.abs(1 / rayDirY);

        let stepX = 0;
        let stepY = 0;
        let sideDistX = 0;
        let sideDistY = 0;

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
        let side = 0;
        let tile = 1;
        let guard = 0;

        while (!hit && guard < 64) {
          if (sideDistX < sideDistY) {
            sideDistX += deltaDistX;
            mapX += stepX;
            side = 0;
          } else {
            sideDistY += deltaDistY;
            mapY += stepY;
            side = 1;
          }
          guard++;
          tile = map.getTile(mapX, mapY);
          if (tile > 0) {
            hit = true;
          }
        }

        // Perpendicular distance to camera plane (eliminates fish-eye distortion!)
        let perpWallDist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
        if (perpWallDist < 0.05) perpWallDist = 0.05;

        zBuffer[x] = perpWallDist;

        // Vertical wall strip height & screen bounds
        const lineHeight = Math.floor(h / perpWallDist);
        let drawStart = Math.floor(-lineHeight / 2 + horizonY);
        let drawEnd = Math.floor(lineHeight / 2 + horizonY);
        if (drawStart < 0) drawStart = 0;
        if (drawEnd >= h) drawEnd = h - 1;

        // Exact texture U coordinate on hit wall face
        let wallX;
        if (side === 0) {
          wallX = posY + perpWallDist * rayDirY;
        } else {
          wallX = posX + perpWallDist * rayDirX;
        }
        wallX -= Math.floor(wallX);

        let texX = Math.floor(wallX * texSize);
        if (side === 0 && rayDirX < 0) texX = texSize - texX - 1;
        if (side === 1 && rayDirY > 0) texX = texSize - texX - 1;
        texX &= texMask;

        // Directional shading (X-facing vs Y-facing faces) + distance fog
        const sideShade = side === 1 ? cfg.SIDE_SHADE_Y : cfg.SIDE_SHADE_X;
        let fogFactor = perpWallDist / fogMaxDist;
        if (fogFactor > 0.92) fogFactor = 0.92;
        if (fogFactor < 0) fogFactor = 0;

        // Dynamic warm illumination boost during muzzle flash (stronger at close range)
        let flashBoost = 0;
        if (muzzleFlash > 0.01) {
          const distAtten = 1 / (1 + perpWallDist * 0.45);
          flashBoost = muzzleFlash * 0.55 * distAtten;
        }

        // Exit wall (tile 5) gets subtle self-illumination so it glows in the dark dungeon
        const isExitWall = tile === 5;
        if (isExitWall) {
          fogFactor *= 0.55;
        }

        const invFog = 1 - fogFactor;
        const lightMul = sideShade * (1 + flashBoost);
        const fogTermR = fogR * fogFactor;
        const fogTermG = fogG * fogFactor;
        const fogTermB = fogB * fogFactor;

        // Save per-column telemetry for automated verification
        const colInfo = cols[x];
        colInfo.perpDist = perpWallDist;
        colInfo.lineHeight = lineHeight;
        colInfo.side = side;
        colInfo.tile = tile;
        colInfo.shade = lightMul * invFog;

        const tex = walls[tile] || fallbackWall;
        const rgba = tex.rgba;
        const step = texSize / lineHeight;
        let texPos = (drawStart - horizonY + lineHeight / 2) * step;

        let pixelIdx = drawStart * w + x;
        for (let y = drawStart; y <= drawEnd; y++) {
          const texY = Math.floor(texPos) & texMask;
          texPos += step;

          const tIdx = (texY * texSize + texX) << 2;
          let r = rgba[tIdx] * lightMul * invFog + fogTermR;
          let g = rgba[tIdx + 1] * lightMul * invFog + fogTermG;
          let b = rgba[tIdx + 2] * lightMul * invFog + fogTermB;

          if (flashBoost > 0) {
            r += flashBoost * 42;
            g += flashBoost * 24;
            b += flashBoost * 8;
          }

          const ri = r > 255 ? 255 : r < 0 ? 0 : r | 0;
          const gi = g > 255 ? 255 : g < 0 ? 0 : g | 0;
          const bi = b > 255 ? 255 : b < 0 ? 0 : b | 0;

          if (isLE) {
            buf32[pixelIdx] = (255 << 24) | (bi << 16) | (gi << 8) | ri;
          } else {
            buf32[pixelIdx] = (ri << 24) | (gi << 16) | (bi << 8) | 255;
          }
          pixelIdx += w;
        }
      }
    },

    _addLight(col32, dr, dg, db, isLE) {
      let r, g, b;
      if (isLE) {
        r = (col32 & 255) + dr;
        g = ((col32 >>> 8) & 255) + dg;
        b = ((col32 >>> 16) & 255) + db;
      } else {
        r = ((col32 >>> 24) & 255) + dr;
        g = ((col32 >>> 16) & 255) + dg;
        b = ((col32 >>> 8) & 255) + db;
      }
      if (r > 255) r = 255;
      if (g > 255) g = 255;
      if (b > 255) b = 255;
      if (isLE) {
        return (255 << 24) | (b << 16) | (g << 8) | r;
      }
      return (r << 24) | (g << 16) | (b << 8) | 255;
    }
  });
})(window);
