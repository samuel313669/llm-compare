/* ---------- Deterministic built-in datasets + CSV parser/builder ---------- */
function dateSpan(start, end) {
  const out = [];
  let cur = start, guard = 0;
  while (cur <= end && guard++ < 5000) { out.push(cur); cur = addDays(cur, 1); }
  return out;
}
function metricField(key, label, format, extra = {}) {
  return Object.assign({ key, label, type: 'measure', additive: true, format }, extra);
}
function dimensionField(key, label, extra = {}) {
  return Object.assign({ key, label, type: 'dimension' }, extra);
}

/* ========== 1. Global e-commerce retail ========== */
function generateEcommerce() {
  const EC_REGIONS = {
    '北美': { w: 0.29, vol: 1.05, aov: 1.16, margin: 0.012, ret: 0.012, growth: 1.10, countries: ['美国', '加拿大', '墨西哥北部'] },
    '欧洲': { w: 0.24, vol: 0.96, aov: 1.10, margin: 0.008, ret: 0.018, growth: 1.08, countries: ['德国', '英国', '法国', '西班牙'] },
    '亚太': { w: 0.27, vol: 1.12, aov: 0.90, margin: -0.004, ret: -0.006, growth: 1.22, countries: ['中国', '日本', '新加坡', '韩国'] },
    '拉美': { w: 0.10, vol: 0.82, aov: 0.86, margin: -0.015, ret: 0.010, growth: 1.48, countries: ['巴西', '墨西哥', '智利'] },
    '中东': { w: 0.10, vol: 0.72, aov: 1.30, margin: 0.020, ret: 0.006, growth: 1.34, countries: ['阿联酋', '沙特阿拉伯'] }
  };
  const EC_CHANNELS = {
    '独立站': { w: 0.29, vol: 0.92, aov: 1.08, margin: 0.030, ret: -0.020 },
    '平台电商': { w: 0.39, vol: 1.22, aov: 0.94, margin: -0.025, ret: 0.025 },
    '社媒电商': { w: 0.22, vol: 0.78, aov: 0.88, margin: -0.005, ret: 0.040 },
    '线下快闪': { w: 0.10, vol: 0.50, aov: 1.16, margin: 0.020, ret: -0.035 }
  };
  const EC_CATEGORIES = {
    '消费电子': { w: 0.25, demand: 1.14, aov: 188, margin: 0.24, ret: 0.045 },
    '家居生活': { w: 0.21, demand: 1.02, aov: 98, margin: 0.34, ret: 0.035 },
    '美妆个护': { w: 0.20, demand: 1.18, aov: 64, margin: 0.47, ret: 0.055 },
    '运动户外': { w: 0.18, demand: 0.92, aov: 124, margin: 0.38, ret: 0.030 },
    '时尚服饰': { w: 0.16, demand: 1.05, aov: 82, margin: 0.42, ret: 0.075 }
  };
  const monthly = [0.90, 0.84, 0.93, 0.97, 1.00, 1.07, 0.96, 0.94, 1.02, 1.10, 1.32, 1.16];
  const weekday = [1.02, 0.96, 0.97, 0.98, 1.04, 1.14, 1.18]; // Mon..Sun
  const regionNames = Object.keys(EC_REGIONS), regionW = regionNames.map((n) => EC_REGIONS[n].w);
  const channelNames = Object.keys(EC_CHANNELS), channelW = channelNames.map((n) => EC_CHANNELS[n].w);
  const categoryNames = Object.keys(EC_CATEGORIES), categoryW = categoryNames.map((n) => EC_CATEGORIES[n].w);
  const funnelStages = ['商品曝光', '商详访问', '加入购物车', '提交订单', '支付成交', '复购留存'];
  const dropWeights = [0.05, 0.12, 0.25, 0.22, 0.15, 0.21];
  const rows = [];
  let seq = 0;
  for (const date of dateSpan('2024-01-01', '2025-12-31')) {
    const [year, month, day] = date.split('-').map(Number);
    const dow = weekdayIndex(date);
    const md = `${month}-${day}`;
    let event = 1;
    if (md === '1-1') event = 1.18;
    if (md === '2-14') event = 1.10;
    if (md === '6-18') event = 2.05;
    if (md === '11-11') event = 3.55;
    if (date === '2024-11-29' || date === '2025-11-28') event = 2.90;
    if (md === '12-12') event = 1.85;
    if (md === '12-24') event = 1.32;
    const yearFactor = year === 2024
      ? (month <= 6 ? 0.82 : 0.94)
      : 1.12 + (month - 1) / 11 * 0.12;
    const monthFactor = monthly[month - 1] * (1 + 0.035 * Math.cos((day - 15) / 30 * Math.PI * 2));
    const dateFactor = monthFactor * weekday[dow] * event * yearFactor;
    for (let k = 0; k < 3; k++) {
      const rng = rngFor(`ec|${date}|${k}`);
      const region = pickWeighted(rng, regionNames, regionW);
      const rc = EC_REGIONS[region];
      const country = rc.countries[Math.floor(rng() * rc.countries.length)];
      const channel = pickWeighted(rng, channelNames, channelW);
      const cc = EC_CHANNELS[channel];
      const category = pickWeighted(rng, categoryNames, categoryW);
      const gc = EC_CATEGORIES[category];
      const regionGrowth = year === 2025 ? 1 + (rc.growth - 1) * (0.35 + 0.65 * (month - 1) / 11) : 1;
      const orders = Math.max(4, Math.round(118 * dateFactor * regionGrowth * rc.vol * gc.demand * cc.vol * (0.72 + rng() * 0.68)));
      const aov = round(gc.aov * cc.aov * rc.aov * (0.90 + rng() * 0.22) * (year === 2025 ? 1.025 : 1), 2);
      const revenue = round(orders * aov, 2);
      const margin = clamp(gc.margin + cc.margin + rc.margin + (year === 2025 ? -0.004 : 0) + (rng() - 0.5) * 0.045, 0.12, 0.64);
      const grossProfit = round(revenue * margin, 2);
      const returnRate = clamp(gc.ret + cc.ret + rc.ret + (rng() - 0.5) * 0.025, 0.012, 0.22);
      const returnFlag = rng() < returnRate ? 1 : 0;
      rows.push({
        id: `EC-${String(++seq).padStart(5, '0')}`,
        date, region, country, channel, category,
        aov, orders, revenue, grossProfit, returnFlag,
        dropStage: pickWeighted(rng, funnelStages, dropWeights)
      });
    }
  }
  const fields = [
    { key: 'date', label: '日期', type: 'date', format: 'date' },
    dimensionField('region', '大区'),
    dimensionField('country', '国家'),
    dimensionField('channel', '渠道'),
    dimensionField('category', '商品类目'),
    metricField('aov', '客单价', 'currency', { additive: false, currency: 'USD' }),
    metricField('orders', '订单数', 'int', { currency: 'USD' }),
    metricField('revenue', '营收', 'currency', { currency: 'USD' }),
    metricField('grossProfit', '毛利', 'currency', { currency: 'USD' }),
    { key: 'returnFlag', label: '退货标记', type: 'measure', additive: false, format: 'int' },
    dimensionField('dropStage', '主要流失阶段', { hidden: true })
  ];
  return {
    id: 'ecommerce', name: '全球电商零售分析', shortName: '全球电商',
    subtitle: 'Global Commerce Performance', eyebrow: 'GLOBAL COMMERCE · FY2025',
    description: '覆盖 5 大区、4 类渠道与 5 大品类的两年期订单明细，内置 618、黑五与双十一大促尖峰。',
    source: 'preset', rows, fields, timeField: 'date', currency: 'USD', frequency: 'day',
    defaultGranularity: 'day', primaryMetric: 'revenue', secondaryMetric: 'orders', profitField: 'grossProfit',
    metricCatalog: ['revenue', 'orders', 'grossProfit'],
    rankDim: 'category', groupDim: 'channel', donutDim: 'channel', insightDim: 'region',
    funnelBase: 'orders', funnelStages,
    bubble: { xDim: 'region', yDim: 'category', metric: 'revenue', sizeMetric: 'orders', yMode: 'ratio', yField: 'grossProfit', yDenom: 'revenue', yScale: 100, yLabel: '毛利率', yFormat: 'percent' },
    heatmap: { mode: 'calendar', rowDim: 'region', bucket: 'day', rowLabel: '大区' },
    pivot: { rowDim: 'region', colDim: 'category', metric: 'revenue' },
    kpis: [
      { id: 'revenue', label: '总营收', hint: '筛选范围内成交金额', agg: 'sum', field: 'revenue', format: 'currency', currency: 'USD', compare: 'yoy', icon: 'wallet' },
      { id: 'orders', label: '订单总量', hint: '成交订单数', agg: 'sum', field: 'orders', format: 'int', compare: 'mom', icon: 'bag' },
      { id: 'margin', label: '综合毛利率', hint: '毛利 ÷ 营收', agg: 'ratio', field: 'grossProfit', denomField: 'revenue', scale: 100, format: 'percent', compare: 'yoy', icon: 'percent' },
      { id: 'return', label: '退货率', hint: '退货订单 ÷ 全部订单', agg: 'weightedRatio', field: 'returnFlag', weightField: 'orders', scale: 100, format: 'percent', compare: 'mom', inverse: true, icon: 'return' }
    ]
  };
}

