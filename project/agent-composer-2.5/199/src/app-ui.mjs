import { PRESETS, listPresets, getPresetById, getStepCandidates } from './presets.mjs';
import { canContinue, detectRepeatSpans } from './engine.mjs';
import {
  decodePipeline,
  greedyPick,
  samplePick,
} from './decode-math.mjs';
import {
  setupCanvasDpi,
  drawBarStage,
  drawNucleusStage,
  drawWheel,
  pickTop,
} from './pipeline-viz.mjs';
import { STRATEGY_DEFS, rolloutStrategy, repeatTokenCount } from './strategies.mjs';
import {
  createBeamTree,
  expandBeamTree,
  rerankBeamTree,
  greedyPathScore,
} from './beam-search.mjs';
import { renderBeamSvg } from './beam-viz.mjs';

export function initApp() {
  const state = {
    preset: getPresetById('cn-scifi'),
    tokens: [],
    undoStack: [],
    autoTimer: null,
    wheelAnim: null,
    pointerAngle: 0,
    lastPickIndex: -1,
    beamTree: null,
    beamPan: { x: 0, y: 0 },
    beamZoom: 1,
    rng: Math.random,
    lastPipeline: null,
    lastCandidates: [],
  };

  const els = {
    presetSelect: document.getElementById('preset-select'),
    output: document.getElementById('output-strip'),
    metrics: document.getElementById('pipeline-metrics'),
    candidateStrip: document.getElementById('candidate-strip'),
    strategyGrid: document.getElementById('strategy-grid'),
    beamSvg: document.getElementById('beam-svg'),
    beamMetrics: document.getElementById('beam-metrics'),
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
    'top-k': document.getElementById('val-top-k'),
    'top-p': document.getElementById('val-top-p'),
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
    };
  }

  function fillPresetSelect() {
    els.presetSelect.innerHTML = '';
  for (const p of PRESETS) {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = `${p.lang === 'zh' ? '中' : 'EN'} · ${p.title}`;
      if (p.id === state.preset.id) o.selected = true;
      els.presetSelect.appendChild(o);
    }
  }

  function confColor(p) {
    if (p > 0.35) return 'rgba(61,214,198,0.25)';
    if (p > 0.12) return 'rgba(240,180,41,0.22)';
    return 'rgba(255,107,122,0.22)';
  }

  function renderOutput(extraMeta) {
    els.output.innerHTML = '';
    const promptSpan = document.createElement('span');
    promptSpan.className = 'out-prompt';
    promptSpan.textContent = state.preset.prompt;
    els.output.appendChild(promptSpan);
    state.tokens.forEach((t, i) => {
      const meta = extraMeta?.[i];
      const span = document.createElement('span');
      span.className = 'out-token';
      span.textContent = t.token;
      if (meta?.prob != null) {
        span.style.background = confColor(meta.prob);
        span.title = `p=${(meta.prob * 100).toFixed(2)}% · step ${i + 1}`;
      }
      els.output.appendChild(span);
    });
    const spans = detectRepeatSpans(state.tokens.map((t) => t.token));
    if (spans.length) {
      // highlight repeats via title on involved tokens
      spans.forEach((sp) => {
        for (let i = sp.start; i < sp.end; i++) {
          const el = els.output.children[i + 1];
          if (el) el.style.outline = '1px solid rgba(255,107,122,0.55)';
        }
      });
    }
  }

  function currentPipeline() {
    const cands = getStepCandidates(state.preset, state.tokens.map((t) => t.token));
    const pipe = decodePipeline(cands, {
      ...decodeParams(),
      historyTokens: state.tokens.map((t) => t.token),
    });
    state.lastPipeline = pipe;
    state.lastCandidates = cands;
    return { cands, pipe };
  }

  function renderPipeline() {
    const { cands, pipe } = currentPipeline();
    const ctxRaw = setupCanvasDpi(els.canvases.raw).ctx;
    const ctxTemp = setupCanvasDpi(els.canvases.temp).ctx;
    const ctxNuc = setupCanvasDpi(els.canvases.nucleus).ctx;
    const ctxRep = setupCanvasDpi(els.canvases.rep).ctx;
    const ctxWheel = setupCanvasDpi(els.canvases.wheel).ctx;

    drawBarStage(ctxRaw, cands, pipe.rawLogits, {
      dpr: Number(els.canvases.raw.dataset.dpr),
      color: 'rgba(140,160,190,0.9)',
    });
    drawBarStage(ctxTemp, cands, pipe.tempProbs, {
      dpr: Number(els.canvases.temp.dataset.dpr),
      color: 'rgba(61,214,198,0.85)',
    });
    drawNucleusStage(ctxNuc, cands, pipe.finalProbs, pipe.nucleusMask, pipe.nucleusMass);
    const repMarked = cands.map((c, i) =>
      state.tokens.some((t) => t.token === c.token)
        ? pipe.penalizedLogits[i]
        : pipe.rawLogits[i],
    );
    drawBarStage(ctxRep, cands, repMarked, {
      dpr: Number(els.canvases.rep.dataset.dpr),
      muted: (i) => !state.tokens.some((t) => t.token === cands[i].token),
      color: 'rgba(240,180,41,0.8)',
    });
    drawWheel(
      ctxWheel,
      cands,
      pipe.finalProbs,
      state.pointerAngle,
      state.lastPickIndex,
    );

    els.metrics.textContent = `H = ${pipe.entropy.toFixed(3)} bit · PPL = ${pipe.perplexity.toFixed(2)} · 核池保留 ${pipe.keptCount} 词元 · 质量≈${(pipe.nucleusMass * 100).toFixed(1)}%`;

    els.candidateStrip.innerHTML = '';
    const top = pickTop(cands, pipe.finalProbs, 12);
    top.forEach((row) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.textContent = `${row.token} (${(row.v * 100).toFixed(1)}%)`;
      btn.addEventListener('click', () => commitToken(row.token, row.v, true));
      els.candidateStrip.appendChild(btn);
    });
  }

  function renderStrategies() {
    els.strategyGrid.innerHTML = '';
    for (const def of STRATEGY_DEFS) {
      const card = document.createElement('div');
      card.className = 'strategy-card';
      const h = document.createElement('h3');
      h.textContent = def.label;
      card.appendChild(h);
      const body = document.createElement('div');
      const out = rolloutStrategy(state.preset, def, {
        maxSteps: 8,
        rng: state.rng,
      });
      const text = document.createElement('p');
      text.style.margin = '0.3rem 0';
      text.textContent = state.preset.prompt + out.tokens.join('');
      const greedySpans =
        def.greedy && out.repeats.length
          ? ` · 复读段 ${out.repeats.length}`
          : '';
      const stats = document.createElement('p');
      stats.className = 'metric-row';
      const avgH =
        out.entropies.reduce((a, b) => a + b, 0) / out.entropies.length;
      stats.textContent = `Σlog=${out.sumLog.toFixed(2)} · H̄=${avgH.toFixed(2)} · 重复词元 ${repeatTokenCount(out.tokens)}${greedySpans}`;
      const bar = document.createElement('div');
      bar.style.height = '4px';
      bar.style.background = '#2a3548';
      bar.style.borderRadius = '2px';
      bar.style.marginTop = '0.35rem';
      const fill = document.createElement('div');
      fill.style.height = '100%';
      fill.style.width = `${Math.min(100, (avgH / 4) * 100)}%`;
      fill.style.background = def.greedy
        ? 'linear-gradient(90deg,#ff6b7a,#f0b429)'
        : 'linear-gradient(90deg,#3dd6c6,#6b9fff)';
      fill.style.borderRadius = '2px';
      bar.appendChild(fill);
      const resample = document.createElement('button');
      resample.type = 'button';
      resample.className = 'btn';
      resample.textContent = '重新抽样';
      resample.style.marginTop = '0.4rem';
      resample.addEventListener('click', () => {
        state.rng = Math.random;
        renderStrategies();
      });
      if (def.greedy && out.repeats.length) {
        text.innerHTML = highlightRepeats(state.preset.prompt + out.tokens.join(''), out.repeats);
      }
      card.appendChild(text);
      card.appendChild(stats);
      card.appendChild(bar);
      card.appendChild(resample);
      els.strategyGrid.appendChild(card);
    }
  }

  function highlightRepeats(fullText, spans) {
    // simple markup for longest span only
    const sp = spans.sort((a, b) => b.len - a.len)[0];
    if (!sp) return fullText;
    const promptLen = state.preset.prompt.length;
    const slice = fullText.slice(promptLen);
    const a = slice.slice(sp.start, sp.start + sp.len);
    const b = slice.slice(sp.start + sp.len, sp.end);
    const replaced = slice.replace(
      a + b,
      `<span style="color:#ff6b7a">${a}</span><span style="color:#ff9aa5">${b}</span>`,
    );
    return state.preset.prompt + replaced;
  }

  function refreshBeam(fullReset = false) {
    const bw = Number(els.beamW.value);
    const lp = Number(els.lenPen.value);
    if (fullReset || !state.beamTree) {
      state.beamTree = createBeamTree(state.preset, bw, lp, 2);
    } else {
      state.beamTree.beamWidth = bw;
      state.beamTree.lengthPenalty = lp;
    }
    const greedy = greedyPathScore(state.preset, lp);
    const best = [...state.beamTree.nodes.values()]
      .filter((n) => n.alive && n.tokens.length)
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
    els.beamMetrics.textContent = `束搜索最优 s=${(best?.score ?? 0).toFixed(3)} · 贪婪路径 s=${greedy.toFixed(3)} · Δ=${((best?.score ?? 0) - greedy).toFixed(3)}`;
    renderBeamSvg(els.beamSvg, state.beamTree, {
      selectedId: state.beamTree.selectedId,
      panX: state.beamPan.x,
      panY: state.beamPan.y,
      zoom: state.beamZoom,
    });
    els.beamSvg.querySelectorAll('circle').forEach((c) => {
      c.style.cursor = 'pointer';
      c.addEventListener('click', () => {
        state.beamTree.selectedId = c.dataset.nodeId;
        const node = state.beamTree.nodes.get(c.dataset.nodeId);
        if (node?.rankDetails) {
          els.beamMetrics.textContent += ` · 节点「${node.stepToken}」候选数 ${node.rankDetails.length}`;
        }
        renderBeamSvg(els.beamSvg, state.beamTree, {
          selectedId: state.beamTree.selectedId,
          panX: state.beamPan.x,
          panY: state.beamPan.y,
          zoom: state.beamZoom,
        });
      });
    });
  }

  function commitToken(token, prob, skipAnim) {
    if (!canContinue(state.preset, state.tokens)) return;
    state.undoStack.push([...state.tokens]);
    state.tokens.push({ token, prob: prob ?? 0 });
    state.lastPickIndex = state.lastCandidates.findIndex((c) => c.token === token);
    if (skipAnim) {
      state.pointerAngle = Math.random() * Math.PI * 2;
      finishStep();
    } else {
      animateWheel(prob, finishStep);
    }
  }

  function finishStep() {
    renderOutput(state.tokens);
    renderPipeline();
    renderStrategies();
    if (!canContinue(state.preset, state.tokens)) stopAuto();
  }

  function animateWheel(prob, done) {
    const start = performance.now();
    const duration = 900;
    const target = Math.random() * Math.PI * 2;
    if (state.wheelAnim) cancelAnimationFrame(state.wheelAnim);
    const loop = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      state.pointerAngle = ease * (target + Math.PI * 4);
      renderPipeline();
      if (t < 1) state.wheelAnim = requestAnimationFrame(loop);
      else {
        state.wheelAnim = null;
        done();
      }
    };
    state.wheelAnim = requestAnimationFrame(loop);
  }

  function stepDecode() {
    const { cands, pipe } = currentPipeline();
    const pick = samplePick(cands, pipe, state.rng);
    commitToken(pick.token, pick.prob, false);
  }

  function stopAuto() {
    if (state.autoTimer) {
      clearInterval(state.autoTimer);
      state.autoTimer = null;
    }
    document.getElementById('btn-auto').textContent = '自动播放';
  }

  function resetAll() {
    stopAuto();
    state.tokens = [];
    state.undoStack = [];
    state.lastPickIndex = -1;
    renderOutput();
    renderPipeline();
    renderStrategies();
    refreshBeam(true);
  }

  function setPreset(id) {
    state.preset = getPresetById(id);
    fillPresetSelect();
    resetAll();
  }

  function bindSliders() {
    const sync = () => {
      valLabels.temperature.textContent = Number(els.temp.value).toFixed(2);
      valLabels['top-k'].textContent = els.topK.value;
      valLabels['top-p'].textContent = Number(els.topP.value).toFixed(2);
      valLabels.repetition.textContent = Number(els.rep.value).toFixed(2);
      valLabels.beam.textContent = els.beamW.value;
      valLabels.length.textContent = Number(els.lenPen.value).toFixed(2);
      renderPipeline();
      renderStrategies();
    };
    [els.temp, els.topK, els.topP, els.rep].forEach((el) =>
      el.addEventListener('input', sync),
    );
    [els.beamW, els.lenPen].forEach((el) =>
      el.addEventListener('input', () => {
        valLabels.beam.textContent = els.beamW.value;
        valLabels.length.textContent = Number(els.lenPen.value).toFixed(2);
        refreshBeam(true);
      }),
    );
  }

  document.getElementById('btn-reset').addEventListener('click', resetAll);
  document.getElementById('btn-step').addEventListener('click', stepDecode);
  document.getElementById('btn-undo').addEventListener('click', () => {
    if (state.undoStack.length) {
      state.tokens = state.undoStack.pop();
      renderOutput(state.tokens);
      renderPipeline();
    }
  });
  document.getElementById('btn-resample').addEventListener('click', () => {
    if (state.tokens.length) {
      state.undoStack.push([...state.tokens]);
      state.tokens.pop();
      stepDecode();
    } else stepDecode();
  });
  document.getElementById('btn-auto').addEventListener('click', () => {
    if (state.autoTimer) {
      stopAuto();
      return;
    }
    document.getElementById('btn-auto').textContent = '停止播放';
    state.autoTimer = setInterval(() => {
      if (!canContinue(state.preset, state.tokens)) stopAuto();
      else stepDecode();
    }, 1400);
  });
  els.presetSelect.addEventListener('change', (e) => setPreset(e.target.value));
  document.getElementById('btn-lang-zh').addEventListener('click', () => {
    setPreset(listPresets('zh')[0].id);
  });
  document.getElementById('btn-lang-en').addEventListener('click', () => {
    setPreset(listPresets('en')[0].id);
  });
  document.getElementById('btn-beam-step').addEventListener('click', () => {
    expandBeamTree(state.beamTree);
    rerankBeamTree(state.beamTree);
    refreshBeam(false);
  });
  document.getElementById('btn-beam-auto').addEventListener('click', () => {
    let i = 0;
    const tick = () => {
      if (i++ > 6) {
        refreshBeam(false);
        return;
      }
      expandBeamTree(state.beamTree);
      rerankBeamTree(state.beamTree);
      refreshBeam(false);
      setTimeout(tick, 400);
    };
    tick();
  });
  document.getElementById('btn-beam-rerank').addEventListener('click', () => {
    rerankBeamTree(state.beamTree);
    refreshBeam(false);
  });

  els.beamSvg.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.92 : 1.08;
      state.beamZoom = Math.min(2.5, Math.max(0.5, state.beamZoom * delta));
      refreshBeam(false);
    },
    { passive: false },
  );

  let dragging = false;
  let dragStart = null;
  els.beamSvg.addEventListener('mousedown', (e) => {
    dragging = true;
    dragStart = { x: e.clientX, y: e.clientY, pan: { ...state.beamPan } };
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging || !dragStart) return;
    state.beamPan.x = dragStart.pan.x + (e.clientX - dragStart.x);
    state.beamPan.y = dragStart.pan.y + (e.clientY - dragStart.y);
    refreshBeam(false);
  });

  window.addEventListener('resize', () => {
    renderPipeline();
  });

  fillPresetSelect();
  bindSliders();
  valLabels.temperature.textContent = Number(els.temp.value).toFixed(2);
  valLabels['top-p'].textContent = Number(els.topP.value).toFixed(2);
  valLabels.repetition.textContent = Number(els.rep.value).toFixed(2);
  valLabels.beam.textContent = els.beamW.value;
  valLabels.length.textContent = Number(els.lenPen.value).toFixed(2);
  renderOutput();
  renderPipeline();
  renderStrategies();
  refreshBeam(true);
}