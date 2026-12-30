/* Boot, input, HUD, public AgeOfSail API */
(function (AOS) {
  const keys = Object.create(null);
  const sim = {
    time: 0,
    paused: false,
    phys: null,
    env: {
      trueWindSpd: 12,
      trueWindDir: 50,
      currentScale: 1,
      gust: 0.25,
      wave: 0.35,
      night: false,
      hideTruth: false,
      dayOfYear: 172,
    },
    ctrl: { rudder: 0, reef: 1 },
    cam: { scale: 92 },
    aw: { spd: 0, dirFrom: 0 },
    sailPreset: "full",
  };

  function $(id) {
    return document.getElementById(id);
  }

  function setText(id, v) {
    const el = $(id);
    if (el) el.textContent = v;
  }

  function applySailPreset(name) {
    sim.sailPreset = name;
    if (name === "full") {
      sim.phys.mainArea = 1;
      sim.phys.jibArea = 1;
      sim.ctrl.reef = 1;
    } else if (name === "battle") {
      sim.phys.mainArea = 0.72;
      sim.phys.jibArea = 0.7;
      sim.ctrl.reef = 0.78;
    } else if (name === "reef") {
      sim.phys.mainArea = 0.42;
      sim.phys.jibArea = 0.4;
      sim.ctrl.reef = 0.5;
    } else if (name === "bare") {
      sim.phys.mainArea = 0.04;
      sim.phys.jibArea = 0.02;
      sim.ctrl.reef = 0.2;
    }
    const sa = $("sail-area");
    if (sa) sa.value = String(Math.round(((sim.phys.mainArea + sim.phys.jibArea) / 2) * 100));
  }

  function tick(dt) {
    if (sim.paused) {
      if (AOS.Nav && AOS.Nav.step) AOS.Nav.step(dt);
      return;
    }
    const gust = 1 + Math.sin(sim.time * 0.7) * sim.env.gust * 0.18 + Math.sin(sim.time * 1.9) * sim.env.gust * 0.08;
    const env = {
      trueWindSpd: sim.env.trueWindSpd * gust,
      trueWindDir: sim.env.trueWindDir + Math.sin(sim.time * 0.33) * sim.env.gust * 6,
      gust: sim.env.gust,
      wave: sim.env.wave,
    };
    AOS.Scenarios.rememberWind(env.trueWindSpd, env.trueWindDir);
    let rudder = sim.ctrl.rudder;
    if (keys.ArrowLeft || keys.KeyA) rudder = -1;
    else if (keys.ArrowRight || keys.KeyD) rudder = 1;
    else if (!sim.helmDrag) rudder *= 0.82;
    rudder = AOS.clamp(rudder, -1, 1);
    sim.ctrl.rudder = rudder;
    sim.phys.rudder = rudder;
    if (keys.KeyW) {
      sim.phys.mainArea = AOS.clamp(sim.phys.mainArea + dt * 0.25, 0, 1);
      sim.phys.jibArea = AOS.clamp(sim.phys.jibArea + dt * 0.25, 0, 1);
    }
    if (keys.KeyS) {
      sim.phys.mainArea = AOS.clamp(sim.phys.mainArea - dt * 0.25, 0, 1);
      sim.phys.jibArea = AOS.clamp(sim.phys.jibArea - dt * 0.25, 0, 1);
    }
    if (keys.KeyQ) {
      sim.phys.autoTrim = false;
      sim.phys.sailAngle = AOS.clamp(sim.phys.sailAngle - dt * 18, 0, 90);
    }
    if (keys.KeyE) {
      sim.phys.autoTrim = false;
      sim.phys.sailAngle = AOS.clamp(sim.phys.sailAngle + dt * 18, 0, 90);
    }
    AOS.Physics.step(sim.phys, sim.ctrl, env, dt);
    AOS.World.step(sim.phys, dt, sim.time, sim.env.currentScale);
    if (AOS.World.stepParticles) AOS.World.stepParticles(dt, sim.time, sim.env.currentScale);
    AOS.Scenarios.step(sim.phys, dt);
    if (AOS.Nav && AOS.Nav.step) AOS.Nav.step(dt, sim.time);
    if (AOS.Audio && AOS.Audio.update) AOS.Audio.update(sim.phys, sim.env, dt);
    sim.aw = AOS.Physics.apparentWind(env.trueWindDir, env.trueWindSpd, sim.phys.hdg, sim.phys.stw);
    sim.time += dt;
    AOS.Render.pushWake(sim);
  }

  function hud() {
    const st = getState();
    setText("hud-stw", st.stw.toFixed(2) + " kn");
    setText("hud-sog", st.sog.toFixed(2) + " kn");
    setText("hud-hdg", st.hdg.toFixed(0) + "°");
    setText("hud-cog", st.cog.toFixed(0) + "°");
    setText("hud-heel", st.heel.toFixed(1) + "°");
    setText("hud-tws", st.trueWindSpd.toFixed(1) + " kn");
    setText("hud-twd", st.trueWindDir.toFixed(0) + "°");
    setText("hud-aws", st.appWindSpd.toFixed(1) + " kn");
    setText("hud-awa", st.awa.toFixed(0) + "°");
    setText("hud-twa", st.twa.toFixed(0) + "°");
    setText("hud-lift", st.lift.toFixed(2));
    setText("hud-drag", st.drag.toFixed(2));
    setText("hud-drive", st.drive.toFixed(2));
    setText("hud-leeway", st.leeway.toFixed(1) + "°");
    const hide = sim.env.hideTruth || (AOS.World.state && AOS.World.state.hideTruth);
    if (hide) {
      setText("hud-lat", "□□°□□′");
      setText("hud-lon", "□□°□□′");
    } else {
      setText("hud-lat", AOS.formatLat(st.lat));
      setText("hud-lon", AOS.formatLon(st.lon));
    }
    setText("hud-depth", st.depth.toFixed(1) + " m");
    const m = st.mission || {};
    setText("hud-mission", m.name || "自由巡航");
    setText("hud-miles", (m.miles || 0).toFixed(2) + " nm");
    setText("hud-vmg", (m.vmgAvg || 0).toFixed(2) + " kn");
    setText("hud-eta", m.eta ? m.eta.toFixed(1) + " h" : "—");
    setText("hud-grade", m.grade || "—");
    const warn = $("warn-banner");
    if (warn) {
      let msg = "";
      if (st.aground) msg = "搁浅！船体受损，请抛锚脱浅。";
      else if (st.inIrons) msg = "死风区 In-Irons：帆面失速拍打，请抢风转向。";
      else if (Math.abs(st.heel) > 22) msg = "横倾过大，舵效下降，建议缩帆。";
      else if (st.luffing) msg = "帆面抖动：攻角不足或过于顶风。";
      warn.textContent = msg;
      warn.className = msg ? (st.aground || Math.abs(st.heel) > 22 ? "danger" : "warn") : "";
    }
    const nav = AOS.Nav && AOS.Nav.inspect ? AOS.Nav.inspect() : {};
    if (nav.lockedAlt != null) {
      setText("read-hs", Number(nav.lockedAlt).toFixed(2) + "°");
    }
    if (nav.lastFix) {
      setText("read-lat", AOS.formatLat(nav.lastFix.lat));
      setText("read-lon", AOS.formatLon(nav.lastFix.lon));
    }
    if (AOS.Nav) {
      const dec = AOS.Nav.sunDeclination(sim.env.dayOfYear);
      setText("read-dec", dec.toFixed(2) + "°");
    }
    const rb = $("rating-banner");
    if (rb && nav.rating) rb.textContent = `${nav.rating} · 误差 ${Number(nav.fixErrorNm || 0).toFixed(2)} nm`;
  }

  function getState() {
    const ll = AOS.World.toLatLon(AOS.World.state.x, AOS.World.state.y);
    const aw = sim.aw.spd ? sim.aw : AOS.Physics.apparentWind(sim.env.trueWindDir, sim.env.trueWindSpd, sim.phys.hdg, sim.phys.stw);
    return {
      stw: sim.phys.stw,
      sog: AOS.World.state.sog,
      hdg: sim.phys.hdg,
      cog: AOS.World.state.cog,
      heel: sim.phys.heel,
      trueWindSpd: sim.env.trueWindSpd,
      trueWindDir: sim.env.trueWindDir,
      appWindSpd: aw.spd,
      appWindDir: aw.dirFrom,
      twa: AOS.degDiff(sim.env.trueWindDir, sim.phys.hdg),
      awa: AOS.degDiff(aw.dirFrom, sim.phys.hdg),
      sailAngle: sim.phys.sailAngle,
      luffing: !!sim.phys.luffing,
      inIrons: !!sim.phys.inIrons,
      tacking: !!sim.phys.tacking,
      jibing: !!sim.phys.jibing,
      lift: sim.phys.lift,
      drag: sim.phys.drag,
      drive: sim.phys.drive,
      leeway: sim.phys.leeway,
      x: AOS.World.state.x,
      y: AOS.World.state.y,
      lat: ll.lat,
      lon: ll.lon,
      aground: !!AOS.World.state.aground,
      anchored: !!AOS.World.state.anchored,
      damage: AOS.World.state.damage,
      depth: AOS.World.depthAt(AOS.World.state.x, AOS.World.state.y),
      mainArea: sim.phys.mainArea,
      jibArea: sim.phys.jibArea,
      night: !!sim.env.night,
      mission: AOS.Scenarios.mission,
    };
  }

  function bind() {
    window.addEventListener("keydown", (e) => {
      keys[e.code] = true;
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => {
      keys[e.code] = false;
    });

    const helm = $("helm-wheel");
    if (helm) {
      const setFromEvent = (ev) => {
        const r = helm.getBoundingClientRect();
        const x = (ev.clientX || (ev.touches && ev.touches[0].clientX) || 0) - r.left - r.width / 2;
        sim.ctrl.rudder = AOS.clamp(x / (r.width * 0.45), -1, 1);
      };
      helm.addEventListener("pointerdown", (e) => {
        sim.helmDrag = true;
        helm.setPointerCapture(e.pointerId);
        setFromEvent(e);
      });
      helm.addEventListener("pointermove", (e) => {
        if (sim.helmDrag) setFromEvent(e);
      });
      helm.addEventListener("pointerup", () => {
        sim.helmDrag = false;
        sim.ctrl.rudder *= 0.2;
      });
    }

    const on = (id, fn) => {
      const el = $(id);
      if (el) el.addEventListener("click", fn);
    };
    on("night-toggle", () => {
      sim.env.night = !sim.env.night;
      document.body.classList.toggle("night", sim.env.night);
      if (AOS.Audio) AOS.Audio.click();
    });
    on("audio-toggle", () => {
      if (!AOS.Audio) return;
      AOS.Audio.unlock();
      AOS.Audio.setMuted(!AOS.Audio.muted);
      if (!AOS.Audio.muted) AOS.Audio.start();
    });
    on("btn-sextant", () => AgeOfSail.openSextant());
    on("sextant-close", () => AOS.Nav && AOS.Nav.close());
    on("btn-chart", () => {
      const p = $("chart-panel");
      if (p) p.classList.toggle("open");
    });
    on("btn-anchor", () => AgeOfSail.setAnchor(!AOS.World.state.anchored));
    on("btn-kedge", () => AgeOfSail.kedge());
    on("btn-pause", () => {
      sim.paused = !sim.paused;
      const btn = $("btn-pause");
      if (btn) btn.textContent = sim.paused ? "继续" : "暂停";
    });
    on("sail-full", () => applySailPreset("full"));
    on("sail-battle", () => applySailPreset("battle"));
    on("sail-reef", () => applySailPreset("reef"));
    on("sail-bare", () => applySailPreset("bare"));
    on("scenario-tea", () => AgeOfSail.setScenario("tea"));
    on("scenario-current", () => AgeOfSail.setScenario("current"));
    on("scenario-storm", () => AgeOfSail.setScenario("storm"));
    on("chart-zoom-in", () => AOS.Chart && AOS.Chart.zoom(1.2));
    on("chart-zoom-out", () => AOS.Chart && AOS.Chart.zoom(1 / 1.2));
    on("chart-reset", () => AOS.Chart && AOS.Chart.resetView());
    on("toggle-dr", () => {
      if (AOS.Chart) AOS.Chart.view.showDR = !AOS.Chart.view.showDR;
    });
    on("btn-lock-sight", () => {
      if (!AOS.Nav) return;
      const hs = AOS.Nav.lockReading();
      if (Number.isFinite(hs)) setText("read-hs", hs.toFixed(2) + "°");
    });
    on("btn-solve-fix", () => {
      const sol = AgeOfSail.solveNoonFix({});
      if (sol && sol.ok) {
        setText("read-hs", sol.hs.toFixed(2) + "°");
        setText("read-ho", sol.ho.toFixed(2) + "°");
        setText("read-lat", AOS.formatLat(sol.lat));
        setText("read-lon", AOS.formatLon(sol.lon));
      }
    });
    on("btn-plot-fix", () => {
      const nav = AOS.Nav.inspect();
      if (nav.lastFix) AgeOfSail.plotFix(nav.lastFix.lat, nav.lastFix.lon);
    });

    const bindRange = (id, fn) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener("input", () => fn(Number(el.value)));
    };
    bindRange("wind-speed", (v) => {
      sim.env.trueWindSpd = v;
    });
    bindRange("wind-dir", (v) => {
      sim.env.trueWindDir = v;
    });
    bindRange("current-scale", (v) => {
      sim.env.currentScale = v;
    });
    bindRange("gust-scale", (v) => {
      sim.env.gust = v;
    });
    bindRange("wave-scale", (v) => {
      sim.env.wave = v;
    });
    bindRange("sail-area", (v) => {
      sim.phys.mainArea = v / 100;
      sim.phys.jibArea = v / 100;
    });
    bindRange("sail-angle", (v) => {
      sim.phys.autoTrim = false;
      sim.phys.sailAngle = v;
    });
    bindRange("index-err", (v) => AOS.Nav && AOS.Nav.setIndexErr(v));
    bindRange("eye-height", (v) => {
      if (AOS.Nav) AOS.Nav.eyeHeightM = v;
    });
    bindRange("noon-gmt", (v) => AOS.Nav && AOS.Nav.setNoonGmt(v));

    const arm = $("sextant-canvas");
    if (arm) {
      let drag = false;
      arm.addEventListener("pointerdown", (e) => {
        drag = true;
        arm.setPointerCapture(e.pointerId);
      });
      arm.addEventListener("pointermove", (e) => {
        if (!drag || !AOS.Nav) return;
        const r = arm.getBoundingClientRect();
        const y = e.clientY - r.top;
        AOS.Nav.setArm(AOS.clamp(90 - (y / r.height) * 90, 0, 120));
      });
      arm.addEventListener("pointerup", () => {
        drag = false;
      });
    }

    const chart = $("chart-canvas");
    if (chart) {
      let last = null;
      chart.addEventListener("pointerdown", (e) => {
        last = { x: e.clientX, y: e.clientY };
        chart.setPointerCapture(e.pointerId);
      });
      chart.addEventListener("pointermove", (e) => {
        if (!last || !AOS.Chart) return;
        AOS.Chart.pan(e.clientX - last.x, e.clientY - last.y);
        last = { x: e.clientX, y: e.clientY };
      });
      chart.addEventListener("pointerup", () => {
        last = null;
      });
      chart.addEventListener("wheel", (e) => {
        e.preventDefault();
        if (AOS.Chart) AOS.Chart.zoom(e.deltaY > 0 ? 0.9 : 1.1);
      }, { passive: false });
    }
  }

  function loop(ts) {
    if (!loop.last) loop.last = ts;
    const dt = Math.min(0.05, (ts - loop.last) / 1000);
    loop.last = ts;
    try {
      tick(dt);
      AOS.Render.draw(sim);
      hud();
    } catch (err) {
      loop.lastError = String(err && err.message ? err.message : err);
    }
    requestAnimationFrame(loop);
  }

  function boot() {
    sim.phys = AOS.Physics.defaultState();
    if (AOS.World.ensureParticles) AOS.World.ensureParticles(280);
    AOS.Scenarios.apply("free", sim.env);
    sim.phys.hdg = 95;
    sim.phys.stw = 4.8;
    bind();
    window.AgeOfSail = {
      ready: true,
      sim,
      physics: AOS.Physics,
      getState,
      inspectPolar: () => AOS.Physics.inspectPolar(sim.phys, sim.env),
      inspectWorld: () => AOS.World.inspect(),
      inspectNav: () => {
        const n = AOS.Nav && AOS.Nav.inspect ? AOS.Nav.inspect() : {};
        n.muted = AOS.Audio ? AOS.Audio.muted : true;
        n.hideTruth = !!(sim.env.hideTruth || (AOS.World.state && AOS.World.state.hideTruth));
        n.sextantOpen = !!(AOS.Nav && AOS.Nav.sextantOpen);
        return n;
      },
      setHeading: (deg) => {
        sim.phys.hdg = AOS.normDeg(deg);
      },
      simTick: (seconds) => {
        const steps = Math.max(1, Math.round(seconds / 0.05));
        for (let i = 0; i < steps; i++) tick(0.05);
      },
      setScenario: (id) => AOS.Scenarios.apply(id, sim.env),
      openSextant: () => {
        if (AOS.Nav) AOS.Nav.open();
        const p = $("sextant-panel");
        if (p) {
          p.classList.add("open");
          p.hidden = false;
          p.setAttribute("data-open", "true");
        }
        AOS.Render.draw(sim);
      },
      setMuted: (m) => {
        if (!AOS.Audio) return;
        if (!m) AOS.Audio.unlock();
        AOS.Audio.setMuted(!!m);
      },
      canvasStats: (sel) => AOS.Render.canvasStats(sel),
      teleport: (x, y) => {
        AOS.World.state.x = x;
        AOS.World.state.y = y;
        AOS.World.state.aground = AOS.World.checkAground(x, y);
      },
      teleportToIsland: (id) => AOS.World.teleportToIsland(id),
      kedge: () => AOS.World.kedge(),
      setAnchor: (on) => AOS.World.setAnchor(!!on),
      horizonCorr: () => (AOS.Nav ? AOS.Nav.horizonCorr() : 0),
      solveNoonFix: (opts) => AOS.Nav.solvePosition(opts || {}),
      plotFix: (lat, lon) => AOS.Chart.setUserFix(lat, lon),
      ratingForError: (nm) => AOS.Chart.ratingNm(nm),
      setSailPreset: (name) => applySailPreset(name),
    };
    requestAnimationFrame(loop);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})(window.AOS);
