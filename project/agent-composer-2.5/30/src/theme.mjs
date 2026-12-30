export const THEME_STORAGE_KEY = 'bento-theme-preference';

/** @typedef {'dark' | 'light'} Theme */

/** @returns {Theme} */
export function normalizeTheme(value) {
  return value === 'light' ? 'light' : 'dark';
}

/**
 * @param {Pick<Storage, 'getItem'>} storage
 * @returns {Theme}
 */
export function loadTheme(storage) {
  return normalizeTheme(storage.getItem(THEME_STORAGE_KEY));
}

/**
 * @param {Pick<Storage, 'setItem'>} storage
 * @param {Theme} theme
 */
export function saveTheme(storage, theme) {
  storage.setItem(THEME_STORAGE_KEY, normalizeTheme(theme));
}

/** @param {Theme} theme @returns {Theme} */
export function toggleTheme(theme) {
  return theme === 'dark' ? 'light' : 'dark';
}