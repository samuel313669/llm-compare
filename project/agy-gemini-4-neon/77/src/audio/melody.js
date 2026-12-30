/**
 * Original Musical Theme ("The Pelican Postal Theme") & 24 Style Arrangements
 *
 * Tempo: 120 BPM (1 beat = 0.5s, 1 bar = 2.0s).
 * Key: D Major / Modal Variants per World.
 * Every world arranges the SAME recognizable original main motif using its
 * authentic instrumentation, rhythm feel, harmony, chain-tick cadence, and
 * synchronized event accent cues!
 */

// MIDI note number to frequency (Hz)
export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Original 3-Bar Main Theme (12 beats = 6.0s at 120 BPM)
 * Format: [beatOffset, durationBeats, midiNote, velocity]
 * Signature rising D-major triad + playful cycling bounce!
 */
export const MAIN_THEME_MAJOR = [
  // Bar 1 (Arrival, beats 0..4): D5 - F#5 - A5 - B5 - A5 - F#5 - E5 - D5
  [0.0, 0.45, 74, 0.95],
  [0.5, 0.45, 78, 0.85],
  [1.0, 0.7, 81, 1.0],
  [1.75, 0.25, 83, 0.78],
  [2.0, 0.45, 81, 0.92],
  [2.5, 0.45, 78, 0.82],
  [3.0, 0.45, 76, 0.85],
  [3.5, 0.45, 74, 0.8],
  // Bar 2 (The Event, beats 4..8): E5 - G5 - B5 - A5 - F#5 - E5 - D5
  [4.0, 0.45, 76, 0.95],
  [4.5, 0.45, 79, 0.88],
  [5.0, 0.7, 83, 1.0],
  [5.75, 0.25, 81, 0.82],
  [6.0, 0.45, 78, 0.9],
  [6.5, 0.45, 76, 0.82],
  [7.0, 0.9, 74, 0.95],
  // Bar 3 (Response & Departure Pickup, beats 8..12): A4 - B4 - D5 - F#5 - A5 - G5 - F#5 - E5 -> D5
  [8.0, 0.45, 69, 0.85],
  [8.5, 0.45, 71, 0.88],
  [9.0, 0.45, 74, 0.95],
  [9.5, 0.45, 78, 0.92],
  [10.0, 0.45, 81, 1.0],
  [10.5, 0.45, 79, 0.88],
  [11.0, 0.45, 78, 0.9],
  [11.5, 0.45, 76, 0.95],
];

/** Minor / Dark Variant (Industrial Tech, Cyberpunk, Glitch, Retro Occult) */
export const MAIN_THEME_MINOR = MAIN_THEME_MAJOR.map(([b, d, m, v]) => {
  // Lower 3rd (F#->F), 6th (B->Bb), 7th (C#->C)
  const mod = ((m - 62) % 12 + 12) % 12;
  let shift = 0;
  if (mod === 4) shift = -1;
  if (mod === 9) shift = -1;
  if (mod === 11) shift = -1;
  return [b, d, m + shift, v];
});

/** Chinese Pentatonic Variant (W13 Ink Painting: D-E-F#-A-B, spacious guqin/dizi phrasing!) */
export const MAIN_THEME_PENTATONIC = [
  [0.0, 1.2, 74, 0.95],
  [1.5, 0.75, 78, 0.85],
  [2.5, 1.4, 81, 1.0],
  [4.0, 1.0, 83, 0.92],
  [5.25, 0.75, 81, 0.85],
  [6.25, 1.5, 74, 0.95],
  [8.0, 0.9, 69, 0.82],
  [9.0, 0.9, 71, 0.85],
  [10.0, 0.9, 74, 0.95],
  [11.0, 0.9, 76, 0.9],
];

