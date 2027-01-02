/* ============================================================
   01 · Theme registry
   ============================================================ */
'use strict';

const THEMES = {
  swiss: {
    id: 'swiss',
    name: '瑞士极简',
    short: '瑞士',
    desc: '极简浅色 · 国际主义网格',
    dots: ['#f1eee6', '#141414', '#e5372c']
  },
  space: {
    id: 'space',
    name: '深空科技',
    short: '深空',
    desc: '深空暗黑 · 霓虹数据美学',
    dots: ['#070b17', '#39d8ff', '#9488ff']
  },
  sand: {
    id: 'sand',
    name: '暖砂杂志',
    short: '暖砂',
    desc: '暖砂编辑 · 衬线杂志质感',
    dots: ['#f0e6d2', '#2c2118', '#c2552d']
  }
};

const THEME_ORDER = ['swiss', 'space', 'sand'];

function applyTheme(themeId) {
  const id = THEMES[themeId] ? themeId : 'swiss';
  document.documentElement.setAttribute('data-theme', id);
  U.resetColorCache();
  return id;
}
function currentThemeId() {
  return document.documentElement.getAttribute('data-theme') || 'swiss';
}

/* Color token palette exposed in the inspector (order matters for swatches) */
const COLOR_TOKENS = [
  { id: 'ink', name: '主文字' },
  { id: 'muted', name: '次文字' },
  { id: 'accent', name: '主强调' },
  { id: 'accent2', name: '次强调' },
  { id: 'accent3', name: '第三强调' },
  { id: 'surface', name: '卡片底' },
  { id: 'paper', name: '纸面底' },
  { id: 'line', name: '线条' }
];