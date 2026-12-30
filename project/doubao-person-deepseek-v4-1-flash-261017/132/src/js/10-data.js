/* ============================================================
   10 · 数据集：40 个经济体 × 1990—2025
   - 锚点年（1990/2000/2010/2020/2025）经单调三次插值（PCHIP）平滑为年度序列
   - 叠加确定性的历史冲击（1997 亚洲金融危机、2008 全球金融危机、2020 疫情等）与微扰
   - 同一份数据可被 CSV 导入替换；指标注册表、刻度与值域随之重算
   ============================================================ */

const CONTINENT_DEFS = [
  { id: 'asia', name: '亚洲', en: 'ASIA' },
  { id: 'europe', name: '欧洲', en: 'EUROPE' },
  { id: 'africa', name: '非洲', en: 'AFRICA' },
  { id: 'americas', name: '美洲', en: 'AMERICAS' },
  { id: 'oceania', name: '大洋洲', en: 'OCEANIA' },
  { id: 'other', name: '其他', en: 'OTHER' }
];
const CONT_NAMES = {};
const CONT_EN = {};
CONTINENT_DEFS.forEach((c) => { CONT_NAMES[c.id] = c.name; CONT_EN[c.id] = c.en; });

const YEAR_START = 1990;
const YEAR_END = 2025;
const ANCHOR_YEARS = [1990, 2000, 2010, 2020, 2025];

/* ---------- 标准指标定义 ---------- */
function fmtPop(v) {
  if (v >= 100) return (v / 100).toFixed(1) + ' 亿';
  return (v * 100).toFixed(0) + ' 万';
}
function tickPop(v) {
  const a = Math.abs(v);
  if (v >= 100) return trimFloat(v / 100) + '亿';
  if (a >= 0.01) return trimFloat(v * 100) + '万';
  return trimFloat(v);
}
function trimFloat(n) {
  if (!isFinite(n)) return '0';
  if (Math.abs(n - Math.round(n)) < 1e-6) return String(Math.round(n));
  return String(Math.round(n * 10) / 10);
}
const STD_METRIC_DEFS = [
  {
    id: 'gdp', label: '人均 GDP', short: '人均GDP', unit: '国际元', log: true,
    axisTitle: '人均 GDP（购买力平价，对数刻度）',
    fmt: (v) => '$' + fmtInt(v),
    tick: (v) => (v >= 1000 ? '$' + trimFloat(v / 1000) + 'k' : '$' + Math.round(v)),
    tickCandidates: [400, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000]
  },
  {
    id: 'life', label: '预期寿命', short: '预期寿命', unit: '岁', log: false,
    axisTitle: '预期寿命（岁）',
    fmt: (v) => v.toFixed(1) + ' 岁',
    tick: (v) => String(Math.round(v)),
    tickCandidates: [45, 50, 55, 60, 65, 70, 75, 80, 85]
  },
  {
    id: 'co2', label: '人均碳排放', short: '人均碳排放', unit: '吨/人', log: false,
    axisTitle: '人均碳排放（吨 CO₂ / 人）',
    fmt: (v) => v.toFixed(1) + ' 吨',
    tick: (v) => String(Math.round(v)),
    tickCandidates: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20]
  },
  {
    id: 'pop', label: '人口', short: '人口', unit: '百万', log: true,
    axisTitle: '人口（对数刻度）',
    fmt: fmtPop,
    tick: tickPop,
    tickCandidates: [2, 5, 10, 20, 50, 100, 200, 500, 1000, 1500]
  }
];
const STD_METRIC_IDS = STD_METRIC_DEFS.map((m) => m.id);

