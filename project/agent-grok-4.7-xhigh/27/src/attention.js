(function (root) {
  "use strict";

  const D_MODEL = 16;
  const N_HEADS = 4;
  const D_K = 4;
  const MAX_TOKENS = 18;

  const PRESETS = [
    {
      id: "1a",
      label: "例句 1A · tired",
      text: "The animal didn't cross the street because it was too tired.",
      hint: "悬停 it：tired 提示“太累了”，注意力应集中到 animal 与 tired。",
    },
    {
      id: "1b",
      label: "例句 1B · wide",
      text: "The animal didn't cross the street because it was too wide.",
      hint: "悬停 it：wide 提示“太宽了”，注意力应切换到 street 与 wide。",
    },
    {
      id: "zh",
      label: "中文例句 · 他",
      text: "小明 给 朋友 寄了 一封 信 ， 他 非常 开心 。",
      hint: "悬停 他：指代消歧头应主要回看主语 小明。",
    },
  ];

  const HEADS = [
    { id: 0, key: "coref", name: "指代消歧", short: "Head 1", color: "#c2410c" },
    { id: 1, key: "syntax", name: "动宾语法", short: "Head 2", color: "#1d4ed8" },
    { id: 2, key: "local", name: "局部邻近词", short: "Head 3", color: "#047857" },
    { id: 3, key: "global", name: "全局语义", short: "Head 4", color: "#7c3aed" },
  ];

  const LEX = {
    the: { det: 1 },
    a: { det: 1 },
    an: { det: 1 },
    animal: { noun: 1, animate: 1.25 },
    street: { noun: 1, location: 1.35 },
    it: { pronoun: 1.45 },
    he: { pronoun: 1.45 },
    she: { pronoun: 1.45 },
    they: { pronoun: 1.25 },
    i: { pronoun: 1.2 },
    we: { pronoun: 1.2 },
    you: { pronoun: 1.15 },
    tired: { adj: 1.25, internal: 1.4 },
    wide: { adj: 1.25, physical: 1.4 },
    happy: { adj: 1.15, internal: 1.1 },
    because: { conj: 1 },
    was: { verb: 0.55, copula: 1 },
    were: { verb: 0.55, copula: 1 },
    is: { verb: 0.55, copula: 1 },
    are: { verb: 0.55, copula: 1 },
    too: { adv: 1 },
    very: { adv: 1 },
    "didn't": { aux: 1 },
    did: { aux: 1 },
    not: { aux: 0.6 },
    cross: { verb: 1.35 },
    小明: { noun: 1.2, animate: 1.55, name: 1.2 },
    朋友: { noun: 1.15, animate: 1.05 },
    他: { pronoun: 1.5 },
    她: { pronoun: 1.5 },
    它: { pronoun: 1.4 },
    信: { noun: 1.15, objectish: 1.2 },
    给: { verb: 1.15 },
    寄了: { verb: 1.35 },
    寄: { verb: 1.2 },
    一封: { det: 1 },
    非常: { adv: 1 },
    开心: { adj: 1.2, internal: 1.15 },
    "，": { punct: 1 },
    "。": { punct: 1 },
    ".": { punct: 1 },
    ",": { punct: 1 },
    "!": { punct: 1 },
    "?": { punct: 1 },
  };

  const ZH_WORDS = [
    "小明", "朋友", "非常", "开心", "一封", "寄了", "因为", "所以", "我们", "他们",
    "没有", "已经", "什么", "这个", "那个", "自己",
  ].sort((a, b) => b.length - a.length);

  const HEAD_PROJ = [
    {
      q: [3, 13, 14, 15],
      k: [1, 8, 10, 4],
      v: [1, 8, 10, 4],
      qScale: [1.15, 1.55, 1.55, 1.35],
      kScale: [1.05, 1.5, 1.55, 1.45],
      vScale: [1, 1, 1, 1],
    },
    {
      q: [2, 4, 1, 3],
      k: [9, 1, 8, 4],
      v: [9, 1, 2, 4],
      qScale: [1.7, 1.25, 0.55, 0.35],
      kScale: [1.65, 0.85, 0.45, 0.7],
      vScale: [1, 1, 1, 1],
    },
    {
      q: [11, 12, 0, 7],
      k: [11, 12, 0, 7],
      v: [11, 12, 1, 2],
      qScale: [2.15, 2.15, 0.12, -1.2],
      kScale: [2.15, 2.15, 0.12, -1.2],
      vScale: [1, 1, 1, 1],
    },
    {
      q: [1, 2, 4, 8],
      k: [1, 2, 4, 10],
      v: [1, 2, 4, 8],
      qScale: [1.2, 1.05, 0.95, 0.7],
      kScale: [1.2, 1.05, 0.95, 0.85],
      vScale: [1, 1, 1, 1],
    },
  ];

  function normToken(token) {
    return String(token).toLowerCase();
  }

  function lexOf(token) {
    return LEX[normToken(token)] || LEX[token] || {};
  }

  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function isPunct(token) {
    return /^[.,!?;:，。！？；：""''、]$/.test(token);
  }

  function isCJK(text) {
    return /[\u3400-\u9fff]/.test(text);
  }

  function splitEnglishChunk(part) {
    const match = part.match(/^([^A-Za-z0-9]*?)([A-Za-z]+(?:'[A-Za-z]+)?)([^A-Za-z0-9]*)$/);
    if (!match) {
      if (/^[.,!?;:，。！？；：]+$/.test(part)) return part.split("");
      return [part];
    }
    const out = [];
    if (match[1]) out.push(...match[1].split(""));
    out.push(match[2]);
    if (match[3]) out.push(...match[3].split(""));
    return out;
  }

  function tokenizeChinese(text) {
    const chars = Array.from(text.replace(/\s+/g, ""));
    const tokens = [];
    let i = 0;
    while (i < chars.length) {
      if (isPunct(chars[i])) {
        tokens.push(chars[i]);
        i += 1;
        continue;
      }
      let matched = "";
      const rest = chars.slice(i).join("");
      for (const word of ZH_WORDS) {
        if (rest.startsWith(word)) {
          matched = word;
          break;
        }
      }
      if (matched) {
        tokens.push(matched);
        i += matched.length;
      } else {
        tokens.push(chars[i]);
        i += 1;
      }
    }
    return tokens;
  }

  function tokenize(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return [];
    let tokens;
    if (isCJK(trimmed) && !/\s/.test(trimmed)) {
      tokens = tokenizeChinese(trimmed);
    } else {
      tokens = [];
      for (const part of trimmed.split(/\s+/)) {
        if (!part) continue;
        if (isCJK(part) && part.length > 1 && !LEX[part]) {
          tokens.push(...tokenizeChinese(part));
        } else {
          tokens.push(...splitEnglishChunk(part));
        }
      }
    }
    return tokens.slice(0, MAX_TOKENS);
  }

  function annotateRoles(tokens) {
    const roles = tokens.map(() => ({ subject: 0, object: 0 }));
    const verbIdx = [];
    tokens.forEach((token, i) => {
      const lex = lexOf(token);
      if (lex.verb && !lex.copula) verbIdx.push(i);
    });
    if (!verbIdx.length) return roles;
    const firstVerb = verbIdx[0];
    const lastVerb = verbIdx[verbIdx.length - 1];
    tokens.forEach((token, i) => {
      const lex = lexOf(token);
      const noun = lex.noun || (!lex.verb && !lex.pronoun && !lex.det && !lex.adj && !lex.punct && !isPunct(token) && token.length > 1);
      if (!noun) return;
      if (i < firstVerb) roles[i].subject = 1.15;
      if (i > lastVerb) roles[i].object = 1.25;
      else if (i > firstVerb && i < lastVerb) roles[i].object = 0.7;
    });
    return roles;
  }

  function features(token, index, n, role) {
    const lex = lexOf(token);
    const punct = isPunct(token) ? 1 : 0;
    const nounGuess =
      !punct &&
      !lex.verb &&
      !lex.pronoun &&
      !lex.det &&
      !lex.adj &&
      !lex.adv &&
      !lex.conj &&
      !lex.aux &&
      /[\u3400-\u9fffA-Za-z]/.test(token)
        ? 0.4
        : 0;
    const f = new Array(D_MODEL).fill(0);
    f[0] = 0.4 + ((hash(normToken(token)) % 1000) / 1000) * 0.08;
    f[1] = lex.noun || nounGuess;
    f[2] = lex.verb || 0;
    f[3] = lex.pronoun || 0;
    f[4] = (lex.adj || 0) + (lex.internal || 0) * 0.25 + (lex.physical || 0) * 0.25;
    f[5] = lex.det || 0;
    f[6] = lex.conj || lex.aux || lex.adv || 0;
    f[7] = lex.punct || punct;
    f[8] = (lex.animate || 0) + (lex.name || 0) * 0.35;
    f[9] = Math.max(role.object, lex.objectish || 0);
    f[10] = lex.location || 0;
    f[11] = Math.sin((2 * Math.PI * index) / Math.max(n, 1));
    f[12] = Math.cos((2 * Math.PI * index) / Math.max(n, 1));
    return f;
  }

  function contextualize(tokens) {
    const n = tokens.length;
    const roles = annotateRoles(tokens);
    const X = tokens.map((token, i) => features(token, i, n, roles[i]));
    const lowered = tokens.map(normToken);
    const hasTired = lowered.includes("tired");
    const hasWide = lowered.includes("wide");
    const hasHappy = tokens.includes("开心") || lowered.includes("happy");
    tokens.forEach((token, i) => {
      if (lexOf(token).pronoun) {
        if (hasTired) {
          X[i][13] += 1.45;
          X[i][15] += 1.25;
        }
        if (hasWide) {
          X[i][14] += 1.55;
          X[i][15] += 1.25;
        }
        if (hasHappy || (!hasTired && !hasWide)) {
          X[i][13] += 1.2;
        }
        return;
      }
      // Non-pronoun queries still need a readable Head-1 pattern:
      // content words look back at salient nouns / adjectives instead of collapsing to uniform rows.
      X[i][13] += 0.42 + X[i][8] * 0.7 + X[i][1] * 0.25;
      X[i][14] += X[i][10] * 0.7;
      X[i][15] += X[i][4] * 0.45;
    });
    return X;
  }

  function project(vec, dims, scales) {
    return dims.map((dim, i) => vec[dim] * scales[i]);
  }

  function dot(a, b) {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
  }

  function softmax(scores, temperature) {
    const t = Math.max(Number(temperature) || 1, 1e-3);
    let max = -Infinity;
    const scaled = scores.map((score) => {
      if (!Number.isFinite(score)) return -Infinity;
      const value = score / t;
      if (value > max) max = value;
      return value;
    });
    const exps = scaled.map((score) => (Number.isFinite(score) ? Math.exp(score - (Number.isFinite(max) ? max : 0)) : 0));
    const sum = exps.reduce((a, b) => a + b, 0) || 1;
    return exps.map((value) => value / sum);
  }

  function matVec(weights, V) {
    const d = V[0] ? V[0].length : 0;
    const out = new Array(d).fill(0);
    for (let j = 0; j < V.length; j++) {
      for (let k = 0; k < d; k++) out[k] += weights[j] * V[j][k];
    }
    return out;
  }

  function entropy(probs) {
    return -probs.reduce((sum, p) => sum + (p > 0 ? p * Math.log(p) : 0), 0);
  }

  function computeHead(X, headIndex, temperature, causal) {
    const proj = HEAD_PROJ[headIndex];
    const Q = X.map((x) => project(x, proj.q, proj.qScale));
    const K = X.map((x) => project(x, proj.k, proj.kScale));
    const V = X.map((x) => project(x, proj.v, proj.vScale));
    const n = X.length;
    const scale = Math.sqrt(D_K);
    const scores = [];
    const weights = [];
    const output = [];
    for (let i = 0; i < n; i++) {
      const row = [];
      for (let j = 0; j < n; j++) {
        if (causal && j > i) row.push(-Infinity);
        else row.push(dot(Q[i], K[j]) / scale);
      }
      scores.push(row);
      const w = softmax(row, temperature);
      weights.push(w);
      output.push(matVec(w, V));
    }
    return { Q, K, V, scores, weights, output, scale };
  }

  function averageWeights(heads) {
    const n = heads[0].weights.length;
    const merged = [];
    for (let i = 0; i < n; i++) {
      const row = new Array(n).fill(0);
      for (const head of heads) {
        for (let j = 0; j < n; j++) row[j] += head.weights[i][j] / heads.length;
      }
      merged.push(row);
    }
    return merged;
  }

  function analyze(text, options) {
    const opts = options || {};
    const temperature = opts.temperature == null ? 1 : Number(opts.temperature);
    const causal = !!opts.causal;
    const tokens = Array.isArray(text) ? text.slice(0, MAX_TOKENS) : tokenize(text);
    const embeddings = contextualize(tokens);
    const heads = HEAD_PROJ.map((_, index) => computeHead(embeddings, index, temperature, causal));
    const mergedWeights = heads.length ? averageWeights(heads) : [];
    return {
      tokens,
      embeddings,
      heads,
      mergedWeights,
      temperature,
      causal,
      dModel: D_MODEL,
      dK: D_K,
      nHeads: N_HEADS,
    };
  }

  function topKeys(weightsRow, tokens, k) {
    return weightsRow
      .map((weight, index) => ({ index, token: tokens[index], weight }))
      .sort((a, b) => b.weight - a.weight)
      .slice(0, k || 3);
  }

  const AttentionLab = {
    version: "1.0.0",
    ready: true,
    D_MODEL,
    N_HEADS,
    D_K,
    MAX_TOKENS,
    PRESETS,
    HEADS,
    tokenize,
    analyze,
    softmax,
    entropy,
    topKeys,
    lexOf,
  };

  root.AttentionLab = AttentionLab;
})(typeof globalThis !== "undefined" ? globalThis : this);
