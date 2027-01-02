/**
 * SVG 渲染器：把场景数据渲染为静态、自包含、可下载的 SVG 字符串。
 * - 多行解释合并为一个 <text> + 多个 <tspan>（中文换行更稳）；
 * - 文本节点与属性统一 XML 转义；
 * - 仅线条图实线描边带 hn-draw / pathLength，供页面内做“落笔”动画；
 *   下载出去的 SVG 本身不带任何依赖动画的样式，静态即完整。
 */

function stripControl(value) {
  return String(value ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

function escapeXml(value) {
  return stripControl(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// 属性统一用双引号包裹，单引号无需转义，字体栈里的 'Noto Serif SC' 可保持可读。
function escapeAttr(value) {
  return stripControl(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) throw new Error(`SVG 渲染收到非法数字：${value}`);
  return String(Math.round(num * 1000) / 1000);
}

function sanitizeIdPrefix(value) {
  const cleaned = String(value ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'hn-card';
}

function hasStroke(primitive) {
  return Boolean(primitive.stroke && primitive.stroke !== 'none' && Number(primitive.strokeWidth || 0) > 0);
}

function renderStrokeAttrs(primitive) {
  if (!hasStroke(primitive)) return '';
  let attrs = ` stroke="${escapeAttr(primitive.stroke)}" stroke-width="${fmt(primitive.strokeWidth)}"`;
  if (primitive.lineCap) attrs += ` stroke-linecap="${escapeAttr(primitive.lineCap)}"`;
  if (primitive.lineJoin) attrs += ` stroke-linejoin="${escapeAttr(primitive.lineJoin)}"`;
  if (Array.isArray(primitive.dash) && primitive.dash.length > 0) {
    attrs += ` stroke-dasharray="${primitive.dash.map(fmt).join(' ')}"`;
  }
  return attrs;
}

function renderOpacityAttr(primitive) {
  if (primitive.opacity === undefined || primitive.opacity === null) return '';
  if (Number(primitive.opacity) >= 1) return '';
  return ` opacity="${fmt(primitive.opacity)}"`;
}

function drawAttributes(primitive, context) {
  const isDashed = Array.isArray(primitive.dash) && primitive.dash.length > 0;
  if (!context.inMotif || !hasStroke(primitive) || isDashed) return '';
  return ' class="hn-draw" pathLength="1"';
}

function textAttributes(primitive) {
  let attrs = ` x="${fmt(primitive.x)}" y="${fmt(primitive.y)}"`;
  attrs += ` fill="${escapeAttr(primitive.fill)}"`;
  attrs += ` font-family="${escapeAttr(primitive.fontFamily)}"`;
  attrs += ` font-size="${fmt(primitive.fontSize)}"`;
  attrs += ` font-weight="${fmt(primitive.fontWeight ?? 400)}"`;
  attrs += ` text-anchor="${escapeAttr(primitive.textAnchor ?? 'start')}"`;
  if (Number(primitive.letterSpacing || 0) !== 0) {
    attrs += ` letter-spacing="${fmt(primitive.letterSpacing)}"`;
  }
  return attrs;
}

function renderTextPrimitive(primitive) {
  return `<text${textAttributes(primitive)}>${escapeXml(primitive.text)}</text>`;
}

function renderTextBlock(primitives, index) {
  const first = primitives[index];
  const lines = [first];
  let cursor = index + 1;
  while (
    cursor < primitives.length &&
    primitives[cursor].type === 'text' &&
    primitives[cursor].blockId &&
    primitives[cursor].blockId === first.blockId
  ) {
    lines.push(primitives[cursor]);
    cursor += 1;
  }

  const spans = lines
    .map((line) => `<tspan x="${fmt(line.x)}" y="${fmt(line.y)}">${escapeXml(line.text)}</tspan>`)
    .join('');
  return {
    markup: `<text${textAttributes(first)}>${spans}</text>`,
    nextIndex: cursor,
  };
}

function renderPrimitive(primitive, context, indent) {
  const pad = ' '.repeat(indent);
  const opacity = renderOpacityAttr(primitive);

  if (primitive.type === 'rect') {
    let attrs = ` x="${fmt(primitive.x)}" y="${fmt(primitive.y)}" width="${fmt(primitive.w)}" height="${fmt(primitive.h)}"`;
    attrs += ` fill="${escapeAttr(primitive.fill || 'none')}"`;
    attrs += renderStrokeAttrs(primitive);
    attrs += opacity;
    attrs += drawAttributes(primitive, context);
    return `${pad}<rect${attrs}/>`;
  }

  if (primitive.type === 'line') {
    let attrs = ` x1="${fmt(primitive.x1)}" y1="${fmt(primitive.y1)}" x2="${fmt(primitive.x2)}" y2="${fmt(primitive.y2)}"`;
    attrs += ` stroke="${escapeAttr(primitive.stroke)}" stroke-width="${fmt(primitive.strokeWidth)}"`;
    if (primitive.lineCap) attrs += ` stroke-linecap="${escapeAttr(primitive.lineCap)}"`;
    if (primitive.lineJoin) attrs += ` stroke-linejoin="${escapeAttr(primitive.lineJoin)}"`;
    if (Array.isArray(primitive.dash) && primitive.dash.length > 0) {
      attrs += ` stroke-dasharray="${primitive.dash.map(fmt).join(' ')}"`;
    }
    attrs += opacity;
    attrs += drawAttributes(primitive, context);
    return `${pad}<line${attrs}/>`;
  }

  if (primitive.type === 'circle') {
    let attrs = ` cx="${fmt(primitive.cx)}" cy="${fmt(primitive.cy)}" r="${fmt(primitive.r)}"`;
    attrs += ` fill="${escapeAttr(primitive.fill || 'none')}"`;
    attrs += renderStrokeAttrs(primitive);
    attrs += opacity;
    attrs += drawAttributes(primitive, context);
    return `${pad}<circle${attrs}/>`;
  }

  if (primitive.type === 'path') {
    let attrs = ` d="${escapeAttr(primitive.d)}"`;
    attrs += ` fill="${escapeAttr(primitive.fill || 'none')}"`;
    attrs += renderStrokeAttrs(primitive);
    attrs += opacity;
    attrs += drawAttributes(primitive, context);
    return `${pad}<path${attrs}/>`;
  }

  if (primitive.type === 'group') {
    const scale = primitive.scale ?? 1;
    const transform = scale === 1
      ? `translate(${fmt(primitive.x)} ${fmt(primitive.y)})`
      : `translate(${fmt(primitive.x)} ${fmt(primitive.y)}) scale(${fmt(scale)})`;
    const lines = [`${pad}<g transform="${escapeAttr(transform)}">`];
    for (const child of primitive.children) {
      lines.push(renderPrimitive(child, context, indent + 2));
    }
    lines.push(`${pad}</g>`);
    return lines.join('\n');
  }

  throw new Error(`SVG 渲染器不支持图元：${primitive.type}`);
}

function renderLayerPrimitives(primitives, context, indent) {
  const pad = ' '.repeat(indent);
  const lines = [];
  let i = 0;
  while (i < primitives.length) {
    const primitive = primitives[i];
    if (primitive.type === 'text') {
      if (primitive.blockId) {
        const block = renderTextBlock(primitives, i);
        lines.push(`${pad}${block.markup}`);
        i = block.nextIndex;
      } else {
        lines.push(`${pad}${renderTextPrimitive(primitive)}`);
        i += 1;
      }
    } else {
      lines.push(renderPrimitive(primitive, context, indent));
      i += 1;
    }
  }
  return lines;
}

export function renderSceneToSvg(scene, options = {}) {
  if (!scene || !Array.isArray(scene.layers)) {
    throw new Error('renderSceneToSvg 需要场景数据');
  }

  const id = sanitizeIdPrefix(options.idPrefix ?? 'hn-card');
  const titleId = `${id}-title`;
  const descId = `${id}-desc`;
  const width = fmt(scene.width ?? 400);
  const height = fmt(scene.height ?? 600);
  const viewBox = scene.viewBox ?? `0 0 ${scene.width ?? 400} ${scene.height ?? 600}`;

  const lines = [];
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${escapeAttr(viewBox)}" role="img" aria-labelledby="${escapeAttr(titleId)} ${escapeAttr(descId)}" class="hn-svg" data-kind="${escapeAttr(scene.kind ?? 'hanyu-xinjie-card')}" data-word="${escapeAttr(scene.word ?? '')}" data-seed="${escapeAttr(scene.seed ?? '')}">`,
  );
  lines.push(`  <title id="${escapeAttr(titleId)}">${escapeXml(scene.aria?.title ?? '汉语新解')}</title>`);
  lines.push(`  <desc id="${escapeAttr(descId)}">${escapeXml(scene.aria?.description ?? '')}</desc>`);

  for (const layer of scene.layers) {
    const layerId = escapeAttr(layer.id ?? 'layer');
    const label = layer.label ? ` data-label="${escapeAttr(layer.label)}"` : '';
    lines.push(`  <g class="hn-layer" data-layer="${layerId}"${label}>`);
    const context = { inMotif: layer.id === 'motif' };
    lines.push(...renderLayerPrimitives(layer.primitives, context, 4));
    lines.push('  </g>');
  }

  lines.push('</svg>');
  return lines.join('\n');
}

export { escapeXml, escapeAttr };