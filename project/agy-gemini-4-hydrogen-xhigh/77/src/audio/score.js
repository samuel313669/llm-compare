import {
  BEAT_SEC, INTRO_SEC, WORLD_SEC, OUTRO_START, TOTAL_DURATION, getWorldStart,
} from '../timeline.js';
import {
  midiToFreq, playTone, playPiano, playPluck, playNoise,
  playKick, playSnare, playHat, playWoodblock, playChainTick, playBikeBell,
} from './instruments.js';

// Original Main Theme in D Major (3 bars = 12 beats): [beat, durBeats, midi]
const MAIN_MELODY = [
  [0.0, 0.5, 74], [0.5, 0.5, 78], [1.0, 1.0, 81], [2.0, 0.5, 83], [2.5, 0.5, 81], [3.0, 1.0, 78],
  [4.0, 0.5, 79], [4.5, 0.5, 78], [5.0, 1.0, 76], [6.0, 0.5, 74], [6.5, 0.5, 76], [7.0, 1.0, 78],
  [8.0, 0.5, 81], [8.5, 0.5, 83], [9.0, 1.0, 86], [10.0, 0.5, 83], [10.5, 0.5, 81], [11.0, 1.0, 74],
];

// Pentatonic D Major mapping for Chinese Ink (13) & Ukiyo-e (14)
const PENTA_D = [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86];
function snapToPentatonic(midi) {
  let best = PENTA_D[0];
  let bestDist = 99;
  for (const p of PENTA_D) {
    const d = Math.abs(p - midi);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

const BASS_LINE = [
  [0, 50], [1, 50], [2, 45], [3, 54],
  [4, 43], [5, 50], [6, 45], [7, 49],
  [8, 50], [9, 47], [10, 43], [11, 45],
];

const CHORDS = [
  [0, [62, 66, 69]],   // D
  [2, [62, 66, 71]],   // Bm7
  [4, [59, 62, 67]],   // G
  [6, [57, 61, 64]],   // A
  [8, [62, 66, 69]],   // D
  [10, [59, 64, 67]],  // Em7 -> A
];

export function buildFullScoreEvents() {
  const events = [];
  const add = (time, fn, params) => {
    if (time >= 0 && time < TOTAL_DURATION - 0.01) {
      events.push({ time, fn, params });
    }
  };

  // =========================================================================
  // 1. INTRO (0.0 .. 5.0s, 2.5 bars = 10 beats): Solo Felt Piano + Bike Bell
  // =========================================================================
  const introNotes = [
    [0.5, 0.5, 74], [1.0, 0.5, 78], [1.5, 1.0, 81],
    [2.5, 0.5, 83], [3.0, 0.5, 81], [3.5, 1.0, 78],
    [4.5, 0.5, 79], [5.0, 0.5, 78], [5.5, 1.2, 76],
    [7.5, 0.5, 74], [8.0, 0.8, 78], [9.0, 1.0, 81],
  ];
  for (const [b, d, m] of introNotes) {
    add(b * BEAT_SEC, playPiano, { dur: d * BEAT_SEC * 1.15, midi: m, gain: 0.22, felt: true, wet: 0.32 });
  }
  // Soft bass root on beat 8 when 2nd line slams in + clear brass bike bell + chain ticks
  add(4.0, playPiano, { dur: 1.0, midi: 50, gain: 0.25, felt: true, wet: 0.25 });
  add(4.0, playBikeBell, { baseFreq: 1975, gain: 0.2, pan: 0.1 });
  add(4.25, playChainTick, { gain: 0.065 });
  add(4.5, playChainTick, { gain: 0.07 });
  add(4.75, playChainTick, { gain: 0.075 });

  // =========================================================================
  // 2. ALL 22 WORLDS (5.0 .. 137.0s, each 6.0s = 3 bars = 12 beats)
  // =========================================================================
  for (let w = 0; w < 22; w++) {
    const t0 = getWorldStart(w);

    // Subtle pedal chain percussion in moving sections (pauses cleanly in stop moments!)
    const skipChainBar2 = [2, 3, 7, 8, 10, 11, 12, 19, 21].includes(w);
    for (let b = 0; b < 12; b++) {
      if (skipChainBar2 && b >= 4 && b < 8) continue;
      if (w === 12 || w === 15) continue; // spacious guqin/impressionism keep chain whisper-soft
      add(t0 + b * BEAT_SEC, playChainTick, { gain: 0.045 });
    }

    switch (w) {
      // 4.1 红黑拼贴风: Jazz-Rock walking/slap bass, syncopated snare, brass stabs, giant stamp thud!
      case 0: {
        for (const [b, m] of BASS_LINE) {
          add(t0 + b * BEAT_SEC, playTone, { dur: 0.36, freq: midiToFreq(m), type: 'sawtooth', gain: 0.2, filterFreq: 850, filterQ: 2.2, wet: 0.05 });
          add(t0 + (b + 0.5) * BEAT_SEC, playTone, { dur: 0.18, freq: midiToFreq(m + 12), type: 'triangle', gain: 0.11, wet: 0.05 });
        }
        for (let b = 0; b < 12; b++) {
          if (b % 2 === 0) add(t0 + b * BEAT_SEC, playKick, { gain: 0.36 });
          if (b % 2 === 1 || b === 6) add(t0 + (b + (b === 6 ? 0.5 : 0)) * BEAT_SEC, playSnare, { gain: 0.22 });
          add(t0 + (b + 0.5) * BEAT_SEC, playHat, { gain: 0.08 });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.8, freq: midiToFreq(m), type: 'sawtooth', gain: 0.14, filterFreq: 2100, filterQ: 2.4, pan: 0.15, wet: 0.18 });
        }
        // Giant crimson stamp SLAM at localT=3.08s!
        add(t0 + 3.08, playKick, { gain: 0.62, pitch: 180, endPitch: 36, dur: 0.34 });
        add(t0 + 3.08, playSnare, { gain: 0.32, bright: 1500 });
        break;
      }

      // 4.2 星际列车风: Space Opera wide strings, soft choir pad, glockenspiel & train chug!
      case 1: {
        for (const [b, notes] of CHORDS) {
          for (const m of notes) {
            add(t0 + b * BEAT_SEC, playTone, { dur: 1.05, freq: midiToFreq(m), type: 'sawtooth', gain: 0.065, attack: 0.12, decay: 0.35, filterFreq: 1350, detune: -6, pan: -0.25, wet: 0.45 });
            add(t0 + b * BEAT_SEC, playTone, { dur: 1.05, freq: midiToFreq(m), type: 'triangle', gain: 0.06, attack: 0.16, decay: 0.35, detune: 7, pan: 0.25, wet: 0.45 });
          }
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 1.1, freq: midiToFreq(m + 12), type: 'sine', gain: 0.13, attack: 0.004, decay: 0.3, pan: 0.2, wet: 0.42 });
        }
        // Train track rhythmic chug-chug percussion
        for (let i = 0; i < 24; i++) {
          add(t0 + i * 0.25, playNoise, { dur: 0.06, gain: i % 4 === 0 ? 0.12 : 0.055, filterFreq: i % 4 === 0 ? 1200 : 3200, filterType: 'bandpass', pan: -0.3 });
        }
        // Metallic ticket punch star hole click!
        add(t0 + 2.9, playBikeBell, { baseFreq: 2640, gain: 0.16, dur: 0.35 });
        break;
      }

      // 4.3 奇幻冒险金饰风: Orchestral Adventure strings, flute lead, French horn counter & glider wind!
      case 2: {
        for (const [b, notes] of CHORDS) {
          for (const m of notes) {
            add(t0 + b * BEAT_SEC, playTone, { dur: 0.98, freq: midiToFreq(m - 12), type: 'sawtooth', gain: 0.065, attack: 0.08, decay: 0.25, filterFreq: 1600, wet: 0.32 });
          }
        }
        // French horn warm counter-melody
        for (const [b, m] of BASS_LINE) {
          add(t0 + b * BEAT_SEC, playTone, { dur: 0.42, freq: midiToFreq(m + 12), type: 'triangle', gain: 0.12, attack: 0.03, filterFreq: 1100, pan: -0.25, wet: 0.25 });
        }
        // Bright flute lead
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.95, freq: midiToFreq(m), type: 'sine', gain: 0.18, attack: 0.025, decay: 0.12, pan: 0.2, wet: 0.3 });
        }
        add(t0 + 3.1, playBikeBell, { baseFreq: 1480, gain: 0.14, dur: 0.45 }); // wax seal & knight kneel
        add(t0 + 4.0, playNoise, { dur: 1.5, gain: 0.11, filterFreq: 900, filterType: 'bandpass', attack: 0.3, wet: 0.35 }); // soaring glider wind!
        break;
      }

      // 4.4 清爽蓝白校园风: Bright Pop-Electronic piano + synth plucks + school chime + camera clicks!
      case 3: {
        for (let b = 0; b < 12; b++) {
          add(t0 + b * BEAT_SEC, playKick, { gain: 0.3 });
          if (b % 2 === 1) add(t0 + b * BEAT_SEC, playSnare, { gain: 0.15, bright: 3200 });
          add(t0 + (b + 0.5) * BEAT_SEC, playHat, { gain: 0.07 });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playPiano, { dur: d * BEAT_SEC, midi: m, gain: 0.17, pan: -0.15 });
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.6, freq: midiToFreq(m + 12), type: 'square', gain: 0.055, filterFreq: 2600, pan: 0.22, wet: 0.22 });
        }
        // School bell chime + phone camera shutter snaps!
        add(t0 + 2.0, playBikeBell, { baseFreq: 1320, gain: 0.14, dur: 0.6 });
        add(t0 + 2.35, playBikeBell, { baseFreq: 1046, gain: 0.14, dur: 0.6 });
        add(t0 + 3.65, playHat, { gain: 0.16, dur: 0.04 });
        add(t0 + 3.85, playHat, { gain: 0.16, dur: 0.04 });
        break;
      }

      // 4.5 Galgame 美术风: Gentle slice-of-life piano & strings + dialogue ticks + choice chime + pout boing!
      case 4: {
        for (const [b, notes] of CHORDS) {
          for (const m of notes) {
            add(t0 + b * BEAT_SEC, playTone, { dur: 1.0, freq: midiToFreq(m), type: 'triangle', gain: 0.06, attack: 0.1, decay: 0.3, pan: -0.2, wet: 0.38 });
          }
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playPiano, { dur: d * BEAT_SEC * 1.15, midi: m, gain: 0.18, felt: true, wet: 0.32 });
        }
        // Soft typewriter dialogue blips (1.6..2.6s)
        for (let i = 0; i < 8; i++) {
          add(t0 + 1.65 + i * 0.13, playTone, { dur: 0.04, freq: 980 + (i % 3) * 110, type: 'sine', gain: 0.07 });
        }
        add(t0 + 3.55, playBikeBell, { baseFreq: 1760, gain: 0.14, dur: 0.3 }); // auto-cursor selects 「不是，借过」
        add(t0 + 3.85, playTone, { dur: 0.22, freq: 380, endFreq: 620, type: 'sine', gain: 0.14 }); // heroine cheek-puff boing!
        break;
      }

      // 4.6 萌系 Q 版: Toy piano, strummed ukulele, cheerful whistle + cartoon chomp!
      case 5: {
        for (const [b, notes] of CHORDS) {
          notes.forEach((m, idx) => {
            add(t0 + b * BEAT_SEC + idx * 0.03, playPluck, { dur: 0.35, midi: m + 12, gain: 0.11, style: 'harp', pan: -0.25 });
            add(t0 + (b + 1) * BEAT_SEC + idx * 0.03, playPluck, { dur: 0.25, midi: m + 12, gain: 0.08, style: 'harp', pan: -0.25 });
          });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          // Toy piano bell-like sine + cute whistle
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.75, freq: midiToFreq(m + 12), type: 'sine', gain: 0.14, attack: 0.002, pan: 0.2, wet: 0.2 });
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.9, freq: midiToFreq(m + 12), type: 'triangle', gain: 0.07, attack: 0.04, filterFreq: 2400, pan: -0.1, wet: 0.25 });
        }
        add(t0 + 2.3, playWoodblock, { freq: 520, gain: 0.28 }); // 啊呜 chomp!
        add(t0 + 2.42, playWoodblock, { freq: 720, gain: 0.24 });
        break;
      }

      // 4.7 偶像音游风: 4-on-floor EDM kick, bright supersaw synth, PERFECT chimes & final MISS!
      case 6: {
        for (let b = 0; b < 12; b++) {
          add(t0 + b * BEAT_SEC, playKick, { gain: 0.4 });
          add(t0 + (b + 0.5) * BEAT_SEC, playHat, { gain: 0.09 });
          if (b % 2 === 1) add(t0 + b * BEAT_SEC, playSnare, { gain: 0.2, bright: 3500 });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          if (b >= 11) continue; // last note misses!
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.85, freq: midiToFreq(m), type: 'sawtooth', gain: 0.11, detune: -8, filterFreq: 3800, pan: -0.2, wet: 0.25 });
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.85, freq: midiToFreq(m), type: 'sawtooth', gain: 0.11, detune: 8, filterFreq: 3800, pan: 0.2, wet: 0.25 });
        }
        // PERFECT judgment bell pings on beat
        for (let b = 1; b <= 9; b += 2) {
          add(t0 + b * BEAT_SEC, playBikeBell, { baseFreq: 2093, gain: 0.09, dur: 0.22 });
        }
        // Comedic MISS downward blip on final note!
        add(t0 + 11 * BEAT_SEC, playTone, { dur: 0.35, freq: 340, endFreq: 130, type: 'sawtooth', gain: 0.16, filterFreq: 1200 });
        break;
      }

      // 4.8 1930 年代黑白橡皮管卡通: Ragtime stride piano, clarinet, muted trumpet, woodblock & spring boing!
      case 7: {
        // Classic Ragtime boom-chick stride left hand
        for (let b = 0; b < 12; b++) {
          const root = BASS_LINE[b][1];
          add(t0 + b * BEAT_SEC, playPiano, { dur: 0.22, midi: root, gain: 0.18, wet: 0.1 });
          add(t0 + (b + 0.5) * BEAT_SEC, playPiano, { dur: 0.18, midi: root + 12, gain: 0.14, wet: 0.1 });
          add(t0 + (b + 0.5) * BEAT_SEC, playPiano, { dur: 0.18, midi: root + 16, gain: 0.13, wet: 0.1 });
          add(t0 + b * BEAT_SEC, playWoodblock, { freq: b % 2 === 0 ? 820 : 1040, gain: 0.15 });
        }
        // Clarinet & muted trumpet lead
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.85, freq: midiToFreq(m), type: 'square', gain: 0.08, filterFreq: 1700, pan: 0.18, wet: 0.12 });
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.7, freq: midiToFreq(m), type: 'sawtooth', gain: 0.07, filterFreq: 1400, filterQ: 4.5, pan: -0.2, wet: 0.12 });
        }
        // Catapult spring BOING when postman cat launches at localT = 2.3s!
        add(t0 + 2.3, playTone, { dur: 0.45, freq: 180, endFreq: 760, type: 'triangle', gain: 0.24 });
        break;
      }

      // 4.9 现代数码动画 (CLIMAX): Heartfelt piano, sweeping lush strings, post-rock guitar, crossing bell & train whoosh!
      case 8: {
        for (const [b, notes] of CHORDS) {
          for (const m of notes) {
            add(t0 + b * BEAT_SEC, playTone, { dur: 1.15, freq: midiToFreq(m), type: 'sawtooth', gain: 0.085, attack: 0.12, decay: 0.35, filterFreq: 1900, detune: -5, pan: -0.3, wet: 0.45 });
            add(t0 + b * BEAT_SEC, playTone, { dur: 1.15, freq: midiToFreq(m + 12), type: 'sawtooth', gain: 0.065, attack: 0.15, decay: 0.35, filterFreq: 2200, detune: 5, pan: 0.3, wet: 0.45 });
          }
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playPiano, { dur: d * BEAT_SEC * 1.25, midi: m, gain: 0.22, wet: 0.38 });
          // Post-rock shimmering octave guitar harmonic pluck!
          add(t0 + b * BEAT_SEC + 0.06, playPluck, { dur: d * BEAT_SEC * 1.2, midi: m + 12, gain: 0.11, style: 'harp', pan: 0.25 });
        }
        // Crossing bell ding-ding-ding + express train wind rush + soaring catch impact!
        for (let k = 0; k < 5; k++) {
          add(t0 + 0.5 + k * 0.42, playBikeBell, { baseFreq: 1568, gain: 0.13, dur: 0.35, pan: -0.45 });
        }
        add(t0 + 1.65, playNoise, { dur: 1.35, gain: 0.22, filterFreq: 700, filterType: 'bandpass', attack: 0.35, wet: 0.25 });
        add(t0 + 3.85, playKick, { gain: 0.48, pitch: 120, endPitch: 42, dur: 0.35 });
        break;
      }

      // 4.10 复古神秘学印刷风: Vinyl crackle bed, antique muffled piano & accordion waltz, printing press clack!
      case 9: {
        // Subtle vinyl crackle noise bed across 6 seconds
        for (let i = 0; i < 12; i++) {
          add(t0 + i * 0.5, playNoise, { dur: 0.48, gain: 0.032, filterFreq: 3800, filterType: 'bandpass', filterQ: 2.5 });
        }
        for (const [b, notes] of CHORDS) {
          for (const m of notes) {
            // Reedy accordion chord pulse
            add(t0 + (b + 0.5) * BEAT_SEC, playTone, { dur: 0.38, freq: midiToFreq(m), type: 'sawtooth', gain: 0.055, filterFreq: 1250, pan: -0.2, wet: 0.25 });
          }
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playPiano, { dur: d * BEAT_SEC, midi: m, gain: 0.16, felt: true, wet: 0.28 });
        }
        add(t0 + 3.05, playWoodblock, { freq: 620, gain: 0.22 }); // astrolabe press stamp!
        break;
      }

      // 4.11 工业机能风: Metallic anvil clangs, hydraulic steam hiss, gritty industrial bass & security beeps!
      case 10: {
        for (let b = 0; b < 12; b++) {
          add(t0 + b * BEAT_SEC, playKick, { gain: 0.45, pitch: 155, endPitch: 38 });
          if (b % 2 === 1) {
            // Metallic pipe clang!
            add(t0 + b * BEAT_SEC, playTone, { dur: 0.18, freq: 512, type: 'square', gain: 0.1, filterFreq: 2100, wet: 0.25 });
            add(t0 + b * BEAT_SEC, playTone, { dur: 0.18, freq: 743, type: 'triangle', gain: 0.09, wet: 0.25 });
          }
          add(t0 + (b + 0.5) * BEAT_SEC, playNoise, { dur: 0.08, gain: 0.08, filterFreq: 1800, filterType: 'bandpass' }); // hydraulic hiss
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.7, freq: midiToFreq(m - 12), type: 'sawtooth', gain: 0.14, filterFreq: 1100, filterQ: 4.0, wet: 0.15 });
        }
        add(t0 + 2.1, playTone, { dur: 0.14, freq: 920, type: 'square', gain: 0.1 }); // red scanner beep
        add(t0 + 2.6, playTone, { dur: 0.14, freq: 920, type: 'square', gain: 0.1 });
        add(t0 + 3.35, playBikeBell, { baseFreq: 1760, gain: 0.16, dur: 0.4 }); // green cleared!
        break;
      }

      // 4.12 蓝图工程绘图: Xylophone & celesta melody + typewriter mechanical tick rhythm!
      case 11: {
        for (let i = 0; i < 24; i++) {
          add(t0 + i * 0.25, playWoodblock, { freq: i % 4 === 0 ? 1480 : 1960, gain: i % 2 === 0 ? 0.11 : 0.06 });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.7, freq: midiToFreq(m + 12), type: 'sine', gain: 0.16, attack: 0.002, pan: -0.15, wet: 0.28 });
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.45, freq: midiToFreq(m), type: 'triangle', gain: 0.12, attack: 0.002, pan: 0.15, wet: 0.2 });
        }
        add(t0 + 3.65, playBikeBell, { baseFreq: 2349, gain: 0.12, dur: 0.35 }); // BOM '?' reveal chime
        break;
      }

      // 4.13 水墨国风: Guqin harmonic plucks + expressive Dizi flute + spacious negative space!
      case 12: {
        const sparseNotes = MAIN_MELODY.filter((_, idx) => idx % 2 === 0 || idx === MAIN_MELODY.length - 1);
        for (const [b, d, m] of sparseNotes) {
          const pm = snapToPentatonic(m);
          add(t0 + b * BEAT_SEC, playPluck, { dur: d * BEAT_SEC * 1.6, midi: pm - 12, endMidi: pm - 10, gain: 0.22, style: 'guqin', pan: -0.2 });
          add(t0 + b * BEAT_SEC + 0.08, playTone, { dur: d * BEAT_SEC * 1.5, freq: midiToFreq(pm + 12), type: 'sine', gain: 0.1, attack: 0.06, decay: 0.4, pan: 0.25, wet: 0.45 });
        }
        add(t0 + 3.15, playKick, { gain: 0.28, pitch: 95, endPitch: 45, dur: 0.25 }); // vermilion seal stamp thud!
        break;
      }

      // 4.14 浮世绘: Sharp Shamisen plucks, breathy Shakuhachi flute & Taiko drum!
      case 13: {
        for (let b = 0; b < 12; b++) {
          if (b % 2 === 0 || b === 7 || b === 11) {
            add(t0 + b * BEAT_SEC, playKick, { gain: 0.38, pitch: 118, endPitch: 52, dur: 0.26 }); // Taiko hit
          }
          add(t0 + (b + 0.5) * BEAT_SEC, playWoodblock, { freq: 1180, gain: 0.11 });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          const pm = snapToPentatonic(m);
          add(t0 + b * BEAT_SEC, playPluck, { dur: d * BEAT_SEC, midi: pm, gain: 0.2, style: 'shamisen', pan: -0.15 });
          if (b % 2 === 0) {
            add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 1.4, freq: midiToFreq(pm + 12), type: 'triangle', gain: 0.08, attack: 0.05, filterFreq: 1900, pan: 0.25, wet: 0.35 });
          }
        }
        break;
      }

      // 4.15 剪纸艺术: Marimba, rippling harp arpeggios & sparkling wind chimes!
      case 14: {
        for (const [b, notes] of CHORDS) {
          notes.forEach((m, idx) => {
            add(t0 + b * BEAT_SEC + idx * 0.08, playPluck, { dur: 0.7, midi: m + 12, gain: 0.13, style: 'harp', pan: -0.25 + idx * 0.25 });
          });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.65, freq: midiToFreq(m), type: 'sine', gain: 0.2, attack: 0.003, pan: 0.15, wet: 0.25 });
        }
        // Gust of wind + chimes when paper pelican flips!
        add(t0 + 2.6, playNoise, { dur: 0.6, gain: 0.11, filterFreq: 2200, filterType: 'bandpass', attack: 0.15, wet: 0.35 });
        add(t0 + 2.75, playBikeBell, { baseFreq: 2640, gain: 0.09, dur: 0.5, pan: 0.4 });
        add(t0 + 2.9, playBikeBell, { baseFreq: 3135, gain: 0.08, dur: 0.5, pan: -0.4 });
        break;
      }

      // 4.16 印象派: Debussy-like piano arpeggios, harp glissandos & warm string bed!
      case 15: {
        for (const [b, notes] of CHORDS) {
          for (const m of notes) {
            add(t0 + b * BEAT_SEC, playTone, { dur: 1.1, freq: midiToFreq(m), type: 'triangle', gain: 0.065, attack: 0.12, decay: 0.35, wet: 0.45 });
          }
          // Cascading harp arpeggio
          [0, 1, 2, 3].forEach((k) => {
            const note = notes[k % notes.length] + (k === 3 ? 12 : 0);
            add(t0 + b * BEAT_SEC + k * 0.11, playPluck, { dur: 0.8, midi: note + 12, gain: 0.1, style: 'harp', pan: -0.3 + k * 0.2 });
          });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playPiano, { dur: d * BEAT_SEC * 1.4, midi: m, gain: 0.16, felt: true, wet: 0.42 });
        }
        break;
      }

      // 4.17 波普艺术: Surf-rock guitar twang, electric organ, rhythmic handclaps & loud 「叮!」 bike bell!
      case 16: {
        for (let b = 0; b < 12; b++) {
          add(t0 + b * BEAT_SEC, playKick, { gain: 0.34 });
          if (b % 2 === 1) {
            add(t0 + b * BEAT_SEC, playSnare, { gain: 0.19, bright: 2800 }); // handclap snap!
          }
        }
        for (const [b, notes] of CHORDS) {
          for (const m of notes) {
            add(t0 + b * BEAT_SEC, playTone, { dur: 0.85, freq: midiToFreq(m), type: 'square', gain: 0.04, filterFreq: 1900, pan: -0.25, wet: 0.2 });
          }
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playPluck, { dur: d * BEAT_SEC, midi: m, gain: 0.18, style: 'shamisen', pan: 0.2 });
        }
        add(t0 + 1.45, playBikeBell, { baseFreq: 2217, gain: 0.26, dur: 0.7 }); // Big 「叮!」 bell!
        break;
      }

      // 4.18 街头涂鸦: Hip-Hop boom-bap drums, deep sub-bass, vinyl scratch chirps & aerosol hiss!
      case 17: {
        for (let b = 0; b < 12; b++) {
          if (b % 2 === 0 || b === 5 || b === 10) add(t0 + b * BEAT_SEC, playKick, { gain: 0.48, pitch: 120, endPitch: 36 });
          if (b % 4 === 1 || b % 4 === 3) add(t0 + b * BEAT_SEC, playSnare, { gain: 0.26 });
          add(t0 + (b + 0.5) * BEAT_SEC, playHat, { gain: 0.08 });
        }
        for (const [b, m] of BASS_LINE) {
          add(t0 + b * BEAT_SEC, playTone, { dur: 0.42, freq: midiToFreq(m - 12), type: 'sine', gain: 0.28, wet: 0.05 });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.7, freq: midiToFreq(m), type: 'sawtooth', gain: 0.12, filterFreq: 1800, wet: 0.18 });
        }
        // Scratch chirps + aerosol spray can hiss!
        add(t0 + 2.25, playTone, { dur: 0.1, freq: 520, endFreq: 1180, type: 'sawtooth', gain: 0.14 });
        add(t0 + 2.38, playTone, { dur: 0.1, freq: 1180, endFreq: 420, type: 'sawtooth', gain: 0.14 });
        add(t0 + 3.35, playNoise, { dur: 0.5, gain: 0.13, filterFreq: 5200, filterType: 'highpass' });
        break;
      }

      // 4.19 像素艺术: Authentic 2-Square + 1-Triangle + Noise chiptune + classic 1UP arpeggio!
      case 18: {
        for (let b = 0; b < 12; b++) {
          add(t0 + b * BEAT_SEC, playNoise, { dur: 0.045, gain: b % 2 === 0 ? 0.1 : 0.06, filterFreq: b % 2 === 0 ? 900 : 5000, filterType: 'bandpass' });
        }
        for (const [b, m] of BASS_LINE) {
          add(t0 + b * BEAT_SEC, playTone, { dur: 0.4, freq: midiToFreq(m), type: 'triangle', gain: 0.22, attack: 0.002, wet: 0 });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.8, freq: midiToFreq(m), type: 'square', gain: 0.095, attack: 0.002, wet: 0 });
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC * 0.45, freq: midiToFreq(m - 5), type: 'square', gain: 0.055, attack: 0.002, pan: -0.25, wet: 0 });
        }
        // Classic 1UP 6-note rising chiptune arpeggio at localT = 3.2s!
        const oneUpNotes = [64, 67, 76, 72, 74, 79];
        oneUpNotes.forEach((m, idx) => {
          add(t0 + 3.2 + idx * 0.075, playTone, { dur: 0.09, freq: midiToFreq(m + 12), type: 'square', gain: 0.14, attack: 0.002, wet: 0 });
        });
        break;
      }

      // 4.20 赛博朋克: Dark pumping synthwave bass, gated electronic snare & rain texture!
      case 19: {
        // Persistent rain bed
        for (let i = 0; i < 6; i++) {
          add(t0 + i * 1.0, playNoise, { dur: 0.98, gain: 0.05, filterFreq: 3200, filterType: 'bandpass', filterQ: 0.9 });
        }
        for (let b = 0; b < 12; b++) {
          add(t0 + b * BEAT_SEC, playKick, { gain: 0.42 });
          if (b % 2 === 1) add(t0 + b * BEAT_SEC, playSnare, { gain: 0.24, bright: 1900 });
          // 8th-note driving synthwave octave bass
          const root = BASS_LINE[b][1] - 12;
          add(t0 + b * BEAT_SEC, playTone, { dur: 0.22, freq: midiToFreq(root), type: 'sawtooth', gain: 0.16, filterFreq: 780, wet: 0.08 });
          add(t0 + (b + 0.5) * BEAT_SEC, playTone, { dur: 0.22, freq: midiToFreq(root + 12), type: 'sawtooth', gain: 0.14, filterFreq: 950, wet: 0.08 });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          add(t0 + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC, freq: midiToFreq(m), type: 'sawtooth', gain: 0.11, filterFreq: 2100, wet: 0.35 });
        }
        add(t0 + 2.1, playTone, { dur: 0.18, freq: 620, endFreq: 480, type: 'square', gain: 0.1 }); // red scan warning
        add(t0 + 3.3, playBikeBell, { baseFreq: 1860, gain: 0.15, dur: 0.4 }); // green granted chime!
        break;
      }

      // 4.21 蒸汽波: 80s Mall Jazz slowed down like cassette tape (pitch & speed glide, lowpass warmth,
      // tape hiss, long reverb, 3x half-beat stutter loop on highlight, speed-back-up on exit downbeat!)
      case 20: {
        // Warm tape hiss across entire scene
        for (let i = 0; i < 6; i++) {
          add(t0 + i * 1.0, playNoise, { dur: 0.98, gain: 0.032, filterFreq: 1900, filterType: 'bandpass', filterQ: 1.2 });
        }
        // Pitch slowdown curve: 1.0 at t=0 -> drops to 0.74 by t=0.9 -> stays 0.74 -> rises back to 1.0 at t=5.2..6.0!
        const pitchFactorAt = (lt) => {
          if (lt < 0.9) return 1.0 - 0.26 * (lt / 0.9);
          if (lt > 5.1) return 0.74 + 0.26 * ((lt - 5.1) / 0.9);
          return 0.74;
        };

        // Render normal mall-jazz phrases except during skip zone (2.7..4.2s) where 0.48s snippet loops 3x!
        for (const [b, d, m] of MAIN_MELODY) {
          const lt = b * BEAT_SEC;
          if (lt >= 2.7 && lt < 4.2) continue;
          const pf = pitchFactorAt(lt);
          const wobble = Math.sin(lt * 4.5) * 14;
          const f = midiToFreq(m) * pf;
          add(t0 + lt, playTone, { dur: d * BEAT_SEC * 1.25, freq: f, type: 'triangle', gain: 0.16, attack: 0.05, filterFreq: 1350, detune: wobble, wet: 0.55 });
        }
        for (const [b, notes] of CHORDS) {
          const lt = b * BEAT_SEC;
          if (lt >= 2.7 && lt < 4.2) continue;
          const pf = pitchFactorAt(lt);
          for (const m of notes) {
            add(t0 + lt, playTone, { dur: 0.95, freq: midiToFreq(m) * pf, type: 'sine', gain: 0.085, attack: 0.04, filterFreq: 1100, wet: 0.55 });
          }
        }
        // Skip/Stutter 3x half-beat cassette loop during highlight (2.7, 3.18, 3.66)!
        for (let rep = 0; rep < 3; rep++) {
          const rt = t0 + 2.7 + rep * 0.48;
          add(rt, playTone, { dur: 0.2, freq: midiToFreq(76) * 0.74, type: 'triangle', gain: 0.18, filterFreq: 1350, wet: 0.5 });
          add(rt + 0.24, playTone, { dur: 0.2, freq: midiToFreq(74) * 0.74, type: 'triangle', gain: 0.16, filterFreq: 1350, wet: 0.5 });
          add(rt, playTone, { dur: 0.4, freq: midiToFreq(45) * 0.74, type: 'sine', gain: 0.2, wet: 0.4 });
        }
        break;
      }

      // 4.22 故障艺术: Sliced electronic stutters, bitcrushed shards, pause at error modal, reassembled chord!
      case 21:
      default: {
        for (let b = 0; b < 12; b++) {
          if (b >= 4 && b < 6) continue; // frozen on error modal!
          add(t0 + b * BEAT_SEC, playKick, { gain: 0.36 });
          add(t0 + (b + 0.25) * BEAT_SEC, playNoise, { dur: 0.035, gain: 0.08, filterFreq: 4200, filterType: 'highpass' });
        }
        for (const [b, d, m] of MAIN_MELODY) {
          const lt = b * BEAT_SEC;
          if (lt >= 2.1 && lt < 3.1) continue; // frozen error box!
          // Sliced micro-stutter bursts before recovery; clean shimmering chord after 3.3s!
          if (lt < 3.3) {
            add(t0 + lt, playTone, { dur: 0.09, freq: midiToFreq(m), type: 'square', gain: 0.1, filterFreq: 2400, pan: -0.4, wet: 0.2 });
            add(t0 + lt + 0.12, playTone, { dur: 0.08, freq: midiToFreq(m + 1), type: 'square', gain: 0.07, filterFreq: 2600, pan: 0.4, wet: 0.2 });
          } else {
            add(t0 + lt, playTone, { dur: d * BEAT_SEC, freq: midiToFreq(m), type: 'sawtooth', gain: 0.12, filterFreq: 3000, wet: 0.28 });
          }
        }
        add(t0 + 2.1, playTone, { dur: 0.28, freq: 240, endFreq: 180, type: 'sawtooth', gain: 0.18 }); // error buzz
        add(t0 + 3.15, playBikeBell, { baseFreq: 2093, gain: 0.16, dur: 0.4 }); // burst out recovery!
        break;
      }
    }
  }

  // =========================================================================
  // 3. OUTRO (137.0 .. 149.0s, 6 bars = 24 beats):
  //    All worlds' instruments unite over the Main Theme (0..11.0s),
  //    resolving cleanly into ALL 23 BICYCLE BELLS RINGING TOGETHER at beat 22 (11.0s)!
  // =========================================================================
  for (let rep = 0; rep < 2; rep++) {
    const segStart = OUTRO_START + rep * 6.0;
    const isFinalBar = rep === 1;

    for (const [b, d, m] of MAIN_MELODY) {
      if (isFinalBar && b >= 10) continue; // resolve cleanly BEFORE beat 22 (localT=11.0)!
      add(segStart + b * BEAT_SEC, playPiano, { dur: d * BEAT_SEC * 1.15, midi: m, gain: 0.2, wet: 0.35 });
      add(segStart + b * BEAT_SEC, playTone, { dur: d * BEAT_SEC, freq: midiToFreq(m + 12), type: 'sine', gain: 0.09, pan: -0.25, wet: 0.3 });
      add(segStart + b * BEAT_SEC, playPluck, { dur: d * BEAT_SEC, midi: m, gain: 0.1, style: 'harp', pan: 0.3 });
    }
    for (const [b, notes] of CHORDS) {
      if (isFinalBar && b >= 10) continue;
      for (const m of notes) {
        add(segStart + b * BEAT_SEC, playTone, { dur: 0.98, freq: midiToFreq(m), type: 'sawtooth', gain: 0.065, attack: 0.06, filterFreq: 1850, wet: 0.38 });
      }
    }
    for (let b = 0; b < 12; b++) {
      if (isFinalBar && b >= 10) continue;
      add(segStart + b * BEAT_SEC, playKick, { gain: 0.32 });
      if (b % 2 === 1) add(segStart + b * BEAT_SEC, playSnare, { gain: 0.14 });
    }
  }

  // Grand cadence resolution at localT = 10.0s (beat 20) fading before the Bell Choir!
  for (const m of [50, 62, 66, 69, 74]) {
    add(OUTRO_START + 10.0, playTone, { dur: 0.95, freq: midiToFreq(m), type: 'triangle', gain: 0.11, attack: 0.03, decay: 0.45, wet: 0.4 });
  }

  // FINAL BEAT (localT = 11.0s = global 148.0s): ALL 23 BICYCLE BELLS RING IN UNISON CHORD!
  const bellPitches = [1174, 1480, 1760, 1975, 2217, 2349, 2637, 2960];
  for (let i = 0; i < 23; i++) {
    const pan = -0.85 + (i / 22) * 1.7;
    const pitch = bellPitches[i % bellPitches.length] * (1 + ((i % 3) - 1) * 0.008);
    const delay = (i % 5) * 0.015;
    add(OUTRO_START + 11.0 + delay, playBikeBell, {
      baseFreq: pitch,
      gain: 0.068,
      pan,
      dur: 0.92,
    });
  }

  events.sort((a, b) => a.time - b.time);
  return events;
}
