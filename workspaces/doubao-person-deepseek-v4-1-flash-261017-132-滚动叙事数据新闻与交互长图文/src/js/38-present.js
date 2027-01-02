/* ============================================================
   38 · 自动演讲播放模式（演示 / 投屏 / 录屏）
   ============================================================ */
let _presentDotsKey = '';

function presentDwellFor(ch) {
  return clamp(Math.round(Number(ch && ch.duration) || 7), 4, 12) * 1000;
}

function syncPresentPlayUI() {
  const btn = $('#prPlay');
  if (!btn) return;
  const inPresent = state.mode === 'present';
  const playing = inPresent && state.present.playing;
  btn.classList.toggle('is-paused', inPresent && !state.present.playing);
  btn.setAttribute('aria-label', playing ? '暂停播放' : '播放');
  btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
}

function syncPresentDuration() {
  if (!state.chapters || !state.chapters.length) return;
  const idx = state.mode === 'present'
    ? clamp(state.present.index, 0, state.chapters.length - 1)
    : clamp(state.activeIndex || 0, 0, state.chapters.length - 1);
  const ch = state.chapters[idx];
  if (!ch) return;
  const d = clamp(Math.round(Number(ch.duration) || 7), 4, 12);
  const inp = $('#prDuration');
  const out = $('#prDurationOut');
  if (inp) inp.value = String(d);
  if (out) out.textContent = d + 's';
}

/* 当前活动进度点的填充宽度（避免每帧重绘整张图） */
function paintPresentFill(now) {
  const p = state.present;
  const bar = document.querySelector('#prDots .pr-dot.is-active i');
  if (!bar) return;
  let f = 0;
  if (p.phase === 'dwell') {
    const dwell = Math.max(1000, p.dwell || 7000);
    const t = now == null ? performance.now() : now;
    const el = p.playing ? (t - p.t0) : (p.pausedElapsed || 0);
    f = clamp(el / dwell, 0, 1);
  } else if (p.phase === 'done') {
    f = 1;
  }
  p.fill = f;
  bar.style.width = (f * 100).toFixed(1) + '%';
}

function updatePresentDots() {
  const box = $('#prDots');
  if (!box || !state.chapters.length) return;
  const key = state.chapters.map((c) => c.id + '|' + (c.title || '') + '|' + (c.chart || '')).join('||');
  if (key !== _presentDotsKey) {
    _presentDotsKey = key;
    box.innerHTML = state.chapters.map((ch, i) =>
      '<button type="button" class="pr-dot" data-i="' + i + '" role="tab" aria-selected="false" aria-label="第 ' + (i + 1) + ' 章：' + esc(ch.title || '未命名章节') + '" title="第 ' + (i + 1) + ' 章 · ' + esc(ch.title || '未命名章节') + '"><i></i></button>'
    ).join('');
  }
  if (state.mode === 'present') updatePresentProgress(state.activeIndex);
  syncPresentDuration();
}

function updatePresentProgress(activeIdx) {
  if (state.mode !== 'present') return;
  const p = state.present;
  const dots = document.querySelectorAll('#prDots .pr-dot');
  /* 演讲模式以播放器目标章节 p.index 为准：滚动过渡途中进度点立即指向目标章 */
  const cur = p.index;
  dots.forEach((dot, i) => {
    const on = i === cur;
    const done = i < cur || (p.phase === 'done' && i === cur);
    dot.classList.toggle('is-active', on);
    dot.classList.toggle('is-done', done);
    dot.setAttribute('aria-selected', on ? 'true' : 'false');
    if (on) {
      const bar = dot.querySelector('i');
      if (bar) {
        let f = 0;
        if (p.phase === 'dwell' && p.index === i) {
          const dwell = Math.max(1000, p.dwell || 7000);
          const now = performance.now();
          const el = p.playing ? (now - p.t0) : (p.pausedElapsed || 0);
          f = clamp(el / dwell, 0, 1);
        } else if (p.phase === 'done' && p.index === i) {
          f = 1;
        }
        p.fill = f;
        bar.style.width = (f * 100).toFixed(1) + '%';
      }
    }
  });
}

