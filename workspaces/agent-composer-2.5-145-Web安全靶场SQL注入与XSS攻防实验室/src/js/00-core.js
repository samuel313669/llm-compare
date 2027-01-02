(function () {
  "use strict";

  const FLAGS = {
    sqli: "FLAG{sqli_union_secrets_vault}",
    xss: "FLAG{xss_stored_team_board}",
    csrf: "FLAG{csrf_forged_wire_transfer}",
    idor: "FLAG{idor_admin_payroll_vault}",
  };

  const LAB_IDS = ["sqli", "xss", "csrf", "idor"];

  function uid() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function escapeHTML(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function cloneDeep(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  const initialSandbox = () => ({
    session: {
      userId: 1001,
      username: "alice",
      role: "employee",
      csrfToken: uid().slice(0, 16),
    },
    cookies: {
      SESSION: "sess_alice_" + uid().slice(0, 8),
      loggedIn: "alice",
    },
    cookieAttrs: { SameSite: "Lax" },
    csrfEnabled: false,
    originCheck: false,
    xssEscape: false,
    xssTextOnly: false,
    xssCsp: false,
    idorUuidMode: false,
    badFix: null,
    sqliPatched: false,
    balances: { Alice: 5000, Bob: 1200 },
    txLog: [],
    board: [
      { id: 1, user: "bob", text: "欢迎新同学加入靶场演练！", ts: "2026-03-01" },
      { id: 2, user: "carol", text: "记得在脆弱模式下先复现，再切换修复验证哦。", ts: "2026-03-02" },
    ],
    boardPersistKey: "websec_board_v1",
    lastAttacks: {},
    defenseVerified: { sqli: false, xss: false, csrf: false, idor: false },
    flagsUnlocked: { sqli: false, xss: false, csrf: false, idor: false },
    audit: [],
  });

  const state = {
    lab: "sqli",
    mode: "vulnerable",
    paneRatio: 0.52,
    sandbox: initialSandbox(),
    xray: {
      request: {},
      response: {},
      sql: { raw: "", highlighted: "" },
      sink: [],
      codeCompare: { vuln: "", patched: "" },
      alerts: [],
    },
    ui: { hintsOpen: false, auditOpen: true },
  };

  function loadBoardFromStorage() {
    try {
      const raw = localStorage.getItem(state.sandbox.boardPersistKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) state.sandbox.board = parsed;
      }
    } catch (_) {
      /* ignore */
    }
  }

  function persistBoard() {
    try {
      localStorage.setItem(state.sandbox.boardPersistKey, JSON.stringify(state.sandbox.board));
    } catch (_) {
      /* ignore */
    }
  }

  function pushAudit(entry) {
    const row = {
      ts: new Date().toISOString(),
      lab: state.lab,
      mode: state.mode,
      ...entry,
    };
    state.sandbox.audit.unshift(row);
    if (state.sandbox.audit.length > 120) state.sandbox.audit.length = 120;
    return row;
  }

  function setXray(partial) {
    Object.assign(state.xray, partial);
  }

  function progress() {
    const flags = Object.values(state.sandbox.flagsUnlocked).filter(Boolean).length;
    const patched = Object.values(state.sandbox.defenseVerified).filter(Boolean).length;
    return { flags, patched, total: 4 };
  }

  function recordAttack(lab, payload) {
    state.sandbox.lastAttacks[lab] = payload;
  }

  function isPatchedMode() {
    return state.mode === "patched";
  }

  function labPatched(lab) {
    if (lab === "sqli") return isPatchedMode() && state.sandbox.sqliPatched;
    if (lab === "xss")
      return (
        isPatchedMode() &&
        (state.sandbox.xssEscape || state.sandbox.xssTextOnly || state.sandbox.xssCsp)
      );
    if (lab === "csrf")
      return isPatchedMode() && (state.sandbox.csrfEnabled || state.sandbox.cookieAttrs.SameSite === "Strict" || state.sandbox.originCheck);
    if (lab === "idor") return isPatchedMode() && !state.sandbox.idorUuidMode;
    return false;
  }

  function verifyDefenseForLab(lab) {
    const attack = state.sandbox.lastAttacks[lab];
    if (!attack || !state.sandbox.flagsUnlocked[lab]) return false;
    if (!isPatchedMode()) return false;
    if (typeof api._simulateBlock !== "function") return false;
    const blocked = api._simulateBlock(lab, attack);
    if (!blocked.ok) return false;
    const normal = api._simulateNormal(lab);
    if (!normal.ok) return false;
    state.sandbox.defenseVerified[lab] = true;
    pushAudit({ action: "defense-verified", lab, status: 200, summary: "攻防双验证通过" });
    return true;
  }

  const api = {
    ready: false,
    FLAGS,
    state,
    escapeHTML,
    pushAudit,
    setXray,
    progress,
    recordAttack,
    labPatched,
    isPatchedMode,
    verifyDefenseForLab,
    loadBoardFromStorage,
    persistBoard,
    cloneDeep,
    uid,
    initialSandbox,
    LAB_IDS,
  };

  window.WebSecRange = api;
})();