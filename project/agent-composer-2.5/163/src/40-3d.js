"use strict";

const MedScan3D = (() => {
  const { NX, NY, NZ, idx, clamp } = MedScanCore;

  function upscale(small, rw, rh, w, h) {
    const out = new Uint8ClampedArray(w * h * 4);
    for (let py = 0; py < h; py++) {
      const sy = Math.min(rh - 1, Math.floor((py / h) * rh));
      for (let px = 0; px < w; px++) {
        const sx = Math.min(rw - 1, Math.floor((px / w) * rw));
        const si = (sy * rw + sx) * 4;
        const o = (py * w + px) * 4;
        out[o] = small[si];
        out[o + 1] = small[si + 1];
        out[o + 2] = small[si + 2];
        out[o + 3] = 255;
      }
    }
    return out;
  }

  function renderMIP(data, ww, wl, w, h, yaw, pitch, cross) {
    const rw = Math.min(w, 200);
    const rh = Math.min(h, 200);
    const small = new Uint8ClampedArray(rw * rh * 4);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const len = Math.max(NX, NY, NZ) * 1.1;
    const step = 2.6;

    for (let py = 0; py < rh; py++) {
      for (let px = 0; px < rw; px++) {
        const nx = (px / rw - 0.5) * 2;
        const ny = (py / rh - 0.5) * 2;
        let maxHu = -2048;
        for (let t = -len / 2; t < len / 2; t += step) {
          let rx = nx * t;
          let ry = ny * t;
          let rz = t * 0.35;
          const x1 = rx * cy - rz * sy;
          const z1 = rx * sy + rz * cy;
          const y1 = ry * cp - z1 * sp;
          const z2 = ry * sp + z1 * cp;
          const vx = clamp(Math.round(x1 + NX / 2), 0, NX - 1);
          const vy = clamp(Math.round(y1 + NY / 2), 0, NY - 1);
          const vz = clamp(Math.round(z2 + NZ / 2), 0, NZ - 1);
          const hu = data[idx(vx, vy, vz)];
          if (hu > maxHu) maxHu = hu;
        }
        const lo = wl - ww / 2;
        const g = clamp(Math.round(((maxHu - lo) / ww) * 255), 0, 255);
        const o = (py * rw + px) * 4;
        small[o] = g;
        small[o + 1] = g;
        small[o + 2] = g;
        small[o + 3] = 255;
      }
    }
    return upscale(small, rw, rh, w, h);
  }

  function renderVR(data, ww, wl, w, h, yaw, pitch, cross) {
    const rw = Math.min(w, 180);
    const rh = Math.min(h, 180);
    const small = new Uint8ClampedArray(rw * rh * 4);
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const len = Math.max(NX, NY, NZ) * 1.0;
    const step = 2.8;

    for (let py = 0; py < rh; py++) {
      for (let px = 0; px < rw; px++) {
        const nx = (px / rw - 0.5) * 2;
        const ny = (py / rh - 0.5) * 2;
        let acc = 0;
        let wt = 0;
        for (let t = -len / 2; t < len / 2; t += step) {
          let rx = nx * t;
          let ry = ny * t;
          let rz = t * 0.35;
          const x1 = rx * cy - rz * sy;
          const z1 = rx * sy + rz * cy;
          const y1 = ry * cp - z1 * sp;
          const z2 = ry * sp + z1 * cp;
          const vx = clamp(Math.round(x1 + NX / 2), 0, NX - 1);
          const vy = clamp(Math.round(y1 + NY / 2), 0, NY - 1);
          const vz = clamp(Math.round(z2 + NZ / 2), 0, NZ - 1);
          const hu = data[idx(vx, vy, vz)];
          const lo = wl - ww / 2;
          const dens = clamp((hu - lo) / ww, 0, 1);
          if (dens < 0.02) continue;
          const alpha = dens * dens * 0.1;
          acc += dens * alpha;
          wt += alpha;
          if (acc > 0.92) break;
        }
        const g = clamp(Math.round((acc / Math.max(0.05, wt)) * 220), 0, 255);
        const o = (py * rw + px) * 4;
        small[o] = g;
        small[o + 1] = Math.round(g * 0.92);
        small[o + 2] = Math.round(g * 0.88);
        small[o + 3] = 255;
      }
    }
    return upscale(small, rw, rh, w, h);
  }

  function drawBoxOverlay(ctx, w, h, cross) {
    const cx = (cross.x / NX) * w;
    const cy = h - (cross.z / NZ) * h * 0.85;
    ctx.strokeStyle = "rgba(61, 214, 198, 0.65)";
    ctx.lineWidth = 1;
    ctx.strokeRect(w * 0.18, h * 0.12, w * 0.64, h * 0.72);
    ctx.strokeStyle = "rgba(232, 121, 249, 0.55)";
    ctx.beginPath();
    ctx.moveTo(cx, h * 0.12);
    ctx.lineTo(cx, h * 0.84);
    ctx.stroke();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
    ctx.beginPath();
    ctx.moveTo(w * 0.18, cy);
    ctx.lineTo(w * 0.82, cy);
    ctx.stroke();
  }

  return { renderMIP, renderVR, drawBoxOverlay };
})();