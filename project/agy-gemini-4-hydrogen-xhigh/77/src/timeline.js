export const BPM = 120;
export const BEAT_SEC = 60 / BPM; // 0.5s per beat
export const BAR_SEC = BEAT_SEC * 4; // 2.0s per bar

export const INTRO_BARS = 2.5;
export const WORLD_BARS = 3;
export const OUTRO_BARS = 6;

export const INTRO_SEC = INTRO_BARS * BAR_SEC; // 5.0s
export const WORLD_SEC = WORLD_BARS * BAR_SEC; // 6.0s
export const OUTRO_SEC = OUTRO_BARS * BAR_SEC; // 12.0s

export const WORLDS = [
  {
    id: 'w01-collage',
    num: '01',
    zh: '红黑拼贴风',
    en: 'Red-Black Collage',
    mediumZh: '斜切拼贴海报与剪报版面',
    postmarkZh: '锯齿红黑方章「急件」',
    musicZh: '爵士摇滚 · 行进贝斯与切分铜管',
    eventZh: '散落的剪报字拼成「急件·鹈鹕」，巨大红章砸落信封',
    accent: '#D92323',
    bg: '#F4EFE6',
  },
  {
    id: 'w02-railway',
    num: '02',
    zh: '星际列车风',
    en: 'Interstellar Railway',
    mediumZh: '星图航线界面与发光星轨',
    postmarkZh: '检票钳打出的星形孔',
    musicZh: '太空歌剧 · 弦乐合唱与钟琴星屑',
    eventZh: '与星际列车并骑，列车员在信上打出星形孔并塞入终点站车票',
    accent: '#F5C451',
    bg: '#080D24',
  },
  {
    id: 'w03-fantasy',
    num: '03',
    zh: '奇幻冒险金饰风',
    en: 'Fantasy Adventure',
    mediumZh: '金色雕花边框奇幻横幅',
    postmarkZh: '金色纹章火漆印',
    musicZh: '管弦乐冒险 · 长笛、圆号与弦乐',
    eventZh: '骑士单膝放行，鹈鹕连车跃出悬崖展开滑翔翼掠过湖面',
    accent: '#E0A82E',
    bg: '#6CC4F0',
  },
  {
    id: 'w04-campus',
    num: '04',
    zh: '清爽蓝白校园风',
    en: 'Bright Campus',
    mediumZh: '圆角半透明面板校园界面',
    postmarkZh: '圆角淡蓝色访客章',
    musicZh: '流行电子 · 清亮钢琴与轻快鼓点',
    eventZh: '值日生盖访客章放行，众学生举起手机齐拍弹出消息框',
    accent: '#2F88FF',
    bg: '#E8F4FF',
  },
  {
    id: 'w05-galgame',
    num: '05',
    zh: 'Galgame 美术风',
    en: 'Galgame Art',
    mediumZh: '恋爱游戏立绘与对话框界面',
    postmarkZh: '心形樱花贴纸封口',
    musicZh: '日常轻柔钢琴与弦乐',
    eventZh: '选项光标自动选了「不是，借过」，女主角立绘鼓起脸颊',
    accent: '#FF7BA9',
    bg: '#FFEBF3',
  },
  {
    id: 'w06-chibi',
    num: '06',
    zh: '萌系 Q 版',
    en: 'Chibi',
    mediumZh: '等轴测糖果小镇俯视地图',
    postmarkZh: '糖果形状贴纸',
    musicZh: '玩具钢琴、尤克里里与口哨',
    eventZh: '团子把信当饼干咬了一口，二头身鹈鹕绕甜点店追回信件',
    accent: '#FF8A65',
    bg: '#FFF4E6',
  },
  {
    id: 'w07-idol',
    num: '07',
    zh: '偶像音游风',
    en: 'Idol Rhythm Game',
    mediumZh: '纵深音符轨道与舞台演出界面',
    postmarkZh: '星形「PERFECT」评级章',
    musicZh: '偶像流行 · 四拍舞曲与炫亮主旋律',
    eventZh: '踏板连击 PERFECT，荧光棒变色铺路，尾音一个滑稽 MISS',
    accent: '#FF3E9D',
    bg: '#160A2E',
  },
  {
    id: 'w08-rubberhose',
    num: '08',
    zh: '1930 年代黑白橡皮管卡通',
    en: 'Rubber Hose Cartoon',
    mediumZh: '4:3 老胶片银幕与默片字幕卡',
    postmarkZh: '默片花边框印章',
    musicZh: '拉格泰姆钢琴、单簧管、木鱼与弹簧',
    eventZh: '邮差猫被自己邮包弹飞，字幕卡打出「好家伙！」捞回信件',
    accent: '#D8D8D8',
    bg: '#1A1A1A',
  },
  {
    id: 'w09-anime',
    num: '09',
    zh: '现代数码动画',
    en: 'Modern Digital Anime',
    mediumZh: '2.39:1 宽银幕逆光铁路道口',
    postmarkZh: '车站纪念印章',
    musicZh: '情感高潮 · 钢琴、弦乐与后摇吉他',
    eventZh: '电车卷飞信封在逆光中翻飞，鹈鹕腾空跃起一把接住落回座',
    accent: '#FF9E44',
    bg: '#2A7AD8',
  },
  {
    id: 'w10-occult',
    num: '10',
    zh: '复古神秘学印刷风',
    en: 'Retro Occult Print',
    mediumZh: '做旧报纸头版与占星栏版面',
    postmarkZh: '星盘图案圆章',
    musicZh: '老唱片底噪、钢琴与手风琴旧舞曲',
    eventZh: '铅字排出头条，显影液浮出照片，占星师伸手在信上印星盘',
    accent: '#8D3B24',
    bg: '#E6D6B8',
  },
  {
    id: 'w11-industrial',
    num: '11',
    zh: '工业机能风',
    en: 'Industrial Tech',
    mediumZh: '高机位斜俯视厂区安检监控画面',
    postmarkZh: '「已检」条码标签',
    musicZh: '工业电子 · 金属敲击与液压低音',
    eventZh: '机械臂夹信透视扫描显出内部鹈鹕画，绿灯放行顺手装护具',
    accent: '#F5B800',
    bg: '#222629',
  },
  {
    id: 'w12-blueprint',
    num: '12',
    zh: '蓝图工程绘图',
    en: 'Blueprint',
    mediumZh: '正交工程图纸与尺寸标注',
    postmarkZh: '标题栏审核签章',
    musicZh: '木琴、钢片琴与打字机机械节拍',
    eventZh: '圆规丁字尺量出零件表，末行写「鹈鹕，数量1，材料：不详」画问号',
    accent: '#7CD3FF',
    bg: '#0C3B78',
  },
  {
    id: 'w13-ink',
    num: '13',
    zh: '水墨国风',
    en: 'Chinese Ink Painting',
    mediumZh: '宣纸山水立轴与亭台画卷',
    postmarkZh: '朱文方印章',
    musicZh: '古琴泛音与竹笛留白',
    eventZh: '文人题字盖朱印，低头看自己的画卷里早已画着这只鹈鹕',
    accent: '#B93429',
    bg: '#EFE9D8',
  },
  {
    id: 'w14-ukiyoe',
    num: '14',
    zh: '浮世绘',
    en: 'Ukiyo-e',
    mediumZh: '带题签与落款的横幅木版画',
    postmarkZh: '驿站题签印',
    musicZh: '三味线、尺八与太鼓轻敲',
    eventZh: '与飞脚信使并肩竞速，在凝定半空的巨浪爪尖下擦头穿过',
    accent: '#1E4C8A',
    bg: '#F2E5C7',
  },
  {
    id: 'w15-papercut',
    num: '15',
    zh: '剪纸艺术',
    en: 'Paper Cut',
    mediumZh: '多层视差童话森林纸雕盒',
    postmarkZh: '剪纸窗花镂空印',
    musicZh: '木琴、竖琴拨弦与风铃',
    eventZh: '纸狐狸叼走信，鹈鹕被风吹翻露出空白背面，换回带爪印的信',
    accent: '#E05A47',
    bg: '#1F3A52',
  },
  {
    id: 'w16-impressionism',
    num: '16',
    zh: '印象派',
    en: 'Impressionism',
    mediumZh: '画架油画推进睡莲池与拱桥',
    postmarkZh: '油彩画家签名',
    musicZh: '印象派钢琴琶音、竖琴与弦乐',
    eventZh: '用翅尖蘸颜料帮画家补上画中那封信，睡莲池倒影慢了半拍',
    accent: '#F0B643',
    bg: '#9EC9E2',
  },
  {
    id: 'w17-popart',
    num: '17',
    zh: '波普艺术',
    en: 'Pop Art',
    mediumZh: '多格漫画分镜与四色丝网版',
    postmarkZh: '网点「POW!」印记',
    musicZh: '冲浪摇滚吉他、电风琴与拍手',
    eventZh: '车铃震出半屏「叮！」，2×2 四色丝网复制格互相传信',
    accent: '#FFDC00',
    bg: '#FF2A55',
  },
  {
    id: 'w18-graffiti',
    num: '18',
    zh: '街头涂鸦',
    en: 'Graffiti',
    mediumZh: '横向平移砖墙与地下通道长卷',
    postmarkZh: '喷漆模板印',
    musicZh: '嘻哈鼓机、重低音与搓碟音效',
    eventZh: '墙上涂鸦角色活过来在信上签字，鹈鹕也喷名并补箭头指自己',
    accent: '#42FF75',
    bg: '#2D2522',
  },
  {
    id: 'w19-pixel',
    num: '19',
    zh: '像素艺术',
    en: 'Pixel Art',
    mediumZh: '16-bit 横版过关游戏画面',
    postmarkZh: '像素字「STAGE CLEAR」',
    musicZh: '芯片音乐 · 双方波、三角波与噪声',
    eventZh: '踩扁抢信像素小怪，顶砖接信弹出「1UP」命数加一',
    accent: '#4AE36B',
    bg: '#2038EC',
  },
  {
    id: 'w20-cyberpunk',
    num: '20',
    zh: '赛博朋克',
    en: 'Cyberpunk',
    mediumZh: '雨夜霓虹街道与积水倒影',
    postmarkZh: '发光二维码印',
    musicZh: '暗色合成器贝斯、电子鼓与雨声',
    eventZh: '巡逻机红字拦检时巨幕切出鹈鹕实时画面，转绿显示「已授权」',
    accent: '#00F0FF',
    bg: '#090617',
  },
  {
    id: 'w21-vaporwave',
    num: '21',
    zh: '蒸汽波',
    en: 'Vaporwave',
    mediumZh: '复古电脑桌面与叠放窗口',
    postmarkZh: '复古对话框「邮件已发送」',
    musicZh: '80年代商场爵士降速磁带 · 跳针与回速',
    eventZh: '鹈鹕骑出窗口钻进回收站救回信，画面卡半拍跳针三四次',
    accent: '#FF71CE',
    bg: '#2C124C',
  },
  {
    id: 'w22-glitch',
    num: '22',
    zh: '故障艺术',
    en: 'Glitch Art',
    mediumZh: '撕裂卡顿的出错视频播放器',
    postmarkZh: '错位分色报错图标',
    musicZh: '故障电子 · 切片与比特压缩重组',
    eventZh: '跳出报错框「信件无法投递」，鹈鹕骑出框外令乱码归位拼回地址',
    accent: '#00FFCC',
    bg: '#0A0A0F',
  },
];

