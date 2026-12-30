(function (global) {
  'use strict';

  const Game = (global.Game = global.Game || {});

  const DEFAULT_HUD_HEIGHT = 76;
  const SPARK_GRAVITY = 320;

  // High-contrast retro pixel-art shotgun palette
  const PAL = {
    OUTLINE: '#0c0e13',
    BORE_DARK: '#111319',
    STEEL_DARK: '#252a34',
    STEEL_MID: '#424b5c',
    STEEL_LIGHT: '#6c788e',
    STEEL_SPEC: '#9aa8bf',
    STEEL_SHINE: '#d9e4f5',
    FLASH_WARM: '#ffe8b3',
    SIGHT_GLOW: '#ff6b2b',
    SIGHT_HOT: '#ffd166',
    BRASS: '#d9a441',
    BRASS_HI: '#ffe082',
    SHELL_RED: '#c9382b',
    SHELL_RED_HI: '#ff6b57',
    WOOD_DARK: '#4a2816',
    WOOD_MID: '#784426',
    WOOD_LIGHT: '#a36138',
    WOOD_HI: '#c47f4d',
    GLOVE_DARK: '#1e2420',
    GLOVE_MID: '#354038',
    GLOVE_LIGHT: '#526155',
    KNUCKLE: '#6e7c71',
    FLASH_OUTER: '#ff6b1a',
    FLASH_MID: '#ffd43b',
    FLASH_CORE: '#fff9db'
  };

  const HIT_COLORS = ['#ff3b30', '#ff595e', '#d62828', '#ff7b72', '#ffd43b', '#fff3bf'];
  const WALL_COLORS = ['#e6d58e', '#ffd43b', '#b8bec8', '#8e95a3', '#fff3bf'];

  function drawPix(ctx, ox, oy, cellSize, gx, gy, gw, gh, color) {
    const x0 = Math.round(ox + gx * cellSize);
    const y0 = Math.round(oy + gy * cellSize);
    const x1 = Math.round(ox + (gx + gw) * cellSize);
    const y1 = Math.round(oy + (gy + gh) * cellSize);
    if (x1 <= x0 || y1 <= y0) {
      return;
    }
    ctx.fillStyle = color;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }

  function createSparkRng() {
    if (typeof Game.createRng === 'function') {
      return Game.createRng(0x57454150);
    }
    return Math.random;
  }

  const Weapon = {
    cooldown: 0,
    fireAnim: 0,
    muzzleFlash: 0,
    recoilKick: 0,
    dryFireTimer: 0,
    hitmarkerTimer: 0,
    hitmarkerKill: false,
    shotsFired: 0,
    shotsHit: 0,
    sparks: [],
    lastFireResult: null,

    _lastDisplayW: 960,
    _lastDisplayH: 600,
    _lastHudHeight: DEFAULT_HUD_HEIGHT,
    _rng: createSparkRng(),

    reset: function reset() {
      const cfg = Game.Config || {};
      this.cooldown = 0;
      this.fireAnim = 0;
      this.muzzleFlash = 0;
      this.recoilKick = 0;
      this.dryFireTimer = 0;
      this.hitmarkerTimer = 0;
      this.hitmarkerKill = false;
      this.shotsFired = 0;
      this.shotsHit = 0;
      this.sparks = [];
      this.lastFireResult = null;
      this._lastDisplayW = cfg.DISPLAY_W || 960;
      this._lastDisplayH = cfg.DISPLAY_H || 600;
      this._lastHudHeight = DEFAULT_HUD_HEIGHT;
      this._rng = createSparkRng();
    },

    _spawnImpactSparks: function _spawnImpactSparks(isHit, isKill) {
      const cx = this._lastDisplayW * 0.5;
      const cy = (this._lastDisplayH - this._lastHudHeight) * 0.5;
      const rng = this._rng;
      const count = isHit ? 12 : 5;
      const palette = isHit ? HIT_COLORS : WALL_COLORS;
      const twoPi = Math.PI * 2;

      for (let i = 0; i < count; i++) {
        const baseAngle = (i / count) * twoPi;
        const angle = baseAngle + (rng() - 0.5) * (twoPi / count) * 0.72;
        const speed = isHit
          ? (isKill ? 130 : 95) + rng() * (isKill ? 175 : 145)
          : 70 + rng() * 110;
        const offset = 3 + rng() * 6;
        const maxLife = isHit ? 0.20 + rng() * 0.16 : 0.14 + rng() * 0.12;
        // Weight crimson droplets heavily on enemy hits while keeping bright impact sparks
        const colorIdx = isHit
          ? i < 8
            ? Math.floor(rng() * 4)
            : 4 + Math.floor(rng() * 2)
          : Math.floor(rng() * palette.length);

        this.sparks.push({
          x: cx + Math.cos(angle) * offset,
          y: cy + Math.sin(angle) * offset,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (isHit ? 48 : 30),
          life: maxLife,
          maxLife: maxLife,
          size: isHit && (i % 3 === 0 || isKill) ? 5 : 4,
          color: palette[colorIdx]
        });
      }
    },

    tryFire: function tryFire(player, map, entities) {
      if (!player || !player.alive || this.cooldown > 0) {
        return { fired: false, reason: 'cooldown' };
      }

      if (player.ammo <= 0) {
        this.cooldown = 0.25;
        this.dryFireTimer = 0.16;
        if (Game.Audio && typeof Game.Audio.playEmpty === 'function') {
          Game.Audio.playEmpty();
        }
        if (Game.HUD && typeof Game.HUD.pushMessage === 'function') {
          Game.HUD.pushMessage('弹药耗尽！寻找黄色弹药箱！', '#ff5e57');
        }
        this.lastFireResult = { fired: false, reason: 'empty' };
        return this.lastFireResult;
      }

      const cfg = Game.Config || {};
      const fireCooldown = cfg.FIRE_COOLDOWN !== undefined ? cfg.FIRE_COOLDOWN : 0.34;
      const weaponDamage = cfg.WEAPON_DAMAGE !== undefined ? cfg.WEAPON_DAMAGE : 35;
      const spreadRad = cfg.WEAPON_SPREAD_RAD !== undefined ? cfg.WEAPON_SPREAD_RAD : 0.065;

      player.ammo -= 1;
      this.shotsFired += 1;

      this.cooldown = fireCooldown;
      this.fireAnim = 1.0;
      this.muzzleFlash = 1.0;
      this.recoilKick = 1.0;

      if (Game.Audio && typeof Game.Audio.playShot === 'function') {
        Game.Audio.playShot();
      }

      const entityMgr = entities === undefined ? Game.Entities : entities;
      const worldMap = map === undefined ? Game.Map : map;
      const target =
        entityMgr && typeof entityMgr.findShotTarget === 'function'
          ? entityMgr.findShotTarget(player, worldMap, spreadRad)
          : null;

      if (target && target.enemy) {
        const dmgRes =
          typeof entityMgr.damageEnemy === 'function'
            ? entityMgr.damageEnemy(target.enemy, weaponDamage, player)
            : null;
        const killed = Boolean(dmgRes && dmgRes.killed);

        this.shotsHit += 1;
        this.hitmarkerTimer = 0.20;
        this.hitmarkerKill = killed;
        this._spawnImpactSparks(true, killed);

        this.lastFireResult = {
          fired: true,
          hit: true,
          killed: killed,
          enemyId: target.enemy.id,
          dist: target.dist
        };
        return this.lastFireResult;
      }

      this._spawnImpactSparks(false, false);
      this.lastFireResult = { fired: true, hit: false, killed: false };
      return this.lastFireResult;
    },

    update: function update(dt) {
      if (!Number.isFinite(dt) || dt <= 0) {
        return;
      }

      this.cooldown = Math.max(0, this.cooldown - dt);
      this.fireAnim = Math.max(0, this.fireAnim - dt * 3.1);
      this.muzzleFlash = Math.max(0, this.muzzleFlash - dt * 11.5);
      this.recoilKick = Math.max(0, this.recoilKick - dt * 6.5);
      this.dryFireTimer = Math.max(0, this.dryFireTimer - dt);
      this.hitmarkerTimer = Math.max(0, this.hitmarkerTimer - dt);

      const sparks = this.sparks;
      let writeIdx = 0;
      for (let i = 0; i < sparks.length; i++) {
        const p = sparks[i];
        p.life -= dt;
        if (p.life > 0) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += SPARK_GRAVITY * dt;
          sparks[writeIdx++] = p;
        }
      }
      sparks.length = writeIdx;
    },

    _renderMuzzleFlash: function _renderMuzzleFlash(ctx, ox, oy, cellSize, barrelLiftY) {
      const intensity = this.muzzleFlash;
      if (intensity <= 0.12) {
        return;
      }

      const muzzleX = Math.round(ox);
      const muzzleY = Math.round(oy + (-33 + barrelLiftY) * cellSize);

      // Soft additive radial glow illuminating barrel & viewport center-bottom
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glowR = (17 + 10 * intensity) * cellSize;
      const glowCenterY = muzzleY - 2 * cellSize;
      const grad = ctx.createRadialGradient(muzzleX, glowCenterY, cellSize, muzzleX, glowCenterY, glowR);
      grad.addColorStop(0, 'rgba(255, 248, 200, ' + (0.48 * intensity).toFixed(3) + ')');
      grad.addColorStop(0.35, 'rgba(255, 196, 61, ' + (0.32 * intensity).toFixed(3) + ')');
      grad.addColorStop(0.7, 'rgba(255, 107, 26, ' + (0.16 * intensity).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(255, 80, 10, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(
        Math.round(muzzleX - glowR),
        Math.round(glowCenterY - glowR),
        Math.round(glowR * 2),
        Math.round(glowR * 2)
      );
      ctx.restore();

      // Multi-layered jagged retro pixel starburst snapped to integer pixel grid
      const fu = cellSize * (0.62 + 0.48 * intensity);
      const alt = (this.shotsFired & 1) === 1;
      const mx = muzzleX;
      const my = muzzleY;

      // Layer 1: Outer fiery orange jagged spikes (#ff6b1a)
      drawPix(ctx, mx, my, fu, -3, -10, 6, 9, PAL.FLASH_OUTER);
      drawPix(ctx, mx, my, fu, -1, -14, 2, 5, PAL.FLASH_OUTER);
      drawPix(ctx, mx, my, fu, -11, -5, 22, 3, PAL.FLASH_OUTER);
      drawPix(ctx, mx, my, fu, -8, -8, 4, 5, PAL.FLASH_OUTER);
      drawPix(ctx, mx, my, fu, 4, -8, 4, 5, PAL.FLASH_OUTER);
      drawPix(ctx, mx, my, fu, -10, -10, 3, 3, PAL.FLASH_OUTER);
      drawPix(ctx, mx, my, fu, 7, -10, 3, 3, PAL.FLASH_OUTER);
      drawPix(ctx, mx, my, fu, -7, -2, 14, 3, PAL.FLASH_OUTER);
      // Alternating asymmetric blast tips for energetic retro gunfire
      if (alt) {
        drawPix(ctx, mx, my, fu, -13, -4, 3, 2, PAL.FLASH_OUTER);
        drawPix(ctx, mx, my, fu, 10, -6, 3, 2, PAL.FLASH_OUTER);
        drawPix(ctx, mx, my, fu, -5, -13, 2, 3, PAL.FLASH_OUTER);
        drawPix(ctx, mx, my, fu, 4, -12, 2, 3, PAL.FLASH_OUTER);
        drawPix(ctx, mx, my, fu, -11, -12, 2, 2, PAL.FLASH_MID);
        drawPix(ctx, mx, my, fu, 11, -10, 2, 2, PAL.FLASH_MID);
      } else {
        drawPix(ctx, mx, my, fu, -13, -6, 3, 2, PAL.FLASH_OUTER);
        drawPix(ctx, mx, my, fu, 10, -4, 3, 2, PAL.FLASH_OUTER);
        drawPix(ctx, mx, my, fu, -6, -12, 2, 3, PAL.FLASH_OUTER);
        drawPix(ctx, mx, my, fu, 3, -13, 2, 3, PAL.FLASH_OUTER);
        drawPix(ctx, mx, my, fu, 10, -12, 2, 2, PAL.FLASH_MID);
        drawPix(ctx, mx, my, fu, -12, -10, 2, 2, PAL.FLASH_MID);
      }

      // Layer 2: Mid blazing gold star (#ffd43b)
      drawPix(ctx, mx, my, fu, -2, -9, 4, 8, PAL.FLASH_MID);
      drawPix(ctx, mx, my, fu, -1, -11, 2, 3, PAL.FLASH_MID);
      drawPix(ctx, mx, my, fu, -7, -5, 14, 3, PAL.FLASH_MID);
      drawPix(ctx, mx, my, fu, -5, -7, 10, 5, PAL.FLASH_MID);
      drawPix(ctx, mx, my, fu, -6, -8, 2, 2, PAL.FLASH_MID);
      drawPix(ctx, mx, my, fu, 4, -8, 2, 2, PAL.FLASH_MID);

      // Layer 3: Hot white-yellow core (#fff9db)
      drawPix(ctx, mx, my, fu, -3, -5, 6, 4, PAL.FLASH_CORE);
      drawPix(ctx, mx, my, fu, -1, -7, 2, 6, PAL.FLASH_CORE);
      drawPix(ctx, mx, my, fu, -4, -4, 8, 2, PAL.FLASH_CORE);
    },

    _renderShellCasing: function _renderShellCasing(ctx, ox, oy, cellSize) {
      if (this.fireAnim < 0.20 || this.fireAnim > 0.65) {
        return;
      }

      const t = (0.65 - this.fireAnim) / 0.45; // 0 -> 1 over ejection cycle
      const sx = 6.5 + t * 23;
      const sy = -7.5 - Math.sin(t * Math.PI) * 9.5 + t * t * 13.5;
      const tumble = Math.floor(t * 6) % 3;

      if (tumble === 0) {
        // Horizontal red shotgun shell with brass rim
        drawPix(ctx, ox, oy, cellSize, sx - 0.5, sy - 0.5, 4, 3, PAL.OUTLINE);
        drawPix(ctx, ox, oy, cellSize, sx, sy, 1, 2, PAL.BRASS);
        drawPix(ctx, ox, oy, cellSize, sx, sy, 1, 1, PAL.BRASS_HI);
        drawPix(ctx, ox, oy, cellSize, sx + 1, sy, 2, 2, PAL.SHELL_RED);
        drawPix(ctx, ox, oy, cellSize, sx + 1, sy, 2, 1, PAL.SHELL_RED_HI);
      } else if (tumble === 1) {
        // Angled tumbling shell
        drawPix(ctx, ox, oy, cellSize, sx - 0.5, sy - 0.5, 3, 3, PAL.OUTLINE);
        drawPix(ctx, ox, oy, cellSize, sx, sy, 1, 1, PAL.BRASS_HI);
        drawPix(ctx, ox, oy, cellSize, sx + 1, sy, 1, 1, PAL.BRASS);
        drawPix(ctx, ox, oy, cellSize, sx + 1, sy + 1, 1, 1, PAL.SHELL_RED_HI);
        drawPix(ctx, ox, oy, cellSize, sx, sy + 1, 1, 1, PAL.SHELL_RED);
      } else {
        // Vertical tumbling shell
        drawPix(ctx, ox, oy, cellSize, sx - 0.5, sy - 0.5, 3, 4, PAL.OUTLINE);
        drawPix(ctx, ox, oy, cellSize, sx, sy, 2, 1, PAL.BRASS_HI);
        drawPix(ctx, ox, oy, cellSize, sx, sy + 1, 2, 2, PAL.SHELL_RED);
        drawPix(ctx, ox, oy, cellSize, sx, sy + 1, 1, 2, PAL.SHELL_RED_HI);
      }
    },

    _renderSparks: function _renderSparks(ctx) {
      const sparks = this.sparks;
      if (sparks.length === 0) {
        return;
      }

      ctx.save();
      for (let i = 0; i < sparks.length; i++) {
        const p = sparks[i];
        const alpha = p.maxLife > 0 ? Math.min(1, p.life / p.maxLife) : 1;
        const sz = p.size;
        const px = Math.round(p.x - sz * 0.5);
        const py = Math.round(p.y - sz * 0.5);

        ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = PAL.OUTLINE;
        ctx.fillRect(px - 1, py - 1, sz + 2, sz + 2);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(px, py, sz, sz);
      }
      ctx.restore();
    },

    render: function render(ctx, player, displayW, displayH, hudHeight) {
      if (!ctx) {
        return;
      }

      const cfg = Game.Config || {};
      const w = displayW || cfg.DISPLAY_W || 960;
      const h = displayH || cfg.DISPLAY_H || 600;
      const hudH = typeof hudHeight === 'number' ? hudHeight : DEFAULT_HUD_HEIGHT;
      const baseY = h - hudH;

      this._lastDisplayW = w;
      this._lastDisplayH = h;
      this._lastHudHeight = hudH;

      const bobPhase = player && Number.isFinite(player.bobPhase) ? player.bobPhase : 0;
      const walkAmount = player && Number.isFinite(player.walkAmount) ? player.walkAmount : 0;
      const isDead = Boolean(player && player.alive === false);

      // Integer pixel unit: exact 5px on 960x600 display
      const baseU = Math.max(2, Math.round(5 * (h / 600)));

      // 1. Walking figure-8 sway
      const swayX = Math.cos(bobPhase * 0.5) * 14 * walkAmount;
      const swayY = Math.abs(Math.sin(bobPhase * 0.5)) * 10 * walkAmount;

      // 2. Firing recoil, peak barrel lift & mid-cycle pump animation
      const kick = this.recoilKick;
      const blastPeak = kick > 0.55 ? (kick - 0.55) / 0.45 : 0;
      const isEjecting = this.fireAnim >= 0.20 && this.fireAnim <= 0.65;
      const pumpT = isEjecting
        ? Math.sin(((this.fireAnim - 0.20) / 0.45) * Math.PI)
        : 0;

      // Slight enlargement + downward recoil kick + brief muzzle lift on peak blast
      const scale = 1 + kick * 0.085;
      const u = baseU * scale;
      const recoilX = -pumpT * 4;
      const recoilY = Math.sin(kick * Math.PI) * 24 + kick * 12 + pumpT * 5;
      const barrelLiftY = -blastPeak * 2.0; // lifts barrel slightly on peak kick
      const pumpSlideY = Math.round(pumpT * 2.5);

      // Dry-fire tiny 3px click twitch
      const dryPhase = this.dryFireTimer > 0 ? (this.dryFireTimer / 0.16) * Math.PI * 2 : 0;
      const dryX = this.dryFireTimer > 0 ? Math.sin(dryPhase) * 1.5 : 0;
      const dryY = this.dryFireTimer > 0 ? Math.abs(Math.sin(dryPhase)) * 3 : 0;

      const deadDrop = isDead ? Math.round(baseU * 8) : 0;

      const ox = Math.round(w * 0.5 + swayX + recoilX + dryX);
      const oy = Math.round(baseY + swayY + recoilY + dryY + deadDrop);

      ctx.save();
      // Clip cleanly to the 3D viewport above the HUD bar so stock/wrist anchor seamlessly
      ctx.beginPath();
      ctx.rect(0, 0, w, baseY);
      ctx.clip();

      // Render active screen-space impact sparks first (behind muzzle flash/weapon)
      this._renderSparks(ctx);

      // Render vibrant pixel-art muzzle flash behind barrel front sight lip
      if (this.muzzleFlash > 0.12) {
        this._renderMuzzleFlash(ctx, ox, oy, u, barrelLiftY);
      }

      // Dynamic highlight tints during muzzle flash or pump ejection
      const flashLit = this.muzzleFlash > 0.15;
      const topSpec = flashLit ? PAL.FLASH_WARM : PAL.STEEL_SPEC;
      const midHighlight = flashLit ? PAL.STEEL_SHINE : PAL.STEEL_LIGHT;
      const bY = barrelLiftY;

      // =========================================================================
      // LAYER 1: HEAVY TWIN/VENTED BARREL + HEAT SHIELD + FRONT IRON SIGHT
      // =========================================================================

      // Heavy gunmetal barrel crown & twin muzzle bores (gy = -32 .. -29)
      drawPix(ctx, ox, oy, u, -5, -33 + bY, 10, 5, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, -4, -32 + bY, 8, 4, PAL.STEEL_MID);
      drawPix(ctx, ox, oy, u, -4, -32 + bY, 1, 4, PAL.STEEL_DARK);
      drawPix(ctx, ox, oy, u, 3, -32 + bY, 1, 4, PAL.STEEL_DARK);
      // Hollow dark twin muzzle mouths at top rim
      drawPix(ctx, ox, oy, u, -3, -32 + bY, 2, 1, PAL.BORE_DARK);
      drawPix(ctx, ox, oy, u, 1, -32 + bY, 2, 1, PAL.BORE_DARK);
      // Metallic barrel sheen stripes
      drawPix(ctx, ox, oy, u, -2, -31 + bY, 1, 3, midHighlight);
      drawPix(ctx, ox, oy, u, 0, -32 + bY, 1, 4, topSpec);
      drawPix(ctx, ox, oy, u, 1, -31 + bY, 1, 3, midHighlight);

      // Front iron sight blade perched cleanly atop the barrel crown (tip gy = -35 -> y ≈ 349)
      drawPix(ctx, ox, oy, u, -2, -35 + bY, 4, 3, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, -1, -34 + bY, 2, 2, PAL.STEEL_DARK);
      drawPix(ctx, ox, oy, u, -1, -34 + bY, 2, 1, PAL.SIGHT_GLOW);
      drawPix(ctx, ox, oy, u, -1, -34 + bY, 1, 1, PAL.SIGHT_HOT);
      drawPix(ctx, ox, oy, u, -1, -32 + bY, 2, 1, midHighlight);

      // Vented heat-shield barrel shroud (gy = -28 .. -18)
      drawPix(ctx, ox, oy, u, -6, -28 + bY, 12, 11, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, -5, -28 + bY, 10, 10, PAL.STEEL_MID);
      drawPix(ctx, ox, oy, u, -5, -28 + bY, 2, 10, PAL.STEEL_DARK);
      drawPix(ctx, ox, oy, u, 3, -28 + bY, 2, 10, PAL.STEEL_DARK);
      // Brushed center sight rib & metallic highlight streaks
      drawPix(ctx, ox, oy, u, -2, -28 + bY, 1, 10, midHighlight);
      drawPix(ctx, ox, oy, u, -1, -28 + bY, 1, 10, topSpec);
      drawPix(ctx, ox, oy, u, 1, -28 + bY, 1, 10, midHighlight);
      // 3 rows of dark cooling slots along both flanks of heat shield
      for (let vy = -26; vy <= -20; vy += 3) {
        drawPix(ctx, ox, oy, u, -4, vy + bY, 2, 1, PAL.BORE_DARK);
        drawPix(ctx, ox, oy, u, 2, vy + bY, 2, 1, PAL.BORE_DARK);
        drawPix(ctx, ox, oy, u, -4, vy + 1 + bY, 1, 1, PAL.STEEL_MID);
        drawPix(ctx, ox, oy, u, 3, vy + 1 + bY, 1, 1, PAL.STEEL_MID);
      }
      // Machined barrel clamp collar
      drawPix(ctx, ox, oy, u, -5, -19 + bY, 10, 1, PAL.STEEL_DARK);
      drawPix(ctx, ox, oy, u, -2, -19 + bY, 4, 1, midHighlight);

      // Underlying steel magazine tube & chrome pump action bars (seamless under recoil & pump slide)
      const shaftH = 9 - bY;
      drawPix(ctx, ox, oy, u, -6, -18 + bY, 12, shaftH, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, -5, -18 + bY, 10, shaftH, PAL.STEEL_MID);
      drawPix(ctx, ox, oy, u, -5, -18 + bY, 2, shaftH, PAL.STEEL_DARK);
      drawPix(ctx, ox, oy, u, 3, -18 + bY, 2, shaftH, PAL.STEEL_DARK);
      drawPix(ctx, ox, oy, u, -3, -18 + bY, 1, shaftH, PAL.STEEL_SHINE);
      drawPix(ctx, ox, oy, u, 2, -18 + bY, 1, shaftH, PAL.STEEL_SHINE);
      drawPix(ctx, ox, oy, u, -1, -18 + bY, 2, shaftH, topSpec);

      // =========================================================================
      // LAYER 2: WALNUT / TACTICAL RIBBED PUMP FOREND (slides during pump cycle)
      // =========================================================================
      const p = pumpSlideY;
      drawPix(ctx, ox, oy, u, -7, -18 + p, 14, 10, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, -6, -18 + p, 12, 9, PAL.WOOD_MID);
      drawPix(ctx, ox, oy, u, -6, -18 + p, 2, 9, PAL.WOOD_DARK);
      drawPix(ctx, ox, oy, u, 4, -18 + p, 2, 9, PAL.WOOD_DARK);
      drawPix(ctx, ox, oy, u, -3, -18 + p, 2, 9, PAL.WOOD_LIGHT);
      drawPix(ctx, ox, oy, u, -1, -18 + p, 2, 9, PAL.WOOD_HI);
      drawPix(ctx, ox, oy, u, 1, -18 + p, 2, 9, PAL.WOOD_LIGHT);
      // Ribbed horizontal grip grooves
      for (let ry = -16; ry <= -12; ry += 2) {
        drawPix(ctx, ox, oy, u, -5, ry + p, 10, 1, PAL.WOOD_DARK);
        drawPix(ctx, ox, oy, u, -3, ry - 1 + p, 5, 1, PAL.WOOD_HI);
      }
      // Upper steel saddle channel where barrel nests into forend
      drawPix(ctx, ox, oy, u, -2, -18 + p, 4, 2, PAL.STEEL_DARK);
      drawPix(ctx, ox, oy, u, -1, -18 + p, 2, 2, midHighlight);

      // =========================================================================
      // LAYER 3: HEAVY BEVELED STEEL RECEIVER + EJECTION PORT + RIVETS
      // =========================================================================
      drawPix(ctx, ox, oy, u, -9, -11, 18, 14, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, -8, -10, 16, 12, PAL.STEEL_MID);
      // Chamfered left/right steel walls
      drawPix(ctx, ox, oy, u, -8, -10, 2, 12, PAL.STEEL_DARK);
      drawPix(ctx, ox, oy, u, 6, -10, 2, 12, PAL.STEEL_DARK);
      // Top beveled receiver deck & specular highlights
      drawPix(ctx, ox, oy, u, -6, -10, 12, 2, midHighlight);
      drawPix(ctx, ox, oy, u, -4, -10, 8, 1, isEjecting || flashLit ? PAL.STEEL_SHINE : topSpec);
      // Vertical brushed steel sheen
      drawPix(ctx, ox, oy, u, -3, -8, 2, 10, PAL.STEEL_LIGHT);
      drawPix(ctx, ox, oy, u, -1, -8, 2, 10, isEjecting ? PAL.STEEL_SHINE : topSpec);
      drawPix(ctx, ox, oy, u, 2, -8, 1, 10, PAL.STEEL_LIGHT);
      // Rear sight notch aligning with front orange tritium blade
      drawPix(ctx, ox, oy, u, -3, -11, 1, 2, PAL.STEEL_SPEC);
      drawPix(ctx, ox, oy, u, 2, -11, 1, 2, PAL.STEEL_SPEC);
      drawPix(ctx, ox, oy, u, -1, -10, 2, 2, PAL.BORE_DARK);
      // Right-side ejection port & cycling bolt highlight
      drawPix(ctx, ox, oy, u, 4, -8, 3, 4, PAL.BORE_DARK);
      if (isEjecting) {
        drawPix(ctx, ox, oy, u, 4, -7, 3, 2, PAL.STEEL_SHINE);
        drawPix(ctx, ox, oy, u, 5, -6, 1, 1, PAL.BRASS_HI);
      } else {
        drawPix(ctx, ox, oy, u, 4, -7, 2, 2, PAL.STEEL_LIGHT);
      }
      // Receiver rivets & cross-pins
      drawPix(ctx, ox, oy, u, -6, -7, 1, 1, PAL.STEEL_SHINE);
      drawPix(ctx, ox, oy, u, -6, -3, 1, 1, PAL.BRASS);
      drawPix(ctx, ox, oy, u, 5, -2, 1, 1, PAL.BRASS);

      // =========================================================================
      // LAYER 4: LOWER WALNUT STOCK NECK (anchored deep past HUD top edge)
      // =========================================================================
      drawPix(ctx, ox, oy, u, -8, -2, 17, 10, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, -7, -1, 15, 9, PAL.WOOD_MID);
      drawPix(ctx, ox, oy, u, -7, -1, 3, 9, PAL.WOOD_DARK);
      drawPix(ctx, ox, oy, u, 5, -1, 3, 9, PAL.WOOD_DARK);
      drawPix(ctx, ox, oy, u, -3, -1, 3, 9, PAL.WOOD_LIGHT);
      drawPix(ctx, ox, oy, u, 0, -1, 2, 9, PAL.WOOD_HI);
      // Steel upper tang plate & brass screw
      drawPix(ctx, ox, oy, u, -2, -2, 4, 3, PAL.STEEL_DARK);
      drawPix(ctx, ox, oy, u, -1, -2, 2, 2, PAL.STEEL_LIGHT);
      drawPix(ctx, ox, oy, u, 0, -1, 1, 1, PAL.BRASS);

      // =========================================================================
      // LAYER 5: LEFT ARMORED GLOVED HAND GRIPPING PUMP + RIGHT SUPPORTING HAND
      // =========================================================================
      // Left wrist / tactical cuff entering cleanly from lower-left
      drawPix(ctx, ox, oy, u, -18, -5 + p, 12, 13, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, -17, -4 + p, 10, 11, PAL.GLOVE_DARK);
      drawPix(ctx, ox, oy, u, -15, -4 + p, 6, 10, PAL.GLOVE_MID);
      drawPix(ctx, ox, oy, u, -16, -1 + p, 8, 2, PAL.GLOVE_LIGHT);
      drawPix(ctx, ox, oy, u, -12, -1 + p, 2, 2, PAL.BRASS);

      // Left armored glove gripping side of pump forend & receiver
      drawPix(ctx, ox, oy, u, -13, -15 + p, 9, 12, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, -12, -14 + p, 7, 10, PAL.GLOVE_MID);
      drawPix(ctx, ox, oy, u, -12, -7 + p, 7, 3, PAL.GLOVE_DARK);
      // Curled armored fingers + knuckle plates
      drawPix(ctx, ox, oy, u, -10, -14 + p, 5, 2, PAL.GLOVE_LIGHT);
      drawPix(ctx, ox, oy, u, -10, -14 + p, 2, 2, PAL.KNUCKLE);
      drawPix(ctx, ox, oy, u, -10, -12 + p, 5, 1, PAL.GLOVE_DARK);

      drawPix(ctx, ox, oy, u, -11, -11 + p, 6, 2, PAL.GLOVE_LIGHT);
      drawPix(ctx, ox, oy, u, -11, -11 + p, 2, 2, PAL.KNUCKLE);
      drawPix(ctx, ox, oy, u, -11, -9 + p, 6, 1, PAL.GLOVE_DARK);

      drawPix(ctx, ox, oy, u, -10, -8 + p, 5, 2, PAL.GLOVE_LIGHT);
      drawPix(ctx, ox, oy, u, -10, -8 + p, 2, 2, PAL.KNUCKLE);
      drawPix(ctx, ox, oy, u, -10, -6 + p, 5, 1, PAL.GLOVE_DARK);

      // Thumb bracing upper-left pump shoulder
      drawPix(ctx, ox, oy, u, -7, -15 + p, 3, 2, PAL.GLOVE_LIGHT);
      drawPix(ctx, ox, oy, u, -6, -15 + p, 1, 1, PAL.KNUCKLE);

      // Supporting right armored glove resting on lower-right stock shoulder
      drawPix(ctx, ox, oy, u, 5, -3, 10, 11, PAL.OUTLINE);
      drawPix(ctx, ox, oy, u, 6, -2, 8, 9, PAL.GLOVE_MID);
      drawPix(ctx, ox, oy, u, 11, -2, 3, 9, PAL.GLOVE_DARK);
      drawPix(ctx, ox, oy, u, 6, -2, 3, 2, PAL.KNUCKLE);
      drawPix(ctx, ox, oy, u, 7, 1, 5, 2, PAL.GLOVE_LIGHT);

      // Ejected brass/red shotgun shell arcing right during mid-fireAnim (0.20..0.65)
      this._renderShellCasing(ctx, ox, oy, u);

      ctx.restore();
    }
  };

  Weapon.reset();

  Game.Weapon = Weapon;
})(window);
