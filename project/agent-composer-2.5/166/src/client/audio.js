export function createAudio() {
  let muted = false;
  /** @type {AudioContext | null} */
  let ctx = null;

  function ensure() {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type = "square", gain = 0.08) {
    if (muted) return;
    const ac = ensure();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    o.connect(g);
    g.connect(ac.destination);
    const t = ac.currentTime;
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.start(t);
    o.stop(t + dur);
  }

  function noise(dur, gain = 0.06) {
    if (muted) return;
    const ac = ensure();
    const len = (ac.sampleRate * dur) | 0;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ac.createBufferSource();
    src.buffer = buf;
    const g = ac.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(ac.destination);
    const t = ac.currentTime;
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.start(t);
  }

  return {
    get muted() {
      return muted;
    },
    set muted(v) {
      muted = v;
    },
  wake() {
      ensure();
    },
    footstep() {
      noise(0.05, 0.04);
    },
    slash() {
      tone(220, 0.08, "sawtooth", 0.07);
      noise(0.04, 0.03);
    },
    thud() {
      tone(80, 0.12, "triangle", 0.1);
    },
    fire() {
      noise(0.15, 0.05);
      tone(120, 0.1, "sawtooth", 0.04);
    },
    potion() {
      tone(660, 0.12, "sine", 0.06);
      tone(880, 0.1, "sine", 0.04);
    },
    stairs() {
      tone(200, 0.2, "triangle", 0.07);
      tone(140, 0.25, "triangle", 0.05);
    },
  };
}