/* ============================================================
   50-render.js — 手写 DDA 射线投射渲染器（纯 Canvas 2D + Uint32 帧缓冲）
   · DDA 网格步进求交，垂直距离（perpWallDist）投影 —— 杜绝鱼眼畸变
   · 四朝向墙面明暗（FACE_SHADES）+ 距离雾效
   · 逐行投射的地板 / 天花板透视贴图
   · 每列记录 Z-Buffer，供精灵（敌人 / 拾取物）深度遮挡
   ============================================================ */

/* 纯函数 DDA：从 (px,py) 沿 (rdx,rdy) 步进直到撞墙 */
function castRay(map, px, py, rdx, rdy) {
  let mapX = Math.floor(px);
  let mapY = Math.floor(py);
  const mw = map.width, mh = map.height, grid = map.grid;
  const deltaX = rdx === 0 ? 1e30 : Math.abs(1 / rdx);
  const deltaY = rdy === 0 ? 1e30 : Math.abs(1 / rdy);
  let stepX, stepY, sideDistX, sideDistY;
  if (rdx < 0) { stepX = -1; sideDistX = (px - mapX) * deltaX; }
  else { stepX = 1; sideDistX = (mapX + 1 - px) * deltaX; }
  if (rdy < 0) { stepY = -1; sideDistY = (py - mapY) * deltaY; }
  else { stepY = 1; sideDistY = (mapY + 1 - py) * deltaY; }

  let side = 0, hit = 0, guard = 0;
  while (guard++ < 256) {
    if (sideDistX < sideDistY) { sideDistX += deltaX; mapX += stepX; side = 0; }
    else { sideDistY += deltaY; mapY += stepY; side = 1; }
    if (mapX < 0 || mapY < 0 || mapX >= mw || mapY >= mh) { hit = 2; break; }
    hit = grid[mapY * mw + mapX];
    if (hit !== 0) break;
  }

  let dist = side === 0 ? sideDistX - deltaX : sideDistY - deltaY;
  if (!(dist > 0.0001)) dist = 0.0001;

  let wallX = side === 0 ? py + dist * rdy : px + dist * rdx;
  wallX -= Math.floor(wallX);
  let texX = (wallX * TEX_SIZE) | 0;
  if (texX < 0) texX = 0; else if (texX > TEX_SIZE - 1) texX = TEX_SIZE - 1;
  if (side === 0 && rdx > 0) texX = TEX_SIZE - 1 - texX;
  if (side === 1 && rdy < 0) texX = TEX_SIZE - 1 - texX;

  const face = side === 0 ? (rdx > 0 ? 0 : 1) : (rdy > 0 ? 2 : 3);
  return {
    dist, mapX, mapY, side, face,
    texId: hit, wallX, texX,
    fog: fogBrightness(dist),
    shade: FACE_SHADES[face],
  };
}

