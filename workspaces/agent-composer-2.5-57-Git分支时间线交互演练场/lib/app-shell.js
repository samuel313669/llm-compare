const EDGE_COLORS = ["#58a6ff", "#3fb950", "#bc8cff", "#f778ba", "#ffa657"];

const HELP_TEXT = `GitGraph Playground — commands:
  git commit [-m "msg"]
  git branch [name] | git branch -d <name> | git branch -f <name> <ref>
  git checkout <ref> | git checkout -b <name> | git switch [-c] <ref>
  git merge <branch>   git rebase <onto>   git cherry-pick <ref>
  git reset --hard <ref>   git revert <commit>   git tag <name>
  undo
Refs: HEAD, branches, tags, hashes, HEAD~n, main~2, HEAD^2
Keys: ↑↓ history, Tab complete, help`;

let state;
let mode = "sandbox";
let activeChallenge = null;
let cmdHistory = [];
let histIdx = -1;

const els = {};

function $(id) {
  return document.getElementById(id);
}

function log(line, cls = "") {
  const span = document.createElement("div");
  if (cls) span.className = cls;
  span.textContent = line;
  els.output.appendChild(span);
  els.output.scrollTop = els.output.scrollHeight;
}

function runCommand(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  if (trimmed === "help") {
    log(HELP_TEXT);
    return;
  }
  cmdHistory.push(trimmed);
  histIdx = cmdHistory.length;
  log("$ " + trimmed, "ok");

  const r = executeGitCommand(state, trimmed.startsWith("git") ? trimmed : trimmed === "undo" ? "undo" : "git " + trimmed);
  if (r.ok) {
    if (r.message) log(r.message);
    renderGraph();
    checkWin();
  } else {
    log(r.error || "command failed", "err");
  }
}

function checkWin() {
  if (!activeChallenge) return;
  if (activeChallenge.check(state)) {
    els.modalTitle.textContent = "关卡完成！";
    els.modalBody.textContent = `恭喜通关：${activeChallenge.title}`;
    els.modal.classList.add("show");
  }
}

function renderGraph() {
  const layout = buildLayout(state);
  const g = els.graphRoot;

  while (g.firstChild) g.removeChild(g.firstChild);

  const pos = new Map(layout.nodes.map((n) => [n.hash, n]));
  layout.edges.forEach((e, i) => {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    if (!a || !b) return;
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", bezierPath(a.x, a.y, b.x, b.y));
    path.setAttribute("class", "edge" + (e.merge ? " merge" : ""));
    path.setAttribute("stroke", EDGE_COLORS[i % EDGE_COLORS.length]);
    g.appendChild(path);
  });

  layout.nodes.forEach((n, i) => {
    const grp = document.createElementNS("http://www.w3.org/2000/svg", "g");
    grp.setAttribute("class", "commit-node" + (n.ghost ? " ghost" : ""));
    grp.dataset.hash = n.hash;

    const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    circle.setAttribute("cx", n.x);
    circle.setAttribute("cy", n.y);
    circle.setAttribute("r", 9);
    circle.setAttribute("fill", EDGE_COLORS[i % EDGE_COLORS.length]);

    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.setAttribute("x", n.x + 14);
    label.setAttribute("y", n.y + 4);
    label.textContent = n.hash.slice(0, 7);

    grp.appendChild(circle);
    grp.appendChild(label);
    grp.addEventListener("mouseenter", () => showTip(n));
    grp.addEventListener("mouseleave", hideTip);
    g.appendChild(grp);
  });

  layout.branchLabels.forEach((lb) => {
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    const w = Math.max(48, lb.name.length * 6.5);
    rect.setAttribute("class", "badge-bg");
    rect.setAttribute("x", lb.x - 8);
    rect.setAttribute("y", lb.y - 26);
    rect.setAttribute("width", w);
    rect.setAttribute("height", 18);
    rect.setAttribute("rx", 6);
    rect.setAttribute("fill", lb.type.includes("head") ? "#9e6a03" : lb.type === "tag" ? "#238636" : "#1f6feb");

    const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
    text.setAttribute("class", "branch-badge");
    text.setAttribute("x", lb.x);
    text.setAttribute("y", lb.y - 13);
    text.textContent = lb.name;

    g.appendChild(rect);
    g.appendChild(text);
  });

  els.viewport.setAttribute("viewBox", `0 0 ${layout.width} ${layout.height}`);
}

function showTip(n) {
  els.tipText.textContent = `${n.hash}\n${n.message}${n.ghost ? "\n(orphaned — rebase)" : ""}`;
  els.tooltip.classList.add("show");
}

function hideTip() {
  els.tooltip.classList.remove("show");
}

