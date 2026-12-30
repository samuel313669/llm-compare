// 程序化 Web Audio 音效、三地图专属环境音/配乐，以及 videoExport 离线音频导出

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ambientGain = null;
    this.sfxGain = null;
    this.volume = 0.55;
    this.muted = false;
    this.unlocked = false;
    this.currentAmbientKey = 'intranet';
    this.ambientNodes = [];
    this.musicStepTimer = 0;
    this.musicStep = 0;
    this.sfxCooldowns = new Map();
  }

  unlock() {
    if (this.unlocked && this.ctx && this.ctx.state === 'running') return;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.ambientGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();

        this.ambientGain.gain.value = 0.36;
        this.sfxGain.gain.value = 0.85;
        this.ambientGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.applyVolume();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlocked = true;
      this.startAmbient(this.currentAmbientKey);
    } catch {
      // 忽略无音频设备或未解锁前的浏览器异常
    }
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    this.applyVolume();
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    this.applyVolume();
  }

  applyVolume() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
  }

  stopAmbient() {
    for (const n of this.ambientNodes) {
      try {
        n.stop?.();
        n.disconnect?.();
      } catch {
        // ignore
      }
    }
    this.ambientNodes = [];
  }

  startAmbient(key) {
    this.currentAmbientKey = key || 'intranet';
    if (!this.ctx || !this.unlocked) return;
    this.stopAmbient();

    const now = this.ctx.currentTime;
    const profiles = {
      intranet: { freqs: [65.41, 98.0, 130.81], type: 'triangle', filterFreq: 340, lfoRate: 0.14 },
      backbone: { freqs: [73.42, 110.0, 146.83], type: 'sine', filterFreq: 520, lfoRate: 0.18 },
      airgap: { freqs: [55.0, 82.41, 103.83], type: 'sawtooth', filterFreq: 210, lfoRate: 0.09 },
    };
    const p = profiles[this.currentAmbientKey] || profiles.intranet;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(p.filterFreq, now);
    filter.Q.value = 1.6;

    const padGain = this.ctx.createGain();
    padGain.gain.setValueAtTime(0.001, now);
    padGain.gain.linearRampToValueAtTime(0.18, now + 1.2);
    filter.connect(padGain);
    padGain.connect(this.ambientGain);

    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = p.lfoRate;
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);
    this.ambientNodes.push(lfo, lfoGain, filter, padGain);

    for (let i = 0; i < p.freqs.length; i++) {
      const osc = this.ctx.createOscillator();
      osc.type = p.type;
      osc.frequency.value = p.freqs[i];
      osc.detune.value = (i - 1) * 6;
      osc.connect(filter);
      osc.start(now);
      this.ambientNodes.push(osc);
    }

    // 骨干流域增加细微流动白噪模拟公网洪流声场
    if (this.currentAmbientKey === 'backbone') {
      const bufSize = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * 0.16;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 720;
      bp.Q.value = 1.4;
      const ng = this.ctx.createGain();
      ng.gain.value = 0.08;
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.ambientGain);
      src.start(now);
      this.ambientNodes.push(src, bp, ng);
    }
  }

  tickMusic(dt, isCombatActive) {
    if (!this.ctx || !this.unlocked || this.muted || this.volume <= 0.01) return;
    this.musicStepTimer += dt;
    const stepInterval = isCombatActive ? 0.36 : 0.62;
    if (this.musicStepTimer < stepInterval) return;
    this.musicStepTimer -= stepInterval;

    const scales = {
      intranet: [261.63, 311.13, 392.0, 466.16, 523.25, 392.0, 311.13, 293.66],
      backbone: [293.66, 349.23, 440.0, 523.25, 587.33, 440.0, 392.0, 349.23],
      airgap: [220.0, 261.63, 293.66, 329.63, 220.0, 246.94, 329.63, 196.0],
    };
    const notes = scales[this.currentAmbientKey] || scales.intranet;
    const freq = notes[this.musicStep % notes.length];
    this.musicStep++;

    if (this.musicStep % 2 === 0 || isCombatActive) {
      this.playTone(freq, 0.16, 'sine', 0.055, this.ambientGain, freq * 0.99);
    }
    if (this.currentAmbientKey === 'airgap' && this.musicStep % 8 === 0) {
      // 工控雷达回响
      this.playTone(1046.5, 0.25, 'sine', 0.04, this.ambientGain, 880);
    }
  }

  playTone(freqStart, dur, type = 'triangle', gainVal = 0.18, dest = null, freqEnd = null) {
    if (!this.ctx || !this.unlocked || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + dur);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(gain);
    gain.connect(dest || this.sfxGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playNoiseBurst(dur = 0.15, filterFreq = 900, gainVal = 0.18) {
    if (!this.ctx || !this.unlocked || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.max(256, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }

  drainSimulationEvents(sim) {
    if (!sim || !sim.soundEvents || sim.soundEvents.length === 0) return;
    const events = sim.soundEvents.splice(0, sim.soundEvents.length);
    if (!this.unlocked || this.muted) return;

    const nowMs = performance.now();
    for (const ev of events) {
      const last = this.sfxCooldowns.get(ev.event) || 0;
      if (nowMs - last < 55) continue; // 防止高频弹道瞬时堆叠刺耳
      this.sfxCooldowns.set(ev.event, nowMs);
      this.playEvent(ev.event);
    }
  }

  playEvent(event) {
    switch (event) {
      case 'ui_click':
        this.playTone(680, 0.06, 'sine', 0.11, null, 880);
        break;
      case 'deploy':
        this.playTone(330, 0.14, 'triangle', 0.22, null, 660);
        break;
      case 'upgrade':
        this.playTone(440, 0.14, 'triangle', 0.20, null, 660);
        setTimeout(() => this.playTone(660, 0.22, 'sine', 0.20, null, 880), 80);
        break;
      case 'withdraw':
        this.playTone(480, 0.14, 'sine', 0.16, null, 240);
        break;
      case 'node_isolate':
        this.playTone(220, 0.24, 'sawtooth', 0.18, null, 110);
        this.playTone(587, 0.18, 'triangle', 0.15, null, 440);
        break;
      case 'node_open':
        this.playTone(360, 0.20, 'sine', 0.16, null, 540);
        break;
      case 'node_break':
        this.playNoiseBurst(0.28, 420, 0.28);
        this.playTone(180, 0.35, 'sawtooth', 0.22, null, 65);
        break;
      case 'error':
        this.playTone(190, 0.14, 'square', 0.14, null, 140);
        break;
      case 'wave_start':
        this.playTone(392, 0.18, 'triangle', 0.20, null, 523);
        setTimeout(() => this.playTone(523, 0.24, 'triangle', 0.20, null, 659), 120);
        break;
      case 'boss_wave':
        this.playTone(130, 0.55, 'sawtooth', 0.26, null, 98);
        setTimeout(() => this.playTone(196, 0.45, 'sawtooth', 0.22, null, 146), 180);
        break;
      case 'boss_ability':
      case 'boss_phase':
        this.playNoiseBurst(0.26, 650, 0.24);
        this.playTone(260, 0.36, 'sawtooth', 0.20, null, 110);
        break;
      case 'laser_shot':
        this.playTone(960, 0.08, 'triangle', 0.10, null, 340);
        break;
      case 'rail_shot':
        this.playTone(1240, 0.14, 'sawtooth', 0.14, null, 240);
        this.playNoiseBurst(0.09, 1800, 0.12);
        break;
      case 'suppress_shot':
        this.playTone(720, 0.07, 'sine', 0.10, null, 420);
        break;
      case 'sandbox_aoe':
        this.playNoiseBurst(0.14, 980, 0.12);
        this.playTone(260, 0.14, 'triangle', 0.11, null, 120);
        break;
      case 'firewall_hit':
        this.playTone(240, 0.07, 'square', 0.08, null, 140);
        break;
      case 'heal':
        this.playTone(523, 0.14, 'sine', 0.08, null, 659);
        break;
      case 'skill_snare':
        this.playTone(420, 0.28, 'triangle', 0.20, null, 780);
        break;
      case 'skill_failover':
        this.playTone(440, 0.18, 'sine', 0.20, null, 659);
        setTimeout(() => this.playTone(659, 0.28, 'sine', 0.22, null, 880), 90);
        break;
      case 'item_isolator':
        this.playTone(320, 0.22, 'sawtooth', 0.16, null, 180);
        break;
      case 'item_downgrade':
        this.playTone(620, 0.32, 'triangle', 0.18, null, 180);
        break;
      case 'item_restore':
        this.playTone(587, 0.25, 'sine', 0.20, null, 880);
        break;
      case 'reveal':
        this.playTone(880, 0.12, 'sine', 0.12, null, 1320);
        break;
      case 'worm_split':
        this.playTone(380, 0.10, 'triangle', 0.10, null, 560);
        break;
      case 'packer_shield':
        this.playTone(500, 0.16, 'sine', 0.10, null, 700);
        break;
      case 'ransom_shot':
        this.playTone(340, 0.12, 'sawtooth', 0.09, null, 520);
        break;
      case 'node_bash':
        this.playNoiseBurst(0.12, 340, 0.16);
        break;
      case 'tower_destroy':
        this.playNoiseBurst(0.30, 500, 0.24);
        this.playTone(160, 0.28, 'sawtooth', 0.18, null, 70);
        break;
      case 'core_breach':
        this.playTone(150, 0.34, 'square', 0.24, null, 80);
        break;
      case 'enemy_death':
        this.playTone(310, 0.09, 'triangle', 0.09, null, 130);
        break;
      case 'boss_death':
        this.playNoiseBurst(0.45, 720, 0.26);
        this.playTone(220, 0.65, 'sawtooth', 0.24, null, 55);
        break;
      case 'victory':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          setTimeout(() => this.playTone(f, 0.32, 'triangle', 0.22), idx * 110);
        });
        break;
      case 'defeat':
        [392.0, 349.23, 311.13, 261.63].forEach((f, idx) => {
          setTimeout(() => this.playTone(f, 0.34, 'sawtooth', 0.18), idx * 140);
        });
        break;
      default:
        break;
    }
  }

  /**
   * 为 window.videoExport.audio() 确定性合成对应演练音轨（16-bit PCM WAV Blob）
   */
  generateDemoWavBlob(runId = 'demo-1', durationSec = 18) {
    const sampleRate = 22050;
    const totalSamples = Math.floor(sampleRate * durationSec);
    const pcm = new Float32Array(totalSamples);

    const baseFreq = runId === 'demo-1' ? 65.41 : runId === 'demo-2' ? 73.42 : 55.0;
    const cueTimes =
      runId === 'demo-1'
        ? [{ t: 5.3, freq: 240 }, { t: 8.5, freq: 520 }, { t: 12.0, freq: 440 }]
        : runId === 'demo-2'
          ? [{ t: 4.6, freq: 160 }, { t: 9.3, freq: 580 }, { t: 14.0, freq: 420 }]
          : [{ t: 2.8, freq: 190 }, { t: 4.9, freq: 150 }, { t: 10.6, freq: 660 }];

    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, t * 2) * Math.min(1, (durationSec - t) * 2);
      // 柔和环境底噪谐波 + 脉冲节拍
      let s =
        Math.sin(2 * Math.PI * baseFreq * t) * 0.14 +
        Math.sin(2 * Math.PI * baseFreq * 1.5 * t) * 0.08 +
        Math.sin(2 * Math.PI * baseFreq * 2.0 * t) * 0.05;

      const beatT = t % 0.45;
      if (beatT < 0.12) {
        const bEnv = Math.exp(-beatT * 26);
        const note = baseFreq * (Math.floor(t / 0.45) % 4 === 0 ? 4 : 6);
        s += Math.sin(2 * Math.PI * note * t) * 0.06 * bEnv;
      }

      for (const cue of cueTimes) {
        const dt = t - cue.t;
        if (dt >= 0 && dt < 0.45) {
          s += Math.sin(2 * Math.PI * cue.freq * dt) * Math.exp(-dt * 7) * 0.24;
        }
      }

      pcm[i] = Math.max(-0.95, Math.min(0.95, s * env));
    }

    // 封装标准 44 字节 RIFF/WAV 头
    const buffer = new ArrayBuffer(44 + totalSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (offset, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + totalSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, totalSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < totalSamples; i++) {
      view.setInt16(offset, Math.round(pcm[i] * 32767), true);
      offset += 2;
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }
}
