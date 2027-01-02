// 2D 叠加层：路线箭头、入口/出口标签、节点徽章、血条/护盾条、Boss 血条、浮动文字、预览提示与演示光标
import { clamp, hexToRgb } from './math.js';
import { TILE } from './meshbuild.js';
import { ENEMY_DEFS, TOWER_DEFS } from './content.js';

const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", "Segoe UI", sans-serif';
const rgbaCache = new Map();
function rgba(hex, a = 1) {
  const key = hex + '|' + a;
  let c = rgbaCache.get(key);
  if (!c) {
    const rgb = hexToRgb(hex);
    c = `rgba(${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)},${a})`;
    rgbaCache.set(key, c);
  }
  return c;
}
function rgbStr(rgb, a = 1) {
  return `rgba(${Math.round(clamp(rgb[0], 0, 1) * 255)},${Math.round(clamp(rgb[1], 0, 1) * 255)},${Math.round(clamp(rgb[2], 0, 1) * 255)},${a})`;
}

export class Overlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.w = 1280; this.h = 720; this.dpr = 1;
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = Math.min(dpr || 1, 2);
    this.canvas.width = Math.max(2, Math.floor(w * this.dpr));
    this.canvas.height = Math.max(2, Math.floor(h * this.dpr));
  }

  rr(x, y, w, h, r) {
    const c = this.ctx;
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  pill(cx, cy, text, opts = {}) {
    const c = this.ctx;
    const size = opts.size || 12;
    c.font = `${opts.weight || 600} ${size}px ${FONT}`;
    const tw = c.measureText(text).width;
    const padX = opts.padX ?? 8, h = opts.h ?? size + 8;
    const w = tw + padX * 2;
    const x = opts.align === 'left' ? cx : cx - w / 2;
    const y = opts.align === 'top' ? cy : cy - h / 2;
    c.fillStyle = opts.bg || 'rgba(6,12,22,0.82)';
    this.rr(x, y, w, h, h / 2);
    c.fill();
    if (opts.border) { c.strokeStyle = opts.border; c.lineWidth = opts.lw || 1; c.stroke(); }
    c.fillStyle = opts.color || '#e6f4ff';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x + w / 2, y + h / 2 + 0.5);
    return { x, y, w, h };
  }

  bar(x, y, w, h, ratio, color, opts = {}) {
    const c = this.ctx;
    c.fillStyle = opts.bg || 'rgba(4,9,16,0.82)';
    this.rr(x - 1, y - 1, w + 2, h + 2, (h + 2) / 2);
    c.fill();
    const rw = Math.max(0, Math.min(1, ratio)) * w;
    if (rw > 0.5) {
      c.fillStyle = color;
      this.rr(x, y, Math.max(h, rw), h, h / 2);
      c.fill();
    }
    if (opts.border) { c.strokeStyle = opts.border; c.lineWidth = 1; this.rr(x - 1, y - 1, w + 2, h + 2, (h + 2) / 2); c.stroke(); }
  }

  draw(game, view, r) {
    const c = this.ctx;
    const W = this.w, H = this.h;
    const scene = r.scene;
    if (!scene) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const st = game.state;
    const cols = scene.cols, rows = scene.rows;
    const now = r.time;
    const live = st.phase === 'playing';

    // ---------- 受伤红晕 ----------
    if (r.hurtFlash > 0.01) {
      const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
      g.addColorStop(0, 'rgba(255,40,40,0)');
      g.addColorStop(1, `rgba(255,36,36,${(0.55 * r.hurtFlash).toFixed(3)})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }

    // 主菜单 / 关卡选择 / 图鉴的实时演示背景：不叠加任何战场标注与界面信息
    if (view.attract) {
      r.floaters.length = 0;
      return;
    }

    // ---------- 路线箭头 ----------
    const preview = view.preview;
    const routes = preview && preview.routes ? preview.routes : st.routes;
    const pathLen = (pts) => {
      let L = 0;
      for (let i = 0; i < pts.length - 1; i++) L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
      return L;
    };
    for (const en of scene.entrances) {
      const rt = routes[en.id];
      if (!rt || !rt.reachable || !rt.path || rt.path.length < 2) continue;
      const col = en.colorHex;
      const pts = rt.path.map((cell) => [cell % cols, Math.floor(cell / cols)]);
      const L = pathLen(pts);
      if (L < 0.6) continue;
      c.fillStyle = rgba(col, preview && preview.routes ? 0.9 : 0.62);
      const step = 2.6;
      const off = (now * 0.55) % step;
      for (let d = off; d < L; d += step) {
        let dd = d;
        for (let i = 0; i < pts.length - 1; i++) {
          const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1];
          const sl = Math.hypot(dx, dy);
          if (dd <= sl + 1e-6) {
            const t = clamp(dd / Math.max(sl, 1e-6), 0, 1);
            const gx = pts[i][0] + dx * t, gy = pts[i][1] + dy * t;
            const a = r.projectGrid(gx, gy, 0.05);
            const b = r.projectGrid(gx + dx / sl * 0.4, gy + dy / sl * 0.4, 0.05);
            if (a.ok && b.ok) {
              const ang = Math.atan2(b.y - a.y, b.x - a.x);
              const sz = preview && preview.routes ? 7 : 5.2;
              c.save();
              c.translate(a.x, a.y);
              c.rotate(ang);
              c.beginPath();
              c.moveTo(sz, 0); c.lineTo(-sz * 0.7, sz * 0.75); c.lineTo(-sz * 0.25, 0); c.lineTo(-sz * 0.7, -sz * 0.75);
              c.closePath();
              c.fill();
              c.restore();
            }
            break;
          }
          dd -= sl;
        }
      }
    }

    // ---------- 入口 / 出口标签 ----------
    for (const en of scene.entrances) {
      const p = r.projectGrid(en.gx, en.gy, 2.55);
      if (!p.ok) continue;
      const x = clamp(p.x, 40, W - 40), y = clamp(p.y, 86, H - 40);
      const name = scene.map.def.entranceNames?.[en.id] || `入口 ${en.id}`;
      this.pill(x, y, `${en.id} · ${name}`, { size: 11.5, color: '#f2fbff', bg: 'rgba(5,12,20,0.8)', border: rgba(en.colorHex, 0.75), padX: 8, h: 21 });
    }
    for (const ex of scene.exits) {
      const p = r.projectGrid(ex.gx, ex.gy, 2.35);
      if (!p.ok) continue;
      const x = clamp(p.x, 46, W - 46), y = clamp(p.y, 86, H - 40);
      const name = scene.map.def.exitNames?.[ex.id] || `核心 ${ex.id}`;
      this.pill(x, y, `${ex.id} · ${name}`, { size: 11.5, weight: 700, color: '#fff6e6', bg: 'rgba(14,9,4,0.82)', border: rgba(scene.palette.exitColor, 0.85), padX: 9, h: 22 });
    }

    // ---------- 节点徽章 ----------
    for (const n of scene.map.nodes) {
      const p = r.projectGrid(n.x, n.y, 2.15);
      if (!p.ok) continue;
      const ns = game.nodeStateAt(n.idx) || { isoType: null, cooldown: 0, hp: 0, maxHp: 1 };
      let ring = '#39e6c3', fill = 'rgba(5,18,24,0.86)';
      if (ns.isoType === 'tower') { ring = '#ffb347'; fill = 'rgba(32,18,6,0.9)'; }
      else if (ns.isoType === 'isolator') { ring = '#45d7ff'; fill = 'rgba(5,20,30,0.9)'; }
      else if (ns.cooldown > 0.02) { ring = 'rgba(150,170,190,0.7)'; }
      c.beginPath();
      c.arc(p.x, p.y, 11, 0, Math.PI * 2);
      c.fillStyle = fill; c.fill();
      c.strokeStyle = ring; c.lineWidth = 1.8; c.stroke();
      c.fillStyle = ns.isoType === 'tower' ? '#ffd9a0' : ns.isoType === 'isolator' ? '#bdf0ff' : '#b9f4ee';
      c.font = `700 12px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(n.nodeId), p.x, p.y + 0.5);
      if (ns.isoType && ns.maxHp > 0) {
        const ratio = ns.hp / ns.maxHp;
        this.bar(p.x - 17, p.y + 14, 34, 3.5, ratio, ns.isoType === 'tower' ? '#ffb347' : '#45d7ff');
      } else if (ns.cooldown > 0.02) {
        c.font = `600 10px ${FONT}`;
        c.fillStyle = '#cfe0ee';
        c.fillText(`${Math.ceil(ns.cooldown)}s`, p.x, p.y + 21);
      }
    }

    // ---------- 塔状态条 ----------
    for (const t of st.towers) {
      if (t.removed) continue;
      const gx = t.cell % cols, gy = Math.floor(t.cell / cols);
      const tile = scene.map.tiles[t.cell];
      const baseY = tile.type === 'platform' ? 0.62 : tile.type === 'node' ? 0.12 : 0;
      const topY = baseY + (t.type === 'interceptor' ? 2.15 : 2.0);
      const p = r.projectGrid(gx, gy, topY);
      if (!p.ok) continue;
      const enc = st.time < t.encryptedUntil - 1e-6;
      const jam = st.time < t.jammedUntil - 1e-6;
      const sh = t.shieldHp > 0 && t.shieldUntil > st.time + 1e-6;
      const hurt = t.hp < t.maxHp - 0.5;
      const showHp = hurt || sh || enc || jam || view.selectedTowerId === t.id || view.hoverTowerId === t.id;
      if (showHp) {
        const bw = 40;
        this.bar(p.x - bw / 2, p.y - 10, bw, 4.5, t.hp / t.maxHp, enc ? '#9a6bff' : t.hp / t.maxHp < 0.35 ? '#ff5d5d' : '#4fe08a', { border: 'rgba(0,0,0,0.5)' });
        if (sh) {
          this.bar(p.x - bw / 2, p.y - 17.5, bw, 3, t.shieldHp / Math.max(1, t.shieldMax || t.shieldHp), '#ffd45c');
        }
      }
      // 状态徽记
      let ix = p.x - 14;
      const iy = p.y - 25;
      const icon = (txt, color, bg) => {
        c.beginPath(); c.arc(ix, iy, 7.5, 0, Math.PI * 2);
        c.fillStyle = bg; c.fill();
        c.fillStyle = color; c.font = `700 9px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(txt, ix, iy + 0.5);
        ix += 18;
      };
      if (enc) icon('密', '#e6d4ff', 'rgba(80,42,150,0.92)');
      if (jam) icon('扰', '#3a2400', 'rgba(255,196,72,0.92)');
      if (sh) icon('盾', '#0c2c3a', 'rgba(120,220,255,0.92)');
      // 技能冷却指示（主动技能塔）
      if (t.def.skill) {
        const cd = t.skillCooldown || 0;
        const total = t.def.skill.cooldown || 1;
        const sx = p.x + 25, sy = p.y - 15;
        c.beginPath(); c.arc(sx, sy, 8, 0, Math.PI * 2);
        c.fillStyle = 'rgba(5,12,20,0.82)'; c.fill();
        if (cd > 0.02) {
          c.beginPath(); c.arc(sx, sy, 8, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - cd / total));
          c.strokeStyle = '#ffd45c'; c.lineWidth = 2; c.stroke();
          c.fillStyle = '#cfe0ee'; c.font = `700 9px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(String(Math.ceil(cd)), sx, sy + 0.5);
        } else {
          c.beginPath(); c.arc(sx, sy, 8, 0, Math.PI * 2);
          c.strokeStyle = t.type === 'repair' ? '#6bffa0' : '#ff8fd0'; c.lineWidth = 2; c.stroke();
          c.fillStyle = t.type === 'repair' ? '#8dffb8' : '#ffb3e0'; c.font = `700 9px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('技', sx, sy + 0.5);
        }
      }
    }

    // ---------- 敌人状态条 ----------
    let boss = null;
    for (const e of st.enemies) {
      if (e.dead) continue;
      if (e.def.flags.boss) { boss = e; continue; }
      const stealthed = game._isStealthed(e);
      const flying = e.def.flags.flying;
      const showBars = !stealthed && (e.hp < e.maxHp - 0.5 || e.shield > 0 || e.revealed || view.selectedEnemyId === e.id || e.type === 'trojan' || e.type === 'packer' || e.type === 'ransomware');
      const topY = flying ? 3.55 : e.type === 'mirage' ? 2.5 : 1.25 + (e.def.size || 0.4) * 1.0;
      const p = r.projectGrid(e.pos.x, e.pos.y, topY);
      if (stealthed) {
        if (p.ok) {
          c.globalAlpha = 0.55 + 0.2 * Math.sin(now * 5 + e.id);
          c.fillStyle = '#9fb6ff'; c.font = `700 14px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('?', p.x, p.y - 4);
          c.globalAlpha = 1;
        }
        continue;
      }
      if (!p.ok) continue;
      if (showBars) {
        const bw = clamp(22 + (e.def.size || 0.35) * 14, 24, 40);
        const ratio = e.hp / e.maxHp;
        const col = e.type === 'packer' ? '#ffc24a' : ratio < 0.35 ? '#ff5252' : e.def.flags.encrypts ? '#c084fc' : '#ff7a6b';
        this.bar(p.x - bw / 2, p.y - 8, bw, 4, ratio, col, { border: 'rgba(0,0,0,0.55)' });
        if (e.shield > 0) this.bar(p.x - bw / 2, p.y - 14.5, bw, 3, e.shield / Math.max(1, e.maxShield || e.shield), '#ffd45c');
        // 状态小徽记
        let ix = p.x - 8, iy = p.y - 23;
        const tag = (txt, bg, fg) => {
          c.beginPath(); c.arc(ix, iy, 7, 0, Math.PI * 2); c.fillStyle = bg; c.fill();
          c.fillStyle = fg; c.font = `700 8.5px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(txt, ix, iy + 0.4);
          ix += 16;
        };
        if (e.trappedUntil > st.time + 1e-6) tag('困', 'rgba(255,90,160,0.92)', '#2a0012');
        if (e.slowUntil > st.time + 1e-6) tag('缓', 'rgba(120,210,255,0.92)', '#03202c');
        if (e.blockTowerId != null) tag('挡', 'rgba(255,150,80,0.92)', '#2a1000');
        if (e.tauntingId != null && e.blockTowerId == null) tag('诱', 'rgba(255,120,200,0.92)', '#2a0016');
        if (e.state === 'siege' || e.state === 'siege-attack') tag('攻', 'rgba(255,90,70,0.95)', '#2a0600');
        if (e.type === 'trojan' && e.revealed) tag('显', 'rgba(120,240,255,0.92)', '#032028');
        if (e.def.flags.encrypts && e.attackCooldown > 0 && e.attackCooldown < 0.55) tag('加', 'rgba(190,130,255,0.92)', '#1a0630');
      }
    }

    // ---------- Boss 血条 ----------
    if (boss) {
      const def = boss.def;
      const bw = 440, bh = 13;
      const bx = W / 2 - bw / 2;
      const by = 84;
      c.fillStyle = 'rgba(5,10,18,0.86)';
      this.rr(bx - 14, by - 24, bw + 28, 58, 12); c.fill();
      c.strokeStyle = rgba(def.color || '#ff4d6d', 0.7); c.lineWidth = 1.5; this.rr(bx - 14, by - 24, bw + 28, 58, 12); c.stroke();
      c.fillStyle = '#ffe9e9'; c.font = `700 14px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(`${def.name}`, bx, by - 10);
      c.font = `600 11px ${FONT}`; c.fillStyle = '#ffc9a8'; c.textAlign = 'right';
      const phaseTxt = boss.phase >= 2 ? '第三阶段' : boss.phase === 1 ? '第二阶段' : '第一阶段';
      c.fillText(`${phaseTxt}${boss.shield > 0 ? ' · 护盾生效中' : ''}`, bx + bw, by - 10);
      this.bar(bx, by, bw, bh, boss.hp / boss.maxHp, def.color || '#ff4d6d', { bg: 'rgba(30,8,12,0.9)', border: 'rgba(255,255,255,0.18)' });
      if (boss.shield > 0) this.bar(bx, by + bh + 4, bw, 4, boss.shield / Math.max(1, boss.maxShield || boss.shield), '#ffd45c');
      c.textAlign = 'center'; c.fillStyle = '#ffd9d9'; c.font = `700 15px ${FONT}`;
      // 阶段刻度
      if (def.phases && def.phases.length) {
        for (const ph of def.phases) {
          if (ph.hpPct != null && ph.hpPct > 0 && ph.hpPct < 1) {
            const tx = bx + bw * ph.hpPct;
            c.fillStyle = 'rgba(255,255,255,0.65)';
            c.fillRect(tx - 1, by - 2, 2, bh + 4);
          }
        }
      }
      if (boss.trappedUntil > st.time + 1e-6) {
        this.pill(W / 2, by + bh + 18, `被困 ${(boss.trappedUntil - st.time).toFixed(1)}s`, { size: 11, color: '#ffd0e8', border: 'rgba(255,110,180,0.8)', h: 20 });
      }
    }

    // ---------- Boss 预警地块倒计时文字 ----------
    for (const a of st.bossActions) {
      if (a.applied) continue;
      const left = Math.max(0, a.applyAt - st.time);
      const cells = a.kind === 'surge' ? (a.nodes || []) : (a.tiles || []);
      for (const cell of cells) {
        const gx = cell % cols, gy = Math.floor(cell / cols);
        const p = r.projectGrid(gx, gy, 0.55);
        if (!p.ok) continue;
        const txt = a.kind === 'surge' ? `节点受冲出 ${left.toFixed(1)}s` : a.kind === 'lock' ? `封锁 ${left.toFixed(1)}s` : `黑洞 ${left.toFixed(1)}s`;
        this.pill(p.x, p.y, txt, { size: 11, weight: 700, color: '#fff1e6', bg: 'rgba(36,10,6,0.85)', border: a.kind === 'lock' ? 'rgba(255,140,64,0.9)' : 'rgba(200,130,255,0.9)', h: 20 });
      }
    }

    // ---------- 演示光标与点击波纹 ----------
    if (view.ripples && view.ripples.length) {
      for (const rp of view.ripples) {
        const age = now - rp.born;
        if (age < 0 || age > 0.55) continue;
        const k = age / 0.55;
        c.beginPath();
        c.arc(rp.x, rp.y, 6 + k * 26, 0, Math.PI * 2);
        c.strokeStyle = `rgba(255,214,110,${(1 - k) * 0.95})`;
        c.lineWidth = 2.5 - k * 1.4;
        c.stroke();
        c.beginPath();
        c.arc(rp.x, rp.y, 2.5, 0, Math.PI * 2);
        c.fillStyle = `rgba(255,236,170,${(1 - k) * 0.9})`;
        c.fill();
      }
    }
    const cur = view.cursor;
    if (cur) {
      const x = cur.x, y = cur.y;
      c.save();
      if (cur.down) {
        c.beginPath(); c.arc(x, y, 17, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,205,90,0.28)'; c.fill();
        c.strokeStyle = 'rgba(255,220,130,0.95)'; c.lineWidth = 2; c.stroke();
      } else {
        c.beginPath(); c.arc(x, y, 12, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(255,214,110,0.45)'; c.lineWidth = 1.5; c.stroke();
      }
      // 箭头指针
      c.translate(x, y);
      c.beginPath();
      c.moveTo(0, 0); c.lineTo(0, 19); c.lineTo(5.2, 14.6); c.lineTo(8.8, 22); c.lineTo(12, 20.4); c.lineTo(8.4, 13.2); c.lineTo(14.6, 12.6); c.closePath();
      c.fillStyle = cur.down ? '#ffd45c' : '#fff4d6';
      c.fill();
      c.strokeStyle = '#1a1206'; c.lineWidth = 1.6; c.lineJoin = 'round'; c.stroke();
      c.restore();
      if (cur.label) {
        this.pill(x + 18, y + 30, cur.label, { size: 12, weight: 700, color: '#1a1206', bg: 'rgba(255,214,110,0.95)', align: 'left', h: 24 });
      }
      if (cur.dragText) {
        this.pill(x + 18, y + 58, cur.dragText, { size: 11.5, weight: 600, color: '#fff2cc', bg: 'rgba(24,16,6,0.86)', border: 'rgba(255,200,90,0.7)', align: 'left', h: 22 });
      }
    }

    // ---------- 预览提示 & 工具提示 ----------
    const mouse = view.mouse;
    if (preview && preview.cell != null && mouse && preview.label && live) {
      const ok = preview.ok;
      const bg = ok ? 'rgba(6,22,20,0.88)' : preview.warn ? 'rgba(40,24,4,0.9)' : 'rgba(40,8,8,0.9)';
      const border = ok ? 'rgba(90,240,190,0.8)' : preview.warn ? 'rgba(255,190,80,0.85)' : 'rgba(255,110,110,0.85)';
      const text = preview.label;
      c.font = `600 12px ${FONT}`;
      const tw = c.measureText(text).width + 18;
      const bx = clamp(mouse.x + 18, 8, W - tw - 8);
      const by = clamp(mouse.y + 46, 70, H - 34);
      c.fillStyle = bg; this.rr(bx, by, tw, 26, 7); c.fill();
      c.strokeStyle = border; c.lineWidth = 1; this.rr(bx, by, tw, 26, 7); c.stroke();
      c.fillStyle = ok ? '#c9ffe9' : preview.warn ? '#ffe6b0' : '#ffc9c9';
      c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillText(text, bx + 9, by + 13.5);
      // 改道信息
      if (preview.changedRoutes && preview.changedRoutes.length) {
        let ly = by + 31;
        for (const cr of preview.changedRoutes) {
          const t2 = cr.text || `${cr.id} 路线：${cr.oldLen} → ${cr.newLen} 格`;
          c.font = `600 11.5px ${FONT}`;
          const w2 = c.measureText(t2).width + 16;
          c.fillStyle = 'rgba(8,10,18,0.88)'; this.rr(bx, ly, w2, 23, 6); c.fill();
          c.strokeStyle = rgba(scene.palette.entranceColors[cr.id] || '#45d7ff', 0.85); c.lineWidth = 1; this.rr(bx, ly, w2, 23, 6); c.stroke();
          c.fillStyle = rgba(scene.palette.entranceColors[cr.id] || '#45d7ff', 1);
          c.textAlign = 'left'; c.textBaseline = 'middle';
          c.fillText(t2, bx + 8, ly + 12);
          ly += 26;
        }
      }
    }
    if (view.tooltip && view.tooltip.lines && view.tooltip.lines.length) {
      const tp = view.tooltip;
      const tx = clamp(tp.x ?? (mouse ? mouse.x + 18 : W / 2), 8, W - 280);
      const ty = clamp(tp.y ?? (mouse ? mouse.y + 20 : H / 2), 70, H - 120);
      c.font = `700 12.5px ${FONT}`;
      let wTxt = c.measureText(tp.title || '').width;
      c.font = `500 11.5px ${FONT}`;
      for (const ln of tp.lines) wTxt = Math.max(wTxt, c.measureText(ln).width);
      const bw = Math.min(300, wTxt + 22), bh = 30 + tp.lines.length * 17;
      c.fillStyle = 'rgba(6,12,22,0.92)'; this.rr(tx, ty, bw, bh, 8); c.fill();
      c.strokeStyle = rgba(tp.color || '#45d7ff', 0.7); c.lineWidth = 1; this.rr(tx, ty, bw, bh, 8); c.stroke();
      c.textAlign = 'left'; c.textBaseline = 'middle';
      c.fillStyle = rgba(tp.color || '#8fe6ff', 1); c.font = `700 12.5px ${FONT}`;
      c.fillText(tp.title || '', tx + 11, ty + 15);
      c.fillStyle = '#d5e5f2'; c.font = `500 11.5px ${FONT}`;
      tp.lines.forEach((ln, i) => c.fillText(ln, tx + 11, ty + 33 + i * 17));
    }

    // ---------- 浮动文字 ----------
    for (let i = r.floaters.length - 1; i >= 0; i--) {
      const f = r.floaters[i];
      const age = now - f.born;
      if (age < 0) continue;
      if (age > f.life) { r.floaters.splice(i, 1); continue; }
      const k = age / f.life;
      let p;
      if (f.wy != null) p = r.projectGrid(f.gx, f.gy, f.wy);
      else p = r.projectGrid(f.gx, f.gy, f.y);
      if (!p.ok) continue;
      const al = k < 0.62 ? 1 : 1 - (k - 0.62) / 0.38;
      const x = clamp(p.x, 60, W - 60), y = clamp(p.y - k * f.rise, 80, H - 20);
      c.globalAlpha = Math.max(0, al);
      c.font = `800 ${f.size}px ${FONT}`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 3.5; c.strokeStyle = 'rgba(3,6,10,0.85)';
      c.strokeText(f.text, x, y);
      c.fillStyle = rgbStr(f.rgb, 1);
      c.fillText(f.text, x, y);
      c.globalAlpha = 1;
    }

    // ---------- 演示聚焦暗角 ----------
    if (view.vignetteFocus) {
      const vf = view.vignetteFocus; // {x, y, r} css px
      const g = c.createRadialGradient(vf.x, vf.y, vf.r * 0.55, vf.x, vf.y, Math.max(W, H) * 0.75);
      g.addColorStop(0, 'rgba(2,4,10,0)');
      g.addColorStop(1, `rgba(2,4,10,${vf.alpha ?? 0.5})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
  }
}