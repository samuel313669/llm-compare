export function calcSinglePayoff(actA, actB, payoff) {
  if (actA === "C" && actB === "C") return payoff.R;
  if (actA === "D" && actB === "C") return payoff.T;
  if (actA === "C" && actB === "D") return payoff.S;
  return payoff.P;
}

export function validatePD(p) {
  const validOrder = p.T > p.R && p.R > p.P && p.P > p.S;
  const validRepeat = 2 * p.R > p.T + p.S;
  const isPD = validOrder && validRepeat;
  let hint =
    "经典重复囚徒困境区：个人私利诱惑与长期集体合作存在典型张力。";
  if (!validOrder) {
    if (p.R >= p.T) {
      hint = "非囚徒困境：合作奖励 R ≥ 背叛诱惑 T，合作占绝对优势。";
    } else if (p.P <= p.S) {
      hint = "非囚徒困境：互背惩罚 P ≤ 被骗损失 S，接近雪堆博弈。";
    } else {
      hint = "序关系 T > R > P > S 未满足，结构已偏离标准囚徒困境。";
    }
  } else if (!validRepeat) {
    hint = "警告：2R ≤ T + S，轮流背叛-合作比持续合作更划算，长期合作动机瓦解。";
  }
  return { validOrder, validRepeat, isPD, hint };
}