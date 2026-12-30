/**
 * 批判内核矢量线条图引擎 — 对应 docs/plan.md 中的 `(线条图 (批判内核 解释))`
 *
 * 视觉语言：
 * - 极简观念插画（《纽约客》栏目插画 × 包豪斯 / 蒙德里安几何构成）
 * - 画布边界固定 280 × 112，全部有效图形坐标严格落在安全区 [12, 268] × [8, 104] 内
 * - 主线条使用粉笔灰/墨色（1.6–1.8px 圆端圆角），辅助构造线使用柔和虚线，克制点缀蒙德里安三原色
 */

import { createSeededRandom } from './runtime.js';

export const LINE_ART_BOUNDS = Object.freeze({
  width: 280,
  height: 112,
});

const SAFE_BOUNDS = Object.freeze({
  minX: 12,
  maxX: 268,
  minY: 8,
  maxY: 104,
});

const DEFAULT_PALETTE = Object.freeze({
  ink: '#3A3D42',
  muted: '#8F939A',
  accentPrimary: '#C93B32',
  accentSecondary: '#E0B23A',
  accentTertiary: '#2E5B9A',
});

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveColor(value, fallback) {
  if (typeof value === 'string' && value.trim().length > 0) {
    return escapeAttr(value.trim());
  }
  return fallback;
}

function normalizePalette(palette = {}) {
  const src = palette && typeof palette === 'object' ? palette : {};
  return {
    ink: resolveColor(src.ink, DEFAULT_PALETTE.ink),
    muted: resolveColor(src.muted, DEFAULT_PALETTE.muted),
    accentPrimary: resolveColor(src.accentPrimary, DEFAULT_PALETTE.accentPrimary),
    accentSecondary: resolveColor(src.accentSecondary, DEFAULT_PALETTE.accentSecondary),
    accentTertiary: resolveColor(src.accentTertiary, DEFAULT_PALETTE.accentTertiary),
  };
}

function fmt(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  return Number(num.toFixed(2)).toString();
}

function clampX(x, pad = 0) {
  const n = Number(x);
  if (!Number.isFinite(n)) return LINE_ART_BOUNDS.width / 2;
  return Math.min(SAFE_BOUNDS.maxX - pad, Math.max(SAFE_BOUNDS.minX + pad, n));
}

function clampY(y, pad = 0) {
  const n = Number(y);
  if (!Number.isFinite(n)) return LINE_ART_BOUNDS.height / 2;
  return Math.min(SAFE_BOUNDS.maxY - pad, Math.max(SAFE_BOUNDS.minY + pad, n));
}

function wrapMotif(motifId, innerElements) {
  return [
    `<g class="line-art-motif" data-motif="${escapeAttr(motifId)}" stroke-linecap="round" stroke-linejoin="round">`,
    ...innerElements.map((line) => `  ${line}`),
    '</g>',
  ].join('\n');
}

/**
 * 14 种经典讽刺观念母题清单
 */
export const LINE_ART_MOTIFS = Object.freeze([
  Object.freeze({
    id: 'blade-anesthetic',
    label: '涂药之刃',
    description: '斜置极简剑刃与飘落止痛微粒，隐喻刺向他人时在剑刃上撒止痛药的委婉。',
  }),
  Object.freeze({
    id: 'hamster-wheel',
    label: '无尽滚轮',
    description: '支架滚轮、循环动线与奔跑微点，隐喻原地加速消耗的内卷与过劳。',
  }),
  Object.freeze({
    id: 'pie-in-sky',
    label: '悬空画饼',
    description: '虚线高悬的几何大饼与下方仰望伸手，隐喻触不可及的愿景与画饼。',
  }),
  Object.freeze({
    id: 'mask-mirror',
    label: '镜面假面',
    description: '悬丝温润面具对望镜中锯齿波纹，隐喻体面表象下的紧绷与失真。',
  }),
  Object.freeze({
    id: 'cage-halo',
    label: '光环囚笼',
    description: '规整竖栅牢笼圈住静默几何飞鸟，笼顶高悬金色光环，隐喻被美化的规训与福报。',
  }),
  Object.freeze({
    id: 'hourglass-coin',
    label: '沙漏换币',
    description: '沙漏倾泻微粒并在底座凝成堆叠筹码，隐喻拿时间与青春零卖换薪。',
  }),
  Object.freeze({
    id: 'labyrinth-ladder',
    label: '闭环阶梯',
    description: '步步攀升的阶梯弯折成封闭圆环与微锁拱门，隐喻原地兜圈的闭环迷宫。',
  }),
  Object.freeze({
    id: 'balloon-needle',
    label: '针尖气球',
    description: '轻盈气球缓缓飘向平置锐利缝衣针，隐喻一触即破的焦虑与泡沫。',
  }),
  Object.freeze({
    id: 'scale-imbalance',
    label: '失衡天平',
    description: '微小实心方块轻松压沉空心巨云，隐喻轻重倒置的公平、妥协与格局。',
  }),
  Object.freeze({
    id: 'puppet-strings',
    label: '提线自由',
    description: '倾斜操偶十字架垂下细丝，牵引翩然起舞的菱形偶人，隐喻被编排的自由。',
  }),
  Object.freeze({
    id: 'bridge-abyss',
    label: '深渊走索',
    description: '悬崖两岸遥遥相对，细索横跨静默深渊与中央微点平衡，隐喻脆弱的关系与沟通。',
  }),
  Object.freeze({
    id: 'spotlight-shadow',
    label: '聚光巨影',
    description: '斜射聚光照亮微小立方体，背后投出夸张宏伟的王冠巨影，隐喻包装与虚张声势。',
  }),
  Object.freeze({
    id: 'echo-megaphone',
    label: '回音扩音器',
    description: '扩音器发射同心声波却兜转回涌至原点微耳，隐喻自说自话的舆论回音室。',
  }),
  Object.freeze({
    id: 'paper-crown',
    label: '纸折王冠',
    description: '规整折纸王冠轻安于平缓软垫之上，隐喻松弛退场、谦虚与体面尊严。',
  }),
]);

const MOTIF_META_BY_ID = new Map(LINE_ART_MOTIFS.map((item) => [item.id, item]));

/**
 * 各母题关键词权重表（exactWords 精准直击，coreWords 强关联，cueWords 意象/解释关联）
 */
