/* =========================================================================
 * MiniFigma · overlay — screen-space selection UI, node editing, smart guides
 * ========================================================================= */
const ROT_CURSOR = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><path d='M19 12a7 7 0 1 1-2.05-4.95' fill='none' stroke='white' stroke-width='4'/><path d='M19 12a7 7 0 1 1-2.05-4.95' fill='none' stroke='black' stroke-width='2'/><path d='M19.5 3.5V8H15' fill='none' stroke='white' stroke-width='4'/><path d='M19.5 3.5V8H15' fill='none' stroke='black' stroke-width='2'/></svg>\") 12 12, crosshair";
const HANDLE_CURSORS = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize', rot: ROT_CURSOR };

function cameraMatrix() { return [view.zoom, 0, 0, view.zoom, view.tx, view.ty]; }
function getSelNodes() { return ui.selection.map(getNode).filter(Boolean); }

function getSelectionFrame() {
  const nodes = getSelNodes();
  if (!nodes.length) return null;
  if (nodes.length === 1) {
    const n = nodes[0];
    if (!n.visible) return null;
    const wm = worldMatrixOf(n.id);
    const cm = Mat.mul(cameraMatrix(), wm);
    const edgeOnly = n.type === 'text';
    const local = [['nw', 0, 0], ['n', n.w / 2, 0], ['ne', n.w, 0], ['e', n.w, n.h / 2], ['se', n.w, n.h], ['s', n.w / 2, n.h], ['sw', 0, n.h], ['w', 0, n.h / 2]];
    const handles = [];
    local.forEach(([id, x, y]) => {
      if (edgeOnly && id.length === 2) return;
      const p = Mat.apply(cm, x, y);
      handles.push({ id, x: p.x, y: p.y });
    });
    let rot = null;
    if (n.type !== 'frame') { const rp = Mat.apply(cm, n.w / 2, -26 / view.zoom); rot = { id: 'rot', x: rp.x, y: rp.y }; }
    const topMid = Mat.apply(cm, n.w / 2, 0);
    return { single: n, nodes, matrix: wm, combined: cm, handles, rot, topMid, rotated: Math.abs(((n.rotation % 360) + 360) % 360) > 0.01 };
  }
  const box = selectionAABB(nodes);
  const x1 = box.x1 * view.zoom + view.tx, y1 = box.y1 * view.zoom + view.ty;
  const x2 = box.x2 * view.zoom + view.tx, y2 = box.y2 * view.zoom + view.ty;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  const handles = [
    { id: 'nw', x: x1, y: y1 }, { id: 'n', x: cx, y: y1 }, { id: 'ne', x: x2, y: y1 }, { id: 'e', x: x2, y: cy },
    { id: 'se', x: x2, y: y2 }, { id: 's', x: cx, y: y2 }, { id: 'sw', x: x1, y: y2 }, { id: 'w', x: x1, y: cy }
  ];
  const rot = nodes.some(n => n.type === 'frame') ? null : { id: 'rot', x: cx, y: y1 - 26 };
  return { single: null, nodes, box, matrix: null, combined: null, handles, rot, topMid: { x: cx, y: y1 }, rotated: false, screenBox: { x1, y1, x2, y2 } };
}

function hitHandle(sx, sy) {
  const f = getSelectionFrame();
  if (!f) return null;
  if (f.rot && Math.hypot(sx - f.rot.x, sy - f.rot.y) <= 9.5) return 'rot';
  let best = null, bd = Infinity;
  for (const h of f.handles) {
    const d = Math.hypot(sx - h.x, sy - h.y);
    if (d <= 8.5 && d < bd) { bd = d; best = h.id; }
  }
  return best;
}

function nodeScreenPolygon(n, cam) {
  const m = Mat.mul(cam || cameraMatrix(), worldMatrixOf(n.id));
  return [[0, 0], [n.w, 0], [n.w, n.h], [0, n.h]].map(([x, y]) => Mat.apply(m, x, y));
}
function pointsAttr(pts) { return pts.map(p => `${round(p.x, 2)},${round(p.y, 2)}`).join(' '); }

