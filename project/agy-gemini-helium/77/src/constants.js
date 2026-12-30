// Exact timeline constants and metadata for all 22 art-style worlds.
// Tempo: 120 BPM -> 1 beat = 0.5s, 1 bar = 4 beats = 2.0s.
// Total: Intro (2.5 bars = 5s) + 22 worlds (3 bars = 6s each) + Outro (6 bars = 12s) = 149.0s.

export const BPM = 120;
export const BEAT = 60 / BPM; // 0.5s
export const BAR = BEAT * 4;  // 2.0s
export const INTRO_DUR = 5.0;
export const WORLD_DUR = 6.0;
export const OUTRO_DUR = 12.0;
export const WORLD_COUNT = 22;
export const OUTRO_START = INTRO_DUR + WORLD_COUNT * WORLD_DUR; // 137.0s
export const TOTAL_DUR = OUTRO_START + OUTRO_DUR; // 149.0s
export const TRANSITION_HALF = 0.34; // Symmetric flap wipe centered on each downbeat boundary

export const STAGE_W = 1920;
export const STAGE_H = 1080;

export const FONTS = {
  sans: '"Noto Sans CJK SC", "WenQuanYi Zen Hei", "Liberation Sans", "DejaVu Sans", sans-serif',
  serif: '"Noto Serif CJK SC", "Liberation Serif", "Bitstream Charter", "DejaVu Serif", serif',
  mono: '"Noto Sans Mono CJK SC", "Liberation Mono", "DejaVu Sans Mono", monospace',
};

