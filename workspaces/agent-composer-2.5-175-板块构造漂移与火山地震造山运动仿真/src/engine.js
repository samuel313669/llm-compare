import { landmassAtAge, landSeaRatio } from './plates.js';
import { nearestBoundary } from './boundaries.js';
import {
  createBoundaryState,
  stepBoundarySim,
  triggerRupture,
  triggerEruption,
  injectHotspot,
} from './boundary-sim.js';
import { createMantleField, stepMantle } from './mantle.js';
import { createSeismograph, pushSeismo } from './seismo.js';
import { focusById, geologicEvent } from './presets.js';
import { clamp } from './math.js';

export function createEngine() {
  const focus = focusById('mid-atlantic');
  return {
    ageMa: 100,
    playing: true,
    speed: 1,
    driftRate: 1,
    mantlePower: 1,
    friction: 0.62,
    geomagOn: true,
    audioOn: false,
    simTime: 0,
    boundary: createBoundaryState('divergent'),
    focus: { id: focus.id, lon: focus.lon, lat: focus.lat, label: focus.label, type: focus.type },
    layers: {
      vectors: true,
      geomag: true,
      heatflow: true,
      isotherms: true,
      quakes: true,
    },
    hotspot: { active: false, x: 0, intensity: 0, decay: 0 },
    mantleField: null,
    seismo: createSeismograph(),
    lands: landmassAtAge(100),
    ruptureQueued: false,
  };
}

export function setAge(engine, ageMa) {
  engine.ageMa = clamp(ageMa, 0, 250);
  engine.lands = landmassAtAge(engine.ageMa);
}

export function setBoundaryMode(engine, mode) {
  engine.boundary.mode = mode;
  if (mode === 'convergent-continent') engine.boundary.orogenyHeight = Math.max(engine.boundary.orogenyHeight, 1200);
  if (mode === 'divergent' && engine.boundary.stripes.length === 0) {
    for (let i = 0; i < 4; i++) engine.boundary.stripes.push({ w: 5 + i * 2, pol: i % 2 === 0 ? 1 : -1 });
  }
}

export function stepEngine(engine, dt) {
  const drift = engine.driftRate;
  if (engine.playing && engine.ageMa > 0) {
    const maPerSec = 0.35 * engine.speed * drift;
    setAge(engine, engine.ageMa - maPerSec * dt);
  }

  engine.simTime += dt;
  stepBoundarySim(engine.boundary, dt, engine.friction, engine.geomagOn, engine.mantlePower, engine.driftRate);

  if (engine.boundary.mode === 'transform' && engine.boundary.stress > engine.friction) {
    const q = triggerRupture(engine.boundary, engine.focus);
    engine.ruptureQueued = false;
    if (engine.audioOn && typeof window !== 'undefined') playRumble(engine);
    return q;
  }

  if (engine.ruptureQueued) {
    engine.ruptureQueued = false;
    const q = triggerRupture(engine.boundary, engine.focus);
    if (engine.audioOn && typeof window !== 'undefined') playRumble(engine);
    return q;
  }

  if (engine.hotspot.active) {
    engine.hotspot.intensity = Math.max(0.2, engine.hotspot.intensity - dt * 0.02);
    engine.hotspot.x = engine.mantleField ? engine.mantleField.w * 0.62 : 0;
  }

  if (engine.mantleField) {
    stepMantle(engine.mantleField, dt, engine.mantlePower, engine.boundary.mode, engine.simTime);
  }

  const stationLon = engine.focus.lon + (engine.seismo.stationFrac - 0.5) * 24;
  const stationLat = engine.focus.lat + 4;
  pushSeismo(engine.seismo, dt, engine.boundary.waves, stationLon, stationLat, engine.simTime);

  return null;
}

export function kpi(engine) {
  const ls = landSeaRatio(engine.ageMa);
  const b = engine.boundary;
  return {
    ageMa: engine.ageMa,
    landSea: `${(ls.ratio * 100).toFixed(1)}% 陆 / 海`,
    peak:
      b.mode === 'convergent-continent'
        ? `${Math.round(b.orogenyHeight)} m`
        : `${Math.round(4200 + b.magma * 1200)} m（弧前）`,
    spread: `${b.spreadRateCmY.toFixed(1)} cm/yr`,
    energy:
      b.cumulativeEnergyJ > 0
        ? `${(b.cumulativeEnergyJ / 1e15).toFixed(2)}×10¹⁵ J`
        : '0 J',
    event: geologicEvent(engine.ageMa),
  };
}

export function pickFocus(engine, lon, lat) {
  const seg = nearestBoundary(lon, lat);
  engine.focus = { id: seg.id, lon: seg.lon, lat: seg.lat, label: seg.label, type: seg.type };
  if (seg.type === 'divergent') setBoundaryMode(engine, 'divergent');
  else if (seg.type === 'transform') setBoundaryMode(engine, 'transform');
  else if (seg.type === 'convergent-continent') setBoundaryMode(engine, 'convergent-continent');
  else setBoundaryMode(engine, 'convergent-ocean-continent');
  return engine.focus;
}

export function applyPreset(engine, preset) {
  setAge(engine, preset.ageMa);
  setBoundaryMode(engine, preset.mode);
  const f = focusById(preset.focusId);
  engine.focus = { id: f.id, lon: f.lon, lat: f.lat, label: f.label, type: f.type };
  engine.driftRate = preset.drift ?? 1;
  engine.mantlePower = preset.mantle ?? 1;
  engine.friction = preset.friction ?? engine.friction;
  if (preset.geomag != null) engine.geomagOn = preset.geomag;
  if (preset.rupture) engine.ruptureQueued = true;
  engine.playing = preset.ageMa > 0;
}

export function erupt(engine) {
  triggerEruption(engine.boundary);
}

export function addHotspot(engine) {
  injectHotspot(engine.boundary, engine.hotspot);
}

export function queueRupture(engine) {
  engine.ruptureQueued = true;
}

let audioCtx;
function playRumble(engine) {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sawtooth';
    o.frequency.value = 42 + engine.boundary.stress * 30;
    g.gain.value = 0.0008;
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.00001, audioCtx.currentTime + 0.6);
    o.stop(audioCtx.currentTime + 0.65);
  } catch {
    /* optional audio */
  }
}