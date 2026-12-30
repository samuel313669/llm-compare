/**
 * Canvas 渲染器：按场景图元绘制，支持 3× 导出 PNG。
 */

function assertContext(ctx) {
  if (!ctx || typeof ctx.save !== 'function' || typeof ctx.fillText !== 'function') {
    throw new Error('需要 CanvasRenderingContext2D');
  }
}

function applyStroke(ctx, primitive) {
  ctx.strokeStyle = primitive.stroke && primitive.stroke !== 'none' ? primitive.stroke : '#000';
  ctx.lineWidth = primitive.strokeWidth ?? 1;
  ctx.lineCap = primitive.lineCap || 'round';
  ctx.lineJoin = primitive.lineJoin || 'round';
  if (primitive.dash) ctx.setLineDash(Array.isArray(primitive.dash) ? primitive.dash : [4, 3]);
  else ctx.setLineDash([]);
}

function drawText(ctx, primitive) {
  const size = primitive.fontSize || 16;
  const weight = primitive.fontWeight ?? 500;
  ctx.font = `${weight} ${size}px ${primitive.fontFamily || 'serif'}`;
  ctx.fillStyle = primitive.fill || '#000';
  ctx.textBaseline = 'alphabetic';
  const text = String(primitive.text ?? '');
  const spacing = Number(primitive.letterSpacing || 0);
  const chars = Array.from(text);

  if (!spacing) {
    ctx.textAlign = primitive.textAnchor === 'middle' ? 'center' : primitive.textAnchor === 'end' ? 'right' : 'left';
    ctx.fillText(text, primitive.x, primitive.y);
    return;
  }

  ctx.textAlign = 'left';
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * Math.max(0, chars.length - 1);
  let cursor = primitive.x;
  if (primitive.textAnchor === 'middle') cursor -= total / 2;
  else if (primitive.textAnchor === 'end') cursor -= total;
  chars.forEach((ch, index) => {
    ctx.fillText(ch, cursor, primitive.y);
    cursor += widths[index] + spacing;
  });
}

function drawPrimitive(ctx, primitive) {
  ctx.save();
  try {
    if (primitive.type === 'group') {
      ctx.translate(primitive.x || 0, primitive.y || 0);
      if (primitive.scale && primitive.scale !== 1) ctx.scale(primitive.scale, primitive.scale);
      for (const child of primitive.children || []) drawPrimitive(ctx, child);
      return;
    }

    if (primitive.type === 'rect') {
      if (primitive.fill && primitive.fill !== 'none') {
        ctx.fillStyle = primitive.fill;
        ctx.fillRect(primitive.x, primitive.y, primitive.w, primitive.h);
      }
      if (primitive.stroke && primitive.stroke !== 'none') {
        applyStroke(ctx, primitive);
        ctx.strokeRect(primitive.x, primitive.y, primitive.w, primitive.h);
      }
      return;
    }

    if (primitive.type === 'line') {
      applyStroke(ctx, primitive);
      ctx.beginPath();
      ctx.moveTo(primitive.x1, primitive.y1);
      ctx.lineTo(primitive.x2, primitive.y2);
      ctx.stroke();
      return;
    }

    if (primitive.type === 'circle') {
      ctx.beginPath();
      ctx.arc(primitive.cx, primitive.cy, primitive.r, 0, Math.PI * 2);
      if (primitive.fill && primitive.fill !== 'none') {
        ctx.fillStyle = primitive.fill;
        ctx.fill();
      }
      if (primitive.stroke && primitive.stroke !== 'none') {
        applyStroke(ctx, primitive);
        ctx.stroke();
      }
      return;
    }

    if (primitive.type === 'path') {
      applyStroke(ctx, primitive);
      if (typeof Path2D === 'function') {
        const path = new Path2D(primitive.d);
        if (primitive.fill && primitive.fill !== 'none') {
          ctx.fillStyle = primitive.fill;
          ctx.fill(path);
        }
        if (primitive.stroke && primitive.stroke !== 'none') ctx.stroke(path);
      }
      return;
    }

    if (primitive.type === 'text') {
      drawText(ctx, primitive);
    }
  } finally {
    ctx.restore();
  }
}

export function drawSceneOnCanvas(ctx, scene, options = {}) {
  assertContext(ctx);
  if (!scene || typeof scene !== 'object' || !Array.isArray(scene.layers)) {
    throw new Error('需要场景数据');
  }
  const scale = options.scale === undefined ? 1 : Number(options.scale);
  if (!Number.isFinite(scale) || scale <= 0) {
    throw new Error('scale 必须是正数');
  }

  ctx.save();
  ctx.scale(scale, scale);
  for (const layer of scene.layers) {
    for (const primitive of layer.primitives || []) {
      drawPrimitive(ctx, primitive);
    }
  }
  ctx.restore();
}
