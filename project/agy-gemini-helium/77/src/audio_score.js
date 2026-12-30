// Procedural 120 BPM Soundtrack Engine for Web Audio API + OfflineAudioContext WAV Export.
// Zero external audio assets or samples.
// One cohesive original main theme motif adapted across all 22 distinct art styles,
// plus continuous bicycle chain ticks, bell percussion, climax accents, Vaporwave
// tape slowdown/stutter, and unison 22-bell finale chime.

import { BPM, BEAT, INTRO_DUR, WORLD_DUR, OUTRO_START, TOTAL_DUR, WORLDS, WORLD_COUNT } from './constants.js';

// Original upbeat pelican mail theme motif (MIDI note numbers, 12 beats = 3 bars):
// Memorable rising fifth + playful turn: E5 G5 A5 G5 | E5 D5 C5 D5 | E5 G5 C6 B5
const MOTIF_12 = [76, 79, 81, 79, 76, 74, 72, 74, 76, 79, 84, 83];
const BASS_12  = [48, 48, 55, 55, 45, 45, 53, 53, 48, 52, 55, 48];

const m2f = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

// Per-world musical profile matching Section 4 verbatim!
const WORLD_MUSIC = [
  { keyShift: 0, mode: 'rock',      lead: 'sawtooth', bass: 'sawtooth', bpmFeel: 'swing',  cutoff: 2100 }, // 01 collage: jazz rock brass
  { keyShift: 2, mode: 'space',     lead: 'triangle', bass: 'sine',     bpmFeel: 'pad',    cutoff: 1800 }, // 02 starrail: space opera
  { keyShift: 5, mode: 'major',     lead: 'triangle', bass: 'sawtooth', bpmFeel: 'march',  cutoff: 2600 }, // 03 fantasy: orchestral horn/flute
  { keyShift: 7, mode: 'pop',       lead: 'square',   bass: 'triangle', bpmFeel: 'pop',    cutoff: 3200 }, // 04 campus: bright pop electro
  { keyShift: 3, mode: 'sweet',     lead: 'sine',     bass: 'sine',     bpmFeel: 'soft',   cutoff: 2200 }, // 05 galgame: piano + strings
  { keyShift: 9, mode: 'toy',       lead: 'triangle', bass: 'sine',     bpmFeel: 'bounce', cutoff: 3400 }, // 06 chibi: toy piano & ukulele
  { keyShift: 4, mode: 'idol',      lead: 'sawtooth', bass: 'square',   bpmFeel: 'dance',  cutoff: 3600 }, // 07 idol: four-on-floor pop
  { keyShift: 0, mode: 'ragtime',   lead: 'square',   bass: 'triangle', bpmFeel: 'bounce', cutoff: 2000 }, // 08 rubberhose: ragtime stride
  { keyShift: 2, mode: 'climax',    lead: 'triangle', bass: 'sine',     bpmFeel: 'epic',   cutoff: 2900 }, // 09 anime: emotional post-rock peak
  { keyShift: -3,mode: 'waltz',     lead: 'sawtooth', bass: 'triangle', bpmFeel: 'vintage',cutoff: 1350 }, // 10 occult: gramophone accordion
  { keyShift: -5,mode: 'industrial',lead: 'square',   bass: 'sawtooth', bpmFeel: 'metal',  cutoff: 1500 }, // 11 industrial: metal/hydraulic
  { keyShift: 5, mode: 'celesta',   lead: 'sine',     bass: 'triangle', bpmFeel: 'tick',   cutoff: 3500 }, // 12 blueprint: xylophone + typewriter
  { keyShift: 0, mode: 'penta',     lead: 'sine',     bass: 'sine',     bpmFeel: 'sparse', cutoff: 1700 }, // 13 ink: guqin & bamboo flute
  { keyShift: -2,mode: 'inSen',     lead: 'sawtooth', bass: 'triangle', bpmFeel: 'taiko',  cutoff: 1650 }, // 14 ukiyoe: shamisen + shakuhachi
  { keyShift: 7, mode: 'harp',      lead: 'triangle', bass: 'sine',     bpmFeel: 'chime',  cutoff: 3100 }, // 15 papercut: marimba + harp
  { keyShift: 4, mode: 'whole',     lead: 'sine',     bass: 'sine',     bpmFeel: 'flow',   cutoff: 2400 }, // 16 impression: Debussy arpeggio
  { keyShift: 2, mode: 'surf',      lead: 'sawtooth', bass: 'square',   bpmFeel: 'clap',   cutoff: 2800 }, // 17 popart: surf guitar + organ
  { keyShift: -4,mode: 'hiphop',    lead: 'square',   bass: 'sine',     bpmFeel: 'boom',   cutoff: 1800 }, // 18 graffiti: boom-bap + scratch
  { keyShift: 0, mode: 'chip',      lead: 'square',   bass: 'triangle', bpmFeel: 'chip',   cutoff: 4800 }, // 19 pixel: pure chiptune!
  { keyShift: -5,mode: 'cyber',     lead: 'sawtooth', bass: 'sawtooth', bpmFeel: 'dark',   cutoff: 1450 }, // 20 cyberpunk: dark bass + rain
  { keyShift: -6,mode: 'vapor',     lead: 'triangle', bass: 'sine',     bpmFeel: 'vapor',  cutoff: 920  }, // 21 vaporwave: slowed mall-jazz tape
  { keyShift: -2,mode: 'glitch',    lead: 'square',   bass: 'sawtooth', bpmFeel: 'glitch', cutoff: 2600 }, // 22 glitch: sliced electronics
];

