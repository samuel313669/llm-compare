/* ============================================================
   App: 画图 (paint / MS Paint)
   - Canvas 绘图板（560 × 352，像素级确定性绘制）
   - 工具：铅笔、画笔、橡皮擦、用颜色填充、喷枪、直线、矩形、椭圆
   - 经典 16 色调色板、前景色/背景色、撤销、清空画布
   - 菜单：文件 / 编辑 / 查看 / 图像 / 帮助
   ============================================================ */
(function () {
  'use strict';
  const W = window.Win95;
  const { registerApp, addStyles, el, iconEl, dialog } = W;

  addStyles('paint', `
    .paint-root { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; background: #c0c0c0; }
    .paint-main { flex: 1 1 auto; min-height: 0; display: flex; gap: 4px; padding: 2px 4px 4px 2px; }
    .paint-toolbox {
      flex: none; width: 60px; padding: 3px 2px;
      display: grid; grid-template-columns: repeat(2, 26px); grid-auto-rows: 26px; gap: 2px;
      align-content: start; justify-content: center;
      background: #c0c0c0;
    }
    .paint-tool {
      width: 26px; height: 26px; padding: 0; border: 0; border-radius: 0;
      display: inline-flex; align-items: center; justify-content: center;
      background: #c0c0c0; outline: none;
      box-shadow: inset -1px -1px 0 #0a0a0a, inset 1px 1px 0 #ffffff,
                  inset -2px -2px 0 #808080, inset 2px 2px 0 #dfdfdf;
    }
    .paint-tool svg { width: 16px; height: 16px; display: block; pointer-events: none; }
    .paint-tool.selected {
      background: #ffffff;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #0a0a0a,
                  inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #808080;
    }
    .paint-tool.selected svg { transform: translate(1px, 1px); }
    .paint-tool:focus-visible { outline: 1px dotted #000; outline-offset: -4px; }
    .paint-canvas-wrap {
      flex: 1 1 auto; min-width: 0; min-height: 0; overflow: auto;
      padding: 6px; background: #808080;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #0a0a0a,
                  inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #808080;
    }
    .paint-canvas {
      display: block; background: #ffffff;
      cursor: crosshair; touch-action: none;
      box-shadow: 0 0 0 1px #000000;
      image-rendering: pixelated;
    }
    .paint-bottom {
      flex: none; display: flex; align-items: center; gap: 8px;
      padding: 2px 6px 3px; min-height: 42px;
    }
    .paint-colorbox {
      position: relative; flex: none; width: 34px; height: 32px; cursor: default;
    }
    .paint-fg-box, .paint-bg-box {
      position: absolute; width: 20px; height: 18px;
      box-shadow: inset -1px -1px 0 #0a0a0a, inset 1px 1px 0 #ffffff,
                  inset -2px -2px 0 #808080, inset 2px 2px 0 #dfdfdf;
    }
    .paint-fg-box { left: 0; top: 0; z-index: 2; }
    .paint-bg-box { right: 0; bottom: 0; z-index: 1; }
    .paint-palette {
      flex: none; display: grid; grid-template-columns: repeat(8, 17px); grid-auto-rows: 17px; gap: 1px;
      padding: 2px; background: #c0c0c0;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #808080,
                  inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #0a0a0a;
    }
    .paint-swatch {
      width: 17px; height: 17px; padding: 0; border: 0; border-radius: 0;
      outline: none; position: relative;
      box-shadow: inset -1px -1px 0 #808080, inset 1px 1px 0 #ffffff;
    }
    .paint-swatch.selected::after {
      content: ""; position: absolute; inset: 1px;
      outline: 1px dotted #ffffff; outline-offset: 0;
      box-shadow: inset 0 0 0 1px #000000;
    }
    .paint-status {
      flex: 1 1 auto; min-width: 0; height: 22px; padding: 3px 6px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 12px;
      box-shadow: inset -1px -1px 0 #ffffff, inset 1px 1px 0 #808080,
                  inset -2px -2px 0 #dfdfdf, inset 2px 2px 0 #0a0a0a;
    }
    .paint-root.hide-toolbox .paint-toolbox { display: none; }
    .paint-root.hide-palette .paint-palette { display: none; }
    .paint-root.hide-status .paint-status { display: none; }
    .paint-about { display: flex; align-items: flex-start; gap: 12px; line-height: 1.6; }
    .paint-about-icon { flex: none; width: 32px; height: 32px; }
    .paint-about-icon .icon { width: 32px; height: 32px; }
  `);

  const PALETTE = [
    '#000000', '#808080', '#800000', '#808000', '#008000', '#008080', '#000080', '#800080',
    '#ffffff', '#c0c0c0', '#ff0000', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#ff00ff',
  ];

  const TOOL_ICONS = {
    pencil: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14 L3 10 L11 2 L14 5 L6 13 Z" fill="#f7d54a" stroke="#000" stroke-width="1"/><path d="M3 10 L6 13 L2 14 Z" fill="#c08040" stroke="#000"/><path d="M9.5 3.5 L12.5 6.5" stroke="#000"/></svg>',
    brush: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9 2 L14 7 L10 11 L5 6 Z" fill="#c0c0c0" stroke="#000" stroke-width="1"/><path d="M5.5 8 C3 10 2 12 2 14 C4.5 14 6.5 13 8.5 11 Z" fill="#000"/></svg>',
    eraser: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 11 L9 4 L14 8 L9 13 L5 13 Z" fill="#ffb6c6" stroke="#000" stroke-width="1"/><path d="M6 8 L11 12" stroke="#000"/></svg>',
    fill: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8 L7.5 3 L12.5 8 L7.5 13 Z" fill="#e0e0e0" stroke="#000" stroke-width="1"/><path d="M12 9 C14 11 14 14 12 14 C10 14 10 11 12 9 Z" fill="#0000ff"/></svg>',
    spray: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="6" width="5" height="8" fill="#c0c0c0" stroke="#000" stroke-width="1"/><rect x="3" y="3" width="3" height="3" fill="#808080" stroke="#000"/><g fill="#000"><circle cx="10" cy="4.5" r="0.9"/><circle cx="12.5" cy="4" r="0.9"/><circle cx="13.5" cy="6.5" r="0.9"/><circle cx="10" cy="8" r="0.9"/><circle cx="12" cy="9.5" r="0.9"/><circle cx="14" cy="10.5" r="0.9"/></g></svg>',
    line: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13 L14 3" stroke="#000" stroke-width="1.8" fill="none"/></svg>',
    rect: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="4" width="11" height="8" fill="none" stroke="#000" stroke-width="1.6"/></svg>',
    ellipse: '<svg viewBox="0 0 16 16" aria-hidden="true"><ellipse cx="8" cy="8" rx="5.6" ry="4" fill="none" stroke="#000" stroke-width="1.6"/></svg>',
  };

  const TOOL_DEFS = [
    { id: 'pencil', name: '铅笔', tip: '铅笔（1 像素自由绘制）' },
    { id: 'brush', name: '画笔', tip: '画笔（4 像素圆头笔刷）' },
    { id: 'eraser', name: '橡皮擦', tip: '橡皮擦（用背景色擦除）' },
    { id: 'fill', name: '用颜色填充', tip: '用前景色填充封闭区域' },
    { id: 'spray', name: '喷枪', tip: '喷枪（散点喷涂）' },
    { id: 'line', name: '直线', tip: '直线（2 像素）' },
    { id: 'rect', name: '矩形', tip: '矩形（空心，2 像素）' },
    { id: 'ellipse', name: '椭圆', tip: '椭圆（空心，2 像素）' },
  ];

  const TOOL_BY_ID = {};
  TOOL_DEFS.forEach(function (t) { TOOL_BY_ID[t.id] = t; });

  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return { r: 0, g: 0, b: 0 };
    const n = parseInt(m[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  registerApp({
    id: 'paint',
    name: '画图',
    icon: 'paint',
    width: 690,
    height: 532,
    minWidth: 400,
    minHeight: 300,
    singleton: true,
    create: function (win) {
      const CANVAS_W = 560;
      const CANVAS_H = 352;
      let tool = 'pencil';
      let fg = '#000000';
      let bg = '#ffffff';
      let showToolbox = true;
      let showPalette = true;
      let showStatus = true;
      const undoStack = [];
      const MAX_UNDO = 12;

      win.setTitle('未命名 - 画图');

      const root = el('div', { class: 'app-root paint-root' });
      const menubar = W.buildMenuBar([
        {
          label: '文件(&F)',
          items: [
            { label: '新建(&N)', accel: 'Ctrl+N', action: function () { newImage(); } },
            { separator: true },
            { label: '退出(&X)', action: function () { win.close(); } },
          ],
        },
        {
          label: '编辑(&E)',
          items: function () {
            return [
              { label: '撤消(&U)', accel: 'Ctrl+Z', disabled: undoStack.length === 0, action: function () { undo(); } },
            ];
          },
        },
        {
          label: '查看(&V)',
          items: function () {
            return [
              { label: '工具箱(&T)', checked: showToolbox, action: function () { toggleToolbox(); } },
              { label: '调色板(&C)', checked: showPalette, action: function () { togglePalette(); } },
              { label: '状态栏(&S)', checked: showStatus, action: function () { toggleStatus(); } },
            ];
          },
        },
        {
          label: '图像(&I)',
          items: [
            { label: '清除图像(&N)', accel: 'Ctrl+Shift+N', action: function () { clearCanvas(); } },
          ],
        },
        {
          label: '帮助(&H)',
          items: [
            { label: '关于画图(&A)', action: function () { showAbout(); } },
          ],
        },
      ]);

      /* ---------- 工具箱 ---------- */
      const toolbox = el('div', { class: 'paint-toolbox', role: 'toolbar', 'aria-label': '工具箱' });
      const toolButtons = {};
      TOOL_DEFS.forEach(function (t) {
        const b = el('button', {
          type: 'button',
          class: 'paint-tool' + (t.id === tool ? ' selected' : ''),
          title: t.tip,
          'aria-label': t.name,
          dataset: { tool: t.id },
        });
        b.innerHTML = TOOL_ICONS[t.id];
        b.addEventListener('click', function () { setTool(t.id); });
        toolbox.appendChild(b);
        toolButtons[t.id] = b;
      });

      /* ---------- 画布 ---------- */
      const canvasWrap = el('div', { class: 'paint-canvas-wrap' });
      const canvas = el('canvas', {
        class: 'paint-canvas',
        width: String(CANVAS_W),
        height: String(CANVAS_H),
        'aria-label': '画图画布',
      });
      canvasWrap.appendChild(canvas);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = false;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      const main = el('div', { class: 'paint-main' });
      main.appendChild(toolbox);
      main.appendChild(canvasWrap);

      /* ---------- 底部：颜色 / 调色板 / 状态栏 ---------- */
      const bottom = el('div', { class: 'paint-bottom' });
      const colorBox = el('div', { class: 'paint-colorbox', title: '前景色 / 背景色（单击交换）' });
      const fgBox = el('div', { class: 'paint-fg-box' });
      const bgBox = el('div', { class: 'paint-bg-box' });
      colorBox.appendChild(bgBox);
      colorBox.appendChild(fgBox);
      colorBox.addEventListener('click', function () {
        const tmp = fg; fg = bg; bg = tmp;
        updateColorUI();
      });

      const paletteEl = el('div', { class: 'paint-palette', role: 'listbox', 'aria-label': '调色板' });
      PALETTE.forEach(function (color) {
        const sw = el('button', {
          type: 'button',
          class: 'paint-swatch' + (color === fg ? ' selected' : ''),
          title: color.toUpperCase() + '（左键设前景色，右键设背景色）',
          'aria-label': '颜色 ' + color.toUpperCase(),
          dataset: { color: color },
        });
        sw.style.background = color;
        sw.addEventListener('click', function () { setColor(color); });
        sw.addEventListener('contextmenu', function (e) {
          e.preventDefault();
          setBgColor(color);
        });
        paletteEl.appendChild(sw);
      });

      const statusEl = el('div', { class: 'paint-status', text: '就绪' });
      bottom.appendChild(colorBox);
      bottom.appendChild(paletteEl);
      bottom.appendChild(statusEl);

      root.appendChild(menubar);
      root.appendChild(main);
      root.appendChild(bottom);
      win.body.appendChild(root);

      /* ---------- UI 同步 ---------- */
      function updateColorUI() {
        fgBox.style.background = fg;
        bgBox.style.background = bg;
        Array.prototype.forEach.call(paletteEl.querySelectorAll('.paint-swatch'), function (sw) {
          sw.classList.toggle('selected', sw.dataset.color === fg);
        });
      }

      function setColor(color) {
        const c = String(color || '').toLowerCase();
        if (PALETTE.indexOf(c) === -1) return false;
        fg = c;
        updateColorUI();
        return true;
      }

      function setBgColor(color) {
        const c = String(color || '').toLowerCase();
        if (PALETTE.indexOf(c) === -1) return false;
        bg = c;
        updateColorUI();
        return true;
      }

      function setTool(id) {
        if (!TOOL_BY_ID[id]) return false;
        tool = id;
        Object.keys(toolButtons).forEach(function (k) {
          toolButtons[k].classList.toggle('selected', k === id);
        });
        setStatus();
        return true;
      }

      function setStatus(x, y) {
        if (typeof x === 'number' && typeof y === 'number') {
          statusEl.textContent = '工具: ' + TOOL_BY_ID[tool].name + '    坐标: (' + x + ', ' + y + ')';
        } else {
          statusEl.textContent = '工具: ' + TOOL_BY_ID[tool].name + '    前景色: ' + fg.toUpperCase() + '    背景色: ' + bg.toUpperCase();
        }
      }

      function toggleToolbox() {
        showToolbox = !showToolbox;
        root.classList.toggle('hide-toolbox', !showToolbox);
      }
      function togglePalette() {
        showPalette = !showPalette;
        root.classList.toggle('hide-palette', !showPalette);
      }
      function toggleStatus() {
        showStatus = !showStatus;
        root.classList.toggle('hide-status', !showStatus);
      }

      /* ---------- 撤销栈 ---------- */
      function pushUndo() {
        undoStack.push(ctx.getImageData(0, 0, CANVAS_W, CANVAS_H));
        if (undoStack.length > MAX_UNDO) undoStack.shift();
      }
      function undo() {
        if (!undoStack.length) return false;
        const snap = undoStack.pop();
        ctx.putImageData(snap, 0, 0);
        return true;
      }
      function clearCanvas() {
        pushUndo();
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        return true;
      }
      function newImage() {
        clearCanvas();
      }

      /* ---------- 像素工具 ---------- */
      function drawPixelLine(x0, y0, x1, y1, color) {
        ctx.fillStyle = color;
        let dx = Math.abs(x1 - x0);
        let dy = Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1;
        const sy = y0 < y1 ? 1 : -1;
        let err = dx - dy;
        let cx = x0;
        let cy = y0;
        let guard = 0;
        while (guard < 4000) {
          guard++;
          ctx.fillRect(cx, cy, 1, 1);
          if (cx === x1 && cy === y1) break;
          const e2 = 2 * err;
          if (e2 > -dy) { err -= dy; cx += sx; }
          if (e2 < dx) { err += dx; cy += sy; }
        }
      }

      function strokeSegment(x0, y0, x1, y1, color, width) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      function sprayAt(x, y) {
        ctx.fillStyle = fg;
        const radius = 7;
        for (let i = 0; i < 14; i++) {
          const angle = Math.random() * Math.PI * 2;
          const r = Math.sqrt(Math.random()) * radius;
          const px = Math.round(x + Math.cos(angle) * r);
          const py = Math.round(y + Math.sin(angle) * r);
          if (px >= 0 && px < CANVAS_W && py >= 0 && py < CANVAS_H) ctx.fillRect(px, py, 1, 1);
        }
      }

      function drawShape(toolId, x0, y0, x1, y1, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'miter';
        if (toolId === 'line') {
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
        } else if (toolId === 'rect') {
          const rx = Math.min(x0, x1);
          const ry = Math.min(y0, y1);
          const rw = Math.abs(x1 - x0);
          const rh = Math.abs(y1 - y0);
          if (rw >= 1 || rh >= 1) ctx.strokeRect(rx, ry, rw, rh);
        } else if (toolId === 'ellipse') {
          const rx = Math.abs(x1 - x0) / 2;
          const ry = Math.abs(y1 - y0) / 2;
          if (rx >= 1 && ry >= 1) {
            ctx.beginPath();
            ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      function floodFill(sx, sy, color) {
        const w = CANVAS_W;
        const h = CANVAS_H;
        const img = ctx.getImageData(0, 0, w, h);
        const data = img.data;
        const startIdx = (sy * w + sx) * 4;
        const tr = data[startIdx];
        const tg = data[startIdx + 1];
        const tb = data[startIdx + 2];
        const ta = data[startIdx + 3];
        const c = hexToRgb(color);
        if (tr === c.r && tg === c.g && tb === c.b && ta === 255) return false;
        const stack = [sy * w + sx];
        const seen = new Uint8Array(w * h);
        while (stack.length) {
          const p = stack.pop();
          if (seen[p]) continue;
          seen[p] = 1;
          const i = p * 4;
          if (data[i] !== tr || data[i + 1] !== tg || data[i + 2] !== tb || data[i + 3] !== ta) continue;
          data[i] = c.r; data[i + 1] = c.g; data[i + 2] = c.b; data[i + 3] = 255;
          const x = p % w;
          const y = (p - x) / w;
          if (x > 0) stack.push(p - 1);
          if (x < w - 1) stack.push(p + 1);
          if (y > 0) stack.push(p - w);
          if (y < h - 1) stack.push(p + w);
        }
        ctx.putImageData(img, 0, 0);
        return true;
      }

      /* ---------- 指针事件 ---------- */
      let drawing = false;
      let activePointer = null;
      let startX = 0;
      let startY = 0;
      let lastX = 0;
      let lastY = 0;
      let shapeBase = null;

      function canvasPoint(e) {
        const r = canvas.getBoundingClientRect();
        const x = Math.floor((e.clientX - r.left) * (CANVAS_W / r.width));
        const y = Math.floor((e.clientY - r.top) * (CANVAS_H / r.height));
        return {
          x: Math.max(0, Math.min(CANVAS_W - 1, x)),
          y: Math.max(0, Math.min(CANVAS_H - 1, y)),
        };
      }

      function isShapeTool() {
        return tool === 'line' || tool === 'rect' || tool === 'ellipse';
      }

      canvas.addEventListener('pointerdown', function (e) {
        if (e.button !== 0) return;
        e.preventDefault();
        const p = canvasPoint(e);
        startX = lastX = p.x;
        startY = lastY = p.y;
        drawing = true;
        activePointer = e.pointerId;
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        pushUndo();
        if (isShapeTool()) {
          shapeBase = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);
        } else if (tool === 'pencil') {
          drawPixelLine(p.x, p.y, p.x, p.y, fg);
        } else if (tool === 'brush') {
          strokeSegment(p.x, p.y, p.x, p.y, fg, 4);
        } else if (tool === 'eraser') {
          strokeSegment(p.x, p.y, p.x, p.y, bg, 10);
        } else if (tool === 'spray') {
          sprayAt(p.x, p.y);
        } else if (tool === 'fill') {
          floodFill(p.x, p.y, fg);
          drawing = false;
        }
        setStatus(p.x, p.y);
      });

      canvas.addEventListener('pointermove', function (e) {
        const p = canvasPoint(e);
        setStatus(p.x, p.y);
        if (!drawing) return;
        if (isShapeTool()) {
          if (shapeBase) ctx.putImageData(shapeBase, 0, 0);
          drawShape(tool, startX, startY, p.x, p.y, fg);
        } else if (tool === 'pencil') {
          drawPixelLine(lastX, lastY, p.x, p.y, fg);
        } else if (tool === 'brush') {
          strokeSegment(lastX, lastY, p.x, p.y, fg, 4);
        } else if (tool === 'eraser') {
          strokeSegment(lastX, lastY, p.x, p.y, bg, 10);
        } else if (tool === 'spray') {
          sprayAt(p.x, p.y);
        }
        lastX = p.x;
        lastY = p.y;
      });

      function finishStroke(e) {
        if (!drawing) return;
        if (e && typeof e.clientX === 'number' && isShapeTool()) {
          /* 最后一次 pointermove 已经预览过；若没有 move 则补画一个点大小的形状 */
        }
        drawing = false;
        shapeBase = null;
        if (activePointer !== null) {
          try { canvas.releasePointerCapture(activePointer); } catch (err) { /* ignore */ }
          activePointer = null;
        }
      }
      canvas.addEventListener('pointerup', finishStroke);
      canvas.addEventListener('pointercancel', finishStroke);
      canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

      /* ---------- 帮助 ---------- */
      function showAbout() {
        const box = el('div', { class: 'paint-about' });
        const ic = el('div', { class: 'paint-about-icon' });
        ic.appendChild(iconEl('paint', 32));
        box.appendChild(ic);
        box.appendChild(el('div', {
          html: '<b>Microsoft 画图</b><br>版本 4.00.950<br>版权所有 (C) 1981-1995 Microsoft Corp.<br>' +
            '<span style="color:#404040">支持铅笔、画笔、橡皮擦、填充、喷枪、直线、矩形与椭圆工具。</span>',
        }));
        dialog({
          title: '关于画图',
          width: 380,
          content: box,
          buttons: [{ label: '确定', value: 'ok', default: true }],
        });
      }

      /* ---------- 键盘快捷键 ---------- */
      function onKeyDown(e) {
        if (e.isComposing) return;
        if (!win.isActive()) return;
        if (document.querySelector('.window.dialog-window')) return;
        const t = e.target;
        if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
        const ctrl = e.ctrlKey || e.metaKey;
        if (ctrl) {
          const k = e.key.toLowerCase();
          if (k === 'z') { e.preventDefault(); undo(); }
          else if (k === 'n') { e.preventDefault(); newImage(); }
        }
      }
      document.addEventListener('keydown', onKeyDown);

      win.onFocus = function () { setStatus(); };
      win.onClose = function () { document.removeEventListener('keydown', onKeyDown); };

      updateColorUI();
      setStatus();

      return {
        win: win,
        canvas: canvas,
        getCanvas: function () { return canvas; },
        getTool: function () { return tool; },
        setTool: setTool,
        getColor: function () { return fg; },
        setColor: setColor,
        getBgColor: function () { return bg; },
        setBgColor: setBgColor,
        getPalette: function () { return PALETTE.slice(); },
        getToolIds: function () { return TOOL_DEFS.map(function (t) { return t.id; }); },
        getPixel: function (x, y) { return Array.prototype.slice.call(ctx.getImageData(x, y, 1, 1).data); },
        clear: clearCanvas,
        undo: undo,
        undoCount: function () { return undoStack.length; },
        floodFill: function (x, y) { pushUndo(); return floodFill(x, y, fg); },
        isDrawing: function () { return drawing; },
      };
    },
  });
})();