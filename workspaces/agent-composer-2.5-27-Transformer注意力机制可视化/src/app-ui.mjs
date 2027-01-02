const PIPELINE_STEPS = [
  { id: 'tok', title: 'Tokenization', math: '文本 → Token 序列' },
  { id: 'emb', title: 'Embedding', math: '查表 + 位置编码' },
  { id: 'qkv', title: 'Q / K / V', math: '线性投影 W_Q, W_K, W_V' },
  { id: 'dot', title: 'Scaled Dot-Product', math: 'QK^T / √d_k' },
  { id: 'soft', title: 'Softmax', math: '行归一化注意力权重' },
  { id: 'out', title: 'Weighted Sum', math: '输出 = Σ α_ij V_j' },
];

function computeWeights(headLogits, headId, temperature, causal) {
  const heads = ['coref', 'syntax', 'local', 'global'];
  if (headId === 'merge') {
    const mats = heads.map((h) => maskedSoftmaxRows(headLogits[h], temperature, causal));
    return mergeHeads(mats, [0.35, 0.25, 0.2, 0.2]);
  }
  return maskedSoftmaxRows(headLogits[headId], temperature, causal);
}

function stateFromPreset(preset) {
  return {
    tokens: preset.tokens.slice(),
    text: preset.text,
    headLogits: preset.headLogits,
    presetId: preset.id,
    headId: 'coref',
    temperature: 1,
    causal: false,
    queryIdx: null,
    heatFocus: null,
    stepId: 'soft',
  };
}

