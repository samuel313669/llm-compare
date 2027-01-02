/**
 * 《汉语新解》Web Studio 前端控制器（Module 4B）
 * 零外部依赖，严格遵循 docs/plan.md 运行规则：
 * 1. DOMContentLoaded 时首先调用 GET /api/start 执行 (start) 初始化
 * 2. 随即调用 POST /api/interpret 生成范例词条「委婉」卡片
 */

const FEATURED_WORDS = [
  '委婉',
  '内卷',
  '画饼',
  '福报',
  '赋能',
  '抓手',
  '体面',
  '成熟',
  '自律',
  '打工',
  '情商',
  '格局',
  '焦虑',
  '躺平',
  '消费主义',
  '人设',
  '自由',
  '算法',
  '优化',
  'PPT',
];

const SOURCE_LABELS = {
  'few-shot': '规范范例 Few-Shot',
  curated: '精选词库',
  dynamic: '动态新解引擎',
  llm: '大模型实时生成',
  custom: '精修定制',
};

const LLM_PLACEHOLDERS = {
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-4-20250514',
  },
};

const state = {
  booted: false,
  rawPlanLisp: '',
  curatedWords: [...FEATURED_WORDS],
  showAllLexicon: false,
  themes: [],
  motifs: [],
  motifMap: new Map(),

  currentCard: null,
  currentSvg: '',
  currentTheme: 'classic',
  currentSeed: '委婉',
  currentMotif: 'blade-anesthetic',
  draft: {
    english: '',
    japanese: '',
    explanation: '',
    summary: '',
  },

  history: [],
  activeHistoryId: null,
  requestSeq: 0,
  editDebounceTimer: null,
  toastTimer: null,
};

const els = {};

function bindElements() {
  const ids = [
    'version-badge',
    'boot-status',
    'boot-status-text',
    'open-prompt-btn',
    'teacher-role-label',
    'teacher-greeting',
    'teacher-subtitle',
    'interpret-form',
    'word-input',
    'generate-btn',
    'random-word-btn',
    'form-feedback',
    'lexicon-count-label',
    'toggle-lexicon-btn',
    'word-chips',
    'theme-selector',
    'motif-select',
    'reroll-geometry-btn',
    'edit-english',
    'edit-japanese',
    'edit-explanation',
    'edit-summary',
    'apply-edits-btn',
    'reset-edits-btn',
    'editor-status',
    'pipeline-list',
    'validation-summary-pill',
    'validation-overall',
    'validation-badges',
    'validation-errors',
    'llm-mode-meta',
    'llm-enabled',
    'llm-provider',
    'llm-model',
    'llm-base-url',
    'llm-api-key',
    'stage-theme-name',
    'card-stage',
    'stage-loading',
    'meta-source',
    'meta-motif',
    'meta-seed',
    'download-svg-btn',
    'export-png-btn',
    'copy-svg-btn',
    'history-count',
    'history-list',
    'prompt-dialog',
    'raw-lisp-code',
    'close-prompt-btn',
    'done-prompt-btn',
    'copy-prompt-btn',
    'toast',
  ];

  for (const id of ids) {
    const camel = id.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
    els[camel] = document.getElementById(id);
  }
}

/* ==========================================================================
   工具函数：通知、剪贴板、安全文件名、SVG 安全挂载
   ========================================================================== */

function showToast(message, isError = false) {
  if (!els.toast) return;
  if (state.toastTimer) {
    clearTimeout(state.toastTimer);
  }
  els.toast.textContent = message;
  els.toast.classList.toggle('is-error', Boolean(isError));
  els.toast.hidden = false;

  state.toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2600);
}

function setFormFeedback(message, tone = 'info') {
  els.formFeedback.textContent = message || '';
  els.formFeedback.classList.remove('is-error', 'is-warn');
  if (tone === 'error') {
    els.formFeedback.classList.add('is-error');
  } else if (tone === 'warn') {
    els.formFeedback.classList.add('is-warn');
  }
}

function setEditorStatus(message, isError = false) {
  els.editorStatus.textContent = message || '';
  els.editorStatus.classList.toggle('is-error', Boolean(isError));
}

