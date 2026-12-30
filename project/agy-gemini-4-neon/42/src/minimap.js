(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  function pad2(n) {
    const v = Math.max(0, Math.floor(n));
    return v < 10 ? '0' + v : String(v);
  }

  const Minimap = (Game.Minimap = {
    visible: true,
    cellSize: 8,
    margin: 14,
    headerH: 18,
    pad: 8,
    fovRayCount: 36,
    fovMaxRange: 8.5,

    // Reusable flat buffer [x0, y0, x1, y1, ...] for FOV cone vertices (zero per-frame GC)
    _rayPts: new Float32Array(72),

    toggle() {
      this.visible = !this.visible;
      return this.visible;
    },

    getBounds(displayW, displayH, map) {
      const cfg = Game.Config || {};
      const dw = displayW || cfg.DISPLAY_W || 960;
      const dh = displayH || cfg.DISPLAY_H || 600;
      const m = map || Game.Map;
      const cols = (m && m.WIDTH) || 20;
      const rows = (m && m.HEIGHT) || 20;
      const cellSize = this.cellSize;
      const mapW = cols * cellSize;
      const mapH = rows * cellSize;
      const width = mapW + this.pad * 2;
      const height = this.headerH + mapH + this.pad * 2;
      const x = Math.round(dw - width - this.margin);
      const y = Math.round(Math.min(this.margin, Math.max(0, dh - height)));
      const mapX = x + this.pad;
      const mapY = y + this.headerH + this.pad;

      return {
        x: x,
        y: y,
        width: width,
        height: height,
        mapX: mapX,
        mapY: mapY,
        mapW: mapW,
        mapH: mapH,
        cellSize: cellSize
      };
    },

    render(ctx, map, player, entities, pickups, time) {
      if (!this.visible || !ctx || !map || !player) return;

      const t =
        typeof time === 'number' && isFinite(time)
          ? time
          : typeof performance !== 'undefined'
            ? performance.now() * 0.001
            : 0;

      const displayW = (ctx.canvas && ctx.canvas.width) || (Game.Config && Game.Config.DISPLAY_W) || 960;
      const displayH = (ctx.canvas && ctx.canvas.height) || (Game.Config && Game.Config.DISPLAY_H) || 600;
      const b = this.getBounds(displayW, displayH, map);
      const cs = b.cellSize;
      const cols = map.WIDTH || 20;
      const rows = map.HEIGHT || 20;

      ctx.save();

      // ---------------------------------------------------------------------
      // 1. Translucent Retro Radar Frame & Header Bar
      // ---------------------------------------------------------------------
      ctx.fillStyle = 'rgba(7, 10, 16, 0.72)';
      ctx.fillRect(b.x, b.y, b.width, b.height);

      // Subtle dark-slate header backing
      ctx.fillStyle = 'rgba(16, 22, 34, 0.84)';
      ctx.fillRect(b.x + 2, b.y + 2, b.width - 4, this.headerH);

      // Header separator rule
      ctx.fillStyle = 'rgba(110, 126, 152, 0.45)';
      ctx.fillRect(b.x + 2, b.y + 2 + this.headerH, b.width - 4, 1);

      // Crisp 2px outer steel border
      ctx.strokeStyle = 'rgba(110, 126, 152, 0.85)';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x + 1, b.y + 1, b.width - 2, b.height - 2);

      // Inner dark hairline
      ctx.strokeStyle = 'rgba(20, 26, 38, 0.9)';
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x + 2.5, b.y + 2.5, b.width - 5, b.height - 5);

      // Subtle steel corner bracket highlights
      ctx.fillStyle = 'rgba(176, 198, 228, 0.72)';
      ctx.fillRect(b.x, b.y, 5, 2);
      ctx.fillRect(b.x, b.y, 2, 5);
      ctx.fillRect(b.x + b.width - 5, b.y, 5, 2);
      ctx.fillRect(b.x + b.width - 2, b.y, 2, 5);
      ctx.fillRect(b.x, b.y + b.height - 2, 5, 2);
      ctx.fillRect(b.x, b.y + b.height - 5, 2, 5);
      ctx.fillRect(b.x + b.width - 5, b.y + b.height - 2, 5, 2);
      ctx.fillRect(b.x + b.width - 2, b.y + b.height - 5, 2, 5);

      // Header text ("RADAR [M]" on left, live coordinates + pulsing status dot on right)
      const headerMidY = b.y + 2 + this.headerH * 0.5 + 0.5;
      ctx.font = 'bold 11px Consolas, "Courier New", monospace';
      ctx.textBaseline = 'middle';

      ctx.textAlign = 'left';
      ctx.fillStyle = '#d4e2f7';
      ctx.fillText('RADAR [M]', b.x + 7, headerMidY);

      const ledPulse = 0.5 + 0.5 * Math.sin(t * 4.2);
      const ledX = b.x + b.width - 10;
      const ledY = headerMidY - 0.5;

      // Live grid coordinate readout
      const coordText = pad2(player.x) + ',' + pad2(player.y);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(154, 186, 214, 0.88)';
      ctx.fillText(coordText, ledX - 7, headerMidY);

      // Pulsing green active radar LED
      ctx.beginPath();
      ctx.arc(ledX, ledY, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(45, 230, 139, ' + (0.16 + 0.22 * ledPulse).toFixed(3) + ')';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(ledX, ledY, 2.0, 0, Math.PI * 2);
      ctx.fillStyle = ledPulse > 0.35 ? '#42f59b' : '#25a866';
      ctx.fill();

      // ---------------------------------------------------------------------
      // 2. Map Grid Rendering (Clipped to Map Viewport)
      // ---------------------------------------------------------------------
      ctx.fillStyle = 'rgba(10, 13, 20, 0.55)';
      ctx.fillRect(b.mapX - 1, b.mapY - 1, b.mapW + 2, b.mapH + 2);

      ctx.save();
      ctx.beginPath();
      ctx.rect(b.mapX, b.mapY, b.mapW, b.mapH);
      ctx.clip();

      const wallsTex = Game.Textures && Game.Textures.walls;
      const exitPulse = 0.5 + 0.5 * Math.sin(t * 5.0);
      const exitR = Math.round(45 + (138 - 45) * exitPulse);
      const exitG = Math.round(230 + (255 - 230) * exitPulse);
      const exitB = Math.round(139 + (207 - 139) * exitPulse);
      const exitTileColor = 'rgb(' + exitR + ',' + exitG + ',' + exitB + ')';

      const grid = map.grid;
      for (let gy = 0; gy < rows; gy++) {
        const rowArr = grid && grid[gy];
        const cy = b.mapY + gy * cs;
        for (let gx = 0; gx < cols; gx++) {
          const tile = rowArr ? rowArr[gx] : map.getTile ? map.getTile(gx, gy) : 0;
          const cx = b.mapX + gx * cs;

          if (tile === 0) {
            // Subtle dark translucent walkable floor tile with faint grid hairline
            ctx.fillStyle = 'rgba(22, 26, 36, 0.45)';
            ctx.fillRect(cx, cy, cs, cs);
            ctx.fillStyle = 'rgba(116, 138, 172, 0.08)';
            ctx.fillRect(cx, cy, cs, 1);
            ctx.fillRect(cx, cy, 1, cs);
          } else if (tile === 5) {
            // Special pulsing neon emerald/cyan EXIT door tile
            ctx.globalAlpha = 0.95;
            ctx.fillStyle = exitTileColor;
            ctx.fillRect(cx, cy, cs, cs);
            ctx.globalAlpha = 1.0;

            // Bright crisp top-left gleam & inner core
            ctx.fillStyle = 'rgba(220, 255, 240, 0.65)';
            ctx.fillRect(cx, cy, cs, 1);
            ctx.fillRect(cx, cy, 1, cs);
            ctx.fillStyle = 'rgba(10, 62, 42, 0.45)';
            ctx.fillRect(cx, cy + cs - 1, cs, 1);
            ctx.fillRect(cx + cs - 1, cy, 1, cs);
          } else {
            // Textured wall cell using palette miniColor + tactile bevel highlights
            const wallDef = wallsTex && wallsTex[tile];
            ctx.globalAlpha = 0.88;
            ctx.fillStyle = (wallDef && wallDef.miniColor) || '#777777';
            ctx.fillRect(cx, cy, cs, cs);
            ctx.globalAlpha = 1.0;

            // Subtle 1px top-left pixel highlight & bottom-right shadow
            ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
            ctx.fillRect(cx, cy, cs, 1);
            ctx.fillRect(cx, cy, 1, cs);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.fillRect(cx, cy + cs - 1, cs, 1);
            ctx.fillRect(cx + cs - 1, cy, 1, cs);
          }
        }
      }

      // ---------------------------------------------------------------------
      // 3. Real-Time Raycasted FOV Cone
      // ---------------------------------------------------------------------
      const px = b.mapX + player.x * cs;
      const py = b.mapY + player.y * cs;
      const fovPlane = (Game.Config && Game.Config.FOV_PLANE) || 0.66;
      const dirX = typeof player.dirX === 'number' ? player.dirX : Math.cos(player.angle || 0);
      const dirY = typeof player.dirY === 'number' ? player.dirY : Math.sin(player.angle || 0);
      const planeX = typeof player.planeX === 'number' ? player.planeX : -dirY * fovPlane;
      const planeY = typeof player.planeY === 'number' ? player.planeY : dirX * fovPlane;

      const rayCount = Math.max(2, this.fovRayCount | 0);
      if (this._rayPts.length < rayCount * 2) {
        this._rayPts = new Float32Array(rayCount * 2);
      }
      const rayPts = this._rayPts;
      const maxRange = this.fovMaxRange;
      const castRayFn = Game.Raycaster && Game.Raycaster.castRay;

      for (let i = 0; i < rayCount; i++) {
        const cameraX = (2 * i) / (rayCount - 1) - 1;
        const rdx = dirX + planeX * cameraX;
        const rdy = dirY + planeY * cameraX;
        const rLen = Math.hypot(rdx, rdy) || 1;
        const ux = rdx / rLen;
        const uy = rdy / rLen;

        let d = maxRange;
        if (typeof castRayFn === 'function') {
          const res = castRayFn.call(Game.Raycaster, player.x, player.y, ux, uy, map, 32);
          if (res && res.hit && typeof res.dist === 'number') {
            d = res.dist < maxRange ? res.dist : maxRange;
          }
        }

        const idx = i << 1;
        rayPts[idx] = b.mapX + (player.x + ux * d) * cs;
        rayPts[idx + 1] = b.mapY + (player.y + uy * d) * cs;
      }

      // Fill ray-clipped FOV polygon with smooth radial phosphor gradient
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let i = 0; i < rayCount; i++) {
        const idx = i << 1;
        ctx.lineTo(rayPts[idx], rayPts[idx + 1]);
      }
      ctx.closePath();

      const coneGrad = ctx.createRadialGradient(px, py, 1, px, py, maxRange * cs);
      coneGrad.addColorStop(0, 'rgba(72, 238, 196, 0.34)');
      coneGrad.addColorStop(0.65, 'rgba(72, 238, 196, 0.16)');
      coneGrad.addColorStop(1, 'rgba(72, 238, 196, 0.05)');
      ctx.fillStyle = coneGrad;
      ctx.fill();

      // Subtle stroke along outer left & right FOV boundary rays
      const lastIdx = (rayCount - 1) << 1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(rayPts[0], rayPts[1]);
      ctx.moveTo(px, py);
      ctx.lineTo(rayPts[lastIdx], rayPts[lastIdx + 1]);
      ctx.strokeStyle = 'rgba(110, 255, 220, 0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // ---------------------------------------------------------------------
      // 4. Pulsing Exit Beacon Ring & Label at map.exitPos
      // ---------------------------------------------------------------------
      if (map.exitPos) {
        const exX = b.mapX + map.exitPos.x * cs;
        const exY = b.mapY + map.exitPos.y * cs;
        const ringPulse = 0.5 + 0.5 * Math.sin(t * 4.5);
        const ringR = 4.2 + ringPulse * 2.8;

        // Soft pulsing emerald halo ring
        ctx.beginPath();
        ctx.arc(exX, exY, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(45, 230, 139, ' + (0.85 - ringPulse * 0.4).toFixed(3) + ')';
        ctx.lineWidth = 1.25;
        ctx.stroke();

        // Glowing central diamond marker
        const dr = 3.0;
        ctx.beginPath();
        ctx.moveTo(exX, exY - dr);
        ctx.lineTo(exX + dr, exY);
        ctx.lineTo(exX, exY + dr);
        ctx.lineTo(exX - dr, exY);
        ctx.closePath();
        ctx.fillStyle = '#8affcf';
        ctx.fill();
        ctx.strokeStyle = 'rgba(8, 38, 28, 0.9)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Compact "EX" tag slightly above beacon (clamped inside map area)
        const labelX = Math.min(b.mapX + b.mapW - 8, Math.max(b.mapX + 8, exX - 1));
        const labelY = Math.max(b.mapY + 9, exY - 6);
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = 'rgba(6, 12, 14, 0.85)';
        ctx.fillText('EX', labelX + 1, labelY + 1);
        ctx.fillStyle = '#8affcf';
        ctx.fillText('EX', labelX, labelY);
      }

      // ---------------------------------------------------------------------
      // 5. Pickups Overlay (Active Medkits & Ammo Crates)
      // ---------------------------------------------------------------------
      if (Array.isArray(pickups) && pickups.length > 0) {
        for (let i = 0; i < pickups.length; i++) {
          const p = pickups[i];
          if (!p || p.collected) continue;
          const ix = Math.round(b.mapX + p.x * cs);
          const iy = Math.round(b.mapY + p.y * cs);

          if (p.type === 'medkit') {
            ctx.fillStyle = 'rgba(6, 14, 10, 0.88)';
            ctx.fillRect(ix - 2, iy - 2, 5, 5);
            ctx.fillStyle = '#3ef08e';
            ctx.fillRect(ix - 1, iy - 1, 3, 3);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(ix, iy, 1, 1);
          } else {
            ctx.fillStyle = 'rgba(18, 12, 4, 0.88)';
            ctx.fillRect(ix - 2, iy - 2, 5, 5);
            ctx.fillStyle = '#f5c94c';
            ctx.fillRect(ix - 1, iy - 1, 3, 3);
            ctx.fillStyle = '#fff5c2';
            ctx.fillRect(ix - 1, iy - 1, 1, 1);
          }
        }
      }

      // ---------------------------------------------------------------------
      // 6. Enemies Overlay (Alive Guards & Heavy Demons)
      // ---------------------------------------------------------------------
      if (Array.isArray(entities) && entities.length > 0) {
        for (let i = 0; i < entities.length; i++) {
          const e = entities[i];
          if (!e || !e.alive) continue;
          const ex = b.mapX + e.x * cs;
          const ey = b.mapY + e.y * cs;
          const isDemon = e.type === 'demon';
          const radius = isDemon ? 3.4 : 2.6;

          ctx.beginPath();
          ctx.arc(ex, ey, radius, 0, Math.PI * 2);
          ctx.fillStyle = '#ff3b4e';
          ctx.fill();
          ctx.strokeStyle = 'rgba(12, 4, 8, 0.92)';
          ctx.lineWidth = 1.25;
          ctx.stroke();

          if (isDemon) {
            ctx.beginPath();
            ctx.arc(ex, ey, 1.1, 0, Math.PI * 2);
            ctx.fillStyle = '#ffb3ba';
            ctx.fill();
          }
        }
      }

      // ---------------------------------------------------------------------
      // 7. Player Directional Chevron & Center Marker
      // ---------------------------------------------------------------------
      const dLen = Math.hypot(dirX, dirY) || 1;
      const fx = dirX / dLen;
      const fy = dirY / dLen;
      const rx = -fy;
      const ry = fx;

      // Crisp directional chevron pointing along (dirX, dirY)
      ctx.beginPath();
      ctx.moveTo(px + fx * 7.2, py + fy * 7.2);
      ctx.lineTo(px - fx * 3.6 - rx * 4.2, py - fy * 3.6 - ry * 4.2);
      ctx.lineTo(px - fx * 1.4, py - fy * 1.4);
      ctx.lineTo(px - fx * 3.6 + rx * 4.2, py - fy * 3.6 + ry * 4.2);
      ctx.closePath();
      ctx.fillStyle = '#f5fbff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8, 12, 18, 0.95)';
      ctx.lineWidth = 1.3;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Bright white-gold center dot with crisp dark outline
      ctx.beginPath();
      ctx.arc(px, py, 2.3, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe66d';
      ctx.fill();
      ctx.strokeStyle = 'rgba(8, 12, 18, 0.92)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // End map viewport clip
      ctx.restore();

      // Subtle inner inset frame around the 160x160 map grid
      ctx.strokeStyle = 'rgba(88, 106, 134, 0.45)';
      ctx.lineWidth = 1;
      ctx.strokeRect(b.mapX - 0.5, b.mapY - 0.5, b.mapW + 1, b.mapH + 1);

      ctx.restore();
    }
  });
})(window);