function createNoiseBuffer(ctx) {
  const len = Math.floor(ctx.sampleRate * 0.6);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 1337;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 2147483648) - 1;
  }
  return buf;
}

function playTone(ctx, dest, when, freq, dur, type = 'triangle', peak = 0.14, cutoff = 2800, bendTo = null) {
  if (dur <= 0.01) return;
  const osc = ctx.createOscillator();
  const filt = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(40, freq), when);
  if (bendTo !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, bendTo), when + dur);
  }
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(cutoff, when);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.linearRampToValueAtTime(peak, when + Math.min(0.02, dur * 0.2));
  gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  osc.connect(filt);
  filt.connect(gain);
  gain.connect(dest);
  osc.start(when);
  osc.stop(when + dur + 0.02);
}

function playBikeBell(ctx, dest, when, pitchScale = 1, gainPeak = 0.12) {
  playTone(ctx, dest, when, 1568 * pitchScale, 0.36, 'sine', gainPeak, 6000);
  playTone(ctx, dest, when, 3136 * pitchScale, 0.22, 'sine', gainPeak * 0.48, 8000);
  playTone(ctx, dest, when + 0.075, 1660 * pitchScale, 0.28, 'sine', gainPeak * 0.65, 6000);
}

function playNoiseHit(ctx, dest, noiseBuf, when, dur, peak, hpFreq = 2500) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filt = ctx.createBiquadFilter();
  filt.type = 'highpass';
  filt.frequency.setValueAtTime(hpFreq, when);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(peak, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + dur);
  src.connect(filt);
  filt.connect(gain);
  gain.connect(dest);
  src.start(when);
  src.stop(when + dur + 0.02);
}

function playKick(ctx, dest, when, peak = 0.22) {
  playTone(ctx, dest, when, 138, 0.17, 'sine', peak, 420, 42);
}

/**
 * Schedules every musical event strictly in [fromSec, toSec) onto `ctx`/`dest`
 * using `baseTime` corresponding to film time `fromSec`.
 */
