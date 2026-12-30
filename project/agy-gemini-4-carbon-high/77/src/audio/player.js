// Real-Time Web Audio Playback Controller & Stereo 16-bit WAV Exporter
import { TOTAL_SEC, clamp } from '../data/timeline.js';
import { synthesizeScoreSlice, SAMPLE_RATE } from './scoreCore.js';

/**
 * Encodes stereo Float32Arrays [-1, 1] into a standard 16-bit PCM RIFF WAVE Blob.
 */
export function encodeStereoWavBlob(left, right, sampleRate = SAMPLE_RATE) {
  const numFrames = Math.min(left.length, right.length);
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(off + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // format = 1 (Linear PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const sL = clamp(left[i], -1, 1);
    const sR = clamp(right[i], -1, 1);
    view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7fff, true);
    view.setInt16(offset + 2, sR < 0 ? sR * 0x8000 : sR * 0x7fff, true);
    offset += 4;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

export class FilmAudioEngine {
  constructor() {
    this.ctx = null;
    this.gainNode = null;
    this.sourceNode = null;
    this.audioBuffer = null;
    this.isFullBuffer = false;
    this.fullPcm = null; // { left, right, sampleRate }
    this.fullPromise = null;

    this.playing = false;
    this.muted = false;
    this.volume = 0.85;

    // Hybrid clock: tracks AudioContext when running, or performance.now() if browser suspends audio prior to gesture
    this.anchorFilmTime = 0;
    this.anchorWallMs = 0;
    this.anchorCtxTime = 0;
    this.usingAudioClock = false;

    this._initPreviewAndWorker();
  }

  _ensureContext() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        this.ctx = new Ctx({ sampleRate: SAMPLE_RATE });
        this.gainNode = this.ctx.createGain();
        this.gainNode.gain.value = this.muted ? 0 : this.volume;
        this.gainNode.connect(this.ctx.destination);
      }
    }
    return this.ctx;
  }

  _pcmToAudioBuffer(pcm) {
    const ctx = this._ensureContext();
    if (!ctx) return null;
    const buf = ctx.createBuffer(2, pcm.left.length, pcm.sampleRate);
    buf.copyToChannel(pcm.left, 0);
    buf.copyToChannel(pcm.right, 1);
    return buf;
  }

  _initPreviewAndWorker() {
    // 1. Fast 11-second preview slice (< 9ms) so t=0 playback starts immediately on page open
    const previewPcm = synthesizeScoreSlice(0, 11.0);
    this.previewPcm = previewPcm;

    // 2. Full 149.0-second stereo synthesis in background Web Worker
    this.fullPromise = new Promise((resolve) => {
      try {
        const worker = new Worker(new URL('./audioWorker.js', import.meta.url), { type: 'module' });
        worker.onmessage = (ev) => {
          this.fullPcm = ev.data;
          this.isFullBuffer = true;
          if (this.ctx) {
            const wasPlaying = this.playing;
            const curT = this.getCurrentTime();
            this.audioBuffer = this._pcmToAudioBuffer(this.fullPcm);
            if (wasPlaying && curT < TOTAL_SEC) {
              this._startSourceAt(curT);
            }
          }
          worker.terminate();
          resolve(this.fullPcm);
        };
        worker.onerror = () => {
          worker.terminate();
          this.fullPcm = synthesizeScoreSlice(0, TOTAL_SEC);
          this.isFullBuffer = true;
          resolve(this.fullPcm);
        };
        worker.postMessage({ cmd: 'start' });
      } catch {
        // Fallback if Worker construction is restricted
        setTimeout(() => {
          this.fullPcm = synthesizeScoreSlice(0, TOTAL_SEC);
          this.isFullBuffer = true;
          resolve(this.fullPcm);
        }, 10);
      }
    });
  }

  _stopSource() {
    if (this.sourceNode) {
      try {
        this.sourceNode.onended = null;
        this.sourceNode.stop();
        this.sourceNode.disconnect();
      } catch {
        // ignore already stopped
      }
      this.sourceNode = null;
    }
  }

  _startSourceAt(filmTime) {
    this._stopSource();
    const ctx = this._ensureContext();
    const t = clamp(filmTime, 0, TOTAL_SEC);
    this.anchorFilmTime = t;
    this.anchorWallMs = performance.now();

    if (!ctx) {
      this.usingAudioClock = false;
      return;
    }

    if (!this.audioBuffer) {
      this.audioBuffer = this._pcmToAudioBuffer(this.fullPcm || this.previewPcm);
    } else if (this.fullPcm && this.audioBuffer.duration < TOTAL_SEC - 1) {
      this.audioBuffer = this._pcmToAudioBuffer(this.fullPcm);
    }

    if (ctx.state === 'running' && this.audioBuffer && t < this.audioBuffer.duration - 0.02) {
      const src = ctx.createBufferSource();
      src.buffer = this.audioBuffer;
      src.connect(this.gainNode);
      src.start(0, t);
      this.sourceNode = src;
      this.anchorCtxTime = ctx.currentTime;
      this.usingAudioClock = true;
    } else {
      this.usingAudioClock = false;
      if (ctx.state === 'suspended') {
        ctx.resume().then(() => {
          if (this.playing && !this.usingAudioClock) {
            this._startSourceAt(this.getCurrentTime());
          }
        }).catch(() => {});
      }
    }
  }

  play(fromTime = null) {
    const startT = fromTime !== null ? clamp(fromTime, 0, TOTAL_SEC) : this.getCurrentTime();
    const effectiveT = startT >= TOTAL_SEC - 0.02 ? 0 : startT;
    this.playing = true;
    this._startSourceAt(effectiveT);
  }

  pause() {
    if (!this.playing) return;
    this.anchorFilmTime = this.getCurrentTime();
    this.playing = false;
    this.usingAudioClock = false;
    this._stopSource();
  }

  seek(targetTime) {
    const t = clamp(targetTime, 0, TOTAL_SEC);
    this.anchorFilmTime = t;
    this.anchorWallMs = performance.now();
    if (this.playing) {
      this._startSourceAt(t);
    } else {
      this._stopSource();
    }
  }

  unlockFromUserGesture() {
    const ctx = this._ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().then(() => {
        if (this.playing && !this.usingAudioClock) {
          this._startSourceAt(this.getCurrentTime());
        }
      }).catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setValueAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime);
    }
  }

  getCurrentTime() {
    if (!this.playing) {
      return this.anchorFilmTime;
    }
    let elapsed = 0;
    if (this.usingAudioClock && this.ctx && this.ctx.state === 'running') {
      elapsed = this.ctx.currentTime - this.anchorCtxTime;
    } else {
      elapsed = (performance.now() - this.anchorWallMs) / 1000;
    }
    const cur = this.anchorFilmTime + Math.max(0, elapsed);
    if (cur >= TOTAL_SEC) {
      this.anchorFilmTime = TOTAL_SEC;
      this.playing = false;
      this.usingAudioClock = false;
      this._stopSource();
      return TOTAL_SEC;
    }
    return cur;
  }

  async exportWavBlob() {
    const pcm = this.fullPcm || (await this.fullPromise);
    return encodeStereoWavBlob(pcm.left, pcm.right, pcm.sampleRate);
  }
}