/* ---------- 内置示范数据：锚点（1990 / 2000 / 2010 / 2020 / 2025） ---------- */
const RAW_COUNTRIES = [
  /* —— 亚洲 10 —— */
  { id: 'CHN', name: '中国', en: 'China', cont: 'asia', gdp: [1200, 3600, 9500, 18500, 28500], life: [68.0, 71.4, 75.0, 77.6, 78.6], co2: [2.2, 2.9, 6.6, 7.8, 8.0], pop: [1141, 1263, 1341, 1412, 1408], events: [[2001, '加入 WTO · 贸易腾飞'], [2008, '全球金融危机 · 四万亿计划'], [2020, '新冠疫情 · 率先复苏']] },
  { id: 'IND', name: '印度', en: 'India', cont: 'asia', gdp: [1050, 1800, 3800, 6500, 11200], life: [58.0, 62.8, 67.0, 70.2, 71.8], co2: [0.7, 1.0, 1.6, 1.9, 2.1], pop: [870, 1057, 1234, 1396, 1460], events: [[1991, '经济自由化改革'], [2008, '全球金融危机 · 内需托底'], [2020, '疫情冲击 · 经济回落']] },
  { id: 'JPN', name: '日本', en: 'Japan', cont: 'asia', gdp: [33000, 38000, 41500, 45000, 52500], life: [79.0, 81.2, 82.9, 84.2, 84.7], co2: [8.7, 9.7, 9.4, 8.5, 8.0], pop: [123.6, 126.8, 128.1, 125.8, 122.0], events: [[1997, '亚洲金融危机'], [2011, '东日本大地震'], [2020, '东京奥运延期 · 疫情']] },
  { id: 'KOR', name: '韩国', en: 'South Korea', cont: 'asia', gdp: [8600, 17800, 30500, 44500, 58500], life: [71.7, 76.0, 80.2, 83.0, 84.3], co2: [5.9, 9.5, 11.3, 11.8, 11.2], pop: [42.9, 47.0, 49.6, 51.8, 51.6], events: [[1997, '亚洲金融危机 · IMF 救助'], [2008, '全球金融危机'], [2020, '疫情 · 出口韧性']] },
  { id: 'IDN', name: '印度尼西亚', en: 'Indonesia', cont: 'asia', gdp: [2400, 3300, 5800, 10500, 15200], life: [61.8, 65.4, 68.4, 71.4, 72.6], co2: [0.9, 1.3, 2.0, 2.6, 2.9], pop: [181.4, 214.1, 244.0, 274.8, 285.7], events: [[1997, '亚洲金融危机'], [2004, '印度洋海啸'], [2020, '疫情冲击']] },
  { id: 'VNM', name: '越南', en: 'Vietnam', cont: 'asia', gdp: [900, 1600, 3200, 8500, 15600], life: [67.0, 70.6, 73.0, 75.4, 75.6], co2: [0.4, 0.7, 1.5, 3.0, 3.4], pop: [66.0, 79.0, 88.4, 97.6, 101.0], events: [[1995, '加入东盟 · 革新开放深化'], [2007, '加入 WTO'], [2020, '疫情 · 供应链转移']] },
  { id: 'THA', name: '泰国', en: 'Thailand', cont: 'asia', gdp: [4900, 6500, 10200, 17200, 22400], life: [70.0, 72.5, 74.4, 76.4, 76.8], co2: [1.7, 2.5, 3.4, 3.9, 3.9], pop: [56.6, 63.1, 67.2, 71.5, 71.6], events: [[1997, '亚洲金融危机策源地'], [2014, '军事政变'], [2020, '旅游业受挫']] },
  { id: 'SGP', name: '新加坡', en: 'Singapore', cont: 'asia', gdp: [30000, 48000, 76000, 118000, 142000], life: [76.0, 79.0, 82.0, 83.9, 84.1], co2: [11.8, 9.6, 8.7, 7.8, 7.6], pop: [3.0, 4.0, 5.1, 5.7, 6.0], events: [[1997, '亚洲金融危机'], [2008, '全球金融危机'], [2020, '疫情 · 边境管控']] },
  { id: 'SAU', name: '沙特阿拉伯', en: 'Saudi Arabia', cont: 'asia', gdp: [30000, 34500, 42500, 49000, 56000], life: [70.0, 73.5, 76.0, 78.0, 78.7], co2: [12.0, 14.8, 17.9, 18.4, 18.6], pop: [16.1, 20.7, 27.6, 32.0, 34.5], events: [[2008, '油价高企 · 财政盈余'], [2016, '2030 愿景 · 经济转型'], [2020, '油价暴跌 + 疫情']] },
  { id: 'BGD', name: '孟加拉国', en: 'Bangladesh', cont: 'asia', gdp: [800, 1300, 2500, 6400, 9700], life: [56.0, 64.5, 69.5, 73.2, 74.6], co2: [0.2, 0.3, 0.5, 0.6, 0.65], pop: [107.1, 129.2, 152.0, 167.4, 174.0], events: [[1991, '气旋灾害 · 国际救援'], [2013, '制衣业事故 · 产业反思'], [2020, '疫情冲击']] },

  /* —— 欧洲 10 —— */
  { id: 'DEU', name: '德国', en: 'Germany', cont: 'europe', gdp: [33000, 41000, 47500, 56000, 67500], life: [75.2, 77.9, 80.0, 81.1, 81.5], co2: [11.2, 10.1, 9.5, 7.4, 6.9], pop: [79.4, 82.2, 81.8, 83.2, 84.0], events: [[1990, '两德统一'], [2009, '欧债危机 · 出口承压'], [2022, '能源危机 · 去俄气']] },
  { id: 'GBR', name: '英国', en: 'United Kingdom', cont: 'europe', gdp: [30500, 39500, 44500, 51000, 57000], life: [76.0, 78.0, 80.6, 81.2, 81.8], co2: [9.8, 9.3, 7.7, 5.2, 4.5], pop: [57.2, 58.9, 62.7, 67.2, 69.0], events: [[1997, '布莱尔政府上台'], [2008, '金融危机 · 银行国有化'], [2016, '脱欧公投'], [2020, '疫情冲击']] },
  { id: 'FRA', name: '法国', en: 'France', cont: 'europe', gdp: [31000, 39500, 45000, 52000, 60500], life: [77.0, 79.1, 81.7, 82.5, 83.2], co2: [6.6, 6.9, 5.8, 4.5, 4.2], pop: [57.0, 59.3, 62.8, 67.3, 68.4], events: [[2008, '全球金融危机'], [2015, '巴黎气候协定'], [2020, '疫情冲击']] },
  { id: 'ITA', name: '意大利', en: 'Italy', cont: 'europe', gdp: [32000, 38500, 42000, 48000, 56500], life: [77.0, 79.9, 82.0, 83.2, 83.7], co2: [7.2, 8.0, 7.0, 5.4, 5.0], pop: [56.7, 56.9, 59.3, 59.4, 58.9], events: [[2008, '欧债危机'], [2012, '技术政府 · 紧缩改革'], [2020, '疫情重灾区']] },
  { id: 'ESP', name: '西班牙', en: 'Spain', cont: 'europe', gdp: [25500, 32500, 38500, 45500, 51500], life: [76.9, 79.2, 81.6, 82.3, 83.8], co2: [5.8, 7.3, 5.9, 4.6, 4.4], pop: [39.0, 40.3, 46.6, 47.4, 49.1], events: [[1992, '巴塞罗那奥运会'], [2008, '房地产泡沫破裂'], [2020, '疫情冲击']] },
  { id: 'NLD', name: '荷兰', en: 'Netherlands', cont: 'europe', gdp: [35000, 44500, 50000, 61500, 72500], life: [77.1, 78.6, 80.8, 81.5, 82.2], co2: [10.3, 9.8, 9.4, 7.6, 7.2], pop: [14.9, 15.9, 16.6, 17.4, 18.0], events: [[2008, '金融危机'], [2020, '疫情冲击'], [2022, '能源危机']] },
  { id: 'SWE', name: '瑞典', en: 'Sweden', cont: 'europe', gdp: [34000, 42500, 50500, 58500, 65500], life: [77.6, 79.7, 81.6, 82.6, 83.5], co2: [6.2, 5.7, 5.5, 3.6, 3.4], pop: [8.6, 8.9, 9.4, 10.4, 10.6], events: [[1995, '加入欧盟'], [2008, '金融危机'], [2020, '疫情 · 防疫策略争议']] },
  { id: 'NOR', name: '挪威', en: 'Norway', cont: 'europe', gdp: [48000, 64500, 76500, 89000, 104000], life: [77.2, 79.3, 81.3, 83.0, 83.3], co2: [7.4, 8.6, 9.1, 7.6, 7.3], pop: [4.2, 4.5, 4.9, 5.4, 5.6], events: [[1995, '主权财富基金成立'], [2008, '金融危机 · 油价大跌'], [2020, '疫情冲击'], [2022, '能源出口红利']] },
  { id: 'POL', name: '波兰', en: 'Poland', cont: 'europe', gdp: [13000, 19500, 27000, 36500, 46500], life: [70.9, 73.9, 76.4, 77.4, 78.6], co2: [9.1, 8.5, 8.7, 7.8, 7.4], pop: [38.2, 38.5, 38.2, 38.3, 37.6], events: [[2004, '加入欧盟'], [2008, '金融危机 · 东欧韧性'], [2022, '能源危机 · 接收难民']] },
  { id: 'RUS', name: '俄罗斯', en: 'Russia', cont: 'europe', gdp: [20000, 17800, 27000, 35000, 41500], life: [69.2, 65.4, 68.9, 71.5, 73.6], co2: [14.5, 10.7, 11.6, 11.8, 11.5], pop: [148.0, 146.3, 143.5, 145.5, 143.0], events: [[1991, '苏联解体'], [1998, '主权债务违约'], [2014, '克里米亚 · 西方制裁'], [2022, '俄乌冲突 · 能源转向']] },

  /* —— 非洲 8 —— */
  { id: 'ZAF', name: '南非', en: 'South Africa', cont: 'africa', gdp: [9200, 10500, 13200, 14600, 15400], life: [63.0, 57.5, 54.0, 64.3, 65.7], co2: [7.2, 7.0, 7.2, 6.8, 6.4], pop: [36.8, 44.9, 51.8, 59.6, 63.5], events: [[1994, '废除种族隔离 · 曼德拉当选'], [2010, '世界杯'], [2020, '疫情 · 限电危机']] },
  { id: 'EGY', name: '埃及', en: 'Egypt', cont: 'africa', gdp: [5200, 6600, 8800, 12800, 16400], life: [64.0, 68.7, 70.5, 71.8, 72.4], co2: [1.6, 1.8, 2.3, 2.4, 2.5], pop: [57.0, 70.8, 85.0, 104.0, 118.0], events: [[2011, '阿拉伯之春'], [2016, '浮动汇率 · 经济改革'], [2022, '外汇危机']] },
  { id: 'NGA', name: '尼日利亚', en: 'Nigeria', cont: 'africa', gdp: [1700, 1900, 3200, 5000, 6300], life: [46.0, 48.2, 51.5, 52.9, 54.9], co2: [0.6, 0.7, 0.6, 0.5, 0.5], pop: [95.0, 122.8, 160.0, 206.1, 230.8], events: [[1999, '结束军政府统治'], [2014, '油价暴跌 · 外汇承压'], [2020, '疫情 + 油价冲击']] },
  { id: 'KEN', name: '肯尼亚', en: 'Kenya', cont: 'africa', gdp: [1300, 1500, 2100, 4300, 6500], life: [59.0, 52.0, 62.5, 65.1, 64.5], co2: [0.25, 0.28, 0.35, 0.38, 0.36], pop: [23.4, 30.6, 41.0, 52.0, 57.0], events: [[2000, '艾滋病危机高峰'], [2007, '大选后动荡'], [2020, '疫情冲击']] },
  { id: 'ETH', name: '埃塞俄比亚', en: 'Ethiopia', cont: 'africa', gdp: [480, 560, 1150, 2650, 3600], life: [45.0, 51.0, 62.0, 66.4, 67.8], co2: [0.07, 0.08, 0.12, 0.14, 0.15], pop: [48.0, 67.0, 88.0, 117.0, 132.0], events: [[1991, '政权更迭'], [2004, '经济高速增长期'], [2020, '提格雷冲突']] },
  { id: 'MAR', name: '摩洛哥', en: 'Morocco', cont: 'africa', gdp: [3000, 3600, 4900, 7600, 10200], life: [63.5, 68.0, 72.3, 74.5, 75.6], co2: [1.1, 1.3, 1.7, 1.8, 1.9], pop: [25.0, 28.8, 32.5, 36.7, 38.4], events: [[1999, '新国王即位'], [2011, '阿拉伯之春 · 修宪'], [2022, '世界杯四强']] },
  { id: 'GHA', name: '加纳', en: 'Ghana', cont: 'africa', gdp: [1500, 1800, 2900, 5700, 7100], life: [57.0, 58.3, 61.5, 63.9, 64.3], co2: [0.3, 0.35, 0.45, 0.55, 0.6], pop: [15.4, 19.9, 25.0, 31.5, 34.6], events: [[2007, '发现海上油田'], [2011, '成为石油出口国'], [2022, '债务重组']] },
  { id: 'TZA', name: '坦桑尼亚', en: 'Tanzania', cont: 'africa', gdp: [700, 780, 1300, 2650, 3700], life: [52.0, 53.8, 60.5, 65.5, 67.0], co2: [0.1, 0.12, 0.18, 0.22, 0.24], pop: [25.5, 34.0, 45.0, 61.7, 70.5], events: [[1995, '首次多党选举'], [2007, '经济改革加速'], [2020, '疫情 · 大选']] },

  /* —— 美洲 10 —— */
  { id: 'USA', name: '美国', en: 'United States', cont: 'americas', gdp: [36500, 48000, 54500, 63500, 86000], life: [75.2, 76.8, 78.7, 77.0, 79.2], co2: [19.5, 20.2, 17.5, 14.0, 13.6], pop: [249.6, 282.2, 309.3, 331.5, 342.0], events: [[2001, '互联网泡沫破裂 · 9·11'], [2008, '次贷危机 · 雷曼倒闭'], [2020, '新冠疫情 · 大规模刺激'], [2022, '通胀与加息周期']] },
  { id: 'CAN', name: '加拿大', en: 'Canada', cont: 'americas', gdp: [30000, 38500, 44500, 52000, 60500], life: [77.2, 79.2, 81.5, 81.8, 82.5], co2: [16.0, 17.3, 15.6, 14.2, 13.5], pop: [27.8, 30.7, 34.0, 38.0, 41.3], events: [[1994, '北美自贸协定生效'], [2008, '金融危机'], [2020, '疫情冲击']] },
  { id: 'MEX', name: '墨西哥', en: 'Mexico', cont: 'americas', gdp: [11000, 13500, 16500, 20200, 24800], life: [70.8, 74.0, 75.4, 72.2, 75.5], co2: [3.5, 3.8, 4.0, 3.5, 3.5], pop: [83.9, 97.9, 112.5, 126.8, 131.0], events: [[1994, '加入北美自贸协定 · 比索危机'], [2008, '金融危机'], [2020, '疫情冲击']] },
  { id: 'CRI', name: '哥斯达黎加', en: 'Costa Rica', cont: 'americas', gdp: [8000, 11500, 15800, 22500, 27500], life: [75.2, 77.8, 79.3, 80.2, 80.8], co2: [1.2, 1.4, 1.6, 1.5, 1.5], pop: [3.1, 3.9, 4.6, 5.1, 5.2], events: [[2007, '承诺 2021 年实现碳中和'], [2015, '可再生能源供电里程碑'], [2020, '疫情 · 旅游业受挫']] },
  { id: 'GTM', name: '危地马拉', en: 'Guatemala', cont: 'americas', gdp: [3800, 4700, 5600, 7800, 10200], life: [62.5, 67.5, 70.5, 72.0, 72.8], co2: [0.7, 0.9, 1.0, 1.1, 1.2], pop: [9.0, 11.2, 14.4, 17.1, 18.4], events: [[1996, '内战结束 · 和平协定'], [2010, '经济增长提速'], [2020, '疫情冲击']] },
  { id: 'PAN', name: '巴拿马', en: 'Panama', cont: 'americas', gdp: [6000, 8500, 14000, 28000, 40500], life: [72.0, 75.2, 77.8, 79.2, 79.9], co2: [1.3, 1.6, 2.2, 2.7, 2.9], pop: [2.4, 3.0, 3.6, 4.3, 4.6], events: [[1999, '运河回归 · 政权交接'], [2007, '运河扩建工程'], [2016, '新船闸通航']] },
  { id: 'BRA', name: '巴西', en: 'Brazil', cont: 'americas', gdp: [9000, 10800, 15500, 19000, 22400], life: [66.0, 70.4, 73.6, 75.3, 76.4], co2: [1.4, 1.8, 2.2, 2.2, 2.1], pop: [149.9, 175.9, 195.7, 213.2, 217.0], events: [[1994, '雷亚尔计划 · 遏制通胀'], [2008, '金融危机'], [2014, '世界杯 · 经济衰退'], [2020, '疫情冲击']] },
  { id: 'ARG', name: '阿根廷', en: 'Argentina', cont: 'americas', gdp: [10500, 12800, 17100, 22500, 26800], life: [72.0, 74.4, 75.7, 76.4, 77.5], co2: [3.4, 3.6, 4.1, 3.9, 3.8], pop: [32.7, 37.1, 41.0, 45.4, 46.5], events: [[2001, '债务违约 · 比索危机'], [2008, '金融危机'], [2023, '激进改革 · 通胀飙升']] },
  { id: 'CHL', name: '智利', en: 'Chile', cont: 'americas', gdp: [8000, 12500, 18500, 26500, 31500], life: [74.2, 77.6, 79.0, 80.2, 80.9], co2: [2.3, 3.3, 4.0, 4.5, 4.3], pop: [13.1, 15.4, 17.1, 19.1, 19.8], events: [[1990, '民主转型完成'], [2010, '矿难救援 · 震后重建'], [2019, '社会抗议 · 制宪进程']] },
  { id: 'COL', name: '哥伦比亚', en: 'Colombia', cont: 'americas', gdp: [7000, 8800, 11800, 15800, 20500], life: [68.8, 72.1, 74.9, 76.5, 77.8], co2: [1.6, 1.7, 1.8, 1.9, 1.8], pop: [33.2, 39.2, 45.2, 50.9, 52.9], events: [[1991, '新宪法颁布'], [2016, '和平协定签署'], [2020, '疫情冲击']] },

  /* —— 大洋洲 2 —— */
  { id: 'AUS', name: '澳大利亚', en: 'Australia', cont: 'oceania', gdp: [28000, 37000, 44500, 54000, 65500], life: [77.0, 79.2, 81.8, 83.0, 83.6], co2: [16.2, 17.2, 15.6, 14.8, 14.2], pop: [17.1, 19.0, 22.0, 25.7, 27.2], events: [[1991, '经济衰退'], [2008, '金融危机 · 矿业繁荣'], [2019, '山火危机'], [2020, '疫情冲击']] },
  { id: 'NZL', name: '新西兰', en: 'New Zealand', cont: 'oceania', gdp: [23000, 29500, 35500, 44500, 50500], life: [75.4, 78.0, 80.7, 82.3, 82.6], co2: [7.3, 7.8, 6.8, 6.2, 5.9], pop: [3.4, 3.9, 4.4, 5.1, 5.3], events: [[1990, '经济改革阵痛'], [2011, '基督城地震'], [2020, '疫情 · 严格封锁']] }
];

