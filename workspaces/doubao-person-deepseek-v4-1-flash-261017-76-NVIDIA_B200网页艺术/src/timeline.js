import { clamp, lerp } from "./util.js";

/**
 * Eight weaves, twenty-four screens. Screens are expressed in 100vh units.
 * Time weights define the non-uniform pacing of the export film; every
 * chapter keeps a strictly positive scroll speed.
 */
export const CHAPTERS = [
  {
    id: "seam",
    no: "00",
    title: "合缝",
    en: "THE SEAM",
    screens: 3.0,
    weight: 0.105,
    hint: "拖动旋转 · E 拆开 / 合拢 · 光标是一束探针",
  },
  {
    id: "city",
    no: "01",
    title: "夜城",
    en: "DIE, AFTER DARK",
    screens: 3.0,
    weight: 0.12,
    hint: "移动光标照亮街区 · 点击或按空格放出一束光",
  },
  {
    id: "compute",
    no: "02",
    title: "深算",
    en: "INTO THE UNITS",
    screens: 3.0,
    weight: 0.11,
    hint: "移动光标扰动阵列 · 点击或按空格分派任务",
  },
  {
    id: "flow",
    no: "03",
    title: "流光",
    en: "DATA RIVER",
    screens: 2.5,
    weight: 0.105,
    hint: "左右拖动调节供流 · 按 F 切换 供流 / 断流",
  },
  {
    id: "precision",
    no: "04",
    title: "刻度",
    en: "THE MEASURE",
    screens: 2.5,
    weight: 0.11,
    hint: "左右拖动改变位宽 · 按 B 逐块校准",
  },
  {
    id: "loom",
    no: "05",
    title: "织机",
    en: "TENSOR LOOM",
    screens: 3.0,
    weight: 0.14,
    hint: "左右拖动引梭 · 点击或按空格织一匹",
  },
  {
    id: "scale",
    no: "06",
    title: "升维",
    en: "FROM DIE TO HALL",
    screens: 4.0,
    weight: 0.195,
    hint: "拖动环视 · 按 G 切换 通电供冷 / 待机",
  },
  {
    id: "return",
    no: "07",
    title: "归缝",
    en: "RETURN",
    screens: 3.0,
    weight: 0.115,
    hint: "",
  },
];

const totalWeight = CHAPTERS.reduce((sum, c) => sum + c.weight, 0);
CHAPTERS.forEach((c) => {
  c.weight /= totalWeight;
});

let cursor = 0;
export const TOTAL_SCREENS = CHAPTERS.reduce((sum, c) => sum + c.screens, 0);

CHAPTERS.forEach((c, index) => {
  c.index = index;
  c.start = cursor / TOTAL_SCREENS;
  cursor += c.screens;
  c.end = cursor / TOTAL_SCREENS;
  c.screenStart = index === 0 ? 0 : CHAPTERS[index - 1].screenStart + CHAPTERS[index - 1].screens;
  c.screenEnd = c.screenStart + c.screens;
});

export const FINAL_START = CHAPTERS[CHAPTERS.length - 1].start;
export const EXPORT_DURATION = 56; // seconds, under the 70 s ceiling

export function chapterAt(progress) {
  const p = clamp(progress, 0, 0.9999999);
  const index = CHAPTERS.findIndex((c) => p >= c.start && p < c.end);
  const safeIndex = index < 0 ? CHAPTERS.length - 1 : index;
  const chapter = CHAPTERS[safeIndex];
  const local = clamp((progress - chapter.start) / (chapter.end - chapter.start), 0, 1);
  return {
    index: safeIndex,
    chapter,
    start: chapter.start,
    end: chapter.end,
    local,
    rawProgress: progress,
  };
}

export function progressForChapter(index, local = 0) {
  const c = CHAPTERS[clamp(index, 0, CHAPTERS.length - 1)];
  return lerp(c.start, c.end, clamp(local, 0, 1));
}

/** Monotonic chapter-weighted pacing: each chapter gets its own scroll speed. */
export function progressAtExportTime(time) {
  const u = clamp(time / EXPORT_DURATION, 0, 1);
  let acc = 0;
  for (let i = 0; i < CHAPTERS.length; i++) {
    const c = CHAPTERS[i];
    if (u <= acc + c.weight || i === CHAPTERS.length - 1) {
      const localU = clamp((u - acc) / c.weight, 0, 1);
      return lerp(c.start, c.end, localU);
    }
    acc += c.weight;
  }
  return 1;
}

export function exportTimeForProgress(progress) {
  const p = clamp(progress, 0, 1);
  const { index, local } = chapterAt(p);
  let acc = 0;
  for (let i = 0; i < index; i++) acc += CHAPTERS[i].weight;
  return (acc + CHAPTERS[index].weight * local) * EXPORT_DURATION;
}

export function getChapterHint(chapter) {
  return chapter.hint || "";
}