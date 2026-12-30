/**
 * 作品核心编排配置：篇章划分、诗性文案、统一美术色板与视频导出节奏曲线
 */

export const PALETTE = {
  obsidian: 0x07090b,
  obsidianMid: 0x0d1217,
  siliconDark: 0x11181f,
  titanium: 0x9aa6b0,
  titaniumDark: 0x2a333c,
  emerald: 0x76e649,
  emeraldBright: 0xb6ff88,
  copperGold: 0xd9a25f,
  copperBright: 0xf6d5a3,
  coolantIce: 0x48b8d8,
  coolantWarm: 0xe87846,
  ivory: 0xecefe9,
};

export const EXPORT_DURATION_SEC = 64;

/**
 * 8 个连续篇章（总纵向滚动 20 屏），起止区间覆盖 [0, 1]
 * 每章仅包含编号、标题与一两句克制的诗性文字，绝不出现参数表或仪表读数
 */
export const CHAPTERS = [
  {
    id: 'monolith',
    index: '01',
    start: 0.0,
    end: 0.14,
    anchor: 0.025,
    align: 'bottom-left',
    numeral: 'B200',
    title: '双生之硅',
    subtitle: '两枚晶粒并置为一枚心智。层叠封装在光中拆解，电路版图渐次亮成无垠的夜城。',
    hint: '拖动可环视雕塑 · 拆解与剖切随时介入',
    controls: ['explode', 'clip', 'view'],
  },
  {
    id: 'swarm',
    index: '02',
    start: 0.14,
    end: 0.27,
    anchor: 0.185,
    align: 'top-left',
    numeral: '02',
    title: '千核织群',
    subtitle: '尺度逐级坠入晶粒深处。一道完整命题被切作万千微片，在并行阵列里同时苏醒。',
    hint: '光标所经之处，计算阵列随之共振',
    controls: ['view', 'clip'],
  },
  {
    id: 'flow',
    index: '03',
    start: 0.27,
    end: 0.40,
    anchor: 0.33,
    align: 'bottom-right',
    numeral: '03',
    title: '光脉潮汐',
    subtitle: '数据自显存高塔沿中介层涌入缓存与核心。供给枯竭时整城沉暗，洪流抵达处万象通明。',
    hint: '可切换供给闸门，感受空等与满载之别',
    controls: ['bandwidth', 'explode', 'view'],
  },
  {
    id: 'precision',
    index: '04',
    start: 0.40,
    end: 0.54,
    anchor: 0.47,
    align: 'top-left',
    numeral: '04',
    title: '微缩版画',
    subtitle: '色阶随位宽逐层剥落成粗砺版画，轮廓犹存；微块各自校准尺度，细节在极简之中重获清明。',
    hint: '滑动精度阶梯或拖动透视分割线，即时比照微缩放',
    controls: ['precision'],
  },
  {
    id: 'tensor',
    index: '05',
    start: 0.54,
    end: 0.68,
    anchor: 0.605,
    align: 'bottom-left',
    numeral: '05',
    title: '经纬凝思',
    subtitle: '张量核心展开为纵横交织的光之织机。一句低语碎作词元穿行层间，织出全新的回答。',
    hint: '可更换输入词种，观看不同语义的层间织造',
    controls: ['seed', 'view'],
  },
  {
    id: 'interconnect',
    index: '06',
    start: 0.68,
    end: 0.80,
    anchor: 0.74,
    align: 'top-right',
    numeral: '06',
    title: '八芯同频',
    subtitle: '高速光铜链路将多枚晶粒缝合为同一躯体。算力分流八方又沿脊线归流，合入液冷计算刀片。',
    hint: '拖动可俯察互联拓扑，剖切可透视内部流道',
    controls: ['clip', 'view'],
  },
  {
    id: 'cathedral',
    index: '07',
    start: 0.80,
    end: 0.92,
    anchor: 0.86,
    align: 'bottom-left',
    numeral: '72',
    title: '巨构圣殿',
    subtitle: '刀片滑入整机柜，背板铜脊织成七十二芯巨脑。金脉输电，冰蓝液冷循迹携走炽热，列阵成城。',
    hint: '切换热场显影，可凝视整机柜的冷热循环',
    controls: ['view', 'clip'],
  },
  {
    id: 'return',
    index: '08',
    start: 0.92,
    end: 1.0,
    anchor: 0.985,
    align: 'center-bottom',
    numeral: '',
    title: '',
    subtitle: '',
    hint: '',
    controls: [],
  },
];