/* ---------- 单调三次插值（Fritsch–Carlson PCHIP） ---------- */
function pchipInterp(xs, ys, x) {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  const h = [];
  const d = [];
  for (let i = 0; i < n - 1; i++) {
    h[i] = xs[i + 1] - xs[i];
    d[i] = (ys[i + 1] - ys[i]) / h[i];
  }
  const m = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  let k = 0;
  while (k < n - 2 && x > xs[k + 1]) k++;
  const t = (x - xs[k]) / h[k];
  const t2 = t * t;
  const t3 = t2 * t;
  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;
  return h00 * ys[k] + h10 * h[k] * m[k] + h01 * ys[k + 1] + h11 * h[k] * m[k + 1];
}

/* ---------- 历史冲击 ---------- */
function gdpShock(id, cont, y) {
  let f = 1;
  if (y === 2009) {
    f *= { asia: 0.982, europe: 0.962, africa: 0.992, americas: 0.966, oceania: 0.975, other: 0.98 }[cont] || 0.98;
    if (id === 'CHN' || id === 'IND' || id === 'IDN' || id === 'VNM' || id === 'BGD') f *= 1.035;
  }
  if (y === 2020) {
    f *= { asia: 0.976, europe: 0.952, africa: 0.975, americas: 0.945, oceania: 0.968, other: 0.96 }[cont] || 0.96;
    if (id === 'CHN' || id === 'VNM' || id === 'BGD' || id === 'ETH' || id === 'TZA') f *= 1.05;
    if (id === 'IND') f *= 0.94;
    if (id === 'USA') f *= 0.975;
  }
  if (y === 2021) f *= 1.028;
  if (id === 'RUS') f *= 1 - 0.15 * gauss(y, 1996, 2.6) - 0.05 * gauss(y, 2022, 1.8);
  if (id === 'ARG') f *= 1 - 0.17 * gauss(y, 2002, 1.5);
  if (id === 'ZAF') f *= 1 - 0.035 * gauss(y, 2020, 1.2);
  if (id === 'JPN') f *= 1 - 0.02 * gauss(y, 2009, 1.4) - 0.035 * gauss(y, 2011, 0.9);
  return f;
}
function lifeShock(id, cont, y) {
  let d = 0;
  if (y === 2020) {
    d += { asia: -0.35, europe: -0.95, africa: -0.25, americas: -1.55, oceania: -0.15, other: -0.4 }[cont] || -0.4;
    if (id === 'USA') d -= 0.25;
    if (id === 'MEX') d -= 0.9;
    if (id === 'BRA') d -= 0.6;
    if (id === 'RUS') d -= 0.8;
    if (id === 'IND') d -= 0.6;
    if (id === 'ZAF') d -= 0.5;
  }
  if (y === 2021) {
    d += { asia: -0.1, europe: -0.22, africa: -0.05, americas: -0.62, oceania: 0, other: -0.12 }[cont] || -0.12;
    if (id === 'USA') d -= 0.15;
    if (id === 'MEX') d -= 0.6;
    if (id === 'BRA') d -= 0.3;
  }
  if (id === 'RUS') d -= 3.4 * gauss(y, 1994, 2.6) + 1.4 * gauss(y, 2003, 2.2);
  if (id === 'ZAF') d -= 2.6 * gauss(y, 2005, 4.2);
  if (id === 'KEN') d -= 1.2 * gauss(y, 2000, 2.0);
  return d;
}
function co2Shock(id, y) {
  let f = 1;
  if (y === 2009) f *= 0.955;
  if (y === 2020) f *= 0.935;
  if (y === 2021) f *= 1.02;
  if (id === 'CHN') {
    f *= 1 - 0.02 * gauss(y, 2020, 1);
    if (y >= 2022) f *= 0.985;
  }
  if (id === 'RUS') f *= 1 - 0.06 * gauss(y, 1997, 2.2);
  return f;
}

