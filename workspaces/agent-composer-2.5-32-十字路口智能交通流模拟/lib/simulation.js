var TrafficLab = globalThis.TrafficLab;

TrafficLab.Simulation = class Simulation {
  constructor() {
    this.vehicles = [];
    this.signals = new TrafficLab.SignalController();
    this.spawner = new TrafficLab.Spawner(this);
    this.metrics = new TrafficLab.Metrics();
    this.rates = { ew: 1, ns: 1 };
    this.speedMul = 1;
    this.paused = false;
    this.time = 0;
  }

  laneKey(v) {
    return `${v.approach}:${v.movement}`;
  }

  leadersFor(v) {
    const key = this.laneKey(v);
    return this.vehicles
      .filter((o) => o !== v && this.laneKey(o) === key && o.s > v.s)
      .sort((a, b) => a.s - b.s);
  }

  tick(dt) {
    if (this.paused || this.speedMul === 0) return;
    const step = dt * this.speedMul;
    this.time += step;
    const stats = this.metrics.axisQueue(this.vehicles);
    this.signals.tick(step, stats);
    this.spawner.tick(step);

    for (const v of this.vehicles) {
      v.update(step, this.signals, this.leadersFor(v));
    }

    const finished = this.vehicles.filter((v) => v.done);
    for (const v of finished) this.metrics.recordExit(v);
    this.vehicles = this.vehicles.filter((v) => !v.done);

    const q = this.metrics.currentQueue(this.vehicles);
    this.metrics.sampleQueue(q);
  }

  hitTestSignal(wx, wy) {
    const corners = TrafficLab.geom.signalCornerPositions();
  let best = null;
    let bestD = 40;
    for (const [dir, pos] of Object.entries(corners)) {
      const d = TrafficLab.geom.dist(pos, { x: wx, y: wy });
      if (d < bestD) {
        bestD = d;
        best = dir;
      }
    }
    return best;
  }

  screenToWorld(canvas, x, y) {
    const w = canvas.width;
    const h = canvas.height;
    const sc = Math.min((w - 40) / (2 * (TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF + 60)), (h - 40) / (2 * (TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF + 60)));
    return { x: (x - w / 2) / sc, y: (y - h / 2) / sc };
  }

  render(ctx, w, h, now) {
    TrafficLab.draw.drawScene(ctx, w, h, this.signals, now);
    ctx.save();
    const sc = Math.min((w - 40) / (2 * (TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF + 60)), (h - 40) / (2 * (TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF + 60)));
    ctx.translate(w / 2, h / 2);
    ctx.scale(sc, sc);
    const sorted = [...this.vehicles].sort((a, b) => a.posHeading().y - b.posHeading().y);
    for (const v of sorted) TrafficLab.drawVehicle(ctx, v, now);
    ctx.restore();
  }
};