export const MACRO_CONST = {
  gStar: 20.0,
  tauStar: 20.0,
  gPot: 2.5,
  uStar: 4.5,
  piStar: 2.0,
  rStar: 1.5,
  iStar: 3.5,
  rrrStar: 10.0,
  cdRatio: 0.12,
  baseExcess: 0.03,
  historyMax: 80,
};

export const MICRO_PRESETS = {
  baseline: {
    name: "基准均衡",
    a: 100,
    b: 1.0,
    c: 0,
    d: 1.0,
    pcMode: "none",
    pcPrice: 50,
    tax: 0,
    note: "自由竞争基准：需求与供给弹性均为 1.00，买卖双方若遇从量税将各承担 50%。",
  },
  necessity: {
    name: "必需品(胰岛素)",
    a: 72,
    b: 0.35,
    c: -10,
    d: 1.15,
    pcMode: "none",
    pcPrice: 50,
    tax: 20,
    note: "必需品需求缺乏弹性（陡峭 D 曲线），从量税负担大部分转嫁给消费者。",
  },
  luxury: {
    name: "奢侈品(游艇)",
    a: 132,
    b: 2.0,
    c: -5,
    d: 0.85,
    pcMode: "none",
    pcPrice: 50,
    tax: 18,
    note: "奢侈品需求富有弹性（平缓 D 曲线），征税后生产者承担更大份额且销量显著萎缩。",
  },
  agriculture: {
    name: "农产品(托底)",
    a: 108,
    b: 1.0,
    c: 28,
    d: 0.38,
    pcMode: "floor",
    pcPrice: 72,
    tax: 0,
    note: "短期农产品供给缺乏弹性；最低收购价高于均衡价将引发明显过剩库存与无谓损失。",
  },
  housing: {
    name: "住房市场(限租)",
    a: 118,
    b: 0.85,
    c: 16,
    d: 0.36,
    pcMode: "ceiling",
    pcPrice: 56,
    tax: 0,
    note: "住房供给短期刚性；租金上限低于市场均衡价导致长期住房短缺与配给摩擦。",
  },
};

export const MACRO_SHOCKS = {
  oil: {
    label: "石油危机",
    apply(m) {
      m.shockSupply += 6.2;
      m.shockDemand -= 2.4;
      m.shockTfp -= 1.4;
    },
  },
  tech: {
    label: "科技繁荣",
    apply(m) {
      m.shockTfp += 2.8;
      m.shockDemand += 1.5;
      m.shockSupply -= 1.4;
    },
  },
  pandemic: {
    label: "疫情衰退",
    apply(m) {
      m.shockDemand -= 5.6;
      m.shockSupply += 1.1;
      m.shockCredit += 1.8;
    },
  },
  credit: {
    label: "信贷紧缩",
    apply(m) {
      m.shockCredit += 4.2;
      m.shockDemand -= 2.4;
    },
  },
};

export const MICRO_SHOCKS = {
  "demand-up": { label: "消费热潮", da: 12, dc: 0 },
  "demand-down": { label: "需求萎缩", da: -12, dc: 0 },
  "cost-up": { label: "成本飙升", da: 0, dc: -10 },
  "tech-up": { label: "工艺进步", da: 0, dc: 10 },
};
