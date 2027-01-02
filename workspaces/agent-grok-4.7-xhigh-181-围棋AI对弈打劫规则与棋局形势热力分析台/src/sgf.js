/* ZenGo SGF FF[4] codec and variation game tree */
(function (root) {
  'use strict';

  const BLACK = 1;
  const WHITE = 2;
  const DEFAULT_SIZE = 19;
  const ROOT_PROP_ORDER = [
    'GM', 'FF', 'CA', 'AP', 'SZ', 'KM', 'HA', 'PB', 'PW', 'BR', 'WR',
    'DT', 'RE', 'RU', 'TM', 'N', 'C', 'AB', 'AW', 'AE', 'PL',
    'B', 'W', 'LB', 'TR', 'CR', 'SQ', 'MA', 'SL', 'DD', 'VW'
  ];
  const POINT_LIST_PROPS = {
    AB: 1, AW: 1, AE: 1, TR: 1, CR: 1, SQ: 1, MA: 1, SL: 1, DD: 1, VW: 1
  };

  let nextNodeId = 1;

  function allocId() {
    return nextNodeId++;
  }

  function isWs(ch) {
    return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v';
  }

  function isLetter(ch) {
    return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z');
  }

  function cloneProps(props) {
    const out = {};
    if (!props) return out;
    const keys = Object.keys(props);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const v = props[k];
      out[k] = Array.isArray(v) ? v.slice() : [String(v)];
    }
    return out;
  }

  function firstProp(props, key) {
    if (!props || !props[key] || !props[key].length) return '';
    return props[key][0] == null ? '' : String(props[key][0]);
  }

  function parseBoardSize(szText) {
    if (szText == null || szText === '') return DEFAULT_SIZE;
    const m = String(szText).match(/(\d+)/);
    const n = m ? parseInt(m[1], 10) : DEFAULT_SIZE;
    if (!n || n < 1) return DEFAULT_SIZE;
    return n;
  }

  function nodeSize(node, fallback) {
    let cur = node;
    while (cur) {
      if (cur.props && cur.props.SZ && cur.props.SZ.length) {
        return parseBoardSize(cur.props.SZ[0]);
      }
      cur = cur.parent;
    }
    return fallback == null ? DEFAULT_SIZE : fallback;
  }

  function posToSgf(pos, size) {
    if (pos == null || pos < 0) return '';
    const sz = size || DEFAULT_SIZE;
    const x = pos % sz;
    const y = (pos / sz) | 0;
    if (x < 0 || y < 0 || x >= sz || y >= sz) return '';
    return String.fromCharCode(97 + x) + String.fromCharCode(97 + y);
  }

  function sgfToPos(s, size) {
    const sz = size || DEFAULT_SIZE;
    if (s == null) return -1;
    const t = String(s).trim().toLowerCase();
    if (!t) return -1;
    if (t === 'tt' && sz <= 19) return -1;
    if (t.length < 2) return -1;
    const x = t.charCodeAt(0) - 97;
    const y = t.charCodeAt(1) - 97;
    if (x < 0 || y < 0 || x >= sz || y >= sz) return -1;
    return y * sz + x;
  }

  function isPassCoord(s, size) {
    if (s == null) return true;
    const t = String(s).trim().toLowerCase();
    if (!t) return true;
    if (t === 'tt' && (size || DEFAULT_SIZE) <= 19) return true;
    return false;
  }

  function escapeValue(value) {
    const s = value == null ? '' : String(value);
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '\\') out += '\\\\';
      else if (ch === ']') out += '\\]';
      else out += ch;
    }
    return out;
  }

  function tagsFromComment(comment) {
    const tags = [];
    if (!comment) return tags;
    if (/打劫|劫争|劫禁|劫材|\bko\b/i.test(comment)) tags.push('ko');
    if (/提子|提掉|提走|吃子|capture/i.test(comment)) tags.push('capture');
    return tags;
  }

  function uniqueTags(list) {
    const seen = Object.create(null);
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (!t || seen[t]) continue;
      seen[t] = 1;
      out.push(t);
    }
    return out;
  }

  function tagsFromExtra(extra, comment) {
    const tags = [];
    if (extra) {
      if (Array.isArray(extra.tags)) {
        for (let i = 0; i < extra.tags.length; i++) tags.push(String(extra.tags[i]));
      }
      if (extra.ko === true || (typeof extra.ko === 'number' && extra.ko >= 0) || extra.ko === 'ko') {
        tags.push('ko');
      }
      const cap = extra.captured;
      if (cap === true || (typeof cap === 'number' && cap > 0) || (Array.isArray(cap) && cap.length > 0)) {
        tags.push('capture');
      }
    }
    const fromComment = tagsFromComment(comment);
    for (let i = 0; i < fromComment.length; i++) tags.push(fromComment[i]);
    return uniqueTags(tags);
  }

  function makeNode(parent) {
    return {
      id: allocId(),
      props: {},
      parent: parent || null,
      children: [],
      move: null,
      comment: '',
      tags: []
    };
  }

  function expandCompressedPoints(values) {
    const out = [];
    if (!values) return out;
    for (let i = 0; i < values.length; i++) {
      const raw = values[i] == null ? '' : String(values[i]);
      if (raw.length === 5 && raw.charAt(2) === ':') {
        const x1 = raw.charCodeAt(0);
        const y1 = raw.charCodeAt(1);
        const x2 = raw.charCodeAt(3);
        const y2 = raw.charCodeAt(4);
        const xa = Math.min(x1, x2);
        const xb = Math.max(x1, x2);
        const ya = Math.min(y1, y2);
        const yb = Math.max(y1, y2);
        for (let y = ya; y <= yb; y++) {
          for (let x = xa; x <= xb; x++) {
            out.push(String.fromCharCode(x) + String.fromCharCode(y));
          }
        }
      } else {
        out.push(raw);
      }
    }
    return out;
  }

  function decodeMove(props, size) {
    let color = 0;
    let raw = null;
    if (props.B && props.B.length) {
      color = BLACK;
      raw = props.B[0];
    } else if (props.W && props.W.length) {
      color = WHITE;
      raw = props.W[0];
    } else {
      return null;
    }
    const pass = isPassCoord(raw, size);
    const pos = pass ? -1 : sgfToPos(raw, size);
    return {
      color: color,
      pos: pos,
      pass: pass || pos < 0
    };
  }

  function annotateNode(node, inheritedSize) {
    const size = node.props.SZ && node.props.SZ.length
      ? parseBoardSize(node.props.SZ[0])
      : inheritedSize;
    if (POINT_LIST_PROPS) {
      const keys = Object.keys(POINT_LIST_PROPS);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (node.props[k]) node.props[k] = expandCompressedPoints(node.props[k]);
      }
    }
    node.comment = node.props.C && node.props.C.length ? node.props.C.join('\n') : '';
    node.move = decodeMove(node.props, size);
    node.tags = tagsFromExtra(null, node.comment);
    if (node.props.N && node.props.N.length && /打劫|劫争|\bko\b/i.test(node.props.N[0])) {
      node.tags = uniqueTags(node.tags.concat(['ko']));
    }
    for (let i = 0; i < node.children.length; i++) {
      annotateNode(node.children[i], size);
    }
    return size;
  }

  function Parser(text) {
    this.src = String(text == null ? '' : text);
    if (this.src.charCodeAt(0) === 0xfeff) this.src = this.src.slice(1);
    this.i = 0;
    this.n = this.src.length;
  }

  Parser.prototype.peek = function () {
    return this.i < this.n ? this.src.charAt(this.i) : '';
  };

  Parser.prototype.skipWs = function () {
    while (this.i < this.n && isWs(this.src.charAt(this.i))) this.i++;
  };

  Parser.prototype.readIdent = function () {
    this.skipWs();
    let id = '';
    while (this.i < this.n && isLetter(this.src.charAt(this.i))) {
      id += this.src.charAt(this.i++);
    }
    return id.toUpperCase();
  };

  Parser.prototype.readValue = function () {
    this.skipWs();
    if (this.peek() !== '[') return null;
    this.i++;
    let val = '';
    while (this.i < this.n) {
      const ch = this.src.charAt(this.i++);
      if (ch === '\\') {
        if (this.i >= this.n) break;
        const nxt = this.src.charAt(this.i++);
        if (nxt === '\r') {
          if (this.peek() === '\n') this.i++;
          continue;
        }
        if (nxt === '\n') continue;
        val += nxt;
        continue;
      }
      if (ch === ']') return val;
      if (ch === '\r') {
        if (this.peek() === '\n') this.i++;
        val += '\n';
        continue;
      }
      val += ch;
    }
    throw new Error('SGF 属性值缺少结束括号 ]');
  };

  Parser.prototype.readNode = function (parent) {
    this.skipWs();
    if (this.peek() !== ';') return null;
    this.i++;
    const node = makeNode(parent);
    while (this.i < this.n) {
      this.skipWs();
      const ch = this.peek();
      if (!ch || ch === ';' || ch === '(' || ch === ')') break;
      const ident = this.readIdent();
      if (!ident) {
        this.i++;
        continue;
      }
      const vals = [];
      while (true) {
        this.skipWs();
        if (this.peek() !== '[') break;
        vals.push(this.readValue());
      }
      if (!vals.length) continue;
      if (!node.props[ident]) node.props[ident] = vals;
      else node.props[ident] = node.props[ident].concat(vals);
    }
    return node;
  };

  Parser.prototype.parseGameTree = function (attachParent) {
    this.skipWs();
    if (this.peek() !== '(') throw new Error('SGF 游戏树缺少起始括号 (');
    this.i++;
    let head = null;
    let cur = null;
    this.skipWs();
    while (this.peek() === ';') {
      const node = this.readNode(cur);
      if (!head) {
        head = node;
        if (attachParent) {
          head.parent = attachParent;
        }
      } else {
        cur.children.push(node);
      }
      cur = node;
      this.skipWs();
    }
    if (!head) throw new Error('SGF 游戏树缺少节点');
    this.skipWs();
    while (this.peek() === '(') {
      const branch = this.parseGameTree(cur);
      cur.children.push(branch);
      this.skipWs();
    }
    this.skipWs();
    if (this.peek() !== ')') throw new Error('SGF 游戏树缺少结束括号 )');
    this.i++;
    return head;
  };

  function parse(text) {
    const parser = new Parser(text);
    parser.skipWs();
    while (parser.i < parser.n && parser.peek() !== '(' && parser.peek() !== ';') parser.i++;
    let rootNode;
    if (parser.peek() === '(') {
      rootNode = parser.parseGameTree(null);
    } else if (parser.peek() === ';') {
      let head = null;
      let cur = null;
      parser.skipWs();
      while (parser.peek() === ';') {
        const node = parser.readNode(cur);
        if (!head) head = node;
        else cur.children.push(node);
        cur = node;
        parser.skipWs();
      }
      if (!head) throw new Error('无法解析 SGF');
      while (parser.peek() === '(') {
        const branch = parser.parseGameTree(cur);
        cur.children.push(branch);
        parser.skipWs();
      }
      rootNode = head;
    } else {
      throw new Error('未检测到有效的 SGF 结构');
    }
    rootNode.parent = null;
    annotateNode(rootNode, parseBoardSize(firstProp(rootNode.props, 'SZ')));
    return rootNode;
  }

  function orderedPropKeys(props) {
    const keys = Object.keys(props || {});
    const rank = Object.create(null);
    for (let i = 0; i < ROOT_PROP_ORDER.length; i++) rank[ROOT_PROP_ORDER[i]] = i;
    keys.sort(function (a, b) {
      const ra = rank[a] == null ? 1000 : rank[a];
      const rb = rank[b] == null ? 1000 : rank[b];
      if (ra !== rb) return ra - rb;
      return a < b ? -1 : a > b ? 1 : 0;
    });
    return keys;
  }

  function syncNodeForSerialize(node, size) {
    if (!node.props) node.props = {};
    if (node.comment && (!node.props.C || node.props.C[0] !== node.comment)) {
      node.props.C = [String(node.comment)];
    }
    if (node.move && (node.move.color === BLACK || node.move.color === WHITE)) {
      const key = node.move.color === WHITE ? 'W' : 'B';
      const other = key === 'W' ? 'B' : 'W';
      if (node.props[other]) delete node.props[other];
      const coord = node.move.pass || node.move.pos < 0 ? '' : posToSgf(node.move.pos, size);
      node.props[key] = [coord];
    }
  }

  function serializeNode(node, size) {
    syncNodeForSerialize(node, size);
    let out = ';';
    const keys = orderedPropKeys(node.props);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      const vals = node.props[key];
      if (!vals || !vals.length) continue;
      out += key;
      for (let j = 0; j < vals.length; j++) {
        out += '[' + escapeValue(vals[j]) + ']';
      }
    }
    return out;
  }

  function serializeSequence(node, size) {
    let cur = node;
    let out = '';
    let curSize = size;
    while (cur) {
      if (cur.props && cur.props.SZ && cur.props.SZ.length) {
        curSize = parseBoardSize(cur.props.SZ[0]);
      }
      out += serializeNode(cur, curSize);
      if (!cur.children || cur.children.length === 0) break;
      if (cur.children.length === 1) {
        cur = cur.children[0];
        continue;
      }
      for (let i = 0; i < cur.children.length; i++) {
        out += '(' + serializeSequence(cur.children[i], curSize) + ')';
      }
      break;
    }
    return out;
  }

  function serialize(rootNode) {
    if (!rootNode) return '(;)';
    const size = nodeSize(rootNode, DEFAULT_SIZE);
    return '(' + serializeSequence(rootNode, size) + ')';
  }

  function createRoot(size, komi) {
    const sz = parseBoardSize(size == null ? DEFAULT_SIZE : size);
    const km = komi == null || komi === '' ? 7.5 : komi;
    const node = makeNode(null);
    node.props = {
      GM: ['1'],
      FF: ['4'],
      CA: ['UTF-8'],
      SZ: [String(sz)],
      KM: [String(km)]
    };
    node.move = null;
    node.comment = '';
    node.tags = [];
    return node;
  }

  function appendMove(parent, color, pos, size, extra) {
    if (!parent) throw new Error('appendMove 需要有效的父节点');
    extra = extra || {};
    const sz = size || nodeSize(parent, DEFAULT_SIZE);
    const child = makeNode(parent);
    const col = color === WHITE || color === 'W' || color === 'w' ? WHITE : BLACK;
    const pass = pos == null || pos < 0;
    const key = col === WHITE ? 'W' : 'B';
    child.props[key] = [pass ? '' : posToSgf(pos, sz)];
    child.move = {
      color: col,
      pos: pass ? -1 : pos,
      pass: pass
    };
    if (extra.comment != null && extra.comment !== '') {
      child.comment = String(extra.comment);
      child.props.C = [child.comment];
    }
    if (extra.name != null && extra.name !== '') {
      child.props.N = [String(extra.name)];
    }
    child.tags = tagsFromExtra(extra, child.comment);
    parent.children.push(child);
    return child;
  }

  function walkMainline(rootNode) {
    const out = [];
    if (!rootNode) return out;
    let cur = rootNode.children && rootNode.children.length ? rootNode.children[0] : null;
    while (cur) {
      out.push(cur);
      cur = cur.children && cur.children.length ? cur.children[0] : null;
    }
    return out;
  }

  function countNodes(rootNode) {
    if (!rootNode) return 0;
    let n = 0;
    const stack = [rootNode];
    while (stack.length) {
      const node = stack.pop();
      n++;
      const ch = node.children || [];
      for (let i = ch.length - 1; i >= 0; i--) stack.push(ch[i]);
    }
    return n;
  }

  function cloneTree(rootNode) {
    if (!rootNode) return null;
    function cloneInto(src, parent) {
      const dst = makeNode(parent);
      dst.props = cloneProps(src.props);
      dst.comment = src.comment == null ? '' : String(src.comment);
      dst.tags = Array.isArray(src.tags) ? src.tags.slice() : [];
      dst.move = src.move
        ? { color: src.move.color, pos: src.move.pos, pass: !!src.move.pass }
        : null;
      const ch = src.children || [];
      for (let i = 0; i < ch.length; i++) {
        dst.children.push(cloneInto(ch[i], dst));
      }
      return dst;
    }
    return cloneInto(rootNode, null);
  }

  const PRESETS = {
    ko9: '(;GM[1]FF[4]CA[UTF-8]SZ[9]KM[7.5]PB[黑方]PW[白方]DT[2026-12-28]C[九路打劫教学局：双方先占角部，再于中腹缠斗。黑方 F5 提子后形成打劫，白方须先寻劫材。]' +
      ';B[cg]C[黑占左下，取角部实地。]' +
      ';W[gc]C[白占右上，对角呼应。]' +
      ';B[gg]C[黑再占右下。]' +
      ';W[cc]C[白占左上，四角分开。]' +
      ';B[de]C[黑转入中腹。]' +
      ';W[ee]C[白立即分投中心。]' +
      ';B[ed]C[黑从上方靠住白子。]' +
      ';W[fd]C[白向右长出。]' +
      ';B[ef]C[黑从下方继续紧贴。]' +
      ';W[ff]C[白再长，保持联络。]' +
      ';B[ce]C[黑左边扳住，压缩白棋出路。]' +
      ';W[ge]C[白补强右侧，中腹白子只剩 F5 一口气。]' +
      ';B[fe]C[黑 F5 提掉白 E5，形成打劫。白方不可立即回提，必须先找劫材。]' +
      ';W[cd]C[白 C6 寻劫，左边生出劫材。]' +
      ';B[bd]C[黑应左边劫材。]' +
      ';W[ee]C[白回提 F5，打劫继续，黑方同样需要劫材。]' +
      ';B[gd]C[黑 G6 寻劫，右翼靠住白子。]' +
      ';W[he]C[白 H5 长出，解消局部被靠。]' +
      ';B[hd]C[黑 H6 挡住，九路打劫教学告一段落。])',

    midgame13: '(;GM[1]FF[4]CA[UTF-8]SZ[13]KM[7.5]PB[黑方]PW[白方]DT[2026-12-28]C[十三路中盘厚势攻防：四角分开后进入中腹接触战，右上与下腹实地对峙，局部出现提子与叫吃。]' +
      ';B[jd]C[黑右上星位开局。]' +
      ';W[dj]C[白左下星位对峙。]' +
      ';B[jj]C[黑右下星位扩张。]' +
      ';W[dd]C[白左上星位，形成平衡四角。]' +
      ';B[gd]C[黑上边逼近，营造上翼厚势。]' +
      ';W[gj]C[白下边打入。]' +
      ';B[jg]C[黑右边拆边。]' +
      ';W[dg]C[白左边展开。]' +
      ';B[fc]C[黑上边压迫左上白角。]' +
      ';W[ee]C[白跳出中腹。]' +
      ';B[gf]C[黑镇头，中腹接触战开始。]' +
      ';W[ff]C[白顶住，不让黑封锁。]' +
      ';B[fe]C[黑长起压制白子。]' +
      ';W[gg]C[白冲出切断。]' +
      ';B[hg]C[黑虎住补强右侧。]' +
      ';W[hf]C[白长气反击。]' +
      ';B[he]C[黑立下紧气。]' +
      ';W[if]C[白扳出试图缠绕。]' +
      ';B[ig]C[黑长气对攻。]' +
      ';W[hh]C[白拐下整形。]' +
      ';B[gh]C[黑贴住不退。]' +
      ';W[gi]C[白退下守空。]' +
      ';B[ii]C[黑跳下守右下。]' +
      ';W[hj]C[白下边连片。]' +
      ';B[ij]C[黑挡住底线。]' +
      ';W[fg]C[白补强左中腹。]' +
      ';B[eg]C[黑尖顶切断白棋联络。]' +
      ';W[ef]C[白强行粘上。]' +
      ';B[cf]C[黑点入左上侧。]' +
      ';W[cg]C[白阻渡。]' +
      ';B[df]C[黑强硬反击，对杀焦点出现。]' +
      ';W[ie]C[白贴入右上气口反打。]' +
      ';B[jf]C[黑连回并紧气。]' +
      ';W[eh]C[白提子反击中腹黑棋。]' +
      ';B[ke]C[黑右侧巩固厚势。]' +
      ';W[hd]C[白上方扳出，形成双线作战。]' +
      ';B[id]C[黑粘稳右上，中盘胶着，局部叫吃未解。])',

    fuseki19: '(;GM[1]FF[4]CA[UTF-8]SZ[19]KM[7.5]PB[黑方]PW[白方]DT[2026-12-28]C[十九路经典布局序盘：星与小目交错，双方挂角守角，序盘骨格完整。]' +
      ';B[pd]C[黑占右上星位。]' +
      ';W[dd]C[白占左上小目方向的星侧要点。]' +
      ';B[pp]C[黑占右下星位。]' +
      ';W[dp]C[白占左下星位，四角分开。]' +
      ';B[cn]C[黑挂左下。]' +
      ';W[pf]C[白挂右上，分取大场。]' +
      ';B[nc]C[黑右上小飞守角。]' +
      ';W[cp]C[白左下小飞应。]' +
      ';B[eq]C[黑左下拆边。]' +
      ';W[qn]C[白右下挂角。]' +
      ';B[pn]C[黑尖出反击。]' +
      ';W[qo]C[白长出。]' +
      ';B[qm]C[黑继续压住。]' +
      ';W[cl]C[白左边拆边。]' +
      ';B[dq]C[黑左下飞守。]' +
      ';W[cq]C[白三三托角转换。]' +
      ';B[fc]C[黑左上大飞守角。]' +
      ';W[ci]C[白左边再拆。]' +
      ';B[qi]C[黑右边开拆。]' +
      ';W[nq]C[白下边大场，序盘告一段落。])'
  };

  const api = {
    parse: parse,
    serialize: serialize,
    createRoot: createRoot,
    appendMove: appendMove,
    posToSgf: posToSgf,
    sgfToPos: sgfToPos,
    walkMainline: walkMainline,
    countNodes: countNodes,
    cloneTree: cloneTree,
    PRESETS: PRESETS
  };

  if (typeof window !== 'undefined') window.ZenGoSGF = api;
  if (typeof globalThis !== 'undefined') globalThis.ZenGoSGF = api;
  if (root && root !== window && root !== globalThis) root.ZenGoSGF = api;
})(typeof window !== 'undefined' ? window : globalThis);
