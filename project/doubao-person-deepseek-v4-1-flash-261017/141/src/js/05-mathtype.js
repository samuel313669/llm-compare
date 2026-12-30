/* ============================================================================
 * MathAnim Studio · 05-mathtype
 * 轻量数学排版引擎：支持上标 / 下标 / 分式 / 根号 / 直立函数名 / 希腊字母，
 * 完全基于 Canvas 2D 文本排版，无任何外部字体或依赖。
 * ========================================================================== */

const MATH_SYMBOLS = Object.freeze({
  // 小写希腊字母（数学斜体）
  alpha: { text: 'α', italic: true }, beta: { text: 'β', italic: true }, gamma: { text: 'γ', italic: true },
  delta: { text: 'δ', italic: true }, epsilon: { text: 'ε', italic: true }, zeta: { text: 'ζ', italic: true },
  eta: { text: 'η', italic: true }, theta: { text: 'θ', italic: true }, lambda: { text: 'λ', italic: true },
  mu: { text: 'μ', italic: true }, nu: { text: 'ν', italic: true }, xi: { text: 'ξ', italic: true },
  pi: { text: 'π', italic: true }, rho: { text: 'ρ', italic: true }, sigma: { text: 'σ', italic: true },
  tau: { text: 'τ', italic: true }, phi: { text: 'φ', italic: true }, omega: { text: 'ω', italic: true },
  // 大写希腊字母（直立）
  Gamma: { text: 'Γ', italic: false }, Delta: { text: 'Δ', italic: false }, Theta: { text: 'Θ', italic: false },
  Lambda: { text: 'Λ', italic: false }, Pi: { text: 'Π', italic: false }, Sigma: { text: 'Σ', italic: false },
  Phi: { text: 'Φ', italic: false }, Omega: { text: 'Ω', italic: false },
  // 直立函数名 / 算子
  sin: { text: 'sin', roman: true }, cos: { text: 'cos', roman: true }, tan: { text: 'tan', roman: true },
  cot: { text: 'cot', roman: true }, sec: { text: 'sec', roman: true }, csc: { text: 'csc', roman: true },
  arcsin: { text: 'arcsin', roman: true }, arccos: { text: 'arccos', roman: true }, arctan: { text: 'arctan', roman: true },
  det: { text: 'det', roman: true }, log: { text: 'log', roman: true }, ln: { text: 'ln', roman: true },
  lim: { text: 'lim', roman: true }, max: { text: 'max', roman: true }, min: { text: 'min', roman: true },
  exp: { text: 'exp', roman: true }, gcd: { text: 'gcd', roman: true },
  // 运算符与符号
  cdot: { text: '·', op: true }, times: { text: '×', op: true }, div: { text: '÷', op: true },
  pm: { text: '±', op: true }, mp: { text: '∓', op: true }, approx: { text: '≈', op: true },
  equiv: { text: '≡', op: true }, sim: { text: '∼', op: true }, le: { text: '≤', op: true },
  leq: { text: '≤', op: true }, ge: { text: '≥', op: true }, geq: { text: '≥', op: true },
  ne: { text: '≠', op: true }, neq: { text: '≠', op: true }, lt: { text: '<', op: true }, gt: { text: '>', op: true },
  to: { text: '→', op: true }, mapsto: { text: '↦', op: true }, rightarrow: { text: '→', op: true },
  Rightarrow: { text: '⇒', op: true }, Leftarrow: { text: '⇐', op: true }, Leftrightarrow: { text: '⇔', op: true },
  infty: { text: '∞' }, sum: { text: '∑' }, prod: { text: '∏' }, int: { text: '∫' },
  partial: { text: '∂' }, nabla: { text: '∇' }, ldots: { text: '…' }, cdots: { text: '⋯' },
  prime: { text: '′' }, circ: { text: '∘' }, degree: { text: '°' }, angle: { text: '∠' },
  triangle: { text: '△' }, square: { text: '□' }, therefore: { text: '∴' }, because: { text: '∵' },
  in: { text: '∈', op: true }, forall: { text: '∀' }, exists: { text: '∃' },
  lfloor: { text: '⌊' }, rfloor: { text: '⌋' }, lceil: { text: '⌈' }, rceil: { text: '⌉' },
  mid: { text: '|', op: true }, parallel: { text: '∥', op: true }, perp: { text: '⊥', op: true }
});

