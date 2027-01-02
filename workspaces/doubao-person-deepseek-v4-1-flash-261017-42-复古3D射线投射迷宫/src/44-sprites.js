/* ============================================================
   44-sprites.js — 程序化像素精灵（64×64 RGBA，透明底）
   · 骷髅守卫 / 骷髅队长：walk0 / walk1 / attack / dead 四帧
   · 医疗包 / 弹药箱 拾取物
   全部以 32×32 逻辑像素网格（每格放大为 2×2 实际像素）手工绘制，
   风格与 64×64 墙体纹理、武器像素画统一。
   ============================================================ */

const SPR_PAL_BASE = {
  K: '#0d0b10', B: '#e9e2cc', b: '#b1a688', D: '#6f6650', H: '#fffbf0',
  E: '#14101a', R: '#ff3b2a', r: '#7d1a14', S: '#73808f', s: '#3b4452',
  T: '#a98446', t: '#6b4e28', G: '#f2c14e', g: '#a37425',
  W: '#7a4a2b', w: '#4a2c1a', C: '#5a2a2a', c: '#351a1c',
  N: '#4f7a3a', n: '#2c4a22', M: '#7fae58', P: '#d9d2bd', p: '#9a9482',
};
const SPR_PAL_ELITE = Object.assign({}, SPR_PAL_BASE, { C: '#7d1f24', c: '#3a1014', S: '#8a8f9e', s: '#343a4a' });

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function makeSpritePalette(overrides) {
  const pal = {};
  for (const k in SPR_PAL_BASE) {
    const rgb = hexToRgb(SPR_PAL_BASE[k]);
    pal[k] = packRGBA(rgb[0], rgb[1], rgb[2], 255);
  }
  if (overrides) {
    for (const k in overrides) {
      const rgb = hexToRgb(overrides[k]);
      pal[k] = packRGBA(rgb[0], rgb[1], rgb[2], 255);
    }
  }
  return pal;
}
const PAL_GUARD = makeSpritePalette();
const PAL_ELITE = makeSpritePalette({ C: '#7d1f24', c: '#3a1014', S: '#8a8f9e', s: '#343a4a' });

function newSpriteBuf() {
  return new Uint32Array(64 * 64);
}
/* 在 32×32 逻辑网格上画一格（→ 2×2 实际像素） */
function spx(buf, x, y, pal, code) {
  if (x < 0 || y < 0 || x >= 32 || y >= 32) return;
  const c = pal[code];
  if (c === undefined) return;
  const px = x * 2, py = y * 2;
  buf[py * 64 + px] = c;
  buf[py * 64 + px + 1] = c;
  buf[(py + 1) * 64 + px] = c;
  buf[(py + 1) * 64 + px + 1] = c;
}
function srect(buf, x, y, w, h, pal, code) {
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) spx(buf, x + i, y + j, pal, code);
  }
}

/* ---------- 骷髅：腿 / 躯干 / 头 / 肩甲 / 手臂与武器 ---------- */
function paintLegs(buf, pal, phase, elite) {
  if (phase === 0) {
    srect(buf, 12, 23, 3, 4, pal, 'B'); srect(buf, 12, 27, 3, 3, pal, 'b'); srect(buf, 11, 30, 4, 2, pal, 'w');
    srect(buf, 17, 23, 3, 3, pal, 'B'); srect(buf, 18, 26, 3, 3, pal, 'b'); srect(buf, 18, 29, 4, 2, pal, 'w');
  } else {
    srect(buf, 12, 23, 3, 3, pal, 'B'); srect(buf, 12, 26, 3, 3, pal, 'b'); srect(buf, 11, 29, 4, 2, pal, 'w');
    srect(buf, 17, 23, 3, 4, pal, 'B'); srect(buf, 17, 27, 3, 3, pal, 'b'); srect(buf, 17, 30, 4, 2, pal, 'w');
  }
  if (elite) {
    srect(buf, 12, 25, 3, 1, pal, 'T');
    srect(buf, 17, 25, 3, 1, pal, 'T');
  }
}

