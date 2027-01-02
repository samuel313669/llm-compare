// 部署/投放预览构造：主循环与实战演示共用，保证演示与真实操作完全一致
import { TILE } from './data.js';
import { TOWER_DEFS, ITEM_DEFS } from './content.js';

const DEG = Math.PI / 180;

export function costText(cost) {
  if (!cost) return '';
  const parts = [];
  if (cost.compute) parts.push(`${cost.compute} 算力`);
  if (cost.intel) parts.push(`${cost.intel} 情报`);
  return parts.length ? `（${parts.join(' + ')}）` : '';
}

export function diffRoutes(game, res) {
  const out = [];
  const st = game.state;
  const names = st.mapDef.entranceNames || {};
  for (const id of res.changed || []) {
    const oldR = st.routes[id];
    const newR = res.routes[id];
    if (!newR) continue;
    const oldLen = oldR && oldR.path ? Math.max(0, oldR.path.length - 1) : 0;
    const newLen = newR.path ? Math.max(0, newR.path.length - 1) : 0;
    const nm = names[id] || `入口 ${id}`;
    let text;
    if (oldLen !== newLen || oldR?.exitId === newR.exitId) {
      text = `${id} ${nm}：${oldLen} → ${newLen} 格`;
      if (oldR && oldR.exitId !== newR.exitId) text += ` · 改走出口 ${newR.exitId}`;
    } else {
      text = `${id} ${nm}：改经 ${newLen} 格 → 出口 ${newR.exitId}`;
    }
    out.push({ id, oldLen, newLen, text });
  }
  return out;
}

function guideFromStats(type, stats, angle, gx, gy, color, tileType) {
  if (type === 'gatekeeper') return { kind: 'node', gx, gy, baseY: 0.18, color };
  if (type === 'firewall' && tileType === 'node') return { kind: 'node', gx, gy, baseY: 0.18, color };
  if (type === 'interceptor') {
    return {
      kind: 'cone', gx, gy, radius: (stats.range || 3.4) * TILE, angle: angle ?? 0,
      halfCone: ((stats.coneDeg || 84) * DEG) / 2, baseY: 0.72, color,
    };
  }
  if (type === 'sandbox') {
    return {
      kind: 'circle', gx, gy, radius: (stats.attackRadius || 2.7) * TILE,
      radius2: (stats.detectRadius || 2.3) * TILE, baseY: 0.72, color,
    };
  }
  if (type === 'honeypot') {
    const sk = stats.skill || {};
    return {
      kind: 'circle', gx, gy, radius: (sk.radius || stats.skillRadius || stats.tauntRadius || 2.6) * TILE,
      radius2: (stats.tauntRadius || 2.6) * TILE, baseY: 0.09, color,
    };
  }
  if (type === 'repair') return { kind: 'circle', gx, gy, radius: (stats.range || 2.8) * TILE, baseY: 0.72, color };
  if (type === 'firewall') return { kind: 'circle', gx, gy, radius: (stats.range || 1.15) * TILE, baseY: 0.09, color };
  return null;
}

/** 已选中塔的范围预览 */
export function towerPreview(tower, game) {
  if (!tower || tower.removed) return null;
  const cols = game.cols;
  const gx = tower.cell % cols, gy = Math.floor(tower.cell / cols);
  const tileType = game.map.tiles[tower.cell]?.baseType;
  const guide = guideFromStats(tower.type, tower.stats, tower.angle, gx, gy, tower.def.color, tileType);
  return { ok: true, warn: false, cell: tower.cell, label: null, guide, changedRoutes: [] };
}

/**
 * 根据当前拖拽/点击部署状态构造 view.preview
 * dnd: {kind:'tower'|'item', id, phase, cell, angle}
 * opts: {hoverTowerId}
 */
