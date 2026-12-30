(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;

  function camera(canvas, state) {
    const w = canvas.width;
    const h = canvas.height;
    const zScale = 0.16;
    const scale = (Math.min(w, h) / (TF.N * 1.18)) * state.zoom;
    return {
      w: w,
      h: h,
      cx: (TF.N - 1) / 2,
      cy: (TF.N - 1) / 2,
      yaw: state.yaw,
      pitch: state.pitch,
      scale: scale,
      zScale: zScale,
      ox: w * 0.5 + state.panX,
      oy: h * 0.58 + state.panY,
      z0: state.elevMin,
    };
  }

  TF.project25 = function (cam, x, y, z) {
    const dx = x - cam.cx;
    const dy = y - cam.cy;
    const cy = Math.cos(cam.yaw);
    const sy = Math.sin(cam.yaw);
    const rx = dx * cy - dy * sy;
    const ry = dx * sy + dy * cy;
    const rz = (z - cam.z0) * cam.zScale;
    const cp = Math.cos(cam.pitch);
    const sp = Math.sin(cam.pitch);
    const px = rx;
    const py = ry * cp - rz * sp;
    const depth = ry * sp + rz * cp;
    return {
      x: cam.ox + px * cam.scale,
      y: cam.oy + py * cam.scale,
      depth: depth,
    };
  };

  TF.pick25 = function (canvas, state, sx, sy) {
    const cam = camera(canvas, state);
    let best = null;
    let bestD = 18 * 18;
    for (let y = 0; y < TF.N; y += 1) {
      for (let x = 0; x < TF.N; x += 1) {
        const z = state.dem[y * TF.N + x] + state.water[y * TF.N + x];
        const p = TF.project25(cam, x, y, z);
        const d = (p.x - sx) * (p.x - sx) + (p.y - sy) * (p.y - sy);
        if (d < bestD) {
          bestD = d;
          best = { x: x, y: y };
        }
      }
    }
    return best;
  };

  function faceColor(state, x, y, light) {
    const z = state.dem[y * TF.N + x];
    let col = TF.terrainColor(z, state.elevMin, state.elevMax);
    if (state.sea[y * TF.N + x]) col = { r: 26, g: 74, b: 108 };
    const hs = state._hill ? state._hill[y * TF.N + x] : 0.7;
    const shade = 0.42 + hs * 0.62 * light;
    return {
      r: TF.clamp(Math.round(col.r * shade), 0, 255),
      g: TF.clamp(Math.round(col.g * shade), 0, 255),
      b: TF.clamp(Math.round(col.b * shade), 0, 255),
    };
  }

  TF.render25D = function (canvas, state) {
    const ctx = canvas.getContext("2d");
    const cam = camera(canvas, state);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, "#102430");
    g.addColorStop(1, "#071218");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!state._hill && TF.computeHillshade) {
      state._hill = TF.computeHillshade(state.dem, state.hillAzimuth, state.hillAltitude);
    }

    const n = TF.N;
    const quads = [];
    for (let y = 0; y < n - 1; y++) {
      for (let x = 0; x < n - 1; x++) {
        const z00 = state.dem[y * n + x];
        const z10 = state.dem[y * n + x + 1];
        const z11 = state.dem[(y + 1) * n + x + 1];
        const z01 = state.dem[(y + 1) * n + x];
        const p00 = TF.project25(cam, x, y, z00);
        const p10 = TF.project25(cam, x + 1, y, z10);
        const p11 = TF.project25(cam, x + 1, y + 1, z11);
        const p01 = TF.project25(cam, x, y + 1, z01);
        quads.push({
          x: x,
          y: y,
          depth: (p00.depth + p10.depth + p11.depth + p01.depth) / 4,
          p: [p00, p10, p11, p01],
          z: [z00, z10, z11, z01],
        });
      }
    }
    quads.sort(function (a, b) {
      return a.depth - b.depth;
    });

    for (let i = 0; i < quads.length; i++) {
      const q = quads[i];
      const col = faceColor(state, q.x, q.y, 1);
      ctx.beginPath();
      ctx.moveTo(q.p[0].x, q.p[0].y);
      ctx.lineTo(q.p[1].x, q.p[1].y);
      ctx.lineTo(q.p[2].x, q.p[2].y);
      ctx.lineTo(q.p[3].x, q.p[3].y);
      ctx.closePath();
      ctx.fillStyle = TF.rgbCss(col);
      ctx.fill();
      ctx.strokeStyle = "rgba(8, 16, 20, 0.18)";
      ctx.lineWidth = 0.6;
      ctx.stroke();

      const i00 = q.y * n + q.x;
      const lev = Math.max(state.levee[i00], state.levee[i00 + 1], state.levee[i00 + n], state.levee[i00 + n + 1]);
      if (lev > 0.4) {
        const top = lev;
        const corners = [
          [q.x, q.y, q.z[0]],
          [q.x + 1, q.y, q.z[1]],
          [q.x + 1, q.y + 1, q.z[2]],
          [q.x, q.y + 1, q.z[3]],
        ];
        ctx.fillStyle = "rgba(206, 172, 92, 0.94)";
        for (let e = 0; e < 4; e++) {
          const a = corners[e];
          const b = corners[(e + 1) % 4];
          const b0 = TF.project25(cam, a[0], a[1], a[2]);
          const b1 = TF.project25(cam, b[0], b[1], b[2]);
          const t1 = TF.project25(cam, b[0], b[1], b[2] + top);
          const t0 = TF.project25(cam, a[0], a[1], a[2] + top);
          ctx.beginPath();
          ctx.moveTo(b0.x, b0.y);
          ctx.lineTo(b1.x, b1.y);
          ctx.lineTo(t1.x, t1.y);
          ctx.lineTo(t0.x, t0.y);
          ctx.closePath();
          ctx.fill();
        }
      }

      const w00 = state.water[i00];
      const w10 = state.water[i00 + 1];
      const w11 = state.water[i00 + n + 1];
      const w01 = state.water[i00 + n];
      const wavg = (w00 + w10 + w11 + w01) / 4;
      if (wavg > TF.WATER_VIS_M) {
        const wp = [
          TF.project25(cam, q.x, q.y, q.z[0] + w00),
          TF.project25(cam, q.x + 1, q.y, q.z[1] + w10),
          TF.project25(cam, q.x + 1, q.y + 1, q.z[2] + w11),
          TF.project25(cam, q.x, q.y + 1, q.z[3] + w01),
        ];
        const wt = TF.clamp(wavg / 4.2, 0, 1);
        ctx.beginPath();
        ctx.moveTo(wp[0].x, wp[0].y);
        ctx.lineTo(wp[1].x, wp[1].y);
        ctx.lineTo(wp[2].x, wp[2].y);
        ctx.lineTo(wp[3].x, wp[3].y);
        ctx.closePath();
        ctx.fillStyle = "rgba(" + Math.round(40 + 20 * (1 - wt)) + "," + Math.round(120 - 40 * wt) + "," + Math.round(176 - 30 * wt) + "," + (0.42 + wt * 0.28) + ")";
        ctx.fill();
        ctx.strokeStyle = "rgba(210, 240, 255, " + (0.18 + 0.25 * (1 - wt)) + ")";
        ctx.lineWidth = 1;
        ctx.stroke();

        const dryNeighbor =
          w00 < TF.FLOOD_DEPTH_M || w10 < TF.FLOOD_DEPTH_M || w11 < TF.FLOOD_DEPTH_M || w01 < TF.FLOOD_DEPTH_M;
        if (dryNeighbor) {
          ctx.strokeStyle = "rgba(236, 248, 255, 0.7)";
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }

        if (wavg > 0.7) {
          const hx = (wp[0].x + wp[2].x) / 2;
          const hy = (wp[0].y + wp[2].y) / 2;
          ctx.fillStyle = "rgba(255, 255, 255, " + (0.07 + 0.08 * Math.sin(state.simTime * 1.7 + q.x * 0.2)) + ")";
          ctx.beginPath();
          ctx.ellipse(hx, hy, 3.2, 1.4, 0.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    for (let f = 0; f < state.facilities.length; f++) {
      const fac = state.facilities[f];
      const z = TF.bilinear(state.dem, fac.x, fac.y) + TF.bilinear(state.water, fac.x, fac.y);
      const p = TF.project25(cam, fac.x, fac.y, z + 1.2);
      ctx.fillStyle = "#f0c14a";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.hover) {
      const z = TF.bilinear(state.dem, state.hover.x, state.hover.y) + TF.bilinear(state.water, state.hover.x, state.hover.y);
      const p = TF.project25(cam, state.hover.x, state.hover.y, z);
      ctx.strokeStyle = "rgba(126, 224, 255, 0.9)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x - 10, p.y);
      ctx.lineTo(p.x + 10, p.y);
      ctx.moveTo(p.x, p.y - 10);
      ctx.lineTo(p.x, p.y + 10);
      ctx.stroke();
    }

    if (state.profileHover) {
      const z = TF.bilinear(state.dem, state.profileHover.x, state.profileHover.y);
      const p = TF.project25(cam, state.profileHover.x, state.profileHover.y, z + 0.6);
      ctx.fillStyle = "#ffe08a";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(186, 214, 224, 0.82)";
    ctx.font = "11px Segoe UI, Microsoft YaHei, sans-serif";
    ctx.fillText("2.5D 等轴测地形 / 动态水体", 12, 16);
    return cam;
  };
})(window);
