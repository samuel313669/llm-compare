import { THEME_IDS, THEME_LABELS } from '../core/constants.js';

export const THEMES = Object.freeze({
  classic: Object.freeze({
    id: 'classic',
    label: THEME_LABELS.classic,
    pageBg: '#070b14',
    pageGlow: '#16345c',
    caseHi: '#f3d7b4',
    caseMid: '#c4926a',
    caseLo: '#7a4b32',
    bezel: '#d7b08a',
    dial: '#0b1c33',
    dialDeep: '#06101d',
    bridge: '#1a3354',
    bridgeHi: '#2c4d78',
    tick: '#d9c2a4',
    marker: '#f0d7b0',
    markerEdge: '#8a5a38',
    hand: '#f4e0c4',
    handShade: '#a56b45',
    second: '#e8b089',
    gear: '#d4a574',
    gearDeep: '#8c5a38',
    jewel: '#c81d3a',
    plate: '#12243c',
    text: '#f3e6d4',
    muted: '#9fb0c7',
    dateBg: '#f7efe3',
    dateFg: '#1a120c',
    crystal: 'rgba(186, 214, 255, 0.18)',
    lume: '#9dff7a',
    lumeGlow: 'rgba(157, 255, 122, 0.85)',
    controlBg: 'rgba(10, 18, 32, 0.82)',
    controlBorder: 'rgba(212, 176, 132, 0.35)',
  }),
  obsidian: Object.freeze({
    id: 'obsidian',
    label: THEME_LABELS.obsidian,
    pageBg: '#050608',
    pageGlow: '#1a1f27',
    caseHi: '#e8edf2',
    caseMid: '#9aa3ad',
    caseLo: '#4d555e',
    bezel: '#c5ced6',
    dial: '#0a0c10',
    dialDeep: '#050608',
    bridge: '#1a1f26',
    bridgeHi: '#2c343e',
    tick: '#c5ced6',
    marker: '#e8eef3',
    markerEdge: '#6d7680',
    hand: '#f2f5f8',
    handShade: '#7d868f',
    second: '#d7dee6',
    gear: '#c0c7ce',
    gearDeep: '#6a727a',
    jewel: '#d0123a',
    plate: '#12151a',
    text: '#eef2f5',
    muted: '#9aa3ad',
    dateBg: '#eef2f5',
    dateFg: '#12151a',
    crystal: 'rgba(220, 230, 240, 0.16)',
    lume: '#9dff7a',
    lumeGlow: 'rgba(157, 255, 122, 0.85)',
    controlBg: 'rgba(8, 10, 12, 0.86)',
    controlBorder: 'rgba(180, 190, 200, 0.28)',
  }),
  ivory: Object.freeze({
    id: 'ivory',
    label: THEME_LABELS.ivory,
    pageBg: '#1a1612',
    pageGlow: '#3a3026',
    caseHi: '#f0d9a8',
    caseMid: '#c4a36a',
    caseLo: '#7d6236',
    bezel: '#d8bc84',
    dial: '#f3ead7',
    dialDeep: '#e4d5b8',
    bridge: '#e7d7b8',
    bridgeHi: '#f7eedc',
    tick: '#5c4a32',
    marker: '#3d2f1f',
    markerEdge: '#8a7048',
    hand: '#3a2c1c',
    handShade: '#8a7048',
    second: '#2a4d78',
    gear: '#b08950',
    gearDeep: '#7a5a30',
    jewel: '#b11232',
    plate: '#efe3cc',
    text: '#f3ead7',
    muted: '#cbb89a',
    dateBg: '#fffaf0',
    dateFg: '#2c2418',
    crystal: 'rgba(255, 248, 230, 0.22)',
    lume: '#86f06a',
    lumeGlow: 'rgba(134, 240, 106, 0.9)',
    controlBg: 'rgba(36, 30, 24, 0.88)',
    controlBorder: 'rgba(216, 188, 132, 0.35)',
  }),
});

export function getTheme(id) {
  return THEMES[id] ?? THEMES.classic;
}

export function applyTheme(themeId, root = document.documentElement) {
  const theme = getTheme(themeId);
  root.dataset.theme = theme.id;
  for (const [key, value] of Object.entries(theme)) {
    if (key === 'id' || key === 'label') continue;
    root.style.setProperty(`--${key.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`)}`, value);
  }
  return theme;
}

export function listThemes() {
  return THEME_IDS.map((id) => THEMES[id]);
}
