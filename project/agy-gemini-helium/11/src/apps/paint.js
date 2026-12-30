(function (W) {
  "use strict";

  var CANVAS_WIDTH = 520;
  var CANVAS_HEIGHT = 340;
  var MAX_UNDO = 15;
  var FLOOD_TOLERANCE = 16;

  var PALETTE = [
    "#000000", "#808080", "#800000", "#808000", "#008000", "#008080", "#000080", "#800080",
    "#ffffff", "#c0c0c0", "#ff0000", "#ffff00", "#00ff00", "#00ffff", "#0000ff", "#ff00ff",
  ];

  var LINE_WIDTHS = [
    { value: 1, barHeight: 1 },
    { value: 3, barHeight: 3 },
    { value: 6, barHeight: 6 },
    { value: 10, barHeight: 9 },
  ];

  var FILL_MODES = [
    {
      id: "stroke",
      label: "边框",
      shortLabel: "边框",
      svg: '<svg viewBox="0 0 11 8" shape-rendering="crispEdges"><rect class="w95-mode-outline" x="1" y="1" width="9" height="6" fill="none" stroke="#000000" stroke-width="1"/></svg>',
    },
    {
      id: "fill",
      label: "填充",
      shortLabel: "填充",
      svg: '<svg viewBox="0 0 11 8" shape-rendering="crispEdges"><rect class="w95-mode-solid" x="1" y="1" width="9" height="6" fill="#000000"/></svg>',
    },
    {
      id: "both",
      label: "边框+填充",
      shortLabel: "框+填",
      svg: '<svg viewBox="0 0 11 8" shape-rendering="crispEdges"><rect class="w95-mode-outline w95-mode-both-fill" x="1" y="1" width="9" height="6" fill="#808080" stroke="#000000" stroke-width="1"/></svg>',
    },
  ];

  var TOOLS = [
    {
      id: "pencil",
      name: "铅笔",
      hint: "铅笔：在画布上按住拖动绘制自由线条（右键使用背景色）",
      svg:
        '<svg viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<path d="M11 2l3 3-8 8H3v-3l8-8z" fill="#ffff00" stroke="#000000" stroke-width="1"/>' +
        '<path d="M10 3l3 3 1-1-3-3-1 1z" fill="#ff8080"/>' +
        '<path d="M3 13l1-3 2 2-3 1z" fill="#f0c8a0"/>' +
        '<rect x="3" y="12" width="1" height="1" fill="#000000"/>' +
        "</svg>",
    },
    {
      id: "brush",
      name: "粗画笔",
      hint: "粗画笔：绘制圆润加粗笔触（可在下方选择线条粗细）",
      svg:
        '<svg viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<path d="M12 1l2 2-6 6-2-2 6-6z" fill="#804000" stroke="#000000" stroke-width="1"/>' +
        '<path d="M6 7l2 2-1 2c-1 2-3 3-5 3 1-2 1-4 3-5l1-2z" fill="#000000"/>' +
        '<rect x="5" y="9" width="2" height="1" fill="#c0c0c0"/>' +
        "</svg>",
    },
    {
      id: "eraser",
      name: "橡皮擦",
      hint: "橡皮擦：用背景色擦除画布内容（当前默认白色）",
      svg:
        '<svg viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<path d="M7 4l6 1-5 7H2l5-8z" fill="#ff8080" stroke="#000000" stroke-width="1"/>' +
        '<path d="M2 12h6v2H2v-2z" fill="#0080c0" stroke="#000000" stroke-width="1"/>' +
        '<path d="M8 12l5-7v2l-5 7v-2z" fill="#c0c0c0" stroke="#000000" stroke-width="1"/>' +
        "</svg>",
    },
    {
      id: "line",
      name: "直线",
      hint: "直线：按住拖动绘制直线（按住 Shift 锁定角度）",
      svg:
        '<svg viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<line x1="2" y1="13" x2="13" y2="2" stroke="#000000" stroke-width="1.5"/>' +
        '<rect x="2" y="12" width="2" height="2" fill="#000000"/>' +
        '<rect x="12" y="2" width="2" height="2" fill="#000000"/>' +
        "</svg>",
    },
    {
      id: "rect",
      name: "矩形",
      hint: "矩形：拖动绘制矩形（下方切换边框/填充，按住 Shift 为正方形）",
      svg:
        '<svg viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="2" y="4" width="12" height="8" fill="#ffffff" stroke="#000000" stroke-width="1.2"/>' +
        "</svg>",
    },
    {
      id: "ellipse",
      name: "椭圆",
      hint: "椭圆：拖动绘制椭圆（下方切换边框/填充，按住 Shift 为正圆）",
      svg:
        '<svg viewBox="0 0 16 16">' +
        '<ellipse cx="8" cy="8" rx="6" ry="4" fill="#ffffff" stroke="#000000" stroke-width="1.2"/>' +
        "</svg>",
    },
    {
      id: "fill",
      name: "油漆桶填充",
      hint: "油漆桶：点击闭合区域填充颜色（右键填充背景色）",
      svg:
        '<svg viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<path d="M7 3l5 5-5 5-5-5 5-5z" fill="#c0c0c0" stroke="#000000" stroke-width="1"/>' +
        '<path d="M5 4l3-2 2 2" fill="none" stroke="#000000" stroke-width="1"/>' +
        '<path d="M12 9c1.5 1.5 2 2.5 2 3.5a2 2 0 0 1-4 0c0-1 .5-2 2-3.5z" fill="#00ffff" stroke="#000080" stroke-width="1"/>' +
        "</svg>",
    },
    {
      id: "picker",
      name: "取色器",
      hint: "取色器：点击画布吸取颜色为前景色（右键吸取为背景色）",
      svg:
        '<svg viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<path d="M11 2l3 3-2 2-3-3 2-2z" fill="#000000"/>' +
        '<path d="M9 4l3 3-6 6H4v-2l5-7z" fill="#dfdfdf" stroke="#000000" stroke-width="1"/>' +
        '<rect x="3" y="12" width="2" height="2" fill="#000080"/>' +
        '<rect x="6" y="9" width="2" height="2" fill="#ff0000"/>' +
        "</svg>",
    },
  ];

  function hexToRgba(hex) {
    var clean = String(hex || "#000000").replace("#", "");
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    var num = parseInt(clean, 16);
    if (isNaN(num)) return [0, 0, 0, 255];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
  }

  function rgbToHex(r, g, b) {
    function part(n) {
      var s = Math.max(0, Math.min(255, n | 0)).toString(16);
      return s.length < 2 ? "0" + s : s;
    }
    return "#" + part(r) + part(g) + part(b);
  }

  function getToolMeta(id) {
    for (var i = 0; i < TOOLS.length; i++) {
      if (TOOLS[i].id === id) return TOOLS[i];
    }
    return TOOLS[0];
  }

  function floodFill(imageData, startX, startY, fillRgba, tolerance) {
    var w = imageData.width;
    var h = imageData.height;
    if (startX < 0 || startX >= w || startY < 0 || startY >= h) return false;

    var data = imageData.data;
    var startIdx = (startY * w + startX) * 4;
    var tr = data[startIdx];
    var tg = data[startIdx + 1];
    var tb = data[startIdx + 2];
    var ta = data[startIdx + 3];

    var fr = fillRgba[0];
    var fg = fillRgba[1];
    var fb = fillRgba[2];
    var fa = fillRgba[3];

    if (tr === fr && tg === fg && tb === fb && ta === fa) {
      return false;
    }

    var visited = new Uint8Array(w * h);
    var stack = new Int32Array(w * h);
    var top = 0;
    var startPos = startY * w + startX;
    stack[top++] = startPos;
    visited[startPos] = 1;

    function matches(pIdx) {
      var dr = data[pIdx] - tr;
      if (dr < -tolerance || dr > tolerance) return false;
      var dg = data[pIdx + 1] - tg;
      if (dg < -tolerance || dg > tolerance) return false;
      var db = data[pIdx + 2] - tb;
      if (db < -tolerance || db > tolerance) return false;
      var da = data[pIdx + 3] - ta;
      if (da < -tolerance || da > tolerance) return false;
      return true;
    }

    var changed = false;
    while (top > 0) {
      var pos = stack[--top];
      var p = pos * 4;
      if (!matches(p)) continue;

      data[p] = fr;
      data[p + 1] = fg;
      data[p + 2] = fb;
      data[p + 3] = fa;
      changed = true;

      var x = pos % w;
      var y = (pos - x) / w;

      if (x > 0 && !visited[pos - 1]) {
        visited[pos - 1] = 1;
        stack[top++] = pos - 1;
      }
      if (x + 1 < w && !visited[pos + 1]) {
        visited[pos + 1] = 1;
        stack[top++] = pos + 1;
      }
      if (y > 0 && !visited[pos - w]) {
        visited[pos - w] = 1;
        stack[top++] = pos - w;
      }
      if (y + 1 < h && !visited[pos + w]) {
        visited[pos + w] = 1;
        stack[top++] = pos + w;
      }
    }

    return changed;
  }

  function applyShapeConstraint(startPt, endPt, tool) {
    var dx = endPt.x - startPt.x;
    var dy = endPt.y - startPt.y;
    if (tool === "line") {
      var adx = Math.abs(dx);
      var ady = Math.abs(dy);
      if (adx > ady * 2) return { x: endPt.x, y: startPt.y };
      if (ady > adx * 2) return { x: startPt.x, y: endPt.y };
      var len = Math.max(adx, ady);
      return {
        x: startPt.x + (dx < 0 ? -len : len),
        y: startPt.y + (dy < 0 ? -len : len),
      };
    }
    var size = Math.max(Math.abs(dx), Math.abs(dy));
    return {
      x: startPt.x + (dx < 0 ? -size : size),
      y: startPt.y + (dy < 0 ? -size : size),
    };
  }

  W.registerApp({
    id: "paint",
    title: "未命名 - 画图",
    icon: "paint",
    width: 680,
    height: 480,
    minWidth: 440,
    minHeight: 340,
    resizable: true,
    singleton: true,

    launch: function (ctx) {
      var currentTool = "pencil";
      var lineWidth = 1;
      var fillMode = "stroke";
      var fgColor = "#000000";
      var bgColor = "#ffffff";
      var undoStack = [];

      var drawing = false;
      var activeButton = 0;
      var startPt = null;
      var lastPt = null;

      var root = document.createElement("div");
      root.className = "w95-paint";

      var canvas = document.createElement("canvas");
      canvas.className = "w95-paint-canvas tool-pencil";
      canvas.width = CANVAS_WIDTH;
      canvas.height = CANVAS_HEIGHT;

      var previewCanvas = document.createElement("canvas");
      previewCanvas.className = "w95-paint-preview";
      previewCanvas.width = CANVAS_WIDTH;
      previewCanvas.height = CANVAS_HEIGHT;

      var mainCtx = canvas.getContext("2d", { willReadFrequently: true });
      var previewCtx = previewCanvas.getContext("2d");
      mainCtx.imageSmoothingEnabled = false;
      previewCtx.imageSmoothingEnabled = false;

      // Initialize white bitmap
      mainCtx.fillStyle = "#ffffff";
      mainCtx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Status bar references
      var statusHintEl = document.createElement("div");
      statusHintEl.className = "win95-status-pane is-flex";
      statusHintEl.dataset.role = "paint-hint";

      var statusCoordsEl = document.createElement("div");
      statusCoordsEl.className = "win95-status-pane w95-paint-status-coords";
      statusCoordsEl.dataset.role = "paint-coords";

      var statusSizeEl = document.createElement("div");
      statusSizeEl.className = "win95-status-pane w95-paint-status-size";
      statusSizeEl.dataset.role = "paint-size";
      statusSizeEl.textContent = CANVAS_WIDTH + " × " + CANVAS_HEIGHT;

      function updateStatusHint(text) {
        statusHintEl.textContent = text || getToolMeta(currentTool).hint;
      }

      function clearPreview() {
        previewCtx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }

      function pushUndo() {
        try {
          var snap = mainCtx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
          undoStack.push(snap);
          if (undoStack.length > MAX_UNDO) {
            undoStack.shift();
          }
        } catch (err) {
          // Ignore snapshot failure on constrained contexts
        }
      }

      function undo() {
        if (!undoStack.length) {
          updateStatusHint("没有可撤销的操作");
          return;
        }
        clearPreview();
        var prev = undoStack.pop();
        mainCtx.putImageData(prev, 0, 0);
        updateStatusHint("已撤销上一步（剩余可撤销 " + undoStack.length + " 步）");
      }

      function clearCanvas(message) {
        pushUndo();
        clearPreview();
        mainCtx.fillStyle = "#ffffff";
        mainCtx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        updateStatusHint(message || "已清空画布");
      }

      function invertColors() {
        pushUndo();
        clearPreview();
        var img = mainCtx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
        var d = img.data;
        for (var i = 0; i < d.length; i += 4) {
          d[i] = 255 - d[i];
          d[i + 1] = 255 - d[i + 1];
          d[i + 2] = 255 - d[i + 2];
        }
        mainCtx.putImageData(img, 0, 0);
        updateStatusHint("已完成图像反色");
      }

      function saveAsPng() {
        var dataUrl = canvas.toDataURL("image/png");
        var link = document.createElement("a");
        link.download = "未命名.png";
        link.href = dataUrl;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        updateStatusHint("已保存图片：未命名.png");
      }

      function showAbout() {
        W.dialogs.alert(
          "Windows 95 画图 (MS Paint)\n" +
            "支持铅笔、粗画笔、橡皮擦、直线、矩形、椭圆、油漆桶填充与取色器。\n" +
            "调色板左键设置前景色，右键设置背景色；按 Ctrl+Z 可撤销最近 15 步操作。",
          "关于画图",
          "paint"
        );
      }

      // Menu Bar
      var menubar = W.wm.createMenuBar([
        {
          label: "文件(F)",
          items: [
            { label: "新建/清空画布", shortcut: "Ctrl+N", onClick: function () { clearCanvas("已新建空白画布"); } },
            { label: "保存为 PNG", onClick: saveAsPng },
            { sep: true },
            { label: "退出", onClick: function () { ctx.close(); } },
          ],
        },
        {
          label: "编辑(E)",
          items: function () {
            return [
              { label: "撤销", shortcut: "Ctrl+Z", disabled: undoStack.length === 0, onClick: undo },
              { sep: true },
              { label: "清空画布", onClick: function () { clearCanvas("已清空画布"); } },
            ];
          },
        },
        {
          label: "图像(I)",
          items: [
            { label: "清除图像", onClick: function () { clearCanvas("已清除图像"); } },
            { label: "反色", onClick: invertColors },
          ],
        },
        {
          label: "帮助(H)",
          items: [
            { label: "关于画图", onClick: showAbout },
          ],
        },
      ]);

      // Toolbox rail
      var mainArea = document.createElement("div");
      mainArea.className = "w95-paint-main";

      var toolbox = document.createElement("div");
      toolbox.className = "w95-paint-toolbox";

      var toolsGrid = document.createElement("div");
      toolsGrid.className = "w95-paint-tools";

      var toolButtons = {};

      function selectTool(toolId) {
        currentTool = toolId;
        Object.keys(toolButtons).forEach(function (id) {
          toolButtons[id].classList.toggle("is-active", id === toolId);
        });
        canvas.className = "w95-paint-canvas tool-" + toolId;
        updateStatusHint(getToolMeta(toolId).hint);
      }

      TOOLS.forEach(function (tool) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "w95-paint-tool" + (tool.id === currentTool ? " is-active" : "");
        btn.dataset.tool = tool.id;
        btn.title = tool.name;
        btn.setAttribute("aria-label", tool.name);
        btn.innerHTML = tool.svg;
        btn.addEventListener("click", function () {
          selectTool(tool.id);
        });
        toolButtons[tool.id] = btn;
        toolsGrid.appendChild(btn);
      });

      // Sunken options box (line width + shape fill modes)
      var optionsBox = document.createElement("div");
      optionsBox.className = "w95-paint-options bevel-inset";

      var widthsWrap = document.createElement("div");
      widthsWrap.className = "w95-paint-widths";
      var widthButtons = {};

      function selectLineWidth(w) {
        lineWidth = w;
        Object.keys(widthButtons).forEach(function (k) {
          widthButtons[k].classList.toggle("is-active", Number(k) === w);
        });
        updateStatusHint("当前线条粗细：" + w + "px");
      }

      LINE_WIDTHS.forEach(function (item) {
        var wb = document.createElement("button");
        wb.type = "button";
        wb.className = "w95-paint-width-btn" + (item.value === lineWidth ? " is-active" : "");
        wb.dataset.width = String(item.value);
        wb.title = "线条粗细: " + item.value + "px";
        wb.setAttribute("aria-label", "线条粗细 " + item.value + " 像素");
        var bar = document.createElement("span");
        bar.className = "w95-paint-width-bar";
        bar.style.height = item.barHeight + "px";
        wb.appendChild(bar);
        wb.addEventListener("click", function () {
          selectLineWidth(item.value);
        });
        widthButtons[item.value] = wb;
        widthsWrap.appendChild(wb);
      });

      var optSep = document.createElement("div");
      optSep.className = "w95-paint-opt-sep";

      var modesWrap = document.createElement("div");
      modesWrap.className = "w95-paint-fill-modes";
      var modeButtons = {};

      function selectFillMode(modeId) {
        fillMode = modeId;
        var label = modeId;
        FILL_MODES.forEach(function (m) {
          modeButtons[m.id].classList.toggle("is-active", m.id === modeId);
          if (m.id === modeId) label = m.label;
        });
        updateStatusHint("图形填充模式：" + label);
      }

      FILL_MODES.forEach(function (mode) {
        var mb = document.createElement("button");
        mb.type = "button";
        mb.className = "w95-paint-mode-btn" + (mode.id === fillMode ? " is-active" : "");
        mb.dataset.fillMode = mode.id;
        mb.title = "填充模式: " + mode.label;
        mb.setAttribute("aria-label", mode.label);
        mb.innerHTML = mode.svg + "<span>" + W.escapeHtml(mode.shortLabel) + "</span>";
        mb.addEventListener("click", function () {
          selectFillMode(mode.id);
        });
        modeButtons[mode.id] = mb;
        modesWrap.appendChild(mb);
      });

      optionsBox.appendChild(widthsWrap);
      optionsBox.appendChild(optSep);
      optionsBox.appendChild(modesWrap);

      var clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "win95-btn w95-paint-clear-btn";
      clearBtn.dataset.action = "clear";
      clearBtn.title = "清空画布";
      clearBtn.textContent = "清空";
      clearBtn.addEventListener("click", function () {
        clearCanvas("已清空画布");
      });

      toolbox.appendChild(toolsGrid);
      toolbox.appendChild(optionsBox);
      toolbox.appendChild(clearBtn);

      // Scrollable workspace
      var workspace = document.createElement("div");
      workspace.className = "w95-paint-workspace bevel-inset";

      var canvasWrap = document.createElement("div");
      canvasWrap.className = "w95-paint-canvas-wrap";
      canvasWrap.style.width = CANVAS_WIDTH + "px";
      canvasWrap.style.height = CANVAS_HEIGHT + "px";
      canvasWrap.appendChild(canvas);
      canvasWrap.appendChild(previewCanvas);
      workspace.appendChild(canvasWrap);

      mainArea.appendChild(toolbox);
      mainArea.appendChild(workspace);

      // Classic 16-color palette bar
      var paletteBar = document.createElement("div");
      paletteBar.className = "w95-paint-palette-bar";

      var activeColors = document.createElement("div");
      activeColors.className = "w95-paint-active-colors";
      activeColors.title = "左上：前景色 / 右下：背景色";

      var bgSwatch = document.createElement("div");
      bgSwatch.className = "w95-paint-swatch-bg";
      bgSwatch.dataset.role = "bg-swatch";

      var fgSwatch = document.createElement("div");
      fgSwatch.className = "w95-paint-swatch-fg";
      fgSwatch.dataset.role = "fg-swatch";

      activeColors.appendChild(bgSwatch);
      activeColors.appendChild(fgSwatch);

      function syncSwatches() {
        fgSwatch.style.backgroundColor = fgColor;
        fgSwatch.dataset.color = fgColor;
        fgSwatch.title = "前景色: " + fgColor;
        bgSwatch.style.backgroundColor = bgColor;
        bgSwatch.dataset.color = bgColor;
        bgSwatch.title = "背景色: " + bgColor;
      }

      function setFgColor(color) {
        fgColor = color.toLowerCase();
        syncSwatches();
      }

      function setBgColor(color) {
        bgColor = color.toLowerCase();
        syncSwatches();
      }

      syncSwatches();

      var swatchesGrid = document.createElement("div");
      swatchesGrid.className = "w95-paint-swatches";

      PALETTE.forEach(function (hex) {
        var sw = document.createElement("button");
        sw.type = "button";
        sw.className = "w95-paint-swatch";
        sw.dataset.color = hex;
        sw.style.backgroundColor = hex;
        sw.title = "左键前景色 / 右键背景色: " + hex;
        sw.setAttribute("aria-label", "颜色 " + hex);
        sw.addEventListener("click", function () {
          setFgColor(hex);
          updateStatusHint("前景色已设为 " + hex);
        });
        sw.addEventListener("contextmenu", function (e) {
          e.preventDefault();
          setBgColor(hex);
          updateStatusHint("背景色已设为 " + hex);
        });
        swatchesGrid.appendChild(sw);
      });

      var paletteHint = document.createElement("div");
      paletteHint.className = "w95-paint-palette-hint";
      paletteHint.textContent = "左键前景色 · 右键背景色";

      paletteBar.appendChild(activeColors);
      paletteBar.appendChild(swatchesGrid);
      paletteBar.appendChild(paletteHint);

      // Status bar
      var statusBar = document.createElement("div");
      statusBar.className = "win95-statusbar";
      statusBar.appendChild(statusHintEl);
      statusBar.appendChild(statusCoordsEl);
      statusBar.appendChild(statusSizeEl);

      updateStatusHint(getToolMeta(currentTool).hint);

      // Assemble window body
      root.appendChild(menubar);
      root.appendChild(mainArea);
      root.appendChild(paletteBar);
      root.appendChild(statusBar);
      ctx.body.appendChild(root);

      // Coordinate helper accounting for bounding rect, borders, scroll & scale
      function getCanvasPoint(e) {
        var rect = canvas.getBoundingClientRect();
        var scaleX = rect.width ? CANVAS_WIDTH / rect.width : 1;
        var scaleY = rect.height ? CANVAS_HEIGHT / rect.height : 1;
        return {
          x: Math.floor((e.clientX - rect.left) * scaleX),
          y: Math.floor((e.clientY - rect.top) * scaleY),
        };
      }

      function getBrushStrokeWidth(tool) {
        if (tool === "brush") {
          return Math.max(4, lineWidth * 2 + 2);
        }
        if (tool === "eraser") {
          return Math.max(6, lineWidth * 2 + 4);
        }
        return lineWidth;
      }

      function drawFreehandDot(targetCtx, pt, color, size, square) {
        targetCtx.fillStyle = color;
        if (square) {
          var half = Math.floor(size / 2);
          targetCtx.fillRect(pt.x - half, pt.y - half, size, size);
        } else if (size <= 1) {
          targetCtx.fillRect(pt.x, pt.y, 1, 1);
        } else {
          targetCtx.beginPath();
          targetCtx.arc(pt.x + 0.5, pt.y + 0.5, size / 2, 0, Math.PI * 2);
          targetCtx.fill();
        }
      }

      function drawFreehandSegment(targetCtx, from, to, color, size, square) {
        targetCtx.save();
        targetCtx.strokeStyle = color;
        targetCtx.lineWidth = size;
        targetCtx.lineCap = square ? "square" : "round";
        targetCtx.lineJoin = square ? "miter" : "round";
        var off = size % 2 === 1 ? 0.5 : 0;
        targetCtx.beginPath();
        targetCtx.moveTo(from.x + off, from.y + off);
        targetCtx.lineTo(to.x + off, to.y + off);
        targetCtx.stroke();
        targetCtx.restore();
      }

      function renderShape(targetCtx, tool, p1, p2, primaryColor, secondaryColor) {
        targetCtx.save();
        var off = lineWidth % 2 === 1 ? 0.5 : 0;
        targetCtx.lineWidth = lineWidth;
        targetCtx.strokeStyle = primaryColor;
        targetCtx.fillStyle = fillMode === "fill" ? primaryColor : secondaryColor;

        if (tool === "line") {
          targetCtx.lineCap = lineWidth > 1 ? "round" : "square";
          targetCtx.beginPath();
          targetCtx.moveTo(p1.x + off, p1.y + off);
          targetCtx.lineTo(p2.x + off, p2.y + off);
          targetCtx.stroke();
        } else if (tool === "rect") {
          var rx = Math.min(p1.x, p2.x);
          var ry = Math.min(p1.y, p2.y);
          var rw = Math.abs(p2.x - p1.x);
          var rh = Math.abs(p2.y - p1.y);
          if (fillMode === "fill") {
            targetCtx.fillRect(rx, ry, rw === 0 ? 1 : rw, rh === 0 ? 1 : rh);
          } else if (fillMode === "both") {
            if (rw === 0 && rh === 0) {
              targetCtx.fillStyle = primaryColor;
              targetCtx.fillRect(rx, ry, 1, 1);
            } else {
              targetCtx.fillRect(rx, ry, rw, rh);
              targetCtx.strokeRect(rx + off, ry + off, rw, rh);
            }
          } else {
            if (rw === 0 && rh === 0) {
              targetCtx.fillStyle = primaryColor;
              targetCtx.fillRect(rx, ry, 1, 1);
            } else {
              targetCtx.strokeRect(rx + off, ry + off, rw, rh);
            }
          }
        } else if (tool === "ellipse") {
          var cx = (p1.x + p2.x) / 2;
          var cy = (p1.y + p2.y) / 2;
          var erx = Math.abs(p2.x - p1.x) / 2;
          var ery = Math.abs(p2.y - p1.y) / 2;
          if (erx < 0.5 && ery < 0.5) {
            targetCtx.fillStyle = primaryColor;
            targetCtx.fillRect(Math.floor(cx), Math.floor(cy), 1, 1);
          } else {
            targetCtx.beginPath();
            targetCtx.ellipse(cx, cy, erx, ery, 0, 0, Math.PI * 2);
            if (fillMode === "fill") {
              targetCtx.fill();
            } else if (fillMode === "both") {
              targetCtx.fill();
              targetCtx.stroke();
            } else {
              targetCtx.stroke();
            }
          }
        }
        targetCtx.restore();
      }

      function onWindowMouseMove(e) {
        if (!drawing) return;
        var pt = getCanvasPoint(e);
        if (pt.x >= 0 && pt.x < CANVAS_WIDTH && pt.y >= 0 && pt.y < CANVAS_HEIGHT) {
          statusCoordsEl.textContent = pt.x + ", " + pt.y;
        }

        var primary = activeButton === 2 ? bgColor : fgColor;
        var secondary = activeButton === 2 ? fgColor : bgColor;

        if (currentTool === "pencil" || currentTool === "brush") {
          var bw = getBrushStrokeWidth(currentTool);
          drawFreehandSegment(mainCtx, lastPt, pt, primary, bw, false);
          lastPt = pt;
        } else if (currentTool === "eraser") {
          var ew = getBrushStrokeWidth("eraser");
          drawFreehandSegment(mainCtx, lastPt, pt, bgColor, ew, true);
          lastPt = pt;
        } else if (currentTool === "line" || currentTool === "rect" || currentTool === "ellipse") {
          var endPt = e.shiftKey ? applyShapeConstraint(startPt, pt, currentTool) : pt;
          clearPreview();
          renderShape(previewCtx, currentTool, startPt, endPt, primary, secondary);
          lastPt = endPt;
        }
      }

      function stopDragListeners() {
        window.removeEventListener("mousemove", onWindowMouseMove);
        window.removeEventListener("mouseup", onWindowMouseUp);
      }

      function onWindowMouseUp(e) {
        if (!drawing) return;
        drawing = false;
        stopDragListeners();

        var pt = getCanvasPoint(e);
        var primary = activeButton === 2 ? bgColor : fgColor;
        var secondary = activeButton === 2 ? fgColor : bgColor;

        if (currentTool === "line" || currentTool === "rect" || currentTool === "ellipse") {
          var endPt = e.shiftKey ? applyShapeConstraint(startPt, pt, currentTool) : pt;
          clearPreview();
          renderShape(mainCtx, currentTool, startPt, endPt, primary, secondary);
        }
        startPt = null;
        lastPt = null;
      }

      canvas.addEventListener("contextmenu", function (e) {
        e.preventDefault();
      });

      canvas.addEventListener("mousemove", function (e) {
        if (drawing) return;
        var pt = getCanvasPoint(e);
        if (pt.x >= 0 && pt.x < CANVAS_WIDTH && pt.y >= 0 && pt.y < CANVAS_HEIGHT) {
          statusCoordsEl.textContent = pt.x + ", " + pt.y;
        }
      });

      canvas.addEventListener("mouseleave", function () {
        if (!drawing) {
          statusCoordsEl.textContent = "";
        }
      });

      canvas.addEventListener("mousedown", function (e) {
        if (e.button !== 0 && e.button !== 2) return;
        e.preventDefault();

        var pt = getCanvasPoint(e);
        if (pt.x < 0 || pt.x >= CANVAS_WIDTH || pt.y < 0 || pt.y >= CANVAS_HEIGHT) return;

        statusCoordsEl.textContent = pt.x + ", " + pt.y;
        var isRight = e.button === 2;
        var primary = isRight ? bgColor : fgColor;
        var secondary = isRight ? fgColor : bgColor;

        if (currentTool === "picker") {
          var px = mainCtx.getImageData(pt.x, pt.y, 1, 1).data;
          var pickedHex = rgbToHex(px[0], px[1], px[2]);
          if (isRight) {
            setBgColor(pickedHex);
            updateStatusHint("已吸取背景色：" + pickedHex);
          } else {
            setFgColor(pickedHex);
            updateStatusHint("已吸取前景色：" + pickedHex);
          }
          return;
        }

        if (currentTool === "fill") {
          var imgData = mainCtx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
          var prevCopy = new ImageData(new Uint8ClampedArray(imgData.data), CANVAS_WIDTH, CANVAS_HEIGHT);
          if (floodFill(imgData, pt.x, pt.y, hexToRgba(primary), FLOOD_TOLERANCE)) {
            undoStack.push(prevCopy);
            if (undoStack.length > MAX_UNDO) undoStack.shift();
            mainCtx.putImageData(imgData, 0, 0);
            updateStatusHint("已填充颜色：" + primary);
          }
          return;
        }

        pushUndo();
        drawing = true;
        activeButton = e.button;
        startPt = pt;
        lastPt = pt;

        if (currentTool === "pencil" || currentTool === "brush") {
          drawFreehandDot(mainCtx, pt, primary, getBrushStrokeWidth(currentTool), false);
        } else if (currentTool === "eraser") {
          drawFreehandDot(mainCtx, pt, bgColor, getBrushStrokeWidth("eraser"), true);
        } else if (currentTool === "line" || currentTool === "rect" || currentTool === "ellipse") {
          clearPreview();
          renderShape(previewCtx, currentTool, startPt, pt, primary, secondary);
        }

        window.addEventListener("mousemove", onWindowMouseMove);
        window.addEventListener("mouseup", onWindowMouseUp);
      });

      ctx.setOnKeyDown(function (e) {
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
          var key = String(e.key || "").toLowerCase();
          if (key === "z") {
            e.preventDefault();
            undo();
          } else if (key === "n") {
            e.preventDefault();
            clearCanvas("已新建空白画布");
          }
        }
      });

      ctx.setOnClose(function () {
        drawing = false;
        stopDragListeners();
        return true;
      });
    },
  });
})(window.Win95 = window.Win95 || {});
