(function (global) {
  "use strict";

  const MC = global.MetroCraftCore;

  function lineStations(line) {
    const ids = line.stations.slice();
    if (line.loop && ids.length > 2) ids.push(ids[0]);
    return ids;
  }

  function hopTime(a, b) {
    return Math.max(1.1, MC.dist(a, b) * 1.35);
  }

  MC.buildGraph = function () {
    const stations = MC.stationMap();
    const nodes = [];
    const adj = Object.create(null);
    function addNode(id) {
      if (!adj[id]) {
        adj[id] = [];
        nodes.push(id);
      }
    }
    function addEdge(a, b, cost, meta) {
      addNode(a); addNode(b);
      adj[a].push({ to: b, cost: cost, meta: meta });
    }
    (MC.state.network.stations || []).forEach(function (s) {
      addNode("S:" + s.id);
    });
    (MC.state.network.lines || []).forEach(function (line) {
      const ids = lineStations(line);
      ids.forEach(function (sid) {
        addNode("L:" + line.id + ":" + sid);
        addEdge("S:" + sid, "L:" + line.id + ":" + sid, 0.35, { type: "board", lineId: line.id, stationId: sid });
        addEdge("L:" + line.id + ":" + sid, "S:" + sid, MC.TRANSFER_PENALTY, { type: "alight", lineId: line.id, stationId: sid });
      });
      for (let i = 1; i < ids.length; i++) {
        const a = stations[ids[i - 1]];
        const b = stations[ids[i]];
        if (!a || !b) continue;
        const cost = hopTime(a, b);
        addEdge("L:" + line.id + ":" + a.id, "L:" + line.id + ":" + b.id, cost, { type: "ride", lineId: line.id, from: a.id, to: b.id });
        if (!line.loop) {
          addEdge("L:" + line.id + ":" + b.id, "L:" + line.id + ":" + a.id, cost, { type: "ride", lineId: line.id, from: b.id, to: a.id });
        } else {
          addEdge("L:" + line.id + ":" + b.id, "L:" + line.id + ":" + a.id, cost, { type: "ride", lineId: line.id, from: b.id, to: a.id });
        }
      }
      const serving = {};
      line.stations.forEach(function (sid) { serving[sid] = true; });
      Object.keys(serving).forEach(function (sid) {
        (MC.state.network.lines || []).forEach(function (other) {
          if (other.id === line.id) return;
          if (other.stations.indexOf(sid) >= 0) {
            addEdge(
              "L:" + line.id + ":" + sid,
              "L:" + other.id + ":" + sid,
              MC.TRANSFER_PENALTY,
              { type: "transfer", stationId: sid, fromLine: line.id, toLine: other.id }
            );
          }
        });
      });
    });
    return { nodes: nodes, adj: adj };
  };

  MC.shortestPath = function (fromId, toId) {
    if (fromId === toId) return { cost: 0, legs: [], transfers: 0, nodes: [fromId] };
    const g = MC.graphCache || (MC.graphCache = MC.buildGraph());
    const start = "S:" + fromId;
    const goal = "S:" + toId;
    const dist = Object.create(null);
    const prev = Object.create(null);
    const used = Object.create(null);
    g.nodes.forEach(function (n) { dist[n] = Infinity; });
    dist[start] = 0;
    for (let k = 0; k < g.nodes.length; k++) {
      let u = null;
      let best = Infinity;
      g.nodes.forEach(function (n) {
        if (!used[n] && dist[n] < best) {
          best = dist[n];
          u = n;
        }
      });
      if (u == null) break;
      used[u] = true;
      if (u === goal) break;
      (g.adj[u] || []).forEach(function (e) {
        const nd = dist[u] + e.cost;
        if (nd < dist[e.to]) {
          dist[e.to] = nd;
          prev[e.to] = { from: u, edge: e };
        }
      });
    }
    if (!isFinite(dist[goal])) return null;
    const legs = [];
    const nodes = [goal];
    let cur = goal;
    while (prev[cur]) {
      legs.push(prev[cur].edge.meta);
      cur = prev[cur].from;
      nodes.push(cur);
    }
    legs.reverse();
    nodes.reverse();
    let transfers = 0;
    let lastLine = null;
    legs.forEach(function (m) {
      if (m && m.lineId) {
        if (lastLine && m.lineId !== lastLine) transfers += 1;
        lastLine = m.lineId;
      }
    });
    return { cost: dist[goal], legs: legs, transfers: transfers, nodes: nodes };
  };

  MC.invalidateGraph = function () {
    MC.graphCache = null;
    MC.pathCache = Object.create(null);
  };

  MC.cachedPath = function (fromId, toId) {
    MC.pathCache = MC.pathCache || Object.create(null);
    const key = fromId + ">" + toId;
    if (!MC.pathCache[key]) MC.pathCache[key] = MC.shortestPath(fromId, toId);
    return MC.pathCache[key];
  };

  function periodFactor() {
    return MC.PERIODS[MC.state.period] || MC.PERIODS.offpeak;
  }

  function pickDestination(origin) {
    const stations = MC.state.network.stations;
    const tide = periodFactor().tide;
    const weights = stations.map(function (s) {
      if (s.id === origin.id) return 0;
      const t = MC.TYPES[s.type] || MC.TYPES.residential;
      let w = t.attract;
      if (tide > 0) {
        if (origin.type === "residential" && (s.type === "commercial" || s.type === "hub" || s.type === "campus")) w *= 2.4;
        if (origin.type === "commercial") w *= 0.45;
      } else if (tide < 0) {
        if ((origin.type === "commercial" || origin.type === "hub" || origin.type === "campus") && s.type === "residential") w *= 2.3;
        if (origin.type === "residential") w *= 0.5;
      }
      if (MC.state.period === "night" && s.type === "airport") w *= 1.4;
      return w;
    });
    let sum = weights.reduce(function (a, b) { return a + b; }, 0);
    let r = Math.random() * sum;
    for (let i = 0; i < stations.length; i++) {
      r -= weights[i];
      if (r <= 0) return stations[i];
    }
    return stations[stations.length - 1];
  }

  function emitPassenger(s) {
    const dest = pickDestination(s);
    const path = MC.cachedPath(s.id, dest.id);
    if (!path) return;
    MC.state.passengers.push({
      id: MC.uid("p"),
      origin: s.id,
      dest: dest.id,
      at: s.id,
      status: "waiting",
      path: path,
      legIndex: 0,
      born: MC.state.simTime,
      lineId: null,
    });
    s.waiting = (s.waiting || 0) + 1;
  }

  function spawnPassengers(dtMin) {
    const demand = periodFactor().demand;
    (MC.state.network.stations || []).forEach(function (s) {
      const t = MC.TYPES[s.type] || MC.TYPES.residential;
      let rate = t.gen * demand * 2.4;
      if (periodFactor().tide > 0 && s.type === "residential") rate *= 1.9;
      if (periodFactor().tide > 0 && (s.type === "commercial" || s.type === "hub")) rate *= 0.55;
      if (periodFactor().tide < 0 && (s.type === "commercial" || s.type === "hub" || s.type === "campus")) rate *= 1.85;
      if (periodFactor().tide < 0 && s.type === "residential") rate *= 0.6;
      s._acc = (s._acc || 0) + rate * dtMin;
      while (s._acc >= 1) {
        s._acc -= 1;
        emitPassenger(s);
      }
    });
    if (MC.state.passengers.length > 1200) {
      MC.state.passengers.splice(0, MC.state.passengers.length - 1200);
    }
  }

  function spawnTrains() {
    MC.state.trains = [];
    (MC.state.network.lines || []).forEach(function (line) {
      const n = Math.max(2, line.trainTarget || 4);
      const half = Math.ceil(n / 2);
      for (let d = 0; d < 2; d++) {
        const dir = d === 0 ? 1 : -1;
        const count = d === 0 ? half : n - half;
        const ids = lineStations(line);
        const hops = Math.max(1, ids.length - 1);
        for (let i = 0; i < count; i++) {
          const spread = ((i + 0.35) / Math.max(1, count)) * hops;
          const pos = dir > 0 ? spread : hops - spread;
          MC.state.trains.push({
            id: MC.uid("t"),
            lineId: line.id,
            dir: dir,
            consist: line.consist || 6,
            capacity: (line.consist || 6) * 50,
            onboard: [],
            pos: pos,
            progress: pos / hops,
            speed: MC.CRUISE,
            dwell: 0.2 + i * 0.15,
            load: 0,
            delay: 0,
          });
        }
      }
    });
  }

  MC.resetSim = function () {
    MC.invalidateGraph();
    MC.state.passengers = [];
    MC.state.odFlows = [];
    MC.state.simTime = MC.state.period === "morning" ? 7 * 60 + 40 : MC.state.period === "evening" ? 18 * 60 + 10 : MC.state.period === "night" ? 22 * 60 + 20 : 11 * 60 + 10;
    (MC.state.network.stations || []).forEach(function (s) {
      s.waiting = 0;
      s.boarded = 0;
      s.alighted = 0;
      s._acc = 0;
    });
    spawnTrains();
    (MC.state.network.stations || []).forEach(function (s, idx) {
      if (idx % 2 === 0) emitPassenger(s);
    });
  };

  function nextRide(pax) {
    const legs = pax.path.legs || [];
    for (let i = pax.legIndex; i < legs.length; i++) {
      if (legs[i] && legs[i].type === "ride") return { index: i, leg: legs[i] };
    }
    return null;
  }

  function alightIfNeeded(train, stationId) {
    const line = MC.lineMap()[train.lineId];
    const remain = [];
    train.onboard.forEach(function (pax) {
      const ride = nextRide(pax);
      const shouldLeave = !ride || ride.leg.to === stationId || pax.dest === stationId;
      if (shouldLeave) {
        pax.at = stationId;
        pax.lineId = null;
        const st = MC.stationMap()[stationId];
        if (st) st.alighted = (st.alighted || 0) + 1;
        if (pax.dest === stationId) {
          pax.status = "arrived";
          pax.arrivedAt = MC.state.simTime;
        } else {
          pax.status = "waiting";
          pax.legIndex = ride ? ride.index + 1 : pax.legIndex + 1;
          if (st) st.waiting = (st.waiting || 0) + 1;
        }
      } else remain.push(pax);
    });
    train.onboard = remain;
  }

  function boardAt(train, stationId) {
    const line = MC.lineMap()[train.lineId];
    if (!line) return;
    const ids = lineStations(line);
    const waiting = MC.state.passengers.filter(function (p) {
      return p.status === "waiting" && p.at === stationId;
    });
    waiting.forEach(function (pax) {
      if (train.onboard.length >= train.capacity) return;
      const ride = nextRide(pax);
      if (!ride || ride.leg.lineId !== train.lineId) return;
      const fromIdx = ids.indexOf(ride.leg.from);
      const toIdx = ids.indexOf(ride.leg.to);
      if (fromIdx < 0 || toIdx < 0) return;
      const wantDir = toIdx > fromIdx ? 1 : -1;
      if (!line.loop && wantDir !== train.dir) return;
      pax.status = "onboard";
      pax.lineId = train.lineId;
      pax.legIndex = ride.index;
      train.onboard.push(pax);
      const st = MC.stationMap()[stationId];
      if (st) {
        st.waiting = Math.max(0, (st.waiting || 0) - 1);
        st.boarded = (st.boarded || 0) + 1;
      }
    });
  }

  function stationIdAt(line, pos) {
    const ids = lineStations(line);
    const n = Math.max(1, ids.length - 1);
    let idx = Math.round(pos);
    if (line.loop) idx = ((idx % n) + n) % n;
    else idx = MC.clamp(idx, 0, n);
    return ids[idx];
  }

  function advanceTrain(train, dt) {
    const line = MC.lineMap()[train.lineId];
    if (!line || line.stations.length < 2) return;
    const ids = lineStations(line);
    const hops = Math.max(1, ids.length - 1);
    const stations = MC.stationMap();
    train.consist = line.consist || train.consist;
    train.capacity = train.consist * 50;
    if (typeof train.pos !== "number") train.pos = (train.progress || 0) * hops;
    if (train.dwell > 0) {
      train.dwell -= dt;
      train.speed = 0;
      train.progress = MC.clamp(train.pos / hops, 0, 1);
      boardAt(train, stationIdAt(line, train.pos));
      train.load = train.onboard.length / Math.max(1, train.capacity);
      return;
    }
    const cruise = MC.CRUISE * (0.88 + train.consist * 0.015);
    if (train.speed < cruise) train.speed = Math.min(cruise, train.speed + MC.ACCEL * 8 * dt);
    const prev = train.pos;
    train.pos += train.dir * train.speed * dt;
    let arrived = false;
    if (line.loop) {
      if (train.pos >= hops) train.pos -= hops;
      if (train.pos < 0) train.pos += hops;
      arrived = Math.floor(train.pos + 1e-6) !== Math.floor(prev + 1e-6);
    } else {
      if (train.pos >= hops) {
        train.pos = hops;
        train.dir = -1;
        arrived = true;
      } else if (train.pos <= 0) {
        train.pos = 0;
        train.dir = 1;
        arrived = true;
      } else if (train.dir > 0 && Math.floor(train.pos) > Math.floor(prev)) {
        train.pos = Math.floor(train.pos);
        arrived = true;
      } else if (train.dir < 0 && Math.ceil(train.pos) < Math.ceil(prev)) {
        train.pos = Math.ceil(train.pos);
        arrived = true;
      }
    }
    if (arrived) {
      train.dwell = 2.1;
      const sid = stationIdAt(line, train.pos);
      alightIfNeeded(train, sid);
      boardAt(train, sid);
    }
    train.progress = MC.clamp(train.pos / hops, 0, 1);
    train.load = train.onboard.length / Math.max(1, train.capacity);
    const a = stations[stationIdAt(line, train.pos)];
    if (a && (a.waiting || 0) > 70) train.delay += dt * 0.02;
  }

  function refreshOD() {
    const map = Object.create(null);
    MC.state.passengers.forEach(function (p) {
      if (p.status === "arrived") return;
      const key = p.origin + ">" + p.dest;
      map[key] = (map[key] || 0) + 1;
    });
    MC.state.odFlows = Object.keys(map).map(function (k) {
      const parts = k.split(">");
      return { from: parts[0], to: parts[1], count: map[k] };
    }).sort(function (a, b) { return b.count - a.count; });
  }

  MC.stationLoad = function (s) {
    const wait = (s.waiting || 0) / 36;
    const interchange = MC.isInterchange(s.id) ? 0.12 : 0;
    return MC.clamp(wait + interchange, 0, 1.2);
  };

  MC.lineLoad = function (lineId) {
    const trains = MC.state.trains.filter(function (t) { return t.lineId === lineId; });
    if (!trains.length) return 0;
    return trains.reduce(function (a, t) { return a + (t.load || 0); }, 0) / trains.length;
  };

  MC.simTick = function (dtSec) {
    const speed = MC.state.paused ? 0 : MC.state.speed;
    if (speed <= 0) return;
    const dt = dtSec * speed;
    MC.state.simTime += dt * 0.55;
    spawnPassengers(dt * 0.55);
    MC.state.trains.forEach(function (tr) { advanceTrain(tr, dt); });
    MC.state.passengers = MC.state.passengers.filter(function (p) {
      return p.status !== "arrived" || MC.state.simTime - (p.arrivedAt || 0) < 8;
    });
    (MC.state.network.stations || []).forEach(function (s) {
      s.waiting = MC.state.passengers.filter(function (p) {
        return p.status === "waiting" && p.at === s.id;
      }).length;
    });
    refreshOD();
    if (MC.updateKPI) MC.updateKPI();
    if (MC.updateAdvice) MC.updateAdvice();
    if (MC.maybeAlert) MC.maybeAlert();
  };

  MC.setTrainTarget = function (lineId, n) {
    const line = MC.lineMap()[lineId];
    if (!line) return;
    line.trainTarget = MC.clamp(n, 2, 10);
    spawnTrains();
  };

  MC.setConsist = function (lineId, consist) {
    const line = MC.lineMap()[lineId];
    if (!line) return;
    line.consist = consist;
    MC.state.trains.forEach(function (t) {
      if (t.lineId === lineId) {
        t.consist = consist;
        t.capacity = consist * 50;
      }
    });
  };
})(window);