function paintTorso(buf, pal, elite) {
  /* 骨盆与腰带 */
  srect(buf, 11, 21, 10, 2, pal, 'c');
  srect(buf, 11, 20, 10, 1, pal, 'w');
  srect(buf, 14, 20, 4, 2, pal, elite ? 'G' : 'g');
  /* 胸腔衬底 + 肋骨 + 胸骨 */
  srect(buf, 11, 13, 10, 7, pal, 'c');
  srect(buf, 12, 14, 8, 1, pal, 'B');
  srect(buf, 12, 16, 8, 1, pal, 'b');
  srect(buf, 12, 18, 8, 2, pal, 'B');
  srect(buf, 15, 14, 2, 6, pal, 'b');
  spx(buf, 13, 14, pal, 'H'); spx(buf, 18, 18, pal, 'H');
  /* 肩甲 */
  if (elite) {
    srect(buf, 7, 11, 5, 4, pal, 's'); srect(buf, 8, 11, 3, 1, pal, 'T'); srect(buf, 8, 14, 3, 1, pal, 'T'); srect(buf, 7, 13, 1, 2, pal, 'T');
    srect(buf, 20, 11, 5, 4, pal, 's'); srect(buf, 21, 11, 3, 1, pal, 'T'); srect(buf, 21, 14, 3, 1, pal, 'T'); srect(buf, 24, 13, 1, 2, pal, 'T');
    spx(buf, 8, 10, pal, 'H'); spx(buf, 23, 10, pal, 'H');
  } else {
    srect(buf, 8, 12, 4, 3, pal, 'S'); srect(buf, 8, 14, 4, 1, pal, 's'); spx(buf, 9, 13, pal, 'T');
    srect(buf, 20, 12, 4, 3, pal, 'S'); srect(buf, 20, 14, 4, 1, pal, 's'); spx(buf, 22, 13, pal, 'T');
  }
}

function paintHead(buf, pal, attack, elite) {
  srect(buf, 12, 4, 8, 6, pal, 'B');
  srect(buf, 13, 4, 4, 1, pal, 'H');
  srect(buf, 18, 5, 2, 4, pal, 'b');
  srect(buf, 12, 9, 8, 1, pal, 'b');
  srect(buf, 13, 10, 6, 1, pal, 'b');
  /* 眼窝与红瞳 */
  srect(buf, 13, 6, 2, 2, pal, 'E');
  srect(buf, 17, 6, 2, 2, pal, 'E');
  spx(buf, 14, 7, pal, 'R'); spx(buf, 17, 7, pal, 'R');
  if (attack) { spx(buf, 13, 6, pal, 'R'); spx(buf, 18, 6, pal, 'R'); spx(buf, 13, 5, pal, 'r'); spx(buf, 18, 5, pal, 'r'); }
  /* 鼻骨与牙缝 */
  spx(buf, 15, 8, pal, 'E'); spx(buf, 16, 8, pal, 'E');
  spx(buf, 14, 10, pal, 'K'); spx(buf, 16, 10, pal, 'K'); spx(buf, 18, 10, pal, 'K');
  spx(buf, 14, 5, pal, 'b');
  /* 队长王冠 */
  if (elite) {
    srect(buf, 11, 2, 10, 2, pal, 'g');
    srect(buf, 11, 2, 10, 1, pal, 'G');
    spx(buf, 11, 1, pal, 'G'); spx(buf, 13, 0, pal, 'G'); spx(buf, 15, 1, pal, 'G'); spx(buf, 17, 0, pal, 'G'); spx(buf, 20, 1, pal, 'G');
    spx(buf, 15, 2, pal, 'R'); spx(buf, 16, 2, pal, 'R');
  }
}

function paintArmsWalk(buf, pal, elite, frame) {
  const swing = frame === 1 ? 1 : 0;
  /* 左臂持剑（剑身上举） */
  srect(buf, 7, 13, 3, 3 + swing, pal, 'b');
  srect(buf, 5, 16 + swing, 3, 3, pal, 'B');
  srect(buf, 4, 19 + swing, 4, 2, pal, 's');
  spx(buf, 4, 19 + swing, pal, 'S');
  /* 剑：握把 → 护手 → 剑身 */
  srect(buf, 4, 20 + swing, 2, 2, pal, 'w');
  srect(buf, 3, 18 + swing, 4, 1, pal, 'g');
  if (elite) {
    srect(buf, 3, 3 + swing, 3, 15, pal, 'S');
    srect(buf, 4, 3 + swing, 1, 15, pal, 'H');
    spx(buf, 5, 3 + swing, pal, 's');
    spx(buf, 3, 8 + swing, pal, 'R'); spx(buf, 4, 12 + swing, pal, 'R');
    spx(buf, 3, 2 + swing, pal, 'H');
  } else {
    srect(buf, 4, 5 + swing, 2, 13, pal, 'S');
    srect(buf, 5, 5 + swing, 1, 13, pal, 'H');
    spx(buf, 4, 9 + swing, pal, 'w'); spx(buf, 5, 13 + swing, pal, 'w'); spx(buf, 4, 4 + swing, pal, 'S');
  }
  /* 右臂自然下垂摆动 */
  srect(buf, 22, 13, 3, 4, pal, 'b');
  srect(buf, 22 - swing, 17, 3, 4, pal, 'B');
  srect(buf, 22 - swing, 21, 3, 2, pal, 's');
  spx(buf, 23 - swing, 22, pal, 'S');
}

