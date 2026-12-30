/* Scenarios, time controls, debrief, audio */
(function (global) {
  "use strict";

  let simTimer = null;
  let audioCtx = null;

  function setScenario(id) {
    CRCore.clearAllTimers();
    CRCore.resetSimulation(id);
    applyBrief();
    CRBlue.startAiRedLoop();
    startSimClock();
    CRCore.emit("scenario", id);
    return id;
  }

  function applyBrief() {
    const state = CRCore.getState();
    const scen = CRNetwork.SCENARIOS[state.scenario];
    const el = document.getElementById("scenario-brief");
    if (el && scen) {
      el.textContent = scen.title + " — " + scen.brief;
    }
    document.querySelectorAll(".scenario-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.scenario === state.scenario);
    });
  }

  function startSimClock() {
    if (simTimer) clearInterval(simTimer);
    simTimer = CRCore.regInterval(
      setInterval(() => {
        const state = CRCore.getState();
        if (state.paused || state.gameOver) return;
        state.simTimeMs += 500 * state.speed;
        if (state.firstDetectMs != null && state.mttrMs == null && state.flags.blueWin) {
          state.mttrMs = state.simTimeMs - state.firstDetectMs;
        }
        CRCore.emit("tick", state.simTimeMs);
        updateKpi();
      }, 500)
    );
  }

  function updateKpi() {
    const state = CRCore.getState();
    const set = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = v;
    };
    set("kpi-red", String(state.scores.red));
    set("kpi-blue", String(state.scores.blue));
    set("kpi-sla", state.sla + "%");
    set("kpi-comp", CRCore.compromisedRate() + "%");
    set("kpi-mttd", state.firstDetectMs != null ? Math.round(state.firstDetectMs / 1000) + "s" : "—");
    set("kpi-mttr", state.mttrMs != null ? Math.round(state.mttrMs / 1000) + "s" : "—");
    set("kpi-clock", Math.round(state.simTimeMs / 1000) + "s");
  }

  function setSpeed(mult) {
    const state = CRCore.getState();
    state.speed = mult;
    document.querySelectorAll(".speed-btn").forEach((b) => b.classList.toggle("active", Number(b.dataset.speed) === mult));
    return mult;
  }

  function pause() {
    CRCore.getState().paused = true;
    return true;
  }

  function resume() {
    CRCore.getState().paused = false;
    return false;
  }

  function stepTick() {
    const state = CRCore.getState();
    state.simTimeMs += 2000;
    if (state.side === "blue") {
      state.ai.redCooldown = 0;
      CRBlue.tickAiRed();
    }
    CRCore.emit("tick", state.simTimeMs);
    updateKpi();
    return state.simTimeMs;
  }

  function setAudioEnabled(on) {
    const state = CRCore.getState();
    state.audioOn = !!on;
    if (state.audioOn && !audioCtx) {
      try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {
        state.audioOn = false;
      }
    }
    return state.audioOn;
  }

  function maybePlayAlert(sev) {
    const state = CRCore.getState();
    if (!state.audioOn || !audioCtx || sev === "Info") return;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.frequency.value = sev === "Critical" ? 880 : 440;
    gain.gain.value = 0.04;
    osc.start();
    setTimeout(() => osc.stop(), sev === "Critical" ? 180 : 90);
  }

  function buildReport() {
    const state = CRCore.getState();
    const mitreCov = CRNetwork.MITRE_TECHNIQUES.filter((t) => state.mitre[t.tech]?.red).length;
    return {
      scenario: state.scenario,
      side: state.side,
      durationSec: Math.round(state.simTimeMs / 1000),
      scores: state.scores,
      sla: state.sla,
      compromised: [...state.compromised],
      mitreCoverage: mitreCov,
      mitreTotal: CRNetwork.MITRE_TECHNIQUES.length,
      timeline: state.timeline.slice(-30),
      outcome: state.gameOver,
      tips: [
        state.sla < 90 ? "隔离策略过重，建议按业务权重分级隔离。" : "SLA 保持在可接受区间。",
        state.wafLevel < 40 ? "边界 WAF 偏松，可增加虚拟补丁规则。" : "WAF 已提供有效边界防护。",
      ],
    };
  }

  function showDebrief() {
    const rep = buildReport();
    const modal = document.getElementById("debrief-modal");
    const body = document.getElementById("debrief-body");
    if (!modal || !body) return;
    body.innerHTML =
      "<p><strong>剧本</strong>：" +
      rep.scenario +
      " · <strong>时长</strong>：" +
      rep.durationSec +
      "s</p>" +
      "<p>红 " +
      rep.scores.red +
      " / 蓝 " +
      rep.scores.blue +
      " · SLA " +
      rep.sla +
      "% · MITRE 覆盖 " +
      rep.mitreCoverage +
      "/" +
      rep.mitreTotal +
      "</p>" +
      "<p>" +
      (rep.outcome ? "结果：" + rep.outcome.winner + " — " + rep.outcome.reason : "演练进行中") +
      "</p><ul>" +
      rep.tips.map((t) => "<li>" + t + "</li>").join("") +
      "</ul>";
    if (typeof modal.showModal === "function") {
      try {
        modal.showModal();
      } catch (e) {
        modal.classList.add("open");
      }
    } else {
      modal.classList.add("open");
    }
    modal.dataset.report = JSON.stringify(rep);
  }

  function exportReportText() {
    const rep = buildReport();
    return JSON.stringify(rep, null, 2);
  }

  function exportReportJson() {
    return buildReport();
  }

  function bindDebrief() {
    CRCore.on("gameover", () => showDebrief());
    CRCore.on("reset", () => {
      document.getElementById("debrief-modal")?.classList.remove("open");
      updateKpi();
      applyBrief();
    });
    CRCore.on("tick", updateKpi);
    document.getElementById("btn-copy-report")?.addEventListener("click", () => {
      const text = exportReportText();
      navigator.clipboard.writeText(text).catch(() => {});
    });
    document.getElementById("btn-dl-report")?.addEventListener("click", () => {
      const text = exportReportText();
      const blob = new Blob([text], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "cyberrange-aar.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 500);
    });
    document.getElementById("debrief-close")?.addEventListener("click", () => {
      document.getElementById("debrief-modal")?.classList.remove("open");
    });
  }

  global.CRScenarios = {
    setScenario,
    applyBrief,
    startSimClock,
    updateKpi,
    setSpeed,
    pause,
    resume,
    stepTick,
    setAudioEnabled,
    maybePlayAlert,
    buildReport,
    showDebrief,
    exportReportText,
    exportReportJson,
    bindDebrief,
  };
})(typeof window !== "undefined" ? window : globalThis);