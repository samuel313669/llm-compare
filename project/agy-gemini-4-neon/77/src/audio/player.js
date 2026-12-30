/**
 * Real-Time Synchronized Gapless Audio Player with Instant Scrubbing
 *
 * Uses per-segment OfflineAudioContext caching so:
 * - Play starts almost instantaneously (~25ms for first segment).
 * - Scrubbing to ANY timestamp `t` immediately plays exact sample-accurate audio at `t`.
 * - Upcoming segments pre-render quietly ahead of the playhead for seamless downbeat handoffs!
 * - Shares its segment cache directly with `exportFullFilmWavBlob()`.
 */

import { SEGMENTS, TOTAL_DURATION } from '../core/timeline.js';
import { renderSegmentBuffer, exportFullFilmWavBlob, playInteractiveStyleBell } from './synth.js';

export class SoundtrackPlayer {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.cache = new Map();
    this.pending = new Map();
    this.activeSources = new Set();
    this.scheduledIndices = new Set();
    this.playing = false;
    this.muted = false;
    this.volume = 0.85;
    this.anchorAudioTime = 0; // audioCtx.currentTime corresponding to film t = 0
    this.playToken = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  async getSegment(segIndex) {
    if (this.cache.has(segIndex)) return this.cache.get(segIndex);
    if (this.pending.has(segIndex)) return this.pending.get(segIndex);
    const p = renderSegmentBuffer(segIndex).then((buf) => {
      this.cache.set(segIndex, buf);
      this.pending.delete(segIndex);
      return buf;
    });
    this.pending.set(segIndex, p);
    return p;
  }

  stopSources() {
    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already ended
      }
    }
    this.activeSources.clear();
    this.scheduledIndices.clear();
  }

  /** Start/resume synchronized audio playback from exact film time `t` */
  async startAt(filmTime) {
    const ctx = this.ensureContext();
    this.stopSources();
    this.playing = true;
    const token = ++this.playToken;

    const t = Math.max(0, Math.min(TOTAL_DURATION, filmTime));
    const startIdx = this.findSegmentIndex(t);

    // Render current segment immediately so start latency is minimal
    const firstBuf = await this.getSegment(startIdx);
    if (!this.playing || token !== this.playToken) return;

    const now = ctx.currentTime + 0.03;
    this.anchorAudioTime = now - t;

    this.scheduleOne(startIdx, firstBuf, t, token);
    // Pre-schedule upcoming segments ahead of playhead
    this.pumpUpcoming(startIdx + 1, token);
  }

  scheduleOne(segIdx, buf, fromFilmTime, token) {
    if (!this.playing || token !== this.playToken || this.scheduledIndices.has(segIdx)) return;
    const seg = SEGMENTS[segIdx];
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.masterGain);

    const offset = Math.max(0, fromFilmTime - seg.start);
    const when = Math.max(this.ctx.currentTime, this.anchorAudioTime + seg.start + offset);
    if (offset < buf.duration) {
      src.start(when, offset);
      this.activeSources.add(src);
      this.scheduledIndices.add(segIdx);
      src.onended = () => {
        this.activeSources.delete(src);
      };
    }
  }

  /** Gently pre-render & schedule the next few segments ahead of playhead */
  async pumpUpcoming(nextIdx, token) {
    for (let i = nextIdx; i < SEGMENTS.length; i++) {
      if (!this.playing || token !== this.playToken) return;
      const buf = await this.getSegment(i);
      if (!this.playing || token !== this.playToken) return;
      const seg = SEGMENTS[i];
      // Only schedule if segment hasn't already completely passed
      const currentFilmT = this.getCurrentFilmTime();
      if (currentFilmT < seg.end) {
        this.scheduleOne(i, buf, Math.max(seg.start, currentFilmT), token);
      }
    }
  }

  pause() {
    this.playing = false;
    this.playToken++;
    this.stopSources();
  }

  getCurrentFilmTime() {
    if (!this.ctx || !this.playing) return 0;
    return Math.max(0, Math.min(TOTAL_DURATION, this.ctx.currentTime - this.anchorAudioTime));
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  ringBell(bellType) {
    const ctx = this.ensureContext();
    playInteractiveStyleBell(ctx, bellType);
  }

  findSegmentIndex(t) {
    for (let i = 0; i < SEGMENTS.length; i++) {
      if (t < SEGMENTS[i].end || i === SEGMENTS.length - 1) return i;
    }
    return 0;
  }

  async exportWavBlob() {
    return exportFullFilmWavBlob(this.cache);
  }
}