function setMode(newMode, challengeId) {
  mode = newMode;
  els.modal.classList.remove("show");
  document.querySelectorAll(".mode-tabs button").forEach((b) => {
    if (newMode === "sandbox") {
      b.classList.toggle("active", b.dataset.mode === "sandbox");
    } else {
      b.classList.toggle("active", b.dataset.mode === "challenge" && parseInt(b.dataset.challenge, 10) === challengeId);
    }
  });

  if (newMode === "sandbox") {
    activeChallenge = null;
    state = initSandboxState();
    els.challengeDesc.textContent = "自由沙盒：默认 main / feature 分叉，任意练习 Git 命令。";
  } else {
    activeChallenge = CHALLENGES.find((c) => c.id === challengeId);
    state = activeChallenge.setup();
    els.challengeDesc.textContent = activeChallenge.title + " — " + activeChallenge.description;
  }
  els.output.innerHTML = "";
  log(mode === "sandbox" ? "进入自由沙盒模式。" : `开始关卡 ${challengeId}。输入 help 查看命令。`);
  renderGraph();
}

function completions(partial) {
  const cmds = [
    "git commit -m \"",
    "git branch",
    "git checkout main",
    "git checkout feature",
    "git checkout -b ",
    "git merge feature",
    "git rebase main",
    "git cherry-pick ",
    "git reset --hard HEAD~1",
    "git revert HEAD",
    "git tag v1",
    "undo",
    "help",
  ];
  const branches = [...state.branches.keys()].map((b) => `git checkout ${b}`);
  const all = cmds.concat(branches);
  return all.filter((c) => c.startsWith(partial));
}

function setupPanZoom() {
  let pan = { x: 0, y: 0 };
  let scale = 1;
  let drag = null;

  function applyTransform() {
    els.graphRoot.setAttribute("transform", `translate(${pan.x},${pan.y}) scale(${scale})`);
  }

  els.viewport.addEventListener("wheel", (e) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    scale = Math.min(2.5, Math.max(0.35, scale * delta));
    applyTransform();
  });

  els.viewport.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX - pan.x, y: e.clientY - pan.y };
    els.viewport.classList.add("dragging");
  });
  window.addEventListener("mousemove", (e) => {
    if (!drag) return;
    pan.x = e.clientX - drag.x;
    pan.y = e.clientY - drag.y;
    applyTransform();
  });
  window.addEventListener("mouseup", () => {
    drag = null;
    els.viewport.classList.remove("dragging");
  });

  els.zoomIn.onclick = () => {
    scale = Math.min(2.5, scale * 1.15);
    applyTransform();
  };
  els.zoomOut.onclick = () => {
    scale = Math.max(0.35, scale / 1.15);
    applyTransform();
  };
  els.zoomReset.onclick = () => {
    pan = { x: 40, y: 40 };
    scale = 1;
    applyTransform();
  };
  pan = { x: 40, y: 40 };
  applyTransform();
}

function init() {
  els.output = $("terminalOutput");
  els.input = $("terminalInput");
  els.graphRoot = $("graphRoot");
  els.viewport = $("graphViewport");
  els.challengeDesc = $("challengeDesc");
  els.modal = $("winModal");
  els.modalTitle = $("modalTitle");
  els.modalBody = $("modalBody");
  els.tooltip = $("commitTooltip");
  els.tipText = $("tipText");
  els.zoomIn = $("zoomIn");
  els.zoomOut = $("zoomOut");
  els.zoomReset = $("zoomReset");

  $("modalClose").onclick = () => els.modal.classList.remove("show");

  document.querySelectorAll(".mode-tabs button").forEach((btn) => {
    btn.onclick = () => {
      const m = btn.dataset.mode;
      const cid = btn.dataset.challenge ? parseInt(btn.dataset.challenge, 10) : null;
      setMode(m, cid);
    };
  });

  document.querySelectorAll("[data-cmd]").forEach((btn) => {
    btn.onclick = () => runCommand(btn.dataset.cmd);
  });

  els.input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const v = els.input.value;
      els.input.value = "";
      runCommand(v);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!cmdHistory.length) return;
      histIdx = Math.max(0, histIdx - 1);
      els.input.value = cmdHistory[histIdx];
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!cmdHistory.length) return;
      histIdx = Math.min(cmdHistory.length, histIdx + 1);
      els.input.value = histIdx >= cmdHistory.length ? "" : cmdHistory[histIdx];
    } else if (e.key === "Tab") {
      e.preventDefault();
      const list = completions(els.input.value);
      if (list.length === 1) els.input.value = list[0];
      else if (list.length > 1) log("补全: " + list.join(" | "));
    }
  });

  setupPanZoom();
  setMode("sandbox");
}

document.addEventListener("DOMContentLoaded", init);