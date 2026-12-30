/* =========================================================================
 * MiniFigma · render — SVG scene rendering + export (SVG / PNG)
 * ========================================================================= */
function paintIsFaded(paint) { return paint && paint.type === 'solid' && paint.opacity !== undefined && paint.opacity < 1; }
function paintRef(paint, w, h, idBase, defs) {
  if (!paint || paint.type === 'none') return 'none';
  if (paint.type === 'solid') return esc(paint.color || '#000000');
  const gid = 'g_' + idBase;
  const v = gradVector(paint, w, h);
  const stops = [...(paint.stops || [])].sort((a, b) => a.offset - b.offset).map(s =>
    `<stop offset="${round(clamp(s.offset, 0, 1), 4)}" stop-color="${esc(s.color)}"${(s.opacity !== undefined && s.opacity < 1) ? ` stop-opacity="${round(s.opacity, 3)}"` : ''}/>`
  ).join('');
  defs.push(`<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="${round(v.x1, 2)}" y1="${round(v.y1, 2)}" x2="${round(v.x2, 2)}" y2="${round(v.y2, 2)}">${stops}</linearGradient>`);
  return `url(#${gid})`;
}
function fillOpacityAttr(paint) { return paintIsFaded(paint) ? ` fill-opacity="${round(paint.opacity, 3)}"` : ''; }
function strokeAttrs(node) {
  const s = node.stroke;
  if (!s || !(s.width > 0)) return '';
  const cap = s.style === 'dotted' ? 'round' : 'butt';
  let out = ` stroke="${esc(s.color || '#000000')}" stroke-width="${round(s.width, 2)}" stroke-linejoin="round" stroke-linecap="${cap}"`;
  const dash = strokeDash(s);
  if (dash) out += ` stroke-dasharray="${dash}"`;
  return out;
}
function shadowAttr(node, mode, defs) {
  const sh = node.shadow;
  if (!sh || !sh.enabled) return '';
  if (mode === 'export' && node.type === 'frame') return '';
  const fid = 'sh_' + node.id;
  const std = round(Math.max(0, sh.blur || 0) / 2, 2);
  defs.push(`<filter id="${fid}" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB"><feDropShadow dx="${round(sh.x || 0, 2)}" dy="${round(sh.y || 0, 2)}" stdDeviation="${std}" flood-color="${esc(sh.color || '#000000')}" flood-opacity="${round(sh.opacity ?? 0.3, 3)}"/></filter>`);
  return ` filter="url(#${fid})"`;
}
function textInnerHTML(node, defs, mode) {
  const lay = textLayout(node);
  const fill = paintRef(node.fill, node.w, node.h, node.id, defs);
  const fo = fillOpacityAttr(node.fill);
  const anchor = node.align === 'center' ? 'middle' : node.align === 'right' ? 'end' : 'start';
  const tx = node.align === 'center' ? node.w / 2 : node.align === 'right' ? node.w : 0;
  const base0 = round(lay.lh / 2 + lay.size * 0.34, 2);
  const fam = (FONTS[node.fontFamily] || FONTS.sans).css;
  const ls = node.letterSpacing ? ` letter-spacing="${round(node.letterSpacing, 2)}"` : '';
  const sh = shadowAttr(node, mode, defs);
  const tspans = lay.lines.map((l, i) => {
    const txt = l === '' ? '\u200b' : esc(l);
    return `<tspan x="${round(tx, 2)}"${i > 0 ? ` dy="${round(lay.lh, 2)}"` : ''}>${txt}</tspan>`;
  }).join('');
  return `<text xml:space="preserve" x="${round(tx, 2)}" y="${base0}" font-family="${esc(fam)}" font-size="${round(lay.size, 2)}" font-weight="${node.fontWeight || 400}"${ls} text-anchor="${anchor}" fill="${fill}"${fo}${sh}>${tspans}</text>`;
}
/**
 * Render a node (and its subtree) into an SVG group string.
 * parentMatrix is the transform of the node's parent in the output's coordinate system.
 */
