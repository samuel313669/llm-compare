/**
 * Master Timeline & 120 BPM Rhythm Grid for 《鹈鹕的二十二种画法》
 *
 * Tempo: 120 BPM → 1 beat = 0.5s, 1 bar (4 beats) = 2.0s.
 * - Intro: 2.5 bars = 5.0s  [0, 5)
 * - 22 Worlds: 3 bars each = 6.0s each [5, 137)
 * - Outro: 6 bars = 12.0s [137, 149]
 * Total Duration: 149.0s (2m 29s)
 */

export const BPM = 120;
export const BEAT_SEC = 60 / BPM; // 0.5s
export const BAR_SEC = BEAT_SEC * 4; // 2.0s

export const INTRO_DURATION = 5.0; // 2.5 bars
export const WORLD_DURATION = 6.0; // 3 bars
export const OUTRO_DURATION = 12.0; // 6 bars
export const WORLD_COUNT = 22;
export const TOTAL_DURATION = INTRO_DURATION + WORLD_COUNT * WORLD_DURATION + OUTRO_DURATION; // 149.0s
export const TRANSITION_HALF = 0.22; // 0.44s diagonal envelope fold wipe centered on exact downbeat

export const WORLDS = [
  {
    id: 'w01-collage',
    num: 1,
    nameZh: '红黑拼贴风',
    nameEn: 'Red-Black Collage',
    medium: '斜切拼贴海报',
    stampLabel: '急件',
    accent: '#D91E2A',
    bg: '#141316',
    musicGenre: '爵士摇滚',
    bellType: 'brass',
  },
  {
    id: 'w02-railway',
    num: 2,
    nameZh: '星际列车风',
    nameEn: 'Interstellar Railway',
    medium: '星空航线星图',
    stampLabel: '星形检票孔',
    accent: '#F4C96B',
    bg: '#080D21',
    musicGenre: '太空歌剧',
    bellType: 'chime',
  },
  {
    id: 'w03-fantasy',
    num: 3,
    nameZh: '奇幻冒险金饰风',
    nameEn: 'Fantasy Adventure',
    medium: '金饰奇幻风景横幅',
    stampLabel: '金色纹章火漆',
    accent: '#E5B952',
    bg: '#4FAEF0',
    musicGenre: '管弦乐冒险曲',
    bellType: 'horn',
  },
  {
    id: 'w04-campus',
    num: 4,
    nameZh: '清爽蓝白校园风',
    nameEn: 'Bright Campus',
    medium: '圆角清透游戏界面',
    stampLabel: '淡蓝访客章',
    accent: '#2AA8FF',
    bg: '#EAF6FF',
    musicGenre: '明快流行电子',
    bellType: 'school',
  },
  {
    id: 'w05-galgame',
    num: 5,
    nameZh: 'Galgame 美术风',
    nameEn: 'Galgame Art',
    medium: '恋爱游戏对话界面',
    stampLabel: '樱花心形封口',
    accent: '#FF85A6',
    bg: '#FFEFF4',
    musicGenre: '钢琴弦乐日常曲',
    bellType: 'crystal',
  },
  {
    id: 'w06-chibi',
    num: 6,
    nameZh: '萌系 Q 版',
    nameEn: 'Chibi',
    medium: '等轴测糖果小镇地图',
    stampLabel: '糖果贴纸',
    accent: '#FF9EBB',
    bg: '#FFF6DC',
    musicGenre: '玩具钢琴与尤克里里',
    bellType: 'toy',
  },
  {
    id: 'w07-idol',
    num: 7,
    nameZh: '偶像音游风',
    nameEn: 'Idol Rhythm Game',
    medium: '纵深音符轨道舞台',
    stampLabel: 'PERFECT 星章',
    accent: '#FF3EB5',
    bg: '#1A0B2E',
    musicGenre: '偶像流行舞曲',
    bellType: 'sparkle',
  },
  {
    id: 'w08-rubberhose',
    num: 8,
    nameZh: '1930 年代黑白橡皮管卡通',
    nameEn: 'Rubber Hose Cartoon',
    medium: '4:3 黑白老电影胶片',
    stampLabel: '默片花边框印',
    accent: '#D8D2C5',
    bg: '#161513',
    musicGenre: '拉格泰姆爵士',
    bellType: 'spring',
  },
  {
    id: 'w09-anime',
    num: 9,
    nameZh: '现代数码动画',
    nameEn: 'Modern Digital Anime',
    medium: '宽银幕逆光动画电影',
    stampLabel: '道口车站纪念章',
    accent: '#FF9F5A',
    bg: '#1A4E9C',
    musicGenre: '钢琴弦乐后摇高潮',
    bellType: 'crossing',
  },
  {
    id: 'w10-occult',
    num: 10,
    nameZh: '复古神秘学印刷风',
    nameEn: 'Retro Occult Print',
    medium: '二十世纪神秘海报头版',
    stampLabel: '星盘圆章',
    accent: '#8C352C',
    bg: '#E6DBC2',
    musicGenre: '留声机旧式舞曲',
    bellType: 'antique',
  },
  {
    id: 'w11-industrial',
    num: 11,
    nameZh: '工业机能风',
    nameEn: 'Industrial Tech',
    medium: '高机位厂区监控画面',
    stampLabel: '已检条码标签',
    accent: '#F5C700',
    bg: '#1F2327',
    musicGenre: '工业电子机械节奏',
    bellType: 'industrial',
  },
  {
    id: 'w12-blueprint',
    num: 12,
    nameZh: '蓝图工程绘图',
    nameEn: 'Blueprint',
    medium: '正交工程蓝图图纸',
    stampLabel: '标题栏审核签章',
    accent: '#6CC4FF',
    bg: '#0C3B78',
    musicGenre: '木琴钢片琴与打字机',
    bellType: 'typewriter',
  },
  {
    id: 'w13-ink',
    num: 13,
    nameZh: '水墨国风',
    nameEn: 'Chinese Ink Painting',
    medium: '宣纸山水竖幅立轴',
    stampLabel: '朱文方印',
    accent: '#B82A24',
    bg: '#EAE2CE',
    musicGenre: '古琴与竹笛',
    bellType: 'guqin',
  },
  {
    id: 'w14-ukiyoe',
    num: 14,
    nameZh: '浮世绘',
    nameEn: 'Ukiyo-e',
    medium: '横幅木版画与题签',
    stampLabel: '驿站题签印',
    accent: '#1B4571',
    bg: '#EFE4CA',
    musicGenre: '三味线尺八与太鼓',
    bellType: 'hyoshigi',
  },
  {
    id: 'w15-papercut',
    num: 15,
    nameZh: '剪纸艺术',
    nameEn: 'Paper Cut',
    medium: '多层立体纸雕盒',
    stampLabel: '剪纸窗花镂空印',
    accent: '#D94336',
    bg: '#241B35',
    musicGenre: '木琴竖琴与风铃',
    bellType: 'windchime',
  },
  {
    id: 'w16-impressionism',
    num: 16,
    nameZh: '印象派',
    nameEn: 'Impressionism',
    medium: '画架油画推进画中',
    stampLabel: '油彩画家签名',
    accent: '#E9C95A',
    bg: '#8FB9CE',
    musicGenre: '钢琴琶音与竖琴弦乐',
    bellType: 'harp',
  },
  {
    id: 'w17-popart',
    num: 17,
    nameZh: '波普艺术',
    nameEn: 'Pop Art',
    medium: '多格漫画与四色丝网',
    stampLabel: '网点 POW! 印',
    accent: '#FFE100',
    bg: '#F22929',
    musicGenre: '冲浪摇滚与电风琴',
    bellType: 'comic',
  },
  {
    id: 'w18-graffiti',
    num: 18,
    nameZh: '街头涂鸦',
    nameEn: 'Graffiti',
    medium: '长镜头涂鸦砖墙',
    stampLabel: '喷漆模板印',
    accent: '#A6FF00',
    bg: '#3B2825',
    musicGenre: '嘻哈鼓机与搓碟',
    bellType: 'spray',
  },
  {
    id: 'w19-pixel',
    num: 19,
    nameZh: '像素艺术',
    nameEn: 'Pixel Art',
    medium: '16-bit 横版过关游戏',
    stampLabel: 'STAGE CLEAR',
    accent: '#F8D830',
    bg: '#5C94FC',
    musicGenre: '芯片音乐 Chiptune',
    bellType: 'coin',
  },
  {
    id: 'w20-cyberpunk',
    num: 20,
    nameZh: '赛博朋克',
    nameEn: 'Cyberpunk',
    medium: '雨夜霓虹积水电影画面',
    stampLabel: '发光二维码印',
    accent: '#00F5FF',
    bg: '#070917',
    musicGenre: '暗色合成器与雨声',
    bellType: 'cyber',
  },
  {
    id: 'w21-vaporwave',
    num: 21,
    nameZh: '蒸汽波',
    nameEn: 'Vaporwave',
    medium: '复古桌面多窗口',
    stampLabel: '邮件已发送对话框',
    accent: '#FF71CE',
    bg: '#1B1136',
    musicGenre: '减速商场磁带爵士',
    bellType: 'win95',
  },
  {
    id: 'w22-glitch',
    num: 22,
    nameZh: '故障艺术',
    nameEn: 'Glitch Art',
    medium: '报错撕裂视频播放器',
    stampLabel: '错位分色报错图标',
    accent: '#00FF9C',
    bg: '#0A0B0F',
    musicGenre: '故障切片电子',
    bellType: 'glitch',
  },
];

