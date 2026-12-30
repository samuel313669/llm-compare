/**
 * ShadowCrawl RL — procedural Web Audio bus.
 * Every cue is synthesized at runtime; no samples or external assets.
 */

const SOUND_NAMES = new Set([
  "footstep",
  "slash",
  "knockback",
  "fire",
  "potion",
  "stairs",
  "pickup",
  "hurt",
  "ui",
  "ignite",
  "poison",
  "death",
  "chest",
]);

const MASTER_LEVEL = 0.72;
const SILENCE = 0.0001;

function audioContextCtor() {
  return globalThis.AudioContext || globalThis.webkitAudioContext || null;
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function disconnectLater(nodes) {
  return () => {
    for (const node of nodes) {
      try {
        node.disconnect();
      } catch {
        /* already disconnected */
      }
    }
  };
}

function makeNoiseBuffer(ctx, seconds) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.62 + white * 0.38;
    data[i] = white * 0.72 + last * 0.28;
  }
  return buffer;
}

function envGain(ctx, dest, t, attack, hold, release, peak) {
  const gain = ctx.createGain();
  const start = t;
  const peakAt = start + Math.max(0.001, attack);
  const holdEnd = peakAt + Math.max(0, hold);
  const end = holdEnd + Math.max(0.008, release);
  const level = Math.max(SILENCE, peak);
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.exponentialRampToValueAtTime(level, peakAt);
  if (hold > 0) gain.gain.setValueAtTime(level, holdEnd);
  gain.gain.exponentialRampToValueAtTime(SILENCE, end);
  gain.connect(dest);
  return { gain, end };
}

function playTone(ctx, dest, spec) {
  const t = spec.t;
  const dur = spec.dur;
  const osc = ctx.createOscillator();
  osc.type = spec.type || "sine";
  osc.frequency.setValueAtTime(Math.max(20, spec.freq), t);
  if (spec.freqEnd != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.freqEnd), t + dur);
  }
  const attack = spec.attack ?? 0.006;
  const release = spec.release ?? Math.max(0.02, dur - attack);
  const hold = Math.max(0, dur - attack - release);
  const { gain, end } = envGain(ctx, dest, t, attack, hold, release, spec.peak ?? 0.2);
  osc.connect(gain);
  osc.start(t);
  osc.stop(end + 0.02);
  osc.onended = disconnectLater([osc, gain]);
  return end;
}

function playNoise(ctx, dest, noiseBuffer, spec) {
  const t = spec.t;
  const dur = spec.dur;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  src.playbackRate.value = spec.rate ?? 1;
  const filter = ctx.createBiquadFilter();
  filter.type = spec.filter || "bandpass";
  filter.frequency.setValueAtTime(Math.max(40, spec.freq ?? 1200), t);
  if (spec.freqEnd != null) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, spec.freqEnd), t + dur);
  }
  filter.Q.value = spec.q ?? 1.1;
  const attack = spec.attack ?? 0.004;
  const release = spec.release ?? Math.max(0.012, dur - attack);
  const hold = Math.max(0, dur - attack - release);
  const { gain, end } = envGain(ctx, filter, t, attack, hold, release, spec.peak ?? 0.18);
  src.connect(filter);
  filter.connect(dest);
  src.start(t);
  src.stop(end + 0.02);
  src.onended = disconnectLater([src, filter, gain]);
  return end;
}

function crackleBursts(ctx, dest, noiseBuffer, t0, count, spread, bright) {
  for (let i = 0; i < count; i++) {
    const t = t0 + Math.random() * spread;
    const dur = rand(0.016, 0.048);
    playNoise(ctx, dest, noiseBuffer, {
      t,
      dur,
      filter: Math.random() > 0.35 ? "bandpass" : "highpass",
      freq: bright ? rand(1600, 5200) : rand(900, 3800),
      q: rand(1.6, 5.5),
      peak: rand(0.06, bright ? 0.16 : 0.13),
      attack: 0.002,
      release: dur,
      rate: rand(0.85, 1.25),
    });
  }
}

