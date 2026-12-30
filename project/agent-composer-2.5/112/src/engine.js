/* =====================================================================
 * GeneLab Engine — 纯函数基因引擎（无 DOM 依赖，可在浏览器与 Node 中共用）
 * 包含：标准遗传密码表（64 个 RNA 密码子）、转录 / 翻译、3 条真实基因预设、
 *       碱基点突变 / 插入 / 缺失与变异诊断、野生型 / 突变型 Diff、
 *       gRNA + NGG PAM 双链扫描、HDR 同源修复、2D 蛋白折叠坐标；
 *       严禁编造密码子：全部 64 项均由标准遗传密码表逐项录入。
 * ===================================================================== */
(function (global, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.GeneEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DNA_BASES = ['A', 'T', 'C', 'G'];
  const RNA_BASES = ['A', 'U', 'C', 'G'];
  const DNA_COMP = { A: 'T', T: 'A', C: 'G', G: 'C' };
  const RNA_COMP = { A: 'U', T: 'A', C: 'G', G: 'C' };

  /* ---------- 碱基配色体系：A 翠绿 / T·U 琥珀 / C 蔚蓝 / G 绯红 ---------- */
  const BASE_STYLE = {
    A: { base: 'A', label: '腺嘌呤 Adenine', color: '#2ee6a0', soft: 'rgba(46,230,160,.16)', border: 'rgba(46,230,160,.55)', text: '#052e1f' },
    T: { base: 'T', label: '胸腺嘧啶 Thymine', color: '#ffb340', soft: 'rgba(255,179,64,.16)', border: 'rgba(255,179,64,.55)', text: '#3b2300' },
    U: { base: 'U', label: '尿嘧啶 Uracil', color: '#ffb340', soft: 'rgba(255,179,64,.16)', border: 'rgba(255,179,64,.55)', text: '#3b2300' },
    C: { base: 'C', label: '胞嘧啶 Cytosine', color: '#38bdf8', soft: 'rgba(56,189,248,.16)', border: 'rgba(56,189,248,.55)', text: '#06263b' },
    G: { base: 'G', label: '鸟嘌呤 Guanine', color: '#ff4d6d', soft: 'rgba(255,77,109,.16)', border: 'rgba(255,77,109,.55)', text: '#3b0611' }
  };

  /* ---------- 氨基酸属性体系 ---------- */
  const PROP_META = {
    hydrophobic: { key: 'hydrophobic', label: '疏水 / 非极性', short: '疏水', color: '#f5b942', soft: 'rgba(245,185,66,.18)', border: 'rgba(245,185,66,.55)' },
    polar:       { key: 'polar',       label: '极性 / 不带电', short: '极性', color: '#45d6e8', soft: 'rgba(69,214,232,.18)', border: 'rgba(69,214,232,.55)' },
    positive:    { key: 'positive',    label: '带正电荷 / 碱性', short: '正电荷', color: '#9b8cff', soft: 'rgba(155,140,255,.18)', border: 'rgba(155,140,255,.55)' },
    negative:    { key: 'negative',    label: '带负电荷 / 酸性', short: '负电荷', color: '#ff6b8a', soft: 'rgba(255,107,138,.18)', border: 'rgba(255,107,138,.55)' },
    stop:        { key: 'stop',        label: '终止密码子', short: '终止', color: '#94a3b8', soft: 'rgba(148,163,184,.16)', border: 'rgba(148,163,184,.5)' }
  };

  /* 20 种标准氨基酸 + 终止符号（三字母缩写 / 中英文名 / 极性 / 电荷属性） */
  const AA_DEFS = {
    A: { aa: 'A', abbr: 'Ala', cn: '丙氨酸', en: 'Alanine', prop: 'hydrophobic', charge: 0 },
    R: { aa: 'R', abbr: 'Arg', cn: '精氨酸', en: 'Arginine', prop: 'positive', charge: 1 },
    N: { aa: 'N', abbr: 'Asn', cn: '天冬酰胺', en: 'Asparagine', prop: 'polar', charge: 0 },
    D: { aa: 'D', abbr: 'Asp', cn: '天冬氨酸', en: 'Aspartic acid', prop: 'negative', charge: -1 },
    C: { aa: 'C', abbr: 'Cys', cn: '半胱氨酸', en: 'Cysteine', prop: 'polar', charge: 0 },
    Q: { aa: 'Q', abbr: 'Gln', cn: '谷氨酰胺', en: 'Glutamine', prop: 'polar', charge: 0 },
    E: { aa: 'E', abbr: 'Glu', cn: '谷氨酸', en: 'Glutamic acid', prop: 'negative', charge: -1 },
    G: { aa: 'G', abbr: 'Gly', cn: '甘氨酸', en: 'Glycine', prop: 'hydrophobic', charge: 0 },
    H: { aa: 'H', abbr: 'His', cn: '组氨酸', en: 'Histidine', prop: 'positive', charge: 1 },
    I: { aa: 'I', abbr: 'Ile', cn: '异亮氨酸', en: 'Isoleucine', prop: 'hydrophobic', charge: 0 },
    L: { aa: 'L', abbr: 'Leu', cn: '亮氨酸', en: 'Leucine', prop: 'hydrophobic', charge: 0 },
    K: { aa: 'K', abbr: 'Lys', cn: '赖氨酸', en: 'Lysine', prop: 'positive', charge: 1 },
    M: { aa: 'M', abbr: 'Met', cn: '甲硫氨酸', en: 'Methionine', prop: 'hydrophobic', charge: 0 },
    F: { aa: 'F', abbr: 'Phe', cn: '苯丙氨酸', en: 'Phenylalanine', prop: 'hydrophobic', charge: 0 },
    P: { aa: 'P', abbr: 'Pro', cn: '脯氨酸', en: 'Proline', prop: 'hydrophobic', charge: 0 },
    S: { aa: 'S', abbr: 'Ser', cn: '丝氨酸', en: 'Serine', prop: 'polar', charge: 0 },
    T: { aa: 'T', abbr: 'Thr', cn: '苏氨酸', en: 'Threonine', prop: 'polar', charge: 0 },
    W: { aa: 'W', abbr: 'Trp', cn: '色氨酸', en: 'Tryptophan', prop: 'hydrophobic', charge: 0 },
    Y: { aa: 'Y', abbr: 'Tyr', cn: '酪氨酸', en: 'Tyrosine', prop: 'polar', charge: 0 },
    V: { aa: 'V', abbr: 'Val', cn: '缬氨酸', en: 'Valine', prop: 'hydrophobic', charge: 0 },
    '*': { aa: '*', abbr: 'Stop', cn: '终止密码子', en: 'Stop codon', prop: 'stop', charge: 0 }
  };

  /* 完整 64 个标准 RNA 密码子：按第一、二位碱基分 16 块，每块第三位 U/C/A/G */
  const CODON_BLOCKS = [
    ['UU', 'FFLL'], ['UC', 'SSSS'], ['UA', 'YY**'], ['UG', 'CC*W'],
    ['CU', 'LLLL'], ['CC', 'PPPP'], ['CA', 'HHQQ'], ['CG', 'RRRR'],
    ['AU', 'IIIM'], ['AC', 'TTTT'], ['AA', 'NNKK'], ['AG', 'SSRR'],
    ['GU', 'VVVV'], ['GC', 'AAAA'], ['GA', 'DDEE'], ['GG', 'GGGG']
  ];
  const STOP_CODONS = ['UAA', 'UAG', 'UGA'];
  const START_CODON = 'AUG';
  const CODON_TABLE = [];
  const CODON_MAP = Object.create(null);
  CODON_BLOCKS.forEach(function (block) {
    const prefix = block[0];
    const letters = block[1];
    for (let k = 0; k < 4; k++) {
      const codon = prefix + 'UCAG'[k];
      const aa = letters[k];
      const def = AA_DEFS[aa];
      const info = {
        codon: codon,
        aa: aa,
        abbr: def.abbr,
        cn: def.cn,
        en: def.en,
        prop: def.prop,
        charge: def.charge,
        isStop: aa === '*',
        isStart: codon === START_CODON
      };
      CODON_TABLE.push(info);
      CODON_MAP[codon] = info;
    }
  });

  const AA_LIST = Object.keys(AA_DEFS).map(function (k) { return AA_DEFS[k]; });

  /* ---------- 序列基础工具 ---------- */
  function normalizeDnaInput(raw) {
    return String(raw == null ? '' : raw).toUpperCase().replace(/\s+/g, '');
  }
  function normalizeGuideInput(raw) {
    return String(raw == null ? '' : raw).toUpperCase().replace(/\s+/g, '').replace(/T/g, 'U');
  }
  function isDna(seq) { return /^[ATCG]*$/.test(seq); }
  function isRna(seq) { return /^[AUCG]*$/.test(seq); }

  function complementSameOrderDna(template) {
    let out = '';
    for (let i = 0; i < template.length; i++) {
      const c = DNA_COMP[template[i]];
      if (!c) throw new Error('非法 DNA 碱基：' + template[i]);
      out += c;
    }
    return out;
  }

  /* 模板链（3′→5′）按同序互补得到编码链（5′→3′） */
  function templateToCoding(template) {
    return complementSameOrderDna(normalizeDnaInput(template));
  }
  /* 编码链（5′→3′）按同序互补得到模板链（3′→5′） */
  function codingToTemplate(coding) {
    return complementSameOrderDna(normalizeDnaInput(coding));
  }
  /* 模板链（3′→5′）→ mRNA（5′→3′）：A→U, T→A, C→G, G→C */
  function templateToMrna(template) {
    const t = normalizeDnaInput(template);
    let out = '';
    for (let i = 0; i < t.length; i++) {
      const c = RNA_COMP[t[i]];
      if (!c) throw new Error('非法 DNA 碱基：' + t[i]);
      out += c;
    }
    return out;
  }
  function codingToMrna(coding) {
    return normalizeDnaInput(coding).replace(/T/g, 'U');
  }
  /* 标准反转录互补（输入按 5′→3′ 书写的序列） */
  function reverseComplementDna(seq) {
    let out = '';
    for (let i = seq.length - 1; i >= 0; i--) {
      const c = DNA_COMP[seq[i]];
      if (!c) throw new Error('非法 DNA 碱基：' + seq[i]);
      out += c;
    }
    return out;
  }
  const RNA_BASE_COMP = { A: 'U', U: 'A', C: 'G', G: 'C' };
  function reverseComplementRna(seq) {
    let out = '';
    for (let i = seq.length - 1; i >= 0; i--) {
      const ch = seq[i] === 'T' ? 'U' : seq[i];
      const c = RNA_BASE_COMP[ch];
      if (!c) throw new Error('非法 RNA 碱基：' + seq[i]);
      out += c;
    }
    return out;
  }

  /* ---------- 模板校验：仅允许 A / T / C / G ---------- */
  function validateTemplate(raw) {
    const value = normalizeDnaInput(raw);
    if (!value) {
      return { ok: false, value: value, invalidChars: [], error: '请输入 DNA 模板链序列（仅限 A / T / C / G）。', warnings: [] };
    }
    const invalidSet = {};
    for (let i = 0; i < value.length; i++) {
      if (!DNA_COMP[value[i]]) invalidSet[value[i]] = true;
    }
    const invalidChars = Object.keys(invalidSet);
    if (invalidChars.length) {
      return {
        ok: false, value: value, invalidChars: invalidChars,
        error: '序列校验失败：仅允许 A / T / C / G，检测到非法字符「' + invalidChars.join(' ') + '」。',
        warnings: []
      };
    }
    if (value.length > 1500) {
      return { ok: false, value: value, invalidChars: [], error: '序列过长（当前 ' + value.length + ' bp），请控制在 1500 bp 以内。', warnings: [] };
    }
    const warnings = [];
    if (value.length % 3 !== 0) {
      warnings.push('序列长度 ' + value.length + ' bp 不是 3 的整数倍，末尾 ' + (value.length % 3) + ' 个碱基无法组成完整密码子。');
    }
    if (value.indexOf('TAC') === -1) {
      warnings.push('未检测到模板链上的 TAC（对应起始密码子 AUG），核糖体将无法起始翻译。');
    }
    return { ok: true, value: value, invalidChars: [], error: '', warnings: warnings };
  }

  /* ---------- 翻译引擎（5′→3′ mRNA → 多肽） ---------- */
  function translate(mrnaRaw) {
    const mrna = String(mrnaRaw || '').toUpperCase().replace(/T/g, 'U').replace(/\s+/g, '');
    if (!isRna(mrna)) throw new Error('mRNA 含有非法碱基');
    let startIndex = -1;
    for (let i = 0; i + 3 <= mrna.length; i++) {
      if (mrna.slice(i, i + 3) === START_CODON) { startIndex = i; break; }
    }
    const steps = [];
    const residues = [];
    let stop = null;
    let consumedEnd = startIndex;
    if (startIndex >= 0) {
      for (let i = startIndex; i + 3 <= mrna.length; i += 3) {
        const codon = mrna.slice(i, i + 3);
        const info = CODON_MAP[codon];
        const step = {
          codon: codon,
          mrnaIndex: i,
          codonNumber: steps.length + 1,
          aa: info.aa,
          abbr: info.abbr,
          cn: info.cn,
          en: info.en,
          prop: info.prop,
          charge: info.charge,
          isStop: info.isStop,
          isStart: i === startIndex
        };
        steps.push(step);
        consumedEnd = i + 3;
        if (info.isStop) {
          stop = {
            codon: codon, mrnaIndex: i, codonNumber: step.codonNumber,
            aa: '*', abbr: 'Stop', cn: info.cn, en: info.en, prop: 'stop'
          };
          break;
        }
        residues.push({
          pos: residues.length + 1,
          codon: codon,
          codonIndex: step.codonNumber,
          mrnaIndex: i,
          aa: info.aa,
          abbr: info.abbr,
          cn: info.cn,
          en: info.en,
          prop: info.prop,
          charge: info.charge,
          isStart: i === startIndex
        });
      }
    }
    const trailingBases = startIndex >= 0 ? Math.max(0, mrna.length - consumedEnd) : 0;
    return {
      mrna: mrna,
      length: mrna.length,
      startIndex: startIndex,
      hasStart: startIndex >= 0,
      steps: steps,
      residues: residues,
      aaString: residues.map(function (r) { return r.aa; }).join(''),
      abbrString: residues.map(function (r) { return r.abbr; }).join('-'),
      stop: stop,
      complete: Boolean(startIndex >= 0 && stop),
      noStop: Boolean(startIndex >= 0 && !stop),
      trailingBases: trailingBases,
      trailingSeq: startIndex >= 0 ? mrna.slice(consumedEnd) : '',
      leadingBases: startIndex >= 0 ? startIndex : mrna.length
    };
  }

  /* 便捷函数：模板链 → 完整转录翻译结果 */
  function analyzeTemplate(template) {
    const clean = normalizeDnaInput(template);
    const coding = templateToCoding(clean);
    const mrna = templateToMrna(clean);
    const translation = translate(mrna);
    return {
      template: clean,
      coding: coding,
      codingIs: '5′→3′ 编码链（非模板链）',
      templateIs: '3′→5′ 模板链',
      mrna: mrna,
      translation: translation
    };
  }

  /* ---------- 真实基因预设 ---------- */
  const PRESET_DEFS = [
    {
      id: 'insulin',
      name: '人胰岛素',
      fragment: 'B 链 1–24 位关键短肽',
      tag: '代谢 · 血糖调控',
      accent: '#2ee6a0',
      coding: 'ATG TTC GTG AAC CAA CAC CTG TGC GGC TCC CAC CTG GTG GAA GCT CTG TAC CTG GTG TGC GGG GAA CGA GGC TTC TAA',
      expected: 'MFVNQHLCGSHLVEALYLVCGERGF',
      description: '真实人胰岛素 B 链 1–24 位氨基酸序列（FVNQHLCGSHLVEALYLVCGERGF）；为便于从起始密码子演示，5′ 端加 ATG（Met），3′ 端加 TAA 终止密码子。B 链第 7、19 位半胱氨酸（Cys）参与二硫键配对，是稳定胰岛素活性构象的关键。',
      sequenceNote: '参考人 INS 基因 B 链区段密码子编排；起始 Met + B1–B24 + 终止。',
      quickMutations: []
    },
    {
      id: 'beta',
      name: 'β-珠蛋白',
      fragment: 'N 端 1–18 位 · 镰刀型贫血经典位点',
      tag: '血液 · HBB 基因',
      accent: '#38bdf8',
      coding: 'ATG GTG CAC CTG ACT CCT GAG GAG AAG TCT GCC GTT ACT GCC CTG TGG GGC AAG TAA',
      expected: 'MVHLTPEEKSAVTALWGK',
      description: '人血红蛋白 β 亚基（HBB）N 端 1–18 位真实序列。第 7 位谷氨酸（成熟肽第 6 位 Glu）正是镰刀型细胞贫血的经典突变位点：mRNA 第 7 个密码子 GAG → GUG（DNA 编码链 GAG→GTG，模板链 CTC→CAC），Glu(E) 被 Val(V) 取代后 HbS 易聚合成纤维，红细胞发生镰变。',
      sequenceNote: '参考人 HBB 基因 N 端编码序列；起始 Met + β-珠蛋白 1–18 位 + 终止。',
      quickMutations: [
        { id: 'sickle', label: '模拟镰刀型突变 GAG→GUG', shortLabel: '镰刀突变 GAG→GUG', description: '把第 7 个密码子由 GAG（Glu）改为 GUG（Val）：模板链第 20 位 T→A。', type: 'sub', pos: 19, newBase: 'A' }
      ]
    },
    {
      id: 'gfp',
      name: '绿色荧光蛋白 GFP',
      fragment: '生色团核心 61–75 位肽段',
      tag: '荧光 · 报告基因',
      accent: '#ffb340',
      coding: 'ATG GTG ACC ACC TTC TCC TAC GGC GTG CAG TGC TTC AGC CGC TAC CCC TAA',
      expected: 'MVTTFSYGVQCFSRYP',
      description: '野生型 avGFP 第 61–75 位生色团核心肽段（VTTFSYGVQCFSRYP），5′ 端加起始 ATG、3′ 端加 TAA。第 65–67 位 Ser-Tyr-Gly（本片段中第 6–8 位）经自催化环化生成发色团；Tyr66 是电子共轭核心，若 Y66F 取代则荧光淬灭。',
      sequenceNote: '按野生型 avGFP 61–75 位氨基酸序列与标准遗传密码编排。',
      quickMutations: [
        { id: 'y66f', label: '模拟生色团失活 Y66F（TAC→TTC）', shortLabel: '生色团 Y66F 失活', description: '把生色团 Tyr66 改为 Phe：mRNA TAC→UUC，模板链第 20 位 T→A。', type: 'sub', pos: 19, newBase: 'A' }
      ]
    }
  ];

  const PRESETS = PRESET_DEFS.map(function (def) {
    const coding = normalizeDnaInput(def.coding);
    const template = codingToTemplate(coding);
    const info = analyzeTemplate(template);
    if (info.translation.aaString !== def.expected) {
      throw new Error('预设序列校验失败：' + def.id + ' 期望 ' + def.expected + '，实际 ' + info.translation.aaString);
    }
    return {
      id: def.id,
      name: def.name,
      fragment: def.fragment,
      tag: def.tag,
      accent: def.accent,
      description: def.description,
      sequenceNote: def.sequenceNote,
      coding: coding,
      template: template,
      mrna: info.mrna,
      translation: info.translation,
      quickMutations: def.quickMutations || []
    };
  });

  /* ---------- 突变操作 ---------- */
  function applySubstitution(template, index, newBase) {
    const seq = normalizeDnaInput(template);
    const base = String(newBase || '').toUpperCase();
    if (!DNA_BASES.includes(base)) throw new Error('替换碱基必须为 A / T / C / G');
    if (index < 0 || index >= seq.length) throw new Error('替换位置超出序列范围');
    if (seq[index] === base) throw new Error('新碱基与原碱基相同');
    return {
      template: seq.slice(0, index) + base + seq.slice(index + 1),
      event: { type: 'sub', pos: index, refBase: seq[index], newBase: base }
    };
  }
  function applyInsertion(template, insertIndex, base) {
    const seq = normalizeDnaInput(template);
    const b = String(base || '').toUpperCase();
    if (!/^[ATCG]+$/.test(b)) throw new Error('插入碱基必须为 A / T / C / G');
    if (insertIndex < 0 || insertIndex > seq.length) throw new Error('插入位置超出序列范围');
    return {
      template: seq.slice(0, insertIndex) + b + seq.slice(insertIndex),
      event: { type: 'insert', pos: insertIndex, refBase: null, newBase: b }
    };
  }
  function applyDeletion(template, index) {
    const seq = normalizeDnaInput(template);
    if (index < 0 || index >= seq.length) throw new Error('缺失位置超出序列范围');
    return {
      template: seq.slice(0, index) + seq.slice(index + 1),
      event: { type: 'delete', pos: index, refBase: seq[index], newBase: null }
    };
  }
  function applyEvent(template, event) {
    if (!event) return template;
    if (event.type === 'sub') return applySubstitution(template, event.pos, event.newBase).template;
    if (event.type === 'insert') return applyInsertion(template, event.pos, event.newBase).template;
    if (event.type === 'delete') return applyDeletion(template, event.pos).template;
    throw new Error('未知突变类型：' + event.type);
  }

  /* ---------- 蛋白链 Diff ---------- */
  function diffProteins(wildResidues, mutResidues) {
    const max = Math.max(wildResidues.length, mutResidues.length);
    const cells = [];
    const changedPositions = [];
    let changedCount = 0;
    for (let i = 0; i < max; i++) {
      const w = wildResidues[i] || null;
      const m = mutResidues[i] || null;
      const changed = !w || !m || w.aa !== m.aa;
      if (changed) { changedPositions.push(i + 1); changedCount++; }
      cells.push({ pos: i + 1, wild: w, mut: m, changed: changed });
    }
    return {
      cells: cells,
      wildLen: wildResidues.length,
      mutLen: mutResidues.length,
      changedCount: changedCount,
      changedPositions: changedPositions,
      identical: changedCount === 0,
      isTruncated: mutResidues.length < wildResidues.length,
      isExtended: mutResidues.length > wildResidues.length,
      firstDiffPos: changedPositions.length ? changedPositions[0] : null,
      deltaLength: mutResidues.length - wildResidues.length
    };
  }

  /* ---------- 变异元数据 ---------- */
  const MUTATION_META = {
    none:         { key: 'none',         label: '野生型',          en: 'WILD TYPE',   tagline: '未检测到突变',             tone: 'ok',     icon: '✚' },
    synonymous:   { key: 'synonymous',   label: '同义突变',        en: 'SYNONYMOUS',  tagline: '蛋白不变',                 tone: 'ok',     icon: '＝' },
    missense:     { key: 'missense',     label: '错义突变',        en: 'MISSENSE',    tagline: '单个氨基酸改变',           tone: 'warn',   icon: '↻' },
    nonsense:     { key: 'nonsense',     label: '无义突变',        en: 'NONSENSE',    tagline: '提前终止截断！',           tone: 'danger', icon: '✂' },
    frameshift:   { key: 'frameshift',   label: '移码突变',        en: 'FRAMESHIFT',  tagline: '下游所有密码子全面错乱！', tone: 'danger', icon: '⇥' },
    readthrough:  { key: 'readthrough',  label: '终止密码子丧失',  en: 'READTHROUGH', tagline: '翻译通读 · 蛋白延长',       tone: 'warn',   icon: '→' },
    start_lost:   { key: 'start_lost',   label: '起始密码子丢失',  en: 'START LOSS',  tagline: '核糖体无法起始翻译',       tone: 'danger', icon: '⊘' },
    inframe_indel:{ key: 'inframe_indel',label: '整码插入 / 缺失', en: 'IN-FRAME INDEL', tagline: '阅读框保持',            tone: 'warn',   icon: '⇄' },
    other:        { key: 'other',        label: '复杂突变',        en: 'COMPLEX',     tagline: '多处序列改变',             tone: 'danger', icon: '⚠' }
  };

  function eventBaseNotation(event) {
    if (!event) return '';
    if (event.type === 'sub') return '模板链第 ' + (event.pos + 1) + ' 位 ' + event.refBase + '→' + event.newBase;
    if (event.type === 'insert') return '模板链第 ' + event.pos + '|' + (event.pos + 1) + ' 位之间插入 ' + event.newBase;
    if (event.type === 'delete') return '缺失模板链第 ' + (event.pos + 1) + ' 位 ' + event.refBase;
    return '';
  }

  /* ---------- 突变诊断：同义 / 错义 / 无义 / 移码 / 终止丧失 / 整码 ---------- */
  function diagnoseMutation(refTemplate, mutTemplate, event) {
    const refSeq = normalizeDnaInput(refTemplate);
    const mutSeq = normalizeDnaInput(mutTemplate);
    const refAnalysis = analyzeTemplate(refSeq);
    const mutAnalysis = analyzeTemplate(mutSeq);
    const refT = refAnalysis.translation;
    const mutT = mutAnalysis.translation;
    const diff = diffProteins(refT.residues, mutT.residues);
    const delta = mutSeq.length - refSeq.length;
    const proteinEqual = refT.aaString === mutT.aaString;

    let type = 'other';
    let detailParts = [];
    let codonEffect = null;

    /* 点替换的密码子层面效应（同一阅读框内） */
    if (event && event.type === 'sub' && refT.hasStart && mutT.hasStart && refT.startIndex === mutT.startIndex) {
      const framePos = event.pos - refT.startIndex;
      const totalFrameLen = refT.steps.length * 3;
      if (framePos >= 0 && framePos < totalFrameLen) {
        const ci = Math.floor(framePos / 3);
        const rs = refT.steps[ci];
        const ms = mutT.steps[ci] || null;
        if (rs && ms) {
          codonEffect = {
            codonNumber: ci + 1,
            refCodon: rs.codon,
            mutCodon: ms.codon,
            refAa: rs.aa,
            mutAa: ms.aa,
            refAbbr: rs.abbr,
            mutAbbr: ms.abbr,
            refCn: rs.cn,
            mutCn: ms.cn
          };
        }
      }
    }

    const isIndel = delta !== 0;
    const mod3 = ((delta % 3) + 3) % 3;

    if (refSeq === mutSeq) {
      type = 'none';
    } else if (event && event.type === 'sub' && refT.hasStart && refT.startIndex >= 0 && mutT.startIndex !== refT.startIndex) {
      type = 'start_lost';
      detailParts.push('起始密码子 AUG 对应的模板碱基被改变，核糖体无法从原起点起始翻译');
    } else if (proteinEqual) {
      type = 'synonymous';
      if (codonEffect) {
        detailParts.push('密码子 ' + codonEffect.codonNumber + '：' + codonEffect.refCodon + ' → ' + codonEffect.mutCodon +
          '，仍编码 ' + codonEffect.refAbbr + '(' + codonEffect.refAa + ') ' + codonEffect.refCn + '，氨基酸序列完全不变');
      } else if (isIndel) {
        detailParts.push('插入 / 缺失发生在起始密码子之前或终止密码子之后，不影响翻译产物');
      } else {
        detailParts.push('碱基改变未改变氨基酸序列，蛋白质保持完整');
      }
    } else if (isIndel && mod3 !== 0) {
      type = 'frameshift';
      const cidx = event && event.type !== 'sub' && refT.hasStart ? Math.floor(Math.max(0, event.pos - refT.startIndex) / 3) + 1 : 1;
      const kind = delta > 0 ? '插入' : '缺失';
      detailParts.push('在密码子 ' + cidx + ' 附近' + kind + ' ' + Math.abs(delta) + ' 个碱基（非 3 的整数倍），阅读框自该位点起整体移位');
      detailParts.push('下游所有密码子被重新分组，氨基酸序列全面错乱' + (mutT.stop ? '，并在新阅读框第 ' + mutT.stop.codonNumber + ' 个密码子提前遇到终止密码子 ' + mutT.stop.codon + '（蛋白 ' + refT.aaString.length + ' → ' + mutT.aaString.length + ' aa）' : ''));
    } else if (isIndel && mod3 === 0) {
      type = 'inframe_indel';
      detailParts.push('整码' + (delta > 0 ? '插入' : '缺失') + ' ' + Math.abs(delta) + ' 个碱基，阅读框保持，仅局部氨基酸' + (delta > 0 ? '增加' : '减少'));
    } else if (refT.stop && (!mutT.stop || (mutT.stop && mutT.stop.mrnaIndex > refT.stop.mrnaIndex)) && mutT.aaString.length >= refT.aaString.length) {
      type = 'readthrough';
      detailParts.push('原终止密码子 ' + refT.stop.codon + ' 被改变，核糖体继续通读翻译，蛋白由 ' + refT.aaString.length + ' aa 延长为 ' + mutT.aaString.length + ' aa');
      if (codonEffect) {
        detailParts.push('密码子 ' + codonEffect.codonNumber + '：' + codonEffect.refCodon + ' → ' + codonEffect.mutCodon + '（' + codonEffect.refAbbr + ' → ' + (codonEffect.mutAbbr || '通读') + '）');
      }
    } else if (mutT.stop && (!refT.stop || mutT.stop.mrnaIndex < refT.stop.mrnaIndex)) {
      type = 'nonsense';
      if (codonEffect) {
        detailParts.push('密码子 ' + codonEffect.codonNumber + '：' + codonEffect.refCodon + ' → ' + codonEffect.mutCodon +
          '（' + codonEffect.refAbbr + '(' + codonEffect.refAa + ') → 终止）');
      }
      detailParts.push('核糖体在第 ' + mutT.stop.codonNumber + ' 个密码子提前遇到终止密码子 ' + mutT.stop.codon + '，多肽链被截断（' + refT.aaString.length + ' → ' + mutT.aaString.length + ' aa）');
    } else if (!isIndel) {
      if (diff.changedCount === 1 && mutT.aaString.length === refT.aaString.length) {
        type = 'missense';
        if (codonEffect) {
          detailParts.push('密码子 ' + codonEffect.codonNumber + '：' + codonEffect.refCodon + ' → ' + codonEffect.mutCodon + '，' +
            codonEffect.refAbbr + '(' + codonEffect.refAa + ') ' + codonEffect.refCn + ' → ' + codonEffect.mutAbbr + '(' + codonEffect.mutAa + ') ' + codonEffect.mutCn);
        } else {
          detailParts.push('单个氨基酸发生替换，其余序列保持不变');
        }
      } else if (mutT.aaString.length < refT.aaString.length) {
        type = 'nonsense';
        detailParts.push('突变引入提前终止，多肽链由 ' + refT.aaString.length + ' aa 截断为 ' + mutT.aaString.length + ' aa');
      } else if (mutT.aaString.length > refT.aaString.length) {
        type = 'readthrough';
        detailParts.push('终止密码子被破坏，翻译通读使多肽链延长（' + refT.aaString.length + ' → ' + mutT.aaString.length + ' aa）');
      } else {
        type = 'other';
        detailParts.push('多个氨基酸位点同时发生改变');
      }
    } else {
      type = 'other';
      detailParts.push('序列改变导致多处翻译差异');
    }

    /* 非编码区同义产物 / 未起始时的补充说明 */
    if (type === 'missense' && !codonEffect && !detailParts.length) detailParts.push('单个氨基酸发生替换');

    const meta = MUTATION_META[type];
    const notation = eventBaseNotation(event);
    if (notation) detailParts.unshift(notation);

    return {
      type: type,
      meta: meta,
      label: meta.label,
      en: meta.en,
      tagline: meta.tagline,
      tone: meta.tone,
      detail: detailParts.join('；') + '。',
      notation: notation,
      codonEffect: codonEffect,
      ref: refAnalysis,
      mut: mutAnalysis,
      refTranslation: refT,
      mutTranslation: mutT,
      diff: diff,
      delta: delta,
      event: event || null
    };
  }

  /* ---------- gRNA 向导序列校验与双链靶点扫描（NGG PAM） ---------- */
  function validateGuide(raw) {
    const guide = normalizeGuideInput(raw);
    if (!guide) {
      return { ok: false, guide: guide, error: '请输入 gRNA 向导序列（RNA 碱基 A/U/C/G，可容纳 T 自动转为 U）。' };
    }
    const invalidSet = {};
    for (let i = 0; i < guide.length; i++) {
      if ('AUCG'.indexOf(guide[i]) === -1) invalidSet[guide[i]] = true;
    }
    const invalidChars = Object.keys(invalidSet);
    if (invalidChars.length) {
      return { ok: false, guide: guide, error: 'gRNA 仅允许 A / U / C / G（T 会自动转为 U），检测到非法字符「' + invalidChars.join(' ') + '」。' };
    }
    if (guide.length < 10 || guide.length > 30) {
      return { ok: false, guide: guide, error: 'gRNA 长度需在 10–30 nt 之间（标准 SpCas9 为 20 nt），当前 ' + guide.length + ' nt。' };
    }
    return { ok: true, guide: guide, error: '' };
  }

  function scanGrna(templateRaw, guideRaw) {
    const validation = validateGuide(guideRaw);
    if (!validation.ok) return { ok: false, error: validation.error, guide: validation.guide, hits: [] };
    const guide = validation.guide;
    const template = normalizeDnaInput(templateRaw);
    const coding = templateToCoding(template);
    const n = coding.length;
    const L = guide.length;
    const hits = [];

    /* 编码链（+）：5′→3′ 编码链上 [protospacer(L)][NGG] */
    for (let s = 0; s + L + 3 <= n; s++) {
      const pam = coding.slice(s + L, s + L + 3);
      if (!/^[ACGT]GG$/.test(pam)) continue;
      const protospacer = coding.slice(s, s + L);
      if (protospacer.replace(/T/g, 'U') !== guide) continue;
      const cutIndex = s + L - 3;
      hits.push({
        strand: 'coding',
        strandLabel: '编码链（+）',
        strandNote: 'gRNA 与模板链互补配对，PAM 位于编码链',
        guide: guide,
        pam: pam,
        protospacerStart: s,
        protospacerEnd: s + L - 1,
        pamStart: s + L,
        pamEnd: s + L + 2,
        spanStart: s,
        spanEnd: s + L + 2,
        cutIndex: cutIndex
      });
    }

    /* 模板链（−）：等价于编码链上 [CCN][rc(protospacer)] */
    for (let p = 0; p + L + 3 <= n; p++) {
      const ccn = coding.slice(p, p + 3);
      if (!/^CC[ACGT]$/.test(ccn)) continue;
      const guideAtMinus = reverseComplementDna(coding.slice(p + 3, p + 3 + L)).replace(/T/g, 'U');
      if (guideAtMinus !== guide) continue;
      const pam = reverseComplementDna(ccn); /* NGG */
      hits.push({
        strand: 'template',
        strandLabel: '模板链（−）',
        strandNote: 'gRNA 与编码链互补配对，PAM 位于模板链',
        guide: guide,
        pam: pam,
        protospacerStart: p + 3,
        protospacerEnd: p + L + 2,
        pamStart: p,
        pamEnd: p + 2,
        spanStart: p,
        spanEnd: p + L + 2,
        cutIndex: p + 6
      });
    }

    hits.sort(function (a, b) { return a.cutIndex - b.cutIndex || (a.strand < b.strand ? -1 : 1); });
    hits.forEach(function (h, i) {
      h.id = 'hit-' + i;
      h.index = i;
      h.cutLabel = '第 ' + h.cutIndex + ' | ' + (h.cutIndex + 1) + ' 位之间';
      h.protospacerLen = L;
      h.covers = function (pos) { return pos >= h.spanStart && pos <= h.spanEnd; };
    });
    return {
      ok: true, error: '', guide: guide, hits: hits,
      guideLength: L,
      warning: L !== 20 ? '当前 gRNA 长度为 ' + L + ' nt（标准 SpCas9 常用 20 nt），已按实际长度扫描。' : ''
    };
  }

  function gcContent(guide) {
    if (!guide) return 0;
    let gc = 0;
    for (let i = 0; i < guide.length; i++) if (guide[i] === 'G' || guide[i] === 'C') gc++;
    return gc / guide.length;
  }

  /* 枚举所有带 NGG PAM 的候选 gRNA 并按评分排序；focusPos 为当前突变所在列（可为 null） */
  function candidateGrnas(templateRaw, focusPos, guideLen) {
    const template = normalizeDnaInput(templateRaw);
    const coding = templateToCoding(template);
    const n = coding.length;
    const L = guideLen || 20;
    const cands = [];
    const focus = (typeof focusPos === 'number' && focusPos >= 0) ? focusPos : (n - 1) / 2;
    function scoreOf(guide, spanStart, spanEnd, strand) {
      let score = 0;
      const covers = focus >= spanStart && focus <= spanEnd;
      if (covers) score += 1000;
      score -= Math.abs(((spanStart + spanEnd) / 2) - focus) * 0.8;
      const gc = gcContent(guide);
      score -= Math.abs(gc - 0.5) * 40;
      if (/UUUU/.test(guide)) score -= 80;
      let gRun = 0, maxRun = 0;
      for (let i = 0; i < guide.length; i++) { if (guide[i] === 'G') { gRun++; maxRun = Math.max(maxRun, gRun); } else gRun = 0; }
      if (maxRun >= 4) score -= 30;
      if (strand === 'coding') score += 1.5;
      // 优先切点靠近突变位点的候选
      return score;
    }
    for (let s = 0; s + L + 3 <= n; s++) {
      const pam = coding.slice(s + L, s + L + 3);
      if (!/^[ACGT]GG$/.test(pam)) continue;
      const guide = coding.slice(s, s + L).replace(/T/g, 'U');
      cands.push({ guide: guide, strand: 'coding', pam: pam, spanStart: s, spanEnd: s + L + 2, cutIndex: s + L - 3, score: scoreOf(guide, s, s + L + 2, 'coding') });
    }
    for (let p = 0; p + L + 3 <= n; p++) {
      const ccn = coding.slice(p, p + 3);
      if (!/^CC[ACGT]$/.test(ccn)) continue;
      const guide = reverseComplementDna(coding.slice(p + 3, p + 3 + L)).replace(/T/g, 'U');
      cands.push({ guide: guide, strand: 'template', pam: reverseComplementDna(ccn), spanStart: p, spanEnd: p + L + 2, cutIndex: p + 6, score: scoreOf(guide, p, p + L + 2, 'template') });
    }
    cands.sort(function (a, b) { return b.score - a.score || a.spanStart - b.spanStart; });
    return cands;
  }

  function suggestGrna(templateRaw, focusPos, guideLen) {
    const cands = candidateGrnas(templateRaw, focusPos, guideLen || 20);
    return cands.length ? cands[0] : null;
  }

  /* ---------- 序列比对（Needleman-Wunsch），用于 HDR 局部精准修复 ---------- */
  function alignSequences(ref, cur) {
    const n = ref.length, m = cur.length;
    const dp = new Array(n + 1);
    const dir = new Array(n + 1);
    for (let i = 0; i <= n; i++) {
      dp[i] = new Int32Array(m + 1);
      dir[i] = new Uint8Array(m + 1);
    }
    for (let i = 0; i <= n; i++) { dp[i][0] = -2 * i; dir[i][0] = 2; }
    for (let j = 0; j <= m; j++) { dp[0][j] = -2 * j; dir[0][j] = 3; }
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const diag = dp[i - 1][j - 1] + (ref[i - 1] === cur[j - 1] ? 2 : -1);
        const up = dp[i - 1][j] - 2;
        const left = dp[i][j - 1] - 2;
        if (diag >= up && diag >= left) { dp[i][j] = diag; dir[i][j] = 1; }
        else if (up >= left) { dp[i][j] = up; dir[i][j] = 2; }
        else { dp[i][j] = left; dir[i][j] = 3; }
      }
    }
    const cols = [];
    let i = n, j = m;
    while (i > 0 || j > 0) {
      const d = dir[i][j];
      if (i > 0 && j > 0 && d === 1) {
        cols.push({ refIdx: i - 1, curIdx: j - 1, refChar: ref[i - 1], curChar: cur[j - 1] });
        i--; j--;
      } else if (i > 0 && (j === 0 || d === 2)) {
        cols.push({ refIdx: i - 1, curIdx: null, refChar: ref[i - 1], curChar: null });
        i--;
      } else {
        cols.push({ refIdx: null, curIdx: j - 1, refChar: null, curChar: cur[j - 1] });
        j--;
      }
    }
    cols.reverse();
    return cols;
  }

  /* 找出 current 相对 reference 的差异列表（仅用于诊断展示 / 判断病变是否落在靶点窗口内） */
  function describeDifferences(ref, cur) {
    const cols = alignSequences(ref, cur);
    const diffs = [];
    let curPos = 0;
    cols.forEach(function (c) {
      if (c.refChar !== null && c.curChar !== null) {
        if (c.refChar !== c.curChar) diffs.push({ kind: 'sub', refIdx: c.refIdx, curIdx: c.curIdx, refBase: c.refChar, curBase: c.curChar });
        curPos++;
      } else if (c.refChar !== null && c.curChar === null) {
        diffs.push({ kind: 'del', refIdx: c.refIdx, curIdx: curPos, refBase: c.refChar, curBase: null });
      } else if (c.refChar === null && c.curChar !== null) {
        diffs.push({ kind: 'ins', refIdx: c.refIdx, curIdx: c.curIdx, refBase: null, curBase: c.curChar });
        curPos++;
      } else {
        curPos++;
      }
    });
    return diffs;
  }

  /* ---------- HDR 同源模板精准修复 ----------
   * 以 wild referenceTemplate 为供体模板，只把 Cas9 靶点 protospacer 窗口内的
   * 病变碱基（点替换 / 插入 / 缺失）恢复为野生型，窗口外其它编辑保持不变。
   */
  function repairWithHdr(templateRaw, referenceRaw, hit) {
    const cur = normalizeDnaInput(templateRaw);
    const ref = normalizeDnaInput(referenceRaw);
    if (!hit) return { ok: false, reason: 'no_hit', message: '请先扫描并选择有效的 gRNA 靶点（需含 NGG PAM）。' };
    if (cur === ref) return { ok: false, reason: 'already_wildtype', message: '当前序列已是野生型，没有需要修复的病变碱基。' };
    const winStart = hit.protospacerStart;
    const winEnd = hit.protospacerEnd;
    const cols = alignSequences(ref, cur);
    let out = '';
    let curPos = 0;
    let repairedCount = 0;
    const repairedRefPositions = [];
    for (let k = 0; k < cols.length; k++) {
      const c = cols[k];
      if (c.curChar !== null) {
        const inside = c.curIdx >= winStart && c.curIdx <= winEnd;
        if (inside) {
          if (c.refChar !== null) {
            if (c.refChar !== c.curChar) { repairedCount++; repairedRefPositions.push(c.refIdx); }
            out += c.refChar;
          } else {
            repairedCount++; /* 删除插入的多余碱基 */
            repairedRefPositions.push(c.refIdx === null ? curPos : c.refIdx);
          }
        } else {
          out += c.curChar;
        }
        curPos++;
      } else if (c.refChar !== null) {
        /* cur 中缺失的参考碱基：位于窗口边界内则补回 */
        const inside = curPos >= winStart && curPos <= winEnd + 1;
        if (inside) {
          out += c.refChar;
          repairedCount++;
          repairedRefPositions.push(c.refIdx);
        }
      }
    }
    if (repairedCount === 0) {
      return {
        ok: false, reason: 'no_lesion_in_window',
        message: '当前 Cas9 靶点窗口（第 ' + (winStart + 1) + '–' + (winEnd + 1) + ' 位）未覆盖病变碱基，HDR 无法精准修复；请重新扫描覆盖突变位点的 gRNA。',
        before: cur, reference: ref
      };
    }
    return {
      ok: true,
      template: out,
      before: cur,
      reference: ref,
      repairedCount: repairedCount,
      repairedRefPositions: repairedRefPositions,
      restoredWildtype: out === ref,
      message: out === ref
        ? 'HDR 同源模板修复完成：病变碱基已精准恢复为野生型，基因序列与蛋白质完全复原！'
        : 'HDR 已在靶点窗口内修复 ' + repairedCount + ' 处病变碱基；窗口外其它编辑保持不变。'
    };
  }

  /* ---------- 蛋白 2D 电荷 / 疏水性折叠坐标（确定性） ---------- */
  function foldResidues(residues, opts) {
    const W = (opts && opts.width) || 520;
    const H = (opts && opts.height) || 350;
    const n = residues ? residues.length : 0;
    if (!n) return { points: [], width: W, height: H, spacing: 20 };
    const cx = W / 2, cy = H / 2;
    const spacing = Math.max(15, Math.min(24, 150 / Math.sqrt(n) + 4));
    const maxRadius = Math.min(W * 0.38, H * 0.36);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const prop = residues[i].prop;
      const golden = i * 2.399963229728653 + 0.7;
      let radiusFactor;
      if (prop === 'hydrophobic') radiusFactor = 0.22 + 0.12 * (0.5 + 0.5 * Math.sin(i * 1.7));
      else if (prop === 'polar') radiusFactor = 0.60 + 0.08 * Math.sin(i * 2.3);
      else if (prop === 'positive') radiusFactor = 0.86 + 0.06 * Math.cos(i * 1.9);
      else if (prop === 'negative') radiusFactor = 0.84 + 0.06 * Math.sin(i * 2.9);
      else radiusFactor = 0.5;
      const rx = maxRadius * radiusFactor * 1.12;
      const ry = maxRadius * radiusFactor * 0.82;
      pts.push({
        x: cx + Math.cos(golden) * rx + Math.sin(i * 12.9898) * 2.4,
        y: cy + Math.sin(golden) * ry + Math.cos(i * 78.233) * 2.4,
        tx: cx + Math.cos(golden) * rx,
        ty: cy + Math.sin(golden) * ry
      });
    }
    const iterations = 110;
    const margin = 20;
    for (let iter = 0; iter < iterations; iter++) {
      const fx = new Array(n).fill(0);
      const fy = new Array(n).fill(0);
      /* 1. 链骨架弹簧：相邻氨基酸保持约 1.05*spacing 的连接距离 */
      const rest = spacing * 1.06;
      for (let i = 0; i < n - 1; i++) {
        let dx = pts[i + 1].x - pts[i].x;
        let dy = pts[i + 1].y - pts[i].y;
        let dist = Math.hypot(dx, dy) || 0.001;
        const f = (dist - rest) * 0.09;
        const ux = dx / dist, uy = dy / dist;
        fx[i] += ux * f; fy[i] += uy * f;
        fx[i + 1] -= ux * f; fy[i + 1] -= uy * f;
      }
      /* 2. 非相邻残基体积排斥 + 异电荷吸引 */
      for (let i = 0; i < n; i++) {
        for (let j = i + 2; j < n; j++) {
          let dx = pts[j].x - pts[i].x;
          let dy = pts[j].y - pts[i].y;
          let dist = Math.hypot(dx, dy) || 0.001;
          const minD = spacing * 0.92;
          if (dist < minD) {
            const push = (minD - dist) * 0.10;
            const ux = dx / dist, uy = dy / dist;
            fx[i] -= ux * push; fy[i] -= uy * push;
            fx[j] += ux * push; fy[j] += uy * push;
          }
          const pi = residues[i].prop, pj = residues[j].prop;
          const opposite = (pi === 'positive' && pj === 'negative') || (pi === 'negative' && pj === 'positive');
          const sameCharge = pi === pj && (pi === 'positive' || pi === 'negative');
          if ((opposite || sameCharge) && dist < spacing * 3.2) {
            const f = (opposite ? 0.035 : -0.02) * (1 - dist / (spacing * 3.2));
            fx[i] += dx * f; fy[i] += dy * f;
            fx[j] -= dx * f; fy[j] -= dy * f;
          }
        }
      }
      /* 3. 电荷 / 疏水性靶向环带牵引：疏水内聚核心，极性中间层，带电基团外露表面 */
      for (let i = 0; i < n; i++) {
        fx[i] += (pts[i].tx - pts[i].x) * 0.016;
        fy[i] += (pts[i].ty - pts[i].y) * 0.016;
        pts[i].x += Math.max(-4, Math.min(4, fx[i]));
        pts[i].y += Math.max(-4, Math.min(4, fy[i]));
        pts[i].x = Math.max(margin, Math.min(W - margin, pts[i].x));
        pts[i].y = Math.max(margin, Math.min(H - margin, pts[i].y));
      }
    }
    /* 归一化居中到画布内（留足边距） */
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    pts.forEach(function (p) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); });
    const spanX = Math.max(1, maxX - minX), spanY = Math.max(1, maxY - minY);
    const padX = 34, padY = 30;
    /* 归一化放大到画布主体区域（最高 4.5×，避免小蛋白蜷缩成一团） */
    const scale = Math.min((W - padX * 2) / spanX, (H - padY * 2) / spanY, 4.5);
    const offX = (W - spanX * scale) / 2 - minX * scale;
    const offY = (H - spanY * scale) / 2 - minY * scale;
    const points = pts.map(function (p, i) {
      const r = residues[i];
      const propMeta = PROP_META[r.prop] || PROP_META.stop;
      return {
        i: i,
        x: +(p.x * scale + offX).toFixed(2),
        y: +(p.y * scale + offY).toFixed(2),
        r: Math.max(8.5, Math.min(12.5, spacing * 0.42)),
        pos: r.pos,
        aa: r.aa,
        abbr: r.abbr,
        cn: r.cn,
        en: r.en,
        codon: r.codon,
        prop: r.prop,
        propColor: propMeta.color,
        propLabel: propMeta.label,
        propShort: propMeta.short,
        isStart: !!r.isStart
      };
    });
    return { points: points, width: W, height: H, spacing: spacing };
  }

  return {
    DNA_BASES: DNA_BASES,
    RNA_BASES: RNA_BASES,
    DNA_COMP: DNA_COMP,
    RNA_COMP: RNA_COMP,
    BASE_STYLE: BASE_STYLE,
    PROP_META: PROP_META,
    AA_DEFS: AA_DEFS,
    AA_LIST: AA_LIST,
    CODON_TABLE: CODON_TABLE,
    CODON_MAP: CODON_MAP,
    STOP_CODONS: STOP_CODONS,
    START_CODON: START_CODON,
    MUTATION_META: MUTATION_META,
    PRESETS: PRESETS,
    normalizeDnaInput: normalizeDnaInput,
    normalizeGuideInput: normalizeGuideInput,
    isDna: isDna,
    isRna: isRna,
    templateToCoding: templateToCoding,
    codingToTemplate: codingToTemplate,
    templateToMrna: templateToMrna,
    codingToMrna: codingToMrna,
    reverseComplementDna: reverseComplementDna,
    reverseComplementRna: reverseComplementRna,
    validateTemplate: validateTemplate,
    translate: translate,
    analyzeTemplate: analyzeTemplate,
    applySubstitution: applySubstitution,
    applyInsertion: applyInsertion,
    applyDeletion: applyDeletion,
    applyEvent: applyEvent,
    diffProteins: diffProteins,
    diagnoseMutation: diagnoseMutation,
    validateGuide: validateGuide,
    scanGrna: scanGrna,
    candidateGrnas: candidateGrnas,
    suggestGrna: suggestGrna,
    gcContent: gcContent,
    alignSequences: alignSequences,
    describeDifferences: describeDifferences,
    repairWithHdr: repairWithHdr,
    foldResidues: foldResidues
  };
});