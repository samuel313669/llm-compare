import { BEAT, DURATION, OPENING, WORLD, WORLD_COUNT, worldStart } from "./timeline.js";

const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

const MOTIF = [72, 76, 79, 76, 81, 79, 76, 74, 72, 74, 76, 72];
const MOTIF_B = [76, 79, 81, 79, 76, 74, 72, 71, 72, 76, 79, 76];

function note(t, dur, n, inst, vel = 0.2, extra = {}) {
  return { t, dur, n, inst, vel, ...extra };
}

function perc(t, kind, vel = 0.3, extra = {}) {
  return { t, dur: extra.dur ?? 0.12, inst: kind, vel, n: extra.n ?? 0, ...extra };
}

function addMotif(events, t0, inst, vel, transpose = 0, stretch = 1) {
  MOTIF.forEach((n, i) => {
    events.push(note(t0 + i * BEAT * stretch, BEAT * 0.85 * stretch, n + transpose, inst, vel));
  });
}

function addBassWalk(events, t0, bars, inst, root, vel) {
  const steps = [0, 7, 4, 7, 5, 7, 4, 2];
  for (let i = 0; i < bars * 8; i += 1) {
    events.push(note(t0 + i * (BEAT / 2), 0.22, root + steps[i % steps.length], inst, vel));
  }
}

function addPedalPerc(events, t0, dur) {
  for (let t = t0; t < t0 + dur - 0.001; t += BEAT) {
    events.push(perc(t, "chain", 0.08));
    if (Math.abs((t / BEAT) % 2) < 0.01) events.push(perc(t, "bell", 0.12));
  }
}

export function buildScore() {
  const events = [];

  // Opening: pickup + solo motif start
  events.push(perc(0.0, "type", 0.12));
  events.push(perc(0.18, "type", 0.1));
  events.push(perc(0.36, "type", 0.1));
  events.push(perc(0.54, "type", 0.1));
  events.push(perc(0.72, "type", 0.1));
  events.push(note(1.0, 0.45, 72, "piano", 0.22));
  events.push(note(1.5, 0.45, 76, "piano", 0.2));
  events.push(note(2.0, 0.45, 79, "piano", 0.22));
  events.push(note(2.5, 0.45, 76, "piano", 0.2));
  events.push(perc(2.2, "whoosh", 0.16));
  events.push(note(3.0, 0.9, 81, "piano", 0.26));
  events.push(note(3.0, 0.9, 64, "piano", 0.16));
  events.push(perc(3.0, "bell", 0.18));
  events.push(note(4.0, 0.45, 79, "piano", 0.2));
  events.push(note(4.5, 0.45, 76, "piano", 0.18));
  addPedalPerc(events, 3.0, 2.0);

  for (let w = 0; w < WORLD_COUNT; w += 1) {
    const t0 = worldStart(w);
    addPedalPerc(events, t0, WORLD);
    events.push(perc(t0, "stamp", 0.22));
    scoreWorld(events, w, t0);
    events.push(perc(t0 + 2.0, "accent", 0.28));
    events.push(perc(t0 + 4.0, "stamp", 0.2));
  }

  const end = OPENING + WORLD_COUNT * WORLD;
  const tutti = ["piano", "strings", "brass", "flute", "chip", "organ"];
  tutti.forEach((inst, i) => addMotif(events, end, inst, 0.1 + (i === 0 ? 0.08 : 0), i === 2 ? -12 : 0));
  addMotif(events, end + 6, "strings", 0.16);
  addMotif(events, end + 6, "piano", 0.14);
  events.push(note(end + 8.0, 1.8, 72, "choir", 0.18));
  events.push(note(end + 8.0, 1.8, 76, "choir", 0.14));
  events.push(note(end + 8.0, 1.8, 79, "choir", 0.12));
  for (let i = 0; i < 22; i += 1) events.push(perc(end + 10.6 + i * 0.03, "bell", 0.16));
  events.push(perc(end + 11.5, "bell", 0.4));
  addPedalPerc(events, end, 10.4);

  events.sort((a, b) => a.t - b.t);
  return events.filter((e) => e.t < DURATION + 0.01);
}

