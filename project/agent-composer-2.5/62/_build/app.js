
(function () {
  'use strict';

  const CX = 200;
  const CY = 200;
  const DEG_PER_TERM = 15;
  const TERM_COUNT = SOLAR_TERMS.length;

  const MONTH_APPROX = [
    { m: 1, d: 20, i: 23 },
    { m: 2, d: 4, i: 0 },
    { m: 2, d: 19, i: 1 },
    { m: 3, d: 6, i: 2 },
    { m: 3, d: 21, i: 3 },
    { m: 4, d: 5, i: 4 },
    { m: 4, d: 20, i: 5 },
    { m: 5, d: 6, i: 6 },
    { m: 5, d: 21, i: 7 },
    { m: 6, d: 6, i: 8 },
    { m: 6, d: 21, i: 9 },
    { m: 7, d: 7, i: 10 },
    { m: 7, d: 23, i: 11 },
    { m: 8, d: 8, i: 12 },
    { m: 8, d: 23, i: 13 },
    { m: 9, d: 8, i: 14 },
    { m: 9, d: 23, i: 15 },
    { m: 10, d: 8, i: 16 },
    { m: 10, d: 23, i: 17 },
    { m: 11, d: 7, i: 18 },
    { m: 11, d: 22, i: 19 },
    { m: 12, d: 7, i: 20 },
    { m: 12, d: 22, i: 21 },
    { m: 12, d: 31, i: 22 },
  ];

  function nearestSolarTerm(date) {
    const y = date.getFullYear();
    const md = date.getMonth() * 31 + date.getDate();
    let best = 0;
    let bestDist = Infinity;
    for (let k = 0; k < MONTH_APPROX.length - 1; k++) {
      const a = MONTH_APPROX[k];
      const b = MONTH_APPROX[k + 1];
      const amd = a.m * 31 + a.d;
      const bmd = b.m * 31 + b.d;
      if (md >= amd && md < bmd) {
        const distA = Math.abs(md - amd);
        const distB = Math.abs(bmd - md);
        return distA <= distB ? a.i : b.i;
      }
    }
    for (const row of MONTH_APPROX) {
      const d = Math.abs(md - (row.m * 31 + row.d));
      if (d < bestDist) {
        bestDist = d;
        best = row.i;
      }
    }
    return best;
  }

  const state = {
    index: 0,
    dialDeg: 0,
    targetDialDeg: 0,
    dragging: false,
    lastPointerAngle: 0,
    lastDialAtDrag: 0,
    tourOn: false,
    tourTimer: null,
    palette: { sky: '#d8e8ef', mountain: '#5a7d8c', mist: '#f4efe6' },
    targetPalette: null,
  };

  const todayIndex = nearestSolarTerm(new Date());

  const els = {
    dial: document.getElementById('dial'),
    ticks: document.getElementById('ticks'),
    sectors: document.getElementById('sectors'),
    termLabels: document.getElementById('termLabels'),
    seasonLabels: document.getElementById('seasonLabels'),
    wrap: document.getElementById('compassWrap'),
    termName: document.getElementById('termName'),
    termDate: document.getElementById('termDate'),
    houList: document.getElementById('houList'),
    poemText: document.getElementById('poemText'),
    poemAuthor: document.getElementById('poemAuthor'),
    customText: document.getElementById('customText'),
    healthText: document.getElementById('healthText'),
    sealText: document.getElementById('sealText'),
    lngHint: document.getElementById('lngHint'),
    todayHint: document.getElementById('todayHint'),
    canvas: document.getElementById('inkCanvas'),
    tourBtn: document.getElementById('tourMode'),
    hideBtn: document.getElementById('hideUi'),
  };

  const ctx = els.canvas.getContext('2d');
  let W = 0;
  let H = 0;

  function termAngleRad(i) {
    return ((i * DEG_PER_TERM - 90) * Math.PI) / 180;
  }

  function polar(cx, cy, r, rad) {
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function buildCompass() {
    const seasons = [
      { label: '春', start: 0, count: 6, extra: '东' },
      { label: '夏', start: 6, count: 6, extra: '南' },
      { label: '秋', start: 12, count: 6, extra: '西' },
      { label: '冬', start: 18, count: 6, extra: '北' },
    ];
    const tg = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
    const months = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];

    for (let d = 0; d < 360; d += 15) {
      const rad = ((d - 90) * Math.PI) / 180;
      const inner = d % 45 === 0 ? 158 : 165;
      const p0 = polar(CX, CY, inner, rad);
      const p1 = polar(CX, CY, 180, rad);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', p0.x);
      line.setAttribute('y1', p0.y);
      line.setAttribute('x2', p1.x);
      line.setAttribute('y2', p1.y);
      line.setAttribute('class', d % 45 === 0 ? 'tick tick-major' : 'tick');
      els.ticks.appendChild(line);

      if (d % 45 === 0) {
        const pt = polar(CX, CY, 148, rad);
        const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        t.setAttribute('x', pt.x);
        t.setAttribute('y', pt.y);
        t.setAttribute('text-anchor', 'middle');
        t.setAttribute('dominant-baseline', 'middle');
        t.setAttribute('font-size', '9');
        t.setAttribute('fill', '#2c4354');
        t.textContent = d + '°';
        els.ticks.appendChild(t);
      }
    }

    seasons.forEach((s, si) => {
      const midI = s.start + s.count / 2 - 0.5;
      const rad = termAngleRad(midI);
      const pt = polar(CX, CY, 128, rad);
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', pt.x);
      t.setAttribute('y', pt.y);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('dominant-baseline', 'middle');
      t.setAttribute('font-size', '15');
      t.setAttribute('fill', '#b8956a');
      t.setAttribute('font-family', 'KaiTi, STKaiti, serif');
      t.textContent = s.label + ' · ' + s.extra;
      els.seasonLabels.appendChild(t);
    });

    for (let mi = 0; mi < 12; mi++) {
      const rad = ((mi * 30 - 90) * Math.PI) / 180;
      const pt = polar(CX, CY, 100, rad);
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', pt.x);
      t.setAttribute('y', pt.y);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('dominant-baseline', 'middle');
      t.setAttribute('font-size', '8');
      t.setAttribute('fill', '#5a7d8c');
      t.textContent = months[mi];
      els.seasonLabels.appendChild(t);
    }

    for (let ti = 0; ti < 10; ti++) {
      const rad = ((ti * 36 - 90) * Math.PI) / 180;
      const p0 = polar(CX, CY, 88, rad);
      const p1 = polar(CX, CY, 95, rad);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', p0.x);
      line.setAttribute('y1', p0.y);
      line.setAttribute('x2', p1.x);
      line.setAttribute('y2', p1.y);
      line.setAttribute('stroke', '#8b6914');
      line.setAttribute('stroke-width', '0.8');
      els.seasonLabels.appendChild(line);
      const pt = polar(CX, CY, 82, rad);
      const t = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      t.setAttribute('x', pt.x);
      t.setAttribute('y', pt.y);
      t.setAttribute('text-anchor', 'middle');
      t.setAttribute('dominant-baseline', 'middle');
      t.setAttribute('font-size', '9');
      t.setAttribute('fill', '#6b4f2a');
      t.textContent = tg[ti];
      els.seasonLabels.appendChild(t);
    }

    for (let i = 0; i < TERM_COUNT; i++) {
      const a0 = termAngleRad(i) - (DEG_PER_TERM / 2) * (Math.PI / 180);
      const a1 = termAngleRad(i) + (DEG_PER_TERM / 2) * (Math.PI / 180);
      const r0 = 118;
      const r1 = 178;
      const p00 = polar(CX, CY, r0, a0);
      const p01 = polar(CX, CY, r1, a0);
      const p11 = polar(CX, CY, r1, a1);
      const p10 = polar(CX, CY, r0, a1);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute(
        'd',
        `M ${p00.x} ${p00.y} L ${p01.x} ${p01.y} A ${r1} ${r1} 0 0 1 ${p11.x} ${p11.y} L ${p10.x} ${p10.y} A ${r0} ${r0} 0 0 0 ${p00.x} ${p00.y}`
      );
      path.setAttribute('class', 'sector-hit');
      path.dataset.index = String(i);
      path.addEventListener('click', () => selectIndex(i, true));
      els.sectors.appendChild(path);

      const lr = 172;
      const la = termAngleRad(i);
      const lp = polar(CX, CY, lr, la);
      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', lp.x);
      label.setAttribute('y', lp.y);
      label.setAttribute('text-anchor', 'middle');
      label.setAttribute('dominant-baseline', 'middle');
      label.setAttribute('class', 'term-label');
      label.dataset.index = String(i);
      label.textContent = SOLAR_TERMS[i].name;
      els.termLabels.appendChild(label);
    }
  }

  function indexToDialDeg(i) {
    return -i * DEG_PER_TERM;
  }

  function snapToTerm(deg) {
    const snapped = Math.round(deg / DEG_PER_TERM) * DEG_PER_TERM;
    let idx = Math.round(-snapped / DEG_PER_TERM) % TERM_COUNT;
    if (idx < 0) idx += TERM_COUNT;
    return { deg: snapped, index: idx };
  }

  function applyDialTransform(deg) {
    els.dial.setAttribute('transform', `rotate(${deg} ${CX} ${CY})`);
  }

  function selectIndex(i, animate) {
    state.index = ((i % TERM_COUNT) + TERM_COUNT) % TERM_COUNT;
    state.targetDialDeg = indexToDialDeg(state.index);
    if (!animate) {
      state.dialDeg = state.targetDialDeg;
      applyDialTransform(state.dialDeg);
    }
    updateInfoPanel();
    updateLabelHighlight();
    setSeasonParticles(SOLAR_TERMS[state.index].season);
    tweenPalette(SOLAR_TERMS[state.index].color);
    document.documentElement.style.setProperty('--term-tint', SOLAR_TERMS[state.index].color);
  }

  function updateLabelHighlight() {
    els.termLabels.querySelectorAll('.term-label').forEach((el) => {
      const i = +el.dataset.index;
      el.classList.toggle('active', i === state.index);
      el.classList.toggle('today-near', i === todayIndex);
    });
  }

  function updateInfoPanel() {
    const t = SOLAR_TERMS[state.index];
    els.termName.textContent = t.name;
    els.termDate.textContent = t.dateRange;
    els.poemText.textContent = t.poem.text;
    els.poemAuthor.textContent = '—— ' + t.poem.author;
    els.customText.textContent = t.custom;
    els.healthText.textContent = t.health;
    els.sealText.textContent = t.name;
    els.lngHint.textContent = '太阳黄经 ' + t.longitude + '°';
    els.houList.innerHTML = t.hou3.map((h) => '<li>三候 · ' + h + '</li>').join('');
    const nearName = SOLAR_TERMS[todayIndex].name;
    els.todayHint.textContent =
      state.index === todayIndex ? '今日近邻节气 · 已对齐' : '距今日最近：' + nearName + '（罗盘高亮）';
  }

  function animateDial() {
    const diff = state.targetDialDeg - state.dialDeg;
    if (Math.abs(diff) < 0.05) {
      state.dialDeg = state.targetDialDeg;
    } else {
      state.dialDeg += diff * 0.14;
    }
    applyDialTransform(state.dialDeg);
  }

  function pointerAngleFromEvent(e) {
    const rect = els.wrap.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    return (Math.atan2(y, x) * 180) / Math.PI + 90;
  }

  function setupDrag() {
    const onDown = (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      state.dragging = true;
      els.wrap.classList.add('dragging');
      state.lastPointerAngle = pointerAngleFromEvent(e);
      state.lastDialAtDrag = state.dialDeg;
      e.preventDefault();
    };
    const onMove = (e) => {
      if (!state.dragging) return;
      const a = pointerAngleFromEvent(e);
      let delta = a - state.lastPointerAngle;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      state.dialDeg = state.lastDialAtDrag + delta;
      state.targetDialDeg = state.dialDeg;
      applyDialTransform(state.dialDeg);
    };
    const onUp = () => {
      if (!state.dragging) return;
      state.dragging = false;
      els.wrap.classList.remove('dragging');
      const snap = snapToTerm(state.dialDeg);
      state.targetDialDeg = snap.deg;
      if (snap.index !== state.index) selectIndex(snap.index, true);
      else state.targetDialDeg = indexToDialDeg(state.index);
    };
    els.wrap.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    els.wrap.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -DEG_PER_TERM * 0.35 : DEG_PER_TERM * 0.35;
        state.targetDialDeg += delta;
        state.dialDeg = state.targetDialDeg;
        const snap = snapToTerm(state.dialDeg);
        selectIndex(snap.index, true);
      },
      { passive: false }
    );
    els.wrap.addEventListener('touchstart', (e) => onDown(e.touches[0]), { passive: false });
    els.wrap.addEventListener('touchmove', (e) => {
      onMove(e.touches[0]);
      e.preventDefault();
    }, { passive: false });
    els.wrap.addEventListener('touchend', onUp);
  }

  document.getElementById('btnPrev').addEventListener('click', () => selectIndex(state.index - 1, true));
  document.getElementById('btnNext').addEventListener('click', () => selectIndex(state.index + 1, true));

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function mixHex(a, b, t) {
    const A = hexToRgb(a);
    const B = hexToRgb(b);
    const r = Math.round(A.r + (B.r - A.r) * t);
    const g = Math.round(A.g + (B.g - A.g) * t);
    const bl = Math.round(A.b + (B.b - A.b) * t);
    return '#' + [r, g, bl].map((c) => c.toString(16).padStart(2, '0')).join('');
  }

  function tweenPalette(termColor) {
    state.targetPalette = {
      sky: mixHex('#f4efe6', termColor, 0.35),
      mountain: mixHex('#2c4354', termColor, 0.45),
      mist: mixHex('#f4efe6', termColor, 0.15),
    };
  }

  function stepPalette() {
    if (!state.targetPalette) return;
    const k = 0.04;
    state.palette.sky = mixHex(state.palette.sky, state.targetPalette.sky, k);
    state.palette.mountain = mixHex(state.palette.mountain, state.targetPalette.mountain, k);
    state.palette.mist = mixHex(state.palette.mist, state.targetPalette.mist, k);
  }

  const particles = [];
  let particleSeason = 'spring';

  function setSeasonParticles(season) {
    particleSeason = season;
    particles.length = 0;
    const n = season === 'summer' ? 90 : season === 'autumn' ? 70 : season === 'winter' ? 60 : 80;
    for (let i = 0; i < n; i++) particles.push(makeParticle(season));
  }

  function makeParticle(season) {
    const p = {
      x: Math.random() * W,
      y: Math.random() * H,
      vx: 0,
      vy: 0,
      life: Math.random(),
      size: 1 + Math.random() * 3,
      kind: 'dot',
    };
    if (season === 'spring') {
      p.kind = Math.random() < 0.35 ? 'rain' : 'petal';
      p.vx = 0.3 + Math.random() * 0.8;
      p.vy = p.kind === 'rain' ? 4 + Math.random() * 3 : 0.4 + Math.random() * 0.6;
      p.size = p.kind === 'petal' ? 2 + Math.random() * 3 : 0.6 + Math.random() * 0.8;
    } else if (season === 'summer') {
      p.kind = Math.random() < 0.4 ? 'firefly' : Math.random() < 0.5 ? 'ripple' : 'rain';
      p.vx = (Math.random() - 0.5) * 0.5;
      p.vy = p.kind === 'rain' ? 6 + Math.random() * 4 : (Math.random() - 0.5) * 0.3;
    } else if (season === 'autumn') {
      p.kind = Math.random() < 0.55 ? 'leaf' : 'goose';
      p.vx = -0.5 - Math.random() * 1.2;
      p.vy = 0.8 + Math.random() * 1.5;
      p.size = 3 + Math.random() * 4;
    } else {
      p.kind = Math.random() < 0.85 ? 'snow' : 'lamp';
      p.vx = -0.2 + Math.random() * 0.4;
      p.vy = 0.5 + Math.random() * 1.2;
      p.size = p.kind === 'snow' ? 1.5 + Math.random() * 2.5 : 8;
    }
    return p;
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    els.canvas.width = W * dpr;
    els.canvas.height = H * dpr;
    els.canvas.style.width = W + 'px';
    els.canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function drawInkMountains() {
    const layers = [
      { y: H * 0.55, amp: H * 0.08, freq: 0.003, alpha: 0.25 },
      { y: H * 0.62, amp: H * 0.1, freq: 0.0045, alpha: 0.35 },
      { y: H * 0.7, amp: H * 0.12, freq: 0.006, alpha: 0.5 },
    ];
    ctx.save();
    layers.forEach((layer, li) => {
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 8) {
        const y =
          layer.y +
          Math.sin(x * layer.freq + li) * layer.amp +
          Math.sin(x * layer.freq * 2.3) * layer.amp * 0.4;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = state.palette.mountain;
      ctx.globalAlpha = layer.alpha;
      ctx.fill();
    });
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = state.palette.mist;
    ctx.fillRect(0, H * 0.65, W, H * 0.35);

    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#2c4354';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(W * 0.15, H * 0.72);
    ctx.quadraticCurveTo(W * 0.22, H * 0.68, W * 0.35, H * 0.71);
    ctx.stroke();
    if (particleSeason === 'winter' || particleSeason === 'autumn') {
      ctx.beginPath();
      ctx.moveTo(W * 0.68, H * 0.74);
      ctx.lineTo(W * 0.72, H * 0.7);
      ctx.lineTo(W * 0.76, H * 0.74);
      ctx.closePath();
      ctx.fillStyle = '#2c4354';
      ctx.fill();
    } else if (particleSeason === 'spring') {
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(W * 0.78, H * 0.7, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#f5b7c8';
      ctx.fill();
    }
    ctx.restore();
  }

  function updateParticles() {
    particles.forEach((p, i) => {
      p.x += p.vx;
      p.y += p.vy;
      p.life += 0.003;
      if (p.kind === 'firefly') {
        p.alpha = 0.3 + Math.abs(Math.sin(p.life * 12)) * 0.7;
      }
      if (p.x > W + 20 || p.y > H + 20 || p.x < -30) {
        particles[i] = makeParticle(particleSeason);
        particles[i].y = p.y < 0 ? H * Math.random() * 0.3 : -10;
      }
    });
  }

  function drawParticles() {
    particles.forEach((p) => {
      ctx.save();
      if (p.kind === 'rain') {
        ctx.strokeStyle = 'rgba(90, 125, 140, 0.35)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - 2, p.y + 8);
        ctx.stroke();
      } else if (p.kind === 'petal') {
        ctx.fillStyle = 'rgba(245, 183, 200, 0.75)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size, p.size * 0.6, p.life * 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'firefly') {
        ctx.fillStyle = `rgba(180, 255, 160, ${p.alpha ?? 0.6})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'ripple') {
        ctx.strokeStyle = 'rgba(62, 142, 107, 0.25)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 6 + (p.life % 1) * 10, 3 + (p.life % 1) * 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'leaf') {
        ctx.fillStyle = 'rgba(205, 92, 60, 0.7)';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size, p.size * 0.5, p.life * 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'goose') {
        ctx.strokeStyle = 'rgba(44, 67, 84, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + 10, p.y - 3);
        ctx.lineTo(p.x + 18, p.y);
        ctx.stroke();
      } else if (p.kind === 'snow') {
        ctx.strokeStyle = 'rgba(244, 239, 230, 0.85)';
        ctx.lineWidth = 0.6;
        const s = p.size;
        ctx.beginPath();
        for (let a = 0; a < 6; a++) {
          const r = (a * Math.PI) / 3;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + Math.cos(r) * s, p.y + Math.sin(r) * s);
        }
        ctx.stroke();
      } else if (p.kind === 'lamp') {
        ctx.fillStyle = 'rgba(255, 200, 120, 0.55)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
    if (particleSeason === 'summer' && Math.random() < 0.002) {
      ctx.fillStyle = 'rgba(255, 255, 240, 0.08)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawInkFrame() {
    const grd = ctx.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, state.palette.sky);
    grd.addColorStop(1, state.palette.mist);
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    drawInkMountains();
    updateParticles();
    drawParticles();
  }

  function loop() {
    animateDial();
    stepPalette();
    drawInkFrame();
    requestAnimationFrame(loop);
  }

  function setupTourMode() {
    els.tourBtn.addEventListener('click', () => {
      state.tourOn = !state.tourOn;
      els.tourBtn.classList.toggle('active', state.tourOn);
      els.tourBtn.dataset.tour = state.tourOn ? 'on' : 'off';
      if (state.tourTimer) clearInterval(state.tourTimer);
      if (state.tourOn) {
        state.tourTimer = setInterval(() => {
          const next = (state.index + 1) % TERM_COUNT;
          selectIndex(next, true);
        }, 3800);
      }
    });
  }

  function setupHideUi() {
    els.hideBtn.addEventListener('click', () => {
      document.body.classList.toggle('ui-hidden');
      els.hideBtn.classList.toggle('active', document.body.classList.contains('ui-hidden'));
    });
  }

  buildCompass();
  setupDrag();
  setupTourMode();
  setupHideUi();
  resizeCanvas();
  window.addEventListener('resize', () => {
    resizeCanvas();
    setSeasonParticles(SOLAR_TERMS[state.index].season);
  });

  state.index = todayIndex;
  state.dialDeg = indexToDialDeg(todayIndex);
  state.targetDialDeg = state.dialDeg;
  applyDialTransform(state.dialDeg);
  selectIndex(todayIndex, false);
  loop();
})();