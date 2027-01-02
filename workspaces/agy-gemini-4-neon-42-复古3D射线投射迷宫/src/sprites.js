(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  function isDeadCorpse(sp) {
    if (
      sp.isDead ||
      sp.dead ||
      sp.state === 'dead' ||
      sp.alive === false ||
      sp.kind === 'corpse'
    ) {
      return true;
    }
    if (typeof sp.spriteKey === 'string' && sp.spriteKey.indexOf('_dead') !== -1) {
      return true;
    }
    return false;
  }

  const Sprites = (Game.Sprites = {
    lastDrawnStats: {},

    /**
     * Render billboard sprites into the 32-bit framebuffer using far-to-near
     * painter's sorting, exact inverse camera-matrix projection, floor-aligned
     * scaling, distance fog + muzzle flash shading, and strict per-column
     * Z-Buffer occlusion against raycasted walls.
     */
    render(buf32, zBuffer, camera, spriteList, textures, options) {
      const stats = {};
      this.lastDrawnStats = stats;

      if (
        !spriteList ||
        spriteList.length === 0 ||
        !buf32 ||
        !zBuffer ||
        !camera ||
        !textures ||
        !textures.sprites
      ) {
        return;
      }

      const cfg = Game.Config;
      const w = cfg.RENDER_W;
      const h = cfg.RENDER_H;
      const halfH = h >> 1;

      const opts = options || {};
      const bobPx = (opts.bobOffset || 0) | 0;
      const muzzleFlash = opts.muzzleFlash || 0;
      const horizonY = Game.clamp(halfH + bobPx, 40, h - 40);

      const fogR = cfg.FOG_COLOR[0];
      const fogG = cfg.FOG_COLOR[1];
      const fogB = cfg.FOG_COLOR[2];
      const fogMaxDist = cfg.FOG_MAX_DIST;
      const isLE = Game.IS_LITTLE_ENDIAN;

      const camX = camera.x;
      const camY = camera.y;
      const dirX = camera.dirX;
      const dirY = camera.dirY;
      const planeX = camera.planeX;
      const planeY = camera.planeY;

      // Step 2 (precomputed): Inverse Camera Matrix determinant
      const det = planeX * dirY - dirX * planeY;
      if (Math.abs(det) < 1e-8) {
        return;
      }
      const invDet = 1.0 / det;

      // Step 1: Painter's Algorithm — shallow far-to-near depth sort
      const ordered = [];
      for (let i = 0; i < spriteList.length; i++) {
        const sp = spriteList[i];
        if (!sp) continue;
        const dx = sp.x - camX;
        const dy = sp.y - camY;
        ordered.push({
          sp: sp,
          index: i,
          distSq: dx * dx + dy * dy,
          corpse: isDeadCorpse(sp)
        });
      }

      ordered.sort(function (a, b) {
        const diff = b.distSq - a.distSq;
        if (Math.abs(diff) > 1e-6) {
          return diff;
        }
        if (a.corpse !== b.corpse) {
          return a.corpse ? -1 : 1;
        }
        return diff;
      });

      const spriteMap = textures.sprites;
      const halfW = w * 0.5;

      // Step 3: Per-Sprite Billboard Rasterization with STRICT Z-Buffer Occlusion
      for (let i = 0; i < ordered.length; i++) {
        const item = ordered[i];
        const sp = item.sp;
        const tex = spriteMap[sp.spriteKey];
        if (!tex) continue;

        const spId = sp.id !== undefined && sp.id !== null ? sp.id : 'sprite_' + item.index;
        const texW = tex.width || 64;
        const texH = tex.height || 64;
        const rgba = tex.rgba;

        const relX = sp.x - camX;
        const relY = sp.y - camY;

        const transformX = invDet * (dirY * relX - dirX * relY);
        const transformY = invDet * (-planeY * relX + planeX * relY);

        // Near-plane clip (behind camera or too close)
        if (transformY <= 0.18) {
          stats[spId] = {
            id: spId,
            kind: sp.kind || '',
            spriteKey: sp.spriteKey,
            transformY: transformY,
            screenX: 0,
            drawStartX: 0,
            drawEndX: -1,
            drawnPixels: 0,
            visibleColumns: 0,
            occludedColumns: 0,
            clippedOut: true
          };
          continue;
        }

        // Screen X center
        const spriteScreenX = Math.floor(halfW * (1 + transformX / transformY));

        // Floor-aligned projection
        const scale = typeof sp.scale === 'number' && sp.scale > 0 ? sp.scale : 1.0;
        const fullWallHalf = (h / transformY) * 0.5;
        const spriteHeight = Math.max(1, Math.floor((h / transformY) * scale));
        const spriteWidth = spriteHeight;
        const vShiftPx = Math.floor((sp.vShift || 0) / transformY);

        const rawEndY = Math.floor(horizonY + fullWallHalf) + vShiftPx;
        const rawStartY = rawEndY - spriteHeight;
        const drawStartY = rawStartY < 0 ? 0 : rawStartY;
        const drawEndY = rawEndY >= h ? h - 1 : rawEndY;

        const rawStartX = Math.floor(spriteScreenX - spriteWidth / 2);
        const rawEndX = rawStartX + spriteWidth - 1;
        const drawStartX = rawStartX < 0 ? 0 : rawStartX;
        const drawEndX = rawEndX >= w ? w - 1 : rawEndX;

        if (drawStartX > drawEndX || drawStartY > drawEndY) {
          stats[spId] = {
            id: spId,
            kind: sp.kind || '',
            spriteKey: sp.spriteKey,
            transformY: transformY,
            screenX: spriteScreenX,
            drawStartX: drawStartX,
            drawEndX: drawEndX,
            drawnPixels: 0,
            visibleColumns: 0,
            occludedColumns: 0,
            clippedOut: true
          };
          continue;
        }

        // Fog & Muzzle Flash shading (matches Raycaster atmospheric depth)
        let fogFactor = transformY / fogMaxDist;
        if (fogFactor > 0.92) fogFactor = 0.92;
        if (fogFactor < 0) fogFactor = 0;
        if (sp.glow) {
          fogFactor *= 0.30;
        }

        const invFog = 1 - fogFactor;
        const flashBoost =
          muzzleFlash > 0.01 ? (muzzleFlash * 0.6) / (1 + transformY * 0.45) : 0;
        const lightMul = 1 + flashBoost;
        const shadeMul = lightMul * invFog;

        const fogTermR = fogR * fogFactor;
        const fogTermG = fogG * fogFactor;
        const fogTermB = fogB * fogFactor;
        const addR = fogTermR + flashBoost * 42;
        const addG = fogTermG + flashBoost * 24;
        const addB = fogTermB + flashBoost * 8;

        // Per-column Z-Buffer check & vertical strip rasterization
        let drawnPixels = 0;
        let visibleColumns = 0;
        let occludedColumns = 0;

        for (let stripe = drawStartX; stripe <= drawEndX; stripe++) {
          // STRICT Z-BUFFER OCCLUSION CHECK against raycasted wall distance
          if (transformY >= zBuffer[stripe]) {
            occludedColumns++;
            continue;
          }

          visibleColumns++;

          const texX = Math.floor(((stripe - rawStartX) * texW) / spriteWidth);
          if (texX < 0 || texX >= texW) continue;

          let pixelIdx = drawStartY * w + stripe;
          for (let y = drawStartY; y <= drawEndY; y++, pixelIdx += w) {
            const texY = Math.floor(((y - rawStartY) * texH) / spriteHeight);
            if (texY < 0 || texY >= texH) continue;

            const tIdx = (texY * texW + texX) << 2;
            if (rgba[tIdx + 3] < 128) continue;

            const r = rgba[tIdx] * shadeMul + addR;
            const g = rgba[tIdx + 1] * shadeMul + addG;
            const b = rgba[tIdx + 2] * shadeMul + addB;

            const ri = r > 255 ? 255 : r < 0 ? 0 : r | 0;
            const gi = g > 255 ? 255 : g < 0 ? 0 : g | 0;
            const bi = b > 255 ? 255 : b < 0 ? 0 : b | 0;

            if (isLE) {
              buf32[pixelIdx] = (255 << 24) | (bi << 16) | (gi << 8) | ri;
            } else {
              buf32[pixelIdx] = (ri << 24) | (gi << 16) | (bi << 8) | 255;
            }
            drawnPixels++;
          }
        }

        stats[spId] = {
          id: spId,
          kind: sp.kind || '',
          spriteKey: sp.spriteKey,
          transformY: transformY,
          screenX: spriteScreenX,
          drawStartX: drawStartX,
          drawEndX: drawEndX,
          drawnPixels: drawnPixels,
          visibleColumns: visibleColumns,
          occludedColumns: occludedColumns,
          clippedOut: false
        };
      }
    }
  });
})(window);
