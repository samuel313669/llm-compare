(function (global) {
  "use strict";

  const CF = global.CF;
  const MIN_CUE = 0.18;
  const SPLIT_PAD = 0.08;

  const SINGLE_ZH = {
    的: 1, 了: 1, 着: 1, 过: 1, 吗: 1, 呢: 1, 吧: 1, 啊: 1, 呀: 1, 嘛: 1, 么: 1,
    与: 1, 和: 1, 及: 1, 或: 1, 而: 1, 也: 1, 都: 1, 就: 1, 才: 1, 又: 1, 再: 1,
    很: 1, 更: 1, 最: 1, 把: 1, 被: 1, 让: 1, 给: 1, 对: 1, 从: 1, 到: 1, 在: 1,
    是: 1, 有: 1, 没: 1, 不: 1, 但: 1, 却: 1, 并: 1, 且: 1, 其: 1, 之: 1, 以: 1,
    为: 1, 于: 1, 则: 1, 即: 1, 若: 1, 如: 1, 因: 1, 所: 1, 已: 1, 将: 1, 会: 1,
    能: 1, 要: 1, 可: 1
  };

  const ENCLITIC_ZH = {
    的: 1, 了: 1, 着: 1, 过: 1, 吗: 1, 呢: 1, 吧: 1, 啊: 1, 呀: 1, 嘛: 1, 么: 1,
    与: 1, 和: 1, 及: 1, 或: 1
  };

  const COMMON_ZH2 = toSet(
    "我们 你们 他们 她们 它们 自己 大家 这个 那个 这些 那些 这里 那里 这样 那样 " +
    "什么 怎么 怎样 如何 因为 所以 但是 如果 虽然 然后 而且 或者 还是 已经 正在 " +
    "可以 没有 不是 不会 不能 不要 需要 应该 可能 必须 通过 进行 开始 继续 出现 " +
    "成为 作为 以及 为了 由于 关于 对于 根据 按照 经过 随着 除了 就是 只是 还是 " +
    "你好 世界 欢迎 来到 未来 实验 今天 一个 改写 技术 人工 智能 不再 科幻 走进 屏幕 " +
    "语音 助手 自动 驾驶 机器 理解 语言 真正 突破 刚刚 模型 学会 创作 获得 能力 " +
    "一条 字幕 点燃 整段 视频 节奏 情绪 高光 全部 卡在 现在 轮到 导演 这场 视觉 " +
    "盛宴 引擎 实时 毫秒 卡点 高燃 重音 赛博 霓虹 安全 遮挡 烧录 灵感 极限 无限 " +
    "中国 美国 日本 北京 上海 时间 时候 问题 工作 生活 朋友 东西 地方 知道 觉得 " +
    "看到 听到 说话 告诉 发现 认为 希望 喜欢 感觉 相信 表示 发生 发展 提高 增加 " +
    "减少 改变 使用 利用 采用 提供 支持 帮助 保护 影响 包括 具有 拥有 属于 来自 " +
    "进入 离开 回来 出去 起来 下来 出来 过去 现在 以后 以前 今天 明天 昨天 早上 " +
    "晚上 中午 小时 分钟 左右 一直 一定 一样 一起 一般 非常 特别 比较 这么 那么 " +
    "每一 一个 这个 那个 什么 怎么 自己 因为 所以 " +
    "多么 多少 几个 第一 第二 最后 首先 然后 其实 当然 可能 应该 必须 需要 " +
    "视频 音频 画面 镜头 剪辑 导出 导入 播放 暂停 轨道 波形 高亮 关键词 双语 " +
    "中文 英文 短视 平台 抖音 快手 小红 竖屏 横屏 方形 模板 样式 描边 阴影 " +
    "数据 模型 算法 网络 系统 软件 硬件 代码 程序 开发 产品 用户 市场 公司 " +
    "研究 科学 创新 创业 投资 经济 社会 文化 教育 医疗 健康 环境 能源 汽车 " +
    "手机 电脑 互联 智能 数字 云端 芯片 算力 训练 推理 生成 识别 理解 对话 " +
    "图像 文字 声音 音乐 电影 故事 内容 创作 作者 观众 粉丝 流量 爆款 传播 " +
    "打开 关闭 点击 拖拽 选择 切换 设置 保存 删除 复制 粘贴 撤销 重做 确认 " +
    "成功 失败 完成 准备 等待 加载 刷新 更新 升级 优化 加速 稳定 安全 风险 " +
    "重要 关键 核心 基础 主要 特别 完全 真正 直接 简单 复杂 清楚 明白 容易 " +
    "困难 快速 缓慢 强大 弱小 全新 传统 现代 全球 本地 线上 线下 免费 专业"
  );

  function toSet(str) {
    const o = Object.create(null);
    const parts = String(str).split(/\s+/);
    for (let i = 0; i < parts.length; i++) {
      if (parts[i]) o[parts[i]] = 1;
    }
    return o;
  }

  function uid() {
    if (typeof CF.uid === "function") return CF.uid();
    return "c" + Math.random().toString(36).slice(2, 10);
  }

  function clamp(n, a, b) {
    if (typeof CF.clamp === "function") return CF.clamp(n, a, b);
    return Math.max(a, Math.min(b, n));
  }

  function roundMs(t) {
    if (typeof CF.roundMs === "function") return CF.roundMs(t);
    return Math.round((Number(t) || 0) * 1000) / 1000;
  }

  function pad(n, w) {
    let s = String(Math.max(0, n | 0));
    while (s.length < w) s = "0" + s;
    return s;
  }

  function asText(v) {
    return v == null ? "" : String(v);
  }

  function normalizeNewlines(text) {
    let s = asText(text);
    if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
    return s.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  }

  function stripMarkup(s) {
    return asText(s)
      .replace(/\{\\[^}]*\}/g, "")
      .replace(/<\/?[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"');
  }

  function isSpace(ch) {
    return ch === " " || ch === "\t" || ch === "\n" || ch === "\f" || ch === "\v" || ch === "\u00a0" || ch === "\u3000";
  }

  function codeOf(ch) {
    return ch.charCodeAt(0);
  }

  function isCJK(ch) {
    const c = codeOf(ch);
    return (
      (c >= 0x4e00 && c <= 0x9fff) ||
      (c >= 0x3400 && c <= 0x4dbf) ||
      (c >= 0xf900 && c <= 0xfaff) ||
      (c >= 0x3040 && c <= 0x30ff) ||
      (c >= 0xac00 && c <= 0xd7af) ||
      (c >= 0x3100 && c <= 0x312f)
    );
  }

  function isAsciiWordChar(ch) {
    const c = codeOf(ch);
    return (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
  }

  function isDigit(ch) {
    const c = codeOf(ch);
    return c >= 48 && c <= 57;
  }

  function isPunct(ch) {
    return !!ch && !isSpace(ch) && !isCJK(ch) && !isAsciiWordChar(ch);
  }

  function lastChar(s) {
    return s ? s.charAt(s.length - 1) : "";
  }

  function firstChar(s) {
    return s ? s.charAt(0) : "";
  }

  function tokenLang(text) {
    const s = asText(text);
    for (let i = 0; i < s.length; i++) {
      if (isCJK(s.charAt(i))) return "zh";
    }
    return "en";
  }

  function visibleText(raw) {
    return CF.parseHighlights(raw).text;
  }

  function highlightLookup(highlightSet) {
    if (!highlightSet) return null;
    const bag = Object.create(null);
    function add(v) {
      const t = asText(v);
      if (!t) return;
      bag[t] = 1;
      const stripped = t.replace(/^[^\w\u4e00-\u9fff]+/, "").replace(/[^\w\u4e00-\u9fff]+$/, "");
      if (stripped) bag[stripped] = 1;
    }
    if (typeof highlightSet.forEach === "function" && typeof highlightSet.has === "function") {
      highlightSet.forEach(add);
    } else if (Array.isArray(highlightSet)) {
      for (let i = 0; i < highlightSet.length; i++) add(highlightSet[i]);
    } else if (typeof highlightSet === "object") {
      Object.keys(highlightSet).forEach(function (k) {
        if (highlightSet[k]) add(k);
      });
    }
    return bag;
  }

  function tokenHighlighted(text, bag) {
    if (!bag) return false;
    if (bag[text]) return true;
    const stripped = asText(text).replace(/^[^\w\u4e00-\u9fff]+/, "").replace(/[^\w\u4e00-\u9fff]+$/, "");
    return !!(stripped && bag[stripped]);
  }

  function takeAsciiWord(text, i) {
    const n = text.length;
    let j = i;
    if (isDigit(text.charAt(j))) {
      while (j < n && isDigit(text.charAt(j))) j++;
      if (j < n && text.charAt(j) === "." && j + 1 < n && isDigit(text.charAt(j + 1))) {
        j++;
        while (j < n && isDigit(text.charAt(j))) j++;
      }
      while (j < n && isAsciiWordChar(text.charAt(j))) j++;
      return text.slice(i, j);
    }
    while (j < n && isAsciiWordChar(text.charAt(j))) j++;
    while (
      j + 1 < n &&
      (text.charAt(j) === "-" || text.charAt(j) === "'" || text.charAt(j) === "’") &&
      isAsciiWordChar(text.charAt(j + 1))
    ) {
      j += 2;
      while (j < n && isAsciiWordChar(text.charAt(j))) j++;
    }
    return text.slice(i, j);
  }

  function takeCjkUnit(text, i) {
    const a = text.charAt(i);
    const b = i + 1 < text.length ? text.charAt(i + 1) : "";
    const c = i + 2 < text.length ? text.charAt(i + 2) : "";
    if (b && isCJK(b)) {
      const pair = a + b;
      if (COMMON_ZH2[pair]) return pair;
      if (c && isCJK(c) && COMMON_ZH2[b + c]) return a;
      if (SINGLE_ZH[a] || ENCLITIC_ZH[b]) return a;
      return pair;
    }
    return a;
  }

  function attachPunct(text, i) {
    const n = text.length;
    let j = i;
    while (j < n && isPunct(text.charAt(j))) j++;
    return { punct: text.slice(i, j), next: j };
  }

  function tokenizeVisible(text) {
    const src = asText(text);
    const tokens = [];
    let i = 0;
    const n = src.length;
    let leading = "";

    while (i < n) {
      const ch = src.charAt(i);
      if (isSpace(ch)) {
        i++;
        continue;
      }
      if (isPunct(ch)) {
        const got = attachPunct(src, i);
        if (tokens.length) tokens[tokens.length - 1] += got.punct;
        else leading += got.punct;
        i = got.next;
        continue;
      }
      let tok = "";
      if (isCJK(ch)) tok = takeCjkUnit(src, i);
      else if (isAsciiWordChar(ch)) tok = takeAsciiWord(src, i);
      else {
        tok = ch;
      }
      i += tok.length;
      if (leading) {
        tok = leading + tok;
        leading = "";
      }
      const punct = attachPunct(src, i);
      tok += punct.punct;
      i = punct.next;
      if (tok) tokens.push(tok);
    }
    if (leading) {
      if (tokens.length) tokens[tokens.length - 1] += leading;
      else tokens.push(leading);
    }
    return tokens;
  }

  function tokenRanges(text, tokens) {
    const ranges = [];
    let pos = 0;
    const src = asText(text);
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      while (pos < src.length && isSpace(src.charAt(pos))) pos++;
      let idx = src.indexOf(tok, pos);
      if (idx < 0) idx = pos;
      ranges.push({ start: idx, end: idx + tok.length });
      pos = idx + tok.length;
    }
    return ranges;
  }

  function overlapsMark(range, marks) {
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      if (range.start < m.endChar && range.end > m.startChar) return true;
    }
    return false;
  }

  function numOr(v, fallback) {
    const n = Number(v);
    return isFinite(n) ? n : fallback;
  }

  function cloneWord(w) {
    return {
      text: asText(w && w.text),
      start: numOr(w && w.start, 0),
      end: numOr(w && w.end, 0),
      highlight: !!(w && w.highlight),
      lang: w && (w.lang === "en" || w.lang === "zh") ? w.lang : tokenLang(w && w.text)
    };
  }

  function cloneWords(words) {
    const out = [];
    if (!words) return out;
    for (let i = 0; i < words.length; i++) out.push(cloneWord(words[i]));
    return out;
  }

  function shiftWords(words, delta) {
    if (!words) return;
    for (let i = 0; i < words.length; i++) {
      words[i].start = roundMs(words[i].start + delta);
      words[i].end = roundMs(words[i].end + delta);
    }
  }

  function scaleWords(words, oldStart, oldEnd, newStart, newEnd) {
    if (!words || !words.length) return;
    const oldDur = oldEnd - oldStart;
    const newDur = newEnd - newStart;
    if (!(oldDur > 0)) {
      const n = words.length;
      for (let i = 0; i < n; i++) {
        words[i].start = roundMs(newStart + (newDur * i) / n);
        words[i].end = i === n - 1 ? newEnd : roundMs(newStart + (newDur * (i + 1)) / n);
      }
      if (words.length) {
        words[0].start = newStart;
        words[words.length - 1].end = newEnd;
      }
      return;
    }
    for (let i = 0; i < words.length; i++) {
      const a = (words[i].start - oldStart) / oldDur;
      const b = (words[i].end - oldStart) / oldDur;
      words[i].start = roundMs(newStart + a * newDur);
      words[i].end = roundMs(newStart + b * newDur);
    }
    words[0].start = newStart;
    words[words.length - 1].end = newEnd;
    for (let i = 0; i < words.length; i++) {
      if (words[i].end < words[i].start) words[i].end = words[i].start;
      words[i].start = clamp(words[i].start, newStart, newEnd);
      words[i].end = clamp(words[i].end, words[i].start, newEnd);
    }
    words[words.length - 1].end = newEnd;
  }

  function clampWordsToCue(words, start, end) {
    if (!words) return;
    for (let i = 0; i < words.length; i++) {
      words[i].start = clamp(words[i].start, start, end);
      words[i].end = clamp(words[i].end, words[i].start, end);
    }
    if (words.length) {
      if (words[0].start < start) words[0].start = start;
      if (words[words.length - 1].end > end) words[words.length - 1].end = end;
    }
  }

  function joinWordTexts(words) {
    if (!words || !words.length) return "";
    let out = "";
    for (let i = 0; i < words.length; i++) {
      const t = asText(words[i].text);
      if (!t) continue;
      if (!out) {
        out = t;
        continue;
      }
      if (needsSpace(lastChar(out), firstChar(t))) out += " ";
      out += t;
    }
    return out;
  }

  function needsSpace(left, right) {
    return isAsciiWordChar(left) && isAsciiWordChar(right);
  }

  function joinLine(a, b, english) {
    a = asText(a);
    b = asText(b);
    if (!a) return b;
    if (!b) return a;
    if (isSpace(lastChar(a)) || isSpace(firstChar(b))) return a + b;
    if (english) {
      if (isPunct(firstChar(b)) && firstChar(b) !== "(" && firstChar(b) !== "[" && firstChar(b) !== "\"") return a + b;
      return a + " " + b;
    }
    if (needsSpace(lastChar(a), firstChar(b))) return a + " " + b;
    return a + b;
  }

  function splitTextByRatio(text, ratio, preferSpace) {
    const s = asText(text);
    if (!s) return ["", ""];
    let idx = Math.round(s.length * clamp(ratio, 0, 1));
    idx = clamp(idx, 0, s.length);
    if (preferSpace && idx > 0 && idx < s.length) {
      let best = idx;
      let bestDist = 1e9;
      const win = Math.max(4, Math.round(s.length * 0.18));
      for (let i = Math.max(1, idx - win); i <= Math.min(s.length - 1, idx + win); i++) {
        if (isSpace(s.charAt(i - 1)) || isSpace(s.charAt(i))) {
          const d = Math.abs(i - idx);
          if (d < bestDist) {
            bestDist = d;
            best = i;
          }
        }
      }
      idx = best;
    }
    return [s.slice(0, idx).replace(/\s+$/g, ""), s.slice(idx).replace(/^\s+/g, "")];
  }

  function ensureCueShape(cue) {
    if (!cue) return cue;
    cue.zh = asText(cue.zh);
    cue.en = asText(cue.en);
    cue.start = numOr(cue.start, 0);
    cue.end = numOr(cue.end, 0);
    if (!cue.id) cue.id = uid();
    if (!Array.isArray(cue.words)) cue.words = [];
    return cue;
  }

  function collectHighlightBag(words) {
    const bag = [];
    if (!words) return bag;
    for (let i = 0; i < words.length; i++) {
      if (words[i] && words[i].highlight) bag.push(words[i].text);
    }
    return bag;
  }

  function preserveHighlights(newWords, oldWords) {
    const remain = Object.create(null);
    if (oldWords) {
      for (let i = 0; i < oldWords.length; i++) {
        const w = oldWords[i];
        if (!w || !w.highlight) continue;
        const key = asText(w.text);
        remain[key] = (remain[key] || 0) + 1;
        const stripped = key.replace(/[^\w\u4e00-\u9fff]+$/g, "");
        if (stripped && stripped !== key) remain[stripped] = (remain[stripped] || 0) + 1;
      }
    }
    for (let i = 0; i < newWords.length; i++) {
      const t = newWords[i].text;
      const stripped = t.replace(/[^\w\u4e00-\u9fff]+$/g, "");
      if (remain[t] > 0) {
        newWords[i].highlight = true;
        remain[t]--;
      } else if (stripped && remain[stripped] > 0) {
        newWords[i].highlight = true;
        remain[stripped]--;
      }
    }
    return newWords;
  }

  function makeWords(text, start, end, highlightSet, langForce) {
    const parsed = CF.parseHighlights(text);
    const clean = parsed.text;
    const tokens = tokenizeVisible(clean);
    const bag = highlightLookup(highlightSet);
    const ranges = tokenRanges(clean, tokens);
    const words = [];
    let t0 = Number(start);
    let t1 = Number(end);
    if (!isFinite(t0)) t0 = 0;
    if (!isFinite(t1)) t1 = t0;
    if (t1 < t0) {
      const tmp = t0;
      t0 = t1;
      t1 = tmp;
    }
    const spanStart = t0;
    const spanEnd = t1;
    if (!tokens.length) return words;

    const weights = [];
    let total = 0;
    for (let i = 0; i < tokens.length; i++) {
      const w = Math.max(1, tokens[i].length);
      weights.push(w);
      total += w;
    }
    const dur = spanEnd - spanStart;
    let cursor = spanStart;
    for (let i = 0; i < tokens.length; i++) {
      const isLast = i === tokens.length - 1;
      const next = isLast ? spanEnd : cursor + (dur * weights[i]) / total;
      const marked = tokenHighlighted(tokens[i], bag) || overlapsMark(ranges[i], parsed.marks);
      words.push({
        text: tokens[i],
        start: i === 0 ? spanStart : roundMs(cursor),
        end: isLast ? spanEnd : roundMs(next),
        highlight: marked,
        lang: langForce || tokenLang(tokens[i])
      });
      cursor = next;
    }
    words[0].start = spanStart;
    words[words.length - 1].end = spanEnd;
    return words;
  }

  function msFromFrac(frac) {
    let ms = frac || "0";
    while (ms.length < 3) ms += "0";
    return parseInt(ms.slice(0, 3), 10) / 1000;
  }

  function parseTimestampInternal(str) {
    const s = asText(str).trim().replace(/,/g, ".");
    if (!s) return NaN;
    let m = s.match(/^(\d+):(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
    if (m) {
      return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10) + msFromFrac(m[4]);
    }
    m = s.match(/^(\d{1,2}):(\d{1,2})(?:\.(\d{1,3}))?$/);
    if (m) {
      return parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + msFromFrac(m[3]);
    }
    m = s.match(/^(\d+)(?:\.(\d{1,3}))?$/);
    if (m) return parseInt(m[1], 10) + msFromFrac(m[2]);
    return NaN;
  }

  function formatTimestamp(t, sep) {
    let msTotal = Math.round(Math.max(0, Number(t) || 0) * 1000);
    const h = Math.floor(msTotal / 3600000);
    msTotal -= h * 3600000;
    const m = Math.floor(msTotal / 60000);
    msTotal -= m * 60000;
    const s = Math.floor(msTotal / 1000);
    const ms = msTotal - s * 1000;
    return pad(h, 2) + ":" + pad(m, 2) + ":" + pad(s, 2) + sep + pad(ms, 3);
  }

  const TIME_LINE = /^\s*([0-9:. ,]+?)\s*-->\s*([0-9:. ,]+)(?:\s+(.*))?\s*$/;

  function parseTimeLine(line) {
    const m = asText(line).match(TIME_LINE);
    if (!m) return null;
    const start = CF.parseTimestamp(m[1]);
    const end = CF.parseTimestamp(m[2]);
    if (!isFinite(start) || !isFinite(end)) return null;
    return { start: start, end: end, settings: m[3] || "" };
  }

  function cueFromLines(start, end, lines) {
    const cleaned = [];
    for (let i = 0; i < lines.length; i++) {
      const line = stripMarkup(lines[i]).replace(/\s+$/g, "");
      if (line) cleaned.push(line);
    }
    if (!cleaned.length) return null;
    let zh = cleaned[0];
    let en = cleaned.length > 1 ? cleaned.slice(1).join(" ") : "";
    if (end < start) {
      const tmp = start;
      start = end;
      end = tmp;
    }
    if (!(end > start)) end = start + MIN_CUE;
    start = Math.max(0, start);
    end = Math.max(start + 0.001, end);
    const cue = {
      id: uid(),
      start: roundMs(start),
      end: roundMs(end),
      zh: zh,
      en: en,
      words: [],
      enWords: []
    };
    if (cue.zh.indexOf("*") >= 0) CF.applyHighlights(cue);
    else CF.rebuildCueWords(cue);
    if (cue.en) cue.enWords = CF.splitWords(cue.en, cue.start, cue.end);
    else cue.enWords = [];
    return cue;
  }

  function parseBlocks(text, kind) {
    const src = normalizeNewlines(text);
    if (!src.trim()) return [];
    const lines = src.split("\n");
    const cues = [];
    let i = 0;
    if (kind === "vtt") {
      while (i < lines.length && !lines[i].trim()) i++;
      if (i < lines.length && /^\s*WEBVTT\b/i.test(lines[i])) i++;
    }
    while (i < lines.length) {
      while (i < lines.length && !lines[i].trim()) i++;
      if (i >= lines.length) break;
      const head = lines[i].trim();
      if (kind === "vtt" && /^(NOTE|STYLE|REGION)\b/i.test(head)) {
        i++;
        while (i < lines.length && lines[i].trim()) i++;
        continue;
      }
      let time = parseTimeLine(lines[i]);
      if (!time && i + 1 < lines.length) time = parseTimeLine(lines[i + 1]);
      if (!time) {
        i++;
        continue;
      }
      if (!parseTimeLine(lines[i])) i++;
      i++;
      const payload = [];
      while (i < lines.length && lines[i].trim()) {
        if (parseTimeLine(lines[i])) break;
        if (i + 1 < lines.length && parseTimeLine(lines[i + 1]) && /^\d+$/.test(lines[i].trim())) {
          break;
        }
        payload.push(lines[i]);
        i++;
      }
      const cue = cueFromLines(time.start, time.end, payload);
      if (cue) cues.push(cue);
    }
    return cues;
  }

  function sortedExportCues(cues) {
    const list = [];
    if (!cues || !cues.length) return list;
    for (let i = 0; i < cues.length; i++) {
      const c = cues[i];
      if (!c) continue;
      const zh = visibleText(asText(c.zh)).replace(/\s+/g, " ").trim();
      const en = visibleText(asText(c.en)).replace(/\s+/g, " ").trim();
      if (!zh && !en) continue;
      let start = numOr(c.start, 0);
      let end = numOr(c.end, 0);
      if (end < start) {
        const tmp = start;
        start = end;
        end = tmp;
      }
      list.push({ start: start, end: end, zh: zh, en: en });
    }
    list.sort(function (a, b) {
      if (a.start !== b.start) return a.start - b.start;
      return a.end - b.end;
    });
    return list;
  }

  function exportPayload(cue) {
    if (cue.zh && cue.en) return cue.zh + "\n" + cue.en;
    return cue.zh || cue.en;
  }

  CF.parseHighlights = function (raw) {
    const src = asText(raw);
    let text = "";
    const marks = [];
    let i = 0;
    while (i < src.length) {
      if (src.charAt(i) !== "*") {
        text += src.charAt(i);
        i++;
        continue;
      }
      const close = src.indexOf("*", i + 1);
      if (close < 0) {
        text += src.slice(i);
        break;
      }
      const inner = src.slice(i + 1, close);
      const startChar = text.length;
      text += inner;
      if (inner.length) marks.push({ startChar: startChar, endChar: text.length });
      i = close + 1;
    }
    return { text: text, marks: marks };
  };

  CF.tokenize = function (text) {
    return tokenizeVisible(visibleText(text));
  };

  CF.splitWords = function (text, start, end, highlightSet) {
    return makeWords(text, start, end, highlightSet);
  };

  CF.applyHighlights = function (cue) {
    if (!cue) return cue;
    ensureCueShape(cue);
    if (cue.zh.indexOf("*") < 0) {
      if (!cue.words.length) CF.rebuildCueWords(cue);
      return cue;
    }
    const parsed = CF.parseHighlights(cue.zh);
    const prev = cue.words;
    cue.zh = parsed.text;
    const words = makeWords(cue.zh, cue.start, cue.end, null);
    const ranges = tokenRanges(cue.zh, words.map(function (w) { return w.text; }));
    if (parsed.marks.length) {
      for (let i = 0; i < words.length; i++) {
        words[i].highlight = overlapsMark(ranges[i], parsed.marks);
      }
    } else {
      preserveHighlights(words, prev);
    }
    cue.words = words;
    if (cue.en) cue.enWords = CF.splitWords(cue.en, cue.start, cue.end);
    return cue;
  };

  CF.rebuildCueWords = function (cue) {
    if (!cue) return cue;
    ensureCueShape(cue);
    if (cue.zh.indexOf("*") >= 0) return CF.applyHighlights(cue);
    const old = cue.words;
    const words = makeWords(cue.zh, cue.start, cue.end, collectHighlightBag(old));
    preserveHighlights(words, old);
    cue.words = words;
    if (cue.en) {
      const oldEn = cue.enWords;
      cue.enWords = CF.splitWords(cue.en, cue.start, cue.end);
      if (oldEn && oldEn.length) preserveHighlights(cue.enWords, oldEn);
    } else {
      cue.enWords = [];
    }
    return cue;
  };

  CF.parseTimestamp = function (str) {
    return parseTimestampInternal(str);
  };

  CF.formatSRTTime = function (t) {
    return formatTimestamp(t, ",");
  };

  CF.formatVTTTime = function (t) {
    return formatTimestamp(t, ".");
  };

  CF.parseSRT = function (text) {
    return parseBlocks(text, "srt");
  };

  CF.parseVTT = function (text) {
    return parseBlocks(text, "vtt");
  };

  CF.exportSRT = function (cues) {
    const list = sortedExportCues(cues);
    if (!list.length) return "";
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      out.push(String(i + 1));
      out.push(CF.formatSRTTime(c.start) + " --> " + CF.formatSRTTime(c.end));
      out.push(exportPayload(c));
      out.push("");
    }
    return out.join("\n");
  };

  CF.exportVTT = function (cues) {
    const list = sortedExportCues(cues);
    let out = "WEBVTT\n\n";
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      out += CF.formatVTTTime(c.start) + " --> " + CF.formatVTTTime(c.end) + "\n";
      out += exportPayload(c) + "\n\n";
    }
    return out;
  };

  CF.getCueAt = function (cues, t) {
    if (!cues || !cues.length) return null;
    t = Number(t);
    if (!isFinite(t)) return null;
    let best = null;
    let last = null;
    let lastEnd = -Infinity;
    for (let i = 0; i < cues.length; i++) {
      const c = cues[i];
      if (!c) continue;
      if (!last || c.end > lastEnd || (c.end === lastEnd && c.start >= last.start)) {
        last = c;
        lastEnd = c.end;
      }
      if (c.start <= t && t < c.end) {
        if (!best || c.start > best.start || (c.start === best.start && c.end <= best.end)) best = c;
      }
    }
    if (best) return best;
    const tail = cues[cues.length - 1];
    if (tail && t === tail.end) return tail;
    if (last && t === last.end) return last;
    return null;
  };

  CF.getWordAt = function (cue, t) {
    if (!cue || !cue.words || !cue.words.length) return null;
    t = Number(t);
    if (!isFinite(t)) return null;
    const words = cue.words;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (w.start <= t && t < w.end) return w;
    }
    const last = words[words.length - 1];
    if (t === last.end || t === cue.end) return last;
    if (t >= cue.start && t < cue.end) {
      let nearest = words[0];
      for (let i = 0; i < words.length; i++) {
        if (words[i].start <= t) nearest = words[i];
      }
      return nearest;
    }
    return null;
  };

  CF.toggleWordHighlight = function (cue, wordIndex) {
    if (!cue || !cue.words) return cue;
    const i = wordIndex | 0;
    if (i < 0 || i >= cue.words.length) return cue;
    cue.words[i].highlight = !cue.words[i].highlight;
    return cue;
  };

  CF.shiftCue = function (cue, delta, duration) {
    if (!cue) return cue;
    ensureCueShape(cue);
    delta = Number(delta) || 0;
    duration = duration == null ? (CF.state && CF.state.duration) || 0 : Number(duration);
    if (!isFinite(duration) || duration < 0) duration = 0;
    const len = Math.max(0, cue.end - cue.start);
    let start = cue.start + delta;
    let end = start + len;
    if (len >= duration && duration > 0) {
      start = 0;
      end = duration;
    } else {
      if (start < 0) {
        start = 0;
        end = len;
      }
      if (duration > 0 && end > duration) {
        end = duration;
        start = Math.max(0, duration - len);
      }
      if (start < 0) start = 0;
    }
    const realDelta = start - cue.start;
    cue.start = roundMs(start);
    cue.end = roundMs(end);
    shiftWords(cue.words, realDelta);
    shiftWords(cue.enWords, realDelta);
    clampWordsToCue(cue.words, cue.start, cue.end);
    clampWordsToCue(cue.enWords, cue.start, cue.end);
    return cue;
  };

  CF.resizeCue = function (cue, edge, time, duration) {
    if (!cue) return cue;
    ensureCueShape(cue);
    duration = duration == null ? (CF.state && CF.state.duration) || 0 : Number(duration);
    if (!isFinite(duration) || duration < 0) duration = 0;
    time = Number(time);
    if (!isFinite(time)) return cue;
    const oldStart = cue.start;
    const oldEnd = cue.end;
    const minDur = duration > 0 ? Math.min(MIN_CUE, duration) : MIN_CUE;
    let start = oldStart;
    let end = oldEnd;
    if (edge === "start") {
      const maxStart = Math.max(0, end - minDur);
      start = clamp(time, 0, maxStart);
      if (duration > 0) start = clamp(start, 0, duration);
    } else {
      const minEnd = start + minDur;
      end = time;
      if (duration > 0) end = clamp(end, minEnd, duration);
      else end = Math.max(end, minEnd);
      if (end < minEnd) end = minEnd;
    }
    if (!(end > start)) end = start + minDur;
    cue.start = roundMs(start);
    cue.end = roundMs(end);
    if (!cue.words.length && cue.zh) CF.rebuildCueWords(cue);
    else {
      scaleWords(cue.words, oldStart, oldEnd, cue.start, cue.end);
      scaleWords(cue.enWords, oldStart, oldEnd, cue.start, cue.end);
    }
    return cue;
  };

  CF.splitCueAt = function (cue, t) {
    if (!cue) return null;
    ensureCueShape(cue);
    t = Number(t);
    if (!isFinite(t)) return null;
    if (!(t > cue.start + SPLIT_PAD && t < cue.end - SPLIT_PAD)) return null;
    if (!cue.words.length && cue.zh) CF.rebuildCueWords(cue);

    const leftWords = [];
    const rightWords = [];
    const words = cue.words || [];
    for (let i = 0; i < words.length; i++) {
      const w = cloneWord(words[i]);
      const mid = (w.start + w.end) / 2;
      if (mid < t) leftWords.push(w);
      else rightWords.push(w);
    }
    if (!leftWords.length || !rightWords.length) {
      if (words.length >= 2) {
        leftWords.length = 0;
        rightWords.length = 0;
        let acc = 0;
        const total = Math.max(1, joinWordTexts(words).length);
        const target = ((t - cue.start) / Math.max(0.001, cue.end - cue.start)) * total;
        let cut = 1;
        for (let i = 0; i < words.length - 1; i++) {
          acc += Math.max(1, asText(words[i].text).length);
          cut = i + 1;
          if (acc >= target) break;
        }
        for (let i = 0; i < words.length; i++) {
          (i < cut ? leftWords : rightWords).push(cloneWord(words[i]));
        }
      } else {
        return null;
      }
    }

    clampWordsToCue(leftWords, cue.start, t);
    clampWordsToCue(rightWords, t, cue.end);
    if (leftWords.length) {
      leftWords[0].start = Math.min(leftWords[0].start, cue.start);
      leftWords[leftWords.length - 1].end = Math.max(leftWords[leftWords.length - 1].end, Math.min(t, leftWords[leftWords.length - 1].end));
      leftWords[leftWords.length - 1].end = Math.min(t, Math.max(leftWords[leftWords.length - 1].start, leftWords[leftWords.length - 1].end));
    }
    if (rightWords.length) {
      rightWords[0].start = Math.max(t, Math.min(rightWords[0].end, rightWords[0].start));
      rightWords[rightWords.length - 1].end = cue.end;
    }

    const ratio = (t - cue.start) / Math.max(0.001, cue.end - cue.start);
    const zhLeft = joinWordTexts(leftWords) || splitTextByRatio(visibleText(cue.zh), ratio, false)[0];
    const zhRight = joinWordTexts(rightWords) || splitTextByRatio(visibleText(cue.zh), ratio, false)[1];
    const enParts = splitTextByRatio(visibleText(cue.en), ratio, true);

    const left = {
      id: uid(),
      start: cue.start,
      end: roundMs(t),
      zh: zhLeft,
      en: enParts[0],
      words: leftWords,
      enWords: []
    };
    const right = {
      id: uid(),
      start: roundMs(t),
      end: cue.end,
      zh: zhRight,
      en: enParts[1],
      words: rightWords,
      enWords: []
    };
    if (!left.words.length && left.zh) left.words = CF.splitWords(left.zh, left.start, left.end);
    if (!right.words.length && right.zh) right.words = CF.splitWords(right.zh, right.start, right.end);
    if (left.en) left.enWords = CF.splitWords(left.en, left.start, left.end);
    if (right.en) right.enWords = CF.splitWords(right.en, right.start, right.end);
    if ((!left.zh && !left.en) || (!right.zh && !right.en)) return null;
    return [left, right];
  };

  CF.mergeCueWithNext = function (a, b) {
    if (!a) return b || null;
    if (!b) return a;
    ensureCueShape(a);
    ensureCueShape(b);
    const start = Math.min(a.start, b.start);
    const end = Math.max(a.end, b.end);
    const zh = joinLine(visibleText(a.zh), visibleText(b.zh), false);
    const en = joinLine(visibleText(a.en), visibleText(b.en), true);
    const words = cloneWords(a.words).concat(cloneWords(b.words));
    const cue = {
      id: a.id || uid(),
      start: start,
      end: end,
      zh: zh,
      en: en,
      words: words,
      enWords: cloneWords(a.enWords).concat(cloneWords(b.enWords))
    };
    if (!cue.words.length) CF.rebuildCueWords(cue);
    else {
      cue.words.sort(function (x, y) { return x.start - y.start; });
      clampWordsToCue(cue.words, cue.start, cue.end);
    }
    if (cue.en && (!cue.enWords || !cue.enWords.length)) {
      cue.enWords = CF.splitWords(cue.en, cue.start, cue.end);
    }
    return cue;
  };

  CF.cuesFromPlainLines = function (lines) {
    const cues = [];
    if (!lines) return cues;
    const arr = Array.isArray(lines) ? lines : String(lines).split(/\n/);
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (item == null || item === "") continue;
      if (typeof item === "string") {
        const cue = cueFromLines(i * 2, i * 2 + 2, [item]);
        if (cue) cues.push(cue);
        continue;
      }
      const start = Number(item.start);
      const end = Number(item.end);
      const zh = asText(item.zh != null ? item.zh : item.text);
      const en = asText(item.en);
      const cue = cueFromLines(
        isFinite(start) ? start : i * 2,
        isFinite(end) ? end : (isFinite(start) ? start + 2 : i * 2 + 2),
        en ? [zh, en] : [zh]
      );
      if (cue) {
        if (item.id) cue.id = item.id;
        cues.push(cue);
      }
    }
    return cues;
  };

  CF.joinCueText = function (words) {
    return joinWordTexts(words);
  };
})(typeof window !== "undefined" ? window : globalThis);