function guideSVG(g) {
  const isX = g.axis === 'x';
  const toS = (wx, wy) => ({ x: wx * view.zoom + view.tx, y: wy * view.zoom + view.ty });
  const A = isX ? toS(g.at, g.from) : toS(g.from, g.at);
  const B = isX ? toS(g.at, g.to) : toS(g.to, g.at);
  let s = `<g class="snap-guide" data-axis="${g.axis}">`;
  s += `<line x1="${round(A.x, 2)}" y1="${round(A.y, 2)}" x2="${round(B.x, 2)}" y2="${round(B.y, 2)}" stroke="#FF2E93" stroke-width="1.25" stroke-dasharray="5 4"/>`;
  [A, B].forEach(p => {
    s += `<path d="M ${round(p.x - 3.5, 2)} ${round(p.y - 3.5, 2)} L ${round(p.x + 3.5, 2)} ${round(p.y + 3.5, 2)} M ${round(p.x + 3.5, 2)} ${round(p.y - 3.5, 2)} L ${round(p.x - 3.5, 2)} ${round(p.y + 3.5, 2)}" stroke="#FF2E93" stroke-width="1.5" stroke-linecap="round"/>`;
  });
  if (g.label && g.gapFrom !== undefined && g.gapTo !== undefined) {
    const a = isX ? toS(g.at, g.gapFrom) : toS(g.gapFrom, g.at);
    const b = isX ? toS(g.at, g.gapTo) : toS(g.gapTo, g.at);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    // solid measuring bar between the two facing edges
    s += `<line x1="${round(a.x, 2)}" y1="${round(a.y, 2)}" x2="${round(b.x, 2)}" y2="${round(b.y, 2)}" stroke="#FF2E93" stroke-width="3" stroke-linecap="round"/>`;
    if (isX) {
      s += `<path d="M ${round(a.x - 5, 2)} ${round(a.y, 2)} H ${round(a.x + 5, 2)} M ${round(b.x - 5, 2)} ${round(b.y, 2)} H ${round(b.x + 5, 2)}" stroke="#FF2E93" stroke-width="2.4" stroke-linecap="round"/>`;
    } else {
      s += `<path d="M ${round(a.x, 2)} ${round(a.y - 5, 2)} V ${round(a.y + 5, 2)} M ${round(b.x, 2)} ${round(b.y - 5, 2)} V ${round(b.y + 5, 2)}" stroke="#FF2E93" stroke-width="2.4" stroke-linecap="round"/>`;
    }
    const tw = g.label.length * 6.6 + 14;
    s += `<g class="snap-label" data-label="${esc(g.label)}"><rect x="${round(mid.x - tw / 2, 2)}" y="${round(mid.y - 10, 2)}" width="${round(tw, 2)}" height="20" rx="5.5" fill="#FF2E93" stroke="#ffffff" stroke-width="1.2"/><text x="${round(mid.x, 2)}" y="${round(mid.y + 4, 2)}" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff" font-family="Inter, 'Segoe UI', sans-serif" letter-spacing="0.2">${esc(g.label)}</text></g>`;
  }
  s += '</g>';
  return s;
}