const BINARY_OPS = new Set(['+', '−', '=', '≈', '≤', '≥', '≠', '<', '>', '→', '⇒', '⇐', '⇔', '×', '·', '±', '∓', '≡', '∼', '∈', '↦']);
const UNARY_PREV = new Set(['', '(', '[', '{', ',', '+', '−', '=', '≈', '<', '>', '→', '⇒', '·', '×', '±']);

const _mathParseCache = new Map();

class MathParser {
  constructor(src) {
    this.s = String(src);
    this.i = 0;
  }
  skipWs() {
    while (this.i < this.s.length && /\s/.test(this.s[this.i])) this.i++;
  }
  parse() {
    const seq = this.parseSeq();
    return { t: 'seq', items: seq };
  }
  parseSeq() {
    const items = [];
    const pushNode = (node) => {
      if (!node) return;
      if (node.t === 'space') {
        items.push(node);
        return;
      }
      const isBin = node.t === 'atom' && node.opText && BINARY_OPS.has(node.opText) && !node.unary;
      if (isBin) {
        // 判断是否处于一元位置
        let prev = '';
        for (let k = items.length - 1; k >= 0; k--) {
          const it = items[k];
          if (it.t === 'space') continue;
          if (it.t === 'atom') prev = it.opText || it.text;
          else prev = ')';
          break;
        }
        const unary = UNARY_PREV.has(prev);
        if (!unary) items.push({ t: 'space', em: 0.16 });
        items.push(node);
        if (!unary) items.push({ t: 'space', em: 0.16 });
      } else {
        items.push(node);
      }
      if (node.t === 'atom' && node.opText === ',') items.push({ t: 'space', em: 0.16 });
    };
    while (this.i < this.s.length) {
      const ch = this.s[this.i];
      if (ch === '}') break;
      if (/\s/.test(ch)) {
        this.i++;
        continue;
      }
      if (ch === '^' || ch === '_') {
        // 没有基底的孤立上下标：忽略符号后正常解析
        this.i++;
        pushNode(this.parseScriptArg());
        continue;
      }
      let node = this.parseAtom();
      if (!node) continue;
      while (this.i < this.s.length && (this.s[this.i] === '^' || this.s[this.i] === '_')) {
        const kind = this.s[this.i] === '^' ? 'sup' : 'sub';
        this.i++;
        const scr = this.parseScriptArg();
        node = { t: kind, base: node, script: scr };
      }
      pushNode(node);
    }
    return items;
  }
  parseAtom() {
    this.skipWs();
    if (this.i >= this.s.length) return null;
    const ch = this.s[this.i];
    if (ch === '{') return this.parseGroup();
    if (ch === '\\') return this.parseCommand();
    if (ch === '.' && this.s.slice(this.i, this.i + 3) === '...') {
      this.i += 3;
      return { t: 'atom', text: '…', style: 'math' };
    }
    this.i++;
    return this.makeChar(ch);
  }
  parseGroup() {
    // 指向 '{'
    this.i++;
    const items = this.parseSeq();
    if (this.s[this.i] === '}') this.i++;
    return { t: 'seq', items };
  }
  parseScriptArg() {
    this.skipWs();
    if (this.i >= this.s.length) return { t: 'seq', items: [] };
    if (this.s[this.i] === '{') return this.parseGroup();
    if (this.s[this.i] === '\\') return this.parseCommand();
    const ch = this.s[this.i++];
    return this.makeChar(ch);
  }
  parseArgNode() {
    this.skipWs();
    if (this.i >= this.s.length) return { t: 'seq', items: [] };
    if (this.s[this.i] === '{') return this.parseGroup();
    if (this.s[this.i] === '\\') return this.parseCommand();
    const ch = this.s[this.i++];
    return this.makeChar(ch);
  }
  readRawGroup() {
    this.skipWs();
    if (this.s[this.i] !== '{') {
      // 单字符参数
      if (this.i < this.s.length) return this.s[this.i++];
      return '';
    }
    this.i++;
    let depth = 1;
    let out = '';
    while (this.i < this.s.length && depth > 0) {
      const ch = this.s[this.i++];
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) break;
      }
      out += ch;
    }
    return out;
  }
  parseCommand() {
    // 指向 '\'
    this.i++;
    const next = this.s[this.i] || '';
    if (!/[a-zA-Z]/.test(next)) {
      this.i++;
      const em = next === ',' ? 0.18 : next === ';' ? 0.3 : next === ':' ? 0.2 : next === ' ' ? 0.45 : next === '!' ? -0.12 : 0.2;
      return { t: 'space', em };
    }
    let name = '';
    while (this.i < this.s.length && /[a-zA-Z]/.test(this.s[this.i])) name += this.s[this.i++];
    if (name === 'frac') {
      const a = this.parseArgNode();
      const b = this.parseArgNode();
      return { t: 'frac', num: a, den: b };
    }
    if (name === 'sqrt') {
      const a = this.parseArgNode();
      return { t: 'sqrt', body: a };
    }
    if (name === 'text') return { t: 'atom', text: this.readRawGroup(), style: 'text' };
    if (name === 'mathrm' || name === 'operatorname') return { t: 'atom', text: this.readRawGroup(), style: 'roman' };
    if (name === 'color') {
      const col = this.readRawGroup().trim();
      const body = this.parseArgNode();
      return { t: 'tint', body, color: col };
    }
    if (name === 'hat') {
      const raw = this.readRawGroup();
      const mapped = raw === 'i' ? 'î' : raw === 'j' ? 'ĵ' : raw;
      return { t: 'atom', text: mapped, style: 'roman', italic: raw !== mapped };
    }
    if (name === 'quad') return { t: 'space', em: 1.0 };
    if (name === 'qquad') return { t: 'space', em: 2.0 };
    const sym = MATH_SYMBOLS[name];
    if (sym) {
      const node = {
        t: 'atom',
        text: sym.text,
        style: sym.roman ? 'roman' : 'math',
        italic: !!sym.italic,
        opText: sym.op ? sym.text : null
      };
      return node;
    }
    return { t: 'atom', text: name, style: 'roman' };
  }
  makeChar(ch) {
    if (/[a-zA-Z]/.test(ch)) return { t: 'atom', text: ch, style: 'math', italic: true };
    if (/[0-9.]/.test(ch)) return { t: 'atom', text: ch, style: 'math' };
    if (ch === '-') return { t: 'atom', text: '−', style: 'math', opText: '−' };
    if (ch === '*') return { t: 'atom', text: '·', style: 'math', opText: '·' };
    if ('+=<>()[],|!'.includes(ch)) {
      return { t: 'atom', text: ch, style: 'math', opText: ch === ',' || ch === '!' || ch === '|' ? null : ch };
    }
    if (BINARY_OPS.has(ch)) return { t: 'atom', text: ch, style: 'math', opText: ch };
    // CJK 或其它直接输入的字符按直立文本处理
    return { t: 'atom', text: ch, style: 'text' };
  }
}

