/**
 * “新汉语老师”的本地大脑：
 * 1) 已收录词条直接返回精校结果；
 * 2) 未收录词条按单字释义碎片 + 固定句式现场拆解；
 * 3) 所有结果都由词本身确定，只有版式序号会改变构图；
 * 4) 支持对英文 / 日文 / 释义 / 总结做人工校对覆盖。
 */

import { MAX_WORD_LENGTH } from './constants.js';
import { CHAR_GLOSSES, CURATED_ENTRIES, findCuratedEntry } from './lexicon.js';
import { createRng, hashString } from './prng.js';

export const FALLBACK_EN = 'A Word of Our Time';
export const FALLBACK_JA = '時代のことば';

export const OVERRIDE_LIMITS = Object.freeze({
  en: 40,
  ja: 24,
  definition: 96,
  summary: 32,
});

export const FALLBACK_MOTIF_IDS = Object.freeze([
  'bladePill',
  'cakeSlices',
  'calendarShift',
  'slides',
  'priceTag',
  'floatingPie',
  'horizontalLine',
  'fish',
  'deskLamp',
  'orgScissors',
  'scale',
  'emptyLadder',
  'hanger',
  'cup',
  'ajarDoor',
  'mirror',
  'shoreLadder',
  'wallCrack',
  'crownTag',
  'headKnot',
  'briefcaseClock',
  'horse',
  'chives',
  'tagFirework',
  'barChart',
  'magnifier',
  'arrowsLoop',
  'gridDots',
  'zipperMouth',
  'birdCage',
  'balance',
  'candyClock',
  'earlyClock',
  'blindBox',
  'bubble',
  'flameBar',
  'phoneHook',
  'giftLedger',
]);

const PAIR_TEMPLATES = [
  (word, g1, g2) => `所谓“${word}”，不过是把${g1}说成${g2}，再把代价改名叫成长。`,
  (word, g1, g2) => `“${word}”是一种更体面的说法：${g1}可以照旧，${g2}必须感恩。`,
  (word, g1, g2) => `他们发明“${word}”，是为了让${g1}听起来像${g2}。`,
  (word, g1, g2) => `所谓${word}，就是把${g1}和${g2}放进同一个词里，再假装它们互不亏欠。`,
  (word, g1, g2) => `别急着懂“${word}”；它只是把${g1}换了个说法，让${g2}显得合情合理。`,
  (word, g1, g2) => `“${word}”拆开看，一半是${g1}，一半是${g2}，合起来却要你负责微笑。`,
];

const SINGLE_TEMPLATES = [
  (word, g1) => `所谓“${word}”，不过是把${g1}换了个体面的说法，再把代价改名叫成长。`,
  (word, g1) => `“${word}”之所以体面，是因为它把${g1}藏进了词缝里。`,
  (word, g1) => `他们给“${word}”镀了一层光，好让${g1}看起来像是你的福气。`,
];

const GENERIC_DEFINITIONS = [
  (word) => `每个时代都需要新词，好让旧账看起来不像旧账。“${word}”就是其中之一。`,
  (word) => `“${word}”之所以流行，是因为它让吃亏的人也能挑到一个体面的表情。`,
  (word) => `把“${word}”念三遍，你会发现它不像解释，更像一张收据。`,
  (word) => `所谓“${word}”，就是把日子里的褶皱熨平，再挂出去当作风景。`,
  (word) => `“${word}”听起来像答案，其实只是把问题换了个更礼貌的名字。`,
];

const FALLBACK_SUMMARIES = [
  '换个词，账并没有销。',
  '说得好听，不等于给得更多。',
  '名字体面了，代价照旧。',
  '词是新的，账是旧的。',
  '换一只杯子，水还是那杯水。',
];