function setStageLoading(loading) {
  els.stageLoading.hidden = !loading;
  els.stageLoading.setAttribute('aria-hidden', loading ? 'false' : 'true');
  els.generateBtn.disabled = loading;
}

function setExportButtonsEnabled(enabled) {
  els.downloadSvgBtn.disabled = !enabled;
  els.exportPngBtn.disabled = !enabled;
  els.copySvgBtn.disabled = !enabled;
}

function sanitizeFileName(word) {
  const cleaned = String(word || '汉语新解')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || '汉语新解';
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 回退到离屏 textarea 复制
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

function mountSvgToStage(svgString) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const parseError = doc.querySelector('parsererror');
  const svgRoot = doc.documentElement;

  if (parseError || !svgRoot || svgRoot.tagName.toLowerCase() !== 'svg') {
    throw new Error('SVG 文档解析失败，无法在展台中安全挂载。');
  }

  const imported = document.importNode(svgRoot, true);
  els.cardStage.replaceChildren(imported);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const errMsg =
      (data && typeof data.error === 'string' && data.error) ||
      `请求失败（HTTP ${response.status}）`;
    throw new Error(errMsg);
  }

  return data;
}

/* ==========================================================================
   UI 渲染器：词库筹码、主题卡片、母题下拉、五步链路、规范校验与历史架
   ========================================================================== */

function getOrderedCuratedWords() {
  const all = Array.isArray(state.curatedWords) ? state.curatedWords : [];
  const seen = new Set();
  const ordered = [];

  for (const w of FEATURED_WORDS) {
    if (all.length === 0 || all.includes(w)) {
      if (!seen.has(w)) {
        seen.add(w);
        ordered.push(w);
      }
    }
  }

  for (const w of all) {
    if (!seen.has(w)) {
      seen.add(w);
      ordered.push(w);
    }
  }

  return ordered;
}

function renderCuratedWordChips() {
  const ordered = getOrderedCuratedWords();
  const visible = state.showAllLexicon
    ? ordered
    : ordered.slice(0, FEATURED_WORDS.length);
  const currentWord = state.currentCard ? state.currentCard.word : '';

  els.lexiconCountLabel.textContent = `精选词库 · ${ordered.length} 词`;
  els.toggleLexiconBtn.textContent = state.showAllLexicon
    ? '收起词库'
    : `展开全部词库（${ordered.length}）`;
  els.toggleLexiconBtn.setAttribute(
    'aria-expanded',
    state.showAllLexicon ? 'true' : 'false'
  );
  els.toggleLexiconBtn.hidden = ordered.length <= FEATURED_WORDS.length;

  const fragment = document.createDocumentFragment();
  for (const word of visible) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'word-chip';
    btn.setAttribute('role', 'listitem');
    btn.textContent = word;

    if (word === '委婉') {
      btn.classList.add('is-fewshot');
      btn.title = 'docs/plan.md 原版 Few-Shot 范例词汇';
    }
    if (word === currentWord) {
      btn.classList.add('is-active');
    }

    btn.addEventListener('click', () => {
      els.wordInput.value = word;
      interpretWord(word);
    });
    fragment.appendChild(btn);
  }

  els.wordChips.replaceChildren(fragment);
}

function renderThemeSelector() {
  const fragment = document.createDocumentFragment();

  for (const theme of state.themes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-card';
    btn.setAttribute('role', 'radio');
    btn.setAttribute(
      'aria-checked',
      theme.id === state.currentTheme ? 'true' : 'false'
    );
    btn.dataset.themeId = theme.id;

    if (theme.id === state.currentTheme) {
      btn.classList.add('is-selected');
    }

    const swatches = document.createElement('div');
    swatches.className = 'theme-swatches';
    swatches.setAttribute('aria-hidden', 'true');

    const swatchSpec = [
      { color: theme.background, flex: '3.2' },
      { color: theme.accentPrimary, flex: '1.1' },
      { color: theme.accentSecondary, flex: '1.1' },
      { color: theme.accentTertiary, flex: '1' },
      { color: theme.ink, flex: '0.9' },
    ];

    for (const item of swatchSpec) {
      const cell = document.createElement('span');
      cell.className = 'theme-swatch-cell';
      cell.style.backgroundColor = item.color;
      cell.style.flex = item.flex;
      swatches.appendChild(cell);
    }

    const nameEl = document.createElement('span');
    nameEl.className = 'theme-card-name';
    nameEl.textContent = theme.name;

    const descEl = document.createElement('span');
    descEl.className = 'theme-card-desc';
    descEl.textContent = theme.description || '';

    btn.append(swatches, nameEl, descEl);
    btn.addEventListener('click', () => {
      if (state.currentTheme === theme.id) return;
      state.currentTheme = theme.id;
      renderThemeSelector();
      rerenderCurrentCard('已切换蒙德里安配色');
    });

    fragment.appendChild(btn);
  }

  els.themeSelector.replaceChildren(fragment);
}

