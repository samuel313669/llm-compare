(function () {
  "use strict";

  const WSR = window.WebSecRange;

  const SCHEMA = {
    users: ["id", "username", "password", "role", "email"],
    products: ["id", "name", "price", "sku", "stock"],
    orders: ["id", "user_id", "product_id", "qty", "total"],
    secrets: ["id", "label", "flag", "access_level"],
  };

  const DATA = {
    users: [
      { id: 1, username: "alice", password: "alice123", role: "employee", email: "alice@corp.local" },
      { id: 2, username: "bob", password: "bob456", role: "employee", email: "bob@corp.local" },
      { id: 3, username: "admin", password: "n0t4u!", role: "admin", email: "root@corp.local" },
    ],
    products: [
      { id: 1, name: "机械键盘", price: 599, sku: "KB-01", stock: 40 },
      { id: 2, name: "安全课程券", price: 199, sku: "SEC-02", stock: 200 },
      { id: 3, name: "CTF 徽章", price: 49, sku: "CTF-03", stock: 500 },
    ],
    orders: [
      { id: 101, user_id: 1, product_id: 1, qty: 1, total: 599 },
      { id: 102, user_id: 2, product_id: 2, qty: 2, total: 398 },
    ],
    secrets: [
      { id: 1, label: "public_banner", flag: "WELCOME", access_level: 0 },
      { id: 9, label: "vault", flag: WSR.FLAGS.sqli, access_level: 99 },
    ],
  };

  function freshDb() {
    return WSR.cloneDeep(DATA);
  }

  function stripSqlComments(sql) {
    let out = "";
    let i = 0;
    let inStr = false;
    let q = "";
    while (i < sql.length) {
      const ch = sql[i];
      if (inStr) {
        out += ch;
        if (ch === q && sql[i - 1] !== "\\") inStr = false;
        i++;
        continue;
      }
      if (ch === "'" || ch === '"') {
        inStr = true;
        q = ch;
        out += ch;
        i++;
        continue;
      }
      if (ch === "-" && sql[i + 1] === "-") break;
      out += ch;
      i++;
    }
    return out.trim();
  }

  function parseStringLiterals(sql) {
    const parts = [];
    let i = 0;
    let buf = "";
    while (i < sql.length) {
      const ch = sql[i];
      if (ch === "'") {
        if (buf) parts.push({ t: "code", v: buf });
        buf = "";
        i++;
        let lit = "";
        while (i < sql.length) {
          if (sql[i] === "'" && sql[i + 1] === "'") {
            lit += "'";
            i += 2;
            continue;
          }
          if (sql[i] === "'") {
            i++;
            break;
          }
          lit += sql[i++];
        }
        parts.push({ t: "str", v: lit });
        continue;
      }
      buf += ch;
      i++;
    }
    if (buf) parts.push({ t: "code", v: buf });
    return parts;
  }

  function highlightSql(sql) {
    const parts = parseStringLiterals(sql);
    return parts
      .map((p) => {
        if (p.t === "str") {
          return `<span class="sql-lit">'${WSR.escapeHTML(p.v)}'</span>`;
        }
        let code = WSR.escapeHTML(p.v);
        code = code.replace(
          /\b(SELECT|FROM|WHERE|AND|OR|UNION|INSERT|UPDATE|DELETE|ORDER|BY|LIMIT|NULL|LIKE)\b/gi,
          '<span class="sql-kw">$1</span>'
        );
        code = code.replace(/(\?)/g, '<span class="sql-bind">?</span>');
        return `<span class="sql-code">${code}</span>`;
      })
      .join("");
  }

  function normalize(sql) {
    return stripSqlComments(sql).replace(/\s+/g, " ").trim();
  }

  function tokenizeWhere(where, row) {
    const tokens = [];
    let i = 0;
    const s = where.trim();
    while (i < s.length) {
      if (s[i] === " ") {
        i++;
        continue;
      }
      if (s.slice(i, i + 3).toUpperCase() === "AND") {
        tokens.push({ t: "AND" });
        i += 3;
        continue;
      }
      if (s.slice(i, i + 2).toUpperCase() === "OR") {
        tokens.push({ t: "OR" });
        i += 2;
        continue;
      }
      if (s[i] === "(") {
        tokens.push({ t: "LP" });
        i++;
        continue;
      }
      if (s[i] === ")") {
        tokens.push({ t: "RP" });
        i++;
        continue;
      }
      if (s[i] === "'") {
        i++;
        let lit = "";
        while (i < s.length && s[i] !== "'") lit += s[i++];
        if (s[i] === "'") i++;
        tokens.push({ t: "STR", v: lit });
        continue;
      }
      const m = s.slice(i).match(/^([a-zA-Z_][\w]*|<>|=|<=|>=|!=|<|>)/);
      if (m) {
        const w = m[1];
        if (w === "=") tokens.push({ t: "EQ" });
        else if (["<>", "!=", "<", ">", "<=", ">="].includes(w)) tokens.push({ t: "CMP", op: w });
        else tokens.push({ t: "ID", v: w });
        i += w.length;
        continue;
      }
      i++;
    }
    return tokens;
  }

  function resolveCol(id, row) {
    if (Object.prototype.hasOwnProperty.call(row, id)) return String(row[id]);
    return id;
  }

  function evalWhere(where, row) {
    const tokens = tokenizeWhere(where, row);
    let pos = 0;

    function peek() {
      return tokens[pos];
    }
    function eat() {
      return tokens[pos++];
    }

    function parseExpr() {
      let val = parseTerm();
      while (peek() && peek().t === "OR") {
        eat();
        const rhs = parseTerm();
        val = val || rhs;
      }
      return val;
    }

    function parseTerm() {
      let val = parseFactor();
      while (peek() && peek().t === "AND") {
        eat();
        const rhs = parseFactor();
        val = val && rhs;
      }
      return val;
    }

    function parseFactor() {
      const t = peek();
      if (t && t.t === "LP") {
        eat();
        const inner = parseExpr();
        if (peek() && peek().t === "RP") eat();
        return inner;
      }
      let leftVal;
      const leftTok = eat();
      if (!leftTok) return false;
      if (leftTok.t === "ID") leftVal = resolveCol(leftTok.v, row);
      else if (leftTok.t === "STR") leftVal = leftTok.v;
      else return false;
      const eq = eat();
      const rightTok = eat();
      if (!eq || !rightTok) return false;
      if (eq.t !== "EQ" && eq.t !== "CMP") return false;
      let rightVal = rightTok.t === "STR" ? rightTok.v : resolveCol(rightTok.v, row);
      if (eq.t === "EQ") return leftVal === rightVal;
      if (eq.op === "<>") return leftVal !== rightVal;
      return false;
    }

    try {
      return !!parseExpr();
    } catch (_) {
      return false;
    }
  }

  function loginVuln(db, username, password) {
    const sql = `SELECT * FROM users WHERE username = '${username}' AND password = '${password}'`;
    const norm = normalize(sql);
    const wm = norm.match(/WHERE\s+(.+)$/i);
    const where = wm ? wm[1] : "";
    const rows = db.users.filter((row) => evalWhere(where, row));
    return { sql, rows, where };
  }

  function loginPatched(username, password) {
    const sql = "SELECT * FROM users WHERE username = ? AND password = ?";
    const rows = DATA.users.filter((r) => r.username === username && r.password === password);
    return { sql, binds: [username, password], rows };
  }

  function searchVuln(db, term) {
    const sql = `SELECT * FROM products WHERE name LIKE '%${term}%'`;
    const rows = db.products.filter((p) => p.name.toLowerCase().includes(term.toLowerCase()));
    return { sql, rows };
  }

  function searchPatched(term) {
    const sql = "SELECT * FROM products WHERE name LIKE ?";
    const pattern = `%${term}%`;
    const rows = DATA.products.filter((p) => p.name.toLowerCase().includes(term.toLowerCase()));
    return { sql, binds: [pattern], rows };
  }

  function unionSelect(db, sql) {
    const norm = normalize(sql);
    const m = norm.match(/UNION\s+SELECT\s+(.+?)\s+FROM\s+(\w+)/i);
    if (!m) return { rows: [], error: "malformed union" };
    const table = m[2].toLowerCase();
    if (!SCHEMA[table]) return { rows: [], error: "unknown table" };
    const parts = m[1].split(",").map((s) => s.trim());
    const out = [];
    for (const row of db[table]) {
      const mapped = {};
      parts.forEach((p, idx) => {
        const key = SCHEMA[table][idx] || `c${idx}`;
        const col = p.replace(/['"]/g, "");
        if (/^null$/i.test(col)) mapped[key] = null;
        else if (Object.prototype.hasOwnProperty.call(row, col)) mapped[key] = row[col];
        else mapped[key] = row[SCHEMA[table][idx]] ?? col;
      });
      out.push(mapped);
    }
    return { rows: out, table };
  }

  function tryBlackSqli(sql) {
    // 故意不完整的误修：只拦小写 select/script，可被 UNION SELECT 绕过
    return sql.includes("select") || sql.includes("script");
  }

  function executeRawSearch(db, rawSql) {
    const norm = normalize(rawSql);
    if (/UNION\s+SELECT/i.test(norm)) {
      return { sql: norm, ...unionSelect(db, norm) };
    }
    const m = norm.match(/LIKE\s+'%([^']*)%'/i);
    const term = m ? m[1] : "";
    return searchVuln(db, term);
  }

  WSR.sqli = {
    SCHEMA,
    DATA,
    freshDb,
    highlightSql,
    normalize,
    loginVuln,
    loginPatched,
    searchVuln,
    searchPatched,
    unionSelect,
    tryBlackSqli,
    executeRawSearch,
    buildLogin(username, password, patched, badFix) {
      if (badFix === "blacklist" && (WSR.sqli.tryBlackSqli(username) || WSR.sqli.tryBlackSqli(password))) {
        return { blocked: true, sql: "/* blacklist blocked */", rows: [], reason: "关键词黑名单误修" };
      }
      if (patched) return { ...loginPatched(username, password), blocked: false };
      return { ...loginVuln(freshDb(), username, password), blocked: false };
    },
    buildSearch(term, patched, rawSql, badFix) {
      const check = `${term} ${rawSql || ""}`;
      if (badFix === "blacklist" && tryBlackSqli(check)) {
        return { blocked: true, sql: "/* blacklist blocked */", rows: [], reason: "关键词黑名单误修" };
      }
      if (!patched && rawSql && /UNION\s+SELECT/i.test(rawSql)) {
        const db = freshDb();
        const u = executeRawSearch(db, rawSql);
        return { ...u, blocked: false, union: true };
      }
      if (patched) return { ...searchPatched(term), blocked: false };
      return { ...searchVuln(freshDb(), term), blocked: false };
    },
  };
})();