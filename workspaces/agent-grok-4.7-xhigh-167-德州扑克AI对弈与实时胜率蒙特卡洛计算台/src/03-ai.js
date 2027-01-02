(function (global) {
  "use strict";

  const H = global.HoldemEQ;
  const C = H.Cards;
  const E = H.Evaluator;
  const NUM_SEATS = 6;

  const AI_PERSONAS = [
    { id: "tag", name: "林深", badge: "TAG", style: "紧凶", color: "#4dd6ff", blurb: "严选起手，击中后施压" },
    { id: "lag", name: "阿豪", badge: "LAG", style: "松凶", color: "#ff9d4d", blurb: "宽范围入池，位置持续施压" },
    { id: "station", name: "老周", badge: "STA", style: "跟注站", color: "#c4a1ff", blurb: "爱看牌，很少主动弃或加" },
    { id: "rock", name: "石岩", badge: "ROCK", style: "岩石", color: "#8fa3c4", blurb: "极度保守，只打超强牌" },
    { id: "bluffer", name: "狂风", badge: "MAN", style: "诈唬狂", color: "#ff5b8a", blurb: "高频施压与河牌诈唬" },
  ];

  function holeRankScore(hole) {
    if (!hole || hole.length < 2) return 0;
    const r1 = C.rankOf(hole[0]);
    const r2 = C.rankOf(hole[1]);
    const hi = Math.max(r1, r2);
    const lo = Math.min(r1, r2);
    const pair = r1 === r2;
    const suited = C.suitOf(hole[0]) === C.suitOf(hole[1]);
    const gap = hi - lo;
    let s = 0.18 + hi / 28 + lo / 50;
    if (pair) s = 0.48 + hi / 26;
    if (suited) s += 0.07;
    if (!pair && gap === 1) s += 0.05;
    else if (!pair && gap === 2) s += 0.025;
    if (!pair && hi === 12) s += 0.06;
    if (!pair && hi >= 10 && lo >= 8) s += 0.05;
    if (!pair && hi <= 6 && lo <= 4 && !suited) s -= 0.08;
    return Math.max(0.02, Math.min(1, s));
  }

  function madeHandScore(hole, board) {
    if (!board || board.length < 3) return holeRankScore(hole);
    const ev = E.evaluateBest(hole.concat(board));
    const tier = [0.12, 0.36, 0.5, 0.6, 0.7, 0.78, 0.88, 0.95, 0.98, 1][ev.cat] || 0.12;
    let s = tier + ((ev.kickers[0] || 0) / 13) * 0.08;
    const pocket = C.rankOf(hole[0]) === C.rankOf(hole[1]);
    if (pocket && ev.cat >= 1) s = Math.max(s, 0.5 + C.rankOf(hole[0]) / 22);
    return Math.max(0.02, Math.min(1, s));
  }

  function detectDraws(hole, board) {
    const all = hole.concat(board || []);
    const suitCount = [0, 0, 0, 0];
    const rankSeen = new Array(13).fill(false);
    for (let i = 0; i < all.length; i++) {
      suitCount[C.suitOf(all[i])]++;
      rankSeen[C.rankOf(all[i])] = true;
    }
    const flushDraw = suitCount.some(function (n) {
      return n === 4;
    });
    const flushMade = suitCount.some(function (n) {
      return n >= 5;
    });
    let straightDraw = false;
    const ranks = [];
    if (rankSeen[12]) ranks.push(-1);
    for (let r = 0; r < 13; r++) if (rankSeen[r]) ranks.push(r);
    ranks.sort(function (a, b) {
      return a - b;
    });
    for (let i = 0; i < ranks.length; i++) {
      let span = 1;
      for (let j = i + 1; j < ranks.length; j++) {
        if (ranks[j] - ranks[i] <= 4) span++;
      }
      if (span >= 4) straightDraw = true;
    }
    return { flushDraw: flushDraw && !flushMade, flushMade: flushMade, straightDraw: straightDraw };
  }

  function potOdds(state, seat) {
    const p = state.players[seat];
    const toCall = Math.max(0, state.currentBet - p.betThisStreet);
    if (toCall <= 0) return 0;
    return toCall / (state.potTotal + toCall);
  }

  function spr(state, seat) {
    const p = state.players[seat];
    return p.chips / Math.max(1, state.potTotal);
  }

  function positionScore(state, seat) {
    const btn = state.button;
    const dist = (seat - btn + NUM_SEATS) % NUM_SEATS;
    if (dist === 0) return 1.16;
    if (dist === 5) return 1.1;
    if (dist === 4) return 1.04;
    if (dist === 1) return 0.9;
    if (dist === 2) return 0.94;
    return 0.86;
  }

  function countLimpers(state) {
    return state.players.filter(function (p) {
      return p.inHand && !p.folded && p.totalCommitted > 0 && p.betThisStreet === state.cfg.bigBlind && p.seat !== state.bbSeat;
    }).length;
  }

  function pickLegal(legal, list) {
    for (let i = 0; i < list.length; i++) {
      if (legal.indexOf(list[i]) >= 0) return list[i];
    }
    return legal[0] || "fold";
  }

  function raiseAmount(engine, seat, frac) {
    const b = engine.getRaiseBounds(seat);
    const state = engine.getState();
    const p = state.players[seat];
    const toCall = b.toCall;
    const potAfterCall = state.potTotal + toCall;
    const bb = state.cfg.bigBlind || 10;
    let target;
    if (state.street === "preflop") {
      if (state.currentBet <= bb) target = Math.round(bb * (2.3 + frac * 1.2));
      else target = Math.round(state.currentBet * (2.3 + frac * 0.7));
    } else if (state.currentBet === 0) {
      target = Math.max(b.minTo, Math.round(Math.max(bb, state.potTotal * frac)));
    } else {
      target = Math.round(p.betThisStreet + toCall + potAfterCall * Math.min(1, frac));
    }
    if (target < b.minTo) target = b.minTo;
    if (target > b.maxTo) target = b.maxTo;
    return target;
  }

  function decideAI(engine, seat) {
    const state = engine.getState();
    const persona = state.players[seat].aiPersona;
    if (!persona) return { action: "check", reason: "无 AI 配置", tag: "观望", persona: "" };
    const legal = engine.getLegalActions(seat);
    const p = state.players[seat];
    const board = state.board;
    const pre = holeRankScore(p.hole);
    const made = madeHandScore(p.hole, board);
    const draws = detectDraws(p.hole, board);
    const drawBonus = (draws.flushDraw ? 0.12 : 0) + (draws.straightDraw ? 0.08 : 0);
    const odds = potOdds(state, seat);
    const pos = positionScore(state, seat);
    const stackSpr = spr(state, seat);
    const toCall = Math.max(0, state.currentBet - p.betThisStreet);
    const facing = toCall > 0;
    const street = state.street;
    const id = persona.id;
    const rng = typeof state.rng === "function" ? state.rng : Math.random;
    const noise = (rng() - 0.5) * 0.04;
    const strength = Math.max(0, Math.min(1, (street === "preflop" ? pre : made + drawBonus) * (0.92 + pos * 0.08) + noise));

    let action = "check";
    let amount = null;
    let tag = "观望";
    let reason = "";

    const openThresh = { tag: 0.58, lag: 0.4, station: 0.46, rock: 0.74, bluffer: 0.34 }[id];
    const callThresh = { tag: 0.5, lag: 0.38, station: 0.26, rock: 0.68, bluffer: 0.3 }[id];
    const valueThresh = { tag: 0.64, lag: 0.58, station: 0.78, rock: 0.8, bluffer: 0.62 }[id];
    const posAdj = (pos - 1) * 0.12;

    if (street === "preflop") {
      const premium = pre >= 0.82;
      const strong = pre >= openThresh[id] - posAdj;
      if (!facing || state.currentBet <= state.cfg.bigBlind) {
        if (id === "rock") {
          if (premium) {
            action = pickLegal(legal, ["raise", "bet", "allin", "call", "check"]);
            tag = "价值";
            amount = raiseAmount(engine, seat, 0.9);
            reason = "岩石仅用超强起手开池，评分 " + (pre * 100).toFixed(0);
          } else if (!facing) {
            action = pickLegal(legal, ["check", "fold"]);
            tag = "过牌";
            reason = "岩石放弃边缘起手，评分 " + (pre * 100).toFixed(0);
          } else if (pre >= 0.7 && toCall <= state.cfg.bigBlind) {
            action = pickLegal(legal, ["call", "fold"]);
            tag = "跟注";
            reason = "岩石仅在便宜时看强牌";
          } else {
            action = pickLegal(legal, ["fold", "check"]);
            tag = "弃牌";
            reason = "岩石弃掉非顶级起手";
          }
        } else if (id === "station") {
          if (pre >= 0.7) {
            action = pickLegal(legal, ["raise", "call", "check"]);
            tag = pre >= 0.7 && legal.indexOf("raise") >= 0 ? "加注" : "跟注";
            amount = raiseAmount(engine, seat, 0.6);
            reason = "跟注站拿到强起手才主动投入";
          } else if (pre >= 0.34 || !facing) {
            action = pickLegal(legal, facing ? ["call", "check", "fold"] : ["check", "call"]);
            tag = facing ? "跟注" : "过牌";
            reason = "跟注站倾向便宜看翻牌，评分 " + (pre * 100).toFixed(0);
          } else {
            action = pickLegal(legal, ["fold", "check"]);
            tag = "弃牌";
            reason = "跟注站面对加注放弃过弱起手";
          }
        } else if (strong || (id === "lag" && pos > 1.05 && pre >= 0.36) || (id === "bluffer" && pre >= 0.32)) {
          action = pickLegal(legal, ["raise", "bet", "call", "check"]);
          tag = id === "lag" && pos > 1.05 ? "偷盲" : id === "bluffer" ? "施压" : "加注";
          amount = raiseAmount(engine, seat, id === "bluffer" ? 0.85 : id === "lag" ? 0.7 : 0.75);
          reason = persona.style + "按位置开池，评分 " + (pre * 100).toFixed(0) + "，位置系数 " + pos.toFixed(2);
        } else if (facing && pre >= callThresh[id] && toCall <= state.cfg.bigBlind * (id === "lag" ? 3 : 2)) {
          action = pickLegal(legal, ["call", "fold"]);
          tag = "跟注";
          reason = persona.style + "用可玩起手跟注，底池赔率 " + (odds * 100).toFixed(0) + "%";
        } else if (!facing) {
          action = pickLegal(legal, ["check", "fold"]);
          tag = "过牌";
          reason = persona.style + "选择过牌看翻牌";
        } else {
          action = pickLegal(legal, ["fold", "check"]);
          tag = "弃牌";
          reason = persona.style + "起手不足，评分 " + (pre * 100).toFixed(0);
        }
      } else {
        if (premium || (id === "bluffer" && pre >= 0.55 && rng() < 0.45) || (id === "lag" && pre >= 0.72)) {
          action = pickLegal(legal, ["raise", "allin", "call", "fold"]);
          tag = premium ? "3Bet" : "再加注";
          amount = raiseAmount(engine, seat, 1.0);
          reason = persona.style + "面对加注选择再施压，评分 " + (pre * 100).toFixed(0);
        } else if (pre >= callThresh[id] - (id === "station" ? 0.08 : 0) && (id === "station" || odds < pre * 0.7 || toCall <= state.cfg.bigBlind * 2)) {
          action = pickLegal(legal, ["call", "allin", "fold"]);
          tag = "跟注";
          reason = persona.style + "跟注继续，赔率 " + (odds * 100).toFixed(0) + "% / 评分 " + (pre * 100).toFixed(0);
        } else if (id === "station" && pre >= 0.3 && toCall <= state.potTotal * 0.45) {
          action = pickLegal(legal, ["call", "fold"]);
          tag = "跟注";
          reason = "跟注站继续看牌";
        } else {
          action = pickLegal(legal, ["fold", "check", "call"]);
          tag = "弃牌";
          reason = persona.style + "面对加注弃牌，评分 " + (pre * 100).toFixed(0);
        }
      }
    } else {
      const madeStrong = made >= valueThresh[id];
      const drawy = draws.flushDraw || draws.straightDraw;
      const lastAggro = state.lastAggressor === seat;
      if (!facing) {
        if (madeStrong) {
          action = pickLegal(legal, ["bet", "raise", "allin", "check"]);
          tag = "价值";
          amount = raiseAmount(engine, seat, id === "rock" ? 0.55 : id === "station" ? 0.4 : 0.7);
          reason = persona.style + "成牌价值下注，牌力 " + (made * 100).toFixed(0) + "%，SPR " + stackSpr.toFixed(1);
        } else if (id === "lag" && (lastAggro || pos > 1.05) && (made >= 0.34 || drawy)) {
          action = pickLegal(legal, ["bet", "check"]);
          tag = "C-Bet";
          amount = raiseAmount(engine, seat, 0.55);
          reason = "松凶利用位置持续下注，听牌=" + (drawy ? "是" : "否");
        } else if (id === "tag" && lastAggro && (made >= 0.4 || drawy) && pos >= 1) {
          action = pickLegal(legal, ["bet", "check"]);
          tag = "C-Bet";
          amount = raiseAmount(engine, seat, 0.6);
          reason = "紧凶在有利位置持续下注施压";
        } else if (id === "bluffer" && (drawy || made < 0.48 || street === "river")) {
          action = pickLegal(legal, ["bet", "raise", "check"]);
          tag = "诈唬";
          amount = raiseAmount(engine, seat, street === "river" ? 0.8 : 0.7);
          reason = "诈唬狂高频施压，SPR " + stackSpr.toFixed(1) + "，牌力 " + (made * 100).toFixed(0) + "%";
        } else if (id === "station") {
          action = pickLegal(legal, ["check", "bet"]);
          tag = "过牌";
          reason = "跟注站很少主动下注";
        } else {
          action = pickLegal(legal, ["check", "fold"]);
          tag = "过牌";
          reason = persona.style + "控池过牌，牌力 " + (made * 100).toFixed(0) + "%";
        }
      } else {
        const need = odds;
        if (madeStrong || (id === "rock" && made >= 0.86) || (id === "tag" && made >= 0.7)) {
          action = pickLegal(legal, ["raise", "allin", "call"]);
          tag = "价值";
          amount = raiseAmount(engine, seat, 0.85);
          reason = persona.style + "强成牌加注，牌力 " + (made * 100).toFixed(0) + "%";
        } else if (id === "bluffer" && (drawy || street === "river") && rng() < 0.4 && stackSpr > 1.2) {
          action = pickLegal(legal, ["raise", "allin", "call", "fold"]);
          tag = street === "river" ? "诈唬" : "半诈唬";
          amount = raiseAmount(engine, seat, 0.9);
          reason = "诈唬狂过牌后加注 / 河牌施压";
        } else if (id === "lag" && drawy && (made + 0.18 >= need || pos > 1.05)) {
          action = pickLegal(legal, ["raise", "call", "fold"]);
          tag = "半诈唬";
          amount = raiseAmount(engine, seat, 0.7);
          reason = "松凶用听牌半诈唬，赔率 " + (need * 100).toFixed(0) + "%";
        } else if (id === "station" && (made >= 0.28 || drawy || toCall <= state.potTotal * 0.4)) {
          action = pickLegal(legal, ["call", "allin", "fold"]);
          tag = "跟注";
          reason = "跟注站继续看牌，赔率 " + (need * 100).toFixed(0) + "%";
        } else if (made + drawBonus >= need + (id === "rock" ? 0.18 : id === "tag" ? 0.06 : 0.02) || (drawy && need < 0.28 && id !== "rock")) {
          action = pickLegal(legal, ["call", "allin", "fold"]);
          tag = "跟注";
          reason = persona.style + "底池赔率合适，牌力 " + ((made + drawBonus) * 100).toFixed(0) + "% ≥ 所需 " + (need * 100).toFixed(0) + "%";
        } else if (id === "rock") {
          action = pickLegal(legal, ["fold", "call"]);
          tag = "弃牌";
          reason = "岩石放弃非强成牌的大底池";
        } else {
          action = pickLegal(legal, ["fold", "call", "check"]);
          tag = "弃牌";
          reason = persona.style + "赔率不足选择弃牌，SPR " + stackSpr.toFixed(1);
        }
      }
    }

    if (legal.indexOf(action) < 0) action = pickLegal(legal, ["check", "call", "fold", "allin"]);
    if ((action === "bet" || action === "raise") && amount == null) {
      amount = engine.getRaiseBounds(seat).minTo;
    }
    if (action === "allin") tag = "全下";
    if (action === "fold") tag = tag === "弃牌" ? tag : "弃牌";
    if (action === "call" && tag === "观望") tag = "跟注";
    if (action === "check" && tag === "观望") tag = "过牌";

    return {
      action: action,
      amount: amount,
      reason: reason,
      tag: tag,
      persona: persona.badge,
      style: persona.style,
      strength: strength,
      potOdds: odds,
      spr: stackSpr,
      position: pos,
    };
  }

  function assignAIPersonas(engine) {
    const st = engine.getState();
    const order = [1, 2, 3, 4, 5];
    for (let i = 0; i < order.length; i++) {
      st.players[order[i]].aiPersona = AI_PERSONAS[i];
      st.players[order[i]].name = AI_PERSONAS[i].name;
    }
    st.players[0].name = "你";
    st.players[0].aiPersona = null;
  }

  function runAIStep(engine) {
    const st = engine.getState();
    if (st.handComplete) return null;
    const seat = st.actionSeat;
    if (seat < 0) return null;
    const pl = st.players[seat];
    if (pl.isHuman || !pl.aiPersona) return null;
    const d = decideAI(engine, seat);
    pl.aiStatus = d.tag;
    pl.lastReason = d.reason;
    engine.applyAction(seat, d.action, d.amount);
    const log = st.log;
    if (log.length) {
      log[log.length - 1].reason = d.reason;
      log[log.length - 1].tag = d.tag;
      log[log.length - 1].persona = d.persona;
    }
    return d;
  }

  H.version = "phase3";
  H.AI = {
    AI_PERSONAS: AI_PERSONAS,
    holeRankScore: holeRankScore,
    madeHandScore: madeHandScore,
    detectDraws: detectDraws,
    potOdds: potOdds,
    spr: spr,
    positionScore: positionScore,
    decideAI: decideAI,
    assignAIPersonas: assignAIPersonas,
    runAIStep: runAIStep,
    countLimpers: countLimpers,
  };
})(typeof window !== "undefined" ? window : globalThis);
