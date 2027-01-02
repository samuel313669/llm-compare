/*
 * CHIP-8 Forge — application layer (UI, CRT renderer, debugger workbench).
 * Pure vanilla JavaScript. The VM, assembler, disassembler and all three ROM
 * programs are inlined from src/core.js and src/programs.js by scripts/build.mjs.
 */
(function () {
  'use strict';

  const Core = window.Chip8Core;
  const Programs = window.Chip8Programs;
  if (!Core || !Programs) {
    throw new Error('CHIP-8 Forge 核心模块未能加载');
  }

  const {
    Chip8VM,
    assemble,
    disassembleInstruction,
    hex,
    FONT_ADDRESS,
    MAX_PROGRAM_SIZE,
    DISPLAY_WIDTH,
    DISPLAY_HEIGHT
  } = Core;
  const { DEMOS } = Programs;

  const $ = (id) => document.getElementById(id);
  const esc = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const DEMO_BY_ID = Object.fromEntries(DEMOS.map((demo) => [demo.id, demo]));
  const DEMO_SCREEN = {
    pong: 'PHOSPHOR PONG',
    breakout: 'BRICK BREAKER',
    stars: 'ORBITAL BULLSEYE'
  };
  const THEME_CRT = {
    amber: { rgb: [255, 196, 96] },
    green: { rgb: [112, 255, 158] },
    ice: { rgb: [120, 227, 255] }
  };
  const PHYSICAL_TO_HEX = {
    '1': 1, '2': 2, '3': 3, '4': 0xC,
    'q': 4, 'w': 5, 'e': 6, 'r': 0xD,
    'a': 7, 's': 8, 'd': 9, 'f': 0xE,
    'z': 0xA, 'x': 0, 'c': 0xB, 'v': 0xF
  };
  const HEX_TO_PHYS = ['X', '1', '2', '3', 'Q', 'W', 'E', 'A', 'S', 'D', 'Z', 'C', '4', 'R', 'F', 'V'];
  const KEYPAD_LAYOUT = [0x1, 0x2, 0x3, 0xC, 0x4, 0x5, 0x6, 0xD, 0x7, 0x8, 0x9, 0xE, 0xA, 0x0, 0xB, 0xF];
  const MNEMONICS = new Set([
    'CLS', 'RET', 'JP', 'CALL', 'SE', 'SNE', 'LD', 'ADD', 'OR', 'AND', 'XOR',
    'SUB', 'SUBN', 'SHR', 'SHL', 'RND', 'DRW', 'SKP', 'SKNP'
  ]);
  const PIXEL_COUNT = DISPLAY_WIDTH * DISPLAY_HEIGHT;

  const dom = {
    sourceEditor: $('sourceEditor'),
    highlightCode: $('highlightCode'),
    lineNumbersInner: $('lineNumbersInner'),
    editorShell: $('editorShell'),
    editorMeta: $('editorMeta'),
    demoSummary: $('demoSummary'),
    demoControls: $('demoControls'),
    demoTabs: Array.from(document.querySelectorAll('.demo-tab')),
    diagnostics: $('diagnostics'),
    btnAssemble: $('btnAssemble'),
    btnRun: $('btnRun'),
    btnPause: $('btnPause'),
    btnStep: $('btnStep'),
    btnReset: $('btnReset'),
    btnExport: $('btnExport'),
    btnImport: $('btnImport'),
    fileInput: $('fileInput'),
    speedSlider: $('speedSlider'),
    speedValue: $('speedValue'),
    crtScreen: $('crtScreen'),
    crtCanvas: $('crtCanvas'),
    runStatus: $('runStatus'),
    statusText: $('statusText'),
    runtimeNotice: $('runtimeNotice'),
    screenOsd: $('screenOsd'),
    screenOsdMini: $('screenOsdMini'),
    statHz: $('statHz'),
    statFps: $('statFps'),
    statCycles: $('statCycles'),
    statPc: $('statPc'),
    btnScanlines: $('btnScanlines'),
    btnTrails: $('btnTrails'),
    btnMute: $('btnMute'),
    keypadGrid: $('keypadGrid'),
    regGrid: $('regGrid'),
    specialGrid: $('specialGrid'),
    cyclesMeta: $('cyclesMeta'),
    stackNote: $('stackNote'),
    stackList: $('stackList'),
    tabDisasm: $('tabDisasm'),
    tabHex: $('tabHex'),
    disasmList: $('disasmList'),
    hexPanel: $('hexPanel'),
    hexList: $('hexList'),
    hexPcNote: $('hexPcNote'),
    memHint: $('memHint')
  };

  /* ========================================================================
   * VM, program + UI state
   * ====================================================================== */

  const vm = new Chip8VM({ random: Math.random });
  let activeDemo = DEMOS[0];
  let currentProgram = null;

  const state = {
    running: false,
    speedHz: 1500,
    theme: 'amber',
    scanlines: true,
    trails: true,
    muted: false,
    activeTab: 'disasm',
    dirty: false,
    importedMeta: null,
    breakpoints: new Set(),
    skipBreakpointPc: null,
    errorLines: new Set(),
    cycleAcc: 0,
    timerAcc: 0,
    lastTs: 0,
    displayVersionSeen: 0,
    displayDirtySince: 0,
    lastPresentTime: 0,
    frameStamps: [],
    fps: 0,
    status: { mode: 'ready', label: '就绪', detail: '' },
    lastDomSync: 0,
    lastHexSync: 0,
    prevSnapshot: null,
    stackSig: '',
    disasmPc: null,
    hexDirty: true,
    hexBuilt: false,
    hexRefs: null,
    hexLastPcRow: -1,
    hexLastIRow: -1,
    pressedSources: new Map(),
    activePointer: new Map(),
    activePhysicalKeys: new Map(),
    keypadButtons: new Map(),
    tileRefs: null,
    needsRender: true,
    screenLabel: DEMO_SCREEN.pong
  };

  /* ========================================================================
   * CRT renderer: 64x32 phosphor trail buffer -> 768x384 canvas with bloom
   * ====================================================================== */

  const trail = new Float32Array(PIXEL_COUNT);
  const bufferCanvas = document.createElement('canvas');
  bufferCanvas.width = DISPLAY_WIDTH;
  bufferCanvas.height = DISPLAY_HEIGHT;
  const bufferCtx = bufferCanvas.getContext('2d');
  const bufferImage = bufferCtx.createImageData(DISPLAY_WIDTH, DISPLAY_HEIGHT);
  // Bloom is computed on a 3x low-resolution canvas and then upscaled; this keeps
  // the soft phosphor halo while avoiding a full 768x384 blur pass every frame.
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = DISPLAY_WIDTH * 3;
  glowCanvas.height = DISPLAY_HEIGHT * 3;
  const glowCtx = glowCanvas.getContext('2d');
  const screenCtx = dom.crtCanvas.getContext('2d');

  function drawScreen() {
    const rgb = THEME_CRT[state.theme].rgb;
    const data = bufferImage.data;
    for (let i = 0; i < PIXEL_COUNT; i++) {
      const value = trail[i];
      const p = i * 4;
      if (value <= 0.012) {
        data[p + 3] = 0;
      } else {
        data[p] = rgb[0];
        data[p + 1] = rgb[1];
        data[p + 2] = rgb[2];
        data[p + 3] = Math.round(Math.min(1, value) * 255);
      }
    }
    bufferCtx.putImageData(bufferImage, 0, 0);

    glowCtx.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
    glowCtx.save();
    glowCtx.filter = 'blur(3px)';
    glowCtx.imageSmoothingEnabled = true;
    glowCtx.drawImage(bufferCanvas, 0, 0, glowCanvas.width, glowCanvas.height);
    glowCtx.restore();

    const w = dom.crtCanvas.width;
    const h = dom.crtCanvas.height;
    screenCtx.globalCompositeOperation = 'source-over';
    screenCtx.filter = 'none';
    screenCtx.globalAlpha = 1;
    screenCtx.clearRect(0, 0, w, h);
    screenCtx.fillStyle = '#050705';
    screenCtx.fillRect(0, 0, w, h);

    // Phosphor bloom pass (soft halo from the low-res blurred layer).
    screenCtx.save();
    screenCtx.globalCompositeOperation = 'lighter';
    screenCtx.imageSmoothingEnabled = true;
    screenCtx.globalAlpha = 0.95;
    screenCtx.drawImage(glowCanvas, 0, 0, w, h);
    screenCtx.restore();

    // Crisp 64x32 pixel matrix pass.
    screenCtx.save();
    screenCtx.imageSmoothingEnabled = false;
    screenCtx.drawImage(bufferCanvas, 0, 0, w, h);
    screenCtx.restore();
  }

  function presentFrame(force, now) {
    if (vm.displayVersion === state.displayVersionSeen) return false;
    if (state.displayDirtySince === 0) state.displayDirtySince = now;
    const gap = vm.cycles - vm.lastDisplayOpCycle;
    const ready = !!force || !state.running || vm.halted || gap >= 8 ||
      (now - state.displayDirtySince) >= 90;
    if (!ready) return false;

    state.displayVersionSeen = vm.displayVersion;
    state.displayDirtySince = 0;
    state.lastPresentTime = now;
    state.frameStamps.push(now);
    while (state.frameStamps.length > 0 && now - state.frameStamps[0] > 1000) {
      state.frameStamps.shift();
    }
    state.fps = state.frameStamps.length;
    state.needsRender = true;
    return true;
  }

  function resetPresentation() {
    trail.fill(0);
    state.displayVersionSeen = vm.displayVersion;
    state.displayDirtySince = 0;
    state.lastPresentTime = 0;
    state.frameStamps = [];
    state.fps = 0;
    state.needsRender = false;
    drawScreen();
  }

  /* ========================================================================
   * Web Audio square-wave beeper (ST > 0)
   * ====================================================================== */

  const AudioEngine = {
    ctx: null,
    osc: null,
    amp: null,
    lastActive: false,
    tried: false,

    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          try { this.ctx.resume().catch(() => {}); } catch (err) { /* ignore */ }
        }
        return;
      }
      if (this.tried) return;
      this.tried = true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        const ctx = new AC();
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = 440;
        const amp = ctx.createGain();
        amp.gain.value = 0;
        osc.connect(amp);
        amp.connect(ctx.destination);
        osc.start();
        this.ctx = ctx;
        this.osc = osc;
        this.amp = amp;
        this.lastActive = false;
        if (ctx.state === 'suspended') {
          try { ctx.resume().catch(() => {}); } catch (err) { /* ignore */ }
        }
      } catch (err) {
        this.ctx = null;
        this.osc = null;
        this.amp = null;
      }
    },

    setLevel(active) {
      if (!this.amp || !this.ctx) return;
      const target = active ? 0.045 : 0;
      try {
        this.amp.gain.setTargetAtTime(target, this.ctx.currentTime, 0.004);
      } catch (err) {
        try { this.amp.gain.value = target; } catch (err2) { /* ignore */ }
      }
    },

    update(shouldSound) {
      const active = !!shouldSound;
      if (active !== this.lastActive) {
        this.lastActive = active;
        this.setLevel(active);
      }
    },

    status() {
      return {
        contextCreated: !!this.ctx,
        contextState: this.ctx ? this.ctx.state : 'none',
        muted: state.muted,
        active: this.lastActive
      };
    }
  };

  /* ========================================================================
   * Status / transport
   * ====================================================================== */

  function syncTransport() {
    const halted = vm.halted;
    dom.btnRun.disabled = state.running || halted;
    dom.btnPause.disabled = !state.running;
    dom.btnStep.disabled = halted;
    dom.btnReset.disabled = false;
    dom.btnRun.classList.toggle('is-active', state.running);
    dom.btnPause.classList.toggle('is-active', !state.running && !halted && state.status.mode === 'paused');
    document.body.dataset.mode = state.status.mode;
    document.body.dataset.running = state.running ? 'true' : 'false';
    document.body.dataset.pc = '0x' + hex(vm.pc, 3);
    document.body.dataset.cycles = String(vm.cycles);
  }

  function applyStatus() {
    const s = state.status;
    dom.runStatus.dataset.mode = s.mode;
    dom.statusText.textContent = s.label;
    dom.runStatus.title = s.detail || s.label;
    if (s.detail && s.mode !== 'running') {
      dom.runtimeNotice.hidden = false;
      dom.runtimeNotice.dataset.kind = s.mode;
      dom.runtimeNotice.textContent = s.detail;
    } else {
      dom.runtimeNotice.hidden = true;
      dom.runtimeNotice.dataset.kind = '';
      dom.runtimeNotice.textContent = '';
    }
    syncTransport();
  }

  function setStatus(mode, label, detail) {
    state.status = { mode, label, detail: detail || '' };
    applyStatus();
  }

  /* ========================================================================
   * CPU execution / debug controls
   * ====================================================================== */

  function onVmHalted() {
    state.running = false;
    state.cycleAcc = 0;
    state.timerAcc = 0;
    const message = vm.error || '未知错误';
    setStatus('halted', '已停机', '运行时错误：' + message);
    AudioEngine.update(false);
    const now = performance.now();
    presentFrame(true, now);
    syncMonitor(true, now);
  }

  function advanceVM(elapsedMs, rawElapsedMs) {
    if (!state.running || vm.halted) return;

    // 60Hz timer tick, independent of selected CPU instruction rate. Timer catch-up
    // uses the real visible-frame delta (capped at 2s) while CPU work stays capped at 100ms.
    const timerPeriod = 1000 / 60;
    const timerWindow = Math.min(2000, Math.max(0, rawElapsedMs === undefined ? elapsedMs : rawElapsedMs));
    state.timerAcc += timerWindow;
    let ticks = 0;
    while (state.timerAcc >= timerPeriod && ticks < 125) {
      state.timerAcc -= timerPeriod;
      vm.tickTimers();
      ticks++;
      if (vm.halted) break;
    }
    if (state.timerAcc > timerPeriod) state.timerAcc = 0;
    if (vm.halted) {
      onVmHalted();
      return;
    }

    if (vm.waitingForKey !== null) {
      state.cycleAcc = 0;
      if (state.status.mode !== 'waiting') {
        setStatus('waiting', '等待按键', '等待按键输入（FX0A 阻塞中）…');
      }
      return;
    }

    state.cycleAcc += elapsedMs * state.speedHz / 1000;
    let budget = Math.floor(state.cycleAcc);
    state.cycleAcc -= budget;
    if (budget < 0) budget = 0;
    if (budget > 5000) budget = 5000;

    for (let n = 0; n < budget; n++) {
      if (vm.halted) break;

      if (vm.waitingForKey !== null) {
        state.cycleAcc = 0;
        if (state.status.mode !== 'waiting') {
          setStatus('waiting', '等待按键', '等待按键输入（FX0A 阻塞中）…');
        }
        break;
      }

      if (state.breakpoints.has(vm.pc) && state.skipBreakpointPc !== vm.pc) {
        state.running = false;
        state.skipBreakpointPc = null;
        state.cycleAcc = 0;
        state.timerAcc = 0;
        setStatus('breakpoint', '断点暂停', '断点命中 @ 0x' + hex(vm.pc, 3) + ' · 已暂停，可单步或继续运行');
        const now = performance.now();
        presentFrame(true, now);
        syncMonitor(true, now);
        return;
      }

      if (state.skipBreakpointPc === vm.pc) state.skipBreakpointPc = null;

      const res = vm.executeInstruction();
      if (!res.ok) {
        onVmHalted();
        return;
      }
      if (res.waiting) {
        state.cycleAcc = 0;
        if (state.status.mode !== 'waiting') {
          setStatus('waiting', '等待按键', '等待按键输入（FX0A 阻塞中）…');
        }
        break;
      }
    }
    if (vm.halted) onVmHalted();
  }

  function runMachine() {
    AudioEngine.unlock();
    if (vm.halted || state.running) return;
    state.running = true;
    state.skipBreakpointPc = state.breakpoints.has(vm.pc) ? vm.pc : null;
    state.cycleAcc = 0;
    state.timerAcc = 0;
    state.lastTs = performance.now();
    if (vm.waitingForKey !== null) {
      setStatus('waiting', '等待按键', '等待按键输入（FX0A 阻塞中）…');
    } else {
      setStatus('running', '运行中', '');
    }
    syncMonitor(true, performance.now());
  }

  function pauseMachine() {
    if (!state.running) return;
    state.running = false;
    state.cycleAcc = 0;
    state.timerAcc = 0;
    state.skipBreakpointPc = null;
    setStatus('paused', '已暂停', '');
    const now = performance.now();
    presentFrame(true, now);
    syncMonitor(true, now);
  }

  function stepOne() {
    AudioEngine.unlock();
    if (vm.halted) return;
    if (state.running) {
      state.running = false;
      state.cycleAcc = 0;
      state.timerAcc = 0;
    }
    state.skipBreakpointPc = null;
    const res = vm.executeInstruction();
    const now = performance.now();
    if (!res.ok) {
      onVmHalted();
      return;
    }
    if (res.waiting) {
      setStatus('waiting', '等待按键', '等待按键输入（FX0A 阻塞中）…');
    } else {
      setStatus('paused', '已暂停', '单步执行 → 0x' + hex(vm.pc, 3));
    }
    presentFrame(true, now);
    syncMonitor(true, now);
  }

  function resetMachine() {
    if (!currentProgram) return;
    state.running = false;
    state.cycleAcc = 0;
    state.timerAcc = 0;
    state.skipBreakpointPc = null;
    clearAllKeyInputs();
    vm.loadProgram(currentProgram.bytes);
    state.prevSnapshot = null;
    state.stackSig = '';
    state.disasmPc = null;
    state.hexDirty = true;
    resetPresentation();
    rebuildDisasm();
    setStatus('ready', '就绪', '');
    syncMonitor(true, performance.now());
  }

  /* ========================================================================
   * Editor: line numbers, syntax highlighting, diagnostics
   * ====================================================================== */

  function highlightLine(line) {
    const semi = line.indexOf(';');
    const code = semi >= 0 ? line.slice(0, semi) : line;
    const comment = semi >= 0 ? line.slice(semi) : '';
    let html = '';
    let i = 0;

    const labelMatch = /^(\s*)([A-Za-z_.][A-Za-z0-9_.]*)(\s*:)/.exec(code);
    if (labelMatch) {
      html += esc(labelMatch[1]);
      html += '<span class="tok-label">' + esc(labelMatch[2]) + '</span>';
      html += '<span class="tok-punct">' + esc(labelMatch[3]) + '</span>';
      i = labelMatch[0].length;
    }

    while (i < code.length) {
      const rest = code.slice(i);
      let m;
      if ((m = /^\s+/.exec(rest))) {
        html += esc(m[0]);
        i += m[0].length;
        continue;
      }
      if ((m = /^0[xX][0-9A-Fa-f]+/.exec(rest))) {
        html += '<span class="tok-number">' + esc(m[0]) + '</span>';
        i += m[0].length;
        continue;
      }
      if ((m = /^\d+/.exec(rest))) {
        html += '<span class="tok-number">' + esc(m[0]) + '</span>';
        i += m[0].length;
        continue;
      }
      if ((m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest))) {
        const word = m[0];
        const upper = word.toUpperCase();
        let cls = 'tok-ident';
        if (upper === 'DB') {
          cls = 'tok-directive';
        } else if (MNEMONICS.has(upper)) {
          cls = 'tok-mnemonic';
        } else if (/^[vV][0-9A-Fa-f]$/.test(word)) {
          cls = 'tok-register';
        } else if (word === 'I' || word === 'DT' || word === 'ST' || word === 'F' || word === 'B' || word === 'K') {
          cls = 'tok-register';
        }
        html += '<span class="' + cls + '">' + esc(word) + '</span>';
        i += word.length;
        continue;
      }
      if ((m = /^[,\[\]()]/.exec(rest))) {
        html += '<span class="tok-punct">' + esc(m[0]) + '</span>';
        i += 1;
        continue;
      }
      if ((m = /^:/.exec(rest))) {
        html += '<span class="tok-punct">:</span>';
        i += 1;
        continue;
      }
      html += esc(rest[0]);
      i += 1;
    }

    if (comment) html += '<span class="tok-comment">' + esc(comment) + '</span>';
    return html || '&#8203;';
  }

  function refreshEditorView() {
    const lines = dom.sourceEditor.value.split('\n');
    let gutter = '';
    let code = '';
    for (let i = 0; i < lines.length; i++) {
      const isError = state.errorLines.has(i + 1);
      gutter += '<div class="ln' + (isError ? ' error' : '') + '">' + (i + 1) + '</div>';
      code += '<span class="hl-line' + (isError ? ' line-error' : '') + '">' + highlightLine(lines[i]) + '</span>';
    }
    dom.lineNumbersInner.innerHTML = gutter;
    dom.highlightCode.innerHTML = code;
    syncEditorScroll();
  }

  function syncEditorScroll() {
    const ta = dom.sourceEditor;
    dom.highlightCode.style.transform = 'translate(' + (-ta.scrollLeft) + 'px,' + (-ta.scrollTop) + 'px)';
    dom.lineNumbersInner.style.transform = 'translateY(' + (-ta.scrollTop) + 'px)';
  }

  function updateEditorMeta() {
    let text;
    if (state.errorLines.size > 0) {
      text = (activeDemo ? activeDemo.name : '源码') + ' · ' + state.errorLines.size + ' 个错误';
    } else if (state.importedMeta && !state.dirty) {
      text = state.importedMeta;
    } else {
      const base = activeDemo ? activeDemo.name : 'CUSTOM';
      if (state.dirty) text = base + ' · 已修改';
      else if (currentProgram) text = base + ' · ' + currentProgram.byteCount + ' B';
      else text = base;
    }
    dom.editorMeta.textContent = text;
    dom.editorMeta.title = text;
  }

  function showDiagnosticsSuccess(result, label) {
    dom.diagnostics.className = 'diagnostics ok';
    const end = 0x200 + result.byteCount - 1;
    dom.diagnostics.innerHTML =
      '<div class="diag-ok"><span class="diag-mark">✓</span> 汇编成功 · <b>' + result.byteCount +
      '</b> 字节 → 0x200–0x' + hex(end, 3) + (label ? ' · ' + esc(label) : '') + '</div>';
    dom.diagnostics.scrollTop = 0;
    updateEditorMeta();
  }

  function showDiagnosticsErrors(errors) {
    dom.diagnostics.className = 'diagnostics error';
    dom.diagnostics.innerHTML =
      '<div class="diag-head">✕ 汇编失败 · ' + errors.length + ' 个错误（点击条目跳转到行）</div>' +
      errors.map((err) =>
        '<button type="button" class="diag-item" data-line="' + err.line + '">' +
        '<span class="diag-line">第 ' + err.line + ' 行</span>' +
        '<em>' + esc(err.code) + '</em>' +
        '<span>' + esc(err.message) + '</span></button>'
      ).join('');
    dom.diagnostics.scrollTop = 0;
    updateEditorMeta();
  }

  function showImportError(message) {
    state.errorLines.clear();
    refreshEditorView();
    dom.diagnostics.className = 'diagnostics error';
    dom.diagnostics.innerHTML =
      '<div class="diag-head">✕ 导入失败</div>' +
      '<div class="diag-item"><span>' + esc(message) + '</span></div>';
  }

  function jumpToLine(lineNumber) {
    const ta = dom.sourceEditor;
    const lines = ta.value.split('\n');
    const line = Math.max(1, Math.min(lines.length, Number(lineNumber) || 1));
    let start = 0;
    for (let i = 0; i < line - 1; i++) start += lines[i].length + 1;
    const end = start + lines[line - 1].length;
    ta.focus();
    ta.setSelectionRange(start, end);
    const lineTop = (line - 1) * 19;
    const lineBottom = lineTop + 19;
    if (lineTop < ta.scrollTop + 12) {
      ta.scrollTop = Math.max(0, lineTop - 40);
    } else if (lineBottom > ta.scrollTop + ta.clientHeight - 12) {
      ta.scrollTop = lineBottom - ta.clientHeight + 48;
    }
    syncEditorScroll();
  }

  function onEditorInput() {
    state.dirty = true;
    state.importedMeta = null;
    state.errorLines.clear();
    refreshEditorView();
    dom.diagnostics.className = 'diagnostics';
    dom.diagnostics.innerHTML = '<span class="diag-note">源码已修改，尚未汇编。按 Ctrl+Enter 或点击下方「汇编并烧录运行」。</span>';
    updateEditorMeta();
  }

  function onEditorKeyDown(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      const ta = dom.sourceEditor;
      ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end');
      onEditorInput();
    }
  }

  /* ========================================================================
   * Program loading / assembling / import-export
   * ====================================================================== */

  function updateDemoUI(demo) {
    dom.demoSummary.textContent = demo.summary;
    dom.demoControls.innerHTML = demo.controls.map((c) =>
      '<span class="ctrl-chip"><kbd>' + esc(c.keys) + '</kbd>' + esc(c.label) + '</span>'
    ).join('');
  }

  function setScreenLabel(text) {
    state.screenLabel = text;
    dom.screenOsd.textContent = text;
    dom.screenOsdMini.textContent = text;
  }

  function setDemoTabActive(id) {
    dom.demoTabs.forEach((btn) => {
      const active = btn.dataset.demo === id;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
  }

  function clearAllKeyInputs() {
    state.pressedSources.clear();
    state.activePointer.clear();
    state.activePhysicalKeys.clear();
    vm.releaseAllKeys();
    for (const btn of state.keypadButtons.values()) btn.classList.remove('pressed');
  }

  function prepareMachineForNewProgram(bytes) {
    clearAllKeyInputs();
    state.running = false;
    state.cycleAcc = 0;
    state.timerAcc = 0;
    state.skipBreakpointPc = null;
    state.breakpoints.clear();
    state.prevSnapshot = null;
    state.stackSig = '';
    state.disasmPc = null;
    state.hexDirty = true;
    state.hexLastPcRow = -1;
    state.hexLastIRow = -1;
    vm.loadProgram(bytes);
    resetPresentation();
  }

  function startRunningAfterLoad() {
    state.running = true;
    state.lastTs = performance.now();
    state.cycleAcc = 0;
    state.timerAcc = 0;
    state.status = { mode: 'running', label: '运行中', detail: '' };
    applyStatus();
    rebuildDisasm();
    syncMonitor(true, performance.now());
  }

  function loadDemo(id, options) {
    const demo = DEMO_BY_ID[id];
    if (!demo) return false;
    const opts = options || {};
    const asm = assemble(demo.source);
    activeDemo = demo;
    state.importedMeta = null;
    state.dirty = false;
    state.errorLines.clear();
    state.demoId = demo.id;
    document.body.dataset.demo = demo.id;
    dom.sourceEditor.value = demo.source;
    dom.sourceEditor.scrollTop = 0;
    dom.sourceEditor.scrollLeft = 0;
    refreshEditorView();
    updateDemoUI(demo);
    setDemoTabActive(demo.id);
    setScreenLabel(DEMO_SCREEN[demo.id] || demo.name);
    if (!asm.ok) {
      state.errorLines = new Set(asm.errors.map((e) => e.line));
      refreshEditorView();
      showDiagnosticsErrors(asm.errors);
      state.running = false;
      setStatus('halted', '汇编失败', '内置演示源码汇编失败');
      return false;
    }
    currentProgram = {
      bytes: Uint8Array.from(asm.bytes),
      byteCount: asm.byteCount,
      label: demo.name,
      demoId: demo.id
    };
    prepareMachineForNewProgram(currentProgram.bytes);
    showDiagnosticsSuccess(asm, demo.name);
    if (opts.autoRun === false) {
      setStatus('ready', '就绪', '');
      rebuildDisasm();
      syncMonitor(true, performance.now());
    } else {
      startRunningAfterLoad();
    }
    return true;
  }

  function assembleAndRunFromEditor() {
    const source = dom.sourceEditor.value;
    const result = assemble(source);
    if (!result.ok) {
      state.errorLines = new Set(result.errors.map((e) => e.line));
      state.dirty = true;
      refreshEditorView();
      showDiagnosticsErrors(result.errors);
      return false;
    }

    state.errorLines.clear();
    state.importedMeta = null;
    state.dirty = false;
    const label = activeDemo ? activeDemo.name + ' · 源码' : '自定义源码';
    currentProgram = {
      bytes: Uint8Array.from(result.bytes),
      byteCount: result.byteCount,
      label: label,
      demoId: activeDemo ? activeDemo.id : null
    };
    prepareMachineForNewProgram(currentProgram.bytes);
    refreshEditorView();
    if (activeDemo) {
      setScreenLabel(DEMO_SCREEN[activeDemo.id] || activeDemo.name);
      document.body.dataset.demo = activeDemo.id;
    } else {
      setScreenLabel('CUSTOM ROM');
      document.body.dataset.demo = 'custom';
      dom.demoSummary.textContent =
        '自定义源码已成功汇编并烧录：' + result.byteCount + ' 字节写入 0x200，正在虚拟 CPU 上执行。';
      dom.demoControls.innerHTML =
        '<span class="ctrl-chip"><kbd>0x200</kbd>入口地址</span>' +
        '<span class="ctrl-chip"><kbd>' + result.byteCount + ' B</kbd>机器码</span>';
    }
    showDiagnosticsSuccess(result, label);
    startRunningAfterLoad();
    return true;
  }

  function exportRom() {
    if (!currentProgram || !currentProgram.bytes || currentProgram.bytes.length === 0) return;
    const bytes = vm.memory.slice(vm.programStart, vm.programEnd);
    const blob = new Blob([bytes], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = (activeDemo ? activeDemo.id : 'custom') + '-forge.ch8';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function applyImportedBytes(bytes, filename) {
    if (!bytes || bytes.length === 0) {
      showImportError('文件为空：.ch8 ROM 至少需要 1 个字节。');
      return false;
    }
    if (bytes.length > MAX_PROGRAM_SIZE) {
      showImportError('文件过大：CHIP-8 程序从 0x200 起最多 ' + MAX_PROGRAM_SIZE + ' 字节，当前文件 ' + bytes.length + ' 字节。');
      return false;
    }
    const name = filename || 'imported.ch8';
    activeDemo = null;
    state.importedMeta = '外部 ROM · ' + bytes.length + ' B';
    state.dirty = false;
    state.errorLines.clear();
    document.body.dataset.demo = 'custom';
    setDemoTabActive(null);
    setScreenLabel('CUSTOM ROM');
    currentProgram = {
      bytes: Uint8Array.from(bytes),
      byteCount: bytes.length,
      label: name,
      demoId: null
    };
    prepareMachineForNewProgram(currentProgram.bytes);
    refreshEditorView();
    dom.demoSummary.textContent =
      '外部 .ch8 ROM 已载入：' + bytes.length + ' 字节写入 0x200。可单步、设断点调试；左侧当前源码未被覆盖，仍可继续编辑并重新烧录。';
    dom.demoControls.innerHTML =
      '<span class="ctrl-chip"><kbd>.ch8</kbd>' + esc(name) + '</span>' +
      '<span class="ctrl-chip"><kbd>' + bytes.length + ' B</kbd>0x200 起</span>';
    dom.diagnostics.className = 'diagnostics ok';
    dom.diagnostics.innerHTML =
      '<div class="diag-ok"><span class="diag-mark">✓</span> 已导入外部 ROM · <b>' + bytes.length +
      '</b> 字节 → 0x200 · 正在运行</div>';
    updateEditorMeta();
    startRunningAfterLoad();
    return true;
  }

  function importFile(file) {
    const reader = new FileReader();
    reader.onerror = () => showImportError('无法读取文件：' + (file && file.name ? file.name : '未知文件'));
    reader.onload = () => {
      try {
        applyImportedBytes(new Uint8Array(reader.result), file && file.name ? file.name : 'imported.ch8');
      } catch (err) {
        showImportError('导入失败：' + (err && err.message ? err.message : String(err)));
      }
    };
    reader.readAsArrayBuffer(file);
  }

  /* ========================================================================
   * Hardware monitor: registers, stack, disassembly, 4KB hex dump
   * ====================================================================== */

  function initMonitorDom() {
    let regHtml = '';
    for (let i = 0; i < 16; i++) {
      regHtml +=
        '<div class="reg" data-reg="v' + i + '" title="通用寄存器 V' + i.toString(16).toUpperCase() + '">' +
        '<span class="reg-name">V' + i.toString(16).toUpperCase() + '</span>' +
        '<span class="reg-val">00</span></div>';
    }
    dom.regGrid.innerHTML = regHtml;

    const specials = [['i', 'I'], ['pc', 'PC'], ['sp', 'SP'], ['dt', 'DT'], ['st', 'ST']];
    dom.specialGrid.innerHTML = specials.map(([key, name]) =>
      '<div class="reg special" data-reg="' + key + '" title="特殊寄存器 ' + name + '">' +
      '<span class="reg-name">' + name + '</span>' +
      '<span class="reg-val">' + (name === 'I' || name === 'PC' ? '0x200' : '0x00') + '</span></div>'
    ).join('');

    const vTiles = Array.from(dom.regGrid.querySelectorAll('.reg'));
    const vVals = vTiles.map((tile) => tile.querySelector('.reg-val'));
    const special = {};
    for (const [key] of specials) {
      const tile = dom.specialGrid.querySelector('[data-reg="' + key + '"]');
      special[key] = { tile: tile, val: tile.querySelector('.reg-val') };
    }
    state.tileRefs = { vTiles: vTiles, vVals: vVals, special: special };
  }

  const flashTimers = new WeakMap();

  function flashTile(tile) {
    if (!tile) return;
    const previousTimer = flashTimers.get(tile);
    if (previousTimer) clearTimeout(previousTimer);
    tile.classList.remove('flash');
    // Force a reflow so rapid consecutive writes re-trigger the flash animation.
    void tile.offsetWidth;
    tile.classList.add('flash');
    const timer = setTimeout(() => {
      tile.classList.remove('flash');
      flashTimers.delete(tile);
    }, 640);
    flashTimers.set(tile, timer);
  }

  function syncRegisters() {
    const prev = state.prevSnapshot;
    const refs = state.tileRefs;
    for (let i = 0; i < 16; i++) {
      const text = hex(vm.v[i], 2);
      const el = refs.vVals[i];
      if (el.textContent !== text) {
        el.textContent = text;
        if (prev) flashTile(refs.vTiles[i]);
      }
    }
    const specialValues = {
      i: vm.i, pc: vm.pc, sp: vm.sp, dt: vm.dt, st: vm.st
    };
    const specialTexts = {
      i: '0x' + hex(vm.i, 3),
      pc: '0x' + hex(vm.pc, 3),
      sp: '0x' + hex(vm.sp, 2),
      dt: '0x' + hex(vm.dt, 2),
      st: '0x' + hex(vm.st, 2)
    };
    for (const key of ['i', 'pc', 'sp', 'dt', 'st']) {
      const entry = refs.special[key];
      if (entry.val.textContent !== specialTexts[key]) {
        entry.val.textContent = specialTexts[key];
        if (prev && prev[key] !== specialValues[key]) flashTile(entry.tile);
      }
    }
    state.prevSnapshot = {
      v: Array.from(vm.v),
      i: vm.i, pc: vm.pc, sp: vm.sp, dt: vm.dt, st: vm.st
    };
  }

  function syncStack() {
    const values = [];
    for (let i = 0; i < vm.sp; i++) values.push(vm.stack[i]);
    const sig = vm.sp + '|' + values.join(',');
    if (sig === state.stackSig) return;
    state.stackSig = sig;
    dom.stackNote.textContent = 'SP 0x' + hex(vm.sp, 2) + ' / 16';
    if (vm.sp === 0) {
      dom.stackList.innerHTML = '<div class="stack-empty">— 栈为空 · 等待 CALL 指令 —</div>';
      return;
    }
    let html = '';
    for (let level = vm.sp; level >= 1; level--) {
      const isTop = level === vm.sp;
      html +=
        '<div class="stack-item' + (isTop ? ' top' : '') + '">' +
        '<span class="stack-badge">#' + hex(level, 2) +
        (isTop ? '<span class="stack-top-tag">TOP</span>' : '') + '</span>' +
        '<span class="stack-addr">→ 0x' + hex(vm.stack[level - 1], 3) + '</span></div>';
    }
    dom.stackList.innerHTML = html;
  }

  function scrollElementIntoView(container, element, pad) {
    if (!container || !element) return;
    const margin = pad === undefined ? 4 : pad;
    const c = container.getBoundingClientRect();
    const r = element.getBoundingClientRect();
    if (r.top < c.top + margin) {
      container.scrollTop -= (c.top + margin - r.top);
    } else if (r.bottom > c.bottom - margin) {
      container.scrollTop += (r.bottom - c.bottom + margin);
    }
  }

  function updateDisasmCurrent() {
    if (state.disasmPc === vm.pc) return;
    const previous = dom.disasmList.querySelector('.disasm-row.current');
    if (previous) previous.classList.remove('current');
    const row = dom.disasmList.querySelector('.disasm-row[data-addr="' + vm.pc + '"]');
    if (row) {
      row.classList.add('current');
      if (state.activeTab === 'disasm') scrollElementIntoView(dom.disasmList, row, 8);
    }
    state.disasmPc = vm.pc;
  }

  function rebuildDisasm() {
    state.disasmPc = null;
    if (!currentProgram || !currentProgram.bytes || currentProgram.bytes.length === 0) {
      dom.disasmList.innerHTML = '<div class="disasm-empty">没有已加载的程序</div>';
      return;
    }
    let html = '';
    const length = currentProgram.bytes.length;
    for (let off = 0; off < length; off += 2) {
      const addr = 0x200 + off;
      const b0 = vm.memory[addr] || 0;
      const b1 = off + 1 < length ? (vm.memory[addr + 1] || 0) : 0;
      const inst = disassembleInstruction(vm.memory, addr);
      const hasBp = state.breakpoints.has(addr);
      html +=
        '<button type="button" class="disasm-row' + (hasBp ? ' has-bp' : '') + '" data-addr="' + addr +
        '" role="option" aria-label="0x' + hex(addr, 3) + ' ' + esc(inst.text) + '">' +
        '<span class="bp-dot"></span>' +
        '<span class="d-addr">0x' + hex(addr, 3) + '</span>' +
        '<span class="d-raw">' + hex(b0, 2) + ' ' + hex(b1, 2) + '</span>' +
        '<span class="d-text">' + esc(inst.text) + '</span></button>';
    }
    dom.disasmList.innerHTML = html || '<div class="disasm-empty">程序为空</div>';
    dom.disasmList.scrollTop = 0;
    updateDisasmCurrent();
  }

  function asciiFor(base) {
    let text = '';
    for (let k = 0; k < 16; k++) {
      const value = vm.memory[base + k];
      if (value >= 32 && value <= 126) {
        const ch = String.fromCharCode(value);
        if (ch === ' ') text += '&nbsp;';
        else if (ch === '&') text += '&amp;';
        else if (ch === '<') text += '&lt;';
        else if (ch === '>') text += '&gt;';
        else text += ch;
      } else {
        text += '.';
      }
    }
    return text;
  }

  function ensureHexBuilt() {
    if (state.hexBuilt && !state.hexDirty) return;
    const programLength = currentProgram ? currentProgram.byteCount : 0;
    const fontEnd = FONT_ADDRESS + 80;
    let html = '';
    for (let base = 0; base < 4096; base += 16) {
      let bytes = '';
      for (let k = 0; k < 16; k++) {
        const addr = base + k;
        const value = vm.memory[addr];
        let cls = 'h-byte';
        if (addr >= FONT_ADDRESS && addr < fontEnd) cls += ' font';
        else if (addr >= 0x200 && addr < 0x200 + programLength) cls += ' program';
        if (value !== 0) cls += ' nonzero';
        bytes += '<span class="' + cls + '">' + hex(value, 2) + '</span>';
      }
      html +=
        '<div class="hex-row" data-base="' + base + '">' +
        '<span class="h-addr">' + hex(base, 4) + '</span>' +
        '<span class="h-bytes">' + bytes + '</span>' +
        '<span class="h-ascii">' + asciiFor(base) + '</span></div>';
    }
    dom.hexList.innerHTML = html;
    state.hexRefs = {
      rows: Array.from(dom.hexList.querySelectorAll('.hex-row')),
      bytes: Array.from(dom.hexList.querySelectorAll('.h-byte')),
      ascii: Array.from(dom.hexList.querySelectorAll('.h-ascii'))
    };
    state.hexBuilt = true;
    state.hexDirty = false;
    state.hexLastPcRow = -1;
    state.hexLastIRow = -1;
  }

  function syncHexDump() {
    if (!state.hexBuilt || state.hexDirty) ensureHexBuilt();
    const refs = state.hexRefs;
    const programLength = currentProgram ? currentProgram.byteCount : 0;
    const fontEnd = FONT_ADDRESS + 80;
    const changedRows = new Set();
    for (let i = 0; i < 4096; i++) {
      const text = hex(vm.memory[i], 2);
      const el = refs.bytes[i];
      if (el.textContent !== text) {
        el.textContent = text;
        el.classList.toggle('font', i >= FONT_ADDRESS && i < fontEnd);
        el.classList.toggle('program', i >= 0x200 && i < 0x200 + programLength);
        el.classList.toggle('nonzero', vm.memory[i] !== 0);
        changedRows.add(i >> 4);
      }
    }
    for (const rowIndex of changedRows) {
      const asciiEl = refs.ascii[rowIndex];
      if (asciiEl) asciiEl.innerHTML = asciiFor(rowIndex * 16);
    }
    const pcRow = vm.pc >> 4;
    const iRow = vm.i >> 4;
    if (state.hexLastPcRow !== pcRow || state.hexLastIRow !== iRow) {
      if (refs.rows[state.hexLastPcRow]) refs.rows[state.hexLastPcRow].classList.remove('pc-row');
      if (refs.rows[state.hexLastIRow]) refs.rows[state.hexLastIRow].classList.remove('i-row');
      if (refs.rows[pcRow]) refs.rows[pcRow].classList.add('pc-row');
      if (refs.rows[iRow]) refs.rows[iRow].classList.add('i-row');
      state.hexLastPcRow = pcRow;
      state.hexLastIRow = iRow;
    }
    dom.hexPcNote.textContent = 'PC 0x' + hex(vm.pc, 3) + ' · I 0x' + hex(vm.i, 3);
  }

  function updateTelemetry() {
    dom.statHz.textContent = String(state.speedHz);
    dom.statFps.textContent = String(state.fps);
    dom.statCycles.textContent = String(vm.cycles);
    dom.statPc.textContent = '0x' + hex(vm.pc, 3);
    dom.cyclesMeta.textContent = vm.cycles + ' CYC';
    document.body.dataset.pc = '0x' + hex(vm.pc, 3);
    document.body.dataset.cycles = String(vm.cycles);
  }

  function syncMonitor(force, now) {
    const ts = now === undefined ? performance.now() : now;
    if (!force && ts - state.lastDomSync < 34) return;
    state.lastDomSync = ts;
    syncRegisters();
    syncStack();
    updateTelemetry();
    updateDisasmCurrent();
    if (state.activeTab === 'hex') {
      if (force || ts - state.lastHexSync > 110) {
        syncHexDump();
        state.lastHexSync = ts;
      }
    }
  }

  function switchTab(tab) {
    const next = tab === 'hex' ? 'hex' : 'disasm';
    state.activeTab = next;
    const isHex = next === 'hex';
    dom.tabDisasm.classList.toggle('active', !isHex);
    dom.tabDisasm.setAttribute('aria-selected', !isHex ? 'true' : 'false');
    dom.tabHex.classList.toggle('active', isHex);
    dom.tabHex.setAttribute('aria-selected', isHex ? 'true' : 'false');
    dom.disasmList.hidden = isHex;
    dom.hexPanel.hidden = !isHex;
    if (isHex) {
      dom.memHint.textContent = '4KB 线性内存 · 0x000–0xFFF · 高亮 PC / I 行';
      syncHexDump();
      const row = state.hexRefs.rows[vm.pc >> 4];
      if (row) scrollElementIntoView(dom.hexList, row, 4);
    } else {
      dom.memHint.textContent = state.breakpoints.size > 0
        ? '已设置 ' + state.breakpoints.size + ' 个断点 · 点击行取消'
        : '点击指令行设置 / 取消红色断点';
      state.disasmPc = null;
      updateDisasmCurrent();
    }
  }

  function handleDisasmClick(e) {
    const row = e.target.closest('.disasm-row');
    if (!row) return;
    const addr = Number(row.dataset.addr);
    if (!Number.isInteger(addr)) return;
    if (state.breakpoints.has(addr)) {
      state.breakpoints.delete(addr);
      row.classList.remove('has-bp');
    } else {
      state.breakpoints.add(addr);
      row.classList.add('has-bp');
    }
    dom.memHint.textContent = state.breakpoints.size > 0
      ? '已设置 ' + state.breakpoints.size + ' 个断点 · 点击行取消'
      : '点击指令行设置 / 取消红色断点';
  }

  /* ========================================================================
   * Keyboard + virtual keypad input
   * ====================================================================== */

  function buildKeypad() {
    dom.keypadGrid.innerHTML = KEYPAD_LAYOUT.map((hexKey) => {
      const hexLabel = hexKey.toString(16).toUpperCase();
      const phys = HEX_TO_PHYS[hexKey];
      return (
        '<button type="button" class="key" data-hex="' + hexKey + '" aria-label="HEX 键 ' + hexLabel +
        '，实体键 ' + phys + '">' +
        '<span class="key-hex">' + hexLabel + '</span>' +
        '<span class="key-phys"><b>' + phys + '</b><em>KEY</em></span></button>'
      );
    }).join('');

    for (const button of dom.keypadGrid.querySelectorAll('.key')) {
      const hexKey = Number(button.dataset.hex);
      state.keypadButtons.set(hexKey, button);

      button.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        AudioEngine.unlock();
        try { button.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        state.activePointer.set(e.pointerId, hexKey);
        keyDownSource(hexKey, 'ptr:' + e.pointerId);
      });
      const release = (e) => {
        const held = state.activePointer.get(e.pointerId);
        if (held === undefined) return;
        state.activePointer.delete(e.pointerId);
        keyUpSource(held, 'ptr:' + e.pointerId);
      };
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
      button.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  function keyDownSource(hexKey, sourceId) {
    let set = state.pressedSources.get(hexKey);
    if (!set) {
      set = new Set();
      state.pressedSources.set(hexKey, set);
    }
    if (set.has(sourceId)) return;
    set.add(sourceId);
    if (set.size > 1) return;

    const wasWaiting = vm.waitingForKey !== null;
    const satisfied = vm.keyDown(hexKey);
    const button = state.keypadButtons.get(hexKey);
    if (button) button.classList.add('pressed');

    if (wasWaiting && satisfied) {
      if (state.running) {
        if (state.status.mode === 'waiting') setStatus('running', '运行中', '');
      } else if (state.status.mode === 'waiting') {
        setStatus('paused', '已暂停', '');
      }
      syncMonitor(true, performance.now());
    }
  }

  function keyUpSource(hexKey, sourceId) {
    const set = state.pressedSources.get(hexKey);
    if (!set) return;
    set.delete(sourceId);
    if (set.size === 0) {
      state.pressedSources.delete(hexKey);
      vm.keyUp(hexKey);
      const button = state.keypadButtons.get(hexKey);
      if (button) button.classList.remove('pressed');
    }
  }

  function isEditableTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'TEXTAREA' || tag === 'INPUT' || target.isContentEditable === true;
  }

  function onGlobalKeyDown(e) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      AudioEngine.unlock();
      assembleAndRunFromEditor();
      return;
    }
    if (e.code === 'F5' || e.key === 'F5') {
      e.preventDefault();
      AudioEngine.unlock();
      runMachine();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditableTarget(e.target)) return;
    const key = String(e.key || '').toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(PHYSICAL_TO_HEX, key)) return;
    e.preventDefault();
    if (e.repeat) return;
    const hexKey = PHYSICAL_TO_HEX[key];
    state.activePhysicalKeys.set(key, hexKey);
    AudioEngine.unlock();
    keyDownSource(hexKey, 'kb:' + key);
  }

  function onGlobalKeyUp(e) {
    const key = String(e.key || '').toLowerCase();
    if (!state.activePhysicalKeys.has(key)) return;
    const hexKey = state.activePhysicalKeys.get(key);
    state.activePhysicalKeys.delete(key);
    keyUpSource(hexKey, 'kb:' + key);
  }

  /* ========================================================================
   * Theme / CRT effect controls / speed
   * ====================================================================== */

  function setTheme(theme) {
    if (!THEME_CRT[theme]) return;
    state.theme = theme;
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll('.theme-btn').forEach((btn) => {
      const active = btn.dataset.theme === theme;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    state.needsRender = true;
  }

  function setToggleButton(button, on) {
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.classList.toggle('on', !!on);
  }

  function toggleScanlines() {
    state.scanlines = !state.scanlines;
    dom.crtScreen.classList.toggle('scanlines', state.scanlines);
    setToggleButton(dom.btnScanlines, state.scanlines);
  }

  function toggleTrails() {
    state.trails = !state.trails;
    setToggleButton(dom.btnTrails, state.trails);
    state.needsRender = true;
  }

  function toggleMute() {
    AudioEngine.unlock();
    state.muted = !state.muted;
    setToggleButton(dom.btnMute, state.muted);
    dom.btnMute.title = state.muted ? '取消静音，恢复方波蜂鸣' : '切换方波蜂鸣静音';
    AudioEngine.update(state.running && !state.muted && !vm.halted && vm.st > 0);
  }

  function setSpeed(value) {
    let v = Number(value);
    if (!Number.isFinite(v)) v = 1500;
    v = Math.max(60, Math.min(1500, Math.round(v)));
    state.speedHz = v;
    dom.speedSlider.value = String(v);
    dom.speedValue.textContent = v + ' Hz';
    dom.statHz.textContent = String(v);
    const pct = ((v - 60) / (1500 - 60)) * 100;
    dom.speedSlider.style.setProperty('--slider-pct', pct.toFixed(2) + '%');
    state.cycleAcc = 0;
    state.lastTs = performance.now();
  }

  /* ========================================================================
   * Event wiring + main rAF loop
   * ====================================================================== */

  function bindEvents() {
    dom.btnRun.addEventListener('click', () => { AudioEngine.unlock(); runMachine(); });
    dom.btnPause.addEventListener('click', pauseMachine);
    dom.btnStep.addEventListener('click', stepOne);
    dom.btnReset.addEventListener('click', resetMachine);
    dom.btnAssemble.addEventListener('click', () => { AudioEngine.unlock(); assembleAndRunFromEditor(); });
    dom.btnExport.addEventListener('click', exportRom);
    dom.btnImport.addEventListener('click', () => {
      dom.fileInput.value = '';
      dom.fileInput.click();
    });
    dom.fileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) importFile(file);
      e.target.value = '';
    });

    dom.speedSlider.addEventListener('input', () => setSpeed(dom.speedSlider.value));

    document.querySelectorAll('.theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTheme(btn.dataset.theme));
    });
    dom.btnScanlines.addEventListener('click', toggleScanlines);
    dom.btnTrails.addEventListener('click', toggleTrails);
    dom.btnMute.addEventListener('click', toggleMute);

    dom.demoTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        AudioEngine.unlock();
        loadDemo(btn.dataset.demo);
      });
    });

    dom.tabDisasm.addEventListener('click', () => switchTab('disasm'));
    dom.tabHex.addEventListener('click', () => switchTab('hex'));
    dom.disasmList.addEventListener('click', handleDisasmClick);

    dom.diagnostics.addEventListener('click', (e) => {
      const item = e.target.closest('.diag-item');
      if (item && item.dataset.line) jumpToLine(Number(item.dataset.line));
    });

    dom.sourceEditor.addEventListener('input', onEditorInput);
    dom.sourceEditor.addEventListener('scroll', syncEditorScroll);
    dom.sourceEditor.addEventListener('keydown', onEditorKeyDown);

    window.addEventListener('keydown', onGlobalKeyDown);
    window.addEventListener('keyup', onGlobalKeyUp);
    window.addEventListener('blur', () => {
      clearAllKeyInputs();
    });
    document.addEventListener('visibilitychange', () => {
      state.lastTs = 0;
    });
  }

  function frame(now) {
    const rawDtMs = state.lastTs ? Math.max(0, now - state.lastTs) : 16.67;
    const dtMs = Math.min(100, rawDtMs);
    state.lastTs = now;

    if (state.running) advanceVM(dtMs, rawDtMs);

    const presented = presentFrame(false, now);
    const decay = state.trails ? Math.pow(2.8e-5, dtMs / 1000) : 0;
    let needsDraw = presented || state.needsRender;
    for (let i = 0; i < PIXEL_COUNT; i++) {
      if (vm.display[i]) {
        trail[i] = 1;
      } else if (trail[i] > 0) {
        trail[i] *= decay;
        if (trail[i] < 0.015) trail[i] = 0;
        needsDraw = true;
      }
    }
    if (needsDraw) {
      drawScreen();
      state.needsRender = false;
    }

    AudioEngine.update(state.running && !state.muted && !vm.halted && vm.st > 0);
    if (state.frameStamps.length > 0 && now - state.frameStamps[state.frameStamps.length - 1] > 1000) {
      state.frameStamps = [];
      state.fps = 0;
    }
    syncMonitor(false, now);
    window.requestAnimationFrame(frame);
  }

  function init() {
    initMonitorDom();
    buildKeypad();
    bindEvents();
    setSpeed(1500);
    setTheme('amber');
    setToggleButton(dom.btnScanlines, true);
    setToggleButton(dom.btnTrails, true);
    setToggleButton(dom.btnMute, false);
    dom.crtScreen.classList.add('scanlines');
    switchTab('disasm');
    loadDemo('pong');
    window.requestAnimationFrame(frame);
  }

  // Small public handle for inspection / automated browser tests.
  window.CHIP8Forge = {
    get vm() { return vm; },
    get state() { return state; },
    get activeDemo() { return activeDemo ? activeDemo.id : null; },
    get program() {
      return currentProgram
        ? { label: currentProgram.label, byteCount: currentProgram.byteCount, bytes: Array.from(currentProgram.bytes) }
        : null;
    },
    loadDemo: loadDemo,
    assembleAndRun: assembleAndRunFromEditor,
    run: runMachine,
    pause: pauseMachine,
    step: stepOne,
    reset: resetMachine,
    setSpeed: setSpeed,
    setTheme: setTheme,
    switchTab: switchTab,
    exportBytes() {
      return currentProgram ? Array.from(vm.memory.slice(vm.programStart, vm.programEnd)) : [];
    },
    importBytes(bytes, filename) {
      try {
        return applyImportedBytes(Uint8Array.from(bytes), filename || 'imported.ch8');
      } catch (err) {
        return false;
      }
    },
    audioState() { return AudioEngine.status(); }
  };

  init();
})();