(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  const TRACK_IDS = ['kick', 'snare', 'ch', 'oh', 'clap', 'bass'];
  const STEP_COUNT = 16;
  const DEFAULT_BPM = 120;
  const DEFAULT_SWING = 0;
  const DEFAULT_BASS_NOTES = [36, 36, 36, 36, 39, 39, 36, 36, 41, 41, 36, 36, 34, 34, 36, 43];
  const LOOKAHEAD_MS = 25;
  const SCHEDULE_AHEAD_TIME = 0.1;
  const START_DELAY = 0.05;

  TR808.TRACK_IDS = TRACK_IDS.slice();

  function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function wrapStep(step) {
    const n = Number(step) || 0;
    return ((n % STEP_COUNT) + STEP_COUNT) % STEP_COUNT;
  }

  function emptyRow() {
    const row = [];
    for (let i = 0; i < STEP_COUNT; i += 1) row.push(false);
    return row;
  }

  TR808.emptyPattern = function emptyPattern() {
    const pattern = {};
    TRACK_IDS.forEach(function (id) {
      pattern[id] = emptyRow();
    });
    return pattern;
  };

  TR808.clonePattern = function clonePattern(pattern) {
    const copy = {};
    TRACK_IDS.forEach(function (id) {
      const src = pattern && pattern[id];
      const row = emptyRow();
      if (src) {
        for (let i = 0; i < STEP_COUNT; i += 1) {
          row[i] = Boolean(src[i]);
        }
      }
      copy[id] = row;
    });
    return copy;
  };

  TR808.stepDuration = function stepDuration(bpm) {
    return 60 / bpm / 4;
  };

  TR808.swingOffset = function swingOffset(step, bpm, swing) {
    return (step % 2 === 1) ? swing * TR808.stepDuration(bpm) : 0;
  };

  TR808.previewSchedule = function previewSchedule(opts) {
    const options = opts || {};
    const bpm = options.bpm;
    const swing = options.swing;
    const startTime = options.startTime;
    const count = options.count;
    const fromStep = options.fromStep == null ? 0 : options.fromStep;
    const duration = TR808.stepDuration(bpm);
    const events = [];
    for (let i = 0; i < count; i += 1) {
      const step = wrapStep(fromStep + i);
      events.push({
        step: step,
        time: startTime + i * duration + TR808.swingOffset(step, bpm, swing),
      });
    }
    return events;
  };

  function copyBassNotes(notes) {
    const copy = DEFAULT_BASS_NOTES.slice();
    if (!notes) return copy;
    for (let i = 0; i < STEP_COUNT; i += 1) {
      if (typeof notes[i] === 'number' && isFinite(notes[i])) {
        copy[i] = notes[i];
      }
    }
    return copy;
  }

  TR808.createSequencer = function createSequencer(engine) {
    let bpm = DEFAULT_BPM;
    let swing = DEFAULT_SWING;
    let pattern = TR808.emptyPattern();
    let running = false;
    let currentStep = 0;
    let nextNoteTime = 0;
    let timer = null;
    let scheduledNotes = [];
    const api = {
      bassNotes: DEFAULT_BASS_NOTES.slice(),
    };

    function audioNow() {
      return engine.ctx.currentTime;
    }

    function triggerBass(midi, time, duration) {
      if (typeof engine.triggerBass === 'function') {
        engine.triggerBass(midi, time, duration);
        return;
      }
      if (typeof engine.trigger === 'function') {
        engine.trigger('bass', time, { midi: midi, duration: duration });
      }
    }

    function scheduleStep(step, time) {
      const t = time + TR808.swingOffset(step, bpm, swing);
      const duration = 0.9 * TR808.stepDuration(bpm);
      TRACK_IDS.forEach(function (track) {
        if (!pattern[track] || !pattern[track][step]) return;
        if (track === 'bass') {
          triggerBass(api.bassNotes[step], t, duration);
        } else if (typeof engine.trigger === 'function') {
          engine.trigger(track, t);
        }
      });
      scheduledNotes.push({ step: step, time: t });
      pruneScheduled(engine.ctx.currentTime);
    }

    function pruneScheduled(now) {
      while (scheduledNotes.length > 1 && scheduledNotes[1].time <= now) {
        scheduledNotes.shift();
      }
    }

    function scheduler() {
      if (!running) return;
      const lookaheadMs = LOOKAHEAD_MS;
      const scheduleAheadTime = SCHEDULE_AHEAD_TIME;
      while (nextNoteTime < engine.ctx.currentTime + scheduleAheadTime) {
        scheduleStep(currentStep, nextNoteTime);
        nextNoteTime += TR808.stepDuration(bpm);
        currentStep = (currentStep + 1) % 16;
      }
      timer = setTimeout(scheduler, lookaheadMs);
    }

    function getCurrentStep() {
      if (!running) return -1;
      const now = audioNow();
      let visual = 0;
      let started = false;
      for (let i = 0; i < scheduledNotes.length; i += 1) {
        if (scheduledNotes[i].time <= now) {
          visual = scheduledNotes[i].step;
          started = true;
        } else {
          break;
        }
      }
      pruneScheduled(now);
      return started ? visual : 0;
    }

    function play() {
      if (running) return;
      running = true;
      currentStep = 0;
      scheduledNotes = [];
      nextNoteTime = engine.ctx.currentTime + START_DELAY;
      scheduler();
    }

    function stop() {
      running = false;
      if (timer != null) {
        clearTimeout(timer);
        timer = null;
      }
      scheduledNotes = [];
      currentStep = 0;
    }

    function isPlaying() {
      return running;
    }

    function setBpm(value) {
      bpm = clampNumber(Number(value), 60, 180);
    }

    function setSwing(value) {
      swing = clampNumber(Number(value), 0, 0.75);
    }

    function getTransport() {
      return {
        bpm: bpm,
        swing: swing,
        playing: running,
        currentStep: getCurrentStep(),
      };
    }

    function validTrackStep(track, step) {
      return TRACK_IDS.indexOf(track) !== -1 && step >= 0 && step < STEP_COUNT;
    }

    function toggleStep(track, step) {
      if (!validTrackStep(track, step)) return;
      pattern[track][step] = !pattern[track][step];
    }

    function setStep(track, step, on) {
      if (!validTrackStep(track, step)) return;
      pattern[track][step] = Boolean(on);
    }

    function getPattern() {
      return TR808.clonePattern(pattern);
    }

    function setPattern(next) {
      pattern = TR808.clonePattern(next);
    }

    function clearPattern() {
      pattern = TR808.emptyPattern();
    }

    function setBassNotes(notes) {
      api.bassNotes = copyBassNotes(notes);
    }

    function getBassNotes() {
      return api.bassNotes.slice();
    }

    api.play = play;
    api.stop = stop;
    api.isPlaying = isPlaying;
    api.setBpm = setBpm;
    api.setSwing = setSwing;
    api.getTransport = getTransport;
    api.toggleStep = toggleStep;
    api.setStep = setStep;
    api.getPattern = getPattern;
    api.setPattern = setPattern;
    api.clearPattern = clearPattern;
    api.setBassNotes = setBassNotes;
    api.getBassNotes = getBassNotes;
    api.getCurrentStep = getCurrentStep;
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