/* 跳到指定章节（不清除播放状态：播放中继续播，暂停中到达后停住） */
function presentGoTo(idx, opts) {
  opts = opts || {};
  if (state.mode !== 'present' || !state.chapters.length) return;
  const p = state.present;
  const now = performance.now();
  computeStops();
  idx = clamp(idx, 0, state.chapters.length - 1);
  p.index = idx;
  p.fromY = window.scrollY;
  p.toY = state.stops[clamp(idx, 0, state.stops.length - 1)];
  p.moveStart = now;
  p.moveDur = opts.fast ? 760 : 1400;
  p.pausedMove = null;
  p.pausedElapsed = null;
  p.dwell = presentDwellFor(state.chapters[idx]);
  p.dwellInitial = p.dwell;
  p.fill = 0;
  if (Math.abs(p.toY - p.fromY) <= 2) {
    window.scrollTo(0, p.toY);
    state.scrollY = p.toY;
    p.phase = 'dwell';
    p.t0 = now;
  } else {
    p.phase = 'move';
  }
  syncPresentDuration();
  syncPresentPlayUI();
  updatePresentProgress(state.activeIndex);
  state.dirty = true;
  renderStage(now);
}

function presentJumpTo(idx, immediate) {
  if (state.mode !== 'present' || !state.chapters.length) return;
  presentGoTo(idx, { fast: true });
}

function presentPause() {
  const p = state.present;
  if (state.mode !== 'present' || !p.playing) return;
  const now = performance.now();
  p.playing = false;
  if (p.phase === 'move') {
    p.pausedMove = clamp(now - p.moveStart, 0, p.moveDur);
  } else if (p.phase === 'dwell') {
    p.pausedElapsed = clamp(now - p.t0, 0, Math.max(1000, p.dwell || 7000));
  }
  syncPresentPlayUI();
  updatePresentProgress(state.activeIndex);
  paintPresentFill(now);
  state.dirty = true;
}

function presentResume() {
  const p = state.present;
  if (state.mode !== 'present') return;
  const now = performance.now();
  if (p.phase === 'done') {
    p.playing = true;
    p.index = 0;
    syncPresentPlayUI();
    presentGoTo(0, { fast: true });
    return;
  }
  if (p.phase === 'idle') {
    p.playing = true;
    presentGoTo(p.index, { fast: true });
    return;
  }
  if (p.phase === 'move' && p.pausedMove != null) {
    p.moveStart = now - p.pausedMove;
    p.pausedMove = null;
  }
  if (p.phase === 'dwell' && p.pausedElapsed != null) {
    p.t0 = now - p.pausedElapsed;
    p.pausedElapsed = null;
  }
  p.playing = true;
  syncPresentPlayUI();
  updatePresentProgress(state.activeIndex);
  state.dirty = true;
}

function tickPresent(now) {
  const p = state.present;
  if (state.mode !== 'present' || !state.chapters.length) return;
  if (p.phase === 'move') {
    if (p.pausedMove != null) return;
    const u = clamp((now - p.moveStart) / Math.max(1, p.moveDur), 0, 1);
    const y = p.fromY + (p.toY - p.fromY) * easeInOutCubic(u);
    if (u < 1) {
      window.scrollTo(0, y);
      state.scrollY = y;
      state.dirty = true;
      paintPresentFill(now);
    } else {
      window.scrollTo(0, p.toY);
      state.scrollY = p.toY;
      p.phase = 'dwell';
      p.t0 = now;
      p.fill = 0;
      state.dirty = true;
      updatePresentProgress(state.activeIndex);
    }
    return;
  }
  if (p.phase === 'dwell') {
    if (!p.playing) {
      paintPresentFill(now);
      return;
    }
    const dwell = Math.max(1000, p.dwell || presentDwellFor(state.chapters[p.index]));
    if (now - p.t0 >= dwell) {
      if (p.index >= state.chapters.length - 1) {
        p.playing = false;
        p.phase = 'done';
        p.fill = 1;
        p.t0 = now - dwell;
        syncPresentPlayUI();
        updatePresentProgress(state.activeIndex);
        paintPresentFill(now);
        state.dirty = true;
        toast('演讲播放完成 · 按空格 / 播放键可从第 1 章重播', 2600);
      } else {
        presentGoTo(p.index + 1);
      }
    } else {
      paintPresentFill(now);
    }
    return;
  }
  if (p.phase === 'done') paintPresentFill(now);
}

