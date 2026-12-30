import { MAX_WORD_LENGTH, QUICK_WORDS } from '../core/constants.js';
import {
  OVERRIDE_LIMITS,
  describeSource,
  interpretWord,
  normalizeWord,
} from '../core/interpret.js';
import { buildScene } from '../core/layout.js';
import { MOTIF_CAPTIONS } from '../core/motifs.js';
import { renderSceneToSvg } from '../render/svg.js';
import { drawSceneOnCanvas } from '../render/canvas.js';

const DEFAULT_WORD = '委婉';
const DEFAULT_FORM_HINT = '最多 12 个字；没收录的词，现场给你拆。';
const PNG_SCALE = 3;

const OVERRIDE_FIELDS = [
  { key: 'en', label: '英文', inputId: 'ovEn', counterId: 'enCount', limit: OVERRIDE_LIMITS.en },
  { key: 'ja', label: '日文', inputId: 'ovJa', counterId: 'jaCount', limit: OVERRIDE_LIMITS.ja },
  { key: 'definition', label: '释义', inputId: 'ovDefinition', counterId: 'defCount', limit: OVERRIDE_LIMITS.definition },
  { key: 'summary', label: '总结', inputId: 'ovSummary', counterId: 'sumCount', limit: OVERRIDE_LIMITS.summary },
];

export function buildCopyText(model) {
  if (!model) return '';
  const en = String(model.en || '').toUpperCase();
  const ja = String(model.ja || '');
  const header = `「${model.word}」 ${en} / ${ja}`.trim();
  return [header, model.definition, `—— 汉语新解：${model.summary}`].join('\n');
}

