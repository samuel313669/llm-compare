(function (root) {
  'use strict';

  const MS = (root.MiniSheet = root.MiniSheet || {});

  const SAMPLE_TITLE = '个人月度收支预算示范表';

  const COLS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

  const PALETTE = {
    bannerBg: '#107c41',
    bannerText: '#ffffff',
    tipBg: '#eaf6ef',
    tipText: '#1e5c3a',
    sectionBg: '#d8efe2',
    sectionText: '#134e2e',
    totalBg: '#edf7f1',
    totalText: '#0f5132',
    highlightBg: '#dcf0e4',
    highlightText: '#0b4a2b',
    rowEvenBg: '#ffffff',
    rowOddBg: '#f8fbf9',
    inputBg: '#fafcfa',
    inputText: '#1d4ed8',
    text: '#1f2937',
    mutedText: '#475569',
  };

  function cleanStyle(style) {
    const out = {};
    if (!style || typeof style !== 'object') return out;
    const keys = Object.keys(style);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (style[k] !== undefined && style[k] !== null && style[k] !== '') {
        out[k] = style[k];
      }
    }
    return out;
  }

  function setCell(cells, id, raw, style) {
    const rec = {};
    if (raw !== undefined && raw !== null && raw !== '') {
      rec.raw = String(raw);
    }
    const s = cleanStyle(style);
    if (Object.keys(s).length > 0) {
      rec.style = s;
    }
    if (rec.raw !== undefined || rec.style !== undefined) {
      cells[id] = rec;
    }
  }

  function fillRowBand(cells, rowNum, style, values) {
    for (let c = 0; c < COLS.length; c++) {
      const id = COLS[c] + rowNum;
      const cellSpec = values && values[c];
      if (cellSpec && typeof cellSpec === 'object' && !Array.isArray(cellSpec)) {
        const merged = Object.assign({}, style, cellSpec.style);
        setCell(cells, id, cellSpec.raw, merged);
      } else {
        setCell(cells, id, cellSpec, style);
      }
    }
  }

  function buildSampleState(options) {
    const opts = options || {};
    const rows = Number.isInteger(opts.rows) && opts.rows > 0 ? opts.rows : 50;
    const cols = Number.isInteger(opts.cols) && opts.cols > 0 ? opts.cols : 26;
    const cells = {};

    const colWidths = {
      '0': 176,
      '1': 124,
      '2': 124,
      '3': 120,
      '4': 102,
      '5': 116,
      '6': 196,
    };

    // Row 1: Title banner (A1:G1)
    fillRowBand(
      cells,
      1,
      { bg: PALETTE.bannerBg, color: PALETTE.bannerText, bold: true, align: 'left' },
      ['个人月度收支预算示范表 · 2026年12月']
    );

    // Row 2: Subtitle tip (A2:G2)
    fillRowBand(
      cells,
      2,
      { bg: PALETTE.tipBg, color: PALETTE.tipText, italic: true, align: 'left' },
      ['提示：直接修改 C 列「实际金额」，所有小计、执行率、预警与指标将自动级联重算！']
    );

    // Row 4: Income section header
    fillRowBand(
      cells,
      4,
      { bg: PALETTE.sectionBg, color: PALETTE.sectionText, bold: true, align: 'center' },
      [
        { raw: '一、月度收入明细', style: { align: 'left' } },
        '预算金额',
        '实际金额',
        '预算差额',
        '达成率',
        '收入状态',
        { raw: '备注说明', style: { align: 'left' } },
      ]
    );

    // Rows 5-8: Income items
    const incomeItems = [
      { label: '工资薪金', budget: 18000, actual: 18000, note: '税后固定薪资' },
      { label: '副业与咨询', budget: 3000, actual: 3800, note: '周末设计外包' },
      { label: '理财收益', budget: 800, actual: 650, note: '货币基金与定投' },
      { label: '其他补贴', budget: 500, actual: 500, note: '交通餐饮补贴' },
    ];

    for (let i = 0; i < incomeItems.length; i++) {
      const r = 5 + i;
      const item = incomeItems[i];
      const baseBg = i % 2 === 0 ? PALETTE.rowEvenBg : PALETTE.inputBg;
      fillRowBand(cells, r, { bg: baseBg, color: PALETTE.text }, [
        { raw: item.label, style: { align: 'left' } },
        { raw: item.budget, style: { align: 'right', format: 'currency' } },
        {
          raw: item.actual,
          style: { align: 'right', format: 'currency', color: PALETTE.inputText, bg: PALETTE.inputBg },
        },
        { raw: `=C${r}-B${r}`, style: { align: 'right', format: 'currency' } },
        { raw: `=IF(B${r}=0,0,ROUND(C${r}/B${r},4))`, style: { align: 'right', format: 'percent' } },
        { raw: `=IF(C${r}>=B${r},"已达标","未达标")`, style: { align: 'center', bold: true } },
        { raw: item.note, style: { align: 'left', color: PALETTE.mutedText } },
      ]);
    }

    // Row 9: Income subtotal
    fillRowBand(
      cells,
      9,
      { bg: PALETTE.totalBg, color: PALETTE.totalText, bold: true },
      [
        { raw: '收入合计', style: { align: 'left' } },
        { raw: '=SUM(B5:B8)', style: { align: 'right', format: 'currency' } },
        { raw: '=SUM(C5:C8)', style: { align: 'right', format: 'currency' } },
        { raw: '=C9-B9', style: { align: 'right', format: 'currency' } },
        { raw: '=IF(B9=0,0,ROUND(C9/B9,4))', style: { align: 'right', format: 'percent' } },
        { raw: '=IF(C9>=B9,"超预期","低于预算")', style: { align: 'center' } },
        { raw: '可修改上方收入测试', style: { align: 'left', italic: true, color: PALETTE.tipText } },
      ]
    );

    // Row 11: Expense section header
    fillRowBand(
      cells,
      11,
      { bg: PALETTE.sectionBg, color: PALETTE.sectionText, bold: true, align: 'center' },
      [
        { raw: '二、月度支出明细', style: { align: 'left' } },
        '预算金额',
        '实际金额',
        '结余/超支',
        '执行率',
        '支出预警',
        { raw: '备注说明', style: { align: 'left' } },
      ]
    );

    // Rows 12-18: Expense items
    const expenseItems = [
      { label: '房租与物业', budget: 4500, actual: 4500, note: '固定月付' },
      { label: '餐饮伙食', budget: 2800, actual: 3150, note: '含外卖与聚餐' },
      { label: '交通出行', budget: 600, actual: 520, note: '地铁公交与打车' },
      { label: '水电网话', budget: 450, actual: 410, note: '日常公用缴费' },
      { label: '学习提升', budget: 1000, actual: 880, note: '书籍与在线课程' },
      { label: '娱乐社交', budget: 1200, actual: 1450, note: '电影、咖啡与出游' },
      { label: '健康与备用', budget: 800, actual: 480, note: '体检、常备药等' },
    ];

    for (let i = 0; i < expenseItems.length; i++) {
      const r = 12 + i;
      const item = expenseItems[i];
      const baseBg = i % 2 === 0 ? PALETTE.rowEvenBg : PALETTE.inputBg;
      fillRowBand(cells, r, { bg: baseBg, color: PALETTE.text }, [
        { raw: item.label, style: { align: 'left' } },
        { raw: item.budget, style: { align: 'right', format: 'currency' } },
        {
          raw: item.actual,
          style: { align: 'right', format: 'currency', color: PALETTE.inputText, bg: PALETTE.inputBg },
        },
        { raw: `=B${r}-C${r}`, style: { align: 'right', format: 'currency' } },
        { raw: `=IF(B${r}=0,0,ROUND(C${r}/B${r},4))`, style: { align: 'right', format: 'percent' } },
        {
          raw: `=IF(C${r}>B${r},"超支",IF(C${r}=B${r},"持平","结余"))`,
          style: { align: 'center', bold: true },
        },
        { raw: item.note, style: { align: 'left', color: PALETTE.mutedText } },
      ]);
    }

    // Row 19: Expense subtotal
    fillRowBand(
      cells,
      19,
      { bg: PALETTE.totalBg, color: PALETTE.totalText, bold: true },
      [
        { raw: '支出合计', style: { align: 'left' } },
        { raw: '=SUM(B12:B18)', style: { align: 'right', format: 'currency' } },
        { raw: '=SUM(C12:C18)', style: { align: 'right', format: 'currency' } },
        { raw: '=B19-C19', style: { align: 'right', format: 'currency' } },
        { raw: '=IF(B19=0,0,ROUND(C19/B19,4))', style: { align: 'right', format: 'percent' } },
        { raw: '=IF(C19>B19,"总体超支","预算可控")', style: { align: 'center' } },
        { raw: '实时联动下方汇总', style: { align: 'left', italic: true, color: PALETTE.tipText } },
      ]
    );

    // Row 21: Summary section header
    fillRowBand(
      cells,
      21,
      { bg: PALETTE.sectionBg, color: PALETTE.sectionText, bold: true, align: 'center' },
      [
        { raw: '三、财务核心指标汇总', style: { align: 'left' } },
        '预算指标',
        '实际指标',
        '偏差/说明值',
        '储蓄率',
        '健康评级',
        { raw: '公式函数说明', style: { align: 'left' } },
      ]
    );

    // Row 22: Net balance highlight row
    fillRowBand(
      cells,
      22,
      { bg: PALETTE.highlightBg, color: PALETTE.highlightText, bold: true },
      [
        { raw: '本月净结余', style: { align: 'left' } },
        { raw: '=B9-B19', style: { align: 'right', format: 'currency' } },
        { raw: '=C9-C19', style: { align: 'right', format: 'currency' } },
        { raw: '=C22-B22', style: { align: 'right', format: 'currency' } },
        { raw: '=IF(C9=0,0,ROUND(C22/C9,4))', style: { align: 'right', format: 'percent' } },
        { raw: '=IF(C22>=0,IF(E22>=0.2,"健康达标","注意控费"),"预算赤字")', style: { align: 'center' } },
        { raw: '收入-支出 / 嵌套IF评级', style: { align: 'left', color: PALETTE.tipText } },
      ]
    );

    // Row 23: Average expense
    fillRowBand(
      cells,
      23,
      { bg: PALETTE.rowOddBg, color: PALETTE.text },
      [
        { raw: '单类平均支出', style: { align: 'left' } },
        { raw: '=ROUND(AVERAGE(B12:B18),2)', style: { align: 'right', format: 'currency' } },
        { raw: '=ROUND(AVERAGE(C12:C18),2)', style: { align: 'right', format: 'currency' } },
        { raw: '=C23-B23', style: { align: 'right', format: 'currency' } },
        { raw: '', style: { align: 'right' } },
        { raw: '', style: { align: 'center' } },
        { raw: 'AVERAGE + ROUND', style: { align: 'left', color: PALETTE.mutedText } },
      ]
    );

    // Row 24: Max expense
    fillRowBand(
      cells,
      24,
      { bg: PALETTE.rowEvenBg, color: PALETTE.text },
      [
        { raw: '最高单项支出', style: { align: 'left' } },
        { raw: '=MAX(B12:B18)', style: { align: 'right', format: 'currency' } },
        { raw: '=MAX(C12:C18)', style: { align: 'right', format: 'currency' } },
        { raw: '=C24-B24', style: { align: 'right', format: 'currency' } },
        { raw: '', style: { align: 'right' } },
        { raw: '', style: { align: 'center' } },
        { raw: 'MAX(支出区域)', style: { align: 'left', color: PALETTE.mutedText } },
      ]
    );

    // Row 25: Min expense
    fillRowBand(
      cells,
      25,
      { bg: PALETTE.rowOddBg, color: PALETTE.text },
      [
        { raw: '最低单项支出', style: { align: 'left' } },
        { raw: '=MIN(B12:B18)', style: { align: 'right', format: 'currency' } },
        { raw: '=MIN(C12:C18)', style: { align: 'right', format: 'currency' } },
        { raw: '=C25-B25', style: { align: 'right', format: 'currency' } },
        { raw: '', style: { align: 'right' } },
        { raw: '', style: { align: 'center' } },
        { raw: 'MIN(支出区域)', style: { align: 'left', color: PALETTE.mutedText } },
      ]
    );

    // Row 26: Valid expense count
    fillRowBand(
      cells,
      26,
      { bg: PALETTE.rowEvenBg, color: PALETTE.text },
      [
        { raw: '有效支出项数', style: { align: 'left' } },
        { raw: '=COUNT(B12:B18)', style: { align: 'right', format: 'general' } },
        { raw: '=COUNT(C12:C18)', style: { align: 'right', format: 'general' } },
        { raw: '=C26-B26', style: { align: 'right', format: 'general' } },
        { raw: '', style: { align: 'right' } },
        { raw: '', style: { align: 'center' } },
        { raw: 'COUNT(支出区域)', style: { align: 'left', color: PALETTE.mutedText } },
      ]
    );

    // Row 27: Annual projection
    fillRowBand(
      cells,
      27,
      { bg: PALETTE.totalBg, color: PALETTE.totalText, bold: true },
      [
        { raw: '年化预计结余', style: { align: 'left' } },
        { raw: '=ROUND(B22*12,2)', style: { align: 'right', format: 'currency' } },
        { raw: '=ROUND(C22*12,2)', style: { align: 'right', format: 'currency' } },
        { raw: '=C27-B27', style: { align: 'right', format: 'currency' } },
        { raw: '=IF(B27=0,0,ROUND(C27/B27,4))', style: { align: 'right', format: 'percent' } },
        { raw: '=IF(C27>=30000,"储蓄充裕","建议节流")', style: { align: 'center' } },
        { raw: '净结余×12 年化预测', style: { align: 'left', italic: true, color: PALETTE.tipText } },
      ]
    );

    return {
      version: 1,
      rows,
      cols,
      cells,
      colWidths,
    };
  }

  MS.sample = {
    SAMPLE_TITLE,
    buildSampleState,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = MS.sample;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