function renderMotifSelect() {
  const fragment = document.createDocumentFragment();
  state.motifMap.clear();

  for (const motif of state.motifs) {
    state.motifMap.set(motif.id, motif);
    const opt = document.createElement('option');
    opt.value = motif.id;
    opt.textContent = `${motif.label}（${motif.id}）`;
    fragment.appendChild(opt);
  }

  els.motifSelect.replaceChildren(fragment);
  if (state.currentMotif) {
    els.motifSelect.value = state.currentMotif;
  }
}

function renderPipelineTrace(pipelineTrace) {
  const steps = Array.isArray(pipelineTrace) ? pipelineTrace : [];
  const fragment = document.createDocumentFragment();

  steps.forEach((step, idx) => {
    const li = document.createElement('li');
    li.className = 'pipeline-step';

    const num = document.createElement('span');
    num.className = 'pipeline-num';
    num.textContent = String(idx + 1).padStart(2, '0');

    const stage = document.createElement('span');
    stage.className = 'pipeline-stage';
    stage.textContent = step.stage || '';

    const note = document.createElement('span');
    note.className = 'pipeline-note';
    note.textContent = step.note || '';

    li.append(num, stage, note);
    fragment.appendChild(li);
  });

  els.pipelineList.replaceChildren(fragment);
}

function renderValidationBadges(validation) {
  if (!validation || !validation.metrics) {
    els.validationBadges.replaceChildren();
    els.validationOverall.textContent = '未校验';
    els.validationOverall.className = 'validation-overall';
    els.validationSummaryPill.textContent = '校验待就绪';
    els.validationErrors.hidden = true;
    return;
  }

  const { valid, errors = [], metrics } = validation;
  const canvasPass =
    metrics.width === 400 &&
    metrics.height === 600 &&
    metrics.viewBox === '0 0 400 600';
  const minFont = metrics.minFontSize;
  const minFontPass = Number.isFinite(minFont) && minFont >= 16;
  const elementsCount = Array.isArray(metrics.elementsFound)
    ? metrics.elementsFound.length
    : 0;
  const orderErr = errors.some(
    (msg) => msg.includes('顺序') || msg.includes('缺少必需卡片元素')
  );
  const elementsPass = elementsCount === 6 && !orderErr;
  const fontsPass = Boolean(metrics.hasTitleFont && metrics.hasBodyFont);
  const layersPass = Boolean(metrics.hasBackdropLayer && metrics.hasGeometryLayer);

  const checks = [
    {
      label: `画布 ${metrics.width ?? '?'}×${metrics.height ?? '?'}`,
      pass: canvasPass,
    },
    {
      label: `最小字号 ${Number.isFinite(minFont) ? `${minFont}px` : '?'} (>= 16px)`,
      pass: minFontPass,
    },
    {
      label: `${elementsCount}/6 卡片元素顺序`,
      pass: elementsPass,
    },
    {
      label: '毛笔楷体 + 汇文明朝体',
      pass: fontsPass,
    },
    {
      label: '蒙德里安 + 随机几何',
      pass: layersPass,
    },
  ];

  const fragment = document.createDocumentFragment();
  for (const check of checks) {
    const badge = document.createElement('span');
    badge.className = `val-badge ${check.pass ? 'is-pass' : 'is-fail'}`;

    const mark = document.createElement('span');
    mark.className = 'val-mark';
    mark.textContent = check.pass ? '✓' : '✕';

    const text = document.createElement('span');
    text.textContent = check.label;

    badge.append(mark, text);
    fragment.appendChild(badge);
  }
  els.validationBadges.replaceChildren(fragment);

  els.validationOverall.textContent = valid
    ? '全部规范通过'
    : `发现 ${errors.length} 项异常`;
  els.validationOverall.className = `validation-overall ${valid ? 'is-pass' : 'is-fail'}`;
  els.validationSummaryPill.textContent = valid
    ? `✓ 5/5 规范通过 · 最小字号 ${minFont}px`
    : `✕ ${errors.length} 项待修正`;

  if (errors.length > 0) {
    const errFrag = document.createDocumentFragment();
    for (const errText of errors) {
      const li = document.createElement('li');
      li.textContent = errText;
      errFrag.appendChild(li);
    }
    els.validationErrors.replaceChildren(errFrag);
    els.validationErrors.hidden = false;
  } else {
    els.validationErrors.replaceChildren();
    els.validationErrors.hidden = true;
  }
}