export function scheduleScoreRange(ctx, dest, noiseBuf, baseTime, fromSec, toSec) {
  // Iterate over all half-beat subdivisions (0.25s = 8th notes @ 120 BPM)
  const STEP = 0.25;
  const startIdx = Math.max(0, Math.floor(fromSec / STEP));
  const endIdx = Math.min(Math.ceil(TOTAL_DUR / STEP), Math.ceil(toSec / STEP));

  for (let i = startIdx; i < endIdx; i++) {
    const tFilm = i * STEP;
    if (tFilm < fromSec - 0.001 || tFilm >= toSec) continue;
    const when = baseTime + (tFilm - fromSec);
    const beatNum = i * 0.5;
    const isBeat = i % 2 === 0;
    const isOff8th = !isBeat;

    // 1. INTRO (0.0 – 5.0s): Single delicate piano/sine voice playing theme opening!
    if (tFilm < INTRO_DUR) {
      if (isBeat && tFilm < 4.0) {
        const note = MOTIF_12[Math.floor(beatNum) % 8];
        playTone(ctx, dest, when, m2f(note), 0.44, 'triangle', 0.13, 2400);
      }
      if (Math.abs(tFilm - 4.0) < 0.01) {
        playBikeBell(ctx, dest, when, 1.0, 0.16);
        playTone(ctx, dest, when, m2f(60), 0.9, 'triangle', 0.14, 1800);
        playTone(ctx, dest, when, m2f(67), 0.9, 'triangle', 0.11, 1800);
      }
      continue;
    }

    // 2. OUTRO (137.0 – 149.0s): All worlds unite -> recipient reveal -> 22 bells chime!
    if (tFilm >= OUTRO_START) {
      const lt = tFilm - OUTRO_START;
      const localBeat = Math.floor(lt / BEAT);
      if (lt < 10.75) {
        if (isBeat) {
          const note = MOTIF_12[localBeat % MOTIF_12.length];
          const swell = lt < 5 ? 0.11 : 0.15;
          playTone(ctx, dest, when, m2f(note), 0.48, 'triangle', swell, 3000);
          playTone(ctx, dest, when, m2f(note - 12), 0.46, 'sawtooth', swell * 0.25, 1600);
          playTone(ctx, dest, when, m2f(BASS_12[localBeat % BASS_12.length]), 0.48, 'sine', 0.16, 650);
          if (localBeat % 2 === 0) playKick(ctx, dest, when, 0.18);
          playNoiseHit(ctx, dest, noiseBuf, when, 0.06, 0.035, 6500);
        }
        // Envelope stamp map sparkle gliss!
        if (lt >= 2.2 && lt <= 4.7 && isOff8th) {
          playTone(ctx, dest, when, m2f(72 + Math.floor((lt - 2.2) * 10)), 0.14, 'sine', 0.06, 5200);
        }
      }
      // Final Unison CHIME of ALL 22 bicycle bells at localT = 11.0s (film 148.0s)!
      if (Math.abs(lt - 11.0) < 0.01) {
        for (let b = 0; b < 8; b++) {
          playBikeBell(ctx, dest, when + b * 0.012, 0.85 + b * 0.08, 0.075);
        }
        [48, 60, 64, 67, 72].forEach((m) => playTone(ctx, dest, when, m2f(m), 0.95, 'triangle', 0.09, 2600));
      }
      continue;
    }

    // 3. THE 22 WORLDS (5.0 – 137.0s)
    const wIdx = Math.min(WORLD_COUNT - 1, Math.floor((tFilm - INTRO_DUR) / WORLD_DUR));
    const lt = tFilm - (INTRO_DUR + wIdx * WORLD_DUR);
    const localBeat = Math.floor(lt / BEAT);
    const prof = WORLD_MUSIC[wIdx] || WORLD_MUSIC[0];
    const midi = MOTIF_12[localBeat % 12] + prof.keyShift;
    const bassMidi = BASS_12[localBeat % 12] + prof.keyShift;

    // Subtle chain-tick pulse unifying the whole film on beats!
    if (isOff8th && wIdx !== 12 && wIdx !== 20) {
      playNoiseHit(ctx, dest, noiseBuf, when, 0.03, 0.022, 7200);
    }

    // Transition bell/accent right on every world's downbeat!
    if (i % 24 === 20) { // tFilm = 5, 11, 17, ...
      playBikeBell(ctx, dest, when, 1 + (wIdx % 5) * 0.04, 0.085);
      playKick(ctx, dest, when, 0.24);
    }

    // Mode-specific rhythmic treatment
    if (prof.mode === 'vapor') {
      // Slowed 80s mall jazz tape: detuned downward pitch drift + 3x stutter at lt 3.0–4.3s!
      const isStutter = lt >= 3.0 && lt < 4.3;
      const tapeRatio = lt < 1.0 ? 1 - lt * 0.24 : lt > 4.6 ? 0.76 + (lt - 4.6) * 0.17 : 0.76;
      const stutterShift = isStutter ? ((Math.floor(lt * 6) % 2) ? 0.985 : 1.015) : 1.0;
      if (isBeat || isStutter) {
        const vm = MOTIF_12[(isStutter ? 5 : localBeat) % 12] - 5;
        playTone(ctx, dest, when, m2f(vm) * tapeRatio * stutterShift, isStutter ? 0.16 : 0.56, 'triangle', 0.13, 880);
        playTone(ctx, dest, when, m2f(vm - 5) * tapeRatio, 0.55, 'sine', 0.08, 720);
        playTone(ctx, dest, when, m2f(BASS_12[localBeat % 12] - 5) * tapeRatio, 0.52, 'sine', 0.14, 420);
      }
      continue;
    }

    if (prof.mode === 'glitch') {
      // Bit-sliced micro loops resolving cleanly at lt >= 4.05s!
      if (lt < 4.05) {
        const sliceFreq = m2f(MOTIF_12[(i * 3) % 12] + ((i % 4 === 0) ? 7 : -3));
        playTone(ctx, dest, when, sliceFreq, 0.09, 'square', 0.09, 2800);
        if (i % 3 === 0) playNoiseHit(ctx, dest, noiseBuf, when, 0.05, 0.08, 1800);
      } else if (isBeat) {
        playTone(ctx, dest, when, m2f(MOTIF_12[localBeat % 12]), 0.45, 'triangle', 0.14, 3000);
        playKick(ctx, dest, when, 0.22);
      }
      continue;
    }

    if (prof.mode === 'penta') {
      // Sparse Chinese ink guqin + flute pentatonic spacing
      if (localBeat % 2 === 0 && isBeat) {
        const pent = [62, 64, 67, 69, 72, 74, 76, 79][Math.floor(localBeat / 2) % 8];
        playTone(ctx, dest, when, m2f(pent), 1.15, 'triangle', 0.12, 1600, m2f(pent + 0.15));
      }
      if (Math.abs(lt - 3.15) < 0.01) {
        playKick(ctx, dest, when, 0.16); // wooden seal thud
      }
      continue;
    }

    if (prof.mode === 'inSen') {
      // Shamisen pluck + restrained taiko
      if (isBeat) {
        const scale = [60, 61, 65, 67, 70, 72][localBeat % 6];
        playTone(ctx, dest, when, m2f(scale), 0.18, 'sawtooth', 0.11, 1850);
        if (localBeat % 4 === 0 || localBeat % 4 === 2) playKick(ctx, dest, when, 0.24);
      }
      continue;
    }

    // Standard rich beat-locked arrangements for all remaining styles
    if (isBeat) {
      playTone(ctx, dest, when, m2f(midi), prof.bpmFeel === 'bounce' ? 0.22 : 0.4, prof.lead, 0.105, prof.cutoff);
      playTone(ctx, dest, when, m2f(bassMidi), 0.44, prof.bass, 0.14, 780);
      if (prof.bpmFeel === 'dance' || prof.bpmFeel === 'pop' || prof.bpmFeel === 'boom' || prof.bpmFeel === 'dark' || prof.bpmFeel === 'metal') {
        playKick(ctx, dest, when, 0.21);
      } else if (localBeat % 2 === 0) {
        playKick(ctx, dest, when, 0.16);
      }
      if (localBeat % 2 === 1) {
        playNoiseHit(ctx, dest, noiseBuf, when, 0.09, prof.mode === 'industrial' ? 0.13 : 0.075, prof.mode === 'industrial' ? 1100 : 2800);
      }
    } else if (prof.bpmFeel === 'chip' || prof.bpmFeel === 'dance' || prof.bpmFeel === 'flow' || prof.bpmFeel === 'chime') {
      // Shimmering 8th-note arpeggio
      playTone(ctx, dest, when, m2f(midi + 7), 0.16, prof.lead === 'square' ? 'square' : 'sine', 0.055, prof.cutoff);
    }

    // Signature per-world SFX accents tied straight to climax actions!
    if (wIdx === 0 && Math.abs(lt - 3.25) < 0.01) playKick(ctx, dest, when, 0.34); // Collage giant stamp slam
    if (wIdx === 1 && Math.abs(lt - 3.0) < 0.01) playNoiseHit(ctx, dest, noiseBuf, when, 0.05, 0.12, 4200); // Star punch
    if (wIdx === 3 && Math.abs(lt - 3.75) < 0.01) playBikeBell(ctx, dest, when, 1.35, 0.11); // Campus phone notification
    if (wIdx === 6 && Math.abs(lt - 4.75) < 0.01) playTone(ctx, dest, when, 240, 0.28, 'sawtooth', 0.12, 900, 120); // Idol MISS
    if (wIdx === 7 && Math.abs(lt - 3.25) < 0.01) playTone(ctx, dest, when, 220, 0.3, 'sine', 0.14, 2400, 880); // Rubberhose boing!
    if (wIdx === 8 && Math.abs(lt - 1.75) < 0.01) playNoiseHit(ctx, dest, noiseBuf, when, 0.55, 0.14, 800); // Anime train whoosh
    if (wIdx === 16 && Math.abs(lt - 1.25) < 0.01) playBikeBell(ctx, dest, when, 1.5, 0.14); // Pop art DING!
    if (wIdx === 18 && Math.abs(lt - 3.75) < 0.01) {
      // Original 1UP pixel chime!
      [76, 79, 84, 88, 91].forEach((m, k) => playTone(ctx, dest, when + k * 0.055, m2f(m), 0.14, 'square', 0.11, 5200));
    }
    if (wIdx === 19 && isOff8th) {
      playNoiseHit(ctx, dest, noiseBuf, when, 0.16, 0.025, 3600); // Cyberpunk rain ambience
    }
  }
}

