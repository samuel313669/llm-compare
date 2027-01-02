const View = {
  canvas: null,
  ctx: null,
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  rain: [],
  time: 0,
};

function initRenderer(canvas) {
  View.canvas = canvas;
  View.ctx = canvas.getContext('2d');
  fitCanvas();
  View.rain = Array.from({ length: 140 }, () => ({
    x: Math.random() * RND.WORLD_W,
    y: Math.random() * RND.WORLD_H,
    vy: 4 + Math.random() * 8,
    len: 8 + Math.random() * 14,
  }));
  window.addEventListener('resize', fitCanvas);
}

function fitCanvas() {
  const wrap = View.canvas.parentElement;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  View.canvas.width = w * dpr;
  View.canvas.height = h * dpr;
  View.canvas.style.width = `${w}px`;
  View.canvas.style.height = `${h}px`;
  View.scale = Math.min(w / RND.WORLD_W, h / RND.WORLD_H) * 0.96;
  View.offsetX = (w - RND.WORLD_W * View.scale) / 2;
  View.offsetY = (h - RND.WORLD_H * View.scale) / 2;
  View.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function worldToScreen(x, y) {
  return {
    x: View.offsetX + x * View.scale,
    y: View.offsetY + y * View.scale,
  };
}

function screenToWorld(sx, sy) {
  return {
    x: (sx - View.offsetX) / View.scale,
    y: (sy - View.offsetY) / View.scale,
  };
}

function congestionColor(c) {
  if (c < 0.35) return `rgb(52, 211, 153)`;
  if (c < 0.65) return `rgb(251, 191, 36)`;
  return `rgb(248, 113, 113)`;
}

function drawFrame(now) {
  const ctx = View.ctx;
  const wrap = View.canvas.parentElement;
  const w = wrap.clientWidth;
  const h = wrap.clientHeight;
  View.time = now * 0.001;

  ctx.save();
  ctx.fillStyle = '#050810';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(View.offsetX, View.offsetY);
  ctx.scale(View.scale, View.scale);

  for (const b of SimState.graph.buildings) {
    const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y - b.h);
    g.addColorStop(0, `hsla(${b.hue}, 45%, 18%, 0.95)`);
    g.addColorStop(1, `hsla(${b.hue}, 70%, 42%, 0.85)`);
    ctx.fillStyle = g;
    ctx.fillRect(b.x, b.y - b.h, b.w, b.h);
    for (let win = 0; win < 6; win++) {
      if (Math.random() > 0.55) {
        ctx.fillStyle = `hsla(${b.hue + 40}, 90%, 65%, ${0.25 + Math.sin(View.time * 2 + win) * 0.1})`;
        ctx.fillRect(b.x + 6 + (win % 3) * 12, b.y - b.h + 8 + Math.floor(win / 3) * 14, 5, 7);
      }
    }
  }

  for (const e of SimState.graph.edges) {
    const a = SimState.graph.nodeById[e.a];
    const b = SimState.graph.nodeById[e.b];
    ctx.beginPath();
    const wRoad = e.main ? 9 : 5;
    if (e.closed) {
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.35)';
      ctx.lineWidth = wRoad;
      ctx.setLineDash([6, 6]);
    } else {
      ctx.strokeStyle = congestionColor(e.congestion);
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = wRoad;
      ctx.setLineDash([]);
    }
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.strokeStyle = 'rgba(180, 210, 255, 0.12)';
    ctx.lineWidth = wRoad + 4;
    ctx.stroke();

    if (e.closed) {
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const blink = Math.sin(View.time * 8) > 0;
      ctx.fillStyle = blink ? '#fff' : '#ff3355';
      ctx.fillRect(mx - 10, my - 6, 20, 12);
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx - 10, my - 6, 20, 12);
      const wv = Math.sin(View.time * 5) * 3;
      ctx.fillStyle = 'rgba(60, 140, 255, 0.35)';
      ctx.beginPath();
      ctx.ellipse(mx, my + 8 + wv, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const sel = SimState.couriers.find((c) => c.id === SimState.selectedCourierId);
  if (sel && sel.pathEdges.length) {
    ctx.shadowColor = '#3ee7f2';
    ctx.shadowBlur = 12;
    ctx.strokeStyle = 'rgba(62, 231, 242, 0.85)';
    ctx.lineWidth = 4;
    ctx.setLineDash([]);
    for (const eid of sel.pathEdges) {
      const ep = edgeEndpoints(SimState.graph, eid);
      if (!ep) continue;
      ctx.beginPath();
      ctx.moveTo(ep.a.x, ep.a.y);
      ctx.lineTo(ep.b.x, ep.b.y);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  for (const n of SimState.graph.nodes) {
    if (SimState.islandNodes.has(n.id)) {
      ctx.fillStyle = 'rgba(248, 113, 113, 0.5)';
      ctx.beginPath();
      ctx.arc(n.x, n.y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    if (n.kinds.includes('swap')) {
      ctx.fillStyle = '#34d399';
      ctx.beginPath();
      ctx.arc(n.x, n.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const c of SimState.couriers) {
    const p = getCourierPixel(c);
    ctx.fillStyle = `hsl(${c.hue}, 85%, 58%)`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = c.id === SimState.selectedCourierId ? '#3ee7f2' : 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (c.stranded) {
      ctx.fillStyle = '#f87171';
      ctx.font = '10px sans-serif';
      ctx.fillText('!', p.x - 2, p.y - 10);
    }
  }

  ctx.restore();

  ctx.save();
  ctx.strokeStyle = 'rgba(180, 220, 255, 0.08)';
  for (const drop of View.rain) {
    drop.y += drop.vy;
    drop.x += 0.6;
    if (drop.y > h) {
      drop.y = -10;
      drop.x = Math.random() * w;
    }
    const sx = View.offsetX + (drop.x / RND.WORLD_W) * RND.WORLD_W * View.scale;
    ctx.beginPath();
    ctx.moveTo(sx, drop.y);
    ctx.lineTo(sx + 2, drop.y + drop.len * View.scale * 0.08);
    ctx.stroke();
  }
  ctx.restore();

  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.2, w / 2, h / 2, h * 0.75);
  vig.addColorStop(0, 'transparent');
  vig.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}