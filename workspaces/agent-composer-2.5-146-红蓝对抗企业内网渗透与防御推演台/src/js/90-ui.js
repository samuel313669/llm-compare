/* UI bindings and public API extensions */
(function (global) {
  "use strict";

  function appendTerminal(line) {
    const out = document.getElementById("terminal-out");
    if (!out) return;
    const div = document.createElement("div");
    div.textContent = line;
    out.appendChild(div);
    out.scrollTop = out.scrollHeight;
  }

  function refreshCreds() {
    const ul = document.getElementById("cred-list");
    if (!ul) return;
    const creds = CRCore.credsValid();
    ul.innerHTML = creds.map((c) => "<li>" + c.user + " @ " + c.hostName + " (" + c.type + ")</li>").join("") || "<li>暂无</li>";
  }

  function refreshPackets() {
    const list = document.getElementById("packet-list");
    if (!list) return;
    const state = CRCore.getState();
    list.innerHTML = "";
    state.packets.slice(0, 20).forEach((p) => {
      const row = document.createElement("div");
      row.className = "packet-row";
      row.innerHTML =
        "<strong>" +
        p.proto +
        "</strong> " +
        p.src +
        " → " +
        p.dst +
        "<span>" +
        p.summary +
        "</span>";
      const ban = document.createElement("button");
      ban.type = "button";
      ban.textContent = "封禁并阻断";
      ban.addEventListener("click", () => CRBlue.banPacket(p.id));
      row.appendChild(ban);
      list.appendChild(row);
    });
  }

  function setSide(side) {
    const state = CRCore.getState();
    state.side = side;
    document.getElementById("red-panel")?.classList.toggle("hidden", side !== "red");
    document.getElementById("blue-panel")?.classList.toggle("hidden", side !== "blue");
    document.querySelectorAll(".side-btn").forEach((b) => b.classList.toggle("active", b.dataset.side === side));
    appendTerminal("[*] 切换至 " + (side === "red" ? "红队" : "蓝队") + " 视角");
    return side;
  }

  function wireUi() {
    CRTopology.bindCanvas(document.getElementById("topo-canvas"));
    CRMitre.bindMitreAlerts();
    CRScenarios.bindDebrief();
    CRScenarios.applyBrief();
    CRScenarios.updateKpi();
    CRBlue.startAiRedLoop();
    CRScenarios.startSimClock();

    CRCore.on("terminal", appendTerminal);
    CRCore.on("creds", refreshCreds);
    CRCore.on("packet", refreshPackets);
    CRCore.on("baseline", (line) => {
      const log = document.getElementById("baseline-log");
      if (!log) return;
      const d = document.createElement("div");
      d.textContent = line;
      log.appendChild(d);
      while (log.childNodes.length > 30) log.removeChild(log.firstChild);
      log.scrollTop = log.scrollHeight;
    });
    CRCore.on("reset", () => {
      document.getElementById("terminal-out").innerHTML = "";
      document.getElementById("baseline-log").innerHTML = "";
      refreshCreds();
      refreshPackets();
      setSide(CRCore.getState().side);
    });

    appendTerminal("[*] CyberRange 在线 — 输入 help 查看指令");
    CRCore.addTimeline("boot", "SOC 控制台启动", {});

    document.querySelectorAll(".side-btn").forEach((btn) => {
      btn.addEventListener("click", () => setSide(btn.dataset.side));
    });

    document.querySelectorAll(".scenario-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        CRScenarios.setScenario(btn.dataset.scenario);
        CRMitre.bindMitreAlerts();
        CRBlue.startAiRedLoop();
        CRScenarios.startSimClock();
      });
    });

    document.getElementById("btn-reset")?.addEventListener("click", () => {
      CRCore.clearAllTimers();
      CRCore.resetSimulation(CRCore.getState().scenario);
      CRMitre.bindMitreAlerts();
      CRBlue.startAiRedLoop();
      CRScenarios.startSimClock();
    });

    document.getElementById("terminal-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const input = document.getElementById("terminal-in");
      const line = input.value.trim();
      if (!line) return;
      appendTerminal("ops> " + line);
      CRRed.runCommand(line);
      input.value = "";
      refreshCreds();
      CRScenarios.updateKpi();
    });

    document.querySelectorAll("[data-cmd]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cmd = btn.dataset.cmd;
        appendTerminal("ops> " + cmd);
        CRRed.runCommand(cmd);
        refreshCreds();
        CRScenarios.updateKpi();
      });
    });

    const waf = document.getElementById("waf-slider");
    const edr = document.getElementById("edr-slider");
    waf?.addEventListener("input", () => {
      const v = CRBlue.setWafLevel(Number(waf.value));
      document.getElementById("waf-val").textContent = String(v);
    });
    edr?.addEventListener("input", () => {
      const v = CRBlue.setEdrLevel(Number(edr.value));
      document.getElementById("edr-val").textContent = String(v);
    });

    document.getElementById("btn-rotate")?.addEventListener("click", () => CRBlue.rotateCredentials());
    document.getElementById("btn-isolate-web")?.addEventListener("click", () => {
      CRBlue.isolateHost("web-01");
      CRScenarios.updateKpi();
    });
    document.getElementById("honeypot-select")?.addEventListener("change", (e) => {
      CRBlue.setHoneypotDisguise(e.target.value);
    });

    document.getElementById("btn-packets")?.addEventListener("click", () => {
      document.getElementById("packet-drawer")?.classList.add("open");
      refreshPackets();
    });
    document.getElementById("packet-close")?.addEventListener("click", () => {
      document.getElementById("packet-drawer")?.classList.remove("open");
    });

    document.getElementById("btn-pause")?.addEventListener("click", () => CRScenarios.pause());
    document.getElementById("btn-resume")?.addEventListener("click", () => CRScenarios.resume());
    document.querySelectorAll(".speed-btn").forEach((b) => {
      b.addEventListener("click", () => CRScenarios.setSpeed(Number(b.dataset.speed)));
    });
    document.getElementById("btn-step")?.addEventListener("click", () => CRScenarios.stepTick());

    document.getElementById("audio-toggle")?.addEventListener("change", (e) => {
      CRScenarios.setAudioEnabled(e.target.checked);
    });

    const debrief = document.getElementById("debrief-modal");
    if (debrief && typeof debrief.showModal === "function") {
      CRCore.on("gameover", () => {
        try {
          debrief.showModal();
        } catch (err) {
          debrief.classList.add("open");
        }
      });
    }
  }

  const coreReset = CyberRange.resetSimulation;

  Object.assign(CyberRange, {
    resetSimulation: (id) => {
      CRCore.clearAllTimers();
      coreReset(id);
      CRBlue.startAiRedLoop();
      CRScenarios.startSimClock();
      CRScenarios.applyBrief();
      CRScenarios.updateKpi();
      return CRCore.getState();
    },
    setSide,
    getSide: () => CRCore.getState().side,
    setScenario: (id) => CRScenarios.setScenario(id),
    getScenario: () => CRCore.getState().scenario,
    runCommand: (line) => CRRed.runCommand(line),
    getCredentials: () => CRCore.credsValid(),
    getHosts: () => CRCore.getState().topo.hosts.map((h) => ({ id: h.id, ip: h.ip, zone: h.zone })),
    getHost: (id) => {
      const h = CRNetwork.hostById(CRCore.getState().topo, id);
      return h ? JSON.parse(JSON.stringify(h)) : null;
    },
    setWafLevel: (n) => CRBlue.setWafLevel(n),
    setEdrLevel: (n) => CRBlue.setEdrLevel(n),
    isolateHost: (id) => CRBlue.isolateHost(id),
    rotateCredentials: () => CRBlue.rotateCredentials(),
    setHoneypotDisguise: (k) => CRBlue.setHoneypotDisguise(k),
    getPackets: () => [...CRCore.getState().packets],
    banPacket: (id) => CRBlue.banPacket(id),
    getAlerts: () => CRMitre.getAlerts(),
    getMitreState: () => CRMitre.getMitreState(),
    setSpeed: (n) => CRScenarios.setSpeed(n),
    pause: () => CRScenarios.pause(),
    resume: () => CRScenarios.resume(),
    stepTick: () => CRScenarios.stepTick(),
    setAudioEnabled: (on) => CRScenarios.setAudioEnabled(on),
    getReport: () => CRScenarios.buildReport(),
    exportReportText: () => CRScenarios.exportReportText(),
    exportReportJson: () => CRScenarios.exportReportJson(),
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wireUi);
  } else {
    wireUi();
  }
})(typeof window !== "undefined" ? window : globalThis);