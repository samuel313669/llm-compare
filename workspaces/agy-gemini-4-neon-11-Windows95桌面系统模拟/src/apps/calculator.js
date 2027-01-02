(function () {
  window.Win95 = window.Win95 || {};

  // Shared clipboard buffer across Calculator instances
  let internalClipboard = '';
  const MAX_INPUT_DIGITS = 16;

  function cleanNumber(num) {
    if (!Number.isFinite(num)) return num;
    if (num === 0) return 0;
    const rounded = parseFloat(num.toPrecision(12));
    return rounded === 0 ? 0 : rounded;
  }

  function formatDisplay(num) {
    const cleaned = cleanNumber(num);
    if (!Number.isFinite(cleaned)) return '结果超出范围';
    if (cleaned === 0) return '0';
    if (Math.abs(cleaned) >= 1e15 || (Math.abs(cleaned) > 0 && Math.abs(cleaned) < 1e-11)) {
      return cleaned.toExponential(10).replace(/\.?0+e/, 'e');
    }
    return String(cleaned);
  }

  function parseNumericString(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim().replace(/,/g, '');
    if (!trimmed) return null;
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(trimmed)) return null;
    const n = Number(trimmed);
    if (!Number.isFinite(n)) return null;
    return cleanNumber(n);
  }

  function createButton(label, key, variantClass) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'calc-btn ' + variantClass;
    btn.dataset.key = key;
    btn.textContent = label;
    btn.tabIndex = -1;
    return btn;
  }

  function launch() {
    let displayValue = '0';
    let accumulator = null;
    let pendingOp = null;
    let waitingForOperand = false;
    let replaceNextDigit = false;
    let lastOp = null;
    let lastOperand = null;
    let memoryValue = 0;
    let errorState = false;

    const flashTimers = new Map();
    const buttonMap = new Map();

    // Build window body content
    const container = document.createDocumentFragment();

    const calcBody = document.createElement('div');
    calcBody.className = 'calc-body';

    const displayEl = document.createElement('div');
    displayEl.className = 'win95-field calc-display';
    displayEl.setAttribute('data-calc-display', '');
    displayEl.setAttribute('aria-live', 'polite');
    displayEl.textContent = '0';

    // Top row: Memory indicator + Back / CE / C
    const topRow = document.createElement('div');
    topRow.className = 'calc-top-row';

    const memSlot = document.createElement('div');
    memSlot.className = 'calc-mem-slot';

    const memIndicator = document.createElement('div');
    memIndicator.className = 'calc-mem-indicator';
    memIndicator.setAttribute('data-calc-mem-indicator', '');
    memIndicator.textContent = '';
    memSlot.appendChild(memIndicator);

    const clearGroup = document.createElement('div');
    clearGroup.className = 'calc-clear-group';

    const topButtons = [
      ['Back', 'Backspace', 'calc-btn-maroon'],
      ['CE', 'CE', 'calc-btn-maroon'],
      ['C', 'C', 'calc-btn-maroon']
    ];
    for (const [label, key, cls] of topButtons) {
      const btn = createButton(label, key, cls);
      buttonMap.set(key, btn);
      clearGroup.appendChild(btn);
    }

    topRow.appendChild(memSlot);
    topRow.appendChild(clearGroup);

    // Main 6-column x 4-row keypad (Col 1: Memory, Cols 2-6: Digits, Operators, Unary & Equals)
    const keypad = document.createElement('div');
    keypad.className = 'calc-keypad';

    const memCol = document.createElement('div');
    memCol.className = 'calc-mem-col';
    const memButtons = [
      ['MC', 'MC', 'calc-btn-mem'],
      ['MR', 'MR', 'calc-btn-mem'],
      ['MS', 'MS', 'calc-btn-mem'],
      ['M+', 'M+', 'calc-btn-mem']
    ];
    for (const [label, key, cls] of memButtons) {
      const btn = createButton(label, key, cls);
      buttonMap.set(key, btn);
      memCol.appendChild(btn);
    }

    const mainGrid = document.createElement('div');
    mainGrid.className = 'calc-main-grid';
    const gridButtons = [
      ['7', '7', 'calc-btn-blue'],
      ['8', '8', 'calc-btn-blue'],
      ['9', '9', 'calc-btn-blue'],
      ['/', '/', 'calc-btn-red'],
      ['sqrt', 'sqrt', 'calc-btn-unary'],

      ['4', '4', 'calc-btn-blue'],
      ['5', '5', 'calc-btn-blue'],
      ['6', '6', 'calc-btn-blue'],
      ['*', '*', 'calc-btn-red'],
      ['%', '%', 'calc-btn-unary'],

      ['1', '1', 'calc-btn-blue'],
      ['2', '2', 'calc-btn-blue'],
      ['3', '3', 'calc-btn-blue'],
      ['-', '-', 'calc-btn-red'],
      ['1/x', '1/x', 'calc-btn-unary'],

      ['0', '0', 'calc-btn-blue'],
      ['+/-', '+/-', 'calc-btn-blue'],
      ['.', '.', 'calc-btn-blue'],
      ['+', '+', 'calc-btn-red'],
      ['=', '=', 'calc-btn-red']
    ];
    for (const [label, key, cls] of gridButtons) {
      const btn = createButton(label, key, cls);
      buttonMap.set(key, btn);
      mainGrid.appendChild(btn);
    }

    keypad.appendChild(memCol);
    keypad.appendChild(mainGrid);

    calcBody.appendChild(displayEl);
    calcBody.appendChild(topRow);
    calcBody.appendChild(keypad);

    // UI render helpers
    function updateDisplay() {
      displayEl.textContent = displayValue;
      displayEl.classList.toggle('calc-display-error', errorState);
    }

    function updateMemoryIndicator() {
      memIndicator.textContent = memoryValue !== 0 ? 'M' : '';
    }

    function parseCurrentDisplay() {
      const n = parseFloat(displayValue);
      return Number.isFinite(n) ? n : 0;
    }

    function setError(message) {
      errorState = true;
      displayValue = message;
      accumulator = null;
      pendingOp = null;
      waitingForOperand = false;
      replaceNextDigit = true;
      lastOp = null;
      lastOperand = null;
      updateDisplay();
    }

    function clearAll() {
      displayValue = '0';
      accumulator = null;
      pendingOp = null;
      waitingForOperand = false;
      replaceNextDigit = false;
      lastOp = null;
      lastOperand = null;
      errorState = false;
      updateDisplay();
    }

    function clearEntry() {
      if (errorState) {
        clearAll();
        return;
      }
      displayValue = '0';
      waitingForOperand = false;
      replaceNextDigit = false;
      if (pendingOp === null) {
        lastOp = null;
        lastOperand = null;
      }
      updateDisplay();
    }

    function computeBinary(left, op, right) {
      let result;
      if (op === '+') {
        result = left + right;
      } else if (op === '-') {
        result = left - right;
      } else if (op === '*') {
        result = left * right;
      } else if (op === '/') {
        if (right === 0) {
          return { error: '除数不能为零' };
        }
        result = left / right;
      } else {
        return { value: right };
      }

      if (!Number.isFinite(result)) {
        return { error: '结果超出范围' };
      }
      return { value: cleanNumber(result) };
    }

    function inputDigit(digit) {
      if (errorState) {
        clearAll();
      }
      if (pendingOp === null) {
        lastOp = null;
        lastOperand = null;
      }
      if (waitingForOperand || replaceNextDigit) {
        displayValue = digit;
        waitingForOperand = false;
        replaceNextDigit = false;
      } else if (displayValue === '0') {
        displayValue = digit;
      } else if (displayValue === '-0') {
        displayValue = '-' + digit;
      } else {
        const digitCount = displayValue.replace(/[^0-9]/g, '').length;
        if (digitCount >= MAX_INPUT_DIGITS) return;
        displayValue += digit;
      }
      updateDisplay();
    }

    function inputDecimal() {
      if (errorState) {
        clearAll();
      }
      if (pendingOp === null) {
        lastOp = null;
        lastOperand = null;
      }
      if (waitingForOperand || replaceNextDigit) {
        displayValue = '0.';
        waitingForOperand = false;
        replaceNextDigit = false;
      } else if (!displayValue.includes('.')) {
        displayValue += '.';
      }
      updateDisplay();
    }

    function inputBackspace() {
      if (errorState) return;
      if (waitingForOperand || replaceNextDigit) return;
      if (
        displayValue.length <= 1 ||
        (displayValue.length === 2 && displayValue.startsWith('-'))
      ) {
        displayValue = '0';
      } else {
        displayValue = displayValue.slice(0, -1);
        if (displayValue === '-' || displayValue === '-0') {
          displayValue = '0';
        }
      }
      updateDisplay();
    }

    function inputOperator(nextOp) {
      if (errorState) return;
      const current = parseCurrentDisplay();

      if (pendingOp !== null && waitingForOperand) {
        // Changing operator before typing second operand replaces pendingOp
        pendingOp = nextOp;
        return;
      }

      if (accumulator === null) {
        accumulator = current;
      } else if (pendingOp !== null) {
        const res = computeBinary(accumulator, pendingOp, current);
        if (res.error) {
          setError(res.error);
          return;
        }
        accumulator = res.value;
        displayValue = formatDisplay(res.value);
        updateDisplay();
      }

      pendingOp = nextOp;
      waitingForOperand = true;
      replaceNextDigit = false;
    }

    function inputEquals() {
      if (errorState) return;
      const current = parseCurrentDisplay();

      if (pendingOp !== null && accumulator !== null) {
        const operand = current;
        const res = computeBinary(accumulator, pendingOp, operand);
        if (res.error) {
          setError(res.error);
          return;
        }
        lastOp = pendingOp;
        lastOperand = operand;
        accumulator = null;
        pendingOp = null;
        waitingForOperand = false;
        replaceNextDigit = true;
        displayValue = formatDisplay(res.value);
        updateDisplay();
      } else if (lastOp !== null && lastOperand !== null) {
        const res = computeBinary(current, lastOp, lastOperand);
        if (res.error) {
          setError(res.error);
          return;
        }
        waitingForOperand = false;
        replaceNextDigit = true;
        displayValue = formatDisplay(res.value);
        updateDisplay();
      }
    }

    function inputToggleSign() {
      if (errorState) return;
      if (displayValue === '0') return;
      if (displayValue.startsWith('-')) {
        displayValue = displayValue.slice(1);
      } else {
        displayValue = '-' + displayValue;
      }
      if (waitingForOperand) {
        waitingForOperand = false;
      }
      updateDisplay();
    }

    function inputSqrt() {
      if (errorState) return;
      const current = parseCurrentDisplay();
      if (current < 0) {
        setError('无效输入');
        return;
      }
      const res = cleanNumber(Math.sqrt(current));
      displayValue = formatDisplay(res);
      waitingForOperand = false;
      replaceNextDigit = true;
      updateDisplay();
    }

    function inputReciprocal() {
      if (errorState) return;
      const current = parseCurrentDisplay();
      if (current === 0) {
        setError('除数不能为零');
        return;
      }
      const res = cleanNumber(1 / current);
      if (!Number.isFinite(res)) {
        setError('结果超出范围');
        return;
      }
      displayValue = formatDisplay(res);
      waitingForOperand = false;
      replaceNextDigit = true;
      updateDisplay();
    }

    function inputPercent() {
      if (errorState) return;
      const current = parseCurrentDisplay();

      if (accumulator !== null && pendingOp !== null) {
        if (pendingOp === '+' || pendingOp === '-') {
          // Authentic Win95: 200 + 10 % -> 20, then = -> 220
          const pct = cleanNumber((accumulator * current) / 100);
          if (!Number.isFinite(pct)) {
            setError('结果超出范围');
            return;
          }
          displayValue = formatDisplay(pct);
          waitingForOperand = false;
          replaceNextDigit = true;
          updateDisplay();
        } else if (pendingOp === '*') {
          // Authentic Win95: 200 * 15 % -> 30, and = keeps 30
          const res = cleanNumber((accumulator * current) / 100);
          if (!Number.isFinite(res)) {
            setError('结果超出范围');
            return;
          }
          displayValue = formatDisplay(res);
          accumulator = null;
          pendingOp = null;
          waitingForOperand = false;
          replaceNextDigit = true;
          lastOp = null;
          lastOperand = null;
          updateDisplay();
        } else if (pendingOp === '/') {
          if (current === 0) {
            setError('除数不能为零');
            return;
          }
          const res = cleanNumber(accumulator / (current / 100));
          if (!Number.isFinite(res)) {
            setError('结果超出范围');
            return;
          }
          displayValue = formatDisplay(res);
          accumulator = null;
          pendingOp = null;
          waitingForOperand = false;
          replaceNextDigit = true;
          lastOp = null;
          lastOperand = null;
          updateDisplay();
        }
      } else {
        const res = cleanNumber(current / 100);
        displayValue = formatDisplay(res);
        waitingForOperand = false;
        replaceNextDigit = true;
        updateDisplay();
      }
    }

    function memoryClear() {
      memoryValue = 0;
      updateMemoryIndicator();
    }

    function memoryRecall() {
      if (errorState) {
        clearAll();
      }
      if (pendingOp === null) {
        lastOp = null;
        lastOperand = null;
      }
      displayValue = formatDisplay(memoryValue);
      waitingForOperand = false;
      replaceNextDigit = true;
      updateDisplay();
    }

    function memoryStore() {
      if (errorState) return;
      memoryValue = cleanNumber(parseCurrentDisplay());
      replaceNextDigit = true;
      updateMemoryIndicator();
    }

    function memoryAdd() {
      if (errorState) return;
      const next = cleanNumber(memoryValue + parseCurrentDisplay());
      if (!Number.isFinite(next)) {
        setError('结果超出范围');
        return;
      }
      memoryValue = next;
      replaceNextDigit = true;
      updateMemoryIndicator();
    }

    function applyPastedText(raw) {
      const parsed = parseNumericString(raw);
      if (parsed === null) return false;
      if (errorState) {
        clearAll();
      }
      if (pendingOp === null) {
        lastOp = null;
        lastOperand = null;
      }
      displayValue = formatDisplay(parsed);
      waitingForOperand = false;
      replaceNextDigit = true;
      updateDisplay();
      return true;
    }

    function copyValue() {
      if (errorState) return;
      const num = cleanNumber(parseCurrentDisplay());
      const text = formatDisplay(num);
      internalClipboard = text;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        try {
          navigator.clipboard.writeText(text).catch(() => {});
        } catch (_e) {
          // ignore sandbox clipboard errors
        }
      }
    }

    function pasteValue(explicitText) {
      if (typeof explicitText === 'string') {
        if (applyPastedText(explicitText)) return;
        if (internalClipboard) applyPastedText(internalClipboard);
        return;
      }
      if (internalClipboard) {
        applyPastedText(internalClipboard);
        return;
      }
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        try {
          navigator.clipboard.readText().then((txt) => {
            applyPastedText(txt);
          }).catch(() => {});
        } catch (_e) {
          // ignore sandbox clipboard errors
        }
      }
    }

    function handleKey(key) {
      if (/^[0-9]$/.test(key)) {
        inputDigit(key);
      } else if (key === '.') {
        inputDecimal();
      } else if (key === '+' || key === '-' || key === '*' || key === '/') {
        inputOperator(key);
      } else if (key === '=') {
        inputEquals();
      } else if (key === 'Backspace') {
        inputBackspace();
      } else if (key === 'CE') {
        clearEntry();
      } else if (key === 'C') {
        clearAll();
      } else if (key === '+/-') {
        inputToggleSign();
      } else if (key === 'sqrt') {
        inputSqrt();
      } else if (key === '%') {
        inputPercent();
      } else if (key === '1/x') {
        inputReciprocal();
      } else if (key === 'MC') {
        memoryClear();
      } else if (key === 'MR') {
        memoryRecall();
      } else if (key === 'MS') {
        memoryStore();
      } else if (key === 'M+') {
        memoryAdd();
      }
    }

    function flashButton(key) {
      const btn = buttonMap.get(key);
      if (!btn) return;
      btn.classList.add('calc-pressed');
      if (flashTimers.has(key)) {
        clearTimeout(flashTimers.get(key));
      }
      const tid = setTimeout(() => {
        btn.classList.remove('calc-pressed');
        flashTimers.delete(key);
      }, 90);
      flashTimers.set(key, tid);
    }

    // Event delegation on calcBody for mouse interactions
    calcBody.addEventListener('mousedown', (e) => {
      const btn = e.target.closest('.calc-btn');
      if (btn) {
        e.preventDefault();
      }
    });

    calcBody.addEventListener('click', (e) => {
      const btn = e.target.closest('.calc-btn');
      if (!btn) return;
      const key = btn.dataset.key;
      if (key) {
        handleKey(key);
      }
    });

    function showAbout() {
      if (window.Win95.dialog && typeof window.Win95.dialog.about === 'function') {
        window.Win95.dialog.about({
          title: '关于计算器',
          icon: 'calculator',
          appName: 'Windows 95 计算器',
          lines: [
            'Microsoft Windows 95 标准型计算器',
            '版本 4.00.950',
            '支持四则运算、百分比、平方根、倒数及内存寄存器。'
          ]
        });
      }
    }

    const menuBar = window.Win95.ui.createMenuBar([
      {
        id: 'edit',
        label: '编辑(E)',
        items: () => [
          {
            label: '复制(C)',
            shortcut: 'Ctrl+C',
            actionId: 'copy',
            onClick: copyValue
          },
          {
            label: '粘贴(P)',
            shortcut: 'Ctrl+V',
            actionId: 'paste',
            onClick: () => pasteValue()
          }
        ]
      },
      {
        id: 'view',
        label: '查看(V)',
        items: () => [
          {
            label: '标准型(T)',
            checked: true,
            actionId: 'standard',
            onClick: () => {}
          }
        ]
      },
      {
        id: 'help',
        label: '帮助(H)',
        items: () => [
          {
            label: '关于计算器(A)',
            actionId: 'about',
            onClick: showAbout
          }
        ]
      }
    ]);

    container.appendChild(menuBar);
    container.appendChild(calcBody);

    const win = window.Win95.wm.open({
      appId: 'calculator',
      title: '计算器',
      icon: 'calculator',
      width: 288,
      height: 296,
      minWidth: 270,
      minHeight: 285,
      resizable: false,
      maximizable: false,
      singleInstance: false,
      bodyClass: 'calc-window-body',
      contentEl: container
    });

    function isModalOpen() {
      return Boolean(document.querySelector('.win95-modal-backdrop'));
    }

    function onKeyDown(e) {
      if (!win.isActive() || isModalOpen()) return;

      const t = e.target;
      if (
        t &&
        (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
      ) {
        return;
      }

      if (e.altKey) return;

      if (e.ctrlKey || e.metaKey) {
        const lower = e.key.toLowerCase();
        if (lower === 'c') {
          e.preventDefault();
          copyValue();
        } else if (lower === 'v') {
          if (internalClipboard) {
            pasteValue(internalClipboard);
          }
        }
        return;
      }

      // If a menubar dropdown is open, close it on Escape instead of clearing
      if (e.key === 'Escape' && menuBar.querySelector('.win95-menubar-item.open')) {
        if (typeof menuBar._closeAll === 'function') {
          menuBar._closeAll();
        }
        e.preventDefault();
        return;
      }

      let mapped = null;
      if (/^[0-9]$/.test(e.key)) {
        mapped = e.key;
      } else if (e.key === '.' || e.key === 'Decimal') {
        mapped = '.';
      } else if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        mapped = e.key;
      } else if (e.key === 'Enter' || e.key === '=') {
        mapped = '=';
      } else if (e.key === 'Backspace') {
        mapped = 'Backspace';
      } else if (e.key === 'Escape') {
        mapped = 'C';
      } else if (e.key === 'Delete') {
        mapped = 'CE';
      } else if (e.key === '%') {
        mapped = '%';
      }

      if (mapped !== null) {
        e.preventDefault();
        e.stopPropagation();
        flashButton(mapped);
        handleKey(mapped);
      }
    }

    function onPaste(e) {
      if (!win.isActive() || isModalOpen()) return;
      const text = e.clipboardData ? e.clipboardData.getData('text') : '';
      if (text && parseNumericString(text) !== null) {
        e.preventDefault();
        pasteValue(text);
      }
    }

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('paste', onPaste);

    win.setOnClose(() => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('paste', onPaste);
      flashTimers.forEach((tid) => clearTimeout(tid));
      flashTimers.clear();
      if (menuBar && typeof menuBar._cleanup === 'function') {
        menuBar._cleanup();
      }
    });

    return win;
  }

  window.Win95.registerApp({
    id: 'calculator',
    name: '计算器',
    icon: 'calculator',
    launch
  });
})();
