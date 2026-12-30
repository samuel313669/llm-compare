(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;

  function defaultProfile(state) {
    if (state.presetId === "canyon") return { a: { x: 48, y: 18 }, b: { x: 48, y: 80 } };
    if (state.presetId === "delta") return { a: { x: 40, y: 16 }, b: { x: 52, y: 82 } };
    return { a: { x: 34, y: 16 }, b: { x: 40, y: 82 } };
  }

  TF.ensureDefaultProfile = function (state) {
    if (!state.profile || !state.profile.a) state.profile = defaultProfile(state);
    TF.rebuildProfile(state);
  };

  TF.setProfileLine = function (state, a, b) {
    state.profile = {
      a: { x: TF.clamp(a.x, 0, TF.N - 1), y: TF.clamp(a.y, 0, TF.N - 1) },
      b: { x: TF.clamp(b.x, 0, TF.N - 1), y: TF.clamp(b.y, 0, TF.N - 1) },
    };
    TF.rebuildProfile(state);
  };

  TF.rebuildProfile = function (state) {
    if (!state.profile || !state.profile.a || !state.profile.b) return null;
    const a = state.profile.a;
    const b = state.profile.b;
    const distCells = Math.hypot(b.x - a.x, b.y - a.y);
    const samplesN = Math.max(48, Math.round(distCells * 3));
    const samples = [];
    let zmin = Infinity;
    let zmax = -Infinity;
    let maxSlope = 0;
    let flooded = 0;
    for (let i = 0; i < samplesN; i++) {
      const t = i / (samplesN - 1);
      const x = TF.lerp(a.x, b.x, t);
      const y = TF.lerp(a.y, b.y, t);
      const elev = TF.bilinear(state.dem, x, y);
      const water = TF.bilinear(state.water, x, y);
      const levee = TF.bilinear(state.levee, x, y);
      const distM = t * distCells * TF.CELL_M;
      samples.push({
        t: t,
        x: x,
        y: y,
        distM: distM,
        elev: elev,
        water: water,
        surface: elev + water,
        levee: levee,
        wallTop: elev + levee,
      });
      if (elev < zmin) zmin = elev;
      if (elev > zmax) zmax = elev;
      if (water > TF.FLOOD_DEPTH_M) flooded += 1;
    }
    for (let i = 1; i < samples.length; i++) {
      const dz = samples[i].elev - samples[i - 1].elev;
      const dx = samples[i].distM - samples[i - 1].distM || 1;
      const sl = Math.abs(dz / dx) * 100;
      if (sl > maxSlope) maxSlope = sl;
    }
    const floodedM = (flooded / samplesN) * distCells * TF.CELL_M;
    const marks = [];
    for (let f = 0; f < state.facilities.length; f++) {
      const fac = state.facilities[f];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((fac.x - a.x) * dx + (fac.y - a.y) * dy) / len2;
      t = TF.clamp(t, 0, 1);
      const px = a.x + dx * t;
      const py = a.y + dy * t;
      const d = Math.hypot(fac.x - px, fac.y - py);
      if (d < 3.2) {
        marks.push({
          name: fac.name,
          type: fac.type,
          t: t,
          distM: t * distCells * TF.CELL_M,
          elev: fac.elev,
        });
      }
    }
    state.profile.samples = samples;
    state.profile.stats = {
      lengthM: distCells * TF.CELL_M,
      startElev: samples[0].elev,
      endElev: samples[samples.length - 1].elev,
      minElev: zmin,
      maxElev: zmax,
      maxSlopePct: maxSlope,
      floodedM: floodedM,
      facilities: marks.length,
    };
    state.profile.marks = marks;
    return state.profile;
  };

  TF.drawProfile = function (state) {
    const canvas = document.getElementById("profileCanvas");
    if (!canvas) return;
    TF.rebuildProfile(state);
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(rect.width * dpr));
    const h = Math.max(2, Math.round(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#08141b";
    ctx.fillRect(0, 0, w, h);
    const samples = state.profile && state.profile.samples;
    if (!samples || !samples.length) return;

    const padL = 46 * dpr;
    const padR = 16 * dpr;
    const padT = 18 * dpr;
    const padB = 28 * dpr;
    const stats = state.profile.stats;
    let z0 = stats.minElev - 2;
    let z1 = stats.maxElev + 4;
    for (let i = 0; i < samples.length; i++) {
      z1 = Math.max(z1, samples[i].surface + 0.4, samples[i].wallTop + 0.4);
    }
    const xOf = function (distM) {
      return padL + (distM / (stats.lengthM || 1)) * (w - padL - padR);
    };
    const yOf = function (z) {
      return padT + (1 - (z - z0) / (z1 - z0 || 1)) * (h - padT - padB);
    };

    ctx.strokeStyle = "rgba(120, 180, 200, 0.18)";
    ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const z = TF.lerp(z0, z1, k / 4);
      const y = yOf(z);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = "#7fa0ae";
      ctx.font = 10 * dpr + "px Segoe UI, sans-serif";
      ctx.fillText(z.toFixed(0) + "m", 6 * dpr, y + 3 * dpr);
    }

    ctx.beginPath();
    ctx.moveTo(xOf(samples[0].distM), yOf(samples[0].elev));
    for (let i = 1; i < samples.length; i++) ctx.lineTo(xOf(samples[i].distM), yOf(samples[i].elev));
    ctx.lineTo(xOf(samples[samples.length - 1].distM), yOf(z0));
    ctx.lineTo(xOf(samples[0].distM), yOf(z0));
    ctx.closePath();
    ctx.fillStyle = "rgba(120, 108, 72, 0.55)";
    ctx.fill();

    ctx.beginPath();
    let started = false;
    for (let i = 0; i < samples.length; i++) {
      if (samples[i].water > TF.FLOOD_DEPTH_M) {
        const x = xOf(samples[i].distM);
        if (!started) {
          ctx.moveTo(x, yOf(samples[i].elev));
          started = true;
        }
        ctx.lineTo(x, yOf(samples[i].surface));
      } else if (started) {
        ctx.lineTo(xOf(samples[i - 1].distM), yOf(samples[i - 1].elev));
        started = false;
      }
    }
    ctx.fillStyle = "rgba(56, 148, 196, 0.45)";
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(xOf(samples[0].distM), yOf(samples[0].elev));
    for (let i = 1; i < samples.length; i++) ctx.lineTo(xOf(samples[i].distM), yOf(samples[i].elev));
    ctx.strokeStyle = "#e6d3a3";
    ctx.lineWidth = 2 * dpr;
    ctx.stroke();

    ctx.beginPath();
    let waterOn = false;
    for (let i = 0; i < samples.length; i++) {
      if (samples[i].water > TF.FLOOD_DEPTH_M) {
        const x = xOf(samples[i].distM);
        const y = yOf(samples[i].surface);
        if (!waterOn) {
          ctx.moveTo(x, y);
          waterOn = true;
        } else ctx.lineTo(x, y);
      } else waterOn = false;
    }
    ctx.strokeStyle = "#7ad0ff";
    ctx.lineWidth = 1.6 * dpr;
    ctx.stroke();

    ctx.strokeStyle = "#d7b56d";
    ctx.lineWidth = 2.2 * dpr;
    for (let i = 0; i < samples.length; i++) {
      if (samples[i].levee > 0.35) {
        const x = xOf(samples[i].distM);
        ctx.beginPath();
        ctx.moveTo(x, yOf(samples[i].elev));
        ctx.lineTo(x, yOf(samples[i].wallTop));
        ctx.stroke();
      }
    }

    const marks = state.profile.marks || [];
    ctx.font = 10 * dpr + "px Segoe UI, Microsoft YaHei, sans-serif";
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      const x = xOf(m.distM);
      const y = yOf(m.elev);
      ctx.fillStyle = "#f0c14a";
      ctx.beginPath();
      ctx.arc(x, y, 3.4 * dpr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d7eef6";
      ctx.fillText(m.name, x + 5 * dpr, y - 6 * dpr);
    }

    if (state.profileHover && state.profileHover.t != null) {
      const x = xOf(state.profileHover.distM);
      ctx.strokeStyle = "rgba(255, 224, 138, 0.9)";
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, h - padB);
      ctx.stroke();
    }

    ctx.fillStyle = "#7fa0ae";
    ctx.fillText("0 m", padL, h - 8 * dpr);
    ctx.fillText((stats.lengthM / 1000).toFixed(2) + " km", w - padR - 48 * dpr, h - 8 * dpr);
    ctx.fillStyle = "#d7eef6";
    ctx.fillText("高程剖面 A → B", padL, 13 * dpr);

    const statsEl = document.getElementById("profileStats");
    if (statsEl) {
      statsEl.textContent =
        "距离 " +
        (stats.lengthM / 1000).toFixed(2) +
        " km  ·  起点 " +
        stats.startElev.toFixed(1) +
        " m  ·  终点 " +
        stats.endElev.toFixed(1) +
        " m  ·  最低 " +
        stats.minElev.toFixed(1) +
        " m  ·  最高 " +
        stats.maxElev.toFixed(1) +
        " m  ·  最大坡度 " +
        stats.maxSlopePct.toFixed(1) +
        "%  ·  淹没段 " +
        stats.floodedM.toFixed(0) +
        " m";
    }
  };

  TF.profileHoverAt = function (state, canvas, sx) {
    if (!state.profile || !state.profile.samples) return null;
    const rect = canvas.getBoundingClientRect();
    const dpr = canvas.width / rect.width;
    const padL = 46 * dpr;
    const padR = 16 * dpr;
    const t = TF.clamp((sx - padL) / (canvas.width - padL - padR), 0, 1);
    const samples = state.profile.samples;
    const idx = Math.round(t * (samples.length - 1));
    const s = samples[idx];
    state.profileHover = s;
    return s;
  };
})(window);
