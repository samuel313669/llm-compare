var TrafficLab = globalThis.TrafficLab;

function pickType() {
  const w = TrafficLab.CONST.TYPE_WEIGHTS;
  let r = Math.random();
  for (const t of TrafficLab.CONST.VEHICLE_TYPES) {
    r -= w[t];
    if (r <= 0) return t;
  }
  return 'car';
}

function pickMovement() {
  const r = Math.random();
  if (r < 0.25) return 'left';
  if (r < 0.78) return 'straight';
  return 'right';
}

TrafficLab.Spawner = class Spawner {
  constructor(sim) {
    this.sim = sim;
    this._timers = { ew: 0, ns: 0 };
  }

  axisForApproach(d) {
    return d === 'E' || d === 'W' ? 'ew' : 'ns';
  }

  rateMul(axis) {
    return this.sim.rates[axis] || 1;
  }

  tick(dt) {
    for (const axis of ['ew', 'ns']) {
      this._timers[axis] -= dt;
      if (this._timers[axis] > 0) continue;
      const base = TrafficLab.CONST.SPAWN_BASE_MS / 1000 / this.rateMul(axis);
      this._timers[axis] = base * (0.65 + Math.random() * 0.7);
      this._spawnOnAxis(axis);
    }
  }

  _spawnOnAxis(axis) {
    const approaches = axis === 'ew' ? ['E', 'W'] : ['N', 'S'];
    const approach = approaches[Math.floor(Math.random() * approaches.length)];
    const movement = pickMovement();
    const lanePath = TrafficLab.geom.buildLanePath(approach, movement);
    const occupied = this.sim.vehicles.some(
      (v) =>
        v.approach === approach &&
        v.movement === movement &&
        v.s < 28
    );
    if (occupied) return;
    const type = pickType();
    this.sim.vehicles.push(new TrafficLab.Vehicle(approach, movement, type));
  }
};