const MOTIF_KEYWORD_RULES = Object.freeze([
  {
    id: 'blade-anesthetic',
    exactWords: ['委婉', '含蓄', '客套', '话术', '阴阳怪气', '婉拒', '笑里藏刀', '得体'],
    coreWords: ['委婉', '含蓄', '客套', '话术', '阴阳', '糖衣', '礼貌', '婉转'],
    cueWords: ['剑刃', '止痛药', '麻醉', '刀刃', '锋利', '刺向', '温柔刀', '扎心', '包糖', '利刃'],
  },
  {
    id: 'hamster-wheel',
    exactWords: ['内卷', '加班', '努力', '奋斗', '996', '007', '过劳', '拼命', '鸡娃'],
    coreWords: ['内卷', '加班', '努力', '奋斗', '消耗', '忙碌', '冲刺', '奔跑', '卷王'],
    cueWords: ['滚轮', '跑步机', '原地', '打转', '越跑越快', '停不下', '徒劳', '透支', '加速'],
  },
  {
    id: 'pie-in-sky',
    exactWords: ['画饼', '赋能', '愿景', '蓝图', '期权', '情怀', '抓手', '使命', '空头支票'],
    coreWords: ['画饼', '赋能', '愿景', '梦想', '口号', '未来', '生态', '展望'],
    cueWords: ['大饼', '悬空', '够不着', '触不可及', '充饥', '空中楼阁', '许诺', '虚无', '画大饼'],
  },
  {
    id: 'mask-mirror',
    exactWords: ['体面', '情商', '人设', '成熟', '面子', '伪装', '高情商', '懂事', '克制'],
    coreWords: ['体面', '情商', '人设', '成熟', '虚伪', '优雅', '表面', '社交', '情绪价值'],
    cueWords: ['面具', '镜子', '假面', '微笑', '表演', '扮演', '隐藏', '表里', '绷住', '镜像'],
  },
  {
    id: 'cage-halo',
    exactWords: ['自律', '福报', '稳定', '编制', '铁饭碗', '规训', '正能量', '顺从'],
    coreWords: ['自律', '福报', '稳定', '规矩', '听话', '安全感', '服从', '标准答案'],
    cueWords: ['牢笼', '笼子', '鸟笼', '光环', '枷锁', '驯化', '自我剥削', '美化', '圈养', '困住'],
  },
  {
    id: 'hourglass-coin',
    exactWords: ['打工', '打工人', '拖延', '拖延症', '青春', '社畜', '牛马', '通勤', '熬夜'],
    coreWords: ['打工', '拖延', '青春', '工资', '薪水', '时间', '中年', '退休', '房贷', '赚钱'],
    cueWords: ['沙漏', '硬币', '筹码', '换钱', '出卖时间', '倒计时', '耗尽', '廉价', '工钱'],
  },
  {
    id: 'labyrinth-ladder',
    exactWords: ['职场', '对齐', '闭环', '考公', '上岸', '复盘', '拉通', '颗粒度', 'kpi', 'okr'],
    coreWords: ['职场', '对齐', '闭环', '考公', '晋升', '汇报', '开会', '流程', '考核', '管理'],
    cueWords: ['迷宫', '阶梯', '兜圈', '锁死', '拱门', '层级', '绕圈', '出口', '晋级', '路径'],
  },
  {
    id: 'balloon-needle',
    exactWords: ['焦虑', '网红', '泡沫', '内耗', '攀比', '风口', '爆款', '热搜', '崩盘'],
    coreWords: ['焦虑', '网红', '泡沫', '流量', '恐慌', '虚荣', '膨胀', '炒作'],
    cueWords: ['气球', '针尖', '缝衣针', '刺破', '一触即破', '紧绷', '吹大', '脆弱', '戳穿', '爆炸'],
  },
  {
    id: 'scale-imbalance',
    exactWords: ['格局', '优化', '妥协', '公平', '裁员', '双赢', '奉献', '大局', '吃亏'],
    coreWords: ['格局', '优化', '妥协', '公平', '毕业', '代价', '平等', '宽容', '牺牲', '让步'],
    cueWords: ['天平', '失衡', '倾斜', '砝码', '不公', '不对等', '单方面', '轻重', '牺牲品'],
  },
  {
    id: 'puppet-strings',
    exactWords: ['自由', '消费主义', '算法', '种草', '财务自由', '盲盒', '剁手', '潮流'],
    coreWords: ['自由', '消费', '算法', '推荐', '独立', '选择', '个性', '精致', '营销', '洗脑'],
    cueWords: ['提线', '木偶', '操控', '牵引', '丝线', '遥控', '剧本', '诱饵', '牵着鼻子', '起舞'],
  },
  {
    id: 'bridge-abyss',
    exactWords: ['沟通', '恋爱', '婚姻', '爱情', '暧昧', '相亲', '分手', '亲密', '信任'],
    coreWords: ['沟通', '恋爱', '婚姻', '友情', '关系', '陪伴', '边界', '理解'],
    cueWords: ['深渊', '悬崖', '钢丝', '走索', '鸿沟', '跨越', '平衡', '失足', '隔阂', '试探'],
  },
  {
    id: 'spotlight-shadow',
    exactWords: ['创新', '沉淀', '朋友圈', '包装', '简历', '镀金', '方法论', '人脉', '微创新'],
    coreWords: ['创新', '沉淀', '朋友圈', '高光', '大师', '专家', '精英', '叙事', '炫耀', '作秀', '颠覆'],
    cueWords: ['聚光灯', '巨影', '影子', '投影', '放大', '虚张声势', '舞台', '夸大', '光鲜', '滤镜'],
  },
  {
    id: 'echo-megaphone',
    exactWords: ['舆论', 'ppt', '建议', '专家建议', '公关', '鸡汤', '说教', '爹味', '宣传'],
    coreWords: ['舆论', 'ppt', '建议', '热议', '发言', '声明', '发声', '吐槽', '辩论', '指导'],
    cueWords: ['扩音器', '喇叭', '回音', '回声', '自说自话', '喧哗', '噪音', '传声筒', '耳朵', '空洞'],
  },
  {
    id: 'paper-crown',
    exactWords: ['躺平', '谦虚', '尊严', '摆烂', '佛系', '摸鱼', '松弛感', '松弛', '咸鱼'],
    coreWords: ['躺平', '谦虚', '尊严', '知足', '低调', '淡泊', '认命', '自嘲', '休息'],
    cueWords: ['纸冠', '王冠', '折纸', '软垫', '枕头', '放下', '加冕', '轻飘', '虚名', '退场'],
  },
]);

/**
 * 根据词汇、解释与批判内核智能匹配最契合的 14 种经典线条图母题之一
 */
