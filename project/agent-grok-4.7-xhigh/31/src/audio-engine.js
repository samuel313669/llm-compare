/**
 * Vinyl turntable Web Audio engine (native Web Audio API, no libraries, no audio files).
 *
 *   import { createAudioEngine } from "./src/audio-engine.js";
 *   const audio = createAudioEngine();
 *
 * Public API:
 *   ensureStarted()            Resume/create AudioContext after a user gesture.
 *   playBuiltin(trackIndex)    Play generated Lo-Fi track 0 or 1 (resumes if paused on the same track).
 *   playLocal(arrayBuffer)     Decode mp3/wav ArrayBuffer and play it on the music bus.
 *   pause() / stop()           Pause keeps position; stop rewinds to 0.
 *   setVolume(v)               Master gain 0..1. Music and crackle both pass through master.
 *   setRpm(rpm)                33.333 or 45. playbackRate = rpm / (100/3), applied immediately.
 *   setCrackleEnabled(bool)    Independent stylus crackle on/off.
 *   setCrackleVolume(v)        Crackle's own gain 0..1, then routed through master.
 *   setTrack(index)            Select builtin track; restarts if that builtin is currently playing.
 *   getProgress()              0..1 playhead (advances faster at 45 RPM).
 *   getDuration()              Builtin form length, or decoded local buffer duration, in seconds.
 *   getDebug()                 { contextState, musicGain, crackleEnabled, crackleGain,
 *                                scheduledNotes, playbackRate, masterGain, source }
 *   listTracks()               [{ id, name, source: "builtin" }, ...]
 *   setOnEnded(fn)             Fired when a builtin form or local buffer reaches its end.
 *   dispose()                  Stop sources, close the context, release timers.
 *
 * Routing: voices/local buffer -> musicGain -> masterGain -> destination
 *          crackle loop        -> crackleGain -> masterGain -> destination
 * Crackle volume is independent of the music bus; both are scaled by master volume.
 *
 * Builtin tracks use a fixed ~36s form and STOP at the end (they do not loop) so the
 * tonearm can return and onEnded can fire. Progress is playhead/duration and wraps
 * only if a future caller enables looping; this engine prefers stopping at the end.
 *
 * RPM: rate = rpm / (100/3). At 45 RPM rate ≈ 1.35, so generated oscillator
 * frequencies, scheduler tempo, local bufferSource.playbackRate, and crackle
 * playbackRate all run faster and higher.
 */

const RPM_33 = 100 / 3;
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD = 0.12;
const MUSIC_BUS_LEVEL = 0.88;
const DEFAULT_MASTER = 0.78;
const DEFAULT_CRACKLE = 0.45;