/** Japanese In/Yo Woodblock Variant (W14 Ukiyo-e: D-Eb-G-A-C-D shamisen & shakuhachi) */
export const MAIN_THEME_JAPANESE = [
  [0.0, 0.45, 74, 1.0],
  [0.5, 0.45, 75, 0.85],
  [1.0, 0.75, 79, 0.95],
  [2.0, 0.5, 81, 1.0],
  [2.5, 0.45, 79, 0.85],
  [3.0, 0.8, 74, 0.9],
  [4.0, 0.5, 75, 0.92],
  [4.5, 0.5, 79, 0.9],
  [5.0, 1.0, 81, 1.0],
  [6.5, 1.2, 74, 0.95],
  [8.0, 0.5, 69, 0.88],
  [8.5, 0.5, 72, 0.9],
  [9.0, 0.5, 74, 0.96],
  [9.5, 0.5, 79, 0.92],
  [10.0, 0.5, 81, 1.0],
  [10.5, 0.5, 79, 0.9],
  [11.0, 0.85, 75, 0.94],
];

/** 80s Mall Jazz Maj9 / Smooth Sax Variant for W21 Vaporwave (tuned to sound dreamy when tape-slowed!) */
export const MAIN_THEME_MALLJAZZ = [
  [0.0, 0.75, 74, 0.92],
  [0.75, 0.45, 78, 0.82],
  [1.25, 0.95, 81, 0.96],
  [2.25, 0.5, 85, 0.88], // C#6 lush maj7 color!
  [2.75, 1.1, 83, 0.92],
  [4.0, 0.75, 76, 0.9],
  [4.75, 0.5, 79, 0.84],
  [5.25, 1.0, 83, 0.95],
  [6.5, 1.25, 78, 0.88],
  [8.0, 0.75, 74, 0.9],
  [9.0, 0.75, 78, 0.88],
  [10.0, 0.95, 81, 0.94],
  [11.0, 0.9, 76, 0.92],
];

/** Standard 3-Bar Chord Progression (D - A/G - Bm - G - A -> D) */
export const CHORDS_MAJOR = [
  [0, 2, [50, 57, 62, 66]], // D
  [2, 2, [47, 54, 59, 62]], // Bm
  [4, 2, [43, 50, 55, 59]], // G
  [6, 2, [50, 57, 62, 66]], // D
  [8, 2, [43, 50, 55, 62]], // Gmaj7
  [10, 2, [45, 52, 57, 61]], // A7
];

export const CHORDS_MINOR = [
  [0, 2, [50, 57, 62, 65]], // Dm
  [2, 2, [46, 53, 58, 62]], // Bb
  [4, 2, [43, 50, 55, 58]], // Gm
  [6, 2, [50, 57, 62, 65]], // Dm
  [8, 2, [46, 53, 58, 62]], // Bb
  [10, 2, [45, 52, 57, 61]], // A7
];

export const CHORDS_MALLJAZZ = [
  [0, 2, [50, 57, 61, 66]], // Dmaj7
  [2, 2, [47, 54, 57, 62]], // Bm7
  [4, 2, [43, 50, 54, 59]], // Gmaj7
  [6, 2, [45, 52, 55, 61]], // A13
  [8, 2, [43, 50, 54, 59]], // Gmaj7
  [10, 2, [45, 52, 55, 61]], // A9
];

/**
 * Per-Segment Arrangement Specs (24 Segments: 0 = Intro, 1..22 = Worlds, 23 = Outro)
 * Every entry defines authentic instruments, groove, reverb, chain-tick density, and
 * exact event-locked SFX cues!
 */
