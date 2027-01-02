"use strict";

const MedScanMPR = (() => {
  const C = MedScanCore;

  function planeSize(volume, plane) {
    const { nx, ny, nz, spacingMm: s } = volume;
    if (plane === "axial") return { w: nx, h: ny, pw: nx * s[0], ph: ny * s[1], slices: nz };
    if (plane === "sagittal") return { w: ny, h: nz, pw: ny * s[1], ph: nz * s[2], slices: nx };
    return { w: nx, h: nz, pw: nx * s[0], ph: nz * s[2], slices: ny };
  }

  function extractSlice(volume, plane, cross, out) {
    const { nx, ny, nz, data } = volume;
    const { w, h } = planeSize(volume, plane);
    if (!out || out.length !== w * h) out = new Int16Array(w * h);
    if (plane === "axial") {
      const z = C.clamp(Math.round(cross.z), 0, nz - 1);
      for (let y = 0; y < ny; y++) {
        for (let x = 0; x < nx; x++) out[x + y * nx] = data[C.idx(x, y, z, nx, ny)];
      }
    } else if (plane === "sagittal") {
      const x = C.clamp(Math.round(cross.x), 0, nx - 1);
      for (let z = 0; z < nz; z++) {
        const row = (nz - 1 - z) * ny;
        for (let y = 0; y < ny; y++) out[y + row] = data[C.idx(x, y, z, nx, ny)];
      }
    } else {
      const y = C.clamp(Math.round(cross.y), 0, ny - 1);
      for (let z = 0; z < nz; z++) {
        const row = (nz - 1 - z) * nx;
        for (let x = 0; x < nx; x++) out[x + row] = data[C.idx(x, y, z, nx, ny)];
      }
    }
    return out;
  }

  function layout(canvas, volume, plane) {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || canvas.parentElement.clientWidth;
    const cssH = canvas.clientHeight || canvas.parentElement.clientHeight;
    const bw = Math.max(2, Math.round(cssW * dpr));
    const bh = Math.max(2, Math.round(cssH * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const ps = planeSize(volume, plane);
    const scale = Math.min(bw / ps.pw, bh / ps.ph) * 0.96;
    const dw = ps.pw * scale;
    const dh = ps.ph * scale;
    const ox = (bw - dw) * 0.5;
    const oy = (bh - dh) * 0.5;
    return { dpr, bw, bh, scale, dw, dh, ox, oy, ps };
  }

  function voxelToCanvas(volume, plane, cross, lay, vx, vy, vz) {
    const s = volume.spacingMm;
    let u;
    let v;
    if (plane === "axial") {
      u = (vx + 0.5) * s[0];
      v = (vy + 0.5) * s[1];
    } else if (plane === "sagittal") {
      u = (vy + 0.5) * s[1];
      v = (volume.nz - 0.5 - vz) * s[2];
    } else {
      u = (vx + 0.5) * s[0];
      v = (volume.nz - 0.5 - vz) * s[2];
    }
    return { x: lay.ox + u * lay.scale, y: lay.oy + v * lay.scale };
  }

  function canvasToVoxel(volume, plane, cross, lay, px, py) {
    const s = volume.spacingMm;
    const u = (px - lay.ox) / lay.scale;
    const v = (py - lay.oy) / lay.scale;
    let x = cross.x;
    let y = cross.y;
    let z = cross.z;
    if (plane === "axial") {
      x = u / s[0] - 0.5;
      y = v / s[1] - 0.5;
    } else if (plane === "sagittal") {
      y = u / s[1] - 0.5;
      z = volume.nz - 0.5 - v / s[2];
      x = cross.x;
    } else {
      x = u / s[0] - 0.5;
      z = volume.nz - 0.5 - v / s[2];
      y = cross.y;
    }
    return {
      x: C.clamp(x, 0, volume.nx - 1),
      y: C.clamp(y, 0, volume.ny - 1),
      z: C.clamp(z, 0, volume.nz - 1),
    };
  }

  function drawSlice(ctx, slice, w, h, ww, wl, lay) {
    const img = ctx.createImageData(w, h);
    const pix = img.data;
    for (let i = 0; i < slice.length; i++) {
      const g = C.huToGray(slice[i], ww, wl) | 0;
      const o = i * 4;
      pix[o] = g;
      pix[o + 1] = g;
      pix[o + 2] = g;
      pix[o + 3] = 255;
    }
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    off.getContext("2d").putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, lay.ox, lay.oy, lay.dw, lay.dh);
  }

  function drawCrosshair(ctx, volume, plane, cross, lay) {
    const p = voxelToCanvas(volume, plane, cross, lay, cross.x, cross.y, cross.z);
    ctx.save();
    ctx.lineWidth = Math.max(1, lay.dpr);
    ctx.setLineDash([]);
    if (plane === "axial") {
      ctx.strokeStyle = "rgba(213,106,216,0.92)";
      ctx.beginPath();
      ctx.moveTo(p.x, lay.oy);
      ctx.lineTo(p.x, lay.oy + lay.dh);
      ctx.stroke();
      ctx.strokeStyle = "rgba(224,178,74,0.92)";
      ctx.beginPath();
      ctx.moveTo(lay.ox, p.y);
      ctx.lineTo(lay.ox + lay.dw, p.y);
      ctx.stroke();
    } else if (plane === "sagittal") {
      ctx.strokeStyle = "rgba(224,178,74,0.92)";
      ctx.beginPath();
      ctx.moveTo(p.x, lay.oy);
      ctx.lineTo(p.x, lay.oy + lay.dh);
      ctx.stroke();
      ctx.strokeStyle = "rgba(58,208,208,0.92)";
      ctx.beginPath();
      ctx.moveTo(lay.ox, p.y);
      ctx.lineTo(lay.ox + lay.dw, p.y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = "rgba(213,106,216,0.92)";
      ctx.beginPath();
      ctx.moveTo(p.x, lay.oy);
      ctx.lineTo(p.x, lay.oy + lay.dh);
      ctx.stroke();
      ctx.strokeStyle = "rgba(58,208,208,0.92)";
      ctx.beginPath();
      ctx.moveTo(lay.ox, p.y);
      ctx.lineTo(lay.ox + lay.dw, p.y);
      ctx.stroke();
    }
    ctx.fillStyle = "#f2f6ea";
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.2 * lay.dpr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawRulers(ctx, volume, plane, cross, lay, rulers, draft) {
    const list = draft ? rulers.concat([draft]) : rulers;
    ctx.save();
    ctx.font = `${11 * lay.dpr}px ${getComputedStyle(document.body).getPropertyValue("--mono") || "monospace"}`;
    ctx.lineWidth = Math.max(1.2, 1.2 * lay.dpr);
    for (const r of list) {
      if (r.plane !== plane) continue;
      if (plane === "axial" && Math.round(r.z0) !== Math.round(cross.z)) continue;
      if (plane === "sagittal" && Math.round(r.x0) !== Math.round(cross.x)) continue;
      if (plane === "coronal" && Math.round(r.y0) !== Math.round(cross.y)) continue;
      const a = voxelToCanvas(volume, plane, cross, lay, r.x0, r.y0, r.z0);
      const b = voxelToCanvas(volume, plane, cross, lay, r.x1, r.y1, r.z1);
      ctx.strokeStyle = "#7dffb1";
      ctx.fillStyle = "#7dffb1";
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(a.x, a.y, 2.4 * lay.dpr, 0, Math.PI * 2);
      ctx.arc(b.x, b.y, 2.4 * lay.dpr, 0, Math.PI * 2);
      ctx.fill();
      const label = `${r.mm.toFixed(1)} mm`;
      ctx.fillText(label, (a.x + b.x) * 0.5 + 6, (a.y + b.y) * 0.5 - 6);
    }
    ctx.restore();
  }

  function drawMarks(ctx, volume, plane, cross, lay, marks, lesions, reveal) {
    ctx.save();
    ctx.lineWidth = Math.max(1.2, 1.2 * lay.dpr);
    for (const m of marks) {
      const p = voxelToCanvas(volume, plane, cross, lay, m.x, m.y, m.z);
      ctx.strokeStyle = "#ffcc66";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7 * lay.dpr, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (reveal) {
      ctx.strokeStyle = "#ff6b6b";
      ctx.setLineDash([4 * lay.dpr, 3 * lay.dpr]);
      for (const L of lesions) {
        const p = voxelToCanvas(volume, plane, cross, lay, L.x, L.y, L.z);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(6, L.r * lay.scale * volume.spacingMm[0]) , 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function sliceIndex(plane, cross) {
    if (plane === "axial") return Math.round(cross.z) + 1;
    if (plane === "sagittal") return Math.round(cross.x) + 1;
    return Math.round(cross.y) + 1;
  }

  function renderView(view, volume, state, scratch) {
    const canvas = view.querySelector("canvas.slice-canvas");
    const plane = view.dataset.plane;
    const ctx = canvas.getContext("2d");
    const lay = layout(canvas, volume, plane);
    ctx.fillStyle = "#050608";
    ctx.fillRect(0, 0, lay.bw, lay.bh);
    const ps = lay.ps;
    scratch[plane] = extractSlice(volume, plane, state.cross, scratch[plane]);
    drawSlice(ctx, scratch[plane], ps.w, ps.h, state.ww, state.wl, lay);
    drawCrosshair(ctx, volume, plane, state.cross, lay);
    drawRulers(ctx, volume, plane, state.cross, lay, state.rulers, state.rulerDraft);
    drawMarks(ctx, volume, plane, state.cross, lay, state.userMarks, state.lesions, state.revealLesions);
    view._lay = lay;

    const thick = plane === "axial" ? volume.spacingMm[2] : plane === "sagittal" ? volume.spacingMm[0] : volume.spacingMm[1];
    const idx = sliceIndex(plane, state.cross);
    view.querySelector('[data-role="tr"]').textContent =
      `Im ${idx}/${ps.slices}\nThk ${thick.toFixed(2)} mm`;
    view.querySelector('[data-role="bl"]').textContent =
      `${volume.preset === "brain" ? "BRAIN" : "CHEST"}  ${state.ww | 0}/${state.wl | 0}`;
    view.querySelector('[data-role="br"]').textContent =
      `X${Math.round(state.cross.x)} Y${Math.round(state.cross.y)} Z${Math.round(state.cross.z)}`;
    return lay;
  }

  function rulerLengthMm(volume, a, b) {
    const s = volume.spacingMm;
    const dx = (a.x - b.x) * s[0];
    const dy = (a.y - b.y) * s[1];
    const dz = (a.z - b.z) * s[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  function roiStats(volume, x, y, z) {
    const xi = Math.round(x);
    const yi = Math.round(y);
    const zi = Math.round(z);
    let sum = 0;
    let sum2 = 0;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const xx = C.clamp(xi + dx, 0, volume.nx - 1);
        const yy = C.clamp(yi + dy, 0, volume.ny - 1);
        const zz = C.clamp(zi, 0, volume.nz - 1);
        const hu = volume.data[C.idx(xx, yy, zz, volume.nx, volume.ny)];
        sum += hu;
        sum2 += hu * hu;
        n++;
      }
    }
    const mean = sum / n;
    const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
    const hu = volume.data[C.idx(C.clamp(xi, 0, volume.nx - 1), C.clamp(yi, 0, volume.ny - 1), C.clamp(zi, 0, volume.nz - 1), volume.nx, volume.ny)];
    return { hu, mean, std, tissue: C.classifyHU(hu) };
  }

  return {
    planeSize, extractSlice, layout, voxelToCanvas, canvasToVoxel,
    renderView, rulerLengthMm, roiStats, sliceIndex,
  };
})();
