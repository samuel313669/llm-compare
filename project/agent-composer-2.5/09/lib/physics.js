/**
 * Double pendulum dynamics from Lagrangian equations.
 * State: [theta1, theta2, omega1, omega2] (radians, rad/s).
 */

/** @param {number[]} state @param {object} p */
export function angularAccelerations(state, p) {
  const [th1, th2, w1, w2] = state;
  const { m1, m2, L1, L2, g } = p;
  const den = 2 * m1 + m2 - m2 * Math.cos(2 * th1 - 2 * th2);
  const th1dd =
    (-g * (2 * m1 + m2) * Math.sin(th1) -
      m2 * g * Math.sin(th1 - 2 * th2) -
      2 *
        Math.sin(th1 - th2) *
        m2 *
        (L2 * w2 * w2 + L1 * w1 * w1 * Math.cos(th1 - th2))) /
    (L1 * den);
  const th2dd =
    (2 *
      Math.sin(th1 - th2) *
      (L1 * w1 * w1 * (m1 + m2) +
        g * (m1 + m2) * Math.cos(th1) +
        L2 * w2 * w2 * m2 * Math.cos(th1 - th2))) /
    (L2 * den);
  return [th1dd, th2dd];
}

/** @param {number[]} state @param {object} p @returns {number[]} */
export function stateDerivatives(state, p) {
  const [th1, th2, w1, w2] = state;
  const [th1dd, th2dd] = angularAccelerations(state, p);
  return [w1, w2, th1dd, th2dd];
}

/** One RK4 integration step. @param {number} dt */
export function rk4Step(state, p, dt) {
  const add = (a, b, s) => a.map((v, i) => v + s * b[i]);
  const k1 = stateDerivatives(state, p);
  const k2 = stateDerivatives(add(state, k1, dt / 2), p);
  const k3 = stateDerivatives(add(state, k2, dt / 2), p);
  const k4 = stateDerivatives(add(state, k3, dt), p);
  return state.map(
    (v, i) => v + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])
  );
}

/** Cartesian positions of bobs (pivot at origin, y down). */
export function positions(state, p) {
  const [th1, th2] = state;
  const { L1, L2 } = p;
  const x1 = L1 * Math.sin(th1);
  const y1 = L1 * Math.cos(th1);
  const x2 = x1 + L2 * Math.sin(th2);
  const y2 = y1 + L2 * Math.cos(th2);
  return { x1, y1, x2, y2 };
}

/** Kinetic, potential, total mechanical energy. */
export function energies(state, p) {
  const [th1, th2, w1, w2] = state;
  const { m1, m2, L1, L2, g } = p;
  const v1x = L1 * w1 * Math.cos(th1);
  const v1y = -L1 * w1 * Math.sin(th1);
  const v2x = L1 * w1 * Math.cos(th1) + L2 * w2 * Math.cos(th2);
  const v2y = -L1 * w1 * Math.sin(th1) - L2 * w2 * Math.sin(th2);
  const ke = 0.5 * m1 * (v1x * v1x + v1y * v1y) + 0.5 * m2 * (v2x * v2x + v2y * v2y);
  const pe = -m1 * g * L1 * Math.cos(th1) - m2 * g * (L1 * Math.cos(th1) + L2 * Math.cos(th2));
  const total = ke + pe;
  return { kinetic: ke, potential: pe, total };
}

/** Integrate for total time, fixed dt. Returns final state and energy drift ratio. */
export function integrateAndMeasureDrift(initialState, p, totalTime, dt) {
  let state = initialState.slice();
  const e0 = energies(state, p).total;
  const steps = Math.floor(totalTime / dt);
  for (let i = 0; i < steps; i++) {
    state = rk4Step(state, p, dt);
  }
  const e1 = energies(state, p).total;
  const drift = Math.abs((e1 - e0) / e0);
  return { state, e0, e1, drift, steps };
}

/** Max |theta1 - theta1_ref| over N pendulums with tiny angle offset. */
export function butterflySeparation(pendulumCount, baseState, angleEpsilon, steps, dt, p) {
  const states = [];
  for (let i = 0; i < pendulumCount; i++) {
    const s = baseState.slice();
    s[0] += i * angleEpsilon;
    states.push(s);
  }
  for (let step = 0; step < steps; step++) {
    for (let i = 0; i < states.length; i++) {
      states[i] = rk4Step(states[i], p, dt);
    }
  }
  const ref = states[0][0];
  let maxSep = 0;
  for (let i = 1; i < states.length; i++) {
    maxSep = Math.max(maxSep, Math.abs(states[i][0] - ref));
  }
  return maxSep;
}