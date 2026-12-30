(function () {
  window.Win95 = window.Win95 || {};

  const DEFAULT_WIDTH = 560;
  const DEFAULT_HEIGHT = 360;
  const MAX_UNDO = 20;
  const FILL_TOLERANCE = 24;

  // Classic Windows 95 MS Paint 28-color palette (2 rows × 14 cols)
  // Columns 1–8 on both rows are the exact 16 classic Win95 VGA colors
  const PALETTE_COLORS = [
    // Row 1 (dark / rich shades)
    { hex: '#000000', name: '黑色' },
    { hex: '#808080', name: '深灰' },
    { hex: '#800000', name: '暗红' },
    { hex: '#808000', name: '橄榄绿' },
    { hex: '#008000', name: '深绿' },
    { hex: '#008080', name: '深青' },
    { hex: '#000080', name: '藏青' },
    { hex: '#800080', name: '深紫' },
    { hex: '#808040', name: '暗黄绿' },
    { hex: '#004040', name: '墨青' },
    { hex: '#0080ff', name: '天蓝' },
    { hex: '#004080', name: '钴蓝' },
    { hex: '#4000ff', name: '蓝紫' },
    { hex: '#804000', name: '棕色' },
    // Row 2 (bright / light shades)
    { hex: '#ffffff', name: '白色' },
    { hex: '#c0c0c0', name: '银灰' },
    { hex: '#ff0000', name: '大红' },
    { hex: '#ffff00', name: '明黄' },
    { hex: '#00ff00', name: '亮绿' },
    { hex: '#00ffff', name: '青色' },
    { hex: '#0000ff', name: '纯蓝' },
    { hex: '#ff00ff', name: '洋红' },
    { hex: '#ffff80', name: '浅黄' },
    { hex: '#00ff80', name: '春绿' },
    { hex: '#80ffff', name: '浅青' },
    { hex: '#8080ff', name: '淡蓝紫' },
    { hex: '#ff0080', name: '玫红' },
    { hex: '#ff8040', name: '橙色' }
  ];

  const TOOL_META = [
    {
      id: 'pencil',
      label: '铅笔',
      hint: '铅笔：绘制精细像素线条（右键使用背景色）',
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="11" y="2" width="2" height="2" fill="#ff8080"/>' +
        '<rect x="10" y="3" width="2" height="2" fill="#808080"/>' +
        '<rect x="9" y="4" width="2" height="2" fill="#ffff00"/>' +
        '<rect x="8" y="5" width="2" height="2" fill="#ffff00"/>' +
        '<rect x="7" y="6" width="2" height="2" fill="#ffff00"/>' +
        '<rect x="6" y="7" width="2" height="2" fill="#ffff00"/>' +
        '<rect x="5" y="8" width="2" height="2" fill="#ffff00"/>' +
        '<rect x="4" y="9" width="2" height="2" fill="#dfdfdf"/>' +
        '<rect x="3" y="10" width="2" height="2" fill="#dfdfdf"/>' +
        '<rect x="2" y="12" width="2" height="2" fill="#000000"/>' +
        '<rect x="10" y="1" width="3" height="1" fill="#000000"/>' +
        '<rect x="13" y="2" width="1" height="3" fill="#000000"/>' +
        '<rect x="9" y="2" width="1" height="2" fill="#000000"/>' +
        '<rect x="8" y="3" width="1" height="2" fill="#000000"/>' +
        '<rect x="7" y="4" width="1" height="2" fill="#000000"/>' +
        '<rect x="6" y="5" width="1" height="2" fill="#000000"/>' +
        '<rect x="5" y="6" width="1" height="2" fill="#000000"/>' +
        '<rect x="4" y="7" width="1" height="2" fill="#000000"/>' +
        '<rect x="3" y="8" width="1" height="2" fill="#000000"/>' +
        '<rect x="2" y="10" width="1" height="2" fill="#000000"/>' +
        '<rect x="12" y="4" width="1" height="2" fill="#000000"/>' +
        '<rect x="11" y="5" width="1" height="2" fill="#000000"/>' +
        '<rect x="10" y="6" width="1" height="2" fill="#000000"/>' +
        '<rect x="9" y="7" width="1" height="2" fill="#000000"/>' +
        '<rect x="8" y="8" width="1" height="2" fill="#000000"/>' +
        '<rect x="7" y="9" width="1" height="2" fill="#000000"/>' +
        '<rect x="6" y="10" width="1" height="2" fill="#000000"/>' +
        '<rect x="4" y="12" width="2" height="1" fill="#000000"/>' +
        '</svg>'
    },
    {
      id: 'brush',
      label: '画笔',
      hint: '画笔：绘制平滑圆头笔触（可在左侧选择粗细）',
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="11" y="2" width="2" height="2" fill="#804000"/>' +
        '<rect x="10" y="3" width="2" height="2" fill="#804000"/>' +
        '<rect x="9" y="4" width="2" height="2" fill="#804000"/>' +
        '<rect x="8" y="5" width="2" height="2" fill="#804000"/>' +
        '<rect x="7" y="6" width="2" height="2" fill="#c0c0c0"/>' +
        '<rect x="6" y="7" width="2" height="2" fill="#808080"/>' +
        '<rect x="4" y="9" width="3" height="3" fill="#000000"/>' +
        '<rect x="3" y="11" width="3" height="2" fill="#000000"/>' +
        '<rect x="2" y="12" width="2" height="2" fill="#008080"/>' +
        '<rect x="11" y="1" width="3" height="1" fill="#000000"/>' +
        '<rect x="13" y="2" width="1" height="2" fill="#000000"/>' +
        '<rect x="10" y="2" width="1" height="1" fill="#000000"/>' +
        '<rect x="9" y="3" width="1" height="1" fill="#000000"/>' +
        '<rect x="8" y="4" width="1" height="1" fill="#000000"/>' +
        '<rect x="12" y="4" width="1" height="1" fill="#000000"/>' +
        '<rect x="11" y="5" width="1" height="1" fill="#000000"/>' +
        '<rect x="10" y="6" width="1" height="1" fill="#000000"/>' +
        '</svg>'
    },
    {
      id: 'eraser',
      label: '橡皮擦',
      hint: '橡皮擦：用当前背景色擦除画布区域',
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="6" y="3" width="7" height="5" fill="#ff8080"/>' +
        '<rect x="4" y="6" width="7" height="6" fill="#ffffff"/>' +
        '<rect x="4" y="10" width="7" height="2" fill="#c0c0c0"/>' +
        '<rect x="6" y="2" width="7" height="1" fill="#000000"/>' +
        '<rect x="5" y="3" width="1" height="2" fill="#000000"/>' +
        '<rect x="4" y="5" width="1" height="1" fill="#000000"/>' +
        '<rect x="3" y="6" width="1" height="6" fill="#000000"/>' +
        '<rect x="4" y="12" width="7" height="1" fill="#000000"/>' +
        '<rect x="11" y="10" width="1" height="2" fill="#000000"/>' +
        '<rect x="12" y="8" width="1" height="2" fill="#000000"/>' +
        '<rect x="13" y="3" width="1" height="5" fill="#000000"/>' +
        '<rect x="4" y="6" width="7" height="1" fill="#000000"/>' +
        '<rect x="10" y="7" width="1" height="5" fill="#000000"/>' +
        '</svg>'
    },
    {
      id: 'fill',
      label: '油漆桶填充',
      hint: '油漆桶：单击封闭区域填充前景色（右键填充背景色）',
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="6" y="2" width="4" height="1" fill="#000000"/>' +
        '<rect x="5" y="3" width="1" height="3" fill="#000000"/>' +
        '<rect x="10" y="3" width="1" height="2" fill="#000000"/>' +
        '<rect x="5" y="5" width="6" height="6" fill="#c0c0c0"/>' +
        '<rect x="6" y="6" width="4" height="4" fill="#dfdfdf"/>' +
        '<rect x="4" y="6" width="1" height="4" fill="#000000"/>' +
        '<rect x="11" y="5" width="1" height="6" fill="#000000"/>' +
        '<rect x="5" y="11" width="6" height="1" fill="#000000"/>' +
        '<rect x="2" y="7" width="3" height="2" fill="#0080ff"/>' +
        '<rect x="1" y="9" width="2" height="4" fill="#0080ff"/>' +
        '<rect x="2" y="12" width="2" height="2" fill="#00ffff"/>' +
        '</svg>'
    },
    {
      id: 'eyedropper',
      label: '吸管取色',
      hint: '吸管：左键拾取前景色，右键拾取背景色',
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="10" y="2" width="4" height="4" fill="#000000"/>' +
        '<rect x="11" y="3" width="2" height="1" fill="#808080"/>' +
        '<rect x="8" y="4" width="3" height="3" fill="#000000"/>' +
        '<rect x="7" y="6" width="2" height="2" fill="#ffffff"/>' +
        '<rect x="6" y="7" width="2" height="2" fill="#ffffff"/>' +
        '<rect x="5" y="8" width="2" height="2" fill="#00ffff"/>' +
        '<rect x="4" y="9" width="2" height="2" fill="#00ffff"/>' +
        '<rect x="6" y="5" width="2" height="1" fill="#000000"/>' +
        '<rect x="5" y="6" width="1" height="2" fill="#000000"/>' +
        '<rect x="4" y="8" width="1" height="2" fill="#000000"/>' +
        '<rect x="3" y="10" width="1" height="2" fill="#000000"/>' +
        '<rect x="2" y="12" width="2" height="2" fill="#000000"/>' +
        '<rect x="9" y="7" width="1" height="2" fill="#000000"/>' +
        '<rect x="7" y="9" width="2" height="1" fill="#000000"/>' +
        '<rect x="5" y="11" width="2" height="1" fill="#000000"/>' +
        '</svg>'
    },
    {
      id: 'line',
      label: '直线',
      hint: '直线：拖动绘制直线（按住 Shift 锁定 45° 方向）',
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="2" y="12" width="2" height="2" fill="#000000"/>' +
        '<rect x="4" y="10" width="2" height="2" fill="#000000"/>' +
        '<rect x="6" y="8" width="2" height="2" fill="#000000"/>' +
        '<rect x="8" y="6" width="2" height="2" fill="#000000"/>' +
        '<rect x="10" y="4" width="2" height="2" fill="#000000"/>' +
        '<rect x="12" y="2" width="2" height="2" fill="#000000"/>' +
        '</svg>'
    },
    {
      id: 'rect',
      label: '矩形',
      hint: '矩形：拖动绘制矩形（按住 Shift 绘制正方形）',
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="2" y="3" width="12" height="1" fill="#000000"/>' +
        '<rect x="2" y="12" width="12" height="1" fill="#000000"/>' +
        '<rect x="2" y="3" width="1" height="10" fill="#000000"/>' +
        '<rect x="13" y="3" width="1" height="10" fill="#000000"/>' +
        '</svg>'
    },
    {
      id: 'ellipse',
      label: '椭圆',
      hint: '椭圆：拖动绘制椭圆（按住 Shift 绘制正圆）',
      svg:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">' +
        '<rect x="5" y="3" width="6" height="1" fill="#000000"/>' +
        '<rect x="3" y="4" width="2" height="1" fill="#000000"/>' +
        '<rect x="11" y="4" width="2" height="1" fill="#000000"/>' +
        '<rect x="2" y="5" width="1" height="6" fill="#000000"/>' +
        '<rect x="13" y="5" width="1" height="6" fill="#000000"/>' +
        '<rect x="3" y="11" width="2" height="1" fill="#000000"/>' +
        '<rect x="11" y="11" width="2" height="1" fill="#000000"/>' +
        '<rect x="5" y="12" width="6" height="1" fill="#000000"/>' +
        '</svg>'
    }
  ];

  const LINE_SIZES = [
    { size: 1, barHeight: 1, label: '1 像素' },
    { size: 2, barHeight: 2, label: '2 像素' },
    { size: 4, barHeight: 4, label: '4 像素' },
    { size: 8, barHeight: 6, label: '8 像素' }
  ];

  const FILL_MODES = [
    { id: 'outline', label: '仅边框', glyphClass: 'paint-fill-glyph-outline' },
    { id: 'filled', label: '边框与背景色填充', glyphClass: 'paint-fill-glyph-filled' },
    { id: 'solid', label: '实心前景色填充', glyphClass: 'paint-fill-glyph-solid' }
  ];

  function hexToRgba(hex) {
    const clean = String(hex || '#000000').replace('#', '').trim();
    if (clean.length === 3) {
      return [
        parseInt(clean[0] + clean[0], 16) || 0,
        parseInt(clean[1] + clean[1], 16) || 0,
        parseInt(clean[2] + clean[2], 16) || 0,
        255
      ];
    }
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
      255
    ];
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => Math.max(0, Math.min(255, n | 0)).toString(16).padStart(2, '0');
    return '#' + toHex(r) + toHex(g) + toHex(b);
  }

  function getToolHint(toolId) {
    const found = TOOL_META.find((t) => t.id === toolId);
    return found ? found.hint : '选择工具开始在画布上绘图';
  }

  function launchPaint(params) {
    const opts = params || {};
    const vfs = window.Win95.vfs;
    const dialog = window.Win95.dialog;

    let currentFilePath = null;
    let currentTool = 'pencil';
    let lineSize = 1;
    let fillMode = 'outline';
    let fgColor = '#000000';
    let bgColor = '#ffffff';
    let undoStack = [];
    let isClosed = false;

    // Drawing interaction state
    let isDrawing = false;
    let activeButton = 0; // 0 = left (fg), 2 = right (bg)
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;

    // Build root container
    const appEl = document.createElement('div');
    appEl.className = 'paint-app';

    // Placeholder reference to window api (populated after wm.open)
    let win = null;

    // --- Canvas & DOM elements ---
    const mainEl = document.createElement('div');
    mainEl.className = 'paint-main';

    // Left Toolbox
    const toolboxEl = document.createElement('div');
    toolboxEl.className = 'paint-toolbox';

    const toolGridEl = document.createElement('div');
    toolGridEl.className = 'paint-tool-grid';

    const toolButtons = new Map();
    for (const meta of TOOL_META) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'paint-tool-btn' + (meta.id === currentTool ? ' active' : '');
      btn.dataset.tool = meta.id;
      btn.title = meta.label;
      btn.setAttribute('aria-label', meta.label);
      btn.innerHTML = meta.svg;
      btn.addEventListener('click', () => setTool(meta.id));
      toolButtons.set(meta.id, btn);
      toolGridEl.appendChild(btn);
    }
    toolboxEl.appendChild(toolGridEl);

    // Line thickness selector box
    const sizeBoxEl = document.createElement('div');
    sizeBoxEl.className = 'paint-option-box';
    sizeBoxEl.title = '选择线条粗细';

    const sizeButtons = new Map();
    for (const item of LINE_SIZES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'paint-size-btn' + (item.size === lineSize ? ' active' : '');
      btn.dataset.size = String(item.size);
      btn.title = item.label;
      btn.setAttribute('aria-label', item.label);
      const bar = document.createElement('span');
      bar.className = 'paint-size-bar';
      bar.style.height = item.barHeight + 'px';
      btn.appendChild(bar);
      btn.addEventListener('click', () => setLineSize(item.size));
      sizeButtons.set(item.size, btn);
      sizeBoxEl.appendChild(btn);
    }
    toolboxEl.appendChild(sizeBoxEl);

    // Shape fill mode box (Outline / Filled Outline / Solid)
    const fillBoxEl = document.createElement('div');
    fillBoxEl.className = 'paint-fill-box';
    fillBoxEl.title = '矩形 / 椭圆填充样式';

    const fillButtons = new Map();
    for (const fm of FILL_MODES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'paint-fill-btn' + (fm.id === fillMode ? ' active' : '');
      btn.dataset.fillMode = fm.id;
      btn.title = fm.label;
      btn.setAttribute('aria-label', fm.label);
      const glyph = document.createElement('span');
      glyph.className = 'paint-fill-glyph ' + fm.glyphClass;
      btn.appendChild(glyph);
      btn.addEventListener('click', () => setFillMode(fm.id));
      fillButtons.set(fm.id, btn);
      fillBoxEl.appendChild(btn);
    }
    toolboxEl.appendChild(fillBoxEl);

    // Quick Action Buttons (Undo & Clear)
    const quickEl = document.createElement('div');
    quickEl.className = 'paint-quick-actions';

    const quickUndoBtn = document.createElement('button');
    quickUndoBtn.type = 'button';
    quickUndoBtn.className = 'paint-quick-btn';
    quickUndoBtn.setAttribute('data-paint-undo', '');
    quickUndoBtn.textContent = '撤销';
    quickUndoBtn.title = '撤销上一步 (Ctrl+Z)';
    quickUndoBtn.disabled = true;
    quickUndoBtn.addEventListener('click', () => performUndo());

    const quickClearBtn = document.createElement('button');
    quickClearBtn.type = 'button';
    quickClearBtn.className = 'paint-quick-btn';
    quickClearBtn.setAttribute('data-paint-clear', '');
    quickClearBtn.textContent = '清空';
    quickClearBtn.title = '清空画布为纯白';
    quickClearBtn.addEventListener('click', () => clearCanvas());

    quickEl.appendChild(quickUndoBtn);
    quickEl.appendChild(quickClearBtn);
    toolboxEl.appendChild(quickEl);

    // Center Workspace
    const workspaceEl = document.createElement('div');
    workspaceEl.className = 'paint-workspace';

    const stageEl = document.createElement('div');
    stageEl.className = 'paint-canvas-stage';

    const canvas = document.createElement('canvas');
    canvas.className = 'paint-canvas';
    canvas.setAttribute('data-paint-canvas', '');
    canvas.width = DEFAULT_WIDTH;
    canvas.height = DEFAULT_HEIGHT;
    canvas.style.width = DEFAULT_WIDTH + 'px';
    canvas.style.height = DEFAULT_HEIGHT + 'px';

    const previewCanvas = document.createElement('canvas');
    previewCanvas.className = 'paint-preview-canvas';
    previewCanvas.width = DEFAULT_WIDTH;
    previewCanvas.height = DEFAULT_HEIGHT;
    previewCanvas.style.width = DEFAULT_WIDTH + 'px';
    previewCanvas.style.height = DEFAULT_HEIGHT + 'px';

    const handleE = document.createElement('span');
    handleE.className = 'paint-canvas-handle paint-canvas-handle-e';
    const handleS = document.createElement('span');
    handleS.className = 'paint-canvas-handle paint-canvas-handle-s';
    const handleSE = document.createElement('span');
    handleSE.className = 'paint-canvas-handle paint-canvas-handle-se';

    stageEl.appendChild(canvas);
    stageEl.appendChild(previewCanvas);
    stageEl.appendChild(handleE);
    stageEl.appendChild(handleS);
    stageEl.appendChild(handleSE);
    workspaceEl.appendChild(stageEl);

    mainEl.appendChild(toolboxEl);
    mainEl.appendChild(workspaceEl);

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const previewCtx = previewCanvas.getContext('2d');

    // Bottom Color Palette Bar
    const paletteBarEl = document.createElement('div');
    paletteBarEl.className = 'paint-palette-bar';

    const activeColorsEl = document.createElement('div');
    activeColorsEl.className = 'paint-active-colors';
    activeColorsEl.title = '前景色 / 背景色（点击此处交换）';

    const bgSwatchEl = document.createElement('div');
    bgSwatchEl.className = 'paint-bg-swatch';
    bgSwatchEl.setAttribute('data-bg-swatch', '');
    bgSwatchEl.style.backgroundColor = bgColor;

    const fgSwatchEl = document.createElement('div');
    fgSwatchEl.className = 'paint-fg-swatch';
    fgSwatchEl.setAttribute('data-fg-swatch', '');
    fgSwatchEl.style.backgroundColor = fgColor;

    activeColorsEl.appendChild(bgSwatchEl);
    activeColorsEl.appendChild(fgSwatchEl);
    activeColorsEl.addEventListener('click', () => {
      const tmp = fgColor;
      setFgColor(bgColor);
      setBgColor(tmp);
      setHint('已交换前景色与背景色');
    });

    const swatchesEl = document.createElement('div');
    swatchesEl.className = 'paint-swatches';

    for (const col of PALETTE_COLORS) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'paint-swatch';
      sw.dataset.color = col.hex;
      sw.style.backgroundColor = col.hex;
      sw.title = `${col.name} (${col.hex.toUpperCase()}) - 左键前景色 / 右键背景色`;
      sw.setAttribute('aria-label', col.name);
      sw.addEventListener('click', (e) => {
        e.preventDefault();
        setFgColor(col.hex);
        setHint(`前景色已设为 ${col.name} (${col.hex.toUpperCase()})`);
      });
      sw.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        setBgColor(col.hex);
        setHint(`背景色已设为 ${col.name} (${col.hex.toUpperCase()})`);
      });
      swatchesEl.appendChild(sw);
    }

    paletteBarEl.appendChild(activeColorsEl);
    paletteBarEl.appendChild(swatchesEl);

    // Bottom Status Bar
    const statusBarEl = document.createElement('div');
    statusBarEl.className = 'win95-statusbar paint-statusbar';

    const hintEl = document.createElement('div');
    hintEl.className = 'win95-status-pane paint-status-hint';
    hintEl.setAttribute('data-paint-hint', '');
    hintEl.textContent = getToolHint(currentTool);

    const coordsEl = document.createElement('div');
    coordsEl.className = 'win95-status-pane paint-status-coords';
    coordsEl.setAttribute('data-paint-coords', '');
    coordsEl.textContent = '';

    const dimsEl = document.createElement('div');
    dimsEl.className = 'win95-status-pane paint-status-dims';
    dimsEl.setAttribute('data-paint-dims', '');
    dimsEl.textContent = `${DEFAULT_WIDTH} × ${DEFAULT_HEIGHT}`;

    statusBarEl.appendChild(hintEl);
    statusBarEl.appendChild(coordsEl);
    statusBarEl.appendChild(dimsEl);

    // --- State Helpers ---
    function setHint(text) {
      hintEl.textContent = text;
    }

    function updateWindowTitle() {
      if (!win) return;
      const base = currentFilePath ? vfs.baseNameOf(currentFilePath) : '未命名';
      win.setTitle(`${base} - 画图`);
    }

    function updateUndoUi() {
      quickUndoBtn.disabled = undoStack.length === 0;
    }

    function setCanvasDimensions(w, h) {
      const safeW = Math.max(1, Math.min(2000, Math.round(w)));
      const safeH = Math.max(1, Math.min(2000, Math.round(h)));
      canvas.width = safeW;
      canvas.height = safeH;
      canvas.style.width = safeW + 'px';
      canvas.style.height = safeH + 'px';
      previewCanvas.width = safeW;
      previewCanvas.height = safeH;
      previewCanvas.style.width = safeW + 'px';
      previewCanvas.style.height = safeH + 'px';
      dimsEl.textContent = `${safeW} × ${safeH}`;
    }

    function fillCanvasWhite() {
      ctx.save();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }

    function clearPreview() {
      previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    }

    function pushUndo() {
      const snap = {
        width: canvas.width,
        height: canvas.height,
        imageData: ctx.getImageData(0, 0, canvas.width, canvas.height)
      };
      undoStack.push(snap);
      if (undoStack.length > MAX_UNDO) {
        undoStack.shift();
      }
      updateUndoUi();
    }

    function performUndo() {
      if (undoStack.length === 0) return;
      const snap = undoStack.pop();
      if (snap.width !== canvas.width || snap.height !== canvas.height) {
        setCanvasDimensions(snap.width, snap.height);
      }
      ctx.putImageData(snap.imageData, 0, 0);
      clearPreview();
      updateUndoUi();
      setHint('已撤销上一步操作');
    }

    function setTool(toolId) {
      if (!toolButtons.has(toolId)) return;
      currentTool = toolId;
      toolButtons.forEach((btn, id) => {
        btn.classList.toggle('active', id === toolId);
      });
      clearPreview();
      setHint(getToolHint(toolId));
    }

    function setLineSize(size) {
      if (!sizeButtons.has(size)) return;
      lineSize = size;
      sizeButtons.forEach((btn, s) => {
        btn.classList.toggle('active', s === size);
      });
      setHint(`线条粗细已设为 ${size} 像素`);
    }

    function setFillMode(mode) {
      if (!fillButtons.has(mode)) return;
      fillMode = mode;
      fillButtons.forEach((btn, id) => {
        btn.classList.toggle('active', id === mode);
      });
      const meta = FILL_MODES.find((m) => m.id === mode);
      if (meta) setHint(`形状样式：${meta.label}`);
    }

    function setFgColor(hex) {
      fgColor = String(hex || '#000000').toLowerCase();
      fgSwatchEl.style.backgroundColor = fgColor;
    }

    function setBgColor(hex) {
      bgColor = String(hex || '#ffffff').toLowerCase();
      bgSwatchEl.style.backgroundColor = bgColor;
    }

    // --- Pixel & Geometry Drawing Primitives ---
    function getCanvasPoint(e) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width ? canvas.width / rect.width : 1;
      const scaleY = rect.height ? canvas.height / rect.height : 1;
      return {
        x: Math.floor((e.clientX - rect.left) * scaleX),
        y: Math.floor((e.clientY - rect.top) * scaleY)
      };
    }

    function getPencilSize() {
      if (lineSize <= 1) return 1;
      if (lineSize === 2) return 2;
      if (lineSize === 4) return 3;
      return 4;
    }

    function getBrushWidth() {
      if (lineSize <= 1) return 3;
      if (lineSize === 2) return 6;
      if (lineSize === 4) return 10;
      return 16;
    }

    function getEraserSize() {
      return lineSize * 3 + 5;
    }

    // Crisp aliased Bresenham square stamp (used by Pencil and Eraser)
    function drawSquareLine(targetCtx, x0, y0, x1, y1, size, color) {
      targetCtx.fillStyle = color;
      const half = Math.floor(size / 2);
      let cx = x0 | 0;
      let cy = y0 | 0;
      const tx = x1 | 0;
      const ty = y1 | 0;
      const dx = Math.abs(tx - cx);
      const dy = Math.abs(ty - cy);
      const sx = cx < tx ? 1 : -1;
      const sy = cy < ty ? 1 : -1;
      let err = dx - dy;

      while (true) {
        targetCtx.fillRect(cx - half, cy - half, size, size);
        if (cx === tx && cy === ty) break;
        const e2 = err * 2;
        if (e2 > -dy) {
          err -= dy;
          cx += sx;
        }
        if (e2 < dx) {
          err += dx;
          cy += sy;
        }
      }
    }

    function drawBrushDot(targetCtx, x, y, width, color) {
      targetCtx.save();
      targetCtx.fillStyle = color;
      targetCtx.beginPath();
      targetCtx.arc(x + 0.5, y + 0.5, width / 2, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.restore();
    }

    function drawBrushSegment(targetCtx, x0, y0, x1, y1, width, color) {
      targetCtx.save();
      targetCtx.strokeStyle = color;
      targetCtx.lineWidth = width;
      targetCtx.lineCap = 'round';
      targetCtx.lineJoin = 'round';
      targetCtx.beginPath();
      targetCtx.moveTo(x0 + 0.5, y0 + 0.5);
      targetCtx.lineTo(x1 + 0.5, y1 + 0.5);
      targetCtx.stroke();
      targetCtx.restore();
    }

    function drawEraserCursor(x, y) {
      clearPreview();
      const es = getEraserSize();
      const half = Math.floor(es / 2);
      previewCtx.save();
      previewCtx.fillStyle = bgColor;
      previewCtx.fillRect(x - half, y - half, es, es);
      previewCtx.strokeStyle = '#000000';
      previewCtx.lineWidth = 1;
      previewCtx.strokeRect(x - half + 0.5, y - half + 0.5, es - 1, es - 1);
      previewCtx.restore();
    }

    function constrainEndpoint(tool, x0, y0, x1, y1, shiftKey) {
      if (!shiftKey) return { x: x1, y: y1 };
      const dx = x1 - x0;
      const dy = y1 - y0;
      if (tool === 'line') {
        const angle = Math.atan2(dy, dx);
        const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
        const dist = Math.hypot(dx, dy);
        return {
          x: Math.round(x0 + Math.cos(snapped) * dist),
          y: Math.round(y0 + Math.sin(snapped) * dist)
        };
      }
      const side = Math.max(Math.abs(dx), Math.abs(dy));
      return {
        x: x0 + (dx < 0 ? -side : side),
        y: y0 + (dy < 0 ? -side : side)
      };
    }

    function drawShape(targetCtx, tool, x0, y0, x1, y1, primary, secondary, size, mode) {
      targetCtx.save();
      const oddOffset = size % 2 === 1 ? 0.5 : 0;

      if (tool === 'line') {
        if (x0 === x1 && y0 === y1) {
          const half = Math.floor(size / 2);
          targetCtx.fillStyle = primary;
          targetCtx.fillRect(x0 - half, y0 - half, size, size);
        } else {
          targetCtx.strokeStyle = primary;
          targetCtx.lineWidth = size;
          targetCtx.lineCap = 'round';
          targetCtx.beginPath();
          targetCtx.moveTo(x0 + oddOffset, y0 + oddOffset);
          targetCtx.lineTo(x1 + oddOffset, y1 + oddOffset);
          targetCtx.stroke();
        }
        targetCtx.restore();
        return;
      }

      if (tool === 'rect') {
        const rx = Math.min(x0, x1);
        const ry = Math.min(y0, y1);
        const rw = Math.abs(x1 - x0);
        const rh = Math.abs(y1 - y0);

        if (rw < 1 && rh < 1) {
          targetCtx.fillStyle = primary;
          targetCtx.fillRect(rx, ry, size, size);
          targetCtx.restore();
          return;
        }

        if (mode === 'solid') {
          targetCtx.fillStyle = primary;
          targetCtx.fillRect(rx, ry, rw, rh);
        } else {
          if (mode === 'filled') {
            targetCtx.fillStyle = secondary;
            targetCtx.fillRect(rx, ry, rw, rh);
          }
          targetCtx.strokeStyle = primary;
          targetCtx.lineWidth = size;
          targetCtx.lineJoin = 'miter';
          const adjW = size === 1 ? Math.max(1, rw - 1) : rw;
          const adjH = size === 1 ? Math.max(1, rh - 1) : rh;
          targetCtx.strokeRect(rx + oddOffset, ry + oddOffset, adjW, adjH);
        }
        targetCtx.restore();
        return;
      }

      if (tool === 'ellipse') {
        const rx = Math.abs(x1 - x0) / 2;
        const ry = Math.abs(y1 - y0) / 2;
        const cx = (x0 + x1) / 2;
        const cy = (y0 + y1) / 2;

        if (rx < 0.5 && ry < 0.5) {
          drawBrushDot(targetCtx, x0, y0, size, primary);
          targetCtx.restore();
          return;
        }

        targetCtx.beginPath();
        targetCtx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
        if (mode === 'solid') {
          targetCtx.fillStyle = primary;
          targetCtx.fill();
        } else {
          if (mode === 'filled') {
            targetCtx.fillStyle = secondary;
            targetCtx.fill();
          }
          targetCtx.strokeStyle = primary;
          targetCtx.lineWidth = size;
          targetCtx.stroke();
        }
        targetCtx.restore();
      }
    }

    // Fast iterative scanline flood fill with visited guard (guaranteed O(w*h), never hangs)
    function floodFill(startXPos, startYPos, fillHex) {
      const w = canvas.width;
      const h = canvas.height;
      const sx = startXPos | 0;
      const sy = startYPos | 0;
      if (sx < 0 || sx >= w || sy < 0 || sy >= h) return false;

      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      const startOff = (sy * w + sx) * 4;
      const sr = data[startOff];
      const sg = data[startOff + 1];
      const sb = data[startOff + 2];
      const sa = data[startOff + 3];

      const [fr, fg, fb, fa] = hexToRgba(fillHex);

      // Early exit if target pixel is already identical to fill color
      if (sr === fr && sg === fg && sb === fb && sa === fa) {
        return false;
      }

      pushUndo();

      const visited = new Uint8Array(w * h);

      function matchesPixel(pixelIdx) {
        if (visited[pixelIdx]) return false;
        const off = pixelIdx * 4;
        return (
          Math.abs(data[off] - sr) <= FILL_TOLERANCE &&
          Math.abs(data[off + 1] - sg) <= FILL_TOLERANCE &&
          Math.abs(data[off + 2] - sb) <= FILL_TOLERANCE &&
          Math.abs(data[off + 3] - sa) <= FILL_TOLERANCE
        );
      }

      const stack = [sx, sy];

      while (stack.length > 0) {
        const cy = stack.pop();
        const cx = stack.pop();
        const rowBase = cy * w;
        if (visited[rowBase + cx]) continue;

        let lx = cx;
        while (lx > 0 && matchesPixel(rowBase + lx - 1)) {
          lx--;
        }

        let rx = cx;
        while (rx < w - 1 && matchesPixel(rowBase + rx + 1)) {
          rx++;
        }

        for (let px = lx; px <= rx; px++) {
          const pIdx = rowBase + px;
          visited[pIdx] = 1;
          const off = pIdx * 4;
          data[off] = fr;
          data[off + 1] = fg;
          data[off + 2] = fb;
          data[off + 3] = fa;
        }

        // Check row above
        if (cy > 0) {
          const upBase = (cy - 1) * w;
          let inSpan = false;
          for (let px = lx; px <= rx; px++) {
            if (matchesPixel(upBase + px)) {
              if (!inSpan) {
                stack.push(px, cy - 1);
                inSpan = true;
              }
            } else {
              inSpan = false;
            }
          }
        }

        // Check row below
        if (cy < h - 1) {
          const dnBase = (cy + 1) * w;
          let inSpan = false;
          for (let px = lx; px <= rx; px++) {
            if (matchesPixel(dnBase + px)) {
              if (!inSpan) {
                stack.push(px, cy + 1);
                inSpan = true;
              }
            } else {
              inSpan = false;
            }
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);
      return true;
    }

    function pickColorAt(x, y, button) {
      if (x < 0 || x >= canvas.width || y < 0 || y >= canvas.height) return;
      const pixel = ctx.getImageData(x, y, 1, 1).data;
      const picked = rgbToHex(pixel[0], pixel[1], pixel[2]);
      if (button === 2) {
        setBgColor(picked);
        setHint(`已拾取背景色：${picked.toUpperCase()}`);
      } else {
        setFgColor(picked);
        setHint(`已拾取前景色：${picked.toUpperCase()}`);
      }
    }

    // --- Canvas Pointer Events ---
    function handleDocumentMove(e) {
      if (!isDrawing) return;
      const pt = getCanvasPoint(e);
      const primary = activeButton === 2 ? bgColor : fgColor;
      const secondary = activeButton === 2 ? fgColor : bgColor;

      if (currentTool === 'pencil') {
        coordsEl.textContent = `${pt.x}, ${pt.y}`;
        drawSquareLine(ctx, lastX, lastY, pt.x, pt.y, getPencilSize(), primary);
        lastX = pt.x;
        lastY = pt.y;
        return;
      }

      if (currentTool === 'brush') {
        coordsEl.textContent = `${pt.x}, ${pt.y}`;
        drawBrushSegment(ctx, lastX, lastY, pt.x, pt.y, getBrushWidth(), primary);
        lastX = pt.x;
        lastY = pt.y;
        return;
      }

      if (currentTool === 'eraser') {
        coordsEl.textContent = `${pt.x}, ${pt.y}`;
        drawSquareLine(ctx, lastX, lastY, pt.x, pt.y, getEraserSize(), bgColor);
        drawEraserCursor(pt.x, pt.y);
        lastX = pt.x;
        lastY = pt.y;
        return;
      }

      if (currentTool === 'eyedropper') {
        coordsEl.textContent = `${pt.x}, ${pt.y}`;
        pickColorAt(pt.x, pt.y, activeButton);
        return;
      }

      if (currentTool === 'line' || currentTool === 'rect' || currentTool === 'ellipse') {
        const end = constrainEndpoint(currentTool, startX, startY, pt.x, pt.y, e.shiftKey);
        lastX = end.x;
        lastY = end.y;
        const dw = Math.abs(end.x - startX);
        const dh = Math.abs(end.y - startY);
        coordsEl.textContent = `${end.x}, ${end.y} (${dw}×${dh})`;
        clearPreview();
        drawShape(
          previewCtx,
          currentTool,
          startX,
          startY,
          end.x,
          end.y,
          primary,
          secondary,
          lineSize,
          fillMode
        );
      }
    }

    function stopActiveDrag(commitShape, e) {
      if (!isDrawing) return;
      isDrawing = false;
      document.removeEventListener('mousemove', handleDocumentMove);
      document.removeEventListener('mouseup', handleDocumentUp);

      if (currentTool === 'line' || currentTool === 'rect' || currentTool === 'ellipse') {
        clearPreview();
        if (commitShape) {
          const primary = activeButton === 2 ? bgColor : fgColor;
          const secondary = activeButton === 2 ? fgColor : bgColor;
          let endX = lastX;
          let endY = lastY;
          if (e) {
            const pt = getCanvasPoint(e);
            const constrained = constrainEndpoint(currentTool, startX, startY, pt.x, pt.y, e.shiftKey);
            endX = constrained.x;
            endY = constrained.y;
          }
          pushUndo();
          drawShape(
            ctx,
            currentTool,
            startX,
            startY,
            endX,
            endY,
            primary,
            secondary,
            lineSize,
            fillMode
          );
        }
      } else if (currentTool === 'eraser') {
        clearPreview();
      }
    }

    function handleDocumentUp(e) {
      stopActiveDrag(true, e);
    }

    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      e.preventDefault();
      if (menuBar && menuBar._closeAll) menuBar._closeAll();

      const pt = getCanvasPoint(e);
      activeButton = e.button === 2 ? 2 : 0;
      const primary = activeButton === 2 ? bgColor : fgColor;
      const secondary = activeButton === 2 ? fgColor : bgColor;

      startX = pt.x;
      startY = pt.y;
      lastX = pt.x;
      lastY = pt.y;
      coordsEl.textContent = `${pt.x}, ${pt.y}`;

      if (currentTool === 'fill') {
        const changed = floodFill(pt.x, pt.y, primary);
        if (changed) {
          setHint(`已使用 ${primary.toUpperCase()} 填充区域`);
        }
        return;
      }

      if (currentTool === 'eyedropper') {
        pickColorAt(pt.x, pt.y, activeButton);
        isDrawing = true;
        document.addEventListener('mousemove', handleDocumentMove);
        document.addEventListener('mouseup', handleDocumentUp);
        return;
      }

      if (currentTool === 'pencil') {
        pushUndo();
        drawSquareLine(ctx, pt.x, pt.y, pt.x, pt.y, getPencilSize(), primary);
        isDrawing = true;
        document.addEventListener('mousemove', handleDocumentMove);
        document.addEventListener('mouseup', handleDocumentUp);
        return;
      }

      if (currentTool === 'brush') {
        pushUndo();
        drawBrushDot(ctx, pt.x, pt.y, getBrushWidth(), primary);
        isDrawing = true;
        document.addEventListener('mousemove', handleDocumentMove);
        document.addEventListener('mouseup', handleDocumentUp);
        return;
      }

      if (currentTool === 'eraser') {
        pushUndo();
        drawSquareLine(ctx, pt.x, pt.y, pt.x, pt.y, getEraserSize(), bgColor);
        drawEraserCursor(pt.x, pt.y);
        isDrawing = true;
        document.addEventListener('mousemove', handleDocumentMove);
        document.addEventListener('mouseup', handleDocumentUp);
        return;
      }

      if (currentTool === 'line' || currentTool === 'rect' || currentTool === 'ellipse') {
        clearPreview();
        drawShape(
          previewCtx,
          currentTool,
          startX,
          startY,
          startX,
          startY,
          primary,
          secondary,
          lineSize,
          fillMode
        );
        isDrawing = true;
        document.addEventListener('mousemove', handleDocumentMove);
        document.addEventListener('mouseup', handleDocumentUp);
      }
    });

    canvas.addEventListener('mousemove', (e) => {
      if (isDrawing) return;
      const pt = getCanvasPoint(e);
      if (pt.x >= 0 && pt.x < canvas.width && pt.y >= 0 && pt.y < canvas.height) {
        coordsEl.textContent = `${pt.x}, ${pt.y}`;
        if (currentTool === 'eraser') {
          drawEraserCursor(pt.x, pt.y);
        }
      }
    });

    canvas.addEventListener('mouseleave', () => {
      if (!isDrawing) {
        coordsEl.textContent = '';
        if (currentTool === 'eraser') {
          clearPreview();
        }
      }
    });

    // --- File & Image Commands ---
    function newCanvas() {
      pushUndo();
      setCanvasDimensions(DEFAULT_WIDTH, DEFAULT_HEIGHT);
      fillCanvasWhite();
      clearPreview();
      currentFilePath = null;
      updateWindowTitle();
      setHint('已新建空白画布');
    }

    function clearCanvas() {
      pushUndo();
      fillCanvasWhite();
      clearPreview();
      setHint('已清空画布');
    }

    function invertColors() {
      pushUndo();
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        data[i] = 255 - data[i];
        data[i + 1] = 255 - data[i + 1];
        data[i + 2] = 255 - data[i + 2];
      }
      ctx.putImageData(imgData, 0, 0);
      setHint('已对画布执行反色处理');
    }

    function flipHorizontal() {
      pushUndo();
      const w = canvas.width;
      const h = canvas.height;
      const src = ctx.getImageData(0, 0, w, h);
      const dst = ctx.createImageData(w, h);
      const sData = src.data;
      const dData = dst.data;

      for (let y = 0; y < h; y++) {
        const rowOff = y * w * 4;
        for (let x = 0; x < w; x++) {
          const si = rowOff + x * 4;
          const di = rowOff + (w - 1 - x) * 4;
          dData[di] = sData[si];
          dData[di + 1] = sData[si + 1];
          dData[di + 2] = sData[si + 2];
          dData[di + 3] = sData[si + 3];
        }
      }
      ctx.putImageData(dst, 0, 0);
      setHint('已水平翻转图像');
    }

    function flipVertical() {
      pushUndo();
      const w = canvas.width;
      const h = canvas.height;
      const src = ctx.getImageData(0, 0, w, h);
      const dst = ctx.createImageData(w, h);
      const sData = src.data;
      const dData = dst.data;
      const rowBytes = w * 4;

      for (let y = 0; y < h; y++) {
        const srcStart = y * rowBytes;
        const dstStart = (h - 1 - y) * rowBytes;
        dData.set(sData.subarray(srcStart, srcStart + rowBytes), dstStart);
      }
      ctx.putImageData(dst, 0, 0);
      setHint('已垂直翻转图像');
    }

    function loadFileFromVfs(filePath, recordUndo) {
      if (!filePath) return;
      const normPath = vfs.normalizePath(filePath);
      const content = vfs.readFile(normPath);
      if (content == null) {
        dialog.alert({
          title: '画图',
          message: `找不到图像文件：${normPath}`,
          icon: 'warning'
        });
        return;
      }

      const trimmed = String(content).trim();
      if (!trimmed.startsWith('data:image/')) {
        dialog.alert({
          title: '画图',
          message: `文件“${vfs.baseNameOf(normPath)}”不是有效的画图图像数据。`,
          icon: 'warning'
        });
        return;
      }

      const img = new Image();
      img.onload = () => {
        if (isClosed) return;
        if (recordUndo) {
          pushUndo();
        }
        const imgW = img.naturalWidth || img.width || DEFAULT_WIDTH;
        const imgH = img.naturalHeight || img.height || DEFAULT_HEIGHT;
        setCanvasDimensions(imgW, imgH);
        fillCanvasWhite();
        ctx.drawImage(img, 0, 0);
        clearPreview();
        currentFilePath = normPath;
        updateWindowTitle();
        setHint(`已打开图像：${vfs.baseNameOf(normPath)}`);
      };
      img.onerror = () => {
        if (isClosed) return;
        dialog.alert({
          title: '画图',
          message: `无法解码图像文件“${vfs.baseNameOf(normPath)}”。`,
          icon: 'warning'
        });
      };
      img.src = trimmed;
    }

    async function openFromVfs() {
      const picked = await dialog.filePicker({
        mode: 'open',
        title: '打开图像',
        initialDir: 'C:\\Desktop',
        filterExt: ['.png', '.bmp']
      });
      if (picked) {
        loadFileFromVfs(picked, true);
      }
    }

    async function saveToVfs() {
      const defaultName = currentFilePath ? vfs.baseNameOf(currentFilePath) : '我的画作.png';
      const targetPath = await dialog.filePicker({
        mode: 'save',
        title: '保存图像',
        initialDir: 'C:\\Desktop',
        defaultFileName: defaultName,
        defaultExt: '.png'
      });
      if (!targetPath) return;

      const dataUrl = canvas.toDataURL('image/png');
      const saved = vfs.writeFile(targetPath, dataUrl, { mime: 'image/png' });
      if (saved) {
        currentFilePath = saved.path;
        updateWindowTitle();
        setHint(`已保存到 ${saved.path}`);
      } else {
        dialog.alert({
          title: '保存失败',
          message: `无法写入路径：${targetPath}`,
          icon: 'warning'
        });
      }
    }

    function exportPng() {
      const fileName = currentFilePath
        ? vfs.baseNameOf(currentFilePath).replace(/\.[^.]+$/, '') + '.png'
        : '我的画作.png';
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = fileName;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setHint(`已导出 PNG：${fileName}`);
    }

    function showAbout() {
      dialog.about({
        title: '关于画图',
        appName: '画图 (MS Paint)',
        icon: 'paint',
        lines: [
          'Microsoft Windows 95 画图工具',
          '支持铅笔、画笔、橡皮擦、油漆桶填充、吸管取色、直线、矩形与椭圆。',
          '支持 20 步撤销 (Ctrl+Z)、反色、翻转、保存到虚拟桌面及导出 PNG。'
        ]
      });
    }

    // --- Classic Win95 Menu Bar ---
    const menuBar = window.Win95.ui.createMenuBar([
      {
        id: 'file',
        label: '文件(F)',
        items: [
          {
            actionId: 'paint-new',
            label: '新建(N)',
            shortcut: 'Ctrl+N',
            onClick: () => newCanvas()
          },
          {
            actionId: 'paint-open',
            label: '打开(O)...',
            onClick: () => openFromVfs()
          },
          {
            actionId: 'paint-save',
            label: '保存到桌面(S)...',
            shortcut: 'Ctrl+S',
            onClick: () => saveToVfs()
          },
          {
            actionId: 'paint-export',
            label: '导出 PNG 下载(E)',
            onClick: () => exportPng()
          },
          { separator: true },
          {
            actionId: 'paint-exit',
            label: '退出(X)',
            onClick: () => {
              if (win) win.close();
            }
          }
        ]
      },
      {
        id: 'edit',
        label: '编辑(E)',
        items: () => [
          {
            actionId: 'paint-undo',
            label: '撤销(U)',
            shortcut: 'Ctrl+Z',
            disabled: undoStack.length === 0,
            onClick: () => performUndo()
          },
          {
            actionId: 'paint-clear',
            label: '清空画布(C)',
            onClick: () => clearCanvas()
          }
        ]
      },
      {
        id: 'image',
        label: '图像(I)',
        items: [
          {
            actionId: 'paint-invert',
            label: '反色(I)',
            onClick: () => invertColors()
          },
          {
            actionId: 'paint-flip-h',
            label: '水平翻转(H)',
            onClick: () => flipHorizontal()
          },
          {
            actionId: 'paint-flip-v',
            label: '垂直翻转(V)',
            onClick: () => flipVertical()
          }
        ]
      },
      {
        id: 'help',
        label: '帮助(H)',
        items: [
          {
            actionId: 'paint-about',
            label: '关于画图(A)',
            onClick: () => showAbout()
          }
        ]
      }
    ]);

    // Assemble app DOM
    appEl.appendChild(menuBar);
    appEl.appendChild(mainEl);
    appEl.appendChild(paletteBarEl);
    appEl.appendChild(statusBarEl);

    // Initialize crisp white canvas
    fillCanvasWhite();

    // Keyboard shortcuts when window is active
    function handleDocumentKeyDown(e) {
      if (!win || !win.isActive()) return;
      if (document.querySelector('.win95-modal-backdrop')) return;

      const key = String(e.key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (key === 'z') {
          e.preventDefault();
          performUndo();
          return;
        }
        if (key === 's') {
          e.preventDefault();
          saveToVfs();
          return;
        }
        if (key === 'n') {
          e.preventDefault();
          newCanvas();
          return;
        }
      }

      if (e.key === 'Escape' && isDrawing) {
        e.preventDefault();
        stopActiveDrag(false, null);
        setHint('已取消当前绘制');
      }
    }

    document.addEventListener('keydown', handleDocumentKeyDown);

    // Determine initial title
    const initialTitle = opts.filePath
      ? `${vfs.baseNameOf(vfs.normalizePath(opts.filePath))} - 画图`
      : '未命名 - 画图';

    win = window.Win95.wm.open({
      appId: 'paint',
      title: initialTitle,
      icon: 'paint',
      width: 720,
      height: 520,
      minWidth: 500,
      minHeight: 380,
      resizable: true,
      maximizable: true,
      bodyClass: 'paint-window-body',
      contentEl: appEl,
      onClose() {
        isClosed = true;
        stopActiveDrag(false, null);
        document.removeEventListener('keydown', handleDocumentKeyDown);
        if (menuBar && typeof menuBar._cleanup === 'function') {
          menuBar._cleanup();
        }
      }
    });

    // If launched with an image filePath, load it onto the canvas
    if (opts.filePath) {
      loadFileFromVfs(opts.filePath, false);
    }

    return win;
  }

  window.Win95.registerApp({
    id: 'paint',
    name: '画图',
    icon: 'paint',
    launch: launchPaint
  });
})();
