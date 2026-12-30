import { calcSinglePayoff } from "./payoff.js";

function last(arr) {
  return arr.length ? arr[arr.length - 1] : null;
}

const decide = {
  tft(_self, opp) {
    return opp.length === 0 ? "C" : last(opp);
  },
  ac() {
    return "C";
  },
  ad() {
    return "D";
  },
  grim(_self, opp) {
    return opp.includes("D") ? "D" : "C";
  },
  tf2t(_self, opp) {
    const n = opp.length;
    if (n >= 2 && opp[n - 1] === "D" && opp[n - 2] === "D") return "D";
    return "C";
  },
  pavlov(self, opp, payoff) {
    if (self.length === 0) return "C";
    const myLast = last(self);
    const oppLast = last(opp);
    const score = calcSinglePayoff(myLast, oppLast, payoff);
    const won = score === payoff.R || score === payoff.T;
    return won ? myLast : myLast === "C" ? "D" : "C";
  },
  random(_self, _opp, _payoff, _round, rng, params) {
    const p = params && Number.isFinite(params.randomCoopProb) ? params.randomCoopProb : 0.5;
    return rng() < p ? "C" : "D";
  },
  prober(self, opp, _payoff, roundIdx) {
    const probe = ["C", "D", "C", "C"];
    if (roundIdx < 4) return probe[roundIdx];
    const retaliated = opp.slice(0, 4).includes("D");
    if (retaliated) return last(opp);
    return "D";
  },
  human(_self, _opp, _payoff, _round, _rng, params) {
    return params && params.humanAction === "D" ? "D" : "C";
  },
};

export const STRATEGIES = [
  {
    id: "tft",
    name: "一报还一报",
    short: "TFT",
    enName: "Tit-for-Tat",
    tag: "友善可激怒",
    color: "#1d4ed8",
    tint: "#dbeafe",
    summary: "首轮合作，此后复制对手上一轮的实际行动。",
    ruleDetail:
      "阿克塞尔罗德锦标赛冠军：善良、可激怒、宽容、清晰。从不先背叛，但会立刻回敬一次背叛。",
    strength: "与合作者互惠共赢，也能及时止损。",
    weakness: "噪声下一次误传就可能引爆交替报复。",
  },
  {
    id: "ac",
    name: "永远合作",
    short: "ALLC",
    enName: "Always Cooperate",
    tag: "绝对利他",
    color: "#047857",
    tint: "#d1fae5",
    summary: "无论对手如何行动，始终选择合作。",
    ruleDetail: "理想主义基准策略。它从不惩罚背叛，因此在剥削者面前极为脆弱。",
    strength: "同类相遇时拿到最高合作收益 R。",
    weakness: "会被永远背叛与试探侦探持续收割。",
  },
  {
    id: "ad",
    name: "永远背叛",
    short: "ALLD",
    enName: "Always Defect",
    tag: "掠夺剥削",
    color: "#b91c1c",
    tint: "#fee2e2",
    summary: "每一轮都背叛，追求单轮诱惑收益 T。",
    ruleDetail: "单次囚徒困境的占优策略。在温顺种群中短期称霸，同类相遇则长期停在惩罚 P。",
    strength: "专吃无条件合作者。",
    weakness: "无法与报复型策略建立互惠。",
  },
  {
    id: "grim",
    name: "冷酷触发",
    short: "GRIM",
    enName: "Grim Trigger",
    tag: "绝不原谅",
    color: "#6d28d9",
    tint: "#ede9fe",
    summary: "开局合作；一旦观察到对手背叛，此后永久反击。",
    ruleDetail: "冷酷触发器把一次失信视为不可修复。威慑力强，但对噪声极度敏感。",
    strength: "能吓阻试探，并与始终合作者稳定互惠。",
    weakness: "5% 噪声下一次误传就会锁死互背。",
  },
  {
    id: "tf2t",
    name: "宽容一报还一报",
    short: "TF2T",
    enName: "Tit-for-Two-Tats",
    tag: "宽容降噪",
    color: "#0e7490",
    tint: "#cffafe",
    summary: "只有连续两轮观察到背叛才报复，孤立失误会被原谅。",
    ruleDetail: "TFT 的降噪升级。它能从偶然误传中恢复合作，但也可能被试探者占便宜。",
    strength: "低到中等噪声下往往优于严格 TFT。",
    weakness: "零噪声时可能被侦探策略白嫖。",
  },
  {
    id: "pavlov",
    name: "巴甫洛夫 / 赢留输变",
    short: "WSLS",
    enName: "Pavlov / WSLS",
    tag: "反馈学习",
    color: "#b45309",
    tint: "#fef3c7",
    summary: "上一轮拿到 R 或 T 则维持原动作，拿到 P 或 S 则翻转。",
    ruleDetail: "Win-Stay Lose-Shift。互惠成功就坚持，吃亏或互损就改弦更张。",
    strength: "能从互相背叛的僵局中自行切回合作。",
    weakness: "面对永远背叛会周期性失分。",
  },
  {
    id: "random",
    name: "随机摇摆",
    short: "RAND",
    enName: "Random",
    tag: "概率扰动",
    color: "#475569",
    tint: "#e2e8f0",
    summary: "按可调合作概率独立随机选择合作或背叛。",
    ruleDetail: "作为混沌对照。它不记忆历史，因此很难建立可预期的信任。",
    strength: "行为不可预测，可扰动确定性策略。",
    weakness: "平均表现通常落后于互惠策略。",
  },
  {
    id: "prober",
    name: "试探侦探",
    short: "PROBE",
    enName: "Prober / Detective",
    tag: "相机试探",
    color: "#be185d",
    tint: "#fce7f3",
    summary: "前四轮按合作、背叛、合作、合作试探；对手反击则改为一报还一报，否则转为永远背叛。",
    ruleDetail:
      "《信任的进化》中的侦探角色。它先摸清对手是否会还手，再决定合作还是剥削。",
    strength: "收割顺从者，同时避免与强硬对手长期对耗。",
    weakness: "遇到冷酷触发会因试探中的背叛而两败俱伤。",
  },
];

for (const strategy of STRATEGIES) {
  strategy.decide = decide[strategy.id];
}

export const HUMAN_STRATEGY = {
  id: "human",
  name: "实验室访客",
  short: "YOU",
  enName: "Human",
  tag: "亲自下场",
  color: "#0f766e",
  tint: "#ccfbf1",
  summary: "由你在每一轮亲自选择合作或背叛。",
  ruleDetail: "人机对战模式。AI 仍按自身规则行动，噪声仍可能翻转双方意图。",
  strength: "可亲手试验报复、宽恕与试探。",
  weakness: "需要逐轮做出选择。",
  decide: decide.human,
};

export const STRATEGY_MAP = Object.fromEntries(
  [...STRATEGIES, HUMAN_STRATEGY].map((s) => [s.id, s])
);

export const STRATEGY_IDS = STRATEGIES.map((s) => s.id);

export function getStrategy(id) {
  const found = STRATEGY_MAP[id];
  if (!found) throw new Error(`Unknown strategy: ${id}`);
  return found;
}
