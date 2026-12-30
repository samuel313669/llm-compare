(function (global) {
  "use strict";
  const BV = global.BV;

  const vis = BV.vis = {
    stars: [],
    burst: [],
    peaks: [],
    oceanN: 0,
    rot: 0,
    shakeX: 0,
    shakeY: 0,
    zoom: 1,
    terrain: []
  };

  function theme() { return BV.theme(); }

  function ensureStars(n) {
    while (vis.stars.length < n) {
      vis.stars.push({
        x: Math.random(),
        y: Math.random(),
        z: 0.3 + Math.random() * 0.7,
        s: 0.4 + Math.random() * 1.8
      });
    }
  }

  function spawnBurst(w, h, count) {
    const n = Math.floor(count * BV.state.particles);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 2 + Math.random() * 7;
      vis.burst.push({
        x: w / 2,
        y: h / 2,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 1,
        r: 1.5 + Math.random() * 3
      });
    }
  }

  function drawStars(g, w, h, t) {
    ensureStars(Math.floor(90 * BV.state.particles + 30));
    const th = theme();
    for (let i = 0; i < vis.stars.length; i++) {
      const s = vis.stars[i];
      const x = ((s.x + t * 0.01 * s.z) % 1) * w;
      const y = s.y * h;
      g.globalAlpha = 0.25 + s.z * 0.6;
      g.fillStyle = i % 3 ? th.accent2 : th.text;
      g.beginPath();
      g.arc(x, y, s.s * s.z, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function drawBurst(g) {
    const th = theme();
    for (let i = vis.burst.length - 1; i >= 0; i--) {
      const p = vis.burst[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.98;
      p.vy *= 0.98;
      p.life -= 0.025;
      if (p.life <= 0) {
        vis.burst.splice(i, 1);
        continue;
      }
      g.globalAlpha = p.life;
      g.fillStyle = th.accent;
      g.beginPath();
      g.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }

  function spectrumAt(i, n) {
    const spec = BV.fft.smooth;
    if (!spec || !spec.length) return 0.04;
    const idx = Math.floor((i / n) * spec.length * 0.55);
    return spec[Math.min(spec.length - 1, idx)] || 0;
  }

  function drawCoverDisc(g, cx, cy, r, rot, punch) {
    g.save();
    g.translate(cx, cy);
    g.rotate(rot);
    g.scale(punch, punch);
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.closePath();
    g.clip();
    if (BV.coverImage) {
      g.drawImage(BV.coverImage, -r, -r, r * 2, r * 2);
    } else {
      g.drawImage(BV.coverCanvas, -r, -r, r * 2, r * 2);
    }
    g.restore();
    g.save();
    g.translate(cx, cy);
    g.scale(punch, punch);
    g.strokeStyle = theme().accent2;
    g.lineWidth = 4;
    g.shadowColor = theme().accent;
    g.shadowBlur = 18 * BV.state.glow;
    g.beginPath();
    g.arc(0, 0, r + 3, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }

  function renderDisc(g, w, h, t) {
    const th = theme();
    const bass = BV.fft.bass || 0;
    const punch = 1 + bass * 0.08 * BV.state.punch + BV.state.beatFlash * 0.06 * BV.state.punch;
    const grd = g.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.7);
    grd.addColorStop(0, th.bg1);
    grd.addColorStop(1, th.bg0);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    drawStars(g, w, h, t);

    const cx = w / 2;
    const cy = h / 2;
    const base = Math.min(w, h) * 0.18;
    vis.rot += 0.008 + (BV.fft.high || 0) * 0.02;
    const rings = 3;
    const bars = 96;
    for (let ring = 0; ring < rings; ring++) {
      const radius = base + 28 + ring * 26;
      g.beginPath();
      for (let i = 0; i <= bars; i++) {
        const v = spectrumAt(i % bars, bars);
        const a = (i / bars) * Math.PI * 2 - Math.PI / 2 + vis.rot * (ring % 2 ? -1 : 1);
        const rr = radius + v * (38 + ring * 16) * (0.7 + BV.state.glow * 0.3);
        const x = cx + Math.cos(a) * rr;
        const y = cy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.closePath();
      g.strokeStyle = ring === 1 ? th.accent2 : th.accent;
      g.lineWidth = 2 + ring;
      g.shadowColor = th.glow;
      g.shadowBlur = 16 * BV.state.glow;
      g.stroke();
    }
    g.shadowBlur = 0;
    for (let i = 0; i < bars; i++) {
      const v = spectrumAt(i, bars);
      const a = (i / bars) * Math.PI * 2 - Math.PI / 2;
      const r0 = base + 18;
      const r1 = r0 + 10 + v * 70;
      g.strokeStyle = i % 2 ? th.accent : th.accent2;
      g.globalAlpha = 0.55 + v * 0.45;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      g.stroke();
    }
    g.globalAlpha = 1;
    drawCoverDisc(g, cx, cy, base, vis.rot, punch);
    drawBurst(g);
  }

  function renderMountains(g, w, h, t) {
    const th = theme();
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#12061f");
    sky.addColorStop(0.45, th.bg1);
    sky.addColorStop(1, "#05030a");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);

    const sunY = h * 0.36;
    const sunR = Math.min(w, h) * 0.18;
    const sun = g.createRadialGradient(w / 2, sunY, 8, w / 2, sunY, sunR);
    sun.addColorStop(0, "#fff4c8");
    sun.addColorStop(0.28, th.accent2);
    sun.addColorStop(0.62, th.accent);
    sun.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = sun;
    g.beginPath();
    g.arc(w / 2, sunY, sunR, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.beginPath();
    g.arc(w / 2, sunY, sunR * 0.92, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = "rgba(8,4,16,0.55)";
    for (let i = 0; i < 8; i++) {
      const yy = sunY - sunR * 0.15 + i * (sunR * 0.16);
      g.fillRect(w / 2 - sunR, yy, sunR * 2, 3 + i * 0.4);
    }
    g.restore();

    const horizon = h * 0.52;
    g.strokeStyle = th.accent2;
    g.globalAlpha = 0.55;
    g.lineWidth = 1;
    const fly = (t * (40 + (BV.fft.bass || 0) * 80)) % 40;
    for (let i = 0; i < 18; i++) {
      const z = i * 40 - fly;
      const y = horizon + (h - horizon) * (z / 720);
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    for (let i = -12; i <= 12; i++) {
      g.beginPath();
      g.moveTo(w / 2, horizon);
      g.lineTo(w / 2 + i * w * 0.09, h);
      g.stroke();
    }
    g.globalAlpha = 1;

    const cols = 48;
    const rows = 22;
    if (vis.terrain.length !== rows) {
      vis.terrain = [];
      for (let r = 0; r < rows; r++) vis.terrain.push(new Float32Array(cols));
    }
    vis.terrain.pop();
    const row = new Float32Array(cols);
    for (let c = 0; c < cols; c++) {
      const v = spectrumAt(c, cols);
      const hi = spectrumAt(cols - 1 - c, cols);
      row[c] = v * 0.7 + hi * 0.3;
    }
    vis.terrain.unshift(row);

    for (let r = rows - 1; r >= 0; r--) {
      const z = r / rows;
      const y0 = horizon + (h - horizon) * z;
      const scale = 0.25 + z * 0.9;
      g.beginPath();
      for (let c = 0; c < cols; c++) {
        const x = w / 2 + (c - cols / 2) * (w / cols) * scale * 1.6;
        const amp = (vis.terrain[r][c] || 0) * (70 + z * 160) * (0.75 + (BV.fft.bass || 0) * 0.8 + (BV.fft.high || 0) * 0.4);
        const y = y0 - amp;
        if (c === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokeStyle = r % 2 ? th.accent : th.accent2;
      g.lineWidth = 1.4;
      g.shadowColor = th.glow;
      g.shadowBlur = 8 * BV.state.glow;
      g.stroke();
    }
    g.shadowBlur = 0;
    drawBurst(g);
  }

  function renderOcean(g, w, h, t) {
    const th = theme();
    g.fillStyle = th.bg0;
    g.fillRect(0, 0, w, h);
    drawStars(g, w, h, t * 0.4);
    const cols = Math.floor(92 * Math.sqrt(BV.state.particles));
    const rows = Math.floor(48 * Math.sqrt(BV.state.particles));
    vis.oceanN = cols * rows;
    const fov = 380;
    for (let z = rows; z >= 1; z--) {
      for (let x = 0; x < cols; x++) {
        const v = spectrumAt(x, cols);
        const wx = (x - cols / 2) * 16;
        const wz = z * 14 + ((t * 50) % 14);
        const wave = Math.sin(x * 0.28 + t * 2.2 + z * 0.18) * 16;
        const wy = wave + v * 140 + (BV.fft.bass || 0) * 50;
        const scale = fov / (fov + wz);
        const sx = w / 2 + wx * scale * 1.55;
        const sy = h * 0.42 - wy * scale + z * 6.4;
        const r = Math.max(1.1, 3.6 * scale * (0.7 + v));
        g.globalAlpha = 0.35 + v * 0.65;
        g.fillStyle = v > 0.42 ? th.accent : th.accent2;
        g.shadowColor = th.glow;
        g.shadowBlur = 6 * BV.state.glow * v;
        g.beginPath();
        g.arc(sx, sy, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.shadowBlur = 0;
    g.globalAlpha = 1;
    drawBurst(g);
  }

  function renderBars(g, w, h) {
    const th = theme();
    g.fillStyle = th.bg0;
    g.fillRect(0, 0, w, h);
    const n = 36;
    if (vis.peaks.length !== n) vis.peaks = new Array(n).fill(0);
    const midY = h * 0.5;
    const barW = (w * 0.42) / n;
    for (let i = 0; i < n; i++) {
      const v = spectrumAt(i, n);
      vis.peaks[i] = Math.max(v, vis.peaks[i] - 0.01);
      const bh = 8 + v * h * 0.4;
      const grd = g.createLinearGradient(0, midY - bh, 0, midY + bh);
      grd.addColorStop(0, th.accent2);
      grd.addColorStop(0.5, th.accent);
      grd.addColorStop(1, th.accent2);
      g.fillStyle = grd;
      g.shadowColor = th.glow;
      g.shadowBlur = 12 * BV.state.glow;
      const xR = w / 2 + i * barW;
      const xL = w / 2 - (i + 1) * barW;
      g.fillRect(xR + 1, midY - bh, barW - 2, bh * 2);
      g.fillRect(xL + 1, midY - bh, barW - 2, bh * 2);
      const cap = 8 + vis.peaks[i] * h * 0.4;
      g.fillStyle = th.text;
      g.fillRect(xR + 1, midY - cap - 5, barW - 2, 4);
      g.fillRect(xL + 1, midY - cap - 5, barW - 2, 4);
      g.fillRect(xR + 1, midY + cap + 1, barW - 2, 4);
      g.fillRect(xL + 1, midY + cap + 1, barW - 2, 4);
    }
    g.shadowBlur = 0;
    const td = BV.fft.time;
    if (td) {
      g.beginPath();
      g.strokeStyle = th.text;
      g.lineWidth = 2;
      for (let i = 0; i < td.length; i++) {
        const x = (i / (td.length - 1)) * w;
        const y = midY + ((td[i] - 128) / 128) * h * 0.16;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    drawBurst(g);
  }

  function renderMandala(g, w, h, t) {
    const th = theme();
    const grd = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.max(w, h) * 0.65);
    grd.addColorStop(0, th.bg1);
    grd.addColorStop(1, th.bg0);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    const cx = w / 2;
    const cy = h / 2;
    const petals = 12;
    vis.rot += 0.004 + (BV.fft.high || 0) * 0.05;
    g.save();
    g.translate(cx, cy);
    g.rotate(vis.rot);
    for (let p = 0; p < petals; p++) {
      g.rotate((Math.PI * 2) / petals);
      g.beginPath();
      const n = 36;
      for (let i = 0; i <= n; i++) {
        const v = spectrumAt(i, n);
        const r = 40 + i * 5 + v * 80;
        const a = (i / n) * 0.7;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.strokeStyle = p % 2 ? th.accent : th.accent2;
      g.lineWidth = 2;
      g.shadowColor = th.glow;
      g.shadowBlur = 12 * BV.state.glow;
      g.stroke();
      g.beginPath();
      for (let i = 0; i <= n; i++) {
        const v = spectrumAt(i, n);
        const r = 40 + i * 5 + v * 80;
        const a = -(i / n) * 0.7;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
    }
    g.restore();
    g.shadowBlur = 0;
    drawCoverDisc(g, cx, cy, Math.min(w, h) * 0.1, -vis.rot * 1.4, 1 + (BV.fft.bass || 0) * 0.1);
    drawBurst(g);
  }

  function wrapText(g, text, maxWidth) {
    const chars = String(text || "").split("");
    const lines = [];
    let cur = "";
    for (let i = 0; i < chars.length; i++) {
      const next = cur + chars[i];
      if (g.measureText(next).width > maxWidth && cur) {
        lines.push(cur);
        cur = chars[i];
      } else cur = next;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function renderPoster(g, w, h, t) {
    const th = theme();
    g.fillStyle = th.bg0;
    g.fillRect(0, 0, w, h);
    g.save();
    g.filter = "blur(18px)";
    if (BV.bgImage) g.drawImage(BV.bgImage, -20, -20, w + 40, h + 40);
    else if (BV.coverImage) g.drawImage(BV.coverImage, -20, -20, w + 40, h + 40);
    else g.drawImage(BV.coverCanvas, -20, -20, w + 40, h + 40);
    g.restore();
    g.fillStyle = "rgba(5,4,10,0.55)";
    g.fillRect(0, 0, w, h);

    const lyric = BV.lyricAt(BV.state.currentTime);
    g.fillStyle = th.text;
    g.textAlign = "center";
    g.font = "600 " + Math.floor(Math.min(w, h) * 0.035) + "px Segoe UI, sans-serif";
    g.globalAlpha = 0.7;
    g.fillText(BV.state.artist, w / 2, h * 0.16);
    g.globalAlpha = 1;
    g.font = "800 " + Math.floor(Math.min(w, h) * 0.055) + "px Segoe UI, sans-serif";
    g.fillText(BV.state.title, w / 2, h * 0.22);

    if (lyric.prev) {
      g.globalAlpha = 0.28;
      g.font = "600 " + Math.floor(Math.min(w, h) * 0.04) + "px Segoe UI, sans-serif";
      g.fillText(lyric.prev.text, w / 2, h * 0.4);
    } else if (lyric.next) {
      g.globalAlpha = 0.18;
      g.font = "600 " + Math.floor(Math.min(w, h) * 0.035) + "px Segoe UI, sans-serif";
      g.fillText(BV.state.title, w / 2, h * 0.4);
    }
    if (lyric.current) {
      g.globalAlpha = 1;
      g.font = "800 " + Math.floor(Math.min(w, h) * 0.07) + "px Segoe UI, sans-serif";
      const lines = wrapText(g, lyric.current.text, w * 0.8);
      const startY = h * 0.5 - (lines.length - 1) * 18;
      for (let i = 0; i < lines.length; i++) {
        g.shadowColor = th.accent;
        g.shadowBlur = 16 * BV.state.glow * (0.4 + lyric.progress);
        g.fillText(lines[i], w / 2, startY + i * Math.min(w, h) * 0.08);
      }
      g.shadowBlur = 0;
    }
    if (lyric.next) {
      g.globalAlpha = 0.32;
      g.font = "600 " + Math.floor(Math.min(w, h) * 0.04) + "px Segoe UI, sans-serif";
      g.fillText(lyric.next.text, w / 2, h * 0.66);
    }
    g.globalAlpha = 1;

    const td = BV.fft.time;
    g.beginPath();
    g.strokeStyle = th.accent2;
    g.lineWidth = 1.5;
    const y0 = h * 0.86;
    if (td) {
      for (let i = 0; i < td.length; i += 4) {
        const x = (i / td.length) * w;
        const y = y0 + ((td[i] - 128) / 128) * 46;
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
    } else {
      g.moveTo(0, y0);
      g.lineTo(w, y0);
    }
    g.stroke();
    drawBurst(g);
  }

  BV.renderVisual = function (canvas, time) {
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const w = canvas.width;
    const h = canvas.height;
    const punch = BV.state.punch;
    if (BV.fft.beat) {
      spawnBurst(w, h, 28);
      vis.zoom = 1 + 0.035 * punch;
      vis.shakeX = (Math.random() - 0.5) * 8 * punch;
      vis.shakeY = (Math.random() - 0.5) * 8 * punch;
    } else {
      vis.zoom += (1 - vis.zoom) * 0.12;
      vis.shakeX *= 0.78;
      vis.shakeY *= 0.78;
    }

    g.save();
    g.translate(w / 2 + vis.shakeX, h / 2 + vis.shakeY);
    g.scale(vis.zoom, vis.zoom);
    g.translate(-w / 2, -h / 2);

    const id = BV.state.template;
    if (id === "mountains") renderMountains(g, w, h, time);
    else if (id === "ocean") renderOcean(g, w, h, time);
    else if (id === "bars") renderBars(g, w, h);
    else if (id === "mandala") renderMandala(g, w, h, time);
    else if (id === "poster") renderPoster(g, w, h, time);
    else renderDisc(g, w, h, time);

    const glow = BV.state.glow * (0.25 + (BV.fft.energy || 0) + BV.state.beatFlash * 0.5);
    g.strokeStyle = theme().accent;
    g.globalAlpha = Math.min(0.55, glow * 0.35);
    g.lineWidth = 10;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.restore();
    g.globalAlpha = 1;
  };

  BV.sampleCanvas = function (canvas) {
    const g = canvas.getContext("2d", { willReadFrequently: true });
    const w = canvas.width;
    const h = canvas.height;
    const cols = 16;
    const rows = 10;
    let sum = 0;
    let sum2 = 0;
    let n = 0;
    const colors = [];
    for (let iy = 0; iy < rows; iy++) {
      for (let ix = 0; ix < cols; ix++) {
        const x = Math.min(w - 1, Math.floor((ix + 0.5) * w / cols));
        const yPix = Math.min(h - 1, Math.floor((iy + 0.5) * h / rows));
        const p = g.getImageData(x, yPix, 1, 1).data;
        const y = 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
        sum += y;
        sum2 += y * y;
        n++;
        if (colors.length < 8) colors.push([p[0], p[1], p[2]]);
      }
    }
    const mean = sum / n;
    const variance = sum2 / n - mean * mean;
    return { mean: mean, variance: variance, colors: colors };
  };
})(window);