function paintArmsAttack(buf, pal, elite) {
  if (elite) {
    /* 双手高举巨型符文大剑 */
    srect(buf, 14, 0, 4, 6, pal, 'S');
    srect(buf, 15, 0, 1, 6, pal, 'H');
    srect(buf, 17, 0, 1, 6, pal, 's');
    spx(buf, 16, 2, pal, 'R'); spx(buf, 16, 4, pal, 'R');
    srect(buf, 12, 5, 8, 2, pal, 'G');
    srect(buf, 15, 7, 2, 1, pal, 'w');
    srect(buf, 8, 11, 3, 4, pal, 'b');
    srect(buf, 9, 8, 4, 3, pal, 'B');
    srect(buf, 12, 7, 3, 2, pal, 's');
    srect(buf, 21, 11, 3, 4, pal, 'b');
    srect(buf, 19, 8, 4, 3, pal, 'B');
    srect(buf, 17, 7, 3, 2, pal, 's');
  } else {
    /* 双手高举锈剑劈砍 */
    srect(buf, 15, 0, 2, 6, pal, 'S');
    srect(buf, 16, 0, 1, 6, pal, 'H');
    srect(buf, 13, 6, 6, 1, pal, 'g');
    srect(buf, 15, 7, 2, 1, pal, 'w');
    srect(buf, 8, 11, 3, 4, pal, 'b');
    srect(buf, 10, 8, 3, 3, pal, 'B');
    srect(buf, 12, 7, 3, 2, pal, 's');
    srect(buf, 21, 11, 3, 4, pal, 'b');
    srect(buf, 19, 8, 3, 3, pal, 'B');
    srect(buf, 17, 7, 3, 2, pal, 's');
  }
}

function paintCape(buf, pal) {
  srect(buf, 7, 14, 3, 10, pal, 'C');
  srect(buf, 22, 14, 3, 10, pal, 'C');
  srect(buf, 8, 15, 1, 7, pal, 'r');
  srect(buf, 23, 15, 1, 7, pal, 'r');
  spx(buf, 7, 24, pal, 'c'); spx(buf, 9, 24, pal, 'c'); spx(buf, 22, 24, pal, 'c'); spx(buf, 24, 24, pal, 'c');
}

function paintBonesPile(buf, pal, elite) {
  /* 倒伏的颅骨 */
  srect(buf, 11, 24, 8, 6, pal, 'B');
  srect(buf, 11, 24, 7, 1, pal, 'H');
  srect(buf, 16, 25, 3, 5, pal, 'b');
  srect(buf, 12, 26, 2, 2, pal, 'E'); srect(buf, 15, 26, 2, 2, pal, 'E');
  spx(buf, 13, 30, pal, 'K'); spx(buf, 15, 30, pal, 'K'); spx(buf, 17, 30, pal, 'K');
  /* 散落肋骨 */
  srect(buf, 19, 26, 7, 1, pal, 'b');
  srect(buf, 20, 28, 7, 1, pal, 'B');
  srect(buf, 21, 30, 6, 1, pal, 'b');
  /* 腿骨 */
  srect(buf, 4, 29, 6, 1, pal, 'B');
  srect(buf, 3, 28, 2, 1, pal, 'b');
  srect(buf, 4, 31, 5, 1, pal, 'b');
  /* 掉落的肩甲与断剑 */
  srect(buf, 26, 22, 4, 4, pal, 's'); srect(buf, 26, 22, 4, 1, pal, 'S');
  srect(buf, 2, 24, 2, 5, pal, 'S'); srect(buf, 3, 24, 1, 5, pal, 'H'); srect(buf, 1, 29, 4, 1, pal, 'g');
  if (elite) {
    srect(buf, 9, 22, 10, 1, pal, 'G');
    spx(buf, 9, 21, pal, 'G'); spx(buf, 12, 20, pal, 'G'); spx(buf, 15, 21, pal, 'G'); spx(buf, 18, 20, pal, 'G');
    spx(buf, 13, 22, pal, 'R'); spx(buf, 16, 22, pal, 'R');
  }
}

function buildSkeletonFrame(pal, frame, variant) {
  const buf = newSpriteBuf();
  const elite = variant === 'elite';
  if (frame === 'dead') {
    paintBonesPile(buf, pal, elite);
    return buf;
  }
  const attack = frame === 'attack';
  if (elite) paintCape(buf, pal);
  paintLegs(buf, pal, frame === 'walk1' ? 1 : 0, elite);
  paintTorso(buf, pal, elite);
  if (attack) paintArmsAttack(buf, pal, elite);
  else paintArmsWalk(buf, pal, elite, frame === 'walk1' ? 1 : 0);
  paintHead(buf, pal, attack, elite);
  return buf;
}

