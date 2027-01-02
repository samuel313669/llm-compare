/**
 * Transformer Self-Attention Interactive Lab — Core Math & Linguistics Engine
 * Zero external dependencies. Runs identically in Browser (<script>) and Node.js.
 *
 * Mathematical Honesty Guarantee:
 * For every sentence, head h, temperature T, and causal mask flag:
 *   X_i = E_i + PE_i + C_i          (d_model = 8)
 *   Q_i = X_i · W_Q^(h)             (d_k = 4)
 *   K_j = X_j · W_K^(h)             (d_k = 4)
 *   V_j = X_j · W_V^(h)             (d_v = 4)
 *   raw[i][j]     = dot(Q_i, K_j)
 *   scaled[i][j]  = raw[i][j] / (scaleBase * T),  scaleBase = sqrt(d_k) = 2 (or 1 if unscaled)
 *   masked[i][j]  = (causal && j > i) ? -Infinity : scaled[i][j]
 *   weights[i][j] = softmax(masked[i])[j]
 *   output[i]     = sum_j weights[i][j] * V_j
 */
(function (root) {
  'use strict';

  const D_MODEL = 8;
  const D_K = 4;
  const SQRT_DK = Math.sqrt(D_K); // 2.0

  const DIM_LABELS = [
    { key: 'animate', short: '有生', full: '有生/主体 (Animate / Agent)' },
    { key: 'object', short: '客体', full: '空间/客体 (Spatial / Object)' },
    { key: 'salience', short: '显著', full: '先行词显著度 (Antecedent Salience)' },
    { key: 'predicate', short: '谓词', full: '动作/谓词 (Verb / Predicate)' },
    { key: 'arg', short: '论元', full: '论元/修饰 (Arg / Modifier)' },
    { key: 'topic', short: '语义', full: '全局主题 (Global Topic)' },
    { key: 'posCos', short: '位置C', full: '位置编码 cos(θ)' },
    { key: 'posSin', short: '位置S', full: '位置编码 sin(θ)' }
  ];

  const VALUE_LABELS = ['实体特征', '句法角色', '语境语义', '位置/修饰'];

  const HEAD_DEFS = [
    {
      id: 0,
      key: 'coref',
      shortName: 'Head 1',
      name: '指代消歧',
      enName: 'Coreference',
      color: '#3B5BDB',
      colorSoft: 'rgba(59, 91, 219, 0.14)',
      colorDark: '#6E8EFF',
      desc: '追踪代词（it / 他 / 她）与先行词及触发形容词之间的长距离指代关系',
      // W_Q (8x4): reads [animate, object, salience, predicate, arg, topic, posCos, posSin]
      // Note: anti-symmetric salience sign (WQ row 2 negative, WK row 2 positive)
      // lets pronouns (low/negative antecedent-salience) attend OUTWARD to nouns & adjectives!
      WQ: [
        [ 1.82,  0.00,  0.00,  0.00],
        [ 0.00,  1.82,  0.00,  0.00],
        [ 0.00,  0.00, -1.25,  0.00],
        [ 0.10,  0.10,  0.22,  0.55],
        [ 0.25,  0.25,  0.30,  1.45],
        [ 0.00,  0.00,  0.35,  0.20],
        [ 0.00,  0.00,  0.00,  0.00],
        [ 0.00,  0.00,  0.00,  0.00]
      ],
      WK: [
        [ 1.82,  0.00,  0.20,  0.00],
        [ 0.00,  1.82,  0.20,  0.00],
        [ 0.00,  0.00,  1.65,  0.00],
        [ 0.00,  0.00,  0.05,  0.45],
        [ 0.00,  0.00,  0.12,  1.38],
        [ 0.00,  0.00,  0.18,  0.20],
        [ 0.00,  0.00,  0.00,  0.00],
        [ 0.00,  0.00,  0.00,  0.00]
      ],
      WV: [
        [ 0.90,  0.00,  0.25,  0.00],
        [ 0.85,  0.00, -0.25,  0.00],
        [ 0.30,  0.40,  0.10,  0.00],
        [ 0.00,  0.65,  0.20,  0.00],
        [ 0.00,  0.20,  0.75,  0.20],
        [ 0.00,  0.00,  0.50,  0.30],
        [ 0.00,  0.00,  0.00,  0.45],
        [ 0.00,  0.00,  0.00, -0.45]
      ]
    },
    {
      id: 1,
      key: 'syntax',
      shortName: 'Head 2',
      name: '动宾语法',
      enName: 'Syntax / VO',
      color: '#0CA678',
      colorSoft: 'rgba(12, 166, 120, 0.14)',
      colorDark: '#2DD4A3',
      desc: '捕捉主谓宾、助动词-动词、量词-名词及副词-形容词等句法依存结构',
      WQ: [
        [ 0.30,  0.00,  0.90,  0.00],
        [ 0.00,  0.30,  0.90,  0.00],
        [ 0.00,  0.00,  0.20,  0.00],
        [ 2.35,  1.65,  0.20,  0.00],
        [ 0.25,  0.75,  0.55,  1.40],
        [ 0.00,  0.00,  0.00,  0.00],
        [ 0.00,  0.00,  0.00,  0.25],
        [ 0.00,  0.00,  0.00,  0.25]
      ],
      WK: [
        [ 1.35,  0.95,  0.00,  0.00],
        [ 1.55,  1.45,  0.00,  0.00],
        [ 0.55,  0.55,  0.25,  0.00],
        [ 0.25,  0.00,  2.10,  0.15],
        [ 0.15,  0.35,  0.15,  1.60],
        [ 0.00,  0.00,  0.10,  0.00],
        [ 0.00,  0.00,  0.00,  0.15],
        [ 0.00,  0.00,  0.00,  0.15]
      ],
      WV: [
        [ 0.40,  0.80,  0.00,  0.00],
        [ 0.30,  0.85,  0.15,  0.00],
        [ 0.10,  0.25,  0.30,  0.00],
        [ 0.10,  0.95,  0.35,  0.00],
        [ 0.00,  0.45,  0.65,  0.30],
        [ 0.00,  0.15,  0.60,  0.10],
        [ 0.00,  0.00,  0.00,  0.35],
        [ 0.00,  0.00,  0.00,  0.35]
      ]
    },
    {
      id: 2,
      key: 'local',
      shortName: 'Head 3',
      name: '局部邻近词',
      enName: 'Local Window',
      color: '#D97706',
      colorSoft: 'rgba(217, 119, 6, 0.14)',
      colorDark: '#F5A524',
      desc: '通过位置编码余弦点积聚焦当前词及其前后相邻 1–2 个 Token',
      WQ: [
        [ 0.00,  0.00,  0.00,  0.00],
        [ 0.00,  0.00,  0.00,  0.00],
        [ 0.00,  0.00,  0.15,  0.00],
        [ 0.00,  0.00,  0.00,  0.15],
        [ 0.00,  0.00,  0.00,  0.00],
        [ 0.00,  0.00,  0.00,  0.00],
        [ 2.95,  0.00,  0.00,  0.00],
        [ 0.00,  2.95,  0.00,  0.00]
      ],
      WK: [
        [ 0.00,  0.00,  0.00,  0.00],
        [ 0.00,  0.00,  0.00,  0.00],
        [ 0.00,  0.00,  0.15,  0.00],
        [ 0.00,  0.00,  0.00,  0.15],
        [ 0.00,  0.00,  0.00,  0.00],
        [ 0.00,  0.00,  0.00,  0.00],
        [ 2.95,  0.00,  0.00,  0.00],
        [ 0.00,  2.95,  0.00,  0.00]
      ],
      WV: [
        [ 0.15,  0.00,  0.00,  0.00],
        [ 0.15,  0.00,  0.00,  0.00],
        [ 0.00,  0.20,  0.00,  0.00],
        [ 0.00,  0.30,  0.20,  0.00],
        [ 0.00,  0.00,  0.30,  0.10],
        [ 0.00,  0.00,  0.25,  0.00],
        [ 0.00,  0.00,  0.00,  0.90],
        [ 0.00,  0.00,  0.00,  0.90]
      ]
    },
    {
      id: 3,
      key: 'global',
      shortName: 'Head 4',
      name: '全局语义',
      enName: 'Global Semantics',
      color: '#C2255C',
      colorSoft: 'rgba(194, 37, 92, 0.14)',
      colorDark: '#F06595',
      desc: '跨越句子边界聚合实义关键词，为整句建立共享的语义主题表征',
      WQ: [
        [ 0.25,  0.20,  0.00,  0.00],
        [ 0.25,  0.20,  0.00,  0.00],
        [ 0.00,  0.00,  0.30,  0.00],
        [ 0.45,  0.35,  0.00,  0.00],
        [ 0.20,  0.15,  0.20,  0.00],
        [ 1.35,  1.25,  0.90,  0.40],
        [ 0.00,  0.00,  0.00, -0.35],
        [ 0.00,  0.00,  0.00,  0.35]
      ],
      WK: [
        [ 0.15,  0.20,  0.30,  0.00],
        [ 0.15,  0.20,  0.30,  0.00],
        [ 0.20,  0.20,  0.45,  0.00],
        [ 0.40,  0.45,  0.30,  0.00],
        [ 0.10,  0.10,  0.15,  0.00],
        [ 1.95,  1.75,  1.15,  0.55],
        [ 0.00,  0.00,  0.00,  0.25],
        [ 0.00,  0.00,  0.00, -0.25]
      ],
      WV: [
        [ 0.45,  0.15,  0.55,  0.00],
        [ 0.45,  0.15,  0.55,  0.00],
        [ 0.10,  0.10,  0.40,  0.00],
        [ 0.15,  0.50,  0.65,  0.00],
        [ 0.00,  0.20,  0.50,  0.30],
        [ 0.25,  0.25,  0.95,  0.20],
        [ 0.00,  0.00,  0.00,  0.15],
        [ 0.00,  0.00,  0.00,  0.15]
      ]
    }
  ];

  // Role tag palette (subtle semantic classification for pedagogical tooltips)
  const ROLE_META = {
    det:     { label: '冠词/虚词', base: [0.02, 0.02, 0.05, 0.05, 0.12, 0.08] },
    noun_a:  { label: '有生名词',  base: [1.05, 0.02, 0.95, 0.10, 0.35, 0.92] },
    noun_o:  { label: '客体/地点', base: [0.02, 1.05, 0.95, 0.10, 0.35, 0.92] },
    noun_g:  { label: '名词',      base: [0.28, 0.72, 0.80, 0.10, 0.35, 0.80] },
    pronoun: { label: '代词',      base: [0.35, 0.35, -0.68, 0.12, 0.25, 0.42] },
    verb:    { label: '动词',      base: [0.08, 0.08, 0.12, 1.15, 0.18, 0.96] },
    aux:     { label: '助/系动词', base: [0.05, 0.05, 0.10, 0.82, 0.30, 0.22] },
    conj:    { label: '连词',      base: [0.05, 0.05, 0.08, 0.32, 0.35, 0.50] },
    adv:     { label: '副词',      base: [0.05, 0.05, 0.06, 0.18, 0.72, 0.28] },
    adj_a:   { label: '状态形容词', base: [0.76, 0.02, 0.58, 0.12, 0.68, 0.78] },
    adj_o:   { label: '空间形容词', base: [0.02, 0.76, 0.58, 0.12, 0.68, 0.78] },
    adj_g:   { label: '形容词',    base: [0.32, 0.32, 0.42, 0.12, 0.70, 0.72] },
    clf:     { label: '量词/数词', base: [0.02, 0.22, 0.08, 0.10, 0.75, 0.20] },
    prep:    { label: '介词',      base: [0.05, 0.08, 0.08, 0.72, 0.45, 0.20] },
    punct:   { label: '标点',      base: [0.00, 0.00, 0.00, 0.02, 0.04, 0.02] }
  };

  // Built-in carefully calibrated preset sentences
  // Note: `ctx` represents the contextualized residual injected from an earlier layer
  // (e.g., Layer 1 reads `tired` vs `wide` and informs `it`'s Layer-2 query vector).
  const PRESETS = [
    {
      id: 'en-1a',
      group: '1A',
      pairId: 'en-1b',
      lang: 'en',
      label: '例句 1A · tired',
      subtitle: 'Winograd 消歧（生物属性）',
      text: "The animal didn't cross the street because it was too tired.",
      focusIndex: 7,
      note: '悬停或点击 it：受句尾 tired（生物疲劳属性）语境影响，Head 1 的 Query 向量偏向「有生」维度，将注意力集中于 animal 与 tired。',
      tokens: [
        { text: 'The',     role: 'det',     id: 464,  e: [0.02, 0.02, 0.04, 0.04, 0.10, 0.06] },
        { text: 'animal',  role: 'noun_a',  id: 5044, e: [1.34, 0.00, 1.18, 0.08, 0.30, 0.96] },
        { text: "didn't",  role: 'aux',     id: 1422, e: [0.05, 0.05, 0.10, 0.92, 0.28, 0.28] },
        { text: 'cross',   role: 'verb',    id: 3272, e: [0.08, 0.08, 0.12, 1.24, 0.18, 0.98] },
        { text: 'the',     role: 'det',     id: 262,  e: [0.02, 0.02, 0.04, 0.04, 0.10, 0.06] },
        { text: 'street',  role: 'noun_o',  id: 4675, e: [0.00, 1.28, 1.10, 0.08, 0.30, 0.94] },
        { text: 'because', role: 'conj',    id: 780,  e: [0.06, 0.06, 0.08, 0.30, 0.35, 0.54] },
        {
          text: 'it', role: 'pronoun', id: 340,
          e:   [0.10, 0.10, -0.62, 0.10, 0.22, 0.42],
          ctx: [1.08, -0.32, -0.18, 0.02, 0.56, 0.20],
          ctxReason: '来自前层语境的 tired（疲劳/有生属性）语义残差'
        },
        { text: 'was',     role: 'aux',     id: 373,  e: [0.06, 0.06, 0.10, 0.78, 0.36, 0.18] },
        { text: 'too',     role: 'adv',     id: 1165, e: [0.04, 0.04, 0.06, 0.14, 0.68, 0.22] },
        { text: 'tired',   role: 'adj_a',   id: 10032,e: [0.98, 0.00, 0.62, 0.10, 0.98, 0.88] },
        { text: '.',       role: 'punct',   id: 13,   e: [0.00, 0.00, 0.00, 0.02, 0.04, 0.02] }
      ]
    },
    {
      id: 'en-1b',
      group: '1B',
      pairId: 'en-1a',
      lang: 'en',
      label: '例句 1B · wide',
      subtitle: 'Winograd 消歧（空间属性）',
      text: "The animal didn't cross the street because it was too wide.",
      focusIndex: 7,
      note: '仅将末尾一词 tired 改为 wide（空间宽度属性）：it 的 Query 向量瞬间翻转至「客体/空间」维度，注意力从 animal 切换至 street 与 wide！',
      tokens: [
        { text: 'The',     role: 'det',     id: 464,  e: [0.02, 0.02, 0.04, 0.04, 0.10, 0.06] },
        { text: 'animal',  role: 'noun_a',  id: 5044, e: [1.34, 0.00, 1.18, 0.08, 0.30, 0.96] },
        { text: "didn't",  role: 'aux',     id: 1422, e: [0.05, 0.05, 0.10, 0.92, 0.28, 0.28] },
        { text: 'cross',   role: 'verb',    id: 3272, e: [0.08, 0.08, 0.12, 1.24, 0.18, 0.98] },
        { text: 'the',     role: 'det',     id: 262,  e: [0.02, 0.02, 0.04, 0.04, 0.10, 0.06] },
        { text: 'street',  role: 'noun_o',  id: 4675, e: [0.00, 1.28, 1.10, 0.08, 0.30, 0.94] },
        { text: 'because', role: 'conj',    id: 780,  e: [0.06, 0.06, 0.08, 0.30, 0.35, 0.54] },
        {
          text: 'it', role: 'pronoun', id: 340,
          e:   [0.10, 0.10, -0.62, 0.10, 0.22, 0.42],
          ctx: [-0.32, 1.14, -0.18, 0.02, 0.56, 0.20],
          ctxReason: '来自前层语境的 wide（宽阔/空间属性）语义残差'
        },
        { text: 'was',     role: 'aux',     id: 373,  e: [0.06, 0.06, 0.10, 0.78, 0.36, 0.18] },
        { text: 'too',     role: 'adv',     id: 1165, e: [0.04, 0.04, 0.06, 0.14, 0.68, 0.22] },
        { text: 'wide',    role: 'adj_o',   id: 3094, e: [0.00, 1.02, 0.62, 0.10, 0.98, 0.88] },
        { text: '.',       role: 'punct',   id: 13,   e: [0.00, 0.00, 0.00, 0.02, 0.04, 0.02] }
      ]
    },
    {
      id: 'zh-2',
      group: '例句 2',
      pairId: null,
      lang: 'zh',
      label: '例句 2 · 中文',
      subtitle: '主宾指代与动宾结构',
      text: '小明 给 朋友 寄了 一封 信 ， 他 非常 开心 。',
      focusIndex: 7,
      note: '中文例句：悬停「他」时，Head 1（指代消歧）精准回溯「小明」并关联情绪结果「开心」；切换 Head 2（动宾语法）可观察「寄了 → 信 / 小明 / 朋友」与「一封 → 信」。',
      tokens: [
        { text: '小明', role: 'noun_a',  id: 18421, e: [1.32, 0.00, 1.18, 0.10, 0.28, 0.94] },
        { text: '给',   role: 'prep',    id: 2108,  e: [0.16, 0.14, 0.10, 0.92, 0.38, 0.32] },
        { text: '朋友', role: 'noun_a',  id: 6314,  e: [0.68, 0.18, 0.82, 0.10, 0.30, 0.88] },
        { text: '寄了', role: 'verb',    id: 29450, e: [0.08, 0.10, 0.12, 1.28, 0.20, 0.96] },
        { text: '一封', role: 'clf',     id: 22193, e: [0.02, 0.22, 0.08, 0.10, 0.86, 0.18] },
        { text: '信',   role: 'noun_o',  id: 4192,  e: [0.00, 1.16, 1.02, 0.08, 0.42, 0.92] },
        { text: '，',   role: 'punct',   id: 8024,  e: [0.00, 0.00, 0.00, 0.02, 0.04, 0.02] },
        {
          text: '他', role: 'pronoun', id: 800,
          e:   [0.16, 0.04, -0.58, 0.08, 0.20, 0.42],
          ctx: [1.02, -0.22, -0.18, 0.02, 0.56, 0.20],
          ctxReason: '施事者主语位置与情绪谓语「开心」带来的指代线索'
        },
        { text: '非常', role: 'adv',     id: 5831,  e: [0.04, 0.04, 0.06, 0.18, 0.78, 0.26] },
        { text: '开心', role: 'adj_a',   id: 14702, e: [0.88, 0.00, 0.58, 0.12, 0.98, 0.90] },
        { text: '。',   role: 'punct',   id: 511,   e: [0.00, 0.00, 0.00, 0.02, 0.04, 0.02] }
      ]
    },
    {
      id: 'zh-3',
      group: '例句 3',
      pairId: null,
      lang: 'zh',
      label: '例句 3 · 语境扩展',
      subtitle: '双重人物指代与因果动作',
      text: '妈妈 提醒 女儿 明天 下雨 ， 她 连忙 带上 雨伞 。',
      focusIndex: 6,
      note: '扩展中文句：存在两位女性候选人「妈妈」与「女儿」，悬停「她」观察模型如何结合「带上雨伞」的受事语境更偏向「女儿」，同时保留次要关注「妈妈」。',
      tokens: [
        { text: '妈妈', role: 'noun_a',  id: 15022, e: [0.76, 0.06, 0.86, 0.10, 0.26, 0.86] },
        { text: '提醒', role: 'verb',    id: 23108, e: [0.10, 0.06, 0.12, 1.24, 0.20, 0.92] },
        { text: '女儿', role: 'noun_a',  id: 16231, e: [1.30, 0.00, 1.18, 0.10, 0.30, 0.96] },
        { text: '明天', role: 'noun_g',  id: 10944, e: [0.02, 0.32, 0.22, 0.12, 0.48, 0.42] },
        { text: '下雨', role: 'verb',    id: 27411, e: [0.04, 0.22, 0.12, 0.96, 0.34, 0.88] },
        { text: '，',   role: 'punct',   id: 8024,  e: [0.00, 0.00, 0.00, 0.02, 0.04, 0.02] },
        {
          text: '她', role: 'pronoun', id: 1961,
          e:   [0.16, 0.04, -0.58, 0.08, 0.20, 0.42],
          ctx: [0.98, -0.16, -0.18, 0.04, 0.36, 0.20],
          ctxReason: '受「提醒…带上雨伞」动作链影响的受事指代线索'
        },
        { text: '连忙', role: 'adv',     id: 31024, e: [0.04, 0.04, 0.06, 0.20, 0.72, 0.24] },
        { text: '带上', role: 'verb',    id: 24912, e: [0.08, 0.14, 0.12, 1.22, 0.22, 0.94] },
        { text: '雨伞', role: 'noun_o',  id: 28019, e: [0.00, 1.08, 0.94, 0.08, 0.42, 0.92] },
        { text: '。',   role: 'punct',   id: 511,   e: [0.00, 0.00, 0.00, 0.02, 0.04, 0.02] }
      ]
    }
  ];

  // Lightweight lexical dictionaries for custom user-entered sentences
  const LEX_EN = {
    det:     new Set(['the', 'a', 'an', 'this', 'that', 'these', 'those']),
    pronoun: new Set(['it', 'he', 'she', 'they', 'we', 'i', 'you', 'him', 'her', 'them', 'its']),
    aux:     new Set(['is', 'am', 'are', 'was', 'were', 'be', 'been', 'do', 'does', 'did', "didn't", "don't", "doesn't", "wasn't", "weren't", "can't", "won't", 'will', 'would', 'could', 'should', 'has', 'have', 'had']),
    conj:    new Set(['because', 'and', 'but', 'or', 'so', 'while', 'when', 'if', 'although', 'that', 'which', 'who']),
    prep:    new Set(['in', 'on', 'at', 'to', 'for', 'with', 'from', 'by', 'of', 'into', 'over', 'under', 'near', 'about', 'after', 'before']),
    adv:     new Set(['too', 'very', 'not', 'really', 'quickly', 'slowly', 'always', 'never', 'here', 'there', 'just', 'so', 'well']),
    adj_a:   new Set(['tired', 'happy', 'sad', 'angry', 'hungry', 'scared', 'sleepy', 'brave', 'smart', 'kind', 'sick', 'excited', 'nervous', 'calm']),
    adj_o:   new Set(['wide', 'narrow', 'big', 'small', 'large', 'tiny', 'heavy', 'light', 'long', 'short', 'tall', 'deep', 'hot', 'cold', 'fast', 'slow', 'bright', 'dark', 'old', 'new', 'broken', 'full', 'empty', 'sharp']),
    noun_a:  new Set(['animal', 'dog', 'cat', 'bird', 'horse', 'lion', 'child', 'boy', 'girl', 'man', 'woman', 'teacher', 'student', 'doctor', 'friend', 'person', 'people', 'alice', 'bob', 'tom', 'mary', 'john', 'robot', 'player', 'king', 'queen']),
    noun_o:  new Set(['street', 'road', 'bridge', 'river', 'house', 'room', 'door', 'window', 'book', 'table', 'chair', 'box', 'bag', 'suitcase', 'trophy', 'cup', 'car', 'bus', 'train', 'phone', 'letter', 'apple', 'cake', 'water', 'food', 'city', 'park', 'school', 'tree']),
    verb:    new Set(['cross', 'crossed', 'run', 'ran', 'walk', 'walked', 'eat', 'ate', 'see', 'saw', 'chase', 'chased', 'love', 'loved', 'like', 'liked', 'read', 'write', 'wrote', 'give', 'gave', 'send', 'sent', 'fit', 'open', 'opened', 'close', 'closed', 'buy', 'bought', 'make', 'made', 'take', 'took', 'carry', 'carried', 'hit', 'hold', 'jump', 'jumped', 'sleep', 'slept', 'play', 'played', 'learn', 'teach'])
  };

  const ZH_COMMON_WORDS = [
    '因为', '所以', '但是', '虽然', '非常', '特别', '已经', '正在', '连忙', '突然', '慢慢', '很快',
    '没有', '不会', '不能', '可以', '应该', '喜欢', '讨厌', '觉得', '认为', '看见', '听到', '知道',
    '小明', '小红', '小王', '小李', '妈妈', '爸爸', '老师', '学生', '朋友', '女儿', '儿子', '孩子',
    '小猫', '小狗', '兔子', '动物', '人们', '大家', '他们', '她们', '它们', '我们', '你们', '自己',
    '寄了', '送给', '借给', '告诉', '提醒', '帮助', '追着', '穿过', '过马路', '马路', '街道', '花园',
    '雨伞', '明天', '今天', '昨天', '下雨', '一封', '一本', '一只', '一个', '一些', '带上', '拿起',
    '放下', '打开', '关闭', '完成', '看完', '看完了', '开心', '高兴', '难过', '害怕', '疲惫', '太累',
    '太宽', '太窄', '太大', '太小', '很重', '很轻', '漂亮', '聪明', '勇敢', '书包', '行李箱', '奖杯',
    '苹果', '电影', '模型', '问题', '答案', '注意', '注意力', '句子', '词语', '世界', '时间', '机器'
  ].sort((a, b) => b.length - a.length);

  const LEX_ZH = {
    pronoun: new Set(['他', '她', '它', '他们', '她们', '它们', '我', '你', '我们', '你们', '这', '那', '自己']),
    noun_a:  new Set(['小明', '小红', '小王', '小李', '妈妈', '爸爸', '老师', '学生', '朋友', '女儿', '儿子', '孩子', '小猫', '小狗', '兔子', '动物', '人', '猫', '狗', '鸟', '鱼', '人们', '大家']),
    noun_o:  new Set(['信', '书', '书包', '雨伞', '马路', '街道', '花园', '奖杯', '行李箱', '苹果', '电影', '模型', '桌子', '椅子', '门', '窗', '车', '水', '饭', '家', '学校', '公司', '城市', '问题', '答案', '注意力', '句子', '词语', '世界', '时间', '机器']),
    verb:    new Set(['给', '寄了', '寄', '送给', '送', '借给', '借', '告诉', '提醒', '帮助', '追着', '追', '穿过', '过', '带上', '带', '拿起', '放下', '打开', '关闭', '完成', '看完了', '看完', '看', '写', '吃', '喝', '跑', '走', '去', '来', '买', '卖', '说', '想', '爱', '怕', '打', '学', '做', '是', '有', '在', '下雨']),
    adj_a:   new Set(['开心', '高兴', '难过', '害怕', '疲惫', '累', '太累', '饿', '渴', '生气', '聪明', '勇敢', '困', '忙']),
    adj_o:   new Set(['宽', '太宽', '窄', '太窄', '大', '太大', '小', '太小', '重', '很重', '轻', '很轻', '长', '短', '高', '低', '远', '近', '漂亮', '好', '坏', '新', '旧', '快', '慢', '热', '冷']),
    adv:     new Set(['非常', '特别', '很', '太', '真', '也', '都', '就', '才', '不', '没', '没有', '已经', '正在', '连忙', '突然', '慢慢', '很快', '总是']),
    conj:    new Set(['因为', '所以', '但是', '虽然', '而且', '如果', '然后', '和', '与', '跟', '或', '或者']),
    clf:     new Set(['一封', '一本', '一只', '一个', '一些', '两', '三', '几', '这', '那', '的', '了', '着', '过', '地', '得']),
    prep:    new Set(['把', '被', '向', '对', '从', '到', '用', '为了'])
  };

  function stableHashId(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 100 + (Math.abs(h) % 49900);
  }

  function isPunct(tok) {
    return /^[.,!?;:"'()\[\]{}，。！？；：、“”‘’（）【】—…·]+$/.test(tok);
  }

  function isCJKChar(ch) {
    return /[\u4e00-\u9fff\u3400-\u4dbf]/.test(ch);
  }

  function hasCJK(str) {
    return /[\u4e00-\u9fff\u3400-\u4dbf]/.test(str);
  }

  function tokenizeText(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return [];

    // Preserve explicit user spacing first, then further split punctuation & CJK runs
    const rawParts = text.split(/\s+/);
    const out = [];

    for (const part of rawParts) {
      if (!part) continue;
      if (!hasCJK(part)) {
        // Split English words (keeping internal apostrophes like didn't) and punctuation
        const matches = part.match(/[A-Za-z0-9]+(?:'[A-Za-z]+)?|[^A-Za-z0-9\s]/g);
        if (matches) {
          for (const m of matches) out.push(m);
        }
        continue;
      }

      // Mixed or pure CJK chunk without spaces: greedy dictionary match
      let i = 0;
      while (i < part.length) {
        const ch = part[i];
        if (!isCJKChar(ch)) {
          // Consume ASCII word or single punctuation
          const asciiMatch = part.slice(i).match(/^[A-Za-z0-9]+(?:'[A-Za-z]+)?/);
          if (asciiMatch) {
            out.push(asciiMatch[0]);
            i += asciiMatch[0].length;
          } else {
            out.push(ch);
            i += 1;
          }
          continue;
        }
        // Try longest known Chinese word match at position i
        let matched = null;
        for (const w of ZH_COMMON_WORDS) {
          if (part.startsWith(w, i)) {
            matched = w;
            break;
          }
        }
        if (matched) {
          out.push(matched);
          i += matched.length;
        } else {
          // Group single CJK character (or if followed by '了' / '着' as common particle stay separate for clarity)
          out.push(ch);
          i += 1;
        }
      }
    }

    // Cap custom sentences to 16 tokens for crisp visual ergonomics
    return out.slice(0, 16);
  }

  function classifyCustomToken(tok, idx, allToks) {
    if (isPunct(tok)) return 'punct';
    const low = tok.toLowerCase();

    if (hasCJK(tok)) {
      if (LEX_ZH.pronoun.has(tok)) return 'pronoun';
      if (LEX_ZH.noun_a.has(tok)) return 'noun_a';
      if (LEX_ZH.noun_o.has(tok)) return 'noun_o';
      if (LEX_ZH.verb.has(tok)) return 'verb';
      if (LEX_ZH.adj_a.has(tok)) return 'adj_a';
      if (LEX_ZH.adj_o.has(tok)) return 'adj_o';
      if (LEX_ZH.adv.has(tok)) return 'adv';
      if (LEX_ZH.conj.has(tok)) return 'conj';
      if (LEX_ZH.prep.has(tok)) return 'prep';
      if (LEX_ZH.clf.has(tok)) return 'clf';
      // Heuristic fallback for unknown Chinese token
      if (tok.length >= 2) return idx <= 2 ? 'noun_a' : 'noun_g';
      return 'noun_g';
    }

    if (LEX_EN.det.has(low)) return 'det';
    if (LEX_EN.pronoun.has(low)) return 'pronoun';
    if (LEX_EN.aux.has(low)) return 'aux';
    if (LEX_EN.conj.has(low)) return 'conj';
    if (LEX_EN.prep.has(low)) return 'prep';
    if (LEX_EN.adv.has(low)) return 'adv';
    if (LEX_EN.adj_a.has(low)) return 'adj_a';
    if (LEX_EN.adj_o.has(low)) return 'adj_o';
    if (LEX_EN.noun_a.has(low)) return 'noun_a';
    if (LEX_EN.noun_o.has(low)) return 'noun_o';
    if (LEX_EN.verb.has(low)) return 'verb';

    // Morphological cues for unseen English words
    if (/(?:ly)$/.test(low) && low.length > 4) return 'adv';
    if (/(?:ing|ed)$/.test(low) && low.length > 4) return 'verb';
    if (/(?:ful|ous|ive|able|ible|less|ish)$/.test(low)) return 'adj_g';
    // Mild positional prior
    if (idx === 0 && allToks.length > 2) return 'noun_a';
    return 'noun_g';
  }

  function buildCustomSentence(rawText) {
    const pieces = tokenizeText(rawText);
    const safePieces = pieces.length > 0 ? pieces : ['The', 'model', 'reads', 'tokens', '.'];
    const lang = hasCJK(safePieces.join('')) ? 'zh' : 'en';

    // Inspect sentence adjectives to infer a realistic contextual cue for pronouns
    const roles = safePieces.map((t, i) => classifyCustomToken(t, i, safePieces));
    const hasAnimateAdj = roles.includes('adj_a');
    const hasObjectAdj = roles.includes('adj_o');
    const hasAnimateNoun = roles.includes('noun_a');
    const hasObjectNoun = roles.includes('noun_o');

    let pronounIdx = -1;
    const tokens = safePieces.map((text, idx) => {
      const role = roles[idx];
      const base = (ROLE_META[role] || ROLE_META.noun_g).base.slice();
      // Subtle deterministic micro-variation per token so identical roles differ slightly
      const h = stableHashId(text);
      const jitter = ((h % 17) - 8) * 0.006;
      const e = base.map((v, d) => Number((v + (d < 6 ? jitter * (d % 2 === 0 ? 1 : -1) : 0)).toFixed(3)));

      const tokObj = { text, role, id: h, e };
      if (role === 'pronoun') {
        if (pronounIdx === -1) pronounIdx = idx;
        const low = text.toLowerCase();
        const isHumanPron = low === 'he' || low === 'she' || text === '他' || text === '她';
        if (isHumanPron || (hasAnimateAdj && !hasObjectAdj)) {
          tokObj.ctx = [0.98, -0.24, -0.16, 0.02, 0.46, 0.20];
          tokObj.ctxReason = isHumanPron
            ? '人称代词性别/语义特征偏向句中有生实体'
            : '句中出现有生状态形容词，将代词 Query 拉向有生维度';
        } else if (hasObjectAdj && !hasAnimateAdj) {
          tokObj.ctx = [-0.24, 1.00, -0.16, 0.02, 0.46, 0.20];
          tokObj.ctxReason = '句中出现空间/物理形容词，将代词 Query 拉向客体维度';
        } else if (hasAnimateNoun && !hasObjectNoun) {
          tokObj.ctx = [0.68, 0.00, -0.12, 0.02, 0.20, 0.14];
          tokObj.ctxReason = '依据句中主要实体类别推断指代偏向';
        } else if (hasObjectNoun && !hasAnimateNoun) {
          tokObj.ctx = [0.00, 0.72, -0.12, 0.02, 0.20, 0.14];
          tokObj.ctxReason = '依据句中主要客体类别推断指代偏向';
        } else {
          tokObj.ctx = [0.28, 0.28, -0.12, 0.02, 0.16, 0.10];
          tokObj.ctxReason = '未检测到强消歧线索，代词保持平衡分布';
        }
      }
      return tokObj;
    });

    // Pick a smart default focus token (first pronoun, else first verb, else index 0)
    let focusIndex = pronounIdx;
    if (focusIndex === -1) focusIndex = roles.indexOf('verb');
    if (focusIndex === -1) focusIndex = Math.min(1, tokens.length - 1);

    return {
      id: 'custom',
      group: '自定义',
      pairId: null,
      lang,
      label: '自定义句子',
      subtitle: `${tokens.length} 个自动分词 Token`,
      text: safePieces.join(lang === 'zh' ? ' ' : ' '),
      focusIndex,
      note: '已对自定义句子完成自动分词与启发式语义角色编码；所有注意力权重仍严格由 Q·Kᵀ / (√dₖ·T) 与 Softmax 实时计算得出。',
      tokens
    };
  }

  function dot(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += a[i] * b[i];
    return s;
  }

  function matVec(vec, mat) {
    const outLen = mat[0].length;
    const out = new Array(outLen).fill(0);
    for (let k = 0; k < outLen; k++) {
      let s = 0;
      for (let d = 0; d < vec.length; d++) {
        s += vec[d] * mat[d][k];
      }
      out[k] = s;
    }
    return out;
  }

  function softmax(logits) {
    let maxVal = -Infinity;
    for (let i = 0; i < logits.length; i++) {
      if (logits[i] > maxVal) maxVal = logits[i];
    }
    if (!Number.isFinite(maxVal)) {
      return logits.map(() => 0);
    }
    const exps = new Array(logits.length);
    let sum = 0;
    for (let i = 0; i < logits.length; i++) {
      if (logits[i] === -Infinity) {
        exps[i] = 0;
      } else {
        const val = Math.exp(logits[i] - maxVal);
        exps[i] = val;
        sum += val;
      }
    }
    const probs = new Array(logits.length);
    for (let i = 0; i < logits.length; i++) {
      probs[i] = sum > 0 ? exps[i] / sum : 0;
    }
    return probs;
  }

  function shannonEntropy(probs) {
    let h = 0;
    for (let i = 0; i < probs.length; i++) {
      const p = probs[i];
      if (p > 1e-12) h -= p * Math.log(p);
    }
    return h;
  }

  function computePositionalEncoding(n) {
    // Span <= 4.3 rad across the sentence so ends never wrap around in local cosine dot product
    const step = n > 1 ? Math.min(0.40, 4.30 / (n - 1)) : 0;
    const start = -((n - 1) * step) / 2;
    const pes = [];
    for (let i = 0; i < n; i++) {
      const theta = start + i * step;
      pes.push([Math.cos(theta), Math.sin(theta), theta]);
    }
    return pes;
  }

  function computeHead(sentence, headDef, options) {
    const tokens = sentence.tokens;
    const n = tokens.length;
    const temperature = Math.max(0.1, Number(options.temperature) || 1.0);
    const causal = Boolean(options.causal);
    const useScaling = options.useScaling !== false; // default true: divide by sqrt(d_k)
    const scaleBase = useScaling ? SQRT_DK : 1.0;
    const divisor = scaleBase * temperature;

    const pes = computePositionalEncoding(n);

    // Step 1-2: Token Embedding E + PE (+ transparent contextual residual C if present)
    const embeddings = [];
    const posVectors = [];
    const ctxVectors = [];
    const inputs = []; // X_i = E_i + PE_i + C_i

    for (let i = 0; i < n; i++) {
      const tok = tokens[i];
      const e8 = [tok.e[0], tok.e[1], tok.e[2], tok.e[3], tok.e[4], tok.e[5], 0, 0];
      const p8 = [0, 0, 0, 0, 0, 0, pes[i][0], pes[i][1]];
      const c = tok.ctx || [0, 0, 0, 0, 0, 0];
      const c8 = [c[0], c[1], c[2], c[3], c[4], c[5], 0, 0];
      const x8 = new Array(D_MODEL);
      for (let d = 0; d < D_MODEL; d++) {
        x8[d] = e8[d] + p8[d] + c8[d];
      }
      embeddings.push(e8);
      posVectors.push(p8);
      ctxVectors.push(c8);
      inputs.push(x8);
    }

    // Step 3: Q, K, V linear projections
    const Q = inputs.map((x) => matVec(x, headDef.WQ));
    const K = inputs.map((x) => matVec(x, headDef.WK));
    const V = inputs.map((x) => matVec(x, headDef.WV));

    // Step 4-5: QK^T, scaling, causal mask, softmax
    const rawScores = new Array(n);
    const scaledScores = new Array(n);
    const maskedScores = new Array(n);
    const weights = new Array(n);
    const entropies = new Array(n);
    const outputs = new Array(n);
    const expDetails = new Array(n);

    for (let i = 0; i < n; i++) {
      const rawRow = new Array(n);
      const scaledRow = new Array(n);
      const maskedRow = new Array(n);
      for (let j = 0; j < n; j++) {
        const r = dot(Q[i], K[j]);
        const s = r / divisor;
        const m = causal && j > i ? -Infinity : s;
        rawRow[j] = r;
        scaledRow[j] = s;
        maskedRow[j] = m;
      }
      const wRow = softmax(maskedRow);

      // Compute shifted exponentials for pedagogical step-5 visualization
      let maxM = -Infinity;
      for (let j = 0; j < n; j++) {
        if (maskedRow[j] > maxM) maxM = maskedRow[j];
      }
      const shiftedExp = maskedRow.map((v) => (v === -Infinity ? 0 : Math.exp(v - maxM)));
      const expSum = shiftedExp.reduce((a, b) => a + b, 0);

      // Step 6: Weighted sum of V vectors
      const outVec = new Array(D_K).fill(0);
      for (let j = 0; j < n; j++) {
        const w = wRow[j];
        for (let k = 0; k < D_K; k++) {
          outVec[k] += w * V[j][k];
        }
      }

      rawScores[i] = rawRow;
      scaledScores[i] = scaledRow;
      maskedScores[i] = maskedRow;
      weights[i] = wRow;
      entropies[i] = shannonEntropy(wRow);
      outputs[i] = outVec;
      expDetails[i] = { maxLogit: maxM, exps: shiftedExp, sum: expSum };
    }

    return {
      head: headDef,
      embeddings,
      posVectors,
      ctxVectors,
      inputs,
      Q,
      K,
      V,
      rawScores,
      scaledScores,
      maskedScores,
      weights,
      entropies,
      outputs,
      expDetails,
      divisor,
      scaleBase,
      temperature,
      causal
    };
  }

  function computeAllHeads(sentence, options = {}) {
    const opts = {
      temperature: options.temperature !== undefined ? options.temperature : 1.0,
      causal: Boolean(options.causal),
      useScaling: options.useScaling !== false
    };
    const heads = HEAD_DEFS.map((hd) => computeHead(sentence, hd, opts));
    const n = sentence.tokens.length;

    // Merged average matrix across all 4 heads
    const avgWeights = new Array(n);
    const avgEntropies = new Array(n);
    for (let i = 0; i < n; i++) {
      const row = new Array(n).fill(0);
      for (let h = 0; h < heads.length; h++) {
        for (let j = 0; j < n; j++) {
          row[j] += heads[h].weights[i][j] / heads.length;
        }
      }
      avgWeights[i] = row;
      avgEntropies[i] = shannonEntropy(row);
    }

    return {
      sentence,
      options: opts,
      heads,
      avgWeights,
      avgEntropies,
      dModel: D_MODEL,
      dK: D_K,
      sqrtDk: SQRT_DK
    };
  }

  function getPresetById(id) {
    return PRESETS.find((p) => p.id === id) || PRESETS[0];
  }

  function computePairDelta(sentenceA, sentenceB, headIndex, queryIndex, options) {
    const resA = computeAllHeads(sentenceA, options);
    const resB = computeAllHeads(sentenceB, options);
    const rowA = headIndex === 'all' ? resA.avgWeights[queryIndex] : resA.heads[headIndex].weights[queryIndex];
    const rowB = headIndex === 'all' ? resB.avgWeights[queryIndex] : resB.heads[headIndex].weights[queryIndex];
    const len = Math.min(rowA.length, rowB.length);
    const deltas = new Array(len);
    for (let j = 0; j < len; j++) {
      deltas[j] = rowA[j] - rowB[j];
    }
    return deltas;
  }

  function formatPct(weight, decimals = 0) {
    const pct = weight * 100;
    if (weight === 0) return '0%';
    if (decimals === 0) {
      if (pct > 0 && pct < 0.5) return '<1%';
      return `${Math.round(pct)}%`;
    }
    return `${pct.toFixed(decimals)}%`;
  }

  function formatNum(val, decimals = 2) {
    if (val === -Infinity) return '-∞';
    if (!Number.isFinite(val)) return String(val);
    const clean = Math.abs(val) < 1e-10 ? 0 : val;
    return clean.toFixed(decimals);
  }

  const AttentionEngine = {
    D_MODEL,
    D_K,
    SQRT_DK,
    DIM_LABELS,
    VALUE_LABELS,
    HEAD_DEFS,
    ROLE_META,
    PRESETS,
    getPresetById,
    tokenizeText,
    buildCustomSentence,
    computeHead,
    computeAllHeads,
    computePairDelta,
    dot,
    matVec,
    softmax,
    shannonEntropy,
    formatPct,
    formatNum
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AttentionEngine;
  }
  root.AttentionEngine = AttentionEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
