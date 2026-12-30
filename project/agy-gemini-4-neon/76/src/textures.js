/**
 * 程序化高精度硅晶版图、CoWoS-L 中介层、基板与各向异性拉丝金属纹理生成器
 * 全部采用确定性伪随机序列，保证每次渲染与视频逐帧导出画面完全一致
 */
import * as THREE from 'three';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { canvas: c, ctx: c.getContext('2d') };
}

/**
 * Blackwell 单枚计算晶粒光刻版图纹理（双晶粒镜像排布）
 * 通道编码：
 * - R: 建筑宏观区块/光栅微浮雕密度
 * - G: SM 计算核心窗口与夜城脉络（用于夜城与算力点亮）
 * - B: 中央 L2 缓存干道、HBM PHY 接口与 NV-HBI 接缝高速通道
 */
export function createDieMaps() {
  const S = 1024;
  const rand = mulberry32(2002026);
  const { canvas, ctx } = makeCanvas(S, S);

  // 基底硅晶光栅
  ctx.fillStyle = 'rgb(28, 12, 16)';
  ctx.fillRect(0, 0, S, S);

  // 极细光刻背景网格（衍射光栅质感）
  ctx.strokeStyle = 'rgba(72, 24, 30, 0.45)';
  ctx.lineWidth = 1;
  for (let i = 0; i < S; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i + 0.5, 0);
    ctx.lineTo(i + 0.5, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i + 0.5);
    ctx.lineTo(S, i + 0.5);
    ctx.stroke();
  }

  // 外侧（x 靠近 0）为 HBM3e 显存控制器 PHY 带；内侧（x 靠近 S）为 NV-HBI 双晶粒接缝 PHY 带
  const hbmBandW = 92;
  const seamBandW = 96;
  const coreX0 = hbmBandW + 18;
  const coreX1 = S - seamBandW - 18;
  const coreW = coreX1 - coreX0;

  // 1) HBM3e PHY 显存接口带（左侧 4 组对称控制器，编码到 B 通道）
  for (let s = 0; s < 4; s++) {
    const sy = 28 + s * 246;
    const sh = 220;
    ctx.fillStyle = 'rgb(95, 42, 195)';
    ctx.fillRect(16, sy, hbmBandW - 22, sh);
    // 内部精密微总线
    for (let k = 0; k < 18; k++) {
      const ly = sy + 8 + k * 11.4;
      ctx.fillStyle = k % 2 === 0 ? 'rgb(165, 90, 248)' : 'rgb(60, 25, 130)';
      ctx.fillRect(22, ly, hbmBandW - 34, 5);
    }
    // 向内延伸的横贯走线
    ctx.fillStyle = 'rgb(110, 70, 230)';
    ctx.fillRect(hbmBandW - 6, sy + 24, 24, sh - 48);
  }

  // 2) NV-HBI 双晶粒接缝高速互联带（右侧，密集垂直与横向互联阵列）
  ctx.fillStyle = 'rgb(130, 62, 235)';
  ctx.fillRect(S - seamBandW, 20, seamBandW - 10, S - 40);
  for (let row = 0; row < 48; row++) {
    const ry = 28 + row * 20.2;
    const bright = row % 3 === 0 ? 255 : 185;
    ctx.fillStyle = `rgb(${bright}, ${Math.floor(bright * 0.55)}, 255)`;
    ctx.fillRect(S - seamBandW + 8, ry, seamBandW - 26, 9);
    // 接缝焊盘微点
    ctx.fillStyle = 'rgb(255, 180, 255)';
    ctx.fillRect(S - 18, ry + 2, 12, 5);
  }

  // 3) 中央横向 L2 共享缓存脊柱（将晶粒分为上下对称两大计算城区）
  const l2Y = S * 0.5 - 58;
  const l2H = 116;
  ctx.fillStyle = 'rgb(115, 78, 220)';
  ctx.fillRect(coreX0, l2Y, coreW, l2H);
  // L2 SRAM 阵列细格
  const l2Cols = 16;
  const l2CellW = coreW / l2Cols;
  for (let c = 0; c < l2Cols; c++) {
    const cx = coreX0 + c * l2CellW + 3;
    ctx.fillStyle = 'rgb(185, 130, 252)';
    ctx.fillRect(cx, l2Y + 8, l2CellW - 6, 44);
    ctx.fillRect(cx, l2Y + 64, l2CellW - 6, 44);
    // 中心总干道
    ctx.fillStyle = 'rgb(235, 195, 255)';
    ctx.fillRect(cx, l2Y + 55, l2CellW - 4, 6);
  }

  // 4) 上下两半共 8 个 GPC 计算大区（每半 4 列 × 1 大区，内部含 TPC / SM / Tensor Core 微建筑群）
  const drawHalf = (yStart, yEnd) => {
    const halfH = yEnd - yStart;
    const gpcCols = 4;
    const gpcGap = 14;
    const gpcW = (coreW - gpcGap * (gpcCols - 1)) / gpcCols;

    for (let g = 0; g < gpcCols; g++) {
      const gx = coreX0 + g * (gpcW + gpcGap);
      // GPC 外框（城市街区主干道）
      ctx.fillStyle = 'rgb(64, 34, 48)';
      ctx.fillRect(gx, yStart, gpcW, halfH);
      ctx.strokeStyle = 'rgb(175, 145, 195)';
      ctx.lineWidth = 2;
      ctx.strokeRect(gx + 1, yStart + 1, gpcW - 2, halfH - 2);

      // 每个 GPC 内含 2 × 5 个 SM 单元建筑块
      const smCols = 2;
      const smRows = 5;
      const pad = 8;
      const smGapX = 8;
      const smGapY = 8;
      const smW = (gpcW - pad * 2 - smGapX * (smCols - 1)) / smCols;
      const smH = (halfH - pad * 2 - smGapY * (smRows - 1)) / smRows;

      for (let r = 0; r < smRows; r++) {
        for (let c = 0; c < smCols; c++) {
          const sx = gx + pad + c * (smW + smGapX);
          const sy = yStart + pad + r * (smH + smGapY);

          // SM 基底
          const baseR = 95 + Math.floor(rand() * 45);
          ctx.fillStyle = `rgb(${baseR}, 75, 58)`;
          ctx.fillRect(sx, sy, smW, smH);

          // SM 内四象限 Tensor / CUDA 核心窗格（高 G 值，夜间城市万家灯火感）
          const qGap = 4;
          const qw = (smW - qGap * 3) / 2;
          const qh = (smH - qGap * 3) / 2;
          for (let qy = 0; qy < 2; qy++) {
            for (let qx = 0; qx < 2; qx++) {
              const bx = sx + qGap + qx * (qw + qGap);
              const by = sy + qGap + qy * (qh + qGap);
              const lit = Math.floor(155 + rand() * 100);
              const relief = Math.floor(165 + rand() * 85);
              ctx.fillStyle = `rgb(${relief}, ${lit}, 72)`;
              ctx.fillRect(bx, by, qw, qh);

              // 更细微的子核心矩阵纹路
              ctx.fillStyle = `rgb(240, ${Math.min(255, lit + 35)}, 115)`;
              const microCols = 4;
              const mw = (qw - 5) / microCols;
              for (let m = 0; m < microCols; m++) {
                if (rand() > 0.15) {
                  ctx.fillRect(bx + 2 + m * (mw + 0.8), by + 3, Math.max(1.5, mw - 1.5), qh - 6);
                }
              }
            }
          }
        }
      }

      // GPC 纵向动脉总线
      ctx.fillStyle = 'rgb(210, 170, 240)';
      ctx.fillRect(gx + gpcW * 0.5 - 1.5, yStart, 3, halfH);
    }
  };

  drawHalf(22, l2Y - 14);
  drawHalf(l2Y + l2H + 14, S - 22);

  // 顶部与底部 PCIe / NVLink 高速 IO 边带
  ctx.fillStyle = 'rgb(140, 88, 185)';
  ctx.fillRect(coreX0, 4, coreW, 12);
  ctx.fillRect(coreX0, S - 16, coreW, 12);

  const floorplanMap = new THREE.CanvasTexture(canvas);
  floorplanMap.wrapS = THREE.ClampToEdgeWrapping;
  floorplanMap.wrapT = THREE.ClampToEdgeWrapping;
  floorplanMap.anisotropy = 8;
  floorplanMap.needsUpdate = true;

  return { floorplanMap };
}