/* ---------- 数据集收尾：索引、值域、刻度 ---------- */
function niceLinearStep(span) {
  const raw = span / 5;
  const pow = Math.pow(10, Math.floor(Math.log10(Math.max(raw, 1e-12))));
  const norm = raw / pow;
  let step;
  if (norm < 1.5) step = 1;
  else if (norm < 3) step = 2;
  else if (norm < 7) step = 5;
  else step = 10;
  return step * pow;
}
function buildTicksFor(def, domain) {
  const lo = def.log ? Math.pow(10, domain[0]) : domain[0];
  const hi = def.log ? Math.pow(10, domain[1]) : domain[1];
  let ticks;
  if (def.tickCandidates && def.tickCandidates.length) {
    ticks = def.tickCandidates.filter((v) => v >= lo && v <= hi).map((v) => ({ v, label: def.tick(v) }));
  } else {
    ticks = [];
    const step = niceLinearStep(hi - lo);
    const start = Math.ceil(lo / step) * step;
    for (let v = start; v <= hi + step * 1e-6 && ticks.length < 9; v += step) {
      ticks.push({ v, label: def.tick(v) });
    }
  }
  if (ticks.length < 2) {
    ticks = [lo, lo + (hi - lo) / 2, hi].map((v) => ({ v, label: def.tick(v) }));
  }
  return ticks;
}