/**
 * 第五章交互式诗性推理词种：输入句 -> 拆解词元 -> 输出句
 */
export const INFERENCE_SEEDS = [
  {
    id: 0,
    label: '硅夜',
    input: '光落在硅的夜里',
    tokens: ['光', '落', '在', '硅', '的', '夜', '里'],
    output: '万亿微光织成答案',
    outTokens: ['万', '亿', '微', '光', '织', '成', '答', '案'],
    hueShift: 0.0,
  },
  {
    id: 1,
    label: '星阵',
    input: '星河折叠成矩阵',
    tokens: ['星', '河', '折', '叠', '成', '矩', '阵'],
    output: '秩序在经纬间苏醒',
    outTokens: ['秩', '序', '在', '经', '纬', '间', '苏', '醒'],
    hueShift: 0.14,
  },
  {
    id: 2,
    label: '沙思',
    input: '沉默的沙开始思考',
    tokens: ['沉', '默', '的', '沙', '开', '始', '思', '考'],
    output: '一粒石英映出世界',
    outTokens: ['一', '粒', '石', '英', '映', '出', '世', '界'],
    hueShift: -0.09,
  },
];

/**
 * 严格单调递增的视频导出节奏映射：u ∈ [0, 1] -> progress ∈ [0, 1]
 * 在视觉细节丰沛处自然放缓，在尺度穿行处流畅提速，全程不停顿
 */
const PACING_KNOTS = [
  [0.00, 0.000], // 开场定格进入
  [0.06, 0.045], // 封装环视与拆解
  [0.14, 0.115], // 夜城版图与接缝
  [0.19, 0.155], // 尺度坠入 GPC
  [0.27, 0.255], // 千核织群爆发
  [0.34, 0.315], // 数据空等暗态
  [0.42, 0.395], // 满载潮汐爆发
  [0.50, 0.465], // 精度降阶至版画
  [0.58, 0.535], // 微缩放重获清晰
  [0.65, 0.605], // 张量经纬织机
  [0.72, 0.675], // AI 推理词元生成
  [0.80, 0.785], // HGX 八芯互联与 GB200 刀片
  [0.89, 0.885], // NVL72 整机柜与冷热循环
  [0.94, 0.930], // 数据中心圣殿远景
  [1.00, 1.000], // 疾速收回至原初芯片
];

export function mapExportTimeToProgress(u) {
  const x = Math.max(0, Math.min(1, u));
  for (let i = 0; i < PACING_KNOTS.length - 1; i++) {
    const [x0, y0] = PACING_KNOTS[i];
    const [x1, y1] = PACING_KNOTS[i + 1];
    if (x <= x1) {
      const local = (x - x0) / Math.max(1e-6, x1 - x0);
      // 温和三次混合：保留严格单调正向速度，消除折点突变
      const smooth = local * 0.72 + (local * local * (3 - 2 * local)) * 0.28;
      return y0 + (y1 - y0) * smooth;
    }
  }
  return 1;
}

export function getChapterForProgress(p) {
  for (let i = 0; i < CHAPTERS.length; i++) {
    const c = CHAPTERS[i];
    if (p >= c.start && (p < c.end || i === CHAPTERS.length - 1)) {
      return { chapter: c, index: i, local: Math.max(0, Math.min(1, (p - c.start) / Math.max(1e-6, c.end - c.start))) };
    }
  }
  return { chapter: CHAPTERS[0], index: 0, local: 0 };
}

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function rangeProgress(p, a, b) {
  return clamp((p - a) / Math.max(1e-6, b - a), 0, 1);
}
