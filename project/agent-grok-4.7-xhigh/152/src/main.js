import { CLASSIC_PAYOFF, DEFAULT_POP, EVO_PRESETS } from "./constants.js";
import { validatePD } from "./payoff.js";
import { STRATEGIES, STRATEGY_MAP, HUMAN_STRATEGY } from "./strategies.js";
import { createMatch, stepMatch, summarizeMatch } from "./match.js";
import { runRoundRobin } from "./tournament.js";
import {
  interpretHistory,
  normalizePopulation,
  runEvolution,
} from "./evolution.js";
import { strategyBadge } from "./badges.js";
import { drawDonut, drawScoreRace, drawStackedArea, heatColor } from "./charts.js";

const fmt = (n, d = 1) => Number(n).toFixed(d);
const pct = (r) => `${(r * 100).toFixed(1)}%`;

export function bootstrapGameTheoryLab(root = document) {
  if (root.documentElement && root.documentElement.dataset.gtlabBooted) return;
  if (root.documentElement) root.documentElement.dataset.gtlabBooted = "1";

  const $ = (id) => root.getElementById(id);

  const state = {
    payoff: { ...CLASSIC_PAYOFF },
    noise: 0,
    randomCoopProb: 0.5,
    sandbox: {
      mode: "ai",
      fighterA: "tft",
      fighterB: "prober",
      rounds: 24,
      speed: 420,
      playing: false,
      timer: null,
      seed: 2026152,
      match: null,
      replay: null,
      playhead: 0,
    },
    rr: {
      includeSelfPlay: true,
      rounds: 40,
      result: null,
      prevRanks: {},
    },
    evo: {
      preset: "invader",
      pop: DEFAULT_POP,
      gens: 32,
      mechanism: "eliminate",
      elimK: 8,
      mutation: 0,
      noise: 0,
      rounds: 24,
      weights: { ...EVO_PRESETS.invader.weights },
      result: null,
      gen: 0,
      playing: false,
      timer: null,
    },
  };

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => {
      el.hidden = true;
    }, 2400);
  }

  function fillSelect(sel, selected) {
    sel.innerHTML = STRATEGIES.map(
      (s) => `<option value="${s.id}" ${s.id === selected ? "selected" : ""}>${s.name} · ${s.short}</option>`
    ).join("");
  }

  function renderAgents() {
    $("agents-grid").innerHTML = STRATEGIES.map(
      (s) => `<button type="button" class="agent-card" data-id="${s.id}">
        <div class="top">${strategyBadge(s, 42)}<div><h3>${s.name}</h3><div class="en">${s.enName} · ${s.short}</div></div></div>
        <p>${s.summary}</p>
        <span class="tag">${s.tag}</span>
      </button>`
    ).join("");
    $("agents-grid").querySelectorAll(".agent-card").forEach((btn) => {
      const show = () => showAgent(btn.dataset.id, btn);
      btn.addEventListener("mouseenter", show);
      btn.addEventListener("click", show);
    });
  }

  function showAgent(id, btn) {
    const s = STRATEGY_MAP[id];
    $("agents-grid").querySelectorAll(".agent-card").forEach((el) => el.classList.remove("active"));
    if (btn) btn.classList.add("active");
    const box = $("agent-detail");
    box.hidden = false;
    box.innerHTML = `<h3>${strategyBadge(s, 36)} ${s.name}（${s.enName}）</h3>
      <p>${s.ruleDetail}</p>
      <p><b>优势：</b>${s.strength}</p>
      <p><b>弱点：</b>${s.weakness}</p>`;
  }

  function updatePayoffUI() {
    const p = state.payoff;
    $("sl-t").value = p.T;
    $("sl-r").value = p.R;
    $("sl-p").value = p.P;
    $("sl-s").value = p.S;
    $("val-t").textContent = p.T;
    $("val-r").textContent = p.R;
    $("val-p").textContent = p.P;
    $("val-s").textContent = p.S;
    $("pm-cc").textContent = `${p.R} / ${p.R}`;
    $("pm-cd").textContent = `${p.S} / ${p.T}`;
    $("pm-dc").textContent = `${p.T} / ${p.S}`;
    $("pm-dd").textContent = `${p.P} / ${p.P}`;
    $("hdr-matrix").textContent = `R${p.R} T${p.T} P${p.P} S${p.S}`;
    const v = validatePD(p);
    $("pd-box").className = `pd-box ${v.isPD ? "ok" : "bad"}`;
    $("pd-title").textContent = v.isPD ? "囚徒困境条件成立" : "当前矩阵偏离标准囚徒困境";
    $("pd-checks").innerHTML = v.checks
      .map((c) => `<li>${c.ok ? "满足" : "未满足"} ${c.formula} · ${c.detail}</li>`)
      .join("");
    $("pd-hint").textContent = v.hint;
  }

  function currentTrace() {
    if (state.sandbox.replay) return state.sandbox.replay.trace.slice(0, state.sandbox.playhead);
    return state.sandbox.match ? state.sandbox.match.trace : [];
  }

  function fighterMeta(id) {
    return id === "human" ? HUMAN_STRATEGY : STRATEGY_MAP[id];
  }

  function renderFighters() {
    const a = fighterMeta(state.sandbox.mode === "human" ? "human" : state.sandbox.fighterA);
    const b = fighterMeta(state.sandbox.fighterB);
    $("fighter-a").innerHTML = `${strategyBadge(a, 44)}<div><h4>${a.name}</h4><div class="muted">${a.short}</div></div>`;
    $("fighter-b").innerHTML = `${strategyBadge(b, 44)}<div><h4>${b.name}</h4><div class="muted">${b.short}</div></div>`;
  }

  function renderTimeline() {
    const trace = currentTrace();
    const last = trace[trace.length - 1];
    $("score-a").textContent = `A ${last ? last.cumA : 0}`;
    $("score-b").textContent = `B ${last ? last.cumB : 0}`;
    const total = state.sandbox.replay ? state.sandbox.replay.rounds : state.sandbox.rounds;
    $("sb-progress").textContent = `第 ${trace.length} / ${total} 轮`;
    $("round-timeline").innerHTML = trace
      .map((row) => {
        const flipA = row.aFlipped ? `<span class="flip">意图 ${row.aIntent} → 实际 ${row.aActual}</span>` : "";
        const flipB = row.bFlipped ? `<span class="flip">意图 ${row.bIntent} → 实际 ${row.bActual}</span>` : "";
        return `<li>
          <span class="num">#${row.round}</span>
          <span>A <b class="act ${row.aActual}">${row.aActual}</b> ${flipA} · B <b class="act ${row.bActual}">${row.bActual}</b> ${flipB}</span>
          <span class="num">+${row.payA} / +${row.payB}</span>
        </li>`;
      })
      .join("");
    if (last) {
      $("pay-flash").textContent = `本轮收益 A +${last.payA}，B +${last.payB}${
        last.aFlipped || last.bFlipped ? " · 本轮出现误传翻转" : ""
      }`;
    } else {
      $("pay-flash").textContent = "对局尚未开始，点击单步或等待自动播放。";
    }
    const a = fighterMeta(state.sandbox.mode === "human" ? "human" : state.sandbox.fighterA);
    const b = fighterMeta(state.sandbox.fighterB);
    drawScoreRace($("score-chart"), trace, a.color, b.color);
    $("round-timeline").scrollTop = $("round-timeline").scrollHeight;
  }

  function stopSandbox() {
    state.sandbox.playing = false;
    if (state.sandbox.timer) {
      clearTimeout(state.sandbox.timer);
      state.sandbox.timer = null;
    }
  }

  function resetSandbox(keepReplay) {
    stopSandbox();
    state.sandbox.rounds = Math.max(5, Math.min(200, Number($("sb-rounds").value) || 24));
    if (!keepReplay) {
      state.sandbox.replay = null;
      state.sandbox.playhead = 0;
    }
    const a = state.sandbox.mode === "human" ? "human" : state.sandbox.fighterA;
    state.sandbox.match = createMatch({
      stratA: a,
      stratB: state.sandbox.fighterB,
      rounds: state.sandbox.rounds,
      noisePct: state.noise,
      payoff: state.payoff,
      seed: state.sandbox.seed,
      randomCoopProb: state.randomCoopProb,
    });
    $("human-controls").hidden = state.sandbox.mode !== "human";
    $("sb-b-row").hidden = false;
    $("sb-a").disabled = state.sandbox.mode === "human";
    renderFighters();
    renderTimeline();
    $("sb-status").textContent =
      state.sandbox.mode === "human"
        ? "人机对战：请选择合作或背叛推进一轮。"
        : `当前对局：${fighterMeta(a).name} vs ${fighterMeta(state.sandbox.fighterB).name}`;
  }

  function sandboxFinished() {
    if (state.sandbox.replay) return state.sandbox.playhead >= state.sandbox.replay.trace.length;
    return !state.sandbox.match || state.sandbox.match.done;
  }

  function stepSandbox(humanAction) {
    if (state.sandbox.replay) {
      if (state.sandbox.playhead < state.sandbox.replay.trace.length) {
        state.sandbox.playhead += 1;
        renderTimeline();
      }
      return;
    }
    if (!state.sandbox.match || state.sandbox.match.done) return;
    if (state.sandbox.mode === "human" && humanAction !== "C" && humanAction !== "D") {
      toast("请先选择本轮合作或背叛");
      return;
    }
    stepMatch(state.sandbox.match, humanAction);
    renderTimeline();
  }

  function playSandbox() {
    if (state.sandbox.mode === "human") {
      toast("人机模式请用合作 / 背叛按钮逐轮推进");
      return;
    }
    if (sandboxFinished()) resetSandbox(Boolean(state.sandbox.replay));
    state.sandbox.playing = true;
    const tick = () => {
      if (!state.sandbox.playing) return;
      if (sandboxFinished()) {
        stopSandbox();
        return;
      }
      stepSandbox();
      state.sandbox.timer = setTimeout(tick, state.sandbox.speed);
    };
    tick();
  }

  function loadReplay(cell, idA, idB) {
    stopSandbox();
    state.sandbox.mode = "ai";
    $("sb-mode").value = "ai";
    state.sandbox.fighterA = idA;
    state.sandbox.fighterB = idB;
    $("sb-a").value = idA;
    $("sb-b").value = idB;
    $("sb-rounds").value = cell.rounds;
    state.sandbox.replay = cell;
    state.sandbox.playhead = 0;
    state.sandbox.rounds = cell.rounds;
    resetSandbox(true);
    $("sb-status").textContent = `正在复盘锦标赛对局：${STRATEGY_MAP[idA].name} vs ${STRATEGY_MAP[idB].name}`;
    $("section-sandbox").scrollIntoView({ behavior: "smooth", block: "start" });
    playSandbox();
  }

  function renderHeatmap() {
    const result = state.rr.result;
    if (!result) return;
    const scores = [];
    result.matrix.forEach((row) =>
      row.forEach((cell) => {
        if (cell) scores.push(cell.totalA);
      })
    );
    const min = Math.min(...scores);
    const max = Math.max(...scores);
    const head = `<tr><th></th>${STRATEGIES.map((s) => `<th>${s.short}</th>`).join("")}</tr>`;
    const body = STRATEGIES.map((rowS, i) => {
      const cells = STRATEGIES.map((colS, j) => {
        const cell = result.matrix[i][j];
        if (!cell) return `<td>—</td>`;
        return `<td><button type="button" class="heat-cell" data-i="${i}" data-j="${j}" style="background:${heatColor(
          cell.totalA,
          min,
          max
        )}">${cell.totalA}</button></td>`;
      }).join("");
      return `<tr><th>${rowS.short}</th>${cells}</tr>`;
    }).join("");
    $("heatmap").innerHTML = `<table class="heat-table">${head}${body}</table>`;
    $("heatmap").querySelectorAll(".heat-cell").forEach((btn) => {
      btn.addEventListener("mouseenter", () => showHeatTip(Number(btn.dataset.i), Number(btn.dataset.j)));
      btn.addEventListener("focus", () => showHeatTip(Number(btn.dataset.i), Number(btn.dataset.j)));
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.i);
        const j = Number(btn.dataset.j);
        loadReplay(result.matrix[i][j], STRATEGIES[i].id, STRATEGIES[j].id);
      });
    });
  }

  function showHeatTip(i, j) {
    const cell = state.rr.result.matrix[i][j];
    const tip = $("heat-tip");
    if (!cell) {
      tip.hidden = true;
      return;
    }
    tip.hidden = false;
    tip.innerHTML = `<b>${STRATEGIES[i].name}</b> vs <b>${STRATEGIES[j].name}</b> · ${cell.rounds} 轮<br>
      总分 ${cell.totalA} : ${cell.totalB} · 单局均分 ${fmt(cell.avgA, 2)} / ${fmt(cell.avgB, 2)}<br>
      合作率 ${pct(cell.coopRateA)} / ${pct(cell.coopRateB)} · 误传 ${cell.flips} 次<br>
      点击该单元格可跳转沙盒逐步复盘。`;
  }

  function rankMark(delta) {
    if (delta > 0) return `<span class="rank-up">↑${delta}</span>`;
    if (delta < 0) return `<span class="rank-down">↓${-delta}</span>`;
    return `<span class="muted">·</span>`;
  }

  function renderLeaderboard() {
    const rows = state.rr.result.leaderboard;
    $("lb-body").innerHTML = rows
      .map(
        (r) => `<tr>
        <td class="num">${r.rank}</td>
        <td>${r.name}</td>
        <td class="num">${r.totalScore}</td>
        <td class="num">${fmt(r.avgRound, 2)}</td>
        <td class="num">${pct(r.coopRate)}</td>
        <td>${rankMark(r.rankDelta)}</td>
      </tr>`
      )
      .join("");
    const top = rows[0];
    $("rr-winner").textContent = `本届冠军：${top.name}，总分 ${top.totalScore}，场均合作率 ${pct(top.coopRate)}`;
  }

  function runTournament() {
    state.rr.includeSelfPlay = $("rr-self").checked;
    state.rr.rounds = Math.max(8, Math.min(200, Number($("rr-rounds").value) || 40));
    const result = runRoundRobin({
      roundsPerMatch: state.rr.rounds,
      includeSelfPlay: state.rr.includeSelfPlay,
      noisePct: state.noise,
      payoff: state.payoff,
      randomCoopProb: state.randomCoopProb,
      seedBase: 7000 + state.noise * 13,
      previousRanks: state.rr.prevRanks,
    });
    state.rr.result = result;
    state.rr.prevRanks = result.ranks;
    $("rr-noise-label").textContent = `${state.noise}%`;
    renderHeatmap();
    renderLeaderboard();
  }

  function renderPopEditor() {
    $("pop-editor").innerHTML = STRATEGIES.map((s) => {
      const w = state.evo.weights[s.id] ?? 0;
      return `<div class="pop-row"><span>${s.short}</span>
        <input type="range" min="0" max="100" value="${w}" data-id="${s.id}" class="pop-sl" />
        <span class="num" data-val="${s.id}">${w}</span></div>`;
    }).join("");
    $("pop-editor").querySelectorAll(".pop-sl").forEach((sl) => {
      sl.addEventListener("input", () => {
        state.evo.weights[sl.dataset.id] = Number(sl.value);
        $("pop-editor").querySelector(`[data-val="${sl.dataset.id}"]`).textContent = sl.value;
      });
    });
  }

  function readEvoControls() {
    state.evo.pop = Math.max(40, Math.min(240, Number($("evo-pop").value) || DEFAULT_POP));
    state.evo.gens = Math.max(5, Math.min(80, Number($("evo-gens").value) || 32));
    state.evo.mechanism = $("evo-mechanism").value;
    state.evo.elimK = Math.max(1, Math.min(24, Number($("evo-elim").value) || 8));
    state.evo.mutation = Math.max(0, Number($("evo-mut").value) || 0);
    state.evo.noise = Math.max(0, Math.min(50, Number($("evo-noise").value) || 0));
    state.evo.rounds = Math.max(8, Math.min(80, Number($("evo-rp").value) || 24));
  }

  function applyPreset(key) {
    const preset = EVO_PRESETS[key];
    state.evo.preset = key;
    state.evo.weights = { ...preset.weights };
    state.evo.mechanism = preset.mechanism;
    state.evo.elimK = preset.elimK;
    state.evo.mutation = preset.mutation;
    state.evo.noise = preset.noise;
    state.evo.gens = preset.gens;
    state.evo.rounds = preset.rounds;
    state.payoff = { ...preset.payoff };
    $("evo-mechanism").value = preset.mechanism;
    $("evo-elim").value = preset.elimK;
    $("evo-mut").value = preset.mutation;
    $("evo-noise").value = preset.noise;
    $("evo-gens").value = preset.gens;
    $("evo-rp").value = preset.rounds;
    renderPopEditor();
    updatePayoffUI();
    runEvo(true);
    toast(`已载入剧本：${preset.name}`);
  }

  function stopEvo() {
    state.evo.playing = false;
    if (state.evo.timer) {
      clearTimeout(state.evo.timer);
      state.evo.timer = null;
    }
  }

  function renderEvo() {
    const result = state.evo.result;
    if (!result) return;
    const gen = Math.max(0, Math.min(state.evo.gen, result.history.length - 1));
    state.evo.gen = gen;
    const snap = result.history[gen];
    $("evo-slider-gen").max = String(result.history.length - 1);
    $("evo-slider-gen").value = String(gen);
    $("evo-gen-label").textContent = `第 ${gen} / ${result.history.length - 1} 代`;
    $("evo-conserved").textContent = `人口守恒：${snap.total} / ${state.evo.pop}`;
    $("evo-summary").textContent = interpretHistory(result.history.slice(0, gen + 1));
    drawStackedArea($("evo-area"), result.history, gen);
    drawDonut($("evo-donut"), snap.counts);
    $("evo-legend").innerHTML = STRATEGIES.map((s) => {
      const n = snap.counts[s.id] || 0;
      const share = snap.total ? ((n / snap.total) * 100).toFixed(1) : "0.0";
      return `<div><i class="swatch" style="background:${s.color}"></i>${s.name} · ${n}（${share}%） · 适应度 ${fmt(
        snap.fitness[STRATEGIES.indexOf(s)],
        2
      )}</div>`;
    }).join("");
  }

  function runEvo(fromStart) {
    stopEvo();
    readEvoControls();
    const result = runEvolution({
      weights: state.evo.weights,
      totalPop: state.evo.pop,
      gens: state.evo.gens,
      mechanism: state.evo.mechanism,
      elimK: state.evo.elimK,
      mutationRate: state.evo.mutation,
      noisePct: state.evo.noise,
      roundsPerMatch: state.evo.rounds,
      payoff: state.payoff,
      randomCoopProb: state.randomCoopProb,
    });
    const conserved = result.history.every((h) => h.total === state.evo.pop);
    if (!conserved) toast("警告：检测到人口不守恒");
    state.evo.result = result;
    state.evo.gen = fromStart ? 0 : result.history.length - 1;
    renderEvo();
  }

  function playEvo() {
    if (!state.evo.result) runEvo(true);
    if (state.evo.gen >= state.evo.result.history.length - 1) state.evo.gen = 0;
    state.evo.playing = true;
    const tick = () => {
      if (!state.evo.playing) return;
      if (state.evo.gen >= state.evo.result.history.length - 1) {
        stopEvo();
        renderEvo();
        return;
      }
      state.evo.gen += 1;
      renderEvo();
      state.evo.timer = setTimeout(tick, 280);
    };
    tick();
  }

  function exportJson() {
    const payload = {
      lab: "GameTheory Lab",
      exportedAt: new Date().toISOString(),
      payoff: state.payoff,
      noisePct: state.noise,
      randomCoopProb: state.randomCoopProb,
      sandbox: {
        mode: state.sandbox.mode,
        fighterA: state.sandbox.fighterA,
        fighterB: state.sandbox.fighterB,
        trace: currentTrace(),
      },
      tournament: state.rr.result
        ? {
            includeSelfPlay: state.rr.includeSelfPlay,
            rounds: state.rr.rounds,
            leaderboard: state.rr.result.leaderboard,
          }
        : null,
      evolution: state.evo.result
        ? {
            preset: state.evo.preset,
            pop: state.evo.pop,
            mechanism: state.evo.mechanism,
            summary: state.evo.result.summary,
            history: state.evo.result.history.map((h) => ({
              gen: h.gen,
              counts: h.counts,
              total: h.total,
              coopRate: h.coopRate,
            })),
          }
        : null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "gametheory-lab-summary.json";
    a.click();
    URL.revokeObjectURL(url);
    toast("已导出当前实验 JSON 摘要");
  }

  function bind() {
    fillSelect($("sb-a"), state.sandbox.fighterA);
    fillSelect($("sb-b"), state.sandbox.fighterB);
    $("sb-mode").addEventListener("change", () => {
      state.sandbox.mode = $("sb-mode").value;
      resetSandbox(false);
    });
    $("sb-a").addEventListener("change", () => {
      state.sandbox.fighterA = $("sb-a").value;
      resetSandbox(false);
    });
    $("sb-b").addEventListener("change", () => {
      state.sandbox.fighterB = $("sb-b").value;
      resetSandbox(false);
    });
    $("sb-rounds").addEventListener("change", () => resetSandbox(false));
    $("sb-speed").addEventListener("input", () => {
      state.sandbox.speed = Number($("sb-speed").value);
      $("val-speed").textContent = String(state.sandbox.speed);
    });
    $("sl-noise").addEventListener("input", () => {
      state.noise = Number($("sl-noise").value);
      $("val-noise").textContent = String(state.noise);
      $("hdr-noise").textContent = `噪声 ${state.noise}%`;
      $("rr-noise-label").textContent = `${state.noise}%`;
    });
    $("sl-noise").addEventListener("change", () => {
      resetSandbox(false);
      runTournament();
    });
    $("sl-rand-coop").addEventListener("input", () => {
      state.randomCoopProb = Number($("sl-rand-coop").value) / 100;
      $("val-rand-coop").textContent = $("sl-rand-coop").value;
    });
    $("btn-step").addEventListener("click", () => stepSandbox());
    $("btn-play").addEventListener("click", playSandbox);
    $("btn-pause").addEventListener("click", () => {
      stopSandbox();
      toast("沙盒已暂停");
    });
    $("btn-reset").addEventListener("click", () => resetSandbox(false));
    $("btn-human-c").addEventListener("click", () => stepSandbox("C"));
    $("btn-human-d").addEventListener("click", () => stepSandbox("D"));

    ["t", "r", "p", "s"].forEach((key) => {
      $(`sl-${key}`).addEventListener("input", () => {
        state.payoff[key.toUpperCase()] = Number($(`sl-${key}`).value);
        updatePayoffUI();
        resetSandbox(false);
      });
    });
    $("btn-classic-payoff").addEventListener("click", () => {
      state.payoff = { ...CLASSIC_PAYOFF };
      updatePayoffUI();
      resetSandbox(false);
      runTournament();
      toast("已恢复经典收益矩阵");
    });

    $("btn-run-rr").addEventListener("click", runTournament);
    $("rr-self").addEventListener("change", runTournament);
    $("rr-rounds").addEventListener("change", runTournament);

    document.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
    });
    $("btn-run-evo").addEventListener("click", () => runEvo(true));
    $("btn-evo-play").addEventListener("click", playEvo);
    $("btn-evo-pause").addEventListener("click", () => {
      stopEvo();
      toast("演化播放已暂停");
    });
    $("btn-evo-step").addEventListener("click", () => {
      stopEvo();
      if (!state.evo.result) runEvo(true);
      if (state.evo.gen < state.evo.result.history.length - 1) state.evo.gen += 1;
      renderEvo();
    });
    $("evo-slider-gen").addEventListener("input", () => {
      stopEvo();
      state.evo.gen = Number($("evo-slider-gen").value);
      renderEvo();
    });
    $("btn-export").addEventListener("click", exportJson);
    window.addEventListener("resize", () => {
      renderTimeline();
      renderEvo();
    });
  }

  renderAgents();
  showAgent("tft");
  renderPopEditor();
  updatePayoffUI();
  bind();
  resetSandbox(false);
  runTournament();
  applyPreset("invader");
  playSandbox();
  playEvo();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => bootstrapGameTheoryLab(document));
  } else {
    bootstrapGameTheoryLab(document);
  }
}

export function getGameTheoryLabExports() {
  return {
    CLASSIC_PAYOFF,
    STRATEGIES,
    validatePD,
    runRoundRobin,
    runEvolution,
    normalizePopulation,
    bootstrapGameTheoryLab,
  };
}
