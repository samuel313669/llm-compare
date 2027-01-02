/* ============================================================
   35 · 六形态 Morph 引擎
   滚动进度 P（0..n-1）驱动：相邻章节的同一条 16 点闭合路径逐点插值，
   装饰层（坐标轴/标注/年份）交叉淡入淡出，clip 同步过渡。
   ============================================================ */

function stateCacheKey(kind, ch) {
  return [kind, state.cacheVersion, state.W, state.H, ch.id, ch.focusYear,
    (ch.continents || []).join(','), (ch.countries || []).join(',')].join('|');
}
function cachedState(kind, ch, fn) {
  state._stateCache = state._stateCache || {};
  const key = stateCacheKey(kind, ch);
  if (state._stateCache[key]) return state._stateCache[key];
  const st = fn();
  if (Object.keys(state._stateCache).length > 28) state._stateCache = {};
  state._stateCache[key] = st;
  return st;
}

/** 章节 → 形态快照（第六章带交互状态，不缓存） */
function chapterState(ch, idx) {
  if (!ch) return null;
  const kind = ch.chart || 'bubble';
  switch (kind) {
    case 'facets': return cachedState('facets', ch, () => facetsState(ch, idx));
    case 'composition': return cachedState('composition', ch, () => compositionState(ch, idx));
    case 'outliers': return cachedState('outliers', ch, () => outliersState(ch, idx));
    case 'trajectory': return trajectoryState(ch, idx);
    case 'explore': return exploreState(ch, idx);
    case 'bubble':
    default: return cachedState('bubble', ch, () => bubbleState(ch));
  }
}

/* ---------- 将 40 条路径与 clip 写入 SVG（尽量少改 DOM） ---------- */
function applyMarksWithClip(marks, clip) {
  const clipRect = $('#plotClipRect');
  if (clipRect) {
    const cx = n2(clip.x);
    const cy = n2(clip.y);
    const cw = n2(clip.w);
    const ch = n2(clip.h);
    if (clipRect._k !== cx + ',' + cy + ',' + cw + ',' + ch) {
      clipRect.setAttribute('x', cx);
      clipRect.setAttribute('y', cy);
      clipRect.setAttribute('width', cw);
      clipRect.setAttribute('height', ch);
      clipRect._k = cx + ',' + cy + ',' + cw + ',' + ch;
    }
  }
  DATA.countries.forEach((c) => {
    const el = state._markMap && state._markMap[c.id];
    if (!el) return;
    const m = marks[c.id];
    if (!m) {
      if (el._op !== '0') { el.setAttribute('opacity', '0'); el._op = '0'; }
      return;
    }
    const d = closedCurvePath(m.pts);
    if (el._d !== d) { el.setAttribute('d', d); el._d = d; }
    const cls = 'mark ' + contClass(c.cont) + (m.cls ? ' ' + m.cls : '');
    if (el._cls !== cls) {
      el.setAttribute('class', cls);
      el._cls = cls;
    }
    const op = clamp(m.opacity, 0, 1).toFixed(3);
    if (el._op !== op) { el.setAttribute('opacity', op); el._op = op; }
    const stk = m.stroke || '';
    if (el._stk !== stk) { el.style.stroke = stk; el._stk = stk; }
    const sw = m.sw ? m.sw + 'px' : '';
    if (el._sw !== sw) { el.style.strokeWidth = sw; el._sw = sw; }
  });
}

function setDecorGroup(id, html, opacity) {
  const el = document.getElementById(id);
  if (!el) return;
  const h = html || '';
  if (state._decorKeys[id] !== h) {
    el.innerHTML = h;
    state._decorKeys[id] = h;
  }
  const o = clamp(opacity, 0, 1).toFixed(3);
  if (el._op !== o) {
    el.setAttribute('opacity', o);
    el._op = o;
    el.style.display = o === '0.000' ? 'none' : '';
  }
}

function snapshotMarks(marks) {
  const out = {};
  Object.keys(marks).forEach((id) => {
    const m = marks[id];
    out[id] = { pts: m.pts.map((p) => [p[0], p[1]]), opacity: m.opacity };
  });
  return out;
}

