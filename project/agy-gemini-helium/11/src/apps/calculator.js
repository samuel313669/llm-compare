(function (W) {
  "use strict";

  var MAX_INPUT_DIGITS = 16;
  var ERR_DIV_ZERO = "除数不能为零";
  var ERR_INVALID_FN = "函数输入无效";

  function cleanNumber(val) {
    var num = Number(val.toPrecision(12));
    return num === 0 ? 0 : num;
  }

  function computeBinary(a, op, b) {
    if (op === "+") return { ok: true, value: a + b };
    if (op === "-") return { ok: true, value: a - b };
    if (op === "*") return { ok: true, value: a * b };
    if (op === "/") {
      if (b === 0) return { ok: false, error: ERR_DIV_ZERO };
      return { ok: true, value: a / b };
    }
    return { ok: true, value: b };
  }

  function makeButton(def, onPress) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "win95-btn w95-calc-btn " + (def.cls || "");
    btn.dataset.key = def.key;
    btn.textContent = def.label;
    btn.setAttribute("aria-label", def.aria || def.label);
    if (def.title) btn.title = def.title;
    btn.addEventListener("click", function () {
      onPress(def.key);
    });
    return btn;
  }

  function launchCalculator(ctx) {
    var state = {
      display: "0",
      accumulator: null,
      pendingOp: null,
      lastOp: null,
      lastOperand: null,
      enteringNew: true,
      hasTypedOperand: false,
      memory: 0,
      errorLocked: false,
      clipboardText: "",
    };

    var root = document.createElement("div");
    root.className = "w95-calc-app";

    var panel = document.createElement("div");
    panel.className = "w95-calc-panel";

    var displayEl = document.createElement("div");
    displayEl.className = "bevel-inset w95-calc-display";
    displayEl.dataset.role = "calc-display";
    displayEl.setAttribute("role", "status");
    displayEl.setAttribute("aria-live", "polite");
    displayEl.setAttribute("aria-label", "计算器显示屏");
    displayEl.textContent = "0";

    var topRow = document.createElement("div");
    topRow.className = "w95-calc-top-row";

    var memEl = document.createElement("div");
    memEl.className = "bevel-inset w95-calc-mem";
    memEl.dataset.role = "calc-mem";
    memEl.setAttribute("aria-label", "记忆指示器");

    var clearGroup = document.createElement("div");
    clearGroup.className = "w95-calc-clear-group";

    var grid = document.createElement("div");
    grid.className = "w95-calc-grid";

    var memCol = document.createElement("div");
    memCol.className = "w95-calc-mem-col";

    var keysGrid = document.createElement("div");
    keysGrid.className = "w95-calc-keys";

    var buttonMap = {};
    var flashTimers = {};

    function registerButton(def, parent) {
      var btn = makeButton(def, handleKey);
      buttonMap[def.key] = btn;
      parent.appendChild(btn);
    }

    function flashButton(key) {
      var btn = buttonMap[key];
      if (!btn) return;
      if (flashTimers[key]) clearTimeout(flashTimers[key]);
      btn.classList.add("is-pressed");
      flashTimers[key] = setTimeout(function () {
        btn.classList.remove("is-pressed");
        delete flashTimers[key];
      }, 95);
    }

    function updateView() {
      displayEl.textContent = state.display;
      displayEl.classList.toggle("is-error", state.errorLocked);
      displayEl.classList.toggle("is-compact", !state.errorLocked && state.display.length > 13 && state.display.length <= 18);
      displayEl.classList.toggle("is-tiny", !state.errorLocked && state.display.length > 18);
      if (state.memory !== 0) {
        memEl.textContent = "M";
        memEl.title = "记忆值：" + state.memory;
      } else {
        memEl.textContent = "";
        memEl.title = "记忆为空";
      }
    }

    function currentValue() {
      var n = Number(state.display);
      return isNaN(n) ? 0 : n;
    }

    function clearAll() {
      state.display = "0";
      state.accumulator = null;
      state.pendingOp = null;
      state.lastOp = null;
      state.lastOperand = null;
      state.enteringNew = true;
      state.hasTypedOperand = false;
      state.errorLocked = false;
    }

    function setError(message) {
      state.display = message;
      state.accumulator = null;
      state.pendingOp = null;
      state.lastOp = null;
      state.lastOperand = null;
      state.enteringNew = true;
      state.hasTypedOperand = false;
      state.errorLocked = true;
    }

    function applyResult(res) {
      if (!res.ok) {
        setError(res.error);
        return false;
      }
      if (typeof res.value !== "number" || !isFinite(res.value) || isNaN(res.value)) {
        setError(ERR_INVALID_FN);
        return false;
      }
      state.display = String(cleanNumber(res.value));
      return true;
    }

    function inputDigit(d) {
      if (state.errorLocked) {
        clearAll();
      }
      if (state.enteringNew) {
        state.display = d;
        state.enteringNew = false;
        state.hasTypedOperand = true;
        return;
      }
      if (state.display === "0") {
        state.display = d;
      } else if (state.display === "-0") {
        state.display = "-" + d;
      } else {
        var digitCount = state.display.replace(/[-.]/g, "").length;
        if (digitCount < MAX_INPUT_DIGITS) {
          state.display += d;
        }
      }
      state.hasTypedOperand = true;
    }

    function inputDot() {
      if (state.errorLocked) {
        clearAll();
      }
      if (state.enteringNew) {
        state.display = "0.";
        state.enteringNew = false;
        state.hasTypedOperand = true;
        return;
      }
      if (state.display.indexOf(".") === -1) {
        state.display += ".";
      }
      state.hasTypedOperand = true;
    }

    function inputBackspace() {
      if (state.errorLocked || state.enteringNew) return;
      var next = state.display.slice(0, -1);
      if (next === "" || next === "-" || next === "-0") {
        state.display = "0";
      } else {
        state.display = next;
      }
    }

    function inputClearEntry() {
      if (state.errorLocked) {
        clearAll();
        return;
      }
      state.display = "0";
      state.enteringNew = true;
      state.hasTypedOperand = false;
    }

    function inputOperator(op) {
      if (state.errorLocked) return;
      var curr = currentValue();
      if (state.pendingOp !== null && state.hasTypedOperand) {
        var res = computeBinary(state.accumulator, state.pendingOp, curr);
        if (!applyResult(res)) return;
        state.accumulator = Number(state.display);
      } else if (state.pendingOp === null) {
        state.accumulator = curr;
      }
      state.pendingOp = op;
      state.enteringNew = true;
      state.hasTypedOperand = false;
    }

    function inputEquals() {
      if (state.errorLocked) return;
      var curr = currentValue();
      if (state.pendingOp !== null) {
        var usedOp = state.pendingOp;
        var res = computeBinary(state.accumulator, usedOp, curr);
        if (!applyResult(res)) return;
        state.lastOp = usedOp;
        state.lastOperand = curr;
        state.pendingOp = null;
        state.accumulator = null;
        state.enteringNew = true;
        state.hasTypedOperand = false;
      } else if (state.lastOp !== null && state.lastOperand !== null) {
        var repeatRes = computeBinary(curr, state.lastOp, state.lastOperand);
        if (!applyResult(repeatRes)) return;
        state.enteringNew = true;
        state.hasTypedOperand = false;
      }
    }

    function inputNegate() {
      if (state.errorLocked) return;
      if (currentValue() === 0 && state.display.indexOf(".") === -1) {
        state.display = "0";
        return;
      }
      if (currentValue() === 0) return;
      if (state.display.charAt(0) === "-") {
        state.display = state.display.slice(1);
      } else {
        state.display = "-" + state.display;
      }
      state.hasTypedOperand = true;
    }

    function inputSqrt() {
      if (state.errorLocked) return;
      var curr = currentValue();
      if (curr < 0) {
        setError(ERR_INVALID_FN);
        return;
      }
      if (!applyResult({ ok: true, value: Math.sqrt(curr) })) return;
      state.enteringNew = true;
      state.hasTypedOperand = true;
    }

    function inputPercent() {
      if (state.errorLocked) return;
      var curr = currentValue();
      var val = state.pendingOp !== null && state.accumulator !== null
        ? (state.accumulator * curr) / 100
        : curr / 100;
      if (!applyResult({ ok: true, value: val })) return;
      state.enteringNew = true;
      state.hasTypedOperand = true;
    }

    function inputInverse() {
      if (state.errorLocked) return;
      var curr = currentValue();
      if (curr === 0) {
        setError(ERR_DIV_ZERO);
        return;
      }
      if (!applyResult({ ok: true, value: 1 / curr })) return;
      state.enteringNew = true;
      state.hasTypedOperand = true;
    }

    function inputMemory(key) {
      if (state.errorLocked) return;
      if (key === "MC") {
        state.memory = 0;
      } else if (key === "MR") {
        state.display = String(cleanNumber(state.memory));
        state.enteringNew = true;
        state.hasTypedOperand = true;
      } else if (key === "MS") {
        var stored = cleanNumber(currentValue());
        state.memory = stored;
        state.enteringNew = true;
      } else if (key === "M+") {
        var sum = state.memory + currentValue();
        if (!isFinite(sum) || isNaN(sum)) {
          setError(ERR_INVALID_FN);
          return;
        }
        state.memory = cleanNumber(sum);
        state.enteringNew = true;
      }
    }

    function handleKey(key) {
      if (/^[0-9]$/.test(key)) {
        inputDigit(key);
      } else if (key === ".") {
        inputDot();
      } else if (key === "back") {
        inputBackspace();
      } else if (key === "CE") {
        inputClearEntry();
      } else if (key === "C") {
        clearAll();
      } else if (key === "+" || key === "-" || key === "*" || key === "/") {
        inputOperator(key);
      } else if (key === "=") {
        inputEquals();
      } else if (key === "neg") {
        inputNegate();
      } else if (key === "sqrt") {
        inputSqrt();
      } else if (key === "%") {
        inputPercent();
      } else if (key === "inv") {
        inputInverse();
      } else if (key === "MC" || key === "MR" || key === "MS" || key === "M+") {
        inputMemory(key);
      }
      updateView();
    }

    function copyDisplay() {
      if (state.errorLocked) return;
      state.clipboardText = state.display;
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        navigator.clipboard.writeText(state.display).catch(function () {});
      }
    }

    function applyPastedText(raw) {
      if (raw == null) return;
      var cleaned = String(raw).trim().replace(/,/g, "");
      if (!cleaned) return;
      var parsed = Number(cleaned);
      if (isNaN(parsed) || !isFinite(parsed)) return;
      if (state.errorLocked) clearAll();
      state.display = String(cleanNumber(parsed));
      state.enteringNew = true;
      state.hasTypedOperand = true;
      updateView();
    }

    function pasteValue() {
      if (navigator.clipboard && typeof navigator.clipboard.readText === "function") {
        navigator.clipboard.readText().then(function (text) {
          if (text && String(text).trim()) {
            applyPastedText(text);
          } else if (state.clipboardText) {
            applyPastedText(state.clipboardText);
          }
        }).catch(function () {
          if (state.clipboardText) applyPastedText(state.clipboardText);
        });
        return;
      }
      if (state.clipboardText) {
        applyPastedText(state.clipboardText);
      }
    }

    var menuBar = W.wm.createMenuBar([
      {
        label: "编辑(E)",
        items: [
          { label: "复制(C)", shortcut: "Ctrl+C", onClick: copyDisplay },
          { label: "粘贴(P)", shortcut: "Ctrl+V", onClick: pasteValue },
        ],
      },
      {
        label: "查看(V)",
        items: [
          { label: "标准型(T)", checked: true, onClick: function () {} },
        ],
      },
      {
        label: "帮助(H)",
        items: [
          {
            label: "关于计算器(A)",
            onClick: function () {
              W.dialogs.alert(
                "Windows 95 计算器（标准型）\n支持加减乘除连续运算、百分比、平方根、倒数与记忆键 (MC/MR/MS/M+)。\n键盘快捷键：0-9、.、+ - * /、Enter(=)、Backspace、Esc(C)、Delete(CE)。",
                "关于计算器",
                "info"
              );
            },
          },
        ],
      },
    ]);

    [
      { key: "back", label: "Backspace", cls: "is-ctrl", aria: "Backspace 退格", title: "退格 (Backspace)" },
      { key: "CE", label: "CE", cls: "is-ctrl", aria: "CE 清除当前输入", title: "清除当前输入 (Delete)" },
      { key: "C", label: "C", cls: "is-ctrl", aria: "C 全部清除", title: "全部清除 (Esc)" },
    ].forEach(function (def) {
      registerButton(def, clearGroup);
    });

    [
      { key: "MC", label: "MC", cls: "is-mem", aria: "MC 清除记忆", title: "清除记忆" },
      { key: "MR", label: "MR", cls: "is-mem", aria: "MR 读取记忆", title: "读取记忆" },
      { key: "MS", label: "MS", cls: "is-mem", aria: "MS 存入记忆", title: "存入记忆" },
      { key: "M+", label: "M+", cls: "is-mem", aria: "M+ 记忆累加", title: "记忆累加" },
    ].forEach(function (def) {
      registerButton(def, memCol);
    });

    [
      { key: "7", label: "7", cls: "is-digit", aria: "7" },
      { key: "8", label: "8", cls: "is-digit", aria: "8" },
      { key: "9", label: "9", cls: "is-digit", aria: "9" },
      { key: "/", label: "/", cls: "is-op", aria: "除以", title: "除 (/)" },
      { key: "sqrt", label: "sqrt", cls: "is-extra", aria: "平方根", title: "平方根" },

      { key: "4", label: "4", cls: "is-digit", aria: "4" },
      { key: "5", label: "5", cls: "is-digit", aria: "5" },
      { key: "6", label: "6", cls: "is-digit", aria: "6" },
      { key: "*", label: "*", cls: "is-op", aria: "乘以", title: "乘 (*)" },
      { key: "%", label: "%", cls: "is-extra", aria: "百分比", title: "百分比 (%)" },

      { key: "1", label: "1", cls: "is-digit", aria: "1" },
      { key: "2", label: "2", cls: "is-digit", aria: "2" },
      { key: "3", label: "3", cls: "is-digit", aria: "3" },
      { key: "-", label: "-", cls: "is-op", aria: "减", title: "减 (-)" },
      { key: "inv", label: "1/x", cls: "is-extra", aria: "倒数 1/x", title: "倒数 (1/x)" },

      { key: "0", label: "0", cls: "is-digit", aria: "0" },
      { key: "neg", label: "+/-", cls: "is-neg", aria: "正负切换", title: "正负号切换" },
      { key: ".", label: ".", cls: "is-digit", aria: "小数点", title: "小数点 (.)" },
      { key: "+", label: "+", cls: "is-op", aria: "加", title: "加 (+)" },
      { key: "=", label: "=", cls: "is-op", aria: "等于", title: "等于 (Enter)" },
    ].forEach(function (def) {
      registerButton(def, keysGrid);
    });

    topRow.appendChild(memEl);
    topRow.appendChild(clearGroup);
    grid.appendChild(memCol);
    grid.appendChild(keysGrid);
    panel.appendChild(displayEl);
    panel.appendChild(topRow);
    panel.appendChild(grid);
    root.appendChild(menuBar);
    root.appendChild(panel);
    ctx.body.appendChild(root);

    ctx.setOnKeyDown(function (e) {
      var modals = document.getElementById("win95-modals");
      if (modals && modals.children.length > 0) return;

      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        var lower = e.key.toLowerCase();
        if (lower === "c") {
          var sel = window.getSelection ? String(window.getSelection()) : "";
          if (!sel) {
            e.preventDefault();
            copyDisplay();
          }
          return;
        }
        if (lower === "v") {
          e.preventDefault();
          pasteValue();
          return;
        }
        return;
      }

      if (e.altKey) return;

      var mapped = null;
      if (/^[0-9]$/.test(e.key)) {
        mapped = e.key;
      } else if (e.key === "." || e.key === "+" || e.key === "-" || e.key === "*" || e.key === "/" || e.key === "%") {
        mapped = e.key;
      } else if (e.key === "Enter" || e.key === "=") {
        mapped = "=";
      } else if (e.key === "Backspace") {
        mapped = "back";
      } else if (e.key === "Escape") {
        mapped = "C";
      } else if (e.key === "Delete") {
        mapped = "CE";
      }

      if (mapped !== null) {
        e.preventDefault();
        flashButton(mapped);
        handleKey(mapped);
      }
    });

    ctx.setOnClose(function () {
      Object.keys(flashTimers).forEach(function (k) {
        clearTimeout(flashTimers[k]);
      });
      flashTimers = {};
    });

    updateView();
  }

  var appSpec = {
    id: "calculator",
    title: "计算器",
    icon: "calculator",
    width: 266,
    height: 282,
    minWidth: 266,
    minHeight: 282,
    resizable: false,
    singleton: true,
    launch: launchCalculator,
  };

  if (typeof W.registerApp === "function") {
    W.registerApp(appSpec);
  } else {
    document.addEventListener("DOMContentLoaded", function () {
      W.registerApp(appSpec);
    });
  }
})(window.Win95 = window.Win95 || {});
