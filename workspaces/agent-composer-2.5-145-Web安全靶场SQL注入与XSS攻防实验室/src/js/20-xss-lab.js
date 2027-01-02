(function () {
  "use strict";

  const WSR = window.WebSecRange;

  const DANGER = [
    /<script\b/i,
    /on\w+\s*=/i,
    /javascript:/i,
    /<img\b/i,
    /<svg\b/i,
    /<iframe\b/i,
  ];

  function detectDanger(input) {
    return DANGER.filter((re) => re.test(input)).map((re) => re.source);
  }

  function sandboxSimulate(input, sinkName) {
    const hits = detectDanger(input);
    if (!hits.length) return { triggered: false, hits: [] };
    return {
      triggered: true,
      hits,
      modal: {
        title: "模拟脚本触发（教学沙盒）",
        body: `检测到危险 Sink 写入轨迹：${sinkName}。若在生产环境，攻击者可窃取 Cookie 或篡改页面。此处仅模拟，不执行真实脚本。`,
        fauxCookie: "document.cookie → intercepted (simulated)",
      },
    };
  }

  function renderReflect(q) {
    const sb = WSR.state.sandbox;
    const patched = WSR.isPatchedMode();
    const badUi = sb.badFix === "disable-button";

    let outHtml;
    let sinkTrace;
    const raw = q;

    if (patched && sb.xssTextOnly) {
      outHtml = null;
      sinkTrace = [{ sink: "textContent", value: q, safe: true }];
    } else if (patched && sb.xssEscape) {
      outHtml = WSR.escapeHTML(q);
      sinkTrace = [{ sink: "innerHTML (escaped)", value: outHtml, safe: true }];
    } else {
      outHtml = q;
      sinkTrace = [{ sink: "innerHTML", value: q, safe: false }];
    }

    let sim = sandboxSimulate(q, "innerHTML (#search-results)");
    let cspReports = [];
    if (patched && (sb.xssEscape || sb.xssTextOnly)) {
      sim = { triggered: false, hits: [] };
    } else if (patched && sb.xssCsp && sim.triggered) {
      cspReports.push({
        violated: "script-src 'self'",
        blocked: raw.slice(0, 120),
      });
      sim = { triggered: false, hits: sim.hits };
    }

    WSR.setXray({
      request: { method: "GET", path: "/range/xss/search", query: { q } },
      response: { status: 200 },
      sink: sinkTrace,
      codeCompare: {
        vuln: "results.innerHTML = query;",
        patched: "results.textContent = query; // or escapeHTML(query)",
      },
      alerts: sim.triggered
        ? [{ level: "crit", text: "反射型 XSS：未编码 HTML 注入搜索结果" }]
        : cspReports.length
          ? [{ level: "info", text: "CSP 拦截内联脚本（模拟报告已写入控制台）" }]
          : [],
    });

    WSR.pushAudit({
      action: "xss-reflect",
      payload: q.slice(0, 80),
      status: 200,
      summary: sim.triggered ? "sink-danger" : "safe-render",
    });

    if (detectDanger(q).length) WSR.recordAttack("xss", { type: "reflect", q });

    if (badUi) {
      return {
        ok: false,
        disabled: true,
        html: "<p class=\"muted\">前端按钮被禁用 — 误修示范（仍可构造请求）</p>",
        sim: sandboxSimulate(q, "bypass-ui"),
        cspReports,
        safeHtml: WSR.escapeHTML(q),
        useText: sb.xssTextOnly,
      };
    }

    return {
      ok: true,
      html: outHtml,
      sim,
      cspReports,
      safeHtml: WSR.escapeHTML(q),
      useText: sb.xssTextOnly,
      raw,
    };
  }

  function renderStore(text) {
    const sb = WSR.state.sandbox;
    const patched = WSR.isPatchedMode();
    const entry = { id: sb.board.length + 1, user: sb.session.username, text, ts: new Date().toISOString().slice(0, 10) };

    if (!(patched && (sb.xssEscape || sb.xssTextOnly))) {
      sb.board.push(entry);
      WSR.persistBoard();
    } else if (sb.xssTextOnly) {
      entry.text = text;
      sb.board.push(entry);
      WSR.persistBoard();
    } else {
      entry.text = text;
      sb.board.push({ ...entry, text });
      WSR.persistBoard();
    }

    const posts = sb.board.map((p) => {
      const body =
        patched && sb.xssEscape
          ? WSR.escapeHTML(p.text)
          : patched && sb.xssTextOnly
            ? p.text
            : p.text;
      return { ...p, render: body, textOnly: !!(patched && sb.xssTextOnly) };
    });

    const sim = sandboxSimulate(text, "innerHTML (#board)");
    WSR.setXray({
      request: { method: "POST", path: "/range/xss/board", body: { text } },
      response: { status: 201 },
      sink: posts.slice(-1).map((p) => ({
        sink: p.textOnly ? "textContent" : "innerHTML",
        value: p.text,
        safe: patched && (sb.xssEscape || sb.xssTextOnly),
      })),
      codeCompare: {
        vuln: "board.innerHTML += renderComment(req.body);",
        patched: "el.textContent = req.body;",
      },
      alerts: sim.triggered ? [{ level: "crit", text: "存储型 XSS：持久化危险 HTML" }] : [],
    });

    WSR.pushAudit({
      action: "xss-store",
      payload: text.slice(0, 80),
      status: 201,
      summary: sim.triggered ? "stored-danger" : "stored-safe",
    });

    if (detectDanger(text).length) WSR.recordAttack("xss", { type: "store", text });

    return {
      ok: true,
      posts,
      sim,
      hasFlag: sb.board.some((p) => p.text.includes(WSR.FLAGS.xss)),
    };
  }

  function boardHtml() {
    const sb = WSR.state.sandbox;
    const patched = WSR.isPatchedMode();
    return sb.board
      .map((p) => {
        let content;
        if (patched && sb.xssTextOnly) content = { type: "text", v: p.text };
        else if (patched && sb.xssEscape) content = { type: "html", v: WSR.escapeHTML(p.text) };
        else content = { type: "html", v: p.text };
        return { ...p, content };
      })
      .reverse();
  }

  WSR.labs = WSR.labs || {};
  WSR.labs.xss = {
    renderReflect,
    renderStore,
    boardHtml,
    detectDanger,
    sandboxSimulate,
    addressPath: "/range/xss/search",
    addressStore: "/range/xss/board",
  };
})();