/* ============================================================
   渲染入口
   ============================================================ */
function renderStage(now) {
  if (!DATA || !state.chapters.length) return;
  ensureSvg();
  measureStage();
  if (!state.W || !state.H) return;
  now = typeof now === 'number' ? now : performance.now();

  const n = state.chapters.length;
  let P = clamp(computeStoryPosition(state.scrollY), 0, Math.max(0, n - 1));
  /* 滚动位置为整数像素，停留点可能带小数：把极接近整数章的 P 吸附过去，避免永远停在过渡态 */
  const pNearest = Math.round(P);
  if (Math.abs(P - pNearest) < 0.0035) P = pNearest;
  state.P = P;
  const activeIdx = clamp(Math.round(P), 0, n - 1);
  if (activeIdx !== state.activeIndex) {
    state.activeIndex = activeIdx;
    updateTopbarChapter(activeIdx);
  }
  updateCardStates(activeIdx);
  updateRulerVisual(activeIdx);

  let i;
  let eased = 0;
  if (n === 1 || P >= n - 1) {
    i = Math.min(Math.floor(P), n - 1);
  } else {
    i = Math.floor(P);
    const u = P - i;
    eased = easeInOutCubic(clamp((u - 0.12) / 0.76, 0, 1));
  }
  const chA = state.chapters[i];
  const stA = chapterState(chA, i);
  let chB = null;
  let stB = null;
  if (eased > 0.0006 && i < n - 1) {
    chB = state.chapters[i + 1];
    stB = chapterState(chB, i + 1);
  }
  const settled = !stB;

  /* ---------- 路径插值 ---------- */
  let viewMarks = stA.marks;
  if (stB) {
    viewMarks = {};
    const useBStroke = eased >= 0.5;
    DATA.countries.forEach((c) => {
      const a = stA.marks[c.id];
      const b = stB.marks[c.id];
      if (!a || !b) return;
      viewMarks[c.id] = {
        pts: lerpPoints(a.pts, b.pts, eased),
        opacity: lerp(a.opacity, b.opacity, eased),
        stroke: useBStroke ? (b.stroke || '') : (a.stroke || ''),
        sw: lerp(a.sw || 0, b.sw || 0, eased),
        cls: ''
      };
    });
  }

  /* ---------- 自由探索：坐标轴切换的补间 ---------- */
  if (settled && state.exploreTween) {
    const tw = state.exploreTween;
    const t = clamp((now - tw.start) / tw.dur, 0, 1);
    const te = easeInOutCubic(t);
    const blended = {};
    DATA.countries.forEach((c) => {
      const a = (tw.from && tw.from[c.id]) || viewMarks[c.id];
      const b = viewMarks[c.id];
      if (!b) return;
      blended[c.id] = {
        pts: lerpPoints(a.pts, b.pts, te),
        opacity: lerp(a.opacity, b.opacity, te),
        stroke: b.stroke || '', sw: b.sw || 0, cls: ''
      };
    });
    viewMarks = blended;
    if (t >= 1) state.exploreTween = null;
    else state.dirty = true;
  }
  if (settled && stA.kind !== 'explore' && state.exploreTween) state.exploreTween = null;

  /* ---------- 悬停 / 钉住高亮（只在停稳的章节生效） ---------- */
  const hoverId = settled ? (state.hoverId || state.pinnedId) : null;
  if (hoverId && viewMarks[hoverId] && viewMarks[hoverId].opacity > 0.12) {
    const copy = {};
    const isComp = stA.kind === 'composition';
    DATA.countries.forEach((c) => {
      const m = viewMarks[c.id];
      if (!m) return;
      if (c.id === hoverId) {
        copy[c.id] = Object.assign({}, m, {
          opacity: Math.max(m.opacity, 0.97),
          stroke: 'var(--ink)',
          sw: isComp ? 1.7 : 2.2,
          cls: 'is-hover'
        });
      } else {
        copy[c.id] = Object.assign({}, m, { opacity: m.opacity * (isComp ? 0.34 : 0.3) });
      }
    });
    viewMarks = copy;
  }

  /* ---------- clip 过渡 ---------- */
  const clipA = stA.clip;
  const clipB = stB ? stB.clip : clipA;
  const clip = {
    x: lerp(clipA.x, clipB.x, eased),
    y: lerp(clipA.y, clipB.y, eased),
    w: lerp(clipA.w, clipB.w, eased),
    h: lerp(clipA.h, clipB.h, eased)
  };
  applyMarksWithClip(viewMarks, clip);

  /* ---------- 两层装饰交叉淡入淡出（先退后进，避免文字重影） ---------- */
  const fadeOut = stB ? 1 - smoothstep(clamp(eased / 0.52, 0, 1)) : 1;
  const fadeIn = stB ? smoothstep(clamp((eased - 0.46) / 0.54, 0, 1)) : 0;
  setDecorGroup('decorBackA', stA.back, fadeOut);
  setDecorGroup('decorFrontA', stA.front, fadeOut);
  setDecorGroup('decorBackB', stB ? stB.back : '', fadeIn);
  setDecorGroup('decorFrontB', stB ? stB.front : '', fadeIn);

  /* ---------- 轨迹层（发光尾迹 + 事件点） ---------- */
  let trailHtml = '';
  let trailAlpha = 0;
  if (stA.trails) { trailHtml = stA.trails; trailAlpha = stB ? fadeOut : 1; }
  if (stB && stB.trails && fadeIn > trailAlpha) { trailHtml = stB.trails; trailAlpha = fadeIn; }
  const trailWrap = trailHtml && trailAlpha > 0.004
    ? '<g opacity="' + trailAlpha.toFixed(3) + '">' + trailHtml + '</g>' : '';
  if (state._decorKeys.trails !== trailWrap) {
    $('#layerTrails').innerHTML = trailWrap;
    state._decorKeys.trails = trailWrap;
  }

  /* ---------- 外壳文字 / 图例 / 面板 ---------- */
  const headerIdx = activeIdx === i ? i : (chB ? i + 1 : i);
  const headerSt = (headerIdx === i + 1 && stB) ? stB : stA;
  const headerCh = (headerIdx === i + 1 && chB) ? chB : chA;
  updateStageChrome(headerSt, headerCh, headerIdx);

  state.current = {
    kind: headerSt.kind,
    state: headerSt,
    baseState: stA,
    marks: viewMarks,
    settled,
    chapterIndex: headerIdx,
    P
  };
  state.currentState = stA;
  state.settled = settled;
  state.morphEased = eased;

  if (typeof updatePresentProgress === 'function') updatePresentProgress(activeIdx);
  if (typeof onStageRendered === 'function') onStageRendered();
  state._lastRenderedP = P;
}

/* ============================================================
   每帧钩子：轨迹时间轴 / 探索自动播放 / 探索补间 / 演讲模式
   ============================================================ */
function tickStory(now) {
  tickTimelines(now);

  const ex = state.explore;
  const activeCh = state.chapters[state.activeIndex];
  if (ex && ex.playing) {
    if (!activeCh || activeCh.chart !== 'explore') {
      ex.playing = false;
      if (typeof syncExploreControls === 'function') syncExploreControls();
    } else if (DATA.years.length) {
      const yMin = DATA.years[0];
      const yMax = DATA.years[DATA.years.length - 1];
      if (!ex.lastTick) ex.lastTick = now;
      if (now - ex.lastTick >= 680) {
        ex.lastTick = now;
        ex.year = ex.year >= yMax ? yMin : ex.year + 1;
        if (typeof updateExploreYearUI === 'function') updateExploreYearUI();
        state.dirty = true;
      }
    }
  }
  if (state.exploreTween) {
    if (now - state.exploreTween.start >= state.exploreTween.dur) state.dirty = true;
  }
  if (typeof tickPresent === 'function') tickPresent(now);
}