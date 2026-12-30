/* ============================================================
   06 · Inspector — dynamic per-type panels, chart data table,
        live tweened redraw, page settings
   ============================================================ */
'use strict';

const TYPE_LABELS = { text: '文本', kpi: 'KPI 卡片', chart: '交互图表', code: '代码块', shape: '几何形状', page: '页面' };
const BG_LABELS = { paper: '纸面', surface: '卡片', surface2: '浅层', hero: '主视觉', ink: '反色', accent: '强调' };
const ANIM_OPTIONS = [['none', '无动画'], ['fade', '淡入'], ['fade-up', '上浮淡入'], ['zoom', '缩放显现'], ['slide-left', '侧滑进入']];
const COLOR_LABELS = {
  accent: '主强调', accent2: '次强调', accent3: '第三强调', ink: '墨色', muted: '次要文字',
  line: '分割线', surface: '卡片', surface2: '浅层', paper: '纸面', hero: '主视觉', 'on-accent': '强调反色', none: '无'
};
const SHAPE_OPTIONS = [
  ['roundRect', '圆角矩形'], ['rect', '直角矩形'], ['pill', '胶囊'], ['ellipse', '椭圆'], ['diamond', '菱形'],
  ['triangle', '三角形'], ['arrow', '箭头块'], ['ring', '进度环'], ['line', '直线箭头'], ['connector', '折线连接']
];
const CHART_COLOR_OPTIONS = ['accent', 'accent2', 'accent3', 'ink', 'muted'];
const CODE_LANGS = [['javascript', 'JavaScript'], ['python', 'Python'], ['sql', 'SQL'], ['json', 'JSON'], ['go', 'Go']];

/* ---------------- Small HTML helpers ---------------- */
function selectOpts(options, current) {
  return options.map(function (o) {
    return '<option value="' + U.esc(o[0]) + '"' + (String(current) === String(o[0]) ? ' selected' : '') + '>' + U.esc(o[1]) + '</option>';
  }).join('');
}
function swatchRowHTML(prop, current, tokens, allowNone) {
  const list = (allowNone ? ['none'] : []).concat(tokens || []);
  const cur = current === 'transparent' ? 'none' : current;
  const isHex = U.isHex(current);
  return '<div class="swatches" data-swatches="' + prop + '">' + list.map(function (c) {
    const bg = c === 'none' ? '' : ' style="background:' + U.colorCss(c) + '"';
    return '<button type="button" class="swatch' + (c === 'none' ? ' none' : '') + (c === cur ? ' active' : '') +
      '" data-color="' + prop + '" data-val="' + c + '" title="' + U.esc(COLOR_LABELS[c] || c) + '"' + bg + '></button>';
  }).join('') +
    '<label class="swatch custom' + (isHex ? ' active' : '') + '" title="自定义颜色"><input type="color" data-color-custom="' + prop + '" value="' + (isHex ? current : '#ff5f6d') + '"></label>' +
    '</div>';
}
function fmtShow(prop, v) {
  if (prop === 'opacity') return Math.round(Number(v) * 100) + '%';
  if (prop === 'letterSpacing') return U.round(Number(v), 3) + 'em';
  if (prop === 'lineHeight') return String(U.round(Number(v), 2));
  if (prop === 'progress') return Math.round(Number(v)) + '%';
  return String(U.round(Number(v), 2));
}
function rangeRowHTML(label, prop, min, max, step, rangeValue, opts) {
  opts = opts || {};
  const attrs = ' data-prop="' + prop + '" data-kind="num"' + (opts.scale ? ' data-scale="' + opts.scale + '"' : '');
  const show = opts.show !== undefined ? opts.show : fmtShow(prop, rangeValue);
  return '<div class="insp-row col"><span class="field-label">' + label + '</span><div class="range-row">' +
    '<input type="range" min="' + min + '" max="' + max + '" step="' + step + '" value="' + rangeValue + '"' + attrs + '>' +
    '<span class="range-val" data-show="' + prop + '">' + show + '</span></div></div>';
}
function numRowHTML(label, prop, value, min, max) {
  return '<div class="insp-row"><div class="field"><label>' + label + '</label><input class="inp num" type="number"' +
    (min !== undefined ? ' min="' + min + '"' : '') + (max !== undefined ? ' max="' + max + '"' : '') +
    ' data-prop="' + prop + '" data-kind="num" value="' + U.round(Number(value) || 0, 2) + '"></div></div>';
}

