/* MITRE matrix and SOC alert timeline UI logic */
(function (global) {
  "use strict";

  let filterSev = "all";

  function renderMitre(container) {
    if (!container) return;
    const state = CRCore.getState();
    container.innerHTML = "";
    CRNetwork.MITRE_TECHNIQUES.forEach((t) => {
      const st = state.mitre[t.tech] || { red: false, blue: false };
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "mitre-cell" + (st.red ? " lit-red" : "") + (st.blue ? " lit-blue" : "");
      cell.dataset.tech = t.tech;
      cell.innerHTML =
        "<span class='tech-id'>" +
        t.tech +
        "</span><span class='tech-name'>" +
        t.tactic +
        "</span>";
      cell.addEventListener("click", () => showMitreDetail(t));
      container.appendChild(cell);
    });
  }

  function showMitreDetail(tech) {
    const panel = document.getElementById("mitre-detail");
    if (!panel) return;
    const state = CRCore.getState();
    const st = state.mitre[tech.tech] || { events: [] };
    const evHtml = st.events
      .map((e) => "<li>" + Math.round(e.t / 1000) + "s · " + (e.who === "red" ? "红队" : "蓝队") + "</li>")
      .join("");
    panel.innerHTML =
      "<h4>" +
      tech.tech +
      " · " +
      tech.name +
      "</h4><p>" +
      tech.desc +
      "</p><ul>" +
      (evHtml || "<li>暂无关联事件</li>") +
      "</ul>";
  }

  function renderAlerts(listEl, badgeEl) {
    if (!listEl) return;
    const state = CRCore.getState();
    const items = state.alerts.filter((a) => filterSev === "all" || a.sev === filterSev);
    listEl.innerHTML = "";
    items.slice(0, 40).forEach((a) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "alert-row sev-" + a.sev.toLowerCase() + (a.read ? "" : " unread");
      row.innerHTML =
        "<span class='sev'>" +
        a.sev +
        "</span><span class='title'>" +
        a.title +
        "</span><span class='time'>" +
        Math.round(a.t / 1000) +
        "s</span>";
      row.addEventListener("click", () => {
        a.read = true;
        state.alertUnread = Math.max(0, state.alertUnread - 1);
        if (badgeEl) badgeEl.textContent = state.alertUnread > 0 ? String(state.alertUnread) : "";
        if (a.hostId) {
          CRTopology.setFocus(a.hostId);
          CRCore.emit("focus-host", { hostId: a.hostId });
        }
        showMitreDetail(CRNetwork.MITRE_TECHNIQUES.find((t) => t.tech === a.mitreTech) || CRNetwork.MITRE_TECHNIQUES[0]);
        renderAlerts(listEl, badgeEl);
      });
      listEl.appendChild(row);
    });
    if (badgeEl) badgeEl.textContent = state.alertUnread > 0 ? String(state.alertUnread) : "";
  }

  function bindAlertFilters(buttons) {
    buttons.forEach((btn) => {
      btn.addEventListener("click", () => {
        filterSev = btn.dataset.sev || "all";
        buttons.forEach((b) => b.classList.toggle("active", b === btn));
        const list = document.getElementById("alert-list");
        const badge = document.getElementById("alert-unread");
        renderAlerts(list, badge);
      });
    });
  }

  function bindMitreAlerts() {
    const mitreGrid = document.getElementById("mitre-grid");
    const alertList = document.getElementById("alert-list");
    const badge = document.getElementById("alert-unread");
    renderMitre(mitreGrid);
    renderAlerts(alertList, badge);
    bindAlertFilters(document.querySelectorAll(".alert-filter"));

    CRCore.on("alert", () => renderAlerts(alertList, badge));
    CRCore.on("mitre", () => renderMitre(mitreGrid));
    CRCore.on("reset", () => {
      filterSev = "all";
      renderMitre(mitreGrid);
      renderAlerts(alertList, badge);
    });
  }

  function getAlerts() {
    return CRCore.getState().alerts.map((a) => ({ ...a }));
  }

  function getMitreState() {
    return { ...CRCore.getState().mitre };
  }

  global.CRMitre = { bindMitreAlerts, getAlerts, getMitreState, renderMitre, renderAlerts };
})(typeof window !== "undefined" ? window : globalThis);