function updateMetadataBar(card) {
  const sourceKey = card.isEdited ? 'custom' : card.source;
  const sourceLabel = SOURCE_LABELS[sourceKey] || sourceKey || '—';
  const motifObj = state.motifMap.get(card.motif);
  const motifLabel =
    (card.lineArt && card.lineArt.label) ||
    (motifObj && motifObj.label) ||
    card.motif ||
    '—';
  const themeName =
    (card.theme && card.theme.name) ||
    (state.themes.find((t) => t.id === state.currentTheme)?.name ?? '经典蒙德里安·纸墨');

  els.metaSource.textContent = sourceLabel;
  els.metaMotif.textContent = motifLabel;
  els.metaSeed.textContent = String(card.seed ?? state.currentSeed);
  els.stageThemeName.textContent = themeName;
}

function syncEditorInputs(draft) {
  els.editEnglish.value = draft.english || '';
  els.editJapanese.value = draft.japanese || '';
  els.editExplanation.value = draft.explanation || '';
  els.editSummary.value = draft.summary || '';
}

function renderHistoryShelf() {
  els.historyCount.textContent = `${state.history.length} 枚卡片`;

  if (state.history.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'history-empty';
    empty.textContent = '生成的卡片会陈列在此处，点击可随时回溯。';
    els.historyList.replaceChildren(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const entry of state.history) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'history-chip';
    btn.setAttribute('role', 'listitem');
    if (entry.historyId === state.activeHistoryId) {
      btn.classList.add('is-active');
    }

    const dot = document.createElement('span');
    dot.className = 'history-chip-dot';
    dot.style.backgroundColor =
      entry.theme?.accentPrimary || '#C83E34';

    const label = document.createElement('span');
    label.textContent = entry.word;

    btn.append(dot, label);
    btn.title = `${entry.word} · ${entry.theme?.name || ''}`;
    btn.addEventListener('click', () => {
      restoreHistoryEntry(entry.historyId);
    });

    fragment.appendChild(btn);
  }

  els.historyList.replaceChildren(fragment);
}

function upsertHistoryEntry(snapshot) {
  const existingIdx = state.history.findIndex(
    (item) => item.historyId === snapshot.historyId
  );
  if (existingIdx !== -1) {
    state.history[existingIdx] = snapshot;
  } else {
    // 同一词汇若已存在历史记录，移至最前并更新快照，保持陈列架整洁
    const sameWordIdx = state.history.findIndex(
      (item) => item.word === snapshot.word
    );
    if (sameWordIdx !== -1) {
      state.history.splice(sameWordIdx, 1);
    }
    state.history.unshift(snapshot);
    if (state.history.length > 24) {
      state.history.length = 24;
    }
  }
  state.activeHistoryId = snapshot.historyId;
  renderHistoryShelf();
}