export const TOTAL_WORLDS = WORLDS.length; // 22
export const OUTRO_START = INTRO_SEC + TOTAL_WORLDS * WORLD_SEC; // 137.0s
export const TOTAL_DURATION = OUTRO_START + OUTRO_SEC; // 149.0s

// Unified beat-aligned envelope flap transition window around every boundary
export const TRANS_IN_SEC = 0.18;  // Flap sweeps closed before downbeat
export const TRANS_OUT_SEC = 0.24; // Flap opens cleanly after downbeat

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function easeOutCubic(t) {
  const x = 1 - clamp(t, 0, 1);
  return 1 - x * x * x;
}

export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function getWorldStart(index) {
  return INTRO_SEC + index * WORLD_SEC;
}

/**
 * Deterministic timeline lookup for any global timestamp t in [0, TOTAL_DURATION].
 */
export function getSceneAt(rawT) {
  const t = clamp(rawT, 0, TOTAL_DURATION);
  const globalBeat = t / BEAT_SEC;

  // Determine nearest boundary transition
  let transition = null;
  for (let i = 0; i <= TOTAL_WORLDS; i++) {
    const boundary = INTRO_SEC + i * WORLD_SEC; // 5, 11, ..., 137
    const dt = t - boundary;
    if (dt >= -TRANS_IN_SEC && dt < 0) {
      transition = {
        phase: 'close',
        progress: easeInOutCubic(1 + dt / TRANS_IN_SEC), // 0 -> 1
        boundary,
        dir: 1,
      };
      break;
    }
    if (dt >= 0 && dt <= TRANS_OUT_SEC) {
      transition = {
        phase: 'open',
        progress: easeOutCubic(1 - dt / TRANS_OUT_SEC), // 1 -> 0
        boundary,
        dir: 1,
      };
      break;
    }
  }

  if (t < INTRO_SEC) {
    return {
      kind: 'intro',
      key: 'intro',
      worldIndex: -1,
      world: null,
      t,
      localT: t,
      sceneDur: INTRO_SEC,
      beat: t / BEAT_SEC,
      bar: t / BAR_SEC,
      globalBeat,
      titleZh: '片头：一封信',
      titleEn: 'Prologue: A Letter',
      transition,
    };
  }

  if (t < OUTRO_START) {
    const rel = t - INTRO_SEC;
    const worldIndex = clamp(Math.floor(rel / WORLD_SEC), 0, TOTAL_WORLDS - 1);
    const world = WORLDS[worldIndex];
    const localT = t - getWorldStart(worldIndex);
    return {
      kind: 'world',
      key: world.id,
      worldIndex,
      world,
      t,
      localT,
      sceneDur: WORLD_SEC,
      beat: localT / BEAT_SEC,
      bar: localT / BAR_SEC,
      globalBeat,
      titleZh: `${world.num} ${world.zh}`,
      titleEn: world.en,
      transition,
    };
  }

  const localT = t - OUTRO_START;
  return {
    kind: 'outro',
    key: 'outro',
    worldIndex: TOTAL_WORLDS,
    world: null,
    t,
    localT,
    sceneDur: OUTRO_SEC,
    beat: localT / BEAT_SEC,
    bar: localT / BAR_SEC,
    globalBeat,
    titleZh: '片尾：送达',
    titleEn: 'Finale: Delivered',
    transition,
  };
}