/* ---------- 拾取物：医疗包 / 弹药箱 ---------- */
function buildMedkit() {
  const buf = newSpriteBuf(), pal = PAL_GUARD;
  /* 提手 */
  srect(buf, 12, 7, 8, 1, pal, 's');
  srect(buf, 12, 8, 1, 3, pal, 's');
  srect(buf, 19, 8, 1, 3, pal, 's');
  /* 箱体 */
  srect(buf, 6, 11, 20, 15, pal, 'K');
  srect(buf, 7, 12, 18, 13, pal, 'P');
  srect(buf, 7, 23, 18, 2, pal, 'p');
  srect(buf, 23, 12, 2, 13, pal, 'p');
  srect(buf, 7, 12, 18, 1, pal, 'H');
  /* 红十字 */
  srect(buf, 14, 13, 4, 11, pal, 'R');
  srect(buf, 11, 16, 10, 4, pal, 'R');
  srect(buf, 17, 14, 1, 3, pal, 'r'); srect(buf, 17, 19, 1, 4, pal, 'r'); srect(buf, 18, 17, 3, 1, pal, 'r');
  return buf;
}

function buildAmmo() {
  const buf = newSpriteBuf(), pal = PAL_GUARD;
  /* 子弹 */
  for (let i = 0; i < 4; i++) {
    const x = 8 + i * 4;
    srect(buf, x, 8, 3, 4, pal, 'g');
    srect(buf, x, 7, 3, 1, pal, 'G');
    spx(buf, x + 1, 6, pal, 'H');
  }
  /* 箱体 */
  srect(buf, 5, 12, 22, 15, pal, 'K');
  srect(buf, 6, 13, 20, 13, pal, 'N');
  srect(buf, 6, 13, 20, 1, pal, 'M');
  srect(buf, 6, 24, 20, 2, pal, 'n');
  srect(buf, 24, 13, 2, 13, pal, 'n');
  /* 金属包边与铆钉 */
  srect(buf, 6, 16, 20, 1, pal, 'g');
  srect(buf, 6, 22, 20, 1, pal, 'g');
  spx(buf, 8, 19, pal, 'g'); spx(buf, 12, 19, pal, 'g'); spx(buf, 16, 19, pal, 'g'); spx(buf, 20, 19, pal, 'g'); spx(buf, 24, 19, pal, 'g');
  /* 标签 */
  srect(buf, 10, 17, 12, 4, pal, 'P');
  srect(buf, 12, 18, 8, 2, pal, 'K');
  return buf;
}

function createSprites() {
  const out = {
    guard: {
      walk0: buildSkeletonFrame(PAL_GUARD, 'walk0', 'guard'),
      walk1: buildSkeletonFrame(PAL_GUARD, 'walk1', 'guard'),
      attack: buildSkeletonFrame(PAL_GUARD, 'attack', 'guard'),
    },
    elite: {
      walk0: buildSkeletonFrame(PAL_ELITE, 'walk0', 'elite'),
      walk1: buildSkeletonFrame(PAL_ELITE, 'walk1', 'elite'),
      attack: buildSkeletonFrame(PAL_ELITE, 'attack', 'elite'),
    },
    guardDead: buildSkeletonFrame(PAL_GUARD, 'dead', 'guard'),
    eliteDead: buildSkeletonFrame(PAL_ELITE, 'dead', 'elite'),
    medkit: buildMedkit(),
    ammo: buildAmmo(),
  };
  out.list = [
    ['guard.walk0', out.guard.walk0], ['guard.walk1', out.guard.walk1], ['guard.attack', out.guard.attack],
    ['guardDead', out.guardDead],
    ['elite.walk0', out.elite.walk0], ['elite.walk1', out.elite.walk1], ['elite.attack', out.elite.attack],
    ['eliteDead', out.eliteDead],
    ['medkit', out.medkit], ['ammo', out.ammo],
  ];
  return out;
}

/* 精灵统计（供自检 / 测试）：不透明像素数、平均色、包围盒 */
function spriteStats(data) {
  let opaque = 0, sr = 0, sg = 0, sb = 0;
  let minX = 64, minY = 64, maxX = -1, maxY = -1;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const c = data[y * 64 + x];
      if (cA(c) === 0) continue;
      opaque++; sr += cR(c); sg += cG(c); sb += cB(c);
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
  }
  return {
    size: 64, opaque, coverage: +(opaque / 4096).toFixed(3),
    mean: opaque ? [Math.round(sr / opaque), Math.round(sg / opaque), Math.round(sb / opaque)] : [0, 0, 0],
    bbox: [minX, minY, maxX, maxY],
  };
}