function clamp01(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function swungBeat(beat, swing) {
  if (!swing) return beat;
  const eighth = beat * 2;
  const nearest = Math.round(eighth);
  if (Math.abs(eighth - nearest) > 1e-6) return beat;
  if (nearest % 2 === 1) return beat + swing;
  return beat;
}

function beatsToSec(beat, bpm, swing) {
  return swungBeat(beat, swing) * (60 / bpm);
}

/**
 * Track A — Amber Hour
 * F major, 74 BPM, light swing. Closed Rhodes voicings, warm bass, brushed kit.
 * Form: 11 bars ≈ 35.7s plus a short release tail.
 */
function buildAmberHour() {
  const bpm = 74;
  const swing = 0.085;
  const bars = 11;
  const chords = [
    { tones: [53, 57, 60, 64, 67], bass: 41 }, // Fmaj9
    { tones: [50, 53, 57, 60, 64], bass: 38 }, // Dm9
    { tones: [55, 58, 62, 65, 69], bass: 43 }, // Gm9
    { tones: [48, 52, 58, 62, 69], bass: 36 }, // C13
    { tones: [53, 57, 60, 64, 67], bass: 41 }, // Fmaj9
    { tones: [45, 52, 55, 60, 64], bass: 33 }, // Am9
    { tones: [46, 53, 57, 60, 65], bass: 34 }, // Bbmaj9
    { tones: [48, 52, 58, 62, 67], bass: 36 }, // C9
    { tones: [53, 57, 60, 64, 69], bass: 41 }, // Fmaj9
    { tones: [50, 53, 57, 60, 65], bass: 38 }, // Dm9
    { tones: [48, 55, 58, 62, 64], bass: 36 }, // C13, last bar turnaround
  ];
  const melody = [
    [0.0, 69, 1.6, 0.13],
    [2.0, 72, 1.4, 0.12],
    [4.0, 74, 1.2, 0.13],
    [5.5, 72, 0.9, 0.11],
    [6.5, 69, 1.3, 0.12],
    [8.0, 67, 1.5, 0.12],
    [10.0, 70, 1.0, 0.12],
    [11.5, 69, 1.4, 0.11],
    [13.0, 64, 0.8, 0.1],
    [14.0, 67, 1.6, 0.12],
    [16.0, 69, 2.2, 0.13],
    [18.5, 72, 1.2, 0.12],
    [20.0, 76, 1.4, 0.13],
    [21.5, 74, 0.8, 0.11],
    [22.5, 72, 1.2, 0.12],
    [24.0, 69, 1.6, 0.12],
    [26.0, 65, 1.0, 0.11],
    [27.5, 67, 1.4, 0.12],
    [29.0, 69, 0.7, 0.1],
    [30.0, 72, 1.5, 0.13],
    [32.0, 74, 1.2, 0.12],
    [33.5, 72, 0.8, 0.11],
    [34.5, 69, 1.0, 0.12],
    [36.0, 67, 1.6, 0.12],
    [38.0, 65, 1.4, 0.11],
    [40.0, 64, 1.8, 0.12],
    [42.0, 65, 1.5, 0.11],
  ];
  return assembleTrack({
    id: "amber-hour",
    name: "Amber Hour",
    bpm,
    swing,
    bars,
    chords,
    melody,
    hatEvery: 0.5,
    kickBeats: [0, 2.5],
    snareBeats: [1, 3],
    rhodesCutoff: 1480,
    rhodesDur: 3.35,
    bassDur: 1.7,
  });
}

/**
 * Track B — Walnut Room
 * A minor, 86 BPM, nearly straight 8ths. Open 9th voicings, walking-leaning bass,
 * slightly brighter Rhodes and a more active brushed pattern.
 * Form: 13 bars ≈ 36.3s plus a short release tail.
 */
function buildWalnutRoom() {
  const bpm = 86;
  const swing = 0.028;
  const bars = 13;
  const chords = [
    { tones: [45, 52, 59, 60, 67], bass: 33 }, // Am9
    { tones: [41, 48, 52, 57, 64], bass: 29 }, // Fmaj9
    { tones: [50, 57, 60, 64, 65], bass: 38 }, // Dm9
    { tones: [40, 50, 56, 59, 62], bass: 28 }, // E7
    { tones: [45, 52, 59, 60, 64], bass: 33 }, // Am9
    { tones: [48, 55, 59, 62, 64], bass: 36 }, // Cmaj9
    { tones: [47, 53, 57, 62, 65], bass: 35 }, // Bm7b5
    { tones: [40, 50, 56, 59, 67], bass: 28 }, // E7#9
    { tones: [45, 52, 55, 60, 67], bass: 33 }, // Am9
    { tones: [41, 48, 53, 57, 64], bass: 29 }, // Fmaj7
    { tones: [43, 53, 59, 62, 64], bass: 31 }, // G13
    { tones: [48, 52, 55, 59, 62], bass: 36 }, // Cmaj7
    { tones: [40, 47, 52, 56, 62], bass: 28 }, // E7, last bar
  ];
  const melody = [
    [0.0, 76, 1.1, 0.12],
    [1.5, 72, 0.9, 0.11],
    [2.5, 71, 1.2, 0.12],
    [4.0, 69, 1.4, 0.12],
    [6.0, 72, 0.8, 0.11],
    [7.0, 76, 1.5, 0.13],
    [8.5, 74, 1.0, 0.11],
    [10.0, 72, 1.6, 0.12],
    [12.0, 71, 0.7, 0.1],
    [13.0, 68, 1.8, 0.12],
    [15.0, 69, 1.2, 0.12],
    [16.5, 72, 1.0, 0.11],
    [18.0, 76, 1.5, 0.13],
    [20.0, 79, 1.1, 0.12],
    [21.5, 76, 0.8, 0.11],
    [22.5, 74, 1.2, 0.12],
    [24.0, 72, 1.6, 0.12],
    [26.0, 71, 1.0, 0.11],
    [27.5, 69, 1.3, 0.12],
    [29.0, 68, 0.8, 0.1],
    [30.0, 71, 1.5, 0.12],
    [32.0, 72, 1.4, 0.12],
    [34.0, 76, 1.0, 0.13],
    [35.5, 74, 1.2, 0.11],
    [37.0, 72, 1.5, 0.12],
    [39.0, 69, 1.1, 0.11],
    [40.5, 67, 1.3, 0.12],
    [42.0, 69, 1.6, 0.12],
    [44.0, 71, 1.0, 0.11],
    [45.5, 72, 1.4, 0.12],
    [47.0, 76, 1.2, 0.12],
    [48.5, 74, 1.6, 0.11],
    [50.0, 71, 1.5, 0.12],
  ];
  return assembleTrack({
    id: "walnut-room",
    name: "Walnut Room",
    bpm,
    swing,
    bars,
    chords,
    melody,
    hatEvery: 0.5,
    kickBeats: [0, 1.5, 2.5],
    snareBeats: [1, 3],
    rhodesCutoff: 1760,
    rhodesDur: 2.85,
    bassDur: 1.35,
  });
}

function assembleTrack(spec) {
  const events = [];
  const spb = 60 / spec.bpm;
  for (let bar = 0; bar < spec.bars; bar++) {
    const chord = spec.chords[bar % spec.chords.length];
    const barBeat = bar * 4;
    events.push({
      beat: barBeat,
      kind: "rhodes",
      notes: chord.tones,
      dur: spec.rhodesDur * spb,
      vel: 0.118,
      cutoff: spec.rhodesCutoff,
    });
    events.push({
      beat: barBeat + 2,
      kind: "rhodes",
      notes: chord.tones.slice(1),
      dur: spec.rhodesDur * 0.72 * spb,
      vel: 0.074,
      cutoff: spec.rhodesCutoff * 0.92,
    });
    events.push({
      beat: barBeat,
      kind: "bass",
      notes: [chord.bass],
      dur: spec.bassDur * spb,
      vel: 0.2,
    });
    events.push({
      beat: barBeat + 2,
      kind: "bass",
      notes: [chord.bass + (bar % 2 === 0 ? 7 : 5)],
      dur: spec.bassDur * 0.7 * spb,
      vel: 0.14,
    });
    for (const kb of spec.kickBeats) {
      events.push({ beat: barBeat + kb, kind: "kick", vel: kb === 0 ? 0.15 : 0.09 });
    }
    for (const sb of spec.snareBeats) {
      events.push({ beat: barBeat + sb, kind: "snare", vel: 0.08 });
    }
    for (let h = 0; h < 4; h += spec.hatEvery) {
      events.push({
        beat: barBeat + h,
        kind: "hat",
        vel: h % 1 === 0 ? 0.042 : 0.026,
      });
    }
  }
  for (const [beat, midi, durBeats, vel] of spec.melody) {
    if (beat >= spec.bars * 4) continue;
    events.push({
      beat,
      kind: "melody",
      notes: [midi],
      dur: durBeats * spb,
      vel,
      cutoff: spec.rhodesCutoff + 420,
    });
  }
  events.sort((a, b) => a.beat - b.beat || kindOrder(a.kind) - kindOrder(b.kind));
  const formSec = spec.bars * 4 * spb;
  const duration = formSec + 0.7;
  return {
    id: spec.id,
    name: spec.name,
    source: "builtin",
    bpm: spec.bpm,
    swing: spec.swing,
    duration,
    events: events.map((ev) => ({
      ...ev,
      time: beatsToSec(ev.beat, spec.bpm, spec.swing),
    })),
  };
}

function kindOrder(kind) {
  return { kick: 0, bass: 1, rhodes: 2, snare: 3, hat: 4, melody: 5 }[kind] ?? 9;
}

const BUILTIN_TRACKS = [buildAmberHour(), buildWalnutRoom()];

function createNoiseBuffer(ctx, seconds, color) {
  const sr = ctx.sampleRate;
  const len = Math.max(1, Math.floor(seconds * sr));
  const buf = ctx.createBuffer(1, len, sr);
  const data = buf.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let brown = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    if (color === "brown") {
      brown = (brown + 0.02 * white) / 1.02;
      data[i] = brown * 3.4;
    } else if (color === "pink") {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
    } else {
      data[i] = white;
    }
  }
  return buf;
}

