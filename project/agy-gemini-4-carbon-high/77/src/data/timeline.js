// Master Timeline, Deterministic Math, and Non-Slip Bicycle Kinematics
// 120 BPM => 1 beat = 0.5s, 1 bar (4 beats) = 2.0s
// Intro: 2.5 bars = 5.0s | 22 Worlds: 3 bars = 6.0s each (132.0s) | Outro: 6 bars = 12.0s
// Total Film Duration: 149.0s (2m 29s)

export const BPM = 120;
export const BEAT_SEC = 60 / BPM; // 0.5s
export const BAR_SEC = BEAT_SEC * 4; // 2.0s
export const INTRO_SEC = 5.0; // 2.5 bars
export const WORLD_SEC = 6.0; // 3 bars
export const WORLD_COUNT = 22;
export const OUTRO_START = INTRO_SEC + WORLD_COUNT * WORLD_SEC; // 137.0s
export const OUTRO_SEC = 12.0; // 6 bars
export const TOTAL_SEC = OUTRO_START + OUTRO_SEC; // 149.0s

export const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (a === b ? 0 : clamp((v - a) / (b - a), 0, 1));
export const smoothstep = (a, b, v) => {
  const t = invLerp(a, b, v);
  return t * t * (3 - 2 * t);
};
export const smootherstep = (a, b, v) => {
  const t = invLerp(a, b, v);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const easeOutCubic = (t) => {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
};
export const easeInCubic = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * x;
};
export const easeInOutCubic = (t) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const easeOutBack = (t, s = 1.70158) => {
  const x = clamp(t, 0, 1) - 1;
  return 1 + x * x * ((s + 1) * x + s);
};

export const f2 = (n) => Number(n).toFixed(2);
export const f1 = (n) => Number(n).toFixed(1);

