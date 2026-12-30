/**
 * Transformer Self-Attention Interactive Lab — Core Mathematical Engine
 * Pure zero-dependency JavaScript (ES6+, compatible with inline single-file HTML).
 *
 * Exposes window.AttnLab.Engine (and globalThis.AttnLab.Engine).
 */
(function (global) {
  'use strict';

  const AttnLab = (global.AttnLab = global.AttnLab || {});

  const D_MODEL = 8;
  const D_K = 8;
  const SQRT_DK = Math.sqrt(D_K);

  const DIM_LABELS = [
    '实体/主语',
    '空间/客体',
    '动作/谓语',
    '属性/状态',
    '指代/关联',
    '修饰/限定',
    '语义显著',
    '位置/结构',
  ];

  const HEADS = [
    {
      id: 0,
      key: 'coref',
      name: 'Head 1',
      title: '指代消歧',
      subtitle: 'Coreference & Disambiguation',
      color: '#4F46E5',
      darkColor: '#818CF8',
      rgb: [79, 70, 229],
      darkRgb: [129, 140, 248],
      description: '追踪代词与先行词及语境线索之间的长距离语义指代关系（如 it → animal/street，他 → 小明）。',
    },
    {
      id: 1,
      key: 'syntax',
      name: 'Head 2',
      title: '动宾语法',
      subtitle: 'Syntactic Dependencies',
      color: '#0D9488',
      darkColor: '#2DD4BF',
      rgb: [13, 148, 136],
      darkRgb: [45, 212, 191],
      description: '捕捉主谓宾结构、冠词/量词与名词搭配、副词与形容词修饰等句法依存关系。',
    },
    {
      id: 2,
      key: 'local',
      name: 'Head 3',
      title: '局部邻近词',
      subtitle: 'Local Positional Window',
      color: '#D97706',
      darkColor: '#FBBF24',
      rgb: [217, 119, 6],
      darkRgb: [251, 191, 36],
      description: '基于多频位置内积聚焦紧邻的前后词（i-1, i, i+1），构建短语级局部上下文窗口。',
    },
    {
      id: 3,
      key: 'global',
      name: 'Head 4',
      title: '全局语义',
      subtitle: 'Global Semantic Anchors',
      color: '#9333EA',
      darkColor: '#C084FC',
      rgb: [147, 51, 234],
      darkRgb: [192, 132, 252],
      description: '跨越全句聚合核心实词与标点/分句锚点，维持整句主题的全局语义一致性。',
    },
  ];

  // =========================================================================
  // Built-in Pedagogical Presets (exact texts from docs/plan.md + 4th classic)
  // =========================================================================

  const PRESETS = [
    {
      id: 'en-tired',
      group: 'winograd',
      badge: '1A · 消歧对比',
      shortLabel: '例句 1A (tired)',
      title: 'Winograd 经典消歧 A：疲惫的动物',
      text: "The animal didn't cross the street because it was too tired.",
      tokens: ['The', 'animal', "didn't", 'cross', 'the', 'street', 'because', 'it', 'was', 'too', 'tired', '.'],
      defaultQueryIndex: 7, // "it"
      defaultKeyIndex: 1,   // "animal"
      lang: 'en',
      insight: '在 Head 1（指代消歧）中，悬停或点击 "it" 时，注意力高度聚焦于 "animal" 与语境线索 "tired"——模型凭借“疲惫”这一生命体属性判断 it 指代动物。',
      causalInsight: '开启 GPT 因果掩码后，"it"（位置 7）无法偷看未来的 "tired"（位置 10），未来词权重变为 -∞ → 0%；模型需在后续位置（如点击 "tired"）回头汇聚前文完成消歧。',
      roles: ['det', 'noun-anim', 'aux', 'verb', 'det', 'noun-place', 'conj', 'pron', 'copula', 'adv', 'adj-anim', 'punct'],
      contextCue: 'animate',
    },
    {
      id: 'en-wide',
      group: 'winograd',
      badge: '1B · 消歧对比',
      shortLabel: '例句 1B (wide)',
      title: 'Winograd 经典消歧 B：宽阔的街道',
      text: "The animal didn't cross the street because it was too wide.",
      tokens: ['The', 'animal', "didn't", 'cross', 'the', 'street', 'because', 'it', 'was', 'too', 'wide', '.'],
      defaultQueryIndex: 7, // "it"
      defaultKeyIndex: 5,   // "street"
      lang: 'en',
      insight: '仅把句尾一词从 "tired" 改为 "wide"，"it" 的注意力重心便戏剧性地从 "animal" 切换至 "street" 与 "wide"！这就是自注意力动态理解语境的威力。',
      causalInsight: '开启 GPT 因果掩码后，"it" 无法访问未来的 "wide"（右上角矩阵灰显为 -∞ → 0%），点击句尾 "wide" 可观察解码器如何单向回望 "street" 与 "it"。',
      roles: ['det', 'noun-anim', 'aux', 'verb', 'det', 'noun-place', 'conj', 'pron', 'copula', 'adv', 'adj-place', 'punct'],
      contextCue: 'spatial',
    },
    {
      id: 'zh-xiaoming',
      group: 'zh',
      badge: '2 · 中文例句',
      shortLabel: '例句 2 (中文)',
      title: '中文指代消歧与动宾结构',
      text: '小明 给 朋友 寄了 一封 信 ， 他 非常 开心 。',
      tokens: ['小明', '给', '朋友', '寄了', '一封', '信', '，', '他', '非常', '开心', '。'],
      defaultQueryIndex: 7, // "他"
      defaultKeyIndex: 0,   // "小明"
      lang: 'zh',
      insight: '悬停 "他" 时，Head 1（指代消歧）强关注施事主语 "小明" 与情绪线索 "开心"；切换至 Head 2（动宾语法）并悬停 "寄了"，可直观看到谓语同时连接 "信"、"小明" 与 "朋友"。',
      causalInsight: '在 GPT 因果掩码模式下，"他" 只能关注左侧已出现词元（"小明"、"朋友"、"寄了" 等），右侧尚未生成的 "非常"、"开心"、"。" 全部被遮蔽为 -∞ → 0%。',
      roles: ['noun-anim', 'prep', 'noun-person2', 'verb', 'classifier', 'noun-obj', 'punct-mid', 'pron', 'adv', 'adj-anim', 'punct'],
      contextCue: 'animate',
    },
    {
      id: 'en-bank',
      group: 'polysemy',
      badge: '3 · 一词多义',
      shortLabel: '例句 3 (bank)',
      title: '一词多义消歧：河岸 vs 银行',
      text: 'The fisherman sat on the river bank waiting for fish.',
      tokens: ['The', 'fisherman', 'sat', 'on', 'the', 'river', 'bank', 'waiting', 'for', 'fish', '.'],
      defaultQueryIndex: 6, // "bank"
      defaultKeyIndex: 5,   // "river"
      lang: 'en',
      insight: '"bank" 既有“银行”也有“河岸”之意。悬停 "bank" 时，Head 1 强关注 "river"、"fisherman" 与 "fish"，将其词向量精准拉向“河岸”语义空间。',
      causalInsight: '开启因果掩码后，"bank"（位置 6）可依据左侧的 "river" 与 "fisherman" 立刻消歧，而右侧未来词 "waiting"、"for"、"fish" 被遮蔽为 -∞ → 0%。',
      roles: ['det', 'noun-anim', 'verb', 'prep', 'det', 'noun-place', 'noun-poly', 'verb2', 'prep2', 'noun-obj', 'punct'],
      contextCue: 'river-bank',
    },
  ];

  // =========================================================================
  // Deterministic Hash & Linguistic Lexicons for Custom Sentences
  // =========================================================================

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function seededRange(seed, idx, min, max) {
    let x = (seed ^ Math.imul(idx + 1, 2654435761)) >>> 0;
    x ^= x >>> 16;
    x = Math.imul(x, 2246822507) >>> 0;
    x ^= x >>> 13;
    x = Math.imul(x, 3266489909) >>> 0;
    x ^= x >>> 16;
    const t = (x >>> 0) / 4294967295;
    return min + t * (max - min);
  }

  const ZH_COMMON_WORDS = new Set([
    '小明', '小红', '朋友', '老师', '学生', '大家', '我们', '你们', '他们', '她们', '它们',
    '寄了', '写了', '买了', '看了', '吃了', '给了', '去了', '来了', '做了', '说了', '觉得', '认为', '喜欢', '希望', '发布', '发布了', '设计', '学习', '理解', '关注',
    '一封', '一个', '一本', '一只', '一条', '一件', '一张', '新款', '非常', '特别', '十分', '已经', '正在', '因为', '所以', '但是', '如果', '虽然', '而且', '然后', '今天', '昨天', '明天',
    '开心', '高兴', '难过', '疲惫', '宽阔', '美丽', '聪明', '流畅', '惊艳', '强大', '重要', '清楚', '快速', '温暖',
    '手机', '电脑', '苹果', '香蕉', '汽车', '街道', '河岸', '银行', '世界', '模型', '机制', '向量', '注意', '注意力', '语言', '句子', '故事', '礼物', '天气', '公园', '学校', '咖啡', '电影', '音乐',
    '没有', '不能', '不会', '不是', '可以', '能够', '需要', '应该', '自己', '什么', '怎么', '为什么',
  ]);

  const EN_PRONOUNS = new Set(['it', 'he', 'she', 'they', 'him', 'her', 'them', 'this', 'that', 'itself', 'himself', 'herself', 'who', 'which']);
  const ZH_PRONOUNS = new Set(['他', '她', '它', '他们', '她们', '它们', '自己', '这', '那', '其']);
  const EN_DETS = new Set(['the', 'a', 'an', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'some', 'any', 'every', 'each']);
  const EN_AUX = new Set(["didn't", "doesn't", "don't", "wasn't", "weren't", "isn't", "aren't", "can't", "couldn't", "won't", 'did', 'does', 'do', 'will', 'would', 'could', 'should', 'can', 'may', 'might', 'not', 'has', 'have', 'had']);
  const EN_COPULA = new Set(['was', 'were', 'is', 'are', 'am', 'be', 'been', 'being', 'became', 'seems', 'felt']);
  const EN_PREP = new Set(['in', 'on', 'at', 'to', 'for', 'with', 'by', 'from', 'of', 'into', 'onto', 'over', 'under', 'near', 'about', 'through', 'between']);
  const EN_CONJ = new Set(['because', 'and', 'but', 'or', 'so', 'while', 'when', 'if', 'although', 'though', 'since', 'that', 'then']);
  const EN_ADV = new Set(['too', 'very', 'really', 'quite', 'extremely', 'always', 'never', 'often', 'quickly', 'slowly', 'suddenly', 'just', 'already', 'also']);
  const EN_VERBS = new Set(['cross', 'crossed', 'sat', 'sit', 'waiting', 'wait', 'ran', 'run', 'ate', 'eat', 'saw', 'see', 'gave', 'give', 'sent', 'send', 'fit', 'loves', 'love', 'likes', 'like', 'reads', 'read', 'wrote', 'write', 'plays', 'play', 'chased', 'chase', 'barked', 'walked', 'watched', 'watch', 'bought', 'buy', 'made', 'make', 'found', 'find', 'helped', 'help', 'learned', 'learn', 'attends', 'attend']);
  const EN_ADJ_ANIM = new Set(['tired', 'happy', 'hungry', 'sleepy', 'angry', 'excited', 'afraid', 'scared', 'sick', 'bored', 'nervous', 'brave', 'smart', 'clever', 'sad', 'proud', 'exhausted', 'weak']);
  const EN_ADJ_PLACE = new Set(['wide', 'narrow', 'steep', 'long', 'short', 'big', 'small', 'large', 'heavy', 'full', 'empty', 'dark', 'bright', 'deep', 'slippery', 'icy', 'crowded', 'busy', 'broken', 'cold', 'hot', 'tall', 'high', 'fast', 'smooth']);
  const EN_NOUN_ANIM = new Set(['animal', 'dog', 'cat', 'bird', 'horse', 'lion', 'child', 'boy', 'girl', 'man', 'woman', 'person', 'fisherman', 'teacher', 'student', 'doctor', 'alice', 'bob', 'tom', 'mary', 'john', 'king', 'queen', 'robot', 'agent', 'user']);
  const EN_NOUN_PLACE = new Set(['street', 'road', 'bridge', 'river', 'bank', 'suitcase', 'box', 'bag', 'room', 'house', 'city', 'park', 'table', 'chair', 'car', 'train', 'book', 'letter', 'phone', 'trophy', 'mountain', 'water', 'ocean', 'forest', 'building', 'door', 'window', 'school', 'office']);

  const ZH_VERBS = new Set(['给', '寄了', '写了', '买了', '看了', '吃了', '去了', '来了', '做了', '说了', '觉得', '认为', '喜欢', '希望', '发布', '发布了', '设计', '学习', '理解', '关注', '看', '吃', '写', '买', '送', '打', '去', '来', '是', '有', '跑', '走', '坐', '拿']);
  const ZH_PREP = new Set(['给', '把', '被', '在', '从', '向', '对', '往', '用', '跟', '和', '与']);
  const ZH_ADV = new Set(['非常', '很', '太', '特别', '十分', '真', '更', '最', '都', '也', '已经', '正在', '不', '没', '没有']);
  const ZH_CONJ = new Set(['因为', '所以', '但是', '但', '而且', '如果', '虽然', '然后', '并且']);
  const ZH_CLASSIFIERS = new Set(['一封', '一个', '一本', '一只', '一条', '一件', '一张', '位', '个', '本', '只', '条', '封', '张', '台']);
  const ZH_ADJ_ANIM = new Set(['开心', '高兴', '难过', '疲惫', '累', '饿', '害怕', '激动', '聪明', '勇敢', '生气', '满意']);
  const ZH_ADJ_OBJ = new Set(['宽阔', '宽', '大', '小', '重', '轻', '流畅', '惊艳', '漂亮', '美丽', '好用', '便宜', '贵', '快', '慢', '清晰', '强大', '重要', '温暖', '冷', '热']);
  const ZH_NOUN_ANIM = new Set(['小明', '小红', '朋友', '老师', '学生', '大家', '妈妈', '爸爸', '哥哥', '妹妹', '小猫', '小狗', '动物', '孩子', '医生', '工程师', '用户']);

  const PUNCT_RE = /^[.,!?;:'"()[\]{}，。！？；：、“”‘’（）【】《》—…-]+$/;
  const CJK_RE = /[\u4e00-\u9fff]/;

  /**
   * Smart tokenizer supporting English (with contractions & punctuation),
   * space-delimited Chinese, unspaced Chinese (greedy lexicon + chars), and mixed text.
   */
  function tokenize(text, maxTokens) {
    const limit = maxTokens || 18;
    const cleaned = String(text || '').trim();
    if (!cleaned) return [];

    // Check if matches a built-in preset exactly
    for (let i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].text.trim() === cleaned) {
        return PRESETS[i].tokens.slice();
      }
    }

    const hasCJK = CJK_RE.test(cleaned);
    const hasSpaces = /\s+/.test(cleaned);
    const tokens = [];

    if (hasCJK && hasSpaces) {
      // User already separated words with spaces (like Chinese preset)
      const parts = cleaned.split(/\s+/);
      for (const part of parts) {
        if (!part) continue;
        // Split trailing/leading punctuation attached to words
        const sub = part.match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)?|[\u4e00-\u9fff]+|[.,!?;:，。！？；：、“”‘’（）()[\]—…-]/g);
        if (sub) {
          for (const s of sub) tokens.push(s);
        } else {
          tokens.push(part);
        }
      }
    } else if (hasCJK) {
      // Greedy max-match (3 -> 2 -> 1) for unspaced Chinese + English runs + punctuation
      let i = 0;
      while (i < cleaned.length) {
        const ch = cleaned[i];
        if (/\s/.test(ch)) {
          i++;
          continue;
        }
        // English/number token
        if (/[A-Za-z0-9]/.test(ch)) {
          const m = cleaned.slice(i).match(/^[A-Za-z0-9]+(?:['’][A-Za-z]+)?/);
          if (m) {
            tokens.push(m[0]);
            i += m[0].length;
            continue;
          }
        }
        // CJK greedy dictionary match (3 chars, then 2 chars, then 1 char)
        if (CJK_RE.test(ch)) {
          let matched = null;
          for (let len = 3; len >= 2; len--) {
            const cand = cleaned.slice(i, i + len);
            if (cand.length === len && ZH_COMMON_WORDS.has(cand)) {
              matched = cand;
              break;
            }
          }
          if (matched) {
            tokens.push(matched);
            i += matched.length;
          } else {
            tokens.push(ch);
            i++;
          }
          continue;
        }
        // Punctuation or symbol
        tokens.push(ch);
        i++;
      }
    } else {
      // Pure English / Latin tokenization preserving contractions like didn't
      const matches = cleaned.match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)?|[.,!?;:()[\]"'—–-]/g);
      if (matches) {
        for (const m of matches) tokens.push(m);
      }
    }

    return tokens.slice(0, limit);
  }

  function classifyTokenRole(tok, idx, tokens) {
    const low = tok.toLowerCase();
    if (PUNCT_RE.test(tok)) {
      return (tok === ',' || tok === '，' || tok === ';' || tok === '；') ? 'punct-mid' : 'punct';
    }
    if (CJK_RE.test(tok)) {
      if (ZH_PRONOUNS.has(tok)) return 'pron';
      if (ZH_CONJ.has(tok)) return 'conj';
      if (ZH_ADV.has(tok)) return 'adv';
      if (ZH_CLASSIFIERS.has(tok)) return 'classifier';
      if (ZH_ADJ_ANIM.has(tok)) return 'adj-anim';
      if (ZH_ADJ_OBJ.has(tok)) return 'adj-place';
      if (ZH_PREP.has(tok) && tok !== '给') return 'prep';
      if (tok === '给') return 'prep';
      if (ZH_VERBS.has(tok) || /了$/.test(tok)) return 'verb';
      if (ZH_NOUN_ANIM.has(tok)) return 'noun-anim';
      return idx < tokens.length / 2 ? 'noun-anim' : 'noun-obj';
    } else {
      if (EN_PRONOUNS.has(low)) return 'pron';
      if (EN_DETS.has(low)) return 'det';
      if (EN_AUX.has(low)) return 'aux';
      if (EN_COPULA.has(low)) return 'copula';
      if (EN_CONJ.has(low)) return 'conj';
      if (EN_PREP.has(low)) return 'prep';
      if (EN_ADV.has(low)) return 'adv';
      if (EN_ADJ_ANIM.has(low)) return 'adj-anim';
      if (EN_ADJ_PLACE.has(low)) return 'adj-place';
      if (EN_VERBS.has(low) || /(?:ing|ed)$/.test(low)) return 'verb';
      if (EN_NOUN_ANIM.has(low)) return 'noun-anim';
      if (EN_NOUN_PLACE.has(low)) return 'noun-place';
      if (/(?:ous|ful|less|able|ible|ish|ive|y)$/.test(low) && low.length > 3) return 'adj-place';
      return idx < tokens.length / 2 ? 'noun-anim' : 'noun-place';
    }
  }

  function roleLabel(role) {
    const map = {
      'det': '冠词 DET',
      'noun-anim': '实体名词 NOUN',
      'noun-person2': '人物名词 NOUN',
      'noun-place': '空间/物体 NOUN',
      'noun-obj': '客体名词 NOUN',
      'noun-poly': '多义词 NOUN',
      'aux': '助动词 AUX',
      'verb': '核心动词 VERB',
      'verb2': '伴随动词 VERB',
      'copula': '系动词 COP',
      'conj': '连词 CONJ',
      'pron': '代词 PRON',
      'adv': '程度副词 ADV',
      'adj-anim': '状态形容词 ADJ',
      'adj-place': '属性形容词 ADJ',
      'prep': '介词 PREP',
      'prep2': '介词 PREP',
      'classifier': '量词 CLF',
      'punct-mid': '分句标点 PUNCT',
      'punct': '句末标点 PUNCT',
    };
    return map[role] || '词元 TOKEN';
  }

  // =========================================================================
  // Token Embeddings (E) & Vaswani Sinusoidal Positional Encodings (PE)
  // =========================================================================

  function computePositionalEncoding(pos) {
    const pe = new Array(D_MODEL);
    for (let k = 0; k < D_MODEL / 2; k++) {
      const denom = Math.pow(100, (2 * k) / D_MODEL);
      const angle = pos / denom;
      pe[2 * k] = round4(Math.sin(angle));
      pe[2 * k + 1] = round4(Math.cos(angle));
    }
    return pe;
  }

  function computeTokenEmbedding(token, role) {
    const seed = hashString(token.toLowerCase());
    const base = new Array(D_MODEL).fill(0).map((_, d) => seededRange(seed, d, -0.25, 0.25));

    // Semantically grounded dimensions:
    // [0:实体/主语, 1:空间/客体, 2:动作/谓语, 3:属性/状态, 4:指代/关联, 5:修饰/限定, 6:语义显著, 7:位置/结构]
    const templates = {
      'noun-anim':    [ 1.35, -0.15,  0.10,  0.25,  0.40, -0.10,  1.05,  0.15],
      'noun-person2': [ 1.10,  0.15,  0.05,  0.15,  0.35, -0.05,  0.90,  0.10],
      'noun-place':   [-0.10,  1.40,  0.05,  0.20,  0.30,  0.10,  1.00,  0.10],
      'noun-obj':     [ 0.05,  1.30,  0.15,  0.10,  0.20,  0.15,  0.95,  0.05],
      'noun-poly':    [ 0.20,  1.25, -0.05,  0.35,  0.65,  0.05,  1.15,  0.10],
      'verb':         [ 0.30,  0.35,  1.40,  0.10,  0.10, -0.15,  0.95,  0.20],
      'verb2':        [ 0.25,  0.20,  1.25,  0.25,  0.10, -0.10,  0.80,  0.15],
      'adj-anim':     [ 0.65, -0.30,  0.10,  1.40,  0.35,  0.20,  1.10, -0.05],
      'adj-place':    [-0.25,  0.70,  0.05,  1.40,  0.35,  0.20,  1.10, -0.05],
      'pron':         [ 0.45,  0.45,  0.05,  0.15,  1.45, -0.10,  0.70,  0.30],
      'det':          [ 0.15,  0.15, -0.25, -0.15,  0.10,  1.20, -0.40,  0.60],
      'classifier':   [ 0.05,  0.35, -0.15,  0.05,  0.10,  1.25,  0.10,  0.45],
      'aux':          [ 0.05, -0.10,  0.85,  0.10, -0.05,  0.65, -0.10,  0.50],
      'copula':       [ 0.10,  0.10,  0.70,  0.55,  0.25,  0.25, -0.20,  0.45],
      'adv':          [-0.05, -0.05,  0.20,  0.80,  0.05,  1.15,  0.20,  0.30],
      'prep':         [ 0.10,  0.45,  0.35, -0.10,  0.20,  0.75, -0.15,  0.65],
      'prep2':        [ 0.10,  0.40,  0.30, -0.10,  0.20,  0.75, -0.15,  0.65],
      'conj':         [ 0.00,  0.00,  0.15,  0.15,  0.55,  0.25,  0.10,  1.10],
      'punct-mid':    [-0.10, -0.10, -0.15, -0.10,  0.15, -0.20,  0.35,  1.35],
      'punct':        [-0.15, -0.15, -0.20, -0.15,  0.10, -0.25,  0.55,  1.45],
    };

    const tpl = templates[role] || [0.3, 0.3, 0.2, 0.2, 0.1, 0.1, 0.4, 0.2];
    return tpl.map((v, d) => round4(v + base[d]));
  }

  function addVectors(a, b, scaleB) {
    const s = scaleB === undefined ? 1 : scaleB;
    return a.map((v, i) => round4(v + s * b[i]));
  }

  function dotProduct(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      sum += a[i] * b[i];
    }
    return sum;
  }

  function cosineSimilarity(a, b) {
    let ab = 0;
    let aa = 0;
    let bb = 0;
    for (let i = 0; i < a.length; i++) {
      ab += a[i] * b[i];
      aa += a[i] * a[i];
      bb += b[i] * b[i];
    }
    const denom = Math.sqrt(aa) * Math.sqrt(bb);
    return denom > 1e-12 ? ab / denom : 0;
  }

  function round4(v) {
    return Math.round(v * 10000) / 10000;
  }

  // =========================================================================
  // Authentic Per-Head Q, K, V Generators (ℝ^8)
  // Every attention logit is computed strictly via Q[i] · K[j] / (τ · √d_k)
  // =========================================================================

  /**
   * Head 1 (Coreference & Semantic Disambiguation)
   * Dimensions:
   *  0: animate entity antecedent
   *  1: inanimate / spatial entity antecedent
   *  2: animate state / cue (tired, 开心, fisherman)
   *  3: spatial / physical cue (wide, river, bank)
   *  4: secondary person / social entity (朋友)
   *  5: discourse / subject bridge
   *  6: self-stability
   *  7: coref-pair amplifier
   */
  function buildCorefQKV(tokens, roles, contextCue, X) {
    const N = tokens.length;
    const Q = [];
    const K = [];
    const V = [];

    // Detect context cue for custom sentences
    let cue = contextCue;
    if (!cue) {
      const hasAnimAdj = roles.includes('adj-anim');
      const hasPlaceAdj = roles.includes('adj-place');
      if (hasPlaceAdj && !hasAnimAdj) cue = 'spatial';
      else cue = 'animate';
    }

    for (let i = 0; i < N; i++) {
      const role = roles[i];
      const tok = tokens[i].toLowerCase();
      let q = [0.25, 0.25, 0.15, 0.15, 0.10, 0.35, 0.55, 0.25];
      let k = [0.20, 0.20, 0.15, 0.15, 0.10, 0.25, 0.55, 0.20];

      if (role === 'noun-anim') {
        // Primary animate entity (animal, 小明, fisherman)
        q = [1.80, 0.10, 1.95, 0.05, 0.40, 0.85, 0.70, 1.05];
        k = [2.65, 0.00, 0.45, 0.00, 0.25, 0.55, 0.30, 1.25];
      } else if (role === 'noun-person2') {
        // Secondary animate entity (朋友)
        q = [1.20, 0.50, 0.40, 0.10, 1.50, 0.90, 0.65, 0.85];
        k = [0.85, 0.25, 0.15, 0.00, 1.90, 0.65, 0.40, 0.45];
      } else if (role === 'noun-place') {
        // Spatial / location noun (street, river)
        q = [0.10, 1.85, 0.05, 2.00, 0.05, 0.75, 0.65, 1.05];
        k = [0.00, 2.65, 0.00, 0.55, 0.00, 0.45, 0.30, 1.25];
      } else if (role === 'noun-obj') {
        // Object noun (信, fish)
        q = [0.65, 1.45, 0.20, 0.85, 0.50, 0.90, 0.70, 0.80];
        k = [0.15, 1.75, 0.15, 0.75, 0.25, 0.60, 0.45, 0.55];
      } else if (role === 'noun-poly') {
        // Polysemous target (bank in "river bank")
        q = [1.25, 2.75, 0.30, 2.25, 0.00, 0.60, 0.35, 1.45];
        k = [0.35, 2.20, 0.15, 1.80, 0.00, 0.55, 0.60, 1.15];
      } else if (role === 'pron') {
        // Pronoun (it, 他) — contextually disambiguated!
        if (cue === 'spatial') {
          // 1B: "it" -> strongly attends to "street" (~54%) and "wide" (~28%)
          q = [0.10, 3.85, -0.35, 2.95, 0.05, 0.45, 0.25, 1.55];
          k = [0.15, 0.90, -0.10, 0.65, 0.05, 0.40, 1.25, 0.55];
        } else {
          // 1A ("it" -> "animal" + "tired") & Chinese ("他" -> "小明" + "开心")
          q = [3.85, 0.10, 2.95, -0.35, 0.40, 0.45, 0.25, 1.55];
          k = [0.90, 0.15, 0.65, -0.10, 0.20, 0.40, 1.25, 0.55];
        }
      } else if (role === 'adj-anim') {
        // Animate predicate (tired, 开心) -> refers back to animate entity & pronoun
        q = [2.60, -0.10, 1.05, -0.20, 0.35, 0.65, 0.70, 1.35];
        k = [0.45, -0.10, 2.95, -0.25, 0.15, 0.25, 0.35, 0.85];
      } else if (role === 'adj-place') {
        // Spatial predicate (wide) -> refers back to spatial entity & pronoun
        q = [-0.10, 2.60, -0.20, 1.05, 0.00, 0.65, 0.70, 1.35];
        k = [-0.10, 0.45, -0.25, 2.95, 0.00, 0.25, 0.35, 0.85];
      } else if (role === 'verb' || role === 'verb2') {
        q = [1.45, 1.35, 0.55, 0.55, 0.70, 1.15, 0.60, 0.65];
        k = [0.40, 0.40, 0.35, 0.35, 0.35, 0.95, 0.50, 0.30];
      } else if (role === 'copula') {
        q = [0.85, 0.85, 1.45, 1.45, 0.15, 0.90, 0.50, 0.75];
        k = [0.20, 0.20, 0.40, 0.40, 0.10, 0.50, 0.65, 0.25];
      } else if (role === 'conj') {
        q = [1.10, 1.10, 1.10, 1.10, 0.25, 1.05, 0.45, 0.80];
        k = [0.25, 0.25, 0.35, 0.35, 0.15, 0.65, 0.60, 0.35];
      } else if (role === 'adv') {
        q = [0.25, 0.25, 2.25, 2.25, 0.05, 0.45, 0.55, 0.70];
        k = [0.10, 0.10, 0.55, 0.55, 0.05, 0.30, 0.60, 0.20];
      } else if (role === 'det' || role === 'classifier') {
        // First determiner leans toward animate/early noun, later determiner leans toward spatial/object noun
        const isFirstHalf = i < N * 0.35;
        q = isFirstHalf
          ? [2.10, 0.30, 0.10, 0.05, 0.15, 0.55, 0.50, 0.70]
          : [0.25, 2.15, 0.05, 0.15, 0.15, 0.55, 0.50, 0.70];
        k = [0.10, 0.10, 0.05, 0.05, 0.05, 0.35, 0.65, 0.10];
      } else if (role === 'aux' || role === 'prep' || role === 'prep2') {
        q = [0.65, 0.75, 0.35, 0.35, 0.65, 1.35, 0.50, 0.40];
        k = [0.15, 0.15, 0.10, 0.10, 0.20, 0.60, 0.60, 0.15];
      } else if (role === 'punct-mid' || role === 'punct') {
        q = [1.20, 1.10, 0.90, 0.90, 0.45, 0.95, 0.60, 0.75];
        k = [0.05, 0.05, 0.05, 0.05, 0.05, 0.25, 0.75, 0.10];
      }

      // Special river-bank semantic refinement for Preset 3
      if (cue === 'river-bank') {
        if (tok === 'river') {
          k = [0.20, 3.05, 0.15, 2.15, 0.00, 0.50, 0.35, 1.35];
          q = [0.55, 2.15, 0.20, 1.95, 0.00, 0.55, 0.55, 1.10];
        } else if (tok === 'fisherman') {
          k = [2.45, 0.40, 0.85, 0.35, 0.00, 0.55, 0.35, 1.05];
        } else if (tok === 'fish') {
          k = [0.85, 1.35, 0.75, 1.65, 0.00, 0.50, 0.40, 0.95];
        }
      }

      // Small deterministic lexical variation so distinct words have unique sub-components
      const h = hashString('coref:' + tok + ':' + i);
      q = q.map((val, d) => round4(val + seededRange(h, d, -0.06, 0.06)));
      k = k.map((val, d) => round4(val + seededRange(h, d + 16, -0.06, 0.06)));

      // Value vector carries clear semantic identity (so Output z_i visibly shifts between animal/tired vs street/wide!)
      const v = X[i].map((val, d) => round4(0.55 * val + 0.45 * k[d]));

      Q.push(q);
      K.push(k);
      V.push(v);
    }

    return { Q, K, V };
  }

  /**
   * Head 2 (Syntactic / Predicate-Argument Dependencies)
   * Asymmetric Q/K syntactic slots (demonstrating why W_Q != W_K in Transformers!):
   *  0: IS_SUBJECT_NOUN (verbs query subjects)
   *  1: IS_OBJECT_NOUN  (verbs & preps query direct objects)
   *  2: IS_RECIPIENT_OR_PREP (verbs query indirect objects/preps; aux/adv slot)
   *  3: IS_VERB_HEAD    (subjects, objects, aux query governing verb)
   *  4: IS_NP1_HEAD     (NP1 determiner queries NP1 noun)
   *  5: IS_NP2_HEAD     (NP2 determiner/classifier queries NP2 noun)
   *  6: IS_PRED_ADJ     (adverbs, copula, subordinate pronoun query predicate adj)
   *  7: IS_CLAUSE_PIVOT (predicate adj & conj query copula/pronoun pivot)
   */
  function buildSyntaxQKV(tokens, roles, X) {
    const N = tokens.length;
    const Q = [];
    const K = [];
    const V = [];

    // Locate key noun indices to distinguish NP1 vs NP2 cleanly
    let firstNounIdx = -1;
    let secondNounIdx = -1;
    for (let i = 0; i < N; i++) {
      if (roles[i].startsWith('noun')) {
        if (firstNounIdx === -1) firstNounIdx = i;
        else if (secondNounIdx === -1) secondNounIdx = i;
      }
    }

    for (let i = 0; i < N; i++) {
      const role = roles[i];
      const tok = tokens[i].toLowerCase();
      let q = [0.20, 0.20, 0.20, 0.30, 0.10, 0.10, 0.20, 0.25];
      let k = [0.15, 0.15, 0.15, 0.15, 0.10, 0.10, 0.15, 0.20];

      if (role === 'verb' || role === 'verb2') {
        // Predicate queries direct object (dim 1), subject (dim 0), recipient/aux (dim 2)
        q = [2.65, 3.05, 2.25, 0.20, 0.05, 0.05, 0.15, 0.25];
        // Key exposes IS_VERB_HEAD (dim 3) so nouns & aux attend to verb without verb self-sink
        k = [0.15, 0.15, 0.20, 3.15, 0.05, 0.05, 0.15, 0.45];
      } else if (role === 'noun-anim') {
        // Subject noun queries governing verb (dim 3)
        q = [0.25, 0.45, 0.30, 3.00, 0.15, 0.05, 0.35, 0.30];
        // Exposes IS_SUBJECT_NOUN (dim 0) and IS_NP1_HEAD (dim 4)
        k = [2.85, 0.20, 0.25, 0.15, 3.05, 0.05, 0.15, 0.35];
      } else if (role === 'noun-person2') {
        // Indirect object ("朋友") queries governing verb (dim 3) and prep (dim 2)
        q = [0.35, 0.40, 1.95, 2.75, 0.05, 0.10, 0.15, 0.25];
        // Exposes IS_RECIPIENT_OR_PREP (dim 2)
        k = [0.35, 0.45, 2.85, 0.15, 0.05, 0.20, 0.15, 0.25];
      } else if (role === 'noun-place' || role === 'noun-obj' || role === 'noun-poly') {
        // Direct object / NP2 noun queries governing verb (dim 3)
        q = [0.30, 0.25, 0.45, 3.05, 0.05, 0.20, 0.20, 0.30];
        // Exposes IS_OBJECT_NOUN (dim 1) and IS_NP2_HEAD (dim 5)
        k = [0.20, 3.05, 0.25, 0.15, 0.05, 3.10, 0.15, 0.30];
      } else if (role === 'det' || role === 'classifier') {
        const nearFirst = firstNounIdx !== -1 && Math.abs(i - firstNounIdx) <= 2 && (secondNounIdx === -1 || Math.abs(i - firstNounIdx) < Math.abs(i - secondNounIdx));
        if (nearFirst) {
          q = [0.60, 0.05, 0.05, 0.35, 3.25, 0.00, 0.05, 0.15];
          k = [0.20, 0.05, 0.10, 0.15, 0.65, 0.00, 0.05, 0.15];
        } else {
          q = [0.05, 0.60, 0.05, 0.35, 0.00, 3.30, 0.05, 0.15];
          k = [0.05, 0.20, 0.10, 0.15, 0.00, 0.70, 0.05, 0.15];
        }
      } else if (role === 'aux') {
        // "didn't" tightly queries governing verb (dim 3)
        q = [0.45, 0.15, 0.15, 3.25, 0.05, 0.05, 0.15, 0.20];
        k = [0.20, 0.15, 1.95, 0.35, 0.05, 0.05, 0.15, 0.20];
      } else if (role === 'prep' || role === 'prep2') {
        // "给" / "on" / "for" queries indirect object (dim 2), object (dim 1), and verb (dim 3)
        q = [0.25, 1.85, 2.65, 1.65, 0.05, 0.30, 0.10, 0.20];
        k = [0.20, 0.25, 2.05, 0.20, 0.05, 0.15, 0.10, 0.20];
      } else if (role === 'copula') {
        // "was" queries predicate adj (dim 6) and clause pivot/pronoun (dim 7)
        q = [0.30, 0.20, 0.10, 0.25, 0.05, 0.05, 2.95, 2.40];
        k = [0.15, 0.15, 0.10, 0.25, 0.05, 0.05, 0.35, 2.75];
      } else if (role === 'pron') {
        // Subordinate subject ("it", "他") queries predicate adj (dim 6) and copula (dim 7)
        q = [0.40, 0.20, 0.15, 0.55, 0.05, 0.05, 2.90, 2.35];
        k = [0.45, 0.20, 0.15, 0.20, 0.05, 0.05, 0.30, 2.55];
      } else if (role === 'adv') {
        // "too" / "非常" tightly queries predicate adjective (dim 6)
        q = [0.10, 0.10, 0.10, 0.45, 0.05, 0.05, 3.35, 0.45];
        k = [0.10, 0.10, 0.45, 0.20, 0.05, 0.05, 0.55, 0.35];
      } else if (role === 'adj-anim' || role === 'adj-place') {
        // Predicate adj queries clause pivot (dim 7: copula & pronoun) and adv
        q = [0.45, 0.35, 0.50, 0.45, 0.05, 0.05, 0.35, 2.95];
        // Exposes IS_PRED_ADJ (dim 6)
        k = [0.20, 0.20, 0.20, 0.20, 0.05, 0.05, 3.15, 0.35];
      } else if (role === 'conj') {
        q = [0.50, 0.45, 0.20, 2.25, 0.05, 0.05, 1.75, 2.00];
        k = [0.25, 0.25, 0.20, 0.45, 0.05, 0.05, 0.35, 1.20];
      } else if (role === 'punct-mid' || role === 'punct') {
        q = [0.75, 0.85, 0.35, 2.15, 0.05, 0.05, 1.55, 1.10];
        k = [0.15, 0.15, 0.10, 0.25, 0.05, 0.05, 0.20, 0.55];
      }

      const h = hashString('syntax:' + tok + ':' + i);
      q = q.map((val, d) => round4(val + seededRange(h, d, -0.05, 0.05)));
      k = k.map((val, d) => round4(val + seededRange(h, d + 16, -0.05, 0.05)));
      const v = X[i].map((val, d) => round4(0.5 * val + 0.5 * k[d]));

      Q.push(q);
      K.push(k);
      V.push(v);
    }

    return { Q, K, V };
  }

  /**
   * Head 3 (Local Positional Window)
   * Pure multi-frequency Fourier positional inner product in ℝ^8!
   * q_i · k_j peaks sharply at |i - j| = 1 (immediate neighbors) and i = j (self),
   * decaying rapidly for distant tokens. Works universally for any length sentence.
   */
  function buildLocalQKV(tokens, X) {
    const N = tokens.length;
    const Q = [];
    const K = [];
    const V = [];

    const w1 = 0.28;
    const w2 = 0.58;
    const w3 = 1.05;
    const a1 = Math.sqrt(3.8);
    const a2 = Math.sqrt(3.0);
    const a3 = Math.sqrt(2.0);
    const aAlt = 1.15;

    for (let i = 0; i < N; i++) {
      // Slight backward bias (delta = -0.15) natural to language modeling while staying symmetric around neighbors
      const qi = i - 0.10;
      const kj = i;
      const alt = i % 2 === 0 ? 1 : -1;

      const q = [
        round4(a1 * Math.cos(w1 * qi)),
        round4(a1 * Math.sin(w1 * qi)),
        round4(a2 * Math.cos(w2 * qi)),
        round4(a2 * Math.sin(w2 * qi)),
        round4(a3 * Math.cos(w3 * qi)),
        round4(a3 * Math.sin(w3 * qi)),
        round4(aAlt * alt),
        round4(0.35),
      ];

      const k = [
        round4(a1 * Math.cos(w1 * kj)),
        round4(a1 * Math.sin(w1 * kj)),
        round4(a2 * Math.cos(w2 * kj)),
        round4(a2 * Math.sin(w2 * kj)),
        round4(a3 * Math.cos(w3 * kj)),
        round4(a3 * Math.sin(w3 * kj)),
        round4(-aAlt * alt), // negative sign boosts |i-j|=1 relative to i=j!
        round4(0.35),
      ];

      const v = X[i].map((val, d) => round4(0.75 * val + 0.25 * q[d] * 0.4));
      Q.push(q);
      K.push(k);
      V.push(v);
    }

    return { Q, K, V };
  }

  /**
   * Head 4 (Global Semantics & Sentence Anchors)
   * Broadly attends to high-salience content words (nouns, main verbs, predicates)
   * and sentence boundary anchors across the entire sequence.
   */
  function buildGlobalQKV(tokens, roles, X) {
    const N = tokens.length;
    const Q = [];
    const K = [];
    const V = [];

    for (let i = 0; i < N; i++) {
      const role = roles[i];
      const tok = tokens[i].toLowerCase();

      // Broad semantic query shared across tokens, modulated by token's own topic
      let q = [1.25, 1.25, 1.15, 1.15, 0.90, 0.55, 0.55, 0.45];
      let k = [0.25, 0.25, 0.20, 0.20, 0.20, 0.30, 0.30, 0.25];

      if (role === 'noun-anim' || role === 'noun-person2') {
        q = [1.35, 1.35, 1.25, 1.35, 0.75, 0.70, 0.65, 0.45];
        k = [1.65, 0.70, 0.60, 0.85, 0.45, 0.75, 0.60, 0.40];
      } else if (role === 'noun-place' || role === 'noun-obj' || role === 'noun-poly') {
        q = [1.30, 1.40, 1.20, 1.35, 0.75, 0.65, 0.70, 0.45];
        k = [0.70, 1.70, 0.60, 0.85, 0.45, 0.65, 0.75, 0.40];
      } else if (role === 'verb' || role === 'verb2') {
        q = [1.45, 1.45, 1.00, 1.20, 0.85, 0.65, 0.65, 0.50];
        k = [0.75, 0.75, 1.65, 0.65, 0.50, 0.60, 0.60, 0.45];
      } else if (role === 'adj-anim' || role === 'adj-place') {
        q = [1.35, 1.35, 1.10, 1.05, 0.85, 0.70, 0.70, 0.45];
        k = [0.70, 0.70, 0.55, 1.75, 0.55, 0.65, 0.65, 0.40];
      } else if (role === 'punct' || role === 'punct-mid') {
        // Attention sink / sentence boundary aggregator
        q = [1.40, 1.40, 1.30, 1.35, 0.60, 0.60, 0.60, 0.50];
        k = [0.40, 0.40, 0.40, 0.45, 2.05, 0.45, 0.45, 0.70];
      } else if (role === 'conj') {
        q = [1.25, 1.25, 1.20, 1.25, 1.00, 0.55, 0.55, 0.50];
        k = [0.45, 0.45, 0.45, 0.50, 1.45, 0.45, 0.45, 0.55];
      } else if (role === 'pron') {
        q = [1.35, 1.35, 1.15, 1.35, 0.90, 0.60, 0.60, 0.45];
        k = [0.65, 0.65, 0.35, 0.55, 0.50, 0.45, 0.45, 0.40];
      } else {
        // Function words (det, aux, prep, adv, copula) have low global key salience
        q = [1.25, 1.25, 1.15, 1.15, 1.05, 0.50, 0.50, 0.45];
        k = [0.15, 0.15, 0.20, 0.20, 0.25, 0.20, 0.20, 0.20];
      }

      const h = hashString('global:' + tok + ':' + i);
      q = q.map((val, d) => round4(val + seededRange(h, d, -0.08, 0.08)));
      k = k.map((val, d) => round4(val + seededRange(h, d + 16, -0.08, 0.08)));
      const v = X[i].map((val, d) => round4(0.65 * val + 0.35 * k[d]));

      Q.push(q);
      K.push(k);
      V.push(v);
    }

    return { Q, K, V };
  }

  // =========================================================================
  // Core Attention Math: Scaled Dot Product, Causal Mask, Softmax, Output V
  // =========================================================================

  /**
   * Numerically stable Softmax over a single row of scores (supports -Infinity).
   */
  function softmaxRow(scores) {
    let maxScore = -Infinity;
    for (let j = 0; j < scores.length; j++) {
      if (Number.isFinite(scores[j]) && scores[j] > maxScore) {
        maxScore = scores[j];
      }
    }

    if (!Number.isFinite(maxScore)) {
      return {
        exps: scores.map(() => 0),
        sumExp: 0,
        weights: scores.map(() => 0),
        maxScore: 0,
      };
    }

    const exps = new Array(scores.length);
    let sumExp = 0;
    for (let j = 0; j < scores.length; j++) {
      if (!Number.isFinite(scores[j])) {
        exps[j] = 0;
      } else {
        const e = Math.exp(scores[j] - maxScore);
        exps[j] = e;
        sumExp += e;
      }
    }

    const weights = exps.map((e) => (sumExp > 0 ? e / sumExp : 0));
    return { exps, sumExp, weights, maxScore };
  }

  /**
   * Shannon entropy in bits: H(p) = -Σ p_j log2(p_j)
   */
  function shannonEntropy(weights) {
    let h = 0;
    for (let j = 0; j < weights.length; j++) {
      const p = weights[j];
      if (p > 1e-12) {
        h -= p * Math.log2(p);
      }
    }
    return h;
  }

  /**
   * Compute full attention pass for a single head given Q, K, V, temperature, and causalMask.
   */
  function computeHeadAttention(Q, K, V, temperature, causalMask) {
    const N = Q.length;
    const temp = Math.max(0.05, Number(temperature) || 1.0);
    const denom = SQRT_DK * temp;

    const rawDots = [];       // Q[i] · K[j]
    const scaledScores = [];  // (Q[i] · K[j]) / (τ · √d_k)
    const maskedScores = [];  // with -Infinity if causalMask && j > i
    const softmaxRows = [];   // { exps, sumExp, weights, maxScore }
    const weights = [];       // N x N Softmax probabilities
    const entropies = [];     // per-query entropy in bits
    const outputs = [];       // N x D_K weighted sum z_i = Σ_j α_ij V[j]

    for (let i = 0; i < N; i++) {
      const rawRow = new Array(N);
      const scaledRow = new Array(N);
      const maskedRow = new Array(N);

      for (let j = 0; j < N; j++) {
        const dot = dotProduct(Q[i], K[j]);
        const scaled = dot / denom;
        rawRow[j] = dot;
        scaledRow[j] = scaled;
        maskedRow[j] = (causalMask && j > i) ? -Infinity : scaled;
      }

      const sm = softmaxRow(maskedRow);
      rawDots.push(rawRow);
      scaledScores.push(scaledRow);
      maskedScores.push(maskedRow);
      softmaxRows.push(sm);
      weights.push(sm.weights);
      entropies.push(shannonEntropy(sm.weights));

      // Output context vector z_i = Σ_j α_ij V_j
      const outVec = new Array(D_K).fill(0);
      for (let j = 0; j < N; j++) {
        const w = sm.weights[j];
        if (w === 0) continue;
        for (let d = 0; d < D_K; d++) {
          outVec[d] += w * V[j][d];
        }
      }
      outputs.push(outVec);
    }

    return {
      Q,
      K,
      V,
      rawDots,
      scaledScores,
      maskedScores,
      softmaxRows,
      weights,
      entropies,
      outputs,
      temperature: temp,
      effectiveScale: denom,
      causalMask: Boolean(causalMask),
    };
  }

  /**
   * Build a complete sentence model (tokens, ids, embeddings, PE, X, and all 4 heads' Q/K/V).
   */
  function buildSentenceModel(textOrPresetId) {
    let preset = PRESETS.find((p) => p.id === textOrPresetId) || null;
    let rawText = preset ? preset.text : String(textOrPresetId || '').trim();

    if (!preset) {
      preset = PRESETS.find((p) => p.text.trim() === rawText) || null;
    }

    const tokens = preset ? preset.tokens.slice() : tokenize(rawText);
    if (tokens.length === 0) {
      return buildSentenceModel(PRESETS[0].id);
    }

    const N = tokens.length;
    const roles = preset
      ? preset.roles.slice()
      : tokens.map((t, idx) => classifyTokenRole(t, idx, tokens));

    const lang = preset ? preset.lang : (CJK_RE.test(rawText) ? 'zh' : 'en');
    const contextCue = preset ? preset.contextCue : null;

    const tokenInfos = tokens.map((tok, idx) => {
      const tokenId = 1000 + (hashString(tok.toLowerCase()) % 49000);
      const embedding = computeTokenEmbedding(tok, roles[idx]);
      const positionalEncoding = computePositionalEncoding(idx);
      const inputVector = addVectors(embedding, positionalEncoding, 0.35);
      return {
        index: idx,
        text: tok,
        tokenId,
        role: roles[idx],
        roleLabel: roleLabel(roles[idx]),
        embedding,
        positionalEncoding,
        inputVector,
      };
    });

    const X = tokenInfos.map((t) => t.inputVector);

    const headQKV = [
      buildCorefQKV(tokens, roles, contextCue, X),
      buildSyntaxQKV(tokens, roles, X),
      buildLocalQKV(tokens, X),
      buildGlobalQKV(tokens, roles, X),
    ];

    // Choose smart default focus token for custom sentences (prefer pronoun, else main noun/verb)
    let defaultQueryIndex = preset ? preset.defaultQueryIndex : roles.indexOf('pron');
    if (defaultQueryIndex < 0) {
      defaultQueryIndex = roles.findIndex((r) => r === 'verb' || r === 'noun-anim');
    }
    if (defaultQueryIndex < 0) defaultQueryIndex = Math.min(1, N - 1);

    let defaultKeyIndex = preset ? preset.defaultKeyIndex : roles.findIndex((r, idx) => idx !== defaultQueryIndex && r.startsWith('noun'));
    if (defaultKeyIndex < 0) defaultKeyIndex = 0;

    return {
      presetId: preset ? preset.id : null,
      preset,
      rawText,
      lang,
      tokens,
      tokenInfos,
      roles,
      headQKV,
      defaultQueryIndex,
      defaultKeyIndex,
      dModel: D_MODEL,
      dK: D_K,
      sqrtDk: SQRT_DK,
    };
  }

  /**
   * Run forward attention pass across all 4 heads + combined multi-head summary.
   */
  function evaluateModel(model, options) {
    const opts = options || {};
    const temperature = Math.max(0.05, Number(opts.temperature) || 1.0);
    const causalMask = Boolean(opts.causalMask);
    const N = model.tokens.length;

    const headResults = model.headQKV.map((qkv, hIdx) => {
      const res = computeHeadAttention(qkv.Q, qkv.K, qkv.V, temperature, causalMask);
      return Object.assign({ head: HEADS[hIdx] }, res);
    });

    // Combined multi-head average attention matrix + dominant head per (i, j)
    const combinedWeights = [];
    const dominantHead = [];
    const combinedEntropies = [];

    for (let i = 0; i < N; i++) {
      const row = new Array(N);
      const domRow = new Array(N);
      for (let j = 0; j < N; j++) {
        if (causalMask && j > i) {
          row[j] = 0;
          domRow[j] = -1;
          continue;
        }
        let sum = 0;
        let bestH = 0;
        let bestW = -1;
        for (let h = 0; h < headResults.length; h++) {
          const w = headResults[h].weights[i][j];
          sum += w;
          if (w > bestW) {
            bestW = w;
            bestH = h;
          }
        }
        row[j] = sum / headResults.length;
        domRow[j] = bestH;
      }
      combinedWeights.push(row);
      dominantHead.push(domRow);
      combinedEntropies.push(shannonEntropy(row));
    }

    return {
      model,
      temperature,
      effectiveScale: SQRT_DK * temperature,
      causalMask,
      headResults,
      combinedWeights,
      dominantHead,
      combinedEntropies,
    };
  }

  /**
   * Compute detailed step-by-step math breakdown for a specific (headIdx, queryIdx, keyIdx).
   * Used by the 6-step Pipeline Numerical Sandbox.
   */
  function inspectPair(evaluation, headIdx, queryIdx, keyIdx) {
    const h = headIdx === 'all' ? 0 : Math.max(0, Math.min(HEADS.length - 1, Number(headIdx) || 0));
    const res = evaluation.headResults[h];
    const N = evaluation.model.tokens.length;
    const qi = Math.max(0, Math.min(N - 1, Number(queryIdx) || 0));
    const kj = Math.max(0, Math.min(N - 1, Number(keyIdx) || 0));

    const qVec = res.Q[qi];
    const kVec = res.K[kj];
    const vVec = res.V[kj];
    const products = qVec.map((qv, d) => round4(qv * kVec[d]));
    const rawDot = res.rawDots[qi][kj];
    const scaled = res.scaledScores[qi][kj];
    const masked = res.maskedScores[qi][kj];
    const isMasked = evaluation.causalMask && kj > qi;
    const smRow = res.softmaxRows[qi];
    const weight = res.weights[qi][kj];
    const outputVec = res.outputs[qi];

    // Top Value contributors to outputVec
    const contributions = evaluation.model.tokens.map((tok, j) => ({
      index: j,
      token: tok,
      weight: res.weights[qi][j],
      masked: evaluation.causalMask && j > qi,
      valueVec: res.V[j],
      similarityToOutput: cosineSimilarity(outputVec, res.V[j]),
    }));

    const topContributors = contributions
      .slice()
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 4);

    return {
      headIndex: h,
      head: HEADS[h],
      queryIndex: qi,
      keyIndex: kj,
      queryToken: evaluation.model.tokenInfos[qi],
      keyToken: evaluation.model.tokenInfos[kj],
      qVec,
      kVec,
      vVec,
      products,
      rawDot,
      scaled,
      masked,
      isMasked,
      softmaxRow: smRow,
      weight,
      allWeightsForQuery: res.weights[qi],
      allScaledForQuery: res.scaledScores[qi],
      allMaskedForQuery: res.maskedScores[qi],
      entropy: res.entropies[qi],
      maxEntropy: Math.log2(evaluation.causalMask ? (qi + 1) : N),
      outputVec,
      contributions,
      topContributors,
      temperature: evaluation.temperature,
      effectiveScale: evaluation.effectiveScale,
      sqrtDk: SQRT_DK,
      dK: D_K,
    };
  }

  AttnLab.Engine = {
    D_MODEL,
    D_K,
    SQRT_DK,
    DIM_LABELS,
    HEADS,
    PRESETS,
    tokenize,
    buildSentenceModel,
    evaluateModel,
    inspectPair,
    dotProduct,
    cosineSimilarity,
    softmaxRow,
    shannonEntropy,
  };
})(typeof window !== 'undefined' ? window : globalThis);
