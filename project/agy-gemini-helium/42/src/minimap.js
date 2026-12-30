// Live translucent tactical minimap (top-right corner) with fog-of-war exploration,
// real DDA-clipped FOV sector fan, exit beacon, player marker, and optional entity pips.
G.Minimap = (function () {
  const WALL_COLORS = {
    1: 'rgba(176, 86, 62, 0.90)',  // brick
    2: 'rgba(122, 134, 156, 0.88)', // stone
    3: 'rgba(84, 114, 146, 0.90)',  // tech
    4: 'rgba(196, 138, 66, 0.92)',  // banner
    5: 'rgba(56, 236, 162, 1.0)',   // exit gate
  };

  function createFogMap(map) {
    return new Uint8Array(map.width * map.height);
  }

  // Reveal tiles near player and along FOV ray casts so minimap fills naturally as player explores.
  function updateFog(fog, map, player) {
    if (!fog) return;
    const w = map.width;
    const h = map.height;
    const px = Math.floor(player.x);
    const py = Math.floor(player.y);

    // Always reveal immediate vicinity around player
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy <= 6) {
          const gx = px + dx;
          const gy = py + dy;
          if (gx >= 0 && gy >= 0 && gx < w && gy < h) {
            fog[gy * w + gx] = 1;
          }
        }
      }
    }

    // Always gently mark Exit Gate tile location faintly so player keeps a clear objective cue
    if (map.exitGateTile) {
      fog[map.exitGateTile.y * w + map.exitGateTile.x] = 1;
    }

    // Reveal tiles touched by 24 fan rays across the player's FOV
    for (let i = 0; i <= 24; i++) {
      const camX = (2 * i) / 24 - 1;
      const rdx = player.dirX + player.planeX * camX;
      const rdy = player.dirY + player.planeY * camX;
      const len = Math.hypot(rdx, rdy) || 1;
      const ndx = rdx / len;
      const ndy = rdy / len;
      const maxDist = 7.5;
      for (let d = 0.5; d <= maxDist; d += 0.5) {
        const gx = Math.floor(player.x + ndx * d);
        const gy = Math.floor(player.y + ndy * d);
        if (gx < 0 || gy < 0 || gx >= w || gy >= h) break;
        fog[gy * w + gx] = 1;
        if (map.grid[gy][gx] > 0) break;
      }
    }
  }

  function renderMinimap(ctx, map, player, options) {
    const cell = 4; // 18 * 4 = 72px crisp compact tactical radar
    const mapPxW = map.width * cell;
    const mapPxH = map.height * cell;
    const pad = 4;
    const labelH = 10;
    const x0 = ctx.canvas.width - mapPxW - pad - 6;
    const y0 = 6;
    const fog = options && options.fog;
    const enemies = options && options.enemies;
    const pickups = options && options.pickups;
    const time = (options && options.time) || 0;
    const revealAll = Boolean(options && options.revealAll);

    ctx.save();

    // Translucent tactical backdrop + chamfered retro bezel (with clean bottom footer for label)
    const frameH = mapPxH + pad * 2 + labelH;
    ctx.fillStyle = 'rgba(8, 10, 16, 0.74)';
    ctx.fillRect(x0 - pad, y0 - pad, mapPxW + pad * 2, frameH);
    ctx.strokeStyle = 'rgba(138, 152, 184, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x0 - pad + 0.5, y0 - pad + 0.5, mapPxW + pad * 2 - 1, frameH - 1);

    // Inner corner ticks
    ctx.fillStyle = 'rgba(245, 185, 66, 0.85)';
    ctx.fillRect(x0 - pad, y0 - pad, 4, 1);
    ctx.fillRect(x0 - pad, y0 - pad, 1, 4);
    ctx.fillRect(x0 + mapPxW + pad - 4, y0 - pad + frameH - 1, 4, 1);
    ctx.fillRect(x0 + mapPxW + pad - 1, y0 - pad + frameH - 4, 1, 4);

    // Draw maze tiles (explored bright, unexplored dim translucent blueprint)
    const w = map.width;
    const h = map.height;
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const tile = map.grid[gy][gx];
        const seen = revealAll || !fog || fog[gy * w + gx] === 1;
        const px = x0 + gx * cell;
        const py = y0 + gy * cell;

        if (tile > 0) {
          ctx.fillStyle = seen
            ? WALL_COLORS[tile] || WALL_COLORS[1]
            : 'rgba(66, 74, 96, 0.28)';
          ctx.fillRect(px, py, cell, cell);
        } else if (seen) {
          ctx.fillStyle = 'rgba(26, 30, 42, 0.56)';
          ctx.fillRect(px, py, cell, cell);
        }
      }
    }

    // Pulsing emerald beacon on Exit Zone & Exit Gate
    if (map.exitZone) {
      const pulse = 0.55 + 0.45 * Math.sin(time * 5.2);
      const ex = x0 + map.exitZone.x * cell;
      const ey = y0 + map.exitZone.y * cell;
      ctx.fillStyle = `rgba(56, 238, 162, ${0.35 + pulse * 0.5})`;
      ctx.fillRect(Math.floor(ex - 2), Math.floor(ey - 2), 4, 4);
      ctx.strokeStyle = `rgba(160, 255, 220, ${0.5 + pulse * 0.5})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.5 + pulse * 1.6, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Optional pickup pips (subtle dots when explored or close)
    if (pickups) {
      for (let i = 0; i < pickups.length; i++) {
        const pk = pickups[i];
        if (pk.collected) continue;
        const gx = Math.floor(pk.x);
        const gy = Math.floor(pk.y);
        const seen = revealAll || !fog || fog[gy * w + gx] === 1;
        if (!seen) continue;
        if (pk.type === 'medkit') ctx.fillStyle = '#5cff96';
        else if (pk.type === 'ammo') ctx.fillStyle = '#f5c742';
        else ctx.fillStyle = '#5ce1ff';
        ctx.fillRect(Math.round(x0 + pk.x * cell - 1), Math.round(y0 + pk.y * cell - 1), 2, 2);
      }
    }

    // Optional enemy dots (visible if alive AND in player LOS/explored nearby)
    if (enemies) {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.state === 'dead') continue;
        const dist = Math.hypot(e.x - player.x, e.y - player.y);
        const seen = revealAll || e.alerted || dist < 6.5 || (fog && fog[Math.floor(e.y) * w + Math.floor(e.x)] === 1 && dist < 8.5);
        if (!seen) continue;
        ctx.fillStyle = e.type === 'enforcer' ? '#ff9436' : '#ff4757';
        ctx.fillRect(Math.round(x0 + e.x * cell - 1), Math.round(y0 + e.y * cell - 1), 2, 2);
      }
    }

    // Accurate ray-clipped FOV fan cone (stops cleanly at walls!)
    const pScreenX = x0 + player.x * cell;
    const pScreenY = y0 + player.y * cell;
    const fanRays = 18;
    const maxFanDist = 5.2;

    ctx.beginPath();
    ctx.moveTo(pScreenX, pScreenY);
    for (let i = 0; i <= fanRays; i++) {
      const camX = (2 * i) / fanRays - 1;
      const rdx = player.dirX + player.planeX * camX;
      const rdy = player.dirY + player.planeY * camX;
      const hit = G.Raycaster.castWallRay(map.grid, player.x, player.y, rdx, rdy, 12);
      const len = Math.hypot(rdx, rdy) || 1;
      const euclidDist = Math.min(maxFanDist, hit.perpWallDist * len);
      const fx = x0 + (player.x + (rdx / len) * euclidDist) * cell;
      const fy = y0 + (player.y + (rdy / len) * euclidDist) * cell;
      ctx.lineTo(fx, fy);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 224, 112, 0.24)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 232, 148, 0.55)';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Player directional marker
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(pScreenX, pScreenY, 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Crisp heading nose line
    ctx.strokeStyle = '#ffdf6b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pScreenX, pScreenY);
    ctx.lineTo(pScreenX + player.dirX * 5.2, pScreenY + player.dirY * 5.2);
    ctx.stroke();

    // Subtle RADAR footer placed cleanly BELOW the map grid (zero overlap)
    ctx.fillStyle = 'rgba(18, 22, 32, 0.88)';
    ctx.fillRect(x0 - pad + 1, y0 + mapPxH + 2, mapPxW + pad * 2 - 2, labelH);
    ctx.fillStyle = 'rgba(110, 125, 158, 0.45)';
    ctx.fillRect(x0 - pad + 1, y0 + mapPxH + 2, mapPxW + pad * 2 - 2, 1);
    ctx.fillStyle = 'rgba(218, 228, 246, 0.92)';
    ctx.font = 'bold 6px monospace';
    ctx.textBaseline = 'top';
    ctx.fillText('RADAR', x0, y0 + mapPxH + 5);
    ctx.fillStyle = '#38eca2';
    ctx.fillRect(x0 + mapPxW - 22, y0 + mapPxH + 6, 4, 4);
    ctx.fillStyle = '#9cf5ce';
    ctx.fillText('EXIT', x0 + mapPxW - 16, y0 + mapPxH + 5);

    ctx.restore();

    return { x0, y0, width: mapPxW, height: mapPxH };
  }

  return {
    createFogMap,
    updateFog,
    renderMinimap,
  };
})();
