(function (global) {
  "use strict";

  const H = global.HoldemEQ;
  const C = H.Cards;
  const E = H.Evaluator;

  function $(id) {
    return document.getElementById(id);
  }

  function cardHtml(card) {
    const suit = C.SUIT_CHARS[C.suitOf(card)];
    const red = suit === "h" || suit === "d";
    return '<span class="out-chip ' + (red ? "red" : "black") + '">' + C.cardPretty(card) + "</span>";
  }

  const App = {
    engine: null,
    canvas: null,
    coachOpen: true,
    simIters: 2000,
    tightRange: false,
    autoNext: true,
    mute: false,
    equityCache: null,
    simBusy: false,
    simToken: 0,
    auditOpen: false,
    history: [],
    replayIndex: -1,
    replaying: false,
    aiTimer: 0,
    nextTimer: 0,
    lastStreetKey: "",
    raf: 0,

    boot: function () {
      this.canvas = $("tableCanvas");
      this.engine = H.Engine.createEngine({
        smallBlind: 5,
        bigBlind: 10,
        startingChips: 1000,
        humanSeat: 0,
      });
      H.AI.assignAIPersonas(this.engine);
      this.bindUI();
      this.engine.startHand((Date.now() % 1000000000) >>> 0);
      this.capture("开局发牌，盲注已投入");
      this.syncControls();
      this.scheduleAI();
      this.requestEquity();
      this.loop();
      H.Audio.deal();
    },

    viewSnap: function () {
      if (this.replaying && this.history[this.replayIndex]) return this.history[this.replayIndex].snap;
      return this.engine.snapshot();
    },

    capture: function (note) {
      const snap = this.engine.snapshot();
      this.history.push({ note: note || "", snap: snap, logLen: this.engine.getState().log.length });
      if (this.history.length > 400) this.history.shift();
      this.renderLog();
    },

    bindUI: function () {
      const self = this;
      const map = [
        ["btnCoachToggle", function () { self.toggleCoach(); }],
        ["btnMute", function () { self.toggleMute(); }],
        ["btnAuto", function () { self.toggleAuto(); }],
        ["btnNextHand", function () { self.nextHand(true); }],
        ["btnReset", function () { self.resetStacks(); }],
        ["btnAudit", function () { self.toggleAudit(); }],
        ["actFold", function () { self.humanAct("fold"); }],
        ["actCheck", function () { self.humanAct("check"); }],
        ["actCall", function () { self.humanAct("call"); }],
        ["actRaise", function () { self.humanAct(self.raiseActionName(), +$("raiseSlider").value); }],
        ["actAllin", function () { self.humanAct("allin"); }],
        ["btnApplyCfg", function () { self.applyConfig(); }],
        ["btnPotAllin", function () { self.humanAct("allin"); }],
        ["btnReplay", function () { self.enterReplay(); }],
        ["btnReplayPrev", function () { self.stepReplay(-1); }],
        ["btnReplayNext", function () { self.stepReplay(1); }],
        ["btnReplayLive", function () { self.exitReplay(); }],
      ];
      map.forEach(function (pair) {
        $(pair[0]).addEventListener("click", function () {
          H.Audio.unlock();
          pair[1]();
        });
      });
      $("raiseSlider").addEventListener("input", function () {
        self.updateRaiseLabel();
      });
      $("selIters").addEventListener("change", function (e) {
        self.simIters = +e.target.value;
        self.requestEquity();
      });
      $("selRange").addEventListener("change", function (e) {
        self.tightRange = e.target.value === "tight";
        self.requestEquity();
      });
      document.querySelectorAll(".quick-bets .btn[data-frac]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          H.Audio.unlock();
          self.applyQuickBet(+btn.getAttribute("data-frac"));
        });
      });
      global.addEventListener("resize", function () {
        self.draw();
      });
    },

    raiseActionName: function () {
      const snap = this.engine.snapshot();
      const legal = this.engine.getLegalActions(0);
      if (legal.indexOf("raise") >= 0) return "raise";
      if (legal.indexOf("bet") >= 0) return "bet";
      return snap.currentBet > 0 ? "raise" : "bet";
    },

    toggleCoach: function () {
      this.coachOpen = !this.coachOpen;
      $("coachPanel").classList.toggle("collapsed", !this.coachOpen);
      $("btnCoachToggle").classList.toggle("on", this.coachOpen);
    },

    toggleMute: function () {
      this.mute = !this.mute;
      H.Audio.setMuted(this.mute);
      $("btnMute").textContent = this.mute ? "音效关" : "音效开";
      $("btnMute").classList.toggle("on", !this.mute);
    },

    toggleAuto: function () {
      this.autoNext = !this.autoNext;
      $("btnAuto").classList.toggle("on", this.autoNext);
    },

    toggleAudit: function () {
      this.auditOpen = !this.auditOpen;
      $("auditPanel").hidden = !this.auditOpen;
      $("btnAudit").classList.toggle("on", this.auditOpen);
      this.renderAudit();
    },

    applyConfig: function () {
      const sb = Math.max(1, +$("inpSB").value || 5);
      const bb = Math.max(sb + 1, +$("inpBB").value || 10);
      const stack = Math.max(bb * 10, +$("inpStack").value || 1000);
      $("inpSB").value = sb;
      $("inpBB").value = bb;
      $("inpStack").value = stack;
      this.engine = H.Engine.createEngine({
        smallBlind: sb,
        bigBlind: bb,
        startingChips: stack,
        humanSeat: 0,
      });
      H.AI.assignAIPersonas(this.engine);
      this.history = [];
      this.exitReplay();
      this.engine.startHand((Date.now() % 1000000000) >>> 0);
      this.capture("应用新盲注与筹码，重新开局");
      this.afterStateChange();
    },

    resetStacks: function () {
      const stack = Math.max(100, +$("inpStack").value || 1000);
      this.engine.resetStacks(stack);
      this.history = [];
      this.exitReplay();
      this.engine.startHand((Date.now() % 1000000000) >>> 0);
      this.capture("筹码已重置");
      this.afterStateChange();
    },

    nextHand: function (manual) {
      if (this.replaying) this.exitReplay();
      const snap = this.engine.snapshot();
      if (!snap.handComplete && !manual) return;
      if (!snap.handComplete && manual) return;
      const funded = snap.players.filter(function (p) { return p.chips > 0; }).length;
      if (funded < 2) {
        $("tableStatus").textContent = "可玩人数不足，请重置筹码。";
        return;
      }
      this.engine.startHand((Date.now() % 1000000000) >>> 0);
      this.capture("开始下一手");
      H.Audio.deal();
      this.afterStateChange();
    },

    humanAct: function (action, amount) {
      if (this.replaying) return;
      const snap = this.engine.snapshot();
      if (snap.handComplete || snap.actionSeat !== 0) return;
      const legal = this.engine.getLegalActions(0);
      if (legal.indexOf(action) < 0) return;
      try {
        this.engine.applyAction(0, action, amount);
      } catch (err) {
        $("tableStatus").textContent = String(err.message || err);
        return;
      }
      if (action === "fold") H.Audio.fold();
      else if (action === "check") H.Audio.check();
      else if (action === "raise" || action === "bet" || action === "allin") H.Audio.raise();
      else H.Audio.chip();
      this.capture("你选择了 " + action);
      this.afterStateChange();
    },

    applyQuickBet: function (frac) {
      const snap = this.engine.snapshot();
      if (snap.actionSeat !== 0 || snap.handComplete) return;
      const bounds = this.engine.getRaiseBounds(0);
      const p = snap.players[0];
      let target;
      if (snap.currentBet === 0) target = Math.max(bounds.minTo, Math.round(snap.potTotal * frac));
      else target = Math.round(p.betThisStreet + bounds.toCall + (snap.potTotal + bounds.toCall) * frac);
      if (target < bounds.minTo) target = bounds.minTo;
      if (target > bounds.maxTo) target = bounds.maxTo;
      $("raiseSlider").value = String(target);
      this.updateRaiseLabel();
      this.humanAct(this.raiseActionName(), target);
    },

    scheduleAI: function () {
      const self = this;
      clearTimeout(this.aiTimer);
      if (this.replaying) return;
      const snap = this.engine.snapshot();
      if (snap.handComplete) {
        this.onHandComplete();
        return;
      }
      if (snap.actionSeat === 0) {
        this.syncControls();
        return;
      }
      const seat = snap.actionSeat;
      if (seat < 0) return;
      const persona = this.engine.getState().players[seat].aiPersona;
      this.engine.getState().players[seat].aiStatus = "思考中";
      this.syncControls();
      const delay = 420 + ((persona && persona.id === "rock" ? 220 : 80) + Math.random() * 280);
      this.aiTimer = setTimeout(function () {
        if (self.replaying) return;
        const d = H.AI.runAIStep(self.engine);
        if (d) {
          if (d.action === "fold") H.Audio.fold();
          else if (d.action === "check") H.Audio.check();
          else if (d.action === "raise" || d.action === "bet" || d.action === "allin") H.Audio.raise();
          else H.Audio.chip();
          self.capture((self.engine.getState().players[seat].name || "AI") + " " + d.tag + "：" + d.reason);
        }
        self.afterStateChange();
      }, delay);
    },

    onHandComplete: function () {
      const snap = this.engine.snapshot();
      H.Audio.win();
      const names = (snap.winnersSummary && snap.winnersSummary.seats || []).map(function (s) {
        return snap.players[s].name;
      });
      $("tableStatus").textContent = names.length ? "本手结束，赢家：" + names.join("、") : "本手结束";
      this.syncControls();
      this.requestEquity();
      if (this.autoNext) {
        const self = this;
        clearTimeout(this.nextTimer);
        this.nextTimer = setTimeout(function () {
          if (!self.replaying && self.engine.snapshot().handComplete) self.nextHand(false);
        }, 2400);
      }
    },

    afterStateChange: function () {
      const snap = this.engine.snapshot();
      const key = snap.handId + ":" + snap.street + ":" + snap.board.length + ":" + snap.players[0].folded;
      if (key !== this.lastStreetKey) {
        this.lastStreetKey = key;
        this.requestEquity();
        if (snap.board.length) H.Audio.deal();
      }
      this.syncControls();
      this.renderLog();
      this.renderAudit();
      this.scheduleAI();
    },

    requestEquity: function () {
      const self = this;
      const snap = this.viewSnap();
      const hero = snap.players[0];
      if (!hero || !hero.hole || hero.hole.length < 2 || hero.folded) {
        this.equityCache = { equity: 0, winPct: 0, tiePct: 0, lossPct: 1, iterations: 0, distribution: [] };
        this.renderCoach();
        return;
      }
      const liveOpps = snap.players.filter(function (p) {
        return p.seat !== 0 && p.inHand && !p.folded;
      }).length;
      const token = ++this.simToken;
      this.simBusy = true;
      $("simStatus").textContent = "模拟中…";
      const opts = {
        heroHole: hero.hole.slice(),
        board: snap.board.slice(),
        opponentCount: Math.max(1, liveOpps),
        iterations: this.simIters,
        tightOpponentRange: this.tightRange,
        seed: (snap.handId * 997 + snap.board.length * 13 + this.simIters) >>> 0,
      };
      H.Equity.simulateEquityAsync(opts, function (p) {
        if (token !== self.simToken) return;
        $("simStatus").textContent = Math.round(p * 100) + "%";
      }).then(function (res) {
        if (token !== self.simToken) return;
        self.equityCache = res;
        self.simBusy = false;
        $("simStatus").textContent = res.iterations + " 次";
        self.renderCoach();
      }).catch(function () {
        if (token !== self.simToken) return;
        self.simBusy = false;
        $("simStatus").textContent = "模拟失败，已回退分片计算";
      });
    },

    renderCoach: function () {
      const snap = this.viewSnap();
      const metrics = H.Equity.coachMetrics(this.replaying ? this.metricState(snap) : this.engine.getState(), 0);
      const eq = this.equityCache;
      const win = eq ? eq.winPct : 0;
      const tie = eq ? eq.tiePct : 0;
      $("eqBar").innerHTML =
        '<i class="eq-win" style="width:' + (win * 100).toFixed(1) + '%"></i>' +
        '<i class="eq-tie" style="width:' + (tie * 100).toFixed(1) + '%"></i>' +
        '<i class="eq-loss"></i>';
      $("eqText").textContent = eq && eq.iterations
        ? "综合胜率 " + (eq.equity * 100).toFixed(1) + "%  ·  获胜 " + (win * 100).toFixed(1) + "%  ·  平局 " + (tie * 100).toFixed(1) + "%"
        : "正在计算真实蒙特卡洛胜率…";
      const ev = eq ? eq.equity * (metrics.pot + metrics.toCall) - metrics.toCall : 0;
      $("metricGrid").innerHTML =
        "<div><span>底池赔率</span><b>" + (metrics.potOdds * 100).toFixed(1) + "%</b></div>" +
        "<div><span>盈亏平衡胜率</span><b>" + (metrics.breakEven * 100).toFixed(1) + "%</b></div>" +
        "<div><span>跟注 EV</span><b>" + (metrics.toCall ? ev.toFixed(1) : "—") + "</b></div>" +
        "<div><span>SPR</span><b>" + metrics.spr.toFixed(2) + "</b></div>" +
        "<div><span>二四法则</span><b>" + (metrics.rule24 ? metrics.rule24.toFixed(0) + "%" : "—") + "</b></div>" +
        "<div><span>补牌数</span><b>" + metrics.outs.count + "</b></div>";
      const cats = [
        ["flush", "同花"],
        ["straight", "顺子"],
        ["trips", "三条/葫芦"],
        ["twoPair", "两对"],
        ["pair", "一对"],
        ["other", "其他"],
      ];
      let outsHtml = '<div class="tiny" style="margin-top:8px">补牌清单</div>';
      cats.forEach(function (pair) {
        const list = metrics.outs.categories[pair[0]] || [];
        if (!list.length) return;
        outsHtml += '<div class="tiny">' + pair[1] + " · " + list.length + '</div><div class="outs-list">' + list.map(cardHtml).join("") + "</div>";
      });
      if (!metrics.outs.count) outsHtml += '<div class="tiny">当前街暂无明确补牌，或尚未进入翻牌。</div>';
      $("outsWrap").innerHTML = outsHtml;
      const advice = H.Equity.coachAdvice(eq || { equity: 0 }, metrics);
      $("advice").className = "advice " + (advice.tone || "mid");
      $("advice").textContent = advice.text + (advice.callEv ? "  ·  EV " + advice.callEv.toFixed(1) : "");
      const dist = (eq && eq.distribution) || [];
      $("histDist").innerHTML = dist
        .map(function (row) {
          return '<div class="hist-row"><span>' + (row.name || "") + '</span><div class="hist-bar"><i style="width:' + (row.pct * 100).toFixed(1) + '%"></i></div><b class="tiny">' + (row.pct * 100).toFixed(1) + "%</b></div>";
        })
        .join("");
    },

    metricState: function (snap) {
      return {
        players: snap.players,
        currentBet: snap.currentBet,
        potTotal: snap.potTotal,
        board: snap.board,
        street: snap.street,
        button: snap.button,
      };
    },

    renderLog: function () {
      const log = this.engine.getState().log.slice(-80);
      $("gameLog").innerHTML = log
        .map(function (e) {
          const who = e.seat != null ? "座位" + e.seat + " " : "";
          const reason = e.reason ? '<span class="reason">' + e.reason + "</span>" : "";
          return "<div>#" + e.handId + " " + (e.street || "") + " " + who + (e.type || "") + (e.amount != null ? " " + e.amount : "") + (e.tag ? " [" + e.tag + "]" : "") + reason + "</div>";
        })
        .join("");
      $("gameLog").scrollTop = $("gameLog").scrollHeight;
    },

    renderAudit: function () {
      if (!this.auditOpen) return;
      const snap = this.viewSnap();
      const a = snap.audit;
      const integ = a.integrity || {};
      $("auditBox").innerHTML =
        "完整性：" + (integ.ok ? "通过" : "失败 " + (integ.reason || "")) +
        "<br>已发 " + a.dealt.length + " · 剩余 " + a.remaining.length +
        "<br>公共牌 " + snap.board.map(C.cardPretty).join(" ") +
        "<br>烧牌 " + (snap.burns || []).map(C.cardPretty).join(" ") +
        "<br>已发序列 " + a.dealt.map(C.cardLabel).join(" ");
    },

    syncControls: function () {
      const snap = this.engine.snapshot();
      const heroTurn = !this.replaying && !snap.handComplete && snap.actionSeat === 0;
      const legal = heroTurn ? this.engine.getLegalActions(0) : [];
      $("actFold").disabled = legal.indexOf("fold") < 0;
      $("actCheck").disabled = legal.indexOf("check") < 0;
      $("actCall").disabled = legal.indexOf("call") < 0;
      $("actRaise").disabled = legal.indexOf("raise") < 0 && legal.indexOf("bet") < 0;
      $("actAllin").disabled = legal.indexOf("allin") < 0;
      $("btnNextHand").disabled = !snap.handComplete || this.replaying;
      if (heroTurn) {
        const b = this.engine.getRaiseBounds(0);
        const slider = $("raiseSlider");
        slider.min = String(b.minTo);
        slider.max = String(b.maxTo);
        if (+slider.value < b.minTo || +slider.value > b.maxTo) slider.value = String(b.minTo);
        this.updateRaiseLabel();
        const toCall = b.toCall;
        $("actCall").textContent = toCall > 0 ? "跟注 " + toCall : "跟注";
        $("actRaise").textContent = legal.indexOf("bet") >= 0 ? "下注" : "加注";
        $("tableStatus").textContent = "轮到你行动" + (toCall ? "，需跟注 " + toCall : "，可以过牌或下注");
      } else if (!snap.handComplete) {
        const seat = snap.actionSeat;
        const name = seat >= 0 ? snap.players[seat].name : "";
        $("tableStatus").textContent = this.replaying ? "复盘模式" : name + " 正在思考…";
      }
      this.renderCoach();
    },

    updateRaiseLabel: function () {
      const v = $("raiseSlider").value;
      $("raiseLabel").textContent = "下注 / 加注至 " + v;
    },

    enterReplay: function () {
      if (!this.history.length) return;
      this.replaying = true;
      this.replayIndex = this.history.length - 1;
      clearTimeout(this.aiTimer);
      clearTimeout(this.nextTimer);
      this.syncControls();
    },

    stepReplay: function (dir) {
      if (!this.replaying) this.enterReplay();
      this.replayIndex = Math.max(0, Math.min(this.history.length - 1, this.replayIndex + dir));
      this.syncControls();
      this.requestEquity();
    },

    exitReplay: function () {
      this.replaying = false;
      this.replayIndex = -1;
      this.syncControls();
      this.scheduleAI();
    },

    bestFiveMap: function (snap) {
      const map = {};
      if (snap.street !== "showdown" && !(snap.handComplete && snap.board.length === 5)) return map;
      snap.players.forEach(function (p) {
        if (p.folded || !p.hole || p.hole.length < 2 || snap.board.length < 5) return;
        map[p.seat] = E.evaluate7(p.hole.concat(snap.board)).bestFive;
      });
      return map;
    },

    draw: function () {
      const snap = this.viewSnap();
      let heroEval = "";
      const hero = snap.players[0];
      if (hero && hero.hole && hero.hole.length === 2 && snap.board.length >= 3) {
        heroEval = E.describeEval(E.evaluateBest(hero.hole.concat(snap.board)));
      } else if (hero && hero.hole && hero.hole.length === 2) {
        heroEval = C.cardPretty(hero.hole[0]) + " " + C.cardPretty(hero.hole[1]);
      }
      H.Render.drawTable(this.canvas, {
        snap: snap,
        bestFive: this.bestFiveMap(snap),
        heroEval: heroEval,
        revealAll: snap.street === "showdown",
      });
    },

    loop: function () {
      const self = this;
      this.draw();
      this.raf = requestAnimationFrame(function () {
        self.loop();
      });
    },
  };

  H.App = App;
  H.version = "phase5";

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      App.boot();
    });
  } else {
    App.boot();
  }
})(typeof window !== "undefined" ? window : globalThis);