/** 复用同一套收尾逻辑，返回可直接用于绘图的数据集 */
function finalizeDataset(ds) {
  ds.years = ds.years.slice().sort((a, b) => a - b);
  ds.yIndex = {};
  ds.years.forEach((y, i) => { ds.yIndex[y] = i; });
  ds.byId = {};
  ds.countries.forEach((c) => { ds.byId[c.id] = c; });
  const used = {};
  ds.countries.forEach((c) => { if (c.cont && !used[c.cont]) used[c.cont] = (used[c.cont] || 0) + 1; });
  ds.continents = CONTINENT_DEFS.filter((c) => used[c.id]).map((c) => ({ id: c.id, name: c.name, en: c.en }));

  const defs = [];
  STD_METRIC_DEFS.forEach((d) => {
    if (ds.countries.some((c) => c.series[d.id])) defs.push(Object.assign({}, d));
  });
  (ds.extraMetricDefs || []).forEach((d) => defs.push(Object.assign({}, d)));

  ds.metrics = defs.map((def) => {
    let mn = Infinity;
    let mx = -Infinity;
    ds.countries.forEach((c) => {
      const arr = c.series[def.id];
      if (!arr) return;
      for (let i = 0; i < arr.length; i++) {
        const v = arr[i];
        if (isFinite(v)) {
          if (v < mn) mn = v;
          if (v > mx) mx = v;
        }
      }
    });
    if (mn === Infinity) { mn = 0; mx = 1; }
    if (mx - mn < 1e-9) mx = mn + Math.max(1, Math.abs(mn) * 0.1);
    let domain;
    if (def.log) {
      const lo = Math.max(1e-9, mn);
      const hi = Math.max(mx, lo * 1.02);
      domain = [Math.log10(lo * 0.86), Math.log10(hi * 1.14)];
    } else {
      const span = mx - mn;
      const pad = span * 0.08;
      domain = [mn - pad, mx + pad];
      if (mn >= 0 && mn - pad < 0) domain[0] = 0;
    }
    def.domain = domain;
    def.ticks = buildTicksFor(def, domain);
    return def;
  });

  ds.obsCount = ds.countries.length * ds.years.length * ds.metrics.length;
  return ds;
}

