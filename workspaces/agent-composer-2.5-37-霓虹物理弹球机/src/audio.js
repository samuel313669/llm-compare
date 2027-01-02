export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, dur, type = 'square', gain = 0.2) {
    if (!ensure()) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(gain, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(master);
    o.start();
    o.stop(ctx.currentTime + dur + 0.02);
  }

  function noiseBurst(dur, gain = 0.15) {
    if (!ensure()) return;
    const bufferSize = ctx.sampleRate * dur;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(master);
    src.start();
  }

  return {
    resume() {
      ensure();
      ctx?.resume();
    },
    springPull(compression) {
      tone(120 + compression * 180, 0.06, 'sawtooth', 0.08);
    },
    launch() {
      tone(90, 0.12, 'triangle', 0.25);
      noiseBurst(0.08, 0.12);
    },
    flipper() {
      tone(440, 0.05, 'square', 0.15);
    },
    bumper() {
      tone(660 + Math.random() * 80, 0.1, 'sine', 0.2);
    },
    rollover() {
      tone(880, 0.08, 'sine', 0.12);
    },
    target() {
      tone(520, 0.1, 'triangle', 0.14);
    },
    combo(level) {
      tone(400 + level * 40, 0.12, 'square', 0.16);
    },
    drain() {
      tone(120, 0.4, 'sawtooth', 0.2);
    },
    multiball() {
      tone(300, 0.15, 'square', 0.2);
      tone(450, 0.2, 'square', 0.15);
    },
  };
}