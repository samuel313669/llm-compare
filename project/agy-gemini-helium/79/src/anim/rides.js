// Dynamic animated empty floats (NO people!), rafts, racing mats, lounge beds, conveyor rings,
// Giant Funnel swing, Space Bowl spiral, U-Halfpipe pendulum, Sky Tower windsock, Castle wheel/bucket,
// and distant bay sailboats & cruise ship.

import { FLOAT_COLORS, PAL, RAINBOW_LANES } from '../palette.js';
import { clamp, lerp, buildFrame, v3Add, v3Scale, mulberry32 } from '../math.js';
import { sampleWaveHeight, wavePoolHalfWidth } from './events_helpers.js';

// Helper to pack an instance transform into Float32Array (16 floats per instance: modelMat4?)
// Even simpler & faster in GLSL: pos3 + scale3 + color3 + yaw1 + pitch1 + roll1 = 12 floats!
export function pushInstance(arr, x, y, z, sx, sy, sz, col, yaw = 0, pitch = 0, roll = 0) {
  arr.push(x, y, z, sx, sy, sz, col[0], col[1], col[2], yaw, pitch, roll);
}

// Compute physically paced slide progress (gravity accel downhill, water drag uphill)
function slideParam(t, speed, phase, power = 1.35) {
  const raw = ((t * speed + phase) % 1 + 1) % 1;
  return Math.pow(raw, power);
}