/* ---------------- Per-type panels ---------------- */
function textPanelHTML(item) {
  const align = item.align || 'left';
  const alignBtn = function (val, icon, title) {
    return '<button type="button" data-val="' + val + '" class="' + (align === val ? 'active' : '') + '" title="' + title + '">' + U.icon(icon, 13) + '</button>';
  };
  return '<div class="insp-section">' +
      '<div class="insp-title">文本内容 <span class="hint-text">**粗体** · ==强调==</span></div>' +
      '<textarea class="inp" rows="4" data-prop="text" data-kind="str" aria-label="文本内容">' + U.esc(item.text || '') + '</textarea>' +
      '<div class="insp-row" style="margin-top:9px">' +
        '<div class="field"><label>字体</label><select class="inp" data-prop="font">' + selectOpts([['body', '正文字体'], ['display', '标题展示'], ['mono', '等宽字体']], item.font || 'body') + '</select></div>' +
        '<div class="field"><label>字重</label><select class="inp" data-prop="weight" data-kind="num">' + selectOpts([[400, 'Regular 400'], [500, 'Medium 500'], [600, 'Semibold 600'], [700, 'Bold 700'], [800, 'Heavy 800'], [900, 'Black 900']], Number(item.weight) || 400) + '</select></div>' +
      '</div>' +
      '<div class="insp-row">' +
        '<div class="field"><label>字号</label><input class="inp num" type="number" min="8" max="220" data-prop="size" data-kind="num" value="' + (Number(item.size) || 16) + '"></div>' +
        '<div class="field"><label>对齐</label><div class="seg" data-seg="align">' + alignBtn('left', 'textleft', '左对齐') + alignBtn('center', 'textcenter', '居中') + alignBtn('right', 'textright', '右对齐') + '</div></div>' +
      '</div>' +
      rangeRowHTML('行高', 'lineHeight', 0.9, 2.4, 0.02, Number(item.lineHeight) || 1.4) +
      rangeRowHTML('字距（em）', 'letterSpacing', -0.05, 0.3, 0.005, Number(item.letterSpacing) || 0) +
      '<div class="insp-row">' +
        '<div class="field"><label>内边距</label><input class="inp num" type="number" min="0" max="80" data-prop="padding" data-kind="num" value="' + (Number(item.padding) || 0) + '"></div>' +
        '<div class="field"><label>圆角</label><input class="inp num" type="number" min="0" max="80" data-prop="radius" data-kind="num" value="' + (Number(item.radius) || 0) + '"></div>' +
      '</div>' +
    '</div>' +
    '<div class="insp-section">' +
      '<div class="insp-title">文字颜色</div>' +
      swatchRowHTML('color', item.color || 'ink', ['ink', 'muted', 'accent', 'accent2', 'accent3', 'surface', 'paper']) +
      '<div class="insp-title" style="margin-top:12px">文字背景</div>' +
      swatchRowHTML('bg', item.bg || 'none', ['surface', 'surface2', 'paper', 'hero', 'ink'], true) +
      '<div class="insp-row" style="margin-top:10px"><label class="chk"><input type="checkbox" data-prop="shadow" data-kind="bool"' + (item.shadow ? ' checked' : '') + '><span>卡片阴影</span></label></div>' +
    '</div>';
}

function kpiPanelHTML(item) {
  return '<div class="insp-section">' +
      '<div class="insp-title">KPI 数值</div>' +
      '<div class="insp-row"><div class="field"><label>标题</label><input class="inp" type="text" data-prop="title" value="' + U.esc(item.title || '') + '"></div></div>' +
      '<div class="insp-row">' +
        '<div class="field"><label>数值</label><input class="inp num" type="number" step="any" data-prop="value" data-kind="num" value="' + (Number.isFinite(Number(item.value)) ? Number(item.value) : 0) + '"></div>' +
        '<div class="field"><label>小数</label><select class="inp" data-prop="decimals" data-kind="num">' + selectOpts([[0, '0 位'], [1, '1 位'], [2, '2 位']], Number(item.decimals) || 0) + '</select></div>' +
      '</div>' +
      '<div class="insp-row">' +
        '<div class="field"><label>前缀</label><input class="inp" type="text" data-prop="prefix" value="' + U.esc(item.prefix || '') + '"></div>' +
        '<div class="field"><label>后缀</label><input class="inp" type="text" data-prop="suffix" value="' + U.esc(item.suffix || '') + '"></div>' +
      '</div>' +
      '<div class="insp-row">' +
        '<div class="field"><label>变化</label><input class="inp" type="text" data-prop="delta" value="' + U.esc(item.delta || '') + '"></div>' +
        '<div class="field"><label>趋势</label><select class="inp" data-prop="trend">' + selectOpts([['up', '上升 ▲'], ['down', '下降 ▼'], ['flat', '持平']], item.trend || 'up') + '</select></div>' +
      '</div>' +
      '<div class="insp-row col"><span class="field-label">说明文字</span><textarea class="inp" rows="2" data-prop="desc">' + U.esc(item.desc || '') + '</textarea></div>' +
      '<div class="insp-row col"><span class="field-label">迷你趋势（逗号分隔，留空隐藏）</span><input class="inp" type="text" data-spark="1" value="' + U.esc((item.spark || []).join(', ')) + '"></div>' +
    '</div>' +
    '<div class="insp-section">' +
      '<div class="insp-title">卡片外观</div>' +
      '<span class="field-label">强调色</span>' + swatchRowHTML('color', item.color || 'accent', ['accent', 'accent2', 'accent3', 'ink']) +
      '<span class="field-label" style="margin-top:10px">卡片背景</span>' + swatchRowHTML('bg', item.bg || 'surface', ['surface', 'surface2', 'paper', 'hero', 'ink']) +
      '<div style="height:10px"></div>' +
      rangeRowHTML('圆角', 'radius', 0, 48, 1, Number(item.radius) || 0) +
      rangeRowHTML('数值字号', 'valueSize', 36, 110, 1, Number(item.valueSize) || 72) +
      '<div class="insp-row"><label class="chk"><input type="checkbox" data-prop="shadow" data-kind="bool"' + (item.shadow ? ' checked' : '') + '><span>卡片阴影</span></label></div>' +
    '</div>';
}

