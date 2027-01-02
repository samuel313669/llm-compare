(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const DEG = 180 / Math.PI;

  const CONFIG = {
    version: '1.0.0',
    viewBox: { width: 1200, height: 800 },
    groundY: 686,
    wheels: {
      radius: 112,
      rear: { x: 424, y: 574 },
      front: { x: 758, y: 574 },
    },
    bb: { x: 572, y: 588 },
    crankLen: 42,
    chainringR: 32,
    cogR: 16,
    crankOmega: Math.PI,
    crankPhase0: 0.7,
    wheelOmega: TAU * 0.85,
    hips: {
      near: { x: 552, y: 438 },
      far: { x: 536, y: 432 },
    },
    thighLen: 98,
    shinLen: 104,
    footAnkleOffset: { x: -6, y: -16 },
    grip: { x: 652, y: 372 },
    chainPath:
      'M 423.78 558 L 571.57 556 A 32 32 0 1 1 565.58 619.35 L 420.79 589.67 A 16 16 0 0 1 423.78 558 Z',
    chainDashPeriod: 12,
    layerSpeeds: {
      wavesFar: 12,
      wavesMid: 22,
      wavesNear: 36,
      wallSeams: 72,
      roadTexture: 240,
      roadDashes: 190,
    },
    layerPeriods: {
      wavesFar: 600,
      wavesMid: 480,
      wavesNear: 400,
      wallSeams: 240,
      roadTexture: 600,
      roadDashes: 300,
    },
    cloudWrap: { width: 1200, margin: 260 },
  };

  const SCROLL_LAYERS = [
    { id: 'waves-far', key: 'wavesFar', period: 600, speed: 12 },
    { id: 'waves-mid', key: 'wavesMid', period: 480, speed: 22 },
    { id: 'waves-near', key: 'wavesNear', period: 400, speed: 36 },
    { id: 'wall-seams', key: 'wallSeams', period: 240, speed: 72 },
    { id: 'road-texture', key: 'roadTexture', period: 600, speed: 240 },
    { id: 'road-dashes', key: 'roadDashes', period: 300, speed: 190 },
  ];

  const $ = (id) => document.getElementById(id);
  const requireEl = (id) => {
    const el = $(id);
    if (!el) throw new Error(`[pelican-ride] missing required element #${id}`);
    return el;
  };
  const fmt = (n) => (Math.round(n * 100) / 100).toString();
  const normDeg = (rad) => ((rad * DEG) % 360 + 360) % 360;
  const wrap = (value, span) => ((value % span) + span) % span;

  // ---------------------------------------------------------------------------
  // DOM references
  // ---------------------------------------------------------------------------
  const el = {
    spokesRear: requireEl('spokes-rear'),
    spokesFront: requireEl('spokes-front'),
    cogRear: requireEl('cog-rear'),
    crankNear: requireEl('crank-near'),
    crankFar: requireEl('crank-far'),
    pedalNear: requireEl('pedal-near'),
    pedalFar: requireEl('pedal-far'),
    footNear: requireEl('foot-near'),
    footFar: requireEl('foot-far'),
    thighNear: requireEl('thigh-near'),
    thighFar: requireEl('thigh-far'),
    shinNear: requireEl('shin-near'),
    shinFar: requireEl('shin-far'),
    chain: requireEl('chain'),
    chainLinks: requireEl('chain-links'),
    clouds: Array.from(document.querySelectorAll('#clouds .cloud')),
    scrollLayers: {},
  };

  for (const layer of SCROLL_LAYERS) {
    const node = $(layer.id);
    if (!node) throw new Error(`[pelican-ride] missing background layer #${layer.id}`);
    const period = Number(node.getAttribute('data-period')) || layer.period || CONFIG.layerPeriods[layer.key];
    const speed = Number(node.getAttribute('data-speed') ?? layer.speed ?? CONFIG.layerSpeeds[layer.key]);
    el.scrollLayers[layer.key] = { node, period, speed };
    if (period > 0 && CONFIG.layerPeriods[layer.key] !== period) CONFIG.layerPeriods[layer.key] = period;
    if (Number.isFinite(speed) && CONFIG.layerSpeeds[layer.key] !== speed) CONFIG.layerSpeeds[layer.key] = speed;
  }

  const cloudNodes = el.clouds.map((node) => ({
    node,
    baseX: Number(node.getAttribute('data-base-x') ?? 0),
    y: Number(node.getAttribute('data-y') ?? 0),
    scale: Number(node.getAttribute('data-scale') ?? 1),
    speed: Number(node.getAttribute('data-speed') ?? 8),
  }));

  // Cache leg segment nodes (fill path + outline / highlight copies) once.
  const legTargets = {};
  for (const key of ['thigh-near', 'shin-near', 'thigh-far', 'shin-far']) {
    const nodes = [];
    const primary = $(key);
    if (primary) nodes.push(primary);
    for (const linked of document.querySelectorAll(`[data-for="${key}"]`)) nodes.push(linked);
    legTargets[key] = nodes;
  }

  // Ensure chain geometry and link styling are consistent with the kinematic model.
  el.chain.setAttribute('d', CONFIG.chainPath);
  el.chainLinks.setAttribute('d', CONFIG.chainPath);
  if (!el.chainLinks.getAttribute('stroke-dasharray')) {
    el.chainLinks.setAttribute('stroke-dasharray', '6 6');
  }
  if (!el.chainLinks.hasAttribute('stroke-dashoffset')) {
    el.chainLinks.setAttribute('stroke-dashoffset', '0');
  }

  // ---------------------------------------------------------------------------
  // Kinematics
  // ---------------------------------------------------------------------------
  const runtime = {
    time: 0,
    running: true,
    frames: 0,
    rafId: null,
    lastNow: null,
  };

  let lastPose = null;

  function solveLeg(hip, ankleTarget, l1, l2) {
    let dx = ankleTarget.x - hip.x;
    let dy = ankleTarget.y - hip.y;
    let dist = Math.hypot(dx, dy);
    if (dist < 1e-6) {
      dx = 0;
      dy = 1;
      dist = 1;
    }
    const ux = dx / dist;
    const uy = dy / dist;
    const reach = Math.min(Math.max(dist, Math.abs(l1 - l2) + 0.001), l1 + l2 - 0.001);
    const tx = hip.x + ux * reach;
    const ty = hip.y + uy * reach;
    const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
    const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    // Perpendicular pointing forward (+x) for a leg hanging downward.
    const knee = {
      x: hip.x + ux * along + uy * height,
      y: hip.y + uy * along - ux * height,
    };
    return { knee, ankle: { x: tx, y: ty } };
  }

  function setSegment(key, from, to) {
    const d = `M ${fmt(from.x)} ${fmt(from.y)} L ${fmt(to.x)} ${fmt(to.y)}`;
    const nodes = legTargets[key];
    if (!nodes) return;
    for (const node of nodes) node.setAttribute('d', d);
  }

  function poseAt(t) {
    const cfg = CONFIG;

    // Wheels, cog and cranks (SVG positive rotation is clockwise on screen).
    const wheelAngle = cfg.wheelOmega * t;
    const wheelDeg = normDeg(wheelAngle);
    const crankAngle = cfg.crankPhase0 + cfg.crankOmega * t;
    const crankDeg = normDeg(crankAngle);
    const crankFarDeg = normDeg(crankAngle + Math.PI);

    el.spokesRear.setAttribute('transform', `rotate(${fmt(wheelDeg)} ${cfg.wheels.rear.x} ${cfg.wheels.rear.y})`);
    el.spokesFront.setAttribute('transform', `rotate(${fmt(wheelDeg)} ${cfg.wheels.front.x} ${cfg.wheels.front.y})`);
    el.cogRear.setAttribute('transform', `rotate(${fmt(wheelDeg)} ${cfg.wheels.rear.x} ${cfg.wheels.rear.y})`);
    el.crankNear.setAttribute('transform', `rotate(${fmt(crankDeg)} ${cfg.bb.x} ${cfg.bb.y})`);
    el.crankFar.setAttribute('transform', `rotate(${fmt(crankFarDeg)} ${cfg.bb.x} ${cfg.bb.y})`);

    // Pedals: opposite points on the crank circle.
    const cos = Math.cos(crankAngle);
    const sin = Math.sin(crankAngle);
    const nearPedal = { x: cfg.bb.x + cfg.crankLen * cos, y: cfg.bb.y + cfg.crankLen * sin };
    const farPedal = { x: cfg.bb.x - cfg.crankLen * cos, y: cfg.bb.y - cfg.crankLen * sin };
    el.pedalNear.setAttribute('transform', `translate(${fmt(nearPedal.x)} ${fmt(nearPedal.y)})`);
    el.pedalFar.setAttribute('transform', `translate(${fmt(farPedal.x)} ${fmt(farPedal.y)})`);

    // Feet sit on pedals; ankles are offset in the foot group's local space.
    el.footNear.setAttribute('transform', `translate(${fmt(nearPedal.x)} ${fmt(nearPedal.y)})`);
    el.footFar.setAttribute('transform', `translate(${fmt(farPedal.x)} ${fmt(farPedal.y)})`);

    const off = cfg.footAnkleOffset;
    const nearAnkle = { x: nearPedal.x + off.x, y: nearPedal.y + off.y };
    const farAnkle = { x: farPedal.x + off.x, y: farPedal.y + off.y };

    const nearLeg = solveLeg(cfg.hips.near, nearAnkle, cfg.thighLen, cfg.shinLen);
    const farLeg = solveLeg(cfg.hips.far, farAnkle, cfg.thighLen, cfg.shinLen);

    setSegment('thigh-near', cfg.hips.near, nearLeg.knee);
    setSegment('shin-near', nearLeg.knee, nearLeg.ankle);
    setSegment('thigh-far', cfg.hips.far, farLeg.knee);
    setSegment('shin-far', farLeg.knee, farLeg.ankle);

    // Chain links travel with the chainring rim.
    const dashRaw = crankAngle * cfg.chainringR;
    const dashOffset = -(wrap(dashRaw, cfg.chainDashPeriod));
    el.chainLinks.setAttribute('stroke-dashoffset', fmt(dashOffset));

    // Parallax layers (scroll left as the rider travels right).
    const offsets = {};
    for (const layer of SCROLL_LAYERS) {
      const entry = el.scrollLayers[layer.key];
      if (!entry) continue;
      const offset = -wrap(t * entry.speed, entry.period);
      entry.node.setAttribute('transform', `translate(${fmt(offset)} 0)`);
      offsets[layer.key] = offset;
    }

    // Clouds wrap around the viewBox with a soft margin.
    const { width: W, margin: M } = cfg.cloudWrap;
    const span = W + 2 * M;
    const clouds = cloudNodes.map((cloud) => {
      const x = wrap(cloud.baseX - t * cloud.speed + M, span) - M;
      cloud.node.setAttribute('transform', `translate(${fmt(x)} ${fmt(cloud.y)}) scale(${cloud.scale})`);
      return { baseX: cloud.baseX, y: cloud.y, scale: cloud.scale, speed: cloud.speed, x };
    });

    lastPose = {
      time: t,
      wheelAngle,
      crankAngle,
      wheelAngleDeg: wheelDeg,
      crankAngleDeg: crankDeg,
      nearPedal,
      farPedal,
      nearKnee: nearLeg.knee,
      farKnee: farLeg.knee,
      nearAnkle: nearLeg.ankle,
      farAnkle: farLeg.ankle,
      nearHip: { ...cfg.hips.near },
      farHip: { ...cfg.hips.far },
      chainDashOffset: dashOffset,
      offsets,
      clouds,
    };
    return lastPose;
  }

  // ---------------------------------------------------------------------------
  // Public debug / test API
  // ---------------------------------------------------------------------------
  function getState() {
    if (!lastPose) poseAt(runtime.time);
    const p = lastPose;
    return {
      time: runtime.time,
      running: runtime.running,
      frames: runtime.frames,
      wheelAngleDeg: p.wheelAngleDeg,
      crankAngleDeg: p.crankAngleDeg,
      wheelAngleRad: p.wheelAngle,
      crankAngleRad: p.crankAngle,
      chainDashOffset: p.chainDashOffset,
      nearPedal: { ...p.nearPedal },
      farPedal: { ...p.farPedal },
      nearKnee: { ...p.nearKnee },
      farKnee: { ...p.farKnee },
      nearAnkle: { ...p.nearAnkle },
      farAnkle: { ...p.farAnkle },
      nearHip: { ...p.nearHip },
      farHip: { ...p.farHip },
      offsets: { ...p.offsets },
      clouds: p.clouds.map((c) => ({ ...c })),
    };
  }

  function setTime(seconds) {
    const t = Number(seconds);
    if (!Number.isFinite(t)) throw new TypeError('setTime(seconds) requires a finite number');
    runtime.time = t;
    poseAt(t);
    return getState();
  }

  function pause() {
    runtime.running = false;
    runtime.lastNow = null;
    if (runtime.rafId != null) {
      cancelAnimationFrame(runtime.rafId);
      runtime.rafId = null;
    }
  }

  function resume() {
    if (runtime.running) return;
    runtime.running = true;
    runtime.lastNow = null;
    scheduleFrame();
  }

  function isRunning() {
    return runtime.running;
  }

  // ---------------------------------------------------------------------------
  // Animation loop: all motion is a deterministic function of elapsed time.
  // ---------------------------------------------------------------------------
  const MAX_DT = 0.05; // seconds; avoids large jumps after tab switches

  function frame(now) {
    runtime.rafId = null;
    if (!runtime.running) return;
    if (runtime.lastNow == null) runtime.lastNow = now;
    const elapsed = (now - runtime.lastNow) / 1000;
    const dt = Math.min(Math.max(elapsed, 0), MAX_DT);
    runtime.lastNow = now;
    if (dt > 0) {
      runtime.time += dt;
      runtime.frames += 1;
      poseAt(runtime.time);
    }
    scheduleFrame();
  }

  function scheduleFrame() {
    if (runtime.rafId == null && runtime.running) {
      runtime.rafId = requestAnimationFrame(frame);
    }
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      runtime.lastNow = null;
    });
  }

  const api = {
    version: CONFIG.version,
    config: CONFIG,
    getState,
    setTime,
    pause,
    resume,
    isRunning,
  };

  // Start with a complete t = 0 pose so the scene is never blank, then animate.
  runtime.time = 0;
  poseAt(0);

  window.__pelicanRide = api;
  scheduleFrame();
})();
