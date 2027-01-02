/* ==========================================================================
 * DataMotion Studio · Application shell / deterministic player
 * ========================================================================== */

(function () {
  'use strict';

  const { clamp, lerp, fmtTime } = DM.u;
  const THEMES = DM.THEMES;
  const ASPECTS = DM.ASPECTS;
  const EASINGS = DM.EASINGS;
  const FPS = 30;
  const BPM = 120;

  const ICONS = {
    'line-race':
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 17l5-5 4 3 5-7 4 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"></path><circle cx="21" cy="11" r="2.2" fill="currentColor"></circle><path d="M3 21h18" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".45"></path></svg>',
    bubble:
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="8" cy="14" r="5" fill="none" stroke="currentColor" stroke-width="1.8"></circle><circle cx="17" cy="8" r="3.4" fill="none" stroke="currentColor" stroke-width="1.8"></circle><circle cx="17.5" cy="17.5" r="2.2" fill="currentColor" opacity=".75"></circle></svg>',
    sankey:
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 5h5c4 0 4 4 8 4h5M3 12h5c4 0 4 3 8 3h5M3 19h5c3 0 5-3 8-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"></path></svg>',
    treemap:
      '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="3" y="4" width="8" height="16" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"></rect><rect x="12" y="4" width="9" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"></rect><rect x="12" y="12" width="9" height="8" rx="1.5" fill="currentColor" opacity=".42"></rect></svg>',
  };

  const state = {
    templateId: null,
    themeId: 'deep-space',
    aspect: '16:9',
    duration: 18,
    time: 0,
    playing: true,
    loop: true,
    speed: 1,
    easing: 'cubic',
    scrubbing: false,
    muted: false,
    volume: 0.72,
    audioEnabled: true,
    sfxEnabled: true,
    workspaces: {},
    selectedMarker: null,
    exporting: false,
    lastExport: null,
  };

  let canvas = null;
  let ctx = null;
  let timing = null;
  let lastEnv = null;
  let lastTick = performance.now();
  let lastTimeText = '';
  let activeSideTab = 'data';
  let audioGestureBound = false;

  /* ------------------------------ Audio sync ------------------------------- */

  function audioLiveKey() {
    const ws = currentWs();
    return [
      state.templateId,
      state.duration,
      state.speed,
      state.loop ? 1 : 0,
      ws ? JSON.stringify(ws.markers) : '',
    ].join('|');
  }

  function audioConfig() {
    return {
      volume: state.volume,
      muted: state.muted,
      bgmEnabled: state.audioEnabled,
      sfxEnabled: state.sfxEnabled,
    };
  }

  function syncAudioLive(hard) {
    const A = DM.Audio;
    if (!A) return;
    A.configure(audioConfig());
    const st = A.getState();
    if (!st.contextCreated) return;
    const shouldPlay = state.playing && !state.scrubbing && !state.exporting;
    if (shouldPlay) {
      const ws = currentWs();
      A.startLive(
        {
          key: audioLiveKey(),
          time: state.time,
          speed: state.speed,
          duration: state.duration,
          loop: state.loop,
          markers: ws ? ws.markers : null,
          templateId: state.templateId,
        },
        !!hard
      );
    } else {
      A.stopLive();
    }
  }

  function updateAudioUI() {
    if (els.muteBtn) {
      els.muteBtn.classList.toggle('muted', !!state.muted);
      els.muteBtn.setAttribute('aria-pressed', String(!!state.muted));
      els.muteBtn.setAttribute('aria-label', state.muted ? '取消静音' : '静音');
      els.muteBtn.title = state.muted ? '取消静音（M）' : '静音（M）';
    }
    if (els.volumeRange) {
      els.volumeRange.value = String(state.volume);
      els.volumeRange.style.setProperty('--pct', Math.round(state.volume * 100) + '%');
    }
    if (els.audioGroup) els.audioGroup.classList.toggle('muted', !!state.muted);
  }

  function toggleMute(force) {
    state.muted = force === undefined ? !state.muted : !!force;
    updateAudioUI();
    syncAudioLive(false);
    return state.muted;
  }

  function setVolume(v) {
    const n = Number(v);
    state.volume = clamp(isFinite(n) ? n : 0.72, 0, 1);
    updateAudioUI();
    syncAudioLive(false);
    return state.volume;
  }

  function setBgmEnabled(on) {
    state.audioEnabled = !!on;
    syncAudioLive(false);
    return state.audioEnabled;
  }

  function setSfxEnabled(on) {
    state.sfxEnabled = !!on;
    syncAudioLive(false);
    return state.sfxEnabled;
  }

  function bindAudioUnlock() {
    if (audioGestureBound) return;
    audioGestureBound = true;
    const onGesture = () => {
      const A = DM.Audio;
      if (!A) return;
      A.ensureContext();
      A.resume();
      A.configure(audioConfig());
      updateAudioUI();
      if (!A.isLive() && state.playing && !state.scrubbing && !state.exporting) syncAudioLive(false);
    };
    ['pointerdown', 'keydown', 'touchstart'].forEach((evt) =>
      window.addEventListener(evt, onGesture, { capture: true, passive: true })
    );
  }
  let lastApplyOk = true;
  let lastApplyError = '';
  const els = {};

  function $(sel) {
    return document.querySelector(sel);
  }

  function currentTpl() {
    return DM.getTemplate(state.templateId);
  }

  function currentWs() {
    return state.workspaces[state.templateId];
  }

  function buildDefaultMarkers(tpl, duration) {
    const titleDur = clamp(duration * 0.105, 1.25, 1.8);
    const outroDur = clamp(duration * 0.115, 1.35, 2.0);
    return {
      title: { id: 'title', kind: 'title', start: 0, duration: titleDur },
      outro: { id: 'outro', kind: 'outro', start: duration - outroDur, duration: outroDur },
      focus: [
        {
          id: 'focus-1',
          kind: 'focus',
          start: duration * 0.38,
          duration: duration * 0.16,
          target: tpl.defaultFocusTarget,
          strength: 1,
        },
      ],
      milestones: (tpl.defaultMilestones ? tpl.defaultMilestones(duration) : []).map((m, i) =>
        Object.assign({ id: 'ms-' + (i + 1), kind: 'milestone', duration: 2.0 }, m)
      ),
    };
  }

  function createWorkspace(tpl) {
    const ws = {
      rows: tpl.sampleData.map((r) => Object.assign({}, r)),
      dirty: false,
      editorMode: 'csv',
      draft: null,
      story: Object.assign({}, tpl.defaultStory),
      markers: buildDefaultMarkers(tpl, state.duration),
      markerDuration: state.duration,
      model: null,
      options: {
        bubbleScale: 'log',
        bubbleFocus: tpl.id === 'bubble' ? tpl.defaultFocusTarget : null,
        bubbleTrail: true,
        treemapZoom: null,
      },
    };
    ws.model = tpl.normalize(ws.rows);
    return ws;
  }

  function refreshTiming() {
    const ws = currentWs();
    if (!ws) return;
    timing = DM.buildWarp(state.duration, ws.markers.milestones);
  }

  function ensureWorkspace(id) {
    if (!state.workspaces[id]) {
      const tpl = DM.getTemplate(id);
      state.workspaces[id] = createWorkspace(tpl);
    }
    return state.workspaces[id];
  }

  function evaluateFocus(t, ws) {
    const ease = EASINGS[state.easing].fn;
    let best = { weight: 0, target: null, strength: 1, marker: null };
    const list = (ws.markers && ws.markers.focus) || [];
    for (let i = 0; i < list.length; i++) {
      const kf = list[i];
      if (!kf || kf.duration <= 0) continue;
      if (t >= kf.start && t <= kf.start + kf.duration) {
        const edge = Math.min(0.45, kf.duration * 0.35);
        const tin = clamp((t - kf.start) / edge, 0, 1);
        const tout = clamp((t - (kf.start + kf.duration - edge)) / edge, 0, 1);
        const w = clamp(ease(tin), 0, 1.16) * clamp(1 - ease(tout), 0, 1.05);
        if (w > best.weight) {
          best = { weight: w, target: kf.target, strength: kf.strength || 1, marker: kf };
        }
      }
    }
    return best;
  }

  function evaluateTitleCover(t, ws) {
    const m = ws.markers && ws.markers.title;
    if (!m) return 0;
    const end = m.start + m.duration;
    if (t < m.start || t > end) return 0;
    const edge = Math.min(0.32, m.duration * 0.25);
    const tin = clamp((t - m.start) / edge, 0, 1);
    const tout = clamp((end - t) / edge, 0, 1);
    return Math.min(tin, tout);
  }

  function evaluateMilestone(t, ws) {
    const list = (ws.markers && ws.markers.milestones) || [];
    let best = null;
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (!m) continue;
      const appear = m.start - 0.5;
      const end = m.start + (m.duration || 2.2);
      if (t >= appear && t <= end) {
        /* When markers overlap, the one that started most recently takes the stage. */
        if (!best || m.start > best.start || (m.start === best.start && i > list.indexOf(best))) best = m;
      }
    }
    return best;
  }

  function applyCanvasSize() {
    const aspect = ASPECTS[state.aspect];
    if (canvas.width !== aspect.w || canvas.height !== aspect.h) {
      canvas.width = aspect.w;
      canvas.height = aspect.h;
    }
    els.resPill.textContent = `${aspect.w}×${aspect.h} · ${FPS}fps`;
    els.canvasFrame.style.setProperty('--aspect', `${aspect.w}/${aspect.h}`);
  }

  function renderFrame(t) {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws) return;
    const aspect = ASPECTS[state.aspect];
    const theme = THEMES[state.themeId];
    const pal = theme.c;
    applyCanvasSize();
    const W = aspect.w;
    const H = aspect.h;
    const vertical = aspect.vertical;
    const time = clamp(Number(t) || 0, 0, state.duration);
    state.time = time;
    if (!timing) refreshTiming();
    const dataProgress = timing ? timing.sample(time) : 0;
    const beat = DM.heatPulse(time, BPM);
    const focus = evaluateFocus(time, ws);
    const activeMilestone = evaluateMilestone(time, ws);
    const titleCover = evaluateTitleCover(time, ws);
    const env = {
      W,
      H,
      vertical,
      t: time,
      duration: state.duration,
      aspect,
      theme,
      pal,
      themeId: theme.id,
      templateId: tpl.id,
      data: ws.model,
      rows: ws.rows,
      ws,
      story: ws.story,
      options: ws.options,
      dataProgress,
      easing: EASINGS[state.easing].fn,
      easingId: state.easing,
      beat,
      pulse: beat.pulse,
      focusWeight: focus.weight,
      focusTarget: focus.target || tpl.defaultFocusTarget,
      focusStrength: focus.strength || 1,
      activeFocus: focus.marker,
      activeMilestone,
      titleCover,
      milestones: ws.markers.milestones,
      timing,
      state,
    };

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.setLineDash([]);
    DM.drawBackdrop(ctx, env);

    const pulseScale = 1 + 0.0065 * beat.pulse;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(pulseScale, pulseScale);
    ctx.translate(-W / 2, -H / 2);
    let anchors = {};
    try {
      anchors = tpl.render(ctx, env) || {};
    } catch (err) {
      console.error('[DataMotion] template render error:', err);
    }
    ctx.restore();

    const screenAnchors = {};
    Object.keys(anchors).forEach((key) => {
      const a = anchors[key];
      if (!a) return;
      screenAnchors[key] = {
        x: (a.x - W / 2) * pulseScale + W / 2,
        y: (a.y - H / 2) * pulseScale + H / 2,
      };
    });

    DM.drawStoryOverlays(ctx, env, screenAnchors);
    DM.drawWatermarkAndProgress(ctx, env);
    ctx.restore();
    lastEnv = env;
  }

  /* ------------------------------ UI updates ------------------------------ */

  function updateTransportUI() {
    const cur = fmtTime(state.time, true);
    if (cur !== lastTimeText) {
      els.timeCurrent.textContent = cur;
      lastTimeText = cur;
    }
    els.timeTotal.textContent = fmtTime(state.duration, true);
    if (!state.scrubbing) {
      els.scrubber.max = String(state.duration);
      els.scrubber.value = String(clamp(state.time, 0, state.duration));
      els.scrubber.style.setProperty('--pct', `${clamp(state.time / state.duration, 0, 1) * 100}%`);
    }
    els.playBtn.classList.toggle('is-playing', state.playing);
    els.playBtn.setAttribute('aria-label', state.playing ? '暂停' : '播放');
    els.loopBtn.classList.toggle('active', state.loop);
    els.loopBtn.setAttribute('aria-pressed', String(state.loop));
    els.stageBadge.classList.toggle('paused', !state.playing);
    els.stageBadgeText.textContent = state.playing ? '自动播放中' : '已暂停';
    document.querySelectorAll('#speedGroup button').forEach((b) => {
      b.classList.toggle('active', Math.abs(Number(b.dataset.speed) - state.speed) < 1e-6);
    });
    updatePlayheadUI();
    drawEasingPreview();
    updateAudioUI();
  }

  function setPlaying(playing, opts) {
    const o = opts || {};
    state.playing = !!playing;
    if (state.playing && state.time >= state.duration - 1e-4) {
      state.time = 0;
      renderFrame(0);
    }
    if (!o.silentRender && !state.playing) {
      renderFrame(state.time);
    }
    updateTransportUI();
    syncAudioLive(true);
    if (typeof window.__dmOnPlayState === 'function') window.__dmOnPlayState(state.playing);
  }

  function seek(t) {
    state.time = clamp(Number(t) || 0, 0, state.duration);
    renderFrame(state.time);
    updateTransportUI();
    if (state.playing) syncAudioLive(true);
  }

  function nudgeFrame(dir) {
    setPlaying(false);
    const frame = Math.round((state.time * FPS) + dir);
    seek(clamp(frame / FPS, 0, state.duration));
  }

  function setTheme(id) {
    if (!THEMES[id]) return;
    state.themeId = id;
    document.body.dataset.theme = id;
    els.themeCurrent.textContent = THEMES[id].name;
    document.querySelectorAll('#themeSwatches .theme-swatch').forEach((b) => {
      const active = b.dataset.theme === id;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('#themeCards .theme-card').forEach((b) => {
      const active = b.dataset.theme === id;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    renderFrame(state.time);
  }

  function setAspect(mode) {
    if (!ASPECTS[mode]) return;
    state.aspect = mode;
    document.querySelectorAll('#aspectToggle button').forEach((b) => {
      const active = b.dataset.aspect === mode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    renderFrame(state.time);
  }

  function setTemplate(id, opts) {
    const tpl = DM.getTemplate(id);
    if (!tpl) return;
    ensureWorkspace(id);
    state.templateId = id;
    if (!opts || !opts.keepSelection) state.selectedMarker = null;
    const ws = currentWs();
    ensureWorkspaceDuration(ws);
    clampMarkers(ws);
    sortTrackMarkers(ws);
    refreshTiming();
    document.querySelectorAll('#templateTabs .template-tab').forEach((b) => {
      const active = b.dataset.template === id;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
    state.time = 0;
    renderFrame(0);
    setPlaying(true, { silentRender: true });
    updateTransportUI();
    syncEditorFromWorkspace(true);
    syncStoryInputs();
    renderTemplateOptions();
    renderTimelineAll();
    if (typeof window.__dmOnTemplateChanged === 'function') window.__dmOnTemplateChanged(tpl, currentWs());
  }

  function setEasing(id) {
    if (!EASINGS[id]) return;
    state.easing = id;
    renderFrame(state.time);
    updateEasingUI();
  }

  function setDuration(d) {
    const old = state.duration;
    const dur = clamp(Number(d) || 18, 6, 18);
    if (!isFinite(dur)) return;
    if (Math.abs(dur - old) < 1e-9) {
      updateDurationUI();
      return;
    }
    state.duration = dur;
    const ws = currentWs();
    if (ws) {
      if (ws.markerDuration && Math.abs(ws.markerDuration - old) > 1e-6) rescaleMarkers(ws, ws.markerDuration, dur);
      else rescaleMarkers(ws, old, dur);
      ws.markerDuration = dur;
      clampMarkers(ws);
      sortTrackMarkers(ws);
    }
    state.time = clamp(state.time, 0, dur);
    refreshTiming();
    renderFrame(state.time);
    updateTransportUI();
    updateDurationUI();
    renderTimelineRuler();
    renderTimelineMarkers();
    renderMarkerInspector();
    updatePlayheadUI();
    syncAudioLive(true);
  }

  /* ------------------------- Sidebar / Data editor ------------------------- */

  function escHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg, kind) {
    const root = els.toastRoot;
    if (!root) return;
    while (root.children.length >= 3) root.removeChild(root.firstChild);
    const el = document.createElement('div');
    el.className = 'toast ' + (kind || '');
    const dot = document.createElement('span');
    dot.className = 'toast-dot';
    const span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(dot);
    el.appendChild(span);
    root.appendChild(el);
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 240);
    }, 2400);
  }

  function setDataStatus(text, kind) {
    if (!els.dataStatus) return;
    els.dataStatus.textContent = text || '';
    els.dataStatus.classList.toggle('ok', kind === 'ok');
    els.dataStatus.classList.toggle('error', kind === 'error');
  }

  function updateEditorModeButtons() {
    const ws = currentWs();
    if (!ws || !els.editorModeToggle) return;
    els.editorModeToggle.querySelectorAll('button').forEach((b) => {
      const active = b.dataset.mode === ws.editorMode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }

  function updateDataMeta(rows, draft) {
    if (!els.dataMeta) return;
    if (draft || !rows) {
      els.dataMeta.textContent = '已修改 · 未应用';
      return;
    }
    const first = rows[0] || {};
    els.dataMeta.textContent = `${rows.length} 行 × ${Object.keys(first).length} 列`;
  }

  function syncEditorFromWorkspace(clearStatus) {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws || !els.dataEditor) return;
    const spec = tpl.dataSpec || {};
    const cols = spec.columns || Object.keys(ws.rows[0] || {});
    els.schemaCols.innerHTML = cols.map((c) => `<span class="schema-col">${escHtml(c)}</span>`).join('');
    els.schemaHint.textContent = spec.hint || '';
    els.editorFile.textContent = ws.editorMode === 'json' ? 'dataset.json' : 'dataset.csv';
    const hasDraft = !!(ws.draft && ws.draft.mode === ws.editorMode);
    els.dataEditor.value = hasDraft ? ws.draft.text : DM.DataIO.stringify(ws.rows, ws.editorMode);
    updateEditorModeButtons();
    updateDataMeta(hasDraft ? null : ws.rows, hasDraft);
    if (clearStatus) {
      if (hasDraft) setDataStatus('存在未应用的草稿修改 · 点击「应用并重播」生效', '');
      else if (ws.dirty) setDataStatus('当前已应用自定义数据 · 点击「恢复示例」可还原内置数据集', '');
      else setDataStatus('', '');
    }
  }

  function setEditorMode(mode) {
    const ws = currentWs();
    if (!ws || (mode !== 'csv' && mode !== 'json') || ws.editorMode === mode) return;
    ws.draft = null;
    ws.editorMode = mode;
    syncEditorFromWorkspace(false);
    setDataStatus('已切换为 ' + mode.toUpperCase() + ' 视图（基于当前已应用数据）', '');
  }

  function reconcileWorkspaceOptions(tpl, ws, model) {
    if (!ws.options) ws.options = {};
    if (tpl.id === 'bubble') {
      const names = model.countries.map((c) => c.name);
      if (!names.includes(ws.options.bubbleFocus)) {
        ws.options.bubbleFocus = names.includes(tpl.defaultFocusTarget) ? tpl.defaultFocusTarget : names[0];
      }
    }
    if (tpl.id === 'treemap' && ws.options.treemapZoom) {
      const names = model.companies.map((c) => c.name).concat(model.sectors);
      if (!names.includes(ws.options.treemapZoom)) ws.options.treemapZoom = null;
    }
  }

  function applyDataFromEditor() {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws) return false;
    const mode = ws.editorMode;
    const text = els.dataEditor.value;
    lastApplyOk = false;
    lastApplyError = '';
    try {
      const rows = DM.DataIO.parse(text, mode);
      if (!Array.isArray(rows) || rows.length === 0) throw new Error('数据为空，至少需要一行有效记录');
      const model = tpl.normalize(rows);
      ws.rows = rows;
      ws.model = model;
      ws.dirty = true;
      ws.draft = null;
      ws.lastRaw = text;
      reconcileWorkspaceOptions(tpl, ws, model);
      refreshTiming();
      state.time = 0;
      renderFrame(0);
      setPlaying(true, { silentRender: true });
      updateTransportUI();
      updateDataMeta(rows, false);
      renderTemplateOptions();
      const colCount = Object.keys(rows[0] || {}).length;
      setDataStatus(`✓ 校验通过：${rows.length} 行 × ${colCount} 列，已按新数据重算并从头播放`, 'ok');
      showToast('数据已应用，视频已按新数据重算播放', 'ok');
      lastApplyOk = true;
      if (typeof window.__dmOnDataApplied === 'function') window.__dmOnDataApplied(tpl, ws);
      return true;
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      lastApplyError = msg;
      setDataStatus('✗ 数据校验失败：' + msg + '\n当前仍使用上一份有效数据，请修正后重试。', 'error');
      showToast('数据未应用：' + msg, 'error');
      return false;
    }
  }

  function applyEditorText(text, mode) {
    const ws = currentWs();
    if (!ws) return { ok: false, error: 'no workspace', rows: 0 };
    if (mode === 'csv' || mode === 'json') {
      ws.editorMode = mode;
      ws.draft = null;
      updateEditorModeButtons();
      if (els.editorFile) els.editorFile.textContent = mode === 'json' ? 'dataset.json' : 'dataset.csv';
    }
    els.dataEditor.value = text;
    applyDataFromEditor();
    return { ok: lastApplyOk, error: lastApplyError, rows: currentWs().rows.length };
  }

  function resetSampleData() {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws) return;
    ws.rows = tpl.sampleData.map((r) => Object.assign({}, r));
    ws.model = tpl.normalize(ws.rows);
    ws.dirty = false;
    ws.draft = null;
    ws.lastRaw = null;
    if (tpl.id === 'bubble') ws.options.bubbleFocus = tpl.defaultFocusTarget;
    if (tpl.id === 'treemap') ws.options.treemapZoom = null;
    syncEditorFromWorkspace(false);
    renderTemplateOptions();
    refreshTiming();
    state.time = 0;
    renderFrame(0);
    setPlaying(true, { silentRender: true });
    updateTransportUI();
    updateDataMeta(ws.rows, false);
    setDataStatus(`✓ 已恢复「${tpl.short || tpl.name}」示例数据并从头重播`, 'ok');
    showToast('已恢复示例数据', 'ok');
  }

  function syncStoryInputs() {
    const ws = currentWs();
    if (!ws || !els.storyTitle) return;
    const st = ws.story || {};
    els.storyTitle.value = st.title || '';
    els.storySubtitle.value = st.subtitle || '';
    els.storyOutroTitle.value = st.outroTitle || '';
    els.storyOutroSubtitle.value = st.outroSubtitle || '';
    els.storyWatermark.value = st.watermark || '';
  }

  function onStoryInput(field, value) {
    const ws = currentWs();
    if (!ws) return;
    ws.story[field] = value;
    renderFrame(state.time);
    if (field === 'title' || field === 'outroTitle') renderTimelineMarkers();
  }

  function buildThemeCards() {
    if (!els.themeCards) return;
    els.themeCards.innerHTML = '';
    Object.values(THEMES).forEach((th) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-card';
      btn.dataset.theme = th.id;
      btn.setAttribute('aria-pressed', 'false');
      const c = th.swatch;
      btn.innerHTML =
        `<span class="theme-card-preview" style="background:linear-gradient(135deg, ${c[0]} 0%, ${c[1]} 52%, ${c[2]} 100%)"></span>` +
        `<span class="theme-card-copy"><span class="theme-card-name">${escHtml(th.name)}</span><span class="theme-card-desc">${escHtml(th.desc || '')}</span></span>`;
      btn.addEventListener('click', () => setTheme(th.id));
      els.themeCards.appendChild(btn);
    });
  }

  function setTreemapZoom(name, opts) {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws || tpl.id !== 'treemap') return;
    const targets = tpl.focusTargets ? tpl.focusTargets(ws.model) : [];
    const valid = !!name && targets.includes(name);
    ws.options.treemapZoom = valid ? name : null;
    renderTemplateOptions();
    renderFrame(state.time);
    if (!opts || !opts.silent) showToast(valid ? `已聚焦放大：${name}` : '已返回全景视图', 'ok');
  }

  function renderTemplateOptions() {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws || !els.templateOptions) return;
    const opt = ws.options || {};
    let html = '';
    let sub = '当前模板专属视觉选项';
    if (tpl.id === 'bubble') {
      sub = '坐标系、焦点国家与运动尾迹';
      const countries = (ws.model && ws.model.countries ? ws.model.countries : []).map((c) => c.name);
      html +=
        `<div class="opt-row"><span class="opt-label">X 轴坐标尺度<small>人均 GDP 映射方式</small></span>` +
        `<div class="seg seg-sm" id="bubbleScaleToggle" role="group">` +
        `<button type="button" data-scale="log" class="${opt.bubbleScale !== 'linear' ? 'active' : ''}">对数</button>` +
        `<button type="button" data-scale="linear" class="${opt.bubbleScale === 'linear' ? 'active' : ''}">线性</button>` +
        `</div></div>`;
      html +=
        `<div class="opt-row"><span class="opt-label">焦点追踪国家<small>绘制运动尾迹与信息卡</small></span>` +
        `<select class="opt-select" id="bubbleFocusSelect">` +
        countries
          .map(
            (n) =>
              `<option value="${escHtml(n)}" ${n === opt.bubbleFocus ? 'selected' : ''}>${escHtml(n)}</option>`
          )
          .join('') +
        `</select></div>`;
      html +=
        `<div class="opt-row"><span class="opt-label">显示尾迹<small>焦点国家历史轨迹</small></span>` +
        `<button type="button" class="opt-switch ${opt.bubbleTrail !== false ? 'active' : ''}" id="bubbleTrailToggle" aria-pressed="${opt.bubbleTrail !== false}"></button></div>`;
      html += `<div class="opt-note"><b>气泡编码</b>：横轴人均 GDP（对数/线性可切），纵轴预期寿命，面积人口，颜色大洲。导演轨运镜可聚焦任意国家，数据应用后自动校验焦点是否存在。</div>`;
    } else if (tpl.id === 'sankey') {
      sub = '流向配色与结构解读';
      html += `<div class="opt-note"><b>桑基流向</b>：带宽代表流量（亿吨标准煤），节点按当年流量自动重排，来源 / 去向节点上下位置随年份平滑换位。允许自定义任意来源、去向与年份；名称含「水 / 核 / 风 / 光 / 清洁 / 可再生」的来源自动计入清洁能源占比 KPI。</div>`;
    } else if (tpl.id === 'treemap') {
      sub = '双击色块缩放与面积布局说明';
      const zoom = opt.treemapZoom && tpl.focusTargets(ws.model).includes(opt.treemapZoom) ? opt.treemapZoom : null;
      html +=
        `<div class="zoom-state"><span class="zoom-state-text">聚焦状态：<b id="treemapZoomLabel">${zoom ? escHtml(zoom) + '（已放大）' : '全景视图'}</b></span>` +
        `<button type="button" class="btn small" id="clearZoomBtn" ${zoom ? '' : 'disabled'}>返回全景</button></div>`;
      html += `<div class="opt-note"><b>交互缩放</b>：在画布上双击任意公司色块即可平滑放大聚焦，再次双击或点击「返回全景」还原；也可在导演轨添加运镜关键帧聚焦指定公司/板块。面积与市值严格成正比。</div>`;
    } else {
      sub = '折线竞速叙事说明';
      html += `<div class="opt-note"><b>折线竞速</b>：Y 轴按当前年份前 3 名自动扩展量程，右侧排名标签随数值实时滚动换位。运镜目标可在导演轨中指向任意系列；数据允许自定义任意年份与系列名称。</div>`;
    }
    els.templateOptions.innerHTML = html;
    if (els.optionsSub) els.optionsSub.textContent = sub;

    if (tpl.id === 'bubble') {
      const scaleBox = els.templateOptions.querySelector('#bubbleScaleToggle');
      if (scaleBox) {
        scaleBox.querySelectorAll('button').forEach((b) => {
          b.addEventListener('click', () => {
            ws.options.bubbleScale = b.dataset.scale === 'linear' ? 'linear' : 'log';
            renderTemplateOptions();
            renderFrame(state.time);
          });
        });
      }
      const sel = els.templateOptions.querySelector('#bubbleFocusSelect');
      if (sel) {
        sel.addEventListener('change', () => {
          ws.options.bubbleFocus = sel.value;
          renderFrame(state.time);
        });
      }
      const sw = els.templateOptions.querySelector('#bubbleTrailToggle');
      if (sw) {
        sw.addEventListener('click', () => {
          ws.options.bubbleTrail = ws.options.bubbleTrail === false;
          renderTemplateOptions();
          renderFrame(state.time);
        });
      }
    } else if (tpl.id === 'treemap') {
      const btn = els.templateOptions.querySelector('#clearZoomBtn');
      if (btn) {
        btn.addEventListener('click', () => setTreemapZoom(null));
      }
    }
  }

  function setSidebarTab(tab) {
    if (tab !== 'data' && tab !== 'visual') return;
    activeSideTab = tab;
    if (els.sidebarTabs) {
      els.sidebarTabs.querySelectorAll('.sidebar-tab').forEach((b) => {
        const active = b.dataset.tab === tab;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
    }
    if (els.panelData) els.panelData.classList.toggle('hidden', tab !== 'data');
    if (els.panelVisual) els.panelVisual.classList.toggle('hidden', tab !== 'visual');
  }

  function handleCanvasDblClick(ev) {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws || tpl.id !== 'treemap' || typeof tpl.hitTest !== 'function' || !lastEnv) return;
    if (state.exporting) return;
    if (ws.options.treemapZoom) {
      setTreemapZoom(null);
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / (rect.width || 1)) * canvas.width;
    const y = ((ev.clientY - rect.top) / (rect.height || 1)) * canvas.height;
    const hit = tpl.hitTest(lastEnv, x, y);
    if (hit && hit.name) setTreemapZoom(hit.name);
  }

  /* --------------------------- Director timeline --------------------------- */

  let dragState = null;

  const MARKER_KIND_NAME = {
    title: '片头大标题',
    focus: '智能运镜',
    milestone: '历史事件弹窗',
    outro: '片尾致谢卡',
  };
  const MARKER_TRACK_IDS = {
    title: 'trackTitle',
    focus: 'trackFocus',
    milestone: 'trackMilestone',
    outro: 'trackOutro',
  };

  function minMarkerDuration(kind) {
    if (kind === 'milestone') return 1.0;
    if (kind === 'focus') return 0.8;
    if (kind === 'title') return 0.6;
    return 0.8;
  }

  function getAllMarkers(ws) {
    if (!ws || !ws.markers) return [];
    const list = [];
    if (ws.markers.title) list.push(ws.markers.title);
    (ws.markers.focus || []).forEach((m) => list.push(m));
    (ws.markers.milestones || []).forEach((m) => list.push(m));
    if (ws.markers.outro) list.push(ws.markers.outro);
    return list;
  }

  function findMarker(ws, id) {
    return getAllMarkers(ws).find((m) => m.id === id) || null;
  }

  function clampMarkers(ws) {
    const dur = state.duration;
    getAllMarkers(ws).forEach((m) => {
      const minD = Math.min(minMarkerDuration(m.kind), dur);
      m.duration = clamp(Number(m.duration) || minD, minD, dur);
      m.start = clamp(Number(m.start) || 0, 0, Math.max(0, dur - m.duration));
      if (m.start + m.duration > dur + 1e-6) m.duration = Math.max(minD, Math.round((dur - m.start) * 100) / 100);
    });
  }

  function sortTrackMarkers(ws) {
    if (!ws || !ws.markers) return;
    (ws.markers.focus || []).sort((a, b) => a.start - b.start || String(a.id).localeCompare(String(b.id)));
    (ws.markers.milestones || []).sort((a, b) => a.start - b.start || String(a.id).localeCompare(String(b.id)));
  }

  function rescaleMarkers(ws, oldDur, newDur) {
    if (!ws || !(oldDur > 0) || Math.abs(newDur - oldDur) < 1e-9) return;
    const ratio = newDur / oldDur;
    getAllMarkers(ws).forEach((m) => {
      const minD = Math.min(minMarkerDuration(m.kind), newDur);
      m.start = clamp(Math.round(m.start * ratio * 100) / 100, 0, Math.max(0, newDur - minD));
      m.duration = clamp(Math.round(m.duration * ratio * 100) / 100, minD, newDur);
      if (m.start + m.duration > newDur + 1e-6) m.start = Math.max(0, newDur - m.duration);
    });
  }

  function ensureWorkspaceDuration(ws) {
    if (!ws) return;
    if (!ws.markerDuration) ws.markerDuration = state.duration;
    if (Math.abs(ws.markerDuration - state.duration) > 1e-6) {
      rescaleMarkers(ws, ws.markerDuration, state.duration);
      ws.markerDuration = state.duration;
    }
  }

  function nextMarkerId(ws, prefix) {
    let max = 0;
    const re = new RegExp('^' + prefix + '-(\\d+)$');
    getAllMarkers(ws).forEach((m) => {
      const hit = re.exec(String(m.id || ''));
      if (hit) max = Math.max(max, Number(hit[1]));
    });
    return prefix + '-' + (max + 1);
  }

  function fmtSecLabel(t) {
    const s = Math.round(t);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function tlPct(t) {
    return clamp(t / state.duration, 0, 1) * 100;
  }

  function tlTimeAt(clientX) {
    const r = els.tlTracks.getBoundingClientRect();
    const ratio = clamp((clientX - r.left) / Math.max(1, r.width), 0, 1);
    return ratio * state.duration;
  }

  function renderTimelineRuler() {
    if (!els.tlRuler) return;
    const dur = state.duration;
    const step = dur <= 8 ? 1 : 2;
    const ticks = [];
    for (let t = 0; t <= dur + 1e-6; t += step) ticks.push(Math.round(t * 100) / 100);
    let html = '';
    ticks.forEach((t) => {
      const p = tlPct(t);
      const align = t <= 0.001 ? 'align-left' : t >= dur - 0.001 ? 'align-right' : 'align-center';
      html += `<span class="tl-tick major ${align}" style="left:${p.toFixed(3)}%"><i></i><b>${fmtSecLabel(t)}</b></span>`;
    });
    if (step === 2) {
      for (let t = 1; t < dur - 0.01; t += 2) {
        html += `<span class="tl-tick minor" style="left:${tlPct(t).toFixed(3)}%"><i></i></span>`;
      }
    }
    els.tlRuler.innerHTML = html;
    if (els.tlGrid) {
      els.tlGrid.innerHTML = ticks
        .filter((t) => t > 0.01 && t < dur - 0.01)
        .map((t) => `<span class="tl-grid-line" style="left:${tlPct(t).toFixed(3)}%"></span>`)
        .join('');
    }
  }

  function markerLabel(ws, m, tpl) {
    if (m.kind === 'title') return '片头 · ' + (ws.story.title || '标题');
    if (m.kind === 'outro') return '片尾 · ' + (ws.story.outroTitle || '致谢卡');
    if (m.kind === 'focus') return '◎ 聚焦 · ' + (m.target || tpl.defaultFocusTarget || '焦点');
    return '◆ ' + (m.title || '事件标注');
  }

  function renderTimelineMarkers() {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws) return;
    const dur = Math.max(0.001, state.duration);
    const buckets = { title: [], focus: [], milestone: [], outro: [] };
    getAllMarkers(ws).forEach((m) => {
      if (buckets[m.kind]) buckets[m.kind].push(m);
    });
    Object.keys(buckets).forEach((kind) => {
      const trackEl = document.getElementById(MARKER_TRACK_IDS[kind]);
      if (!trackEl) return;
      trackEl.innerHTML = buckets[kind]
        .map((m) => {
          const left = clamp(m.start / dur, 0, 1) * 100;
          const width = clamp(m.duration / dur, 0.012, 1) * 100;
          const selected = state.selectedMarker === m.id;
          let tip =
            (MARKER_KIND_NAME[kind] || kind) +
            ' · ' +
            m.start.toFixed(1) +
            's → ' +
            (m.start + m.duration).toFixed(1) +
            's';
          if (kind === 'focus') tip += ' · 强度 ×' + (Number(m.strength) || 1).toFixed(1);
          if (m.desc) tip += '\n' + m.desc;
          return (
            `<div class="tl-marker kind-${kind}${selected ? ' selected' : ''}" data-id="${escHtml(m.id)}" data-kind="${kind}" style="left:${left.toFixed(3)}%;width:${width.toFixed(3)}%" title="${escHtml(tip)}">` +
            `<span class="tl-marker-text">${escHtml(markerLabel(ws, m, tpl))}</span>` +
            `<span class="tl-marker-handle" data-handle="resize" title="拖动调整持续时长"></span>` +
            `</div>`
          );
        })
        .join('');
    });
  }

  function updateDurationUI() {
    if (els.durationRange) els.durationRange.value = String(state.duration);
    if (els.durationValue) els.durationValue.textContent = state.duration.toFixed(1) + 's';
  }

  function drawEasingPreview() {
    const cv = els.easingPreview;
    if (!cv || !cv.getContext) return;
    const w = cv.width;
    const hh = cv.height;
    const c = cv.getContext('2d');
    c.clearRect(0, 0, w, hh);
    c.fillStyle = 'rgba(255,255,255,0.03)';
    c.fillRect(0, 0, w, hh);
    c.strokeStyle = 'rgba(255,255,255,0.09)';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, hh / 2 + 0.5);
    c.lineTo(w, hh / 2 + 0.5);
    c.stroke();
    const accent = (getComputedStyle(document.body).getPropertyValue('--accent') || '#3ff2ff').trim() || '#3ff2ff';
    c.strokeStyle = accent;
    c.lineWidth = 1.6;
    c.lineJoin = 'round';
    c.stroke(new Path2D(DM.easingPath(state.easing, w, hh)));
    const fn = (EASINGS[state.easing] || EASINGS.cubic).fn;
    const p = clamp(state.time / Math.max(0.001, state.duration), 0, 1);
    const padX = 4;
    const padY = 7;
    const minV = -0.28;
    const maxV = 1.3;
    const v = clamp(fn(p), minV, maxV);
    const px = padX + p * (w - padX * 2);
    const py = hh - padY - ((v - minV) / (maxV - minV)) * (hh - padY * 2);
    c.fillStyle = accent;
    c.beginPath();
    c.arc(px, py, 2.3, 0, Math.PI * 2);
    c.fill();
  }

  function updateEasingUI() {
    if (els.easingGroup) {
      els.easingGroup.querySelectorAll('button').forEach((b) => {
        const active = b.dataset.easing === state.easing;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    }
    drawEasingPreview();
  }

  function updatePlayheadUI() {
    if (!els.tlPlayhead) return;
    els.tlPlayhead.style.left = tlPct(state.time).toFixed(3) + '%';
  }

  function syncInspectorValues(m) {
    if (!m) return;
    if (els.miStart && document.activeElement !== els.miStart) els.miStart.value = m.start.toFixed(2);
    if (els.miDuration && document.activeElement !== els.miDuration) els.miDuration.value = m.duration.toFixed(2);
  }

  function renderMarkerInspector() {
    const host = els.markerInspector;
    if (!host) return;
    const tpl = currentTpl();
    const ws = currentWs();
    const m = ws && state.selectedMarker ? findMarker(ws, state.selectedMarker) : null;
    if (!ws || !tpl || !m) {
      if (state.selectedMarker) state.selectedMarker = null;
      els.miStart = null;
      els.miDuration = null;
      host.innerHTML =
        '<span class="mi-empty">点击关键帧选中编辑，拖动标记移动时间，拖右侧手柄调整时长；拖动时间尺或播放头可任意前后倒放</span>';
      return;
    }
    const minD = minMarkerDuration(m.kind);
    const targets = (tpl.focusTargets ? tpl.focusTargets(ws.model) : []) || [];
    const targetList = m.target && !targets.includes(m.target) ? [m.target].concat(targets) : targets;
    const opts = targetList
      .map((n) => `<option value="${escHtml(n)}" ${n === m.target ? 'selected' : ''}>${escHtml(n)}</option>`)
      .join('');
    const editable = m.kind === 'focus' || m.kind === 'milestone';
    let html = `<span class="mi-badge kind-${m.kind}">${MARKER_KIND_NAME[m.kind] || m.kind}</span>`;
    html += `<label class="mi-field"><span>起始</span><input type="number" id="miStart" min="0" max="${Math.max(0, state.duration - m.duration).toFixed(2)}" step="0.1" value="${m.start.toFixed(2)}"></label>`;
    html += `<label class="mi-field"><span>时长</span><input type="number" id="miDuration" min="${minD}" max="${state.duration.toFixed(2)}" step="0.1" value="${m.duration.toFixed(2)}"></label>`;
    if (m.kind === 'focus') {
      html += `<label class="mi-field"><span>聚焦目标</span><select id="miTarget">${opts}</select></label>`;
      html += `<label class="mi-field mi-range"><span>镜头强度</span><input type="range" id="miStrength" min="0.5" max="1.2" step="0.05" value="${Number(m.strength) || 1}"><b id="miStrengthVal">${(Number(m.strength) || 1).toFixed(2)}×</b></label>`;
    } else if (m.kind === 'milestone') {
      html += `<label class="mi-field mi-grow"><span>事件标题</span><input type="text" id="miTitle" maxlength="28" value="${escHtml(m.title || '')}"></label>`;
      html += `<label class="mi-field mi-grow2"><span>事件说明</span><input type="text" id="miDesc" maxlength="80" value="${escHtml(m.desc || '')}"></label>`;
      html += `<label class="mi-field"><span>引线锚点</span><select id="miTarget">${opts}</select></label>`;
    } else {
      html += `<span class="mi-hint">文案可在「视觉参数 → 叙事文案」中实时修改；这里可拖动或调整起止时间</span>`;
    }
    if (editable) {
      html += `<button type="button" class="mi-delete" id="miDelete" title="删除所选关键帧（Delete）">删除</button>`;
    }
    host.innerHTML = html;

    const startIn = host.querySelector('#miStart');
    const durIn = host.querySelector('#miDuration');
    const targetSel = host.querySelector('#miTarget');
    const strengthIn = host.querySelector('#miStrength');
    const titleIn = host.querySelector('#miTitle');
    const descIn = host.querySelector('#miDesc');
    const delBtn = host.querySelector('#miDelete');
    els.miStart = startIn;
    els.miDuration = durIn;

    const commitNumbers = () => {
      if (startIn) {
        const v = parseFloat(startIn.value);
        if (isFinite(v)) m.start = v;
      }
      if (durIn) {
        const v = parseFloat(durIn.value);
        if (isFinite(v)) m.duration = v;
      }
      const wsNow = currentWs();
      if (!wsNow) return;
      clampMarkers(wsNow);
      sortTrackMarkers(wsNow);
      refreshTiming();
      renderFrame(state.time);
      renderTimelineMarkers();
      renderMarkerInspector();
      updatePlayheadUI();
    };
    if (startIn) startIn.addEventListener('change', commitNumbers);
    if (durIn) durIn.addEventListener('change', commitNumbers);
    if (targetSel) {
      targetSel.addEventListener('change', () => {
        m.target = targetSel.value;
        refreshTiming();
        renderFrame(state.time);
        renderTimelineMarkers();
      });
    }
    if (strengthIn) {
      strengthIn.addEventListener('input', () => {
        m.strength = clamp(parseFloat(strengthIn.value) || 1, 0.5, 1.2);
        const val = host.querySelector('#miStrengthVal');
        if (val) val.textContent = m.strength.toFixed(2) + '×';
        refreshTiming();
        renderFrame(state.time);
        renderTimelineMarkers();
      });
    }
    if (titleIn) {
      titleIn.addEventListener('input', () => {
        m.title = titleIn.value;
        renderTimelineMarkers();
        renderFrame(state.time);
      });
    }
    if (descIn) {
      descIn.addEventListener('input', () => {
        m.desc = descIn.value;
        renderFrame(state.time);
      });
    }
    if (delBtn) {
      delBtn.addEventListener('click', () => deleteMarkerById(m.id));
    }
  }

  function selectMarker(id) {
    const ws = currentWs();
    if (!ws) return;
    const m = id ? findMarker(ws, id) : null;
    state.selectedMarker = m ? m.id : null;
    renderTimelineMarkers();
    renderMarkerInspector();
  }

  function addFocusMarker(start) {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws) return null;
    const dur = clamp(Math.round(state.duration * 0.16 * 20) / 20, 1.4, 3.2);
    const raw = start === undefined || start === null ? state.time - 0.15 : Number(start);
    const s = clamp(Math.round((isFinite(raw) ? raw : 0) * 20) / 20, 0, Math.max(0, state.duration - dur));
    const targets = tpl.focusTargets ? tpl.focusTargets(ws.model) : [];
    const target = targets.includes(tpl.defaultFocusTarget) ? tpl.defaultFocusTarget : targets[0] || tpl.defaultFocusTarget || '焦点';
    const m = {
      id: nextMarkerId(ws, 'focus'),
      kind: 'focus',
      start: s,
      duration: dur,
      target,
      strength: 1,
    };
    ws.markers.focus.push(m);
    sortTrackMarkers(ws);
    state.selectedMarker = m.id;
    setPlaying(false);
    refreshTiming();
    renderTimelineMarkers();
    renderMarkerInspector();
    renderFrame(state.time);
    updateTransportUI();
    showToast('已添加智能运镜关键帧，可拖动或编辑属性', 'ok');
    return m.id;
  }

  function addMilestoneMarker(start) {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws) return null;
    const dur = Math.min(2.0, state.duration);
    const raw = start === undefined || start === null ? state.time - 0.3 : Number(start);
    const s = clamp(Math.round((isFinite(raw) ? raw : 0) * 20) / 20, 0.2, Math.max(0.2, state.duration - dur));
    const targets = tpl.focusTargets ? tpl.focusTargets(ws.model) : [];
    const target = targets.includes(tpl.defaultFocusTarget) ? tpl.defaultFocusTarget : targets[0] || tpl.defaultFocusTarget || null;
    const m = {
      id: nextMarkerId(ws, 'ms'),
      kind: 'milestone',
      start: s,
      duration: dur,
      title: '关键节点 · 新事件标注',
      desc: '在下方属性面板中编辑事件标题、说明与引线锚点。',
      target,
    };
    ws.markers.milestones.push(m);
    sortTrackMarkers(ws);
    state.selectedMarker = m.id;
    setPlaying(false);
    refreshTiming();
    renderTimelineMarkers();
    renderMarkerInspector();
    renderFrame(state.time);
    updateTransportUI();
    showToast('已添加历史事件弹窗，可在属性面板编辑文案', 'ok');
    return m.id;
  }

  function deleteMarkerById(id) {
    const ws = currentWs();
    if (!ws) return false;
    const m = findMarker(ws, id);
    if (!m || (m.kind !== 'focus' && m.kind !== 'milestone')) return false;
    ws.markers.focus = (ws.markers.focus || []).filter((x) => x.id !== id);
    ws.markers.milestones = (ws.markers.milestones || []).filter((x) => x.id !== id);
    if (state.selectedMarker === id) state.selectedMarker = null;
    refreshTiming();
    renderTimelineMarkers();
    renderMarkerInspector();
    renderFrame(state.time);
    updateTransportUI();
    if (state.playing) syncAudioLive(true);
    showToast('已删除所选关键帧', 'ok');
    return true;
  }

  function updateMarker(id, patch) {
    const ws = currentWs();
    const m = findMarker(ws, id);
    if (!ws || !m || !patch) return false;
    if ('start' in patch && isFinite(Number(patch.start))) m.start = Number(patch.start);
    if ('duration' in patch && isFinite(Number(patch.duration))) m.duration = Number(patch.duration);
    if ('target' in patch && patch.target !== undefined) m.target = patch.target;
    if ('strength' in patch) m.strength = clamp(Number(patch.strength) || 1, 0.5, 1.2);
    if ('title' in patch) m.title = String(patch.title || '');
    if ('desc' in patch) m.desc = String(patch.desc || '');
    clampMarkers(ws);
    sortTrackMarkers(ws);
    refreshTiming();
    renderFrame(state.time);
    renderTimelineMarkers();
    renderMarkerInspector();
    updateTransportUI();
    if (state.playing) syncAudioLive(true);
    return true;
  }

  function renderTimelineAll() {
    updateDurationUI();
    renderTimelineRuler();
    renderTimelineMarkers();
    renderMarkerInspector();
    updateEasingUI();
    updatePlayheadUI();
  }

  function onTimelinePointerDown(ev) {
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws || state.exporting) return;
    if (ev.button !== undefined && ev.button !== 0) return;
    const target = ev.target;
    if (!target || !target.closest) return;

    const markerEl = target.closest('.tl-marker');
    if (markerEl && els.tlTracks && els.tlTracks.contains(markerEl)) {
      const m = findMarker(ws, markerEl.dataset.id);
      if (!m) return;
      ev.preventDefault();
      ev.stopPropagation();
      setPlaying(false);
      state.selectedMarker = m.id;
      if (els.tlTracks.querySelectorAll) {
        els.tlTracks.querySelectorAll('.tl-marker.selected').forEach((el) => el.classList.remove('selected'));
      }
      markerEl.classList.add('selected');
      renderMarkerInspector();
      const isResize = !!target.closest('.tl-marker-handle');
      const rect = els.tlTracks.getBoundingClientRect();
      dragState = {
        mode: isResize ? 'resize' : 'move',
        marker: m,
        el: markerEl,
        pointerId: ev.pointerId,
        startX: ev.clientX,
        origStart: m.start,
        origDur: m.duration,
        width: Math.max(1, rect.width),
      };
      try {
        els.timeline.setPointerCapture(ev.pointerId);
      } catch (err) {
        /* pointer capture is best-effort */
      }
      return;
    }

    if (target.closest('.tl-ruler') || target.closest('.tl-tracks') || target.closest('.tl-playhead')) {
      ev.preventDefault();
      setPlaying(false);
      state.scrubbing = true;
      dragState = { mode: 'scrub', pointerId: ev.pointerId };
      try {
        els.timeline.setPointerCapture(ev.pointerId);
      } catch (err) {
        /* pointer capture is best-effort */
      }
      seek(tlTimeAt(ev.clientX));
    }
  }

  function onTimelinePointerMove(ev) {
    if (!dragState || ev.pointerId !== dragState.pointerId) return;
    if (dragState.mode === 'scrub') {
      seek(tlTimeAt(ev.clientX));
      return;
    }
    const m = dragState.marker;
    const dur = state.duration;
    const dt = ((ev.clientX - dragState.startX) / dragState.width) * dur;
    if (dragState.mode === 'move') {
      m.start = clamp(Math.round((dragState.origStart + dt) * 20) / 20, 0, Math.max(0, dur - m.duration));
    } else {
      const minD = minMarkerDuration(m.kind);
      m.duration = clamp(Math.round((dragState.origDur + dt) * 20) / 20, minD, Math.max(minD, dur - m.start));
    }
    if (dragState.el) {
      dragState.el.style.left = (clamp(m.start / dur, 0, 1) * 100).toFixed(3) + '%';
      dragState.el.style.width = (clamp(m.duration / dur, 0.012, 1) * 100).toFixed(3) + '%';
    }
    refreshTiming();
    renderFrame(state.time);
    updatePlayheadUI();
    syncInspectorValues(m);
  }

  function onTimelinePointerUp(ev) {
    if (!dragState || ev.pointerId !== dragState.pointerId) return;
    const ds = dragState;
    dragState = null;
    try {
      els.timeline.releasePointerCapture(ev.pointerId);
    } catch (err) {
      /* pointer capture is best-effort */
    }
    if (ds.mode === 'scrub') {
      state.scrubbing = false;
      updateTransportUI();
      updatePlayheadUI();
      return;
    }
    const ws = currentWs();
    if (!ws) return;
    clampMarkers(ws);
    sortTrackMarkers(ws);
    refreshTiming();
    renderFrame(state.time);
    renderTimelineMarkers();
    renderMarkerInspector();
    updateTransportUI();
  }

  function bindDirector() {
    if (els.durationRange) {
      els.durationRange.addEventListener('input', () => setDuration(parseFloat(els.durationRange.value)));
    }
    if (els.easingGroup) {
      els.easingGroup.querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => setEasing(b.dataset.easing));
      });
    }
    if (els.addFocusBtn) els.addFocusBtn.addEventListener('click', () => addFocusMarker());
    if (els.addMilestoneBtn) els.addMilestoneBtn.addEventListener('click', () => addMilestoneMarker());
    if (els.timeline) {
      els.timeline.addEventListener('pointerdown', onTimelinePointerDown);
      els.timeline.addEventListener('pointermove', onTimelinePointerMove);
      els.timeline.addEventListener('pointerup', onTimelinePointerUp);
      els.timeline.addEventListener('pointercancel', onTimelinePointerUp);
    }
  }

  /* ------------------------------ DOM build ------------------------------- */

  function buildTemplateTabs() {
    const tabs = DM.listTemplates().sort((a, b) => (a.order || 99) - (b.order || 99));
    els.templateTabs.innerHTML = '';
    tabs.forEach((tpl, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'template-tab';
      btn.dataset.template = tpl.id;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-pressed', 'false');
      btn.title = tpl.description;
      btn.innerHTML =
        `<span class="tab-icon">${ICONS[tpl.id] || ''}</span>` +
        `<span class="tab-copy"><span class="tab-name">${tpl.short || tpl.name}</span><span class="tab-en">${tpl.en || ''}</span></span>` +
        `<span class="tab-idx">0${idx + 1}</span>`;
      btn.addEventListener('click', () => setTemplate(tpl.id));
      els.templateTabs.appendChild(btn);
    });
    if (tabs.length) {
      document.querySelectorAll('#templateTabs .template-tab').forEach((b) => {
        const active = b.dataset.template === state.templateId;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      });
    }
  }

  function buildThemeSwatches() {
    els.themeSwatches.innerHTML = '';
    Object.values(THEMES).forEach((th) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-swatch';
      btn.dataset.theme = th.id;
      btn.title = `${th.name} · ${th.desc}`;
      btn.setAttribute('aria-label', `${th.name}（${th.desc}）`);
      btn.setAttribute('aria-pressed', 'false');
      const c = th.swatch;
      btn.innerHTML =
        `<span class="swatch-orb" style="background:linear-gradient(135deg, ${c[0]} 0%, ${c[1]} 48%, ${c[2]} 100%)">` +
        `<span class="swatch-dot" style="background:${c[3]}"></span></span>`;
      btn.addEventListener('click', () => setTheme(th.id));
      els.themeSwatches.appendChild(btn);
    });
  }

  function bindControls() {
    els.playBtn.addEventListener('click', () => setPlaying(!state.playing));
    els.restartBtn.addEventListener('click', () => {
      seek(0);
      setPlaying(true, { silentRender: true });
    });
    els.prevFrameBtn.addEventListener('click', () => nudgeFrame(-1));
    els.nextFrameBtn.addEventListener('click', () => nudgeFrame(1));

    els.scrubber.addEventListener('pointerdown', () => {
      state.scrubbing = true;
      syncAudioLive(true);
    });
    const endScrub = () => {
      if (!state.scrubbing) return;
      state.scrubbing = false;
      updateTransportUI();
      syncAudioLive(true);
    };
    els.scrubber.addEventListener('input', () => {
      state.time = clamp(Number(els.scrubber.value) || 0, 0, state.duration);
      els.scrubber.style.setProperty('--pct', `${(state.time / state.duration) * 100}%`);
      renderFrame(state.time);
      els.timeCurrent.textContent = fmtTime(state.time, true);
      lastTimeText = els.timeCurrent.textContent;
      if (state.playing && state.scrubbing) syncAudioLive(true);
    });
    els.scrubber.addEventListener('change', endScrub);
    els.scrubber.addEventListener('pointerup', endScrub);
    els.scrubber.addEventListener('pointercancel', endScrub);

    els.loopBtn.addEventListener('click', () => {
      state.loop = !state.loop;
      updateTransportUI();
      if (state.playing) syncAudioLive(true);
    });

    document.querySelectorAll('#speedGroup button').forEach((b) => {
      b.addEventListener('click', () => {
        state.speed = Number(b.dataset.speed);
        updateTransportUI();
        if (state.playing) syncAudioLive(true);
      });
    });

    if (els.muteBtn) {
      els.muteBtn.addEventListener('click', () => {
        toggleMute();
        updateTransportUI();
      });
    }
    if (els.volumeRange) {
      els.volumeRange.addEventListener('input', () => {
        setVolume(parseFloat(els.volumeRange.value));
      });
    }

    els.aspectToggle.querySelectorAll('button').forEach((b) => {
      b.addEventListener('click', () => setAspect(b.dataset.aspect));
    });

    if (els.sidebarTabs) {
      els.sidebarTabs.querySelectorAll('.sidebar-tab').forEach((b) => {
        b.addEventListener('click', () => setSidebarTab(b.dataset.tab));
      });
    }
    if (els.editorModeToggle) {
      els.editorModeToggle.querySelectorAll('button').forEach((b) => {
        b.addEventListener('click', () => setEditorMode(b.dataset.mode));
      });
    }
    if (els.dataEditor) {
      els.dataEditor.addEventListener('input', () => {
        const ws = currentWs();
        if (!ws) return;
        ws.draft = { mode: ws.editorMode, text: els.dataEditor.value };
        updateDataMeta(null, true);
        setDataStatus('有未应用的修改 · 点击「应用并重播」生效', '');
      });
    }
    if (els.applyDataBtn) els.applyDataBtn.addEventListener('click', () => applyDataFromEditor());
    if (els.resetDataBtn) els.resetDataBtn.addEventListener('click', () => resetSampleData());

    const storyBindings = [
      ['storyTitle', 'title'],
      ['storySubtitle', 'subtitle'],
      ['storyOutroTitle', 'outroTitle'],
      ['storyOutroSubtitle', 'outroSubtitle'],
      ['storyWatermark', 'watermark'],
    ];
    storyBindings.forEach(([elKey, field]) => {
      const input = els[elKey];
      if (input) input.addEventListener('input', () => onStoryInput(field, input.value));
    });

    if (canvas) canvas.addEventListener('dblclick', handleCanvasDblClick);

    document.addEventListener('keydown', (ev) => {
      if (exportModalOpen()) {
        if (ev.code === 'Escape') {
          ev.preventDefault();
          closeExportModal();
        }
        return;
      }
      const tag = (ev.target && ev.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (ev.target && ev.target.isContentEditable)) return;
      if (ev.code === 'Space') {
        ev.preventDefault();
        setPlaying(!state.playing);
      } else if (ev.code === 'ArrowLeft') {
        ev.preventDefault();
        nudgeFrame(-1);
      } else if (ev.code === 'ArrowRight') {
        ev.preventDefault();
        nudgeFrame(1);
      } else if (ev.code === 'Home') {
        ev.preventDefault();
        seek(0);
      } else if (ev.code === 'Delete' || ev.code === 'Backspace') {
        if (state.selectedMarker) {
          ev.preventDefault();
          deleteMarkerById(state.selectedMarker);
        }
      } else if (ev.code === 'Escape') {
        if (state.selectedMarker) {
          state.selectedMarker = null;
          renderTimelineMarkers();
          renderMarkerInspector();
        }
      } else if (ev.code === 'KeyM') {
        ev.preventDefault();
        toggleMute();
      }
    });
  }

  function frameLoop(now) {
    const dt = Math.min(0.08, Math.max(0, (now - lastTick) / 1000));
    lastTick = now;
    if (state.playing && !state.scrubbing && !state.exporting) {
      let next = state.time + dt * state.speed;
      if (next >= state.duration) {
        if (state.loop) {
          next = state.duration > 0 ? next % state.duration : 0;
          if (typeof window.__dmOnLoop === 'function') window.__dmOnLoop(next);
        } else {
          next = state.duration;
          state.playing = false;
          updateTransportUI();
        }
      }
      state.time = next;
      renderFrame(state.time);
      updateTransportUI();
    }
    window.requestAnimationFrame(frameLoop);
  }

  /* ------------------------------ Export pipeline --------------------------- */

  function formatBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return `${v} B`;
    if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`;
    return `${(v / 1048576).toFixed(2)} MB`;
  }

  function formatStamp(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  function exportModalOpen() {
    return !!(els.exportModal && !els.exportModal.classList.contains('hidden'));
  }

  function exportPlan() {
    const tpl = currentTpl();
    const aspect = ASPECTS[state.aspect];
    const theme = THEMES[state.themeId] || { name: state.themeId };
    const fps = FPS;
    const duration = state.duration;
    const totalFrames = Math.max(1, Math.round(duration * fps));
    let audioLabel = '静音模式（静音音轨）';
    if (state.audioEnabled && state.sfxEnabled) audioLabel = 'BGM 120 BPM + 关键帧音效';
    else if (state.audioEnabled) audioLabel = '仅 BGM 120 BPM';
    else if (state.sfxEnabled) audioLabel = '仅关键帧音效';
    return {
      template: tpl ? tpl.short || tpl.name : '—',
      theme: theme.name,
      aspect: state.aspect,
      width: aspect.w,
      height: aspect.h,
      duration,
      fps,
      totalFrames,
      audioLabel,
      audioOn: !!(state.audioEnabled || state.sfxEnabled),
      bgm: !!state.audioEnabled,
      sfx: !!state.sfxEnabled,
      templateId: state.templateId,
    };
  }

  function renderExportSummary() {
    const plan = exportPlan();
    if (els.exSumTemplate) els.exSumTemplate.textContent = plan.template;
    if (els.exSumTheme) els.exSumTheme.textContent = plan.theme;
    if (els.exSumAspect) els.exSumAspect.textContent = `${plan.width}×${plan.height} · ${plan.aspect}`;
    if (els.exSumDuration) els.exSumDuration.textContent = `${plan.duration.toFixed(1)}s · ${plan.totalFrames} 帧 @${plan.fps}fps`;
    if (els.exSumAudio) els.exSumAudio.textContent = plan.audioLabel;
  }

  function updateExportProgressUI(le) {
    const total = Math.max(1, Number(le.totalFrames) || 1);
    const frame = clamp(Number(le.frame) || 0, 0, total);
    const pct = clamp(Number(le.progress) || 0, 0, 1) * 100;
    els.exportPercent.textContent = `${Math.round(pct)}%`;
    els.exportBarFill.style.width = `${pct.toFixed(1)}%`;
    els.exportProgressBar.setAttribute('aria-valuenow', String(Math.round(pct)));
    els.exportFrameText.textContent = `${frame} / ${total} 帧`;
    els.exportElapsedText.textContent = `${((Number(le.elapsedMs) || 0) / 1000).toFixed(1)}s`;
    if (le.status === 'done') {
      els.exportSpeedText.textContent = `${(Number(le.speedFps) || le.fps || FPS).toFixed(1)} fps`;
      els.exportSizeText.textContent = formatBytes(le.bytes || 0);
    } else {
      const sp = Number(le.speedFps) || 0;
      els.exportSpeedText.textContent = sp > 0.05 ? `${sp.toFixed(1)} fps` : '— fps';
      els.exportSizeText.textContent = le.bytes ? formatBytes(le.bytes) : '—';
    }
  }

  function setExportShareHint(msg, tone) {
    if (!els.exportShareHint) return;
    els.exportShareHint.textContent = msg || '';
    els.exportShareHint.className = 'ex-share-hint' + (tone === 'ok' ? ' ok' : tone === 'warn' ? ' warn' : '');
  }

  function renderExportIdleUI() {
    const plan = exportPlan();
    els.exportModal.dataset.state = 'idle';
    els.exportPlaceholder.classList.remove('hidden');
    els.exportLiveCanvas.classList.add('hidden');
    els.exportPreview.classList.add('hidden');
    els.exportResult.classList.add('hidden');
    els.exportStartBtn.classList.remove('hidden');
    els.exportCancelBtn.classList.add('hidden');
    els.exportAgainBtn.classList.add('hidden');
    els.exportAgainBtn.textContent = '重新导出';
    els.exportPreviewStage.dataset.aspect = state.aspect;
    els.exportPreviewBadge.textContent = '等待渲染';
    els.exportPreviewHint.textContent = '导出完成后可在此立即回放';
    els.exportStatusText.textContent = '就绪 · 点击开始渲染';
    els.exportPercent.textContent = '0%';
    els.exportBarFill.style.width = '0%';
    els.exportProgressBar.setAttribute('aria-valuenow', '0');
    els.exportFrameText.textContent = `0 / ${plan.totalFrames} 帧`;
    els.exportElapsedText.textContent = '0.0s';
    els.exportSpeedText.textContent = '— fps';
    els.exportSizeText.textContent = '—';
    els.exportDownloadBtn.setAttribute('aria-disabled', 'true');
    setExportShareHint('', '');
  }

  function renderExportRenderUI(plan) {
    if (els.exportPreview && !els.exportPreview.paused) {
      try {
        els.exportPreview.pause();
      } catch (e) {
        /* ignore */
      }
    }
    els.exportModal.dataset.state = 'rendering';
    els.exportPlaceholder.classList.add('hidden');
    els.exportLiveCanvas.classList.remove('hidden');
    els.exportPreview.classList.add('hidden');
    els.exportResult.classList.add('hidden');
    els.exportStartBtn.classList.add('hidden');
    els.exportCancelBtn.classList.remove('hidden');
    els.exportAgainBtn.classList.add('hidden');
    els.exportAgainBtn.textContent = '重新导出';
    els.exportPreviewStage.dataset.aspect = plan.aspect;
    els.exportPreviewBadge.textContent = '逐帧渲染中';
    els.exportPreviewHint.textContent = '确定性帧采样 · 同步混入 Web Audio 音轨';
    els.exportStatusText.textContent = '逐帧渲染中 · 正在合成 BGM 与关键帧音效';
    els.exportPercent.textContent = '0%';
    els.exportBarFill.style.width = '0%';
    els.exportProgressBar.setAttribute('aria-valuenow', '0');
    els.exportFrameText.textContent = `0 / ${plan.totalFrames} 帧`;
    els.exportElapsedText.textContent = '0.0s';
    els.exportSpeedText.textContent = '— fps';
    els.exportSizeText.textContent = '—';
    els.exportDownloadBtn.setAttribute('aria-disabled', 'true');
    setExportShareHint('', '');
  }

  function renderExportDoneUI(le) {
    els.exportModal.dataset.state = 'done';
    els.exportPlaceholder.classList.add('hidden');
    els.exportLiveCanvas.classList.add('hidden');
    els.exportPreview.classList.remove('hidden');
    els.exportPreviewStage.dataset.aspect = le.aspect || state.aspect;
    els.exportResult.classList.remove('hidden');
    els.exportStartBtn.classList.add('hidden');
    els.exportCancelBtn.classList.add('hidden');
    els.exportAgainBtn.classList.remove('hidden');
    els.exportAgainBtn.textContent = '重新导出';
    els.exportPreviewBadge.textContent = '✓ 导出完成';
    els.exportPreviewHint.textContent = `${le.width}×${le.height} · ${Number(le.duration).toFixed(1)}s · ${formatBytes(le.bytes)}`;
    els.exportStatusText.textContent = `导出完成 · ${le.frames} 帧 · 耗时 ${((le.elapsedMs || 0) / 1000).toFixed(1)}s`;
    updateExportProgressUI(le);
    els.exportFileName.textContent = le.filename;
    els.exportFileMeta.textContent = `${le.width}×${le.height} · ${Number(le.duration).toFixed(1)}s · ${le.fps}fps · ${le.frames} 帧 · ${formatBytes(le.bytes)} · ${le.mime || 'video/webm'}`;
    if (le.poster) els.exportPreview.setAttribute('poster', le.poster);
    if (els.exportPreview.getAttribute('src') !== le.url) {
      delete els.exportPreview.dataset.spinNudged;
      delete els.exportPreview.dataset.spinCleared;
      els.exportPreview.src = le.url;
      try {
        els.exportPreview.load();
      } catch (e) {
        /* ignore */
      }
    }
    els.exportDownloadBtn.href = le.url;
    els.exportDownloadBtn.setAttribute('download', le.filename);
    els.exportDownloadBtn.setAttribute('aria-disabled', 'false');
    setExportShareHint('', '');
  }

  function renderExportCancelledUI(le) {
    els.exportModal.dataset.state = 'cancelled';
    els.exportPlaceholder.classList.remove('hidden');
    els.exportLiveCanvas.classList.add('hidden');
    els.exportPreview.classList.add('hidden');
    els.exportResult.classList.add('hidden');
    els.exportStartBtn.classList.add('hidden');
    els.exportCancelBtn.classList.add('hidden');
    els.exportAgainBtn.classList.remove('hidden');
    els.exportAgainBtn.textContent = '重新导出';
    els.exportPreviewBadge.textContent = '已取消';
    els.exportPreviewHint.textContent = '未生成成片，可点击「重新导出」再试一次';
    els.exportStatusText.textContent = `已取消渲染 · 已渲染 ${le.frame} / ${le.totalFrames} 帧`;
    updateExportProgressUI(le);
    els.exportDownloadBtn.setAttribute('aria-disabled', 'true');
    setExportShareHint('', '');
  }

  function renderExportErrorUI(le) {
    els.exportModal.dataset.state = 'error';
    els.exportPlaceholder.classList.remove('hidden');
    els.exportLiveCanvas.classList.add('hidden');
    els.exportPreview.classList.add('hidden');
    els.exportResult.classList.add('hidden');
    els.exportStartBtn.classList.add('hidden');
    els.exportCancelBtn.classList.add('hidden');
    els.exportAgainBtn.classList.remove('hidden');
    els.exportAgainBtn.textContent = '重新导出';
    els.exportPreviewBadge.textContent = '导出失败';
    els.exportPreviewHint.textContent = '当前环境未能完成编码，请重试或更换浏览器';
    els.exportStatusText.textContent = `导出失败：${le.error || '未知错误'}`;
    updateExportProgressUI(le);
    els.exportDownloadBtn.setAttribute('aria-disabled', 'true');
    setExportShareHint('', '');
  }

  function copyLivePreview() {
    const lc = els.exportLiveCanvas;
    if (!lc || !canvas) return;
    const w = canvas.width;
    const h = canvas.height;
    if (lc.width !== w || lc.height !== h) {
      lc.width = w;
      lc.height = h;
    }
    const c2 = lc.getContext('2d');
    if (c2) {
      c2.setTransform(1, 0, 0, 1, 0, 0);
      c2.clearRect(0, 0, w, h);
      c2.drawImage(canvas, 0, 0);
    }
  }

  function openExportModal() {
    if (state.exporting) return false;
    if (exportModalOpen()) return true;
    if (state.playing) setPlaying(false);
    els.exportModal.classList.remove('hidden');
    els.exportModal.setAttribute('aria-hidden', 'false');
    document.body.classList.add('export-modal-open');
    renderExportSummary();
    const le = state.lastExport;
    if (le && le.status === 'done' && le.url) renderExportDoneUI(le);
    else if (le && le.status === 'cancelled') renderExportCancelledUI(le);
    else if (le && le.status === 'error') renderExportErrorUI(le);
    else renderExportIdleUI();
    return true;
  }

  function closeExportModal() {
    if (!exportModalOpen()) return true;
    if (state.exporting) return false;
    els.exportModal.classList.add('hidden');
    els.exportModal.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('export-modal-open');
    if (els.exportPreview && !els.exportPreview.paused) {
      try {
        els.exportPreview.pause();
      } catch (e) {
        /* ignore */
      }
    }
    return true;
  }

  function finishExportRestore() {
    state.time = 0;
    renderFrame(0);
    updateTransportUI();
    if (typeof window.__dmOnExportState === 'function') window.__dmOnExportState(state.lastExport);
  }

  function startExport() {
    if (state.exporting) return Promise.resolve(getExportState());
    const tpl = currentTpl();
    const ws = currentWs();
    if (!tpl || !ws) return Promise.resolve({ status: 'error', error: '缺少当前模板数据' });
    const plan = exportPlan();
    if (!DM.Exporter || !DM.Exporter.isSupported()) {
      const failed = { status: 'error', error: '当前浏览器不支持 MediaRecorder 或 canvas.captureStream 导出', totalFrames: plan.totalFrames, frame: 0, progress: 0, elapsedMs: 0, fps: plan.fps, width: plan.width, height: plan.height, duration: plan.duration, aspect: plan.aspect };
      state.lastExport = failed;
      if (!exportModalOpen()) openExportModal();
      renderExportErrorUI(failed);
      showToast('导出失败：当前浏览器不支持视频编码', 'error');
      return Promise.resolve(failed);
    }
    if (state.playing) setPlaying(false);
    else syncAudioLive(true);
    if (!exportModalOpen()) {
      els.exportModal.classList.remove('hidden');
      els.exportModal.setAttribute('aria-hidden', 'false');
      document.body.classList.add('export-modal-open');
    }
    if (state.lastExport && state.lastExport.url) {
      try {
        URL.revokeObjectURL(state.lastExport.url);
      } catch (e) {
        /* ignore */
      }
    }
    renderExportSummary();
    renderExportRenderUI(plan);
    state.exporting = true;
    document.body.classList.add('is-exporting');
    if (els.exportBtn) els.exportBtn.disabled = true;
    const startedAt = Date.now();
    const le = {
      status: 'rendering',
      progress: 0,
      frame: 0,
      frames: 0,
      currentFrame: 0,
      totalFrames: plan.totalFrames,
      fps: plan.fps,
      width: plan.width,
      height: plan.height,
      duration: plan.duration,
      aspect: plan.aspect,
      templateId: plan.templateId,
      templateName: plan.template,
      themeName: plan.theme,
      startedAt,
      elapsedMs: 0,
      etaMs: Math.round(plan.duration * 1000),
      speedFps: 0,
      bytes: 0,
      mime: null,
      url: null,
      blob: null,
      filename: null,
      hasAudio: plan.audioOn,
      audioSteps: 0,
      audioCues: 0,
      poster: '',
    };
    state.lastExport = le;
    els.exportLiveCanvas.width = plan.width;
    els.exportLiveCanvas.height = plan.height;
    renderFrame(0);
    try {
      le.poster = canvas.toDataURL('image/jpeg', 0.82);
    } catch (e1) {
      le.poster = '';
    }
    copyLivePreview();
    if (typeof window.__dmOnExportState === 'function') window.__dmOnExportState(le);
    const failSafe = (err) => {
      const msg = err && err.message ? err.message : String(err);
      const failed = Object.assign({}, le, { status: 'error', error: msg, elapsedMs: Date.now() - startedAt });
      state.lastExport = failed;
      state.exporting = false;
      document.body.classList.remove('is-exporting');
      if (els.exportBtn) els.exportBtn.disabled = false;
      renderExportErrorUI(failed);
      finishExportRestore();
      showToast('导出失败：' + msg, 'error');
      return failed;
    };
    return DM.Exporter.exportVideo({
      canvas,
      duration: plan.duration,
      fps: plan.fps,
      markers: ws.markers,
      volume: state.volume,
      bgmEnabled: state.audioEnabled,
      sfxEnabled: state.sfxEnabled,
      renderFrame: (t) => renderFrame(t),
      onProgress: (p) => {
        if (state.lastExport !== le) return;
        le.progress = clamp(p.progress || 0, 0, 1);
        le.frame = p.frame;
        le.frames = p.frame;
        le.currentFrame = p.frame;
        le.elapsedMs = p.elapsedMs;
        le.etaMs = p.etaMs;
        le.speedFps = p.speedFps;
        le.audioSteps = p.audioSteps || 0;
        le.audioCues = p.audioCues || 0;
        updateExportProgressUI(le);
      },
      onFrame: () => {
        copyLivePreview();
      },
    }).then(
      (res) => {
        if (res && res.cancelled) {
          const cancelled = Object.assign({}, le, {
            status: 'cancelled',
            frame: res.frames,
            frames: res.frames,
            currentFrame: res.frames,
            progress: clamp(res.frames / Math.max(1, res.totalFrames), 0, 1),
            elapsedMs: res.elapsedMs,
            etaMs: 0,
            speedFps: 0,
          });
          state.lastExport = cancelled;
          state.exporting = false;
          document.body.classList.remove('is-exporting');
          if (els.exportBtn) els.exportBtn.disabled = false;
          renderExportCancelledUI(cancelled);
          finishExportRestore();
          showToast('已取消渲染导出', '');
          return cancelled;
        }
        let url = '';
        try {
          url = URL.createObjectURL(res.blob);
        } catch (e) {
          url = '';
        }
        const filename = `datamotion-${plan.templateId}-${String(plan.aspect).replace(':', 'x')}-${formatStamp(new Date())}.webm`;
        const speed = res.renderMs > 0 ? res.frames / (res.renderMs / 1000) : res.fps;
        const done = {
          status: 'done',
          progress: 1,
          frame: res.frames,
          frames: res.frames,
          currentFrame: res.frames,
          totalFrames: res.totalFrames,
          fps: res.fps,
          width: res.width,
          height: res.height,
          duration: res.duration,
          aspect: plan.aspect,
          templateId: plan.templateId,
          templateName: plan.template,
          themeName: plan.theme,
          startedAt,
          elapsedMs: res.elapsedMs,
          renderMs: res.renderMs,
          etaMs: 0,
          speedFps: speed,
          bytes: res.bytes,
          mime: res.mime,
          recorderMime: res.recorderMime,
          url,
          blob: res.blob,
          filename,
          hasAudio: res.hasAudio,
          audioSteps: res.audioSteps,
          audioCues: res.audioCues,
          audioCueKinds: res.audioCueKinds,
          sampleRate: res.sampleRate,
          poster: le.poster || '',
        };
        state.lastExport = done;
        state.exporting = false;
        document.body.classList.remove('is-exporting');
        if (els.exportBtn) els.exportBtn.disabled = false;
        renderExportDoneUI(done);
        finishExportRestore();
        showToast(`成片导出完成 · ${formatBytes(done.bytes)} · 耗时 ${(done.elapsedMs / 1000).toFixed(1)}s`, 'ok');
        return done;
      },
      (err) => failSafe(err)
    );
  }

  function cancelExport() {
    if (!state.exporting || !DM.Exporter) return false;
    return DM.Exporter.cancel();
  }

  function getExportState() {
    const le = state.lastExport;
    const plan = exportPlan();
    return {
      exporting: !!state.exporting,
      status: le ? le.status : 'idle',
      progress: le && typeof le.progress === 'number' ? le.progress : 0,
      frame: le && le.frame !== undefined ? le.frame : 0,
      currentFrame: le && le.currentFrame !== undefined ? le.currentFrame : 0,
      totalFrames: le && le.totalFrames ? le.totalFrames : plan.totalFrames,
      fps: le && le.fps ? le.fps : FPS,
      duration: le && le.duration ? le.duration : state.duration,
      width: le && le.width ? le.width : plan.width,
      height: le && le.height ? le.height : plan.height,
      elapsedMs: le && le.elapsedMs ? le.elapsedMs : 0,
      etaMs: le && le.etaMs ? le.etaMs : 0,
      speedFps: le && le.speedFps ? le.speedFps : 0,
      filename: le && le.filename ? le.filename : null,
      bytes: le && le.bytes ? le.bytes : 0,
      mime: le && le.mime ? le.mime : null,
      recorderMime: le && le.recorderMime ? le.recorderMime : null,
      url: le && le.url ? le.url : null,
      hasAudio: le ? !!le.hasAudio : false,
      audioSteps: le && le.audioSteps ? le.audioSteps : 0,
      audioCues: le && le.audioCues ? le.audioCues : 0,
      error: le && le.error ? le.error : null,
      modalOpen: exportModalOpen(),
      exporter: DM.Exporter ? DM.Exporter.getState() : null,
    };
  }

  async function shareExport() {
    const le = state.lastExport;
    if (!le || le.status !== 'done' || !le.blob) {
      setExportShareHint('请先完成一次成片渲染，再分享成片', 'warn');
      return { ok: false, method: 'none', message: 'no finished export', filename: null };
    }
    const text = `DataMotion Studio 成片 · ${le.filename} · ${le.width}×${le.height} · ${Number(le.duration).toFixed(1)}s · ${formatBytes(le.bytes)}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && typeof File === 'function') {
      try {
        const file = new File([le.blob], le.filename, { type: le.mime || 'video/webm' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: 'DataMotion Studio 成片', text });
          const msg = '已调起系统分享面板，可直接发送 .webm 成片';
          setExportShareHint(msg, 'ok');
          return { ok: true, method: 'web-share', message: msg, filename: le.filename };
        }
      } catch (err) {
        if (err && err.name === 'AbortError') {
          const msg = '已取消系统分享';
          setExportShareHint(msg, '');
          return { ok: false, method: 'abort', message: msg, filename: le.filename };
        }
        /* fall through to clipboard fallback */
      }
    }
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        const msg = '已复制成片信息，可粘贴分享；文件请使用「下载 .webm」发送';
        setExportShareHint(msg, 'ok');
        return { ok: true, method: 'clipboard', message: msg, filename: le.filename };
      }
      throw new Error('clipboard unavailable');
    } catch (e) {
      const msg = '当前环境不支持系统分享，请点击「下载 .webm」保存后发送；成片信息：' + text;
      setExportShareHint(msg, 'warn');
      return { ok: false, method: 'manual', message: msg, filename: le.filename };
    }
  }

  function bindExportUI() {
    if (els.exportBtn) els.exportBtn.addEventListener('click', () => openExportModal());
    if (els.exportCloseBtn) els.exportCloseBtn.addEventListener('click', () => closeExportModal());
    if (els.exportBackdrop) els.exportBackdrop.addEventListener('click', () => closeExportModal());
    if (els.exportStartBtn) els.exportStartBtn.addEventListener('click', () => { startExport(); });
    if (els.exportAgainBtn) els.exportAgainBtn.addEventListener('click', () => { startExport(); });
    if (els.exportCancelBtn) els.exportCancelBtn.addEventListener('click', () => { cancelExport(); });
    if (els.exportShareBtn) els.exportShareBtn.addEventListener('click', () => { shareExport(); });
    if (els.exportDownloadBtn) {
      els.exportDownloadBtn.addEventListener('click', (ev) => {
        const le = state.lastExport;
        if (!le || le.status !== 'done' || !le.url) {
          ev.preventDefault();
          showToast('请先完成一次成片渲染，再下载 .webm', '');
          return;
        }
        showToast('开始下载 ' + le.filename, 'ok');
      });
    }
    if (els.exportPreview) {
      els.exportPreview.addEventListener('loadedmetadata', () => {
        const v = els.exportPreview;
        try {
          if (!isFinite(v.duration)) {
            /* Fallback for browsers whose MediaRecorder output omits the Segment duration. */
            v.currentTime = 1e7;
          } else if (v.duration > 0.15 && !v.dataset.spinNudged) {
            /* Nudge a hair past 0 once so Chromium decodes & presents a real first frame
               (keeps the native loading spinner from sitting on top of the poster). */
            v.dataset.spinNudged = '1';
            v.currentTime = Math.min(0.04, v.duration * 0.01);
          }
        } catch (e) {
          /* metadata probing is best-effort */
        }
      });
      els.exportPreview.addEventListener('seeked', () => {
        const v = els.exportPreview;
        if (v.dataset.spinNudged === '1' && !v.dataset.spinCleared && v.currentTime > 0 && v.currentTime < 0.3) {
          v.dataset.spinCleared = '1';
          try {
            v.currentTime = 0;
          } catch (e3) {
            /* resetting to the poster frame is best-effort */
          }
        }
      });
      els.exportPreview.addEventListener('durationchange', () => {
        const v = els.exportPreview;
        if (isFinite(v.duration) && v.duration > 0.1 && v.currentTime > 1) {
          try {
            v.currentTime = Math.min(0.06, Math.max(0, v.duration - 0.01));
          } catch (e2) {
            /* seeking a fresh blob is best-effort */
          }
        }
      });
    }
  }

  /* -------------------------------- Boot ----------------------------------- */

  function init() {
    els.templateTabs = $('#templateTabs');
    els.themeSwatches = $('#themeSwatches');
    els.themeCurrent = $('#themeCurrent');
    els.aspectToggle = $('#aspectToggle');
    els.canvasFrame = $('#canvasFrame');
    els.stageBadge = $('#stageBadge');
    els.stageBadgeText = $('#stageBadgeText');
    els.playBtn = $('#playBtn');
    els.restartBtn = $('#restartBtn');
    els.prevFrameBtn = $('#prevFrameBtn');
    els.nextFrameBtn = $('#nextFrameBtn');
    els.timeCurrent = $('#timeCurrent');
    els.timeTotal = $('#timeTotal');
    els.scrubber = $('#scrubber');
    els.loopBtn = $('#loopBtn');
    els.speedGroup = $('#speedGroup');
    els.resPill = $('#resPill');
    els.sidebarTabs = $('#sidebarTabs');
    els.panelData = $('#panelData');
    els.panelVisual = $('#panelVisual');
    els.editorModeToggle = $('#editorModeToggle');
    els.dataEditor = $('#dataEditor');
    els.schemaCols = $('#schemaCols');
    els.schemaHint = $('#schemaHint');
    els.editorFile = $('#editorFile');
    els.dataMeta = $('#dataMeta');
    els.dataStatus = $('#dataStatus');
    els.applyDataBtn = $('#applyDataBtn');
    els.resetDataBtn = $('#resetDataBtn');
    els.templateOptions = $('#templateOptions');
    els.optionsSub = $('#optionsSub');
    els.storyTitle = $('#storyTitle');
    els.storySubtitle = $('#storySubtitle');
    els.storyOutroTitle = $('#storyOutroTitle');
    els.storyOutroSubtitle = $('#storyOutroSubtitle');
    els.storyWatermark = $('#storyWatermark');
    els.themeCards = $('#themeCards');
    els.toastRoot = $('#toastRoot');
    els.timeline = $('#timeline');
    els.tlMain = $('#tlMain');
    els.tlRuler = $('#tlRuler');
    els.tlTracks = $('#tlTracks');
    els.tlGrid = $('#tlGrid');
    els.tlPlayhead = $('#tlPlayhead');
    els.durationRange = $('#durationRange');
    els.durationValue = $('#durationValue');
    els.easingGroup = $('#easingGroup');
    els.easingPreview = $('#easingPreview');
    els.addFocusBtn = $('#addFocusBtn');
    els.addMilestoneBtn = $('#addMilestoneBtn');
    els.markerInspector = $('#markerInspector');
    els.muteBtn = $('#muteBtn');
    els.volumeRange = $('#volumeRange');
    els.audioGroup = $('#audioGroup');
    els.exportBtn = $('#exportBtn');
    els.exportModal = $('#exportModal');
    els.exportBackdrop = $('#exportBackdrop');
    els.exportCloseBtn = $('#exportCloseBtn');
    els.exportPreviewStage = $('#exportPreviewStage');
    els.exportPlaceholder = $('#exportPlaceholder');
    els.exportLiveCanvas = $('#exportLiveCanvas');
    els.exportPreview = $('#exportPreview');
    els.exportPreviewBadge = $('#exportPreviewBadge');
    els.exportPreviewHint = $('#exportPreviewHint');
    els.exSumTemplate = $('#exSumTemplate');
    els.exSumTheme = $('#exSumTheme');
    els.exSumAspect = $('#exSumAspect');
    els.exSumDuration = $('#exSumDuration');
    els.exSumAudio = $('#exSumAudio');
    els.exportProgressBox = $('#exportProgressBox');
    els.exportStatusText = $('#exportStatusText');
    els.exportPercent = $('#exportPercent');
    els.exportProgressBar = $('#exportProgressBar');
    els.exportBarFill = $('#exportBarFill');
    els.exportFrameText = $('#exportFrameText');
    els.exportElapsedText = $('#exportElapsedText');
    els.exportSpeedText = $('#exportSpeedText');
    els.exportSizeText = $('#exportSizeText');
    els.exportResult = $('#exportResult');
    els.exportFileName = $('#exportFileName');
    els.exportFileMeta = $('#exportFileMeta');
    els.exportDownloadBtn = $('#exportDownloadBtn');
    els.exportShareBtn = $('#exportShareBtn');
    els.exportShareHint = $('#exportShareHint');
    els.exportStartBtn = $('#exportStartBtn');
    els.exportCancelBtn = $('#exportCancelBtn');
    els.exportAgainBtn = $('#exportAgainBtn');
    canvas = $('#stage');
    ctx = canvas.getContext('2d', { alpha: false });

    const first = DM.listTemplates().sort((a, b) => (a.order || 99) - (b.order || 99))[0];
    if (!first) throw new Error('No templates registered');
    state.templateId = first.id;
    ensureWorkspace(first.id);
    refreshTiming();

    document.body.dataset.theme = state.themeId;
    buildTemplateTabs();
    buildThemeSwatches();
    buildThemeCards();
    setTheme(state.themeId);
    setAspect(state.aspect);
    bindControls();
    bindDirector();
    bindExportUI();
    bindAudioUnlock();
    DMAudio.configure(audioConfig());
    updateAudioUI();
    syncEditorFromWorkspace(true);
    syncStoryInputs();
    renderTemplateOptions();
    setSidebarTab(activeSideTab);
    refreshTiming();
    renderTimelineAll();
    renderFrame(0);
    updateTransportUI();
    setPlaying(true, { silentRender: true });
    lastTick = performance.now();
    window.requestAnimationFrame(frameLoop);

    // Stable public API (used by player integration & automated verification)
    window.DataMotion = {
      state,
      Audio: DM.Audio,
      renderFrame,
      seek,
      play: () => setPlaying(true, { silentRender: true }),
      pause: () => setPlaying(false),
      setTemplate,
      setTheme,
      setAspect,
      setEasing,
      setDuration,
      getDuration: () => state.duration,
      getMarkers: () => {
        const ws = currentWs();
        return ws ? JSON.parse(JSON.stringify(ws.markers)) : null;
      },
      getSelectedMarker: () => state.selectedMarker,
      selectMarker,
      updateMarker,
      addFocusMarker,
      addMilestoneMarker,
      deleteMarker: deleteMarkerById,
      getTemplate: currentTpl,
      getWorkspace: currentWs,
      getTiming: () => ({
        dataProgress: timing.sample(state.time),
        rate: timing.rate(state.time),
        warp: timing,
      }),
      sampleTiming: (t) => ({ dataProgress: timing.sample(t), rate: timing.rate(t) }),
      getLastEnv: () => lastEnv,
      refreshTiming,
      applyData: applyDataFromEditor,
      applyEditorText,
      resetData: resetSampleData,
      setEditorMode,
      setTreemapZoom,
      setSidebarTab,
      getSidebarTab: () => activeSideTab,
      getDataStatus: () => ({ ok: lastApplyOk, error: lastApplyError }),
      getAudioState: () => (DM.Audio ? DM.Audio.getState() : null),
      getAudioCues: () => {
        const ws = currentWs();
        return DM.Audio ? DM.Audio.getCues(ws ? ws.markers : null, state.duration) : [];
      },
      getVolume: () => state.volume,
      setVolume,
      toggleMute: () => toggleMute(),
      setMuted: (b) => toggleMute(b),
      setBgmEnabled,
      setSfxEnabled,
      triggerSfx: (kind) => (DM.Audio ? DM.Audio.triggerSfx(kind) : false),
      Exporter: DM.Exporter,
      exportVideo: startExport,
      cancelExport,
      getExportState,
      openExportModal,
      closeExportModal,
      shareExport,
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();