function applyCardToWorkspace(cardSnapshot) {
  state.currentCard = cardSnapshot;
  state.currentSvg = cardSnapshot.svg;
  state.currentTheme = cardSnapshot.theme?.id || state.currentTheme;
  state.currentSeed = cardSnapshot.seed ?? cardSnapshot.word;
  state.currentMotif = cardSnapshot.motif || 'blade-anesthetic';
  state.draft = {
    english: cardSnapshot.english || '',
    japanese: cardSnapshot.japanese || '',
    explanation: cardSnapshot.explanation || '',
    summary: cardSnapshot.summary || '',
  };

  mountSvgToStage(cardSnapshot.svg);
  setExportButtonsEnabled(true);

  els.wordInput.value = cardSnapshot.word;
  syncEditorInputs(state.draft);
  if (state.motifMap.has(state.currentMotif)) {
    els.motifSelect.value = state.currentMotif;
  }

  renderThemeSelector();
  renderCuratedWordChips();
  renderPipelineTrace(cardSnapshot.pipelineTrace);
  renderValidationBadges(cardSnapshot.validation);
  updateMetadataBar(cardSnapshot);
  setEditorStatus('');
}

function restoreHistoryEntry(historyId) {
  const found = state.history.find((item) => item.historyId === historyId);
  if (!found) return;
  state.activeHistoryId = found.historyId;
  applyCardToWorkspace(found);
  renderHistoryShelf();
  setFormFeedback(`已从会话陈列架恢复「${found.word}」卡片。`);
}

/* ==========================================================================
   核心 API 交互：/api/start、/api/interpret、/api/render
   ========================================================================== */

function collectLlmPayload() {
  const enabled = Boolean(els.llmEnabled.checked);
  if (!enabled) {
    return { useLlm: false };
  }

  const provider = els.llmProvider.value || 'openai';
  const baseUrl = els.llmBaseUrl.value.trim();
  const model = els.llmModel.value.trim();
  const apiKey = els.llmApiKey.value.trim();

  const llm = { provider };
  if (baseUrl) llm.baseUrl = baseUrl;
  if (model) llm.model = model;
  if (apiKey) llm.apiKey = apiKey;

  return { useLlm: true, llm };
}

async function interpretWord(rawWord, extraOptions = {}) {
  const word = String(rawWord ?? '').trim();
  if (!word) {
    setFormFeedback('请先输入一个汉语词汇，例如「委婉」或「内卷」。', 'error');
    els.wordInput.focus();
    return;
  }

  const seq = ++state.requestSeq;
  setStageLoading(true);
  setFormFeedback(`正在为「${word}」执行五步批判阐释与蒙德里安排版…`);

  try {
    const llmOptions = collectLlmPayload();
    const requestBody = {
      word,
      theme: extraOptions.theme || state.currentTheme || 'classic',
      ...llmOptions,
    };

    const data = await apiRequest('/api/interpret', {
      method: 'POST',
      body: JSON.stringify(requestBody),
    });

    if (seq !== state.requestSeq) return;

    const historyId = `${data.word}-${Date.now()}`;
    const snapshot = {
      historyId,
      word: data.word,
      english: data.english,
      japanese: data.japanese,
      explanation: data.explanation,
      critiqueCore: data.critiqueCore,
      motif: data.motif,
      summary: data.summary,
      source: data.source,
      llmFallbackReason: data.llmFallbackReason || null,
      pipelineTrace: data.pipelineTrace || [],
      persona: data.persona,
      theme: data.theme,
      seed: data.seed,
      lineArt: data.lineArt || null,
      svg: data.svg,
      validation: data.validation,
      layout: data.layout,
      isEdited: false,
      original: {
        english: data.english,
        japanese: data.japanese,
        explanation: data.explanation,
        summary: data.summary,
        motif: data.motif,
      },
    };

    applyCardToWorkspace(snapshot);
    upsertHistoryEntry(snapshot);

    if (data.llmFallbackReason) {
      setFormFeedback(
        `实时大模型暂不可用（${data.llmFallbackReason}），已优雅回退至本地引擎生成「${data.word}」。`,
        'warn'
      );
    } else {
      const sourceText = SOURCE_LABELS[data.source] || data.source;
      setFormFeedback(`已生成「${data.word}」新解卡片（${sourceText}）。`);
    }
  } catch (error) {
    if (seq !== state.requestSeq) return;
    const msg = error instanceof Error ? error.message : '生成卡片失败。';
    setFormFeedback(msg, 'error');
    showToast(msg, true);
  } finally {
    if (seq === state.requestSeq) {
      setStageLoading(false);
    }
  }
}

