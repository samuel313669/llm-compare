export function createSuikaAudio() {
  let ctx = null;
  let unlocked = false;

  function ensure() {
    if (!ctx) {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    return ctx;
  }

  return {
    unlock() {
      const ac = ensure();
      if (!ac) return;
      if (unlocked) return;
      const o = ac.createOscillator();
      const g = ac.createGain();
      g.gain.value = 0.0001;
      o.connect(g);
      g.connect(ac.destination);
      o.start();
      o.stop(ac.currentTime + 0.01);
      if (ac.state === 'suspended') ac.resume();
      unlocked = true;
    },

    playPop(level = 1) {
      const ac = ensure();
      if (!ac || !unlocked) return;
      const t = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      const freq = 280 + level * 35;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq + 80, t);
      osc.frequency.exponentialRampToValueAtTime(freq, t + 0.08);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    },

    playGrandSlam() {
      const ac = ensure();
      if (!ac || !unlocked) return;
      const t = ac.currentTime;
      for (let i = 0; i < 3; i++) {
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = 'triangle';
        osc.frequency.value = 180 + i * 90;
        gain.gain.setValueAtTime(0.15, t + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45 + i * 0.05);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t + i * 0.05);
        osc.stop(t + 0.5);
      }
    },
  };
}

export function popFrequencyForLevel(level) {
  return 280 + level * 35;
}