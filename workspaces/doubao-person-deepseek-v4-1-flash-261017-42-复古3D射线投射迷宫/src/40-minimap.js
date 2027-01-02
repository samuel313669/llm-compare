/* ============================================================
   40-minimap.js — 右上角实时透明小地图
   · 半透明地面 + 按墙体类型着色的砖石轮廓（整张地图 24×24 缩放到 216×216）
   · 金色视野扇形（按相机平面 FOV_PLANE 计算半角，随玩家朝向旋转）
   · 玩家位置亮点 + 朝向箭头；出口闸门脉冲标记（封印红 / 开启绿）
   ============================================================ */

const MINIMAP_WALL_RGB = {
  1: [136, 88, 66],   // 砖墙
  2: [108, 112, 122], // 石墙
  3: [92, 130, 86],   // 苔石墙
  4: [86, 108, 138],  // 铁墙
  5: [192, 78, 54],   // 封印闸门
  6: [76, 214, 150],  // 开启传送门
};
const MINIMAP_WALL_ALPHA = 0.88;
const MINIMAP_FLOOR_RGBA = 'rgba(22, 18, 38, 0.32)';

class Minimap {
  constructor(canvas, map) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.map = map;
    this.size = canvas.width;
    this.cell = canvas.width / map.width;
    this.fovRadius = this.cell * 4.4;
    this.playerDotRadius = Math.max(2.2, this.cell * 0.3);
    this.wedge = { half: Math.atan(FOV_PLANE), radius: this.fovRadius };
    this.renderCount = 0;
    this.lastPlayer = { x: 0, y: 0, angle: 0 };
  }

  render(player, opts) {
    const ctx = this.ctx, map = this.map, cell = this.cell, w = this.size, grid = map.grid;
    const exitUnlocked = !!(opts && opts.exitUnlocked);
    ctx.clearRect(0, 0, w, w);

    /* 地面：半透明底色（小地图整体可透视出背后的 3D 画面） */
    ctx.fillStyle = MINIMAP_FLOOR_RGBA;
    ctx.fillRect(0, 0, w, w);

    /* 墙体：按类型着色 + 1px 高光/暗边，像素风 */
    for (let r = 0; r < map.height; r++) {
      for (let c = 0; c < map.width; c++) {
        let id = grid[r * map.width + c];
        if (id === 0) continue;
        if (id === 5 && exitUnlocked) id = 6;
        const rgb = MINIMAP_WALL_RGB[id] || [120, 120, 120];
        const x = c * cell, y = r * cell;
        ctx.fillStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + MINIMAP_WALL_ALPHA + ')';
        ctx.fillRect(x, y, cell, cell);
        ctx.fillStyle = 'rgba(255,255,255,0.13)';
        ctx.fillRect(x, y, cell, 1);
        ctx.fillRect(x, y, 1, cell);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x, (r + 1) * cell - 1, cell, 1);
        ctx.fillRect((c + 1) * cell - 1, y, 1, cell);
      }
    }

    /* 出口闸门标记（脉冲描边 + 菱形标） */
    const ex = map.exit;
    const pulse = 0.5 + 0.5 * Math.abs(Math.sin(this.renderCount * 0.09));
    const ecx = (ex.c + 0.5) * cell, ecy = (ex.r + 0.5) * cell;
    ctx.save();
    ctx.strokeStyle = exitUnlocked
      ? 'rgba(125,255,190,' + (0.55 + 0.45 * pulse).toFixed(3) + ')'
      : 'rgba(255,150,110,' + (0.45 + 0.40 * pulse).toFixed(3) + ')';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(ex.c * cell + 0.8, ex.r * cell + 0.8, cell - 1.6, cell - 1.6);
    ctx.fillStyle = exitUnlocked ? '#9bffd0' : '#ffb08a';
    ctx.beginPath();
    ctx.moveTo(ecx, ecy - cell * 0.30);
    ctx.lineTo(ecx + cell * 0.30, ecy);
    ctx.lineTo(ecx, ecy + cell * 0.30);
    ctx.lineTo(ecx - cell * 0.30, ecy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* 视野扇形（与 3D 相机同一 FOV_PLANE → 半角 atan(FOV_PLANE)） */
    const px = player.x * cell, py = player.y * cell, a = player.angle;
    const half = this.wedge.half, R = this.fovRadius;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, R, a - half, a + half);
    ctx.closePath();
    const grad = ctx.createRadialGradient(px, py, 1, px, py, R);
    grad.addColorStop(0, 'rgba(255,230,150,0.52)');
    grad.addColorStop(0.45, 'rgba(255,204,100,0.30)');
    grad.addColorStop(0.8, 'rgba(255,190,80,0.12)');
    grad.addColorStop(1, 'rgba(255,180,70,0.0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,224,150,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a - half) * R, py + Math.sin(a - half) * R);
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.cos(a + half) * R, py + Math.sin(a + half) * R);
    ctx.stroke();
    ctx.restore();

    /* 玩家位置亮点 + 朝向小箭头 */
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, this.playerDotRadius, 0, TAU);
    ctx.fillStyle = '#fff1b8';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(24,12,2,0.95)';
    ctx.stroke();
    const tipR = this.playerDotRadius + 3.8;
    const baseR = this.playerDotRadius + 0.9;
    ctx.beginPath();
    ctx.moveTo(px + Math.cos(a) * tipR, py + Math.sin(a) * tipR);
    ctx.lineTo(px + Math.cos(a + 2.45) * baseR, py + Math.sin(a + 2.45) * baseR);
    ctx.lineTo(px + Math.cos(a - 2.45) * baseR, py + Math.sin(a - 2.45) * baseR);
    ctx.closePath();
    ctx.fillStyle = '#ffd35c';
    ctx.fill();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = 'rgba(24,12,2,0.9)';
    ctx.stroke();
    ctx.restore();

    this.lastPlayer = { x: player.x, y: player.y, angle: player.angle };
    this.renderCount++;
  }

  pixelAt(px, py) {
    const x = Math.floor(px), y = Math.floor(py);
    if (x < 0 || y < 0 || x >= this.size || y >= this.size) return [0, 0, 0, 0];
    const d = this.ctx.getImageData(x, y, 1, 1).data;
    return [d[0], d[1], d[2], d[3]];
  }

  fovInfo() {
    const halfDeg = Math.atan(FOV_PLANE) * 180 / Math.PI;
    return {
      halfAngleDeg: +halfDeg.toFixed(2),
      totalAngleDeg: +(halfDeg * 2).toFixed(2),
      radiusPx: +this.fovRadius.toFixed(2),
      radiusCells: +(this.fovRadius / this.cell).toFixed(2),
      cellPx: this.cell,
      sizePx: this.size,
      renderCount: this.renderCount,
    };
  }
}