export function inferMotifFromText(word, explanation = '', critiqueCore = '') {
  const normWord = String(word ?? '').trim().toLowerCase();
  const normCritique = String(critiqueCore ?? '').trim().toLowerCase();
  const normExplanation = String(explanation ?? '').trim().toLowerCase();

  let bestId = null;
  let bestScore = 0;

  for (const rule of MOTIF_KEYWORD_RULES) {
    let score = 0;

    for (const kw of rule.exactWords) {
      if (normWord && normWord === kw) {
        score += 18;
      } else if (normWord && normWord.includes(kw)) {
        score += 10;
      }
      if (normCritique && normCritique.includes(kw)) {
        score += 5;
      }
      if (normExplanation && normExplanation.includes(kw)) {
        score += 3;
      }
    }

    for (const kw of rule.coreWords) {
      if (normWord && normWord.includes(kw)) {
        score += 7;
      }
      if (normCritique && normCritique.includes(kw)) {
        score += 4;
      }
      if (normExplanation && normExplanation.includes(kw)) {
        score += 2;
      }
    }

    for (const kw of rule.cueWords) {
      if (normWord && normWord.includes(kw)) {
        score += 4;
      }
      if (normCritique && normCritique.includes(kw)) {
        score += 4;
      }
      if (normExplanation && normExplanation.includes(kw)) {
        score += 3;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestId = rule.id;
    }
  }

  if (bestId && bestScore > 0) {
    return bestId;
  }

  const seedText = `${normWord}|${normCritique}|${normExplanation}` || 'hanyu-xinjie';
  const rng = createSeededRandom(seedText);
  const idx = Math.floor(rng() * LINE_ART_MOTIFS.length);
  return LINE_ART_MOTIFS[idx].id;
}

/* ============================================================================
 * 14 种经典批判内核矢量母题渲染器（所有坐标严格位于 [12, 268] × [8, 104]）
 * ============================================================================ */

function renderBladeAnesthetic(p) {
  return wrapMotif('blade-anesthetic', [
    // 静默建筑基准虚线
    `<line x1="46" y1="95" x2="234" y2="95" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.65" fill="none"/>`,
    `<circle cx="46" cy="95" r="1.6" fill="${p.muted}" opacity="0.65"/>`,
    `<circle cx="234" cy="95" r="1.6" fill="${p.muted}" opacity="0.65"/>`,
    // 飘落止痛微粒的细腻轨迹虚线
    `<line x1="146" y1="12" x2="146" y2="19" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 3" opacity="0.7" fill="none"/>`,
    `<line x1="176" y1="10" x2="176" y2="16" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 3" opacity="0.7" fill="none"/>`,
    `<line x1="126" y1="30" x2="126" y2="39" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 3" opacity="0.65" fill="none"/>`,
    // 斜置极简剑柄与配重球
    `<circle cx="65" cy="84" r="3.8" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<line x1="68.5" y1="82.7" x2="98" y2="72" stroke="${p.ink}" stroke-width="1.8" fill="none"/>`,
    `<line x1="76" y1="77.2" x2="78.8" y2="81.8" stroke="${p.muted}" stroke-width="1.1" fill="none"/>`,
    `<line x1="84" y1="74.3" x2="86.8" y2="78.9" stroke="${p.muted}" stroke-width="1.1" fill="none"/>`,
    // 简约十字护手 + 蒙德里安蓝圆点
    `<line x1="92.5" y1="57.5" x2="103.5" y2="86.5" stroke="${p.ink}" stroke-width="1.8" fill="none"/>`,
    `<circle cx="98" cy="72" r="2.6" fill="${p.accentTertiary}"/>`,
    // 修长锥形剑身与中脊线
    `<path d="M 97.4 64.3 L 194 31.2 L 218 28 L 197.8 41.6 L 102.6 78.3 Z" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<line x1="104" y1="69.8" x2="200" y2="34.8" stroke="${p.muted}" stroke-width="1.05" fill="none"/>`,
    // 刃尖锋利朱红高光与刺芒微点
    `<line x1="170" y1="39.4" x2="218" y2="28" stroke="${p.accentPrimary}" stroke-width="1.9" fill="none"/>`,
    `<circle cx="225" cy="25.5" r="2.1" fill="${p.accentPrimary}"/>`,
    // 漂浮的止痛药液滴（钴蓝主滴、暖黄微滴、落刃透明滴）
    `<path d="M 146 21 C 149.8 27.2 151 30.8 151 33.2 C 151 36.2 148.8 38.4 146 38.4 C 143.2 38.4 141 36.2 141 33.2 C 141 30.8 142.2 27.2 146 21 Z" stroke="${p.ink}" stroke-width="1.45" fill="none"/>`,
    `<circle cx="146" cy="33.4" r="2.3" fill="${p.accentTertiary}"/>`,
    `<path d="M 176 17 C 178.6 21.3 179.4 23.6 179.4 25.4 C 179.4 27.4 177.9 28.9 176 28.9 C 174.1 28.9 172.6 27.4 172.6 25.4 C 172.6 23.6 173.4 21.3 176 17 Z" fill="${p.accentSecondary}" stroke="${p.ink}" stroke-width="1.2"/>`,
    `<path d="M 126 41 C 128.4 45 129.2 47.2 129.2 48.8 C 129.2 50.6 127.8 52 126 52 C 124.2 52 122.8 50.6 122.8 48.8 C 122.8 47.2 123.6 45 126 41 Z" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    // 药剂微光十字星芒
    `<path d="M 162 13.5 L 162 20.5 M 158.5 17 L 165.5 17" stroke="${p.accentPrimary}" stroke-width="1.45" fill="none"/>`,
    `<path d="M 195 16 L 195 21.5 M 192.2 18.8 L 197.8 18.8" stroke="${p.ink}" stroke-width="1.25" fill="none"/>`,
    `<path d="M 131 22.5 L 131 27.5 M 128.5 25 L 133.5 25" stroke="${p.muted}" stroke-width="1.15" fill="none"/>`,
  ]);
}

function renderHamsterWheel(p) {
  return wrapMotif('hamster-wheel', [
    // 建筑感底座与左置悬臂轴架
    `<line x1="70" y1="95" x2="210" y2="95" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<line x1="120" y1="95" x2="160" y2="95" stroke="${p.accentSecondary}" stroke-width="2.6" fill="none"/>`,
    `<path d="M 88 95 L 88 52 L 134.5 52" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<circle cx="88" cy="52" r="2.3" fill="${p.accentTertiary}"/>`,
    // 滚轮外环、虚线内踏道与纤细辐条
    `<circle cx="140" cy="52" r="36" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<circle cx="140" cy="52" r="29" stroke="${p.muted}" stroke-width="1.15" stroke-dasharray="3 4" fill="none"/>`,
    `<line x1="140" y1="23" x2="140" y2="46.5" stroke="${p.muted}" stroke-width="1.0" opacity="0.65" fill="none"/>`,
    `<line x1="115" y1="37.5" x2="135.2" y2="49.2" stroke="${p.muted}" stroke-width="1.0" opacity="0.65" fill="none"/>`,
    `<line x1="165" y1="37.5" x2="144.8" y2="49.2" stroke="${p.muted}" stroke-width="1.0" opacity="0.65" fill="none"/>`,
    `<line x1="115" y1="66.5" x2="135.2" y2="54.8" stroke="${p.muted}" stroke-width="1.0" opacity="0.65" fill="none"/>`,
    `<line x1="140" y1="57.5" x2="140" y2="66" stroke="${p.muted}" stroke-width="1.0" opacity="0.55" fill="none"/>`,
    // 中心轴毂
    `<circle cx="140" cy="52" r="5.5" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<circle cx="140" cy="52" r="2.2" fill="${p.accentTertiary}"/>`,
    // 滚轮内前倾狂奔的极简几何跑者（向右攀跑，驱动滚轮顺时针旋转）
    `<circle cx="157" cy="63.5" r="3.4" fill="${p.accentPrimary}"/>`,
    `<line x1="154.6" y1="67.5" x2="148.5" y2="74.5" stroke="${p.ink}" stroke-width="1.7" fill="none"/>`,
    `<path d="M 148.5 74.5 L 155.5 75.5 L 160.2 71.2" stroke="${p.ink}" stroke-width="1.55" fill="none"/>`,
    `<path d="M 148.5 74.5 L 142.2 78.2 L 136.8 76.2" stroke="${p.ink}" stroke-width="1.55" fill="none"/>`,
    `<path d="M 152.5 69.8 L 158.8 70.6 M 152.5 69.8 L 146.5 68.2" stroke="${p.ink}" stroke-width="1.4" fill="none"/>`,
    // 跑者身后的微促速度线
    `<line x1="129" y1="73" x2="134" y2="73" stroke="${p.muted}" stroke-width="1.05" fill="none"/>`,
    `<line x1="131" y1="77" x2="135" y2="77" stroke="${p.muted}" stroke-width="1.05" fill="none"/>`,
    // 顺时针循环动线弧（物理方向准确：上弧向右、右弧向下）
    `<path d="M 116 17 Q 140 9.5 164 17" stroke="${p.ink}" stroke-width="1.35" stroke-dasharray="4 3" fill="none"/>`,
    `<path d="M 160.5 13.8 L 164.8 17.2 L 159.5 18.8" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    `<path d="M 183 34 Q 192 52 183 70" stroke="${p.accentSecondary}" stroke-width="1.65" fill="none"/>`,
    `<path d="M 181 65.5 L 182.8 70.6 L 186.8 67.2" stroke="${p.accentSecondary}" stroke-width="1.6" fill="none"/>`,
    `<path d="M 190 42 Q 196 52 190 62" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="2 3" opacity="0.7" fill="none"/>`,
  ]);
}

function renderPieInSky(p) {
  return wrapMotif('pie-in-sky', [
    // 顶部极简几何云与悬挂锚点
    `<path d="M 112 23 L 172 23 C 176.8 23 179.5 19.6 177.8 16 C 176.2 13 172.4 12.6 169 14 C 166.4 10.4 159.5 9.8 154.6 12 C 150.2 9.5 141.6 9.8 138.6 14 C 133.6 11.6 126.2 13 124.8 17.2 C 119.4 16.4 114.6 19.2 112 23 Z" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<circle cx="140" cy="23" r="2.2" fill="${p.accentTertiary}"/>`,
    `<line x1="140" y1="25.2" x2="140" y2="34" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    // 悬空虚线大饼（右上 1/4 金色扇形微移突出，形成视觉机智）
    `<circle cx="140" cy="50" r="16" stroke="${p.ink}" stroke-width="1.7" stroke-dasharray="4 3.2" fill="none"/>`,
    `<line x1="124" y1="50" x2="140" y2="50" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="2 3" fill="none"/>`,
    `<line x1="140" y1="50" x2="140" y2="66" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="2 3" fill="none"/>`,
    `<line x1="140" y1="50" x2="128.7" y2="61.3" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 3" fill="none"/>`,
    `<path d="M 142.5 47.5 L 142.5 33.5 C 150.23 33.5 156.5 39.77 156.5 47.5 Z" fill="${p.accentSecondary}" stroke="${p.ink}" stroke-width="1.45"/>`,
    // 虚幻星芒点缀
    `<path d="M 111 41.5 L 111 46.5 M 108.5 44 L 113.5 44" stroke="${p.accentPrimary}" stroke-width="1.4" fill="none"/>`,
    `<circle cx="171" cy="41" r="2.1" fill="${p.accentTertiary}"/>`,
    // 触不可及的微妙空隙提示点
    `<circle cx="140" cy="70.5" r="1.1" fill="${p.muted}"/>`,
    `<circle cx="140" cy="74.5" r="1.1" fill="${p.muted}"/>`,
    // 地面虚线与徒劳上伸的极简几何之手
    `<line x1="56" y1="98" x2="224" y2="98" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.7" fill="none"/>`,
    `<line x1="140" y1="98" x2="140" y2="87" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<path d="M 133.5 85.5 Q 140 89.2 146.5 85.5" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<line x1="133.5" y1="85.5" x2="130.5" y2="79.5" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<line x1="140" y1="87" x2="140" y2="77.8" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<line x1="146.5" y1="85.5" x2="149.5" y2="79.5" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    // 两侧仰望上升辅助箭头，均衡构图
    `<path d="M 96 92 L 96 82 M 92.5 85.5 L 96 81.5 L 99.5 85.5" stroke="${p.muted}" stroke-width="1.15" opacity="0.75" fill="none"/>`,
    `<path d="M 184 92 L 184 82 M 180.5 85.5 L 184 81.5 L 187.5 85.5" stroke="${p.muted}" stroke-width="1.15" opacity="0.75" fill="none"/>`,
  ]);
}

function renderMaskMirror(p) {
  return wrapMotif('mask-mirror', [
    // 水平镜像视线虚线
    `<line x1="117" y1="38" x2="163" y2="38" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 4" opacity="0.6" fill="none"/>`,
    `<line x1="117" y1="74" x2="163" y2="74" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 4" opacity="0.6" fill="none"/>`,
    // 中央竖直镜面轴线、底座与反光斜纹
    `<line x1="140" y1="16" x2="140" y2="97" stroke="${p.ink}" stroke-width="1.8" fill="none"/>`,
    `<line x1="122" y1="97" x2="158" y2="97" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<circle cx="140" cy="14" r="2.6" fill="${p.accentTertiary}"/>`,
    `<line x1="136" y1="28" x2="144" y2="22" stroke="${p.muted}" stroke-width="1.1" fill="none"/>`,
    `<line x1="136" y1="85" x2="144" y2="79" stroke="${p.muted}" stroke-width="1.1" fill="none"/>`,
    // 左侧：丝带垂悬的温润剧场假面
    `<line x1="78" y1="14" x2="106" y2="14" stroke="${p.muted}" stroke-width="1.1" fill="none"/>`,
    `<line x1="92" y1="14" x2="92" y2="29" stroke="${p.ink}" stroke-width="1.3" fill="none"/>`,
    `<circle cx="92" cy="29" r="2.3" fill="${p.accentSecondary}"/>`,
    `<ellipse cx="92" cy="56" rx="22" ry="27" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<path d="M 80.5 51 Q 84.5 47.5 88.5 51" stroke="${p.ink}" stroke-width="1.55" fill="none"/>`,
    `<path d="M 95.5 51 Q 99.5 47.5 103.5 51" stroke="${p.ink}" stroke-width="1.55" fill="none"/>`,
    `<path d="M 84 67 Q 92 73 100 67" stroke="${p.ink}" stroke-width="1.55" fill="none"/>`,
    `<circle cx="104.5" cy="60.5" r="2.1" fill="${p.accentSecondary}"/>`,
    // 右侧：镜中失真轮廓与朱红锯齿焦虑波纹
    `<ellipse cx="188" cy="56" rx="22" ry="27" stroke="${p.muted}" stroke-width="1.15" stroke-dasharray="3 4" fill="none"/>`,
    `<path d="M 177 39 L 183.5 42.5 M 199 39 L 192.5 42.5" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    `<path d="M 163 56 L 172 56 L 177 43 L 183 69 L 189 39 L 195 72 L 201 48 L 205 56 L 214 56" stroke="${p.accentPrimary}" stroke-width="1.8" fill="none"/>`,
    `<path d="M 175 49 L 181 62 L 188 46 L 195 64 L 201 53" stroke="${p.ink}" stroke-width="1.1" opacity="0.6" fill="none"/>`,
  ]);
}

function renderCageHalo(p) {
  return wrapMotif('cage-halo', [
    // 两侧建筑平衡虚线，营造呼吸感
    `<line x1="74" y1="42" x2="74" y2="88" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="3 4" opacity="0.55" fill="none"/>`,
    `<line x1="206" y1="42" x2="206" y2="88" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="3 4" opacity="0.55" fill="none"/>`,
    // 笼顶高悬的金色几何光环与微芒
    `<ellipse cx="140" cy="19" rx="26" ry="6.2" stroke="${p.accentSecondary}" stroke-width="2.0" fill="none"/>`,
    `<ellipse cx="140" cy="19" rx="20.5" ry="3.8" stroke="${p.ink}" stroke-width="0.95" opacity="0.45" fill="none"/>`,
    `<line x1="140" y1="9.5" x2="140" y2="11.8" stroke="${p.accentSecondary}" stroke-width="1.35" fill="none"/>`,
    `<line x1="122" y1="10.5" x2="124" y2="12.5" stroke="${p.accentSecondary}" stroke-width="1.35" fill="none"/>`,
    `<line x1="158" y1="10.5" x2="156" y2="12.5" stroke="${p.accentSecondary}" stroke-width="1.35" fill="none"/>`,
    // 极简拱顶鸟笼与规整竖栅
    `<circle cx="140" cy="30" r="2.1" stroke="${p.ink}" stroke-width="1.3" fill="none"/>`,
    `<path d="M 102 96 L 102 52 C 102 36 118 32 140 32 C 162 32 178 36 178 52 L 178 96 Z" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<line x1="86" y1="96" x2="194" y2="96" stroke="${p.ink}" stroke-width="1.7" fill="none"/>`,
    `<line x1="102" y1="52" x2="178" y2="52" stroke="${p.ink}" stroke-width="1.25" fill="none"/>`,
    `<line x1="114" y1="38.5" x2="114" y2="96" stroke="${p.ink}" stroke-width="1.15" opacity="0.8" fill="none"/>`,
    `<line x1="127" y1="33.8" x2="127" y2="96" stroke="${p.ink}" stroke-width="1.15" opacity="0.8" fill="none"/>`,
    `<line x1="153" y1="33.8" x2="153" y2="96" stroke="${p.ink}" stroke-width="1.15" opacity="0.8" fill="none"/>`,
    `<line x1="166" y1="38.5" x2="166" y2="96" stroke="${p.ink}" stroke-width="1.15" opacity="0.8" fill="none"/>`,
    `<line x1="140" y1="32" x2="140" y2="56" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 3" opacity="0.65" fill="none"/>`,
    `<line x1="140" y1="82" x2="140" y2="96" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 3" opacity="0.65" fill="none"/>`,
    // 笼门微锁朱红圆点
    `<circle cx="178" cy="72" r="2.7" fill="${p.accentPrimary}"/>`,
    // 栖于横杠上的静默几何菱形飞鸟
    `<line x1="127" y1="80" x2="153" y2="80" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    `<path d="M 131 69 L 140 59.5 L 150 69 L 140 78 Z" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<path d="M 150 69 L 155 67.5 L 149.2 71.2" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    `<path d="M 131 69 L 124.5 73.5 L 133 73.5" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    `<circle cx="143" cy="67.2" r="2.2" fill="${p.accentTertiary}"/>`,
  ]);
}

function renderHourglassCoin(p) {
  return wrapMotif('hourglass-coin', [
    // 左侧时间刻度弧（隐喻流逝光阴）
    `<path d="M 86 30 Q 72 56 86 82" stroke="${p.muted}" stroke-width="1.15" stroke-dasharray="3 4" fill="none"/>`,
    `<line x1="80" y1="56" x2="88" y2="56" stroke="${p.muted}" stroke-width="1.1" fill="none"/>`,
    `<circle cx="79" cy="56" r="2.3" fill="${p.accentTertiary}"/>`,
    // 中央精致几何沙漏外框与导柱
    `<line x1="108" y1="16" x2="172" y2="16" stroke="${p.ink}" stroke-width="1.8" fill="none"/>`,
    `<line x1="114" y1="20" x2="166" y2="20" stroke="${p.ink}" stroke-width="1.2" fill="none"/>`,
    `<line x1="108" y1="96" x2="172" y2="96" stroke="${p.ink}" stroke-width="1.8" fill="none"/>`,
    `<line x1="114" y1="92" x2="166" y2="92" stroke="${p.ink}" stroke-width="1.2" fill="none"/>`,
    `<line x1="114" y1="20" x2="114" y2="92" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.65" fill="none"/>`,
    `<line x1="166" y1="20" x2="166" y2="92" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.65" fill="none"/>`,
    // 玻璃漏斗双曲线腔体
    `<path d="M 119 20 C 119 38 136 46 137.5 56 C 136 66 119 74 119 92" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<path d="M 161 20 C 161 38 144 46 142.5 56 C 144 66 161 74 161 92" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    // 上腔残留细沙
    `<path d="M 127 36 L 153 36 L 140 52 Z" stroke="${p.muted}" stroke-width="1.15" fill="none"/>`,
    `<line x1="131.5" y1="41" x2="148.5" y2="41" stroke="${p.muted}" stroke-width="1.0" opacity="0.7" fill="none"/>`,
    `<line x1="135" y1="46" x2="145" y2="46" stroke="${p.muted}" stroke-width="1.0" opacity="0.7" fill="none"/>`,
    // 经颈口坠落并蜕变为金色的沙粒
    `<circle cx="140" cy="56" r="1.5" fill="${p.accentPrimary}"/>`,
    `<circle cx="140" cy="61" r="1.3" fill="${p.ink}"/>`,
    `<circle cx="140" cy="66" r="1.5" fill="${p.accentSecondary}"/>`,
    `<circle cx="140" cy="71" r="1.5" fill="${p.accentSecondary}"/>`,
    // 下腔凝结成的规整堆叠硬币条
    `<rect x="125" y="87" width="30" height="4.2" rx="1" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    `<rect x="127" y="81.5" width="26" height="4.2" rx="1" fill="${p.accentSecondary}" stroke="${p.ink}" stroke-width="1.2"/>`,
    `<rect x="130" y="76" width="20" height="4.2" rx="1" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    // 右侧溢出的微型硬币筹码堆
    `<line x1="176" y1="96" x2="210" y2="96" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" fill="none"/>`,
    `<rect x="184" y="89" width="20" height="4" rx="1" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    `<rect x="186" y="83.5" width="18" height="4" rx="1" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    `<rect x="188" y="78" width="14" height="4" rx="1" fill="${p.accentSecondary}" stroke="${p.ink}" stroke-width="1.2"/>`,
    `<circle cx="195" cy="72" r="3" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
  ]);
}

function renderLabyrinthLadder(p) {
  return wrapMotif('labyrinth-ladder', [
    // 地面基准虚线与斜向攀升构造线
    `<line x1="54" y1="96" x2="218" y2="96" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.65" fill="none"/>`,
    `<line x1="64" y1="96" x2="136" y2="54" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="3 4" opacity="0.6" fill="none"/>`,
    // 左侧逐级上升的极简阶梯，接入封闭圆环
    `<path d="M 62 94 L 76 94 L 76 83 L 90 83 L 90 72 L 104 72 L 104 61 L 118 61 L 118 50 L 140 50" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    // 阶梯上奋力攀登的朱红几何微点
    `<circle cx="97" cy="66.5" r="3.2" fill="${p.accentPrimary}"/>`,
    // 右侧封闭圆环轨道（内虚外实 + 钴蓝强调弧 + 循环箭头）
    `<circle cx="172" cy="54" r="32" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<circle cx="172" cy="54" r="24" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" fill="none"/>`,
    `<path d="M 172 22 C 189.67 22 204 36.33 204 54" stroke="${p.accentTertiary}" stroke-width="2.2" fill="none"/>`,
    `<path d="M 169 18.8 L 174 22 L 169 25.2" stroke="${p.ink}" stroke-width="1.4" fill="none"/>`,
    `<path d="M 175 82.8 L 170 86 L 175 89.2" stroke="${p.ink}" stroke-width="1.4" fill="none"/>`,
    // 闭环核心的微型上锁拱门与金色锁孔
    `<path d="M 163 68 L 163 52 C 163 44 181 44 181 52 L 181 68 Z" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<circle cx="172" cy="54" r="2.8" fill="${p.accentSecondary}"/>`,
    `<line x1="172" y1="56.8" x2="172" y2="62.5" stroke="${p.ink}" stroke-width="1.5" fill="none"/>`,
  ]);
}

function renderBalloonNeedle(p) {
  return wrapMotif('balloon-needle', [
    // 左侧轻拂飘动风纹虚线
    `<line x1="54" y1="36" x2="73" y2="36" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.7" fill="none"/>`,
    `<line x1="60" y1="46" x2="75" y2="46" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.7" fill="none"/>`,
    `<line x1="56" y1="56" x2="71" y2="56" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.7" fill="none"/>`,
    // 轻盈飘浮的极简气球、高光与垂尾细线
    `<path d="M 112 18 C 128 18 139 30 139 46 C 139 61 127 72 112 75 C 97 72 85 61 85 46 C 85 30 96 18 112 18 Z" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<path d="M 96 34 C 98 28 103 25 109 24" stroke="${p.accentSecondary}" stroke-width="1.7" fill="none"/>`,
    `<path d="M 127 32 C 132 37 134 44 133 52" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 3" opacity="0.7" fill="none"/>`,
    `<path d="M 109.5 78.5 L 112 75 L 114.5 78.5 Z" stroke="${p.ink}" stroke-width="1.4" fill="none"/>`,
    `<path d="M 112 78.5 C 110 85 100 86 96 92 C 93 96 86 97 80 96" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    // 一触即破的微妙张力隙缝（朱红警示微芒）
    `<line x1="143.5" y1="38.5" x2="143.5" y2="42" stroke="${p.accentPrimary}" stroke-width="1.4" fill="none"/>`,
    `<line x1="143.5" y1="50" x2="143.5" y2="53.5" stroke="${p.accentPrimary}" stroke-width="1.4" fill="none"/>`,
    `<circle cx="143.5" cy="46" r="1.5" fill="${p.accentPrimary}"/>`,
    // 右侧蓄势平置的锐利缝衣针、针眼与钴蓝垂线
    `<path d="M 148 46 L 216 44.2 C 221 44.2 224 45 224 46 C 224 47 221 47.8 216 47.8 Z" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<ellipse cx="212" cy="46" rx="4.2" ry="1.3" stroke="${p.ink}" stroke-width="1.15" fill="none"/>`,
    `<path d="M 212 46 C 222 36 232 42 230 56 C 228 68 214 70 202 74" stroke="${p.accentTertiary}" stroke-width="1.45" fill="none"/>`,
    `<line x1="148" y1="88" x2="224" y2="88" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="3 4" opacity="0.6" fill="none"/>`,
  ]);
}

function renderScaleImbalance(p) {
  return wrapMotif('scale-imbalance', [
    // 水平参考虚线（凸显剧烈倾斜角度）
    `<line x1="62" y1="44" x2="218" y2="44" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="3 4" opacity="0.55" fill="none"/>`,
    // 天平中柱、三角支座与支点
    `<line x1="108" y1="96" x2="172" y2="96" stroke="${p.ink}" stroke-width="1.7" fill="none"/>`,
    `<path d="M 131 96 L 140 83 L 149 96" stroke="${p.ink}" stroke-width="1.5" fill="none"/>`,
    `<line x1="140" y1="48" x2="140" y2="96" stroke="${p.ink}" stroke-width="1.7" fill="none"/>`,
    // 剧烈倾斜的天平横梁与支点圆环
    `<line x1="74" y1="60" x2="206" y2="28" stroke="${p.ink}" stroke-width="1.8" fill="none"/>`,
    `<circle cx="140" cy="44" r="3.8" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<circle cx="140" cy="44" r="1.7" fill="${p.accentSecondary}"/>`,
    // 左侧被压沉的低盘 + 微小高密度实心朱红方块
    `<line x1="74" y1="60" x2="56" y2="84" stroke="${p.ink}" stroke-width="1.2" fill="none"/>`,
    `<line x1="74" y1="60" x2="92" y2="84" stroke="${p.ink}" stroke-width="1.2" fill="none"/>`,
    `<path d="M 52 84 L 96 84 C 92 90 56 90 52 84 Z" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<rect x="68" y="71.5" width="12" height="12" fill="${p.accentPrimary}" stroke="${p.ink}" stroke-width="1.4"/>`,
    `<line x1="74" y1="93" x2="74" y2="97.5" stroke="${p.accentPrimary}" stroke-width="1.35" fill="none"/>`,
    // 右侧高翘的托盘 + 巨大空心虚线浮云
    `<line x1="206" y1="28" x2="188" y2="52" stroke="${p.ink}" stroke-width="1.2" fill="none"/>`,
    `<line x1="206" y1="28" x2="224" y2="52" stroke="${p.ink}" stroke-width="1.2" fill="none"/>`,
    `<path d="M 184 52 L 228 52 C 224 58 188 58 184 52 Z" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<path d="M 184 50 L 228 50 C 236 50 240 43 237 36 C 235 31 229 29 224 30 C 222 21 213 17 204 20 C 198 15 186 18 184 27 C 176 28 173 36 176 43 C 177.5 47.5 180.5 50 184 50 Z" stroke="${p.ink}" stroke-width="1.5" stroke-dasharray="4 3.2" fill="none"/>`,
    `<circle cx="206" cy="36" r="5.5" stroke="${p.accentTertiary}" stroke-width="1.25" stroke-dasharray="2 3" fill="none"/>`,
  ]);
}

function renderPuppetStrings(p) {
  return wrapMotif('puppet-strings', [
    // 舞台底线
    `<line x1="74" y1="96" x2="206" y2="96" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.7" fill="none"/>`,
    // 顶部倾斜操偶十字架
    `<line x1="102" y1="25" x2="178" y2="17" stroke="${p.ink}" stroke-width="1.8" fill="none"/>`,
    `<line x1="125" y1="14" x2="155" y2="29" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<circle cx="140" cy="21" r="2.8" fill="${p.accentPrimary}"/>`,
    `<circle cx="102" cy="25" r="1.7" fill="${p.ink}"/>`,
    `<circle cx="178" cy="17" r="1.7" fill="${p.ink}"/>`,
    `<circle cx="125" cy="14" r="1.5" fill="${p.ink}"/>`,
    `<circle cx="155" cy="29" r="1.5" fill="${p.ink}"/>`,
    // 垂落牵引细丝
    `<line x1="102" y1="25" x2="106" y2="58" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2.5 3" fill="none"/>`,
    `<line x1="125" y1="14" x2="128" y2="83" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2.5 3" fill="none"/>`,
    `<line x1="140" y1="23.8" x2="140" y2="42" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2.5 3" fill="none"/>`,
    `<line x1="155" y1="29" x2="156" y2="75" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2.5 3" fill="none"/>`,
    `<line x1="178" y1="17" x2="174" y2="50" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2.5 3" fill="none"/>`,
    // 仿若自由起舞的几何菱形木偶
    `<circle cx="140" cy="47" r="5" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<path d="M 140 53 L 151 66 L 140 79 L 129 66 Z" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<path d="M 140 60 L 145 66 L 140 72 L 135 66 Z" fill="${p.accentTertiary}"/>`,
    `<path d="M 132 61 L 118 64 L 106 58" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<path d="M 148 61 L 163 58 L 174 50" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<path d="M 135 74 L 128 83 L 132 94" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<path d="M 145 74 L 156 75 L 164 85" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    // 轻盈舞动弧线点缀
    `<path d="M 98 52 Q 95 58 99 64" stroke="${p.accentSecondary}" stroke-width="1.4" fill="none"/>`,
    `<path d="M 181 44 Q 185 50 181 56" stroke="${p.accentSecondary}" stroke-width="1.4" fill="none"/>`,
  ]);
}

function renderBridgeAbyss(p) {
  return wrapMotif('bridge-abyss', [
    // 深渊静默纵深辅助线
    `<line x1="112" y1="68" x2="112" y2="94" stroke="${p.muted}" stroke-width="0.95" stroke-dasharray="2 4" opacity="0.4" fill="none"/>`,
    `<line x1="168" y1="68" x2="168" y2="94" stroke="${p.muted}" stroke-width="0.95" stroke-dasharray="2 4" opacity="0.4" fill="none"/>`,
    `<line x1="96" y1="91" x2="184" y2="91" stroke="${p.muted}" stroke-width="1.0" stroke-dasharray="2 5" opacity="0.5" fill="none"/>`,
    // 左侧几何峭壁与岩层纹理
    `<path d="M 28 50 L 84 50 L 84 64 L 74 74 L 74 96" stroke="${p.ink}" stroke-width="1.8" fill="none"/>`,
    `<line x1="34" y1="60" x2="72" y2="60" stroke="${p.muted}" stroke-width="1.05" opacity="0.7" fill="none"/>`,
    `<line x1="40" y1="70" x2="64" y2="70" stroke="${p.muted}" stroke-width="1.05" opacity="0.7" fill="none"/>`,
    `<line x1="32" y1="82" x2="62" y2="82" stroke="${p.muted}" stroke-width="1.05" opacity="0.7" fill="none"/>`,
    `<line x1="80" y1="50" x2="80" y2="43" stroke="${p.ink}" stroke-width="1.5" fill="none"/>`,
    `<circle cx="80" cy="43" r="2.2" fill="${p.accentTertiary}"/>`,
    // 右侧几何峭壁与岩层纹理
    `<path d="M 252 50 L 196 50 L 196 66 L 208 76 L 208 96" stroke="${p.ink}" stroke-width="1.8" fill="none"/>`,
    `<line x1="206" y1="60" x2="246" y2="60" stroke="${p.muted}" stroke-width="1.05" opacity="0.7" fill="none"/>`,
    `<line x1="216" y1="70" x2="242" y2="70" stroke="${p.muted}" stroke-width="1.05" opacity="0.7" fill="none"/>`,
    `<line x1="218" y1="82" x2="248" y2="82" stroke="${p.muted}" stroke-width="1.05" opacity="0.7" fill="none"/>`,
    `<line x1="200" y1="50" x2="200" y2="43" stroke="${p.ink}" stroke-width="1.5" fill="none"/>`,
    `<circle cx="200" cy="43" r="2.2" fill="${p.accentTertiary}"/>`,
    // 横跨深渊的绷紧虚线钢索（中央微垂至 y=50）
    `<path d="M 80 45 Q 140 55 200 45" stroke="${p.ink}" stroke-width="1.45" stroke-dasharray="4 3.5" fill="none"/>`,
    // 正中独立平衡的微点与长平衡杆
    `<line x1="140" y1="50" x2="140" y2="41" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<circle cx="140" cy="36.5" r="4.1" fill="${p.accentPrimary}"/>`,
    `<line x1="110" y1="44.5" x2="170" y2="39.5" stroke="${p.ink}" stroke-width="1.55" fill="none"/>`,
    `<circle cx="110" cy="44.5" r="2.1" fill="${p.accentSecondary}"/>`,
    `<circle cx="170" cy="39.5" r="2.1" fill="${p.accentSecondary}"/>`,
    `<path d="M 104 41 Q 102 44.5 104 48" stroke="${p.muted}" stroke-width="1.0" opacity="0.65" fill="none"/>`,
    `<path d="M 176 36 Q 178 39.5 176 43" stroke="${p.muted}" stroke-width="1.0" opacity="0.65" fill="none"/>`,
  ]);
}

function renderSpotlightShadow(p) {
  return wrapMotif('spotlight-shadow', [
    // 舞台地平线
    `<line x1="36" y1="94" x2="244" y2="94" stroke="${p.ink}" stroke-width="1.5" fill="none"/>`,
    // 左上极简包豪斯聚光灯与斜射光锥
    `<line x1="48" y1="11" x2="48" y2="19.5" stroke="${p.ink}" stroke-width="1.45" fill="none"/>`,
    `<path d="M 43 22 L 56 16 L 64 29 L 51 35 Z" stroke="${p.ink}" stroke-width="1.7" fill="none"/>`,
    `<line x1="57" y1="18" x2="63" y2="28" stroke="${p.accentSecondary}" stroke-width="2.4" fill="none"/>`,
    `<line x1="62" y1="19" x2="132" y2="75" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.7" fill="none"/>`,
    `<line x1="54" y1="32" x2="96" y2="94" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.7" fill="none"/>`,
    `<line x1="59" y1="25" x2="112" y2="81" stroke="${p.accentSecondary}" stroke-width="1.15" stroke-dasharray="4 4" opacity="0.75" fill="none"/>`,
    // 光束下渺小素净的极简几何立方体
    `<rect x="104" y="80" width="14" height="14" stroke="${p.ink}" stroke-width="1.7" fill="none"/>`,
    `<path d="M 104 80 L 111 74 L 125 74 L 118 80 Z" stroke="${p.ink}" stroke-width="1.5" fill="none"/>`,
    `<path d="M 118 80 L 125 74 L 125 88 L 118 94 Z" stroke="${p.ink}" stroke-width="1.5" fill="none"/>`,
    // 右侧夸张拉长的戏剧化王冠/峰峦巨影
    `<path d="M 126 94 L 146 38 L 170 60 L 194 20 L 214 58 L 236 34 L 242 94 Z" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<line x1="136" y1="81" x2="238" y2="81" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.65" fill="none"/>`,
    `<line x1="194" y1="20" x2="194" y2="94" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2 4" opacity="0.6" fill="none"/>`,
    `<line x1="146" y1="38" x2="146" y2="94" stroke="${p.muted}" stroke-width="1.0" stroke-dasharray="2 4" opacity="0.45" fill="none"/>`,
    `<line x1="236" y1="34" x2="236" y2="94" stroke="${p.muted}" stroke-width="1.0" stroke-dasharray="2 4" opacity="0.45" fill="none"/>`,
    // 三峰顶部的蒙德里安浮夸冠饰微点
    `<circle cx="146" cy="32.5" r="2.3" fill="${p.accentTertiary}"/>`,
    `<circle cx="194" cy="14" r="3.1" fill="${p.accentPrimary}"/>`,
    `<circle cx="236" cy="28.5" r="2.3" fill="${p.accentSecondary}"/>`,
  ]);
}

function renderEchoMegaphone(p) {
  return wrapMotif('echo-megaphone', [
    // 上下兜转回涌至原点微耳的回音室声波闭环
    `<path d="M 177 31 C 194 13 138 12 100 15 C 72 17.5 56 26 60 40" stroke="${p.ink}" stroke-width="1.4" stroke-dasharray="4 3.5" fill="none"/>`,
    `<path d="M 56.2 36 L 60 40.8 L 63.8 35.8" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
    `<path d="M 177 81 C 194 99 138 100 100 97 C 72 94.5 56 86 60 72" stroke="${p.muted}" stroke-width="1.2" stroke-dasharray="3 4" fill="none"/>`,
    `<path d="M 56.2 76 L 60 71.2 L 63.8 76.2" stroke="${p.muted}" stroke-width="1.2" fill="none"/>`,
    // 扩音器背后的极简原点微耳
    `<path d="M 72 47 C 61 45 57 52 58 60 C 59 66 64 68 70 64" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<path d="M 69 52 C 64 52 63 57 66 60" stroke="${p.ink}" stroke-width="1.3" fill="none"/>`,
    `<circle cx="68" cy="56" r="2.2" fill="${p.accentTertiary}"/>`,
    // 极简几何扩音器主体与手柄
    `<path d="M 92 51 L 138 38 L 138 74 L 92 61 Z" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<ellipse cx="138" cy="56" rx="4.5" ry="18" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
    `<path d="M 102 64 L 97 79 L 106 79 L 110 66" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<line x1="122" y1="42.6" x2="122" y2="69.4" stroke="${p.accentPrimary}" stroke-width="2.2" fill="none"/>`,
    // 向右扩散的同心声波弧线与最远声波微点
    `<path d="M 152 46 Q 160 56 152 66" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
    `<path d="M 164 38 Q 176 56 164 74" stroke="${p.accentSecondary}" stroke-width="1.75" fill="none"/>`,
    `<path d="M 177 31 Q 192 56 177 81" stroke="${p.ink}" stroke-width="1.5" fill="none"/>`,
    `<path d="M 196 38 Q 208 56 196 74" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="2 4" opacity="0.7" fill="none"/>`,
    `<circle cx="210" cy="56" r="2.3" fill="${p.accentPrimary}"/>`,
  ]);
}

function renderPaperCrown(p) {
  return wrapMotif('paper-crown', [
    // 平缓安放基准线与软垫
    `<line x1="44" y1="92" x2="236" y2="92" stroke="${p.ink}" stroke-width="1.5" fill="none"/>`,
    `<path d="M 82 92 C 74 92 72 80 82 76 Q 140 72 198 76 C 208 80 206 92 198 92 Z" stroke="${p.ink}" stroke-width="1.7" fill="none"/>`,
    `<path d="M 86 84 Q 140 81 194 84" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.7" fill="none"/>`,
    `<circle cx="74" cy="84" r="2.3" fill="${p.accentTertiary}"/>`,
    `<circle cx="206" cy="84" r="2.3" fill="${p.accentTertiary}"/>`,
    // 两侧静谧休止弧线
    `<path d="M 74 42 Q 68 52 74 62" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="2 3" opacity="0.6" fill="none"/>`,
    `<path d="M 206 42 Q 212 52 206 62" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="2 3" opacity="0.6" fill="none"/>`,
    // 轻盈折纸王冠轮廓与几何折痕
    `<path d="M 102 74 L 96 36 L 122 52 L 140 24 L 158 52 L 184 36 L 178 74 Z" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
    `<line x1="100.5" y1="64" x2="179.5" y2="64" stroke="${p.ink}" stroke-width="1.45" fill="none"/>`,
    `<line x1="140" y1="24" x2="140" y2="64" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 3" fill="none"/>`,
    `<line x1="122" y1="52" x2="116" y2="64" stroke="${p.ink}" stroke-width="1.15" fill="none"/>`,
    `<line x1="158" y1="52" x2="164" y2="64" stroke="${p.ink}" stroke-width="1.15" fill="none"/>`,
    `<line x1="96" y1="36" x2="116" y2="64" stroke="${p.muted}" stroke-width="1.0" opacity="0.65" fill="none"/>`,
    `<line x1="184" y1="36" x2="164" y2="64" stroke="${p.muted}" stroke-width="1.0" opacity="0.65" fill="none"/>`,
    // 中央折纸金菱徽饰与冠顶宁静朱红微点
    `<path d="M 140 40 L 145 46 L 140 52 L 135 46 Z" fill="${p.accentSecondary}" stroke="${p.ink}" stroke-width="1.1"/>`,
    `<circle cx="140" cy="17" r="2.6" fill="${p.accentPrimary}"/>`,
  ]);
}

const MOTIF_RENDERERS = Object.freeze({
  'blade-anesthetic': renderBladeAnesthetic,
  'hamster-wheel': renderHamsterWheel,
  'pie-in-sky': renderPieInSky,
  'mask-mirror': renderMaskMirror,
  'cage-halo': renderCageHalo,
  'hourglass-coin': renderHourglassCoin,
  'labyrinth-ladder': renderLabyrinthLadder,
  'balloon-needle': renderBalloonNeedle,
  'scale-imbalance': renderScaleImbalance,
  'puppet-strings': renderPuppetStrings,
  'bridge-abyss': renderBridgeAbyss,
  'spotlight-shadow': renderSpotlightShadow,
  'echo-megaphone': renderEchoMegaphone,
  'paper-crown': renderPaperCrown,
});

/**
 * 程序化极简包豪斯 / 蒙德里安几何隐喻后备渲染器
 * 用于未知或自定义 motifId，严格约束坐标在 [12, 268] × [8, 104] 之内
 */
export function renderProceduralMetaphor(seed, palette = {}) {
  const p = normalizePalette(palette);
  const rng = createSeededRandom(seed ?? 'procedural-metaphor');

  const archetype = Math.floor(rng() * 3);
  const mirror = rng() > 0.5 ? 1 : -1;
  const cx = clampX(140 + mirror * (6 + rng() * 14), 48);
  const cy = clampY(54 + (rng() - 0.5) * 10, 32);
  const horizonY = clampY(86 + rng() * 8, 6);
  const axisX = clampX(140 - mirror * (22 + rng() * 18), 32);

  const elements = [
    // 建筑感基准虚线与非对称分割轴
    `<line x1="${fmt(clampX(42))}" y1="${fmt(horizonY)}" x2="${fmt(clampX(238))}" y2="${fmt(horizonY)}" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.65" fill="none"/>`,
    `<line x1="${fmt(axisX)}" y1="${fmt(clampY(16))}" x2="${fmt(axisX)}" y2="${fmt(horizonY)}" stroke="${p.muted}" stroke-width="1.05" stroke-dasharray="2.5 4" opacity="0.6" fill="none"/>`,
  ];

  if (archetype === 0) {
    // 构成原型 A：轨道圆 × 斜切梁 × 实心蒙德里安色块
    const r = 20 + rng() * 7;
    const beamX1 = clampX(cx - 56, 4);
    const beamY1 = clampY(cy + 18, 4);
    const beamX2 = clampX(cx + 58, 4);
    const beamY2 = clampY(cy - 18, 4);
    const boxW = 24 + rng() * 12;
    const boxH = 18 + rng() * 10;
    const boxX = clampX(axisX - boxW / 2, 4);
    const boxY = clampY(horizonY - boxH, 4);
    const accentX = clampX(cx + mirror * (r + 12), 8);
    const accentY = clampY(cy - 12, 8);

    elements.push(
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r)}" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r * 0.58)}" stroke="${p.muted}" stroke-width="1.1" stroke-dasharray="3 4" fill="none"/>`,
      `<line x1="${fmt(beamX1)}" y1="${fmt(beamY1)}" x2="${fmt(beamX2)}" y2="${fmt(beamY2)}" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
      `<rect x="${fmt(boxX)}" y="${fmt(boxY)}" width="${fmt(boxW)}" height="${fmt(boxH)}" stroke="${p.ink}" stroke-width="1.6" fill="none"/>`,
      `<rect x="${fmt(clampX(boxX + 4, 10))}" y="${fmt(clampY(boxY + 4, 10))}" width="8" height="8" fill="${p.accentPrimary}"/>`,
      `<circle cx="${fmt(accentX)}" cy="${fmt(accentY)}" r="3.2" fill="${p.accentSecondary}"/>`,
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="2.4" fill="${p.accentTertiary}"/>`
    );
  } else if (archetype === 1) {
    // 构成原型 B：包豪斯拱门 × 悬垂准线 × 平衡菱形
    const archW = 36 + rng() * 12;
    const archLeft = clampX(cx - archW / 2, 10);
    const archRight = clampX(cx + archW / 2, 10);
    const archTop = clampY(24 + rng() * 6, 8);
    const plumbX = clampX(axisX, 16);
    const plumbY = clampY(48 + rng() * 12, 12);

    elements.push(
      `<path d="M ${fmt(archLeft)} ${fmt(horizonY)} L ${fmt(archLeft)} ${fmt(archTop + 18)} C ${fmt(archLeft)} ${fmt(archTop)} ${fmt(archRight)} ${fmt(archTop)} ${fmt(archRight)} ${fmt(archTop + 18)} L ${fmt(archRight)} ${fmt(horizonY)}" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
      `<line x1="${fmt(plumbX)}" y1="${fmt(clampY(16))}" x2="${fmt(plumbX)}" y2="${fmt(plumbY - 8)}" stroke="${p.ink}" stroke-width="1.35" fill="none"/>`,
      `<path d="M ${fmt(plumbX)} ${fmt(plumbY - 8)} L ${fmt(plumbX + 8)} ${fmt(plumbY)} L ${fmt(plumbX)} ${fmt(plumbY + 8)} L ${fmt(plumbX - 8)} ${fmt(plumbY)} Z" stroke="${p.ink}" stroke-width="1.65" fill="none"/>`,
      `<circle cx="${fmt(plumbX)}" cy="${fmt(plumbY)}" r="2.5" fill="${p.accentPrimary}"/>`,
      `<circle cx="${fmt(cx)}" cy="${fmt(clampY(archTop + 18, 6))}" r="5.2" fill="${p.accentSecondary}" stroke="${p.ink}" stroke-width="1.2"/>`,
      `<line x1="${fmt(clampX(archLeft - 14))}" y1="${fmt(clampY(archTop + 18))}" x2="${fmt(clampX(archRight + 14))}" y2="${fmt(clampY(archTop + 18))}" stroke="${p.accentTertiary}" stroke-width="1.5" fill="none"/>`
    );
  } else {
    // 构成原型 C：双棱镜三角 × 漂浮虚环 × 校准刻点
    const triBaseW = 48 + rng() * 14;
    const triX1 = clampX(cx - triBaseW / 2, 8);
    const triX2 = clampX(cx + triBaseW / 2, 8);
    const triTopY = clampY(24 + rng() * 8, 8);
    const ringX = clampX(axisX, 24);
    const ringY = clampY(46 + rng() * 10, 22);
    const ringR = 14 + rng() * 5;

    elements.push(
      `<path d="M ${fmt(triX1)} ${fmt(horizonY)} L ${fmt(cx)} ${fmt(triTopY)} L ${fmt(triX2)} ${fmt(horizonY)} Z" stroke="${p.ink}" stroke-width="1.75" fill="none"/>`,
      `<circle cx="${fmt(ringX)}" cy="${fmt(ringY)}" r="${fmt(ringR)}" stroke="${p.ink}" stroke-width="1.5" stroke-dasharray="4 3.5" fill="none"/>`,
      `<line x1="${fmt(clampX(Math.min(triX1, ringX) - 10))}" y1="${fmt(ringY)}" x2="${fmt(clampX(Math.max(triX2, ringX) + 10))}" y2="${fmt(ringY)}" stroke="${p.ink}" stroke-width="1.25" fill="none"/>`,
      `<circle cx="${fmt(cx)}" cy="${fmt(clampY(triTopY - 6, 4))}" r="2.8" fill="${p.accentPrimary}"/>`,
      `<circle cx="${fmt(ringX)}" cy="${fmt(ringY)}" r="3.1" fill="${p.accentTertiary}"/>`,
      `<rect x="${fmt(clampX(cx - 4, 8))}" y="${fmt(clampY(horizonY - 12, 8))}" width="8" height="8" fill="${p.accentSecondary}" stroke="${p.ink}" stroke-width="1.15"/>`
    );
  }

  return wrapMotif('procedural-metaphor', elements);
}

