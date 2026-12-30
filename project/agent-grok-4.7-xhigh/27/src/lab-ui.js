(function () {
  "use strict";

  const Lab = globalThis.AttentionLab;
  if (!Lab || !Lab.ready) return;

  const state = {
    presetId: "1a",
    text: Lab.PRESETS[0].text,
    result: null,
    queryIndex: 0,
    hoverIndex: null,
    hoverCell: null,
    head: 0,
    merge: false,
    causal: false,
    temperature: 1,
    step: "softmax",
    scoreMode: false,
  };

  const els = {
    presetButtons: Array.from(document.querySelectorAll("[data-preset]")),
    customForm: document.getElementById("custom-form"),
    customInput: document.getElementById("custom-input"),
    hint: document.getElementById("sentence-hint"),
    keyRow: document.getElementById("key-row"),
    queryRow: document.getElementById("query-row"),
    arcStage: document.getElementById("arc-stage"),
    arcInner: document.getElementById("arc-inner"),
    arcSvg: document.getElementById("arc-svg"),
    legend: document.getElementById("head-legend"),
    headTabs: Array.from(document.querySelectorAll(".head-tab")),
    mergeBtn: document.getElementById("merge-view"),
    causalBtn: document.getElementById("causal-toggle"),
    tempSlider: document.getElementById("temp-slider"),
    tempValue: document.getElementById("temp-value"),
    heatmap: document.getElementById("heatmap"),
    heatmapWrap: document.getElementById("heatmap-wrap"),
    qkv: document.getElementById("qkv-readout"),
    qkvPanel: document.getElementById("qkv-panel"),
    pipelineSteps: Array.from(document.querySelectorAll("#pipeline-steps .step")),
    pipelineDetail: document.getElementById("pipeline-detail"),
    themeToggle: document.getElementById("theme-toggle"),
  };

  function activeQuery() {
    if (state.hoverCell) return state.hoverCell.i;
    return state.hoverIndex == null ? state.queryIndex : state.hoverIndex;
  }

  function defaultQueryIndex(tokens) {
    const probe = tokens.findIndex((token) => token === "it" || token === "他" || token === "她" || token === "它");
    if (probe >= 0) return probe;
    const content = tokens.findIndex((token) => !/^[\p{P}\p{S}]+$/u.test(token));
    return content >= 0 ? content : 0;
  }

  function headColor(index) {
    return Lab.HEADS[index] ? Lab.HEADS[index].color : "#0f6e6b";
  }

  function currentHeadData() {
    return state.result.heads[state.head];
  }

  function currentWeights() {
    return state.merge ? state.result.mergedWeights : currentHeadData().weights;
  }

  function formatPct(weight) {
    return `${Math.round(weight * 100)}%`;
  }

  function formatVec(vec) {
    return `[${vec.map((value) => value.toFixed(2)).join(", ")}]`;
  }

  function formatEmbed(vec) {
    return `<div class="embed-grid">${vec.map((value) => `<span>${value.toFixed(2)}</span>`).join("")}</div>`;
  }

  function recompute() {
    state.result = Lab.analyze(state.text, {
      temperature: state.temperature,
      causal: state.causal,
    });
    if (state.queryIndex >= state.result.tokens.length) {
      state.queryIndex = defaultQueryIndex(state.result.tokens);
    }
  }

  function setSentence(text, presetId) {
    state.text = text;
    state.presetId = presetId || "";
    state.hoverIndex = null;
    state.hoverCell = null;
    recompute();
    state.queryIndex = defaultQueryIndex(state.result.tokens);
    syncControls();
    buildTokens();
    render();
  }

  function syncControls() {
    els.presetButtons.forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.preset === state.presetId ? "true" : "false");
    });
    els.headTabs.forEach((btn) => {
      btn.setAttribute("aria-pressed", !state.merge && Number(btn.dataset.head) === state.head ? "true" : "false");
    });
    els.mergeBtn.setAttribute("aria-pressed", state.merge ? "true" : "false");
    els.causalBtn.setAttribute("aria-pressed", state.causal ? "true" : "false");
    els.tempValue.textContent = state.temperature.toFixed(2);
    document.documentElement.style.setProperty("--head-color", state.merge ? "#0f6e6b" : headColor(state.head));
  }

  function buildTokens() {
    const tokens = state.result.tokens;
    const make = (role) =>
      tokens.map((token, index) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "token-card";
        btn.dataset.index = String(index);
        btn.dataset.role = role;
        btn.dataset.token = token;
        btn.innerHTML = `<span class="tok"></span><span class="pct"></span>`;
        btn.querySelector(".tok").textContent = token;
        btn.addEventListener("mouseenter", () => {
          state.hoverIndex = index;
          state.hoverCell = null;
          renderInteractive();
        });
        btn.addEventListener("mouseleave", () => {
          state.hoverIndex = null;
          renderInteractive();
        });
        btn.addEventListener("click", () => {
          state.queryIndex = index;
          state.hoverIndex = null;
          renderInteractive();
        });
        return btn;
      });
    els.keyRow.replaceChildren(...make("key"));
    els.queryRow.replaceChildren(...make("query"));
  }

  function updateTokenStyles() {
    const qi = activeQuery();
    const weights = currentWeights()[qi] || [];
    const tokens = state.result.tokens;
    document.querySelectorAll(".token-card").forEach((card) => {
      const index = Number(card.dataset.index);
      const role = card.dataset.role;
      const weight = weights[index] || 0;
      card.classList.toggle("is-active", index === qi);
      card.classList.toggle("is-query", role === "query" && index === qi);
      card.classList.toggle("is-masked", state.causal && role === "key" && index > qi);
      card.classList.toggle("is-key-hot", role === "key" && weight >= 0.12);
      card.classList.toggle(
        "is-related",
        !!state.hoverCell && ((role === "query" && index === state.hoverCell.i) || (role === "key" && index === state.hoverCell.j))
      );
      const pct = card.querySelector(".pct");
      if (role === "key") {
        pct.textContent = state.causal && index > qi ? "0%" : formatPct(weight);
      } else {
        pct.textContent = index === qi ? "Q" : "";
      }
      card.title = `${tokens[index]} · ${role === "key" ? "Key" : "Query"}`;
    });
  }

  function cardCenter(role, index, edge) {
    const card = document.querySelector(`.token-card[data-role="${role}"][data-index="${index}"]`);
    if (!card) return null;
    const stage = els.arcInner.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    return {
      x: box.left - stage.left + box.width / 2,
      y: edge === "bottom" ? box.bottom - stage.top : box.top - stage.top,
    };
  }

  function arcPath(x1, y1, x2, y2) {
    const mid = (y1 + y2) / 2;
    return `M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`;
  }

  function drawArcs() {
    const svg = els.arcSvg;
    const qi = activeQuery();
    const n = state.result.tokens.length;
    const heads = state.merge ? [0, 1, 2, 3] : [state.head];
    const ns = "http://www.w3.org/2000/svg";
    svg.replaceChildren();
    heads.forEach((headIndex, bundle) => {
      const weights = state.result.heads[headIndex].weights[qi];
      const offset = state.merge ? (bundle - 1.5) * 3.2 : 0;
      for (let j = 0; j < n; j++) {
        const weight = weights[j];
        if (weight < 0.015) continue;
        const from = cardCenter("query", qi, "top");
        const to = cardCenter("key", j, "bottom");
        if (!from || !to) continue;
        const path = document.createElementNS(ns, "path");
        path.setAttribute("d", arcPath(from.x + offset, from.y, to.x + offset, to.y));
        path.setAttribute("fill", "none");
        path.setAttribute("stroke", headColor(headIndex));
        path.setAttribute("stroke-linecap", "round");
        path.setAttribute("stroke-width", String(1.1 + weight * 11));
        path.setAttribute("opacity", String(0.14 + weight * 0.82));
        path.dataset.head = String(headIndex);
        path.dataset.key = String(j);
        svg.appendChild(path);
      }
    });
  }

  function heatColor(value) {
    const t = Math.max(0, Math.min(1, value));
    const light = document.documentElement.dataset.theme !== "dark";
    if (light) {
      const r = Math.round(243 - t * 180);
      const g = Math.round(238 - t * 90);
      const b = Math.round(230 - t * 123);
      return `rgb(${r}, ${g}, ${b})`;
    }
    const r = Math.round(42 + t * 40);
    const g = Math.round(36 + t * 160);
    const b = Math.round(30 + t * 150);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function renderHeatmap() {
    const tokens = state.result.tokens;
    const weights = currentWeights();
    const scores = currentHeadData().scores;
    const table = els.heatmap;
    table.replaceChildren();
    const thead = document.createElement("thead");
    const headRow = document.createElement("tr");
    headRow.appendChild(document.createElement("th"));
    tokens.forEach((token, j) => {
      const th = document.createElement("th");
      th.textContent = token;
      th.dataset.j = String(j);
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    const tbody = document.createElement("tbody");
    tokens.forEach((token, i) => {
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      th.textContent = token;
      th.dataset.i = String(i);
      tr.appendChild(th);
      tokens.forEach((_, j) => {
        const td = document.createElement("td");
        const masked = state.causal && j > i;
        const weight = weights[i][j];
        td.dataset.i = String(i);
        td.dataset.j = String(j);
        td.classList.toggle("is-masked", masked);
        if (masked) {
          td.textContent = "−∞";
          td.title = `Query ${tokens[i]} ↛ Key ${tokens[j]}  ·  −∞ → 0%`;
        } else if (state.scoreMode) {
          td.textContent = scores[i][j].toFixed(1);
          td.style.background = heatColor(1 / (1 + Math.exp(-scores[i][j])));
          td.title = `score(${tokens[i]}, ${tokens[j]}) = ${scores[i][j].toFixed(3)}`;
        } else {
          td.textContent = formatPct(weight);
          td.style.background = heatColor(weight);
          td.title = `${tokens[i]} → ${tokens[j]}  ${formatPct(weight)}`;
        }
        td.addEventListener("mouseenter", () => {
          state.hoverCell = { i, j };
          state.hoverIndex = null;
          renderInteractive();
        });
        td.addEventListener("mouseleave", () => {
          state.hoverCell = null;
          renderInteractive();
        });
        td.addEventListener("click", () => {
          state.queryIndex = i;
          renderInteractive();
        });
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    highlightHeatmap();
  }

  function highlightHeatmap() {
    const qi = activeQuery();
    els.heatmap.querySelectorAll("th, td").forEach((cell) => {
      const i = cell.dataset.i == null ? null : Number(cell.dataset.i);
      const j = cell.dataset.j == null ? null : Number(cell.dataset.j);
      const hot =
        (state.hoverCell && i === state.hoverCell.i && (j == null || j === state.hoverCell.j)) ||
        (state.hoverCell && j === state.hoverCell.j && i == null) ||
        (!state.hoverCell && i === qi);
      cell.classList.toggle("is-hot", !!hot);
    });
  }

  function renderQKV() {
    const qi = activeQuery();
    const token = state.result.tokens[qi];
    const head = currentHeadData();
    const weights = currentWeights()[qi];
    const rows = state.result.tokens
      .map((key, j) => {
        const masked = state.causal && j > qi;
        const score = masked ? "−∞" : head.scores[qi][j].toFixed(2);
        const pct = formatPct(weights[j]);
        return `<div class="score-row"><span>${key}</span><div class="bar"><span style="width:${Math.round(weights[j] * 100)}%"></span></div><span>${pct}</span></div>
          <div class="score-meta">score ${score}</div>`;
      })
      .join("");
    els.qkv.innerHTML = `
      <div>当前 Query：<strong>${token}</strong> · ${state.merge ? "合并视图（四头平均）" : Lab.HEADS[state.head].short + " · " + Lab.HEADS[state.head].name}</div>
      <div>Embedding x</div>
      ${formatEmbed(state.result.embeddings[qi])}
      <div>Q = <span class="vec">${formatVec(head.Q[qi])}</span></div>
      <div>K = <span class="vec">${formatVec(head.K[qi])}</span></div>
      <div>V = <span class="vec">${formatVec(head.V[qi])}</span></div>
      <div>缩放因子 √dₖ = ${head.scale.toFixed(2)} · 温度 T = ${state.temperature.toFixed(2)}${state.causal ? " · 因果掩码开启" : ""}</div>
      <div class="score-list">${rows}</div>
      <div>输出 Σ αV = <span class="vec">${formatVec(head.output[qi])}</span></div>
    `;
  }

  function renderLegend() {
    els.legend.innerHTML = Lab.HEADS.map(
      (head) => `<span><i style="background:${head.color}"></i>${head.short} ${head.name}</span>`
    ).join("");
  }

  function renderPipeline() {
    const details = {
      tokenize: "Tokenization：句子被切成可计算的 Token 卡片，中英文都会自动分词。",
      embed: "Embedding：每个 Token 得到 16 维教学向量，代词会混入句级线索（如 tired / wide），以便单层注意力展示指代切换。",
      qkv: "生成 Q/K/V：每个头用不同投影，把同一 Token 读成查询、键和值。",
      score: "点积缩放：score(i,j) = Qᵢ·Kⱼ / √dₖ。因果掩码开启时，未来位置被写成 −∞。",
      softmax: "Softmax：分数变成总和为 1 的注意力权重。温度越低越尖锐，越高越均匀。",
      output: "加权求和：用注意力权重混合各位置的 V，得到该 Token 的新表示。",
    };
    els.pipelineSteps.forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.step === state.step ? "true" : "false");
    });
    els.pipelineDetail.textContent = details[state.step] || "";
    state.scoreMode = state.step === "score";
    els.arcStage.classList.toggle("is-focus", state.step === "tokenize" || state.step === "softmax");
    els.qkvPanel.classList.toggle("is-focus", state.step === "embed" || state.step === "qkv" || state.step === "output");
    els.heatmapWrap.classList.toggle("is-focus", state.step === "score" || state.step === "softmax");
  }

  function renderHint() {
    const preset = Lab.PRESETS.find((item) => item.id === state.presetId);
    els.hint.textContent = preset
      ? preset.hint
      : "自定义句子已分词。悬停或点击 Query 词，查看它对其余 Token 的注意力分配。";
  }

  function renderInteractive() {
    if (!state.result) return;
    updateTokenStyles();
    highlightHeatmap();
    renderQKV();
    requestAnimationFrame(drawArcs);
  }

  function render() {
    if (!state.result) return;
    syncControls();
    renderHint();
    renderLegend();
    renderPipeline();
    updateTokenStyles();
    renderHeatmap();
    renderQKV();
    requestAnimationFrame(drawArcs);
    document.documentElement.dataset.labReady = "1";
    document.documentElement.dataset.tokenCount = String(state.result.tokens.length);
    document.documentElement.dataset.preset = state.presetId || "custom";
    document.documentElement.dataset.head = state.merge ? "merge" : String(state.head);
    document.documentElement.dataset.causal = state.causal ? "1" : "0";
  }

  els.presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = Lab.PRESETS.find((item) => item.id === btn.dataset.preset);
      if (preset) setSentence(preset.text, preset.id);
    });
  });

  els.customForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = els.customInput.value.trim();
    if (!text) return;
    setSentence(text, "");
  });

  els.headTabs.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.merge = false;
      state.head = Number(btn.dataset.head);
      render();
    });
  });

  els.mergeBtn.addEventListener("click", () => {
    state.merge = !state.merge;
    render();
  });

  els.causalBtn.addEventListener("click", () => {
    state.causal = !state.causal;
    recompute();
    render();
  });

  els.tempSlider.addEventListener("input", () => {
    state.temperature = Number(els.tempSlider.value);
    recompute();
    render();
  });

  els.pipelineSteps.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.step = btn.dataset.step;
      render();
    });
  });

  els.themeToggle.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    render();
  });

  window.addEventListener("resize", () => requestAnimationFrame(drawArcs));
  els.arcStage.addEventListener("scroll", () => requestAnimationFrame(drawArcs));

  setSentence(Lab.PRESETS[0].text, "1a");
})();
