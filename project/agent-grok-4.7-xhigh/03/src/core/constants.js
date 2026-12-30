/**
 * 全局常量，对应 docs/plan.md：
 *   (设置画布 '(宽度 400 高度 600 边距 20))
 *   (自动缩放 '(最小字号 16))
 *   (start) 启动语
 */

export const START_LINE = '说吧，他们又用哪个词来忽悠你了？';

export const CARD_SPEC = Object.freeze({
  width: 400,
  height: 600,
  margin: 20,
  minFontSize: 16,
  title: '汉语新解',
});

export const PALETTE = Object.freeze({
  paper: '#F1EBDD',
  paperDeep: '#E5DDCB',
  ink: '#1E1E1A',
  chalk: '#55534C',
  chalkLight: '#8A877D',
  red: '#C44A32',
  blue: '#2E5B8C',
  yellow: '#D7A33D',
  muted: '#C9C1B0',
});

export const FONT_STACKS = Object.freeze({
  brush: "'Ma Shan Zheng', 'STKaiti', 'KaiTi', 'Kaiti SC', 'DFKai-SB', serif",
  serif: "'Noto Serif SC', 'Songti SC', 'STSong', 'SimSun', serif",
  jp: "'Noto Serif JP', 'Yu Mincho', 'Hiragino Mincho ProN', 'Noto Serif SC', 'SimSun', serif",
});

export const QUICK_WORDS = Object.freeze([
  '委婉',
  '内卷',
  '调休',
  'PPT',
  '消费降级',
  '画饼',
  '躺平',
  '摸鱼',
  '优化',
  '早八',
]);

export const MAX_WORD_LENGTH = 12;