function buildBuiltinDataset() {
  const years = [];
  for (let y = YEAR_START; y <= YEAR_END; y++) years.push(y);
  const countries = RAW_COUNTRIES.map((raw) => {
    const series = { gdp: [], life: [], co2: [], pop: [] };
    for (let yi = 0; yi < years.length; yi++) {
      const y = years[yi];
      const nG = hash01(raw.id + '|gdp|' + y) - 0.5;
      const nL = hash01(raw.id + '|life|' + y) - 0.5;
      const nC = hash01(raw.id + '|co2|' + y) - 0.5;
      const nP = hash01(raw.id + '|pop|' + y) - 0.5;
      const gdp = pchipInterp(ANCHOR_YEARS, raw.gdp, y) * gdpShock(raw.id, raw.cont, y) * (1 + nG * 0.009);
      const life = pchipInterp(ANCHOR_YEARS, raw.life, y) + lifeShock(raw.id, raw.cont, y) + nL * 0.22;
      const co2 = pchipInterp(ANCHOR_YEARS, raw.co2, y) * co2Shock(raw.id, y) * (1 + nC * 0.012);
      const pop = pchipInterp(ANCHOR_YEARS, raw.pop, y) * (1 + nP * 0.003);
      series.gdp.push(Math.max(50, gdp));
      series.life.push(clamp(life, 30, 92));
      series.co2.push(Math.max(0.02, co2));
      series.pop.push(Math.max(0.1, pop));
    }
    return {
      id: raw.id,
      name: raw.name,
      en: raw.en,
      cont: raw.cont,
      series,
      events: (raw.events || []).map((e) => ({ year: e[0], label: e[1] }))
    };
  });
  return finalizeDataset({
    builtin: true,
    name: '示范数据集',
    desc: '40 个经济体 · 1990—2025 · 4 项指标',
    years,
    countries,
    extraMetricDefs: []
  });
}

/* ============================================================
   数据访问辅助
   ============================================================ */
let DATA = null; // 在 init 时赋值为 buildBuiltinDataset()

function metricById(id) {
  for (let i = 0; i < DATA.metrics.length; i++) if (DATA.metrics[i].id === id) return DATA.metrics[i];
  return null;
}
function pickMetric(preferred) {
  for (let i = 0; i < preferred.length; i++) {
    const m = metricById(preferred[i]);
    if (m) return m;
  }
  return DATA.metrics[0] || null;
}
function continentName(id) { return CONT_NAMES[id] || id || '其他'; }
function continentEn(id) { return CONT_EN[id] || 'OTHER'; }
function contClass(id) { return 'c-' + (CONT_NAMES[id] ? id : 'other'); }
function contStrokeClass(id) { return 's-' + (CONT_NAMES[id] ? id : 'other'); }
function contFillClass(id) { return 'f-' + (CONT_NAMES[id] ? id : 'other'); }
function contTextClass(id) { return 'tx-' + (CONT_NAMES[id] ? id : 'other'); }
function contDotClass(id) { return 'dot-' + (CONT_NAMES[id] ? id : 'other'); }

function yearClamp(year) {
  return clamp(Math.round(year), DATA.years[0], DATA.years[DATA.years.length - 1]);
}
/** 取某国某指标某年的值；若该年缺失则向邻近年份插补 */
function getVal(c, metricId, year) {
  const arr = c.series[metricId];
  if (!arr || !arr.length) return 0;
  const y = yearClamp(year);
  let idx = DATA.yIndex[y];
  if (idx == null) {
    /* 自定义 CSV 的年份可能不连续：在相邻两个已知年份之间线性插值 */
    let lo = -1;
    let hi = -1;
    for (let i = 0; i < DATA.years.length; i++) {
      if (DATA.years[i] <= y) lo = i;
      if (DATA.years[i] >= y && hi < 0) hi = i;
    }
    if (lo >= 0 && hi >= 0 && lo !== hi && isFinite(arr[lo]) && isFinite(arr[hi])) {
      const span = DATA.years[hi] - DATA.years[lo];
      const t = span > 0 ? (y - DATA.years[lo]) / span : 0;
      return arr[lo] + (arr[hi] - arr[lo]) * t;
    }
    idx = lo >= 0 ? lo : (hi >= 0 ? hi : 0);
  }
  let v = arr[idx];
  if (isFinite(v)) return v;
  for (let d = 1; d < DATA.years.length; d++) {
    if (idx - d >= 0 && isFinite(arr[idx - d])) return arr[idx - d];
    if (idx + d < arr.length && isFinite(arr[idx + d])) return arr[idx + d];
  }
  return 0;
}
/** 指标值 → 归一化位置（0..1，对应指标值域） */
function metricPct(metric, v) {
  if (!metric || !isFinite(v)) return 0.5;
  const [d0, d1] = metric.domain;
  const t = metric.log ? Math.log10(Math.max(v, 1e-9)) : v;
  return (t - d0) / (d1 - d0);
}
function metricValue(metric, pct) {
  const [d0, d1] = metric.domain;
  const t = d0 + (d1 - d0) * pct;
  return metric.log ? Math.pow(10, t) : t;
}
function metricFmt(metricId, v) {
  const m = metricById(metricId);
  return m ? m.fmt(v) : String(v);
}

/** 按大洲汇总某指标某年的总量（或均值） */
function continentStats(metricId, year, mode) {
  const out = {};
  DATA.continents.forEach((c) => { out[c.id] = { total: 0, mean: 0, count: 0, values: [] }; });
  DATA.countries.forEach((c) => {
    const b = out[c.cont] || (out[c.cont] = { total: 0, mean: 0, count: 0, values: [] });
    const v = getVal(c, metricId, year);
    b.total += v;
    b.count += 1;
    b.values.push(v);
  });
  Object.keys(out).forEach((k) => {
    const b = out[k];
    b.mean = b.count ? b.total / b.count : 0;
  });
  return out;
}

/* ============================================================
   CSV 解析 / 自动识别 / 导入 / 导出
   ============================================================ */
