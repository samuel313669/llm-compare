(function () {
  "use strict";

  const WSR = window.WebSecRange;

  function cookieHeader() {
    const sb = WSR.state.sandbox;
    const same = sb.cookieAttrs.SameSite || "Lax";
    return { Cookie: `SESSION=${sb.cookies.SESSION}`, SameSite: same };
  }

  function runTransfer({ to, amount, fromOrigin, csrfToken, auto }) {
    const sb = WSR.state.sandbox;
    const patched = WSR.isPatchedMode();
    const amt = Number(amount) || 0;
    const alerts = [];
    let status = 200;
    let ok = false;

    const carriesCookie = true;
    const originOk = !patched || !sb.originCheck || fromOrigin === "bank.local";
    const tokenOk = !patched || !sb.csrfEnabled || csrfToken === sb.session.csrfToken;
    const sameSiteBlock =
      patched && sb.cookieAttrs.SameSite === "Strict" && fromOrigin === "evil.local";

    if (sameSiteBlock) {
      status = 403;
      alerts.push({ level: "info", text: "SameSite=Strict：跨站请求未携带有效会话" });
    } else if (!originOk) {
      status = 403;
      alerts.push({ level: "warn", text: "Origin 校验失败" });
    } else if (!tokenOk) {
      status = 403;
      alerts.push({ level: "warn", text: "CSRF Token 不匹配" });
    } else if (amt <= 0 || amt > sb.balances.Alice) {
      status = 400;
    } else if (sb.badFix === "disable-button" && auto) {
      status = 403;
      alerts.push({ level: "warn", text: "仅禁用按钮无法阻止自动表单提交" });
    } else {
      sb.balances.Alice -= amt;
      sb.balances[to] = (sb.balances[to] || 0) + amt;
      const row = {
        id: sb.txLog.length + 1,
        from: "Alice",
        to,
        amount: amt,
        via: fromOrigin,
        auto: !!auto,
        ts: new Date().toISOString(),
      };
      sb.txLog.unshift(row);
      ok = true;
      if (fromOrigin === "evil.local") {
        WSR.recordAttack("csrf", { to, amount: amt, fromOrigin, auto });
        if (amt >= 100 && !patched) alerts.push({ level: "crit", text: "CSRF 转账成功 — 会话 Cookie 被自动携带" });
      }
    }

    WSR.setXray({
      request: {
        method: "POST",
        path: "/range/csrf/transfer",
        headers: {
          ...cookieHeader(),
          Origin: fromOrigin,
          "X-CSRF-Token": csrfToken || "(missing)",
        },
        body: { to, amount: amt },
      },
      response: {
        status,
        headers: {
          "Set-Cookie": `SESSION=${sb.cookies.SESSION}; SameSite=${sb.cookieAttrs.SameSite}`,
          "X-CSRF-Token": sb.session.csrfToken,
        },
      },
      codeCompare: {
        vuln: "if (session) transfer(body); // 无 Token/Origin 校验",
        patched: "assert(token===session.csrf && origin===bank.host);",
      },
      alerts,
    });

    WSR.pushAudit({
      action: "csrf-transfer",
      payload: `${fromOrigin} → ${to} $${amt}`,
      status,
      summary: ok ? "debited" : "blocked",
    });

    const flagUnlock = ok && fromOrigin === "evil.local" && amt >= 500;
    return {
      ok,
      status,
      balances: { ...sb.balances },
      txLog: sb.txLog.slice(),
      flagUnlock,
      flag: WSR.FLAGS.csrf,
    };
  }

  WSR.labs = WSR.labs || {};
  WSR.labs.csrf = {
    runTransfer,
    addressBank: "/range/csrf/bank",
    addressEvil: "/evil.local/offer",
  };
})();