/**
 * 渲染指定母题的批判内核线条图
 *
 * @param {string} motifId 14 种经典母题 ID、'auto' 或自定义母题 ID
 * @param {object} [palette] 调色板 { ink, muted, accentPrimary, accentSecondary, accentTertiary }
 * @param {object} [options] 可选项 { seed, word, explanation, critiqueCore, label }
 * @returns {{ motifId: string, label: string, width: number, height: number, svgFragment: string }}
 */
export function renderLineArt(motifId, palette = {}, options = {}) {
  const normalizedPalette = normalizePalette(palette);
  const opts = options && typeof options === 'object' ? options : {};

  let requestedId = typeof motifId === 'string' ? motifId.trim() : '';
  if (!requestedId || requestedId === 'auto') {
    if (opts.word || opts.explanation || opts.critiqueCore) {
      requestedId = inferMotifFromText(opts.word, opts.explanation, opts.critiqueCore);
    }
  }

  const canonicalMeta = requestedId ? MOTIF_META_BY_ID.get(requestedId) : null;
  const canonicalRenderer = requestedId ? MOTIF_RENDERERS[requestedId] : null;

  if (canonicalMeta && canonicalRenderer) {
    return {
      motifId: canonicalMeta.id,
      label: canonicalMeta.label,
      width: LINE_ART_BOUNDS.width,
      height: LINE_ART_BOUNDS.height,
      svgFragment: canonicalRenderer(normalizedPalette, opts),
    };
  }

  const fallbackId = requestedId || 'procedural-metaphor';
  const fallbackSeed = opts.seed ?? (requestedId || opts.word || 'procedural-metaphor');
  const fallbackLabel =
    typeof opts.label === 'string' && opts.label.trim().length > 0
      ? opts.label.trim()
      : '几何隐喻';

  return {
    motifId: fallbackId,
    label: fallbackLabel,
    width: LINE_ART_BOUNDS.width,
    height: LINE_ART_BOUNDS.height,
    svgFragment: renderProceduralMetaphor(fallbackSeed, normalizedPalette),
  };
}
