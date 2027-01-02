import {
  clamp,
  fract,
  lerp,
  smoothstep,
  quantizeBitLevel,
  TAU,
} from "./util.js";
import { CHAPTERS } from "./timeline.js";

export class Spring {
  constructor(value = 0, stiffness = 54, damping = 12) {
    this.x = value;
    this.v = 0;
    this.target = value;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  setTarget(target) {
    this.target = target;
  }

  snap(value) {
    this.x = value;
    this.v = 0;
    this.target = value;
  }

  step(dt) {
    const step = Math.min(dt, 0.05);
    if (step <= 0) return this.x;
    // Two substeps keep stiff springs stable at low frame rates.
    const h = step / 2;
    for (let i = 0; i < 2; i++) {
      const a = (this.target - this.x) * this.stiffness - this.v * this.damping;
      this.v += a * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

export function createAppState() {
  return {
    progress: 0,
    activeChapter: 0,
    time: 0,
    exportMode: false,
    pointer: {
      sx: 0.62,
      sy: 0.44,
      nx: 0.24,
      ny: 0.12,
      targetSx: 0.62,
      targetSy: 0.44,
      active: false,
      velocity: 0,
    },
    package: {
      explode: new Spring(0, 46, 12),
      explodeManual: null,
      dragYaw: 0,
      dragPitch: 0,
    },
    city: {
      pulseStart: -100,
      pulseX: 0.52,
      pulseY: 0.5,
      pulseCount: 0,
    },
    compute: {
      pulseStart: -100,
      pulseX: 0.5,
      pulseY: 0.5,
      pulseCount: 0,
    },
    flow: {
      supply: new Spring(0.62, 18, 8.5),
      supplyManual: null,
    },
    precision: {
      bits: new Spring(8, 26, 10),
      bitsManual: null,
      block: new Spring(0, 24, 9),
      blockManual: null,
    },
    loom: {
      weft: new Spring(0.12, 24, 9.5),
      weftManual: null,
      inferDone: false,
      burstStart: -100,
      weaveCount: 0,
    },
    infra: {
      power: new Spring(1, 16, 7),
      powerManual: null,
      dragYaw: 0,
      dragPitch: 0,
    },
    customLine: false,
    visited: new Set([0]),
    values: {
      explode: 0,
      yaw: 0,
      pitch: 0,
      supply: 0.62,
      bits: 8,
      block: 0,
      bitLevel: 8,
      weft: 0.1,
      infer: 0,
      inferBurstActive: false,
      inferBurst: 0,
      inferDone: false,
      power: 1,
      cityPulseAge: 99,
      computePulseAge: 99,
      cityPulseX: 0.5,
      cityPulseY: 0.5,
      computePulseX: 0.5,
      computePulseY: 0.5,
      burstProgress: 0,
      finale: false,
    },
  };
}

export function resetAppState(state) {
  const fresh = createAppState();
  for (const key of Object.keys(fresh)) {
    state[key] = fresh[key];
  }
  return state;
}

function baseExplode(local) {
  return smoothstep(0.34, 0.82, local) * 0.38;
}

function baseSupply(local) {
  // Always leaves a visible lit / waiting boundary on the dies.
  return 0.58 + 0.12 * Math.sin(local * Math.PI);
}

function baseBits(local) {
  const k = smoothstep(0.0, 0.46, local);
  const levels = [8, 4, 2, 1];
  const scaled = k * (levels.length - 1);
  const i = Math.min(levels.length - 2, Math.floor(scaled));
  return lerp(levels[i], levels[i + 1], smoothstep(0, 1, scaled - i));
}

function baseBlock(local) {
  return smoothstep(0.52, 0.8, local);
}

function baseInfer(local) {
  return smoothstep(0.44, 0.86, local);
}

function exportPointer(progress, time) {
  const sx = clamp(0.5 + 0.26 * Math.sin(progress * TAU * 3.1 + 0.6), 0.2, 0.8);
  const sy = clamp(0.46 + 0.14 * Math.sin(progress * TAU * 2.2 + 1.15), 0.26, 0.7);
  return { sx, sy };
}

/**
 * Advance interactive springs and derive per-frame numeric values.
 * In export mode the same outputs are pure functions of progress and time.
 */
export function updateState(state, ctx) {
  const { chapter, progress, time, dt, exporting } = ctx;
  const local = chapter.local;
  state.progress = progress;
  state.time = time;
  state.activeChapter = chapter.index;

  const p = state.pointer;
  if (exporting) {
    const ep = exportPointer(progress, time);
    p.targetSx = ep.sx;
    p.targetSy = ep.sy;
    p.sx = ep.sx;
    p.sy = ep.sy;
    p.nx = ep.sx * 2 - 1;
    p.ny = ep.sy * 2 - 1;
    p.active = true;
  } else if (!p.active) {
    p.sx = p.targetSx;
    p.sy = p.targetSy;
    p.nx = p.sx * 2 - 1;
    p.ny = p.sy * 2 - 1;
  }

  const id = chapter.chapter.id;

  // --- spring targets (interactive path) ---
  if (id === "seam") {
    state.package.explode.setTarget(
      state.package.explodeManual !== null ? state.package.explodeManual : baseExplode(local)
    );
  }
  if (id === "flow") {
    state.flow.supply.setTarget(
      state.flow.supplyManual !== null ? state.flow.supplyManual : baseSupply(local)
    );
  }
  if (id === "precision") {
    state.precision.bits.setTarget(
      state.precision.bitsManual !== null ? state.precision.bitsManual : baseBits(local)
    );
    state.precision.block.setTarget(
      state.precision.blockManual !== null ? state.precision.blockManual : baseBlock(local)
    );
  }
  if (id === "loom") {
    state.loom.weft.setTarget(
      state.loom.weftManual !== null ? state.loom.weftManual : fract(local * 2.15 + 0.08)
    );
  }
  if (id === "scale") {
    state.infra.power.setTarget(
      state.infra.powerManual !== null
        ? state.infra.powerManual
        : 0.42 + 0.58 * smoothstep(0.0, 0.14, local)
    );
  }

  if (exporting) {
    // Deterministic reset of interactive values; manual choices only exist interactively.
    state.package.explodeManual = null;
    state.flow.supplyManual = null;
    state.precision.bitsManual = null;
    state.precision.blockManual = null;
    state.loom.weftManual = null;
    state.infra.powerManual = null;
    state.package.explode.snap(id === "seam" ? baseExplode(local) : state.package.explode.x);
    state.flow.supply.snap(baseSupply(local));
    state.precision.bits.snap(baseBits(local));
    state.precision.block.snap(baseBlock(local));
    state.loom.weft.snap(fract(local * 2.15 + 0.08 + time * 0.035));
    state.infra.power.snap(id === "scale" ? 1 : state.infra.power.x);
  } else {
    const frameDt = Math.min(dt, 0.05);
    if (p.active) {
      const prevX = p.sx;
      p.sx = lerp(p.sx, p.targetSx, 1 - Math.exp(-frameDt * 9));
      p.sy = lerp(p.sy, p.targetSy, 1 - Math.exp(-frameDt * 9));
      p.nx = p.sx * 2 - 1;
      p.ny = p.sy * 2 - 1;
      p.velocity = lerp(p.velocity, (p.sx - prevX) / Math.max(frameDt, 0.001), 0.2);
    }
    state.package.explode.step(frameDt);
    state.flow.supply.step(frameDt);
    state.precision.bits.step(frameDt);
    state.precision.block.step(frameDt);
    state.loom.weft.step(frameDt);
    state.infra.power.step(frameDt);
  }

  // --- resolved numeric values for scenes and DOM ---
  const v = state.values;
  const isSeam = id === "seam";
  const isFinale = id === "return";

  if (exporting) {
    v.explode = isSeam ? baseExplode(local) : 0;
    v.yaw = isSeam ? -0.42 + local * 0.62 : 0;
    v.pitch = 0;
    v.supply = baseSupply(local);
    v.bits = baseBits(local);
    v.block = baseBlock(local);
    v.weft = fract(local * 2.15 + 0.08 + time * 0.035);
    v.infer = baseInfer(local);
    v.inferDone = false;
    v.inferBurstActive = false;
    v.inferBurst = 0;
    v.burstProgress = 0;
    v.power = 1;
    v.cityPulseAge = (time * 0.58 + 0.4) % 3.6;
    v.computePulseAge = (time * 0.72 + 0.9) % 3.2;
    v.cityPulseX = 0.5 + 0.12 * Math.sin(time * 0.3);
    v.cityPulseY = 0.5 + 0.08 * Math.cos(time * 0.22);
    v.computePulseX = 0.5 + 0.15 * Math.sin(time * 0.4 + 0.5);
    v.computePulseY = 0.5 + 0.1 * Math.cos(time * 0.31);
  } else {
    v.explode = isFinale ? 0 : state.package.explode.x;
    const scrollYaw =
      isSeam ? -0.42 + local * 0.62 : isFinale ? 0.08 : -0.2;
    v.yaw = scrollYaw + state.package.dragYaw;
    v.pitch = isFinale ? 0 : state.package.dragPitch;
    v.supply = state.flow.supply.x;
    v.bits = state.precision.bits.x;
    v.block = state.precision.block.x;
    v.weft = state.loom.weft.x;
    const scrollInfer = baseInfer(local);
    const burstAge = time - state.loom.burstStart;
    const burstActive = state.loom.burstStart >= 0 && burstAge >= 0 && burstAge < 2.8;
    const burstProgress = burstActive ? clamp(burstAge / 2.2) : 0;
    v.inferBurstActive = burstActive;
    v.inferBurst = burstActive ? smoothstep(0, 0.86, burstProgress) : 0;
    v.burstProgress = burstProgress;
    v.inferDone = state.loom.inferDone;
    v.infer = Math.max(scrollInfer, burstActive ? v.inferBurst : 0, state.loom.inferDone ? 0.94 : 0);
    v.power = state.infra.power.x;
    v.cityPulseAge = time - state.city.pulseStart;
    v.cityPulseX = state.city.pulseX;
    v.cityPulseY = state.city.pulseY;
    v.computePulseAge = time - state.compute.pulseStart;
    v.computePulseX = state.compute.pulseX;
    v.computePulseY = state.compute.pulseY;
    if (v.cityPulseAge > 6) v.cityPulseAge = 99;
    if (v.computePulseAge > 6) v.computePulseAge = 99;
  }
  v.bitLevel = quantizeBitLevel(v.bits);
  v.finale = isFinale;
  v.city = CHAPTERS[1].id;
  return v;
}

/** Apply a user action against the live interactive state. */
export function applyAction(state, action, time) {
  const v = state.values;
  switch (action) {
    case "explode": {
      const nowOpen = state.package.explode.target > 0.55 || state.package.explodeManual === 1;
      const next = nowOpen ? 0 : 1;
      state.package.explodeManual = next;
      state.package.explode.setTarget(next);
      return true;
    }
    case "cityPulse": {
      state.city.pulseStart = time;
      state.city.pulseX = state.pointer.sx;
      state.city.pulseY = state.pointer.sy;
      state.city.pulseCount += 1;
      return true;
    }
    case "computeDispatch": {
      state.compute.pulseStart = time;
      state.compute.pulseX = state.pointer.sx;
      state.compute.pulseY = state.pointer.sy;
      state.compute.pulseCount += 1;
      return true;
    }
    case "feed": {
      const isOn = state.flow.supply.target > 0.5;
      const next = isOn ? 0 : 1;
      state.flow.supplyManual = next;
      state.flow.supply.setTarget(next);
      return true;
    }
    case "bits": {
      const current = quantizeBitLevel(state.precision.bits.target);
      const sequence = [8, 4, 2, 1];
      let next;
      if (current > 6) next = 4;
      else if (current > 3) next = 2;
      else if (current > 1.5) next = 1;
      else next = 8;
      state.precision.bitsManual = next;
      state.precision.bits.setTarget(next);
      return true;
    }
    case "block": {
      const isOn = state.precision.block.target > 0.5;
      const next = isOn ? 0 : 1;
      state.precision.blockManual = next;
      state.precision.block.setTarget(next);
      return true;
    }
    case "weave": {
      state.loom.burstStart = time;
      state.loom.inferDone = true;
      state.loom.weaveCount += 1;
      state.customLine = true;
      return true;
    }
    case "power": {
      const isOn = state.infra.power.target > 0.55;
      const next = isOn ? 0 : 1;
      state.infra.powerManual = next;
      state.infra.power.setTarget(next);
      return true;
    }
    default:
      return false;
  }
}

export function actionForChapter(index) {
  return ["explode", "cityPulse", "computeDispatch", "feed", "block", "weave", "power", null][index] || null;
}

export function getDebugSnapshot(state) {
  const v = state.values;
  return {
    progress: state.progress,
    activeChapter: state.activeChapter,
    exportMode: state.exportMode,
    values: {
      explode: +v.explode.toFixed(4),
      yaw: +v.yaw.toFixed(4),
      supply: +v.supply.toFixed(4),
      bits: +v.bits.toFixed(3),
      bitLevel: v.bitLevel,
      block: +v.block.toFixed(4),
      weft: +v.weft.toFixed(4),
      infer: +v.infer.toFixed(4),
      inferDone: v.inferDone,
      weaveCount: state.loom.weaveCount,
      power: +v.power.toFixed(4),
      cityPulseCount: state.city.pulseCount,
      computePulseCount: state.compute.pulseCount,
      finale: v.finale,
      customLine: state.customLine,
    },
    targets: {
      explode: state.package.explode.target,
      supply: state.flow.supply.target,
      bits: state.precision.bits.target,
      block: state.precision.block.target,
      weft: state.loom.weft.target,
      power: state.infra.power.target,
    },
    manual: {
      explode: state.package.explodeManual,
      supply: state.flow.supplyManual,
      bits: state.precision.bitsManual,
      block: state.precision.blockManual,
      weft: state.loom.weftManual,
      power: state.infra.powerManual,
    },
  };
}