class Renderer {
  constructor(canvas, map, textures) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.map = map;
    this.textures = textures;
    this.image = this.ctx.createImageData(W, H);
    this.buf = new Uint32Array(this.image.data.buffer);
    this.zbuf = new Float32Array(W);
    this.col = {
      dist: new Float32Array(W),
      mapX: new Int16Array(W),
      mapY: new Int16Array(W),
      side: new Uint8Array(W),
      face: new Uint8Array(W),
      texId: new Uint8Array(W),
      lineHeight: new Float32Array(W),
      top: new Int16Array(W),
      bot: new Int16Array(W),
      shade: new Float32Array(W),
      fog: new Float32Array(W),
      wallX: new Float32Array(W),
      texX: new Uint8Array(W),
    };
    this.lastCam = { x: 0, y: 0, angle: 0, horizon: H >> 1 };
    this.lastSprites = [];
    this.lastRenderMs = 0;
    this.frameCount = 0;
    /* 精灵通道（敌人 / 拾取物，Z-Buffer 逐列遮挡）；overlayPass 由主控制器挂载武器 */
    this.spritePass = drawSprites;
    this.overlayPass = null;
  }

  /* 逐行透视投射地板与天花板 */
  _drawPlane(px, py, dirX, dirY, planeX, planeY, horizon) {
    const buf = this.buf;
    const posZ = EYE_HEIGHT * H;
    const rdx0 = dirX - planeX, rdx1 = dirX + planeX;
    const rdy0 = dirY - planeY, rdy1 = dirY + planeY;
    const floorTex = this.textures.floor.data;
    const ceilTex = this.textures.ceiling.data;

    /* 天花板：地平线以上 */
    for (let y = 0; y < horizon && y < H; y++) {
      const p = horizon - y;
      const rowDist = posZ / p;
      const fog = fogBrightness(rowDist);
      const light = CEIL_SHADE * fog;
      const inv = 1 - fog;
      const addR = FOG_R * inv, addG = FOG_G * inv, addB = FOG_B * inv;
      const stepX = rowDist * (rdx1 - rdx0) / W;
      const stepY = rowDist * (rdy1 - rdy0) / W;
      let fx = px + rowDist * rdx0, fy = py + rowDist * rdy0;
      let idx = y * W;
      for (let x = 0; x < W; x++) {
        const tx = ((fx * 64) | 0) & 63;
        const ty = ((fy * 64) | 0) & 63;
        const c = ceilTex[(ty << 6) | tx];
        const r = (c & 255) * light + addR;
        const g = ((c >>> 8) & 255) * light + addG;
        const b = ((c >>> 16) & 255) * light + addB;
        buf[idx++] = 0xFF000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
        fx += stepX; fy += stepY;
      }
    }
    /* 地板：地平线以下 */
    for (let y = Math.max(0, horizon + 1); y < H; y++) {
      const p = y - horizon;
      const rowDist = posZ / p;
      const fog = fogBrightness(rowDist);
      const light = FLOOR_SHADE * fog;
      const inv = 1 - fog;
      const addR = FOG_R * inv, addG = FOG_G * inv, addB = FOG_B * inv;
      const stepX = rowDist * (rdx1 - rdx0) / W;
      const stepY = rowDist * (rdy1 - rdy0) / W;
      let fx = px + rowDist * rdx0, fy = py + rowDist * rdy0;
      let idx = y * W;
      for (let x = 0; x < W; x++) {
        const tx = ((fx * 64) | 0) & 63;
        const ty = ((fy * 64) | 0) & 63;
        const c = floorTex[(ty << 6) | tx];
        const r = (c & 255) * light + addR;
        const g = ((c >>> 8) & 255) * light + addG;
        const b = ((c >>> 16) & 255) * light + addB;
        buf[idx++] = 0xFF000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
        fx += stepX; fy += stepY;
      }
    }
  }

  /* 逐列 DDA 投射墙体并写入帧缓冲 / Z-Buffer / 调试列信息 */
  _drawWalls(px, py, dirX, dirY, planeX, planeY, horizon, opts) {
    const buf = this.buf;
    const cols = this.col, zbuf = this.zbuf;
    const texs = this.textures.byId;
    const exitUnlocked = !!opts.exitUnlocked;

    for (let x = 0; x < W; x++) {
      const cameraX = (2 * x) / W - 1;
      const rdx = dirX + planeX * cameraX;
      const rdy = dirY + planeY * cameraX;
      const hit = castRay(this.map, px, py, rdx, rdy);
      let texId = hit.texId;
      if (texId === 5 && exitUnlocked) texId = 6;
      const texData = texs[texId].data;

      const lineHeight = H / hit.dist;
      const topF = horizon - lineHeight * 0.5;
      const botF = horizon + lineHeight * 0.5;
      let y0 = Math.ceil(topF);
      let y1 = Math.ceil(botF) - 1;
      if (y0 < 0) y0 = 0;
      if (y1 > H - 1) y1 = H - 1;

      const fog = hit.fog;
      const light = hit.shade * fog;
      const inv = 1 - fog;
      const addR = FOG_R * inv, addG = FOG_G * inv, addB = FOG_B * inv;
      const step = 64 / lineHeight;
      let tyF = (y0 + 0.5 - topF) * step;
      const tcol = hit.texX;
      let idx = y0 * W + x;
      for (let y = y0; y <= y1; y++) {
        let ty = tyF | 0;
        if (ty < 0) ty = 0; else if (ty > 63) ty = 63;
        const c = texData[(ty << 6) | tcol];
        const r = (c & 255) * light + addR;
        const g = ((c >>> 8) & 255) * light + addG;
        const b = ((c >>> 16) & 255) * light + addB;
        buf[idx] = 0xFF000000 | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
        idx += W;
        tyF += step;
      }

      zbuf[x] = hit.dist;
      cols.dist[x] = hit.dist;
      cols.mapX[x] = hit.mapX;
      cols.mapY[x] = hit.mapY;
      cols.side[x] = hit.side;
      cols.face[x] = hit.face;
      cols.texId[x] = texId;
      cols.lineHeight[x] = lineHeight;
      cols.top[x] = y0;
      cols.bot[x] = y1;
      cols.shade[x] = hit.shade;
      cols.fog[x] = fog;
      cols.wallX[x] = hit.wallX;
      cols.texX[x] = hit.texX;
    }
  }

  /* 渲染一帧。cam = { x, y, angle, horizonOffset } */
  render(cam, opts) {
    opts = opts || {};
    const t0 = performance.now();
    const px = cam.x, py = cam.y;
    const dirX = Math.cos(cam.angle), dirY = Math.sin(cam.angle);
    const planeX = -dirY * FOV_PLANE, planeY = dirX * FOV_PLANE;
    const horizon = (H >> 1) + Math.round((cam.horizonOffset || 0) + (opts.shakeY || 0));

    this._drawPlane(px, py, dirX, dirY, planeX, planeY, horizon);
    this._drawWalls(px, py, dirX, dirY, planeX, planeY, horizon, opts);

    this.lastSprites = [];
    if (this.spritePass && !opts.noSprites) {
      this.spritePass(this, px, py, dirX, dirY, planeX, planeY, horizon, opts);
    }
    this.ctx.putImageData(this.image, 0, 0);
    if (this.overlayPass) this.overlayPass(this, cam, opts);

    this.lastCam = { x: px, y: py, angle: cam.angle, horizon };
    this.frameCount++;
    this.lastRenderMs = performance.now() - t0;
  }

  /* ---- 调试辅助 ---- */
  columnsSnapshot() {
    const c = this.col;
    const out = new Array(W);
    for (let x = 0; x < W; x++) {
      out[x] = {
        x, dist: c.dist[x], mapX: c.mapX[x], mapY: c.mapY[x], side: c.side[x], face: c.face[x],
        shade: c.shade[x], texId: c.texId[x], lineHeight: c.lineHeight[x], top: c.top[x], bot: c.bot[x],
        fog: c.fog[x], wallX: c.wallX[x], texX: c.texX[x],
      };
    }
    return out;
  }
  getPixel(x, y) {
    const c = this.buf[y * W + x];
    return [cR(c), cG(c), cB(c), cA(c)];
  }
  getZBuffer() {
    return Array.from(this.zbuf);
  }
}

