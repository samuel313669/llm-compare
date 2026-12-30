/* DataMotion Studio · Deterministic frame-by-frame .webm exporter
 * Renders renderFrame(t) for t = 0 → duration, paces frames against the
 * Web Audio export clock, mixes canvas video + synthesized BGM/SFX into a
 * single MediaStream and records a real .webm with MediaRecorder.
 */
const DMExporter = (() => {
  'use strict';

  const { clamp } = DM.u;
  const EXPORT_FPS = 30;
  const MIME_CANDIDATES = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8',
    'video/webm;codecs=vp9',
    'video/webm',
  ];

  let current = null;
  let stats = { runs: 0, completed: 0, cancelled: 0, failed: 0 };

  function pickMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    for (let i = 0; i < MIME_CANDIDATES.length; i++) {
      const m = MIME_CANDIDATES[i];
      try {
        if (MediaRecorder.isTypeSupported(m)) return m;
      } catch (e) {
        /* keep probing */
      }
    }
    return '';
  }

  function isSupported() {
    return (
      typeof MediaRecorder !== 'undefined' &&
      typeof MediaStream !== 'undefined' &&
      typeof HTMLCanvasElement !== 'undefined' &&
      typeof HTMLCanvasElement.prototype.captureStream === 'function'
    );
  }

  function report(sess, final) {
    const now = performance.now();
    const elapsedMs = Math.max(0, Math.round(now - sess.startedAt));
    const renderElapsed = Math.max(1, now - (sess.renderStart || sess.startedAt));
    const speedFps = sess.renderStart ? (sess.frameIndex / renderElapsed) * 1000 : 0;
    const remaining = Math.max(0, sess.totalFrames - sess.frameIndex);
    const etaMs = speedFps > 0.2 ? Math.round((remaining / speedFps) * 1000) : null;
    const payload = {
      frame: sess.frameIndex,
      totalFrames: sess.totalFrames,
      progress: clamp(sess.frameIndex / sess.totalFrames, 0, 1),
      elapsedMs,
      etaMs,
      speedFps,
      fps: sess.fps,
      t: Math.min(sess.duration, sess.frameIndex / sess.fps),
      final: !!final,
      audioSteps: sess.audio ? sess.audio.steps : 0,
      audioCues: sess.audio ? sess.audio.cues : 0,
      audioStartAt: sess.audio ? sess.audio.startAt : null,
      ctxNow: sess.clock ? sess.clock.currentTime : null,
    };
    if (typeof sess.cfg.onProgress === 'function') {
      try {
        sess.cfg.onProgress(payload);
      } catch (e) {
        /* progress UI callback must not break rendering */
      }
    }
  }

  function detach(sess) {
    if (sess.timer) {
      clearTimeout(sess.timer);
      sess.timer = 0;
    }
    if (sess.tailTimer) {
      clearTimeout(sess.tailTimer);
      sess.tailTimer = 0;
    }
    try {
      sess.rec.ondataavailable = null;
      sess.rec.onstop = null;
      sess.rec.onerror = null;
    } catch (e) {
      /* recorder may already be closed */
    }
    try {
      if (sess.vTrack) sess.vTrack.stop();
    } catch (e) {
      /* track cleanup is best-effort */
    }
    try {
      sess.stream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch (e) {
          /* ignore */
        }
      });
    } catch (e) {
      /* ignore */
    }
    if (sess.audio) {
      try {
        sess.audio.stop();
      } catch (e) {
        /* audio session cleanup is best-effort */
      }
    }
    if (current === sess) current = null;
  }

  function settleCancel(sess) {
    if (sess.settled) return;
    sess.settled = true;
    const frames = sess.frameIndex;
    const elapsedMs = Math.max(0, Math.round(performance.now() - sess.startedAt));
    detach(sess);
    stats.cancelled++;
    sess.resolve({
      ok: false,
      cancelled: true,
      frames,
      totalFrames: sess.totalFrames,
      fps: sess.fps,
      duration: sess.duration,
      width: sess.canvas.width,
      height: sess.canvas.height,
      elapsedMs,
      hasAudio: !!(sess.audio && sess.audio.stream),
    });
  }

  function readVintSize(buf, pos) {
    if (pos >= buf.length) return null;
    const first = buf[pos];
    let mask = 0x80;
    let len = 1;
    while (len <= 8 && !(first & mask)) {
      mask >>= 1;
      len++;
    }
    if (len > 8) return null;
    let val = first & (mask - 1);
    for (let i = 1; i < len; i++) val = val * 256 + buf[pos + i];
    const max = Math.pow(2, 7 * len) - 1;
    return { value: val, length: len, unknown: val === max };
  }

  function encodeVintSize(value) {
    let len = 1;
    while (len < 8 && value >= Math.pow(2, 7 * len) - 1) len++;
    const bytes = new Uint8Array(len);
    let v = value;
    for (let i = len - 1; i >= 0; i--) {
      bytes[i] = v % 256;
      v = Math.floor(v / 256);
    }
    bytes[0] |= 0x80 >> (len - 1);
    return bytes;
  }

  function readElementId(buf, pos) {
    if (pos >= buf.length) return null;
    const first = buf[pos];
    let len = 1;
    while (len <= 4 && !(first & (0x80 >> (len - 1)))) len++;
    if (len > 4) return null;
    let hex = '';
    for (let i = 0; i < len; i++) hex += (buf[pos + i] < 16 ? '0' : '') + buf[pos + i].toString(16);
    return { hex, length: len };
  }

  function infoHasDuration(buf, start, end) {
    let p = start;
    while (p < end) {
      const id = readElementId(buf, p);
      if (!id) return false;
      const sz = readVintSize(buf, p + id.length);
      if (!sz || sz.unknown) return false;
      if (id.hex === '4489') return true;
      p = p + id.length + sz.length + sz.value;
    }
    return false;
  }

  /* MediaRecorder writes live WebM without a Segment/Info Duration element, which
   * makes players report Infinity until the whole file is scanned. Inject a
   * standard EBML Duration (float64 ms) into Info so the preview and ffprobe see
   * exact metadata immediately. Segment uses unknown size, so only Info is patched. */
  async function patchWebmDuration(blob, durationMs) {
    try {
      const buf = new Uint8Array(await blob.arrayBuffer());
      let pos = 0;
      const headId = readElementId(buf, pos);
      if (!headId || headId.hex !== '1a45dfa3') return blob;
      pos += headId.length;
      const headSize = readVintSize(buf, pos);
      if (!headSize || headSize.unknown) return blob;
      pos += headSize.length + headSize.value;
      const segId = readElementId(buf, pos);
      if (!segId || segId.hex !== '18538067') return blob;
      pos += segId.length;
      const segSize = readVintSize(buf, pos);
      if (!segSize) return blob;
      pos += segSize.length;
      const segEnd = segSize.unknown ? buf.length : Math.min(buf.length, pos + segSize.value);
      while (pos < segEnd) {
        const id = readElementId(buf, pos);
        if (!id) break;
        const sizePos = pos + id.length;
        const sz = readVintSize(buf, sizePos);
        if (!sz) break;
        const dataStart = sizePos + sz.length;
        if (id.hex === '1549a966') {
          if (sz.unknown) return blob;
          const dataEnd = dataStart + sz.value;
          if (dataEnd > buf.length || infoHasDuration(buf, dataStart, dataEnd)) return blob;
          const durEl = new Uint8Array(11);
          durEl[0] = 0x44;
          durEl[1] = 0x89;
          durEl[2] = 0x88;
          new DataView(durEl.buffer).setFloat64(3, Math.max(0, Number(durationMs) || 0), false);
          const newSize = encodeVintSize(sz.value + durEl.length);
          const out = new Uint8Array(buf.length - (id.length + sz.length + sz.value) + (id.length + newSize.length + sz.value + durEl.length));
          let p = 0;
          out.set(buf.subarray(0, pos), p);
          p += pos;
          out.set(buf.subarray(pos, pos + id.length), p);
          p += id.length;
          out.set(newSize, p);
          p += newSize.length;
          out.set(buf.subarray(dataStart, dataEnd), p);
          p += sz.value;
          out.set(durEl, p);
          p += durEl.length;
          out.set(buf.subarray(dataEnd), p);
          return new Blob([out], { type: blob.type });
        }
        if (sz.unknown) break;
        pos = dataStart + sz.value;
      }
    } catch (e) {
      /* metadata patch is optional; the raw recording stays valid */
    }
    return blob;
  }

  function finishSuccess(sess) {
    if (sess.settled) return;
    sess.settled = true;
    const rawMime = sess.rec.mimeType || sess.mime || 'video/webm';
    let rawBlob;
    try {
      rawBlob = new Blob(sess.chunks, { type: rawMime });
    } catch (e) {
      sess.settled = false;
      fail(sess, e);
      return;
    }
    const frames = sess.frameIndex;
    const elapsedMs = Math.max(0, Math.round(performance.now() - sess.startedAt));
    const renderMs = sess.renderStart && sess.renderEnd ? Math.max(0, Math.round(sess.renderEnd - sess.renderStart)) : elapsedMs;
    const meta = {
      mime: rawMime.split(';')[0] || 'video/webm',
      recorderMime: rawMime,
      duration: sess.duration,
      width: sess.canvas.width,
      height: sess.canvas.height,
      fps: sess.fps,
      frames,
      totalFrames: sess.totalFrames,
      elapsedMs,
      renderMs,
      hasAudio: !!(sess.audio && sess.audio.stream && sess.audio.stream.getAudioTracks().length),
      audioSteps: sess.audio ? sess.audio.steps : 0,
      audioCues: sess.audio ? sess.audio.cues : 0,
      audioCueKinds: sess.audio ? sess.audio.cueKinds.slice() : [],
      sampleRate: sess.audio ? sess.audio.sampleRate : 0,
      videoBitsPerSecond: 6000000,
    };
    detach(sess);
    stats.completed++;
    const settle = (blob) => {
      sess.resolve(
        Object.assign(
          {
            ok: true,
            cancelled: false,
            blob,
            bytes: blob.size,
          },
          meta
        )
      );
    };
    patchWebmDuration(rawBlob, meta.duration * 1000).then(settle, () => settle(rawBlob));
  }

  function fail(sess, err) {
    if (sess.settled) return;
    sess.settled = true;
    const e = err instanceof Error ? err : new Error(String(err || '未知导出错误'));
    const wasStarted = sess.started;
    detach(sess);
    if (wasStarted) {
      try {
        if (sess.rec.state !== 'inactive') sess.rec.stop();
      } catch (e2) {
        /* ignore stop failure */
      }
    }
    stats.failed++;
    sess.reject(e);
  }

  function requestFrame(sess, t) {
    sess.cfg.renderFrame(t);
    sess.vTrack.requestFrame();
  }

  function emitNextFrame(sess) {
    const t = Math.min(sess.duration, sess.frameIndex / sess.fps);
    requestFrame(sess, t);
    if (sess.frameIndex === 0) sess.renderStart = performance.now();
    sess.frameIndex++;
    sess.renderEnd = performance.now();
    report(sess, false);
    if (typeof sess.cfg.onFrame === 'function') {
      const step = Math.max(1, Math.round(sess.fps / 6));
      if (sess.frameIndex % step === 0 || sess.frameIndex === sess.totalFrames) {
        try {
          sess.cfg.onFrame(sess.frameIndex, sess.totalFrames, t);
        } catch (e) {
          /* preview callback is best-effort */
        }
      }
    }
  }

  function stopRecorder(sess) {
    if (sess.settled || sess.cancelled) return;
    try {
      if (sess.rec.state !== 'inactive') sess.rec.stop();
      else finishSuccess(sess);
    } catch (e) {
      fail(sess, e);
    }
  }

  function pump(sess) {
    if (sess.settled || sess.cancelled) return;
    const fps = sess.fps;
    const hasClock = !!(sess.audio && sess.clock);
    const base = hasClock ? sess.audio.startAt : 0;
    let guard = 0;
    while (sess.frameIndex < sess.totalFrames && guard < 6) {
      const target = base + sess.frameIndex / fps;
      const nowS = hasClock ? sess.clock.currentTime : (performance.now() - sess.perfBase) / 1000;
      if (nowS + 0.003 < target) break;
      emitNextFrame(sess);
      guard++;
    }
    if (sess.frameIndex >= sess.totalFrames) {
      sess.renderEnd = performance.now();
      report(sess, true);
      let tailMs = 220;
      if (hasClock) {
        const endAt = sess.audio.startAt + sess.duration + 0.16;
        tailMs = Math.max(90, Math.min(1200, Math.round((endAt - sess.clock.currentTime) * 1000)));
      }
      sess.tailTimer = setTimeout(() => stopRecorder(sess), tailMs);
      return;
    }
    sess.timer = setTimeout(() => pump(sess), 4);
  }

  function beginRecording(sess) {
    if (sess.settled || sess.cancelled) return;
    try {
      sess.rec.start(200);
      sess.started = true;
    } catch (e) {
      fail(sess, e);
      return;
    }
    sess.perfBase = performance.now();
    pump(sess);
  }

  function exportVideo(cfg) {
    return new Promise((resolve, reject) => {
      if (current) {
        reject(new Error('已有导出任务正在进行'));
        return;
      }
      if (!cfg || !cfg.canvas || typeof cfg.renderFrame !== 'function') {
        reject(new Error('导出参数不完整：缺少画布或渲染函数'));
        return;
      }
      if (!isSupported()) {
        reject(new Error('当前浏览器不支持画布流与 MediaRecorder 视频导出'));
        return;
      }
      const canvas = cfg.canvas;
      const duration = clamp(Number(cfg.duration) || 6, 0.5, 120);
      const fps = clamp(Number(cfg.fps) || EXPORT_FPS, 1, 60);
      const totalFrames = Math.max(1, Math.round(duration * fps));
      const mime = pickMime();

      let canvasStream = null;
      let vTrack = null;
      try {
        canvasStream = canvas.captureStream(0);
        vTrack = canvasStream.getVideoTracks()[0];
      } catch (e1) {
        reject(new Error('无法从画布创建视频采集流：' + (e1.message || e1)));
        return;
      }
      if (!vTrack || typeof vTrack.requestFrame !== 'function') {
        try {
          if (vTrack) vTrack.stop();
        } catch (e2) {
          /* ignore */
        }
        reject(new Error('当前浏览器不支持逐帧 requestFrame 采集'));
        return;
      }

      let audio = null;
      let audioError = '';
      try {
        if (cfg.audio !== false && DM.Audio && typeof DM.Audio.createExportAudio === 'function') {
          audio = DM.Audio.createExportAudio({
            duration,
            markers: cfg.markers || {},
            volume: cfg.volume,
            bgmEnabled: cfg.bgmEnabled,
            sfxEnabled: cfg.sfxEnabled,
          });
        }
      } catch (e3) {
        audioError = e3 && e3.message ? e3.message : String(e3);
        audio = null;
      }

      const stream = new MediaStream();
      stream.addTrack(vTrack);
      if (audio && audio.stream) {
        audio.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
      }

      let rec = null;
      try {
        const recOpts = {
          videoBitsPerSecond: 6000000,
          audioBitsPerSecond: 128000,
        };
        if (mime) recOpts.mimeType = mime;
        rec = new MediaRecorder(stream, recOpts);
      } catch (e4) {
        try {
          rec = new MediaRecorder(stream);
        } catch (e5) {
          try {
            vTrack.stop();
          } catch (e6) {
            /* ignore */
          }
          if (audio) {
            try {
              audio.stop();
            } catch (e7) {
              /* ignore */
            }
          }
          reject(new Error('MediaRecorder 初始化失败：' + (e5.message || e5)));
          return;
        }
      }

      const clock = audio && DM.Audio && DM.Audio.ensureContext ? DM.Audio.ensureContext() : null;
      const sess = {
        cfg,
        canvas,
        vTrack,
        stream,
        audio,
        audioError,
        clock,
        rec,
        mime: rec.mimeType || mime || 'video/webm',
        chunks: [],
        frameIndex: 0,
        totalFrames,
        fps,
        duration,
        startedAt: performance.now(),
        renderStart: 0,
        renderEnd: 0,
        perfBase: 0,
        cancelled: false,
        settled: false,
        started: false,
        timer: 0,
        tailTimer: 0,
        resolve,
        reject,
      };
      current = sess;
      stats.runs++;

      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) sess.chunks.push(ev.data);
      };
      rec.onerror = (ev) => {
        const err = ev && ev.error ? ev.error : new Error('MediaRecorder 编码错误');
        fail(sess, err);
      };
      rec.onstop = () => {
        if (sess.settled) return;
        if (sess.cancelled) settleCancel(sess);
        else finishSuccess(sess);
      };

      /* Deterministic first frame + pre-roll so the recorder never sees an empty track. */
      try {
        requestFrame(sess, 0);
      } catch (e8) {
        fail(sess, e8);
        return;
      }
      report(sess, false);

      let leadMs = 24;
      if (clock && audio) {
        leadMs = Math.max(0, Math.round((audio.startAt - clock.currentTime - 0.025) * 1000));
      }
      sess.timer = setTimeout(() => beginRecording(sess), leadMs);
    });
  }

  function cancel() {
    const sess = current;
    if (!sess || sess.settled || sess.cancelled) return false;
    sess.cancelled = true;
    if (sess.timer) {
      clearTimeout(sess.timer);
      sess.timer = 0;
    }
    if (sess.tailTimer) {
      clearTimeout(sess.tailTimer);
      sess.tailTimer = 0;
    }
    try {
      if (sess.started && sess.rec.state !== 'inactive') sess.rec.stop();
    } catch (e) {
      /* ignore stop failure and settle below */
    }
    settleCancel(sess);
    return true;
  }

  function getState() {
    const sess = current;
    return {
      supported: isSupported(),
      active: !!sess,
      frames: sess ? sess.frameIndex : 0,
      totalFrames: sess ? sess.totalFrames : 0,
      fps: sess ? sess.fps : EXPORT_FPS,
      duration: sess ? sess.duration : 0,
      started: sess ? sess.started : false,
      stats: { runs: stats.runs, completed: stats.completed, cancelled: stats.cancelled, failed: stats.failed },
    };
  }

  return {
    FPS: EXPORT_FPS,
    isSupported,
    pickMime,
    exportVideo,
    cancel,
    getState,
  };
})();

DM.Exporter = DMExporter;