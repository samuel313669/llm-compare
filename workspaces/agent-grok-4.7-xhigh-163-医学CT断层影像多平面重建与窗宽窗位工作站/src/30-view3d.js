"use strict";

const MedScan3D = (() => {
  const C = MedScanCore;

  function rotate(x, y, z, yaw, pitch) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const x1 = cy * x + sy * z;
    const z1 = -sy * x + cy * z;
    const y1 = cp * y - sp * z1;
    const z2 = sp * y + cp * z1;
    return [x1, y1, z2];
  }

  function sample(volume, x, y, z) {
    if (x < 0 || y < 0 || z < 0 || x > volume.nx - 1 || y > volume.ny - 1 || z > volume.nz - 1) return -1000;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const z0 = Math.floor(z);
    const x1 = Math.min(volume.nx - 1, x0 + 1);
    const y1 = Math.min(volume.ny - 1, y0 + 1);
    const z1 = Math.min(volume.nz - 1, z0 + 1);
    const tx = x - x0;
    const ty = y - y0;
    const tz = z - z0;
    const d = volume.data;
    const nx = volume.nx;
    const ny = volume.ny;
    const c000 = d[C.idx(x0, y0, z0, nx, ny)];
    const c100 = d[C.idx(x1, y0, z0, nx, ny)];
    const c010 = d[C.idx(x0, y1, z0, nx, ny)];
    const c110 = d[C.idx(x1, y1, z0, nx, ny)];
    const c001 = d[C.idx(x0, y0, z1, nx, ny)];
    const c101 = d[C.idx(x1, y0, z1, nx, ny)];
    const c011 = d[C.idx(x0, y1, z1, nx, ny)];
    const c111 = d[C.idx(x1, y1, z1, nx, ny)];
    const c00 = C.lerp(c000, c100, tx);
    const c10 = C.lerp(c010, c110, tx);
    const c01 = C.lerp(c001, c101, tx);
    const c11 = C.lerp(c011, c111, tx);
    return C.lerp(C.lerp(c00, c10, ty), C.lerp(c01, c11, ty), tz);
  }

  function project(volume, x, y, z, yaw, pitch, lay) {
    const cx = (volume.nx - 1) * 0.5;
    const cy = (volume.ny - 1) * 0.5;
    const cz = (volume.nz - 1) * 0.5;
    const p = rotate(x - cx, (cz - z), y - cy, yaw, pitch);
    return {
      x: lay.ox + lay.dw * 0.5 + p[0] * lay.scale,
      y: lay.oy + lay.dh * 0.5 - p[1] * lay.scale,
    };
  }

  function drawPlanes(ctx, volume, state, lay) {
    const { nx, ny, nz } = volume;
    const cr = state.cross;
    const planes = [
      { color: "rgba(58,208,208,0.9)", pts: [[0, 0, cr.z], [nx - 1, 0, cr.z], [nx - 1, ny - 1, cr.z], [0, ny - 1, cr.z]] },
      { color: "rgba(213,106,216,0.9)", pts: [[cr.x, 0, 0], [cr.x, ny - 1, 0], [cr.x, ny - 1, nz - 1], [cr.x, 0, nz - 1]] },
      { color: "rgba(224,178,74,0.9)", pts: [[0, cr.y, 0], [nx - 1, cr.y, 0], [nx - 1, cr.y, nz - 1], [0, cr.y, nz - 1]] },
    ];
    ctx.save();
    ctx.lineWidth = Math.max(1.1, lay.dpr);
    for (const pl of planes) {
      ctx.strokeStyle = pl.color;
      ctx.beginPath();
      pl.pts.forEach((pt, i) => {
        const q = project(volume, pt[0], pt[1], pt[2], state.yaw, state.pitch, lay);
        if (i === 0) ctx.moveTo(q.x, q.y);
        else ctx.lineTo(q.x, q.y);
      });
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  function render(view, volume, state) {
    const canvas = view.querySelector("canvas.slice-canvas");
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || view.clientWidth;
    const cssH = canvas.clientHeight || view.clientHeight;
    const bw = Math.max(2, Math.round(cssW * dpr));
    const bh = Math.max(2, Math.round(cssH * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#050608";
    ctx.fillRect(0, 0, bw, bh);

    const rw = Math.min(220, Math.max(120, Math.floor(bw / dpr)));
    const rh = Math.min(220, Math.max(120, Math.floor(bh / dpr)));
    const img = ctx.createImageData(rw, rh);
    const pix = img.data;
    const cx = (volume.nx - 1) * 0.5;
    const cy = (volume.ny - 1) * 0.5;
    const cz = (volume.nz - 1) * 0.5;
    const radius = Math.sqrt(cx * cx + cy * cy + cz * cz) + 2;
    const steps = 96;
    const mode = state.mipMode;

    for (let j = 0; j < rh; j++) {
      for (let i = 0; i < rw; i++) {
        const u = (i / (rw - 1) - 0.5) * radius * 2.15;
        const v = (0.5 - j / (rh - 1)) * radius * 2.15;
        let maxHu = -1024;
        let accA = 0;
        let accR = 0;
        let accG = 0;
        let accB = 0;
        for (let s = 0; s < steps; s++) {
          const t = (s / (steps - 1) - 0.5) * radius * 2.2;
          const local = rotate(u, v, t, -state.yaw, -state.pitch);
          const x = local[0] + cx;
          const y = local[2] + cy;
          const z = cz - local[1];
          const hu = sample(volume, x, y, z);
          if (mode === "mip") {
            if (hu > maxHu) maxHu = hu;
          } else {
            let op = 0;
            let cr = 0, cg = 0, cb = 0;
            if (hu > 180) {
              op = C.clamp((hu - 180) / 700, 0, 0.55);
              cr = 230; cg = 230; cb = 220;
            } else if (hu > -200) {
              op = C.clamp((hu + 200) / 900, 0, 0.12);
              cr = 190; cg = 150; cb = 130;
            } else if (hu > -850) {
              op = 0.018;
              cr = 90; cg = 110; cb = 120;
            }
            const a = op * (1 - accA);
            accR += cr * a;
            accG += cg * a;
            accB += cb * a;
            accA += a;
            if (accA > 0.96) break;
          }
        }
        const o = (i + j * rw) * 4;
        if (mode === "mip") {
          const mipWW = state.windowName === "lung" || state.windowName === "brain" ? 2000 : state.ww;
          const mipWL = state.windowName === "lung" || state.windowName === "brain" ? 320 : state.wl;
          const g = C.huToGray(maxHu, mipWW, mipWL) | 0;
          pix[o] = g; pix[o + 1] = g; pix[o + 2] = g; pix[o + 3] = 255;
        } else {
          pix[o] = C.clamp(accR, 0, 255);
          pix[o + 1] = C.clamp(accG, 0, 255);
          pix[o + 2] = C.clamp(accB, 0, 255);
          pix[o + 3] = 255;
        }
      }
    }

    const off = document.createElement("canvas");
    off.width = rw;
    off.height = rh;
    off.getContext("2d").putImageData(img, 0, 0);
    const scale = Math.min(bw / rw, bh / rh) * 0.92;
    const dw = rw * scale;
    const dh = rh * scale;
    const lay = {
      dpr, bw, bh, scale: scale * (rw / (Math.max(volume.nx, volume.ny) * 1.15)),
      dw, dh,
      ox: (bw - dw) * 0.5,
      oy: (bh - dh) * 0.5,
    };
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, lay.ox, lay.oy, lay.dw, lay.dh);
    const planeLay = {
      dpr, bw, bh,
      scale: Math.min(dw / volume.nx, dh / volume.ny) * 0.92,
      dw, dh, ox: lay.ox, oy: lay.oy,
    };
    planeLay.scale = Math.min(dw, dh) / (Math.max(volume.nx, volume.ny, volume.nz) * 1.35);
    drawPlanes(ctx, volume, state, planeLay);
    view._lay = lay;

    view.querySelector('[data-role="tl"]').textContent = mode === "mip" ? "3D MIP 最大密度投影" : "3D VR 半透明体绘制";
    view.querySelector('[data-role="tr"]').textContent =
      `Yaw ${(state.yaw * 57.3).toFixed(0)}°\nPitch ${(state.pitch * 57.3).toFixed(0)}°`;
    view.querySelector('[data-role="br"]').textContent =
      `X${Math.round(state.cross.x)} Y${Math.round(state.cross.y)} Z${Math.round(state.cross.z)}`;
  }

  return { render, rotate, sample };
})();
