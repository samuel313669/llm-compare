import { calcSinglePayoff } from "./payoff.js";

const decideFns = {
  tft: (_self, opp) => (opp.length === 0 ? "C" : opp[opp.length - 1]),
  ac: () => "C",
  ad: () => "D",
  grim: (_self, opp) => (opp.includes("D") ? "D" : "C"),
  tf2t: (_self, opp) => {
    const n = opp.length;
    if (n >= 2 && opp[n - 1] === "D" && opp[n - 2] === "D") return "D";
    return "C";
  },
  pavlov: (self, opp, payoff) => {
    if (self.length === 0) return "C";
    const myLast = self[self.length - 1];
    const oppLast = opp[opp.length - 1];
    const lastPay = calcSinglePayoff(myLast, oppLast, payoff);
    const highThresh = (payoff.R + payoff.P) / 2;
    const won = payoff.R > payoff.P ? lastPay >= highThresh : oppLast === "C";
    return won ? myLast : myLast === "C" ? "D" : "C";
  },
  random: (_self, _opp, _payoff, _round, rng, params) =>
    rng() < params.randomCoopProb ? "C" : "D",
  prober: (_self, opp, _payoff, roundIdx) => {
    const probeSeq = ["C", "D", "C", "C"];
    if (roundIdx < 4) return probeSeq[roundIdx];
    const foughtBack = opp.slice(0, 4).includes("D");
    if (foughtBack) return opp[opp.length - 1];
    return "D";
  },
};

export const STRATEGIES = [
  {
    id: "tft",
    name: "一报还一报",
    short: "TFT",
    enName: "Tit-for-Tat",
    tag: "友善强硬型",
    color: "#2563EB",
    tint: "#EFF6FF",
    summary: "首轮合作，此后复制对手上一轮实际行动。",
    ruleDetail:
      "阿克塞尔罗德锦标赛冠军策略：善良、可激怒、宽容、清晰。",
    strength: "零噪声下与合作者共赢，并及时止损。",
    weakness: "噪声下易陷入交替报复螺旋。",
  },
  {
    id: "ac",
    name: "永远合作",
    short: "ALLC",
    enName: "Always Cooperate",
    tag: "绝对利他型",
    color: "#059669",
    tint: "#ECFDF5",
    summary: "无论对手如何，始终合作。",
    ruleDetail: "理想主义基准：从不惩罚背叛。",
    strength: "与同类获最高合作收益。",
    weakness: "易被剥削者收割。",
  },
  {
    id: "ad",
    name: "永远背叛",
    short: "ALLD",
    enName: "Always Defect",
    tag: "掠夺剥削型",
    color: "#DC2626",
    tint: "#FEF2F2",
    summary: "始终背叛，追求单轮剥削。",
    ruleDetail: "单局纳什均衡：局部最优背叛。",
    strength: "温顺社会中迅速收割。",
    weakness: "同类相遇长期停留在 P。",
  },
  {
    id: "grim",
    name: "冷酷触发",
    short: "GRIM",
    enName: "Grim Trigger",
    tag: "绝不原谅型",
    color: "#7C3AED",
    tint: "#F5F3FF",
    summary: "遇一次背叛后永久反击。",
    ruleDetail: "弗里德曼触发器：一次失信，信任归零。",
    strength: "对试探者威慑力强。",
    weakness: "噪声下一次失误即锁死互背。",
  },
  {
    id: "tf2t",
    name: "宽容一报还一报",
    short: "TF2T",
    enName: "Tit-for-Two-Tats",
    tag: "宽容降噪型",
    color: "#0891B2",
    tint: "#ECFEFF",
    summary: "连续两轮背叛才反击，可原谅孤立失误。",
    ruleDetail: "TFT 的降噪升级版。",
    strength: "1%–10% 噪声下表现优异。",
    weakness: "无噪声时易被试探侦探白嫖。",
  },
  {
    id: "pavlov",
    name: "巴甫洛夫 / 赢留输变",
    short: "WSLS",
    enName: "Pavlov / WSLS",
    tag: "自适应反馈型",
    color: "#D97706",
    tint: "#FFFBEB",
    summary: "高回报维持动作，低回报则翻转。",
    ruleDetail: "Win-Stay Lose-Shift 反射学习。",
    strength: "能从互背僵局自动切回合作。",
    weakness: "对永远背叛会周期性失分。",
  },
  {
    id: "random",
    name: "随机摇摆",
    short: "RAND",
    enName: "Random",
    tag: "概率混沌型",
    color: "#64748B",
    tint: "#F1F5F9",
    summary: "按概率 P(C) 独立随机选择。",
    ruleDetail: "混沌对照与扰动源。",
    strength: "行为不可预测。",
    weakness: "难建长期信任。",
  },
  {
    id: "prober",
    name: "试探侦探",
    short: "PROBE",
    enName: "Prober / Detective",
    tag: "相机试探型",
    color: "#DB2777",
    tint: "#FDF2F8",
    summary: "前四轮 C,D,C,C 试探；反击则 TFT，否则 ALLD。",
    ruleDetail: "《信任的进化》经典侦探角色。",
    strength: "收割顺从者并与强者合作。",
    weakness: "遇冷酷触发两败俱伤。",
  },
];

for (const s of STRATEGIES) {
  s.decide = decideFns[s.id];
}

export const STRATEGY_MAP = Object.fromEntries(STRATEGIES.map((s) => [s.id, s]));

export const STRATEGY_IDS = STRATEGIES.map((s) => s.id);