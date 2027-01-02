(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;

  const FAC_ICON = {
    hospital: { fill: "#ff6b7a", mark: "医" },
    substation: { fill: "#f0c14a", mark: "电" },
    school: { fill: "#7ad0ff", mark: "学" },
    bridge: { fill: "#d7b56d", mark: "桥" },
  };

  function terrainColor(z, zmin, zmax) {
    const t = (z - zmin) / (zmax - zmin || 1);
    return TF.ramp(
      [
        { t: 0, c: { r: 46, g: 92, b: 78 } },
        { t: 0.18, c: { r: 78, g: 132, b: 74 } },
        { t: 0.38, c: { r: 156, g: 154, b: 78 } },
        { t: 0.58, c: { r: 168, g: 122, b: 72 } },
        { t: 0.78, c: { r: 150, g: 128, b: 112 } },
        { t: 1, c: { r: 226, g: 226, b: 220 } },
      ],
      t
    );
  }

  TF.terrainColor = terrainColor;

  TF.mapLayout = function (canvas) {
    const w = canvas.width;
    const h = canvas.height;
    const pad = Math.min(18, Math.max(4, Math.floor(Math.min(w, h) * 0.04)));
    const size = Math.max(8, Math.min(w, h) - pad * 2);
    const ox = (w - size) / 2;
    const oy = (h - size) / 2;
    return { w: w, h: h, ox: ox, oy: oy, size: size, scale: size / (TF.N - 1) };
  };

  TF.gridToScreen = function (layout, x, y) {
    return { x: layout.ox + x * layout.scale, y: layout.oy + y * layout.scale };
  };

  TF.screenToGrid = function (layout, sx, sy) {
    return {
      x: (sx - layout.ox) / layout.scale,
      y: (sy - layout.oy) / layout.scale,
    };
  };

  function ensureCaches(state) {
    if (!state._hill || state._hillKey !== state.hillAzimuth + ":" + state.hillAltitude + ":" + state.seed + ":" + state.presetId + ":" + state._editStamp) {
      state._hill = TF.computeHillshade(state.dem, state.hillAzimuth, state.hillAltitude);
      state._slope = TF.slopeGrid(state.dem);
      state._hillKey = state.hillAzimuth + ":" + state.hillAltitude + ":" + state.seed + ":" + state.presetId + ":" + state._editStamp;
    }
  }

  function drawContours(ctx, layout, packs, major) {
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.strokeStyle = major ? "rgba(42, 26, 12, 0.88)" : "rgba(42, 26, 12, 0.42)";
    ctx.lineWidth = major ? 2.15 : 1.05;
    for (let p = 0; p < packs.length; p++) {
      const lines = packs[p].lines && packs[p].lines.length ? packs[p].lines : packs[p].segments;
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        if (!line || line.length < 2) continue;
        ctx.beginPath();
        const first = line[0].x != null ? line[0] : line[0];
        if (line[0].x != null) {
          const a0 = TF.gridToScreen(layout, line[0].x, line[0].y);
          ctx.moveTo(a0.x, a0.y);
          for (let i = 1; i < line.length; i++) {
            const pt = TF.gridToScreen(layout, line[i].x, line[i].y);
            ctx.lineTo(pt.x, pt.y);
          }
        } else {
          const a = TF.gridToScreen(layout, line[0].x, line[0].y);
          const b = TF.gridToScreen(layout, line[1].x, line[1].y);
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
        ctx.stroke();
      }
    }
  }

  TF.render2D = function (canvas, state) {
    const ctx = canvas.getContext("2d");
    const layout = TF.mapLayout(canvas);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#08141b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!state.contours.major.length && TF.rebuildContours) TF.rebuildContours(state);
    ensureCaches(state);

    const img = ctx.createImageData(Math.max(1, Math.round(layout.size)), Math.max(1, Math.round(layout.size)));
    const iw = img.width;
    const ih = img.height;
    for (let py = 0; py < ih; py++) {
      for (let px = 0; px < iw; px++) {
        const gx = (px / (iw - 1 || 1)) * (TF.N - 1);
        const gy = (py / (ih - 1 || 1)) * (TF.N - 1);
        let col = TF.colorForMode(state, gx, gy, state._slope);
        const hs = TF.bilinear(state._hill, gx, gy);
        const shade = state.compareView ? 0.72 + hs * 0.28 : 0.38 + hs * 0.72;
        col = {
          r: TF.clamp(Math.round(col.r * shade), 0, 255),
          g: TF.clamp(Math.round(col.g * shade), 0, 255),
          b: TF.clamp(Math.round(col.b * shade), 0, 255),
        };
        const o = (py * iw + px) * 4;
        img.data[o] = col.r;
        img.data[o + 1] = col.g;
        img.data[o + 2] = col.b;
        img.data[o + 3] = 255;
      }
    }
    ctx.putImageData(img, Math.round(layout.ox), Math.round(layout.oy));

    ctx.save();
    ctx.beginPath();
    ctx.rect(layout.ox, layout.oy, layout.size, layout.size);
    ctx.clip();

    if (state.compareView && state.compare) {
      const cell = layout.scale;
      for (let y = 0; y < TF.N; y++) {
        for (let x = 0; x < TF.N; x++) {
          const i = y * TF.N + x;
          const a = state.compare.baseWet[i];
          const b = state.compare.planWet[i];
          if (a === b) continue;
          const p = TF.gridToScreen(layout, x - 0.5, y - 0.5);
          ctx.fillStyle = a && !b ? "rgba(62, 196, 132, 0.55)" : "rgba(224, 86, 72, 0.55)";
          ctx.fillRect(p.x, p.y, cell + 0.6, cell + 0.6);
        }
      }
    }

    drawContours(ctx, layout, state.contours.minor, false);
    drawContours(ctx, layout, state.contours.major, true);

    ctx.font = "10px Segoe UI, Microsoft YaHei, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < state.contours.labels.length; i++) {
      const lb = state.contours.labels[i];
      const p = TF.gridToScreen(layout, lb.x, lb.y);
      ctx.fillStyle = "rgba(255, 244, 220, 0.82)";
      ctx.fillRect(p.x - 12, p.y - 7, 24, 13);
      ctx.fillStyle = "#2a1c10";
      ctx.fillText(lb.text, p.x, p.y + 0.5);
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";

    for (let s = 0; s < state.settlements.length; s++) {
      const st = state.settlements[s];
      const p = TF.gridToScreen(layout, st.x, st.y);
      ctx.fillStyle = "rgba(255, 214, 140, 0.10)";
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, st.r * layout.scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 236, 196, 0.92)";
      ctx.font = "11px Segoe UI, Microsoft YaHei, sans-serif";
      ctx.fillText(st.name, p.x + 6, p.y - 6);
    }

    if (state.draftLevee && state.draftLevee.length) {
      ctx.strokeStyle = "rgba(255, 214, 96, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < state.draftLevee.length; k++) {
        const p = TF.gridToScreen(layout, state.draftLevee[k].x, state.draftLevee[k].y);
        if (k === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }

    if (state.basinsDrawn) {
      ctx.strokeStyle = "rgba(90, 200, 170, 0.85)";
      ctx.lineWidth = 1.6;
      for (let i = 0; i < state.basinsDrawn.length; i++) {
        const b = state.basinsDrawn[i];
        const p = TF.gridToScreen(layout, b.x, b.y);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, b.r * layout.scale), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (state.leveesDrawn) {
      ctx.strokeStyle = "rgba(232, 196, 96, 0.95)";
      ctx.lineWidth = 3;
      for (let i = 0; i < state.leveesDrawn.length; i++) {
        const wall = state.leveesDrawn[i];
        ctx.beginPath();
        for (let k = 0; k < wall.pts.length; k++) {
          const p = TF.gridToScreen(layout, wall.pts[k].x, wall.pts[k].y);
          if (k === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
    }

    if (state.breaches) {
      for (let i = 0; i < state.breaches.length; i++) {
        const b = state.breaches[i];
        const p = TF.gridToScreen(layout, b.x, b.y);
        ctx.strokeStyle = "#ff6b7a";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x - 7, p.y - 7);
        ctx.lineTo(p.x + 7, p.y + 7);
        ctx.moveTo(p.x + 7, p.y - 7);
        ctx.lineTo(p.x - 7, p.y + 7);
        ctx.stroke();
      }
    }

    for (let f = 0; f < state.facilities.length; f++) {
      const fac = state.facilities[f];
      const p = TF.gridToScreen(layout, fac.x, fac.y);
      const ic = FAC_ICON[fac.type] || FAC_ICON.bridge;
      ctx.fillStyle = ic.fill;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0b1418";
      ctx.font = "bold 9px Segoe UI, Microsoft YaHei, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(ic.mark, p.x, p.y + 0.5);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }

    if (state.profile && state.profile.a && state.profile.b) {
      const a = TF.gridToScreen(layout, state.profile.a.x, state.profile.a.y);
      const b = TF.gridToScreen(layout, state.profile.b.x, state.profile.b.y);
      ctx.strokeStyle = "rgba(255, 214, 96, 0.95)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#ffe08a";
      ctx.font = "bold 11px Segoe UI, sans-serif";
      ctx.fillText("A", a.x + 6, a.y - 6);
      ctx.fillText("B", b.x + 6, b.y - 6);
    }

    if (state.profileHover) {
      const p = TF.gridToScreen(layout, state.profileHover.x, state.profileHover.y);
      ctx.fillStyle = "#ffe08a";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.hover) {
      const hp = TF.gridToScreen(layout, state.hover.x, state.hover.y);
      ctx.strokeStyle = "rgba(126, 224, 255, 0.85)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(layout.ox, hp.y);
      ctx.lineTo(layout.ox + layout.size, hp.y);
      ctx.moveTo(hp.x, layout.oy);
      ctx.lineTo(hp.x, layout.oy + layout.size);
      ctx.stroke();
      ctx.strokeStyle = "#e8f7ff";
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    ctx.strokeStyle = "rgba(120, 190, 210, 0.35)";
    ctx.strokeRect(layout.ox + 0.5, layout.oy + 0.5, layout.size, layout.size);

    ctx.fillStyle = "rgba(186, 214, 224, 0.8)";
    ctx.font = "11px Segoe UI, Microsoft YaHei, sans-serif";
    ctx.fillText("2D 等高线 / 山体阴影", 12, 16);
    ctx.fillText("N", layout.ox + layout.size - 14, layout.oy + 14);

    return layout;
  };

  TF.sampleHover = function (state, x, y) {
    if (x < 0 || y < 0 || x > TF.N - 1 || y > TF.N - 1) return null;
    const preset = TF.PRESETS[state.presetId];
    const ll = TF.gridToLonLat(x, y, preset);
    const elev = TF.bilinear(state.dem, x, y);
    const depth = TF.bilinear(state.water, x, y);
    const pop = TF.bilinear(state.pop, x, y);
    const slope = TF.slopeAt(state.dem, x, y);
    const risk = TF.clamp((depth / 2.2) * 0.7 + (pop / 80) * 0.3, 0, 1);
    return {
      x: x,
      y: y,
      lon: ll.lon,
      lat: ll.lat,
      elev: elev,
      slope: slope,
      depth: depth,
      pop: pop,
      risk: risk,
    };
  };
})(window);
