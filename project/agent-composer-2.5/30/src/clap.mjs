export const CLAP_STORAGE_KEY = 'bento-clap-count';

/**
 * @param {Pick<Storage, 'getItem'>} storage
 * @returns {number}
 */
export function loadClapCount(storage) {
  const raw = storage.getItem(CLAP_STORAGE_KEY);
  const n = raw == null ? 0 : Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/**
 * @param {Pick<Storage, 'setItem'>} storage
 * @param {number} count
 */
export function saveClapCount(storage, count) {
  const n = Math.max(0, Math.floor(count));
  storage.setItem(CLAP_STORAGE_KEY, String(n));
  return n;
}

/** @param {number} count @returns {number} */
export function incrementClap(count) {
  return Math.max(0, Math.floor(count)) + 1;
}