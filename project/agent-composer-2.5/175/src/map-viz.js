import { projectMap, clamp } from './math.js';
import { motionVector, HOTSPOT_TRACK } from './plates.js';
import { BOUNDARY_SEGMENTS, boundaryColor } from './boundaries.js';

export function drawMap(ctx, state, w, h) {
  const age = state.ageMa;
  const lands = state.lands;
  const ocean = ctx.createLinearGradient(0, 0, 0, h);
  ocean.addColorStop(0, '#0f2840');
  ocean.addColorStop(1, '#081018');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(61,90,156,0.12)';
  for (let lon = -180; lon <= 180; lon += 30) {
    const { x } = projectMap(lon, 0, w, h);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const { y } = projectMap(0, lat, w, h);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  for (const land of lands) {
    ctx.beginPath();
    land.ring.forEach(([lon, lat], i) => {
      const { x, y } = projectMap(lon, lat, w, h);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, land.color);
    g.addColorStop(1, '#3a3028');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(240,160,75,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.lineWidth = 2.4;
  for (const seg of BOUNDARY_SEGMENTS) {
    const focused = seg.id === state.focus.id;
    ctx.strokeStyle = boundaryColor(seg.type);
    ctx.globalAlpha = focused ? 1 : 0.55;
    ctx.beginPath();
    seg.pts.forEach(([lon, lat], i) => {
      const { x, y } = projectMap(lon, lat, w, h);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  if (state.layers.vectors) {
    for (const land of lands) {
      const cx = land.ring.reduce((s, p) => s + p[0], 0) / land.ring.length;
      const cy = land.ring.reduce((s, p) => s + p[1], 0) / land.ring.length;
      const mv = motionVector(land.id, age);
      const a = projectMap(cx, cy, w, h);
      const b = projectMap(cx + mv.vx * 18, cy + mv.vy * 18, w, h);
      ctx.strokeStyle = '#f0a04b';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  if (state.layers.geomag && state.boundary.mode === 'divergent') {
    drawStripesOnRidge(ctx, state, w, h);
  }

  if (state.layers.quakes) {
    state.boundary.benioff.forEach((q, qi) => {
      const depth = q.depth;
      const lon = state.focus.lon + Math.sin(qi * 1.7) * 2.2;
      const lat = state.focus.lat + Math.cos(qi * 2.1) * 2.2;
      const { x, y } = projectMap(lon, lat, w, h);
      const r = 3 + q.mag * 0.6;
      const col = depth > 300 ? '#5a6bff' : depth > 100 ? '#f0a04b' : '#ff6b4d';
      ctx.fillStyle = col;
      ctx.globalAlpha = clamp(q.life / 8, 0.2, 1);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  for (const wv of state.boundary.waves) {
    const { x, y } = projectMap(wv.lon, wv.lat, w, h);
    ctx.strokeStyle = 'rgba(240,160,75,0.55)';
    const rp = Math.max(0, wv.rp * 0.35);
    const rs = Math.max(0, wv.rs * 0.35);
    ctx.beginPath();
    ctx.arc(x, y, rp, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(106,168,255,0.45)';
    ctx.beginPath();
    ctx.arc(x, y, rs, 0, Math.PI * 2);
    ctx.stroke();
  }

  drawHotspotChain(ctx, age, w, h, state.hotspot);
  if (state.focus) {
    const f = projectMap(state.focus.lon, state.focus.lat, w, h);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.strokeRect(f.x - 10, f.y - 10, 20, 20);
  }
}

function drawStripesOnRidge(ctx, state, w, h) {
  const seg = BOUNDARY_SEGMENTS.find((s) => s.id === 'mid-atlantic');
  if (!seg) return;
  let offset = 0;
  for (const stripe of state.boundary.stripes.slice(0, 28)) {
    offset += stripe.w;
    for (const side of [-1, 1]) {
      ctx.fillStyle = stripe.pol > 0 ? '#1e2a3a' : '#dfe8f5';
      ctx.globalAlpha = 0.55;
      for (const [lon, lat] of seg.pts) {
        const { x, y } = projectMap(lon + side * offset * 0.05, lat, w, h);
        ctx.fillRect(x - 2, y - 1, 4, 2);
      }
    }
  }
  ctx.globalAlpha = 1;
}

function drawHotspotChain(ctx, ageMa, w, h, hotspot) {
  for (const pt of HOTSPOT_TRACK) {
    if (pt.age > ageMa + 2) continue;
    const { x, y } = projectMap(pt.lon, pt.lat, w, h);
    ctx.fillStyle = pt.age < 3 ? '#ff5c33' : 'rgba(255,92,51,0.45)';
    const hr = Math.max(2, 4 + (8 - pt.age) * 0.4);
    ctx.beginPath();
    ctx.arc(x, y, hr, 0, Math.PI * 2);
    ctx.fill();
  }
  if (hotspot.active) {
    const { x, y } = projectMap(-158, 19.5, w, h);
    ctx.fillStyle = 'rgba(255,140,80,0.8)';
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fill();
  }
}