export const WORLDS = [
  {
    id: 'collage', num: 1, cn: '红黑拼贴风', en: 'Red-Black Collage',
    medium: '斜切海报与剪报拼贴', music: '爵士摇滚 · 贝斯与铜管强音',
    accent: '#D91E26', bg: '#151212', ink: '#FAF7F0', stamp: '急件', km: '1.2 km',
    planeEaster: false,
  },
  {
    id: 'starrail', num: 2, cn: '星际列车风', en: 'Interstellar Railway',
    medium: '星图航线界面', music: '太空歌剧 · 弦乐合唱与钟琴',
    accent: '#F4C869', bg: '#090F24', ink: '#FFE6A8', stamp: '星孔票', km: '384,000 km',
    planeEaster: true,
  },
  {
    id: 'fantasy', num: 3, cn: '奇幻冒险金饰风', en: 'Fantasy Adventure',
    medium: '金色雕花风景横幅', music: '管弦冒险 · 长笛与圆号',
    accent: '#D8A845', bg: '#3B8FD2', ink: '#FFF5DA', stamp: '火漆印', km: '42.0 km',
    planeEaster: false,
  },
  {
    id: 'campus', num: 4, cn: '清爽蓝白校园风', en: 'Bright Campus',
    medium: '圆角半透明游戏界面', music: '明快流行电子 · 钢琴与合成器',
    accent: '#3E9BFF', bg: '#EBF5FF', ink: '#1E3A5F', stamp: '访客章', km: '3.6 km',
    planeEaster: false,
  },
  {
    id: 'galgame', num: 5, cn: 'Galgame 美术风', en: 'Galgame Art',
    medium: '恋爱游戏对话界面', music: '日常钢琴与轻柔弦乐',
    accent: '#F28FB0', bg: '#FFE7EE', ink: '#3B2834', stamp: '樱花贴', km: '0.8 km',
    planeEaster: false,
  },
  {
    id: 'chibi', num: 6, cn: '萌系 Q 版', en: 'Chibi',
    medium: '俯视糖果小镇地图', music: '玩具钢琴 · 尤克里里与口哨',
    accent: '#FF85A1', bg: '#FFF0D6', ink: '#5C3A2E', stamp: '糖果贴', km: '0.5 km',
    planeEaster: false,
  },
  {
    id: 'idol', num: 7, cn: '偶像音游风', en: 'Idol Rhythm Game',
    medium: '音游轨道与演唱会舞台', music: '偶像流行 · 舞曲四拍与主旋律',
    accent: '#FF3CA6', bg: '#1B1040', ink: '#FFF0FA', stamp: 'PERFECT', km: '7.7 km',
    planeEaster: false,
  },
  {
    id: 'rubberhose', num: 8, cn: '1930s 橡皮管卡通', en: 'Rubber Hose Cartoon',
    medium: '黑白 4:3 老电影胶片', music: '拉格泰姆钢琴 · 单簧管与木鱼',
    accent: '#E8E3D5', bg: '#1A1A1A', ink: '#EFEAD9', stamp: '好家伙', km: '19.3 mi',
    planeEaster: false,
  },
  {
    id: 'anime', num: 9, cn: '现代数码动画', en: 'Modern Digital Anime',
    medium: '宽银幕逆光电影画面', music: '情绪高潮 · 钢琴弦乐与后摇吉他',
    accent: '#FFCD85', bg: '#2B6CD4', ink: '#F8FAFF', stamp: '道口印', km: '12.4 km',
    planeEaster: true,
  },
  {
    id: 'occult', num: 10, cn: '复古神秘学印刷风', en: 'Retro Occult Print',
    medium: '做旧报纸头版俯视', music: '留声机钢琴 · 手风琴旧式舞曲',
    accent: '#8C3B2B', bg: '#E8DCC2', ink: '#2B231A', stamp: '星盘印', km: '1926 km',
    planeEaster: false,
  },
  {
    id: 'industrial', num: 11, cn: '工业机能风', en: 'Industrial Tech',
    medium: '高机位设备监控画面', music: '工业电子 · 金属打击与液压低音',
    accent: '#F2C200', bg: '#252A2E', ink: '#F2F4F5', stamp: '已检', km: 'SECT-11',
    planeEaster: false,
  },
  {
    id: 'blueprint', num: 12, cn: '蓝图工程绘图', en: 'Blueprint',
    medium: '正交工程图纸三视图', music: '木琴钢片琴 · 打字机节奏',
    accent: '#7FD1FF', bg: '#0F4C81', ink: '#E6F3FF', stamp: '审核章', km: '1:100',
    planeEaster: false,
  },
  {
    id: 'ink', num: 13, cn: '水墨国风', en: 'Chinese Ink Painting',
    medium: '竖长宣纸山水立轴', music: '古琴竹笛 · 留白舒缓',
    accent: '#B63228', bg: '#F4ECDB', ink: '#1E1D1B', stamp: '朱文印', km: '千里',
    planeEaster: true,
  },
  {
    id: 'ukiyoe', num: 14, cn: '浮世绘', en: 'Ukiyo-e',
    medium: '横幅木版画与题签', music: '三味线 · 尺八与太鼓',
    accent: '#C85038', bg: '#EFE2C2', ink: '#1D4270', stamp: '驿站印', km: '五十三次',
    planeEaster: false,
  },
  {
    id: 'papercut', num: 15, cn: '剪纸艺术', en: 'Paper Cut',
    medium: '多层纸雕童话盒', music: '木琴 · 竖琴拨弦与风铃',
    accent: '#D97A5E', bg: '#2A3E4C', ink: '#FBF6EC', stamp: '窗花印', km: '7 层纸',
    planeEaster: false,
  },
  {
    id: 'impression', num: 16, cn: '印象派', en: 'Impressionism',
    medium: '画架油画与短笔触河畔', music: '钢琴琶音 · 竖琴与柔弦',
    accent: '#F2D27E', bg: '#99C5D8', ink: '#3B4236', stamp: '油彩签', km: '吉维尼',
    planeEaster: true,
  },
  {
    id: 'popart', num: 17, cn: '波普艺术', en: 'Pop Art',
    medium: '多格漫画与四色丝网版', music: '冲浪吉他 · 电风琴与拍手',
    accent: '#FFEA00', bg: '#0057FF', ink: '#111111', stamp: 'POW!', km: '64 dpi',
    planeEaster: false,
  },
  {
    id: 'graffiti', num: 18, cn: '街头涂鸦', en: 'Graffiti',
    medium: '整面砖墙横移长镜头', music: '嘻哈鼓机 · 低音与搓碟',
    accent: '#B7FF00', bg: '#3E3538', ink: '#FFFFFF', stamp: '喷漆章', km: 'BLK-18',
    planeEaster: false,
  },
  {
    id: 'pixel', num: 19, cn: '像素艺术', en: 'Pixel Art',
    medium: '16-bit 横版过关游戏', music: '芯片音乐 · 方波三角波噪声',
    accent: '#F8D820', bg: '#5C94FC', ink: '#FFFFFF', stamp: 'CLEAR', km: 'WORLD 1-9',
    planeEaster: false,
  },
  {
    id: 'cyberpunk', num: 20, cn: '赛博朋克', en: 'Cyberpunk',
    medium: '雨夜霓虹街道倒影', music: '暗色合成器贝斯与雨声',
    accent: '#00F0FF', bg: '#0B071E', ink: '#FF29A8', stamp: 'QR码', km: '2077 m',
    planeEaster: true,
  },
  {
    id: 'vaporwave', num: 21, cn: '蒸汽波', en: 'Vaporwave',
    medium: '复古桌面与重叠窗口', music: '放慢商场爵士磁带与跳针',
    accent: '#FF77C8', bg: '#2C1458', ink: '#47E4FF', stamp: '已发送', km: '1995.∞',
    planeEaster: false,
  },
  {
    id: 'glitch', num: 22, cn: '故障艺术', en: 'Glitch Art',
    medium: '撕裂出错的视频播放器', music: '故障电子 · 切片重组',
    accent: '#FF0055', bg: '#0B0B10', ink: '#00FFEE', stamp: 'ERR_OK', km: 'NaN km',
    planeEaster: false,
  },
];

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a));
export const smoothstep = (e0, e1, x) => {
  const t = invLerp(e0, e1, x);
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInCubic = (t) => Math.pow(clamp(t), 3);
export const easeInOutCubic = (t) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const easeOutBack = (t) => {
  const x = clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
export const easeOutBounce = (t) => {
  let x = clamp(t);
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
};
export const stepped = (t, fps = 6) => Math.floor(t * fps) / fps;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Exact velocity integral helper for non-slipping bicycle kinematics.
 * speedFn(localT) returns relative speed (1.0 = normal 120BPM cruising: 1 pedal rev / sec).
 * Returns integrated pedalCycles and normalized travel distance up to localT.
 */
export function integratePhase(localT, speedFn, steps = 48) {
  const t = clamp(localT, 0, WORLD_DUR);
  if (t <= 0) return 0;
  const n = Math.max(8, Math.ceil(steps * (t / WORLD_DUR)));
  const dt = t / n;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const tMid = (i + 0.5) * dt;
    sum += speedFn(tMid) * dt;
  }
  return sum;
}

export function getSegmentAt(timeSec) {
  const t = clamp(timeSec, 0, TOTAL_DUR);
  if (t < INTRO_DUR) {
    return { kind: 'intro', worldIdx: -1, world: null, localT: t, start: 0, dur: INTRO_DUR };
  }
  if (t >= OUTRO_START) {
    return {
      kind: 'outro',
      worldIdx: WORLD_COUNT,
      world: null,
      localT: Math.min(OUTRO_DUR, t - OUTRO_START),
      start: OUTRO_START,
      dur: OUTRO_DUR,
    };
  }
  const idx = Math.min(WORLD_COUNT - 1, Math.floor((t - INTRO_DUR) / WORLD_DUR));
  const start = INTRO_DUR + idx * WORLD_DUR;
  return {
    kind: 'world',
    worldIdx: idx,
    world: WORLDS[idx],
    localT: t - start,
    start,
    dur: WORLD_DUR,
  };
}

export function getTransitionInfo(timeSec) {
  // Boundaries at t = 5, 11, 17, ..., 137
  for (let k = 0; k <= WORLD_COUNT; k++) {
    const b = INTRO_DUR + k * WORLD_DUR;
    const delta = timeSec - b;
    if (Math.abs(delta) <= TRANSITION_HALF) {
      return {
        active: true,
        progress: (delta + TRANSITION_HALF) / (2 * TRANSITION_HALF), // 0 -> 1, 0.5 = exact downbeat
        boundaryIndex: k, // 0: intro->w1, 1: w1->w2, ..., 21: w21->w22, 22: w22->outro
        boundaryTime: b,
      };
    }
  }
  return { active: false, progress: 0, boundaryIndex: -1, boundaryTime: -1 };
}

export function formatMMSS(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}