export function initApp() {
  let state = stateFromPreset(PRESETS[0]);

  const el = {
    presets: document.getElementById('preset-buttons'),
    input: document.getElementById('sentence-input'),
    heads: document.getElementById('head-controls'),
    causal: document.getElementById('causal-mask'),
    temp: document.getElementById('temperature'),
    tempVal: document.getElementById('temp-value'),
    tokens: document.getElementById('token-row'),
    svg: document.getElementById('arc-svg'),
    heatmap: document.getElementById('heatmap'),
    heatLabels: document.getElementById('heatmap-labels'),
    pipeline: document.getElementById('pipeline'),
    legend: document.getElementById('head-legend'),
    theme: document.getElementById('theme-toggle'),
    arcWrap: document.querySelector('.arc-wrap'),
  };

  function weights() {
    return computeWeights(state.headLogits, state.headId, state.temperature, state.causal);
  }

  function renderPresets() {
    el.presets.innerHTML = '';
    PRESETS.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (state.presetId === p.id ? ' active' : '');
      b.textContent = p.label;
      b.addEventListener('click', () => {
        state = stateFromPreset(p);
        el.input.value = state.text;
        renderAll();
      });
      el.presets.appendChild(b);
    });
  }

  function renderHeads() {
    el.heads.innerHTML = '';
    HEADS.forEach((h) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (state.headId === h.id ? ' active' : '');
      b.innerHTML = `<span class="head-dot" style="background:${h.color}"></span>${h.label}`;
      b.addEventListener('click', () => {
        state.headId = h.id;
        renderAll();
      });
      el.heads.appendChild(b);
    });
    const cur = HEADS.find((h) => h.id === state.headId);
    el.legend.textContent = cur
      ? `当前：${cur.label} · 弧线粗细/透明度 = Softmax 权重 · 悬停 Query 词联动矩阵行`
      : '';
  }

  function renderPipeline() {
    el.pipeline.innerHTML = '';
    PIPELINE_STEPS.forEach((s) => {
      const d = document.createElement('div');
      d.className = 'step' + (state.stepId === s.id ? ' active' : '');
      d.innerHTML = `<strong>${s.title}</strong><div class="math">${s.math}</div>`;
      d.addEventListener('click', () => {
        state.stepId = s.id;
        renderPipeline();
        highlightStepRegions();
      });
      el.pipeline.appendChild(d);
    });
  }

  function highlightStepRegions() {
    el.tokens.classList.toggle('step-tok', state.stepId === 'tok');
    el.heatmap.parentElement.classList.toggle('step-soft', state.stepId === 'soft');
  }

  function renderTokens() {
    const W = weights();
    const qi = state.queryIdx;
    el.tokens.innerHTML = '';
    state.tokens.forEach((tok, i) => {
      const span = document.createElement('button');
      span.type = 'button';
      span.className = 'token';
      if (qi === i) span.classList.add('active');
      if (state.heatFocus && state.heatFocus.j === i) span.classList.add('key-highlight');
      const pct =
        qi !== null && W[qi] ? formatPct(W[qi][i]) : qi === i ? 'Query' : '';
      span.innerHTML = `<span>${tok}</span><span class="pct">${pct}</span>`;
      span.addEventListener('mouseenter', () => {
        state.queryIdx = i;
        renderTokens();
        drawArcs();
        renderHeatmap();
      });
      span.addEventListener('focus', () => {
        state.queryIdx = i;
        renderTokens();
        drawArcs();
        renderHeatmap();
      });
      span.addEventListener('click', () => {
        state.queryIdx = i;
        renderAll();
      });
      el.tokens.appendChild(span);
    });
    requestAnimationFrame(drawArcs);
  }

  function tokenCenters() {
    const rect = el.arcWrap.getBoundingClientRect();
    const nodes = [...el.tokens.querySelectorAll('.token')];
    return nodes.map((n) => {
      const r = n.getBoundingClientRect();
      return {
        x: r.left + r.width / 2 - rect.left,
        y: r.top + r.height / 2 - rect.top,
      };
    });
  }

  function drawArcs() {
    const W = weights();
    const qi = state.queryIdx;
    const centers = tokenCenters();
    const head = HEADS.find((h) => h.id === state.headId) || HEADS[0];
    const svg = el.svg;
    const wrap = el.arcWrap.getBoundingClientRect();
    svg.setAttribute('width', wrap.width);
    svg.setAttribute('height', wrap.height);
    svg.innerHTML = '';
    if (qi === null || !centers.length) return;

    const row = W[qi] || [];
    const maxW = Math.max(...row, 1e-6);
    const pairs = row
      .map((w, j) => ({ w, j }))
      .filter((x) => x.j !== qi && x.w > 0.02)
      .sort((a, b) => a.w - b.w);

    pairs.forEach(({ w, j }) => {
      const c1 = centers[qi];
      const c2 = centers[j];
      if (!c1 || !c2) return;
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      const t = w / maxW;
      path.setAttribute('d', bezierArc(c1.x, c1.y, c2.x, c2.y, 0.55));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', head.color);
      path.setAttribute('stroke-width', String(1.5 + t * 10));
      path.setAttribute('stroke-opacity', String(0.15 + t * 0.85));
      path.setAttribute('stroke-linecap', 'round');
      svg.appendChild(path);
    });
  }

  function renderHeatmap() {
    const W = weights();
    const n = state.tokens.length;
    const flat = W.flat();
    const maxW = Math.max(...flat, 1e-9);

    el.heatLabels.style.gridTemplateColumns = `repeat(${n}, minmax(28px, 1fr))`;
    el.heatLabels.innerHTML = state.tokens.map((t) => `<span title="${t}">${t}</span>`).join('');

    el.heatmap.style.gridTemplateColumns = `repeat(${n}, minmax(28px, 1fr))`;
    el.heatmap.innerHTML = '';

    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const cell = document.createElement('div');
        cell.className = 'heat-cell';
        const masked = state.causal && j > i;
        if (masked) {
          cell.classList.add('masked');
          cell.textContent = '0%';
          cell.title = `Query: ${state.tokens[i]} · Key: ${state.tokens[j]} (因果遮蔽 −∞ → 0%)`;
        } else {
          const w = W[i][j];
          cell.style.background = heatColor(w, maxW);
          cell.style.color = heatTextColor(w, maxW);
          cell.textContent = formatPct(w);
          cell.title = `(${i}, ${j}) ${state.tokens[i]} → ${state.tokens[j]}: ${formatPct(w)}`;
        }
        if (state.heatFocus && state.heatFocus.i === i) cell.classList.add('hl-row');
        if (state.heatFocus && state.heatFocus.j === j) cell.classList.add('hl-col');
        if (state.queryIdx === i) cell.classList.add('hl-row');

        cell.addEventListener('mouseenter', () => {
          state.heatFocus = { i, j };
          state.queryIdx = i;
          renderTokens();
          drawArcs();
          renderHeatmap();
        });
        cell.addEventListener('mouseleave', () => {
          state.heatFocus = null;
          renderHeatmap();
        });
        el.heatmap.appendChild(cell);
      }
    }
  }

  function applyCustomSentence(text) {
    const tokens = tokenize(text);
    if (!tokens.length) return;
    state.tokens = tokens;
    state.text = text;
    state.presetId = null;
    state.headLogits = genericHeadLogits(tokens);
    state.queryIdx = Math.min(2, tokens.length - 1);
    renderAll();
  }

  function renderAll() {
    renderPresets();
    renderHeads();
    renderPipeline();
    renderTokens();
    renderHeatmap();
    highlightStepRegions();
  }

  el.input.value = state.text;
  el.input.addEventListener('change', () => applyCustomSentence(el.input.value));
  el.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') applyCustomSentence(el.input.value);
  });

  el.causal.addEventListener('change', () => {
    state.causal = el.causal.checked;
    renderAll();
  });

  el.temp.addEventListener('input', () => {
    state.temperature = parseFloat(el.temp.value);
    el.tempVal.textContent = state.temperature.toFixed(2);
    renderAll();
  });

  el.theme.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
  });

  window.addEventListener('resize', () => drawArcs());
  state.queryIdx = state.tokens.indexOf('it');
  if (state.queryIdx < 0) state.queryIdx = state.tokens.indexOf('他');
  if (state.queryIdx < 0) state.queryIdx = 0;

  renderAll();
}