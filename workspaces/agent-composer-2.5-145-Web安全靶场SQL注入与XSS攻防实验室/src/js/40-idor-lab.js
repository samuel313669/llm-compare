(function () {
  "use strict";

  const WSR = window.WebSecRange;

  const PAYROLL = [
    { id: 1001, ownerId: 1001, name: "alice", salary: 12000, bonus: 800, note: "员工自查" },
    { id: 1002, ownerId: 1002, name: "bob", salary: 11000, bonus: 500, note: "同组同事" },
    { id: 1003, ownerId: 1003, name: "carol", salary: 13000, bonus: 900, note: "法务" },
    {
      id: 1000,
      ownerId: 1,
      name: "admin",
      salary: 25000,
      bonus: 5000,
      note: "管理层 vault",
      flag: WSR.FLAGS.idor,
    },
  ];

  const UUID_MAP = {};

  function ensureUuid() {
    for (const row of PAYROLL) {
      if (!UUID_MAP[row.id]) UUID_MAP[row.id] = WSR.uid();
    }
    return UUID_MAP;
  }

  function resolveId(requestId) {
    const sb = WSR.state.sandbox;
    ensureUuid();
    if (sb.idorUuidMode && isPatchedUuid()) {
      const hit = Object.entries(UUID_MAP).find(([, u]) => u === requestId);
      return hit ? Number(hit[0]) : NaN;
    }
    return Number(requestId);
  }

  function isPatchedUuid() {
    return WSR.isPatchedMode();
  }

  function fetchPayroll(requestId) {
    const sb = WSR.state.sandbox;
    const patched = WSR.isPatchedMode();
    const numericId = resolveId(requestId);
    const row = PAYROLL.find((r) => r.id === numericId);
    let status = 200;
    let body = row;
    const alerts = [];

    if (!row) {
      status = 404;
      body = null;
    } else if (patched && sb.session.userId !== row.ownerId && row.id !== sb.session.userId) {
      status = 403;
      body = { error: "Forbidden", message: "session.userId !== resource.ownerId" };
      alerts.push({ level: "info", text: "归属权鉴权拒绝水平越权" });
    } else if (!patched) {
      alerts.push({ level: "crit", text: "仅按主键查询 — 越权可读他人薪酬" });
      if (requestId !== String(sb.session.userId) && !sb.idorUuidMode) {
        WSR.recordAttack("idor", { requestId });
      }
    }

    const displayId = sb.idorUuidMode && patched ? UUID_MAP[row?.id] || requestId : requestId;

    WSR.setXray({
      request: { method: "GET", path: "/range/idor/payroll", query: { id: displayId } },
      response: { status, body },
      codeCompare: {
        vuln: "return db.payroll.findByPk(req.query.id);",
        patched: "if (session.userId !== row.ownerId) return 403;",
      },
      alerts,
    });

    WSR.pushAudit({
      action: "idor-fetch",
      payload: String(requestId),
      status,
      summary: body && body.flag ? "flag-leak" : "record",
    });

    return {
      ok: status === 200,
      status,
      row: body,
      foundFlag: !!(body && body.flag),
      publicIds: sb.idorUuidMode && patched ? UUID_MAP : null,
    };
  }

  function currentAddressId() {
    const sb = WSR.state.sandbox;
    if (sb.idorUuidMode && WSR.isPatchedMode()) {
      ensureUuid();
      return UUID_MAP[sb.session.userId];
    }
    return String(sb.session.userId);
  }

  WSR.labs = WSR.labs || {};
  WSR.labs.idor = {
    PAYROLL,
    fetchPayroll,
    currentAddressId,
    ensureUuid,
    addressPath: "/range/idor/payroll",
  };
})();