/**
 * Deterministic piecewise-linear speed integrator.
 * Ensures ground travel, wheel rotation, and pedal rotation stay locked without drift or slip.
 * At nominal speed=1.0, 1.0s (= 2 beats) gives 1 full pedal revolution (2*PI rad).
 */
export function evalCycleKinematics(localT, speedKeys) {
  const t = Math.max(0, localT);
  let dist = 0;
  let currSpeed = speedKeys[0][1];

  for (let i = 0; i < speedKeys.length - 1; i++) {
    const [t0, s0] = speedKeys[i];
    const [t1, s1] = speedKeys[i + 1];
    if (t <= t0) break;
    const segEnd = Math.min(t, t1);
    const dt = segEnd - t0;
    const span = Math.max(1e-6, t1 - t0);
    const frac = dt / span;
    const sAtEnd = lerp(s0, s1, frac);
    dist += 0.5 * (s0 + sAtEnd) * dt;
    currSpeed = sAtEnd;
    if (t <= t1) {
      return {
        dist,
        speed: currSpeed,
        pedalAngle: dist * Math.PI * 2, // 1 rev per 2 beats (1s) at speed=1
      };
    }
  }

  const last = speedKeys[speedKeys.length - 1];
  if (t > last[0]) {
    dist += last[1] * (t - last[0]);
    currSpeed = last[1];
  }

  return {
    dist,
    speed: currSpeed,
    pedalAngle: dist * Math.PI * 2,
  };
}

/**
 * Deterministic seeded PRNG (Mulberry32) for procedural SVG textures/stars/splatter.
 */
export function createRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
