/* ============================================================
   02 · Deck data model, element factories, 6-page sample deck
   ============================================================ */
'use strict';

function makeText(o) {
  return Object.assign({
    id: U.uid('text'), type: 'text', name: '文本',
    x: 120, y: 120, w: 520, h: 120, opacity: 1,
    magicId: '', tag: '', anim: 'fade-up', step: 0,
    text: '双击编辑文本', font: 'body', size: 28, weight: 600, color: 'ink',
    align: 'left', lineHeight: 1.4, letterSpacing: 0, bg: 'transparent', radius: 0,
    shadow: false, padding: 0
  }, o || {});
}

function makeKpi(o) {
  return Object.assign({
    id: U.uid('kpi'), type: 'kpi', name: 'KPI 卡片',
    x: 120, y: 120, w: 360, h: 240, opacity: 1,
    magicId: '', tag: '', anim: 'fade-up', step: 0,
    title: '核心指标', value: 128, decimals: 0, prefix: '', suffix: '',
    delta: '+12.0% YoY', trend: 'up', desc: '补充一句指标说明', spark: [],
    color: 'accent', bg: 'surface', radius: 20, shadow: true, valueSize: 72
  }, o || {});
}

function makeChart(o) {
  return Object.assign({
    id: U.uid('chart'), type: 'chart', name: '图表',
    x: 120, y: 120, w: 640, h: 400, opacity: 1,
    magicId: '', tag: '', anim: 'fade-up', step: 0,
    chartType: 'bar', title: '季度增长趋势', unit: '', showLegend: true, showValues: true, showGrid: true,
    labels: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [{ name: '系列 A', color: 'accent', values: [42, 68, 55, 90] }],
    centerText: '', centerSub: '合计',
    bg: 'surface', radius: 20, shadow: true
  }, o || {});
}

function makeCode(o) {
  return Object.assign({
    id: U.uid('code'), type: 'code', name: '代码块',
    x: 120, y: 140, w: 620, h: 320, opacity: 1,
    magicId: '', tag: '', anim: 'slide-left', step: 0,
    language: 'javascript', title: 'demo.js',
    code: 'function greet(name) {\n  const msg = `Hello, ${name}!`;\n  return msg.length > 0 ? msg : "Hi";\n}',
    showLineNumbers: true, fontSize: 15, radius: 18, shadow: true
  }, o || {});
}

function makeShape(o) {
  return Object.assign({
    id: U.uid('shape'), type: 'shape', name: '形状',
    x: 120, y: 120, w: 240, h: 140, opacity: 1,
    magicId: '', tag: '', anim: 'zoom', step: 0,
    shapeType: 'roundRect', fill: 'surface', stroke: 'line', strokeWidth: 1.5, radius: 18,
    shadow: false, progress: 68, ringWidth: 16, track: 'line',
    label: '', labelColor: 'ink', labelSize: 20, labelWeight: 600,
    dash: false, arrowHead: true
  }, o || {});
}

function makeSlide(o) {
  return Object.assign({
    id: U.uid('slide'), name: '未命名页面', bg: 'paper',
    transition: 'fade', transitionDuration: 700, notes: '', elements: []
  }, o || {});
}