/* ========== 2. AI SaaS growth & retention ========== */
function generateSaaS() {
  const SAAS_SEGMENTS = {
    '初创团队': { w: 0.22, base: 253000, churn: 0.075, nps: 42, growth: 1.26, plans: { '基础版': 0.55, '专业版': 0.40, '企业版': 0.05, '定制版': 0 } },
    '成长企业': { w: 0.30, base: 345000, churn: 0.045, nps: 50, growth: 1.38, plans: { '基础版': 0.22, '专业版': 0.52, '企业版': 0.24, '定制版': 0.02 } },
    '中大型企业': { w: 0.28, base: 322000, churn: 0.028, nps: 57, growth: 1.44, plans: { '基础版': 0.05, '专业版': 0.24, '企业版': 0.51, '定制版': 0.20 } },
    '集团客户': { w: 0.20, base: 230000, churn: 0.018, nps: 63, growth: 1.50, plans: { '基础版': 0, '专业版': 0.04, '企业版': 0.37, '定制版': 0.59 } }
  };
  const SAAS_SOURCES = {
    '内容营销': { w: 0.27, cost: 1.00, churnAdj: 0.90, npsAdj: 4, newAdj: 1.10 },
    '付费投放': { w: 0.26, cost: 0.90, churnAdj: 1.25, npsAdj: -7, newAdj: 1.35 },
    '渠道伙伴': { w: 0.20, cost: 1.05, churnAdj: 0.95, npsAdj: 2, newAdj: 1.00 },
    '产品驱动': { w: 0.17, cost: 0.85, churnAdj: 0.72, npsAdj: 10, newAdj: 1.20 },
    '销售外拓': { w: 0.10, cost: 1.15, churnAdj: 0.85, npsAdj: 1, newAdj: 0.80 }
  };
  const SAAS_PLANS = {
    '基础版': { price: 0.32, seatPrice: 15 },
    '专业版': { price: 0.68, seatPrice: 26 },
    '企业版': { price: 1.35, seatPrice: 39 },
    '定制版': { price: 2.60, seatPrice: 56 }
  };
  const funnelStages = ['线索访问', '试用注册', '团队激活', '付费转化', '席位扩容', '续约推荐'];
  const dropWeights = [0.04, 0.14, 0.23, 0.21, 0.17, 0.21];
  const rows = [];
  let seq = 0;
  for (let y = 2024; y <= 2025; y++) {
    for (let m = 0; m < 12; m++) {
      const date = `${y}-${pad2(m + 1)}-01`;
      const yearBase = y === 2024 ? 0.70 + 0.30 * (m / 11) : 1.04 + 0.55 * (m / 11);
      const season = m === 0 ? 0.955 : m === 5 ? 1.018 : m === 11 ? 1.055 : 1;
      const churnSpike = (y === 2025 && m === 2);
      for (const segment of Object.keys(SAAS_SEGMENTS)) {
        const sc = SAAS_SEGMENTS[segment];
        const planEntries = Object.entries(sc.plans).filter(([, w]) => w > 0);
        const planTotal = sum(planEntries, ([, w]) => w);
        const segBoost = y === 2025
          ? 1 + (sc.growth - 1) * (0.42 + 0.58 * (m / 11))
          : 1 + (sc.growth - 1) * 0.28 * (m / 11);
        const spikeFactor = !churnSpike ? 1
          : segment === '初创团队' ? 0.64
            : segment === '成长企业' ? 0.70
              : segment === '中大型企业' ? 0.92 : 1;
        for (const source of Object.keys(SAAS_SOURCES)) {
          const oc = SAAS_SOURCES[source];
          for (const [plan, planW] of planEntries) {
            const rng = rngFor(`saas|${date}|${segment}|${source}|${plan}`);
            const share = planW / planTotal;
            const mrr = Math.max(200, Math.round(sc.base * share * oc.w * yearBase * segBoost * season * spikeFactor * (0.86 + rng() * 0.28)));
            const newBase = (sc.base / 100000) * 58 * share * oc.w * oc.newAdj * (0.72 + rng() * 0.56)
              * (y === 2025 ? 1.12 + 0.26 * (m / 11) : 0.80 + 0.20 * (m / 11))
              * (churnSpike ? 0.82 : 1) * (m === 0 ? 0.88 : 1);
            const newCustomers = Math.max(1, Math.round(newBase));
            const churnRate = sc.churn * 2.15 * oc.churnAdj * (churnSpike ? 1.95 : 1) * (0.72 + rng() * 0.58);
            const churnedCustomers = Math.max(0, Math.round(newCustomers * churnRate));
            const pc = SAAS_PLANS[plan];
            const activeSeats = Math.max(1, Math.round(mrr / pc.seatPrice));
            const nps = clamp(sc.nps + oc.npsAdj + (y === 2025 ? 3 + m * 0.35 : -2 + m * 0.25) + (rng() - 0.5) * 10, 8, 84);
            rows.push({
              id: `SA-${String(++seq).padStart(5, '0')}`,
              date, segment, source, plan,
              mrr, newCustomers, churnedCustomers, activeSeats,
              nps: round(nps, 1),
              dropStage: pickWeighted(rng, funnelStages, dropWeights)
            });
          }
        }
      }
    }
  }
  const fields = [
    { key: 'date', label: '月份', type: 'date', format: 'date' },
    dimensionField('segment', '企业规模层级'),
    dimensionField('source', '获客来源'),
    dimensionField('plan', '套餐'),
    metricField('mrr', 'MRR', 'currency', { currency: 'USD' }),
    metricField('newCustomers', '新增客户', 'int'),
    metricField('churnedCustomers', '流失客户', 'int'),
    metricField('activeSeats', '活跃席位', 'int'),
    metricField('nps', 'NPS', 'nps', { additive: false }),
    dimensionField('dropStage', '主要流失阶段', { hidden: true })
  ];
  return {
    id: 'saas', name: 'AI SaaS 增长与留存', shortName: 'AI SaaS',
    subtitle: 'Recurring Revenue & Retention', eyebrow: 'AI SAAS · FY2025',
    description: '24 个月、4 类企业层级与 4 档套餐的订阅明细，呈现 2025 Q1 中小客户流失冲击与产品驱动增长。',
    source: 'preset', rows, fields, timeField: 'date', currency: 'USD', frequency: 'month',
    defaultGranularity: 'month', primaryMetric: 'mrr', secondaryMetric: 'activeSeats',
    metricCatalog: ['mrr', 'newCustomers', 'activeSeats'],
    rankDim: 'source', groupDim: 'plan', donutDim: 'plan', insightDim: 'segment',
    funnelBase: 'newCustomers', funnelStages,
    bubble: { xDim: 'segment', yDim: 'source', metric: 'mrr', sizeMetric: 'activeSeats', yMode: 'weightedAvg', yField: 'nps', yWeight: 'activeSeats', yLabel: '加权 NPS', yFormat: 'nps' },
    heatmap: { mode: 'matrix', rowDim: 'segment', bucket: 'month', rowLabel: '客户层级' },
    pivot: { rowDim: 'segment', colDim: 'plan', metric: 'mrr' },
    kpis: [
      { id: 'mrr', label: 'MRR（期内）', hint: '月度经常性收入合计', agg: 'sum', field: 'mrr', format: 'currency', currency: 'USD', compare: 'mom', icon: 'wallet' },
      { id: 'netNew', label: '净新增客户', hint: '新增客户 − 流失客户', agg: 'diffSum', field: 'newCustomers', otherField: 'churnedCustomers', format: 'int', compare: 'mom', icon: 'users' },
      { id: 'seats', label: '活跃席位', hint: '已激活的付费席位', agg: 'sum', field: 'activeSeats', format: 'int', compare: 'yoy', icon: 'seat' },
      { id: 'nps', label: '加权 NPS', hint: '按活跃席位加权', agg: 'weightedAvg', field: 'nps', weightField: 'activeSeats', format: 'nps', compare: 'yoy', icon: 'gauge' }
    ]
  };
}

