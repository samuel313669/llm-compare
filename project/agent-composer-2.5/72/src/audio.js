let ctx = null;
let unlocked = false;
let master = 0.45;
let muted = false;

export function initAudio() {
  const unlock = () => {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
    unlocked = true;
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
}

export function setMuted(m) {
  muted = m;
}

export function setVolume(v) {
  master = Math.max(0, Math.min(1, v));
}

function tone(freq, dur, type = "sine", gain = 0.08) {
  if (!unlocked || muted || !ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = gain * master;
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g);
  g.connect(ctx.destination);
  o.start();
  o.stop(ctx.currentTime + dur);
}

export const sfx = {
  place: () => tone(440, 0.12, "square", 0.05),
  fire: () => tone(880, 0.06, "sawtooth", 0.04),
  leak: () => tone(120, 0.35, "sawtooth", 0.08),
  win: () => {
    tone(523, 0.15);
    setTimeout(() => tone(659, 0.15), 120);
    setTimeout(() => tone(784, 0.2), 240);
  },
  lose: () => tone(180, 0.4, "triangle", 0.1),
  ui: () => tone(620, 0.05, "sine", 0.03),
  isolate: () => tone(300, 0.18, "square", 0.06),
};

export function startAmbience(mapId) {
  if (!unlocked || muted || !ctx) return () => {};
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = "sine";
  o.frequency.value = mapId === "airgap" ? 55 : mapId === "backbone" ? 65 : 72;
  g.gain.value = 0.02 * master;
  o.connect(g);
  g.connect(ctx.destination);
  o.start();
  return () => {
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    o.stop(ctx.currentTime + 0.5);
  };
}