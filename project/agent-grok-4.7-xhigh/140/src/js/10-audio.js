(function (global) {
  "use strict";
  const BV = global.BV;

  const audio = BV.audio = {
    ctx: null,
    master: null,
    analyser: null,
    speaker: null,
    recDest: null,
    noiseBuf: null,
    vinylBuf: null,
    timer: 0,
    nextTime: 0,
    step: 0,
    playing: false,
    mediaEl: null,
    mediaSource: null,
    localBuffer: null,
    startedAt: 0,
    pauseOffset: 0,
    lookAhead: 0.12,
    tickMs: 25
  };

  function ctx() { return audio.ctx; }

  BV.ensureAudio = function () {
    if (audio.ctx) {
      if (audio.ctx.state === "suspended") audio.ctx.resume();
      return audio.ctx;
    }
    const AC = global.AudioContext || global.webkitAudioContext;
    audio.ctx = new AC();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = 0.86;
    audio.analyser = audio.ctx.createAnalyser();
    audio.analyser.fftSize = 2048;
    audio.analyser.smoothingTimeConstant = BV.state.smoothness;
    audio.speaker = audio.ctx.createGain();
    audio.speaker.gain.value = BV.state.muted ? 0 : 1;
    audio.master.connect(audio.analyser);
    audio.analyser.connect(audio.speaker);
    audio.speaker.connect(audio.ctx.destination);
    audio.noiseBuf = makeNoise(audio.ctx, 1.2, false);
    audio.vinylBuf = makeNoise(audio.ctx, 2.4, true);
    if (audio.ctx.state === "suspended") audio.ctx.resume();
    return audio.ctx;
  };

  function makeNoise(ac, seconds, vinyl) {
    const len = Math.floor(ac.sampleRate * seconds);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      if (vinyl) {
        last = last * 0.96 + white * 0.04;
        const crackle = Math.random() > 0.997 ? (Math.random() * 2 - 1) * 0.9 : 0;
        d[i] = last * 0.35 + crackle;
      } else {
        d[i] = white;
      }
    }
    return buf;
  }

  function envGain(t, a, d, s, r, peak, dur) {
    const g = ctx().createGain();
    const p = Math.max(0.0001, peak);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(p, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, p * s), t + a + d);
    g.gain.setValueAtTime(Math.max(0.0001, p * s), t + Math.max(a + d, dur));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + r);
    return g;
  }

  function playOsc(t, type, freq, dur, peak, dest, detune) {
    const o = ctx().createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (detune) o.detune.setValueAtTime(detune, t);
    const g = envGain(t, 0.008, 0.08, 0.55, 0.12, peak, dur);
    o.connect(g);
    g.connect(dest || audio.master);
    o.start(t);
    o.stop(t + dur + 0.16);
    return o;
  }

  function playFilterOsc(t, type, freq, dur, peak, filterFreq, q, dest) {
    const o = ctx().createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    const f = ctx().createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(filterFreq, t);
    f.Q.value = q || 0.8;
    const g = envGain(t, 0.01, 0.1, 0.6, 0.18, peak, dur);
    o.connect(f);
    f.connect(g);
    g.connect(dest || audio.master);
    o.start(t);
    o.stop(t + dur + 0.22);
  }

  function playKick(t, heavy) {
    const o = ctx().createOscillator();
    const g = ctx().createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(heavy ? 168 : 142, t);
    o.frequency.exponentialRampToValueAtTime(heavy ? 38 : 46, t + 0.14);
    g.gain.setValueAtTime(heavy ? 1.0 : 0.82, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (heavy ? 0.42 : 0.32));
    o.connect(g);
    g.connect(audio.master);
    o.start(t);
    o.stop(t + 0.45);
    const click = ctx().createOscillator();
    const cg = ctx().createGain();
    click.type = "triangle";
    click.frequency.setValueAtTime(heavy ? 1800 : 1400, t);
    cg.gain.setValueAtTime(0.18, t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    click.connect(cg);
    cg.connect(audio.master);
    click.start(t);
    click.stop(t + 0.04);
  }

  function playSnare(t, bright) {
    const src = ctx().createBufferSource();
    src.buffer = audio.noiseBuf;
    const f = ctx().createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = bright ? 2400 : 1800;
    f.Q.value = 0.7;
    const g = ctx().createGain();
    g.gain.setValueAtTime(bright ? 0.55 : 0.4, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(f);
    f.connect(g);
    g.connect(audio.master);
    src.start(t);
    src.stop(t + 0.2);
    playOsc(t, "triangle", bright ? 220 : 180, 0.08, 0.18, audio.master);
  }

  function playHat(t, open) {
    const src = ctx().createBufferSource();
    src.buffer = audio.noiseBuf;
    const f = ctx().createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7000;
    const g = ctx().createGain();
    g.gain.setValueAtTime(open ? 0.16 : 0.09, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (open ? 0.18 : 0.05));
    src.connect(f);
    f.connect(g);
    g.connect(audio.master);
    src.start(t);
    src.stop(t + (open ? 0.2 : 0.06));
  }

  function playClap(t) {
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.012;
      const src = ctx().createBufferSource();
      src.buffer = audio.noiseBuf;
      const f = ctx().createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1500;
      const g = ctx().createGain();
      g.gain.setValueAtTime(0.38, tt);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.12);
      src.connect(f);
      f.connect(g);
      g.connect(audio.master);
      src.start(tt);
      src.stop(tt + 0.14);
    }
  }

  function playVinyl(t, dur) {
    const src = ctx().createBufferSource();
    src.buffer = audio.vinylBuf;
    src.loop = true;
    const f = ctx().createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 2400;
    const g = ctx().createGain();
    g.gain.setValueAtTime(0.045, t);
    g.gain.setValueAtTime(0.045, t + dur - 0.05);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(audio.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  const SW_BASS = [45, 45, 45, 52, 41, 41, 48, 41, 48, 48, 48, 55, 43, 43, 50, 47];
  const SW_PAD = [
    [57, 60, 64, 67],
    [53, 57, 60, 64],
    [48, 52, 55, 60],
    [55, 59, 62, 67]
  ];
  const FB_CHORDS = [
    [53, 57, 60, 64],
    [55, 59, 62, 65],
    [52, 55, 59, 62],
    [48, 52, 55, 59]
  ];
  const FB_ARP = [72, 76, 79, 84, 79, 76, 74, 77, 81, 86, 81, 77, 71, 74, 79, 83];
  const LF_CHORDS = [
    [48, 51, 55, 58],
    [46, 50, 53, 58],
    [43, 46, 50, 53],
    [41, 45, 48, 52]
  ];

  function scheduleSynthwave(step, t, spb) {
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;
    if (s16 % 4 === 0) playKick(t, true);
    if (s16 === 4 || s16 === 12) playSnare(t, false);
    playHat(t, s16 % 4 === 2);
    const bassNote = SW_BASS[(bar * 4 + Math.floor(s16 / 4)) % SW_BASS.length];
    if (s16 % 2 === 0) {
      playFilterOsc(t, "sawtooth", BV.midiHz(bassNote), spb * 0.42, 0.22, 420, 1.1);
      playFilterOsc(t, "sawtooth", BV.midiHz(bassNote - 12), spb * 0.42, 0.12, 280, 0.7);
    }
    if (s16 === 0) {
      const chord = SW_PAD[bar];
      for (let i = 0; i < chord.length; i++) {
        playFilterOsc(t, "sawtooth", BV.midiHz(chord[i]), spb * 3.6, 0.045, 1400, 0.6);
        playFilterOsc(t, "sawtooth", BV.midiHz(chord[i]), spb * 3.6, 0.03, 1200, 0.5);
      }
    }
    if (s16 === 6 || s16 === 14) {
      playOsc(t, "square", BV.midiHz(SW_PAD[bar][2] + 12), spb * 0.3, 0.04);
    }
  }

  function scheduleFuture(step, t, spb) {
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;
    if (s16 === 0 || s16 === 8 || s16 === 10) playKick(t, true);
    if (s16 === 4 || s16 === 12) playClap(t);
    if (s16 % 2 === 0) playHat(t, s16 === 14);
    const chord = FB_CHORDS[bar];
    if (s16 === 0 || s16 === 3 || s16 === 6 || s16 === 8 || s16 === 11 || s16 === 14) {
      for (let i = 0; i < chord.length; i++) {
        playOsc(t, "sawtooth", BV.midiHz(chord[i] + 12), spb * 0.38, 0.05, audio.master, -9);
        playOsc(t, "sawtooth", BV.midiHz(chord[i] + 12), spb * 0.38, 0.05, audio.master, 8);
        playOsc(t, "sawtooth", BV.midiHz(chord[i]), spb * 0.38, 0.04, audio.master, 0);
      }
    }
    playFilterOsc(t, "sawtooth", BV.midiHz(FB_ARP[s16] + (bar === 2 ? -2 : 0)), spb * 0.22, 0.07, 3200, 0.9);
    if (s16 % 4 === 0) {
      playFilterOsc(t, "sine", BV.midiHz(chord[0] - 24), spb * 0.7, 0.28, 180, 0.6);
    }
  }

  function scheduleLofi(step, t, spb) {
    const swing = (step % 2 === 1) ? spb * 0.12 : 0;
    const tt = t + swing;
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;
    if (s16 === 0 || s16 === 7 || s16 === 10) playKick(tt, false);
    if (s16 === 4 || s16 === 12) playSnare(tt, false);
    if (s16 % 2 === 0) playHat(tt, false);
    if (s16 === 0) {
      playVinyl(tt, spb * 16);
      const chord = LF_CHORDS[bar];
      for (let i = 0; i < chord.length; i++) {
        playFilterOsc(tt, "triangle", BV.midiHz(chord[i] + 12), spb * 3.4, 0.07, 980, 0.5);
        playFilterOsc(tt + 0.01, "sine", BV.midiHz(chord[i] + 24), spb * 3.2, 0.03, 1400, 0.4);
      }
      playFilterOsc(tt, "sine", BV.midiHz(chord[0] - 12), spb * 3.5, 0.16, 220, 0.5);
    }
    if (s16 === 6 || s16 === 13) {
      playFilterOsc(tt, "triangle", BV.midiHz(LF_CHORDS[bar][2] + 24), spb * 0.5, 0.05, 1600, 0.4);
    }
  }

  function secondsPerStep() {
    return 60 / Math.max(40, BV.currentBpm()) / 4;
  }

  function scheduler() {
    if (!audio.playing || BV.state.localMode) return;
    const ac = audio.ctx;
    while (audio.nextTime < ac.currentTime + audio.lookAhead) {
      const spb = secondsPerStep();
      const id = BV.state.trackId;
      if (id === "futurebass") scheduleFuture(audio.step, audio.nextTime, spb);
      else if (id === "lofi") scheduleLofi(audio.step, audio.nextTime, spb);
      else scheduleSynthwave(audio.step, audio.nextTime, spb);
      audio.nextTime += spb;
      audio.step = (audio.step + 1) % (BV.track().bars * 16);
    }
    audio.timer = global.setTimeout(scheduler, audio.tickMs);
  }

  BV.getCurrentTime = function () {
    if (!audio.ctx) return BV.state.currentTime;
    if (BV.state.localMode && audio.mediaEl) {
      return audio.mediaEl.currentTime || 0;
    }
    if (!audio.playing) return audio.pauseOffset;
    const dur = BV.loopDuration();
    const t = (audio.ctx.currentTime - audio.startedAt) % dur;
    return t < 0 ? 0 : t;
  };

  BV.audioPlay = function () {
    BV.ensureAudio();
    if (BV.state.localMode && audio.mediaEl) {
      audio.mediaEl.play().catch(function () {});
      audio.playing = true;
      BV.state.playing = true;
      return;
    }
    if (audio.playing) return;
    audio.playing = true;
    BV.state.playing = true;
    audio.startedAt = audio.ctx.currentTime - audio.pauseOffset;
    audio.nextTime = audio.ctx.currentTime + 0.05;
    audio.step = Math.floor((audio.pauseOffset / Math.max(0.001, BV.loopDuration())) * BV.track().bars * 16) % (BV.track().bars * 16);
    scheduler();
  };

  BV.audioPause = function () {
    audio.pauseOffset = BV.getCurrentTime();
    audio.playing = false;
    BV.state.playing = false;
    if (audio.timer) {
      global.clearTimeout(audio.timer);
      audio.timer = 0;
    }
    if (audio.mediaEl) audio.mediaEl.pause();
  };

  BV.audioSeek = function (t) {
    t = Math.max(0, t);
    if (BV.state.localMode && audio.mediaEl) {
      audio.mediaEl.currentTime = Math.min(t, audio.mediaEl.duration || t);
      return;
    }
    const dur = BV.loopDuration();
    audio.pauseOffset = t % dur;
    if (audio.playing) {
      audio.startedAt = audio.ctx.currentTime - audio.pauseOffset;
      audio.step = Math.floor((audio.pauseOffset / dur) * BV.track().bars * 16) % (BV.track().bars * 16);
      audio.nextTime = audio.ctx.currentTime + 0.04;
    }
  };

  BV.setMute = function (muted) {
    BV.state.muted = !!muted;
    if (audio.speaker) audio.speaker.gain.setTargetAtTime(BV.state.muted ? 0 : 1, audio.ctx.currentTime, 0.02);
  };

  BV.setTrack = function (id) {
    if (!BV.TRACKS[id]) return;
    const was = audio.playing;
    BV.audioPause();
    BV.state.localMode = false;
    BV.state.trackId = id;
    const tr = BV.TRACKS[id];
    BV.state.title = tr.title;
    BV.state.artist = tr.artist;
    BV.state.lyrics = tr.lyrics.slice();
    BV.state.bpmOffset = 0;
    audio.pauseOffset = 0;
    audio.step = 0;
    if (BV.fft) {
      BV.fft.beatCount = 0;
      BV.fft.bassHist = [];
      BV.fft.fluxHist = [];
      BV.fft.lastBeatAt = 0;
    }
    BV.drawCoverArt(id);
    if (was) BV.audioPlay();
  };

  BV.setBPMOffset = function (off) {
    BV.state.bpmOffset = BV.clamp(off, -16, 16);
  };

  BV.connectMediaElement = function (el) {
    BV.ensureAudio();
    audio.mediaEl = el;
    if (!audio.mediaSource) {
      audio.mediaSource = audio.ctx.createMediaElementSource(el);
      audio.mediaSource.connect(audio.master);
    }
  };

  BV.loadLocalAudio = function (file) {
    return new Promise(function (resolve, reject) {
      if (!file) return reject(new Error("no file"));
      BV.ensureAudio();
      BV.audioPause();
      const url = URL.createObjectURL(file);
      const el = audio.mediaEl || new Audio();
      el.crossOrigin = "anonymous";
      el.src = url;
      el.loop = true;
      el.addEventListener("loadedmetadata", function onMeta() {
        el.removeEventListener("loadedmetadata", onMeta);
        BV.connectMediaElement(el);
        BV.state.localMode = true;
        BV.state.duration = el.duration || 0;
        BV.state.title = file.name.replace(/\.[^.]+$/, "");
        BV.state.currentTime = 0;
        resolve({ duration: BV.state.duration, name: file.name });
      });
      el.addEventListener("error", function () { reject(new Error("decode failed")); });
    });
  };

  BV.getAudioStats = function () {
    const analyser = audio.analyser;
    let rms = 0;
    let peak = 0;
    if (analyser) {
      const td = new Uint8Array(analyser.fftSize);
      analyser.getByteTimeDomainData(td);
      let sum = 0;
      for (let i = 0; i < td.length; i++) {
        const v = (td[i] - 128) / 128;
        sum += v * v;
        peak = Math.max(peak, Math.abs(v));
      }
      rms = Math.sqrt(sum / td.length);
    }
    return {
      playing: !!audio.playing,
      muted: !!BV.state.muted,
      localMode: !!BV.state.localMode,
      trackId: BV.state.trackId,
      bpm: BV.currentBpm(),
      sampleRate: audio.ctx ? audio.ctx.sampleRate : 0,
      fftSize: analyser ? analyser.fftSize : 0,
      rms: rms,
      peak: peak,
      currentTime: BV.getCurrentTime(),
      duration: BV.state.localMode ? BV.state.duration : BV.loopDuration(),
      contextState: audio.ctx ? audio.ctx.state : "none"
    };
  };

  BV.getAnalyser = function () {
    return audio.analyser;
  };

  BV.getRecordDestination = function () {
    BV.ensureAudio();
    if (!audio.recDest) audio.recDest = audio.ctx.createMediaStreamDestination();
    try { audio.analyser.connect(audio.recDest); } catch (e) {}
    return audio.recDest;
  };
})(window);