function chartPanelHTML(item) {
  const labels = item.labels || [];
  const series = item.series || [];
  const type = item.chartType || 'bar';
  const typeBtn = function (val, label) {
    return '<button type="button" data-val="' + val + '" class="' + (type === val ? 'active' : '') + '">' + label + '</button>';
  };
  let table = '<div class="table-wrap"><table class="data-table"><thead><tr><th>类别</th>' +
    series.map(function (s, si) {
      return '<th><input class="inp" type="text" data-series-name="' + si + '" value="' + U.esc(s.name || ('系列 ' + (si + 1))) + '" title="系列名称" aria-label="系列名称"></th>';
    }).join('') + '</tr></thead><tbody>' +
    labels.map(function (lab, vi) {
      return '<tr><td><input class="inp" type="text" data-chart-label="' + vi + '" value="' + U.esc(lab) + '" aria-label="类别"></td>' +
        series.map(function (s, si) {
          const v = s.values && s.values[vi] !== undefined ? s.values[vi] : 0;
          return '<td><input class="inp cell-num" type="text" inputmode="decimal" data-chart-cell="' + si + ':' + vi + '" value="' + U.esc(v) + '" aria-label="数值"></td>';
        }).join('') + '</tr>';
    }).join('') + '</tbody></table></div>';

  let seriesColors = '';
  if (series.length) {
    seriesColors = '<div class="insp-row">' + series.slice(0, 2).map(function (s, si) {
      return '<div class="field"><label>系列' + (si + 1) + '色</label><select class="inp" data-series-color="' + si + '">' +
        selectOpts(CHART_COLOR_OPTIONS.map(function (c) { return [c, COLOR_LABELS[c] || c]; }), s.color || 'accent') + '</select></div>';
    }).join('') + '</div>';
    if (series.length > 2) {
      seriesColors += '<div class="insp-row">' + series.slice(2).map(function (s, k) {
        const si = k + 2;
        return '<div class="field"><label>系列' + (si + 1) + '色</label><select class="inp" data-series-color="' + si + '">' +
          selectOpts(CHART_COLOR_OPTIONS.map(function (c) { return [c, COLOR_LABELS[c] || c]; }), s.color || 'accent') + '</select></div>';
      }).join('') + '</div>';
    }
  }

  let donutExtra = '';
  if (type === 'donut') {
    donutExtra = '<div class="insp-row" style="margin-top:10px">' +
      '<div class="field"><label>中心文字</label><input class="inp" type="text" data-prop="centerText" value="' + U.esc(item.centerText || '') + '"></div>' +
      '<div class="field"><label>副标题</label><input class="inp" type="text" data-prop="centerSub" value="' + U.esc(item.centerSub || '') + '"></div>' +
      '</div>';
  }

  return '<div class="insp-section">' +
      '<div class="insp-title">图表设置</div>' +
      '<div class="insp-row"><div class="field"><label>类型</label><div class="seg" data-seg="chartType">' + typeBtn('bar', '柱状图') + typeBtn('line', '折线图') + typeBtn('donut', '环形图') + '</div></div></div>' +
      '<div class="insp-row"><div class="field"><label>标题</label><input class="inp" type="text" data-prop="title" value="' + U.esc(item.title || '') + '"></div></div>' +
      '<div class="insp-row"><div class="field"><label>单位</label><input class="inp" type="text" data-prop="unit" value="' + U.esc(item.unit || '') + '"></div></div>' +
      '<div class="insp-row">' +
        '<label class="chk"><input type="checkbox" data-prop="showLegend" data-kind="bool"' + (item.showLegend !== false ? ' checked' : '') + '><span>图例</span></label>' +
        '<label class="chk"><input type="checkbox" data-prop="showValues" data-kind="bool"' + (item.showValues !== false ? ' checked' : '') + '><span>数值</span></label>' +
        '<label class="chk"><input type="checkbox" data-prop="showGrid" data-kind="bool"' + (item.showGrid !== false ? ' checked' : '') + '><span>网格</span></label>' +
      '</div>' +
      donutExtra +
    '</div>' +
    '<div class="insp-section">' +
      '<div class="insp-title">数据表格 <span class="hint-text">修改即平滑重绘</span></div>' +
      table +
      seriesColors +
      '<div class="table-actions">' +
        '<button type="button" class="mini-btn" data-act="add-row">+ 行</button>' +
        '<button type="button" class="mini-btn" data-act="del-row">− 行</button>' +
        '<button type="button" class="mini-btn" data-act="add-series">+ 系列</button>' +
        '<button type="button" class="mini-btn" data-act="del-series">− 系列</button>' +
      '</div>' +
    '</div>' +
    '<div class="insp-section">' +
      '<div class="insp-title">图表外观</div>' +
      '<span class="field-label">卡片背景</span>' + swatchRowHTML('bg', item.bg || 'surface', ['surface', 'surface2', 'paper', 'hero', 'ink']) +
      '<div style="height:10px"></div>' +
      rangeRowHTML('圆角', 'radius', 0, 40, 1, Number(item.radius) || 0) +
      '<div class="insp-row"><label class="chk"><input type="checkbox" data-prop="shadow" data-kind="bool"' + (item.shadow ? ' checked' : '') + '><span>卡片阴影</span></label></div>' +
    '</div>';
}

function codePanelHTML(item) {
  return '<div class="insp-section">' +
      '<div class="insp-title">代码内容</div>' +
      '<div class="insp-row">' +
        '<div class="field"><label>语言</label><select class="inp" data-prop="language">' + selectOpts(CODE_LANGS, item.language || 'javascript') + '</select></div>' +
      '</div>' +
      '<div class="insp-row"><div class="field"><label>文件名</label><input class="inp" type="text" data-prop="title" value="' + U.esc(item.title || '') + '"></div></div>' +
      '<textarea class="inp code-input" rows="10" spellcheck="false" data-prop="code" aria-label="代码内容">' + U.esc(item.code || '') + '</textarea>' +
      '<div class="insp-row" style="margin-top:9px">' +
        '<label class="chk"><input type="checkbox" data-prop="showLineNumbers" data-kind="bool"' + (item.showLineNumbers !== false ? ' checked' : '') + '><span>显示行号</span></label>' +
        '<label class="chk"><input type="checkbox" data-prop="shadow" data-kind="bool"' + (item.shadow ? ' checked' : '') + '><span>阴影</span></label>' +
      '</div>' +
      rangeRowHTML('代码字号', 'fontSize', 10, 26, 1, Number(item.fontSize) || 15) +
      rangeRowHTML('圆角', 'radius', 0, 32, 1, Number(item.radius) || 0) +
    '</div>';
}