function parseMath(src) {
  if (typeof src !== 'string') return src;
  let node = _mathParseCache.get(src);
  if (!node) {
    node = new MathParser(src).parse();
    _mathParseCache.set(src, node);
  }
  return node;
}

function tintNode(node, color) {
  if (!node || typeof node !== 'object') return node;
  switch (node.t) {
    case 'atom':
      return { ...node, color };
    case 'seq':
      return { t: 'seq', items: node.items.map((it) => tintNode(it, color)) };
    case 'frac':
      return { t: 'frac', num: tintNode(node.num, color), den: tintNode(node.den, color) };
    case 'sup':
    case 'sub':
      return { t: node.t, base: tintNode(node.base, color), script: tintNode(node.script, color) };
    case 'sqrt':
      return { t: 'sqrt', body: tintNode(node.body, color), color };
    case 'tint':
      return { ...node, body: tintNode(node.body, color), color };
    case 'space':
      return node;
    default:
      return node;
  }
}

function atomFont(node, size) {
  if (node.style === 'text') {
    // 中文 / 文字说明使用无衬线体；纯英文直立也保持清晰
    return fontStr(size * 0.84, 'sans', 600, false);
  }
  if (node.style === 'roman') {
    return fontStr(size, 'math', 500, !!node.italic);
  }
  return fontStr(size, 'math', node.italic ? 600 : 500, !!node.italic);
}

