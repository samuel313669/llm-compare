import * as THREE from 'three';
import { getSupportBaseHeight, WATER_LEVEL, smoothstep01, smootherstep01 } from './terrain.js';

export const TRACK_GAUGE = 1.24;       // Center-to-center distance between left & right tubular rails (m)
export const RAIL_RADIUS = 0.095;      // Main running rail tube radius (m)
export const SPINE_RADIUS = 0.24;      // Central backbone steel spine tube radius (m)
export const SPINE_OFFSET = 0.58;      // Distance from rail centerline down (-U) to spine center (m)
export const GRAVITY = 9.81;

export const SECTION_META = {
  station:       { id: 'station',       name: '发车站台',       en: 'Station',          color: '#fbbf24' },
  lift:          { id: 'lift',          name: '链条爬升大坡',   en: 'Chain Lift Hill',  color: '#fb923c' },
  crest:         { id: 'crest',         name: '高空悬停俯瞰',   en: 'Sunset Overlook',  color: '#f472b6' },
  drop:          { id: 'drop',          name: '70° 惊险大俯冲', en: '70° First Drop',   color: '#ef4444' },
  banked_turn:   { id: 'banked_turn',   name: '侧倾高速弯道',   en: 'Banked Turn',      color: '#f59e0b' },
  vertical_loop: { id: 'vertical_loop', name: '360° 垂直大回环', en: 'Vertical Loop',    color: '#c084fc' },
  banked_turn_2: { id: 'banked_turn_2', name: '湖畔高速折返弯', en: 'Lakeside Turn',    color: '#38bdf8' },
  airtime_hills: { id: 'airtime_hills', name: '连续起伏驼峰',   en: 'Airtime Hills',    color: '#34d399' },
  neon_tunnel:   { id: 'neon_tunnel',   name: '霓虹发光隧道',   en: 'Neon Tunnel',      color: '#22d3ee' },
  brake_run:     { id: 'brake_run',     name: '磁力刹车回站',   en: 'Magnetic Brakes',  color: '#a78bfa' },
};

const smoothstep = smoothstep01;
const smootherstep = smootherstep01;

/**
 * Generates analytically designed control points forming a closed, thrilling
 * hypercoaster layout with all mandated sections:
 * Station -> Chain Lift -> High-Altitude Crest Hover -> 70° First Drop ->
 * High-Speed Banked Turn -> 360° Clothoid Vertical Loop -> Lakeside Turn ->
 * 3 Consecutive Airtime Hills + Neon Tunnel -> Final Return & Magnetic Brake Run.
 */
