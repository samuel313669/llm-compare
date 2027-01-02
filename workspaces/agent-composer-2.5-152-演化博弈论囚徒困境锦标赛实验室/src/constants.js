export const CLASSIC_PAYOFF = { R: 3, T: 5, P: 1, S: 0 };

export const COOPERATE = "C";
export const DEFECT = "D";

export const EVO_PRESETS = {
  peaceful: {
    name: "和平合作社会",
    weights: { tft: 30, ac: 25, tf2t: 20, pavlov: 15, grim: 10, ad: 0, random: 0, prober: 0 },
    mechanism: "eliminate",
    elimK: 5,
    mutation: 0,
    noise: 0,
    gens: 25,
    rounds: 25,
    payoff: { ...CLASSIC_PAYOFF },
  },
  invader: {
    name: "强盗入侵危机",
    weights: { tft: 20, ac: 45, tf2t: 5, pavlov: 5, grim: 5, ad: 14, random: 0, prober: 6 },
    mechanism: "eliminate",
    elimK: 6,
    mutation: 0,
    noise: 0,
    gens: 30,
    rounds: 25,
    payoff: { ...CLASSIC_PAYOFF },
  },
  noise_comeback: {
    name: "5% 噪声宽容逆袭",
    weights: { tft: 35, ac: 0, tf2t: 22, pavlov: 8, grim: 35, ad: 0, random: 0, prober: 0 },
    mechanism: "proportional",
    elimK: 6,
    mutation: 0,
    noise: 5,
    gens: 35,
    rounds: 40,
    payoff: { ...CLASSIC_PAYOFF },
  },
  temptation: {
    name: "高诱惑背叛狂潮",
    weights: { tft: 30, ac: 20, tf2t: 15, pavlov: 15, grim: 5, ad: 10, random: 0, prober: 5 },
    mechanism: "eliminate",
    elimK: 6,
    mutation: 0,
    noise: 0,
    gens: 25,
    rounds: 25,
    payoff: { R: 3, T: 8, P: 1, S: 0 },
  },
  balanced: {
    name: "八雄均衡混战",
    weights: { tft: 13, ac: 13, tf2t: 13, pavlov: 13, grim: 12, ad: 12, random: 12, prober: 12 },
    mechanism: "proportional",
    elimK: 5,
    mutation: 1,
    noise: 2,
    gens: 30,
    rounds: 30,
    payoff: { ...CLASSIC_PAYOFF },
  },
};