export const ARRANGEMENTS = [
  // 0: Intro — Solo clean music-box / acoustic piano playing opening of main motif
  {
    id: 'intro',
    lead: 'piano',
    pad: 'none',
    bass: 'none',
    drums: 'none',
    reverb: 0.25,
    chainGain: 0.08,
    bellAt: [3.68, 4.0],
    sfx: [
      { beat: 0.4, type: 'typeclick' }, { beat: 0.9, type: 'typeclick' }, { beat: 1.4, type: 'typeclick' },
      { beat: 1.9, type: 'typeclick' }, { beat: 7.36, type: 'flutter' }, { beat: 8.0, type: 'accent' },
    ],
  },
  // 1: 红黑拼贴风 — Jazz-Rock: walking bass, syncopated snare, punchy brass stabs
  {
    id: 'w01',
    theme: 'major',
    chords: 'major',
    lead: 'brass',
    pad: 'organ',
    bass: 'walking',
    drums: 'jazzrock',
    reverb: 0.16,
    chainGain: 0.14,
    bellAt: [0.0],
    sfx: [{ beat: 4.1, type: 'whoosh' }, { beat: 6.7, type: 'slam' }],
  },
  // 2: 星际列车风 — Space Opera: wide sweeping strings, choir pad, glockenspiel, train rhythm
  {
    id: 'w02',
    theme: 'major',
    chords: 'major',
    lead: 'glock',
    pad: 'choir',
    bass: 'strings',
    drums: 'train',
    reverb: 0.46,
    chainGain: 0.1,
    bellAt: [0.0],
    sfx: [{ beat: 5.9, type: 'punch' }, { beat: 6.6, type: 'sparkle' }],
  },
  // 3: 奇幻冒险金饰风 — Orchestral Adventure: bright strings, flute, heroic French horn
  {
    id: 'w03',
    theme: 'major',
    chords: 'major',
    lead: 'flute',
    pad: 'strings',
    bass: 'horn',
    drums: 'march',
    reverb: 0.36,
    chainGain: 0.11,
    bellAt: [0.0],
    sfx: [{ beat: 4.0, type: 'clang' }, { beat: 6.3, type: 'whoosh' }],
  },
  // 4: 清爽蓝白校园风 — Bright Electro-Pop: sparkling piano, bubbly synth, crisp pop beat
  {
    id: 'w04',
    theme: 'major',
    chords: 'major',
    lead: 'synthpop',
    pad: 'piano',
    bass: 'pop',
    drums: 'fourfloor',
    reverb: 0.22,
    chainGain: 0.12,
    bellAt: [0.0],
    sfx: [{ beat: 3.2, type: 'chime' }, { beat: 5.7, type: 'stamp' }, { beat: 7.7, type: 'notif' }],
  },
  // 5: Galgame 美术风 — Gentle piano & warm strings, slice-of-life light beat
  {
    id: 'w05',
    theme: 'major',
    chords: 'major',
    lead: 'piano',
    pad: 'strings',
    bass: 'soft',
    drums: 'light',
    reverb: 0.34,
    chainGain: 0.08,
    bellAt: [0.0],
    sfx: [{ beat: 4.8, type: 'blip' }, { beat: 7.0, type: 'select' }],
  },
  // 6: 萌系 Q 版 — Toy piano, bright ukulele strums & cheerful whistle
  {
    id: 'w06',
    theme: 'major',
    chords: 'major',
    lead: 'toypiano',
    pad: 'ukulele',
    bass: 'pizz',
    drums: 'toy',
    reverb: 0.18,
    chainGain: 0.12,
    bellAt: [0.0],
    sfx: [{ beat: 4.1, type: 'chomp' }, { beat: 8.4, type: 'sparkle' }],
  },
  // 7: 偶像音游风 — Idol Pop: 4-beat dance drums, bright supersaw synth & sparkling lead
  {
    id: 'w07',
    theme: 'major',
    chords: 'major',
    lead: 'supersaw',
    pad: 'synthpop',
    bass: 'dance',
    drums: 'idol',
    reverb: 0.25,
    chainGain: 0.1,
    bellAt: [0.0],
    sfx: [{ beat: 5.7, type: 'sparkle' }, { beat: 8.9, type: 'missbuzz' }],
  },
  // 8: 1930 年代黑白橡皮管卡通 — Ragtime piano, clarinet & trumpet, woodblock & spring boing!
  {
    id: 'w08',
    theme: 'major',
    chords: 'major',
    lead: 'clarinet',
    pad: 'ragpiano',
    bass: 'tuba',
    drums: 'ragtime',
    reverb: 0.14,
    chainGain: 0.14,
    bellAt: [0.0],
    sfx: [{ beat: 5.25, type: 'boing' }, { beat: 6.3, type: 'woodblock' }, { beat: 7.7, type: 'slideup' }],
  },
  // 9: 现代数码动画 — EMOTIONAL CLIMAX! Soaring piano, lush strings, post-rock shimmer guitar!
  {
    id: 'w09',
    theme: 'major',
    chords: 'major',
    lead: 'postrock',
    pad: 'strings',
    bass: 'warm',
    drums: 'cinematic',
    reverb: 0.52,
    chainGain: 0.08,
    bellAt: [0.0],
    sfx: [
      { beat: 2.0, type: 'crossing' }, { beat: 3.0, type: 'crossing' },
      { beat: 4.1, type: 'trainrush' }, { beat: 7.4, type: 'swell' },
    ],
  },
  // 10: 复古神秘学印刷风 — Vintage gramophone crackle, upright piano & dusty accordion waltz
  {
    id: 'w10',
    theme: 'minor',
    chords: 'minor',
    lead: 'accordion',
    pad: 'piano',
    bass: 'soft',
    drums: 'vinyl',
    reverb: 0.24,
    chainGain: 0.1,
    bellAt: [0.0],
    sfx: [{ beat: 2.0, type: 'typeclick' }, { beat: 7.1, type: 'stamp' }],
    vintageFilter: true,
  },
  // 11: 工业机能风 — Industrial electronic: metallic clangs, hydraulic hiss, dark sub-synth
  {
    id: 'w11',
    theme: 'minor',
    chords: 'minor',
    lead: 'industrial',
    pad: 'darkpad',
    bass: 'sub',
    drums: 'industrial',
    reverb: 0.22,
    chainGain: 0.15,
    bellAt: [0.0],
    sfx: [{ beat: 3.5, type: 'hiss' }, { beat: 4.5, type: 'xray' }, { beat: 7.2, type: 'clang' }],
  },
  // 12: 蓝图工程绘图 — Crisp marimba & celesta, mechanical typewriter rhythm
  {
    id: 'w12',
    theme: 'major',
    chords: 'major',
    lead: 'marimba',
    pad: 'celesta',
    bass: 'pizz',
    drums: 'typewriter',
    reverb: 0.22,
    chainGain: 0.12,
    bellAt: [0.0],
    sfx: [{ beat: 6.8, type: 'typeclick' }, { beat: 7.7, type: 'carriage' }],
  },
  // 13: 水墨国风 — Guqin & breathy bamboo dizi flute, generous negative space (留白)
  {
    id: 'w13',
    theme: 'pentatonic',
    chords: 'none',
    lead: 'dizi',
    pad: 'guqin',
    bass: 'none',
    drums: 'ink',
    reverb: 0.45,
    chainGain: 0.06,
    bellAt: [0.0],
    sfx: [{ beat: 6.0, type: 'stamp' }],
  },
  // 14: 浮世绘 — Percussive shamisen, haunting shakuhachi flute & crisp taiko drum
  {
    id: 'w14',
    theme: 'japanese',
    chords: 'none',
    lead: 'shamisen',
    pad: 'shakuhachi',
    bass: 'taikobass',
    drums: 'taiko',
    reverb: 0.3,
    chainGain: 0.11,
    bellAt: [0.0],
    sfx: [{ beat: 5.0, type: 'hyoshigi' }, { beat: 6.8, type: 'whoosh' }],
  },
  // 15: 剪纸艺术 — Sparkling xylophone, plucked harp & delicate metallic wind chimes
  {
    id: 'w15',
    theme: 'major',
    chords: 'major',
    lead: 'marimba',
    pad: 'harp',
    bass: 'pizz',
    drums: 'windchime',
    reverb: 0.36,
    chainGain: 0.1,
    bellAt: [0.0],
    sfx: [{ beat: 5.9, type: 'flutter' }, { beat: 8.6, type: 'sparkle' }],
  },
  // 16: 印象派 — Debussy piano arpeggios, shimmering harp & warm muted strings
  {
    id: 'w16',
    theme: 'major',
    chords: 'major',
    lead: 'piano',
    pad: 'harp',
    bass: 'strings',
    drums: 'none',
    reverb: 0.5,
    chainGain: 0.07,
    bellAt: [0.0],
    sfx: [{ beat: 5.2, type: 'sparkle' }],
  },
  // 17: 波普艺术 — 60s Surf-Rock twangy guitar, combo electric organ & snappy handclaps!
  {
    id: 'w17',
    theme: 'major',
    chords: 'major',
    lead: 'surfguitar',
    pad: 'organ',
    bass: 'walking',
    drums: 'surf',
    reverb: 0.32,
    chainGain: 0.13,
    bellAt: [0.0, 3.15],
    sfx: [{ beat: 3.15, type: 'comicding' }, { beat: 6.0, type: 'clap' }],
  },
  // 18: 街头涂鸦 — Old-school Hip-Hop boom-bap drum machine, chunky bass & vinyl DJ scratches!
  {
    id: 'w18',
    theme: 'minor',
    chords: 'minor',
    lead: 'synthpop',
    pad: 'organ',
    bass: 'sub',
    drums: 'hiphop',
    reverb: 0.16,
    chainGain: 0.14,
    bellAt: [0.0],
    sfx: [{ beat: 4.5, type: 'spray' }, { beat: 5.5, type: 'scratch' }, { beat: 8.1, type: 'spray' }],
  },
  // 19: 像素艺术 — Authentic Chiptune: 2 pulse leads, 1 triangle bass, 1 noise channel + original 1UP SFX!
  {
    id: 'w19',
    theme: 'major',
    chords: 'major',
    lead: 'chip_pulse',
    pad: 'chip_harm',
    bass: 'chip_tri',
    drums: 'chip_noise',
    reverb: 0.04,
    chainGain: 0.1,
    bellAt: [0.0],
    sfx: [
      { beat: 2.8, type: 'chip_jump' },
      { beat: 5.3, type: 'chip_stomp' },
      { beat: 7.0, type: 'chip_1up' },
    ],
  },
  // 20: 赛博朋克 — Dark synthwave sawtooth bass, gated electronic snare & rain ambience
  {
    id: 'w20',
    theme: 'minor',
    chords: 'minor',
    lead: 'cyberlead',
    pad: 'darkpad',
    bass: 'cyberbass',
    drums: 'synthwave',
    reverb: 0.35,
    chainGain: 0.12,
    bellAt: [0.0],
    sfx: [{ beat: 3.8, type: 'xray' }, { beat: 6.1, type: 'sparkle' }, { beat: 7.7, type: 'notif' }],
    rainBed: true,
  },
  // 21: 蒸汽波 — Slowed 80s Mall-Cassette Jazz (EP, fretless bass, sax) + tape pitch-drop, stutter loop & speedup!
  {
    id: 'w21',
    theme: 'malljazz',
    chords: 'malljazz',
    lead: 'sax',
    pad: 'rhodes',
    bass: 'fretless',
    drums: 'mall',
    reverb: 0.62,
    chainGain: 0.08,
    bellAt: [0.0],
    sfx: [{ beat: 2.4, type: 'win95' }, { beat: 8.8, type: 'notif' }],
    vaporwaveTape: true,
  },
  // 22: 故障艺术 — Glitch electronic: bitcrushed, stutter-sliced melody breaking and reassembling!
  {
    id: 'w22',
    theme: 'minor',
    chords: 'minor',
    lead: 'glitchlead',
    pad: 'darkpad',
    bass: 'sub',
    drums: 'glitch',
    reverb: 0.18,
    chainGain: 0.12,
    bellAt: [0.0],
    sfx: [{ beat: 3.9, type: 'errbuzz' }, { beat: 6.5, type: 'slam' }, { beat: 7.5, type: 'sparkle' }],
    glitchCrush: true,
  },
  // 23: Outro (12s = 6 bars) — Grand Ensemble Tutti of all world instruments, resolving cleanly to 23-Bell Finale Chorus!
  {
    id: 'outro',
    theme: 'major',
    chords: 'major',
    lead: 'tutti',
    pad: 'strings',
    bass: 'warm',
    drums: 'cinematic',
    reverb: 0.44,
    chainGain: 0.09,
    bellAt: [0.0],
    sfx: [],
  },
];