function synthFootstep(ctx, dest, noiseBuffer, t) {
  playNoise(ctx, dest, noiseBuffer, {
    t,
    dur: 0.072,
    filter: "bandpass",
    freq: rand(780, 1180),
    freqEnd: rand(420, 640),
    q: 1.35,
    peak: 0.2,
    attack: 0.003,
    release: 0.06,
    rate: rand(0.92, 1.12),
  });
  playNoise(ctx, dest, noiseBuffer, {
    t: t + 0.018,
    dur: 0.05,
    filter: "highpass",
    freq: rand(1800, 2600),
    q: 0.8,
    peak: 0.09,
    attack: 0.002,
    release: 0.042,
    rate: rand(1.05, 1.3),
  });
  playTone(ctx, dest, {
    t,
    dur: 0.055,
    type: "sine",
    freq: rand(78, 96),
    freqEnd: 48,
    peak: 0.08,
    attack: 0.003,
    release: 0.048,
  });
}

function synthSlash(ctx, dest, noiseBuffer, t) {
  playNoise(ctx, dest, noiseBuffer, {
    t,
    dur: 0.13,
    filter: "bandpass",
    freq: rand(2800, 3600),
    freqEnd: rand(700, 980),
    q: 0.9,
    peak: 0.22,
    attack: 0.004,
    release: 0.11,
    rate: rand(1.0, 1.2),
  });
  playTone(ctx, dest, {
    t,
    dur: 0.15,
    type: "sawtooth",
    freq: rand(680, 820),
    freqEnd: rand(160, 220),
    peak: 0.11,
    attack: 0.005,
    release: 0.13,
  });
  playTone(ctx, dest, {
    t: t + 0.01,
    dur: 0.09,
    type: "triangle",
    freq: 1400,
    freqEnd: 420,
    peak: 0.05,
    attack: 0.003,
    release: 0.08,
  });
}

function synthKnockback(ctx, dest, noiseBuffer, t) {
  playTone(ctx, dest, {
    t,
    dur: 0.2,
    type: "sine",
    freq: rand(128, 150),
    freqEnd: rand(34, 44),
    peak: 0.42,
    attack: 0.004,
    release: 0.18,
  });
  playTone(ctx, dest, {
    t,
    dur: 0.14,
    type: "triangle",
    freq: 86,
    freqEnd: 32,
    peak: 0.16,
    attack: 0.003,
    release: 0.12,
  });
  playNoise(ctx, dest, noiseBuffer, {
    t,
    dur: 0.09,
    filter: "lowpass",
    freq: 280,
    freqEnd: 90,
    q: 0.7,
    peak: 0.18,
    attack: 0.002,
    release: 0.08,
  });
}

function synthFire(ctx, dest, noiseBuffer, t, intense) {
  playNoise(ctx, dest, noiseBuffer, {
    t,
    dur: intense ? 0.34 : 0.26,
    filter: "bandpass",
    freq: intense ? 1400 : 1100,
    freqEnd: intense ? 700 : 620,
    q: 0.65,
    peak: intense ? 0.12 : 0.09,
    attack: 0.02,
    release: intense ? 0.22 : 0.16,
  });
  crackleBursts(ctx, dest, noiseBuffer, t, intense ? 14 : 10, intense ? 0.32 : 0.24, intense);
  playTone(ctx, dest, {
    t,
    dur: intense ? 0.28 : 0.2,
    type: "sine",
    freq: intense ? 92 : 78,
    freqEnd: 46,
    peak: intense ? 0.1 : 0.07,
    attack: 0.01,
    release: 0.18,
  });
}

function synthPotion(ctx, dest, t) {
  playTone(ctx, dest, {
    t,
    dur: 0.2,
    type: "sine",
    freq: 880,
    peak: 0.2,
    attack: 0.008,
    release: 0.17,
  });
  playTone(ctx, dest, {
    t,
    dur: 0.18,
    type: "triangle",
    freq: 1760,
    peak: 0.06,
    attack: 0.006,
    release: 0.15,
  });
  playTone(ctx, dest, {
    t: t + 0.09,
    dur: 0.26,
    type: "sine",
    freq: 1318.5,
    peak: 0.22,
    attack: 0.008,
    release: 0.22,
  });
  playTone(ctx, dest, {
    t: t + 0.09,
    dur: 0.22,
    type: "sine",
    freq: 2637,
    peak: 0.05,
    attack: 0.006,
    release: 0.18,
  });
}