// Deterministic hash in [0, 1)
export function hash01(seed) {
  let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function hashRange(seed, min, max) {
  return min + (max - min) * hash01(seed);
}

export function escXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Analytically integrates a piecewise-linear speed profile keyframes = [[t0, v0], [t1, v1], ...]
 * Guarantees 100% physical consistency between forward travel, wheel rolling (no slip),
 * and pedal crank cadence (1 full revolution = 2 beats = 1.0s at speed = 1.0).
 */
export function integrateRide(u, keyframes, opts = {}) {
  const {
    totalDistPx = 1400,
    wheelRadius = 42,
    direction = 1,
    quantizeFps = 0,
  } = opts;

  const tEval = quantizeFps > 0 ? Math.floor(u * quantizeFps) / quantizeFps : u;

  let distAtT = 0;
  let totalIntegral = 0;
  let curSpeed = keyframes[0][1];

  for (let i = 0; i < keyframes.length - 1; i++) {
    const [t0, v0] = keyframes[i];
    const [t1, v1] = keyframes[i + 1];
    const dt = t1 - t0;
    if (dt <= 0) continue;
    const segArea = 0.5 * (v0 + v1) * dt;
    totalIntegral += segArea;

    if (tEval >= t1) {
      distAtT += segArea;
      curSpeed = v1;
    } else if (tEval > t0) {
      const sub = tEval - t0;
      const frac = sub / dt;
      const vAt = v0 + (v1 - v0) * frac;
      distAtT += 0.5 * (v0 + vAt) * sub;
      curSpeed = vAt;
    }
  }

  if (tEval <= keyframes[0][0]) {
    curSpeed = keyframes[0][1];
  }

  const progress = totalIntegral > 1e-6 ? clamp(distAtT / totalIntegral, 0, 1) : 0;
  const distPx = progress * totalDistPx;
  // Non-slip wheel rotation: s = R * theta
  const wheelDeg = direction * (distPx / Math.max(8, wheelRadius)) * (180 / Math.PI);
  // 1 crank revolution per 2 beats (1.0 second) when speed == 1.0:
  const crankDeg = direction * distAtT * 360;

  return {
    t: tEval,
    progress,
    distPx,
    speed: curSpeed,
    wheelDeg,
    crankDeg,
    wheelRad: (wheelDeg * Math.PI) / 180,
    crankRad: (crankDeg * Math.PI) / 180,
  };
}

// Standard 3-bar world speed profiles so every world's Bar 2 highlight slows/pauses naturally
export const SPEED_PROFILES = {
  // Continuous sprint with dramatic slow-motion beat in Bar 2
  slowMoHighlight: [
    [0.0, 1.15],
    [1.8, 1.05],
    [2.3, 0.22],
    [3.5, 0.22],
    [4.1, 1.15],
    [6.0, 1.25],
  ],
  // Full stop in Bar 2 (checkpoint, crossing, scholar pavilion, error dialog)
  stopAndGo: [
    [0.0, 1.15],
    [1.6, 1.0],
    [2.1, 0.0],
    [3.7, 0.0],
    [4.2, 1.15],
    [6.0, 1.3],
  ],
  // Steady parallel race / tracking shot (train, Edo courier, idol highway, rubber-hose race)
  steadyCruise: [
    [0.0, 1.0],
    [2.0, 1.05],
    [3.2, 0.75],
    [4.0, 1.1],
    [6.0, 1.15],
  ],
  // Freeze frame at climax (Ukiyo-e Great Wave, Glitch freeze)
  freezeClimax: [
    [0.0, 1.1],
    [2.6, 1.05],
    [2.85, 0.0],
    [3.65, 0.0],
    [3.95, 1.2],
    [6.0, 1.25],
  ],
};

export const WORLDS = [
  {
    index: 1,
    id: 'w01',
    zh: '红黑拼贴风',
    en: 'Red-Black Collage',
    medium: '斜切海报与剪报拼贴',
    postmark: '锯齿红黑方章「急件」',
    music: '爵士摇滚 · 疾行贝斯与铜管重音',
    accent: '#e6192e',
  },
  {
    index: 2,
    id: 'w02',
    zh: '星际列车风',
    en: 'Interstellar Railway',
    medium: '星空航线星图界面',
    postmark: '检票钳星形穿孔',
    music: '太空歌剧 · 宽广弦乐合唱与钟琴',
    accent: '#ffd479',
  },
  {
    index: 3,
    id: 'w03',
    zh: '奇幻冒险金饰风',
    en: 'Fantasy Adventure',
    medium: '金色雕花奇幻风景横幅',
    postmark: '金色纹章火漆印',
    music: '管弦乐冒险曲 · 弦乐长笛与圆号',
    accent: '#f0c35b',
  },
  {
    index: 4,
    id: 'w04',
    zh: '清爽蓝白校园风',
    en: 'Bright Campus',
    medium: '圆角面板学园都市界面',
    postmark: '圆角淡蓝「访客」章',
    music: '明快流行电子 · 钢琴与轻快合成器',
    accent: '#2aa8ff',
  },
  {
    index: 5,
    id: 'w05',
    zh: 'Galgame 美术风',
    en: 'Galgame Art',
    medium: '恋爱游戏立绘对话界面',
    postmark: '心形樱花封口贴纸',
    music: '日常系轻柔钢琴与室内弦乐',
    accent: '#ff8fb1',
  },
  {
    index: 6,
    id: 'w06',
    zh: '萌系 Q 版',
    en: 'Chibi',
    medium: '等轴测斜俯视糖果小镇地图',
    postmark: '糖果形状贴纸',
    music: '玩具钢琴 · 尤克里里与口哨',
    accent: '#ff9e5e',
  },
  {
    index: 7,
    id: 'w07',
    zh: '偶像音游风',
    en: 'Idol Rhythm Game',
    medium: '纵深音符轨道舞台界面',
    postmark: '星形「PERFECT」评级章',
    music: '偶像流行 · 四拍舞曲鼓与明亮合成器',
    accent: '#ff4fd8',
  },
  {
    index: 8,
    id: 'w08',
    zh: '1930 年代黑白橡皮管卡通',
    en: 'Rubber Hose Cartoon',
    medium: '4:3 老胶片画面与默片字幕卡',
    postmark: '默片花边框印章',
    music: '拉格泰姆钢琴 · 单簧管小号与木鱼弹簧',
    accent: '#d8d5cc',
  },
  {
    index: 9,
    id: 'w09',
    zh: '现代数码动画',
    en: 'Modern Digital Anime',
    medium: '宽银幕逆光铁道道口镜头',
    postmark: '车站纪念印章',
    music: '钢琴 · 弦乐与后摇吉他高潮',
    accent: '#4cc3ff',
  },
  {
    index: 10,
    id: 'w10',
    zh: '复古神秘学印刷风',
    en: 'Retro Occult Print',
    medium: '二十世纪旧报纸头版版面',
    postmark: '星盘图案圆章',
    music: '留声机沙沙声 · 旧式钢琴与手风琴舞曲',
    accent: '#c99b5b',
  },
  {
    index: 11,
    id: 'w11',
    zh: '工业机能风',
    en: 'Industrial Tech',
    medium: '高机位工业监控扫描画面',
    postmark: '条码标签「已检」',
    music: '工业电子 · 金属液压节奏与低沉合成器',
    accent: '#f5b800',
  },
  {
    index: 12,
    id: 'w12',
    zh: '蓝图工程绘图',
    en: 'Blueprint',
    medium: '正交蓝底白线工程图纸',
    postmark: '标题栏审核签章',
    music: '木琴与钢片琴 · 打字机机械节奏',
    accent: '#66c2ff',
  },
  {
    index: 13,
    id: 'w13',
    zh: '水墨国风',
    en: 'Chinese Ink Painting',
    medium: '竖长宣纸山水立轴',
    postmark: '朱文方印',
    music: '古琴泛音与竹笛留白',
    accent: '#c83c2c',
  },
  {
    index: 14,
    id: 'w14',
    zh: '浮世绘',
    en: 'Ukiyo-e',
    medium: '横幅木版画与题签落款',
    postmark: '驿站题签印',
    music: '三味线 · 尺八与太鼓',
    accent: '#2e5d94',
  },
  {
    index: 15,
    id: 'w15',
    zh: '剪纸艺术',
    en: 'Paper Cut',
    medium: '多层视差童话纸雕盒',
    postmark: '剪纸窗花镂空印',
    music: '木琴 · 竖琴拨弦与清脆风铃',
    accent: '#f26a5a',
  },
  {
    index: 16,
    id: 'w16',
    zh: '印象派',
    en: 'Impressionism',
    medium: '画架油画布与睡莲河岸',
    postmark: '油彩画家签名',
    music: '印象派钢琴琶音 · 竖琴与轻柔弦乐',
    accent: '#8ecae6',
  },
  {
    index: 17,
    id: 'w17',
    zh: '波普艺术',
    en: 'Pop Art',
    medium: '多格网点漫画与四色丝网版',
    postmark: '网点「POW!」印章',
    music: '冲浪摇滚吉他 · 电风琴与拍手',
    accent: '#ffde00',
  },
  {
    index: 18,
    id: 'w18',
    zh: '街头涂鸦',
    en: 'Graffiti',
    medium: '街头砖墙横向长镜头',
    postmark: '喷漆模板印',
    music: '嘻哈鼓机 · 低音与黑胶搓碟',
    accent: '#39ff88',
  },
  {
    index: 19,
    id: 'w19',
    zh: '像素艺术',
    en: 'Pixel Art',
    medium: '16-bit 横版过关游戏画面',
    postmark: '像素字「STAGE CLEAR」',
    music: '芯片音乐 · 双方波三角波与 1UP 音效',
    accent: '#5cff5c',
  },
  {
    index: 20,
    id: 'w20',
    zh: '赛博朋克',
    en: 'Cyberpunk',
    medium: '雨夜霓虹街道与积水倒影',
    postmark: '发光二维码印',
    music: '暗色合成器贝斯 · 电子鼓与雨声',
    accent: '#00f0ff',
  },
  {
    index: 21,
    id: 'w21',
    zh: '蒸汽波',
    en: 'Vaporwave',
    medium: '复古桌面重叠窗口与透视网格',
    postmark: '复古对话框「邮件已发送」',
    music: '降速商场磁带爵士 · 混响摇晃与跳针',
    accent: '#ff71ce',
  },
  {
    index: 22,
    id: 'w22',
    zh: '故障艺术',
    en: 'Glitch Art',
    medium: '撕裂报错视频播放器界面',
    postmark: '错位分色报错图标',
    music: '故障电子 · 比特压缩切片与旋律重组',
    accent: '#ff2a55',
  },
];

export const SEGMENTS = [
  {
    key: 'intro',
    type: 'intro',
    index: 0,
    start: 0.0,
    duration: INTRO_SEC,
    end: INTRO_SEC,
    zh: '片头：一封信',
    en: 'Prologue: A Letter',
    accent: '#d9534f',
  },
  ...WORLDS.map((w, idx) => {
    const start = INTRO_SEC + idx * WORLD_SEC;
    return {
      key: w.id,
      type: 'world',
      index: w.index,
      world: w,
      start,
      duration: WORLD_SEC,
      end: start + WORLD_SEC,
      zh: `${String(w.index).padStart(2, '0')} · ${w.zh}`,
      en: w.en,
      accent: w.accent,
    };
  }),
  {
    key: 'outro',
    type: 'outro',
    index: 23,
    start: OUTRO_START,
    duration: OUTRO_SEC,
    end: TOTAL_SEC,
    zh: '片尾：送达',
    en: 'Epilogue: Delivered',
    accent: '#e05a47',
  },
];

// All 23 strong-beat transition timestamps: 5.0, 11.0, 17.0, ..., 137.0
export const TRANSITION_TIMES = SEGMENTS.slice(0, -1).map((s) => s.end);

export function getSegmentAtTime(rawT) {
  const t = clamp(rawT, 0, TOTAL_SEC);
  if (t < INTRO_SEC) {
    return { seg: SEGMENTS[0], segIdx: 0, u: t };
  }
  if (t >= OUTRO_START) {
    return { seg: SEGMENTS[SEGMENTS.length - 1], segIdx: SEGMENTS.length - 1, u: t - OUTRO_START };
  }
  const wIdx = Math.min(WORLD_COUNT - 1, Math.floor((t - INTRO_SEC) / WORLD_SEC));
  const seg = SEGMENTS[1 + wIdx];
  return { seg, segIdx: 1 + wIdx, u: t - seg.start };
}

/**
 * Unified Strong-Beat Transition Calculation:
 * Every boundary T_b (5.0, 11.0, ..., 137.0) is a Bar-1 Beat-1 strong downbeat.
 * Over [T_b - 0.24, T_b + 0.24], the unified Postal Airmail Perforated Envelope Wipe
 * sweeps across the 1920x1080 canvas so the seal flashes right ON the strong beat T_b!
 */
export function getTransitionAtTime(rawT) {
  const t = clamp(rawT, 0, TOTAL_SEC);
  const halfWin = 0.24;
  for (let i = 0; i < TRANSITION_TIMES.length; i++) {
    const tb = TRANSITION_TIMES[i];
    const dt = t - tb;
    if (Math.abs(dt) <= halfWin) {
      const p = clamp((dt + halfWin) / (2 * halfWin), 0, 1);
      const fromSeg = SEGMENTS[i];
      const toSeg = SEGMENTS[i + 1];
      return {
        active: true,
        boundaryIndex: i,
        boundaryTime: tb,
        progress: p,
        beatFlash: Math.max(0, 1 - Math.abs(dt) / 0.12),
        fromSeg,
        fromU: clamp(t - fromSeg.start, 0, fromSeg.duration),
        toSeg,
        toU: clamp(t - toSeg.start, 0, toSeg.duration),
      };
    }
  }
  return { active: false };
}