/* ========== 3. Global EV deliveries ========== */
function generateAuto() {
  const AUTO_MARKETS = {
    '中国': { w: 0.41, baseQ: 58000, priceAdj: 0.96, profitAdj: 1.06, lead: 18, growth: 1.26, mix: { '纯电 BEV': 0.58, '插混 PHEV': 0.24, '增程 EREV': 0.18 } },
    '欧洲': { w: 0.20, baseQ: 29000, priceAdj: 1.18, profitAdj: 0.94, lead: 46, growth: 1.16, mix: { '纯电 BEV': 0.72, '插混 PHEV': 0.20, '增程 EREV': 0.08 } },
    '东南亚': { w: 0.11, baseQ: 13000, priceAdj: 0.92, profitAdj: 1.00, lead: 33, growth: 1.42, mix: { '纯电 BEV': 0.66, '插混 PHEV': 0.26, '增程 EREV': 0.08 } },
    '中东非': { w: 0.08, baseQ: 9000, priceAdj: 1.07, profitAdj: 1.03, lead: 41, growth: 1.50, mix: { '纯电 BEV': 0.58, '插混 PHEV': 0.28, '增程 EREV': 0.14 } },
    '北美': { w: 0.10, baseQ: 14000, priceAdj: 1.12, profitAdj: 0.88, lead: 49, growth: 1.18, mix: { '纯电 BEV': 0.78, '插混 PHEV': 0.18, '增程 EREV': 0.04 } },
    '拉美': { w: 0.10, baseQ: 11500, priceAdj: 0.94, profitAdj: 0.96, lead: 44, growth: 1.55, mix: { '纯电 BEV': 0.62, '插混 PHEV': 0.28, '增程 EREV': 0.10 } }
  };
  const AUTO_MODELS = {
    '星澜 S3': { share: 0.27, price: 198000, margin: 0.085, leadAdj: 0.88 },
    '星澜 S5': { share: 0.23, price: 249800, margin: 0.125, leadAdj: 0.95 },
    '云境 X5': { share: 0.23, price: 279800, margin: 0.155, leadAdj: 1.00 },
    '云境 X7': { share: 0.16, price: 358000, margin: 0.195, leadAdj: 1.08 },
    '领航 M9': { share: 0.11, price: 488000, margin: 0.225, leadAdj: 1.24 }
  };
  const AUTO_POWERTRAINS = {
    '纯电 BEV': { priceAdj: 1.00, profitAdj: 0.94, leadAdj: 1.04 },
    '插混 PHEV': { priceAdj: 0.94, profitAdj: 1.06, leadAdj: 0.92 },
    '增程 EREV': { priceAdj: 0.98, profitAdj: 1.08, leadAdj: 0.96 }
  };
  const funnelStages = ['线索留资', '预约试驾', '大定锁单', '排产交付', '上牌激活', '复购推荐'];
  const dropWeights = [0.05, 0.14, 0.26, 0.21, 0.15, 0.19];
  const rows = [];
  let seq = 0;
  const quarters = [];
  for (let y = 2024; y <= 2025; y++) for (let q = 0; q < 4; q++) quarters.push({ y, q, date: `${y}-${pad2(q * 3 + 1)}-01` });
  const qSeason = [0.86, 0.99, 1.03, 1.12];
  for (const { y, q, date } of quarters) {
    const qIndex = (y - 2024) * 4 + q;
    for (const market of Object.keys(AUTO_MARKETS)) {
      const mc = AUTO_MARKETS[market];
      const yearFactor = y === 2024
        ? 0.82 + q * 0.05
        : (1.00 + q * 0.055) * (1 + (mc.growth - 1) * 0.75);
      const marketQuarter = mc.baseQ * yearFactor * qSeason[q];
      for (const model of Object.keys(AUTO_MODELS)) {
        const md = AUTO_MODELS[model];
        const ramp = model === '领航 M9'
          ? (qIndex === 0 ? 0.32 : qIndex === 1 ? 0.56 : qIndex === 2 ? 0.82 : 1)
          : model === '云境 X7' && qIndex === 0 ? 0.62 : 1;
        for (const powertrain of Object.keys(AUTO_POWERTRAINS)) {
          const pc = AUTO_POWERTRAINS[powertrain];
          const rng = rngFor(`auto|${date}|${market}|${model}|${powertrain}`);
          const mix = mc.mix[powertrain];
          const deliveries = Math.max(8, Math.round(marketQuarter * md.share * mix * ramp * (0.88 + rng() * 0.24)));
          const promo = (y === 2025 && q === 1) ? -0.045 : q === 3 ? -0.022 : -0.008;
          const avgPrice = Math.round(md.price * mc.priceAdj * pc.priceAdj * (1 + promo) * (0.965 + rng() * 0.07) / 100) * 100;
          const efficiency = 0.96 + 0.024 * qIndex;
          const priceWar = (y === 2025 && q === 1 && (model === '星澜 S3' || model === '星澜 S5')) ? 0.84 : 1;
          const unitProfit = Math.max(1200, Math.round(avgPrice * md.margin * pc.profitAdj * mc.profitAdj * efficiency * priceWar * (0.94 + rng() * 0.12) / 100) * 100);
          const revenue = deliveries * avgPrice;
          const grossProfit = deliveries * unitProfit;
          const backlog = q === 3 ? 4 : 0;
          const leadDays = round(clamp(mc.lead * md.leadAdj * pc.leadAdj - qIndex * 1.5 + backlog + (rng() - 0.5) * 6, 10, 95), 1);
          rows.push({
            id: `EV-${String(++seq).padStart(5, '0')}`,
            date, market, model, powertrain,
            deliveries, avgPrice, unitProfit, revenue, grossProfit, leadDays,
            dropStage: pickWeighted(rng, funnelStages, dropWeights)
          });
        }
      }
    }
  }
  const fields = [
    { key: 'date', label: '季度', type: 'date', format: 'date' },
    dimensionField('market', '区域市场'),
    dimensionField('model', '车型'),
    dimensionField('powertrain', '动力类型'),
    metricField('deliveries', '交付量', 'int'),
    metricField('avgPrice', '均价', 'currency', { additive: false, currency: 'CNY' }),
    metricField('unitProfit', '单车毛利', 'currency', { additive: false, currency: 'CNY' }),
    metricField('revenue', '营收', 'currency', { currency: 'CNY' }),
    metricField('grossProfit', '毛利', 'currency', { currency: 'CNY' }),
    metricField('leadDays', '交付周期', 'days', { additive: false }),
    dimensionField('dropStage', '主要流失阶段', { hidden: true })
  ];
  return {
    id: 'auto', name: '新能源车企全球销量', shortName: '新能源车企',
    subtitle: 'Global EV Deliveries & Margin', eyebrow: 'NEW ENERGY VEHICLE · FY2025',
    description: '8 个季度、6 大区域市场与 5 款车型的交付矩阵，体现 Q4 冲量、海外高增长与 2025 Q2 价格战对单车毛利的挤压。',
    source: 'preset', rows, fields, timeField: 'date', currency: 'CNY', frequency: 'quarter',
    defaultGranularity: 'quarter', primaryMetric: 'deliveries', secondaryMetric: 'revenue', profitField: 'grossProfit',
    metricCatalog: ['deliveries', 'revenue', 'grossProfit'],
    rankDim: 'model', groupDim: 'powertrain', donutDim: 'powertrain', insightDim: 'market',
    funnelBase: 'deliveries', funnelStages,
    bubble: { xDim: 'market', yDim: 'model', metric: 'revenue', sizeMetric: 'deliveries', yMode: 'perUnit', yField: 'grossProfit', yDenom: 'deliveries', yScale: 1, yLabel: '单车毛利', yFormat: 'currency', yCurrency: 'CNY' },
    heatmap: { mode: 'matrix', rowDim: 'market', bucket: 'quarter', rowLabel: '区域市场' },
    pivot: { rowDim: 'market', colDim: 'model', metric: 'deliveries' },
    kpis: [
      { id: 'deliveries', label: '全球交付量', hint: '筛选范围内交付台数', agg: 'sum', field: 'deliveries', format: 'int', compare: 'mom', icon: 'truck' },
      { id: 'revenue', label: '总营收', hint: '交付量 × 均价', agg: 'sum', field: 'revenue', format: 'currency', currency: 'CNY', compare: 'yoy', icon: 'wallet' },
      { id: 'unitProfit', label: '单车毛利', hint: '毛利 ÷ 交付量', agg: 'perUnit', field: 'grossProfit', denomField: 'deliveries', format: 'currency', currency: 'CNY', compare: 'yoy', icon: 'percent' },
      { id: 'leadDays', label: '平均交付周期', hint: '按交付量加权', agg: 'weightedAvg', field: 'leadDays', weightField: 'deliveries', format: 'days', compare: 'mom', inverse: true, icon: 'calendar' }
    ]
  };
}

