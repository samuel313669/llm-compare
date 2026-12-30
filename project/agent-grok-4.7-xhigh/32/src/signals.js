import { PHASES, SIGNAL } from "./constants.js";
import { movementAllowed } from "./geometry.js";

function emptyDemand() {
  return {
    N: { queue: 0, wait: 0, approaching: 0, leftQueue: 0, throughQueue: 0 },
    E: { queue: 0, wait: 0, approaching: 0, leftQueue: 0, throughQueue: 0 },
    S: { queue: 0, wait: 0, approaching: 0, leftQueue: 0, throughQueue: 0 },
    W: { queue: 0, wait: 0, approaching: 0, leftQueue: 0, throughQueue: 0 },
  };
}

export function createSignalController(mode = "fixed") {
  return {
    mode,
    phaseIndex: 0,
    stage: "green",
    elapsed: 0,
    greenBudget: SIGNAL.fixedThrough,
    holdManual: false,
    pendingPhase: null,
    cycle: 0,
  };
}

export function currentPhase(ctrl) {
  return PHASES[ctrl.phaseIndex];
}

function phaseDemand(phase, demand) {
  let score = 0;
  for (const approach of phase.approaches) {
    const d = demand[approach];
    if (phase.kind === "through") score += d.throughQueue * 2.1 + d.approaching * 0.7 + d.wait * 0.12;
    else score += d.leftQueue * 2.4 + d.wait * 0.14;
  }
  return score;
}

function phaseHasTraffic(phase, demand) {
  return phaseDemand(phase, demand) > 0.15;
}

function greenRange(phase) {
  if (phase.kind === "through") return { min: SIGNAL.minThrough, max: SIGNAL.maxThrough, fixed: SIGNAL.fixedThrough };
  return { min: SIGNAL.minLeft, max: SIGNAL.maxLeft, fixed: SIGNAL.fixedLeft };
}

function computeGreenBudget(ctrl, demand) {
  const phase = currentPhase(ctrl);
  const range = greenRange(phase);
  if (ctrl.mode === "fixed") return range.fixed;
  const score = phaseDemand(phase, demand);
  const extra = Math.min(range.max - range.min, score * 1.15);
  return Math.max(range.min, Math.min(range.max, range.min + extra));
}

function nextIndex(index) {
  return (index + 1) % PHASES.length;
}

function chooseNextPhase(ctrl, demand) {
  if (ctrl.pendingPhase != null) {
    const idx = ctrl.pendingPhase;
    ctrl.pendingPhase = null;
    ctrl.holdManual = true;
    return idx;
  }
  ctrl.holdManual = false;
  if (ctrl.mode !== "adaptive") return nextIndex(ctrl.phaseIndex);
  for (let step = 1; step <= PHASES.length; step += 1) {
    const idx = (ctrl.phaseIndex + step) % PHASES.length;
    if (phaseHasTraffic(PHASES[idx], demand)) return idx;
  }
  return nextIndex(ctrl.phaseIndex);
}

function beginGreen(ctrl, demand, index) {
  ctrl.phaseIndex = index;
  ctrl.stage = "green";
  ctrl.elapsed = 0;
  ctrl.greenBudget = computeGreenBudget(ctrl, demand);
  if (index === 0) ctrl.cycle += 1;
}

export function requestApproach(ctrl, approach, demand = emptyDemand()) {
  const leftScore = demand[approach].leftQueue * 2 + demand[approach].wait * 0.1;
  const throughScore = demand[approach].throughQueue * 2 + demand[approach].approaching;
  const wantLeft = leftScore > throughScore + 0.4;
  const axis = approach === "E" || approach === "W" ? "EW" : "NS";
  const target = PHASES.findIndex((phase) => phase.axis === axis && phase.kind === (wantLeft ? "left" : "through"));
  if (target < 0) return;
  if (ctrl.phaseIndex === target && ctrl.stage === "green") {
    ctrl.greenBudget = Math.max(ctrl.greenBudget, ctrl.elapsed + 6);
    ctrl.holdManual = true;
    return;
  }
  ctrl.pendingPhase = target;
  if (ctrl.stage === "green") {
    ctrl.stage = "yellow";
    ctrl.elapsed = 0;
  }
}

