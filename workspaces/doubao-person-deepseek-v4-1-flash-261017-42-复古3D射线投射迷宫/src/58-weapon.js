/* ============================================================
   58-weapon.js — 屏幕底部中央的像素风复古泵动霰弹枪
   · 80×64 逻辑像素网格（×2 = 160×128 像素）程序化绘制：双管、准星、
     铜箍、木质护木与枪托、皮革手套
   · 待机随步伐晃动（bob）、开火后坐力（recoil）与枪口火光（flash + 辉光）
   · 由 60-game.js 接入渲染器的 overlayPass，直接画在 480×270 低分辨率画布上，
     与像素纹理保持同一像素颗粒感
   ============================================================ */

class Weapon {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 160;
    this.canvas.height = 128;
    this.sctx = this.canvas.getContext('2d');
    this.buildSprite();
    this.cooldownMax = 0.30;
    this.flashDur = 0.085;
    this.cooldown = 0;
    this.recoil = 0;
    this.flashTimer = 0;
    this.flashSeed = 7;
    this.bobX = 0;
    this.bobY = 0;
    this.shotsFired = 0;
    this.muzzle = { x: 80, y: 12 };
  }

  buildSprite() {
    const c = this.sctx;
    c.clearRect(0, 0, 160, 128);
    const B = function (x, y, w, h, col) { c.fillStyle = col; c.fillRect(x * 2, y * 2, w * 2, h * 2); };
    const OUT = '#0b0910';
    const ST = '#48536a', ST_L = '#7e8ca6', ST_H = '#b9c6da', ST_D = '#2a3140';
    const WD = '#7c4a29', WD_L = '#a3683a', WD_D = '#4f2c17';
    const BR = '#d8a648', BR_L = '#ffe9a6', BR_D = '#8f6522';
    const GL = '#6b4a33', GL_L = '#8f6849', GL_D = '#3c2818';
    const BLK = '#07060b';

    /* ---- 准星 ---- */
    B(39, 1, 2, 3, BR); B(39, 1, 1, 3, BR_L); B(38, 4, 4, 1, OUT);

    /* ---- 左枪管 ---- */
    B(27, 4, 12, 30, OUT);
    B(28, 5, 10, 28, ST);
    B(29, 6, 2, 26, ST_L); B(29, 7, 1, 10, ST_H);
    B(35, 5, 2, 28, ST_D);
    B(30, 6, 5, 5, BLK); B(30, 11, 5, 1, ST_D); B(29, 5, 7, 1, ST_H);
    /* ---- 右枪管 ---- */
    B(41, 4, 12, 30, OUT);
    B(42, 5, 10, 28, ST);
    B(43, 6, 2, 26, ST_L); B(43, 7, 1, 10, ST_H);
    B(49, 5, 2, 28, ST_D);
    B(44, 6, 5, 5, BLK); B(44, 11, 5, 1, ST_D); B(43, 5, 7, 1, ST_H);
    /* ---- 两管之间的肋条 ---- */
    B(39, 6, 2, 27, ST_D); B(39, 7, 1, 25, ST); B(39, 5, 2, 1, OUT);

    /* ---- 铜箍（横跨双管） ---- */
    B(26, 25, 28, 5, OUT);
    B(27, 26, 26, 3, BR); B(27, 26, 26, 1, BR_L); B(27, 28, 26, 1, BR_D);
    B(29, 27, 2, 1, OUT); B(50, 27, 2, 1, OUT);

    /* ---- 木质护木（泵动握把） ---- */
    B(24, 30, 32, 12, OUT);
    B(25, 31, 30, 10, WD);
    B(25, 31, 30, 1, WD_D); B(25, 40, 30, 1, WD_L);
    B(30, 32, 1, 8, WD_D); B(35, 32, 1, 8, WD_D); B(40, 32, 1, 8, WD_D); B(45, 32, 1, 8, WD_D); B(50, 32, 1, 8, WD_D);
    B(32, 32, 2, 8, WD_L); B(42, 32, 2, 8, WD_L); B(47, 32, 2, 8, WD_L);

    /* ---- 机匣 ---- */
    B(19, 42, 42, 12, OUT);
    B(20, 43, 40, 10, ST);
    B(21, 43, 38, 2, ST_L); B(20, 51, 40, 2, ST_D);
    B(20, 45, 1, 6, ST_L); B(59, 45, 1, 6, ST_D);
    /* 抛壳口 */
    B(44, 44, 11, 1, ST_L); B(45, 45, 9, 4, BLK); B(45, 49, 9, 1, ST_D);
    /* 铆钉 */
    B(23, 45, 2, 2, ST_D); B(23, 49, 2, 2, ST_D); B(55, 45, 2, 2, ST_D); B(55, 49, 2, 2, ST_D);
    /* 黄铜铭牌 */
    B(30, 46, 10, 5, OUT); B(31, 46, 8, 4, BR); B(31, 46, 6, 1, BR_L); B(32, 47, 6, 2, BR_D); B(34, 47, 2, 2, BR);

    /* ---- 枪托（向画面底部阶梯加宽） ---- */
    B(23, 54, 34, 5, OUT); B(24, 55, 32, 3, WD);
    B(27, 55, 2, 3, WD_L); B(34, 55, 1, 3, WD_D); B(41, 55, 2, 3, WD_L); B(50, 55, 1, 3, WD_D);
    B(21, 59, 38, 5, OUT); B(22, 60, 36, 3, WD);
    B(25, 60, 2, 3, WD_L); B(32, 60, 2, 3, WD_D); B(40, 60, 2, 3, WD_L); B(48, 60, 1, 3, WD_D); B(52, 60, 2, 3, WD_L);
    B(22, 62, 36, 2, ST_D); B(22, 62, 36, 1, ST);

    /* ---- 左手手套（握住护木） ---- */
    B(6, 48, 6, 10, OUT); B(7, 49, 4, 8, GL_D); B(7, 49, 1, 8, GL);
    B(8, 36, 16, 20, OUT);
    B(9, 37, 14, 18, GL);
    B(10, 38, 4, 10, GL_L); B(19, 45, 4, 10, GL_D);
    B(9, 43, 14, 1, GL_D); B(9, 49, 14, 1, GL_D);
    /* 手指绕过护木左侧 */
    B(21, 32, 10, 13, OUT);
    for (let i = 0; i < 4; i++) {
      B(22, 33 + i * 3, 8, 2, GL);
      B(22, 33 + i * 3, 8, 1, GL_L);
    }

    /* ---- 右手手套（握枪托右侧） ---- */
    B(64, 54, 8, 10, OUT); B(65, 55, 6, 8, GL_D); B(65, 55, 1, 8, GL);
    B(51, 46, 17, 18, OUT);
    B(52, 47, 15, 16, GL);
    B(53, 48, 4, 10, GL_L); B(63, 52, 4, 11, GL_D);
    B(52, 53, 15, 1, GL_D); B(52, 58, 15, 1, GL_D); B(52, 62, 15, 1, GL_D);
  }

  canFire() { return this.cooldown <= 0; }

  /* 开火：进入冷却 + 后坐力 + 枪口火光 */
  trigger() {
    this.cooldown = this.cooldownMax;
    this.recoil = 1;
    this.flashTimer = this.flashDur;
    this.flashSeed = (this.flashSeed * 16807 + 12345) % 2147483647;
    this.shotsFired++;
  }

  /* 空仓挂机：轻微扳机动作，无火光 */
  dryClick() {
    this.recoil = Math.max(this.recoil, 0.28);
  }

  reset() {
    this.cooldown = 0;
    this.recoil = 0;
    this.flashTimer = 0;
    this.bobX = 0;
    this.bobY = 0;
    this.shotsFired = 0;
  }

  update(dt, player) {
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.recoil *= Math.exp(-dt * 11);
    if (this.recoil < 0.01) this.recoil = 0;
    const amt = player ? (player.bobAmount || 0) : 0;
    const ph = player ? (player.bobPhase || 0) : 0;
    this.bobX = Math.sin(ph) * 7 * amt;
    this.bobY = Math.abs(Math.cos(ph)) * 6 * amt;
  }

  /* 当前武器在 480×270 帧缓冲中的左上角与枪口坐标 */
  get muzzleScreen() {
    const gx = Math.round((W - this.canvas.width) / 2 + this.bobX + this.recoil * 3);
    const gy = Math.round(H - this.canvas.height + this.bobY + this.recoil * 18);
    return { gunX: gx, gunY: gy, x: gx + this.muzzle.x, y: gy + this.muzzle.y };
  }

  draw(ctx) {
    const m = this.muzzleScreen;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, m.gunX, m.gunY);
    if (this.flashTimer > 0) this.drawFlash(ctx, m.x, m.y);
    ctx.restore();
  }

  drawFlash(ctx, mx, my) {
    const t = clamp(this.flashTimer / this.flashDur, 0, 1);
    const R = 12 + 20 * t;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(mx, my, 1, mx, my, 72);
    glow.addColorStop(0, 'rgba(255,224,140,' + (0.20 + 0.55 * t).toFixed(3) + ')');
    glow.addColorStop(0.4, 'rgba(255,150,50,' + (0.30 * t).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(mx - 72, my - 72, 144, 144);
    /* 星芒（由确定性种子决定朝向抖动） */
    const jitter = (this.flashSeed % 97) * 0.01;
    for (let i = 0; i < 9; i++) {
      const ang = jitter + i * (TAU / 9) + (i % 2) * 0.21;
      const len = R * (i % 2 === 0 ? 1 : 0.55);
      const wid = i % 2 === 0 ? 3.6 : 2.2;
      const bx = mx + Math.cos(ang) * 2, by = my + Math.sin(ang) * 2;
      const tx = mx + Math.cos(ang) * len, ty = my + Math.sin(ang) * len;
      const nx = Math.cos(ang + Math.PI / 2) * wid, ny = Math.sin(ang + Math.PI / 2) * wid;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(bx + nx, by + ny);
      ctx.lineTo(bx - nx, by - ny);
      ctx.closePath();
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,214,110,0.95)' : 'rgba(255,166,60,0.85)';
      ctx.fill();
    }
    /* 白热核心 */
    ctx.beginPath();
    ctx.arc(mx, my, R * 0.36, 0, TAU);
    ctx.fillStyle = 'rgba(255,250,228,0.98)';
    ctx.fill();
    ctx.restore();
  }
}