const SUMMARY_BY_MOTIF = Object.freeze({
  bladePill: '糖纸很甜，刀口很凉。',
  cakeSlices: '切得越薄，越没人吃饱。',
  calendarShift: '借来的日子，总要连本带利地还。',
  slides: '灯一关，真话就看不见了。',
  priceTag: '降的是欲望，不是标价。',
  floatingPie: '画得越圆，离嘴越远。',
  horizontalLine: '躺下的地方，还替人留着高度。',
  fish: '水面很忙，水下很安静。',
  deskLamp: '灯替公司亮着，人替公司熬着。',
  orgScissors: '剪掉一个人，流程立刻顺了。',
  scale: '天平在笑，砝码在哭。',
  emptyLadder: '梯子给了，梯级没给。',
  hanger: '体面挂起来了，褶皱还在身上。',
  cup: '杯子是空的，续杯的人是你。',
  ajarDoor: '门缝里的风，比拒绝更冷。',
  mirror: '镜子没脏，是擦镜子的人手脏。',
  shoreLadder: '换了一片水，还是要会游。',
  wallCrack: '门没倒，只是终于不再装了。',
  crownTag: '皇冠很轻，发票很重。',
  headKnot: '法庭散了，人还关在里面。',
  briefcaseClock: '箱子合上了，钟还在走。',
  horse: '前头有草，背上有人。',
  chives: '割你的人，顺便管这叫修剪。',
  tagFirework: '烟花是假的，付款是真的。',
  barChart: '柱子长高了，人还矮着。',
  magnifier: '放大了经过，缩小了责任。',
  arrowsLoop: '追着自己的尾巴，也算前进。',
  gridDots: '碎得够细，就看不出原样了。',
  zipperMouth: '嘴拉上了，笑还留着。',
  birdCage: '笼门开了，天还是方的。',
  balance: '站得稳，只因为不敢动。',
  candyClock: '糖没吃到，牙先等老了。',
  earlyClock: '钟叫醒人，课叫醒困。',
  blindBox: '盒子很小，概率很大。',
  bubble: '世界很软，回声很甜。',
  flameBar: '火是借来的，灰是自己的。',
  phoneHook: '钩子很短，夜很长。',
  giftLedger: '礼物很轻，账本很厚。',
});

const MOTIF_HINTS = [
  ['卷铺盖', 'cakeSlices'],
  ['内卷', 'cakeSlices'],
  ['画饼', 'floatingPie'],
  ['摸鱼', 'fish'],
  ['加班', 'deskLamp'],
  ['上班', 'deskLamp'],
  ['降价', 'priceTag'],
  ['消费', 'priceTag'],
  ['打折', 'tagFirework'],
  ['镜子', 'mirror'],
  ['边界', 'ajarDoor'],
  ['早九', 'earlyClock'],
  ['早八', 'earlyClock'],
  ['早起', 'earlyClock'],
  ['盲盒', 'blindBox'],
  ['热搜', 'flameBar'],
  ['短视频', 'phoneHook'],
  ['信息茧房', 'bubble'],
  ['茧房', 'bubble'],
  ['韭菜', 'chives'],
  ['牛马', 'horse'],
  ['绩效', 'barChart'],
  ['稳定', 'balance'],
  ['延迟满足', 'candyClock'],
  ['婚礼', 'crownTag'],
];

function makeWordError(message) {
  const error = new Error(message);
  error.code = 'EMPTY_WORD';
  return error;
}

function truncateChars(text, max) {
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max).join('') : text;
}

