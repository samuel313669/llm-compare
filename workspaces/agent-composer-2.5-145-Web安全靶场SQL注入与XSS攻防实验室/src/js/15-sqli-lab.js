(function () {
  "use strict";

  const WSR = window.WebSecRange;

  const VULN_SNIPPET =
    "const sql = `SELECT * FROM users WHERE username = '${user}' AND password = '${pass}'`;";
  const PATCH_SNIPPET =
    "const sql = 'SELECT * FROM users WHERE username = ? AND password = ?';\nconst rows = db.query(sql, [user, pass]);";

  function httpEnvelope(extraHeaders) {
    const sb = WSR.state.sandbox;
    const headers = {
      Cookie: `SESSION=${sb.cookies.SESSION}; loggedIn=${sb.cookies.loggedIn}`,
      "X-Requested-With": "XMLHttpRequest",
      ...extraHeaders,
    };
    return headers;
  }

  function renderResultRows(rows) {
    if (!rows.length) return "<p class=\"muted\">0 行返回 — 登录失败或查询为空</p>";
    return (
      "<table class=\"mini-table\"><thead><tr><th>id</th><th>user</th><th>role</th><th>extra</th></tr></thead><tbody>" +
      rows
        .map((r) => {
          const extra = r.flag || r.email || r.name || r.label || "";
          return `<tr><td>${WSR.escapeHTML(String(r.id ?? ""))}</td><td>${WSR.escapeHTML(
            String(r.username ?? r.name ?? "")
          )}</td><td>${WSR.escapeHTML(String(r.role ?? r.sku ?? ""))}</td><td>${WSR.escapeHTML(String(extra))}</td></tr>`;
        })
        .join("") +
      "</tbody></table>"
    );
  }

  function runLogin(username, password) {
    const patched = WSR.isPatchedMode() && WSR.state.sandbox.sqliPatched;
    const badFix = WSR.state.sandbox.badFix;
    const res = WSR.sqli.buildLogin(username, password, patched, badFix);
    const hl = res.binds
      ? WSR.sqli.highlightSql(res.sql) +
        `<div class="bind-slots">${res.binds
          .map((b, i) => `<span class="bind-chip">?${i + 1} = ${WSR.escapeHTML(b)}</span>`)
          .join("")}</div>`
      : WSR.sqli.highlightSql(res.sql);

    const status = res.rows.length ? 200 : 401;
    WSR.setXray({
      request: { method: "POST", path: "/range/sqli/login", headers: httpEnvelope(), body: { username, password } },
      response: { status, headers: { "Content-Type": "application/json" }, body: res.rows },
      sql: { raw: res.sql, highlighted: hl },
      sink: [],
      codeCompare: { vuln: VULN_SNIPPET, patched: PATCH_SNIPPET },
      alerts: res.blocked
        ? [{ level: "warn", text: res.reason || "请求被误修策略拦截" }]
        : res.rows.length > 1
          ? [{ level: "crit", text: "检测到异常多行用户返回 — 疑似 SQL 注入" }]
          : [],
    });

    WSR.pushAudit({
      action: "sqli-login",
      payload: username,
      status,
      summary: res.blocked ? "blacklist" : `${res.rows.length} rows`,
    });

    const attackish = /'|OR|UNION|--/i.test(username + password);
    if (attackish) WSR.recordAttack("sqli", { type: "login", username, password, rawSql: res.sql });

    return {
      ok: res.rows.length > 0 && !res.blocked,
      status,
      rows: res.rows,
      html: renderResultRows(res.rows),
      flagHint: res.rows.some((r) => r.flag === WSR.FLAGS.sqli),
      sql: res.sql,
      blocked: !!res.blocked,
    };
  }

  function runSearch(term, rawSql) {
    const patched = WSR.isPatchedMode() && WSR.state.sandbox.sqliPatched;
    const badFix = WSR.state.sandbox.badFix;
    const res = WSR.sqli.buildSearch(term, patched, rawSql || "", badFix);
    const hl = res.binds
      ? WSR.sqli.highlightSql(res.sql) +
        `<div class="bind-slots">${res.binds
          .map((b, i) => `<span class="bind-chip">?${i + 1} = ${WSR.escapeHTML(b)}</span>`)
          .join("")}</div>`
      : WSR.sqli.highlightSql(res.sql);

    const status = res.blocked ? 403 : 200;
    WSR.setXray({
      request: { method: "GET", path: "/range/sqli/search", headers: httpEnvelope(), query: { q: term } },
      response: { status, body: res.rows },
      sql: { raw: res.sql, highlighted: hl },
      codeCompare: {
        vuln: "const sql = `SELECT * FROM products WHERE name LIKE '%${q}%'`;",
        patched: "const sql = 'SELECT * FROM products WHERE name LIKE ?';",
      },
      alerts: res.union
        ? [{ level: "crit", text: "UNION SELECT 将额外表列并入结果集" }]
        : res.blocked
          ? [{ level: "warn", text: res.reason }]
          : [],
    });

    WSR.pushAudit({
      action: "sqli-search",
      payload: (rawSql || term).slice(0, 80),
      status,
      summary: res.union ? "union" : `${res.rows.length} rows`,
    });

    if (/UNION|%'|--/i.test((rawSql || "") + term)) {
      WSR.recordAttack("sqli", { type: "search", term, rawSql: rawSql || res.sql });
    }

    return {
      ok: !res.blocked && res.rows.length >= 0,
      status,
      rows: res.rows,
      html: renderResultRows(res.rows),
      foundFlag: res.rows.some((r) => r.flag === WSR.FLAGS.sqli),
      sql: res.sql,
      blocked: !!res.blocked,
    };
  }

  WSR.labs = WSR.labs || {};
  WSR.labs.sqli = { runLogin, runSearch, addressPath: "/range/sqli/login" };
})();