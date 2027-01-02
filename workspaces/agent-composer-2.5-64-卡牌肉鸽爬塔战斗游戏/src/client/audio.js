let ctx;
let muted = false;

export function initAudio() {
  if (ctx) return ctx;
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  return ctx;
}

export function setMuted(v) {
  muted = v;
}

function tone(freq, duration, type = 'sine', gain = 0.08) {
  if (muted) return;
  const ac = initAudio();
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = gain;
  o.connect(g);
  g.connect(ac.destination);
  o.start();
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
  o.stop(ac.currentTime + duration);
}

export const Sfx = {
  draw() {
    tone(420, 0.05, 'triangle', 0.05);
    setTimeout(() => tone(520, 0.04, 'triangle', 0.04), 30);
  },
  shuffle() {
    for (let i = 0; i < 6; i++) {
      setTimeout(() => tone(200 + i * 20, 0.03, 'square', 0.02), i * 25);
    }
  },
  attack() {
    tone(140, 0.08, 'sawtooth', 0.1);
    setTimeout(() => tone(90, 0.12, 'sawtooth', 0.08), 40);
  },
  block() {
    tone(80, 0.15, 'square', 0.07);
  },
  win() {
    [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle', 0.09), i * 120));
  },
  error() {
    tone(180, 0.1, 'square', 0.06);
  },
};