function buildPresetDatasets() {
  return {
    ecommerce: generateEcommerce(),
    saas: generateSaaS(),
    auto: generateAuto()
  };
}

/* ========== CSV parsing & automatic schema inference ========== */
function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/)[0] || '';
  const cands = [',', ';', '\t'];
  let best = ',', bestCount = -1;
  for (const d of cands) {
    let count = 0, inQ = false;
    for (let i = 0; i < firstLine.length; i++) {
      const ch = firstLine[i];
      if (ch === '"') inQ = !inQ;
      else if (!inQ && ch === d) count++;
    }
    if (count > bestCount) { best = d; bestCount = count; }
  }
  return best;
}
function parseCSVText(raw) {
  const text = String(raw || '').replace(/^\uFEFF/, '').trim();
  if (!text) throw new Error('CSV 内容为空，请粘贴逗号分隔文本或选择文件。');
  const delimiter = detectDelimiter(text);
  const records = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((c) => c.trim() !== '')) records.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) records.push(row);
  if (records.length < 2) throw new Error('至少需要 1 行表头和 1 行数据。');
  const rawHeaders = records[0].map((h, i) => h.trim() || `列${i + 1}`);
  const seen = {};
  const headers = rawHeaders.map((h) => {
    if (!seen[h]) { seen[h] = 1; return h; }
    seen[h]++;
    return `${h}_${seen[h]}`;
  });
  const dataRows = records.slice(1).map((cells) => {
    const out = [];
    for (let i = 0; i < headers.length; i++) out.push((cells[i] == null ? '' : String(cells[i])).trim());
    return out;
  }).filter((cells) => cells.some((c) => c !== ''));
  if (!dataRows.length) throw new Error('未找到有效数据行。');
  if (headers.length < 2) throw new Error('至少需要 2 列数据才能构建商业看板。');
  return { headers, rows: dataRows, delimiter };
}
function parseLooseNumber(value) {
  if (value == null) return null;
  let s = String(value).trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  const isPercent = /[%％]$/.test(s);
  s = s.replace(/[%％]/g, '').replace(/[$¥￥€£,\s，]/g, '').replace(/元$/, '');
  if (!/^[-+]?(\d+(\.\d+)?|\.\d+)([eE][-+]?\d+)?$/.test(s)) return null;
  let n = Number(s);
  if (!isFinite(n)) return null;
  if (negative) n = -n;
  return { value: n, isPercent };
}
function parseLooseDate(value) {
  const s = String(value == null ? '' : value).trim();
  if (!s) return null;
  let y, m, d;
  let match = s.match(/^(\d{4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2})日?)?$/);
  if (match) {
    y = +match[1]; m = +match[2]; d = match[3] ? +match[3] : 1;
  } else if ((match = s.match(/^(\d{4})(\d{2})(\d{2})$/))) {
    y = +match[1]; m = +match[2]; d = +match[3];
  } else if ((match = s.match(/^(\d{4})[-/\s]?Q([1-4])$/i))) {
    y = +match[1]; m = (+match[2] - 1) * 3 + 1; d = 1;
  } else return null;
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m - 1)) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}
function inferCSVColumns(parsed) {
  const { headers, rows } = parsed;
  return headers.map((header, col) => {
    const vals = rows.map((r) => r[col]).filter((v) => v !== '');
    const total = Math.max(1, vals.length);
    const dateHits = vals.filter((v) => parseLooseDate(v)).length;
    const numHits = vals.filter((v) => parseLooseNumber(v)).length;
    const pctHits = vals.filter((v) => parseLooseNumber(v) && parseLooseNumber(v).isPercent).length;
    let type = 'dimension';
    if (dateHits / total >= 0.8) type = 'date';
    else if (numHits / total >= 0.8) type = 'number';
    const sample = vals.slice(0, 3).join('、') || '（空）';
    return {
      key: `c${col}`, index: col, label: header, type,
      isPercent: type === 'number' && pctHits / total >= 0.5,
      sample,
      distinct: unique(vals).length
    };
  });
}
function csvTypeChoices(col) {
  return ['dimension', 'number', 'date'].map((t) => `<option value="${t}"${col.type === t ? ' selected' : ''}>${t === 'date' ? '时间' : t === 'number' ? '数值' : '维度'}</option>`).join('');
}
function inferFieldFormat(label, rawSamples, values, isPercent) {
  if (isPercent) return 'percent';
  if (/营收|销售额|成交额|金额|收入|gmv|revenue|sales|amount|mrr|毛利|利润|profit|成本|价格|price|客单价|aov/i.test(label)) {
    const hasCNY = rawSamples.some((v) => /[¥￥]|元/.test(v));
    const hasUSD = rawSamples.some((v) => /\$/.test(v));
    return { format: 'currency', currency: hasCNY && !hasUSD ? 'CNY' : 'USD' };
  }
  const allInt = values.length > 0 && values.every((v) => Math.abs(v - Math.round(v)) < 1e-9);
  return { format: allInt ? 'int' : 'decimal' };
}
function buildCsvDataset(parsed, cols, filename) {
  const n = parsed.rows.length;
  const fields = [];
  const rows = parsed.rows.map((r, i) => ({ __idx: i }));
  let timeCol = cols.find((c) => c.type === 'date');
  let warnings = [];
  if (timeCol) {
    const realTimeKey = timeCol.key;
    const oldToNew = [];
    const hasInvalidDate = parsed.rows.some((r) => !parseLooseDate(r[timeCol.index]));
    for (let i = 0; i < n; i++) {
      const iso = parseLooseDate(parsed.rows[i][timeCol.index]);
      if (iso) oldToNew.push(i);
    }
    if (!oldToNew.length) throw new Error('时间列中没有可解析的日期。');
    const newRows = oldToNew.map((idx) => ({ __idx: idx }));
    rows.length = 0;
    const mapped = newRows.map((row, newIdx) => {
      const oldIdx = row.__idx;
      const out = { __idx: oldIdx, [realTimeKey]: parseLooseDate(parsed.rows[oldIdx][timeCol.index]) };
      return out;
    });
    // Replace rows in place
    rows.splice(0, rows.length, ...mapped);
    if (hasInvalidDate) warnings.push(`已忽略 ${n - mapped.length} 行无法解析日期的记录`);
    fields.push({ key: timeCol.key, label: timeCol.label, type: 'date', format: 'date' });
  } else {
    const step = Math.max(1, Math.ceil(n / 180));
    const start = '2025-01-01';
    parsed.rows.forEach((_, i) => { rows[i].__time = addDays(start, Math.floor(i / step)); });
    fields.push({ key: '__time', label: '记录时间（自动）', type: 'date', format: 'date', synthetic: true });
    timeCol = { key: '__time', type: 'date', label: '记录时间（自动）' };
    warnings.push('未识别到时间列，已按记录顺序生成时间轴');
  }
  const timeKey = timeCol.key;
  const metricCols = [];
  const dimCols = [];
  for (const col of cols) {
    if (col.type === 'date') {
      if (col.key === timeCol.key) continue;
      // A second date column is still useful for preview; expose as dimension text
      parsed.rows.forEach((r, i) => { rows[i][col.key] = r[col.index]; });
      fields.push({ key: col.key, label: col.label, type: 'dimension' });
      dimCols.push({ col, values: parsed.rows.map((r) => r[col.index]).filter(Boolean) });
      continue;
    }
    if (col.type === 'number') {
      const rawSamples = parsed.rows.map((r) => r[col.index]).filter(Boolean);
      const parsedNums = parsed.rows.map((r) => {
        const p = parseLooseNumber(r[col.index]);
        return p ? p.value : 0;
      });
      parsed.rows.forEach((r, i) => { rows[i][col.key] = parsedNums[i]; });
      const fmtInfo = inferFieldFormat(col.label, rawSamples, parsedNums, col.isPercent);
      const field = { key: col.key, label: col.label, type: 'measure', additive: true, format: fmtInfo.format, currency: fmtInfo.currency || undefined, isPercent: !!col.isPercent };
      fields.push(field);
      metricCols.push(field);
    } else {
      parsed.rows.forEach((r, i) => { rows[i][col.key] = r[col.index] || '未分类'; });
      const vals = parsed.rows.map((r) => r[col.index] || '未分类');
      fields.push({ key: col.key, label: col.label, type: 'dimension' });
      dimCols.push({ field: fields[fields.length - 1], values: vals });
    }
  }
  // Drop temp key
  rows.forEach((r) => { delete r.__idx; });

  // Guarantee usable dimension(s) and metric(s)
  let allDims = dimCols.map((d) => d.field);
  if (!allDims.length) {
    rows.forEach((r) => { r.__all = '全部'; });
    const f = { key: '__all', label: '整体', type: 'dimension', synthetic: true };
    fields.push(f); allDims = [f];
    dimCols.push({ field: f, values: rows.map(() => '全部') });
  }
  const additiveMetrics = metricCols.filter((m) => !m.isPercent);
  if (!additiveMetrics.length) additiveMetrics.push(...metricCols);
  if (!additiveMetrics.length) {
    rows.forEach((r) => { r.__records = 1; });
    const f = { key: '__records', label: '记录数', type: 'measure', additive: true, format: 'int', synthetic: true };
    fields.push(f); metricCols.push(f); additiveMetrics.push(f);
    warnings.push('未识别到数值列，已自动生成「记录数」指标');
  }
  const catalogFields = metricCols.slice();
  const metricCatalog = catalogFields.map((m) => m.key);
  const byKey = Object.fromEntries(fields.map((f) => [f.key, f]));

  // Pick primary metric by business keyword then magnitude
  const scoreLabel = (label) => {
    if (/营收|销售额|成交额|收入|revenue|sales|gmv|amount/i.test(label)) return 100;
    if (/mrr/i.test(label)) return 96;
    if (/交付量|销量|deliveries|units/i.test(label)) return 92;
    if (/订单|orders/i.test(label)) return 84;
    if (/毛利|利润|profit/i.test(label)) return 74;
    if (/客户|用户|customers|users|席位|seats/i.test(label)) return 70;
    return 50;
  };
  const primaryField = additiveMetrics.slice().sort((a, b) => {
    const sa = scoreLabel(a.label) + (a.additive ? 5 : 0), sb = scoreLabel(b.label) + (b.additive ? 5 : 0);
    if (sb !== sa) return sb - sa;
    return Math.abs(sum(rows, (r) => r[b.key] || 0)) - Math.abs(sum(rows, (r) => r[a.key] || 0));
  })[0];
  const primaryKey = primaryField.key;
  const primaryFmt = primaryField.format;
  const primaryCurrency = primaryField.currency || 'USD';
  const primaryLabel = primaryField.label;
  const secondaryField = additiveMetrics.filter((m) => m !== primaryField).sort((a, b) => scoreLabel(b.label) - scoreLabel(a.label))[0] || null;
  const profitField = metricCols.find((m) => m !== primaryField && /毛利|利润|gross.?profit|profit|margin/i.test(m.label)) || null;
  const otherMetric = additiveMetrics.find((m) => m !== primaryField && m !== secondaryField && m !== profitField) || null;

  // Pick dimensions (prefer modest cardinality, skip constant columns unless only option)
  const dimCandidates = dimCols.map((d) => ({ field: d.field, card: unique(d.values).size }))
    .sort((a, b) => {
      const ca = a.card >= 2 && a.card <= 12 ? 0 : 1, cb = b.card >= 2 && b.card <= 12 ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return a.card - b.card;
    });
  const primaryDim = (dimCandidates[0] || { field: allDims[0] }).field;
  const secondDim = (dimCandidates.find((d) => d.field.key !== primaryDim.key) || dimCandidates[0] || { field: primaryDim }).field;

  // Date range / frequency
  const dates = rows.map((r) => r[timeKey]).sort();
  const minDate = dates[0], maxDate = dates[dates.length - 1];
  const distinctDates = unique(dates);
  const dayGaps = distinctDates.slice(1).map((d, i) => diffDays(distinctDates[i], d)).sort((a, b) => a - b);
  const medianGap = dayGaps.length ? dayGaps[Math.floor(dayGaps.length / 2)] : 1;
  const allMonthStart = distinctDates.every((d) => d.endsWith('-01'));
  const allQuarterStart = distinctDates.every((d) => d.endsWith('-01') && (Number(d.slice(5, 7)) - 1) % 3 === 0);
  let frequency = 'day';
  if (allQuarterStart && medianGap >= 60) frequency = 'quarter';
  else if (allMonthStart && medianGap >= 20) frequency = 'month';
  const spanDays = diffDays(minDate, maxDate);

  // Funnel base
  const funnelLike = metricCols.find((m) => /订单|orders|销量|交付|deliveries|客户|customers|席位|seats/i.test(m.label));
  const funnelBase = funnelLike && (funnelLike === primaryField || /订单|orders|销量|交付|deliveries|客户|customers|席位|seats/i.test(funnelLike.label)) ? funnelLike.key : null;
  const funnelStages = ['触达', '访问', '互动', '意向', '转化', '留存'];
  const csvDropWeights = [0.05, 0.12, 0.25, 0.22, 0.15, 0.21];
  rows.forEach((r, i) => {
    r.dropStage = pickWeighted(rngFor(`csvdrop|${i}|${r[timeKey]}`), funnelStages, csvDropWeights);
  });

  // Bubble y config
  let bubbleY;
  if (profitField) {
    bubbleY = { yMode: 'ratio', yField: profitField.key, yDenom: primaryKey, yScale: 100, yLabel: `${profitField.label}率`, yFormat: 'percent' };
  } else if (secondaryField) {
    bubbleY = { yMode: 'ratio', yField: primaryKey, yDenom: secondaryField.key, yScale: 1, yLabel: `单${secondaryField.label}${primaryLabel}`, yFormat: primaryFmt, yCurrency: primaryCurrency };
  } else {
    bubbleY = { yMode: 'count', yField: null, yDenom: null, yScale: 1, yLabel: '记录数', yFormat: 'int' };
  }

  // KPI definitions (4 cards)
  const kpis = [];
  kpis.push({ id: 'k1', label: `${primaryLabel}`, hint: `筛选范围内${primaryLabel}合计`, agg: 'sum', field: primaryKey, format: primaryFmt, currency: primaryCurrency, compare: 'mom', icon: 'wallet' });
  if (secondaryField) {
    kpis.push({ id: 'k2', label: `${secondaryField.label}`, hint: `筛选范围内${secondaryField.label}合计`, agg: 'sum', field: secondaryField.key, format: secondaryField.format, compare: 'mom', icon: 'bag' });
  } else {
    kpis.push({ id: 'k2', label: '记录数', hint: '筛选范围内明细条数', agg: 'count', field: null, format: 'int', compare: 'mom', icon: 'bag' });
  }
  if (profitField) {
    kpis.push({ id: 'k3', label: `${profitField.label}率`, hint: `${profitField.label} ÷ ${primaryLabel}`, agg: 'ratio', field: profitField.key, denomField: primaryKey, scale: 100, format: 'percent', compare: 'yoy', icon: 'percent' });
  } else if (secondaryField) {
    kpis.push({ id: 'k3', label: `单${secondaryField.label}${primaryLabel}`, hint: `${primaryLabel} ÷ ${secondaryField.label}`, agg: 'perUnit', field: primaryKey, denomField: secondaryField.key, format: primaryFmt, currency: primaryCurrency, compare: 'yoy', icon: 'percent' });
  } else {
    kpis.push({ id: 'k3', label: `平均${primaryLabel}`, hint: `按记录数平均`, agg: 'avg', field: primaryKey, format: primaryFmt, currency: primaryCurrency, compare: 'yoy', icon: 'percent' });
  }
  if (otherMetric) {
    kpis.push({ id: 'k4', label: `${otherMetric.label}`, hint: `筛选范围内${otherMetric.label}合计`, agg: 'sum', field: otherMetric.key, format: otherMetric.format, compare: 'yoy', icon: 'layers' });
  } else {
    kpis.push({ id: 'k4', label: '记录数', hint: '筛选范围内明细条数', agg: 'count', field: null, format: 'int', compare: 'yoy', icon: 'layers' });
  }

  const heatmap = (spanDays >= 45 && distinctDates.length >= 30)
    ? { mode: 'calendar', rowDim: primaryDim.key, bucket: 'day', rowLabel: primaryDim.label }
    : { mode: 'matrix', rowDim: primaryDim.key, bucket: spanDays > 120 ? 'month' : spanDays > 45 ? 'week' : 'day', rowLabel: primaryDim.label };

  const safeName = String(filename || '').replace(/\.[^.]+$/, '').slice(0, 28);
  const data = {
    id: 'csv', name: safeName ? `自定义数据 · ${safeName}` : '自定义 CSV 数据', shortName: 'CSV 数据',
    subtitle: 'Custom CSV Workspace', eyebrow: 'CUSTOM DATASET · LIVE',
    description: `由本地 CSV 实时构建，共 ${rows.length} 条记录、${fields.length} 个字段。`,
    source: 'csv', rows, fields, timeField: timeKey, currency: primaryCurrency, frequency,
    minDate, maxDate, defaultGranularity: frequency === 'month' || spanDays > 90 ? 'month' : 'day',
    primaryMetric: primaryKey, secondaryMetric: secondaryField ? secondaryField.key : (profitField ? profitField.key : primaryKey),
    profitField: profitField ? profitField.key : null,
    metricCatalog,
    rankDim: primaryDim.key, groupDim: secondDim.key, donutDim: secondDim.key, insightDim: primaryDim.key,
    funnelBase, funnelStages,
    bubble: { xDim: primaryDim.key, yDim: secondDim.key, metric: primaryKey, sizeMetric: secondaryField ? secondaryField.key : primaryKey, ...bubbleY },
    heatmap, pivot: { rowDim: primaryDim.key, colDim: secondDim.key, metric: primaryKey },
    kpis, warnings
  };
  return { data, warnings, byKey };
}