function shapePanelHTML(item) {
  const st = item.shapeType || 'roundRect';
  const isRing = st === 'ring';
  const isLine = st === 'line' || st === 'connector';
  let html = '<div class="insp-section"><div class="insp-title">几何形状</div>' +
    '<div class="insp-row"><div class="field"><label>类型</label><select class="inp" data-prop="shapeType" data-structural="1">' + selectOpts(SHAPE_OPTIONS, st) + '</select></div></div>';
  if (isRing) {
    html += rangeRowHTML('进度', 'progress', 0, 100, 1, Number(item.progress) || 0) +
      rangeRowHTML('环宽', 'ringWidth', 2, 48, 1, Number(item.ringWidth) || 16) +
      '<div class="insp-row"><div class="field"><label>中心文字</label><input class="inp" type="text" data-prop="label" value="' + U.esc(item.label || '') + '"></div></div>' +
      '<div class="insp-row"><div class="field"><label>副标题</label><input class="inp" type="text" data-prop="sublabel" value="' + U.esc(item.sublabel || '') + '"></div></div>' +
      numRowHTML('文字字号', 'labelSize', Number(item.labelSize) || 28, 10, 120) +
      '<span class="field-label">进度颜色</span>' + swatchRowHTML('fill', item.fill || 'accent', ['accent', 'accent2', 'accent3', 'ink']) +
      '<span class="field-label" style="margin-top:10px">轨道颜色</span>' + swatchRowHTML('track', item.track || 'line', ['line', 'surface2', 'muted']) +
      '<span class="field-label" style="margin-top:10px">文字颜色</span>' + swatchRowHTML('labelColor', item.labelColor || 'ink', ['ink', 'muted', 'accent', 'accent2', 'on-accent']);
  } else if (isLine) {
    html += rangeRowHTML('线宽', 'strokeWidth', 1, 12, 0.5, Number(item.strokeWidth) || 2.5) +
      '<span class="field-label">线条颜色</span>' + swatchRowHTML('stroke', item.stroke && item.stroke !== 'none' ? item.stroke : 'accent', ['accent', 'accent2', 'accent3', 'ink', 'muted']) +
      '<div class="insp-row" style="margin-top:10px">' +
        '<label class="chk"><input type="checkbox" data-prop="dash" data-kind="bool"' + (item.dash ? ' checked' : '') + '><span>虚线</span></label>' +
        '<label class="chk"><input type="checkbox" data-prop="arrowHead" data-kind="bool"' + (item.arrowHead !== false ? ' checked' : '') + '><span>箭头</span></label>' +
      '</div>';
  } else {
    html += '<span class="field-label">填充颜色</span>' + swatchRowHTML('fill', item.fill || 'surface', ['surface', 'surface2', 'paper', 'hero', 'ink', 'accent', 'accent2', 'accent3'], true) +
      '<span class="field-label" style="margin-top:10px">描边颜色</span>' + swatchRowHTML('stroke', item.stroke === 'none' ? 'none' : (item.stroke || 'line'), ['line', 'accent', 'accent2', 'accent3', 'ink', 'muted'], true) +
      '<div style="height:8px"></div>' +
      rangeRowHTML('描边宽度', 'strokeWidth', 0, 12, 0.5, Number(item.strokeWidth) || 0) +
      rangeRowHTML('圆角', 'radius', 0, 80, 1, Number(item.radius) || 0) +
      '<div class="insp-row col"><span class="field-label">形状文字（双击形状可原位编辑）</span><textarea class="inp" rows="2" data-prop="label">' + U.esc(item.label || '') + '</textarea></div>' +
      '<div class="insp-row">' +
        '<div class="field"><label>文字字号</label><input class="inp num" type="number" min="8" max="120" data-prop="labelSize" data-kind="num" value="' + (Number(item.labelSize) || 20) + '"></div>' +
        '<div class="field"><label>字重</label><select class="inp" data-prop="labelWeight" data-kind="num">' + selectOpts([[500, '500'], [600, '600'], [700, '700'], [800, '800']], Number(item.labelWeight) || 600) + '</select></div>' +
      '</div>' +
      '<span class="field-label">文字颜色</span>' + swatchRowHTML('labelColor', item.labelColor || 'ink', ['ink', 'muted', 'accent', 'accent2', 'on-accent']);
  }
  html += '<div class="insp-row" style="margin-top:10px"><label class="chk"><input type="checkbox" data-prop="shadow" data-kind="bool"' + (item.shadow ? ' checked' : '') + '><span>投影阴影</span></label></div></div>';
  return html;
}

