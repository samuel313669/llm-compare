/* Simulation loop, controls, public API */
(function () {
  const sim = {
    boat: {
      hdg: 95,
      stw: 3.2,
      heel: 8,
      cog: 95,
      sog: 3.2,
      tackSide: 1,
      luffing: false,
      rudder: 0,
      mainArea: 0.85,
      jibArea: 0.65,
      sailAngle: 18,
      leewaySpd: 0,
      leewayHdg: 95,
      roll: 0,
      lift: 0,
      drag: 0,
    },
    ctrl: { reef: 1 },
    env: {
      trueWindDir: 35,
      trueWindSpd: 9,
      currentStrength: 1,
      gust: 0,
      wave: 0.5,
      night: false,
      simTimeMs: 12 * 3600000,
      dayOfYear: 172,
    },
    ui: { sextantOpen: false },
    mission: null,
    keys: {},
    paused: false,
  };

  function updateHud() {
    const b = sim.boat;
    const e = sim.env;
    const aw = AOS.Physics.apparentWind(e.trueWindDir, e.trueWindSpd, b.hdg, b.stw);
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set('hud-stw', `${b.stw.toFixed(1)} kn STW`);
    set('hud-sog', `${b.sog.toFixed(1)} kn SOG`);
    set('hud-hdg', `${b.hdg.toFixed(0)}° HDG`);
    set('hud-cog', `${b.cog.toFixed(0)}° COG`);
    set('hud-twd', `${e.trueWindDir.toFixed(0)}°@${e.trueWindSpd.toFixed(0)}kn`);
    set('hud-aw', `${aw.spd.toFixed(1)} kn AW`);
    set('hud-heel', `${b.heel.toFixed(0)}°`);
    set('hud-lift', `L ${b.lift.toFixed(1)}`);
    set('hud-drag', `D ${b.drag.toFixed(1)}`);
    set('hud-warn', b.heel > 32 ? '横倾过大' : b.luffing ? '死风拍帆' : AOS.World.state.aground ? '搁浅' : '');
    const gmt = new Date(sim.env.simTimeMs);
    const ch = document.getElementById('chrono-face');
    if (ch) {
      ch.textContent = `GMT ${String(gmt.getUTCHours()).padStart(2, '0')}:${String(gmt.getUTCMinutes()).padStart(2, '0')}:${String(gmt.getUTCSeconds()).padStart(2, '0')}`;
    }
    const sun = document.querySelector('.sun-disc');
    if (sun) {
      const alt = AOS.Nav.measuredAltitude();
      sun.style.top = `${46 - alt * 0.55}%`;
    }
    const pos = AOS.Chart.toLatLon(AOS.World.state.x, AOS.World.state.y);
    if (!AOS.Nav.hideTruth) {
      set('hud-pos', `${pos.lat.toFixed(2)}°N ${pos.lon.toFixed(2)}°E`);
    } else {
      set('hud-pos', '— 天文定位 —');
    }
    drawCompass(aw);
  }

  function drawCompass(aw) {
    const c = document.getElementById('compass-canvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width;
    const h = c.height;
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) * 0.42;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10,22,45,0.75)';
    ctx.beginPath();
    ctx.arc(cx, cy, R + 6, 0, AOS.TAU);
    ctx.fill();
    ctx.strokeStyle = '#c9a227';
    ctx.stroke();

    const drawArrow = (deg, len, color, label) => {
      const r = AOS.degToRad(deg - 90);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(r) * len, cy + Math.sin(r) * len);
      ctx.stroke();
      ctx.font = '10px sans-serif';
      ctx.fillText(label, cx + Math.cos(r) * (len + 10), cy + Math.sin(r) * (len + 10));
    };

    drawArrow(sim.env.trueWindDir, R * 0.55, '#5ec8ff', '真风');
    drawArrow(aw.dirFrom, R * 0.7, '#a8ffb0', '视风');
    drawArrow(sim.boat.hdg, R * 0.85, '#f0c14a', '船首');
    drawArrow(sim.boat.cog, R * 0.65, '#ff9a6a', '航迹');
  }

  function bindControls() {
    const wheel = document.getElementById('helm-wheel');
    if (wheel) {
      let dragging = false;
      wheel.addEventListener('pointerdown', (e) => {
        dragging = true;
        wheel.setPointerCapture(e.pointerId);
      });
      wheel.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const rect = wheel.getBoundingClientRect();
        const ang = Math.atan2(e.clientX - (rect.left + rect.width / 2), e.clientY - (rect.top + rect.height / 2));
        sim.boat.rudder = AOS.clamp(ang * 1.8, -1, 1);
      });
      wheel.addEventListener('pointerup', () => {
        dragging = false;
      });
    }

    document.getElementById('btn-sextant')?.addEventListener('click', () => {
      AOS.Nav.openSextant();
      AOS.Audio.clickBrass();
      document.getElementById('sextant-panel')?.classList.add('open');
    });
    document.getElementById('btn-close-sextant')?.addEventListener('click', () => {
      AOS.Nav.closeSextant();
      document.getElementById('sextant-panel')?.classList.remove('open');
    });
    document.getElementById('sextant-arm')?.addEventListener('input', (e) => {
      AOS.Nav.armDeg = Number(e.target.value);
    });
    document.getElementById('btn-lock-alt')?.addEventListener('click', () => {
      AOS.Nav.lockedAlt = AOS.Nav.measuredAltitude();
      AOS.Audio.clickBrass();
    });
    document.getElementById('btn-plot-fix')?.addEventListener('click', () => {
      const s = AOS.Nav.solvePosition(AOS.World.state);
      if (s.ok) AOS.Chart.setUserFix(s.lat, s.lon);
    });
    document.getElementById('btn-anchor')?.addEventListener('click', () => {
      AOS.World.castAnchor(!AOS.World.state.anchored);
    });
    document.getElementById('btn-kedge')?.addEventListener('click', () => AOS.World.kedging());

    document.getElementById('wind-dir')?.addEventListener('input', (e) => {
      sim.env.trueWindDir = Number(e.target.value);
    });
    document.getElementById('wind-spd')?.addEventListener('input', (e) => {
      sim.env.trueWindSpd = Number(e.target.value);
    });
    document.getElementById('current-toggle')?.addEventListener('change', (e) => {
      sim.env.currentStrength = e.target.checked ? 1 : 0.1;
    });
    document.getElementById('night-toggle')?.addEventListener('change', (e) => {
      sim.env.night = e.target.checked;
      document.body.classList.toggle('night', sim.env.night);
    });
    document.getElementById('audio-toggle')?.addEventListener('click', (e) => {
      const m = AOS.Audio.toggle(true);
      e.target.textContent = m ? '音效关' : '音效开';
    });
    document.getElementById('dr-toggle')?.addEventListener('change', (e) => {
      AOS.Chart.showDR = e.target.checked;
    });

    for (const btn of document.querySelectorAll('[data-reef]')) {
      btn.addEventListener('click', () => {
        sim.ctrl.reef = Number(btn.dataset.reef);
        document.querySelectorAll('[data-reef]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    }
    for (const btn of document.querySelectorAll('[data-scenario]')) {
      btn.addEventListener('click', () => AOS.Scenarios.activate(sim, btn.dataset.scenario));
    }

    window.addEventListener('keydown', (e) => {
      sim.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
      sim.keys[e.code] = false;
    });
  }

  function readKeys(dt) {
    let r = sim.boat.rudder;
    if (sim.keys.ArrowLeft || sim.keys.KeyA) r -= 1.8 * dt;
    if (sim.keys.ArrowRight || sim.keys.KeyD) r += 1.8 * dt;
  sim.boat.rudder = AOS.clamp(r, -1, 1);
    if (sim.keys.KeyW) sim.boat.mainArea = AOS.clamp(sim.boat.mainArea + dt * 0.35, 0.2, 1);
    if (sim.keys.KeyS) sim.boat.mainArea = AOS.clamp(sim.boat.mainArea - dt * 0.35, 0.2, 1);
    if (sim.keys.KeyQ) sim.boat.sailAngle = AOS.clamp(sim.boat.sailAngle - 20 * dt, 8, 42);
    if (sim.keys.KeyE) sim.boat.sailAngle = AOS.clamp(sim.boat.sailAngle + 20 * dt, 8, 42);
  }

  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!sim.paused) {
      readKeys(dt);
      sim.env.simTimeMs += dt * 3600000 * 0.12;
      sim.boat.roll = Math.sin(now * 0.002) * 1.2;

      const step = AOS.Physics.step(sim.boat, sim.ctrl, sim.env, dt);
      sim.boat.stw = Math.max(0, sim.boat.stw + step.dstw);
      sim.boat.hdg = AOS.normDeg(sim.boat.hdg + step.dhdg);
      sim.boat.heel = AOS.clamp(sim.boat.heel + step.dheel, 0, 45);
      sim.boat.luffing = step.luffing;
      sim.boat.tackSide = step.tackSide;
      sim.boat.leewaySpd = step.leewaySpd;
      sim.boat.leewayHdg = step.leewayHdg;
      sim.boat.lift = step.lift;
      sim.boat.drag = step.drag;

      const motion = AOS.World.integrateMotion(sim.boat, dt, sim.env);
      sim.boat.sog = motion.sog;
      sim.boat.cog = motion.cog;

      AOS.Chart.recordPoint(AOS.World.state, sim.boat, sim.boat.sog, sim.boat.cog);
      AOS.Chart.tickDR(AOS.World.state, sim.boat, dt, motion.cur?.x * 0.01);
      AOS.Scenarios.tickMission(sim, dt);
      AOS.Audio.update(sim.env, sim.boat);
    }
    updateHud();
    AOS.Render.frame(now);
    requestAnimationFrame(tick);
  }

  function boot() {
    AOS.Nav.init(sim);
    AOS.Render.init(sim);
    AOS.Render.resize();
    window.addEventListener('resize', () => AOS.Render.resize());
    bindControls();
    AOS.Scenarios.activate(sim, 'tea');
    const cc = document.getElementById('compass-canvas');
    if (cc) {
      cc.width = 160;
      cc.height = 160;
    }
    requestAnimationFrame(tick);
  }

  window.AgeOfSail = {
    ready: true,
    sim,
    getState() {
      const w = AOS.World.state;
      const pos = AOS.Chart.toLatLon(w.x, w.y);
      const aw = AOS.Physics.apparentWind(sim.env.trueWindDir, sim.env.trueWindSpd, sim.boat.hdg, sim.boat.stw);
      return {
        stw: sim.boat.stw,
        sog: sim.boat.sog,
        hdg: sim.boat.hdg,
        cog: sim.boat.cog,
        heel: sim.boat.heel,
        luffing: sim.boat.luffing,
        lat: pos.lat,
        lon: pos.lon,
        trueWindDir: sim.env.trueWindDir,
        trueWindSpd: sim.env.trueWindSpd,
        apparentWindSpd: aw.spd,
        apparentWindFrom: aw.dirFrom,
        inIrons: Math.abs(aw.twa) < 35,
        lift: sim.boat.lift,
        drag: sim.boat.drag,
        mission: sim.mission,
        aground: w.aground,
        anchored: w.anchored,
      };
    },
    physics: AOS.Physics,
    inspectVectors() {
      const st = this.getState();
      const aw0 = AOS.Physics.apparentWind(st.trueWindDir, st.trueWindSpd, st.hdg, 0);
      const awS = AOS.Physics.apparentWind(st.trueWindDir, st.trueWindSpd, st.hdg, st.stw);
      return { atRest: aw0, moving: awS, st };
    },
    simTick(seconds) {
      const wasPaused = sim.paused;
      sim.paused = true;
      const dt = 1 / 60;
      for (let i = 0; i < seconds * 60; i++) {
        const step = AOS.Physics.step(sim.boat, sim.ctrl, sim.env, dt);
        sim.boat.stw = Math.max(0, sim.boat.stw + step.dstw);
        sim.boat.hdg = AOS.normDeg(sim.boat.hdg + step.dhdg);
        const motion = AOS.World.integrateMotion(sim.boat, dt, sim.env);
        sim.boat.sog = motion.sog;
        sim.boat.cog = motion.cog;
        AOS.Chart.recordPoint(AOS.World.state, sim.boat, sim.boat.sog, sim.boat.cog);
        AOS.Chart.tickDR(AOS.World.state, sim.boat, dt, motion.cur?.x * 0.01);
      }
      sim.paused = wasPaused;
    },
    setRudder(v) {
      sim.boat.rudder = AOS.clamp(v, -1, 1);
    },
    setHeading(h) {
      sim.boat.hdg = AOS.normDeg(h);
    },
    setWind(dir, spd) {
      sim.env.trueWindDir = dir;
      sim.env.trueWindSpd = spd;
    },
    canvasStats(selector = '#sea-canvas') {
      const c = document.querySelector(selector);
      const ctx = c.getContext('2d');
      const w = c.width;
      const h = c.height;
      const data = ctx.getImageData(0, 0, w, h).data;
      let nonBlank = 0;
      const colors = new Set();
      for (let i = 0; i < data.length; i += 4 * 8) {
        const a = data[i + 3];
        if (a > 8) {
          nonBlank++;
          colors.add(`${data[i] >> 4},${data[i + 1] >> 4},${data[i + 2] >> 4}`);
        }
      }
      const corner = [data[0], data[1], data[2]];
      return { nonBlank, colors: colors.size, corner, w, h };
    },
    inspectPolar() {
      const tws = sim.env.trueWindSpd;
      const vmg = AOS.Physics.vmgAngles(tws, sim.ctrl.reef);
      const twa = Math.abs(AOS.degDiff(sim.env.trueWindDir, sim.boat.hdg));
      return {
        tws,
        currentTwa: twa,
        bsp: sim.boat.stw,
        vmgUp: vmg.upwind,
        vmgDown: vmg.downwind,
        hullMax: AOS.Physics.hullSpeedKnots(),
      };
    },
    inspectWorld() {
      const w = AOS.World.state;
      const cur = AOS.World.sampleCurrent(w.x, w.y, sim.env.currentStrength);
      return {
        islands: AOS.World.islands.length,
        depth: AOS.World.depthAt(w.x, w.y),
        current: cur,
        track: AOS.Chart.track.length,
        dr: AOS.Chart.drTrack.length,
      };
    },
    inspectNav() {
      return {
        sextantOpen: sim.ui.sextantOpen,
        locked: AOS.Nav.lockedAlt != null,
        hideTruth: AOS.Nav.hideTruth,
        chronometer: sim.env.simTimeMs,
      };
    },
    openSextant: () => {
      AOS.Nav.openSextant();
      document.getElementById('sextant-panel')?.classList.add('open');
    },
    setScenario: (id) => AOS.Scenarios.activate(sim, id),
    setMuted: (m) => {
      AOS.Audio.muted = m;
      if (m) AOS.Audio.stop();
    },
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();