function renderNodeHTML(node, parentMatrix, mode, defs, overrideMatrix) {
  if (!node.visible) return '';
  if (ui.textEdit && node.id === ui.textEdit.nodeId) return '';
  const localM = Mat.local(node);
  const m = Mat.mul(parentMatrix, localM);
  const own = overrideMatrix || localM;
  const tf = `matrix(${round(own[0], 5)} ${round(own[1], 5)} ${round(own[2], 5)} ${round(own[3], 5)} ${round(own[4], 3)} ${round(own[5], 3)})`;
  const op = node.opacity < 1 ? ` opacity="${round(node.opacity, 3)}"` : '';
  const pe = (node.locked && mode !== 'export') ? ' pointer-events="none"' : '';
  const idAttrs = mode === 'export' ? '' : ` data-id="${node.id}" data-type="${node.type}"`;
  let inner = '';
  const w = round(node.w, 2), h = round(node.h, 2);
  switch (node.type) {
    case 'frame': {
      const fill = paintRef(node.fill, node.w, node.h, node.id, defs);
      const fo = fillOpacityAttr(node.fill);
      const r = Math.min(node.radius || 0, Math.min(node.w, node.h) / 2);
      const fid = 'clip_' + node.id;
      defs.push(`<clipPath id="${fid}"><rect x="0" y="0" width="${w}" height="${h}"${r ? ` rx="${round(r, 2)}"` : ''}/></clipPath>`);
      const bg = `<g${shadowAttr(node, mode, defs)}><rect x="0" y="0" width="${w}" height="${h}"${r ? ` rx="${round(r, 2)}"` : ''} fill="${fill}"${fo}/></g>`;
      const kids = (node.children || []).map(c => renderNodeHTML(c, m, mode, defs)).join('');
      inner = bg + `<g clip-path="url(#${fid})">${kids}</g>`;
      return `<g${idAttrs} transform="${tf}"${op}${pe}>${inner}</g>`;
    }
    case 'group': {
      const kids = (node.children || []).map(c => renderNodeHTML(c, m, mode, defs)).join('');
      return `<g${idAttrs} transform="${tf}"${op}${shadowAttr(node, mode, defs)}${pe}>${kids}</g>`;
    }
    case 'rect': {
      const r = Math.min(node.radius || 0, Math.min(node.w, node.h) / 2);
      inner = `<rect x="0" y="0" width="${w}" height="${h}"${r > 0 ? ` rx="${round(r, 2)}"` : ''} fill="${paintRef(node.fill, node.w, node.h, node.id, defs)}"${fillOpacityAttr(node.fill)}${strokeAttrs(node)}${shadowAttr(node, mode, defs)}/>`;
      break;
    }
    case 'ellipse': {
      inner = `<ellipse cx="${round(node.w / 2, 2)}" cy="${round(node.h / 2, 2)}" rx="${round(node.w / 2, 2)}" ry="${round(node.h / 2, 2)}" fill="${paintRef(node.fill, node.w, node.h, node.id, defs)}"${fillOpacityAttr(node.fill)}${strokeAttrs(node)}${shadowAttr(node, mode, defs)}/>`;
      break;
    }
    case 'star': {
      inner = `<path d="${starPointsD(node)}" fill="${paintRef(node.fill, node.w, node.h, node.id, defs)}"${fillOpacityAttr(node.fill)}${strokeAttrs(node)}${shadowAttr(node, mode, defs)}/>`;
      break;
    }
    case 'line': {
      inner = `<line x1="0" y1="0" x2="${w}" y2="${h}" ${strokeAttrs(node) || 'stroke="#f5f6fa" stroke-width="3" stroke-linecap="round"'}${shadowAttr(node, mode, defs)}/>`;
      break;
    }
    case 'path': {
      const d = pathToD(node.points, node.closed);
      inner = `<path d="${d}" fill="${paintRef(node.fill, node.w, node.h, node.id, defs)}"${fillOpacityAttr(node.fill)}${strokeAttrs(node)}${shadowAttr(node, mode, defs)}/>`;
      break;
    }
    case 'text': {
      inner = textInnerHTML(node, defs, mode);
      break;
    }
    default:
      inner = '';
  }
  return `<g${idAttrs} transform="${tf}"${op}${pe}>${inner}</g>`;
}

function renderWorld() {
  const defs = [];
  const html = doc.nodes.map(n => renderNodeHTML(n, Mat.id(), 'canvas', defs)).join('');
  $('#scene-defs').innerHTML = defs.join('');
  $('#world').innerHTML = html;
}

/* ---------------- export ---------------- */
function collectExportNodes() {
  reindex();
  const sel = ui.selection.map(id => getNode(id)).filter(Boolean);
  let nodes;
  if (sel.length) nodes = sel.filter(n => !sel.some(o => o !== n && isAncestor(o.id, n.id)));
  else nodes = doc.nodes.filter(n => n.visible);
  // keep document z-order
  const order = []; walkNodes(n => order.push(n));
  const idx = new Map(order.map((n, i) => [n.id, i]));
  nodes = nodes.filter(n => idx.has(n.id)).sort((a, b) => idx.get(a.id) - idx.get(b.id));
  return nodes;
}
function buildExportSVG() {
  reindex();
  const nodes = collectExportNodes();
  if (!nodes.length) return null;
  const b = bboxUnion(nodes.map(n => worldAABB(n)));
  const minX = Math.floor(b.x1), minY = Math.floor(b.y1);
  const W = Math.max(1, Math.ceil(b.x2) - minX), H = Math.max(1, Math.ceil(b.y2) - minY);
  const defs = [];
  const body = nodes.map(n => {
    const p = getParent(n.id);
    const pm = p ? worldMatrixOf(p.id) : Mat.id();
    return renderNodeHTML(n, pm, 'export', defs, Mat.mul(pm, Mat.local(n)));
  }).join('\n');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${minX} ${minY} ${W} ${H}">\n<defs>${defs.join('')}</defs>\n${body}\n</svg>`;
  return { svg, width: W, height: H, minX, minY };
}
function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.style.display = 'none';
  document.body.appendChild(a); a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
}
function exportSVGFile() {
  const res = buildExportSVG();
  if (!res) { showToast('画布为空，没有可导出的内容'); return null; }
  triggerDownload(new Blob([res.svg], { type: 'image/svg+xml;charset=utf-8' }), 'minifigma-export.svg');
  showToast(`已导出 SVG · ${res.width} × ${res.height} px`);
  return res;
}
function svgToPngBlob(svg, width, height, scale = 2) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    img.onload = () => {
      try {
        const s = Math.min(scale, 4096 / Math.max(width, height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(width * s));
        canvas.height = Math.max(1, Math.round(height * s));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(blob => blob ? resolve({ blob, width: canvas.width, height: canvas.height }) : reject(new Error('toBlob failed')), 'image/png');
      } catch (err) { URL.revokeObjectURL(url); reject(err); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('SVG image load failed')); };
    img.src = url;
  });
}
async function exportPNGFile() {
  const res = buildExportSVG();
  if (!res) { showToast('画布为空，没有可导出的内容'); return null; }
  try {
    const { blob, width, height } = await svgToPngBlob(res.svg, res.width, res.height, 2);
    triggerDownload(blob, 'minifigma-export.png');
    showToast(`已导出 PNG · ${width} × ${height} px`);
    return { blob, width, height };
  } catch (err) {
    showToast('PNG 导出失败：' + err.message);
    return null;
  }
}