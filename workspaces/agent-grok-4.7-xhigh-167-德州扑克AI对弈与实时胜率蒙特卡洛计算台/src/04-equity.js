(function (global) {
  "use strict";

  const H = global.HoldemEQ;
  const C = H.Cards;
  const E = H.Evaluator;

  function remainingDeck(dead) {
    const used = new Set(dead || []);
    const d = [];
    for (let i = 0; i < 52; i++) if (!used.has(i)) d.push(i);
    return d;
  }

  function takeRandom(pool, rng) {
    const j = (rng() * pool.length) | 0;
    const card = pool[j];
    pool[j] = pool[pool.length - 1];
    pool.pop();
    return card;
  }

  function dealOppHand(pool, rng, tight) {
    if (!tight) return [takeRandom(pool, rng), takeRandom(pool, rng)];
    let best = null;
    let bestScore = -1;
    for (let t = 0; t < 10; t++) {
      if (pool.length < 2) break;
      const a = pool[(rng() * pool.length) | 0];
      let b = pool[(rng() * pool.length) | 0];
      if (a === b) continue;
      const score = H.AI && H.AI.holeRankScore ? H.AI.holeRankScore([a, b]) : 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = [a, b];
      }
      if (score >= 0.5) {
        best = [a, b];
        break;
      }
    }
    if (!best) best = [takeRandom(pool, rng), takeRandom(pool, rng)];
    for (let i = 0; i < 2; i++) {
      const ix = pool.indexOf(best[i]);
      if (ix >= 0) {
        pool[ix] = pool[pool.length - 1];
        pool.pop();
      }
    }
    return best;
  }

  function showdownShare(heroHole, oppHoles, board) {
    const heroEv = E.evaluate7(heroHole.concat(board));
    let winners = 1;
    let heroWin = true;
    for (let i = 0; i < oppHoles.length; i++) {
      const ev = E.evaluate7(oppHoles[i].concat(board));
      const c = E.compareEval(ev, heroEv);
      if (c > 0) {
        heroWin = false;
        break;
      }
    }
    if (!heroWin) return { share: 0, result: "lose", cat: heroEv.cat };
    for (let i = 0; i < oppHoles.length; i++) {
      const ev = E.evaluate7(oppHoles[i].concat(board));
      if (E.compareEval(ev, heroEv) === 0) winners++;
    }
    return {
      share: 1 / winners,
      result: winners > 1 ? "tie" : "win",
      cat: heroEv.cat,
    };
  }

  function emptyDist() {
    return new Array(10).fill(0);
  }

  function packResult(acc, oppCount) {
    const it = Math.max(1, acc.iterations);
    const winPct = acc.wins / it;
    const tiePct = acc.ties / it;
    const equity = acc.share / it;
    return {
      iterations: acc.iterations,
      winPct: winPct,
      tiePct: tiePct,
      lossPct: 1 - winPct - tiePct,
      equity: equity,
      distribution: acc.dist.map(function (c, cat) {
        return { cat: cat, pct: c / it, name: E.HAND_NAMES_ZH[cat] };
      }),
      opponentCount: oppCount,
    };
  }

  function runTrials(opts, acc, n) {
    const hole = opts.heroHole;
    const board = (opts.board || []).slice();
    const oppCount = opts.opponentCount || 1;
    const rng = opts.rng || Math.random;
    const tight = !!opts.tightOpponentRange;
    const deadBase = (opts.deadCards || []).concat(hole, board);
    const knownOpps = opts.opponentHoles || null;

    for (let t = 0; t < n; t++) {
      const pool = remainingDeck(deadBase);
      const opps = [];
      if (knownOpps && knownOpps.length) {
        for (let o = 0; o < knownOpps.length; o++) {
          opps.push(knownOpps[o].slice());
          knownOpps[o].forEach(function (c) {
            const ix = pool.indexOf(c);
            if (ix >= 0) {
              pool[ix] = pool[pool.length - 1];
              pool.pop();
            }
          });
        }
      } else {
        for (let o = 0; o < oppCount; o++) opps.push(dealOppHand(pool, rng, tight));
      }
      const need = 5 - board.length;
      const run = [];
      for (let i = 0; i < need; i++) run.push(takeRandom(pool, rng));
      const fullBoard = board.concat(run);
      const sd = showdownShare(hole, opps, fullBoard);
      if (sd.result === "win") acc.wins++;
      else if (sd.result === "tie") acc.ties++;
      acc.share += sd.share;
      acc.dist[sd.cat]++;
      acc.iterations++;
    }
  }

  function simulateEquity(opts) {
    const iterations = opts.iterations || 2000;
    const acc = { iterations: 0, wins: 0, ties: 0, share: 0, dist: emptyDist() };
    const rng = opts.rng || (opts.seed != null ? C.mulberry32(opts.seed) : Math.random);
    runTrials(Object.assign({}, opts, { rng: rng }), acc, iterations);
    return packResult(acc, opts.opponentCount || 1);
  }

  function simulateEquityChunked(opts, onProgress) {
    const total = opts.iterations || 2000;
    const chunk = opts.chunkSize || 250;
    const acc = { iterations: 0, wins: 0, ties: 0, share: 0, dist: emptyDist() };
    const rng = opts.rng || C.mulberry32(opts.seed || 1);
    const local = Object.assign({}, opts, { rng: rng });

    return new Promise(function (resolve) {
      function step() {
        const left = total - acc.iterations;
        if (left <= 0) {
          resolve(packResult(acc, opts.opponentCount || 1));
          return;
        }
        runTrials(local, acc, Math.min(chunk, left));
        if (onProgress) onProgress(acc.iterations / total, packResult(acc, opts.opponentCount || 1));
        if (typeof requestAnimationFrame === "function") requestAnimationFrame(step);
        else setTimeout(step, 0);
      }
      step();
    });
  }

  function workerSource() {
    return [
      "const RANK=1;",
      "function rankOf(c){return c>>2}",
      "function suitOf(c){return c&3}",
      "function straightHigh(u){if(u.length<5)return -1;for(let i=0;i<=u.length-5;i++){let ok=true;for(let j=1;j<5;j++){if(u[i+j]!==u[i]-j){ok=false;break}}if(ok)return u[i]}if(u.indexOf(12)>=0&&u.indexOf(3)>=0&&u.indexOf(2)>=0&&u.indexOf(1)>=0&&u.indexOf(0)>=0)return 3;return -1}",
      "function uniqueRanksDesc(ranks){const seen=new Array(13).fill(false);const u=[];const sorted=ranks.slice().sort((a,b)=>b-a);for(let i=0;i<sorted.length;i++){if(!seen[sorted[i]]){seen[sorted[i]]=true;u.push(sorted[i])}}return u}",
      "function evaluate5(cards){const ranks=cards.map(rankOf);const suits=cards.map(suitOf);const byRank=new Array(13).fill(0);for(let i=0;i<5;i++)byRank[ranks[i]]++;const flush=suits[0]===suits[1]&&suits[1]===suits[2]&&suits[2]===suits[3]&&suits[3]===suits[4];const ranksDesc=ranks.slice().sort((a,b)=>b-a);const sh=straightHigh(uniqueRanksDesc(ranks));if(flush&&sh>=0)return{cat:sh===12?9:8,kickers:[sh]};const quads=[],trips=[],pairs=[],singles=[];for(let r=12;r>=0;r--){const c=byRank[r];if(c===4)quads.push(r);else if(c===3)trips.push(r);else if(c===2)pairs.push(r);else if(c===1)singles.push(r)}if(quads.length)return{cat:7,kickers:[quads[0],singles[0]||0]};if(trips.length&&pairs.length)return{cat:6,kickers:[trips[0],pairs[0]]};if(flush)return{cat:5,kickers:ranksDesc};if(sh>=0)return{cat:4,kickers:[sh]};if(trips.length)return{cat:3,kickers:[trips[0],singles[0],singles[1]]};if(pairs.length>=2)return{cat:2,kickers:[Math.max(pairs[0],pairs[1]),Math.min(pairs[0],pairs[1]),singles[0]||0]};if(pairs.length===1)return{cat:1,kickers:[pairs[0],singles[0],singles[1],singles[2]]};return{cat:0,kickers:ranksDesc}}",
      "function compareEval(a,b){if(a.cat!==b.cat)return a.cat-b.cat;const len=Math.max(a.kickers.length,b.kickers.length);for(let i=0;i<len;i++){const av=a.kickers[i]==null?0:a.kickers[i];const bv=b.kickers[i]==null?0:b.kickers[i];if(av!==bv)return av-bv}return 0}",
      "function evaluate7(cards){let best=null;for(let a=0;a<3;a++)for(let b=a+1;b<4;b++)for(let c=b+1;c<5;c++)for(let d=c+1;d<6;d++)for(let e=d+1;e<7;e++){const ev=evaluate5([cards[a],cards[b],cards[c],cards[d],cards[e]]);if(!best||compareEval(ev,best)>0)best=ev}return best}",
      "function mulberry32(seed){let t=seed>>>0;return function(){t+=0x6d2b79f5;let x=Math.imul(t^(t>>>15),1|t);x^=x+Math.imul(x^(x>>>7),61|x);return((x^(x>>>14))>>>0)/4294967296}}",
      "function holeScore(hole){const r1=rankOf(hole[0]),r2=rankOf(hole[1]);const hi=Math.max(r1,r2),lo=Math.min(r1,r2);const pair=r1===r2;const suited=suitOf(hole[0])===suitOf(hole[1]);let s=0.18+hi/28+lo/50;if(pair)s=0.48+hi/26;if(suited)s+=0.07;if(!pair&&hi-lo===1)s+=0.05;if(!pair&&hi===12)s+=0.06;return Math.max(0.02,Math.min(1,s))}",
      "function remaining(dead){const used=new Set(dead);const d=[];for(let i=0;i<52;i++)if(!used.has(i))d.push(i);return d}",
      "function take(pool,rng){const j=(rng()*pool.length)|0;const card=pool[j];pool[j]=pool[pool.length-1];pool.pop();return card}",
      "function dealOpp(pool,rng,tight){if(!tight)return[take(pool,rng),take(pool,rng)];let best=null,bestScore=-1;for(let t=0;t<10;t++){if(pool.length<2)break;const a=pool[(rng()*pool.length)|0];const b=pool[(rng()*pool.length)|0];if(a===b)continue;const score=holeScore([a,b]);if(score>bestScore){bestScore=score;best=[a,b]}if(score>=0.5){best=[a,b];break}}if(!best)best=[take(pool,rng),take(pool,rng)];for(const c of best){const ix=pool.indexOf(c);if(ix>=0){pool[ix]=pool[pool.length-1];pool.pop()}}return best}",
      "onmessage=function(ev){const o=ev.data;const rng=mulberry32(o.seed||1);const hole=o.heroHole;const board=o.board||[];const oppCount=o.opponentCount||1;const iterations=o.iterations||2000;const tight=!!o.tight;const dead=hole.concat(board);let wins=0,ties=0,share=0;const dist=new Array(10).fill(0);const chunk=o.chunkSize||400;let done=0;function batch(){const n=Math.min(chunk,iterations-done);for(let t=0;t<n;t++){const pool=remaining(dead);const opps=[];for(let k=0;k<oppCount;k++)opps.push(dealOpp(pool,rng,tight));const full=board.slice();while(full.length<5)full.push(take(pool,rng));const heroEv=evaluate7(hole.concat(full));let beat=false,winners=1;for(let i=0;i<opps.length;i++){const ev=evaluate7(opps[i].concat(full));const c=compareEval(ev,heroEv);if(c>0){beat=true;break}}if(!beat){for(let i=0;i<opps.length;i++){const ev=evaluate7(opps[i].concat(full));if(compareEval(ev,heroEv)===0)winners++}if(winners>1){ties++;share+=1/winners}else{wins++;share+=1}}dist[heroEv.cat]++;done++}postMessage({progress:done/iterations,partial:{iterations:done,wins:wins,ties:ties,share:share,dist:dist}});if(done<iterations)setTimeout(batch,0);else postMessage({done:true,iterations:done,winPct:wins/done,tiePct:ties/done,lossPct:1-wins/done-ties/done,equity:share/done,distribution:dist.map((c,cat)=>({cat:cat,pct:c/done}))})}batch();};",
    ].join("");
  }

  let workerUrl = null;
  function getWorker() {
    if (typeof Worker === "undefined" || typeof Blob === "undefined") return null;
    try {
      if (!workerUrl) workerUrl = URL.createObjectURL(new Blob([workerSource()], { type: "application/javascript" }));
      return new Worker(workerUrl);
    } catch (e) {
      return null;
    }
  }

  function simulateEquityAsync(opts, onProgress) {
    const worker = getWorker();
    if (!worker) return simulateEquityChunked(opts, onProgress);
    return new Promise(function (resolve, reject) {
      worker.onmessage = function (ev) {
        const d = ev.data;
        if (d.done) {
          const names = E.HAND_NAMES_ZH;
          d.distribution = d.distribution.map(function (row) {
            return { cat: row.cat, pct: row.pct, name: names[row.cat] };
          });
          worker.terminate();
          resolve(d);
        } else if (onProgress) {
          onProgress(d.progress);
        }
      };
      worker.onerror = function (err) {
        worker.terminate();
        simulateEquityChunked(opts, onProgress).then(resolve, reject);
      };
      worker.postMessage({
        heroHole: opts.heroHole,
        board: opts.board || [],
        opponentCount: opts.opponentCount || 1,
        iterations: opts.iterations || 2000,
        tight: !!opts.tightOpponentRange,
        seed: opts.seed || (Math.random() * 1e9) | 0,
        chunkSize: opts.chunkSize || 400,
      });
    });
  }

  function holeUsedInBest(hole, ev) {
    if (!ev || !ev.bestFive) return true;
    return hole.some(function (c) {
      return ev.bestFive.indexOf(c) >= 0;
    });
  }

  function holeHelpsMadeHand(hole, ev) {
    if (!ev) return false;
    const hr = [C.rankOf(hole[0]), C.rankOf(hole[1])];
    const k = ev.kickers || [];
    if (ev.cat === 1) return hr.indexOf(k[0]) >= 0;
    if (ev.cat === 2) return hr.indexOf(k[0]) >= 0 || hr.indexOf(k[1]) >= 0;
    if (ev.cat === 3 || ev.cat === 7) return hr.indexOf(k[0]) >= 0;
    if (ev.cat === 6) return hr.indexOf(k[0]) >= 0 || hr.indexOf(k[1]) >= 0;
    if (ev.cat >= 4) return holeUsedInBest(hole, ev);
    return false;
  }

  function suitCounts(cards) {
    const n = [0, 0, 0, 0];
    for (let i = 0; i < cards.length; i++) n[C.suitOf(cards[i])]++;
    return n;
  }

  function straightCompleteRanks(cards) {
    const seen = new Array(13).fill(false);
    for (let i = 0; i < cards.length; i++) seen[C.rankOf(cards[i])] = true;
    const need = [];
    for (let high = 12; high >= 3; high--) {
      let miss = -1;
      let missCount = 0;
      for (let k = 0; k < 5; k++) {
        const r = high - k;
        if (!seen[r]) {
          missCount++;
          miss = r;
        }
      }
      if (missCount === 1) need.push(miss);
    }
    const wheel = [12, 0, 1, 2, 3];
    let miss = -1;
    let missCount = 0;
    for (let i = 0; i < 5; i++) {
      if (!seen[wheel[i]]) {
        missCount++;
        miss = wheel[i];
      }
    }
    if (missCount === 1) need.push(miss);
    const uniq = [];
    need.forEach(function (r) {
      if (uniq.indexOf(r) < 0) uniq.push(r);
    });
    return uniq;
  }

  function bucketForCategory(cat) {
    if (cat >= 8 || cat === 5) return "flush";
    if (cat === 4) return "straight";
    if (cat === 3 || cat === 6 || cat === 7) return "trips";
    if (cat === 2) return "twoPair";
    if (cat === 1) return "pair";
    return "other";
  }

  function enumerateOuts(hole, board) {
    const categories = { flush: [], straight: [], trips: [], twoPair: [], pair: [], other: [] };
    if (!hole || hole.length < 2 || !board || board.length < 3 || board.length >= 5) {
      return { categories: categories, all: [], count: 0 };
    }
    const known = hole.concat(board);
    const deck = remainingDeck(known);
    const base = E.evaluateBest(known);
    const seen = new Set();
    const all = [];

    function addOut(card, bucket) {
      if (seen.has(card)) return;
      seen.add(card);
      all.push(card);
      categories[bucket].push(card);
    }

    for (let i = 0; i < deck.length; i++) {
      const c = deck[i];
      const next = E.evaluateBest(known.concat([c]));
      if (E.compareEval(next, base) > 0 && next.cat > base.cat && holeHelpsMadeHand(hole, next)) {
        addOut(c, bucketForCategory(next.cat));
      }
    }

    const counts = suitCounts(known);
    for (let s = 0; s < 4; s++) {
      if (counts[s] === 4) {
        for (let i = 0; i < deck.length; i++) {
          if (C.suitOf(deck[i]) === s) addOut(deck[i], "flush");
        }
      }
    }

    const needRanks = straightCompleteRanks(known);
    if (needRanks.length && base.cat < 4) {
      for (let i = 0; i < deck.length; i++) {
        if (needRanks.indexOf(C.rankOf(deck[i])) >= 0) addOut(deck[i], "straight");
      }
    }

    return { categories: categories, all: all, count: all.length };
  }

  function ruleOf24(outCount, street) {
    if (street === "flop") return Math.min(100, outCount * 4);
    if (street === "turn") return Math.min(100, outCount * 2);
    if (street === "preflop") return 0;
    return 0;
  }

  function coachMetrics(state, heroSeat) {
    const p = state.players[heroSeat];
    const toCall = Math.max(0, state.currentBet - p.betThisStreet);
    const potOdds = toCall > 0 ? toCall / (state.potTotal + toCall) : 0;
    const breakEven = potOdds;
    const effective = Math.min(
      p.chips,
      Math.max.apply(
        null,
        state.players
          .filter(function (o) {
            return o.seat !== heroSeat && o.inHand && !o.folded;
          })
          .map(function (o) {
            return o.chips + o.betThisStreet;
          })
          .concat([0]),
      ),
    );
    const sprVal = effective / Math.max(1, state.potTotal);
    const outs = enumerateOuts(p.hole, state.board);
    const rule24 = ruleOf24(outs.count, state.street);
    const liveOpps = state.players.filter(function (o) {
      return o.seat !== heroSeat && o.inHand && !o.folded;
    }).length;
    return {
      potOdds: potOdds,
      breakEven: breakEven,
      spr: sprVal,
      outs: outs,
      rule24: rule24,
      toCall: toCall,
      pot: state.potTotal,
      liveOpps: liveOpps,
      effectiveStack: effective,
    };
  }

  function coachAdvice(equity, metrics) {
    const eq = equity && equity.equity != null ? equity.equity : 0;
    const toCall = metrics.toCall || 0;
    if (toCall <= 0) {
      if (eq >= 0.62) return { text: "价值加注", tone: "good", callEv: 0 };
      if (eq >= 0.45) return { text: "可控底池 / 过牌观察", tone: "mid", callEv: 0 };
      if (eq >= 0.32) return { text: "谨慎过牌，避免膨胀底池", tone: "mid", callEv: 0 };
      return { text: "过牌或弃牌，避免主动投入", tone: "bad", callEv: 0 };
    }
    const ev = eq * (metrics.pot + toCall) - toCall;
    if (eq >= metrics.breakEven + 0.06 && eq >= 0.55) return { text: "价值加注", tone: "good", callEv: ev };
    if (eq > metrics.breakEven + 0.025) return { text: "+EV 跟注", tone: "good", callEv: ev };
    if (eq + 0.015 >= metrics.breakEven) return { text: "边际跟注", tone: "mid", callEv: ev };
    return { text: "建议弃牌", tone: "bad", callEv: ev };
  }

  H.version = "phase4";
  H.Equity = {
    remainingDeck: remainingDeck,
    simulateEquity: simulateEquity,
    simulateEquityChunked: simulateEquityChunked,
    simulateEquityAsync: simulateEquityAsync,
    enumerateOuts: enumerateOuts,
    coachMetrics: coachMetrics,
    coachAdvice: coachAdvice,
    ruleOf24: ruleOf24,
  };
})(typeof window !== "undefined" ? window : globalThis);
