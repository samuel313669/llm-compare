export const BPM = 120;
export const BEAT = 0.5;
export const BAR = 2;
export const DURATION = 149;
export const OPENING = 5;
export const WORLD = 6;
export const ENDING = 12;
export const WORLD_COUNT = 22;

export const WORLDS = [
  ["红黑拼贴风", "Red-Black Collage"],
  ["星际列车风", "Interstellar Railway"],
  ["奇幻冒险金饰风", "Fantasy Adventure"],
  ["清爽蓝白校园风", "Bright Campus"],
  ["Galgame 美术风", "Galgame Art"],
  ["萌系 Q 版", "Chibi"],
  ["偶像音游风", "Idol Rhythm Game"],
  ["1930 年代黑白橡皮管卡通", "Rubber Hose Cartoon"],
  ["现代数码动画", "Modern Digital Anime"],
  ["复古神秘学印刷风", "Retro Occult Print"],
  ["工业机能风", "Industrial Tech"],
  ["蓝图工程绘图", "Blueprint"],
  ["水墨国风", "Chinese Ink Painting"],
  ["浮世绘", "Ukiyo-e"],
  ["剪纸艺术", "Paper Cut"],
  ["印象派", "Impressionism"],
  ["波普艺术", "Pop Art"],
  ["街头涂鸦", "Graffiti"],
  ["像素艺术", "Pixel Art"],
  ["赛博朋克", "Cyberpunk"],
  ["蒸汽波", "Vaporwave"],
  ["故障艺术", "Glitch Art"],
];

export function worldStart(index) {
  return OPENING + index * WORLD;
}

export function sceneAt(time) {
  const t = Math.max(0, Math.min(DURATION, time));
  if (t < OPENING) {
    return { kind: "opening", index: -1, local: t, start: 0, duration: OPENING, name: "片头 · 一封信" };
  }
  if (t >= OPENING + WORLD_COUNT * WORLD) {
    const start = OPENING + WORLD_COUNT * WORLD;
    return { kind: "ending", index: 22, local: t - start, start, duration: ENDING, name: "片尾 · 送达" };
  }
  const index = Math.min(WORLD_COUNT - 1, Math.floor((t - OPENING) / WORLD));
  const start = worldStart(index);
  return {
    kind: "world",
    index,
    local: t - start,
    start,
    duration: WORLD,
    name: `${WORLDS[index][0]} / ${WORLDS[index][1]}`,
  };
}

export function downbeats() {
  const beats = [];
  for (let t = 1; t <= DURATION; t += 2) beats.push(t);
  return beats;
}

export function isDownbeatTime(t, eps = 0.001) {
  const nearest = Math.round((t - 1) / 2) * 2 + 1;
  return Math.abs(t - nearest) < eps;
}