/* ============================================================
   精灵公告板（Billboard）绘制 + Z-Buffer 逐列遮挡
   opts.sprites: [{ id, kind, sub, x, y, sprite:Uint32Array(64×64), scale, vOffset, alpha, tint, brightness }]
   · 与墙相同的相机平面变换求屏幕列与垂直距离 → 与墙一致的无鱼眼透视
   · 每列先与 zbuf[x]（垂直墙面距离）比较：深度 ≥ 墙距的列整列跳过 → 绝不穿墙透视
   · 精灵之间按深度从远到近绘制；支持 RGBA 半透明混合、受击白闪 tint、距离雾
   · 绘制结果摘要写入 renderer.lastSprites 供调试 / 自动化测试
   ============================================================ */
function drawSprites(renderer, px, py, dirX, dirY, planeX, planeY, horizon, opts) {
  const out = renderer.lastSprites;
  out.length = 0;
  const sprites = opts && opts.sprites;
  if (!sprites || !sprites.length) return;

  const buf = renderer.buf, zbuf = renderer.zbuf;
  const W_ = W, H_ = H, LITE = IS_LE;
  const invDet = 1 / (planeX * dirY - dirX * planeY);

  const list = [];
  for (let i = 0; i < sprites.length; i++) {
    const sp = sprites[i];
    if (!sp || !sp.sprite) continue;
    const relX = sp.x - px, relY = sp.y - py;
    const tX = invDet * (dirY * relX - dirX * relY);
    const tY = invDet * (-planeY * relX + planeX * relY);
    if (tY <= 0.1) continue;
    list.push({ sp: sp, tX: tX, tY: tY });
  }
  list.sort(function (a, b) { return b.tY - a.tY; });

  for (let i = 0; i < list.length; i++) {
    const sp = list[i].sp, depth = list[i].tY, tX = list[i].tX;
    const scale = sp.scale || 1;
    const hPx = (H_ / depth) * scale;
    const wPx = hPx;
    const screenX = (W_ / 2) * (1 + tX / depth);
    const leftF = screenX - wPx / 2;
    const floorY = horizon + H_ / (2 * depth);
    const bottomF = floorY - ((sp.vOffset || 0) * H_) / depth;
    const topF = bottomF - hPx;
    const tex = sp.sprite;
    const fog = fogBrightness(depth);
    const invFog = 1 - fog;
    const alphaMul = sp.alpha === undefined ? 1 : clamp(sp.alpha, 0, 1);
    const tint = sp.tint || 0;
    const bright = (sp.brightness === undefined ? 1 : sp.brightness) * fog;
    const addR = FOG_R * invFog, addG = FOG_G * invFog, addB = FOG_B * invFog;

    const x0 = Math.max(0, Math.floor(leftF));
    const x1 = Math.min(W_ - 1, Math.ceil(leftF + wPx) - 1);
    const y0 = Math.max(0, Math.floor(topF));
    const y1 = Math.min(H_ - 1, Math.ceil(bottomF) - 1);
    let visibleCols = 0, clippedCols = 0, drawnPixels = 0;

    for (let x = x0; x <= x1; x++) {
      if (depth >= zbuf[x]) { clippedCols++; continue; }
      visibleCols++;
      const texX = Math.min(63, Math.max(0, ((x + 0.5 - leftF) / wPx * 64) | 0));
      for (let y = y0; y <= y1; y++) {
        const ty = Math.min(63, Math.max(0, ((y + 0.5 - topF) / hPx * 64) | 0));
        const c = tex[(ty << 6) | texX];
        const a = LITE ? (c >>> 24) : (c & 255);
        if (a === 0) continue;
        let r = (LITE ? (c & 255) : ((c >>> 24) & 255)) * bright + addR;
        let g = (LITE ? ((c >>> 8) & 255) : ((c >>> 16) & 255)) * bright + addG;
        let b = (LITE ? ((c >>> 16) & 255) : ((c >>> 8) & 255)) * bright + addB;
        if (tint > 0) {
          r = r + (255 - r) * tint;
          g = g + (255 - g) * tint;
          b = b + (255 - b) * tint;
        }
        const idx = y * W_ + x;
        const sa = (a / 255) * alphaMul;
        if (sa >= 0.996) {
          const rr = r < 0 ? 0 : r > 255 ? 255 : r | 0;
          const gg = g < 0 ? 0 : g > 255 ? 255 : g | 0;
          const bb = b < 0 ? 0 : b > 255 ? 255 : b | 0;
          buf[idx] = LITE
            ? (((255 << 24) | (bb << 16) | (gg << 8) | rr) >>> 0)
            : (((rr << 24) | (gg << 16) | (bb << 8) | 255) >>> 0);
          drawnPixels++;
        } else if (sa > 0.01) {
          const old = buf[idx];
          const or = LITE ? (old & 255) : ((old >>> 24) & 255);
          const og = LITE ? ((old >>> 8) & 255) : ((old >>> 16) & 255);
          const ob = LITE ? ((old >>> 16) & 255) : ((old >>> 8) & 255);
          const rr = clamp255(r * sa + or * (1 - sa));
          const gg = clamp255(g * sa + og * (1 - sa));
          const bb = clamp255(b * sa + ob * (1 - sa));
          buf[idx] = LITE
            ? (((255 << 24) | (bb << 16) | (gg << 8) | rr) >>> 0)
            : (((rr << 24) | (gg << 16) | (bb << 8) | 255) >>> 0);
          drawnPixels++;
        }
      }
    }
    out.push({
      id: sp.id, kind: sp.kind || 'sprite', sub: sp.sub || '',
      depth: +depth.toFixed(3), screenX: +screenX.toFixed(1),
      width: +wPx.toFixed(1), height: +hPx.toFixed(1),
      left: +leftF.toFixed(1), right: +(leftF + wPx).toFixed(1),
      top: +topF.toFixed(1), bottom: +bottomF.toFixed(1),
      visibleCols: visibleCols, clippedCols: clippedCols, drawnPixels: drawnPixels,
      occluded: visibleCols === 0, inFront: screenX + wPx / 2 > 0 && screenX - wPx / 2 < W_,
    });
  }
}