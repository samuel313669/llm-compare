import { CLASSIC_PAYOFF, EVO_PRESETS } from "./constants.js";
import { validatePD } from "./payoff.js";
import { STRATEGIES, STRATEGY_MAP } from "./strategies.js";
import { createRng } from "./prng.js";
import { applyNoise } from "./match.js";
import { runRoundRobin } from "./tournament.js";
import { normalizePopulation, runEvolution } from "./evolution.js";
import { strategyBadge } from "./badges.js";
import { heatColor, drawScoreRace, drawStackedArea, drawDonut } from "./charts.js";

const fmt = (n, d = 2) => Number(n).toFixed(d);
const pct = (r) => `${(r * 100).toFixed(1)}%`;

export function bootstrapGameTheoryLab(root = document) {
  if (root.__gameTheoryLabBooted) return;
  root.__gameTheoryLabBooted = true;

  const state = {
    payoff: { ...CLASSIC_PAYOFF },
    noise: 0,
    randomCoopProb: 0.5,
    sandbox: {
      mode: "ai",
      fighterA: "tft",
      fighterB: "prober",
      targetRounds: 20,
      speedMs: 420,
      playing: false,
      timer: null,
      seed: 2026152,
      rng: createRng(2026152),
      history: [],
      humanNext: "C",
    },
    rr: {
      includeSelfPlay: true,
      roundsPerMatch: 50,
      matrix: null,
      leaderboard: [],
      prevRanks: {},
    },
    evo: {
      activePreset: "invader",
      totalPop: 100,
      gens: 30,
      mechanism: "eliminate",
      elimK: 6,
      mutationRate: 0,
      noise: 0,
      roundsPerMatch: 25,
      weights: { ...EVO_PRESETS.invader.weights },
      initCounts: {},
      history: [],
      inspectedGen: 30,
      playing: false,
      timer: null,
    },
  };

  function $(id) {
    return root.getElementById(id);
  }

  function showToast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  function syncRange(input) {
    if (!input) return;
    input.style.setProperty("--control-value", input.value);
  }

  function updatePayoffUI() {
    const p = state.payoff;
    $("pm-cc").textContent = `${p.R}, ${p.R}`;
    $("pm-cd").textContent = `${p.S}, ${p.T}`;
    $("pm-dc").textContent = `${p.T}, ${p.S}`;
    $("pm-dd").textContent = `${p.P}, ${p.P}`;
    for (const key of ["t", "r", "p", "s"]) {
      const sl = $(`sl-${key}`);
      const val = $(`val-${key}`);
      if (sl) {
        sl.value = p[key.toUpperCase()];
        syncRange(sl);
      }
      if (val) val.textContent = p[key.toUpperCase()];
    }
    const v = validatePD(p);
    const box = $("pd-box");
    if (box) {
      box.classList.toggle("invalid", !v.isPD);
      $("pd-title").textContent = v.isPD ? "✓ 囚徒困境成立" : "⚠ 非标准囚徒困境";
      $("pd-hint").textContent = v.hint;
      $("pd-order").textContent = `${p.T} > ${p.R} > ${p.P} > ${p.S} ${v.validOrder ? "✓" : "✕"}`;
      $("pd-repeat").textContent = `2R=${2 * p.R} > T+S=${p.T + p.S} ${v.validRepeat ? "✓" : "✕"}`;
    }
    $("hdr-matrix").textContent = `R${p.R}·T${p.T}·P${p.P}·S${p.S}`;
  }

  function renderAgents() {
    const grid = $("agents-grid");
    if (!grid) return;
    grid.innerHTML = STRATEGIES.map(
      (s) => `
      <article class="agent-card" style="--c:${s.color};--t:${s.tint}">
        <div class="agent-badge">${strategyBadge(s.id, 36)}</div>
        <div class="agent-meta">
          <h3>${s.name} <span class="tag">${s.short}</span></h3>
          <p class="en">${s.enName}</p>
          <p class="sum">${s.summary}</p>
        </div>
        <details class="rule-card">
          <summary>规则说明</summary>
          <p>${s.ruleDetail}</p>
          <p><strong>优势：</strong>${s.strength}</p>
          <p><strong>弱点：</strong>${s.weakness}</p>
        </details>
      </article>`
    ).join("");
  }

  function resetSandbox() {
    const sb = state.sandbox;
    sb.history = [];
    sb.playing = false;
    sb.rng = createRng(sb.seed);
    clearInterval(sb.timer);
    sb.timer = null;
    renderSandbox();
  }

  function sandboxStep(humanAction = null) {
    const sb = state.sandbox;
    if (sb.history.length >= sb.targetRounds) return;
    const sA = STRATEGY_MAP[sb.fighterA];
    const sB = sb.mode === "human" ? null : STRATEGY_MAP[sb.fighterB];
    const histA = sb.history.map((h) => h.aActual);
    const histB = sb.history.map((h) => h.bActual);
    const r = sb.history.length;
    let rawA;
    let rawB;
    if (sb.mode === "human") {
      rawB = humanAction || sb.humanNext;
      rawA = sA.decide(histA, histB, state.payoff, r, sb.rng, {
        randomCoopProb: state.randomCoopProb,
      });
    } else {
      rawA = sA.decide(histA, histB, state.payoff, r, sb.rng, {
        randomCoopProb: state.randomCoopProb,
      });
      rawB = sB.decide(histB, histA, state.payoff, r, sb.rng, {
        randomCoopProb: state.randomCoopProb,
      });
    }
    const noiseProb = state.noise / 100;
    const resA = applyNoise(rawA, noiseProb, sb.rng);
    const resB = applyNoise(rawB, noiseProb, sb.rng);
    const payA =
      (resA.actual === "C" && resB.actual === "C"
        ? state.payoff.R
        : resA.actual === "D" && resB.actual === "C"
          ? state.payoff.T
          : resA.actual === "C" && resB.actual === "D"
            ? state.payoff.S
            : state.payoff.P);
    const payB =
      (resB.actual === "C" && resA.actual === "C"
        ? state.payoff.R
        : resB.actual === "D" && resA.actual === "C"
          ? state.payoff.T
          : resB.actual === "C" && resA.actual === "D"
            ? state.payoff.S
            : state.payoff.P);
    const prev = sb.history[sb.history.length - 1];
    const cumA = (prev?.cumA || 0) + payA;
    const cumB = (prev?.cumB || 0) + payB;
    sb.history.push({
      round: r + 1,
      aIntent: resA.intent,
      aActual: resA.actual,
      aFlipped: resA.flipped,
      bIntent: resB.intent,
      bActual: resB.actual,
      bFlipped: resB.flipped,
      payA,
      payB,
      cumA,
      cumB,
    });
    renderSandbox();
  }

  function renderSandbox() {
    const sb = state.sandbox;
    const sA = STRATEGY_MAP[sb.fighterA];
    const sB = sb.mode === "human" ? { name: "你", short: "YOU", color: "#2563EB" } : STRATEGY_MAP[sb.fighterB];
    $("sb-title").textContent =
      sb.mode === "human"
        ? `你 vs ${sA.name}`
        : `${sA.name} vs ${sB.name}`;
    $("fighter-a-badge").innerHTML = strategyBadge(sb.fighterA, 32);
    $("fighter-b-badge").innerHTML =
      sb.mode === "human" ? `<span class="you-badge">你</span>` : strategyBadge(sb.fighterB, 32);

    const timeline = $("round-timeline");
    timeline.innerHTML = sb.history
      .map(
        (h) => `
      <li class="round-item ${h.aFlipped || h.bFlipped ? "noisy" : ""}">
        <span class="num">#${h.round}</span>
        <span class="act a ${h.aActual === "C" ? "coop" : "def"}">${h.aActual}${h.aFlipped ? "⚡" : ""}</span>
        <span class="act b ${h.bActual === "C" ? "coop" : "def"}">${h.bActual}${h.bFlipped ? "⚡" : ""}</span>
        <span class="pay num">+${h.payA} / +${h.payB}</span>
        ${h.aFlipped || h.bFlipped ? `<span class="noise-tag">误传 ${h.aFlipped ? "A" : ""}${h.bFlipped ? "B" : ""}</span>` : ""}
      </li>`
      )
      .join("");

    const hist = sb.history;
    drawScoreRace(
      $("score-chart"),
      hist,
      sA.color,
      sB.color,
      sA.short,
      sB.short
    );
    $("sb-progress").textContent = `${hist.length} / ${sb.targetRounds} 轮`;
    $("human-controls").hidden = sb.mode !== "human";
    const sbBRow = $("sb-b-row");
    if (sbBRow) sbBRow.hidden = sb.mode === "human";
  }

  function loadMatchIntoSandbox(stratA, stratB, cell) {
    state.sandbox.mode = "ai";
    state.sandbox.fighterA = stratA;
    state.sandbox.fighterB = stratB;
    $("sb-mode").value = "ai";
    $("sb-a").value = stratA;
    $("sb-b").value = stratB;
    if (cell?.trace) {
      state.sandbox.history = cell.trace.map((t) => ({ ...t }));
      state.sandbox.playing = false;
      clearInterval(state.sandbox.timer);
      renderSandbox();
      root.querySelector("#section-sandbox")?.scrollIntoView({ behavior: "smooth" });
    } else resetSandbox();
  }

  function runRR() {
    const prev = { ...state.rr.prevRanks };
    const result = runRoundRobin({
      roundsPerMatch: state.rr.roundsPerMatch,
      includeSelfPlay: state.rr.includeSelfPlay,
      noisePct: state.noise,
      payoff: state.payoff,
      randomCoopProb: state.randomCoopProb,
    });
    result.leaderboard.forEach((row) => {
      row.delta = prev[row.id] ? prev[row.id] - row.rank : 0;
    });
    state.rr.matrix = result.matrix;
    state.rr.leaderboard = result.leaderboard;
    state.rr.prevRanks = Object.fromEntries(
      result.leaderboard.map((r) => [r.id, r.rank])
    );
    renderHeatmap();
    renderLeaderboard();
  }

  function renderHeatmap() {
    const wrap = $("heatmap");
    const matrix = state.rr.matrix;
    if (!matrix) return;
    let html = `<table class="hm"><thead><tr><th></th>`;
    for (const s of STRATEGIES) html += `<th>${s.short}</th>`;
    html += `</tr></thead><tbody>`;
    for (let i = 0; i < STRATEGIES.length; i++) {
      html += `<tr><th>${STRATEGIES[i].short}</th>`;
      for (let j = 0; j < STRATEGIES.length; j++) {
        const cell = matrix[i][j];
        if (!cell) {
          html += `<td><button class="hm-cell off" disabled>—</button></td>`;
        } else {
          const clr = heatColor(cell.avgA, state.payoff);
          html += `<td><button class="hm-cell" data-i="${i}" data-j="${j}" style="background:${clr.bg};color:${clr.fg}">${fmt(cell.avgA)}<small>${Math.round(cell.coopRateA * 100)}%C</small></button></td>`;
        }
      }
      html += `</tr>`;
    }
    html += `</tbody></table>`;
    wrap.innerHTML = html;
    wrap.querySelectorAll(".hm-cell[data-i]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = +btn.dataset.i;
        const j = +btn.dataset.j;
        loadMatchIntoSandbox(STRATEGIES[i].id, STRATEGIES[j].id, matrix[i][j]);
        showToast(`复盘：${STRATEGIES[i].name} vs ${STRATEGIES[j].name}`);
      });
    });
  }

  function renderLeaderboard() {
    const tbody = $("lb-body");
    tbody.innerHTML = state.rr.leaderboard
      .map((row) => {
        const s = STRATEGY_MAP[row.id];
        let delta = "—";
        if (row.delta > 0) delta = `▲${row.delta}`;
        else if (row.delta < 0) delta = `▼${Math.abs(row.delta)}`;
        return `<tr>
          <td class="num">${row.rank} <small>${delta}</small></td>
          <td>${strategyBadge(s.id, 20)} ${s.name}</td>
          <td class="num">${fmt(row.totalScore, 1)}</td>
          <td class="num">${fmt(row.avgRound)}</td>
          <td class="num">${Math.round(row.coopRate * 100)}%</td>
        </tr>`;
      })
      .join("");
    const win = state.rr.leaderboard[0];
    if (win) $("rr-winner").textContent = `冠军：${win.name}（${fmt(win.avgRound)}/轮）`;
  }

  function computeEvo() {
    const evo = state.evo;
    const { initCounts, history } = runEvolution({
      weights: evo.weights,
      totalPop: evo.totalPop,
      gens: evo.gens,
      mechanism: evo.mechanism,
      elimK: evo.elimK,
      mutationRate: evo.mutationRate,
      noisePct: evo.noise,
      roundsPerMatch: evo.roundsPerMatch,
      payoff: state.payoff,
      randomCoopProb: state.randomCoopProb,
    });
    evo.initCounts = initCounts;
    evo.history = history;
    evo.inspectedGen = evo.gens;
    renderEvo();
  }

  function evoSummary(genIdx) {
    const snap = state.evo.history[genIdx];
    if (!snap) return "";
    const ranked = STRATEGIES.map((s) => ({
      name: s.name,
      n: snap.counts[s.id],
      fit: snap.fitness[STRATEGIES.indexOf(s)],
    }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n);
    const top = ranked[0];
    const coop = Math.round(snap.coopRate * 100);
    return `第 ${snap.gen} 代：${top?.name || "—"} 占 ${top?.n || 0} 人，总体合作率 ${coop}%。${coop > 60 ? "合作生态稳固。" : coop < 35 ? "背叛压力上升，信任收缩。" : "多方拉锯，局势未明。"}`;
  }

  function renderEvo() {
    const evo = state.evo;
    const g = Math.min(evo.inspectedGen, evo.history.length - 1);
    const snap = evo.history[g];
    if (!snap) return;
    $("evo-gen-label").textContent = `第 ${g} / ${evo.gens} 代`;
    $("evo-slider-gen").max = evo.gens;
    $("evo-slider-gen").value = g;
    $("evo-summary").textContent = evoSummary(g);
    const conserved = evo.history.every((h) => h.total === evo.totalPop);
    $("evo-conserved").textContent = conserved
      ? `总人口 ${evo.totalPop} ✓ 守恒`
      : `⚠ 人口异常`;

    $("pop-editor").innerHTML = STRATEGIES.map((s) => {
      const w = Math.round(Number(evo.weights[s.id]) || 0);
      const cnt = evo.initCounts[s.id] ?? 0;
      return `<label class="pop-row"><span style="color:${s.color}">${s.short}</span>
        <input type="range" min="0" max="100" value="${w}" data-id="${s.id}" class="pop-sl">
        <span class="num">${cnt}</span></label>`;
    }).join("");

    $("pop-editor").querySelectorAll(".pop-sl").forEach((sl) => {
      sl.addEventListener("input", (e) => {
        evo.weights[e.target.dataset.id] = +e.target.value;
        evo.activePreset = "custom";
        evo.initCounts = normalizePopulation(evo.weights, evo.totalPop);
        renderEvoCountsOnly();
      });
    });

    drawStackedArea($("evo-area"), evo.history, STRATEGIES, g);
    drawDonut($("evo-donut"), snap.counts, STRATEGIES);
    $("evo-legend").innerHTML = STRATEGIES.map(
      (s) => `<span><i style="background:${s.color}"></i>${s.short} ${snap.counts[s.id]}</span>`
    ).join("");
  }

  function renderEvoCountsOnly() {
    const evo = state.evo;
    $("pop-editor").querySelectorAll(".pop-sl").forEach((sl) => {
      const id = sl.dataset.id;
      sl.parentElement.querySelector(".num").textContent =
        evo.initCounts[id] ?? 0;
    });
  }

  function exportJson() {
    const payload = {
      payoff: state.payoff,
      noise: state.noise,
      roundRobin: state.rr.leaderboard,
      evolution: state.evo.history,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "gametheory-lab-summary.json";
    a.click();
    URL.revokeObjectURL(a.href);
    showToast("已导出 JSON 摘要");
  }

  function applyPreset(key) {
    const preset = EVO_PRESETS[key];
    if (!preset) return;
    const evo = state.evo;
    evo.activePreset = key;
    evo.weights = { ...preset.weights };
    evo.mechanism = preset.mechanism;
    evo.elimK = preset.elimK;
    evo.mutationRate = preset.mutation;
    evo.noise = preset.noise;
    evo.gens = preset.gens;
    evo.roundsPerMatch = preset.rounds;
    state.payoff = { ...preset.payoff };
    state.noise = preset.noise;
    $("evo-noise").value = preset.noise;
    $("evo-gens").value = preset.gens;
    $("evo-mechanism").value = preset.mechanism;
    updatePayoffUI();
    computeEvo();
    runRR();
  }

  function fillStrategySelects() {
    const opts = STRATEGIES.map(
      (s) => `<option value="${s.id}">${s.name} (${s.short})</option>`
    ).join("");
    for (const id of ["sb-a", "sb-b"]) {
      const el = $(id);
      if (el) {
        el.innerHTML = opts;
        el.value = id === "sb-a" ? state.sandbox.fighterA : state.sandbox.fighterB;
      }
    }
  }

  function wireEvents() {
    for (const key of ["t", "r", "p", "s"]) {
      const K = key.toUpperCase();
      $(`sl-${key}`)?.addEventListener("input", (e) => {
        state.payoff[K] = +e.target.value;
        syncRange(e.target);
        updatePayoffUI();
        runRR();
        computeEvo();
      });
    }
    $("btn-classic-payoff")?.addEventListener("click", () => {
      state.payoff = { ...CLASSIC_PAYOFF };
      updatePayoffUI();
      runRR();
      computeEvo();
    });

    $("sl-noise")?.addEventListener("input", (e) => {
      state.noise = +e.target.value;
      $("val-noise").textContent = state.noise;
      syncRange(e.target);
    });

    $("sl-rand-coop")?.addEventListener("input", (e) => {
      state.randomCoopProb = +e.target.value / 100;
      $("val-rand-coop").textContent = e.target.value;
      syncRange(e.target);
    });

    $("sb-mode")?.addEventListener("change", (e) => {
      state.sandbox.mode = e.target.value;
      resetSandbox();
    });
    $("sb-a")?.addEventListener("change", (e) => {
      state.sandbox.fighterA = e.target.value;
      resetSandbox();
    });
    $("sb-b")?.addEventListener("change", (e) => {
      state.sandbox.fighterB = e.target.value;
      resetSandbox();
    });
    $("sb-rounds")?.addEventListener("change", (e) => {
      state.sandbox.targetRounds = +e.target.value;
    });
    $("sb-speed")?.addEventListener("input", (e) => {
      state.sandbox.speedMs = +e.target.value;
      syncRange(e.target);
    });

    $("btn-step")?.addEventListener("click", () => sandboxStep());
    $("btn-play")?.addEventListener("click", () => {
      const sb = state.sandbox;
      if (sb.playing) {
        sb.playing = false;
        clearInterval(sb.timer);
        $("btn-play").textContent = "自动播放";
        return;
      }
      sb.playing = true;
      $("btn-play").textContent = "暂停";
      sb.timer = setInterval(() => {
        if (sb.history.length >= sb.targetRounds) {
          sb.playing = false;
          clearInterval(sb.timer);
          $("btn-play").textContent = "自动播放";
          return;
        }
        sandboxStep();
      }, sb.speedMs);
    });
    $("btn-reset")?.addEventListener("click", resetSandbox);

    $("btn-human-c")?.addEventListener("click", () => sandboxStep("C"));
    $("btn-human-d")?.addEventListener("click", () => sandboxStep("D"));

    $("rr-self")?.addEventListener("change", (e) => {
      state.rr.includeSelfPlay = e.target.checked;
    });
    $("rr-rounds")?.addEventListener("change", (e) => {
      state.rr.roundsPerMatch = +e.target.value;
    });
    $("btn-run-rr")?.addEventListener("click", runRR);

    $("evo-gens")?.addEventListener("change", (e) => {
      state.evo.gens = +e.target.value;
    });
    $("evo-mechanism")?.addEventListener("change", (e) => {
      state.evo.mechanism = e.target.value;
    });
    $("evo-elim")?.addEventListener("change", (e) => {
      state.evo.elimK = +e.target.value;
    });
    $("evo-mut")?.addEventListener("change", (e) => {
      state.evo.mutationRate = +e.target.value;
    });
    $("evo-noise")?.addEventListener("change", (e) => {
      state.evo.noise = +e.target.value;
    });
    $("evo-rp")?.addEventListener("change", (e) => {
      state.evo.roundsPerMatch = +e.target.value;
    });
    $("btn-run-evo")?.addEventListener("click", computeEvo);
    $("btn-export")?.addEventListener("click", exportJson);

    $("evo-slider-gen")?.addEventListener("input", (e) => {
      state.evo.inspectedGen = +e.target.value;
      renderEvo();
    });

    $("btn-evo-play")?.addEventListener("click", () => {
      const evo = state.evo;
      if (evo.playing) {
        evo.playing = false;
        clearInterval(evo.timer);
        $("btn-evo-play").textContent = "播放演化";
        return;
      }
      evo.playing = true;
      evo.inspectedGen = 0;
      $("btn-evo-play").textContent = "暂停";
      evo.timer = setInterval(() => {
        if (evo.inspectedGen >= evo.gens) {
          evo.playing = false;
          clearInterval(evo.timer);
          $("btn-evo-play").textContent = "播放演化";
          return;
        }
        evo.inspectedGen += 1;
        renderEvo();
      }, 380);
    });

    $("btn-evo-step")?.addEventListener("click", () => {
      if (state.evo.inspectedGen < state.evo.gens) {
        state.evo.inspectedGen += 1;
        renderEvo();
      }
    });

    root.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
    });
  }

  renderAgents();
  fillStrategySelects();
  updatePayoffUI();
  wireEvents();
  resetSandbox();
  runRR();
  computeEvo();

  return state;
}

if (typeof document !== "undefined" && document.readyState !== "loading") {
  bootstrapGameTheoryLab(document);
} else if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => bootstrapGameTheoryLab(document));
}