function parseNum(raw) {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s);
  s = s.replace(/[(),$%￥¥\s]/g, '').replace(/[^\d.eE+-]/g, '');
  if (!s) return null;
  const v = Number(s);
  if (!isFinite(v)) return null;
  return neg ? -v : v;
}
function parseCSVText(text) {
  const src = String(text || '').replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/).find((l) => l.trim().length);
  if (!firstLine) throw new Error('CSV 内容为空');
  const counts = { ',': 0, '\t': 0, ';': 0 };
  let inQ = false;
  for (let i = 0; i < firstLine.length; i++) {
    const ch = firstLine[i];
    if (ch === '"') inQ = !inQ;
    else if (!inQ && counts[ch] != null) counts[ch]++;
  }
  let delim = ',';
  if (counts['\t'] > counts[delim]) delim = '\t';
  if (counts[';'] > counts[delim]) delim = ';';
  const rows = [];
  let row = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"') {
      q = true;
    } else if (ch === delim) {
      row.push(cell); cell = '';
    } else if (ch === '\n') {
      row.push(cell); cell = ''; rows.push(row); row = [];
    } else if (ch === '\r') {
      if (src[i + 1] !== '\n') { row.push(cell); cell = ''; rows.push(row); row = []; }
    } else {
      cell += ch;
    }
  }
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ''));
}

function normHeader(h) {
  return String(h == null ? '' : h).toLowerCase()
    .replace(/[\s_\-–—（）()【】[\]\/\\·:：]/g, '');
}
function classifyHeader(h) {
  const n = normHeader(h);
  if (!n) return 'other';
  if (/(year|年份|年度)/.test(n) || n === '年' || n === 'yr' || n === 'time') return 'year';
  if (/(continent|大洲|区域|region)/.test(n) || n === '洲') return 'continent';
  if (/(country|国家|经济体|economy|nation)/.test(n) || n === '地区' || n === 'name') return 'country';
  if (/co2|carbon|碳排|碳排放/.test(n)) return 'co2';
  if (/gdp|人均国内/.test(n)) return 'gdp';
  if (/life|预期寿命|寿命/.test(n)) return 'life';
  if (/pop|人口/.test(n)) return 'pop';
  return 'other';
}
function mapContinent(raw) {
  const s = String(raw == null ? '' : raw).trim().toLowerCase();
  if (!s) return 'other';
  const map = {
    asia: ['asia', 'asian', '亚洲', '东亚', '南亚', '东南亚', '西亚', '亚太', 'asia-pacific', 'apac'],
    europe: ['europe', 'european', '欧洲', '欧盟', '西欧', '东欧', '中欧', 'eu'],
    africa: ['africa', 'african', '非洲', '北非', '东非', '西非', '南部非洲', '撒哈拉以南非洲'],
    americas: ['americas', 'america', 'north america', 'south america', 'latin america', '北美洲', '南美洲', '北美', '南美', '美洲', '拉丁美洲'],
    oceania: ['oceania', 'australia', 'pacific', '大洋洲', '澳洲', '澳新']
  };
  const keys = Object.keys(map);
  for (let i = 0; i < keys.length; i++) {
    if (map[keys[i]].indexOf(s) >= 0) return keys[i];
  }
  for (let i = 0; i < keys.length; i++) {
    if (map[keys[i]].some((k) => k.length >= 2 && (s.indexOf(k) >= 0 || k.indexOf(s) >= 0))) return keys[i];
  }
  return 'other';
}

/** 自动补全缺失年份序列（线性插值 / 常值外推） */
function fillSeries(years, pairs) {
  const arr = new Array(years.length).fill(NaN);
  const idxMap = {};
  years.forEach((y, i) => { idxMap[y] = i; });
  const known = [];
  pairs.forEach((p) => {
    if (idxMap[p[0]] != null && isFinite(p[1])) {
      arr[idxMap[p[0]]] = p[1];
      known.push(p[0]);
    }
  });
  if (!known.length) return arr.map(() => 0);
  known.sort((a, b) => a - b);
  for (let i = 0; i < years.length; i++) {
    const y = years[i];
    if (isFinite(arr[i])) continue;
    if (y < known[0]) { arr[i] = arr[idxMap[known[0]]]; continue; }
    if (y > known[known.length - 1]) { arr[i] = arr[idxMap[known[known.length - 1]]]; continue; }
    let lo = known[0];
    let hi = known[known.length - 1];
    for (let k = 0; k < known.length - 1; k++) {
      if (known[k] <= y && y <= known[k + 1]) { lo = known[k]; hi = known[k + 1]; break; }
    }
    const v0 = arr[idxMap[lo]];
    const v1 = arr[idxMap[hi]];
    arr[i] = hi === lo ? v0 : v0 + ((v1 - v0) * (y - lo)) / (hi - lo);
  }
  return arr;
}

function autoMetricFmt(v) {
  const a = Math.abs(v);
  if (a >= 1000) return fmtInt(v);
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  return v.toFixed(2);
}

