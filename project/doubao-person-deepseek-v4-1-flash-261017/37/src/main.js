/* ============================================================================
 * CyberPinball — bootstrap, input bindings (keyboard + mouse + touch) and
 * deterministic debug/test API.
 *
 * Optional modules are picked up automatically when present in the bundle:
 *   window.CyberAudio.Engine   — Web Audio synth engine        (Phase 3)
 *   window.CyberEffects.create — particles / floating scores   (Phase 4)
 *   window.CyberRenderer.create— full neon canvas renderer     (Phase 4)
 * ========================================================================== */
(function () {
  'use strict';

  var root = window;
  var VERSION = '1.0.0';
  var PHASE = 6;
  var STEP = 1 / 60;
  var W = 720, H = 1280;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var P = root.CyberPhysics;
  var T = root.CyberTable;
  var G = root.CyberGame;

  var bridgeErrors = [];
  function noteError(where, err) {
    var msg = where + ': ' + (err && err.message ? err.message : String(err));
    bridgeErrors.push(msg);
    if (bridgeErrors.length > 12) bridgeErrors.shift();
    if (root.console && console.error) console.error('[CyberPinball] ' + msg);
  }

  var table = T.createTable();
  var ui = table.ui;

  /* ---- optional audio engine (created lazily with feature detect) ---- */
  var audio = null;
  if (root.CyberAudio && root.CyberAudio.Engine) {
    try { audio = new root.CyberAudio.Engine(); } catch (err) { noteError('audio init', err); audio = null; }
  }

  var effects = null;
  var renderer = null;

  function dispatchEvent(evt) {
    if (audio && typeof audio.onGameEvent === 'function') {
      try { audio.onGameEvent(evt); } catch (err) { noteError('audio event ' + evt.type, err); }
    }
    if (effects && typeof effects.onGameEvent === 'function') {
      try { effects.onGameEvent(evt); } catch (err) { noteError('effects event ' + evt.type, err); }
    }
    if (renderer && typeof renderer.onGameEvent === 'function') {
      try { renderer.onGameEvent(evt); } catch (err) { noteError('renderer event ' + evt.type, err); }
    }
  }

  function onCharge(charge) {
    if (audio && typeof audio.onCharge === 'function') {
      try { audio.onCharge(charge); } catch (err) { /* throttle: only note once */ if (bridgeErrors.length < 4) noteError('audio charge', err); }
    }
  }

  var game = new G.Game({ table: table, onEvent: dispatchEvent, onCharge: onCharge });

  if (root.CyberEffects && typeof root.CyberEffects.create === 'function') {
    try { effects = root.CyberEffects.create(game, table); } catch (err) { noteError('effects init', err); effects = null; }
  }
  if (root.CyberRenderer && typeof root.CyberRenderer.create === 'function') {
    try { renderer = root.CyberRenderer.create(canvas, ctx, game, { effects: effects, audio: audio, table: table }); }
    catch (err) { noteError('renderer init', err); renderer = null; }
  }

  /* ======================================================================
   * Rendering
   * ==================================================================== */
  function fallbackRender() {
    var snap = game.getSnapshot();
    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0a0520');
    bg.addColorStop(0.55, '#05030c');
    bg.addColorStop(1, '#090417');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.lineWidth = 2;
    var cols = game.colliderList;
    for (var i = 0; i < cols.length; i++) {
      var c = cols[i];
      if (!c.enabled) continue;
      var col = '#22f3ff';
      if (c.tag === 'sling') col = '#ff2bd6';
      else if (c.tag === 'bumper') col = '#b06bff';
      else if (c.tag === 'target') col = '#ffd23f';
      else if (c.tag === 'gate') col = '#ff4d6d';
      else if (c.tag === 'divider' || c.tag === 'post') col = '#7f8cff';
      ctx.strokeStyle = col;
      ctx.fillStyle = col;
      if (c.type === 'segment') {
        ctx.beginPath(); ctx.moveTo(c.ax, c.ay); ctx.lineTo(c.bx, c.by); ctx.stroke();
      } else if (c.type === 'circle') {
        ctx.beginPath(); ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2); ctx.stroke();
      } else if (c.type === 'arc') {
        ctx.beginPath(); ctx.arc(c.cx, c.cy, c.radius, c.a0, c.a1); ctx.stroke();
      } else if (c.type === 'aabb') {
        ctx.strokeRect(c.x1, c.y1, c.x2 - c.x1, c.y2 - c.y1);
      }
    }
    // flippers
    ['left', 'right'].forEach(function (side) {
      var f = game.flippers[side];
      var ex = f.px + Math.cos(f.angle) * f.length, ey = f.py + Math.sin(f.angle) * f.length;
      ctx.strokeStyle = '#fff35c';
      ctx.lineWidth = f.radius * 2;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(f.px, f.py); ctx.lineTo(ex, ey); ctx.stroke();
    });
    // bumpers flash fill
    for (var bi = 0; bi < game.bumpers.length; bi++) {
      var b = game.bumpers[bi];
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + b.flash * 6, 0, Math.PI * 2);
      ctx.strokeStyle = b.color; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.restore();

    // balls
    for (var k = 0; k < snap.activeBalls.length; k++) {
      var ball = snap.activeBalls[k];
      ctx.save();
      ctx.shadowColor = '#7df9ff'; ctx.shadowBlur = 22;
      var g = ctx.createRadialGradient(ball.x - 4, ball.y - 4, 1, ball.x, ball.y, ball.r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, '#cfe9ff'); g.addColorStop(1, '#5b6b8c');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // HUD text
    ctx.save();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#22f3ff';
    ctx.shadowColor = '#22f3ff'; ctx.shadowBlur = 14;
    ctx.font = '700 34px "Bahnschrift", "Segoe UI", sans-serif';
    ctx.fillText('SCORE ' + snap.score, 30, 56);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff2bd6'; ctx.shadowColor = '#ff2bd6';
    ctx.font = '600 20px "Bahnschrift", "Segoe UI", sans-serif';
    ctx.fillText('HI ' + snap.highScore + '  ·  BALLS ' + snap.ballsLeft + '  ·  x' + snap.multiplier, 600, 52);
    ctx.textAlign = 'left';
    ctx.shadowBlur = 8;
    ctx.fillStyle = 'rgba(233,248,255,0.8)';
    ctx.font = '500 18px "Bahnschrift", "Segoe UI", sans-serif';
    ctx.fillText('MODE ' + snap.mode + '  ·  COMBO ' + snap.combo + '  ·  PHASE ' + PHASE, 30, 1262);
    if (snap.mode === 'gameover') {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff2bd6'; ctx.shadowColor = '#ff2bd6'; ctx.shadowBlur = 26;
      ctx.font = '800 54px "Bahnschrift", "Segoe UI", sans-serif';
      ctx.fillText('GAME OVER', W / 2, H / 2 - 40);
      ctx.fillStyle = '#e9f8ff'; ctx.shadowColor = '#22f3ff'; ctx.shadowBlur = 14;
      ctx.font = '600 26px "Bahnschrift", "Segoe UI", sans-serif';
      ctx.fillText('SCORE ' + snap.score + '  ·  ENTER / TAP TO RESTART', W / 2, H / 2 + 20);
    }
    ctx.restore();
  }

  function renderOnce() {
    if (renderer && typeof renderer.render === 'function') {
      try { renderer.render(game); return; } catch (err) { if (!renderOnce._err) { renderOnce._err = true; noteError('render', err); } }
    }
    fallbackRender();
  }

  function stepOnce() {
    game.step(STEP);
    if (effects && typeof effects.update === 'function') {
      try { effects.update(STEP); } catch (err) { if (!stepOnce._err) { stepOnce._err = true; noteError('effects update', err); } }
    }
  }

  /* ======================================================================
   * Audio unlock / mute helpers
   * ==================================================================== */
  function unlockAudio() {
    if (audio && typeof audio.unlock === 'function') {
      try { audio.unlock(); } catch (err) { noteError('audio unlock', err); }
    }
  }
  function toggleMute() {
    unlockAudio();
    if (!audio) return true;
    try {
      if (typeof audio.toggleMute === 'function') audio.toggleMute();
      else if (typeof audio.setMuted === 'function') audio.setMuted(!audio.isMuted);
    } catch (err) { noteError('audio mute', err); }
    return !!(audio && audio.isMuted);
  }

  /* ======================================================================
   * Input: keyboard + pointer (mouse / multi-touch)
   * ==================================================================== */
  var input = {
    keyLeft: false, keyRight: false, keyPlunger: false,
    pointers: typeof Map !== 'undefined' ? new Map() : null,
    flipperLeft: false, flipperRight: false, plungerDown: false
  };
  if (!input.pointers) {
    // extremely defensive fallback (Map is always present in modern browsers)
    input.pointerList = [];
    input.pointers = {
      set: function (id, v) { this._list = this._list || []; var f = this._list.find(function (x) { return x.id === id; }); if (f) f.v = v; else this._list.push({ id: id, v: v }); },
      get: function (id) { var f = (this._list || []).find(function (x) { return x.id === id; }); return f ? f.v : undefined; },
      has: function (id) { return !!(this._list || []).find(function (x) { return x.id === id; }); },
      delete: function (id) { this._list = (this._list || []).filter(function (x) { return x.id !== id; }); },
      clear: function () { this._list = []; },
      get size() { return (this._list || []).length; },
      forEach: function (fn) { (this._list || []).forEach(function (x) { fn(x.v, x.id); }); }
    };
  }

  function pointerKinds() {
    var out = { left: false, right: false, plunger: false };
    input.pointers.forEach(function (rec) {
      if (rec.kind === 'plunger') out.plunger = true;
      else if (rec.side === 'left') out.left = true;
      else if (rec.side === 'right') out.right = true;
    });
    return out;
  }

  function syncFlippers() {
    var pk = pointerKinds();
    var wantL = input.keyLeft || pk.left;
    var wantR = input.keyRight || pk.right;
    if (wantL !== input.flipperLeft) {
      input.flipperLeft = wantL;
      game.setFlipper('left', wantL);
    }
    if (wantR !== input.flipperRight) {
      input.flipperRight = wantR;
      game.setFlipper('right', wantR);
    }
  }

  function syncPlunger() {
    var pk = pointerKinds();
    var want = input.keyPlunger || pk.plunger;
    if (want && !input.plungerDown) {
      input.plungerDown = true;
      game.pressPlunger();
    } else if (!want && input.plungerDown) {
      input.plungerDown = false;
      game.releasePlunger();
    }
  }

  function releaseAllInputs(cancel) {
    input.keyLeft = false;
    input.keyRight = false;
    input.keyPlunger = false;
    input.pointers.clear();
    syncFlippers();
    if (input.plungerDown) {
      input.plungerDown = false;
      if (cancel && typeof game.cancelPlunger === 'function') game.cancelPlunger();
      else game.releasePlunger();
    }
  }

  function restartGame() {
    unlockAudio();
    input.flipperLeft = false;
    input.flipperRight = false;
    input.plungerDown = false;
    input.keyPlunger = false;
    input.pointers.clear();
    if (audio && typeof audio.silence === 'function') { try { audio.silence(); } catch (err) { noteError('audio silence', err); } }
    game.restart();
    if (effects && typeof effects.clear === 'function') { try { effects.clear(); } catch (err) { noteError('effects clear', err); } }
    syncFlippers();
  }

  var LEFT_CODES = { KeyA: 1, ArrowLeft: 1, ShiftLeft: 1 };
  var RIGHT_CODES = { KeyD: 1, ArrowRight: 1, ShiftRight: 1 };
  var PLUNGER_CODES = { Space: 1, ArrowDown: 1 };

  function onKeyDown(e) {
    var code = e.code;
    var handled = LEFT_CODES[code] || RIGHT_CODES[code] || PLUNGER_CODES[code] || code === 'KeyZ' || code === 'KeyM' || code === 'Enter';
    if (!handled) return;
    e.preventDefault();
    unlockAudio();
    if (e.repeat) return;

    if (LEFT_CODES[code]) {
      input.keyLeft = true; syncFlippers();
    } else if (RIGHT_CODES[code]) {
      input.keyRight = true; syncFlippers();
    } else if (PLUNGER_CODES[code]) {
      if (game.mode === 'gameover') {
        restartGame();
      } else {
        input.keyPlunger = true; syncPlunger();
      }
    } else if (code === 'KeyZ') {
      game.nudge();
    } else if (code === 'KeyM') {
      toggleMute();
    } else if (code === 'Enter') {
      if (game.mode === 'gameover') restartGame();
    }
  }

  function onKeyUp(e) {
    var code = e.code;
    if (!(LEFT_CODES[code] || RIGHT_CODES[code] || PLUNGER_CODES[code])) return;
    e.preventDefault();
    if (LEFT_CODES[code]) { input.keyLeft = false; syncFlippers(); }
    else if (RIGHT_CODES[code]) { input.keyRight = false; syncFlippers(); }
    else if (PLUNGER_CODES[code]) { input.keyPlunger = false; syncPlunger(); }
  }

  function canvasPoint(e) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) / Math.max(1, rect.width) * W,
      y: (e.clientY - rect.top) / Math.max(1, rect.height) * H
    };
  }

  function inRect(p, r) {
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }

  function onPointerDown(e) {
    e.preventDefault();
    unlockAudio();
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    var p = canvasPoint(e);
    if (inRect(p, ui.mute)) { toggleMute(); renderOnce(); return; }
    if (inRect(p, ui.nudge)) { game.nudge(); return; }
    if (game.mode === 'gameover') { restartGame(); renderOnce(); return; }
    // Serve: hold anywhere on the right half (or the launch lane) to charge the plunger.
    if (game.mode === 'serve' && p.x >= 360) {
      input.pointers.set(e.pointerId, { kind: 'plunger' });
      syncPlunger();
      return;
    }
    input.pointers.set(e.pointerId, { kind: 'flipper', side: p.x < 360 ? 'left' : 'right' });
    syncFlippers();
  }

  function onPointerEnd(e) {
    if (!input.pointers.has(e.pointerId)) return;
    e.preventDefault();
    input.pointers.delete(e.pointerId);
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    syncFlippers();
    syncPlunger();
  }

  root.addEventListener('keydown', onKeyDown, { passive: false });
  root.addEventListener('keyup', onKeyUp, { passive: false });
  root.addEventListener('blur', function () { releaseAllInputs(true); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) releaseAllInputs(true);
  });
  canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
  canvas.addEventListener('pointermove', function (e) { if (e.cancelable) e.preventDefault(); }, { passive: false });
  canvas.addEventListener('pointerup', onPointerEnd, { passive: false });
  canvas.addEventListener('pointercancel', onPointerEnd, { passive: false });
  canvas.addEventListener('lostpointercapture', onPointerEnd, { passive: false });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ======================================================================
   * Fixed-timestep loop (60 Hz logic) + deterministic debug advance
   * ==================================================================== */
  var autoLoop = true;
  var lastTs = 0;
  var acc = 0;

  function frame(ts) {
    root.requestAnimationFrame(frame);
    if (!autoLoop) { lastTs = ts; acc = 0; return; }
    if (!lastTs) lastTs = ts;
    var dt = (ts - lastTs) / 1000;
    lastTs = ts;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    acc += dt;
    var n = 0;
    while (acc >= STEP && n < 8) {
      stepOnce();
      acc -= STEP;
      n++;
    }
    if (acc > STEP) acc = 0;
    renderOnce();
  }

  function advance(seconds) {
    var frames = Math.max(0, Math.round((seconds || 0) / STEP));
    for (var i = 0; i < frames; i++) stepOnce();
    renderOnce();
    return api.snapshot();
  }

  function advanceFrames(frames) {
    frames = Math.max(0, Math.round(frames || 0));
    for (var i = 0; i < frames; i++) stepOnce();
    renderOnce();
    return api.snapshot();
  }

  function setAutoLoop(v) {
    autoLoop = !!v;
    lastTs = 0;
    acc = 0;
    return autoLoop;
  }

  /* ======================================================================
   * Public debug/test API
   * ==================================================================== */
  var api = {
    phase: PHASE,
    version: VERSION,
    game: game,
    table: table,
    physics: P,
    renderer: renderer,
    audio: audio,
    effects: effects,
    ui: ui,
    get autoLoop() { return autoLoop; },
    setAutoLoop: setAutoLoop,
    advance: advance,
    advanceFrames: advanceFrames,
    renderOnce: renderOnce,
    restart: function () { restartGame(); renderOnce(); return api.snapshot(); },
    toggleMute: toggleMute,
    nudge: function () { return game.nudge(); },
    canvasPoint: canvasPoint,
    snapshot: function () {
      var snap = game.getSnapshot();
      snap.phase = PHASE;
      snap.version = VERSION;
      snap.autoLoop = autoLoop;
      snap.canvas = { width: canvas.width, height: canvas.height };
      snap.ui = ui;
      snap.input = {
        left: input.flipperLeft, right: input.flipperRight, plunger: input.plungerDown,
        keyLeft: input.keyLeft, keyRight: input.keyRight, keyPlunger: input.keyPlunger,
        pointers: input.pointers.size
      };
      snap.audio = audio ? {
        available: true,
        unlocked: !!audio.unlocked,
        muted: !!audio.isMuted,
        ctxState: audio.ctx ? audio.ctx.state : 'none',
        masterGain: audio.master ? Math.round(audio.master.gain.value * 10000) / 10000 : null,
        stats: {
          sounds: audio.stats.sounds,
          eventSounds: audio.stats.eventSounds,
          chargeStarts: audio.stats.chargeStarts,
          errors: audio.stats.errors
        }
      } : { available: false };
      snap.effects = effects ? {
        available: true,
        particles: effects.particles ? effects.particles.length : 0,
        rings: effects.rings ? effects.rings.length : 0,
        floaters: effects.floaters ? effects.floaters.length : 0,
        flashes: effects.flashes ? effects.flashes.length : 0,
        trails: effects.trails ? Object.keys(effects.trails).length : 0,
        shake: effects.shake ? Math.round(effects.shake * 1000) / 1000 : 0,
        stats: effects.stats ? {
          bursts: effects.stats.bursts,
          particlesSpawned: effects.stats.particlesSpawned,
          floatersSpawned: effects.stats.floatersSpawned,
          ringsSpawned: effects.stats.ringsSpawned
        } : null
      } : { available: false };
      snap.renderer = renderer ? {
        available: true,
        staticBuilt: !!renderer._built,
        isFallback: false
      } : { available: false, isFallback: true };
      snap.bridgeErrors = bridgeErrors.slice(-6);
      return snap;
    }
  };

  root.__CYBER_PINBALL__ = api;

  // Kick off loop & first paint
  renderOnce();
  root.requestAnimationFrame(frame);
})();