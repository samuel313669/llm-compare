(function () {
  "use strict";
  const { PWREngine, RATED_MWT, RATED_MWE, gridTarget, clamp } = PWR;
  const lerp = (a, b, t) => a + (b - a) * t;
  const engine = new PWREngine({
    onScram(reason) {
      coverOpen = true;
      document.getElementById("scramCover").classList.add("open");
      syncToggles();
      log(reason || "手动紧急停堆 SCRAM：控制棒自由落棒", "r");
      playScram();
    },
    onLog(msg, cls) { log(msg, cls); }
  });
  const S = engine.state;
  const hotState = () => { engine.hotState(); S.loadRej = false; S.rcpTrip = false; S.loca = false; };
  const coldState = () => engine.coldState();
  const alarms = () => engine.alarms();
  const rkLoop = (dt) => engine.rkLoop(dt);
  function doScram(reason) { engine.doScram(reason); }

const particles = { pri: [], stm: [], fw: [], ter: [], vap: [], jet: [], pwr: [] };
  const loadHist = [];
  const recHist = [];
  const logs = [];
  let audio = null;
  let muted = true;
  let humOn = false;
  let coverOpen = false;
  let lastTs = 0;
  let ack = false;
  let histAcc = 0;
  let schematicSize = { w: 1200, h: 620 };

  const gaugeDefs = [
    { id: "mwt", label: "堆芯热功率", unit: "MWt", min: 0, max: 3600, warn: 3300, alarm: 3540 },
    { id: "flux", label: "中子通量", unit: "%", min: 0, max: 120, warn: 108, alarm: 118 },
    { id: "tavg", label: "一回路均温", unit: "°C", min: 40, max: 360, warn: 332, alarm: 343 },
    { id: "prcs", label: "主系统压力", unit: "MPa", min: 0, max: 18, warnLo: 14.2, alarmLo: 13.0, warn: 16.2, alarm: 16.8 },
    { id: "flow", label: "主泵流量", unit: "%", min: 0, max: 120, warnLo: 90, alarmLo: 87 },
    { id: "pstm", label: "蒸汽压力", unit: "MPa", min: 0, max: 9, warn: 7.6, alarm: 8.2 },
    { id: "rpm", label: "汽轮机转速", unit: "RPM", min: 0, max: 1800, warn: 1560, alarm: 1650 },
    { id: "mwe", label: "发电功率", unit: "MWe", min: 0, max: 1200, warn: 1080, alarm: 1150 },
    { id: "freq", label: "电网频率", unit: "Hz", min: 48.5, max: 51.5, warnLo: 49.7, alarmLo: 49.4, warn: 50.3, alarm: 50.6 }
  ];

  function log(msg, cls) {
    const t = simClock();
    logs.unshift({ t, msg, cls: cls || "c" });
    if (logs.length > 80) logs.pop();
    const el = document.getElementById("log");
    el.innerHTML = logs.map((x) => `<div class="${x.cls}">[${x.t}] ${x.msg}</div>`).join("");
  }

  function simClock() {
    const h = Math.floor(S.hour) % 24;
    const m = Math.floor((S.hour % 1) * 60);
    const s = Math.floor((((S.hour % 1) * 60) % 1) * 60);
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }


  /* ---------- audio ---------- */
  function ensureAudio() {
    if (audio) {
      if (audio.ctx.state === "suspended") audio.ctx.resume();
      return audio;
    }
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ctx.destination);
    audio = { ctx, master, hum: null, tickAt: 0, sirenAt: 0 };
    return audio;
  }

  function setMute(m) {
    muted = m;
    document.getElementById("btnMute").classList.toggle("on", muted);
    if (audio) audio.master.gain.setTargetAtTime(muted ? 0 : 0.7, audio.ctx.currentTime, 0.05);
  }

  function startHum() {
    const a = ensureAudio();
    if (a.hum) return;
    const g = a.ctx.createGain();
    g.gain.value = 0.0;
    const o1 = a.ctx.createOscillator();
    o1.type = "sawtooth"; o1.frequency.value = 46;
    const o2 = a.ctx.createOscillator();
    o2.type = "sine"; o2.frequency.value = 92;
    const o3 = a.ctx.createOscillator();
    o3.type = "triangle"; o3.frequency.value = 148;
    const f = a.ctx.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 220;
    const noiseBuf = a.ctx.createBuffer(1, a.ctx.sampleRate * 2, a.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
      last = last * 0.97 + (Math.random() * 2 - 1) * 0.03;
      data[i] = last;
    }
    const noise = a.ctx.createBufferSource();
    noise.buffer = noiseBuf; noise.loop = true;
    const ng = a.ctx.createGain(); ng.gain.value = 0.35;
    o1.connect(f); o2.connect(f); o3.connect(f); noise.connect(ng); ng.connect(f); f.connect(g); g.connect(a.master);
    o1.start(); o2.start(); o3.start(); noise.start();
    a.hum = { g, o1, o2, o3, noise };
  }

  function updateHum() {
    if (!audio || !audio.hum) return;
    const on = humOn && !muted;
    const amp = on ? 0.045 + 0.03 * S.flow + 0.02 * (S.rpm / 1500) : 0;
    audio.hum.g.gain.setTargetAtTime(amp, audio.ctx.currentTime, 0.2);
    audio.hum.o3.frequency.setTargetAtTime(120 + S.rpm * 0.04, audio.ctx.currentTime, 0.2);
  }

  function beep(freq, dur, type, vol) {
    if (muted) return;
    const a = ensureAudio();
    const o = a.ctx.createOscillator();
    const g = a.ctx.createGain();
    o.type = type || "square";
    o.frequency.value = freq;
    g.gain.value = vol || 0.05;
    o.connect(g); g.connect(a.master);
    const t = a.ctx.currentTime;
    g.gain.setValueAtTime(vol || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function playScram() {
    if (muted) { ensureAudio(); }
    const a = ensureAudio();
    const t = a.ctx.currentTime;
    const noiseBuf = a.ctx.createBuffer(1, a.ctx.sampleRate * 0.25, a.ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 1800);
    const src = a.ctx.createBufferSource(); src.buffer = noiseBuf;
    const g = a.ctx.createGain(); g.gain.value = 0.35;
    src.connect(g); g.connect(a.master); src.start(t);
    const o = a.ctx.createOscillator();
    o.type = "sine"; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.28);
    const og = a.ctx.createGain(); og.gain.setValueAtTime(0.28, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(og); og.connect(a.master); o.start(t); o.stop(t + 0.42);
    const hiss = a.ctx.createOscillator();
    hiss.type = "sawtooth"; hiss.frequency.value = 420;
    const hf = a.ctx.createBiquadFilter(); hf.type = "bandpass"; hf.frequency.value = 1400;
    const hg = a.ctx.createGain(); hg.gain.setValueAtTime(0.0001, t + 0.08); hg.gain.exponentialRampToValueAtTime(0.08, t + 0.16); hg.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    hiss.connect(hf); hf.connect(hg); hg.connect(a.master); hiss.start(t); hiss.stop(t + 1.45);
  }

  function audioAlarms(now, al) {
    if (!audio || muted) return;
    if (al.severe && now - audio.sirenAt > 280) {
      audio.sirenAt = now;
      beep(780, 0.12, "square", 0.06);
      setTimeout(() => beep(1180, 0.12, "square", 0.06), 130);
    } else if (al.any && !ack && now - audio.tickAt > 900) {
      audio.tickAt = now;
      beep(880, 0.07, "sine", 0.04);
    }
  }

  /* ---------- drawing helpers ---------- */
  function resizeCanvas(c) {
    const r = c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.floor(r.width * dpr));
    const h = Math.max(2, Math.floor(r.height * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const ctx = c.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: r.width, h: r.height };
  }

  function tempColor(t) {
    const x = clamp((t - 280) / 55, 0, 1);
    const r = Math.round(lerp(50, 255, x));
    const g = Math.round(lerp(150, 90, x));
    const b = Math.round(lerp(255, 40, x));
    return `rgb(${r},${g},${b})`;
  }

  function polyLen(pts) {
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return L;
  }
  function pointOn(pts, t) {
    const L = polyLen(pts);
    let d = ((t % 1) + 1) % 1 * L;
    for (let i = 1; i < pts.length; i++) {
      const seg = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (d <= seg) {
        const u = seg ? d / seg : 0;
        return [lerp(pts[i - 1][0], pts[i][0], u), lerp(pts[i - 1][1], pts[i][1], u)];
      }
      d -= seg;
    }
    return pts[pts.length - 1];
  }
  function strokePipe(ctx, pts, w, color) {
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "#0a0d10"; ctx.lineWidth = w + 4; ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  }
  function drawParticles(ctx, pts, arr, speed, color, size) {
    for (const p of arr) {
      p.t = (p.t + speed * p.s) % 1;
      const [x, y] = pointOn(pts, p.t);
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, y, size * p.s, 0, Math.PI * 2); ctx.fill();
    }
  }

  function layout(w, h) {
    const sx = w / 1280, sy = h / 640;
    const X = (x) => x * sx, Y = (y) => y * sy;
    return {
      sx, sy, X, Y,
      rpv: { x: X(168), y: Y(250), w: X(92), h: Y(250) },
      pzr: { x: X(292), y: Y(78), w: X(54), h: Y(150) },
      rcp: { x: X(78), y: Y(455), r: 28 * Math.min(sx, sy) },
      sg: { x: X(430), y: Y(150), w: X(86), h: Y(250) },
      turb: { x: X(620), y: Y(168), w: X(150), h: Y(78) },
      gen: { x: X(790), y: Y(176), w: X(78), h: Y(62) },
      cond: { x: X(620), y: Y(400), w: X(170), h: Y(70) },
      fwp: { x: X(500), y: Y(455), r: 22 * Math.min(sx, sy) },
      tower: { x: X(1040), y: Y(120) },
      grid: { x: X(1188), y: Y(300) }
    };
  }

  function spawnParticles() {
    const mk = (n) => Array.from({ length: n }, () => ({ t: Math.random(), s: 0.7 + Math.random() * 0.6 }));
    particles.pri = mk(46);
    particles.stm = mk(28);
    particles.fw = mk(22);
    particles.ter = mk(26);
    particles.vap = mk(36);
    particles.jet = mk(18);
    particles.pwr = mk(16);
  }

  function drawHyperboloid(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(-46, 210);
    ctx.bezierCurveTo(-28, 140, -22, 90, -38, 20);
    ctx.lineTo(38, 20);
    ctx.bezierCurveTo(22, 90, 28, 140, 46, 210);
    ctx.closePath();
    ctx.fillStyle = "#1a2228";
    ctx.fill();
    ctx.strokeStyle = "#8aa0b0";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.strokeStyle = "rgba(160,190,210,.25)";
    for (let i = 0; i < 7; i++) {
      const yy = 50 + i * 20;
      const ww = 24 + Math.abs(i - 2) * 3;
      ctx.beginPath(); ctx.moveTo(-ww, yy); ctx.lineTo(ww, yy); ctx.stroke();
    }
    ctx.fillStyle = "#243038";
    ctx.fillRect(-50, 206, 100, 10);
    ctx.restore();
  }

  function drawSchematic(now) {
    const c = document.getElementById("schematic");
    const { ctx, w, h } = resizeCanvas(c);
    schematicSize = { w, h };
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#0a1014";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(70,90,110,.12)";
    for (let x = 0; x < w; x += 28) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 28) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    const L = layout(w, h);
    const { X, Y } = L;
    const priHot = [
      [L.rpv.x + L.rpv.w * 0.72, L.rpv.y + L.rpv.h * 0.22],
      [X(360), Y(168)],
      [L.sg.x + 8, L.sg.y + L.sg.h * 0.18]
    ];
    const priCold = [
      [L.sg.x + 8, L.sg.y + L.sg.h * 0.78],
      [X(360), Y(500)],
      [L.rcp.x + 30, L.rcp.y],
      [L.rpv.x + 8, L.rpv.y + L.rpv.h * 0.78]
    ];
    const surge = [
      [X(250), Y(168)],
      [L.pzr.x + L.pzr.w * 0.5, L.pzr.y + L.pzr.h]
    ];
    const steam = [
      [L.sg.x + L.sg.w, L.sg.y + 28],
      [X(560), Y(150)],
      [L.turb.x, L.turb.y + L.turb.h * 0.5]
    ];
    const exhaust = [
      [L.turb.x + L.turb.w * 0.5, L.turb.y + L.turb.h],
      [L.cond.x + L.cond.w * 0.5, L.cond.y]
    ];
    const feed = [
      [L.cond.x, L.cond.y + L.cond.h * 0.55],
      [L.fwp.x + 24, L.fwp.y],
      [L.sg.x + L.sg.w * 0.5, L.sg.y + L.sg.h]
    ];
    const circ = [
      [L.cond.x + L.cond.w, L.cond.y + L.cond.h * 0.5],
      [X(900), Y(470)],
      [L.tower.x, Y(430)],
      [L.tower.x, Y(250)]
    ];
    const circBack = [
      [L.tower.x - 20, Y(470)],
      [X(900), Y(530)],
      [L.cond.x + L.cond.w * 0.7, L.cond.y + L.cond.h]
    ];

    strokePipe(ctx, priHot, 10, tempColor(S.Thot));
    strokePipe(ctx, priCold, 10, tempColor(S.Tcold));
    strokePipe(ctx, surge, 6, tempColor(S.Tavg));
    strokePipe(ctx, steam, 9, "#dfe8f2");
    strokePipe(ctx, exhaust, 8, "#9fb4c4");
    strokePipe(ctx, feed, 8, "#2bb8a8");
    strokePipe(ctx, circ, 8, "#3d7ea6");
    strokePipe(ctx, circBack, 8, "#2f6488");

    const flowPri = 0.0022 * S.flow * (0.4 + 0.6 * Math.min(1.2, S.Pth / 2400));
    drawParticles(ctx, priHot, particles.pri.slice(0, 22), flowPri * 16, tempColor(S.Thot + 8), 2.4);
    drawParticles(ctx, priCold, particles.pri.slice(22), flowPri * 16, tempColor(S.Tcold), 2.4);
    drawParticles(ctx, steam, particles.stm, 0.0035 * (0.2 + S.stmFlow), "rgba(240,248,255,.9)", 2.2);
    drawParticles(ctx, feed, particles.fw, 0.0028 * (0.2 + S.stmFlow), "#5ee0d0", 2.1);
    drawParticles(ctx, circ, particles.ter, 0.0024 * (0.3 + S.Qsg / 3000), "#6cb6e0", 2.1);

    drawRPV(ctx, L, now);
    drawPZR(ctx, L, now);
    drawRCP(ctx, L, now);
    drawSG(ctx, L, now);
    drawValve(ctx, X(548), Y(150), S.msiv > 0.5, "MSIV");
    drawValve(ctx, X(590), Y(150), S.valve > 0.08, "GV " + Math.round(S.valve * 100) + "%");
    drawTurbine(ctx, L, now);
    drawGenerator(ctx, L, now);
    drawCondenser(ctx, L);
    drawPump(ctx, L.fwp.x, L.fwp.y, L.fwp.r, now * 0.006 * (0.3 + S.stmFlow), "#2bb8a8", "给水泵");
    drawHyperboloid(ctx, L.tower.x, L.tower.y, Math.min(L.sx, L.sy) * 1.05);
    drawVapor(ctx, L, now);
    drawGrid(ctx, L, now);
    if (S.loca) drawJet(ctx, X(248), Y(176), now);
    if (S.dump > 0.05) drawDump(ctx, X(575), Y(128), S.dump);

    ctx.fillStyle = "#8aa0b0";
    ctx.font = "11px Consolas, Microsoft YaHei, sans-serif";
    ctx.fillText("一回路 PRIMARY  " + S.Prcs.toFixed(2) + " MPa", X(70), Y(36));
    ctx.fillText("二回路 SECONDARY  " + S.Pstm.toFixed(2) + " MPa", X(500), Y(36));
    ctx.fillText("三回路 CIRC / 冷却塔", X(980), Y(36));
    ctx.fillStyle = tempColor(S.Thot);
    ctx.fillText("Thot " + S.Thot.toFixed(1) + "°C", X(318), Y(188));
    ctx.fillStyle = tempColor(S.Tcold);
    ctx.fillText("Tcold " + S.Tcold.toFixed(1) + "°C", X(318), Y(548));
  }

  function drawRPV(ctx, L, now) {
    const { x, y, w, h } = L.rpv;
    ctx.save();
    roundRect(ctx, x, y, w, h, 18);
    ctx.fillStyle = "#151c22";
    ctx.fill();
    ctx.strokeStyle = "#9eb0be";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(x + 8, y + 28, w - 16, h - 40);
    ctx.clip();
    const glow = clamp(S.Pth / RATED_MWT, 0, 1.2);
    const grd = ctx.createLinearGradient(x, y + h, x, y);
    grd.addColorStop(0, tempColor(S.Tcold));
    grd.addColorStop(1, tempColor(S.Thot));
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = grd;
    ctx.fillRect(x, y, w, h);
    ctx.globalAlpha = 1;
    const rodsN = 7;
    for (let i = 0; i < rodsN; i++) {
      const fx = x + 16 + i * ((w - 32) / (rodsN - 1));
      const cheren = 0.25 + 0.75 * S.Cherenkov;
      ctx.fillStyle = `rgba(${80 + 140 * glow},${140 + 80 * glow},${255 - 80 * glow},${0.35 + 0.55 * glow})`;
      ctx.fillRect(fx - 3, y + h * 0.38, 6, h * 0.5);
      ctx.fillStyle = `rgba(180,230,255,${0.15 + 0.55 * cheren})`;
      ctx.fillRect(fx - 4, y + h * 0.38, 8, h * 0.5);
      const insert = S.rod;
      ctx.fillStyle = "#2a3036";
      ctx.fillRect(fx - 2, y + 18, 4, 16 + insert * h * 0.62);
      ctx.fillStyle = "#c9a227";
      ctx.fillRect(fx - 3, y + 16 + insert * h * 0.62, 6, 5);
    }
    const coreGlow = ctx.createRadialGradient(x + w / 2, y + h * 0.62, 6, x + w / 2, y + h * 0.62, w);
    coreGlow.addColorStop(0, `rgba(255,${160 + 60 * glow},80,${0.18 + 0.45 * glow})`);
    coreGlow.addColorStop(0.45, `rgba(80,180,255,${0.08 + 0.25 * S.Cherenkov})`);
    coreGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = coreGlow;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
    ctx.fillStyle = "#d5e2ec";
    ctx.font = "11px Microsoft YaHei, sans-serif";
    ctx.fillText("RPV 压力容器", x + 4, y - 10);
    ctx.fillStyle = "#9ad7a8";
    ctx.font = "10px Consolas";
    ctx.fillText("棒位 " + (S.rod * 100).toFixed(0) + "% 插入", x + 2, y + h + 16);
  }

  function drawPZR(ctx, L, now) {
    const { x, y, w, h } = L.pzr;
    roundRect(ctx, x, y, w, h, 16);
    ctx.fillStyle = "#141b21"; ctx.fill();
    ctx.strokeStyle = "#b7c6d2"; ctx.lineWidth = 2; ctx.stroke();
    const lvl = S.pzr;
    const waterH = (h - 16) * lvl;
    ctx.fillStyle = tempColor(S.Tavg + 8);
    ctx.globalAlpha = 0.75;
    ctx.fillRect(x + 6, y + h - 8 - waterH, w - 12, waterH);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(230,240,255,.18)";
    ctx.fillRect(x + 6, y + 8, w - 12, h - 16 - waterH);
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = S.heaters > 0.2 ? `rgba(255,${120 + 80 * S.heaters},40,.9)` : "#5a4030";
      ctx.beginPath();
      ctx.moveTo(x + 12, y + h - 18 - i * 6);
      ctx.quadraticCurveTo(x + w / 2, y + h - 10 - i * 6, x + w - 12, y + h - 18 - i * 6);
      ctx.stroke();
    }
    if (S.spray > 0.05) {
      ctx.fillStyle = "rgba(180,220,255,.8)";
      for (let i = 0; i < 6; i++) {
        const px = x + 12 + (i * 7 + now / 40) % (w - 24);
        const py = y + 16 + ((now / 18 + i * 13) % (h * 0.35));
        ctx.fillRect(px, py, 2, 4);
      }
    }
    ctx.fillStyle = "#d5e2ec";
    ctx.font = "11px Microsoft YaHei, sans-serif";
    ctx.fillText("稳压器 PZR", x - 4, y - 10);
    ctx.fillStyle = "#9ad7a8";
    ctx.font = "10px Consolas";
    ctx.fillText((S.pzr * 100).toFixed(0) + "% · " + S.Prcs.toFixed(2) + " MPa", x - 8, y + h + 16);
  }

  function drawRCP(ctx, L, now) {
    drawPump(ctx, L.rcp.x, L.rcp.y, L.rcp.r, now * 0.01 * S.flow * (S.rcpOn ? 1 : 0.1), tempColor(S.Tcold), "RCP 主泵");
    ctx.fillStyle = S.flow > 0.9 ? "#3dff8a" : "#ffbf3c";
    ctx.beginPath(); ctx.arc(L.rcp.x + L.rcp.r + 8, L.rcp.y - L.rcp.r, 4, 0, Math.PI * 2); ctx.fill();
  }

  function drawPump(ctx, x, y, r, ang, color, label) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#151c22"; ctx.fill();
    ctx.strokeStyle = "#9eb0be"; ctx.lineWidth = 2; ctx.stroke();
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang);
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(r * 0.72, 0); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = "#d5e2ec";
    ctx.font = "10px Microsoft YaHei, sans-serif";
    ctx.fillText(label, x - 22, y + r + 14);
  }

  function drawSG(ctx, L, now) {
    const { x, y, w, h } = L.sg;
    roundRect(ctx, x, y, w, h, 20);
    ctx.fillStyle = "#141b21"; ctx.fill();
    ctx.strokeStyle = "#9eb0be"; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = tempColor((S.Thot + S.Tcold) / 2);
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const xx = x + 16 + i * 12;
      ctx.beginPath();
      ctx.moveTo(xx, y + 36);
      ctx.lineTo(xx, y + h - 50);
      ctx.quadraticCurveTo(xx, y + h - 28, xx + 8, y + h - 50);
      ctx.lineTo(xx + 8, y + 36);
      ctx.stroke();
    }
    const boil = clamp(S.Qsg / 2800, 0, 1.2);
    ctx.fillStyle = `rgba(80,180,200,${0.18 + 0.15 * boil})`;
    ctx.fillRect(x + 8, y + h * 0.42, w - 16, h * 0.5);
    ctx.fillStyle = "rgba(230,240,255,.12)";
    ctx.fillRect(x + 8, y + 10, w - 16, h * 0.3);
    for (let i = 0; i < 10; i++) {
      const bx = x + 14 + (i * 13 + now / 30) % (w - 28);
      const by = y + h * 0.7 - ((now / 12 + i * 17) % (h * 0.45)) * boil;
      ctx.fillStyle = `rgba(255,255,255,${0.15 + 0.5 * boil})`;
      ctx.beginPath(); ctx.arc(bx, by, 2 + boil * 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = "#d5e2ec";
    ctx.font = "11px Microsoft YaHei, sans-serif";
    ctx.fillText("蒸汽发生器 SG", x - 8, y - 8);
  }

  function drawValve(ctx, x, y, open, label) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = open ? "#2f9d5c" : "#8a3038";
    ctx.beginPath();
    ctx.moveTo(-8, -8); ctx.lineTo(8, 0); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, -8); ctx.lineTo(-8, 0); ctx.lineTo(8, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c5d2dc";
    ctx.font = "10px Consolas";
    ctx.fillText(label, -16, -12);
    ctx.restore();
  }

  function drawTurbine(ctx, L, now) {
    const { x, y, w, h } = L.turb;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fillStyle = "#171e24"; ctx.fill();
    ctx.strokeStyle = "#9eb0be"; ctx.lineWidth = 2; ctx.stroke();
    const ang = now * 0.001 * S.rpm / 8;
    ctx.save();
    ctx.beginPath(); ctx.rect(x + 6, y + 6, w - 12, h - 12); ctx.clip();
    for (let i = 0; i < 8; i++) {
      const cx = x + 18 + i * 16;
      ctx.save();
      ctx.translate(cx, y + h / 2);
      ctx.rotate(ang * (i % 2 ? 1 : -1));
      ctx.strokeStyle = "#d7e6f2";
      ctx.beginPath(); ctx.moveTo(0, -h * 0.32); ctx.lineTo(0, h * 0.32); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = "#d5e2ec";
    ctx.font = "11px Microsoft YaHei, sans-serif";
    ctx.fillText("汽轮机 HP/IP  " + S.rpm.toFixed(0) + " RPM", x, y - 8);
  }

  function drawGenerator(ctx, L, now) {
    const { x, y, w, h } = L.gen;
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = "#171e24"; ctx.fill();
    ctx.strokeStyle = "#9eb0be"; ctx.stroke();
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(now * 0.001 * S.rpm / 10);
    ctx.strokeStyle = "#ffd36a";
    ctx.strokeRect(-16, -12, 32, 24);
    ctx.restore();
    const flow = clamp(S.MWe / 1000, 0, 1.2);
    for (const p of particles.pwr) {
      p.t = (p.t + 0.01 * flow) % 1;
      ctx.fillStyle = `rgba(255, 210, 80, ${0.3 + 0.7 * flow})`;
      ctx.beginPath();
      ctx.arc(x + w + 8 + p.t * 70, y + h / 2 + Math.sin(p.t * 12) * 6, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#d5e2ec";
    ctx.font = "11px Microsoft YaHei, sans-serif";
    ctx.fillText("发电机 " + S.MWe.toFixed(0) + " MWe", x - 4, y - 8);
  }

  function drawCondenser(ctx, L) {
    const { x, y, w, h } = L.cond;
    roundRect(ctx, x, y, w, h, 8);
    ctx.fillStyle = "#12181d"; ctx.fill();
    ctx.strokeStyle = "#9eb0be"; ctx.stroke();
    ctx.strokeStyle = "#3d7ea6";
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 12 + i * 6);
      ctx.lineTo(x + w - 10, y + 12 + i * 6);
      ctx.stroke();
    }
    ctx.fillStyle = "#d5e2ec";
    ctx.font = "11px Microsoft YaHei, sans-serif";
    ctx.fillText("凝汽器 COND", x, y - 8);
  }

  function drawVapor(ctx, L, now) {
    const heat = clamp(S.Qsg / 2800, 0.05, 1.2);
    const topX = L.tower.x;
    const topY = L.tower.y + 18 * Math.min(L.sx, L.sy);
    for (const p of particles.vap) {
      p.t = (p.t + 0.004 + 0.006 * heat) % 1;
      const x = topX + Math.sin(p.t * 9 + p.s * 6) * (10 + 28 * p.t) * heat;
      const y = topY - p.t * (50 + 90 * heat);
      ctx.fillStyle = `rgba(230,240,245,${(1 - p.t) * 0.28 * heat})`;
      ctx.beginPath();
      ctx.arc(x, y, 6 + p.t * 16 * heat, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#d5e2ec";
    ctx.font = "11px Microsoft YaHei, sans-serif";
    ctx.fillText("冷却塔", L.tower.x - 18, L.tower.y + 250 * Math.min(L.sy, 1.1));
  }

  function drawGrid(ctx, L, now) {
    const x = L.grid.x, y = L.grid.y;
    ctx.strokeStyle = "#c9d6e0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y + 70); ctx.lineTo(x - 16, y); ctx.lineTo(x + 16, y); ctx.closePath();
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 22, y + 18); ctx.lineTo(x + 22, y + 18); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 18, y + 36); ctx.lineTo(x + 18, y + 36); ctx.stroke();
    const city = clamp(S.city, 0.05, 1);
    for (let i = 0; i < 8; i++) {
      const bx = x - 30 + (i % 4) * 16;
      const by = y + 86 + Math.floor(i / 4) * 18;
      ctx.fillStyle = `rgba(255, 210, 90, ${0.15 + 0.75 * city * (0.6 + 0.4 * Math.sin(now / 300 + i))})`;
      ctx.fillRect(bx, by, 10, 12);
    }
    ctx.fillStyle = "#d5e2ec";
    ctx.font = "11px Microsoft YaHei, sans-serif";
    ctx.fillText("电网 / 城市负荷", x - 40, y - 10);
    ctx.fillStyle = "#7de7ff";
    ctx.font = "10px Consolas";
    ctx.fillText(S.loadTgt.toFixed(0) + " MWe", x - 22, y + 128);
  }

  function drawJet(ctx, x, y, now) {
    for (const p of particles.jet) {
      p.t = (p.t + 0.02) % 1;
      ctx.fillStyle = `rgba(230,245,255,${0.7 * (1 - p.t)})`;
      ctx.beginPath();
      ctx.arc(x + p.t * 46, y - p.t * 28 + Math.sin(now / 80 + p.s * 8) * 6, 2 + p.t * 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ff6b78";
    ctx.font = "11px Microsoft YaHei";
    ctx.fillText("破口喷射", x + 8, y - 34);
  }

  function drawDump(ctx, x, y, amt) {
    ctx.fillStyle = `rgba(230,240,255,${0.25 + 0.5 * amt})`;
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x - 10, y - 22); ctx.lineTo(x + 10, y - 22); ctx.fill();
    ctx.fillStyle = "#dfe8f2";
    ctx.font = "10px Microsoft YaHei";
    ctx.fillText("旁排", x - 10, y - 26);
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawGauge(canvas, def, value) {
    const { ctx, w, h } = resizeCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.78, r = Math.min(w, h) * 0.62;
    ctx.strokeStyle = "#2a333c"; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.stroke();
    const t = clamp((value - def.min) / (def.max - def.min), 0, 1);
    let col = "#3dff8a";
    if (def.warn && value >= def.warn) col = "#ffbf3c";
    if (def.alarm && value >= def.alarm) col = "#ff3b4a";
    if (def.warnLo && value <= def.warnLo) col = "#ffbf3c";
    if (def.alarmLo && value <= def.alarmLo) col = "#ff3b4a";
    ctx.strokeStyle = col; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, Math.PI + Math.PI * t); ctx.stroke();
    const ang = Math.PI + Math.PI * t;
    ctx.strokeStyle = "#f2f6fa"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * (r - 4), cy + Math.sin(ang) * (r - 4)); ctx.stroke();
    ctx.fillStyle = "#8b98a6";
    ctx.font = "9px Consolas";
    ctx.fillText(String(def.min), 4, h - 2);
    ctx.fillText(String(def.max), w - 28, h - 2);
    return col;
  }

  function drawLoadChart() {
    const c = document.getElementById("loadChart");
    const { ctx, w, h } = resizeCanvas(c);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#070b0e"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#1c2830";
    for (let i = 0; i < 6; i++) {
      const y = 16 + i * (h - 28) / 5;
      ctx.beginPath(); ctx.moveTo(36, y); ctx.lineTo(w - 8, y); ctx.stroke();
    }
    const ymin = 480, ymax = 1020;
    const xOf = (i, n) => 36 + (w - 48) * i / Math.max(1, n - 1);
    const yOf = (v) => 12 + (h - 28) * (1 - (v - ymin) / (ymax - ymin));
    ctx.fillStyle = "#8b98a6"; ctx.font = "10px Consolas";
    ctx.fillText("电网负荷跟踪  MWe", 8, 12);
    ctx.fillText("1020", 4, yOf(1020) + 3);
    ctx.fillText("480", 8, yOf(480) + 3);
    if (loadHist.length > 1) {
      ctx.setLineDash([6, 4]);
      ctx.strokeStyle = "#f2f6fa"; ctx.lineWidth = 2;
      ctx.beginPath();
      loadHist.forEach((p, i) => { const x = xOf(i, loadHist.length), y = yOf(p.tgt); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "#3de0ff"; ctx.lineWidth = 2.4;
      ctx.beginPath();
      loadHist.forEach((p, i) => { const x = xOf(i, loadHist.length), y = yOf(p.mwe); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke();
    }
    ctx.fillStyle = "#f2f6fa"; ctx.fillText("目标", w - 78, 14);
    ctx.fillStyle = "#3de0ff"; ctx.fillText("实发 " + S.MWe.toFixed(0), w - 78, 26);
  }

  function drawRecorder() {
    const c = document.getElementById("recorder");
    const { ctx, w, h } = resizeCanvas(c);
    ctx.fillStyle = "#071007"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#163016";
    for (let x = 0; x < w; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    const pens = [
      { k: "pth", col: "#3dff8a", min: 0, max: 3600, name: "热功率" },
      { k: "tavg", col: "#ffbf3c", min: 40, max: 360, name: "均温" },
      { k: "prcs", col: "#3de0ff", min: 0, max: 18, name: "压力" },
      { k: "mwe", col: "#ff7ad9", min: 0, max: 1200, name: "电功率" }
    ];
    pens.forEach((pen, pi) => {
      ctx.strokeStyle = pen.col; ctx.lineWidth = 1.4; ctx.beginPath();
      recHist.forEach((p, i) => {
        const x = w * i / Math.max(1, recHist.length - 1);
        const y = h - 8 - (h - 16) * clamp((p[pen.k] - pen.min) / (pen.max - pen.min), 0, 1);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.stroke();
      ctx.fillStyle = pen.col;
      ctx.font = "10px Microsoft YaHei";
      ctx.fillText(pen.name, 8 + pi * 70, 12);
    });
    ctx.fillStyle = "#6f8f6f";
    ctx.fillText("多通道带状记录仪 CHART RECORDER", w - 230, 12);
  }

  function updateUI(now) {
    const al = alarms();
    document.querySelectorAll("#annun .tile").forEach((el) => {
      const k = el.getAttribute("data-k");
      el.className = "tile" + (al.a[k] ? ((k === "scram" || k === "loca" || al.severe) ? " on-r" : " on-y") : (k === "eccs" && S.eccs ? " on-g" : ""));
    });
    const modeMap = { POWER: "功率运行", SCRAM: "紧急停堆", COLD: "冷态停堆", HEATUP: "升温升压", HOTSTANDBY: "热备用" };
    const mp = document.getElementById("modePill");
    mp.textContent = modeMap[S.mode] || S.mode;
    mp.className = "pill " + (S.scram ? "alarm" : S.mode === "POWER" ? "ok" : "warn");
    document.getElementById("clockPill").textContent = "电网时刻 " + simClock();
    const eff = S.Pth > 80 ? (S.MWe / S.Pth) * 100 : 0;
    document.getElementById("effPill").textContent = "热效率 " + (Number.isFinite(eff) ? eff.toFixed(1) : "0.0") + "%";

    const values = {
      mwt: S.Pth, flux: S.n * 100, tavg: S.Tavg, prcs: S.Prcs, flow: S.flow * 100,
      pstm: S.Pstm, rpm: S.rpm, mwe: S.MWe, freq: S.freq
    };
    gaugeDefs.forEach((g) => {
      const canvas = document.getElementById("gcv-" + g.id);
      const col = drawGauge(canvas, g, values[g.id]);
      const val = document.getElementById("gv-" + g.id);
      const digits = g.id === "prcs" || g.id === "pstm" || g.id === "freq" || g.id === "tavg" ? 2 : (g.id === "flux" || g.id === "flow" ? 1 : 0);
      val.textContent = values[g.id].toFixed(digits) + " " + g.unit;
      val.className = "val" + (col === "#ff3b4a" ? " red" : col === "#ffbf3c" ? " amber" : "");
    });

    document.getElementById("rodNum").textContent = (S.rod * 100).toFixed(1) + "%";
    document.getElementById("valveNum").textContent = (S.valve * 100).toFixed(1) + "%";
    if (!S.autoRod) document.getElementById("rodSlider").value = (S.rodCmd * 100).toFixed(1);
    else document.getElementById("rodSlider").value = (S.rod * 100).toFixed(1);
    if (!S.autoLoad) document.getElementById("valveSlider").value = (S.valveCmd * 100).toFixed(1);
    else document.getElementById("valveSlider").value = (S.valve * 100).toFixed(1);

    const margins = [
      1 - clamp((S.n - 0.9) / 0.3, 0, 1),
      1 - clamp((S.Thot - 320) / 26, 0, 1),
      1 - clamp((15.5 - S.Prcs) / 3, 0, 1),
      1 - clamp((S.Prcs - 15.5) / 1.4, 0, 1),
      clamp((S.flow - 0.8) / 0.2, 0, 1),
      1 - clamp((S.rpm - 1500) / 180, 0, 1)
    ];
    const margin = clamp(Math.min.apply(null, margins) * 100, 0, 100);
    document.getElementById("marginFill").style.width = margin.toFixed(0) + "%";
    document.getElementById("marginNum").textContent = margin.toFixed(0) + "%";

    drawLoadChart();
    drawRecorder();
    drawSchematic(now);
    audioAlarms(now, al);
    updateHum();
  }

  function syncToggles() {
    document.getElementById("btnAutoRod").classList.toggle("on", S.autoRod);
    document.getElementById("btnAutoLoad").classList.toggle("on", S.autoLoad);
    document.getElementById("btnRcp").classList.toggle("on", S.rcpOn && !S.rcpTrip);
    document.getElementById("btnEccs").classList.toggle("on", S.eccs);
    document.getElementById("btnDump").classList.toggle("on", S.dumpCmd > 0.1);
    document.getElementById("rodSlider").disabled = S.autoRod || S.scram;
    document.getElementById("valveSlider").disabled = S.autoLoad || S.turbineTrip;
  }

  function buildGauges() {
    const root = document.getElementById("gauges");
    root.innerHTML = gaugeDefs.map((g) => (
      `<div class="gauge"><canvas id="gcv-${g.id}"></canvas><div class="lbl">${g.label}</div><div class="val" id="gv-${g.id}">--</div></div>`
    )).join("");
  }

  function bind() {
    const unlock = () => { ensureAudio(); if (humOn) startHum(); };
    window.addEventListener("pointerdown", unlock, { once: false });

    document.getElementById("btnMute").onclick = () => { ensureAudio(); setMute(!muted); };
    document.getElementById("btnHum").onclick = () => {
      ensureAudio(); humOn = !humOn;
      document.getElementById("btnHum").classList.toggle("on", humOn);
      if (humOn) startHum();
    };
    document.getElementById("btnAutoRod").onclick = () => {
      if (S.scram) return;
      S.autoRod = !S.autoRod; syncToggles();
      log(S.autoRod ? "投入自动稳棒：按平均温度程序调节棒位" : "切除自动稳棒，改为手动棒控", "c");
    };
    document.getElementById("btnAutoLoad").onclick = () => {
      S.autoLoad = !S.autoLoad; syncToggles();
      log(S.autoLoad ? "投入负荷跟踪：调节阀跟踪电网目标" : "切除负荷跟踪，改为手动汽机阀", "c");
    };
    document.getElementById("btnRcp").onclick = () => {
      if (S.rcpTrip) { S.rcpTrip = false; S.rcpOn = true; log("主泵复位启动，流量恢复", "c"); }
      else { S.rcpOn = !S.rcpOn; log(S.rcpOn ? "主冷却剂泵启动" : "主冷却剂泵手动停运", S.rcpOn ? "c" : "y"); }
      syncToggles();
    };
    document.getElementById("btnEccs").onclick = () => {
      S.eccs = !S.eccs; syncToggles();
      log(S.eccs ? "ECCS 应急堆芯冷却注入投入" : "ECCS 注入切除", S.eccs ? "y" : "c");
    };
    document.getElementById("btnDump").onclick = () => {
      S.dumpManual = true;
      const btn = document.getElementById("btnDump");
      btn.classList.add("manual");
      S.dumpCmd = S.dumpCmd > 0.1 ? 0 : 0.65;
      syncToggles();
      log(S.dumpCmd > 0.1 ? "蒸汽旁排阀开启" : "蒸汽旁排阀关闭", "c");
    };
    document.getElementById("rodSlider").oninput = (e) => {
      if (S.autoRod || S.scram) return;
      S.rodCmd = clamp(+e.target.value / 100, 0, 1);
    };
    document.getElementById("valveSlider").oninput = (e) => {
      if (S.autoLoad || S.turbineTrip) return;
      S.valveCmd = clamp(+e.target.value / 100, 0, 1);
    };
    document.getElementById("btnRcpTrip").onclick = () => {
      S.rcpTrip = true; S.rcpOn = false; ack = false; syncToggles();
      log("#1 主冷却剂泵跳闸：一回路流量骤降，热管段温度上升", "r");
    };
    document.getElementById("btnLoca").onclick = () => {
      S.loca = true; ack = false;
      log("小破口失水事故：稳压器水位与主压力下降，请投入 ECCS", "r");
    };
    document.getElementById("btnLoadRej").onclick = () => {
      S.loadRej = true; S.gridTied = false; S.genBrk = false; ack = false;
      log("电网甩负荷：外部需求骤降，汽机存在超速风险，旁排应开启", "r");
    };
    document.getElementById("btnAck").onclick = () => { ack = true; log("运行员确认报警", "c"); };
    document.getElementById("btnReset").onclick = () => {
      hotState();
      S.autoRod = true; S.autoLoad = true;
      coverOpen = false;
      document.getElementById("scramCover").classList.remove("open");
      document.getElementById("btnDump").classList.remove("manual");
      S.dumpManual = false;
      ack = false; syncToggles();
      log("机组复位：恢复热态满功率跟踪工况", "c");
    };
    document.getElementById("btnCold").onclick = () => {
      coldState();
      coverOpen = false;
      document.getElementById("scramCover").classList.remove("open");
      syncToggles();
      log("一键恢复冷态启动：堆芯次临界，低温低压，控制棒全插", "y");
    };
    document.getElementById("btnHeatup").onclick = () => {
      if (S.mode === "POWER") { log("当前已在功率运行，无需升温升压", "c"); return; }
      S.heatup = true; S.mode = "HEATUP"; S.scram = false; S.rodCmd = 1;
      log("启动升温升压程序：主泵循环 + 稳压器加热", "c");
    };
    document.getElementById("btnCrit").onclick = () => {
      if (S.Tavg < 270 || S.Prcs < 14.5) { log("尚未达到热备用条件，请先升温升压", "y"); return; }
      S.startup = true; S.scram = false; S.mode = "HOTSTANDBY";
      log("开始提棒临界：建立中子通量并冲转汽机", "c");
    };
    document.getElementById("scramCover").onclick = () => {
      coverOpen = true;
      document.getElementById("scramCover").classList.add("open");
      log("SCRAM 安全翻盖已掀开", "y");
    };
    document.getElementById("scramBtn").onclick = () => {
      if (!coverOpen) { log("请先掀开 SCRAM 透明安全翻盖", "y"); return; }
      doScram("运行员手动按下 SCRAM 紧急停堆");
    };
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    rkLoop(dt);
    histAcc += dt;
    if (loadHist.length === 0 || histAcc >= 0.08) {
      histAcc = 0;
      loadHist.push({ tgt: S.loadTgt, mwe: S.MWe });
      if (loadHist.length > 240) loadHist.shift();
      recHist.push({ pth: S.Pth, tavg: S.Tavg, prcs: S.Prcs, mwe: S.MWe });
      if (recHist.length > 360) recHist.shift();
    }
    updateUI(ts);
    requestAnimationFrame(frame);
  }

  hotState();
  spawnParticles();
  buildGauges();
  bind();
  syncToggles();
  setMute(true);
  log("CoreGuard PWR 上电：热态功率运行，自动跟踪电网负荷", "c");
  log("提示：首次点击页面后可启用主控室声效；默认静音", "c");
  window.__PWR = { engine, state: S, ready: true };
  requestAnimationFrame(frame);
})();
