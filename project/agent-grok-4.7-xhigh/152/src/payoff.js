export function calcSinglePayoff(myAction, oppAction, payoff) {
  if (myAction === "C" && oppAction === "C") return payoff.R;
  if (myAction === "D" && oppAction === "C") return payoff.T;
  if (myAction === "C" && oppAction === "D") return payoff.S;
  return payoff.P;
}

export function validatePD(payoff) {
  const { R, T, P, S } = payoff;
  const orderOk = T > R && R > P && P > S;
  const repeatOk = 2 * R > T + S;
  const isPD = orderOk && repeatOk;

  const checks = [
    {
      id: "temptation",
      ok: T > R,
      formula: "T > R",
      detail: `背叛诱惑 ${T} 应高于合作奖励 ${R}`,
    },
    {
      id: "reward",
      ok: R > P,
      formula: "R > P",
      detail: `合作奖励 ${R} 应高于互背惩罚 ${P}`,
    },
    {
      id: "punish",
      ok: P > S,
      formula: "P > S",
      detail: `互背惩罚 ${P} 应高于被骗损失 ${S}`,
    },
    {
      id: "repeat",
      ok: repeatOk,
      formula: "2R > T + S",
      detail: `持续合作 ${2 * R} 应优于轮流剥削 ${T + S}`,
    },
  ];

  let hint = "当前矩阵满足重复囚徒困境：单轮背叛有利，长期合作仍优于轮流剥削。";
  if (!orderOk) {
    if (!(T > R)) hint = "T ≤ R：合作不再被背叛诱惑压制，结构已离开囚徒困境。";
    else if (!(R > P)) hint = "R ≤ P：互相合作并不优于互相背叛。";
    else hint = "P ≤ S：被骗损失不低于互背惩罚，更接近雪堆或和谐博弈。";
  } else if (!repeatOk) {
    hint = "2R ≤ T + S：轮流一报一还的平均收益不低于持续合作，长期互惠动机被削弱。";
  }

  return { orderOk, repeatOk, isPD, checks, hint };
}