async function rerenderCurrentCard(feedbackMessage = '') {
  if (!state.currentCard) return;

  const explanation = state.draft.explanation.trim();
  if (!explanation) {
    setEditorStatus('解释正文不能为空，补充文字后将自动重绘。', true);
    return;
  }

  const seq = ++state.requestSeq;
  setStageLoading(true);

  try {
    const data = await apiRequest('/api/render', {
      method: 'POST',
      body: JSON.stringify({
        word: state.currentCard.word,
        english: state.draft.english.trim(),
        japanese: state.draft.japanese.trim(),
        explanation,
        critiqueCore: state.currentCard.critiqueCore,
        motif: state.currentMotif,
        summary: state.draft.summary.trim(),
        theme: state.currentTheme,
        seed: state.currentSeed,
      }),
    });

    if (seq !== state.requestSeq) return;

    const orig = state.currentCard.original;
    const isEdited =
      Boolean(orig) &&
      (state.draft.english.trim() !== orig.english ||
        state.draft.japanese.trim() !== orig.japanese ||
        explanation !== orig.explanation ||
        state.draft.summary.trim() !== orig.summary);

    const updated = {
      ...state.currentCard,
      english: state.draft.english.trim(),
      japanese: state.draft.japanese.trim(),
      explanation,
      summary: state.draft.summary.trim(),
      motif: data.lineArt?.motifId || state.currentMotif,
      theme: data.theme,
      seed: data.seed,
      lineArt: data.lineArt,
      svg: data.svg,
      validation: data.validation,
      layout: data.layout,
      isEdited,
    };

    state.currentCard = updated;
    state.currentSvg = updated.svg;
    state.currentSeed = updated.seed;
    state.currentMotif = updated.motif;

    mountSvgToStage(updated.svg);
    setExportButtonsEnabled(true);
    renderValidationBadges(updated.validation);
    updateMetadataBar(updated);
    upsertHistoryEntry(updated);

    if (feedbackMessage) {
      setEditorStatus(feedbackMessage);
    } else {
      setEditorStatus('已实时同步至 400×600 SVG 卡片');
    }
  } catch (error) {
    if (seq !== state.requestSeq) return;
    const msg = error instanceof Error ? error.message : '重新渲染失败。';
    setEditorStatus(msg, true);
    showToast(msg, true);
  } finally {
    if (seq === state.requestSeq) {
      setStageLoading(false);
    }
  }
}

/* ==========================================================================
   导出功能：SVG 下载、2× PNG 渲染导出（800×1200）、SVG 源码复制
   ========================================================================== */

function handleDownloadSvg() {
  if (!state.currentSvg || !state.currentCard) return;
  const filename = `${sanitizeFileName(state.currentCard.word)}-汉语新解.svg`;
  const blob = new Blob([state.currentSvg], {
    type: 'image/svg+xml;charset=utf-8',
  });
  triggerDownload(blob, filename);
  showToast(`已下载 ${filename}`);
}

