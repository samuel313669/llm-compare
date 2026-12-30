function resizeScopeCanvas() {
  const canvas = document.getElementById("scope-canvas");
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(160, Math.floor(rect.width * dpr));
  const h = Math.max(80, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function scopeSourceBuffers() {
  const a = audio.timeBufA;
  const b = audio.timeBufB;
  if (audio.ready && audio.analyserA) {
    const patchedA = state.cables.some((c) => c.to === "scope.chA");
    const patchedB = state.cables.some((c) => c.to === "scope.chB");
    (patchedA ? audio.analyserA : audio.masterAnalyserL).getFloatTimeDomainData(a);
    (patchedB ? audio.analyserB : audio.analyserA).getFloatTimeDomainData(b);
    audio.analyserA.getByteFrequencyData(audio.freqBuf);
    for (let i = 0; i < a.length; i++) {
      if (!Number.isFinite(a[i])) a[i] = 0;
      if (!Number.isFinite(b[i])) b[i] = 0;
      a[i] = Math.max(-1.5, Math.min(1.5, a[i]));
      b[i] = Math.max(-1.5, Math.min(1.5, b[i]));
    }
  } else {
    const t = state.simTime;
    const f = 110 * Math.pow(2, state.seqPitch);
    for (let i = 0; i < a.length; i++) {
      const x = t * 8 + i / a.length * state.knobs.scopeTime * 4;
      a[i] = Math.sin(x * Math.PI * 2 * (f / 110)) * 0.45 * (0.4 + state.envValue);
      b[i] = Math.sin(x * Math.PI * 2 * (f / 80) + 0.7) * 0.32;
    }
    for (let i = 0; i < audio.freqBuf.length; i++) {
      audio.freqBuf[i] = Math.max(0, 180 - i * 0.7 + Math.sin(t * 3 + i * 0.08) * 30);
    }
  }
  return { a, b, f: audio.freqBuf };
}

function findTrigger(buf) {
  if (!state.switches.trigLock) return 0;
  for (let i = 1; i < buf.length / 2; i++) {
    if (buf[i - 1] <= 0 && buf[i] > 0) return i;
  }
  return 0;
}

function drawScope() {
  const canvas = document.getElementById("scope-canvas");
  if (!canvas) return;
  resizeScopeCanvas();
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  const persist = state.knobs.scopePersist;
  ctx.fillStyle = `rgba(4,10,7,${0.28 + (1 - persist) * 0.55})`;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = "#113025";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < w; x += w / 8) {
    ctx.moveTo(x, 0); ctx.lineTo(x, h);
  }
  for (let y = 0; y < h; y += h / 4) {
    ctx.moveTo(0, y); ctx.lineTo(w, y);
  }
  ctx.stroke();

  const { a, b, f } = scopeSourceBuffers();
  const mode = state.switches.scopeMode || "wave";
  const gain = state.knobs.scopeGain;
  const time = state.knobs.scopeTime;
  const trig = findTrigger(a);

  if (mode === "fft") {
    const bars = Math.min(96, f.length);
    const bw = w / bars;
    for (let i = 0; i < bars; i++) {
      const v = f[i] / 255;
      const bh = v * (h - 8);
      ctx.fillStyle = `rgba(56,242,162,${0.35 + v * 0.65})`;
      ctx.fillRect(i * bw + 1, h - bh, Math.max(1, bw - 2), bh);
    }
  } else if (mode === "xy") {
    ctx.strokeStyle = "#38f2a2";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const n = Math.floor(a.length / time);
    for (let i = 0; i < n; i++) {
      const x = w * 0.5 + a[i] * gain * w * 0.42;
      const y = h * 0.5 - b[i] * gain * h * 0.42;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  } else {
    const drawTrace = (buf, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const n = Math.min(buf.length - trig, Math.floor(buf.length / time));
      for (let i = 0; i < n; i++) {
        const x = (i / (n - 1)) * w;
        const y = h * 0.5 - buf[trig + i] * gain * h * 0.42;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };
    drawTrace(a, "#38f2a2");
    drawTrace(b, "rgba(248,180,60,0.7)");
  }

  let peak = 0;
  let rms = 0;
  for (let i = 0; i < a.length; i++) {
    peak = Math.max(peak, Math.abs(a[i]));
    rms += a[i] * a[i];
  }
  rms = Math.sqrt(rms / a.length);
  if (!Number.isFinite(peak)) peak = 0;
  if (!Number.isFinite(rms)) rms = 0;
  const vpp = peak * 2;
  const db = rms > 1e-5 ? (20 * Math.log10(rms)).toFixed(1) : "-inf";
  const hudL = document.getElementById("hud-left");
  const hudR = document.getElementById("hud-right");
  if (hudL) hudL.textContent = `CH-A ${mode.toUpperCase()} | TRIG: ${state.switches.trigLock ? "LOCKED" : "FREE"}`;
  if (hudR) hudR.textContent = `Vpp: ${vpp.toFixed(2)}V · ${db}dB`;

  updateVu(peak);
}

function updateVu(peak) {
  const draw = (id, scale) => {
    const col = document.getElementById(id);
    if (!col) return;
    if (!col.children.length) {
      for (let i = 0; i < 12; i++) col.appendChild(document.createElement("i"));
    }
    const lit = Math.round(Math.min(1, peak * scale) * 12);
    [...col.children].forEach((el, i) => {
      el.classList.toggle("lit", i < lit);
      el.classList.toggle("hot", i >= 8 && i < lit);
      el.classList.toggle("clip", i >= 10 && i < lit);
    });
  };
  draw("vu-l", 1.15);
  draw("vu-r", 1.05);
  const badge = document.getElementById("clip-badge");
  if (badge) badge.classList.toggle("clip", peak > 0.92);
}

function drawVcfPlot() {
  const curve = document.getElementById("vcf-curve");
  const fill = document.getElementById("vcf-fill");
  if (!curve) return;
  const cutoff = state.knobs.vcfCutoff;
  const reso = state.knobs.vcfReso;
  const mode = state.switches.vcfMode;
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const x = (i / 60) * 180;
    const freq = 40 * Math.pow(12000 / 40, i / 60);
    const ratio = freq / cutoff;
    let mag;
    if (mode === "highpass") mag = 1 / Math.sqrt(1 + Math.pow(1 / Math.max(0.001, ratio), 8));
    else if (mode === "bandpass") mag = 1 / Math.sqrt(1 + Math.pow((ratio - 1 / ratio) * 1.4, 2));
    else mag = 1 / Math.sqrt(1 + Math.pow(ratio, 8));
    const peak = Math.exp(-Math.pow(Math.log(ratio), 2) * 8) * reso * 0.85;
    mag = Math.min(1.35, mag + peak);
    const y = 36 - mag * 26;
    pts.push([x, y]);
  }
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(" ");
  curve.setAttribute("d", d);
  fill.setAttribute("d", `${d} L180 44 L0 44 Z`);
}

function drawEnvPlot() {
  const curve = document.getElementById("env-curve");
  const fill = document.getElementById("env-fill");
  const dot = document.getElementById("env-dot");
  if (!curve) return;
  const a = state.knobs.envA;
  const d = state.knobs.envD;
  const s = state.knobs.envS;
  const r = state.knobs.envR;
  const total = a + d + 0.35 + r;
  const xA = (a / total) * 150 + 4;
  const xD = xA + (d / total) * 150;
  const xS = xD + (0.35 / total) * 150;
  const xR = 156;
  const y0 = 45;
  const y1 = 8;
  const yS = 45 - s * 37;
  const path = `M4 ${y0} L${xA.toFixed(1)} ${y1} L${xD.toFixed(1)} ${yS.toFixed(1)} L${xS.toFixed(1)} ${yS.toFixed(1)} L${xR} ${y0}`;
  curve.setAttribute("d", path);
  fill.setAttribute("d", `${path} L4 ${y0} Z`);
  if (dot) {
    let x = 8;
    if (state.envStage === "attack") x = 4 + (state.envValue) * (xA - 4);
    else if (state.envStage === "decay") x = xA + (1 - (state.envValue - s) / Math.max(0.001, 1 - s)) * (xD - xA);
    else if (state.envStage === "sustain") x = (xD + xS) / 2;
    else if (state.envStage === "release") x = xS + (1 - state.envValue / Math.max(0.001, s || 0.2)) * (xR - xS);
    dot.setAttribute("cx", String(Math.max(4, Math.min(156, x))));
    dot.setAttribute("cy", String(45 - state.envValue * 37));
  }
}