export function normalizeWord(raw) {
  if (raw === null || raw === undefined) return '';
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  let text = String(raw)
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\u3000/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (let i = 0; i < 2; i += 1) {
    const next = text
      .replace(/^[\s「『“"'《〈【\[(（]+/, '')
      .replace(/[\s」』”"'》〉】\])）]+$/, '')
      .trim();
    if (next === text) break;
    text = next;
  }

  return truncateChars(text, MAX_WORD_LENGTH).trim();
}

function cleanOverride(value, kind) {
  if (typeof value !== 'string') return '';
  const limit = OVERRIDE_LIMITS[kind] || 40;
  const text = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return '';
  return truncateChars(text, limit);
}

function pickFallbackMotif(word, rng) {
  for (const [needle, motifId] of MOTIF_HINTS) {
    if (word.includes(needle)) return { motifId, hinted: true };
  }
  return { motifId: rng.pick(FALLBACK_MOTIF_IDS), hinted: false };
}

function composeFallback(word) {
  const wordSeed = hashString(`hn-word::${word.toLowerCase()}`);
  const rng = createRng(wordSeed);
  const chars = Array.from(word).filter((ch) => Object.prototype.hasOwnProperty.call(CHAR_GLOSSES, ch));
  const glosses = chars.map((ch) => CHAR_GLOSSES[ch]);

  let definition;
  if (glosses.length >= 2) {
    const template = PAIR_TEMPLATES[rng.int(0, PAIR_TEMPLATES.length - 1)];
    definition = template(word, glosses[0], glosses[1]);
  } else if (glosses.length === 1) {
    const template = SINGLE_TEMPLATES[rng.int(0, SINGLE_TEMPLATES.length - 1)];
    definition = template(word, glosses[0]);
  } else {
    const template = GENERIC_DEFINITIONS[rng.int(0, GENERIC_DEFINITIONS.length - 1)];
    definition = template(word);
  }

  if (Array.from(definition).length > OVERRIDE_LIMITS.definition) {
    definition = `${truncateChars(definition, OVERRIDE_LIMITS.definition - 1)}…`;
  }

  const motifPick = pickFallbackMotif(word, rng);
  const motif = motifPick.motifId;
  const summary = motifPick.hinted && SUMMARY_BY_MOTIF[motif]
    ? SUMMARY_BY_MOTIF[motif]
    : FALLBACK_SUMMARIES[rng.int(0, FALLBACK_SUMMARIES.length - 1)];
  const isLatin = /^[\x20-\x7E]+$/.test(word);

  return {
    word,
    en: isLatin ? word.toUpperCase() : FALLBACK_EN,
    ja: isLatin ? word : FALLBACK_JA,
    definition,
    summary,
    motif,
    source: 'composed',
  };
}

export function describeSource(model) {
  if (model.overridden) return '手动校对';
  return model.source === 'curated' ? '词库收录' : '现场拆解';
}

export function interpretWord(raw, options = {}) {
  const word = normalizeWord(raw);
  if (!word) throw makeWordError('请先输入一个词。');

  const seedNonce = Number.isFinite(Number(options.seedNonce)) ? Math.trunc(Number(options.seedNonce)) : 0;
  const curated = findCuratedEntry(word);
  const overrideInput = options.overrides && typeof options.overrides === 'object' ? options.overrides : {};
  const base = curated ? { ...curated, source: 'curated' } : composeFallback(word);

  const overrides = {
    en: cleanOverride(overrideInput.en, 'en'),
    ja: cleanOverride(overrideInput.ja, 'ja'),
    definition: cleanOverride(overrideInput.definition, 'definition'),
    summary: cleanOverride(overrideInput.summary, 'summary'),
  };

  const overridden = Object.values(overrides).some(Boolean);
  const canonical = base.word.toLowerCase();
  const wordSeed = hashString(`hn-word::${canonical}`);
  const layoutSeed = hashString(`hn-layout::${canonical}::${seedNonce}`);

  return Object.freeze({
    word: base.word,
    en: overrides.en || base.en,
    ja: overrides.ja || base.ja,
    definition: overrides.definition || base.definition,
    summary: overrides.summary || base.summary,
    motif: base.motif,
    source: base.source,
    overridden,
    wordSeed,
    layoutSeed,
    seedNonce,
  });
}

export function listCuratedWords() {
  return CURATED_ENTRIES.map((entry) => entry.word);
}
