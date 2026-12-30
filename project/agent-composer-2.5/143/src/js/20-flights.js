(function (global) {
  "use strict";

  const SR = global.SkyRadarCore;

  SR.TYPES = {
    A388: { wake: "J", cruise: 290, vref: 145, climb: 1800, fuel: 210 },
    B77W: { wake: "H", cruise: 285, vref: 142, climb: 1900, fuel: 190 },
    B789: { wake: "H", cruise: 285, vref: 140, climb: 2000, fuel: 185 },
    A359: { wake: "H", cruise: 285, vref: 140, climb: 2000, fuel: 188 },
    A333: { wake: "H", cruise: 280, vref: 138, climb: 1900, fuel: 175 },
    B744F: { wake: "H", cruise: 290, vref: 150, climb: 1600, fuel: 200 },
    B77F: { wake: "H", cruise: 285, vref: 148, climb: 1700, fuel: 195 },
    A321: { wake: "M", cruise: 275, vref: 136, climb: 2300, fuel: 140 },
    A320: { wake: "M", cruise: 275, vref: 134, climb: 2400, fuel: 135 },
    B738: { wake: "M", cruise: 275, vref: 137, climb: 2400, fuel: 138 },
    E190: { wake: "M", cruise: 265, vref: 128, climb: 2500, fuel: 120 },
    CRJ9: { wake: "M", cruise: 265, vref: 130, climb: 2400, fuel: 118 },
  };

  const ROSTER = [
    { cs: "CCA1208", type: "A333", role: "ARR", gate: "ALFA", alt: 12000, spd: 280, fuel: 78 },
    { cs: "CES532", type: "A320", role: "ARR", gate: "BRAV", alt: 11000, spd: 270, fuel: 64 },
    { cs: "CSN301", type: "B789", role: "ARR", gate: "CHAR", alt: 13000, spd: 280, fuel: 71 },
    { cs: "UAL857", type: "B77W", role: "ARR", gate: "DELT", alt: 14000, spd: 290, fuel: 82 },
    { cs: "CCA1832", type: "A321", role: "ARR", gate: "NRT", alt: 10000, spd: 260, fuel: 58 },
    { cs: "CES2156", type: "B738", role: "ARR", gate: "ALFA", alt: 9000, spd: 250, fuel: 49 },
    { cs: "CSN6401", type: "A359", role: "ARR", gate: "BRAV", alt: 15000, spd: 290, fuel: 88 },
    { cs: "CHH7602", type: "B789", role: "ARR", gate: "CHAR", alt: 8000, spd: 240, fuel: 44 },
    { cs: "CSZ9201", type: "A320", role: "ARR", gate: "DELT", alt: 7000, spd: 230, fuel: 41 },
    { cs: "DKH1128", type: "B738", role: "ARR", gate: "ECHO", alt: 6000, spd: 220, fuel: 36 },
    { cs: "CQH8843", type: "A320", role: "ARR", gate: "INDX", alt: 7500, spd: 230, fuel: 39 },
    { cs: "CDG4471", type: "E190", role: "ARR", gate: "JULI", alt: 6500, spd: 210, fuel: 33 },
    { cs: "CXA8305", type: "B738", role: "ARR", gate: "KILO", alt: 8500, spd: 240, fuel: 47 },
    { cs: "CSC8761", type: "A321", role: "ARR", gate: "LIMA", alt: 9500, spd: 250, fuel: 52 },
    { cs: "CCA4102", type: "B77W", role: "DEP", gate: "WST", alt: 4200, spd: 230, fuel: 96 },
    { cs: "CES5519", type: "A333", role: "DEP", gate: "EST", alt: 5100, spd: 240, fuel: 94 },
    { cs: "CSN3108", type: "A320", role: "DEP", gate: "NRT", alt: 3800, spd: 220, fuel: 91 },
    { cs: "UAL198", type: "B789", role: "DEP", gate: "STH", alt: 6400, spd: 250, fuel: 93 },
    { cs: "CCA1507", type: "A321", role: "DEP", gate: "WST", alt: 7200, spd: 260, fuel: 90 },
    { cs: "CES2330", type: "B738", role: "DEP", gate: "EST", alt: 8000, spd: 270, fuel: 89 },
    { cs: "CSN6288", type: "A359", role: "DEP", gate: "NRT", alt: 9000, spd: 280, fuel: 95 },
    { cs: "CKK221", type: "B77F", role: "DEP", gate: "STH", alt: 5600, spd: 240, fuel: 97 },
    { cs: "CAO1015", type: "B744F", role: "DEP", gate: "WST", alt: 4800, spd: 230, fuel: 92 },
    { cs: "CHH481", type: "E190", role: "DEP", gate: "EST", alt: 3300, spd: 210, fuel: 86 },
    { cs: "AAR332", type: "A333", role: "OVF", gate: "ALFA", alt: 35000, spd: 280, fuel: 70 },
    { cs: "ANA918", type: "B789", role: "OVF", gate: "BRAV", alt: 37000, spd: 285, fuel: 66 },
    { cs: "JAL876", type: "B77W", role: "OVF", gate: "CHAR", alt: 33000, spd: 280, fuel: 61 },
    { cs: "KAL382", type: "A333", role: "OVF", gate: "DELT", alt: 39000, spd: 285, fuel: 74 },
    { cs: "SIA825", type: "A359", role: "OVF", gate: "NRT", alt: 36000, spd: 282, fuel: 69 },
    { cs: "THY072", type: "B77W", role: "OVF", gate: "EST", alt: 34000, spd: 278, fuel: 63 },
    { cs: "QFA129", type: "A388", role: "OVF", gate: "WST", alt: 38000, spd: 290, fuel: 77 },
    { cs: "CPA261", type: "B77W", role: "OVF", gate: "STH", alt: 32000, spd: 276, fuel: 58 },
    { cs: "EVA712", type: "B789", role: "OVF", gate: "BRAV", alt: 40000, spd: 284, fuel: 72 },
    { cs: "FDX518", type: "B77F", role: "OVF", gate: "CHAR", alt: 31000, spd: 274, fuel: 55 },
  ];

  function rolePhase(role) {
    if (role === "ARR") return "进场";
    if (role === "DEP") return "离场";
    if (role === "OVF") return "巡航";
    if (role === "HOLD") return "等待";
    if (role === "APP") return "进近";
    if (role === "LDG") return "着陆";
    return role;
  }

  function spawnPoint(spec, idx) {
    const rec = SR.activeRunways();
    if (spec.role === "DEP") {
      const depIndex = Math.max(0, idx - 14);
      const rwy = SR.landingRunway(depIndex % 2 === 0 ? rec.left : rec.right);
      const outbound = rwy.heading;
      const dist = 7 + depIndex * 4.6;
      const side = (depIndex % 2 === 0 ? 1 : -1) * 0.35;
      return {
        x: rwy.stop.x + Math.sin(outbound * SR.DEG) * dist + Math.sin((outbound + 90) * SR.DEG) * side,
        y: rwy.stop.y + Math.cos(outbound * SR.DEG) * dist + Math.cos((outbound + 90) * SR.DEG) * side,
        heading: outbound,
      };
    }
    const gate = SR.wpById(spec.gate) || SR.WAYPOINTS[5 + (idx % 8)];
    const jitter = ((SR.hashStr(spec.cs) % 17) - 8) * 0.35;
    if (spec.role === "OVF") {
      const ang = (idx * 41 + 12) % 360;
      const r = 44 + (idx % 6) * 2.1;
      return {
        x: Math.sin(ang * SR.DEG) * r,
        y: Math.cos(ang * SR.DEG) * r,
        heading: SR.norm360(ang + 168 + jitter),
      };
    }
    const inbound = SR.bearing(gate.x, gate.y, 0, 0);
    const back = SR.norm360(inbound + 180);
    const spread = 2.4 + (idx % 5) * 2.8;
    return {
      x: gate.x + Math.sin(back * SR.DEG) * spread + jitter * 0.3,
      y: gate.y + Math.cos(back * SR.DEG) * spread - jitter * 0.2,
      heading: inbound,
    };
  }

  SR.deconflictSpawn = function () {
    for (let n = 0; n < 10; n++) {
      for (let i = 0; i < SR.flights.length; i++) {
        for (let j = i + 1; j < SR.flights.length; j++) {
          const a = SR.flights[i];
          const b = SR.flights[j];
          const d = SR.dist(a, b);
          const vert = Math.abs(a.alt - b.alt);
          if (d < 6.2 && vert < 1200) {
            const push = (6.4 - d) * 0.55;
            const ang = d < 0.05 ? (i * 47) : SR.bearing(a.x, a.y, b.x, b.y);
            a.x -= Math.sin(ang * SR.DEG) * push;
            a.y -= Math.cos(ang * SR.DEG) * push;
            b.x += Math.sin(ang * SR.DEG) * push;
            b.y += Math.cos(ang * SR.DEG) * push;
            if (Math.abs(a.alt - b.alt) < 1200) {
              if (a.role === "OVF") a.alt += 1200;
              else b.alt += 1000;
              a.targetAlt = a.alt;
              b.targetAlt = b.role === "ARR" ? Math.max(3000, b.alt - 2000) : b.alt;
            }
          }
        }
      }
    }
  };

  SR.makeFlight = function (spec, idx) {
    const typ = SR.TYPES[spec.type] || SR.TYPES.A320;
    const pos = spawnPoint(spec, idx);
    const rec = SR.activeRunways();
    const rwy = spec.role === "ARR" || spec.role === "DEP" ? (idx % 2 === 0 ? rec.left : rec.right) : "";
    const wind = SR.applyWind(pos.heading, spec.spd, spec.alt);
    const id = "F" + SR.state.nextId++;
    return {
      id: id,
      callsign: spec.cs,
      type: spec.type,
      wake: typ.wake,
      role: spec.role,
      x: pos.x,
      y: pos.y,
      alt: spec.alt,
      ias: spec.spd,
      gs: wind.gs,
      heading: pos.heading,
      track: wind.track,
      crab: wind.crab,
      vs: spec.role === "DEP" ? 1800 : spec.role === "ARR" ? -900 : 0,
      targetHdg: pos.heading,
      targetAlt: spec.role === "DEP" ? Math.min(18000, spec.alt + 8000) : spec.role === "ARR" ? Math.max(3000, spec.alt - 3000) : spec.alt,
      targetSpd: spec.spd,
      fuelMin: spec.fuel,
      fuelPct: SR.clamp(spec.fuel / (typ.fuel / 60) * 8, 18, 98),
      fuelMax: typ.fuel,
      phase: rolePhase(spec.role),
      dest: spec.role === "DEP" ? spec.gate : spec.role === "OVF" ? "OVFLY" : "SKYR",
      runway: rwy,
      history: [],
      histAcc: 0,
      route: spec.role === "ARR" ? (SR.STARS.find(function (s) { return s.wps[0] === spec.gate; }) || SR.STARS[0]).wps.slice() : spec.role === "DEP" ? (SR.SIDS.find(function (s) { return s.wps[s.wps.length - 1] === spec.gate; }) || SR.SIDS[0]).wps.slice() : [],
      wpIndex: 0,
      nav: spec.role === "OVF" ? "HDG" : "ROUTE",
      hold: null,
      clearedILS: false,
      ilsState: "NONE",
      emergency: null,
      emergencyKind: null,
      inStorm: false,
      stormWarn: false,
      labelOffset: { x: 14 + (idx % 3) * 4, y: -18 - (idx % 4) * 3 },
      labelBox: null,
      alive: true,
      spec: spec,
    };
  };

  SR.seedTraffic = function () {
    SR.flights = [];
    SR.state.nextId = 1;
    ROSTER.forEach(function (spec, idx) {
      SR.flights.push(SR.makeFlight(spec, idx));
    });
    SR.deconflictSpawn();
  };

  function followRoute(f) {
    if (!f.route.length) return;
    const id = f.route[Math.min(f.wpIndex, f.route.length - 1)];
    const wp = SR.wpById(id);
    if (!wp) return;
    const d = SR.hypot(wp.x - f.x, wp.y - f.y);
    f.targetHdg = SR.bearing(f.x, f.y, wp.x, wp.y);
    if (d < 1.6 && f.wpIndex < f.route.length - 1) f.wpIndex += 1;
    if (f.role === "ARR" && f.wpIndex >= f.route.length - 1 && d < 2.2) {
      f.nav = "FEED";
      f.targetAlt = Math.min(f.targetAlt, 4000);
      f.targetSpd = Math.min(f.targetSpd, 210);
    }
  }

  function feedToFinal(f) {
    const rec = SR.activeRunways();
    if (!f.runway) f.runway = rec.left;
    const rwy = SR.landingRunway(f.runway);
    const ils = SR.ilsGeometry(f.runway);
    const gate = {
      x: rwy.threshold.x + Math.sin(ils.back * SR.DEG) * 11,
      y: rwy.threshold.y + Math.cos(ils.back * SR.DEG) * 11,
    };
    f.targetHdg = SR.bearing(f.x, f.y, gate.x, gate.y);
    f.targetAlt = Math.min(f.targetAlt, 3200);
    f.targetSpd = Math.min(f.targetSpd, 200);
    const ct = SR.crossTrack(f.x, f.y, rwy);
    const distNm = -ct.along;
    const intercept = Math.abs(SR.angDiff(f.heading, ils.inbound));
    if (!f.clearedILS && distNm > 3 && distNm < 16 && intercept < 28 && f.alt < 4500) {
      SR.issueCommand({ type: "APPR", id: f.id });
    }
  }

  function flyHold(f, dt) {
    if (!f.hold) return;
    const wp = SR.wpById(f.hold.fix) || { x: f.hold.x, y: f.hold.y };
    const brg = SR.bearing(wp.x, wp.y, f.x, f.y);
    const dist = SR.hypot(f.x - wp.x, f.y - wp.y);
    const desired = dist < 1.4 ? SR.norm360(brg + 80) : SR.norm360(brg + 90);
    f.targetHdg = desired;
    f.targetSpd = Math.min(f.targetSpd, 210);
    f.hold.t += dt;
  }

  function recycle(f) {
    const spec = Object.assign({}, f.spec);
    spec.cs = f.callsign;
    const fresh = SR.makeFlight(spec, SR.hashStr(f.callsign) % 30);
    fresh.id = f.id;
    fresh.callsign = f.callsign;
    Object.keys(fresh).forEach(function (k) { f[k] = fresh[k]; });
  }

  SR.tickFlights = function (dt) {
    if (dt <= 0) return;
    SR.flights.forEach(function (f) {
      if (!f.alive) return;
      if (f.nav === "HOLD") flyHold(f, dt);
      else if (f.nav === "DCT" && f.dctFix) {
        const wp = SR.wpById(f.dctFix);
        if (wp) {
          f.targetHdg = SR.bearing(f.x, f.y, wp.x, wp.y);
          if (SR.hypot(wp.x - f.x, wp.y - f.y) < 1.2) f.nav = "HDG";
        }
      } else if (f.nav === "ROUTE") followRoute(f);
      else if (f.nav === "FEED") feedToFinal(f);
      if (f.emergency && (f.nav === "FEED" || f.nav === "ROUTE" || f.role === "ARR")) {
        f.role = "ARR";
        if (f.nav !== "ILS" && f.nav !== "HOLD" && f.nav !== "HDG" && f.nav !== "DCT") feedToFinal(f);
      }
      if (SR.tickILS) SR.tickILS(f, dt);

      const typ = SR.TYPES[f.type] || SR.TYPES.A320;
      const turnRate = (f.wake === "H" || f.wake === "J" ? 1.6 : 3.0) * (f.inStorm ? 0.7 : 1);
      f.heading = SR.turnToward(f.heading, f.targetHdg, turnRate * dt * 60 / 20);
      f.ias = SR.approach(f.ias, f.targetSpd, 2.4 * dt);
      const maxVs = typ.climb;
      const desiredVs = SR.clamp((f.targetAlt - f.alt) * 6.5, -maxVs, maxVs);
      f.vs = SR.approach(f.vs, desiredVs, 500 * dt);
      f.alt = SR.clamp(f.alt + f.vs * dt / 60, 0, 43000);

      const tas = f.ias * (1 + f.alt / 1000 * 0.016);
      const wind = SR.applyWind(f.heading, tas, f.alt);
      f.gs = wind.gs;
      f.crab = wind.crab;
      f.track = wind.track;
      if (f.inStorm) {
        f.heading = SR.norm360(f.heading + Math.sin(SR.state.simTime * 7 + f.x) * 8 * dt);
        f.alt += Math.sin(SR.state.simTime * 9 + f.y) * 40 * dt;
      }

      const distNm = f.gs * dt / 3600;
      f.x += Math.sin(f.track * SR.DEG) * distNm;
      f.y += Math.cos(f.track * SR.DEG) * distNm;

      f.fuelMin = Math.max(0, f.fuelMin - dt / 60);
      f.fuelPct = SR.clamp((f.fuelMin / Math.max(20, f.fuelMax * 0.72)) * 100, 0, 100);

      f.histAcc += dt;
      if (f.histAcc >= 1.15) {
        f.histAcc = 0;
        f.history.push({ x: f.x, y: f.y });
        if (f.history.length > SR.HIST_MAX) f.history.shift();
      }

      if (f.ilsState === "ROLLOUT" || f.phase === "着陆") {
        f.roll = (f.roll || 0) + dt;
        if (f.roll > 8) {
          SR.state.stats.landings += 1;
          recycle(f);
        }
      } else if (SR.hypot(f.x, f.y) > 62) {
        if (f.role === "DEP") SR.state.stats.departures += 1;
        recycle(f);
      }
    });
  };

  SR.predictPoint = function (f, sec) {
    const dist = f.gs * sec / 3600;
    return {
      x: f.x + Math.sin(f.track * SR.DEG) * dist,
      y: f.y + Math.cos(f.track * SR.DEG) * dist,
    };
  };

  SR.initWorld = function () {
    SR.seedTraffic();
    if (SR.seedStorms) SR.seedStorms();
    if (SR.applyScenario) SR.applyScenario(SR.state.scenario);
  };

  SR.refreshPanels = function () {
    const list = document.getElementById("stripList");
    const card = document.getElementById("selectedCard");
    if (!list || !card) return;
    const q = SR.state.search;
    const filt = SR.state.filter;
    const rows = SR.flights.filter(function (f) {
      if (q && f.callsign.indexOf(q) < 0) return false;
      if (filt === "arr") return f.role === "ARR" || f.phase === "进近" || f.phase === "着陆";
      if (filt === "dep") return f.role === "DEP";
      if (filt === "emerg") return !!f.emergency;
      return true;
    }).sort(function (a, b) {
      const ae = a.emergency ? (a.emergency === "MAYDAY" ? 0 : 1) : 2;
      const be = b.emergency ? (b.emergency === "MAYDAY" ? 0 : 1) : 2;
      return ae - be;
    });
    const signature = rows.map(function (f) { return f.id + ":" + (f.emergency || "") + ":" + f.phase; }).join("|") + "|" + SR.state.selectedId;
    if (list.getAttribute("data-sig") !== signature) {
      list.setAttribute("data-sig", signature);
      list.innerHTML = rows.map(function (f) {
        return '<div class="strip" data-id="' + f.id + '"><div class="cs"></div><div class="meta"><span class="idline"></span><span class="altline"></span></div><div class="meta"><span class="spdline"></span><span class="fuelline"></span></div></div>';
      }).join("");
    }
    rows.forEach(function (f) {
      const el = list.querySelector('.strip[data-id="' + f.id + '"]');
      if (!el) return;
      el.classList.toggle("selected", f.id === SR.state.selectedId);
      el.classList.toggle("emerg", f.emergency === "MAYDAY");
      el.classList.toggle("pan", f.emergency === "PANPAN");
      const arrow = f.vs > 150 ? "↑" : f.vs < -150 ? "↓" : "=";
      el.querySelector(".cs").textContent = f.callsign + (f.emergency ? " · " + f.emergency : "");
      el.querySelector(".idline").textContent = f.type + " / " + f.wake + " · " + f.phase;
      el.querySelector(".altline").textContent = SR.fmtAlt(f.alt) + arrow + SR.fmtAlt(f.targetAlt);
      el.querySelector(".spdline").textContent = Math.round(f.ias) + "kt GS" + Math.round(f.gs);
      el.querySelector(".fuelline").textContent = (f.runway || f.dest) + " · 油量 " + Math.round(f.fuelMin) + " min";
    });
    const sel = SR.getFlight(SR.state.selectedId);
    if (!sel) {
      card.innerHTML = '<span class="muted">点击雷达目标或进程单以选中航班</span>';
    } else {
      const arrow = sel.vs > 150 ? "↑" : sel.vs < -150 ? "↓" : "=";
      card.innerHTML =
        "<b>" + sel.callsign + "</b> " + sel.type + " 尾流" + sel.wake + " · " + sel.phase +
        "<br>高度 " + SR.fmtAlt(sel.alt) + arrow + SR.fmtAlt(sel.targetAlt) +
        " · 航向 " + SR.fmtHdg(sel.heading) + " · 地速 " + Math.round(sel.gs) + "kt" +
        "<br>燃油 " + Math.round(sel.fuelMin) + " min / " + Math.round(sel.fuelPct) + "% · " +
        (sel.runway || sel.dest) + (sel.emergency ? " · " + sel.emergency : "") +
        (SR.state.unableMsg ? "<br>" + SR.state.unableMsg : "");
    }
  };

  SR.bindRadarInput = function (canvas) {
    function local(ev) {
      const rect = canvas.getBoundingClientRect();
      const dpr = SR.view.dpr;
      return {
        x: (ev.clientX - rect.left) * (canvas.width / rect.width),
        y: (ev.clientY - rect.top) * (canvas.height / rect.height),
        dpr: dpr,
      };
    }
    function hitLabel(pt) {
      for (let i = SR.flights.length - 1; i >= 0; i--) {
        const b = SR.flights[i].labelBox;
        if (b && pt.x >= b.x && pt.x <= b.x + b.w && pt.y >= b.y && pt.y <= b.y + b.h) return SR.flights[i];
      }
      return null;
    }
    function hitFlight(pt) {
      let best = null;
      let bestD = 16 * SR.view.dpr;
      SR.flights.forEach(function (f) {
        const p = SR.nmToPx(f.x, f.y);
        const d = SR.hypot(p.x - pt.x, p.y - pt.y);
        if (d < bestD) { bestD = d; best = f; }
      });
      return best;
    }
    canvas.addEventListener("mousedown", function (ev) {
      const pt = local(ev);
      const lab = hitLabel(pt);
      if (lab) {
        SR.selectFlight(lab.id);
        SR.state.labelDrag = { id: lab.id, dx: pt.x - (lab.labelBox.x), dy: pt.y - lab.labelBox.y };
        return;
      }
      const f = hitFlight(pt);
      if (f) {
        SR.selectFlight(f.id);
        SR.state.vectorDrag = { id: f.id, x: pt.x, y: pt.y };
      } else {
        SR.selectFlight(null);
      }
    });
    global.addEventListener("mousemove", function (ev) {
      const pt = local(ev);
      if (SR.state.labelDrag) {
        const f = SR.getFlight(SR.state.labelDrag.id);
        if (!f) return;
        const p = SR.nmToPx(f.x, f.y);
        f.labelOffset.x = (pt.x - p.x) / SR.view.dpr;
        f.labelOffset.y = (pt.y - p.y) / SR.view.dpr;
      } else if (SR.state.vectorDrag) {
        SR.state.vectorDrag.x = pt.x;
        SR.state.vectorDrag.y = pt.y;
      }
    });
    global.addEventListener("mouseup", function (ev) {
      if (SR.state.vectorDrag) {
        const f = SR.getFlight(SR.state.vectorDrag.id);
        const pt = local(ev);
        if (f) {
          const p = SR.nmToPx(f.x, f.y);
          if (SR.hypot(pt.x - p.x, pt.y - p.y) > 18 * SR.view.dpr) {
            const nm = SR.pxToNm(pt.x, pt.y);
            const hdg = SR.bearing(f.x, f.y, nm.x, nm.y);
            SR.dragHeading(f.id, hdg);
          }
        }
      }
      SR.state.labelDrag = null;
      SR.state.vectorDrag = null;
    });
  };

  SR.dragHeading = function (id, heading) {
    return SR.issueCommand({ type: "HDG", id: id, heading: heading });
  };
})(window);
