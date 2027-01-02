(function (global) {
  "use strict";

  const H = global.HoldemEQ;
  const C = H.Cards;
  const E = H.Evaluator;
  const NUM_SEATS = 6;
  const STREETS = ["preflop", "flop", "turn", "river", "showdown", "handOver"];

  function seatAfter(btn, n) {
    return (btn + n + NUM_SEATS * 8) % NUM_SEATS;
  }

  function clonePlayer(p) {
    return {
      seat: p.seat,
      name: p.name,
      chips: p.chips,
      hole: p.hole.slice(),
      betThisStreet: p.betThisStreet,
      totalCommitted: p.totalCommitted,
      folded: p.folded,
      allIn: p.allIn,
      inHand: p.inHand,
      acted: p.acted,
      canRaise: p.canRaise,
      isHuman: p.isHuman,
      sittingOut: p.sittingOut,
      aiPersona: p.aiPersona || null,
      aiStatus: p.aiStatus || "",
      lastReason: p.lastReason || "",
    };
  }

  function calculateSidePots(players) {
    const rows = players.map(function (p) {
      return { seat: p.seat, bet: p.totalCommitted | 0, folded: !!p.folded };
    });
    const levels = [];
    const seen = {};
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].bet > 0 && !seen[rows[i].bet]) {
        seen[rows[i].bet] = true;
        levels.push(rows[i].bet);
      }
    }
    levels.sort(function (a, b) {
      return a - b;
    });
    const pots = [];
    let prev = 0;
    for (let li = 0; li < levels.length; li++) {
      const level = levels[li];
      const inc = level - prev;
      const contributors = rows.filter(function (r) {
        return r.bet >= level;
      });
      const amount = inc * contributors.length;
      const eligible = rows
        .filter(function (r) {
          return !r.folded && r.bet >= level;
        })
        .map(function (r) {
          return r.seat;
        });
      if (amount > 0) {
        pots.push({
          amount: amount,
          eligible: eligible,
          level: level,
          contributors: contributors.length,
          name: pots.length === 0 ? "主池" : "边池 " + pots.length,
        });
      }
      prev = level;
    }
    const total = pots.reduce(function (s, p) {
      return s + p.amount;
    }, 0);
    const committed = rows.reduce(function (s, r) {
      return s + r.bet;
    }, 0);
    if (total !== committed) {
      throw new Error("边池总额与投入不一致: " + total + " vs " + committed);
    }
    return pots;
  }

  function oddChipSeat(button, winnerSeats) {
    const sorted = winnerSeats.slice().sort(function (a, b) {
      const da = (a - button - 1 + NUM_SEATS * 2) % NUM_SEATS;
      const db = (b - button - 1 + NUM_SEATS * 2) % NUM_SEATS;
      return da - db;
    });
    return sorted[0];
  }

  function evaluatePlayerHand(player, board) {
    const cards = player.hole.concat(board);
    return E.evaluateBest(cards);
  }

  function distributePots(state) {
    const pots = calculateSidePots(state.players);
    const payouts = new Array(NUM_SEATS).fill(0);
    const showdown = [];
    const button = state.button;
    const board = state.board;

    for (let pi = 0; pi < pots.length; pi++) {
      const pot = pots[pi];
      const elig = pot.eligible;
      if (!elig.length) continue;
      if (elig.length === 1) {
        payouts[elig[0]] += pot.amount;
        showdown.push({ potIndex: pi, pot: pot, winners: [elig[0]], uncontested: true, contenders: [] });
        continue;
      }
      if (board.length < 5) {
        throw new Error("摊牌需要 5 张公共牌");
      }
      const contenders = elig.map(function (seat) {
        const p = state.players[seat];
        return { seat: seat, eval: E.evaluate7(p.hole.concat(board)) };
      });
      let best = contenders[0].eval;
      let winners = [contenders[0].seat];
      for (let i = 1; i < contenders.length; i++) {
        const c = E.compareEval(contenders[i].eval, best);
        if (c > 0) {
          best = contenders[i].eval;
          winners = [contenders[i].seat];
        } else if (c === 0) winners.push(contenders[i].seat);
      }
      const share = (pot.amount / winners.length) | 0;
      let remainder = pot.amount - share * winners.length;
      const order = winners.slice().sort(function (a, b) {
        const da = (a - button - 1 + NUM_SEATS * 2) % NUM_SEATS;
        const db = (b - button - 1 + NUM_SEATS * 2) % NUM_SEATS;
        return da - db;
      });
      for (let w = 0; w < winners.length; w++) payouts[winners[w]] += share;
      let idx = 0;
      while (remainder > 0) {
        payouts[order[idx % order.length]] += 1;
        remainder--;
        idx++;
      }
      showdown.push({ potIndex: pi, pot: pot, winners: winners, contenders: contenders, best: best });
    }
    return { pots: pots, payouts: payouts, showdown: showdown };
  }

  function createEngine(options) {
    const opts = Object.assign(
      {
        smallBlind: 5,
        bigBlind: 10,
        startingChips: 1000,
        humanSeat: 0,
        burnCards: true,
      },
      options || {},
    );

    const state = {
      handId: 0,
      button: 0,
      street: "preflop",
      board: [],
      burns: [],
      deck: [],
      audit: new C.DeckAudit(),
      players: [],
      actionSeat: -1,
      currentBet: 0,
      lastRaiseSize: opts.bigBlind,
      minRaise: opts.bigBlind,
      lastAggressor: -1,
      potTotal: 0,
      log: [],
      rng: Math.random,
      cfg: opts,
      handComplete: false,
      winnersSummary: null,
      sbSeat: -1,
      bbSeat: -1,
    };

    function makePlayer(seat) {
      return {
        seat: seat,
        name: seat === opts.humanSeat ? "你" : "P" + seat,
        chips: opts.startingChips,
        hole: [],
        betThisStreet: 0,
        totalCommitted: 0,
        folded: false,
        allIn: false,
        inHand: true,
        acted: false,
        canRaise: true,
        isHuman: seat === opts.humanSeat,
        sittingOut: false,
        aiPersona: null,
        aiStatus: "",
        lastReason: "",
      };
    }

    for (let i = 0; i < NUM_SEATS; i++) state.players.push(makePlayer(i));

    function pushLog(entry) {
      state.log.push(Object.assign({ t: Date.now(), handId: state.handId, street: state.street }, entry));
    }

    function recomputePot() {
      state.potTotal = state.players.reduce(function (s, p) {
        return s + p.totalCommitted;
      }, 0);
    }

    function livePlayers() {
      return state.players.filter(function (p) {
        return p.inHand && !p.folded;
      });
    }

    function canAct(p) {
      return p.inHand && !p.folded && !p.allIn && p.chips > 0;
    }

    function nextCanAct(from) {
      for (let i = 1; i <= NUM_SEATS; i++) {
        const s = seatAfter(from, i);
        if (canAct(state.players[s])) return s;
      }
      return -1;
    }

    function nextInHandWithChips(from) {
      for (let i = 1; i <= NUM_SEATS; i++) {
        const s = seatAfter(from, i);
        if (state.players[s].chips > 0) return s;
      }
      return -1;
    }

    function resetStreetBets() {
      state.currentBet = 0;
      state.lastRaiseSize = opts.bigBlind;
      state.minRaise = opts.bigBlind;
      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        p.betThisStreet = 0;
        p.acted = false;
        p.canRaise = canAct(p);
      }
    }

    function takeCard(tag) {
      if (!state.deck.length) throw new Error("牌堆已空");
      const card = state.deck.pop();
      state.audit.dealOne(card, tag);
      return card;
    }

    function postBlind(seat, amount, label) {
      const p = state.players[seat];
      const pay = Math.min(amount, p.chips);
      p.chips -= pay;
      p.betThisStreet += pay;
      p.totalCommitted += pay;
      if (p.chips === 0) p.allIn = true;
      recomputePot();
      pushLog({ type: "blind", seat: seat, amount: pay, label: label });
    }

    function firstActorPreflop() {
      let s = seatAfter(state.bbSeat, 1);
      for (let i = 0; i < NUM_SEATS; i++) {
        if (canAct(state.players[s])) return s;
        s = seatAfter(s, 1);
      }
      return -1;
    }

    function firstActorPostflop() {
      let s = seatAfter(state.button, 1);
      for (let i = 0; i < NUM_SEATS; i++) {
        if (canAct(state.players[s])) return s;
        s = seatAfter(s, 1);
      }
      return -1;
    }

    function snapshot() {
      return {
        handId: state.handId,
        button: state.button,
        sbSeat: state.sbSeat,
        bbSeat: state.bbSeat,
        street: state.street,
        board: state.board.slice(),
        burns: state.burns.slice(),
        players: state.players.map(clonePlayer),
        actionSeat: state.actionSeat,
        currentBet: state.currentBet,
        minRaise: state.minRaise,
        lastRaiseSize: state.lastRaiseSize,
        potTotal: state.potTotal,
        handComplete: state.handComplete,
        winnersSummary: state.winnersSummary,
        audit: state.audit.snapshot(),
        cfg: Object.assign({}, state.cfg),
      };
    }

    function bettingRoundComplete() {
      const alive = livePlayers();
      if (alive.length <= 1) return true;
      for (let i = 0; i < alive.length; i++) {
        const p = alive[i];
        if (!canAct(p)) continue;
        if (!p.acted) return false;
        if (p.betThisStreet < state.currentBet) return false;
      }
      return true;
    }

    function dealBoardCards(n, tag) {
      if (opts.burnCards) {
        const burn = takeCard("burn-" + tag);
        state.burns.push(burn);
      }
      for (let i = 0; i < n; i++) {
        state.board.push(takeCard(tag));
      }
    }

    function awardUncontested(winnerSeat) {
      recomputePot();
      const pay = state.potTotal;
      state.players[winnerSeat].chips += pay;
      for (let i = 0; i < NUM_SEATS; i++) {
        state.players[i].totalCommitted = 0;
        state.players[i].betThisStreet = 0;
      }
      state.potTotal = 0;
      state.handComplete = true;
      state.street = "handOver";
      state.actionSeat = -1;
      state.winnersSummary = { seats: [winnerSeat], uncontested: true, amount: pay };
      pushLog({ type: "winUncontested", seat: winnerSeat, amount: pay });
      return snapshot();
    }

    function resolveShowdown() {
      while (state.board.length < 5) {
        if (state.board.length === 0) dealBoardCards(3, "flop");
        else dealBoardCards(1, state.board.length === 3 ? "turn" : "river");
      }
      const dist = distributePots(state);
      for (let i = 0; i < NUM_SEATS; i++) {
        state.players[i].chips += dist.payouts[i];
        state.players[i].totalCommitted = 0;
        state.players[i].betThisStreet = 0;
      }
      const paid = dist.payouts.reduce(function (a, b) {
        return a + b;
      }, 0);
      state.potTotal = 0;
      state.street = "showdown";
      state.handComplete = true;
      state.actionSeat = -1;
      const winnerSeats = [];
      dist.showdown.forEach(function (row) {
        row.winners.forEach(function (s) {
          if (winnerSeats.indexOf(s) < 0) winnerSeats.push(s);
        });
      });
      state.winnersSummary = { dist: dist, seats: winnerSeats, uncontested: false, amount: paid };
      const evals = {};
      livePlayers().forEach(function (p) {
        evals[p.seat] = E.evaluate7(p.hole.concat(state.board));
      });
      state.winnersSummary.evals = evals;
      pushLog({ type: "showdown", dist: dist, evals: evals });
      return snapshot();
    }

    function runOutToShowdown() {
      while (state.board.length < 5) {
        if (state.street === "preflop") {
          state.street = "flop";
          dealBoardCards(3, "flop");
        } else if (state.street === "flop") {
          state.street = "turn";
          dealBoardCards(1, "turn");
        } else if (state.street === "turn") {
          state.street = "river";
          dealBoardCards(1, "river");
        } else break;
        pushLog({ type: "board", street: state.street, board: state.board.slice() });
      }
      return resolveShowdown();
    }

    function advanceStreet() {
      const alive = livePlayers();
      if (alive.length === 1) return awardUncontested(alive[0].seat);
      const stillBetting = alive.filter(canAct);
      if (stillBetting.length <= 1 && alive.length > 1) {
        const needShow = alive.some(function (p) {
          return !p.allIn;
        });
        if (!needShow || stillBetting.length === 0) return runOutToShowdown();
        if (stillBetting.length === 1 && alive.every(function (p) { return p.allIn || p.seat === stillBetting[0].seat; })) {
          const lone = stillBetting[0];
          if (lone.betThisStreet >= state.currentBet) return runOutToShowdown();
        }
      }

      if (state.street === "preflop") {
        state.street = "flop";
        dealBoardCards(3, "flop");
      } else if (state.street === "flop") {
        state.street = "turn";
        dealBoardCards(1, "turn");
      } else if (state.street === "turn") {
        state.street = "river";
        dealBoardCards(1, "river");
      } else if (state.street === "river") {
        return resolveShowdown();
      }
      pushLog({ type: "board", street: state.street, board: state.board.slice() });
      resetStreetBets();
      const start = firstActorPostflop();
      state.actionSeat = start;
      if (start < 0) return runOutToShowdown();
      const actors = state.players.filter(canAct);
      if (actors.length === 0) return runOutToShowdown();
      if (actors.length === 1 && livePlayers().length > 1) {
        const othersAllIn = livePlayers().every(function (p) {
          return p.seat === actors[0].seat || p.allIn || p.folded;
        });
        if (othersAllIn && actors[0].betThisStreet >= state.currentBet) return runOutToShowdown();
      }
      return snapshot();
    }

    function startHand(seed) {
      const funded = state.players.filter(function (p) {
        return p.chips > 0;
      });
      if (funded.length < 2) {
        state.handComplete = true;
        state.street = "handOver";
        state.actionSeat = -1;
        pushLog({ type: "needReset", reason: "剩余可玩人数不足" });
        return snapshot();
      }

      state.handId++;
      state.handComplete = false;
      state.winnersSummary = null;
      state.board = [];
      state.burns = [];
      state.street = "preflop";
      state.potTotal = 0;
      state.audit = new C.DeckAudit();
      if (seed != null) state.rng = C.mulberry32(seed >>> 0);
      state.deck = C.fisherYates(C.createDeck(), state.rng);

      if (state.handId === 1) {
        state.button = 0;
        if (state.players[state.button].chips <= 0) {
          state.button = nextInHandWithChips(state.button);
        }
      } else {
        const nb = nextInHandWithChips(state.button);
        state.button = nb >= 0 ? nb : seatAfter(state.button, 1);
      }

      for (let i = 0; i < state.players.length; i++) {
        const p = state.players[i];
        p.hole = [];
        p.betThisStreet = 0;
        p.totalCommitted = 0;
        p.folded = false;
        p.allIn = false;
        p.inHand = p.chips > 0;
        p.sittingOut = p.chips <= 0;
        p.acted = false;
        p.canRaise = p.inHand;
        p.aiStatus = p.inHand ? "" : "离座";
        p.lastReason = "";
      }

      state.sbSeat = nextInHandWithChips(state.button);
      state.bbSeat = nextInHandWithChips(state.sbSeat);

      const dealOrder = [];
      for (let r = 0; r < 2; r++) {
        let s = state.sbSeat;
        for (let i = 0; i < NUM_SEATS; i++) {
          if (state.players[s].inHand) dealOrder.push(s);
          s = seatAfter(s, 1);
        }
      }
      for (let i = 0; i < dealOrder.length; i++) {
        const s = dealOrder[i];
        state.players[s].hole.push(takeCard("hole-" + s));
      }

      resetStreetBets();
      postBlind(state.sbSeat, opts.smallBlind, "SB");
      postBlind(state.bbSeat, opts.bigBlind, "BB");
      state.currentBet = Math.max(state.players[state.sbSeat].betThisStreet, state.players[state.bbSeat].betThisStreet);
      state.lastRaiseSize = opts.bigBlind;
      state.minRaise = opts.bigBlind;
      state.lastAggressor = state.bbSeat;
      state.players[state.sbSeat].acted = false;
      state.players[state.bbSeat].acted = false;

      const first = firstActorPreflop();
      state.actionSeat = first;
      pushLog({ type: "handStart", button: state.button, sb: state.sbSeat, bb: state.bbSeat, seed: seed });

      if (first < 0) {
        return runOutToShowdown();
      }
      if (bettingRoundComplete()) return advanceStreet();
      return snapshot();
    }

    function getRaiseBounds(seat) {
      const p = state.players[seat];
      const toCall = Math.max(0, state.currentBet - p.betThisStreet);
      const maxTo = p.betThisStreet + p.chips;
      let minTo;
      if (state.currentBet === 0) minTo = Math.min(maxTo, opts.bigBlind);
      else minTo = Math.min(maxTo, state.currentBet + state.minRaise);
      if (minTo < p.betThisStreet + toCall) minTo = Math.min(maxTo, p.betThisStreet + toCall);
      return { toCall: toCall, minTo: minTo, maxTo: maxTo, currentBet: state.currentBet, pot: state.potTotal };
    }

    function getLegalActions(seat) {
      if (state.handComplete || state.actionSeat !== seat) return [];
      const p = state.players[seat];
      if (!canAct(p) && !(p.inHand && !p.folded && !p.allIn && p.chips === 0)) return [];
      if (!p.inHand || p.folded || p.allIn) return [];
      const toCall = state.currentBet - p.betThisStreet;
      const acts = ["fold"];
      if (toCall <= 0) acts.push("check");
      else if (p.chips > 0) acts.push("call");
      const maxTo = p.betThisStreet + p.chips;
      if (p.canRaise && p.chips > 0) {
        if (state.currentBet === 0 && toCall <= 0 && maxTo > 0) acts.push("bet");
        if (state.currentBet > 0 && maxTo > state.currentBet) acts.push("raise");
      }
      if (p.chips > 0) acts.push("allin");
      return acts;
    }

    function putChips(p, amount) {
      const pay = Math.min(amount, p.chips);
      p.chips -= pay;
      p.betThisStreet += pay;
      p.totalCommitted += pay;
      if (p.chips === 0) p.allIn = true;
      recomputePot();
      return pay;
    }

    function applyRaiseTo(p, target, actionName) {
      const maxTo = p.betThisStreet + p.chips;
      let raiseTo = target == null ? getRaiseBounds(p.seat).minTo : target | 0;
      if (raiseTo > maxTo) raiseTo = maxTo;
      if (raiseTo <= p.betThisStreet) throw new Error("加注额无效");
      const opening = state.currentBet === 0;
      const minTo = opening ? opts.bigBlind : state.currentBet + state.minRaise;
      const isAllIn = raiseTo === maxTo;
      if (!isAllIn && raiseTo < minTo) throw new Error("加注未达最小额度");
      if (!p.canRaise && raiseTo > state.currentBet) throw new Error("当前不可再加注");
      if (state.currentBet === 0 && actionName === "raise") {
        actionName = "bet";
      }
      if (state.currentBet > 0 && actionName === "bet") {
        actionName = "raise";
      }
      const put = putChips(p, raiseTo - p.betThisStreet);
      const newBet = p.betThisStreet;
      const raiseSize = newBet - state.currentBet;
      if (newBet > state.currentBet) {
        const full = raiseSize >= state.minRaise || (opening && newBet >= opts.bigBlind);
        if (full) {
          state.lastRaiseSize = Math.max(opening ? opts.bigBlind : 0, raiseSize);
          state.minRaise = state.lastRaiseSize;
          state.lastAggressor = p.seat;
          for (let i = 0; i < state.players.length; i++) {
            const o = state.players[i];
            if (o.seat !== p.seat && canAct(o)) {
              o.acted = false;
              o.canRaise = true;
            }
          }
        } else {
          state.lastAggressor = p.seat;
          for (let i = 0; i < state.players.length; i++) {
            const o = state.players[i];
            if (o.seat !== p.seat && canAct(o) && o.acted) o.canRaise = false;
          }
        }
        state.currentBet = newBet;
      }
      p.acted = true;
      p.canRaise = false;
      pushLog({
        type: actionName,
        seat: p.seat,
        amount: put,
        to: newBet,
        reason: p.lastReason || "",
        tag: p.aiStatus || "",
      });
    }

    function applyAction(seat, action, amount) {
      if (state.handComplete) throw new Error("本手已结束");
      if (state.actionSeat !== seat) throw new Error("未到该座位行动");
      const legal = getLegalActions(seat);
      if (legal.indexOf(action) < 0) throw new Error("非法行动: " + action);
      const p = state.players[seat];
      const toCall = state.currentBet - p.betThisStreet;

      if (action === "fold") {
        p.folded = true;
        p.acted = true;
        p.canRaise = false;
        p.aiStatus = p.isHuman ? "弃牌" : p.aiStatus || "弃牌";
        pushLog({ type: "fold", seat: seat, reason: p.lastReason || "", tag: p.aiStatus });
      } else if (action === "check") {
        if (toCall > 0) throw new Error("不能过牌");
        p.acted = true;
        p.canRaise = false;
        pushLog({ type: "check", seat: seat, reason: p.lastReason || "", tag: p.aiStatus || "过牌" });
      } else if (action === "call") {
        const pay = putChips(p, toCall);
        p.acted = true;
        p.canRaise = false;
        pushLog({ type: p.allIn ? "allin" : "call", seat: seat, amount: pay, reason: p.lastReason || "", tag: p.aiStatus || (p.allIn ? "全下" : "跟注") });
      } else if (action === "bet" || action === "raise") {
        applyRaiseTo(p, amount, action);
      } else if (action === "allin") {
        const maxTo = p.betThisStreet + p.chips;
        if (maxTo > state.currentBet && p.canRaise) {
          applyRaiseTo(p, maxTo, "allin");
        } else {
          const pay = putChips(p, p.chips);
          p.acted = true;
          p.canRaise = false;
          pushLog({ type: "allin", seat: seat, amount: pay, reason: p.lastReason || "", tag: "全下" });
        }
      }

      const alive = livePlayers();
      if (alive.length === 1) return awardUncontested(alive[0].seat);

      if (bettingRoundComplete()) {
        const still = alive.filter(canAct);
        if (still.length === 0) return runOutToShowdown();
        if (still.length === 1 && alive.length > 1 && still[0].betThisStreet >= state.currentBet) {
          const othersDone = alive.every(function (o) {
            return o.seat === still[0].seat || o.allIn;
          });
          if (othersDone) return runOutToShowdown();
        }
        if (state.street === "river") return resolveShowdown();
        return advanceStreet();
      }

      const nxt = nextCanAct(seat);
      if (nxt < 0) {
        if (state.street === "river") return resolveShowdown();
        return advanceStreet();
      }
      state.actionSeat = nxt;
      return snapshot();
    }

    function setDeckOrder(cardsFromTop) {
      state.deck = cardsFromTop.slice().reverse();
    }

    function forceScenario(mutator) {
      mutator(state);
      recomputePot();
    }

    function resetStacks(chips) {
      const n = chips == null ? opts.startingChips : chips;
      opts.startingChips = n;
      for (let i = 0; i < state.players.length; i++) {
        state.players[i].chips = n;
        state.players[i].sittingOut = false;
      }
    }

    function configure(next) {
      if (next.smallBlind != null) opts.smallBlind = next.smallBlind;
      if (next.bigBlind != null) opts.bigBlind = next.bigBlind;
      if (next.startingChips != null) opts.startingChips = next.startingChips;
      state.cfg = opts;
    }

    return {
      startHand: startHand,
      getLegalActions: getLegalActions,
      getRaiseBounds: getRaiseBounds,
      applyAction: applyAction,
      snapshot: snapshot,
      calculateSidePots: function () {
        return calculateSidePots(state.players);
      },
      distributePots: function () {
        return distributePots(state);
      },
      setDeckOrder: setDeckOrder,
      forceScenario: forceScenario,
      getState: function () {
        return state;
      },
      resetStacks: resetStacks,
      configure: configure,
      evaluatePlayerHand: function (seat) {
        return evaluatePlayerHand(state.players[seat], state.board);
      },
      STREETS: STREETS,
    };
  }

  H.version = "phase2";
  H.Engine = {
    NUM_SEATS: NUM_SEATS,
    STREETS: STREETS,
    seatAfter: seatAfter,
    calculateSidePots: calculateSidePots,
    oddChipSeat: oddChipSeat,
    distributePots: distributePots,
    createEngine: createEngine,
  };
})(typeof window !== "undefined" ? window : globalThis);