function renderOverlay() {
  const cam = cameraMatrix();
  const toS = (wx, wy) => ({ x: wx * view.zoom + view.tx, y: wy * view.zoom + view.ty });
  let svg = '';

  /* ---- frame name labels ---- */
  doc.nodes.forEach(f => {
    if (f.type !== 'frame' || !f.visible) return;
    const p = toS(f.x, f.y);
    if (p.x > 4000 || p.y > 4000) return;
    const sel = ui.selection.includes(f.id);
    svg += `<text class="ov-text frame-label" data-frame-label="${f.id}" x="${round(p.x, 2)}" y="${round(p.y - 9, 2)}" font-size="12" font-weight="600" fill="${sel ? '#54b9ff' : '#9aa2b0'}" letter-spacing="0.2">${esc(f.name)}</text>`;
  });

  /* ---- hover outline ---- */
  if (ui.hoverId && !ui.interaction && !ui.editing && !ui.spaceDown && ui.tool === 'select' && !ui.selection.includes(ui.hoverId)) {
    const n = getNode(ui.hoverId);
    if (n && n.visible) {
      svg += `<polygon points="${pointsAttr(nodeScreenPolygon(n, cam))}" fill="none" stroke="#0D99FF" stroke-width="1.5" opacity="0.95"/>`;
    }
  }

  /* ---- selection frame ---- */
  const f = !ui.editing && ui.tool === 'select' ? getSelectionFrame() : null;
  if (f) {
    if (f.single) {
      const pts = pointsAttr([[0, 0], [f.single.w, 0], [f.single.w, f.single.h], [0, f.single.h]].map(([x, y]) => Mat.apply(f.combined, x, y)));
      svg += `<polygon points="${pts}" fill="none" stroke="#0D99FF" stroke-width="1.5"/>`;
      if (f.rot) {
        svg += `<line x1="${round(f.topMid.x, 2)}" y1="${round(f.topMid.y, 2)}" x2="${round(f.rot.x, 2)}" y2="${round(f.rot.y, 2)}" stroke="#0D99FF" stroke-width="1.2" opacity="0.85"/>`;
        svg += `<circle cx="${round(f.rot.x, 2)}" cy="${round(f.rot.y, 2)}" r="4.8" fill="#ffffff" stroke="#0D99FF" stroke-width="1.6"/>`;
      }
    } else {
      f.nodes.forEach(n => { if (n.visible) svg += `<polygon points="${pointsAttr(nodeScreenPolygon(n, cam))}" fill="none" stroke="#0D99FF" stroke-width="1.2" opacity="0.75"/>`; });
      const sb = f.screenBox;
      svg += `<rect x="${round(sb.x1, 2)}" y="${round(sb.y1, 2)}" width="${round(sb.x2 - sb.x1, 2)}" height="${round(sb.y2 - sb.y1, 2)}" fill="none" stroke="#0D99FF" stroke-width="1.5"/>`;
      if (f.rot) {
        svg += `<line x1="${round(f.topMid.x, 2)}" y1="${round(f.topMid.y, 2)}" x2="${round(f.rot.x, 2)}" y2="${round(f.rot.y, 2)}" stroke="#0D99FF" stroke-width="1.2" opacity="0.85"/>`;
        svg += `<circle cx="${round(f.rot.x, 2)}" cy="${round(f.rot.y, 2)}" r="4.8" fill="#ffffff" stroke="#0D99FF" stroke-width="1.6"/>`;
      }
    }
    f.handles.forEach(h => {
      svg += `<rect x="${round(h.x - 4, 2)}" y="${round(h.y - 4, 2)}" width="8" height="8" rx="1.6" fill="#ffffff" stroke="#0D99FF" stroke-width="1.5"/>`;
    });
  }

  /* ---- node editing overlay ---- */
  if (ui.editing) {
    const n = getNode(ui.editing.nodeId);
    if (n && n.type === 'path') {
      const cm = Mat.mul(cam, worldMatrixOf(n.id));
      svg += `<path d="${pathToD(n.points, n.closed, cm)}" fill="none" stroke="#0D99FF" stroke-width="1.6" stroke-linejoin="round" class="edit-outline"/>`;
      n.points.forEach((p, i) => {
        const a = Mat.apply(cm, p.x, p.y);
        const hIn = { x: a.x + cm[0] * p.ix + cm[2] * p.iy, y: a.y + cm[1] * p.ix + cm[3] * p.iy };
        const hOut = { x: a.x + cm[0] * p.ox + cm[2] * p.oy, y: a.y + cm[1] * p.ox + cm[3] * p.oy };
        if (Math.hypot(p.ix, p.iy) > 0.01) {
          svg += `<line x1="${round(a.x, 2)}" y1="${round(a.y, 2)}" x2="${round(hIn.x, 2)}" y2="${round(hIn.y, 2)}" stroke="#0D99FF" stroke-width="1.15" opacity="0.9"/>`;
          svg += `<circle class="knob" data-knob="in" data-anchor="${i}" cx="${round(hIn.x, 2)}" cy="${round(hIn.y, 2)}" r="4.2" fill="#ffffff" stroke="#0D99FF" stroke-width="1.6"/>`;
        }
        if (Math.hypot(p.ox, p.oy) > 0.01) {
          svg += `<line x1="${round(a.x, 2)}" y1="${round(a.y, 2)}" x2="${round(hOut.x, 2)}" y2="${round(hOut.y, 2)}" stroke="#0D99FF" stroke-width="1.15" opacity="0.9"/>`;
          svg += `<circle class="knob" data-knob="out" data-anchor="${i}" cx="${round(hOut.x, 2)}" cy="${round(hOut.y, 2)}" r="4.2" fill="#ffffff" stroke="#0D99FF" stroke-width="1.6"/>`;
        }
      });
      n.points.forEach((p, i) => {
        const a = Mat.apply(cm, p.x, p.y);
        const sel = ui.editing.anchorIndex === i;
        const r = sel ? 5 : 4;
        svg += `<rect class="anchor${sel ? ' selected' : ''}" data-anchor="${i}" x="${round(a.x - r, 2)}" y="${round(a.y - r, 2)}" width="${r * 2}" height="${r * 2}" rx="1.4" fill="${sel ? '#0D99FF' : '#ffffff'}" stroke="${sel ? '#ffffff' : '#0D99FF'}" stroke-width="1.7"/>`;
      });
    }
  }

  /* ---- pen drawing preview ---- */
  if (ui.drawing && ui.drawing.tool === 'pen') {
    const dr = ui.drawing, pts = dr.anchors;
    if (pts.length) {
      const hoverClose = dr.hoverClose && pts.length >= 2;
      let d;
      if (hoverClose) d = pathToD(pts, true, cam);
      else {
        d = pathToD(pts, false, cam);
        const last = pts[pts.length - 1], cur = ui.cursorWorld;
        const p0 = Mat.apply(cam, last.x, last.y), p2 = toS(cur.x, cur.y);
        const c1 = Mat.apply(cam, last.x + last.ox, last.y + last.oy);
        const curved = Math.abs(last.ox) > 0.01 || Math.abs(last.oy) > 0.01;
        d += curved ? ` C ${round(c1.x, 2)} ${round(c1.y, 2)} ${round(p2.x, 2)} ${round(p2.y, 2)} ${round(p2.x, 2)} ${round(p2.y, 2)}` : ` L ${round(p2.x, 2)} ${round(p2.y, 2)}`;
      }
      svg += `<path class="pen-preview" d="${d}" fill="${dr.closedFill || 'none'}" fill-opacity="${hoverClose ? 0.14 : 0}" stroke="${dr.previewColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;
      // handles
      pts.forEach((p, i) => {
        const a = toS(p.x, p.y);
        if (Math.hypot(p.ix, p.iy) > 0.01) {
          const h = toS(p.x + p.ix, p.y + p.iy);
          svg += `<line x1="${round(a.x, 2)}" y1="${round(a.y, 2)}" x2="${round(h.x, 2)}" y2="${round(h.y, 2)}" stroke="#0D99FF" stroke-width="1.2"/>`;
          svg += `<circle cx="${round(h.x, 2)}" cy="${round(h.y, 2)}" r="4" fill="#0D99FF" stroke="#ffffff" stroke-width="1.6"/>`;
        }
        if (Math.hypot(p.ox, p.oy) > 0.01) {
          const h = toS(p.x + p.ox, p.y + p.oy);
          svg += `<line x1="${round(a.x, 2)}" y1="${round(a.y, 2)}" x2="${round(h.x, 2)}" y2="${round(h.y, 2)}" stroke="#0D99FF" stroke-width="1.2"/>`;
          svg += `<circle cx="${round(h.x, 2)}" cy="${round(h.y, 2)}" r="4" fill="#ffffff" stroke="#0D99FF" stroke-width="1.6"/>`;
        }
      });
      pts.forEach((p, i) => {
        const a = toS(p.x, p.y);
        const active = i === pts.length - 1;
        svg += `<rect x="${round(a.x - 4, 2)}" y="${round(a.y - 4, 2)}" width="8" height="8" rx="1.4" fill="${active ? '#0D99FF' : '#ffffff'}" stroke="#0D99FF" stroke-width="1.6"/>`;
      });
      if (pts.length >= 2) {
        const first = toS(pts[0].x, pts[0].y);
        svg += `<circle cx="${round(first.x, 2)}" cy="${round(first.y, 2)}" r="${dr.hoverClose ? 10 : 8}" fill="none" stroke="${dr.hoverClose ? '#0D99FF' : '#ffffff'}" stroke-width="${dr.hoverClose ? 2 : 1.3}" opacity="${dr.hoverClose ? 1 : 0.65}" stroke-dasharray="${dr.hoverClose ? 'none' : '3 3'}"/>`;
      }
    }
  }

  /* ---- shape creation preview ---- */
  if (ui.drawing && ui.drawing.tool !== 'pen' && ui.drawing.box) {
    const dr = ui.drawing, b = dr.box;
    const p1 = toS(b.x, b.y), p2 = toS(b.x + b.w, b.y + b.h);
    const sw = p2.x - p1.x, sh = p2.y - p1.y;
    if (dr.tool === 'line') {
      const q1 = toS(dr.x1, dr.y1), q2 = toS(dr.x2, dr.y2);
      svg += `<line x1="${round(q1.x, 2)}" y1="${round(q1.y, 2)}" x2="${round(q2.x, 2)}" y2="${round(q2.y, 2)}" stroke="#0D99FF" stroke-width="2.4" stroke-linecap="round"/>`;
      svg += `<circle cx="${round(q1.x, 2)}" cy="${round(q1.y, 2)}" r="3.5" fill="#ffffff" stroke="#0D99FF" stroke-width="1.5"/><circle cx="${round(q2.x, 2)}" cy="${round(q2.y, 2)}" r="3.5" fill="#ffffff" stroke="#0D99FF" stroke-width="1.5"/>`;
    } else if (dr.tool === 'frame') {
      svg += `<rect x="${round(p1.x, 2)}" y="${round(p1.y, 2)}" width="${round(sw, 2)}" height="${round(sh, 2)}" fill="#ffffff" fill-opacity="0.86" stroke="#0D99FF" stroke-width="1.6"/>`;
    } else if (dr.tool === 'ellipse') {
      svg += `<ellipse cx="${round((p1.x + p2.x) / 2, 2)}" cy="${round((p1.y + p2.y) / 2, 2)}" rx="${round(Math.abs(sw) / 2, 2)}" ry="${round(Math.abs(sh) / 2, 2)}" fill="rgba(13,153,255,0.16)" stroke="#0D99FF" stroke-width="1.6"/>`;
    } else if (dr.tool === 'star') {
      const tmp = { points: 5, innerRatio: 0.42, w: Math.abs(sw), h: Math.abs(sh) };
      const d = starPointsD(tmp);
      svg += `<path d="${d}" transform="translate(${round(Math.min(p1.x, p2.x), 2)} ${round(Math.min(p1.y, p2.y), 2)})" fill="rgba(13,153,255,0.16)" stroke="#0D99FF" stroke-width="1.6"/>`;
    } else {
      svg += `<rect x="${round(p1.x, 2)}" y="${round(p1.y, 2)}" width="${round(sw, 2)}" height="${round(sh, 2)}" fill="rgba(13,153,255,0.16)" stroke="#0D99FF" stroke-width="1.6"/>`;
    }
    const label = `${Math.round(b.w)} × ${Math.round(b.h)}`;
    const cx = dr.tool === 'line' ? (toS(dr.x1, dr.y1).x + toS(dr.x2, dr.y2).x) / 2 : (p1.x + p2.x) / 2;
    const cy = dr.tool === 'line' ? (toS(dr.x1, dr.y1).y + toS(dr.x2, dr.y2).y) / 2 - 18 : (dr.tool === 'frame' ? p1.y - 10 : p2.y + 18);
    const tw = label.length * 6.4 + 14;
    const lx = dr.tool === 'frame' ? p1.x + tw / 2 : cx;
    svg += `<g class="dim-badge"><rect x="${round(lx - tw / 2, 2)}" y="${round(cy - 10, 2)}" width="${round(tw, 2)}" height="20" rx="5.5" fill="#0D99FF"/><text x="${round(lx, 2)}" y="${round(cy + 4, 2)}" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff" font-family="Inter, 'Segoe UI', sans-serif">${label}</text></g>`;
  }

  /* ---- marquee selection ---- */
  if (ui.marquee) {
    const m = ui.marquee;
    const a = toS(Math.min(m.x1, m.x2), Math.min(m.y1, m.y2)), b = toS(Math.max(m.x1, m.x2), Math.max(m.y1, m.y2));
    svg += `<rect x="${round(a.x, 2)}" y="${round(a.y, 2)}" width="${round(b.x - a.x, 2)}" height="${round(b.y - a.y, 2)}" fill="rgba(13,153,255,0.14)" stroke="#0D99FF" stroke-width="1.2"/>`;
  }

  /* ---- smart guides ---- */
  ui.guides.forEach(g => { svg += guideSVG(g); });

  /* ---- dimension badge while transforming ---- */
  if (ui.dimBadge) {
    const { x, y, text } = ui.dimBadge;
    const tw = text.length * 6.4 + 16;
    svg += `<g class="dim-badge"><rect x="${round(x - tw / 2, 2)}" y="${round(y - 10, 2)}" width="${round(tw, 2)}" height="20" rx="5.5" fill="#0D99FF"/><text x="${round(x, 2)}" y="${round(y + 4, 2)}" text-anchor="middle" font-size="11" font-weight="700" fill="#ffffff" font-family="Inter, 'Segoe UI', sans-serif">${esc(text)}</text></g>`;
  }

  $('#overlay').innerHTML = svg;
}