function buildControlPoints() {
  const pts = [];
  const zones = [];

  const add = (x, y, z, zone) => {
    pts.push(new THREE.Vector3(x, y, z));
    zones.push(zone);
  };

  const X_LIFT = -152.0;
  const Z_STATION_START = 76.0;

  // 1. Station Straight (heading -Z at x = -152, y = 7.0)
  for (const z of [76.0, 64.0, 52.0, 40.0]) {
    add(X_LIFT, 7.0, z, 'station');
  }

  // 2. Chain Lift Hill (smooth pull-up then steady ~29° climb to y = 64.5m)
  add(X_LIFT, 8.2, 28.0, 'lift');
  add(X_LIFT, 12.6, 16.0, 'lift');
  const nLift = 10;
  for (let k = 1; k <= nLift; k++) {
    const t = k / nLift;
    const z = 16.0 + (-82.0 - 16.0) * t;
    const y = 12.6 + (60.8 - 12.6) * t;
    add(X_LIFT, y, z, 'lift');
  }
  add(X_LIFT, 63.2, -90.0, 'crest');
  add(X_LIFT, 64.5, -98.0, 'crest');

  // 3. High-Altitude Crest / Hover Turn (90° clockwise from -Z to +X, R = 24m)
  const R_crest = 24.0;
  const cxC = X_LIFT + R_crest; // -128
  const czC = -98.0;
  const Z_DROP = czC - R_crest; // -122
  for (const deg of [18, 36, 54, 72, 90]) {
    const a = THREE.MathUtils.degToRad(deg);
    const x = cxC - R_crest * Math.cos(a);
    const z = czC - R_crest * Math.sin(a);
    const y = 64.5 + 0.6 * Math.sin(a);
    add(x, y, z, 'crest');
  }
  // Dramatic high-altitude sunset overlook before tipping over the 70° drop
  add(cxC + 12.0, 64.7, Z_DROP, 'crest');
  add(cxC + 24.0, 64.1, Z_DROP, 'crest');

  // 4. 70° Thrilling First Drop (heading +X along Z_DROP = -122)
  const xDropStart = cxC + 24.0;
  const yDropStart = 64.1;
  const R_over = 24.0;
  const R_pull = 44.5; // Calibrated for ~+3.85G valley pullout
  const maxPitch = THREE.MathUtils.degToRad(70.4);
  const yValley = 6.5;

  const xcO = xDropStart;
  const ycO = yDropStart - R_over;
  for (const frac of [0.20, 0.40, 0.60, 0.80, 1.0]) {
    const ang = frac * maxPitch;
    add(xcO + R_over * Math.sin(ang), ycO + R_over * Math.cos(ang), Z_DROP, 'drop');
  }
  const x1 = xcO + R_over * Math.sin(maxPitch);
  const y1 = ycO + R_over * Math.cos(maxPitch);

  const dyPull = R_pull * (1.0 - Math.cos(maxPitch));
  const y2 = yValley + dyPull;
  const dyChute = y1 - y2;
  const chuteLen = dyChute / Math.sin(maxPitch);
  const dxChute = chuteLen * Math.cos(maxPitch);
  for (const frac of [0.33, 0.67, 1.0]) {
    add(x1 + frac * dxChute, y1 - frac * dyChute, Z_DROP, 'drop');
  }
  const x2 = x1 + dxChute;
  const xcP = x2 + R_pull * Math.sin(maxPitch);
  const ycP = yValley + R_pull;
  for (const frac of [0.16, 0.32, 0.48, 0.64, 0.80, 0.92, 1.0]) {
    const ang = maxPitch * (1.0 - frac);
    add(xcP - R_pull * Math.sin(ang), ycP - R_pull * Math.cos(ang), Z_DROP, 'drop');
  }

  // High-speed lakeside runout straight into the sweeping banked turn
  for (let k = 1; k <= 8; k++) {
    const t = k / 8.0;
    const x = xcP + 114.0 * t;
    const y = 6.5 + 3.0 * smootherstep(t);
    add(x, y, Z_DROP, t < 0.38 ? 'drop' : 'banked_turn');
  }

  // 5. High-Speed Banked Sweeping Turn (90° clockwise from +X to +Z)
  const xTs = xcP + 114.0;
  const R_turn = 78.0;
  const cxT = xTs;
  const czT = Z_DROP + R_turn; // -44
  for (let deg = 10; deg <= 90; deg += 10) {
    const a = THREE.MathUtils.degToRad(deg);
    const x = cxT + R_turn * Math.sin(a);
    const z = czT - R_turn * Math.cos(a);
    const u = deg / 90.0;
    const y = 9.5 + 13.0 * Math.pow(Math.sin(Math.PI * u), 1.4) + 3.5 * smootherstep(u);
    add(x, y, z, 'banked_turn');
  }

  const xLoopIn = cxT + R_turn;
  const zLoopIn = czT;
  add(xLoopIn, 13.0, zLoopIn + 14.0, 'banked_turn');
  add(xLoopIn, 13.0, zLoopIn + 28.0, 'vertical_loop');

  // 6. 360° Vertical Clothoid Loop (teardrop curvature: wide R_bottom=28.6m, crisp R_top=11.4m)
  const z0Loop = zLoopIn + 28.0;
  const y0Loop = 13.0;
  const R0 = 16.0;
  const R1 = 8.6;
  const R2 = 4.0;
  const latShift = -10.0; // Clean 10m lateral offset prevents entry/exit self-intersection
  const nLoop = 40;
  const loopCtrlStart = pts.length - 1;
  for (let k = 1; k <= nLoop; k++) {
    const th = (2.0 * Math.PI * k) / nLoop;
    const u = k / nLoop;
    const y =
      y0Loop +
      R0 * (1.0 - Math.cos(th)) +
      0.5 * R1 * Math.sin(th) * Math.sin(th) +
      R2 * (0.5 * (Math.cos(th) - 1.0) - (1.0 / 6.0) * (Math.cos(3.0 * th) - 1.0));
    const z =
      z0Loop +
      R0 * Math.sin(th) +
      0.5 * R1 * (th + 0.5 * Math.sin(2.0 * th)) +
      R2 * ((1.0 / 6.0) * Math.sin(3.0 * th) + 0.5 * Math.sin(th));
    const x = xLoopIn + latShift * smootherstep(u);
    add(x, y, z, 'vertical_loop');
  }
  const loopCtrlEnd = pts.length - 1;

  const xLoopOut = xLoopIn + latShift;
  const zLoopOut = z0Loop + Math.PI * R1;

  // Smooth runout heading +Z after loop
  add(xLoopOut, 13.0, zLoopOut + 18.0, 'vertical_loop');
  add(xLoopOut, 14.0, zLoopOut + 38.0, 'banked_turn_2');
  add(xLoopOut, 15.5, zLoopOut + 58.0, 'banked_turn_2');
  add(xLoopOut, 16.5, zLoopOut + 78.0, 'banked_turn_2');

  // 7. Lakeside Banked Turnaround (90° clockwise from +Z to -X)
  const R_ta = 58.0;
  const cxTa = xLoopOut - R_ta;
  const czTa = zLoopOut + 78.0;
  const zSouth = czTa + R_ta;
  for (let deg = 12; deg <= 90; deg += 12) {
    const a = THREE.MathUtils.degToRad(Math.min(deg, 90));
    const x = cxTa + R_ta * Math.cos(a);
    const z = czTa + R_ta * Math.sin(a);
    const u = Math.min(deg, 90) / 90.0;
    const y = 16.5 + 5.5 * Math.pow(Math.sin(Math.PI * u), 1.3) + 1.0 * smootherstep(u);
    add(x, y, z, 'banked_turn_2');
  }
  if (90 % 12 !== 0) {
    add(cxTa, 17.5, zSouth, 'banked_turn_2');
  }

  // 8. Three Consecutive Parabolic Airtime Camelbacks + Neon Glowing Tunnel (heading -X along zSouth)
  const R_ret = 54.0;
  const xAhEnd = X_LIFT + R_ret; // -98
  const xAhStart = cxTa;
  const spanX = xAhStart - xAhEnd;
  const nAh = 30;
  for (let k = 1; k <= nAh; k++) {
    const u = k / nAh;
    const x = xAhStart - spanX * u;
    const w = 3.0 * u;
    // Calibrated heights so crests hit ~+0.05G to +0.22G floater airtime!
    const H = 4.2 - 1.1 * u;
    const yBase = 17.5 - 7.5 * smootherstep(u);
    const c = 0.05;
    const wave =
      0.5 * (1.0 - Math.cos(2.0 * Math.PI * w)) +
      c * 0.5 * (1.0 - Math.cos(4.0 * Math.PI * w));
    const y = yBase + H * wave;
    const zTag = u >= 0.64 ? 'neon_tunnel' : 'airtime_hills';
    add(x, y, zSouth, zTag);
  }

  // 9. Final Banked Return Turn (90° clockwise from -X to -Z back into x = X_LIFT)
  const cxRet = xAhEnd;
  const czRet = zSouth - R_ret;
  for (const deg of [12, 24, 36, 48, 60, 72, 84, 90]) {
    const a = THREE.MathUtils.degToRad(deg);
    const x = cxRet - R_ret * Math.sin(a);
    const z = czRet + R_ret * Math.cos(a);
    const u = deg / 90.0;
    const y = 10.0 - 3.0 * smootherstep(u);
    add(x, y, z, 'brake_run');
  }

  // Straight magnetic brake run into station
  const brakeSpan = czRet - Z_STATION_START;
  const nBr = Math.max(3, Math.floor(brakeSpan / 10.0));
  for (let k = 1; k < nBr; k++) {
    const z = czRet - brakeSpan * (k / nBr);
    add(X_LIFT, 7.0, z, 'brake_run');
  }

  return { pts, zones, loopCtrlStart, loopCtrlEnd };
}

/**
 * Resamples a closed polyline to N uniformly spaced arc-length samples.
 */