function buildSampleDeck() {
  /* ---------------- Slide 1 · Cover ---------------- */
  const s1 = makeSlide({
    id: 's1', name: '封面 · 主题主视觉', bg: 'hero', transition: 'fade', transitionDuration: 800,
    notes: '开场（约 40 秒）：\n· 欢迎来到《2026 全球 AI 算力与能源趋势》发布现场。\n· 本次分享只回答一个问题：当算力扩张撞上电力约束，增长从哪里来？\n· 提示：按 → 或空格进入下一页；本页圆环将在翻页时上演 Magic Move 神奇移动。',
    elements: [
      makeShape({ id: 's1_bar', shapeType: 'roundRect', x: 64, y: 66, w: 46, h: 8, radius: 4, fill: 'accent', stroke: 'none', strokeWidth: 0, anim: 'fade-up', step: 0 }),
      makeText({ id: 's1_eyebrow', x: 124, y: 55, w: 700, h: 28, text: 'SLIDECRAFT RESEARCH · 2026 年度趋势报告', size: 15, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
      makeShape({ id: 's1_glow', shapeType: 'ellipse', x: 872, y: 122, w: 380, h: 380, fill: 'accent', stroke: 'none', strokeWidth: 0, opacity: 0.08, anim: 'none', step: 0 }),
      makeShape({
        id: 's1_ring', shapeType: 'ring', x: 902, y: 152, w: 316, h: 316,
        progress: 68, ringWidth: 22, fill: 'accent', track: 'line',
        label: '68%', sublabel: '推理负载占比', labelColor: 'ink', labelSize: 58,
        magicId: 'core-ring', anim: 'zoom', step: 0
      }),
      makeText({
        id: 's1_title', x: 64, y: 168, w: 820, h: 330,
        text: '2026\n全球 AI 算力\n与能源趋势', font: 'display', size: 104, weight: 800,
        lineHeight: 1.04, letterSpacing: -0.02, anim: 'fade-up', step: 0
      }),
      makeText({
        id: 's1_sub', x: 68, y: 528, w: 720, h: 78,
        text: '当算力扩张撞上电力约束，**效率**成为新一轮竞赛的胜负手。\n从芯片到电网，我们拆解 2026 年最确定的四条主线。',
        size: 21, weight: 450, color: 'muted', lineHeight: 1.62, anim: 'fade-up', step: 0
      }),
      makeShape({ id: 's1_chip1', shapeType: 'pill', x: 68, y: 632, w: 118, h: 38, fill: 'accent', stroke: 'none', strokeWidth: 0, label: '算力规模', labelColor: 'on-accent', labelSize: 14, labelWeight: 700, anim: 'zoom', step: 0 }),
      makeShape({ id: 's1_chip2', shapeType: 'pill', x: 194, y: 632, w: 118, h: 38, fill: 'surface', stroke: 'line', strokeWidth: 1.2, label: '电力需求', labelColor: 'ink', labelSize: 14, labelWeight: 600, anim: 'zoom', step: 0 }),
      makeShape({ id: 's1_chip3', shapeType: 'pill', x: 320, y: 632, w: 118, h: 38, fill: 'surface', stroke: 'line', strokeWidth: 1.2, label: '能效拐点', labelColor: 'ink', labelSize: 14, labelWeight: 600, anim: 'zoom', step: 0 }),
      makeText({
        id: 's1_meta', x: 876, y: 628, w: 340, h: 50, align: 'right',
        text: '数据周期 2024–2026 · 更新于 2026.12\nSlideCraft Studio · 数据可视化研究组',
        size: 13, weight: 500, color: 'muted', lineHeight: 1.7, anim: 'fade', step: 0
      })
    ]
  });

  /* ---------------- Slide 2 · 3-column KPI ---------------- */
  const kpiSpark1 = [980, 1640, 2620, 3690, 5120];
  const kpiSpark2 = [2100, 2880, 3740, 5080, 6480];
  const kpiSpark3 = [38, 55, 78, 104, 126];
  const s2 = makeSlide({
    id: 's2', name: '数据 · 三栏 KPI 突破', bg: 'paper', transition: 'magic', transitionDuration: 950,
    notes: '三组关键数字（约 90 秒，逐次按 → 展开）：\n· 5120 EFLOPS：全球 AI 算力总量，同比增长 38.6%，推理首次超过训练。\n· 6480 亿美元：数据中心资本开支，四大云厂商占 61%，液冷改造占 38%。\n· 126 TWh：AI 相关电力需求，约等于 3600 万户家庭全年用电。\n· 右上角 68% 圆环与第一张 KPI 卡，将在下一页翻页时飞入左栏。',
    elements: [
      makeText({ id: 's2_eyebrow', x: 64, y: 52, w: 700, h: 24, text: '01 · 市场脉搏 / MARKET PULSE', size: 13, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
      makeText({ id: 's2_title', x: 64, y: 80, w: 900, h: 66, text: '算力需求进入 Zetta 时代', font: 'display', size: 46, weight: 800, lineHeight: 1.15, letterSpacing: -0.015, anim: 'fade-up', step: 0 }),
      makeText({ id: 's2_sub', x: 64, y: 150, w: 820, h: 30, text: '推理算力首次超越训练算力，三组关键指标刻画 2026 年的算力扩张。', size: 16, weight: 450, color: 'muted', anim: 'fade-up', step: 0 }),
      makeShape({ id: 's2_bar', shapeType: 'roundRect', x: 64, y: 198, w: 64, h: 6, radius: 3, fill: 'accent', stroke: 'none', strokeWidth: 0, magicId: 'header-bar', anim: 'none', step: 0 }),
      makeShape({
        id: 's2_ring', shapeType: 'ring', x: 1056, y: 64, w: 160, h: 160,
        progress: 68, ringWidth: 13, fill: 'accent', track: 'line',
        label: '68%', sublabel: '推理负载占比', labelColor: 'ink', labelSize: 30,
        magicId: 'core-ring', anim: 'none', step: 0
      }),
      makeKpi({
        id: 's2_kpi1', x: 64, y: 250, w: 368, h: 336, magicId: 'kpi-compute', anim: 'fade-up', step: 1,
        title: '全球 AI 算力规模', value: 5120, suffix: ' EFLOPS', valueSize: 72,
        delta: '+38.6% YoY', trend: 'up', desc: '2026E 全球在运 AI 算力总量，推理算力占比升至 68%',
        spark: kpiSpark1, color: 'accent', bg: 'surface', radius: 20, shadow: true
      }),
      makeKpi({
        id: 's2_kpi2', x: 456, y: 250, w: 368, h: 336, anim: 'fade-up', step: 2,
        title: '数据中心资本开支', value: 6480, prefix: '$', suffix: 'B', valueSize: 68,
        delta: '+27.4% YoY', trend: 'up', desc: '超大规模云厂商合计占 61%，液冷改造占比 38%',
        spark: kpiSpark2, color: 'accent2', bg: 'surface', radius: 20, shadow: true
      }),
      makeKpi({
        id: 's2_kpi3', x: 848, y: 250, w: 368, h: 336, anim: 'fade-up', step: 3,
        title: 'AI 相关电力需求', value: 126, suffix: ' TWh', valueSize: 72,
        delta: '+44.2% YoY', trend: 'up', desc: '约等于 3,600 万户家庭全年用电，占全球新增用电 19%',
        spark: kpiSpark3, color: 'accent3', bg: 'surface', radius: 20, shadow: true
      }),
      makeText({ id: 's2_foot', x: 64, y: 622, w: 800, h: 24, text: '数据来源：SlideCraft Research 模型估算 · 2026E 为预测值', size: 12, weight: 500, color: 'muted', anim: 'fade', step: 0 }),
      makeShape({ id: 's2_pill', shapeType: 'pill', x: 1120, y: 48, w: 96, h: 30, fill: 'surface', stroke: 'line', strokeWidth: 1.2, fill: 'surface', label: '02 / 06', labelColor: 'muted', labelSize: 12, labelWeight: 700, tag: 'page-pill', anim: 'none', step: 0 })
    ]
  });

  /* ---------------- Slide 3 · Data charts (Magic Move target) ---------------- */
  const years = ['2022', '2023', '2024', '2025', '2026E'];
  const s3 = makeSlide({
    id: 's3', name: '数据 · 柱状折线环形对比', bg: 'paper', transition: 'magic', transitionDuration: 950,
    notes: '增长曲线被重新定价（约 120 秒，分 3 步展开）：\n· 左侧圆环与 5120 EFLOPS 卡片承接上一页 Magic Move，落位成为背景锚点。\n· 柱状图：总计算力五年增长 5.2 倍，推理算力斜率明显更陡。\n· 折线图：AI 电力需求同步升至 126 TWh，增速 44.2% 快于算力。\n· 环形图：推理负载占比 68%，训练 24%，微调 8%。\n· 关键判断：每 EFLOPS 边际电力成本下降 23%，但并网周期拉长至 38 个月。',
    elements: [
      makeText({ id: 's3_eyebrow', x: 64, y: 42, w: 700, h: 24, text: '02 · 增长曲线 / GROWTH CURVE', size: 13, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
      makeText({ id: 's3_title', x: 64, y: 68, w: 1000, h: 56, text: '算力扩张，正在被电力与效率重新定价', font: 'display', size: 38, weight: 800, lineHeight: 1.15, letterSpacing: -0.01, anim: 'fade-up', step: 0 }),
      makeText({ id: 's3_sub', x: 64, y: 126, w: 980, h: 26, text: '五年 5.2 倍算力增长背后，电力需求正以更陡的斜率逼近电网边界。', size: 15, weight: 450, color: 'muted', anim: 'fade-up', step: 0 }),
      makeShape({ id: 's3_bar', shapeType: 'roundRect', x: 64, y: 166, w: 120, h: 6, radius: 3, fill: 'accent', stroke: 'none', strokeWidth: 0, magicId: 'header-bar', anim: 'none', step: 0 }),
      makeShape({ id: 's3_pill', shapeType: 'pill', x: 1120, y: 44, w: 96, h: 30, fill: 'surface', stroke: 'line', strokeWidth: 1.2, label: '03 / 06', labelColor: 'muted', labelSize: 12, labelWeight: 700, tag: 'page-pill', anim: 'none', step: 0 }),

      makeShape({
        id: 's3_ring', shapeType: 'ring', x: 64, y: 204, w: 148, h: 148,
        progress: 68, ringWidth: 13, fill: 'accent2', track: 'line',
        label: '68%', sublabel: '推理负载占比', labelColor: 'ink', labelSize: 28,
        magicId: 'core-ring', anim: 'none', step: 0
      }),
      makeKpi({
        id: 's3_kpi1', x: 64, y: 364, w: 324, h: 150, magicId: 'kpi-compute', anim: 'none', step: 0,
        title: '全球 AI 算力规模', value: 5120, suffix: ' EFLOPS', valueSize: 46,
        delta: '+38.6%', trend: 'up', desc: '2026E · 推理占比 68%',
        spark: kpiSpark1, color: 'accent', bg: 'surface', radius: 18, shadow: true
      }),
      makeShape({ id: 's3_insight_bg', shapeType: 'roundRect', x: 64, y: 528, w: 324, h: 128, radius: 18, fill: 'surface', stroke: 'line', strokeWidth: 1.2, shadow: false, anim: 'fade-up', step: 3 }),
      makeText({ id: 's3_insight_k', x: 84, y: 544, w: 284, h: 22, text: '关键判断', size: 12.5, weight: 700, letterSpacing: 0.08, color: 'accent', anim: 'fade-up', step: 3 }),
      makeText({ id: 's3_insight_t', x: 84, y: 571, w: 284, h: 78, text: '每 EFLOPS 边际电力成本较 2024 年下降 ==23%==，并网周期却拉长至 38 个月。', size: 14.5, weight: 500, lineHeight: 1.58, anim: 'fade-up', step: 3 }),

      makeChart({
        id: 's3_bar_chart', x: 412, y: 204, w: 804, h: 248, chartType: 'bar',
        title: '全球 AI 算力规模（EFLOPS）', unit: 'EFLOPS', showLegend: true, showValues: true, showGrid: true,
        labels: years,
        series: [
          { name: '总算力', color: 'accent', values: [980, 1640, 2620, 3690, 5120] },
          { name: '推理算力', color: 'accent2', values: [310, 690, 1280, 2130, 3340] }
        ],
        bg: 'surface', radius: 18, shadow: true, anim: 'fade-up', step: 1
      }),
      makeChart({
        id: 's3_line_chart', x: 412, y: 466, w: 394, h: 190, chartType: 'line',
        title: 'AI 相关电力需求（TWh）', unit: 'TWh', showLegend: false, showValues: true, showGrid: true,
        labels: years,
        series: [{ name: 'AI 电力需求', color: 'accent3', values: [38, 55, 78, 104, 126] }],
        bg: 'surface', radius: 18, shadow: true, anim: 'fade-up', step: 2
      }),
      makeChart({
        id: 's3_donut_chart', x: 822, y: 466, w: 394, h: 190, chartType: 'donut',
        title: '推理负载结构', showLegend: true, showValues: false,
        labels: ['推理', '训练', '微调'],
        series: [{ name: '负载占比', color: 'accent', values: [68, 24, 8] }],
        centerText: '68%', centerSub: '推理占比',
        bg: 'surface', radius: 18, shadow: true, anim: 'fade-up', step: 2
      })
    ]
  });

  /* ---------------- Slide 4 · Architecture nodes ---------------- */
  const nodeY = 196, nodeH = 264;
  function archNode(x, idx, colorSet, title, desc, tag, step) {
    const badgeFill = ['accent', 'accent2', 'ink', 'accent'][idx];
    const badgeColor = ['on-accent', 'on-accent2', 'paper', 'on-accent'][idx];
    return [
      makeShape({ id: 's4_node' + idx + '_bg', shapeType: 'roundRect', x: x, y: nodeY, w: 250, h: nodeH, radius: 20, fill: 'surface', stroke: 'line', strokeWidth: 1.2, shadow: true, anim: 'zoom', step: step }),
      makeShape({ id: 's4_node' + idx + '_badge', shapeType: 'roundRect', x: x + 22, y: nodeY + 22, w: 46, h: 28, radius: 9, fill: badgeFill, stroke: 'none', strokeWidth: 0, label: '0' + (idx + 1), labelColor: badgeColor, labelSize: 13, labelWeight: 800, anim: 'zoom', step: step }),
      makeText({ id: 's4_node' + idx + '_title', x: x + 22, y: nodeY + 68, w: 208, h: 44, text: title, font: 'display', size: 24, weight: 800, lineHeight: 1.2, anim: 'fade-up', step: step }),
      makeText({ id: 's4_node' + idx + '_desc', x: x + 22, y: nodeY + 124, w: 208, h: 82, text: desc, size: 13.5, weight: 500, color: 'muted', lineHeight: 1.66, anim: 'fade-up', step: step }),
      makeText({ id: 's4_node' + idx + '_tag', x: x + 22, y: nodeY + 216, w: 208, h: 22, text: tag, size: 12, weight: 700, letterSpacing: 0.04, color: 'accent', anim: 'fade-up', step: step })
    ];
  }
  function archArrow(id, x, step) {
    return makeShape({ id: id, shapeType: 'line', x: x, y: nodeY + 120, w: 42, h: 24, stroke: 'accent', strokeWidth: 2.5, arrowHead: true, dash: false, anim: 'fade', step: step });
  }
  const s4 = makeSlide({
    id: 's4', name: '架构 · 四层协同节点', bg: 'paper', transition: 'magic', transitionDuration: 900,
    notes: '四层协同架构（约 2 分钟，逐节点按 → 展开）：\n· 芯片层：HBM4 与先进封装把单卡能效推到 2.3 TFLOPS/W。\n· 集群层：800G 光互联与双平面组网让万卡集群可用度达到 99.2%。\n· 数据中心层：132kW 机柜倒逼冷板式液冷普及，平均 PUE 降至 1.12。\n· 电网层：绿电直供 41%，但并网周期 38 个月——这是最硬的时间约束。\n· 结论：三重叠加把 PUE 压到 1.08，度电算力产出提升 2.4×。',
    elements: [
      makeText({ id: 's4_eyebrow', x: 64, y: 38, w: 700, h: 24, text: '03 · 基础设施 / INFRASTRUCTURE', size: 13, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
      makeText({ id: 's4_title', x: 64, y: 62, w: 1000, h: 52, text: '四层协同：从芯片到电网的算力底座', font: 'display', size: 38, weight: 800, lineHeight: 1.15, letterSpacing: -0.01, anim: 'fade-up', step: 0 }),
      makeText({ id: 's4_sub', x: 64, y: 120, w: 1000, h: 26, text: '单一环节的优化已触及天花板，系统级协同决定每瓦算力的最终上限。', size: 15, weight: 450, color: 'muted', anim: 'fade-up', step: 0 }),
      makeShape({ id: 's4_bar', shapeType: 'roundRect', x: 64, y: 158, w: 176, h: 6, radius: 3, fill: 'accent', stroke: 'none', strokeWidth: 0, magicId: 'header-bar', anim: 'none', step: 0 }),
      makeShape({ id: 's4_pill', shapeType: 'pill', x: 1120, y: 38, w: 96, h: 30, fill: 'surface', stroke: 'line', strokeWidth: 1.2, label: '04 / 06', labelColor: 'muted', labelSize: 12, labelWeight: 700, tag: 'page-pill', anim: 'none', step: 0 }),

      ...archNode(64, 0, null, '芯片与加速卡', 'HBM4 带宽提升 1.6×\n单卡能效比 2.3 TFLOPS/W\n国产算力占新增采购 31%', '训练 · 推理', 1),
      ...archNode(360, 1, null, '高速互联集群', 'NVLink / 以太双平面\n800G 光模块渗透率 74%\n集群可用度 99.2%', 'Scale-up · Scale-out', 2),
      ...archNode(656, 2, null, '液冷数据中心', '单机柜功率密度 132 kW\n冷板式液冷占比 38%\n平均 PUE 降至 1.12', '供电 · 散热', 3),
      ...archNode(952, 3, null, '电网与绿电', '绿电直供比例 41%\n并网周期 38 个月\n储能配置 4 小时起', '源网荷储', 4),
      archArrow('s4_arrow1', 316, 2),
      archArrow('s4_arrow2', 612, 3),
      archArrow('s4_arrow3', 908, 4),

      makeShape({ id: 's4_strip_bg', shapeType: 'roundRect', x: 64, y: 494, w: 1152, h: 98, radius: 18, fill: 'surface', stroke: 'line', strokeWidth: 1.2, shadow: false, anim: 'fade-up', step: 5 }),
      makeText({ id: 's4_strip_t', x: 92, y: 512, w: 1096, h: 62, text: '系统协同收益：==液冷 + 绿电直供 + 推理调度== 三重叠加，可使 PUE 降至 1.08，度电算力产出提升 **2.4×**。', size: 18, weight: 500, lineHeight: 1.55, anim: 'fade-up', step: 5 }),
      makeText({ id: 's4_foot', x: 64, y: 620, w: 800, h: 22, text: '参考架构 · SlideCraft 算力基础设施研究模型', size: 12, weight: 500, color: 'muted', anim: 'fade', step: 5 })
    ]
  });

  /* ---------------- Slide 5 · Code + performance ---------------- */
  const pyCode = [
    '# 功耗感知的批次调度：把请求装进功率预算',
    'def plan_batch(requests, power_budget_kw=480.0):',
    '    """在延迟约束下最大化每瓦吞吐。"""',
    '    plan, used_kw, saved_ms = [], 0.0, 0.0',
    '    for req in sorted(requests, key=lambda r: -r.score):',
    '        if req.slack_ms < 8:',
    '            continue',
    '        need = req.estimate_kw()   # 单步功耗预估',
    '        if used_kw + need > power_budget_kw:',
    '            continue               # 留给下一轮',
    '        plan.append(req)',
    '        used_kw += need',
    '        saved_ms += req.slack_ms',
    '    headroom = power_budget_kw - used_kw',
    '    return plan, headroom, saved_ms / max(len(plan), 1)'
  ].join('\n');
  const s5 = makeSlide({
    id: 's5', name: '工程 · 代码与性能对比', bg: 'paper', transition: 'push', transitionDuration: 650,
    notes: '工程实践（约 90 秒）：\n· 左侧是一段真实的功耗感知调度伪代码：先按收益排序，在 480kW 预算内贪心装箱。\n· 每瓦吞吐提升 2.4× 是整页的核心锚点，下一页它还会继续飞出去。\n· 峰值功耗下降 41%，P99 尾延迟同步下降 38%，说明能效与体验可以兼得。',
    elements: [
      makeText({ id: 's5_eyebrow', x: 64, y: 42, w: 700, h: 24, text: '04 · 工程实践 / ENGINEERING', size: 13, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
      makeText({ id: 's5_title', x: 64, y: 66, w: 1000, h: 54, text: '推理引擎优化：把每一瓦算力榨干', font: 'display', size: 38, weight: 800, lineHeight: 1.15, letterSpacing: -0.01, anim: 'fade-up', step: 0 }),
      makeText({ id: 's5_sub', x: 64, y: 122, w: 1000, h: 26, text: '面向功耗预算的批次调度器，在 SLA 约束内动态拼装 Decode 请求。', size: 15, weight: 450, color: 'muted', anim: 'fade-up', step: 0 }),
      makeShape({ id: 's5_bar', shapeType: 'roundRect', x: 64, y: 160, w: 176, h: 6, radius: 3, fill: 'accent', stroke: 'none', strokeWidth: 0, anim: 'fade-up', step: 0 }),
      makeShape({ id: 's5_pill', shapeType: 'pill', x: 1120, y: 42, w: 96, h: 30, fill: 'surface', stroke: 'line', strokeWidth: 1.2, label: '05 / 06', labelColor: 'muted', labelSize: 12, labelWeight: 700, anim: 'none', step: 0 }),

      makeCode({
        id: 's5_code', x: 64, y: 196, w: 682, h: 460, language: 'python', title: 'energy_aware_batch.py',
        code: pyCode, showLineNumbers: true, fontSize: 15, radius: 18, shadow: true, anim: 'slide-left', step: 0
      }),
      makeKpi({
        id: 's5_kpi1', x: 772, y: 196, w: 444, h: 158, magicId: 'perf-kpi', anim: 'fade-up', step: 1,
        title: '每瓦吞吐提升', value: 2.4, decimals: 1, suffix: '×', valueSize: 62,
        delta: '+140% vs 2024', trend: 'up', desc: 'SLA 内每千瓦时完成的 Token 数',
        spark: [1, 1.2, 1.5, 1.9, 2.4], color: 'accent', bg: 'surface', radius: 20, shadow: true
      }),
      makeKpi({
        id: 's5_kpi2', x: 772, y: 370, w: 444, h: 126, anim: 'fade-up', step: 2,
        title: '峰值功耗下降', value: 41, suffix: '%', valueSize: 48,
        delta: '−186 kW / 千卡集群', trend: 'down', desc: '同等 SLA 下对比 2024 年基线',
        spark: [], color: 'accent2', bg: 'surface', radius: 20, shadow: true
      }),
      makeKpi({
        id: 's5_kpi3', x: 772, y: 512, w: 444, h: 144, anim: 'fade-up', step: 3,
        title: 'P99 尾延迟', value: 1.9, decimals: 1, suffix: ' s', valueSize: 48,
        delta: '−38% YoY', trend: 'down', desc: '预算内调度带来的尾延迟收益',
        spark: [], color: 'accent3', bg: 'surface', radius: 20, shadow: true
      })
    ]
  });

  /* ---------------- Slide 6 · Strategic outlook ---------------- */
  function pillar(x, idx, year, title, desc, step) {
    return [
      makeShape({ id: 's6_p' + idx + '_bg', shapeType: 'roundRect', x: x, y: 506, w: 360, h: 128, radius: 18, fill: 'surface', stroke: 'line', strokeWidth: 1.2, shadow: true, anim: 'fade-up', step: step }),
      makeText({ id: 's6_p' + idx + '_y', x: x + 24, y: 520, w: 312, h: 22, text: year, size: 13, weight: 800, letterSpacing: 0.1, color: 'accent', anim: 'fade-up', step: step }),
      makeText({ id: 's6_p' + idx + '_t', x: x + 24, y: 544, w: 312, h: 32, text: title, font: 'display', size: 21, weight: 800, lineHeight: 1.25, anim: 'fade-up', step: step }),
      makeText({ id: 's6_p' + idx + '_d', x: x + 24, y: 582, w: 312, h: 42, text: desc, size: 12.5, weight: 500, color: 'muted', lineHeight: 1.5, anim: 'fade-up', step: step })
    ];
  }
  const s6 = makeSlide({
    id: 's6', name: '收尾 · 战略展望', bg: 'hero', transition: 'magic', transitionDuration: 950,
    notes: '战略展望（约 60 秒，逐卡展开）：\n· 2027：液冷渗透率突破 45%，100kW 以上机柜标配冷板式液冷。\n· 2028：绿电直供超过 60%，储能成为数据中心的标准配套。\n· 2030：稀疏化与存算一体推动每瓦算力再提升 5×。\n· 收束：算力增长的上限，将由能源效率重新定义。谢谢大家！',
    elements: [
      makeShape({ id: 's6_glow', shapeType: 'ellipse', x: 980, y: 48, w: 280, h: 280, fill: 'accent', stroke: 'none', strokeWidth: 0, opacity: 0.08, anim: 'none', step: 0 }),
      makeText({ id: 's6_eyebrow', x: 64, y: 48, w: 700, h: 24, text: '05 · 战略展望 / OUTLOOK 2030', size: 13, weight: 700, letterSpacing: 0.16, color: 'accent', anim: 'fade-up', step: 0 }),
      makeText({ id: 's6_title', x: 64, y: 104, w: 800, h: 240, text: '算力增长的上限，\n将由==能源效率==重新定义。', font: 'display', size: 72, weight: 800, lineHeight: 1.18, letterSpacing: -0.015, anim: 'fade-up', step: 0 }),
      makeText({ id: 's6_para', x: 66, y: 370, w: 680, h: 86, text: '未来五年，决定竞争力的不再是单一芯片的峰值算力，而是从模型架构、调度系统到电力基础设施的全链路的**每瓦产出**。', size: 18, weight: 450, color: 'muted', lineHeight: 1.7, anim: 'fade-up', step: 0 }),
      makeKpi({
        id: 's6_kpi', x: 892, y: 112, w: 324, h: 208, magicId: 'perf-kpi', anim: 'none', step: 0,
        title: '每瓦吞吐提升', value: 2.4, decimals: 1, suffix: '×', valueSize: 64,
        delta: '2024 → 2026', trend: 'flat', desc: '全链路优化的实测综合增益',
        spark: [1, 1.2, 1.5, 1.9, 2.4], color: 'accent', bg: 'surface', radius: 22, shadow: true
      }),
      ...pillar(64, 0, '2027', '液冷渗透率突破 45%', '冷板式液冷成为 100kW+ 机柜标配，平均 PUE 降至 1.12', 1),
      ...pillar(460, 1, '2028', '绿电直供成为标配', '头部集群绿电直供比例超过 60%，储能配置 4 小时起', 2),
      ...pillar(856, 2, '2030', '每瓦算力再提升 5×', '模型稀疏化与存算一体，推动端到端能效数量级跃迁', 3),
      makeText({ id: 's6_foot_l', x: 64, y: 668, w: 700, h: 22, text: 'SlideCraft Studio · 2026 全球 AI 算力与能源趋势', size: 12, weight: 500, color: 'muted', anim: 'fade', step: 0 }),
      makeText({ id: 's6_foot_r', x: 956, y: 664, w: 260, h: 26, text: 'THANK YOU', size: 13, weight: 800, letterSpacing: 0.22, color: 'accent', align: 'right', anim: 'fade', step: 0 })
    ]
  });

  return {
    meta: { title: '2026 全球 AI 算力与能源趋势', theme: 'swiss', version: 1, updatedAt: Date.now() },
    slides: [s1, s2, s3, s4, s5, s6]
  };
}