function scoreWorld(events, w, t0) {
  const m = MOTIF;
  const addMel = (inst, vel, tr = 0) => {
    m.forEach((n, i) => events.push(note(t0 + i * BEAT, BEAT * 0.8, n + tr, inst, vel)));
  };

  if (w === 0) {
    addMel("brass", 0.16);
    addBassWalk(events, t0, 3, "bass", 36, 0.2);
    for (let i = 0; i < 24; i += 1) {
      events.push(perc(t0 + i * (BEAT / 2), i % 2 ? "hat" : "kick", 0.16));
      if (i % 4 === 2) events.push(perc(t0 + i * (BEAT / 2), "snare", 0.2));
    }
    events.push(note(t0 + 2.0, 0.3, 84, "brass", 0.28));
    events.push(perc(t0 + 3.4, "stamp", 0.4));
  } else if (w === 1) {
    addMel("strings", 0.12);
    addMel("choir", 0.08, -12);
    for (let i = 0; i < 12; i += 1) events.push(note(t0 + i * BEAT, 0.2, 88 + (i % 3) * 2, "glock", 0.1));
    for (let i = 0; i < 24; i += 1) events.push(perc(t0 + i * (BEAT / 2), "train", 0.12));
    events.push(perc(t0 + 3.1, "punch", 0.3));
  } else if (w === 2) {
    addMel("strings", 0.12);
    addMel("flute", 0.12, 12);
    events.push(note(t0, 2, 55, "horn", 0.12));
    events.push(note(t0 + 2, 2, 57, "horn", 0.12));
    events.push(note(t0 + 4, 2, 60, "horn", 0.14));
    events.push(perc(t0 + 3.2, "whoosh", 0.22));
  } else if (w === 3) {
    addMel("piano", 0.14);
    addMel("synth", 0.1, 12);
    for (let i = 0; i < 12; i += 1) {
      events.push(perc(t0 + i * BEAT, "kick", 0.16));
      events.push(perc(t0 + i * BEAT + 0.25, "hat", 0.1));
    }
    events.push(perc(t0 + 2.0, "bell", 0.2));
    events.push(perc(t0 + 3.3, "stamp", 0.24));
  } else if (w === 4) {
    addMel("piano", 0.16);
    addMel("strings", 0.08, -12);
    events.push(note(t0 + 2.4, 1.4, 76, "piano", 0.12));
    events.push(perc(t0 + 3.6, "stamp", 0.18));
  } else if (w === 5) {
    addMel("toy", 0.16);
    addMel("uke", 0.1, -12);
    for (let i = 0; i < 12; i += 1) events.push(note(t0 + i * BEAT, 0.3, MOTIF[i] + 12, "whistle", 0.08));
    events.push(perc(t0 + 2.6, "bite", 0.22));
  } else if (w === 6) {
    addMel("synth", 0.14);
    for (let i = 0; i < 24; i += 1) {
      events.push(perc(t0 + i * (BEAT / 2), "kick", 0.18));
      events.push(note(t0 + i * (BEAT / 2), 0.12, 48, "bass", 0.12));
    }
    for (let i = 0; i < 8; i += 1) events.push(perc(t0 + 2 + i * 0.25, "perfect", 0.12));
    events.push(perc(t0 + 4.6, "miss", 0.2));
  } else if (w === 7) {
    addMel("piano", 0.16);
    addMel("clarinet", 0.1);
    addMel("trumpet", 0.08, -12);
    for (let i = 0; i < 24; i += 1) events.push(perc(t0 + i * (BEAT / 2), i % 2 ? "wood" : "spring", 0.12));
    events.push(perc(t0 + 3.5, "boing", 0.24));
  } else if (w === 8) {
    addMel("piano", 0.14);
    addMel("strings", 0.12);
    addMel("guitar", 0.1, -12);
    events.push(note(t0 + 2.0, 2.0, 67, "strings", 0.16));
    events.push(perc(t0 + 3.4, "whoosh", 0.2));
  } else if (w === 9) {
    events.push(perc(t0, "vinyl", 0.12, { dur: 6 }));
    addMel("piano", 0.13);
    addMel("accordion", 0.1, -12);
    events.push(perc(t0 + 3.2, "stamp", 0.22));
  } else if (w === 10) {
    addMel("synth", 0.1, -12);
    for (let i = 0; i < 24; i += 1) {
      events.push(perc(t0 + i * (BEAT / 2), i % 3 === 0 ? "metal" : "hat", 0.14));
      events.push(note(t0 + i * (BEAT / 2), 0.18, 36, "bass", 0.12));
    }
    events.push(perc(t0 + 2.2, "scan", 0.2));
    events.push(perc(t0 + 3.6, "stamp", 0.2));
  } else if (w === 11) {
    addMel("xylo", 0.14);
    addMel("glock", 0.08, 12);
    for (let i = 0; i < 24; i += 1) events.push(perc(t0 + i * (BEAT / 2), "type", 0.08));
    events.push(perc(t0 + 3.5, "stamp", 0.2));
  } else if (w === 12) {
    MOTIF_B.forEach((n, i) => {
      if (i % 2 === 0) events.push(note(t0 + i * BEAT, 0.9, n - 12, "guqin", 0.16));
    });
    events.push(note(t0 + 1.0, 1.6, 79, "dizi", 0.1));
    events.push(note(t0 + 3.5, 1.4, 76, "dizi", 0.1));
    events.push(perc(t0 + 3.3, "stamp", 0.18));
  } else if (w === 13) {
    addMel("shamisen", 0.14);
    events.push(note(t0, 2.4, 67, "shaku", 0.1));
    events.push(note(t0 + 2.5, 2.2, 64, "shaku", 0.1));
    for (let i = 0; i < 6; i += 1) events.push(perc(t0 + i * 1.0, "taiko", 0.16));
    events.push(perc(t0 + 3.2, "whoosh", 0.18));
  } else if (w === 14) {
    addMel("xylo", 0.12);
    addMel("harp", 0.1);
    for (let i = 0; i < 10; i += 1) events.push(note(t0 + 0.2 + i * 0.55, 0.4, 84 + (i % 5), "chime", 0.08));
    events.push(perc(t0 + 3.0, "whoosh", 0.16));
  } else if (w === 15) {
    for (let i = 0; i < 24; i += 1) {
      const arp = [72, 76, 79, 83][i % 4];
      events.push(note(t0 + i * (BEAT / 2), 0.28, arp, "piano", 0.1));
      events.push(note(t0 + i * (BEAT / 2), 0.3, arp - 12, "harp", 0.07));
    }
    addMel("strings", 0.08, -12);
    events.push(perc(t0 + 3.4, "stamp", 0.16));
  } else if (w === 16) {
    addMel("surf", 0.14);
    addMel("organ", 0.1, -12);
    for (let i = 0; i < 12; i += 1) events.push(perc(t0 + i * BEAT, "clap", 0.14));
    events.push(perc(t0 + 2.8, "ding", 0.28));
  } else if (w === 17) {
    addMel("synth", 0.1);
    for (let i = 0; i < 24; i += 1) {
      events.push(perc(t0 + i * (BEAT / 2), i % 4 === 0 ? "kick" : "hat", 0.16));
      events.push(note(t0 + i * (BEAT / 2), 0.2, 33, "bass", 0.16));
    }
    events.push(perc(t0 + 2.5, "scratch", 0.22));
    events.push(perc(t0 + 4.4, "spray", 0.16));
  } else if (w === 18) {
    MOTIF.forEach((n, i) => {
      events.push(note(t0 + i * BEAT, 0.18, n, "square", 0.12));
      events.push(note(t0 + i * BEAT, 0.18, n - 12, "square2", 0.08));
      events.push(note(t0 + i * BEAT, 0.4, n - 24, "triangle", 0.12));
    });
    for (let i = 0; i < 24; i += 1) events.push(perc(t0 + i * (BEAT / 2), "noise", 0.08));
    events.push(perc(t0 + 3.5, "oneup", 0.24));
  } else if (w === 19) {
    addMel("synth", 0.1, -12);
    events.push(perc(t0, "rain", 0.1, { dur: 6 }));
    for (let i = 0; i < 24; i += 1) {
      events.push(note(t0 + i * (BEAT / 2), 0.22, 29, "bass", 0.18));
      events.push(perc(t0 + i * (BEAT / 2), i % 2 ? "hat" : "kick", 0.14));
    }
    events.push(perc(t0 + 2.4, "scan", 0.2));
    events.push(perc(t0 + 3.8, "ok", 0.18));
  } else if (w === 20) {
    // mall jazz, then slowed tape: pitch and speed down, still on grid
    const jazz = [72, 76, 79, 83, 81, 79, 76, 74];
    jazz.forEach((n, i) => {
      events.push(note(t0 + i * BEAT * 0.5, 0.28, n, "epiano", 0.12));
      events.push(note(t0 + i * BEAT * 0.5, 0.4, n - 24, "fretless", 0.1));
    });
    events.push(note(t0 + 0.5, 1.4, 76, "sax", 0.1));
    MOTIF.forEach((n, i) => {
      events.push(note(t0 + 2 + i * BEAT, 0.7, n - 5, "epiano", 0.1, { wow: 1 }));
    });
    events.push(perc(t0 + 3.2, "skip", 0.2));
    events.push(perc(t0 + 3.45, "skip", 0.18));
    events.push(perc(t0 + 3.7, "skip", 0.18));
    events.push(perc(t0 + 5.0, "tapeup", 0.16));
  } else if (w === 21) {
    MOTIF.forEach((n, i) => {
      const slice = (i % 3) * 0.04;
      events.push(note(t0 + i * BEAT + slice, 0.12, n, "chip", 0.12));
      events.push(note(t0 + i * BEAT + 0.12, 0.08, n + 7, "chip", 0.08));
      events.push(perc(t0 + i * BEAT, "crush", 0.1));
    });
    events.push(perc(t0 + 2.2, "error", 0.24));
    events.push(perc(t0 + 3.6, "ok", 0.18));
  }
}

