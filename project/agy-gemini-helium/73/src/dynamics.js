// Deterministic simulation & choreography engine (purely function of simTime t so videoExport is 100% reproducible at 3fps or 60fps!).

import { m4, v3, lerp, clamp, smoothstep, pulse, evalCatmullRom, lerpAngle, TAU } from './math.js';
import { syncGroupTransforms } from './props_boats.js';
import { QUAY_Y, WATER_Y } from './props_world.js';

export const TOUR_DURATION = 60.0;

// Departing boat path for Boat 0 (`海音丸`) looping gracefully out past the breakwater & back into berth!
const DEPART_PATH = [
  [3.90, 0, -0.20],
  [4.85, 0, 1.45],
  [6.15, 0, 3.85],
  [8.60, 0, 5.20],
  [11.40, 0, 4.30],
  [12.40, 0, 1.30],
  [11.90, 0, -1.90],
  [11.10, 0, 2.80],
  [8.90, 0, 6.20],
  [5.40, 0, 5.00],
  [3.95, 0, 2.40],
  [3.90, 0, -0.20],
];

// Harbor cat stroll waypoints around dry/sheltered West pier (different route per cycle!)
const CAT_ROUTES = [
  [[-7.35, QUAY_Y, 6.85], [-6.3, QUAY_Y, 5.4], [-4.8, QUAY_Y, 4.9], [-4.65, QUAY_Y, 3.4], [-5.8, QUAY_Y, 4.1], [-7.35, QUAY_Y, 6.85]],
  [[-7.35, QUAY_Y, 6.85], [-6.8, QUAY_Y, 5.2], [-6.2, QUAY_Y, 3.3], [-4.9, QUAY_Y, 2.3], [-5.6, QUAY_Y, 3.9], [-7.35, QUAY_Y, 6.85]],
];

function computeGust(t, manualGustOffset = -999) {
  // Periodic gusts travelling from sea (+X,+Z) toward quay every ~24s, or manual 'G' trigger
  const mod = t % 24.0;
  let active = pulse(mod, 11.5, 19.5, 2.2);
  let progress = clamp((mod - 11.5) / 8.0, 0, 1);
  if (manualGustOffset >= 0 && manualGustOffset < 7.0) {
    active = Math.max(active, pulse(manualGustOffset, 0, 7.0, 1.6));
    progress = clamp(manualGustOffset / 7.0, 0, 1);
  }
  const gustPos = lerp(16.0, -14.0, progress);
  return { strength: active, gustPos };
}

function computeCloud(t) {
  // Thin cloud slowly slides over sun; around t=46..53s dims briefly so lighthouse lights up in daylight!
  const cyc = (t % 60.0);
  const pass1 = pulse(cyc, 22.0, 32.0, 3.2) * 0.55;
  const pass2 = pulse(cyc, 45.0, 54.0, 2.6) * 0.92;
  const cloudStrength = Math.max(pass1, pass2);
  const cx = lerp(13.0, -13.0, ((t * 0.045) % 1.0));
  const cz = lerp(9.0, -10.0, ((t * 0.032 + 0.25) % 1.0));
  const lighthouseBeam = smoothstep(0.62, 0.85, pass2);
  return { cloudStrength, cloudCenter: [cx, cz], cloudDim: cloudStrength * 0.65, lighthouseBeam };
}

function computeRainAndRainbow(t) {
  // Rain breathes gently between light drizzle (0.34) and moderate sunshower (0.95)
  const wave = 0.5 + 0.5 * Math.sin(t * 0.165 - 0.8);
  const rainStrength = lerp(0.32, 0.96, wave);
  // Subtle pale rainbow appears when rain briefly lightens!
  const rainbow = smoothstep(0.56, 0.36, rainStrength);
  return { rainStrength, rainbow };
}

