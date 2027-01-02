/* CyberRange core state, events, KPI, logging */
(function (global) {
  "use strict";

  const listeners = new Map();
  const timers = { intervals: new Set(), raf: null, audioCtx: null };

  function on(ev, fn) {
    if (!listeners.has(ev)) listeners.set(ev, new Set());
    listeners.get(ev).add(fn);
    return () => listeners.get(ev).delete(fn);
  }

  function emit(ev, payload) {
    const set = listeners.get(ev);
    if (!set) return;
    set.forEach((fn) => {
      try {
        fn(payload);
      } catch (e) {
        console.error(e);
      }
    });
  }

  function regInterval(id) {
    timers.intervals.add(id);
    return id;
  }

  function clearAllTimers() {
    const ids = [...timers.intervals];
    timers.intervals.clear();
    ids.forEach((id) => clearInterval(id));
    if (timers.raf) cancelAnimationFrame(timers.raf);
    timers.raf = null;
  }

  function freshState(scenarioId) {
    const scen = CRNetwork.SCENARIOS[scenarioId] || CRNetwork.SCENARIOS.web;
    const topo = CRNetwork.cloneTopology();
    if (scen.honeypotBoost) {
      const hp = CRNetwork.hostById(topo, "honeypot-01");
      if (hp) hp.disguise = "legacy-admin";
    }
    return {
      scenario: scen.id,
      side: "red",
      tick: 0,
      simTimeMs: 0,
      paused: false,
      speed: 1,
      audioOn: false,
      topo,
      playerAt: scen.redStart === "dev-01" ? "dev-01" : "internet",
      redEntry: scen.redStart,
      compromised: new Set(scen.devCompromised ? ["dev-01"] : []),
      isolated: new Set(),
      credVault: [],
      credRotatedGen: 0,
      stolenCredGen: 0,
      flags: { domainAdmin: false, exfilDone: false, honeypotTripped: false, blueWin: false, redWin: false },
      wafLevel: 35,
      edrLevel: 45,
      honeypotDisguise: topo.hosts.find((h) => h.id === "honeypot-01")?.disguise || "backup-db",
      packets: [],
      alerts: [],
      alertUnread: 0,
      mitre: {},
      traffic: [],
      scores: { red: 0, blue: 0 },
      sla: 100,
      mttdMs: null,
      mttrMs: null,
      firstDetectMs: null,
      timeline: [],
      gameOver: null,
      ai: { blueCooldown: 0, redCooldown: 0, redStage: 0 },
    };
  }

  let state = freshState("web");
  let bootLogTimer = null;

  function addTimeline(kind, text, meta) {
    state.timeline.push({ t: state.simTimeMs, kind, text, meta: meta || {} });
    if (state.timeline.length > 400) state.timeline.shift();
  }

  function pushAlert(sev, title, body, hostId, mitreTech) {
    const id = "al-" + state.alerts.length + "-" + state.tick;
    const alert = {
      id,
      sev,
      title,
      body,
      hostId: hostId || null,
      mitreTech: mitreTech || null,
      read: false,
      t: state.simTimeMs,
    };
    state.alerts.unshift(alert);
    if (state.alerts.length > 120) state.alerts.pop();
    state.alertUnread += 1;
    if (sev === "Critical" || sev === "High") {
      if (state.firstDetectMs == null) state.firstDetectMs = state.simTimeMs;
    }
    emit("alert", alert);
    addTimeline("alert", title, { sev, hostId });
    if (global.CRScenarios && CRScenarios.maybePlayAlert) CRScenarios.maybePlayAlert(sev);
  }

  function markMitre(tech, who) {
    if (!state.mitre[tech]) state.mitre[tech] = { red: false, blue: false, events: [] };
    if (who === "red") state.mitre[tech].red = true;
    if (who === "blue") state.mitre[tech].blue = true;
    state.mitre[tech].events.push({ t: state.simTimeMs, who });
    emit("mitre", { tech, who });
  }

  function addTraffic(from, to, kind) {
    state.traffic.push({ from, to, kind, born: performance.now() });
    if (state.traffic.length > 80) state.traffic.shift();
    emit("traffic", { from, to, kind });
  }

  function recomputeSla() {
    let loss = 0;
    state.topo.hosts.forEach((h) => {
      if (state.isolated.has(h.id)) loss += h.slaWeight * 100;
      else if (state.compromised.has(h.id)) loss += h.slaWeight * 25;
    });
    if (state.flags.honeypotTripped) loss += 5;
    state.sla = Math.max(0, Math.round(100 - loss));
  }

  function recomputeScores() {
    let red = state.compromised.size * 12;
    if (state.flags.domainAdmin) red += 40;
    if (state.flags.exfilDone) red += 80;
    state.scores.red = red;
    let blue = state.alerts.filter((a) => a.sev === "Info" && a.title.indexOf("阻断") >= 0).length * 5;
    blue += Object.values(state.mitre).filter((m) => m.blue).length * 8;
    if (state.flags.blueWin) blue += 100;
    state.scores.blue = blue;
  }

  function compromisedRate() {
    const core = state.topo.hosts.filter((h) => h.zone === "core" || h.zone === "dmz");
    const hit = core.filter((h) => state.compromised.has(h.id)).length;
    return core.length ? Math.round((hit / core.length) * 100) : 0;
  }

  function ingestCred(host, cred) {
    const gen = state.credRotatedGen;
    const item = { hostId: host.id, hostName: host.name, user: cred.user, secret: cred.secret, type: cred.type, gen };
    const exists = state.credVault.some((c) => c.hostId === item.hostId && c.user === item.user);
    if (!exists) state.credVault.push(item);
    state.stolenCredGen = gen;
    emit("creds", item);
  }

  function credsValid() {
    return state.credVault.filter((c) => c.gen === state.credRotatedGen);
  }

  function pushPacket(proto, src, dst, summary) {
    const p = {
      id: "pkt-" + state.packets.length,
      proto,
      src,
      dst,
      summary,
      t: state.simTimeMs,
    };
    state.packets.unshift(p);
    if (state.packets.length > 60) state.packets.pop();
    emit("packet", p);
    return p;
  }

  function resetSimulation(scenarioId) {
    clearAllTimers();
    const sid = scenarioId || state.scenario;
    state = freshState(sid);
    if (state.scenario === "credential") {
      ingestCred(CRNetwork.hostById(state.topo, "dev-01"), {
        user: "dev.jin",
        secret: "Winter#Desk",
        type: "password",
      });
    }
    recomputeSla();
    recomputeScores();
    seedBaselineAlerts();
    emit("reset", state);
    startBaselineLog();
    return state;
  }

  function seedBaselineAlerts() {
    pushAlert("Info", "演练启动", "SOC 基线监控已上线，拓扑脉冲流量正常。", null, null);
    pushAlert("Medium", "WAF 策略同步", "当前拦截等级：" + state.wafLevel + "%，误报容忍 12%。", "waf-01", null);
  }

  function startBaselineLog() {
    if (bootLogTimer) clearInterval(bootLogTimer);
    const lines = [
      "[基线] netflow 采样 1:64 — 业务流量稳定",
      "[基线] EDR 遥测心跳 — 终端 42 台在线",
      "[IDS] 无高危签名命中",
      "[WAF] TLS 指纹库已加载",
      "[AD] Kerberos 票证发放正常",
    ];
    let i = 0;
    bootLogTimer = regInterval(
      setInterval(() => {
        if (state.paused || state.gameOver) return;
        emit("baseline", lines[i % lines.length]);
        i += 1;
      }, 2400)
    );
  }

  function inspect() {
    return {
      scenario: state.scenario,
      side: state.side,
      hostCount: state.topo.hosts.length,
      edgeCount: state.topo.edges.length,
      playerAt: state.playerAt,
      compromised: [...state.compromised],
      sla: state.sla,
      scores: { ...state.scores },
      wafLevel: state.wafLevel,
      edrLevel: state.edrLevel,
      paused: state.paused,
      speed: state.speed,
      gameOver: state.gameOver,
      audioOn: state.audioOn,
    };
  }

  const api = {
    ready: false,
    inspect,
    getState: () => state,
    on,
    emit,
    regInterval,
    clearAllTimers,
    resetSimulation,
    pushAlert,
    markMitre,
    addTraffic,
    addTimeline,
    pushPacket,
    ingestCred,
    credsValid,
    recomputeSla,
    recomputeScores,
    compromisedRate,
    freshState,
  };

  global.CRCore = api;
  global.CyberRange = api;

  resetSimulation("web");
  startBaselineLog();
  api.ready = true;
  emit("boot", state);
})(typeof window !== "undefined" ? window : globalThis);