async function handleExportPng() {
  if (!state.currentSvg || !state.currentCard) return;

  const filename = `${sanitizeFileName(state.currentCard.word)}-汉语新解.png`;
  const svgBlob = new Blob([state.currentSvg], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const blobUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('SVG 转绘 PNG 失败。'));
      image.src = blobUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = 800;
    canvas.height = 1200;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('浏览器不支持 Canvas 2D 上下文。');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise((resolve, reject) => {
      if (typeof canvas.toBlob === 'function') {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('PNG 编码失败。'));
        }, 'image/png');
      } else {
        reject(new Error('浏览器不支持 PNG Blob 导出。'));
      }
    });

    triggerDownload(pngBlob, filename);
    showToast(`已导出 2× 高清 PNG（800×1200）：${filename}`);
  } catch (error) {
    const msg = error instanceof Error ? error.message : '导出 PNG 失败。';
    showToast(msg, true);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

async function handleCopySvg() {
  if (!state.currentSvg) return;
  const ok = await copyTextToClipboard(state.currentSvg);
  if (ok) {
    showToast('已复制 SVG 源码到剪贴板');
  } else {
    showToast('复制失败，请检查浏览器剪贴板权限。', true);
  }
}

/* ==========================================================================
   事件绑定与启动流程
   ========================================================================== */

function scheduleDraftRerender() {
  state.draft.english = els.editEnglish.value;
  state.draft.japanese = els.editJapanese.value;
  state.draft.explanation = els.editExplanation.value;
  state.draft.summary = els.editSummary.value;

  if (state.editDebounceTimer) {
    clearTimeout(state.editDebounceTimer);
  }
  state.editDebounceTimer = setTimeout(() => {
    rerenderCurrentCard('已实时应用修改');
  }, 220);
}

function updateLlmModeUi() {
  const provider = els.llmProvider.value || 'openai';
  const hints = LLM_PLACEHOLDERS[provider] || LLM_PLACEHOLDERS.openai;
  els.llmBaseUrl.placeholder = hints.baseUrl;
  els.llmModel.placeholder = hints.model;

  if (els.llmEnabled.checked) {
    els.llmModeMeta.textContent = `已启用实时 LLM（${provider}）`;
  } else {
    els.llmModeMeta.textContent = '离线本地引擎';
  }
}

function bindEvents() {
  // 主表单提交
  els.interpretForm.addEventListener('submit', (event) => {
    event.preventDefault();
    interpretWord(els.wordInput.value);
  });

  // 随机一词
  els.randomWordBtn.addEventListener('click', () => {
    const pool = getOrderedCuratedWords();
    if (pool.length === 0) return;
    const currentWord = state.currentCard?.word || '';
    const candidates =
      pool.length > 1 ? pool.filter((w) => w !== currentWord) : pool;
    const picked = candidates[Math.floor(Math.random() * candidates.length)];
    els.wordInput.value = picked;
    interpretWord(picked);
  });

  // 展开 / 收起全部 44 个精选词库
  els.toggleLexiconBtn.addEventListener('click', () => {
    state.showAllLexicon = !state.showAllLexicon;
    renderCuratedWordChips();
  });

  // 切换线条图母题
  els.motifSelect.addEventListener('change', () => {
    state.currentMotif = els.motifSelect.value;
    rerenderCurrentCard('已更新批判线条图母题');
  });

  // 换一组随机几何
  els.rerollGeometryBtn.addEventListener('click', () => {
    if (!state.currentCard) return;
    const salt = Math.floor(100000 + Math.random() * 900000);
    state.currentSeed = `${state.currentCard.word}-${salt}`;
    rerenderCurrentCard(`已重随几何装饰（种子：${state.currentSeed}）`);
  });

  // 精修编辑器实时防抖更新
  for (const inputEl of [
    els.editEnglish,
    els.editJapanese,
    els.editExplanation,
    els.editSummary,
  ]) {
    inputEl.addEventListener('input', scheduleDraftRerender);
  }

  // 立即应用修改
  els.applyEditsBtn.addEventListener('click', () => {
    if (state.editDebounceTimer) {
      clearTimeout(state.editDebounceTimer);
    }
    state.draft.english = els.editEnglish.value;
    state.draft.japanese = els.editJapanese.value;
    state.draft.explanation = els.editExplanation.value;
    state.draft.summary = els.editSummary.value;
    rerenderCurrentCard('已应用卡片修改');
  });

  // 重置为生成原稿
  els.resetEditsBtn.addEventListener('click', () => {
    if (!state.currentCard?.original) return;
    if (state.editDebounceTimer) {
      clearTimeout(state.editDebounceTimer);
    }
    const orig = state.currentCard.original;
    state.draft = {
      english: orig.english || '',
      japanese: orig.japanese || '',
      explanation: orig.explanation || '',
      summary: orig.summary || '',
    };
    state.currentMotif = orig.motif || state.currentMotif;
    syncEditorInputs(state.draft);
    els.motifSelect.value = state.currentMotif;
    rerenderCurrentCard('已恢复为生成原稿');
  });

  // LLM 模式状态提示（严格纯内存，不触碰任何持久化存储）
  els.llmEnabled.addEventListener('change', updateLlmModeUi);
  els.llmProvider.addEventListener('change', updateLlmModeUi);

  // 导出按钮
  els.downloadSvgBtn.addEventListener('click', handleDownloadSvg);
  els.exportPngBtn.addEventListener('click', handleExportPng);
  els.copySvgBtn.addEventListener('click', handleCopySvg);

  // Lisp System Prompt 弹窗
  els.openPromptBtn.addEventListener('click', () => {
    if (typeof els.promptDialog.showModal === 'function') {
      els.promptDialog.showModal();
    } else {
      els.promptDialog.setAttribute('open', '');
    }
  });

  const closePromptDialog = () => {
    if (typeof els.promptDialog.close === 'function') {
      els.promptDialog.close();
    } else {
      els.promptDialog.removeAttribute('open');
    }
  };

  els.closePromptBtn.addEventListener('click', closePromptDialog);
  els.donePromptBtn.addEventListener('click', closePromptDialog);

  els.promptDialog.addEventListener('click', (event) => {
    if (event.target === els.promptDialog) {
      closePromptDialog();
    }
  });

  els.copyPromptBtn.addEventListener('click', async () => {
    if (!state.rawPlanLisp) return;
    const ok = await copyTextToClipboard(state.rawPlanLisp);
    showToast(
      ok ? '已复制原版 Lisp System Prompt' : '复制失败，请手动选中复制。',
      !ok
    );
  });
}

async function bootstrapStudio() {
  bindElements();
  bindEvents();
  updateLlmModeUi();
  renderHistoryShelf();

  // 运行规则 1：启动时必须先运行 (start) 函数
  try {
    const startPayload = await apiRequest('/api/start', { method: 'GET' });
    state.booted = true;
    state.rawPlanLisp = startPayload.rawPlanLisp || '';
    state.curatedWords = Array.isArray(startPayload.curatedWords)
      ? startPayload.curatedWords
      : [...FEATURED_WORDS];
    state.themes = Array.isArray(startPayload.themes) ? startPayload.themes : [];
    state.motifs = Array.isArray(startPayload.motifs) ? startPayload.motifs : [];

    const persona = startPayload.persona || startPayload.spec?.persona;
    const version = startPayload.spec?.meta?.version || '0.3';
    const roleName = startPayload.systemRole || persona?.name || '新汉语老师';

    els.versionBadge.textContent = `v${version} · ${roleName}`;
    els.bootStatus.classList.add('is-ready');
    els.bootStatusText.textContent = '(start) 已运行';
    els.teacherRoleLabel.textContent = `${roleName} · 运行规则 1 已就绪`;
    els.teacherGreeting.textContent =
      startPayload.greeting || '说吧, 他们又用哪个词来忽悠你了?';

    if (persona) {
      const stylesStr = Array.isArray(persona.styles)
        ? persona.styles.join(' × ')
        : 'Oscar Wilde × 鲁迅 × 罗永浩';
      els.teacherSubtitle.textContent = `${stylesStr} · ${persona.strength || '一针见血'} · ${persona.expression || '隐喻'} · ${persona.critique || '讽刺幽默'}`;
    }

    els.rawLispCode.textContent = state.rawPlanLisp;

    renderThemeSelector();
    renderMotifSelect();
    renderCuratedWordChips();
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : '初始化 /api/start 失败。';
    els.bootStatusText.textContent = '(start) 初始化失败';
    setFormFeedback(msg, 'error');
    showToast(msg, true);
    return;
  }

  // 运行规则 2：随即调用主函数 (汉语新解 "委婉")，展示 docs/plan.md 原版 few-shot 卡片
  els.wordInput.value = '委婉';
  await interpretWord('委婉', { theme: 'classic' });
}

document.addEventListener('DOMContentLoaded', () => {
  bootstrapStudio();
});
