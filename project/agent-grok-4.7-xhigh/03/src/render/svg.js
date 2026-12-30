/**
 * SVG 渲染器：把场景图元输出为可独立打开的 400×600 SVG。
 * 解释层多行合并为一个 <text> + 多个 <tspan>。
 */

const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function escapeXml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(CONTROL_RE, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function escapeAttr(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(CONTROL_RE, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeIdPrefix(prefix) {
  const cleaned = String(prefix ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'hn-card';
}

function num(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
}

function normalizePrimitive(primitive) {
  const next = { ...primitive };
  if ((next.stroke && next.stroke !== 'none') || next.strokeWidth) {
    if (!next.lineCap) next.lineCap = 'round';
    if (!next.lineJoin) next.lineJoin = 'round';
  }
  return next;
}

function strokeAttrs(primitive, extraClass) {
  const parts = [];
  if (primitive.stroke && primitive.stroke !== 'none') {
    parts.push(`stroke="${escapeAttr(primitive.stroke)}"`);
    parts.push(`stroke-width="${num(primitive.strokeWidth ?? 1)}"`);
    parts.push(`stroke-linecap="${escapeAttr(primitive.lineCap || 'round')}"`);
    parts.push(`stroke-linejoin="${escapeAttr(primitive.lineJoin || 'round')}"`);
  }
  if (primitive.dash) {
    const dash = Array.isArray(primitive.dash) ? primitive.dash.join(' ') : String(primitive.dash);
    parts.push(`stroke-dasharray="${escapeAttr(dash)}"`);
  }
  if (extraClass) parts.push(`class="${extraClass}" pathLength="1"`);
  return parts.join(' ');
}

function shouldDrawAnimate(primitive, layerId) {
  if (layerId !== 'motif') return false;
  if (primitive.dash) return false;
  if (!primitive.stroke || primitive.stroke === 'none') return false;
  return primitive.type === 'path' || primitive.type === 'line' || primitive.type === 'circle' || primitive.type === 'rect';
}

function renderPrimitive(raw, layerId) {
  const primitive = normalizePrimitive(raw);
  if (primitive.type === 'group') {
    const scale = primitive.scale ?? 1;
    const transform = scale === 1
      ? `translate(${num(primitive.x)} ${num(primitive.y)})`
      : `translate(${num(primitive.x)} ${num(primitive.y)}) scale(${num(scale)})`;
    const children = (primitive.children || []).map((child) => renderPrimitive(child, layerId)).join('');
    return `<g transform="${transform}">${children}</g>`;
  }

  if (primitive.type === 'rect') {
    const fill = primitive.fill && primitive.fill !== 'none' ? ` fill="${escapeAttr(primitive.fill)}"` : ' fill="none"';
    const stroke = strokeAttrs(primitive, shouldDrawAnimate(primitive, layerId) ? 'hn-draw' : '');
    return `<rect x="${num(primitive.x)}" y="${num(primitive.y)}" width="${num(primitive.w)}" height="${num(primitive.h)}"${fill}${stroke ? ` ${stroke}` : ''}/>`;
  }

  if (primitive.type === 'line') {
    const stroke = strokeAttrs(primitive, shouldDrawAnimate(primitive, layerId) ? 'hn-draw' : '');
    return `<line x1="${num(primitive.x1)}" y1="${num(primitive.y1)}" x2="${num(primitive.x2)}" y2="${num(primitive.y2)}"${stroke ? ` ${stroke}` : ''}/>`;
  }

  if (primitive.type === 'circle') {
    const fill = primitive.fill && primitive.fill !== 'none' ? ` fill="${escapeAttr(primitive.fill)}"` : ' fill="none"';
    const stroke = strokeAttrs(primitive, shouldDrawAnimate(primitive, layerId) ? 'hn-draw' : '');
    return `<circle cx="${num(primitive.cx)}" cy="${num(primitive.cy)}" r="${num(primitive.r)}"${fill}${stroke ? ` ${stroke}` : ''}/>`;
  }

  if (primitive.type === 'path') {
    const fill = primitive.fill && primitive.fill !== 'none' ? ` fill="${escapeAttr(primitive.fill)}"` : ' fill="none"';
    const stroke = strokeAttrs(primitive, shouldDrawAnimate(primitive, layerId) ? 'hn-draw' : '');
    return `<path d="${escapeAttr(primitive.d)}"${fill}${stroke ? ` ${stroke}` : ''}/>`;
  }

  if (primitive.type === 'text') {
    return renderTextNode(primitive);
  }

  return '';
}

function textAttrs(primitive) {
  const parts = [
    `x="${num(primitive.x)}"`,
    `y="${num(primitive.y)}"`,
    `fill="${escapeAttr(primitive.fill)}"` ,
    `font-family="${escapeAttr(primitive.fontFamily)}"`,
    `font-size="${num(primitive.fontSize)}"`,
    `font-weight="${num(primitive.fontWeight ?? 500)}"`,
    `text-anchor="${escapeAttr(primitive.textAnchor || 'start')}"`,
  ];
  if (primitive.letterSpacing) parts.push(`letter-spacing="${num(primitive.letterSpacing)}"`);
  return parts.join(' ');
}

function renderTextNode(primitive) {
  return `<text ${textAttrs(primitive)}>${escapeXml(primitive.text)}</text>`;
}

function renderExplanation(primitives) {
  const decorations = [];
  const lines = [];
  for (const primitive of primitives) {
    if (primitive.type === 'text' && primitive.blockId === 'explanation') lines.push(primitive);
    else decorations.push(renderPrimitive(primitive, 'explanation'));
  }
  if (lines.length === 0) return decorations.join('');
  const first = lines[0];
  const tspans = lines
    .map((line) => `<tspan x="${num(line.x)}" y="${num(line.y)}">${escapeXml(line.text)}</tspan>`)
    .join('');
  return `${decorations.join('')}<text ${textAttrs(first)}>${tspans}</text>`;
}

export function renderSceneToSvg(scene, options = {}) {
  if (!scene || typeof scene !== 'object') {
    throw new Error('renderSceneToSvg 需要场景数据');
  }
  const prefix = sanitizeIdPrefix(options.idPrefix);
  const titleId = `${prefix}-title`;
  const descId = `${prefix}-desc`;
  const layers = (scene.layers || []).map((layer) => {
    const body = layer.id === 'explanation'
      ? renderExplanation(layer.primitives || [])
      : (layer.primitives || []).map((primitive) => renderPrimitive(primitive, layer.id)).join('');
    return `<g class="hn-layer" data-layer="${escapeAttr(layer.id)}" data-label="${escapeAttr(layer.label || '')}">${body}</g>`;
  }).join('');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${num(scene.width)}" height="${num(scene.height)}" viewBox="${escapeAttr(scene.viewBox || `0 0 ${scene.width} ${scene.height}`)}" role="img" aria-labelledby="${escapeAttr(`${titleId} ${descId}`)}" class="hn-svg" data-kind="${escapeAttr(scene.kind || 'hanyu-xinjie-card')}" data-word="${escapeAttr(scene.word || '')}" data-seed="${escapeAttr(String(scene.seed ?? scene.layoutSeed ?? ''))}">`,
    `<title id="${escapeAttr(titleId)}">${escapeXml(scene.aria?.title || '')}</title>`,
    `<desc id="${escapeAttr(descId)}">${escapeXml(scene.aria?.description || '')}</desc>`,
    layers,
    '</svg>',
  ].join('');
}