function resampleClosedArcLength(rawPts, N) {
  const M = rawPts.length;
  const cum = new Float64Array(M + 1);
  cum[0] = 0;
  for (let i = 0; i < M; i++) {
    const a = rawPts[i];
    const b = rawPts[(i + 1) % M];
    cum[i + 1] = cum[i] + a.distanceTo(b);
  }
  const totalLength = cum[M];
  const out = new Array(N);
  let seg = 0;
  for (let i = 0; i < N; i++) {
    const targetS = (i / N) * totalLength;
    while (seg + 1 < M && cum[seg + 1] <= targetS) seg++;
    const segLen = Math.max(cum[seg + 1] - cum[seg], 1e-9);
    const t = (targetS - cum[seg]) / segLen;
    const p0 = rawPts[seg];
    const p1 = rawPts[(seg + 1) % M];
    out[i] = new THREE.Vector3().lerpVectors(p0, p1, t);
  }
  return { points: out, totalLength, cum };
}

/**
 * Builds the complete twist-free closed-loop roller coaster track data structure:
 * - Closed CatmullRomCurve3 ('centripetal')
 * - Uniform arc-length resampled points + light periodic C2 smoothing
 * - Twist-free Parallel Transport (Bishop) frame with holonomy cancellation
 * - Unwrapped world-up + physics-matched banking angle smoothly interpolated through vertical loop
 * - Exact section index/arc-length mapping & fast sub-sample interpolation API
 */
