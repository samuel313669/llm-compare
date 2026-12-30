export function bootstrapMacroEconSim(root = document) {
  if (root.__macroEconSimBooted) return;
  root.__macroEconSimBooted = true;

/* =========================================================
     UTILITIES
     ========================================================= */
  function syncSliderVisual(el) {
    const min = parseFloat(el.min || '0');
    const max = parseFloat(el.max || '100');
    const val = parseFloat(el.value || '0');
    const pct = max > min ? clamp(((val - min) / (max - min)) * 100, 0, 100) : 0;
    el.style.setProperty('--slider-progress', pct.toFixed(2) + '%');
  }

  /* Sutherland–Hodgman polygon clip against rectangle [xmin, xmax] x [ymin, ymax] */
  function clipPolygonRect(poly, xmin, xmax, ymin, ymax) {
    if (!poly || poly.length < 3) return [];
    const clipEdge = (pts, inside, intersect) => {
      if (pts.length === 0) return [];
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const curr = pts[i];
        const prev = pts[(i + pts.length - 1) % pts.length];
        const cIn = inside(curr);
        const pIn = inside(prev);
        if (cIn) {
          if (!pIn) out.push(intersect(prev, curr));
          out.push(curr);
        } else if (pIn) {
          out.push(intersect(prev, curr));
        }
      }
      return out;
    };
    const lerpX = (a, b, x) => {
      const t = Math.abs(b[0] - a[0]) < 1e-9 ? 0 : (x - a[0]) / (b[0] - a[0]);
      return [x, a[1] + t * (b[1] - a[1])];
    };
    const lerpY = (a, b, y) => {
      const t = Math.abs(b[1] - a[1]) < 1e-9 ? 0 : (y - a[1]) / (b[1] - a[1]);
      return [a[0] + t * (b[0] - a[0]), y];
    };
    let out = poly;
    out = clipEdge(out, p => p[0] >= xmin, (a, b) => lerpX(a, b, xmin));
    out = clipEdge(out, p => p[0] <= xmax, (a, b) => lerpX(a, b, xmax));
    out = clipEdge(out, p => p[1] >= ymin, (a, b) => lerpY(a, b, ymin));
    out = clipEdge(out, p => p[1] <= ymax, (a, b) => lerpY(a, b, ymax));
    return out;
  }

  /* Exact analytical integral of max(0, m*q + k) over [q0, q1] with q1 >= q0 */
  /* Exact integral of max(0, A(q) - max(0, B(q))) when B(q) = ms*q + ks, A(q) = md*q + kd */
  /* Reverse integral: max(0, max(0, Ps(q)) - max(0, Pd(q))) for subsidy over-production */
  function resizeHiDPICanvas(canvas) {
    const rect = canvas.parentElement.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    if (w < 12 || h < 12) return null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.floor(w * dpr);
    const ph = Math.floor(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h, dpr };
  }

  function polyArea(pts) {
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      s += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(s) * 0.5;
  }

  function centroidOfClipped(pts) {
    if (!pts || pts.length < 3) return null;
    let cx = 0, cy = 0, a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[i], p1 = pts[(i + 1) % pts.length];
      const cross = p0[0] * p1[1] - p1[0] * p0[1];
      a += cross;
      cx += (p0[0] + p1[0]) * cross;
      cy += (p0[1] + p1[1]) * cross;
    }
    if (Math.abs(a) < 1e-6) {
      const sx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
      const sy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
      return [sx, sy];
    }
    a *= 0.5;
    return [cx / (6 * a), cy / (6 * a)];
  }

  /* =========================================================
     MICRO MARKET LAB STATE & SOLVER
     ========================================================= */
  const micro = {
    a: 100, b: 1.0, c: 0, d: 1.0,
    pcMode: 'none', // 'none' | 'ceiling' | 'floor'
    pcPrice: 50,
    tax: 0,         // >0 tax, <0 subsidy
    preset: 'baseline',
    qMax: 100,
    pMax: 100
  };

  /* =========================================================
     MICRO CANVAS RENDERING & DIRECT DRAG INTERACTION
     ========================================================= */
  const microCanvas = document.getElementById('micro-canvas');
  let microLayout = null;
  let microDrag = null; // { kind: 'D'|'S'|'D-h0'|'D-h1'|'S-h0'|'S-h1'|'pc', startQ, startP, origA, origB, origC, origD, pivotQ, pivotP }
  let microHover = null;
  let dwlPattern = null;

  function getDwlPattern(ctx) {
    if (dwlPattern) return dwlPattern;
    const off = document.createElement('canvas');
    off.width = 10;
    off.height = 10;
    const octx = off.getContext('2d');
    octx.fillStyle = 'rgba(185, 28, 28, 0.14)';
    octx.fillRect(0, 0, 10, 10);
    octx.strokeStyle = 'rgba(185, 28, 28, 0.52)';
    octx.lineWidth = 1.4;
    octx.beginPath();
    octx.moveTo(-2, 10); octx.lineTo(10, -2);
    octx.moveTo(0, 12); octx.lineTo(12, 0);
    octx.stroke();
    dwlPattern = ctx.createPattern(off, 'repeat');
    return dwlPattern;
  }

  function computeCurveHandles(sol, qMax, pMax) {
    /* Place 2 draggable endpoint handles strictly inside [5, 95] x [5, 95] */
    const segmentInBox = (isDemand) => {
      const candidates = [];
      const padQ = qMax * 0.05;
      const padP = pMax * 0.05;
      const Qlo = padQ, Qhi = qMax - padQ, Plo = padP, Phi = pMax - padP;
      const fQ = isDemand ? sol.Qd : sol.Qs;
      const fP = isDemand ? sol.Pd : sol.Ps;
      const qAtPlo = fQ(Plo), qAtPhi = fQ(Phi);
      if (qAtPlo >= Qlo && qAtPlo <= Qhi) candidates.push([qAtPlo, Plo]);
      if (qAtPhi >= Qlo && qAtPhi <= Qhi) candidates.push([qAtPhi, Phi]);
      const pAtQlo = fP(Qlo), pAtQhi = fP(Qhi);
      if (pAtQlo >= Plo && pAtQlo <= Phi) candidates.push([Qlo, pAtQlo]);
      if (pAtQhi >= Plo && pAtQhi <= Phi) candidates.push([Qhi, pAtQhi]);
      /* Dedupe & pick farthest pair */
      if (candidates.length < 2) return null;
      let best = [candidates[0], candidates[1]], bestDist = -1;
      for (let i = 0; i < candidates.length; i++) {
        for (let j = i + 1; j < candidates.length; j++) {
          const dist = Math.hypot(candidates[i][0] - candidates[j][0], candidates[i][1] - candidates[j][1]);
          if (dist > bestDist) { bestDist = dist; best = [candidates[i], candidates[j]]; }
        }
      }
      /* Pull handles slightly inward (14%) from edges */
      const [u, v] = best;
      const inset = (p, q, r) => [p[0] + (q[0] - p[0]) * r, p[1] + (q[1] - p[1]) * r];
      return [inset(u, v, 0.12), inset(v, u, 0.12)];
    };
    const D = segmentInBox(true);
    const S = segmentInBox(false);
    return { D, S };
  }

  function renderMicro() {
    const sized = resizeHiDPICanvas(microCanvas);
    if (!sized) return;
    const { ctx, w, h } = sized;
    const sol = solveMicro(micro);

    const qMax = micro.qMax;
    const pMax = micro.pMax;
    const padL = w < 440 ? 38 : 44;
    const padR = w < 440 ? 14 : 20;
    const padT = w < 440 ? 22 : 24;
    const padB = w < 440 ? 30 : 34;
    const pw = Math.max(40, w - padL - padR);
    const ph = Math.max(40, h - padT - padB);
    const toX = q => padL + (q / qMax) * pw;
    const toY = p => padT + ph - (p / pMax) * ph;
    const toQ = x => ((x - padL) / pw) * qMax;
    const toP = y => ((padT + ph - y) / ph) * pMax;

    const handles = computeCurveHandles(sol, qMax, pMax);
    microLayout = { w, h, padL, padR, padT, padB, pw, ph, qMax, pMax, toX, toY, toQ, toP, sol, handles };

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    /* Subtle grid */
    ctx.strokeStyle = '#ece9e1';
    ctx.lineWidth = 1;
    const step = 20;
    ctx.beginPath();
    for (let v = 0; v <= 100; v += step) {
      const gx = toX(v), gy = toY(v);
      ctx.moveTo(gx, padT); ctx.lineTo(gx, padT + ph);
      ctx.moveTo(padL, gy); ctx.lineTo(padL + pw, gy);
    }
    ctx.stroke();

    /* Helper to fill clipped data polygon */
    const drawPoly = (rawPts, fill, stroke, label, labelColor) => {
      const clipped = clipPolygonRect(rawPts, 0, qMax, 0, pMax);
      if (clipped.length < 3) return;
      if (polyArea(clipped) < 4) return;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(toX(clipped[0][0]), toY(clipped[0][1]));
      for (let i = 1; i < clipped.length; i++) ctx.lineTo(toX(clipped[i][0]), toY(clipped[i][1]));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.restore();
      if (label && polyArea(clipped) > 130) {
        const cen = centroidOfClipped(clipped);
        if (cen) {
          const lx = clamp(toX(cen[0]), padL + 16, padL + pw - 16);
          const ly = clamp(toY(cen[1]), padT + 10, padT + ph - 8);
          ctx.save();
          ctx.font = '700 10px ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = labelColor || '#1e3a8a';
          ctx.fillText(label, lx, ly);
          ctx.restore();
        }
      }
    };

    /* 1. Shaded Welfare Regions strictly in first quadrant */
    if (sol.qt > 0.1) {
      /* Consumer Surplus polygon */
      const qDZero = Math.max(0, sol.a);
      const qTopCS = Math.min(sol.qt, qDZero);
      if (sol.Pd(0) > sol.pb && qTopCS > 0.05) {
        const csPoly = [
          [0, sol.pb],
          [0, sol.Pd(0)],
          [qTopCS, Math.max(sol.pb, sol.Pd(qTopCS))],
          [qTopCS, sol.pb]
        ];
        drawPoly(csPoly, 'rgba(29, 78, 216, 0.17)', 'rgba(29, 78, 216, 0.25)', 'CS', '#1e3a8a');
      }

      /* Producer Surplus polygon (respects c > 0 horizontal floor P = 0) */
      const psPoly = [];
      psPoly.push([0, sol.ps]);
      psPoly.push([sol.qt, sol.ps]);
      const qSCross = sol.c;
      if (qSCross > 0 && qSCross < sol.qt) {
        psPoly.push([sol.qt, Math.max(0, sol.Ps(sol.qt))]);
        psPoly.push([qSCross, 0]);
        psPoly.push([0, 0]);
      } else if (qSCross >= sol.qt) {
        psPoly.push([sol.qt, 0]);
        psPoly.push([0, 0]);
      } else {
        psPoly.push([sol.qt, Math.max(0, sol.Ps(sol.qt))]);
        psPoly.push([0, Math.max(0, sol.Ps(0))]);
      }
      drawPoly(psPoly, 'rgba(15, 118, 110, 0.18)', 'rgba(15, 118, 110, 0.25)', 'PS', '#0b5d56');

      /* Tax Revenue / Subsidy Cost rectangle */
      if (Math.abs(sol.pb - sol.ps) > 0.3) {
        const pLo = Math.min(sol.pb, sol.ps), pHi = Math.max(sol.pb, sol.ps);
        const govPoly = [[0, pLo], [sol.qt, pLo], [sol.qt, pHi], [0, pHi]];
        if (sol.pb > sol.ps) {
          drawPoly(govPoly, 'rgba(180, 83, 9, 0.22)', 'rgba(180, 83, 9, 0.55)', '税收', '#92400e');
        } else {
          drawPoly(govPoly, 'rgba(67, 56, 202, 0.16)', 'rgba(67, 56, 202, 0.45)', '补贴', '#3730a3');
        }
      }
    }

    /* Deadweight Loss (under-production or subsidy over-production) */
    if (!sol.marketClosed && sol.dwl > 0.5) {
      const qLo = Math.min(sol.qt, sol.qStar);
      const qHi = Math.max(sol.qt, sol.qStar);
      const dwlPts = [[qLo, Math.max(0, sol.Pd(qLo))]];
      const nSamp = 12;
      for (let i = 1; i <= nSamp; i++) {
        const q = qLo + (qHi - qLo) * (i / nSamp);
        dwlPts.push([q, Math.max(0, sol.Pd(q))]);
      }
      for (let i = nSamp; i >= 0; i--) {
        const q = qLo + (qHi - qLo) * (i / nSamp);
        dwlPts.push([q, Math.max(0, sol.Ps(q))]);
      }
      drawPoly(dwlPts, getDwlPattern(ctx), 'rgba(185, 28, 28, 0.65)', 'DWL', '#8f1616');
    }

    /* 2. Clip plot frame for curves & guide lines */
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();

    /* Draw curve helper */
    const strokeCurve = (fn, color, width, dash, glow) => {
      const p0 = [0, fn(0)], p1 = [qMax, fn(qMax)];
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(toX(p0[0]), toY(p0[1]));
      ctx.lineTo(toX(p1[0]), toY(p1[1]));
      if (glow) {
        ctx.strokeStyle = glow;
        ctx.lineWidth = width + 5;
        ctx.stroke();
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.setLineDash(dash || []);
      ctx.stroke();
      ctx.restore();
    };

    /* Free-market equilibrium dashed guides */
    if (!sol.marketClosed && sol.qStar >= 0 && sol.qStar <= qMax && sol.pStar >= 0 && sol.pStar <= pMax) {
      ctx.save();
      ctx.strokeStyle = 'rgba(71, 85, 105, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(padL, toY(sol.pStar)); ctx.lineTo(toX(sol.qStar), toY(sol.pStar));
      ctx.lineTo(toX(sol.qStar), padT + ph);
      ctx.stroke();
      ctx.restore();
    }

    /* Price Wedge verticals when tax/subsidy active */
    if (Math.abs(sol.pb - sol.ps) > 0.3 && sol.qt > 0.1) {
      ctx.save();
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(toX(sol.qt), toY(sol.pb));
      ctx.lineTo(toX(sol.qt), toY(sol.ps));
      ctx.stroke();
      ctx.restore();
    }

    /* Demand (D) and Supply (S) Curves */
    const dHover = microHover === 'D' || microHover === 'D-h0' || microHover === 'D-h1' || (microDrag && microDrag.kind.startsWith('D'));
    const sHover = microHover === 'S' || microHover === 'S-h0' || microHover === 'S-h1' || (microDrag && microDrag.kind.startsWith('S'));
    strokeCurve(sol.Pd, '#1d4ed8', dHover ? 3.2 : 2.6, null, dHover ? 'rgba(29,78,216,0.16)' : null);
    strokeCurve(sol.Ps, '#b91c1c', sHover ? 3.2 : 2.6, null, sHover ? 'rgba(185,28,28,0.16)' : null);

    /* Tax-shifted virtual supply preview line (dashed thin red) */
    if (Math.abs(sol.t) > 0.5 && !sol.marketClosed) {
      const PsShift = q => sol.Ps(q) + sol.t;
      strokeCurve(PsShift, 'rgba(185, 28, 28, 0.5)', 1.4, [5, 4]);
    }

    /* Price Ceiling / Floor line & Shortage / Surplus bar */
    if (micro.pcMode !== 'none') {
      const py = toY(sol.pc);
      const isCeil = micro.pcMode === 'ceiling';
      const lineColor = isCeil ? '#b45309' : '#4338ca';
      const pcHover = microHover === 'pc' || (microDrag && microDrag.kind === 'pc');
      ctx.save();
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = pcHover ? 2.6 : 2.0;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(padL, py);
      ctx.lineTo(padL + pw, py);
      ctx.stroke();
      ctx.restore();

      /* Label on right edge */
      ctx.save();
      const lbl = (isCeil ? '最高限价 ' : '最低限价 ') + fmt(sol.pc, 0);
      ctx.font = '700 10px ui-monospace, monospace';
      const tw = ctx.measureText(lbl).width + 8;
      ctx.fillStyle = lineColor;
      ctx.fillRect(padL + pw - tw - 4, clamp(py - 16, padT + 2, padT + ph - 18), tw, 15);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(lbl, padL + pw - tw / 2 - 4, clamp(py - 8.5, padT + 9.5, padT + ph - 10.5));
      ctx.restore();

      /* Shortage or Surplus horizontal bracket bar */
      if (sol.shortage > 0.5 || sol.surplus > 0.5) {
        const q1 = isCeil ? Math.max(0, sol.Qs(sol.ps)) : Math.max(0, sol.Qd(sol.pb));
        const q2 = isCeil ? Math.max(0, sol.Qd(sol.pb)) : Math.max(0, sol.Qs(sol.ps));
        const x1 = clamp(toX(q1), padL, padL + pw);
        const x2 = clamp(toX(q2), padL, padL + pw);
        const by = clamp(py + (isCeil ? 10 : -10), padT + 14, padT + ph - 14);
        ctx.save();
        ctx.strokeStyle = isCeil ? '#b91c1c' : '#4338ca';
        ctx.fillStyle = isCeil ? 'rgba(185, 28, 28, 0.22)' : 'rgba(67, 56, 202, 0.22)';
        ctx.fillRect(Math.min(x1, x2), by - 4, Math.abs(x2 - x1), 8);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x1, by - 5); ctx.lineTo(x1, by + 5);
        ctx.moveTo(x2, by - 5); ctx.lineTo(x2, by + 5);
        ctx.moveTo(x1, by); ctx.lineTo(x2, by);
        ctx.stroke();

        const gapText = (isCeil ? '短缺 ' : '过剩 ') + fmt(isCeil ? sol.shortage : sol.surplus, 1);
        ctx.font = '700 10px ui-monospace, monospace';
        const gtw = ctx.measureText(gapText).width + 8;
        const midX = clamp((x1 + x2) / 2, padL + gtw / 2 + 2, padL + pw - gtw / 2 - 2);
        const ly = isCeil ? Math.min(padT + ph - 10, by + 13) : Math.max(padT + 10, by - 13);
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillRect(midX - gtw / 2, ly - 7, gtw, 14);
        ctx.fillStyle = isCeil ? '#991b1b' : '#312e81';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(gapText, midX, ly);
        ctx.restore();
      }
    }

    /* Curve Labels ("D" and "S") */
    const labelCurveEnd = (pts, text, color) => {
      if (!pts) return;
      const target = text === 'S'
        ? (pts[0][1] > pts[1][1] ? pts[0] : pts[1])
        : (pts[0][0] > pts[1][0] ? pts[0] : pts[1]);
      const lx = clamp(toX(target[0]) + 14, padL + 14, padL + pw - 14);
      const ly = clamp(toY(target[1]) + (text === 'S' ? 8 : -8), padT + 14, padT + ph - 14);
      ctx.save();
      ctx.font = '700 12px Georgia, serif';
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = 'rgba(216,211,200,0.8)';
      ctx.lineWidth = 0.8;
      ctx.fillRect(lx - 8, ly - 8, 16, 16);
      ctx.strokeRect(lx - 8, ly - 8, 16, 16);
      ctx.fillStyle = color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, lx, ly);
      ctx.restore();
    };
    labelCurveEnd(handles.D, 'D', '#1e3a8a');
    labelCurveEnd(handles.S, 'S', '#8f1616');

    /* Equilibrium Point E* */
    if (!sol.marketClosed) {
      const ex = toX(sol.qStar), ey = toY(sol.pStar);
      ctx.save();
      ctx.fillStyle = '#16202e';
      ctx.beginPath(); ctx.arc(ex, ey, 5.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.8; ctx.stroke();

      /* E* annotation box clamped cleanly */
      const etxt = `E* (${fmt(sol.qStar, 1)}, ${fmt(sol.pStar, 1)})`;
      ctx.font = '700 10px ui-monospace, monospace';
      const etw = ctx.measureText(etxt).width + 8;
      const bx = clamp(ex + 8, padL + 4, padL + pw - etw - 4);
      const by = clamp(ey - 22, padT + 4, padT + ph - 18);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.fillRect(bx, by, etw, 15);
      ctx.strokeRect(bx, by, etw, 15);
      ctx.fillStyle = '#16202e';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(etxt, bx + 4, by + 7.5);
      ctx.restore();
    }

    /* Buyer & Seller effective dots if tax or binding control */
    if (!sol.marketClosed && (Math.abs(sol.pb - sol.pStar) > 0.4 || Math.abs(sol.ps - sol.pStar) > 0.4)) {
      const drawDot = (q, p, col) => {
        ctx.save();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(toX(q), toY(p), 4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
        ctx.restore();
      };
      drawDot(sol.qt, sol.pb, '#1d4ed8');
      drawDot(sol.qt, sol.ps, '#b91c1c');
    }

    /* Draggable Slope Handles on D and S */
    const drawHandle = (pt, color, active) => {
      ctx.save();
      ctx.fillStyle = active ? color : '#ffffff';
      ctx.strokeStyle = color;
      ctx.lineWidth = active ? 2.5 : 2;
      ctx.beginPath();
      ctx.arc(toX(pt[0]), toY(pt[1]), active ? 6 : 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };
    if (handles.D) {
      drawHandle(handles.D[0], '#1d4ed8', microHover === 'D-h0' || (microDrag && microDrag.kind === 'D-h0'));
      drawHandle(handles.D[1], '#1d4ed8', microHover === 'D-h1' || (microDrag && microDrag.kind === 'D-h1'));
    }
    if (handles.S) {
      drawHandle(handles.S[0], '#b91c1c', microHover === 'S-h0' || (microDrag && microDrag.kind === 'S-h0'));
      drawHandle(handles.S[1], '#b91c1c', microHover === 'S-h1' || (microDrag && microDrag.kind === 'S-h1'));
    }

    ctx.restore(); // end clip

    /* 3. Axes & Ticks */
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(padL, padT);
    ctx.lineTo(padL, padT + ph);
    ctx.lineTo(padL + pw, padT + ph);
    ctx.stroke();

    ctx.font = '10px ui-monospace, monospace';
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let v = 0; v <= 100; v += 20) {
      const gx = toX(v);
      ctx.fillText(String(v), gx, padT + ph + 5);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let v = 0; v <= 100; v += 20) {
      const gy = toY(v);
      ctx.fillText(String(v), padL - 6, gy);
    }

    /* Axis titles */
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 10.5px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText('价格 P', padL - 30, padT - 6);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('数量 Q', padL + pw, padT + ph + 18);
  }

  function distPointToLine(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 1e-6) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function hitTestMicro(x, y) {
    if (!microLayout) return null;
    const { padL, padT, pw, ph, toX, toY, qMax, sol, handles } = microLayout;
    if (x < padL - 10 || x > padL + pw + 10 || y < padT - 10 || y > padT + ph + 10) return null;

    /* 1. Slope Handles first */
    const checkHandle = (pt, name) => Math.hypot(x - toX(pt[0]), y - toY(pt[1])) <= 13;
    if (handles.D) {
      if (checkHandle(handles.D[0], 'D-h0')) return 'D-h0';
      if (checkHandle(handles.D[1], 'D-h1')) return 'D-h1';
    }
    if (handles.S) {
      if (checkHandle(handles.S[0], 'S-h0')) return 'S-h0';
      if (checkHandle(handles.S[1], 'S-h1')) return 'S-h1';
    }

    /* 2. Price Control horizontal line */
    if (micro.pcMode !== 'none') {
      if (Math.abs(y - toY(sol.pc)) <= 9 && x >= padL && x <= padL + pw) return 'pc';
    }

    /* 3. Demand or Supply curve lines */
    const dDist = distPointToLine(x, y, toX(0), toY(sol.Pd(0)), toX(qMax), toY(sol.Pd(qMax)));
    const sDist = distPointToLine(x, y, toX(0), toY(sol.Ps(0)), toX(qMax), toY(sol.Ps(qMax)));
    if (dDist <= 11 && dDist <= sDist) return 'D';
    if (sDist <= 11) return 'S';
    return null;
  }

  microCanvas.addEventListener('pointerdown', e => {
    if (!microLayout) return;
    const rect = microCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const hit = hitTestMicro(x, y);
    if (!hit) return;
    e.preventDefault();
    microCanvas.setPointerCapture(e.pointerId);
    const { toQ, toP, sol, handles } = microLayout;
    const q = toQ(x), p = toP(y);
    let pivotQ = sol.qStar, pivotP = sol.pStar;
    if (hit === 'D-h0' && handles.D) { pivotQ = handles.D[1][0]; pivotP = handles.D[1][1]; }
    if (hit === 'D-h1' && handles.D) { pivotQ = handles.D[0][0]; pivotP = handles.D[0][1]; }
    if (hit === 'S-h0' && handles.S) { pivotQ = handles.S[1][0]; pivotP = handles.S[1][1]; }
    if (hit === 'S-h1' && handles.S) { pivotQ = handles.S[0][0]; pivotP = handles.S[0][1]; }
    microDrag = {
      kind: hit, startQ: q, startP: p,
      origA: micro.a, origB: micro.b, origC: micro.c, origD: micro.d,
      pivotQ, pivotP
    };
    micro.preset = 'custom';
  });

  microCanvas.addEventListener('pointermove', e => {
    if (!microLayout) return;
    const rect = microCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { toQ, toP } = microLayout;
    if (!microDrag) {
      const hit = hitTestMicro(x, y);
      if (hit !== microHover) {
        microHover = hit;
        microCanvas.style.cursor = !hit ? 'crosshair' : (hit === 'pc' ? 'ns-resize' : (hit.includes('-h') ? 'grab' : 'move'));
        renderMicro();
      }
      return;
    }
    const q = clamp(toQ(x), 0, micro.qMax);
    const p = clamp(toP(y), 0, micro.pMax);
    if (microDrag.kind === 'pc') {
      micro.pcPrice = clamp(Math.round(p), 5, 95);
    } else if (microDrag.kind === 'D') {
      const dQ = q - microDrag.startQ;
      const dP = p - microDrag.startP;
      micro.a = clamp(microDrag.origA + dQ + micro.b * dP, 35, 175);
    } else if (microDrag.kind === 'S') {
      const dQ = q - microDrag.startQ;
      const dP = p - microDrag.startP;
      micro.c = clamp(microDrag.origC + dQ - micro.d * dP, -65, 65);
    } else if (microDrag.kind.startsWith('D-h')) {
      const dp = microDrag.pivotP - p;
      const dq = q - microDrag.pivotQ;
      if (Math.abs(dp) > 6 && dq / dp > 0.08) {
        const newB = clamp(dq / dp, 0.22, 3.2);
        micro.b = newB;
        micro.a = clamp(microDrag.pivotQ + newB * microDrag.pivotP, 30, 195);
      }
    } else if (microDrag.kind.startsWith('S-h')) {
      const dp = p - microDrag.pivotP;
      const dq = q - microDrag.pivotQ;
      if (Math.abs(dp) > 6 && dq / dp > 0.08) {
        const newD = clamp(dq / dp, 0.22, 3.2);
        micro.d = newD;
        micro.c = clamp(microDrag.pivotQ - newD * microDrag.pivotP, -75, 75);
      }
    }
    syncMicroUI();
    renderMicro();
  });

  const endMicroDrag = () => {
    if (!microDrag) return;
    microDrag = null;
    renderMicro();
  };
  microCanvas.addEventListener('pointerup', endMicroDrag);
  microCanvas.addEventListener('pointercancel', endMicroDrag);

  function syncMicroUI() {
    const sol = solveMicro(micro);
    const byId = id => document.getElementById(id);

    byId('m-pstar').textContent = sol.marketClosed ? '无成交' : fmt(sol.pStar, 1);
    byId('m-p-eff').textContent = Math.abs(sol.pb - sol.ps) > 0.3
      ? `买${fmt(sol.pb, 1)}/卖${fmt(sol.ps, 1)}`
      : `成交 ${fmt(sol.pb, 1)}`;
    byId('m-qstar').textContent = fmt(sol.qStar, 1);
    byId('m-q-eff').textContent = `交易 ${fmt(sol.qt, 1)}`;
    byId('m-cs').textContent = Math.round(sol.cs).toString();
    byId('m-ps').textContent = Math.round(sol.psVal).toString();
    byId('m-ed').textContent = sol.ed === null ? '|Ed| —' : `|Ed| ${fmt(sol.ed, 2)}`;
    byId('m-es').textContent = sol.es === null ? 'Es —' : `Es ${fmt(sol.es, 2)}`;
    byId('m-dwl').textContent = Math.round(sol.dwl).toString();
    byId('m-gov-sub').textContent = sol.govRev >= 0
      ? `税收 ${Math.round(sol.govRev)}`
      : `补贴 ${Math.round(-sol.govRev)}`;
    byId('m-welfare').textContent = Math.round(sol.totalWelfare).toString();
    byId('m-welfare-pct').textContent = `效率 ${fmt(sol.efficiency, 1)}%`;

    /* Sliders */
    const sD = byId('sl-d-shift'), sS = byId('sl-s-shift'), sP = byId('sl-price-ctrl'), sT = byId('sl-tax');
    const sDb = byId('sl-d-slope'), sSd = byId('sl-s-slope');
    sD.value = String(clamp(Math.round(micro.a), 35, 170));
    sS.value = String(clamp(Math.round(micro.c), -60, 60));
    sP.value = String(clamp(Math.round(micro.pcPrice), 10, 90));
    sP.disabled = micro.pcMode === 'none';
    sT.value = String(clamp(Math.round(micro.tax), -30, 35));
    sDb.value = micro.b.toFixed(2);
    sSd.value = micro.d.toFixed(2);
    [sD, sS, sP, sT, sDb, sSd].forEach(syncSliderVisual);

    byId('val-d-shift').textContent = `a=${Math.round(sol.a)}`;
    byId('val-s-shift').textContent = `c=${Math.round(sol.c)}`;
    byId('val-tax').textContent = sol.t > 0 ? `税 +${fmt(sol.t, 0)}` : (sol.t < 0 ? `补 ${fmt(sol.t, 0)}` : '0');
    byId('val-d-slope').textContent = fmt(sol.b, 2);
    byId('val-s-slope').textContent = fmt(sol.d, 2);

    /* Preset tags & buttons */
    const presetName = MICRO_PRESETS[micro.preset] ? MICRO_PRESETS[micro.preset].name : '自定义曲线';
    byId('micro-preset-tag').textContent = presetName;
    document.querySelectorAll('[data-micro-preset]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.microPreset === micro.preset);
    });
    document.querySelectorAll('[data-pc-mode]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.pcMode === micro.pcMode);
    });

    /* Equations & Welfare Bar */
    byId('eq-demand').textContent = `Qd = ${Math.round(sol.a)} − ${fmt(sol.b, 2)}P`;
    byId('eq-supply').textContent = `Qs = ${sol.c >= 0 ? Math.round(sol.c) : '−' + Math.abs(Math.round(sol.c))} + ${fmt(sol.d, 2)}P`;
    byId('eq-ed').textContent = sol.ed === null ? '—' : `|Ed| = ${fmt(sol.ed, 2)} (${elasticityTag(sol.ed)})`;
    byId('eq-es').textContent = sol.es === null ? '—' : `Es = ${fmt(sol.es, 2)} (${elasticityTag(sol.es)})`;
    byId('eq-gap').textContent = sol.shortage > 0.5
      ? `短缺 ${fmt(sol.shortage, 1)}`
      : (sol.surplus > 0.5 ? `过剩 ${fmt(sol.surplus, 1)}` : '0.0 (均衡)');
    byId('eq-gov').textContent = sol.govRev >= 0 ? `+${fmt(sol.govRev, 1)} (税收)` : `${fmt(sol.govRev, 1)} (补贴)`;

    const wDen = Math.max(1, sol.w0);
    const pCS = clamp((sol.cs / wDen) * 100, 0, 100);
    const pPS = clamp((sol.psVal / wDen) * 100, 0, 100);
    const pGov = sol.govRev > 0 ? clamp((sol.govRev / wDen) * 100, 0, 100) : 0;
    const pDWL = clamp((sol.dwl / wDen) * 100, 0, 100);
    byId('w0-val').textContent = Math.round(sol.w0).toString();
    byId('bar-cs').style.width = pCS.toFixed(1) + '%';
    byId('bar-ps').style.width = pPS.toFixed(1) + '%';
    byId('bar-gov').style.width = pGov.toFixed(1) + '%';
    byId('bar-dwl').style.width = pDWL.toFixed(1) + '%';
    byId('welfare-breakdown-txt').textContent =
      `CS ${fmt(pCS, 0)}% · PS ${fmt(pPS, 0)}% · 税 ${fmt(pGov, 0)}% · DWL ${fmt(pDWL, 0)}%`;

    /* Tax / Subsidy Incidence Bar */
    byId('bar-buyer').style.width = sol.buyerShare.toFixed(1) + '%';
    byId('bar-seller').style.width = sol.sellerShare.toFixed(1) + '%';
    const bStr = `买 ${fmt(sol.buyerShare, 0)}%`;
    const sStr = `卖 ${fmt(sol.sellerShare, 0)}%`;
    if (sol.t > 0.2) {
      byId('inc-title').innerHTML = '<strong>税负分担比例</strong> (弹性越小越重)';
      byId('inc-txt').textContent = `每单位税 ${fmt(sol.t, 0)} · ${bStr} / ${sStr}`;
    } else if (sol.t < -0.2) {
      byId('inc-title').innerHTML = '<strong>补贴受益比例</strong> (弹性越小获益大)';
      byId('inc-txt').textContent = `每单位补 ${fmt(-sol.t, 0)} · ${bStr} / ${sStr}`;
    } else {
      byId('inc-title').innerHTML = '<strong>弹性归宿预演</strong> (按弹性反比)';
      byId('inc-txt').textContent = `无税收楔子 · 若征税 ${bStr} / ${sStr}`;
    }

    /* Insight text */
    let insight = '';
    if (sol.marketClosed) {
      insight = '供给最低意愿价格高于需求最高支付意愿，第一象限内无有效成交。';
    } else if (sol.shortage > 0.5) {
      insight = `最高限价 ${fmt(sol.pc, 0)} 低于均衡价 ${fmt(sol.pStar, 1)}，产生短缺 ${fmt(sol.shortage, 1)} 单位与无谓损失 ${Math.round(sol.dwl)}。`;
    } else if (sol.surplus > 0.5) {
      insight = `最低限价 ${fmt(sol.pc, 0)} 高于均衡价 ${fmt(sol.pStar, 1)}，产生过剩 ${fmt(sol.surplus, 1)} 单位与无谓损失 ${Math.round(sol.dwl)}。`;
    } else if (sol.t > 0.2) {
      const heavier = sol.buyerShare > 55 ? '消费者' : (sol.sellerShare > 55 ? '生产者' : '买卖双方');
      insight = `从量税 +${fmt(sol.t, 0)} 产生税收 ${Math.round(sol.govRev)} 与 DWL ${Math.round(sol.dwl)}；${heavier}承担主要税负。`;
    } else if (sol.t < -0.2) {
      insight = `补贴 ${fmt(-sol.t, 0)} 扩产至 ${fmt(sol.qt, 1)}，政府支出 ${Math.round(-sol.govRev)}，过度生产 DWL 为 ${Math.round(sol.dwl)}。`;
    } else if (MICRO_PRESETS[micro.preset]) {
      insight = MICRO_PRESETS[micro.preset].note;
    } else {
      insight = `自由竞争均衡 (Q*=${fmt(sol.qStar, 1)}, P*=${fmt(sol.pStar, 1)})，社会总福利最大化 ${Math.round(sol.totalWelfare)}，无谓损失为 0。`;
    }
    byId('micro-insight').textContent = insight;
  }

  /* =========================================================
     FIVE-SECTOR CLOSED-LOOP MACRO ENGINE (IS-LM-AS-AD + PHILLIPS)
     ========================================================= */
  const macro = {
    totalQ: 80,
    playing: true,
    speed: 1, // 1, 2, 4
    taylorRule: false,
    // Policy levers
    policyRate: 3.5,
    rrr: 10.0,
    taxRate: 20.0,
    fiscalG: 20.0,
    // Endogenous state
    yGap: 0,
    gdpGrowth: 2.5,
    inflation: 2.0,
    piExp: 2.0,
    unemployment: 4.5,
    creditGrowth: 5.2,
    moneyMult: 4.48,
    deficitRatio: 2.1,
    primaryDeficit: 0.0,
    debtRatio: 60.0,
    // Shocks
    shockDemand: 0,
    shockSupply: 0,
    shockTfp: 0,
    shockCredit: 0,
    // Scores
    scoreInf: 95,
    scoreEmp: 96,
    scoreOut: 94,
    scoreFis: 92,
    scoreTotal: 94,
    // History & UI
    history: [],
    pendingEvent: null,
    statusText: '经济围绕潜在增速平稳运行，通胀锚定于 2% 目标附近。',
    statusTone: 'calm',
    lastPulse: { kind: null, ttl: 0 },
    eventLog: []
  };

  /* =========================================================
     MACRO VISUAL 1: FIVE-SECTOR CIRCULAR FLOW DIAGRAM
     ========================================================= */
  const flowCanvas = document.getElementById('flow-canvas');
  let flowParticles = [];
  for (let i = 0; i < 36; i++) {
    flowParticles.push({ edge: i % 8, t: (i * 0.27) % 1 });
  }

  function renderFlowDiagram(dt) {
    const sized = resizeHiDPICanvas(flowCanvas);
    if (!sized) return;
    const { ctx, w, h } = sized;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#faf9f5';
    ctx.fillRect(0, 0, w, h);

    /* Subtle radial framing */
    const compact = w < 390;
    const cx = w * 0.5, cy = h * 0.54;
    const rx = Math.min(w * 0.34, 185);
    const ry = Math.min(h * 0.36, 98);
    const nodes = {
      cb:   { x: cx,             y: cy - ry * 0.90, title: '中央银行', sub: `i ${fmt(macro.policyRate, 1)}% · 准${fmt(macro.rrr, 0)}%`, color: '#4338ca', bg: '#eef2ff' },
      bank: { x: cx - rx,        y: cy - ry * 0.04, title: '商业银行', sub: `m ${fmt(macro.moneyMult, 2)} · 贷${fmtSign(macro.creditGrowth, 1)}%`, color: '#0f766e', bg: '#f0fdfa' },
      gov:  { x: cx + rx,        y: cy - ry * 0.04, title: '政府部门', sub: `G ${fmt(macro.fiscalG, 0)}% · τ ${fmt(macro.taxRate, 0)}%`, color: '#b45309', bg: '#fffbeb' },
      hh:   { x: cx - rx * 0.62, y: cy + ry * 0.86, title: '居民家庭', sub: `u ${fmt(macro.unemployment, 1)}% · π ${fmt(macro.inflation, 1)}%`, color: '#1d4ed8', bg: '#eff6ff' },
      firm: { x: cx + rx * 0.62, y: cy + ry * 0.86, title: '企业部门', sub: `g ${fmtSign(macro.gdpGrowth, 1)}% · y ${fmtSign(macro.yGap, 1)}%`, color: '#b91c1c', bg: '#fef2f2' }
    };

    const gFlow = clamp((macro.fiscalG - 13) / 21, 0.25, 1);
    const tFlow = clamp((macro.taxRate - 10) / 28, 0.25, 1);
    const cFlow = clamp((macro.creditGrowth + 8) / 26, 0.2, 1);
    const yFlow = clamp((macro.yGap + 10) / 18, 0.25, 1);
    const cbFlow = clamp(1.15 - macro.policyRate / 14, 0.2, 1);

    const edges = [
      { a: 'cb',   b: 'bank', lbl: '基础货币', color: '#4338ca', str: cbFlow, off: -22, lt: 0.48 },
      { a: 'bank', b: 'firm', lbl: '信贷 L',   color: '#0f766e', str: cFlow,  off: -10, lt: 0.42 },
      { a: 'hh',   b: 'bank', lbl: '储蓄 S',   color: '#1d4ed8', str: clamp(0.4 + macro.policyRate / 18, 0.25, 1), off: -22, lt: 0.50 },
      { a: 'hh',   b: 'firm', lbl: '消费 C',   color: '#1d4ed8', str: yFlow,  off: -24, lt: 0.50 },
      { a: 'firm', b: 'hh',   lbl: '工资 Y',   color: '#b91c1c', str: yFlow,  off: -22, lt: 0.50 },
      { a: 'firm', b: 'gov',  lbl: '税收 T',   color: '#b45309', str: tFlow,  off: 26,  lt: 0.46 },
      { a: 'gov',  b: 'firm', lbl: '支出 G',   color: '#b45309', str: gFlow,  off: 22,  lt: 0.54 },
      { a: 'cb',   b: 'gov',  lbl: '国债',     color: '#475569', str: clamp(0.3 + macro.deficitRatio / 22, 0.2, 1), off: -22, lt: 0.52 }
    ];

    const getCtrlPt = (p1, p2, offset) => {
      const mx = (p1.x + p2.x) * 0.5;
      const my = (p1.y + p2.y) * 0.5;
      const dx = p2.x - p1.x, dy = p2.y - p1.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      return { x: mx - (dy / len) * offset, y: my + (dx / len) * offset };
    };

    const quadPt = (p1, cp, p2, t) => {
      const mt = 1 - t;
      return {
        x: mt * mt * p1.x + 2 * mt * t * cp.x + t * t * p2.x,
        y: mt * mt * p1.y + 2 * mt * t * cp.y + t * t * p2.y
      };
    };

    /* Draw curved flow pipes */
    for (let i = 0; i < edges.length; i++) {
      const ed = edges[i];
      const p1 = nodes[ed.a], p2 = nodes[ed.b];
      const cp = getCtrlPt(p1, p2, ed.off);
      const lw = 1.2 + ed.str * 2.4;
      const isShocked =
        (macro.lastPulse.ttl > 0 && (
          (macro.lastPulse.kind === 'credit' && (ed.a === 'bank' || ed.b === 'bank')) ||
          (macro.lastPulse.kind === 'oil' && ed.a === 'firm') ||
          (macro.lastPulse.kind === 'pandemic' && ed.a === 'hh')
        ));
      ctx.save();
      ctx.strokeStyle = isShocked ? 'rgba(185, 28, 28, 0.68)' : ed.color;
      ctx.globalAlpha = isShocked ? 0.85 : 0.36;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(cp.x, cp.y, p2.x, p2.y);
      ctx.stroke();
      ctx.restore();
    }

    /* Animated flow particles */
    const advance = dt * (macro.playing ? 1 : 0.15);
    for (let i = 0; i < flowParticles.length; i++) {
      const pt = flowParticles[i];
      const ed = edges[pt.edge];
      pt.t = (pt.t + advance * (0.28 + ed.str * 0.42)) % 1;
      const p1 = nodes[ed.a], p2 = nodes[ed.b];
      const cp = getCtrlPt(p1, p2, ed.off);
      const pos = quadPt(p1, cp, p2, pt.t);
      ctx.save();
      ctx.fillStyle = ed.color;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 2.0 + ed.str * 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* Edge pill labels drawn above lines & below cards */
    if (w >= 260 && h >= 170) {
      for (let i = 0; i < edges.length; i++) {
        const ed = edges[i];
        const mid = quadPt(nodes[ed.a], getCtrlPt(nodes[ed.a], nodes[ed.b], ed.off), nodes[ed.b], ed.lt);
        ctx.save();
        ctx.font = `600 ${compact ? 7.8 : 8.5}px system-ui, sans-serif`;
        const tw = ctx.measureText(ed.lbl).width + 6;
        ctx.fillStyle = 'rgba(250, 249, 245, 0.92)';
        roundRectPath(ctx, mid.x - tw / 2, mid.y - 5.5, tw, 11, 3);
        ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ed.lbl, mid.x, mid.y);
        ctx.restore();
      }
    }

    /* Draw 5 sector cards */
    const bw = clamp(w * 0.295, 92, 146);
    const bh = clamp(h * 0.195, 34, 44);
    Object.entries(nodes).forEach(([key, n]) => {
      const x = clamp(n.x - bw / 2, 4, w - bw - 4);
      const y = clamp(n.y - bh / 2, 22, h - bh - 4);
      const cardCx = x + bw / 2, cardCy = y + bh / 2;
      const pulse =
        (macro.lastPulse.ttl > 0 && macro.lastPulse.kind === 'oil' && key === 'firm') ||
        (macro.lastPulse.ttl > 0 && macro.lastPulse.kind === 'credit' && key === 'bank') ||
        (macro.lastPulse.ttl > 0 && macro.lastPulse.kind === 'pandemic' && (key === 'hh' || key === 'firm')) ||
        (macro.lastPulse.ttl > 0 && macro.lastPulse.kind === 'tech' && key === 'firm');
      ctx.save();
      if (pulse) {
        ctx.strokeStyle = macro.lastPulse.kind === 'tech' ? 'rgba(15,118,110,0.45)' : 'rgba(185,28,28,0.45)';
        ctx.lineWidth = 4;
        roundRectPath(ctx, x - 2, y - 2, bw + 4, bh + 4, 8);
        ctx.stroke();
      }
      ctx.fillStyle = n.bg;
      ctx.strokeStyle = n.color;
      ctx.lineWidth = 1.4;
      roundRectPath(ctx, x, y, bw, bh, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = n.color;
      ctx.font = `700 ${compact ? 10 : 11}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(n.title, cardCx, cardCy - bh * 0.17);

      ctx.fillStyle = '#334155';
      ctx.font = `600 ${compact ? 7.6 : 8.5}px ui-monospace, monospace`;
      ctx.fillText(n.sub, cardCx, cardCy + bh * 0.21);
      ctx.restore();
    });
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  /* =========================================================
     MACRO VISUAL 2: DYNAMIC PHILLIPS CURVE
     ========================================================= */
  const phillipsCanvas = document.getElementById('phillips-canvas');
  const phillipsTooltip = document.getElementById('phillips-tooltip');
  let phillipsLayout = null;
  let phillipsHoverIdx = -1;

  function renderPhillips(timeSec) {
    const sized = resizeHiDPICanvas(phillipsCanvas);
    if (!sized) return;
    const { ctx, w, h } = sized;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const hist = macro.history;
    if (hist.length === 0) return;

    const padL = 34, padR = 14, padT = 30, padB = 31;
    const pw = Math.max(40, w - padL - padR);
    const ph = Math.max(40, h - padT - padB);

    let uMin = 2.5, uMax = 8.5, pMin = 0.0, pMax = 6.0;
    for (const d of hist) {
      if (d.unemp < uMin + 0.4) uMin = Math.floor(d.unemp - 0.5);
      if (d.unemp > uMax - 0.4) uMax = Math.ceil(d.unemp + 0.8);
      if (d.cpi > pMax - 0.4) pMax = Math.ceil(d.cpi + 1.2);
      if (d.cpi < pMin + 0.4) pMin = Math.floor(d.cpi - 1.0);
    }
    const toX = u => padL + ((u - uMin) / (uMax - uMin)) * pw;
    const toY = p => padT + ph - ((p - pMin) / (pMax - pMin)) * ph;

    phillipsLayout = { padL, padT, pw, ph, uMin, uMax, pMin, pMax, toX, toY };

    /* Grid */
    ctx.strokeStyle = '#efece5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let u = Math.ceil(uMin); u <= Math.floor(uMax); u += 2) {
      const gx = toX(u);
      ctx.moveTo(gx, padT); ctx.lineTo(gx, padT + ph);
    }
    for (let p = Math.ceil(pMin); p <= Math.floor(pMax); p += 2) {
      const gy = toY(p);
      ctx.moveTo(padL, gy); ctx.lineTo(padL + pw, gy);
    }
    ctx.stroke();

    /* Natural rate u* & Target inflation pi* crosshairs */
    ctx.save();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.5)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(toX(4.5), padT); ctx.lineTo(toX(4.5), padT + ph);
    ctx.moveTo(padL, toY(2.0)); ctx.lineTo(padL + pw, toY(2.0));
    ctx.stroke();
    ctx.restore();

    /* Theoretical short-run Phillips curve shifted by piExp & supply shock */
    ctx.save();
    ctx.beginPath();
    ctx.rect(padL, padT, pw, ph);
    ctx.clip();
    const srpc = u => macro.piExp - 0.68 * (u - 4.5) + 0.82 * macro.shockSupply - 0.18 * macro.shockTfp;
    ctx.strokeStyle = Math.abs(macro.shockSupply) > 0.6 ? 'rgba(185, 28, 28, 0.55)' : 'rgba(29, 78, 216, 0.35)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    for (let i = 0; i <= 20; i++) {
      const u = uMin + (uMax - uMin) * (i / 20);
      const sx = toX(u), sy = toY(srpc(u));
      if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    /* Long-run anchor bullseye */
    ctx.fillStyle = 'rgba(180, 83, 9, 0.16)';
    ctx.beginPath(); ctx.arc(toX(4.5), toY(2.0), 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b45309';
    ctx.beginPath(); ctx.arc(toX(4.5), toY(2.0), 2.5, 0, Math.PI * 2); ctx.fill();

    /* Chronological color-gradient trajectory */
    const n = hist.length;
    for (let i = 1; i < n; i++) {
      const ratio = i / Math.max(1, n - 1);
      const r = Math.round(148 + ratio * (185 - 148));
      const g = Math.round(163 + ratio * (28 - 163));
      const b = Math.round(184 + ratio * (28 - 184));
      ctx.strokeStyle = `rgba(${r},${g},${b},${0.22 + ratio * 0.72})`;
      ctx.lineWidth = 1.0 + ratio * 1.5;
      ctx.beginPath();
      ctx.moveTo(toX(hist[i - 1].unemp), toY(hist[i - 1].cpi));
      ctx.lineTo(toX(hist[i].unemp), toY(hist[i].cpi));
      ctx.stroke();
    }

    /* Recent 10 dots */
    for (let i = Math.max(0, n - 10); i < n - 1; i++) {
      ctx.fillStyle = 'rgba(185, 28, 28, 0.5)';
      ctx.beginPath(); ctx.arc(toX(hist[i].unemp), toY(hist[i].cpi), 2.1, 0, Math.PI * 2); ctx.fill();
    }

    /* Pulsing latest point */
    const cur = hist[n - 1];
    const cx = toX(cur.unemp), cy = toY(cur.cpi);
    const pulseR = 6 + Math.sin(timeSec * 4) * 2.5;
    ctx.fillStyle = 'rgba(185, 28, 28, 0.20)';
    ctx.beginPath(); ctx.arc(cx, cy, pulseR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4; ctx.stroke();

    /* Hovered historical dot */
    if (phillipsHoverIdx >= 0 && phillipsHoverIdx < n) {
      const hp = hist[phillipsHoverIdx];
      ctx.strokeStyle = '#1e3a8a';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(toX(hp.unemp), toY(hp.cpi), 5.5, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();

    /* Axes */
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(padL, padT); ctx.lineTo(padL, padT + ph); ctx.lineTo(padL + pw, padT + ph);
    ctx.stroke();

    ctx.font = '9.5px ui-monospace, monospace';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let u = Math.ceil(uMin); u <= Math.floor(uMax); u += 2) {
      ctx.fillText(u + '%', toX(u), padT + ph + 3);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let p = Math.ceil(pMin); p <= Math.floor(pMax); p += 2) {
      ctx.fillText(p + '%', padL - 4, toY(p));
    }

    ctx.fillStyle = '#334155';
    ctx.font = '600 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText('失业率 u%', padL + pw * 0.5, padT + ph + 17);
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = Math.abs(macro.shockSupply) > 0.6 ? '#b91c1c' : '#1e3a8a';
    ctx.fillText(Math.abs(macro.shockSupply) > 0.6 ? 'SRPC 滞胀外移' : 'SRPC 短期曲线', padL + pw, padT - 4);
  }

  phillipsCanvas.addEventListener('pointermove', e => {
    if (!phillipsLayout || macro.history.length === 0) return;
    const rect = phillipsCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    let best = -1, bestD = 16;
    for (let i = 0; i < macro.history.length; i++) {
      const d = macro.history[i];
      const dist = Math.hypot(x - phillipsLayout.toX(d.unemp), y - phillipsLayout.toY(d.cpi));
      if (dist < bestD) { bestD = dist; best = i; }
    }
    phillipsHoverIdx = best;
    if (best >= 0) {
      const d = macro.history[best];
      const yr = Math.ceil(d.q / 4), q = ((d.q - 1) % 4) + 1;
      phillipsTooltip.innerHTML =
        `<div class="tt-title"><span>Y${yr} Q${q}</span><span>菲利普斯</span></div>` +
        `<div class="tt-grid"><span>失业率</span><span>${fmt(d.unemp, 1)}%</span><span>CPI通胀</span><span>${fmt(d.cpi, 1)}%</span><span>通胀预期</span><span>${fmt(d.piExp, 1)}%</span><span>GDP增速</span><span>${fmtSign(d.gdp, 1)}%</span></div>` +
        (d.event ? `<div class="tt-event">⚡ ${d.event}</div>` : '');
      phillipsTooltip.classList.add('visible');
      phillipsTooltip.style.left = clamp(x + 12, 8, rect.width - 158) + 'px';
      phillipsTooltip.style.top = clamp(y - 40, 8, rect.height - 96) + 'px';
    } else {
      phillipsTooltip.classList.remove('visible');
    }
  });
  phillipsCanvas.addEventListener('pointerleave', () => {
    phillipsHoverIdx = -1;
    phillipsTooltip.classList.remove('visible');
  });

  /* =========================================================
     MACRO VISUAL 3: 20-YEAR SYNCHRONIZED TIME SERIES CHART
     ========================================================= */
  const tsCanvas = document.getElementById('ts-canvas');
  const tsTooltip = document.getElementById('ts-tooltip');
  let tsLayout = null;
  let tsHoverIdx = -1;

  function renderTimeSeries() {
    const sized = resizeHiDPICanvas(tsCanvas);
    if (!sized) return;
    const { ctx, w, h } = sized;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    const hist = macro.history;
    if (hist.length < 2) return;

    const padL = 38, padR = 12, padT = 28, padB = 18;
    const pw = Math.max(40, w - padL - padR);
    const ph = Math.max(60, h - padT - padB);
    const bands = 4;
    const gapB = 6;
    const bh = (ph - gapB * (bands - 1)) / bands;
    const n = hist.length;
    const toX = idx => padL + (idx / Math.max(1, n - 1)) * pw;

    tsLayout = { padL, padT, pw, ph, n, toX };

    /* Year gridlines */
    ctx.strokeStyle = '#efece5';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if ((hist[i].q - 1) % 16 === 0 || i === n - 1) {
        const gx = toX(i);
        ctx.moveTo(gx, padT); ctx.lineTo(gx, padT + ph);
      }
    }
    ctx.stroke();

    const drawBand = (bIdx, label, vals, color, refVal, refLabel, secondaryVals, secColor, fixedMin, fixedMax) => {
      const top = padT + bIdx * (bh + gapB);
      let lo = fixedMin, hi = fixedMax;
      const all = secondaryVals ? vals.concat(secondaryVals) : vals;
      if (refVal !== null) all.push(refVal);
      const vmin = Math.min(...all), vmax = Math.max(...all);
      if (lo === undefined || vmin < lo) lo = Math.floor(vmin - 0.8);
      if (hi === undefined || vmax > hi) hi = Math.ceil(vmax + 0.8);
      if (hi - lo < 2) { hi += 1; lo -= 1; }
      const toY = v => top + bh - ((v - lo) / (hi - lo)) * bh;

      /* Subtle band border */
      ctx.fillStyle = '#fcfbf9';
      ctx.fillRect(padL, top, pw, bh);
      ctx.strokeStyle = '#e8e4da';
      ctx.lineWidth = 1;
      ctx.strokeRect(padL, top, pw, bh);

      /* Zero line if inside range */
      if (lo < 0 && hi > 0) {
        ctx.strokeStyle = 'rgba(100,116,139,0.28)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(padL, toY(0)); ctx.lineTo(padL + pw, toY(0));
        ctx.stroke();
      }

      /* Reference target dashed line */
      if (refVal !== null) {
        ctx.save();
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.55)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(padL, toY(refVal)); ctx.lineTo(padL + pw, toY(refVal));
        ctx.stroke();
        ctx.restore();
      }

      /* Main line + soft fill */
      ctx.save();
      ctx.beginPath();
      ctx.rect(padL, top, pw, bh);
      ctx.clip();
      const baseV = refVal !== null ? refVal : (lo < 0 && hi > 0 ? 0 : lo);
      ctx.fillStyle = color.replace('1)', '0.10)').replace('rgb(', 'rgba(');
      if (color.startsWith('#')) {
        ctx.globalAlpha = 0.1;
        ctx.fillStyle = color;
      }
      ctx.beginPath();
      ctx.moveTo(toX(0), toY(baseV));
      for (let i = 0; i < n; i++) ctx.lineTo(toX(i), toY(vals[i]));
      ctx.lineTo(toX(n - 1), toY(baseV));
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const px = toX(i), py = toY(vals[i]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();

      /* Optional secondary series (fiscal deficit on band 4) */
      if (secondaryVals) {
        ctx.strokeStyle = secColor;
        ctx.lineWidth = 1.35;
        ctx.setLineDash([4, 2]);
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const px = toX(i), py = toY(secondaryVals[i]);
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();

      /* Hovered dot */
      if (tsHoverIdx >= 0 && tsHoverIdx < n) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(toX(tsHoverIdx), toY(vals[tsHoverIdx]), 3, 0, Math.PI * 2); ctx.fill();
        if (secondaryVals) {
          ctx.fillStyle = secColor;
          ctx.beginPath(); ctx.arc(toX(tsHoverIdx), toY(secondaryVals[tsHoverIdx]), 2.6, 0, Math.PI * 2); ctx.fill();
        }
      }

      /* Left y-axis min/max */
      ctx.font = '8.5px ui-monospace, monospace';
      ctx.fillStyle = '#64748b';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(fmt(hi, 0) + '%', padL - 3, top + 1);
      ctx.textBaseline = 'bottom';
      ctx.fillText(fmt(lo, 0) + '%', padL - 3, top + bh - 1);

      /* Band label inside top-left */
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(label + (refLabel ? ` · 虚线 ${refLabel}` : ''), padL + 5, top + 2);

      /* Current right-edge value */
      ctx.font = '700 9px ui-monospace, monospace';
      ctx.textAlign = 'right';
      const curTxt = secondaryVals
        ? `i ${fmt(vals[n - 1], 1)}% / 赤 ${fmt(secondaryVals[n - 1], 1)}%`
        : `${fmt(vals[n - 1], 1)}%`;
      ctx.fillText(curTxt, padL + pw - 4, top + 2);
    };

    drawBand(0, '实际 GDP 增速', hist.map(d => d.gdp), '#1d4ed8', 2.5, '潜在2.5%', null, null, -1, 5);
    drawBand(1, 'CPI 通货膨胀', hist.map(d => d.cpi), '#b91c1c', 2.0, '目标2.0%', null, null, 0, 5);
    drawBand(2, '失业率', hist.map(d => d.unemp), '#0f766e', 4.5, '自然4.5%', null, null, 3, 7);
    drawBand(3, '政策利率 (实) vs 财政赤字率 (虚)', hist.map(d => d.rate), '#4338ca', null, '', hist.map(d => d.deficit), '#b45309', 0, 6);

    /* Event markers along top border */
    for (let i = 0; i < n; i++) {
      if (hist[i].event) {
        const ex = toX(i);
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath();
        ctx.moveTo(ex, padT - 1);
        ctx.lineTo(ex - 3, padT - 6);
        ctx.lineTo(ex + 3, padT - 6);
        ctx.closePath();
        ctx.fill();
      }
    }

    /* Synchronized vertical crosshair */
    if (tsHoverIdx >= 0 && tsHoverIdx < n) {
      const hx = toX(tsHoverIdx);
      ctx.save();
      ctx.strokeStyle = 'rgba(22, 32, 46, 0.55)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 2]);
      ctx.beginPath();
      ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + ph);
      ctx.stroke();
      ctx.restore();
    }

    /* X-axis year ticks */
    ctx.font = '9px ui-monospace, monospace';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = 0; i < n; i++) {
      const isLast = i === n - 1;
      const isMajor = (hist[i].q - 1) % 16 === 0 && (n - 1 - i >= 8);
      if (isMajor || isLast) {
        const yr = Math.ceil(hist[i].q / 4);
        ctx.fillText(`Y${yr}`, toX(i), padT + ph + 3);
      }
    }
  }

  tsCanvas.addEventListener('pointermove', e => {
    if (!tsLayout || macro.history.length < 2) return;
    const rect = tsCanvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    if (x < tsLayout.padL || x > tsLayout.padL + tsLayout.pw || y < tsLayout.padT || y > tsLayout.padT + tsLayout.ph) {
      tsHoverIdx = -1;
      tsTooltip.classList.remove('visible');
      renderTimeSeries();
      return;
    }
    const idx = clamp(Math.round(((x - tsLayout.padL) / tsLayout.pw) * (tsLayout.n - 1)), 0, tsLayout.n - 1);
    tsHoverIdx = idx;
    const d = macro.history[idx];
    const yr = Math.ceil(d.q / 4), q = ((d.q - 1) % 4) + 1;
    tsTooltip.innerHTML =
      `<div class="tt-title"><span>Y${yr} Q${q}</span><span>宏观快照</span></div>` +
      `<div class="tt-grid">` +
      `<span>GDP 增速</span><span>${fmtSign(d.gdp, 1)}%</span>` +
      `<span>CPI 通胀</span><span>${fmt(d.cpi, 1)}%</span>` +
      `<span>失业率</span><span>${fmt(d.unemp, 1)}%</span>` +
      `<span>政策利率</span><span>${fmt(d.rate, 2)}%</span>` +
      `<span>赤字率</span><span>${fmt(d.deficit, 1)}%</span>` +
      `<span>债务/GDP</span><span>${fmt(d.debt, 0)}%</span>` +
      `<span>信贷增速</span><span>${fmtSign(d.credit, 1)}%</span>` +
      `</div>` +
      (d.event ? `<div class="tt-event">⚡ ${d.event}</div>` : '');
    tsTooltip.classList.add('visible');
    const flipLeft = x > rect.width - 175;
    tsTooltip.style.left = (flipLeft ? x - 166 : x + 12) + 'px';
    tsTooltip.style.top = clamp(y - 45, 22, rect.height - 135) + 'px';
    renderTimeSeries();
  });

  tsCanvas.addEventListener('pointerleave', () => {
    tsHoverIdx = -1;
    tsTooltip.classList.remove('visible');
    renderTimeSeries();
  });

  /* =========================================================
     MACRO UI SYNC
     ========================================================= */
  function syncMacroUI() {
    const byId = id => document.getElementById(id);
    const yr = Math.ceil(macro.totalQ / 4);
    const q = ((macro.totalQ - 1) % 4) + 1;
    byId('clock-text').textContent = `Y${yr} Q${q}`;
    byId('macro-status-q').textContent = `Q${macro.totalQ}`;

    byId('status-dot').classList.toggle('paused', !macro.playing);
    byId('btn-play').textContent = macro.playing ? '暂停' : '播放';
    byId('btn-play').classList.toggle('active', macro.playing);
    byId('btn-speed').textContent = `${macro.speed}×`;

    const realR = macro.policyRate - macro.piExp;
    byId('k-gdp').textContent = `${fmtSign(macro.gdpGrowth, 1)}%`;
    byId('k-gdp').className = 'kpi-val ' + (macro.gdpGrowth < 0 ? 'val-bad' : 'val-navy');
    byId('k-ygap').textContent = `缺口 ${fmtSign(macro.yGap, 1)}%`;

    byId('k-cpi').textContent = `${fmt(macro.inflation, 1)}%`;
    byId('k-cpi').className = 'kpi-val ' + (Math.abs(macro.inflation - 2) > 2.2 ? 'val-bad' : 'val-crimson');
    byId('k-pie').textContent = `预期 ${fmt(macro.piExp, 1)}%`;

    byId('k-unemp').textContent = `${fmt(macro.unemployment, 1)}%`;
    byId('k-unemp').className = 'kpi-val ' + (macro.unemployment > 6.5 ? 'val-bad' : 'val-teal');

    byId('k-rate').textContent = `${fmt(macro.policyRate, 2)}%`;
    byId('k-realr').textContent = `实际 ${fmtSign(realR, 2)}%`;

    byId('k-def').textContent = `${fmt(macro.deficitRatio, 1)}%`;
    byId('k-debt').textContent = `债务 ${Math.round(macro.debtRatio)}%`;

    const sc = Math.round(macro.scoreTotal);
    const grade = sc >= 90 ? 'A' : (sc >= 80 ? 'B+' : (sc >= 70 ? 'B' : (sc >= 58 ? 'C' : 'D')));
    const gCls = sc >= 90 ? 'grade-a' : (sc >= 70 ? 'grade-b' : (sc >= 58 ? 'grade-c' : 'grade-d'));
    byId('k-score').innerHTML = `${sc}<span class="grade-pill ${gCls}" id="k-grade">${grade}</span>`;
    byId('k-mult').textContent = `乘数 ${fmt(macro.moneyMult, 2)}×`;

    /* Sliders */
    const sR = byId('sl-rate'), sRRR = byId('sl-rrr'), sT = byId('sl-taxrate'), sF = byId('sl-fiscal');
    sR.value = macro.policyRate.toFixed(2);
    sRRR.value = macro.rrr.toFixed(1);
    sT.value = macro.taxRate.toFixed(1);
    sF.value = macro.fiscalG.toFixed(1);
    [sR, sRRR, sT, sF].forEach(syncSliderVisual);
    byId('val-rate').textContent = `${fmt(macro.policyRate, 2)}%`;
    byId('val-rrr').textContent = `${fmt(macro.rrr, 1)}%`;
    byId('val-taxrate').textContent = `${fmt(macro.taxRate, 1)}%`;
    byId('val-fiscal').textContent = `${fmt(macro.fiscalG, 1)}%`;

    /* Taylor Rule toggle */
    const bt = byId('btn-taylor');
    bt.classList.toggle('taylor-on', macro.taylorRule);
    bt.setAttribute('aria-pressed', String(macro.taylorRule));
    bt.textContent = macro.taylorRule ? '泰勒规则: 开' : '泰勒规则: 关';
    byId('taylor-ref').textContent = `${fmt(calcTaylorRate(macro.inflation, macro.yGap), 2)}%`;

    /* Regime Tag & Shock Pulse */
    const rTag = byId('macro-regime-tag');
    if (macro.inflation >= 4.8 && macro.gdpGrowth < 1.2) {
      rTag.textContent = '滞胀警示'; rTag.className = 'tag crimson';
    } else if (macro.gdpGrowth < 0) {
      rTag.textContent = '衰退收缩'; rTag.className = 'tag crimson';
    } else if (macro.inflation > 4.2) {
      rTag.textContent = '通胀偏高'; rTag.className = 'tag amber';
    } else if (macro.gdpGrowth > 3.6) {
      rTag.textContent = '扩张繁荣'; rTag.className = 'tag navy';
    } else {
      rTag.textContent = '平稳均衡'; rTag.className = 'tag teal';
    }

    const activeShock = Math.abs(macro.shockSupply) > 0.6 || Math.abs(macro.shockDemand) > 0.9 || macro.shockCredit > 0.7 || Math.abs(macro.shockTfp) > 0.8;
    const sb = byId('active-shock-badge');
    sb.hidden = !activeShock;
    if (activeShock) {
      let sTxt = '冲击传导中';
      if (macro.shockSupply > 1.0) sTxt = '成本供给脉冲';
      else if (macro.shockCredit > 0.9) sTxt = '信贷摩擦传导';
      else if (macro.shockDemand < -1.2) sTxt = '需求收缩冲击';
      else if (macro.shockTfp > 0.9) sTxt = '生产率繁荣';
      byId('active-shock-text').textContent = sTxt;
    }

    /* Inline derived */
    byId('d-mult-inline').textContent = `${fmt(macro.moneyMult, 2)}×`;
    byId('d-cred-inline').textContent = `${fmtSign(macro.creditGrowth, 1)}%`;
    byId('d-gap-inline').textContent = `${fmtSign(macro.yGap, 1)}%`;

    /* Full-tab derived */
    byId('dv-mult').textContent = `${fmt(macro.moneyMult, 2)}×`;
    byId('dv-credit').textContent = `${fmtSign(macro.creditGrowth, 1)}%`;
    byId('dv-gap').textContent = `${fmtSign(macro.yGap, 1)}%`;
    byId('dv-debt').textContent = `${fmt(macro.debtRatio, 1)}%`;
    byId('dv-realr').textContent = `${fmtSign(realR, 2)}%`;
    byId('dv-primdef').textContent = `${fmtSign(macro.primaryDeficit, 1)}%`;

    /* 4 Pillars */
    const setPillar = (prefix, v) => {
      const iv = Math.round(clamp(v, 0, 100));
      byId(prefix + '-val').textContent = String(iv);
      const bar = byId(prefix + '-bar');
      bar.style.width = iv + '%';
      bar.style.background = iv >= 80 ? '#0f766e' : (iv >= 60 ? '#b45309' : '#b91c1c');
    };
    setPillar('p-inf', macro.scoreInf);
    setPillar('p-emp', macro.scoreEmp);
    setPillar('p-out', macro.scoreOut);
    setPillar('p-fis', macro.scoreFis);

    /* Status bar */
    const sBar = byId('macro-status-bar');
    sBar.className = 'macro-status-bar ' + (macro.statusTone || 'calm');
    byId('macro-status-text').textContent = macro.statusText;

    /* Event Log */
    const logEl = byId('event-log');
    logEl.innerHTML = macro.eventLog.slice(0, 8).map(e =>
      `<div class="log-entry"><span class="log-time">${e.t}</span><span>${e.text}</span></div>`
    ).join('');
  }

  function renderMacroCharts() {
    renderPhillips(performance.now() / 1000);
    renderTimeSeries();
  }

  /* =========================================================
     VIEW SWITCHING (Accessible Tabs)
     ========================================================= */
  const workspace = document.getElementById('workspace');
  const microPanel = document.getElementById('micro-panel');
  const macroPanel = document.getElementById('macro-panel');
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  let currentView = 'overview';

  function setView(view) {
    currentView = view;
    workspace.dataset.view = view;
    microPanel.hidden = view === 'macro';
    macroPanel.hidden = view === 'micro';
    tabs.forEach(t => {
      const sel = t.dataset.viewBtn === view;
      t.setAttribute('aria-selected', String(sel));
      t.tabIndex = sel ? 0 : -1;
    });
    requestAnimationFrame(() => {
      if (view !== 'macro') renderMicro();
      if (view !== 'micro') {
        renderFlowDiagram(0);
        renderMacroCharts();
      }
    });
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => setView(tab.dataset.viewBtn));
    tab.addEventListener('keydown', e => {
      let next = -1;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next >= 0) {
        e.preventDefault();
        tabs[next].focus();
        setView(tabs[next].dataset.viewBtn);
      }
    });
  });

  /* =========================================================
     WIRE UP MICRO & MACRO CONTROLS
     ========================================================= */
  function loadMicroPreset(name) {
    const p = MICRO_PRESETS[name];
    if (!p) return;
    micro.a = p.a; micro.b = p.b; micro.c = p.c; micro.d = p.d;
    micro.pcMode = p.pcMode; micro.pcPrice = p.pcPrice; micro.tax = p.tax;
    micro.preset = name;
    syncMicroUI();
    renderMicro();
  }

  document.querySelectorAll('[data-micro-preset]').forEach(btn => {
    btn.addEventListener('click', () => loadMicroPreset(btn.dataset.microPreset));
  });

  document.getElementById('btn-micro-reset').addEventListener('click', () => loadMicroPreset('baseline'));

  document.querySelectorAll('[data-pc-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.pcMode;
      const sol = solveMicro(micro);
      micro.pcMode = mode;
      if (mode === 'ceiling') micro.pcPrice = clamp(Math.round(sol.pStar - 14), 10, 90);
      if (mode === 'floor') micro.pcPrice = clamp(Math.round(sol.pStar + 14), 10, 90);
      micro.preset = 'custom';
      syncMicroUI();
      renderMicro();
    });
  });

  document.getElementById('sl-d-shift').addEventListener('input', e => {
    micro.a = parseFloat(e.target.value);
    micro.preset = 'custom';
    syncMicroUI(); renderMicro();
  });
  document.getElementById('sl-s-shift').addEventListener('input', e => {
    micro.c = parseFloat(e.target.value);
    micro.preset = 'custom';
    syncMicroUI(); renderMicro();
  });
  document.getElementById('sl-price-ctrl').addEventListener('input', e => {
    micro.pcPrice = parseFloat(e.target.value);
    micro.preset = 'custom';
    syncMicroUI(); renderMicro();
  });
  document.getElementById('sl-tax').addEventListener('input', e => {
    micro.tax = parseFloat(e.target.value);
    micro.preset = 'custom';
    syncMicroUI(); renderMicro();
  });
  document.getElementById('sl-d-slope').addEventListener('input', e => {
    const newB = parseFloat(e.target.value);
    const sol = solveMicro(micro);
    const anchorQ = clamp(sol.qStar, 15, 85), anchorP = clamp(sol.pStar, 15, 85);
    micro.b = newB;
    micro.a = clamp(anchorQ + newB * anchorP, 35, 195);
    micro.preset = 'custom';
    syncMicroUI(); renderMicro();
  });
  document.getElementById('sl-s-slope').addEventListener('input', e => {
    const newD = parseFloat(e.target.value);
    const sol = solveMicro(micro);
    const anchorQ = clamp(sol.qStar, 15, 85), anchorP = clamp(sol.pStar, 15, 85);
    micro.d = newD;
    micro.c = clamp(anchorQ - newD * anchorP, -75, 75);
    micro.preset = 'custom';
    syncMicroUI(); renderMicro();
  });

  document.querySelectorAll('[data-micro-shock]').forEach(btn => {
    btn.addEventListener('click', () => {
      const k = btn.dataset.microShock;
      if (k === 'demand-up') micro.a = clamp(micro.a + 18, 35, 180);
      if (k === 'demand-down') micro.a = clamp(micro.a - 18, 35, 180);
      if (k === 'cost-up') micro.c = clamp(micro.c - 18, -70, 70);
      if (k === 'tech-up') micro.c = clamp(micro.c + 18, -70, 70);
      micro.preset = 'custom';
      syncMicroUI(); renderMicro();
    });
  });

  /* Macro Policy Levers */
  document.getElementById('sl-rate').addEventListener('input', e => {
    macro.policyRate = parseFloat(e.target.value);
    if (macro.taylorRule) {
      macro.taylorRule = false;
      pushLog(macro, '手动调整利率，已自动切换为手工调控');
    }
    macro.moneyMult = calcMoneyMultiplier(macro.rrr, macro.shockCredit);
    syncMacroUI();
    renderFlowDiagram(0);
  });
  document.getElementById('sl-rrr').addEventListener('input', e => {
    macro.rrr = parseFloat(e.target.value);
    macro.moneyMult = calcMoneyMultiplier(macro.rrr, macro.shockCredit);
    syncMacroUI();
    renderFlowDiagram(0);
  });
  document.getElementById('sl-taxrate').addEventListener('input', e => {
    macro.taxRate = parseFloat(e.target.value);
    syncMacroUI();
    renderFlowDiagram(0);
  });
  document.getElementById('sl-fiscal').addEventListener('input', e => {
    macro.fiscalG = parseFloat(e.target.value);
    syncMacroUI();
    renderFlowDiagram(0);
  });

  document.getElementById('btn-taylor').addEventListener('click', () => {
    macro.taylorRule = !macro.taylorRule;
    pushLog(macro, macro.taylorRule ? '启用泰勒规则自动利率调控' : '关闭泰勒规则，恢复手动利率');
    syncMacroUI();
  });

  document.querySelectorAll('[data-macro-shock]').forEach(btn => {
    btn.addEventListener('click', () => {
      triggerMacroShock(macro, btn.dataset.macroShock);
      syncMacroUI();
      renderMacroCharts();
      renderFlowDiagram(0);
    });
  });

  document.querySelectorAll('[data-scenario]').forEach(btn => {
    btn.addEventListener('click', () => {
      applyScenario(macro, btn.dataset.scenario);
      syncMacroUI();
      renderMacroCharts();
      renderFlowDiagram(0);
    });
  });

  const resetAllMacro = () => {
    macro.taylorRule = false;
    initMacroBaseline(macro);
    syncMacroUI();
    renderFlowDiagram(0);
    renderMacroCharts();
  };
  document.getElementById('btn-macro-reset').addEventListener('click', resetAllMacro);
  document.getElementById('btn-reset-top').addEventListener('click', resetAllMacro);

  document.getElementById('btn-play').addEventListener('click', () => {
    macro.playing = !macro.playing;
    syncMacroUI();
  });

  document.getElementById('btn-step').addEventListener('click', () => {
    stepMacroCore(macro, 0.08, true);
    syncMacroUI();
    renderMacroCharts();
    renderFlowDiagram(0.15);
  });

  document.getElementById('btn-speed').addEventListener('click', () => {
    macro.speed = macro.speed === 1 ? 2 : (macro.speed === 2 ? 4 : 1);
    syncMacroUI();
  });

  /* =========================================================
     ANIMATION LOOP & RESIZE OBSERVER
     ========================================================= */
  let lastFrame = performance.now();
  let simAccum = 0;

  function tick(now) {
    const dt = Math.min(0.08, (now - lastFrame) / 1000);
    lastFrame = now;

    if (macro.playing) {
      const qInterval = macro.speed === 4 ? 0.45 : (macro.speed === 2 ? 0.95 : 1.9);
      simAccum += dt;
      if (simAccum >= qInterval) {
        simAccum = 0;
        stepMacroCore(macro, 0.09, true);
        syncMacroUI();
        if (currentView !== 'micro') renderTimeSeries();
      }
    }

    if (currentView !== 'micro') {
      renderFlowDiagram(dt);
      renderPhillips(now / 1000);
    }

    requestAnimationFrame(tick);
  }

  let resizeTimer = null;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (currentView !== 'macro') renderMicro();
      if (currentView !== 'micro') {
        renderFlowDiagram(0);
        renderMacroCharts();
      }
    }, 60);
  };
  window.addEventListener('resize', onResize);

  /* =========================================================
     TEST HOOK (Read-only diagnostic exposure)
     ========================================================= */
  window.__MACROECON_DEBUG__ = {
    getMicroState: () => ({ ...micro, solved: solveMicro(micro) }),
    getMacroState: () => ({
      totalQ: macro.totalQ,
      gdpGrowth: macro.gdpGrowth,
      inflation: macro.inflation,
      unemployment: macro.unemployment,
      policyRate: macro.policyRate,
      rrr: macro.rrr,
      taxRate: macro.taxRate,
      fiscalG: macro.fiscalG,
      creditGrowth: macro.creditGrowth,
      moneyMult: macro.moneyMult,
      deficitRatio: macro.deficitRatio,
      debtRatio: macro.debtRatio,
      scoreTotal: macro.scoreTotal,
      historyLen: macro.history.length
    }),
    stepN: (n) => {
      for (let i = 0; i < n; i++) stepMacroCore(macro, 0.04, true);
      syncMacroUI();
      renderMacroCharts();
    }
  };

  /* Initialize & Run */
  initMacroBaseline(macro);
  syncMicroUI();
  syncMacroUI();
  renderMacroCharts();
  renderFlowDiagram(0);
  setView('overview');
  requestAnimationFrame(tick);
}
