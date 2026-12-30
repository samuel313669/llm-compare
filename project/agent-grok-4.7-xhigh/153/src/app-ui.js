import { MICRO_PRESETS, MICRO_SHOCKS, MACRO_CONST } from "./constants.js";
import { clamp, fmt, fmtSign, quarterLabel } from "./utils.js";
import { createMicroState, solveMicro, elasticityTag, applyMicroPreset } from "./micro.js";
import {
  createMacroState,
  initMacroBaseline,
  stepMacroCore,
  triggerMacroShock,
  applyScenario,
  calcTaylorRate,
  calcMoneyMultiplier,
} from "./macro.js";
import { renderMicroChart, hitTestMicro, applyMicroDrag } from "./render-micro.js";
import { createFlowParticles, renderFlowDiagram } from "./render-flow.js";
import {
  renderTimeSeries,
  hitTestTimeSeries,
  formatSnapshot,
  renderPhillips,
  hitTestPhillips,
} from "./render-charts.js";

function $(id) {
  return document.getElementById(id);
}

function syncSliderVisual(el) {
  if (!el) return;
  const min = parseFloat(el.min || "0");
  const max = parseFloat(el.max || "100");
  const val = parseFloat(el.value || "0");
  const pct = max > min ? clamp(((val - min) / (max - min)) * 100, 0, 100) : 0;
  el.style.setProperty("--slider-progress", pct.toFixed(2) + "%");
}

function gradeOf(score) {
  if (score >= 88) return ["A", "grade-a"];
  if (score >= 75) return ["B", "grade-b"];
  if (score >= 60) return ["C", "grade-c"];
  return ["D", "grade-d"];
}

function pointerPos(canvas, ev) {
  const rect = canvas.getBoundingClientRect();
  const src = ev.touches && ev.touches[0] ? ev.touches[0] : ev;
  return { x: src.clientX - rect.left, y: src.clientY - rect.top };
}

