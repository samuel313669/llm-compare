'use strict';
/* ==========================================================================
 * ThreeBody Orbit — 05-app.js
 * 应用状态机：双世界孪生积分、结构事件、相机/参考系补间、交互（弹弓拖拽、
 * 聚焦、缩放平移、拉格朗日点投放）、HUD 与迷你折线图。
 * ========================================================================== */
(function () {
  const G = TB.G;
  const $ = function (id) { return document.getElementById(id); };
  const SPEED_MIN = 0.1, SPEED_MAX = 10;
  const LAUNCH_K = 1.9, LAUNCH_VMAX = 4.0, PRED_T = 2.4, PRED_STEPS = 200;
  const MAX_TRACERS = 700;
  const MERGE_K_DEFAULT = 0.55;

  const TEMPS = [
    { name: '冰蓝巨星', col: [150, 214, 255], hue: 205 },
    { name: '炽白恒星', col: [238, 244, 255], hue: 220 },
    { name: '金色黄矮星', col: [255, 196, 110], hue: 36 },
    { name: '橙红巨星', col: [255, 138, 96], hue: 18 },
    { name: '玫红脉冲星', col: [255, 138, 196], hue: 330 }
  ];
  const SCENE_VREF = { figure8: 1.45, trojan: 1.15, chaos: 2.4, galaxy: 1.9, slingshot: 1.9, cluster: 1.15, roche: 1.0 };

  const SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  function sup(n) { return String(n).split('').map(function (ch) { return SUP[ch] || ch; }).join(''); }
  function fmtSci(x) {
    if (x === undefined || x === null || !isFinite(x)) return '—';
    if (x === 0) return '0';
    if (x < 1e-16) return '<1×10⁻¹⁶';
    if (x >= 1e6) return '≥1×10⁶';
    const e = Math.floor(Math.log10(x));
    let m = x / Math.pow(10, e);
    if (m >= 9.995) { m /= 10; }
    const ee = e + (m >= 9.995 ? 0 : 0);
    if (e === 0) return m.toFixed(1);
    return m.toFixed(1) + '×10' + sup(e);
  }
  function fmtN(v, d) {
    if (v === undefined || v === null || !isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a !== 0 && (a >= 1e5 || a < 1e-3)) return (v < 0 ? '−' : '') + fmtSci(a);
    return (v < 0 ? '−' : '') + a.toFixed(d === undefined ? 3 : d);
  }

  /* ------------------------------------------------------------------ 状态 */
  const S = {
    canvas: null, ctx: null, stage: null, els: {},
    W: 0, H: 0, dpr: 1, canvasDpr: 0,
    cx: 0, cy: 0, freeL: 0, freeR: 0, freeT: 0, freeB: 0, freeW: 0, freeH: 0,
    zoom: 100, panX: 0, panY: 0, half: 1.3, userZoom: 1,
    blend: 0, blendTween: null, camTween: null, frameMode: 'inertial',
    worlds: [], active: 0, scene: null, sceneId: '', clusterSeed: 62,
    softening: 0, speedMul: 1, paused: false, time: 0, now: 0, fps: 60,
    pair: null, lagrange: null, lHits: [], hoverL: null, pendingPopup: null,
    hoverBodyId: null, focusId: null, popup: null,
    toggles: { trails: true, vectors: false, contours: true, stars: true, sound: false },
    launch: { mass: 0.08, radius: 0.035, temp: 2, col: [255, 196, 110], hue: 36 },
    drag: null, down: null, mouse: { x: -1, y: -1, inside: false },
    fx: [], vRef: 1.4, counters: { merges: 0, bursts: 0, launches: 0, deploys: 0 },
    substeps: 1, stepCount: 0, widthMode: 'desktop'
  };

  const audio = new TB.AudioEngine();

  function activeWorld() { return S.worlds[S.active]; }
  function twinWorld() { return S.worlds[1 - S.active]; }
  function eps2Now() { return S.softening * S.softening; }

  /* ------------------------------------------------------------------ 世界创建 */
  function cloneBody(b) {
    const c = Object.assign({}, b);
    c.col = b.col ? b.col.slice() : [255, 255, 255];
    c.trail = [];
    c._ts = 0;
    c._pulse = 0;
    c.dead = false;
    return c;
  }

  function prune(w) {
    w.bodies = w.bodies.filter(function (b) { return !b.dead; });
    const m = new Map();
    for (const b of w.bodies) m.set(b.id, b);
    w.byId = m;
  }

  function makeWorld(integrator, scene) {
    const bodies = scene.bodies.map(cloneBody);
    const w = {
      integrator: integrator, bodies: bodies, byId: new Map(), time: 0, substeps: 1,
      diag: null, ref: null, drift: { dE: 0, dL: 0, absDE: 0, absDL: 0 },
      hist: { e: [], l: [] }, histTick: 0, assist: null, roche: null, diverged: false
    };
    for (const b of bodies) w.byId.set(b.id, b);
    const d = TB.diagnostics(bodies, G, eps2Now());
    w.diag = d; w.ref = TB.makeReference(d);
    return w;
  }

  function resetRefs() {
    const eps2 = eps2Now();
    for (const w of S.worlds) {
      w.diag = TB.diagnostics(w.bodies, G, eps2);
      w.ref = TB.makeReference(w.diag);
      w.drift = TB.drifts(w.diag, w.ref);
      w.hist.e = []; w.hist.l = []; w.histTick = 0;
    }
    TBR.heat.key = '';
  }

  /* ------------------------------------------------------------------ 场景加载 */
  function loadScene(id, opts) {
    opts = opts || {};
    TB.resetIds();
    const scene = TB.buildScene(id, opts);
    S.scene = scene; S.sceneId = scene.id;
    if (scene.seed !== undefined) { S.clusterSeed = scene.seed; }
    S.softening = scene.softening;
    S.speedMul = scene.speed;
    S.vRef = SCENE_VREF[scene.id] || 1.4;
    S.worlds = [makeWorld(TB.VERLET, scene), makeWorld(TB.RK4, scene)];
    S.active = 0;
    S.frameMode = scene.frame === 'rotating' ? 'rotating' : 'inertial';
    S.blend = S.frameMode === 'rotating' ? 1 : 0;
    S.blendTween = null; S.camTween = null;
    const v = S.frameMode === 'rotating' ? scene.viewRotating : scene.viewInertial;
    S.panX = v.pan[0]; S.panY = v.pan[1]; S.half = v.half; S.userZoom = 1;
    S.time = 0; S.stepCount = 0; S.paused = false;
    S.focusId = null; S.hoverBodyId = null; S.hoverL = null; S.popup = null; S.pendingPopup = null;
    S.drag = null; S.down = null; S.fx = [];
    S.counters = { merges: 0, bursts: 0, launches: 0, deploys: 0 };
    S.pair = null; S.lagrange = null; S.lHits = [];
    TBR.heat.key = '';
    TBR.sprites.clear && TBR.sprites.clear();
    hidePopup();
    refreshFrame();
    syncSceneUI();
    layout();
    if (id === 'roche') toast('已进入洛希潮汐实验：高偏心冰卫星正坠向主星，注意橙色警戒圈', 'warn');
    else toast('已载入：' + scene.name);
  }

  function resetScene() {
    const seedOpt = S.sceneId === 'cluster' ? { seed: S.clusterSeed } : {};
    const wasPaused = S.paused;
    loadScene(S.sceneId, seedOpt);
    /* 重置保留暂停状态：暂停中重置后仍停在初始态，方便逐步检查 */
    if (wasPaused) setPaused(true);
  }

  /* ------------------------------------------------------------------ 帧 / 相机 */
  function refreshFrame() {
    const w = activeWorld();
    if (!w) return;
    S.pair = TB.pairFrame(w.bodies);
    if (S.pair) S.lagrange = TB.solveLagrange(S.pair.M1, S.pair.M2, S.pair.a, G);
    else S.lagrange = null;
  }

  function baseZoom(half) { return Math.min(S.freeW, S.freeH) * 0.94 / (2 * half); }

  function computeViewport() {
    const wrap = S.stage.getBoundingClientRect();
    const W = S.W, H = S.H;
    let left = 0, right = W, top = 0, bottom = H;
    const narrow = window.innerWidth <= 980 || W <= 980;
    if (!narrow) {
      for (const el of [S.els.panelLeft, S.els.panelRight]) {
        const r = el.getBoundingClientRect();
        if (r.width < 10 || r.height < 10) continue;
        const l = r.left - wrap.left, rt = r.right - wrap.left;
        if (rt <= 6 || l >= W - 6) continue;
        if (el === S.els.panelLeft) left = Math.max(left, rt + 10);
        else right = Math.min(right, l - 10);
      }
    }
    const d = S.els.dock.getBoundingClientRect();
    const dt = d.top - wrap.top;
    if (dt > 60 && dt < H) bottom = Math.min(bottom, dt - 8);
    if (right - left < 240 || bottom - top < 180) { left = 0; right = W; top = 0; bottom = H; }
    S.freeL = left; S.freeR = right; S.freeT = top; S.freeB = bottom;
    S.freeW = right - left; S.freeH = bottom - top;
    S.cx = (left + right) / 2; S.cy = (top + bottom) / 2;
    S.widthMode = narrow ? 'narrow' : 'wide';
  }

  function layout() {
    const r = S.stage.getBoundingClientRect();
    const W = Math.max(320, Math.round(r.width)), H = Math.max(320, Math.round(r.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (S.canvasDpr !== dpr || S.W !== W || S.H !== H) {
      S.canvas.width = Math.round(W * dpr); S.canvas.height = Math.round(H * dpr);
      S.canvas.style.width = W + 'px'; S.canvas.style.height = H + 'px';
      S.W = W; S.H = H; S.dpr = dpr; S.canvasDpr = dpr;
      TBR.buildNebula(W, H);
      TBR.heat.key = '';
    }
    document.documentElement.style.setProperty('--dockh', (S.els.dock.offsetHeight || 110) + 'px');
    computeViewport();
    S.zoom = baseZoom(S.half) * S.userZoom;
    if (S.popup) positionPopup();
  }

  function easeInOut(t) { t = TB.clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function startCamTween(to, dur) {
    S.camTween = { t0: S.now, dur: dur || 900, from: { panX: S.panX, panY: S.panY, half: S.half, userZoom: S.userZoom }, to: to };
  }
  function finishCamTween() {
    if (!S.camTween) return;
    const t = S.camTween.to;
    S.panX = t.panX; S.panY = t.panY; S.half = t.half; S.userZoom = t.userZoom;
    S.camTween = null; S.zoom = baseZoom(S.half) * S.userZoom;
  }
  function updateTweens(now) {
    if (S.camTween) {
      const c = S.camTween;
      const p = easeInOut((now - c.t0) / c.dur);
      S.panX = TB.lerp(c.from.panX, c.to.panX, p);
      S.panY = TB.lerp(c.from.panY, c.to.panY, p);
      S.half = TB.lerp(c.from.half, c.to.half, p);
      S.userZoom = TB.lerp(c.from.userZoom, c.to.userZoom, p);
      if (p >= 1) S.camTween = null;
    }
    if (S.blendTween) {
      const b = S.blendTween;
      const p = (now - b.t0) / b.dur;
      S.blend = TB.lerp(b.from, b.to, TB.smoothstep(p));
      if (p >= 1) { S.blend = b.to; S.blendTween = null; }
    }
  }

  function setFrame(mode, silent) {
    if (mode !== 'inertial' && mode !== 'rotating') return;
    if (S.frameMode === mode && !S.blendTween) return;
    S.frameMode = mode;
    const sc = S.scene;
    const target = mode === 'rotating' ? 1 : 0;
    S.blendTween = { from: S.blend, to: target, t0: S.now, dur: 900 };
    const v = mode === 'rotating' ? sc.viewRotating : sc.viewInertial;
    startCamTween({ panX: v.pan[0], panY: v.pan[1], half: v.half, userZoom: 1 }, 900);
    if (mode === 'inertial') { closePopup(); S.hoverL = null; }
    syncFrameUI();
    if (!silent) {
      if (mode === 'rotating') {
        if (sc.showContours) toast('已切换至共转参考系：有效势 Ω 热力图与等势线已叠加');
        else toast('已切换至共转参考系（随主天体连线旋转）');
      } else toast('已切换至惯性参考系');
    }
  }

  function setIntegrator(kind) {
    const idx = kind === 'rk4' || kind === TB.RK4 ? 1 : 0;
    if (S.active === idx) return;
    S.active = idx;
    S.focusId = null;
    syncIntegratorUI();
    toast('当前积分器：' + (idx === 1 ? 'RK4（四阶龙格-库塔）' : 'Verlet（二阶辛 · 能量有界）'));
  }

  /* ------------------------------------------------------------------ 积分推进 */
  function stepWorld(w, dtFrame, eps2) {
    const n = TB.chooseSubsteps(w.bodies, dtFrame, w.integrator, G, eps2);
    const h = dtFrame / n;
    const isRK = w.integrator === TB.RK4;
    for (let i = 0; i < n; i++) {
      if (isRK) TB.stepRK4(w.bodies, h, G, eps2); else TB.stepVerlet(w.bodies, h, G, eps2);
    }
    w.time += dtFrame; w.substeps = n;
    /* 数值发散防护：仅检查有限质量天体 */
    for (const b of w.bodies) {
      if (b.kind !== 0) continue;
      if (!(isFinite(b.x) && isFinite(b.y) && isFinite(b.vx) && isFinite(b.vy))) { w.diverged = true; break; }
    }
    return n;
  }

  function snapshotBody(b) {
    return { m: b.m, R: b.R, x: b.x, y: b.y, vx: b.vx, vy: b.vy, col: b.col.slice(), glow: b.glow, hue: b.hue, trailMax: b.trailMax, name: b.name };
  }

  function mirrorEvents(tw, evs) {
    for (const ev of evs) {
      if (ev.type === 'merge') {
        const k = tw.byId.get(ev.keepId), g = tw.byId.get(ev.goneId);
        if (k) {
          const s = ev.snap;
          k.m = s.m; k.R = s.R; k.x = s.x; k.y = s.y; k.vx = s.vx; k.vy = s.vy;
          k.col = s.col.slice(); k.glow = s.glow; k.hue = s.hue; k.trailMax = s.trailMax; k.name = s.name;
          k._pulse = S.now;
        }
        if (g) g.dead = true;
      } else if (ev.type === 'burst') {
        const s = tw.byId.get(ev.removeId); if (s) s.dead = true;
        for (const fr of ev.frags) {
          const c = cloneBody(fr); tw.bodies.push(c); tw.byId.set(c.id, c);
        }
      } else if (ev.type === 'remove') {
        for (const id of ev.ids) { const b = tw.byId.get(id); if (b) b.dead = true; }
      } else if (ev.type === 'inject') {
        const c = cloneBody(ev.body); tw.bodies.push(c); tw.byId.set(c.id, c);
      }
    }
    prune(tw);
  }

  function disrupt(w, B, s, d, dR) {
    const rng = TB.rng((((w.time * 9973) | 0) ^ (s.id * 7919) ^ 0x9e3779b9) >>> 0);
    const ex = (s.x - B.x) / d, ey = (s.y - B.y) / d, tx = -ey, ty = ex;
    const rvx = s.vx - B.vx, rvy = s.vy - B.vy; const v0 = Math.hypot(rvx, rvy) || 0.4;
    const cols = [[255, 208, 132], [255, 176, 96], [255, 140, 82], [255, 226, 176], [255, 112, 92]];
    const frags = []; const N = 52; const life = w.time;
    for (let k = 0; k < N; k++) {
      const f = -1 + 2 * (k + 0.5) / N + (rng() - 0.5) * 0.06;
      const along = f * s.R * 3.0 + TB.gauss(rng) * s.R * 0.22;
      const across = TB.gauss(rng) * s.R * 0.36;
      const x = s.x + tx * along + ex * across;
      const y = s.y + ty * along + ey * across;
      const dvT = v0 * 0.16 * f;
      const dvR = v0 * (-0.055 * (0.45 - f));
      const vx = s.vx + tx * dvT + ex * dvR + TB.gauss(rng) * 0.012 * v0;
      const vy = s.vy + ty * dvT + ey * dvR + TB.gauss(rng) * 0.012 * v0;
      const col = cols[Math.floor(rng() * cols.length)];
      const fr = TB.makeBody({
        kind: 1, tag: 'frag', name: '', x: x, y: y, vx: vx, vy: vy, m: 0,
        R: 0.007 + rng() * 0.011, col: col.slice(), hue: 16 + rng() * 22, fixedHue: 16 + rng() * 22,
        glow: 0.95 + rng() * 0.55, trailMax: 42, trailSample: 2, tidal: 0,
        expire: life + 55 + rng() * 25, seedPhase: rng() * TB.TAU
      });
      fr.trail = [];
      fr.parentId = B.id;
      frags.push(fr);
    }
    s.dead = true;
    for (const fr of frags) { w.bodies.push(fr); w.byId.set(fr.id, fr); }
    TBR.spawnFX(S, 'burst', s.x, s.y, [255, 156, 90], 1.3);
    audio.crackle(1.0);
    toast('潮汐瓦解：' + (s.name || '卫星') + ' 穿越洛希极限（d = ' + d.toFixed(4) + ' < d_R = ' + dR.toFixed(4) + '），撕成 ' + N + ' 块碎片', 'warn');
    S.counters.bursts++;
    return { type: 'burst', removeId: s.id, frags: frags, x: s.x, y: s.y };
  }

  function detectEvents(w) {
    const evs = []; let needReset = false;
    const mergeK = S.scene.mergeK !== undefined ? S.scene.mergeK : MERGE_K_DEFAULT;
    /* 1) 并合（有限质量天体） */
    let merged = true;
    while (merged) {
      merged = false;
      const bodies = w.bodies;
      for (let i = 0; i < bodies.length && !merged; i++) {
        const A = bodies[i]; if (A.kind !== 0 || A.dead) continue;
        for (let j = i + 1; j < bodies.length; j++) {
          const B = bodies[j]; if (B.kind !== 0 || B.dead) continue;
          const dx = B.x - A.x, dy = B.y - A.y; const lim = (A.R + B.R) * mergeK;
          if (dx * dx + dy * dy >= lim * lim) continue;
          const keep = B.m > A.m ? B : A, gone = B.m > A.m ? A : B;
          const M = keep.m + gone.m; const wa = keep.m / M, wb = gone.m / M;
          keep.x = wa * keep.x + wb * gone.x; keep.y = wa * keep.y + wb * gone.y;
          keep.vx = wa * keep.vx + wb * gone.vx; keep.vy = wa * keep.vy + wb * gone.vy;
          keep.R = Math.cbrt(keep.R * keep.R * keep.R + gone.R * gone.R * gone.R);
          keep.col = [
            Math.round(wa * keep.col[0] + wb * gone.col[0]),
            Math.round(wa * keep.col[1] + wb * gone.col[1]),
            Math.round(wa * keep.col[2] + wb * gone.col[2])
          ];
          keep.hue = wa * keep.hue + wb * gone.hue;
          keep.glow = Math.max(keep.glow || 1, gone.glow || 1);
          keep.m = M; keep.trailMax = Math.max(keep.trailMax || 0, gone.trailMax || 0);
          keep._pulse = S.now;
          if (!/并合/.test(keep.name)) keep.name = '并合体 ' + keep.name;
          gone.dead = true;
          TBR.spawnFX(S, 'merge', keep.x, keep.y, keep.col, 0.85 + Math.min(0.7, M * 0.5));
          audio.boom(0.6 + Math.min(0.6, M));
          toast('并合：' + (gone.name || '天体') + ' 并入 ' + keep.name + '（M = ' + M.toFixed(3) + '，动量与质心守恒）', 'warn');
          evs.push({ type: 'merge', keepId: keep.id, goneId: gone.id, snap: snapshotBody(keep) });
          S.counters.merges++; needReset = true; merged = true; break;
        }
      }
      if (merged) prune(w);
    }
    /* 2) 潮汐瓦解（tidal>0 的松散天体，质量须远小于主天体） */
    const snap = w.bodies.slice();
    let burstAny = false;
    for (const s of snap) {
      if (s.kind !== 0 || s.dead || !(s.tidal > 0)) continue;
      for (const B of snap) {
        if (B === s || B.kind !== 0 || B.dead) continue;
        if (!(B.m > s.m / 0.35)) continue;
        const dx = s.x - B.x, dy = s.y - B.y; const d = Math.hypot(dx, dy); const dR = TB.rocheLimit(B, s);
        if (d < dR) {
          const ev = disrupt(w, B, s, d, dR);
          evs.push(ev); needReset = true; burstAny = true; break;
        }
      }
    }
    if (burstAny) prune(w);
    /* 3) 示踪粒子：到期 / 被天体吸收 / 逃逸 */
    const ids = []; const flashes = [];
    const bodies = w.bodies;
    for (const b of bodies) {
      if (b.kind !== 1 || b.dead) continue;
      let dead = false;
      if (b.expire > 0 && w.time > b.expire) dead = true;
      if (!dead) {
        for (const B of bodies) {
          if (B.kind !== 0 || B.dead) continue;
          const rr = B.R * (b.tag === 'frag' ? 1.3 : 0.8);
          const dx = b.x - B.x, dy = b.y - B.y;
          if (dx * dx + dy * dy < rr * rr) { dead = true; if (flashes.length < 4) flashes.push({ x: b.x, y: b.y, col: b.col }); break; }
        }
      }
      if (!dead && b.x * b.x + b.y * b.y > 14400) dead = true;
      if (dead) { b.dead = true; ids.push(b.id); }
    }
    if (ids.length) {
      prune(w);
      evs.push({ type: 'remove', ids: ids, flashes: flashes });
    }
    return { evs: evs, needReset: needReset };
  }

  function enforceTracerCap(w, tw) {
    let tracers = w.bodies.filter(function (b) { return b.kind === 1; });
    while (tracers.length > MAX_TRACERS) {
      let idx = tracers.findIndex(function (b) { return b.tag !== 'frag'; });
      if (idx < 0) idx = 0;
      const victim = tracers[idx];
      victim.dead = true;
      const tv = tw.byId.get(victim.id); if (tv) tv.dead = true;
      tracers.splice(idx, 1);
    }
    prune(w); prune(tw);
  }

  function advanceSim(dtFrame) {
    const aw = activeWorld(), tw = twinWorld();
    const eps2 = eps2Now();
    stepWorld(aw, dtFrame, eps2);
    if (aw.diverged) { toast('检测到数值发散，已重置当前场景', 'warn'); resetScene(); return; }
    const res = detectEvents(aw);
    if (res.evs.length) mirrorEvents(tw, res.evs);
    if (tw.diverged) { /* 孪生世界异常：用主动世界状态重建 */ tw.diverged = false; tw.bodies = aw.bodies.map(cloneBody); prune(tw); tw.time = aw.time; res.needReset = true; }
    stepWorld(tw, dtFrame, eps2);
    if (res.needReset) resetRefs();
    postWorld(aw, true);
    postWorld(tw, false);
    S.time = aw.time;
    S.stepCount++;
  }

  function postWorld(w, isActive) {
    const eps2 = eps2Now();
    w.diag = TB.diagnostics(w.bodies, G, eps2);
    w.drift = TB.drifts(w.diag, w.ref);
    w.histTick++;
    if (w.histTick >= 4) {
      w.histTick = 0;
      const vE = -16 + 0;
      let le = w.drift.absDE > 0 ? Math.log10(w.drift.absDE) : -16;
      let ll = w.ref.lZero ? -16 : (w.drift.absDL > 0 ? Math.log10(w.drift.absDL) : -16);
      w.hist.e.push(TB.clamp(le, -16, 0.5));
      w.hist.l.push(TB.clamp(ll, -16, 0.5));
      if (w.hist.e.length > 150) { w.hist.e.shift(); w.hist.l.shift(); }
    }
    /* 轨迹采样 */
    const sceneSample = S.scene.trailSample || 1;
    const vRef = S.vRef;
    for (const b of w.bodies) {
      if (!b.trailMax) continue;
      if (!b.trail) b.trail = [];
      b._ts = (b._ts || 0) + 1;
      const sample = b.trailSample || sceneSample;
      if (b._ts < sample) continue;
      b._ts = 0;
      let hue;
      if (b.fixedHue !== undefined) hue = b.fixedHue;
      else if (b.kind === 1) hue = b.hue;
      else {
        const sp = Math.hypot(b.vx, b.vy);
        hue = 208 + 140 * Math.pow(TB.clamp(sp / vRef, 0, 1), 0.9);
      }
      const tr = b.trail; tr.push(b.x, b.y, hue);
      const max = b.trailMax * 3;
      if (tr.length > max + 12) tr.splice(0, tr.length - max);
    }
    if (isActive) postActiveExtras(w);
  }

  function updateAssist(w, ex) {
    const probe = w.byId.get(ex.probeId), planet = w.byId.get(ex.planetId);
    if (!probe || !planet) { w.assist = null; return; }
    let star = null;
    for (const b of w.bodies) if (b.kind === 0 && b !== planet && b !== probe && (!star || b.m > star.m)) star = b;
    if (!star) { w.assist = null; return; }
    if (!w.assist) {
      w.assist = { phase: 'inbound', started: false, minD: Infinity, peri: null, vIn: [0, 0], vOut: [0, 0], speedIn: 0, speedOut: 0, epsIn: 0, epsOut: 0, rIn: 0, rOut: 0, gain: 0, deflect: 0, tPeri: 0 };
    }
    const a = w.assist;
    const rx = probe.x - planet.x, ry = probe.y - planet.y; const d = Math.hypot(rx, ry);
    const rvx = probe.vx - planet.vx, rvy = probe.vy - planet.vy;
    const sx = probe.x - star.x, sy = probe.y - star.y; const rS = Math.hypot(sx, sy);
    const vS = Math.hypot(probe.vx - star.vx, probe.vy - star.vy);
    const epsS = 0.5 * vS * vS - G * star.m / Math.max(rS, 1e-6);
    if (!a.started) {
      a.started = true; a.speedIn = vS; a.epsIn = epsS; a.rIn = rS;
      a.vIn = [probe.vx - star.vx, probe.vy - star.vy]; /* 入射日心速度矢量（供近日点对比绘制） */
    }
    a.dNow = d; a.speedNow = vS;
    if (a.phase === 'inbound') {
      if (d < a.minD) { a.minD = d; a.peri = { x: probe.x, y: probe.y }; a.tPeri = w.time; }
      if (a.minD < 0.6 && d > a.minD * 1.03 + 0.003 && w.time > a.tPeri + 0.06) a.phase = 'outbound';
    } else if (a.phase === 'outbound') {
      const thr = Math.max(0.92, 2.6 * a.minD);
      if (d > thr) {
        a.phase = 'done';
        a.speedOut = vS; a.epsOut = epsS; a.rOut = rS;
        a.vOut = [probe.vx - star.vx, probe.vy - star.vy]; /* 出射日心速度矢量 */
        const n1 = Math.hypot(a.vIn[0], a.vIn[1]), n2 = Math.hypot(a.vOut[0], a.vOut[1]);
        if (n1 > 1e-9 && n2 > 1e-9) a.deflect = Math.acos(TB.clamp((a.vIn[0] * a.vOut[0] + a.vIn[1] * a.vOut[1]) / (n1 * n2), -1, 1)) * 180 / Math.PI;
        a.gain = a.epsIn < -1e-9 ? (epsS - a.epsIn) / Math.abs(a.epsIn) : 0;
        toast('引力弹弓完成：v ' + a.speedIn.toFixed(3) + ' → ' + a.speedOut.toFixed(3) + '（×' + (a.speedOut / a.speedIn).toFixed(2) + '）· 偏转 ' + a.deflect.toFixed(0) + '°', 'warn');
      }
    }
  }

  function postActiveExtras(w) {
    const ex = S.scene.extras;
    let assist = null;
    if (ex && ex.probeId) { updateAssist(w, ex); assist = w.assist; }
    let best = null;
    const bodies = w.bodies;
    for (const s of bodies) {
      if (s.kind !== 0 || !(s.tidal > 0)) continue;
      for (const B of bodies) {
        if (B === s || B.kind !== 0) continue;
        if (!(B.m > s.m / 0.35)) continue;
        const dx = s.x - B.x, dy = s.y - B.y; const d = Math.hypot(dx, dy);
        const dR = TB.rocheLimit(B, s); const ratio = d / dR;
        if (!best || ratio < best.ratio) best = { bigId: B.id, smallId: s.id, d: d, dR: dR, ratio: ratio };
      }
    }
    w.roche = best;
    const tw = S.worlds[1 - S.active];
    tw.assist = assist; tw.roche = best;
  }

  /* ------------------------------------------------------------------ 注入 / 投放 */
  function injectBody(body) {
    const aw = activeWorld(), tw = twinWorld();
    aw.bodies.push(body); aw.byId.set(body.id, body);
    mirrorEvents(tw, [{ type: 'inject', body: body }]);
  }

  function frameStateToWorld(qx, qy, evx, evy) {
    const pair = S.pair, lg = S.lagrange;
    const om = lg ? lg.omega : pair.omegaInst;
    const c = Math.cos(pair.phi), s = Math.sin(pair.phi);
    const rx = c * qx - s * qy, ry = s * qx + c * qy;
    const vcx = (pair.b1.m * pair.b1.vx + pair.b2.m * pair.b2.vx) / pair.Mt;
    const vcy = (pair.b1.m * pair.b1.vy + pair.b2.m * pair.b2.vy) / pair.Mt;
    return {
      x: pair.Cx + rx, y: pair.Cy + ry,
      vx: vcx - om * ry + (c * evx - s * evy),
      vy: vcy + om * rx + (s * evx + c * evy)
    };
  }

  function launchVelocityWorld(wx, wy, vfx, vfy) {
    if (S.blend < 0.5 || !S.pair) return [vfx, vfy];
    const pair = S.pair, lg = S.lagrange;
    const om = lg ? lg.omega : pair.omegaInst;
    const q = TBR.framePoint(S, wx, wy, [0, 0]);
    const vx = vfx - om * q[1], vy = vfy + om * q[0];
    return TBR.frameVecToWorld(S, vx, vy, [0, 0]);
  }

  function deployLag(name, mode) {
    const lg = S.lagrange, pair = S.pair;
    if (!lg || !pair) return false;
    const p = lg.points.find(function (q) { return q.name === name; });
    if (!p) return false;
    const aw = activeWorld(), tw = twinWorld();
    const count = aw.bodies.filter(function (b) { return b.kind === 1; }).length;
    if (count >= MAX_TRACERS) {
      const victim = aw.bodies.find(function (b) { return b.kind === 1 && b.tag !== 'frag'; }) || aw.bodies.find(function (b) { return b.kind === 1; });
      if (victim) { victim.dead = true; const tv = tw.byId.get(victim.id); if (tv) tv.dead = true; prune(aw); prune(tw); }
    }
    const a = lg.a, om = lg.omega;
    let qx, qy, evx = 0, evy = 0, label = '', color = [196, 242, 255], hue = 192, desc = '';
    if (p.kind === 'triangular') {
      const sgn = p.yn > 0 ? 1 : -1;
      const th0 = sgn > 0 ? Math.PI / 3 : -Math.PI / 3;
      if (mode === 'horseshoe') {
        const th = th0 - sgn * 0.0873;
        qx = a * Math.cos(th); qy = a * Math.sin(th);
        const boost = 0.04;
        evx = -Math.sin(th) * boost * om * a; evy = Math.cos(th) * boost * om * a;
        label = '马蹄形小行星'; color = [255, 214, 140]; hue = 38;
        desc = '沿轨道大范围往返于 L4/L5 之间，周期性地掠过 L3 附近';
      } else {
        const th = th0 - sgn * 0.24;
        qx = a * Math.cos(th); qy = a * Math.sin(th);
        label = '蝌蚪形小行星'; color = [190, 244, 255]; hue = 190;
        desc = '围绕 ' + name + ' 做小振幅蝌蚪形天平动，数十个轨道周期内保持稳定';
      }
    } else {
      qx = p.x; qy = p.y;
      /* 沿不稳定流形方向给微小扰动：L1 偏向太阳一侧、L2 远离木星一侧、L3 反向一侧（避开木星吸收半径） */
      if (name === 'L3') { qx = p.x - 0.004 * a; qy = p.y + 0.010 * a; }
      else if (name === 'L2') { qx = p.x + 0.008 * a; qy = p.y + 0.006 * a; }
      else { qx = p.x - 0.004 * a; qy = p.y + 0.008 * a; }
      label = '测试小行星'; color = [255, 236, 180]; hue = 40;
      desc = '共线鞍点不稳定：粒子将沿弯曲轨道滑离 ' + name + '，最终绕向某一主天体';
      mode = 'asteroid';
    }
    const st = frameStateToWorld(qx, qy, evx, evy);
    const body = TB.makeBody({
      kind: 1, tag: 'test', name: name + ' ' + label, x: st.x, y: st.y, vx: st.vx, vy: st.vy, m: 0,
      R: 0.017, col: color.slice(), hue: hue, fixedHue: hue, glow: 1.5, trailMax: 560, trailSample: 1, tidal: 0
    });
    body.trail = [];
    body.l4Mode = mode;
    injectBody(body);
    TBR.spawnFX(S, 'launch', st.x, st.y, color, 0.9);
    S.counters.deploys++;
    toast('已投放 ' + name + ' ' + label + '：' + desc);
    return true;
  }

  function predictPath(wx, wy, vx0, vy0) {
    const aw = activeWorld();
    const sim = [];
    for (const b of aw.bodies) if (b.kind === 0) sim.push({ kind: 0, m: b.m, x: b.x, y: b.y, vx: b.vx, vy: b.vy, R: b.R });
    const probe = { kind: 0, m: S.launch.mass, x: wx, y: wy, vx: vx0, vy: vy0, R: S.launch.radius };
    sim.push(probe);
    const eps2 = eps2Now();
    const n = sim.length; const h = PRED_T / PRED_STEPS;
    const out = [wx, wy];
    for (let i = 0; i < PRED_STEPS; i++) {
      TB.stepVerlet(sim, h, G, eps2);
      let ok = isFinite(probe.x) && isFinite(probe.y);
      if (ok) {
        for (let j = 0; j < n - 1; j++) {
          const dx = probe.x - sim[j].x, dy = probe.y - sim[j].y;
          const lim = (sim[j].R + probe.R) * 0.8;
          if (dx * dx + dy * dy < lim * lim) { ok = false; break; }
        }
      }
      if (!ok) break;
      if (probe.x * probe.x + probe.y * probe.y > 400) { out.push(probe.x, probe.y); break; }
      if (i % 2 === 0) out.push(probe.x, probe.y);
    }
    const last = out.length >= 2 ? [out[out.length - 2], out[out.length - 1]] : [wx, wy];
    out.push(last[0], last[1]);
    return out;
  }

  function fireLaunch() {
    const d = S.drag; if (!d || d.mode !== 'slingshot') return;
    const speed = Math.hypot(d.vFrame[0], d.vFrame[1]);
    const L = S.launch;
    const vw = launchVelocityWorld(d.wx, d.wy, d.vFrame[0], d.vFrame[1]);
    const body = TB.makeBody({
      name: '注入天体', tag: 'user', kind: 0, x: d.wx, y: d.wy, vx: vw[0], vy: vw[1],
      m: L.mass, R: L.radius, col: L.col.slice(), hue: L.hue, glow: 1.15, trailMax: 240, tidal: 1
    });
    body.trail = [];
    injectBody(body);
    TBR.spawnFX(S, 'launch', d.wx, d.wy, L.col, 1.15);
    resetRefs();
    S.focusId = body.id;
    S.counters.launches++;
    toast('已注入天体：m = ' + L.mass.toFixed(2) + ' · R = ' + L.radius.toFixed(3) + ' · v = ' + speed.toFixed(2) + ' · 镜头自动跟随');
  }

  /* ------------------------------------------------------------------ 交互 */
  function canvasPos(e) {
    const r = S.canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function bodyAt(sx, sy) {
    const w = activeWorld();
    let best = null, bestScore = Infinity;
    for (const b of w.bodies) {
      if (b.kind !== 0) continue;
      const p = TBR.worldToScreen(S, b.x, b.y, [0, 0]);
      const d = Math.hypot(p[0] - sx, p[1] - sy);
      const thr = Math.max(14, b.R * S.zoom * 1.5 + 7);
      if (d < thr && d - thr * 0.55 < bestScore) { bestScore = d - thr * 0.55; best = b; }
    }
    if (best) return best;
    for (const b of w.bodies) {
      if (b.kind !== 1) continue;
      const p = TBR.worldToScreen(S, b.x, b.y, [0, 0]);
      const d = Math.hypot(p[0] - sx, p[1] - sy);
      const thr = Math.max(9, b.R * S.zoom * 2.4 + 4);
      if (d < thr && d - thr * 0.55 < bestScore) { bestScore = d - thr * 0.55; best = b; }
    }
    return best;
  }

  function lagAt(sx, sy) {
    if (S.blend < 0.9 || !S.lagrange) return null;
    for (const h of S.lHits) {
      if (Math.hypot(h.sx - sx, h.sy - sy) <= 17) return h.name;
    }
    return null;
  }

  function clearDrag() {
    S.drag = null;
    if (S.down) S.down.moved = true;
  }

  function onPointerDown(e) {
    if (e.target !== S.canvas) return;
    const p = canvasPos(e);
    const sx = p[0], sy = p[1];
    if (S.popup) closePopup();
    const panBtn = e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey);
    if (panBtn) {
      e.preventDefault();
      finishCamTween();
      S.down = { mode: 'pan', sx: sx, sy: sy, panX: S.panX, panY: S.panY, pid: e.pointerId };
      S.focusId = null;
      S.canvas.style.cursor = 'grabbing';
      try { S.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      return;
    }
    if (e.button !== 0) return;
    /* 优先命中拉格朗日点标记 */
    const ln = lagAt(sx, sy);
    if (ln) { openLagPopup(ln, S.lHits.find(function (h) { return h.name === ln; })); return; }
    const b = bodyAt(sx, sy);
    if (b) {
      S.down = { mode: 'body', sx: sx, sy: sy, id: b.id, moved: false, pid: e.pointerId };
    } else {
      S.down = { mode: 'sling', sx: sx, sy: sy, moved: false, pid: e.pointerId };
    }
    try { S.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  }

  function onPointerMove(e) {
    const p = canvasPos(e);
    const mx = p[0], my = p[1];
    S.mouse.x = mx; S.mouse.y = my; S.mouse.inside = true;
    const down = S.down;
    if (down) {
      if (down.mode === 'pan') {
        S.panX = down.panX - (mx - down.sx) / S.zoom;
        S.panY = down.panY - (my - down.sy) / S.zoom;
        return;
      }
      const dist = Math.hypot(mx - down.sx, my - down.sy);
      if (down.mode === 'sling') {
        if (!S.drag && dist > 5) {
          const w = TBR.screenToWorld(S, down.sx, down.sy, [0, 0]);
          S.drag = { mode: 'slingshot', sx0: down.sx, sy0: down.sy, sx1: mx, sy1: my, wx: w[0], wy: w[1], vFrame: [0, 0], speed: 0, pred: null };
        }
        if (S.drag) updateDragGizmo(mx, my);
      } else if (down.mode === 'body') {
        if (dist > 5) down.moved = true;
      }
      return;
    }
    /* 悬停检测 */
    const ln = lagAt(mx, my);
    const hb = ln ? null : bodyAt(mx, my);
    S.hoverL = ln;
    S.hoverBodyId = hb ? hb.id : null;
    S.canvas.style.cursor = (ln || hb) ? 'pointer' : 'crosshair';
  }

  function updateDragGizmo(mx, my) {
    const d = S.drag; if (!d) return;
    let vfx = -(mx - d.sx0) / S.zoom * LAUNCH_K;
    let vfy = -(my - d.sy0) / S.zoom * LAUNCH_K;
    const sp = Math.hypot(vfx, vfy);
    if (sp > LAUNCH_VMAX) { vfx *= LAUNCH_VMAX / sp; vfy *= LAUNCH_VMAX / sp; }
    d.sx1 = mx; d.sy1 = my; d.vFrame[0] = vfx; d.vFrame[1] = vfy; d.speed = Math.min(sp, LAUNCH_VMAX);
    const vw = launchVelocityWorld(d.wx, d.wy, vfx, vfy);
    d.pred = predictPath(d.wx, d.wy, vw[0], vw[1]);
  }

  function onPointerUp(e) {
    const down = S.down;
    if (!down) return;
    S.down = null;
    try { S.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    S.canvas.style.cursor = S.hoverBodyId || S.hoverL ? 'pointer' : 'crosshair';
    if (down.mode === 'pan') return;
    if (down.mode === 'sling') {
      if (S.drag && S.drag.speed > 0.06) {
        fireLaunch();
      } else {
        /* 空白单击：取消聚焦 */
        if (S.focusId !== null) { S.focusId = null; toast('已取消聚焦'); }
      }
      S.drag = null;
      return;
    }
    if (down.mode === 'body' && !down.moved) {
      const w = activeWorld(); const b = w.byId.get(down.id);
      if (b) {
        if (S.focusId === b.id) { S.focusId = null; toast('已取消聚焦'); }
        else {
          S.focusId = b.id;
          finishCamTween();
          toast('已聚焦：' + b.name + '（镜头跟随，单击空白或再次点击取消）');
        }
      }
    }
  }

  function onWheel(e) {
    if (e.target !== S.canvas) return;
    e.preventDefault();
    finishCamTween();
    const p = canvasPos(e);
    const mx = p[0], my = p[1];
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 400;
    const factor = Math.exp(-dy * 0.0013);
    const oldZoom = S.zoom;
    const fx = S.panX + (mx - S.cx) / oldZoom;
    const fy = S.panY + (my - S.cy) / oldZoom;
    S.userZoom = TB.clamp(S.userZoom * factor, 0.25, 14);
    S.zoom = baseZoom(S.half) * S.userZoom;
    S.panX = fx - (mx - S.cx) / S.zoom;
    S.panY = fy - (my - S.cy) / S.zoom;
    if (S.focusId !== null) S.focusId = null;
  }

  function onKey(e) {
    const tag = (e.target && e.target.tagName) || '';
    if (e.key === 'Escape') {
      if (S.down) { S.down = null; S.drag = null; }
      if (S.popup) closePopup();
      closeDrawers();
      return;
    }
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (e.code === 'Space') { e.preventDefault(); setPaused(!S.paused); }
    else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); stepOnce(); }
    else if (e.key === 'r' || e.key === 'R') { resetScene(); }
    else if (e.key === 't' || e.key === 'T') { setFrame(S.frameMode === 'rotating' ? 'inertial' : 'rotating'); }
  }

  /* ------------------------------------------------------------------ 拉格朗日弹窗 */
  function positionPopup() {
    const pop = S.els.popup; if (!S.popup || pop.hidden) return;
    let sx = S.popup.x, sy = S.popup.y;
    if (S.popup.name) {
      const h = S.lHits.find(function (q) { return q.name === S.popup.name; });
      if (h) { sx = h.sx; sy = h.sy; S.popup.x = sx; S.popup.y = sy; }
    }
    const w = pop.offsetWidth, hgt = pop.offsetHeight;
    const margin = 10;
    let left = sx + 20, top = sy - hgt * 0.5;
    if (left + w > S.W - margin) left = sx - w - 20;
    left = TB.clamp(left, margin, Math.max(margin, S.W - w - margin));
    /* 不遮挡底部控制台：以下方控制台顶边作为下界（窄屏或控制台较高时退化为视口下界） */
    const dockTop = (S.els.dock && S.els.dock.offsetParent) ? S.els.dock.getBoundingClientRect().top : S.H - margin;
    const lowLimit = Math.min(S.H - margin, dockTop - 8) - hgt;
    top = TB.clamp(top, 60, Math.max(60, lowLimit));
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }

  function closePopup() {
    S.popup = null;
    if (S.els.popup) S.els.popup.hidden = true;
    updateLagRowsActive();
  }

  function hidePopup() { S.popup = null; if (S.els.popup) S.els.popup.hidden = true; }

  function openLagPopup(name, hit) {
    refreshFrame();
    const lg = S.lagrange; if (!lg) return;
    const p = lg.points.find(function (q) { return q.name === name; }); if (!p) return;
    S.popup = { name: name, x: hit ? hit.sx : S.cx, y: hit ? hit.sy : S.cy };
    renderPopup(p);
    const pop = S.els.popup;
    pop.hidden = false;
    positionPopup();
    updateLagRowsActive();
  }

  function renderPopup(p) {
    const lg = S.lagrange; if (!lg) return;
    const stable = lg.stable, tri = p.kind === 'triangular';
    const routh = TB.ROUTH_MU;
    let badge, bodyText, actions, hint;
    if (!tri) {
      badge = '<span class="badge saddle">共线鞍点 · 不稳定</span>';
      bodyText = '<p><b>' + p.name + ' 是有效势的鞍点。</b>沿两主天体连线方向 Ω 取极大、垂直方向取极小，因此在共转系中它对扰动<b>线性不稳定</b>：任何微小偏移都会近似指数增长（e 折时间约 1/λ），测试粒子先沿 Lyapunov 轨道缓慢滑离，随后加速落向某一主天体或掠过 ' + p.name + ' 形成大弧线。</p>';
      actions = '<button type="button" class="btn btn-deploy" data-act="deploy" data-mode="asteroid" data-lag="' + p.name + '">☄ 投放测试小行星</button>';
      hint = '在 ' + p.name + ' 上施加约 1% a 的微小扰动并以共转速度投放，粒子将沿不稳定流形缓慢滑离（无质量示踪粒子，不反作用于主天体）。';
    } else if (stable) {
      badge = '<span class="badge stable">Routh 稳定区</span>';
      bodyText = '<p><b>' + p.name + ' 与两大天体构成等边三角形的第三个顶点。</b>它是有效势 Ω 的局部极大值，但科里奥利力提供了“陀螺式”恢复作用：当质量比 μ = M₂/(M₁+M₂) &lt; ' + routh.toFixed(4) + '（<b>Routh 判据</b>）时，' + p.name + ' 线性稳定。小天体可围绕它做长周期<b>蝌蚪形</b>天平动，或在 L4–L5 间沿轨道大范围往返形成<b>马蹄形</b>轨道——木星特洛伊小行星群正位于此类区域。</p>' +
        '<p style="margin-bottom:2px">当前 μ = <b>' + lg.mu.toFixed(6) + '</b> &lt; ' + routh.toFixed(4) + '，<b>稳定</b>。</p>';
      actions = '<button type="button" class="btn btn-deploy" data-act="deploy" data-mode="tadpole" data-lag="' + p.name + '">投放蝌蚪形小行星</button>' +
        '<button type="button" class="btn btn-deploy am" data-act="deploy" data-mode="horseshoe" data-lag="' + p.name + '">投放马蹄形小行星</button>';
      hint = '蝌蚪形：在 ' + p.name + ' 前方约 14° 处沿圆轨道速度释放，围绕 ' + p.name + ' 小幅摆动；马蹄形：偏移约 5° 并给 4% 切向增速，沿整个轨道往返。';
    } else {
      badge = '<span class="badge unstable">三角平动点 · 不稳定</span>';
      bodyText = '<p><b>' + p.name + ' 位于等边三角形顶点</b>，是有效势 Ω 的局部极大值。当前 μ = <b>' + lg.mu.toFixed(4) + '</b> ≥ ' + routh.toFixed(4) + '，<b>不满足 Routh 判据</b>：科里奥利力不足以抵消失稳，三角平动点线性不稳定，三角构型无法长期维持，测试粒子会迅速滑离并被某一主天体散射。</p>';
      actions = '<button type="button" class="btn btn-deploy" data-act="deploy" data-mode="asteroid" data-lag="' + p.name + '">☄ 投放测试小行星</button>';
      hint = '在 ' + p.name + ' 附近施加微小扰动并以共转速度投放（无质量示踪粒子）。';
    }
    const pop = S.els.popup;
    pop.innerHTML =
      '<button type="button" class="pop-close" data-act="close" aria-label="关闭">✕</button>' +
      '<h3><span class="pn" style="color:' + (tri ? '#9fefff' : '#ffd39a') + '">' + p.name + '</span>' + (tri ? '三角平动点' : '共线平动点') + badge + '</h3>' +
      '<div class="pop-coords">共转系坐标 x = <b>' + p.x.toFixed(4) + '</b> · y = <b>' + p.y.toFixed(4) + '</b>（单位 a = ' + lg.a.toFixed(4) + '）<br>有效势 Ω = <b>' + p.omega.toFixed(5) + '</b> · 轨道角速度 ω = <b>' + lg.omega.toFixed(4) + '</b></div>' +
      bodyText +
      '<div class="pop-actions">' + actions + '</div>' +
      '<div class="pop-hint">' + hint + '</div>';
  }

  function onLagClick(name) {
    if (!S.lagrange) return;
    if (S.blend < 0.9) {
      S.pendingPopup = name;
      setFrame('rotating');
    } else {
      const h = S.lHits.find(function (q) { return q.name === name; });
      openLagPopup(name, h || { sx: S.cx, sy: S.cy });
    }
  }

  /* ------------------------------------------------------------------ UI 同步 */
  let lagRowCount = 0;
  function ensureLagRows() {
    if (lagRowCount === 5) return;
    const box = S.els.lagList; box.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'lag-row';
      btn.innerHTML = '<span class="lag-name">L</span><span class="lag-mid"><span class="lag-kind"></span><span class="lag-coord"></span></span><span class="lag-arrow">›</span>';
      box.appendChild(btn);
    }
    lagRowCount = 5;
  }

  function updateLagRowsActive() {
    const rows = S.els.lagList.children;
    for (let i = 0; i < rows.length; i++) {
      const nm = rows[i].dataset.name;
      rows[i].classList.toggle('active', !!(S.popup && nm && S.popup.name === nm));
    }
  }

  function updateLagList() {
    const lg = S.lagrange;
    const box = S.els.lagList;
    ensureLagRows();
    const rows = box.children;
    if (!lg) {
      for (let i = 0; i < rows.length; i++) rows[i].style.display = 'none';
      S.els.routhTag.textContent = '';
      return;
    }
    for (let i = 0; i < 5; i++) {
      const p = lg.points[i]; const row = rows[i];
      row.style.display = '';
      row.dataset.name = p.name;
      row.className = 'lag-row ' + p.kind + ((S.popup && S.popup.name === p.name) ? ' active' : '');
      row.children[0].textContent = p.name;
      const kindEl = row.querySelector('.lag-kind');
      if (p.kind === 'collinear') { kindEl.textContent = '共线 · 不稳定'; kindEl.className = 'lag-kind unstable'; }
      else if (lg.stable) { kindEl.textContent = '三角 · Routh 稳定'; kindEl.className = 'lag-kind stable'; }
      else { kindEl.textContent = '三角 · 不稳定'; kindEl.className = 'lag-kind unstable'; }
      const yv = Math.abs(p.y) < 5e-4 ? 0 : p.y;
      row.querySelector('.lag-coord').textContent = '(' + p.x.toFixed(3) + ', ' + (yv >= 0 ? '+' : '−') + Math.abs(yv).toFixed(3) + ')';
      row.title = p.name + ' 共转系坐标 (' + p.x.toFixed(4) + ', ' + p.y.toFixed(4) + ') · Ω = ' + p.omega.toFixed(5) + ' · 点击查看稳定性并投放测试粒子';
    }
    S.els.routhTag.textContent = 'μ = ' + lg.mu.toFixed(4) + ' · ' + (lg.stable ? 'Routh 稳定区' : '不稳定区');
  }

  function syncSceneUI() {
    const sc = S.scene;
    const btns = S.els.presetList.children;
    for (let i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.id === sc.id);
    S.els.btnRoche.classList.toggle('active', sc.id === 'roche');
    S.els.seedRow.hidden = sc.id !== 'cluster';
    if (sc.id === 'cluster') S.els.seedInput.value = S.clusterSeed;
    S.els.sceneDesc.textContent = sc.desc;
    const ntrac = sc.bodies.filter(function (b) { return b.kind === 1; }).length;
    const nbody = sc.bodies.filter(function (b) { return b.kind === 0; }).length;
    let chips = '<span class="chip">软化 ε <b>' + S.softening.toFixed(3) + '</b></span>' +
      '<span class="chip">倍率 <b>' + S.speedMul.toFixed(2) + '×</b></span>' +
      '<span class="chip">天体 <b>' + nbody + '</b></span>';
    if (ntrac > 0) chips += '<span class="chip">示踪粒子 <b>' + ntrac + '</b></span>';
    if (sc.id === 'cluster') chips += '<span class="chip">种子 <b>' + S.clusterSeed + '</b></span>';
    if (sc.mergeK !== undefined) chips += '<span class="chip">并合阈值 <b>' + sc.mergeK.toFixed(2) + '·(R₁+R₂)</b></span>';
    S.els.sceneMeta.innerHTML = chips;
    /* 控件值 */
    S.els.softRange.value = Math.round(S.softening * 1000);
    S.els.softOut.textContent = S.softening.toFixed(3);
    S.els.speedRange.value = Math.round(1000 * Math.log(S.speedMul / SPEED_MIN) / Math.log(SPEED_MAX / SPEED_MIN));
    S.els.speedOut.textContent = S.speedMul.toFixed(2) + '×';
    S.els.assistSec.hidden = !(sc.extras && sc.extras.probeId);
    syncFrameUI(); syncIntegratorUI(); syncToggleUI(); syncPlayUI();
    lagRowCount = 0; /* 强制重建行（保证点击委托绑定安全） */
    ensureLagRows();
    updateLagList();
    TBR.heat.key = '';
  }

  function syncFrameUI() {
    const btns = S.els.frameSeg.querySelectorAll('button');
    for (const b of btns) b.classList.toggle('active', b.dataset.frame === S.frameMode);
  }
  function syncIntegratorUI() {
    const btns = S.els.integratorSeg.querySelectorAll('button');
    for (const b of btns) b.classList.toggle('active', (b.dataset.int === 'rk4') === (S.active === 1));
  }
  function syncToggleUI() {
    const btns = S.els.toggleGroup.querySelectorAll('.tog');
    const contourAllowed = !!(S.scene && S.scene.showContours);
    for (const b of btns) {
      const k = b.dataset.tog;
      b.classList.toggle('active', !!S.toggles[k]);
      if (k === 'contours') b.classList.toggle('dim', !contourAllowed);
    }
  }
  function syncPlayUI() {
    S.els.btnPlay.textContent = S.paused ? '▶ 继续' : '⏸ 暂停';
    S.els.btnPlay.classList.toggle('primary', true);
  }

  function setPaused(p) {
    S.paused = !!p;
    S.acc = 0;
    syncPlayUI();
  }
  function stepOnce() {
    S.acc = 0;
    advanceSim(0.01);
  }

  function toast(msg, kind) {
    const wrap = S.els.toastWrap;
    while (wrap.children.length >= 3) wrap.removeChild(wrap.firstChild);
    const el = document.createElement('div');
    el.className = 'toast' + (kind === 'warn' ? ' warn' : '');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2800);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3150);
  }

  function updateAssistUI(aw) {
    if (S.els.assistSec.hidden) return;
    const a = aw.assist;
    const g = S.els.assistGrid;
    if (!a) { g.innerHTML = '<div class="a-item wide"><span class="ak">探测器中…</span></div>'; return; }
    const phaseTxt = a.phase === 'done' ? '✔ 已完成（出射）' : (a.phase === 'outbound' ? '◐ 已掠过 · 记录出射' : '● 接近中');
    const ratio = (a.phase === 'done' && a.speedIn > 0) ? (a.speedOut / a.speedIn) : 0;
    const gainTxt = a.phase === 'done' ? ((a.gain >= 0 ? '+' : '') + (a.gain * 100).toFixed(1) + '%') : '—';
    const rp = isFinite(a.minD) ? a.minD.toFixed(3) : '—';
    const rows = [
      ['状态', phaseTxt, 'cy', true],
      ['最近距离 r_p', rp, 'am', false],
      ['入射速度 v_in', a.started ? a.speedIn.toFixed(3) : '—', '', false],
      ['出射速度 v_out', a.phase === 'done' ? a.speedOut.toFixed(3) : '—', 'cy', false],
      ['速率比 v_out/v_in', ratio ? '×' + ratio.toFixed(2) : '—', 'cy', false],
      ['偏转角 Δθ', a.phase === 'done' ? a.deflect.toFixed(1) + '°' : '—', 'am', false],
      ['比能 ε_in', a.started ? a.epsIn.toFixed(3) : '—', '', false],
      ['比能 ε_out', a.phase === 'done' ? a.epsOut.toFixed(3) : '—', '', false],
      ['轨道比能增益', gainTxt, a.phase === 'done' && a.gain >= 0 ? 'cy' : 'vt', true]
    ];
    let html = '';
    for (const r of rows) {
      html += '<div class="a-item' + (r[3] ? ' wide' : '') + '"><span class="ak">' + r[0] + '</span><span class="av ' + r[2] + '">' + r[1] + '</span></div>';
    }
    g.innerHTML = html;
  }

  /* ------------------------------------------------------------------ 迷你折线图 */
  function roundRectPath(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }

  function drawChart(cv, metric) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = cv.clientWidth || 240, ch = cv.clientHeight || 76;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    const padL = 30, padR = 7, padT = 6, padB = 5;
    const x0 = padL, x1 = cw - padR, y0 = padT, y1 = ch - padB;
    const pH = y1 - y0, pW = x1 - x0;
    const mapY = function (v) { return y1 - (TB.clamp(v, -16, 0) + 16) / 16 * pH; };
    /* 网格 */
    g.lineWidth = 1;
    g.font = '600 8px "Cascadia Mono", Consolas, monospace';
    g.textAlign = 'right'; g.textBaseline = 'middle';
    const ticks = [0, -4, -8, -12, -16];
    for (const tk of ticks) {
      const yy = Math.round(mapY(tk)) + 0.5;
      g.strokeStyle = tk === -16 ? 'rgba(140,180,255,0.22)' : 'rgba(140,180,255,0.10)';
      g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, yy); g.stroke();
      g.fillStyle = 'rgba(150,180,230,0.62)';
      g.fillText(tk === 0 ? '1' : '1e' + tk, x0 - 4, yy);
    }
    /* 曲线 */
    for (let wi = 0; wi < S.worlds.length; wi++) {
      const w = S.worlds[wi];
      const arr = w.hist[metric];
      if (!arr || arr.length < 2) continue;
      const col = wi === 0 ? '#5fe3ff' : '#ff7ad1';
      g.strokeStyle = col; g.lineWidth = 1.5; g.lineJoin = 'round'; g.lineCap = 'round';
      g.shadowColor = col; g.shadowBlur = 5;
      g.beginPath();
      const n = arr.length; const off = 150 - n;
      for (let i = 0; i < n; i++) {
        const xx = x0 + ((i + off) / 149) * pW;
        const yy = mapY(arr[i]);
        if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
      }
      g.stroke();
      g.shadowBlur = 0;
      /* 最新点 */
      const lx = x0 + ((n - 1 + off) / 149) * pW, ly = mapY(arr[n - 1]);
      g.fillStyle = col;
      g.beginPath(); g.arc(lx, ly, 2.3, 0, TB.TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath(); g.arc(lx, ly, 0.9, 0, TB.TAU); g.fill();
    }
    /* 边框 */
    g.strokeStyle = 'rgba(140,180,255,0.10)'; g.lineWidth = 1;
    g.strokeRect(x0 + 0.5, y0 + 0.5, pW - 1, pH - 1);
  }

  let uiTick = 0;
  function updateUI() {
    uiTick++;
    const aw = activeWorld();
    const d = aw.diag;
    if (!d) return;
    /* 守恒量数值 */
    S.els.diagT.textContent = fmtN(d.T, 4);
    S.els.diagU.textContent = fmtN(d.U, 4);
    S.els.diagE.textContent = fmtN(d.E, 4);
    S.els.diagL.textContent = fmtN(d.L, 4);
    S.els.diagCom.textContent = fmtN(d.comOffset, 5);
    S.els.diagComV.textContent = fmtN(d.comSpeed, 5);
    const v0 = S.worlds[0], r0 = S.worlds[1];
    const lz = v0.ref.lZero || r0.ref.lZero;
    S.els.dEV.textContent = fmtSci(v0.drift.absDE);
    S.els.dER.textContent = fmtSci(r0.drift.absDE);
    S.els.dLV.textContent = v0.ref.lZero ? 'L₀≈0' : fmtSci(v0.drift.absDL);
    S.els.dLR.textContent = r0.ref.lZero ? 'L₀≈0' : fmtSci(r0.drift.absDL);
    drawChart(S.els.chartE, 'e');
    drawChart(S.els.chartL, 'l');
    S.els.chartNote.textContent = lz
      ? '当前系统初始角动量为零（L₀≈0），|ΔL/L₀| 无定义，固定画在 −16 基线；能量漂移仍严格对比。'
      : '青色：Verlet（辛 · 能量误差有界）　品红：RK4（四阶 · 短时更准）';
    /* 质心/主天体参数 */
    const P = S.pair;
    if (P) {
      const om = S.lagrange ? S.lagrange.omega : P.omegaInst;
      S.els.pairInfo.innerHTML =
        '主天体 M₁ <b>' + fmtN(P.M1, 3) + '</b> · M₂ <b>' + fmtN(P.M2, 4) + '</b><br>' +
        '间距 a <b>' + P.a.toFixed(4) + '</b> · μ <b>' + (P.M2 / P.Mt).toFixed(5) + '</b><br>' +
        '轨道 ω <b>' + om.toFixed(4) + '</b> rad/s · 共转 φ ' + (((P.phi * 180 / Math.PI) % 360 + 540) % 360 - 180).toFixed(1) + '°';
    } else S.els.pairInfo.textContent = '需要至少两颗有限质量天体才能定义质心共转系。';
    /* 拉格朗日列表（每 3 个 UI tick 刷新一次，降低 DOM 抖动） */
    if (uiTick % 3 === 0) { updateLagList(); updateAssistUI(aw); }
    /* 状态行 */
    S.els.statLine.innerHTML = 'FPS <b>' + S.fps + '</b> · 子步 <b>' + aw.substeps + '</b> · <b>' + (aw.integrator === TB.RK4 ? 'RK4' : 'Verlet') + '</b> · t = <b>' + aw.time.toFixed(2) + '</b> · 天体 <b>' +
      aw.bodies.filter(function (b) { return b.kind === 0; }).length + '</b> · 示踪 <b>' + aw.bodies.filter(function (b) { return b.kind === 1; }).length + '</b>';
    /* 聚焦提示条 */
    const chip = S.els.focusChip;
    if (S.focusId !== null) {
      const b = aw.byId.get(S.focusId);
      if (b) {
        if (chip.hidden || chip.dataset.id !== String(b.id)) {
          chip.hidden = false; chip.dataset.id = String(b.id);
          chip.innerHTML = '<i></i><span>聚焦 ' + b.name + '</span><small>单击空白取消</small>';
        }
        chip.style.left = Math.round(S.freeL + 12) + 'px';
        chip.style.top = '12px';
      } else { S.focusId = null; chip.hidden = true; }
    } else { chip.hidden = true; chip.dataset.id = ''; }
    /* 弹窗跟随标记 */
    if (S.popup) {
      if (S.blend < 0.9) closePopup(); else positionPopup();
      if (S.pendingPopup) {
        const h = S.lHits.find(function (q) { return q.name === S.pendingPopup; });
        if (h) { const nm = S.pendingPopup; S.pendingPopup = null; openLagPopup(nm, h); }
      }
    } else if (S.pendingPopup && S.blend > 0.95) {
      const h = S.lHits.find(function (q) { return q.name === S.pendingPopup; });
      if (h) { const nm = S.pendingPopup; S.pendingPopup = null; openLagPopup(nm, h); }
    }
  }

  /* ------------------------------------------------------------------ 主循环 */
  let lastTs = 0, fpsAcc = 0, fpsFrames = 0, lastUi = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dtReal = (now - lastTs) / 1000; lastTs = now;
    if (!(dtReal > 0)) dtReal = 0; if (dtReal > 0.05) dtReal = 0.05;
    S.now = now;
    fpsAcc += dtReal; fpsFrames++;
    if (fpsAcc >= 0.5) { S.fps = Math.round(fpsFrames / fpsAcc); fpsAcc = 0; fpsFrames = 0; }

    if (!S.paused) {
      S.acc = (S.acc || 0) + dtReal * 60;
      const dtFrame = 0.01 * S.speedMul;
      let steps = 0;
      while (S.acc >= 1 && steps < 2) { advanceSim(dtFrame); S.acc -= 1; steps++; }
      if (S.acc > 3) S.acc = 0;
    }

    updateTweens(now);
    refreshFrame();
    if (S.focusId !== null) {
      const b = activeWorld().byId.get(S.focusId);
      if (b) { const fp = TBR.framePoint(S, b.x, b.y, [0, 0]); S.panX = fp[0]; S.panY = fp[1]; S.camTween = null; S.userZoom = 1; }
      else S.focusId = null;
    }
    S.zoom = baseZoom(S.half) * S.userZoom;
    TBR.draw(S, now, dtReal);

    if (now - lastUi > 110) { lastUi = now; updateUI(); }
  }

  /* ------------------------------------------------------------------ 初始化 */
  function buildStaticUI() {
    /* 预设按钮 */
    const pl = S.els.presetList;
    TB.PRESETS.forEach(function (p) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'preset'; b.dataset.id = p.id;
      b.innerHTML = '<span class="p-icon">' + p.icon + '</span><span class="p-body"><span class="p-name">' + p.name + '</span><span class="p-sub">' + p.sub + '</span></span>';
      b.addEventListener('click', function () {
        if (p.id === 'cluster') {
          const v = parseInt(S.els.seedInput.value, 10);
          const seed = (isFinite(v) && v > 0) ? v : 62;
          loadScene('cluster', { seed: seed });
        } else loadScene(p.id);
        closeDrawers();
      });
      pl.appendChild(b);
    });
    /* 色温下拉 */
    const sel = S.els.launchTemp;
    TEMPS.forEach(function (t, i) { const o = document.createElement('option'); o.value = String(i); o.textContent = t.name; sel.appendChild(o); });
    sel.value = String(S.launch.temp);
    const syncSwatch = function () {
      const t = TEMPS[S.launch.temp];
      S.els.launchSwatch.style.background = 'radial-gradient(circle at 35% 35%, #fff, rgb(' + t.col[0] + ',' + t.col[1] + ',' + t.col[2] + ') 60%, rgba(' + t.col[0] + ',' + t.col[1] + ',' + t.col[2] + ',0.35))';
      S.els.launchSwatch.style.boxShadow = '0 0 8px rgba(' + t.col[0] + ',' + t.col[1] + ',' + t.col[2] + ',0.85)';
    };
    syncSwatch();

    /* 按钮事件 */
    S.els.btnPlay.addEventListener('click', function () { setPaused(!S.paused); });
    S.els.btnStep.addEventListener('click', function () { stepOnce(); });
    S.els.btnReset.addEventListener('click', function () { resetScene(); });
    S.els.btnRoche.addEventListener('click', function () { loadScene('roche'); closeDrawers(); });
    S.els.btnSeed.addEventListener('click', function () {
      const seed = 1 + Math.floor(Math.random() * 99999);
      S.els.seedInput.value = seed;
      loadScene('cluster', { seed: seed });
    });
    S.els.seedInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        const v = parseInt(S.els.seedInput.value, 10);
        loadScene('cluster', { seed: (isFinite(v) && v > 0) ? v : 62 });
      }
    });
    S.els.integratorSeg.addEventListener('click', function (e) {
      const b = e.target.closest('button'); if (!b) return;
      setIntegrator(b.dataset.int);
    });
    S.els.frameSeg.addEventListener('click', function (e) {
      const b = e.target.closest('button'); if (!b) return;
      setFrame(b.dataset.frame);
    });
    S.els.speedRange.addEventListener('input', function () {
      const v = parseFloat(S.els.speedRange.value);
      S.speedMul = SPEED_MIN * Math.pow(SPEED_MAX / SPEED_MIN, v / 1000);
      S.els.speedOut.textContent = S.speedMul.toFixed(2) + '×';
    });
    S.els.softRange.addEventListener('input', function () {
      const v = parseFloat(S.els.softRange.value);
      S.softening = v / 1000;
      S.els.softOut.textContent = S.softening.toFixed(3);
      resetRefs();
      syncSceneMetaSoft();
    });
    S.els.toggleGroup.addEventListener('click', function (e) {
      const b = e.target.closest('.tog'); if (!b) return;
      const k = b.dataset.tog;
      if (k === 'contours' && !(S.scene && S.scene.showContours)) {
        toast('当前场景未启用有效势等势面（仅 8 字形 / 特洛伊等共转圆型限制性场景支持）');
        return;
      }
      if (k === 'sound') {
        const want = !S.toggles.sound;
        S.toggles.sound = want;
        if (want) {
          audio.enable().then(function (ok) {
            if (!ok) { S.toggles.sound = false; syncToggleUI(); toast('当前环境不支持 Web Audio，音效不可用', 'warn'); }
          });
        } else audio.disable();
        syncToggleUI();
        if (want) toast('深空音效已开启：低频共鸣 + 潮汐碎裂颗粒噪声 + 并合冲击');
        return;
      }
      S.toggles[k] = !S.toggles[k];
      syncToggleUI();
    });
    S.els.launchMass.addEventListener('input', function () {
      S.launch.mass = parseFloat(S.els.launchMass.value);
      S.els.launchMassOut.textContent = S.launch.mass.toFixed(2);
    });
    S.els.launchRadius.addEventListener('input', function () {
      S.launch.radius = parseFloat(S.els.launchRadius.value);
      S.els.launchRadiusOut.textContent = S.launch.radius.toFixed(3);
    });
    S.els.launchTemp.addEventListener('change', function () {
      S.launch.temp = parseInt(S.els.launchTemp.value, 10) || 0;
      const t = TEMPS[S.launch.temp];
      S.launch.col = t.col.slice(); S.launch.hue = t.hue;
      syncSwatch();
    });
    S.els.lagList.addEventListener('click', function (e) {
      const row = e.target.closest('.lag-row'); if (!row || !row.dataset.name) return;
      onLagClick(row.dataset.name);
    });
    S.els.popup.addEventListener('click', function (e) {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const act = b.dataset.act;
      if (act === 'close') { closePopup(); return; }
      if (act === 'deploy') {
        deployLag(b.dataset.lag, b.dataset.mode);
      }
    });
    /* 抽屉 */
    S.els.btnDrawerLeft.addEventListener('click', function () { S.els.panelLeft.classList.add('open'); S.els.panelRight.classList.remove('open'); });
    S.els.btnDrawerRight.addEventListener('click', function () { S.els.panelRight.classList.add('open'); S.els.panelLeft.classList.remove('open'); });
    S.els.btnCloseLeft.addEventListener('click', function () { S.els.panelLeft.classList.remove('open'); });
    S.els.btnCloseRight.addEventListener('click', function () { S.els.panelRight.classList.remove('open'); });

    /* 画布事件 */
    S.canvas.addEventListener('pointerdown', onPointerDown);
    S.canvas.addEventListener('pointermove', onPointerMove);
    S.canvas.addEventListener('pointerup', onPointerUp);
    S.canvas.addEventListener('pointercancel', function () { S.down = null; S.drag = null; S.canvas.style.cursor = 'crosshair'; });
    S.canvas.addEventListener('pointerleave', function () { if (!S.down) { S.hoverBodyId = null; S.hoverL = null; S.mouse.inside = false; } });
    S.canvas.addEventListener('wheel', onWheel, { passive: false });
    S.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', function () { layout(); });
    document.addEventListener('visibilitychange', function () { lastTs = performance.now(); });
  }

  function syncSceneMetaSoft() {
    if (!S.scene) return;
    const chips = S.els.sceneMeta.querySelectorAll('.chip');
    if (chips.length) chips[0].innerHTML = '软化 ε <b>' + S.softening.toFixed(3) + '</b>';
  }

  function closeDrawers() {
    if (S.els.panelLeft) S.els.panelLeft.classList.remove('open');
    if (S.els.panelRight) S.els.panelRight.classList.remove('open');
  }

  function init() {
    S.canvas = $('canvas'); S.stage = $('stage');
    S.ctx = S.canvas.getContext('2d');
    S.els = {
      panelLeft: $('panelLeft'), panelRight: $('panelRight'), btnDrawerLeft: $('btnDrawerLeft'), btnDrawerRight: $('btnDrawerRight'),
      btnCloseLeft: $('btnCloseLeft'), btnCloseRight: $('btnCloseRight'),
      presetList: $('presetList'), seedRow: $('seedRow'), seedInput: $('seedInput'), btnSeed: $('btnSeed'), btnRoche: $('btnRoche'),
      sceneDesc: $('sceneDesc'), sceneMeta: $('sceneMeta'),
      assistSec: $('assistSec'), assistGrid: $('assistGrid'),
      diagT: $('diagT'), diagU: $('diagU'), diagE: $('diagE'), diagL: $('diagL'), diagCom: $('diagCom'), diagComV: $('diagComV'),
      dEV: $('dE_v'), dER: $('dE_r'), dLV: $('dL_v'), dLR: $('dL_r'),
      chartE: $('chartE'), chartL: $('chartL'), chartNote: $('chartNote'),
      frameSeg: $('frameSeg'), pairInfo: $('pairInfo'), lagList: $('lagrangeList'), routhTag: $('routhTag'),
      popup: $('popup'), focusChip: $('focusChip'), toastWrap: $('toastWrap'), dock: $('dock'),
      btnPlay: $('btnPlay'), btnStep: $('btnStep'), btnReset: $('btnReset'), integratorSeg: $('integratorSeg'),
      speedRange: $('speedRange'), speedOut: $('speedOut'), softRange: $('softRange'), softOut: $('softOut'),
      toggleGroup: $('toggleGroup'),
      launchMass: $('launchMass'), launchMassOut: $('launchMassOut'), launchRadius: $('launchRadius'), launchRadiusOut: $('launchRadiusOut'),
      launchTemp: $('launchTemp'), launchSwatch: $('launchSwatch'), statLine: $('statLine')
    };
    buildStaticUI();
    S.now = performance.now();
    loadScene('figure8');
    lastTs = performance.now();
    /* 调试 / 自动化测试接口 */
    window.__TB_APP__ = {
      S: S, TB: TB, TBR: TBR, audio: audio,
      api: {
        loadScene: loadScene, reset: resetScene, setIntegrator: setIntegrator, setFrame: setFrame,
        pause: function () { setPaused(true); }, resume: function () { setPaused(false); }, togglePause: function () { setPaused(!S.paused); },
        step: stepOnce, deploy: deployLag, openLag: onLagClick, closePopup: closePopup, layout: layout,
        snapshot: function () {
          const aw = activeWorld();
          return {
            scene: S.sceneId, paused: S.paused, t: aw.time, active: S.active, integrator: aw.integrator,
            bodies: aw.bodies.filter(function (b) { return b.kind === 0; }).length,
            tracers: aw.bodies.filter(function (b) { return b.kind === 1; }).length,
            frags: aw.bodies.filter(function (b) { return b.tag === 'frag'; }).length,
            zoom: S.zoom, panX: S.panX, panY: S.panY, half: S.half, userZoom: S.userZoom,
            blend: S.blend, frameMode: S.frameMode, focusId: S.focusId, popup: S.popup ? S.popup.name : null,
            lagrange: S.lagrange ? S.lagrange.points.map(function (p) { return { name: p.name, x: p.x, y: p.y, omega: p.omega }; }) : null,
            mu: S.lagrange ? S.lagrange.mu : null, stable: S.lagrange ? S.lagrange.stable : null,
            driftV: { e: aw === S.worlds[0] ? aw.drift.absDE : S.worlds[0].drift.absDE, l: S.worlds[0].drift.absDL },
            driftR: { e: S.worlds[1].drift.absDE, l: S.worlds[1].drift.absDL },
            histV: S.worlds[0].hist.e.length, histR: S.worlds[1].hist.e.length,
            counters: Object.assign({}, S.counters), assist: aw.assist ? { phase: aw.assist.phase, minD: aw.assist.minD, speedIn: aw.assist.speedIn, speedOut: aw.assist.speedOut, gain: aw.assist.gain, deflect: aw.assist.deflect, epsIn: aw.assist.epsIn, epsOut: aw.assist.epsOut } : null,
            roche: aw.roche ? { ratio: aw.roche.ratio, d: aw.roche.d, dR: aw.roche.dR } : null,
            toggles: Object.assign({}, S.toggles), softening: S.softening, speed: S.speedMul, fps: S.fps, substeps: aw.substeps,
            W: S.W, H: S.H, free: [S.freeL, S.freeT, S.freeR, S.freeB],
            bodyList: aw.bodies.filter(function (b) { return b.kind === 0; }).map(function (b) {
              return { id: b.id, name: b.name, tag: b.tag, m: b.m, x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: Math.hypot(b.x, b.y), v: Math.hypot(b.vx, b.vy) };
            }),
            elCounts: { lagRows: S.els.lagList.children.length, presets: S.els.presetList.children.length, toasts: S.els.toastWrap.children.length }
          };
        }
      }
    };
    requestAnimationFrame(frame);
    setTimeout(function () { toast('提示：在空白处按住并反向拖拽可弹弓发射天体；按 T 切换共转参考系'); }, 600);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
