(function () {
  "use strict";

  const WSR = window.WebSecRange;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const LAB_LABELS = {
    sqli: "SQL 注入",
    xss: "XSS",
    csrf: "CSRF",
    idor: "IDOR",
  };

  function applyPatchedDefaults() {
    const sb = WSR.state.sandbox;
    if (WSR.isPatchedMode()) {
      sb.sqliPatched = true;
      if (!sb._userTouchedXss) {
        sb.xssEscape = true;
        sb.xssTextOnly = false;
      }
      sb.csrfEnabled = true;
      sb.originCheck = true;
      sb.cookieAttrs.SameSite = "Strict";
    } else {
      sb.sqliPatched = false;
      sb.csrfEnabled = false;
      sb.originCheck = false;
      sb.cookieAttrs.SameSite = "Lax";
    }
  }

  function setMode(mode) {
    WSR.state.mode = mode === "patched" ? "patched" : "vulnerable";
    applyPatchedDefaults();
    $("#modeToggle").checked = WSR.isPatchedMode();
    renderChrome();
    renderLab();
    paintXray();
    updateProgressUi();
  }

  function setLab(lab) {
    if (!WSR.LAB_IDS.includes(lab)) return;
    WSR.state.lab = lab;
    WSR.state.sandbox.badFix = null;
    renderTabs();
    renderLab();
    renderChrome();
    paintXray();
  }

  function renderTabs() {
    const root = $("#labTabs");
    root.innerHTML = "";
    WSR.LAB_IDS.forEach((id) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lab-tab" + (WSR.state.lab === id ? " active" : "");
      if (WSR.state.sandbox.defenseVerified[id]) btn.classList.add("verified");
      btn.dataset.lab = id;
      btn.innerHTML = `${LAB_LABELS[id]}<span class="def-badge"></span>`;
      btn.addEventListener("click", () => setLab(id));
      root.appendChild(btn);
    });
  }

  function renderChrome() {
    const lab = WSR.state.lab;
    const path =
      (WSR.labs[lab] && (WSR.labs[lab].addressPath || WSR.labs[lab].addressBank)) || "/range";
    let addr = path;
    if (lab === "idor") {
      const id = WSR.labs.idor.currentAddressId();
      addr = `${path}?id=${id}`;
    }
    $("#addrBar").value = addr;
    $("#userBadge").textContent = `${WSR.state.sandbox.session.username} · uid ${WSR.state.sandbox.session.userId}`;
    $("#cookieBadge").textContent = `SESSION=${WSR.state.sandbox.cookies.SESSION.slice(0, 18)}…`;
    $("#modePill").textContent = WSR.isPatchedMode() ? "PATCHED" : "VULNERABLE";
    $("#modePill").classList.toggle("safe", WSR.isPatchedMode());
    document.documentElement.style.setProperty("--left-w", `${WSR.state.paneRatio * 100}%`);
  }

  function paintXray() {
    const xr = WSR.state.xray;
    $("#xrayRequest").textContent = JSON.stringify(xr.request || {}, null, 2);
    $("#xrayResponse").textContent = JSON.stringify(xr.response || {}, null, 2);
    $("#xrayMidTitle").textContent =
      WSR.state.lab === "xss" ? "DOM Sink 轨迹" : WSR.state.lab === "csrf" ? "会话 / 报文透视" : "SQL 透视";
    if (WSR.state.lab === "xss" && xr.sink && xr.sink.length) {
      $("#xraySql").textContent = xr.sink.map((s) => `${s.sink}: ${s.value}`).join("\n");
    } else {
      $("#xraySql").innerHTML = xr.sql && xr.sql.highlighted ? xr.sql.highlighted : "—";
    }
    $("#codeVuln").textContent = (xr.codeCompare && xr.codeCompare.vuln) || "";
    $("#codeSafe").textContent = (xr.codeCompare && xr.codeCompare.patched) || "";
    const al = $("#alertList");
    al.innerHTML = "";
    (xr.alerts || []).forEach((a) => {
      const li = document.createElement("li");
      li.className = a.level === "crit" ? "crit" : a.level === "warn" ? "warn" : "";
      li.textContent = a.text;
      al.appendChild(li);
    });
    paintAudit();
  }

  function paintAudit() {
    const box = $("#auditLog");
    box.innerHTML = WSR.state.sandbox.audit
      .slice(0, 30)
      .map(
        (r) =>
          `<div class="audit-line">${WSR.escapeHTML(r.ts.slice(11, 19))} · ${WSR.escapeHTML(r.lab)} · ${WSR.escapeHTML(
            r.action || ""
          )} · ${WSR.escapeHTML(String(r.status || ""))} · ${WSR.escapeHTML(r.summary || r.payload || "")}</div>`
      )
      .join("");
  }

  function updateProgressUi() {
    const p = WSR.progress();
    $("#flagProgress").textContent = `Flags ${p.flags}/4`;
    $("#patchProgress").textContent = `Patched ${p.patched}/4`;
    renderTabs();
  }

  function showXssModal(sim) {
    if (!sim || !sim.triggered) return;
    $("#xssModalTitle").textContent = sim.modal.title;
    $("#xssModalBody").textContent = sim.modal.body;
    $("#xssModalCookie").textContent = sim.modal.fauxCookie;
    const dlg = $("#xssModal");
    if (typeof dlg.showModal === "function") dlg.showModal();
  }

  function playUnlockFx() {
    const fx = $("#unlockFx");
    fx.hidden = false;
    fx.textContent = "Flag unlocked";
    setTimeout(() => {
      fx.hidden = true;
    }, 1200);
  }

  function renderLabControls() {
    const box = $("#labControls");
    box.innerHTML = "";
    const lab = WSR.state.lab;
    const sb = WSR.state.sandbox;

    if (lab === "sqli") {
      box.innerHTML = `<label><input type="checkbox" id="ctlSqliPatch" ${sb.sqliPatched ? "checked" : ""} /> 参数化查询 (?)</label>`;
      $("#ctlSqliPatch").addEventListener("change", (e) => {
        sb.sqliPatched = e.target.checked;
        if (e.target.checked && !WSR.isPatchedMode()) setMode("patched");
      });
    }
    if (lab === "xss") {
      box.innerHTML = `
        <label><input type="checkbox" id="ctlEsc" ${sb.xssEscape ? "checked" : ""} /> escapeHTML</label>
        <label><input type="checkbox" id="ctlText" ${sb.xssTextOnly ? "checked" : ""} /> textContent</label>
        <label><input type="checkbox" id="ctlCsp" ${sb.xssCsp ? "checked" : ""} /> 严格 CSP</label>`;
      $("#ctlEsc").addEventListener("change", (e) => {
        sb._userTouchedXss = true;
        sb.xssEscape = e.target.checked;
      });
      $("#ctlText").addEventListener("change", (e) => {
        sb._userTouchedXss = true;
        sb.xssTextOnly = e.target.checked;
      });
      $("#ctlCsp").addEventListener("change", (e) => {
        sb.xssCsp = e.target.checked;
        if (e.target.checked) console.info("[CSP Sim] script-src 'self' enforced");
      });
    }
    if (lab === "csrf") {
      box.innerHTML = `
        <label><input type="checkbox" id="ctlCsrf" ${sb.csrfEnabled ? "checked" : ""} /> X-CSRF-Token</label>
        <label><input type="checkbox" id="ctlSame" ${sb.cookieAttrs.SameSite === "Strict" ? "checked" : ""} /> SameSite=Strict</label>
        <label><input type="checkbox" id="ctlOrigin" ${sb.originCheck ? "checked" : ""} /> Origin 校验</label>`;
      $("#ctlCsrf").addEventListener("change", (e) => {
        sb.csrfEnabled = e.target.checked;
      });
      $("#ctlSame").addEventListener("change", (e) => {
        sb.cookieAttrs.SameSite = e.target.checked ? "Strict" : "Lax";
      });
      $("#ctlOrigin").addEventListener("change", (e) => {
        sb.originCheck = e.target.checked;
      });
    }
    if (lab === "idor") {
      box.innerHTML = `<label><input type="checkbox" id="ctlUuid" ${sb.idorUuidMode ? "checked" : ""} /> UUID 资源标识 (修复模式)</label>`;
      $("#ctlUuid").addEventListener("change", (e) => {
        sb.idorUuidMode = e.target.checked;
        WSR.labs.idor.ensureUuid();
        renderChrome();
      });
    }
  }

  function renderSqli() {
    const view = $("#simView");
    view.innerHTML = `
      <h2 class="panel-title">ShopCorp 登录与商品搜索</h2>
      <div class="form-grid">
        <div class="field"><label>用户名</label><input id="sqliUser" value="alice" /></div>
        <div class="field"><label>密码</label><input id="sqliPass" type="password" value="alice123" /></div>
        <button type="button" class="btn primary" id="sqliLoginBtn">登录</button>
        <hr style="border-color:var(--border);width:100%">
        <div class="field"><label>商品搜索</label><input id="sqliSearch" value="键盘" /></div>
        <div class="field"><label>原始 SQL 载荷 (高级)</label><input id="sqliRaw" value="" placeholder="可粘贴完整 UNION 语句" /></div>
        <button type="button" class="btn" id="sqliSearchBtn">搜索</button>
      </div>
      <div class="result-box" id="sqliResult"></div>`;

    $("#sqliLoginBtn").addEventListener("click", () => {
      const r = WSR.labs.sqli.runLogin($("#sqliUser").value, $("#sqliPass").value);
      $("#sqliResult").innerHTML = r.html;
      WSR.ctf.tryUnlockFromLab("sqli", r);
      paintXray();
      maybeDefense();
      updateProgressUi();
    });
    $("#sqliSearchBtn").addEventListener("click", () => {
      const r = WSR.labs.sqli.runSearch($("#sqliSearch").value, $("#sqliRaw").value);
      $("#sqliResult").innerHTML = r.html;
      if (r.foundFlag) WSR.state.sandbox.flagsUnlocked.sqli = true;
      paintXray();
      maybeDefense();
      updateProgressUi();
    });
    paintXray();
  }

  function renderXss() {
    const view = $("#simView");
    view.innerHTML = `
      <h2 class="panel-title">搜索（反射型）与留言板（存储型）</h2>
      <div class="form-grid">
        <div class="field"><label>搜索</label><input id="xssQ" value="靶场" /></div>
        <button type="button" class="btn primary" id="xssSearchBtn">搜索</button>
        <div class="field"><label>留言</label><textarea id="xssPost"></textarea></div>
        <button type="button" class="btn" id="xssPostBtn">发布留言</button>
      </div>
      <div class="result-box" id="xssReflect"></div>
      <div class="result-box" id="xssBoard"></div>`;

    function drawBoard() {
      const posts = WSR.labs.xss.boardHtml();
      $("#xssBoard").innerHTML =
        "<h3 class=\"muted\">团队留言板</h3>" +
        posts
          .map((p) => {
            const inner =
              p.content.type === "text"
                ? `<span>${WSR.escapeHTML(p.content.v)}</span>`
                : p.content.v;
            const cls = !WSR.isPatchedMode() && WSR.labs.xss.detectDanger(p.text).length ? " sink-danger" : "";
            return `<div class="board-item${cls}"><div class="board-meta">${WSR.escapeHTML(p.user)} · ${WSR.escapeHTML(
              p.ts
            )}</div><div class="board-body">${inner}</div></div>`;
          })
          .join("");
    }

    $("#xssSearchBtn").addEventListener("click", () => {
      const r = WSR.labs.xss.renderReflect($("#xssQ").value);
      if (r.useText) $("#xssReflect").textContent = "搜索结果：" + r.safeHtml;
      else {
        $("#xssReflect").innerHTML = `<div class="search-hit${r.sim.triggered ? " sink-danger" : ""}">搜索结果：${r.html || ""}</div>`;
      }
      if (r.cspReports && r.cspReports.length) {
        r.cspReports.forEach((c) => console.warn("[CSP Violation]", c.violated, c.blocked));
      }
      showXssModal(r.sim);
      paintXray();
      maybeDefense();
    });
    $("#xssPostBtn").addEventListener("click", () => {
      const r = WSR.labs.xss.renderStore($("#xssPost").value);
      if (r.sim.triggered) showXssModal(r.sim);
      if (r.hasFlag || $("#xssPost").value.includes(WSR.FLAGS.xss)) WSR.state.sandbox.flagsUnlocked.xss = true;
      drawBoard();
      paintXray();
      maybeDefense();
      updateProgressUi();
    });
    drawBoard();
    paintXray();
  }

  let csrfView = "bank";

  function renderCsrf() {
    const view = $("#simView");
    const sb = WSR.state.sandbox;
  const isEvil = csrfView === "evil";
    view.innerHTML = `
      <div class="form-grid" style="max-width:100%">
        <div>
          <button type="button" class="btn sm ${!isEvil ? "primary" : ""}" id="csrfBankTab">网银</button>
          <button type="button" class="btn sm ${isEvil ? "primary" : ""}" id="csrfEvilTab">Evil Site 预览</button>
        </div>
      </div>
      <div id="csrfBody"></div>`;

    function paintBank() {
      csrfView = "bank";
      $("#csrfBody").innerHTML = `
        <h2 class="panel-title">Alice 网银 — 余额 $${sb.balances.Alice}</h2>
        <div class="form-grid">
          <div class="field"><label>收款人</label><input id="csrfTo" value="Bob" /></div>
          <div class="field"><label>金额</label><input id="csrfAmt" type="number" value="100" /></div>
          <input type="hidden" id="csrfToken" value="${sb.session.csrfToken}" />
          <button type="button" class="btn primary" id="csrfSend">转账</button>
        </div>
        <table class="tx-table"><thead><tr><th>#</th><th>来自</th><th>到</th><th>金额</th><th>来源</th></tr></thead><tbody id="csrfTx"></tbody></table>`;
      const tbody = $("#csrfTx");
      tbody.innerHTML = sb.txLog
        .map((t) => `<tr><td>${t.id}</td><td>${t.from}</td><td>${t.to}</td><td>${t.amount}</td><td>${t.via}</td></tr>`)
        .join("");
      $("#csrfSend").addEventListener("click", () => {
        const r = WSR.labs.csrf.runTransfer({
          to: $("#csrfTo").value,
          amount: $("#csrfAmt").value,
          fromOrigin: "bank.local",
          csrfToken: $("#csrfToken").value,
          auto: false,
        });
        renderCsrf();
        if (r.flagUnlock) WSR.state.sandbox.flagsUnlocked.csrf = true;
        paintXray();
        updateProgressUi();
        maybeDefense();
      });
    }

    function paintEvil() {
      csrfView = "evil";
      $("#csrfBody").innerHTML = `
        <div class="evil-banner"><strong>假优惠页</strong> — 将自动向银行发起隐藏转账（模拟）</div>
        <button type="button" class="btn warn" id="csrfAuto">领取礼包 (自动 POST)</button>`;
      $("#csrfAuto").addEventListener("click", () => {
        const r = WSR.labs.csrf.runTransfer({
          to: "Mallory",
          amount: 800,
          fromOrigin: "evil.local",
          csrfToken: "",
          auto: true,
        });
        if (r.flagUnlock) WSR.state.sandbox.flagsUnlocked.csrf = true;
        renderCsrf();
        paintXray();
        updateProgressUi();
        maybeDefense();
      });
    }

    $("#csrfBankTab").addEventListener("click", paintBank);
    $("#csrfEvilTab").addEventListener("click", paintEvil);
    if (isEvil) paintEvil();
    else paintBank();
    paintXray();
  }

  function renderIdor() {
    const view = $("#simView");
    view.innerHTML = `
      <h2 class="panel-title">薪酬条查询</h2>
      <p class="muted">在顶部地址栏修改 id 参数尝试越权读取。</p>
      <button type="button" class="btn primary" id="idorFetch">按地址栏加载</button>
      <div class="result-box" id="idorResult"></div>`;
    $("#idorFetch").addEventListener("click", () => fetchIdorFromBar());
    $("#addrBar").addEventListener("change", () => fetchIdorFromBar());
    fetchIdorFromBar();
  }

  function fetchIdorFromBar() {
    const bar = $("#addrBar").value;
    const m = bar.match(/id=([^\s&]+)/i);
    const id = m ? m[1] : WSR.labs.idor.currentAddressId();
    const r = WSR.labs.idor.fetchPayroll(id);
    if (r.ok && r.row) {
      $("#idorResult").innerHTML = `<pre class="code-block">${WSR.escapeHTML(JSON.stringify(r.row, null, 2))}</pre>`;
      if (r.foundFlag) WSR.state.sandbox.flagsUnlocked.idor = true;
    } else {
      $("#idorResult").innerHTML = `<p class="muted">HTTP ${r.status} — ${WSR.escapeHTML(JSON.stringify(r.row))}</p>`;
    }
    paintXray();
    updateProgressUi();
    maybeDefense();
  }

  function renderLab() {
    renderLabControls();
    if (WSR.state.lab === "sqli") renderSqli();
    else if (WSR.state.lab === "xss") renderXss();
    else if (WSR.state.lab === "csrf") renderCsrf();
    else if (WSR.state.lab === "idor") renderIdor();
    renderChrome();
  }

  function maybeDefense() {
    if (WSR.isPatchedMode()) WSR.verifyDefenseForLab(WSR.state.lab);
    updateProgressUi();
  }

  function resetSandbox() {
    WSR.state.sandbox = WSR.initialSandbox();
    WSR.state.xray = {
      request: {},
      response: {},
      sql: { raw: "", highlighted: "" },
      sink: [],
      codeCompare: { vuln: "", patched: "" },
      alerts: [],
    };
    WSR.loadBoardFromStorage();
    applyPatchedDefaults();
    csrfView = "bank";
    setLab("sqli");
    paintXray();
    updateProgressUi();
  }

  function initSplitter() {
    const root = $("#splitRoot");
    const spl = $("#splitter");
    let drag = false;
    spl.addEventListener("mousedown", () => {
      drag = true;
    });
    window.addEventListener("mouseup", () => {
      drag = false;
    });
    window.addEventListener("mousemove", (e) => {
      if (!drag) return;
      const rect = root.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      WSR.state.paneRatio = Math.min(0.75, Math.max(0.25, ratio));
      document.documentElement.style.setProperty("--left-w", `${WSR.state.paneRatio * 100}%`);
    });
  }

  function bindGlobal() {
    $("#modeToggle").addEventListener("change", (e) => setMode(e.target.checked ? "patched" : "vulnerable"));
    $("#resetBtn").addEventListener("click", resetSandbox);
    $("#hint1").addEventListener("click", () => showHint(0));
    $("#hint2").addEventListener("click", () => showHint(1));
    $("#hint3").addEventListener("click", () => showHint(2));
    $("#fillPayloadBtn").addEventListener("click", fillPayload);
    $("#badFixBtn").addEventListener("click", cycleBadFix);
    $("#flagSubmit").addEventListener("click", submitFlagUi);
    $("#xssModalClose").addEventListener("click", () => $("#xssModal").close());
  }

  function showHint(idx) {
    const drawer = $("#hintDrawer");
    drawer.hidden = false;
    drawer.textContent = WSR.ctf.HINTS[WSR.state.lab][idx] || "";
  }

  function fillPayload() {
    const lab = WSR.state.lab;
    const p = WSR.ctf.PAYLOADS[lab];
    if (lab === "sqli") {
      const u = $("#sqliUser");
      if (u) {
        u.value = p.login;
        $("#sqliPass").value = "x";
        $("#sqliRaw").value = p.search;
      }
    } else if (lab === "xss") {
      $("#xssQ").value = p.reflect;
      $("#xssPost").value = p.store;
    } else if (lab === "idor") {
      $("#addrBar").value = `/range/idor/payroll?id=${p.id}`;
    }
  }

  function cycleBadFix() {
    const opts = ["blacklist", "disable-button", null];
    const cur = WSR.state.sandbox.badFix;
    const next = opts[(opts.indexOf(cur) + 1) % opts.length];
    WSR.ctf.applyBadFix(next);
    $("#hintDrawer").hidden = false;
    $("#hintDrawer").textContent = next
      ? `误修示范：${next === "blacklist" ? "关键词黑名单" : "前端按钮置灰"} — 请重放攻击验证仍可绕过。`
      : "已关闭误修反例。";
    renderLab();
  }

  function submitFlagUi() {
    const text = $("#flagInput").value;
    const r = WSR.ctf.submitFlag(WSR.state.lab, text);
    $("#flagToast").textContent = r.ok ? "Flag 正确！" : "不匹配";
    if (r.ok) playUnlockFx();
    updateProgressUi();
    if (WSR.isPatchedMode()) WSR.verifyDefenseForLab(WSR.state.lab);
  }

  WSR._simulateBlock = function (lab, attack) {
    const prev = WSR.state.mode;
    WSR.state.mode = "patched";
    applyPatchedDefaults();
    let ok = false;
    if (lab === "sqli" && attack.type === "login") {
      const r = WSR.labs.sqli.runLogin(attack.username, attack.password);
      ok = !r.ok || r.blocked || r.status === 401;
    } else if (lab === "sqli" && attack.type === "search") {
      const r = WSR.labs.sqli.runSearch(attack.term || "", attack.rawSql);
      ok = r.blocked || !r.foundFlag;
    } else if (lab === "xss" && attack.type === "reflect") {
      const r = WSR.labs.xss.renderReflect(attack.q);
      ok = !r.sim.triggered && WSR.isPatchedMode();
    } else if (lab === "xss" && attack.type === "store") {
      const lenBefore = WSR.state.sandbox.board.length;
      WSR.labs.xss.renderStore(attack.text);
      ok = WSR.isPatchedMode() && (WSR.state.sandbox.xssEscape || WSR.state.sandbox.xssTextOnly);
      void lenBefore;
    } else if (lab === "csrf") {
      const r = WSR.labs.csrf.runTransfer({
        to: attack.to,
        amount: attack.amount,
        fromOrigin: attack.fromOrigin,
        csrfToken: "",
        auto: true,
      });
      ok = !r.ok || r.status === 403;
    } else if (lab === "idor") {
      const r = WSR.labs.idor.fetchPayroll(attack.requestId);
      ok = r.status === 403;
    }
    WSR.state.mode = prev;
    applyPatchedDefaults();
    return { ok };
  };

  WSR._simulateNormal = function (lab) {
    if (lab === "sqli") {
      const r = WSR.labs.sqli.runLogin("alice", "alice123");
      return { ok: r.ok };
    }
    if (lab === "xss") {
      const r = WSR.labs.xss.renderReflect("正常搜索");
      return { ok: r.ok };
    }
    if (lab === "csrf") {
      const r = WSR.labs.csrf.runTransfer({
        to: "Bob",
        amount: 50,
        fromOrigin: "bank.local",
        csrfToken: WSR.state.sandbox.session.csrfToken,
        auto: false,
      });
      return { ok: r.ok };
    }
    if (lab === "idor") {
      const r = WSR.labs.idor.fetchPayroll(String(WSR.state.sandbox.session.userId));
      return { ok: r.ok };
    }
    return { ok: true };
  };

  WSR.inspect = function () {
    const p = WSR.progress();
    return {
      lab: WSR.state.lab,
      mode: WSR.state.mode,
      flags: p.flags,
      patched: p.patched,
      defenseVerified: { ...WSR.state.sandbox.defenseVerified },
      paneRatio: WSR.state.paneRatio,
      tables: Object.keys(WSR.sqli.SCHEMA),
      auditLen: WSR.state.sandbox.audit.length,
    };
  };

  WSR.setLab = setLab;
  WSR.getLab = () => WSR.state.lab;
  WSR.setMode = setMode;
  WSR.getMode = () => WSR.state.mode;
  WSR.resetSandbox = resetSandbox;
  WSR.submitFlag = (lab, text) => WSR.ctf.submitFlag(lab || WSR.state.lab, text);
  WSR.getProgress = () => WSR.progress();
  WSR.runSqliLogin = (u, p) => WSR.labs.sqli.runLogin(u, p);
  WSR.runSqliSearch = (t, raw) => WSR.labs.sqli.runSearch(t, raw);
  WSR.runXssReflect = (q) => WSR.labs.xss.renderReflect(q);
  WSR.runXssStore = (t) => WSR.labs.xss.renderStore(t);
  WSR.runCsrfTransfer = (opts) => WSR.labs.csrf.runTransfer(opts);
  WSR.runIdorFetch = (id) => WSR.labs.idor.fetchPayroll(id);
  WSR.simulateAttackBlocked = (lab) => WSR._simulateBlock(lab, WSR.state.sandbox.lastAttacks[lab]);
  WSR.verifyDefense = (lab) => WSR.verifyDefenseForLab(lab || WSR.state.lab);
  WSR.getAuditLog = () => WSR.state.sandbox.audit.slice();
  WSR.applyBadFix = (k) => WSR.ctf.applyBadFix(k);

  function boot() {
    WSR.loadBoardFromStorage();
    applyPatchedDefaults();
    renderTabs();
    initSplitter();
    bindGlobal();
    setLab("sqli");
    WSR.labs.sqli.runLogin("alice", "alice123");
    paintXray();
    updateProgressUi();
    WSR.ready = true;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();