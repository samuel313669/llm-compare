const worldCanvas = document.getElementById("worldCanvas");
const slamCanvas = document.getElementById("slamCanvas");
const chartCanvas = document.getElementById("chartCanvas");
const worldCtx = worldCanvas.getContext("2d");
const slamCtx = slamCanvas.getContext("2d");
const chartCtx = chartCanvas.getContext("2d");
const beliefOff = document.createElement("canvas");
beliefOff.width = GW;
beliefOff.height = GH;
const beliefOffCtx = beliefOff.getContext("2d");
const beliefImage = beliefOffCtx.createImageData(GW, GH);

const sim = createSim("apartment");
sim.tool = "select";
sim.cam = { zoom: 1, panX: 0, panY: 0 };
sim.ldsSpin = 0;
sim.chartHistory = [];
sim.laserPtsPerSec = 0;
sim.scanRateTimer = 0;
sim.showGt = false;

let lastFrameTime = performance.now();
let drag = null;
let wallDraft = null;
let panning = null;

function resizeCanvas(canvas) {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(2, Math.floor(rect.width * dpr));
  const h = Math.max(2, Math.floor(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

function viewport(canvas) {
  const pad = 18 * (canvas.width / Math.max(1, canvas.clientWidth));
  const sx = (canvas.width - pad * 2) / WORLD_W;
  const sy = (canvas.height - pad * 2) / WORLD_H;
  const scale = Math.min(sx, sy) * sim.cam.zoom;
  const ox = (canvas.width - WORLD_W * scale) * 0.5 + sim.cam.panX;
  const oy = (canvas.height - WORLD_H * scale) * 0.5 + sim.cam.panY;
  return { scale, ox, oy };
}

function worldToScreen(canvas, x, y) {
  const v = viewport(canvas);
  return { x: v.ox + x * v.scale, y: v.oy + y * v.scale };
}

function screenToWorld(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const px = ((clientX - rect.left) / rect.width) * canvas.width;
  const py = ((clientY - rect.top) / rect.height) * canvas.height;
  const v = viewport(canvas);
  return { x: (px - v.ox) / v.scale, y: (py - v.oy) / v.scale };
}

function applyCam(ctx, canvas) {
  const v = viewport(canvas);
  ctx.setTransform(v.scale, 0, 0, v.scale, v.ox, v.oy);
}

function drawDock(ctx, dock) {
  ctx.save();
  ctx.translate(dock.x, dock.y);
  ctx.rotate(dock.angle || 0);
  ctx.fillStyle = "#134e4a";
  ctx.strokeStyle = "#2ee6d6";
  ctx.lineWidth = 0.03;
  ctx.beginPath();
  ctx.roundRect(-0.22, -0.16, 0.44, 0.32, 0.05);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f0b429";
  ctx.fillRect(-0.08, -0.04, 0.16, 0.08);
  ctx.restore();
  ctx.fillStyle = "rgba(46,230,214,0.85)";
  ctx.font = "0.16px sans-serif";
  ctx.fillText("Dock", dock.x - 0.18, dock.y + 0.38);
}

function drawFurniture(ctx, obj) {
  ctx.save();
  ctx.translate(obj.x, obj.y);
  ctx.rotate(obj.angle || 0);
  if (obj.kind === "circle") {
    ctx.beginPath();
    ctx.arc(0, 0, obj.r, 0, Math.PI * 2);
    ctx.fillStyle = obj.color;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 0.025;
    ctx.stroke();
    if (obj.style === "chair") {
      ctx.beginPath();
      ctx.arc(0, 0, obj.r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(15,23,42,0.45)";
      ctx.fill();
    }
    if (obj.style === "plant") {
      ctx.fillStyle = "#14532d";
      ctx.beginPath();
      ctx.arc(0, 0, obj.r * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const w = obj.w;
    const h = obj.h;
    ctx.fillStyle = obj.isWall ? "#3d5166" : obj.color;
    ctx.strokeStyle = obj.isWall ? "#94a3b8" : "rgba(255,255,255,0.16)";
    ctx.lineWidth = obj.isWall ? 0.02 : 0.025;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, obj.isWall ? 0.02 : 0.05);
    ctx.fill();
    ctx.stroke();
    if (obj.style === "sofa") {
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(-w / 2 + 0.08, -h / 2 + 0.08, w - 0.16, h * 0.38);
    }
    if (obj.style === "bed") {
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(-w / 2 + 0.1, -h / 2 + 0.08, w * 0.32, 0.28);
      ctx.fillRect(-w / 2 + 0.48, -h / 2 + 0.08, w * 0.32, 0.28);
    }
    if (obj.style === "box") {
      ctx.strokeStyle = "#fde68a";
      ctx.strokeRect(-w / 2 + 0.06, -h / 2 + 0.06, w - 0.12, h - 0.12);
    }
  }
  ctx.restore();
  if (obj.label) {
    ctx.fillStyle = "rgba(226,232,240,0.78)";
    ctx.font = "0.15px sans-serif";
    ctx.fillText(obj.label, obj.x - 0.18, obj.y + 0.06);
  }
}

function drawRobot(ctx, pose, flash) {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.theta);
  if (flash > 0) {
    ctx.beginPath();
    ctx.arc(0, 0, ROBOT_R + 0.08, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(251,113,133,${0.25 + flash * 0.4})`;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, ROBOT_R, 0, Math.PI * 2);
  ctx.fillStyle = "#0f766e";
  ctx.fill();
  ctx.lineWidth = 0.025;
  ctx.strokeStyle = "#99f6e4";
  ctx.stroke();
  ctx.fillStyle = "#134e4a";
  ctx.fillRect(-0.12, -0.16, 0.08, 0.07);
  ctx.fillRect(-0.12, 0.09, 0.08, 0.07);
  ctx.fillStyle = "#fb7185";
  ctx.beginPath();
  ctx.arc(ROBOT_R - 0.02, 0, 0.035, -0.9, 0.9);
  ctx.fill();
  ctx.rotate(sim.ldsSpin);
  ctx.fillStyle = "#67e8f9";
  ctx.beginPath();
  ctx.arc(0, 0, 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(0.02, -0.012, 0.07, 0.024);
  ctx.restore();
}

function renderWorld() {
  resizeCanvas(worldCanvas);
  const ctx = worldCtx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#08141d";
  ctx.fillRect(0, 0, worldCanvas.width, worldCanvas.height);
  applyCam(ctx, worldCanvas);

  ctx.fillStyle = "#c4a574";
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.strokeStyle = "rgba(90, 62, 32, 0.18)";
  ctx.lineWidth = 0.015;
  for (let x = 0; x <= WORLD_W; x += 0.4) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD_H);
    ctx.stroke();
  }
  for (let y = 0; y <= WORLD_H; y += 0.4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_W, y);
    ctx.stroke();
  }

  ctx.fillStyle = "rgba(68, 48, 28, 0.55)";
  ctx.font = "0.28px sans-serif";
  for (const room of sim.rooms) ctx.fillText(room.name, room.x, room.y);

  for (const w of sim.walls) drawFurniture(ctx, w);
  drawDock(ctx, sim.dock);
  for (const f of sim.furniture) drawFurniture(ctx, f);
  for (const d of sim.dynamicObstacles) drawFurniture(ctx, d);

  if (sim.trueTrail.length > 1) {
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    ctx.lineWidth = 0.045;
    ctx.beginPath();
    ctx.moveTo(sim.trueTrail[0].x, sim.trueTrail[0].y);
    for (let i = 1; i < sim.trueTrail.length; i++) ctx.lineTo(sim.trueTrail[i].x, sim.trueTrail[i].y);
    ctx.stroke();
  }

  const pose = sim.truePose;
  ctx.fillStyle = "rgba(34, 211, 238, 0.22)";
  ctx.beginPath();
  ctx.moveTo(pose.x, pose.y);
  for (let i = 0; i < sim.scanHits.length; i++) {
    const h = sim.scanHits[i];
    ctx.lineTo(pose.x + h.dist * Math.cos(pose.theta + h.relAngle), pose.y + h.dist * Math.sin(pose.theta + h.relAngle));
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(103, 232, 249, 0.72)";
  ctx.lineWidth = 0.018;
  for (let i = 0; i < sim.scanHits.length; i++) {
    const h = sim.scanHits[i];
    ctx.beginPath();
    ctx.moveTo(pose.x, pose.y);
    ctx.lineTo(pose.x + h.dist * Math.cos(pose.theta + h.relAngle), pose.y + h.dist * Math.sin(pose.theta + h.relAngle));
    ctx.stroke();
  }
  ctx.fillStyle = "#ef4444";
  for (let i = 0; i < sim.scanHits.length; i++) {
    const h = sim.scanHits[i];
    if (!h.hit) continue;
    ctx.beginPath();
    ctx.arc(pose.x + h.dist * Math.cos(pose.theta + h.relAngle), pose.y + h.dist * Math.sin(pose.theta + h.relAngle), 0.038, 0, Math.PI * 2);
    ctx.fill();
  }

  if (wallDraft) {
    ctx.strokeStyle = "#f0b429";
    ctx.lineWidth = 0.06;
    ctx.beginPath();
    ctx.moveTo(wallDraft.x1, wallDraft.y1);
    ctx.lineTo(wallDraft.x2, wallDraft.y2);
    ctx.stroke();
  }

  drawRobot(ctx, pose, Math.max(sim.replanFlash, sim.bumperFlash));
}

function paintBelief() {
  const data = beliefImage.data;
  const L = sim.logOdds;
  for (let i = 0; i < GSIZE; i++) {
    const p = logOddsToProb(L[i]);
    const o = i * 4;
    if (Math.abs(L[i]) <= L_UNKNOWN) {
      data[o] = 75;
      data[o + 1] = 85;
      data[o + 2] = 99;
    } else if (L[i] > 0) {
      const k = Math.min(1, (p - 0.5) * 2);
      data[o] = Math.round(18 + (1 - k) * 40);
      data[o + 1] = Math.round(22 + (1 - k) * 40);
      data[o + 2] = Math.round(28 + (1 - k) * 40);
    } else {
      const k = Math.min(1, (0.5 - p) * 2);
      data[o] = Math.round(168 + k * 50);
      data[o + 1] = Math.round(214 + k * 30);
      data[o + 2] = Math.round(220 + k * 25);
    }
    data[o + 3] = 255;
  }
  beliefOffCtx.putImageData(beliefImage, 0, 0);
}

function renderSlam() {
  resizeCanvas(slamCanvas);
  paintBelief();
  const ctx = slamCtx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#050b12";
  ctx.fillRect(0, 0, slamCanvas.width, slamCanvas.height);
  applyCam(ctx, slamCanvas);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(beliefOff, 0, 0, WORLD_W, WORLD_H);

  if (sim.showGt) {
    ctx.fillStyle = "rgba(251, 113, 133, 0.28)";
    for (let gy = 0; gy < GH; gy++) {
      for (let gx = 0; gx < GW; gx++) {
        if (sim.gtOcc[gy * GW + gx]) ctx.fillRect(gx * RES, gy * RES, RES, RES);
      }
    }
  }

  if (sim.estTrail.length > 1) {
    ctx.strokeStyle = "rgba(196, 181, 253, 0.8)";
    ctx.lineWidth = 0.04;
    ctx.beginPath();
    ctx.moveTo(sim.estTrail[0].x, sim.estTrail[0].y);
    for (let i = 1; i < sim.estTrail.length; i++) ctx.lineTo(sim.estTrail[i].x, sim.estTrail[i].y);
    ctx.stroke();
  }

  if (sim.plannedPath && sim.plannedPath.length) {
    ctx.setLineDash([0.12, 0.08]);
    ctx.strokeStyle = sim.state === "ZIGZAG" ? "#86efac" : "#f0b429";
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    ctx.moveTo(sim.estPose.x, sim.estPose.y);
    for (let i = sim.pathIndex; i < sim.plannedPath.length; i++) {
      ctx.lineTo(sim.plannedPath[i].x, sim.plannedPath[i].y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const t = performance.now() / 280;
  for (let i = 0; i < sim.frontiers.length; i++) {
    const f = sim.frontiers[i];
    const r = 0.08 + 0.03 * Math.sin(t + i);
    ctx.beginPath();
    ctx.arc(f.x, f.y, r, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(46, 230, 214, 0.85)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 0.015;
    ctx.stroke();
  }

  drawRobot(ctx, sim.estPose, sim.replanFlash);
}

function renderChart() {
  const ctx = chartCtx;
  const w = chartCanvas.width;
  const h = chartCanvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0b1722";
  ctx.fillRect(0, 0, w, h);
  const hist = sim.chartHistory;
  if (hist.length < 2) return;
  const drawLine = (key, color) => {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < hist.length; i++) {
      const x = (i / (hist.length - 1)) * (w - 4) + 2;
      const y = h - 4 - (hist[i][key] / 100) * (h - 8);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  };
  drawLine("explore", "#2ee6d6");
  drawLine("clean", "#86efac");
  drawLine("error", "#f0b429");
}

function syncHud() {
  const m = sim.metrics;
  document.getElementById("kpi-explore").textContent = m.explore.toFixed(1) + "%";
  document.getElementById("bar-explore").style.width = m.explore.toFixed(1) + "%";
  let known = 0;
  for (let i = 0; i < GSIZE; i++) {
    if (sim.interiorMask[i] && Math.abs(sim.logOdds[i]) > L_UNKNOWN) known++;
  }
  document.getElementById("kpi-explore-cells").textContent = known + " / " + sim.totalInteriorCells;
  document.getElementById("kpi-clean").textContent = m.clean.toFixed(1) + "%";
  document.getElementById("bar-clean").style.width = m.clean.toFixed(1) + "%";
  document.getElementById("kpi-clean-area").textContent = ((m.clean / 100) * sim.totalWalkableCells * RES * RES).toFixed(1) + " m²";
  document.getElementById("kpi-error").textContent = m.error.toFixed(1) + "%";
  document.getElementById("kpi-iou").textContent = "IoU " + m.iou.toFixed(1) + "%";
  document.getElementById("kpi-drift-detail").textContent =
    "错判格已计入误差 · 位姿误差 " + (m.poseErr * 100).toFixed(1) + "cm";
  document.getElementById("kpi-battery").textContent = sim.battery.toFixed(0) + "%";
  document.getElementById("bar-battery").style.width = sim.battery.toFixed(1) + "%";
  document.getElementById("kpi-battery-state").textContent =
    sim.state === "CHARGING" ? "充电中" : sim.battery <= 20 ? "低电" : "正常";
  document.getElementById("kpi-replan").textContent = sim.replanCount + " 次";
  const mm = Math.floor(sim.time / 60);
  const ss = Math.floor(sim.time % 60);
  document.getElementById("kpi-time").textContent =
    String(mm).padStart(2, "0") + ":" + String(ss).padStart(2, "0");
  document.getElementById("kpi-lidar-rate").textContent =
    sim.laserPtsPerSec + " pts/s · " + sim.frontiers.length + " Frontiers";
  document.getElementById("true-pose-chip").textContent =
    "True: x=" + sim.truePose.x.toFixed(2) + " y=" + sim.truePose.y.toFixed(2) +
    " θ=" + ((sim.truePose.theta * 180) / Math.PI).toFixed(0) + "°";
  document.getElementById("est-pose-chip").textContent =
    "Est: x=" + sim.estPose.x.toFixed(2) + " y=" + sim.estPose.y.toFixed(2) +
    " Δ=" + (m.poseErr * 100).toFixed(1) + "cm";
  document.querySelectorAll(".fsm-pill").forEach((el) => {
    el.classList.toggle("active", el.dataset.state === sim.state);
  });
  document.getElementById("btn-pause").textContent = sim.paused ? "继续" : "暂停";
}

function setPressed(selector, attr, value) {
  document.querySelectorAll(selector).forEach((btn) => {
    btn.setAttribute("aria-pressed", btn.getAttribute(attr) === String(value) ? "true" : "false");
  });
}

function refreshPresetUi() {
  const p = PRESETS[sim.presetKey];
  document.getElementById("preset-room-summary").textContent = p.summary;
  setPressed("[data-preset]", "data-preset", sim.presetKey);
}

function assignNav(wx, wy) {
  sim.userNavGoal = { x: wx, y: wy };
  const path = planAStar(sim.logOdds, sim.costGrid, sim.estPose.x, sim.estPose.y, wx, wy, {
    knownSafeOnly: false,
    allowGoalUnknown: true,
  });
  if (path) {
    sim.plannedPath = path;
    sim.pathIndex = 0;
    sim.activeGoal = { x: wx, y: wy, type: "user" };
    if (sim.state !== "RETURNING" && sim.state !== "CHARGING") sim.state = "FRONTIER";
  }
}

function hitMovable(wx, wy) {
  for (let i = sim.dynamicObstacles.length - 1; i >= 0; i--) {
    if (pointInObject(wx, wy, sim.dynamicObstacles[i], 0.04)) {
      return { list: sim.dynamicObstacles, idx: i, obj: sim.dynamicObstacles[i] };
    }
  }
  for (let i = sim.furniture.length - 1; i >= 0; i--) {
    if (sim.furniture[i].movable && pointInObject(wx, wy, sim.furniture[i], 0.04)) {
      return { list: sim.furniture, idx: i, obj: sim.furniture[i] };
    }
  }
  return null;
}

function geometryChanged() {
  rebuildGroundTruthGrid(sim);
  sim.zigzagNeedsRebuild = true;
  performLidarScanAndMap(sim, true);
  rebuildCostGrid(sim.logOdds, sim.costGrid);
  if (sim.state !== "CHARGING" && sim.state !== "DONE") triggerReplan(sim, "geometry_change");
  updateMetrics(sim);
}

function addCircle(wx, wy) {
  sim.dynamicObstacles.push({
    id: "dyn-circ-" + sim.nextDynId++,
    kind: "circle",
    isWall: false,
    movable: true,
    dynamic: true,
    label: "圆障",
    x: clamp(wx, 0.4, WORLD_W - 0.4),
    y: clamp(wy, 0.4, WORLD_H - 0.4),
    r: 0.28,
    color: "#ea580c",
    style: "round",
  });
  geometryChanged();
}

function addWall(x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 0.25) return;
  sim.dynamicObstacles.push({
    id: "dyn-wall-" + sim.nextDynId++,
    kind: "rect",
    isWall: false,
    movable: true,
    dynamic: true,
    label: "挡墙",
    x: (x1 + x2) * 0.5,
    y: (y1 + y2) * 0.5,
    w: len,
    h: 0.16,
    angle: Math.atan2(y2 - y1, x2 - x1),
    color: "#f59e0b",
    style: "box",
  });
  geometryChanged();
}

function eraseAt(wx, wy) {
  const hit = hitMovable(wx, wy);
  if (!hit) return;
  hit.list.splice(hit.idx, 1);
  geometryChanged();
}

function onPointerDown(canvas, e) {
  const w = screenToWorld(canvas, e.clientX, e.clientY);
  if (e.button === 1 || e.shiftKey) {
    panning = { x: e.clientX, y: e.clientY, panX: sim.cam.panX, panY: sim.cam.panY };
    return;
  }
  if (canvas === slamCanvas) {
    assignNav(w.x, w.y);
    return;
  }
  if (sim.tool === "box") {
    addDynamicBox(sim, w.x, w.y);
    geometryChanged();
    return;
  }
  if (sim.tool === "circle") {
    addCircle(w.x, w.y);
    return;
  }
  if (sim.tool === "erase") {
    eraseAt(w.x, w.y);
    return;
  }
  if (sim.tool === "wall") {
    wallDraft = { x1: w.x, y1: w.y, x2: w.x, y2: w.y };
    return;
  }
  const hit = hitMovable(w.x, w.y);
  if (hit) {
    drag = { obj: hit.obj, dx: w.x - hit.obj.x, dy: w.y - hit.obj.y };
    return;
  }
  assignNav(w.x, w.y);
}

function onPointerMove(canvas, e) {
  if (panning) {
    sim.cam.panX = panning.panX + (e.clientX - panning.x) * (canvas.width / canvas.clientWidth);
    sim.cam.panY = panning.panY + (e.clientY - panning.y) * (canvas.height / canvas.clientHeight);
    return;
  }
  const w = screenToWorld(canvas, e.clientX, e.clientY);
  if (wallDraft) {
    wallDraft.x2 = w.x;
    wallDraft.y2 = w.y;
    return;
  }
  if (drag) {
    drag.obj.x = clamp(w.x - drag.dx, 0.3, WORLD_W - 0.3);
    drag.obj.y = clamp(w.y - drag.dy, 0.3, WORLD_H - 0.3);
  }
}

function onPointerUp() {
  if (wallDraft) {
    addWall(wallDraft.x1, wallDraft.y1, wallDraft.x2, wallDraft.y2);
    wallDraft = null;
  }
  if (drag) {
    drag = null;
    geometryChanged();
  }
  panning = null;
}

function bindCanvas(canvas) {
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    onPointerDown(canvas, e);
  });
  canvas.addEventListener("pointermove", (e) => onPointerMove(canvas, e));
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    sim.cam.zoom = clamp(sim.cam.zoom * factor, 0.6, 3.2);
  }, { passive: false });
}

bindCanvas(worldCanvas);
bindCanvas(slamCanvas);

document.querySelectorAll("[data-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    loadPreset(sim, btn.dataset.preset);
    sim.chartHistory = [];
    refreshPresetUi();
  });
});
document.getElementById("btn-pause").addEventListener("click", () => {
  sim.paused = !sim.paused;
});
document.querySelectorAll("[data-speed]").forEach((btn) => {
  btn.addEventListener("click", () => {
    sim.speed = Number(btn.dataset.speed);
    setPressed("[data-speed]", "data-speed", btn.dataset.speed);
  });
});
document.getElementById("btn-dock").addEventListener("click", () => initiateReturnToDock(sim, false));
document.getElementById("btn-reset").addEventListener("click", () => {
  loadPreset(sim, sim.presetKey);
  sim.chartHistory = [];
});
document.querySelectorAll("[data-tool]").forEach((btn) => {
  btn.addEventListener("click", () => {
    sim.tool = btn.dataset.tool;
    setPressed("[data-tool]", "data-tool", sim.tool);
  });
});
document.getElementById("btn-clear-obs").addEventListener("click", () => {
  sim.dynamicObstacles = [];
  geometryChanged();
});
document.querySelectorAll("[data-beams]").forEach((btn) => {
  btn.addEventListener("click", () => {
    sim.beams = Number(btn.dataset.beams);
    setPressed("[data-beams]", "data-beams", btn.dataset.beams);
  });
});
document.getElementById("range-slider").addEventListener("input", (e) => {
  sim.maxRange = Number(e.target.value);
  document.getElementById("range-val").textContent = sim.maxRange.toFixed(1) + "m";
});
document.getElementById("noise-slider").addEventListener("input", (e) => {
  sim.noiseSigma = Number(e.target.value);
  document.getElementById("noise-val").textContent = sim.noiseSigma.toFixed(3) + "m";
});
document.getElementById("chk-drift").addEventListener("change", (e) => {
  sim.odomDrift = e.target.checked;
});
document.getElementById("chk-scanmatch").addEventListener("change", (e) => {
  sim.scanMatch = e.target.checked;
});
document.getElementById("chk-gt-overlay").addEventListener("change", (e) => {
  sim.showGt = e.target.checked;
});
document.getElementById("btn-zoom-in").addEventListener("click", () => {
  sim.cam.zoom = clamp(sim.cam.zoom * 1.15, 0.6, 3.2);
});
document.getElementById("btn-zoom-out").addEventListener("click", () => {
  sim.cam.zoom = clamp(sim.cam.zoom / 1.15, 0.6, 3.2);
});
document.getElementById("btn-zoom-reset").addEventListener("click", () => {
  sim.cam.zoom = 1;
  sim.cam.panX = 0;
  sim.cam.panY = 0;
});

window.LidarSLAM = {
  sim,
  loadPreset: (key) => loadPreset(sim, key),
  tick: (dt) => tickSimulation(sim, dt),
};

refreshPresetUi();

function frameLoop(now) {
  const raw = Math.max(0.001, (now - lastFrameTime) / 1000);
  const realDt = Math.min(0.05, raw);
  lastFrameTime = now;
  sim.ldsSpin = (sim.ldsSpin + realDt * 16) % (Math.PI * 2);

  if (!sim.paused) {
    let remain = realDt * sim.speed;
    while (remain > 0.0005) {
      const dt = Math.min(0.04, remain);
      tickSimulation(sim, dt);
      remain -= dt;
    }
  }

  sim.scanRateTimer += raw;
  if (sim.scanRateTimer >= 0.25) {
    sim.laserPtsPerSec = Math.round(sim.scanCountAccum / sim.scanRateTimer);
    sim.scanCountAccum = 0;
    sim.scanRateTimer = 0;
  }

  if (sim.chartHistory.length === 0 || sim.time - (sim.chartHistory[sim.chartHistory.length - 1].t || 0) > 0.4) {
    sim.chartHistory.push({
      t: sim.time,
      explore: sim.metrics.explore,
      clean: sim.metrics.clean,
      error: sim.metrics.error,
    });
    if (sim.chartHistory.length > 90) sim.chartHistory.shift();
  }

  detectFrontiers && (sim.frontiers = detectFrontiers(sim.logOdds, sim.costGrid));
  syncHud();
  renderWorld();
  renderSlam();
  renderChart();
  requestAnimationFrame(frameLoop);
}

requestAnimationFrame(frameLoop);
