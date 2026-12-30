import { SUBSTEPS_PER_FRAME, FIXED_SUB_DT, GRAVITY } from './config.js';
import { MATERIALS } from './materials.js';
import { LEVELS } from './levels.js';
import { VEHICLE_SPECS } from './vehicles.js';
import { SoundEngine } from './audio.js';
import { PhysicsWorld } from './physics.js';
import { wrapAngle, pointToSegmentDist, lerpColor } from './math.js';

/* ======================================================================
 * 4. APPLICATION STATE, EDITOR, UNDO/REDO, SYMMETRY & RENDERER
 * ====================================================================== */
export class BridgeLabApp {
  constructor() {
    this.canvas = document.getElementById("simCanvas");
    this.ctx = this.canvas.getContext("2d");
    this.sound = new SoundEngine();

    // UI Elements
    this.budgetText = document.getElementById("budgetText");
    this.budgetBar = document.getElementById("budgetBar");
    this.memberCountText = document.getElementById("memberCountText");
    this.peakStressText = document.getElementById("peakStressText");
    this.peakForceText = document.getElementById("peakForceText");
    this.levelBadge = document.getElementById("levelBadge");
    this.levelDesc = document.getElementById("levelDesc");
    this.simToggleBtn = document.getElementById("simToggleBtn");
    this.slowMoBtn = document.getElementById("slowMoBtn");
    this.loadDemoBtn = document.getElementById("loadDemoBtn");
    this.vehicleSelect = document.getElementById("vehicleSelect");
    this.undoBtn = document.getElementById("undoBtn");
    this.redoBtn = document.getElementById("redoBtn");
    this.clearBridgeBtn = document.getElementById("clearBridgeBtn");
    this.symmetryBtn = document.getElementById("symmetryBtn");
    this.gridSnapBtn = document.getElementById("gridSnapBtn");
    this.stressLabelBtn = document.getElementById("stressLabelBtn");
    this.soundBtn = document.getElementById("soundBtn");
    this.bottomHint = document.getElementById("bottomHint");
    this.toastPill = document.getElementById("toastPill");
    this.srStatus = document.getElementById("srStatus");
    this.outcomeCard = document.getElementById("outcomeCard");
    this.outcomeTitle = document.getElementById("outcomeTitle");
    this.outcomeStars = document.getElementById("outcomeStars");
    this.outCost = document.getElementById("outCost");
    this.outPeak = document.getElementById("outPeak");
    this.outcomeDiag = document.getElementById("outcomeDiag");
    this.outReturnBtn = document.getElementById("outReturnBtn");
    this.outReplaySlowBtn = document.getElementById("outReplaySlowBtn");
    this.outNextBtn = document.getElementById("outNextBtn");

    // App State
    this.currentLevelIdx = 0;
    this.levelStars = [0, 0, 0, 0];
    this.savedDesigns = [null, null, null, null]; // retain player designs per level
    this.mode = "build"; // "build" | "sim"
    this.activeTool = "road";
    this.symmetry = false;
    this.gridSnap = true;
    this.showStressLabels = true;
    this.slowMo = false;
    this.vehicleOverride = "level";

    // Blueprint Data
    this.nodes = [];
    this.members = [];
    this.nextNodeSeq = 1;
    this.undoStack = [];
    this.redoStack = [];

    // Pointer Interaction State
    this.pointer = { x: 0, y: 0, worldX: 0, worldY: 0, inside: false };
    this.dragStart = null; // { snapX, snapY, nodeId, screenX, screenY, moved }
    this.pendingStart = null; // click-then-click start point
    this.hoverSnap = null; // { x, y, nodeId, isAnchor }
    this.hoverMemberIdx = -1;
    this.hoverNodeId = null;

    // Simulation State
    this.sim = null;
    this.simAccum = 0;
    this.lastRafTs = 0;
    this.waterTime = 0;
    this.toastTimer = null;

    // Viewport Camera
    this.cam = { scale: 42, cx: 0, cy: 0 };

    this.initPolyfillsAndAccessibility();
    this.bindEvents();
    this.resizeCanvas();
    this.loadLevel(0);
    requestAnimationFrame((ts) => this.loop(ts));
  }

