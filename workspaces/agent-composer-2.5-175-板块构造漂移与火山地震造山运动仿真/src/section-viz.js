import { temperatureAt, meltFraction } from './mantle.js';
import { clamp, lerp } from './math.js';

export function drawSection(ctx, state, mantleField, w, h) {
  const mode = state.boundary.mode;
  const layers = [
    { name: '大气', y0: 0, y1: h * 0.08, color: '#0a1020' },
    { name: '大陆地壳', y0: h * 0.08, y1: h * 0.16, color: '#5c4a3a' },
    { name: '大洋地壳', y0: h * 0.14, y1: h * 0.2, color: '#2a3a48' },
    { name: '岩石圈', y0: h * 0.18, y1: h * 0.28, color: '#3d4654' },
    { name: '软流圈', y0: h * 0.28, y1: h * 0.38, color: '#4a2840' },
    { name: '上地幔', y0: h * 0.38, y1: h * 0.72, color: '#6b2038' },
    { name: '下地幔', y0: h * 0.72, y1: h, color: '#3e1428' },
  ];

  for (const L of layers) {
    ctx.fillStyle = L.color;
    ctx.fillRect(0, L.y0, w, L.y1 - L.y0);
  }

  if (state.layers.isotherms || state.layers.heatflow) {
    for (let j = 0; j < 12; j++) {
      const y = h * 0.1 + (j / 11) * h * 0.88;
      ctx.strokeStyle = `rgba(240,160,75,${0.08 + j * 0.02})`;
      ctx.beginPath();
      for (let x = 0; x < w; x += 6) {
        const T = temperatureAt(x, y, w, h, state.mantlePower, mode, state.hotspot);
        const wobble = Math.sin(x * 0.02 + j) * (120 - T) * 0.01;
        const yy = y + wobble;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }

  if (state.layers.heatflow) {
    const img = ctx.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        const T = temperatureAt(x, y, w, h, state.mantlePower, mode, state.hotspot);
        const melt = meltFraction(T);
        const idx = (y * w + x) * 4;
        img.data[idx] = clamp(T - 400, 0, 255);
        img.data[idx + 1] = clamp(80 + melt * 140, 0, 255);
        img.data[idx + 2] = clamp(40 + (1 - melt) * 30, 0, 255);
        img.data[idx + 3] = 35;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  ctx.fillStyle = 'rgba(255,180,90,0.65)';
  for (const p of mantleField.particles) {
    ctx.fillRect(p.x, p.y, 2, 2);
  }

  drawBoundarySection(ctx, state, w, h);

  if (state.boundary.erupting > 0) {
    const x = w * 0.58;
    const smoke = state.boundary.erupting;
    ctx.fillStyle = `rgba(200,200,210,${clamp(smoke / 6, 0, 0.55)})`;
    ctx.beginPath();
    ctx.ellipse(x, h * 0.05, 18 + smoke * 4, 10 + smoke * 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff5c33';
    ctx.fillRect(x - 4, h * 0.08, 8, 12);
  }
}

function drawBoundarySection(ctx, state, w, h) {
  const mode = state.boundary.mode;
  const cx = w * 0.5;
  if (mode.startsWith('convergent')) {
    ctx.strokeStyle = '#1e335c';
    ctx.fillStyle = '#1a2540';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + 40, h * 0.2);
    ctx.lineTo(cx - 20, h * 0.55);
    ctx.lineTo(cx - 60, h * 0.92);
    ctx.stroke();
    if (mode === 'convergent-continent') {
      const peak = state.boundary.orogenyHeight;
      const px = cx + 30;
      const py = h * 0.08;
      const ph = lerp(20, 90, peak / 8849);
      ctx.fillStyle = '#8f9cb5';
      ctx.beginPath();
      ctx.moveTo(px - 40, h * 0.16);
      ctx.lineTo(px, py - ph);
      ctx.lineTo(px + 38, h * 0.16);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,92,51,${0.25 + state.boundary.magma * 0.5})`;
      ctx.beginPath();
      ctx.arc(cx + 20, h * 0.22, 10 + state.boundary.magma * 18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,100,80,0.45)';
    state.boundary.benioff.forEach((q, i) => {
      const yy = h * 0.2 + (q.depth / 700) * h * 0.7;
      ctx.beginPath();
      ctx.arc(cx - i * 2, yy, 2 + q.mag * 0.4, 0, Math.PI * 2);
      ctx.stroke();
    });
  } else if (mode === 'divergent') {
    ctx.strokeStyle = '#4da3ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, h * 0.14);
    ctx.lineTo(cx, h * 0.92);
    ctx.stroke();
    if (state.layers.geomag) {
      let off = 0;
      for (const st of state.boundary.stripes.slice(0, 16)) {
        off += st.w;
        ctx.fillStyle = st.pol > 0 ? '#0a1020' : '#e8f0ff';
        ctx.fillRect(cx - off * 2 - 6, h * 0.42, 6, h * 0.12);
        ctx.fillRect(cx + off * 2, h * 0.42, 6, h * 0.12);
      }
    }
    ctx.fillStyle = 'rgba(255,100,60,0.55)';
    ctx.fillRect(cx - 8, h * 0.32, 16, h * 0.08);
  } else if (mode === 'transform') {
    ctx.strokeStyle = '#f0d060';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 60, h * 0.22);
    ctx.lineTo(cx + 70, h * 0.18);
    ctx.stroke();
    const stress = state.boundary.stress;
    const g = ctx.createLinearGradient(cx - 80, 0, cx + 80, 0);
    g.addColorStop(0, `rgba(30,80,180,${stress * 0.4})`);
    g.addColorStop(0.5, `rgba(255,90,40,${stress * 0.8})`);
    g.addColorStop(1, `rgba(30,80,180,${stress * 0.4})`);
    ctx.fillStyle = g;
    ctx.fillRect(cx - 80, h * 0.2, 160, 14);
    for (let i = -3; i <= 3; i++) {
      ctx.strokeStyle = '#f0a04b';
      ctx.beginPath();
      ctx.moveTo(cx + i * 18, h * 0.24);
      ctx.lineTo(cx + i * 18 + state.boundary.strain * 12, h * 0.18);
      ctx.stroke();
    }
  }
}