/**
 * CoWoS-L 硅中介层与 LSI 局部硅桥走线纹理
 */
export function createInterposerMap() {
  const W = 1024;
  const H = 1024;
  const { canvas, ctx } = makeCanvas(W, H);

  // 深黑曜石中介层基底
  ctx.fillStyle = '#090e12';
  ctx.fillRect(0, 0, W, H);

  // 微细 RDL 介电层纹理
  ctx.strokeStyle = 'rgba(130, 155, 165, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 0; i < W; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(W, i);
    ctx.stroke();
  }

  // 中央 NV-HBI LSI 硅桥（横跨左右两枚晶粒的精密黄金微通道）
  const bridgeX = W * 0.44;
  const bridgeW = W * 0.12;
  ctx.fillStyle = '#141d22';
  ctx.fillRect(bridgeX, 130, bridgeW, H - 260);
  ctx.strokeStyle = 'rgba(217, 162, 95, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(bridgeX, 130, bridgeW, H - 260);

  for (let y = 148; y < H - 148; y += 9) {
    const isAccent = (y % 27) < 9;
    ctx.strokeStyle = isAccent ? 'rgba(118, 230, 73, 0.82)' : 'rgba(217, 162, 95, 0.72)';
    ctx.lineWidth = isAccent ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(bridgeX - 28, y);
    ctx.lineTo(bridgeX + bridgeW + 28, y);
    ctx.stroke();
  }

  // 左右两侧各 4 组 HBM3e 到计算晶粒的扇形金铜总线
  const drawHbmTraces = (isRight) => {
    const xOuter = isRight ? W - 46 : 46;
    const xInner = isRight ? W - 210 : 210;
    const xDie = isRight ? W - 320 : 320;
    for (let s = 0; s < 4; s++) {
      const yTop = 128 + s * 198;
      const bandH = 166;
      // 焊盘阵
      ctx.fillStyle = 'rgba(217, 162, 95, 0.22)';
      ctx.fillRect(Math.min(xOuter, xInner), yTop, Math.abs(xInner - xOuter), bandH);
      for (let k = 0; k < 14; k++) {
        const y0 = yTop + 10 + k * 11;
        const y1 = y0 + (k - 6.5) * 1.4;
        ctx.strokeStyle = k % 3 === 0 ? 'rgba(118, 230, 73, 0.75)' : 'rgba(217, 162, 95, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(xOuter, y0);
        ctx.lineTo(xInner, y0);
        ctx.lineTo(xDie, y1);
        ctx.stroke();
      }
    }
  };
  drawHbmTraces(false);
  drawHbmTraces(true);

  // 周边铜金电源环
  ctx.strokeStyle = 'rgba(217, 162, 95, 0.42)';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, W - 48, H - 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * BGA 有机封装基板纹理（深墨绿黑曜石阻焊层 + 精密铜金扇出走线）
 */