function env(gain, t, a, d, s, peak, dur, r) {
  const g = gain.gain;
  g.cancelScheduledValues(t);
  g.setValueAtTime(0.0001, t);
  g.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.max(0.005, a));
  g.exponentialRampToValueAtTime(Math.max(0.0002, peak * s), t + a + d);
  g.setValueAtTime(Math.max(0.0002, peak * s), t + Math.max(a + d, dur));
  g.exponentialRampToValueAtTime(0.0001, t + dur + r);
}

function oscTone(ctx, dest, t, freq, dur, type, vel, extra = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (extra.slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, extra.slide), t + dur);
  if (extra.wow) {
    const lfo = ctx.createOscillator();
    const lg = ctx.createGain();
    lfo.frequency.value = 4.2;
    lg.gain.value = extra.wow * 8;
    lfo.connect(lg);
    lg.connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.3);
  }
  const filter = ctx.createBiquadFilter();
  filter.type = extra.filter || "lowpass";
  filter.frequency.value = extra.cut || 4200;
  o.connect(filter);
  filter.connect(g);
  g.connect(dest);
  env(g, t, extra.a ?? 0.01, extra.d ?? 0.08, extra.s ?? 0.55, vel, dur, extra.r ?? 0.12);
  o.start(t);
  o.stop(t + dur + (extra.r ?? 0.12) + 0.05);
}