export function setSignalMode(ctrl, mode, demand = emptyDemand()) {
  ctrl.mode = mode === "adaptive" ? "adaptive" : "fixed";
  if (ctrl.stage === "green") ctrl.greenBudget = computeGreenBudget(ctrl, demand);
}

export function updateSignals(ctrl, dt, demand = emptyDemand()) {
  ctrl.elapsed += dt;
  const phase = currentPhase(ctrl);

  if (ctrl.stage === "green") {
    if (ctrl.mode === "adaptive" && !ctrl.holdManual) {
      ctrl.greenBudget = Math.max(ctrl.greenBudget, computeGreenBudget(ctrl, demand));
      const range = greenRange(phase);
      const idle = !phaseHasTraffic(phase, demand);
      if (idle && ctrl.elapsed >= Math.min(range.min, 1.8)) {
        ctrl.stage = "yellow";
        ctrl.elapsed = 0;
        return;
      }
    }
    if (ctrl.elapsed >= ctrl.greenBudget) {
      ctrl.stage = "yellow";
      ctrl.elapsed = 0;
    }
    return;
  }

  if (ctrl.stage === "yellow") {
    if (ctrl.elapsed >= SIGNAL.yellow) {
      ctrl.stage = "allred";
      ctrl.elapsed = 0;
    }
    return;
  }

  if (ctrl.elapsed >= SIGNAL.allRed) {
    beginGreen(ctrl, demand, chooseNextPhase(ctrl, demand));
  }
}

export function signalFor(ctrl, approach, movement) {
  const phase = currentPhase(ctrl);
  const allowed = movementAllowed(phase, approach, movement);
  if (ctrl.stage === "green" && allowed) return "green";
  if (ctrl.stage === "yellow" && allowed) return "yellow";
  return "red";
}

export function remainingSeconds(ctrl) {
  if (ctrl.stage === "green") return Math.max(0, ctrl.greenBudget - ctrl.elapsed);
  if (ctrl.stage === "yellow") return Math.max(0, SIGNAL.yellow - ctrl.elapsed);
  return Math.max(0, SIGNAL.allRed - ctrl.elapsed);
}

export function approachLightState(ctrl, approach) {
  const through = signalFor(ctrl, approach, "through");
  const left = signalFor(ctrl, approach, "left");
  const remain = remainingSeconds(ctrl);
  let color = "red";
  if (through === "green" || left === "green") color = "green";
  else if (through === "yellow" || left === "yellow") color = "yellow";
  return {
    color,
    through,
    left,
    remain: color === "red" ? estimateRedWait(ctrl, approach, "through") : remain,
    phase: currentPhase(ctrl).id,
    stage: ctrl.stage,
  };
}

export function estimateRedWait(ctrl, approach, movement) {
  if (signalFor(ctrl, approach, movement) !== "red") return remainingSeconds(ctrl);
  let time = remainingSeconds(ctrl);
  let stage = ctrl.stage;
  let index = ctrl.phaseIndex;
  for (let i = 0; i < 16; i += 1) {
    if (stage === "green") {
      time += SIGNAL.yellow + SIGNAL.allRed;
      stage = "yellow";
      continue;
    }
    if (stage === "yellow") {
      stage = "allred";
      continue;
    }
    index = nextIndex(index);
    const phase = PHASES[index];
    if (movementAllowed(phase, approach, movement)) {
      return time;
    }
    const green = phase.kind === "through" ? SIGNAL.fixedThrough : SIGNAL.fixedLeft;
    time += green + SIGNAL.yellow + SIGNAL.allRed;
    stage = "green";
  }
  return time;
}