window.MA = window.MA || {};
window.MA.math = { parse: parseMath, layout: mathLayout, width: mathWidth, draw: drawMath, drawParts: drawMathParts };

const _mathLayoutCache = new Map();

function mathLayoutInternal(node, size, inheritColor) {
  switch (node.t) {
    case 'space':
      return { w: node.em * size, asc: 0, desc: 0, ops: [] };
    case 'tint':
      return mathLayoutInternal(node.body, size, node.color || inheritColor);
    case 'atom': {
      const font = atomFont(node, size);
      const m = getMeasureCtx();
      m.font = font;
      const w = m.measureText(node.text).width;
      const isText = node.style === 'text';
      const asc = isText ? size * 0.8 : size * 0.76;
      const desc = isText ? size * 0.22 : size * 0.2;
      return {
        w,
        asc,
        desc,
        ops: [{ k: 'text', text: node.text, x: 0, y: 0, size, font, color: node.color || inheritColor || null }]
      };
    }
    case 'seq': {
      let x = 0;
      let asc = 0;
      let desc = 0;
      let hasInk = false;
      const ops = [];
      for (const item of node.items) {
        const L = mathLayoutInternal(item, size, inheritColor);
        if (item.t === 'space') {
          x += L.w;
          continue;
        }
        if (L.ops.length > 0) hasInk = true;
        // 相邻直立函数名与变量之间留一点细缝
        for (const op of L.ops) {
          if (op.k === 'text') ops.push({ ...op, x: op.x + x });
          else if (op.k === 'line') ops.push({ ...op, x1: op.x1 + x, x2: op.x2 + x });
          else if (op.k === 'poly') ops.push({ ...op, pts: op.pts.map((p) => ({ x: p.x + x, y: p.y })) });
        }
        asc = Math.max(asc, L.asc);
        desc = Math.max(desc, L.desc);
        x += L.w;
      }
      if (!hasInk) return { w: 0, asc: 0, desc: 0, ops: [] };
      return { w: x, asc, desc, ops };
    }
    case 'frac': {
      const inner = size * 0.86;
      const numL = mathLayoutInternal(node.num, inner, inheritColor);
      const denL = mathLayoutInternal(node.den, inner, inheritColor);
      const barT = Math.max(1.5, size * 0.055);
      const axisY = -size * 0.3;
      const gap = size * 0.1;
      const w = Math.max(numL.w, denL.w) + size * 0.26;
      const numBase = axisY - barT / 2 - gap - numL.desc;
      const denBase = axisY + barT / 2 + gap + denL.asc;
      const ops = [];
      const numX = (w - numL.w) / 2;
      for (const op of numL.ops) {
        if (op.k === 'text') ops.push({ ...op, x: op.x + numX, y: op.y + numBase });
        else if (op.k === 'line') ops.push({ ...op, x1: op.x1 + numX, x2: op.x2 + numX, y1: op.y1 + numBase, y2: op.y2 + numBase });
        else if (op.k === 'poly') ops.push({ ...op, pts: op.pts.map((p) => ({ x: p.x + numX, y: p.y + numBase })) });
      }
      ops.push({ k: 'line', x1: size * 0.05, y1: axisY, x2: w - size * 0.05, y2: axisY, width: barT, color: inheritColor || null });
      const denX = (w - denL.w) / 2;
      for (const op of denL.ops) {
        if (op.k === 'text') ops.push({ ...op, x: op.x + denX, y: op.y + denBase });
        else if (op.k === 'line') ops.push({ ...op, x1: op.x1 + denX, x2: op.x2 + denX, y1: op.y1 + denBase, y2: op.y2 + denBase });
        else if (op.k === 'poly') ops.push({ ...op, pts: op.pts.map((p) => ({ x: p.x + denX, y: p.y + denBase })) });
      }
      return { w, asc: -(numBase - numL.asc), desc: denBase + denL.desc, ops };
    }
    case 'sup': {
      const baseL = mathLayoutInternal(node.base, size, inheritColor);
      const supSize = size * 0.62;
      const supL = mathLayoutInternal(node.script, supSize, inheritColor);
      const dy = -Math.max(size * 0.42, baseL.asc * 0.52);
      const dx = baseL.w + size * 0.02;
      const ops = baseL.ops.slice();
      for (const op of supL.ops) {
        if (op.k === 'text') ops.push({ ...op, x: op.x + dx, y: op.y + dy });
        else if (op.k === 'line') ops.push({ ...op, x1: op.x1 + dx, x2: op.x2 + dx, y1: op.y1 + dy, y2: op.y2 + dy });
        else if (op.k === 'poly') ops.push({ ...op, pts: op.pts.map((p) => ({ x: p.x + dx, y: p.y + dy })) });
      }
      return {
        w: dx + supL.w,
        asc: Math.max(baseL.asc, -dy + supL.asc),
        desc: baseL.desc,
        ops
      };
    }
    case 'sub': {
      const baseL = mathLayoutInternal(node.base, size, inheritColor);
      const subSize = size * 0.62;
      const subL = mathLayoutInternal(node.script, subSize, inheritColor);
      const dy = size * 0.2;
      const dx = baseL.w - size * 0.04;
      const ops = baseL.ops.slice();
      for (const op of subL.ops) {
        if (op.k === 'text') ops.push({ ...op, x: op.x + dx, y: op.y + dy });
        else if (op.k === 'line') ops.push({ ...op, x1: op.x1 + dx, x2: op.x2 + dx, y1: op.y1 + dy, y2: op.y2 + dy });
        else if (op.k === 'poly') ops.push({ ...op, pts: op.pts.map((p) => ({ x: p.x + dx, y: p.y + dy })) });
      }
      return {
        w: Math.max(baseL.w, dx + subL.w),
        asc: baseL.asc,
        desc: Math.max(baseL.desc, dy + subL.desc),
        ops
      };
    }
    case 'sqrt': {
      const bodyL = mathLayoutInternal(node.body, size, inheritColor);
      const bodyX = size * 0.6;
      const topY = -(bodyL.asc + size * 0.12);
      const ops = [];
      const rad = [
        { x: size * 0.02, y: -size * 0.26 },
        { x: size * 0.15, y: -size * 0.4 },
        { x: size * 0.3, y: size * 0.18 },
        { x: bodyX - size * 0.04, y: topY },
        { x: bodyX + bodyL.w + size * 0.08, y: topY }
      ];
      ops.push({ k: 'poly', pts: rad, width: Math.max(1.6, size * 0.06), color: node.color || inheritColor || null });
      for (const op of bodyL.ops) {
        if (op.k === 'text') ops.push({ ...op, x: op.x + bodyX, y: op.y });
        else if (op.k === 'line') ops.push({ ...op, x1: op.x1 + bodyX, x2: op.x2 + bodyX, y1: op.y1, y2: op.y2 });
        else if (op.k === 'poly') ops.push({ ...op, pts: op.pts.map((p) => ({ x: p.x + bodyX, y: p.y })) });
      }
      return {
        w: bodyX + bodyL.w + size * 0.1,
        asc: Math.max(-topY, size * 0.4),
        desc: Math.max(bodyL.desc, size * 0.2),
        ops
      };
    }
    default:
      return { w: 0, asc: 0, desc: 0, ops: [] };
  }
}