function createCrackleBuffer(ctx) {
  const seconds = 7.5;
  const sr = ctx.sampleRate;
  const len = Math.floor(seconds * sr);
  const buf = ctx.createBuffer(2, len, sr);
  const rand = mulberry32(0xc0ffee);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let brown = 0;
    let pink0 = 0;
    let pink1 = 0;
    let pink2 = 0;
    for (let i = 0; i < len; i++) {
      const white = rand() * 2 - 1;
      brown = (brown + 0.018 * white) / 1.018;
      pink0 = 0.99765 * pink0 + white * 0.099046;
      pink1 = 0.963 * pink1 + white * 0.2965164;
      pink2 = 0.57 * pink2 + white * 1.0526913;
      const pink = (pink0 + pink1 + pink2 + white * 0.1848) * 0.08;
      data[i] = brown * 1.15 + pink * 0.32 + white * 0.008;
    }
    // Poisson pops / clicks, typical of a dusty groove.
    const lambda = ch === 0 ? 16 : 14;
    let t = 0.04 + rand() * 0.08;
    while (t < seconds - 0.02) {
      t += -Math.log(1 - Math.max(1e-6, rand())) / lambda;
      const idx = Math.floor(t * sr);
      if (idx >= len - 4) break;
      const loud = rand() < 0.09;
      const amp = (loud ? 0.28 : 0.09) + rand() * (loud ? 0.22 : 0.12);
      const width = loud ? 10 + Math.floor(rand() * 28) : 2 + Math.floor(rand() * 10);
      const sign = rand() < 0.5 ? -1 : 1;
      for (let k = 0; k < width && idx + k < len; k++) {
        const env = Math.exp(-k / Math.max(1.2, width * 0.28));
        data[idx + k] += sign * amp * env * (0.65 + rand() * 0.35);
      }
    }
    // Occasional short surface scratches.
    for (let s = 0; s < 7; s++) {
      const start = Math.floor(rand() * (len - sr * 0.08));
      const width = Math.floor((0.012 + rand() * 0.04) * sr);
      const amp = 0.028 + rand() * 0.04;
      for (let k = 0; k < width && start + k < len; k++) {
        const env = Math.sin((Math.PI * k) / width);
        data[start + k] += (rand() * 2 - 1) * amp * env;
      }
    }
    // Crossfade the loop point so the bed does not click every cycle.
    const fade = Math.floor(0.03 * sr);
    for (let i = 0; i < fade; i++) {
      const g = i / fade;
      data[i] = data[i] * g + data[len - fade + i] * (1 - g);
    }
  }
  return buf;
}

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let crackleGain = null;
  let musicFilter = null;
  let delay = null;
  let delayGain = null;
  let delayFilter = null;

  let crackleBuffer = null;
  let hatBuffer = null;
  let snareBuffer = null;
  let crackleSource = null;
  let localSource = null;
  let localBuffer = null;

  let masterVolume = DEFAULT_MASTER;
  let crackleVolume = DEFAULT_CRACKLE;
  let crackleEnabled = true;
  let rpm = RPM_33;
  let playbackRate = 1;
  let trackIndex = 0;
  let sourceKind = null; // 'builtin' | 'local' | null
  let playing = false;
  let paused = false;
  let scheduledNotes = 0;
  let onEnded = null;

  let schedulerId = 0;
  let nextEventIndex = 0;
  let musicalOrigin = 0; // musical seconds already elapsed
  let clockOrigin = 0; // ctx.currentTime corresponding to musicalOrigin
  let localOffset = 0;
  let localClockOrigin = 0;
  let playToken = 0;
  let ignoreLocalEnded = false;
  let lastLocalArrayBuffer = null;
  const liveVoices = [];

  function rateFromRpm(value) {
    const n = Number(value);
    const safe = Number.isFinite(n) && n > 0 ? n : RPM_33;
    return safe / RPM_33;
  }

  function currentTrack() {
    return BUILTIN_TRACKS[trackIndex] || BUILTIN_TRACKS[0];
  }

  function musicalNow() {
    if (!ctx) return musicalOrigin;
    if (!playing || sourceKind !== "builtin") return musicalOrigin;
    return musicalOrigin + (ctx.currentTime - clockOrigin) * playbackRate;
  }

  function localNow() {
    if (!localBuffer) return 0;
    if (!playing || sourceKind !== "local" || !ctx) return localOffset;
    const pos = localOffset + (ctx.currentTime - localClockOrigin) * playbackRate;
    return Math.min(localBuffer.duration, Math.max(0, pos));
  }

  function ensureGraph() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();

    masterGain = ctx.createGain();
    masterGain.gain.value = masterVolume;

    musicGain = ctx.createGain();
    musicGain.gain.value = 0;

    crackleGain = ctx.createGain();
    crackleGain.gain.value = crackleEnabled ? crackleVolume : 0;

    musicFilter = ctx.createBiquadFilter();
    musicFilter.type = "lowpass";
    musicFilter.frequency.value = 5400;
    musicFilter.Q.value = 0.7;

    delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.19;
    delayFilter = ctx.createBiquadFilter();
    delayFilter.type = "lowpass";
    delayFilter.frequency.value = 2200;
    delayGain = ctx.createGain();
    delayGain.gain.value = 0.11;

    musicGain.connect(musicFilter);
    musicFilter.connect(masterGain);
    musicFilter.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayGain);
    delayGain.connect(masterGain);
    crackleGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    crackleBuffer = createCrackleBuffer(ctx);
    hatBuffer = createNoiseBuffer(ctx, 0.18, "white");
    snareBuffer = createNoiseBuffer(ctx, 0.28, "pink");
  }

  async function ensureStarted() {
    ensureGraph();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    return ctx.state;
  }

  function applyMaster() {
    if (masterGain) masterGain.gain.value = masterVolume;
  }

  function applyCrackleGain() {
    if (!crackleGain) return;
    crackleGain.gain.value = crackleEnabled ? crackleVolume : 0;
  }

  function applyMusicBus(audible) {
    if (!musicGain) return;
    musicGain.gain.value = audible ? MUSIC_BUS_LEVEL : 0;
  }

  function stopCrackleSource() {
    if (!crackleSource) return;
    try {
      crackleSource.onended = null;
      crackleSource.stop();
    } catch (_) {
      /* already stopped */
    }
    try {
      crackleSource.disconnect();
    } catch (_) {
      /* ignore */
    }
    crackleSource = null;
  }

  function startCrackleSource() {
    if (!ctx || !crackleEnabled || !playing || crackleSource) return;
    crackleSource = ctx.createBufferSource();
    crackleSource.buffer = crackleBuffer;
    crackleSource.loop = true;
    crackleSource.playbackRate.value = playbackRate;
    crackleSource.connect(crackleGain);
    crackleSource.start();
  }

  function stopLocalSource() {
    if (!localSource) return;
    ignoreLocalEnded = true;
    try {
      localSource.onended = null;
      localSource.stop();
    } catch (_) {
      /* already stopped */
    }
    try {
      localSource.disconnect();
    } catch (_) {
      /* ignore */
    }
    localSource = null;
  }

  function stopLiveVoices() {
    const now = ctx ? ctx.currentTime : 0;
    for (const voice of liveVoices) {
      try {
        if (voice.amp) {
          voice.amp.gain.cancelScheduledValues(now);
          voice.amp.gain.setTargetAtTime(0.0001, now, 0.02);
        }
      } catch (_) {
        /* ignore */
      }
      for (const node of voice.nodes) {
        try {
          if (typeof node.stop === "function") node.stop(now + 0.04);
        } catch (_) {
          /* already stopped */
        }
      }
    }
    liveVoices.length = 0;
  }

  function pruneVoices() {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = liveVoices.length - 1; i >= 0; i--) {
      if (liveVoices[i].end < now - 0.05) liveVoices.splice(i, 1);
    }
  }

  function trackVoice(voice) {
    liveVoices.push(voice);
  }

  function playRhodes(notes, when, dur, vel, cutoff, bright) {
    const rate = playbackRate;
    const amp = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(Math.max(400, cutoff * Math.sqrt(rate)), when);
    filter.Q.value = bright ? 0.85 : 0.65;
    amp.connect(filter);
    filter.connect(musicGain);

    const attack = bright ? 0.012 : 0.018;
    const release = bright ? 0.22 : 0.38;
    const peak = Math.max(0.0002, vel);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(peak, when + attack);
    amp.gain.exponentialRampToValueAtTime(peak * 0.76, when + attack + 0.28);
    const holdUntil = when + Math.max(attack + 0.3, dur);
    amp.gain.setValueAtTime(peak * 0.76, holdUntil);
    amp.gain.exponentialRampToValueAtTime(0.0001, holdUntil + release);

    const nodes = [amp, filter];
    const oscs = [];
    const baseFreqs = [];
    const types = bright ? ["sine", "triangle", "sine"] : ["sine", "triangle", "sine"];
    const detune = bright ? [0, -7, 8] : [0, -6, 7];
    const mix = bright ? [0.62, 0.28, 0.18] : [0.7, 0.26, 0.16];

    for (const midi of notes) {
      const freq = midiToFreq(midi);
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = types[i];
        osc.frequency.setValueAtTime(freq * rate, when);
        osc.detune.setValueAtTime(detune[i], when);
        g.gain.value = mix[i] / Math.max(1, notes.length * 0.55);
        osc.connect(g);
        g.connect(amp);
        osc.start(when);
        osc.stop(holdUntil + release + 0.02);
        nodes.push(osc, g);
        oscs.push(osc);
        baseFreqs.push(freq);
      }
      scheduledNotes += 1;
    }

    trackVoice({
      amp,
      nodes,
      oscs,
      baseFreqs,
      buffers: [],
      end: holdUntil + release + 0.03,
    });
  }

  function playBass(midi, when, dur, vel) {
    const rate = playbackRate;
    const freq = midiToFreq(midi);
    const amp = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(380 * Math.sqrt(rate), when);
    filter.Q.value = 0.8;
    amp.connect(filter);
    filter.connect(musicGain);

    const peak = Math.max(0.0002, vel);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(peak, when + 0.02);
    amp.gain.exponentialRampToValueAtTime(peak * 0.7, when + 0.18);
    const holdUntil = when + Math.max(0.22, dur);
    amp.gain.setValueAtTime(peak * 0.7, holdUntil);
    amp.gain.exponentialRampToValueAtTime(0.0001, holdUntil + 0.16);

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc1.type = "sine";
    osc2.type = "triangle";
    osc1.frequency.setValueAtTime(freq * rate, when);
    osc2.frequency.setValueAtTime(freq * rate, when);
    osc2.detune.value = -5;
    g2.gain.value = 0.22;
    osc1.connect(amp);
    osc2.connect(g2);
    g2.connect(amp);
    osc1.start(when);
    osc2.start(when);
    osc1.stop(holdUntil + 0.2);
    osc2.stop(holdUntil + 0.2);
    scheduledNotes += 1;
    trackVoice({
      amp,
      nodes: [amp, filter, osc1, osc2, g2],
      oscs: [osc1, osc2],
      baseFreqs: [freq, freq],
      buffers: [],
      end: holdUntil + 0.22,
    });
  }

  function playNoiseHit(buffer, when, vel, opts) {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate * (opts.rateJitter || 1);
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType || "highpass";
    filter.frequency.value = opts.freq;
    filter.Q.value = opts.q || 0.7;
    const amp = ctx.createGain();
    const peak = Math.max(0.0002, vel);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(peak, when + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + opts.decay);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(musicGain);
    src.start(when);
    src.stop(when + opts.decay + 0.02);
    scheduledNotes += 1;
    trackVoice({
      amp,
      nodes: [src, filter, amp],
      oscs: [],
      baseFreqs: [],
      buffers: [src],
      end: when + opts.decay + 0.03,
    });
  }

  function playKick(when, vel) {
    const rate = playbackRate;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(92 * rate, when);
    osc.frequency.exponentialRampToValueAtTime(42 * rate, when + 0.12);
    const peak = Math.max(0.0002, vel);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(peak, when + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + 0.18);
    osc.connect(amp);
    amp.connect(musicGain);
    osc.start(when);
    osc.stop(when + 0.2);
    scheduledNotes += 1;
    trackVoice({
      amp,
      nodes: [osc, amp],
      oscs: [osc],
      baseFreqs: [92],
      buffers: [],
      kick: true,
      end: when + 0.22,
    });
  }

  function scheduleEvent(ev, when) {
    if (when < ctx.currentTime - 0.02) when = ctx.currentTime;
    if (ev.kind === "rhodes") {
      playRhodes(ev.notes, when, ev.dur / playbackRate, ev.vel, ev.cutoff, false);
    } else if (ev.kind === "melody") {
      playRhodes(ev.notes, when, ev.dur / playbackRate, ev.vel, ev.cutoff, true);
    } else if (ev.kind === "bass") {
      playBass(ev.notes[0], when, ev.dur / playbackRate, ev.vel);
    } else if (ev.kind === "hat") {
      playNoiseHit(hatBuffer, when, ev.vel, {
        filterType: "highpass",
        freq: 6200,
        decay: 0.045,
        q: 0.6,
        rateJitter: 0.96 + (ev.beat % 1) * 0.08,
      });
    } else if (ev.kind === "snare") {
      playNoiseHit(snareBuffer, when, ev.vel, {
        filterType: "bandpass",
        freq: 1800,
        decay: 0.11,
        q: 0.9,
      });
    } else if (ev.kind === "kick") {
      playKick(when, ev.vel);
    }
  }

  function schedulerTick() {
    if (!playing || sourceKind !== "builtin" || !ctx) return;
    pruneVoices();
    const track = currentTrack();
    const nowMusical = musicalNow();
    const horizon = nowMusical + SCHEDULE_AHEAD * playbackRate;
    while (nextEventIndex < track.events.length && track.events[nextEventIndex].time <= horizon) {
      const ev = track.events[nextEventIndex];
      const when = ctx.currentTime + (ev.time - nowMusical) / playbackRate;
      scheduleEvent(ev, Math.max(ctx.currentTime, when));
      nextEventIndex += 1;
    }
    if (nowMusical >= track.duration) {
      finishPlayback(true);
    }
  }

  function startScheduler() {
    stopScheduler();
    schedulerTick();
    schedulerId = setInterval(schedulerTick, LOOKAHEAD_MS);
  }

  function stopScheduler() {
    if (schedulerId) {
      clearInterval(schedulerId);
      schedulerId = 0;
    }
  }

  function rebaseBuiltinClock() {
    musicalOrigin = musicalNow();
    clockOrigin = ctx.currentTime;
  }

  function rebaseLocalClock() {
    localOffset = localNow();
    localClockOrigin = ctx.currentTime;
  }

  function applyRateToLiveNodes() {
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const voice of liveVoices) {
      if (voice.kick && voice.oscs[0]) {
        try {
          voice.oscs[0].frequency.cancelScheduledValues(now);
          voice.oscs[0].frequency.setValueAtTime(92 * playbackRate, now);
          voice.oscs[0].frequency.exponentialRampToValueAtTime(42 * playbackRate, now + 0.08);
        } catch (_) {
          /* ignore */
        }
        continue;
      }
      for (let i = 0; i < voice.oscs.length; i++) {
        try {
          voice.oscs[i].frequency.cancelScheduledValues(now);
          voice.oscs[i].frequency.setValueAtTime(voice.baseFreqs[i] * playbackRate, now);
        } catch (_) {
          /* ignore */
        }
      }
      for (const src of voice.buffers) {
        try {
          src.playbackRate.setValueAtTime(playbackRate, now);
        } catch (_) {
          try {
            src.playbackRate.value = playbackRate;
          } catch (_) {
            /* ignore */
          }
        }
      }
    }
    if (localSource) {
      try {
        localSource.playbackRate.setValueAtTime(playbackRate, now);
      } catch (_) {
        localSource.playbackRate.value = playbackRate;
      }
    }
    if (crackleSource) {
      try {
        crackleSource.playbackRate.setValueAtTime(playbackRate, now);
      } catch (_) {
        crackleSource.playbackRate.value = playbackRate;
      }
    }
  }

  function finishPlayback(fromEnd) {
    stopScheduler();
    stopLiveVoices();
    stopLocalSource();
    stopCrackleSource();
    playing = false;
    paused = false;
    if (fromEnd) {
      if (sourceKind === "builtin") musicalOrigin = currentTrack().duration;
      if (sourceKind === "local" && localBuffer) localOffset = localBuffer.duration;
    }
    applyMusicBus(false);
    if (fromEnd && typeof onEnded === "function") {
      try {
        onEnded();
      } catch (_) {
        /* listener errors should not break the engine */
      }
    }
  }

  function haltSources() {
    playToken += 1;
    stopScheduler();
    stopLiveVoices();
    stopLocalSource();
    stopCrackleSource();
  }

  function startBuiltinFrom(offsetSec) {
    const track = currentTrack();
    musicalOrigin = Math.max(0, Math.min(track.duration, offsetSec));
    clockOrigin = ctx.currentTime;
    nextEventIndex = 0;
    while (nextEventIndex < track.events.length && track.events[nextEventIndex].time < musicalOrigin - 0.001) {
      nextEventIndex += 1;
    }
    sourceKind = "builtin";
    playing = true;
    paused = false;
    applyMusicBus(true);
    startCrackleSource();
    startScheduler();
  }

  function startLocalFrom(offsetSec) {
    if (!localBuffer) return;
    stopLocalSource();
    ignoreLocalEnded = false;
    localOffset = Math.max(0, Math.min(localBuffer.duration, offsetSec));
    localClockOrigin = ctx.currentTime;
    localSource = ctx.createBufferSource();
    localSource.buffer = localBuffer;
    localSource.playbackRate.value = playbackRate;
    localSource.connect(musicGain);
    localSource.onended = () => {
      if (ignoreLocalEnded) return;
      if (!playing || sourceKind !== "local") return;
      finishPlayback(true);
    };
    const remain = Math.max(0.01, localBuffer.duration - localOffset);
    localSource.start(0, localOffset);
    sourceKind = "local";
    playing = true;
    paused = false;
    applyMusicBus(true);
    startCrackleSource();
    // Safety timeout in case onended is swallowed by some browsers after rate changes.
    const token = playToken;
    const wallMs = (remain / playbackRate) * 1000 + 80;
    setTimeout(() => {
      if (token !== playToken) return;
      if (playing && sourceKind === "local" && localNow() >= localBuffer.duration - 0.03) {
        finishPlayback(true);
      }
    }, wallMs);
  }

  async function playBuiltin(index) {
    await ensureStarted();
    const idx = Number(index);
    const valid = Number.isInteger(idx) && idx >= 0 && idx < BUILTIN_TRACKS.length;
    const nextIndex = valid ? idx : trackIndex;
    if (paused && sourceKind === "builtin" && nextIndex === trackIndex) {
      playing = true;
      paused = false;
      clockOrigin = ctx.currentTime;
      applyMusicBus(true);
      startCrackleSource();
      startScheduler();
      return;
    }
    if (valid) trackIndex = nextIndex;
    haltSources();
    musicalOrigin = 0;
    startBuiltinFrom(0);
  }

  async function playLocal(arrayBuffer) {
    await ensureStarted();
    const sameBuffer = arrayBuffer != null && arrayBuffer === lastLocalArrayBuffer;
    if (paused && sourceKind === "local" && localBuffer && (arrayBuffer == null || sameBuffer)) {
      playing = true;
      paused = false;
      startLocalFrom(localOffset);
      return;
    }
    if (!arrayBuffer) {
      throw new Error("playLocal requires an ArrayBuffer of mp3/wav data");
    }
    const token = ++playToken;
    stopScheduler();
    stopLiveVoices();
    stopLocalSource();
    stopCrackleSource();
    const copy = arrayBuffer.slice(0);
    const decoded = await ctx.decodeAudioData(copy);
    if (token !== playToken) return;
    lastLocalArrayBuffer = arrayBuffer;
    localBuffer = decoded;
    localOffset = 0;
    startLocalFrom(0);
  }

  function pause() {
    if (!playing) return;
    if (sourceKind === "builtin") rebaseBuiltinClock();
    if (sourceKind === "local") rebaseLocalClock();
    haltSources();
    playing = false;
    paused = true;
    applyMusicBus(true);
  }

  function stop() {
    haltSources();
    playing = false;
    paused = false;
    musicalOrigin = 0;
    localOffset = 0;
    nextEventIndex = 0;
    applyMusicBus(false);
  }

  function setVolume(v) {
    masterVolume = clamp01(v);
    applyMaster();
  }

  function setRpm(value) {
    const n = Number(value);
    rpm = Number.isFinite(n) && n > 0 ? n : RPM_33;
    const nextRate = rateFromRpm(rpm);
    if (playing && ctx) {
      if (sourceKind === "builtin") rebaseBuiltinClock();
      if (sourceKind === "local") rebaseLocalClock();
    }
    playbackRate = nextRate;
    applyRateToLiveNodes();
    if (playing && sourceKind === "local" && localSource) {
      // Restart the safety end timer against the new wall-clock duration.
      const token = playToken;
      const remain = Math.max(0, (localBuffer ? localBuffer.duration : 0) - localOffset);
      const wallMs = (remain / playbackRate) * 1000 + 80;
      setTimeout(() => {
        if (token !== playToken) return;
        if (playing && sourceKind === "local" && localBuffer && localNow() >= localBuffer.duration - 0.03) {
          finishPlayback(true);
        }
      }, wallMs);
    }
  }

  function setCrackleEnabled(flag) {
    crackleEnabled = !!flag;
    applyCrackleGain();
    if (!crackleEnabled) stopCrackleSource();
    else if (playing) startCrackleSource();
  }

  function setCrackleVolume(v) {
    crackleVolume = clamp01(v);
    applyCrackleGain();
  }

  function setTrack(index) {
    const idx = Number(index);
    if (!Number.isInteger(idx) || idx < 0 || idx >= BUILTIN_TRACKS.length) return;
    const changed = idx !== trackIndex;
    trackIndex = idx;
    if (changed && playing && sourceKind === "builtin") {
      haltSources();
      musicalOrigin = 0;
      startBuiltinFrom(0);
    } else if (changed && paused && sourceKind === "builtin") {
      musicalOrigin = 0;
      paused = false;
    }
  }

  function getProgress() {
    if (sourceKind === "local" && localBuffer) {
      if (localBuffer.duration <= 0) return 0;
      return Math.min(1, Math.max(0, localNow() / localBuffer.duration));
    }
    if (sourceKind === "builtin" || sourceKind == null) {
      const dur = currentTrack().duration;
      if (dur <= 0) return 0;
      const pos = sourceKind === "builtin" ? musicalNow() : musicalOrigin;
      return Math.min(1, Math.max(0, pos / dur));
    }
    return 0;
  }

  function getDuration() {
    if (sourceKind === "local" && localBuffer) return localBuffer.duration;
    return currentTrack().duration;
  }

  function getDebug() {
    return {
      contextState: ctx ? ctx.state : "closed",
      musicGain: musicGain ? musicGain.gain.value : 0,
      crackleEnabled,
      crackleGain: crackleGain ? crackleGain.gain.value : crackleEnabled ? crackleVolume : 0,
      scheduledNotes,
      playbackRate,
      masterGain: masterGain ? masterGain.gain.value : masterVolume,
      source: sourceKind,
    };
  }

  function listTracks() {
    return BUILTIN_TRACKS.map((t) => ({ id: t.id, name: t.name, source: "builtin" }));
  }

  function setOnEnded(fn) {
    onEnded = typeof fn === "function" ? fn : null;
  }

  function dispose() {
    haltSources();
    playing = false;
    paused = false;
    onEnded = null;
    if (ctx) {
      try {
        ctx.close();
      } catch (_) {
        /* ignore */
      }
    }
    ctx = null;
    masterGain = null;
    musicGain = null;
    crackleGain = null;
    localBuffer = null;
  }

  return {
    ensureStarted,
    playBuiltin,
    playLocal,
    pause,
    stop,
    setVolume,
    setRpm,
    setCrackleEnabled,
    setCrackleVolume,
    setTrack,
    getProgress,
    getDuration,
    getDebug,
    listTracks,
    setOnEnded,
    dispose,
  };
}

export default createAudioEngine;