export function createTrackData(N = 2200) {
  const { pts: ctrlPts, zones: ctrlZones, loopCtrlStart, loopCtrlEnd } = buildControlPoints();

  // Official Three.js closed centripetal CatmullRomCurve3
  const curve = new THREE.CatmullRomCurve3(ctrlPts, true, 'centripetal', 0.5);
  const ctrlCount = ctrlPts.length;
  const subPerSeg = 12;
  const denseCount = ctrlCount * subPerSeg;
  const densePts = new Array(denseCount);
  const denseZones = new Array(denseCount);
  for (let i = 0; i < denseCount; i++) {
    const u = i / denseCount;
    densePts[i] = curve.getPoint(u);
    const ci = Math.floor(u * ctrlCount) % ctrlCount;
    denseZones[i] = ctrlZones[ci];
  }

  // First uniform arc-length resampling
  const pass1 = resampleClosedArcLength(densePts, N);
  let P = pass1.points;
  const cumRaw = pass1.cum;
  const totalRaw = pass1.totalLength;

  // Map dense zones & vertical loop boundaries onto uniform arc-length indices
  const sectionIds = new Array(N);
  let denseIdx = 0;
  for (let i = 0; i < N; i++) {
    const s = (i / N) * totalRaw;
    while (denseIdx + 1 < denseCount && cumRaw[denseIdx + 1] <= s) denseIdx++;
    sectionIds[i] = denseZones[denseIdx];
  }

  const sLoopStartRaw = cumRaw[loopCtrlStart * subPerSeg];
  const sLoopEndRaw = cumRaw[loopCtrlEnd * subPerSeg];
  const loopStartIdx = Math.floor((sLoopStartRaw / totalRaw) * N);
  const loopEndIdx = Math.floor((sLoopEndRaw / totalRaw) * N);

  // Light periodic C2 Laplacian-Gaussian smoothing (eliminates any spline-join curvature spikes)
  const tmp = new Array(N);
  for (let pass = 0; pass < 20; pass++) {
    for (let i = 0; i < N; i++) {
      const prev = P[(i - 1 + N) % N];
      const curr = P[i];
      const next = P[(i + 1) % N];
      tmp[i] = new THREE.Vector3(
        0.25 * prev.x + 0.5 * curr.x + 0.25 * next.x,
        0.25 * prev.y + 0.5 * curr.y + 0.25 * next.y,
        0.25 * prev.z + 0.5 * curr.z + 0.25 * next.z
      );
    }
    P = tmp.slice();
  }

  // Final uniform arc-length resampling after smoothing
  const finalRes = resampleClosedArcLength(P, N);
  P = finalRes.points;
  const totalLength = finalRes.totalLength;
  const ds = totalLength / N;

  // Tangents T & curvature vectors dT/ds via periodic central differences
  const T = new Array(N);
  for (let i = 0; i < N; i++) {
    T[i] = new THREE.Vector3()
      .subVectors(P[(i + 1) % N], P[(i - 1 + N) % N])
      .normalize();
  }
  const dTds = new Array(N);
  for (let i = 0; i < N; i++) {
    dTds[i] = new THREE.Vector3()
      .subVectors(T[(i + 1) % N], T[(i - 1 + N) % N])
      .multiplyScalar(1.0 / (2.0 * ds));
  }

  // Step 1: Discrete Parallel Transport (Rotation Minimizing / Bishop) Frame
  const U_pt = new Array(N);
  const R_pt = new Array(N);
  const worldUp = new THREE.Vector3(0, 1, 0);

  const u0 = worldUp.clone().addScaledVector(T[0], -worldUp.dot(T[0])).normalize();
  U_pt[0] = u0;
  R_pt[0] = new THREE.Vector3().crossVectors(T[0], U_pt[0]).normalize();

  const quat = new THREE.Quaternion();
  let uClosure = null;
  for (let i = 0; i < N; i++) {
    const t0 = T[i];
    const t1 = T[(i + 1) % N];
    quat.setFromUnitVectors(t0, t1);
    const uNext = U_pt[i].clone().applyQuaternion(quat);
    uNext.addScaledVector(t1, -uNext.dot(t1)).normalize();
    if (i + 1 < N) {
      U_pt[i + 1] = uNext;
      R_pt[i + 1] = new THREE.Vector3().crossVectors(t1, uNext).normalize();
    } else {
      uClosure = uNext;
    }
  }

  // Exact holonomy removal so Bishop frame closes seamlessly with zero jump
  const holonomy = Math.atan2(uClosure.dot(R_pt[0]), uClosure.dot(U_pt[0]));
  const U_b = new Array(N);
  const R_b = new Array(N);
  for (let i = 0; i < N; i++) {
    const ang = -holonomy * (i / N);
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    U_b[i] = new THREE.Vector3()
      .addScaledVector(U_pt[i], c)
      .addScaledVector(R_pt[i], s)
      .normalize();
    R_b[i] = new THREE.Vector3().crossVectors(T[i], U_b[i]).normalize();
  }

  // Reference energy-conservation speed profile for physics-matched turn banking
  let summitIdx = 0;
  for (let i = 1; i < N; i++) {
    if (P[i].y > P[summitIdx].y) summitIdx = i;
  }
  let liftStartIdx = 0;
  let bestLiftDist = Infinity;
  for (let i = 0; i < N; i++) {
    if (sectionIds[i] === 'lift') {
      const d = Math.hypot(P[i].x + 152, P[i].z - 34);
      if (d < bestLiftDist) {
        bestLiftDist = d;
        liftStartIdx = i;
      }
    }
  }

  const refSpeed = new Float64Array(N);
  const vLift = 6.2;
  const vHover = 4.2;
  const cDrag = 0.00022;
  const muRoll = 0.0038;
  refSpeed[summitIdx] = vHover;

  let cur = summitIdx;
  while (cur !== liftStartIdx) {
    const nxt = (cur + 1) % N;
    const dh = P[nxt].y - P[cur].y;
    const distToLift = ((liftStartIdx - nxt + N) % N) * ds;
    const vc = refSpeed[cur];
    const v2 = vc * vc - 2.0 * GRAVITY * dh - 2.0 * ds * (cDrag * vc * vc + muRoll * GRAVITY);
    let vn = Math.sqrt(Math.max(16.0, v2));
    if (distToLift < 95.0) {
      const frac = Math.max(0.0, (distToLift - 42.0) / 53.0);
      const targetV = vLift + (vn - vLift) * frac;
      vn = Math.min(vn, Math.max(vLift, targetV));
    }
    refSpeed[nxt] = vn;
    cur = nxt;
  }
  cur = liftStartIdx;
  while (cur !== summitIdx) {
    const distToSummit = ((summitIdx - cur + N) % N) * ds;
    refSpeed[cur] =
      distToSummit < 36.0
        ? vHover + (vLift - vHover) * smoothstep(distToSummit / 36.0)
        : vLift;
    cur = (cur + 1) % N;
  }

  // Step 2: Compute continuous roll angle theta(i) relative to Bishop frame
  // Outside the vertical loop: exact world-upright + physics-matched inward banking
  // Across the vertical loop: twist-free quintic Hermite bridge in Bishop space!
  const pad = Math.floor(8.0 / ds);
  const lsPad = Math.max(0, loopStartIdx - pad);
  const lePad = Math.min(N - 1, loopEndIdx + pad);
  const inLoop = new Uint8Array(N);
  for (let i = lsPad; i <= lePad; i++) inLoop[i] = 1;

  const theta = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    if (inLoop[i]) continue;
    const uUp = worldUp.clone().addScaledVector(T[i], -worldUp.dot(T[i])).normalize();
    const angUp = Math.atan2(uUp.dot(R_b[i]), uUp.dot(U_b[i]));
    const rUp = new THREE.Vector3().crossVectors(T[i], uUp).normalize();
    const latAcc = refSpeed[i] * refSpeed[i] * dTds[i].dot(rUp);
    const speedFactor = smoothstep((refSpeed[i] - 9.0) / 8.0);
    // Gently reduce banking right before magnetic brake straight
    const brakeTaper = sectionIds[i] === 'brake_run' ? 0.55 : 0.94;
    let bank = Math.atan2(latAcc * brakeTaper, GRAVITY) * speedFactor;
    bank = THREE.MathUtils.clamp(bank, -THREE.MathUtils.degToRad(58), THREE.MathUtils.degToRad(58));
    theta[i] = angUp + bank;
  }

  // Unwrap theta continuously outside the vertical loop
  const outsideCount = N - (lePad - lsPad + 1);
  const order = new Int32Array(outsideCount);
  for (let k = 0; k < outsideCount; k++) {
    order[k] = (lePad + 1 + k) % N;
  }
  for (let k = 1; k < outsideCount; k++) {
    const prevI = order[k - 1];
    const curI = order[k];
    let diff = theta[curI] - theta[prevI];
    while (diff > Math.PI) {
      theta[curI] -= 2.0 * Math.PI;
      diff -= 2.0 * Math.PI;
    }
    while (diff < -Math.PI) {
      theta[curI] += 2.0 * Math.PI;
      diff += 2.0 * Math.PI;
    }
  }

  // Bridge seamlessly across the vertical loop with zero 360° twist
  const tStart = theta[(lsPad - 1 + N) % N];
  let tEnd = theta[(lePad + 1) % N];
  while (tEnd - tStart > Math.PI) tEnd -= 2.0 * Math.PI;
  while (tEnd - tStart < -Math.PI) tEnd += 2.0 * Math.PI;
  const spanLoop = lePad - lsPad + 2;
  for (let i = lsPad; i <= lePad; i++) {
    const u = (i - (lsPad - 1)) / spanLoop;
    theta[i] = tStart + (tEnd - tStart) * smootherstep(u);
  }

  // Periodic smoothing of roll angle theta for C2 silky-smooth camera & rail transitions
  const thetaTmp = new Float64Array(N);
  for (let pass = 0; pass < 48; pass++) {
    for (let i = 0; i < N; i++) {
      thetaTmp[i] =
        0.25 * theta[(i - 1 + N) % N] +
        0.5 * theta[i] +
        0.25 * theta[(i + 1) % N];
    }
    theta.set(thetaTmp);
  }

  // Final orthonormal twist-free track frames (T, U, R)
  const U = new Array(N);
  const R = new Array(N);
  for (let i = 0; i < N; i++) {
    const c = Math.cos(theta[i]);
    const s = Math.sin(theta[i]);
    U[i] = new THREE.Vector3()
      .addScaledVector(U_b[i], c)
      .addScaledVector(R_b[i], s)
      .normalize();
    R[i] = new THREE.Vector3().crossVectors(T[i], U[i]).normalize();
  }

  // Extract contiguous ranges for special sections (lift, vertical_loop, neon_tunnel, station)
  const findZoneRange = (zoneId) => {
    let start = -1;
    let end = -1;
    for (let i = 0; i < N; i++) {
      if (sectionIds[i] === zoneId) {
        if (start === -1) start = i;
        end = i;
      }
    }
    return {
      startIdx: start,
      endIdx: end,
      startS: start >= 0 ? start * ds : 0,
      endS: end >= 0 ? end * ds : 0,
    };
  };

  const ranges = {
    station: findZoneRange('station'),
    lift: findZoneRange('lift'),
    crest: findZoneRange('crest'),
    drop: findZoneRange('drop'),
    banked_turn: findZoneRange('banked_turn'),
    vertical_loop: {
      startIdx: loopStartIdx,
      endIdx: loopEndIdx,
      startS: loopStartIdx * ds,
      endS: loopEndIdx * ds,
    },
    banked_turn_2: findZoneRange('banked_turn_2'),
    airtime_hills: findZoneRange('airtime_hills'),
    neon_tunnel: findZoneRange('neon_tunnel'),
    brake_run: findZoneRange('brake_run'),
  };

  // Precompute useful geometric diagnostics
  let minY = Infinity;
  let maxY = -Infinity;
  let minDropPitchDeg = 0;
  let maxStepUAngleDeg = 0;
  let maxStepRAngleDeg = 0;
  let loopApexIdx = loopStartIdx;
  for (let i = 0; i < N; i++) {
    if (P[i].y < minY) minY = P[i].y;
    if (P[i].y > maxY) maxY = P[i].y;
    const pitchDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(T[i].y, -1, 1)));
    if ((i < loopStartIdx || i > loopEndIdx) && pitchDeg < minDropPitchDeg) {
      minDropPitchDeg = pitchDeg;
    }
    const nxt = (i + 1) % N;
    const angU = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(U[i].dot(U[nxt]), -1, 1)));
    const angR = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(R[i].dot(R[nxt]), -1, 1)));
    if (angU > maxStepUAngleDeg) maxStepUAngleDeg = angU;
    if (angR > maxStepRAngleDeg) maxStepRAngleDeg = angR;
    if (i >= loopStartIdx && i <= loopEndIdx && P[i].y > P[loopApexIdx].y) {
      loopApexIdx = i;
    }
  }

  /**
   * High-precision continuous arc-length sampler along the closed loop.
   * Always returns a smooth, exact orthonormal right-handed frame (right, normal, tangent).
   */
  function sampleAtS(sInput, target = null) {
    const sWrap = ((sInput % totalLength) + totalLength) % totalLength;
    const f = sWrap / ds;
    const i0 = Math.floor(f) % N;
    const i1 = (i0 + 1) % N;
    const alpha = f - Math.floor(f);

    const out = target || {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      normal: new THREE.Vector3(),
      right: new THREE.Vector3(),
      dTds: new THREE.Vector3(),
      s: 0,
      index: 0,
      sectionId: 'station',
      section: SECTION_META.station,
      pitchDeg: 0,
      bankDeg: 0,
    };

    out.pos.lerpVectors(P[i0], P[i1], alpha);
    out.tangent.lerpVectors(T[i0], T[i1], alpha).normalize();
    out.normal.lerpVectors(U[i0], U[i1], alpha);
    out.normal.addScaledVector(out.tangent, -out.normal.dot(out.tangent)).normalize();
    out.right.crossVectors(out.tangent, out.normal).normalize();
    out.dTds.lerpVectors(dTds[i0], dTds[i1], alpha);
    out.s = sWrap;
    out.index = i0;
    const secId = sectionIds[i0] || 'station';
    out.sectionId = secId;
    out.section = SECTION_META[secId] || SECTION_META.station;
    out.pitchDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(out.tangent.y, -1, 1)));
    out.bankDeg = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(out.right.y, -1, 1)));
    return out;
  }

  return {
    N,
    ds,
    totalLength,
    curve,
    points: P,
    tangents: T,
    normals: U,
    rights: R,
    dTds,
    refSpeed,
    sectionIds,
    ranges,
    summitIdx,
    summitS: summitIdx * ds,
    liftStartIdx,
    liftStartS: liftStartIdx * ds,
    loopStartIdx,
    loopEndIdx,
    loopApexIdx,
    stats: {
      totalLength,
      minY,
      maxY,
      minDropPitchDeg,
      maxStepUAngleDeg,
      maxStepRAngleDeg,
      holonomyDeg: THREE.MathUtils.radToDeg(holonomy),
      loopApexY: P[loopApexIdx].y,
      loopApexNormalY: U[loopApexIdx].y,
      loopApexRightY: R[loopApexIdx].y,
      closurePosGap: P[0].distanceTo(P[N - 1]),
      closureNormalDot: U[0].dot(U[N - 1]),
      closureTangentDot: T[0].dot(T[N - 1]),
    },
    sampleAtS,
  };
}

