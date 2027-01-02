// Retro DOOM-style bottom HUD status bar, pixel status portrait face,
// crosshair with hit-marker, and screen damage/pickup vignette flashes.
G.HUD = (function () {
  function drawFace(ctx, cx, cy, hp, hurtFlash, muzzleFlash, time) {
    // Small crisp pixel-art marine portrait inside 24x24 recessed slot
    const x = cx - 12;
    const y = cy - 12;

    ctx.fillStyle = '#0e1018';
    ctx.fillRect(x, y, 24, 24);
    ctx.strokeStyle = hp > 30 ? '#5c657c' : '#ff4747';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, 23, 23);

    // Helmet silhouette
    ctx.fillStyle = '#485266';
    ctx.fillRect(x + 5, y + 3, 14, 7);
    ctx.fillStyle = '#6c7994';
    ctx.fillRect(x + 7, y + 4, 10, 2);

    // Face skin tones (pale/bruised when low HP, white-red flash when hurt)
    const skin =
      hurtFlash > 0.2
        ? '#ffd0c4'
        : hp <= 30
          ? '#c78c7a'
          : '#d9a484';
    ctx.fillStyle = skin;
    ctx.fillRect(x + 6, y + 9, 12, 10);
    ctx.fillStyle = '#9e6b52';
    ctx.fillRect(x + 6, y + 17, 12, 2);

    // Cheek/chin guard
    ctx.fillStyle = '#3a4254';
    ctx.fillRect(x + 4, y + 15, 2, 7);
    ctx.fillRect(x + 18, y + 15, 2, 7);
    ctx.fillRect(x + 5, y + 20, 14, 3);

    // Eyes subtly glance left/right while idle, grin/squint when firing!
    const glance = Math.round(Math.sin(time * 1.4));
    const ex = muzzleFlash > 0.2 ? 0 : glance;
    ctx.fillStyle = '#181a24';
    ctx.fillRect(x + 8 + ex, y + 11, 2, 2);
    ctx.fillRect(x + 14 + ex, y + 11, 2, 2);
    ctx.fillStyle = hp <= 30 ? '#ff4a4a' : '#fff';
    ctx.fillRect(x + 8 + ex, y + 11, 1, 1);
    ctx.fillRect(x + 14 + ex, y + 11, 1, 1);

    // Mouth expression
    if (hurtFlash > 0.2) {
      ctx.fillStyle = '#611010';
      ctx.fillRect(x + 9, y + 15, 6, 3);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x + 10, y + 15, 4, 1);
    } else if (muzzleFlash > 0.15) {
      ctx.fillStyle = '#5c261c';
      ctx.fillRect(x + 8, y + 15, 8, 2);
      ctx.fillStyle = '#ffe1a8';
      ctx.fillRect(x + 9, y + 15, 6, 1);
    } else if (hp <= 30) {
      ctx.fillStyle = '#69211d';
      ctx.fillRect(x + 9, y + 16, 6, 1);
      ctx.fillStyle = '#c42727'; // tiny bruise streak
      ctx.fillRect(x + 15, y + 14, 2, 2);
    } else {
      ctx.fillStyle = '#6e402d';
      ctx.fillRect(x + 9, y + 16, 6, 1);
    }
  }

  function renderCrosshair(ctx, viewW, viewH, hitMarkerTimer) {
    const cx = Math.floor(viewW / 2);
    const cy = Math.floor(viewH / 2);

    ctx.save();
    // Crisp dark outline + bright crosshair pips
    ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
    ctx.fillRect(cx - 5, cy - 1, 4, 3);
    ctx.fillRect(cx + 2, cy - 1, 4, 3);
    ctx.fillRect(cx - 1, cy - 5, 3, 4);
    ctx.fillRect(cx - 1, cy + 2, 3, 4);

    ctx.fillStyle = hitMarkerTimer > 0 ? '#ffef6b' : 'rgba(220, 255, 240, 0.92)';
    ctx.fillRect(cx - 4, cy, 3, 1);
    ctx.fillRect(cx + 2, cy, 3, 1);
    ctx.fillRect(cx, cy - 4, 1, 3);
    ctx.fillRect(cx, cy + 2, 1, 3);

    // Center pinpoint dot
    ctx.fillStyle = '#ff6b4a';
    ctx.fillRect(cx, cy, 1, 1);

    // Diagonal hit-marker X flash when landing a shot
    if (hitMarkerTimer > 0) {
      ctx.fillStyle = '#ff4d42';
      ctx.fillRect(cx - 4, cy - 4, 2, 2);
      ctx.fillRect(cx + 3, cy - 4, 2, 2);
      ctx.fillRect(cx - 4, cy + 3, 2, 2);
      ctx.fillRect(cx + 3, cy + 3, 2, 2);
    }
    ctx.restore();
  }

  function renderScreenFlashes(ctx, viewW, viewH, player) {
    if (player.hurtFlash > 0.01) {
      const a = Math.min(0.46, player.hurtFlash * 0.42);
      const grad = ctx.createRadialGradient(
        viewW / 2, viewH / 2, viewH * 0.25,
        viewW / 2, viewH / 2, viewW * 0.62
      );
      grad.addColorStop(0, `rgba(220, 20, 20, ${a * 0.2})`);
      grad.addColorStop(1, `rgba(210, 15, 15, ${a})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, viewW, viewH);
    }

    if (player.pickupFlash > 0.01) {
      const a = Math.min(0.24, player.pickupFlash * 0.26);
      if (player.pickupFlashColor === 'emerald') ctx.fillStyle = `rgba(56, 238, 162, ${a})`;
      else if (player.pickupFlashColor === 'cyan') ctx.fillStyle = `rgba(92, 225, 255, ${a})`;
      else ctx.fillStyle = `rgba(245, 196, 66, ${a})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  function renderStatusBar(ctx, canvasW, viewH, hudH, player, totalEnemies, totalTreasures, time, fps) {
    const y0 = viewH;

    // Brushed metallic DOOM-style bottom HUD strip
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + hudH);
    grad.addColorStop(0, '#3a404f');
    grad.addColorStop(0.14, '#242834');
    grad.addColorStop(0.85, '#171a24');
    grad.addColorStop(1, '#0e1017');
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, canvasW, hudH);

    // Top steel bevel border
    ctx.fillStyle = '#737d96';
    ctx.fillRect(0, y0, canvasW, 1);
    ctx.fillStyle = '#090a0e';
    ctx.fillRect(0, y0 + 1, canvasW, 1);

    // Helper for recessed stat cells
    function drawCell(x, w, label, value, color) {
      ctx.fillStyle = '#10131c';
      ctx.fillRect(x, y0 + 4, w, hudH - 8);
      ctx.strokeStyle = '#3f4659';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y0 + 4.5, w - 1, hudH - 9);

      ctx.fillStyle = '#a7b2cc';
      ctx.font = 'bold 6px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(label, x + w / 2, y0 + 6);

      ctx.fillStyle = color;
      ctx.font = 'bold 13px monospace';
      ctx.fillText(value, x + w / 2, y0 + 14);
    }

    // Left cluster: HP & AMMO
    const hpColor = player.hp <= 25 ? '#ff4a42' : player.hp <= 55 ? '#f5b942' : '#58f09c';
    drawCell(8, 66, 'HEALTH', `${player.hp}%`, hpColor);

    // Tiny HP bar strip right underneath inside cell
    ctx.fillStyle = '#241418';
    ctx.fillRect(14, y0 + 27, 54, 2);
    ctx.fillStyle = hpColor;
    ctx.fillRect(14, y0 + 27, Math.round((54 * player.hp) / G.CONST.MAX_HP), 2);

    const ammoColor = player.ammo <= 5 ? '#ff574d' : '#ffd15c';
    drawCell(80, 62, 'AMMO', `${player.ammo}`, ammoColor);

    // Center portrait face slot
    drawCell(148, 80, 'SECTOR 01', '', '#eef0f6');
    drawFace(ctx, 240, y0 + hudH / 2, player.hp, player.hurtFlash, player.muzzleFlash, time);
    // Subtle FPS tag inside left-center panel bottom
    ctx.fillStyle = '#6ce2b0';
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(fps)} FPS`, 188, y0 + 17);

    // Right-center: SCORE, KILLS, RELICS
    drawCell(256, 72, 'SCORE', `${player.score}`, '#eef2ff');
    drawCell(334, 54, 'KILLS', `${player.kills}/${totalEnemies}`, '#ff947a');
    drawCell(394, 40, 'CORE', `${player.treasures}/${totalTreasures}`, '#5ce1ff');

    // Bottom right space reserved for crisp DOM mute button ("SFX")
    ctx.textAlign = 'left';
  }

  return {
    renderCrosshair,
    renderScreenFlashes,
    renderStatusBar,
  };
})();
