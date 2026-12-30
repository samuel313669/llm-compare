import { clamp, lerp, richterEnergyJoules, VP_KM_S, VS_KM_S } from './math.js';

export function createBoundaryState(mode) {
  return {
    mode,
    stress: 0.12,
    strain: 0.08,
    slabDepth: 0,
    orogenyHeight: 0,
    ridgeHalfWidth: 40,
    geomagAge: 0,
    polarity: 1,
    polarityTimer: 0,
    stripes: [],
    magma: 0,
    erupting: 0,
    benioff: [],
    volcanoes: [],
    waves: [],
    lastQuake: null,
    cumulativeEnergyJ: 0,
    spreadRateCmY: 5.2,
  };
}

const REVERSAL_MEAN_MA = 0.45;
const GEOMAG_RATE = 0.055;

export function stepBoundarySim(state, dt, friction, geomagOn, mantlePower, driftRate) {
  const mode = state.mode;
  const loading = 0.35 * mantlePower * driftRate;
  state.ridgeHalfWidth += (mode === 'divergent' ? 0.8 : -0.4) * dt;
  state.ridgeHalfWidth = clamp(state.ridgeHalfWidth, 18, 120);
  state.spreadRateCmY = lerp(2.5, 7.8, mantlePower) * driftRate;

  if (mode === 'transform') {
    state.stress = clamp(state.stress + loading * dt * (1.05 - friction), 0, 1.5);
    state.strain = clamp(state.strain + state.stress * 0.08 * dt, 0, 1.2);
  } else if (mode.startsWith('convergent')) {
    state.stress = clamp(state.stress + loading * dt * 0.6, 0, 1.2);
    state.slabDepth = clamp(state.slabDepth + 12 * dt, 0, 680);
    if (mode === 'convergent-continent') {
      state.orogenyHeight = clamp(state.orogenyHeight + 180 * dt * state.stress, 0, 8849);
    } else {
      state.magma = clamp(state.magma + state.stress * 0.25 * dt, 0, 1);
    }
    updateBenioff(state, dt);
  } else if (mode === 'divergent') {
    state.magma = clamp(state.magma + mantlePower * 0.18 * dt, 0, 1);
    if (geomagOn) {
      state.geomagAge += dt * GEOMAG_RATE * driftRate;
      state.polarityTimer += dt * GEOMAG_RATE * driftRate;
      if (state.polarityTimer > REVERSAL_MEAN_MA) {
        state.polarityTimer = 0;
        state.polarity *= -1;
        state.stripes.unshift({ w: 6, pol: state.polarity });
        if (state.stripes.length > 80) state.stripes.pop();
      }
      while (state.geomagAge > 0.025) {
        state.geomagAge -= 0.025;
        state.stripes.unshift({ w: 4 + Math.random() * 8, pol: state.polarity });
        if (state.stripes.length > 80) state.stripes.pop();
      }
    }
  }

  if (state.erupting > 0) state.erupting = Math.max(0, state.erupting - dt);
  for (const v of state.volcanoes) v.life -= dt;

  for (let i = state.waves.length - 1; i >= 0; i--) {
    const wv = state.waves[i];
  wv.rp += VP_KM_S * dt * 0.55;
    wv.rs += VS_KM_S * dt * 0.55;
    wv.life -= dt;
    if (wv.life <= 0) state.waves.splice(i, 1);
  }
}

function updateBenioff(state, dt) {
  if (Math.random() < dt * 0.8) {
    const depth = 20 + Math.random() * state.slabDepth;
    state.benioff.push({ depth, mag: 4 + Math.random() * 3.5, life: 8 });
    if (state.benioff.length > 40) state.benioff.shift();
  }
}

export function triggerRupture(state, epicenter) {
  if (state.stress < 0.2 && state.mode !== 'divergent') state.stress = 0.85;
  const ml = clamp(4.2 + state.stress * 2.4 + Math.random() * 0.6, 4, 8.2);
  const depthKm = state.mode.startsWith('convergent') ? 12 + state.slabDepth * 0.08 : 8 + Math.random() * 12;
  const E = richterEnergyJoules(ml);
  state.cumulativeEnergyJ += E;
  state.stress = 0.05;
  state.strain *= 0.2;
  const wave = {
    lon: epicenter.lon,
    lat: epicenter.lat,
    rp: 0,
    rs: 0,
    life: 24,
    ml,
    depthKm,
    E,
    t0: performance.now() / 1000,
  };
  state.waves.push(wave);
  state.lastQuake = wave;
  return wave;
}

export function triggerEruption(state) {
  state.erupting = 6;
  state.magma = Math.max(0, state.magma - 0.35);
  state.volcanoes.push({ x: 0.55 + Math.random() * 0.15, h: 0, life: 10 });
}

export function injectHotspot(state, hotspot) {
  hotspot.active = true;
  hotspot.intensity = 1;
  hotspot.decay = 0;
}