/**
 * Extrudes a seamless closed tubular BufferGeometry along a closed loop of 3D frames
 * with local cross-section offset (offsetRight * R + offsetUp * U).
 */
function buildClosedTubeGeometry(track, offsetRight, offsetUp, radius, radialSegs = 10, step = 1) {
  const ringCount = Math.floor(track.N / step);
  const vertCount = (ringCount + 1) * (radialSegs + 1);
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices = [];

  const center = new THREE.Vector3();
  const nVec = new THREE.Vector3();
  const vPos = new THREE.Vector3();

  for (let ri = 0; ri <= ringCount; ri++) {
    const idx = (ri % ringCount) * step;
    const p = track.points[idx];
    const r = track.rights[idx];
    const u = track.normals[idx];

    center.copy(p).addScaledVector(r, offsetRight).addScaledVector(u, offsetUp);
    const vCoord = ri / ringCount;

    for (let si = 0; si <= radialSegs; si++) {
      const phi = (si / radialSegs) * Math.PI * 2.0;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      nVec.set(0, 0, 0).addScaledVector(r, cosP).addScaledVector(u, sinP).normalize();
      vPos.copy(center).addScaledVector(nVec, radius);

      const vi = ri * (radialSegs + 1) + si;
      positions[vi * 3] = vPos.x;
      positions[vi * 3 + 1] = vPos.y;
      positions[vi * 3 + 2] = vPos.z;
      normals[vi * 3] = nVec.x;
      normals[vi * 3 + 1] = nVec.y;
      normals[vi * 3 + 2] = nVec.z;
      uvs[vi * 2] = si / radialSegs;
      uvs[vi * 2 + 1] = vCoord * 80.0;
    }
  }

  for (let ri = 0; ri < ringCount; ri++) {
    for (let si = 0; si < radialSegs; si++) {
      const a = ri * (radialSegs + 1) + si;
      const b = (ri + 1) * (radialSegs + 1) + si;
      const c = (ri + 1) * (radialSegs + 1) + (si + 1);
      const d = ri * (radialSegs + 1) + (si + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Merges an array of simple non-indexed/indexed BufferGeometries into one single BufferGeometry
 * so each structural cross-tie can be drawn in ONE InstancedMesh draw call!
 */
function mergeGeometriesSimple(geos) {
  const normalized = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let totalVerts = 0;
  for (const g of normalized) {
    totalVerts += g.attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (const g of normalized) {
    const pos = g.attributes.position.array;
    const norm = g.attributes.normal.array;
    positions.set(pos, offset * 3);
    normals.set(norm, offset * 3);
    offset += g.attributes.position.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

/**
 * Builds one Intamin/B&M-style tri-chord cross-tie geometry in local track coordinates:
 * Local X = Right (R), Local Y = Normal/Up (U), Local Z = -Tangent (-T).
 * Connects central spine (0, -SPINE_OFFSET, 0) to left rail (-halfG, 0, 0) and right rail (+halfG, 0, 0).
 */
function createCrossTieGeometry() {
  const halfG = TRACK_GAUGE * 0.5;
  const parts = [];

  // 1. Horizontal steel crosstie beam under both running rails
  const topBar = new THREE.BoxGeometry(TRACK_GAUGE + 0.16, 0.085, 0.14);
  topBar.translate(0, -0.11, 0);
  parts.push(topBar);

  // 2. Left & right diagonal triangular truss ribs from spine up to rails
  const strutLen = Math.hypot(halfG, SPINE_OFFSET - 0.1);
  const strutAng = Math.atan2(halfG, SPINE_OFFSET - 0.1);

  const leftStrut = new THREE.BoxGeometry(0.085, strutLen, 0.13);
  leftStrut.rotateZ(strutAng);
  leftStrut.translate(-halfG * 0.5, -(SPINE_OFFSET + 0.08) * 0.5, 0);
  parts.push(leftStrut);

  const rightStrut = new THREE.BoxGeometry(0.085, strutLen, 0.13);
  rightStrut.rotateZ(-strutAng);
  rightStrut.translate(halfG * 0.5, -(SPINE_OFFSET + 0.08) * 0.5, 0);
  parts.push(rightStrut);

  // 3. Central spine reinforcement collar
  const collar = new THREE.CylinderGeometry(SPINE_RADIUS + 0.045, SPINE_RADIUS + 0.045, 0.18, 10);
  collar.rotateX(Math.PI * 0.5);
  collar.translate(0, -SPINE_OFFSET, 0);
  parts.push(collar);

  return mergeGeometriesSimple(parts);
}

/**
 * Exact 3D segment-to-track clearance check: ensures NO vertical or angled support strut
 * passes within `clearance` meters of any track segment (excluding its attachment collar near topPt).
 */
function hasSegmentTrackCollision(track, topPt, botPt, clearance = 2.6) {
  const ab = new THREE.Vector3().subVectors(topPt, botPt);
  const lenSq = ab.lengthSq();
  if (lenSq < 1e-4) return false;
  const clearanceSq = clearance * clearance;
  const attachExcludeSq = 3.2 * 3.2;
  const tmp = new THREE.Vector3();
  const closest = new THREE.Vector3();

  for (let j = 0; j < track.N; j += 2) {
    const p = track.points[j];
    if (p.distanceToSquared(topPt) < attachExcludeSq) continue;
    tmp.subVectors(p, botPt);
    const u = Math.max(0, Math.min(1, tmp.dot(ab) / lenSq));
    closest.copy(botPt).addScaledVector(ab, u);
    if (closest.distanceToSquared(p) < clearanceSq) {
      return true;
    }
  }
  return false;
}

/**
 * Builds all 3D meshes for the roller coaster track & structural engineering:
 * - Left & right seamless tubular steel running rails
 * - Central seamless crimson backbone spine tube
 * - InstancedMesh cross-ties every 1.30m
 * - InstancedMesh dense vertical steel support columns + concrete piers + flange collars
 * - Angled arch buttress legs for the 360° vertical loop (collision-free!)
 * - Lift hill chain channel & catwalk handrails
 * - Loading station platform & illuminated twilight canopy
 */
export function buildTrackGroup(track) {
  const group = new THREE.Group();
  group.name = 'RollerCoasterTrack';

  const halfG = TRACK_GAUGE * 0.5;

  // Materials — rich sunset metallic palette
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf4,
    metalness: 0.85,
    roughness: 0.22,
  });

  const spineMat = new THREE.MeshStandardMaterial({
    color: 0xd93848, // Sunset hypercoaster crimson steel
    metalness: 0.62,
    roughness: 0.34,
  });

  const tieMat = new THREE.MeshStandardMaterial({
    color: 0xc22b3d,
    metalness: 0.6,
    roughness: 0.38,
  });

  const columnMat = new THREE.MeshStandardMaterial({
    color: 0x3a4259, // Cool architectural dusk slate-steel contrast
    metalness: 0.58,
    roughness: 0.44,
  });

  const footingMat = new THREE.MeshStandardMaterial({
    color: 0x8b8682,
    metalness: 0.08,
    roughness: 0.86,
  });

  // 1. Left & Right Parallel Tubular Steel Main Rails
  const leftRailMesh = new THREE.Mesh(
    buildClosedTubeGeometry(track, -halfG, 0, RAIL_RADIUS, 10, 1),
    railMat
  );
  leftRailMesh.name = 'LeftMainRail';
  leftRailMesh.castShadow = true;
  leftRailMesh.receiveShadow = true;
  group.add(leftRailMesh);

  const rightRailMesh = new THREE.Mesh(
    buildClosedTubeGeometry(track, halfG, 0, RAIL_RADIUS, 10, 1),
    railMat
  );
  rightRailMesh.name = 'RightMainRail';
  rightRailMesh.castShadow = true;
  rightRailMesh.receiveShadow = true;
  group.add(rightRailMesh);

  // 2. Central Backbone Spine Tube
  const spineMesh = new THREE.Mesh(
    buildClosedTubeGeometry(track, 0, -SPINE_OFFSET, SPINE_RADIUS, 12, 1),
    spineMat
  );
  spineMesh.name = 'CentralSpine';
  spineMesh.castShadow = true;
  spineMesh.receiveShadow = true;
  group.add(spineMesh);

  // 3. Cross-Ties / Sleepers via InstancedMesh (fixed arc-length spacing = 1.30m)
  const tieSpacing = 1.30;
  const tieCount = Math.floor(track.totalLength / tieSpacing);
  const tieGeo = createCrossTieGeometry();
  const tiesInstanced = new THREE.InstancedMesh(tieGeo, tieMat, tieCount);
  tiesInstanced.name = 'TrackCrossTies';
  tiesInstanced.castShadow = true;
  tiesInstanced.receiveShadow = true;

  const dummyMat = new THREE.Matrix4();
  const basisMat = new THREE.Matrix4();
  const negT = new THREE.Vector3();
  const sample = track.sampleAtS(0);

  for (let i = 0; i < tieCount; i++) {
    const s = (i / tieCount) * track.totalLength;
    track.sampleAtS(s, sample);
    negT.copy(sample.tangent).negate();
    basisMat.makeBasis(sample.right, sample.normal, negT);
    dummyMat.copy(basisMat).setPosition(sample.pos);
    tiesInstanced.setMatrixAt(i, dummyMat);
  }
  tiesInstanced.instanceMatrix.needsUpdate = true;
  group.add(tiesInstanced);

  // 4. Dense Steel Support Columns + Concrete Footings + Top Flange Collars (InstancedMesh)
  const colTransforms = [];
  const footingTransforms = [];
  const collarTransforms = [];
  const columnPositions = [];

  const upAxis = new THREE.Vector3(0, 1, 0);
  const qAlign = new THREE.Quaternion();
  const dirVec = new THREE.Vector3();
  const midVec = new THREE.Vector3();
  const scaleVec = new THREE.Vector3();

  const addSupportSegment = (topPt, botPt, radius) => {
    dirVec.subVectors(topPt, botPt);
    const len = dirVec.length();
    if (len < 1.2) return false;
    if (hasSegmentTrackCollision(track, topPt, botPt, 2.6)) return false;
    midVec.addVectors(topPt, botPt).multiplyScalar(0.5);
    qAlign.setFromUnitVectors(upAxis, dirVec.clone().normalize());
    scaleVec.set(radius, len, radius);
    colTransforms.push(new THREE.Matrix4().compose(midVec, qAlign, scaleVec));

    // Top flange collar at attachment point
    const cScale = new THREE.Vector3(radius * 1.38, 0.55, radius * 1.38);
    collarTransforms.push(new THREE.Matrix4().compose(topPt, qAlign, cScale));

    // Concrete pier footing at ground/lakebed base
    const footY = Math.max(botPt.y, WATER_LEVEL - 0.8);
    const footH = botPt.y < WATER_LEVEL ? Math.abs(WATER_LEVEL + 0.65 - botPt.y) : 1.1;
    const footPos = new THREE.Vector3(botPt.x, botPt.y + footH * 0.5, botPt.z);
    const fRadius = radius * 2.25;
    footingTransforms.push(
      new THREE.Matrix4().compose(
        footPos,
        new THREE.Quaternion(),
        new THREE.Vector3(fRadius, footH, fRadius)
      )
    );
    columnPositions.push({ top: topPt.clone(), bottom: botPt.clone(), radius, footY });
    return true;
  };

  // Walk around the entire closed track placing dense vertical supports
  let sCursor = 2.0;
  while (sCursor < track.totalLength - 2.0) {
    track.sampleAtS(sCursor, sample);
    const sec = sample.sectionId;
    const stepS = sec === 'lift' ? 7.6 : sec === 'vertical_loop' ? 7.5 : 9.4;

    // Skip station interior deck (station has its own architectural columns)
    if (sec !== 'station') {
      const spinePos = sample.pos.clone().addScaledVector(sample.normal, -SPINE_OFFSET);
      const yBottom = getSupportBaseHeight(spinePos.x, spinePos.z);
      const height = spinePos.y - yBottom;

      if (sec === 'vertical_loop') {
        // Vertical loop architectural A-frame supports:
        // Place angled outer buttresses on the lower & side flanks so ZERO pillars pierce the loop!
        const loopProgress =
          (sCursor - track.ranges.vertical_loop.startS) /
          Math.max(1, track.ranges.vertical_loop.endS - track.ranges.vertical_loop.startS);
        const isLowerSide =
          (loopProgress > 0.04 && loopProgress < 0.28) ||
          (loopProgress > 0.72 && loopProgress < 0.96);
        if (isLowerSide && height > 2.0) {
          const outDirX = loopProgress < 0.5 ? 1.0 : -1.0;
          const splay = Math.min(11.0, height * 0.34);
          const botPt = new THREE.Vector3(
            spinePos.x + outDirX * splay,
            getSupportBaseHeight(spinePos.x + outDirX * splay, spinePos.z),
            spinePos.z
          );
          addSupportSegment(spinePos, botPt, 0.36);
        }
      } else if (height > 1.8 && sample.normal.y > 0.15) {
        const colRadius = height > 38 ? 0.44 : height > 20 ? 0.36 : 0.28;
        const botPt = new THREE.Vector3(spinePos.x, yBottom, spinePos.z);
        const placedVertical = addSupportSegment(spinePos, botPt, colRadius);

        // On steep 70° plunge where a vertical pole would cross the chute below,
        // splay dual structural A-frame legs cleanly outward to left & right!
        if (!placedVertical && sec === 'drop' && height > 10.0) {
          const side = sample.right.clone();
          side.y = 0;
          if (side.lengthSq() > 0.01) {
            side.normalize();
            const splay = Math.min(12.0, height * 0.28);
            for (const sign of [-1, 1]) {
              const bx = spinePos.x + side.x * splay * sign;
              const bz = spinePos.z + side.z * splay * sign;
              addSupportSegment(
                spinePos,
                new THREE.Vector3(bx, getSupportBaseHeight(bx, bz), bz),
                colRadius * 0.85
              );
            }
          }
        }

        // Add diagonal A-frame lateral brace for tall lift/crest/drop towers (> 26m)
        if (placedVertical && height > 26.0 && (sec === 'lift' || sec === 'crest' || sec === 'drop')) {
          const braceDir = sample.right.clone();
          braceDir.y = 0;
          if (braceDir.lengthSq() > 0.01) {
            braceDir.normalize();
            const splay = Math.min(13.0, height * 0.24);
            const sideSign = colTransforms.length % 2 === 0 ? 1 : -1;
            const topBrace = spinePos.clone().add(new THREE.Vector3(0, -height * 0.12, 0));
            const botBraceX = spinePos.x + braceDir.x * splay * sideSign;
            const botBraceZ = spinePos.z + braceDir.z * splay * sideSign;
            const botBrace = new THREE.Vector3(
              botBraceX,
              getSupportBaseHeight(botBraceX, botBraceZ),
              botBraceZ
            );
            addSupportSegment(topBrace, botBrace, colRadius * 0.72);
          }
        }
      }
    }
    sCursor += stepS;
  }

  const colGeo = new THREE.CylinderGeometry(1, 1.08, 1, 10);
  const columnsInstanced = new THREE.InstancedMesh(colGeo, columnMat, colTransforms.length);
  columnsInstanced.name = 'SupportColumns';
  columnsInstanced.castShadow = true;
  columnsInstanced.receiveShadow = true;
  for (let i = 0; i < colTransforms.length; i++) {
    columnsInstanced.setMatrixAt(i, colTransforms[i]);
  }
  columnsInstanced.instanceMatrix.needsUpdate = true;
  group.add(columnsInstanced);

  const collarGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const collarsInstanced = new THREE.InstancedMesh(collarGeo, tieMat, collarTransforms.length);
  collarsInstanced.name = 'SupportCollars';
  for (let i = 0; i < collarTransforms.length; i++) {
    collarsInstanced.setMatrixAt(i, collarTransforms[i]);
  }
  collarsInstanced.instanceMatrix.needsUpdate = true;
  group.add(collarsInstanced);

  const footGeo = new THREE.CylinderGeometry(0.92, 1.15, 1, 8);
  const footingsInstanced = new THREE.InstancedMesh(footGeo, footingMat, footingTransforms.length);
  footingsInstanced.name = 'SupportFootings';
  footingsInstanced.receiveShadow = true;
  for (let i = 0; i < footingTransforms.length; i++) {
    footingsInstanced.setMatrixAt(i, footingTransforms[i]);
  }
  footingsInstanced.instanceMatrix.needsUpdate = true;
  group.add(footingsInstanced);

  // 5. Lift Hill Chain Trough & Catwalk Handrail Stairs (InstancedMesh)
  const liftS0 = track.ranges.lift.startS;
  const liftS1 = track.ranges.lift.endS;
  if (liftS1 > liftS0 + 10) {
    const stepInterval = 1.6;
    const catCount = Math.floor((liftS1 - liftS0) / stepInterval);
    const stepGeo = new THREE.BoxGeometry(0.95, 0.08, 1.5);
    const catMat = new THREE.MeshStandardMaterial({
      color: 0x525a70,
      metalness: 0.55,
      roughness: 0.5,
    });
    const catwalkMesh = new THREE.InstancedMesh(stepGeo, catMat, catCount);
    catwalkMesh.name = 'LiftCatwalk';

    const chainGeo = new THREE.BoxGeometry(0.24, 0.14, 1.55);
    const chainMat = new THREE.MeshStandardMaterial({
      color: 0x262936,
      metalness: 0.8,
      roughness: 0.35,
    });
    const chainMesh = new THREE.InstancedMesh(chainGeo, chainMat, catCount);
    chainMesh.name = 'LiftChainTrough';

    const postGeo = new THREE.CylinderGeometry(0.035, 0.035, 1.15, 6);
    const postMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      metalness: 0.4,
      roughness: 0.45,
    });
    const railPostMesh = new THREE.InstancedMesh(postGeo, postMat, catCount);
    railPostMesh.name = 'LiftHandrailPosts';

    const posTmp = new THREE.Vector3();
    for (let i = 0; i < catCount; i++) {
      const s = liftS0 + i * stepInterval;
      track.sampleAtS(s, sample);
      negT.copy(sample.tangent).negate();
      basisMat.makeBasis(sample.right, sample.normal, negT);

      // Central chain channel
      posTmp.copy(sample.pos).addScaledVector(sample.normal, -0.04);
      dummyMat.copy(basisMat).setPosition(posTmp);
      chainMesh.setMatrixAt(i, dummyMat);

      // Right-side evacuation catwalk deck
      posTmp
        .copy(sample.pos)
        .addScaledVector(sample.right, halfG + 0.62)
        .addScaledVector(sample.normal, -0.18);
      dummyMat.copy(basisMat).setPosition(posTmp);
      catwalkMesh.setMatrixAt(i, dummyMat);

      // Yellow safety handrail posts
      posTmp
        .copy(sample.pos)
        .addScaledVector(sample.right, halfG + 1.05)
        .addScaledVector(sample.normal, 0.40);
      dummyMat.copy(basisMat).setPosition(posTmp);
      railPostMesh.setMatrixAt(i, dummyMat);
    }
    chainMesh.instanceMatrix.needsUpdate = true;
    catwalkMesh.instanceMatrix.needsUpdate = true;
    railPostMesh.instanceMatrix.needsUpdate = true;
    group.add(chainMesh, catwalkMesh, railPostMesh);
  }

  // 6. Sunset Loading Station Platform & Illuminated Canopy (x = -152, z in [38, 78])
  const stationGroup = buildStationPlatform();
  group.add(stationGroup);

  return {
    group,
    counts: {
      ties: tieCount,
      columns: colTransforms.length,
      footings: footingTransforms.length,
    },
    columnPositions,
  };
}

function buildStationPlatform() {
  const station = new THREE.Group();
  station.name = 'CoasterStation';
  const sx = -152.0;
  const sz = 58.0;
  const deckY = 6.2;

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b4432,
    roughness: 0.78,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x2d233d,
    roughness: 0.45,
    metalness: 0.42,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xff8c24,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x3b4258,
    metalness: 0.6,
    roughness: 0.4,
  });

  // Left & Right boarding platforms flanking the track trough
  const sideGeo = new THREE.BoxGeometry(3.2, 0.55, 36.0);
  const leftDeck = new THREE.Mesh(sideGeo, woodMat);
  leftDeck.position.set(sx - 2.6, deckY, sz);
  leftDeck.receiveShadow = true;
  station.add(leftDeck);

  const rightDeck = new THREE.Mesh(sideGeo, woodMat);
  rightDeck.position.set(sx + 2.6, deckY, sz);
  rightDeck.receiveShadow = true;
  station.add(rightDeck);

  // Architectural support pillars down to station plaza (y = 2.0)
  const postGeo = new THREE.BoxGeometry(0.42, 9.6, 0.42);
  for (const xOff of [-3.8, 3.8]) {
    for (const zOff of [-15, -5, 5, 15]) {
      const post = new THREE.Mesh(postGeo, pillarMat);
      post.position.set(sx + xOff, 6.6, sz + zOff);
      post.castShadow = true;
      station.add(post);
    }
  }

  // Sloped sunset canopy roof
  const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 38.0), roofMat);
  roofLeft.position.set(sx - 2.3, 12.1, sz);
  roofLeft.rotation.z = 0.22;
  station.add(roofLeft);

  const roofRight = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.25, 38.0), roofMat);
  roofRight.position.set(sx + 2.3, 12.1, sz);
  roofRight.rotation.z = -0.22;
  station.add(roofRight);

  // Warm glowing neon canopy strips welcoming riders back home
  const lightStripGeo = new THREE.BoxGeometry(0.14, 0.12, 36.5);
  for (const xOff of [-3.7, 3.7]) {
    const strip = new THREE.Mesh(lightStripGeo, trimMat);
    strip.position.set(sx + xOff, 11.2, sz);
    station.add(strip);
  }

  return station;
}
