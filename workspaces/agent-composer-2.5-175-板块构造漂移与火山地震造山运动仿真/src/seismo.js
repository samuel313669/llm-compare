import { VP_KM_S, VS_KM_S, haversineKm } from './math.js';

const BUF = 8192;
const DRUM_SPEED = 85;

export function createSeismograph() {
  return {
    z: new Float32Array(BUF),
    e: new Float32Array(BUF),
    n: new Float32Array(BUF),
    head: 0,
    stationFrac: 0.55,
    lastMeta: null,
  };
}

export function distanceKmFromWave(wave, lon, lat) {
  return haversineKm(wave.lon, wave.lat, lon, lat);
}

export function sampleWaveform(wave, distKm, tSince) {
  const tp = distKm / VP_KM_S;
  const ts = distKm / VS_KM_S;
  const amp = Math.min(2.2, (wave.ml - 3) * 0.35) * Math.exp(-distKm / 2800);
  const p = tSince > tp ? amp * Math.sin((tSince - tp) * 14) * Math.exp(-(tSince - tp) * 0.65) : 0;
  const s =
    tSince > ts ? amp * 1.35 * Math.sin((tSince - ts) * 10) * Math.exp(-(tSince - ts) * 0.42) : 0;
  const surf =
    tSince > ts + 2 ? amp * 0.55 * Math.sin((tSince - ts - 2) * 5) * Math.exp(-(tSince - ts) * 0.18) : 0;
  return { p, s, surf, tp, ts, sp: ts - tp };
}

export function pushSeismo(seismo, dt, activeWaves, stationLon, stationLat, nowS) {
  let v = 0;
  let e = 0;
  let n = 0;
  let meta = null;
  for (const w of activeWaves) {
    const raw = distanceKmFromWave(w, stationLon, stationLat);
    const dist = Math.max(6, raw * 0.006);
    const tSince = nowS - w.t0;
    const { p, s, surf, sp, tp, ts } = sampleWaveform(w, dist, tSince);
    v += p * 0.5 + s * 0.7 + surf * 0.4;
    e += p * 0.3 + s * 0.55 + surf * 0.25;
    n += p * 0.25 + s * 0.45 - surf * 0.2;
    if (p !== 0 || s !== 0) {
      meta = {
        ml: w.ml,
        depthKm: w.depthKm,
        distKm: dist,
        sp,
        tp,
        ts,
        E: w.E,
      };
    }
  }
  const steps = Math.max(1, Math.round(dt * DRUM_SPEED));
  for (let i = 0; i < steps; i++) {
    const idx = seismo.head % BUF;
    seismo.z[idx] = v + (Math.random() - 0.5) * 0.02;
    seismo.e[idx] = e + (Math.random() - 0.5) * 0.02;
    seismo.n[idx] = n + (Math.random() - 0.5) * 0.02;
    seismo.head++;
  }
  if (meta) seismo.lastMeta = meta;
}

export function drawSeismograph(ctx, seismo, w, h) {
  ctx.fillStyle = '#06080c';
  ctx.fillRect(0, 0, w, h);
  const channels = [
    { data: seismo.z, color: '#f0a04b', y0: 8, hh: h / 3 - 12, label: 'Z' },
    { data: seismo.e, color: '#5fd0a5', y0: h / 3 + 4, hh: h / 3 - 12, label: 'E' },
    { data: seismo.n, color: '#6aa8ff', y0: (2 * h) / 3, hh: h / 3 - 12, label: 'N' },
  ];
  for (const ch of channels) {
    ctx.strokeStyle = 'rgba(61,90,156,0.25)';
    ctx.beginPath();
    ctx.moveTo(0, ch.y0 + ch.hh / 2);
    ctx.lineTo(w, ch.y0 + ch.hh / 2);
    ctx.stroke();
    ctx.fillStyle = ch.color;
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillText(ch.label, 6, ch.y0 + 12);
    ctx.strokeStyle = ch.color;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    const span = Math.min(BUF, w * 2);
    for (let x = 0; x < w; x++) {
      const idx = (seismo.head - span + Math.floor((x / w) * span) + BUF * 8) % BUF;
      const v = ch.data[idx];
      const y = ch.y0 + ch.hh / 2 - v * ch.hh * 0.38;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  for (let x = w; x > 0; x -= 22) ctx.fillRect(x, 0, 1, h);
}