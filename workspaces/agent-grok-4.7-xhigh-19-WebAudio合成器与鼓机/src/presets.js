(function (global) {
  const TR808 = (global.TR808 = global.TR808 || {});

  const TRACK_IDS = ['kick', 'snare', 'ch', 'oh', 'clap', 'bass'];
  const STEP_COUNT = 16;
  const PRESET_NAMES = ['Classic Hip-Hop', 'Deep House', 'Detroit Techno', 'Synthwave'];

  TR808.PRESET_NAMES = PRESET_NAMES.slice();

  function steps(marks) {
    const row = [];
    const text = String(marks || '');
    for (let i = 0; i < STEP_COUNT; i += 1) {
      row.push(text.charAt(i) === 'x');
    }
    return row;
  }

  function emptyRow() {
    const row = [];
    for (let i = 0; i < STEP_COUNT; i += 1) row.push(false);
    return row;
  }

  function cloneRow(src) {
    const row = emptyRow();
    if (!src) return row;
    for (let i = 0; i < STEP_COUNT; i += 1) {
      row[i] = Boolean(src[i]);
    }
    return row;
  }

  function clonePattern(pattern) {
    const copy = {};
    TRACK_IDS.forEach(function (id) {
      copy[id] = cloneRow(pattern && pattern[id]);
    });
    return copy;
  }

  function cloneNotes(notes) {
    const copy = [];
    for (let i = 0; i < STEP_COUNT; i += 1) {
      const value = notes && notes[i];
      copy.push(typeof value === 'number' && isFinite(value) ? value : 36);
    }
    return copy;
  }

  function cloneSynth(synth) {
    const src = synth || {};
    return {
      waveform: src.waveform,
      cutoff: src.cutoff,
      resonance: src.resonance,
      attack: src.attack,
      decay: src.decay,
      sustain: src.sustain,
      release: src.release,
    };
  }

  function makePattern(rows) {
    const pattern = {};
    TRACK_IDS.forEach(function (id) {
      pattern[id] = steps(rows[id]);
    });
    return pattern;
  }

  function countHits(pattern) {
    let total = 0;
    TRACK_IDS.forEach(function (id) {
      const row = pattern[id] || [];
      for (let i = 0; i < STEP_COUNT; i += 1) {
        if (row[i]) total += 1;
      }
    });
    return total;
  }

  function chance(p) {
    return Math.random() < p;
  }

  const PRESETS = {
    'Classic Hip-Hop': {
      name: 'Classic Hip-Hop',
      bpm: 90,
      swing: 0.24,
      pattern: makePattern({
        kick:  'x.....x...x.....',
        snare: '....x.......x...',
        ch:    'x.x.x.x.x.x.x.x.',
        oh:    '..............x.',
        clap:  '............x...',
        bass:  'x.....x...x...x.',
      }),
      bassNotes: [36, 36, 36, 34, 36, 36, 39, 36, 41, 41, 36, 36, 34, 34, 36, 43],
      synth: {
        waveform: 'triangle',
        cutoff: 680,
        resonance: 5.5,
        attack: 0.018,
        decay: 0.24,
        sustain: 0.48,
        release: 0.2,
      },
    },
    'Deep House': {
      name: 'Deep House',
      bpm: 122,
      swing: 0.08,
      pattern: makePattern({
        kick:  'x...x...x...x...',
        snare: '................',
        ch:    'xx.xxx.xxx.xxx.x',
        oh:    '..x...x...x...x.',
        clap:  '....x.......x...',
        bass:  'x.....x.x.....x.',
      }),
      bassNotes: [36, 36, 36, 36, 36, 36, 43, 36, 36, 36, 36, 36, 41, 41, 39, 36],
      synth: {
        waveform: 'sawtooth',
        cutoff: 1280,
        resonance: 9,
        attack: 0.006,
        decay: 0.14,
        sustain: 0.32,
        release: 0.11,
      },
    },
    'Detroit Techno': {
      name: 'Detroit Techno',
      bpm: 130,
      swing: 0.02,
      pattern: makePattern({
        kick:  'x...x...x...x...',
        snare: '................',
        ch:    'xxxxxxxxxxxxxxxx',
        oh:    '......x.......x.',
        clap:  '....x.......x...',
        bass:  'xx.xx.xxxx.x.xx.',
      }),
      bassNotes: [36, 36, 48, 36, 39, 36, 36, 43, 36, 36, 48, 41, 36, 39, 36, 34],
      synth: {
        waveform: 'sawtooth',
        cutoff: 380,
        resonance: 16,
        attack: 0.002,
        decay: 0.11,
        sustain: 0.12,
        release: 0.07,
      },
    },
    'Synthwave': {
      name: 'Synthwave',
      bpm: 104,
      swing: 0.04,
      pattern: makePattern({
        kick:  'x...x...x...x...',
        snare: '....x.......x...',
        ch:    'x.x.x.x.x.x.x.x.',
        oh:    '................',
        clap:  '................',
        bass:  'x.x.x.x.x.x.x.x.',
      }),
      bassNotes: [36, 36, 36, 36, 43, 43, 43, 43, 36, 36, 36, 36, 41, 41, 39, 39],
      synth: {
        waveform: 'square',
        cutoff: 1760,
        resonance: 3.8,
        attack: 0.01,
        decay: 0.2,
        sustain: 0.58,
        release: 0.18,
      },
    },
  };

  function unstackHats(name) {
    const pattern = PRESETS[name].pattern;
    for (let i = 0; i < STEP_COUNT; i += 1) {
      if (pattern.oh[i]) pattern.ch[i] = false;
    }
  }
  PRESET_NAMES.forEach(unstackHats);

  TR808.listPresets = function listPresets() {
    return PRESET_NAMES.slice();
  };

  TR808.getPreset = function getPreset(name) {
    const preset = PRESETS[name];
    if (!preset) return null;
    return {
      name: preset.name,
      bpm: preset.bpm,
      swing: preset.swing,
      pattern: clonePattern(preset.pattern),
      bassNotes: cloneNotes(preset.bassNotes),
      synth: cloneSynth(preset.synth),
    };
  };

  TR808.randomizePattern = function randomizePattern() {
    const pattern = {};
    TRACK_IDS.forEach(function (id) {
      pattern[id] = emptyRow();
    });
    const bassNotes = cloneNotes([36, 36, 36, 36, 39, 39, 36, 36, 41, 41, 36, 36, 34, 34, 36, 43]);

    const downbeats = [0, 4, 8, 12];
    downbeats.forEach(function (step) {
      if (chance(step === 0 ? 0.95 : 0.62)) pattern.kick[step] = true;
    });
    [2, 3, 6, 7, 10, 11, 14].forEach(function (step) {
      if (chance(0.28)) pattern.kick[step] = true;
    });
    if (!pattern.kick.some(Boolean)) pattern.kick[0] = true;

    if (chance(0.88)) pattern.snare[4] = true;
    if (chance(0.88)) pattern.snare[12] = true;
    if (chance(0.22)) pattern.snare[7] = true;
    if (chance(0.18)) pattern.snare[15] = true;

    if (chance(0.42)) pattern.clap[4] = true;
    if (chance(0.42)) pattern.clap[12] = true;
    if (!pattern.snare[4] && !pattern.clap[4] && chance(0.7)) pattern.clap[4] = true;
    if (!pattern.snare[12] && !pattern.clap[12] && chance(0.7)) pattern.clap[12] = true;

    for (let i = 0; i < STEP_COUNT; i += 1) {
      if (i % 2 === 0) pattern.ch[i] = chance(0.92);
      else pattern.ch[i] = chance(0.58);
    }
    [2, 6, 10, 14].forEach(function (step) {
      if (chance(0.38)) {
        pattern.oh[step] = true;
        pattern.ch[step] = false;
      }
    });

    const bassCandidates = [0, 3, 4, 6, 8, 10, 11, 12, 14, 15];
    const bassScale = [36, 36, 39, 41, 34, 43, 36, 31];
    bassCandidates.forEach(function (step) {
      if (chance(step === 0 || step === 8 ? 0.72 : 0.38)) {
        pattern.bass[step] = true;
        bassNotes[step] = bassScale[Math.floor(Math.random() * bassScale.length)];
      }
    });
    if (!pattern.bass.some(Boolean)) {
      pattern.bass[0] = true;
      bassNotes[0] = 36;
    }

    if (countHits(pattern) < 8) {
      pattern.kick[0] = true;
      pattern.snare[4] = true;
      pattern.snare[12] = true;
      for (let i = 0; i < STEP_COUNT; i += 2) {
        if (!pattern.oh[i]) pattern.ch[i] = true;
      }
    }

    return {
      pattern: clonePattern(pattern),
      bassNotes: cloneNotes(bassNotes),
    };
  };
})(typeof window !== 'undefined' ? window : globalThis);
