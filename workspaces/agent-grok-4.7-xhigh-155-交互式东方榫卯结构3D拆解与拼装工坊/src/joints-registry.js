import { JOINT_IDS } from "./constants.js";

/** Lore + assembly DAG per joint (geometry builders live in index.html). */
export const JOINTS_META = {
  dovetail: {
    id: "dovetail",
    name: "燕尾榫",
    en: "Dovetail Joint",
    era: "河姆渡 · 明清",
    origin: "距今约七千年木作源流",
    traits: ["单轴防拉脱", "梯形自锁", "抗剪承重"],
    apps: "明清官皮箱、抽屉斗柜角接、大木梁架拉结",
    desc: "榫头外宽内窄如燕尾，卯口与之阴吻合。沿拉力方向宽头被窄颈锁死，仅能沿无阻挡的侧向滑槽退出。",
    parts: [
      { id: "P0", name: "燕尾卯槽座", puzzleDir: "+X", requires: [] },
      { id: "P1", name: "燕尾梯形公件", puzzleDir: "-X", requires: ["P0"] },
    ],
  },
  crosslap: {
    id: "crosslap",
    name: "十字搭接榫",
    en: "Cross Lap Joint",
    era: "战国 · 汉唐架构",
    origin: "先秦木构井字梁架源流",
    traits: ["正交抗扭", "上下齐平", "双向承托"],
    apps: "窗棂格栅、桌案底枨、亭台井字梁交接",
    desc: "两根等厚方木在正中各剔半厚方槽，正交扣合后上下两面完全齐平，槽肩四壁共同抵抗剪切与扭转。",
    parts: [
      { id: "P0", name: "下卧半槽横木", puzzleDir: "+X", requires: [] },
      { id: "P1", name: "上扣半槽横木", puzzleDir: "-Y", requires: ["P0"] },
    ],
  },
  miter3: {
    id: "miter3",
    name: "棕角榫",
    en: "Three-Way Miter Joint",
    era: "宋元 · 明清巅峰",
    origin: "明式方桌经典三向角接",
    traits: ["三向正交", "四十五度格角", "暗榫双锁"],
    apps: "明式霸王枨方桌、画案、罗汉床围子角接",
    desc: "立腿与两根横枨外表以四十五度格角齐平相接，内部暗藏上下错位双榫与对应卯眼，兼顾隐蔽与三轴锁固。",
    parts: [
      { id: "P0", name: "棕角立腿主柱", puzzleDir: "+Y", requires: [] },
      { id: "P1", name: "左横枨下暗榫", puzzleDir: "+X", requires: ["P0"] },
      { id: "P2", name: "后横枨上锁榫", puzzleDir: "+Z", requires: ["P0", "P1"] },
    ],
  },
  embracing: {
    id: "embracing",
    name: "抱肩榫",
    en: "Embracing Shoulder Joint",
    era: "明清盛期",
    origin: "明式有束腰桌案典范",
    traits: ["三件合抱", "斜肩贴合", "双道挂榫"],
    apps: "有束腰条案、雕花八仙桌、供桌腿牙交接",
    desc: "立腿削出斜肩与双卯，牙条以双道挂榫推入合抱，束腰再自上方压入锁口，三件互相咬紧以防拔脱。",
    parts: [
      { id: "P0", name: "抱肩立腿", puzzleDir: "+Y", requires: [] },
      { id: "P2", name: "双挂榫牙条", puzzleDir: "-X", requires: ["P0"] },
      { id: "P1", name: "压牙束腰", puzzleDir: "-Y", requires: ["P0", "P2"] },
    ],
  },
  inserted: {
    id: "inserted",
    name: "插肩榫",
    en: "Inserted Shoulder Joint",
    era: "宋式 · 明代条案",
    origin: "无束腰案形家具绝技",
    traits: ["尖楔斜插", "越压越紧", "丁字暗锁"],
    apps: "明式翘头案、无束腰平头案腿牙结合",
    desc: "腿足侧面斜削留槽，牙条削出对应尖楔并暗藏丁字榫。上部荷重下压时斜面愈嵌愈紧，兼具抗拉与抗晃。",
    parts: [
      { id: "P0", name: "斜削槽口腿足", puzzleDir: "+Y", requires: [] },
      { id: "P1", name: "尖楔插肩牙条", puzzleDir: "-Y", requires: ["P0"] },
    ],
  },
  kongming6: {
    id: "kongming6",
    name: "六柱孔明锁",
    en: "Six-Piece Kongming Lock",
    era: "春秋 · 汉末三国",
    origin: "鲁班锁六柱互锁经典",
    traits: ["六柱正交", "无钉无胶", "唯一拆装序列"],
    apps: "斗拱互承缩微、益智三维锁具、木构精密互锁机构",
    desc: "六根方柱按三向正交剔出精密缺口，合拢后内部满嵌。唯有按既定先后与轴向逐级解锁，锁心柱须最后插入。",
    parts: [
      { id: "Z1", name: "一号托盘立柱", puzzleDir: "-Z", requires: [] },
      { id: "X1", name: "二号横梁舌榫", puzzleDir: "+X", requires: ["Z1"] },
      { id: "Y2", name: "三号侧偏立柱", puzzleDir: "-Z", requires: ["Z1", "X1"] },
      { id: "Z2", name: "四号对侧立柱", puzzleDir: "-Y", requires: ["Z1", "X1", "Y2"] },
      { id: "Y1", name: "五号Y形锁柱", puzzleDir: "-Z", requires: ["Z1", "X1", "Y2", "Z2"] },
      { id: "X2", name: "六号锁心钥匙", puzzleDir: "+X", requires: ["Z1", "X1", "Y2", "Z2", "Y1"] },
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
    if (!m || !m.name || !m.era || !m.traits?.length || !m.parts?.length || !m.apps || !m.desc) {
      throw new Error(`Incomplete joint meta: ${id}`);
    }
    for (const p of m.parts) {
      if (!p.id || !p.puzzleDir || !Array.isArray(p.requires)) {
        throw new Error(`Bad part in ${id}`);
      }
    }
  }
}