export function buildPreview(game, dnd, opts = {}) {
  if (!dnd) return null;
  const cols = game.cols;
  const st = game.state;
  const cell = dnd.cell;
  if (cell == null || cell < 0) return null;
  const gx = cell % cols, gy = Math.floor(cell / cols);
  const tile = game.map.tiles[cell];
  const res = { ok: false, warn: false, cell, label: '', changedRoutes: [], tiles: null, badCells: null, routes: null, guide: null };

  if (dnd.kind === 'tower') {
    const def = TOWER_DEFS[dnd.id];
    if (!def) return null;
    const angle = dnd.angle ?? 0;
    const pre = game.previewPlaceTower(dnd.id, cell, angle);
    res.ok = pre.ok;
    if (!pre.ok) {
      res.warn = /资源不足/.test(pre.reason || '');
      res.label = pre.reason || '无法部署';
      if (/封死|封锁|占据/.test(pre.reason || '')) res.badCells = [cell];
      return res;
    }
    const costTxt = costText(pre.cost);
    res.guide = guideFromStats(dnd.id, pre.stats, angle, gx, gy, def.color, tile?.baseType);
    if (dnd.phase === 'aim') res.label = `移动鼠标调整朝向 · 左键确认部署 ${def.name}`;
    else res.label = `部署 ${def.name}${costTxt}${pre.res && pre.res.changed && pre.res.changed.length ? ' · 将改写路由' : ''}`;
    if (pre.res && pre.res.routes && pre.res.changed && pre.res.changed.length) {
      res.routes = pre.res.routes;
      res.changedRoutes = diffRoutes(game, pre.res);
    }
    return res;
  }

  const def = ITEM_DEFS[dnd.id];
  if (!def) return null;
  if (dnd.id === 'isolator') {
    const pre = game.previewItem('isolator', { cell });
    res.guide = { kind: 'node', gx, gy, baseY: 0.18, color: def.color };
    res.ok = pre.ok;
    if (!pre.ok) {
      res.warn = /资源不足|冷却/.test(pre.reason || '');
      res.label = pre.reason || '无法投放';
      res.badCells = [cell];
      return res;
    }
    res.tiles = [cell];
    res.label = `投放 应急隔离器${costText(pre.cost)}`;
    if (pre.res && pre.res.routes && pre.changed && pre.changed.length) {
      res.routes = pre.res.routes;
      res.changedRoutes = diffRoutes(game, { routes: pre.res.routes, changed: pre.changed });
    }
    return res;
  }
  if (dnd.id === 'downgrade') {
    const pre = game.previewItem('downgrade', { cell });
    res.guide = { kind: 'circle', gx, gy, radius: def.radius * TILE, baseY: 0.075, color: def.color };
    res.ok = pre.ok;
    if (!pre.ok) {
      res.warn = /资源不足|冷却/.test(pre.reason || '');
      res.label = pre.reason || '无法投放';
      return res;
    }
    res.tiles = pre.tiles;
    res.label = `投放 协议降级${costText(pre.cost)}${pre.changed && pre.changed.length ? ' · 将改写路由' : ''}`;
    if (pre.res && pre.res.routes && pre.changed && pre.changed.length) {
      res.routes = pre.res.routes;
      res.changedRoutes = diffRoutes(game, { routes: pre.res.routes, changed: pre.changed });
    }
    return res;
  }
  if (dnd.id === 'restore') {
    const tower = opts.hoverTowerId != null ? game.towerById(opts.hoverTowerId) : null;
    if (!tower) {
      res.ok = false; res.warn = true; res.cell = null;
      res.label = '备份还原：请选择一座受损或被加密的己方塔';
      return res;
    }
    const tgx = tower.cell % cols, tgy = Math.floor(tower.cell / cols);
    const pre = game.previewItem('restore', { towerId: tower.id });
    res.cell = tower.cell;
    res.ok = pre.ok;
    res.guide = { kind: 'circle', gx: tgx, gy: tgy, radius: 0.95 * TILE, baseY: 0.3, color: def.color };
    if (!pre.ok) {
      res.warn = /资源不足|冷却/.test(pre.reason || '');
      res.label = pre.reason || '无法投放';
      return res;
    }
    res.label = `投放 备份还原${costText(pre.cost)} · 恢复 ${Math.ceil(pre.heal)} 生命${pre.encrypted ? '并解除加密' : ''}`;
    return res;
  }
  return res;
}

/** 供主循环：根据鼠标世界坐标计算拦截器朝向（弧度，网格坐标系 atan2(dy,dx)） */
export function aimAngleFromScreen(game, cell, sx, sy, camera) {
  const hit = camera.screenToWorld(sx, sy, 0.2);
  if (!hit) return 0;
  const cx = (cell % game.cols - (game.cols - 1) / 2) * TILE;
  const cz = (Math.floor(cell / game.cols) - (game.rows - 1) / 2) * TILE;
  return Math.atan2(hit[2] - cz, hit[0] - cx);
}