/**
 * TR-808 Workstation — Module 2A: Track Definitions, Classic Presets & Pattern Utilities
 * Pure Vanilla JS (zero external dependencies, single-file safe)
 *
 * Exports on window.TR808:
 *   - TR808.TRACKS
 *   - TR808.PRESETS
 *   - TR808.clonePattern(pattern)
 *   - TR808.createEmptyPattern()
 *   - TR808.generateRandomPattern()
 *   - TR808.getPresetById(idOrIndex)
 */
(function (TR808) {
  'use strict';

  var STEP_COUNT = 16;

  // Ordered track definitions matching TR-808 Drum Engine + Acid Bass Synth Engine
  var TRACKS = [
    { id: 'kick',      short: 'BD', name: 'Bass Drum',  type: 'drum',  color: '#E03A26', defaultVolume: 1.00 },
    { id: 'snare',     short: 'SD', name: 'Snare Drum', type: 'drum',  color: '#EA7317', defaultVolume: 0.90 },
    { id: 'closedHat', short: 'CH', name: 'Closed Hat', type: 'drum',  color: '#EBB818', defaultVolume: 0.72 },
    { id: 'openHat',   short: 'OH', name: 'Open Hat',   type: 'drum',  color: '#E6D6A8', defaultVolume: 0.70 },
    { id: 'clap',      short: 'CP', name: 'Hand Clap',  type: 'drum',  color: '#E05A47', defaultVolume: 0.84 },
    { id: 'cowbell',   short: 'CB', name: 'Cowbell',    type: 'drum',  color: '#D49B2A', defaultVolume: 0.62 },
    { id: 'bass',      short: 'BS', name: 'Acid Bass',  type: 'synth', color: '#33FF88', defaultVolume: 0.85 }
  ];

  // Default C-minor bassline template for empty patterns (all notes in MIDI 28..55)
  var DEFAULT_CMINOR_BASS_NOTES = [
    36, 36, 39, 36,
    41, 36, 43, 39,
    36, 36, 39, 41,
    43, 41, 39, 34
  ];

  // Four ready-to-groove classic presets (0 = off, 1 = normal, 2 = accent)
  var PRESETS = [
    {
      id: 'hiphop',
      name: 'Classic Hip-Hop',
      bpm: 92,
      swing: 18,
      synthPatch: {
        waveform: 'sawtooth',
        cutoff: 520,
        resonance: 4.5,
        filterEnv: 0.42,
        attack: 0.008,
        decay: 0.28,
        sustain: 0.42,
        release: 0.20
      },
      volumes: {
        kick: 1.00,
        snare: 0.92,
        closedHat: 0.70,
        openHat: 0.66,
        clap: 0.74,
        cowbell: 0.56,
        bass: 0.88
      },
      steps: {
        kick:      [2, 0, 0, 1,  0, 0, 1, 0,  1, 0, 2, 0,  0, 0, 1, 0],
        snare:     [0, 0, 0, 0,  2, 0, 0, 0,  0, 0, 0, 0,  2, 0, 0, 0],
        closedHat: [1, 0, 1, 1,  1, 0, 1, 0,  1, 0, 1, 1,  1, 0, 0, 1],
        openHat:   [0, 0, 0, 0,  0, 0, 0, 0,  0, 0, 0, 0,  0, 0, 1, 0],
        clap:      [0, 0, 0, 0,  1, 0, 0, 0,  0, 0, 0, 0,  2, 0, 0, 0],
        cowbell:   [0, 0, 0, 0,  0, 0, 0, 1,  0, 0, 0, 2,  0, 0, 0, 0],
        bass:      [2, 0, 0, 1,  0, 0, 1, 0,  1, 0, 2, 0,  0, 0, 1, 1]
      },
      // Moody C-minor 808 bassline: C2(36), Eb2(39), F2(41), G2(43), Bb1(34)
      bassNotes: [
        36, 36, 39, 39,
        36, 39, 41, 39,
        43, 41, 39, 36,
        39, 36, 41, 34
      ]
    },
    {
      id: 'house',
      name: 'Deep House',
      bpm: 122,
      swing: 22,
      synthPatch: {
        waveform: 'square',
        cutoff: 680,
        resonance: 5.5,
        filterEnv: 0.55,
        attack: 0.005,
        decay: 0.22,
        sustain: 0.28,
        release: 0.14
      },
      volumes: {
        kick: 1.00,
        snare: 0.74,
        closedHat: 0.72,
        openHat: 0.74,
        clap: 0.86,
        cowbell: 0.50,
        bass: 0.86
      },
      steps: {
        kick:      [2, 0, 0, 0,  2, 0, 0, 0,  2, 0, 0, 0,  2, 0, 0, 0],
        snare:     [0, 0, 0, 0,  0, 0, 0, 1,  0, 0, 0, 0,  0, 0, 0, 1],
        closedHat: [1, 0, 0, 1,  1, 0, 0, 1,  1, 0, 0, 1,  1, 0, 0, 1],
        openHat:   [0, 0, 1, 0,  0, 0, 1, 0,  0, 0, 1, 0,  0, 0, 1, 0],
        clap:      [0, 0, 0, 0,  2, 0, 0, 0,  0, 0, 0, 0,  2, 0, 0, 0],
        cowbell:   [0, 0, 0, 0,  0, 1, 0, 0,  0, 0, 0, 1,  0, 0, 0, 0],
        bass:      [2, 0, 0, 1,  0, 0, 2, 0,  0, 1, 0, 1,  0, 0, 2, 0]
      },
      // Soulful F-minor deep house bassline: F1(29), G#1(32), Bb1(34), C2(36), Eb2(39), F2(41)
      bassNotes: [
        29, 29, 32, 36,
        29, 34, 39, 36,
        29, 41, 39, 34,
        29, 36, 32, 34
      ]
    },
    {
      id: 'techno',
      name: 'Detroit Techno',
      bpm: 134,
      swing: 6,
      synthPatch: {
        waveform: 'sawtooth',
        cutoff: 950,
        resonance: 12.5,
        filterEnv: 0.78,
        attack: 0.003,
        decay: 0.16,
        sustain: 0.20,
        release: 0.09
      },
      volumes: {
        kick: 1.00,
        snare: 0.86,
        closedHat: 0.76,
        openHat: 0.72,
        clap: 0.80,
        cowbell: 0.66,
        bass: 0.88
      },
      steps: {
        kick:      [2, 0, 0, 0,  2, 0, 0, 0,  2, 0, 0, 0,  2, 0, 0, 1],
        snare:     [0, 0, 0, 0,  2, 0, 0, 0,  0, 0, 0, 0,  2, 0, 1, 0],
        closedHat: [1, 1, 0, 1,  1, 1, 0, 1,  1, 1, 0, 1,  1, 1, 0, 1],
        openHat:   [0, 0, 2, 0,  0, 0, 1, 0,  0, 0, 2, 0,  0, 0, 1, 0],
        clap:      [0, 0, 0, 0,  1, 0, 0, 0,  0, 0, 0, 0,  2, 0, 0, 0],
        cowbell:   [0, 0, 0, 1,  0, 0, 1, 0,  0, 0, 0, 1,  0, 0, 1, 0],
        bass:      [2, 1, 0, 2,  0, 1, 2, 0,  1, 0, 2, 1,  0, 2, 0, 1]
      },
      // Squelchy 303-style A-minor acid bassline: A1(33), C2(36), D2(38), E2(40), G2(43), A2(45)
      bassNotes: [
        33, 33, 36, 45,
        33, 40, 43, 38,
        33, 36, 45, 40,
        38, 36, 40, 43
      ]
    },
    {
      id: 'synthwave',
      name: 'Synthwave',
      bpm: 108,
      swing: 0,
      synthPatch: {
        waveform: 'sawtooth',
        cutoff: 1450,
        resonance: 4.0,
        filterEnv: 0.48,
        attack: 0.004,
        decay: 0.18,
        sustain: 0.48,
        release: 0.16
      },
      volumes: {
        kick: 1.00,
        snare: 0.96,
        closedHat: 0.72,
        openHat: 0.70,
        clap: 0.88,
        cowbell: 0.56,
        bass: 0.90
      },
      steps: {
        kick:      [2, 0, 0, 1,  0, 0, 0, 0,  2, 0, 1, 0,  0, 0, 0, 0],
        snare:     [0, 0, 0, 0,  2, 0, 0, 0,  0, 0, 0, 0,  2, 0, 0, 0],
        closedHat: [1, 0, 1, 0,  1, 0, 1, 1,  1, 0, 1, 0,  1, 0, 0, 1],
        openHat:   [0, 0, 0, 0,  0, 0, 0, 0,  0, 0, 0, 0,  0, 0, 2, 0],
        clap:      [0, 0, 0, 0,  2, 0, 0, 0,  0, 0, 0, 0,  2, 0, 0, 0],
        cowbell:   [0, 0, 1, 0,  0, 0, 0, 0,  0, 0, 1, 0,  0, 0, 0, 0],
        bass:      [2, 1, 1, 1,  2, 1, 1, 1,  2, 1, 1, 1,  2, 1, 1, 1]
      },
      // Pulsing 16th-note A-minor Synthwave octave bassline: Am -> F -> G -> E
      bassNotes: [
        33, 45, 33, 45,
        29, 41, 29, 41,
        31, 43, 31, 43,
        28, 40, 28, 40
      ]
    }
  ];

  // --- Internal helpers ---

  function createZeroSteps() {
    var arr = new Array(STEP_COUNT);
    for (var i = 0; i < STEP_COUNT; i++) {
      arr[i] = 0;
    }
    return arr;
  }

  function normalizeStepValue(val) {
    var n = Number(val);
    if (!Number.isFinite(n) || n <= 0) {
      return 0;
    }
    return n >= 2 ? 2 : 1;
  }

  function normalizeMidiNote(val, fallback) {
    var n = Number(val);
    if (!Number.isFinite(n)) {
      return fallback;
    }
    var rounded = Math.round(n);
    if (rounded < 28) return 28;
    if (rounded > 55) return 55;
    return rounded;
  }

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function pickRandom(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function shuffleCopy(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  // --- Public pattern utilities ---

  /**
   * Create a clean empty 16-step pattern with all 7 tracks zeroed
   * and a musical C-minor bassNotes template.
   */
  function createEmptyPattern() {
    var steps = {};
    for (var i = 0; i < TRACKS.length; i++) {
      steps[TRACKS[i].id] = createZeroSteps();
    }
    return {
      steps: steps,
      bassNotes: DEFAULT_CMINOR_BASS_NOTES.slice()
    };
  }

  /**
   * Deep-clone a pattern's `{ steps, bassNotes }` safely.
   */
  function clonePattern(pattern) {
    if (!pattern || typeof pattern !== 'object') {
      return createEmptyPattern();
    }

    var sourceSteps = pattern.steps && typeof pattern.steps === 'object'
      ? pattern.steps
      : {};
    var clonedSteps = {};

    for (var t = 0; t < TRACKS.length; t++) {
      var trackId = TRACKS[t].id;
      var srcRow = Array.isArray(sourceSteps[trackId]) ? sourceSteps[trackId] : null;
      var dstRow = createZeroSteps();
      if (srcRow) {
        var len = Math.min(STEP_COUNT, srcRow.length);
        for (var s = 0; s < len; s++) {
          dstRow[s] = normalizeStepValue(srcRow[s]);
        }
      }
      clonedSteps[trackId] = dstRow;
    }

    var srcNotes = Array.isArray(pattern.bassNotes) ? pattern.bassNotes : null;
    var clonedNotes = new Array(STEP_COUNT);
    for (var n = 0; n < STEP_COUNT; n++) {
      var fallback = DEFAULT_CMINOR_BASS_NOTES[n];
      clonedNotes[n] = srcNotes && n < srcNotes.length
        ? normalizeMidiNote(srcNotes[n], fallback)
        : fallback;
    }

    return {
      steps: clonedSteps,
      bassNotes: clonedNotes
    };
  }

  /**
   * Generate a genuinely musical, danceable 16-step TR-808 + Acid Bass pattern.
   */
  function generateRandomPattern() {
    var pattern = createEmptyPattern();
    var steps = pattern.steps;
    var i;

    // 1. Kick: always accented on step 0 + 2-4 syncopated hits favoring [3, 6, 8, 10, 14]
    steps.kick[0] = 2;
    var extraKickCount = randInt(2, 4);
    var preferredKickPool = shuffleCopy([3, 6, 8, 10, 14]);
    var secondaryKickPool = shuffleCopy([2, 7, 11, 15]);
    var kickPicks = [];

    // Strongly favor classic syncopated pockets, with rare spice hit
    if (Math.random() < 0.25 && extraKickCount >= 3) {
      kickPicks.push(secondaryKickPool[0]);
      for (i = 0; i < extraKickCount - 1; i++) {
        kickPicks.push(preferredKickPool[i]);
      }
    } else {
      for (i = 0; i < extraKickCount; i++) {
        kickPicks.push(preferredKickPool[i]);
      }
    }

    for (i = 0; i < kickPicks.length; i++) {
      var kStep = kickPicks[i];
      steps.kick[kStep] = (kStep === 8 || kStep === 10) && Math.random() < 0.45 ? 2 : 1;
    }

    // 2. Snare & Clap: solid backbeat on 4 & 12 + occasional tasteful ghost note
    var backbeatRoll = Math.random();
    if (backbeatRoll < 0.45) {
      // Classic snare backbeat with layered clap on 12 (and sometimes 4)
      steps.snare[4] = 2;
      steps.snare[12] = 2;
      steps.clap[12] = Math.random() < 0.7 ? 2 : 1;
      if (Math.random() < 0.45) {
        steps.clap[4] = 1;
      }
    } else if (backbeatRoll < 0.75) {
      // House/Electro clap backbeat with subtle snare support
      steps.clap[4] = 2;
      steps.clap[12] = 2;
      if (Math.random() < 0.5) {
        steps.snare[12] = 1;
      }
    } else {
      // Big layered snare + clap on both 4 & 12
      steps.snare[4] = 2;
      steps.snare[12] = 2;
      steps.clap[4] = 2;
      steps.clap[12] = 2;
    }

    // Occasional snare ghost notes for pocket
    if (Math.random() < 0.65) {
      var ghostCandidates = shuffleCopy([7, 9, 14, 15]);
      var ghostCount = Math.random() < 0.35 ? 2 : 1;
      for (i = 0; i < ghostCount; i++) {
        steps.snare[ghostCandidates[i]] = 1;
      }
    }

    // 3. Closed Hats & Open Hats: zero simultaneous overlap, open hat on off-beats choked by next step CH
    var hatStyle = randInt(0, 2);
    if (hatStyle === 0) {
      // Crisp 8th-note foundation with tasteful 16th pickups
      for (i = 0; i < STEP_COUNT; i += 2) {
        steps.closedHat[i] = i % 4 === 0 ? 1 : 1;
      }
      var pickups = shuffleCopy([3, 7, 11, 15]);
      var pickupCount = randInt(1, 3);
      for (i = 0; i < pickupCount; i++) {
        steps.closedHat[pickups[i]] = 1;
      }
    } else if (hatStyle === 1) {
      // Swung hip-hop / electro hat bounce
      var bounceBase = [1, 0, 1, 1,  1, 0, 1, 0,  1, 0, 1, 1,  1, 0, 1, 1];
      for (i = 0; i < STEP_COUNT; i++) {
        steps.closedHat[i] = bounceBase[i];
      }
    } else {
      // Driving 16th-note techno hats with light breathing gaps
      for (i = 0; i < STEP_COUNT; i++) {
        steps.closedHat[i] = (i % 4 === 0) ? 2 : 1;
      }
      var dropCandidates = shuffleCopy([1, 5, 9, 13]);
      var dropCount = randInt(0, 2);
      for (i = 0; i < dropCount; i++) {
        steps.closedHat[dropCandidates[i]] = 0;
      }
    }

    var openHatPatterns = [
      [14],
      [6, 14],
      [2, 10],
      [2, 10, 14],
      [2, 6, 10, 14]
    ];
    var chosenOpenHats = pickRandom(openHatPatterns);
    for (i = 0; i < chosenOpenHats.length; i++) {
      var ohStep = chosenOpenHats[i];
      steps.openHat[ohStep] = Math.random() < 0.35 ? 2 : 1;
      steps.closedHat[ohStep] = 0;                   // Never overlap OH and CH
      steps.closedHat[(ohStep + 1) % STEP_COUNT] = 1; // Guarantee clean choke on next step
    }

    // 4. Cowbell: 2-4 sparse syncopated hits
    var cowbellCount = randInt(2, 4);
    var cowbellPool = shuffleCopy([3, 6, 7, 11, 14, 2, 10, 15]);
    for (i = 0; i < cowbellCount; i++) {
      steps.cowbell[cowbellPool[i]] = (i === 0 && Math.random() < 0.35) ? 2 : 1;
    }

    // 5. Acid Bass: cohesive minor-pentatonic bassline, root in MIDI 33..41, 6-11 active steps
    // Roots correspond to A(33), C(36), D(38), E(40), F(41) — all strictly within 33..41
    var root = pickRandom([33, 36, 38, 40, 41]);
    var pentatonicOffsets = [0, 3, 5, 7, 10, 12];
    var bassNotes = new Array(STEP_COUNT);

    // Build a musical minor-pentatonic note sequence anchored to the root on strong beats
    for (i = 0; i < STEP_COUNT; i++) {
      var offset;
      if (i === 0) {
        offset = 0;
      } else if (i === 4 || i === 8) {
        offset = Math.random() < 0.65 ? 0 : pickRandom([5, 7]);
      } else if (i === 14 || i === 15) {
        // Turnaround leaning toward root (sub-7th or 5th or m3)
        offset = pickRandom([-2, 3, 7, 10]);
      } else {
        offset = pickRandom(pentatonicOffsets);
      }
      bassNotes[i] = normalizeMidiNote(root + offset, root);
    }
    pattern.bassNotes = bassNotes;

    // Choose 6-11 active bass steps locked to the groove
    var targetBassHits = randInt(6, 11);
    var activeBass = {};
    activeBass[0] = true; // Anchor on beat 1

    // Lock 2-3 kick hits into the bassline for tight pocket
    var shuffledKicks = shuffleCopy(kickPicks);
    var lockCount = Math.min(shuffledKicks.length, randInt(2, 3));
    for (i = 0; i < lockCount; i++) {
      activeBass[shuffledKicks[i]] = true;
    }

    // Fill remaining bass hits from groovy syncopated slots first, then any remaining step
    var primaryBassSlots = shuffleCopy([2, 3, 6, 7, 8, 10, 11, 14, 15]);
    var secondaryBassSlots = shuffleCopy([1, 4, 5, 9, 12, 13]);
    var allBassSlots = primaryBassSlots.concat(secondaryBassSlots);
    var currentCount = Object.keys(activeBass).length;

    for (i = 0; i < allBassSlots.length && currentCount < targetBassHits; i++) {
      var candidate = allBassSlots[i];
      if (!activeBass[candidate]) {
        activeBass[candidate] = true;
        currentCount++;
      }
    }

    // Assign normal (1) and occasional acid accents (2)
    var activeIndices = Object.keys(activeBass).map(function (k) { return parseInt(k, 10); });
    var accentCount = 0;
    for (i = 0; i < activeIndices.length; i++) {
      var bStep = activeIndices[i];
      var isOctaveOrHigh = bassNotes[bStep] >= root + 10;
      var accentProb = bStep === 0 ? 0.8 : (isOctaveOrHigh ? 0.45 : 0.2);
      if (Math.random() < accentProb && accentCount < 4) {
        steps.bass[bStep] = 2;
        accentCount++;
      } else {
        steps.bass[bStep] = 1;
      }
    }
    if (accentCount === 0) {
      steps.bass[0] = 2;
    }

    return pattern;
  }

  /**
   * Look up a preset cleanly by ID string (case-insensitive) or numeric index.
   * Returns null if not found.
   */
  function getPresetById(idOrIndex) {
    if (typeof idOrIndex === 'number') {
      if (Number.isInteger(idOrIndex) && idOrIndex >= 0 && idOrIndex < PRESETS.length) {
        return PRESETS[idOrIndex];
      }
      return null;
    }

    if (typeof idOrIndex === 'string') {
      var trimmed = idOrIndex.trim();
      if (trimmed === '') {
        return null;
      }
      var lower = trimmed.toLowerCase();
      for (var i = 0; i < PRESETS.length; i++) {
        if (PRESETS[i].id.toLowerCase() === lower) {
          return PRESETS[i];
        }
      }
      if (/^\d+$/.test(trimmed)) {
        var idx = parseInt(trimmed, 10);
        if (idx >= 0 && idx < PRESETS.length) {
          return PRESETS[idx];
        }
      }
    }

    return null;
  }

  TR808.TRACKS = TRACKS;
  TR808.PRESETS = PRESETS;
  TR808.clonePattern = clonePattern;
  TR808.createEmptyPattern = createEmptyPattern;
  TR808.generateRandomPattern = generateRandomPattern;
  TR808.getPresetById = getPresetById;
})(window.TR808 = window.TR808 || {});