export function createSubstrateMap() {
  const S = 1024;
  const { canvas, ctx } = makeCanvas(S, S);

  ctx.fillStyle = '#081310';
  ctx.fillRect(0, 0, S, S);

  // 微弱精密阻焊布线纹理
  ctx.strokeStyle = 'rgba(118, 230, 73, 0.11)';
  ctx.lineWidth = 1.2;
  for (let i = 48; i < S - 48; i += 20) {
    ctx.beginPath();
    ctx.moveTo(i, 36);
    ctx.lineTo(i, S - 36);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(36, i);
    ctx.lineTo(S - 36, i);
    ctx.stroke();
  }

  // 四角 45 度高速差分逃逸走线
  ctx.strokeStyle = 'rgba(217, 162, 95, 0.34)';
  ctx.lineWidth = 1.6;
  for (let d = 32; d < 180; d += 12) {
    ctx.beginPath();
    ctx.moveTo(28, d);
    ctx.lineTo(d, 28);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(S - 28, d);
    ctx.lineTo(S - d, 28);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(28, S - d);
    ctx.lineTo(d, S - 28);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(S - 28, S - d);
    ctx.lineTo(S - d, S - 28);
    ctx.stroke();
  }

  // 金色外框与 Pin-1 光学定位三角
  ctx.strokeStyle = 'rgba(217, 162, 95, 0.58)';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, S - 36, S - 36);

  ctx.fillStyle = '#e5b56d';
  ctx.beginPath();
  ctx.moveTo(34, S - 34);
  ctx.lineTo(78, S - 34);
  ctx.lineTo(34, S - 78);
  ctx.closePath();
  ctx.fill();

  // 精密对位靶标
  const drawFiducial = (x, y) => {
    ctx.strokeStyle = '#d9a25f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f6d5a3';
    ctx.beginPath();
    ctx.arc(x, y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  };
  drawFiducial(44, 44);
  drawFiducial(S - 44, 44);
  drawFiducial(S - 44, S - 44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 各向异性拉丝金属粗糙度/法线微纹（用于散热冷板、钛金属加强框、NVL72 机柜门板）
 */
export function createBrushedMetalMap() {
  const W = 512;
  const H = 512;
  const rand = mulberry32(9001);
  const { canvas, ctx } = makeCanvas(W, H);

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y++) {
    const v = 104 + Math.floor(rand() * 48);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, W, 1);
  }
  for (let k = 0; k < 240; k++) {
    const y = Math.floor(rand() * H);
    const v = rand() > 0.5 ? 175 : 75;
    ctx.fillStyle = `rgba(${v},${v},${v},0.32)`;
    ctx.fillRect(0, y, W, 1 + Math.floor(rand() * 2));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}