function mathLayout(srcOrNode, size) {
  if (typeof srcOrNode === 'string') {
    const key = size.toFixed(2) + '|' + srcOrNode;
    let L = _mathLayoutCache.get(key);
    if (!L) {
      L = mathLayoutInternal(parseMath(srcOrNode), size, null);
      _mathLayoutCache.set(key, L);
    }
    return L;
  }
  return mathLayoutInternal(srcOrNode, size, null);
}

function mathWidth(srcOrNode, size) {
  return mathLayout(srcOrNode, size).w;
}

/**
 * 绘制数学公式（支持逐字符 / 逐符号 Reveal）
 * @param {CanvasRenderingContext2D} ctx
 * @param {string|object} srcOrNode
 * @param {number} x 对齐锚点 x
 * @param {number} y 基线 y
 * @param {object} opts { size, color, align:'left'|'center'|'right', reveal, alpha, glow, stagger, rise }
 */
function drawMath(ctx, srcOrNode, x, y, opts = {}) {
  const node = typeof srcOrNode === 'string' ? parseMath(srcOrNode) : srcOrNode;
  const size = opts.size || 32;
  const L = typeof srcOrNode === 'string' ? mathLayout(srcOrNode, size) : mathLayoutInternal(node, size, null);
  const reveal = opts.reveal === undefined ? 1 : clamp01(opts.reveal);
  const alpha = opts.alpha === undefined ? 1 : clamp01(opts.alpha);
  const align = opts.align || 'left';
  let x0 = x;
  if (align === 'center') x0 = x - L.w / 2;
  else if (align === 'right') x0 = x - L.w;
  if (alpha <= 0 || reveal <= 0 || L.ops.length === 0) return L;
  const total = L.ops.length;
  const spread = opts.stagger === undefined ? 0.58 : opts.stagger;
  const baseColor = opts.color || COLORS.white;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (let i = 0; i < total; i++) {
    const op = L.ops[i];
    let a = 1;
    if (reveal < 1) a = staggerAlpha(reveal, i, total, spread);
    const aFinal = a * alpha;
    if (aFinal <= 0.004) continue;
    const rise = reveal < 1 ? (1 - a) * size * 0.2 : 0;
    const color = op.color || baseColor;
    ctx.globalAlpha = aFinal;
    if (op.k === 'text') {
      ctx.font = op.font;
      ctx.shadowBlur = opts.glow ? opts.glow : 0;
      ctx.shadowColor = color;
      ctx.fillStyle = color;
      ctx.fillText(op.text, x0 + op.x, y + op.y + rise);
    } else if (op.k === 'line') {
      ctx.strokeStyle = color;
      ctx.lineWidth = op.width;
      ctx.lineCap = 'round';
      ctx.shadowBlur = opts.glow ? opts.glow * 0.5 : 0;
      ctx.shadowColor = color;
      ctx.beginPath();
      ctx.moveTo(x0 + op.x1, y + op.y1 + rise * 0.3);
      ctx.lineTo(x0 + op.x2, y + op.y2 + rise * 0.3);
      ctx.stroke();
    } else if (op.k === 'poly') {
      ctx.strokeStyle = color;
      ctx.lineWidth = op.width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.shadowBlur = opts.glow ? opts.glow * 0.5 : 0;
      ctx.shadowColor = color;
      ctx.beginPath();
      op.pts.forEach((p, j) => {
        const py = y + p.y + rise * 0.3;
        if (j === 0) ctx.moveTo(x0 + p.x, py);
        else ctx.lineTo(x0 + p.x, py);
      });
      ctx.stroke();
    }
  }
  ctx.restore();
  return L;
}

