/**
 * Canvas 2D 渲染器：与 SVG 渲染器共享同一份场景数据，用于导出 3× 高清 PNG。
 * 不依赖 DOM：调用方准备好 <canvas> 的 2D context，并按 scale 设好画布像素尺寸即可。
 */

function assertFinite(value, label) {
  const num = Number(value);
  if (!Number.isFinite(num)) throw new Error(`Canvas 渲染收到非法数字（${label}）：${value}`);
  return num;
}

function hasStroke(primitive) {
  return Boolean(primitive.stroke && primitive.stroke !== 'none' && Number(primitive.strokeWidth || 0) > 0);
}

function applyStrokeState(ctx, primitive) {
  ctx.strokeStyle = primitive.stroke;
  ctx.lineWidth = assertFinite(primitive.strokeWidth, 'strokeWidth');
  ctx.lineCap = primitive.lineCap || 'butt';
  ctx.lineJoin = primitive.lineJoin || 'miter';
  if (Array.isArray(primitive.dash) && primitive.dash.length > 0) {
    ctx.setLineDash(primitive.dash.map((v) => assertFinite(v, 'dash')));
  } else {
    ctx.setLineDash([]);
  }
}

function applyOpacity(ctx, primitive) {
  const opacity = primitive.opacity === undefined || primitive.opacity === null ? 1 : Number(primitive.opacity);
  if (opacity >= 1) return;
  const current = typeof ctx.globalAlpha === 'number' ? ctx.globalAlpha : 1;
  ctx.globalAlpha = current * Math.max(0, opacity);
}

function drawText(ctx, primitive) {
  const fontSize = assertFinite(primitive.fontSize, 'fontSize');
  const fontWeight = primitive.fontWeight ?? 400;
  const anchor = primitive.textAnchor ?? 'start';
  const text = String(primitive.text ?? '');
  const letterSpacing = Number(primitive.letterSpacing || 0);

  ctx.font = `${fontWeight} ${fontSize}px ${primitive.fontFamily}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = primitive.fill;

  if (!letterSpacing || Array.from(text).length <= 1) {
    ctx.textAlign = anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left';
    ctx.fillText(text, primitive.x, primitive.y);
    return;
  }

  // 逐字排布实现字距（Canvas 的 letterSpacing 兼容性不够稳），并保持 anchor 对齐。
  const chars = Array.from(text);
  const widths = chars.map((ch) => {
    const measured = ctx.measureText(ch);
    return measured && Number.isFinite(measured.width) ? measured.width : fontSize;
  });
  const total = widths.reduce((sum, w) => sum + w, 0) + letterSpacing * (chars.length - 1);

  let cursor = primitive.x;
  if (anchor === 'middle') cursor -= total / 2;
  else if (anchor === 'end') cursor -= total;

  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursor, primitive.y);
    cursor += widths[i] + letterSpacing;
  }
}

function drawPrimitive(ctx, primitive) {
  ctx.save();
  applyOpacity(ctx, primitive);

  if (primitive.type === 'rect') {
    const x = assertFinite(primitive.x, 'x');
    const y = assertFinite(primitive.y, 'y');
    const w = assertFinite(primitive.w, 'w');
    const h = assertFinite(primitive.h, 'h');
    if (primitive.fill && primitive.fill !== 'none') {
      ctx.fillStyle = primitive.fill;
      ctx.fillRect(x, y, w, h);
    }
    if (hasStroke(primitive)) {
      applyStrokeState(ctx, primitive);
      ctx.strokeRect(x, y, w, h);
    }
  } else if (primitive.type === 'line') {
    ctx.beginPath();
    ctx.moveTo(assertFinite(primitive.x1, 'x1'), assertFinite(primitive.y1, 'y1'));
    ctx.lineTo(assertFinite(primitive.x2, 'x2'), assertFinite(primitive.y2, 'y2'));
    applyStrokeState(ctx, primitive);
    ctx.stroke();
  } else if (primitive.type === 'circle') {
    ctx.beginPath();
    ctx.arc(
      assertFinite(primitive.cx, 'cx'),
      assertFinite(primitive.cy, 'cy'),
      assertFinite(primitive.r, 'r'),
      0,
      Math.PI * 2,
    );
    if (primitive.fill && primitive.fill !== 'none') {
      ctx.fillStyle = primitive.fill;
      ctx.fill();
    }
    if (hasStroke(primitive)) {
      applyStrokeState(ctx, primitive);
      ctx.stroke();
    }
  } else if (primitive.type === 'path') {
    if (typeof Path2D === 'undefined') {
      throw new Error('当前环境缺少 Path2D，无法在 Canvas 上绘制路径');
    }
    const path = new Path2D(primitive.d);
    if (primitive.fill && primitive.fill !== 'none') {
      ctx.fillStyle = primitive.fill;
      ctx.fill(path);
    }
    if (hasStroke(primitive)) {
      applyStrokeState(ctx, primitive);
      ctx.stroke(path);
    }
  } else if (primitive.type === 'group') {
    ctx.translate(assertFinite(primitive.x, 'x'), assertFinite(primitive.y, 'y'));
    const scale = primitive.scale ?? 1;
    if (scale !== 1) ctx.scale(assertFinite(scale, 'scale'), assertFinite(scale, 'scale'));
    for (const child of primitive.children) drawPrimitive(ctx, child);
  } else if (primitive.type === 'text') {
    drawText(ctx, primitive);
  } else {
    ctx.restore();
    throw new Error(`Canvas 渲染器不支持图元：${primitive.type}`);
  }

  ctx.restore();
}

export function drawSceneOnCanvas(ctx, scene, options = {}) {
  if (!ctx) throw new Error('drawSceneOnCanvas 需要 CanvasRenderingContext2D');
  if (!scene || !Array.isArray(scene.layers)) throw new Error('drawSceneOnCanvas 需要场景数据');
  const scale = options.scale ?? 1;
  if (!Number.isFinite(scale) || scale <= 0) throw new Error(`非法的 scale：${options.scale}`);

  ctx.save();
  ctx.scale(scale, scale);
  for (const layer of scene.layers) {
    for (const primitive of layer.primitives) drawPrimitive(ctx, primitive);
  }
  ctx.restore();
  return ctx;
}