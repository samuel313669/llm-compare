/** Web Audio procedural hits */

export function createAudioEngine() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  let enabled = true;

  function tone(freq, duration, type = 'sine', gain = 0.08) {
    if (!enabled) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g);
    g.connect(ctx.destination);
    const t = ctx.currentTime;
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.start(t);
    o.stop(t + duration);
  }

  return {
    resume() {
      if (ctx.state === 'suspended') ctx.resume();
    },
    setEnabled(v) {
      enabled = v;
    },
    playBallHit(speed) {
      const s = Math.min(1, speed / 18);
      tone(900 + s * 400, 0.03 + s * 0.04, 'triangle', 0.04 + s * 0.06);
    },
    playCushion(speed) {
      const s = Math.min(1, speed / 14);
      tone(180 + s * 80, 0.05, 'square', 0.03 + s * 0.04);
    },
    playPocket() {
      tone(120, 0.15, 'sine', 0.07);
      tone(80, 0.25, 'sine', 0.05);
    },
  };
}