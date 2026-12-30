(function (root) {
  'use strict';

  const MASTER_GAIN = 0.62;
  const SILENCE = 0.0001;

  function clamp(n, lo, hi) {
    n = Number(n);
    if (!isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function midi(n) {
    return 440 * Math.pow(2, (n - 69) / 12);
  }

  function resolveCtor(options) {
    if (options && typeof options.AudioContext === 'function') {
      return options.AudioContext;
    }
    if (typeof root.AudioContext === 'function') return root.AudioContext;
    if (typeof root.webkitAudioContext === 'function') return root.webkitAudioContext;
    return null;
  }

  function swallow(promise) {
    if (promise && typeof promise.catch === 'function') {
      promise.catch(function () {});
    }
  }

  function createAudio(options) {
    options = options || {};

    let muted = !!options.muted;
    let disposed = false;
    let ctx = null;
    let master = null;
    let noiseBuffer = null;
    let failed = false;

    function now() {
      return ctx && typeof ctx.currentTime === 'number' ? ctx.currentTime : 0;
    }

    function applyMasterGain() {
      if (!master || !master.gain) return;
      const value = muted ? 0 : MASTER_GAIN;
      const t = now();
      try {
        master.gain.value = value;
      } catch (err) {}
      try {
        if (typeof master.gain.cancelScheduledValues === 'function') {
          master.gain.cancelScheduledValues(t);
        }
        if (typeof master.gain.setValueAtTime === 'function') {
          master.gain.setValueAtTime(value, t);
        }
      } catch (err) {
        try {
          master.gain.value = value;
        } catch (err2) {}
      }
    }

    function makeNoiseBuffer() {
      if (noiseBuffer) return noiseBuffer;
      if (!ctx || typeof ctx.createBuffer !== 'function') return null;
      const sampleRate = ctx.sampleRate || 44100;
      const length = Math.max(1, Math.floor(sampleRate * 0.45));
      try {
        const buffer = ctx.createBuffer(1, length, sampleRate);
        if (!buffer || typeof buffer.getChannelData !== 'function') return null;
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        noiseBuffer = buffer;
        return buffer;
      } catch (err) {
        return null;
      }
    }

    function ensureContext() {
      if (disposed) return false;
      if (ctx && master) return true;
      if (failed) return false;

      const Ctor = resolveCtor(options);
      if (!Ctor) {
        failed = true;
        return false;
      }

      try {
        ctx = new Ctor();
      } catch (err) {
        ctx = null;
        failed = true;
        return false;
      }

      if (!ctx || typeof ctx.createGain !== 'function') {
        ctx = null;
        failed = true;
        return false;
      }

      try {
        master = ctx.createGain();
        master.connect(ctx.destination);
        applyMasterGain();
      } catch (err) {
        ctx = null;
        master = null;
        failed = true;
        return false;
      }

      return true;
    }

    function resumeContext() {
      if (!ctx || typeof ctx.resume !== 'function') return;
      if (ctx.state === 'closed') return;
      try {
        swallow(ctx.resume());
      } catch (err) {}
    }

    function unlock() {
      if (disposed) return;
      if (!ensureContext()) return;
      resumeContext();
    }

    function setMuted(value) {
      muted = !!value;
      applyMasterGain();
    }

    function isMuted() {
      return muted;
    }

    function connectVoice(node) {
      node.connect(master);
      return node;
    }

    function scheduleGain(gainParam, t, peak, attack, hold, release) {
      const a = Math.max(0.003, attack);
      const h = Math.max(0, hold);
      const r = Math.max(0.018, release);
      const top = Math.max(peak, SILENCE * 2);
      try {
        gainParam.setValueAtTime(SILENCE, t);
        gainParam.exponentialRampToValueAtTime(top, t + a);
        if (h > 0) {
          gainParam.setValueAtTime(top, t + a + h);
        }
        gainParam.exponentialRampToValueAtTime(SILENCE, t + a + h + r);
      } catch (err) {
        try {
          gainParam.value = top;
        } catch (err2) {}
      }
      return a + h + r;
    }

    function tone(spec) {
      if (!ctx || typeof ctx.createOscillator !== 'function') return;
      const t = spec.t;
      const dur = spec.dur;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = spec.type || 'square';
      try {
        osc.frequency.setValueAtTime(Math.max(20, spec.freq), t);
        if (spec.freqEnd) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.freqEnd), t + dur);
        }
      } catch (err) {
        try {
          osc.frequency.value = spec.freq;
        } catch (err2) {}
      }

      let dest = gain;
      if (spec.filter && typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = spec.filter;
        try {
          filter.frequency.setValueAtTime(spec.filterFreq || 1800, t);
          if (spec.filterEnd) {
            filter.frequency.exponentialRampToValueAtTime(Math.max(40, spec.filterEnd), t + dur);
          }
          if (filter.Q) filter.Q.value = spec.q || 0.8;
        } catch (err) {}
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }

      scheduleGain(
        gain.gain,
        t,
        spec.vol,
        spec.attack == null ? 0.006 : spec.attack,
        spec.hold == null ? 0.01 : spec.hold,
        spec.release == null ? Math.max(0.02, dur - 0.016) : spec.release
      );
      connectVoice(gain);
      try {
        osc.start(t);
        osc.stop(t + dur + 0.03);
      } catch (err) {}
      return dest;
    }

    function noiseBurst(spec) {
      if (!ctx || typeof ctx.createBufferSource !== 'function') return;
      const buffer = makeNoiseBuffer();
      if (!buffer) return;
      const t = spec.t;
      const dur = spec.dur;
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buffer;
      src.loop = true;

      let head = src;
      if (typeof ctx.createBiquadFilter === 'function') {
        const filter = ctx.createBiquadFilter();
        filter.type = spec.filter || 'bandpass';
        try {
          filter.frequency.setValueAtTime(spec.freq || 1200, t);
          if (spec.freqEnd) {
            filter.frequency.exponentialRampToValueAtTime(Math.max(40, spec.freqEnd), t + dur);
          }
          if (filter.Q) filter.Q.value = spec.q || 1.1;
        } catch (err) {}
        src.connect(filter);
        head = filter;
      }
      head.connect(gain);
      scheduleGain(
        gain.gain,
        t,
        spec.vol,
        spec.attack == null ? 0.004 : spec.attack,
        spec.hold == null ? 0.008 : spec.hold,
        spec.release == null ? Math.max(0.02, dur - 0.012) : spec.release
      );
      connectVoice(gain);
      try {
        src.start(t);
        src.stop(t + dur + 0.03);
      } catch (err) {}
    }

    function playStart(t) {
      noiseBurst({
        t: t,
        dur: 0.28,
        vol: 0.07,
        filter: 'bandpass',
        freq: 280,
        freqEnd: 2600,
        q: 0.9,
        attack: 0.04,
        hold: 0.06,
        release: 0.18,
      });
      const notes = [72, 76, 79, 84];
      for (let i = 0; i < notes.length; i++) {
        tone({
          t: t + i * 0.055,
          dur: 0.09,
          freq: midi(notes[i]),
          type: i === notes.length - 1 ? 'triangle' : 'square',
          vol: 0.07,
          attack: 0.005,
          hold: 0.02,
          release: 0.06,
        });
      }
    }

    function playMove(t) {
      tone({
        t: t,
        dur: 0.045,
        freq: 1240,
        freqEnd: 980,
        type: 'square',
        vol: 0.055,
        attack: 0.003,
        hold: 0.008,
        release: 0.03,
      });
    }

    function playRotate(t, event) {
      const dir = event && event.dir < 0 ? -1 : 1;
      tone({
        t: t,
        dur: 0.07,
        freq: dir > 0 ? 880 : 990,
        freqEnd: dir > 0 ? 1480 : 740,
        type: 'triangle',
        vol: 0.06,
        attack: 0.004,
        hold: 0.012,
        release: 0.05,
      });
      tone({
        t: t + 0.012,
        dur: 0.04,
        freq: dir > 0 ? 1760 : 1320,
        type: 'square',
        vol: 0.028,
        attack: 0.003,
        hold: 0.006,
        release: 0.028,
      });
    }

    function playSoftDrop(t) {
      tone({
        t: t,
        dur: 0.03,
        freq: 2100,
        type: 'sine',
        vol: 0.028,
        attack: 0.002,
        hold: 0.004,
        release: 0.022,
      });
    }

    function playHardDrop(t, event) {
      const dist = clamp(event && event.dist, 0, 20);
      const intensity = dist / 20;
      const vol = 0.09 + intensity * 0.07;
      tone({
        t: t,
        dur: 0.14 + intensity * 0.05,
        freq: 118 - intensity * 28,
        freqEnd: 42,
        type: 'sine',
        vol: vol,
        attack: 0.004,
        hold: 0.03,
        release: 0.11,
      });
      tone({
        t: t,
        dur: 0.05,
        freq: 1680,
        freqEnd: 420,
        type: 'square',
        vol: 0.04 + intensity * 0.025,
        attack: 0.002,
        hold: 0.006,
        release: 0.038,
      });
      noiseBurst({
        t: t,
        dur: 0.055,
        vol: 0.045 + intensity * 0.03,
        filter: 'highpass',
        freq: 1800,
        q: 0.7,
        attack: 0.002,
        hold: 0.006,
        release: 0.04,
      });
    }

    function playLock(t) {
      tone({
        t: t,
        dur: 0.04,
        freq: 760,
        freqEnd: 420,
        type: 'square',
        vol: 0.045,
        attack: 0.002,
        hold: 0.006,
        release: 0.03,
      });
      noiseBurst({
        t: t,
        dur: 0.028,
        vol: 0.03,
        filter: 'highpass',
        freq: 2400,
        attack: 0.002,
        hold: 0.004,
        release: 0.02,
      });
    }

    function playHold(t) {
      tone({
        t: t,
        dur: 0.07,
        freq: 620,
        freqEnd: 1240,
        type: 'triangle',
        vol: 0.06,
        attack: 0.004,
        hold: 0.012,
        release: 0.05,
      });
      tone({
        t: t + 0.045,
        dur: 0.08,
        freq: 1240,
        freqEnd: 740,
        type: 'square',
        vol: 0.04,
        attack: 0.004,
        hold: 0.01,
        release: 0.055,
      });
    }

    function playClear(t, event) {
      const lines = clamp(event && event.lines, 1, 4) || 1;
      const combo = Math.max(0, Number(event && event.combo) || 0);
      const pitch = Math.pow(2, Math.min(combo, 8) / 12);
      const tetris = (event && event.label === 'TETRIS!') || lines === 4;
      const step = tetris ? 0.07 : 0.048;
      const notes = tetris
        ? [72, 76, 79, 84, 88, 91, 96]
        : lines === 3
          ? [69, 72, 76, 81]
          : lines === 2
            ? [67, 71, 74]
            : [64, 67, 71];

      for (let i = 0; i < notes.length; i++) {
        const when = t + i * step;
        const freq = midi(notes[i]) * pitch;
        tone({
          t: when,
          dur: tetris ? 0.16 : 0.11,
          freq: freq,
          type: tetris ? 'square' : 'triangle',
          vol: tetris ? 0.07 : 0.055 + lines * 0.006,
          attack: 0.005,
          hold: tetris ? 0.04 : 0.02,
          release: tetris ? 0.11 : 0.08,
        });
        if (lines >= 2 || tetris) {
          tone({
            t: when,
            dur: tetris ? 0.14 : 0.1,
            freq: freq * 1.5,
            type: 'sine',
            vol: 0.028 + lines * 0.004,
            attack: 0.006,
            hold: 0.02,
            release: 0.07,
          });
        }
        if (lines >= 3 || tetris) {
          tone({
            t: when + 0.01,
            dur: 0.1,
            freq: freq * 1.25,
            type: 'triangle',
            vol: 0.024,
            attack: 0.006,
            hold: 0.016,
            release: 0.07,
          });
        }
      }

      if (tetris) {
        noiseBurst({
          t: t,
          dur: 0.22,
          vol: 0.04,
          filter: 'bandpass',
          freq: 900,
          freqEnd: 3200,
          attack: 0.02,
          hold: 0.04,
          release: 0.16,
        });
        tone({
          t: t + 0.42,
          dur: 0.28,
          freq: midi(96) * pitch,
          type: 'triangle',
          vol: 0.08,
          attack: 0.008,
          hold: 0.08,
          release: 0.18,
        });
      }
    }

    function playLevelUp(t, event) {
      const level = Math.max(1, Number(event && event.level) || 1);
      const shift = Math.min(level - 1, 10) / 24;
      const a = midi(76) * Math.pow(2, shift);
      const b = midi(83) * Math.pow(2, shift);
      tone({
        t: t,
        dur: 0.12,
        freq: a,
        type: 'triangle',
        vol: 0.07,
        attack: 0.006,
        hold: 0.03,
        release: 0.08,
      });
      tone({
        t: t + 0.09,
        dur: 0.16,
        freq: b,
        type: 'triangle',
        vol: 0.075,
        attack: 0.006,
        hold: 0.04,
        release: 0.1,
      });
      tone({
        t: t + 0.09,
        dur: 0.16,
        freq: b * 2,
        type: 'sine',
        vol: 0.03,
        attack: 0.006,
        hold: 0.03,
        release: 0.1,
      });
    }

    function playPause(t) {
      tone({
        t: t,
        dur: 0.12,
        freq: 494,
        freqEnd: 330,
        type: 'triangle',
        vol: 0.05,
        attack: 0.01,
        hold: 0.02,
        release: 0.09,
      });
    }

    function playResume(t) {
      tone({
        t: t,
        dur: 0.12,
        freq: 330,
        freqEnd: 523,
        type: 'triangle',
        vol: 0.05,
        attack: 0.01,
        hold: 0.02,
        release: 0.09,
      });
    }

    function playMuteTick(t) {
      tone({
        t: t,
        dur: 0.035,
        freq: 1560,
        type: 'sine',
        vol: 0.03,
        attack: 0.002,
        hold: 0.004,
        release: 0.026,
      });
    }

    function playGameOver(t) {
      const notes = [69, 65, 62, 57, 53];
      for (let i = 0; i < notes.length; i++) {
        tone({
          t: t + i * 0.13,
          dur: 0.2,
          freq: midi(notes[i]),
          type: i === notes.length - 1 ? 'sine' : 'triangle',
          vol: 0.07 - i * 0.006,
          attack: 0.01,
          hold: 0.05,
          release: 0.13,
        });
        tone({
          t: t + i * 0.13,
          dur: 0.18,
          freq: midi(notes[i] - 12),
          type: 'sine',
          vol: 0.03,
          attack: 0.012,
          hold: 0.04,
          release: 0.12,
        });
      }
    }

    function sonify(event) {
      const t = now() + 0.001;
      switch (event.type) {
        case 'start':
          playStart(t);
          break;
        case 'move':
          playMove(t);
          break;
        case 'rotate':
          playRotate(t, event);
          break;
        case 'softDrop':
          playSoftDrop(t);
          break;
        case 'hardDrop':
          playHardDrop(t, event);
          break;
        case 'lock':
          playLock(t);
          break;
        case 'hold':
          playHold(t);
          break;
        case 'clear':
          playClear(t, event);
          break;
        case 'levelup':
          playLevelUp(t, event);
          break;
        case 'pause':
          playPause(t);
          break;
        case 'resume':
          playResume(t);
          break;
        case 'mute':
          if (event.muted === false) playMuteTick(t);
          break;
        case 'gameover':
          playGameOver(t);
          break;
        case 'spawn':
        default:
          break;
      }
    }

    function play(event) {
      if (disposed || muted) return;
      if (!event || !event.type) return;
      if (event.type === 'spawn') return;
      try {
        unlock();
        if (!ctx || !master) return;
        sonify(event);
      } catch (err) {}
    }

    function playEvents(list) {
      if (!list || typeof list.length !== 'number') return;
      for (let i = 0; i < list.length; i++) {
        play(list[i]);
      }
    }

    function dispose() {
      disposed = true;
      try {
        if (master && typeof master.disconnect === 'function') master.disconnect();
      } catch (err) {}
      try {
        if (ctx && ctx.state !== 'closed' && typeof ctx.close === 'function') {
          swallow(ctx.close());
        }
      } catch (err) {}
      ctx = null;
      master = null;
      noiseBuffer = null;
    }

    return {
      unlock: unlock,
      setMuted: setMuted,
      isMuted: isMuted,
      play: play,
      playEvents: playEvents,
      dispose: dispose,
    };
  }

  if (root.NeonTetris) {
    try {
      root.NeonTetris.createAudio = createAudio;
    } catch (err) {}
  }
  root.NeonTetrisAudio = { createAudio: createAudio };
})(typeof globalThis !== 'undefined' ? globalThis : this);
