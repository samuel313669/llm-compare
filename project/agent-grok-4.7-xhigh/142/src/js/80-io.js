(function (global) {
  "use strict";

  const MC = global.MetroCraftCore;

  MC.exportPNG = function () {
    const canvas = MC.canvasEl;
    MC.render(canvas);
    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = (MC.state.network.name || "metrocraft") + ".png";
    a.click();
    return url;
  };

  MC.exportJSON = function () {
    const payload = {
      app: "MetroCraft GIS",
      scenarioId: MC.state.scenarioId,
      period: MC.state.period,
      theme: MC.state.theme,
      network: MC.state.network,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = (MC.state.network.name || "metrocraft") + ".json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 500);
    return payload;
  };

  MC.importJSON = function (text) {
    const data = typeof text === "string" ? JSON.parse(text) : text;
    const net = data.network || data;
    if (!net || !Array.isArray(net.stations) || !Array.isArray(net.lines)) {
      throw new Error("线网 JSON 缺少 stations 或 lines");
    }
    MC.pushHistory();
    MC.state.network = MC.clone(net);
    if (data.scenarioId) MC.state.scenarioId = data.scenarioId;
    if (data.period) MC.state.period = data.period;
    if (data.theme) MC.state.theme = data.theme;
    MC.state.selectedLineId = MC.state.network.lines[0] ? MC.state.network.lines[0].id : null;
    MC.invalidateGraph();
    MC.resetSim();
    MC.fitCamera(MC.canvasEl);
    return MC.state.network;
  };

  MC.resetCity = function () {
    MC.loadScenario(MC.state.scenarioId || "xinggang");
    MC.resetSim();
  };
})(window);
