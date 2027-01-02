/* ============================================================
   App: 计算器 (calculator)
   - 标准型：加 / 减 / 乘 / 除、小数点、清除(C) / 清除当前(CE) / 退格
   - 连续运算（即时执行）、重复按 = 重复上次运算、±、√、1/x、%
   - 存储器 MC / MR / MS / M+，键盘输入，除零等错误处理
   ============================================================ */
(function () {
  'use strict';
  const W = window.Win95;
  const { registerApp, addStyles, el, iconEl, dialog } = W;

  addStyles('calculator', `
    .calc-root { padding: 4px 6px 6px; gap: 5px; background: #c0c0c0; }
    .calc-display {
      flex: none;
      height: 34px;
      padding: 4px 8px 2px;
      background: #ffffff;
      color: #000000;
      font-family: "Fixedsys", "Courier New", "SimSun", monospace;
      font-size: 20px;
      line-height: 26px;
      text-align: right;
      white-space: nowrap;
      overflow: hidden;
      -webkit-user-select: text;
      user-select: text;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #808080,
                  inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #0a0a0a;
    }
    .calc-display.error { color: #800000; font-size: 15px; letter-spacing: 0; }
    .calc-statusrow { flex: none; display: flex; align-items: stretch; gap: 4px; height: 24px; }
    .calc-mem {
      flex: none; width: 22px; display: flex; align-items: center; justify-content: center;
      font-weight: bold; font-size: 11px; color: #9a9a9a;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #808080,
                  inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #0a0a0a;
      background: #c0c0c0;
    }
    .calc-mem.active { color: #000000; }
    .calc-memrow { flex: 1 1 auto; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
    .calc-btn {
      min-width: 0;
      height: auto;
      min-height: 0;
      padding: 0 2px;
      font-size: 13px;
      line-height: 1;
    }
    .calc-btn:active:not(:disabled) { padding: 1px 1px 0 3px; }
    .calc-btn.mem { font-size: 12px; font-weight: bold; color: #000080; }
    .calc-btn.op { font-weight: bold; color: #000080; font-size: 15px; }
    .calc-btn.fn { font-size: 12px; }
    .calc-btn.eq { font-weight: bold; color: #800000; font-size: 15px; }
    .calc-grid {
      flex: 1 1 auto;
      min-height: 0;
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      grid-template-rows: repeat(5, 1fr);
      gap: 4px;
    }
    .calc-grid .span2 { grid-column: span 2; }
    .calc-about { display: flex; align-items: flex-start; gap: 12px; line-height: 1.6; }
    .calc-about-icon { flex: none; width: 32px; height: 32px; }
    .calc-about-icon .icon { width: 32px; height: 32px; }
  `);

  const MAX_DIGITS = 15;

  function formatNumber(n) {
    if (typeof n !== 'number' || !isFinite(n)) return null;
    if (Object.is(n, -0)) n = 0;
    if (n === 0) return '0';
    const abs = Math.abs(n);
    let s;
    if (abs >= 1e15 || abs < 1e-9) {
      s = n.toExponential(9);
      s = s.replace(/\.?0+e/, 'e').replace('e+', 'e');
      return s;
    }
    s = String(parseFloat(n.toPrecision(14)));
    if (s.indexOf('e') !== -1) {
      s = n.toFixed(10).replace(/\.?0+$/, '');
      if (s === '-0' || s === '') s = '0';
    }
    return s;
  }

  function applyOp(a, b, op) {
    if (op === '+') return a + b;
    if (op === '-') return a - b;
    if (op === '*') return a * b;
    if (op === '/') {
      if (b === 0) return null;
      return a / b;
    }
    return b;
  }

  registerApp({
    id: 'calculator',
    name: '计算器',
    icon: 'calculator',
    width: 268,
    height: 306,
    minWidth: 268,
    minHeight: 306,
    singleton: true,
    resizable: false,
    maximizable: false,
    minimizable: true,
    create: function (win) {
      /* ---------- 状态 ---------- */
      let display = '0';
      let acc = null;
      let pendingOp = null;
      let lastOp = null;
      let lastOperand = null;
      let memory = 0;
      let waiting = false;   // 刚按过运算符，等待输入右操作数
      let fresh = true;      // 当前显示是计算结果，下一个数字直接覆盖
      let error = false;
      let errorMsg = '';

      const root = el('div', { class: 'app-root calc-root' });
      const menubar = W.buildMenuBar([
        {
          label: '编辑(&E)',
          items: [
            { label: '复制(&C)', accel: 'Ctrl+C', action: function () { copyDisplay(); } },
            { label: '粘贴(&P)', accel: 'Ctrl+V', action: function () { pasteDisplay(); } },
          ],
        },
        {
          label: '查看(&V)',
          items: [
            { label: '标准型(&S)', checked: true, action: function () {} },
          ],
        },
        {
          label: '帮助(&H)',
          items: [
            {
              label: '关于计算器(&A)',
              action: function () {
                const box = el('div', { class: 'calc-about' });
                const ic = el('div', { class: 'calc-about-icon' });
                ic.appendChild(iconEl('calculator', 32));
                box.appendChild(ic);
                box.appendChild(el('div', {
                  html: '<b>Microsoft 计算器</b><br>版本 4.00.950<br>版权所有 (C) 1981-1995 Microsoft Corp.<br>' +
                    '<span style="color:#404040">标准型：支持键盘输入与记忆功能。</span>',
                }));
                dialog({
                  title: '关于计算器',
                  width: 350,
                  content: box,
                  buttons: [{ label: '确定', value: 'ok', default: true }],
                });
              },
            },
          ],
        },
      ]);

      const displayEl = el('div', {
        class: 'calc-display',
        role: 'status',
        'aria-live': 'polite',
        'aria-label': '计算器显示',
        'data-role': 'display',
        text: '0',
      });

      const statusRow = el('div', { class: 'calc-statusrow' });
      const memEl = el('div', { class: 'calc-mem', title: '存储器', text: 'M' });
      const memRow = el('div', { class: 'calc-memrow' });
      const grid = el('div', { class: 'calc-grid' });

      root.appendChild(menubar);
      root.appendChild(displayEl);
      statusRow.appendChild(memEl);
      statusRow.appendChild(memRow);
      root.appendChild(statusRow);
      root.appendChild(grid);
      win.body.appendChild(root);

      function makeButton(key, label, cls, title) {
        const b = el('button', {
          type: 'button',
          class: 'calc-btn' + (cls ? ' ' + cls : ''),
          text: label,
          dataset: { key: key },
          title: title || label,
          'aria-label': title || label,
        });
        b.addEventListener('click', function () {
          press(key);
          try { b.blur(); } catch (err) { /* ignore */ }
        });
        return b;
      }

      /* 存储器行 */
      [['MC', 'MC', '清除存储器'], ['MR', 'MR', '读出存储器'], ['MS', 'MS', '存入存储器'], ['M+', 'M+', '累加到存储器']]
        .forEach(function (d) { memRow.appendChild(makeButton(d[0], d[1], 'mem', d[2])); });

      /* 主键盘 5 × 5 */
      const layout = [
        [['BS', '退格', 'fn span2', '退格（删除最后一位）'], ['CE', 'CE', 'fn', '清除当前输入'], ['C', 'C', 'fn', '全部清除'], ['NEG', '±', 'fn', '正负号']],
        [['7', '7', ''], ['8', '8', ''], ['9', '9', ''], ['/', '÷', 'op', '除'], ['SQRT', '√', 'fn', '平方根']],
        [['4', '4', ''], ['5', '5', ''], ['6', '6', ''], ['*', '×', 'op', '乘'], ['PERCENT', '%', 'fn', '百分比']],
        [['1', '1', ''], ['2', '2', ''], ['3', '3', ''], ['-', '−', 'op', '减'], ['RECIP', '1/x', 'fn', '倒数']],
        [['0', '0', 'span2'], ['.', '.', ''], ['+', '+', 'op', '加'], ['=', '=', 'eq', '等于']],
      ];
      layout.forEach(function (row) {
        row.forEach(function (d) {
          grid.appendChild(makeButton(d[0], d[1], d[2] || '', d[3] || d[1]));
        });
      });

      function updateDisplay() {
        displayEl.textContent = display;
        displayEl.classList.toggle('error', error);
        displayEl.title = error ? errorMsg : display;
        memEl.classList.toggle('active', memory !== 0);
      }

      function resetAll() {
        display = '0';
        acc = null;
        pendingOp = null;
        lastOp = null;
        lastOperand = null;
        waiting = false;
        fresh = true;
        error = false;
        errorMsg = '';
        updateDisplay();
      }

      function setError(msg) {
        error = true;
        errorMsg = msg;
        display = msg;
        acc = null;
        pendingOp = null;
        lastOp = null;
        lastOperand = null;
        waiting = false;
        fresh = true;
        updateDisplay();
      }

      function currentValue() {
        const v = parseFloat(display);
        return isNaN(v) ? 0 : v;
      }

      function inputDigit(d) {
        if (waiting || fresh) {
          display = d;
          waiting = false;
          fresh = false;
          lastOp = null;
          lastOperand = null;
          return;
        }
        const digitCount = display.replace(/[-.]/g, '').length;
        if (digitCount >= MAX_DIGITS) return;
        if (display === '0') display = d;
        else if (display === '-0') display = '-' + d;
        else display += d;
        lastOp = null;
        lastOperand = null;
      }

      function inputDot() {
        if (waiting || fresh) {
          display = '0.';
          waiting = false;
          fresh = false;
          lastOp = null;
          lastOperand = null;
          return;
        }
        if (display.indexOf('.') === -1) display += '.';
      }

      function backspace() {
        if (error) { resetAll(); return; }
        if (waiting) return;
        if (display.length <= 1 || (display.length === 2 && display.charAt(0) === '-')) {
          display = '0';
          fresh = true;
        } else {
          display = display.slice(0, -1);
          fresh = false;
        }
        lastOp = null;
        lastOperand = null;
      }

      function clearEntry() {
        if (error) { resetAll(); return; }
        display = '0';
        waiting = false;
        fresh = true;
        lastOp = null;
        lastOperand = null;
      }

      function negate() {
        if (error) return;
        if (display === '0') {
          if (waiting) { display = '-0'; waiting = false; fresh = false; }
          return;
        }
        if (display.charAt(0) === '-') display = display.slice(1);
        else display = '-' + display;
        waiting = false;
      }

      function applyOperator(op) {
        if (error) return;
        const v = currentValue();
        if (pendingOp !== null && !waiting) {
          const r = applyOp(acc, v, pendingOp);
          if (r === null) { setError('除数不能为零'); return; }
          const f = formatNumber(r);
          if (f === null) { setError('溢出'); return; }
          acc = r;
          display = f;
        } else if (pendingOp === null) {
          acc = v;
        }
        pendingOp = op;
        waiting = true;
        fresh = false;
        lastOp = null;
        lastOperand = null;
        updateDisplay();
      }

      function equals() {
        if (error) return;
        const v = currentValue();
        if (pendingOp !== null) {
          const b = waiting ? acc : v;
          const r = applyOp(acc, b, pendingOp);
          if (r === null) { setError('除数不能为零'); return; }
          const f = formatNumber(r);
          if (f === null) { setError('溢出'); return; }
          lastOp = pendingOp;
          lastOperand = b;
          pendingOp = null;
          acc = null;
          display = f;
          waiting = false;
          fresh = true;
          updateDisplay();
          return;
        }
        if (lastOp !== null) {
          const r = applyOp(v, lastOperand, lastOp);
          if (r === null) { setError('除数不能为零'); return; }
          const f = formatNumber(r);
          if (f === null) { setError('溢出'); return; }
          display = f;
          waiting = false;
          fresh = true;
          updateDisplay();
        }
      }

      function unary(kind) {
        if (error) return;
        const v = currentValue();
        let r;
        if (kind === 'SQRT') {
          if (v < 0) { setError('函数输入无效'); return; }
          r = Math.sqrt(v);
        } else if (kind === 'RECIP') {
          if (v === 0) { setError('除数不能为零'); return; }
          r = 1 / v;
        } else if (kind === 'PERCENT') {
          if (pendingOp !== null && acc !== null) {
            if (pendingOp === '+' || pendingOp === '-') r = acc * v / 100;
            else r = v / 100;
          } else {
            r = 0;
          }
        } else {
          return;
        }
        const f = formatNumber(r);
        if (f === null) { setError('溢出'); return; }
        display = f;
        waiting = false;
        fresh = true;
        lastOp = null;
        lastOperand = null;
        updateDisplay();
      }

      function memoryAction(kind) {
        if (kind === 'MC') {
          memory = 0;
        } else if (kind === 'MS') {
          if (!error) memory = currentValue();
        } else if (kind === 'M+') {
          if (!error) memory = formatNumber(memory + currentValue()) === null ? memory : parseFloat(formatNumber(memory + currentValue()));
        } else if (kind === 'MR') {
          if (error) resetAll();
          const f = formatNumber(memory);
          display = f === null ? '0' : f;
          waiting = false;
          fresh = true;
          lastOp = null;
          lastOperand = null;
        }
        updateDisplay();
      }

      function press(key) {
        key = String(key);
        if (key === 'C') { resetAll(); return; }
        if (key === 'CE') { clearEntry(); updateDisplay(); return; }
        if (key === 'BS') { backspace(); updateDisplay(); return; }

        if (error) {
          resetAll();
          if (/^[0-9.]$/.test(key)) {
            /* 错误后输入数字：从头开始并继续处理该数字 */
          } else if (key === 'MC' || key === 'MR' || key === 'MS' || key === 'M+') {
            memoryAction(key);
            return;
          } else {
            return;
          }
        }

        if (/^[0-9]$/.test(key)) inputDigit(key);
        else if (key === '.') inputDot();
        else if (key === '+' || key === '-' || key === '*' || key === '/') applyOperator(key);
        else if (key === '=') { equals(); return; }
        else if (key === 'NEG') negate();
        else if (key === 'SQRT' || key === 'RECIP' || key === 'PERCENT') { unary(key); return; }
        else if (key === 'MC' || key === 'MR' || key === 'MS' || key === 'M+') { memoryAction(key); return; }
        updateDisplay();
      }

      function copyDisplay() {
        const text = error ? '' : display;
        if (!text) return;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).catch(function () {});
        } catch (err) { /* ignore */ }
      }

      function pasteDisplay() {
        if (!navigator.clipboard || !navigator.clipboard.readText) return;
        navigator.clipboard.readText().then(function (text) {
          const m = String(text || '').replace(/,/g, '').match(/-?\d+(\.\d+)?/);
          if (!m) return;
          if (error) resetAll();
          display = formatNumber(parseFloat(m[0])) || '0';
          waiting = false;
          fresh = true;
          updateDisplay();
        }).catch(function () { /* 权限被拒时忽略 */ });
      }

      /* ---------- 键盘输入 ---------- */
      function onKeyDown(e) {
        if (e.isComposing) return;
        if (!win.isActive()) return;
        if (document.querySelector('.window.dialog-window')) return;
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
        const ctrl = e.ctrlKey || e.metaKey;
        if (ctrl) {
          const k = e.key.toLowerCase();
          if (k === 'c') { e.preventDefault(); copyDisplay(); }
          else if (k === 'v') { e.preventDefault(); pasteDisplay(); }
          return;
        }
        if (e.altKey) return;
        const map = {
          '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
          '.': '.', ',': '.', '+': '+', '-': '-', '*': '*', 'x': '*', 'X': '*', '/': '/',
          '=': '=', 'Enter': '=', 'Escape': 'C', 'Delete': 'CE', 'Backspace': 'BS', '%': 'PERCENT',
          'c': 'C', 'C': 'C',
        };
        const key = map[e.key];
        if (!key) return;
        e.preventDefault();
        press(key);
      }
      document.addEventListener('keydown', onKeyDown);

      win.onFocus = function () {
        /* 激活时无需额外操作：键盘监听在 document 上按 isActive 过滤 */
      };
      win.onClose = function () {
        document.removeEventListener('keydown', onKeyDown);
      };

      resetAll();

      return {
        win: win,
        press: press,
        getDisplay: function () { return display; },
        getState: function () {
          return {
            display: display, acc: acc, pendingOp: pendingOp, lastOp: lastOp, lastOperand: lastOperand,
            memory: memory, waiting: waiting, fresh: fresh, error: error, errorMsg: errorMsg,
          };
        },
        isError: function () { return error; },
        clear: function () { resetAll(); },
        clearEntry: function () { press('CE'); },
        backspace: function () { press('BS'); },
        getMemory: function () { return memory; },
        pressKey: press,
      };
    },
  });
})();