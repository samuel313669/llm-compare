// Deterministic event schedule (period 60s). At most one "occasional" event at a time.
// Times are in world seconds; the tour's time origin is 0, so events align with tour shots.
export const PERIOD = 60.0;

export const EVENTS = {
  gust: [0.0, 4.8], // 一阵风吹过，全城的旗帜先后朝同一个方向扬起
  crane: [31.0, 34.0], // 飞艇港岛的起重吊臂把货箱吊上、放下
  bell: [35.0, 37.8], // 钟塔岛的钟敲响，钟锤摆动，鸟群受惊飞起
  cloudShadow: [51.0, 57.0], // 一片云影移过全城
};

// normalized progress [0,1) inside the event window, or null when inactive
export function eventPhase(t, name, period = PERIOD) {
  const [a, b] = EVENTS[name];
  let x = t % period;
  if (x < 0) x += period;
  if (x >= a && x < b) return (x - a) / (b - a);
  return null;
}

export function eventTime(t, name, period = PERIOD) {
  const [a, b] = EVENTS[name];
  let x = t % period;
  if (x < 0) x += period;
  if (x >= a && x < b) return x - a;
  return null;
}

export function activeEvents(t) {
  const out = [];
  for (const k of Object.keys(EVENTS)) if (eventPhase(t, k) !== null) out.push(k);
  return out;
}

// wind gust strength for a point at world position (x,z); the gust front travels along windDir
// from the left of the city (+ negative X) to the right (+X)
export const WIND_DIR = { x: 0.94, z: 0.34 };

export function gustAt(t, x, z) {
  const ph = eventPhase(t, 'gust');
  if (ph === null) return 0;
  // gust front sweeps across the city diagonal (~200 units) during the first 65% of the window
  const proj = (x * WIND_DIR.x + z * WIND_DIR.z + 130) / 260; // 0..1 across city
  const front = ph * 1.65 - 0.12;
  const d = front - proj;
  // rises quickly, decays slowly
  const env = d < 0 ? Math.exp(-(d * d) / 0.01) : Math.exp(-(d * d) / 0.22);
  const tail = 1.0 - Math.min(1, Math.max(0, (ph - 0.82) / 0.18));
  return env * tail;
}

// bell hammer / pendulum intensity 0..1
export function bellAt(t) {
  const ph = eventPhase(t, 'bell');
  if (ph === null) return 0;
  // three strikes
  const strikes = [0.06, 0.38, 0.7];
  let v = 0;
  for (const s of strikes) {
    const d = ph - s;
    if (d >= 0) v = Math.max(v, Math.exp(-d * 14));
  }
  return v;
}

// crane cycle normalized 0..1 (within the crane window), else null
export function craneAt(t) {
  const ph = eventPhase(t, 'crane');
  if (ph === null) return null;
  return ph;
}

// cloud shadow sweep: returns {x, z} ground target (or null)
export function cloudShadowAt(t) {
  const ph = eventPhase(t, 'cloudShadow');
  if (ph === null) return null;
  // sweep from front-left across the city to back-right, with soft in/out
  const u = -0.25 + ph * 1.5;
  return {
    u,
    x: -120 + u * 250,
    z: 55 - u * 110,
    strength: Math.min(1, Math.sin(Math.min(1, ph * 1.08) * Math.PI) * 1.35),
  };
}