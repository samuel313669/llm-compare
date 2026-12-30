// Timebase for the whole film. 120 BPM, 4/4, one bar = 2 s.
export const BPM = 120;
export const BEAT = 60 / BPM; // 0.5 s
export const BAR = 4 * BEAT; // 2 s
export const INTRO_DURATION = 2.5 * BAR; // 5 s
export const WORLD_COUNT = 22;
export const WORLD_DURATION = 3 * BAR; // 6 s
export const WORLDS_START = INTRO_DURATION; // 5 s
export const OUTRO_START = WORLDS_START + WORLD_COUNT * WORLD_DURATION; // 137 s
export const OUTRO_DURATION = 6 * BAR; // 12 s
export const TOTAL_DURATION = OUTRO_START + OUTRO_DURATION; // 149 s
export const TRANSITION_HALF = 0.30;

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/** World start time for a zero-based index. */
export function worldStart(index) {
  return WORLDS_START + index * WORLD_DURATION;
}

/** The 23 strong-beat boundaries: intro→1, 1→2, …, 22→outro. */
export const BOUNDARIES = Array.from({ length: WORLD_COUNT + 1 }, (_, i) =>
  WORLDS_START + i * WORLD_DURATION
);

/** Locate a global time in the film structure. */
export function locate(t) {
  const time = clamp(Number.isFinite(t) ? t : 0, 0, TOTAL_DURATION - 1e-7);
  if (time < INTRO_DURATION) {
    return {
      kind: 'intro',
      index: -1,
      key: 'intro',
      local: time,
      start: 0,
      duration: INTRO_DURATION,
      progress: time / INTRO_DURATION,
    };
  }
  if (time >= OUTRO_START) {
    const local = time - OUTRO_START;
    return {
      kind: 'outro',
      index: WORLD_COUNT,
      key: 'outro',
      local,
      start: OUTRO_START,
      duration: OUTRO_DURATION,
      progress: local / OUTRO_DURATION,
    };
  }
  const index = Math.floor((time - WORLDS_START) / WORLD_DURATION);
  const start = worldStart(index);
  const local = time - start;
  return {
    kind: 'world',
    index,
    key: `w${index}`,
    local,
    start,
    duration: WORLD_DURATION,
    progress: local / WORLD_DURATION,
  };
}

/** Nearest strong-beat boundary and signed distance from it. */
export function nearestBoundary(t) {
  const k = clamp(Math.round((t - WORLDS_START) / WORLD_DURATION), 0, WORLD_COUNT);
  const boundary = WORLDS_START + k * WORLD_DURATION;
  return { k, boundary, delta: t - boundary, abs: Math.abs(t - boundary) };
}

/** Format seconds as m:ss. */
export function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec + 1e-6));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** Beat phase helpers (all deterministic). */
export function beatInfo(localT) {
  const beat = localT / BEAT;
  return {
    beat,
    frac: beat - Math.floor(beat),
    pulse: Math.pow(1 - (beat - Math.floor(beat)), 3),
    bar: Math.floor(beat / 4),
  };
}