function presentOnResize() {
  if (state.mode !== 'present' || !state.chapters.length || !state.stops.length) return;
  const p = state.present;
  p.toY = state.stops[clamp(p.index, 0, state.stops.length - 1)];
  if ((p.phase === 'dwell' || p.phase === 'done') && p.pausedMove == null) {
    window.scrollTo(0, p.toY);
    state.scrollY = p.toY;
  }
  state.dirty = true;
}

function enterPresent() {
  if (state.mode === 'present') return;
  if (!state.chapters.length) return;
  const bar = $('#presentBar');
  if (bar) bar.hidden = false;
  if (document.activeElement && document.activeElement.blur) {
    try { document.activeElement.blur(); } catch (e) { /* ignore */ }
  }
  if (state.explore && state.explore.playing) {
    state.explore.playing = false;
    if (typeof syncExploreControls === 'function') syncExploreControls();
  }
  state.hoverId = null;
  state.pinnedId = null;
  if (typeof hideTooltip === 'function') hideTooltip();

  const prevMode = state.mode;
  syncModeChrome('present');
  const p = state.present;
  const now = performance.now();
  p.playing = true;
  p.phase = 'idle';
  p.pausedMove = null;
  p.pausedElapsed = null;
  p.moveDur = 1400;
  state._navTarget = null;
  computeStops();
  const idx = clamp(state.activeIndex || 0, 0, state.chapters.length - 1);
  p.index = idx;
  p.fromY = window.scrollY;
  p.toY = state.stops[clamp(idx, 0, state.stops.length - 1)];
  p.moveStart = now;
  p.dwell = presentDwellFor(state.chapters[idx]);
  p.dwellInitial = p.dwell;
  p.fill = 0;
  if (Math.abs(p.toY - p.fromY) > 2) {
    p.phase = 'move';
  } else {
    window.scrollTo(0, p.toY);
    state.scrollY = p.toY;
    p.phase = 'dwell';
    p.t0 = now;
  }
  updatePresentDots();
  syncPresentDuration();
  syncPresentPlayUI();
  updatePresentProgress(state.activeIndex);
  /* 从编导抽屉切入时 #app 右内边距存在 0.38s 过渡：过渡结束后校正目标停留点 */
  if (prevMode === 'editor') {
    setTimeout(() => {
      if (state.mode !== 'present') return;
      computeStops();
      const q = state.present;
      if (q.phase === 'move' || q.phase === 'dwell') {
        q.toY = state.stops[clamp(q.index, 0, state.stops.length - 1)];
        if (q.phase === 'dwell') {
          window.scrollTo(0, q.toY);
          state.scrollY = q.toY;
        }
      }
      state.dirty = true;
      renderStage(performance.now());
    }, 440);
  }
  state.dirty = true;
  renderStage(now);
  toast('演讲模式已开始 · 空格暂停 / ← → 切章 / Esc 退出', 1900);
}

/* 退出演讲：停播、隐藏控制条、停用探索自动播放；随后由 setMode 切回目标模式 */
function exitPresent(restoreScroll) {
  const p = state.present;
  const idx = clamp(p.index || 0, 0, Math.max(0, state.chapters.length - 1));
  p.playing = false;
  p.phase = 'idle';
  p.pausedMove = null;
  p.pausedElapsed = null;
  p.fill = 0;
  const bar = $('#presentBar');
  if (bar) bar.hidden = true;
  if (state.explore && state.explore.playing) {
    state.explore.playing = false;
    if (typeof syncExploreControls === 'function') syncExploreControls();
  }
  if (typeof hideTooltip === 'function') hideTooltip();
  state._navTarget = null;
  syncPresentPlayUI();
  /* 模式/栏宽过渡结束后，把读者视图重新对齐到退出时所在的章节 */
  setTimeout(() => {
    if (state.mode === 'present' || !state.chapters.length) return;
    computeStops();
    const target = clamp(idx, 0, state.stops.length - 1);
    state._navTarget = { idx: target, t: performance.now() };
    window.scrollTo(0, state.stops[target]);
    state.scrollY = state.stops[target];
    state.dirty = true;
    renderStage(performance.now());
  }, 480);
  state.dirty = true;
}

