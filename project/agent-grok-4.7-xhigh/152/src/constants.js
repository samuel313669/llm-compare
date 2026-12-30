export const CLASSIC_PAYOFF = Object.freeze({ R: 3, T: 5, P: 1, S: 0 });

export const COOPERATE = "C";
export const DEFECT = "D";

export const DEFAULT_POP = 120;

export const EVO_PRESETS = {
  peaceful: {
    id: "peaceful",
    name: "和平合作社会",
    blurb: "友善策略占优，合作者在低噪声环境中共生扩张。",
    weights: { tft: 28, ac: 22, ad: 0, grim: 10, tf2t: 18, pavlov: 14, random: 0, prober: 8 },
    mechanism: "proportional",
    elimK: 6,
    mutation: 0,
    noise: 0,
    gens: 28,
    rounds: 24,
    payoff: { R: 3, T: 5, P: 1, S: 0 },
  },
  invader: {
    id: "invader",
    name: "强盗入侵危机",
    blurb: "永远合作占多数时，永远背叛与试探侦探会迅速收割，随后被报复型策略压制。",
    weights: { tft: 18, ac: 42, ad: 16, grim: 6, tf2t: 4, pavlov: 4, random: 2, prober: 8 },
    mechanism: "eliminate",
    elimK: 8,
    mutation: 0,
    noise: 0,
    gens: 32,
    rounds: 24,
    payoff: { R: 3, T: 5, P: 1, S: 0 },
  },
  noise_comeback: {
    id: "noise_comeback",
    name: "5% 噪声宽容逆袭",
    blurb: "误传噪声让冷酷触发锁死互背；宽容一报还一报更能从偶然背叛中恢复。",
    weights: { tft: 30, ac: 0, ad: 0, grim: 34, tf2t: 24, pavlov: 12, random: 0, prober: 0 },
    mechanism: "proportional",
    elimK: 6,
    mutation: 0,
    noise: 5,
    gens: 36,
    rounds: 40,
    payoff: { R: 3, T: 5, P: 1, S: 0 },
  },
  temptation: {
    id: "temptation",
    name: "高诱惑背叛狂潮",
    blurb: "抬高单方背叛诱惑 T 后，剥削策略短期获利，长期仍受互惠策略约束。",
    weights: { tft: 26, ac: 18, ad: 14, grim: 8, tf2t: 12, pavlov: 12, random: 4, prober: 6 },
    mechanism: "eliminate",
    elimK: 7,
    mutation: 0.5,
    noise: 0,
    gens: 28,
    rounds: 24,
    payoff: { R: 3, T: 8, P: 1, S: 0 },
  },
};