/* Sample CSV for the import modal */
const SAMPLE_CSV = `日期,大区,品类,渠道,营收,订单量,毛利,毛利率
2025-09-01,华东,智能硬件,线上直营,184200,412,42366,23.0%
2025-09-08,华东,智能硬件,经销渠道,152800,348,33616,22.0%
2025-09-15,华南,家居生活,线上直营,121500,610,43740,36.0%
2025-09-22,华北,运动户外,内容电商,98700,285,35532,36.0%
2025-10-06,华东,智能硬件,线上直营,221400,488,50922,23.0%
2025-10-13,华南,家居生活,内容电商,142600,702,52762,37.0%
2025-10-20,华北,运动户外,经销渠道,110300,312,39708,36.0%
2025-10-27,西南,智能硬件,线上直营,86700,201,19941,23.0%
2025-11-03,华东,家居生活,线上直营,198500,925,73445,37.0%
2025-11-10,华南,智能硬件,内容电商,246800,561,56764,23.0%
2025-11-17,华北,运动户外,线上直营,137900,365,49644,36.0%
2025-11-24,西南,家居生活,经销渠道,92400,431,33264,36.0%
2025-12-01,华东,运动户外,线上直营,176300,452,65231,37.0%
2025-12-08,华南,智能硬件,经销渠道,203100,451,46713,23.0%
2025-12-15,华北,家居生活,内容电商,154600,740,57202,37.0%`;