function computeDepartBoat(t) {
  // Boat 0 departs once per 60s cycle (t in [35.5, 58.5]), moored gently otherwise!
  const cyc = t % 60.0;
  const s = clamp((cyc - 35.5) / 23.0, 0, 1);
  if (cyc < 35.5 || cyc > 58.5) {
    return { active: false, pos: [3.9, 0, -0.2], yaw: Math.PI * 0.36, wakeStrength: 0 };
  }
  const u = smoother(s);
  const p = evalCatmullRom(DEPART_PATH, u, false);
  const pAhead = evalCatmullRom(DEPART_PATH, Math.min(1, u + 0.015), false);
  const dx = pAhead[0] - p[0], dz = pAhead[2] - p[2];
  const yaw = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : Math.PI * 0.36;
  const wakeStrength = pulse(s, 0.05, 0.92, 0.12);
  return { active: true, pos: p, yaw, wakeStrength };
}

function smoother(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

// Pre-allocated flat arrays for shader uniforms
const ripplesFlat = new Float32Array(24);
const boatFootFlat = new Float32Array(16);

export function updateSimulation(scene, t, camEye, envOut, manualGustOffset = -999) {
  const { strength: windStrength, gustPos } = computeGust(t, manualGustOffset);
  const { cloudStrength, cloudCenter, cloudDim, lighthouseBeam } = computeCloud(t);
  const { rainStrength, rainbow } = computeRainAndRainbow(t);
  const depart = computeDepartBoat(t);

  envOut.time = t;
  envOut.windStrength = windStrength;
  envOut.windDir = [-0.71, -0.71]; // sea -> quay!
  envOut.gustPos = gustPos;
  envOut.cloudCenter = cloudCenter;
  envOut.cloudStrength = cloudStrength;
  envOut.cloudDim = cloudDim;
  envOut.rainStrength = rainStrength;
  envOut.rainbow = rainbow;
  envOut.godRayFactor = (1.0 - cloudStrength * 0.68) * (0.85 + 0.15 * Math.sin(t * 0.8));
  envOut.lighthouseBeam = lighthouseBeam;
  envOut.wakeBoat = [depart.pos[0], depart.pos[2], depart.wakeStrength];
  envOut.wakeYaw = depart.yaw;

  // Lighthouse lantern pulse + beam rotation when daylight dims slightly!
  if (scene.lighthouseLantern) {
    scene.lighthouseLantern.emissive = 0.25 + lighthouseBeam * 0.95;
  }
  if (scene.lighthouseBeam) {
    m4.fromTRS(scene.lighthouseBeam.matrix, [8.1, 1.69 + 3.44, 1.25], [0, t * 0.95, 0]);
  }

  // Wake disturbance helper (sequentially rocks buoys & moored boats as wake arrives!)
  const wakeWaveAt = (x, z) => {
    if (depart.wakeStrength <= 0.01) return 0;
    const d = Math.hypot(x - depart.pos[0], z - depart.pos[2]);
    return Math.exp(-Math.pow((d - 2.6) / 2.2, 2)) * Math.sin(d * 3.8 - t * 6.5) * depart.wakeStrength;
  };

  // --- 1. Update Boats (independent bobbing/rolling + departing Boat 0 + spinning radar domes!) ---
  scene.boats.forEach((b, idx) => {
    const ww = wakeWaveAt(b.homeX, b.homeZ);
    let bx = b.homeX, bz = b.homeZ, yaw = b.homeYaw;
    let roll = Math.sin(t * (1.1 + idx * 0.19) + b.phase) * 0.032 + ww * 0.075;
    let pitch = Math.cos(t * (0.95 + idx * 0.15) + b.phase) * 0.022 + ww * 0.04;
    let by = WATER_Y + Math.sin(t * (1.25 + idx * 0.22) + b.phase) * 0.036 + ww * 0.055;

    if (b.isDeparting && depart.active) {
      bx = depart.pos[0];
      bz = depart.pos[2];
      yaw = depart.yaw;
      roll = Math.sin(t * 2.2) * 0.045;
      pitch = -0.025 * depart.wakeStrength;
    }

    m4.fromTRS(b.group.matrix, [bx, by, bz], [pitch, yaw, roll]);
    syncGroupTransforms(b.group);

    if (b.radarItem) {
      const spin = m4.fromTRS(m4.create(), [0, 1.76, -b.length * 0.02 + 0.18], [0, t * (2.6 + idx * 0.4), 0]);
      m4.multiply(b.radarItem.matrix, b.group.matrix, spin);
    }

    // Write boat footprint to water shader foam array
    boatFootFlat[idx * 4] = bx;
    boatFootFlat[idx * 4 + 1] = bz;
    boatFootFlat[idx * 4 + 2] = b.length * 0.54;
    boatFootFlat[idx * 4 + 3] = yaw;
  });
  envOut.boatFootFlat = boatFootFlat;

  // Dynamic bow mooring line connecting bollard (3.8, -3.62) -> Boat 0 bow while moored!
  if (scene.dynamicRope) {
    scene.dynamicRope.hidden = depart.active;
    if (!depart.active) {
      const bob = Math.sin(t * 1.25) * 0.036;
      const p0 = [3.8, QUAY_Y + 0.28, -3.62];
      const p1 = [3.9 + Math.sin(Math.PI * 0.36) * 1.35, 0.58 + bob, -0.2 + Math.cos(Math.PI * 0.36) * 1.35];
      const dir = v3.sub(p1, p0);
      const len = v3.len(dir);
      const ry = Math.atan2(dir[0], dir[2]);
      m4.fromTRS(scene.dynamicRope.matrix, p0, [0, ry, 0], [1, 1, len]);
    }
  }

  // Distant fishing trawler cruising behind the far misty breakwater
  if (scene.distantBoat) {
    const dt = (t * 0.85) % 48.0;
    const dx = lerp(-24.0, 38.0, dt / 48.0);
    m4.fromTRS(scene.distantBoat.matrix, [dx, -3.0 + Math.sin(t * 1.1) * 0.05, -26.5], [0, Math.PI * 0.5, Math.sin(t * 1.3) * 0.02]);
    syncGroupTransforms(scene.distantBoat);
  }

  // --- 2. Update Floating Buoys (wake ripple sequential bob!) ---
  scene.buoys.forEach((buoy) => {
    const ww = wakeWaveAt(buoy.baseX, buoy.baseZ);
    const y = WATER_Y + Math.sin(t * 1.8 + buoy.phase) * 0.045 + ww * 0.14;
    const rx = Math.sin(t * 1.5 + buoy.phase) * 0.08 + ww * 0.22;
    const rz = Math.cos(t * 1.3 + buoy.phase) * 0.07;
    m4.fromTRS(buoy.item.matrix, [buoy.baseX, y, buoy.baseZ], [rx, buoy.phase, rz]);
  });

  // --- 3. Sequential Gust Response: Flags, Windsock, Drying Net & Hillside Tree Canopies! ---
  const gustAt = (x, z) => {
    const proj = x * 0.7 + z * 0.7;
    return Math.exp(-Math.pow((proj - gustPos) * 0.22, 2)) * windStrength;
  };
  scene.swayProps.forEach((sp) => {
    const gLocal = gustAt(sp.basePos[0], sp.basePos[2]);
    if (sp.kind === 'windsock') {
      const yaw = Math.PI * 0.75 + Math.sin(t * 2.2 + sp.phase) * (0.14 + gLocal * 0.25);
      const droop = lerp(-0.52, 0.06, clamp(0.32 + gLocal * 0.9, 0, 1)) + Math.sin(t * 5.2 + sp.phase) * 0.05;
      m4.fromTRS(sp.item.matrix, sp.basePos, [0, yaw, droop], [1 + gLocal * 0.18, 1, 1]);
    } else if (sp.kind === 'flag') {
      const yaw = Math.PI * 0.78 + Math.sin(t * 3.1 + sp.phase) * (0.2 + gLocal * 0.35);
      m4.fromTRS(sp.item.matrix, sp.basePos, [Math.sin(t * 4.5 + sp.phase) * 0.08, yaw, -0.14 + gLocal * 0.16]);
    } else if (sp.kind === 'net') {
      const swing = (Math.sin(t * 1.8 + sp.phase) * 0.06 + gLocal * 0.28);
      m4.fromTRS(sp.item.matrix, sp.basePos, [swing, sp.baseYaw || 0, 0]);
    }
  });
  scene.treeCanopies.forEach((tc) => {
    const gLocal = gustAt(tc.basePos[0], tc.basePos[2]);
    const tilt = Math.sin(t * 1.6 + tc.phase) * 0.03 + gLocal * 0.14;
    m4.fromTRS(tc.item.matrix, tc.basePos, [tilt * 0.65, 0, -tilt * 0.85]);
  });

  // --- 4. Underwater Fish School (scatters smoothly when camera gets close to cutaway wall!) ---
  const fishDist = Math.hypot(camEye[0] - 4.2, camEye[1] + 1.0, camEye[2] - 6.8);
  const scatter = smoothstep(7.2, 3.8, fishDist);
  scene.fish.forEach((f, idx) => {
    const ang = t * f.speed + f.phase;
    let fx = f.home[0] + Math.cos(ang) * f.radius;
    let fz = f.home[2] + Math.sin(ang * 0.85) * (f.radius * 0.68);
    let fy = f.home[1] + Math.sin(ang * 1.6) * 0.14;
    // Dart away radially when viewer leans close!
    const dartAng = idx * 0.85 + 0.4;
    fx += Math.cos(dartAng) * scatter * 1.4;
    fz += Math.sin(dartAng) * scatter * 1.1;
    // Keep strictly inside cutaway basin!
    fx = clamp(fx, -1.6, 9.2);
    fz = clamp(fz, 0.2, 9.2);
    fy = clamp(fy, -2.15, -0.35);

    const dx = -Math.sin(ang) * f.speed;
    const dz = Math.cos(ang * 0.85) * 0.85 * f.speed;
    const yaw = Math.atan2(dx, dz) + Math.sin(t * (6.5 + scatter * 7.0) + f.phase) * 0.14;
    m4.fromTRS(f.item.matrix, [fx, fy, fz], [0, yaw, 0]);
  });

  // --- 5. Harbor Cat (`港猫`): rests dry under sampan in rain, strolls when drizzle thins, looks up at camera! ---
  const cat = scene.cat;
  if (cat) {
    const dryEnough = rainStrength < 0.56;
    const route = CAT_ROUTES[Math.floor(t / 60.0) % CAT_ROUTES.length];
    let catPos = [-7.55, 0.72, 7.18];
    let catYaw = 0.28;
    let bob = 0;

    if (dryEnough) {
      const strollU = pulse((t % 60.0), 8.0, 22.0, 3.0);
      if (strollU > 0.02) {
        const pt = evalCatmullRom(route, clamp(((t % 60.0) - 8.0) / 14.0, 0, 1), true);
        const pt2 = evalCatmullRom(route, clamp(((t % 60.0) - 7.8) / 14.0, 0, 1), true);
        catPos = [pt[0], QUAY_Y + 0.01, pt[2]];
        const dx = pt2[0] - pt[0], dz = pt2[2] - pt[2];
        catYaw = Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : 0.7;
        bob = Math.abs(Math.sin(t * 7.0)) * 0.015;
      }
    }
    m4.fromTRS(cat.group.matrix, [catPos[0], catPos[1] + bob, catPos[2]], [0, catYaw, 0]);
    syncGroupTransforms(cat.group);

    // Look up at camera when viewer zooms near!
    const distToCat = v3.dist(camEye, catPos);
    const lookWeight = smoothstep(7.5, 3.2, distToCat);
    const toCam = v3.sub(camEye, catPos);
    const targetYaw = Math.atan2(toCam[0], toCam[2]) - catYaw;
    const headYaw = lerpAngle(0, clamp(targetYaw, -0.85, 0.85), lookWeight);
    const headPitch = lerp(0.08, -0.44, lookWeight);
    const headLocal = m4.fromTRS(m4.create(), [0, 0.25, 0.16], [headPitch, headYaw, 0]);
    m4.multiply(cat.headItem.matrix, cat.group.matrix, headLocal);

    const tailLocal = m4.fromTRS(m4.create(), [0, 0.16, -0.14], [0, Math.sin(t * 2.4) * 0.25, 0]);
    m4.multiply(cat.tailItem.matrix, cat.group.matrix, tailLocal);
  }

  // --- 6. Seagulls (circling sky, floating on water, bollard gull startles & flies away when zoomed near!) ---
  scene.seagulls.forEach((g) => {
    let pos, rot, flap = 0;
    if (g.kind === 'bollard') {
      const dist = v3.dist(camEye, g.home);
      const startle = smoothstep(6.8, 3.6, dist);
      // Also flies off cleanly around t=12.5..17.5 in tour mode!
      const tourTakeoff = clamp((t % 60.0 - 11.4) / 4.2, 0, 1);
      const fly = Math.max(startle, smoothstep(0.0, 0.35, tourTakeoff) * (1 - smoothstep(0.85, 1.0, tourTakeoff)));
      if (fly < 0.02) {
        pos = [g.home[0], g.home[1], g.home[2]];
        rot = [0, 0.9 + Math.sin(t * 0.8) * 0.12, 0];
        flap = -0.35; // wings folded!
      } else {
        pos = [
          g.home[0] + fly * 5.2,
          g.home[1] + fly * 4.4 + Math.sin(t * 6.0) * 0.12,
          g.home[2] - fly * 3.8,
        ];
        rot = [-0.18, 2.2, -0.22];
        flap = Math.sin(t * 13.0 + g.phase) * 0.72;
      }
    } else if (g.kind === 'roof') {
      pos = [g.home[0], g.home[1] + Math.sin(t * 1.45 + 1.47) * 0.036, g.home[2]];
      rot = [0, 1.6 + Math.sin(t * 0.5 + 1) * 0.25, 0];
      flap = -0.35;
    } else if (g.kind === 'float') {
      pos = [g.home[0] + Math.sin(t * 0.3) * 0.35, WATER_Y + 0.05 + Math.sin(t * 1.6 + g.phase) * 0.035, g.home[2] + Math.cos(t * 0.25) * 0.22];
      rot = [0, Math.cos(t * 0.3) * 0.4, 0];
      flap = -0.32;
    } else {
      const a = t * 0.24 + g.phase;
      const radX = 5.4 + Math.sin(g.phase) * 1.8;
      const radZ = 4.2 + Math.cos(g.phase) * 1.4;
      pos = [g.home[0] * 0.35 + Math.cos(a) * radX, g.home[1] + Math.sin(t * 0.8 + g.phase) * 0.48, g.home[2] * 0.35 + Math.sin(a) * radZ];
      const yaw = Math.atan2(-Math.sin(a) * radX, Math.cos(a) * radZ);
      rot = [0, yaw, -0.24];
      flap = Math.sin(t * 4.8 + g.phase * 2.0) * 0.34;
    }
    m4.fromTRS(g.group.matrix, pos, rot);
    syncGroupTransforms(g.group);
    const wL = m4.fromTRS(m4.create(), [-0.06, 0.03, 0], [0, 0, flap]);
    const wR = m4.fromTRS(m4.create(), [0.06, 0.03, 0], [0, 0, -flap]);
    m4.multiply(g.wingL.matrix, g.group.matrix, wL);
    m4.multiply(g.wingR.matrix, g.group.matrix, wR);
  });

  // --- 7. Concentric Ripples on Harbor Surface ---
  const rCenters = [
    [-1.4, 3.8], [2.4, 5.2], [5.1, 2.4], [0.2, 1.1], [6.4, 7.6], [-1.8, 8.8],
  ];
  for (let i = 0; i < 6; i++) {
    ripplesFlat[i * 4] = rCenters[i][0] + Math.sin(i * 2.1 + Math.floor((t + i * 0.7) / 2.2)) * 0.6;
    ripplesFlat[i * 4 + 1] = rCenters[i][1] + Math.cos(i * 1.7 + Math.floor((t + i * 0.7) / 2.2)) * 0.6;
    ripplesFlat[i * 4 + 2] = ((t * 0.46 + i * 0.37) % 1.0);
    ripplesFlat[i * 4 + 3] = 0.72 + (i % 3) * 0.25;
  }
  envOut.ripplesFlat = ripplesFlat;
}

// Dynamic FX geometry emitter: warm-gold slanted sunshower rain streaks, falling edge drips, tetrapod foam puffs & faint sea mist!
export function emitWeatherFX(fxAlpha, fxAdd, camEye, camRight, camUp, env, scene) {
  const t = env.time;
  const rainAmt = env.rainStrength;
  const wind = env.windStrength;
  const count = Math.floor(160 + rainAmt * 190);
  const slantX = -0.34 - wind * 0.55;
  const slantZ = -0.20 - wind * 0.30;

  // Sunshower slanted golden-white rain streaks (sparkling gently in sunlight!)
  for (let i = 0; i < count; i++) {
    const h1 = Math.sin(i * 12.9898) * 43758.5453;
    const h2 = Math.sin(i * 78.233) * 43758.5453;
    const h3 = Math.sin(i * 39.425) * 43758.5453;
    const rx = (h1 - Math.floor(h1)) * 26 - 13;
    const rz = (h2 - Math.floor(h2)) * 26 - 13;
    const fall = ((t * (10.5 + (i % 5) * 1.3) + (h3 - Math.floor(h3)) * 16.0) % 16.0);
    const y = 14.0 - fall;
    const x = rx + fall * (slantX * 0.14);
    const z = rz + fall * (slantZ * 0.14);
    const len = 0.58 + (i % 4) * 0.14;
    const warm = (i % 3 === 0) && env.cloudStrength < 0.7;
    const col = warm ? [1.0, 0.94, 0.74] : [0.90, 0.98, 1.0];
    const alpha = (warm ? 0.36 : 0.24) * (1.0 - env.cloudStrength * 0.35);
    fxAdd.addStreak(
      [x, y, z],
      [x + slantX * len, y - len, z + slantZ * len],
      camEye,
      0.018,
      col,
      alpha
    );
  }

  // Falling edge droplets from warehouse awning, waiting room eaves, lamp hoods, and clear umbrella rim!
  scene.dripPoints.forEach((pt, i) => {
    const ph = ((t * 1.15 + i * 0.41) % 1.4);
    if (ph < 0.65) {
      const y = pt[1] - ph * ph * 2.8;
      if (y > QUAY_Y - 0.1) {
        fxAdd.addBillboard([pt[0], y, pt[2]], camRight, camUp, 0.055, 0.095, [1.0, 0.97, 0.85], 0.72 * (1 - ph));
      }
    }
  });

  // Gentle cel-shaded white foam puffs surging between breakwater tetrapods!
  const foamSpots = [
    [9.15, 0.08, -0.7], [9.18, 0.08, 0.45], [8.95, 0.08, 1.7], [8.45, 0.08, 2.55], [7.65, 0.08, 2.45],
  ];
  foamSpots.forEach(([fx, fy, fz], i) => {
    const ph = (t * 0.7 + i * 0.31) % 1.0;
    const size = 0.22 + Math.sin(ph * Math.PI) * 0.42;
    const alpha = Math.sin(ph * Math.PI) * 0.62;
    fxAlpha.addBillboard([fx + Math.sin(t + i) * 0.12, fy + ph * 0.18, fz], camRight, camUp, size, size * 0.55, [0.95, 0.99, 0.99], alpha);
  });

  // Subtle drifting distant anime sea mist bands beyond harbor!
  for (let i = 0; i < 6; i++) {
    const mx = ((t * 0.45 + i * 9.5) % 58) - 24;
    const mz = -16.0 - (i % 3) * 4.5;
    fxAlpha.addBillboard([mx, 0.6 + (i % 2) * 0.6, mz], camRight, camUp, 12.0, 2.6, [0.93, 0.98, 0.98], 0.16);
  }
}
