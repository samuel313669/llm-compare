// Chapter metadata shared by UI, audio and world renderers.
// Times in each world are local seconds (0–6); accentBeats are local beats (0.5 s each).
export const WORLD_META = [
  {
    id: 'red-black-collage', zh: '红黑拼贴风', en: 'Red-Black Collage',
    uiColor: '#e21b23', stampLabel: '急件', stampAt: 3.5, accentBeats: [4, 7],
    boat: { x: 1785, y: 74, s: 0.62, r: 8 },
  },
  {
    id: 'interstellar-railway', zh: '星际列车风', en: 'Interstellar Railway',
    uiColor: '#e7b94c', stampLabel: '星形孔', stampAt: 3.25, accentBeats: [4, 6.5, 7],
    boat: { x: 168, y: 932, s: 0.58, r: -10 },
  },
  {
    id: 'fantasy-adventure', zh: '奇幻冒险金饰风', en: 'Fantasy Adventure',
    uiColor: '#e6a92e', stampLabel: '火漆印', stampAt: 3.7, accentBeats: [4, 6.6],
    boat: { x: 1740, y: 940, s: 0.62, r: 6 },
  },
  {
    id: 'bright-campus', zh: '清爽蓝白校园风', en: 'Bright Campus',
    uiColor: '#5aa9f8', stampLabel: '访客章', stampAt: 3.0, accentBeats: [4, 6, 7.6],
    boat: { x: 1748, y: 70, s: 0.58, r: 9 },
  },
  {
    id: 'galgame-art', zh: 'Galgame 美术风', en: 'Galgame Art',
    uiColor: '#f08cae', stampLabel: '樱心贴纸', stampAt: 4.3, accentBeats: [4, 7.8, 8.4, 8.8],
    boat: { x: 1780, y: 82, s: 0.58, r: -8 },
  },
  {
    id: 'chibi', zh: '萌系 Q 版', en: 'Chibi',
    uiColor: '#ff7fa8', stampLabel: '糖果贴纸', stampAt: 4.3, accentBeats: [4.2, 8, 8.6],
    boat: { x: 160, y: 82, s: 0.62, r: -12 },
  },
  {
    id: 'idol-rhythm-game', zh: '偶像音游风', en: 'Idol Rhythm Game',
    uiColor: '#ff4fa3', stampLabel: 'PERFECT', stampAt: 4.0, accentBeats: [4, 5, 6, 7, 8, 9],
    boat: { x: 1820, y: 868, s: 0.56, r: 12 },
  },
  {
    id: 'rubber-hose-cartoon', zh: '1930 年代黑白橡皮管卡通', en: 'Rubber Hose Cartoon',
    uiColor: '#b8b3a7', stampLabel: '花框印章', stampAt: 4.5, accentBeats: [4, 6.6, 7, 8.6, 9],
    boat: { x: 1762, y: 890, s: 0.6, r: -4 },
  },
  {
    id: 'modern-digital-anime', zh: '现代数码动画', en: 'Modern Digital Anime',
    uiColor: '#6bb8ff', stampLabel: '纪念车站章', stampAt: 4.4, accentBeats: [4, 7.8, 8.8],
    boat: { x: 170, y: 888, s: 0.58, r: 8 },
  },
  {
    id: 'retro-occult-print', zh: '复古神秘学印刷风', en: 'Retro Occult Print',
    uiColor: '#c19a56', stampLabel: '星盘圆章', stampAt: 3.5, accentBeats: [4, 6, 7],
    boat: { x: 1778, y: 836, s: 0.58, r: 10 },
  },
  {
    id: 'industrial-tech', zh: '工业机能风', en: 'Industrial Tech',
    uiColor: '#ffd400', stampLabel: '已检条码', stampAt: 4.0, accentBeats: [4, 5, 7, 8],
    boat: { x: 1720, y: 920, s: 0.58, r: 5 },
  },
  {
    id: 'blueprint', zh: '蓝图工程绘图', en: 'Blueprint',
    uiColor: '#7fb8ff', stampLabel: '审核签章', stampAt: 4.2, accentBeats: [4, 6, 8, 8.4],
    boat: { x: 1764, y: 892, s: 0.58, r: -7 },
  },
  {
    id: 'chinese-ink-painting', zh: '水墨国风', en: 'Chinese Ink Painting',
    uiColor: '#b33a2b', stampLabel: '朱文印章', stampAt: 3.7, accentBeats: [4.6, 7.4, 8],
    boat: { x: 352, y: 832, s: 0.55, r: 13 },
  },
  {
    id: 'ukiyo-e', zh: '浮世绘', en: 'Ukiyo-e',
    uiColor: '#2b5d9c', stampLabel: '驿站题签印', stampAt: 4.3, accentBeats: [4, 6, 7.6, 8.6],
    boat: { x: 1788, y: 118, s: 0.6, r: -9 },
  },
  {
    id: 'paper-cut', zh: '剪纸艺术', en: 'Paper Cut',
    uiColor: '#ff6b6b', stampLabel: '窗花镂空印', stampAt: 4.3, accentBeats: [4.4, 6.4, 7.6, 8.6],
    boat: { x: 168, y: 130, s: 0.6, r: 11 },
  },
  {
    id: 'impressionism', zh: '印象派', en: 'Impressionism',
    uiColor: '#ffae63', stampLabel: '画家签名', stampAt: 4.1, accentBeats: [6, 8.2],
    boat: { x: 150, y: 140, s: 0.58, r: -10 },
  },
  {
    id: 'pop-art', zh: '波普艺术', en: 'Pop Art',
    uiColor: '#ffde00', stampLabel: 'POW!', stampAt: 4.0, accentBeats: [4, 5.6, 6.8, 8],
    boat: { x: 1722, y: 900, s: 0.55, r: 9 },
  },
  {
    id: 'graffiti', zh: '街头涂鸦', en: 'Graffiti',
    uiColor: '#ff5d8f', stampLabel: '模板喷印', stampAt: 4.6, accentBeats: [4, 6, 8.2, 9.2],
    boat: { x: 1712, y: 88, s: 0.58, r: 7 },
  },
  {
    id: 'pixel-art', zh: '像素艺术', en: 'Pixel Art',
    uiColor: '#75e06f', stampLabel: 'STAGE CLEAR', stampAt: 4.2, accentBeats: [4.8, 5.8, 6.6, 7, 8.4],
    boat: { x: 1744, y: 92, s: 0.55, r: 0 },
  },
  {
    id: 'cyberpunk', zh: '赛博朋克', en: 'Cyberpunk',
    uiColor: '#ff2bd6', stampLabel: '发光二维码', stampAt: 4.2, accentBeats: [4.8, 5.4, 6.2, 8, 8.4],
    boat: { x: 1760, y: 110, s: 0.55, r: 6 },
  },
  {
    id: 'vaporwave', zh: '蒸汽波', en: 'Vaporwave',
    uiColor: '#ff71ce', stampLabel: '邮件已发送', stampAt: 4.3, accentBeats: [4.4, 6.4, 7, 7.6, 8.2, 8.6],
    boat: { x: 1748, y: 892, s: 0.56, r: -8 },
  },
  {
    id: 'glitch-art', zh: '故障艺术', en: 'Glitch Art',
    uiColor: '#ff2e63', stampLabel: '错位错误图标', stampAt: 4.2, accentBeats: [4, 5, 6.2, 8, 8.4],
    boat: { x: 160, y: 906, s: 0.55, r: 8 },
  },
];

export const TOTAL_SECONDS = 149;