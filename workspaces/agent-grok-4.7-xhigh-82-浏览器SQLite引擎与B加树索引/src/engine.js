/* MiniSQLite engine: lexer, recursive-descent parser, executor, B+ tree indexes. */
(function (root) {
  "use strict";

  const KEYWORDS = new Set([
    "SELECT", "FROM", "WHERE", "INSERT", "INTO", "VALUES", "UPDATE", "SET",
    "DELETE", "CREATE", "TABLE", "INDEX", "DROP", "SHOW", "TABLES", "INNER",
    "LEFT", "JOIN", "ON", "AS", "AND", "OR", "NOT", "LIKE", "IN", "BETWEEN",
    "GROUP", "BY", "HAVING", "ORDER", "ASC", "DESC", "LIMIT", "NULL", "IS",
    "COUNT", "SUM", "AVG", "MIN", "MAX", "INTEGER", "INT", "REAL", "FLOAT",
    "TEXT", "VARCHAR", "PRIMARY", "KEY", "TRUE", "FALSE"
  ]);

  class SqlError extends Error {
    constructor(message, line, col) {
      super("第 " + line + " 行，第 " + col + " 列：" + message);
      this.name = "SqlError";
      this.line = line;
      this.col = col;
    }
  }

  class Lexer {
    constructor(src) {
      this.src = String(src || "");
      this.i = 0;
      this.line = 1;
      this.col = 1;
    }
    peek(n) {
      return this.src[this.i + (n || 0)] || "";
    }
    eof() {
      return this.i >= this.src.length;
    }
    advance() {
      const c = this.src[this.i++];
      if (c === "\n") {
        this.line += 1;
        this.col = 1;
      } else {
        this.col += 1;
      }
      return c;
    }
    skip() {
      while (!this.eof()) {
        const c = this.peek();
        if (c === " " || c === "\t" || c === "\r" || c === "\n") {
          this.advance();
          continue;
        }
        if (c === "-" && this.peek(1) === "-") {
          while (!this.eof() && this.peek() !== "\n") this.advance();
          continue;
        }
        if (c === "/" && this.peek(1) === "*") {
          this.advance();
          this.advance();
          while (!this.eof() && !(this.peek() === "*" && this.peek(1) === "/")) this.advance();
          if (!this.eof()) {
            this.advance();
            this.advance();
          }
          continue;
        }
        break;
      }
    }
    next() {
      this.skip();
      const line = this.line;
      const col = this.col;
      if (this.eof()) return { type: "EOF", value: "", line, col };
      const c = this.peek();
      if (c === "'" || c === '"') return this.readString(c, line, col);
      if (this.isDigit(c) || (c === "." && this.isDigit(this.peek(1)))) return this.readNumber(line, col);
      if (this.isIdentStart(c)) return this.readIdent(line, col);
      const two = c + this.peek(1);
      if (two === "<=" || two === ">=" || two === "!=" || two === "<>") {
        this.advance();
        this.advance();
        return { type: "OP", value: two === "<>" ? "!=" : two, line, col };
      }
      if ("=<>+-/".indexOf(c) >= 0) {
        this.advance();
        return { type: "OP", value: c, line, col };
      }
      if ("(),;.*".indexOf(c) >= 0) {
        this.advance();
        return { type: c, value: c, line, col };
      }
      throw new SqlError("无法识别的字符 '" + c + "'", line, col);
    }
    readString(quote, line, col) {
      this.advance();
      let out = "";
      while (!this.eof()) {
        const c = this.advance();
        if (c === quote) {
          if (this.peek() === quote) {
            this.advance();
            out += quote;
            continue;
          }
          return { type: quote === '"' ? "IDENT" : "STRING", value: out, line, col };
        }
        out += c;
      }
      throw new SqlError("字符串未闭合", line, col);
    }
    readNumber(line, col) {
      let raw = "";
      while (this.isDigit(this.peek())) raw += this.advance();
      if (this.peek() === ".") {
        raw += this.advance();
        if (!this.isDigit(this.peek())) throw new SqlError("非法数字字面量", line, col);
        while (this.isDigit(this.peek())) raw += this.advance();
      }
      return { type: "NUMBER", value: Number(raw), line, col };
    }
    readIdent(line, col) {
      let raw = "";
      while (this.isIdentPart(this.peek())) raw += this.advance();
      const up = raw.toUpperCase();
      if (KEYWORDS.has(up)) return { type: "KW", value: up, line, col };
      return { type: "IDENT", value: raw, line, col };
    }
    isDigit(c) {
      return c >= "0" && c <= "9";
    }
    isIdentStart(c) {
      return (c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || c === "_";
    }
    isIdentPart(c) {
      return this.isIdentStart(c) || this.isDigit(c);
    }
    tokenize() {
      const tokens = [];
      while (true) {
        const t = this.next();
        tokens.push(t);
        if (t.type === "EOF") break;
      }
      return tokens;
    }
  }

  class Parser {
    constructor(tokens) {
      this.tokens = tokens;
      this.p = 0;
    }
    cur() {
      return this.tokens[this.p];
    }
    peek(n) {
      return this.tokens[Math.min(this.p + (n || 0), this.tokens.length - 1)];
    }
    eat(type, value) {
      const t = this.cur();
      if (t.type !== type || (value != null && t.value !== value)) {
        const expect = value || type;
        throw new SqlError("期望 " + expect + "，实际得到 " + (t.value || t.type), t.line, t.col);
      }
      this.p += 1;
      return t;
    }
    match(type, value) {
      const t = this.cur();
      if (t.type === type && (value == null || t.value === value)) {
        this.p += 1;
        return t;
      }
      return null;
    }
    matchKw(word) {
      return this.match("KW", word);
    }
    expectKw(word) {
      return this.eat("KW", word);
    }
    parseScript() {
      const stmts = [];
      while (this.cur().type !== "EOF") {
        if (this.match(";")) continue;
        stmts.push(this.parseStatement());
        this.match(";");
      }
      if (!stmts.length) {
        const t = this.cur();
        throw new SqlError("空语句", t.line, t.col);
      }
      return stmts;
    }
    parseStatement() {
      const t = this.cur();
      if (t.type === "KW") {
        if (t.value === "CREATE") return this.parseCreate();
        if (t.value === "INSERT") return this.parseInsert();
        if (t.value === "UPDATE") return this.parseUpdate();
        if (t.value === "DELETE") return this.parseDelete();
        if (t.value === "DROP") return this.parseDrop();
        if (t.value === "SHOW") return this.parseShow();
        if (t.value === "SELECT") return this.parseSelect();
      }
      throw new SqlError("无法识别的语句起始 '" + (t.value || t.type) + "'", t.line, t.col);
    }
    parseCreate() {
      this.expectKw("CREATE");
      if (this.matchKw("TABLE")) return this.parseCreateTable();
      if (this.matchKw("INDEX")) return this.parseCreateIndex();
      const t = this.cur();
      throw new SqlError("CREATE 后应为 TABLE 或 INDEX", t.line, t.col);
    }
    parseCreateTable() {
      const name = this.parseIdent();
      this.eat("(");
      const columns = [];
      do {
        const col = this.parseIdent();
        let dtype = "TEXT";
        if (this.cur().type === "KW" && ["INTEGER", "INT", "REAL", "FLOAT", "TEXT", "VARCHAR"].indexOf(this.cur().value) >= 0) {
          dtype = this.cur().value === "INT" ? "INTEGER" : this.cur().value === "FLOAT" ? "REAL" : this.cur().value;
          this.p += 1;
          if (dtype === "VARCHAR" && this.match("(")) {
            this.eat("NUMBER");
            this.eat(")");
            dtype = "TEXT";
          }
        }
        let primary = false;
        if (this.matchKw("PRIMARY")) {
          this.expectKw("KEY");
          primary = true;
        }
        columns.push({ name: col, type: dtype, primary: primary });
      } while (this.match(","));
      this.eat(")");
      return { type: "CreateTable", name: name, columns: columns };
    }
    parseCreateIndex() {
      const name = this.parseIdent();
      this.expectKw("ON");
      const table = this.parseIdent();
      this.eat("(");
      const column = this.parseIdent();
      this.eat(")");
      return { type: "CreateIndex", name: name, table: table, column: column };
    }
    parseDrop() {
      this.expectKw("DROP");
      this.expectKw("INDEX");
      const name = this.parseIdent();
      return { type: "DropIndex", name: name };
    }
    parseShow() {
      this.expectKw("SHOW");
      this.expectKw("TABLES");
      return { type: "ShowTables" };
    }
    parseInsert() {
      this.expectKw("INSERT");
      this.expectKw("INTO");
      const table = this.parseIdent();
      let columns = null;
      if (this.match("(")) {
        columns = [this.parseIdent()];
        while (this.match(",")) columns.push(this.parseIdent());
        this.eat(")");
      }
      this.expectKw("VALUES");
      const rows = [];
      do {
        this.eat("(");
        const vals = [this.parseExpr()];
        while (this.match(",")) vals.push(this.parseExpr());
        this.eat(")");
        rows.push(vals);
      } while (this.match(","));
      return { type: "Insert", table: table, columns: columns, rows: rows };
    }
    parseUpdate() {
      this.expectKw("UPDATE");
      const table = this.parseIdent();
      this.expectKw("SET");
      const assigns = [];
      do {
        const column = this.parseIdent();
        this.eat("OP", "=");
        assigns.push({ column: column, expr: this.parseExpr() });
      } while (this.match(","));
      const where = this.matchKw("WHERE") ? this.parseExpr() : null;
      return { type: "Update", table: table, assigns: assigns, where: where };
    }
    parseDelete() {
      this.expectKw("DELETE");
      this.expectKw("FROM");
      const table = this.parseIdent();
      const where = this.matchKw("WHERE") ? this.parseExpr() : null;
      return { type: "Delete", table: table, where: where };
    }
    parseSelect() {
      this.expectKw("SELECT");
      const columns = this.parseSelectList();
      this.expectKw("FROM");
      const from = this.parseTableRef();
      const joins = [];
      while (this.cur().type === "KW" && (this.cur().value === "JOIN" || this.cur().value === "INNER" || this.cur().value === "LEFT")) {
        let joinType = "INNER";
        if (this.matchKw("LEFT")) {
          joinType = "LEFT";
          this.expectKw("JOIN");
        } else if (this.matchKw("INNER")) {
          this.expectKw("JOIN");
        } else {
          this.expectKw("JOIN");
        }
        const table = this.parseTableRef();
        this.expectKw("ON");
        const on = this.parseExpr();
        joins.push({ joinType: joinType, table: table, on: on });
      }
      const where = this.matchKw("WHERE") ? this.parseExpr() : null;
      let groupBy = [];
      if (this.matchKw("GROUP")) {
        this.expectKw("BY");
        groupBy.push(this.parseExpr());
        while (this.match(",")) groupBy.push(this.parseExpr());
      }
      const having = this.matchKw("HAVING") ? this.parseExpr() : null;
      const orderBy = [];
      if (this.matchKw("ORDER")) {
        this.expectKw("BY");
        do {
          const expr = this.parseExpr();
          let dir = "ASC";
          if (this.matchKw("DESC")) dir = "DESC";
          else this.matchKw("ASC");
          orderBy.push({ expr: expr, dir: dir });
        } while (this.match(","));
      }
      let limit = null;
      if (this.matchKw("LIMIT")) {
        const n = this.eat("NUMBER");
        limit = n.value | 0;
      }
      return {
        type: "Select",
        columns: columns,
        from: from,
        joins: joins,
        where: where,
        groupBy: groupBy,
        having: having,
        orderBy: orderBy,
        limit: limit
      };
    }
    parseSelectList() {
      const items = [];
      if (this.match("*")) {
        items.push({ expr: { type: "Star", table: null }, alias: null });
        return items;
      }
      do {
        if (this.cur().type === "IDENT" && this.peek(1).type === "." && this.peek(2).type === "*") {
          const table = this.parseIdent();
          this.eat(".");
          this.eat("*");
          items.push({ expr: { type: "Star", table: table }, alias: null });
        } else {
          const expr = this.parseExpr();
          let alias = null;
          if (this.matchKw("AS")) alias = this.parseIdent();
          else if (this.cur().type === "IDENT") alias = this.parseIdent();
          items.push({ expr: expr, alias: alias });
        }
      } while (this.match(","));
      return items;
    }
    parseTableRef() {
      const name = this.parseIdent();
      let alias = null;
      if (this.matchKw("AS")) alias = this.parseIdent();
      else if (this.cur().type === "IDENT") alias = this.parseIdent();
      return { name: name, alias: alias || name };
    }
    parseIdent() {
      const t = this.cur();
      if (t.type === "IDENT") {
        this.p += 1;
        return t.value;
      }
      throw new SqlError("期望标识符，实际得到 " + (t.value || t.type), t.line, t.col);
    }
    parseExpr() {
      return this.parseOr();
    }
    parseOr() {
      let left = this.parseAnd();
      while (this.matchKw("OR")) left = { type: "Binary", op: "OR", left: left, right: this.parseAnd() };
      return left;
    }
    parseAnd() {
      let left = this.parseNot();
      while (this.matchKw("AND")) left = { type: "Binary", op: "AND", left: left, right: this.parseNot() };
      return left;
    }
    parseNot() {
      if (this.matchKw("NOT")) return { type: "Unary", op: "NOT", expr: this.parseNot() };
      return this.parsePredicate();
    }
    parsePredicate() {
      let left = this.parseAdd();
      if (this.matchKw("IS")) {
        const not = !!this.matchKw("NOT");
        this.expectKw("NULL");
        return { type: "IsNull", expr: left, not: not };
      }
      let not = false;
      if (this.matchKw("NOT")) not = true;
      if (this.matchKw("LIKE")) {
        return { type: "Like", expr: left, pattern: this.parseAdd(), not: not };
      }
      if (this.matchKw("IN")) {
        this.eat("(");
        const list = [this.parseExpr()];
        while (this.match(",")) list.push(this.parseExpr());
        this.eat(")");
        return { type: "In", expr: left, list: list, not: not };
      }
      if (this.matchKw("BETWEEN")) {
        const low = this.parseAdd();
        this.expectKw("AND");
        const high = this.parseAdd();
        return { type: "Between", expr: left, low: low, high: high, not: not };
      }
      if (not) {
        const t = this.cur();
        throw new SqlError("NOT 后应为 LIKE / IN / BETWEEN", t.line, t.col);
      }
      const opTok = this.cur();
      if (opTok.type === "OP" && ["=", "!=", "<", "<=", ">", ">="].indexOf(opTok.value) >= 0) {
        this.p += 1;
        return { type: "Binary", op: opTok.value, left: left, right: this.parseAdd() };
      }
      return left;
    }
    parseAdd() {
      let left = this.parseMul();
      while (this.cur().type === "OP" && (this.cur().value === "+" || this.cur().value === "-")) {
        const op = this.cur().value;
        this.p += 1;
        left = { type: "Binary", op: op, left: left, right: this.parseMul() };
      }
      return left;
    }
    parseMul() {
      let left = this.parseUnary();
      while (this.cur().type === "OP" && (this.cur().value === "*" || this.cur().value === "/")) {
        const op = this.cur().value;
        this.p += 1;
        left = { type: "Binary", op: op, left: left, right: this.parseUnary() };
      }
      return left;
    }
    parseUnary() {
      if (this.cur().type === "OP" && this.cur().value === "-") {
        this.p += 1;
        return { type: "Unary", op: "-", expr: this.parseUnary() };
      }
      return this.parsePrimary();
    }
    parsePrimary() {
      const t = this.cur();
      if (t.type === "NUMBER") {
        this.p += 1;
        return { type: "Literal", value: t.value };
      }
      if (t.type === "STRING") {
        this.p += 1;
        return { type: "Literal", value: t.value };
      }
      if (t.type === "KW" && t.value === "NULL") {
        this.p += 1;
        return { type: "Literal", value: null };
      }
      if (t.type === "KW" && (t.value === "TRUE" || t.value === "FALSE")) {
        this.p += 1;
        return { type: "Literal", value: t.value === "TRUE" };
      }
      if (t.type === "KW" && ["COUNT", "SUM", "AVG", "MIN", "MAX"].indexOf(t.value) >= 0) {
        const name = t.value;
        this.p += 1;
        this.eat("(");
        let star = false;
        let args = [];
        if (this.match("*")) star = true;
        else if (!this.match(")")) {
          args.push(this.parseExpr());
          while (this.match(",")) args.push(this.parseExpr());
          this.eat(")");
          return { type: "Func", name: name, star: star, args: args };
        }
        this.eat(")");
        return { type: "Func", name: name, star: star, args: args };
      }
      if (t.type === "IDENT") {
        const name = this.parseIdent();
        if (this.match(".")) {
          const col = this.parseIdent();
          return { type: "Column", table: name, name: col };
        }
        return { type: "Column", table: null, name: name };
      }
      if (this.match("(")) {
        const e = this.parseExpr();
        this.eat(")");
        return e;
      }
      throw new SqlError("无法解析的表达式 '" + (t.value || t.type) + "'", t.line, t.col);
    }
  }

  function parseSQL(sql) {
    const tokens = new Lexer(sql).tokenize();
    return new Parser(tokens).parseScript();
  }

  let NODE_SEQ = 1;

  class BPlusTree {
    constructor(order) {
      this.order = Math.max(3, order || 4);
      this.root = this._leaf();
      this.splits = 0;
    }
    _leaf() {
      return { id: NODE_SEQ++, leaf: true, keys: [], vals: [], next: null, prev: null };
    }
    _internal() {
      return { id: NODE_SEQ++, leaf: false, keys: [], children: [] };
    }
    maxKeys() {
      return this.order;
    }
    minKeys() {
      return Math.max(1, Math.floor(this.order / 2));
    }
    height() {
      let h = 1;
      let n = this.root;
      while (!n.leaf) {
        h += 1;
        n = n.children[0];
      }
      return h;
    }
    cloneNode(n) {
      return n;
    }
    findLeaf(key, trace) {
      let node = this.root;
      if (trace) trace.push(node);
      while (!node.leaf) {
        let i = 0;
        while (i < node.keys.length && this.cmp(key, node.keys[i]) >= 0) i += 1;
        node = node.children[i];
        if (trace) trace.push(node);
      }
      return node;
    }
    cmp(a, b) {
      if (a == null && b == null) return 0;
      if (a == null) return -1;
      if (b == null) return 1;
      if (typeof a === "number" && typeof b === "number") return a === b ? 0 : a < b ? -1 : 1;
      const sa = String(a);
      const sb = String(b);
      return sa === sb ? 0 : sa < sb ? -1 : 1;
    }
    search(key) {
      const leaf = this.findLeaf(key, null);
      for (let i = 0; i < leaf.keys.length; i++) {
        if (this.cmp(leaf.keys[i], key) === 0) return leaf.vals[i].slice();
      }
      return [];
    }
    searchTrace(key) {
      const trace = [];
      const leaf = this.findLeaf(key, trace);
      let found = [];
      let hitIndex = -1;
      for (let i = 0; i < leaf.keys.length; i++) {
        if (this.cmp(leaf.keys[i], key) === 0) {
          found = leaf.vals[i].slice();
          hitIndex = i;
        }
      }
      return { trace: trace, leaf: leaf, found: found, hitIndex: hitIndex, jumps: trace.length };
    }
    range(lo, hi, inclusiveLo, inclusiveHi) {
      const trace = [];
      const startKey = lo == null ? this._minKey() : lo;
      let leaf = this.findLeaf(startKey == null ? 0 : startKey, trace);
      if (lo == null) {
        leaf = this._leftmost(trace);
      }
      const hits = [];
      const leaves = [];
      let scanned = 0;
      while (leaf) {
        leaves.push(leaf);
        for (let i = 0; i < leaf.keys.length; i++) {
          const k = leaf.keys[i];
          scanned += 1;
          if (lo != null) {
            const c = this.cmp(k, lo);
            if (c < 0 || (c === 0 && !inclusiveLo)) continue;
          }
          if (hi != null) {
            const c = this.cmp(k, hi);
            if (c > 0 || (c === 0 && !inclusiveHi)) {
              return { hits: hits, trace: trace, leaves: leaves, scanned: scanned, jumps: trace.length };
            }
          }
          hits.push({ key: k, rids: leaf.vals[i].slice() });
        }
        leaf = leaf.next;
      }
      return { hits: hits, trace: trace, leaves: leaves, scanned: scanned, jumps: trace.length };
    }
    _leftmost(trace) {
      let node = this.root;
      if (trace) {
        trace.length = 0;
        trace.push(node);
      }
      while (!node.leaf) {
        node = node.children[0];
        if (trace) trace.push(node);
      }
      return node;
    }
    _minKey() {
      const leaf = this._leftmost(null);
      return leaf.keys.length ? leaf.keys[0] : null;
    }
    insert(key, rid) {
      const events = [];
      const split = this._insert(this.root, key, rid, events);
      if (split) {
        const newRoot = this._internal();
        newRoot.keys = [split.key];
        newRoot.children = [this.root, split.right];
        this.root = newRoot;
        events.push({ type: "root-split", key: split.key });
      }
      return events;
    }
    _insert(node, key, rid, events) {
      if (node.leaf) {
        let i = 0;
        while (i < node.keys.length && this.cmp(node.keys[i], key) < 0) i += 1;
        if (i < node.keys.length && this.cmp(node.keys[i], key) === 0) {
          if (node.vals[i].indexOf(rid) < 0) node.vals[i].push(rid);
          return null;
        }
        node.keys.splice(i, 0, key);
        node.vals.splice(i, 0, [rid]);
        if (node.keys.length <= this.maxKeys()) return null;
        return this._splitLeaf(node, events);
      }
      let i = 0;
      while (i < node.keys.length && this.cmp(key, node.keys[i]) >= 0) i += 1;
      const split = this._insert(node.children[i], key, rid, events);
      if (!split) return null;
      node.keys.splice(i, 0, split.key);
      node.children.splice(i + 1, 0, split.right);
      if (node.keys.length <= this.maxKeys()) return null;
      return this._splitInternal(node, events);
    }
    _splitLeaf(node, events) {
      this.splits += 1;
      const mid = Math.ceil(node.keys.length / 2);
      const right = this._leaf();
      right.keys = node.keys.splice(mid);
      right.vals = node.vals.splice(mid);
      right.next = node.next;
      right.prev = node;
      if (node.next) node.next.prev = right;
      node.next = right;
      const promote = right.keys[0];
      events.push({ type: "leaf-split", promote: promote, left: node.id, right: right.id });
      return { key: promote, right: right };
    }
    _splitInternal(node, events) {
      this.splits += 1;
      const mid = Math.floor(node.keys.length / 2);
      const promote = node.keys[mid];
      const right = this._internal();
      right.keys = node.keys.splice(mid + 1);
      right.children = node.children.splice(mid + 1);
      node.keys.splice(mid, 1);
      events.push({ type: "internal-split", promote: promote, left: node.id, right: right.id });
      return { key: promote, right: right };
    }
    remove(key, rid) {
      const leaf = this.findLeaf(key, null);
      let i = 0;
      while (i < leaf.keys.length && this.cmp(leaf.keys[i], key) < 0) i += 1;
      if (i >= leaf.keys.length || this.cmp(leaf.keys[i], key) !== 0) return false;
      const arr = leaf.vals[i];
      const p = arr.indexOf(rid);
      if (p < 0) return false;
      arr.splice(p, 1);
      if (arr.length) return true;
      leaf.keys.splice(i, 1);
      leaf.vals.splice(i, 1);
      this._rebalance(leaf);
      return true;
    }
    _parentOf(node) {
      if (node === this.root) return null;
      const stack = [this.root];
      while (stack.length) {
        const cur = stack.pop();
        if (cur.leaf) continue;
        for (let i = 0; i < cur.children.length; i++) {
          if (cur.children[i] === node) return { parent: cur, index: i };
          stack.push(cur.children[i]);
        }
      }
      return null;
    }
    _rebalance(node) {
      if (node === this.root) {
        if (!node.leaf && node.keys.length === 0 && node.children.length === 1) this.root = node.children[0];
        return;
      }
      if (node.keys.length >= this.minKeys()) {
        this._refreshSeparators(node);
        return;
      }
      const info = this._parentOf(node);
      if (!info) return;
      const parent = info.parent;
      const idx = info.index;
      const left = idx > 0 ? parent.children[idx - 1] : null;
      const right = idx < parent.children.length - 1 ? parent.children[idx + 1] : null;
      if (node.leaf) {
        if (left && left.keys.length > this.minKeys()) {
          node.keys.unshift(left.keys.pop());
          node.vals.unshift(left.vals.pop());
          parent.keys[idx - 1] = node.keys[0];
          return;
        }
        if (right && right.keys.length > this.minKeys()) {
          node.keys.push(right.keys.shift());
          node.vals.push(right.vals.shift());
          parent.keys[idx] = right.keys[0];
          return;
        }
        if (left) {
          left.keys = left.keys.concat(node.keys);
          left.vals = left.vals.concat(node.vals);
          left.next = node.next;
          if (node.next) node.next.prev = left;
          parent.keys.splice(idx - 1, 1);
          parent.children.splice(idx, 1);
          this._rebalance(parent);
          return;
        }
        if (right) {
          node.keys = node.keys.concat(right.keys);
          node.vals = node.vals.concat(right.vals);
          node.next = right.next;
          if (right.next) right.next.prev = node;
          parent.keys.splice(idx, 1);
          parent.children.splice(idx + 1, 1);
          this._rebalance(parent);
        }
        return;
      }
      if (left && left.keys.length > this.minKeys()) {
        node.keys.unshift(parent.keys[idx - 1]);
        node.children.unshift(left.children.pop());
        parent.keys[idx - 1] = left.keys.pop();
        return;
      }
      if (right && right.keys.length > this.minKeys()) {
        node.keys.push(parent.keys[idx]);
        node.children.push(right.children.shift());
        parent.keys[idx] = right.keys.shift();
        return;
      }
      if (left) {
        left.keys.push(parent.keys[idx - 1]);
        left.keys = left.keys.concat(node.keys);
        left.children = left.children.concat(node.children);
        parent.keys.splice(idx - 1, 1);
        parent.children.splice(idx, 1);
        this._rebalance(parent);
        return;
      }
      if (right) {
        node.keys.push(parent.keys[idx]);
        node.keys = node.keys.concat(right.keys);
        node.children = node.children.concat(right.children);
        parent.keys.splice(idx, 1);
        parent.children.splice(idx + 1, 1);
        this._rebalance(parent);
      }
    }
    _refreshSeparators(node) {
      const info = this._parentOf(node);
      if (!info) return;
      if (node.leaf && info.index > 0 && node.keys.length) info.parent.keys[info.index - 1] = node.keys[0];
    }
    firstLeaf() {
      return this._leftmost(null);
    }
    allLeaves() {
      const out = [];
      let n = this.firstLeaf();
      while (n) {
        out.push(n);
        n = n.next;
      }
      return out;
    }
    snapshot() {
      const nodes = [];
      const walk = (node, depth) => {
        nodes.push({
          id: node.id,
          leaf: node.leaf,
          depth: depth,
          keys: node.keys.slice(),
          vals: node.leaf ? node.vals.map((v) => v.slice()) : null,
          children: node.leaf ? [] : node.children.map((c) => c.id),
          next: node.leaf && node.next ? node.next.id : null,
          prev: node.leaf && node.prev ? node.prev.id : null
        });
        if (!node.leaf) node.children.forEach((c) => walk(c, depth + 1));
      };
      walk(this.root, 0);
      return { order: this.order, height: this.height(), root: this.root.id, nodes: nodes, splits: this.splits };
    }
    validate() {
      const leaves = this.allLeaves();
      for (let i = 0; i < leaves.length; i++) {
        const leaf = leaves[i];
        if (i > 0 && leaves[i - 1].next !== leaf) throw new Error("leaf next broken");
        if (leaf.prev !== (i > 0 ? leaves[i - 1] : null)) throw new Error("leaf prev broken");
        for (let k = 1; k < leaf.keys.length; k++) {
          if (this.cmp(leaf.keys[k - 1], leaf.keys[k]) > 0) throw new Error("leaf keys unsorted");
        }
        if (i > 0 && leaf.keys.length && leaves[i - 1].keys.length) {
          if (this.cmp(leaves[i - 1].keys[leaves[i - 1].keys.length - 1], leaf.keys[0]) > 0) {
            throw new Error("leaf chain unsorted");
          }
        }
      }
      const check = (node, isRoot) => {
        if (!isRoot && node.keys.length > this.maxKeys()) throw new Error("overflow");
        if (node.leaf) return { min: node.keys[0], max: node.keys[node.keys.length - 1] };
        if (node.children.length !== node.keys.length + 1) throw new Error("child count");
        let prevMax = null;
        for (let i = 0; i < node.children.length; i++) {
          const r = check(node.children[i], false);
          if (i > 0 && r.min != null && this.cmp(r.min, node.keys[i - 1]) < 0) throw new Error("separator");
          if (prevMax != null && r.min != null && this.cmp(prevMax, r.min) > 0) throw new Error("internal order");
          prevMax = r.max;
        }
        return { min: check(node.children[0], false).min, max: prevMax };
      };
      check(this.root, true);
      return true;
    }
  }

  function isNull(v) {
    return v === null || v === undefined;
  }
  function toBool(v) {
    if (isNull(v)) return null;
    return !!v;
  }
  function cmpValues(a, b) {
    if (isNull(a) || isNull(b)) return null;
    if (typeof a === "number" && typeof b === "number") return a === b ? 0 : a < b ? -1 : 1;
    if (typeof a === "boolean" || typeof b === "boolean") {
      const na = Number(a);
      const nb = Number(b);
      return na === nb ? 0 : na < nb ? -1 : 1;
    }
    const na = Number(a);
    const nb = Number(b);
    if (a !== "" && b !== "" && !isNaN(na) && !isNaN(nb) && String(a).trim() !== "" && String(b).trim() !== "") {
      if (typeof a === "number" || typeof b === "number") return na === nb ? 0 : na < nb ? -1 : 1;
    }
    const sa = String(a);
    const sb = String(b);
    return sa === sb ? 0 : sa < sb ? -1 : 1;
  }
  function likeMatch(text, pattern) {
    if (isNull(text) || isNull(pattern)) return null;
    const s = String(text).toLowerCase();
    const p = String(pattern).toLowerCase();
    let si = 0;
    let pi = 0;
    let starS = -1;
    let starP = -1;
    while (si < s.length) {
      if (pi < p.length && (p[pi] === "_" || p[pi] === s[si])) {
        si += 1;
        pi += 1;
      } else if (pi < p.length && p[pi] === "%") {
        starP = pi;
        starS = si;
        pi += 1;
      } else if (starP >= 0) {
        pi = starP + 1;
        starS += 1;
        si = starS;
      } else {
        return false;
      }
    }
    while (pi < p.length && p[pi] === "%") pi += 1;
    return pi === p.length;
  }

  class Database {
    constructor() {
      this.tables = Object.create(null);
      this.indexes = Object.create(null);
      this.order = 4;
      this.lastTrace = null;
      this.lastPlan = null;
      this.lastPerf = null;
    }
    setOrder(order) {
      this.order = Math.max(3, Math.min(6, order | 0));
      Object.keys(this.indexes).forEach((name) => this._rebuildIndex(this.indexes[name]));
    }
    exec(sql) {
      const t0 = nowMs();
      const stmts = parseSQL(sql);
      let last = null;
      for (let i = 0; i < stmts.length; i++) last = this.execAst(stmts[i]);
      last.elapsed = nowMs() - t0;
      last.sql = sql;
      last.ast = stmts.length === 1 ? stmts[0] : { type: "Script", body: stmts };
      last.plan = this.lastPlan;
      last.perf = this.lastPerf;
      last.trace = this.lastTrace;
      return last;
    }
    execAst(ast) {
      this.lastTrace = null;
      this.lastPlan = null;
      this.lastPerf = null;
      if (ast.type === "CreateTable") return this.createTable(ast);
      if (ast.type === "CreateIndex") return this.createIndex(ast);
      if (ast.type === "DropIndex") return this.dropIndex(ast);
      if (ast.type === "ShowTables") return this.showTables();
      if (ast.type === "Insert") return this.insert(ast);
      if (ast.type === "Update") return this.update(ast);
      if (ast.type === "Delete") return this.deleteRows(ast);
      if (ast.type === "Select") return this.select(ast);
      throw new SqlError("不支持的语句类型 " + ast.type, 1, 1);
    }
    createTable(ast) {
      const key = ast.name.toLowerCase();
      if (this.tables[key]) throw new SqlError("表已存在: " + ast.name, 1, 1);
      this.tables[key] = {
        name: ast.name,
        columns: ast.columns.map((c) => ({ name: c.name, type: c.type, primary: !!c.primary })),
        rows: [],
        nextRid: 1
      };
      return { kind: "ok", message: "CREATE TABLE " + ast.name, columns: [], rows: [], affected: 0 };
    }
    getTable(name) {
      const t = this.tables[String(name).toLowerCase()];
      if (!t) throw new SqlError("表不存在: " + name, 1, 1);
      return t;
    }
    createIndex(ast) {
      const iname = ast.name.toLowerCase();
      if (this.indexes[iname]) throw new SqlError("索引已存在: " + ast.name, 1, 1);
      const table = this.getTable(ast.table);
      if (!table.columns.some((c) => c.name.toLowerCase() === ast.column.toLowerCase())) {
        throw new SqlError("列不存在: " + ast.column, 1, 1);
      }
      const idx = {
        name: ast.name,
        table: table.name,
        column: this._colName(table, ast.column),
        tree: new BPlusTree(this.order)
      };
      this.indexes[iname] = idx;
      this._rebuildIndex(idx);
      return { kind: "ok", message: "CREATE INDEX " + ast.name, columns: [], rows: [], affected: 0 };
    }
    dropIndex(ast) {
      const iname = ast.name.toLowerCase();
      if (!this.indexes[iname]) throw new SqlError("索引不存在: " + ast.name, 1, 1);
      delete this.indexes[iname];
      return { kind: "ok", message: "DROP INDEX " + ast.name, columns: [], rows: [], affected: 0 };
    }
    _colName(table, name) {
      const c = table.columns.find((x) => x.name.toLowerCase() === String(name).toLowerCase());
      return c ? c.name : name;
    }
    _rebuildIndex(idx) {
      const table = this.getTable(idx.table);
      idx.tree = new BPlusTree(this.order);
      table.rows.forEach((row) => {
        idx.tree.insert(row[idx.column], row._rid);
      });
    }
    tableIndexes(tableName) {
      const key = String(tableName).toLowerCase();
      return Object.keys(this.indexes)
        .map((k) => this.indexes[k])
        .filter((idx) => idx.table.toLowerCase() === key);
    }
    findIndex(tableName, column) {
      const col = String(column).toLowerCase();
      return this.tableIndexes(tableName).find((idx) => idx.column.toLowerCase() === col) || null;
    }
    showTables() {
      const columns = ["table_name", "columns", "rows", "indexes"];
      const rows = Object.keys(this.tables).map((k) => {
        const t = this.tables[k];
        const idxs = this.tableIndexes(t.name).map((i) => i.name + "(" + i.column + ")");
        return {
          table_name: t.name,
          columns: t.columns.map((c) => c.name + " " + c.type).join(", "),
          rows: t.rows.length,
          indexes: idxs.join(", ")
        };
      });
      this.lastPlan = { type: "ShowTables" };
      return { kind: "result", message: "SHOW TABLES", columns: columns, rows: rows, affected: rows.length };
    }
    insert(ast) {
      const table = this.getTable(ast.table);
      const cols = ast.columns
        ? ast.columns.map((c) => this._colName(table, c))
        : table.columns.map((c) => c.name);
      cols.forEach((c) => {
        if (!table.columns.some((x) => x.name === c)) throw new SqlError("列不存在: " + c, 1, 1);
      });
      let affected = 0;
      const traces = [];
      ast.rows.forEach((exprs) => {
        if (exprs.length !== cols.length) throw new SqlError("INSERT 列数与值数量不一致", 1, 1);
        const row = { _rid: table.nextRid++ };
        table.columns.forEach((c) => {
          row[c.name] = null;
        });
        cols.forEach((c, i) => {
          row[c] = this.evalExpr(exprs[i], { tables: {}, aliases: {} }, null);
        });
        table.rows.push(row);
        this.tableIndexes(table.name).forEach((idx) => {
          const events = idx.tree.insert(row[idx.column], row._rid);
          traces.push({ index: idx.name, key: row[idx.column], events: events, search: idx.tree.searchTrace(row[idx.column]) });
        });
        affected += 1;
      });
      this.lastTrace = traces[traces.length - 1] || null;
      this.lastPlan = { type: "Insert", table: table.name, rows: affected };
      return { kind: "ok", message: "INSERT " + affected + " 行", columns: [], rows: [], affected: affected };
    }
    update(ast) {
      const table = this.getTable(ast.table);
      const ctxBase = this._singleTableContext(table, table.name);
      let affected = 0;
      table.rows.forEach((row) => {
        const ctx = ctxBase.wrap(row);
        if (ast.where && !truthy(this.evalExpr(ast.where, ctx, null))) return;
        const old = {};
        table.columns.forEach((c) => {
          old[c.name] = row[c.name];
        });
        ast.assigns.forEach((a) => {
          const col = this._colName(table, a.column);
          if (!table.columns.some((c) => c.name === col)) throw new SqlError("列不存在: " + a.column, 1, 1);
          row[col] = this.evalExpr(a.expr, ctx, null);
        });
        this.tableIndexes(table.name).forEach((idx) => {
          if (old[idx.column] !== row[idx.column]) {
            idx.tree.remove(old[idx.column], row._rid);
            idx.tree.insert(row[idx.column], row._rid);
          }
        });
        affected += 1;
      });
      this.lastPlan = { type: "Update", table: table.name, affected: affected };
      return { kind: "ok", message: "UPDATE " + affected + " 行", columns: [], rows: [], affected: affected };
    }
    deleteRows(ast) {
      const table = this.getTable(ast.table);
      const ctxBase = this._singleTableContext(table, table.name);
      const keep = [];
      let affected = 0;
      table.rows.forEach((row) => {
        const ctx = ctxBase.wrap(row);
        if (!ast.where || truthy(this.evalExpr(ast.where, ctx, null))) {
          this.tableIndexes(table.name).forEach((idx) => idx.tree.remove(row[idx.column], row._rid));
          affected += 1;
        } else {
          keep.push(row);
        }
      });
      table.rows = keep;
      this.lastPlan = { type: "Delete", table: table.name, affected: affected };
      return { kind: "ok", message: "DELETE " + affected + " 行", columns: [], rows: [], affected: affected };
    }
    _singleTableContext(table, alias) {
      const a = alias || table.name;
      return {
        wrap: (row) => ({
          tables: {
            [a.toLowerCase()]: { table: table, row: row, alias: a },
            [table.name.toLowerCase()]: { table: table, row: row, alias: a }
          },
          aliases: {},
          order: [a.toLowerCase()]
        })
      };
    }
    select(ast) {
      const plan = this.buildPlan(ast);
      this.lastPlan = plan;
      const perf = this.measurePerf(ast, plan);
      this.lastPerf = perf;
      const scanned = this.scanSelect(ast, plan, true);
      return scanned;
    }
    scanSelect(ast, plan, recordTrace) {
      const tScan0 = nowMs();
      let contexts = this._scanFrom(ast, plan, recordTrace);
      if (ast.where) contexts = contexts.filter((ctx) => truthy(this.evalExpr(ast.where, ctx, null)));
      const grouped = this._needsGroup(ast);
      let outRows;
      let outCols;
      if (grouped) {
        const groups = this._groupRows(ast, contexts);
        let glist = groups;
        if (ast.having) glist = glist.filter((g) => truthy(this.evalExpr(ast.having, g.ctx, g)));
        const projected = glist.map((g) => this._project(ast, g.ctx, g));
        outCols = projected.length ? projected[0].columns : this._projectColumns(ast, contexts[0] || this._emptyContext(ast));
        outRows = projected.map((p) => p.row);
        if (ast.orderBy.length) {
          const decorated = glist.map((g, i) => ({ g: g, row: outRows[i] }));
          decorated.sort((a, b) => this._orderCmp(ast, a.g.ctx, b.g.ctx, a.g, b.g, a.row, b.row));
          outRows = decorated.map((d) => d.row);
        }
      } else {
        if (ast.orderBy.length) {
          contexts = contexts.slice().sort((a, b) => this._orderCmp(ast, a, b, null, null, null, null));
        }
        const projected = contexts.map((ctx) => this._project(ast, ctx, null));
        outCols = projected.length ? projected[0].columns : this._projectColumns(ast, this._emptyContext(ast));
        outRows = projected.map((p) => p.row);
      }
      if (ast.limit != null) outRows = outRows.slice(0, ast.limit);
      const elapsed = nowMs() - tScan0;
      return {
        kind: "result",
        message: "SELECT " + outRows.length + " 行",
        columns: outCols,
        rows: outRows,
        affected: outRows.length,
        scanMs: elapsed
      };
    }
    measurePerf(ast, plan) {
      if (!ast.where) return null;
      const table = this.getTable(ast.from.name);
      const fromOnly = ast.joins.length === 0;
      const seq0 = nowMs();
      let seqMatched = 0;
      if (fromOnly) {
        table.rows.forEach((row) => {
          const ctx = this._singleTableContext(table, ast.from.alias).wrap(row);
          if (truthy(this.evalExpr(ast.where, ctx, null))) seqMatched += 1;
        });
      } else {
        const seqPlan = { type: "Select", steps: [], index: null, ast: ast };
        const seqRows = this._scanFrom(ast, seqPlan, false).filter((ctx) => truthy(this.evalExpr(ast.where, ctx, null)));
        seqMatched = seqRows.length;
      }
      const seqMs = nowMs() - seq0;
      const idxInfo = plan.index;
      let indexStats = {
        available: false,
        method: "Index Scan",
        rowsFetched: table.rows.length,
        leafScanned: table.rows.length,
        jumps: 0,
        ms: seqMs,
        note: "WHERE 未能匹配可用索引，回退对照"
      };
      if (idxInfo) {
        const i0 = nowMs();
        const used = this._indexLookup(table, idxInfo, true);
        let fetched = used.rids.length;
        if (!fromOnly) {
          const idxRows = this._scanFrom(ast, plan, false).filter((ctx) => truthy(this.evalExpr(ast.where, ctx, null)));
          fetched = idxRows.length;
        } else {
          const map = Object.create(null);
          table.rows.forEach((r) => {
            map[r._rid] = r;
          });
          fetched = used.rids.filter((id) => {
            const row = map[id];
            if (!row) return false;
            const ctx = this._singleTableContext(table, ast.from.alias).wrap(row);
            return truthy(this.evalExpr(ast.where, ctx, null));
          }).length;
        }
        const iMs = nowMs() - i0;
        indexStats = {
          available: true,
          method: "Index Scan",
          index: idxInfo.name,
          column: idxInfo.column,
          rowsFetched: fetched,
          leafScanned: used.leafScanned,
          jumps: used.jumps,
          ms: iMs,
          note: used.note
        };
        if (plan && used.trace) this.lastTrace = used.trace;
      }
      return {
        table: table.name,
        seq: { method: "Seq Scan", rowsScanned: table.rows.length, rowsMatched: seqMatched, ms: seqMs },
        index: indexStats
      };
    }
    buildPlan(ast) {
      const steps = [];
      const fromTable = this.getTable(ast.from.name);
      const idxPred = ast.where ? this._extractIndexPred(ast.where, ast.from, fromTable) : null;
      let index = null;
      if (idxPred) {
        const found = this.findIndex(fromTable.name, idxPred.column);
        if (found) index = { name: found.name, column: found.column, pred: idxPred, tree: found.tree };
      }
      if (index) {
        steps.push({
          op: "Index Scan",
          table: fromTable.name,
          alias: ast.from.alias,
          index: index.name,
          detail: idxPred.detail
        });
      } else {
        steps.push({ op: "Seq Scan", table: fromTable.name, alias: ast.from.alias });
      }
      ast.joins.forEach((j) => {
        steps.push({
          op: j.joinType === "LEFT" ? "Left Nested Loop" : "Inner Nested Loop",
          table: j.table.name,
          alias: j.table.alias,
          on: exprToString(j.on)
        });
      });
      if (ast.where) steps.push({ op: "Filter", detail: exprToString(ast.where) });
      if (this._needsGroup(ast)) {
        steps.push({
          op: "HashAggregate",
          groupBy: ast.groupBy.map(exprToString),
          having: ast.having ? exprToString(ast.having) : null
        });
      }
      if (ast.orderBy.length) {
        steps.push({
          op: "Sort",
          keys: ast.orderBy.map((o) => exprToString(o.expr) + " " + o.dir)
        });
      }
      if (ast.limit != null) steps.push({ op: "Limit", detail: String(ast.limit) });
      return { type: "Select", steps: steps, index: index, ast: ast };
    }
    _scanFrom(ast, plan, recordTrace) {
      const table = this.getTable(ast.from.name);
      let rows;
      if (plan.index) {
        const used = this._indexLookup(table, plan.index, recordTrace);
        const map = Object.create(null);
        table.rows.forEach((r) => {
          map[r._rid] = r;
        });
        rows = used.rids.map((id) => map[id]).filter(Boolean);
        if (recordTrace) this.lastTrace = used.trace;
      } else {
        rows = table.rows.slice();
      }
      let contexts = rows.map((row) => ({
        tables: {
          [ast.from.alias.toLowerCase()]: { table: table, row: row, alias: ast.from.alias },
          [table.name.toLowerCase()]: { table: table, row: row, alias: ast.from.alias }
        },
        aliases: {},
        order: [ast.from.alias.toLowerCase()]
      }));
      ast.joins.forEach((join) => {
        const rightTable = this.getTable(join.table.name);
        const next = [];
        contexts.forEach((left) => {
          let matched = 0;
          rightTable.rows.forEach((rrow) => {
            const ctx = this._mergeCtx(left, join.table, rightTable, rrow);
            if (truthy(this.evalExpr(join.on, ctx, null))) {
              next.push(ctx);
              matched += 1;
            }
          });
          if (join.joinType === "LEFT" && matched === 0) {
            next.push(this._mergeCtx(left, join.table, rightTable, null));
          }
        });
        contexts = next;
      });
      return contexts;
    }
    _mergeCtx(left, tableRef, table, row) {
      const tables = {};
      Object.keys(left.tables).forEach((k) => {
        tables[k] = left.tables[k];
      });
      const entry = { table: table, row: row, alias: tableRef.alias };
      tables[tableRef.alias.toLowerCase()] = entry;
      tables[table.name.toLowerCase()] = entry;
      return { tables: tables, aliases: left.aliases, order: left.order.concat([tableRef.alias.toLowerCase()]) };
    }
    _indexLookup(table, indexInfo, recordTrace) {
      const pred = indexInfo.pred;
      const tree = indexInfo.tree;
      let rids = [];
      let leafScanned = 0;
      let jumps = 0;
      let tracePayload = null;
      if (pred.kind === "eq") {
        const tr = tree.searchTrace(pred.value);
        rids = tr.found.slice();
        leafScanned = tr.found.length ? 1 : 0;
        jumps = tr.jumps;
        tracePayload = { mode: "eq", index: indexInfo.name, key: pred.value, search: tr, leaves: [tr.leaf], hits: tr.found };
      } else if (pred.kind === "in") {
        const allLeaves = [];
        const traces = [];
        pred.values.forEach((v) => {
          const tr = tree.searchTrace(v);
          traces.push(tr);
          rids = rids.concat(tr.found);
          leafScanned += 1;
          jumps += tr.jumps;
          allLeaves.push(tr.leaf);
        });
        tracePayload = { mode: "in", index: indexInfo.name, searches: traces, leaves: allLeaves, hits: rids };
      } else {
        const rg = tree.range(pred.lo, pred.hi, pred.incLo, pred.incHi);
        rg.hits.forEach((h) => {
          rids = rids.concat(h.rids);
        });
        leafScanned = rg.scanned;
        jumps = rg.jumps;
        tracePayload = { mode: "range", index: indexInfo.name, range: rg, leaves: rg.leaves, hits: rg.hits };
      }
      const uniq = [];
      const seen = Object.create(null);
      rids.forEach((id) => {
        if (!seen[id]) {
          seen[id] = 1;
          uniq.push(id);
        }
      });
      return {
        rids: uniq,
        leafScanned: leafScanned,
        jumps: jumps,
        trace: recordTrace ? tracePayload : null,
        note: pred.detail
      };
    }
    _extractIndexPred(expr, from, table) {
      const preds = [];
      this._collectAnd(expr, preds);
      for (let i = 0; i < preds.length; i++) {
        const p = this._asIndexPred(preds[i], from, table);
        if (p && this.findIndex(table.name, p.column)) return p;
      }
      return null;
    }
    _collectAnd(expr, out) {
      if (expr && expr.type === "Binary" && expr.op === "AND") {
        this._collectAnd(expr.left, out);
        this._collectAnd(expr.right, out);
      } else if (expr) out.push(expr);
    }
    _asIndexPred(expr, from, table) {
      const colOf = (e) => {
        if (!e || e.type !== "Column") return null;
        if (e.table && e.table.toLowerCase() !== from.alias.toLowerCase() && e.table.toLowerCase() !== table.name.toLowerCase()) return null;
        return this._colName(table, e.name);
      };
      const lit = (e) => (e && e.type === "Literal" ? e.value : undefined);
      if (expr.type === "Binary" && ["=", "<", "<=", ">", ">="].indexOf(expr.op) >= 0) {
        let col = colOf(expr.left);
        let val = lit(expr.right);
        let op = expr.op;
        if (col == null) {
          col = colOf(expr.right);
          val = lit(expr.left);
          if (op === "<") op = ">";
          else if (op === "<=") op = ">=";
          else if (op === ">") op = "<";
          else if (op === ">=") op = "<=";
        }
        if (col == null || val === undefined) return null;
        if (op === "=") return { kind: "eq", column: col, value: val, detail: col + " = " + formatLit(val) };
        if (op === ">") return { kind: "range", column: col, lo: val, hi: null, incLo: false, incHi: true, detail: col + " > " + formatLit(val) };
        if (op === ">=") return { kind: "range", column: col, lo: val, hi: null, incLo: true, incHi: true, detail: col + " >= " + formatLit(val) };
        if (op === "<") return { kind: "range", column: col, lo: null, hi: val, incLo: true, incHi: false, detail: col + " < " + formatLit(val) };
        if (op === "<=") return { kind: "range", column: col, lo: null, hi: val, incLo: true, incHi: true, detail: col + " <= " + formatLit(val) };
      }
      if (expr.type === "Between") {
        const col = colOf(expr.expr);
        const lo = lit(expr.low);
        const hi = lit(expr.high);
        if (col && lo !== undefined && hi !== undefined && !expr.not) {
          return { kind: "range", column: col, lo: lo, hi: hi, incLo: true, incHi: true, detail: col + " BETWEEN " + formatLit(lo) + " AND " + formatLit(hi) };
        }
      }
      if (expr.type === "In" && !expr.not) {
        const col = colOf(expr.expr);
        if (!col) return null;
        const values = [];
        for (let i = 0; i < expr.list.length; i++) {
          if (expr.list[i].type !== "Literal") return null;
          values.push(expr.list[i].value);
        }
        return { kind: "in", column: col, values: values, detail: col + " IN (...)" };
      }
      return null;
    }
    _needsGroup(ast) {
      if (ast.groupBy.length || ast.having) return true;
      return ast.columns.some((c) => this._hasAgg(c.expr));
    }
    _hasAgg(expr) {
      if (!expr) return false;
      if (expr.type === "Func" && ["COUNT", "SUM", "AVG", "MIN", "MAX"].indexOf(expr.name) >= 0) return true;
      if (expr.type === "Binary") return this._hasAgg(expr.left) || this._hasAgg(expr.right);
      if (expr.type === "Unary") return this._hasAgg(expr.expr);
      if (expr.type === "Between") return this._hasAgg(expr.expr) || this._hasAgg(expr.low) || this._hasAgg(expr.high);
      if (expr.type === "Like") return this._hasAgg(expr.expr) || this._hasAgg(expr.pattern);
      if (expr.type === "In") return this._hasAgg(expr.expr) || expr.list.some((x) => this._hasAgg(x));
      if (expr.type === "IsNull") return this._hasAgg(expr.expr);
      if (expr.type === "Func") return expr.args.some((x) => this._hasAgg(x));
      return false;
    }
    _groupRows(ast, contexts) {
      if (!ast.groupBy.length) {
        return [{ key: "ALL", rows: contexts, ctx: contexts[0] || this._emptyContext(ast) }];
      }
      const map = new Map();
      contexts.forEach((ctx) => {
        const keyParts = ast.groupBy.map((g) => this.evalExpr(g, ctx, null));
        const key = JSON.stringify(keyParts);
        if (!map.has(key)) map.set(key, { key: key, rows: [], ctx: ctx, parts: keyParts });
        map.get(key).rows.push(ctx);
      });
      return Array.from(map.values());
    }
    _emptyContext(ast) {
      return { tables: {}, aliases: {}, order: [] };
    }
    _projectColumns(ast, ctx) {
      const cols = [];
      ast.columns.forEach((item) => {
        if (item.expr.type === "Star") {
          const names = this._starColumns(item.expr.table, ctx, ast);
          names.forEach((n) => cols.push(n));
        } else {
          cols.push(item.alias || defaultAlias(item.expr));
        }
      });
      return cols;
    }
    _starColumns(tableName, ctx, ast) {
      const cols = [];
      const refs = [];
      if (tableName) refs.push(tableName.toLowerCase());
      else {
        refs.push(ast.from.alias.toLowerCase());
        ast.joins.forEach((j) => refs.push(j.table.alias.toLowerCase()));
      }
      refs.forEach((alias) => {
        let table = null;
        if (ctx && ctx.tables[alias]) table = ctx.tables[alias].table;
        if (!table) {
          if (ast.from.alias.toLowerCase() === alias || ast.from.name.toLowerCase() === alias) table = this.getTable(ast.from.name);
          ast.joins.forEach((j) => {
            if (j.table.alias.toLowerCase() === alias || j.table.name.toLowerCase() === alias) table = this.getTable(j.table.name);
          });
        }
        if (!table) throw new SqlError("无法展开 * ，未知表 " + alias, 1, 1);
        table.columns.forEach((c) => cols.push(tableName || ast.joins.length ? alias + "." + c.name : c.name));
      });
      return cols;
    }
    _project(ast, ctx, group) {
      const columns = [];
      const row = {};
      ast.columns.forEach((item) => {
        if (item.expr.type === "Star") {
          const names = this._starColumns(item.expr.table, ctx, ast);
          names.forEach((n) => {
            columns.push(n);
            const parts = n.split(".");
            if (parts.length === 2) row[n] = this._readCol(ctx, parts[0], parts[1]);
            else row[n] = this._readCol(ctx, null, n);
          });
        } else {
          const alias = item.alias || defaultAlias(item.expr);
          columns.push(alias);
          row[alias] = this.evalExpr(item.expr, ctx, group);
        }
      });
      return { columns: columns, row: row };
    }
    _orderCmp(ast, ctxA, ctxB, groupA, groupB, rowA, rowB) {
      for (let i = 0; i < ast.orderBy.length; i++) {
        const ob = ast.orderBy[i];
        let va;
        let vb;
        if (ob.expr.type === "Column" && !ob.expr.table && rowA && Object.prototype.hasOwnProperty.call(rowA, ob.expr.name)) {
          va = rowA[ob.expr.name];
          vb = rowB[ob.expr.name];
        } else if (ob.expr.type === "Literal" && typeof ob.expr.value === "number" && rowA) {
          const cols = Object.keys(rowA);
          const idx = ob.expr.value - 1;
          va = rowA[cols[idx]];
          vb = rowB[cols[idx]];
        } else {
          va = this.evalExpr(ob.expr, ctxA, groupA);
          vb = this.evalExpr(ob.expr, ctxB, groupB);
        }
        const c = this._sortCmp(va, vb);
        if (c) return ob.dir === "DESC" ? -c : c;
      }
      return 0;
    }
    _sortCmp(a, b) {
      if (isNull(a) && isNull(b)) return 0;
      if (isNull(a)) return 1;
      if (isNull(b)) return -1;
      const c = cmpValues(a, b);
      return c == null ? 0 : c;
    }
    evalExpr(expr, ctx, group) {
      if (!expr) return null;
      if (expr.type === "Literal") return expr.value;
      if (expr.type === "Column") return this._readCol(ctx, expr.table, expr.name);
      if (expr.type === "Unary") {
        const v = this.evalExpr(expr.expr, ctx, group);
        if (expr.op === "-") return isNull(v) ? null : -Number(v);
        if (expr.op === "NOT") {
          const b = toBool(v);
          return b == null ? null : !b;
        }
      }
      if (expr.type === "Binary") {
        if (expr.op === "AND") {
          const a = toBool(this.evalExpr(expr.left, ctx, group));
          if (a === false) return false;
          const b = toBool(this.evalExpr(expr.right, ctx, group));
          if (a === true && b === true) return true;
          if (a === false || b === false) return false;
          return null;
        }
        if (expr.op === "OR") {
          const a = toBool(this.evalExpr(expr.left, ctx, group));
          if (a === true) return true;
          const b = toBool(this.evalExpr(expr.right, ctx, group));
          if (a === true || b === true) return true;
          if (a === false && b === false) return false;
          return null;
        }
        const l = this.evalExpr(expr.left, ctx, group);
        const r = this.evalExpr(expr.right, ctx, group);
        if (expr.op === "+" || expr.op === "-" || expr.op === "*" || expr.op === "/") {
          if (isNull(l) || isNull(r)) return null;
          const ln = Number(l);
          const rn = Number(r);
          if (expr.op === "+") return ln + rn;
          if (expr.op === "-") return ln - rn;
          if (expr.op === "*") return ln * rn;
          return rn === 0 ? null : ln / rn;
        }
        const c = cmpValues(l, r);
        if (c == null) return null;
        if (expr.op === "=") return c === 0;
        if (expr.op === "!=") return c !== 0;
        if (expr.op === "<") return c < 0;
        if (expr.op === "<=") return c <= 0;
        if (expr.op === ">") return c > 0;
        if (expr.op === ">=") return c >= 0;
      }
      if (expr.type === "Like") {
        const m = likeMatch(this.evalExpr(expr.expr, ctx, group), this.evalExpr(expr.pattern, ctx, group));
        if (m == null) return null;
        return expr.not ? !m : m;
      }
      if (expr.type === "In") {
        const v = this.evalExpr(expr.expr, ctx, group);
        if (isNull(v)) return null;
        let hit = false;
        let sawNull = false;
        for (let i = 0; i < expr.list.length; i++) {
          const x = this.evalExpr(expr.list[i], ctx, group);
          if (isNull(x)) {
            sawNull = true;
            continue;
          }
          if (cmpValues(v, x) === 0) hit = true;
        }
        if (hit) return expr.not ? false : true;
        if (sawNull) return null;
        return expr.not ? true : false;
      }
      if (expr.type === "Between") {
        const v = this.evalExpr(expr.expr, ctx, group);
        const lo = this.evalExpr(expr.low, ctx, group);
        const hi = this.evalExpr(expr.high, ctx, group);
        const c1 = cmpValues(v, lo);
        const c2 = cmpValues(v, hi);
        if (c1 == null || c2 == null) return null;
        const m = c1 >= 0 && c2 <= 0;
        return expr.not ? !m : m;
      }
      if (expr.type === "IsNull") {
        const v = this.evalExpr(expr.expr, ctx, group);
        const m = isNull(v);
        return expr.not ? !m : m;
      }
      if (expr.type === "Func") return this._evalAgg(expr, ctx, group);
      throw new SqlError("无法求值的表达式", 1, 1);
    }
    _evalAgg(expr, ctx, group) {
      if (!group) {
        if (expr.name === "COUNT" && expr.star) return 1;
        const v = expr.args[0] ? this.evalExpr(expr.args[0], ctx, null) : null;
        if (expr.name === "COUNT") return isNull(v) ? 0 : 1;
        return v;
      }
      const rows = group.rows;
      if (expr.name === "COUNT") {
        if (expr.star) return rows.length;
        let n = 0;
        rows.forEach((r) => {
          if (!isNull(this.evalExpr(expr.args[0], r, null))) n += 1;
        });
        return n;
      }
      const nums = [];
      rows.forEach((r) => {
        const v = this.evalExpr(expr.args[0], r, null);
        if (!isNull(v)) nums.push(v);
      });
      if (!nums.length) return null;
      if (expr.name === "SUM") return Math.round(nums.reduce((a, b) => a + Number(b), 0) * 1000) / 1000;
      if (expr.name === "AVG") return Math.round((nums.reduce((a, b) => a + Number(b), 0) / nums.length) * 1000) / 1000;
      if (expr.name === "MIN") return nums.reduce((a, b) => (this._sortCmp(a, b) <= 0 ? a : b));
      if (expr.name === "MAX") return nums.reduce((a, b) => (this._sortCmp(a, b) >= 0 ? a : b));
      throw new SqlError("未知函数 " + expr.name, 1, 1);
    }
    _readCol(ctx, table, name) {
      if (!ctx) throw new SqlError("无法解析列 " + name, 1, 1);
      if (table) {
        const entry = ctx.tables[table.toLowerCase()];
        if (!entry) throw new SqlError("未知表或别名: " + table, 1, 1);
        if (!entry.row) return null;
        const col = this._colName(entry.table, name);
        if (!entry.table.columns.some((c) => c.name === col) && !(col in entry.row)) {
          throw new SqlError("列不存在: " + table + "." + name, 1, 1);
        }
        return entry.row[col];
      }
      const hits = [];
      const seen = Object.create(null);
      (ctx.order || Object.keys(ctx.tables)).forEach((alias) => {
        const entry = ctx.tables[alias];
        if (!entry || seen[entry.alias]) return;
        seen[entry.alias] = 1;
        const col = entry.table.columns.find((c) => c.name.toLowerCase() === name.toLowerCase());
        if (col) hits.push({ entry: entry, col: col.name });
      });
      if (!hits.length) throw new SqlError("列不存在: " + name, 1, 1);
      if (hits.length > 1) throw new SqlError("列名歧义: " + name, 1, 1);
      if (!hits[0].entry.row) return null;
      return hits[0].entry.row[hits[0].col];
    }
    listSchema() {
      return Object.keys(this.tables).map((k) => {
        const t = this.tables[k];
        return {
          name: t.name,
          columns: t.columns.slice(),
          rows: t.rows.length,
          indexes: this.tableIndexes(t.name).map((i) => ({ name: i.name, column: i.column, height: i.tree.height(), order: i.tree.order }))
        };
      });
    }
    getIndex(name) {
      return this.indexes[String(name).toLowerCase()] || null;
    }
    listIndexes() {
      return Object.keys(this.indexes).map((k) => this.indexes[k]);
    }
  }

  function truthy(v) {
    return v === true;
  }
  function defaultAlias(expr) {
    if (expr.type === "Column") return expr.table ? expr.table + "." + expr.name : expr.name;
    if (expr.type === "Func") return expr.name + "(" + (expr.star ? "*" : expr.args.map(defaultAlias).join(", ")) + ")";
    return exprToString(expr);
  }
  function formatLit(v) {
    if (v == null) return "NULL";
    if (typeof v === "string") return "'" + v + "'";
    return String(v);
  }
  function exprToString(expr) {
    if (!expr) return "";
    if (expr.type === "Literal") return formatLit(expr.value);
    if (expr.type === "Column") return expr.table ? expr.table + "." + expr.name : expr.name;
    if (expr.type === "Star") return expr.table ? expr.table + ".*" : "*";
    if (expr.type === "Binary") return "(" + exprToString(expr.left) + " " + expr.op + " " + exprToString(expr.right) + ")";
    if (expr.type === "Unary") return expr.op + " " + exprToString(expr.expr);
    if (expr.type === "Like") return exprToString(expr.expr) + (expr.not ? " NOT" : "") + " LIKE " + exprToString(expr.pattern);
    if (expr.type === "In") return exprToString(expr.expr) + (expr.not ? " NOT" : "") + " IN (" + expr.list.map(exprToString).join(", ") + ")";
    if (expr.type === "Between") return exprToString(expr.expr) + (expr.not ? " NOT" : "") + " BETWEEN " + exprToString(expr.low) + " AND " + exprToString(expr.high);
    if (expr.type === "IsNull") return exprToString(expr.expr) + (expr.not ? " IS NOT NULL" : " IS NULL");
    if (expr.type === "Func") return expr.name + "(" + (expr.star ? "*" : expr.args.map(exprToString).join(", ")) + ")";
    return expr.type;
  }
  function astToTree(node) {
    if (node == null) return null;
    if (Array.isArray(node)) return node.map(astToTree);
    if (typeof node !== "object") return node;
    const out = {};
    Object.keys(node).forEach((k) => {
      if (k === "tree") return;
      out[k] = astToTree(node[k]);
    });
    return out;
  }
  function nowMs() {
    if (typeof performance !== "undefined" && performance.now) return performance.now();
    return Date.now();
  }
  function toCSV(columns, rows) {
    const esc = (v) => {
      if (v == null) return "";
      const s = String(v);
      if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    };
    const lines = [columns.map(esc).join(",")];
    rows.forEach((r) => {
      lines.push(columns.map((c) => esc(r[c])).join(","));
    });
    return lines.join("\n");
  }

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedDemo(db) {
    db.exec("CREATE TABLE users (id INTEGER, name TEXT, city TEXT, age INTEGER, vip INTEGER)");
    db.exec("CREATE TABLE products (id INTEGER, name TEXT, category TEXT, price REAL)");
    db.exec("CREATE TABLE orders (id INTEGER, user_id INTEGER, product_id INTEGER, amount REAL, qty INTEGER, created TEXT)");
    const cities = ["北京", "上海", "广州", "深圳", "杭州", "成都", "武汉", "南京"];
    const cats = ["数码", "家居", "食品", "服饰", "图书"];
    const rnd = mulberry32(82);
    const userVals = [];
    for (let i = 1; i <= 200; i++) {
      const city = cities[Math.floor(rnd() * cities.length)];
      const age = 18 + Math.floor(rnd() * 48);
      const vip = rnd() > 0.72 ? 1 : 0;
      userVals.push("(" + i + ", '用户" + String(i).padStart(3, "0") + "', '" + city + "', " + age + ", " + vip + ")");
    }
    db.exec("INSERT INTO users (id, name, city, age, vip) VALUES " + userVals.join(","));
    const prodVals = [];
    for (let i = 1; i <= 40; i++) {
      const cat = cats[i % cats.length];
      const price = Math.round((20 + rnd() * 480) * 100) / 100;
      prodVals.push("(" + i + ", '商品" + String(i).padStart(2, "0") + "', '" + cat + "', " + price + ")");
    }
    db.exec("INSERT INTO products (id, name, category, price) VALUES " + prodVals.join(","));
    const orderVals = [];
    for (let i = 1; i <= 400; i++) {
      const uid = 1 + Math.floor(rnd() * 200);
      const pid = 1 + Math.floor(rnd() * 40);
      const qty = 1 + Math.floor(rnd() * 5);
      const amount = Math.round((30 + rnd() * 470) * 100) / 100;
      const month = 1 + Math.floor(rnd() * 12);
      const day = 1 + Math.floor(rnd() * 28);
      const created = "2026-" + String(month).padStart(2, "0") + "-" + String(day).padStart(2, "0");
      orderVals.push("(" + i + ", " + uid + ", " + pid + ", " + amount + ", " + qty + ", '" + created + "')");
    }
    db.exec("INSERT INTO orders (id, user_id, product_id, amount, qty, created) VALUES " + orderVals.join(","));
    db.exec("CREATE INDEX idx_users_id ON users(id)");
    db.exec("CREATE INDEX idx_orders_amount ON orders(amount)");
    return db;
  }

  const api = {
    SqlError: SqlError,
    Lexer: Lexer,
    Parser: Parser,
    parseSQL: parseSQL,
    BPlusTree: BPlusTree,
    Database: Database,
    seedDemo: seedDemo,
    exprToString: exprToString,
    astToTree: astToTree,
    toCSV: toCSV
  };

  root.MiniSQL = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
