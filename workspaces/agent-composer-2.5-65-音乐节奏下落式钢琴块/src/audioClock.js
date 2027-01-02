/**
 * Millisecond-accurate song timeline bound to Web Audio hardware clock.
 * Never use setInterval for note positions — only audioCtx.currentTime - songStartTime.
 */

/** @param {number} songTimeSeconds */
export function songTimeToMs(songTimeSeconds) {
  return songTimeSeconds * 1000;
}

/** @param {number} songTimeMs */
export function msToSongTime(songTimeMs) {
  return songTimeMs / 1000;
}

/**
 * @param {AudioContext} audioCtx
 * @param {number} songStartTime — audioCtx.currentTime when song time = 0
 * @param {number} [offsetMs] — user calibration (+ = notes appear later)
 */
export function getSongTimeMs(audioCtx, songStartTime, offsetMs = 0) {
  if (songStartTime == null || !audioCtx) return 0;
  const raw = (audioCtx.currentTime - songStartTime) * 1000;
  return Math.max(0, raw - offsetMs);
}

/**
 * Vertical position 0 = hit line, 1 = spawn; note hits line when songTime === noteTime.
 * @param {number} noteTimeMs — when note should be struck
 * @param {number} nowMs — current song time
 * @param {number} scrollSpeed — 1.0–2.5
 * @param {number} baseFallSeconds — at speed 1.0
 */
export function noteYProgress(noteTimeMs, nowMs, scrollSpeed, baseFallSeconds) {
  const fallMs = (baseFallSeconds * 1000) / scrollSpeed;
  const delta = noteTimeMs - nowMs;
  return delta / fallMs;
}

/**
 * @param {'PERFECT'|'GREAT'|'GOOD'|null} judgment
 */
export function judgeDeltaMs(deltaMs, windows) {
  const abs = Math.abs(deltaMs);
  if (abs <= windows.PERFECT) return 'PERFECT';
  if (abs <= windows.GREAT) return 'GREAT';
  if (abs <= windows.GOOD) return 'GOOD';
  return null;
}