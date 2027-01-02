/* DataMotion Studio · Pure Web Audio synthesizer (BGM 120 BPM + keyframe SFX)
 * Zero external audio assets: every sound below is synthesized in real time.
 * Shared by the live player (transport sync) and the .webm export pipeline.
 */
const DMAudio = (() => {
  'use strict';

  const U = DM.u;
  const rafClamp = U.clamp;
  const BPM = 120;
  const BEAT = 60 / BPM; // 0.5s
  const STEP = BEAT / 4; // 0.125s sixteenth
  const BAR = BEAT * 4; // 2s
  const STEPS_PER_BAR = 16;

  const CHORDS = [
    { name: 'Am', bass: 55.0, pad: [110.0, 130.81, 164.81, 196.0], arp: [440.0, 523.25, 659.25, 783.99] },
    { name: 'F', bass: 43.65, pad: [87.31, 110.0, 130.81, 164.81], arp: [349.23, 440.0, 523.25, 659.25] },
    { name: 'C', bass: 65.41, pad: [130.81, 164.81, 196.0, 246.94], arp: [392.0, 523.25, 659.25, 783.99] },
    { name: 'G', bass: 49.0, pad: [98.0, 123.47, 146.83, 196.0], arp: [392.0, 493.88, 587.33, 739.99] },
  ];
  const BASS_STEPS = { 0: 1.0, 3: 0.72, 6: 0.86, 8: 1.0, 10: 0.72, 12: 0.86, 14: 0.72 };
  const ARP_PATTERN = [0, -1, 2, 1, -1, 3, -1, 2, 0, -1, 1, 3, -1, 2, -1, 1];
  const KICK_STEPS = { 0: 0.46, 4: 0.32, 8: 0.42, 12: 0.32 };

  const state = {
    volume: 0.72,
    muted: false,
    bgmEnabled: true,
    sfxEnabled: true,
  };

  let ctx = null;
  let master = null;
  let comp = null;
  let noise = null;
  let live = null;
  let exportSessions = [];
  let debug = { steps: 0, cues: 0, triggers: 0, exports: 0, liveStarts: 0 };
  let noiseSeed = 1;

  function effectiveGain() {
    return state.muted ? 0 : state.volume;
  }

  function modPos(x, m) {
    return ((x % m) + m) % m;
  }

  /* ------------------------- Context & noise buffer ------------------------ */

  function makeNoiseBuffer(c) {
    const len = Math.floor(c.sampleRate * 2);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    let s = 0x9e3779b9;
    for (let i = 0; i < len; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      d[i] = (s / 4294967296) * 2 - 1;
    }
    return buf;
  }

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        try {
          const p = ctx.resume();
          if (p && p.catch) p.catch(() => {});
        } catch (e) {
          /* resume is best-effort */
        }
      }
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
    } catch (e1) {
      try {
        ctx = new AC();
      } catch (e2) {
        ctx = null;
        return null;
      }
    }
    master = ctx.createGain();
    master.gain.value = effectiveGain();
    comp = ctx.createDynamicsCompressor();
    try {
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.005;
      comp.release.value = 0.16;
    } catch (e3) {
      /* compressor params are best-effort */
    }
    master.connect(comp);
    comp.connect(ctx.destination);
    noise = makeNoiseBuffer(ctx);
    if (ctx.state === 'suspended') {
      try {
        const p = ctx.resume();
        if (p && p.catch) p.catch(() => {});
      } catch (e4) {
        /* resume is best-effort */
      }
    }
    return ctx;
  }

  function resume() {
    const c = ensureContext();
    if (!c) return Promise.resolve(false);
    if (c.state === 'running') return Promise.resolve(true);
    try {
      return Promise.resolve(c.resume()).then(() => true).catch(() => false);
    } catch (e) {
      return Promise.resolve(false);
    }
  }

  function configure(opts) {
    if (!opts) return getState();
    if ('volume' in opts && isFinite(Number(opts.volume))) state.volume = rafClamp(Number(opts.volume), 0, 1);
    if ('muted' in opts) state.muted = !!opts.muted;
    if ('bgmEnabled' in opts) state.bgmEnabled = !!opts.bgmEnabled;
    if ('sfxEnabled' in opts) state.sfxEnabled = !!opts.sfxEnabled;
    if (master && ctx) {
      const t = ctx.currentTime;
      try {
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(effectiveGain(), t, 0.025);
      } catch (e) {
        master.gain.value = effectiveGain();
      }
    }
    if (live && live.active && ctx) {
      const t = ctx.currentTime;
      try {
        if (live.bgmGain) live.bgmGain.gain.setTargetAtTime(state.bgmEnabled ? 0.9 : 0, t, 0.025);
        if (live.sfxGain) live.sfxGain.gain.setTargetAtTime(state.sfxEnabled ? 1.0 : 0, t, 0.025);
      } catch (e2) {
        /* live gains are best-effort */
      }
    }
    return getState();
  }

  /* ------------------------------ Session mgmt ----------------------------- */

  function newSession(kind, c) {
    return {
      kind: kind,
      ctx: c,
      active: true,
      dead: false,
      sources: [],
      nodes: [],
      timer: 0,
      outGain: null,
      stepCount: 0,
      cueCount: 0,
      cueList: [],
      cueLog: [],
      soundEvents: 0,
    };
  }

  function stopSession(sess, fade) {
    if (!sess || sess.dead) return;
    sess.dead = true;
    sess.active = false;
    if (sess.timer) {
      clearInterval(sess.timer);
      sess.timer = 0;
    }
    const c = sess.ctx;
    if (sess.outGain && c) {
      try {
        const t = c.currentTime;
        sess.outGain.gain.cancelScheduledValues(t);
        sess.outGain.gain.setValueAtTime(sess.outGain.gain.value, t);
        sess.outGain.gain.linearRampToValueAtTime(0, t + 0.035);
      } catch (e) {
        /* ramp is best-effort */
      }
    }
    const stopNow = () => {
      const srcs = sess.sources;
      sess.sources = [];
      for (let i = 0; i < srcs.length; i++) {
        try {
          srcs[i].stop();
        } catch (e1) {
          /* already stopped */
        }
        try {
          srcs[i].disconnect();
        } catch (e2) {
          /* already disconnected */
        }
      }
      const nodes = sess.nodes;
      sess.nodes = [];
      for (let i = 0; i < nodes.length; i++) {
        try {
          nodes[i].disconnect();
        } catch (e3) {
          /* already disconnected */
        }
      }
    };
    if (fade) setTimeout(stopNow, 55);
    else stopNow();
  }

  function createMix(c, sess, outGain, opts) {
    const o = opts || {};
    const input = c.createGain();
    input.gain.value = 1;
    const dry = c.createGain();
    dry.gain.value = 1;
    input.connect(dry);
    dry.connect(outGain);
    const delay = c.createDelay(1.0);
    delay.delayTime.value = o.delayTime === undefined ? 0.375 : o.delayTime;
    const fb = c.createGain();
    fb.gain.value = o.feedback === undefined ? 0.26 : o.feedback;
    const damp = c.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;
    const wet = c.createGain();
    wet.gain.value = o.wet === undefined ? 0.16 : o.wet;
    input.connect(delay);
    delay.connect(damp);
    damp.connect(fb);
    fb.connect(delay);
    damp.connect(wet);
    wet.connect(outGain);
    sess.nodes.push(input, dry, delay, fb, damp, wet);
    return input;
  }

  /* ------------------------------- Instruments ----------------------------- */

  function pushSource(sess, src) {
    sess.sources.push(src);
    return src;
  }

  function kick(c, sess, dest, t, gain) {
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(132, t);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g);
    g.connect(dest);
    pushSource(sess, o);
    o.start(t);
    o.stop(t + 0.29);
    sess.soundEvents++;
  }

  function clap(c, sess, dest, t, gain) {
    const offsets = [0, 0.026];
    for (let k = 0; k < offsets.length; k++) {
      const src = c.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1750 + k * 240;
      f.Q.value = 0.85;
      const g = c.createGain();
      const tt = t + offsets[k];
      const peak = Math.max(0.0002, gain * (k === 0 ? 1 : 0.62));
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.linearRampToValueAtTime(peak, tt + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.12);
      src.connect(f);
      f.connect(g);
      g.connect(dest);
      pushSource(sess, src);
      src.start(tt, (sess.soundEvents * 0.173 + k * 0.31) % 1.4);
      src.stop(tt + 0.15);
    }
    sess.soundEvents++;
  }

  function hat(c, sess, dest, t, gain) {
    const src = c.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7200;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    pushSource(sess, src);
    src.start(t, (sess.soundEvents * 0.217) % 1.5);
    src.stop(t + 0.07);
    sess.soundEvents++;
  }

  function bassNote(c, sess, dest, t, rootFreq, gain, dur) {
    const f1 = rootFreq * 2;
    const o1 = c.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.setValueAtTime(f1, t);
    const o2 = c.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(rootFreq, t);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(430, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + dur);
    lp.Q.value = 1.1;
    const g = c.createGain();
    const peak = Math.max(0.0002, gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.012);
    g.gain.setValueAtTime(peak, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.06);
    const g2 = c.createGain();
    g2.gain.value = 1.15;
    o1.connect(lp);
    lp.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(dest);
    pushSource(sess, o1);
    pushSource(sess, o2);
    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.1);
    o2.stop(t + dur + 0.1);
    sess.soundEvents++;
  }

  function pluck(c, sess, dest, t, freq, gain, pan) {
    const o = c.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, t);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3800, t);
    const g = c.createGain();
    const peak = Math.max(0.0002, gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.27);
    o.connect(lp);
    lp.connect(g);
    let tail = g;
    if (c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = pan || 0;
      g.connect(p);
      tail = p;
    }
    tail.connect(dest);
    pushSource(sess, o);
    o.start(t);
    o.stop(t + 0.32);
    sess.soundEvents++;
  }

  function schedulePad(c, sess, dest, t, chord) {
    const notes = chord.pad;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(640, t);
    lp.frequency.linearRampToValueAtTime(1040, t + 0.8);
    lp.frequency.linearRampToValueAtTime(540, t + BAR);
    lp.Q.value = 0.6;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.034, t + 0.32);
    g.gain.setValueAtTime(0.03, t + 1.45);
    g.gain.exponentialRampToValueAtTime(0.0001, t + BAR + 0.22);
    lp.connect(g);
    g.connect(dest);
    for (let i = 0; i < notes.length; i++) {
      for (let d = -1; d <= 1; d += 2) {
        const o = c.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(notes[i], t);
        o.detune.setValueAtTime(d * 6, t);
        const vg = c.createGain();
        vg.gain.value = 0.5;
        o.connect(vg);
        vg.connect(lp);
        pushSource(sess, o);
        o.start(t);
        o.stop(t + BAR + 0.28);
      }
    }
    sess.soundEvents++;
  }

  function scheduleStep(c, sess, dest, t, step16, chordIdx) {
    const chord = CHORDS[chordIdx % CHORDS.length];
    if (KICK_STEPS[step16]) kick(c, sess, dest, t, KICK_STEPS[step16]);
    if (step16 === 4 || step16 === 12) clap(c, sess, dest, t, 0.105);
    if (step16 % 4 === 2) hat(c, sess, dest, t, 0.068);
    else if (step16 % 4 === 3) hat(c, sess, dest, t, 0.032);
    if (BASS_STEPS[step16]) {
      bassNote(c, sess, dest, t, chord.bass, 0.118 * BASS_STEPS[step16], step16 === 0 || step16 === 8 ? 0.23 : 0.17);
    }
    const arpIdx = ARP_PATTERN[step16];
    if (arpIdx >= 0) {
      const pan = step16 % 2 === 0 ? -0.22 : 0.22;
      const freq = chord.arp[arpIdx % chord.arp.length];
      pluck(c, sess, dest, t, freq, 0.052, pan);
      if (step16 === 0 || step16 === 8) pluck(c, sess, dest, t + 0.004, freq * 2, 0.022, -pan);
    }
    if (step16 === 0) schedulePad(c, sess, dest, t, chord);
  }

  /* --------------------------------- SFX ----------------------------------- */

  function tone(c, sess, dest, t, freq, opt) {
    const o = opt || {};
    const osc = c.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (o.glideTo) {
      try {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.glideTo), t + (o.glideDur || o.dur || 0.25));
      } catch (e) {
        /* glide is best-effort */
      }
    }
    const g = c.createGain();
    const peak = Math.max(0.0002, o.gain === undefined ? 0.08 : o.gain);
    const atk = o.attack === undefined ? 0.005 : o.attack;
    const dur = o.dur || 0.3;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + atk);
    if (o.hold) g.gain.setValueAtTime(peak, t + atk + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    let tail = g;
    if (o.lowpass) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lowpass;
      g.connect(f);
      tail = f;
    }
    if (o.pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = o.pan;
      tail.connect(p);
      tail = p;
    }
    tail.connect(dest);
    pushSource(sess, osc);
    osc.start(t);
    osc.stop(t + dur + 0.06);
    sess.soundEvents++;
    return osc;
  }

  function noiseBurst(c, sess, dest, t, opt) {
    const o = opt || {};
    const src = c.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(Math.max(30, o.f0 || 800), t);
    if (o.f1) {
      try {
        f.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t + (o.sweepDur || o.dur || 0.25));
      } catch (e) {
        /* sweep is best-effort */
      }
    }
    f.Q.value = o.q === undefined ? 1.0 : o.q;
    const g = c.createGain();
    const peak = Math.max(0.0002, o.gain === undefined ? 0.09 : o.gain);
    const dur = o.dur || 0.25;
    const atk = o.attack === undefined ? 0.01 : o.attack;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + atk);
    if (o.hold) g.gain.setValueAtTime(peak, t + atk + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    pushSource(sess, src);
    const offset = (sess.soundEvents * 0.137) % 1.5;
    src.start(t, offset);
    src.stop(t + dur + 0.06);
    sess.soundEvents++;
    return src;
  }

  function scheduleCue(c, sess, dest, t, kind) {
    const k = kind || 'tick';
    if (k === 'rise') {
      noiseBurst(c, sess, dest, t, { type: 'bandpass', f0: 380, f1: 3600, q: 1.15, gain: 0.085, attack: 0.16, dur: 0.5 });
      tone(c, sess, dest, t + 0.03, 392.0, { type: 'triangle', gain: 0.045, dur: 0.32, pan: -0.15 });
      tone(c, sess, dest, t + 0.17, 587.33, { type: 'triangle', gain: 0.05, dur: 0.38, pan: 0.15 });
      tone(c, sess, dest, t + 0.3, 783.99, { type: 'sine', gain: 0.055, dur: 0.5, pan: 0.05 });
    } else if (k === 'push') {
      noiseBurst(c, sess, dest, t, { type: 'bandpass', f0: 280, f1: 2300, q: 1.3, gain: 0.105, attack: 0.075, dur: 0.3 });
      tone(c, sess, dest, t, 148, { type: 'sine', gain: 0.095, dur: 0.22, glideTo: 66, glideDur: 0.16 });
      tone(c, sess, dest, t + 0.04, 660, { type: 'sine', gain: 0.028, dur: 0.2, pan: 0.2 });
    } else if (k === 'ding') {
      const partials = [
        [880.0, 0.125, 0.82],
        [1318.5, 0.085, 0.62],
        [1760.0, 0.048, 0.44],
        [2637.0, 0.022, 0.28],
      ];
      for (let i = 0; i < partials.length; i++) {
        const p = partials[i];
        tone(c, sess, dest, t, p[0], {
          type: i === 0 ? 'sine' : 'triangle',
          gain: p[1],
          dur: p[2],
          attack: 0.004,
          pan: i % 2 === 0 ? -0.12 : 0.12,
        });
      }
      tone(c, sess, dest, t, 440.0, { type: 'sine', gain: 0.045, dur: 0.55, attack: 0.01 });
    } else if (k === 'outro') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        tone(c, sess, dest, t + i * 0.055, notes[i], {
          type: 'sine',
          gain: 0.072 - i * 0.008,
          dur: 1.15,
          attack: 0.006,
          pan: i % 2 === 0 ? -0.18 : 0.18,
        });
      }
      tone(c, sess, dest, t, 130.81, { type: 'sine', gain: 0.085, dur: 1.35, attack: 0.12, hold: 0.3 });
      tone(c, sess, dest, t + 0.18, 523.25, { type: 'triangle', gain: 0.035, dur: 1.0, attack: 0.02 });
    } else {
      /* tick — soft UI / title shimmer pluck */
      tone(c, sess, dest, t, 1046.5, { type: 'sine', gain: 0.05, dur: 0.26, attack: 0.003, pan: 0.1 });
      tone(c, sess, dest, t, 1567.98, { type: 'sine', gain: 0.028, dur: 0.2, attack: 0.003, pan: -0.1 });
    }
  }

  /* ------------------------------ Cue timeline ----------------------------- */

  function buildCues(markers, duration) {
    const dur = Math.max(0.5, Number(duration) || 18);
    const out = [];
    const add = (t, kind, tag) => {
      let tt = Number(t) || 0;
      if (tt < 0) tt = 0;
      /* cues that fall outside this duration are simply not part of the soundtrack */
      if (tt >= dur - 0.005) return;
      out.push({ t: Math.round(tt * 100) / 100, kind: kind, tag: tag });
    };
    if (!markers) return out;
    if (markers.title) {
      add(markers.title.start, 'rise', 'title');
      add(markers.title.start + Math.min(0.42, (markers.title.duration || 1.6) * 0.45), 'tick', 'title-tick');
    }
    (markers.focus || []).forEach((m, i) => {
      if (m) add(m.start, 'push', 'focus-' + (m.id || i));
    });
    (markers.milestones || []).forEach((m, i) => {
      if (m) add(Math.max(0, m.start - 0.38), 'ding', 'milestone-' + (m.id || i));
    });
    if (markers.outro) add(markers.outro.start, 'outro', 'outro');
    out.sort((a, b) => a.t - b.t || String(a.tag).localeCompare(String(b.tag)));
    return out;
  }

  /* ------------------------------ Live playback ---------------------------- */

  function startLive(opts, hard) {
    const o = opts || {};
    const c = ensureContext();
    if (!c) return false;
    const key = o.key || '';
    if (live && live.active && !hard && live.key === key) {
      const expectedShow = live.startShow + (c.currentTime - live.startCtx) * live.speed;
      if (Math.abs(expectedShow - (Number(o.time) || 0)) < 0.22) return true;
    }
    stopLive(true);
    const duration = Math.max(0.5, Number(o.duration) || 18);
    const speed = rafClamp(Number(o.speed) || 1, 0.25, 4);
    const startShow = rafClamp(Number(o.time) || 0, 0, duration);
    if (startShow >= duration - 0.01) return false;
    const sess = newSession('live', c);
    sess.key = key;
    sess.startShow = startShow;
    sess.startCtx = c.currentTime + 0.07;
    sess.speed = speed;
    sess.duration = duration;
    sess.loop = !!o.loop;
    sess.cueList = buildCues(o.markers || {}, duration);
    sess.scheduledCues = new Set();
    sess.nextStepShow = Math.ceil((startShow - 1e-6) / STEP - 1e-6) * STEP;
    sess.outGain = c.createGain();
    sess.outGain.gain.value = 1;
    sess.outGain.connect(master);
    const mixIn = createMix(c, sess, sess.outGain, {});
    sess.bgmGain = c.createGain();
    sess.bgmGain.gain.value = state.bgmEnabled ? 0.9 : 0;
    sess.bgmGain.connect(mixIn);
    sess.sfxGain = c.createGain();
    sess.sfxGain.gain.value = state.sfxEnabled ? 1.0 : 0;
    sess.sfxGain.connect(mixIn);
    sess.nodes.push(sess.outGain, sess.bgmGain, sess.sfxGain);
    live = sess;
    debug.liveStarts++;
    liveTick();
    sess.timer = setInterval(liveTick, 28);
    return true;
  }

  function liveTick() {
    const sess = live;
    if (!sess || !sess.active || sess.dead) return;
    const c = sess.ctx;
    if (!c || c.state === 'closed') return;
    const nowCtx = c.currentTime;
    const showNow = sess.startShow + (nowCtx - sess.startCtx) * sess.speed;
    const horizon = showNow + 0.38;
    let guard = 0;
    while (sess.nextStepShow < horizon && guard < 24) {
      guard++;
      const sT = sess.nextStepShow;
      sess.nextStepShow += STEP;
      if (!sess.loop && sT >= sess.duration - 1e-4) continue;
      const ctxTime = sess.startCtx + (sT - sess.startShow) / sess.speed;
      if (ctxTime < nowCtx - 0.04) continue;
      const wrapped = modPos(sT, sess.duration);
      const step16 = Math.round(wrapped / STEP) % STEPS_PER_BAR;
      const chordIdx = Math.floor(wrapped / BAR) % CHORDS.length;
      scheduleStep(c, sess, sess.bgmGain, Math.max(nowCtx + 0.004, ctxTime), step16, chordIdx);
      sess.stepCount++;
      debug.steps++;
    }
    const checkCue = (absT, key, cue) => {
      if (absT < sess.startShow - 0.001) return;
      if (absT < showNow - 0.07 || absT > horizon) return;
      if (sess.scheduledCues.has(key)) return;
      sess.scheduledCues.add(key);
      const ct = sess.startCtx + (absT - sess.startShow) / sess.speed;
      scheduleCue(c, sess, sess.sfxGain, Math.max(nowCtx + 0.004, ct), cue.kind);
      sess.cueCount++;
      sess.cueLog.push({ kind: cue.kind, t: Math.round(absT * 100) / 100, tag: cue.tag });
      if (sess.cueLog.length > 48) sess.cueLog.shift();
      debug.cues++;
    };
    const cueList = sess.cueList;
    if (sess.loop) {
      const cyc0 = Math.max(0, Math.floor((sess.startShow - 0.001) / sess.duration) - 1);
      const cyc1 = Math.floor(horizon / sess.duration) + 1;
      for (let ci = cyc0; ci <= cyc1; ci++) {
        for (let i = 0; i < cueList.length; i++) {
          checkCue(ci * sess.duration + cueList[i].t, ci + ':' + i, cueList[i]);
        }
      }
    } else {
      for (let i = 0; i < cueList.length; i++) checkCue(cueList[i].t, '0:' + i, cueList[i]);
    }
  }

  function stopLive(immediate) {
    if (!live) return;
    const sess = live;
    live = null;
    stopSession(sess, !immediate);
  }

  function isLive() {
    return !!(live && live.active);
  }

  function triggerSfx(kind, opts) {
    if (!state.sfxEnabled) return false;
    const c = ensureContext();
    if (!c) return false;
    if (c.state === 'suspended') {
      try {
        const p = c.resume();
        if (p && p.catch) p.catch(() => {});
      } catch (e) {
        /* resume is best-effort */
      }
    }
    const sess = newSession('oneshot', c);
    const input = c.createGain();
    input.gain.value = state.muted ? 0 : 1;
    const mixIn = createMix(c, sess, master, { delayTime: 0.24, feedback: 0.16, wet: 0.1 });
    input.connect(mixIn);
    sess.nodes.push(input);
    scheduleCue(c, sess, input, c.currentTime + 0.02, (opts && opts.kind) || kind || 'tick');
    debug.triggers++;
    setTimeout(() => stopSession(sess, false), 2400);
    return true;
  }

  /* --------------------------- Export audio mix ---------------------------- */

  function createExportAudio(opts) {
    const o = opts || {};
    const c = ensureContext();
    if (!c) return null;
    if (c.state === 'suspended') {
      try {
        const p = c.resume();
        if (p && p.catch) p.catch(() => {});
      } catch (e) {
        /* resume is best-effort */
      }
    }
    const duration = Math.max(0.5, Number(o.duration) || 18);
    const sess = newSession('export', c);
    const dest = c.createMediaStreamDestination();
    const outMaster = c.createGain();
    outMaster.gain.value = rafClamp(o.volume === undefined ? 0.86 : Number(o.volume), 0, 1.5);
    const exComp = c.createDynamicsCompressor();
    try {
      exComp.threshold.value = -14;
      exComp.knee.value = 18;
      exComp.ratio.value = 3.2;
      exComp.attack.value = 0.005;
      exComp.release.value = 0.16;
    } catch (e2) {
      /* compressor params are best-effort */
    }
    outMaster.connect(exComp);
    exComp.connect(dest);
    const mixIn = createMix(c, sess, outMaster, {});
    const bgmGain = c.createGain();
    bgmGain.gain.value = o.bgmEnabled === false ? 0 : 0.9;
    bgmGain.connect(mixIn);
    const sfxGain = c.createGain();
    sfxGain.gain.value = o.sfxEnabled === false ? 0 : 1.0;
    sfxGain.connect(mixIn);
    sess.nodes.push(outMaster, exComp, bgmGain, sfxGain);
    const startAt = c.currentTime + 0.12;
    const nSteps = Math.ceil((duration - 1e-6) / STEP);
    for (let i = 0; i < nSteps; i++) {
      const tShow = i * STEP;
      if (tShow >= duration - 1e-6) break;
      scheduleStep(c, sess, bgmGain, startAt + tShow, i % STEPS_PER_BAR, Math.floor(tShow / BAR) % CHORDS.length);
      sess.stepCount++;
    }
    const cueList = buildCues(o.markers || {}, duration);
    cueList.forEach((cue) => {
      if (cue.t >= duration - 0.005) return;
      scheduleCue(c, sess, sfxGain, startAt + Math.max(0, cue.t), cue.kind);
      sess.cueCount++;
      sess.cueLog.push({ kind: cue.kind, t: cue.t, tag: cue.tag });
    });
    sess.exportStream = dest.stream;
    sess.startAt = startAt;
    sess.duration = duration;
    sess.cueList = cueList;
    debug.exports++;
    exportSessions.push(sess);
    if (exportSessions.length > 4) {
      const old = exportSessions.shift();
      if (old && !old.dead) stopSession(old, false);
    }
    return {
      stream: dest.stream,
      sampleRate: c.sampleRate,
      startAt: startAt,
      duration: duration,
      steps: sess.stepCount,
      cues: sess.cueCount,
      cueKinds: sess.cueLog.map((x) => x.kind),
      getState: () => ({
        active: sess.active,
        steps: sess.stepCount,
        cues: sess.cueCount,
        cueKinds: sess.cueLog.map((x) => x.kind),
        startAt: sess.startAt,
        duration: sess.duration,
        ctxState: c.state,
      }),
      stop: () => stopSession(sess, false),
    };
  }

  /* -------------------------------- Debug ---------------------------------- */

  function getState() {
    const c = ctx;
    const liveState = live && live.active
      ? {
          key: live.key,
          startShow: live.startShow,
          startCtx: live.startCtx,
          speed: live.speed,
          duration: live.duration,
          loop: live.loop,
          steps: live.stepCount,
          cues: live.cueCount,
          soundEvents: live.soundEvents,
          cueKinds: live.cueLog.map((x) => x.kind),
          cueLog: live.cueLog.slice(),
          nextStepShow: live.nextStepShow,
        }
      : null;
    return {
      supported: !!(window.AudioContext || window.webkitAudioContext),
      contextCreated: !!ctx,
      contextState: c ? c.state : 'none',
      sampleRate: c ? c.sampleRate : 0,
      bpm: BPM,
      beatSec: BEAT,
      stepSec: STEP,
      liveActive: !!(live && live.active),
      live: liveState,
      volume: state.volume,
      muted: state.muted,
      gain: effectiveGain(),
      bgmEnabled: state.bgmEnabled,
      sfxEnabled: state.sfxEnabled,
      totalSteps: debug.steps,
      totalCues: debug.cues,
      triggers: debug.triggers,
      exports: debug.exports,
      liveStarts: debug.liveStarts,
      now: c ? c.currentTime : 0,
    };
  }

  return {
    BPM,
    BEAT,
    STEP,
    BAR,
    ensureContext,
    resume,
    configure,
    startLive,
    stopLive,
    isLive,
    triggerSfx,
    createExportAudio,
    buildCues,
    getCues: (markers, duration) => buildCues(markers, duration),
    getState,
    get noiseReady() {
      return !!noise;
    },
  };
})();
DM.Audio = DMAudio;
DM.AUDIO_BPM = DMAudio.BPM;