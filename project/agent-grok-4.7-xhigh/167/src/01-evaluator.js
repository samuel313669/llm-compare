(function (global) {
  "use strict";

  const C = global.HoldemEQ.Cards;
  const rankOf = C.rankOf;
  const suitOf = C.suitOf;

  const HAND_NAMES_ZH = [
    "高牌",
    "一对",
    "两对",
    "三条",
    "顺子",
    "同花",
    "葫芦",
    "四条",
    "同花顺",
    "皇家同花顺",
  ];

  const COMBOS = {};
  function combinations(n, k) {
    const key = n + "c" + k;
    if (COMBOS[key]) return COMBOS[key];
    const out = [];
    const idx = [];
    for (let i = 0; i < k; i++) idx.push(i);
    while (true) {
      out.push(idx.slice());
      let t = k - 1;
      while (t >= 0 && idx[t] === n - k + t) t--;
      if (t < 0) break;
      idx[t]++;
      for (let j = t + 1; j < k; j++) idx[j] = idx[j - 1] + 1;
    }
    COMBOS[key] = out;
    return out;
  }

  function straightHigh(rankIdxDescUnique) {
    const u = rankIdxDescUnique;
    if (u.length < 5) return -1;
    for (let i = 0; i <= u.length - 5; i++) {
      let ok = true;
      for (let j = 1; j < 5; j++) {
        if (u[i + j] !== u[i] - j) {
          ok = false;
          break;
        }
      }
      if (ok) return u[i];
    }
    if (u.indexOf(12) >= 0 && u.indexOf(3) >= 0 && u.indexOf(2) >= 0 && u.indexOf(1) >= 0 && u.indexOf(0) >= 0) {
      return 3;
    }
    return -1;
  }

  function uniqueRanksDesc(ranks) {
    const seen = new Array(13).fill(false);
    const u = [];
    const sorted = ranks.slice().sort(function (a, b) {
      return b - a;
    });
    for (let i = 0; i < sorted.length; i++) {
      if (!seen[sorted[i]]) {
        seen[sorted[i]] = true;
        u.push(sorted[i]);
      }
    }
    return u;
  }

  function evaluate5(cards) {
    if (!cards || cards.length !== 5) throw new Error("evaluate5 需要 5 张牌");
    const ranks = [rankOf(cards[0]), rankOf(cards[1]), rankOf(cards[2]), rankOf(cards[3]), rankOf(cards[4])];
    const suits = [suitOf(cards[0]), suitOf(cards[1]), suitOf(cards[2]), suitOf(cards[3]), suitOf(cards[4])];
    const byRank = new Array(13).fill(0);
    for (let i = 0; i < 5; i++) byRank[ranks[i]]++;

    const flush = suits[0] === suits[1] && suits[1] === suits[2] && suits[2] === suits[3] && suits[3] === suits[4];
    const ranksDesc = ranks.slice().sort(function (a, b) {
      return b - a;
    });
    const uniq = uniqueRanksDesc(ranks);
    const sh = straightHigh(uniq);
    const isStraight = sh >= 0;

    if (flush && isStraight) {
      const royal = sh === 12;
      return {
        cat: royal ? 9 : 8,
        kickers: [sh],
        cards: cards.slice(),
        bestFive: cards.slice(),
        nameZh: royal ? "皇家同花顺" : "同花顺",
        nameEn: royal ? "royal-flush" : "straight-flush",
      };
    }

    const quads = [];
    const trips = [];
    const pairs = [];
    const singles = [];
    for (let r = 12; r >= 0; r--) {
      const c = byRank[r];
      if (c === 4) quads.push(r);
      else if (c === 3) trips.push(r);
      else if (c === 2) pairs.push(r);
      else if (c === 1) singles.push(r);
    }

    if (quads.length) {
      return {
        cat: 7,
        kickers: [quads[0], singles.length ? singles[0] : trips[0] || pairs[0] || 0],
        cards: cards.slice(),
        bestFive: cards.slice(),
        nameZh: "四条",
        nameEn: "quads",
      };
    }

    if (trips.length && pairs.length) {
      return {
        cat: 6,
        kickers: [trips[0], pairs[0]],
        cards: cards.slice(),
        bestFive: cards.slice(),
        nameZh: "葫芦",
        nameEn: "full-house",
      };
    }

    if (flush) {
      return {
        cat: 5,
        kickers: ranksDesc,
        cards: cards.slice(),
        bestFive: cards.slice(),
        nameZh: "同花",
        nameEn: "flush",
      };
    }

    if (isStraight) {
      const wheel = sh === 3 && ranks.indexOf(12) >= 0;
      return {
        cat: 4,
        kickers: [sh],
        cards: cards.slice(),
        bestFive: cards.slice(),
        nameZh: wheel ? "顺子 (Wheel)" : "顺子",
        nameEn: "straight",
      };
    }

    if (trips.length) {
      return {
        cat: 3,
        kickers: [trips[0], singles[0], singles[1]],
        cards: cards.slice(),
        bestFive: cards.slice(),
        nameZh: "三条",
        nameEn: "trips",
      };
    }

    if (pairs.length >= 2) {
      const high = Math.max(pairs[0], pairs[1]);
      const low = Math.min(pairs[0], pairs[1]);
      return {
        cat: 2,
        kickers: [high, low, singles[0] != null ? singles[0] : trips[0] || 0],
        cards: cards.slice(),
        bestFive: cards.slice(),
        nameZh: "两对",
        nameEn: "two-pair",
      };
    }

    if (pairs.length === 1) {
      return {
        cat: 1,
        kickers: [pairs[0], singles[0], singles[1], singles[2]],
        cards: cards.slice(),
        bestFive: cards.slice(),
        nameZh: "一对",
        nameEn: "pair",
      };
    }

    return {
      cat: 0,
      kickers: ranksDesc,
      cards: cards.slice(),
      bestFive: cards.slice(),
      nameZh: "高牌",
      nameEn: "high-card",
    };
  }

  function compareEval(a, b) {
    if (a.cat !== b.cat) return a.cat - b.cat;
    const len = Math.max(a.kickers.length, b.kickers.length);
    for (let i = 0; i < len; i++) {
      const av = a.kickers[i] == null ? 0 : a.kickers[i];
      const bv = b.kickers[i] == null ? 0 : b.kickers[i];
      if (av !== bv) return av - bv;
    }
    return 0;
  }

  function evaluateBest(cards) {
    if (!cards || cards.length < 5) {
      const ranks = (cards || []).map(rankOf).sort(function (a, b) {
        return b - a;
      });
      const pair = cards && cards.length === 2 && rankOf(cards[0]) === rankOf(cards[1]);
      return {
        cat: pair ? 1 : 0,
        kickers: ranks,
        cards: (cards || []).slice(),
        bestFive: (cards || []).slice(),
        nameZh: pair ? "一对" : cards && cards.length ? "高牌" : "未成牌",
        nameEn: pair ? "pair" : "high-card",
      };
    }
    if (cards.length === 5) return evaluate5(cards);
    const combos = combinations(cards.length, 5);
    let best = null;
    let bestFive = null;
    for (let i = 0; i < combos.length; i++) {
      const five = combos[i].map(function (ix) {
        return cards[ix];
      });
      const ev = evaluate5(five);
      if (!best || compareEval(ev, best) > 0) {
        best = ev;
        bestFive = five;
      }
    }
    return {
      cat: best.cat,
      kickers: best.kickers.slice(),
      cards: cards.slice(),
      bestFive: bestFive,
      nameZh: best.nameZh,
      nameEn: best.nameEn,
    };
  }

  function evaluate7(cards) {
    if (!cards || cards.length !== 7) throw new Error("evaluate7 需要 7 张牌");
    const best = evaluateBest(cards);
    return {
      cat: best.cat,
      kickers: best.kickers.slice(),
      cards: cards.slice(),
      bestFive: best.bestFive.slice(),
      allSeven: cards.slice(),
      nameZh: best.nameZh,
      nameEn: best.nameEn,
    };
  }

  function describeEval(ev) {
    if (!ev) return "";
    const names = C.RANK_CHARS;
    const k = ev.kickers || [];
    if (ev.cat === 9) return "皇家同花顺";
    if (ev.cat === 8) return "同花顺，" + names[k[0]] + " 高";
    if (ev.cat === 7) return "四条 " + names[k[0]];
    if (ev.cat === 6) return "葫芦 " + names[k[0]] + " 带 " + names[k[1]];
    if (ev.cat === 5) return "同花，" + names[k[0]] + " 高";
    if (ev.cat === 4) return ev.nameZh + "，" + names[k[0]] + " 高";
    if (ev.cat === 3) return "三条 " + names[k[0]];
    if (ev.cat === 2) return "两对 " + names[k[0]] + " 与 " + names[k[1]];
    if (ev.cat === 1) return "一对 " + names[k[0]];
    return "高牌 " + names[k[0]];
  }

  function winnerAtShowdown(players) {
    const results = players.map(function (p) {
      const cards = p.cards || (p.hole || []).concat(p.board || []);
      return {
        seat: p.seat,
        eval: cards.length >= 5 ? evaluateBest(cards) : evaluateBest(cards),
        folded: !!p.folded,
      };
    });
    const live = results.filter(function (r) {
      return !r.folded;
    });
    if (!live.length) return { winners: [], results: results };
    let best = live[0].eval;
    const winners = [live[0].seat];
    for (let i = 1; i < live.length; i++) {
      const cmp = compareEval(live[i].eval, best);
      if (cmp > 0) {
        best = live[i].eval;
        winners.length = 0;
        winners.push(live[i].seat);
      } else if (cmp === 0) winners.push(live[i].seat);
    }
    return { winners: winners, results: results, best: best };
  }

  global.HoldemEQ.Evaluator = {
    HAND_NAMES_ZH: HAND_NAMES_ZH,
    combinations: combinations,
    straightHigh: straightHigh,
    evaluate5: evaluate5,
    evaluate7: evaluate7,
    evaluateBest: evaluateBest,
    compareEval: compareEval,
    describeEval: describeEval,
    winnerAtShowdown: winnerAtShowdown,
  };
})(typeof window !== "undefined" ? window : globalThis);
