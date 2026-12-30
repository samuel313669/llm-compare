/**
 * Factory Presets, Track Metadata & Musical Pattern Generator
 * Pure native JS — registers TR808.Presets with 7 tracks, 4 classic presets,
 * MIDI note helpers, deep-cloning, and a cohesive groove/acid generator.
 */
(function initPresets() {
  const STEPS = 16;

  const TRACKS = [
    { id: 'bd', label: 'BD', name: 'KICK', type: 'drum', color: '#ff4d2e' },
    { id: 'sd', label: 'SD', name: 'SNARE', type: 'drum', color: '#ff8a1f' },
    { id: 'cp', label: 'CP', name: 'CLAP', type: 'drum', color: '#f5b82e' },
    { id: 'ch', label: 'CH', name: 'CL.HAT', type: 'drum', color: '#e9e6df' },
    { id: 'oh', label: 'OH', name: 'OP.HAT', type: 'drum', color: '#8fd9b6' },
    { id: 'cb', label: 'CB', name: 'COWBELL', type: 'drum', color: '#ff6e6e' },
    { id: 'bass', label: 'BS', name: 'ACID BASS', type: 'synth', color: '#47e69b' },
  ];

  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

  // Curated bass pitch range (E1..G3, MIDI 28..55) covering every preset note with headroom.
  const BASS_EDIT_NOTES = [];
  for (let m = 28; m <= 55; m += 1) {
    BASS_EDIT_NOTES.push(m);
  }

  function midiToNoteName(midi) {
    const n = Math.round(Number(midi));
    if (!Number.isFinite(n)) return '---';
    const name = NOTE_NAMES[((n % 12) + 12) % 12];
    const octave = Math.floor(n / 12) - 1;
    return name + octave;
  }

  function bassStep(note, accent, slide, gate) {
    const clampedNote = Math.max(28, Math.min(60, Math.round(Number(note))));
    const clampedGate =
      typeof gate === 'number' && Number.isFinite(gate)
        ? Math.max(0.72, Math.min(1.18, Number(gate.toFixed(2))))
        : 0.85;
    return {
      note: clampedNote,
      accent: Boolean(accent),
      slide: Boolean(slide),
      gate: clampedGate,
    };
  }

  function defaultVolumes() {
    return {
      bd: 1.0,
      sd: 0.86,
      cp: 0.78,
      ch: 0.68,
      oh: 0.68,
      cb: 0.48,
      bass: 0.92,
    };
  }

  function createDefaultMutes() {
    const mutes = {};
    for (let i = 0; i < TRACKS.length; i += 1) {
      mutes[TRACKS[i].id] = false;
    }
    return mutes;
  }

  function createEmptyPattern() {
    return {
      bd: new Array(STEPS).fill(0),
      sd: new Array(STEPS).fill(0),
      cp: new Array(STEPS).fill(0),
      ch: new Array(STEPS).fill(0),
      oh: new Array(STEPS).fill(0),
      cb: new Array(STEPS).fill(0),
      bass: new Array(STEPS).fill(null),
    };
  }

  function cloneSteps(steps) {
    const out = {};
    for (let i = 0; i < TRACKS.length; i += 1) {
      const track = TRACKS[i];
      const src = steps && Array.isArray(steps[track.id]) ? steps[track.id] : [];
      if (track.type === 'synth') {
        const arr = new Array(STEPS);
        for (let s = 0; s < STEPS; s += 1) {
          const cell = src[s];
          arr[s] = cell && typeof cell === 'object' ? Object.assign({}, cell) : null;
        }
        out[track.id] = arr;
      } else {
        const arr = new Array(STEPS);
        for (let s = 0; s < STEPS; s += 1) {
          const v = Number(src[s]);
          arr[s] = v === 2 ? 2 : v === 1 ? 1 : 0;
        }
        out[track.id] = arr;
      }
    }
    return out;
  }

  const PRESETS = [
    {
      id: 'hiphop',
      name: 'Classic Hip-Hop',
      shortName: 'HIP-HOP',
      description: 'Boom-bap 92 BPM pocket with swung hats, crisp clap, and warm C-minor sub bass.',
      bpm: 92,
      swing: 28,
      synth: {
        waveform: 'sawtooth',
        cutoff: 480,
        resonance: 4.5,
        envMod: 0.55,
        attack: 0.006,
        decay: 0.18,
        sustain: 0.22,
        release: 0.12,
        detune: 5,
        reverb: 0.10,
        volume: 0.80,
      },
      volumes: {
        bd: 1.02,
        sd: 0.88,
        cp: 0.72,
        ch: 0.68,
        oh: 0.56,
        cb: 0.42,
        bass: 0.92,
      },
      mutes: createDefaultMutes(),
      steps: {
        bd: [2, 0, 0, 0, 0, 0, 0, 1, 2, 0, 1, 0, 0, 0, 1, 0],
        sd: [0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 2, 0, 0, 1],
        cp: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
        ch: [2, 1, 1, 0, 2, 1, 0, 1, 2, 0, 1, 1, 2, 1, 0, 1],
        oh: [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
        cb: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
        bass: [
          bassStep(36, true, false, 1.05),  // C2
          null,
          null,
          bassStep(39, false, false, 0.85), // Eb2
          null,
          null,
          bassStep(36, false, false, 0.78), // C2
          bassStep(41, true, true, 0.92),   // F2 slide
          bassStep(43, true, false, 1.00),  // G2
          null,
          bassStep(39, false, false, 0.82), // Eb2
          null,
          null,
          bassStep(34, false, false, 0.88), // Bb1
          bassStep(36, true, true, 0.96),   // C2 slide
          null,
        ],
      },
    },
    {
      id: 'house',
      name: 'Deep House',
      shortName: 'HOUSE',
      description: 'Swung 122 BPM four-on-the-floor with offbeat open hats and bouncy F-minor bass.',
      bpm: 122,
      swing: 32,
      synth: {
        waveform: 'square',
        cutoff: 620,
        resonance: 5.8,
        envMod: 0.68,
        attack: 0.004,
        decay: 0.19,
        sustain: 0.16,
        release: 0.11,
        detune: 7,
        reverb: 0.18,
        volume: 0.82,
      },
      volumes: {
        bd: 1.04,
        sd: 0.48,
        cp: 0.84,
        ch: 0.66,
        oh: 0.78,
        cb: 0.36,
        bass: 0.94,
      },
      mutes: createDefaultMutes(),
      steps: {
        bd: [2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0],
        sd: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0],
        cp: [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
        ch: [1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 0, 1],
        oh: [0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0],
        cb: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0],
        bass: [
          bassStep(29, true, false, 0.85),  // F1
          null,
          null,
          bassStep(36, false, false, 0.90), // C2
          null,
          bassStep(32, false, false, 0.82), // Ab1
          bassStep(39, true, false, 0.88),  // Eb2
          null,
          bassStep(29, true, false, 0.85),  // F1
          null,
          bassStep(41, false, false, 0.78), // F2
          bassStep(43, false, true, 0.92),  // G2 slide
          null,
          bassStep(39, false, false, 0.86), // Eb2
          bassStep(32, true, false, 0.94),  // Ab1
          bassStep(36, false, true, 0.84),  // C2 slide
        ],
      },
    },
    {
      id: 'techno',
      name: 'Detroit Techno',
      shortName: 'TECHNO',
      description: 'Driving 134 BPM warehouse groove with 808 cowbell hook and squelchy 303 acid line.',
      bpm: 134,
      swing: 10,
      synth: {
        waveform: 'sawtooth',
        cutoff: 520,
        resonance: 13.5,
        envMod: 0.88,
        attack: 0.003,
        decay: 0.16,
        sustain: 0.18,
        release: 0.09,
        detune: 3,
        reverb: 0.20,
        volume: 0.86,
      },
      volumes: {
        bd: 1.08,
        sd: 0.68,
        cp: 0.82,
        ch: 0.70,
        oh: 0.72,
        cb: 0.74,
        bass: 0.96,
      },
      mutes: createDefaultMutes(),
      steps: {
        bd: [2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 1],
        sd: [0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 2, 0, 1, 0],
        cp: [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1],
        ch: [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1],
        oh: [0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0],
        cb: [1, 0, 0, 2, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 2],
        bass: [
          bassStep(33, true, false, 0.80),  // A1
          bassStep(45, true, true, 1.08),   // A2 octave slide
          bassStep(33, false, false, 0.72), // A1
          bassStep(36, false, false, 0.86), // C2
          null,
          bassStep(45, true, false, 0.76),  // A2 accent
          bassStep(43, false, true, 1.12),  // G2 slide
          bassStep(40, false, false, 0.74), // E2
          bassStep(33, true, false, 0.84),  // A1
          bassStep(33, false, false, 0.72), // A1
          bassStep(48, true, true, 1.15),   // C3 scream slide
          bassStep(43, false, true, 0.98),  // G2 slide
          null,
          bassStep(38, false, false, 0.78), // D2
          bassStep(40, true, true, 1.10),   // E2 slide
          bassStep(45, true, false, 0.75),  // A2 turnaround
        ],
      },
    },
    {
      id: 'synthwave',
      name: 'Synthwave',
      shortName: 'SYNTHWAVE',
      description: 'Retro 108 BPM drive with huge snare, rolling octave A-minor bass, and wide sheen.',
      bpm: 108,
      swing: 4,
      synth: {
        waveform: 'sawtooth',
        cutoff: 1450,
        resonance: 3.8,
        envMod: 0.62,
        attack: 0.005,
        decay: 0.15,
        sustain: 0.35,
        release: 0.16,
        detune: 11,
        reverb: 0.26,
        volume: 0.84,
      },
      volumes: {
        bd: 1.02,
        sd: 0.96,
        cp: 0.84,
        ch: 0.64,
        oh: 0.62,
        cb: 0.34,
        bass: 0.90,
      },
      mutes: createDefaultMutes(),
      steps: {
        bd: [2, 0, 0, 0, 0, 0, 1, 0, 2, 0, 0, 1, 0, 0, 1, 0],
        sd: [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1],
        cp: [0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0],
        ch: [1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1],
        oh: [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 2, 0],
        cb: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
        bass: [
          bassStep(33, true, false, 0.86),  // A1
          bassStep(45, false, false, 0.80), // A2
          bassStep(33, false, false, 0.82), // A1
          bassStep(40, false, false, 0.82), // E2
          bassStep(33, false, false, 0.84), // A1
          bassStep(45, false, false, 0.80), // A2
          bassStep(36, false, false, 0.84), // C2
          bassStep(40, false, true, 0.90),  // E2 slide
          bassStep(29, true, false, 0.88),  // F1
          bassStep(41, false, false, 0.80), // F2
          bassStep(29, false, false, 0.82), // F1
          bassStep(41, false, false, 0.80), // F2
          bassStep(31, true, false, 0.88),  // G1
          bassStep(43, false, false, 0.80), // G2
          bassStep(31, false, false, 0.82), // G1
          bassStep(43, false, false, 0.82), // G2
        ],
      },
    },
  ];

  function getPresetById(id) {
    if (typeof id !== 'string') return null;
    for (let i = 0; i < PRESETS.length; i += 1) {
      if (PRESETS[i].id === id) return PRESETS[i];
    }
    return null;
  }

  function clonePreset(id) {
    const src = getPresetById(id) || getPresetById('hiphop') || PRESETS[0];
    return {
      id: src.id,
      name: src.name,
      shortName: src.shortName,
      description: src.description,
      bpm: src.bpm,
      swing: src.swing,
      synth: Object.assign({}, src.synth),
      volumes: Object.assign({}, src.volumes),
      mutes: Object.assign({}, src.mutes),
      steps: cloneSteps(src.steps),
    };
  }

  function generateRandomPattern(options) {
    const opts = options && typeof options === 'object' ? options : {};
    const validHints = ['hiphop', 'house', 'techno', 'synthwave'];
    const hint =
      typeof opts.presetHint === 'string' && validHints.indexOf(opts.presetHint) !== -1
        ? opts.presetHint
        : validHints[Math.floor(Math.random() * validHints.length)];

    const rawDensity = Number(opts.density);
    const density = Number.isFinite(rawDensity)
      ? Math.max(0.15, Math.min(1.0, rawDensity))
      : 0.58;

    const defaultRoots = {
      hiphop: 36,    // C2
      house: 29,     // F1
      techno: 33,    // A1
      synthwave: 33, // A1
    };
    const rootPool = [29, 31, 33, 34, 36, 38, 40];
    const rawRoot = Number(opts.rootMidi);
    const rootMidi = Number.isFinite(rawRoot)
      ? Math.max(28, Math.min(43, Math.round(rawRoot)))
      : defaultRoots[hint] || rootPool[Math.floor(Math.random() * rootPool.length)];

    const steps = createEmptyPattern();
    const chance = (p) => Math.random() < Math.max(0, Math.min(1, p));
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    // 1. Kick (BD): always anchor downbeat step 0
    steps.bd[0] = 2;
    if (hint === 'house' || hint === 'techno') {
      steps.bd[4] = 2;
      steps.bd[8] = 2;
      steps.bd[12] = 2;
      if (chance(0.45 * density)) steps.bd[15] = 1;
      if (hint === 'techno' && chance(0.35 * density)) steps.bd[14] = 1;
      if (hint === 'house' && chance(0.28 * density)) steps.bd[11] = 1;
    } else if (hint === 'synthwave') {
      steps.bd[8] = 2;
      if (chance(0.72)) steps.bd[6] = 1;
      if (chance(0.65)) steps.bd[14] = 1;
      if (chance(0.5 * density)) steps.bd[11] = 1;
      if (chance(0.3 * density)) steps.bd[3] = 1;
    } else {
      // Classic hip-hop syncopated pocket
      const hiphopKickSlots = [
        [7, 8, 10, 14],
        [3, 8, 10, 13],
        [6, 8, 10, 14],
        [2, 7, 10, 14],
      ];
      const template = pick(hiphopKickSlots);
      for (let i = 0; i < template.length; i += 1) {
        const s = template[i];
        steps.bd[s] = s === 8 || s === 10 ? 2 : 1;
      }
      if (chance(0.45 * density) && !steps.bd[15]) steps.bd[15] = 1;
    }

    // 2. Snare (SD) & Clap (CP): anchor backbeats 4 and 12 + occasional ghost notes
    steps.sd[4] = hint === 'house' ? 1 : 2;
    steps.sd[12] = hint === 'house' ? 1 : 2;
    steps.cp[4] = hint === 'hiphop' ? 1 : 2;
    steps.cp[12] = 2;

    const ghostSlots = [1, 3, 7, 9, 11, 14, 15];
    for (let i = 0; i < ghostSlots.length; i += 1) {
      const s = ghostSlots[i];
      if (steps.bd[s] === 2) continue;
      if (chance((hint === 'techno' ? 0.32 : 0.22) * density)) {
        steps.sd[s] = 1;
      }
    }
    if (chance(0.38 * density)) {
      steps.cp[15] = 1;
    } else if (hint === 'hiphop' && chance(0.25 * density)) {
      steps.cp[11] = 1;
    }

    // 3. Hi-hats (CH / OH): pair open hats with closed hat chokes cleanly
    const ohPositions =
      hint === 'house' || hint === 'techno'
        ? [2, 6, 10, 14]
        : hint === 'synthwave'
          ? chance(0.5) ? [6, 14] : [2, 10, 14]
          : chance(0.5) ? [6, 14] : [2, 14];

    for (let s = 0; s < STEPS; s += 1) {
      const isDownbeat = s % 4 === 0;
      const isEighth = s % 2 === 0;
      let hitProb = 0.28 + 0.52 * density;
      if (hint === 'techno' || hint === 'synthwave') {
        hitProb = isEighth ? 0.94 : 0.58 + 0.34 * density;
      } else if (hint === 'house') {
        hitProb = isDownbeat ? 0.92 : isEighth ? 0.24 : 0.55 + 0.35 * density;
      } else {
        hitProb = isEighth ? 0.86 : 0.34 + 0.42 * density;
      }
      if (chance(hitProb)) {
        steps.ch[s] = isDownbeat && chance(0.5) ? 2 : 1;
      }
    }

    // Carve OH hits and ensure the following step chokes cleanly via CH
    for (let i = 0; i < ohPositions.length; i += 1) {
      const ohStep = ohPositions[i];
      const keep =
        hint === 'house' || hint === 'techno' ? true : i === ohPositions.length - 1 || chance(0.75);
      if (!keep) continue;
      steps.oh[ohStep] = chance(0.55) ? 2 : 1;
      steps.ch[ohStep] = 0;
      const chokeStep = (ohStep + 1) % STEPS;
      if (steps.oh[chokeStep] === 0) {
        steps.ch[chokeStep] = 1;
      }
    }

    // 4. Cowbell (CB): sparse syncopated percussion hook
    const cbCandidates = [2, 3, 6, 7, 10, 11, 13, 14, 15];
    const maxCbHits = hint === 'techno' ? 5 : 3;
    let cbCount = 0;
    if (hint === 'techno' && chance(0.75)) {
      steps.cb[0] = 1;
      cbCount += 1;
    }
    for (let i = 0; i < cbCandidates.length && cbCount < maxCbHits; i += 1) {
      const s = cbCandidates[i];
      const prob = (hint === 'techno' ? 0.42 : 0.24) * density;
      if (chance(prob)) {
        steps.cb[s] = cbCount === maxCbHits - 1 && chance(0.5) ? 2 : 1;
        cbCount += 1;
      }
    }

    // 5. Scale-locked Minor / Dorian Acid Bassline
    const minorScale = [0, 3, 5, 7, 10, 12];
    const dorianScale = [0, 2, 3, 5, 7, 9, 10, 12];
    const scale = hint === 'house' || chance(0.4) ? dorianScale : minorScale;
    const weightedDegrees = [0, 0, 0, 3, 5, 7, 7, 10, 12];

    let prevNote = null;
    for (let s = 0; s < STEPS; s += 1) {
      if (hint === 'synthwave') {
        // Rolling pulsing synthwave bass across 16 steps
        const chordOffset = s < 8 ? 0 : s < 12 ? -4 : -2;
        const base = Math.max(28, Math.min(43, rootMidi + chordOffset));
        const isHigh = s % 2 === 1;
        const note = isHigh
          ? Math.min(55, base + (s % 4 === 3 && chance(0.5) ? 7 : 12))
          : s % 8 === 6 && chance(0.6)
            ? base + 3
            : base;
        const accent = s === 0 || s === 8 || s === 12;
        const slide = s === 7 && prevNote !== null && prevNote !== note && chance(0.55);
        steps.bass[s] = bassStep(note, accent, slide, 0.78 + Math.random() * 0.14);
        prevNote = note;
        continue;
      }

      const isStrongBeat = s === 0 || s === 8;
      const isBackbeat = s === 4 || s === 12;
      let noteProb = 0.28 + 0.48 * density;
      if (isStrongBeat) {
        noteProb = s === 0 ? 1.0 : 0.85;
      } else if (isBackbeat) {
        noteProb = hint === 'techno' ? 0.18 * density : 0.12;
      } else if (hint === 'techno') {
        noteProb = 0.46 + 0.40 * density;
      } else if (hint === 'house' && (s === 3 || s === 6 || s === 10 || s === 14)) {
        noteProb = 0.72;
      }

      if (!chance(noteProb)) {
        prevNote = null;
        continue;
      }

      let interval;
      if (s === 0) {
        interval = 0;
      } else if (s === 8 && chance(0.65)) {
        interval = chance(0.75) ? 0 : 7;
      } else if (chance(0.55)) {
        interval = pick(weightedDegrees);
      } else {
        interval = pick(scale);
      }

      // Occasional octave acid jump
      if (hint === 'techno' && s !== 0 && chance(0.28)) {
        interval += 12;
      }

      const note = Math.max(28, Math.min(55, rootMidi + interval));
      const accent =
        s === 0 || (chance((hint === 'techno' ? 0.42 : 0.26) * (0.6 + density * 0.4)));
      const slide =
        prevNote !== null &&
        prevNote !== note &&
        chance(hint === 'techno' ? 0.36 : 0.18);
      const gate = slide ? 0.96 + Math.random() * 0.20 : 0.72 + Math.random() * 0.26;

      steps.bass[s] = bassStep(note, accent, slide, gate);
      prevNote = note;
    }

    return steps;
  }

  TR808.Presets = {
    TRACKS,
    NOTE_NAMES,
    BASS_EDIT_NOTES,
    PRESETS,
    defaultVolumes,
    midiToNoteName,
    getPresetById,
    clonePreset,
    createEmptyPattern,
    generateRandomPattern,
  };
})();
