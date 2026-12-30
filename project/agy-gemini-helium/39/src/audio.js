(function (global) {
  'use strict';

  var MASTER_GAIN = 0.55;
  var BALL_WINDOW_SEC = 0.060;
  var MAX_BALL_HITS_IN_WINDOW = 8;
  var BALL_MIN_SPEED = 4;

  var RAIL_WINDOW_SEC = 0.070;
  var MAX_RAIL_HITS_IN_WINDOW = 4;
  var RAIL_MIN_GAP_SEC = 0.022;
  var RAIL_GLOBAL_GAP_SEC = 0.005;
  var RAIL_MIN_SPEED = 6;

  var POCKET_WINDOW_SEC = 0.160;
  var MAX_POCKETS_IN_WINDOW = 4;

  var CUE_COOLDOWN_SEC = 0.018;
  var FOUL_COOLDOWN_SEC = 0.220;
  var WIN_COOLDOWN_SEC = 0.400;

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function jitter(range) {
    return (Math.random() * 2 - 1) * range;
  }

  function getAudioContextCtor() {
    if (!global) return null;
    return global.AudioContext || global.webkitAudioContext || null;
  }

  function createNoiseBuffer(ctx, durationSec) {
    var sampleRate = ctx.sampleRate || 44100;
    var length = Math.max(1, Math.floor(sampleRate * durationSec));
    var buffer = ctx.createBuffer(1, length, sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function pruneTimestamps(list, now, windowSec) {
    var cutoff = now - windowSec;
    var keepIdx = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i] >= cutoff) {
        list[keepIdx++] = list[i];
      }
    }
    list.length = keepIdx;
    return list.length;
  }

  function createAudioEngine() {
    var ctx = null;
    var masterGain = null;
    var outputNode = null;
    var noiseBuffer = null;
    var muted = false;
    var unlockedOnce = false;

    var ballHitTimes = [];
    var railHitTimes = [];
    var pocketTimes = [];
    var lastCueTime = -10;
    var lastRailTime = -10;
    var lastRailById = Object.create(null);
    var lastFoulTime = -10;
    var lastWinTime = -10;

    function ensureContext() {
      if (ctx) return ctx;
      var Ctor = getAudioContextCtor();
      if (!Ctor) return null;
      try {
        ctx = new Ctor();
        masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime || 0);

        outputNode = masterGain;
        if (typeof ctx.createDynamicsCompressor === 'function') {
          try {
            var comp = ctx.createDynamicsCompressor();
            comp.threshold.setValueAtTime(-10, ctx.currentTime || 0);
            comp.knee.setValueAtTime(12, ctx.currentTime || 0);
            comp.ratio.setValueAtTime(6, ctx.currentTime || 0);
            comp.attack.setValueAtTime(0.002, ctx.currentTime || 0);
            comp.release.setValueAtTime(0.12, ctx.currentTime || 0);
            masterGain.connect(comp);
            comp.connect(ctx.destination);
          } catch (e) {
            masterGain.connect(ctx.destination);
          }
        } else {
          masterGain.connect(ctx.destination);
        }

        noiseBuffer = createNoiseBuffer(ctx, 0.45);
        return ctx;
      } catch (e) {
        ctx = null;
        masterGain = null;
        outputNode = null;
        noiseBuffer = null;
        return null;
      }
    }

    function tryResume() {
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          var p = ctx.resume();
          if (p && typeof p.catch === 'function') {
            p.catch(function () {});
          }
        }
      } catch (e) {
        // Ignore resume restrictions in non-interactive environments
      }
    }

    function getPlayableContext() {
      if (muted) return null;
      var c = ensureContext();
      if (!c) return null;
      if (c.state === 'closed') return null;
      if (c.state === 'suspended') {
        tryResume();
        if (c.state !== 'running') return null;
      }
      return c;
    }

    function safeStartStop(node, startTime, stopTime) {
      node.start(startTime);
      node.stop(stopTime);
    }

    function playNoiseBurst(c, startTime, duration, filterType, freq, q, peakGain, endGain) {
      if (!noiseBuffer || peakGain <= 0.0005) return;
      var src = c.createBufferSource();
      src.buffer = noiseBuffer;
      // Offset into cached noise buffer for organic non-repetitive transients
      var maxOffset = Math.max(0, noiseBuffer.duration - duration - 0.01);
      var offset = maxOffset > 0 ? Math.random() * maxOffset : 0;

      var filter = c.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(freq, startTime);
      filter.Q.setValueAtTime(q, startTime);

      var gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.002, duration * 0.25));
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, endGain || 0.0005), startTime + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(outputNode);

      src.start(startTime, offset, duration + 0.01);
      src.stop(startTime + duration + 0.012);
    }

    function playTone(c, type, startTime, freqStart, freqEnd, pitchTime, attack, decay, peakGain) {
      if (peakGain <= 0.0005) return;
      var osc = c.createOscillator();
      var gain = c.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart), startTime);
      if (freqEnd !== freqStart && pitchTime > 0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + pitchTime);
      }

      var atk = Math.max(0.0005, attack);
      var total = atk + Math.max(0.006, decay);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(peakGain, startTime + atk);
      gain.gain.exponentialRampToValueAtTime(0.0005, startTime + total);

      osc.connect(gain);
      gain.connect(outputNode);

      safeStartStop(osc, startTime, startTime + total + 0.01);
    }

    function unlock() {
      var c = ensureContext();
      if (!c) return false;
      try {
        tryResume();
        if (!unlockedOnce && c.state !== 'closed') {
          unlockedOnce = true;
          // Silent 1-sample buffer unlocks audio output on strict mobile browsers
          var buffer = c.createBuffer(1, 1, c.sampleRate || 44100);
          var source = c.createBufferSource();
          source.buffer = buffer;
          source.connect(c.destination);
          source.start(0);
        }
        return true;
      } catch (e) {
        return false;
      }
    }

    function setMuted(flag) {
      muted = Boolean(flag);
      if (ctx && masterGain) {
        try {
          var now = ctx.currentTime || 0;
          var target = muted ? 0 : MASTER_GAIN;
          masterGain.gain.cancelScheduledValues(now);
          masterGain.gain.setTargetAtTime(target, now, 0.008);
        } catch (e) {
          // Ignore gain automation errors on restricted contexts
        }
      }
      return muted;
    }

    function toggleMute() {
      return setMuted(!muted);
    }

    function isMuted() {
      return muted;
    }

    function playCueStrike(power01) {
      try {
        var c = getPlayableContext();
        if (!c) return false;

        var now = c.currentTime;
        if (now - lastCueTime < CUE_COOLDOWN_SEC) return false;
        lastCueTime = now;

        var p = typeof power01 === 'number' && isFinite(power01) ? clamp(power01, 0, 1) : 0.6;
        var amp = 0.24 + 0.76 * Math.pow(p, 0.82);
        var j = 1 + jitter(0.045);

        // 1) Crisp chalked leather tip "哒" impulse (snappy wood snap)
        playTone(c, 'triangle', now, 620 * j, 155 * j, 0.022, 0.0012, 0.036, 0.56 * amp);

        // 2) Sharp tip-to-ball contact tick
        playTone(c, 'sine', now, 1680 * j, 540 * j, 0.013, 0.0008, 0.022, 0.28 * amp);

        // 3) Subtle maple cue-shaft resonance
        playTone(c, 'sine', now, 198 * j, 96 * j, 0.042, 0.0018, 0.052, 0.22 * amp);

        // 4) Highpass chalk friction micro-puff scaled by shot power
        playNoiseBurst(
          c,
          now,
          0.026 + 0.018 * p,
          'highpass',
          2600 + 1850 * p,
          1.1,
          0.18 * amp,
          0.0004
        );

        return true;
      } catch (e) {
        return false;
      }
    }

    function triggerBallHit(c, speed, timeOffsetSec) {
      var s = Number(speed);
      if (!(s > BALL_MIN_SPEED) || !isFinite(s)) return false;

      var now = c.currentTime;
      var startTime = now + Math.max(0, timeOffsetSec || 0);
      var recentCount = pruneTimestamps(ballHitTimes, startTime, BALL_WINDOW_SEC);
      if (recentCount >= MAX_BALL_HITS_IN_WINDOW) return false;
      ballHitTimes.push(startTime);

      var norm = clamp((s - BALL_MIN_SPEED) / (1500 - BALL_MIN_SPEED), 0, 1);
      var amp = 0.06 + 0.90 * Math.pow(norm, 0.70);
      // Gentle polyphony headroom scaling so dense rack breaks stay crisp and never clip
      var polyScale = 1 / Math.sqrt(Math.max(1, recentCount * 0.65 + 1));
      var pitchJitter = 1 + jitter(0.065);
      var overtoneJitter = 1 + jitter(0.075);
      var bright = 0.94 + 0.14 * norm;

      // 1) Primary phenolic-resin clack (~2100Hz)
      var f1 = 2120 * pitchJitter * bright;
      playTone(
        c,
        'sine',
        startTime,
        f1,
        f1 * 0.94,
        0.014,
        0.0007,
        0.032 + 0.018 * norm,
        0.52 * amp * polyScale
      );

      // 2) Secondary ivory overtone ping (~3600Hz)
      var f2 = 3620 * overtoneJitter * bright;
      playTone(
        c,
        'sine',
        startTime,
        f2,
        f2 * 0.95,
        0.011,
        0.0006,
        0.020 + 0.013 * norm,
        0.37 * amp * polyScale
      );

      // 3) Warm lower phenolic body resonance on firmer hits
      if (norm > 0.14) {
        var fBody = 1080 * pitchJitter;
        playTone(
          c,
          'triangle',
          startTime,
          fBody,
          fBody * 0.90,
          0.016,
          0.0009,
          0.022,
          0.16 * amp * norm * polyScale
        );
      }

      // 4) Tiny sharp bandpass transient click
      playNoiseBurst(
        c,
        startTime,
        0.009 + 0.003 * norm,
        'bandpass',
        3100 + 1900 * norm + jitter(240),
        2.4,
        0.42 * amp * polyScale,
        0.0004
      );

      return true;
    }

    function playBallHit(speed) {
      try {
        var c = getPlayableContext();
        if (!c) return false;
        return triggerBallHit(c, speed, 0);
      } catch (e) {
        return false;
      }
    }

    function triggerRailHit(c, speed, kind, timeOffsetSec, railId) {
      var s = Number(speed);
      if (!(s > RAIL_MIN_SPEED) || !isFinite(s)) return false;

      var now = c.currentTime;
      var startTime = now + Math.max(0, timeOffsetSec || 0);
      if (startTime - lastRailTime < RAIL_GLOBAL_GAP_SEC) return false;
      var rKey = (railId !== undefined && railId !== null) ? String(railId) : (kind || 'rail');
      var prevSame = lastRailById[rKey];
      if (prevSame !== undefined && startTime - prevSame < RAIL_MIN_GAP_SEC) return false;

      var recentCount = pruneTimestamps(railHitTimes, startTime, RAIL_WINDOW_SEC);
      if (recentCount >= MAX_RAIL_HITS_IN_WINDOW) return false;

      lastRailTime = startTime;
      lastRailById[rKey] = startTime;
      railHitTimes.push(startTime);

      var norm = clamp((s - RAIL_MIN_SPEED) / 1100, 0, 1);
      var amp = 0.07 + 0.88 * Math.pow(norm, 0.74);
      var polyScale = 1 / Math.sqrt(Math.max(1, recentCount * 0.6 + 1));
      var isJaw = kind === 'jaw';
      var jawMul = isJaw ? 1.18 : 1.0;

      // 1) Low-frequency damped rubber/walnut cushion thud (~110-155Hz)
      var baseFreq = (134 + jitter(15)) * jawMul;
      playTone(
        c,
        'sine',
        startTime,
        baseFreq,
        Math.max(58, baseFreq * 0.50),
        0.055,
        0.0022,
        isJaw ? 0.078 : (0.095 + 0.038 * norm),
        0.64 * amp * polyScale
      );

      // 2) Warm lowpass filtered noise burst (~320Hz)
      playNoiseBurst(
        c,
        startTime,
        isJaw ? 0.048 : (0.058 + 0.024 * norm),
        'lowpass',
        (285 + norm * 145) * jawMul,
        0.95,
        0.44 * amp * polyScale,
        0.0005
      );

      return true;
    }

    function playRailHit(speed, kind) {
      try {
        var c = getPlayableContext();
        if (!c) return false;
        return triggerRailHit(c, speed, kind, 0, undefined);
      } catch (e) {
        return false;
      }
    }

    function triggerPocketDrop(c, speed, timeOffsetSec) {
      var now = c.currentTime;
      var startTime = now + Math.max(0, timeOffsetSec || 0);
      var recentCount = pruneTimestamps(pocketTimes, startTime, POCKET_WINDOW_SEC);
      if (recentCount >= MAX_POCKETS_IN_WINDOW) return false;
      pocketTimes.push(startTime);

      var s = Number(speed);
      var norm = clamp(isFinite(s) ? s / 900 : 0.45, 0, 1);
      var rimAmp = 0.34 + 0.24 * norm;
      var polyScale = 1 / Math.sqrt(Math.max(1, recentCount * 0.45 + 1));

      // 1) Soft leather rim bump
      playTone(
        c,
        'sine',
        startTime,
        (165 + jitter(10)),
        88,
        0.048,
        0.003,
        0.075,
        rimAmp * polyScale
      );
      playNoiseBurst(
        c,
        startTime,
        0.052,
        'lowpass',
        420 + 120 * norm,
        0.85,
        rimAmp * 0.72 * polyScale,
        0.0005
      );

      // 2) Hollow throat swallow thump
      var tThroat = startTime + 0.058 + jitter(0.008);
      playTone(c, 'sine', tThroat, 128 + jitter(8), 70, 0.055, 0.003, 0.085, (0.24 + 0.12 * norm) * polyScale);
      playNoiseBurst(c, tThroat, 0.06, 'bandpass', 250 + jitter(25), 1.6, 0.16 * polyScale, 0.0005);

      // 3) Staggered wooden ball-return rail taps decreasing in pitch and volume
      var taps = [
        { delay: 0.135, freq: 410, overtone: 690, vol: 0.27 },
        { delay: 0.238, freq: 348, overtone: 585, vol: 0.17 },
        { delay: 0.342, freq: 292, overtone: 490, vol: 0.10 }
      ];

      for (var i = 0; i < taps.length; i++) {
        var tap = taps[i];
        var tTap = startTime + tap.delay + jitter(0.010);
        var j = 1 + jitter(0.04);
        var v = tap.vol * (0.78 + 0.28 * norm) * polyScale;

        // Warm hollow wood body knock
        playTone(c, 'triangle', tTap, tap.freq * j, tap.freq * 0.62 * j, 0.028, 0.0015, 0.048, v);
        // Subtle phenolic-on-wood overtone click
        playTone(c, 'sine', tTap, tap.overtone * j, tap.overtone * 0.86 * j, 0.018, 0.001, 0.032, v * 0.42);
        // Tiny muted wooden contact brush
        playNoiseBurst(c, tTap, 0.020, 'bandpass', tap.freq * 1.45 * j, 2.0, v * 0.35, 0.0005);
      }

      return true;
    }

    function playPocketDrop(speed) {
      try {
        var c = getPlayableContext();
        if (!c) return false;
        return triggerPocketDrop(c, speed, 0);
      } catch (e) {
        return false;
      }
    }

    function playFoul() {
      try {
        var c = getPlayableContext();
        if (!c) return false;

        var now = c.currentTime;
        if (now - lastFoulTime < FOUL_COOLDOWN_SEC) return false;
        lastFoulTime = now;

        // Subtle classic low two-note muted minor-third tone (G3 -> E3 / warm vintage alert)
        var notes = [
          { offset: 0.00, freq: 185.00, dur: 0.19, vol: 0.28 },
          { offset: 0.135, freq: 146.83, dur: 0.26, vol: 0.24 }
        ];

        for (var i = 0; i < notes.length; i++) {
          var n = notes[i];
          var t = now + n.offset;
          var osc = c.createOscillator();
          var sub = c.createOscillator();
          var filter = c.createBiquadFilter();
          var gain = c.createGain();

          osc.type = 'triangle';
          osc.frequency.setValueAtTime(n.freq, t);
          sub.type = 'sine';
          sub.frequency.setValueAtTime(n.freq, t);

          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(540, t);
          filter.Q.setValueAtTime(1.1, t);

          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(n.vol, t + 0.016);
          gain.gain.exponentialRampToValueAtTime(0.0005, t + n.dur);

          osc.connect(filter);
          sub.connect(filter);
          filter.connect(gain);
          gain.connect(outputNode);

          safeStartStop(osc, t, t + n.dur + 0.02);
          safeStartStop(sub, t, t + n.dur + 0.02);
        }

        return true;
      } catch (e) {
        return false;
      }
    }

    function playWin() {
      try {
        var c = getPlayableContext();
        if (!c) return false;

        var now = c.currentTime;
        if (now - lastWinTime < WIN_COOLDOWN_SEC) return false;
        lastWinTime = now;

        // Tasteful warm brass/chime major-9th arpeggio celebrating victory
        var chord = [
          { offset: 0.00, freq: 261.63, dur: 1.05, vol: 0.16 }, // C4
          { offset: 0.09, freq: 329.63, dur: 1.00, vol: 0.15 }, // E4
          { offset: 0.18, freq: 392.00, dur: 0.98, vol: 0.15 }, // G4
          { offset: 0.27, freq: 493.88, dur: 1.02, vol: 0.14 }, // B4
          { offset: 0.37, freq: 587.33, dur: 1.25, vol: 0.16 }  // D5
        ];

        for (var i = 0; i < chord.length; i++) {
          var n = chord[i];
          var t = now + n.offset;

          // Warm brassy fundamental body
          var brass = c.createOscillator();
          brass.type = 'triangle';
          brass.frequency.setValueAtTime(n.freq, t);

          var filter = c.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(Math.min(2600, n.freq * 2.1), t);
          filter.frequency.exponentialRampToValueAtTime(Math.min(3400, n.freq * 3.8), t + 0.09);
          filter.frequency.exponentialRampToValueAtTime(Math.max(420, n.freq * 1.4), t + n.dur);
          filter.Q.setValueAtTime(0.8, t);

          var brassGain = c.createGain();
          brassGain.gain.setValueAtTime(0.0001, t);
          brassGain.gain.linearRampToValueAtTime(n.vol, t + 0.032);
          brassGain.gain.exponentialRampToValueAtTime(0.0005, t + n.dur);

          brass.connect(filter);
          filter.connect(brassGain);
          brassGain.connect(outputNode);
          safeStartStop(brass, t, t + n.dur + 0.03);

          // Soft parlor chime overtone (2x harmonic, faster decay)
          var chime = c.createOscillator();
          chime.type = 'sine';
          chime.frequency.setValueAtTime(n.freq * 2, t);

          var chimeGain = c.createGain();
          chimeGain.gain.setValueAtTime(0.0001, t);
          chimeGain.gain.linearRampToValueAtTime(n.vol * 0.34, t + 0.012);
          chimeGain.gain.exponentialRampToValueAtTime(0.0005, t + n.dur * 0.58);

          chime.connect(chimeGain);
          chimeGain.connect(outputNode);
          safeStartStop(chime, t, t + n.dur * 0.60 + 0.02);
        }

        return true;
      } catch (e) {
        return false;
      }
    }

    function playEvents(events) {
      if (!events || !events.length) return 0;
      try {
        var c = getPlayableContext();
        if (!c) return 0;

        var ballBestByPair = Object.create(null);
        var ballList = [];
        var railList = [];
        var pocketList = [];

        for (var i = 0; i < events.length; i++) {
          var ev = events[i];
          if (!ev || !ev.type) continue;

          if (ev.type === 'ballHit') {
            var spd = Number(ev.speed);
            if (!(spd > BALL_MIN_SPEED) || !isFinite(spd)) continue;
            if (typeof ev.a !== 'undefined' && typeof ev.b !== 'undefined') {
              var lo = ev.a < ev.b ? ev.a : ev.b;
              var hi = ev.a < ev.b ? ev.b : ev.a;
              var key = lo + ':' + hi;
              var existing = ballBestByPair[key];
              if (!existing) {
                existing = { speed: spd };
                ballBestByPair[key] = existing;
                ballList.push(existing);
              } else if (spd > existing.speed) {
                existing.speed = spd;
              }
            } else {
              ballList.push({ speed: spd });
            }
          } else if (ev.type === 'railHit') {
            var rSpd = Number(ev.speed);
            if (!(rSpd > RAIL_MIN_SPEED) || !isFinite(rSpd)) continue;
            railList.push({ speed: rSpd, kind: ev.kind, railId: ev.railId });
          } else if (ev.type === 'pocketDrop') {
            pocketList.push({ speed: Number(ev.speed) });
          }
        }

        var played = 0;

        // Sort loudest first and stagger simultaneous break clacks slightly for crisp spatial separation
        if (ballList.length > 1) {
          ballList.sort(function (x, y) { return y.speed - x.speed; });
        }
        var maxBallsPerBatch = Math.min(ballList.length, MAX_BALL_HITS_IN_WINDOW);
        for (var b = 0; b < maxBallsPerBatch; b++) {
          var ballDelay = Math.min(0.022, b * 0.0028);
          if (triggerBallHit(c, ballList[b].speed, ballDelay)) played++;
        }

        if (railList.length > 1) {
          railList.sort(function (x, y) { return y.speed - x.speed; });
        }
        var maxRailsPerBatch = Math.min(railList.length, 3);
        for (var r = 0; r < maxRailsPerBatch; r++) {
          if (triggerRailHit(c, railList[r].speed, railList[r].kind, r * 0.006, railList[r].railId)) played++;
        }

        var maxPocketsPerBatch = Math.min(pocketList.length, 3);
        for (var p = 0; p < maxPocketsPerBatch; p++) {
          if (triggerPocketDrop(c, pocketList[p].speed, p * 0.018)) played++;
        }

        return played;
      } catch (e) {
        return 0;
      }
    }

    return {
      unlock: unlock,
      setMuted: setMuted,
      toggleMute: toggleMute,
      isMuted: isMuted,
      playCueStrike: playCueStrike,
      playBallHit: playBallHit,
      playRailHit: playRailHit,
      playPocketDrop: playPocketDrop,
      playFoul: playFoul,
      playWin: playWin,
      playEvents: playEvents
    };
  }

  var singleton = createAudioEngine();

  global.PoolAudio = {
    createAudioEngine: createAudioEngine,
    unlock: function () { return singleton.unlock(); },
    setMuted: function (flag) { return singleton.setMuted(flag); },
    toggleMute: function () { return singleton.toggleMute(); },
    isMuted: function () { return singleton.isMuted(); },
    playCueStrike: function (power01) { return singleton.playCueStrike(power01); },
    playBallHit: function (speed) { return singleton.playBallHit(speed); },
    playRailHit: function (speed, kind) { return singleton.playRailHit(speed, kind); },
    playPocketDrop: function (speed) { return singleton.playPocketDrop(speed); },
    playFoul: function () { return singleton.playFoul(); },
    playWin: function () { return singleton.playWin(); },
    playEvents: function (events) { return singleton.playEvents(events); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