/** 解析并构建自定义数据集；失败抛出带中文说明的 Error */
function importCSVToDataset(text) {
  const rows = parseCSVText(text);
  if (rows.length < 2) throw new Error('至少需要一行表头和一行数据');
  const headers = rows[0].map((h) => String(h).trim());
  const roles = headers.map(classifyHeader);
  const dataRows = rows.slice(1).filter((r) => r.some((c) => String(c).trim() !== ''));

  const yearCol = roles.indexOf('year');
  const countryCol = roles.indexOf('country');
  const contCol = roles.indexOf('continent');
  if (yearCol < 0) throw new Error('未识别到年份列（支持列名：year / 年份）');
  if (countryCol < 0) throw new Error('未识别到国家或经济体列（支持列名：country / 国家 / 经济体）');

  const usedCols = {};
  [yearCol, countryCol, contCol].forEach((c) => { if (c >= 0) usedCols[c] = true; });

  // 统计每列数值占比
  const numericRatio = headers.map((_, ci) => {
    let ok = 0;
    let tot = 0;
    dataRows.forEach((r) => {
      const raw = r[ci];
      if (raw !== undefined && String(raw).trim() !== '') {
        tot++;
        if (parseNum(raw) !== null) ok++;
      }
    });
    return { ok, tot, ratio: tot ? ok / tot : 0 };
  });

  const metricCols = []; // {ci, id, def}
  const categoricalCols = [];
  const takeStd = { gdp: -1, life: -1, co2: -1, pop: -1 };
  roles.forEach((role, ci) => {
    if (usedCols[ci]) return;
    if (role === 'gdp' || role === 'life' || role === 'co2' || role === 'pop') {
      if (takeStd[role] < 0 && numericRatio[ci].tot > 0 && numericRatio[ci].ratio >= 0.5) takeStd[role] = ci;
      else categoricalCols.push(headers[ci]);
    }
  });
  const extraDefs = [];
  roles.forEach((role, ci) => {
    if (usedCols[ci] || takeStd.gdp === ci || takeStd.life === ci || takeStd.co2 === ci || takeStd.pop === ci) return;
    if (role === 'year' || role === 'country' || role === 'continent') return;
    if (numericRatio[ci].tot > 0 && numericRatio[ci].ratio >= 0.6) {
      const label = headers[ci] || ('指标' + (extraDefs.length + 1));
      const id = 'x' + extraDefs.length;
      extraDefs.push({
        id, label, short: label, unit: '', log: false, axisTitle: label,
        fmt: autoMetricFmt,
        tick: autoMetricFmt,
        headerIndex: ci
      });
    } else if (headers[ci]) {
      categoricalCols.push(headers[ci]);
    }
  });
  STD_METRIC_DEFS.forEach((d) => {
    if (takeStd[d.id] >= 0) metricCols.push({ ci: takeStd[d.id], id: d.id });
  });
  extraDefs.forEach((d) => metricCols.push({ ci: d.headerIndex, id: d.id }));
  if (!metricCols.length) throw new Error('未识别到数值指标列（如 gdp / life / co2 / pop，或其他数值列）');

  const yearSet = {};
  const countryMap = {};
  const countryOrder = [];
  dataRows.forEach((r) => {
    const yearVal = parseNum(r[yearCol]);
    if (yearVal === null) return;
    const year = Math.round(yearVal);
    if (year < 1000 || year > 3000) return;
    const name = String(r[countryCol] == null ? '' : r[countryCol]).trim();
    if (!name) return;
    const cont = contCol >= 0 && r[contCol] != null && String(r[contCol]).trim() !== '' ? mapContinent(r[contCol]) : 'other';
    let entry = countryMap[name];
    if (!entry) {
      entry = {
        id: 'C' + String(countryOrder.length + 1).padStart(2, '0'),
        name,
        en: '',
        cont,
        values: {},
        events: []
      };
      countryMap[name] = entry;
      countryOrder.push(entry);
    }
    yearSet[year] = true;
    entry.values[year] = entry.values[year] || {};
    metricCols.forEach((mc) => {
      const v = parseNum(r[mc.ci]);
      if (v !== null) entry.values[year][mc.id] = v;
    });
  });
  const years = Object.keys(yearSet).map(Number).sort((a, b) => a - b);
  if (!years.length) throw new Error('没有解析到有效年份（需为 4 位数字年份）');
  if (!countryOrder.length) throw new Error('没有解析到有效经济体名称');

  const countries = countryOrder.map((entry) => {
    const series = {};
    metricCols.forEach((mc) => {
      const pairs = [];
      Object.keys(entry.values).forEach((y) => {
        const v = entry.values[y][mc.id];
        if (v !== undefined) pairs.push([Number(y), v]);
      });
      series[mc.id] = fillSeries(years, pairs);
    });
    return {
      id: entry.id,
      name: entry.name,
      en: entry.en,
      cont: entry.cont,
      series,
      events: []
    };
  });

  // 自动判定额外指标是否采用对数刻度（跨两个数量级且全为正）
  extraDefs.forEach((def) => {
    let mn = Infinity;
    let mx = -Infinity;
    countries.forEach((c) => {
      c.series[def.id].forEach((v) => {
        if (isFinite(v)) { if (v < mn) mn = v; if (v > mx) mx = v; }
      });
    });
    if (mn > 0 && mx / mn > 80) def.log = true;
  });

  const ds = finalizeDataset({
    builtin: false,
    name: '自定义 CSV',
    desc: countryOrder.length + ' 个经济体 · ' + years[0] + '—' + years[years.length - 1] + ' · ' + metricCols.length + ' 项指标',
    years,
    countries,
    extraMetricDefs: extraDefs,
    report: {
      rows: dataRows.length,
      countries: countryOrder.length,
      years: years.length,
      numericCols: metricCols.map((mc) => headers[mc.ci]),
      categoricCols: categoricalCols,
      ignoredCols: categoricalCols.slice()
    }
  });
  return ds;
}

/** 导出当前数据集为长表 CSV */
function datasetToCSV(ds) {
  const metrics = ds.metrics.map((m) => m.id);
  const lines = [['country', 'continent', 'year'].concat(metrics).join(',')];
  const clean = (s) => {
    const str = String(s == null ? '' : s);
    return /[",\n]/.test(str) ? '"' + str.replace(/"/g, '""') + '"' : str;
  };
  const round = (v) => {
    if (!isFinite(v)) return '';
    return String(Math.round(v * 10000) / 10000);
  };
  ds.countries.forEach((c) => {
    ds.years.forEach((y, yi) => {
      const row = [clean(c.name), clean(continentName(c.cont)), y];
      metrics.forEach((mid) => row.push(round(getVal(c, mid, y))));
      lines.push(row.join(','));
    });
  });
  return lines.join('\n');
}

/** 打开 CSV 时填入的示例（3 个经济体、多年份、含额外数值列与类别列） */
const SAMPLE_CSV = [
  'country,continent,year,gdp,life,co2,pop,renewable_share,policy_note',
  '丹麦,欧洲,2000,42000,77.6,9.8,5.3,15,风电起步',
  '丹麦,欧洲,2010,47000,79.3,8.2,5.5,33,风电领跑',
  '丹麦,欧洲,2020,62000,81.2,4.9,5.8,65,海上风电扩张',
  '丹麦,欧洲,2025,73000,82.1,4.1,6.0,78,绿色转型',
  '哥斯达黎加,美洲,2000,11500,77.8,1.4,3.9,80,生态旅游',
  '哥斯达黎加,美洲,2010,15800,79.3,1.6,4.6,92,可再生能源',
  '哥斯达黎加,美洲,2020,22500,80.2,1.5,5.1,99,碳中和路线图',
  '哥斯达黎加,美洲,2025,27500,80.8,1.5,5.2,99,森林覆盖率恢复',
  '卢旺达,非洲,2000,700,51.0,0.08,8.1,55,战后重建',
  '卢旺达,非洲,2010,1300,60.5,0.12,10.6,68,禁止塑料袋',
  '卢旺达,非洲,2020,2300,66.5,0.16,13.0,75,绿色基金',
  '卢旺达,非洲,2025,3100,68.2,0.18,14.4,82,电动摩托推广'
].join('\n');