export function bootstrapMacroEconSim(root = document) {
  if (root.__macroEconSimBooted) return;
  root.__macroEconSimBooted = true;

  const micro = createMicroState();
  const macro = createMacroState();
  initMacroBaseline(macro);

  const ui = {
    view: "overview",
    microHover: null,
    microDrag: null,
    microLayout: null,
    tsLayout: null,
    phillipsLayout: null,
    tsHover: null,
    phillipsHover: null,
    particles: createFlowParticles(),
    lastTs: 0,
    acc: 0,
    preset: "baseline",
  };

  const microCanvas = $("micro-canvas");
  const flowCanvas = $("flow-canvas");
  const phillipsCanvas = $("phillips-canvas");
  const tsCanvas = $("ts-canvas");

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  function syncMicroUI() {
    const sol = solveMicro(micro);
    setText("m-pstar", fmt(sol.pStar, 1));
    setText("m-qstar", fmt(sol.qStar, 1));
    setText("m-p-eff", `成交 ${fmt(sol.pb, 1)}`);
    setText("m-q-eff", `交易 ${fmt(sol.qt, 1)}`);
    setText("m-cs", fmt(sol.cs, 0));
    setText("m-ps", fmt(sol.psVal, 0));
    setText("m-dwl", fmt(sol.dwl, 0));
    setText("m-welfare", fmt(sol.totalWelfare, 0));
    setText("m-welfare-pct", `效率 ${fmt(sol.efficiency, 1)}%`);
    setText("m-ed", sol.ed == null ? "|Ed| —" : `|Ed| ${fmt(sol.ed, 2)}`);
    setText("m-es", sol.es == null ? "Es —" : `Es ${fmt(sol.es, 2)}`);
    setText("m-gov-sub", sol.govRev >= 0 ? `税收 ${fmt(sol.govRev, 0)}` : `补贴 ${fmt(-sol.govRev, 0)}`);
    setText("val-d-shift", `a=${fmt(micro.a, 0)}`);
    setText("val-s-shift", `c=${fmt(micro.c, 0)}`);
    setText("val-tax", fmt(micro.tax, 0));
    setText("val-d-slope", fmt(micro.b, 2));
    setText("val-s-slope", fmt(micro.d, 2));
    setText("eq-demand", `Qd = ${fmt(micro.a, 0)} − ${fmt(micro.b, 2)}P`);
    setText("eq-supply", `Qs = ${fmt(micro.c, 0)} + ${fmt(micro.d, 2)}P`);
    setText(
      "eq-ed",
      sol.ed == null ? "|Ed| —" : `|Ed| = ${fmt(sol.ed, 2)} (${elasticityTag(sol.ed)})`
    );
    setText(
      "eq-es",
      sol.es == null ? "Es —" : `Es = ${fmt(sol.es, 2)} (${elasticityTag(sol.es)})`
    );
    const gapTxt = sol.shortage > 0.05
      ? `${fmt(sol.shortage, 1)} (短缺)`
      : sol.surplus > 0.05
        ? `${fmt(sol.surplus, 1)} (过剩)`
        : "0.0 (均衡)";
    setText("eq-gap", gapTxt);
    setText("eq-gov", fmt(sol.govRev, 1));
    setText("w0-val", fmt(sol.w0, 0));

    const wRef = Math.max(sol.w0, sol.totalWelfare + sol.dwl, 1);
    const csPct = clamp((sol.cs / wRef) * 100, 0, 100);
    const psPct = clamp((sol.psVal / wRef) * 100, 0, 100);
    const govPct = clamp((Math.max(0, sol.govRev) / wRef) * 100, 0, 100);
    const dwlPct = clamp((sol.dwl / wRef) * 100, 0, 100);
    $("bar-cs").style.width = csPct + "%";
    $("bar-ps").style.width = psPct + "%";
    $("bar-gov").style.width = govPct + "%";
    $("bar-dwl").style.width = dwlPct + "%";
    setText(
      "welfare-breakdown-txt",
      `CS ${fmt(csPct, 0)}% · PS ${fmt(psPct, 0)}% · 税 ${fmt(govPct, 0)}% · DWL ${fmt(dwlPct, 0)}%`
    );

    $("bar-buyer").style.width = sol.buyerShare + "%";
    $("bar-seller").style.width = sol.sellerShare + "%";
    if (Math.abs(micro.tax) < 0.5) {
      setText("inc-txt", "无税收楔子 · 买 50% / 卖 50%");
    } else if (micro.tax > 0) {
      setText("inc-txt", `从量税 ${fmt(micro.tax, 0)} · 买 ${fmt(sol.buyerShare, 0)}% / 卖 ${fmt(sol.sellerShare, 0)}%`);
    } else {
      setText("inc-txt", `从量补贴 ${fmt(-micro.tax, 0)} · 买 ${fmt(sol.buyerShare, 0)}% / 卖 ${fmt(sol.sellerShare, 0)}%`);
    }

    let insight = MICRO_PRESETS[ui.preset] ? MICRO_PRESETS[ui.preset].note : "";
    if (sol.marketClosed) insight = "供给与需求在第一象限无交点，市场关闭，交易量为零。";
    else if (sol.shortage > 0.4) insight = `最高限价具有约束力：管制价 ${fmt(sol.pc, 1)} 低于出清价格，出现短缺 ${fmt(sol.shortage, 1)}，无谓损失 ${fmt(sol.dwl, 0)}。`;
    else if (sol.surplus > 0.4) insight = `最低限价具有约束力：托底价 ${fmt(sol.pc, 1)} 高于出清价格，出现过剩 ${fmt(sol.surplus, 1)}，无谓损失 ${fmt(sol.dwl, 0)}。`;
    else if (micro.tax > 0.4) {
      const bearer =
        sol.buyerShare >= 58 ? "消费者承担大部分" : sol.sellerShare >= 58 ? "生产者承担大部分" : "买卖双方接近均摊";
      insight = `从量税形成价格楔子：买方支付 ${fmt(sol.pb, 1)}，卖方实得 ${fmt(sol.ps, 1)}。${bearer}（买 ${fmt(sol.buyerShare, 0)}% / 卖 ${fmt(sol.sellerShare, 0)}%）。需求越缺乏弹性，税负越向买方倾斜。`;
    }
    else if (micro.tax < -0.4) insight = `从量补贴压低买方价格并抬高卖方实得，交易量扩张至 ${fmt(sol.qt, 1)}，可能出现过度生产型无谓损失。`;
    else if (!insight) insight = `自由竞争均衡：P*=${fmt(sol.pStar, 1)}，Q*=${fmt(sol.qStar, 1)}，社会总福利 ${fmt(sol.totalWelfare, 0)}，无谓损失为 0。`;
    setText("micro-insight", insight);

    const preset = MICRO_PRESETS[ui.preset];
    setText("micro-preset-tag", preset ? preset.name : "自定义市场");

    $("sl-d-shift").value = String(Math.round(micro.a));
    $("sl-s-shift").value = String(Math.round(micro.c));
    $("sl-tax").value = String(Math.round(micro.tax));
    $("sl-d-slope").value = String(micro.b);
    $("sl-s-slope").value = String(micro.d);
    $("sl-price-ctrl").value = String(Math.round(micro.pcPrice));
    $("sl-price-ctrl").disabled = micro.pcMode === "none";
    ["sl-d-shift", "sl-s-shift", "sl-tax", "sl-d-slope", "sl-s-slope", "sl-price-ctrl"].forEach((id) =>
      syncSliderVisual($(id))
    );

    document.querySelectorAll("[data-micro-preset]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-micro-preset") === ui.preset);
    });
    document.querySelectorAll("[data-pc-mode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-pc-mode") === micro.pcMode);
    });
  }

  function syncMacroUI() {
    setText("k-gdp", `${fmtSign(macro.gdpGrowth, 1)}%`);
    setText("k-ygap", `缺口 ${fmtSign(macro.yGap, 1)}%`);
    setText("k-cpi", `${fmt(macro.inflation, 1)}%`);
    setText("k-pie", `预期 ${fmt(macro.piExp, 1)}%`);
    setText("k-unemp", `${fmt(macro.unemployment, 1)}%`);
    setText("k-rate", `${fmt(macro.policyRate, 2)}%`);
    setText("k-realr", `实际 ${fmtSign(macro.policyRate - macro.piExp, 2)}%`);
    setText("k-def", `${fmt(macro.deficitRatio, 1)}%`);
    setText("k-debt", `债务 ${fmt(macro.debtRatio, 0)}%`);
    setText("k-mult", `乘数 ${fmt(macro.moneyMult, 2)}×`);
    const [g, cls] = gradeOf(macro.scoreTotal);
    $("k-score").childNodes[0].textContent = fmt(macro.scoreTotal, 0);
    const gradeEl = $("k-grade");
    gradeEl.textContent = g;
    gradeEl.className = `grade-pill ${cls}`;

    setText("d-mult-inline", `${fmt(macro.moneyMult, 2)}×`);
    setText("d-cred-inline", `${fmtSign(macro.creditGrowth, 1)}%`);
    setText("d-gap-inline", `${fmtSign(macro.yGap, 1)}%`);
    setText("dv-mult", `${fmt(macro.moneyMult, 2)}×`);
    setText("dv-credit", `${fmtSign(macro.creditGrowth, 1)}%`);
    setText("dv-gap", `${fmtSign(macro.yGap, 1)}%`);
    setText("dv-debt", `${fmt(macro.debtRatio, 1)}%`);
    setText("dv-realr", `${fmtSign(macro.policyRate - macro.piExp, 2)}%`);
    setText("dv-primdef", `${fmtSign(macro.primaryDeficit, 1)}%`);
    setText("taylor-ref", `${fmt(calcTaylorRate(macro.inflation, macro.yGap), 2)}%`);

    const setPillar = (valId, barId, v) => {
      setText(valId, fmt(v, 0));
      $(barId).style.width = `${clamp(v, 0, 100)}%`;
    };
    setPillar("p-inf-val", "p-inf-bar", macro.scoreInf);
    setPillar("p-emp-val", "p-emp-bar", macro.scoreEmp);
    setPillar("p-out-val", "p-out-bar", macro.scoreOut);
    setPillar("p-fis-val", "p-fis-bar", macro.scoreFis);

    setText("val-rate", `${fmt(macro.policyRate, 2)}%`);
    setText("val-rrr", `${fmt(macro.rrr, 1)}%`);
    setText("val-taxrate", `${fmt(macro.taxRate, 1)}%`);
    setText("val-fiscal", `${fmt(macro.fiscalG, 1)}%`);
    $("sl-rate").value = String(macro.policyRate);
    $("sl-rrr").value = String(macro.rrr);
    $("sl-taxrate").value = String(macro.taxRate);
    $("sl-fiscal").value = String(macro.fiscalG);
    ["sl-rate", "sl-rrr", "sl-taxrate", "sl-fiscal"].forEach((id) => syncSliderVisual($(id)));

    const taylorBtn = $("btn-taylor");
    taylorBtn.textContent = macro.taylorRule ? "泰勒规则: 开" : "泰勒规则: 关";
    taylorBtn.setAttribute("aria-pressed", macro.taylorRule ? "true" : "false");
    taylorBtn.classList.toggle("is-active", macro.taylorRule);
    $("sl-rate").disabled = macro.taylorRule;

    let regime = "平稳均衡";
    if (macro.inflation >= 5 && macro.gdpGrowth < 1.2) regime = "滞胀压力";
    else if (macro.inflation <= 0 && macro.yGap < -2) regime = "通缩风险";
    else if (macro.inflation >= 4.5) regime = "通胀偏热";
    else if (macro.unemployment >= 6.8) regime = "就业承压";
    setText("macro-regime-tag", regime);

    const badge = $("active-shock-badge");
    if (macro.lastPulse && macro.lastPulse.ttl > 0) {
      badge.hidden = false;
      setText("active-shock-text", macro.lastPulse.label || "冲击传导中");
    } else {
      badge.hidden = true;
    }

    const bar = $("macro-status-bar");
    bar.className = `macro-status-bar ${macro.statusTone === "calm" ? "calm" : "crimson"}`;
    setText("macro-status-text", macro.statusText);
    setText("macro-status-q", `Q${macro.totalQ}`);
    setText("clock-text", quarterLabel(macro.totalQ));
    $("status-dot").classList.toggle("paused", !macro.playing);
    $("btn-play").textContent = macro.playing ? "暂停" : "播放";
    $("btn-play").classList.toggle("active", macro.playing);
    $("btn-speed").textContent = `${macro.speed}×`;

    const log = $("event-log");
    log.innerHTML = macro.eventLog
      .map((row) => `<div class="log-row"><span class="log-t">${row.t}</span><span>${row.text}</span></div>`)
      .join("");
  }

  function renderAll(now) {
    ui.microLayout = renderMicroChart(microCanvas, micro, ui);
    const dt = ui.lastTs ? Math.min(0.05, (now - ui.lastTs) / 1000) : 0.016;
    renderFlowDiagram(flowCanvas, macro, ui.particles, dt);
    ui.phillipsLayout = renderPhillips(phillipsCanvas, macro, now / 1000, ui.phillipsHover);
    ui.tsLayout = renderTimeSeries(tsCanvas, macro, ui.tsHover ? ui.tsHover.index : null);
    ui.lastTs = now;
  }

  function refresh() {
    syncMicroUI();
    syncMacroUI();
    renderAll(performance.now());
  }

  function setView(view) {
    ui.view = view;
    $("workspace").setAttribute("data-view", view);
    document.querySelectorAll("[data-view-btn]").forEach((btn) => {
      const on = btn.getAttribute("data-view-btn") === view;
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.tabIndex = on ? 0 : -1;
    });
    requestAnimationFrame(() => renderAll(performance.now()));
  }

  function loadMicroPreset(name) {
    const preset = MICRO_PRESETS[name];
    if (!preset) return;
    ui.preset = name;
    applyMicroPreset(micro, preset);
    refresh();
  }

  function resetMacro() {
    initMacroBaseline(macro);
    macro.playing = true;
    refresh();
  }

  document.querySelectorAll("[data-view-btn]").forEach((btn) => {
    btn.addEventListener("click", () => setView(btn.getAttribute("data-view-btn")));
  });

  document.querySelectorAll("[data-micro-preset]").forEach((btn) => {
    btn.addEventListener("click", () => loadMicroPreset(btn.getAttribute("data-micro-preset")));
  });
  $("btn-micro-reset").addEventListener("click", () => loadMicroPreset("baseline"));

  document.querySelectorAll("[data-pc-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      micro.pcMode = btn.getAttribute("data-pc-mode");
      ui.preset = "custom";
      refresh();
    });
  });

  $("sl-d-shift").addEventListener("input", (e) => {
    micro.a = Number(e.target.value);
    ui.preset = "custom";
    refresh();
  });
  $("sl-s-shift").addEventListener("input", (e) => {
    micro.c = Number(e.target.value);
    ui.preset = "custom";
    refresh();
  });
  $("sl-price-ctrl").addEventListener("input", (e) => {
    micro.pcPrice = Number(e.target.value);
    ui.preset = "custom";
    refresh();
  });
  $("sl-tax").addEventListener("input", (e) => {
    micro.tax = Number(e.target.value);
    ui.preset = "custom";
    refresh();
  });
  $("sl-d-slope").addEventListener("input", (e) => {
    micro.b = Number(e.target.value);
    ui.preset = "custom";
    refresh();
  });
  $("sl-s-slope").addEventListener("input", (e) => {
    micro.d = Number(e.target.value);
    ui.preset = "custom";
    refresh();
  });

  document.querySelectorAll("[data-micro-shock]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const shock = MICRO_SHOCKS[btn.getAttribute("data-micro-shock")];
      if (!shock) return;
      micro.a = clamp(micro.a + shock.da, 35, 170);
      micro.c = clamp(micro.c + shock.dc, -60, 60);
      ui.preset = "custom";
      refresh();
    });
  });

  $("sl-rate").addEventListener("input", (e) => {
    if (macro.taylorRule) return;
    macro.policyRate = Number(e.target.value);
    refresh();
  });
  $("sl-rrr").addEventListener("input", (e) => {
    macro.rrr = Number(e.target.value);
    macro.moneyMult = calcMoneyMultiplier(macro.rrr, macro.shockCredit);
    refresh();
  });
  $("sl-taxrate").addEventListener("input", (e) => {
    macro.taxRate = Number(e.target.value);
    refresh();
  });
  $("sl-fiscal").addEventListener("input", (e) => {
    macro.fiscalG = Number(e.target.value);
    refresh();
  });
  $("btn-taylor").addEventListener("click", () => {
    macro.taylorRule = !macro.taylorRule;
    refresh();
  });
  document.querySelectorAll("[data-macro-shock]").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerMacroShock(macro, btn.getAttribute("data-macro-shock"));
      refresh();
    });
  });
  document.querySelectorAll("[data-scenario]").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyScenario(macro, btn.getAttribute("data-scenario"));
      refresh();
    });
  });
  $("btn-macro-reset").addEventListener("click", resetMacro);
  $("btn-reset-top").addEventListener("click", resetMacro);
  $("btn-play").addEventListener("click", () => {
    macro.playing = !macro.playing;
    refresh();
  });
  $("btn-step").addEventListener("click", () => {
    stepMacroCore(macro, 0.08, true);
    refresh();
  });
  $("btn-speed").addEventListener("click", () => {
    macro.speed = macro.speed === 1 ? 2 : macro.speed === 2 ? 4 : 1;
    refresh();
  });

  const startDrag = (ev) => {
    const p = pointerPos(microCanvas, ev);
    const hit = hitTestMicro(ui.microLayout, p.x, p.y);
    if (!hit) return;
    ui.microDrag = { kind: hit };
    microCanvas.classList.add("dragging");
    ev.preventDefault();
  };
  const moveDrag = (ev) => {
    const p = pointerPos(microCanvas, ev);
    if (ui.microDrag) {
      applyMicroDrag(micro, ui.microLayout, ui.microDrag, p.x, p.y);
      ui.preset = "custom";
      syncMicroUI();
      ui.microLayout = renderMicroChart(microCanvas, micro, ui);
      ev.preventDefault();
      return;
    }
    ui.microHover = hitTestMicro(ui.microLayout, p.x, p.y);
    microCanvas.style.cursor = ui.microHover ? "grab" : "default";
  };
  const endDrag = () => {
    ui.microDrag = null;
    microCanvas.classList.remove("dragging");
  };
  microCanvas.addEventListener("mousedown", startDrag);
  window.addEventListener("mousemove", moveDrag);
  window.addEventListener("mouseup", endDrag);
  microCanvas.addEventListener("touchstart", startDrag, { passive: false });
  microCanvas.addEventListener("touchmove", moveDrag, { passive: false });
  microCanvas.addEventListener("touchend", endDrag);

  tsCanvas.addEventListener("mousemove", (ev) => {
    const p = pointerPos(tsCanvas, ev);
    ui.tsHover = hitTestTimeSeries(ui.tsLayout, p.x, p.y);
    const tip = $("ts-tooltip");
    if (ui.tsHover) {
      tip.style.display = "block";
      tip.style.left = `${Math.min(p.x + 12, tsCanvas.clientWidth - 160)}px`;
      tip.style.top = `${Math.max(8, p.y - 18)}px`;
      tip.innerHTML = formatSnapshot(ui.tsHover.snap);
    } else tip.style.display = "none";
    ui.tsLayout = renderTimeSeries(tsCanvas, macro, ui.tsHover ? ui.tsHover.index : null);
  });
  tsCanvas.addEventListener("mouseleave", () => {
    ui.tsHover = null;
    $("ts-tooltip").style.display = "none";
  });

  phillipsCanvas.addEventListener("mousemove", (ev) => {
    const p = pointerPos(phillipsCanvas, ev);
    ui.phillipsHover = hitTestPhillips(ui.phillipsLayout, p.x, p.y);
    const tip = $("phillips-tooltip");
    if (ui.phillipsHover) {
      const pt = ui.phillipsHover.point;
      tip.style.display = "block";
      tip.style.left = `${Math.min(p.x + 10, phillipsCanvas.clientWidth - 140)}px`;
      tip.style.top = `${Math.max(8, p.y - 12)}px`;
      tip.innerHTML = `${quarterLabel(pt.q)}<br>u ${pt.u.toFixed(2)}%<br>π ${pt.pi.toFixed(2)}%`;
    } else tip.style.display = "none";
  });
  phillipsCanvas.addEventListener("mouseleave", () => {
    ui.phillipsHover = null;
    $("phillips-tooltip").style.display = "none";
  });

  window.addEventListener("resize", () => renderAll(performance.now()));
  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => renderAll(performance.now()));
    [microCanvas, flowCanvas, phillipsCanvas, tsCanvas].forEach((c) => ro.observe(c.parentElement));
  }

  function tick(now) {
    const dt = ui.lastTs ? (now - ui.lastTs) / 1000 : 0.016;
    if (macro.playing) {
      ui.acc += dt * macro.speed;
      const stepSec = 0.85;
      while (ui.acc >= stepSec) {
        ui.acc -= stepSec;
        stepMacroCore(macro, 0.08, true);
      }
      syncMacroUI();
    }
    renderAll(now);
    requestAnimationFrame(tick);
  }

  syncMicroUI();
  syncMacroUI();
  renderAll(performance.now());
  requestAnimationFrame(tick);
}

export { MACRO_CONST };
