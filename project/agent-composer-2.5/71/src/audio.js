export function createAudioEngine() {
  let ctx = null;
  let master = null;
  let started = false;
  const voices = new Map();

  function ensure() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    return ctx;
  }

  async function unlock() {
    const c = ensure();
    if (c.state === "suspended") await c.resume();
    started = true;
  }

  function stopAll() {
    for (const v of voices.values()) {
      try { v.osc.stop(); } catch {}
      try { v.noise?.stop(); } catch {}
    }
    voices.clear();
  }

  function envGain(layer, localT, note) {
    const a = layer.audio;
    const att = a.attack.v ?? 0.01, dec = a.decay.v ?? 0.2, sus = a.sustain.v ?? 0.4, rel = a.release.v ?? 0.25;
    const dur = note.dur ?? 0.3;
    if (localT < 0) return 0;
    if (localT < att) return localT / Math.max(1e-4, att);
    if (localT < att + dec) return 1 - (1 - sus) * ((localT - att) / Math.max(1e-4, dec));
    if (localT < dur) return sus;
    if (localT < dur + rel) return sus * (1 - (localT - dur) / Math.max(1e-4, rel));
    return 0;
  }

  function sync(comp, time, playing, exportMode) {
    if (!started || exportMode) {
      if (!playing) stopAll();
      return visualState(comp, time);
    }
    ensure();
    if (!playing) { stopAll(); return visualState(comp, time); }
    for (const layer of comp.layers) {
      if (layer.type !== "audio" || !layer.visible) continue;
      const notes = layer.audio.notes?.length ? layer.audio.notes : [{ t: layer.inPoint, dur: Math.max(0.2, (layer.outPoint - layer.inPoint) || 0.4), freq: layer.audio.freq.v }];
      notes.forEach((note, i) => {
        const id = layer.id + ":" + i;
        const local = time - note.t;
        const g = envGain(layer, local, note) * (layer.audio.gain.v ?? 0.2);
        if (g <= 0.001) {
          if (voices.has(id)) { try { voices.get(id).osc.stop(); } catch {} voices.delete(id); }
          return;
        }
        if (!voices.has(id)) {
          const osc = ctx.createOscillator();
          osc.type = layer.audio.wave || "sine";
          osc.frequency.value = note.freq || layer.audio.freq.v;
          const gain = ctx.createGain();
          const filter = ctx.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.value = layer.audio.filter.v ?? 1800;
          osc.connect(filter); filter.connect(gain); gain.connect(master);
          osc.start();
          voices.set(id, { osc, gain, filter });
        }
        const v = voices.get(id);
        v.gain.gain.setTargetAtTime(g, ctx.currentTime, 0.02);
        v.osc.frequency.setTargetAtTime(note.freq || layer.audio.freq.v, ctx.currentTime, 0.02);
      });
    }
    return visualState(comp, time);
  }

  function visualState(comp, time) {
    const hits = [];
    for (const layer of comp.layers) {
      if (layer.type !== "audio") continue;
      for (const note of layer.audio.notes || []) {
        const local = time - note.t;
        const g = envGain(layer, local, note);
        if (g > 0.02) hits.push({ layer: layer.name, g, freq: note.freq });
      }
    }
    return hits;
  }

  return { unlock, sync, stopAll, ensure, get started() { return started; } };
}