function noiseBurst(ctx, dest, t, dur, vel, hp = 800) {
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = hp;
  const g = ctx.createGain();
  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  env(g, t, 0.002, 0.03, 0.2, vel, dur * 0.6, dur * 0.4);
  src.start(t);
  src.stop(t + dur + 0.02);
}

function playEvent(ctx, dest, ev, when) {
  const t = Math.max(when, ctx.currentTime + 0.001);
  const f = ev.n ? midi(ev.n) : 440;
  switch (ev.inst) {
    case "piano":
      oscTone(ctx, dest, t, f, ev.dur, "triangle", ev.vel, { a: 0.005, d: 0.12, s: 0.25, r: 0.2, cut: 3200 });
      oscTone(ctx, dest, t, f * 2, ev.dur * 0.6, "sine", ev.vel * 0.25, { a: 0.004, r: 0.12 });
      break;
    case "toy":
      oscTone(ctx, dest, t, f, ev.dur, "sine", ev.vel, { a: 0.002, d: 0.08, s: 0.2, r: 0.18, cut: 5000 });
      break;
    case "epiano":
      oscTone(ctx, dest, t, f, ev.dur, "sine", ev.vel, { a: 0.01, d: 0.2, s: 0.4, r: 0.4, wow: ev.wow ? 1 : 0 });
      oscTone(ctx, dest, t, f * 2.01, ev.dur, "triangle", ev.vel * 0.2, { r: 0.3 });
      break;
    case "bass":
    case "fretless":
      oscTone(ctx, dest, t, f, ev.dur, "sawtooth", ev.vel, { a: 0.01, cut: ev.inst === "fretless" ? 700 : 500, r: 0.08 });
      break;
    case "strings":
    case "choir":
      oscTone(ctx, dest, t, f, ev.dur, "sawtooth", ev.vel * 0.7, { a: 0.12, d: 0.2, s: 0.8, r: 0.3, cut: 1800 });
      oscTone(ctx, dest, t, f * 1.005, ev.dur, "sawtooth", ev.vel * 0.4, { a: 0.14, cut: 1600, r: 0.3 });
      break;
    case "brass":
    case "horn":
    case "trumpet":
      oscTone(ctx, dest, t, f, ev.dur, "sawtooth", ev.vel, { a: 0.03, d: 0.08, s: 0.7, r: 0.1, cut: 2400 });
      break;
    case "flute":
    case "dizi":
    case "whistle":
    case "shaku":
      oscTone(ctx, dest, t, f, ev.dur, "sine", ev.vel, { a: 0.06, d: 0.1, s: 0.8, r: 0.16, wow: 0.4, cut: 5000 });
      break;
    case "clarinet":
      oscTone(ctx, dest, t, f, ev.dur, "square", ev.vel * 0.5, { a: 0.03, cut: 1400, r: 0.1 });
      break;
    case "synth":
    case "chip":
    case "square":
      oscTone(ctx, dest, t, f, ev.dur, "square", ev.vel, { a: 0.005, cut: 2800, r: 0.05 });
      break;
    case "square2":
      oscTone(ctx, dest, t, f, ev.dur, "square", ev.vel, { a: 0.005, cut: 1800 });
      break;
    case "triangle":
      oscTone(ctx, dest, t, f, ev.dur, "triangle", ev.vel, { a: 0.005, cut: 2000 });
      break;
    case "glock":
    case "chime":
    case "xylo":
      oscTone(ctx, dest, t, f, ev.dur, "sine", ev.vel, { a: 0.002, d: 0.15, s: 0.15, r: 0.35, cut: 8000 });
      oscTone(ctx, dest, t, f * 3.01, ev.dur * 0.4, "sine", ev.vel * 0.2, { r: 0.2 });
      break;
    case "guitar":
    case "surf":
    case "uke":
    case "harp":
    case "shamisen":
    case "guqin":
      oscTone(ctx, dest, t, f, ev.dur, "triangle", ev.vel, { a: 0.003, d: 0.18, s: 0.2, r: 0.25, cut: 2600 });
      break;
    case "organ":
    case "accordion":
      oscTone(ctx, dest, t, f, ev.dur, "square", ev.vel * 0.45, { a: 0.04, s: 0.8, r: 0.12, cut: 1600 });
      oscTone(ctx, dest, t, f * 2, ev.dur, "sine", ev.vel * 0.2, { a: 0.04, r: 0.12 });
      break;
    case "sax":
      oscTone(ctx, dest, t, f, ev.dur, "sawtooth", ev.vel, { a: 0.05, cut: 1500, wow: 0.5, r: 0.2 });
      break;
    case "kick":
      oscTone(ctx, dest, t, 140, 0.16, "sine", ev.vel, { slide: 42, a: 0.002, d: 0.08, s: 0.2, r: 0.08 });
      break;
    case "snare":
    case "clap":
      noiseBurst(ctx, dest, t, 0.14, ev.vel, 1200);
      break;
    case "hat":
    case "noise":
    case "type":
    case "wood":
      noiseBurst(ctx, dest, t, ev.dur, ev.vel, ev.inst === "wood" ? 2000 : 4000);
      break;
    case "bell":
    case "ding":
    case "perfect":
      oscTone(ctx, dest, t, 1320, 0.25, "sine", ev.vel, { a: 0.001, d: 0.1, s: 0.2, r: 0.3 });
      oscTone(ctx, dest, t, 1980, 0.18, "sine", ev.vel * 0.4, { r: 0.2 });
      break;
    case "chain":
      noiseBurst(ctx, dest, t, 0.05, ev.vel, 2500);
      break;
    case "stamp":
    case "punch":
    case "accent":
    case "taiko":
    case "metal":
      oscTone(ctx, dest, t, ev.inst === "taiko" ? 90 : 180, 0.18, "sine", ev.vel, { slide: 50, r: 0.1 });
      noiseBurst(ctx, dest, t, 0.1, ev.vel * 0.6, 600);
      break;
    case "whoosh":
    case "spray":
    case "scan":
    case "scratch":
    case "tapeup":
      noiseBurst(ctx, dest, t, 0.28, ev.vel, 400);
      break;
    case "train":
      noiseBurst(ctx, dest, t, 0.08, ev.vel, 300);
      oscTone(ctx, dest, t, 70, 0.08, "square", ev.vel * 0.4, { cut: 200 });
      break;
    case "vinyl":
    case "rain":
      noiseBurst(ctx, dest, t, ev.dur, ev.vel * 0.35, ev.inst === "rain" ? 1500 : 800);
      break;
    case "spring":
    case "boing":
      oscTone(ctx, dest, t, 420, 0.22, "sine", ev.vel, { slide: 180, r: 0.1 });
      break;
    case "bite":
    case "miss":
    case "error":
    case "crush":
    case "skip":
      oscTone(ctx, dest, t, 220, 0.12, "square", ev.vel, { slide: 80, cut: 900 });
      break;
    case "oneup":
    case "ok":
      oscTone(ctx, dest, t, 660, 0.12, "square", ev.vel, { r: 0.05 });
      oscTone(ctx, dest, t + 0.1, 880, 0.16, "square", ev.vel, { r: 0.08 });
      break;
    default:
      oscTone(ctx, dest, t, f, ev.dur, "sine", ev.vel);
  }
}

