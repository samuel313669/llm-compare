(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  const HUD = (Game.HUD = {
    BAR_HEIGHT: 76,
    messages: [],
    _lastFaceEvent: 'normal',
    _faceTimer: 0,

    reset() {
      this.messages = [];
      this._lastFaceEvent = 'normal';
      this._faceTimer = 0;
    },

    pushMessage(text, color) {
      this.messages.unshift({
        text: String(text),
        color: color || '#e6dfd1',
        life: 3.2,
        maxLife: 3.2
      });
      if (this.messages.length > 4) {
        this.messages.length = 4;
      }
    },

    triggerFace(mood, duration) {
      this._lastFaceEvent = mood;
      this._faceTimer = duration || 0.6;
    },

    update(dt) {
      for (let i = this.messages.length - 1; i >= 0; i--) {
        this.messages[i].life -= dt;
        if (this.messages[i].life <= 0) {
          this.messages.splice(i, 1);
        }
      }
      if (this._faceTimer > 0) {
        this._faceTimer = Math.max(0, this._faceTimer - dt);
        if (this._faceTimer <= 0) {
          this._lastFaceEvent = 'normal';
        }
      }
    },

    renderPlayingOverlay(ctx, player, weapon, entities, app) {
      const w = ctx.canvas.width;
      const h = ctx.canvas.height;
      const viewH = h - this.BAR_HEIGHT;

      ctx.save();

      // 1. Screen damage / pickup vignette flashes
      if (player.hurtFlash > 0.01) {
        const a = Math.min(0.55, player.hurtFlash * 0.55);
        const grad = ctx.createRadialGradient(w / 2, viewH / 2, viewH * 0.25, w / 2, viewH / 2, w * 0.62);
        grad.addColorStop(0, 'rgba(210, 20, 25, 0)');
        grad.addColorStop(1, 'rgba(220, 18, 28, ' + a.toFixed(3) + ')');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, viewH);
      }

      if (player.pickupFlash > 0.01) {
        ctx.fillStyle = player.pickupFlashColor || '#2de68b';
        ctx.globalAlpha = Math.min(0.18, player.pickupFlash * 0.18);
        ctx.fillRect(0, 0, w, viewH);
        ctx.globalAlpha = 1;
      }

      // 2. Retro center crosshair & hitmarker
      this._drawCrosshair(ctx, w / 2, viewH / 2, weapon);

      // 3. Top-left message feed & subtle pointer-lock hint
      this._drawTopLeftFeed(ctx, player, app);

      // 4. Classic DOOM riveted steel bottom status bar
      this._drawStatusBar(ctx, w, h, player, entities, app);

      ctx.restore();
    },

    _drawCrosshair(ctx, cx, cy, weapon) {
      const spread = weapon ? Math.round(weapon.recoilKick * 8) : 0;
      const gap = 5 + spread;
      const len = 8;

      ctx.save();
      // Dark outline for high visibility against all walls
      ctx.fillStyle = 'rgba(0, 0, 0, 0.78)';
      ctx.fillRect(cx - gap - len - 1, cy - 2, len + 2, 4);
      ctx.fillRect(cx + gap - 1, cy - 2, len + 2, 4);
      ctx.fillRect(cx - 2, cy - gap - len - 1, 4, len + 2);
      ctx.fillRect(cx - 2, cy + gap - 1, 4, len + 2);

      // Crisp emerald/amber retro reticle
      ctx.fillStyle = '#e8f5e9';
      ctx.fillRect(cx - gap - len, cy - 1, len, 2);
      ctx.fillRect(cx + gap, cy - 1, len, 2);
      ctx.fillRect(cx - 1, cy - gap - len, 2, len);
      ctx.fillRect(cx - 1, cy + gap, 2, len);
      ctx.fillStyle = '#ff5252';
      ctx.fillRect(cx - 1, cy - 1, 2, 2);

      // Hitmarker X on confirmed hit/kill
      if (weapon && weapon.hitmarkerTimer > 0) {
        ctx.strokeStyle = weapon.hitmarkerKill ? '#ff3b4e' : '#ffe66d';
        ctx.lineWidth = weapon.hitmarkerKill ? 3 : 2;
        const r0 = 7;
        const r1 = weapon.hitmarkerKill ? 17 : 14;
        ctx.beginPath();
        ctx.moveTo(cx - r1, cy - r1); ctx.lineTo(cx - r0, cy - r0);
        ctx.moveTo(cx + r1, cy - r1); ctx.lineTo(cx + r0, cy - r0);
        ctx.moveTo(cx - r1, cy + r1); ctx.lineTo(cx - r0, cy + r0);
        ctx.moveTo(cx + r1, cy + r1); ctx.lineTo(cx + r0, cy + r0);
        ctx.stroke();
      }
      ctx.restore();
    },

    _drawTopLeftFeed(ctx, player, app) {
      ctx.save();
      ctx.font = 'bold 12px Consolas, "Courier New", monospace';
      ctx.textBaseline = 'top';

      // FPS & Pointer Lock compact pill
      const fpsVal = Math.round(app ? app.fps : 60);
      const lockText = player.pointerLocked ? 'MOUSE LOCKED' : 'CLICK: LOCK MOUSE | ← → TURN';
      ctx.fillStyle = 'rgba(8, 10, 16, 0.68)';
      ctx.fillRect(14, 14, 306, 22);
      ctx.strokeStyle = 'rgba(110, 126, 152, 0.55)';
      ctx.lineWidth = 1;
      ctx.strokeRect(14.5, 14.5, 305, 21);

      ctx.fillStyle = '#7be495';
      ctx.fillText(fpsVal + ' FPS', 22, 19);
      ctx.fillStyle = player.pointerLocked ? '#6ce5ff' : '#d2dae6';
      ctx.fillText('| ' + lockText, 78, 19);

      // Toast notifications
      let y = 44;
      for (let i = 0; i < this.messages.length; i++) {
        const m = this.messages[i];
        const alpha = Math.min(1, m.life * 1.6);
        ctx.globalAlpha = alpha;
        const tw = ctx.measureText(m.text).width + 16;
        ctx.fillStyle = 'rgba(7, 9, 14, 0.72)';
        ctx.fillRect(14, y, tw, 22);
        ctx.fillStyle = m.color;
        ctx.fillRect(14, y, 3, 22);
        ctx.fillText(m.text, 23, y + 5);
        y += 26;
      }
      ctx.restore();
    },

    _drawStatusBar(ctx, w, h, player, entities, app) {
      const bh = this.BAR_HEIGHT;
      const by = h - bh;

      // Brushed dark steel plate
      const grad = ctx.createLinearGradient(0, by, 0, h);
      grad.addColorStop(0, '#3a404d');
      grad.addColorStop(0.12, '#2a2f3a');
      grad.addColorStop(0.88, '#1d212a');
      grad.addColorStop(1, '#12151c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, by, w, bh);

      // Top steel bevel border
      ctx.fillStyle = '#636d82';
      ctx.fillRect(0, by, w, 2);
      ctx.fillStyle = '#0c0e13';
      ctx.fillRect(0, by + 2, w, 2);

      // Rivets along corners
      const rivetColor = '#586278';
      for (const rx of [12, w - 16, 212, 412, 548, 748]) {
        ctx.fillStyle = rivetColor;
        ctx.fillRect(rx, by + 8, 4, 4);
        ctx.fillRect(rx, h - 12, 4, 4);
      }

      // Helper for recessed digital gauge panel
      const drawPanel = (x, pw, label, valueText, valueColor, subText) => {
        ctx.fillStyle = '#0e1118';
        ctx.fillRect(x, by + 10, pw, bh - 20);
        ctx.strokeStyle = '#4a5366';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, by + 10.5, pw - 1, bh - 21);

        ctx.font = 'bold 11px Consolas, "Courier New", monospace';
        ctx.fillStyle = '#8b96ad';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(label, x + pw / 2, by + 14);

        ctx.font = 'bold 28px Consolas, "Courier New", monospace';
        ctx.fillStyle = valueColor;
        ctx.fillText(valueText, x + pw / 2, by + 28);

        if (subText) {
          ctx.font = 'bold 10px Consolas, "Courier New", monospace';
          ctx.fillStyle = '#9aa8c2';
          ctx.fillText(subText, x + pw / 2, by + 55);
        }
      };

      // HEALTH panel
      const hpRatio = player.hp / Math.max(1, player.maxHp);
      const hpColor = hpRatio > 0.55 ? '#3ef08e' : hpRatio > 0.25 ? '#f5c94c' : '#ff4757';
      drawPanel(24, 176, 'HEALTH', player.hp + '%', hpColor);

      // AMMO panel
      const ammoColor = player.ammo > 6 ? '#ffd43b' : player.ammo > 0 ? '#ff9f43' : '#ff4757';
      drawPanel(224, 176, 'AMMO', String(player.ammo).padStart(2, '0'), ammoColor);

      // CENTER MARINE VISOR PORTRAIT (DOOM Homage!)
      this._drawMarinePortrait(ctx, 434, by + 8, 92, 60, player, app ? app.time : 0);

      // SCORE panel
      drawPanel(560, 176, 'SCORE', String(player.score).padStart(5, '0'), '#74c0fc');

      // KILLS & CONTROLS panel
      const totalE = entities ? entities.totalEnemies : 0;
      const muted = Game.Audio && Game.Audio.muted;
      drawPanel(
        760,
        176,
        'KILLS',
        player.kills + '/' + totalE,
        '#ff8787',
        muted ? '[N] MUTED  [P] PAUSE' : '[N] SFX ON  [P] PAUSE'
      );

      ctx.textAlign = 'left';
    },

    _drawMarinePortrait(ctx, x, y, w, h, player, time) {
      ctx.save();
      ctx.fillStyle = '#11151e';
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = '#5c667d';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      const cx = x + Math.floor(w / 2);
      const cy = y + Math.floor(h / 2) + 2;
      const u = 4;

      // Pixel-art space marine helmet portrait
      // Helmet outer shell
      ctx.fillStyle = '#3b5249';
      ctx.fillRect(cx - 5 * u, cy - 5 * u, 10 * u, 9 * u);
      ctx.fillStyle = '#567569';
      ctx.fillRect(cx - 4 * u, cy - 6 * u, 8 * u, 2 * u);
      ctx.fillRect(cx - 5 * u, cy - 4 * u, 2 * u, 6 * u);

      // Helmet chin guard & vent
      ctx.fillStyle = '#25332e';
      ctx.fillRect(cx - 4 * u, cy + 2 * u, 8 * u, 3 * u);
      ctx.fillStyle = '#151c1a';
      ctx.fillRect(cx - 2 * u, cy + 3 * u, 4 * u, u);

      // Visor color reacts to player state
      let visorColor = '#2de68b';
      if (!player.alive) visorColor = '#3a1a1d';
      else if (player.hurtFlash > 0.25) visorColor = '#ff3b4e';
      else if (player.hp <= 25) visorColor = (Math.floor(time * 6) % 2 === 0) ? '#ff4757' : '#ff9f43';
      else if (player.pickupFlash > 0.2) visorColor = '#ffe66d';

      ctx.fillStyle = '#0e1418';
      ctx.fillRect(cx - 4 * u, cy - 3 * u, 8 * u, 4 * u);
      ctx.fillStyle = visorColor;
      ctx.fillRect(cx - 3 * u, cy - 2 * u, 6 * u, 2 * u);
      // Visor glare highlight
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(cx - 3 * u, cy - 2 * u, 2 * u, u);

      // Eyes / X-eyes if dead
      if (!player.alive) {
        ctx.fillStyle = '#ff4757';
        ctx.fillRect(cx - 2 * u, cy - 2 * u, u, u);
        ctx.fillRect(cx + u, cy - 2 * u, u, u);
      }

      ctx.restore();
    },

    renderScreenOverlay(ctx, state, player, entities, app) {
      if (state === 'playing') return;
      const w = ctx.canvas.width;
      const h = ctx.canvas.height;

      ctx.save();
      ctx.fillStyle = state === 'title' ? 'rgba(6, 8, 14, 0.72)' : 'rgba(6, 8, 14, 0.80)';
      ctx.fillRect(0, 0, w, h);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (state === 'title') {
        this._drawTitleScreen(ctx, w, h, app);
      } else if (state === 'paused') {
        this._drawPauseScreen(ctx, w, h);
      } else if (state === 'victory') {
        this._drawVictoryScreen(ctx, w, h, player, entities, app);
      } else if (state === 'gameover') {
        this._drawGameOverScreen(ctx, w, h, player, entities, app);
      }

      ctx.restore();
    },

    _drawTitleScreen(ctx, w, h, app) {
      const t = app ? app.time : 0;
      const pulse = 0.78 + 0.22 * Math.sin(t * 4.5);

      // Framed retro emblem box
      ctx.fillStyle = 'rgba(13, 16, 24, 0.90)';
      ctx.fillRect(w / 2 - 330, 88, 660, 424);
      ctx.strokeStyle = '#a64438';
      ctx.lineWidth = 3;
      ctx.strokeRect(w / 2 - 330, 88, 660, 424);
      ctx.strokeStyle = '#d9a441';
      ctx.lineWidth = 1;
      ctx.strokeRect(w / 2 - 322, 96, 644, 408);

      // Bold retro title
      ctx.font = 'bold 58px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#3b0d0d';
      ctx.fillText('CRYPT 3D', w / 2 + 4, 158);
      ctx.fillStyle = '#ff5747';
      ctx.fillText('CRYPT 3D', w / 2, 154);

      ctx.font = 'bold 16px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#d9a441';
      ctx.fillText('DDA RAYCASTING RETRO FPS — 迷宫突围与射击', w / 2, 202);

      // Mission objective
      ctx.font = '14px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#d0d7e2';
      ctx.fillText('消灭巡逻地牢的敌人，收集血包与弹药，寻找绿色发光 EXIT 大门逃生！', w / 2, 244);

      // Controls box
      ctx.fillStyle = 'rgba(24, 29, 42, 0.92)';
      ctx.fillRect(w / 2 - 270, 274, 540, 128);
      ctx.strokeStyle = '#475269';
      ctx.strokeRect(w / 2 - 270, 274, 540, 128);

      ctx.font = 'bold 14px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#7be495';
      ctx.fillText('WASD / ↑↓  移动与平移      鼠标锁定 / ← → / Q E  视角转向', w / 2, 304);
      ctx.fillStyle = '#ffd43b';
      ctx.fillText('鼠标左键 / 空格  开火射击      SHIFT  奔跑冲刺', w / 2, 338);
      ctx.fillStyle = '#74c0fc';
      ctx.fillText('M  开关小地图      N  音效静音      P / ESC  暂停游戏', w / 2, 372);

      // Pulsing Start CTA button
      ctx.fillStyle = 'rgba(45, 230, 139, ' + (0.22 * pulse).toFixed(3) + ')';
      ctx.fillRect(w / 2 - 210, 428, 420, 52);
      ctx.strokeStyle = '#2de68b';
      ctx.lineWidth = 2;
      ctx.strokeRect(w / 2 - 210, 428, 420, 52);

      ctx.font = 'bold 20px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#e8fff3';
      ctx.fillText('[ 点击画面 或 按 ENTER 开始任务 ]', w / 2, 454);
    },

    _drawPauseScreen(ctx, w, h) {
      ctx.fillStyle = 'rgba(13, 16, 24, 0.94)';
      ctx.fillRect(w / 2 - 220, h / 2 - 110, 440, 220);
      ctx.strokeStyle = '#74c0fc';
      ctx.lineWidth = 2;
      ctx.strokeRect(w / 2 - 220, h / 2 - 110, 440, 220);

      ctx.font = 'bold 38px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#74c0fc';
      ctx.fillText('PAUSED / 暂停', w / 2, h / 2 - 48);

      ctx.font = 'bold 16px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#e6dfd1';
      ctx.fillText('按 P / ESC 或点击画面继续探索', w / 2, h / 2 + 12);
      ctx.fillStyle = '#ffd43b';
      ctx.fillText('按 R 键重新开始本局', w / 2, h / 2 + 52);
    },

    _drawVictoryScreen(ctx, w, h, player, entities, app) {
      const elapsed = app ? app.runTime : 0;
      const mins = Math.floor(elapsed / 60);
      const secs = (elapsed % 60).toFixed(1).padStart(4, '0');
      const totalE = entities ? entities.totalEnemies : 0;
      const totalP = entities ? entities.totalPickups : 0;
      const gotP = entities ? entities.collectedPickups : 0;

      // Compute final rank
      const timeBonus = Math.max(0, Math.round(300 - elapsed * 2));
      const finalScore = player.score + timeBonus + player.hp * 2;
      const rank =
        player.kills >= totalE && elapsed < 120 ? 'S'
          : player.kills >= Math.ceil(totalE * 0.6) ? 'A'
            : player.kills >= Math.ceil(totalE * 0.3) ? 'B' : 'C';

      ctx.fillStyle = 'rgba(10, 18, 16, 0.94)';
      ctx.fillRect(w / 2 - 280, 110, 560, 380);
      ctx.strokeStyle = '#2de68b';
      ctx.lineWidth = 3;
      ctx.strokeRect(w / 2 - 280, 110, 560, 380);

      ctx.font = 'bold 42px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#2de68b';
      ctx.fillText('MISSION CLEAR!', w / 2, 162);

      ctx.font = 'bold 16px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#9ff5cc';
      ctx.fillText('成功抵达 EXIT 出口，完成地牢突围！', w / 2, 202);

      ctx.font = 'bold 18px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#e6dfd1';
      ctx.fillText('通关用时: ' + mins + 'm ' + secs + 's', w / 2, 250);
      ctx.fillText('击杀敌人: ' + player.kills + ' / ' + totalE, w / 2, 284);
      ctx.fillText('补给收集: ' + gotP + ' / ' + totalP + '    剩余生命: ' + player.hp + '%', w / 2, 318);

      ctx.font = 'bold 26px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#ffd43b';
      ctx.fillText('最终得分: ' + finalScore + '   评级 [' + rank + ']', w / 2, 368);

      ctx.fillStyle = 'rgba(45, 230, 139, 0.20)';
      ctx.fillRect(w / 2 - 190, 412, 380, 48);
      ctx.strokeStyle = '#2de68b';
      ctx.lineWidth = 2;
      ctx.strokeRect(w / 2 - 190, 412, 380, 48);

      ctx.font = 'bold 18px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('[ 按 ENTER 或点击 再来一局 ]', w / 2, 436);
    },

    _drawGameOverScreen(ctx, w, h, player, entities) {
      const totalE = entities ? entities.totalEnemies : 0;

      ctx.fillStyle = 'rgba(20, 8, 10, 0.94)';
      ctx.fillRect(w / 2 - 260, 140, 520, 320);
      ctx.strokeStyle = '#ff3b4e';
      ctx.lineWidth = 3;
      ctx.strokeRect(w / 2 - 260, 140, 520, 320);

      ctx.font = 'bold 46px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#ff3b4e';
      ctx.fillText('YOU DIED', w / 2, 202);

      ctx.font = 'bold 18px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#f0d6d6';
      ctx.fillText('你在迷宫深处倒下了……', w / 2, 248);
      ctx.fillStyle = '#ffd43b';
      ctx.fillText('本局得分: ' + player.score + '   击杀: ' + player.kills + ' / ' + totalE, w / 2, 298);

      ctx.fillStyle = 'rgba(255, 59, 78, 0.22)';
      ctx.fillRect(w / 2 - 190, 364, 380, 48);
      ctx.strokeStyle = '#ff3b4e';
      ctx.lineWidth = 2;
      ctx.strokeRect(w / 2 - 190, 364, 380, 48);

      ctx.font = 'bold 18px Consolas, "Courier New", monospace';
      ctx.fillStyle = '#ffffff';
      ctx.fillText('[ 按 ENTER 或点击 重新挑战 ]', w / 2, 388);
    }
  });
})(window);