function commonLayoutHTML(item) {
  const op = item.opacity === undefined ? 1 : Number(item.opacity);
  return '<div class="insp-section">' +
    '<div class="insp-title">位置与尺寸</div>' +
    '<div class="insp-row">' +
      '<div class="field"><label>X</label><input class="inp num" type="number" data-prop="x" data-kind="num" value="' + Math.round(item.x) + '"></div>' +
      '<div class="field"><label>Y</label><input class="inp num" type="number" data-prop="y" data-kind="num" value="' + Math.round(item.y) + '"></div>' +
    '</div>' +
    '<div class="insp-row">' +
      '<div class="field"><label>W</label><input class="inp num" type="number" min="8" data-prop="w" data-kind="num" value="' + Math.round(item.w) + '"></div>' +
      '<div class="field"><label>H</label><input class="inp num" type="number" min="8" data-prop="h" data-kind="num" value="' + Math.round(item.h) + '"></div>' +
    '</div>' +
    rangeRowHTML('不透明度', 'opacity', 0, 100, 1, Math.round(op * 100), { scale: 0.01, show: Math.round(op * 100) + '%' }) +
    '</div>';
}

function commonMotionHTML(item) {
  return '<div class="insp-section">' +
      '<div class="insp-title">动效与 Magic Move</div>' +
      '<div class="insp-row">' +
        '<div class="field"><label>入场</label><select class="inp" data-prop="anim">' + selectOpts(ANIM_OPTIONS, item.anim || 'none') + '</select></div>' +
        '<div class="field"><label>步进</label><select class="inp" data-prop="step" data-kind="num">' + selectOpts([[0, '0 · 随页出现'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6'], [7, '7'], [8, '8']], Number(item.step) || 0) + '</select></div>' +
      '</div>' +
      '<div class="insp-row"><div class="field"><label>Magic ID</label><input class="inp" type="text" data-prop="magicId" value="' + U.esc(item.magicId || '') + '" aria-label="Magic ID"></div></div>' +
      '<div class="insp-row"><div class="field"><label>标签 tag</label><input class="inp" type="text" data-prop="tag" value="' + U.esc(item.tag || '') + '" aria-label="标签"></div></div>' +
      '<div class="hint-text">相邻两页中 Magic ID 或 tag 相同的元素，会在 Magic Move 转场时自动补间位置、尺寸、颜色与进度。</div>' +
    '</div>' +
    '<div class="insp-section">' +
      '<div class="insp-title">图层与操作</div>' +
      '<div class="btn-row">' +
        '<button type="button" class="action-btn" data-act="layer-front">' + U.icon('front', 13) + '置顶</button>' +
        '<button type="button" class="action-btn" data-act="layer-forward">' + U.icon('forward', 13) + '上移</button>' +
        '<button type="button" class="action-btn" data-act="layer-backward">' + U.icon('backward', 13) + '下移</button>' +
        '<button type="button" class="action-btn" data-act="layer-back">' + U.icon('back', 13) + '置底</button>' +
      '</div>' +
      '<div class="btn-row" style="margin-top:6px">' +
        '<button type="button" class="action-btn" data-act="dup-el">' + U.icon('copy', 13) + '复制元素</button>' +
        '<button type="button" class="action-btn danger" data-act="del-el">' + U.icon('trash', 13) + '删除元素</button>' +
      '</div>' +
    '</div>';
}

/* ---------------- Main render ---------------- */
function inspectorElement() {
  return S.selection.length === 1 ? findElement(S.selection[0]) : null;
}

function renderInspector() {
  const body = el('inspectorBody');
  const chip = el('inspectorType');
  if (!body || !chip) return;
  bindInspectorDelegation();
  if (S.selection.length === 1) {
    const item = findElement(S.selection[0]);
    if (item) {
      chip.textContent = TYPE_LABELS[item.type] || item.type;
      let html = '';
      if (item.type === 'text') html += textPanelHTML(item);
      else if (item.type === 'kpi') html += kpiPanelHTML(item);
      else if (item.type === 'chart') html += chartPanelHTML(item);
      else if (item.type === 'code') html += codePanelHTML(item);
      else html += shapePanelHTML(item);
      html += commonLayoutHTML(item) + commonMotionHTML(item);
      body.innerHTML = html;
      return;
    }
  }
  if (S.selection.length > 1) {
    chip.textContent = '多选 ' + S.selection.length;
    body.innerHTML = '<div class="insp-section">' +
      '<div class="insp-title">多选操作</div>' +
      '<div class="hint-text" style="margin-bottom:10px">已选中 ' + S.selection.length + ' 个元素。可用顶部对齐与分布工具整理，拖拽可整体移动，方向键微调位置。</div>' +
      '<div class="btn-row">' +
        '<button type="button" class="action-btn" data-act="dup-el">' + U.icon('copy', 13) + '复制所选</button>' +
        '<button type="button" class="action-btn danger" data-act="del-el">' + U.icon('trash', 13) + '删除所选</button>' +
      '</div>' +
    '</div>';
    return;
  }
  chip.textContent = '页面';
  body.innerHTML = renderPageInspectorHTML();
}

function renderPageInspectorHTML() {
  const slide = currentSlide();
  const idx = currentSlideIndex();
  if (!slide) return '';
  const bgs = ['paper', 'surface', 'surface2', 'hero', 'ink', 'accent'];
  const trans = [['none', '无'], ['fade', '淡入淡出'], ['push', '推进滑动'], ['zoom', '缩放显现'], ['magic', 'Magic Move 神奇移动']];
  return '' +
    '<div class="insp-section">' +
      '<div class="insp-title">页面信息</div>' +
      '<div class="insp-row"><div class="field"><label>页码</label><div class="hint-text">第 ' + (idx + 1) + ' / ' + S.deck.slides.length + ' 页 · ' + slide.elements.length + ' 个元素</div></div></div>' +
      '<div class="insp-row col"><span class="field-label">页面名称</span><input class="inp" data-page="name" value="' + U.esc(slide.name) + '"></div>' +
      '<div class="insp-row col"><span class="field-label">页面背景</span><div class="seg" data-page="bg">' +
        bgs.map(function (b) { return '<button type="button" data-bg="' + b + '" class="' + (slide.bg === b ? 'active' : '') + '">' + BG_LABELS[b] + '</button>'; }).join('') +
      '</div></div>' +
    '</div>' +
    '<div class="insp-section">' +
      '<div class="insp-title">页面转场</div>' +
      '<div class="insp-row"><div class="field"><label>进入方式</label><select class="inp" data-page="transition">' +
        trans.map(function (o) { return '<option value="' + o[0] + '"' + (slide.transition === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select></div></div>' +
      '<div class="insp-row col"><span class="field-label">转场时长（毫秒）</span><div class="range-row"><input type="range" data-page="dur" min="200" max="2000" step="50" value="' + slide.transitionDuration + '"><span class="range-val" data-page="dur-val">' + slide.transitionDuration + 'ms</span></div></div>' +
    '</div>' +
    '<div class="insp-section">' +
      '<div class="insp-title">演讲者备注 <span class="hint-text" data-page="notes-count">' + slide.notes.length + ' 字</span></div>' +
      '<textarea class="inp" rows="7" data-page="notes" aria-label="演讲者备注">' + U.esc(slide.notes) + '</textarea>' +
      '<div class="hint-text" style="margin-top:6px">放映时按 <span class="kbd">N</span> 或点击工具条「备注」呼出悬浮备注窗。</div>' +
    '</div>' +
    '<div class="insp-section">' +
      '<div class="insp-title">页面操作</div>' +
      '<div class="btn-row">' +
        '<button type="button" class="action-btn" data-page-act="dup">' + U.icon('copy', 13) + '复制页面</button>' +
        '<button type="button" class="action-btn danger" data-page-act="del">' + U.icon('trash', 13) + '删除页面</button>' +
      '</div>' +
    '</div>' +
    '<div class="insp-section">' +
      '<div class="insp-title">快捷键</div>' +
      '<div class="hint-text">双击文本原位编辑 · 拖拽移动自动吸附<br><span class="kbd">Del</span> 删除 · <span class="kbd">Ctrl D</span> 复制元素 · <span class="kbd">Ctrl Z / Y</span> 撤销重做<br><span class="kbd">F5</span> 放映 · <span class="kbd">Esc</span> 退出放映</div>' +
    '</div>';
}

/* ---------------- Property write + live refresh ---------------- */
const NUMERIC_PROPS = ['size', 'weight', 'lineHeight', 'letterSpacing', 'padding', 'radius', 'value', 'decimals', 'valueSize',
  'fontSize', 'progress', 'ringWidth', 'labelSize', 'labelWeight', 'strokeWidth'];

function syncInspectorControls(item, prop, value) {
  const body = el('inspectorBody');
  if (!body) return;
  const active = document.activeElement;
  body.querySelectorAll('[data-prop="' + prop + '"]').forEach(function (inp) {
    if (inp === active) return;
    if (inp.type === 'checkbox') { inp.checked = !!value; return; }
    if (inp.type === 'range' && inp.dataset.scale) { inp.value = U.round(Number(value) / Number(inp.dataset.scale), 2); return; }
    const str = typeof value === 'number' ? String(U.round(value, 3)) : String(value === undefined || value === null ? '' : value);
    if (inp.value !== str) inp.value = str;
  });
  body.querySelectorAll('[data-show="' + prop + '"]').forEach(function (n) {
    if (typeof value === 'number') n.textContent = fmtShow(prop, value);
  });
  body.querySelectorAll('.seg[data-seg="' + prop + '"] button').forEach(function (b) {
    b.classList.toggle('active', b.dataset.val === String(value));
  });
  body.querySelectorAll('.swatches[data-swatches="' + prop + '"]').forEach(function (wrap) {
    const cur = value === 'transparent' ? 'none' : String(value);
    wrap.querySelectorAll('button[data-val]').forEach(function (b) { b.classList.toggle('active', b.dataset.val === cur); });
    const custom = wrap.querySelector('input[data-color-custom]');
    if (custom) {
      const isHex = U.isHex(value);
      if (custom.parentElement) custom.parentElement.classList.toggle('active', isHex);
      if (isHex) custom.value = value;
    }
  });
}

function applyProp(item, prop, value) {
  if (!item) return;
  if (prop === 'x' || prop === 'y' || prop === 'w' || prop === 'h') {
    let v = Number(value);
    if (!isFinite(v)) return;
    if (prop === 'w') v = U.clamp(v, 8, STAGE_W);
    else if (prop === 'h') v = U.clamp(v, 8, STAGE_H);
    else if (prop === 'x') v = U.clamp(v, 0, STAGE_W - item.w);
    else if (prop === 'y') v = U.clamp(v, 0, STAGE_H - item.h);
    item[prop] = Math.round(v);
  } else if (prop === 'opacity') {
    item.opacity = U.clamp(Number(value), 0, 1);
  } else if (prop === 'step') {
    item.step = Math.max(0, Math.round(Number(value) || 0));
  } else if (NUMERIC_PROPS.indexOf(prop) !== -1) {
    const n = Number(value);
    if (!isFinite(n)) return;
    if (prop === 'decimals') item[prop] = U.clamp(Math.round(n), 0, 4);
    else if (prop === 'progress') item[prop] = U.clamp(n, 0, 100);
    else if (prop === 'strokeWidth') item[prop] = U.clamp(n, 0, 24);
    else if (prop === 'fontSize') item[prop] = U.clamp(n, 8, 40);
    else if (prop === 'radius') item[prop] = U.clamp(n, 0, 120);
    else item[prop] = n;
  } else {
    item[prop] = value;
  }

  const geom = prop === 'x' || prop === 'y' || prop === 'w' || prop === 'h';
  const structural = prop === 'shapeType';
  if (geom) {
    renderCanvas();
  } else {
    refreshElementNode(item);
    if (typeof renderOverlay === 'function') renderOverlay();
  }
  renderThumbsDebounced();
  scheduleCommit();
  if (structural) { renderInspector(); return; }
  if (prop !== 'code' && prop !== 'text') syncInspectorControls(item, prop, item[prop]);
  else syncInspectorControls(item, prop, item[prop]);
}

/* ---------------- Chart tweening & structural edits ---------------- */
function tweenChartElement(item, fromVals, toVals) {
  const domNode = document.querySelector('#canvasHost .el[data-id="' + item.id + '"]');
  if (!domNode) return;
  if (!S.chartTweens) S.chartTweens = new Map();
  const prev = S.chartTweens.get(item.id);
  if (prev) {
    prev.cancelled = true;
    if (prev.raf) cancelAnimationFrame(prev.raf);
  }
  const state = { raf: 0, cancelled: false, current: fromVals.map(function (a) { return a.slice(); }) };
  S.chartTweens.set(item.id, state);
  const dur = 240;
  const startTime = (window.performance && performance.now) ? performance.now() : Date.now();
  const step = function (now) {
    if (state.cancelled) return;
    const t = U.clamp((now - startTime) / dur, 0, 1);
    const e = U.easeOutCubic(t);
    const cur = toVals.map(function (arr, si) {
      return arr.map(function (v, vi) {
        const a = fromVals[si] && fromVals[si][vi] !== undefined ? (Number(fromVals[si][vi]) || 0) : 0;
        const b = Number(v) || 0;
        return a + (b - a) * e;
      });
    });
    state.current = cur;
    setChartNodeValues(domNode, item, cur, 1);
    if (t < 1) {
      state.raf = requestAnimationFrame(step);
    } else {
      state.current = null;
      S.chartTweens.delete(item.id);
      setChartNodeValues(domNode, item, null, 1);
    }
  };
  state.raf = requestAnimationFrame(step);
}

function changeChartType(item, type) {
  if (!item || item.chartType === type) return;
  item.chartType = type;
  commitState();
  renderCanvas();
  renderInspector();
  renderThumbsDebounced();
}

function addChartRow() {
  const item = inspectorElement();
  if (!item || item.type !== 'chart') return;
  item.labels = item.labels || [];
  item.labels.push('Q' + (item.labels.length + 1));
  (item.series || []).forEach(function (s) { s.values = s.values || []; s.values.push(0); });
  commitState();
  renderCanvas();
  renderInspector();
  renderThumbsDebounced();
  showToast('已新增一行数据');
}

function removeChartRow() {
  const item = inspectorElement();
  if (!item || item.type !== 'chart') return;
  if ((item.labels || []).length <= 1) { showToast('至少保留一行数据', true); return; }
  item.labels.pop();
  (item.series || []).forEach(function (s) { if (s.values) s.values.pop(); });
  commitState();
  renderCanvas();
  renderInspector();
  renderThumbsDebounced();
  showToast('已删除最后一行数据');
}

function addChartSeries() {
  const item = inspectorElement();
  if (!item || item.type !== 'chart') return;
  item.series = item.series || [];
  if (item.series.length >= 4) { showToast('最多支持 4 个数据系列', true); return; }
  const palette = ['accent', 'accent2', 'accent3', 'ink'];
  const used = item.series.map(function (s) { return s.color; });
  const color = palette.find(function (c) { return used.indexOf(c) === -1; }) || palette[item.series.length % palette.length];
  const n = (item.labels || []).length || 4;
  const values = [];
  for (let i = 0; i < n; i++) values.push(30 + i * 12);
  item.series.push({ name: '系列 ' + String.fromCharCode(65 + item.series.length), color: color, values: values });
  commitState();
  renderCanvas();
  renderInspector();
  renderThumbsDebounced();
  showToast('已新增数据系列');
}

function removeChartSeries() {
  const item = inspectorElement();
  if (!item || item.type !== 'chart') return;
  if ((item.series || []).length <= 1) { showToast('至少保留一个数据系列', true); return; }
  item.series.pop();
  commitState();
  renderCanvas();
  renderInspector();
  renderThumbsDebounced();
  showToast('已删除最后一个数据系列');
}

/* ---------------- Actions ---------------- */
function handleElementAction(act) {
  const item = inspectorElement();
  if (act === 'dup-el') { duplicateSelection(); return; }
  if (act === 'del-el') { deleteSelection(); return; }
  if (act === 'layer-front' || act === 'layer-forward' || act === 'layer-backward' || act === 'layer-back') {
    changeLayer(act.replace('layer-', ''));
    return;
  }
  if (!item) return;
  if (act === 'add-row') addChartRow();
  else if (act === 'del-row') removeChartRow();
  else if (act === 'add-series') addChartSeries();
  else if (act === 'del-series') removeChartSeries();
}

/* ---------------- Control handlers ---------------- */
function handlePageInput(t, isChange) {
  const slide = currentSlide();
  if (!slide) return;
  const ds = t.dataset;
  if (ds.page === 'name') {
    slide.name = t.value;
    scheduleCommit();
    renderThumbsDebounced();
  } else if (ds.page === 'notes') {
    slide.notes = t.value;
    const cnt = document.querySelector('[data-page="notes-count"]');
    if (cnt) cnt.textContent = slide.notes.length + ' 字';
    scheduleCommit();
  } else if (ds.page === 'transition') {
    if (isChange) { slide.transition = t.value; commitState(); }
  } else if (ds.page === 'dur') {
    slide.transitionDuration = Number(t.value);
    const sv = document.querySelector('[data-page="dur-val"]');
    if (sv) sv.textContent = slide.transitionDuration + 'ms';
    if (isChange) flushPendingCommit();
    else scheduleCommit();
  }
}

function handleInspectorInput(t, isChange) {
  if (!t || !t.dataset) return;
  const ds = t.dataset;
  if (ds.page !== undefined) { handlePageInput(t, isChange); return; }
  const item = inspectorElement();
  if (!item) return;

  if (ds.colorCustom !== undefined) {
    if (isChange) return;
    applyProp(item, ds.colorCustom, t.value);
    return;
  }
  if (ds.prop !== undefined) {
    const prop = ds.prop;
    const kind = ds.kind || 'str';
    let val;
    if (kind === 'num') {
      val = ds.scale ? Number(t.value) * Number(ds.scale) : Number(t.value);
      if (!isFinite(val)) return;
    } else if (kind === 'bool') {
      val = !!t.checked;
    } else {
      val = t.value;
    }
    applyProp(item, prop, val);
    return;
  }
  if (ds.spark !== undefined) {
    const arr = String(t.value).split(/[,\s，]+/).map(Number).filter(function (v) { return isFinite(v); });
    item.spark = arr;
    refreshElementNode(item);
    if (typeof renderOverlay === 'function') renderOverlay();
    renderThumbsDebounced();
    scheduleCommit();
    return;
  }
  if (ds.chartCell !== undefined) {
    const parts = ds.chartCell.split(':');
    const si = Number(parts[0]), vi = Number(parts[1]);
    const raw = String(t.value).trim();
    const num = raw === '' || raw === '-' || raw === '.' ? 0 : Number(raw);
    if (!isFinite(num)) return;
    if (!item.series || !item.series[si]) return;
    const from = chartDataValues(item).map(function (a) { return a.slice(); });
    if (!Array.isArray(item.series[si].values)) item.series[si].values = [];
    item.series[si].values[vi] = num;
    tweenChartElement(item, from, chartDataValues(item));
    renderThumbsDebounced();
    if (isChange) flushPendingCommit();
    else scheduleCommit();
    return;
  }
  if (ds.chartLabel !== undefined) {
    const vi = Number(ds.chartLabel);
    item.labels = item.labels || [];
    item.labels[vi] = t.value;
    refreshElementNode(item);
    renderThumbsDebounced();
    if (isChange) flushPendingCommit();
    else scheduleCommit();
    return;
  }
  if (ds.seriesName !== undefined) {
    const si = Number(ds.seriesName);
    if (item.series && item.series[si]) item.series[si].name = t.value;
    refreshElementNode(item);
    renderThumbsDebounced();
    if (isChange) flushPendingCommit();
    else scheduleCommit();
    return;
  }
  if (ds.seriesColor !== undefined) {
    if (!isChange) return;
    const si = Number(ds.seriesColor);
    if (item.series && item.series[si]) item.series[si].color = t.value;
    refreshElementNode(item);
    renderThumbsDebounced();
    commitState();
  }
}

function bindInspectorDelegation() {
  const body = el('inspectorBody');
  if (!body || body.dataset.bound === '1') return;
  body.dataset.bound = '1';

  body.addEventListener('input', function (ev) {
    const t = ev.target;
    if (!t || !t.dataset) return;
    if (t.tagName === 'SELECT' || t.type === 'checkbox') return;
    handleInspectorInput(t, false);
  });

  body.addEventListener('change', function (ev) {
    const t = ev.target;
    if (!t || !t.dataset) return;
    if (t.tagName === 'SELECT' || t.type === 'checkbox') {
      handleInspectorInput(t, true);
      return;
    }
    if (t.type === 'color') return;
    flushPendingCommit();
  });

  body.addEventListener('click', function (ev) {
    const sw = ev.target.closest('button[data-color]');
    if (sw) {
      const item = inspectorElement();
      if (!item) return;
      applyProp(item, sw.dataset.color, sw.dataset.val);
      return;
    }
    const bgBtn = ev.target.closest('.seg[data-page="bg"] button[data-bg]');
    if (bgBtn) {
      const slide = currentSlide();
      if (!slide) return;
      slide.bg = bgBtn.dataset.bg;
      bgBtn.parentElement.querySelectorAll('button').forEach(function (b) { b.classList.toggle('active', b === bgBtn); });
      commitState();
      renderCanvas();
      renderThumbs();
      return;
    }
    const segBtn = ev.target.closest('.seg button[data-val]');
    if (segBtn) {
      const seg = segBtn.closest('.seg');
      if (seg && seg.dataset.seg) {
        const item = inspectorElement();
        if (!item) return;
        if (seg.dataset.seg === 'chartType') changeChartType(item, segBtn.dataset.val);
        else applyProp(item, seg.dataset.seg, segBtn.dataset.val);
      }
      return;
    }
    const actBtn = ev.target.closest('button[data-act]');
    if (actBtn) { handleElementAction(actBtn.dataset.act); return; }
    const pageAct = ev.target.closest('button[data-page-act]');
    if (pageAct) {
      if (pageAct.dataset.pageAct === 'dup') duplicateSlide();
      else if (pageAct.dataset.pageAct === 'del') deleteSlide();
    }
  });
}