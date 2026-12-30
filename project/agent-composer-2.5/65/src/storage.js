const PREFIX = 'pulsebeat4k:best:';

/** @param {string} songId */
export function loadBestScore(songId) {
  if (typeof localStorage === 'undefined') return 0;
  const v = localStorage.getItem(PREFIX + songId);
  return v ? parseInt(v, 10) || 0 : 0;
}

export function saveBestScore(songId, score) {
  if (typeof localStorage === 'undefined') return;
  const prev = loadBestScore(songId);
  if (score > prev) localStorage.setItem(PREFIX + songId, String(score));
}

export function loadBestScoreMemory(store, songId) {
  return store[PREFIX + songId] ?? 0;
}

export function saveBestScoreMemory(store, songId, score) {
  const prev = loadBestScoreMemory(store, songId);
  if (score > prev) store[PREFIX + songId] = score;
}