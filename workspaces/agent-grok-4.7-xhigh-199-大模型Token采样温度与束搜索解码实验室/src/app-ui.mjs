import { PRESETS, listPresets, getPresetById, getStepCandidates } from './presets.mjs';
import { canContinue, detectRepeatSpans, fullContext } from './engine.mjs';
import {
  decodePipeline,
  greedyPick,
  samplePick,
  pickByToken,
} from './decode-math.mjs';
import {
  drawBarStage,
  drawNucleusStage,
  drawWheel,
  hitTestCanvas,
  formatHover,
  angleForRoll,
  wheelSectors,
} from './pipeline-viz.mjs';
import {
  STRATEGY_DEFS,
  rolloutAllStrategies,
  markedRepeatHtml,
} from './strategies.mjs';
import {
  createBeamTree,
  expandBeamTree,
  expandBeamToEnd,
  rerankBeamTree,
  compareBeamAndGreedy,
  pathToRoot,
} from './beam-search.mjs';
import { renderBeamSvg } from './beam-viz.mjs';

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function confidenceClass(p) {
  if (p >= 0.45) return 'hot';
  if (p >= 0.18) return 'mid';
  return 'cold';
}

export function initApp() {
  const state = {
    preset: getPresetById('cn-scifi'),
    tokens: [],
    picks: [],
    autoTimer: null,
    spinning: false,
    pointerAngle: -Math.PI / 2,
    lastPick: null,
    beamTree: null,
    beamView: { x: 0, y: 0, zoom: 1 },
    dragging: false,
    dragStart: null,
    strategySeed: 19,
    strategies: [],
    pipeline: null,
    candidates: [],
  };

  const els = {
    presetSelect: document.getElementById('preset-select'),
    output: document.getElementById('output-strip'),
    metrics: document.getElementById('pipeline-metrics'),
    candidateStrip: document.getElementById('candidate-strip'),
    strategyGrid: document.getElementById('strategy-grid'),
    beamSvg: document.getElementById('beam-svg'),
    beamWrap: document.getElementById('beam-wrap'),
    beamMetrics: document.getElementById('beam-metrics'),
    beamInspector: document.getElementById('beam-inspector'),
    tooltip: document.getElementById('tooltip'),
    temp: document.getElementById('temperature'),
    topK: document.getElementById('top-k'),
    topP: document.getElementById('top-p'),
    rep: document.getElementById('repetition-penalty'),
    beamW: document.getElementById('beam-width'),
    lenPen: document.getElementById('length-penalty'),
    canvases: {
      raw: document.getElementById('canvas-raw'),
      temp: document.getElementById('canvas-temp'),
      nucleus: document.getElementById('canvas-nucleus'),
      rep: document.getElementById('canvas-rep'),
      wheel: document.getElementById('canvas-wheel'),
    },
  };

  const valLabels = {
    temperature: document.getElementById('val-temperature'),
    topK: document.getElementById('val-top-k'),
    topP: document.getElementById('val-top-p'),
    repetition: document.getElementById('val-repetition-penalty'),
    beam: document.getElementById('val-beam-width'),
    length: document.getElementById('val-length-penalty'),
  };

  function decodeParams() {
    return {
      temperature: Number(els.temp.value),
      topK: Number(els.topK.value),
      topP: Number(els.topP.value),
      repetitionPenalty: Number(els.rep.value),
      historyTokens: state.tokens,
    };
  }

  function refreshLabels() {
    valLabels.temperature.textContent = Number(els.temp.value).toFixed(2);
    valLabels.topK.textContent = String(els.topK.value);
    valLabels.topP.textContent = Number(els.topP.value).toFixed(2);
    valLabels.repetition.textContent = Number(els.rep.value).toFixed(2);
    valLabels.beam.textContent = String(els.beamW.value);
    valLabels.length.textContent = Number(els.lenPen.value).toFixed(2);
  }

  function currentPipeline() {
    state.candidates = getStepCandidates(state.preset, state.tokens);
    state.pipeline = decodePipeline(state.candidates, decodeParams());
    return state.pipeline;
  }

  function fillPresetSelect(lang) {
    const list = lang ? listPresets(lang) : PRESETS;
    els.presetSelect.innerHTML = list
      .map((p) => `<option value="${p.id}">${p.lang === 'zh' ? '中文' : 'EN'} · ${p.title}</option>`)
      .join('');
    if (![...els.presetSelect.options].some((o) => o.value === state.preset.id)) {
      state.preset = list[0];
    }
    els.presetSelect.value = state.preset.id;
  }

  function renderOutput() {
    const chips = [
      `<span class="out-prompt">${escapeHtml(state.preset.prompt)}</span>`,
      ...state.picks.map((p) => {
        const title = `${p.token}  p=${(p.prob * 100).toFixed(2)}%  log=${p.logProb.toFixed(3)}`;
        return `<span class="out-token ${confidenceClass(p.prob)}" title="${escapeHtml(title)}">${escapeHtml(p.token)}</span>`;
      }),
    ];
    els.output.innerHTML = chips.join('');
  }

  function renderCandidates() {
    const pipe = state.pipeline;
    const ranked = state.candidates
      .map((c, i) => ({ ...c, i, p: pipe.finalProbs[i] }))
      .sort((a, b) => b.p - a.p);
    els.candidateStrip.innerHTML = ranked
      .map((row) => {
        const cls = [
          'cand-chip',
          pipe.nucleusMask[row.i] ? 'kept' : 'dropped',
          pipe.historyMask[row.i] ? 'seen' : '',
        ].join(' ');
        return `<button type="button" class="${cls}" data-token="${escapeHtml(row.token)}" title="强制选定 ${escapeHtml(row.token)} · ${(row.p * 100).toFixed(2)}%">${escapeHtml(row.token)} ${(row.p * 100).toFixed(1)}%</button>`;
      })
      .join('');
  }

  function renderPipeline() {
    const pipe = currentPipeline();
    const highlightIndex = state.lastPick
      ? state.candidates.findIndex((c) => c.token === state.lastPick.token)
      : -1;
    drawBarStage(els.canvases.raw, state.candidates, pipe.rawLogits, {
      signed: true,
      color: '#5aa7ff',
      highlightIndex,
    });
    drawBarStage(els.canvases.temp, state.candidates, pipe.tempProbs, {
      color: '#3ad4c5',
      highlightIndex,
    });
    drawNucleusStage(els.canvases.nucleus, state.candidates, pipe.tempProbs, pipe.nucleusMask);
    drawBarStage(els.canvases.rep, state.candidates, pipe.finalProbs, {
      color: '#e8b84a',
      historyMask: pipe.historyMask,
      mask: pipe.nucleusMask,
      highlightIndex,
    });
    drawWheel(els.canvases.wheel, state.candidates, pipe.finalProbs, {
      pointerAngle: state.pointerAngle,
      highlightIndex,
    });
    els.metrics.textContent =
      `H = ${pipe.entropy.toFixed(3)} bit · PPL = ${pipe.perplexity.toFixed(2)} · ` +
      `核池保留 ${pipe.keptCount} 词元 · 截断前质量 ${(pipe.nucleusMass * 100).toFixed(1)}% · ` +
      `终态 H = ${pipe.finalEntropy.toFixed(3)} bit`;
    document.getElementById('note-raw').textContent =
      `max logit ${Math.max(...pipe.rawLogits).toFixed(2)}`;
    document.getElementById('note-temp').textContent =
      `T=${pipe.temperature.toFixed(2)}  H=${pipe.entropy.toFixed(2)}`;
    document.getElementById('note-nucleus').textContent =
      `K=${pipe.topK}  P=${pipe.topP.toFixed(2)}  keep=${pipe.keptCount}`;
    document.getElementById('note-rep').textContent =
      `penalty=${pipe.repetitionPenalty.toFixed(2)}  seen=${pipe.historyMask.filter(Boolean).length}`;
    document.getElementById('note-wheel').textContent = state.lastPick
      ? `落点 ${state.lastPick.token}  ${(state.lastPick.prob * 100).toFixed(1)}%`
      : '等待采样';
    renderCandidates();
  }

  function renderStrategies() {
    state.strategies = rolloutAllStrategies(state.preset, {
      maxSteps: state.preset.steps.length,
      seed: state.strategySeed,
    });
    els.strategyGrid.innerHTML = state.strategies
      .map((card, idx) => {
        const def = STRATEGY_DEFS[idx];
        const marked = markedRepeatHtml(card.tokens, card.repeats);
        const seq = marked
          .map((m) => (m.loop ? `<span class="loop">${escapeHtml(m.token)}</span>` : escapeHtml(m.token)))
          .join('');
        const maxH = Math.max(...card.entropies, 0.001);
        const bars = card.entropies
          .map((h) => `<i style="height:${Math.max(8, (h / maxH) * 100)}%"></i>`)
          .join('');
        return `<article class="strategy-card" data-strategy="${def.id}">
          <h3>${escapeHtml(def.label)}${card.duplicateCount ? `<span class="badge-dup">重复 ${card.duplicateCount}</span>` : ''}</h3>
          <div class="seq"><span class="out-prompt">${escapeHtml(state.preset.prompt)}</span>${seq}</div>
          <div class="entropy-bars" title="每步信息熵">${bars}</div>
          <div class="meta">Σ log p = ${card.sumLog.toFixed(2)} · 均熵 ${card.meanEntropy.toFixed(2)} · ${escapeHtml(def.blurb)}</div>
          <button type="button" class="btn" data-resample-strategy="${def.id}">重新抽样</button>
        </article>`;
      })
      .join('');
  }

  function renderBeam() {
    if (!state.beamTree) {
      state.beamTree = createBeamTree(
        state.preset,
        Number(els.beamW.value),
        Number(els.lenPen.value),
        2,
      );
    }
    renderBeamSvg(els.beamSvg, state.beamTree, state.beamView);
    const cmp = compareBeamAndGreedy(state.beamTree);
    const winner = cmp.winner;
    els.beamMetrics.textContent =
      `束宽 ${state.beamTree.beamWidth} · α=${state.beamTree.lengthPenalty.toFixed(2)} · ` +
      `已展开 ${state.beamTree.layers.length - 1} 层 · ` +
      `胜出 score=${(winner?.score ?? 0).toFixed(3)} · 贪婪 score=${cmp.greedyScore.toFixed(3)} · ` +
      `Δ=${cmp.delta.toFixed(3)}`;
    renderInspector(state.beamTree.selectedId);
  }

  function renderInspector(nodeId) {
    const tree = state.beamTree;
    const node = tree.nodes.get(nodeId);
    if (!node) return;
    const cmp = compareBeamAndGreedy(tree);
    const path = pathToRoot(tree, node.id).map((n) => n.stepToken).join('');
    const ranks = (node.rankDetails || [])
      .map((r, i) => `<li>#${i + 1} ${escapeHtml(r.token)}  p=${(r.prob * 100).toFixed(2)}%</li>`)
      .join('');
    els.beamInspector.innerHTML = `
      <h3>节点检视</h3>
      <p><strong>${escapeHtml(node.depth === 0 ? state.preset.prompt : node.stepToken)}</strong>
      ${node.pruned ? ' · 已剪枝' : ' · 存活束'}</p>
      <p>路径：${escapeHtml(state.preset.prompt + (node.depth ? path.replace(state.preset.prompt, '') : ''))}</p>
      <p>累计对数概率 ${node.logProb.toFixed(3)} · 长度 ${node.length} · 综合得分 ${node.score.toFixed(3)}</p>
      <p>束搜索胜出：${escapeHtml(cmp.winner ? state.preset.prompt + cmp.winner.tokens.join('') : '—')}</p>
      <p>贪婪路径：${escapeHtml(state.preset.prompt + cmp.greedy.tokens.join(''))}</p>
      <p>得分差距（束 − 贪婪）= ${cmp.delta.toFixed(3)}</p>
      <h3>该步候选竞争排名</h3>
      <ol>${ranks || '<li>根节点无候选竞争</li>'}</ol>
    `;
  }

  function rebuildBeam() {
    state.beamTree = createBeamTree(
      state.preset,
      Number(els.beamW.value),
      Number(els.lenPen.value),
      2,
    );
    state.beamView = { x: 0, y: 0, zoom: 1 };
    renderBeam();
  }

  function renderAll() {
    refreshLabels();
    renderOutput();
    renderPipeline();
    renderStrategies();
    renderBeam();
  }

  function stopAuto() {
    if (state.autoTimer) {
      clearInterval(state.autoTimer);
      state.autoTimer = null;
    }
    document.getElementById('btn-auto').setAttribute('aria-pressed', 'false');
    document.getElementById('btn-auto').textContent = '自动播放';
  }

  function commitPick(pick) {
    state.tokens.push(pick.token);
    state.picks.push(pick);
    state.lastPick = pick;
    renderOutput();
    renderPipeline();
  }

  function animateWheel(pick, done) {
    const pipe = state.pipeline;
    const sectors = wheelSectors(pipe.finalProbs);
    const target = angleForRoll(pick.roll ?? 0, sectors);
    const start = state.pointerAngle;
    const turns = Math.PI * 2 * 4;
    let delta = target - start;
    while (delta < turns) delta += Math.PI * 2;
    const t0 = performance.now();
    const dur = 1100;
    state.spinning = true;
    function frame(now) {
      const t = Math.min(1, (now - t0) / dur);
      state.pointerAngle = start + delta * easeOutCubic(t);
      drawWheel(els.canvases.wheel, state.candidates, pipe.finalProbs, {
        pointerAngle: state.pointerAngle,
        highlightIndex: pick.index,
      });
      if (t < 1) requestAnimationFrame(frame);
      else {
        state.spinning = false;
        state.pointerAngle = target;
        done();
      }
    }
    requestAnimationFrame(frame);
  }

  function stepDecode(forcedToken) {
    if (state.spinning) return;
    if (!canContinue(state.preset, state.tokens) && state.tokens.length >= state.preset.steps.length) {
      stopAuto();
      return;
    }
    const pipe = currentPipeline();
    let pick;
    if (forcedToken) {
      pick = pickByToken(state.candidates, pipe, forcedToken);
      if (!pick) return;
      pick.roll = pipe.finalProbs.slice(0, pick.index).reduce((a, b) => a + b, 0) + pipe.finalProbs[pick.index] * 0.5;
    } else {
      pick = samplePick(state.candidates, pipe, Math.random);
    }
    animateWheel(pick, () => commitPick(pick));
  }

  function undoStep() {
    if (!state.tokens.length || state.spinning) return;
    state.tokens.pop();
    state.picks.pop();
    state.lastPick = state.picks[state.picks.length - 1] || null;
    renderOutput();
    renderPipeline();
  }

  function resampleLast() {
    if (state.spinning) return;
    if (state.tokens.length) undoStep();
    stepDecode();
  }

  function resetSequence() {
    stopAuto();
    state.tokens = [];
    state.picks = [];
    state.lastPick = null;
    state.pointerAngle = -Math.PI / 2;
    renderAll();
  }

  function setPreset(id) {
    state.preset = getPresetById(id);
    els.presetSelect.value = id;
    rebuildBeam();
    resetSequence();
  }

  fillPresetSelect();
  rebuildBeam();
  renderAll();

  els.presetSelect.addEventListener('change', () => setPreset(els.presetSelect.value));
  document.getElementById('btn-lang-zh').addEventListener('click', () => {
    fillPresetSelect('zh');
    setPreset(els.presetSelect.value);
  });
  document.getElementById('btn-lang-en').addEventListener('click', () => {
    fillPresetSelect('en');
    setPreset(els.presetSelect.value);
  });
  document.getElementById('btn-reset').addEventListener('click', resetSequence);
  document.getElementById('btn-step').addEventListener('click', () => stepDecode());
  document.getElementById('btn-undo').addEventListener('click', undoStep);
  document.getElementById('btn-resample').addEventListener('click', resampleLast);
  document.getElementById('btn-auto').addEventListener('click', () => {
    if (state.autoTimer) {
      stopAuto();
      return;
    }
    document.getElementById('btn-auto').setAttribute('aria-pressed', 'true');
    document.getElementById('btn-auto').textContent = '停止播放';
    stepDecode();
    state.autoTimer = setInterval(() => {
      if (state.spinning) return;
      if (state.tokens.length >= state.preset.steps.length) {
        stopAuto();
        return;
      }
      stepDecode();
    }, 1400);
  });

  ['temperature', 'top-k', 'top-p', 'repetition-penalty'].forEach((id) => {
    document.getElementById(id).addEventListener('input', () => {
      refreshLabels();
      renderPipeline();
    });
  });
  els.beamW.addEventListener('input', () => {
    refreshLabels();
    rebuildBeam();
  });
  els.lenPen.addEventListener('input', () => {
    refreshLabels();
    if (state.beamTree) {
      state.beamTree.lengthPenalty = Number(els.lenPen.value);
      rerankBeamTree(state.beamTree);
      renderBeam();
    }
  });
  document.getElementById('btn-beam-step').addEventListener('click', () => {
    expandBeamTree(state.beamTree);
    renderBeam();
  });
  document.getElementById('btn-beam-auto').addEventListener('click', () => {
    expandBeamToEnd(state.beamTree);
    renderBeam();
  });
  document.getElementById('btn-beam-rerank').addEventListener('click', () => {
    state.beamTree.lengthPenalty = Number(els.lenPen.value);
    rerankBeamTree(state.beamTree);
    renderBeam();
  });

  els.candidateStrip.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-token]');
    if (!btn) return;
    stepDecode(btn.getAttribute('data-token'));
  });

  els.strategyGrid.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-resample-strategy]');
    if (!btn) return;
    state.strategySeed = (state.strategySeed + 31) % 100000;
    renderStrategies();
  });

  els.beamSvg.addEventListener('click', (ev) => {
    const g = ev.target.closest('[data-node-id]');
    if (!g) return;
    state.beamTree.selectedId = g.getAttribute('data-node-id');
    renderBeam();
  });

  els.beamWrap.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const factor = ev.deltaY > 0 ? 0.92 : 1.08;
    state.beamView.zoom = Math.min(2.4, Math.max(0.45, state.beamView.zoom * factor));
    renderBeamSvg(els.beamSvg, state.beamTree, state.beamView);
  }, { passive: false });

  els.beamWrap.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('[data-node-id]')) return;
    state.dragging = true;
    state.dragStart = { x: ev.clientX, y: ev.clientY, vx: state.beamView.x, vy: state.beamView.y };
    els.beamWrap.setPointerCapture(ev.pointerId);
  });
  els.beamWrap.addEventListener('pointermove', (ev) => {
    if (!state.dragging) return;
    state.beamView.x = state.dragStart.vx + (ev.clientX - state.dragStart.x);
    state.beamView.y = state.dragStart.vy + (ev.clientY - state.dragStart.y);
    renderBeamSvg(els.beamSvg, state.beamTree, state.beamView);
  });
  els.beamWrap.addEventListener('pointerup', () => {
    state.dragging = false;
  });

  const stageOf = {
    'canvas-raw': 'raw',
    'canvas-temp': 'temp',
    'canvas-nucleus': 'nucleus',
    'canvas-rep': 'rep',
    'canvas-wheel': 'wheel',
  };
  Object.values(els.canvases).forEach((canvas) => {
    canvas.addEventListener('mousemove', (ev) => {
      const hit = hitTestCanvas(canvas, ev.clientX, ev.clientY);
      if (!hit) {
        els.tooltip.style.display = 'none';
        return;
      }
      els.tooltip.style.display = 'block';
      els.tooltip.style.left = `${ev.clientX + 12}px`;
      els.tooltip.style.top = `${ev.clientY + 12}px`;
      els.tooltip.textContent = formatHover(state.candidates, state.pipeline, hit, stageOf[canvas.id]);
    });
    canvas.addEventListener('mouseleave', () => {
      els.tooltip.style.display = 'none';
    });
    canvas.addEventListener('click', (ev) => {
      const hit = hitTestCanvas(canvas, ev.clientX, ev.clientY);
      if (hit) stepDecode(hit.token);
    });
  });

  window.addEventListener('resize', () => renderPipeline());

  window.LLMDecodeLab = {
    ready: true,
    getState() {
      return {
        presetId: state.preset.id,
        prompt: state.preset.prompt,
        tokens: state.tokens.slice(),
        text: fullContext(state.preset.prompt, state.tokens),
        params: { ...decodeParams(), historyTokens: state.tokens.slice() },
        spinning: state.spinning,
        beamWidth: Number(els.beamW.value),
        lengthPenalty: Number(els.lenPen.value),
      };
    },
    setPreset,
    reset: resetSequence,
    step: () => stepDecode(),
    undo: undoStep,
    resample: resampleLast,
    forceToken: (token) => stepDecode(token),
    setParams( partial ) {
      if (partial.temperature != null) els.temp.value = String(partial.temperature);
      if (partial.topK != null) els.topK.value = String(partial.topK);
      if (partial.topP != null) els.topP.value = String(partial.topP);
      if (partial.repetitionPenalty != null) els.rep.value = String(partial.repetitionPenalty);
      refreshLabels();
      renderPipeline();
    },
    inspectPipeline() {
      currentPipeline();
      return {
        candidates: state.candidates,
        pipeline: state.pipeline,
      };
    },
    inspectStrategies() {
      return state.strategies;
    },
    inspectBeam() {
      return {
        layers: state.beamTree.layers.length,
        winnerId: state.beamTree.winnerId,
        compare: compareBeamAndGreedy(state.beamTree),
      };
    },
    expandBeam() {
      expandBeamTree(state.beamTree);
      renderBeam();
    },
    rerankBeam() {
      rerankBeamTree(state.beamTree);
      renderBeam();
    },
    detectRepeatSpans,
    greedyPick,
  };
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