export class ScorePlayer {
  constructor() {
    this.events = buildScore();
    this.ctx = null;
    this.master = null;
    this.playing = false;
    this.originFilm = 0;
    this.originCtx = 0;
    this.cursor = 0;
    this.muted = false;
  }

  async ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp);
      comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") await this.ctx.resume();
    return this.ctx.state === "running";
  }

  filmNow() {
    if (!this.playing || !this.ctx) return this.originFilm;
    return this.originFilm + (this.ctx.currentTime - this.originCtx);
  }

  seekCursor(filmT) {
    this.cursor = this.events.findIndex((e) => e.t >= filmT - 0.0001);
    if (this.cursor < 0) this.cursor = this.events.length;
  }

  async play(filmT) {
    const ok = await this.ensure();
    this.originFilm = filmT;
    this.originCtx = this.ctx.currentTime;
    this.playing = true;
    this.seekCursor(filmT);
    this.pump();
    return ok;
  }

  pause() {
    if (this.playing && this.ctx) this.originFilm = this.filmNow();
    this.playing = false;
  }

  stopAll() {
    this.playing = false;
    if (!this.ctx) return;
    try {
      this.master.disconnect();
    } catch {
      /* already disconnected */
    }
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.85;
    const comp = this.ctx.createDynamicsCompressor();
    this.master.connect(comp);
    comp.connect(this.ctx.destination);
  }

  pump() {
    if (!this.playing || !this.ctx) return;
    const filmT = this.filmNow();
    const horizon = filmT + 0.18;
    while (this.cursor < this.events.length && this.events[this.cursor].t < horizon) {
      const ev = this.events[this.cursor];
      if (ev.t >= filmT - 0.03) {
        const when = this.originCtx + (ev.t - this.originFilm);
        playEvent(this.ctx, this.master, ev, when);
      }
      this.cursor += 1;
    }
  }
}

