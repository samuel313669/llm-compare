(function () {
  'use strict';

  var PITCH_CLASS = {
    C: 0,
    'C#': 1,
    Db: 1,
    D: 2,
    'D#': 3,
    Eb: 3,
    E: 4,
    F: 5,
    'F#': 6,
    Gb: 6,
    G: 7,
    'G#': 8,
    Ab: 8,
    A: 9,
    'A#': 10,
    Bb: 10,
    B: 11
  };

  function m(note) {
    if (typeof note === 'number') return Math.round(note);
    var match = /^([A-G][#b]?)(-?\d)$/.exec(note);
    if (!match) {
      throw new Error('Invalid MIDI note name: ' + note);
    }
    return (parseInt(match[2], 10) + 1) * 12 + PITCH_CLASS[match[1]];
  }

  function r(val) {
    return Math.round(val * 1000) / 1000;
  }

  function clampVel(v) {
    var n = Math.max(0.05, Math.min(1.0, v));
    return Math.round(n * 100) / 100;
  }

  function emptyLayers() {
    return { lead: [], bass: [], arp: [], chords: [], drums: [] };
  }

  function addNote(layer, startBeat, note, durationBeats, velocity) {
    layer.push([r(startBeat), m(note), r(durationBeats), clampVel(velocity)]);
  }

  function addChord(layer, startBeat, notes, durationBeats, velocity) {
    var midiNotes = [];
    for (var i = 0; i < notes.length; i++) {
      midiNotes.push(m(notes[i]));
    }
    layer.push([r(startBeat), midiNotes, r(durationBeats), clampVel(velocity)]);
  }

  function addDrum(layer, startBeat, kind, velocity) {
    layer.push([r(startBeat), kind, clampVel(velocity)]);
  }

  // Adds a sequence of [offset, note, duration, velocity] events inside a bar
  function addPhrase(layer, barStart, events, velScale) {
    var scale = velScale == null ? 1 : velScale;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      addNote(layer, barStart + ev[0], ev[1], ev[2], ev[3] * scale);
    }
  }

  // Convenience: auto-advances beat cursor from compact [note, dur, vel?] tuples; null = rest
  function addLine(layer, startBeat, steps, defaultVel) {
    var cursor = startBeat;
    var baseVel = defaultVel == null ? 0.8 : defaultVel;
    for (var i = 0; i < steps.length; i++) {
      var s = steps[i];
      var note = s[0];
      var dur = s[1];
      var vel = s[2] == null ? baseVel : s[2];
      if (note !== null) {
        addNote(layer, cursor, note, dur, vel);
      }
      cursor += dur;
    }
  }

  // Generates repeated arpeggio patterns over a chord progression
  function addArpPattern(layer, barStart, notes, pattern, stepBeats, noteDur, baseVel, accents) {
    for (var i = 0; i < pattern.length; i++) {
      var idx = pattern[i];
      if (idx === null || idx === undefined) continue;
      var vel = baseVel;
      if (accents && accents[i] != null) {
        vel = accents[i];
      }
      addNote(layer, barStart + i * stepBeats, notes[idx % notes.length], noteDur, vel);
    }
  }

  function finalizeTrack(meta, totalBeats, layers) {
    var byStart = function (a, b) {
      return a[0] - b[0];
    };
    layers.lead.sort(byStart);
    layers.bass.sort(byStart);
    layers.arp.sort(byStart);
    layers.chords.sort(byStart);
    layers.drums.sort(byStart);

    return {
      id: meta.id,
      title: meta.title,
      artist: meta.artist,
      album: meta.album,
      year: meta.year,
      genre: meta.genre,
      coverId: meta.coverId,
      bpm: meta.bpm,
      synthPreset: meta.synthPreset,
      totalBeats: totalBeats,
      durationSec: +(totalBeats * 60 / meta.bpm).toFixed(2),
      tracks: layers
    };
  }

  // ---------------------------------------------------------------------------
  // 1. Midnight Drive — Synthwave (112 BPM, A minor, 24 bars = 96 beats = 51.43s)
  // ---------------------------------------------------------------------------
  function buildMidnightDrive() {
    var L = emptyLayers();
    var BARS = 24;
    var TOTAL_BEATS = BARS * 4;

    var CHORDS = {
      Am: { pad: ['A3', 'C4', 'E4', 'G4'], arp: ['A4', 'C5', 'E5', 'G5'], bass: 'A2', bassLow: 'A1' },
      F:  { pad: ['F3', 'A3', 'C4', 'E4'], arp: ['F4', 'A4', 'C5', 'E5'], bass: 'F2', bassLow: 'F1' },
      C:  { pad: ['G3', 'C4', 'E4', 'G4'], arp: ['C4', 'E4', 'G4', 'C5'], bass: 'C3', bassLow: 'C2' },
      G:  { pad: ['G3', 'B3', 'D4', 'G4'], arp: ['G4', 'B4', 'D5', 'G5'], bass: 'G2', bassLow: 'G1' }
    };

    var prog = ['Am', 'F', 'C', 'G'];

    for (var bar = 0; bar < BARS; bar++) {
      var b = bar * 4;
      var c = CHORDS[prog[bar % 4]];
      if (bar === 22) c = CHORDS.G;
      if (bar === 23) c = CHORDS.Am;

      var isIntro = bar < 4;
      var isVerse = bar >= 4 && bar < 12;
      var isChorus = bar >= 12 && bar < 20;
      var isOutro = bar >= 20;

      // Sustained retro pad chords
      var padVel = isIntro ? 0.34 : isChorus ? 0.50 : isOutro ? (bar === 23 ? 0.36 : 0.32) : 0.42;
      addChord(L.chords, b, c.pad, bar === 23 ? 4.0 : 3.9, padVel);

      // Driving 8th-note synthwave bassline
      if (bar === 23) {
        addNote(L.bass, b, c.bass, 3.8, 0.55);
      } else if (isIntro && bar < 2) {
        for (var i0 = 0; i0 < 4; i0++) {
          addNote(L.bass, b + i0, c.bass, 0.45, 0.46);
        }
      } else {
        for (var i = 0; i < 8; i++) {
          var isDown = i % 2 === 0;
          var note = i === 0 && isChorus ? c.bassLow : c.bass;
          var bVel = isChorus
            ? (isDown ? 0.78 : 0.62)
            : isOutro
              ? (isDown ? 0.56 : 0.42)
              : (isDown ? 0.70 : 0.54);
          addNote(L.bass, b + i * 0.5, note, 0.42, bVel);
        }
      }

      // Shimmering 8th-note synth arpeggio
      if (bar < 23) {
        var arpVel = isIntro ? 0.30 : isChorus ? 0.38 : 0.32;
        addArpPattern(
          L.arp,
          b,
          c.arp,
          [0, 1, 2, 3, 2, 1, 2, 3],
          0.5,
          0.42,
          arpVel,
          [arpVel + 0.06, arpVel - 0.04, arpVel, arpVel + 0.04, arpVel, arpVel - 0.04, arpVel + 0.02, arpVel - 0.02]
        );
      } else {
        addArpPattern(L.arp, b, c.arp, [0, 1, 2, 3], 0.5, 1.4, 0.28, [0.32, 0.28, 0.26, 0.22]);
      }

      // Drums: 4-on-the-floor kick, gated snare on 2 & 4, offbeat shimmering hats
      if (isIntro && bar >= 2) {
        for (var k0 = 0; k0 < 4; k0++) {
          addDrum(L.drums, b + k0, 'kick', 0.62);
          addDrum(L.drums, b + k0 + 0.5, 'hat', 0.30);
        }
        if (bar === 3) {
          addDrum(L.drums, b + 2.5, 'snare', 0.45);
          addDrum(L.drums, b + 3.0, 'snare', 0.58);
          addDrum(L.drums, b + 3.5, 'snare', 0.70);
        }
      } else if (isVerse || isChorus) {
        var kickVel = isChorus ? 0.90 : 0.80;
        var snareVel = isChorus ? 0.84 : 0.72;
        for (var k = 0; k < 4; k++) {
          addDrum(L.drums, b + k, 'kick', kickVel);
          addDrum(L.drums, b + k, 'hat', isChorus ? 0.26 : 0.20);
          addDrum(L.drums, b + k + 0.5, 'hat', isChorus ? 0.48 : 0.38);
        }
        addDrum(L.drums, b + 1, 'snare', snareVel);
        addDrum(L.drums, b + 3, 'snare', snareVel);
        if (bar === 11 || bar === 19) {
          addDrum(L.drums, b + 3.5, 'snare', 0.68);
        }
      } else if (isOutro && bar < 22) {
        addDrum(L.drums, b, 'kick', 0.62);
        addDrum(L.drums, b + 2, 'kick', 0.56);
        addDrum(L.drums, b + 1, 'snare', 0.48);
        addDrum(L.drums, b + 3, 'snare', 0.44);
        addDrum(L.drums, b + 0.5, 'hat', 0.24);
        addDrum(L.drums, b + 2.5, 'hat', 0.22);
      } else if (bar === 22) {
        addDrum(L.drums, b, 'kick', 0.48);
        addDrum(L.drums, b + 2, 'snare', 0.36);
      } else if (bar === 23) {
        addDrum(L.drums, b, 'kick', 0.52);
      }
    }

    // Subtle intro sparkle
    addLine(L.lead, 8, [['E5', 2, 0.48], ['D5', 1, 0.42], ['C5', 1, 0.45]]);
    addLine(L.lead, 12, [['D5', 2, 0.48], ['B4', 1.5, 0.42], [null, 0.5]]);

    // Verse — nostalgic midnight highway motif (bars 4-11)
    addLine(L.lead, 16, [['E5', 1.5, 0.80], ['D5', 0.5, 0.72], ['C5', 1, 0.78], ['B4', 0.5, 0.68], ['A4', 0.5, 0.70]]);
    addLine(L.lead, 20, [['C5', 1.5, 0.80], ['A4', 0.5, 0.70], ['G4', 1, 0.72], ['A4', 1, 0.74]]);
    addLine(L.lead, 24, [['E5', 1, 0.82], ['G5', 1, 0.86], ['F5', 0.5, 0.76], ['E5', 0.5, 0.74], ['D5', 1, 0.76]]);
    addLine(L.lead, 28, [['D5', 2, 0.80], ['B4', 1, 0.70], ['C5', 0.5, 0.72], ['D5', 0.5, 0.76]]);
    addLine(L.lead, 32, [['E5', 1.5, 0.82], ['D5', 0.5, 0.72], ['C5', 1, 0.78], ['A4', 1, 0.72]]);
    addLine(L.lead, 36, [['F5', 1, 0.84], ['E5', 0.5, 0.74], ['D5', 0.5, 0.72], ['C5', 1.5, 0.78], ['A4', 0.5, 0.70]]);
    addLine(L.lead, 40, [['G4', 0.5, 0.70], ['C5', 0.5, 0.76], ['E5', 1.5, 0.86], ['D5', 0.5, 0.74], ['C5', 1, 0.78]]);
    addLine(L.lead, 44, [['D5', 1.5, 0.82], ['E5', 0.5, 0.80], ['G5', 1, 0.88], ['D5', 1, 0.76]]);

    // Chorus — soaring 80s neon hook (bars 12-19)
    addLine(L.lead, 48, [['A5', 1, 0.94], ['G5', 0.5, 0.84], ['E5', 1, 0.88], ['C5', 0.5, 0.78], ['E5', 1, 0.84]]);
    addLine(L.lead, 52, [['F5', 1.5, 0.90], ['E5', 0.5, 0.80], ['C5', 1, 0.82], ['A4', 1, 0.76]]);
    addLine(L.lead, 56, [['G5', 1.5, 0.92], ['E5', 0.5, 0.82], ['C5', 0.5, 0.78], ['D5', 0.5, 0.80], ['E5', 1, 0.84]]);
    addLine(L.lead, 60, [['D5', 1.5, 0.88], ['E5', 0.5, 0.84], ['G5', 1.5, 0.94], ['E5', 0.5, 0.82]]);
    addLine(L.lead, 64, [['A5', 1, 0.96], ['B5', 0.5, 0.92], ['A5', 0.5, 0.88], ['G5', 1, 0.90], ['E5', 1, 0.84]]);
    addLine(L.lead, 68, [['F5', 1, 0.90], ['E5', 0.5, 0.82], ['F5', 0.5, 0.86], ['A5', 1.5, 0.95], ['G5', 0.5, 0.86]]);
    addLine(L.lead, 72, [['E5', 1, 0.86], ['G5', 1, 0.90], ['C6', 1, 0.96], ['B5', 0.5, 0.88], ['G5', 0.5, 0.84]]);
    addLine(L.lead, 76, [['G5', 2, 0.90], ['E5', 0.5, 0.80], ['D5', 0.5, 0.78], ['B4', 1, 0.74]]);

    // Outro — fading headlights (bars 20-23)
    addLine(L.lead, 80, [['E5', 1.5, 0.74], ['D5', 0.5, 0.64], ['C5', 2, 0.68]]);
    addLine(L.lead, 84, [['C5', 1.5, 0.66], ['A4', 0.5, 0.58], ['F4', 2, 0.60]]);
    addLine(L.lead, 88, [['G4', 1, 0.56], ['B4', 1, 0.60], ['D5', 1.5, 0.64], ['B4', 0.5, 0.52]]);
    addLine(L.lead, 92, [['A4', 4, 0.62]]);

    return finalizeTrack(
      {
        id: 'midnight-drive',
        title: 'Midnight Drive',
        artist: 'Chrome Horizons',
        album: 'Cassette Dreams',
        year: 2006,
        genre: 'Synthwave',
        coverId: 'midnight-drive',
        bpm: 112,
        synthPreset: 'synthwave'
      },
      TOTAL_BEATS,
      L
    );
  }

  // ---------------------------------------------------------------------------
  // 2. Starlight Promenade — Music Box Waltz (96 BPM, G major, 3/4, 24 bars = 72 beats = 45.00s)
  // ---------------------------------------------------------------------------
  function buildStarlightPromenade() {
    var L = emptyLayers();
    var BARS = 24;
    var TOTAL_BEATS = BARS * 3;

    var CHORDS = {
      G:     { pad: ['G3', 'B3', 'D4'],       arp: ['G4', 'B4', 'D5', 'G5'], bass: 'G2' },
      DFs:   { pad: ['A3', 'D4', 'F#4'],      arp: ['F#4', 'A4', 'D5', 'F#5'], bass: 'F#2' },
      Em7:   { pad: ['G3', 'B3', 'D4', 'E4'], arp: ['E4', 'G4', 'B4', 'D5'], bass: 'E2' },
      Em:    { pad: ['G3', 'B3', 'E4'],       arp: ['E4', 'G4', 'B4', 'E5'], bass: 'E2' },
      Bm7:   { pad: ['F#3', 'B3', 'D4', 'A4'],arp: ['F#4', 'B4', 'D5', 'F#5'], bass: 'B2' },
      Cmaj7: { pad: ['G3', 'B3', 'C4', 'E4'], arp: ['E4', 'G4', 'B4', 'C5'], bass: 'C3' },
      C:     { pad: ['G3', 'C4', 'E4'],       arp: ['C4', 'E4', 'G4', 'C5'], bass: 'C3' },
      GB:    { pad: ['G3', 'B3', 'D4'],       arp: ['G4', 'B4', 'D5', 'G5'], bass: 'B2' },
      Am7:   { pad: ['G3', 'A3', 'C4', 'E4'], arp: ['E4', 'A4', 'C5', 'E5'], bass: 'A2' },
      D:     { pad: ['F#3', 'A3', 'D4'],      arp: ['F#4', 'A4', 'D5', 'F#5'], bass: 'D3' },
      GD:    { pad: ['G3', 'B3', 'D4'],       arp: ['G4', 'B4', 'D5', 'G5'], bass: 'D3' },
      D7:    { pad: ['F#3', 'A3', 'C4', 'D4'],arp: ['F#4', 'A4', 'C5', 'D5'], bass: 'D2' }
    };

    var prog = [
      // Intro (0-3)
      'G', 'Em7', 'Cmaj7', 'D7',
      // Theme A (4-11)
      'G', 'DFs', 'Em7', 'Bm7', 'Cmaj7', 'GB', 'Am7', 'D7',
      // Theme B (12-19)
      'Em', 'Cmaj7', 'G', 'D', 'C', 'Am7', 'GD', 'D7',
      // Coda (20-23)
      'Cmaj7', 'Am7', 'D7', 'G'
    ];

    for (var bar = 0; bar < BARS; bar++) {
      var b = bar * 3;
      var c = CHORDS[prog[bar]];
      var isIntro = bar < 4;
      var isThemeB = bar >= 12 && bar < 20;
      var isFinal = bar === 23;

      // Soft waltz accompaniment chords on beats 2 and 3 (oom-pah-pah)
      if (isFinal) {
        addChord(L.chords, b, c.pad, 3.0, 0.34);
        addNote(L.bass, b, c.bass, 2.9, 0.50);
      } else {
        addNote(L.bass, b, c.bass, 2.4, isThemeB ? 0.58 : 0.48);
        addChord(L.chords, b + 1, c.pad, 0.85, isIntro ? 0.22 : isThemeB ? 0.34 : 0.28);
        addChord(L.chords, b + 2, c.pad, 0.85, isIntro ? 0.20 : isThemeB ? 0.30 : 0.25);
      }

      // Music-box sparkling 3/4 arpeggio
      if (isFinal) {
        addArpPattern(L.arp, b, c.arp, [0, 1, 2, 3], 0.5, 1.0, 0.28, [0.32, 0.28, 0.25, 0.20]);
      } else {
        var arpVel = isThemeB ? 0.36 : isIntro ? 0.26 : 0.31;
        addArpPattern(
          L.arp,
          b,
          c.arp,
          [0, 1, 2, 3, 2, 1],
          0.5,
          0.65,
          arpVel,
          [arpVel + 0.05, arpVel - 0.03, arpVel, arpVel + 0.04, arpVel - 0.02, arpVel - 0.05]
        );
      }

      // Delicate whisper-soft waltz pulse
      if (!isIntro && !isFinal) {
        addDrum(L.drums, b, 'kick', isThemeB ? 0.32 : 0.25);
        addDrum(L.drums, b + 1, 'hat', isThemeB ? 0.20 : 0.14);
        addDrum(L.drums, b + 2, 'hat', isThemeB ? 0.18 : 0.12);
      } else if (bar === 2 || bar === 3) {
        addDrum(L.drums, b + 1, 'hat', 0.10);
        addDrum(L.drums, b + 2, 'hat', 0.10);
      }
    }

    // Intro chimes (bars 0-3)
    addLine(L.lead, 0,  [['D5', 1.5, 0.52], ['B4', 1.5, 0.46]]);
    addLine(L.lead, 3,  [['E5', 1.5, 0.54], ['B4', 1.5, 0.46]]);
    addLine(L.lead, 6,  [['C5', 1.5, 0.52], ['G4', 1.5, 0.45]]);
    addLine(L.lead, 9,  [['A4', 2, 0.48],   ['D5', 1, 0.56]]);

    // Theme A — graceful G major celesta waltz (bars 4-11)
    addLine(L.lead, 12, [['B4', 1.5, 0.72], ['C5', 0.5, 0.64], ['D5', 1, 0.76]]);
    addLine(L.lead, 15, [['F#5', 1.5, 0.80], ['E5', 0.5, 0.68], ['D5', 1, 0.72]]);
    addLine(L.lead, 18, [['E5', 1, 0.74], ['B4', 1, 0.66], ['G4', 1, 0.62]]);
    addLine(L.lead, 21, [['D5', 2, 0.74], ['B4', 1, 0.64]]);
    addLine(L.lead, 24, [['E5', 1.5, 0.76], ['D5', 0.5, 0.66], ['C5', 1, 0.70]]);
    addLine(L.lead, 27, [['D5', 1.5, 0.74], ['B4', 0.5, 0.64], ['G4', 1, 0.62]]);
    addLine(L.lead, 30, [['A4', 1, 0.66], ['C5', 1, 0.72], ['E5', 1, 0.78]]);
    addLine(L.lead, 33, [['F#5', 2, 0.80], ['D5', 0.5, 0.68], ['E5', 0.5, 0.72]]);

    // Theme B — glowing moonlit turn (bars 12-19)
    addLine(L.lead, 36, [['G5', 1.5, 0.86], ['F#5', 0.5, 0.76], ['E5', 1, 0.80]]);
    addLine(L.lead, 39, [['E5', 1, 0.78], ['G5', 1, 0.84], ['B5', 1, 0.90]]);
    addLine(L.lead, 42, [['A5', 1.5, 0.86], ['G5', 0.5, 0.78], ['D5', 1, 0.76]]);
    addLine(L.lead, 45, [['F#5', 2, 0.82], ['D5', 1, 0.70]]);
    addLine(L.lead, 48, [['E5', 1.5, 0.78], ['D5', 0.5, 0.70], ['C5', 1, 0.72]]);
    addLine(L.lead, 51, [['C5', 1, 0.70], ['E5', 1, 0.76], ['G5', 1, 0.84]]);
    addLine(L.lead, 54, [['D5', 1.5, 0.76], ['B4', 0.5, 0.66], ['G4', 1, 0.64]]);
    addLine(L.lead, 57, [['A4', 1, 0.66], ['C5', 1, 0.72], ['F#5', 1, 0.78]]);

    // Coda — winding down the music box (bars 20-23)
    addLine(L.lead, 60, [['E5', 1.5, 0.72], ['D5', 0.5, 0.62], ['C5', 1, 0.64]]);
    addLine(L.lead, 63, [['A4', 1, 0.60], ['C5', 1, 0.64], ['E5', 1, 0.68]]);
    addLine(L.lead, 66, [['D5', 2, 0.66], ['F#5', 1, 0.70]]);
    addLine(L.lead, 69, [['G5', 3, 0.74]]);

    return finalizeTrack(
      {
        id: 'starlight-promenade',
        title: 'Starlight Promenade',
        artist: 'Clara Vance',
        album: 'Nocturnes Vol. II',
        year: 2004,
        genre: 'Music Box',
        coverId: 'starlight-promenade',
        bpm: 96,
        synthPreset: 'musicbox'
      },
      TOTAL_BEATS,
      L
    );
  }

  // ---------------------------------------------------------------------------
  // 3. Neon Arcade 1989 — Chiptune (140 BPM, C major / A minor, 28 bars = 112 beats = 48.00s)
  // ---------------------------------------------------------------------------
  function buildNeonArcade() {
    var L = emptyLayers();
    var BARS = 28;
    var TOTAL_BEATS = BARS * 4;

    var CHORDS = {
      C:   { pad: ['C4', 'E4', 'G4'],       arp: ['C4', 'E4', 'G4', 'C5'], bassLo: 'C2', bassHi: 'C3', fifth: 'G2' },
      G:   { pad: ['G3', 'B3', 'D4'],       arp: ['G4', 'B4', 'D5', 'G5'], bassLo: 'G2', bassHi: 'G3', fifth: 'D3' },
      Am:  { pad: ['A3', 'C4', 'E4'],       arp: ['A4', 'C5', 'E5', 'A5'], bassLo: 'A2', bassHi: 'A3', fifth: 'E3' },
      F:   { pad: ['F3', 'A3', 'C4'],       arp: ['F4', 'A4', 'C5', 'F5'], bassLo: 'F2', bassHi: 'F3', fifth: 'C3' },
      Em:  { pad: ['E3', 'G3', 'B3'],       arp: ['E4', 'G4', 'B4', 'E5'], bassLo: 'E2', bassHi: 'E3', fifth: 'B2' },
      Em7: { pad: ['E3', 'G3', 'B3', 'D4'], arp: ['E4', 'G4', 'B4', 'D5'], bassLo: 'E2', bassHi: 'E3', fifth: 'B2' },
      Dm7: { pad: ['D3', 'F3', 'A3', 'C4'], arp: ['D4', 'F4', 'A4', 'C5'], bassLo: 'D2', bassHi: 'D3', fifth: 'A2' }
    };

    var prog = [
      // Intro fanfare (0-3)
      'C', 'G', 'Am', 'F',
      // Main Theme A (4-11)
      'C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G',
      // Stage B / Power-up bridge (12-19)
      'Am', 'Em', 'F', 'C', 'Dm7', 'Em7', 'F', 'G',
      // Reprise + Victory ending (20-27)
      'C', 'G', 'Am', 'F', 'Dm7', 'G', 'C', 'C'
    ];

    for (var bar = 0; bar < BARS; bar++) {
      var b = bar * 4;
      var c = CHORDS[prog[bar]];
      var isEnd = bar === 27;

      // Crisp short-attack chords
      if (isEnd) {
        addChord(L.chords, b, c.pad, 0.4, 0.50);
        addChord(L.chords, b + 0.5, c.pad, 3.3, 0.44);
      } else {
        addChord(L.chords, b, c.pad, 1.85, 0.34);
        addChord(L.chords, b + 2, c.pad, 1.85, 0.32);
      }

      // Bouncy 8-bit octave-jumping bass
      if (isEnd) {
        addNote(L.bass, b, 'C2', 0.4, 0.85);
        addNote(L.bass, b + 0.5, 'C3', 0.4, 0.82);
        addNote(L.bass, b + 1.0, 'C2', 2.8, 0.88);
      } else {
        var bassNotes = [c.bassLo, c.bassHi, c.bassLo, c.fifth, c.bassLo, c.bassHi, c.fifth, c.bassHi];
        for (var j = 0; j < 8; j++) {
          addNote(L.bass, b + j * 0.5, bassNotes[j], 0.4, j % 2 === 0 ? 0.78 : 0.62);
        }
      }

      // Authentic rapid 16th-note chiptune arpeggio
      if (!isEnd) {
        var isBridge = bar >= 12 && bar < 20;
        var pat = isBridge
          ? [0, 1, 2, 3, 2, 1, 0, 2, 0, 1, 2, 3, 2, 1, 3, 2]
          : [0, 1, 2, 1, 0, 1, 2, 3, 0, 1, 2, 1, 0, 2, 3, 2];
        addArpPattern(L.arp, b, c.arp, pat, 0.25, 0.22, isBridge ? 0.28 : 0.24);
      } else {
        addArpPattern(L.arp, b + 0.5, ['C5', 'E5', 'G5', 'C6'], [0, 1, 2, 3, 2, 1, 0, 3], 0.25, 0.22, 0.26);
      }

      // Punchy arcade drums
      if (isEnd) {
        addDrum(L.drums, b, 'kick', 0.94);
        addDrum(L.drums, b, 'snare', 0.80);
        addDrum(L.drums, b + 0.5, 'kick', 0.92);
        addDrum(L.drums, b + 1.0, 'kick', 0.96);
        addDrum(L.drums, b + 1.0, 'hat', 0.62);
      } else {
        addDrum(L.drums, b, 'kick', 0.88);
        addDrum(L.drums, b + 1.5, 'kick', 0.76);
        addDrum(L.drums, b + 2.0, 'kick', 0.86);
        addDrum(L.drums, b + 1.0, 'snare', 0.82);
        addDrum(L.drums, b + 3.0, 'snare', 0.84);
        for (var h = 0; h < 8; h++) {
          addDrum(L.drums, b + h * 0.5, 'hat', h % 2 === 1 ? 0.42 : 0.24);
        }
        if (bar === 3 || bar === 11 || bar === 19 || bar === 25) {
          addDrum(L.drums, b + 2.5, 'snare', 0.62);
          addDrum(L.drums, b + 3.25, 'snare', 0.66);
          addDrum(L.drums, b + 3.5, 'snare', 0.76);
          addDrum(L.drums, b + 3.75, 'snare', 0.84);
        }
      }
    }

    // Intro — "PRESS START" fanfare (bars 0-3)
    addLine(L.lead, 0,  [['C5', 0.5, 0.84], ['E5', 0.5, 0.84], ['G5', 0.5, 0.88], ['C6', 1, 0.94], ['G5', 0.5, 0.82], ['E5', 1, 0.80]]);
    addLine(L.lead, 4,  [['D5', 0.5, 0.82], ['G5', 0.5, 0.86], ['B5', 1, 0.92], ['G5', 1, 0.84], ['D5', 1, 0.78]]);
    addLine(L.lead, 8,  [['E5', 0.5, 0.82], ['A5', 0.5, 0.88], ['C6', 1, 0.94], ['B5', 0.5, 0.86], ['A5', 0.5, 0.84], ['E5', 1, 0.80]]);
    addLine(L.lead, 12, [['F5', 0.5, 0.84], ['A5', 0.5, 0.88], ['C6', 1, 0.94], ['B5', 0.5, 0.86], ['A5', 0.5, 0.84], ['G5', 1, 0.88]]);

    // Main Theme A (bars 4-11)
    addLine(L.lead, 16, [['G5', 0.5, 0.88], ['E5', 0.5, 0.82], ['C5', 0.5, 0.78], ['E5', 0.5, 0.82], ['G5', 1, 0.90], ['A5', 0.5, 0.86], ['G5', 0.5, 0.82]]);
    addLine(L.lead, 20, [['F5', 0.5, 0.86], ['D5', 0.5, 0.80], ['B4', 0.5, 0.76], ['D5', 0.5, 0.80], ['G5', 1.5, 0.92], ['F5', 0.5, 0.82]]);
    addLine(L.lead, 24, [['E5', 0.5, 0.86], ['C5', 0.5, 0.80], ['A4', 0.5, 0.76], ['C5', 0.5, 0.80], ['E5', 1, 0.88], ['F5', 0.5, 0.84], ['E5', 0.5, 0.80]]);
    addLine(L.lead, 28, [['D5', 0.5, 0.82], ['C5', 0.5, 0.78], ['A4', 1, 0.78], ['C5', 0.5, 0.80], ['F5', 0.5, 0.86], ['E5', 0.5, 0.84], ['D5', 0.5, 0.80]]);
    addLine(L.lead, 32, [['G5', 0.5, 0.88], ['E5', 0.5, 0.82], ['C5', 0.5, 0.78], ['E5', 0.5, 0.82], ['G5', 0.5, 0.88], ['C6', 1, 0.96], ['B5', 0.5, 0.88]]);
    addLine(L.lead, 36, [['A5', 0.5, 0.90], ['G5', 0.5, 0.86], ['D5', 1, 0.82], ['G5', 0.5, 0.84], ['B5', 0.5, 0.90], ['A5', 0.5, 0.86], ['G5', 0.5, 0.82]]);
    addLine(L.lead, 40, [['A5', 1, 0.90], ['F5', 0.5, 0.82], ['C5', 0.5, 0.78], ['F5', 0.5, 0.82], ['A5', 0.5, 0.88], ['C6', 1, 0.94]]);
    addLine(L.lead, 44, [['B5', 0.5, 0.92], ['A5', 0.5, 0.86], ['G5', 0.5, 0.84], ['D5', 0.5, 0.78], ['G5', 1, 0.88], ['B5', 0.5, 0.92], ['G5', 0.5, 0.84]]);

    // Stage B — heroic A minor climb (bars 12-19)
    addLine(L.lead, 48, [['A5', 1, 0.92], ['E5', 0.5, 0.82], ['A5', 0.5, 0.88], ['B5', 0.5, 0.90], ['C6', 1, 0.96], ['B5', 0.5, 0.88]]);
    addLine(L.lead, 52, [['B5', 1, 0.92], ['G5', 0.5, 0.84], ['E5', 0.5, 0.80], ['G5', 1, 0.86], ['B5', 1, 0.92]]);
    addLine(L.lead, 56, [['C6', 0.5, 0.94], ['A5', 0.5, 0.86], ['F5', 1, 0.84], ['A5', 0.5, 0.86], ['C6', 0.5, 0.94], ['D6', 0.5, 0.96], ['C6', 0.5, 0.90]]);
    addLine(L.lead, 60, [['G5', 1.5, 0.90], ['E5', 0.5, 0.82], ['C5', 1, 0.80], ['E5', 0.5, 0.82], ['G5', 0.5, 0.88]]);
    addLine(L.lead, 64, [['F5', 0.5, 0.84], ['A5', 0.5, 0.88], ['D6', 1, 0.96], ['C6', 0.5, 0.90], ['A5', 0.5, 0.84], ['F5', 1, 0.82]]);
    addLine(L.lead, 68, [['G5', 0.5, 0.84], ['B5', 0.5, 0.88], ['E6', 1, 0.96], ['D6', 0.5, 0.92], ['B5', 0.5, 0.86], ['G5', 1, 0.82]]);
    addLine(L.lead, 72, [['A5', 0.5, 0.88], ['C6', 0.5, 0.92], ['F6', 1, 0.98], ['E6', 0.5, 0.92], ['D6', 0.5, 0.90], ['C6', 1, 0.88]]);
    addLine(L.lead, 76, [['D6', 0.5, 0.94], ['B5', 0.5, 0.88], ['G5', 0.5, 0.84], ['B5', 0.5, 0.88], ['D6', 1, 0.96], ['G5', 1, 0.84]]);

    // Reprise + Victory ending (bars 20-27)
    addLine(L.lead, 80, [['G5', 0.5, 0.90], ['E5', 0.5, 0.84], ['C5', 0.5, 0.80], ['E5', 0.5, 0.84], ['G5', 0.5, 0.90], ['C6', 1, 0.96], ['A5', 0.5, 0.88]]);
    addLine(L.lead, 84, [['F5', 0.5, 0.86], ['D5', 0.5, 0.80], ['B4', 0.5, 0.76], ['D5', 0.5, 0.80], ['G5', 1.5, 0.94], ['F5', 0.5, 0.84]]);
    addLine(L.lead, 88, [['E5', 0.5, 0.86], ['C5', 0.5, 0.80], ['A4', 0.5, 0.76], ['C5', 0.5, 0.80], ['E5', 1, 0.88], ['C6', 1, 0.96]]);
    addLine(L.lead, 92, [['A5', 0.5, 0.88], ['F5', 0.5, 0.82], ['C5', 0.5, 0.78], ['F5', 0.5, 0.82], ['A5', 1, 0.90], ['G5', 0.5, 0.84], ['F5', 0.5, 0.80]]);
    addLine(L.lead, 96, [['F5', 0.5, 0.86], ['A5', 0.5, 0.90], ['D6', 1, 0.96], ['C6', 1, 0.92], ['A5', 1, 0.86]]);
    addLine(L.lead, 100, [['B5', 0.5, 0.92], ['G5', 0.5, 0.86], ['D5', 0.5, 0.80], ['G5', 0.5, 0.86], ['B5', 0.5, 0.92], ['C6', 0.5, 0.94], ['D6', 1, 0.98]]);
    addLine(L.lead, 104, [['C6', 0.5, 0.94], ['G5', 0.5, 0.88], ['E5', 0.5, 0.84], ['C5', 0.5, 0.80], ['E5', 0.5, 0.84], ['G5', 0.5, 0.88], ['C6', 1, 0.96]]);
    addLine(L.lead, 108, [['G5', 0.25, 0.88], ['G5', 0.25, 0.84], ['E5', 0.25, 0.82], ['G5', 0.25, 0.88], ['C6', 3.0, 0.98]]);

    return finalizeTrack(
      {
        id: 'neon-arcade',
        title: 'Neon Arcade 1989',
        artist: 'Pixel Runner',
        album: 'Insert Coin',
        year: 1989,
        genre: 'Chiptune',
        coverId: 'neon-arcade',
        bpm: 140,
        synthPreset: 'chiptune'
      },
      TOTAL_BEATS,
      L
    );
  }

  // ---------------------------------------------------------------------------
  // 4. Rainy Bay — Lo-Fi Jazz (84 BPM, F major 7 / Dm9 / Gm7 / C7, 18 bars = 72 beats = 51.43s)
  // ---------------------------------------------------------------------------
  function buildRainyBay() {
    var L = emptyLayers();
    var BARS = 18;
    var TOTAL_BEATS = BARS * 4;
    var SW = 0.08; // Gentle late-ferry boom-bap swing on offbeat 8ths

    var CHORDS = {
      Fmaj7:  { pad: ['F3', 'A3', 'C4', 'E4'],  arp: ['A4', 'C5', 'E5', 'G5'],  bass: 'F2', walk: 'C3' },
      Dm9:    { pad: ['E3', 'F3', 'A3', 'C4'],  arp: ['F4', 'A4', 'C5', 'E5'],  bass: 'D2', walk: 'A2' },
      Gm7:    { pad: ['F3', 'Bb3', 'D4', 'A4'], arp: ['G4', 'Bb4', 'D5', 'F5'], bass: 'G2', walk: 'D3' },
      C7:     { pad: ['E3', 'G3', 'Bb3', 'D4'], arp: ['G4', 'Bb4', 'D5', 'E5'], bass: 'C2', walk: 'G2' },
      Bbmaj7: { pad: ['D3', 'F3', 'A3', 'C4'],  arp: ['F4', 'A4', 'C5', 'D5'],  bass: 'Bb1', walk: 'F2' },
      Am7:    { pad: ['E3', 'G3', 'C4', 'E4'],  arp: ['G4', 'C5', 'E5', 'G5'],  bass: 'A2', walk: 'E2' }
    };

    var prog = [
      // Intro (0-1)
      'Fmaj7', 'Dm9',
      // Groove A (2-9)
      'Fmaj7', 'Dm9', 'Gm7', 'C7',
      'Fmaj7', 'Dm9', 'Gm7', 'C7',
      // Bridge (10-13)
      'Bbmaj7', 'Am7', 'Gm7', 'C7',
      // Outro (14-17)
      'Fmaj7', 'Dm9', 'Gm7', 'Fmaj7'
    ];

    for (var bar = 0; bar < BARS; bar++) {
      var b = bar * 4;
      var c = CHORDS[prog[bar]];
      var isIntro = bar < 2;
      var isBridge = bar >= 10 && bar < 14;
      var isFinal = bar === 17;

      // Warm electric piano comping with subtle jazzy push
      if (isFinal) {
        addChord(L.chords, b, c.pad, 4.0, 0.36);
        addNote(L.bass, b, c.bass, 3.8, 0.56);
      } else if (isIntro) {
        addChord(L.chords, b, c.pad, 3.8, 0.34);
        addNote(L.bass, b, c.bass, 2.0, 0.44);
        addNote(L.bass, b + 2.5 + SW, c.walk, 1.2, 0.38);
      } else {
        addChord(L.chords, b, c.pad, 1.9, isBridge ? 0.44 : 0.40);
        addChord(L.chords, b + 2.5 + SW, c.pad, 1.3, 0.30);

        // Warm laid-back walking bass
        addNote(L.bass, b, c.bass, 1.4, 0.66);
        addNote(L.bass, b + 1.5 + SW, c.walk, 0.8, 0.52);
        addNote(L.bass, b + 2.5 + SW, c.bass, 0.8, 0.58);
        addNote(L.bass, b + 3.5 + SW, c.walk, 0.35, 0.46);
      }

      // Soft Rhodes raindrop arpeggio
      if (!isFinal) {
        var arpVel = isIntro ? 0.22 : isBridge ? 0.28 : 0.24;
        addNote(L.arp, b + 0.5 + SW, c.arp[0], 0.9, arpVel);
        addNote(L.arp, b + 1.5 + SW, c.arp[2], 0.9, arpVel - 0.03);
        addNote(L.arp, b + 2.5 + SW, c.arp[1], 0.9, arpVel - 0.02);
        addNote(L.arp, b + 3.5 + SW, c.arp[3], 0.4, arpVel - 0.05);
      } else {
        addNote(L.arp, b + 0.5, 'C5', 1.8, 0.24);
        addNote(L.arp, b + 1.5, 'E5', 2.0, 0.20);
      }

      // Chill swung boom-bap drums
      if (bar === 1) {
        addDrum(L.drums, b + 3.5 + SW, 'hat', 0.22);
      } else if (bar >= 2 && bar < 16) {
        addDrum(L.drums, b, 'kick', 0.72);
        addDrum(L.drums, b + 1.5 + SW, 'kick', 0.52);
        addDrum(L.drums, b + 2.5 + SW, 'kick', 0.64);
        addDrum(L.drums, b + 1.0, 'snare', 0.58);
        addDrum(L.drums, b + 3.0, 'snare', 0.60);
        for (var h = 0; h < 4; h++) {
          addDrum(L.drums, b + h, 'hat', 0.20);
          addDrum(L.drums, b + h + 0.5 + SW, 'hat', 0.30);
        }
      } else if (bar === 16) {
        addDrum(L.drums, b, 'kick', 0.50);
        addDrum(L.drums, b + 1.0, 'snare', 0.40);
        addDrum(L.drums, b + 2.5 + SW, 'hat', 0.18);
      } else if (bar === 17) {
        addDrum(L.drums, b, 'kick', 0.42);
      }
    }

    // Intro pickup notes (bar 1)
    addLine(L.lead, 4, [[null, 2.5], ['C5', 0.5, 0.48], ['D5', 0.5, 0.52], ['E5', 0.5, 0.56]]);

    // Groove A — smoky harbor Rhodes melody (bars 2-9)
    addLine(L.lead, 8,  [['A4', 1.5, 0.70], ['C5', 0.58, 0.66], ['E5', 1.42, 0.74], ['D5', 0.5, 0.62]]);
    addLine(L.lead, 12, [['C5', 1.5, 0.68], ['A4', 1.0, 0.62],  ['F4', 0.5, 0.58],  ['G4', 1.0, 0.60]]);
    addLine(L.lead, 16, [['Bb4', 1.5, 0.68], ['D5', 0.58, 0.70], ['C5', 0.92, 0.64], ['A4', 1.0, 0.60]]);
    addLine(L.lead, 20, [['G4', 1.5, 0.64], ['Bb4', 0.58, 0.66], ['A4', 0.92, 0.62], ['G4', 0.5, 0.58], ['E4', 0.5, 0.54]]);
    addLine(L.lead, 24, [['E5', 1.0, 0.74], ['D5', 0.58, 0.66], ['C5', 0.92, 0.64], ['A4', 1.5, 0.62]]);
    addLine(L.lead, 28, [['F5', 1.0, 0.78], ['E5', 0.58, 0.68], ['C5', 0.92, 0.64], ['A4', 1.0, 0.60], ['C5', 0.5, 0.62]]);
    addLine(L.lead, 32, [['D5', 1.5, 0.72], ['Bb4', 0.58, 0.64], ['A4', 0.92, 0.62], ['F4', 1.0, 0.58]]);
    addLine(L.lead, 36, [['G4', 1.0, 0.62], ['A4', 0.58, 0.64], ['Bb4', 0.92, 0.68], ['C5', 1.5, 0.72]]);

    // Bridge — drifting ferry lights (bars 10-13)
    addLine(L.lead, 40, [['D5', 1.5, 0.74], ['F5', 0.5, 0.78], ['E5', 1.0, 0.72], ['D5', 1.0, 0.68]]);
    addLine(L.lead, 44, [['C5', 1.5, 0.72], ['E5', 0.5, 0.76], ['D5', 1.0, 0.70], ['C5', 1.0, 0.66]]);
    addLine(L.lead, 48, [['Bb4', 1.5, 0.70], ['D5', 0.5, 0.72], ['C5', 1.0, 0.68], ['Bb4', 1.0, 0.62]]);
    addLine(L.lead, 52, [['G4', 1.0, 0.64], ['Bb4', 0.5, 0.68], ['D5', 1.0, 0.72], ['E5', 1.5, 0.76]]);

    // Outro — rain taps softly on the glass (bars 14-17)
    addLine(L.lead, 56, [['A4', 1.5, 0.64], ['C5', 0.5, 0.60], ['E5', 2.0, 0.68]]);
    addLine(L.lead, 60, [['C5', 1.5, 0.60], ['A4', 0.5, 0.56], ['F4', 2.0, 0.54]]);
    addLine(L.lead, 64, [['Bb4', 1.5, 0.56], ['A4', 0.5, 0.52], ['G4', 2.0, 0.50]]);
    addLine(L.lead, 68, [['A4', 4.0, 0.56]]);

    return finalizeTrack(
      {
        id: 'rainy-bay',
        title: 'Rainy Bay',
        artist: 'Harbor Lo-Fi',
        album: 'Late Ferry',
        year: 2007,
        genre: 'Lo-Fi',
        coverId: 'rainy-bay',
        bpm: 84,
        synthPreset: 'lofi'
      },
      TOTAL_BEATS,
      L
    );
  }

  // ---------------------------------------------------------------------------
  // 5. Sunlit Strings — Indie Acoustic (108 BPM, D major, 24 bars = 96 beats = 53.33s)
  // ---------------------------------------------------------------------------
  function buildSunlitStrings() {
    var L = emptyLayers();
    var BARS = 24;
    var TOTAL_BEATS = BARS * 4;

    var CHORDS = {
      D:  { pad: ['D3', 'A3', 'D4', 'F#4'], arp: ['D4', 'A4', 'D5', 'F#5'], bass: 'D2', bassAlt: 'A2' },
      A:  { pad: ['E3', 'A3', 'C#4', 'E4'], arp: ['E4', 'A4', 'C#5', 'E5'], bass: 'A2', bassAlt: 'E2' },
      Bm: { pad: ['F#3', 'B3', 'D4', 'F#4'],arp: ['F#4', 'B4', 'D5', 'F#5'], bass: 'B2', bassAlt: 'F#2' },
      G:  { pad: ['G3', 'B3', 'D4', 'G4'],  arp: ['G4', 'B4', 'D5', 'G5'],  bass: 'G2', bassAlt: 'D2' }
    };

    var prog = [
      // Intro (0-3)
      'D', 'A', 'Bm', 'G',
      // Verse (4-11)
      'D', 'A', 'Bm', 'G', 'D', 'A', 'Bm', 'G',
      // Chorus (12-19)
      'G', 'A', 'D', 'Bm', 'G', 'A', 'D', 'A',
      // Outro (20-23)
      'D', 'A', 'Bm', 'D'
    ];

    for (var bar = 0; bar < BARS; bar++) {
      var b = bar * 4;
      var c = CHORDS[prog[bar]];
      var isIntro = bar < 4;
      var isChorus = bar >= 12 && bar < 20;
      var isOutro = bar >= 20;
      var isFinal = bar === 23;

      // Sunny acoustic strummed rhythm
      if (isFinal) {
        addChord(L.chords, b, c.pad, 4.0, 0.42);
        addNote(L.bass, b, c.bass, 3.8, 0.58);
      } else {
        var strVel = isChorus ? 0.46 : isIntro ? 0.34 : 0.40;
        addChord(L.chords, b, c.pad, 1.4, strVel);
        addChord(L.chords, b + 1.5, c.pad, 0.9, strVel - 0.08);
        addChord(L.chords, b + 2.5, c.pad, 0.7, strVel - 0.06);
        addChord(L.chords, b + 3.25, c.pad, 0.65, strVel - 0.10);

        // Bouncy folk bass
        addNote(L.bass, b, c.bass, 1.4, isChorus ? 0.72 : 0.62);
        addNote(L.bass, b + 2, c.bassAlt, 0.9, isChorus ? 0.64 : 0.54);
        addNote(L.bass, b + 3, c.bass, 0.85, isChorus ? 0.66 : 0.56);
      }

      // Bright acoustic fingerpicking pattern
      if (isFinal) {
        addArpPattern(L.arp, b, c.arp, [0, 1, 2, 3], 0.35, 1.8, 0.30, [0.36, 0.32, 0.28, 0.26]);
      } else {
        var arpVel = isChorus ? 0.40 : isOutro ? 0.30 : 0.36;
        addArpPattern(
          L.arp,
          b,
          c.arp,
          [0, 1, 2, 3, 1, 2, 3, 2],
          0.5,
          0.46,
          arpVel,
          [arpVel + 0.06, arpVel - 0.04, arpVel, arpVel + 0.05, arpVel - 0.05, arpVel, arpVel + 0.04, arpVel - 0.03]
        );
      }

      // Upbeat silhouette-ad clap & tambourine groove
      if (bar >= 2 && bar < 22) {
        var full = bar >= 4 && bar < 20;
        if (full) {
          addDrum(L.drums, b, 'kick', isChorus ? 0.82 : 0.72);
          addDrum(L.drums, b + 2, 'kick', isChorus ? 0.78 : 0.68);
          addDrum(L.drums, b + 2.5, 'kick', isChorus ? 0.66 : 0.56);
          addDrum(L.drums, b + 1, 'snare', isChorus ? 0.74 : 0.62);
          addDrum(L.drums, b + 3, 'snare', isChorus ? 0.76 : 0.64);
        }
        for (var t = 0; t < 8; t++) {
          var isOff = t % 2 === 1;
          addDrum(L.drums, b + t * 0.5, 'hat', isOff ? (isChorus ? 0.44 : 0.32) : 0.16);
        }
      } else if (bar === 22) {
        addDrum(L.drums, b, 'kick', 0.52);
        addDrum(L.drums, b + 2, 'snare', 0.38);
      } else if (bar === 23) {
        addDrum(L.drums, b, 'kick', 0.56);
      }
    }

    // Intro guitar sparkle harmonics (bars 0-3)
    addLine(L.lead, 0,  [['F#5', 1.5, 0.56], ['E5', 0.5, 0.48], ['D5', 2, 0.54]]);
    addLine(L.lead, 4,  [['E5', 1.5, 0.54], ['C#5', 0.5, 0.48], ['A4', 2, 0.50]]);
    addLine(L.lead, 8,  [['D5', 1.5, 0.56], ['F#5', 0.5, 0.58], ['B4', 2, 0.52]]);
    addLine(L.lead, 12, [['D5', 1.5, 0.58], ['B4', 0.5, 0.52], ['G4', 1, 0.50], ['A4', 1, 0.56]]);

    // Verse — bright bouncy indie hook (bars 4-11)
    addLine(L.lead, 16, [['F#5', 0.5, 0.80], ['F#5', 0.5, 0.74], ['E5', 0.5, 0.72], ['D5', 1, 0.78], ['A4', 0.5, 0.66], ['D5', 1, 0.74]]);
    addLine(L.lead, 20, [['E5', 0.5, 0.78],  ['E5', 0.5, 0.72],  ['D5', 0.5, 0.70], ['C#5', 1, 0.74], ['A4', 0.5, 0.64], ['E5', 1, 0.76]]);
    addLine(L.lead, 24, [['D5', 0.5, 0.78],  ['D5', 0.5, 0.72],  ['C#5', 0.5, 0.70], ['B4', 1, 0.74], ['F#4', 0.5, 0.64], ['B4', 1, 0.72]]);
    addLine(L.lead, 28, [['G4', 0.5, 0.68],  ['B4', 0.5, 0.72],  ['D5', 1, 0.78], ['B4', 0.5, 0.70], ['A4', 0.5, 0.68], ['G4', 1, 0.70]]);
    addLine(L.lead, 32, [['A5', 1, 0.86],    ['F#5', 0.5, 0.78], ['D5', 0.5, 0.72], ['F#5', 1, 0.80], ['E5', 0.5, 0.74], ['D5', 0.5, 0.72]]);
    addLine(L.lead, 36, [['E5', 1, 0.80],    ['C#5', 0.5, 0.72], ['A4', 0.5, 0.66], ['C#5', 1, 0.74], ['D5', 0.5, 0.74], ['E5', 0.5, 0.78]]);
    addLine(L.lead, 40, [['F#5', 1, 0.82],   ['D5', 0.5, 0.74],  ['B4', 0.5, 0.68], ['D5', 1, 0.76], ['F#5', 0.5, 0.82], ['E5', 0.5, 0.76]]);
    addLine(L.lead, 44, [['D5', 1.5, 0.82],  ['B4', 0.5, 0.72],  ['G4', 1, 0.70], ['A4', 1, 0.76]]);

    // Chorus — windows-down sunshine singalong (bars 12-19)
    addLine(L.lead, 48, [['G5', 1, 0.90],   ['F#5', 0.5, 0.82], ['D5', 0.5, 0.78], ['B4', 1, 0.76], ['D5', 0.5, 0.80], ['G5', 0.5, 0.88]]);
    addLine(L.lead, 52, [['A5', 1, 0.92],   ['E5', 0.5, 0.82],  ['C#5', 0.5, 0.78], ['E5', 1, 0.84], ['A5', 1, 0.92]]);
    addLine(L.lead, 56, [['F#5', 0.5, 0.86],['G5', 0.5, 0.88],  ['A5', 1, 0.94], ['F#5', 1, 0.86], ['D5', 1, 0.80]]);
    addLine(L.lead, 60, [['D5', 0.5, 0.80], ['E5', 0.5, 0.82],  ['F#5', 1, 0.88], ['D5', 1, 0.80], ['B4', 1, 0.74]]);
    addLine(L.lead, 64, [['B4', 0.5, 0.76], ['D5', 0.5, 0.82],  ['G5', 1.5, 0.92], ['F#5', 0.5, 0.84], ['E5', 1, 0.82]]);
    addLine(L.lead, 68, [['E5', 0.5, 0.82], ['F#5', 0.5, 0.84], ['E5', 1, 0.84], ['C#5', 1, 0.78], ['A4', 1, 0.74]]);
    addLine(L.lead, 72, [['D5', 0.5, 0.80], ['F#5', 0.5, 0.86], ['A5', 1.5, 0.94], ['F#5', 0.5, 0.84], ['D5', 1, 0.80]]);
    addLine(L.lead, 76, [['E5', 1, 0.84],   ['C#5', 0.5, 0.76], ['E5', 0.5, 0.80], ['A5', 1, 0.90], ['E5', 0.5, 0.80], ['C#5', 0.5, 0.74]]);

    // Outro — golden hour strum (bars 20-23)
    addLine(L.lead, 80, [['F#5', 1.5, 0.74], ['E5', 0.5, 0.64], ['D5', 2, 0.68]]);
    addLine(L.lead, 84, [['E5', 1.5, 0.70],  ['D5', 0.5, 0.62], ['C#5', 2, 0.64]]);
    addLine(L.lead, 88, [['D5', 1, 0.64],    ['B4', 1, 0.58],   ['F#4', 1, 0.54], ['B4', 1, 0.58]]);
    addLine(L.lead, 92, [['F#5', 4, 0.66]]);

    return finalizeTrack(
      {
        id: 'sunlit-strings',
        title: 'Sunlit Strings',
        artist: 'Paper Airplanes',
        album: 'Summer Silhouette',
        year: 2007,
        genre: 'Acoustic',
        coverId: 'sunlit-strings',
        bpm: 108,
        synthPreset: 'acoustic'
      },
      TOTAL_BEATS,
      L
    );
  }

  // ---------------------------------------------------------------------------
  // 6. Paper Lanterns — Nostalgic E-Piano / Pentatonic (92 BPM, E minor, 18 bars = 72 beats = 46.96s)
  // ---------------------------------------------------------------------------
  function buildPaperLanterns() {
    var L = emptyLayers();
    var BARS = 18;
    var TOTAL_BEATS = BARS * 4;

    var CHORDS = {
      Em9:   { pad: ['E3', 'B3', 'D4', 'F#4'], arp: ['E4', 'G4', 'B4', 'D5'], bass: 'E2' },
      Em7:   { pad: ['E3', 'B3', 'D4', 'G4'],  arp: ['E4', 'G4', 'B4', 'D5'], bass: 'E2' },
      Em:    { pad: ['E3', 'B3', 'E4', 'G4'],  arp: ['E4', 'G4', 'B4', 'E5'], bass: 'E2' },
      Cmaj7: { pad: ['C3', 'G3', 'B3', 'E4'],  arp: ['G4', 'B4', 'E5', 'G5'], bass: 'C2' },
      G:     { pad: ['G3', 'D4', 'G4', 'B4'],  arp: ['G4', 'B4', 'D5', 'G5'], bass: 'G2' },
      D:     { pad: ['D3', 'A3', 'D4', 'F#4'], arp: ['D4', 'A4', 'D5', 'E5'], bass: 'D2' },
      Am7:   { pad: ['A3', 'E4', 'G4'],        arp: ['E4', 'G4', 'A4', 'B4'], bass: 'A2' },
      Bm7:   { pad: ['B3', 'F#4', 'A4'],       arp: ['D4', 'A4', 'B4', 'D5'], bass: 'B2' }
    };

    var prog = [
      // Intro (0-1)
      'Em9', 'Cmaj7',
      // Verse A (2-9)
      'Em7', 'Cmaj7', 'G', 'D', 'Em7', 'Cmaj7', 'Am7', 'Bm7',
      // Refrain B (10-13)
      'Cmaj7', 'D', 'Em7', 'G',
      // Outro (14-17)
      'Cmaj7', 'Bm7', 'Am7', 'Em'
    ];

    for (var bar = 0; bar < BARS; bar++) {
      var b = bar * 4;
      var c = CHORDS[prog[bar]];
      var isIntro = bar < 2;
      var isRefrain = bar >= 10 && bar < 14;
      var isFinal = bar === 17;

      // Floating electric piano chords
      addChord(L.chords, b, c.pad, isFinal ? 4.0 : 3.9, isRefrain ? 0.42 : isIntro ? 0.30 : 0.36);

      // Gentle river-current bass notes
      if (isFinal) {
        addNote(L.bass, b, c.bass, 3.8, 0.50);
      } else {
        addNote(L.bass, b, c.bass, 2.8, isRefrain ? 0.58 : 0.48);
        addNote(L.bass, b + 3, c.arp[0], 0.9, 0.32);
      }

      // Delicate bell / harp water-ripple arpeggios
      if (isFinal) {
        addArpPattern(L.arp, b, ['E5', 'G5', 'B5', 'E6'], [0, 1, 2, 3], 0.5, 1.5, 0.24, [0.28, 0.25, 0.22, 0.18]);
      } else {
        var arpVel = isRefrain ? 0.34 : isIntro ? 0.24 : 0.29;
        addArpPattern(
          L.arp,
          b,
          c.arp,
          [0, 1, 2, 3, 2, 1, 2, 0],
          0.5,
          0.75,
          arpVel,
          [arpVel + 0.05, arpVel - 0.02, arpVel, arpVel + 0.04, arpVel - 0.02, arpVel - 0.04, arpVel, arpVel - 0.05]
        );
      }

      // Whisper-soft twilight pulse
      if (bar >= 2 && bar < 16) {
        addDrum(L.drums, b, 'kick', isRefrain ? 0.48 : 0.38);
        addDrum(L.drums, b + 2.5, 'kick', isRefrain ? 0.36 : 0.28);
        addDrum(L.drums, b + 2.0, 'snare', isRefrain ? 0.28 : 0.20);
        addDrum(L.drums, b + 1.0, 'hat', isRefrain ? 0.20 : 0.14);
        addDrum(L.drums, b + 3.0, 'hat', isRefrain ? 0.22 : 0.16);
      } else if (bar === 16) {
        addDrum(L.drums, b, 'kick', 0.32);
        addDrum(L.drums, b + 2, 'hat', 0.12);
      }
    }

    // Intro chimes (bars 0-1)
    addLine(L.lead, 0, [[null, 1], ['B5', 1.5, 0.44], ['G5', 1.5, 0.40]]);
    addLine(L.lead, 4, [['E5', 2, 0.46], [null, 1], ['G4', 0.5, 0.42], ['A4', 0.5, 0.48]]);

    // Verse A — lyrical E minor pentatonic (E, G, A, B, D) (bars 2-9)
    addLine(L.lead, 8,  [['B4', 1.5, 0.72], ['D5', 0.5, 0.68], ['E5', 1.5, 0.78], ['D5', 0.5, 0.66]]);
    addLine(L.lead, 12, [['B4', 1, 0.70],   ['G4', 1, 0.64],   ['A4', 1.5, 0.68], ['G4', 0.5, 0.60]]);
    addLine(L.lead, 16, [['B4', 1.5, 0.72], ['A4', 0.5, 0.66], ['G4', 1, 0.64],   ['D5', 1, 0.76]]);
    addLine(L.lead, 20, [['A4', 2, 0.68],   ['B4', 1, 0.66],   ['A4', 1, 0.62]]);
    addLine(L.lead, 24, [['E5', 1.5, 0.78], ['G5', 0.5, 0.82], ['E5', 1, 0.74],   ['D5', 1, 0.70]]);
    addLine(L.lead, 28, [['B4', 1, 0.70],   ['A4', 0.5, 0.64], ['G4', 0.5, 0.60], ['E4', 2, 0.64]]);
    addLine(L.lead, 32, [['G4', 1, 0.64],   ['A4', 1, 0.68],   ['B4', 1, 0.72],   ['D5', 1, 0.76]]);
    addLine(L.lead, 36, [['B4', 2, 0.72],   ['A4', 1, 0.66],   ['G4', 1, 0.62]]);

    // Refrain B — glowing lanterns drifting upstream (bars 10-13)
    addLine(L.lead, 40, [['E5', 1, 0.80],   ['G5', 1, 0.84],   ['A5', 1.5, 0.88], ['G5', 0.5, 0.78]]);
    addLine(L.lead, 44, [['E5', 1, 0.78],   ['D5', 1, 0.74],   ['B4', 1, 0.70],   ['A4', 1, 0.66]]);
    addLine(L.lead, 48, [['B4', 1, 0.72],   ['D5', 1, 0.78],   ['E5', 1.5, 0.82], ['G5', 0.5, 0.80]]);
    addLine(L.lead, 52, [['D5', 2, 0.76],   ['B4', 1, 0.68],   ['G4', 1, 0.64]]);

    // Outro — fading into twilight (bars 14-17)
    addLine(L.lead, 56, [['E5', 1.5, 0.68], ['D5', 0.5, 0.60], ['B4', 2, 0.62]]);
    addLine(L.lead, 60, [['A4', 1.5, 0.60], ['G4', 0.5, 0.54], ['B4', 2, 0.58]]);
    addLine(L.lead, 64, [['A4', 1.5, 0.56], ['G4', 0.5, 0.52], ['E4', 2, 0.50]]);
    addLine(L.lead, 68, [['E4', 4, 0.56]]);

    return finalizeTrack(
      {
        id: 'paper-lanterns',
        title: 'Paper Lanterns',
        artist: 'Eastward Wind',
        album: 'Twilight River',
        year: 2005,
        genre: 'Nostalgic',
        coverId: 'paper-lanterns',
        bpm: 92,
        synthPreset: 'epiano'
      },
      TOTAL_BEATS,
      L
    );
  }

  // ---------------------------------------------------------------------------
  // 7. Velvet Horizon — Dream Pop / Orchestral Anthem (100 BPM, Eb major, 22 bars = 88 beats = 52.80s)
  // ---------------------------------------------------------------------------
  function buildVelvetHorizon() {
    var L = emptyLayers();
    var BARS = 22;
    var TOTAL_BEATS = BARS * 4;

    var CHORDS = {
      Eb:  { pad: ['Eb3', 'G3', 'Bb3', 'Eb4'], arp: ['Eb4', 'G4', 'Bb4', 'Eb5'], bass: 'Eb2', fifth: 'Bb2' },
      Cm7: { pad: ['Eb3', 'G3', 'Bb3', 'C4'],  arp: ['Eb4', 'G4', 'Bb4', 'C5'],  bass: 'C2',  fifth: 'G2' },
      Ab:  { pad: ['Eb3', 'Ab3', 'C4', 'Eb4'], arp: ['Eb4', 'Ab4', 'C5', 'Eb5'], bass: 'Ab2', fifth: 'Eb2' },
      Bb:  { pad: ['F3', 'Bb3', 'D4', 'F4'],   arp: ['F4', 'Bb4', 'D5', 'F5'],   bass: 'Bb2', fifth: 'F2' },
      Gm7: { pad: ['F3', 'G3', 'Bb3', 'D4'],   arp: ['G4', 'Bb4', 'D5', 'F5'],   bass: 'G2',  fifth: 'D2' }
    };

    var prog = [
      // Intro (0-3)
      'Eb', 'Cm7', 'Ab', 'Bb',
      // Theme A (4-11)
      'Eb', 'Cm7', 'Ab', 'Bb', 'Eb', 'Gm7', 'Ab', 'Bb',
      // Soaring Anthem Chorus B (12-19)
      'Ab', 'Bb', 'Cm7', 'Eb', 'Ab', 'Bb', 'Eb', 'Bb',
      // Closing plagal horizon cadence (20-21)
      'Ab', 'Eb'
    ];

    for (var bar = 0; bar < BARS; bar++) {
      var b = bar * 4;
      var c = CHORDS[prog[bar]];
      var isIntro = bar < 4;
      var isChorus = bar >= 12 && bar < 20;
      var isFinal = bar === 21;

      // Shimmering wide orchestral string pad
      addChord(L.chords, b, c.pad, isFinal ? 4.0 : 3.9, isChorus ? 0.52 : isIntro ? 0.34 : 0.44);

      // Warm swelling bass
      if (isFinal) {
        addNote(L.bass, b, c.bass, 3.9, 0.56);
      } else if (isChorus) {
        for (var i = 0; i < 4; i++) {
          addNote(L.bass, b + i, i === 2 ? c.fifth : c.bass, 0.9, i % 2 === 0 ? 0.72 : 0.60);
        }
      } else {
        addNote(L.bass, b, c.bass, 1.9, isIntro ? 0.44 : 0.58);
        addNote(L.bass, b + 2, c.fifth, 1.9, isIntro ? 0.38 : 0.50);
      }

      // Dream-pop shimmering harp/string arpeggio
      if (isFinal) {
        addArpPattern(L.arp, b, ['Eb5', 'G5', 'Bb5', 'Eb6'], [0, 1, 2, 3], 0.5, 1.8, 0.28, [0.34, 0.30, 0.26, 0.22]);
      } else {
        var arpVel = isChorus ? 0.36 : isIntro ? 0.24 : 0.30;
        addArpPattern(
          L.arp,
          b,
          c.arp,
          [0, 1, 2, 3, 2, 3, 2, 1],
          0.5,
          0.62,
          arpVel,
          [arpVel + 0.05, arpVel - 0.03, arpVel, arpVel + 0.05, arpVel, arpVel + 0.04, arpVel - 0.02, arpVel - 0.04]
        );
      }

      // Cinematic dream-pop pulse
      if (bar >= 4 && bar < 20) {
        var kickVel = isChorus ? 0.80 : 0.64;
        var snareVel = isChorus ? 0.68 : 0.48;
        addDrum(L.drums, b, 'kick', kickVel);
        addDrum(L.drums, b + 2, 'kick', kickVel - 0.06);
        addDrum(L.drums, b + 1, 'snare', snareVel);
        addDrum(L.drums, b + 3, 'snare', snareVel);
        if (isChorus) {
          for (var h = 0; h < 8; h++) {
            addDrum(L.drums, b + h * 0.5, 'hat', h % 2 === 1 ? 0.34 : 0.18);
          }
        } else {
          addDrum(L.drums, b + 0.5, 'hat', 0.18);
          addDrum(L.drums, b + 2.5, 'hat', 0.18);
        }
      } else if (bar === 20) {
        addDrum(L.drums, b, 'kick', 0.52);
        addDrum(L.drums, b + 2, 'snare', 0.34);
      } else if (bar === 21) {
        addDrum(L.drums, b, 'kick', 0.46);
      }
    }

    // Intro sighs across the sunset (bars 0-3)
    addLine(L.lead, 0,  [['G5', 3.0, 0.50], [null, 1.0]]);
    addLine(L.lead, 4,  [['Eb5', 3.0, 0.48], [null, 1.0]]);
    addLine(L.lead, 8,  [['C5', 2.0, 0.46], ['Eb5', 2.0, 0.50]]);
    addLine(L.lead, 12, [['D5', 2.5, 0.52], ['F5', 1.5, 0.58]]);

    // Theme A — luminous Eb major melody (bars 4-11)
    addLine(L.lead, 16, [['G5', 2, 0.80],   ['F5', 0.5, 0.70], ['Eb5', 0.5, 0.68], ['Bb4', 1, 0.66]]);
    addLine(L.lead, 20, [['Eb5', 1.5, 0.74],['G5', 0.5, 0.80], ['F5', 1, 0.72],   ['Eb5', 1, 0.70]]);
    addLine(L.lead, 24, [['C5', 1.5, 0.72], ['Eb5', 0.5, 0.76],['Ab5', 1.5, 0.84],['G5', 0.5, 0.78]]);
    addLine(L.lead, 28, [['F5', 2, 0.78],   ['D5', 1, 0.68],   ['F5', 1, 0.74]]);
    addLine(L.lead, 32, [['G5', 1.5, 0.80], ['Bb5', 0.5, 0.88],['G5', 1, 0.78],   ['Eb5', 1, 0.72]]);
    addLine(L.lead, 36, [['D5', 1.5, 0.74], ['F5', 0.5, 0.78], ['G5', 1.5, 0.82], ['F5', 0.5, 0.74]]);
    addLine(L.lead, 40, [['Eb5', 1.5, 0.76],['C5', 0.5, 0.68], ['Eb5', 1, 0.76],  ['G5', 1, 0.82]]);
    addLine(L.lead, 44, [['F5', 2, 0.78],   ['Eb5', 0.5, 0.70],['D5', 0.5, 0.66], ['Bb4', 1, 0.64]]);

    // Anthem Chorus B — soaring afterglow finale (bars 12-19)
    addLine(L.lead, 48, [['Ab5', 1.5, 0.90],['G5', 0.5, 0.82], ['Eb5', 1, 0.78],  ['C5', 1, 0.72]]);
    addLine(L.lead, 52, [['Bb5', 1.5, 0.94],['Ab5', 0.5, 0.84],['G5', 1, 0.80],   ['F5', 1, 0.76]]);
    addLine(L.lead, 56, [['G5', 1.5, 0.88], ['F5', 0.5, 0.80], ['Eb5', 1, 0.78],  ['G5', 1, 0.86]]);
    addLine(L.lead, 60, [['Bb5', 2, 0.92],  ['G5', 1, 0.82],   ['Eb5', 1, 0.76]]);
    addLine(L.lead, 64, [['C6', 1, 0.96],   ['Bb5', 0.5, 0.88],['Ab5', 0.5, 0.84],['Eb5', 1, 0.78], ['Ab5', 1, 0.88]]);
    addLine(L.lead, 68, [['Bb5', 1.5, 0.92],['G5', 0.5, 0.82], ['F5', 1, 0.78],   ['D5', 1, 0.72]]);
    addLine(L.lead, 72, [['G5', 1, 0.86],   ['Bb5', 1, 0.92],  ['Eb6', 1, 0.98],  ['D6', 0.5, 0.90], ['Bb5', 0.5, 0.86]]);
    addLine(L.lead, 76, [['Bb5', 2, 0.90],  ['G5', 0.5, 0.80], ['F5', 0.5, 0.76], ['D5', 1, 0.72]]);

    // Closing Horizon Resolve (bars 20-21)
    addLine(L.lead, 80, [['Eb5', 1.5, 0.74],['C5', 0.5, 0.64], ['Eb5', 2, 0.68]]);
    addLine(L.lead, 84, [['G5', 4, 0.72]]);

    return finalizeTrack(
      {
        id: 'velvet-horizon',
        title: 'Velvet Horizon',
        artist: 'Glass Waves',
        album: 'Afterglow',
        year: 2008,
        genre: 'Dream Pop',
        coverId: 'velvet-horizon',
        bpm: 100,
        synthPreset: 'orchestral'
      },
      TOTAL_BEATS,
      L
    );
  }

  var tracks = [
    buildMidnightDrive(),
    buildStarlightPromenade(),
    buildNeonArcade(),
    buildRainyBay(),
    buildSunlitStrings(),
    buildPaperLanterns(),
    buildVelvetHorizon()
  ];

  var playlists = [
    {
      id: 'favorites',
      name: 'Favorites',
      trackIds: ['midnight-drive', 'sunlit-strings', 'paper-lanterns', 'starlight-promenade']
    },
    {
      id: 'late-night',
      name: 'Late Night Chill',
      trackIds: ['rainy-bay', 'velvet-horizon', 'starlight-promenade']
    },
    {
      id: 'retro-arcade',
      name: 'Retro Arcade',
      trackIds: ['neon-arcade', 'midnight-drive', 'velvet-horizon']
    },
    {
      id: 'classics-2007',
      name: '2007 Classics',
      trackIds: ['sunlit-strings', 'midnight-drive', 'rainy-bay', 'paper-lanterns']
    }
  ];

  function getTrackById(id) {
    for (var i = 0; i < tracks.length; i++) {
      if (tracks[i].id === id) return tracks[i];
    }
    return null;
  }

  function getPlaylistById(id) {
    for (var i = 0; i < playlists.length; i++) {
      if (playlists[i].id === id) return playlists[i];
    }
    return null;
  }

  function getPlaylistTracks(id) {
    var pl = getPlaylistById(id);
    if (!pl) return [];
    var result = [];
    for (var i = 0; i < pl.trackIds.length; i++) {
      var track = getTrackById(pl.trackIds[i]);
      if (track) result.push(track);
    }
    return result;
  }

  function formatDuration(sec) {
    var safe = typeof sec === 'number' && isFinite(sec) && sec > 0 ? sec : 0;
    var total = Math.floor(safe);
    var mins = Math.floor(total / 60);
    var secs = total % 60;
    return mins + ':' + (secs < 10 ? '0' : '') + secs;
  }

  window.IPodTracks = {
    tracks: tracks,
    playlists: playlists,
    getTrackById: getTrackById,
    getPlaylistById: getPlaylistById,
    getPlaylistTracks: getPlaylistTracks,
    formatDuration: formatDuration
  };
})();