function synthStairs(ctx, dest, t) {
  const notes = [659.25, 523.25, 392.0];
  for (let i = 0; i < notes.length; i++) {
    const start = t + i * 0.13;
    playTone(ctx, dest, {
      t: start,
      dur: 0.2,
      type: "triangle",
      freq: notes[i],
      peak: 0.18,
      attack: 0.01,
      release: 0.16,
    });
    playTone(ctx, dest, {
      t: start,
      dur: 0.16,
      type: "sine",
      freq: notes[i] * 2,
      peak: 0.05,
      attack: 0.008,
      release: 0.13,
    });
  }
}

function synthPickup(ctx, dest, t) {
  playTone(ctx, dest, {
    t,
    dur: 0.055,
    type: "square",
    freq: 987.77,
    peak: 0.1,
    attack: 0.003,
    release: 0.045,
  });
  playTone(ctx, dest, {
    t: t + 0.05,
    dur: 0.11,
    type: "square",
    freq: 1318.5,
    peak: 0.12,
    attack: 0.003,
    release: 0.09,
  });
  playTone(ctx, dest, {
    t: t + 0.05,
    dur: 0.1,
    type: "sine",
    freq: 2637,
    peak: 0.05,
    attack: 0.003,
    release: 0.08,
  });
}

function synthHurt(ctx, dest, noiseBuffer, t) {
  playTone(ctx, dest, {
    t,
    dur: 0.16,
    type: "sawtooth",
    freq: rand(108, 128),
    freqEnd: 52,
    peak: 0.22,
    attack: 0.003,
    release: 0.14,
  });
  playTone(ctx, dest, {
    t,
    dur: 0.12,
    type: "square",
    freq: 74,
    freqEnd: 40,
    peak: 0.12,
    attack: 0.002,
    release: 0.1,
  });
  playNoise(ctx, dest, noiseBuffer, {
    t,
    dur: 0.11,
    filter: "bandpass",
    freq: rand(320, 480),
    freqEnd: 160,
    q: 1.4,
    peak: 0.24,
    attack: 0.002,
    release: 0.09,
  });
}

function synthUi(ctx, dest, noiseBuffer, t) {
  playTone(ctx, dest, {
    t,
    dur: 0.028,
    type: "sine",
    freq: 1860,
    freqEnd: 1420,
    peak: 0.08,
    attack: 0.002,
    release: 0.022,
  });
  playNoise(ctx, dest, noiseBuffer, {
    t,
    dur: 0.022,
    filter: "highpass",
    freq: 2400,
    q: 0.7,
    peak: 0.05,
    attack: 0.001,
    release: 0.018,
  });
}

function synthPoison(ctx, dest, noiseBuffer, t) {
  playNoise(ctx, dest, noiseBuffer, {
    t,
    dur: 0.42,
    filter: "highpass",
    freq: 2100,
    freqEnd: 3400,
    q: 0.55,
    peak: 0.14,
    attack: 0.04,
    release: 0.28,
    rate: 1.15,
  });
  playNoise(ctx, dest, noiseBuffer, {
    t: t + 0.04,
    dur: 0.36,
    filter: "bandpass",
    freq: 4200,
    freqEnd: 2600,
    q: 0.8,
    peak: 0.08,
    attack: 0.05,
    release: 0.24,
    rate: 1.3,
  });
  playTone(ctx, dest, {
    t,
    dur: 0.38,
    type: "sine",
    freq: 240,
    freqEnd: 180,
    peak: 0.035,
    attack: 0.06,
    release: 0.26,
  });
}

function synthDeath(ctx, dest, noiseBuffer, t) {
  playTone(ctx, dest, {
    t,
    dur: 1.55,
    type: "sawtooth",
    freq: 164,
    freqEnd: 38,
    peak: 0.16,
    attack: 0.04,
    release: 1.2,
  });
  playTone(ctx, dest, {
    t,
    dur: 1.5,
    type: "sawtooth",
    freq: 169,
    freqEnd: 36,
    peak: 0.1,
    attack: 0.05,
    release: 1.15,
  });
  playTone(ctx, dest, {
    t,
    dur: 1.6,
    type: "sine",
    freq: 82,
    freqEnd: 28,
    peak: 0.18,
    attack: 0.06,
    release: 1.25,
  });
  playNoise(ctx, dest, noiseBuffer, {
    t,
    dur: 1.2,
    filter: "lowpass",
    freq: 420,
    freqEnd: 90,
    q: 0.6,
    peak: 0.08,
    attack: 0.08,
    release: 0.9,
  });
}