/**
 * Encodes an AudioBuffer into a 16-bit PCM stereo RIFF WAVE Blob.
 */
function encodeWavBlob(audioBuffer) {
  const numCh = audioBuffer.numberOfChannels;
  const sr = audioBuffer.sampleRate;
  const len = audioBuffer.length;
  const dataBytes = len * numCh * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  const chs = [];
  for (let c = 0; c < numCh; c++) chs.push(audioBuffer.getChannelData(c));
  let off = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, chs[c][i]));
      view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      off += 2;
    }
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/**
 * Offline renders the entire 149-second soundtrack as a stereo WAV Blob
 * sample-aligned to the 120 BPM video frame timeline!
 */
export async function renderFullWavBlob(sampleRate = 44100) {
  const frames = Math.ceil(TOTAL_DUR * sampleRate);
  const offline = new OfflineAudioContext(2, frames, sampleRate);
  const master = offline.createGain();
  master.gain.value = 0.68;
  master.connect(offline.destination);
  const noiseBuf = createNoiseBuffer(offline);
  scheduleScoreRange(offline, master, noiseBuf, 0, 0, TOTAL_DUR);
  const rendered = await offline.startRendering();
  return encodeWavBlob(rendered);
}

/**
 * Real-time lookahead audio scheduler supporting play/pause/seek/speed/mute cleanly.
 */
export class LiveAudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.muted = false;
    this.scheduledUpTo = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return false;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.62;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.62, this.ctx.currentTime, 0.02);
    }
  }

  resetCursor(filmTime) {
    this.scheduledUpTo = filmTime;
  }

  tick(filmTime, speed = 1) {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted) return;
    const lookahead = 0.45 * Math.max(1, speed);
    const target = Math.min(TOTAL_DUR, filmTime + lookahead);
    if (target > this.scheduledUpTo + 0.02) {
      const from = Math.max(filmTime, this.scheduledUpTo);
      const delaySec = Math.max(0, (from - filmTime) / speed);
      scheduleScoreRange(
        this.ctx,
        this.master,
        this.noiseBuf,
        this.ctx.currentTime + delaySec,
        from,
        target,
      );
      this.scheduledUpTo = target;
    }
  }
}