export const SEGMENTS = [
  {
    index: 0,
    type: 'intro',
    id: 'intro',
    nameZh: '片头：一封信',
    nameEn: 'Prologue: A Letter',
    start: 0,
    duration: INTRO_DURATION,
    end: INTRO_DURATION,
    accent: '#D95B38',
    bellType: 'classic',
  },
  ...WORLDS.map((w, i) => ({
    index: i + 1,
    type: 'world',
    worldIndex: i,
    ...w,
    start: INTRO_DURATION + i * WORLD_DURATION,
    duration: WORLD_DURATION,
    end: INTRO_DURATION + (i + 1) * WORLD_DURATION,
  })),
  {
    index: 23,
    type: 'outro',
    id: 'outro',
    nameZh: '片尾：送达',
    nameEn: 'Epilogue: Delivered',
    start: INTRO_DURATION + WORLD_COUNT * WORLD_DURATION,
    duration: OUTRO_DURATION,
    end: TOTAL_DURATION,
    accent: '#D95B38',
    bellType: 'chorus',
  },
];

/** All exact downbeat transition timestamps (23 boundaries) */
export const BOUNDARIES = SEGMENTS.slice(1).map((s) => s.start);

/** Lookup active segment & local timing at global time t */
export function getTimelineState(rawT) {
  const t = Math.max(0, Math.min(TOTAL_DURATION, Number.isFinite(rawT) ? rawT : 0));
  let seg = SEGMENTS[SEGMENTS.length - 1];
  for (let i = 0; i < SEGMENTS.length; i++) {
    if (t < SEGMENTS[i].end || i === SEGMENTS.length - 1) {
      seg = SEGMENTS[i];
      break;
    }
  }
  const u = Math.max(0, Math.min(seg.duration, t - seg.start));
  const p = seg.duration > 0 ? u / seg.duration : 0;
  const globalBeat = t / BEAT_SEC;
  const localBeat = u / BEAT_SEC;
  const bar = Math.floor(localBeat / 4);
  const beatInBar = localBeat % 4;
  const beatFrac = localBeat % 1;

  // Check if we are inside a unified envelope-fold transition window
  let transition = null;
  for (let i = 0; i < BOUNDARIES.length; i++) {
    const b = BOUNDARIES[i];
    const dt = t - b;
    if (Math.abs(dt) < TRANSITION_HALF) {
      transition = {
        boundaryIndex: i,
        boundaryTime: b,
        fromSeg: SEGMENTS[i],
        toSeg: SEGMENTS[i + 1],
        progress: (dt + TRANSITION_HALF) / (TRANSITION_HALF * 2), // 0 -> 1, 0.5 is exact downbeat
        dt,
      };
      break;
    }
  }

  return {
    t,
    seg,
    u,
    p,
    globalBeat,
    localBeat,
    bar,
    beatInBar,
    beatFrac,
    beatPulse: Math.exp(-5.5 * beatFrac),
    strongPulse: Math.exp(-4.0 * beatInBar),
    transition,
  };
}

export function formatTime(sec) {
  const s = Math.max(0, Math.min(TOTAL_DURATION, sec));
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  const d = Math.floor((s % 1) * 10);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}.${d}`;
}