export function buildFileName(word, nonce = 0, ext = 'png') {
  const cleaned = String(word || 'card')
    .replace(/[\\/:*?"<>|\u0000-\u001F\s]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = Array.from(cleaned).slice(0, 24).join('') || 'card';
  const n = Math.max(0, Math.floor(Number(nonce) || 0));
  const layoutNo = String((n % 99) + 1).padStart(2, '0');
  return `汉语新解-${base}-版式${layoutNo}.${ext}`;
}

function cleanOverrides(raw = {}) {
  const cleaned = {};
  for (const field of OVERRIDE_FIELDS) {
    const value = raw[field.key];
    if (value === undefined || value === null) continue;
    const collapsed = String(value).replace(/\s+/g, ' ').trim();
    if (!collapsed) continue;
    const clipped = Array.from(collapsed).slice(0, field.limit).join('').trim();
    if (clipped) cleaned[field.key] = clipped;
  }
  return cleaned;
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function dataUrlToBlob(dataUrl) {
  const [meta, payload = ''] = String(dataUrl).split(',');
  const mimeMatch = meta.match(/^data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = window.atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function copyToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      // 非安全上下文或权限被拒时继续尝试旧接口
    }
  }
  const helper = document.createElement('textarea');
  helper.value = text;
  helper.setAttribute('readonly', '');
  helper.style.position = 'fixed';
  helper.style.top = '0';
  helper.style.left = '-9999px';
  helper.style.opacity = '0';
  document.body.appendChild(helper);
  helper.select();
  helper.setSelectionRange(0, helper.value.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (err) {
    ok = false;
  }
  helper.remove();
  return ok;
}

export function startApp() {
  if (window.HanYuXinjie) return window.HanYuXinjie;

  const byId = (id) => document.getElementById(id);
  const requiredIds = [
    'wordForm', 'wordInput', 'formHint', 'quickWords', 'sourceBadge', 'statusNote',
    'editor', 'overrideForm', 'ovEn', 'ovJa', 'ovDefinition', 'ovSummary',
    'enCount', 'jaCount', 'defCount', 'sumCount', 'overrideHint', 'applyOverrides',
    'resetOverrides', 'cardSlot', 'layoutLabel', 'captionLabel', 'shuffleLayout',
    'downloadPng', 'downloadSvg', 'copyText', 'cardFoot', 'appStatus', 'stage',
  ];
  const els = {};
  for (const id of requiredIds) {
    const node = byId(id);
    if (!node) throw new Error(`页面缺少必要节点：#${id}`);
    els[id] = node;
  }
  const defaultCardFoot = els.cardFoot.textContent;

  const state = {
    word: '',
    nonce: 0,
    overrides: {},
    autoModel: null,
    model: null,
    scene: null,
    svg: '',
    freshTimer: 0,
    copyTimer: 0,
    pngBusy: false,
  };

  const chipButtons = [];
  const fieldInputs = new Map(OVERRIDE_FIELDS.map((field) => [field.key, els[field.inputId]]));
  const fieldCounters = new Map(OVERRIDE_FIELDS.map((field) => [field.key, els[field.counterId]]));

  function announce(message) {
    els.appStatus.textContent = message;
  }

  function setHint(element, text, tone) {
    element.textContent = text;
    if (tone) element.dataset.tone = tone;
    else delete element.dataset.tone;
  }

  function clearOverrideHint() {
    els.overrideHint.textContent = '';
    delete els.overrideHint.dataset.tone;
  }

  function resetCardFoot() {
    els.cardFoot.textContent = defaultCardFoot;
    delete els.cardFoot.dataset.tone;
  }

  function updateCounter(field) {
    const input = fieldInputs.get(field.key);
    const counter = fieldCounters.get(field.key);
    const count = Array.from(String(input.value || '')).length;
    counter.textContent = `${count}/${field.limit}`;
  }

  function fillOverrideInputs(values = {}) {
    for (const field of OVERRIDE_FIELDS) {
      const input = fieldInputs.get(field.key);
      input.value = values[field.key] === undefined || values[field.key] === null ? '' : String(values[field.key]);
      updateCounter(field);
    }
  }

  function clearFormError() {
    els.wordInput.removeAttribute('aria-invalid');
    els.wordForm.classList.remove('is-error');
    setHint(els.formHint, DEFAULT_FORM_HINT);
  }

  function showFormError(message) {
    els.wordInput.setAttribute('aria-invalid', 'true');
    setHint(els.formHint, message, 'error');
    els.wordForm.classList.remove('is-error');
    void els.wordForm.offsetWidth;
    els.wordForm.classList.add('is-error');
    els.wordInput.focus();
  }

  function statusNoteFor(model, overrides) {
    if (model.overridden) {
      const changed = OVERRIDE_FIELDS.filter((field) => overrides[field.key]).map((field) => field.label);
      return changed.length ? `已手动校对：${changed.join('、')}。` : '已手动校对。';
    }
    if (model.source === 'composed') return '没有现成词条，按字面现场拆给你看。';
    return '来自精校词库，解读已锁定。';
  }

  function updateChrome() {
    const model = state.model;
    if (!model || !state.scene) return;

    const layoutNo = String((state.nonce % 99) + 1).padStart(2, '0');
    els.layoutLabel.textContent = `蒙德里安 · 版式 ${layoutNo}`;
    els.captionLabel.textContent = `线条图 · ${MOTIF_CAPTIONS[model.motif] || '一笔隐喻'}`;

    const kind = model.overridden ? 'overridden' : model.source === 'composed' ? 'composed' : 'curated';
    els.sourceBadge.dataset.kind = kind;
    els.sourceBadge.textContent = describeSource(model);
    els.statusNote.textContent = statusNoteFor(model, state.overrides);
    els.editor.classList.toggle('has-overrides', Boolean(model.overridden));

    state.autoModel = interpretWord(state.word);
    els.ovEn.placeholder = state.autoModel.en;
    els.ovJa.placeholder = state.autoModel.ja;
    els.ovDefinition.placeholder = state.autoModel.definition;
    els.ovSummary.placeholder = state.autoModel.summary;

    const activeKey = normalizeWord(state.word).toLowerCase();
    for (const chip of chipButtons) {
      const active = normalizeWord(chip.dataset.word).toLowerCase() === activeKey;
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
    }

    document.title = `${model.word} · 汉语新解`;
  }

  function renderCard({ animate = true } = {}) {
    const model = interpretWord(state.word, { seedNonce: state.nonce, overrides: state.overrides });
    const scene = buildScene(model);
    const svg = renderSceneToSvg(scene, { idPrefix: 'hn-card' });
    state.model = model;
    state.scene = scene;
    state.svg = svg;

    window.clearTimeout(state.freshTimer);
    els.cardSlot.classList.remove('is-fresh');
    els.cardSlot.innerHTML = svg;
    if (animate && !prefersReducedMotion()) {
      void els.cardSlot.offsetWidth;
      els.cardSlot.classList.add('is-fresh');
      state.freshTimer = window.setTimeout(() => els.cardSlot.classList.remove('is-fresh'), 1200);
    }
    updateChrome();
  }

  function syncUrl() {
    try {
      const url = new URL(window.location.href);
      if (state.word && state.word !== DEFAULT_WORD) url.searchParams.set('w', state.word);
      else url.searchParams.delete('w');
      if (state.nonce > 0) url.searchParams.set('v', String(state.nonce));
      else url.searchParams.delete('v');
      window.history.replaceState(null, '', url.toString());
    } catch (err) {
      // file:// 或受限环境可能拒绝改写地址栏
    }
  }

  function commitWord(rawWord, { resetOverrides = true, animate = true, quiet = false } = {}) {
    const normalized = normalizeWord(rawWord);
    if (!normalized) {
      showFormError('先说一个词，再开拆。');
      return { ok: false, word: state.word };
    }
    clearFormError();
    state.word = normalized;
    state.nonce = 0;
    if (resetOverrides) {
      state.overrides = {};
      fillOverrideInputs({});
      clearOverrideHint();
    }
    renderCard({ animate });
    state.word = state.model.word;
    els.wordInput.value = state.word;
    syncUrl();
    if (!quiet) announce(`已生成「${state.word}」的卡片`);
    return { ok: true, word: state.word };
  }

  function shuffleLayout() {
    state.nonce += 1;
    renderCard({ animate: true });
    syncUrl();
    const layoutNo = String((state.nonce % 99) + 1).padStart(2, '0');
    announce(`已换到版式 ${layoutNo}`);
    return state.nonce;
  }

  function applyOverrides(rawOverrides = {}) {
    state.overrides = cleanOverrides(rawOverrides);
    fillOverrideInputs(state.overrides);
    renderCard({ animate: true });
    if (state.model && state.model.overridden) {
      setHint(els.overrideHint, '已按你的校对重排卡片。', 'ok');
      announce('已应用校对');
    } else {
      setHint(els.overrideHint, '没有填写校对内容，沿用自动解读。', 'ok');
      announce('已沿用自动解读');
    }
    return state.overrides;
  }

  function resetOverrides() {
    state.overrides = {};
    fillOverrideInputs({});
    renderCard({ animate: true });
    setHint(els.overrideHint, '已还原自动解读。', 'ok');
    announce('已还原自动解读');
  }

  function buildChips() {
    els.quickWords.textContent = '';
    chipButtons.length = 0;
    for (const word of QUICK_WORDS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'chip';
      button.dataset.word = word;
      button.textContent = word;
      button.setAttribute('aria-pressed', 'false');
      els.quickWords.appendChild(button);
      chipButtons.push(button);
    }
  }

  async function ensureFontsForExport() {
    if (!document.fonts || typeof document.fonts.load !== 'function') return;
    const scene = state.scene;
    const specs = [
      ['400 32px "Ma Shan Zheng"', '汉语新解'],
      ['700 52px "Noto Serif SC"', scene.word],
      ['500 20px "Noto Serif SC"', scene.definition],
      ['500 17px "Noto Serif JP"', scene.ja],
    ];
    const loads = [];
    for (const [spec, text] of specs) {
      try {
        loads.push(Promise.resolve(document.fonts.load(spec, String(text || ''))).catch(() => {}));
      } catch (err) {
        // 忽略单个字体加载失败
      }
    }
    const waitFonts = Promise.all(loads)
      .then(() => Promise.resolve(document.fonts.ready))
      .catch(() => {});
    await Promise.race([waitFonts, wait(1500)]);
  }

  async function buildPngBlob() {
    await ensureFontsForExport();
    const canvas = document.createElement('canvas');
    canvas.width = state.scene.width * PNG_SCALE;
    canvas.height = state.scene.height * PNG_SCALE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建 Canvas 2D 上下文');
    drawSceneOnCanvas(ctx, state.scene, { scale: PNG_SCALE });
    if (typeof canvas.toBlob === 'function') {
      const blob = await new Promise((resolve) => canvas.toBlob((result) => resolve(result), 'image/png'));
      if (blob) return blob;
    }
    return dataUrlToBlob(canvas.toDataURL('image/png'));
  }

  async function handleDownloadPng() {
    if (state.pngBusy || !state.scene) return false;
    state.pngBusy = true;
    els.downloadPng.disabled = true;
    els.downloadPng.setAttribute('aria-busy', 'true');
    resetCardFoot();
    announce('正在生成 PNG…');
    try {
      const blob = await buildPngBlob();
      downloadBlob(blob, buildFileName(state.model.word, state.nonce, 'png'));
      announce('已下载 PNG');
      return true;
    } catch (err) {
      els.cardFoot.textContent = 'PNG 导出失败，请改用「下载 SVG」。';
      els.cardFoot.dataset.tone = 'error';
      announce('PNG 导出失败');
      return false;
    } finally {
      state.pngBusy = false;
      els.downloadPng.disabled = false;
      els.downloadPng.removeAttribute('aria-busy');
    }
  }

  function handleDownloadSvg() {
    if (!state.svg) return false;
    resetCardFoot();
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${state.svg}`;
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, buildFileName(state.model.word, state.nonce, 'svg'));
    announce('已下载 SVG');
    return true;
  }

  async function handleCopyText() {
    if (!state.model) return false;
    resetCardFoot();
    const ok = await copyToClipboard(buildCopyText(state.model));
    els.copyText.textContent = ok ? '已复制' : '复制失败';
    window.clearTimeout(state.copyTimer);
    state.copyTimer = window.setTimeout(() => {
      els.copyText.textContent = '复制文案';
    }, 1600);
    announce(ok ? '文案已复制到剪贴板' : '复制失败，请检查浏览器剪贴板权限');
    return ok;
  }

  function parseInitialState() {
    let rawWord = DEFAULT_WORD;
    let nonce = 0;
    try {
      const params = new URLSearchParams(window.location.search);
      const wParam = params.get('w');
      if (wParam && normalizeWord(wParam)) rawWord = wParam;
      const vParam = params.get('v');
      if (vParam !== null) {
        const parsed = Number.parseInt(vParam, 10);
        if (Number.isFinite(parsed) && parsed >= 0) nonce = Math.min(parsed, 9999);
      }
    } catch (err) {
      // 读取查询参数失败时回退到默认卡片
    }
    return { rawWord, nonce };
  }

  function bindEvents() {
    els.wordForm.addEventListener('submit', (event) => {
      event.preventDefault();
      commitWord(els.wordInput.value, { resetOverrides: true, animate: true });
    });

    els.wordInput.addEventListener('input', () => {
      if (els.wordInput.getAttribute('aria-invalid') === 'true') clearFormError();
    });

    els.quickWords.addEventListener('click', (event) => {
      const chip = event.target && typeof event.target.closest === 'function'
        ? event.target.closest('.chip')
        : null;
      if (!chip || !els.quickWords.contains(chip)) return;
      const word = chip.dataset.word;
      if (!word) return;
      const same = normalizeWord(word).toLowerCase() === normalizeWord(state.word).toLowerCase();
      if (same) {
        els.wordInput.value = state.word;
        clearFormError();
        shuffleLayout();
        return;
      }
      els.wordInput.value = word;
      commitWord(word, { resetOverrides: true, animate: true });
    });

    els.shuffleLayout.addEventListener('click', () => {
      clearFormError();
      shuffleLayout();
    });

    els.overrideForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const raw = {};
      for (const field of OVERRIDE_FIELDS) raw[field.key] = fieldInputs.get(field.key).value;
      applyOverrides(raw);
    });

    els.resetOverrides.addEventListener('click', () => {
      resetOverrides();
    });

    for (const field of OVERRIDE_FIELDS) {
      const input = fieldInputs.get(field.key);
      input.addEventListener('input', () => {
        updateCounter(field);
        clearOverrideHint();
      });
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          if (typeof els.overrideForm.requestSubmit === 'function') els.overrideForm.requestSubmit();
          else els.overrideForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }
      });
    }

    els.downloadPng.addEventListener('click', () => {
      void handleDownloadPng();
    });
    els.downloadSvg.addEventListener('click', () => {
      handleDownloadSvg();
    });
    els.copyText.addEventListener('click', () => {
      void handleCopyText();
    });
  }

  function getPublicState() {
    return {
      word: state.word,
      nonce: state.nonce,
      overrides: { ...state.overrides },
      model: state.model,
      scene: state.scene,
      svg: state.svg,
      source: state.model ? describeSource(state.model) : '',
      overridden: Boolean(state.model && state.model.overridden),
      autoModel: state.autoModel,
      maxWordLength: MAX_WORD_LENGTH,
    };
  }

  buildChips();
  bindEvents();
  fillOverrideInputs({});
  const initial = parseInitialState();
  state.nonce = initial.nonce;
  commitWord(initial.rawWord, { resetOverrides: true, animate: false, quiet: true });
  state.nonce = initial.nonce;
  if (initial.nonce > 0) renderCard({ animate: false });
  syncUrl();
  els.appStatus.textContent = '';

  const api = {
    getState: getPublicState,
    setWord(rawWord, options = {}) {
      const result = commitWord(rawWord, {
        resetOverrides: options.resetOverrides !== false,
        animate: options.animate !== false,
      });
      return result.ok;
    },
    shuffleLayout() {
      return shuffleLayout();
    },
    applyOverrides(overrides = {}) {
      applyOverrides(overrides);
      return getPublicState();
    },
    resetOverrides() {
      resetOverrides();
      return getPublicState();
    },
    getCopyText() {
      return buildCopyText(state.model);
    },
    downloadPng: handleDownloadPng,
    downloadSvg: handleDownloadSvg,
    copyText: handleCopyText,
    openOverridesEditor() {
      els.editor.open = true;
    },
  };

  window.HanYuXinjie = api;
  document.documentElement.setAttribute('data-app-ready', 'true');
  return api;
}