export function createRideSimulator(poolsData, slidesData) {
  const rng = mulberry32(7979);
  // Pre-seed 16 drifting empty rings & 4 lounge beds inside Super Wave Pool
  const waveFloaters = [];
  for (let i = 0; i < 16; i++) {
    const z = -2 + rng() * 25;
    const hw = (wavePoolHalfWidth(z) - 3.5);
    waveFloaters.push({
      baseX: (rng() * 2 - 1) * hw,
      baseZ: z,
      phase: rng() * Math.PI * 2,
      col: FLOAT_COLORS[i % FLOAT_COLORS.length],
      isBed: i < 4,
      yaw: rng() * Math.PI * 2,
    });
  }

  // Pre-seed 18 drifting empty swim rings around the Lazy River loop
  const riverRings = [];
  for (let i = 0; i < 18; i++) {
    riverRings.push({
      offset: i / 18 + (rng() - 0.5) * 0.015,
      laneOff: (rng() - 0.5) * 4.2,
      col: FLOAT_COLORS[(i * 3) % FLOAT_COLORS.length],
      spin: rng() * Math.PI * 2,
      isDouble: i % 5 === 0,
    });
  }

  return function updateRides(time, ev) {
    const rings = [];    // Instanced voxel donut swim rings
    const boxes = [];    // Instanced voxel boxes (mats, rafts, beds, bucket, wheel, flags, boats, sails!)

    // === 1. Super Wave Pool empty rings & inflatable lounge beds ===
    for (const wf of waveFloaters) {
      // Slight gentle horizontal drift + shoreward wave surge!
      const surge = ev.waveActive ? Math.sin(clamp((ev.waveLocalT - 0.5) / 6.5, 0, 1) * Math.PI) * 2.2 : 0;
      const x = wf.baseX + Math.sin(time * 0.35 + wf.phase) * 0.9;
      const z = Math.min(26.5, wf.baseZ + Math.cos(time * 0.28 + wf.phase) * 0.7 + surge);
      // Sample wave slightly lagged (~0.22s behind!) for authentic buoyant inertia
      const s0 = sampleWaveHeight(x, z, time - 0.22, ev);
      const sz = sampleWaveHeight(x, z + 0.6, time - 0.22, ev);
      const sx = sampleWaveHeight(x + 0.6, z, time - 0.22, ev);
      const pitch = Math.atan2(sz.h - s0.h, 0.6) * 0.85;
      const roll = -Math.atan2(sx.h - s0.h, 0.6) * 0.85;
      const y = 1.75 + s0.h + 0.14;
      if (wf.isBed) {
        pushInstance(boxes, x, y, z, 1.35, 0.22, 2.35, wf.col, wf.yaw + Math.sin(time * 0.2 + wf.phase) * 0.12, pitch, roll);
        pushInstance(boxes, x, y + 0.18, z - 0.75, 1.2, 0.2, 0.5, PAL.white, wf.yaw + Math.sin(time * 0.2 + wf.phase) * 0.12, pitch, roll);
      } else {
        pushInstance(rings, x, y, z, 1.0, 1.0, 1.0, wf.col, wf.yaw + time * 0.15, pitch, roll);
      }
    }

    // === 2. Lazy River drifting empty swim rings (synced with water flow!) ===
    const rSpeed = 0.0095; // ~5m/s steady gentle current along 500m loop
    for (const rr of riverRings) {
      const u = (rr.offset + time * rSpeed) % 1;
      const { pos, tan } = poolsData.riverSpline.sampleT(u);
      const { right } = buildFrame(tan);
      const px = pos[0] + right[0] * rr.laneOff;
      const pz = pos[2] + right[2] * rr.laneOff;
      const py = 1.88 + Math.sin(time * 2.2 + rr.spin) * 0.04;
      const yaw = Math.atan2(tan[0], tan[2]);
      if (rr.isDouble) {
        pushInstance(rings, px - tan[0] * 0.48, py, pz - tan[2] * 0.48, 0.88, 0.95, 0.88, rr.col, yaw, 0, 0);
        pushInstance(rings, px + tan[0] * 0.48, py, pz + tan[2] * 0.48, 0.88, 0.95, 0.88, PAL.lemon, yaw, 0, 0);
      } else {
        pushInstance(rings, px, py, pz, 1.0, 1.0, 1.0, rr.col, rr.spin + time * 0.25, Math.sin(time * 1.9 + rr.spin) * 0.06, 0);
      }
    }

    // === 3. Slide Floats (empty rings, rafts, mats following real slide curves!) ===
    const placeOnSpline = (spline, tNorm, col, scale = 1.0, kind = 'ring', yawSpin = 0) => {
      const { pos, tan } = spline.sampleT(clamp(tNorm, 0, 1));
      const yaw = Math.atan2(tan[0], tan[2]);
      const pitch = -Math.asin(clamp(tan[1], -0.99, 0.99));
      const py = pos[1] + 0.36 * scale;
      if (kind === 'mat') {
        pushInstance(boxes, pos[0], py - 0.12, pos[2], 1.15 * scale, 0.18, 1.75 * scale, col, yaw, pitch, 0);
      } else if (kind === 'raft') {
        pushInstance(rings, pos[0], py + 0.08, pos[2], 1.65 * scale, 1.25, 1.65 * scale, col, yaw + yawSpin, pitch, 0);
      } else {
        pushInstance(rings, pos[0], py, pos[2], 0.92 * scale, 0.92, 0.92 * scale, col, yaw + yawSpin, pitch, 0);
      }
    };

    // Vertical Drop Launch Tube (synced to EventDirector!)
    if (ev.dropActive && ev.dropLocalT < 2.0) {
      // Waiting inside glass capsule at top!
      const cp = slidesData.dropCapsulePos;
      pushInstance(rings, cp[0], cp[1] - 0.65, cp[2], 0.92, 1.0, 0.92, PAL.lemon, time * 0.4, 0, 0);
    } else if (ev.dropActive) {
      placeOnSpline(slidesData.dropSpline, Math.pow(ev.dropTubeProgress, 1.25), PAL.lemon, 0.96, 'ring');
    } else {
      // Occasional idle empty ring outside peak show
      placeOnSpline(slidesData.dropSpline, slideParam(time, 0.24, 0.3, 1.4), PAL.skyBlue, 0.92, 'ring');
    }

    // Vertical 360° Loop Slide
    placeOnSpline(slidesData.loopSpline, slideParam(time, 0.18, 0.1, 1.0), PAL.pink, 0.94, 'ring');
    placeOnSpline(slidesData.loopSpline, slideParam(time, 0.18, 0.6, 1.0), PAL.lemon, 0.94, 'ring');

    // Double Helix Twin Tubes
    placeOnSpline(slidesData.helixSplineA, slideParam(time, 0.14, 0.15, 1.15), PAL.pink, 0.9, 'ring');
    placeOnSpline(slidesData.helixSplineA, slideParam(time, 0.14, 0.65, 1.15), PAL.white, 0.9, 'ring');
    placeOnSpline(slidesData.helixSplineB, slideParam(time, 0.135, 0.4, 1.15), PAL.mint, 0.9, 'ring');
    placeOnSpline(slidesData.helixSplineB, slideParam(time, 0.135, 0.9, 1.15), PAL.skyBlue, 0.9, 'ring');

    // 6-Lane Rainbow Racer Mats!
    for (let lane = 0; lane < 6; lane++) {
      const p = ev.raceActive
        ? clamp(ev.raceProgress * ev.laneSpeeds[lane], 0, 1)
        : slideParam(time, 0.15, lane * 0.16, 1.1);
      placeOnSpline(slidesData.rainbowSplines[lane], p, RAINBOW_LANES[lane], 1.0, 'mat');
    }

    // Giant Funnel (Tornado) swinging raft pendulum physics!
    const fT = (time * 0.11) % 1;
    if (fT < 0.28) {
      placeOnSpline(slidesData.funnelInSpline, fT / 0.28, PAL.coral, 1.05, 'raft');
    } else {
      const u = (fT - 0.28) / 0.72;
      const [fx, fy, fz] = slidesData.funnelCenter;
      const swingAng = Math.sin(u * Math.PI * 5.0) * (1 - u * 0.72) * 1.15;
      const depth = lerp(11.5, 2.5, u);
      const r = 2.0 + (depth / 14.0) * 7.5 - 0.8;
      const rx = fx + Math.sin(swingAng) * r;
      const ry = (fy - (depth / 14.0) * 2.2) - Math.cos(swingAng) * r;
      const rz = fz + depth;
      pushInstance(rings, rx, ry, rz, 1.55, 1.25, 1.55, PAL.coral, 0, 0, swingAng);
    }

    // Giant Space Bowl inward-spiral acceleration physics!
    const bT = (time * 0.13 + 0.35) % 1;
    if (bT < 0.22) {
      placeOnSpline(slidesData.bowlInSpline, bT / 0.22, PAL.lemon, 0.98, 'ring');
    } else {
      const u = (bT - 0.22) / 0.78;
      const [bx, by, bz] = slidesData.bowlCenter;
      const r = lerp(7.6, 1.0, Math.pow(u, 0.85));
      const ang = u * u * Math.PI * 8.0 + u * Math.PI * 3.0;
      const ry = by + Math.pow(clamp((r - 1.8) / 6.5, 0, 1), 0.75) * 6.5 + 0.35;
      const drop = u > 0.92 ? -(u - 0.92) * 45 : 0;
      pushInstance(rings, bx + Math.cos(ang) * r, ry + drop, bz + Math.sin(ang) * r, 1.05, 1.0, 1.05, PAL.lemon, -ang, 0, 0.35 * (1 - u));
    }

    // U-Halfpipe Boomerang pendulum motion!
    const uPend = 0.5 + 0.44 * Math.sin(time * 1.15) * (0.75 + 0.25 * Math.cos(time * 0.35));
    placeOnSpline(slidesData.uSpline, uPend, PAL.skyBlue, 1.25, 'raft', time * 0.5);

    // Black Hole Dark Tube (briefly visible entering & splashing out!)
    placeOnSpline(slidesData.blackSpline, slideParam(time, 0.16, 0.25, 1.15), PAL.crystalCyan, 0.95, 'ring');

    // Family 4-Person Raft & Parent-Child Dual Tubes
    placeOnSpline(slidesData.familySpline, slideParam(time, 0.12, 0.05, 1.1), PAL.coral, 1.25, 'raft', time * 0.4);
    placeOnSpline(slidesData.familySpline, slideParam(time, 0.12, 0.55, 1.1), PAL.skyBlue, 1.25, 'raft', time * 0.35);
    placeOnSpline(slidesData.pcSplineA, slideParam(time, 0.16, 0.1, 1.1), PAL.lemon, 0.9, 'ring');
    placeOnSpline(slidesData.pcSplineB, slideParam(time, 0.16, 0.6, 1.1), PAL.pink, 0.9, 'ring');

    // Water Coaster rafts blasted uphill by trough jets!
    placeOnSpline(slidesData.coasterSpline, slideParam(time, 0.095, 0.1, 1.0), PAL.lemon, 1.1, 'raft');
    placeOnSpline(slidesData.coasterSpline, slideParam(time, 0.095, 0.6, 1.0), PAL.pink, 1.1, 'raft');

    // === 4. Conveyor Belt empty rings climbing back up all 3 towers ===
    for (let c = 0; c < slidesData.conveyors.length; c++) {
      const sp = slidesData.conveyors[c];
      for (let k = 0; k < 4; k++) {
        const t = ((time * 0.09 + k * 0.25) % 1);
        placeOnSpline(sp, t, FLOAT_COLORS[(c * 2 + k) % FLOAT_COLORS.length], 0.85, 'ring');
      }
    }

    // === 5. Kids Splash Castle: Giant Tipping Bucket + Rotating Water Wheel ===
    const [bpx, bpy, bpz] = poolsData.bucketPivot;
    const ba = ev.bucketAngle;
    // Pivot transform offsets for tipping bucket shell (bucket center sits slightly above pivot!)
    const bCy = bpy + Math.cos(ba) * 1.1;
    const bCz = bpz + Math.sin(ba) * 1.1;
    pushInstance(boxes, bpx, bCy, bCz, 4.4, 2.75, 3.2, PAL.lemon, 0, ba, 0);
    pushInstance(boxes, bpx, bCy + Math.cos(ba) * 0.8, bCz + Math.sin(ba) * 0.8, 4.6, 0.55, 3.4, PAL.skyBlue, 0, ba, 0);
    pushInstance(boxes, bpx, bCy - Math.cos(ba) * 0.8, bCz - Math.sin(ba) * 0.8, 4.6, 0.45, 3.4, PAL.white, 0, ba, 0);
    // Water level inside bucket (hidden when emptied)
    if (ev.bucketFill > 0.15 && ba < 0.7) {
      pushInstance(boxes, bpx, bpy + Math.cos(ba) * (0.3 + ev.bucketFill * 0.8), bpz + Math.sin(ba) * 0.8, 3.9, 0.35, 2.7, PAL.poolFloor, 0, ba, 0);
    }

    // Rotating Castle Water Wheel
    const [wx, wy, wz] = poolsData.wheelPos;
    const wSpin = time * 1.35;
    for (let s = 0; s < 6; s++) {
      const ang = wSpin + (s / 6) * Math.PI * 2;
      pushInstance(boxes, wx + Math.cos(ang) * 1.6, wy + Math.sin(ang) * 1.6, wz, 0.55, 0.55, 1.3, s % 2 === 0 ? PAL.pink : PAL.skyBlue, 0, 0, ang);
    }
    pushInstance(boxes, wx, wy, wz, 0.8, 0.8, 1.6, PAL.lemon, 0, 0, wSpin);

    // Sky Tower Fluttering Windsock
    const [wsx, wsy, wsz] = slidesData.windsockAnchor;
    for (let s = 0; s < 4; s++) {
      const flutter = Math.sin(time * 4.5 - s * 1.1) * (0.12 + s * 0.08);
      pushInstance(boxes, wsx + 0.6 + s * 0.85, wsy + flutter - s * 0.12, wsz + flutter * 0.4, 0.85, 0.65 - s * 0.08, 0.65 - s * 0.08, s % 2 === 0 ? PAL.coral : PAL.white, 0, 0, flutter * 0.4);
    }

    // === 6. Distant Ocean Bay Sailboats & Cruise Ship! ===
    for (let s = 0; s < 4; s++) {
      const bx = -120 + s * 125 + Math.sin(time * 0.06 + s * 2) * 35;
      const bz = -200 - (s % 2) * 48 + Math.cos(time * 0.05 + s) * 12;
      const bob = Math.sin(time * 1.2 + s) * 0.18;
      // White hull + tall crisp triangular sail blocks
      pushInstance(boxes, bx, 0.6 + bob, bz, 8.5, 1.8, 3.2, PAL.white, 0.15, 0, bob * 0.05);
      pushInstance(boxes, bx - 0.5, 5.2 + bob, bz, 0.45, 7.5, 0.45, PAL.whiteSoft, 0.15, 0, 0);
      pushInstance(boxes, bx + 1.5, 4.6 + bob, bz, 3.4, 5.8, 0.4, PAL.white, 0.15, 0, 0);
      pushInstance(boxes, bx + 2.8, 3.4 + bob, bz, 2.0, 3.0, 0.4, s % 2 === 0 ? PAL.skyLight : PAL.lemon, 0.15, 0, 0);
    }
    // Large gleaming white-and-blue Cruise Ship far in NE bay
    const shipX = 160 + ((time * 2.4) % 420) - 210;
    const shipZ = -258;
    const sBob = Math.sin(time * 0.7) * 0.22;
    pushInstance(boxes, shipX, 2.4 + sBob, shipZ, 44, 5.2, 10.5, PAL.cruiseHull, 0, 0, sBob * 0.01);
    pushInstance(boxes, shipX, 4.8 + sBob, shipZ, 45, 1.2, 10.8, PAL.cruiseStripe, 0, 0, 0);
    pushInstance(boxes, shipX - 2, 7.5 + sBob, shipZ, 30, 5.0, 8.4, PAL.white, 0, 0, 0);
    pushInstance(boxes, shipX - 3, 11.4 + sBob, shipZ, 20, 3.5, 7.0, PAL.white, 0, 0, 0);
    pushInstance(boxes, shipX - 8, 15.0 + sBob, shipZ, 4.5, 4.2, 4.2, PAL.cruiseStripe, 0, 0, 0);
    pushInstance(boxes, shipX - 8, 17.5 + sBob, shipZ, 4.6, 1.4, 4.3, PAL.lemon, 0, 0, 0);

    return {
      rings: new Float32Array(rings),
      ringCount: rings.length / 12,
      boxes: new Float32Array(boxes),
      boxCount: boxes.length / 12,
    };
  };
}
