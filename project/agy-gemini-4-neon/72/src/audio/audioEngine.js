// Procedural Web Audio API synthesizer: 3 map ambient+BGM soundscapes & complete combat/UI SFX.
// Strictly respects browser autoplay policy (unlocks on first user gesture).

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;
    this.muted = false;
    this.exportSilent = false;

    this.masterVol = 0.72;
    this.musicVol = 0.42;
    this.sfxVol = 0.78;

    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;

    this.currentMapId = 'intranet';
    this._bgmTimer = null;
    this._stepIdx = 0;
    this._ambientNodes = [];
    this._lastSfxTimes = new Map();
  }

  unlock() {
    if (this.exportSilent) return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.masterGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this._syncGains();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (!this.unlocked) {
        this.unlocked = true;
        this.startMapAudio(this.currentMapId);
      }
    } catch {
      // Ignore in restricted headless contexts
    }
  }

  setExportSilent(flag) {
    this.exportSilent = flag;
    if (flag) this.stopMapAudio();
  }

  setMuted(m) {
    this.muted = Boolean(m);
    this._syncGains();
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setVolumes({ master, music, sfx }) {
    if (master !== undefined) this.masterVol = master;
    if (music !== undefined) this.musicVol = music;
    if (sfx !== undefined) this.sfxVol = sfx;
    this._syncGains();
  }

  _syncGains() {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, t, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVol, t, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, t, 0.04);
  }

  setMap(mapId) {
    this.currentMapId = mapId;
    if (this.unlocked && !this.exportSilent) {
      this.startMapAudio(mapId);
    }
  }

  stopMapAudio() {
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
    for (const n of this._ambientNodes) {
      try {
        n.stop?.();
        n.disconnect?.();
      } catch {}
    }
    this._ambientNodes = [];
  }

  startMapAudio(mapId) {
    this.stopMapAudio();
    if (!this.ctx || !this.unlocked || this.exportSilent) return;

    const specs = {
      intranet: {
        bpm: 104,
        droneFreq: 73.42, // D2
        notes: [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 261.63],
        bass: [73.42, 73.42, 87.31, 65.41],
        wave: 'triangle',
        noiseBand: 360,
        noiseGain: 0.035,
      },
      backbone: {
        bpm: 114,
        droneFreq: 92.5, // F#2
        notes: [369.99, 440.0, 554.37, 659.25, 554.37, 493.88, 440.0, 329.63],
        bass: [92.5, 110.0, 82.41, 73.42],
        wave: 'sine',
        noiseBand: 880,
        noiseGain: 0.055,
      },
      airgap: {
        bpm: 96,
        droneFreq: 65.41, // C2
        notes: [261.63, 277.18, 311.13, 392.0, 311.13, 277.18, 246.94, 196.0],
        bass: [65.41, 65.41, 69.3, 61.74],
        wave: 'sawtooth',
        noiseBand: 180,
        noiseGain: 0.05,
      },
    };
    const sp = specs[mapId] || specs.intranet;

    // 1. Continuous Map Ambient Bed (Filtered drone + room/river/HV-chasm noise)
    try {
      const osc = this.ctx.createOscillator();
      const oscFilter = this.ctx.createBiquadFilter();
      const oscGain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = sp.droneFreq;
      oscFilter.type = 'lowpass';
      oscFilter.frequency.value = 170;
      oscGain.gain.value = 0.09;
      osc.connect(oscFilter).connect(oscGain).connect(this.musicGain);
      osc.start();
      this._ambientNodes.push(osc, oscFilter, oscGain);

      // Filtered noise bed (server air / optical river current / air-gap HV hum)
      const bufSize = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = sp.noiseBand;
      band.Q.value = 2.4;
      const nGain = this.ctx.createGain();
      nGain.gain.value = sp.noiseGain;
      noise.connect(band).connect(nGain).connect(this.musicGain);
      noise.start();
      this._ambientNodes.push(noise, band, nGain);
    } catch {}

    // 2. Generative Step Sequencer (subtle cyber-tactical pulse)
    this._stepIdx = 0;
    const stepMs = Math.round((60 / sp.bpm / 2) * 1000);
    this._bgmTimer = setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running' || this.muted || this.exportSilent) return;
      const step = this._stepIdx++;
      const now = this.ctx.currentTime;

      // Arpeggio note
      if (step % 2 === 0 || step % 7 === 0) {
        const freq = sp.notes[step % sp.notes.length];
        this._musicNote(freq, sp.wave, 0.24, 0.055, now, 1400);
      }
      // Sub-bass pulse every 4 eighth notes
      if (step % 4 === 0) {
        const bf = sp.bass[Math.floor(step / 4) % sp.bass.length];
        this._musicNote(bf, 'triangle', 0.42, 0.14, now, 280);
      }
      // Industrial / cyber percussive tick
      if (step % 4 === 2) {
        this._musicNote(mapId === 'airgap' ? 140 : 920, 'square', 0.04, 0.025, now, 1800);
      }
    }, stepMs);
  }

  _musicNote(freq, type, dur, vol, startTime, cutoff = 1600) {
    try {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, startTime);
      filter.type = 'lowpass';
      filter.frequency.value = cutoff;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(vol, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + dur);
      osc.connect(filter).connect(gain).connect(this.musicGain);
      osc.start(startTime);
      osc.stop(startTime + dur + 0.02);
    } catch {}
  }

  _canPlay(key, minGapMs = 60) {
    if (!this.ctx || !this.unlocked || this.muted || this.exportSilent) return false;
    const now = performance.now();
    const last = this._lastSfxTimes.get(key) || 0;
    if (now - last < minGapMs) return false;
    this._lastSfxTimes.set(key, now);
    return true;
  }

  _tone(f0, f1, dur, type = 'sine', vol = 0.2, delay = 0) {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {}
  }

  playUI(kind) {
    if (!this._canPlay(`ui_${kind}`, 40)) return;
    if (kind === 'click') {
      this._tone(640, 880, 0.06, 'triangle', 0.14);
    } else if (kind === 'hover') {
      this._tone(520, 560, 0.03, 'sine', 0.06);
    } else if (kind === 'deny') {
      this._tone(210, 145, 0.16, 'sawtooth', 0.22);
      this._tone(170, 115, 0.18, 'square', 0.16, 0.08);
    } else if (kind === 'deploy') {
      this._tone(320, 640, 0.12, 'triangle', 0.22);
      this._tone(640, 960, 0.11, 'sine', 0.16, 0.06);
    } else if (kind === 'upgrade') {
      this._tone(440, 554, 0.1, 'triangle', 0.2);
      this._tone(554, 880, 0.18, 'triangle', 0.22, 0.09);
    }
  }

  processEvents(events) {
    if (!this.unlocked || this.muted || this.exportSilent) return;
    for (const ev of events) {
      if (ev.type === 'beam_shot') {
        if (ev.kind === 'pierce_rail' && this._canPlay('rail', 90)) {
          this._tone(1180, 220, 0.18, 'sawtooth', 0.16);
        } else if (ev.kind === 'suppress_bolt' && this._canPlay('sup', 85)) {
          this._tone(920, 480, 0.08, 'triangle', 0.1);
        } else if (ev.kind === 'rail_shot' && this._canPlay('rail1', 90)) {
          this._tone(860, 310, 0.11, 'triangle', 0.12);
        } else if (ev.kind === 'firewall_arc' && this._canPlay('fw', 120)) {
          this._tone(280, 160, 0.12, 'square', 0.1);
        }
      } else if (ev.type === 'aoe_pulse' && this._canPlay('aoe', 140)) {
        this._tone(420, 120, 0.24, 'sine', 0.18);
        this._tone(840, 260, 0.18, 'triangle', 0.1, 0.03);
      } else if (ev.type === 'heal_beam' && this._canPlay('heal', 200)) {
        this._tone(523, 784, 0.16, 'sine', 0.1);
      } else if (ev.type === 'skill_failover' && this._canPlay('failover', 200)) {
        this._tone(392, 587, 0.22, 'triangle', 0.24);
        this._tone(587, 1046, 0.36, 'sine', 0.22, 0.1);
      } else if (ev.type === 'skill_snare' && this._canPlay('snare', 200)) {
        this._tone(680, 420, 0.24, 'triangle', 0.2);
        this._tone(880, 520, 0.24, 'sine', 0.15, 0.08);
      } else if (ev.type === 'node_isolated' && this._canPlay('iso', 150)) {
        this._tone(190, 95, 0.22, 'square', 0.25);
        this._tone(480, 320, 0.16, 'triangle', 0.15, 0.06);
      } else if (ev.type === 'node_bypassed' && this._canPlay('byp', 150)) {
        this._tone(240, 520, 0.24, 'sawtooth', 0.2);
      } else if (ev.type === 'route_changed' && this._canPlay('route', 220)) {
        this._tone(520, 780, 0.14, 'sine', 0.16);
        this._tone(780, 1040, 0.16, 'sine', 0.14, 0.08);
      } else if (ev.type === 'node_ram' && this._canPlay('ram', 160)) {
        this._tone(130, 48, 0.24, 'sawtooth', 0.26);
      } else if (ev.type === 'tower_encrypted' && this._canPlay('enc', 220)) {
        this._tone(640, 180, 0.26, 'sawtooth', 0.18);
      } else if (ev.type === 'tower_destroyed' && this._canPlay('tdest', 180)) {
        this._tone(170, 42, 0.38, 'sawtooth', 0.3);
      } else if (ev.type === 'enemy_killed' && this._canPlay('kill', 80)) {
        this._tone(ev.isBoss ? 180 : 480, ev.isBoss ? 40 : 210, ev.isBoss ? 0.55 : 0.11, 'triangle', ev.isBoss ? 0.32 : 0.11);
      } else if (ev.type === 'boss_telegraph' && this._canPlay('tele', 300)) {
        this._tone(740, 740, 0.12, 'square', 0.16);
        this._tone(920, 920, 0.14, 'square', 0.16, 0.16);
      } else if (ev.type === 'boss_phase' && this._canPlay('bphase', 300)) {
        this._tone(220, 80, 0.5, 'sawtooth', 0.3);
        this._tone(330, 110, 0.45, 'square', 0.18, 0.1);
      } else if (ev.type === 'item_used' && this._canPlay('item', 150)) {
        this._tone(480, 820, 0.18, 'triangle', 0.22);
      } else if (ev.type === 'action_denied') {
        this.playUI('deny');
      } else if (ev.type === 'core_hit' && this._canPlay('core', 180)) {
        this._tone(160, 70, 0.3, 'sawtooth', 0.32);
      } else if (ev.type === 'victory') {
        this._tone(523, 523, 0.18, 'triangle', 0.24, 0);
        this._tone(659, 659, 0.18, 'triangle', 0.24, 0.15);
        this._tone(784, 784, 0.22, 'triangle', 0.26, 0.3);
        this._tone(1046, 1046, 0.45, 'sine', 0.26, 0.48);
      } else if (ev.type === 'defeat') {
        this._tone(311, 246, 0.28, 'sawtooth', 0.24, 0);
        this._tone(246, 155, 0.48, 'sawtooth', 0.24, 0.25);
      }
    }
  }
}