  initPolyfillsAndAccessibility() {
    // Closedby fallback where unsupported
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      const dlg = document.getElementById("guideDialog");
      if (dlg) {
        const outside = (e) => {
          const r = dlg.getBoundingClientRect();
          return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };
        let downOut = false;
        dlg.addEventListener("pointerdown", (e) => { downOut = outside(e); });
        dlg.addEventListener("pointerup", (e) => { if (downOut && outside(e)) dlg.close(); });
      }
    }
    // Command invoker fallback if commandForElement unsupported
    if (!("commandForElement" in HTMLButtonElement.prototype)) {
      const helpBtn = document.getElementById("helpBtn");
      const dlg = document.getElementById("guideDialog");
      if (helpBtn && dlg) {
        helpBtn.addEventListener("click", () => dlg.showModal());
      }
    }
    // Focusgroup roving tabindex fallback for all toolbars
    if (!("focusGroup" in HTMLElement.prototype)) {
      document.querySelectorAll('[role="toolbar"]').forEach((bar) => {
        const items = Array.from(bar.querySelectorAll("button, select"));
        if (!items.length) return;
        items.forEach((el, i) => { el.tabIndex = i === 0 ? 0 : -1; });
        bar.addEventListener("focusin", ({ target }) => {
          if (items.includes(target)) {
            items.forEach((el) => { el.tabIndex = el === target ? 0 : -1; });
          }
        });
        bar.addEventListener("keydown", (e) => {
          const vertical = bar.getAttribute("aria-orientation") === "vertical";
          const step = vertical
            ? (e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0)
            : (e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0);
          if (step !== 0 || e.key === "Home" || e.key === "End") {
            const idx = items.indexOf(document.activeElement);
            if (idx < 0) return;
            e.preventDefault();
            const next = e.key === "Home" ? 0
              : e.key === "End" ? items.length - 1
              : (idx + step + items.length) % items.length;
            items[next].focus();
          }
        });
      });
    }
  }

  bindEvents() {
    window.addEventListener("resize", () => this.resizeCanvas());

    // Level buttons
    document.querySelectorAll(".level-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.level);
        if (idx !== this.currentLevelIdx) {
          this.loadLevel(idx);
        }
      });
    });

    // Material & Erase tool buttons
    document.querySelectorAll(".mat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.selectTool(btn.dataset.tool);
      });
    });

    // Top / Action buttons
    this.simToggleBtn.addEventListener("click", () => this.toggleSimulation());
    this.slowMoBtn.addEventListener("click", () => this.toggleSlowMo());
    this.loadDemoBtn.addEventListener("click", () => this.loadDemoBridge());
    this.vehicleSelect.addEventListener("change", () => {
      this.vehicleOverride = this.vehicleSelect.value;
      if (this.mode === "sim") {
        this.startSimulation();
      }
    });

    this.undoBtn.addEventListener("click", () => {
      if (this.undoBtn.getAttribute("aria-disabled") === "true") return;
      this.undo();
    });
    this.redoBtn.addEventListener("click", () => {
      if (this.redoBtn.getAttribute("aria-disabled") === "true") return;
      this.redo();
    });
    this.clearBridgeBtn.addEventListener("click", () => this.clearBlueprint());

    this.symmetryBtn.addEventListener("click", () => this.toggleSymmetry());
    this.gridSnapBtn.addEventListener("click", () => this.toggleGridSnap());
    this.stressLabelBtn.addEventListener("click", () => this.toggleStressLabels());
    this.soundBtn.addEventListener("click", () => this.toggleSound());

    // Outcome card actions
    this.outReturnBtn.addEventListener("click", () => this.stopSimulation());
    this.outReplaySlowBtn.addEventListener("click", () => {
      if (!this.slowMo) this.toggleSlowMo();
      this.startSimulation();
    });
    this.outNextBtn.addEventListener("click", () => {
      const next = (this.currentLevelIdx + 1) % LEVELS.length;
      this.loadLevel(next);
    });

    // Canvas interactions
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    this.canvas.addEventListener("pointerdown", (e) => this.onPointerDown(e));
    window.addEventListener("pointermove", (e) => this.onPointerMove(e));
    window.addEventListener("pointerup", (e) => this.onPointerUp(e));
    this.canvas.addEventListener("pointerleave", () => {
      this.pointer.inside = false;
    });

    // Keyboard shortcuts
    window.addEventListener("keydown", (e) => {
      const dlg = document.getElementById("guideDialog");
      if (dlg && dlg.open) return;
      if (e.target.tagName === "SELECT" || e.target.tagName === "INPUT") return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) this.redo();
        else this.undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        this.redo();
        return;
      }

      if (e.code === "Space") {
        e.preventDefault();
        this.toggleSimulation();
      } else if (e.key === "Escape") {
        this.pendingStart = null;
        this.dragStart = null;
      } else if (e.key === "1") {
        this.selectTool("road");
      } else if (e.key === "2") {
        this.selectTool("wood");
      } else if (e.key === "3") {
        this.selectTool("steel");
      } else if (e.key === "4") {
        this.selectTool("cable");
      } else if (e.key === "5") {
        this.selectTool("erase");
      } else if (e.key.toLowerCase() === "m") {
        this.toggleSymmetry();
      } else if (e.key.toLowerCase() === "g") {
        this.toggleGridSnap();
      } else if (e.key.toLowerCase() === "l") {
        this.toggleStressLabels();
      } else if (e.key.toLowerCase() === "s") {
        this.toggleSound();
      }
    });
  }

  /* -------------------- Camera & Coordinate Transforms -------------------- */
  resizeCanvas() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.viewW = rect.width;
    this.viewH = rect.height;
    this.fitCamera();
  }

  fitCamera() {
    const lvl = LEVELS[this.currentLevelIdx];
    if (!lvl || !this.viewW || !this.viewH) return;
    const b = lvl.worldBounds;
    const spanW = b.maxX - b.minX;
    const spanH = b.maxY - b.minY;
    // Reserve safe margin on left for material palette (~180px) & right HUD
    const padLeft = this.viewW > 960 ? 185 : 24;
    const padRight = 36;
    const padTop = 64;
    const padBottom = 56;
    const availW = Math.max(320, this.viewW - padLeft - padRight);
    const availH = Math.max(240, this.viewH - padTop - padBottom);
    const scale = Math.min(availW / spanW, availH / spanH);

    this.cam.scale = scale;
    this.cam.cx = (b.minX + b.maxX) * 0.5 - (padLeft - padRight) / (2 * scale);
    this.cam.cy = (b.minY + b.maxY) * 0.5 + (padTop - padBottom) / (2 * scale);
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.cam.cx) * this.cam.scale + this.viewW * 0.5,
      y: this.viewH * 0.5 - (wy - this.cam.cy) * this.cam.scale
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.viewW * 0.5) / this.cam.scale + this.cam.cx,
      y: (this.viewH * 0.5 - sy) / this.cam.scale + this.cam.cy
    };
  }

  /* -------------------- Level & Blueprint Management -------------------- */
  loadLevel(idx) {
    // Save current blueprint before switching
    if (this.currentLevelIdx >= 0 && this.currentLevelIdx < LEVELS.length) {
      this.savedDesigns[this.currentLevelIdx] = this.snapshotBlueprint();
    }

    if (this.mode === "sim") {
      this.mode = "build";
      this.sim = null;
    }

    this.currentLevelIdx = idx;
    const lvl = LEVELS[idx];

    document.querySelectorAll(".level-btn").forEach((b) => {
      b.setAttribute("aria-pressed", Number(b.dataset.level) === idx ? "true" : "false");
    });
    this.levelBadge.textContent = lvl.badge;
    this.levelDesc.textContent = lvl.desc;

    this.undoStack = [];
    this.redoStack = [];
    this.pendingStart = null;
    this.dragStart = null;
    this.outcomeCard.classList.remove("open", "win", "fail");

    if (this.savedDesigns[idx]) {
      this.restoreSnapshot(this.savedDesigns[idx]);
    } else {
      this.nodes = [];
      this.members = [];
      this.nextNodeSeq = 1;
    }

    this.fitCamera();
    this.updateModeUI();
    this.updateTelemetryUI();
    this.updateUndoRedoButtons();
    this.announce(`已切换至${lvl.name}`);
  }

  loadDemoBridge() {
    if (this.mode === "sim") {
      this.stopSimulation();
    }
    this.pushUndo();
    const lvl = LEVELS[this.currentLevelIdx];
    const demo = lvl.demoBridge;
    this.nodes = demo.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y }));
    this.members = demo.members.map(([a, b, mat]) => ({ a, b, mat }));
    this.nextNodeSeq = 200;
    this.pendingStart = null;
    this.dragStart = null;
    this.updateTelemetryUI();
    this.sound.playPlace("steel");
    this.showToast(`已载入「${lvl.name}」参考示范桥，可点击「开始通车」验证受力`, "success");
  }

  clearBlueprint() {
    if (this.mode === "sim") this.stopSimulation();
    if (this.nodes.length === 0 && this.members.length === 0) return;
    this.pushUndo();
    this.nodes = [];
    this.members = [];
    this.pendingStart = null;
    this.dragStart = null;
    this.updateTelemetryUI();
    this.sound.playDelete();
    this.showToast("已清空桥梁（可按撤销恢复）");
  }

  snapshotBlueprint() {
    return {
      nodes: this.nodes.map((n) => ({ ...n })),
      members: this.members.map((m) => ({ ...m })),
      nextNodeSeq: this.nextNodeSeq
    };
  }

  restoreSnapshot(snap) {
    this.nodes = snap.nodes.map((n) => ({ ...n }));
    this.members = snap.members.map((m) => ({ ...m }));
    this.nextNodeSeq = snap.nextNodeSeq || 1;
  }

  pushUndo() {
    this.undoStack.push(this.snapshotBlueprint());
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack = [];
    this.updateUndoRedoButtons();
  }

  undo() {
    if (this.mode === "sim") return;
    if (this.undoStack.length === 0) return;
    this.redoStack.push(this.snapshotBlueprint());
    const prev = this.undoStack.pop();
    this.restoreSnapshot(prev);
    this.pendingStart = null;
    this.updateUndoRedoButtons();
    this.updateTelemetryUI();
    this.sound.playDelete();
  }

  redo() {
    if (this.mode === "sim") return;
    if (this.redoStack.length === 0) return;
    this.undoStack.push(this.snapshotBlueprint());
    const next = this.redoStack.pop();
    this.restoreSnapshot(next);
    this.pendingStart = null;
    this.updateUndoRedoButtons();
    this.updateTelemetryUI();
    this.sound.playPlace("wood");
  }

  updateUndoRedoButtons() {
    const canUndo = this.mode === "build" && this.undoStack.length > 0;
    const canRedo = this.mode === "build" && this.redoStack.length > 0;
    this.undoBtn.setAttribute("aria-disabled", canUndo ? "false" : "true");
    this.redoBtn.setAttribute("aria-disabled", canRedo ? "false" : "true");
  }

  /* -------------------- Tool & Toggle Controls -------------------- */
  selectTool(tool) {
    this.activeTool = tool;
    this.pendingStart = null;
    document.querySelectorAll(".mat-btn").forEach((b) => {
      b.setAttribute("aria-pressed", b.dataset.tool === tool ? "true" : "false");
    });
    this.updateCanvasCursor();
  }

  toggleSymmetry() {
    this.symmetry = !this.symmetry;
    this.symmetryBtn.setAttribute("aria-pressed", String(this.symmetry));
    this.showToast(this.symmetry ? "对称镜像建造已开启" : "对称镜像建造已关闭");
  }

  toggleGridSnap() {
    this.gridSnap = !this.gridSnap;
    this.gridSnapBtn.setAttribute("aria-pressed", String(this.gridSnap));
  }

  toggleStressLabels() {
    this.showStressLabels = !this.showStressLabels;
    this.stressLabelBtn.setAttribute("aria-pressed", String(this.showStressLabels));
  }

  toggleSound() {
    this.sound.enabled = !this.sound.enabled;
    this.soundBtn.setAttribute("aria-pressed", String(this.sound.enabled));
    this.soundBtn.textContent = this.sound.enabled ? "🔊 音效" : "🔇 静音";
  }

  toggleSlowMo() {
    this.slowMo = !this.slowMo;
    this.slowMoBtn.setAttribute("aria-pressed", String(this.slowMo));
    this.slowMoBtn.textContent = this.slowMo ? "0.25x 慢放中" : "0.25x 慢动作";
    this.showToast(this.slowMo ? "已切换至 0.25x 慢动作精确复盘" : "已恢复 1.0x 正常流速");
  }

  updateCanvasCursor() {
    this.canvas.classList.remove("mode-delete", "mode-sim");
    if (this.mode === "sim") {
      this.canvas.classList.add("mode-sim");
    } else if (this.activeTool === "erase") {
      this.canvas.classList.add("mode-delete");
    }
  }

  /* -------------------- Blueprint Geometry & Budget Math -------------------- */
  getAllBlueprintNodes() {
    return [...LEVELS[this.currentLevelIdx].anchors, ...this.nodes];
  }

  findBlueprintNodeById(id) {
    const lvl = LEVELS[this.currentLevelIdx];
    return lvl.anchors.find((a) => a.id === id) || this.nodes.find((n) => n.id === id) || null;
  }

  findNodeAtCoords(x, y, eps = 0.14) {
    for (const n of this.getAllBlueprintNodes()) {
      if (Math.hypot(n.x - x, n.y - y) <= eps) return n;
    }
    return null;
  }

  getMemberCost(len, matId) {
    const mat = MATERIALS[matId];
    return Math.round(len * mat.costPerMeter);
  }

  computeTotalCost() {
    let total = 0;
    for (const m of this.members) {
      const n1 = this.findBlueprintNodeById(m.a);
      const n2 = this.findBlueprintNodeById(m.b);
      if (!n1 || !n2) continue;
      total += this.getMemberCost(Math.hypot(n2.x - n1.x, n2.y - n1.y), m.mat);
    }
    return total;
  }

  snapWorldPoint(wx, wy) {
    // 1. Check snap to existing anchor or user node first (radius ~0.42m)
    let bestNode = null;
    let bestDist = 0.44;
    for (const n of this.getAllBlueprintNodes()) {
      const d = Math.hypot(n.x - wx, n.y - wy);
      if (d < bestDist) {
        bestDist = d;
        bestNode = n;
      }
    }
    if (bestNode) {
      return { x: bestNode.x, y: bestNode.y, nodeId: bestNode.id, isAnchor: Boolean(bestNode.fixed) };
    }

    // 2. Snap to 0.5m engineering grid if gridSnap active
    let sx = this.gridSnap ? Math.round(wx * 2) / 2 : Number(wx.toFixed(2));
    let sy = this.gridSnap ? Math.round(wy * 2) / 2 : Number(wy.toFixed(2));

    // Clamp inside playable valley bounds
    const lvl = LEVELS[this.currentLevelIdx];
    sx = Math.max(lvl.leftSpanX - 2.0, Math.min(lvl.rightSpanX + 2.0, sx));
    sy = Math.max(lvl.waterY + 0.5, Math.min(lvl.worldBounds.maxY - 0.5, sy));

    const exact = this.findNodeAtCoords(sx, sy, 0.08);
    return {
      x: sx,
      y: sy,
      nodeId: exact ? exact.id : null,
      isAnchor: exact ? Boolean(exact.fixed) : false
    };
  }

  findNearestMember(wx, wy, maxDist = 0.34) {
    let bestIdx = -1;
    let bestD = maxDist;
    this.members.forEach((m, idx) => {
      const n1 = this.findBlueprintNodeById(m.a);
      const n2 = this.findBlueprintNodeById(m.b);
      if (!n1 || !n2) return;
      const d = pointToSegmentDist(wx, wy, n1.x, n1.y, n2.x, n2.y);
      if (d < bestD) {
        bestD = d;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  memberExists(idA, idB) {
    return this.members.some((m) => (m.a === idA && m.b === idB) || (m.a === idB && m.b === idA));
  }

  getOrCreateNodeAt(x, y) {
    const existing = this.findNodeAtCoords(x, y, 0.08);
    if (existing) return existing.id;
    const id = `u_${this.nextNodeSeq++}`;
    this.nodes.push({ id, x, y });
    return id;
  }

  pruneOrphanNodes() {
    const used = new Set();
    for (const m of this.members) {
      used.add(m.a);
      used.add(m.b);
    }
    this.nodes = this.nodes.filter((n) => used.has(n.id));
  }

  tryPlaceMember(ptA, ptB, matId) {
    const mat = MATERIALS[matId];
    const len = Math.hypot(ptB.x - ptA.x, ptB.y - ptA.y);
    if (len < 0.25) return false;

    if (len > mat.maxLen + 1e-4) {
      this.sound.playError();
      this.showToast(`${mat.name} 单杆最大跨长 ${mat.maxLen.toFixed(1)}m（当前 ${len.toFixed(2)}m）`, "warn");
      return false;
    }

    // Prepare pair(s) including optional symmetry mirror across x=0
    const pairs = [{ a: ptA, b: ptB }];
    if (this.symmetry) {
      const mA = { x: -ptA.x, y: ptA.y };
      const mB = { x: -ptB.x, y: ptB.y };
      const samePair =
        (Math.hypot(mA.x - ptA.x, mA.y - ptA.y) < 0.08 && Math.hypot(mB.x - ptB.x, mB.y - ptB.y) < 0.08) ||
        (Math.hypot(mA.x - ptB.x, mA.y - ptB.y) < 0.08 && Math.hypot(mB.x - ptA.x, mB.y - ptA.y) < 0.08);
      if (!samePair) {
        pairs.push({ a: mA, b: mB });
      }
    }

    // Check budget before mutating
    const lvl = LEVELS[this.currentLevelIdx];
    let addedCost = 0;
    const validPairs = [];
    for (const p of pairs) {
      const nA = this.findNodeAtCoords(p.a.x, p.a.y, 0.08);
      const nB = this.findNodeAtCoords(p.b.x, p.b.y, 0.08);
      if (nA && nB && this.memberExists(nA.id, nB.id)) continue;
      // Reject duplicate identical pair on mirrored side if anchor doesn't align cleanly out of valley
      if (Math.abs(p.a.x) > Math.abs(lvl.leftSpanX) + 2.5 || Math.abs(p.b.x) > Math.abs(lvl.rightSpanX) + 2.5) {
        continue;
      }
      const segLen = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y);
      addedCost += this.getMemberCost(segLen, matId);
      validPairs.push(p);
    }

    if (validPairs.length === 0) return false;

    const currentCost = this.computeTotalCost();
    if (currentCost + addedCost > lvl.budget) {
      this.sound.playError();
      this.showToast(`预算不足！需要 $${addedCost}，剩余预算仅 $${Math.max(0, lvl.budget - currentCost)}`, "warn");
      return false;
    }

    this.pushUndo();
    for (const p of validPairs) {
      const idA = this.getOrCreateNodeAt(p.a.x, p.a.y);
      const idB = this.getOrCreateNodeAt(p.b.x, p.b.y);
      if (idA !== idB && !this.memberExists(idA, idB)) {
        this.members.push({ a: idA, b: idB, mat: matId });
      }
    }

    this.sound.playPlace(matId);
    this.updateTelemetryUI();
    return true;
  }

  deleteAtWorld(wx, wy) {
    // 1. Check non-anchor node first
    for (const n of this.nodes) {
      if (Math.hypot(n.x - wx, n.y - wy) < 0.34) {
        this.pushUndo();
        const idsToDelete = new Set([n.id]);
        if (this.symmetry) {
          const mirror = this.findNodeAtCoords(-n.x, n.y, 0.14);
          if (mirror && !mirror.fixed) idsToDelete.add(mirror.id);
        }
        this.members = this.members.filter((m) => !idsToDelete.has(m.a) && !idsToDelete.has(m.b));
        this.pruneOrphanNodes();
        this.pendingStart = null;
        this.sound.playDelete();
        this.updateTelemetryUI();
        this.showToast("已删除节点并 100% 退回关联杆件预算");
        return true;
      }
    }

    // 2. Check member edge
    const idx = this.findNearestMember(wx, wy, 0.36);
    if (idx >= 0) {
      this.pushUndo();
      const target = this.members[idx];
      const n1 = this.findBlueprintNodeById(target.a);
      const n2 = this.findBlueprintNodeById(target.b);
      let refund = n1 && n2 ? this.getMemberCost(Math.hypot(n2.x - n1.x, n2.y - n1.y), target.mat) : 0;
      this.members.splice(idx, 1);

      if (this.symmetry && n1 && n2) {
        const m1 = this.findNodeAtCoords(-n1.x, n1.y, 0.14);
        const m2 = this.findNodeAtCoords(-n2.x, n2.y, 0.14);
        if (m1 && m2) {
          const mIdx = this.members.findIndex((m) =>
            (m.a === m1.id && m.b === m2.id) || (m.a === m2.id && m.b === m1.id)
          );
          if (mIdx >= 0) {
            refund += this.getMemberCost(Math.hypot(m2.x - m1.x, m2.y - m1.y), this.members[mIdx].mat);
            this.members.splice(mIdx, 1);
          }
        }
      }

      this.pruneOrphanNodes();
      this.pendingStart = null;
      this.sound.playDelete();
      this.updateTelemetryUI();
      this.showToast(`已拆除杆件，100% 退回预算 +$${refund}`);
      return true;
    }
    return false;
  }

  /* -------------------- Canvas Pointer Events -------------------- */
  getCanvasCoords(e) {
    const rect = this.canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = this.screenToWorld(sx, sy);
    return { sx, sy, wx: w.x, wy: w.y };
  }

  onPointerDown(e) {
    if (this.mode !== "build") return;
    this.sound.ensureCtx();
    const { sx, sy, wx, wy } = this.getCanvasCoords(e);
    this.pointer = { x: sx, y: sy, worldX: wx, worldY: wy, inside: true };

    // Right click: quick delete + refund
    if (e.button === 2) {
      this.pendingStart = null;
      this.dragStart = null;
      this.deleteAtWorld(wx, wy);
      return;
    }
    if (e.button !== 0) return;

    if (this.activeTool === "erase") {
      this.deleteAtWorld(wx, wy);
      return;
    }

    const snap = this.snapWorldPoint(wx, wy);
    this.dragStart = {
      snapX: snap.x,
      snapY: snap.y,
      nodeId: snap.nodeId,
      screenX: sx,
      screenY: sy,
      moved: false
    };
  }

  onPointerMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const inside =
      e.clientX >= rect.left && e.clientX <= rect.right &&
      e.clientY >= rect.top && e.clientY <= rect.bottom;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const w = this.screenToWorld(sx, sy);
    this.pointer = { x: sx, y: sy, worldX: w.x, worldY: w.y, inside };

    if (this.mode !== "build") return;

    this.hoverSnap = this.snapWorldPoint(w.x, w.y);
    this.hoverMemberIdx = this.findNearestMember(w.x, w.y, 0.32);

    if (this.dragStart) {
      const distPx = Math.hypot(sx - this.dragStart.screenX, sy - this.dragStart.screenY);
      if (distPx > 10) {
        this.dragStart.moved = true;
      }
    }
  }

  onPointerUp(e) {
    if (this.mode !== "build" || !this.dragStart) return;
    if (e.button !== 0) {
      this.dragStart = null;
      return;
    }
    const { wx, wy } = this.getCanvasCoords(e);
    const endSnap = this.snapWorldPoint(wx, wy);

    if (this.dragStart.moved) {
      // Drag-to-connect workflow
      this.tryPlaceMember(
        { x: this.dragStart.snapX, y: this.dragStart.snapY },
        { x: endSnap.x, y: endSnap.y },
        this.activeTool
      );
      this.pendingStart = null;
    } else {
      // Click-then-click workflow
      const clickedPt = { x: this.dragStart.snapX, y: this.dragStart.snapY };
      if (!this.pendingStart) {
        this.pendingStart = clickedPt;
      } else if (Math.hypot(clickedPt.x - this.pendingStart.x, clickedPt.y - this.pendingStart.y) < 0.08) {
        // Clicking same point cancels pending
        this.pendingStart = null;
      } else {
        const ok = this.tryPlaceMember(this.pendingStart, clickedPt, this.activeTool);
        this.pendingStart = ok ? null : this.pendingStart;
      }
    }
    this.dragStart = null;
  }

  /* -------------------- Simulation Start / Stop -------------------- */
  toggleSimulation() {
    if (this.mode === "build") {
      this.startSimulation();
    } else {
      this.stopSimulation();
    }
  }

  startSimulation() {
    this.sound.ensureCtx();
    clearTimeout(this.toastTimer);
    this.toastPill.classList.remove("visible");
    const lvl = LEVELS[this.currentLevelIdx];
    this.pendingStart = null;
    this.dragStart = null;
    this.outcomeCard.classList.remove("open", "win", "fail");

    this.mode = "sim";
    this.simAccum = 0;
    this.sim = new PhysicsWorld(lvl, this.nodes, this.members, this.vehicleOverride, this.sound);
    this.updateModeUI();
    this.updateTelemetryUI();
    this.announce("开始通车应力测试");
  }

  stopSimulation() {
    this.mode = "build";
    this.sim = null;
    this.outcomeCard.classList.remove("open", "win", "fail");
    this.updateModeUI();
    this.updateTelemetryUI();
    this.announce("已返回蓝图模式并保留原桥设计");
  }

  updateModeUI() {
    const isSim = this.mode === "sim";
    this.simToggleBtn.textContent = isSim ? "↩ 返回蓝图编辑" : "▶ 开始通车";
    this.simToggleBtn.classList.toggle("is-simulating", isSim);
    this.bottomHint.textContent = isSim
      ? "通车力学实时求解中 · 观察 绿→黄→红 应力热力分布与 0.25x 慢动作 · 按 Space 返回蓝图保留原桥"
      : "左键拖拽网格节点铺杆 · 右键快速删除并100%退款 · 快捷键 1-4 选材 · Space 通车测试";

    // Disable edit controls visually during simulation
    document.querySelectorAll(".mat-btn, #clearBridgeBtn").forEach((el) => {
      el.setAttribute("aria-disabled", isSim ? "true" : "false");
    });
    this.updateUndoRedoButtons();
    this.updateCanvasCursor();
  }

  updateTelemetryUI() {
    const lvl = LEVELS[this.currentLevelIdx];
    const cost = this.computeTotalCost();
    const ratio = Math.min(100, (cost / lvl.budget) * 100);
    const budgetKey = `${lvl.id}_${this.members.length}_${cost}`;
    if (this._lastBudgetKey !== budgetKey) {
      this._lastBudgetKey = budgetKey;
      this.memberCountText.textContent = `${this.members.length} 杆`;
      this.budgetText.textContent = `$${cost.toLocaleString()} / $${lvl.budget.toLocaleString()}`;
      this.budgetText.classList.toggle("over-budget", cost > lvl.budget);
      this.budgetBar.style.width = `${ratio}%`;
      this.budgetBar.style.backgroundColor =
        cost > lvl.budget ? "#dc2626" : ratio > 85 ? "#d97706" : "#16a34a";
    }

    if (this.mode === "sim" && this.sim) {
      const pct = Math.round(this.sim.peakStressPct);
      const kn = (this.sim.peakForceN / 1000).toFixed(1);
      const simKey = `${pct}_${kn}`;
      if (this._lastSimTelKey !== simKey) {
        this._lastSimTelKey = simKey;
        this.peakStressText.textContent = `${pct}%`;
        this.peakForceText.textContent = `${kn} kN`;
        this.peakStressText.style.color =
          pct >= 85 ? "#dc2626" : pct >= 58 ? "#d97706" : "#16a34a";
      }
    } else if (this._lastSimTelKey !== "idle") {
      this._lastSimTelKey = "idle";
      this.peakStressText.textContent = "0%";
      this.peakForceText.textContent = "0.0 kN";
      this.peakStressText.style.color = "";
    }
  }

  showOutcomeCard() {
    const sim = this.sim;
    if (!sim) return;
    sim.outcomeShown = true;
    const lvl = LEVELS[this.currentLevelIdx];
    const cost = this.computeTotalCost();
    const peak = Math.round(sim.peakStressPct);
    const isOverride = this.vehicleOverride !== "level";

    this.outCost.textContent = `$${cost.toLocaleString()} / $${lvl.budget.toLocaleString()}`;
    this.outPeak.textContent = `${peak}% (${(sim.peakForceN / 1000).toFixed(1)} kN)`;

    this.outcomeCard.classList.remove("win", "fail");
    if (sim.status === "won") {
      let stars = 1;
      if (cost <= lvl.starThresholds[0] && peak < 90) stars = 3;
      else if (cost <= lvl.starThresholds[1]) stars = 2;

      if (!isOverride && stars > this.levelStars[lvl.id]) {
        this.levelStars[lvl.id] = stars;
        const starEl = document.querySelector(`.level-stars[data-stars="${lvl.id}"]`);
        if (starEl) starEl.textContent = "★".repeat(stars);
      }

      this.outcomeCard.classList.add("open", "win");
      this.outcomeTitle.textContent = isOverride ? "压测通车成功！" : "工程验收通关！";
      this.outcomeStars.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
      this.outcomeStars.style.color = "#f59e0b";
      this.outcomeDiag.textContent =
        `全车队安全抵达终点旗帜！峰值应力 ${peak}%，预算结余 $${Math.max(0, lvl.budget - cost).toLocaleString()}。`;
      this.outNextBtn.style.display = "";
    } else {
      this.outcomeCard.classList.add("open", "fail");
      this.outcomeTitle.textContent = "桥梁坍塌 · 测试失败";
      this.outcomeStars.textContent = "✕ 坠河";
      this.outcomeStars.style.color = "#dc2626";
      if (sim.firstFracture) {
        const f = sim.firstFracture;
        this.outcomeDiag.textContent =
          `t=${f.time.toFixed(2)}s 首发断裂：#${f.idx} ${f.matName} ${f.mode}超限 (${f.pct}% · ${f.forceKN} kN)，引发连锁失稳坠河！`;
      } else {
        this.outcomeDiag.textContent =
          "桥面缺少完整连续车道或刚性斜撑三角，车辆坠落或无法通行。请返回蓝图补齐斜撑与行车路面！";
      }
      this.outNextBtn.style.display = "none";
    }
  }

  showToast(msg, kind = "") {
    this.toastPill.textContent = msg;
    this.toastPill.className = "toast-pill visible" + (kind ? ` ${kind}` : "");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastPill.classList.remove("visible");
    }, 2600);
    this.announce(msg);
  }

  announce(msg) {
    this.srStatus.textContent = msg;
  }

  /* -------------------- Main Loop -------------------- */
  loop(ts) {
    if (!this.lastRafTs) this.lastRafTs = ts;
    const rawDt = Math.min(0.055, Math.max(0.001, (ts - this.lastRafTs) / 1000));
    this.lastRafTs = ts;
    const timeScale = this.slowMo ? 0.25 : 1.0;
    this.waterTime += rawDt * (this.mode === "sim" ? timeScale : 1.0);

    if (this.mode === "sim" && this.sim) {
      this.simAccum += rawDt * timeScale;
      let steps = 0;
      const maxSteps = 48;
      while (this.simAccum >= FIXED_SUB_DT && steps < maxSteps) {
        this.sim.stepSubstep(FIXED_SUB_DT);
        this.simAccum -= FIXED_SUB_DT;
        steps++;
      }
      this.sim.stepVisualEffects(rawDt * timeScale);
      this.updateTelemetryUI();

      if (this.sim.status !== "running" && !this.sim.outcomeShown) {
        const delay = this.sim.status === "won" ? 0.45 : 1.45;
        if (this.sim.outcomeTimer >= delay) {
          this.showOutcomeCard();
        }
      }
    }

    this.render();
    requestAnimationFrame((t) => this.loop(t));
  }

  /* ====================================================================
   * 5. HIGH-CRAFT DAYTIME BLUEPRINT & STRESS RENDERER
   * ==================================================================== */
  ensureStaticBackdrop(lvl, W, H) {
    const key = `${W}x${H}_${lvl.id}_${this.mode}_${this.gridSnap}_${this.symmetry}`;
    if (this._bgKey === key && this._bgCanvas) return this._bgCanvas;
    this._bgKey = key;
    if (!this._bgCanvas) this._bgCanvas = document.createElement("canvas");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this._bgCanvas.width = Math.max(1, Math.floor(W * dpr));
    this._bgCanvas.height = Math.max(1, Math.floor(H * dpr));
    const bctx = this._bgCanvas.getContext("2d");
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const skyGrad = bctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, "#bde0fe");
    skyGrad.addColorStop(0.58, "#e6f4ff");
    skyGrad.addColorStop(1, "#f4f9ff");
    bctx.fillStyle = skyGrad;
    bctx.fillRect(0, 0, W, H);

    const sunX = W * 0.82;
    const sunY = H * 0.14;
    const sunGrad = bctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
    sunGrad.addColorStop(0, "rgba(255, 251, 214, 0.95)");
    sunGrad.addColorStop(0.3, "rgba(254, 240, 138, 0.40)");
    sunGrad.addColorStop(1, "rgba(254, 240, 138, 0)");
    bctx.fillStyle = sunGrad;
    bctx.fillRect(0, 0, W, H);

    const waterScr = this.worldToScreen(0, lvl.waterY).y;
    bctx.fillStyle = "rgba(147, 197, 233, 0.36)";
    bctx.beginPath();
    bctx.moveTo(0, waterScr);
    for (let x = 0; x <= W; x += 60) {
      const h = Math.sin(x * 0.005 + lvl.id) * 42 + Math.cos(x * 0.011) * 22 + 88;
      bctx.lineTo(x, waterScr - h);
    }
    bctx.lineTo(W, waterScr);
    bctx.closePath();
    bctx.fill();

    this.drawBlueprintGrid(bctx, lvl, W, H);
    return this._bgCanvas;
  }

  render() {
    const ctx = this.ctx;
    const W = this.viewW;
    const H = this.viewH;
    if (!W || !H) return;

    const lvl = LEVELS[this.currentLevelIdx];

    // 1. Static Sky, Hills & Blueprint Grid (cached offscreen)
    const bg = this.ensureStaticBackdrop(lvl, W, H);
    ctx.drawImage(bg, 0, 0, W, H);

    // 2. Soft drifting clouds
    this.drawValleyBackdrop(ctx, lvl, W, H);

    // 3. River Water Back Layer
    this.drawWaterBack(ctx, lvl, W, H);

    // 4. Cliffs, Mid-River Pier, Start & Finish Markers
    this.drawTerrainAndPier(ctx, lvl, W, H);

    // 5. Bridge Members & Nodes (Build vs Sim)
    if (this.mode === "build") {
      this.drawBuildScene(ctx, lvl);
    } else if (this.sim) {
      this.drawSimScene(ctx, lvl, this.sim);
    }

    // 6. River Water Foreground Ripples & Splashes
    this.drawWaterFront(ctx, lvl, W, H);
  }

  drawValleyBackdrop(ctx, lvl, W, H) {
    // Soft drifting clouds
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    const clouds = [
      { x: W * 0.22, y: H * 0.16, r: 28 },
      { x: W * 0.56, y: H * 0.12, r: 34 },
      { x: W * 0.76, y: H * 0.21, r: 24 }
    ];
    for (const c of clouds) {
      const drift = Math.sin(this.waterTime * 0.18 + c.x * 0.01) * 14;
      ctx.beginPath();
      ctx.arc(c.x + drift, c.y, c.r, 0, Math.PI * 2);
      ctx.arc(c.x + drift + c.r * 0.8, c.y + 4, c.r * 0.78, 0, Math.PI * 2);
      ctx.arc(c.x + drift - c.r * 0.75, c.y + 6, c.r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawBlueprintGrid(ctx, lvl, W, H) {
    const topLeft = this.screenToWorld(0, 0);
    const botRight = this.screenToWorld(W, H);
    const minX = Math.floor(topLeft.x);
    const maxX = Math.ceil(botRight.x);
    const minY = Math.floor(botRight.y);
    const maxY = Math.ceil(topLeft.y);

    const isBuild = this.mode === "build";
    ctx.save();

    // 0.5m sub-grid lines in build mode
    if (isBuild && this.gridSnap && this.cam.scale > 28) {
      ctx.strokeStyle = "rgba(29, 111, 232, 0.075)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = minX; x <= maxX; x += 0.5) {
        if (Math.abs(x - Math.round(x)) < 0.01) continue;
        const sx = this.worldToScreen(x, 0).x;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, H);
      }
      for (let y = minY; y <= maxY; y += 0.5) {
        if (Math.abs(y - Math.round(y)) < 0.01) continue;
        const sy = this.worldToScreen(0, y).y;
        ctx.moveTo(0, sy);
        ctx.lineTo(W, sy);
      }
      ctx.stroke();
    }

    // 1.0m major grid lines
    ctx.strokeStyle = isBuild ? "rgba(29, 111, 232, 0.16)" : "rgba(29, 111, 232, 0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = minX; x <= maxX; x++) {
      const sx = this.worldToScreen(x, 0).x;
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, H);
    }
    for (let y = minY; y <= maxY; y++) {
      const sy = this.worldToScreen(0, y).y;
      ctx.moveTo(0, sy);
      ctx.lineTo(W, sy);
    }
    ctx.stroke();

    // Symmetry vertical centerline guide
    if (isBuild && this.symmetry) {
      const cx = this.worldToScreen(0, 0).x;
      ctx.strokeStyle = "rgba(217, 70, 239, 0.65)";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, 0);
      ctx.lineTo(cx, H);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(192, 38, 211, 0.9)";
      ctx.font = "700 11px var(--font-sans)";
      ctx.textAlign = "center";
      ctx.fillText("⇄ 对称镜像轴", cx, 68);
    }

    ctx.restore();
  }

  drawWaterBack(ctx, lvl, W, H) {
    const wy = this.worldToScreen(0, lvl.waterY).y;
    const grad = ctx.createLinearGradient(0, wy, 0, H);
    grad.addColorStop(0, "rgba(56, 189, 248, 0.68)");
    grad.addColorStop(0.35, "rgba(14, 116, 194, 0.84)");
    grad.addColorStop(1, "rgba(12, 74, 110, 0.94)");

    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) {
      const wave = Math.sin(x * 0.025 + this.waterTime * 2.3) * 3.5 + Math.cos(x * 0.045 - this.waterTime * 1.6) * 2;
      ctx.lineTo(x, wy + wave);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Translucent surface highlight wave tucked behind canyon cliffs
    ctx.save();
    ctx.strokeStyle = "rgba(224, 247, 255, 0.72)";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 18) {
      const wave = Math.sin(x * 0.032 - this.waterTime * 2.7) * 3.2;
      if (x === 0) ctx.moveTo(x, wy + 4 + wave);
      else ctx.lineTo(x, wy + 4 + wave);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawWaterFront(ctx, lvl, W, H) {
    if (!this.sim) return;
    ctx.save();
    // Dynamic impact ripples & particles
    for (const r of this.sim.ripples) {
      const sp = this.worldToScreen(r.x, lvl.waterY);
      const rx = r.radius * this.cam.scale;
      ctx.strokeStyle = `rgba(255, 255, 255, ${r.alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(sp.x, sp.y + 3, rx, rx * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of this.sim.particles) {
      const sp = this.worldToScreen(p.x, p.y);
      const alpha = Math.max(0, Math.min(1, p.life / 0.45));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(sp.x, sp.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      const sz = p.size * this.cam.scale;
      if (p.kind === "water") {
        ctx.beginPath();
        ctx.arc(0, 0, sz * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillRect(-sz, -sz * 0.35, sz * 2, sz * 0.7);
      }
      ctx.restore();
    }
    ctx.restore();
  }

  drawTerrainAndPier(ctx, lvl, W, H) {
    const drawCliff = (isLeft) => {
      const edgeX = isLeft ? lvl.leftSpanX : lvl.rightSpanX;
      const deckY = isLeft ? lvl.leftDeckY : lvl.rightDeckY;
      const edgePt = this.worldToScreen(edgeX, deckY);
      const lowPt = this.worldToScreen(edgeX + (isLeft ? 0.25 : -0.25), deckY - 2.3);
      const bedPt = this.worldToScreen(edgeX + (isLeft ? -1.2 : 1.2), lvl.waterY - 2.2);

      ctx.save();
      ctx.beginPath();
      if (isLeft) {
        ctx.moveTo(0, edgePt.y);
        ctx.lineTo(edgePt.x, edgePt.y);
        ctx.lineTo(lowPt.x, lowPt.y);
        ctx.lineTo(bedPt.x, H);
        ctx.lineTo(0, H);
      } else {
        ctx.moveTo(W, edgePt.y);
        ctx.lineTo(edgePt.x, edgePt.y);
        ctx.lineTo(lowPt.x, lowPt.y);
        ctx.lineTo(bedPt.x, H);
        ctx.lineTo(W, H);
      }
      ctx.closePath();

      const cliffGrad = ctx.createLinearGradient(0, edgePt.y, 0, H);
      cliffGrad.addColorStop(0, "#7c6750");
      cliffGrad.addColorStop(0.28, "#5c4d3c");
      cliffGrad.addColorStop(1, "#3b3229");
      ctx.fillStyle = cliffGrad;
      ctx.fill();

      // Grass & topsoil strip
      ctx.fillStyle = "#529b45";
      ctx.fillRect(isLeft ? 0 : edgePt.x, edgePt.y, isLeft ? edgePt.x : W - edgePt.x, 12);

      // Paved approach road slab
      ctx.fillStyle = "#334155";
      ctx.fillRect(isLeft ? 0 : edgePt.x, edgePt.y - 4, isLeft ? edgePt.x : W - edgePt.x, 9);
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(isLeft ? 0 : edgePt.x + 8, edgePt.y);
      ctx.lineTo(isLeft ? edgePt.x - 8 : W, edgePt.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Concrete abutment wall face
      ctx.fillStyle = "#94a3b8";
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 2;
      const wallW = 16;
      const wallH = 2.4 * this.cam.scale;
      ctx.fillRect(isLeft ? edgePt.x - wallW : edgePt.x, edgePt.y, wallW, wallH);
      ctx.strokeRect(isLeft ? edgePt.x - wallW : edgePt.x, edgePt.y, wallW, wallH);
      ctx.restore();
    };

    drawCliff(true);
    drawCliff(false);

    // Center River Pier (Level 2)
    if (lvl.pier) {
      const p1 = this.worldToScreen(lvl.pier.x1, lvl.pier.topY);
      const p2 = this.worldToScreen(lvl.pier.x2, lvl.pier.topY);
      const pw = p2.x - p1.x;
      ctx.save();
      const pierGrad = ctx.createLinearGradient(p1.x, p1.y, p2.x, p1.y);
      pierGrad.addColorStop(0, "#64748b");
      pierGrad.addColorStop(0.5, "#cbd5e1");
      pierGrad.addColorStop(1, "#475569");
      ctx.fillStyle = pierGrad;
      ctx.fillRect(p1.x + 4, p1.y + 8, pw - 8, H - p1.y);
      // Pier cap
      ctx.fillStyle = "#94a3b8";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.fillRect(p1.x, p1.y - 4, pw, 16);
      ctx.strokeRect(p1.x, p1.y - 4, pw, 16);
      ctx.restore();
    }

    // Finish Checkered Flag at right bank
    const flagPos = this.worldToScreen(lvl.finishX, lvl.rightDeckY);
    ctx.save();
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(flagPos.x, flagPos.y - 2);
    ctx.lineTo(flagPos.x, flagPos.y - 54);
    ctx.stroke();

    // Waving flag banner
    const wave = Math.sin(this.waterTime * 4.5) * 3;
    ctx.fillStyle = "#16a34a";
    ctx.beginPath();
    ctx.moveTo(flagPos.x, flagPos.y - 54);
    ctx.lineTo(flagPos.x + 34, flagPos.y - 46 + wave);
    ctx.lineTo(flagPos.x, flagPos.y - 34);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = "800 10px var(--font-sans)";
    ctx.fillText("终点", flagPos.x + 4, flagPos.y - 41 + wave * 0.4);
    ctx.restore();
  }

  drawAnchorNode(ctx, x, y, highlighted = false) {
    const sp = this.worldToScreen(x, y);
    ctx.save();
    ctx.fillStyle = highlighted ? "#fb7185" : "#dc2626";
    ctx.strokeStyle = "#7f1d1d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, highlighted ? 8.5 : 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawJointNode(ctx, x, y, highlighted = false) {
    const sp = this.worldToScreen(x, y);
    ctx.save();
    ctx.fillStyle = highlighted ? "#fef08a" : "#ffffff";
    ctx.strokeStyle = highlighted ? "#d97706" : "#1e3a5f";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, highlighted ? 6.8 : 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  drawMemberStyled(ctx, x1, y1, x2, y2, matId, opts = {}) {
    const p1 = this.worldToScreen(x1, y1);
    const p2 = this.worldToScreen(x2, y2);
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const pxLen = Math.hypot(dx, dy);
    if (pxLen < 1) return;

    ctx.save();
    ctx.lineCap = "round";

    // Cable slack sag rendering when compressed (L < L0)
    if (matId === "cable" && opts.isSlack && opts.sagPx > 0.5) {
      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5 + opts.sagPx;
      ctx.strokeStyle = opts.color || "#94a3b8";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(midX, midY, p2.x, p2.y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (opts.stressColor) {
      // Stress heatmap overlay during simulation
      const widthMap = { road: 9, steel: 7.5, wood: 5.5, cable: 3.2 };
      const lw = widthMap[matId] || 5;

      if (opts.isDangerPulse) {
        const pulseAlpha = 0.28 + Math.sin(this.waterTime * 22) * 0.16;
        ctx.strokeStyle = `rgba(239, 68, 68, ${pulseAlpha.toFixed(2)})`;
        ctx.lineWidth = lw + 9;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      if (matId === "road") {
        // Road surface outline + heatmap core
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = lw + 3;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      ctx.strokeStyle = opts.stressColor;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    } else {
      // Blueprint material appearance
      if (opts.hoveredDelete) {
        ctx.strokeStyle = "rgba(239, 68, 68, 0.95)";
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      if (matId === "road") {
        // Asphalt top + timber deck backing
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = "#ca8a04";
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (matId === "wood") {
        ctx.strokeStyle = "#78350f";
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = "#d99b52";
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      } else if (matId === "steel") {
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      } else if (matId === "cable") {
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawBuildScene(ctx, lvl) {
    // 1. Existing blueprint members
    this.members.forEach((m, idx) => {
      const n1 = this.findBlueprintNodeById(m.a);
      const n2 = this.findBlueprintNodeById(m.b);
      if (!n1 || !n2) return;
      const hoveredDelete =
        this.hoverMemberIdx === idx && this.activeTool === "erase";
      this.drawMemberStyled(ctx, n1.x, n1.y, n2.x, n2.y, m.mat, { hoveredDelete });
    });

    // 2. Ghost preview of active drag or click-pending beam
    const startPt = this.dragStart
      ? { x: this.dragStart.snapX, y: this.dragStart.snapY }
      : this.pendingStart;

    if (startPt && this.hoverSnap && this.activeTool !== "erase") {
      const endPt = { x: this.hoverSnap.x, y: this.hoverSnap.y };
      const len = Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y);
      if (len > 0.15) {
        const mat = MATERIALS[this.activeTool];
        const cost = this.getMemberCost(len, this.activeTool);
        const totalMult = this.symmetry ? 2 : 1;
        const currentCost = this.computeTotalCost();
        const validLen = len <= mat.maxLen + 1e-4;
        const validBudget = currentCost + cost * (Math.abs(startPt.x) < 0.08 && Math.abs(endPt.x) < 0.08 ? 1 : totalMult) <= lvl.budget;
        const isValid = validLen && validBudget;

        const drawGhost = (a, b) => {
          const p1 = this.worldToScreen(a.x, a.y);
          const p2 = this.worldToScreen(b.x, b.y);
          ctx.save();
          ctx.strokeStyle = isValid ? "rgba(22, 163, 74, 0.85)" : "rgba(220, 38, 38, 0.9)";
          ctx.lineWidth = 4;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          ctx.restore();
        };

        drawGhost(startPt, endPt);
        if (this.symmetry) {
          drawGhost({ x: -startPt.x, y: startPt.y }, { x: -endPt.x, y: endPt.y });
        }

        // Floating CAD length & price tooltip beside cursor
        const tipPt = this.worldToScreen(endPt.x, endPt.y);
        const label = !validLen
          ? `${len.toFixed(2)}m > 上限${mat.maxLen}m`
          : !validBudget
          ? `$${cost} · 超预算`
          : `${len.toFixed(2)}m · $${cost}`;
        ctx.save();
        ctx.font = "700 11.5px var(--font-mono)";
        const tw = ctx.measureText(label).width + 14;
        const bx = tipPt.x + 12;
        const by = tipPt.y - 28;
        ctx.fillStyle = isValid ? "rgba(15, 37, 68, 0.9)" : "rgba(185, 28, 28, 0.95)";
        ctx.beginPath();
        ctx.roundRect(bx, by, tw, 22, 6);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.fillText(label, bx + 7, by + 15);
        ctx.restore();
      }
    }

    // 3. Draw parked preview vehicle at spawn point so player can gauge deck height
    const previewSpec = VEHICLE_SPECS[
      this.vehicleOverride !== "level" ? this.vehicleOverride : lvl.fleet[0].type
    ];
    this.drawVehicleSprite(ctx, {
      spec: previewSpec,
      x: lvl.spawnX,
      y: lvl.leftDeckY + previewSpec.wheelRadius + previewSpec.suspensionRest,
      angle: 0,
      wheels: Array.from({ length: previewSpec.axleCount }, (_, i) => ({
        lx: previewSpec.axleCount === 1 ? 0 : ((i / (previewSpec.axleCount - 1)) * 2 - 1) * previewSpec.wheelbase * 0.5,
        comp: 0,
        angle: 0
      }))
    }, 0.85);

    // 4. Nodes & Red Fixed Anchors
    for (const n of this.nodes) {
      const hl = this.hoverSnap && this.hoverSnap.nodeId === n.id;
      this.drawJointNode(ctx, n.x, n.y, hl);
    }
    for (const a of lvl.anchors) {
      const hl = this.hoverSnap && this.hoverSnap.nodeId === a.id;
      this.drawAnchorNode(ctx, a.x, a.y, hl);
    }

    // 5. Hover Snap Crosshair Reticle
    if (this.pointer.inside && this.hoverSnap && this.activeTool !== "erase") {
      const sp = this.worldToScreen(this.hoverSnap.x, this.hoverSnap.y);
      ctx.save();
      ctx.strokeStyle = "#1d6fe8";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Pending start node ring
    if (this.pendingStart) {
      const sp = this.worldToScreen(this.pendingStart.x, this.pendingStart.y);
      ctx.save();
      ctx.strokeStyle = "#16a34a";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  getStressColor(m) {
    if (m.mat.tensionOnly && m.isSlack) return "#94a3b8";
    const pct = Math.min(100, Math.max(0, m.stressPct));
    const isTension = m.forceN > 500;

    if (pct >= 84) {
      // Amber -> Glowing Red
      const t = (pct - 84) / 16;
      return lerpColor("#f59e0b", "#ef4444", t);
    }
    if (pct >= 55) {
      // Safe/Blue -> Bright Yellow Warning
      const t = (pct - 55) / 29;
      const base = isTension ? "#1d4ed8" : "#16a34a";
      return lerpColor(base, "#eab308", t);
    }
    if (isTension && pct >= 22) {
      // Emerald Green -> Deep Blue Tension
      const t = (pct - 22) / 33;
      return lerpColor("#16a34a", "#1d4ed8", t);
    }
    return "#16a34a";
  }

  drawSimScene(ctx, lvl, sim) {
    // 1. Render Members (broken stubs or stress-colored active bars)
    for (const m of sim.members) {
      if (m.broken) {
        if (m.brokenStubs) {
          for (const stub of m.brokenStubs) {
            this.drawMemberStyled(ctx, stub.n1.x, stub.n1.y, stub.n2.x, stub.n2.y, m.mat.id, {
              stressColor: "#b91c1c"
            });
          }
        }
        continue;
      }

      const sagPx = m.isSlack
        ? Math.min(36, Math.sqrt(Math.max(0, m.restLen - m.currentLen)) * this.cam.scale * 0.95)
        : 0;
      const stressColor = this.getStressColor(m);
      this.drawMemberStyled(ctx, m.n1.x, m.n1.y, m.n2.x, m.n2.y, m.mat.id, {
        stressColor,
        isSlack: m.isSlack,
        sagPx,
        isDangerPulse: m.stressPct >= 86
      });
    }

    // 2. Render Dynamic Vehicles
    for (const v of sim.vehicles) {
      this.drawVehicleSprite(ctx, v, 1.0);
    }

    // 3. Render Nodes & Anchors
    for (const n of sim.nodes) {
      if (n.fixed) {
        this.drawAnchorNode(ctx, n.x, n.y, false);
      } else if (!n.isDebris) {
        this.drawJointNode(ctx, n.x, n.y, false);
      }
    }

    // 4. Stress Percentage & kN Debug Callouts
    if (this.showStressLabels) {
      ctx.save();
      ctx.font = "700 10.5px var(--font-mono)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const m of sim.members) {
        if (m.broken) continue;
        const pct = Math.round(m.stressPct);
        if (pct < 4 && !m.isSlack) continue;
        const mx = (m.n1.x + m.n2.x) * 0.5;
        const my = (m.n1.y + m.n2.y) * 0.5;
        const sp = this.worldToScreen(mx, my);
        const kn = (Math.abs(m.forceN) / 1000).toFixed(0);
        const tag = m.isSlack
          ? "松弛"
          : `${pct}%${pct >= 25 ? `·${kn}kN` : ""}`;
        const w = ctx.measureText(tag).width + 8;
        ctx.fillStyle =
          pct >= 85
            ? "rgba(220, 38, 38, 0.92)"
            : pct >= 55
            ? "rgba(180, 83, 9, 0.88)"
            : m.isSlack
            ? "rgba(100, 116, 139, 0.82)"
            : "rgba(15, 37, 68, 0.78)";
        ctx.beginPath();
        ctx.roundRect(sp.x - w / 2, sp.y - 8, w, 16, 4);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.fillText(tag, sp.x, sp.y + 0.5);
      }
      ctx.restore();
    }
  }

  drawVehicleSprite(ctx, v, alpha = 1.0) {
    const sp = this.worldToScreen(v.x, v.y);
    const sc = this.cam.scale;
    const spec = v.spec;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(sp.x, sp.y);
    ctx.rotate(-v.angle); // canvas Y is downward so positive physics angle rotates CCW (-angle)

    const bw = (spec.wheelbase + spec.wheelRadius * 2.5) * sc;
    const bh = spec.bodyHeight * sc;

    // Suspension struts + wheels
    for (const w of v.wheels) {
      const wx = w.lx * sc;
      const wy = (spec.suspensionRest - (w.comp || 0)) * sc;
      const wr = spec.wheelRadius * sc;

      // Spring strut
      ctx.strokeStyle = "#475569";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx, 0);
      ctx.lineTo(wx, wy);
      ctx.stroke();

      // Tire
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.arc(wx, wy, wr, 0, Math.PI * 2);
      ctx.fill();

      // Rim + rotating spoke
      ctx.fillStyle = "#cbd5e1";
      ctx.beginPath();
      ctx.arc(wx, wy, wr * 0.52, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + Math.cos(w.angle) * wr * 0.5, wy - Math.sin(w.angle) * wr * 0.5);
      ctx.stroke();
    }

    // Vehicle body silhouette by archetype
    if (spec.id === "tank") {
      // Armored tread skirt & hull
      ctx.fillStyle = "#365314";
      ctx.strokeStyle = "#1a2e05";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-bw * 0.5, -bh * 0.45, bw, bh * 0.55, 6);
      ctx.fill();
      ctx.stroke();
      // Turret & Cannon barrel
      ctx.fillStyle = "#4d7c0f";
      ctx.beginPath();
      ctx.roundRect(-bw * 0.25, -bh * 0.88, bw * 0.48, bh * 0.44, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#365314";
      ctx.fillRect(bw * 0.18, -bh * 0.72, bw * 0.46, bh * 0.13);
    } else if (spec.id === "truck") {
      // Cargo box + Cab
      ctx.fillStyle = "#f8fafc";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-bw * 0.5, -bh * 0.92, bw * 0.64, bh * 0.92, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = spec.color;
      ctx.beginPath();
      ctx.roundRect(bw * 0.15, -bh * 0.72, bw * 0.35, bh * 0.72, [4, 10, 4, 4]);
      ctx.fill();
      ctx.stroke();

      // Windshield
      ctx.fillStyle = "#bae6fd";
      ctx.fillRect(bw * 0.28, -bh * 0.62, bw * 0.18, bh * 0.30);
    } else {
      // Sedan / SUV body
      ctx.fillStyle = spec.color;
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-bw * 0.5, -bh * 0.52, bw, bh * 0.54, 6);
      ctx.fill();
      ctx.stroke();

      // Cabin roof
      ctx.beginPath();
      ctx.roundRect(-bw * 0.30, -bh * 0.95, bw * (spec.id === "van" ? 0.68 : 0.55), bh * 0.46, 6);
      ctx.fill();
      ctx.stroke();

      // Windows
      ctx.fillStyle = "#e0f2fe";
      ctx.fillRect(-bw * 0.22, -bh * 0.87, bw * (spec.id === "van" ? 0.52 : 0.40), bh * 0.32);

      // Headlight beam
      ctx.fillStyle = "#fde047";
      ctx.fillRect(bw * 0.44, -bh * 0.36, 4, 5);
    }

    // Mass badge above vehicle
    ctx.fillStyle = "rgba(15, 37, 68, 0.78)";
    ctx.font = "700 10px var(--font-mono)";
    ctx.textAlign = "center";
    ctx.fillText(`${(spec.mass / 1000).toFixed(1)}t`, 0, -bh - 6);

    ctx.restore();
  }
}