/**
 * 绘制由多段公式拼成的行内公式，每段可独立着色 / 淡入 / 位移
 * parts: [{ src, color, alpha, reveal, dy, size }]
 */
function drawMathParts(ctx, parts, anchorX, baselineY, opts = {}) {
  const size = opts.size || 32;
  const layouts = parts.map((p) => {
    const s = p.size || size;
    return typeof p.src === 'string' ? mathLayout(p.src, s) : mathLayoutInternal(p.src, s, null);
  });
  let total = 0;
  parts.forEach((p, i) => {
    total += layouts[i].w + (p.gap || 0) + (i > 0 && p.preGap !== undefined ? p.preGap : 0);
  });
  const align = opts.align || 'center';
  let cur = align === 'center' ? anchorX - total / 2 : align === 'right' ? anchorX - total : anchorX;
  ctx.save();
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    cur += p.preGap || 0;
    const s = p.size || size;
    const alpha = (p.alpha === undefined ? 1 : p.alpha) * (opts.alpha === undefined ? 1 : opts.alpha);
    const reveal = p.reveal === undefined ? 1 : p.reveal;
    drawMath(ctx, p.src, cur, baselineY + (p.dy || 0), {
      size: s,
      color: p.color || opts.color || COLORS.white,
      align: 'left',
      reveal,
      alpha,
      glow: p.glow !== undefined ? p.glow : opts.glow,
      rise: opts.rise
    });
    cur += layouts[i].w + (p.gap || 0);
  }
  ctx.restore();
  return total;
}