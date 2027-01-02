(function (global) {
  "use strict";

  const MC = global.MetroCraftCore;

  const PALETTE = ["#d64545", "#2f6fdb", "#2f9e6b", "#e09a2b", "#8a5ad6", "#1f9aaa", "#c45b8c", "#6b7c3a"];

  function selectedLine() {
    return MC.lineMap()[MC.state.selectedLineId] || null;
  }

  MC.addLine = function (name, color) {
    MC.pushHistory();
    const line = {
      id: MC.uid("ln"),
      name: name || ("新线 " + ((MC.state.network.lines.length || 0) + 1)),
      color: color || PALETTE[MC.state.network.lines.length % PALETTE.length],
      stations: [],
      loop: false,
      branch: false,
      consist: 6,
      trainTarget: 2,
    };
    MC.state.network.lines.push(line);
    MC.state.selectedLineId = line.id;
    MC.invalidateGraph();
    if (MC.resetSim) MC.resetSim();
    return line;
  };

  MC.deleteLine = function (lineId) {
    const id = lineId || MC.state.selectedLineId;
    if (!id) return;
    MC.pushHistory();
    MC.state.network.lines = MC.state.network.lines.filter(function (l) { return l.id !== id; });
    MC.state.selectedLineId = MC.state.network.lines[0] ? MC.state.network.lines[0].id : null;
    MC.invalidateGraph();
    if (MC.resetSim) MC.resetSim();
  };

  MC.renameLine = function (lineId, name) {
    const line = MC.lineMap()[lineId || MC.state.selectedLineId];
    if (!line || !name) return;
    MC.pushHistory();
    line.name = name;
  };

  MC.setLineColor = function (lineId, color) {
    const line = MC.lineMap()[lineId || MC.state.selectedLineId];
    if (!line || !color) return;
    MC.pushHistory();
    line.color = color;
  };

  MC.addStation = function (x, y, type, name) {
    const snap = MC.snapGrid(x, y);
    const hit = MC.state.network.stations.find(function (s) {
      return s.x === snap.x && s.y === snap.y;
    });
    if (hit) return hit;
    MC.pushHistory();
    const station = {
      id: MC.uid("st"),
      name: name || ("新站" + (MC.state.network.stations.length + 1)),
      x: snap.x,
      y: snap.y,
      type: type || "residential",
      waiting: 0,
      boarded: 0,
      alighted: 0,
    };
    MC.state.network.stations.push(station);
    MC.state.selectedStationId = station.id;
    const line = selectedLine();
    if (line && line.stations.indexOf(station.id) < 0) line.stations.push(station.id);
    MC.invalidateGraph();
    if (MC.resetSim) MC.resetSim();
    return station;
  };

  MC.deleteStation = function (sid) {
    const id = sid || MC.state.selectedStationId;
    if (!id) return;
    MC.pushHistory();
    MC.state.network.stations = MC.state.network.stations.filter(function (s) { return s.id !== id; });
    MC.state.network.lines.forEach(function (line) {
      line.stations = line.stations.filter(function (x) { return x !== id; });
    });
    MC.state.selectedStationId = null;
    MC.invalidateGraph();
    if (MC.resetSim) MC.resetSim();
  };

  MC.moveStation = function (sid, x, y) {
    const s = MC.stationMap()[sid];
    if (!s) return;
    const snap = MC.snapGrid(x, y);
    if (s.x === snap.x && s.y === snap.y) return;
    s.x = snap.x;
    s.y = snap.y;
    MC.invalidateGraph();
  };

  MC.extendLine = function (lineId, sid, where) {
    const line = MC.lineMap()[lineId || MC.state.selectedLineId];
    if (!line || !sid) return;
    if (line.stations.indexOf(sid) >= 0 && !line.loop) return;
    MC.pushHistory();
    if (where === "head") line.stations.unshift(sid);
    else line.stations.push(sid);
    MC.invalidateGraph();
    if (MC.resetSim) MC.resetSim();
  };

  MC.insertStation = function (lineId, sid, afterId) {
    const line = MC.lineMap()[lineId || MC.state.selectedLineId];
    if (!line || !sid) return;
    MC.pushHistory();
    const idx = afterId ? line.stations.indexOf(afterId) : line.stations.length - 1;
    const at = idx < 0 ? line.stations.length : idx + 1;
    if (line.stations.indexOf(sid) < 0) line.stations.splice(at, 0, sid);
    MC.invalidateGraph();
    if (MC.resetSim) MC.resetSim();
  };

  MC.toggleLoop = function (lineId) {
    const line = MC.lineMap()[lineId || MC.state.selectedLineId];
    if (!line) return;
    MC.pushHistory();
    line.loop = !line.loop;
    if (line.loop) line.branch = false;
    MC.invalidateGraph();
    if (MC.resetSim) MC.resetSim();
  };

  MC.toggleBranch = function (lineId) {
    const line = MC.lineMap()[lineId || MC.state.selectedLineId];
    if (!line) return;
    MC.pushHistory();
    line.branch = !line.branch;
    if (line.branch) line.loop = false;
  };

  MC.setStationType = function (sid, type) {
    const s = MC.stationMap()[sid || MC.state.selectedStationId];
    if (!s || !MC.TYPES[type]) return;
    MC.pushHistory();
    s.type = type;
  };

  MC.undo = function () {
    if (!MC.state.history.length) return false;
    MC.state.future.push(MC.snapshot());
    MC.restore(MC.state.history.pop());
    MC.invalidateGraph();
    if (MC.resetSim) MC.resetSim();
    return true;
  };

  MC.redo = function () {
    if (!MC.state.future.length) return false;
    MC.state.history.push(MC.snapshot());
    MC.restore(MC.state.future.pop());
    MC.invalidateGraph();
    if (MC.resetSim) MC.resetSim();
    return true;
  };

  MC.hitStation = function (world, radius) {
    const r = radius == null ? 0.45 : radius;
    let best = null;
    let bestD = r;
    (MC.state.network.stations || []).forEach(function (s) {
      const d = Math.hypot(s.x - world.x, s.y - world.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    });
    return best;
  };
})(window);
