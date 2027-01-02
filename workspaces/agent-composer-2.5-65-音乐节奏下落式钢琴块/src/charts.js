import { SONGS } from './constants.js';
import { laneToMidi } from './musicTheory.js';

/**
 * @typedef {{ id: string, timeMs: number, lane: number, type: 'tap'|'hold', holdEndMs?: number }} GameNote
 * @typedef {{ timeMs: number, kind: 'kick'|'snare'|'hat'|'bass'|'lead', midi?: number, durMs?: number, vel?: number }} AudioEvent
 */

function beatMs(bpm) {
  return 60000 / bpm;
}

function pushTap(notes, id, timeMs, lane) {
  notes.push({ id, timeMs, lane: lane % 4, type: 'tap' });
}

function pushHold(notes, id, timeMs, lane, holdEndMs) {
  notes.push({ id, timeMs, lane: lane % 4, type: 'hold', holdEndMs });
}

/** Ode joy / starlight — single lane clarity @ 110 BPM */
function chartStarlight(bpm, durationSec) {
  const b = beatMs(bpm);
  const notes = /** @type {GameNote[]} */ ([]);
  const audio = /** @type {AudioEvent[]} */ ([]);
  const base = 60; // C4 area
  const lanes = [0, 1, 2, 3];
  let nid = 0;
  let t = 2000;
  const end = durationSec * 1000;
  const melody = [0, 0, 2, 2, 3, 3, 2, 1, 0, 0, 1, 1, 2, 2, 1, 1];
  let mi = 0;
  while (t < end - 2000) {
    const lane = lanes[mi % 4];
    const deg = melody[mi % melody.length];
    pushTap(notes, `s${nid++}`, t, deg % 4);
    audio.push({ timeMs: t, kind: 'lead', midi: laneToMidi(base + 12, deg % 4), durMs: b * 0.45, vel: 0.55 });
    if (mi % 2 === 0) {
      audio.push({ timeMs: t, kind: 'bass', midi: base - 12 + (deg % 2) * 5, durMs: b * 0.35, vel: 0.5 });
    }
    t += b;
    mi++;
  }
  for (let k = 0; k * b < end; k++) {
    const bt = 2000 + k * b;
    audio.push({ timeMs: bt, kind: 'kick', vel: k % 4 === 0 ? 0.9 : 0.5 });
    if (k % 2 === 0) audio.push({ timeMs: bt, kind: 'hat', vel: 0.35 });
    if (k % 4 === 2) audio.push({ timeMs: bt, kind: 'snare', vel: 0.65 });
  }
  return { notes, audio };
}

/** Canon in D — flowing doubles @ 128 */
function chartCanon(bpm, durationSec) {
  const b = beatMs(bpm);
  const half = b / 2;
  const notes = [];
  const audio = [];
  const base = 62; // D
  const canon = [0, 2, 4, 5, 4, 2, 0, 2, 4, 7, 4, 2];
  let nid = 0;
  let t = 2400;
  const end = durationSec * 1000;
  let step = 0;
  while (t < end - 2500) {
    const a = canon[step % canon.length];
    const lane = step % 4;
    pushTap(notes, `c${nid++}`, t, lane);
    audio.push({ timeMs: t, kind: 'lead', midi: laneToMidi(base, a % 4), durMs: half * 0.9, vel: 0.5 });
    if (step % 3 === 0) {
      const bLane = (lane + 1) % 4;
      pushTap(notes, `c${nid++}`, t, bLane);
      audio.push({ timeMs: t, kind: 'lead', midi: laneToMidi(base + 7, bLane), durMs: half * 0.85, vel: 0.42 });
    }
    if (step % 8 === 7) {
      pushHold(notes, `c${nid++}`, t + half, lane, t + half + b * 2);
      audio.push({ timeMs: t + half, kind: 'lead', midi: laneToMidi(base + 12, lane), durMs: b * 2, vel: 0.48 });
    }
    t += half;
    step++;
  }
  for (let k = 0; k * half < end; k++) {
    const bt = 2400 + k * half;
    if (k % 2 === 0) audio.push({ timeMs: bt, kind: 'kick', vel: 0.85 });
    if (k % 4 === 2) audio.push({ timeMs: bt, kind: 'snare', vel: 0.7 });
    if (k % 1 === 0) audio.push({ timeMs: bt, kind: 'hat', vel: 0.28 });
    if (k % 8 === 0) {
      audio.push({ timeMs: bt, kind: 'bass', midi: base - 12, durMs: b, vel: 0.55 });
    }
  }
  return { notes, audio };
}

/** Cyber overdrive — fast stairs + holds @ 152 */
function chartCyber(bpm, durationSec) {
  const b = beatMs(bpm);
  const six = b / 3;
  const notes = [];
  const audio = [];
  const base = 55;
  let nid = 0;
  let t = 2200;
  const end = durationSec * 1000;
  const pattern = [0, 1, 2, 3, 3, 2, 1, 0, 0, 2, 1, 3];
  let step = 0;
  while (t < end - 3000) {
    const lane = pattern[step % pattern.length];
  if (step % 5 === 4) {
      pushHold(notes, `cy${nid++}`, t, lane, t + b * 1.5);
      audio.push({ timeMs: t, kind: 'lead', midi: laneToMidi(base + 24, lane), durMs: b * 1.5, vel: 0.6 });
    } else if (step % 2 === 0) {
      pushTap(notes, `cy${nid++}`, t, lane);
      pushTap(notes, `cy${nid++}`, t, (lane + 2) % 4);
      audio.push({ timeMs: t, kind: 'lead', midi: laneToMidi(base + 12, lane), durMs: six * 0.8, vel: 0.58 });
      audio.push({ timeMs: t, kind: 'lead', midi: laneToMidi(base + 19, (lane + 2) % 4), durMs: six * 0.75, vel: 0.5 });
    } else {
      pushTap(notes, `cy${nid++}`, t, lane);
      audio.push({ timeMs: t, kind: 'lead', midi: laneToMidi(base + 12, lane), durMs: six * 0.7, vel: 0.55 });
    }
    t += six;
    step++;
  }
  for (let k = 0; k * six < end; k++) {
    const bt = 2200 + k * six;
    if (k % 3 === 0) audio.push({ timeMs: bt, kind: 'kick', vel: 0.95 });
    if (k % 6 === 3) audio.push({ timeMs: bt, kind: 'snare', vel: 0.75 });
    audio.push({ timeMs: bt, kind: 'hat', vel: 0.32 });
    if (k % 9 === 0) {
      audio.push({ timeMs: bt, kind: 'bass', midi: base, durMs: b * 0.8, vel: 0.65 });
    }
  }
  return { notes, audio };
}

const BUILDERS = {
  starlight: chartStarlight,
  canon: chartCanon,
  cyber: chartCyber,
};

/** @param {string} songId */
export function getChart(songId) {
  const meta = SONGS.find((s) => s.id === songId);
  if (!meta) throw new Error(`Unknown song: ${songId}`);
  const builder = BUILDERS[songId];
  const { notes, audio } = builder(meta.bpm, meta.duration);
  notes.sort((a, b) => a.timeMs - b.timeMs);
  audio.sort((a, b) => a.timeMs - b.timeMs);
  return { meta, notes, audio };
}

export function getAllCharts() {
  return SONGS.map((s) => getChart(s.id));
}