function encodeWav(buffer) {
  const ch = buffer.numberOfChannels;
  const sr = buffer.sampleRate;
  const len = buffer.length;
  const bytes = 44 + len * ch * 2;
  const ab = new ArrayBuffer(bytes);
  const view = new DataView(ab);
  const writeStr = (o, s) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(o + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, bytes - 8, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, len * ch * 2, true);
  const data = [];
  for (let c = 0; c < ch; c += 1) data.push(buffer.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i += 1) {
    for (let c = 0; c < ch; c += 1) {
      const s = Math.max(-1, Math.min(1, data[c][i]));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([ab], { type: "audio/wav" });
}

function waveSample(type, phase) {
  const x = phase - Math.floor(phase);
  if (type === "square") return x < 0.5 ? 1 : -1;
  if (type === "saw") return 2 * x - 1;
  if (type === "triangle") return 1 - 4 * Math.abs(x - 0.5);
  return Math.sin(phase * Math.PI * 2);
}

function mixTone(L, R, sr, t0, freq, dur, vel, type = "sine", pan = 0) {
  const start = Math.max(0, Math.floor(t0 * sr));
  const len = Math.floor((dur + 0.18) * sr);
  const gL = 0.5 * (1 - pan);
  const gR = 0.5 * (1 + pan);
  for (let i = 0; i < len; i += 1) {
    const idx = start + i;
    if (idx >= L.length) break;
    const t = i / sr;
    const env = t < 0.008 ? t / 0.008 : Math.exp(-Math.max(0, t - dur) * 10) * Math.exp(-t * 1.6);
    const s = waveSample(type, freq * t) * env * vel;
    L[idx] += s * gL * 1.4;
    R[idx] += s * gR * 1.4;
  }
}

function mixNoise(L, R, sr, t0, dur, vel, seed) {
  const start = Math.max(0, Math.floor(t0 * sr));
  const len = Math.floor(dur * sr);
  for (let i = 0; i < len; i += 1) {
    const idx = start + i;
    if (idx >= L.length) break;
    const n = Math.sin((idx + seed) * 12.9898) * 43758.5453;
    const rnd = n - Math.floor(n);
    const env = Math.exp((-i / sr) * 8);
    const s = (rnd * 2 - 1) * env * vel * 0.5;
    L[idx] += s;
    R[idx] += s * 0.9;
  }
}

function mixEvent(L, R, sr, ev) {
  const f = ev.n ? midi(ev.n) : 440;
  const noiseKinds = new Set(["snare", "clap", "hat", "noise", "type", "wood", "chain", "whoosh", "spray", "scan", "scratch", "vinyl", "rain", "train", "crush"]);
  if (noiseKinds.has(ev.inst)) {
    mixNoise(L, R, sr, ev.t, Math.max(0.04, ev.dur), ev.vel, Math.floor(ev.t * 1000));
    return;
  }
  if (ev.inst === "kick" || ev.inst === "stamp" || ev.inst === "taiko" || ev.inst === "metal" || ev.inst === "punch" || ev.inst === "accent") {
    mixTone(L, R, sr, ev.t, ev.inst === "kick" || ev.inst === "taiko" ? 70 : 140, 0.16, ev.vel, "sine");
    mixNoise(L, R, sr, ev.t, 0.08, ev.vel * 0.4, Math.floor(ev.t * 800));
    return;
  }
  if (ev.inst === "bell" || ev.inst === "ding" || ev.inst === "perfect" || ev.inst === "oneup" || ev.inst === "ok") {
    mixTone(L, R, sr, ev.t, 1320, 0.22, ev.vel, "sine", 0.1);
    mixTone(L, R, sr, ev.t, 1980, 0.16, ev.vel * 0.4, "sine", -0.1);
    return;
  }
  const type = ["brass", "horn", "trumpet", "strings", "choir", "bass", "sax"].includes(ev.inst)
    ? "saw"
    : ["synth", "chip", "square", "square2", "clarinet", "organ"].includes(ev.inst)
      ? "square"
      : ["piano", "epiano", "guitar", "harp"].includes(ev.inst)
        ? "triangle"
        : "sine";
  mixTone(L, R, sr, ev.t, f, ev.dur, ev.vel, type, ((ev.n || 60) % 5) * 0.08 - 0.16);
}

function encodeWavPCM(L, R, sr) {
  const ch = 2;
  const len = L.length;
  const bytes = 44 + len * ch * 2;
  const ab = new ArrayBuffer(bytes);
  const view = new DataView(ab);
  const writeStr = (o, s) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(o + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, bytes - 8, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, len * ch * 2, true);
  let o = 44;
  for (let i = 0; i < len; i += 1) {
    const sl = Math.max(-1, Math.min(1, L[i]));
    const srS = Math.max(-1, Math.min(1, R[i]));
    view.setInt16(o, sl < 0 ? sl * 0x8000 : sl * 0x7fff, true);
    view.setInt16(o + 2, srS < 0 ? srS * 0x8000 : srS * 0x7fff, true);
    o += 4;
  }
  return new Blob([ab], { type: "audio/wav" });
}

export async function renderScoreWav() {
  const sr = 44100;
  const n = Math.ceil(DURATION * sr);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (const ev of buildScore()) mixEvent(L, R, sr, ev);
  for (let i = 0; i < n; i += 1) {
    L[i] = Math.tanh(L[i] * 0.85);
    R[i] = Math.tanh(R[i] * 0.85);
  }
  return encodeWavPCM(L, R, sr);
}
