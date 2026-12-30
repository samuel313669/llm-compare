function jackEl(id) {
  return document.querySelector(`.jack[data-jack="${id}"]`);
}

function jackCenter(id) {
  const el = jackEl(id);
  const layer = document.getElementById("cable-layer");
  if (!el || !layer) return { x: 0, y: 0 };
  const a = el.querySelector(".jack-hole").getBoundingClientRect();
  const b = layer.getBoundingClientRect();
  return { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top };
}

function catenaryPath(x1, y1, x2, y2, sag, sway) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const drop = Math.min(120, 16 + dist * 0.16 + sag);
  const mx = (x1 + x2) / 2 + sway;
  const my = Math.max(y1, y2) + drop;
  const pts = [];
  const steps = 18;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * x1 + 2 * u * t * mx + t * t * x2;
    const y = u * u * y1 + 2 * u * t * my + t * t * y2;
    pts.push(`${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return pts.join(" ");
}

function pushUndo() {
  state.undoStack.push(clone(state.cables.map((c) => ({ from: c.from, to: c.to, protect: !!c.protect }))));
  if (state.undoStack.length > 40) state.undoStack.shift();
}

function cableColor(fromId) {
  return TYPE_COLOR[JACK_MAP[fromId].type] || "#f5a623";
}

function refreshJackPatched() {
  document.querySelectorAll(".jack").forEach((el) => el.classList.remove("patched"));
  state.cables.forEach((c) => {
    jackEl(c.from)?.classList.add("patched");
    jackEl(c.to)?.classList.add("patched");
  });
  const count = document.getElementById("cable-count");
  if (count) count.textContent = `线缆: ${state.cables.length}`;
}

function addCable(from, to, opts) {
  const a = JACK_MAP[from];
  const b = JACK_MAP[to];
  if (!a || !b) return false;
  if (a.dir !== "out" || b.dir !== "in") return false;
  if (from === to) return false;
  const exists = state.cables.some((c) => c.from === from && c.to === to);
  if (exists) return false;
  if (!(opts && opts.silent)) pushUndo();
  state.cables = state.cables.filter((c) => c.to !== to);
  const protect = cableWouldCycle(from, to);
  state.cables.push({
    id: `${from}->${to}-${Math.random().toString(36).slice(2, 7)}`,
    from,
    to,
    color: cableColor(from),
    protect,
    sway: 0,
    swayVel: (Math.random() - 0.5) * 8,
  });
  if (protect) showToast("检测到反馈环，已插入单样本延迟保护");
  refreshJackPatched();
  rewireAudioGraph();
  renderCables();
  return true;
}

function removeCable(id, silent) {
  const idx = state.cables.findIndex((c) => c.id === id);
  if (idx < 0) return;
  if (!silent) pushUndo();
  state.cables.splice(idx, 1);
  refreshJackPatched();
  rewireAudioGraph();
  renderCables();
}

function clearCables() {
  if (!state.cables.length) return;
  pushUndo();
  state.cables = [];
  refreshJackPatched();
  rewireAudioGraph();
  renderCables();
}

function undoCables() {
  const prev = state.undoStack.pop();
  if (!prev) return;
  state.cables = prev.map((c) => ({
    id: `${c.from}->${c.to}-${Math.random().toString(36).slice(2, 7)}`,
    from: c.from,
    to: c.to,
    color: cableColor(c.from),
    protect: !!c.protect,
    sway: 0,
    swayVel: 0,
  }));
  refreshJackPatched();
  rewireAudioGraph();
  renderCables();
}

function setCablesFromPairs(pairs) {
  state.cables = [];
  pairs.forEach(([from, to]) => {
    state.cables.push({
      id: `${from}->${to}-${Math.random().toString(36).slice(2, 7)}`,
      from,
      to,
      color: cableColor(from),
      protect: cableWouldCycle(from, to),
      sway: 0,
      swayVel: 0,
    });
  });
  refreshJackPatched();
  rewireAudioGraph();
  renderCables();
}

function highlightPath(jackId) {
  const layer = document.getElementById("cable-layer");
  if (!jackId) {
    layer.classList.remove("dim");
    layer.querySelectorAll(".cable-g").forEach((g) => g.classList.remove("hot"));
    return;
  }
  const related = new Set([jackId]);
  let grew = true;
  while (grew) {
    grew = false;
    state.cables.forEach((c) => {
      if (related.has(c.from) || related.has(c.to)) {
        if (!related.has(c.from) || !related.has(c.to)) grew = true;
        related.add(c.from);
        related.add(c.to);
      }
    });
  }
  layer.classList.add("dim");
  layer.querySelectorAll(".cable-g").forEach((g) => {
    const from = g.getAttribute("data-from");
    const to = g.getAttribute("data-to");
    g.classList.toggle("hot", related.has(from) || related.has(to));
  });
}

function renderCables() {
  const svg = document.getElementById("cable-layer");
  const rack = document.getElementById("rack-inner");
  if (!svg || !rack) return;
  const w = rack.scrollWidth;
  const h = rack.scrollHeight;
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", String(w));
  svg.setAttribute("height", String(h));
  svg.style.width = `${w}px`;
  svg.style.height = `${h}px`;

  const parts = [];
  state.cables.forEach((c) => {
    c.swayVel += (-c.sway * 0.18) + (Math.random() - 0.5) * 0.15;
    c.swayVel *= 0.86;
    c.sway += c.swayVel;
    const a = jackCenter(c.from);
    const b = jackCenter(c.to);
    const d = catenaryPath(a.x, a.y, b.x, b.y, 10, c.sway);
    parts.push(`<g class="cable-g" data-id="${c.id}" data-from="${c.from}" data-to="${c.to}" style="color:${c.color}">
      <path class="cable-glow" d="${d}" stroke="${c.color}" stroke-width="7"/>
      <path class="cable-path" d="${d}" stroke="${c.color}" stroke-width="2.6"/>
      <path class="cable-hit" d="${d}" stroke="transparent" stroke-width="12" fill="none"/>
    </g>`);
  });

  if (state.drag) {
    const a = jackCenter(state.drag.from);
    const d = catenaryPath(a.x, a.y, state.drag.x, state.drag.y, 18, Math.sin(state.simTime * 14) * 4);
    const col = cableColor(state.drag.from);
    parts.push(`<g class="cable-g hot">
      <path class="cable-glow" d="${d}" stroke="${col}" stroke-width="8"/>
      <path class="cable-path" d="${d}" stroke="${col}" stroke-width="2.8"/>
    </g>`);
  }
  svg.innerHTML = parts.join("");
}

function nearestInputJack(x, y) {
  let best = null;
  let bestD = 28;
  document.querySelectorAll('.jack.in').forEach((el) => {
    const r = el.querySelector(".jack-hole").getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const d = Math.hypot(cx - x, cy - y);
    if (d < bestD) {
      bestD = d;
      best = el;
    }
  });
  return best;
}

function bindCableLayer() {
  const svg = document.getElementById("cable-layer");
  svg.addEventListener("click", (e) => {
    const g = e.target.closest(".cable-g");
    if (g && g.dataset.id) removeCable(g.dataset.id);
  });
  svg.addEventListener("contextmenu", (e) => {
    const g = e.target.closest(".cable-g");
    if (g && g.dataset.id) {
      e.preventDefault();
      removeCable(g.dataset.id);
    }
  });
  svg.addEventListener("pointerover", (e) => {
    const g = e.target.closest(".cable-g");
    if (g) highlightPath(g.dataset.from);
  });
  svg.addEventListener("pointerout", (e) => {
    if (!e.relatedTarget || !svg.contains(e.relatedTarget)) highlightPath(null);
  });
}

function bindJacks() {
  document.querySelectorAll(".jack").forEach((el) => {
    el.addEventListener("pointerdown", (e) => {
      const id = el.dataset.jack;
      const def = JACK_MAP[id];
      if (!def) return;
      unlockAudio();
      if (def.dir === "out") {
        const layer = document.getElementById("cable-layer").getBoundingClientRect();
        state.drag = { from: id, x: e.clientX - layer.left, y: e.clientY - layer.top };
        el.classList.add("hot");
        e.preventDefault();
      } else {
        const existing = state.cables.find((c) => c.to === id);
        if (existing) {
          const layer = document.getElementById("cable-layer").getBoundingClientRect();
          state.drag = { from: existing.from, x: e.clientX - layer.left, y: e.clientY - layer.top };
          removeCable(existing.id);
          e.preventDefault();
        }
      }
    });
    el.addEventListener("pointerenter", () => {
      state.hoverJack = el.dataset.jack;
      highlightPath(el.dataset.jack);
      const def = JACK_MAP[el.dataset.jack];
      document.getElementById("route-readout").textContent = `${def.label} · ${def.desc}`;
    });
    el.addEventListener("pointerleave", () => {
      state.hoverJack = null;
      if (!state.drag) highlightPath(null);
    });
  });

  window.addEventListener("pointermove", (e) => {
    if (!state.drag) return;
    const layer = document.getElementById("cable-layer").getBoundingClientRect();
    state.drag.x = e.clientX - layer.left;
    state.drag.y = e.clientY - layer.top;
    document.querySelectorAll(".jack.snap").forEach((j) => j.classList.remove("snap"));
    const hit = nearestInputJack(e.clientX, e.clientY);
    if (hit) hit.classList.add("snap");
    renderCables();
  });

  window.addEventListener("pointerup", (e) => {
    if (!state.drag) return;
    const hit = nearestInputJack(e.clientX, e.clientY);
    document.querySelectorAll(".jack.hot, .jack.snap").forEach((j) => j.classList.remove("hot", "snap"));
    if (hit) addCable(state.drag.from, hit.dataset.jack);
    state.drag = null;
    renderCables();
  });
}

function showToast(msg) {
  const el = document.getElementById("toast-msg");
  el.textContent = msg;
  el.classList.remove("hidden");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => el.classList.add("hidden"), 2200);
}
