import { JOINT_IDS } from "./constants.js";

/** Lore + assembly DAG per joint (geometry builders live in index.html). */
export const JOINTS_META = {
  dovetail: {
    id: "dovetail",
    name: "燕尾榫",
    en: "Dovetail Joint",
    era: "河姆渡 · 明清",
    origin: "距今约 7000 年源流",
    traits: ["单轴防拉脱", "梯形自锁", "抗剪承重"],
    apps: "明清官皮箱、抽屉斗柜角接、大梁拉结构件",
    parts: [
      { id: "P0", puzzleDir: "+X", requires: [] },
      { id: "P1", puzzleDir: "-X", requires: ["P0"] },
    ],
  },
  crosslap: {
    id: "crosslap",
    name: "十字搭接榫",
    en: "Cross Lap Joint",
    era: "战国 · 汉唐架构",
    origin: "先秦木构建筑源流",
    traits: ["正交抗扭", "上下齐平", "双向承托"],
    apps: "中式窗棂格栅、桌案底枨交接、亭台井字梁架",
    parts: [
      { id: "P0", puzzleDir: "+X", requires: [] },
      { id: "P1", puzzleDir: "-Y", requires: ["P0"] },
    ],
  },
  miter3: {
    id: "miter3",
    name: "棕角榫",
    en: "Three-Way Miter Joint",
    era: "宋元 · 明清巅峰",
    origin: "明式方桌经典角接",
    traits: ["三向正交", "45°格角齐平", "暗榫双锁"],
    apps: "明式四面平霸王枨方桌、画案、罗汉床围子角接",
    parts: [
      { id: "P0", puzzleDir: "+Y", requires: [] },
      { id: "P1", puzzleDir: "+X", requires: ["P0"] },
      { id: "P2", puzzleDir: "+Z", requires: ["P0", "P1"] },
    ],
  },
  embracing: {
    id: "embracing",
    name: "抱肩榫",
    en: "Embracing Shoulder Joint",
    era: "明清盛期",
    origin: "明式有束腰桌案典范",
    traits: ["三件合抱", "45°斜肩贴合", "双道挂榫"],
    apps: "有束腰三弯腿条案、清代雕花八仙桌、供桌腿牙交接",
    parts: [
      { id: "P0", puzzleDir: "+Y", requires: [] },
      { id: "P2", puzzleDir: "-X", requires: ["P0"] },
      { id: "P1", puzzleDir: "-Y", requires: ["P0", "P2"] },
    ],
  },
  inserted: {
    id: "inserted",
    name: "插肩榫",
    en: "Inserted Shoulder Joint",
    era: "宋式 · 明代条案",
    origin: "无束腰案形家具绝技",
    traits: ["尖楔斜插", "越压越紧", "T形暗锁"],
    apps: "明式夹头榫变体翘头案、无束腰平头案腿牙结合",
    parts: [
      { id: "P0", puzzleDir: "+Y", requires: [] },
      { id: "P1", puzzleDir: "-Y", requires: ["P0"] },
    ],
  },
  kongming6: {
    id: "kongming6",
    name: "六柱孔明锁",
    en: "Six-Piece Kongming Lock",
    era: "春秋 · 汉末三国",
    origin: "鲁班锁六柱互锁经典",
    traits: ["六柱正交", "无钉无胶", "唯一拆装序列"],
    apps: "传统建筑斗拱互承缩微、益智三维力学锁具、木构精密互锁机构",
    parts: [
      { id: "Z1", puzzleDir: "-Z", requires: [] },
      { id: "Y2", puzzleDir: "-X", requires: ["Z1"] },
      { id: "X1", puzzleDir: "+Z", requires: ["Z1", "Y2"] },
      { id: "Y1", puzzleDir: "-X", requires: ["Z1", "Y2", "X1"] },
      { id: "Z2", puzzleDir: "-Y", requires: ["Z1", "Y2", "X1", "Y1"] },
      { id: "X2", puzzleDir: "+X", requires: ["Z1", "Y2", "X1", "Y1", "Z2"] },
    ],
  },
};

export function getJointMeta(jointId) {
  return JOINTS_META[jointId] ?? null;
}

export function listJointPartSpecs(jointId) {
  const j = getJointMeta(jointId);
  if (!j) return [];
  return j.parts.map((p) => ({ ...p, jointId }));
}

export function assertRegistryComplete() {
  for (const id of JOINT_IDS) {
    const m = JOINTS_META[id];
    if (!m || !m.name || !m.era || !m.traits?.length || !m.parts?.length) {
      throw new Error(`Incomplete joint meta: ${id}`);
    }
    for (const p of m.parts) {
      if (!p.id || !p.puzzleDir) throw new Error(`Bad part in ${id}`);
    }
  }
}