function synthChest(ctx, dest, noiseBuffer, t) {
  playTone(ctx, dest, {
    t,
    dur: 0.09,
    type: "sine",
    freq: 168,
    freqEnd: 92,
    peak: 0.22,
    attack: 0.002,
    release: 0.08,
  });
  playNoise(ctx, dest, noiseBuffer, {
    t,
    dur: 0.07,
    filter: "bandpass",
    freq: 620,
    freqEnd: 280,
    q: 1.8,
    peak: 0.16,
    attack: 0.002,
    release: 0.06,
  });
  playTone(ctx, dest, {
    t: t + 0.08,
    dur: 0.08,
    type: "triangle",
    freq: 210,
    freqEnd: 120,
    peak: 0.12,
    attack: 0.002,
    release: 0.07,
  });
  playTone(ctx, dest, {
    t: t + 0.12,
    dur: 0.38,
    type: "sine",
    freq: 987.77,
    peak: 0.16,
    attack: 0.01,
    release: 0.32,
  });
  playTone(ctx, dest, {
    t: t + 0.12,
    dur: 0.42,
    type: "sine",
    freq: 1480,
    peak: 0.08,
    attack: 0.012,
    release: 0.36,
  });
  playTone(ctx, dest, {
    t: t + 0.14,
    dur: 0.34,
    type: "triangle",
    freq: 1975.5,
    peak: 0.04,
    attack: 0.01,
    release: 0.28,
  });
}

function renderSound(ctx, dest, noiseBuffer, name) {
  const t = ctx.currentTime + 0.008;
  switch (name) {
    case "footstep":
      synthFootstep(ctx, dest, noiseBuffer, t);
      break;
    case "slash":
      synthSlash(ctx, dest, noiseBuffer, t);
      break;
    case "knockback":
      synthKnockback(ctx, dest, noiseBuffer, t);
      break;
    case "fire":
      synthFire(ctx, dest, noiseBuffer, t, false);
      break;
    case "ignite":
      synthFire(ctx, dest, noiseBuffer, t, true);
      break;
    case "potion":
      synthPotion(ctx, dest, t);
      break;
    case "stairs":
      synthStairs(ctx, dest, t);
      break;
    case "pickup":
      synthPickup(ctx, dest, t);
      break;
    case "hurt":
      synthHurt(ctx, dest, noiseBuffer, t);
      break;
    case "ui":
      synthUi(ctx, dest, noiseBuffer, t);
      break;
    case "poison":
      synthPoison(ctx, dest, noiseBuffer, t);
      break;
    case "death":
      synthDeath(ctx, dest, noiseBuffer, t);
      break;
    case "chest":
      synthChest(ctx, dest, noiseBuffer, t);
      break;
    default:
      break;
  }
}

export function createAudioBus() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;

  function applyMute() {
    if (!master || !ctx) return;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(muted ? 0 : MASTER_LEVEL, now);
  }

  function ensureGraph() {
    const Ctor = audioContextCtor();
    if (!Ctor) return false;
    if (!ctx) {
      try {
        ctx = new Ctor();
      } catch {
        ctx = null;
        return false;
      }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_LEVEL;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -16;
      compressor.knee.value = 10;
      compressor.ratio.value = 3.5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.12;
      master.connect(compressor);
      compressor.connect(ctx.destination);
      noiseBuffer = makeNoiseBuffer(ctx, 1.8);
    }
    return true;
  }

  async function unlock() {
    if (!ensureGraph() || !ctx) return false;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    applyMute();
    return ctx.state === "running";
  }

  function setMuted(value) {
    muted = Boolean(value);
    applyMute();
    return muted;
  }

  function toggleMute() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  function play(name) {
    if (muted) return;
    if (!SOUND_NAMES.has(name)) return;
    if (!ctx || !master || !noiseBuffer) return;
    if (ctx.state === "closed") return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    try {
      renderSound(ctx, master, noiseBuffer, name);
    } catch {
      /* synthesis must never break gameplay */
    }
  }

  return {
    unlock,
    setMuted,
    toggleMute,
    isMuted,
    play,
  };
}

export default createAudioBus;
