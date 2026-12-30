(function () {
  "use strict";

  const WSR = window.WebSecRange;

  const HINTS = {
    sqli: [
      "尝试在登录框用户名处闭合单引号，构造永真条件。",
      "商品搜索框可拼接 UNION SELECT，把 secrets 表的 flag 列并入结果。",
      "单行注释 -- 可截断后续 SQL。修复模式观察 ? 占位符绑定。",
    ],
    xss: [
      "反射型：在搜索框输入 HTML 标签观察右侧 innerHTML Sink。",
      "存储型：留言板内容会写入 localStorage 模拟持久化。",
      "开启 CSP 后查看控制台模拟 violation 报告。",
    ],
    csrf: [
      "在 Evil Site 预览发起跨站转账，观察 Cookie 是否随请求发送。",
      "大额转账成功后可从响应流水找到 Flag 线索。",
      "依次打开 CSRF Token、SameSite=Strict、Origin 校验观察拦截。",
    ],
    idor: [
      "修改地址栏 id=1002 查看他人薪酬条。",
      "id=1000 为管理员记录，脆弱模式可直接读取。",
      "修复后切换 UUID 模式，降低可枚举性。",
    ],
  };

  const PAYLOADS = {
    sqli: {
      login: "' OR '1'='1'-- ",
      search: "%' UNION SELECT id,label,flag,access_level FROM secrets-- ",
    },
    xss: {
      reflect: "<img src=x onerror=alert(1)>",
      store: "<b>打卡</b><" + "script>/* " + WSR.FLAGS.xss + " */<" + "/script>",
    },
    csrf: { amount: 800, to: "Mallory" },
    idor: { id: "1000" },
  };

  function submitFlag(lab, text) {
    const expected = WSR.FLAGS[lab];
    const ok = text.trim() === expected;
    if (ok) WSR.state.sandbox.flagsUnlocked[lab] = true;
    WSR.pushAudit({
      action: "flag-submit",
      payload: text.slice(0, 40),
      status: ok ? 200 : 403,
      summary: ok ? "flag-ok" : "flag-miss",
    });
    return { ok, lab, progress: WSR.progress() };
  }

  function applyBadFix(kind) {
    WSR.state.sandbox.badFix = kind;
    WSR.pushAudit({ action: "bad-fix", payload: kind, status: 200, summary: "misfix-demo" });
    return kind;
  }

  function tryUnlockFromLab(lab, detail) {
    if (detail && detail.foundFlag) WSR.state.sandbox.flagsUnlocked.sqli = true;
    if (detail && detail.flagHint) WSR.state.sandbox.flagsUnlocked.sqli = true;
    if (detail && detail.hasFlag) WSR.state.sandbox.flagsUnlocked.xss = true;
    if (detail && detail.flagUnlock) WSR.state.sandbox.flagsUnlocked.csrf = true;
    if (detail && detail.foundFlag && lab === "idor") WSR.state.sandbox.flagsUnlocked.idor = true;
  }

  WSR.ctf = { HINTS, PAYLOADS, submitFlag, applyBadFix, tryUnlockFromLab };
})();