function onPresentDurationInput() {
  const inp = $('#prDuration');
  const out = $('#prDurationOut');
  if (!inp) return;
  const d = clamp(Math.round(Number(inp.value) || 7), 4, 12);
  if (out) out.textContent = d + 's';
  const p = state.present;
  const ch = state.chapters[clamp(p.index, 0, state.chapters.length - 1)];
  if (!ch) return;
  const oldDwell = Math.max(1000, p.dwell || presentDwellFor(ch));
  const now = performance.now();
  let ratio = 0;
  if (p.phase === 'dwell' || p.phase === 'done') {
    const elapsed = p.phase === 'done' ? oldDwell : (p.playing ? (now - p.t0) : (p.pausedElapsed || 0));
    ratio = clamp(elapsed / oldDwell, 0, 1);
  }
  ch.duration = d;
  p.dwell = d * 1000;
  p.dwellInitial = p.dwell;
  if (p.phase === 'dwell') {
    if (p.playing) p.t0 = now - ratio * p.dwell;
    else p.pausedElapsed = ratio * p.dwell;
  } else if (p.phase === 'done') {
    p.t0 = now - p.dwell;
  }
  const step = state.steps && state.steps[p.index];
  if (step) step.setAttribute('data-duration', d);
  paintPresentFill(now);
  state.dirty = true;
}

function onPresentKeydown(ev) {
  if (state.mode !== 'present') return;
  if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const t = ev.target;
  const tag = t && t.tagName ? t.tagName.toUpperCase() : '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
  const p = state.present;
  if (ev.key === ' ' || ev.code === 'Space' || ev.key === 'Spacebar') {
    ev.preventDefault();
    if (p.playing) presentPause(); else presentResume();
  } else if (ev.key === 'ArrowRight' || ev.key === 'PageDown') {
    ev.preventDefault();
    presentJumpTo(Math.min(state.chapters.length - 1, p.index + 1), false);
  } else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') {
    ev.preventDefault();
    presentJumpTo(Math.max(0, p.index - 1), false);
  } else if (ev.key === 'Home') {
    ev.preventDefault();
    presentJumpTo(0, false);
  } else if (ev.key === 'End') {
    ev.preventDefault();
    presentJumpTo(state.chapters.length - 1, false);
  } else if (ev.key === 'Escape') {
    ev.preventDefault();
    setMode('reader');
  }
}

function initPresent() {
  const bar = $('#presentBar');
  if (!bar) return;
  const bind = (sel, evName, fn) => {
    const el = $(sel);
    if (el) el.addEventListener(evName, fn);
  };
  bind('#prPlay', 'click', () => {
    if (state.mode !== 'present') return;
    if (state.present.playing) presentPause(); else presentResume();
  });
  bind('#prPrev', 'click', () => {
    if (state.mode === 'present') presentJumpTo(state.present.index - 1, false);
  });
  bind('#prNext', 'click', () => {
    if (state.mode === 'present') presentJumpTo(state.present.index + 1, false);
  });
  bind('#prExit', 'click', () => {
    if (state.mode === 'present') setMode('reader');
  });
  bind('#prDuration', 'input', onPresentDurationInput);
  const dots = $('#prDots');
  if (dots) {
    dots.addEventListener('click', (ev) => {
      const d = ev.target.closest ? ev.target.closest('.pr-dot') : null;
      if (!d || state.mode !== 'present') return;
      presentJumpTo(Number(d.getAttribute('data-i')), false);
    });
  }
  /* 演讲中手动滚轮/触摸：视为中断，自动暂停而不退出 */
  window.addEventListener('wheel', () => {
    if (state.mode === 'present' && state.present.playing) presentPause();
  }, { passive: true });
  window.addEventListener('touchstart', () => {
    if (state.mode === 'present' && state.present.playing) presentPause();
  }, { passive: true });
  document.addEventListener('keydown', onPresentKeydown);
  updatePresentDots();
  syncPresentPlayUI();
}