(function (global) {
  "use strict";

  const MC = global.MetroCraftCore;

  MC.updateKPI = function () {
    const arrived = MC.state.passengers.filter(function (p) { return p.status === "arrived"; });
    const live = MC.state.passengers.filter(function (p) { return p.status !== "arrived"; });
    const sample = arrived.length ? arrived : live.slice(0, 40);
    let timeSum = 0;
    let xferSum = 0;
    sample.forEach(function (p) {
      const cost = p.path ? p.path.cost : 8;
      timeSum += cost;
      xferSum += p.path ? p.path.transfers : 0;
    });
    const n = Math.max(1, sample.length);
    const avgTime = timeSum / n;
    const avgXfer = xferSum / n;
    const trains = MC.state.trains || [];
    const load = trains.length ? trains.reduce(function (a, t) { return a + (t.load || 0); }, 0) / trains.length : 0;
    const stranded = (MC.state.network.stations || []).reduce(function (a, s) { return a + (s.waiting || 0); }, 0);
    const delay = trains.length ? trains.reduce(function (a, t) { return a + (t.delay || 0); }, 0) / trains.length : 0;
    const punctual = MC.clamp(1 - delay / 8, 0.55, 0.995);
    let km = 0;
    const stations = MC.stationMap();
    (MC.state.network.lines || []).forEach(function (line) {
      const ids = line.stations.slice();
      if (line.loop && ids.length) ids.push(ids[0]);
      for (let i = 1; i < ids.length; i++) {
        const a = stations[ids[i - 1]];
        const b = stations[ids[i]];
        if (a && b) km += MC.dist(a, b);
      }
    });
    const boarded = (MC.state.network.stations || []).reduce(function (a, s) { return a + (s.boarded || 0); }, 0);
    const benefit = km > 0 ? boarded / km : 0;
    let score = 100;
    score -= Math.max(0, avgTime - 12) * 1.6;
    score -= avgXfer * 6;
    score -= Math.max(0, load - 0.72) * 40;
    score -= Math.min(25, stranded / 8);
    score -= (1 - punctual) * 30;
    score = MC.clamp(score, 28, 99);
    let grade = "D";
    if (score >= 92) grade = "S";
    else if (score >= 84) grade = "A";
    else if (score >= 74) grade = "B";
    else if (score >= 62) grade = "C";
    MC.state.kpis = {
      avgTime: avgTime,
      avgXfer: avgXfer,
      load: load,
      stranded: stranded,
      punctual: punctual,
      benefit: benefit,
      score: score,
      grade: grade,
      km: km,
    };
    return MC.state.kpis;
  };

  MC.updateAdvice = function () {
    const cards = [];
    const stations = MC.state.network.stations || [];
    const ranked = stations.slice().sort(function (a, b) {
      return MC.stationLoad(b) - MC.stationLoad(a);
    });
    ranked.slice(0, 3).forEach(function (s) {
      const load = MC.stationLoad(s);
      if (load < 0.42) return;
      const pct = Math.round(load * 100);
      cards.push({
        id: "hub-" + s.id,
        title: s.name + " 枢纽负荷 " + pct + "%",
        text: s.name + " 站台滞留 " + Math.round(s.waiting || 0) + " 人，负荷 " + pct + "%。建议增开分流联络线或提高途经线路发车密度，并加挂编组。",
        stationId: s.id,
        lineId: (MC.linesOfStation(s.id)[0] || {}).id || null,
      });
    });
    (MC.state.network.lines || []).forEach(function (line) {
      const load = MC.lineLoad(line.id);
      if (load < 0.78) return;
      cards.push({
        id: "line-" + line.id,
        title: line.name + " 满载率 " + Math.round(load * 100) + "%",
        text: line.name + " 当前平均满载率 " + Math.round(load * 100) + "%，运力偏紧。建议将该线编组提升至 8 节，并增加 1–2 列车。",
        stationId: line.stations[Math.floor(line.stations.length / 2)] || null,
        lineId: line.id,
      });
    });
    const flows = (MC.state.odFlows || []).slice(0, 12);
    flows.forEach(function (f) {
      const path = MC.cachedPath(f.from, f.to);
      if (!path) return;
      const a = MC.stationMap()[f.from];
      const b = MC.stationMap()[f.to];
      if (!a || !b) return;
      const direct = MC.dist(a, b) * 1.35;
      if (path.cost > direct * 2.1 && path.transfers >= 1) {
        cards.push({
          id: "od-" + f.from + "-" + f.to,
          title: a.name + " → " + b.name + " 绕行偏高",
          text: a.name + " 前往 " + b.name + " 预计 " + path.cost.toFixed(1) + " 分钟、换乘 " + path.transfers + " 次，明显高于空间直线耗时。建议增设直达联络或优化换乘通道。",
          stationId: f.from,
          lineId: null,
        });
      }
    });
    if (cards.length < 3) {
      const busy = ranked[0];
      if (busy) {
        cards.push({
          id: "watch-" + busy.id,
          title: "持续观察 " + busy.name,
          text: busy.name + " 是当前相对繁忙节点。可在早高峰为其途经线路加开临客，并关注换乘步行负荷。",
          stationId: busy.id,
          lineId: (MC.linesOfStation(busy.id)[0] || {}).id || null,
        });
      }
      const line = (MC.state.network.lines || [])[0];
      if (line) {
        cards.push({
          id: "fleet-" + line.id,
          title: line.name + " 保持弹性运力",
          text: "建议为 " + line.name + " 预留可加挂编组，平峰维持 6 节，高峰切换 8 节以吸收潮汐客流。",
          stationId: line.stations[0] || null,
          lineId: line.id,
        });
      }
      cards.push({
        id: "period-watch",
        title: "按潮汐调整发车间隔",
        text: "早高峰居住区出发需求上升，晚高峰商务区回流明显。可按时段切换列车数，避免平峰空驶与高峰爆仓。",
        stationId: (stations[0] || {}).id || null,
        lineId: null,
      });
    }
    MC.state.advice = cards.slice(0, 5);
    return MC.state.advice;
  };

  MC.focusAdvice = function (id) {
    const card = (MC.state.advice || []).find(function (c) { return c.id === id; }) || MC.state.advice[0];
    if (!card) return null;
    MC.state.focus = { stationId: card.stationId, lineId: card.lineId, adviceId: card.id };
    if (card.stationId) MC.state.selectedStationId = card.stationId;
    if (card.lineId) MC.state.selectedLineId = card.lineId;
    const st = MC.stationMap()[card.stationId];
    if (st) {
      MC.state.camera.x = -st.x * MC.CELL;
      MC.state.camera.y = -st.y * MC.CELL;
      MC.state.camera.scale = Math.max(MC.state.camera.scale, 1.15);
    }
    return card;
  };
})(window);
