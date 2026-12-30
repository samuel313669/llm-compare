import { TOTAL_DURATION } from '../timeline.js';
import { createAudioBuses, playBikeBell } from './instruments.js';
import { buildFullScoreEvents } from './score.js';
import { renderScoreToStereoPcm, encodeStereoPcmToWavBlob } from './dsp.js';

export function createAudioEngine() {
  const events = buildFullScoreEvents();
  let ctx = null;
  let buses = null;
  let cachedPcm = null;
  let cachedAudioBuffer = null;
  let activeSource = null;
  let activeBellNodes = new Set();

  let playing = false;
  let muted = false;
  let anchorCtxTime = 0;
  let anchorFilmTime = 0;

  function ensurePcm() {
    if (!cachedPcm) {
      cachedPcm = renderScoreToStereoPcm(events, 0, TOTAL_DURATION, 44100);
    }
    return cachedPcm;
  }

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      buses = createAudioBuses(ctx);
      buses.master.gain.value = muted ? 0 : 0.88;
    }
    if (!cachedAudioBuffer) {
      const pcm = ensurePcm();
      const buf = ctx.createBuffer(2, pcm.length, pcm.sampleRate);
      buf.getChannelData(0).set(pcm.left);
      buf.getChannelData(1).set(pcm.right);
      cachedAudioBuffer = buf;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  function stopSource() {
    if (activeSource) {
      try {
        activeSource.stop();
        activeSource.disconnect();
      } catch {
        // Ignore already-stopped source
      }
      activeSource = null;
    }
  }

  function getCurrentFilmTime() {
    if (!playing || !ctx) return anchorFilmTime;
    return Math.max(0, Math.min(TOTAL_DURATION, anchorFilmTime + (ctx.currentTime - anchorCtxTime)));
  }

  function play(startTime = anchorFilmTime) {
    ensureContext();
    stopSource();
    anchorFilmTime = Math.max(0, Math.min(TOTAL_DURATION - 0.02, startTime));
    anchorCtxTime = ctx.currentTime;
    playing = true;

    const src = ctx.createBufferSource();
    src.buffer = cachedAudioBuffer;
    src.connect(buses.master);
    src.start(anchorCtxTime, anchorFilmTime);
    activeSource = src;
  }

  function pause(atTime = getCurrentFilmTime()) {
    anchorFilmTime = Math.max(0, Math.min(TOTAL_DURATION, atTime));
    playing = false;
    stopSource();
  }

  function seek(t) {
    const target = Math.max(0, Math.min(TOTAL_DURATION, t));
    if (playing) {
      play(target);
    } else {
      anchorFilmTime = target;
      stopSource();
    }
  }

  function setMuted(nextMuted) {
    muted = Boolean(nextMuted);
    if (buses && ctx) {
      buses.master.gain.setTargetAtTime(muted ? 0 : 0.88, ctx.currentTime, 0.015);
    }
  }

  function triggerInteractiveBell() {
    ensureContext();
    const t = ctx.currentTime + 0.01;
    playBikeBell(ctx, buses, activeBellNodes, { time: t, baseFreq: 2093, gain: 0.2, pan: 0, dur: 0.65 });
    playBikeBell(ctx, buses, activeBellNodes, { time: t + 0.055, baseFreq: 2637, gain: 0.14, pan: 0.15, dur: 0.55 });
  }

  /**
   * Fast deterministic stereo WAV renderer synchronized bit-for-bit with live playback.
   */
  async function exportWavBlob() {
    const pcm = ensurePcm();
    return encodeStereoPcmToWavBlob(pcm);
  }

  return {
    play,
    pause,
    seek,
    setMuted,
    getCurrentFilmTime,
    triggerInteractiveBell,
    exportWavBlob,
    isPlaying: () => playing,
    isMuted: () => muted,
  };
}
